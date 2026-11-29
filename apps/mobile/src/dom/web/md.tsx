import { parseInline, parseMd, type MdNode } from "@fmc/curriculum";
import { Fragment, memo, type ReactNode } from "react";
import { Tex } from "@fmc/web/components/math/tex";

/**
 * The web app's rich-text renderer ($inline$, $$display$$, **bold**, *italic*,
 * blank-line paragraphs), minus concept links: on the phone a lesson stays a
 * lesson, so [[slug|text]] renders as its text. Metro swaps this in for the
 * web's own Md wherever reused web visuals import it. Both share the
 * curriculum package's parser, so they read a string the same way.
 */
const render = (nodes: MdNode[]): ReactNode[] =>
  nodes.map((node, i) => {
    switch (node.type) {
      case "tex":
        return <Tex key={i} tex={node.tex} display={node.display} />;
      case "link":
        return <Fragment key={i}>{render(node.children)}</Fragment>;
      case "strong":
        return <strong key={i} className="font-semibold text-foreground">{render(node.children)}</strong>;
      case "em":
        return <em key={i}>{render(node.children)}</em>;
      case "text":
        return <Fragment key={i}>{node.text}</Fragment>;
    }
  });

const join = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export const Md = memo(function Md({ md, className, inline = false }: { md: string; className?: string; inline?: boolean }) {
  if (inline) return <span className={className}>{render(parseInline(md))}</span>;
  return (
    <div className={join("space-y-3 leading-relaxed", className)}>
      {parseMd(md).map((p, i) => (
        <p key={i}>{render(p)}</p>
      ))}
    </div>
  );
});
