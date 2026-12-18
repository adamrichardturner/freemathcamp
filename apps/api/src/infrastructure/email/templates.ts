import { courses } from "@fmc/curriculum";
import { TIERS } from "../../domain/leagues";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The web app's light-theme tokens, as hex for email clients. */
const C = {
  primary: "#524ce3",
  primarySoft: "#eeedfd",
  /** Lessons in progress, beside the primary of lessons mastered. */
  primaryMid: "#b3aef4",
  text: "#131726",
  muted: "#5d6375",
  faint: "#8a8fa3",
  border: "#dfe3ed",
  track: "#e4e7f1",
  page: "#f1f3fa",
  card: "#ffffff",
  panel: "#f6f7fc",
  success: "#12a472",
  successSoft: "#e4f6ee",
  danger: "#c8324f",
  dangerSoft: "#fdecef",
};
const FONT = "'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
/** The site's display face, with Georgia where web fonts don't load (Gmail, Outlook). */
const DISPLAY = "'Instrument Serif',Georgia,'Times New Roman',serif";
const APP_STORE_URL = "https://apps.apple.com/app/freemathcamp/id6829382170";
const COURSE = courses[0]!;
const LESSON_COUNT = COURSE.units.reduce((n, u) => n + u.exercises.length, 0);
/** League colours, lowest tier first (as the app shows them). */
const TIER_COLORS = ["#b0703c", "#7d879c", "#c98f0f", "#2f9aa0", "#3f76dd", "#2a2c3d"];

const link = (href: string, label: string, color = C.muted) => `<a href="${escape(href)}" style="color:${color};text-decoration:underline">${escape(label)}</a>`;
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const num = (n: number) => n.toLocaleString("en");
const plural = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;
const counted = (n: number, word: string) => `${num(n)} ${plural(n, word)}`;
const percent = (part: number, whole: number) => Math.round((part / Math.max(1, whole)) * 100);

/** The illustrations in apps/web/public/email (drawn by apps/web/scripts/generate-email-art.mjs), one per email. */
export const EMAIL_ART = [
  "verify",
  "reset",
  "security",
  "signin",
  "linked",
  "password",
  "key",
  "support",
  "devices",
  "fresh",
  "start",
  "comeback",
  "week",
  "unit",
  "summit",
  "problems",
  "promoted",
  "league",
  // For emails the admin writes (application/email-broadcasts.ts).
  "news",
  "app",
  "rating",
] as const;
export type Art = (typeof EMAIL_ART)[number];

/**
 * Where a learner stands when an email is sent (see application/email-progress):
 * what the progress panels, charts and league ladder are drawn from.
 */
export interface EmailProgress {
  /** The course's name, e.g. "Foundations". */
  course: string;
  total: number;
  started: number;
  mastered: number;
  /** Problems solved in all. */
  problems: number;
  streak: { current: number; longest: number };
  reviewsDue: number;
  dailyGoal: number;
  /** The last seven days, oldest first, ending today. */
  week: { day: string; problems: number }[];
  units: { title: string; total: number; started: number; mastered: number }[];
  next: { id: string; title: string; unit?: string | undefined } | null;
  league: { tier: string; rank: number; size: number; xp: number } | null;
}

/*
 * Content blocks. Each returns trusted HTML (every value is escaped here).
 * Tables and inline styles only: that's what renders the same in Gmail, Apple
 * Mail and Outlook. The charts are table cells too, so they show with images off.
 */

const TABLE = `role="presentation" cellpadding="0" cellspacing="0"`;
const panel = (inner: string) => `
<table ${TABLE} width="100%" style="margin:0 0 24px;background:${C.panel};border-radius:12px"><tr><td style="padding:16px">${inner}</td></tr></table>`;
/** A panel's small heading, with an optional (trusted HTML) figure on the right. */
const panelTitle = (label: string, right = "") =>
  `<table ${TABLE} width="100%"><tr><td style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.primary}">${escape(label)}</td>${
    right ? `<td align="right" style="font-size:13px;line-height:1.4;color:${C.muted}">${right}</td>` : ""
  }</tr></table>`;
const strong = (text: string) => `<b style="color:${C.text}">${escape(text)}</b>`;
const dot = (color: string) => `<span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${color}"></span>`;
const gap = (px: number) => `<div style="height:${px}px;line-height:${px}px;font-size:0">&nbsp;</div>`;
/** A paragraph of the message; `html` is trusted (escaped by the caller). */
const paragraph = (html: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.muted}">${html}</p>`;

/** A progress bar: each segment's share (0 to 1) in its colour, the rest as empty track. */
const bar = (segments: { share: number; color: string }[], height = 10) => {
  // A share too small to see still shows as a sliver.
  const cells = segments.filter((s) => s.share > 0).map((s) => ({ color: s.color, pct: Math.max(2, Math.round(Math.min(1, s.share) * 100)) }));
  const used = cells.reduce((a, c) => a + c.pct, 0);
  if (used > 100) cells.forEach((c) => (c.pct = Math.floor((c.pct * 100) / used)));
  const rest = 100 - cells.reduce((a, c) => a + c.pct, 0);
  if (rest > 0) cells.push({ color: C.track, pct: rest });
  const r = height / 2;
  return `<table ${TABLE} width="100%"><tr>${cells
    .map((c, i) => {
      const radius = `${i === 0 ? r : 0}px ${i === cells.length - 1 ? r : 0}px ${i === cells.length - 1 ? r : 0}px ${i === 0 ? r : 0}px`;
      return `<td width="${c.pct}%" height="${height}" style="height:${height}px;background:${c.color};border-radius:${radius};font-size:0;line-height:0">&nbsp;</td>`;
    })
    .join("")}</tr></table>`;
};

/** Big numbers side by side, e.g. the week's problems, lessons and streak. */
const statTiles = (stats: { value: string; label: string }[]) => `
<table ${TABLE} width="100%" style="margin:0 0 24px"><tr>
${stats
  .map(
    (s, i) => `<td width="${Math.floor(100 / stats.length)}%" style="padding:${i ? "0 0 0 8px" : "0"}">
<table ${TABLE} width="100%"><tr><td align="center" style="padding:16px 8px;background:${C.primarySoft};border-radius:12px">
<div style="font-family:${DISPLAY};font-size:34px;line-height:1.1;color:${C.primary}">${escape(s.value)}</div>
<div style="margin-top:4px;font-size:12px;line-height:1.4;color:${C.muted}">${escape(s.label)}</div>
</td></tr></table></td>`,
  )
  .join("\n")}
</tr></table>`;

