/** Typed client for the FreeMathCamp API (proxied same-origin under /api). */

import type { LearningMode } from "@fmc/curriculum";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error ?? {};
    throw new ApiError(res.status, e.code ?? "Error", e.message ?? `Request failed (${res.status})`, e.issues);
  }
  return body as T;
}

export const api = {
  /** Pass a query's `signal` so a superseded request is cancelled rather than left to finish. */
  get: <T>(path: string, init?: { signal?: AbortSignal }) => request<T>(path, init),
  post: <T>(path: string, json: unknown = {}) => request<T>(path, { method: "POST", json }),
  /** `keepalive` lets a small save finish even if the page is closed straight after. */
  patch: <T>(path: string, json: unknown, init?: { keepalive?: boolean }) => request<T>(path, { method: "PATCH", json, ...init }),
  put: <T>(path: string, json: unknown) => request<T>(path, { method: "PUT", json }),
  delete: <T>(path: string, json: unknown = {}) => request<T>(path, { method: "DELETE", json }),
};

/* ---- Response types ---- */

export interface User {
  id: string;
  email: string;
  displayName: string;
  /** Null until chosen; the app asks for one after sign-in. */
  username: string | null;
  avatarUrl: string | null;
  hasPassword: boolean;
  emailVerified: boolean;
  dailyGoal: number;
  learningMode: LearningMode;
  onboarded: boolean;
  timezone: string;
  notifications: NotificationPreferences;
  leagueOptIn: boolean;
  isAdmin: boolean;
  createdAt: string;
}

/** What a learner can tune separately; mirrors TOPICS in the API's domain/notifications.ts. */
export type NotificationTopic = "lessons" | "milestones" | "streaks" | "leagues" | "nudges" | "comeback" | "weekly";
export interface TopicPreference {
  /** Off: nothing is recorded for this topic at all. */
  enabled: boolean;
  push: boolean;
  email: boolean;
}
export interface NotificationPreferences {
  /** Switches for a whole group of topics. */
  reminders: boolean;
  progress: boolean;
  /** Every optional email; off means only security notices are emailed. */
  emailReminders: boolean;
  topics: Record<NotificationTopic, TopicPreference>;
  /** Local hours reminders may arrive in: from 0–23, to 1–24. */
  reminderHours: { from: number; to: number };
}
/** A change to notification preferences, as PATCH /me/preferences takes it: only what's changing. */
export interface NotificationPreferencesPatch {
  notifyProgress?: boolean;
  notifyReminders?: boolean;
  notifyEmailReminders?: boolean;
  notificationTopics?: Partial<Record<NotificationTopic, Partial<TopicPreference>>>;
  reminderHours?: { from: number; to: number };
}

export interface AccountSettings {
  user: User;
  security: { activeSessions: number; otherSessions: number; linkedProviders: string[] };
  nameChanges: { remaining: number; limit: number; nextAllowedAt: string | null };
}

export type ExerciseStatus = "new" | "learning" | "struggling" | "review" | "mastered";

export interface ProgressView {
  exerciseId: string;
  status: ExerciseStatus;
  mastery: number;
  effectiveMastery: number;
  struggle: number;
  itemsSeen: number;
  cleanSolves: number;
  sessionsCompleted: number;
  totalTimeMs: number;
  dueAt: string | null;
  lastPracticedAt: string | null;
  lessonViewedAt: string | null;
}

export interface CourseProgress {
  courseId: string;
  exercises: ProgressView[];
  units: { unitId: string; total: number; started: number; mastered: number; mastery: number }[];
}

export type QueueKind = "review" | "challenge" | "next" | "continue";

export interface Recommendation {
  exerciseId: string;
  kind: QueueKind;
  priority: number;
  reason: string;
  brushUp?: string[];
  effectiveMastery: number;
}

export interface Queues {
  review: Recommendation[];
  challenge: Recommendation[];
  next: Recommendation[];
  continue: Recommendation[];
  plan: Recommendation[];
}

export interface Streak {
  current: number;
  longest: number;
  activeToday: boolean;
}

export interface CompletedToday {
  exerciseId: string;
  mode: "learn" | "review" | "challenge";
  mastery: number;
  completedAt: string;
}

/** Today's plan sized to the daily goal; once it's met `today` stays empty and the rest waits in `upcoming`. */
export interface DayPlan {
  goal: number;
  done: number;
  complete: boolean;
  today: Recommendation[];
  upcoming: Recommendation[];
  completed: CompletedToday[];
}

