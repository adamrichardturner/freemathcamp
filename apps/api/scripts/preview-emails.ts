/**
 * Writes every email the API can send to a folder as HTML, with an index, so
 * the designs can be checked in a browser:
 *
 *   pnpm --filter @fmc/api emails [outDir] [origin]
 *
 * `origin` is where the artwork is served from (the web app; default
 * http://localhost:3000, so run `pnpm dev:web` alongside).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { notices, TOPIC_EMAIL_LABEL, topicOf } from "../src/domain/notifications";
import { planReminder, type ReminderSnapshot } from "../src/domain/reminders";
import { courses } from "@fmc/curriculum";
import { announcementEmail, notificationEmail, passwordResetEmail, verificationEmail, type AnnouncementContent, type EmailProgress } from "../src/infrastructure/email/templates";

const out = process.argv[2] ?? ".email-preview";
const origin = process.argv[3] ?? "http://localhost:3000";
const name = "Ada Lovelace";

const snapshot: ReminderSnapshot = {
  now: new Date("2026-11-30T09:30:00Z"), // a Monday morning
  timeZone: "Europe/London",
  name,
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
/** A learner a few units in, for the progress every email shows. */
const mastered = [8, 4, 5, 1];
const progress: EmailProgress = {
  course: "Foundations",
  total: courses[0]!.units.reduce((n, u) => n + u.exercises.length, 0),
  started: 21,
  mastered: 18,
  problems: 412,
  streak: { current: 6, longest: 11 },
  reviewsDue: 4,
  dailyGoal: 10,
  week: [12, 0, 16, 9, 21, 14, 12].map((problems, i) => ({ day: new Date(snapshot.now.getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10), problems })),
  units: courses[0]!.units.map((u, i) => ({ title: u.title, total: u.exercises.length, mastered: mastered[i] ?? 0, started: Math.min(u.exercises.length, (mastered[i] ?? 0) + (i === 2 || i === 3 ? 2 : 0)) })),
  next: { id: "equivalent-fractions", title: "Equivalent Fractions", unit: "Fractions" },
  league: { tier: "Gold", rank: 4, size: 28, xp: 620 },
};
const daysAgo = (n: number) => new Date(snapshot.now.getTime() - n * 86_400_000);
const reminder = (label: string, patch: Partial<ReminderSnapshot>) => {
  const draft = planReminder({ ...snapshot, ...patch });
  if (!draft) throw new Error(`No reminder planned for "${label}"`);
  return draft;
};

const drafts = [
  reminder("weekly summary", {}),
  reminder("first lesson", { now: new Date("2026-12-01T10:00:00Z"), joinedAt: new Date("2026-11-30T08:00:00Z"), lastPracticedAt: null, problemsThisWeek: 0 }),
  reminder("away 4 days", { now: new Date("2026-12-01T10:00:00Z"), lastPracticedAt: daysAgo(3), problemsThisWeek: 0 }),
  reminder("away 30 days", { now: new Date("2026-12-01T10:00:00Z"), lastPracticedAt: daysAgo(31), problemsThisWeek: 0 }),
  notices.newSignIn("Safari on iOS", "203.0.113.24"),
  notices.providerLinked("google"),
  notices.passwordChanged(true, 2),
  notices.passwordResetByLink(1),
  notices.passwordReset(),
  notices.sessionsRevoked(2),
  notices.passwordChanged(false, 0),
  notices.providerLinked("apple"),
  notices.progressReset("Foundations"),
  notices.unitMastered({ id: "integers", title: "Integers & Negative Numbers" }, 2),
  notices.courseMilestone(0.25, 24, 95),
  notices.problemsMilestone(500),
  notices.leagueResult("2026-11-23", "promoted", "Gold", 3),
  notices.leagueResult("2026-11-23", "demoted", "Silver", 26),
];
/** Kinds that carry an unsubscribe link: everything but account and security notices. */
const OPTIONAL = /^(reminder_|weekly_summary|unit_mastered|course_milestone|problems_milestone|league_result)/;

