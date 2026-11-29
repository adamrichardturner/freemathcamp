import { ancestors, type CourseGraph } from "@fmc/curriculum";
import { round } from "../utils/math";

/**
 * The progress page's plain-language reading of a learner's history: where they
 * are in the course, how this week compares with last, what is tripping them up
 * and why, and which reviews are coming. Pure functions of stored progress, so
 * the web and the iOS app show the same story.
 */

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const startOfDay = (now: Date) => Date.parse(`${isoDay(now.getTime())}T00:00:00Z`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export type LessonStatus = "new" | "learning" | "struggling" | "review" | "mastered";
export type StatusCounts = Record<LessonStatus, number>;

/** One started lesson, as the progress table stores it plus its derived status. */
export interface LessonStats {
  exerciseId: string;
  status: LessonStatus;
  mastery: number;
  /** Mastery after forgetting, as expected today. */
  effectiveMastery: number;
  struggle: number;
  itemsSeen: number;
  cleanSolves: number;
  wrongAttempts: number;
  reveals: number;
  hintsUsed: number;
  totalTimeMs: number;
  sessionsCompleted: number;
  dueAt: Date | null;
  firstPracticedAt: Date | null;
  lastPracticedAt: Date | null;
}

export interface DayStats {
  day: string;
  problems: number;
  cleanSolves: number;
  timeMs: number;
}

export interface StreakStats {
  current: number;
  longest: number;
  activeToday: boolean;
}

export const emptyCounts = (): StatusCounts => ({ new: 0, learning: 0, struggling: 0, review: 0, mastered: 0 });

/** How many of `ids` sit in each status; lessons never practised count as new. */
export const statusCounts = (ids: readonly string[], byId: ReadonlyMap<string, LessonStats>): StatusCounts => {
  const counts = emptyCounts();
  for (const id of ids) counts[byId.get(id)?.status ?? "new"]++;
  return counts;
};

export interface WeekStats {
  problems: number;
  accuracy: number;
  minutes: number;
  activeDays: number;
}

/** The last seven days (today included) beside the seven before them. */
export const compareWeeks = (daily: readonly DayStats[], now: Date): { current: WeekStats; previous: WeekStats } => {
  const today = startOfDay(now);
  const span = (from: number, to: number): WeekStats => {
    const days = daily.filter((d) => {
      const t = Date.parse(`${d.day}T00:00:00Z`);
      return t >= today - from * DAY && t <= today - to * DAY;
    });
    const problems = days.reduce((a, d) => a + d.problems, 0);
    const clean = days.reduce((a, d) => a + d.cleanSolves, 0);
    return {
      problems,
      accuracy: problems ? round(clean / problems) : 0,
      minutes: round(days.reduce((a, d) => a + Number(d.timeMs), 0) / 60_000, 1),
      activeDays: days.filter((d) => d.problems > 0).length,
    };
  };
  return { current: span(6, 0), previous: span(13, 7) };
};

export type StruggleCause = "errors" | "reveals" | "hints" | "slow";

export interface StruggleArea {
  exerciseId: string;
  title: string;
  unitTitle: string;
  status: LessonStatus;
  mastery: number;
  struggle: number;
  itemsSeen: number;
  /** Share of problems solved first try without help. */
  accuracy: number;
  wrongAttempts: number;
  hintsUsed: number;
  reveals: number;
  avgSeconds: number;
  expectedSeconds: number;
  /** Why this lesson is on the list, most telling first. */
  causes: { kind: StruggleCause; label: string }[];
  /** Earlier lessons this one builds on that are still shaky. */
  brushUp: { exerciseId: string; title: string }[];
}

/** A lesson shows up once it has a few problems behind it and more than passing friction. */
const MIN_ITEMS = 3;
const MIN_STRUGGLE = 0.15;

export const struggleAreas = (graph: CourseGraph, lessons: readonly LessonStats[], limit = 5): StruggleArea[] => {
  const byId = new Map(lessons.map((l) => [l.exerciseId, l]));
  const titleOf = (id: string) => graph.byId.get(id)?.exercise.title ?? id;
  return lessons
    .filter((l) => l.itemsSeen >= MIN_ITEMS && (l.status === "struggling" || l.struggle >= MIN_STRUGGLE))
    .sort((a, b) => b.struggle - a.struggle || a.mastery - b.mastery)
    .slice(0, limit)
    .map((l) => {
      const ref = graph.byId.get(l.exerciseId);
      const expectedSeconds = ref?.exercise.expectedSeconds ?? 0;
      const avgSeconds = l.totalTimeMs / 1000 / l.itemsSeen;
      const slowBy = expectedSeconds ? avgSeconds / expectedSeconds : 0;
      const causes: (StruggleArea["causes"][number] & { weight: number })[] = [];
      if (l.wrongAttempts / l.itemsSeen >= 0.25) causes.push({ kind: "errors", label: plural(l.wrongAttempts, "wrong answer"), weight: l.wrongAttempts / l.itemsSeen });
      if (l.reveals > 0 && l.reveals / l.itemsSeen >= 0.08) causes.push({ kind: "reveals", label: `${plural(l.reveals, "solution")} revealed`, weight: (l.reveals / l.itemsSeen) * 3 });
      if (l.hintsUsed / l.itemsSeen >= 0.25) causes.push({ kind: "hints", label: plural(l.hintsUsed, "hint"), weight: (l.hintsUsed / l.itemsSeen) * 0.6 });
      if (slowBy >= 1.5) causes.push({ kind: "slow", label: `${slowBy >= 10 ? Math.round(slowBy) : Math.round(slowBy * 10) / 10}× the usual time`, weight: (slowBy - 1) * 0.3 });
      return {
        exerciseId: l.exerciseId,
        title: titleOf(l.exerciseId),
        unitTitle: ref?.unit.title ?? "",
        status: l.status,
        mastery: round(l.mastery),
        struggle: round(l.struggle),
        itemsSeen: l.itemsSeen,
        accuracy: round(l.cleanSolves / l.itemsSeen),
        wrongAttempts: l.wrongAttempts,
        hintsUsed: l.hintsUsed,
        reveals: l.reveals,
        avgSeconds: Math.round(avgSeconds),
        expectedSeconds,
        causes: causes.sort((a, b) => b.weight - a.weight).map(({ kind, label }) => ({ kind, label })),
        brushUp: ancestors(graph, l.exerciseId)
          .filter((id) => (byId.get(id)?.effectiveMastery ?? 0) < 0.7)
          .slice(0, 2)
          .map((id) => ({ exerciseId: id, title: titleOf(id) })),
      };
    });
};

export interface ReviewForecast {
  /** Reviews due now, overdue ones included. */
  due: number;
  /** Reviews falling due on each of the next seven days; today's holds everything already due. */
  week: { day: string; count: number }[];
  /** When the next review that isn't due yet comes up. */
  nextAt: string | null;
}

export const reviewForecast = (lessons: readonly LessonStats[], now: Date): ReviewForecast => {
  const today = startOfDay(now);
  const scheduled = lessons.filter((l) => l.sessionsCompleted > 0 && l.dueAt).map((l) => l.dueAt!.getTime());
  const week = Array.from({ length: 7 }, (_, i) => ({ day: isoDay(today + i * DAY), count: 0 }));
  for (const t of scheduled) {
    const i = Math.max(0, Math.floor((t - today) / DAY));
    if (i < 7) week[i]!.count++;
  }
  const upcoming = scheduled.filter((t) => t > now.getTime()).sort((a, b) => a - b)[0];
  return { due: scheduled.filter((t) => t <= now.getTime()).length, week, nextAt: upcoming ? new Date(upcoming).toISOString() : null };
};

export interface Pace {
  /** New lessons started per week, over the last four weeks. */
  lessonsPerWeek: number;
  /** Weeks until every lesson has been started at that pace; null without a recent pace or with nothing left. */
  weeksLeft: number | null;
}

export const learningPace = (total: number, lessons: readonly LessonStats[], now: Date): Pace => {
  const since = now.getTime() - 28 * DAY;
  const recent = lessons.filter((l) => l.firstPracticedAt && l.firstPracticedAt.getTime() >= since).length;
  const lessonsPerWeek = round(recent / 4, 1);
  const left = total - lessons.length;
  return { lessonsPerWeek, weeksLeft: lessonsPerWeek > 0 && left > 0 ? Math.ceil(left / lessonsPerWeek) : null };
};

export type InsightKind = "comeback" | "accuracy" | "streak" | "reviews" | "almost" | "unit" | "volume" | "weekday";

export interface Insight {
  kind: InsightKind;
  tone: "positive" | "attention" | "neutral";
  title: string;
  text: string;
  /** A lesson the insight points at, when there is one. */
  exerciseId?: string;
}

const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
/** Too few problems make a week's accuracy noise rather than a trend. */
const MIN_WEEK_PROBLEMS = 10;

interface InsightInput {
  graph: CourseGraph;
  lessons: readonly LessonStats[];
  daily: readonly DayStats[];
  streak: StreakStats;
  weeks: { current: WeekStats; previous: WeekStats };
  reviews: ReviewForecast;
  now: Date;
}

/** Up to `limit` observations worth a learner's attention, most useful first. */
export const buildInsights = ({ graph, lessons, daily, streak, weeks, reviews, now }: InsightInput, limit = 4): Insight[] => {
  const out: Insight[] = [];
  const { current, previous } = weeks;
  const titleOf = (id: string) => graph.byId.get(id)?.exercise.title ?? id;

  const last = lessons.reduce((a, l) => Math.max(a, l.lastPracticedAt?.getTime() ?? 0), 0);
  const idleDays = last ? Math.floor((now.getTime() - last) / DAY) : 0;
  if (idleDays >= 4)
    out.push({ kind: "comeback", tone: "attention", title: `${idleDays} days since you last practised`, text: "Memory fades without use. One short review session brings most of it back." });

  if (current.problems >= MIN_WEEK_PROBLEMS && previous.problems >= MIN_WEEK_PROBLEMS) {
    const points = Math.round((current.accuracy - previous.accuracy) * 100);
    if (points >= 5)
      out.push({ kind: "accuracy", tone: "positive", title: `Accuracy is up ${points} points`, text: `You got ${Math.round(current.accuracy * 100)}% right first try this week, against ${Math.round(previous.accuracy * 100)}% the week before.` });
    else if (points <= -5)
      out.push({ kind: "accuracy", tone: "attention", title: `Accuracy dipped ${-points} points`, text: `${Math.round(current.accuracy * 100)}% first try this week, down from ${Math.round(previous.accuracy * 100)}%. Harder material does that; rereading the lesson before practising helps.` });
  }

  if (streak.current >= 3)
    out.push(
      streak.current >= streak.longest
        ? { kind: "streak", tone: "positive", title: `${streak.current}-day streak, your longest yet`, text: streak.activeToday ? "Today is already counted. Every day from here sets a new record." : "Practise today to push your record further." }
        : { kind: "streak", tone: "positive", title: `${streak.current}-day streak`, text: `${plural(streak.longest - streak.current, "more day")} and you match your best of ${streak.longest}.` },
    );

  if (reviews.due > 0)
    out.push({ kind: "reviews", tone: "attention", title: `${plural(reviews.due, "review")} due`, text: "These lessons are at the point where a quick refresh does the most for long-term memory." });

  const almost = lessons.filter((l) => l.status === "learning" && l.mastery >= 0.7).sort((a, b) => b.mastery - a.mastery);
  if (almost[0])
    out.push({
      kind: "almost",
      tone: "positive",
      title: almost.length === 1 ? "One lesson is close to mastered" : `${almost.length} lessons are close to mastered`,
      text: `${titleOf(almost[0].exerciseId)} is at ${Math.round(almost[0].mastery * 100)}%. One more good session should do it.`,
      exerciseId: almost[0].exerciseId,
    });

  const byId = new Map(lessons.map((l) => [l.exerciseId, l]));
  const toughest = graph.course.units
    .map((u) => {
      const started = u.exercises.map((e) => byId.get(e.id)).filter((l): l is LessonStats => !!l && l.itemsSeen >= MIN_ITEMS);
      return { title: u.title, count: started.length, struggle: started.reduce((a, l) => a + l.struggle, 0) / Math.max(1, started.length) };
    })
    .filter((u) => u.count >= 2 && u.struggle >= 0.25)
    .sort((a, b) => b.struggle - a.struggle)[0];
  if (toughest) out.push({ kind: "unit", tone: "attention", title: `${toughest.title} is your toughest unit`, text: "It takes you more attempts and hints than the rest of the course. The lessons under Focus areas are the place to start." });

  if (previous.problems >= MIN_WEEK_PROBLEMS && current.problems >= previous.problems * 1.25)
    out.push({ kind: "volume", tone: "positive", title: `${Math.round((current.problems / previous.problems - 1) * 100)}% more practice than last week`, text: `${current.problems} problems in the last seven days, up from ${previous.problems}.` });

  const recent = daily.filter((d) => Date.parse(`${d.day}T00:00:00Z`) >= startOfDay(now) - 55 * DAY && d.problems > 0);
  if (recent.length >= 10) {
    const totals = Array.from({ length: 7 }, () => 0);
    for (const d of recent) totals[new Date(`${d.day}T00:00:00Z`).getUTCDay()]! += d.problems;
    const best = totals.indexOf(Math.max(...totals));
    const average = totals.reduce((a, b) => a + b, 0) / 7;
    if (totals[best]! >= average * 1.4) out.push({ kind: "weekday", tone: "neutral", title: `${WEEKDAYS[best]} are your biggest days`, text: "You solve more problems then than on any other day of the week." });
  }

  return out.slice(0, limit);
};

export const progressReport = (graph: CourseGraph, lessons: readonly LessonStats[], daily: readonly DayStats[], streak: StreakStats, activeDays: number, now = new Date()) => {
  const byId = new Map(lessons.map((l) => [l.exerciseId, l]));
  const total = graph.refs.length;
  const weeks = compareWeeks(daily, now);
  const reviews = reviewForecast(lessons, now);
  const latest = [...lessons].sort((a, b) => (b.lastPracticedAt?.getTime() ?? 0) - (a.lastPracticedAt?.getTime() ?? 0))[0];
  const unit = latest ? graph.byId.get(latest.exerciseId)?.unit : undefined;
  const best = daily.reduce<DayStats | null>((a, d) => (d.problems > (a?.problems ?? 0) ? d : a), null);
  return {
    summary: {
      /** Mean mastery over every lesson in the course. */
      completion: total ? round(lessons.reduce((a, l) => a + l.mastery, 0) / total) : 0,
      statuses: statusCounts(graph.refs.map((r) => r.exercise.id), byId),
      /** The unit of the lesson practised most recently. */
      currentUnit: unit ? { unitId: unit.id, title: unit.title, total: unit.exercises.length, ...unitProgress(unit.exercises.map((e) => e.id), byId) } : null,
      pace: learningPace(total, lessons, now),
    },
    week: weeks,
    insights: buildInsights({ graph, lessons, daily, streak, weeks, reviews, now }),
    struggles: struggleAreas(graph, lessons),
    reviews,
    records: {
      /** The busiest day in the window `daily` covers. */
      bestDay: best ? { day: best.day, problems: best.problems } : null,
      activeDays,
    },
  };
};

const unitProgress = (ids: readonly string[], byId: ReadonlyMap<string, LessonStats>) => ({
  started: ids.filter((id) => byId.has(id)).length,
  mastered: ids.filter((id) => byId.get(id)?.status === "mastered").length,
});
