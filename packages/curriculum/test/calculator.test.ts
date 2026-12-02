import { describe, expect, it } from "vitest";
import { courses, generateProblem, getExercise, type IssuedProblem, type Level } from "../src";

const LEVELS: Level[] = [1, 2, 3];

/** Every question an exercise asks at a level, over a spread of seeds. */
const sample = (exerciseId: string, level: Level, seeds = 80): IssuedProblem[] => {
  const ref = getExercise("foundations", exerciseId)!;
  return Array.from({ length: seeds }, (_, i) => generateProblem(ref, (i + 1) * 7919 + level, level));
};

/** The share of an exercise's questions at a level that allow a calculator. */
const share = (exerciseId: string, level: Level) => {
  const problems = sample(exerciseId, level);
  return problems.filter((p) => p.calculator).length / problems.length;
};

describe("calculator use", () => {
  it("every question says whether a calculator is allowed", () => {
    for (const course of courses)
      for (const unit of course.units)
        for (const exercise of unit.exercises) {
          expect(typeof exercise.calculator, exercise.id).toBe("boolean");
          for (const level of LEVELS) for (const p of sample(exercise.id, level, 20)) expect(typeof p.calculator, exercise.id).toBe("boolean");
        }
  });

  it("allows one wherever the worked solution reaches for one", () => {
    for (const course of courses)
      for (const unit of course.units)
        for (const exercise of unit.exercises)
          for (const level of LEVELS)
            for (const p of sample(exercise.id, level, 40))
              if (p.solution.some((s) => /calculator/i.test(s.md))) expect(p.calculator, `${exercise.id} L${level}: ${p.prompt}`).toBe(true);
  });

  it("keeps the units that are all head and paper work calculator-free", () => {
    const course = courses.find((c) => c.id === "foundations")!;
    for (const unitId of ["integers", "ratios", "algebra", "linear", "functions", "sequences", "calculus-ready"])
      for (const exercise of course.units.find((u) => u.id === unitId)!.exercises)
        for (const level of LEVELS) expect(share(exercise.id, level), `${exercise.id} L${level}`).toBe(0);
  });

  it.each<[string, Level, "never" | "always" | "sometimes"]>([
    // Written methods the course teaches: no calculator, however big the numbers get.
    ["multiplication", 3, "never"],
    ["division", 3, "never"],
    ["decimal-arithmetic", 3, "never"],
    ["percent-change", 3, "never"],
    ["square-roots", 3, "never"],
    ["unit-circle", 3, "never"],
    ["trig-equations", 3, "never"],
    ["logarithms", 3, "never"],
    // Small numbers factor in the head; five primes multiplied together don't.
    ["prime-factorization", 1, "never"],
    ["prime-factorization", 3, "sometimes"],
    // Reading a ratio off a triangle is exact; a side or an angle needs sin, cos or tan worked out.
    ["right-triangle-trig", 1, "never"],
    ["right-triangle-trig", 2, "always"],
    ["right-triangle-trig", 3, "always"],
    // Whole-number powers by hand, percentage growth over years with a calculator.
    ["exponential-functions", 1, "never"],
    ["exponential-functions", 2, "always"],
    ["exponential-equations", 2, "never"],
    ["exponential-equations", 3, "always"],
    ["natural-log", 1, "sometimes"],
    ["natural-log", 3, "always"],
    // Anything with π may be given as a decimal.
    ["circles", 1, "always"],
    ["volume", 1, "never"],
    ["volume", 3, "sometimes"],
    ["pythagorean-theorem", 1, "sometimes"],
    ["pythagorean-theorem", 3, "sometimes"],
    ["quadratic-formula", 1, "never"],
    ["quadratic-formula", 3, "sometimes"],
  ])("%s at level %i: %s", (exerciseId, level, expected) => {
    const s = share(exerciseId, level);
    if (expected === "never") expect(s).toBe(0);
    else if (expected === "always") expect(s).toBe(1);
    else {
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(1);
    }
  });

  it("asks for a calculator on a root only when it doesn't come out whole", () => {
    for (const p of sample("pythagorean-theorem", 3, 200)) {
      const whole = p.answer.kind === "number" && Number.isInteger(p.answer.value);
      expect(p.calculator, p.prompt).toBe(!whole);
    }
    // The quadratic formula gives rational roots exactly when the discriminant is a perfect square.
    const coefficient = (sign: string | undefined, digits: string | undefined) => (sign === "-" ? -1 : 1) * (digits === "" ? 1 : Number(digits ?? 0));
    for (const p of sample("quadratic-formula", 3, 200)) {
      if (p.answer.kind !== "set") continue;
      const m = /^(\d*)x\^2(?: ([+-]) (\d*)x)?(?: ([+-]) (\d+))? = 0$/.exec(p.tex!);
      expect(m, p.tex).not.toBeNull();
      const [a, b, c] = [coefficient(undefined, m![1]), m![3] === undefined ? 0 : coefficient(m![2], m![3]), coefficient(m![4], m![5])];
      expect(p.calculator, p.tex).toBe(!Number.isInteger(Math.sqrt(b * b - 4 * a * c)));
    }
  });

  it("keeps a fraction to a decimal by hand unless it means long division", () => {
    for (const level of LEVELS)
      for (const p of sample("fraction-basics", level, 200)) {
        const match = /\\frac\{(\d+)\}\{(\d+)\}/.exec(p.prompt);
        if (!match) {
          expect(p.calculator).toBe(false);
          continue;
        }
        const [n, d] = [Number(match[1]), Number(match[2])];
        const terminates = Number.isInteger((n / d) * 1e4);
        if (d <= 10 || terminates) expect(p.calculator, p.prompt).toBe(false);
      }
  });
});