export interface Dashboard {
  queues: Queues;
  day: DayPlan;
  stats: {
    streak: Streak;
    today: { problems: number; cleanSolves: number; timeMs: number };
    week: { day: string; problems: number }[];
    exercisesTotal: number;
    exercisesStarted: number;
    exercisesMastered: number;
    problemsSolved: number;
    reviewsDue: number;
    time: { todayMinutes: number; weekMinutes: number; week: { day: string; minutes: number }[] };
  };
}

/** Minutes active on the site in one period; `period` is its first day (weeks start on Monday). */
export interface TimePeriod {
  period: string;
  minutes: number;
  visits: number;
  users: number;
}

export interface TimeSeries {
  daily: TimePeriod[];
  weekly: TimePeriod[];
  monthly: TimePeriod[];
}

export interface TimeTotals {
  minutes: number;
  visits: number;
  avgVisitMinutes: number;
  todayMinutes: number;
  last7Minutes: number;
  last30Minutes: number;
}

export interface LearnerTime extends TimeSeries {
  totals: TimeTotals;
  recentVisits: { id: string; startedAt: string; lastSeenAt: string; minutes: number }[];
}

export type StatusCounts = Record<ExerciseStatus, number>;

/** One span of seven days on the progress page. */
export interface WeekStats {
  problems: number;
  accuracy: number;
  minutes: number;
  activeDays: number;
}

export type InsightKind = "comeback" | "accuracy" | "streak" | "reviews" | "almost" | "unit" | "volume" | "weekday";

/** Something the API noticed in the learner's history, written out in plain words. */
export interface Insight {
  kind: InsightKind;
  tone: "positive" | "attention" | "neutral";
  title: string;
  text: string;
  exerciseId?: string;
}

export type StruggleCause = "errors" | "reveals" | "hints" | "slow";

/** A lesson the learner finds hard, with the reasons and the earlier lessons worth revisiting. */
export interface StruggleArea {
  exerciseId: string;
  title: string;
  unitTitle: string;
  status: ExerciseStatus;
  mastery: number;
  struggle: number;
  itemsSeen: number;
  accuracy: number;
  wrongAttempts: number;
  hintsUsed: number;
  reveals: number;
  avgSeconds: number;
  expectedSeconds: number;
  causes: { kind: StruggleCause; label: string }[];
  brushUp: { exerciseId: string; title: string }[];
}

export interface Analytics {
  totals: {
    problems: number;
    cleanSolves: number;
    accuracy: number;
    timeMs: number;
    hintsUsed: number;
    reveals: number;
    sessions: number;
    exercisesStarted: number;
    exercisesMastered: number;
    exercisesTotal: number;
    streak: Streak;
  };
  daily: { day: string; problems: number; accuracy: number; minutes: number; struggle: number }[];
  summary: {
    /** Mean mastery over every lesson in the course. */
    completion: number;
    statuses: StatusCounts;
    currentUnit: { unitId: string; title: string; total: number; started: number; mastered: number } | null;
    pace: { lessonsPerWeek: number; weeksLeft: number | null };
  };
  /** The last seven days beside the seven before them. */
  week: { current: WeekStats; previous: WeekStats };
  insights: Insight[];
  struggles: StruggleArea[];
  reviews: { due: number; week: { day: string; count: number }[]; nextAt: string | null };
  records: { bestDay: { day: string; problems: number } | null; activeDays: number };
  units: { unitId: string; title: string; icon: string; mastery: number; struggle: number; started: number; mastered: number; total: number; statuses: StatusCounts }[];
  levels: { level: number; problems: number; accuracy: number }[];
  strongest: (ProgressView & { title: string })[];
  weakest: (ProgressView & { title: string })[];
  recentSessions: { id: string; exerciseId: string; title: string; mode: string; completedAt: string | null; masteryBefore: number; masteryAfter: number | null }[];
  queues: Queues;
  time: LearnerTime;
}

export interface ExerciseDetail {
  progress: ProgressView | null;
  prerequisites: { exerciseId: string; status: ExerciseStatus; mastery: number }[];
  timeline: { at: string; mastery: number; struggle: number }[];
  sessions: { id: string; mode: string; completedAt: string | null; masteryBefore: number; masteryAfter: number | null }[];
}

export type Level = 1 | 2 | 3;
export type PracticeMode = "learn" | "review" | "challenge";

export interface PracticeItem {
  index: number;
  seed: number;
  level: Level;
  /** A check of the problem the API will mark. Missing from an API older than the check. */
  check?: string;
}

