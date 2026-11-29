import { gcd } from "./math";
import type { Answer, AnswerForm } from "./types";

/**
 * Safe arithmetic evaluator for learner input. Supports + - * / ^, parentheses,
 * implicit multiplication (2sqrt(3), 3pi, 2(4)), sqrt/√, pi/π, e, ln and log (base 10),
 * mixed numbers (1 1/2) and a trailing %. Never uses eval.
 */
export const evaluate = (raw: string): number | null => {
  const src = normalize(raw);
  if (src === "") return null;
  const tokens = tokenize(src);
  if (!tokens) return null;
  let i = 0;
  const peek = () => tokens[i];
  const take = () => tokens[i++];

  const startsFactor = (t: Token | undefined) =>
    !!t && (t.type === "num" || t.type === "ident" || (t.type === "op" && (t.value === "(" || t.value === "√")));

  const parseExpr = (): number => {
    let v = parseTerm();
    for (;;) {
      const t = peek();
      if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
        take();
        const r = parseTerm();
        v = t.value === "+" ? v + r : v - r;
      } else return v;
    }
  };
  const parseTerm = (): number => {
    let v = parseUnary();
    for (;;) {
      const t = peek();
      if (t?.type === "op" && (t.value === "*" || t.value === "/")) {
        take();
        const r = parseUnary();
        v = t.value === "*" ? v * r : v / r;
      } else if (startsFactor(t)) {
        v *= parsePower();
      } else return v;
    }
  };
  const parseUnary = (): number => {
    const t = peek();
    if (t?.type === "op" && (t.value === "-" || t.value === "+")) {
      take();
      const v = parseUnary();
      return t.value === "-" ? -v : v;
    }
    return parsePower();
  };
  const parsePower = (): number => {
    const base = parseAtom();
    const t = peek();
    if (t?.type === "op" && t.value === "^") {
      take();
      return base ** parseUnary();
    }
    return base;
  };
  const parseAtom = (): number => {
    const t = take();
    if (!t) throw new Error("unexpected end");
    if (t.type === "num") return t.value;
    if (t.type === "ident") {
      if (t.value === "pi") return Math.PI;
      if (t.value === "e") return Math.E;
      if (t.value === "sqrt") return Math.sqrt(parsePower());
      if (t.value === "ln") return Math.log(parsePower());
      if (t.value === "log") return Math.log10(parsePower());
      throw new Error(`unknown ${t.value}`);
    }
    if (t.value === "√") return Math.sqrt(parsePower());
    if (t.value === "(") {
      const v = parseExpr();
      const close = take();
      if (close?.type !== "op" || close.value !== ")") throw new Error("missing )");
      return v;
    }
    throw new Error(`unexpected ${t.value}`);
  };

  try {
    const v = parseExpr();
    if (i !== tokens.length) return null;
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
};

type Token = { type: "num"; value: number } | { type: "op"; value: string } | { type: "ident"; value: string };

const normalize = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/,(?=\d{3}\b)/g, "") // 1,000 → 1000
    .replace(/^[a-z]\s*=\s*/, "") // x = 4 → 4
    .replace(/\s*(degrees|degree|deg|°)$/, "");

const tokenize = (src: string): Token[] | null => {
  const out: Token[] = [];
  let i = 0;
  // Mixed number "1 1/2" → (1+1/2), only when it is the whole input.
  const mixed = /^(-?)(\d+)\s+(\d+)\/(\d+)$/.exec(src);
  if (mixed) {
    const [, s, w, n, d] = mixed;
    const v = Number(w) + Number(n) / Number(d);
    return [{ type: "num", value: s === "-" ? -v : v }];
  }
  while (i < src.length) {
    const c = src[i]!;
    if (c === " ") {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(e[+-]?\d+)?|^\d+\.?/.exec(src.slice(i));
      if (!m) return null;
      out.push({ type: "num", value: Number(m[0]) });
      i += m[0].length;
      if (src[i] === "%") {
        const last = out[out.length - 1] as { type: "num"; value: number };
        last.value /= 100;
        i++;
      }
      continue;
    }
    if ("+-*/^()√".includes(c)) {
      out.push({ type: "op", value: c });
      i++;
      continue;
    }
    const id = /^(sqrt|pi|ln|log|e)/.exec(src.slice(i));
    if (id) {
      out.push({ type: "ident", value: id[0] });
      i += id[0].length;
      continue;
    }
    return null;
  }
  return out;
};

const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const splitList = (raw: string) =>
  raw
    .replace(/^\s*\(|\)\s*$/g, "")
    .split(/[,;]|\band\b|\bor\b/)
    .map((s) => s.trim())
    .filter(Boolean);

/** A fraction typed in lowest terms (or not a fraction at all). */
const inSimplestForm = (raw: string) => {
  const m = /^\s*-?\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(normalize(raw));
  if (!m) return true;
  return gcd(Number(m[1]), Number(m[2])) === 1;
};

