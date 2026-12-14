"use client";

import { ArrowRight, ArrowUpRight, Bell, BrainCircuit, CalendarClock, Check, ChevronRight, Flame, Gauge, Lightbulb, Network, RefreshCw, Route, ShieldCheck, Smartphone, Sparkles, Tablet, Trophy, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type PointerEvent, type RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { ButtonLink } from "@/components/app/button-link";
import { Wordmark } from "@/components/app/logo";
import { UnitIcon } from "@/components/app/unit-icon";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tex } from "@/components/math/tex";
import { useSession } from "@/hooks/queries";
import { course, graph } from "@/lib/course";
import { FAQS } from "@/lib/faq";
import { IOS_APP } from "@/lib/site";
import { cn } from "@/lib/utils";

/*
 * Motion on this page is CSS (the `rise`, `reveal`, `bob`… utilities in globals.css), not a
 * script-driven animation library: it moves only opacity and transform, so it stays smooth
 * on a phone while the page is still loading its scripts.
 */

/** CSS custom properties for a style prop. */
const vars = (v: Record<`--${string}`, string>) => v as CSSProperties;

/**
 * Makes a ref that marks its element with data-shown the first time enough of it (`visible`,
 * from 0 to 1) has scrolled into view, which starts its entrance. Every element given the
 * same ref shares one observer, and it writes the attribute straight to the element, so
 * nothing re-renders while the page scrolls.
 */
function entranceWatcher(visible: number, rootMargin?: string) {
  let observer: IntersectionObserver | undefined;
  return (el: HTMLElement | null) => {
    if (!el) return;
    observer ??= new IntersectionObserver(
      (entries, self) => {
        for (const entry of entries) {
          const inView = entry.isIntersecting && entry.intersectionRatio >= visible;
          // Anything already scrolled past is shown at once, so scrolling back up never replays an entrance.
          if (!inView && entry.boundingClientRect.top >= 0) continue;
          entry.target.setAttribute("data-shown", "");
          self.unobserve(entry.target);
        }
      },
      { threshold: visible, rootMargin },
    );
    const watching = observer;
    watching.observe(el);
    return () => watching.unobserve(el);
  };
}

/** For `reveal` entrances: as soon as the element's top edge is a little way into the viewport. */
const watchReveal = entranceWatcher(0, "0px 0px -48px 0px");
/** For the hero graph, which draws itself: once a good part of it is on screen to be watched. */
const watchGraph = entranceWatcher(0.4);

/** Fades and lifts its content into place when it scrolls into view. `delay` (ms) staggers side-by-side neighbours. */
function Reveal({ as = "div", delay = 0, className, style, ...props }: ComponentProps<"div"> & { as?: "div" | "li" | "h2"; delay?: number }) {
  const Tag = as as "div";
  return <Tag ref={watchReveal} className={cn("reveal", className)} style={delay ? { ...style, ...vars({ "--reveal-delay": `${delay}ms` }) } : style} {...props} />;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const usePrefersReducedMotion = () => useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => false);

/** Whether an element is in the viewport, shrunk or grown by `rootMargin`. */
function useOnScreen(ref: RefObject<Element | null>, rootMargin = "0px") {
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => entry && setOnScreen(entry.isIntersecting), { rootMargin });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return onScreen;
}

export function Landing() {
  const { user } = useSession();
  const cta = user ? { href: "/learn", label: "Continue learning" } : { href: "/register", label: "Start learning free" };
  return (
    <div className="overflow-x-clip">
      {/* Entrances are started by a script; without one, show everything as it ends up. */}
      <noscript>
        <style>{".reveal,[data-entrance]{opacity:1!important;transform:none!important;scale:1!important;clip-path:none!important}"}</style>
      </noscript>
      <Hero cta={cta} />
      <Features />
      <Curriculum />
      <Engine />
      <MobileApp />
      <Faq />
      <FinalCta cta={cta} />
    </div>
  );
}

