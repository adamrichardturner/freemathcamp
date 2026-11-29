/**
 * Notification preferences as the settings screens present them. Pure, so the
 * iOS app shares it (apps/mobile/src/lib/notification-prefs.ts).
 */
import type { NotificationPreferences, NotificationPreferencesPatch, NotificationTopic } from "./api";

export type TopicGroup = "progress" | "reminders";

/** What each topic covers, in the learner's words. `email: false` marks topics that are never emailed (see TOPICS in the API). */
export const TOPICS: { id: NotificationTopic; group: TopicGroup; title: string; description: string; email: boolean }[] = [
  { id: "lessons", group: "progress", title: "Lessons", description: "A lesson finished, unlocked or mastered.", email: false },
  { id: "milestones", group: "progress", title: "Milestones", description: "A whole unit mastered, course progress and problem-count milestones.", email: true },
  { id: "streaks", group: "progress", title: "Streaks & daily goal", description: "Streak milestones, and reaching your daily goal.", email: false },
  { id: "leagues", group: "progress", title: "League results", description: "Where you finished each week, and promotions.", email: true },
  { id: "nudges", group: "reminders", title: "Daily nudges", description: "Reviews due, a streak at risk, or nearly at your daily goal.", email: false },
  { id: "comeback", group: "reminders", title: "Come-back reminders", description: "A nudge to start your first lesson, or after a few days away.", email: true },
  { id: "weekly", group: "reminders", title: "Weekly summary", description: "Each Monday: what you solved and mastered last week.", email: true },
];

export const TOPIC_GROUPS: { id: TopicGroup; pref: "notifyProgress" | "notifyReminders"; title: string; description: string }[] = [
  { id: "progress", pref: "notifyProgress", title: "Progress & achievements", description: "Celebrating what you've learned." },
  { id: "reminders", pref: "notifyReminders", title: "Practice reminders", description: "At most one a day, inside your reminder hours." },
];

export const DEFAULT_REMINDER_HOURS = { from: 9, to: 20 } as const;

/** Later changes win; topics are merged channel by channel so two quick toggles on one row both survive. */
export const mergePatch = (a: NotificationPreferencesPatch, b: NotificationPreferencesPatch): NotificationPreferencesPatch => {
  const topics = { ...a.notificationTopics };
  for (const [id, change] of Object.entries(b.notificationTopics ?? {}) as [NotificationTopic, Partial<NotificationPreferences["topics"][NotificationTopic]>][]) topics[id] = { ...topics[id], ...change };
  return { ...a, ...b, ...((a.notificationTopics || b.notificationTopics) && { notificationTopics: topics }) };
};

/** The preferences as they'll be once pending changes are saved. */
export const withPending = (saved: NotificationPreferences, patch: NotificationPreferencesPatch | null): NotificationPreferences => {
  if (!patch) return saved;
  const topics = { ...saved.topics };
  for (const [id, change] of Object.entries(patch.notificationTopics ?? {}) as [NotificationTopic, Partial<NotificationPreferences["topics"][NotificationTopic]>][]) topics[id] = { ...topics[id], ...change };
  return {
    progress: patch.notifyProgress ?? saved.progress,
    reminders: patch.notifyReminders ?? saved.reminders,
    emailReminders: patch.notifyEmailReminders ?? saved.emailReminders,
    reminderHours: patch.reminderHours ?? saved.reminderHours,
    topics,
  };
};

/** The topics that are being emailed right now, for a summary line. */
export const emailedTopics = (prefs: NotificationPreferences) => TOPICS.filter((t) => t.email && prefs.emailReminders && prefs[t.group] && prefs.topics[t.id].enabled && prefs.topics[t.id].email);

/** "9:00 am" or "09:00", in the reader's own format; 24 is the end of the day. */
export const hourLabel = (hour: number) => (hour === 24 ? "midnight" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(2024, 0, 1, hour)));

/** Some reminders belong to a time of day; these are the ones the chosen hours rule out. */
export const missedReminders = (prefs: NotificationPreferences): string[] => {
  const { from, to } = prefs.reminderHours;
  if (!prefs.reminders || !prefs.topics.nudges.enabled) return [];
  return [...(to <= 18 ? [`streak reminders (sent after ${hourLabel(18)})`] : []), ...(from >= 13 ? [`review reminders (sent before ${hourLabel(13)})`] : [])];
};
