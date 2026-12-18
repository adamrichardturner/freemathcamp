import type { LearningMode } from "@fmc/curriculum";
import { Context, type Effect } from "effect";
import type { Audience, Practised } from "../domain/broadcasts";
import type { AudienceLearner, EmailAudience, EmailMessage, Joined } from "../domain/email-broadcasts";
import type { ClientPlatform, SignupMethod } from "../domain/devices";
import type { Conflict, DatabaseError, EmailDeliveryError } from "../domain/errors";
import type { NotificationDraft, StoredTopicPreferences } from "../domain/notifications";
import type { ReminderWindow } from "../domain/reminders";
import type {
  AccountEventKind,
  BroadcastDeviceStatus,
  EmailBroadcastStatus,
  ExerciseProgress,
  ExerciseProgressUpdate,
  ItemResult,
  Notification,
  NotificationCategory,
  OAuthProvider,
  PracticeItem,
  PracticeSession,
  PushPlatform,
  PushSubscription,
  User,
} from "../infrastructure/db/schema";

/*
 * Ports: what the use cases need from persistence. Implementations live in
 * infrastructure/repositories and are wired together with Layers.
 */

type Db<A> = Effect.Effect<A, DatabaseError>;

export interface UserPreferencesPatch {
  dailyGoal?: number | undefined;
  learningMode?: LearningMode | undefined;
  timezone?: string | undefined;
  notifyReminders?: boolean | undefined;
  notifyProgress?: boolean | undefined;
  notifyEmailReminders?: boolean | undefined;
  /** The whole stored value, already merged with what was there. */
  notificationTopics?: StoredTopicPreferences | undefined;
  reminderHours?: ReminderWindow | undefined;
  leagueOptIn?: boolean | undefined;
}

/** Where a new account came from; kept on the user for the admin panel. */
export interface SignupOrigin {
  platform: ClientPlatform;
  userAgent: string | null;
}

export interface UserRepositoryShape {
  create(input: { email: string; displayName: string; username: string | null; passwordHash: string | null; signup: SignupOrigin }): Effect.Effect<User, DatabaseError | Conflict>;
  /** Fails with Conflict when another account has it, in any letter case. */
  setUsername(id: string, username: string): Effect.Effect<User, DatabaseError | Conflict>;
  usernameTaken(username: string, exceptUserId?: string): Db<boolean>;
  findByEmail(email: string): Db<User | undefined>;
  findById(id: string): Db<User | undefined>;
  touch(id: string): Db<void>;
  /** Stores the IP of a new sign-in and returns the one it replaced. */
  recordLoginIp(id: string, ip: string | null): Db<string | null>;
  updateDisplayName(id: string, displayName: string): Db<User>;
  findByOAuth(provider: OAuthProvider, providerUserId: string): Db<User | undefined>;
  /** Links a provider identity to a user (creating the user if needed) atomically. */
  /** Stores the provider's refresh token for a linked account (Apple, for revocation). */
  setOAuthRefreshToken(provider: OAuthProvider, providerUserId: string, token: string): Db<void>;
  oauthRefreshTokens(userId: string, provider: OAuthProvider): Db<string[]>;
  upsertOAuthUser(input: { provider: OAuthProvider; providerUserId: string; email: string; displayName: string; avatarUrl: string | null; signup: SignupOrigin }): Db<User>;
  markEmailVerified(id: string): Db<User>;
  /** Turns every optional email off for whoever owns this token; returns the user, if any. */
  unsubscribeReminderEmails(token: string): Db<User | undefined>;
  updatePreferences(id: string, prefs: UserPreferencesPatch): Db<User>;
  markOnboarded(id: string): Db<User>;
  updatePasswordHash(id: string, passwordHash: string): Db<User>;
  /** Deletes the user; every owned row cascades with it. */
  delete(id: string): Db<void>;
}
export class UserRepository extends Context.Tag("UserRepository")<UserRepository, UserRepositoryShape>() {}

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
}
export interface SessionRepositoryShape {
  create(input: { id: string; userId: string; expiresAt: Date; userAgent: string | null; ip: string | null }): Db<void>;
  find(id: string): Db<SessionRecord | undefined>;
  extend(id: string, expiresAt: Date): Db<void>;
  delete(id: string): Db<void>;
  deleteExpired(): Db<number>;
  countActive(userId: string): Db<number>;
  /** Signs out every other device, keeping the given session. Returns how many were removed. */
  deleteOthers(userId: string, keepId: string): Db<number>;
  /** Signs a user out everywhere. Returns how many sessions ended. */
  deleteAll(userId: string): Db<number>;
}
export class SessionRepository extends Context.Tag("SessionRepository")<SessionRepository, SessionRepositoryShape>() {}

