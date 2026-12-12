import { LinearGradient as Wash } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import { useConnection, type Connection } from "@/lib/network";
import { alpha, radius, useTheme } from "@/lib/theme";
import { Button, Empty, Icon, Text } from "./ui";

/*
 * What the learner sees when the app can't get through: the illustration, a
 * full screen for launch (when we can't even tell who is signed in) and a card
 * for a screen whose content didn't load.
 */

const INDIGO = "#5b4be0";
const ROSE = "#d9547a";
const NAVY = "#1b1d4d";
const AMBER = "#ffc857";
const W = 320;
const H = 220;
const SPARKLE = "M0 -18 C2 -6 6 -2 18 0 C6 2 2 6 0 18 C-2 6 -6 2 -18 0 C-6 -2 -2 -6 0 -18Z";

/** One band of the Wi-Fi fan: a quarter circle of radius r above the dot at (0, 22). */
const band = (r: number) => {
  const k = (r * Math.SQRT1_2).toFixed(2);
  const y = (22 - r * Math.SQRT1_2).toFixed(2);
  return `M-${k} ${y} A${r} ${r} 0 0 1 ${k} ${y}`;
};

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** A band that lights up in turn, as if the phone were looking for a signal. */
function SearchingBand({ r, t, peak, rest }: { r: number; t: SharedValue<number>; peak: number; rest: number }) {
  const props = useAnimatedProps(() => ({
    strokeOpacity: interpolate(t.value, [peak - 0.22, peak, peak + 0.22], [rest, 0.95, rest], "clamp"),
  }));
  return <AnimatedPath d={band(r)} stroke={INDIGO} animatedProps={props} />;
}

/**
 * The no-connection illustration, drawn in the same family as the art in our
 * emails (brand gradient, graph paper, a curve): a Wi-Fi signal that fades out,
 * and a curve that turns to dots where the signal is lost. Drawn in code so it
 * needs no download, which is the one thing that can't happen here.
 */
