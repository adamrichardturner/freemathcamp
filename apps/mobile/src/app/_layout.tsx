import { QueryClient, QueryClientProvider, focusManager, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, usePathname, type ErrorBoundaryProps, type Href } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Appearance, Linking, LogBox, Pressable, Text, View, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ConnectionScreen } from "@/components/connection";
import { Toaster } from "@/components/toaster";
import { markInput, useActivityTracker, useTimezoneSync } from "@/lib/activity";
import { ApiError, api, session, setUnauthorizedHandler, type User } from "@/lib/api";
import { loadAppearance } from "@/lib/appearance";
import { breadcrumbs, reportError, startCrashReporting } from "@/lib/crash-reports";
import { linkTarget, pendingLink } from "@/lib/links";
import { isOnline, useConnection } from "@/lib/network";
import { keys, switchUser, useApplyUser, useNotificationCounts, useSession, useSessionUnknown } from "@/lib/queries";
import { pushData, registerPush, setBadge, watchPushToken } from "@/lib/push";
import { withdrawRatingNotification } from "@/lib/review-request";
import { loadSoundEffects } from "@/lib/sound";
import { fonts, useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { tour, useTourShowing } from "@/lib/tour";

// First, so a crash anywhere after this, rendering included, is reported (see lib/crash-reports).
startCrashReporting();
void SplashScreen.preventAutoHideAsync();
// Expo's DOM wrapper sends props on its first render, before the native web view
// has registered, then again once the page is ready; the first send's failure is harmless.
LogBox.ignoreLogs(["Unable to find the 'DomWebView' view"]);
void loadAppearance().then((scheme) => scheme && Appearance.setColorScheme(scheme));
void loadSoundEffects();

// Signed out, the welcome screen sits under the sign-in and sign-up sheets.
export const unstable_settings = { anchor: "welcome" };

/** Screens shown before the learner's own: signed out, or still setting the account up. */
const BEFORE_HOME = new Set(["/welcome", "/sign-in", "/sign-up", "/forgot-password", "/setup", "/onboarding"]);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Requests always go out, and what failed is fetched again when the connection returns.
      // What iOS says about the connection (lib/network) only saves pointless retries.
      networkMode: "always",
      refetchOnReconnect: true,
      retry: (count, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && isOnline() && count < 2,
    },
    // Offline, a save fails and says so there and then, rather than waiting unseen for a connection.
    mutations: { networkMode: "always" },
  },
});

// React Query refetches when the app returns to the foreground, as the web does on window focus.
AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));