/** Whether a correct value was also written the way the question asked for. */
const FORMS: Record<AnswerForm, { pattern: RegExp; feedback: string }> = {
  decimal: { pattern: /^[-+]?(\d+\.?\d*|\.\d+)$/, feedback: "Right value — now write it as a decimal." },
  fraction: { pattern: /^-?\d+(\s*\/\s*\d+)?$/, feedback: "Right value — now write it as a single fraction, like 7/4." },
  mixed: { pattern: /^-?\d+(\s+\d+\s*\/\s*\d+)?$/, feedback: "Right value — now write it as a mixed number, like 1 3/4." },
};

/** n/d for a value that is a simple fraction (denominator up to `maxDenominator`), else null. */
const asFraction = (x: number, maxDenominator = 1000): [number, number] | null => {
  for (let d = 1; d <= maxDenominator; d++) {
    const n = Math.round(x * d);
    if (Math.abs(n / d - x) < 1e-9) return [n, d];
  }
  return null;
};

/** A multiple of pi or of a small square root, written the way a learner types it: 2pi, pi/3, 5sqrt(3), sqrt(2)/2. */
const asExact = (x: number): string | null => {
  const units: [number, string][] = [[Math.PI, "pi"], ...[2, 3, 5, 6, 7, 10, 11].map((k) => [Math.sqrt(k), `sqrt(${k})`] as [number, string])];
  for (const [unit, name] of units) {
    const q = asFraction(x / unit, 12);
    if (!q || q[0] === 0) continue;
    const [n, d] = q;
    return `${n === 1 ? "" : n === -1 ? "-" : n}${name}${d === 1 ? "" : `/${d}`}`;
  }
  return null;
};

export type CheckResult = { correct: boolean; feedback?: string };

export const checkAnswer = (answer: Answer, raw: string): CheckResult => {
  switch (answer.kind) {
    case "choice":
      return { correct: Number(raw) === answer.correct };
    case "number": {
      const isPercentAnswer = answer.unit === "%";
      const cleaned = isPercentAnswer ? raw.replace(/%\s*$/, "") : raw;
      const v = evaluate(cleaned);
      if (v === null) return { correct: false, feedback: "We couldn't read that as a number." };
      const ok = close(v, answer.value, answer.tolerance ?? 1e-6);
      if (ok && answer.requireSimplest && !inSimplestForm(raw))
        return { correct: false, feedback: "Right value — now simplify it fully." };
      if (ok && answer.form && !FORMS[answer.form].pattern.test(normalize(cleaned))) return { correct: false, feedback: FORMS[answer.form].feedback };
      return { correct: ok };
    }
    case "set":
    case "tuple": {
      const parts = splitList(raw).map(evaluate);
      if (parts.some((p) => p === null)) return { correct: false, feedback: "Separate values with commas, e.g. 2, -3" };
      const vals = parts as number[];
      if (vals.length !== answer.values.length)
        return { correct: false, feedback: `Expected ${answer.values.length} value${answer.values.length === 1 ? "" : "s"}.` };
      const tol = answer.tolerance ?? 1e-6;
      if (answer.kind === "tuple") return { correct: vals.every((v, i) => close(v, answer.values[i]!, tol)) };
      const remaining = [...answer.values];
      for (const v of vals) {
        const idx = remaining.findIndex((r) => close(v, r, tol));
        if (idx < 0) return { correct: false };
        remaining.splice(idx, 1);
      }
      return { correct: true };
    }
  }
};

/**
 * Human-readable correct answer, used on reveal. Plain text a learner could
 * type back: a value that is a fraction but not a short decimal (1/3) is shown
 * as the fraction, and answers asked for in a form are shown in that form.
 */
export const formatAnswer = (answer: Answer, choices?: string[]) => {
  const fmt = (x: number, form?: AnswerForm | "simplest") => {
    const rounded = Math.round(x * 1e6) / 1e6;
    const q = asFraction(x);
    if (!q && form !== "decimal") return asExact(x) ?? `${rounded}`;
    if (!q || q[1] === 1 || form === "decimal") return `${rounded}`;
    const [n, d] = q;
    if (form === "mixed" && Math.abs(n) > d) return `${n < 0 ? "-" : ""}${Math.floor(Math.abs(n) / d)} ${Math.abs(n) % d}/${d}`;
    // Without a form, keep decimals that terminate quickly (0.75) and switch to a fraction for the rest (1/3).
    return form || Math.abs(x * 1e4 - Math.round(x * 1e4)) > 1e-9 ? `${n}/${d}` : `${rounded}`;
  };
  switch (answer.kind) {
    case "choice":
      return choices?.[answer.correct] ?? "";
    case "number":
      return `${fmt(answer.value, answer.form ?? (answer.requireSimplest ? "simplest" : undefined))}${answer.unit ? (answer.unit === "%" ? "%" : ` ${answer.unit}`) : ""}`;
    case "set":
      return answer.values.map((v) => fmt(v)).join(", ");
    case "tuple":
      return `(${answer.values.map((v) => fmt(v)).join(", ")})`;
  }
};
