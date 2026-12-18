import { parseDevice } from "./devices";

/*
 * Pushes the admin writes by hand. An audience picks learners (everyone, a
 * chosen few, or by when they last practised) and which of their devices get
 * the push (platform, app version, iOS version, iPhone or iPad).
 */

export const VERSION_OPS = ["eq", "lt", "lte", "gt", "gte"] as const;
export type VersionOp = (typeof VERSION_OPS)[number];
/** "1.5.2 or earlier" is `{ op: "lte", version: "1.5.2" }`. */
export interface VersionRule {
  op: VersionOp;
  version: string;
}

/** When a learner last solved a problem; the "inactive" ones include learners who never have. */
export const PRACTISED = ["active7", "active30", "inactive7", "inactive30", "never"] as const;
export type Practised = (typeof PRACTISED)[number];

/** Which of a learner's registered devices a push goes to. */
export interface DeviceRules {
  platform: "all" | "ios" | "web";
  /** The iOS app's version. */
  appVersion?: VersionRule | undefined;
  /** The iPhone or iPad's iOS version. */
  osVersion?: VersionRule | undefined;
  deviceKind?: "phone" | "tablet" | undefined;
}

export interface Audience extends DeviceRules {
  /** Only these learners; everyone when absent. */
  userIds?: readonly string[] | undefined;
  practised?: Practised | undefined;
  /** Leaves out learners who switched reminders off. */
  respectReminders: boolean;
}

/** "1.5.2" or "iOS 18.1" as numbers; null when there's no version in it. */
export const parseVersion = (v: string | null): number[] | null => {
  const found = v ? /\d+(?:\.\d+)*/.exec(v)?.[0] : undefined;
  return found ? found.split(".").map(Number) : null;
};

/** Part by part, with missing parts counting as zero, so 1.5 equals 1.5.0 and 1.10 is later than 1.9. */
export const compareVersions = (a: readonly number[], b: readonly number[]): -1 | 0 | 1 => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
};

/** A version that can't be read satisfies no rule: better to miss a device than push it the wrong message. */
export const satisfiesVersion = (actual: string | null, rule: VersionRule): boolean => {
  const a = parseVersion(actual);
  const b = parseVersion(rule.version);
  if (!a || !b) return false;
  const c = compareVersions(a, b);
  return rule.op === "eq" ? c === 0 : rule.op === "lt" ? c < 0 : rule.op === "lte" ? c <= 0 : rule.op === "gt" ? c > 0 : c >= 0;
};

const describesIosOnly = (r: DeviceRules) => !!(r.appVersion || r.osVersion || r.deviceKind);

/**
 * Whether one registered device is among those the rules pick. The app's
 * version, the iOS version and the kind of device are read from the user agent
 * the iOS app sent when it last registered for push (on every launch), so
 * rules on them only ever match the app.
 */
export const deviceMatches = (rules: DeviceRules, device: { platform: "web" | "ios"; userAgent: string | null }): boolean => {
  if (rules.platform !== "all" && device.platform !== rules.platform) return false;
  if (!describesIosOnly(rules)) return true;
  if (device.platform !== "ios") return false;
  const d = parseDevice(device.userAgent);
  return (
    (!rules.appVersion || satisfiesVersion(d.appVersion, rules.appVersion)) &&
    (!rules.osVersion || satisfiesVersion(d.os, rules.osVersion)) &&
    (!rules.deviceKind || d.kind === rules.deviceKind)
  );
};

const SITE_PATH = /^\/(?![/\\])[\w\-./~#?=&%]*$/;

/**
 * Where a tap on a push may lead: a path on the site, which the iOS app maps to
 * one of its screens ("/learn", "/courses/foundations/fractions"), or an https
 * address somewhere else, such as the app's App Store listing. Nothing that
 * could run script or carry a sign-in.
 */
export const isPushLink = (link: string): boolean => {
  if (SITE_PATH.test(link)) return true;
  if (!/^https:\/\/\S+$/.test(link)) return false;
  try {
    const url = new URL(link);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.includes(".");
  } catch {
    return false;
  }
};

/** What's wrong with an audience, in words for the admin; null when it can be sent to. */
export const audienceProblem = (a: Audience): string | null => {
  if (describesIosOnly(a) && a.platform !== "ios") return "App version, iOS version and device type only apply to the iOS app.";
  if (a.userIds && a.userIds.length === 0) return "Choose at least one learner.";
  return null;
};

/** The versions in use across some devices, newest first, with how many devices are on each. */
export const versionsInUse = (versions: (string | null)[]): { version: string; devices: number }[] => {
  const counts = new Map<string, number>();
  for (const v of versions) {
    const parts = parseVersion(v);
    if (parts) counts.set(parts.join("."), (counts.get(parts.join(".")) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([version, devices]) => ({ version, devices }))
    .sort((x, y) => compareVersions(parseVersion(y.version)!, parseVersion(x.version)!));
};
