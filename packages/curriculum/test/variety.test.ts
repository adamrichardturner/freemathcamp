import { describe, expect, it } from "vitest";
import { courses, createRng, freshSeed, generateProblem, questionKey, type ExerciseRef, type IssuedItem, type Level } from "../src";

const LEVELS: Level[] = [1, 2, 3];
/** The longest practice session the app runs (a challenge). */
const LONGEST_SESSION = 8;
/** Every generator must offer at least this many different questions at each level. */
const MIN_DISTINCT = 20;
/** No single question may come up more often than this, however the dice fall. */
const MAX_SHARE = 0.08;
const SAMPLE = 1500;

const refs: ExerciseRef[] = courses.flatMap((course) => course.units.flatMap((unit) => unit.exercises.map((exercise, order) => ({ exercise, unit, course, order }))));

describe("question keys", () => {
  const ref = refs.find((r) => r.exercise.id === "expressions")!;

  it("are the same for the same question and different for different ones", () => {
    expect(questionKey(generateProblem(ref, 5, 1))).toBe(questionKey(generateProblem(ref, 5, 1)));
    const keys = new Set(Array.from({ length: 50 }, (_, i) => questionKey(generateProblem(ref, i + 1, 1))));
    expect(keys.size).toBeGreaterThan(10);
  });

  it("ignore the order of the choices", () => {
    const p = generateProblem(ref, 5, 1);
    expect(questionKey({ ...p, choices: [...p.choices!].reverse() })).toBe(questionKey(p));
  });
});

describe("every generator has enough different questions", () => {
  for (const ref of refs)
    it(`${ref.exercise.id}: at least ${MIN_DISTINCT} questions per level, none dominating`, () => {
      for (const level of LEVELS) {
        const counts = new Map<string, number>();
        for (let seed = 1; seed <= SAMPLE; seed++) {
          const key = questionKey(generateProblem(ref, seed * 7919, level));
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const [commonest, times] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]!;
        expect(counts.size, `${ref.exercise.id} L${level} only has ${counts.size} different questions`).toBeGreaterThanOrEqual(MIN_DISTINCT);
        expect(times / SAMPLE, `${ref.exercise.id} L${level} asks ${commonest} ${times} times in ${SAMPLE}`).toBeLessThanOrEqual(MAX_SHARE);
      }
    });
});

describe("the same multiple-choice question always comes with the same options", () => {
  /** Exercises whose options are the question itself ("which number is the largest?"), so they are free to vary. */
  const OPTIONS_ARE_THE_QUESTION = new Set(["factors-multiples", "negative-numbers", "comparing-fractions"]);

  // Otherwise a repeat could hide behind a different set of wrong answers and slip past the session check.
  for (const ref of refs.filter((r) => !OPTIONS_ARE_THE_QUESTION.has(r.exercise.id)))
    it(ref.exercise.id, () => {
      for (const level of LEVELS) {
        const optionsFor = new Map<string, string>();
        for (let seed = 1; seed <= SAMPLE; seed++) {
          const p = generateProblem(ref, seed * 7919, level);
          if (p.answer.kind !== "choice") continue;
          const stem = JSON.stringify([p.prompt, p.tex ?? "", p.choices![p.answer.correct]]);
          const options = [...p.choices!].sort().join(" | ");
          expect(optionsFor.get(stem) ?? options, `${ref.exercise.id} L${level}: ${stem}`).toBe(options);
          optionsFor.set(stem, options);
        }
      }
    });
});

describe("a practice session never repeats a question", () => {
  /** Plays a session the way the API issues it: each next seed is drawn fresh against everything issued so far. */
  const play = (ref: ExerciseRef, levels: Level[], seed: number) => {
    const rng = createRng(seed);
    const draw = () => rng.int(1, 2 ** 31 - 2);
    const issued: IssuedItem[] = [];
    for (const level of levels) issued.push({ seed: freshSeed(ref.exercise, level, issued, draw), level });
    return issued.map((item) => questionKey(generateProblem(ref, item.seed, item.level)));
  };

  for (const ref of refs)
    it(`${ref.exercise.id}: ${LONGEST_SESSION} problems, all different`, () => {
      const staircases: Level[][] = [...LEVELS.map((level) => Array<Level>(LONGEST_SESSION).fill(level)), [1, 1, 2, 2, 3, 3, 2, 3], [3, 2, 1, 1, 2, 2, 3, 3]];
      for (const levels of staircases)
        for (let session = 1; session <= 25; session++) {
          const keys = play(ref, levels, session * 104729);
          expect(new Set(keys).size, `${ref.exercise.id} levels ${levels.join("")} session ${session} repeated a question`).toBe(keys.length);
        }
    });

  it("still returns a seed when a generator has nothing new left", () => {
    const [ref] = refs;
    const stuck = { ...ref!.exercise, generate: () => generateProblem(ref!, 1, 1) };
    expect(freshSeed(stuck, 1, [{ seed: 3, level: 1 }], () => 42)).toBe(42);
  });
});
