import { buildGraph, type CourseGraph } from "./core/graph";
import { createRng } from "./core/rng";
import type { Course, ExerciseRef, IssuedProblem, Level } from "./core/types";
import { foundations } from "./courses/foundations";

export * from "./core/access";
export * from "./core/answers";
export * from "./core/graph";
export * from "./core/md";
export * from "./core/problem-data";
export * from "./core/variety";
export * from "./core/rng";
export type * from "./core/types";
export * from "./articles/categories";
export * from "./articles/link";
export type * from "./articles/types";

export const courses: Course[] = [foundations];

const graphs = new Map<string, CourseGraph>(courses.map((c) => [c.id, buildGraph(c)]));

export const getCourse = (courseId: string): Course | undefined => graphs.get(courseId)?.course;

export const getGraph = (courseId: string): CourseGraph | undefined => graphs.get(courseId);

export const getExercise = (courseId: string, exerciseId: string): ExerciseRef | undefined =>
  graphs.get(courseId)?.byId.get(exerciseId);

/** Deterministically regenerates a problem; the server uses this to grade. */
export const generateProblem = (ref: ExerciseRef, seed: number, level: Level): IssuedProblem => {
  const problem = ref.exercise.generate(createRng(seed), level);
  return { ...problem, calculator: problem.calculator ?? ref.exercise.calculator };
};
