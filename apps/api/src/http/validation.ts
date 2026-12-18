import { LEARNING_MODES } from "@fmc/curriculum";
import { Effect, ParseResult, Schema } from "effect";
import { ValidationError } from "../domain/errors";
import { isPushLink, PRACTISED, VERSION_OPS } from "../domain/broadcasts";
import { EMAIL_PLATFORMS, JOINED } from "../domain/email-broadcasts";
import { EMAIL_ART } from "../infrastructure/email/templates";
import { TOPIC_IDS, type NotificationTopic } from "../domain/notifications";

/** Decodes untrusted input, failing with a readable ValidationError. */
export const decode = <A, I>(schema: Schema.Schema<A, I>, input: unknown) =>
  Schema.decodeUnknown(schema, { errors: "all", onExcessProperty: "ignore" })(input).pipe(
    Effect.mapError((e) => {
      const issues = ParseResult.ArrayFormatter.formatErrorSync(e).map((i) => ({ path: i.path.join("."), message: i.message }));
      return new ValidationError({ message: issues[0]?.message ?? "Invalid request.", issues });
    }),
  );

const trimmed = (max: number) => Schema.Trim.pipe(Schema.maxLength(max));

export const Email = trimmed(254).pipe(
  Schema.pattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: () => "Enter a valid email address." }),
);

export const Password = Schema.String.pipe(
  Schema.minLength(10, { message: () => "Password must be at least 10 characters." }),
  Schema.maxLength(128, { message: () => "Password must be at most 128 characters." }),
  Schema.filter((p) => /[a-zA-Z]/.test(p) && /[^a-zA-Z]/.test(p), { message: () => "Use a mix of letters and numbers or symbols." }),
);

export const DisplayName = trimmed(60).pipe(Schema.minLength(1, { message: () => "Tell us what to call you." }));

export const Username = Schema.Trim.pipe(
  Schema.pattern(/^[A-Za-z][A-Za-z0-9_]{2,19}$/, { message: () => "Usernames are 3–20 letters, numbers or underscores, starting with a letter." }),
);

export const RegisterBody = Schema.Struct({ email: Email, password: Password, displayName: DisplayName, username: Username });
export const UsernameBody = Schema.Struct({ username: Username });
export const UsernameQuery = Schema.Struct({ username: Username });
export const LeagueOptInBody = Schema.Struct({ optIn: Schema.Boolean });
export const GoogleIdTokenBody = Schema.Struct({ idToken: Schema.String.pipe(Schema.minLength(20), Schema.maxLength(4096)) });
export const AppleIdTokenBody = Schema.Struct({
  identityToken: Schema.String.pipe(Schema.minLength(20), Schema.maxLength(4096)),
  nonce: Schema.String.pipe(Schema.minLength(16), Schema.maxLength(128)),
  name: Schema.optional(Schema.String.pipe(Schema.maxLength(120))),
  /** Exchanged for a refresh token, so deleting the account can revoke it. */
  authorizationCode: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
});
export const LoginBody = Schema.Struct({ email: Email, password: Schema.String.pipe(Schema.maxLength(128)) });
export const ProfileBody = Schema.Struct({ displayName: DisplayName });
const TopicPreferencePatch = Schema.partial(Schema.Struct({ enabled: Schema.Boolean, push: Schema.Boolean, email: Schema.Boolean }));
export const PreferencesBody = Schema.Struct({
  dailyGoal: Schema.optional(Schema.Int.pipe(Schema.between(1, 100, { message: () => "Pick a daily goal between 1 and 100 problems." }))),
  learningMode: Schema.optional(Schema.Literal(...LEARNING_MODES)),
  timezone: Schema.optional(Schema.String.pipe(Schema.minLength(1), Schema.maxLength(64))),
  notifyReminders: Schema.optional(Schema.Boolean),
  notifyProgress: Schema.optional(Schema.Boolean),
  notifyEmailReminders: Schema.optional(Schema.Boolean),
  /** Only the topics and channels being changed; everything else is left as it is. */
  notificationTopics: Schema.optional(Schema.partial(Schema.Struct(Object.fromEntries(TOPIC_IDS.map((t) => [t, TopicPreferencePatch])) as Record<NotificationTopic, typeof TopicPreferencePatch>))),
  reminderHours: Schema.optional(
    Schema.Struct({ from: Schema.Int.pipe(Schema.between(0, 23)), to: Schema.Int.pipe(Schema.between(1, 24)) }).pipe(
      Schema.filter((w) => w.from < w.to, { message: () => "Reminder hours must end after they start." }),
    ),
  ),
});
export const ChangePasswordBody = Schema.Struct({
  currentPassword: Schema.optional(Schema.String.pipe(Schema.maxLength(128))),
  newPassword: Password,
});
export const ResetProgressBody = Schema.Struct({ courseId: Schema.String.pipe(Schema.pattern(/^[a-z0-9-]{1,64}$/)) });
export const DeleteAccountBody = Schema.Struct({
  confirmEmail: Schema.String.pipe(Schema.maxLength(254)),
  password: Schema.optional(Schema.String.pipe(Schema.maxLength(128))),
});
export const VerifyEmailBody = Schema.Struct({ token: Schema.String.pipe(Schema.minLength(20), Schema.maxLength(100)) });
export const ForgotPasswordBody = Schema.Struct({ email: Email });
const ResetToken = Schema.String.pipe(Schema.minLength(20, { message: () => "This reset link isn't complete." }), Schema.maxLength(100, { message: () => "This reset link isn't valid." }));
export const ResetTokenBody = Schema.Struct({ token: ResetToken });
export const ResetPasswordBody = Schema.Struct({ token: ResetToken, password: Password });

