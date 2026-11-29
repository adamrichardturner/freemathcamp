import { describe, expect, it } from "vitest";
import { notices } from "../src/domain/notifications";
import { planReminder, type ReminderSnapshot } from "../src/domain/reminders";
import { notificationEmail, passwordResetEmail, verificationEmail } from "../src/infrastructure/email/templates";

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

const send = (draft: ReturnType<typeof notices.welcome>, reminder: boolean) =>
  notificationEmail({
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
    expect(verificationEmail({ name: "Ada", link: `${origin}/verify-email?token=t`, origin }).html).toContain(`${origin}/email/verify.png`);
    expect(passwordResetEmail({ name: "Ada", link: `${origin}/reset-password?token=t`, origin }).html).toContain(`${origin}/email/reset.png`);
    expect(send(notices.newSignIn("Safari on iOS", "203.0.113.24"), false).html).toContain(`${origin}/email/security.png`);
    expect(send(notices.progressReset("Foundations"), false).html).toContain(`${origin}/email/fresh.png`);
    expect(send(planReminder(base)!, true).html).toContain(`${origin}/email/week.png`);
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
