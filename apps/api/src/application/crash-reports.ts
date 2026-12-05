import { Effect } from "effect";
import { CrashReportRepository, type CrashKind, type NewCrashReport } from "./ports";

/** How long reports are kept. */
export const CRASH_REPORT_DAYS = 90;

/**
 * Query values in a link can be secrets (the token in a confirm-email link), so
 * only their names are kept: /verify-email?token=… stays readable without the token.
 */
export const redactLink = (link: string | null | undefined) => {
  if (!link) return null;
  const [beforeHash] = link.split("#");
  const [base, query] = beforeHash!.split("?");
  if (query === undefined) return link;
  const names = query
    .split("&")
    .filter(Boolean)
    .map((pair) => `${pair.split("=")[0]}=…`);
  return `${base}?${names.join("&")}${link.includes("#") ? `#${link.split("#")[1]}` : ""}`;
};

/** A report's own time, unless it's implausible (a wrong device clock): then when it arrived. */
const plausible = (at: Date | undefined, now: Date) => {
  if (!at || Number.isNaN(at.getTime())) return now;
  const ms = at.getTime();
  return ms > now.getTime() + 3_600_000 || ms < now.getTime() - 30 * 86_400_000 ? now : at;
};

export const recordCrashReport = (input: Omit<NewCrashReport, "occurredAt"> & { occurredAt?: Date | undefined }, now = new Date()) =>
  Effect.gen(function* () {
    const report: NewCrashReport = { ...input, link: redactLink(input.link), occurredAt: plausible(input.occurredAt, now) };
    yield* Effect.flatMap(CrashReportRepository, (r) => r.record(report));
    yield* Effect.logWarning(`[crash] ${report.kind} ${report.appVersion ?? "?"} ${report.route ?? ""} ${report.message.slice(0, 200)}`);
    return { ok: true as const };
  });

export const recentCrashReports = (limit: number, kind?: CrashKind) => Effect.flatMap(CrashReportRepository, (r) => r.recent(limit, kind)).pipe(Effect.map((reports) => ({ reports })));

export const pruneCrashReports = Effect.flatMap(CrashReportRepository, (r) => r.prune(CRASH_REPORT_DAYS));
