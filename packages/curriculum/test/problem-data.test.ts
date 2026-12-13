import { describe, expect, it } from "vitest";
import { courses, generateProblem, getExercise, problemCheck, problemData, problemFromData, type IssuedProblem, type Level, type Visual } from "../src";

/**
 * The API marks the problem its copy of the curriculum builds from a seed; a client shows the
 * one its copy builds. Every issued problem carries a check so a client can tell when the two
 * differ, and can then show the API's problem, sent as data. These tests hold both halves.
 */

const LEVELS: Level[] = [1, 2, 3];
const SEEDS = 40;

const everyProblem = function* () {
  for (const course of courses)
    for (const unit of course.units)
      for (const exercise of unit.exercises)
        for (const level of LEVELS) for (let seed = 1; seed <= SEEDS; seed++) yield { id: exercise.id, level, seed, problem: generateProblem(getExercise(course.id, exercise.id)!, seed * 7919 + level, level) };
};

const hasFunction = (value: unknown): boolean => typeof value === "function" || (!!value && typeof value === "object" && Object.values(value).some(hasFunction));

type Plot = Extract<Visual, { type: "functionPlot" }>;
const plotOf = (id: string, pick: (p: IssuedProblem) => Visual | undefined, want: (plot: Plot) => boolean = () => true) => {
  for (const { id: exerciseId, problem } of everyProblem()) {
    const visual = pick(problem);
    if (exerciseId === id && visual?.type === "functionPlot" && visual.functions.length > 0 && want(visual)) return { problem, plot: visual };
  }
  throw new Error(`no plotted function found in ${id}`);
};
const revivedPlot = (problem: IssuedProblem, pick: (p: IssuedProblem) => Visual | undefined) => pick(problemFromData(JSON.parse(JSON.stringify(problemData(problem))))) as Plot;

describe("a problem as data", () => {
  it("survives being sent as JSON, for every exercise at every level", () => {
    let count = 0;
    for (const { id, level, seed, problem } of everyProblem()) {
      const data = problemData(problem);
      const sent = JSON.parse(JSON.stringify(data));
      expect(sent, `${id} L${level} seed ${seed}`).toEqual(data);
      expect(hasFunction(data), `${id} L${level} seed ${seed}`).toBe(false);
      const shown = problemFromData(sent);
      // What the learner reads and what gets marked come back word for word.
      expect([shown.prompt, shown.tex, shown.choices, shown.answer, shown.hints, shown.solution, shown.calculator, shown.inputHint]).toEqual(
        JSON.parse(JSON.stringify([data.prompt, data.tex, data.choices, data.answer, data.hints, data.solution, data.calculator, data.inputHint])).map((v: unknown) => v ?? undefined),
      );
      // With no graph to rebuild, the problem shown is the problem sent, exactly.
      if (!hasFunction(problem)) expect(problemCheck(shown), `${id} L${level} seed ${seed}`).toBe(problemCheck(problem));
      count++;
    }
    expect(count).toBeGreaterThan(10_000);
  });

  it("keeps a straight line exactly, however far the graph is panned", () => {
    const { problem, plot } = plotOf("slope", (p) => p.visual);
    const data = JSON.stringify(problemData(problem));
    expect(data).toContain('"line"');
    expect(data).not.toContain('"ys"');
    const shown = revivedPlot(problem, (p) => p.visual);
    for (const x of [-500, -7.25, 0, 1 / 3, 6, 1000]) expect(shown.functions[0]!.fn(x)).toBeCloseTo(plot.functions[0]!.fn(x), 6);
  });

  it("rebuilds a curve from its values across the graph", () => {
    const { problem, plot } = plotOf("solving-quadratics-factoring", (p) => p.solutionVisual);
    const shown = revivedPlot(problem, (p) => p.solutionVisual);
    const [from, to] = plot.viewBox?.x ?? [-6, 6];
    for (let x = from; x <= to; x += 0.137) expect(shown.functions[0]!.fn(x)).toBeCloseTo(plot.functions[0]!.fn(x), 2);
    // Far outside the view there is nothing to draw, not a made-up curve.
    expect(shown.functions[0]!.fn(to + 10 * (to - from))).toBeNaN();
  });

  it("keeps the break in a curve that has one", () => {
    const broken = (plot: Plot) => {
      const [from, to] = plot.viewBox?.x ?? [-6, 6];
      for (let x = from; x <= to; x += 0.01) if (Number.isNaN(plot.functions[0]!.fn(x))) return x;
      return null;
    };
    const { problem, plot } = plotOf("rational-functions", (p) => p.solutionVisual, (p) => broken(p) !== null);
    const shown = revivedPlot(problem, (p) => p.solutionVisual);
    const gap = broken(plot)!;
    expect(shown.functions[0]!.fn(gap)).toBeNaN();
    // Either side of the break the two branches stay apart: no line is drawn through it.
    for (const x of [gap - 1, gap + 1]) expect(shown.functions[0]!.fn(x)).toBeCloseTo(plot.functions[0]!.fn(x), 2);
  });

  it("draws nothing for a curve written in a form it doesn't know", () => {
    const { problem } = plotOf("slope", (p) => p.visual);
    const data = JSON.parse(JSON.stringify(problemData(problem)).replace(/"\$fn":\{"line":[^}]*\}/, '"$fn":{"spline":[1,2,3]}'));
    const shown = problemFromData(data).visual as Plot;
    expect(shown.functions[0]!.fn(1)).toBeNaN();
  });
});

