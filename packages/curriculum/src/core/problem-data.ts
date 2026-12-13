import type { IssuedProblem } from "./types";

/**
 * A problem as plain data.
 *
 * The API marks an answer against the problem its own copy of the curriculum builds from a
 * seed, and a client builds the problem it shows from the same seed with the copy it shipped
 * with. When the two copies differ (an installed app that has not updated, a page left open
 * across a deploy) they would be two different questions. So every problem the API issues
 * carries a check of it; a client whose own problem checks differently asks the API for the
 * problem as data and shows that one, question and worked solution alike.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** A problem with nothing in it that JSON can't carry: each plotted function is replaced by a `Curve`. */
export type ProblemData = { [key: string]: Json };

/**
 * A plotted function, which has no text form. A straight line is kept exactly, as its slope
 * and intercept. Anything else is evenly spaced values of it from `from` to `to`, `null`
 * where it has none (a hole, an asymptote, the end of a piece).
 */
type Curve = { line: [slope: number, intercept: number] } | { from: number; to: number; ys: (number | null)[] };

type Fn = (x: number) => number;
type Domain = [from: number, to: number];

/** The x-range a plot shows when it names none. */
const DEFAULT_VIEW: Domain = [-6, 6];
/** Steps across the sampled range: 0.03 apart on the default view, finer than any gap a generator leaves at a hole. */
const STEPS = 1200;

/** A graph opened full screen can be panned, so a curve is sampled a view's width past each edge. */
const around = ([from, to]: Domain): Domain => [from - (to - from), to + (to - from)];

/**
 * Integers pass through untouched (but for -0, which JSON writes as 0). Anything else keeps
 * 12 significant figures, so the last bits of a root or a sine, which JavaScript engines may
 * round differently, can't make two copies of the same problem check differently.
 */
const tidy = (n: number): number | null => (!Number.isFinite(n) ? null : Math.abs(n) < 1e-12 ? 0 : Number.isInteger(n) ? n : Number(n.toPrecision(12)));

const curve = (fn: Fn, [from, to]: Domain): Curve => {
  const xs = Array.from({ length: STEPS + 1 }, (_, i) => from + ((to - from) * i) / STEPS);
  const ys = xs.map(fn);
  const intercept = fn(0), slope = fn(1) - intercept;
  const straight = ys.every((y, i) => Math.abs(y - (slope * xs[i]! + intercept)) <= 1e-9 * Math.max(1, Math.abs(y)));
  return straight ? { line: [tidy(slope)!, tidy(intercept)!] } : { from, to, ys: ys.map(tidy) };
};

const toData = (value: unknown, domain: Domain): Json | undefined => {
  if (typeof value === "function") return { $fn: curve(value as Fn, domain) };
  if (typeof value === "number") return tidy(value);
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map((v) => toData(v, domain) ?? null);
  if (typeof value !== "object") return undefined;
  // A plot's functions are drawn across its own view box.
  const view = (value as { viewBox?: { x?: Domain } }).viewBox?.x;
  const within = view ? around(view) : domain;
  const out: { [key: string]: Json } = {};
  for (const [key, v] of Object.entries(value)) {
    const data = toData(v, within);
    if (data !== undefined) out[key] = data;
  }
  return out;
};

/** Rebuilds a function from its curve. Outside the sampled range, or for a form this copy doesn't know, there is nothing to draw. */
const fnFrom = (c: Json): Fn => {
  if (!c || typeof c !== "object" || Array.isArray(c)) return () => NaN;
  if (Array.isArray(c.line)) {
    const [slope, intercept] = c.line as number[];
    return (x) => slope! * x + intercept!;
  }
  const { from, to, ys } = c;
  if (typeof from !== "number" || typeof to !== "number" || !Array.isArray(ys) || ys.length < 2) return () => NaN;
  const last = ys.length - 1;
  return (x) => {
    const t = ((x - from) / (to - from)) * last;
    if (!(t >= 0 && t <= last)) return NaN;
    const i = Math.min(Math.floor(t), last - 1), a = ys[i], b = ys[i + 1];
    if (t === i) return typeof a === "number" ? a : NaN;
    return typeof a === "number" && typeof b === "number" ? a + (b - a) * (t - i) : NaN;
  };
};

const fromData = (value: Json): unknown => {
  if (Array.isArray(value)) return value.map(fromData);
  if (!value || typeof value !== "object") return value;
  if ("$fn" in value) return fnFrom(value.$fn!);
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, fromData(v)]));
};

/** The problem as data the API can send. */
export const problemData = (problem: IssuedProblem): ProblemData => toData(problem, around(DEFAULT_VIEW)) as ProblemData;

/** The problem a client shows from the API's data. */
export const problemFromData = (data: ProblemData): IssuedProblem => fromData(data) as IssuedProblem;

/** A 64-bit hash (cyrb53's two halves) as text. Integer maths only, so every engine agrees on it. */
const hash = (text: string): string => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return [h2, h1].map((h) => (h >>> 0).toString(36).padStart(7, "0")).join("");
};

/**
 * A short check of everything in a problem: the question, its choices and visuals, the
 * answer, the hints and the worked solution. Two copies of the curriculum that give the
 * same check for a seed are showing and marking the same problem.
 */
export const problemCheck = (problem: IssuedProblem): string => hash(JSON.stringify(problemData(problem)));