function Hero({ cta }: { cta: { href: string; label: string } }) {
  return (
    <section className="relative">
      <div className="pointer-events-none absolute inset-0 bg-dots [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute -top-32 left-[10%] size-[32rem] rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute top-40 right-[5%] size-[24rem] rounded-full bg-chart-2/15 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 sm:gap-12 sm:px-6 sm:pt-14 sm:pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <span className="rise inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium sm:bg-card/80 sm:backdrop-blur">
            {/* The narrowest phones drop the last phrase so the pill stays on one line. */}
            <Sparkles className="size-3.5 text-primary" /> <Wordmark /> · adaptive <span className="max-[359px]:hidden">· beautifully visual</span>
          </span>
          <h1 className="rise mt-5 font-display text-[clamp(2.5rem,12.8vw,3rem)] leading-[1.02] tracking-tight text-balance [--rise-delay:60ms] sm:text-6xl lg:text-7xl">
            All the maths you need <em className="bg-gradient-to-r from-primary to-chart-4 bg-clip-text text-transparent">before</em> calculus.
          </h1>
          <p className="rise mt-5 max-w-xl text-lg text-pretty text-muted-foreground [--rise-delay:120ms]">
            {graph.refs.length} connected lessons, from place value to your first limits, with interactive visuals and an engine that adapts every problem to you, spots where you struggle, and brings ideas back right before you forget them.
          </p>
          {/* Side by side on every screen: on a phone the pair shares the row, the type scaling with the screen so neither label wraps. */}
          <div className="rise mt-7 flex gap-2.5 [--rise-delay:180ms] sm:mt-8 sm:gap-3">
            <ButtonLink href={cta.href} size="lg" className="h-13 flex-auto px-1.5 text-[clamp(0.8125rem,3.9vw,1rem)] shadow-lg shadow-primary/25 sm:h-12 sm:flex-none sm:px-6 sm:text-base">
              {cta.label} <ArrowRight className="transition-transform group-hover/button:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink href="/courses/foundations" variant="outline" size="lg" className="h-13 flex-auto px-1.5 text-[clamp(0.8125rem,3.9vw,1rem)] sm:h-12 sm:flex-none sm:px-6 sm:text-base">
              Explore the course
            </ButtonLink>
          </div>
          <AppStorePill />
          <ul className="rise mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground [--rise-delay:300ms] sm:mt-8 sm:gap-x-6">
            {[`${course.units.length} units`, `${graph.refs.length} lessons`, "Unlimited practice", "Step-by-step solutions", "Free, no ads"].map((x) => (
              <li key={x} className="flex items-center gap-1.5">
                <Check className="size-4 text-success" /> {x}
              </li>
            ))}
          </ul>
        </div>
        <HeroDemo />
      </div>
    </section>
  );
}

