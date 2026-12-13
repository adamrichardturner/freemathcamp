import { useMutation } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Switch, View, type LayoutChangeEvent } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LearningModeCards } from "@/components/learning-mode";
import { Button, Icon, Text } from "@/components/ui";
import { api, type User } from "@/lib/api";
import { useLayout } from "@/lib/layout";
import { pushPermission, registerPush } from "@/lib/push";
import { useApplyUser, useLeagueOptIn, useSession } from "@/lib/queries";
import { playSound, setSoundEffectsEnabled, useSoundEffects } from "@/lib/sound";
import { alpha, radius, useTheme } from "@/lib/theme";
import { tour } from "@/lib/tour";

/**
 * The welcome tour: one idea per page, each under (or, on an iPad held
 * sideways, beside) the screen it talks about. The pages swipe; the pictures
 * cross-fade with the swipe.
 *
 * The pictures are the app's own screens, captured in the simulators as the
 * seeded screenshot learner and cut down by store/capture/tour-images.py:
 * assets/images/tour/<iphone|ipad>/<name>-<light|dark>.webp.
 */
const PICTURES = {
  iphone: {
    lesson: { light: require("../../assets/images/tour/iphone/lesson-light.webp"), dark: require("../../assets/images/tour/iphone/lesson-dark.webp") },
    plan: { light: require("../../assets/images/tour/iphone/plan-light.webp"), dark: require("../../assets/images/tour/iphone/plan-dark.webp") },
    path: { light: require("../../assets/images/tour/iphone/path-light.webp"), dark: require("../../assets/images/tour/iphone/path-dark.webp") },
    leagues: { light: require("../../assets/images/tour/iphone/leagues-light.webp"), dark: require("../../assets/images/tour/iphone/leagues-dark.webp") },
    reminders: { light: require("../../assets/images/tour/iphone/reminders-light.webp"), dark: require("../../assets/images/tour/iphone/reminders-dark.webp") },
  },
  ipad: {
    lesson: { light: require("../../assets/images/tour/ipad/lesson-light.webp"), dark: require("../../assets/images/tour/ipad/lesson-dark.webp") },
    plan: { light: require("../../assets/images/tour/ipad/plan-light.webp"), dark: require("../../assets/images/tour/ipad/plan-dark.webp") },
    path: { light: require("../../assets/images/tour/ipad/path-light.webp"), dark: require("../../assets/images/tour/ipad/path-dark.webp") },
    leagues: { light: require("../../assets/images/tour/ipad/leagues-light.webp"), dark: require("../../assets/images/tour/ipad/leagues-dark.webp") },
    reminders: { light: require("../../assets/images/tour/ipad/reminders-light.webp"), dark: require("../../assets/images/tour/ipad/reminders-dark.webp") },
  },
} as const;
/** Width over height of the pictures, as tour-images.py cuts them. */
const ASPECT = { iphone: 660 / 1000, ipad: 1376 / 1720 } as const;

type StepName = keyof (typeof PICTURES)["iphone"];
type Step = { name: StepName; title: string; text: string };

const STEPS: Step[] = [
  {
    name: "lesson",
    title: "See the idea, then practise it",
    text: "Every lesson explains one idea with visuals and worked examples. Practice then adapts to you: harder as you improve, gentler when you're stuck, with a hint whenever you want one.",
  },
  {
    name: "plan",
    title: "A plan for every day",
    text: "Your Learn tab lines up what to do next: reviews that are due, extra practice on tricky topics and your next new lesson. Follow it and nothing you've learned slips away.",
  },
  {
    name: "path",
    title: "Choose your path",
    text: "Foundations is a sequence of short lessons, each building on the last. Pick how you'd like to move through them; you can switch any time.",
  },
  {
    name: "leagues",
    title: "Friendly weekly leagues",
    text: "Every problem you solve earns XP. Each week the top of your league moves up, from Bronze towards Obsidian. Others only ever see your username.",
  },
];
/** Last, and only while iOS hasn't been asked yet: says what notifications are for before the system asks. */
const REMINDERS: Step = {
  name: "reminders",
  title: "Keep your streak going",
  text: "Get a gentle nudge when reviews are due, your streak is at risk or you're close to your daily goal, and a cheer when you hit a milestone. Change it any time in Settings.",
};

