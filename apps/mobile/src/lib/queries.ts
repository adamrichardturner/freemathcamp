import { generateProblem, problemCheck, problemFromData, unlockedBy, unlockedLessons, type ExerciseRef, type IssuedProblem, type ProblemData } from "@fmc/curriculum";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  ApiError,
  api,
  session,
  type AccountSettings,
  type Analytics,
  type AppNotification,
  type CompletedToday,
  type CourseProgress,
  type Dashboard,
  type ExerciseDetail,
  type League,
  type NotificationCounts,
  type NotificationFilter,
  type NotificationPage,
  type PracticeItem,
  type PracticeMode,
  type Recommendation,
  type SessionSummary,
  type SignedIn,
  type User,
} from "./api";
import { COURSE_ID, graph } from "./course";
import { unregisterPush } from "./push";
import { toast } from "./toast";

/** The same query keys and hooks as the web app (apps/web/src/hooks/queries.ts). */
export const keys = {
  me: ["me"] as const,
  providers: ["providers"] as const,
  progress: ["progress", COURSE_ID] as const,
  dashboard: ["dashboard", COURSE_ID] as const,
  analytics: ["analytics", COURSE_ID] as const,
  exercise: (id: string) => ["exercise", COURSE_ID, id] as const,
  settings: ["settings"] as const,
  league: ["league"] as const,
  notifications: ["notifications"] as const,
  counts: ["notifications", "counts"] as const,
  notificationList: (filter: NotificationFilter) => ["notifications", "list", filter] as const,
  problem: (sessionId: string | undefined, index: number | undefined) => ["practice-problem", sessionId, index] as const,
};

/**
 * The problem to show for a practice item, or null until there is one.
 *
 * It is built here from the item's seed, as the API builds it to mark the answer. The two
 * only agree while this app and the API hold the same curriculum, and an app that has not
 * been updated since a lesson's questions changed does not. So the item carries a check of
 * the API's problem: when ours checks differently, the API's problem is fetched and shown in
 * its place. `served` is that problem as data, for the web views that draw it.
 */
export const usePracticeProblem = (ref: ExerciseRef, sessionId: string | undefined, item: PracticeItem | null): { problem: IssuedProblem | null; served?: ProblemData } => {
  const own = useMemo(() => (item ? generateProblem(ref, item.seed, item.level) : null), [item, ref]);
  const differs = useMemo(() => !!own && !!item?.check && problemCheck(own) !== item.check, [own, item]);
  const query = useQuery({
    queryKey: keys.problem(sessionId, item?.index),
    queryFn: () => api.get<{ problem: ProblemData }>(`/practice/${sessionId}/items/${item!.index}`),
    enabled: differs && !!sessionId,
    // The problem for an item never changes, and asking again once it's answered is refused.
    staleTime: Infinity,
    retry: 2,
  });
  const theirs = useMemo(() => (query.data ? problemFromData(query.data.problem) : null), [query.data]);
  const failed = differs && query.isError;
  useEffect(() => {
    if (failed) toast.error(null, "Couldn't load this question. Check your connection.");
  }, [failed]);
  return differs ? { problem: theirs, served: query.data?.problem } : { problem: own };
};

/**
 * Swaps whose data the cache holds: drops every learner query except the
 * session itself, which screens stay subscribed to (clearing it outright would
 * strand them), then sets the new user or null.
 */
export const switchUser = (qc: QueryClient, user: User | null) => {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== keys.me[0] });
  qc.setQueryData(keys.me, user);
};

/** The signed-in user, or null. Without a stored token there's nothing to ask the API. */
export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: async () => ((await session.load()) ? api.get<{ user: User | null }>("/auth/me").then((r) => r.user) : null),
    staleTime: 60_000,
    // Opened from a notification, the app can be up before the phone's connection is. Whatever iOS
    // says about the connection, the account gets two more quick tries before the app says it can't get through.
    retry: (count, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && count < 2,
    retryDelay: (count) => (count === 0 ? 600 : 1_500),
  });

export const useSession = () => {
  const me = useMe();
  const user = me.data ?? null;
  // Learner data (progress, practice) is only available once the email is confirmed.
  return { user, ready: !me.isPending, verified: !!user?.emailVerified };
};