/** One number, as large as the email gets: the milestone being celebrated. `below` is trusted HTML. */
const hero = (value: string, label: string, sub = "", below = "") => `
<table ${TABLE} width="100%" style="margin:0 0 24px"><tr><td align="center" style="padding:24px 20px;background:${C.primarySoft};border-radius:12px">
<div style="font-family:${DISPLAY};font-size:64px;line-height:1;letter-spacing:-0.02em;color:${C.primary}">${escape(value)}</div>
<div style="margin-top:8px;font-size:15px;line-height:1.4;font-weight:600;color:${C.text}">${escape(label)}</div>
${sub ? `<div style="margin-top:2px;font-size:13px;line-height:1.5;color:${C.muted}">${escape(sub)}</div>` : ""}
${below ? `${gap(14)}${below}` : ""}
</td></tr></table>`;

/** A lesson, presented as the next thing to open; with `href` its title and an "Open lesson" link lead there. */
const lessonCard = (lesson: { title: string; unit?: string | undefined }, label = "Next up", href?: string) => `
<table ${TABLE} width="100%" style="margin:0 0 24px"><tr>
<td width="4" style="background:${C.primary};border-radius:4px 0 0 4px;font-size:0;line-height:0">&nbsp;</td>
<td style="padding:14px 16px;background:${C.panel};border-radius:0 12px 12px 0">
<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.primary}">${escape(label)}</div>
<div style="margin-top:4px;font-size:17px;line-height:1.35;font-weight:600;color:${C.text}">${
  href ? `<a href="${escape(href)}" style="color:${C.text};text-decoration:none">${escape(lesson.title)}</a>` : escape(lesson.title)
}</div>
<div style="margin-top:2px;font-size:13px;line-height:1.5;color:${C.muted}">${escape([lesson.unit, "about 10 minutes"].filter(Boolean).join(" · "))}</div>
${href ? `<div style="margin-top:8px;font-size:13px;line-height:1.5"><a href="${escape(href)}" style="color:${C.primary};font-weight:600;text-decoration:none">Open lesson &rarr;</a></div>` : ""}
</td></tr></table>`;

/** Ticked benefits, or numbered steps when `numbered`. `render` turns an item into HTML (escaping it, by default). */
const checklist = (items: string[], numbered = false, render: (item: string) => string = escape) => `
<table ${TABLE} style="margin:0 0 24px">
${items
  .map(
    (item, i) => `<tr><td valign="top" style="padding:0 12px 10px 0">
<div style="width:24px;height:24px;border-radius:12px;background:${numbered ? C.primarySoft : C.success};color:${numbered ? C.primary : "#ffffff"};font-size:13px;line-height:24px;font-weight:700;text-align:center">${numbered ? i + 1 : "&#10003;"}</div>
</td><td valign="top" style="padding:1px 0 10px;font-size:15px;line-height:1.5;color:${C.text}">${render(item)}</td></tr>`,
  )
  .join("\n")}
</table>`;

/** Label and value rows, e.g. the device and address of a sign-in. */
const details = (rows: [string, string][]) => `
<table ${TABLE} width="100%" style="margin:0 0 24px;background:${C.panel};border-radius:12px">
${rows
  .map(
    ([k, v], i) => `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${C.border};` : ""}font-size:13px;color:${C.muted};white-space:nowrap" width="110">${escape(k)}</td>
<td style="padding:12px 16px 12px 0;${i ? `border-top:1px solid ${C.border};` : ""}font-size:14px;font-weight:600;color:${C.text}">${escape(v)}</td></tr>`,
  )
  .join("\n")}
</table>`;

/** A quiet aside under the main message. */
const aside = (text: string) =>
  `<table ${TABLE} width="100%" style="margin:0 0 24px"><tr><td style="padding:14px 16px;background:${C.panel};border-radius:12px;font-size:14px;line-height:1.55;color:${C.muted}">${escape(text)}</td></tr></table>`;

/** A titled note with a coloured edge: green for all's well, red for what to do if it isn't. */
const callout = (tone: "good" | "bad", title: string, text: string, steps: string[] = []) => {
  const [edge, fill] = tone === "good" ? [C.success, C.successSoft] : [C.danger, C.dangerSoft];
  return `
<table ${TABLE} width="100%" style="margin:0 0 ${tone === "good" ? 10 : 24}px"><tr>
<td width="4" style="background:${edge};border-radius:4px 0 0 4px;font-size:0;line-height:0">&nbsp;</td>
<td style="padding:13px 16px;background:${fill};border-radius:0 12px 12px 0;font-size:14px;line-height:1.55;color:${C.text}">
<div style="font-weight:700">${escape(title)}</div>
${text ? `<div style="color:${C.muted}">${escape(text)}</div>` : ""}
${steps.map((s, i) => `<div style="margin-top:6px"><b style="color:${edge}">${i + 1}.</b> ${escape(s)}</div>`).join("\n")}
</td></tr></table>`;
};
/** The two answers to "was this you?" on a security notice. */
const wasThisYou = (yes: string, steps: string[]) => `${callout("good", "If this was you", yes)}${callout("bad", "If it wasn't you", "", steps)}`;

/** The course at a glance: mastered and in-progress lessons on one bar, then up to three figures. */
const progressPanel = (p: EmailProgress, label = `Your ${p.course}`) => {
  const learning = Math.max(0, p.started - p.mastered);
  const stats = [
    { value: num(p.streak.current), label: "day streak", show: p.streak.current > 0 },
    { value: num(p.problems), label: `${plural(p.problems, "problem")} solved`, show: p.problems > 0 },
    { value: num(p.reviewsDue), label: `${plural(p.reviewsDue, "review")} due`, show: p.reviewsDue > 0 },
    { value: num(p.streak.longest), label: "day best streak", show: p.streak.longest > p.streak.current },
  ]
    .filter((s) => s.show)
    .slice(0, 3);
  return panel(`${panelTitle(label, `${strong(`${percent(p.mastered, p.total)}%`)} mastered`)}
${gap(10)}${bar([
    { share: p.mastered / Math.max(1, p.total), color: C.primary },
    { share: learning / Math.max(1, p.total), color: C.primaryMid },
  ])}
