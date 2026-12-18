import type { NotificationCategory } from "../infrastructure/db/schema";

/** A notification before it's stored: what to say, where it leads, and how to keep it from repeating. */
export interface NotificationDraft {
  kind: NotificationKind;
  title: string;
  body: string;
  href?: string | null;
  data?: Record<string, unknown>;
  /** Unique per learner; a second draft with the same key is ignored. */
  dedupeKey?: string | null;
}

const KINDS = {
  // Account & security: always delivered.
  welcome: "account",
  email_verified: "account",
  new_sign_in: "account",
  google_linked: "account",
  apple_linked: "account",
  password_changed: "account",
  password_set: "account",
  password_reset: "account",
  sessions_revoked: "account",
  progress_reset: "account",
  // A push the admin wrote by hand (application/broadcasts.ts). Never emailed.
  announcement: "account",
  // Course progress.
  lesson_completed: "progress",
  lesson_mastered: "progress",
  unit_mastered: "progress",
  course_milestone: "progress",
  streak_milestone: "progress",
  daily_goal: "progress",
  problems_milestone: "progress",
  league_result: "progress",
  // Engagement reminders.
  reminder_streak: "reminder",
  reminder_reviews: "reminder",
  reminder_goal: "reminder",
  reminder_inactive: "reminder",
  reminder_start: "reminder",
  weekly_summary: "reminder",
} as const satisfies Record<string, NotificationCategory>;

export type NotificationKind = keyof typeof KINDS;
export const categoryOf = (kind: NotificationKind): NotificationCategory => KINDS[kind];

/**
 * What a learner can tune. Each topic groups the kinds that arrive for the same
 * reason; a learner turns a topic off altogether, or keeps it in the app and
 * chooses whether it also reaches their devices (push) and inbox (email).
 * `email: null` means the topic is never emailed (too frequent to be welcome).
 */
export const TOPICS = {
  lessons: { category: "progress", kinds: ["lesson_completed", "lesson_mastered"], email: null },
  milestones: { category: "progress", kinds: ["unit_mastered", "course_milestone", "problems_milestone"], email: false },
  streaks: { category: "progress", kinds: ["streak_milestone", "daily_goal"], email: null },
  leagues: { category: "progress", kinds: ["league_result"], email: false },
  nudges: { category: "reminder", kinds: ["reminder_streak", "reminder_reviews", "reminder_goal"], email: null },
  comeback: { category: "reminder", kinds: ["reminder_inactive", "reminder_start"], email: true },
  weekly: { category: "reminder", kinds: ["weekly_summary"], email: true },
} as const satisfies Record<string, { category: Exclude<NotificationCategory, "account">; kinds: readonly NotificationKind[]; /** Default for the email channel. */ email: boolean | null }>;

export type NotificationTopic = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as NotificationTopic[];
export interface TopicPreference {
  /** Off: nothing is recorded for this topic at all. */
  enabled: boolean;
  push: boolean;
  email: boolean;
}
/** As stored: only what the learner changed, so new defaults reach everyone else. */
export type StoredTopicPreferences = Partial<Record<NotificationTopic, Partial<TopicPreference>>>;

const TOPIC_OF = Object.fromEntries(TOPIC_IDS.flatMap((t) => TOPICS[t].kinds.map((k) => [k, t]))) as Partial<Record<NotificationKind, NotificationTopic>>;
/** The topic a kind belongs to; account and security notices have none (they always arrive). */
export const topicOf = (kind: NotificationKind): NotificationTopic | null => TOPIC_OF[kind] ?? null;
export const topicCanEmail = (topic: NotificationTopic) => TOPICS[topic].email !== null;

/** A learner's stored choices over the defaults. A topic that can't be emailed never is. */
export const resolveTopics = (stored: StoredTopicPreferences | null | undefined): Record<NotificationTopic, TopicPreference> =>
  Object.fromEntries(
    TOPIC_IDS.map((t) => {
      const s = stored?.[t];
      const emailDefault: boolean | null = TOPICS[t].email;
      return [t, { enabled: s?.enabled ?? true, push: s?.push ?? true, email: emailDefault === null ? false : (s?.email ?? emailDefault) }];
    }),
  ) as Record<NotificationTopic, TopicPreference>;

/** Folds a change into what's stored. Unknown topics and email for topics that are never emailed are dropped. */
export const mergeTopics = (stored: StoredTopicPreferences | null | undefined, patch: StoredTopicPreferences): StoredTopicPreferences => {
  const next: StoredTopicPreferences = { ...stored };
  for (const t of TOPIC_IDS) {
    const change = patch[t];
    if (!change) continue;
    next[t] = {
      ...next[t],
      ...(change.enabled !== undefined && { enabled: change.enabled }),
      ...(change.push !== undefined && { push: change.push }),
      ...(change.email !== undefined && topicCanEmail(t) && { email: change.email }),
    };
  }
  return next;
};

