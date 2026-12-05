import { courses, getGraph } from "@fmc/curriculum";
import { Effect } from "effect";
import { TIERS, weekStart } from "../domain/leagues";
import type { User } from "../infrastructure/db/schema";
import type { EmailProgress } from "../infrastructure/email/templates";
import { streaks } from "./analytics";
import { learnerQueues, statusOf } from "./learning";
import { AnalyticsRepository, LeagueRepository, ProgressRepository } from "./ports";

const COURSE_ID = courses[0]!.id;
const DAY = 86_400_000;

/**
 * Where a learner stands, for the progress shown in their emails: lessons
 * mastered, the streak, the last seven days, each unit, the lesson that's next
 * and their league. Gathered when the email is sent, so it's never stale.
 * An email is worth sending without it, so any failure here yields undefined.
 */
export const emailProgress = (user: User, now = new Date()) =>
  Effect.gen(function* () {
    // Practice opens once the email is confirmed; before that there's nothing to show.
    const graph = getGraph(COURSE_ID);
    if (!graph || !user.email_verified_at) return undefined;
    const rows = yield* Effect.flatMap(ProgressRepository, (r) => r.listForCourse(user.id, COURSE_ID));
    const byId = new Map(rows.map((r) => [r.exercise_id, r]));
    const analytics = yield* AnalyticsRepository;
    const daily = new Map((yield* analytics.dailyActivity(user.id, COURSE_ID, 7)).map((d) => [d.day, d.problems]));
    const streak = streaks(yield* analytics.activeDays(user.id), now);
    const queues = yield* learnerQueues(user.id, COURSE_ID, user.learning_mode);
    const next = queues.next[0] ? graph.byId.get(queues.next[0].exerciseId) : undefined;

    const leagues = yield* LeagueRepository;
    const membership = user.league_opt_in ? yield* leagues.membership(user.id, weekStart(now)) : undefined;
    const standings = membership ? yield* leagues.standings(membership.cohortId) : [];
    const rank = standings.findIndex((s) => s.userId === user.id) + 1;

    const progress: EmailProgress = {
      course: graph.course.title,
      total: graph.refs.length,
      started: rows.filter((r) => r.items_seen > 0).length,
      mastered: rows.filter((r) => statusOf(r, now) === "mastered").length,
      problems: rows.reduce((a, r) => a + r.items_seen, 0),
      streak: { current: streak.current, longest: streak.longest },
      reviewsDue: queues.review.length,
      dailyGoal: user.daily_goal,
      week: Array.from({ length: 7 }, (_, i) => {
        const day = new Date(now.getTime() - (6 - i) * DAY).toISOString().slice(0, 10);
        return { day, problems: Number(daily.get(day) ?? 0) };
      }),
      units: graph.course.units.map((u) => {
        const own = u.exercises.map((e) => byId.get(e.id));
        return {
          title: u.title,
          total: u.exercises.length,
          started: own.filter((r) => r && r.items_seen > 0).length,
          mastered: own.filter((r) => statusOf(r, now) === "mastered").length,
        };
      }),
      next: next ? { id: next.exercise.id, title: next.exercise.title, unit: next.unit.title } : null,
      league: membership && rank > 0 ? { tier: TIERS[membership.tier] ?? TIERS[0], rank, size: standings.length, xp: membership.xp } : null,
    };
    return progress;
  }).pipe(Effect.catchAll((e) => Effect.as(Effect.logWarning(`email progress for ${user.id} failed`, e), undefined)));