export function NoConnectionArt({ width = 280 }: { width?: number }) {
  const still = useReducedMotion();
  const t = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1);
    lift.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [still, t, lift]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(lift.value, [0, 1], [3, -4]) * (width / W) }] }));
  const shadow = useAnimatedStyle(() => ({ opacity: interpolate(lift.value, [0, 1], [1, 0.6]), transform: [{ scaleX: interpolate(lift.value, [0, 1], [1, 0.86]) }] }));
  const size = { width, height: (width * H) / W };

  return (
    <View style={size} accessible accessibilityRole="image" accessibilityLabel="A Wi-Fi signal fading out">
      <Svg {...size} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="offline-bg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={INDIGO} />
            <Stop offset="1" stopColor={ROSE} />
          </LinearGradient>
          <RadialGradient id="offline-glow" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.36} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
          <ClipPath id="offline-card">
            <Rect width={W} height={H} rx={30} />
          </ClipPath>
        </Defs>
        <G clipPath="url(#offline-card)">
          <Rect width={W} height={H} fill="url(#offline-bg)" />
          <G stroke="#ffffff" strokeOpacity={0.08} strokeWidth={1}>
            {Array.from({ length: 15 }, (_, i) => (
              <Path key={`v${i}`} d={`M${(i + 1) * 20} 0 V${H}`} />
            ))}
            {Array.from({ length: 10 }, (_, i) => (
              <Path key={`h${i}`} d={`M0 ${(i + 1) * 20} H${W}`} />
            ))}
          </G>
          <Ellipse cx={160} cy={108} rx={140} ry={110} fill="url(#offline-glow)" />
          {/* The curve arrives solid and leaves as dots: the signal, lost on the way. */}
          <Path d="M-10 158 C 26 158, 44 62, 84 62" fill="none" stroke="#ffffff" strokeOpacity={0.34} strokeWidth={3} strokeLinecap="round" />
          <Path d="M236 62 C 276 62, 294 158, 330 158" fill="none" stroke="#ffffff" strokeOpacity={0.34} strokeWidth={3} strokeLinecap="round" strokeDasharray="0.1 9" />
          <G fill="#ffffff" fillOpacity={0.24} fontFamily="Georgia" fontStyle="italic" fontSize={22}>
            <SvgText x={30} y={46} rotation={-12} origin="30, 46">
              π
            </SvgText>
            <SvgText x={262} y={40} rotation={10} origin="262, 40">
              x²
            </SvgText>
            <SvgText x={40} y={196} rotation={8} origin="40, 196">
              √x
            </SvgText>
            <SvgText x={268} y={196} rotation={-8} origin="268, 196">
              ∑
            </SvgText>
          </G>
          <Path d={SPARKLE} transform="translate(70 96) scale(0.5)" fill="#ffffff" fillOpacity={0.9} />
          <Path d={SPARKLE} transform="translate(252 110) scale(0.36)" fill={AMBER} />
        </G>
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, shadow]}>
        <Svg {...size} viewBox={`0 0 ${W} ${H}`}>
          <Ellipse cx={160} cy={190} rx={50} ry={7} fill="#0b0a2a" fillOpacity={0.2} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, float]}>
        <Svg {...size} viewBox={`0 0 ${W} ${H}`}>
          <G transform="translate(160 106)">
            <Circle r={64} fill="#ffffff" />
            <G transform="translate(0 8)" fill="none" strokeLinecap="round" strokeWidth={10}>
              {still ? (
                <>
                  <Path d={band(58)} stroke={INDIGO} strokeOpacity={0.22} />
                  <Path d={band(39)} stroke={INDIGO} strokeOpacity={0.45} />
                </>
              ) : (
                <>
                  <SearchingBand r={58} t={t} peak={0.62} rest={0.2} />
                  <SearchingBand r={39} t={t} peak={0.4} rest={0.32} />
                </>
              )}
              <Path d={band(20)} stroke={INDIGO} />
              <Circle cx={0} cy={22} r={7} fill={INDIGO} stroke="none" />
            </G>
            <G transform="translate(46 44)">
              <Circle r={22} fill={AMBER} stroke="#ffffff" strokeWidth={5} />
              <Path d="M0 -10 V3" stroke={NAVY} strokeWidth={5.5} strokeLinecap="round" />
              <Circle cx={0} cy={11} r={3.2} fill={NAVY} />
            </G>
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

/** The words for each way of not getting through. */
const COPY: Record<Connection, { title: string; text: string }> = {
  offline: {
    title: "No internet connection",
    text: "Check your Wi-Fi or mobile data. We'll pick up where you left off as soon as you're back online.",
  },
  unreachable: {
    title: "Can't reach FreeMathCamp",
    text: "The connection dropped on the way, or our servers aren't answering. Check your connection and try again.",
  },
  online: {
    title: "We couldn't load this",
    text: "Something went wrong on our side. Your progress is safe, so please try again in a moment.",
  },
};

/** How long each automatic retry waits: soon at first, then at an easy pace for as long as the state is on screen. */
const RETRY_AFTER_MS = [3_000, 6_000, 12_000, 20_000];

/**
 * Tries again by itself while a didn't-load state is on screen. A phone just
 * out of a pocket opens the app a moment before its connection is back, and
 * that must not leave the learner in front of "Try again" with a working
 * connection. Paused while the app is in the background or a try is under way.
 */
function useAutoRetry(onRetry: (() => void) | undefined, busy = false) {
  const latest = useRef({ onRetry, busy });
  useEffect(() => {
    latest.current = { onRetry, busy };
  });
  const enabled = !!onRetry;
  useEffect(() => {
    if (!enabled) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        if (AppState.currentState === "active" && !latest.current.busy) latest.current.onRetry?.();
        attempt += 1;
        wait();
      }, RETRY_AFTER_MS[Math.min(attempt, RETRY_AFTER_MS.length - 1)]);
    };
    wait();
    return () => clearTimeout(timer);
  }, [enabled]);
}

/**
 * In place of a screen's content that didn't load: the illustration when the
 * connection is the reason, a plainer note when it's us. It keeps trying by
 * itself (`auto`), which suits anything safe to ask for twice.
 */
