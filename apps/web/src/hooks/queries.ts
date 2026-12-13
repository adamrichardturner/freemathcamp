"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { generateProblem, problemCheck, problemFromData, unlockedBy, unlockedLessons, type ExerciseRef, type IssuedProblem, type ProblemData } from "@fmc/curriculum";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  api,
  ApiError,
  type AccountSettings,
  type Analytics,
  type CompletedToday,
  type CourseProgress,
  type Dashboard,
  type ExerciseDetail,
  type League,
  type PracticeItem,
  type PracticeMode,
  type Recommendation,
  type SessionSummary,
  type User,
} from "@/lib/api";
import { COURSE_ID, graph } from "@/lib/course";
import { hardNavigate } from "@/lib/navigation";

export const keys = {
  me: ["me"] as const,
  providers: ["providers"] as const,
  progress: ["progress", COURSE_ID] as const,
  dashboard: ["dashboard", COURSE_ID] as const,
  analytics: ["analytics", COURSE_ID] as const,
  exercise: (id: string) => ["exercise", COURSE_ID, id] as const,
  settings: ["settings"] as const,
  league: ["league"] as const,
  problem: (sessionId: string | undefined, index: number | undefined) => ["practice-problem", sessionId, index] as const,
};

export const useMe = () =>
  useQuery({ queryKey: keys.me, queryFn: () => api.get<{ user: User | null }>("/auth/me").then((r) => r.user), staleTime: 60_000 });

const noopSubscribe = () => () => {};

/**
 * The signed-in user, safe to branch on during render. While hydrating it
 * reports the server's view (unknown) — sections stream in and hydrate at
 * different times, so reading the live cache there would mismatch the HTML.
 */
export const useSession = () => {
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const me = useMe();
  const user = hydrated ? (me.data ?? null) : null;
  // Learner data (progress, practice) is only available once the email is confirmed.
  return { user, ready: hydrated && !me.isPending, verified: !!user?.emailVerified };
};

/**
 * Which lessons the learner can open. Path mode opens them in order; audit mode
 * (and signed-out browsing) opens everything. Until progress loads nothing is
 * shown as locked, so links never flash a lock that isn't real.
 */
export const useLessonAccess = () => {
  const { user, verified } = useSession();
  const { data } = useCourseProgress(verified);
  const mode = user?.learningMode ?? "path";
  const open = useMemo(() => {
    if (!verified || !data || mode === "audit") return null;
    const byId = new Map(data.exercises.map((e) => [e.exerciseId, e]));
    return unlockedLessons(graph, mode, (id) => byId.get(id));
  }, [verified, data, mode]);
  return {
    mode,
    /** Whether the switch between modes can be shown (it needs a verified account to save). */
    canChooseMode: verified,
    /** False while a signed-in learner's progress is still loading, i.e. locks aren't known yet. */
    known: !verified || !!data,
    isLocked: (id: string) => !!open && !open.has(id),
    lockedBy: (id: string) => unlockedBy(graph, id)?.exercise,
  };
};

export const useAccountSettings = () => useQuery({ queryKey: keys.settings, queryFn: () => api.get<AccountSettings>("/me/settings") });

export const useProviders = () =>
  useQuery({ queryKey: keys.providers, queryFn: () => api.get<{ google: boolean; password: boolean }>("/auth/providers"), staleTime: Infinity });

/**
 * A learner's progress changes wherever they practise: this tab, another tab, the iOS app.
 * Coming back to the window asks again for anything older than a few seconds, so a page
 * left open never keeps showing where things stood before.
 */
const LEARNER = { refetchOnWindowFocus: true } as const;

/**
 * For the dashboard itself, which is where a learner lands after a session, a redirect or a
 * break. It never settles for what's cached: it asks again every time it comes into view
 * (a first visit, or a page Next.js kept in the background being shown again), every time
 * the window is looked at again and whenever the connection returns.
 */
const ALWAYS_FRESH = { refetchOnMount: "always", refetchOnWindowFocus: "always", refetchOnReconnect: "always" } as const;

/** `fresh` is for the dashboard's own copy: see ALWAYS_FRESH. */
export const useCourseProgress = (enabled = true, fresh = false) =>
  useQuery({ queryKey: keys.progress, queryFn: () => api.get<CourseProgress>(`/courses/${COURSE_ID}/progress`), enabled, ...(fresh ? ALWAYS_FRESH : LEARNER) });

export const useDashboard = (enabled = true) =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>(`/courses/${COURSE_ID}/dashboard`), enabled, ...ALWAYS_FRESH });

export const useAnalytics = (enabled = true) =>
  useQuery({ queryKey: keys.analytics, queryFn: () => api.get<Analytics>(`/courses/${COURSE_ID}/analytics`), enabled, ...LEARNER });

export const useExerciseDetail = (id: string, enabled = true) =>
  useQuery({ queryKey: keys.exercise(id), queryFn: () => api.get<ExerciseDetail>(`/courses/${COURSE_ID}/exercises/${id}`), enabled, ...LEARNER });

/** `fresh` is for the dashboard's league card: see ALWAYS_FRESH. */
export const useLeague = (enabled = true, fresh = false) =>
  useQuery({ queryKey: keys.league, queryFn: () => api.get<League>("/leagues/me"), enabled, ...(fresh ? ALWAYS_FRESH : LEARNER) });