export interface EmailTokenRepositoryShape {
  create(input: { id: string; userId: string; expiresAt: Date }): Db<void>;
  /** Deletes and returns the owner of an unexpired token, so each link works once. */
  consume(id: string): Db<string | undefined>;
  countSince(userId: string, since: Date): Db<number>;
}
export class EmailTokenRepository extends Context.Tag("EmailTokenRepository")<EmailTokenRepository, EmailTokenRepositoryShape>() {}

export interface PasswordResetTokenRepositoryShape {
  create(input: { id: string; userId: string; expiresAt: Date }): Db<void>;
  /** Owner and expiry of a token, without using it up. */
  find(id: string): Db<{ userId: string; expiresAt: Date } | undefined>;
  /** Deletes and returns the owner of an unexpired token, so each link works once. */
  consume(id: string): Db<string | undefined>;
  countSince(userId: string, since: Date): Db<number>;
  /** Invalidates every outstanding link for a user. */
  deleteForUser(userId: string): Db<void>;
  /** Clears tokens that expired more than a day ago (kept that long so an old link says "expired", not "invalid"). */
  deleteExpired(): Db<number>;
}
export class PasswordResetTokenRepository extends Context.Tag("PasswordResetTokenRepository")<PasswordResetTokenRepository, PasswordResetTokenRepositoryShape>() {}

export interface AccountRepositoryShape {
  recordEvent(userId: string, kind: AccountEventKind): Db<void>;
  /** Events of a kind since a time, oldest first. */
  eventsSince(userId: string, kind: AccountEventKind, since: Date): Db<Date[]>;
  resetCourse(userId: string, courseId: string): Db<void>;
  linkedProviders(userId: string): Db<string[]>;
  /** Everything stored about a learner, for the data export. */
  exportData(userId: string): Db<Record<string, unknown>>;
}
export class AccountRepository extends Context.Tag("AccountRepository")<AccountRepository, AccountRepositoryShape>() {}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, e.g. List-Unsubscribe on reminder emails. */
  headers?: Record<string, string>;
}
export interface EmailSenderShape {
  /** False when there's no mail provider: emails are written to the log instead (development and tests). */
  readonly live: boolean;
  send(email: OutgoingEmail): Effect.Effect<void, EmailDeliveryError>;
}
export class EmailSender extends Context.Tag("EmailSender")<EmailSender, EmailSenderShape>() {}

export interface ProgressRepositoryShape {
  listForCourse(userId: string, courseId: string): Db<ExerciseProgress[]>;
  find(userId: string, courseId: string, exerciseId: string): Db<ExerciseProgress | undefined>;
  /** Inserts a default row if none exists and returns it. */
  ensure(userId: string, courseId: string, exerciseId: string): Db<ExerciseProgress>;
  update(userId: string, courseId: string, exerciseId: string, patch: ExerciseProgressUpdate): Db<ExerciseProgress>;
}
export class ProgressRepository extends Context.Tag("ProgressRepository")<ProgressRepository, ProgressRepositoryShape>() {}

export interface NewItemResult {
  sessionId: string;
  itemIndex: number;
  userId: string;
  courseId: string;
  exerciseId: string;
  level: number;
  wrongAttempts: number;
  revealed: boolean;
  hintsUsed: number;
  timeMs: number;
  struggle: number;
  cleanSolve: boolean;
  masteryAfter: number;
  xp: number;
}

