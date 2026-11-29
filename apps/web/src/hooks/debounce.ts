"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** How long typing has to pause before a field is checked against the server. */
export const TYPING_PAUSE_MS = 350;

/**
 * The value once it has stopped changing for `delayMs`. Use it for anything that
 * costs a request per change (availability checks, searches), so a burst of
 * keystrokes asks once. Compare it with the live value to know a check is still due.
 */
export function useDebouncedValue<T>(value: T, delayMs = TYPING_PAUSE_MS): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export type AutosaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Saves changes as they're made, without a request per click. Changes made in
 * quick succession are merged and sent together once they pause; anything
 * changed while a save is in flight goes out in the next one, so saves never
 * overlap or arrive out of order. What hasn't been confirmed yet is exposed as
 * `pending`, to show optimistically over the server's value. A failed save
 * drops the pending changes, so the controls fall back to what's really stored.
 * Pending changes are sent straight away when the page is hidden or the
 * component unmounts, so nothing is lost by leaving quickly.
 */
export function useAutosave<P, R>(options: {
  save: (patch: P) => Promise<R>;
  /** Combines two patches; the later one wins where they overlap. */
  merge: (earlier: P, later: P) => P;
  onSaved: (result: R) => void;
  onError: (error: unknown) => void;
  delayMs?: number;
}) {
  const [view, setView] = useState<{ pending: P | null; status: AutosaveStatus }>({ pending: null, status: "idle" });
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const work = useRef<{ queued: P | null; sending: P | null; timer: ReturnType<typeof setTimeout> | undefined }>({ queued: null, sending: null, timer: undefined });

  const publish = useCallback((status: AutosaveStatus) => {
    const { queued, sending } = work.current;
    const pending = sending && queued ? latest.current.merge(sending, queued) : (sending ?? queued);
    setView({ pending, status: pending ? "saving" : status });
  }, []);

  const again = useRef(() => {});
  const flush = useCallback(() => {
    const w = work.current;
    clearTimeout(w.timer);
    w.timer = undefined;
    // A save in flight picks up whatever is queued when it settles.
    if (w.sending || !w.queued) return;
    const patch = w.queued;
    w.queued = null;
    w.sending = patch;
    publish("saving");
    latest.current.save(patch).then(
      (result) => {
        w.sending = null;
        latest.current.onSaved(result);
        publish("saved");
        // Changes made during the save have already waited their turn.
        if (w.queued && !w.timer) again.current();
      },
      (error: unknown) => {
        w.sending = null;
        w.queued = null;
        clearTimeout(w.timer);
        w.timer = undefined;
        publish("error");
        latest.current.onError(error);
      },
    );
  }, [publish]);

  useEffect(() => {
    again.current = flush;
  }, [flush]);

  const change = useCallback(
    (patch: P) => {
      const w = work.current;
      w.queued = w.queued ? latest.current.merge(w.queued, patch) : patch;
      clearTimeout(w.timer);
      w.timer = setTimeout(flush, latest.current.delayMs ?? 600);
      publish("saving");
    },
    [flush, publish],
  );

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  return { ...view, change, flush };
}