<div style="margin-top:8px;font-size:12px;line-height:1.6;color:${C.muted}">${dot(C.primary)} ${strong(num(p.mastered))} mastered &nbsp;&nbsp;${dot(C.primaryMid)} ${strong(num(learning))} in progress &nbsp;&nbsp;of ${num(p.total)} lessons</div>
${
  stats.length
    ? `<table ${TABLE} width="100%" style="margin-top:14px;border-top:1px solid ${C.border}"><tr>${stats
        .map(
          (s) =>
            `<td width="${Math.floor(100 / stats.length)}%" valign="top" style="padding:12px 8px 0 0"><div style="font-size:20px;line-height:1.2;font-weight:700;color:${C.text}">${escape(s.value)}</div><div style="font-size:12px;line-height:1.4;color:${C.muted}">${escape(s.label)}</div></td>`,
        )
        .join("")}</tr></table>`
    : ""
}`);
};

/** The same in one line and a thin bar, for emails about something else (security notices). */
const progressStrip = (p: EmailProgress, label = "Your progress is safe") => {
  const facts = [...(p.streak.current > 0 ? [`${num(p.streak.current)}-day streak`] : []), ...(p.problems > 0 ? [`${counted(p.problems, "problem")} solved`] : []), ...(p.reviewsDue > 0 ? [`${counted(p.reviewsDue, "review")} due`] : [])];
  return panel(`${panelTitle(label, `${strong(num(p.mastered))} of ${num(p.total)} lessons mastered`)}
${gap(10)}${bar(
    [
      { share: p.mastered / Math.max(1, p.total), color: C.primary },
      { share: Math.max(0, p.started - p.mastered) / Math.max(1, p.total), color: C.primaryMid },
    ],
    6,
  )}
${facts.length ? `<div style="margin-top:8px;font-size:12px;line-height:1.6;color:${C.muted}">${escape(facts.join(" · "))}</div>` : ""}`);
};
const progressLines = (p: EmailProgress) => [
  `${p.course}: ${num(p.mastered)} of ${num(p.total)} lessons mastered (${percent(p.mastered, p.total)}%)`,
  ...(p.streak.current > 0 ? [`Streak: ${counted(p.streak.current, "day")}`] : []),
  ...(p.problems > 0 ? [`${counted(p.problems, "problem")} solved in all`] : []),
  ...(p.reviewsDue > 0 ? [`${counted(p.reviewsDue, "review")} due`] : []),
];

/** A bar per day for the last seven days: green where the daily goal was reached. */
const weekChart = (p: EmailProgress) => {
  const HEIGHT = 64;
  const max = Math.max(p.dailyGoal, 1, ...p.week.map((d) => d.problems));
  const total = p.week.reduce((a, d) => a + d.problems, 0);
  const letter = (day: string) => "SMTWTFS"[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? "";
  return panel(`${panelTitle("Last 7 days", `${strong(num(total))} ${plural(total, "problem")}`)}
${gap(8)}<table ${TABLE} width="100%"><tr>${p.week
    .map((d) => {
      const h = d.problems ? Math.max(6, Math.round((d.problems / max) * HEIGHT)) : 3;
      const color = d.problems >= p.dailyGoal ? C.success : d.problems ? C.primary : C.track;
      return `<td width="14%" valign="bottom" align="center" style="padding:0 3px;height:${HEIGHT + 20}px">
<div style="font-size:12px;line-height:18px;font-weight:600;color:${C.text}">${d.problems ? num(d.problems) : "&nbsp;"}</div>
<table ${TABLE} width="100%"><tr><td height="${h}" style="height:${h}px;background:${color};border-radius:5px 5px 0 0;font-size:0;line-height:0">&nbsp;</td></tr></table></td>`;
    })
    .join("")}</tr><tr>${p.week
    .map((d, i) => `<td align="center" style="padding-top:6px;border-top:1px solid ${C.border};font-size:11px;line-height:1.4;${i === p.week.length - 1 ? `font-weight:700;color:${C.text}` : `color:${C.faint}`}">${letter(d.day)}</td>`)
    .join("")}</tr></table>
<div style="margin-top:10px;font-size:12px;line-height:1.6;color:${C.muted}">${dot(C.success)} Daily goal of ${num(p.dailyGoal)} reached &nbsp;&nbsp;${dot(C.primary)} Practised</div>`);
};

/** The units around where the learner is: a bar each, ticked once every lesson is mastered. */
const unitRows = (p: EmailProgress) => {
  const lastStarted = p.units.reduce((last, u, i) => (u.started > 0 ? i : last), -1);
  const end = Math.min(p.units.length, Math.max(lastStarted + 2, 3));
  const start = Math.max(0, end - 5);
  const ahead = p.units.length - end;
  const complete = p.units.filter((u) => u.mastered >= u.total).length;
  return panel(`${panelTitle("Unit by unit", `${strong(num(complete))} of ${num(p.units.length)} complete`)}