/**
 * Shown instead of closing the app when a screen throws while rendering: the
 * error is reported, and the learner can try again or start from the home tab.
 * Kept free of the app's providers, since one of them may be what failed.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === "dark";
  useEffect(() => reportError("render", error), [error]);
  const fg = dark ? "#f4f5fb" : "#131726";
  const button = { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12, alignItems: "center" } as const;
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 16, backgroundColor: dark ? "#0a0b15" : "#fbfcff" }}>
      <Text style={{ fontSize: 28, fontWeight: "600", color: fg }}>Something went wrong</Text>
      <Text style={{ fontSize: 16, lineHeight: 23, color: dark ? "#a3a8bb" : "#5d6375" }}>
        That screen hit a problem and couldn&apos;t open. We&apos;ve been sent the details. Your progress is safe.
      </Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={{ ...button, backgroundColor: "#524ce3" }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: "#ffffff" }}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace("/")} style={button}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: "#524ce3" }}>Go to Learn</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function App() {
  const { c, scheme } = useTheme();
  const qc = useQueryClient();
  const { user, ready, verified } = useSession();
  const signedIn = !!user;
  const learner = signedIn && verified && !!user.username;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  /*
   * With a session stored but no answer from the API, we can't tell who is
   * signed in: say so (ConnectionScreen) over the signed-out screens, which
   * would look like being signed out. It stays up while a retry is in flight,
   * when the query is briefly "loading" again, and for a moment after the
   * account loads, while the learner's screens replace the signed-out ones beneath it.
   */
  const account = useSessionUnknown();
  const [unknown, setUnknown] = useState(false);
  if (account.failed && !unknown) setUnknown(true);
  useEffect(() => {
    if (!unknown || !account.known) return;
    const timer = setTimeout(() => setUnknown(false), 600);
    return () => clearTimeout(timer);
  }, [unknown, account.known]);
  // Each time that screen comes up we're told why (once we can be reached), with the link that opened the app.
  useEffect(() => {
    if (!unknown) return;
    const e = queryClient.getQueryState(keys.me)?.error;
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : undefined;
    reportError("js_error", new Error(`Couldn't load the account at launch: ${e instanceof Error ? e.message : "unknown"}`), {
      during: "loading the account",
      status: e instanceof ApiError ? e.status : undefined,
      cause,
      phoneOnline: isOnline(),
    });
  }, [unknown]);

  // Losing the connection mid-session, and getting it back, is said once in passing.
  const connection = useConnection();
  const toldOffline = useRef(false);
  useEffect(() => {
    if (connection === "offline") {
      // Moving between Wi-Fi and mobile data drops the connection for a moment: wait that out.
      const timer = setTimeout(() => {
        toldOffline.current = true;
        if (!unknown) toast.info("No internet connection.", "offline");
      }, 1500);
      return () => clearTimeout(timer);
    }
    if (connection === "online" && toldOffline.current) {
      toldOffline.current = false;
      toast.success("You're back online.");
    }
  }, [connection, unknown]);

  // An expired or revoked session sends the app back to sign-in.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void session.set(null).then(() => switchUser(qc, null));
    });
    return () => setUnauthorizedHandler(null);
  }, [qc]);

  // Build 50 lined up a notification asking for a rating; the app asks with Apple's prompt now (lib/review-request).
  useEffect(() => void withdrawRatingNotification().catch(() => {}), []);

  // Push: register this device once signed in (without asking; the welcome step and Settings ask).
  useEffect(() => {
    if (!learner) return;
    void registerPush({ ask: false }).catch(() => {});
    const sub = watchPushToken();
    return () => sub.remove();
  }, [learner]);

  /*
   * Links and tapped notifications that arrive before the learner's screens are
   * up wait until they are. At launch the app shows the signed-out screens for a
   * moment, then swaps them for the learner's once the session is known; a
   * screen opened during that swap is thrown away by it (and two screens opening
   * at once is the kind of thing UIKit crashes on). The welcome tour opens over
   * the home tab the same way, so they wait for that to close too.
   */
  const pathname = usePathname();
  const tourShowing = useTourShowing();
  const settled = learner && !tour.due(user) && !tourShowing && !BEFORE_HOME.has(pathname);
  // The swap's own transition gets a moment to finish before the next one starts.
  const [rested, setRested] = useState(false);
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setRested(true), 300);
    return () => {
      clearTimeout(timer);
      setRested(false);
    };
  }, [settled]);
  const home = settled && rested;

  // Opening a push marks it read and goes where it points: a screen here, or out of the app (to the App Store, say).
  const openedPush = useRef<string | null>(null);
  useEffect(() => {
    if (!home) return;
    const open = (r: Notifications.NotificationResponse | null) => {
      // The last response stays available for the whole launch: act on each once.
      if (!r || openedPush.current === r.notification.request.identifier) return;
      openedPush.current = r.notification.request.identifier;
      // A push we can't read must not take the screen down with it: report it and stay put.
      try {
        const { id, href } = pushData(r);
        if (id) void api.patch(`/me/notifications/${id}`, { read: true }).then(() => qc.invalidateQueries({ queryKey: keys.notifications })).catch(() => {});
        const target = linkTarget(href);
        if ("url" in target) void Linking.openURL(target.url).catch((e) => reportError("js_error", e, { during: "opening a push's link" }));
        else router.push(target.screen);
      } catch (e) {
        reportError("js_error", e, { during: "opening a push" });
      }
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [home, qc]);
  useEffect(() => {
    if (!learner) return;
    const received = Notifications.addNotificationReceivedListener(() => void qc.invalidateQueries({ queryKey: keys.notifications }));
    return () => received.remove();
  }, [learner, qc]);

  // A link that opened the app from cold (see +native-intent) goes on top of the home tab.
  useEffect(() => {
    if (!home) return;
    const path = pendingLink.take();
    if (path) router.push(path as Href);
  }, [home]);

  // The screen on show, for crash reports.
  useEffect(() => void breadcrumbs.route(pathname), [pathname]);

  useActivityTracker(learner ? user : null);
  const applyUser = useApplyUser();
  const syncZone = useCallback(
    (timezone: string) => void api.patch<{ user: User }>("/me/preferences", { timezone }).then((r) => applyUser(r.user)).catch(() => {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useTimezoneSync(learner ? user : null, syncZone);

  const counts = useNotificationCounts();
  useEffect(() => {
    if (counts.data) void setBadge(counts.data.unread);
  }, [counts.data]);

  const navTheme = scheme === "dark" ? DarkTheme : DefaultTheme;
  return (
    <View style={{ flex: 1 }} onTouchStart={markInput}>
    <ThemeProvider value={{ ...navTheme, colors: { ...navTheme.colors, primary: c.primary, background: c.background, card: c.card, text: c.foreground, border: c.border, notification: c.danger } }}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerTintColor: c.primary,
          headerTitleStyle: { fontFamily: fonts.semibold, color: c.foreground },
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ presentation: "modal", headerShown: false }} />
          <Stack.Screen name="sign-up" options={{ presentation: "modal", headerShown: false }} />
          <Stack.Screen name="forgot-password" options={{ presentation: "modal", headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !learner}>
          <Stack.Screen name="setup" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Screen name="verify-email" options={{ headerShown: false }} />
        <Stack.Protected guard={learner}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="lesson/[id]" options={{ title: "", headerTransparent: true, headerBlurEffect: scheme === "dark" ? "systemChromeMaterialDark" : "systemChromeMaterial" }} />
          <Stack.Screen name="practice/[id]" options={{ presentation: "fullScreenModal", headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="article/[slug]" options={{ title: "", headerTransparent: true, headerBlurEffect: scheme === "dark" ? "systemChromeMaterialDark" : "systemChromeMaterial" }} />
          <Stack.Screen name="notifications" options={{ title: "Notifications", presentation: "modal" }} />
          <Stack.Screen name="onboarding" options={{ presentation: "fullScreenModal", headerShown: false }} />
        </Stack.Protected>
      </Stack>
      {unknown && <ConnectionScreen onRetry={account.retry} retrying={account.checking || account.known} />}
      <Toaster />
    </ThemeProvider>
    </View>
  );
}
