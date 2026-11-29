/** Where a request came from: a browser, or the FreeMathCamp iOS app. */
export type ClientPlatform = "web" | "ios";
export type SignupMethod = "password" | "google" | "apple";

export interface DeviceInfo {
  platform: ClientPlatform;
  kind: "phone" | "tablet" | "desktop" | "unknown";
  /** "iPhone 16 Pro" from the app; "iPhone", "iPad" or null from a browser. */
  model: string | null;
  /** "iOS 18.1", "macOS", "Windows", "Android 15". */
  os: string | null;
  /** "Chrome 131"; null in the app. */
  browser: string | null;
  /** The iOS app's version; null in a browser. */
  appVersion: string | null;
  /** One line for a list: "iPhone 16 Pro · iOS 18.1 · app 1.0.1" or "Chrome 131 on macOS". */
  label: string;
}

const version = (ua: string, re: RegExp) => re.exec(ua)?.[1]?.replace(/_/g, ".") ?? null;
const join = (name: string, v: string | null) => (v ? `${name} ${v}` : name);

/**
 * Reads a stored user agent. The iOS app describes itself exactly
 * ("FreeMathCamp/1.0.1 iOS (iPhone 16 Pro; iOS 18.1; phone)"; older builds
 * stop after "iOS"); browsers are recognised by the usual markers. Browsers
 * reveal less than they used to (an iPad's Safari calls itself a Mac), so
 * this is a description, not proof.
 */
export const parseDevice = (ua: string | null): DeviceInfo => {
  if (!ua) return { platform: "web", kind: "unknown", model: null, os: null, browser: null, appVersion: null, label: "Unknown device" };

  const app = /^FreeMathCamp\/(\S+) iOS(?: \(([^;)]+); iOS ([^;)]+); (phone|tablet|device)\))?/.exec(ua);
  if (app || /^FreeMathCamp\/|CFNetwork/.test(ua)) {
    const [, appVersion = null, model = null, osVersion = null, kind] = app ?? [];
    const os = join("iOS", osVersion && osVersion !== "unknown" ? osVersion : null);
    const known = model && model !== "unknown" ? model : null;
    return {
      platform: "ios",
      kind: kind === "phone" || kind === "tablet" ? kind : "unknown",
      model: known,
      os,
      browser: null,
      appVersion,
      label: [known ?? "iPhone or iPad", os, appVersion && `app ${appVersion}`].filter(Boolean).join(" · "),
    };
  }

  const browser =
    (/Edg(?:e|A|iOS)?\/(\d+)/.test(ua) && join("Edge", version(ua, /Edg(?:e|A|iOS)?\/(\d+)/))) ||
    (/OPR\/(\d+)/.test(ua) && join("Opera", version(ua, /OPR\/(\d+)/))) ||
    (/(?:Firefox|FxiOS)\/(\d+)/.test(ua) && join("Firefox", version(ua, /(?:Firefox|FxiOS)\/(\d+)/))) ||
    (/(?:Chrome|CriOS)\/(\d+)/.test(ua) && join("Chrome", version(ua, /(?:Chrome|CriOS)\/(\d+)/))) ||
    (/Safari\//.test(ua) && join("Safari", version(ua, /Version\/(\d+(?:\.\d+)?)/))) ||
    null;

  const [kind, model, os]: [DeviceInfo["kind"], string | null, string | null] = /iPhone|iPod/.test(ua)
    ? ["phone", "iPhone", join("iOS", version(ua, /OS (\d+(?:_\d+)?)/))]
    : /iPad/.test(ua)
      ? ["tablet", "iPad", join("iPadOS", version(ua, /OS (\d+(?:_\d+)?)/))]
      : /Android/.test(ua)
        ? [/Mobile/.test(ua) ? "phone" : "tablet", null, join("Android", version(ua, /Android (\d+(?:\.\d+)?)/))]
        : /CrOS/.test(ua)
          ? ["desktop", null, "ChromeOS"]
          : /Mac OS X|Macintosh/.test(ua)
            ? ["desktop", "Mac", "macOS"]
            : /Windows/.test(ua)
              ? ["desktop", null, "Windows"]
              : /Linux/.test(ua)
                ? ["desktop", null, "Linux"]
                : ["unknown", null, null];

  return { platform: "web", kind, model, os, browser, appVersion: null, label: browser && os ? `${browser} on ${os}` : (browser ?? os ?? ua.slice(0, 60)) };
};
