/**
 * Turns the diagnostics iOS hands the app through MetricKit (MXDiagnosticPayload's
 * JSON) into compact crash reports. Pure, so it runs anywhere; the crash frames
 * stay unsymbolicated (binary + offset), which the build's dSYM resolves.
 */

type Frame = { binaryName?: string; offsetIntoBinaryTextSegment?: number; address?: number; subFrames?: Frame[] };
type CallStackTree = { callStacks?: { threadAttributed?: boolean; callStackRootFrames?: Frame[] }[] };
type Meta = {
  appVersion?: string;
  appBuildVersion?: string;
  osVersion?: string;
  deviceType?: string;
  exceptionType?: number;
  exceptionCode?: number;
  signal?: number;
  terminationReason?: string;
  virtualMemoryRegionInfo?: string;
  objectiveCexceptionReason?: { composedMessage?: string; className?: string; exceptionName?: string };
  hangDuration?: string;
};
type Diagnostic = { diagnosticMetaData?: Meta; callStackTree?: CallStackTree };
type Payload = { timeStampBegin?: string; timeStampEnd?: string; crashDiagnostics?: Diagnostic[]; hangDiagnostics?: Diagnostic[] };

export type NativeReport = {
  kind: "native_crash" | "hang";
  message: string;
  stack: string | null;
  appVersion: string | null;
  build: string | null;
  osVersion: string | null;
  device: string | null;
  details: Record<string, unknown>;
  occurredAt: string | undefined;
};

const MAX_FRAMES = 60;
/** Mach exception types, as in <mach/exception_types.h>. */
const EXCEPTIONS: Record<number, string> = { 1: "EXC_BAD_ACCESS", 2: "EXC_BAD_INSTRUCTION", 3: "EXC_ARITHMETIC", 5: "EXC_SOFTWARE", 6: "EXC_BREAKPOINT", 10: "EXC_CRASH", 11: "EXC_RESOURCE", 12: "EXC_GUARD" };
const SIGNALS: Record<number, string> = { 4: "SIGILL", 5: "SIGTRAP", 6: "SIGABRT", 8: "SIGFPE", 9: "SIGKILL", 10: "SIGBUS", 11: "SIGSEGV", 13: "SIGPIPE" };

/** The crashed (or hung) thread's frames, innermost first, one per line. */
const frames = (tree: CallStackTree | undefined) => {
  const stacks = tree?.callStacks ?? [];
  const stack = stacks.find((s) => s.threadAttributed) ?? stacks[0];
  const out: string[] = [];
  // MetricKit nests each caller as a sub-frame of the frame it called.
  let frame = stack?.callStackRootFrames?.[0];
  while (frame && out.length < MAX_FRAMES) {
    out.push(`${frame.binaryName ?? "?"} +${frame.offsetIntoBinaryTextSegment ?? "?"} (0x${(frame.address ?? 0).toString(16)})`);
    frame = frame.subFrames?.[0];
  }
  return out.length ? out.join("\n") : null;
};

const describe = (kind: NativeReport["kind"], m: Meta) => {
  if (kind === "hang") return `App hang${m.hangDuration ? ` (${m.hangDuration})` : ""}`;
  const objc = m.objectiveCexceptionReason;
  // A fatal JavaScript error reaches iOS as an Objective-C exception that carries the JS message.
  if (objc?.composedMessage) return `${objc.exceptionName ?? objc.className ?? "Exception"}: ${objc.composedMessage}`;
  const exception = m.exceptionType !== undefined ? (EXCEPTIONS[m.exceptionType] ?? `exception ${m.exceptionType}`) : "Crash";
  const signal = m.signal !== undefined ? ` (${SIGNALS[m.signal] ?? `signal ${m.signal}`})` : "";
  return `${exception}${signal}${m.terminationReason ? `: ${m.terminationReason}` : ""}`;
};

/** MetricKit's "2026-12-05 10:00:00 +0000" as ISO 8601, or undefined if it's anything else. */
const isoTime = (s: string | undefined) => {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(?:\.\d+)? ([+-]\d\d):?(\d\d)$/.exec(s ?? "");
  if (!m) return undefined;
  const t = new Date(`${m[1]}T${m[2]}${m[3]}:${m[4]}`);
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString();
};

export const nativeReports = (json: string): NativeReport[] => {
  let payload: Payload;
  try {
    payload = JSON.parse(json) as Payload;
  } catch {
    return [];
  }
  const all = [
    ...(payload.crashDiagnostics ?? []).map((d) => ["native_crash", d] as const),
    ...(payload.hangDiagnostics ?? []).map((d) => ["hang", d] as const),
  ];
  return all.map(([kind, d]) => {
    const m = d.diagnosticMetaData ?? {};
    return {
      kind,
      message: describe(kind, m),
      stack: frames(d.callStackTree),
      appVersion: m.appVersion ?? null,
      build: m.appBuildVersion ?? null,
      osVersion: m.osVersion ?? null,
      device: m.deviceType ?? null,
      details: {
        source: "metrickit",
        exceptionType: m.exceptionType,
        exceptionCode: m.exceptionCode,
        signal: m.signal,
        terminationReason: m.terminationReason,
        virtualMemoryRegionInfo: m.virtualMemoryRegionInfo?.slice(0, 500),
        window: [payload.timeStampBegin, payload.timeStampEnd],
      },
      // MetricKit only says the crash fell in this window; its end is the closest time it gives.
      occurredAt: isoTime(payload.timeStampEnd),
    };
  });
};
