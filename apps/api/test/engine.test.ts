import { getGraph } from "@fmc/curriculum";
import { describe, expect, it } from "vitest";
import {
  buildQueues,
  planDay,
  INITIAL_SCHEDULE,
  itemSignal,
  nextLevel,
  nextSchedule,
  sessionQuality,
  updateMastery,
  updateStruggle,
  type ItemOutcome,
  type Recommendation,
  type ProgressSnapshot,
} from "../src/domain/engine";
import { buildInsights, compareWeeks, progressReport, reviewForecast, struggleAreas, type DayStats, type LessonStats } from "../src/domain/insights";

const outcome = (o: Partial<ItemOutcome> = {}): ItemOutcome => ({
  wrongAttempts: 0,
  revealed: false,
  hintsUsed: 0,
  timeMs: 10_000,
  expectedSeconds: 30,
  level: 2,
  ...o,
});

describe("struggle signal", () => {
  it("is zero for a fast, clean solve", () => {
    const s = itemSignal(outcome());
    expect(s.struggle).toBe(0);
    expect(s.cleanSolve).toBe(true);
  });

  it("weights repeated wrong answers with diminishing increments", () => {
    const [one, two, three] = [1, 2, 3].map((w) => itemSignal(outcome({ wrongAttempts: w })).struggle);
    expect(one).toBeCloseTo(0.5);
    expect(two! - one!).toBeGreaterThan(three! - two!);
  });

  it("penalises slow solves but caps the time penalty", () => {
    const slow = itemSignal(outcome({ timeMs: 120_000 })).struggle;
    const glacial = itemSignal(outcome({ timeMs: 3_600_000 })).struggle;
    expect(slow).toBeGreaterThan(0.3);
    expect(glacial).toBeCloseTo(0.4);
  });

  it("treats revealing the answer as maximal struggle", () => {
    expect(itemSignal(outcome({ revealed: true })).struggle).toBe(1);
  });

  it("EWMA reacts fully to the first item, then smooths", () => {
    expect(updateStruggle(0, 0, 0.8)).toBeCloseTo(0.8);
    expect(updateStruggle(0.8, 10, 0)).toBeCloseTo(0.56);
  });
});

describe("mastery (BKT)", () => {
  it("rises with clean solves and falls with failures", () => {
    let m = 0.15;
    for (let i = 0; i < 3; i++) m = updateMastery({ previous: m, signal: itemSignal(outcome()), level: 2, multipleChoice: false });
    // Three easy wins are encouraging, not proof of mastery.
    expect(m).toBeLessThan(0.8);
    for (let i = 0; i < 3; i++) m = updateMastery({ previous: m, signal: itemSignal(outcome()), level: 2, multipleChoice: false });
    expect(m).toBeGreaterThan(0.85);
    const after = updateMastery({ previous: m, signal: itemSignal(outcome({ revealed: true })), level: 2, multipleChoice: false });
    expect(after).toBeLessThan(m);
  });

  it("gives less credit for guessable multiple choice", () => {
    const sig = itemSignal(outcome());
    const numeric = updateMastery({ previous: 0.3, signal: sig, level: 1, multipleChoice: false });
    const choice = updateMastery({ previous: 0.3, signal: sig, level: 1, multipleChoice: true });
    expect(numeric).toBeGreaterThan(choice);
  });
});

describe("scheduling", () => {
  it("expands intervals after good sessions and resets after poor ones", () => {
    let s = INITIAL_SCHEDULE;
    s = nextSchedule(s, 5);
    expect(s.intervalDays).toBe(1);
    s = nextSchedule(s, 5);
    expect(s.intervalDays).toBe(3);
    s = nextSchedule(s, 4);
    expect(s.intervalDays).toBeGreaterThan(6);
    expect(nextSchedule(s, 1).intervalDays).toBe(1);
  });

  it("grades sessions from accuracy and struggle", () => {
    expect(sessionQuality(1, 0)).toBe(5);
    expect(sessionQuality(0.2, 0.9)).toBeLessThan(3);
  });
});

describe("difficulty staircase", () => {
  it("steps up after two clean solves and down after a struggle", () => {
    const clean = itemSignal(outcome({ timeMs: 5_000 }));
    expect(nextLevel(1, [clean, clean])).toBe(2);
    expect(nextLevel(3, [itemSignal(outcome({ revealed: true }))])).toBe(2);
    expect(nextLevel(1, [itemSignal(outcome({ revealed: true }))])).toBe(1);
  });
});