/** Hero pill announcing the iPhone & iPad app, straight to its App Store listing. */
function AppStorePill() {
  return (
    <a
      href={IOS_APP.appStoreUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Download FreeMathCamp for iPhone and iPad on the App Store"
      className="rise group relative mt-6 inline-flex max-w-full items-center gap-3 overflow-hidden rounded-full border bg-card p-1.5 pr-3.5 text-sm shadow-sm transition-[translate,scale,border-color,box-shadow] duration-200 [--rise-delay:240ms] hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.97] motion-reduce:hover:translate-y-0 sm:bg-card/80 sm:backdrop-blur"
    >
      {/* A soft sheen that sweeps across now and then, so the pill catches the eye without shouting. */}
      <span aria-hidden className="sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-primary/15 to-transparent" />
      <span className="relative inline-flex shrink-0 items-center gap-1.5 rounded-full bg-foreground py-2 pr-3 pl-2.5 text-xs font-semibold text-background">
        <AppleLogo className="size-3.5" />
        Out now
      </span>
      <span className="relative min-w-0 truncate font-medium">
        Get the app <span className="text-muted-foreground">
          · <span className="sm:hidden">iOS</span>
          <span className="hidden sm:inline">iPhone & iPad</span>
        </span>
      </span>
      <ArrowUpRight className="relative size-4 shrink-0 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
    </a>
  );
}

function AppleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 384 512" className={`fill-current ${className ?? ""}`} aria-hidden>
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

function HeroDemo() {
  return (
    // Beside the headline on a wide screen it arrives with the page; stacked below on a phone it waits to be scrolled to.
    <div ref={watchReveal} data-entrance className="relative [--rise-delay:150ms] [--rise-rotate:1deg] [--rise-y:1.75rem] max-lg:reveal lg:rise">
      <div className="rounded-3xl border bg-card p-4 shadow-2xl shadow-primary/10 sm:bg-card/90 sm:p-5 sm:backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex gap-1.5">
            {[1, 1, 1, 0, 0, 0].map((d, i) => (
              <span key={i} className={`h-1.5 w-7 rounded-full ${d ? "bg-success" : i === 3 ? "bg-primary/50" : "bg-muted"}`} />
            ))}
          </div>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">★★☆ Core</span>
        </div>
        <p className="font-medium">Solve. Enter all solutions.</p>
        <div className="my-3 rounded-xl bg-muted/50 py-3 text-center">
          <Tex tex="x^2 - x - 6 = 0" display className="text-2xl" />
        </div>
        {/* An answered problem: in the app the graph of the roots only appears once you've solved it. */}
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-success/12 px-3 py-2 text-sm">
          <span className="grid size-5 place-items-center rounded-full bg-success text-white">
            <Check className="size-3.5" />
          </span>
          <span className="font-semibold">Spot on!</span>
          <span className="text-muted-foreground">
            <Tex tex="x = -2 \text{ or } x = 3" />
          </span>
        </div>
        <HeroGraph />
      </div>
      <div className="bob absolute -top-4 -left-4 hidden items-center gap-2 rounded-2xl border bg-card px-3 py-2 text-sm font-semibold shadow-xl [--bob-duration:4s] sm:flex">
        <TrendingUp className="size-4 text-success" /> Mastery +14%
      </div>
      <div className="bob absolute -right-3 -bottom-5 hidden items-center gap-2 rounded-2xl border bg-card px-3 py-2 text-sm shadow-xl [--bob-duration:5s] [--bob-y:8px] sm:flex">
        <span className="grid size-7 place-items-center rounded-lg bg-warning/20 text-warning">
          <CalendarClock className="size-4" />
        </span>
        <span>
          <span className="block text-xs text-muted-foreground">Next review</span>
          <span className="font-semibold">in 3 days</span>
        </span>
      </div>
    </div>
  );
}

/** Where a point of the hero graph sits in its box: x runs from −5 to 6 and y from −8 to 6. */
const gx = (x: number) => `${((x + 5) / 11) * 100}%`;
const gy = (y: number) => `${((6 - y) / 14) * 100}%`;

/** The two solutions, each labelled on the side away from the curve. `delay` is when the curve reaches it as it draws. */
const ROOTS = [
  { x: -2, label: "x = −2", anchor: "end", dx: -11, delay: 700 },
  { x: 3, label: "x = 3", anchor: "start", dx: 11, delay: 1050 },
] as const;

/**
 * The graph of the hero's solved problem, y = x² − x − 6, drawn as plain SVG in the style of
 * the lesson graphs. It is part of the page's HTML, so it shows with the first paint (the
 * interactive graphs load a plotting library first), and the curve draws itself across,
 * dotting each solution as it passes, once the graph is in view.
 */
function HeroGraph() {
  return (
    <div ref={watchGraph} role="img" aria-label="The graph of y = x² − x − 6, a parabola crossing the x-axis at x = −2 and x = 3" className="group/graph relative h-64 overflow-hidden rounded-xl border bg-card/60 bg-dots sm:h-[19rem]">
      <div className="absolute inset-3 sm:inset-4">
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible text-[11px] tabular-nums">
          {[-4, -3, -2, -1, 1, 2, 3, 4, 5].map((x) => (
            // On a phone the lines sit two units apart, like the lesson graphs do when they are narrow.
            <line key={`x${x}`} x1={gx(x)} x2={gx(x)} y1="0" y2="100%" className={cn("stroke-foreground/10", x % 2 !== 0 && "max-sm:hidden")} />
          ))}
          {[-6, -4, -2, 2, 4].map((y) => (
            <line key={`y${y}`} x1="0" x2="100%" y1={gy(y)} y2={gy(y)} className="stroke-foreground/10" />
          ))}
          <line x1="0" x2="100%" y1={gy(0)} y2={gy(0)} className="stroke-foreground/40" />
          <line x1={gx(0)} x2={gx(0)} y1="0" y2="100%" className="stroke-foreground/40" />
          {/* No label under −2: the curve runs through that spot. */}
          {[-4, 2, 4].map((x) => (
            <text key={`tx${x}`} x={gx(x)} y={gy(0)} dy="1.35em" textAnchor="middle" className="fill-muted-foreground">
              {`${x}`.replace("-", "−")}
            </text>
          ))}
          {[4, 2, -2, -4].map((y) => (
            <text key={`ty${y}`} x={gx(0)} y={gy(y)} dx="0.55em" dy="0.35em" className="fill-muted-foreground">
              {`${y}`.replace("-", "−")}
            </text>
          ))}
        </svg>
        {/* The curve is stretched to the box (its stroke keeps its width) and wiped in from the left. */}
        <svg
          aria-hidden
          data-entrance
          viewBox="-5 -6 11 14"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full transition-[clip-path] delay-300 duration-[1200ms] ease-in-out [clip-path:inset(0_100%_0_0)] group-data-shown/graph:[clip-path:inset(0)] motion-reduce:transition-none motion-reduce:[clip-path:none]"
        >
          <path d="M -3.2 -7.44 Q 0.5 19.94 4.2 -7.44" fill="none" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-primary" />
        </svg>
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible text-[13px] font-semibold">
          {ROOTS.map((r) => (
            <g key={r.x}>
              <circle
                data-entrance
                cx={gx(r.x)}
                cy={gy(0)}
                r={6}
                style={{ transitionDelay: `${r.delay}ms` }}
                className="origin-center scale-0 fill-chart-2 opacity-0 transition-[scale,opacity] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] [transform-box:fill-box] group-data-shown/graph:scale-100 group-data-shown/graph:opacity-100 motion-reduce:scale-100 motion-reduce:opacity-100 motion-reduce:transition-none"
              />
              <text
                data-entrance
                x={gx(r.x)}
                y={gy(0)}
                dx={r.dx}
                dy={-11}
                textAnchor={r.anchor}
                style={{ transitionDelay: `${r.delay + 120}ms` }}
                className="fill-chart-2 stroke-card opacity-0 transition-opacity duration-500 [paint-order:stroke] [stroke-linejoin:round] [stroke-width:4px] group-data-shown/graph:opacity-100 motion-reduce:opacity-100 motion-reduce:transition-none"
              >
                {r.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: Gauge, title: "Difficulty that adapts", text: "Every problem is generated for you. Two clean solves and we step up; a struggle and we ease back — in real time.", color: "from-primary to-chart-5" },
  { icon: BrainCircuit, title: "Knows when you struggle", text: "Wrong answers are weighted, time is compared to a baseline, hints count. Tricky topics land in your Strengthen queue.", color: "from-chart-4 to-chart-3" },
  { icon: CalendarClock, title: "Reviews before you forget", text: "Spaced repetition schedules each topic so memory sticks, with intervals that stretch as you master it.", color: "from-chart-3 to-chart-2" },
  { icon: Network, title: "Every idea is connected", text: "Each lesson links to the ideas it builds on. New to a topic? See exactly what background helps before you dive in.", color: "from-chart-2 to-primary" },
  { icon: Route, title: "Your path, or your own", text: "Path mode unlocks lessons in order as you practise. Audit mode opens all of them so you can explore. Switch any time.", color: "from-primary to-chart-2" },
  { icon: Lightbulb, title: "Help the moment you're stuck", text: "Hints when you need a nudge, and a step-by-step worked solution for every problem, with the visual that explains it.", color: "from-chart-5 to-chart-4" },
];

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
      <Reveal className="mx-auto max-w-2xl text-center">
        <h2 className="font-display text-4xl text-balance sm:text-5xl">Built around how people actually learn</h2>
        <p className="mt-3 text-pretty text-muted-foreground">Not a video library. A personal tutor that watches how you work and plans what&apos;s next.</p>
      </Reveal>
      <div className="mt-10 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          // The entrance and the hover lift live on separate elements, so neither slows the other down.
          <Reveal key={f.title} delay={(i % 3) * 80}>
            {/* On a phone the icon sits beside the text, which keeps six cards to a comfortable scroll. */}
            <div className="flex h-full gap-4 rounded-2xl border bg-card p-5 transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5 sm:block sm:p-6">
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${f.color} text-white shadow-md`}>
                <f.icon className="size-5" />
              </span>
              <div>
                <h3 className="font-semibold sm:mt-4">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground sm:mt-2">{f.text}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Curriculum() {
  return (
    <section id="course" className="scroll-mt-20 border-y bg-muted/30">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <Reveal className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="text-xs font-semibold tracking-widest text-primary uppercase">The Foundations course</div>
            <h2 className="mt-2 font-display text-4xl text-balance sm:text-5xl">From counting to calculus-ready</h2>
          </div>
          <ButtonLink href="/courses/foundations" variant="outline" className="h-12 px-5 text-base sm:h-10 sm:px-4 sm:text-sm">
            See every lesson <ArrowRight className="transition-transform group-hover/button:translate-x-0.5" />
          </ButtonLink>
        </Reveal>
        <div className="mt-8 grid gap-2.5 sm:mt-10 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {course.units.map((u, i) => (
            <Reveal key={u.id} delay={(i % 4) * 50}>
              <Link
                href={`/courses/foundations#${u.id}`}
                className="group flex h-full items-center gap-3 rounded-xl border bg-card p-4 transition-[border-color,box-shadow,scale] duration-200 hover:border-primary/40 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98]"
              >
                <span className="grid size-10 shrink-0 place-items-center self-start rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <UnitIcon name={u.icon} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-muted-foreground">UNIT {i + 1}</div>
                  <div className="leading-tight font-semibold">{u.title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{u.exercises.length} lessons</div>
                </div>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground/50 transition-[translate,color] duration-200 group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Engine() {
  const steps = [
    { title: "You practise", text: "Problems are generated fresh at the level that suits you right now.", tex: "\\text{level} \\in \\{1, 2, 3\\}" },
    { title: "We measure", text: "Accuracy, attempts, hints and time combine into a struggle score; mastery updates with Bayesian knowledge tracing.", tex: "s = 1 - (1-e)(1-h)(1-t)" },
    { title: "Your plan updates", text: "Due reviews, weak spots and ready-to-learn lessons are interleaved into today's plan.", tex: "\\text{review} \\oplus \\text{repair} \\oplus \\text{new}" },
  ];
  return (
    <section id="engine" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
      <Reveal as="h2" className="text-center font-display text-4xl text-balance sm:text-5xl">
        The engine behind every session
      </Reveal>
      <div className="mt-10 grid gap-3 sm:mt-12 sm:gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <Reveal key={s.title} delay={i * 100} className="relative rounded-2xl border bg-card p-5 sm:p-6">
            <span className="font-display text-5xl text-primary/30">0{i + 1}</span>
            <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
            <div className="mt-4 rounded-lg bg-muted/60 px-3 py-2 text-center text-sm">
              <Tex tex={s.tex} />
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const APP_POINTS = [
  { icon: Route, title: "Your path, your pace", text: "Pick Path mode to unlock lessons in order, or Audit mode to open them all. The welcome tour asks first, and you can switch any time." },
  { icon: RefreshCw, title: "One account, everywhere", text: "Start a lesson on your laptop and finish it on the bus. Progress, reviews and streaks sync both ways." },
  { icon: ShieldCheck, title: "Sign in your way", text: "Sign in with Apple, Google or email, and the session stays safely in your keychain." },
  { icon: Bell, title: "Nudges, not nagging", text: "An optional reminder when a review is due or your streak needs a session. Turn it off any time." },
];

const DEVICES = [
  { icon: Smartphone, label: "iPhone" },
  { icon: Tablet, label: "iPad" },
  { icon: Smartphone, label: "iPhone Duo" },
];

function MobileApp() {
  return (
    <section id="app" className="relative scroll-mt-20 overflow-hidden border-y bg-muted/30" aria-labelledby="app-heading">
      <div className="pointer-events-none absolute inset-0 bg-dots opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_70%_50%,black,transparent)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:gap-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:py-28">
        <div>
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium">
              <Smartphone className="size-3.5 text-primary" /> iPhone & iPad · Out now on the App Store
            </span>
            <h2 id="app-heading" className="mt-4 font-display text-4xl text-balance sm:text-5xl">
              The whole course, <em className="bg-gradient-to-r from-primary to-chart-4 bg-clip-text text-transparent">in your pocket</em>.
            </h2>
            <p className="mt-4 max-w-lg text-pretty text-muted-foreground">
              The <Wordmark /> app is free on the App Store, with all {graph.refs.length} lessons, the same adaptive practice and step-by-step solutions, your daily plan and the weekly leagues, built to feel at home on iOS. Ten minutes in a queue is ten minutes of maths.
            </p>
          </Reveal>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2">
            {APP_POINTS.map((p, i) => (
              <Reveal as="li" key={p.title} delay={(i % 2) * 70} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <p.icon className="size-4" />
                </span>
                <span>
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block text-sm text-muted-foreground">{p.text}</span>
                </span>
              </Reveal>
            ))}
          </ul>
          <Reveal>
            <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>Designed for</span>
              {DEVICES.map((d) => (
                <span key={d.label} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 font-medium text-foreground">
                  <d.icon className="size-3.5 text-primary" /> {d.label}
                </span>
              ))}
            </div>
            {/* The pair shares a row where there is room and stacks, full width, where there is not. */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <AppStoreBadge />
              <ButtonLink href="/register" variant="outline" size="lg" className="h-13 flex-auto px-3 sm:h-12 sm:flex-none sm:px-5">
                Or start on the web <ArrowRight className="transition-transform group-hover/button:translate-x-0.5" />
              </ButtonLink>
            </div>
            <p className="mt-3 text-sm text-pretty text-muted-foreground">Free, with no ads or in-app purchases. Sign in with the same account and your progress comes with you.</p>
          </Reveal>
        </div>
        <PhoneShowcase />
      </div>
    </section>
  );
}

/** Maths glyphs drifting around the showcase, each at its own depth for a little parallax as the page scrolls. */
const GLYPHS = [
  { t: "π", x: "4%", y: "8%", size: "text-6xl", depth: 60, dur: 7, tone: "text-primary/35" },
  { t: "√x", x: "84%", y: "4%", size: "text-5xl", depth: -40, dur: 8, tone: "text-chart-4/40" },
  { t: "∑", x: "90%", y: "46%", size: "text-6xl", depth: 80, dur: 9, tone: "text-chart-2/35" },
  { t: "θ", x: "0%", y: "52%", size: "text-5xl", depth: -70, dur: 6.5, tone: "text-chart-3/40" },
  { t: "x²", x: "10%", y: "86%", size: "text-5xl", depth: 50, dur: 7.5, tone: "text-chart-5/40" },
  { t: "∞", x: "80%", y: "88%", size: "text-6xl", depth: -50, dur: 8.5, tone: "text-primary/30" },
  { t: "½", x: "48%", y: "-2%", size: "text-4xl", depth: 30, dur: 6, tone: "text-chart-4/35" },
] as const;

const SLIDE_MS = 3800;

/**
 * The app's screens in a phone that cycles through them on its own (pausing under a mouse
 * or keyboard focus, off screen, or when the reader prefers less motion), with the screens
 * either side peeking out behind it and maths glyphs floating around. Swiping the phone or
 * tapping a dot changes the screen.
 */
function PhoneShowcase() {
  const shots = IOS_APP.screenshots;
  const n = shots.length;
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(ref, "-15% 0px");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const playing = !reduce && !paused && onScreen;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % n), SLIDE_MS);
    return () => clearTimeout(t);
  }, [playing, index, n]);

  const at = (offset: number) => (index + offset + n) % n;
  const current = shots[index]!;

  // A sideways swipe on the phone moves to the next or previous screen; an up-and-down one still scrolls the page.
  const endSwipe = (e: PointerEvent) => {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (!from) return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.5) setIndex(at(dx < 0 ? 1 : -1));
  };

  return (
    <Reveal delay={100} className="mx-auto w-full max-w-xl">
      <div
        ref={ref}
        // Off screen, the floating pieces stop moving.
        data-idle={onScreen ? undefined : ""}
        // Only a mouse hovers: after a tap, a phone would otherwise count as hovering until the next tap elsewhere.
        onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
        onFocusCapture={(e) => setPaused(e.target.matches(":focus-visible"))}
        onBlurCapture={() => setPaused(false)}
      >
        <div className="relative flex h-[35rem] items-center justify-center sm:h-[40rem]">
          <div className="pointer-events-none absolute inset-x-6 inset-y-16 rounded-full bg-gradient-to-tr from-primary/30 via-chart-4/20 to-chart-2/25 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute inset-0 select-none">
            {GLYPHS.map((g) => (
              <Glyph key={g.t} glyph={g} />
            ))}
          </div>

          {/* The neighbouring screens, tilted back behind the phone. */}
          <SidePhone active={at(-1)} side="left" />
          <SidePhone active={at(1)} side="right" />

          <div className="bob relative z-10 w-[15rem] [--bob-y:-10px] sm:w-[17.5rem]">
            <div
              className="touch-pan-y rounded-[2.6rem] border border-black/10 bg-neutral-900 p-2 shadow-2xl shadow-primary/25 ring-1 ring-white/10 select-none dark:border-white/15"
              onPointerDown={(e) => (swipeFrom.current = { x: e.clientX, y: e.clientY })}
              onPointerUp={endSwipe}
              onPointerCancel={() => (swipeFrom.current = null)}
            >
              <div className="relative isolate aspect-[1320/2868] overflow-hidden rounded-[2.1rem] bg-muted">
                <ScreenStack active={index} sizes="(min-width: 640px) 280px, 240px" described />
                <span className="absolute top-2.5 left-1/2 z-10 h-[1.15rem] w-[4.6rem] -translate-x-1/2 rounded-full bg-black" />
              </div>
            </div>

            <div className="bob absolute top-20 -left-16 hidden items-center gap-2 rounded-2xl border bg-card/95 px-3 py-2 text-sm font-semibold shadow-xl backdrop-blur [--bob-duration:4.5s] sm:flex">
              <span className="grid size-7 place-items-center rounded-lg bg-warning/20 text-warning">
                <Flame className="size-4" />
              </span>
              26-day streak
            </div>
            <div className="bob absolute -right-20 bottom-28 hidden items-center gap-2 rounded-2xl border bg-card/95 px-3 py-2 text-sm shadow-xl backdrop-blur [--bob-duration:5.5s] [--bob-y:8px] sm:flex">
              <span className="grid size-7 place-items-center rounded-lg bg-chart-4/20 text-chart-4">
                <Trophy className="size-4" />
              </span>
              <span>
                <span className="block text-xs text-muted-foreground">This week</span>
                <span className="font-semibold">+1,150 XP</span>
              </span>
            </div>
          </div>
        </div>

        {/* Every caption shares one cell, so the dots below hold still whichever is showing. */}
        <div aria-hidden className="relative mt-2 grid text-center">
          {shots.map((s, i) => (
            // The caption being left is gone before the next one starts to arrive, so the two never overlap.
            <div key={s.src} className={cn("col-start-1 row-start-1 transition-[opacity,translate] ease-out motion-reduce:transition-none", i === index ? "delay-150 duration-300" : "translate-y-2 opacity-0 duration-150")}>
              <div className="font-display text-2xl">{s.label}</div>
              <div className="text-sm text-pretty text-muted-foreground">{s.caption}</div>
            </div>
          ))}
        </div>
        {/* Read out when the reader changes the screen, not each time it changes on its own. */}
        <p className="sr-only" aria-live={playing ? "off" : "polite"}>
          {current.label}: {current.caption}
        </p>
        <div role="tablist" aria-label="App screens" className="relative mt-1 flex justify-center">
          {shots.map((s, i) => (
            // The dot is small; the button around it is a full-height tap target.
            <button key={s.src} type="button" role="tab" aria-selected={i === index} aria-label={s.label} onClick={() => setIndex(i)} className="group/dot grid h-11 place-items-center px-2 focus-visible:outline-none">
              <span
                className={cn(
                  "relative block h-2 overflow-hidden rounded-full transition-[width,background-color] duration-300 group-focus-visible/dot:ring-3 group-focus-visible/dot:ring-ring/50",
                  i === index ? "w-10 bg-primary/25" : "w-2 bg-foreground/20 group-hover/dot:bg-foreground/40",
                )}
              >
                {i === index && <span key={`${index}-${playing}`} className={cn("absolute inset-0 bg-primary", playing && "progress-fill")} style={vars({ "--fill-duration": `${SLIDE_MS}ms` })} />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

/**
 * The app's screens stacked in one phone frame, cross-fading to the `active` one. A screen
 * joins the stack when it is next in line, so its picture is already there when its turn comes.
 */
function ScreenStack({ active, sizes, described }: { active: number; sizes: string; described?: boolean }) {
  const shots = IOS_APP.screenshots;
  const wanted = [active, (active + 1) % shots.length];
  const [loaded, setLoaded] = useState<readonly number[]>(wanted);
  const missing = wanted.filter((i) => !loaded.includes(i));
  if (missing.length) setLoaded([...loaded, ...missing]);
  return shots.map((shot, i) =>
    loaded.includes(i) ? (
      <div key={shot.src} className="showcase-screen" data-current={i === active ? "" : undefined} aria-hidden={i !== active}>
        <Image src={shot.src} alt={described ? shot.alt : ""} fill sizes={sizes} draggable={false} className="object-cover object-top" />
      </div>
    ) : null,
  );
}

function SidePhone({ active, side }: { active: number; side: "left" | "right" }) {
  const left = side === "left";
  return (
    <div className={`absolute top-1/2 hidden w-[11.5rem] -translate-y-1/2 sm:block ${left ? "left-0 -rotate-[8deg]" : "right-0 rotate-[8deg]"}`}>
      <div className="rounded-[2rem] border border-black/10 bg-neutral-900 p-1.5 opacity-80 shadow-xl dark:border-white/15">
        <div className="relative isolate aspect-[1320/2868] overflow-hidden rounded-[1.6rem] bg-muted">
          <ScreenStack active={active} sizes="190px" />
          <div className={`absolute inset-0 z-10 from-background/50 to-transparent ${left ? "bg-gradient-to-r" : "bg-gradient-to-l"}`} />
        </div>
      </div>
    </div>
  );
}

/** One glyph: it bobs on its own, and drifts against the scroll by its `depth`. */
function Glyph({ glyph }: { glyph: (typeof GLYPHS)[number] }) {
  return (
    <span className="drift absolute" style={{ left: glyph.x, top: glyph.y, ...vars({ "--drift": `${glyph.depth}px` }) }}>
      <span className={`bob block font-display italic ${glyph.size} ${glyph.tone}`} style={vars({ "--bob-y": "-12px", "--bob-rotate": "6deg", "--bob-duration": `${glyph.dur}s` })}>
        {glyph.t}
      </span>
    </span>
  );
}

/** Apple's badge, drawn inline so it follows the theme. */
function AppStoreBadge() {
  return (
    <a
      href={IOS_APP.appStoreUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Download FreeMathCamp on the App Store"
      className="inline-flex h-13 flex-auto items-center justify-center gap-2.5 rounded-xl bg-foreground px-4 text-background transition-[opacity,scale] hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98] sm:h-12 sm:flex-none"
    >
      <AppleLogo className="size-6" />
      <span className="text-left leading-none">
        <span className="block text-[10px] font-medium opacity-80">Download on the</span>
        <span className="block text-lg font-semibold tracking-tight">App Store</span>
      </span>
    </a>
  );
}

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16 sm:px-6 sm:pt-24 sm:pb-20" aria-labelledby="faq-heading">
      <Reveal as="h2" id="faq-heading" className="text-center font-display text-4xl text-balance sm:text-5xl">
        <Wordmark />, answered
      </Reveal>
      <Reveal delay={80}>
        <Accordion defaultValue={[FAQS[0].q]} className="mt-8 rounded-2xl border bg-card sm:mt-10">
          {FAQS.map((f) => (
            <AccordionItem key={f.q} value={f.q} className="px-5">
              <AccordionTrigger className="items-center gap-4 py-4 text-base font-semibold hover:no-underline focus-visible:ring-offset-0">{f.q}</AccordionTrigger>
              {/* keepMounted leaves every answer in the HTML, so crawlers and find-in-page still see it. */}
              <AccordionContent keepMounted className="pb-4 text-sm leading-relaxed text-muted-foreground">
                <p>{f.a}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </section>
  );
}

function FinalCta({ cta }: { cta: { href: string; label: string } }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 sm:pb-24">
      <Reveal className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary to-chart-4 px-6 py-12 text-center text-primary-foreground shadow-2xl shadow-primary/20 sm:px-12 sm:py-14">
        <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
        <h2 className="relative font-display text-4xl text-balance sm:text-5xl">Ready when you are.</h2>
        <p className="relative mx-auto mt-3 max-w-lg text-pretty opacity-90">Ten minutes a day. No ads, no paywall — just the clearest path to calculus we could build.</p>
        <ButtonLink href={cta.href} size="lg" variant="secondary" className="relative mt-8 h-13 w-full max-w-xs px-6 text-base sm:h-12 sm:w-auto">
          {cta.label} <ArrowRight className="transition-transform group-hover/button:translate-x-0.5" />
        </ButtonLink>
      </Reveal>
    </section>
  );
}