/** Security notices that are always emailed, whatever the learner's preferences. */
const ALWAYS_EMAILED: readonly NotificationKind[] = ["new_sign_in", "google_linked", "apple_linked", "password_changed", "password_set", "password_reset", "sessions_revoked", "progress_reset"];

/**
 * Whether a kind can be emailed: "always" for security notices (no opt-out),
 * "optional" where the learner chooses per topic, null where it stays in the
 * app and on push so inboxes stay quiet.
 */
export const emailPolicy = (kind: NotificationKind): "always" | "optional" | null => {
  if (ALWAYS_EMAILED.includes(kind)) return "always";
  const topic = topicOf(kind);
  return topic && topicCanEmail(topic) ? "optional" : null;
};

/** What appears in an email's footer to say why it was sent. */
export const TOPIC_EMAIL_LABEL: Record<NotificationTopic, string> = {
  lessons: "lesson",
  milestones: "milestone",
  streaks: "streak",
  leagues: "league result",
  nudges: "practice reminder",
  comeback: "come-back reminder",
  weekly: "weekly summary",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365] as const;
export const PROBLEM_MILESTONES = [50, 100, 250, 500, 1000, 2500, 5000, 10000] as const;
export const COURSE_MILESTONES = [0.25, 0.5, 0.75, 1] as const;

