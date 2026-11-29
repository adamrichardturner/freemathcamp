import type { Md } from "./types";

/**
 * The one parser for curriculum rich text, shared by every renderer so the web
 * app, the phone and the content tests agree on what a string means:
 * `$inline tex$`, `$$display tex$$`, `**bold**`, `*italic*`,
 * `[[article-slug|concept links]]` and blank-line paragraphs.
 * Bold, italic and link text can hold maths and each other.
 */
export type MdNode =
  | { type: "text"; text: string }
  | { type: "tex"; tex: string; display: boolean }
  | { type: "strong"; children: MdNode[] }
  | { type: "em"; children: MdNode[] }
  | { type: "link"; slug: string; children: MdNode[] };

/** Maths is matched first, so a `*` inside `$…$` is never read as emphasis; emphasis may span maths. */
const INLINE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\[\[[a-z0-9-]+\|[^\]]+\]\]|\*\*(?:\$[^$\n]+?\$|[^*$])+\*\*|\*(?:\$[^$\n]+?\$|[^*$\n])+\*)/g;

export const parseInline = (text: Md): MdNode[] =>
  text
    .split(INLINE)
    .filter((part) => part !== "")
    .map((part): MdNode => {
      if (part.startsWith("$$") && part.length > 4) return { type: "tex", tex: part.slice(2, -2), display: true };
      if (part.startsWith("$") && part.endsWith("$") && part.length > 2) return { type: "tex", tex: part.slice(1, -1), display: false };
      if (part.startsWith("[[") && part.endsWith("]]")) {
        const bar = part.indexOf("|");
        return { type: "link", slug: part.slice(2, bar), children: parseInline(part.slice(bar + 1, -2)) };
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return { type: "strong", children: parseInline(part.slice(2, -2)) };
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return { type: "em", children: parseInline(part.slice(1, -1)) };
      return { type: "text", text: part };
    });

/** Paragraphs (split on blank lines), each a list of inline nodes. */
export const parseMd = (md: Md): MdNode[][] => md.split(/\n{2,}/).map(parseInline);

/** The words a reader sees, with maths left as its TeX source. For labels, search and tests. */
export const plainText = (nodes: MdNode[]): string =>
  nodes.map((n) => (n.type === "text" ? n.text : n.type === "tex" ? n.tex : plainText(n.children))).join("");