export interface PracticeRepositoryShape {
  createSession(input: {
    userId: string;
    courseId: string;
    exerciseId: string;
    mode: PracticeSession["mode"];
    targetItems: number;
    firstItem: PracticeItem;
    masteryBefore: number;
  }): Db<PracticeSession>;
  findSession(id: string, userId: string): Db<PracticeSession | undefined>;
  appendItem(id: string, item: PracticeItem): Db<void>;
  completeSession(id: string, masteryAfter: number): Db<void>;
  abandonActive(userId: string, exerciseId: string): Db<void>;
  recordAttempt(input: { sessionId: string; userId: string; itemIndex: number; answer: string; correct: boolean; timeMs: number }): Db<void>;
  wrongAttemptsFor(sessionId: string, itemIndex: number): Db<number>;
  /** Returns false if the item was already resolved (idempotency guard). */
  recordItemResult(input: NewItemResult): Db<boolean>;
  itemResults(sessionId: string): Db<ItemResult[]>;
  recentSessions(userId: string, courseId: string, limit: number, exerciseId?: string): Db<PracticeSession[]>;
}
export class PracticeRepository extends Context.Tag("PracticeRepository")<PracticeRepository, PracticeRepositoryShape>() {}

export interface DailyActivity {
  day: string;
  problems: number;
  cleanSolves: number;
  timeMs: number;
  meanStruggle: number;
}

export interface AnalyticsRepositoryShape {
  dailyActivity(userId: string, courseId: string, days: number): Db<DailyActivity[]>;
  activeDays(userId: string): Db<string[]>;
  levelBreakdown(userId: string, courseId: string): Db<{ level: number; problems: number; cleanSolves: number }[]>;
  masteryTimeline(userId: string, courseId: string, exerciseId: string): Db<{ at: Date; mastery: number; struggle: number }[]>;
}
export class AnalyticsRepository extends Context.Tag("AnalyticsRepository")<AnalyticsRepository, AnalyticsRepositoryShape>() {}

/* ---- Time on site ---- */

export type TimeUnit = "day" | "week" | "month";

export interface TimeBucket {
  /** Start of the period, YYYY-MM-DD (UTC; weeks start on Monday). */
  period: string;
  activeMs: number;
  visits: number;
  users: number;
}

export interface VisitTotals {
  activeMs: number;
  visits: number;
  users: number;
  todayMs: number;
  last7Ms: number;
  last30Ms: number;
  /** Learners with any time in the last 30 days. */
  users30: number;
}

export interface VisitRow {
  id: string;
  startedAt: Date;
  lastSeenAt: Date;
  activeMs: number;
}

export interface VisitRepositoryShape {
  /**
   * Adds active time to a visit, creating it on the first heartbeat. The time
   * added is capped by how long it's been since the last heartbeat, so replayed
   * or inflated heartbeats can't add more time than really passed. A visit id
   * owned by another user is left alone.
   */
  record(userId: string, visitId: string, activeMs: number): Db<void>;
  /** The last `periods` periods (including the current one), only those with time in them. Everyone when userId is null. */
  buckets(userId: string | null, unit: TimeUnit, periods: number): Db<TimeBucket[]>;
  totals(userId: string | null): Db<VisitTotals>;
  recent(userId: string, limit: number): Db<VisitRow[]>;
}
export class VisitRepository extends Context.Tag("VisitRepository")<VisitRepository, VisitRepositoryShape>() {}

/* ---- Crash reports from the iOS app ---- */

export type CrashKind = "js_fatal" | "js_error" | "render" | "native_crash" | "hang";

export interface NewCrashReport {
  installId: string | null;
  kind: CrashKind;
  message: string;
  stack: string | null;
  platform: string;
  appVersion: string | null;
  build: string | null;
  osVersion: string | null;
  device: string | null;
  route: string | null;
  link: string | null;
  details: Record<string, unknown> | null;
  occurredAt: Date;
}