/** Emails written in the admin's Email Management: one that's optional, one sent as a notice. */
const announcement = (message: AnnouncementContent, optional: boolean) =>
  announcementEmail({
    name,
    message,
    optional,
    unsubscribe: `${origin}/unsubscribe?token=preview`,
    oneClickUnsubscribe: `${origin}/api/email/unsubscribe?token=preview`,
    settings: `${origin}/settings#notifications`,
    origin,
    progress,
  });
const whatsNew: AnnouncementContent = {
  subject: "New in FreeMathCamp: challenge mode",
  preheader: null,
  eyebrow: "What's new",
  heading: "A harder set, when you want one",
  body: "We've added a new way to practise, and made a few things quicker.\n\n- **Challenge mode** for a harder set of problems\n- Reviews that fit the time you have\n- Lessons that open faster on a slow connection\n\nIt's all there the next time you open a lesson.",
  art: "news",
  button: { label: "Try it now", href: `${origin}/learn` },
  greeting: true,
  progress: true,
};
const maintenance: AnnouncementContent = {
  subject: "FreeMathCamp will be offline for an hour on Sunday",
  preheader: null,
  eyebrow: "Service notice",
  heading: "A short pause on Sunday morning",
  body: "FreeMathCamp will be offline on Sunday from 6am to 7am UTC while we move to faster servers.\n\nYour progress and streak are safe: a day we're offline never breaks a streak.",
  art: "security",
  button: { label: "Open FreeMathCamp", href: `${origin}/learn` },
  greeting: true,
  progress: false,
};

const emails: [string, { subject: string; html: string }][] = [
  ["verification", verificationEmail({ name, link: `${origin}/verify-email?token=preview`, origin })],
  ["password-reset-link", passwordResetEmail({ name, link: `${origin}/reset-password?token=preview`, origin, progress })],
  ...drafts.map((d, i): [string, { subject: string; html: string }] => {
    const isReminder = OPTIONAL.test(d.kind);
    return [
      `${String(i + 1).padStart(2, "0")}-${d.kind}`,
      notificationEmail({
        name,
        kind: d.kind,
        title: d.title,
        body: d.body,
        data: d.data ?? {},
        createdAt: snapshot.now,
        timeZone: snapshot.timeZone,
        link: `${origin}${d.href ?? "/learn"}`,
        reminder: isReminder,
        ...(topicOf(d.kind) && { topic: TOPIC_EMAIL_LABEL[topicOf(d.kind)!] }),
        unsubscribe: isReminder ? `${origin}/unsubscribe?token=preview` : undefined,
        settings: `${origin}/settings#notifications`,
        origin,
        // Someone who hasn't started, or has just reset, has no progress to show.
        ...(d.kind !== "reminder_start" && d.kind !== "progress_reset" && { progress }),
      }),
    ];
  }),
  ["admin-whats-new", announcement(whatsNew, true)],
  ["admin-service-notice", announcement(maintenance, false)],
];

mkdirSync(out, { recursive: true });
for (const [file, email] of emails) writeFileSync(join(out, `${file}.html`), email.html);
// Gmail clips a message's HTML at 102 kB.
const largest = emails.reduce((a, b) => (b[1].html.length > a[1].html.length ? b : a));
console.log(`Largest: ${largest[0]} at ${Math.round(Buffer.byteLength(largest[1].html) / 1024)} kB`);
writeFileSync(
  join(out, "index.html"),
  `<!doctype html><meta charset="utf-8"><title>FreeMathCamp emails</title><body style="font:16px system-ui;padding:24px"><h1>FreeMathCamp emails</h1><ul>${emails
    .map(([file, e]) => `<li><a href="${file}.html">${file}</a>: ${e.subject.replace(/</g, "&lt;")}</li>`)
    .join("")}</ul>`,
);
console.log(`Wrote ${emails.length} emails to ${out}`);
