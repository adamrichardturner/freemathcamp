import type { NotificationDraft } from "./notifications";

/** Wall-clock time for a learner, from their IANA time zone. */
export const localClock = (now: Date, timeZone: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  // The instant this local day began (exact except across a DST change in the small hours).
  const dayStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000 - (hour * 60 + minute) * 60_000);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour, minute, weekday: parts.weekday as string, dayStart };
};

export const isValidTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Reminders are only sent between these local hours, unless the learner chose their own. */
export const SEND_WINDOW = { from: 9, to: 20 } as const;
export interface ReminderWindow {
  /** First local hour reminders may arrive in (0–23). */
  from: number;
  /** The hour they stop at (1–24), always after `from`. */
  to: number;
}
export const isValidReminderWindow = (w: ReminderWindow) => Number.isInteger(w.from) && Number.isInteger(w.to) && w.from >= 0 && w.to <= 24 && w.from < w.to;
export const inReminderWindow = (hour: number, w: ReminderWindow = SEND_WINDOW) => hour >= w.from && hour < w.to;
/** Gaps (in days without practice) at which a "come back" reminder is sent, once each per lapse. */
export const INACTIVE_STEPS = [2, 4, 7, 14, 30] as const;
/** Days after sign-up at which a learner who never practised is nudged. */
export const START_STEPS = [1, 3, 7] as const;

export interface ReminderSnapshot {
  now: Date;
  timeZone: string;
  name: string;
  /** When the learner could first practise (email verified). */
  joinedAt: Date;
  lastPracticedAt: Date | null;
  streak: { current: number; activeToday: boolean };
  reviewsDue: number;
  problemsToday: number;
  dailyGoal: number;
  problemsThisWeek: number;
  masteredThisWeek: number;
  nextLesson: { id: string; title: string; unit?: string } | null;
  /** Reminders already created today (local day), across kinds. */
  remindersToday: number;
  /** The learner's own reminder hours; the default window when absent. */
  window?: ReminderWindow;
  /** Reminder topics the learner switched off, so a lower-priority reminder can take the slot. */
  disabled?: readonly ("nudges" | "comeback" | "weekly")[];
}

const DAY = 86_400_000;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const lessonHref = (l: { id: string } | null) => (l ? `/courses/foundations/${l.id}` : "/learn");
/** What the email shows as the lesson to open next. */
const lessonData = (l: ReminderSnapshot["nextLesson"]) => (l ? { lesson: { id: l.id, title: l.title, ...(l.unit && { unit: l.unit }) } } : {});

/**
 * Chooses at most one reminder for this moment. Pure: the scheduler gathers the
 * snapshot and stores whatever this returns; dedupe keys stop repeats.
 */
export const planReminder = (s: ReminderSnapshot): NotificationDraft | null => {
  const { date, hour, weekday } = localClock(s.now, s.timeZone);
  const window = s.window ?? SEND_WINDOW;
  if (!inReminderWindow(hour, window) || s.remindersToday > 0) return null;
  const on = (topic: "nudges" | "comeback" | "weekly") => !s.disabled?.includes(topic);

  // The weekly summary is a morning email, but still arrives for learners whose reminder hours start later.
  if (on("weekly") && weekday === "Mon" && hour < Math.max(12, window.from + 2) && s.problemsThisWeek > 0)
    return {
      kind: "weekly_summary",
      title: "Your week in maths",
      body: `Last week you solved ${plural(s.problemsThisWeek, "problem")}${s.masteredThisWeek ? ` and mastered ${plural(s.masteredThisWeek, "lesson")}` : ""}. Let's make this week even better.`,
      href: "/progress",
      data: { problems: s.problemsThisWeek, mastered: s.masteredThisWeek, streak: s.streak.current, ...lessonData(s.nextLesson) },
      dedupeKey: `weekly_summary:${date}`,
    };

  if (on("nudges") && s.streak.current >= 2 && !s.streak.activeToday && hour >= 18)
    return {
      kind: "reminder_streak",
      title: `Keep your ${s.streak.current}-day streak alive`,
      body: "A few problems before bed is all it takes. Your streak resets at midnight.",
      href: "/learn",
      dedupeKey: `reminder_streak:${date}`,
    };

  if (on("nudges") && s.reviewsDue >= 3 && !s.streak.activeToday && hour < 13)
    return {
      kind: "reminder_reviews",
      title: `${plural(s.reviewsDue, "review")} due`,
      body: "Reviewing just as you start to forget is the fastest way to make it stick. It takes about 5 minutes.",
      href: "/learn",
      dedupeKey: `reminder_reviews:${date}`,
    };

  if (on("nudges") && s.streak.activeToday && s.problemsToday > 0 && s.problemsToday < s.dailyGoal && hour >= 16 && hour < 19) {
    const left = s.dailyGoal - s.problemsToday;
    return {
      kind: "reminder_goal",
      title: `${plural(left, "problem")} to your daily goal`,
      body: "You're nearly there. Finish today's goal while it's fresh.",
      href: "/learn",
      dedupeKey: `reminder_goal:${date}`,
    };
  }

  if (!on("comeback")) return null;

  if (!s.lastPracticedAt) {
    const days = Math.floor((s.now.getTime() - s.joinedAt.getTime()) / DAY);
    const step = [...START_STEPS].reverse().find((d) => days >= d);
    if (step === undefined || days > START_STEPS.at(-1)! + 2) return null;
    return {
      kind: "reminder_start",
      title: `${s.name.split(/\s+/)[0]}, your first lesson is ready`,
      body: s.nextLesson ? `Start with ${s.nextLesson.title}. It takes about 10 minutes, and the practice adapts to you as you go.` : "Pick any lesson and try a few problems. The practice adapts to you as you go.",
      href: lessonHref(s.nextLesson),
      data: lessonData(s.nextLesson),
      dedupeKey: `reminder_start:${step}`,
    };
  }

  const idle = Math.floor((s.now.getTime() - s.lastPracticedAt.getTime()) / DAY);
  const step = [...INACTIVE_STEPS].reverse().find((d) => idle >= d);
  if (step === undefined) return null;
  const lapse = s.lastPracticedAt.toISOString().slice(0, 10);
  const copy: Record<(typeof INACTIVE_STEPS)[number], [string, string]> = {
    2: ["Ready for a quick session?", "A few minutes today keeps what you've learned fresh."],
    4: ["We saved your spot", "Pick up where you left off. Your plan has been adjusted for the time away."],
    7: ["It's been a week", "Maths sticks best when you practise little and often. Ten minutes today makes a real difference."],
    14: ["Your progress is waiting", "Everything you've mastered is still here. Ease yourself back in with a short review."],
    30: ["Come back to Foundations", "It's never too late to pick up where you left off. Today's plan starts gently."],
  };
  const [title, body] = copy[step];
  return {
    kind: "reminder_inactive",
    title,
    body: s.nextLesson && step <= 7 ? `${body} Next up: ${s.nextLesson.title}.` : body,
    href: step <= 7 ? lessonHref(s.nextLesson) : "/learn",
    data: step <= 7 ? lessonData(s.nextLesson) : {},
    dedupeKey: `reminder_inactive:${step}:${lapse}`,
  };
};