describe("a problem's check", () => {
  const ref = getExercise("foundations", "percent-of")!;
  const problem = generateProblem(ref, 42, 2);

  it("is the same for the same problem, wherever it is built", () => {
    expect(problemCheck(generateProblem(ref, 42, 2))).toBe(problemCheck(problem));
    expect(problemCheck(problem)).toMatch(/^[0-9a-z]{14}$/);
  });

  it("changes with anything a learner would see or be marked on", () => {
    const changes: Partial<IssuedProblem>[] = [
      { prompt: `${problem.prompt} ` },
      { answer: { kind: "number", value: 7 } },
      { hints: [...problem.hints, "One more hint."] },
      { solution: problem.solution.slice(0, -1) },
      { calculator: !problem.calculator },
      { visual: { type: "percentGrid", percent: 37 } },
    ];
    for (const change of changes) expect(problemCheck({ ...problem, ...change }), JSON.stringify(Object.keys(change))).not.toBe(problemCheck(problem));
  });

  it("tells every question in a long run of one exercise apart", () => {
    const checks = new Map<string, string>();
    for (let seed = 1; seed <= 2000; seed++) {
      const p = generateProblem(ref, seed, 3);
      const whole = JSON.stringify(problemData(p)), check = problemCheck(p);
      expect(checks.get(check) ?? whole).toBe(whole);
      checks.set(check, whole);
    }
    expect(checks.size).toBeGreaterThan(20);
  });

  it("ignores the last bits of a number, which engines may round differently", () => {
    const answer = (value: number): IssuedProblem => ({ ...problem, answer: { kind: "number", value } });
    expect(problemCheck(answer(0.1 + 0.2))).toBe(problemCheck(answer(0.3)));
    expect(problemCheck(answer(Math.sin(Math.PI)))).toBe(problemCheck(answer(0)));
    expect(problemCheck(answer(0.3001))).not.toBe(problemCheck(answer(0.3)));
    // Whole numbers are never rounded, however long.
    expect(problemCheck(answer(9_007_199_254_740_991))).not.toBe(problemCheck(answer(9_007_199_254_740_990)));
  });

  it("is pinned: changing how it is worked out would send every client to the API for every problem", () => {
    const fixed: IssuedProblem = { prompt: "What is $2 + 2$?", answer: { kind: "number", value: 4 }, hints: ["Count on from 2."], solution: [{ md: "Add.", tex: "2 + 2 = 4" }], calculator: false };
    expect(problemCheck(fixed)).toBe("1h4wrio0jctwk0");
  });
});
