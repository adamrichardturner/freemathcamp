import katex from "katex";
import { describe, expect, it } from "vitest";
import { checkAnswer, courses, formatAnswer, generateProblem, parseInline, parseMd, plainText, type Block, type Level, type MdNode } from "../src";
import { articles } from "../src/articles";

/** The plain-text runs of a parsed string: what reaches the page as literal characters. */
const textRuns = (nodes: MdNode[]): string[] => nodes.flatMap((n) => (n.type === "text" ? [n.text] : n.type === "tex" ? [] : textRuns(n.children)));
const texRuns = (nodes: MdNode[]): string[] => nodes.flatMap((n) => (n.type === "tex" ? [n.tex] : n.type === "text" ? [] : texRuns(n.children)));

/**
 * Markup that leaked out of the parser shows up as literal symbols: a `$` or
 * `*` that never paired up, or TeX written outside `$…$` (x^2, a_n, \frac).
 */
const LEAKED = /[$*\\^_{}]|\[\[|\]\]/;
/** Typed-out maths that should be typeset instead: e^(rt), C(5, 2), sqrt(3). */
const TYPED_MATHS = /\w\^\(|\bsqrt\(|[a-z]_[a-z0-9]/i;

const problems = (md: string) => {
  const found: string[] = [];
  for (const paragraph of parseMd(md)) {
    for (const run of textRuns(paragraph)) {
      if (LEAKED.test(run)) found.push(`markup shown as text: ${JSON.stringify(run)}`);
      if (TYPED_MATHS.test(run)) found.push(`maths typed as text: ${JSON.stringify(run)}`);
    }
    for (const tex of texRuns(paragraph)) {
      if (/(?<!\\)%/.test(tex)) found.push(`unescaped % hides the rest of ${JSON.stringify(tex)}`);
      try {
        katex.renderToString(tex, { throwOnError: true, strict: "ignore" });
      } catch (e) {
        found.push(`TeX doesn't compile: ${JSON.stringify(tex)} (${(e as Error).message})`);
      }
    }
  }
  return found;
};
const expectReadable = (where: string, md: string) => expect(problems(md), `${where}: ${JSON.stringify(md)}`).toEqual([]);
const expectTex = (where: string, tex: string) => expectReadable(where, `$$${tex}$$`);

const checkBlock = (where: string, b: Block) => {
  switch (b.kind) {
    case "text":
    case "callout":
      return expectReadable(where, b.md);
    case "heading":
      return expect(b.text, where).not.toMatch(LEAKED);
    case "math":
      expectTex(where, b.tex);
      return b.caption && expectReadable(where, b.caption);
    case "rule":
      expectTex(where, b.tex);
      return b.md && expectReadable(where, b.md);
    case "visual":
      return b.caption && expectReadable(where, b.caption);
    case "example":
      expectReadable(where, b.problem);
      for (const s of b.steps) {
        expectReadable(where, s.md);
        if (s.tex) expectTex(where, s.tex);
      }
  }
};

describe("rich text parser", () => {
  it("typesets maths inside italics and bold", () => {
    expect(parseInline("Which expression means: *2 times the sum of a number $x$ and 5*?")).toEqual([
      { type: "text", text: "Which expression means: " },
      { type: "em", children: [{ type: "text", text: "2 times the sum of a number " }, { type: "tex", tex: "x", display: false }, { type: "text", text: " and 5" }] },
      { type: "text", text: "?" },
    ]);
    expect(parseInline("**Domain: $x \\ge 2$**")).toEqual([{ type: "strong", children: [{ type: "text", text: "Domain: " }, { type: "tex", tex: "x \\ge 2", display: false }] }]);
  });

  it("never reads a star inside maths as emphasis", () => {
    expect(parseInline("*so $2 * 3$ is $6$*")).toEqual([
      { type: "em", children: [{ type: "text", text: "so " }, { type: "tex", tex: "2 * 3", display: false }, { type: "text", text: " is " }, { type: "tex", tex: "6", display: false }] },
    ]);
  });

  it("reads display maths, links and paragraphs", () => {
    expect(parseMd("One.\n\nTwo $$x^2$$ and [[slope|the *slope*]].")).toEqual([
      [{ type: "text", text: "One." }],
      [
        { type: "text", text: "Two " },
        { type: "tex", tex: "x^2", display: true },
        { type: "text", text: " and " },
        { type: "link", slug: "slope", children: [{ type: "text", text: "the " }, { type: "em", children: [{ type: "text", text: "slope" }] }] },
        { type: "text", text: "." },
      ],
    ]);
    expect(plainText(parseInline("**Bold** and $x$"))).toBe("Bold and x");
  });
});

describe("answer forms", () => {
  it("insists on the form a question asks for", () => {
    expect(checkAnswer({ kind: "number", value: 0.25, form: "decimal" }, "0.25").correct).toBe(true);
    expect(checkAnswer({ kind: "number", value: 0.25, form: "decimal" }, "1/4")).toEqual({ correct: false, feedback: "Right value — now write it as a decimal." });
    expect(checkAnswer({ kind: "number", value: 0.25, form: "decimal" }, "25%").correct).toBe(false);
    expect(checkAnswer({ kind: "number", value: 5.75, form: "fraction" }, "23/4").correct).toBe(true);
    expect(checkAnswer({ kind: "number", value: 5.75, form: "fraction" }, "5 3/4").correct).toBe(false);
    expect(checkAnswer({ kind: "number", value: 5.75, form: "mixed" }, "5 3/4").correct).toBe(true);
    expect(checkAnswer({ kind: "number", value: 5.75, form: "mixed" }, "23/4").correct).toBe(false);
    expect(checkAnswer({ kind: "number", value: 3, form: "mixed" }, "3").correct).toBe(true);
    expect(checkAnswer({ kind: "number", value: 5.75, form: "mixed" }, "6 1/4").correct).toBe(false);
  });

  it("reveals answers in a form the learner could type back", () => {
    expect(formatAnswer({ kind: "number", value: 1 / 3 })).toBe("1/3");
    expect(formatAnswer({ kind: "number", value: 0.75 })).toBe("0.75");
    expect(formatAnswer({ kind: "number", value: 0.75, requireSimplest: true })).toBe("3/4");
    expect(formatAnswer({ kind: "number", value: 10 / 3, form: "mixed" })).toBe("3 1/3");
    expect(formatAnswer({ kind: "number", value: 10 / 3, form: "fraction" })).toBe("10/3");
    expect(formatAnswer({ kind: "number", value: 0.8, form: "decimal" })).toBe("0.8");
    expect(formatAnswer({ kind: "number", value: 20, unit: "%" })).toBe("20%");
    expect(formatAnswer({ kind: "number", value: Math.PI * 9 })).toBe("9pi");
    expect(formatAnswer({ kind: "number", value: Math.PI / 3 })).toBe("pi/3");
    expect(formatAnswer({ kind: "number", value: 5 * Math.sqrt(3) })).toBe("5sqrt(3)");
    expect(formatAnswer({ kind: "number", value: Math.SQRT2 / 2 })).toBe("sqrt(2)/2");
    expect(formatAnswer({ kind: "number", value: Math.log(5) })).toBe("1.609438");
    expect(formatAnswer({ kind: "tuple", values: [0.5, -4] })).toBe("(0.5, -4)");
  });
});

describe("lessons and articles read properly", () => {
  for (const course of courses) {
    it(`${course.id}: course and unit descriptions`, () => {
      expectReadable(course.id, course.description);
      for (const unit of course.units) expectReadable(unit.id, unit.description);
    });
    for (const unit of course.units)
      for (const ex of unit.exercises)
        it(`${ex.id}: summary, key ideas and lesson`, () => {
          expectReadable(`${ex.id} summary`, ex.summary);
          for (const idea of ex.keyIdeas) expectReadable(`${ex.id} key idea`, idea);
          for (const block of ex.lesson) checkBlock(`${ex.id} lesson`, block);
        });
  }
  for (const article of articles)
    it(`article ${article.slug}`, () => {
      expectReadable(article.slug, article.definition);
      for (const block of article.body) checkBlock(article.slug, block);
    });
});

/** The examples in a format hint: "e.g. 12.57 or 4pi" → ["12.57", "4pi"]. */
const hintExamples = (hint: string) => (/(?:e\.g\.|like)\s+(.+)$/.exec(hint)?.[1] ?? "").split(/\s+or\s+/).filter(Boolean);

describe("questions read properly", () => {
  const SEEDS = Number(process.env.CONTENT_SEEDS ?? 120);
  for (const course of courses)
    for (const unit of course.units)
      for (const ex of unit.exercises)
        it(`${ex.id}: prompts, choices, hints and working`, () => {
          for (const level of [1, 2, 3] as Level[])
            for (let seed = 1; seed <= SEEDS; seed++) {
              const p = generateProblem({ exercise: ex, unit, course, order: 0 }, seed * 15485863 + level, level);
              const id = `${ex.id} L${level} seed ${seed * 15485863 + level}`;
              expectReadable(`${id} prompt`, p.prompt);
              if (p.tex) expectTex(`${id} tex`, p.tex);
              for (const c of p.choices ?? []) expectReadable(`${id} choice`, c);
              for (const h of p.hints) expectReadable(`${id} hint`, h);
              for (const s of p.solution) expectReadable(`${id} solution`, s.md);
              expect(p.hints.length, `${id} has no hint`).toBeGreaterThan(0);
              // A prompt ends like a sentence, and never has stray spacing or doubled punctuation.
              expect(p.prompt, id).toMatch(/[.?:)$]$/);
              expect(p.prompt, id).not.toMatch(/ {2}| [.,?]|\.\.|\?\./);
              // The answer box's example must show the format without being the answer.
              for (const example of hintExamples(p.inputHint ?? "")) expect(checkAnswer(p.answer, example).correct, `${id}: the hint "${p.inputHint}" gives the answer away`).toBe(false);
              // Whatever is revealed as the answer is itself accepted as correct.
              if (p.answer.kind !== "choice") expect(checkAnswer(p.answer, formatAnswer(p.answer)).correct, `${id}: revealed answer ${formatAnswer(p.answer)} is not accepted`).toBe(true);
            }
        });
});
