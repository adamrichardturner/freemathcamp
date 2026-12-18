import { evaluate, type Problem, type ProblemData } from "@fmc/curriculum";
import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInRight, FadeOutLeft, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AnswerKeys, NumberPad } from "@/components/answer-keys";
import { Reveal, useRevealHold } from "@/components/reveal";
import { domProps } from "@/components/rich";
import { SessionSummaryView } from "@/components/session-summary";
import { useVisualViewer } from "@/components/visual-viewer";
import { Button, Card, Icon, Input, Skeleton, Text } from "@/components/ui";
import ProblemContent from "@/dom/problem-content";
import { answerKeyboard, padKeys, textKeys } from "@/lib/answer-keyboard";
import { api, type AttemptResponse, type PracticeItem, type PracticeMode, type Resolution, type RevealResponse, type SessionSummary, type StartPracticeResponse } from "@/lib/api";
import { COURSE_ID, exerciseRef } from "@/lib/course";
import { plainTex } from "@/lib/plain";
import { useInvalidateLearner, usePracticeProblem, useSessionCompleted } from "@/lib/queries";
import { requestRatingIfDue } from "@/lib/review-request";
import { playSound, preloadSounds } from "@/lib/sound";
import { alpha, radius, useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { useLayout, widths } from "@/lib/layout";

type ItemState = { phase: "answering" } | { phase: "resolved"; correct: boolean; resolution: Resolution; revealedAnswer?: string };
interface ItemResult {
  struggle: number;
  cleanSolve: boolean;
  revealed: boolean;
}

// iPadOS keeps its keyboard shortcut bar on screen for a focused box even with the keyboard
// hidden, so with the pad up the box is left unfocused there: keys go in at the end, and
// tapping the box still gives a cursor to move.
const padUnfocused = Platform.OS === "ios" && Platform.isPad;

/**
 * Back to where practice was opened from. Opened cold (a link, or a reload that restores
 * this screen) there is nothing underneath to go back to, so land on the Learn tab instead.
 */
const leave = (all = false) => {
  if (!router.canGoBack()) return router.replace("/");
  if (all) router.dismissAll();
  else router.back();
};

const LEVEL_LABEL = { 1: "Warm-up", 2: "Core", 3: "Stretch" } as const;

/** A practice session, as the web's PracticeSession: adaptive problems marked by the API, then a summary. */
export default function Practice() {
  const { id, mode = "learn" } = useLocalSearchParams<{ id: string; mode?: PracticeMode }>();
  const ref = exerciseRef(id)!;
  const { c } = useTheme();
  const completed = useSessionCompleted();
  const invalidate = useInvalidateLearner();
  const [session, setSession] = useState<StartPracticeResponse | null>(null);
  const [item, setItem] = useState<PracticeItem | null>(null);
  const [state, setState] = useState<ItemState>({ phase: "answering" });
  const [results, setResults] = useState<ItemResult[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [mastery, setMastery] = useState(0);
  // Problems answered since the learner's data was last refreshed.
  const unsaved = useRef(false);

  const start = useMutation({
    mutationFn: () => api.post<StartPracticeResponse>("/practice", { courseId: COURSE_ID, exerciseId: id, mode }),
    onSuccess: (s) => {
      setSession(s);
      setItem(s.item);
      setMastery(s.mastery);
      setState({ phase: "answering" });
      setResults([]);
      setSummary(null);
    },
    onError: (e) => {
      toast.error(e, "Couldn't start practice.");
      leave();
    },
  });

  const complete = useMutation({
    mutationFn: () => api.post<SessionSummary>(`/practice/${session!.sessionId}/complete`),
    onSuccess: (s) => {
      setSummary(s);
      unsaved.current = false;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void completed(s, mode);
    },
    onError: (e) => toast.error(e, "Couldn't save your session."),
  });

  // Every problem answered moves today's count, mastery, XP and the streak on straight away,
  // whether or not the session is finished. Leaving part-way refreshes the learner's data,
  // so the lesson underneath and the tabs never show where things stood before those problems.
  useEffect(
    () => () => {
      if (!unsaved.current) return;
      unsaved.current = false;
      void invalidate();
    },
    [invalidate],
  );

  // A finished session's summary is the moment to ask for a rating: Apple's own prompt, once, a week in
  // (lib/review-request). It waits for the summary to settle, and is dropped if the learner has moved on by then.
  useEffect(() => {
    if (!summary) return;
    const timer = setTimeout(() => void requestRatingIfDue(summary.accuracy).catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, [summary]);

  // Start exactly once: a second start would abandon the first session server-side.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start.mutate();
    preloadSounds();
  });

  const { problem, served } = usePracticeProblem(ref, session?.sessionId, item);

  const onResolved = (correct: boolean, resolution: Resolution, revealedAnswer?: string) => {
    setState({ phase: "resolved", correct, resolution, revealedAnswer });
    unsaved.current = true;
    setMastery(resolution.mastery.after);
    setResults((r) => [...r, { struggle: resolution.struggle, cleanSolve: resolution.cleanSolve, revealed: !!revealedAnswer }]);
  };

  const next = () => {
    if (state.phase !== "resolved") return;
    const r = state.resolution;
    if (r.done || !r.next) return complete.mutate();
    if (r.levelChange > 0) toast.success(`Stepping up to ${LEVEL_LABEL[r.next.level]} problems`, "up");
    if (r.levelChange < 0) toast.info(`Easing back to ${LEVEL_LABEL[r.next.level]} problems`, "down");
    setItem(r.next);
    setState({ phase: "answering" });
  };

  const exit = () => leave();
  // A finished session is done with this lesson: close the lesson underneath too and
  // land back on the tab it was opened from, which has already refreshed.
  const done = () => leave(true);
  // The keyboard is avoided from this view's own frame, which starts below the status bar:
  // without the offset the Check bar sits that far behind the keyboard, and the number pad
  // has no return key to check with instead. iPadOS also doesn't count the keyboard's shortcut bar.
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={["top", "bottom", "left", "right"]}>
      {/* One readable column; on an iPad the problem doesn't stretch across the screen. */}
      <View style={{ flex: 1, width: "100%", maxWidth: widths.readable, alignSelf: "center" }}>
      {summary ? (
        <SessionSummaryView summary={summary} restarting={start.isPending} onAgain={() => !start.isPending && start.mutate()} onDone={done} />
      ) : !session || !item || !problem ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={c.mutedForeground} accessibilityLabel="Loading" />
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" && Platform.isPad ? 56 : insets.top} style={{ flex: 1 }}>
          <SessionHeader total={session.targetItems} results={results} current={item.index} level={item.level} mastery={mastery} mode={mode} onExit={exit} />
          {/* The first problem fades in from its skeleton in place; later ones slide in. */}
          <Animated.View key={item.seed} entering={item.index > 0 ? FadeInRight.duration(250) : undefined} exiting={FadeOutLeft.duration(150)} style={{ flex: 1 }}>
            <ProblemCard sessionId={session.sessionId} exerciseId={id} item={item} problem={problem} served={served} state={state} onResolved={onResolved} onNext={next} finishing={complete.isPending} />
          </Animated.View>
        </KeyboardAvoidingView>
      )}
      </View>
    </SafeAreaView>
  );
}

