import { Chart, Host } from "@expo/ui/swift-ui";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useOpenLesson } from "@/components/lesson-link";
import { Reveal } from "@/components/reveal";
import { Segmented } from "@/components/segmented";
import { statusMeta, unitSymbol } from "@/components/status";
import { Button, Card, CardHeader, Empty, Grid, Icon, IconChip, MasteryRing, Pill, Row, Screen, SectionTitle, Separator, Skeleton, Text, type SymbolName } from "@/components/ui";
import type { Analytics, ExerciseStatus, Insight, StatusCounts, StruggleCause } from "@/lib/api";
import { course } from "@/lib/course";
import { duration, minutes, pct, relative } from "@/lib/format";
import { keys, useAnalytics, useRefreshOnFocus } from "@/lib/queries";
import { useLayout } from "@/lib/layout";
import { alpha, useTheme, type Colors, type Tone } from "@/lib/theme";
import { usePullToRefresh } from "@/lib/pull-to-refresh";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const utcDay = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en", { timeZone: "UTC", ...options });

/** Statuses in the order the course bar stacks them, with each one's fill. */
const STATUS_ORDER: { status: ExerciseStatus; color: (c: Colors) => string }[] = [
  { status: "mastered", color: (c) => c.success },
  { status: "review", color: (c) => c.warning },
  { status: "learning", color: (c) => c.info },
  { status: "struggling", color: (c) => c.danger },
  { status: "new", color: (c) => alpha(c.mutedForeground, 0.22) },
];

/** The web's progress page: where you are, this week, what stands out, focus areas, then the charts and totals. */
export default function Progress() {
  const { data, refetch, isError } = useAnalytics();
  const refreshControl = usePullToRefresh(refetch);
  useRefreshOnFocus(keys.analytics);
  if (data && data.totals.problems === 0)
    return (
      <Screen title="Progress">
        <Empty icon="chart.bar.xaxis" title="Your progress fills in here" text="Solve a few problems and this page shows where you are in the course, how each week compares, and which lessons need another look." />
      </Screen>
    );
  return (
    <Screen title="Progress" refreshControl={data ? refreshControl : undefined}>
      <Reveal ready={!!data} error={isError} onRetry={() => void refetch()} gap={20} skeleton={<ProgressSkeleton />}>
        {data && <ProgressBody data={data} />}
      </Reveal>
    </Screen>
  );
}

/** The overview, the week's figures and the first cards, pulsing, while the analytics load. */
function ProgressSkeleton() {
  const { columns } = useLayout();
  return (
    <>
      <Skeleton height={230} />
      <Grid columns={columns(2, 4)}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={92} />
        ))}
      </Grid>
      <Skeleton height={220} />
      <Skeleton height={180} />
    </>
  );
}

function ProgressBody({ data }: { data: Analytics }) {
  const { columns } = useLayout();
  const t = data.totals;
  return (
    <>
      <Overview data={data} />
      <ThisWeek week={data.week} />
      <Grid columns={columns(1, 2)}>
        <Insights insights={data.insights} />
        <Reviews reviews={data.reviews} next={data.queues.review[0]?.exerciseId} />
      </Grid>
      <FocusAreas areas={data.struggles} />
      <Heatmap daily={data.daily} />
      <Grid columns={columns(1, 2)}>
        <Facts
          title="Consistency"
          icon="flame.fill"
          tone="chart4"
          facts={[
            ["Current streak", plural(t.streak.current, "day")],
            ["Longest streak", plural(t.streak.longest, "day")],
            ["Days practised", data.records.activeDays.toLocaleString()],
            ["Busiest day", data.records.bestDay ? `${data.records.bestDay.problems} on ${utcDay(data.records.bestDay.day, { day: "numeric", month: "short" })}` : "None yet"],
          ]}
        />
        <Levels levels={data.levels} />
      </Grid>
      <Activity daily={data.daily} />
      <Units units={data.units} />
      <Grid columns={columns(1, 2)}>
        <Lessons title="Strengths" icon="star.fill" tone="success" items={data.strongest} empty="Keep practising: your strongest lessons appear here." />
        <Facts
          title="All time"
          facts={[
            ["Problems solved", t.problems.toLocaleString()],
            ["First-try accuracy", pct(t.accuracy)],
            ["Time solving", duration(t.timeMs)],
            ["Sessions", t.sessions.toLocaleString()],
            ["Hints used", t.hintsUsed.toLocaleString()],
            ["Solutions revealed", t.reveals.toLocaleString()],
          ]}
        />
      </Grid>
      <TimeCard time={data.time} />
      <Recent sessions={data.recentSessions} />
    </>
  );
}