export interface CrashReportRow extends NewCrashReport {
  id: string;
  receivedAt: Date;
}

export interface CrashReportRepositoryShape {
  record(report: NewCrashReport): Db<void>;
  /** Newest first, optionally only one kind. */
  recent(limit: number, kind?: CrashKind): Db<CrashReportRow[]>;
  /** Drops reports older than `days`. */
  prune(days: number): Db<void>;
}
export class CrashReportRepository extends Context.Tag("CrashReportRepository")<CrashReportRepository, CrashReportRepositoryShape>() {}

/* ---- Leagues ---- */

export interface LeagueMembership {
  weekStart: string;
  cohortId: string;
  tier: number;
  xp: number;
  result: "promoted" | "stayed" | "demoted" | null;
  finalRank: number | null;
}

export interface LeagueStanding {
  userId: string;
  username: string;
  xp: number;
}

export interface SettledMember {
  userId: string;
  rank: number;
  result: "promoted" | "stayed" | "demoted";
  nextTier: number;
}

export interface LeagueRepositoryShape {
  /** Puts an opted-in learner with a username into a cohort for the week (if not already), with the XP they've earned so far this week. */
  join(userId: string, weekStart: string): Db<LeagueMembership | undefined>;
  /** Adds XP to this week's membership, joining first if needed. No-op unless opted in. */
  addXp(userId: string, xp: number, weekStart: string): Db<void>;
  leave(userId: string, weekStart: string): Db<void>;
  membership(userId: string, weekStart: string): Db<LeagueMembership | undefined>;
  /** The most recent settled week before `weekStart`. */
  lastSettled(userId: string, weekStart: string): Db<LeagueMembership | undefined>;
  /** The cohort in rank order (most XP first, earliest to reach it on ties). */
  standings(cohortId: string): Db<LeagueStanding[]>;
  lifetimeXp(userId: string): Db<number>;
  /** Cohorts from weeks before `weekStart` that haven't been settled. */
  unsettledCohorts(weekStart: string): Db<string[]>;
  /**
   * Settles one cohort atomically (skipping it if another instance holds it):
   * records each member's rank and result, and moves their tier.
   */
  settleCohort(cohortId: string, decide: (ranked: LeagueStanding[], tier: number) => SettledMember[]): Db<{ weekStart: string; tier: number; members: SettledMember[] } | undefined>;
}
export class LeagueRepository extends Context.Tag("LeagueRepository")<LeagueRepository, LeagueRepositoryShape>() {}

/* ---- Admin ---- */

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  emailVerifiedAt: Date | null;
  hasPassword: boolean;
  google: boolean;
  apple: boolean;
  signupPlatform: ClientPlatform | null;
  signupMethod: SignupMethod | null;
  signupUserAgent: string | null;
  /** Optional emails are on for the account. */
  optionalEmails: boolean;
  /** Signed in right now in the iOS app, and in a browser. */
  usesIos: boolean;
  usesWeb: boolean;
  /** Devices registered for push notifications. */
  pushDevices: number;
  learningMode: LearningMode;
  createdAt: Date;
  lastActiveAt: Date | null;
  problems: number;
  mastered: number;
  /** Active time on the site, all time. */
  timeMs: number;
}

export interface AdminOverviewRows {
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
    timeMs: number;
    sessionsCompleted: number;
  };
  /** Last `days` days, only days with something in them. */
  daily: { day: string; signups: number; activeUsers: number; problems: number; cleanSolves: number }[];
  /** Accounts by how they can sign in; "several" have more than one way. */
  signIn: { password: number; google: number; apple: number; several: number };
  /** Accounts by where they were created. */
  signupPlatforms: { web: number; ios: number; unknown: number };
  /** Accounts signed in on each platform right now, and with push switched on. */
  reach: { iosUsers: number; webUsers: number; bothUsers: number; iosPush: number; webPush: number };
  modes: { path: number; audit: number };
  levels: { level: number; problems: number; cleanSolves: number }[];
  lessons: { exerciseId: string; learners: number; problems: number; cleanSolves: number; mastered: number }[];
  /** How many learners have mastered n lessons. */
  masteredCounts: { mastered: number; users: number }[];
  leagues: { tier: number; users: number; optedIn: number }[];
}

