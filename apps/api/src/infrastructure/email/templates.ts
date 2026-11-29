import { courses } from "@fmc/curriculum";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The web app's light-theme tokens, as hex for email clients. */
const C = {
  primary: "#524ce3",
  primarySoft: "#eeedfd",
  text: "#131726",
  muted: "#5d6375",
  faint: "#8a8fa3",
  border: "#dfe3ed",
  page: "#f1f3fa",
  card: "#ffffff",
  panel: "#f6f7fc",
  success: "#12a472",
};
const FONT = "'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** The site's display face, with Georgia where web fonts don't load (Gmail, Outlook). */
const DISPLAY = "'Instrument Serif',Georgia,'Times New Roman',serif";
const APP_STORE_URL = "https://apps.apple.com/app/freemathcamp/id6829382170";
const LESSON_COUNT = courses[0]!.units.reduce((n, u) => n + u.exercises.length, 0);

const link = (href: string, label: string, color = C.muted) => `<a href="${escape(href)}" style="color:${color};text-decoration:underline">${escape(label)}</a>`;
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** The illustrations in apps/web/public/email (drawn by apps/web/scripts/generate-email-art.mjs). */
type Art = "verify" | "reset" | "security" | "start" | "comeback" | "week" | "fresh";

/*
 * Content blocks. Each returns trusted HTML (every value is escaped here) and
 * sits between the paragraphs and the button. Tables and inline styles only:
 * that's what renders the same in Gmail, Apple Mail and Outlook.
 */

