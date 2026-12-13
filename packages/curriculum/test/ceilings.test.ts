import { describe, expect, it } from "vitest";
import { courses, generateProblem, getExercise, type IssuedProblem, type Level } from "../src";

/**
 * Practice is for the idea in the lesson, not for stamina. Past a rough limit a bigger number
 * only makes a question longer: factorising 2860 teaches nothing that factorising 84 doesn't.
 * These tests hold every generator to a ceiling on the numbers it shows or asks for whenever
 * no calculator is allowed, so a later change can't quietly drift back up.
 */

const LEVELS: Level[] = [1, 2, 3];
const SEEDS = 600;

/** Every number a learner has to read or produce: in the question, its choices and its answer. */
const numbersIn = (p: IssuedProblem): number[] => {
  const shown = `${p.prompt} ${p.tex ?? ""} ${(p.choices ?? []).join(" ")}`.replace(/\{,\}/g, "");
  const answer = p.answer.kind === "number" ? [p.answer.value] : p.answer.kind === "choice" ? [] : p.answer.values;
  return [...[...shown.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])), ...answer.map(Math.abs)];
};

/** The largest number in an exercise's by-hand questions at a level. */
const largest = (exerciseId: string, level: Level) => {
  const ref = getExercise("foundations", exerciseId)!;
  let most = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const p = generateProblem(ref, seed * 7919 + level, level);
    if (!p.calculator) most = Math.max(most, ...numbersIn(p));
  }
  return most;
};

/** Lessons where a big number is the point (naming its places, counting its zeros, a power of ten), never something to compute with. */
const BIG_NUMBERS_ARE_THE_LESSON = new Set(["place-value", "scientific-notation", "exponent-basics", "exponential-functions", "logarithms", "log-laws"]);

/** No by-hand question anywhere else goes past this. */
const CEILING = 2000;

/** Tighter limits, per level, where the size of the number is what makes a question hard. */
const LIMITS: Record<string, [number, number, number]> = {
  // Whole numbers
  multiplication: [144, 540, 1000],
  division: [120, 300, 400],
  "order-of-operations": [100, 100, 120],
  "factors-multiples": [40, 72, 100],
  "prime-factorization": [100, 150, 300],
  "gcf-lcm": [60, 120, 240],
  "add-subtract-integers": [20, 40, 80],
  "multiply-divide-integers": [144, 144, 180],
  // Fractions, decimals, percentages and ratios
  "equivalent-fractions": [40, 60, 96],
  "comparing-fractions": [8, 10, 12],
  "add-subtract-fractions": [8, 10, 12],
  "multiply-fractions": [8, 10, 108],
  "divide-fractions": [8, 10, 12],
  "mixed-numbers": [36, 72, 120],
  "decimal-arithmetic": [20, 60, 120],
  "percent-of": [120, 200, 200],
  "percent-change": [300, 320, 320],
  ratios: [56, 100, 144],
  "unit-rates": [108, 480, 500],
  proportions: [24, 40, 20],
  // Powers and roots
  "square-roots": [144, 225, 225],
  "simplifying-radicals": [150, 250, 200],
  "rational-exponents": [225, 125, 125],
  "exponential-equations": [625, 625, 625],
  // Algebra onwards
  "evaluating-expressions": [50, 110, 125],
  "one-step-equations": [108, 108, 108],
  "two-step-equations": [110, 110, 110],
  "multi-step-equations": [110, 110, 110],
  composition: [30, 41, 30],
  "polynomial-division": [60, 100, 100],
  "trig-identities": [17, 17, 17],
  "geometric-sequences": [405, 405, 80],
  "sigma-notation": [105, 335, 750],
  "binomial-theorem": [126, 108, 216],
};

describe("numbers stay within reach when there is no calculator", () => {
  for (const course of courses)
    for (const unit of course.units)
      for (const exercise of unit.exercises) {
        if (BIG_NUMBERS_ARE_THE_LESSON.has(exercise.id)) continue;
        const limits = LIMITS[exercise.id] ?? [CEILING, CEILING, CEILING];
        it(`${exercise.id}: at most ${limits.join(" / ")}`, () => {
          for (const level of LEVELS) expect(largest(exercise.id, level), `${exercise.id} L${level}`).toBeLessThanOrEqual(limits[level - 1]!);
        });
      }

  it("every limit belongs to an exercise", () => {
    for (const id of [...Object.keys(LIMITS), ...BIG_NUMBERS_ARE_THE_LESSON]) expect(getExercise("foundations", id), id).toBeDefined();
  });
});

describe("fractions keep to denominators from the times tables", () => {
  const denominators = (p: IssuedProblem) => [...`${p.prompt} ${p.tex ?? ""} ${(p.choices ?? []).join(" ")}`.matchAll(/\\t?frac\{\d+\}\{(\d+)\}/g)].map((m) => Number(m[1]));

  it.each(["comparing-fractions", "add-subtract-fractions", "multiply-fractions", "divide-fractions", "mixed-numbers"])("%s: nothing past twelfths", (exerciseId) => {
    const ref = getExercise("foundations", exerciseId)!;
    for (const level of LEVELS) for (let seed = 1; seed <= SEEDS; seed++) for (const d of denominators(generateProblem(ref, seed * 7919 + level, level))) expect(d, `${exerciseId} L${level}`).toBeLessThanOrEqual(12);
  });

  it("adds and subtracts over a common denominator of 72 at most, with no negative answer before the top level", () => {
    const ref = getExercise("foundations", "add-subtract-fractions")!;
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    for (const level of LEVELS)
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = generateProblem(ref, seed * 7919 + level, level);
        const [b, d] = denominators(p) as [number, number];
        expect((b * d) / gcd(b, d), p.tex).toBeLessThanOrEqual([24, 40, 72][level - 1]!);
        if (level < 3 && p.answer.kind === "number") expect(p.answer.value, p.tex).toBeGreaterThanOrEqual(0);
      }
  });
});