const Slug = Schema.String.pipe(Schema.pattern(/^[a-z0-9-]{1,64}$/));
const Index = Schema.Int.pipe(Schema.between(0, 50));
const TimeMs = Schema.Int.pipe(Schema.between(0, 24 * 3_600_000));
const Hints = Schema.Int.pipe(Schema.between(0, 10));

export const CourseParams = Schema.Struct({ courseId: Slug });
export const ExerciseParams = Schema.Struct({ courseId: Slug, exerciseId: Slug });
export const SessionParams = Schema.Struct({ sessionId: Schema.UUID });
export const ItemParams = Schema.Struct({ sessionId: Schema.UUID, index: Schema.NumberFromString.pipe(Schema.int(), Schema.between(0, 50)) });
export const StartPracticeBody = Schema.Struct({
  courseId: Slug,
  exerciseId: Slug,
  mode: Schema.optionalWith(Schema.Literal("learn", "review", "challenge"), { default: () => "learn" as const }),
});
export const AttemptBody = Schema.Struct({ index: Index, answer: Schema.String.pipe(Schema.maxLength(200)), timeMs: TimeMs, hintsUsed: Hints });
export const RevealBody = Schema.Struct({ index: Index, timeMs: TimeMs, hintsUsed: Hints });

/** A heartbeat carries at most one flush interval of active time (the client sends every 30s). */
export const ActivityBody = Schema.Struct({ visitId: Schema.UUID, activeMs: Schema.Int.pipe(Schema.between(1, 60_000)) });

/* ---- Notifications ---- */

export const NotificationListQuery = Schema.Struct({
  filter: Schema.optionalWith(Schema.Literal("all", "unread", "kept"), { default: () => "all" as const }),
  cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(200))),
  limit: Schema.optional(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 50))),
});
export const NotificationParams = Schema.Struct({ id: Schema.UUID });
export const NotificationReadBody = Schema.Struct({ read: Schema.Boolean });
export const NotificationKeepBody = Schema.Struct({ kept: Schema.Boolean });

/**
 * The server POSTs to registered endpoints, so only the browsers' own push
 * services are accepted (no arbitrary URLs: that would be an SSRF vector).
 */
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:\d+)?\//;
const WebEndpoint = Schema.String.pipe(
  Schema.maxLength(1000),
  Schema.filter((u) => PUSH_HOSTS.test(u), { message: () => "Unsupported push service." }),
);
const Base64Url = (max: number) => Schema.String.pipe(Schema.pattern(/^[A-Za-z0-9_-]+=*$/), Schema.maxLength(max));
const ApnsToken = Schema.String.pipe(Schema.pattern(/^[0-9a-fA-F]{64,200}$/, { message: () => "Invalid device token." }));

