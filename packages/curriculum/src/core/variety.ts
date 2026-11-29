import { createRng } from "./rng";
import type { Exercise, Level, Problem, Visual } from "./types";

/** A plotted function has no text form, so stand in a few of its values. */
const SAMPLE_XS = [-3, -1.5, -0.5, 0, 0.5, 1.5, 3];
const visualKey = (v: Visual | undefined) =>
  v ? JSON.stringify(v, (_, value) => (typeof value === "function" ? SAMPLE_XS.map((x) => Math.round(value(x) * 1e6) / 1e6) : value)) : "";

/**
 * What makes two problems "the same question" to a learner: the wording, the
 * displayed maths and the picture. The order of the choices is left out, so a
 * reshuffled multiple choice still counts as a repeat.
 */
export const questionKey = (p: Problem): string => JSON.stringify([p.prompt, p.tex ?? "", visualKey(p.visual), p.choices ? [...p.choices].sort() : null]);

export interface IssuedItem {
  seed: number;
  level: Level;
}

/**
 * A seed for the next problem in a session whose question hasn't been asked in
 * it yet. Seeds are drawn from `draw` until one gives a new question; if the
 * generator runs out of new questions at this level (after `attempts` tries)
 * the last seed drawn is used, so a session can never stall.
 */
export const freshSeed = (exercise: Exercise, level: Level, issued: readonly IssuedItem[], draw: () => number, attempts = 60): number => {
  const seen = new Set(issued.map((item) => questionKey(exercise.generate(createRng(item.seed), item.level))));
  let seed = draw();
  for (let i = 1; i < attempts && seen.has(questionKey(exercise.generate(createRng(seed), level))); i++) seed = draw();
  return seed;
};