export interface StartPracticeResponse {
  sessionId: string;
  mode: PracticeMode;
  targetItems: number;
  item: PracticeItem;
  mastery: number;
  expectedSeconds: number;
}

export interface Resolution {
  struggle: number;
  cleanSolve: boolean;
  mastery: { before: number; after: number };
  levelChange: number;
  /** League XP this problem earned. */
  xp: number;
  next: PracticeItem | null;
  done: boolean;
}

export type AttemptResponse =
  | { correct: false; feedback: string | null; wrongAttempts: number }
  | ({ correct: true; feedback: null; wrongAttempts: number } & Resolution);

export type RevealResponse = { answer: string } & Resolution;

export interface SessionSummary {
  sessionId: string;
  exerciseId: string;
  problems: number;
  accuracy: number;
  meanStruggle: number;
  quality: number;
  totalTimeMs: number;
  mastery: { before: number; after: number };
  nextReviewAt: string;
  intervalDays: number;
  items: { index: number; seed: number; level: 1 | 2 | 3; struggle: number; cleanSolve: boolean; revealed: boolean; wrongAttempts: number; hintsUsed: number; timeMs: number }[];
  brushUp: string[];
  upNext: Recommendation[];
  /** The dashboard with this session counted. Missing from an API released before it was added. */
  dashboard?: Dashboard;
}

export type NotificationCategory = "account" | "progress" | "reminder";

export interface AppNotification {
  id: string;
  kind: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  data: Record<string, unknown>;
  createdAt: string;
  seen: boolean;
  read: boolean;
  kept: boolean;
}

export interface NotificationCounts {
  unseen: number;
  unread: number;
  kept: number;
  total: number;
}

export type NotificationFilter = "all" | "unread" | "kept";

export interface NotificationPage {
  items: AppNotification[];
  nextCursor: string | null;
  counts: NotificationCounts;
}

export interface PushConfig {
  webPublicKey: string | null;
  web: boolean;
  ios: boolean;
}

/* ---- Leagues ---- */

export type LeagueResult = "promoted" | "stayed" | "demoted";

export interface LeagueTier {
  index: number;
  name: string;
}

export interface League {
  optedIn: boolean;
  username: string | null;
  tier: LeagueTier;
  tiers: string[];
  lifetimeXp: number;
  week: { start: string; endsAt: string };
  cohort: {
    rank: number;
    size: number;
    xp: number;
    promote: number;
    demote: number;
    promotionMinXp: number | null;
    members: { rank: number; username: string; xp: number; you: boolean }[];
  } | null;
  lastWeek: { weekStart: string; tier: LeagueTier; result: LeagueResult | null; rank: number | null } | null;
}

/* ---- Admin ---- */

export type CrashKind = "js_fatal" | "js_error" | "render" | "native_crash" | "hang";
/** A crash or error report from the iOS app. Not linked to an account: `installId` is a random id per install. */
export interface CrashReport {
  id: string;
  installId: string | null;
  kind: CrashKind;
  message: string;
  stack: string | null;
  platform: string;
  appVersion: string | null;
  build: string | null;
  osVersion: string | null;
  device: string | null;
  /** The screen that was open. */
  route: string | null;
  /** The link that opened the app, with any codes in it removed. */
  link: string | null;
  details: Record<string, unknown> | null;
  occurredAt: string;
  receivedAt: string;
}

export interface AdminOverview {
  totals: {
    users: number;
    verified: number;
    onboarded: number;
    signups7: number;
    signups30: number;
    active7: number;
    active30: number;
    problems: number;
    cleanSolves: number;
    accuracy: number;
    timeMs: number;
    sessionsCompleted: number;
  };
  daily: { day: string; signups: number; activeUsers: number; problems: number; accuracy: number | null }[];
  /** Accounts by how they can sign in; "several" have more than one way. */
  signIn: Record<SignInMethod | "several", number>;
  /** Accounts by where they were created; "unknown" predates the record. */
  signupPlatforms: Record<ClientPlatform | "unknown", number>;
  /** Accounts signed in on each platform right now, and with push switched on. */
  reach: { iosUsers: number; webUsers: number; bothUsers: number; iosPush: number; webPush: number };
  modes: { path: number; audit: number };
  levels: { level: number; problems: number; accuracy: number | null }[];
  lessons: { exerciseId: string; title: string; unit: string; learners: number; problems: number; accuracy: number | null; mastered: number }[];
  progress: { label: string; users: number }[];
  leagues: { tier: string; users: number; optedIn: number }[];
  time: TimeSeries & { totals: TimeTotals & { learners: number; learners30: number; avgPerLearner30Minutes: number } };
}

