"use client";
/**
 * Dictation for any text box, using the browser's built-in Web Speech API (no API key,
 * nothing stored by ThreatRamp). Supported in Chrome and Edge on Windows, macOS and Linux,
 * and in Safari. Firefox has no support, so the button explains the OS alternatives instead:
 * Win+H on Windows, the Dictation shortcut (press Fn or Globe twice) on macOS.
 *
 * Privacy: Chrome and Edge send audio to their vendor's speech service; Safari may process it on
 * the device. Scenario text never leaves the machine through this; only what you say does.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { spliceDictation } from "@/engine/dictation";

// Minimal typing for the Web Speech API, which TypeScript's DOM lib doesn't include.
interface SpeechResultEvent { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognizerCtor = new () => Recognizer;

function getRecognizer(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow it in the browser's site settings.",
  "service-not-allowed": "This browser won't run dictation here. Try your OS dictation (Win+H, or Fn twice on a Mac).",
  "audio-capture": "No microphone found.",
  network: "The browser's speech service is unreachable (common in Chromium on Linux). Try Chrome, Edge or your OS dictation.",
  "no-speech": "Didn't hear anything. Try again.",
};

export function useDictation(onFinal: (phrase: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognizer | null>(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;

  // Detect after mount so server and client render the same HTML.
  useEffect(() => setSupported(getRecognizer() !== null), []);
  useEffect(() => () => rec.current?.abort(), []);

  const stop = useCallback(() => { rec.current?.stop(); }, []);
  const start = useCallback(() => {
    const Ctor = getRecognizer();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) cb.current(res[0].transcript);
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => { if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Dictation error: ${e.error}`); };
    r.onend = () => { setListening(false); setInterim(""); rec.current = null; };
    rec.current = r;
    setError(null);
    setListening(true);
    r.start();
  }, []);
  const toggle = useCallback(() => (rec.current ? stop() : start()), [start, stop]);

  return { supported, listening, interim, error, toggle, stop };
}

/** Keyboard shortcut used by every dictation-enabled box while it has focus. */
export function isDictationShortcut(e: React.KeyboardEvent) {
  return (e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === " " || e.code === "Space");
}

export function DictationButton({ d, label, className }: { d: ReturnType<typeof useDictation>; label: string; className?: string }) {
  const title = d.supported
    ? `${d.listening ? "Stop" : "Start"} dictation (Ctrl+Shift+Space). Say "comma", "full stop", "new line".`
    : "This browser has no built-in dictation. Use your OS: Win+H on Windows, Fn or Globe twice on macOS.";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {d.listening && (
        <span className="flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-wider text-bad" aria-hidden>
          <span className="size-2 animate-pulse rounded-full bg-bad motion-reduce:animate-none" /> rec
        </span>
      )}
      <button
        type="button"
        onClick={d.toggle}
        disabled={!d.supported}
        aria-pressed={d.listening}
        aria-label={`${d.listening ? "Stop" : "Start"} dictation for ${label}`}
        title={title}
        className={cn(
          "grid size-7 place-items-center border transition-colors cursor-pointer disabled:cursor-help disabled:opacity-50",
          d.listening ? "border-bad bg-bad-bg text-bad" : "border-border text-muted hover:border-accent hover:text-accent",
        )}
      >
        {d.supported ? <Mic className="h-3.5 w-3.5" aria-hidden /> : <MicOff className="h-3.5 w-3.5" aria-hidden />}
      </button>
    </span>
  );
}

/** Live caption of what's being heard, plus any error. Screen readers hear errors only. */
export function DictationStatus({ d }: { d: ReturnType<typeof useDictation> }) {
  if (!d.listening && !d.error) return null;
  return (
    <p className="font-mono text-xs text-muted">
      {d.listening && <span aria-hidden>🎙 {d.interim || "listening…"}</span>}
      {d.error && <span role="alert" className="text-warn">{d.error}</span>}
    </p>
  );
}

/**
 * Dictation for a plain controlled input or textarea: splices phrases in at the caret.
 * Usage: const d = useDictateInto(value, setValue, ref); then render <DictationButton d={d} .../>.
 */
export function useDictateInto(
  value: string,
  setValue: (v: string) => void,
  ref: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
) {
  const latest = useRef(value);
  latest.current = value;
  return useDictation((phrase) => {
    const el = ref.current;
    const v = latest.current;
    const r = spliceDictation(v, el?.selectionStart ?? v.length, el?.selectionEnd ?? v.length, phrase);
    latest.current = r.text;
    setValue(r.text);
    requestAnimationFrame(() => el?.setSelectionRange(r.caret, r.caret));
  });
}