export default function Onboarding() {
  const { c } = useTheme();
  const { user } = useSession();
  const { wide, medium, width, height } = useLayout();
  const insets = useSafeAreaInsets();
  const applyUser = useApplyUser();
  const reduceMotion = useReducedMotion();
  // An iPad held sideways (or a wide, short window): the words sit beside the picture.
  const beside = wide && width > height;

  // Room for buttons sized to their labels; in a phone-width column they share the width instead.
  const roomy = medium && !beside;
  const [canAsk, setCanAsk] = useState(false);
  useEffect(() => void pushPermission().then((s) => setCanAsk(s === "undetermined")).catch(() => {}), []);
  const steps = useMemo(() => (canAsk ? [...STEPS, REMINDERS] : STEPS), [canAsk]);

  const [step, setStep] = useState(0);
  const current = steps[Math.min(step, steps.length - 1)]!;
  const last = step >= steps.length - 1;
  const asks = current.name === "reminders";

  // The pager: its width is measured, since beside the picture it's a column, not the window.
  const [page, setPage] = useState(beside ? 420 : width);
  const pager = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });
  /** How far through the tour the swipe is, in pages. */
  const position = usePosition(x, page);
  const go = (to: number) => {
    if (to < 0 || to >= steps.length) return;
    void Haptics.selectionAsync();
    setStep(to);
    pager.current?.scrollTo({ x: to * page, animated: !reduceMotion });
  };
  // Turning the device (or resizing the window) changes the page's width: stay on the same page.
  useEffect(() => {
    pager.current?.scrollTo({ x: step * page, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // While the tour is up, the root layout holds back links and tapped notifications (see lib/tour).
  useEffect(() => {
    tour.shown();
    return () => tour.closed();
  }, []);

  const finish = useMutation({
    mutationFn: async (ask: boolean) => {
      // Record the tour as done first, so nothing about notifications can hold it
      // open (or bring it back next launch). Then ask for notifications; the
      // device-token step can stall (no network, simulator), so it doesn't hold
      // the tour for more than a moment once the learner has answered.
      const done = api.post<{ user: User }>("/me/onboarding/complete");
      done.catch(() => {});
      if (ask) await Promise.race([registerPush({ ask: true }).catch(() => false), new Promise((r) => setTimeout(r, 4000))]);
      return done;
    },
    onSuccess: async ({ user }) => {
      await applyUser(user);
      if (router.canGoBack()) router.back();
    },
    onError: () => router.canGoBack() && router.back(),
  });

  // The words are what scrolls, so a sideways swipe on the picture turns the page too.
  const turn = useRef((_by: number) => {});
  turn.current = (by) => !finish.isPending && go(step + by);
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > 48 || Math.abs(g.vx) > 0.5) turn.current(g.dx < 0 ? 1 : -1);
      },
    }),
  ).current;

  const stage = <Stage steps={steps} position={position} tablet={wide} beside={beside} topInset={insets.top} handlers={swipe.panHandlers} />;

  const words = (
    <View style={{ flexShrink: 0, flex: beside ? 1 : undefined, justifyContent: "center" }} onLayout={(e: LayoutChangeEvent) => setPage(Math.round(e.nativeEvent.layout.width))}>
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: beside ? 40 : 24, paddingTop: beside ? 0 : 18, paddingBottom: 14, width: "100%", maxWidth: beside ? undefined : 620 + 48, alignSelf: "center" }} accessibilityLabel={`Step ${step + 1} of ${steps.length}`} accessible {...swipe.panHandlers}>
        {steps.map((s, i) => (
          <Dot key={s.name} index={i} position={position} />
        ))}
      </View>
      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={(e) => setStep(Math.round(e.nativeEvent.contentOffset.x / page))}
        scrollEnabled={!finish.isPending}
        style={{ flexGrow: 0 }}
      >
        {steps.map((s, i) => (
          <View key={s.name} style={{ width: page, paddingHorizontal: beside ? 40 : 24 }} accessibilityElementsHidden={i !== step} importantForAccessibility={i === step ? "auto" : "no-hide-descendants"}>
            <View style={{ gap: 12, width: "100%", maxWidth: 620, alignSelf: "center" }}>
              <Text variant="caption" weight="semibold" tone="primary" style={{ textTransform: "uppercase", letterSpacing: 1 }}>
                {i === 0 && user ? `Welcome, ${user.displayName.split(" ")[0]}` : `Step ${i + 1} of ${steps.length}`}
              </Text>
              <Text variant="display" accessibilityRole="header" style={{ fontSize: wide ? 44 : 34, lineHeight: wide ? 48 : 38 }}>
                {s.title}
              </Text>
              <Text muted style={wide ? { fontSize: 17, lineHeight: 26 } : { fontSize: 16, lineHeight: 23 }}>
                {s.text}
              </Text>
              {s.name === "lesson" && (
                <View style={{ paddingTop: 6 }}>
                  <LessonSounds />
                </View>
              )}
              {s.name === "path" && user && (
                <View style={{ paddingTop: 6 }}>
                  <LearningModeCards mode={user.learningMode} row={medium && !beside} />
                </View>
              )}
              {s.name === "leagues" && user && (
                <View style={{ paddingTop: 6 }}>
                  <LeagueJoin user={user} />
                </View>
              )}
            </View>
          </View>
        ))}
      </Animated.ScrollView>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: beside ? 40 : 24, paddingTop: 22, width: "100%", maxWidth: beside ? undefined : 620 + 48, alignSelf: "center", justifyContent: roomy ? "flex-end" : "flex-start" }} {...swipe.panHandlers}>
        {asks ? (
          <Button title="Not now" variant="outline" size="lg" style={roomy ? { minWidth: 130 } : { flex: 1 }} disabled={finish.isPending} onPress={() => finish.mutate(false)} />
        ) : (
          step > 0 && <Button title="Back" variant="outline" size="lg" style={roomy ? { minWidth: 130 } : { flex: 1 }} disabled={finish.isPending} onPress={() => go(step - 1)} />
        )}
        <Button
          title={asks ? "Turn on reminders" : last ? "Start learning" : "Next"}
          icon={asks ? "bell.badge.fill" : undefined}
          iconRight={last ? undefined : "arrow.right"}
          size="lg"
          style={roomy ? { minWidth: 220 } : { flex: 2 }}
          loading={finish.isPending}
          onPress={() => (last ? finish.mutate(asks) : go(step + 1))}
        />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background, flexDirection: beside ? "row" : "column", paddingBottom: beside ? 0 : Math.max(insets.bottom, 16) + 4 }}>
      {beside ? (
        <>
          <View style={{ width: 460, paddingLeft: insets.left, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 24) }}>{words}</View>
          {stage}
        </>
      ) : (
        <>
          {stage}
          {words}
        </>
      )}
      {!last && (
        <Pressable
          onPress={() => finish.mutate(false)}
          disabled={finish.isPending}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Skip the tour"
          style={({ pressed }) => ({ position: "absolute", top: insets.top + (wide ? 16 : 8), right: insets.right + 16, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: alpha(c.card, 0.8), borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="small" weight="medium">
            Skip
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** The swipe's position in pages, as a shared value the dots and pictures follow. */
function usePosition(x: SharedValue<number>, page: number) {
  return useMemo(() => ({ x, page }), [x, page]);
}
type Position = ReturnType<typeof usePosition>;

/**
 * The picture side: each step's screen in a device, running off the bottom of a
 * wash of the brand's colours. Every picture is mounted from the start, and
 * fades in as its page is swiped to.
 */
function Stage({ steps, position, tablet, beside, topInset, handlers }: { steps: Step[]; position: Position; tablet: boolean; beside: boolean; topInset: number; handlers: object }) {
  const { c, scheme } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const kind = tablet ? "ipad" : "iphone";
  // A phone stands in the middle; an iPad fills the width, less a margin.
  const top = topInset + (tablet ? (beside ? 48 : 36) : 14);
  const deviceWidth = tablet ? Math.min(size.width - (beside ? 96 : 120), 900) : Math.min(size.width * 0.64, Math.max(200, (size.height - top) * 0.9), 300);
  return (
    <View style={{ flex: 1, flexShrink: 1, minHeight: 0, overflow: "hidden", backgroundColor: c.muted }} onLayout={(e) => setSize(e.nativeEvent.layout)} {...handlers} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={[alpha(c.primary, scheme === "dark" ? 0.34 : 0.3), alpha(c.chart5, 0.14), alpha(c.chart2, scheme === "dark" ? 0.26 : 0.3)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
      {size.width > 0 &&
        steps.map((s, i) => (
          <Picture key={s.name} index={i} position={position}>
            <Device tablet={tablet} width={deviceWidth} top={top}>
              <Image source={PICTURES[kind][s.name][scheme]} contentFit="cover" contentPosition="top" priority={i === 0 ? "high" : "normal"} style={{ width: "100%", aspectRatio: ASPECT[kind] }} />
            </Device>
          </Picture>
        ))}
    </View>
  );
}

function Picture({ index, position, children }: { index: number; position: Position; children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const at = position.page > 0 ? position.x.value / position.page - index : -index;
    const away = Math.min(Math.abs(at), 1);
    return {
      opacity: interpolate(away, [0, 0.9], [1, 0], Extrapolation.CLAMP),
      transform: reduceMotion ? [] : [{ translateY: away * 18 }, { scale: 1 - away * 0.03 }],
    };
  });
  return <Animated.View style={[{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center" }, style]}>{children}</Animated.View>;
}

/** An iPhone or iPad drawn around a screen: a dark bezel with continuous corners. */
function Device({ tablet, width, top, children }: { tablet: boolean; width: number; top: number; children: React.ReactNode }) {
  const bezel = tablet ? 11 : 7;
  const corner = tablet ? 30 : width * 0.15;
  return (
    <View
      style={{
        position: "absolute",
        top,
        width,
        padding: bezel,
        borderRadius: corner,
        borderCurve: "continuous",
        backgroundColor: "#16161d",
        boxShadow: "0 18px 50px rgba(30, 27, 75, 0.35)",
      }}
    >
      <View style={{ borderRadius: corner - bezel, borderCurve: "continuous", overflow: "hidden" }}>{children}</View>
      {/* The Dynamic Island, which a simulator capture leaves out. */}
      {!tablet && <View style={{ position: "absolute", top: bezel + width * 0.026, alignSelf: "center", width: width * 0.27, height: width * 0.078, borderRadius: 999, backgroundColor: "#000" }} />}
    </View>
  );
}

function Dot({ index, position }: { index: number; position: Position }) {
  const { c } = useTheme();
  const style = useAnimatedStyle(() => {
    const at = position.page > 0 ? position.x.value / position.page : 0;
    const near = 1 - Math.min(Math.abs(at - index), 1);
    return { width: 7 + near * 21, opacity: at > index ? 0.45 + near * 0.55 : 1, backgroundColor: at > index - 0.5 ? c.primary : c.border };
  });
  return <Animated.View style={[{ height: 7, borderRadius: 4 }, style]} />;
}

/** The sounds practice makes when an answer is checked: on unless switched off here or in Settings, on this device. */
function LessonSounds() {
  const { c } = useTheme();
  const on = useSoundEffects();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.xl, borderCurve: "continuous", borderWidth: 2, borderColor: on ? c.primary : c.border, backgroundColor: on ? alpha(c.primary, 0.07) : c.card }}>
      <View style={{ width: 38, height: 38, borderRadius: 11, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: on ? alpha(c.chart2, 0.16) : c.muted }}>
        <Icon name={on ? "speaker.wave.2.fill" : "speaker.slash.fill"} size={18} color={on ? c.chart2 : c.mutedForeground} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="semibold">Lesson sounds</Text>
        <Text variant="small" muted>
          A chime for a right answer and a sound for a wrong one. Change this any time in Settings.
        </Text>
      </View>
      <Switch
        value={on}
        onValueChange={(next) => {
          setSoundEffectsEnabled(next);
          // Switched back on: play the chime, so it's clear what the switch is for.
          if (next) playSound("correct");
        }}
        trackColor={{ true: c.primary }}
        accessibilityLabel="Lesson sounds"
      />
    </View>
  );
}

function LeagueJoin({ user }: { user: User }) {
  const { c } = useTheme();
  const optIn = useLeagueOptIn();
  const on = optIn.isPending ? !!optIn.variables : user.leagueOptIn;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.xl, borderCurve: "continuous", borderWidth: 2, borderColor: on ? c.primary : c.border, backgroundColor: on ? alpha(c.primary, 0.07) : c.card }}>
      <View style={{ width: 38, height: 38, borderRadius: 11, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: alpha(c.chart3, 0.16) }}>
        <Icon name="trophy.fill" size={18} color={c.chart3} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight="semibold">Join the weekly leagues</Text>
        <Text variant="small" muted>
          As @{user.username}. Change this any time in Settings.
        </Text>
      </View>
      <Switch value={on} disabled={optIn.isPending} onValueChange={(v) => optIn.mutate(v)} trackColor={{ true: c.primary }} accessibilityLabel="Join the weekly leagues" />
    </View>
  );
}