/** Copy for every notification the app sends, in one place. */
export const notices = {
  welcome: (name: string, verified: boolean): NotificationDraft => ({
    kind: "welcome",
    title: `Welcome to FreeMathCamp, ${firstName(name)}!`,
    body: verified
      ? "Your first lesson is waiting. Short lessons, adaptive practice and a daily plan will take you all the way to calculus."
      : "Confirm your email to unlock practice and progress tracking. Lessons are open while you wait.",
    href: "/learn",
    dedupeKey: "welcome",
  }),
  emailVerified: (): NotificationDraft => ({
    kind: "email_verified",
    title: "Email confirmed",
    body: "Practice, your daily plan and progress tracking are unlocked. Start with today's plan.",
    href: "/learn",
    dedupeKey: "email_verified",
  }),
  newSignIn: (device: string, ip: string | null): NotificationDraft => ({
    kind: "new_sign_in",
    title: "New sign-in to your account",
    body: `Someone signed in to your account on ${device}${ip ? ` (IP address ${ip})` : ""}. If this wasn't you, change your password and sign out of your other devices.`,
    href: "/settings#security",
    data: { device, ...(ip && { ip }) },
  }),
  providerLinked: (provider: "google" | "apple"): NotificationDraft => {
    const name = provider === "google" ? "Google" : "Apple";
    return {
      kind: provider === "google" ? "google_linked" : "apple_linked",
      title: `${name} sign-in connected`,
      body: `You can now sign in with ${name} as well as with your email address. If you didn't do this, review your account security straight away.`,
      href: "/settings#security",
      data: { provider: name },
      dedupeKey: `${provider}_linked`,
    };
  },
  passwordChanged: (hadPassword: boolean, signedOut: number): NotificationDraft => ({
    kind: hadPassword ? "password_changed" : "password_set",
    title: hadPassword ? "Password changed" : "Password added",
    body: `${hadPassword ? "Your password was changed." : "You can now sign in with your email and password."}${signedOut ? ` We signed out ${plural(signedOut, "other device")}.` : ""} If this wasn't you, reset your password straight away.`,
    href: "/settings#security",
    data: { signedOut },
  }),
  passwordResetByLink: (signedOut: number): NotificationDraft => ({
    kind: "password_changed",
    title: "Password reset",
    body: `Your password was reset from the link we emailed you.${signedOut ? ` We signed out ${plural(signedOut, "device")}.` : ""} If this wasn't you, reset your password again straight away and check the security of your email account.`,
    href: "/settings#security",
    data: { signedOut, byLink: true },
  }),
  passwordReset: (): NotificationDraft => ({
    kind: "password_reset",
    title: "Password reset by FreeMathCamp support",
    body: "Your password was reset and every device was signed out. Sign in with the new password you were given, then change it in Settings.",
    href: "/settings#security",
  }),
  sessionsRevoked: (count: number): NotificationDraft => ({
    kind: "sessions_revoked",
    title: "Other devices signed out",
    body: `We signed you out on ${plural(count, "other device")}. Only the device you made this change on is still signed in.`,
    href: "/settings#security",
    data: { count },
  }),
  leagueResult: (weekStart: string, result: "promoted" | "demoted", tier: string, rank: number): NotificationDraft => ({
    kind: "league_result",
    title: result === "promoted" ? `Promoted to the ${tier} League` : `Moved to the ${tier} League`,
    body:
      result === "promoted"
        ? `You finished #${rank} in your league last week. A new week has started in ${tier}.`
        : `You finished #${rank} last week, so this week you're in ${tier}. A strong week takes you straight back up.`,
    href: "/leagues",
    data: { result, tier, rank },
    dedupeKey: `league:${weekStart}`,
  }),
  progressReset: (course: string): NotificationDraft => ({
    kind: "progress_reset",
    title: `${course} progress reset`,
    body: "Your mastery and review schedule have been cleared, so you can start afresh. Lesson 1 is ready when you are.",
    href: "/courses/foundations",
    data: { course },
  }),

  lessonCompleted: (lesson: { id: string; title: string }, next: { id: string; title: string } | null, unlocked: boolean): NotificationDraft => ({
    kind: "lesson_completed",
    title: unlocked && next ? `Unlocked: ${next.title}` : `Lesson complete: ${lesson.title}`,
    body: next
      ? unlocked
        ? `You finished ${lesson.title}, so ${next.title} is now open.`
        : `Nice work on ${lesson.title}. Up next in the course: ${next.title}.`
      : `You finished ${lesson.title}, the last lesson in the course!`,
    href: next ? `/courses/foundations/${next.id}` : `/courses/foundations/${lesson.id}`,
    data: { exerciseId: lesson.id, nextExerciseId: next?.id ?? null },
    dedupeKey: `lesson_completed:${lesson.id}`,
  }),
  lessonMastered: (lesson: { id: string; title: string }): NotificationDraft => ({
    kind: "lesson_mastered",
    title: `Mastered: ${lesson.title}`,
    body: "You've shown solid, consistent understanding. We'll schedule occasional reviews to keep it fresh.",
    href: `/courses/foundations/${lesson.id}`,
    data: { exerciseId: lesson.id },
    dedupeKey: `lesson_mastered:${lesson.id}`,
  }),
  unitMastered: (unit: { id: string; title: string }, unitNumber: number): NotificationDraft => ({
    kind: "unit_mastered",
    title: `Unit ${unitNumber} mastered: ${unit.title}`,
    body: "Every lesson in this unit is mastered. That's a whole branch of maths you own now.",
    href: "/courses/foundations",
    data: { unitId: unit.id, unit: unit.title, unitNumber },
    dedupeKey: `unit_mastered:${unit.id}`,
  }),
  courseMilestone: (fraction: number, mastered: number, total: number): NotificationDraft => ({
    kind: "course_milestone",
    title: fraction >= 1 ? "Foundations complete!" : `${Math.round(fraction * 100)}% of Foundations mastered`,
    body: fraction >= 1 ? `All ${total} lessons mastered. You're ready for calculus.` : `${mastered} of ${total} lessons mastered. Keep the momentum going.`,
    href: "/progress",
    data: { fraction, mastered, total },
    dedupeKey: `course_milestone:${Math.round(fraction * 100)}`,
  }),
  streakMilestone: (days: number, startedOn: string): NotificationDraft => ({
    kind: "streak_milestone",
    title: `${days}-day streak!`,
    body: days >= 30 ? `${days} days in a row. That's a real habit. Keep it alive tomorrow.` : `You've practised ${days} days in a row. Come back tomorrow to keep it going.`,
    href: "/progress",
    data: { days },
    dedupeKey: `streak_milestone:${days}:${startedOn}`,
  }),
  dailyGoal: (goal: number, day: string): NotificationDraft => ({
    kind: "daily_goal",
    title: "Daily goal reached",
    body: `You've solved ${plural(goal, "problem")} today. Anything extra is a bonus.`,
    href: "/learn",
    dedupeKey: `daily_goal:${day}`,
  }),
  problemsMilestone: (count: number): NotificationDraft => ({
    kind: "problems_milestone",
    title: `${count.toLocaleString("en")} problems solved`,
    body: "Every one of them made the next a little easier. Keep going!",
    href: "/progress",
    data: { count },
    dedupeKey: `problems_milestone:${count}`,
  }),
};

/** The milestone a value just reached, if it crossed one between `before` and `after`. */
export const crossedMilestone = <T extends number>(milestones: readonly T[], before: number, after: number): T | undefined =>
  [...milestones].reverse().find((m) => before < m && after >= m);

/** "Chrome on macOS" from a user agent string; good enough for a security notice. */
export const describeDevice = (ua: string | null): string => {
  if (!ua) return "an unknown device";
  if (/FreeMathCamp\/.*iOS|CFNetwork/i.test(ua)) return "the FreeMathCamp iOS app";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "a browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : null;
  return os ? `${browser} on ${os}` : browser;
};