/** Big numbers side by side, e.g. the week's problems, lessons and streak. */
const statTiles = (stats: { value: string; label: string }[]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr>
${stats
  .map(
    (s, i) => `<td width="${Math.floor(100 / stats.length)}%" style="padding:${i ? "0 0 0 8px" : "0"}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 8px;background:${C.primarySoft};border-radius:12px">
<div style="font-family:${DISPLAY};font-size:34px;line-height:1.1;color:${C.primary}">${escape(s.value)}</div>
<div style="margin-top:4px;font-size:12px;line-height:1.4;color:${C.muted}">${escape(s.label)}</div>
</td></tr></table></td>`,
  )
  .join("\n")}
</tr></table>`;

/** A lesson, presented as the next thing to open. */
const lessonCard = (lesson: { title: string; unit?: string | undefined }, label = "Next up") => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr>
<td width="4" style="background:${C.primary};border-radius:4px 0 0 4px;font-size:0;line-height:0">&nbsp;</td>
<td style="padding:14px 16px;background:${C.panel};border-radius:0 12px 12px 0">
<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.primary}">${escape(label)}</div>
<div style="margin-top:4px;font-size:17px;line-height:1.35;font-weight:600;color:${C.text}">${escape(lesson.title)}</div>
<div style="margin-top:2px;font-size:13px;line-height:1.5;color:${C.muted}">${escape([lesson.unit, "about 10 minutes"].filter(Boolean).join(" · "))}</div>
</td></tr></table>`;

/** Ticked benefits, or numbered steps when `numbered`. */
const checklist = (items: string[], numbered = false) => `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px">
${items
  .map(
    (item, i) => `<tr><td valign="top" style="padding:0 12px 10px 0">
<div style="width:24px;height:24px;border-radius:12px;background:${numbered ? C.primarySoft : C.success};color:${numbered ? C.primary : "#ffffff"};font-size:13px;line-height:24px;font-weight:700;text-align:center">${numbered ? i + 1 : "&#10003;"}</div>
</td><td valign="top" style="padding:1px 0 10px;font-size:15px;line-height:1.5;color:${C.text}">${escape(item)}</td></tr>`,
  )
  .join("\n")}
</table>`;

/** Label and value rows, e.g. the device and address of a sign-in. */
const details = (rows: [string, string][]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.panel};border-radius:12px">
${rows
  .map(
    ([k, v], i) => `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${C.border};` : ""}font-size:13px;color:${C.muted};white-space:nowrap" width="110">${escape(k)}</td>
<td style="padding:12px 16px 12px 0;${i ? `border-top:1px solid ${C.border};` : ""}font-size:14px;font-weight:600;color:${C.text}">${escape(v)}</td></tr>`,
  )
  .join("\n")}
</table>`;

/** A quiet aside under the main message. */
const aside = (text: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td style="padding:14px 16px;background:${C.panel};border-radius:12px;font-size:14px;line-height:1.55;color:${C.muted}">${escape(text)}</td></tr></table>`;

type Layout = {
  /** The web origin; the logo, artwork and footer links are served from it. */
  origin: string;
  art: Art;
  /** Small label above the heading. */
  eyebrow: string;
  heading: string;
  /** The line mail apps show beside the subject. */
  preheader: string;
  /** Plain-text paragraphs. */
  paragraphs: string[];
  /** Trusted HTML between the paragraphs and the button (see the block helpers). */
  blocks?: string;
  cta: { label: string; href: string };
  /** Trusted HTML shown under the button. */
  note?: string;
  /** Plain text: why this email was sent. */
  reason: string;
  /** Extra footer links, before Privacy and Terms. */
  links?: { label: string; href: string }[];
};

/**
 * Branded, table-based HTML shell (works across email clients): the logo, a
 * card that opens with an illustration, and a footer. Links to the site use
 * plain https addresses, which iOS hands to the app when it's installed (see
 * the site's apple-app-site-association).
 */
const layout = ({ origin, art, eyebrow, heading, preheader, paragraphs, blocks = "", cta, note, reason, links = [] }: Layout) => {
  const footerLinks = [...links, { label: "Privacy", href: `${origin}/privacy` }, { label: "Terms", href: `${origin}/terms` }];
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${escape(heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&family=Instrument+Serif&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.text};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:28px 16px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 20px">
<a href="${escape(origin)}" style="text-decoration:none;color:${C.text}"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:8px"><img src="${escape(origin)}/email-logo.png" width="32" height="32" alt="" style="display:block;border:0;border-radius:8px"></td>
<td style="vertical-align:middle;font-family:${FONT};font-size:18px;font-weight:600;letter-spacing:-0.02em;color:${C.text}">FreeMath<span style="color:${C.primary}">Camp</span></td>
</tr></table></a>
</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:0;line-height:0"><img src="${escape(origin)}/email/${art}.png" width="558" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0"></td></tr>
<tr><td style="padding:32px 32px 36px">
<div style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.primary}">${escape(eyebrow)}</div>
<h1 style="margin:0 0 16px;font-family:${DISPLAY};font-size:34px;line-height:1.15;font-weight:400;letter-spacing:-0.01em;color:${C.text}">${escape(heading)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.muted}">${escape(p)}</p>`).join("\n")}
${blocks}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr><td style="border-radius:12px;background:${C.primary}">
<a href="${escape(cta.href)}" style="display:inline-block;padding:15px 28px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${escape(cta.label)} &rarr;</a>
</td></tr></table>
${note ? `<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:${C.faint}">${note}</p>` : ""}
</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:24px 16px 0;font-size:12px;line-height:1.6;color:${C.faint}">
<p style="margin:0 0 10px">${escape(reason)}</p>
<p style="margin:0 0 10px">${footerLinks.map((l) => link(l.href, l.label)).join(" &middot; ")}</p>
<p style="margin:0">FreeMathCamp &middot; ${link(origin, origin.replace(/^https?:\/\//, ""))} &middot; ${link(APP_STORE_URL, "Get the iPhone and iPad app")}<br>A free course in the maths you need before calculus.</p>
</td></tr>
</table></td></tr></table></body></html>`;
};

const signOff = "Best wishes,\nFreeMathCamp";
const copyLink = (href: string) =>
  `If the button doesn't work, copy this address into your browser:<br><a href="${escape(href)}" style="color:${C.primary};word-break:break-all">${escape(href)}</a>`;

export const verificationEmail = ({ name, link: href, origin }: { name: string; link: string; origin: string }) => {
  const reason = "You're receiving this because this address was used to sign up for FreeMathCamp. If that wasn't you, you can safely ignore this email.";
  const unlocks = [
    "Practice that adapts to you, problem by problem",
    "Reviews timed to return just before an idea fades",
    `A daily plan, streaks and progress across all ${LESSON_COUNT} lessons`,
  ];
  return {
    subject: "Confirm your email to unlock FreeMathCamp",
    text: `Hi ${name},\n\nWelcome to FreeMathCamp! Confirm your email address to start practising and save your progress:\n${href}\n\nConfirming unlocks:\n${unlocks.map((u) => `- ${u}`).join("\n")}\n\nThis link can be used once and expires in 24 hours.\n\n${signOff}\n\n${reason}`,
    html: layout({
      origin,
      art: "verify",
      eyebrow: "Welcome to camp",
      heading: `One tap and you're in, ${firstName(name)}`,
      preheader: "Confirm your email to unlock adaptive practice, spaced reviews and your daily plan.",
      paragraphs: ["Confirm your email address and the whole of Foundations opens up, from place value to a first look at limits. It's free, with no adverts and no paywall."],
      blocks: checklist(unlocks),
      cta: { label: "Confirm email address", href },
      note: `This link can be used once and expires in 24 hours. ${copyLink(href)}`,
      reason,
    }),
  };
};

export const passwordResetEmail = ({ name, link: href, origin }: { name: string; link: string; origin: string }) => {
  const reason = "You're receiving this because someone asked to reset the password for this address on FreeMathCamp. If that wasn't you, you can safely ignore this email: your password won't change.";
  return {
    subject: "Reset your FreeMathCamp password",
    text: `Hi ${name},\n\nWe got a request to reset your FreeMathCamp password. Choose a new one here:\n${href}\n\nThis link can be used once and expires in 1 hour. Resetting your password signs you out on your other devices.\n\n${signOff}\n\n${reason}`,
    html: layout({
      origin,
      art: "reset",
      eyebrow: "Password reset",
      heading: "Let's get you back in",
      preheader: "Choose a new password. The link works once and expires in 1 hour.",
      paragraphs: [`Hi ${firstName(name)},`, "We got a request to reset your FreeMathCamp password. Choose a new one and you'll be straight back to practising, with your streak and progress exactly where you left them."],
      blocks: aside("Didn't ask for this? Ignore this email and nothing changes. Your current password keeps working."),
      cta: { label: "Choose a new password", href },
      note: `This link can be used once and expires in 1 hour. Resetting your password signs you out on your other devices. ${copyLink(href)}`,
      reason,
    }),
  };
};

/** How each emailed notification looks: its illustration, the label over the heading and the button. */
const LOOKS: Record<string, { art: Art; eyebrow: string; cta: string }> = {
  new_sign_in: { art: "security", eyebrow: "Security alert", cta: "Review your account" },
  google_linked: { art: "security", eyebrow: "Account update", cta: "Review sign-in methods" },
  apple_linked: { art: "security", eyebrow: "Account update", cta: "Review sign-in methods" },
  password_changed: { art: "reset", eyebrow: "Security notice", cta: "Review your account" },
  password_set: { art: "reset", eyebrow: "Security notice", cta: "Review your account" },
  password_reset: { art: "reset", eyebrow: "Security notice", cta: "Sign in and change it" },
  sessions_revoked: { art: "security", eyebrow: "Security notice", cta: "Review your account" },
  progress_reset: { art: "fresh", eyebrow: "A fresh start", cta: "Start from lesson 1" },
  reminder_start: { art: "start", eyebrow: "Your first lesson", cta: "Start your first lesson" },
  reminder_inactive: { art: "comeback", eyebrow: "Welcome back", cta: "Pick up where you left off" },
  weekly_summary: { art: "week", eyebrow: "Weekly summary", cta: "See your progress" },
  // Only emailed to learners who asked for these in their notification settings.
  unit_mastered: { art: "week", eyebrow: "Milestone", cta: "See your progress" },
  course_milestone: { art: "week", eyebrow: "Milestone", cta: "See your progress" },
  problems_milestone: { art: "week", eyebrow: "Milestone", cta: "See your progress" },
  league_result: { art: "week", eyebrow: "League result", cta: "See your league" },
};

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const plural = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;

const when = (at: Date, timeZone: string) => {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(at);
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
};

/**
 * The extras a notification's data adds to its email: the week's numbers, the
 * lesson that's next, the device behind a sign-in. `lines` is the same for the
 * plain-text part. Older notifications without data simply get none.
 */
const extras = (kind: string, data: Record<string, unknown>, at: Date, timeZone: string): { html: string; lines: string[] } => {
  const lesson = data.lesson as { title?: unknown; unit?: unknown } | undefined;
  const next = lesson && text(lesson.title) ? { title: text(lesson.title)!, unit: text(lesson.unit) } : null;
  const nextLine = next ? [`Next up: ${next.title}${next.unit ? ` (${next.unit})` : ""}`] : [];

  if (kind === "weekly_summary") {
    const stats = [
      { value: count(data.problems).toLocaleString("en"), label: `${plural(count(data.problems), "problem")} solved`, show: count(data.problems) > 0 },
      { value: String(count(data.mastered)), label: `${plural(count(data.mastered), "lesson")} mastered`, show: count(data.mastered) > 0 },
      { value: String(count(data.streak)), label: "day streak", show: count(data.streak) > 1 },
    ].filter((s) => s.show);
    return {
      html: `${stats.length ? statTiles(stats) : ""}${next ? lessonCard(next, "Up next this week") : ""}`,
      lines: [...stats.map((s) => `${s.value} ${s.label}`), ...nextLine],
    };
  }
  if (kind === "reminder_start") {
    const steps = ["Read a short lesson with worked examples", "Practise six problems that adapt to you", "Come back for quick reviews, timed so it sticks"];
    return { html: `${next ? lessonCard(next, "Start here") : ""}${checklist(steps, true)}`, lines: [...nextLine, ...steps.map((s, i) => `${i + 1}. ${s}`)] };
  }
  if (kind === "reminder_inactive")
    return {
      html: `${next ? lessonCard(next) : ""}${aside("Ten minutes is plenty. Today's plan starts with a gentle review, then builds back up to where you were.")}`,
      lines: nextLine,
    };
  if (kind === "new_sign_in") {
    const rows: [string, string][] = [...(text(data.device) ? [["Device", text(data.device)!] as [string, string]] : []), ...(text(data.ip) ? [["IP address", text(data.ip)!] as [string, string]] : []), ["When", when(at, timeZone)]];
    return { html: `${details(rows)}${aside("If this was you, there's nothing to do.")}`, lines: rows.map(([k, v]) => `${k}: ${v}`) };
  }
  return { html: "", lines: [] };
};

/**
 * The email copy of a notification. Security notices explain why they can't be
 * switched off; everything else carries an unsubscribe link (and List-Unsubscribe
 * headers) and names the setting that sent it.
 */
export const notificationEmail = ({
  name,
  kind,
  title,
  body,
  data = {},
  createdAt = new Date(),
  timeZone = "UTC",
  link: href,
  reminder,
  topic,
  unsubscribe,
  oneClickUnsubscribe,
  settings,
  origin,
}: {
  name: string;
  /** The notification's kind (e.g. "weekly_summary"), which picks the artwork and extras. */
  kind: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  createdAt?: Date;
  /** The learner's time zone, for times shown in the email. */
  timeZone?: string;
  link: string;
  /** Optional emails (reminders, summaries, milestones) can be unsubscribed from; everything else is a security notice. */
  reminder: boolean;
  /** The setting that sent an optional email, e.g. "weekly summary". */
  topic?: string;
  /** A page asking to confirm (safe from link scanners). */
  unsubscribe?: string | undefined;
  /** RFC 8058 one-click endpoint that mail apps POST to. */
  oneClickUnsubscribe?: string | undefined;
  settings: string;
  origin: string;
}) => {
  const greeting = `Hi ${firstName(name)},`;
  const look = LOOKS[kind] ?? (reminder ? { art: "start" as const, eyebrow: "Reminder", cta: "Continue learning" } : { art: "security" as const, eyebrow: "Account notice", cta: "Review your account" });
  const extra = extras(kind, data, createdAt, timeZone);
  const reason = reminder
    ? `You're receiving this because ${topic ?? "reminder"} emails are switched on for your account.`
    : "This is a security notice about your FreeMathCamp account, so we always send it.";
  const links = [...(unsubscribe ? [{ label: "Unsubscribe from all optional emails", href: unsubscribe }] : []), { label: "Notification settings", href: settings }];
  const forgot = `${origin}/forgot-password`;
  const securityNote = reminder || kind === "progress_reset" ? undefined : `Something not right? ${link(forgot, "Reset your password", C.primary)} and we'll sign out every device.`;
  return {
    subject: title,
    text: [greeting, body, ...(extra.lines.length ? [extra.lines.join("\n")] : []), href, signOff, `${reason}\n${links.map((l) => `${l.label}: ${l.href}`).join("\n")}`].join("\n\n"),
    html: layout({
      origin,
      art: look.art,
      eyebrow: look.eyebrow,
      heading: title,
      preheader: body,
      paragraphs: [greeting, body],
      blocks: extra.html,
      cta: { label: look.cta, href },
      ...(securityNote && { note: securityNote }),
      reason,
      links,
    }),
    ...(oneClickUnsubscribe && { headers: { "List-Unsubscribe": `<${oneClickUnsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
  };
};