export type AdminPlatformFilter = "all" | ClientPlatform | "unknown";

export interface AdminFootprint {
  /** Live sessions, newest first. */
  sessions: { userAgent: string | null; ip: string | null; createdAt: Date; lastSeenAt: Date; expiresAt: Date }[];
  push: { platform: PushPlatform; userAgent: string | null; createdAt: Date; lastSuccessAt: Date | null; failureCount: number }[];
  providers: { provider: OAuthProvider; email: string; createdAt: Date }[];
  /** Newest first. */
  events: { kind: AccountEventKind; createdAt: Date }[];
  notifications: { total: number; unread: number };
}

export interface AdminRepositoryShape {
  overview(courseId: string, days: number, masteredAt: number): Db<AdminOverviewRows>;
  /** Newest first. Matches email, display name or username, case-insensitively. */
  listUsers(opts: { query: string; platform: AdminPlatformFilter; limit: number; offset: number; masteredAt: number }): Db<{ users: AdminUserRow[]; total: number }>;
  findUser(id: string, masteredAt: number): Db<AdminUserRow | undefined>;
  /** Where the account is signed in, what it has linked and what it has changed. */
  footprint(userId: string): Db<AdminFootprint>;
  /** Signs a user out everywhere. Returns how many sessions ended. */
  deleteSessions(userId: string): Db<number>;
}
export class AdminRepository extends Context.Tag("AdminRepository")<AdminRepository, AdminRepositoryShape>() {}

/* ---- Notifications ---- */

export type NotificationFilter = "all" | "unread" | "kept";

export interface NotificationRepositoryShape {
  /** Stores a notification; returns undefined when its dedupe key was already used. */
  create(userId: string, draft: NotificationDraft & { category: NotificationCategory; push: boolean; email: boolean }): Db<Notification | undefined>;
  /** Newest first, excluding dismissed. `before` is the cursor (created_at of the last item seen). */
  list(userId: string, opts: { filter: NotificationFilter; limit: number; before?: { createdAt: Date; id: string } | undefined }): Db<Notification[]>;
  counts(userId: string): Db<{ unseen: number; unread: number; kept: number; total: number }>;
  markAllSeen(userId: string): Db<void>;
  setRead(userId: string, id: string, read: boolean): Db<Notification | undefined>;
  markAllRead(userId: string): Db<number>;
  setKept(userId: string, id: string, kept: boolean): Db<Notification | undefined>;
  dismiss(userId: string, id: string): Db<boolean>;
  /** Dismisses every read notification that isn't kept. */
  dismissRead(userId: string): Db<number>;
  /** Reminders created since a time, for "one nudge a day". */
  countSince(userId: string, category: NotificationCategory, since: Date): Db<number>;
  /** Removes progress notifications (e.g. after a progress reset) so milestones can be earned again. */
  deleteCategory(userId: string, category: NotificationCategory): Db<void>;
  /** Leases a batch of notifications awaiting push delivery so concurrent workers don't double-send. */
  claimPush(limit: number, leaseMs: number): Db<Notification[]>;
  finishPush(id: string, status: "sent" | "skipped" | "failed" | "pending", retryAt?: Date): Db<void>;
  claimEmail(limit: number, leaseMs: number): Db<Notification[]>;
  finishEmail(id: string, status: "sent" | "skipped" | "failed" | "pending", retryAt?: Date): Db<void>;
  /** Deletes dismissed notifications and old read ones that aren't kept. */
  prune(): Db<number>;
}
export class NotificationRepository extends Context.Tag("NotificationRepository")<NotificationRepository, NotificationRepositoryShape>() {}

export interface NewPushSubscription {
  userId: string;
  platform: PushPlatform;
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  userAgent: string | null;
}