function SessionHeader({ total, results, current, level, mastery, mode, onExit }: { total: number; results: ItemResult[]; current: number; level: 1 | 2 | 3; mastery: number; mode: PracticeMode; onExit: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={onExit} hitSlop={12} accessibilityLabel="Exit practice" style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.muted, alignItems: "center", justifyContent: "center" }}>
          <Icon name="xmark" size={14} weight="bold" color={c.mutedForeground} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
          {Array.from({ length: total }, (_, i) => {
            const r = results[i];
            const bg = r ? (r.revealed ? alpha(c.danger, 0.7) : r.cleanSolve ? c.success : r.struggle > 0.5 ? c.warning : alpha(c.success, 0.6)) : i === current ? alpha(c.primary, 0.5) : c.muted;
            return <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: bg }} />;
          })}
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label={mode === "challenge" ? "Challenge" : mode === "review" ? "Review" : "Learn"} />
        <View style={{ flexDirection: "row", alignItems: "center", borderRadius: 999, backgroundColor: alpha(c.primary, 0.1), paddingHorizontal: 9, paddingVertical: 4 }}>
          <Text variant="caption" weight="semibold" tone="primary">
            {"★".repeat(level)}
            <Text variant="caption" style={{ color: alpha(c.primary, 0.4) }}>
              {"★".repeat(3 - level)}
            </Text>{" "}
            {LEVEL_LABEL[level]}
          </Text>
        </View>
        <Chip label={`Mastery ${Math.round(mastery * 100)}%`} />
      </View>
    </View>
  );
}