/**
 * Puts an updated user everywhere it's cached (the session and the settings page),
 * then refetches settings. Return or await it from `onSuccess` so the mutation stays
 * pending until every view agrees, and controls never flash the old value.
 */
export const useApplyUser = () => {
  const qc = useQueryClient();
  return (user: User) => {
    qc.setQueryData(keys.me, user);
    qc.setQueryData<AccountSettings>(keys.settings, (s) => s && { ...s, user });
    return qc.invalidateQueries({ queryKey: keys.settings });
  };
};

/** Joins or leaves leagues, keeping the user and the league view in step wherever the switch is. */
export const useLeagueOptIn = () => {
  const qc = useQueryClient();
  const applyUser = useApplyUser();
  return useMutation({
    mutationFn: (optIn: boolean) => api.put<{ user: User }>("/me/league", { optIn }),
    // Pending until the league has refetched, so the switch doesn't flick back to the old state.
    onSuccess: async ({ user }) => {
      await Promise.all([applyUser(user), qc.invalidateQueries({ queryKey: keys.league })]);
      toast.success(user.leagueOptIn ? "You're in this week's league" : "You've left the leagues");
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Couldn't update your league setting."),
  });
};

/**
 * After practice the whole learner model changes; refresh every view of it. What the
 * dashboard shows is fetched again there and then, even while it's out of view, so it is
 * already up to date when the learner goes back to it. Pass `dashboard: false` when the
 * cache was just given the API's own new dashboard.
 */
/**
 * The problem to show for a practice item, or null until there is one.
 *
 * It is built here from the item's seed, as the API builds it to mark the answer. The two
 * only agree while this page and the API hold the same curriculum, and a page left open
 * across a deploy does not. So the item carries a check of the API's problem: when ours
 * checks differently, the API's problem is fetched and shown in its place.
 */
export const usePracticeProblem = (ref: ExerciseRef, sessionId: string | undefined, item: PracticeItem | null): IssuedProblem | null => {
  const own = useMemo(() => (item ? generateProblem(ref, item.seed, item.level) : null), [item, ref]);
  const differs = useMemo(() => !!own && !!item?.check && problemCheck(own) !== item.check, [own, item]);
  const served = useQuery({
    queryKey: keys.problem(sessionId, item?.index),
    queryFn: ({ signal }) => api.get<{ problem: ProblemData }>(`/practice/${sessionId}/items/${item!.index}`, { signal }),
    enabled: differs && !!sessionId,
    // The problem for an item never changes, and asking again once it's answered is refused.
    staleTime: Infinity,
    retry: 2,
  });
  const theirs = useMemo(() => (served.data ? problemFromData(served.data.problem) : null), [served.data]);
  const failed = differs && served.isError;
  useEffect(() => {
    if (failed) toast.error("Couldn't load this question. Check your connection.", { id: "practice-problem" });
  }, [failed]);
  return differs ? theirs : own;
};

export const useInvalidateLearner = () => {
  const qc = useQueryClient();
  return useCallback(
    ({ dashboard = true }: { dashboard?: boolean } = {}) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.league, refetchType: "all" }),
        qc.invalidateQueries({ queryKey: keys.progress, refetchType: "all" }),
        dashboard && qc.invalidateQueries({ queryKey: keys.dashboard, refetchType: "all" }),
        qc.invalidateQueries({ queryKey: keys.analytics }),
        qc.invalidateQueries({ queryKey: ["exercise"] }),
      ]),
    [qc],
  );
};

/**
 * A practice session (learn, review or challenge) just finished. The API's answer carries
 * the dashboard with the session counted, so it goes straight into the cache: the plan,
 * today's count and the "done for today" state are right the moment the learner goes back,
 * with nothing from before the session shown first. Everything else is fetched again.
 * (An API from before that was added sends no dashboard: then the lesson is ticked off
 * here, as the API will, while the fresh dashboard is on its way.)
 */
export const useSessionCompleted = () => {
  const qc = useQueryClient();
  const invalidate = useInvalidateLearner();
  return async (s: SessionSummary, mode: PracticeMode) => {
    if (s.dashboard) {
      // A dashboard request sent before the session was saved would put the old plan back
      // when it lands, so it is dropped first.
      await qc.cancelQueries({ queryKey: keys.dashboard });
      qc.setQueryData<Dashboard>(keys.dashboard, s.dashboard);
      return invalidate({ dashboard: false });
    }
    const id = s.exerciseId;
    const keep = (r: Recommendation | CompletedToday) => r.exerciseId !== id;
    qc.setQueryData<Dashboard>(keys.dashboard, (d) => {
      if (!d) return d;
      const completed: CompletedToday = { exerciseId: id, mode, mastery: s.mastery.after, completedAt: new Date().toISOString() };
      return {
        ...d,
        queues: Object.fromEntries(Object.entries(d.queues).map(([k, v]) => [k, v.filter(keep)])) as Dashboard["queues"],
        day: { ...d.day, today: d.day.today.filter(keep), upcoming: d.day.upcoming.filter(keep), completed: [completed, ...d.day.completed.filter(keep)] },
      };
    });
    return invalidate();
  };
};

/**
 * Signs out with a full page load so no cached learner data lingers.
 * `busy` stays true from the click until the browser leaves the page.
 */
export const useLogout = () => {
  const logout = useMutation({
    mutationFn: () => api.post("/auth/logout"),
    onSuccess: () => hardNavigate("/"),
  });
  return { ...logout, busy: logout.isPending || logout.isSuccess };
};
