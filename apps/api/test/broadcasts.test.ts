import { describe, expect, it } from "vitest";
import { audienceProblem, compareVersions, deviceMatches, isPushLink, parseVersion, satisfiesVersion, versionsInUse, type DeviceRules } from "../src/domain/broadcasts";

/** Who an admin's push is aimed at. The API around it is tested in admin.test.ts, delivery in notifications.test.ts. */

const app = (version: string, device = "iPhone 16 Pro", ios = "18.1", kind = "phone") => ({ platform: "ios" as const, userAgent: `FreeMathCamp/${version} iOS (${device}; iOS ${ios}; ${kind})` });
const browser = { platform: "web" as const, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };
const all: DeviceRules = { platform: "all" };

describe("versions", () => {
  it("reads a version out of whatever surrounds it", () => {
    expect(parseVersion("1.5.2")).toEqual([1, 5, 2]);
    expect(parseVersion("iOS 18.1")).toEqual([18, 1]);
    expect(parseVersion("iOS")).toBeNull();
    expect(parseVersion(null)).toBeNull();
  });

  it("compares part by part, not as text", () => {
    expect(compareVersions([1, 10], [1, 9])).toBe(1);
    expect(compareVersions([1, 5], [1, 5, 0])).toBe(0);
    expect(compareVersions([1, 5], [1, 5, 1])).toBe(-1);
    expect(compareVersions([2], [1, 99, 99])).toBe(1);
  });

  it("applies each rule", () => {
    const on = (op: "eq" | "lt" | "lte" | "gt" | "gte") => ["1.5.1", "1.5.2", "1.6.0"].filter((v) => satisfiesVersion(v, { op, version: "1.5.2" }));
    expect(on("eq")).toEqual(["1.5.2"]);
    expect(on("lt")).toEqual(["1.5.1"]);
    expect(on("lte")).toEqual(["1.5.1", "1.5.2"]);
    expect(on("gt")).toEqual(["1.6.0"]);
    expect(on("gte")).toEqual(["1.5.2", "1.6.0"]);
    // A version that can't be read matches nothing, either way round.
    expect(satisfiesVersion(null, { op: "lte", version: "9" })).toBe(false);
    expect(satisfiesVersion("1.0", { op: "gte", version: "latest" })).toBe(false);
  });

  it("lists the versions in use, newest first", () => {
    expect(versionsInUse(["1.5.2", "1.10.0", "1.5.2", null, "1.9"])).toEqual([
      { version: "1.10.0", devices: 1 },
      { version: "1.9", devices: 1 },
      { version: "1.5.2", devices: 2 },
    ]);
  });
});

describe("which devices a push is for", () => {
  it("picks by platform", () => {
    expect(deviceMatches(all, app("1.5.2"))).toBe(true);
    expect(deviceMatches(all, browser)).toBe(true);
    expect(deviceMatches({ platform: "ios" }, browser)).toBe(false);
    expect(deviceMatches({ platform: "web" }, app("1.5.2"))).toBe(false);
    expect(deviceMatches({ platform: "web" }, browser)).toBe(true);
  });

  it("picks the iOS app by its version", () => {
    const earlier: DeviceRules = { platform: "ios", appVersion: { op: "lte", version: "1.5.2" } };
    expect(deviceMatches(earlier, app("1.5.1"))).toBe(true);
    expect(deviceMatches(earlier, app("1.5.2"))).toBe(true);
    expect(deviceMatches(earlier, app("1.6.0"))).toBe(false);
    expect(deviceMatches({ platform: "ios", appVersion: { op: "gte", version: "1.6" } }, app("1.6.0"))).toBe(true);
    // An app that registered without saying what it is can't be placed, so it's left out.
    expect(deviceMatches(earlier, { platform: "ios", userAgent: null })).toBe(false);
    expect(deviceMatches(earlier, { platform: "ios", userAgent: "FreeMathCamp/1.0 CFNetwork/1568 Darwin/24.0" })).toBe(false);
  });

  it("picks by iOS version and by iPhone or iPad", () => {
    expect(deviceMatches({ platform: "ios", osVersion: { op: "lt", version: "18" } }, app("1.5.2", "iPhone 13", "17.6.1"))).toBe(true);
    expect(deviceMatches({ platform: "ios", osVersion: { op: "lt", version: "18" } }, app("1.5.2"))).toBe(false);
    expect(deviceMatches({ platform: "ios", deviceKind: "tablet" }, app("1.5.2", "iPad Air", "18.1", "tablet"))).toBe(true);
    expect(deviceMatches({ platform: "ios", deviceKind: "tablet" }, app("1.5.2"))).toBe(false);
    // Every rule has to hold.
    expect(deviceMatches({ platform: "ios", deviceKind: "phone", appVersion: { op: "eq", version: "1.5.2" }, osVersion: { op: "gte", version: "18" } }, app("1.5.2"))).toBe(true);
    expect(deviceMatches({ platform: "ios", deviceKind: "phone", appVersion: { op: "eq", version: "1.5.1" }, osVersion: { op: "gte", version: "18" } }, app("1.5.2"))).toBe(false);
  });

  it("never matches a browser on a rule about the app", () => {
    expect(deviceMatches({ platform: "all", appVersion: { op: "gte", version: "1" } }, browser)).toBe(false);
  });

  it("refuses an audience that can't mean anything", () => {
    expect(audienceProblem({ platform: "all", respectReminders: true })).toBeNull();
    expect(audienceProblem({ platform: "ios", appVersion: { op: "lte", version: "1.5" }, respectReminders: true })).toBeNull();
    expect(audienceProblem({ platform: "all", appVersion: { op: "lte", version: "1.5" }, respectReminders: true })).toMatch(/only apply to the iOS app/);
    expect(audienceProblem({ platform: "web", deviceKind: "phone", respectReminders: true })).toMatch(/only apply to the iOS app/);
    expect(audienceProblem({ platform: "all", userIds: [], respectReminders: false })).toMatch(/at least one learner/);
  });
});

describe("where a tap may lead", () => {
  it("takes a page of the site or an https address elsewhere", () => {
    for (const link of ["/learn", "/courses/foundations/fractions", "/settings#notifications", "https://apps.apple.com/app/freemathcamp/id6829382170", "https://example.com/survey?id=4"])
      expect(isPushLink(link), link).toBe(true);
  });

  it("refuses anything else", () => {
    for (const link of ["", "learn", "//evil.example", "/\\evil.example", "http://insecure.example", "https://", "https://localhost", "https://user:secret@evil.example", "https://evil.example/a b", "javascript:alert(1)", "itms-apps://apps.apple.com/app/id1"])
      expect(isPushLink(link), link).toBe(false);
  });
});
