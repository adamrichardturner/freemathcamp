import { useSyncExternalStore } from "react";

/*
 * The welcome tour's state, shared by the home tab (which opens it once per
 * account per launch), the tour itself and the root layout, which holds back a
 * link or a tapped notification until the tour has closed: opening two screens
 * in the same moment loses one of them.
 */
const opened = new Set<string>();
let showing = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  if (showing === next) return;
  showing = next;
  listeners.forEach((l) => l());
};

export const tour = {
  /** Whether the home tab is about to open the tour for this learner. */
  due: (user: { id: string; onboarded: boolean } | null) => !!user && !user.onboarded && !opened.has(user.id),
  /** Call just before opening the tour for a learner who hasn't seen it. */
  opening: (userId: string) => {
    opened.add(userId);
    set(true);
  },
  shown: () => set(true),
  closed: () => set(false),
};

export const useTourShowing = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => showing,
  );
