import type { LearningMode } from "@fmc/curriculum";
import type { ClientPlatform, SignupMethod } from "../../domain/devices";
import type { Audience } from "../../domain/broadcasts";
import type { EmailAudience, EmailMessage } from "../../domain/email-broadcasts";
import type { StoredTopicPreferences } from "../../domain/notifications";
import type { ColumnType, Generated, Insertable, Selectable, Updateable } from "kysely";

type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type Json<T> = ColumnType<T, string, string>;

export interface UsersTable {
  id: Generated<string>;
  email: string;
  display_name: string;
  password_hash: string | null;
  avatar_url: string | null;
  email_verified_at: Timestamp | null;
  daily_goal: Generated<number>;
  learning_mode: Generated<LearningMode>;
  onboarded_at: Timestamp | null;
  timezone: Generated<string>;
  notify_reminders: Generated<boolean>;
  notify_progress: Generated<boolean>;
  /** Every optional email (reminders, summaries, milestones); security notices ignore it. */
  notify_email_reminders: Generated<boolean>;
  /** Per-topic choices the learner changed; see TOPICS in domain/notifications.ts. */
  notification_topics: ColumnType<StoredTopicPreferences, string | undefined, string>;
  reminder_hour_from: Generated<number>;
  reminder_hour_to: Generated<number>;
  email_unsubscribe_token: Generated<string>;
  created_at: Generated<Date>;
  last_active_at: Timestamp | null;
  /** IP of the most recent sign-in; a different one raises a new-sign-in notice. */
  last_login_ip: string | null;
  /** Public handle, unique regardless of case. Null until chosen. */
  username: string | null;
  league_opt_in: Generated<boolean>;
  /** Index into TIERS in domain/leagues.ts. */
  league_tier: Generated<number>;
  /** Where the account was created: the iOS app or the web. Null for accounts older than this column. */
  signup_platform: ClientPlatform | null;
  /** How the account was created. A password or another provider may have been added since. */
  signup_method: SignupMethod | null;
  /** The user agent of the request that created the account (see domain/devices.ts). */
  signup_user_agent: string | null;
}

export type AccountEventKind = "name_changed" | "username_changed" | "password_changed" | "progress_reset" | "sessions_revoked" | "mode_changed";

export interface AccountEventsTable {
  id: Generated<string>;
  user_id: string;
  kind: AccountEventKind;
  created_at: Generated<Date>;
}

export interface EmailVerificationTokensTable {
  /** SHA-256 of the token in the emailed link. */
  id: string;
  user_id: string;
  expires_at: Timestamp;
  created_at: Generated<Date>;
}

export interface PasswordResetTokensTable {
  /** SHA-256 of the token in the emailed reset link. */
  id: string;
  user_id: string;
  expires_at: Timestamp;
  created_at: Generated<Date>;
}

/** Third-party sign-in providers: Google (web and iOS) and Sign in with Apple (iOS). */
export type OAuthProvider = "google" | "apple";

export interface OAuthAccountsTable {
  provider: OAuthProvider;
  provider_user_id: string;
  user_id: string;
  email: string;
  /** Apple only: the refresh token, so deleting the account can revoke it. */
  refresh_token: string | null;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  /** SHA-256 of the session token; the raw token only ever lives in the cookie. */
  id: string;
  user_id: string;
  created_at: Generated<Date>;
  expires_at: Timestamp;
  last_seen_at: Generated<Date>;
  user_agent: string | null;
  ip: string | null;
}

export interface ExerciseProgressTable {
  user_id: string;
  course_id: string;
  exercise_id: string;
  mastery: number;
  struggle: number;
  items_seen: number;
  clean_solves: number;
  wrong_attempts: number;
  reveals: number;
  hints_used: number;
  total_time_ms: number;
  sessions_completed: number;
  ease: number;
  interval_days: number;
  review_count: number;
  due_at: Timestamp | null;
  first_practiced_at: Timestamp | null;
  last_practiced_at: Timestamp | null;
  lesson_viewed_at: Timestamp | null;
  updated_at: Generated<Date>;
}

export interface PracticeItem {
  seed: number;
  level: 1 | 2 | 3;
}

export interface PracticeSessionsTable {
  id: Generated<string>;
  user_id: string;
  course_id: string;
  exercise_id: string;
  mode: "learn" | "review" | "challenge";
  status: "active" | "completed" | "abandoned";
  target_items: number;
  items: Json<PracticeItem[]>;
  mastery_before: number;
  mastery_after: number | null;
  started_at: Generated<Date>;
  completed_at: Timestamp | null;
}

export interface ItemResultsTable {
  session_id: string;
  item_index: number;
  user_id: string;
  course_id: string;
  exercise_id: string;
  level: number;
  wrong_attempts: number;
  revealed: boolean;
  hints_used: number;
  time_ms: number;
  struggle: number;
  clean_solve: boolean;
  mastery_after: number;
  /** League XP earned by this problem (domain/leagues.ts xpFor). */
  xp: Generated<number>;
  resolved_at: Generated<Date>;
}

export interface AttemptsTable {
  id: Generated<string>;
  session_id: string;
  user_id: string;
  item_index: number;
  answer: string;
  correct: boolean;
  time_ms: number;
  created_at: Generated<Date>;
}

export type NotificationCategory = "account" | "progress" | "reminder";
export type PushStatus = "pending" | "sent" | "skipped" | "failed";

