/**
 * soniox-pcm-worklet.js — captures microphone audio as 16 kHz mono PCM (s16le)
 * and runs a lightweight client-side Voice Activity Detector (VAD).
 *
 * ── PCM output ───────────────────────────────────────────────────────────────
 * Soniox real-time STT wants raw little-endian 16-bit PCM at 16 kHz. The
 * browser delivers mono Float32 frames at the AudioContext sample rate (typically
 * 44.1/48 kHz), so this processor linearly resamples down to 16 kHz, converts
 * to Int16, and posts each chunk's ArrayBuffer to the main thread (transferred,
 * zero-copy).
 *
 * ── Client-side VAD ──────────────────────────────────────────────────────────
 * After PCM is posted, the processor measures the RMS amplitude of the block.
 * Once speech is detected (RMS > threshold), a silence counter starts. When the
 * counter reaches ~300 ms of consecutive silence, the processor posts
 * `{ type: 'silence' }` to the main thread so soniox-stt.ts can immediately
 * send a `{"type":"finalize"}` message to Soniox — bypassing the remaining
 * cloud endpoint detection delay and cutting per-command latency from up to
 * 2000 ms down to ~300–400 ms.
 *
 * The two message types are distinguishable on the main thread:
 *   e.data instanceof ArrayBuffer  → PCM chunk
 *   typeof e.data === 'object'     → control message ({ type: 'silence' })
 *
 * Runs identically in Chrome and the Android Capacitor WebView.
 */
const TARGET_SAMPLE_RATE = 16000;

/**
 * Minimum RMS amplitude (Float32, 0.0–1.0) to be considered speech.
 * Typical quiet room ambient noise: 0.001–0.003.
 * Conversational speech at normal distance: 0.015–0.3.
 * 0.008 sits safely above ambient noise while detecting soft speech.
 */
const SPEECH_RMS_THRESHOLD = 0.008;

class SonioxPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // Fractional read position into the incoming buffer, carried across blocks.
    this._readPos = 0;
    this._ratio = sampleRate / TARGET_SAMPLE_RATE; // `sampleRate` is AudioWorkletGlobalScope global

    // VAD state
    this._hasSpeech = false;          // true once speech was detected this utterance
    this._silenceBlocks = 0;          // consecutive silent 128-sample blocks
    // 300 ms expressed in 128-sample input blocks at the AudioContext sample rate.
    // e.g. 48 000 Hz → 300 ms = 14 400 samples → 14400 / 128 ≈ 113 blocks.
    this._silenceBlocksThreshold = Math.round(0.3 * sampleRate / 128);
    // Guard: don't emit silence again until speech resumes.
    this._silenceEmitted = false;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    // ── Resample Float32 → Int16 at TARGET_SAMPLE_RATE ─────────────────────
    const ratio = this._ratio;
    const out = new Int16Array(Math.ceil(channel.length / ratio) + 1);
    let outLen = 0;
    let pos = this._readPos;

    while (pos < channel.length) {
      const i = Math.floor(pos);
      const frac = pos - i;
      const s0 = channel[i];
      const s1 = i + 1 < channel.length ? channel[i + 1] : s0;
      let sample = s0 + (s1 - s0) * frac; // linear interpolation
      sample = Math.max(-1, Math.min(1, sample));
      out[outLen++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      pos += ratio;
    }

    // Carry the fractional remainder into the next block.
    this._readPos = pos - channel.length;

    // Post PCM chunk (zero-copy transfer).
    if (outLen > 0) {
      const buf = out.buffer.slice(0, outLen * 2);
      this.port.postMessage(buf, [buf]);
    }

    // ── Client-side VAD ────────────────────────────────────────────────────
    // Compute RMS on the Float32 INPUT channel (before downsampling — simpler
    // and representative of actual audio level).
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) sumSq += channel[i] * channel[i];
    const rms = channel.length > 0 ? Math.sqrt(sumSq / channel.length) : 0;

    if (rms >= SPEECH_RMS_THRESHOLD) {
      // Speech (or noise above threshold) — mark active, reset silence window.
      this._hasSpeech = true;
      this._silenceBlocks = 0;
      this._silenceEmitted = false;
    } else if (this._hasSpeech && !this._silenceEmitted) {
      // Counting post-speech silence blocks.
      this._silenceBlocks++;
      if (this._silenceBlocks >= this._silenceBlocksThreshold) {
        // ~300 ms of silence after speech — notify main thread to finalize.
        this.port.postMessage({ type: 'silence' });
        this._silenceEmitted = true;
        // Reset so the next utterance starts fresh.
        this._hasSpeech = false;
        this._silenceBlocks = 0;
      }
    }

    return true;
  }
}

registerProcessor('soniox-pcm-processor', SonioxPcmProcessor);
