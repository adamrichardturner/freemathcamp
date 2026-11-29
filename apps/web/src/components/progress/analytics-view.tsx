"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Brain,
  CalendarDays,
  CalendarCheck,
  Clock,
  Dumbbell,
  Eye,
  Flame,
  GraduationCap,
  History,
  Hourglass,
  Lightbulb,
  Minus,
  Repeat,
  Sparkles,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, XAxis, YAxis, Area } from "recharts";
import { ButtonLink } from "@/components/app/button-link";
import { MasteryRing, statusMeta } from "@/components/app/status";
import { UnitIcon } from "@/components/app/unit-icon";
import { TimeChart, UNIT_WINDOW, UnitToggle, useTimeUnit } from "@/components/app/time-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { VerifyEmailCard } from "@/components/app/verify-email-card";
import { LessonLink } from "@/components/course/lesson-link";
import { useAnalytics, useSession } from "@/hooks/queries";
import type { Analytics, ExerciseStatus, Insight, StatusCounts, StruggleCause } from "@/lib/api";
import { course } from "@/lib/course";
import { duration, minutes, pct, relative } from "@/lib/format";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const utcDay = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Statuses in the order the course bar stacks them, with each one's fill. */
const STATUS_ORDER: { status: ExerciseStatus; bar: string }[] = [
  { status: "mastered", bar: "bg-success" },
  { status: "review", bar: "bg-warning" },
  { status: "learning", bar: "bg-info" },
  { status: "struggling", bar: "bg-danger" },
  { status: "new", bar: "bg-muted-foreground/20" },
];

export function AnalyticsView() {
  const { user, ready, verified } = useSession();
  const { data, isError, refetch } = useAnalytics(verified);
  if (ready && user && !verified) return <VerifyEmailCard user={user} />;
  return (
    <Reveal ready={!!data} error={isError} onRetry={() => void refetch()} skeleton={<AnalyticsSkeleton />}>
      {data && <AnalyticsBody data={data} />}
    </Reveal>
  );
}

/** The page header, KPI row and chart cards, pulsing, while the analytics load. */
function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <Skeleton className="h-56 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <Skeleton className="h-80 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

