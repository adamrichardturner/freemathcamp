import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_LINK_PATHS } from "../src/domain/app-links";
import { notices } from "../src/domain/notifications";
import { planReminder, type ReminderSnapshot } from "../src/domain/reminders";
import { notificationEmail, passwordResetEmail, verificationEmail, type EmailProgress } from "../src/infrastructure/email/templates";

const origin = "https://freemathcamp.app";
const base: ReminderSnapshot = {
  now: new Date("2026-11-30T09:30:00Z"), // Monday morning
  timeZone: "Europe/London",
  name: "Ada Lovelace",
  joinedAt: new Date("2026-10-01T09:00:00Z"),
  lastPracticedAt: new Date("2026-11-29T18:00:00Z"),
  streak: { current: 6, activeToday: false },
  reviewsDue: 0,
  problemsToday: 0,
  dailyGoal: 10,
  problemsThisWeek: 84,
  masteredThisWeek: 3,
  nextLesson: { id: "equivalent-fractions", title: "Equivalent Fractions", unit: "Fractions" },
  remindersToday: 0,
};

/** A learner part-way through the third unit, in a league. */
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
  units: [
    { title: "Number Sense & Arithmetic", total: 8, started: 8, mastered: 8 },
    { title: "Integers & Negative Numbers", total: 4, started: 4, mastered: 4 },
    { title: "Fractions", total: 7, started: 3, mastered: 0 },
    { title: "Decimals & Percentages", total: 5, started: 0, mastered: 0 },
    { title: "Ratios & Proportions", total: 3, started: 0, mastered: 0 },
    { title: "Exponents & Roots", total: 7, started: 0, mastered: 0 },
  ],
  next: { id: "equivalent-fractions", title: "Equivalent Fractions", unit: "Fractions" },
  league: { tier: "Gold", rank: 4, size: 28, xp: 620 },
};

const send = (draft: ReturnType<typeof notices.welcome>, reminder: boolean, extra: { progress?: EmailProgress } = {}) =>
  notificationEmail({
    ...extra,
    name: "Ada Lovelace",
    kind: draft.kind,
    title: draft.title,
    body: draft.body,
    data: draft.data ?? {},
    createdAt: base.now,
    timeZone: base.timeZone,
    link: `${origin}${draft.href}`,
    reminder,
    unsubscribe: reminder ? `${origin}/unsubscribe?token=t` : undefined,
    oneClickUnsubscribe: reminder ? `${origin}/api/email/unsubscribe?token=t` : undefined,
    settings: `${origin}/settings#notifications`,
    origin,
  });

