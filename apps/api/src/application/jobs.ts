import { courses } from "@fmc/curriculum";
import { Effect } from "effect";
import { AppConfig } from "../config/config";
import { resolveTopics, TOPIC_EMAIL_LABEL, topicOf, type NotificationKind } from "../domain/notifications";
import { inReminderWindow, localClock, isValidTimeZone, planReminder } from "../domain/reminders";
import { notificationEmail } from "../infrastructure/email/templates";
import type { BroadcastDeviceStatus, Notification } from "../infrastructure/db/schema";
import { streaks } from "./analytics";
import { emailProgress } from "./email-progress";
import { learnerQueues } from "./learning";
import { channelsFor, notify } from "./notifications";
import {
  AnalyticsRepository,
  BroadcastRepository,
  EmailSender,
  JobLeaseRepository,
  NotificationRepository,
  PushGateway,
  PushSubscriptionRepository,
  ReminderRepository,
  UserRepository,
  type PushResult,
} from "./ports";

const COURSE_ID = courses[0]!.id;
const MAX_PUSH_ATTEMPTS = 5;
/** A push that couldn't go out within a day is no longer worth interrupting someone for. */
const PUSH_STALE_MS = 24 * 3_600_000;

/**
 * Drains the push outbox: each pending notification goes to every device the
 * learner registered, or, for a push the admin sent, to the devices it was
 * aimed at (the iOS app, a range of app versions), with what became of it on
 * each one kept for the admin to see. Transient failures retry with backoff;
 * endpoints the push service reports as gone are deleted. Safe to run on
 * several instances at once.
 */
export const deliverPendingPush = Effect.gen(function* () {
  const repo = yield* NotificationRepository;
  const subscriptions = yield* PushSubscriptionRepository;
  const gateway = yield* PushGateway;
  const broadcasts = yield* BroadcastRepository;
  const batch = yield* repo.claimPush(50, 2 * 60_000);
  const badges = new Map<string, number>();

  const deliver = (n: Notification) =>
    Effect.gen(function* () {
      const broadcast = n.broadcast_id;
      /** Closes the record of a broadcast on the learner's devices that are still waiting for it. */
      const settleRest = (status: BroadcastDeviceStatus) => (broadcast ? broadcasts.settleRest(broadcast, n.user_id, status) : Effect.void);
      if (n.dismissed_at || n.read_at || Date.now() - n.created_at.getTime() > PUSH_STALE_MS) {
        yield* settleRest("skipped");
        return yield* repo.finishPush(n.id, "skipped");
      }
      const registered = yield* subscriptions.listForUser(n.user_id);
      const aimed = broadcast ? yield* broadcasts.awaiting(broadcast, n.user_id) : null;
      const subs = aimed ? registered.filter((s) => aimed.includes(s.id)) : registered;
      // A device that signed out or changed its token since the push was sent can't be reached any more.
      if (broadcast && aimed) yield* Effect.forEach(aimed.filter((id) => !subs.some((s) => s.id === id)), (id) => broadcasts.settleDevice(broadcast, id, "gone"), { discard: true });
      if (subs.length === 0) return yield* repo.finishPush(n.id, "skipped");
      if (!badges.has(n.user_id)) badges.set(n.user_id, (yield* repo.counts(n.user_id)).unread);
      const message = { id: n.id, kind: n.kind, category: n.category, title: n.title, body: n.body, href: n.href, badge: badges.get(n.user_id) ?? 0 };

      const results = yield* Effect.forEach(
        subs,
        (sub) =>
          gateway.send(sub, message).pipe(
            Effect.tap((r: PushResult) =>
              r === "gone" ? subscriptions.deleteById(sub.id) : r === "unsupported" ? Effect.void : subscriptions.recordResult(sub.id, r === "ok"),
            ),
            // "retry" stays open: it's tried again below, or closed as failed when there are no tries left.
            Effect.tap((r: PushResult) => (broadcast && r !== "retry" ? broadcasts.settleDevice(broadcast, sub.id, r === "ok" ? "sent" : r === "gone" ? "gone" : "skipped") : Effect.void)),
          ),
        { concurrency: 4 },
      );
      if (!results.includes("ok") && results.includes("retry") && n.push_attempts < MAX_PUSH_ATTEMPTS)
        return yield* repo.finishPush(n.id, "pending", new Date(Date.now() + 30_000 * 2 ** n.push_attempts));
      // Once the push has reached one of the learner's devices it isn't sent again, so a device that needed another try doesn't get it.
      yield* settleRest("failed");
      return yield* repo.finishPush(n.id, results.includes("ok") ? "sent" : results.includes("retry") ? "failed" : "skipped");
    }).pipe(Effect.catchAll((e) => Effect.logWarning(`push for ${n.id} failed`, e)));

  yield* Effect.forEach(batch, deliver, { concurrency: 8, discard: true });
  return batch.length;
});

/**
 * Drains the email outbox. Security notices always go out; optional emails are
 * dropped if the learner already read them in the app or has since turned that
 * email (or all optional email) off.
 */