describe("queues", () => {
  const graph = getGraph("foundations")!;
  const now = new Date("2026-10-31T12:00:00Z");
  const snap = (exerciseId: string, p: Partial<ProgressSnapshot>): ProgressSnapshot => ({
    exerciseId,
    mastery: 0.9,
    struggle: 0.1,
    itemsSeen: 6,
    sessionsCompleted: 1,
    intervalDays: 3,
    dueAt: new Date(now.getTime() + 3 * 86_400_000),
    lastPracticedAt: now,
    ...p,
  });

  it("waits for several problems before calling something a struggle", () => {
    const early = buildQueues(graph, new Map([["place-value", snap("place-value", { itemsSeen: 1, struggle: 0.5, mastery: 0.12, sessionsCompleted: 0, dueAt: null })]]), now);
    expect(early.challenge).toHaveLength(0);
  });

  it("recommends prerequisite-free lessons to a new learner", () => {
    const q = buildQueues(graph, new Map(), now);
    expect(q.next[0]!.exerciseId).toBe("place-value");
    expect(q.review).toHaveLength(0);
    expect(q.plan.length).toBeGreaterThan(0);
  });

  it("surfaces due reviews, challenges with brush-up prerequisites, and ready next steps", () => {
    const progress = new Map([
      ["place-value", snap("place-value", { dueAt: new Date(now.getTime() - 2 * 86_400_000), lastPracticedAt: new Date(now.getTime() - 5 * 86_400_000) })],
      ["add-subtract", snap("add-subtract", {})],
      ["multiplication", snap("multiplication", { mastery: 0.3, struggle: 0.7 })],
    ]);
    const q = buildQueues(graph, progress, now);
    expect(q.review.map((r) => r.exerciseId)).toContain("place-value");
    const ch = q.challenge.find((r) => r.exerciseId === "multiplication");
    expect(ch).toBeDefined();
    expect(q.next.map((r) => r.exerciseId)).toContain("negative-numbers");
    expect(q.plan.map((r) => r.kind)).toEqual(expect.arrayContaining(["review", "challenge", "next"]));
  });
});

