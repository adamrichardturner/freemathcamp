import { onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";
import { useSyncExternalStore } from "react";

/*
 * What the app knows about its connection, from two sources:
 * - iOS's own path monitor (through expo-network) says whether the phone has a
 *   connection at all. React Query is told, so anything that failed to load is
 *   fetched again the moment the connection returns.
 * - The API client says whether its last request got an answer. The phone can
 *   be online while we can't be reached (a captive Wi-Fi page, our servers down).
 * Requests are always attempted whatever the monitor says: it only picks the
 * words and the retry timing, so a wrong reading can't lock the learner out.
 */

/** "offline": the phone has no connection. "unreachable": it has one, but the last request never got an answer. */
export type Connection = "online" | "offline" | "unreachable";

const connected = (s: Network.NetworkState) => s.isConnected !== false && s.isInternetReachable !== false;

onlineManager.setEventListener((setOnline) => {
  const sub = Network.addNetworkStateListener((s) => setOnline(connected(s)));
  void Network.getNetworkStateAsync()
    .then((s) => setOnline(connected(s)))
    .catch(() => {});
  return () => sub.remove();
});

let answered = true;
const listeners = new Set<() => void>();

/** Called by the API client after every request: did the server answer (with anything at all)? */
export const reportReached = (ok: boolean) => {
  if (ok === answered) return;
  answered = ok;
  listeners.forEach((l) => l());
};

export const isOnline = () => onlineManager.isOnline();

const current = (): Connection => (!isOnline() ? "offline" : answered ? "online" : "unreachable");
const subscribe = (l: () => void) => {
  listeners.add(l);
  const off = onlineManager.subscribe(l);
  return () => {
    listeners.delete(l);
    off();
  };
};

export const useConnection = () => useSyncExternalStore(subscribe, current);