describe("emails", () => {
  it("opens each with its own illustration from the site", () => {
    const art = (html: string) => /\/email\/([a-z]+)\.png/.exec(html)?.[1];
    expect(art(verificationEmail({ name: "Ada", link: `${origin}/verify-email?token=t`, origin }).html)).toBe("verify");
    expect(art(passwordResetEmail({ name: "Ada", link: `${origin}/reset-password?token=t`, origin }).html)).toBe("reset");
    const drafts: [ReturnType<typeof notices.welcome>, string][] = [
      [notices.newSignIn("Safari on iOS", "203.0.113.24"), "signin"],
      [notices.providerLinked("google"), "linked"],
      [notices.passwordChanged(true, 2), "password"],
      [notices.passwordChanged(false, 0), "key"],
      [notices.passwordReset(), "support"],
      [notices.sessionsRevoked(2), "devices"],
      [notices.progressReset("Foundations"), "fresh"],
      [planReminder(base)!, "week"],
      [notices.unitMastered({ id: "integers", title: "Integers & Negative Numbers" }, 2), "unit"],
      [notices.courseMilestone(0.25, 24, 95), "summit"],
      [notices.problemsMilestone(500), "problems"],
      [notices.leagueResult("2026-11-23", "promoted", "Gold", 3), "promoted"],
      [notices.leagueResult("2026-11-23", "demoted", "Silver", 26), "league"],
    ];
    for (const [draft, name] of drafts) expect(art(send(draft, false).html), draft.kind).toBe(name);
    // Every illustration exists in the web app's public folder.
    for (const [, name] of drafts) expect(existsSync(new URL(`../../web/public/email/${name}.png`, import.meta.url)), name).toBe(true);
  });

  it("shows where the learner stands: the week, the course, each unit and their league", () => {
    const mail = send(planReminder(base)!, true, { progress });
    expect(mail.html).toMatch(/Last 7 days[\s\S]*>84<\/b> problems/);
    expect(mail.html).toMatch(/Your Foundations[\s\S]*>13%<\/b> mastered/);
    expect(mail.html).toMatch(/Unit by unit[\s\S]*>2<\/b> of 6 complete/);
    expect(mail.html).toContain("Gold League");
    expect(mail.html).toContain("#4 of 28 · 620 XP");
    expect(mail.text).toContain("Foundations: 12 of 95 lessons mastered (13%)");
    expect(mail.text).toContain("Gold League: #4 of 28, 620 XP this week");
    // Gmail clips a message at 102 kB.
    expect(Buffer.byteLength(mail.html)).toBeLessThan(60_000);
  });

  it("links every shortcut to a page the app opens, and says so", () => {
    const mail = send(planReminder(base)!, true, { progress });
    const hrefs = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!).filter((h) => h.startsWith(origin));
    for (const path of ["/progress", "/learn", "/courses/foundations", "/leagues", "/courses/foundations/equivalent-fractions"]) expect(hrefs).toContain(`${origin}${path}`);
    // Only these stay on the web; everything else has a screen in the app.
    const webOnly = /^\/(unsubscribe|privacy|terms|forgot-password|reset-password|email\/|$)/;
    const opens = (path: string) => APP_LINK_PATHS.some((p) => (p.endsWith("/*") ? path.startsWith(p.slice(0, -1)) : path.split(/[?#]/)[0] === p));
    for (const h of hrefs) {
      const path = h.slice(origin.length) || "/";
      expect(webOnly.test(path) || opens(path), path).toBe(true);
    }
    expect(mail.html).toContain("Opens in the app when it&#39;s installed");
    expect(mail.text).toContain("Get the app: https://apps.apple.com/");
    expect(passwordResetEmail({ name: "Ada", link: `${origin}/reset-password?token=t`, origin }).html).toContain("This link opens the website.");
  });

  it("celebrates a milestone with its number and what comes next", () => {
    const problems = send(notices.problemsMilestone(500), true, { progress });
    expect(problems.html).toMatch(/>500<[\s\S]*problems solved[\s\S]*Next milestone: 1,000/);
    const course = send(notices.courseMilestone(0.25, 24, 95), true, { progress });
    expect(course.html).toMatch(/>25%<[\s\S]*of Foundations mastered[\s\S]*24 of 95 lessons/);
    const unit = send(notices.unitMastered({ id: "integers", title: "Integers & Negative Numbers" }, 2), true, { progress });
    expect(unit.html).toMatch(/>Unit 2<[\s\S]*All 4 lessons/);
    expect(unit.html).toContain("Equivalent Fractions");
    const league = send(notices.leagueResult("2026-11-23", "promoted", "Gold", 3), true, { progress });
    expect(league.html).toContain("Finished #3 last week");
  });

  it("keeps a learner's progress out of the confirm-email and brings it to the reset email", () => {
    expect(verificationEmail({ name: "Ada", link: `${origin}/verify-email?token=t`, origin }).html).toContain("Number Sense &amp; Arithmetic");
    const reset = passwordResetEmail({ name: "Ada", link: `${origin}/reset-password?token=t`, origin, progress });
    expect(reset.html).toMatch(/Waiting for you[\s\S]*>12<\/b> of 95 lessons mastered/);
    expect(reset.text).toContain("Streak: 6 days");
    // Someone who hasn't started has nothing waiting.
    expect(passwordResetEmail({ name: "Ada", link: `${origin}/reset-password?token=t`, origin, progress: { ...progress, started: 0, mastered: 0 } }).html).not.toContain("Waiting for you");
  });

  it("says what to do if a security change wasn't the learner's", () => {
    const mail = send(notices.passwordChanged(true, 2), false, { progress });
    expect(mail.html).toContain("If it wasn&#39;t you");
    expect(mail.html).toContain("2 other devices");
    expect(mail.html).toContain("Your progress is safe");
    expect(mail.text).toContain("If this wasn't you:");
  });

  it("puts the week's numbers and the next lesson in the weekly summary", () => {
    const draft = planReminder(base)!;
    expect(draft).toMatchObject({ kind: "weekly_summary", data: { problems: 84, mastered: 3, streak: 6 } });
    const mail = send(draft, true);
    expect(mail.html).toMatch(/>84<[\s\S]*problems solved[\s\S]*>3<[\s\S]*lessons mastered[\s\S]*>6<[\s\S]*day streak/);
    expect(mail.html).toContain("Equivalent Fractions");
    expect(mail.text).toContain("84 problems solved");
    expect(mail.headers).toMatchObject({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect(mail.html).toContain("Unsubscribe from all optional emails");
  });

  it("links the first-lesson nudge straight to the lesson", () => {
    const draft = planReminder({ ...base, now: new Date("2026-12-01T10:00:00Z"), joinedAt: new Date("2026-11-30T08:00:00Z"), lastPracticedAt: null, problemsThisWeek: 0 })!;
    const mail = send(draft, true);
    expect(draft.kind).toBe("reminder_start");
    expect(mail.html).toContain(`href="${origin}/courses/foundations/equivalent-fractions"`);
    expect(mail.html).toContain("Start your first lesson");
    expect(mail.html).toContain("Fractions · about 10 minutes");
  });

  it("spells out the device, address and time of a new sign-in, with no unsubscribe", () => {
    const mail = send(notices.newSignIn("Safari on iOS", "203.0.113.24"), false);
    expect(mail.html).toContain("Safari on iOS");
    expect(mail.html).toContain("203.0.113.24");
    expect(mail.html).toContain("Mon 30 Nov, 09:30 GMT");
    expect(mail.text).toContain("Device: Safari on iOS");
    expect(mail.html).toContain(`${origin}/forgot-password`);
    expect(mail.html).not.toContain("Unsubscribe");
    expect(mail.headers).toBeUndefined();
  });

  it("escapes whatever a learner typed", () => {
    const html = verificationEmail({ name: `<img src=x onerror=alert(1)>`, link: `${origin}/verify-email?token=a&b="c"`, origin }).html;
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
    expect(html).toContain("token=a&amp;b=&quot;c&quot;");
    const mail = send({ kind: "new_sign_in", title: "New sign-in", body: "x", href: "/settings", data: { device: "<b>evil</b>" } }, false);
    expect(mail.html).not.toContain("<b>evil</b>");
  });

  it("still renders notifications stored before emails carried data", () => {
    const mail = notificationEmail({ name: "Ada", kind: "weekly_summary", title: "Your week in maths", body: "Last week you solved 5 problems.", link: `${origin}/progress`, reminder: true, settings: `${origin}/settings`, origin });
    expect(mail.html).toContain("Your week in maths");
    expect(mail.html).not.toContain("undefined");
    expect(notificationEmail({ name: "Ada", kind: "something_new", title: "T", body: "B", link: origin, reminder: false, settings: origin, origin }).html).toContain("/email/security.png");
  });
});