${p.units
  .slice(start, end)
  .map((u, i) => {
    const done = u.mastered >= u.total;
    return `<table ${TABLE} width="100%" style="margin-top:12px"><tr>
<td style="padding:0 8px 5px 0;font-size:14px;line-height:1.4;color:${C.text}">${done ? `<span style="color:${C.success};font-weight:700">&#10003;</span> ` : ""}<span style="color:${C.faint}">${start + i + 1}.</span> ${escape(u.title)}</td>
<td align="right" style="padding:0 0 5px;font-size:13px;line-height:1.4;color:${C.muted};white-space:nowrap">${num(u.mastered)}/${num(u.total)}</td></tr>
<tr><td colspan="2">${bar(
      [
        { share: u.mastered / Math.max(1, u.total), color: done ? C.success : C.primary },
        { share: Math.max(0, u.started - u.mastered) / Math.max(1, u.total), color: C.primaryMid },
      ],
      6,
    )}</td></tr></table>`;
  })
  .join("\n")}
${ahead > 0 ? `<div style="margin-top:12px;font-size:12px;line-height:1.6;color:${C.muted}">${escape(`${counted(ahead, "more unit")} ahead, all the way to ${p.units.at(-1)!.title}.`)}</div>` : ""}`);
};

/** The six leagues as a ladder, lit up to the learner's, with their place in it. `facts` is plain text. */
const leagueLadder = (tier: string, label: string, facts: string[]) => {
  const at = Math.max(0, (TIERS as readonly string[]).indexOf(tier));
  return panel(`${panelTitle(label)}
${gap(10)}<table ${TABLE}><tr><td style="padding:4px 12px;border-radius:12px;background:${TIER_COLORS[at]};font-size:13px;line-height:1.4;font-weight:700;color:#ffffff">${escape(TIERS[at]!)} League</td></tr></table>
${facts.length ? `<div style="margin-top:8px;font-size:14px;line-height:1.5;color:${C.text}">${escape(facts.join(" · "))}</div>` : ""}
${gap(12)}<table ${TABLE} width="100%"><tr>${TIERS.map((_, i) => `<td width="16%" style="padding:0 ${i === TIERS.length - 1 ? 0 : 3}px 0 0"><table ${TABLE} width="100%"><tr><td height="8" style="height:8px;background:${i <= at ? TIER_COLORS[i] : C.track};border-radius:4px;font-size:0;line-height:0">&nbsp;</td></tr></table></td>`).join("")}</tr>
<tr>${TIERS.map((name, i) => `<td align="center" style="padding:5px 3px 0 0;font-size:10px;line-height:1.4;${i === at ? `font-weight:700;color:${C.text}` : `color:${C.faint}`}">${escape(name)}</td>`).join("")}</tr></table>`);
};

/** The course's units as a numbered trail: the first few, then how far it goes. */
const courseTrail = (shown = 5) => {
  const rest = COURSE.units.length - shown;
  return panel(`${panelTitle(`The ${COURSE.title} trail`, `${strong(num(LESSON_COUNT))} lessons`)}
<table ${TABLE} width="100%" style="margin-top:6px">${COURSE.units
    .slice(0, shown)
    .map(
      (u, i) => `<tr><td width="36" valign="middle" style="padding:8px 0 0"><div style="width:26px;height:26px;border-radius:13px;background:${i === 0 ? C.primary : C.primarySoft};color:${i === 0 ? "#ffffff" : C.primary};font-size:13px;line-height:26px;font-weight:700;text-align:center">${i + 1}</div></td>
<td valign="middle" style="padding:8px 8px 0 0;font-size:14px;line-height:1.4;font-weight:600;color:${C.text}">${escape(u.title)}</td>
<td valign="middle" align="right" style="padding:8px 0 0;font-size:13px;line-height:1.4;color:${C.muted};white-space:nowrap">${counted(u.exercises.length, "lesson")}</td></tr>`,
    )
    .join("\n")}</table>
${rest > 0 ? `<div style="margin-top:12px;font-size:12px;line-height:1.6;color:${C.muted}">${escape(`Then ${counted(rest, "more unit")}, all the way to ${COURSE.units.at(-1)!.title}.`)}</div>` : ""}`);
};

/** Places an email can lead besides its button. Plain https paths: each opens the app when it's installed. */
const PLACES = {
  plan: { label: "Today's plan", path: "/learn", hint: "What to practise next" },
  course: { label: "Course map", path: `/courses/${COURSE.id}`, hint: `All ${LESSON_COUNT} lessons` },
  progress: { label: "Your progress", path: "/progress", hint: "Mastery, streaks and stats" },
  leagues: { label: "Leagues", path: "/leagues", hint: "This week's standings" },
} as const;
type Place = keyof typeof PLACES;

/** A grid of shortcuts, two to a row. */
const shortcuts = (origin: string, places: Place[]) => {
  const tile = (place: Place) => {
    const { label, path, hint } = PLACES[place];
    return `<a href="${escape(`${origin}${path}`)}" style="display:block;padding:12px 14px;border:1px solid ${C.border};border-radius:12px;text-decoration:none">
<span style="display:block;font-size:14px;line-height:1.4;font-weight:600;color:${C.text}">${escape(label)} <span style="color:${C.primary}">&rarr;</span></span>
<span style="display:block;font-size:12px;line-height:1.4;color:${C.muted}">${escape(hint)}</span></a>`;
  };
  const rows: string[] = [];
  for (let i = 0; i < places.length; i += 2) {
    const [a, b] = [places[i]!, places[i + 1]];
    rows.push(`<tr><td width="50%" valign="top" ${b ? "" : `colspan="2" `}style="padding:0 ${b ? 4 : 0}px 8px 0">${tile(a)}</td>${b ? `<td width="50%" valign="top" style="padding:0 0 8px 4px">${tile(b)}</td>` : ""}</tr>`);
  }
  return `
<div style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.faint}">Jump back in</div>
<table ${TABLE} width="100%" style="margin:0 0 16px">${rows.join("\n")}</table>`;
};
const shortcutLines = (origin: string, places: Place[]) => places.map((p) => `${PLACES[p].label}: ${origin}${PLACES[p].path}`);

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
  /** A second, quieter link under the button. */
  secondary?: { label: string; href: string } | undefined;
  /** Trusted HTML under the button: the detail a reader can stop before (progress, charts, shortcuts). */
  more?: string;
  /** Trusted HTML shown under everything else in the card. */
  note?: string;
  /**
   * What the strip at the foot of the card says about the app: "links" when the
   * button's address is one iOS hands to the app, "web" when it only opens the site.
   */
  app?: "links" | "web";
  /** Plain text: why this email was sent. */
  reason: string;
  /** Extra footer links, before Privacy and Terms. */
  links?: { label: string; href: string }[];
};

/** Plain text for each `app` strip (the HTML adds the App Store link). */
const APP_STRIP = {
  links: ["Opens in the app when it's installed", "On an iPhone or iPad with FreeMathCamp installed, the links in this email open the app, right where you need to be. Anywhere else they open the website."],
  web: ["Learning in the app too?", "This link opens the website. Once you've chosen a new password, sign in with it in the app on your iPhone or iPad too."],
} as const;

/**
 * Branded, table-based HTML shell (works across email clients): the logo, a
 * card that opens with an illustration, and a footer. Links to the site use
 * plain https addresses, which iOS hands to the app when it's installed (see
 * the site's apple-app-site-association) and every other device opens in the browser.
 */
