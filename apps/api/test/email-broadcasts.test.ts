import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emailAudienceProblem, learnerMatches, newestAppVersion, platformsOf } from "../src/domain/email-broadcasts";
import { announcementEmail, EMAIL_ART, type AnnouncementContent, type EmailProgress } from "../src/infrastructure/email/templates";

/** Who an admin's email is aimed at and how it's written. The API around it is tested in admin.test.ts. */

const app = (version: string) => `FreeMathCamp/${version} iOS (iPhone 16 Pro; iOS 18.1; phone)`;
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const learner = (agents: string[], signupPlatform: "web" | "ios" | null = null) => ({ signupPlatform, agents });

describe("where a learner uses FreeMathCamp", () => {
  it("reads it from where they signed up, where they're signed in and where push is on", () => {
    expect([...platformsOf(learner([CHROME], "ios"))].sort()).toEqual(["ios", "web"]);
    expect([...platformsOf(learner([app("1.5.2")]))]).toEqual(["ios"]);
    // Signed out everywhere and older than the record of where accounts were made: nothing is known.
    expect(platformsOf(learner([])).size).toBe(0);
  });

  it("takes the newest version of the app they're known to have", () => {
    expect(newestAppVersion([app("1.5.2"), CHROME, app("1.10.0"), app("1.9.3")])).toBe("1.10.0");
    expect(newestAppVersion([CHROME])).toBeNull();
    // An app that never said its version can't be placed.
    expect(newestAppVersion(["FreeMathCamp/1.0 CFNetwork/1568 Darwin/24.0"])).toBeNull();
  });
});

describe("which learners an email is for", () => {
  const onBoth = learner([app("1.6.0"), CHROME], "web");
  const onWeb = learner([CHROME], "web");
  const onApp = learner([app("1.5.1")], "ios");
  const unknown = learner([]);

  it("picks by platform", () => {
    const picked = (platform: "all" | "ios" | "web" | "web_only") => [onBoth, onWeb, onApp, unknown].map((l) => learnerMatches({ platform }, l));
    expect(picked("all")).toEqual([true, true, true, true]);
    expect(picked("ios")).toEqual([true, false, true, false]);
    expect(picked("web")).toEqual([true, true, false, false]);
    // The web without the app: who an invitation to get the app is for.
    expect(picked("web_only")).toEqual([false, true, false, false]);
  });

  it("picks the iOS app by the newest version a learner has", () => {
    const older = { platform: "ios" as const, appVersion: { op: "lt" as const, version: "1.6.0" } };
    expect(learnerMatches(older, onApp)).toBe(true);
    expect(learnerMatches(older, onBoth)).toBe(false);
    // Updated on one device: they have the new version, so they aren't asked to update.
    expect(learnerMatches(older, learner([app("1.5.1"), app("1.6.0")]))).toBe(false);
    // Signed up in the app, but it never said which version: left out rather than guessed at.
    expect(learnerMatches(older, learner([], "ios"))).toBe(false);
  });

  it("refuses an audience that can't mean anything", () => {
    expect(emailAudienceProblem({ platform: "all", respectOptOut: true })).toBeNull();
    expect(emailAudienceProblem({ platform: "ios", appVersion: { op: "lt", version: "1.6" }, respectOptOut: true })).toBeNull();
    expect(emailAudienceProblem({ platform: "web", appVersion: { op: "lt", version: "1.6" }, respectOptOut: true })).toMatch(/only applies to learners on the iOS app/);
    expect(emailAudienceProblem({ platform: "all", userIds: [], respectOptOut: false })).toMatch(/at least one learner/);
  });
});

const origin = "https://freemathcamp.app";
const message: AnnouncementContent = {
  subject: "Version 1.6 is here",
  preheader: null,
  eyebrow: "What's new",
  heading: "Practice modes, and a faster start",
  body: "There's a new way to practise.\n\n- Challenge mode for a **harder** set\n- Reviews that fit your day\n\n1. Update the app\n2. Open a lesson\n\nRead more at https://freemathcamp.app/articles?from=email&x=1.\nSecond line.",
  art: "news",
  button: { label: "See what's new", href: `${origin}/learn` },
  greeting: true,
  progress: false,
};
const write = (patch: Partial<AnnouncementContent> = {}, extra: { optional?: boolean; progress?: EmailProgress } = {}) =>
  announcementEmail({
    name: "Ada Lovelace",
    message: { ...message, ...patch },
    optional: extra.optional ?? true,
    unsubscribe: `${origin}/unsubscribe?token=t`,
    oneClickUnsubscribe: `${origin}/api/email/unsubscribe?token=t`,
    settings: `${origin}/settings#notifications`,
    origin,
    progress: extra.progress,
  });