/* ---- Admin: pushes sent by hand ---- */

export type VersionOp = "eq" | "lt" | "lte" | "gt" | "gte";
/** "1.5.2 or earlier" is `{ op: "lte", version: "1.5.2" }`. */
export interface VersionRule {
  op: VersionOp;
  version: string;
}
/** When a learner last solved a problem; the "inactive" ones include learners who never have. */
export type Practised = "active7" | "active30" | "inactive7" | "inactive30" | "never";

/** Who a push goes to; mirrors Audience in the API's domain/broadcasts.ts. */
export interface BroadcastAudience {
  /** Only these learners; everyone when absent. */
  userIds?: string[];
  platform: "all" | ClientPlatform;
  /** These three only apply to the iOS app. */
  appVersion?: VersionRule;
  osVersion?: VersionRule;
  deviceKind?: "phone" | "tablet";
  practised?: Practised;
  /** Leaves out learners who switched reminders off. */
  respectReminders: boolean;
}

/** Learners reached, and their devices by platform. */
export interface BroadcastReach {
  learners: number;
  ios: number;
  web: number;
}

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  href: string | null;
  /** Chosen learners are counted here; who they were is in the push's recipients. */
  audience: Omit<BroadcastAudience, "userIds"> & { chosen: number | null };
  /** Learners and devices it went to, counted when it was sent. */
  learners: number;
  devices: number;
  sentBy: string | null;
  sentAt: string;
  /** Devices by what became of the push there, and the learners who have opened it. */
  delivery: Record<BroadcastDeviceStatus, number> & { opened: number };
}

/**
 * What became of a push on one device: still going out, handed to the push
 * service, refused after several tries, the device had stopped being registered,
 * or it wasn't tried (already read in the app, or the server can't push there).
 */
export type BroadcastDeviceStatus = "pending" | "sent" | "failed" | "gone" | "skipped";

/** A learner a push went to, with each of their devices it was aimed at. */
export interface BroadcastRecipient {
  id: string;
  name: string;
  email: string;
  openedAt: string | null;
  /** `label` describes the device as it was when the push was sent: "iPhone 16 Pro · iOS 18.1 · app 1.5.1". */
  devices: { platform: ClientPlatform; label: string; status: BroadcastDeviceStatus; at: string | null }[];
}