/**
 * For the root layout: a session is stored on this phone, but the API couldn't
 * be asked whose it is (no connection, or our servers are down). That is not
 * the same as being signed out, so the app must not show the welcome screen.
 * A session the API refuses (401) is cleared by the unauthorized handler instead.
 */
export const useSessionUnknown = () => {
  const me = useMe();
  const failed = me.isError && me.data === undefined && !(me.error instanceof ApiError && me.error.status === 401);
  return { failed, known: me.isSuccess, checking: me.isFetching, retry: () => void me.refetch() };
};

/** Which lessons the learner can open: in order in Path mode, all of them in Audit mode. */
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
    known: !verified || !!data,
    isLocked: (id: string) => !!open && !open.has(id),
    lockedBy: (id: string) => unlockedBy(graph, id)?.exercise,
  };
};

export const useProviders = () =>
  useQuery({ queryKey: keys.providers, queryFn: () => api.get<{ google: boolean; apple: boolean; password: boolean }>("/auth/providers"), staleTime: Infinity });

export const useAccountSettings = () => useQuery({ queryKey: keys.settings, queryFn: () => api.get<AccountSettings>("/me/settings") });

export const useCourseProgress = (enabled = true) =>
  useQuery({ queryKey: keys.progress, queryFn: () => api.get<CourseProgress>(`/courses/${COURSE_ID}/progress`), enabled });

/**
 * The Learn tab is where a learner lands after a session, a link or a break, so it never
 * settles for what's cached: it asks again whenever the screen is first shown, the app
 * comes back to the foreground or the connection returns. (Coming back to the tab from a
 * lesson or a session is `useRefreshOnFocus`.)
 */
export const useDashboard = (enabled = true) =>
  useQuery({
    queryKey: keys.dashboard,
    queryFn: () => api.get<Dashboard>(`/courses/${COURSE_ID}/dashboard`),
    enabled,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });

export const useAnalytics = (enabled = true) =>
  useQuery({ queryKey: keys.analytics, queryFn: () => api.get<Analytics>(`/courses/${COURSE_ID}/analytics`), enabled });

export const useExerciseDetail = (id: string, enabled = true) =>
  useQuery({ queryKey: keys.exercise(id), queryFn: () => api.get<ExerciseDetail>(`/courses/${COURSE_ID}/exercises/${id}`), enabled });

export const useLeague = (enabled = true) => useQuery({ queryKey: keys.league, queryFn: () => api.get<League>("/leagues/me"), enabled });

/** Puts an updated user everywhere it's cached, and stays pending until settings agree. */
export const useApplyUser = () => {
  const qc = useQueryClient();
  return (user: User) => {
    qc.setQueryData(keys.me, user);
    qc.setQueryData<AccountSettings>(keys.settings, (s) => s && { ...s, user });
    return qc.invalidateQueries({ queryKey: keys.settings });
  };
};

/** Stores a new session from any sign-in route and shows the signed-in app. */
export const useCompleteSignIn = () => {
  const qc = useQueryClient();
  return async (r: SignedIn) => {
    if (r.session) await session.set(r.session.token);
    switchUser(qc, r.user);
  };
};

export const usePreferences = () => {
  const applyUser = useApplyUser();
  return useMutation({
    mutationFn: (patch: Partial<{ dailyGoal: number; learningMode: "path" | "audit"; notifyReminders: boolean; notifyProgress: boolean; notifyEmailReminders: boolean; timezone: string }>) =>
      api.patch<{ user: User }>("/me/preferences", patch),
    onSuccess: ({ user }) => applyUser(user),
    onError: (e) => toast.error(e, "Couldn't save that setting."),
  });
};

export const useLeagueOptIn = () => {
  const qc = useQueryClient();
  const applyUser = useApplyUser();
  return useMutation({
    mutationFn: (optIn: boolean) => api.put<{ user: User }>("/me/league", { optIn }),
    onSuccess: async ({ user }) => {
      await Promise.all([applyUser(user), qc.invalidateQueries({ queryKey: keys.league })]);
      toast.success(user.leagueOptIn ? "You're in this week's league" : "You've left the leagues");
    },
    onError: (e) => toast.error(e, "Couldn't update your league setting."),
  });
};

