"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Debounced autosave for free text. Saves ~800 ms after typing stops, on blur,
 * and when the component unmounts, so closing the tab mid-sentence loses at most
 * the last fraction of a second.
 */
export function useAutosave(initial: string, save: (value: string) => Promise<void>, delay = 800) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const saved = useRef(initial);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const v = latest.current;
    if (v === saved.current) return;
    setStatus("saving");
    try {
      await saveRef.current(v);
      saved.current = v;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, []);

  const onChange = useCallback(
    (v: string) => {
      latest.current = v;
      setValue(v);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush],
  );

  useEffect(() => {
    const beforeUnload = () => void flush();
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      void flush();
    };
  }, [flush]);

  return { value, onChange, flush, status };
}

export function SaveIndicator({ status }: { status: SaveStatus }) {
  const text = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved. Check the server is running." }[status];
  return (
    <span role="status" aria-live="polite" className={status === "error" ? "text-xs text-bad" : "text-xs text-muted"}>
      {text}
    </span>
  );
}