export interface NotificationsTable {
  id: Generated<string>;
  user_id: string;
  kind: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  data: ColumnType<Record<string, unknown>, string | undefined, string>;
  dedupe_key: string | null;
  created_at: Generated<Date>;
  seen_at: Timestamp | null;
  read_at: Timestamp | null;
  kept_at: Timestamp | null;
  dismissed_at: Timestamp | null;
  push_status: Generated<PushStatus>;
  push_attempts: Generated<number>;
  push_next_at: Generated<Date>;
  email_status: Generated<PushStatus>;
  email_attempts: Generated<number>;
  email_next_at: Generated<Date>;
  /** The admin's push this came from, if it did; its audience says which devices get it. */
  broadcast_id: string | null;
}

/** A push the admin wrote and sent to an audience; see migration 0017. */
export interface PushBroadcastsTable {
  id: Generated<string>;
  title: string;
  body: string;
  href: string | null;
  audience: Json<Audience>;
  /** Learners and devices it went to, counted when it was sent. */
  learners: number;
  devices: number;
  sent_by: string | null;
  created_at: Generated<Date>;
}

export type PushPlatform = "web" | "ios";

/**
 * What became of a push on one device: still going out, pushed, couldn't be
 * delivered, the device is no longer registered, or it wasn't tried (the
 * learner had read it already, or this server can't push to that platform).
 */
export type BroadcastDeviceStatus = "pending" | "sent" | "failed" | "gone" | "skipped";

/** A device a broadcast was aimed at, as it described itself when the push was sent. */
export interface PushBroadcastDevicesTable {
  id: Generated<string>;
  broadcast_id: string;
  user_id: string;
  /** The push_subscriptions row at the time; it may have gone since. */
  subscription_id: string;
  platform: PushPlatform;
  user_agent: string | null;
  status: Generated<BroadcastDeviceStatus>;
  settled_at: Timestamp | null;
}

/** An email the admin wrote and sent to an audience; see migration 0018. */
export interface EmailBroadcastsTable {
  id: Generated<string>;
  subject: string;
  message: Json<EmailMessage>;
  audience: Json<EmailAudience>;
  /** Learners it went to, counted when it was sent. */
  learners: number;
  sent_by: string | null;
  created_at: Generated<Date>;
}

/**
 * What became of an email for one learner: still going out, handed to the mail
 * provider, couldn't be delivered, or not sent (they turned optional emails off
 * before it went).
 */
export type EmailBroadcastStatus = "pending" | "sent" | "failed" | "skipped";

/** A learner an email is going to, and the outbox the email worker drains. */
export interface EmailBroadcastRecipientsTable {
  id: Generated<string>;
  broadcast_id: string;
  user_id: string;
  status: Generated<EmailBroadcastStatus>;
  attempts: Generated<number>;
  next_at: Generated<Date>;
  settled_at: Timestamp | null;
}

export interface PushSubscriptionsTable {
  id: Generated<string>;
  user_id: string;
  platform: PushPlatform;
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  user_agent: string | null;
  created_at: Generated<Date>;
  last_success_at: Timestamp | null;
  failure_count: Generated<number>;
}

export interface JobLeasesTable {
  name: string;
  locked_until: Date;
  holder: string;
}

export interface LeagueCohortsTable {
  id: Generated<string>;
  /** Monday (UTC) the week starts, YYYY-MM-DD. */
  week_start: ColumnType<string, string, string>;
  tier: number;
  created_at: Generated<Date>;
  finalized_at: Timestamp | null;
}

export interface LeagueMembersTable {
  week_start: ColumnType<string, string, string>;
  user_id: string;
  cohort_id: string;
  tier: number;
  xp: Generated<number>;
  xp_at: Generated<Date>;
  result: "promoted" | "stayed" | "demoted" | null;
  final_rank: number | null;
}

/** One stretch of use of the site; active_ms only counts time the page was visible and in use. */
export interface SiteVisitsTable {
  id: string;
  user_id: string;
  started_at: Generated<Date>;
  last_seen_at: Generated<Date>;
  active_ms: Generated<number>;
}

/** A crash or error report from the iOS app; see migration 0016. */
export interface CrashReportsTable {
  id: Generated<string>;
  install_id: string | null;
  kind: string;
  message: string;
  stack: string | null;
  platform: string;
  app_version: string | null;
  build: string | null;
  os_version: string | null;
  device: string | null;
  route: string | null;
  link: string | null;
  details: unknown;
  occurred_at: Date;
  received_at: Generated<Date>;
}

export interface DB {
  users: UsersTable;
  oauth_accounts: OAuthAccountsTable;
  email_verification_tokens: EmailVerificationTokensTable;
  password_reset_tokens: PasswordResetTokensTable;
  account_events: AccountEventsTable;
  sessions: SessionsTable;
  exercise_progress: ExerciseProgressTable;
  practice_sessions: PracticeSessionsTable;
  item_results: ItemResultsTable;
  attempts: AttemptsTable;
  notifications: NotificationsTable;
  push_subscriptions: PushSubscriptionsTable;
  push_broadcasts: PushBroadcastsTable;
  push_broadcast_devices: PushBroadcastDevicesTable;
  email_broadcasts: EmailBroadcastsTable;
  email_broadcast_recipients: EmailBroadcastRecipientsTable;
  job_leases: JobLeasesTable;
  league_cohorts: LeagueCohortsTable;
  league_members: LeagueMembersTable;
  site_visits: SiteVisitsTable;
  crash_reports: CrashReportsTable;
}

export type User = Selectable<UsersTable>;
export type NewUser = Insertable<UsersTable>;
export type ExerciseProgress = Selectable<ExerciseProgressTable>;
export type ExerciseProgressUpdate = Updateable<ExerciseProgressTable>;
export type PracticeSession = Selectable<PracticeSessionsTable>;
export type ItemResult = Selectable<ItemResultsTable>;
export type Notification = Selectable<NotificationsTable>;
export type PushSubscription = Selectable<PushSubscriptionsTable>;