const progress: EmailProgress = {
  course: "Foundations",
  total: 95,
  started: 15,
  mastered: 12,
  problems: 412,
  streak: { current: 6, longest: 11 },
  reviewsDue: 4,
  dailyGoal: 10,
  week: [12, 0, 16, 9, 21, 14, 12].map((problems, i) => ({ day: `2026-11-${24 + i}`, problems })),
  units: [{ title: "Number Sense & Arithmetic", total: 8, started: 8, mastered: 8 }],
  next: { id: "equivalent-fractions", title: "Equivalent Fractions", unit: "Fractions" },
  league: null,
};

describe("an email the admin writes", () => {
  it("is laid out like every other, with its own illustration, heading and button", () => {
    const mail = write();
    expect(mail.subject).toBe("Version 1.6 is here");
    expect(mail.html).toContain(`${origin}/email/news.png`);
    expect(mail.html).toContain("What&#39;s new");
    expect(mail.html).toContain("Practice modes, and a faster start</h1>");
    expect(mail.html).toContain("Hi Ada,");
    expect(mail.html).toMatch(new RegExp(`href="${origin}/learn"[^>]*>See what&#39;s new &rarr;`));
    expect(mail.text).toContain("Hi Ada,\n\nThere's a new way to practise.");
    expect(mail.text).toContain(`See what's new: ${origin}/learn`);
    // Every illustration on offer exists in the web app's public folder.
    for (const art of EMAIL_ART) expect(existsSync(new URL(`../../web/public/email/${art}.png`, import.meta.url)), art).toBe(true);
  });

  it("turns lists, bold and web addresses into the layout's own pieces", () => {
    const { html } = write();
    expect(html).toContain("&#10003;");
    expect(html).toMatch(/Challenge mode for a <b[^>]*>harder<\/b> set/);
    expect(html).toMatch(/>1<\/div>[\s\S]*Update the app[\s\S]*>2<\/div>[\s\S]*Open a lesson/);
    // The address is a link, without the full stop that ended the sentence; a single line break is kept.
    expect(html).toContain(`<a href="https://freemathcamp.app/articles?from=email&amp;x=1" `);
    expect(html).toContain("x=1</a>.<br>Second line.");
  });

  it("uses the opening of the message beside the subject unless a line was written for it", () => {
    expect(write().html).toContain("There&#39;s a new way to practise.&nbsp;");
    expect(write({ preheader: "Two new modes." }).html).toContain("Two new modes.&nbsp;");
    expect(write({ body: "- **First** point\n- Second" }).html).toContain(">First point Second&nbsp;");
  });

  it("carries an unsubscribe link when it's optional, and says why when it isn't", () => {
    const optional = write();
    expect(optional.html).toContain("optional emails are switched on");
    expect(optional.html).toContain(`${origin}/unsubscribe?token=t`);
    expect(optional.headers).toEqual({ "List-Unsubscribe": `<${origin}/api/email/unsubscribe?token=t>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    const notice = write({}, { optional: false });
    expect(notice.html).toContain("sent whatever your email settings");
    expect(notice.html).not.toContain("Unsubscribe");
    expect(notice.text).not.toContain("Unsubscribe");
    expect(notice.headers).toBeUndefined();
  });

  it("shows a learner where they stand only when asked to", () => {
    expect(write({}, { progress }).html).not.toContain("Where you are");
    const mail = write({ progress: true }, { progress });
    expect(mail.html).toMatch(/Next up[\s\S]*Equivalent Fractions[\s\S]*Where you are[\s\S]*>13%<\/b> mastered[\s\S]*Last 7 days/);
    expect(mail.text).toContain("Foundations: 12 of 95 lessons mastered (13%)");
    // Someone who hasn't started is shown where the course begins.
    const fresh = write({ progress: true });
    expect(fresh.html).toContain("Your first lesson");
    expect(fresh.html).not.toContain("Where you are");
    expect(write({ greeting: false }).html).not.toContain("Hi Ada,");
  });

  it("escapes whatever was typed", () => {
    const mail = write({ subject: "<b>Sale</b>", eyebrow: "<i>x</i>", heading: `"Quoted" & <script>alert(1)</script>`, body: `<img src=x onerror=alert(1)>\n\n- <u>item</u> https://evil.example/"><script>`, button: { label: "<Go>", href: `${origin}/learn?a=1&b="2"` } });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<img src=x");
    expect(mail.html).not.toContain("<u>item</u>");
    expect(mail.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(mail.html).toContain(`href="https://evil.example/"`);
    expect(mail.html).toContain("a=1&amp;b=&quot;2&quot;");
    expect(mail.html).toContain("&lt;Go&gt; &rarr;");
  });
});