export function ConnectionError({ onRetry, retrying, auto = true }: { onRetry?: () => void; retrying?: boolean; auto?: boolean }) {
  const { c } = useTheme();
  const connection = useConnection();
  useAutoRetry(auto ? onRetry : undefined, retrying);
  const retry = onRetry && <Button title="Try again" icon="arrow.clockwise" variant="outline" size="sm" loading={retrying} onPress={onRetry} style={{ marginTop: 4 }} />;
  if (connection === "online")
    return (
      <Empty icon="icloud.slash" title="We couldn't load this" text="Something went wrong on our side or the connection dropped. Your progress is safe.">
        {retry}
      </Empty>
    );
  const copy = COPY[connection];
  return (
    <View accessibilityRole="alert" style={{ alignItems: "center", gap: 10, padding: 24, borderRadius: radius["2xl"], borderCurve: "continuous", borderWidth: 1, borderColor: c.border, backgroundColor: c.card }}>
      <NoConnectionArt width={232} />
      <Text variant="heading" style={{ textAlign: "center", marginTop: 8 }}>
        {copy.title}
      </Text>
      <Text variant="small" muted style={{ textAlign: "center", maxWidth: 320 }}>
        {copy.text}
      </Text>
      {retry}
    </View>
  );
}

/**
 * The whole screen, at launch: someone is signed in on this phone, but we can't
 * reach the API to load their account. Shown instead of the signed-out welcome
 * screen, which would look as though they had been signed out.
 */
export function ConnectionScreen({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  // Losing the connection is said at once. Any other change waits for a retry to fail: getting
  // the connection back sets one off, and when it works this screen lifts without changing its words.
  const live = useConnection();
  const [connection, setConnection] = useState(live);
  const [wasRetrying, setWasRetrying] = useState(retrying);
  if (wasRetrying !== retrying) {
    setWasRetrying(retrying);
    if (!retrying) setConnection(live);
  } else if (live === "offline" && connection !== "offline") setConnection("offline");
  const copy = connection === "online" ? { title: "We couldn't load your account", text: COPY.online.text } : COPY[connection];
  useAutoRetry(onRetry, retrying);
  // Held sideways there's no height for a stack, so the art sits beside the words.
  const sideBySide = height < 520 && width > height;
  const art = Math.min(sideBySide ? height * 0.62 : width - 72, 340);
  return (
    <Animated.View entering={FadeIn.duration(250)} exiting={FadeOut.duration(250)} accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
      <Wash colors={[alpha(c.primary, 0.2), alpha(c.chart2, 0.07), alpha(c.background, 0)]} locations={[0, 0.45, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 520 }} />
      <SafeAreaView style={{ flex: 1, flexDirection: sideBySide ? "row" : "column", alignItems: "center", justifyContent: "center", gap: sideBySide ? 40 : 28, padding: 28 }}>
        <NoConnectionArt width={art} />
        <View style={{ alignItems: sideBySide ? "flex-start" : "center", gap: 12, maxWidth: 380, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: alpha(c.card, 0.7), paddingHorizontal: 10, paddingVertical: 5 }}>
            <Icon name={connection === "offline" ? "wifi.slash" : "icloud.slash"} size={12} tone="warning" />
            <Text variant="caption" weight="medium">
              {connection === "offline" ? "You're offline" : "Not connected"}
            </Text>
          </View>
          <Text variant="display" accessibilityRole="header" style={{ fontSize: 34, lineHeight: 38, textAlign: sideBySide ? "left" : "center" }}>
            {copy.title}
          </Text>
          <Text muted style={{ textAlign: sideBySide ? "left" : "center" }}>
            {copy.text}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="checkmark.shield.fill" size={14} tone="success" />
            <Text variant="small" muted>
              You&apos;re still signed in, and your progress is safe.
            </Text>
          </View>
          <Button title="Try again" icon="arrow.clockwise" size="lg" loading={retrying} onPress={onRetry} style={{ alignSelf: "stretch", marginTop: 8, minWidth: 220 }} />
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}
