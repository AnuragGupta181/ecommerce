"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { normalizeTranscript, type VoiceLocale } from "@/lib/voice-query";

/** The slice of the Web Speech API we use; TypeScript's DOM lib does not ship it. */
type RecognitionResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: RecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
type RecognitionConstructor = new () => Recognition;

function recognitionClass(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is off. Allow it in your browser to search by voice.",
  "service-not-allowed": "Microphone access is off. Allow it in your browser to search by voice.",
  "no-speech": "We didn't hear anything. Try again a little closer to the mic.",
  "audio-capture": "No microphone found.",
  network: "Voice search needs a connection. Try typing instead.",
};

export type VoiceState = { status: "idle" | "listening" | "error"; transcript: string; error: string | null };

/**
 * Browser voice search (Chrome, Edge, Safari). Same clean-up as the app's on-device recognizer
 * (lib/voice-query.ts); where the browser has no recognizer, `supported` is false and the mic hides.
 */
export function useVoiceSearch(onFinal: (query: string) => void) {
  const supported = useSyncExternalStore(
    () => () => undefined,
    () => recognitionClass() !== null,
    () => false,
  );
  const [state, setState] = useState<VoiceState>({ status: "idle", transcript: "", error: null });
  const recognition = useRef<Recognition | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => {
    recognition.current?.abort();
    recognition.current = null;
    setState((current) => ({ ...current, status: current.status === "listening" ? "idle" : current.status }));
  }, []);

  const start = useCallback((locale: VoiceLocale) => {
    const Recognizer = recognitionClass();
    if (!Recognizer) return;
    recognition.current?.abort();
    const rec = new Recognizer();
    rec.lang = locale;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    let delivered = false;
    rec.onresult = (event) => {
      const results = Array.from(event.results);
      const text = results.map((result) => result[0]?.transcript ?? "").join(" ");
      setState({ status: "listening", transcript: text, error: null });
      if (results.at(-1)?.isFinal && !delivered) {
        delivered = true;
        const query = normalizeTranscript(text);
        if (query) finalRef.current(query);
      }
    };
    rec.onerror = (event) => {
      if (event.error === "aborted") return;
      setState({ status: "error", transcript: "", error: ERRORS[event.error] ?? "Voice search stopped. Try again or type instead." });
    };
    rec.onend = () => setState((current) => (current.status === "listening" ? { ...current, status: "idle" } : current));
    recognition.current = rec;
    setState({ status: "listening", transcript: "", error: null });
    rec.start();
  }, []);

  useEffect(() => () => recognition.current?.abort(), []);

  return { supported, state, start, stop };
}