export interface PushSubscriptionRepositoryShape {
  /** Registers (or moves to this user) an endpoint/device token. */
  upsert(input: NewPushSubscription): Db<PushSubscription>;
  remove(userId: string, endpoint: string): Db<boolean>;
  listForUser(userId: string): Db<PushSubscription[]>;
  recordResult(id: string, ok: boolean): Db<void>;
  deleteById(id: string): Db<void>;
}
export class PushSubscriptionRepository extends Context.Tag("PushSubscriptionRepository")<PushSubscriptionRepository, PushSubscriptionRepositoryShape>() {}

/* ---- Pushes the admin sends by hand ---- */

/** One device registered for push, with the user agent it registered with. */
export interface AudienceDevice {
  /** The registration's id. */
  id: string;
  userId: string;
  platform: PushPlatform;
  userAgent: string | null;
}

export interface NewBroadcast {
  id: string;
  title: string;
  body: string;
  href: string | null;
  audience: Audience;
  /** The devices it's aimed at. One notification is stored for each learner among them. */
  devices: readonly AudienceDevice[];
  sentBy: string;
}

/** Devices by what became of the push there, and the learners who opened it. */
export interface BroadcastDelivery extends Record<BroadcastDeviceStatus, number> {
  opened: number;
}

export interface BroadcastRow {
  id: string;
  title: string;
  body: string;
  href: string | null;
  audience: Audience;
  learners: number;
  devices: number;
  /** The admin's name; null if that account has gone. */
  sentBy: string | null;
  createdAt: Date;
  delivery: BroadcastDelivery;
}

/** A learner a broadcast went to, with each of their devices it was aimed at. */
export interface BroadcastRecipient {
  userId: string;
  name: string;
  email: string;
  /** When they read it; null if they haven't, or once their copy of it has been cleared away. */
  openedAt: Date | null;
  devices: { platform: PushPlatform; userAgent: string | null; status: BroadcastDeviceStatus; settledAt: Date | null }[];
}

export interface BroadcastRepositoryShape {
  /**
   * Every device registered for push by the learners these rules allow. Which
   * of those devices an audience picks (platform, versions) is decided by the
   * caller, since it's read from each device's user agent.
   */
  devices(filter: { userIds?: readonly string[] | undefined; practised?: Practised | undefined; remindersOn: boolean }): Db<AudienceDevice[]>;
  /** How many learners have an account at all, with push on or not. */
  learners(): Db<number>;
  /**
   * Stores a broadcast, the devices it's aimed at and a notification for each
   * learner, all or nothing. Returns false, storing nothing, when a broadcast
   * with this id exists, so a retried request can't send the same push twice.
   */
  create(broadcast: NewBroadcast): Db<boolean>;
  find(id: string): Db<BroadcastRow | undefined>;
  /** Newest first. */
  recent(limit: number): Db<BroadcastRow[]>;
  /** The learners a broadcast went to, by name, a page at a time. `query` matches a name, email or username. */
  recipients(id: string, page: { query: string; limit: number; offset: number }): Db<{ recipients: BroadcastRecipient[]; total: number }>;
  /** The registrations of a learner that a broadcast is still to be pushed to. */
  awaiting(id: string, userId: string): Db<string[]>;
  /** Records what became of a broadcast on one device. */
  settleDevice(id: string, subscriptionId: string, status: BroadcastDeviceStatus): Db<void>;
  /** Records the same outcome for every device of a learner that a broadcast is still to be pushed to. */
  settleRest(id: string, userId: string, status: BroadcastDeviceStatus): Db<void>;
}
export class BroadcastRepository extends Context.Tag("BroadcastRepository")<BroadcastRepository, BroadcastRepositoryShape>() {}

/* ---- Emails the admin sends by hand ---- */

export interface NewEmailBroadcast {
  id: string;
  message: EmailMessage;
  audience: EmailAudience;
  /** The learners it's going to. */
  userIds: readonly string[];
  sentBy: string;
}

/** Learners by what became of the email for them. */
export type EmailDelivery = Record<EmailBroadcastStatus, number>;