describe("planDay", () => {
  const rec = (exerciseId: string, kind: Recommendation["kind"]): Recommendation => ({ exerciseId, kind, priority: 0, reason: "", effectiveMastery: 0 });
  const suggestions = [rec("a", "review"), rec("b", "next"), rec("c", "challenge"), rec("d", "continue"), rec("e", "next")];

  it("plans just enough sessions to cover what's left of the goal", () => {
    const day = planDay(suggestions, 10, 0);
    expect(day.today.map((r) => r.exerciseId)).toEqual(["a", "b"]);
    expect(day.upcoming.map((r) => r.exerciseId)).toEqual(["c", "d", "e"]);
    expect(day.complete).toBe(false);
    expect(planDay(suggestions, 10, 6).today.map((r) => r.exerciseId)).toEqual(["a"]);
  });

  it("adds nothing to today once the goal is met, and keeps the rest as upcoming", () => {
    const day = planDay(suggestions, 10, 12);
    expect(day).toMatchObject({ complete: true, today: [] });
    expect(day.upcoming.map((r) => r.exerciseId)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("switches subject after the session just finished, and between sessions", () => {
    const unit: Record<string, string> = { a: "fractions", b: "fractions", c: "algebra", d: "algebra", e: "geometry" };
    const day = planDay(suggestions, 30, 0, new Set(), { unitOf: (id) => unit[id], lastUnit: "fractions" });
    const order = [...day.today, ...day.upcoming].map((r) => r.exerciseId);
    expect(order[0]).toBe("c");
    for (let i = 1; i < order.length; i++) expect(unit[order[i]!]).not.toBe(unit[order[i - 1]!]);
  });

  it("recalculates when the goal changes", () => {
    expect(planDay(suggestions, 10, 10).complete).toBe(true);
    const raised = planDay(suggestions, 20, 10);
    expect(raised.complete).toBe(false);
    expect(raised.today.map((r) => r.exerciseId)).toEqual(["a", "b"]);
  });

  it("moves lessons already practised today to the back", () => {
    expect(planDay(suggestions, 5, 0, new Set(["a"])).today.map((r) => r.exerciseId)).toEqual(["b"]);
  });
});

describe("progress report", () => {
  const graph = getGraph("foundations")!;
  const now = new Date("2026-10-31T12:00:00Z");
  const DAY = 86_400_000;
  const ids = graph.refs.map((r) => r.exercise.id);
  const lesson = (exerciseId: string, p: Partial<LessonStats> = {}): LessonStats => ({
    exerciseId,
    status: "learning",
    mastery: 0.6,
    effectiveMastery: 0.6,
    struggle: 0.05,
    itemsSeen: 10,
    cleanSolves: 8,
    wrongAttempts: 1,
    reveals: 0,
    hintsUsed: 0,
    totalTimeMs: 10 * 20_000,
    sessionsCompleted: 1,
    dueAt: new Date(now.getTime() + 3 * DAY),
    firstPracticedAt: new Date(now.getTime() - 40 * DAY),
    lastPracticedAt: now,
    ...p,
  });
  const day = (ago: number, problems: number, cleanSolves: number): DayStats => ({ day: new Date(now.getTime() - ago * DAY).toISOString().slice(0, 10), problems, cleanSolves, timeMs: problems * 30_000 });
  const streak = { current: 0, longest: 0, activeToday: false };

  it("compares the last seven days with the seven before", () => {
    const { current, previous } = compareWeeks([day(0, 10, 9), day(6, 10, 7), day(7, 20, 10), day(13, 20, 10), day(14, 99, 99)], now);
    expect(current).toMatchObject({ problems: 20, accuracy: 0.8, minutes: 10, activeDays: 2 });
    expect(previous).toMatchObject({ problems: 40, accuracy: 0.5, activeDays: 2 });
  });

  it("explains why a lesson is a struggle, worst first", () => {
    const expected = graph.byId.get(ids[1]!)!.exercise.expectedSeconds;
    const areas = struggleAreas(graph, [
      lesson(ids[0]!),
      lesson(ids[1]!, { status: "struggling", struggle: 0.6, cleanSolves: 3, wrongAttempts: 9, reveals: 2, hintsUsed: 1, totalTimeMs: 10 * expected * 2000 }),
      lesson(ids[2]!, { struggle: 0.9, itemsSeen: 2 }),
    ]);
    expect(areas.map((a) => a.exerciseId)).toEqual([ids[1]]);
    expect(areas[0]).toMatchObject({ accuracy: 0.3, avgSeconds: expected * 2 });
    expect(areas[0]!.causes.map((c) => c.kind)).toEqual(["errors", "reveals", "slow"]);
    expect(areas[0]!.causes[0]!.label).toBe("9 wrong answers");
  });

  it("counts overdue reviews into today and spreads the rest over the week", () => {
    const f = reviewForecast([lesson(ids[0]!, { dueAt: new Date(now.getTime() - 2 * DAY) }), lesson(ids[1]!, { dueAt: new Date(now.getTime() + 2 * DAY) }), lesson(ids[2]!, { dueAt: new Date(now.getTime() + 30 * DAY) }), lesson(ids[3]!, { sessionsCompleted: 0 })], now);
    expect(f.due).toBe(1);
    expect(f.week.map((d) => d.count)).toEqual([1, 0, 1, 0, 0, 0, 0]);
    expect(f.nextAt).toBe(new Date(now.getTime() + 2 * DAY).toISOString());
  });

  it("summarises the course and picks out what to say", () => {
    const lessons = [
      lesson(ids[0]!, { status: "mastered", mastery: 0.95, lastPracticedAt: new Date(now.getTime() - DAY) }),
      lesson(ids[1]!, { mastery: 0.8, firstPracticedAt: new Date(now.getTime() - 3 * DAY) }),
      lesson(ids[2]!, { status: "review", dueAt: new Date(now.getTime() - DAY), firstPracticedAt: new Date(now.getTime() - 5 * DAY), lastPracticedAt: new Date(now.getTime() - 2 * DAY) }),
    ];
    const report = progressReport(graph, lessons, [day(0, 20, 18), day(8, 20, 12)], { current: 5, longest: 5, activeToday: true }, 2, now);
    expect(report.summary.statuses).toMatchObject({ mastered: 1, learning: 1, review: 1, new: ids.length - 3 });
    expect(report.summary.currentUnit?.unitId).toBe(graph.byId.get(ids[1]!)!.unit.id);
    expect(report.summary.pace).toEqual({ lessonsPerWeek: 0.5, weeksLeft: Math.ceil((ids.length - 3) / 0.5) });
    expect(report.records.bestDay?.problems).toBe(20);
    expect(report.insights.map((i) => i.kind)).toEqual(["accuracy", "streak", "reviews", "almost"]);
    expect(report.insights[0]!.title).toBe("Accuracy is up 30 points");
    expect(report.insights[3]!.exerciseId).toBe(ids[1]);
  });

  it("nudges a learner who has been away and stays quiet for a new one", () => {
    const away = buildInsights({ graph, lessons: [lesson(ids[0]!, { lastPracticedAt: new Date(now.getTime() - 9 * DAY) })], daily: [], streak, weeks: compareWeeks([], now), reviews: reviewForecast([], now), now });
    expect(away.map((i) => i.kind)).toEqual(["comeback"]);
    expect(progressReport(graph, [], [], streak, 0, now)).toMatchObject({ insights: [], struggles: [], summary: { completion: 0, currentUnit: null, pace: { lessonsPerWeek: 0, weeksLeft: null } } });
  });
});