function AnalyticsBody({ data }: { data: Analytics }) {
  const t = data.totals;

  if (t.problems === 0)
    return (
      <div className="space-y-6">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Activity className="size-7" />
          </span>
          <h1 className="font-display text-4xl">Your progress lives here</h1>
          <p className="text-muted-foreground">Solve your first problems and this page fills with insights: accuracy trends, struggle areas, mastery by unit and your daily streak.</p>
          <ButtonLink href="/learn">Go to today&apos;s plan</ButtonLink>
        </div>
        {data.time.totals.visits > 0 && <TimeOnSite time={data.time} />}
      </div>
    );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-4xl sm:text-5xl">Your progress</h1>
        <p className="mt-1 text-muted-foreground">Where you are, how this week went, and what to work on next.</p>
      </header>

      <Overview data={data} />
      <ThisWeek week={data.week} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Insights insights={data.insights} />
        <Reviews reviews={data.reviews} next={data.queues.review[0]?.exerciseId} />
      </div>

      <FocusAreas areas={data.struggles} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
            <CardDescription>Problems per day, last 18 weeks</CardDescription>
          </CardHeader>
          <CardContent>
            <Heatmap daily={data.daily} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flame className="size-4 text-chart-4" /> Consistency
            </CardTitle>
            <CardDescription>{t.streak.activeToday ? "Today is counted towards your streak" : t.streak.current > 0 ? "Practise today to keep your streak" : "Solve a problem to start a streak"}</CardDescription>
          </CardHeader>
          <CardContent>
            <Facts
              facts={[
                ["Current streak", plural(t.streak.current, "day")],
                ["Longest streak", plural(t.streak.longest, "day")],
                ["Days practised", data.records.activeDays.toLocaleString()],
                ["Busiest day", data.records.bestDay ? `${data.records.bestDay.problems} on ${utcDay(data.records.bestDay.day, { day: "numeric", month: "short" })}` : "None yet"],
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Practice & accuracy</CardTitle>
            <CardDescription>Problems solved and first-try accuracy, last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart daily={data.daily} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>By difficulty</CardTitle>
            <CardDescription>First-try accuracy at each level</CardDescription>
          </CardHeader>
          <CardContent>
            <LevelBars levels={data.levels} />
          </CardContent>
        </Card>
      </div>

      <UnitMastery units={data.units} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <LessonList title="Strongest topics" icon={Brain} items={data.strongest} metric={(v) => pct(v.effectiveMastery)} empty="Keep practising to build strengths." />
        <Card>
          <CardHeader>
            <CardTitle>All time</CardTitle>
            <CardDescription>Everything since your first problem</CardDescription>
          </CardHeader>
          <CardContent>
            <Facts
              facts={[
                ["Problems solved", t.problems.toLocaleString()],
                ["First-try accuracy", pct(t.accuracy)],
                ["Time solving", duration(t.timeMs)],
                ["Sessions", t.sessions.toLocaleString()],
                ["Hints used", t.hintsUsed.toLocaleString()],
                ["Solutions revealed", t.reveals.toLocaleString()],
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <TimeOnSite time={data.time} />

      <Card>
        <CardHeader>
          <CardTitle>Recent sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {data.recentSessions.map((s) => {
              const delta = (s.masteryAfter ?? s.masteryBefore) - s.masteryBefore;
              return (
                <li key={s.id}>
                  <LessonLink id={s.exerciseId} className="flex items-center gap-3 border-0 py-2.5 text-sm" openClassName="hover:text-primary" lockedClassName="bg-transparent">
                    <span className="w-20 shrink-0 rounded-full bg-muted px-2 py-0.5 text-center text-xs font-medium capitalize">{s.mode}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span>
                    <span className={cn("text-xs font-semibold tabular-nums", delta >= 0 ? "text-success" : "text-danger")}>
                      {delta >= 0 ? "+" : ""}
                      {Math.round(delta * 100)}%
                    </span>
                    <span className="hidden w-24 text-right text-xs text-muted-foreground sm:block">{s.completedAt ? relative(s.completedAt) : ""}</span>
                  </LessonLink>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

/** The course as one stacked bar: how many lessons sit in each status. */
function StatusBar({ counts, className }: { counts: StatusCounts; className?: string }) {
  const total = Math.max(1, STATUS_ORDER.reduce((a, s) => a + counts[s.status], 0));
  const label = STATUS_ORDER.filter((s) => counts[s.status] > 0)
    .map((s) => `${counts[s.status]} ${statusMeta[s.status].label.toLowerCase()}`)
    .join(", ");
  return (
    <div role="img" aria-label={label} className={cn("flex h-2.5 gap-0.5 overflow-hidden rounded-full", className)}>
      {STATUS_ORDER.filter((s) => counts[s.status] > 0).map((s) => (
        <motion.div key={s.status} className={cn("h-full first:rounded-l-full last:rounded-r-full", s.bar)} initial={{ flexGrow: 0 }} animate={{ flexGrow: counts[s.status] / total }} transition={{ duration: 0.8 }} style={{ flexBasis: 0 }} />
      ))}
    </div>
  );
}

/** Where the learner stands in the course, in a sentence or two, above the lesson-by-lesson breakdown. */
function Overview({ data }: { data: Analytics }) {
  const { summary, totals: t } = data;
  const { statuses, currentUnit, pace } = summary;
  const inProgress = statuses.learning + statuses.review + statuses.struggling;
  return (
    <section className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.10] via-card to-chart-2/[0.07] p-5 sm:p-7">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="shrink-0 self-center">
          <MasteryRing value={summary.completion} size={136} stroke={12}>
            <span className="flex flex-col items-center leading-none">
              <span className="text-3xl">{pct(summary.completion)}</span>
              <span className="mt-1 text-[11px] font-medium text-muted-foreground">mastery</span>
            </span>
          </MasteryRing>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold tracking-wider text-primary uppercase">Where you are</div>
          <h2 className="mt-1 font-display text-3xl leading-tight sm:text-4xl">
            {statuses.mastered > 0 ? `${statuses.mastered} of ${t.exercisesTotal} lessons mastered` : `${plural(t.exercisesStarted, "lesson")} under way`}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            {inProgress > 0 && `${inProgress} more in progress and ${statuses.new} still to start in ${course.title}. `}
            {currentUnit && (
              <>
                You&apos;re working through <span className="font-medium text-foreground">{currentUnit.title}</span>, with {currentUnit.mastered} of its {currentUnit.total} lessons mastered.{" "}
              </>
            )}
            {pace.weeksLeft !== null && `At your recent pace of about ${plural(Math.max(1, Math.round(pace.lessonsPerWeek)), "new lesson")} a week, you would reach the last lesson in around ${plural(pace.weeksLeft, "week")}.`}
          </p>
          <StatusBar counts={statuses} className="mt-5" />
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            {STATUS_ORDER.map((s) => (
              <li key={s.status} className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", s.bar)} />
                <span className="font-semibold text-foreground tabular-nums">{statuses[s.status]}</span> {statusMeta[s.status].label}
              </li>
            ))}
          </ul>
        </div>
        <ButtonLink href="/learn" className="shrink-0 gap-1.5 self-start sm:self-center">
          Continue learning <ArrowRight className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}

/** The last seven days, each figure beside its change from the seven before. */
function ThisWeek({ week }: { week: Analytics["week"] }) {
  const { current: c, previous: p } = week;
  const compare = p.problems > 0;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-semibold">Last 7 days</h2>
        <span className="text-xs text-muted-foreground">{compare ? "Compared with the 7 days before" : "Nothing earlier to compare with yet"}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi icon={Target} label="Problems solved" value={c.problems.toLocaleString()} delta={compare ? c.problems - p.problems : null} />
        <Kpi icon={TrendingUp} label="First-try accuracy" value={c.problems ? pct(c.accuracy) : "–"} delta={compare && c.problems ? Math.round((c.accuracy - p.accuracy) * 100) : null} unit=" pts" />
        <Kpi icon={Clock} label="Time solving" value={minutes(c.minutes)} delta={compare ? Math.round(c.minutes - p.minutes) : null} unit=" min" />
        <Kpi icon={CalendarCheck} label="Days practised" value={`${c.activeDays}/7`} delta={compare ? c.activeDays - p.activeDays : null} />
      </div>
    </section>
  );
}

const INSIGHT_ICON: Record<Insight["kind"], typeof Eye> = { comeback: History, accuracy: TrendingUp, streak: Flame, reviews: Repeat, almost: GraduationCap, unit: Lightbulb, volume: Zap, weekday: CalendarDays };
const INSIGHT_TONE: Record<Insight["tone"], string> = { positive: "bg-success/12 text-success", attention: "bg-warning/15 text-warning", neutral: "bg-primary/10 text-primary" };

/** What the numbers add up to, in words. */
function Insights({ insights }: { insights: Insight[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" /> What stands out
        </CardTitle>
        <CardDescription>Patterns in how you&apos;ve been practising</CardDescription>
      </CardHeader>
      <CardContent>
        {insights.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing unusual yet. A few more days of practice gives us trends to point out.</p>
        ) : (
          <ul className="space-y-4">
            {insights.map((i) => {
              const Icon = i.kind === "accuracy" && i.tone === "attention" ? TrendingDown : INSIGHT_ICON[i.kind];
              return (
                <li key={i.kind} className="flex gap-3">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", INSIGHT_TONE[i.tone])}>
                    <Icon className="size-4.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium">{i.title}</div>
                    <p className="text-sm text-muted-foreground">{i.text}</p>
                    {i.exerciseId && (
                      <LessonLink id={i.exerciseId} className="mt-1 inline-flex items-center gap-1 border-0 text-xs font-medium text-primary" openClassName="hover:underline" lockedClassName="bg-transparent">
                        Practise it <ArrowRight className="size-3" />
                      </LessonLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Reviews due now and over the coming week, so the learner can see the load ahead. */
function Reviews({ reviews, next }: { reviews: Analytics["reviews"]; next?: string }) {
  const max = Math.max(3, ...reviews.week.map((d) => d.count));
  const ahead = reviews.week.reduce((a, d) => a + d.count, 0) - reviews.due;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Repeat className="size-4 text-warning" /> Reviews
        </CardTitle>
        <CardDescription>Spaced so each lesson comes back just before you&apos;d forget it</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-3xl font-semibold tabular-nums">{reviews.due}</div>
            <div className="text-xs text-muted-foreground">
              due now{ahead > 0 ? ` · ${ahead} more this week` : reviews.due === 0 && reviews.nextAt ? ` · next ${relative(reviews.nextAt)}` : ""}
            </div>
          </div>
          {reviews.due > 0 && next && (
            <LessonLink id={next} query="mode=review" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-warning/20 px-3 text-xs font-semibold text-foreground" openClassName="hover:bg-warning/30" lockedClassName="bg-muted">
              Start reviewing <ArrowRight className="size-3.5" />
            </LessonLink>
          )}
        </div>
        <div className="flex h-28 items-end gap-2" role="img" aria-label={reviews.week.map((d) => `${utcDay(d.day, { weekday: "long" })}: ${d.count}`).join(", ")}>
          {reviews.week.map((d, i) => (
            <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-muted-foreground tabular-nums">{d.count || ""}</span>
              <motion.div
                className={cn("w-full rounded-md", d.count === 0 ? "bg-muted" : i === 0 ? "bg-warning" : "bg-warning/45")}
                initial={{ height: 4 }}
                animate={{ height: `${Math.max(6, (d.count / max) * 68)}%` }}
                transition={{ duration: 0.6, delay: i * 0.04 }}
              />
              <span className={cn("text-[11px]", i === 0 ? "font-semibold text-foreground" : "text-muted-foreground")}>{i === 0 ? "Today" : utcDay(d.day, { weekday: "short" })}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const CAUSE_ICON: Record<StruggleCause, typeof Eye> = { errors: X, reveals: Eye, hints: Lightbulb, slow: Timer };

/** The lessons giving the most trouble, each with what the trouble is and a way back in. */
function FocusAreas({ areas }: { areas: Analytics["struggles"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Dumbbell className="size-4 text-danger" /> Focus areas
        </CardTitle>
        <CardDescription>Lessons that take you the most attempts, hints or time, and why</CardDescription>
      </CardHeader>
      <CardContent>
        {areas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No trouble spots. Nothing you&apos;ve practised is giving you more difficulty than it should.</p>
        ) : (
          <ul className="divide-y">
            {areas.map((a) => (
              <li key={a.exerciseId} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <MasteryRing value={a.mastery} size={44} stroke={4} color={statusMeta[a.status].ring} />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {a.unitTitle} · {pct(a.accuracy)} right first try over {plural(a.itemsSeen, "problem")}
                    </div>
                    {a.causes.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {a.causes.map((c) => {
                          const Icon = CAUSE_ICON[c.kind];
                          return (
                            <li key={c.kind} className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-medium text-danger">
                              <Icon className="size-3" /> {c.label}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {a.brushUp.length > 0 && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Brush up first:{" "}
                        {a.brushUp.map((b, i) => (
                          <span key={b.exerciseId}>
                            {i > 0 && ", "}
                            <LessonLink id={b.exerciseId} className="border-0 font-medium text-foreground" openClassName="hover:text-primary hover:underline" lockedClassName="bg-transparent">
                              {b.title}
                            </LessonLink>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </div>
                <LessonLink
                  id={a.exerciseId}
                  query="mode=challenge"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border bg-card px-3.5 text-sm font-medium sm:self-center"
                  openClassName="hover:border-primary/40 hover:text-primary"
                >
                  Strengthen <ArrowRight className="size-3.5" />
                </LessonLink>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Every unit with its lessons split by status, so strong and thin parts of the course show at a glance. */
function UnitMastery({ units }: { units: Analytics["units"] }) {
  return (
    <Card>
      <CardHeader className="grid-cols-[1fr_auto]">
        <div>
          <CardTitle>Mastery by unit</CardTitle>
          <CardDescription>Each bar is a unit&apos;s lessons, coloured by where they stand</CardDescription>
        </div>
        <Link href={`/courses/${course.id}`} className="text-xs font-medium text-primary hover:underline">
          Open course map
        </Link>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {units.map((u) => (
            <li key={u.unitId} className="flex items-center gap-3">
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", u.started ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                <UnitIcon name={u.icon} className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{u.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {u.started === 0 ? "Not started" : `${u.mastered}/${u.total} mastered`}
                  </span>
                </div>
                <StatusBar counts={u.statuses} className="mt-1.5 h-2" />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {facts.map(([k, v]) => (
        <div key={k} className="rounded-lg bg-muted/60 px-3 py-2">
          <dd className="text-sm font-semibold tabular-nums">{v}</dd>
          <dt className="text-[11px] text-muted-foreground">{k}</dt>
        </div>
      ))}
    </dl>
  );
}

/** How long the learner spends actively on FreeMathCamp, per day, week or month. */
function TimeOnSite({ time }: { time: Analytics["time"] }) {
  const [unit, setUnit] = useTimeUnit("day");
  const t = time.totals;
  const facts: [string, string][] = [
    ["Today", minutes(t.todayMinutes)],
    ["Last 7 days", minutes(t.last7Minutes)],
    ["Last 30 days", minutes(t.last30Minutes)],
    ["Average visit", minutes(t.avgVisitMinutes)],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader className="sm:grid-cols-[1fr_auto]">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Hourglass className="size-4 text-chart-2" /> Time on site
            </CardTitle>
            <CardDescription>Minutes actively learning, {UNIT_WINDOW[unit]}</CardDescription>
          </div>
          <UnitToggle unit={unit} onChange={setUnit} />
        </CardHeader>
        <CardContent>
          <TimeChart series={time} unit={unit} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{minutes(t.minutes)}</CardTitle>
          <CardDescription>
            in total over {t.visits.toLocaleString()} {t.visits === 1 ? "visit" : "visits"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Facts facts={facts} />
          {time.recentVisits.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">Recent visits</h3>
              <ul className="divide-y text-sm">
                {time.recentVisits.slice(0, 5).map((v) => (
                  <li key={v.id} className="flex justify-between py-1.5">
                    <span className="text-muted-foreground">{relative(v.startedAt)}</span>
                    <span className="font-medium tabular-nums">{minutes(v.minutes)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** A figure for the week and how far it moved; `delta` is null when there is no earlier week to set it against. */
function Kpi({ icon: Icon, label, value, delta, unit = "" }: { icon: typeof Eye; label: string; value: string; delta: number | null; unit?: string }) {
  const Arrow = delta === null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Card className="gap-0 py-4">
      <CardContent className="px-4">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Icon className="size-4 text-primary" /> {label}
        </div>
        <div className="mt-1 text-2xl font-semibold tabular-nums sm:text-3xl">{value}</div>
        {delta !== null && (
          <div className={cn("mt-0.5 flex items-center gap-0.5 text-xs font-medium tabular-nums", delta > 0 ? "text-success" : delta < 0 ? "text-danger" : "text-muted-foreground")}>
            <Arrow className="size-3.5" />
            {delta === 0 ? "No change" : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toLocaleString()}${unit}`}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Heatmap({ daily }: { daily: Analytics["daily"] }) {
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const weeks = 18;
  const [end] = useState(() => {
    const today = new Date();
    return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  });
  // Columns are Monday-first weeks; the last column holds the current week.
  const firstMonday = end - ((new Date(end).getUTCDay() + 6) % 7) * DAY - (weeks - 1) * 7 * DAY;
  const max = Math.max(1, ...daily.map((d) => d.problems));
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => firstMonday + (w * 7 + d) * DAY));
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex min-w-max gap-[3px]">
        {cols.map((col, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {col.map((t) => {
              const d = byDay.get(isoDay(t));
              const level = d ? Math.ceil((d.problems / max) * 4) : 0;
              return (
                <motion.div
                  key={t}
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: t > end ? 0 : 1 }}
                  transition={{ delay: i * 0.015 }}
                  title={`${isoDay(t)}: ${d?.problems ?? 0} problems`}
                  className="size-3 rounded-[3px] sm:size-3.5"
                  style={{ backgroundColor: level === 0 ? "var(--muted)" : `color-mix(in oklch, var(--primary) ${20 + level * 20}%, transparent)` }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        Less
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} className="size-3 rounded-[3px]" style={{ backgroundColor: l === 0 ? "var(--muted)" : `color-mix(in oklch, var(--primary) ${20 + l * 20}%, transparent)` }} />
        ))}
        More
      </div>
    </div>
  );
}

const trendConfig = {
  problems: { label: "Problems", color: "var(--chart-1)" },
  accuracy: { label: "Accuracy %", color: "var(--chart-2)" },
} satisfies ChartConfig;

function TrendChart({ daily }: { daily: Analytics["daily"] }) {
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const [end] = useState(() => Date.now());
  const rows = Array.from({ length: 30 }, (_, i) => {
    const key = isoDay(end - (29 - i) * DAY);
    const d = byDay.get(key);
    return { day: key.slice(5), problems: d?.problems ?? 0, accuracy: d ? Math.round(d.accuracy * 100) : null };
  });
  return (
    <ChartContainer config={trendConfig} className="aspect-auto h-64 w-full">
      <ComposedChart data={rows} margin={{ left: -20, right: 4 }}>
        <defs>
          <linearGradient id="fillProblems" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-problems)" stopOpacity={0.5} />
            <stop offset="95%" stopColor="var(--color-problems)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} interval={6} fontSize={11} />
        <YAxis yAxisId="l" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
        <YAxis yAxisId="r" orientation="right" domain={[0, 100]} hide />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area yAxisId="l" dataKey="problems" type="monotone" fill="url(#fillProblems)" stroke="var(--color-problems)" strokeWidth={2} />
        <Line yAxisId="r" dataKey="accuracy" type="monotone" stroke="var(--color-accuracy)" strokeWidth={2} dot={false} connectNulls />
      </ComposedChart>
    </ChartContainer>
  );
}

const levelConfig = { accuracy: { label: "Accuracy %", color: "var(--chart-3)" } } satisfies ChartConfig;

function LevelBars({ levels }: { levels: Analytics["levels"] }) {
  const rows = [1, 2, 3].map((l) => {
    const x = levels.find((v) => v.level === l);
    return { level: ["Warm-up", "Core", "Stretch"][l - 1], accuracy: x ? Math.round(x.accuracy * 100) : 0, problems: x?.problems ?? 0 };
  });
  return (
    <ChartContainer config={levelConfig} className="aspect-auto h-48 w-full">
      <BarChart data={rows} margin={{ left: -20 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="level" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={11} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="accuracy" fill="var(--color-accuracy)" radius={6} />
      </BarChart>
    </ChartContainer>
  );
}

function LessonList({ title, icon: Icon, items, metric, empty, warn }: { title: string; icon: typeof Eye; items: Analytics["strongest"]; metric: (v: Analytics["strongest"][number]) => string; empty: string; warn?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className={cn("size-4", warn ? "text-warning" : "text-success")} /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-1">
            {items.map((v) => (
              <li key={v.exerciseId}>
                <LessonLink id={v.exerciseId} query={warn ? "mode=challenge" : undefined} className="flex items-center gap-3 rounded-lg border-0 px-2 py-1.5 text-sm" openClassName="hover:bg-muted">
                  <MasteryRing value={v.effectiveMastery} size={28} stroke={3} color={statusMeta[v.status].ring}>
                    {""}
                  </MasteryRing>
                  <span className="min-w-0 flex-1 truncate font-medium">{v.title}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{metric(v)}</span>
                </LessonLink>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