export const PushSubscribeBody = Schema.Union(
  Schema.Struct({ platform: Schema.Literal("web"), endpoint: WebEndpoint, keys: Schema.Struct({ p256dh: Base64Url(200), auth: Base64Url(100) }) }),
  Schema.Struct({ platform: Schema.Literal("ios"), token: ApnsToken }),
);
export const PushUnsubscribeBody = Schema.Union(Schema.Struct({ endpoint: WebEndpoint }), Schema.Struct({ token: ApnsToken }));

export const UnsubscribeQuery = Schema.Struct({ token: Schema.UUID });

/* ---- Admin ---- */

export const AdminUsersQuery = Schema.Struct({
  q: Schema.optionalWith(Schema.String.pipe(Schema.maxLength(100)), { default: () => "" }),
  page: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 10_000)), { default: () => 1 }),
  pageSize: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 100)), { default: () => 25 }),
  /** Where the account was created. */
  platform: Schema.optionalWith(Schema.Literal("all", "web", "ios", "unknown"), { default: () => "all" as const }),
});
export const AdminUserParams = Schema.Struct({ id: Schema.UUID });

const CRASH_KINDS = ["js_fatal", "js_error", "render", "native_crash", "hang"] as const;
/** Free text from the app, cut to length rather than refused: a long stack is still worth keeping. */
const clipped = (max: number) => Schema.String.pipe(Schema.transform(Schema.String, { strict: true, decode: (s) => s.slice(0, max), encode: (s) => s }));
const optionalText = (max: number) => Schema.optional(Schema.NullOr(clipped(max)));
/** A crash or error report from the iOS app (POST /api/crash-reports). The whole body is capped at 20 kB by the JSON parser. */
export const CrashReportBody = Schema.Struct({
  installId: Schema.optional(Schema.NullOr(Schema.UUID)),
  kind: Schema.Literal(...CRASH_KINDS),
  message: clipped(1_000),
  stack: optionalText(8_000),
  platform: Schema.optionalWith(Schema.Literal("ios"), { default: () => "ios" as const }),
  appVersion: optionalText(20),
  build: optionalText(20),
  osVersion: optionalText(40),
  device: optionalText(80),
  route: optionalText(300),
  link: optionalText(500),
  details: Schema.optional(Schema.NullOr(Schema.Record({ key: Schema.String, value: Schema.Unknown }))),
  occurredAt: Schema.optional(Schema.Date),
});
export const CrashReportsQuery = Schema.Struct({
  kind: Schema.optional(Schema.Literal(...CRASH_KINDS)),
  limit: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 200)), { default: () => 50 }),
});
export const AdminUserCourseParams = Schema.Struct({ id: Schema.UUID, courseId: Slug });
/** Without a password, a temporary one is generated. */
export const AdminPasswordBody = Schema.Struct({ password: Schema.optional(Password) });
export const AdminDeleteBody = Schema.Struct({ confirmEmail: Schema.String.pipe(Schema.maxLength(254)) });

/* ---- Admin: pushes sent by hand ---- */

