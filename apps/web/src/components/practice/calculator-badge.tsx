"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** The calculator's keys, in the order they light up: across each row, top to bottom. */
const KEYS: [number, number][] = [[8, 10], [12, 10], [16, 10], [8, 14], [12, 14], [8, 18], [12, 18]];

const COPY = {
  allowed: { label: "Calculator allowed", hint: "The numbers in this one aren't meant for your head: use a calculator." },
  none: { label: "No calculator", hint: "This one works out in your head or on paper: no calculator needed." },
} as const;

/**
 * Says, on every question, whether a calculator is fair game. It plays once as the question
 * arrives: the keys light up and a tick lands when one is allowed, and the calculator is
 * struck through with a shake of the head when it isn't.
 *
 * The phone app shows this same badge inside its problem web view. `delay` is how long the
 * question takes to arrive, and `play` holds the animation back until the question is on screen.
 */
export function CalculatorBadge({ allowed, delay = 0.2, play = true, className }: { allowed: boolean; delay?: number; play?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const { label, hint } = COPY[allowed ? "allowed" : "none"];
  const at = (seconds: number) => (reduce ? 0 : delay + seconds);
  /** Each part moves from `from` to `to` once the badge plays; with reduced motion only the badge itself fades in. */
  const part = <T extends object>(from: T, to: T) => ({ hidden: reduce ? to : from, shown: to });

  return (
    <motion.div
      title={hint}
      initial="hidden"
      animate={play ? "shown" : "hidden"}
      variants={{ hidden: reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.92 }, shown: { opacity: 1, y: 0, scale: 1 } }}
      transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 420, damping: 26, delay }}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-full border p-0.5 pr-3 text-xs font-semibold text-foreground select-none",
        allowed ? "border-success/30 bg-success/10" : "border-border bg-muted/70",
        className,
      )}
    >
      <motion.span
        aria-hidden
        variants={part({ rotate: 0 }, { rotate: allowed ? 0 : [0, -12, 10, -6, 0] })}
        transition={{ duration: 0.45, delay: at(0.3), ease: "easeInOut" }}
        className={cn("relative grid size-7 shrink-0 place-items-center rounded-full", allowed ? "bg-success/15 text-success" : "bg-danger/10 text-muted-foreground")}
      >
        {/* A soft ring pulses out from the icon once, as the tick lands. */}
        {allowed && !reduce && (
          <motion.span
            className="absolute inset-0 rounded-full border border-success"
            variants={{ hidden: { opacity: 0, scale: 1 }, shown: { opacity: [0, 0.6, 0], scale: [1, 1.25, 1.7] } }}
            transition={{ duration: 0.7, delay: at(0.55), ease: "easeOut" }}
          />
        )}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 overflow-visible">
          <g opacity={allowed ? 1 : 0.7}>
            <rect x="4" y="2" width="16" height="20" rx="2" />
            <motion.path d="M8 6h8" variants={part({ pathLength: 0 }, { pathLength: 1 })} transition={{ duration: 0.3, delay: at(0.1) }} />
            {KEYS.map(([x, y], i) => (
              <motion.path key={i} d={`M${x} ${y}h.01`} variants={part({ opacity: allowed ? 0.2 : 1 }, { opacity: 1 })} transition={{ duration: 0.18, delay: at(0.15 + i * 0.045) }} />
            ))}
            <path d="M16 14v4" />
          </g>
          {!allowed && (
            <motion.path
              d="M3 3l18 18"
              className="stroke-danger"
              strokeWidth="2.5"
              variants={part({ pathLength: 0, opacity: 0 }, { pathLength: 1, opacity: 1 })}
              transition={{ pathLength: { duration: 0.3, delay: at(0.25), ease: "easeOut" }, opacity: { duration: 0.01, delay: at(0.25) } }}
            />
          )}
        </svg>
        {allowed && (
          <motion.span
            className="absolute -right-1 -bottom-0.5 grid size-3 place-items-center rounded-full bg-success text-white ring-2 ring-card"
            variants={part({ scale: 0 }, { scale: 1 })}
            transition={{ type: "spring", stiffness: 600, damping: 18, delay: at(0.5) }}
          >
            <Check className="size-2" strokeWidth={4} />
          </motion.span>
        )}
      </motion.span>
      <motion.span variants={part({ opacity: 0, x: -4 }, { opacity: 1, x: 0 })} transition={{ duration: 0.25, delay: at(0.1) }}>
        {label}
      </motion.span>
    </motion.div>
  );
}
