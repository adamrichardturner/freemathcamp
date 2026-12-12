import * as Application from "expo-application";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { uuid } from "expo";
import { CrashDiagnostics } from "../../modules/crash-diagnostics";
import { API_URL } from "./api";
import { nativeReports, type NativeReport } from "./metrickit";

/*
 * Crash reporting with nothing but Apple's own tools and our API:
 * - JavaScript errors are caught by React Native's global handler (and the root
 *   ErrorBoundary). A fatal one is written to the keychain synchronously, since
 *   the app is about to close, and sent on the next launch.
 * - Native crashes and hangs come from MetricKit (modules/crash-diagnostics),
 *   which iOS delivers on a later launch.
 * Each report carries the last screen and the last link that opened the app,
 * from this launch or, for a crash found on the next one, from the launch that
 * crashed. Reports aren't linked to the account: only a random id per install.
 */

type Kind = "js_fatal" | "js_error" | "render" | NativeReport["kind"];
type Report = {
  installId: string | null;
  kind: Kind;
  message: string;
  stack: string | null;
  appVersion: string | null;
  build: string | null;
  osVersion: string | null;
  device: string | null;
  route: string | null;
  link: string | null;
  details: Record<string, unknown> | null;
  occurredAt: string | undefined;
};
type Crumbs = { route: string | null; link: string | null; at: string };

const INSTALL_KEY = "fmc.install-id";
const CRUMBS_KEY = "fmc.crash-crumbs";
const PENDING_KEY = "fmc.pending-crash";
const OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

// Development builds point at production by default (eas.json), so they only report when asked to.
const enabled = !__DEV__ || process.env.EXPO_PUBLIC_CRASH_REPORTS_IN_DEV === "1";

const read = (key: string) => {
  try {
    return SecureStore.getItem(key, OPTS);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) void SecureStore.deleteItemAsync(key, OPTS);
    else SecureStore.setItem(key, value, OPTS);
  } catch {
    // Reporting must never be the thing that breaks the app.
  }
};

let installId: string | null = null;
const getInstallId = () => {
  if (installId) return installId;
  installId = read(INSTALL_KEY);
  if (!installId) {
    installId = uuid.v4();
    write(INSTALL_KEY, installId);
  }
  return installId;
};

/** The last screen and link, kept in the keychain so a crash found on the next launch can be traced. */
let crumbs: Crumbs = { route: null, link: null, at: new Date().toISOString() };
/** The previous launch's crumbs, read on import, before this launch writes its own. */
const previous: Crumbs | null = (() => {
  try {
    const saved = enabled ? read(CRUMBS_KEY) : null;
    return saved ? (JSON.parse(saved) as Crumbs) : null;
  } catch {
    return null;
  }
})();
const saveCrumbs = (next: Partial<Crumbs>) => {
  crumbs = { ...crumbs, ...next, at: new Date().toISOString() };
  if (enabled) write(CRUMBS_KEY, JSON.stringify(crumbs));
};
export const breadcrumbs = {
  route: (route: string) => route !== crumbs.route && saveCrumbs({ route }),
  link: (link: string) => saveCrumbs({ link }),
};

const base = () => ({
  installId: getInstallId(),
  appVersion: Application.nativeApplicationVersion,
  build: Application.nativeBuildVersion,
  osVersion: Device.osVersion ? `iOS ${Device.osVersion}` : null,
  device: Device.modelName,
});

const fromError = (kind: Kind, error: unknown, extra?: Record<string, unknown>): Report => {
  const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : JSON.stringify(error));
  return {
    ...base(),
    kind,
    message: `${e.name}: ${e.message}`.slice(0, 1_000),
    stack: [e.stack, (extra?.componentStack as string | undefined) && `Component stack:${extra!.componentStack}`].filter(Boolean).join("\n\n").slice(0, 8_000) || null,
    route: crumbs.route,
    link: crumbs.link,
    details: extra ? { ...extra, componentStack: undefined } : null,
    occurredAt: new Date().toISOString(),
  };
};

const send = async (report: Report) => {
  const res = await fetch(`${API_URL}/api/crash-reports`, {
    method: "POST",
    headers: { "x-fmc-client": "ios", "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(report),
  });
  // A report the API refuses (400, 413) would be refused again, so only server and network trouble keep it.
  return res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429);
};

/** Reports an error the app survived (the root ErrorBoundary, or a caught failure worth knowing about). */
export const reportError = (kind: "js_error" | "render", error: unknown, extra?: Record<string, unknown>) => {
  if (!enabled) return;
  const report = fromError(kind, error, extra);
  // With no connection (which may be the very thing being reported), one more try a little later.
  void send(report).catch(() => setTimeout(() => void send(report).catch(() => {}), 20_000));
};

/** Sends what earlier launches left behind: a fatal JS error, and MetricKit's crash and hang diagnostics. */
const flush = async () => {
  const pending = read(PENDING_KEY);
  if (pending) {
    try {
      if (await send(JSON.parse(pending) as Report)) write(PENDING_KEY, null);
    } catch {
      // Offline: try again next launch.
    }
  }
  for (const { id, json } of CrashDiagnostics?.pending() ?? []) {
    const reports = nativeReports(json).map((r): Report => ({
      ...r,
      installId: getInstallId(),
      // MetricKit can't know the screen; the launch before this one is the best guess for the crash.
      route: previous?.route ?? null,
      link: previous?.link ?? null,
      details: { ...r.details, crumbsAt: previous?.at },
    }));
    try {
      const sent = await Promise.all(reports.map(send));
      if (sent.every(Boolean)) CrashDiagnostics?.remove(id);
    } catch {
      return; // Offline: the rest wait for the next launch too.
    }
  }
};

let started = false;
/** Call once, as early as possible: before the first render, so a crash while rendering is caught too. */
export const startCrashReporting = () => {
  if (started || !enabled) return;
  started = true;
  saveCrumbs({});

  const next = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    try {
      const report = fromError(isFatal ? "js_fatal" : "js_error", error);
      // The app closes straight after a fatal error, so keep it for the next launch instead of racing a request.
      if (isFatal) write(PENDING_KEY, JSON.stringify(report));
      else void send(report).catch(() => {});
    } catch {
      // Never let reporting hide the original error.
    }
    next(error, isFatal);
  });

  // Give the launch a moment before sending anything.
  setTimeout(() => void flush().catch(() => {}), 3_000);
};