/** A set of lessons as one stacked bar: how many sit in each status. */
function StatusBar({ counts, height = 10 }: { counts: StatusCounts; height?: number }) {
  const { c } = useTheme();
  const shown = STATUS_ORDER.filter((s) => counts[s.status] > 0);
  return (
    <View accessible accessibilityLabel={shown.map((s) => `${counts[s.status]} ${statusMeta[s.status].label.toLowerCase()}`).join(", ")} style={{ flexDirection: "row", height, gap: 2, borderRadius: 999, overflow: "hidden" }}>
      {shown.map((s) => (
        <View key={s.status} style={{ flex: counts[s.status], backgroundColor: s.color(c) }} />
      ))}
    </View>
  );
}

/** Where the learner stands in the course, in a sentence or two, above the lesson-by-lesson breakdown. */
function Overview({ data }: { data: Analytics }) {
  const { c } = useTheme();
  const { summary, totals: t } = data;
  const { statuses, currentUnit, pace } = summary;
  const inProgress = statuses.learning + statuses.review + statuses.struggling;
  const sentences = [
    inProgress > 0 && `${inProgress} more in progress and ${statuses.new} still to start in ${course.title}.`,
    currentUnit && `You're working through ${currentUnit.title}, with ${currentUnit.mastered} of its ${currentUnit.total} lessons mastered.`,
    pace.weeksLeft !== null && `At about ${plural(Math.max(1, Math.round(pace.lessonsPerWeek)), "new lesson")} a week, you would reach the last lesson in around ${plural(pace.weeksLeft, "week")}.`,
  ].filter(Boolean);
  return (
    <Card featured style={{ padding: 18, gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <MasteryRing value={summary.completion} size={92} stroke={9}>
          <View style={{ alignItems: "center" }}>
            <Text variant="title">{pct(summary.completion)}</Text>
            <Text variant="caption" muted style={{ fontSize: 10, lineHeight: 12 }}>
              mastery
            </Text>
          </View>
        </MasteryRing>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="label" tone="primary">
            Where you are
          </Text>
          <Text variant="display" style={{ fontSize: 28, lineHeight: 31 }}>
            {statuses.mastered > 0 ? `${statuses.mastered} of ${t.exercisesTotal} lessons mastered` : `${plural(t.exercisesStarted, "lesson")} under way`}
          </Text>
        </View>
      </View>
      {sentences.length > 0 && (
        <Text variant="small" muted>
          {sentences.join(" ")}
        </Text>
      )}
      <View style={{ gap: 10 }}>
        <StatusBar counts={statuses} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6 }}>
          {STATUS_ORDER.map((s) => (
            <View key={s.status} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color(c) }} />
              <Text variant="caption" weight="semibold">
                {statuses[s.status]}
              </Text>
              <Text variant="caption" muted>
                {statusMeta[s.status].label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

/** The last seven days, each figure beside its change from the seven before. */
function ThisWeek({ week }: { week: Analytics["week"] }) {
  const { columns } = useLayout();
  const { current: c, previous: p } = week;
  const compare = p.problems > 0;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        title="Last 7 days"
        right={
          <Text variant="caption" muted>
            {compare ? "vs the 7 days before" : ""}
          </Text>
        }
      />
      <Grid columns={columns(2, 4)}>
        <Stat icon="checkmark.seal.fill" tone="success" label="Problems solved" value={c.problems.toLocaleString()} delta={compare ? c.problems - p.problems : null} />
        <Stat icon="target" tone="primary" label="First-try accuracy" value={c.problems ? pct(c.accuracy) : "–"} delta={compare && c.problems ? Math.round((c.accuracy - p.accuracy) * 100) : null} unit=" pts" />
        <Stat icon="clock.fill" tone="chart2" label="Time solving" value={minutes(c.minutes)} delta={compare ? Math.round(c.minutes - p.minutes) : null} unit=" min" />
        <Stat icon="calendar" tone="chart4" label="Days practised" value={`${c.activeDays}/7`} delta={compare ? c.activeDays - p.activeDays : null} />
      </Grid>
    </View>
  );
}

/** A figure for the week and how far it moved; `delta` is null when there is no earlier week to set it against. */
function Stat({ icon, tone, label, value, delta, unit = "" }: { icon: SymbolName; tone: Tone; label: string; value: string; delta: number | null; unit?: string }) {
  return (
    <Card style={{ flex: 1, padding: 14, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name={icon} size={13} tone={tone} />
        <Text variant="caption" muted weight="medium" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={{ fontSize: 24, lineHeight: 30 }} weight="semibold">
        {value}
      </Text>
      {delta !== null && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Icon name={delta === 0 ? "minus" : delta > 0 ? "arrow.up.right" : "arrow.down.right"} size={10} tone={delta === 0 ? "muted" : delta > 0 ? "success" : "danger"} weight="bold" />
          <Text variant="caption" weight="medium" tone={delta === 0 ? "muted" : delta > 0 ? "success" : "danger"}>
            {delta === 0 ? "No change" : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toLocaleString()}${unit}`}
          </Text>
        </View>
      )}
    </Card>
  );
}

const INSIGHT_ICON: Record<Insight["kind"], SymbolName> = {
  comeback: "clock.arrow.circlepath",
  accuracy: "chart.line.uptrend.xyaxis",
  streak: "flame.fill",
  reviews: "arrow.trianglehead.2.clockwise",
  almost: "graduationcap.fill",
  unit: "lightbulb.fill",
  volume: "bolt.fill",
  weekday: "calendar",
};
const INSIGHT_TONE: Record<Insight["tone"], Tone> = { positive: "success", attention: "warning", neutral: "primary" };

/** What the numbers add up to, in words. */
function Insights({ insights }: { insights: Insight[] }) {
  const { open } = useOpenLesson();
  const { c } = useTheme();
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="What stands out" icon="sparkles" subtitle="Patterns in how you've been practising" />
      {insights.length === 0 ? (
        <Text variant="small" muted style={{ padding: 16 }}>
          Nothing unusual yet. A few more days of practice gives us trends to point out.
        </Text>
      ) : (
        <View style={{ paddingVertical: 8 }}>
          {insights.map((i) => (
            <Pressable
              key={i.kind}
              disabled={!i.exerciseId}
              onPress={() => i.exerciseId && open(i.exerciseId)}
              style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: pressed ? c.muted : "transparent" })}
            >
              <IconChip name={i.kind === "accuracy" && i.tone === "attention" ? "chart.line.downtrend.xyaxis" : INSIGHT_ICON[i.kind]} tone={INSIGHT_TONE[i.tone]} size={34} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text weight="medium">{i.title}</Text>
                <Text variant="small" muted>
                  {i.text}
                </Text>
              </View>
              {i.exerciseId && <Icon name="chevron.right" size={13} color={c.mutedForeground} weight="semibold" style={{ alignSelf: "center" }} />}
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}

/** Reviews due now and over the coming week, so the learner can see the load ahead. */
function Reviews({ reviews, next }: { reviews: Analytics["reviews"]; next?: string }) {
  const { open } = useOpenLesson();
  const { c } = useTheme();
  const max = Math.max(3, ...reviews.week.map((d) => d.count));
  const ahead = reviews.week.reduce((a, d) => a + d.count, 0) - reviews.due;
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="Reviews" icon="arrow.trianglehead.2.clockwise" iconTone="warning" subtitle="Each lesson comes back just before you'd forget it" />
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
          <View>
            <Text style={{ fontSize: 30, lineHeight: 34 }} weight="semibold">
              {reviews.due}
            </Text>
            <Text variant="caption" muted>
              due now{ahead > 0 ? ` · ${ahead} more this week` : reviews.due === 0 && reviews.nextAt ? ` · next ${relative(reviews.nextAt)}` : ""}
            </Text>
          </View>
          {reviews.due > 0 && next && <Button title="Start reviewing" size="sm" variant="secondary" iconRight="arrow.right" onPress={() => open(next, "review")} />}
        </View>
        <View accessible accessibilityLabel={reviews.week.map((d) => `${utcDay(d.day, { weekday: "long" })}: ${d.count}`).join(", ")} style={{ flexDirection: "row", height: 110, alignItems: "flex-end", gap: 8 }}>
          {reviews.week.map((d, i) => (
            <View key={d.day} style={{ flex: 1, height: "100%", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
              <Text variant="caption" muted style={{ fontSize: 10 }}>
                {d.count || ""}
              </Text>
              <View style={{ width: "100%", height: `${Math.max(5, (d.count / max) * 66)}%`, borderRadius: 6, backgroundColor: d.count === 0 ? c.muted : i === 0 ? c.warning : alpha(c.warning, 0.45) }} />
              <Text variant="caption" muted={i > 0} weight={i === 0 ? "semibold" : undefined} style={{ fontSize: 11 }}>
                {i === 0 ? "Today" : utcDay(d.day, { weekday: "short" })}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

const CAUSE_ICON: Record<StruggleCause, SymbolName> = { errors: "xmark", reveals: "eye.fill", hints: "lightbulb.fill", slow: "timer" };

/** The lessons giving the most trouble, each with what the trouble is; a tap opens practice that rebuilds it. */
function FocusAreas({ areas }: { areas: Analytics["struggles"] }) {
  const { open } = useOpenLesson();
  const { c } = useTheme();
  return (
    <Card>
      <CardHeader title="Focus areas" icon="dumbbell.fill" iconTone="danger" subtitle="Lessons that take you the most attempts, hints or time, and why" />
      {areas.length === 0 ? (
        <Text variant="small" muted style={{ padding: 16 }}>
          No trouble spots. Nothing you&apos;ve practised is giving you more difficulty than it should.
        </Text>
      ) : (
        <View style={{ paddingVertical: 6 }}>
          {areas.map((a, i) => (
            <View key={a.exerciseId}>
              {i > 0 && <Separator inset={68} />}
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Opens practice that strengthens this lesson"
                onPress={() => open(a.exerciseId, "challenge")}
                style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.muted : "transparent" })}
              >
                <MasteryRing value={a.mastery} size={40} stroke={4} color={statusMeta[a.status].ring(c)} />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text weight="medium">{a.title}</Text>
                  <Text variant="caption" muted>
                    {a.unitTitle} · {pct(a.accuracy)} right first try over {plural(a.itemsSeen, "problem")}
                  </Text>
                  {a.causes.length > 0 && (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                      {a.causes.map((cause) => (
                        <Pill key={cause.kind} label={cause.label} tone="danger" icon={CAUSE_ICON[cause.kind]} />
                      ))}
                    </View>
                  )}
                  {a.brushUp.length > 0 && (
                    <Text variant="caption" muted style={{ marginTop: 4 }}>
                      Brush up first: {a.brushUp.map((b) => b.title).join(", ")}
                    </Text>
                  )}
                </View>
                <Icon name="chevron.right" size={13} color={c.mutedForeground} weight="semibold" style={{ alignSelf: "center" }} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

/** Small labelled figures, two to a row. */
function Facts({ title, icon, tone, facts }: { title: string; icon?: SymbolName; tone?: Tone; facts: [string, string][] }) {
  const { c } = useTheme();
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title={title} icon={icon} iconTone={tone} />
      <View style={{ padding: 16 }}>
        <Grid columns={2} gap={8}>
          {facts.map(([label, value]) => (
            <View key={label} style={{ backgroundColor: alpha(c.muted, 0.7), borderRadius: 12, borderCurve: "continuous", paddingHorizontal: 12, paddingVertical: 9 }}>
              <Text variant="small" weight="semibold" numberOfLines={1}>
                {value}
              </Text>
              <Text variant="caption" muted style={{ fontSize: 11 }} numberOfLines={1}>
                {label}
              </Text>
            </View>
          ))}
        </Grid>
      </View>
    </Card>
  );
}

/** The last 15 weeks of practice, a day per square, like the web's activity heatmap. */
function Heatmap({ daily }: { daily: Analytics["daily"] }) {
  const { c } = useTheme();
  const byDay = new Map(daily.map((d) => [d.day, d.problems]));
  const max = Math.max(1, ...daily.map((d) => d.problems));
  const today = new Date();
  const weeks = 15;
  const start = new Date(today.getTime() - ((weeks - 1) * 7 + ((today.getUTCDay() + 6) % 7)) * 86_400_000);
  const cols = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = new Date(start.getTime() + (w * 7 + d) * 86_400_000);
      return day > today ? null : (byDay.get(day.toISOString().slice(0, 10)) ?? 0);
    }),
  );
  return (
    <Card>
      <CardHeader title="Activity" subtitle="Problems per day, last 15 weeks" />
      <View style={{ flexDirection: "row", gap: 4, padding: 16, justifyContent: "center" }}>
        {cols.map((col, i) => (
          <View key={i} style={{ gap: 4 }}>
            {col.map((v, j) => (
              <View key={j} style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: v === null ? "transparent" : v === 0 ? c.muted : alpha(c.primary, 0.25 + 0.75 * (v / max)) }} />
            ))}
          </View>
        ))}
      </View>
    </Card>
  );
}

function Activity({ daily }: { daily: Analytics["daily"] }) {
  const { c } = useTheme();
  const [metric, setMetric] = useState<"problems" | "accuracy" | "minutes">("problems");
  const days = daily.slice(-14);
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="Last two weeks" />
      <View style={{ padding: 16, gap: 14 }}>
        <Segmented
          value={metric}
          onChange={setMetric}
          options={[
            { value: "problems", label: "Problems" },
            { value: "accuracy", label: "Accuracy" },
            { value: "minutes", label: "Minutes" },
          ]}
        />
        <Host style={{ height: 180 }}>
          <Chart
            type={metric === "accuracy" ? "line" : "bar"}
            animate
            showGrid
            barStyle={{ cornerRadius: 4 }}
            lineStyle={{ width: 2.5, pointStyle: "circle", pointSize: 6, color: c.chart2 }}
            data={days.map((d) => ({ x: new Date(d.day).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" }), y: metric === "accuracy" ? Math.round(d.accuracy * 100) : Math.round(d[metric]), color: c.primary }))}
          />
        </Host>
      </View>
    </Card>
  );
}

function TimeCard({ time }: { time: Analytics["time"] }) {
  const { c } = useTheme();
  const weeks = time.weekly.slice(-8);
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="Time learning" icon="hourglass" iconTone="chart2" />
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: "row", gap: 24 }}>
          {[
            ["today", time.totals.todayMinutes],
            ["last 7 days", time.totals.last7Minutes],
            ["last 30 days", time.totals.last30Minutes],
          ].map(([label, m]) => (
            <View key={label as string}>
              <Text variant="heading">{minutes(m as number)}</Text>
              <Text variant="caption" muted>
                {label}
              </Text>
            </View>
          ))}
        </View>
        {weeks.length > 1 && (
          <Host style={{ height: 150 }}>
            <Chart type="area" animate areaStyle={{ color: alpha(c.chart2, 0.35) }} data={weeks.map((w) => ({ x: new Date(w.period).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" }), y: Math.round(w.minutes) }))} />
          </Host>
        )}
      </View>
    </Card>
  );
}

/** Every unit with its lessons split by status, so strong and thin parts of the course show at a glance. */
function Units({ units }: { units: Analytics["units"] }) {
  const { columns } = useLayout();
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="Mastery by unit" subtitle="Each bar is a unit's lessons, coloured by where they stand" />
      <View style={{ padding: 16 }}>
        <Grid columns={columns(1, 2)} gap={14}>
          {units.map((u) => (
            <View key={u.unitId} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <IconChip name={unitSymbol(u.icon)} tone={u.started ? "primary" : "muted"} size={32} />
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <Text variant="small" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {u.title}
                  </Text>
                  <Text variant="caption" muted>
                    {u.started === 0 ? "Not started" : `${u.mastered}/${u.total} mastered`}
                  </Text>
                </View>
                <StatusBar counts={u.statuses} height={7} />
              </View>
            </View>
          ))}
        </Grid>
      </View>
    </Card>
  );
}

function Levels({ levels }: { levels: Analytics["levels"] }) {
  const label = { 1: "Warm-up", 2: "Core", 3: "Stretch" } as Record<number, string>;
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title="By difficulty" />
      <View style={{ flexDirection: "row", padding: 16, gap: 12 }}>
        {levels.map((l) => (
          <View key={l.level} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <MasteryRing value={l.accuracy} size={60} stroke={6}>
              <Text variant="caption" weight="semibold">
                {pct(l.accuracy)}
              </Text>
            </MasteryRing>
            <Text variant="small" weight="medium">
              {"★".repeat(l.level)} {label[l.level]}
            </Text>
            <Text variant="caption" muted>
              {l.problems} problems
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Lessons({ title, icon, tone, items, empty }: { title: string; icon: SymbolName; tone: Tone; items: Analytics["strongest"]; empty: string }) {
  const { open } = useOpenLesson();
  const { c } = useTheme();
  return (
    <Card style={{ flex: 1 }}>
      <CardHeader title={title} icon={icon} iconTone={tone} />
      {items.length === 0 ? (
        <Text variant="small" muted style={{ padding: 16 }}>
          {empty}
        </Text>
      ) : (
        <View style={{ paddingVertical: 6 }}>
          {items.map((p, i) => (
            <View key={p.exerciseId}>
              {i > 0 && <Separator inset={64} />}
              <Row
                leading={<MasteryRing value={p.effectiveMastery} size={36} stroke={3.5} color={statusMeta[p.status].ring(c)} />}
                title={p.title}
                subtitle={statusMeta[p.status].label}
                onPress={() => open(p.exerciseId)}
              />
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function Recent({ sessions }: { sessions: Analytics["recentSessions"] }) {
  const { open } = useOpenLesson();
  if (sessions.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Recent sessions" />
      <View style={{ paddingVertical: 6 }}>
        {sessions.slice(0, 10).map((s, i) => {
          const delta = s.masteryAfter === null ? null : Math.round((s.masteryAfter - s.masteryBefore) * 100);
          return (
            <View key={s.id}>
              {i > 0 && <Separator inset={16} />}
              <Row
                title={s.title}
                subtitle={`${s.mode[0]!.toUpperCase()}${s.mode.slice(1)}${s.completedAt ? ` · ${relative(s.completedAt)}` : " · unfinished"}`}
                right={
                  delta !== null ? (
                    <Text variant="small" weight="semibold" tone={delta >= 0 ? "success" : "danger"}>
                      {delta >= 0 ? "+" : ""}
                      {delta}%
                    </Text>
                  ) : undefined
                }
                onPress={() => open(s.exerciseId)}
              />
            </View>
          );
        })}
      </View>
    </Card>
  );
}
