import { describe, expect, it } from "vitest";
import { APP_LINK_PATHS, appleAppSiteAssociation } from "../src/domain/app-links";
import { parseDevice } from "../src/domain/devices";
import { notices } from "../src/domain/notifications";
import { planReminder } from "../src/domain/reminders";
import { apnsPayload } from "../src/infrastructure/push/gateway";

describe("parseDevice", () => {
  it("reads what the iOS app says about itself", () => {
    expect(parseDevice("FreeMathCamp/1.0.1 iOS (iPad Pro 13-inch M4; iOS 18.2; tablet)")).toMatchObject({
      platform: "ios",
      kind: "tablet",
      model: "iPad Pro 13-inch M4",
      os: "iOS 18.2",
      appVersion: "1.0.1",
      browser: null,
      label: "iPad Pro 13-inch M4 · iOS 18.2 · app 1.0.1",
    });
  });

  it("still recognises app builds from before the device details", () => {
    expect(parseDevice("FreeMathCamp/1.0 iOS")).toMatchObject({ platform: "ios", kind: "unknown", model: null, os: "iOS", appVersion: "1.0", label: "iPhone or iPad · iOS · app 1.0" });
    expect(parseDevice("FreeMathCamp/7 CFNetwork/1568.200.51 Darwin/24.1.0").platform).toBe("ios");
  });

  it("describes browsers by name, version and system", () => {
    const cases: [string, object][] = [
      ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", { kind: "phone", model: "iPhone", os: "iOS 18.1", browser: "Safari 18.1" }],
      ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", { kind: "desktop", os: "macOS", browser: "Chrome 131", label: "Chrome 131 on macOS" }],
      ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", { kind: "desktop", os: "Windows", browser: "Edge 131" }],
      ["Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36", { kind: "phone", os: "Android 15", browser: "Chrome 131" }],
      ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", { kind: "desktop", os: "Linux", browser: "Firefox 133" }],
    ];
    for (const [ua, expected] of cases) expect(parseDevice(ua), ua).toMatchObject({ platform: "web", appVersion: null, ...expected });
  });

  it("copes with nothing or nonsense", () => {
    expect(parseDevice(null)).toMatchObject({ platform: "web", kind: "unknown", label: "Unknown device" });
    expect(parseDevice("curl/8.7.1")).toMatchObject({ platform: "web", kind: "unknown", label: "curl/8.7.1" });
  });
});

describe("app links", () => {
  const paths = appleAppSiteAssociation("TEAM123456", "com.freemathcamp.app").applinks.details[0]!.components.map((c) => c["/"]);

  it("names the app and the site paths it opens", () => {
    expect(appleAppSiteAssociation("TEAM123456", "com.freemathcamp.app").applinks.details[0]!.appIDs).toEqual(["TEAM123456.com.freemathcamp.app"]);
    expect(paths).toEqual(expect.arrayContaining(["/courses/*", "/learn", "/verify-email"]));
    // Links that only make sense on the web stay there.
    for (const web of ["/reset-password", "/unsubscribe", "/privacy", "/terms", "/admin", "/login"]) expect(paths).not.toContain(web);
  });

  it("covers every place a notification or reminder can lead", () => {
    const covered = (href: string) => {
      const path = href.split(/[?#]/)[0]!;
      return APP_LINK_PATHS.some((p) => (p.endsWith("/*") ? path.startsWith(p.slice(0, -1)) : path === p));
    };
    const lesson = { id: "division", title: "Division" };
    const drafts = [
      notices.welcome("Ada", true),
      notices.newSignIn("Chrome on macOS", "203.0.113.1"),
      notices.providerLinked("apple"),
      notices.passwordChanged(true, 1),
      notices.sessionsRevoked(1),
      notices.progressReset("Foundations"),
      notices.lessonCompleted(lesson, lesson, true),
      notices.leagueResult("2026-11-23", "promoted", "Silver", 2),
      notices.courseMilestone(0.5, 47, 95),
      planReminder({
        now: new Date("2026-12-01T10:00:00Z"),
        timeZone: "UTC",
        name: "Ada",
        joinedAt: new Date("2026-11-30T08:00:00Z"),
        lastPracticedAt: null,
        streak: { current: 0, activeToday: false },
        reviewsDue: 0,
        problemsToday: 0,
        dailyGoal: 10,
        problemsThisWeek: 0,
        masteredThisWeek: 0,
        nextLesson: lesson,
        remindersToday: 0,
      })!,
    ];
    for (const d of drafts) expect(covered(d.href!), `${d.kind} → ${d.href}`).toBe(true);
  });
});

describe("apnsPayload", () => {
  const message = { id: "5f0c0e1e-58a7-4a55-9d0c-3a8f2b3f7c11", kind: "league_result", category: "progress" as const, title: "Week over", body: "You finished 3rd.", href: "/leagues", badge: 2 };

  it("shows the alert through Apple's own keys", () => {
    expect(apnsPayload(message).aps).toEqual({ alert: { title: "Week over", body: "You finished 3rd." }, badge: 2, sound: "default", "thread-id": "progress" });
  });

  it("carries where a tap leads as an object under body, the only place the app's notification library reads", () => {
    const p = apnsPayload(message);
    // Text here instead of an object leaves the app with no data at all, and every tap fails.
    expect(p.body).toEqual({ id: message.id, kind: "league_result", category: "progress", href: "/leagues" });
    expect(p).toMatchObject({ id: message.id, href: "/leagues" });
  });
});
