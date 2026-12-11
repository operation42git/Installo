/**
* Ported from KISDentalChart packages/tablet-shell (MIT, same owner).
 * soniox-stt.ts — real-time speech-to-text over the Soniox WebSocket API.
 *
 * App-agnostic transport layer. Captures the microphone as 16 kHz PCM (via the
 * soniox-pcm-worklet.js AudioWorklet) and streams it to Soniox STT in real time.
 *
 * The caller injects app-specific concerns (vocabulary context, TTS gate, token)
 * via `SonioxSttConfig` so this file has no imports from any specific tablet app.
 *
 * Two usage modes:
 *  • Command mode (perio/aesthetics): `onTranscript` is called once per utterance;
 *    the caller strips punctuation and parses commands.
 *  • Dictation mode (surgery): `onTranscript` is called with each utterance to
 *    append into a text field. Use `useSonioxDictation` hook for this mode.
 */
import type { SonioxTokenManager } from './soniox-token';

export interface SonioxContext {
  general: Array<{ key: string; value: string }>;
  terms: string[];
}

export interface SonioxSttCallbacks {
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onStarted?: () => void;
  onStopped?: () => void;
}

export interface SonioxSttConfig {
  tokenManager: SonioxTokenManager;
  /** Language-specific vocabulary context sent on WebSocket open. */
  getSonioxContext?: (language: string) => SonioxContext | undefined;
  /** Ordered language hints for the Soniox recognizer. */
  getLanguageHints?: (language: string) => string[];
  /** Returns true while TTS output is playing (mic audio should be dropped). */
  isTtsSpeaking?: () => boolean;
  /**
   * URL to the PCM AudioWorklet script. Must be publicly accessible from the
   * app's web root. Defaults to /soniox-pcm-worklet.js
   * so web builds under /surgery-pro/ (etc.) resolve correctly.
   */
  workletUrl?: string;
  /**
   * When true the session emits each sentence incrementally as it arrives
   * (suitable for free-form dictation). When false, punctuation is stripped and
   * the full utterance is emitted as one unit after endpoint detection (suitable
   * for short voice commands). Defaults to false.
   */
  dictationMode?: boolean;
}

const STT_WS_URL = 'wss://stt-rt.soniox.com/transcribe-websocket';
const TARGET_SAMPLE_RATE = 16000;
const END_TOKEN = '<end>';
const FIN_TOKEN_RE = /<fin>/gi;
const FINALIZE_DEBOUNCE_MS = 350;

interface SttToken {
  text?: string;
  is_final?: boolean;
}
interface SttMessage {
  tokens?: SttToken[];
  finished?: boolean;
  error_code?: string | number | null;
  error_message?: string | null;
}

export class SonioxSttSession {
  private ws: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private worklet: AudioWorkletNode | null = null;

  private language = 'en-US';
  private wantRunning = false;
  private utterance: string[] = [];

  private utteranceHasActivity = false;
  private utteranceStartAt = 0;
  private lastFinalizeAt = 0;
  private _ttsGateLogged = false;

  private readonly workletUrl: string;
  private readonly getSonioxContext?: (lang: string) => SonioxContext | undefined;
  private readonly getLanguageHints: (lang: string) => string[];
  private readonly isTtsSpeaking: () => boolean;
  private readonly dictationMode: boolean;

  constructor(
    private readonly cb: SonioxSttCallbacks,
    private readonly config: SonioxSttConfig,
  ) {
    // Respect Vite `base` (e.g. /surgery-pro/ on web staging, / for Capacitor).
    this.workletUrl =
      config.workletUrl ?? "/soniox-pcm-worklet.js";
    this.getSonioxContext = config.getSonioxContext;
    this.getLanguageHints = config.getLanguageHints ?? ((lang) => (lang.startsWith('hr') ? ['hr', 'en'] : ['en', 'hr']));
    this.isTtsSpeaking = config.isTtsSpeaking ?? (() => false);
    this.dictationMode = config.dictationMode ?? false;
  }