const layout = ({ origin, art, eyebrow, heading, preheader, paragraphs, blocks = "", cta, secondary, more = "", note, app = "links", reason, links = [] }: Layout) => {
  const footerLinks = [...links, { label: "Privacy", href: `${origin}/privacy` }, { label: "Terms", href: `${origin}/terms` }];
  const [stripTitle, stripText] = APP_STRIP[app];
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${escape(heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&family=Instrument+Serif&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.text};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>
<table ${TABLE} width="100%" style="background:${C.page}"><tr><td align="center" style="padding:28px 16px 36px">
<table ${TABLE} width="100%" style="max-width:560px">
<tr><td align="center" style="padding:0 0 20px">
<a href="${escape(origin)}" style="text-decoration:none;color:${C.text}"><table ${TABLE}><tr>
<td style="vertical-align:middle;padding-right:8px"><img src="${escape(origin)}/email-logo.png" width="32" height="32" alt="" style="display:block;border:0;border-radius:8px"></td>
<td style="vertical-align:middle;font-family:${FONT};font-size:18px;font-weight:600;letter-spacing:-0.02em;color:${C.text}">FreeMath<span style="color:${C.primary}">Camp</span></td>
</tr></table></a>
</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:16px">
<table ${TABLE} width="100%">
<tr><td style="font-size:0;line-height:0"><a href="${escape(cta.href)}" style="text-decoration:none"><img src="${escape(origin)}/email/${art}.png" width="558" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0"></a></td></tr>
<tr><td style="padding:32px 32px 28px">
<div style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.primary}">${escape(eyebrow)}</div>
<h1 style="margin:0 0 16px;font-family:${DISPLAY};font-size:34px;line-height:1.15;font-weight:400;letter-spacing:-0.01em;color:${C.text}">${escape(heading)}</h1>
${paragraphs.map((p) => paragraph(escape(p))).join("\n")}
${blocks}
<table ${TABLE} style="margin-top:8px"><tr><td style="border-radius:12px;background:${C.primary}">
<a href="${escape(cta.href)}" style="display:inline-block;padding:15px 28px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${escape(cta.label)} &rarr;</a>
</td></tr></table>
${secondary ? `<p style="margin:14px 0 0;font-size:14px;line-height:1.5"><a href="${escape(secondary.href)}" style="color:${C.primary};font-weight:600;text-decoration:none">${escape(secondary.label)} &rarr;</a></p>` : ""}
${more ? `<div style="margin-top:32px;padding-top:28px;border-top:1px solid ${C.border}">${more}</div>` : ""}
${note ? `<p style="margin:${more ? 8 : 24}px 0 0;font-size:13px;line-height:1.6;color:${C.faint}">${note}</p>` : ""}
</td></tr>
<tr><td style="padding:18px 32px 20px;background:${C.panel};border-top:1px solid ${C.border};border-radius:0 0 15px 15px">
<table ${TABLE} width="100%"><tr>
<td width="48" valign="top"><img src="${escape(origin)}/email-logo.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>
<td valign="top" style="font-size:13px;line-height:1.55;color:${C.muted}"><b style="color:${C.text}">${escape(stripTitle)}</b><br>${escape(stripText)} <a href="${APP_STORE_URL}" style="color:${C.primary};font-weight:600;text-decoration:none;white-space:nowrap">Get the app &rarr;</a></td>
</tr></table>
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
/** The same note for the plain-text part. */
const appLine = (app: "links" | "web" = "links") => `${APP_STRIP[app].join(". ")}\nGet the app: ${APP_STORE_URL}`;

const signOff = "Best wishes,\nFreeMathCamp";
const copyLink = (href: string) =>
  `If the button doesn't work, copy this address into your browser:<br><a href="${escape(href)}" style="color:${C.primary};word-break:break-all">${escape(href)}</a>`;
const lessonUrl = (origin: string, id: string) => `${origin}/courses/${COURSE.id}/${id}`;
const FIRST_UNIT = COURSE.units[0]!;
const FIRST_LESSON = { id: FIRST_UNIT.exercises[0]!.id, title: FIRST_UNIT.exercises[0]!.title, unit: FIRST_UNIT.title };

export const verificationEmail = ({ name, link: href, origin }: { name: string; link: string; origin: string }) => {
  const reason = "You're receiving this because this address was used to sign up for FreeMathCamp. If that wasn't you, you can safely ignore this email.";
  const unlocks = [
    "Practice that adapts to you, problem by problem",
    "Reviews timed to return just before an idea fades",
    `A daily plan, streaks and progress across all ${LESSON_COUNT} lessons`,
    "Weekly leagues, if you'd like a little friendly competition",
  ];
  const trail = COURSE.units.slice(0, 5).map((u, i) => `${i + 1}. ${u.title} (${counted(u.exercises.length, "lesson")})`);
  return {
    subject: "Confirm your email to unlock FreeMathCamp",
    text: `Hi ${name},\n\nWelcome to FreeMathCamp! Confirm your email address to start practising and save your progress:\n${href}\n\nConfirming unlocks:\n${unlocks.map((u) => `- ${u}`).join("\n")}\n\nYour first lesson is ${FIRST_LESSON.title}, about 10 minutes. The ${COURSE.title} trail starts with:\n${trail.join("\n")}\n...and goes on for ${COURSE.units.length - 5} more units, all the way to ${COURSE.units.at(-1)!.title}.\n\nThis link can be used once and expires in 24 hours.\n\n${appLine()}\n\n${signOff}\n\n${reason}`,
    html: layout({
      origin,
      art: "verify",
      eyebrow: "Welcome to camp",
      heading: `One tap and you're in, ${firstName(name)}`,
      preheader: "Confirm your email to unlock adaptive practice, spaced reviews and your daily plan.",
      paragraphs: ["Confirm your email address and the whole of Foundations opens up, from place value to a first look at limits. It's free, with no adverts and no paywall."],
      blocks: checklist(unlocks),
      cta: { label: "Confirm email address", href },
      more: `${lessonCard(FIRST_LESSON, "Your first lesson")}${courseTrail()}`,
      note: `This link can be used once and expires in 24 hours. ${copyLink(href)}`,
      reason,
    }),
  };
};

export const passwordResetEmail = ({ name, link: href, origin, progress }: { name: string; link: string; origin: string; progress?: EmailProgress | undefined }) => {
  const reason = "You're receiving this because someone asked to reset the password for this address on FreeMathCamp. If that wasn't you, you can safely ignore this email: your password won't change.";
  const steps = ["Tap the button and choose a new password", "We sign you out on every other device", "Sign in with the new password, on the web and in the app"];
  const waiting = progress && progress.started > 0 ? progress : undefined;
  return {
    subject: "Reset your FreeMathCamp password",
    text: `Hi ${name},\n\nWe got a request to reset your FreeMathCamp password. Choose a new one here:\n${href}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nThis link can be used once and expires in 1 hour.${waiting ? `\n\nWaiting for you:\n${progressLines(waiting).join("\n")}` : ""}\n\n${appLine("web")}\n\n${signOff}\n\n${reason}`,
    html: layout({
      origin,
      art: "reset",
      eyebrow: "Password reset",
      heading: "Let's get you back in",
      preheader: "Choose a new password. The link works once and expires in 1 hour.",
      paragraphs: [`Hi ${firstName(name)},`, "We got a request to reset your FreeMathCamp password. Choose a new one and you'll be straight back to practising, with your streak and progress exactly where you left them."],
      blocks: checklist(steps, true),
      cta: { label: "Choose a new password", href },
      more: `${waiting ? progressStrip(waiting, "Waiting for you") : ""}${aside("Didn't ask for this? Ignore this email and nothing changes. Your current password keeps working.")}`,
      note: `This link can be used once and expires in 1 hour. Resetting your password signs you out on your other devices. ${copyLink(href)}`,
      app: "web",
      reason,
    }),
  };
};

/** How each emailed notification looks: its illustration, the label over the heading and the button. */
const LOOKS: Record<string, { art: Art; eyebrow: string; cta: string }> = {
  new_sign_in: { art: "signin", eyebrow: "Security alert", cta: "Review your account" },
  google_linked: { art: "linked", eyebrow: "Account update", cta: "Review sign-in methods" },
  apple_linked: { art: "linked", eyebrow: "Account update", cta: "Review sign-in methods" },
  password_changed: { art: "password", eyebrow: "Security notice", cta: "Review your account" },
  password_set: { art: "key", eyebrow: "Security notice", cta: "Review your account" },
  password_reset: { art: "support", eyebrow: "Security notice", cta: "Sign in and change it" },
  sessions_revoked: { art: "devices", eyebrow: "Security notice", cta: "Review your account" },
  progress_reset: { art: "fresh", eyebrow: "A fresh start", cta: "Start from lesson 1" },
  reminder_start: { art: "start", eyebrow: "Your first lesson", cta: "Start your first lesson" },
  reminder_inactive: { art: "comeback", eyebrow: "Welcome back", cta: "Pick up where you left off" },
  weekly_summary: { art: "week", eyebrow: "Weekly summary", cta: "See your progress" },
  // Only emailed to learners who asked for these in their notification settings.
  unit_mastered: { art: "unit", eyebrow: "Unit mastered", cta: "See your progress" },
  course_milestone: { art: "summit", eyebrow: "Milestone", cta: "See your progress" },
  problems_milestone: { art: "problems", eyebrow: "Milestone", cta: "See your progress" },
  league_result: { art: "league", eyebrow: "League result", cta: "See your league" },
};

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
/** The problem counts that earn a milestone (domain/notifications), to show how far the next one is. */
const PROBLEM_STEPS = [50, 100, 250, 500, 1000, 2500, 5000, 10000];

const when = (at: Date, timeZone: string) => {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(at);
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
};

type Extras = {
  /** Between the message and the button: what the email is about. */
  lead: string;
  /** Under the button: progress, charts and shortcuts. */
  more: string;
  /** The same for the plain-text part. */
  lines: string[];
  art?: Art;
  secondary?: { label: string; href: string };
};

/**
 * What a notification's data and the learner's progress add to its email: the
 * week's numbers and chart, the lesson that's next, the device behind a
 * sign-in, the league ladder. Older notifications without data, and emails
 * sent without progress, simply get less.
 */
const extras = (kind: string, { data, at, timeZone, progress: p, origin, href }: { data: Record<string, unknown>; at: Date; timeZone: string; progress: EmailProgress | undefined; origin: string; href: string }): Extras => {
  const fromData = data.lesson as { id?: unknown; title?: unknown; unit?: unknown } | undefined;
  const next = fromData && text(fromData.title) ? { id: text(fromData.id), title: text(fromData.title)!, unit: text(fromData.unit) } : (p?.next ?? null);
  const nextHref = next?.id ? lessonUrl(origin, next.id) : undefined;
  const nextCard = (label?: string) => (next ? lessonCard(next, label, nextHref) : "");
  const nextLine = next ? [`Next up: ${next.title}${next.unit ? ` (${next.unit})` : ""}${nextHref ? `\n${nextHref}` : ""}`] : [];
  const places = (...list: Place[]) => ({ html: shortcuts(origin, list), lines: shortcutLines(origin, list) });
  // A second way in, unless the button already goes there.
  const plan = href.endsWith(PLACES.plan.path) ? undefined : { label: "Or open today's plan", href: `${origin}${PLACES.plan.path}` };
  const time = when(at, timeZone);
  const safe = p ? progressStrip(p) : "";

  switch (kind) {
    case "weekly_summary": {
      const stats = [
        { value: num(count(data.problems)), label: `${plural(count(data.problems), "problem")} solved`, show: count(data.problems) > 0 },
        { value: String(count(data.mastered)), label: `${plural(count(data.mastered), "lesson")} mastered`, show: count(data.mastered) > 0 },
        { value: String(count(data.streak)), label: "day streak", show: count(data.streak) > 1 },
      ].filter((s) => s.show);
      const jump = places("plan", "course", "leagues");
      return {
        lead: `${stats.length ? statTiles(stats) : ""}${nextCard("Up next this week")}`,
        more: `${p ? `${weekChart(p)}${progressPanel(p)}${unitRows(p)}${p.league ? leagueLadder(p.league.tier, "Your league this week", [`#${p.league.rank} of ${p.league.size}`, `${num(p.league.xp)} XP`]) : ""}` : ""}${jump.html}`,
        lines: [...stats.map((s) => `${s.value} ${s.label}`), ...nextLine, ...(p ? progressLines(p) : []), ...(p?.league ? [`${p.league.tier} League: #${p.league.rank} of ${p.league.size}, ${num(p.league.xp)} XP this week`] : []), ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "reminder_start": {
      const steps = ["Read a short lesson with worked examples", "Practise six problems that adapt to you", "Come back for quick reviews, timed so it sticks"];
      const jump = places("plan", "course");
      return {
        lead: `${nextCard("Start here")}${checklist(steps, true)}`,
        more: `${courseTrail()}${jump.html}`,
        lines: [...nextLine, ...steps.map((s, i) => `${i + 1}. ${s}`), ...jump.lines],
      };
    }
    case "reminder_inactive": {
      const jump = places("plan", "course", "progress");
      return {
        lead: `${nextCard()}${aside("Ten minutes is plenty. Today's plan starts with a gentle review, then builds back up to where you were.")}`,
        more: `${p && p.started > 0 ? progressPanel(p, "Still yours") : ""}${jump.html}`,
        lines: [...nextLine, ...(p && p.started > 0 ? progressLines(p) : []), ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "unit_mastered": {
      const unit = p?.units.find((u) => u.title === text(data.unit));
      const number = count(data.unitNumber);
      const jump = places("plan", "course");
      return {
        lead: `${text(data.unit) ? hero(number ? `Unit ${number}` : "Mastered", `${text(data.unit)!}, mastered`, unit ? `All ${counted(unit.total, "lesson")}, every one of them solid.` : "") : ""}${nextCard("Up next")}`,
        more: `${p ? `${unitRows(p)}${progressPanel(p)}` : ""}${jump.html}`,
        lines: [...nextLine, ...(p ? progressLines(p) : []), ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "course_milestone": {
      const mastered = count(data.mastered) || p?.mastered || 0;
      const total = count(data.total) || p?.total || LESSON_COUNT;
      const fraction = typeof data.fraction === "number" ? data.fraction : mastered / total;
      const jump = places("plan", "course");
      return {
        lead: `${hero(`${Math.round(fraction * 100)}%`, `of ${p?.course ?? COURSE.title} mastered`, mastered ? `${num(mastered)} of ${num(total)} lessons` : "", bar([{ share: fraction, color: C.primary }]))}${fraction < 1 ? nextCard("Up next") : ""}`,
        more: `${p ? `${unitRows(p)}${progressPanel(p)}` : ""}${jump.html}`,
        lines: [...(fraction < 1 ? nextLine : []), ...(p ? progressLines(p) : []), ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "problems_milestone": {
      const solved = count(data.count);
      const target = PROBLEM_STEPS.find((m) => m > solved);
      const jump = places("plan", "course");
      return {
        lead: `${solved ? hero(num(solved), "problems solved", target ? `Next milestone: ${num(target)}` : "", target ? bar([{ share: solved / target, color: C.primary }]) : "") : ""}${nextCard("Up next")}`,
        more: `${p ? `${weekChart(p)}${progressPanel(p)}` : ""}${jump.html}`,
        lines: [...(target ? [`Next milestone: ${num(target)} problems`] : []), ...nextLine, ...(p ? progressLines(p) : []), ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "league_result": {
      const tier = text(data.tier) ?? p?.league?.tier;
      const promoted = data.result === "promoted";
      const rank = count(data.rank);
      const jump = places("plan", "progress");
      const now = p?.league ? [`#${p.league.rank} of ${p.league.size} so far this week`, `${num(p.league.xp)} XP`] : [];
      return {
        ...(promoted && { art: "promoted" as const }),
        lead: `${tier ? leagueLadder(tier, promoted ? "Promoted" : "Your league this week", [...(rank ? [`Finished #${rank} last week`] : []), ...now]) : ""}${aside("Every problem you solve earns XP. Harder problems are worth more, a first-try answer keeps all of it and hints trim it a little.")}`,
        more: `${nextCard("Earn your first XP of the week")}${p ? progressPanel(p) : ""}${jump.html}`,
        lines: [...(tier ? [`League: ${tier}`] : []), ...(rank ? [`Finished #${rank} last week`] : []), ...now, ...nextLine, ...jump.lines],
        ...(plan && { secondary: plan }),
      };
    }
    case "progress_reset": {
      const cleared = ["Mastery for every lesson", "Your review schedule", "Your practice history and streak"];
      const jump = places("plan", "course");
      return {
        lead: `${lessonCard(FIRST_LESSON, "Start again here", lessonUrl(origin, FIRST_LESSON.id))}${details([
          ["Cleared", cleared.join(", ").replace(/, Your/g, ", your")],
          ["Kept", "Your account, settings and league"],
          ["When", time],
        ])}`,
        more: `${courseTrail()}${jump.html}`,
        lines: [`Cleared: ${cleared.join("; ")}`, "Kept: your account, settings and league", `When: ${time}`, ...jump.lines],
      };
    }
    case "new_sign_in": {
      const rows: [string, string][] = [...(text(data.device) ? [["Device", text(data.device)!] as [string, string]] : []), ...(text(data.ip) ? [["IP address", text(data.ip)!] as [string, string]] : []), ["When", time]];
      const steps = ["Reset your password. That signs out every device, including this one.", "Check which sign-in methods are connected to your account.", "If someone else may read this inbox, change your email password too."];
      return {
        lead: `${details(rows)}${wasThisYou("There's nothing to do. Every device that's signed in is listed under Settings, then Security.", steps)}`,
        more: `${safe}`,
        lines: [...rows.map(([k, v]) => `${k}: ${v}`), "If this wasn't you:", ...steps.map((s, i) => `${i + 1}. ${s}`)],
      };
    }
    case "google_linked":
    case "apple_linked": {
      const provider = text(data.provider) ?? (kind === "google_linked" ? "Google" : "Apple");
      const rows: [string, string][] = [
        ["Sign-in method", provider],
        ["Connected", time],
      ];
      const means = [`Sign in with ${provider} in one tap, on the web and in the app`, "Your email address and any password still work as before", "Your progress, streak and league are the same whichever way you sign in"];
      return {
        lead: `${details(rows)}${checklist(means)}`,
        more: `${callout("bad", "Didn't connect this?", "", ["Reset your password. That signs out every device.", `Check the security of your ${provider} account.`])}${safe}`,
        lines: [...rows.map(([k, v]) => `${k}: ${v}`), ...means.map((m) => `- ${m}`)],
      };
    }
    case "password_changed":
    case "password_set": {
      const signedOut = count(data.signedOut);
      const rows: [string, string][] = [
        ["What changed", kind === "password_set" ? "A password was added" : data.byLink ? "Password reset by email link" : "Password changed"],
        ["When", time],
        ...(signedOut ? [["Signed out", counted(signedOut, "other device")] as [string, string]] : []),
      ];
      const steps = ["Reset your password straight away. That signs out every device.", "Check which sign-in methods are connected to your account.", "If someone else may read this inbox, change your email password too."];
      return {
        lead: `${details(rows)}${wasThisYou("Nothing more to do. Use the new password next time you sign in, on the web and in the app.", steps)}`,
        more: `${safe}`,
        lines: [...rows.map(([k, v]) => `${k}: ${v}`), "If this wasn't you:", ...steps.map((s, i) => `${i + 1}. ${s}`)],
      };
    }
    case "password_reset": {
      const steps = ["Sign in with the new password you were given", "Open Settings, then Security", "Choose a password that only you know"];
      return {
        lead: `${details([["What changed", "Password reset by FreeMathCamp support"], ["When", time], ["Signed out", "Every device"]])}${checklist(steps, true)}`,
        more: `${safe}`,
        lines: [`When: ${time}`, ...steps.map((s, i) => `${i + 1}. ${s}`)],
      };
    }
    case "sessions_revoked": {
      const signedOut = count(data.count);
      const rows: [string, string][] = [...(signedOut ? [["Signed out", counted(signedOut, "other device")] as [string, string]] : []), ["Still signed in", "The device you used"], ["When", time]];
      return {
        lead: `${details(rows)}${aside("Those devices need your password to get back in. Nothing is lost: your progress is waiting on each of them when you sign in again.")}`,
        more: `${safe}`,
        lines: [...rows.map(([k, v]) => `${k}: ${v}`)],
      };
    }
    default:
      return { lead: "", more: "", lines: [] };
  }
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
  progress,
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
  /** Where the learner stands now, for the progress shown under the message. */
  progress?: EmailProgress | undefined;
}) => {
  const greeting = `Hi ${firstName(name)},`;
  const look = LOOKS[kind] ?? (reminder ? { art: "start" as const, eyebrow: "Reminder", cta: "Continue learning" } : { art: "security" as const, eyebrow: "Account notice", cta: "Review your account" });
  const extra = extras(kind, { data, at: createdAt, timeZone, progress, origin, href });
  const reason = reminder
    ? `You're receiving this because ${topic ?? "reminder"} emails are switched on for your account.`
    : "This is a security notice about your FreeMathCamp account, so we always send it.";
  const links = [...(unsubscribe ? [{ label: "Unsubscribe from all optional emails", href: unsubscribe }] : []), { label: "Notification settings", href: settings }];
  const forgot = `${origin}/forgot-password`;
  const securityNote = reminder || kind === "progress_reset" ? undefined : `Something not right? ${link(forgot, "Reset your password", C.primary)} and we'll sign out every device.`;
  return {
    subject: title,
    text: [greeting, body, ...(extra.lines.length ? [extra.lines.join("\n")] : []), `${look.cta}: ${href}`, appLine(), signOff, `${reason}\n${links.map((l) => `${l.label}: ${l.href}`).join("\n")}`].join("\n\n"),
    html: layout({
      origin,
      art: extra.art ?? look.art,
      eyebrow: look.eyebrow,
      heading: title,
      preheader: body,
      paragraphs: [greeting, body],
      blocks: extra.lead,
      cta: { label: look.cta, href },
      secondary: extra.secondary,
      more: extra.more,
      ...(securityNote && { note: securityNote }),
      reason,
      links,
    }),
    ...(oneClickUnsubscribe && { headers: { "List-Unsubscribe": `<${oneClickUnsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
  };
};

/* ---- Emails the admin writes by hand (application/email-broadcasts.ts) ---- */

/** What the admin wrote; the button's link is already a full address. */
export interface AnnouncementContent {
  subject: string;
  /** The line mail apps show beside the subject; the start of the message when null. */
  preheader: string | null;
  /** Small label above the heading. */
  eyebrow: string;
  heading: string;
  /**
   * Plain text. A blank line starts a new paragraph; lines that all begin "- "
   * become a ticked list and lines that all begin "1." numbered steps.
   * **Bold** is set bold and an https:// address becomes a link.
   */
  body: string;
  art: Art;
  button: { label: string; href: string };
  /** Opens with "Hi <first name>,". */
  greeting: boolean;
  /** Adds where the learner stands in the course under the button. */
  progress: boolean;
}

const WEB_ADDRESS = /https:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/g;
const BULLET = /^[-•*]\s+/;
const NUMBERED = /^\d{1,2}[.)]\s+/;

/** One run of the admin's text as HTML: escaped, with **bold** and web addresses marked up. */
const inline = (text: string) => {
  const bold = (plain: string) => escape(plain).replace(/\*\*([^*]+)\*\*/g, (_, b: string) => `<b style="color:${C.text}">${b}</b>`);
  let html = "";
  let at = 0;
  for (const found of text.matchAll(WEB_ADDRESS)) {
    html += `${bold(text.slice(at, found.index))}<a href="${escape(found[0])}" style="color:${C.primary};text-decoration:underline;word-break:break-word">${escape(found[0])}</a>`;
    at = found.index + found[0].length;
  }
  return html + bold(text.slice(at));
};

/** The message split where blank lines fall, each part's lines trimmed. */
const messageParts = (body: string) =>
  body
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((part) => part.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

const messageHtml = (body: string) =>
  messageParts(body)
    .map((lines) =>
      lines.every((l) => BULLET.test(l))
        ? checklist(lines.map((l) => l.replace(BULLET, "")), false, inline)
        : lines.every((l) => NUMBERED.test(l))
          ? checklist(lines.map((l) => l.replace(NUMBERED, "")), true, inline)
          : paragraph(lines.map(inline).join("<br>")),
    )
    .join("\n");

/** The opening of the message as one plain line, for mail apps to show beside the subject. */
const messageOpening = (body: string) => {
  const first = (messageParts(body)[0] ?? []).map((l) => l.replace(BULLET, "").replace(NUMBERED, "")).join(" ").replace(/\*\*/g, "");
  return first.length > 150 ? `${first.slice(0, 149).trimEnd()}…` : first;
};

/**
 * An email the admin wrote, in the same layout as every other. Optional ones
 * follow the learner's email setting, so they say so and carry an unsubscribe
 * link; a notice is sent whatever that setting is, and says that instead.
 */
export const announcementEmail = ({
  name,
  message,
  optional,
  unsubscribe,
  oneClickUnsubscribe,
  settings,
  origin,
  progress,
}: {
  name: string;
  message: AnnouncementContent;
  /** Whether it was only sent to learners with optional emails on. */
  optional: boolean;
  unsubscribe?: string | undefined;
  oneClickUnsubscribe?: string | undefined;
  settings: string;
  origin: string;
  /** Where the learner stands now, shown when the message asks for it. */
  progress?: EmailProgress | undefined;
}) => {
  const greeting = `Hi ${firstName(name)},`;
  const body = message.body.replace(/\r\n?/g, "\n").trim();
  const reason = optional
    ? "You're receiving this because optional emails are switched on for your FreeMathCamp account."
    : "This is a message about your FreeMathCamp account, so it's sent whatever your email settings.";
  const links = [...(optional && unsubscribe ? [{ label: "Unsubscribe from all optional emails", href: unsubscribe }] : []), { label: "Notification settings", href: settings }];

  // A learner who has started sees how far they've come; one who hasn't sees where the course begins.
  const started = progress && progress.started > 0 ? progress : undefined;
  const places: Place[] = started ? ["plan", "course", "progress"] : ["plan", "course"];
  const next = started?.next;
  const more = !message.progress
    ? ""
    : started
      ? `${next ? lessonCard(next, "Next up", lessonUrl(origin, next.id)) : ""}${progressPanel(started, "Where you are")}${started.week.some((d) => d.problems > 0) ? weekChart(started) : ""}${shortcuts(origin, places)}`
      : `${lessonCard(FIRST_LESSON, "Your first lesson", lessonUrl(origin, FIRST_LESSON.id))}${courseTrail()}${shortcuts(origin, places)}`;
  const moreLines = !message.progress
    ? []
    : [
        ...(started ? [...(next ? [`Next up: ${next.title}${next.unit ? ` (${next.unit})` : ""}\n${lessonUrl(origin, next.id)}`] : []), ...progressLines(started)] : [`Your first lesson: ${FIRST_LESSON.title}\n${lessonUrl(origin, FIRST_LESSON.id)}`]),
        ...shortcutLines(origin, places),
      ];

  return {
    subject: message.subject,
    text: [
      ...(message.greeting ? [greeting] : []),
      body,
      `${message.button.label}: ${message.button.href}`,
      ...(moreLines.length ? [moreLines.join("\n")] : []),
      appLine(),
      signOff,
      `${reason}\n${links.map((l) => `${l.label}: ${l.href}`).join("\n")}`,
    ].join("\n\n"),
    html: layout({
      origin,
      art: message.art,
      eyebrow: message.eyebrow,
      heading: message.heading,
      preheader: message.preheader?.trim() || messageOpening(body),
      paragraphs: message.greeting ? [greeting] : [],
      blocks: messageHtml(body),
      cta: message.button,
      more,
      reason,
      links,
    }),
    ...(optional && oneClickUnsubscribe && { headers: { "List-Unsubscribe": `<${oneClickUnsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
  };
};