export const deliverPendingEmail = Effect.gen(function* () {
  const repo = yield* NotificationRepository;
  const users = yield* UserRepository;
  const sender = yield* EmailSender;
  const { webOrigin } = yield* AppConfig;
  const batch = yield* repo.claimEmail(20, 5 * 60_000);

  const deliver = (n: Notification) =>
    Effect.gen(function* () {
      const user = yield* users.findById(n.user_id);
      const topic = topicOf(n.kind as NotificationKind);
      const optional = n.category !== "account";
      const stale = Date.now() - n.created_at.getTime() > (optional ? 12 : 48) * 3_600_000;
      if (!user || stale || (optional && (n.read_at || n.dismissed_at || !channelsFor(user, n.kind as NotificationKind)?.email))) return yield* repo.finishEmail(n.id, "skipped");
      const unsubscribe = optional ? `${webOrigin}/unsubscribe?token=${user.email_unsubscribe_token}` : undefined;
      const progress = yield* emailProgress(user);
      const email = notificationEmail({
        name: user.display_name,
        kind: n.kind,
        title: n.title,
        body: n.body,
        data: n.data,
        createdAt: n.created_at,
        timeZone: user.timezone,
        link: `${webOrigin}${n.href ?? "/learn"}`,
        reminder: optional,
        ...(topic && { topic: TOPIC_EMAIL_LABEL[topic] }),
        unsubscribe,
        oneClickUnsubscribe: optional ? `${webOrigin}/api/email/unsubscribe?token=${user.email_unsubscribe_token}` : undefined,
        settings: `${webOrigin}/settings#notifications`,
        origin: webOrigin,
        progress,
      });
      yield* sender.send({ to: user.email, ...email }).pipe(
        Effect.flatMap(() => repo.finishEmail(n.id, "sent")),
        Effect.catchTag("EmailDeliveryError", () =>
          n.email_attempts < 4 ? repo.finishEmail(n.id, "pending", new Date(Date.now() + 60_000 * 4 ** n.email_attempts)) : repo.finishEmail(n.id, "failed"),
        ),
      );
    }).pipe(Effect.catchAll((e) => Effect.logWarning(`email for ${n.id} failed`, e)));

  yield* Effect.forEach(batch, deliver, { concurrency: 4, discard: true });
  return batch.length;
});

/**
 * Looks at every learner with reminders on and, inside their local daytime
 * window, sends at most one well-timed nudge (see `planReminder`).
 */
export const runReminders = (now = new Date()) =>
  Effect.gen(function* () {
    const candidates = yield* Effect.flatMap(ReminderRepository, (r) => r.candidates());
    const notifications = yield* NotificationRepository;
    const reminders = yield* ReminderRepository;
    const analytics = yield* AnalyticsRepository;
    let sent = 0;

    for (const { user, lastPracticedAt } of candidates) {
      const timeZone = isValidTimeZone(user.timezone) ? user.timezone : "UTC";
      const clock = localClock(now, timeZone);
      const window = { from: user.reminder_hour_from, to: user.reminder_hour_to };
      if (!inReminderWindow(clock.hour, window)) continue;
      const topics = resolveTopics(user.notification_topics);
      const disabled = (["weekly", "nudges", "comeback"] as const).filter((t) => !topics[t].enabled);
      if (disabled.length === 3) continue;

      const result = yield* Effect.gen(function* () {
        const remindersToday = yield* notifications.countSince(user.id, "reminder", clock.dayStart);
        if (remindersToday > 0) return false;
        const queues = yield* learnerQueues(user.id, COURSE_ID, user.learning_mode);
        const today = yield* reminders.activitySince(user.id, clock.dayStart);
        const week = yield* reminders.activitySince(user.id, new Date(now.getTime() - 7 * 86_400_000));
        const streak = streaks(yield* analytics.activeDays(user.id), now);
        const nextId = queues.next[0]?.exerciseId;
        const nextUnit = nextId ? courses[0]!.units.find((u) => u.exercises.some((e) => e.id === nextId)) : undefined;
        const next = nextUnit?.exercises.find((e) => e.id === nextId);
        const draft = planReminder({
          now,
          timeZone,
          name: user.display_name,
          joinedAt: user.email_verified_at ?? user.created_at,
          lastPracticedAt,
          streak,
          reviewsDue: queues.review.length,
          problemsToday: today.problems,
          dailyGoal: user.daily_goal,
          problemsThisWeek: week.problems,
          masteredThisWeek: week.mastered,
          nextLesson: next ? { id: next.id, title: next.title, unit: nextUnit!.title } : null,
          remindersToday,
          window,
          disabled,
        });
        return draft ? !!(yield* notify(user, draft)) : false;
      }).pipe(Effect.catchAll((e) => Effect.as(Effect.logWarning(`reminders for ${user.id} failed`, e), false)));
      if (result) sent++;
    }
    return { checked: candidates.length, sent };
  });

/** Runs a job only if this instance holds its lease, so scheduled work never doubles up. */
export const withLease = <A, E, R>(name: string, holder: string, ttlMs: number, job: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const leases = yield* JobLeaseRepository;
    if (!(yield* leases.acquire(name, holder, ttlMs))) return undefined;
    return yield* job.pipe(Effect.ensuring(leases.release(name, holder).pipe(Effect.ignore)));
  });

export const pruneNotifications = Effect.flatMap(NotificationRepository, (r) => r.prune());