  private async acquireMicStream(): Promise<MediaStream> {
    const attempts: MediaTrackConstraints[] = [
      { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      { echoCancellation: false, noiseSuppression: false, channelCount: 1 },
      {},
    ];
    let lastErr: unknown;
    for (const audio of attempts) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio });
      } catch (err) {
        lastErr = err;
        const name = err instanceof DOMException ? err.name : 'Error';
        console.warn('[STT⚡] getUserMedia failed', name, audio, err);
      }
    }
    throw lastErr;
  }

  async warmup(): Promise<void> {
    if (!this.stream) {
      try {
        this.stream = await this.acquireMicStream();
        console.debug('[STT⚡] Warmup: microphone permission granted');
      } catch (err) {
        console.warn('[STT⚡] Warmup: microphone permission denied', err);
        throw err;
      }
    }
    void this.config.tokenManager.getToken('transcribe_websocket').catch(() => {});
    if (!this.audioCtx) {
      try {
        const ctx = new AudioContext();
        this.audioCtx = ctx;
        if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
        await ctx.audioWorklet.addModule(this.workletUrl);
        console.debug('[STT⚡] Warmup: AudioContext + PCM worklet pre-loaded');
      } catch (err) {
        console.warn('[STT⚡] Warmup: pre-load failed (will retry on start)', err);
        if (this.audioCtx) {
          try { await this.audioCtx.close(); } catch { /* ignore */ }
          this.audioCtx = null;
        }
      }
    }
  }

  setLanguage(language: string) {
    this.language = language;
    if (this.wantRunning) void this.restartSocket();
  }

  async start(): Promise<void> {
    if (this.wantRunning) return;
    this.wantRunning = true;
    try {
      await this.openAudio();
      await this.openSocket();
      this.cb.onStarted?.();
    } catch (err) {
      this.wantRunning = false;
      await this.teardown();
      this.cb.onError(err instanceof Error ? err.message : 'Could not start speech recognition');
      this.cb.onStopped?.();
    }
  }

  stop(): void {
    this.wantRunning = false;
    try { this.ws?.send(''); } catch { /* already closed */ }
    void this.teardown();
    this.cb.onStopped?.();
  }

  private async openAudio(): Promise<void> {
    if (!this.stream) this.stream = await this.acquireMicStream();
    if (this.source && this.worklet) return;

    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') await this.audioCtx.resume().catch(() => {});
      console.debug('[STT⚡] openAudio: reusing pre-warmed AudioContext');
    } else {
      this.audioCtx = new AudioContext();
      await this.audioCtx.audioWorklet.addModule(this.workletUrl);
    }

    this.source = this.audioCtx.createMediaStreamSource(this.stream);
    this.worklet = new AudioWorkletNode(this.audioCtx, 'soniox-pcm-processor');

    this.worklet.port.onmessage = (e: MessageEvent) => {
      if (e.data instanceof ArrayBuffer) {
        if (this.isTtsSpeaking()) {
          if (!this._ttsGateLogged) {
            this._ttsGateLogged = true;
            console.debug('[STT⚡] TTS active — mic gated');
          }
          return;
        }
        this._ttsGateLogged = false;
        if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(e.data);
      } else if (typeof e.data === 'object' && e.data?.type === 'silence') {
        this.handleClientSilence();
      }
    };

    this.source.connect(this.worklet);
    const sink = this.audioCtx.createGain();
    sink.gain.value = 0;
    this.worklet.connect(sink).connect(this.audioCtx.destination);
  }

  private async openSocket(): Promise<void> {
    const apiKey = await this.config.tokenManager.getToken('transcribe_websocket');
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(STT_WS_URL);
      this.ws = ws;
      ws.binaryType = 'arraybuffer';

      ws.onopen = () => {
        const context = this.getSonioxContext?.(this.language);
        ws.send(
          JSON.stringify({
            api_key: apiKey,
            model: 'stt-rt-v5',
            audio_format: 'pcm_s16le',
            sample_rate: TARGET_SAMPLE_RATE,
            num_channels: 1,
            language_hints: this.getLanguageHints(this.language),
            ...(context ? { context } : {}),
            enable_endpoint_detection: true,
            max_endpoint_delay_ms: this.dictationMode ? 1200 : 500,
            endpoint_latency_adjustment_level: this.dictationMode ? 2 : 3,
            endpoint_sensitivity: this.dictationMode ? 0.3 : 0.5,
          }),
        );
        resolve();
      };

      ws.onmessage = (e) => this.handleMessage(e);
      ws.onerror = () => reject(new Error('Speech recognition connection error'));
      ws.onclose = () => {
        if (!this.wantRunning) return;
        this.config.tokenManager.invalidate('transcribe_websocket');
        void this.restartSocket();
      };
    });
  }

  private handleMessage(e: MessageEvent): void {
    const now = performance.now();
    let msg: SttMessage;
    try {
      msg = JSON.parse(typeof e.data === 'string' ? e.data : '') as SttMessage;
    } catch { return; }
    if (msg.error_code) {
      this.cb.onError(msg.error_message || `Soniox error ${msg.error_code}`);
      return;
    }

    for (const tok of msg.tokens ?? []) {
      const text = tok.text ?? '';
      if (text === END_TOKEN) {
        const ms = this.utteranceStartAt ? Math.round(now - this.utteranceStartAt) : 0;
        console.debug(`[STT⚡] <end> (${ms} ms since utterance start)`);
        this.flushUtterance('endpoint');
        continue;
      }
      if (!this.utteranceHasActivity) {
        this.utteranceHasActivity = true;
        this.utteranceStartAt = now;
      }
      if (tok.is_final) {
        const cleanText = text.replace(FIN_TOKEN_RE, '');
        if (!cleanText.trim()) continue;
        this.utterance.push(cleanText);
      }
    }

    if (msg.finished) this.flushUtterance('finished');
  }

  private flushUtterance(reason: 'endpoint' | 'finished' | 'finalize' = 'endpoint'): void {
    const now = performance.now();
    const ms = this.utteranceStartAt ? Math.round(now - this.utteranceStartAt) : 0;
    this.utteranceHasActivity = false;
    this.utteranceStartAt = 0;
    if (this.utterance.length === 0) return;

    let text = this.utterance.join('');
    this.utterance = [];

    if (!this.dictationMode) {
      // Command mode: strip punctuation, collapse whitespace.
      text = text.replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim();
    } else {
      text = text.trim();
    }

    if (text) {
      console.debug(`[STT⚡] Dispatch "${text.substring(0, 40)}" via ${reason} — ${ms} ms total`);
      this.cb.onTranscript(text);
    }
  }

  private handleClientSilence(): void {
    if (!this.utteranceHasActivity) return;
    if (this.isTtsSpeaking()) return;
    const now = performance.now();
    if (now - this.lastFinalizeAt < FINALIZE_DEBOUNCE_MS) return;
    this.lastFinalizeAt = now;
    if (this.ws?.readyState === WebSocket.OPEN) {
      const ms = this.utteranceStartAt ? Math.round(now - this.utteranceStartAt) : 0;
      console.debug(`[STT⚡] Client VAD silence → finalize (${ms} ms since start)`);
      try { this.ws.send(JSON.stringify({ type: 'finalize' })); } catch { /* ignore */ }
    }
  }

  private async restartSocket(): Promise<void> {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    if (!this.wantRunning) return;
    try {
      await this.openSocket();
    } catch (err) {
      this.wantRunning = false;
      await this.teardown();
      this.cb.onError(err instanceof Error ? err.message : 'Speech recognition reconnect failed');
      this.cb.onStopped?.();
    }
  }

  private async teardown(): Promise<void> {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    if (this.worklet) {
      this.worklet.port.onmessage = null;
      try { this.worklet.disconnect(); } catch { /* ignore */ }
      this.worklet = null;
    }
    if (this.source) {
      try { this.source.disconnect(); } catch { /* ignore */ }
      this.source = null;
    }
    if (this.audioCtx) {
      try { await this.audioCtx.close(); } catch { /* ignore */ }
      this.audioCtx = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.utterance = [];
    this.utteranceHasActivity = false;
    this.utteranceStartAt = 0;
  }
}