function Chip({ label }: { label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 999, backgroundColor: c.muted, paddingHorizontal: 9, paddingVertical: 4 }}>
      <Text variant="caption" weight="medium">
        {label}
      </Text>
    </View>
  );
}

function ProblemCard({
  sessionId,
  exerciseId,
  item,
  problem,
  served,
  state,
  onResolved,
  onNext,
  finishing,
}: {
  sessionId: string;
  exerciseId: string;
  item: PracticeItem;
  problem: Problem;
  /** The API's problem as data, when that is the one shown and not the one built here from the seed. */
  served?: ProblemData;
  state: ItemState;
  onResolved: (correct: boolean, r: Resolution, revealed?: string) => void;
  onNext: () => void;
  finishing: boolean;
}) {
  const { c, scheme } = useTheme();
  const { medium } = useLayout();
  const [answer, setAnswer] = useState("");
  // Number-only answers get the app's number pad in place of the system keyboard; either can switch to the other.
  const [keyboard, setKeyboard] = useState(() => answerKeyboard(problem));
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // The pad edits at the cursor like a keyboard does, so it tracks the text and cursor as it goes.
  const typed = useRef("");
  const selection = useRef({ start: 0, end: 0 });
  const edit = (from: number, to: number, text: string) => {
    typed.current = typed.current.slice(0, from) + text + typed.current.slice(to);
    selection.current = { start: from + text.length, end: from + text.length };
    setAnswer(typed.current);
    showField();
  };
  // A question with a graph pushes the answer box below the fold: typing brings the box
  // back into view, so what is being typed is never hidden behind the keys.
  const viewport = useRef<ComponentRef<typeof View>>(null);
  const field = useRef<ComponentRef<typeof View>>(null);
  const scrolled = useRef(0);
  const showField = () =>
    field.current?.measureInWindow((_x, y, _w, h) =>
      viewport.current?.measureInWindow((_vx, top, _vw, height) => {
        const below = y + h + 12 - (top + height);
        const above = top + 12 - y;
        if (below > 0) scroll.current?.scrollTo({ y: scrolled.current + below, animated: true });
        else if (above > 0) scroll.current?.scrollTo({ y: Math.max(0, scrolled.current - above), animated: true });
      }),
    );
  const [choice, setChoice] = useState<number | null>(null);
  const [hints, setHints] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [startedAt] = useState(() => Date.now());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const resolved = state.phase === "resolved";
  const isChoice = problem.answer.kind === "choice";
  const elapsed = () => Date.now() - startedAt;

  // Resolving reveals the worked solution below; bring it into view.
  useEffect(() => {
    if (resolved) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350);
  }, [resolved]);

  const attempt = useMutation({
    mutationFn: (value: string) => api.post<AttemptResponse>(`/practice/${sessionId}/attempts`, { index: item.index, answer: value, timeMs: elapsed(), hintsUsed: hints }),
    onSuccess: (r) => {
      playSound(r.correct ? "correct" : "wrong");
      void Haptics.notificationAsync(r.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
      if (r.correct) return onResolved(true, r);
      setWrong(r.wrongAttempts);
      setFeedback(r.feedback ?? (r.wrongAttempts >= 2 ? "Not quite. Try a hint, or reveal the solution." : "Not quite — have another go."));
      shake.value = withSequence(withTiming(-10, { duration: 60 }), withTiming(10, { duration: 70 }), withTiming(-6, { duration: 70 }), withTiming(6, { duration: 70 }), withSpring(0));
    },
    onError: (e) => toast.error(e, "Couldn't check that answer."),
  });

  const reveal = useMutation({
    mutationFn: () => api.post<RevealResponse>(`/practice/${sessionId}/reveal`, { index: item.index, timeMs: elapsed(), hintsUsed: hints }),
    onSuccess: (r) => onResolved(false, r, r.answer),
    onError: (e) => toast.error(e, "Couldn't reveal the answer."),
  });

  // One request per problem at a time: checking and revealing lock each other and the answer.
  const busy = attempt.isPending || reveal.isPending;
  const submit = () => {
    if (resolved || busy) return;
    const value = isChoice ? (choice === null ? "" : `${choice}`) : answer.trim();
    if (!value) return;
    setFeedback(null);
    attempt.mutate(value);
  };
  const insert = (text: string) => edit(selection.current.start, selection.current.end, text);
  const backspace = () => {
    const { start, end } = selection.current;
    if (start !== end) edit(start, end, "");
    else if (start > 0) edit(start - 1, start, "");
  };
  const switchKeyboard = (to: "numeric" | "text") => {
    setKeyboard(to);
    // The system keyboard only steps aside for the pad when the box takes focus afresh.
    if (to === "numeric") input.current?.blur();
    if (to === "text" || !padUnfocused) requestAnimationFrame(() => input.current?.focus());
  };
  const preview = !isChoice && answer.trim() ? evaluate(answer.replace(/%\s*$/, "")) : null;
  const zoom = useVisualViewer();

  return (
    <View style={{ flex: 1 }}>
      {zoom.viewer}
      <View ref={viewport} collapsable={false} style={{ flex: 1 }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" scrollEventThrottle={16} onScroll={(e) => (scrolled.current = e.nativeEvent.contentOffset.y)} contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16 }}>
        <Reveal ready skeleton={<ProblemCardSkeleton />}>
          <Animated.View style={shakeStyle}>
            <Card style={{ padding: 16, gap: 16 }}>
              <HeldProblemContent
                courseId={COURSE_ID}
                exerciseId={exerciseId}
                seed={item.seed}
                level={item.level}
                data={served}
                section="question"
                scheme={scheme}
                choice={choice}
                resolved={resolved}
                correct={resolved && state.correct}
                disabled={busy}
                onChoose={async (i) => {
                  void Haptics.selectionAsync();
                  setChoice(i);
                }}
                onExpandVisual={async (solution) => zoom.open({ kind: "problem", courseId: COURSE_ID, exerciseId, seed: item.seed, level: item.level, data: served, solution })}
                dom={domProps}
              />
              {!isChoice && (
                <View ref={field} collapsable={false} style={{ gap: 6 }}>
                  <Input
                    ref={input}
                    value={answer}
                    onChangeText={(t) => {
                      typed.current = t;
                      setAnswer(t);
                      showField();
                    }}
                    onSelectionChange={(e) => (selection.current = e.nativeEvent.selection)}
                    showSoftInputOnFocus={keyboard === "text"}
                    editable={!resolved && !busy}
                    placeholder={problem.inputHint ?? "Your answer"}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    autoFocus={!(padUnfocused && keyboard === "numeric")}
                    maxLength={200}
                    returnKeyType={resolved ? "next" : "done"}
                    submitBehavior="submit"
                    onSubmitEditing={() => (resolved ? !finishing && onNext() : submit())}
                    accessibilityLabel="Your answer"
                    style={{ height: 54, fontSize: 20 }}
                  />
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text variant="caption" muted style={{ flex: 1 }}>
                      {problem.inputHint ? `Format: ${problem.inputHint}` : "Fractions (3/4), decimals, sqrt(2) and pi all work"}
                    </Text>
                    {preview !== null && answer.trim() !== `${preview}` && <Text variant="caption" muted>= {Math.round(preview * 1e6) / 1e6}</Text>}
                  </View>
                </View>
              )}
              {feedback && !resolved && (
                <Animated.View entering={FadeIn} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.md, backgroundColor: alpha(c.danger, 0.1), paddingHorizontal: 12, paddingVertical: 9 }}>
                  <Icon name="xmark" size={13} tone="danger" weight="bold" />
                  <Text variant="small" tone="danger" style={{ flex: 1 }}>
                    {feedback}
                  </Text>
                </Animated.View>
              )}
              {resolved && <ResolvedBanner state={state} seed={problem.prompt.length} />}
              {/* Mounted from the start, collapsed until there is a hint or solution to show: a web view
                  takes a moment to start, which would otherwise be a pause after tapping Hint or Solution. */}
              <View style={hints > 0 || resolved ? undefined : { height: 0, marginTop: -16, overflow: "hidden" }}>
                <HeldProblemContent courseId={COURSE_ID} exerciseId={exerciseId} seed={item.seed} level={item.level} data={served} section="support" scheme={scheme} hints={hints} resolved={resolved} correct={resolved && state.correct} dom={domProps} />
              </View>
            </Card>
          </Animated.View>
        </Reveal>
      </ScrollView>
      </View>

      <View style={{ borderTopWidth: 1, borderColor: c.border, backgroundColor: c.background }}>
        {!isChoice && !resolved && keyboard === "text" && <AnswerKeys keys={textKeys} disabled={busy} onKey={insert} onSwitch={() => switchKeyboard("numeric")} />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {!resolved ? (
          <>
            {hints < problem.hints.length && <Button variant="ghost" size="sm" icon="lightbulb" title={`Hint${problem.hints.length > 1 ? ` ${hints + 1}/${problem.hints.length}` : ""}`} disabled={busy} onPress={() => setHints((h) => h + 1)} />}
            <Button variant={wrong >= 2 ? "secondary" : "ghost"} size="sm" icon="eye" title="Solution" loading={reveal.isPending} disabled={busy} onPress={() => !busy && reveal.mutate()} />
            <Button title="Check" icon="checkmark" style={{ marginLeft: "auto", paddingHorizontal: 22 }} loading={attempt.isPending} disabled={busy || (isChoice ? choice === null : !answer.trim())} onPress={submit} />
          </>
        ) : (
          <Button title={state.resolution.done ? "See results" : "Next problem"} iconRight="arrow.right" style={medium ? { marginLeft: "auto", minWidth: 260 } : { flex: 1 }} size="lg" loading={finishing} onPress={onNext} />
        )}
      </View>
        {!isChoice && !resolved && keyboard === "numeric" && <NumberPad extras={padKeys(problem)} disabled={busy} onKey={insert} onBackspace={backspace} onSwitch={() => switchKeyboard("text")} />}
      </View>
    </View>
  );
}

