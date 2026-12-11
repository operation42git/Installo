"use client";
/**
 * One dictation interface for every voice input in Installo.
 * Engine: Soniox real-time STT when the server has SONIOX_API_KEY,
 * otherwise the browser's built-in speech recognition (Chrome, Safari).
 * Either way the text lands in an editable field; nothing is saved by voice
 * alone (AI rule: AI, manual, and confirm/edit).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { SonioxSttSession } from "./soniox-stt";
import { SonioxTokenManager } from "./soniox-token";

type Engine = "soniox" | "browser" | "none";

type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

let tokens: SonioxTokenManager | null = null;
let sonioxAvailable: Promise<boolean> | null = null;
const checkSoniox = () =>
  (sonioxAvailable ??= fetch("/api/voice/soniox-token")
    .then((r) => r.json())
    .then((j: { soniox?: boolean }) => Boolean(j.soniox))
    .catch(() => false));

const browserCtor = (): (new () => BrowserRecognition) | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => BrowserRecognition) | undefined;
};

export function useDictation(opts: { language: string; onText: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<Engine>("none");
  const onText = useRef(opts.onText);
  useEffect(() => {
    onText.current = opts.onText;
  }, [opts.onText]);
  const soniox = useRef<SonioxSttSession | null>(null);
  const browser = useRef<BrowserRecognition | null>(null);

  useEffect(() => {
    let alive = true;
    void checkSoniox().then((ok) => {
      if (alive) setEngine(ok ? "soniox" : browserCtor() ? "browser" : "none");
    });
    return () => {
      alive = false;
      soniox.current?.stop();
      browser.current?.stop();
    };
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (engine === "soniox") {
      tokens ??= new SonioxTokenManager("/api/voice/soniox-token", (url, init) =>
        fetch(url, { ...init, headers: { "Content-Type": "application/json" } }),
      );
      soniox.current ??= new SonioxSttSession(
        {
          onTranscript: (t) => onText.current(t),
          onError: (m) => {
            setError(m);
            setListening(false);
          },
          onStarted: () => setListening(true),
          onStopped: () => setListening(false),
        },
        { tokenManager: tokens, dictationMode: true },
      );
      soniox.current.setLanguage(opts.language);
      await soniox.current.start();
      return;
    }
    const Ctor = browserCtor();
    if (!Ctor) {
      setError("unsupported");
      return;
    }
    const rec = new Ctor();
    rec.lang = opts.language;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) onText.current(e.results[i][0].transcript.trim());
      }
    };
    rec.onerror = (e) => setError(e.error);
    rec.onend = () => setListening(false);
    browser.current = rec;
    rec.start();
    setListening(true);
  }, [engine, opts.language]);

  const stop = useCallback(() => {
    soniox.current?.stop();
    browser.current?.stop();
    setListening(false);
  }, []);

  const toggle = useCallback(() => (listening ? stop() : void start()), [listening, start, stop]);

  return { listening, error, engine, supported: engine !== "none", start, stop, toggle };
}
