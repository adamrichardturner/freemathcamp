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
import { notices } from "../src/domain/notifications";
import { planReminder, type ReminderSnapshot } from "../src/domain/reminders";
import { notificationEmail, passwordResetEmail, verificationEmail } from "../src/infrastructure/email/templates";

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
  notices.progressReset("Foundations"),
];

const emails: [string, { subject: string; html: string }][] = [
  ["verification", verificationEmail({ name, link: `${origin}/verify-email?token=preview`, origin })],
  ["password-reset-link", passwordResetEmail({ name, link: `${origin}/reset-password?token=preview`, origin })],
  ...drafts.map((d, i): [string, { subject: string; html: string }] => {
    const isReminder = d.kind.startsWith("reminder_") || d.kind === "weekly_summary";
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
        unsubscribe: isReminder ? `${origin}/unsubscribe?token=preview` : undefined,
        settings: `${origin}/settings#notifications`,
        origin,
      }),
    ];
  }),
];

mkdirSync(out, { recursive: true });
for (const [file, email] of emails) writeFileSync(join(out, `${file}.html`), email.html);
writeFileSync(
  join(out, "index.html"),
  `<!doctype html><meta charset="utf-8"><title>FreeMathCamp emails</title><body style="font:16px system-ui;padding:24px"><h1>FreeMathCamp emails</h1><ul>${emails
    .map(([file, e]) => `<li><a href="${file}.html">${file}</a>: ${e.subject.replace(/</g, "&lt;")}</li>`)
    .join("")}</ul>`,
);
console.log(`Wrote ${emails.length} emails to ${out}`);