/** The problem's web view, holding the card's skeleton until it has rendered at its full height. */
function HeldProblemContent(props: Omit<ComponentProps<typeof ProblemContent>, "onReady">) {
  const release = useRevealHold();
  return <ProblemContent {...props} onReady={async () => release()} />;
}

function ProblemCardSkeleton() {
  return (
    <Card style={{ padding: 16, gap: 16 }}>
      <Skeleton height={34} width={160} style={{ borderRadius: 999 }} />
      <Skeleton height={22} width="85%" />
      <Skeleton height={90} />
      <Skeleton height={54} />
      <Skeleton height={14} width="70%" />
    </Card>
  );
}

const PRAISE = ["Nailed it!", "Perfect!", "Spot on!", "Exactly right!", "Brilliant!", "Clean solve!"];

function ResolvedBanner({ state, seed }: { state: Extract<ItemState, { phase: "resolved" }>; seed: number }) {
  const { c } = useTheme();
  const delta = state.resolution.mastery.after - state.resolution.mastery.before;
  const tone = state.correct ? c.success : c.warning;
  const answer = state.revealedAnswer ? plainTex(state.revealedAnswer.replace(/\$/g, "")) : null;
  return (
    <Animated.View entering={FadeInDown.duration(300)} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, borderRadius: radius.xl, backgroundColor: alpha(tone, 0.12), paddingHorizontal: 14, paddingVertical: 12 }}>
      <Animated.View entering={ZoomIn.springify().stiffness(400).damping(15)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tone, alignItems: "center", justifyContent: "center" }}>
        <Icon name={state.correct ? "checkmark" : "eye.fill"} size={18} color="#fff" weight="bold" />
      </Animated.View>
      <View style={{ flex: 1, minWidth: 140 }}>
        <Text weight="semibold">{state.correct ? (state.resolution.cleanSolve ? PRAISE[seed % PRAISE.length] : "Got it!") : "Here's how it works"}</Text>
        {answer && (
          <Text variant="small">
            Answer: <Text variant="small" weight="semibold">{answer}</Text>
          </Text>
        )}
      </View>
      {/* A second-try solve is weak evidence, so mastery can dip slightly: say so kindly. */}
      {delta >= 0.005 ? (
        <View style={{ borderRadius: 999, backgroundColor: alpha(c.success, 0.15), paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text variant="caption" weight="semibold" tone="success">
            mastery +{Math.round(delta * 100)}%
          </Text>
        </View>
      ) : (
        <Text variant="caption" muted>
          {state.correct ? "Solve it first time to grow mastery" : "We'll revisit this"}
        </Text>
      )}
    </Animated.View>
  );
}