export interface BroadcastDetail {
  broadcast: Broadcast;
  recipients: BroadcastRecipient[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BroadcastOverview {
  /** Everyone with push on, whatever the audience. */
  reach: BroadcastReach;
  /** Every learner with an account, with push on or not. Absent while the API is a release behind this page: the two deploy separately. */
  learners?: number;
  /** Whether the server is set up to push to each platform at all. */
  channels: { web: boolean; ios: boolean };
  /** Versions of the iOS app and of iOS in use, newest first. */
  appVersions: { version: string; devices: number }[];
  osVersions: { version: string; devices: number }[];
  broadcasts: Broadcast[];
}

/* ---- Admin: emails sent by hand ---- */

/** Where a learner uses FreeMathCamp; "web_only" is the web without the iOS app. */
export type EmailPlatform = "all" | "ios" | "web" | "web_only";
/** When the account was created. */
export type Joined = "last7" | "last30" | "before30";

/** Who an email goes to; mirrors EmailAudience in the API's domain/email-broadcasts.ts. Only confirmed addresses are ever written to. */
export interface EmailAudience {
  /** Only these learners; everyone when absent. */
  userIds?: string[];
  platform: EmailPlatform;
  /** The newest version of the iOS app the learner is known to have. */
  appVersion?: VersionRule;
  practised?: Practised;
  joined?: Joined;
  /** Leaves out learners who turned optional emails off, and gives the email an unsubscribe link. Off for a notice everyone needs. */
  respectOptOut: boolean;
}

/** The illustrations an email can open with: files in public/email, drawn by scripts/generate-email-art.mjs. */
export const EMAIL_ART = [
  "news",
  "app",
  "rating",
  "start",
  "comeback",
  "fresh",
  "week",
  "unit",
  "summit",
  "problems",
  "promoted",
  "league",
  "support",
  "devices",
  "security",
  "signin",
  "linked",
  "password",
  "key",
  "verify",
  "reset",
] as const;
export type EmailArt = (typeof EMAIL_ART)[number];

/** What an email says. The API lays it out in the same design as every other email. */
export interface EmailMessage {
  subject: string;
  /** The line mail apps show beside the subject; the start of the message when null. */
  preheader: string | null;
  /** Small label above the heading. */
  eyebrow: string;
  heading: string;
  /** Plain text: a blank line starts a paragraph, "- " lines make a ticked list, "1." lines numbered steps, **bold** is bold and https:// addresses become links. */
  body: string;
  art: EmailArt;
  /** `href` is a page of the site ("/learn") or an https address elsewhere. */
  button: { label: string; href: string };
  /** Opens with "Hi <first name>,". */
  greeting: boolean;
  /** Adds where the learner stands in the course under the button. */
  progress: boolean;
}

/** An audience's size if it were sent now, and how many it leaves out for having optional emails off. */
export interface EmailReach {
  learners: number;
  leftOut: number;
}

/** What became of an email for one learner: still going out, handed to the mail provider, refused after several tries, or not sent because they'd turned optional emails off by then. */
export type EmailStatus = "pending" | "sent" | "failed" | "skipped";

export interface EmailBroadcast {
  id: string;
  message: EmailMessage;
  /** Chosen learners are counted here; who they were is in the email's recipients. */
  audience: Omit<EmailAudience, "userIds"> & { chosen: number | null };
  /** Learners it was sent to, counted when it went. */
  learners: number;
  sentBy: string | null;
  sentAt: string;
  delivery: Record<EmailStatus, number>;
}

export interface EmailBroadcastDetail {
  broadcast: EmailBroadcast;
  recipients: { id: string; name: string; email: string; status: EmailStatus; at: string | null }[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EmailOverview {
  /** Learners with a confirmed email, and those of them with optional emails on. */
  reach: { learners: number; emailsOn: number };
  /** Without a mail provider (`live` false) emails are written to the server's log instead of sent. */
  sender: { live: boolean; from: string };
  /** Versions of the iOS app in use, newest first, counted by learner. */
  appVersions: { version: string; learners: number }[];
  broadcasts: EmailBroadcast[];
}

/** An email laid out for the admin's own account. */
export interface EmailPreview {
  subject: string;
  html: string;
  text: string;
}

/** A browser, or the FreeMathCamp iOS app. */
export type ClientPlatform = "web" | "ios";
export type SignInMethod = "password" | "google" | "apple";

/** A device as the API reads it from a user agent. */
export interface AdminDevice {
  /** "iPhone 16 Pro · iOS 18.1 · app 1.0.1" or "Chrome 131 on macOS". */
  label: string;
  platform: ClientPlatform;
  kind: "phone" | "tablet" | "desktop" | "unknown";
  model: string | null;
  os: string | null;
  browser: string | null;
  appVersion: string | null;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  /** Every way the account can sign in today. */
  signInMethods: SignInMethod[];
  /** Where and how it was created; nulls for accounts older than the record. */
  signup: { platform: ClientPlatform | null; method: SignInMethod | null; device: string | null };
  /** Where it's signed in right now. */
  activeOn: { ios: boolean; web: boolean };
  pushDevices: number;
  /** Whether optional emails are switched on (they haven't unsubscribed). */
  optionalEmails: boolean;
  learningMode: LearningMode;
  createdAt: string;
  lastActiveAt: string | null;
  problems: number;
  mastered: number;
  /** Active time on the site, all time. */
  timeMs: number;
  isAdmin: boolean;
}

export interface AdminUserPage {
  users: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUserDetail {
  user: AdminUser & {
    timezone: string;
    dailyGoal: number;
    onboarded: boolean;
    onboardedAt: string | null;
    emailVerifiedAt: string | null;
    lastLoginIp: string | null;
    signupUserAgent: string | null;
    notifications: { reminders: boolean; progress: boolean; emailReminders: boolean; total: number; unread: number };
    league: { tier: LeagueTier; optedIn: boolean };
    providers: { provider: "google" | "apple"; email: string; linkedAt: string }[];
  };
  /** Live sessions, newest first: one per device the account is signed in on. */
  devices: (AdminDevice & { userAgent: string | null; ip: string | null; signedInAt: string; expiresAt: string })[];
  push: { platform: ClientPlatform; device: string; registeredAt: string; lastDeliveredAt: string | null; failures: number }[];
  /** Newest first. */
  events: { kind: string; at: string }[];
  stats: {
    streak: Streak;
    started: number;
    mastered: number;
    totalLessons: number;
    last30: { problems: number; accuracy: number | null; timeMs: number };
    progressResets: number;
  };
  daily: { day: string; problems: number }[];
  time: LearnerTime;
  sessions: { id: string; exerciseId: string; title: string; mode: string; completedAt: string | null; masteryBefore: number; masteryAfter: number | null }[];
}
