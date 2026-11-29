import { checkAnswer } from "./answers";
import type { Answer, Course, Problem } from "./types";

/** Where a format hint's examples start: "e.g. 12.57 or 4pi", "Type a fraction like 3/4". */
const EXAMPLES = /^(.*?(?:e\.g\.|like)\s+)(.+)$/;

/** The same example with one number nudged, so it keeps its shape but changes its value: 3/4 → 3/5, 5sqrt(3) → 6sqrt(3). */
const nudge = (example: string) => {
  // Under a root, nudge the number in front instead, which keeps the example tidy.
  const numbers = [...example.matchAll(/\d+/g)];
  const target = /sqrt|pi|ln|\^/.test(example) ? numbers[0] : numbers.at(-1);
  if (!target) return example;
  return `${example.slice(0, target.index)}${Number(target[0]) + 1}${example.slice(target.index! + target[0].length)}`;
};

/**
 * A format hint shows how to type an answer; it must never happen to *be* the
 * answer ("e.g. 3/5" on a question whose answer is 3/5). Any example that
 * would be marked correct is nudged until it wouldn't be.
 */
export const safeInputHint = (hint: string, answer: Answer): string => {
  const match = EXAMPLES.exec(hint);
  if (!match) return hint;
  const examples = match[2]!.split(/(\s+or\s+)/).map((part) => {
    if (/^\s+or\s+$/.test(part)) return part;
    let example = part;
    for (let i = 0; i < 6 && checkAnswer(answer, example).correct; i++) example = nudge(example);
    return example;
  });
  return `${match[1]}${examples.join("")}`;
};

const safeProblem = (p: Problem): Problem => (p.inputHint ? { ...p, inputHint: safeInputHint(p.inputHint, p.answer) } : p);

/** Applies the format-hint rule to every generator in a course, so no exercise has to remember it. */
export const withSafeHints = (course: Course): Course => ({
  ...course,
  units: course.units.map((unit) => ({
    ...unit,
    exercises: unit.exercises.map((exercise) => ({ ...exercise, generate: (rng, level) => safeProblem(exercise.generate(rng, level)) })),
  })),
});
