"use client";

import { parseInline, parseMd, type MdNode } from "@fmc/curriculum";
import { Fragment, memo, type ReactNode } from "react";
import { ConceptLink } from "@/components/articles/concept-link";
import { cn } from "@/lib/utils";
import { Tex } from "./tex";

/**
 * Renderer for curriculum rich text: $inline$, $$display$$, **bold**,
 * *italic*, [[article-slug|concept links]] and blank-line paragraphs. The
 * curriculum package owns the parsing, so the web app, the phone and the
 * content tests all read a string the same way. Content is trusted (it ships
 * with the app) but is still rendered as React nodes, never raw HTML.
 */
const render = (nodes: MdNode[]): ReactNode[] =>
  nodes.map((node, i) => {
    switch (node.type) {
      case "tex":
        return <Tex key={i} tex={node.tex} display={node.display} />;
      case "link":
        return (
          <ConceptLink key={i} slug={node.slug}>
            {render(node.children)}
          </ConceptLink>
        );
      case "strong":
        return <strong key={i} className="font-semibold text-foreground">{render(node.children)}</strong>;
      case "em":
        return <em key={i}>{render(node.children)}</em>;
      case "text":
        return <Fragment key={i}>{node.text}</Fragment>;
    }
  });

export const Md = memo(function Md({ md, className, inline = false }: { md: string; className?: string; inline?: boolean }) {
  if (inline) return <span className={className}>{render(parseInline(md))}</span>;
  return (
    <div className={cn("space-y-3 leading-relaxed", className)}>
      {parseMd(md).map((p, i) => (
        <p key={i}>{render(p)}</p>
      ))}
    </div>
  );
});