/**
 * After practice the whole learner model changes; refresh every view of it. Pass
 * `dashboard: false` when the cache was just given the API's own new dashboard.
 */
export const useInvalidateLearner = () => {
  const qc = useQueryClient();
  return useCallback(
    ({ dashboard = true }: { dashboard?: boolean } = {}) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.league }),
        qc.invalidateQueries({ queryKey: keys.progress }),
        dashboard && qc.invalidateQueries({ queryKey: keys.dashboard }),
        qc.invalidateQueries({ queryKey: keys.analytics }),
        qc.invalidateQueries({ queryKey: ["exercise"] }),
        qc.invalidateQueries({ queryKey: keys.counts }),
      ]),
    [qc],
  );
};

/**
 * A practice session (learn, review or challenge) just finished. The API's answer
 * carries the dashboard with the session counted, so it goes straight into the cache:
 * the plan, today's count and the "done for today" state are right the moment the
 * Learn tab is back in view, with nothing from before the session shown first.
 * Everything else is fetched again. (An API from before that was added sends no
 * dashboard: then the lesson is ticked off here, as the API will, while the fresh
 * dashboard is on its way.)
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
 * Refreshes learner data each time a tab comes back into view (after a lesson,
 * a practice session or anything else pushed over it), without cutting short a
 * refresh that's already under way. The first focus is the mount, which fetches anyway.
 */
export const useRefreshOnFocus = (...queryKeys: QueryKey[]) => {
  const qc = useQueryClient();
  const first = useRef(true);
  const id = JSON.stringify(queryKeys);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      for (const queryKey of JSON.parse(id) as QueryKey[]) void qc.invalidateQueries({ queryKey }, { cancelRefetch: false });
    }, [qc, id]),
  );
};

/** Forgets the session on this device; the API ends it too when it can be reached. */
export const useSignOut = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await unregisterPush().catch(() => {});
      await api.post("/auth/logout").catch(() => {});
      await session.set(null);
    },
    onSettled: () => switchUser(qc, null),
  });
};

/* ---- Notifications ---- */

export const useNotificationCounts = () => {
  const { user } = useSession();
  return useQuery({ queryKey: keys.counts, queryFn: () => api.get<NotificationCounts>("/me/notifications/counts"), enabled: !!user, refetchInterval: 60_000, staleTime: 10_000 });
};

export const useNotifications = (filter: NotificationFilter) =>
  useInfiniteQuery({
    queryKey: keys.notificationList(filter),
    queryFn: ({ pageParam }) => api.get<NotificationPage>(`/me/notifications?filter=${filter}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

/** Applies a change to every cached list, so a notification updates everywhere at once. */
const useUpdateLists = () => {
  const qc = useQueryClient();
  return (f: (n: AppNotification) => AppNotification | null) =>
    qc.setQueriesData<InfiniteData<NotificationPage>>({ queryKey: ["notifications", "list"] }, (data) =>
      data && { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map(f).filter((n): n is AppNotification => !!n) })) },
    );
};

export const useNotificationActions = () => {
  const qc = useQueryClient();
  const update = useUpdateLists();
  const refresh = () => qc.invalidateQueries({ queryKey: keys.notifications });
  return {
    markRead: useMutation({
      mutationFn: ({ id, read }: { id: string; read: boolean }) => api.patch(`/me/notifications/${id}`, { read }),
      onMutate: ({ id, read }) => update((n) => (n.id === id ? { ...n, read, seen: true } : n)),
      onSettled: refresh,
    }),
    keep: useMutation({
      mutationFn: ({ id, kept }: { id: string; kept: boolean }) => api.patch(`/me/notifications/${id}`, { kept }),
      onMutate: ({ id, kept }) => update((n) => (n.id === id ? { ...n, kept } : n)),
      onSettled: refresh,
    }),
    dismiss: useMutation({
      mutationFn: (id: string) => api.delete(`/me/notifications/${id}`),
      onMutate: (id) => update((n) => (n.id === id ? null : n)),
      onSettled: refresh,
    }),
    readAll: useMutation({ mutationFn: () => api.post("/me/notifications/read-all"), onSettled: refresh }),
    seen: useMutation({ mutationFn: () => api.post<NotificationCounts>("/me/notifications/seen"), onSuccess: (c) => qc.setQueryData(keys.counts, c) }),
  };
};