const VersionRule = Schema.Struct({
  op: Schema.Literal(...VERSION_OPS),
  version: Schema.String.pipe(Schema.pattern(/^\d{1,5}(\.\d{1,5}){0,3}$/, { message: () => "Versions look like 1.5 or 1.5.2." })),
});
/** Who a push goes to; see Audience in domain/broadcasts.ts. */
export const BroadcastAudience = Schema.Struct({
  userIds: Schema.optional(Schema.Array(Schema.UUID).pipe(Schema.maxItems(500, { message: () => "Choose at most 500 learners, or use a segment." }))),
  platform: Schema.optionalWith(Schema.Literal("all", "ios", "web"), { default: () => "all" as const }),
  appVersion: Schema.optional(VersionRule),
  osVersion: Schema.optional(VersionRule),
  deviceKind: Schema.optional(Schema.Literal("phone", "tablet")),
  practised: Schema.optional(Schema.Literal(...PRACTISED)),
  respectReminders: Schema.optionalWith(Schema.Boolean, { default: () => true }),
});
export const BroadcastAudienceBody = Schema.Struct({ audience: BroadcastAudience });
/** Where a tap leads: a page of the site or an https address elsewhere; see isPushLink. */
const PushLink = Schema.String.pipe(
  Schema.maxLength(300),
  Schema.filter(isPushLink, { message: () => "Links are a path on the site, such as /learn, or an https:// address." }),
);
export const BroadcastParams = Schema.Struct({ id: Schema.UUID });
/** Paging and search through the learners a broadcast went to. */
export const BroadcastRecipientsQuery = Schema.Struct({
  q: Schema.optionalWith(Schema.String.pipe(Schema.maxLength(100)), { default: () => "" }),
  page: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 10_000)), { default: () => 1 }),
  pageSize: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 100)), { default: () => 25 }),
});
export const BroadcastBody = Schema.Struct({
  /** Made up by the sender, so a request that's retried can't send the push twice. */
  id: Schema.optional(Schema.UUID),
  title: trimmed(80).pipe(Schema.minLength(1, { message: () => "Give the push a title." })),
  body: trimmed(300).pipe(Schema.minLength(1, { message: () => "Write the message." })),
  href: Schema.optionalWith(Schema.NullOr(PushLink), { default: () => null }),
  audience: BroadcastAudience,
});

/* ---- Admin: emails sent by hand ---- */

/** Who an email goes to; see EmailAudience in domain/email-broadcasts.ts. */
export const EmailAudience = Schema.Struct({
  userIds: Schema.optional(Schema.Array(Schema.UUID).pipe(Schema.maxItems(500, { message: () => "Choose at most 500 learners, or use a segment." }))),
  platform: Schema.optionalWith(Schema.Literal(...EMAIL_PLATFORMS), { default: () => "all" as const }),
  appVersion: Schema.optional(VersionRule),
  practised: Schema.optional(Schema.Literal(...PRACTISED)),
  joined: Schema.optional(Schema.Literal(...JOINED)),
  respectOptOut: Schema.optionalWith(Schema.Boolean, { default: () => true }),
});
export const EmailAudienceBody = Schema.Struct({ audience: EmailAudience });
/** One line of text: a subject or heading can't carry a line break into a header or the layout. */
const line = (max: number, empty: string) =>
  trimmed(max).pipe(
    Schema.minLength(1, { message: () => empty }),
    Schema.filter((s) => !/[\r\n]/.test(s), { message: () => "Keep this to one line." }),
  );
/** What an email says; see EmailMessage in domain/email-broadcasts.ts. */
export const EmailMessage = Schema.Struct({
  subject: line(120, "Give the email a subject."),
  preheader: Schema.optionalWith(Schema.NullOr(trimmed(150)), { default: () => null }),
  eyebrow: line(40, "Give the email a label, such as What's new."),
  heading: line(90, "Give the email a heading."),
  body: trimmed(5000).pipe(Schema.minLength(1, { message: () => "Write the message." })),
  art: Schema.Literal(...EMAIL_ART),
  button: Schema.Struct({ label: line(40, "Give the button a label."), href: PushLink }),
  greeting: Schema.optionalWith(Schema.Boolean, { default: () => true }),
  progress: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
/** A preview or a test: the message, and whether it's written as an optional email (with an unsubscribe link) or a notice. */
export const EmailDraftBody = Schema.Struct({ message: EmailMessage, optional: Schema.optionalWith(Schema.Boolean, { default: () => true }) });
export const EmailBroadcastBody = Schema.Struct({
  /** Made up by the sender, so a request that's retried can't send the email twice. */
  id: Schema.optional(Schema.UUID),
  message: EmailMessage,
  audience: EmailAudience,
});
export const EmailBroadcastParams = Schema.Struct({ id: Schema.UUID });
/** Paging and search through the learners an email went to, optionally only those it fared one way for. */
export const EmailRecipientsQuery = Schema.Struct({
  q: Schema.optionalWith(Schema.String.pipe(Schema.maxLength(100)), { default: () => "" }),
  status: Schema.optional(Schema.Literal("pending", "sent", "failed", "skipped")),
  page: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 10_000)), { default: () => 1 }),
  pageSize: Schema.optionalWith(Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 100)), { default: () => 25 }),
});