export interface EmailBroadcastRow {
  id: string;
  message: EmailMessage;
  audience: EmailAudience;
  learners: number;
  /** The admin's name; null if that account has gone. */
  sentBy: string | null;
  createdAt: Date;
  delivery: EmailDelivery;
}

/** A learner an email went to, and how it fared. */
export interface EmailBroadcastRecipient {
  userId: string;
  name: string;
  email: string;
  status: EmailBroadcastStatus;
  settledAt: Date | null;
}

/** One email claimed from the outbox, with what it takes to write it. */
export interface ClaimedEmail {
  id: string;
  broadcastId: string;
  userId: string;
  /** How many times it has been tried, this one included. */
  attempts: number;
}

export interface EmailBroadcastRepositoryShape {
  /**
   * Every learner with a confirmed email that these rules allow, with what's
   * known of where they use FreeMathCamp. Which of them an audience picks by
   * platform and app version is decided by the caller, since that's read from
   * their user agents.
   */
  learners(filter: { userIds?: readonly string[] | undefined; practised?: Practised | undefined; joined?: Joined | undefined }): Db<AudienceLearner[]>;
  /**
   * Stores an email and a row for each learner it's going to, all or nothing.
   * Returns false, storing nothing, when one with this id exists, so a retried
   * request can't send the same email twice.
   */
  create(broadcast: NewEmailBroadcast): Db<boolean>;
  find(id: string): Db<EmailBroadcastRow | undefined>;
  /** Newest first. */
  recent(limit: number): Db<EmailBroadcastRow[]>;
  /** What an email said and who it was for, without the counts: all the worker needs. */
  content(id: string): Db<{ message: EmailMessage; audience: EmailAudience } | undefined>;
  /** The learners an email went to, by name, a page at a time. `query` matches a name, email or username; `status` keeps those it fared one way for. */
  recipients(id: string, page: { query: string; status?: EmailBroadcastStatus | undefined; limit: number; offset: number }): Db<{ recipients: EmailBroadcastRecipient[]; total: number }>;
  /** Leases a batch of emails awaiting delivery so concurrent workers don't double-send. */
  claim(limit: number, leaseMs: number): Db<ClaimedEmail[]>;
  finish(id: string, status: EmailBroadcastStatus, retryAt?: Date): Db<void>;
  /** Puts an email's failed sends back in the outbox. Returns how many. */
  retryFailed(id: string): Db<number>;
}
export class EmailBroadcastRepository extends Context.Tag("EmailBroadcastRepository")<EmailBroadcastRepository, EmailBroadcastRepositoryShape>() {}

/** A lease so a background job runs on one API instance at a time. */
export interface JobLeaseRepositoryShape {
  acquire(name: string, holder: string, ttlMs: number): Db<boolean>;
  release(name: string, holder: string): Db<void>;
}
export class JobLeaseRepository extends Context.Tag("JobLeaseRepository")<JobLeaseRepository, JobLeaseRepositoryShape>() {}

export interface ReminderCandidate {
  user: User;
  lastPracticedAt: Date | null;
}
export interface ReminderRepositoryShape {
  /** Verified learners with reminders switched on, with when they last practised. */
  candidates(): Db<ReminderCandidate[]>;
  /** Problems solved and lessons first mastered in the window. */
  activitySince(userId: string, since: Date): Db<{ problems: number; mastered: number }>;
}
export class ReminderRepository extends Context.Tag("ReminderRepository")<ReminderRepository, ReminderRepositoryShape>() {}

export interface PushMessage {
  id: string;
  kind: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  /** Unread count, for the app icon badge. */
  badge: number;
}
/** "gone": the endpoint is permanently invalid and should be removed. */
export type PushResult = "ok" | "gone" | "retry" | "unsupported";
export interface PushGatewayShape {
  readonly webPublicKey: string | null;
  readonly enabled: { web: boolean; ios: boolean };
  send(subscription: PushSubscription, message: PushMessage): Effect.Effect<PushResult>;
}
export class PushGateway extends Context.Tag("PushGateway")<PushGateway, PushGatewayShape>() {}
