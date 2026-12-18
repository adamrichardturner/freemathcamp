import { Effect } from "effect";
import { randomUUID } from "node:crypto";
import { AppConfig } from "../config/config";
import { versionsInUse } from "../domain/broadcasts";
import { emailAudienceProblem, learnerMatches, newestAppVersion, type AudienceLearner, type EmailAudience, type EmailMessage } from "../domain/email-broadcasts";
import { NotFound, ValidationError } from "../domain/errors";
import type { EmailBroadcastStatus, User } from "../infrastructure/db/schema";
import { announcementEmail } from "../infrastructure/email/templates";
import { emailProgress } from "./email-progress";
import { EmailBroadcastRepository, EmailSender, UserRepository, type ClaimedEmail, type EmailBroadcastRow } from "./ports";

/*
 * Emails the admin writes by hand and sends to everyone, a segment or chosen
 * learners. Routes are guarded by requireAdmin before any of these run.
 *
 * An email is stored with a row for each learner it's going to, and those rows
 * are the outbox: a worker sends them a few at a time, in the same layout as
 * every other email, and records how each went, which is what the admin sees
 * afterwards. Only confirmed addresses are written to.
 */

/** The learners an audience picks right now, and those it leaves out for having optional emails off. */
const reach = (audience: EmailAudience) =>
  Effect.gen(function* () {
    const problem = emailAudienceProblem(audience);
    if (problem) return yield* Effect.fail(new ValidationError({ message: problem }));
    const learners = yield* Effect.flatMap(EmailBroadcastRepository, (r) => r.learners({ userIds: audience.userIds, practised: audience.practised, joined: audience.joined }));
    const matching = learners.filter((l) => learnerMatches(audience, l));
    const keep = (l: AudienceLearner) => !audience.respectOptOut || l.emailsOn;
    return { learners: matching.filter(keep), leftOut: matching.filter((l) => !keep(l)).length };
  });

/** Writes one learner's copy. The button may lead to a page of the site or elsewhere. */
const compose = (user: User, message: EmailMessage, optional: boolean) =>
  Effect.gen(function* () {
    const { webOrigin } = yield* AppConfig;
    const progress = message.progress ? yield* emailProgress(user) : undefined;
    return announcementEmail({
      name: user.display_name,
      message: { ...message, button: { label: message.button.label, href: message.button.href.startsWith("/") ? `${webOrigin}${message.button.href}` : message.button.href } },
      optional,
      unsubscribe: `${webOrigin}/unsubscribe?token=${user.email_unsubscribe_token}`,
      oneClickUnsubscribe: `${webOrigin}/api/email/unsubscribe?token=${user.email_unsubscribe_token}`,
      settings: `${webOrigin}/settings#notifications`,
      origin: webOrigin,
      progress,
    });
  });

const view = ({ audience: { userIds, ...audience }, ...b }: EmailBroadcastRow) => ({
  id: b.id,
  message: b.message,
  /** Chosen learners are counted here; who they were is in the email's recipients. */
  audience: { ...audience, chosen: userIds?.length ?? null },
  /** Learners it was sent to, counted when it went. */
  learners: b.learners,
  sentBy: b.sentBy,
  sentAt: b.createdAt.toISOString(),
  /** Learners by what became of the email for them. */
  delivery: b.delivery,
});

/** How many learners an audience would reach if it were sent now, and how many it leaves out for having optional emails off. */
export const previewEmailAudience = (audience: EmailAudience) => Effect.map(reach(audience), (r) => ({ learners: r.learners.length, leftOut: r.leftOut }));

/** What the admin's email section opens with: who can be emailed at all, whether email really goes out, the app versions in use, and what was sent before. */
export const emailOverview = Effect.gen(function* () {
  const repo = yield* EmailBroadcastRepository;
  const sender = yield* EmailSender;
  const { emailFrom } = yield* AppConfig;
  const everyone = yield* repo.learners({});
  return {
    /** Learners with a confirmed email, and those of them with optional emails on. */
    reach: { learners: everyone.length, emailsOn: everyone.filter((l) => l.emailsOn).length },
    /** Without a mail provider, emails are written to the server's log instead of sent. */
    sender: { live: sender.live, from: emailFrom },
    /** Versions of the iOS app in use, newest first, counted by learner. */
    appVersions: versionsInUse(everyone.map((l) => newestAppVersion(l.agents))).map(({ version, devices }) => ({ version, learners: devices })),
    broadcasts: (yield* repo.recent(50)).map(view),
  };
});

/** The email as the admin would get it: their own name and progress, in the real layout. */
export const previewEmail = (admin: User, message: EmailMessage, optional: boolean) =>
  Effect.map(compose(admin, message, optional), ({ subject, html, text }) => ({ subject, html, text }));

/** Sends the email to the admin alone, to see it in a real inbox before anyone else does. Nothing is stored. */
export const sendTestEmail = (admin: User, message: EmailMessage, optional: boolean) =>
  Effect.gen(function* () {
    const email = yield* compose(admin, message, optional);
    yield* Effect.flatMap(EmailSender, (s) => s.send({ to: admin.email, ...email, subject: `[Test] ${email.subject}` }));
    return { to: admin.email };
  });

/**
 * Sends an email to an audience. The audience is worked out again here, so the
 * count returned is who it's really going to. Sending the same `id` twice
 * stores nothing the second time.
 */
export const sendEmailBroadcast = (adminId: string, input: { id?: string | undefined; message: EmailMessage; audience: EmailAudience }) =>
  Effect.gen(function* () {
    const { learners } = yield* reach(input.audience);
    if (learners.length === 0) return yield* Effect.fail(new ValidationError({ message: "Nobody who can be emailed matches this audience." }));
    const id = input.id ?? randomUUID();
    const created = yield* Effect.flatMap(EmailBroadcastRepository, (r) =>
      r.create({ id, message: input.message, audience: input.audience, userIds: learners.map((l) => l.userId), sentBy: adminId }),
    );
    return { id, learners: learners.length, duplicate: !created };
  });

/** One email and a page of the learners it went to, each with how it fared. */
export const emailBroadcastDetail = (id: string, opts: { query: string; status?: EmailBroadcastStatus | undefined; page: number; pageSize: number }) =>
  Effect.gen(function* () {
    const repo = yield* EmailBroadcastRepository;
    const broadcast = yield* repo.find(id);
    if (!broadcast) return yield* Effect.fail(new NotFound({ resource: "email", id }));
    const { recipients, total } = yield* repo.recipients(id, { query: opts.query, status: opts.status, limit: opts.pageSize, offset: (opts.page - 1) * opts.pageSize });
    return {
      broadcast: view(broadcast),
      recipients: recipients.map((r) => ({ id: r.userId, name: r.name, email: r.email, status: r.status, at: r.settledAt?.toISOString() ?? null })),
      total,
      page: opts.page,
      pageSize: opts.pageSize,
    };
  });

/** Tries an email's failed sends again, from the start. */
export const retryFailedEmails = (id: string) =>
  Effect.gen(function* () {
    const repo = yield* EmailBroadcastRepository;
    if (!(yield* repo.content(id))) return yield* Effect.fail(new NotFound({ resource: "email", id }));
    return { retried: yield* repo.retryFailed(id) };
  });

const MAX_ATTEMPTS = 4;

/**
 * Drains the outbox of emails the admin sent, one at a time with a pause
 * between, so a large send stays inside the mail provider's rate limit. A
 * learner who has turned optional emails off since it was sent is skipped (a
 * notice that ignores that setting still goes). Failures retry with backoff.
 * Run under a lease: two instances sending at once would double the rate.
 */
export const deliverBroadcastEmail = ({ batch = 15, pauseMs = 550 }: { batch?: number; pauseMs?: number } = {}) =>
  Effect.gen(function* () {
    const repo = yield* EmailBroadcastRepository;
    const users = yield* UserRepository;
    const sender = yield* EmailSender;
    const claimed = yield* repo.claim(batch, 5 * 60_000);
    const contents = new Map<string, { message: EmailMessage; audience: EmailAudience } | undefined>();

    const deliver = (c: ClaimedEmail) =>
      Effect.gen(function* () {
        // Tried more often than a failing send ever is: something else keeps going wrong, so stop.
        if (c.attempts > MAX_ATTEMPTS) return yield* repo.finish(c.id, "failed");
        if (!contents.has(c.broadcastId)) contents.set(c.broadcastId, yield* repo.content(c.broadcastId));
        const content = contents.get(c.broadcastId);
        const user = yield* users.findById(c.userId);
        const optional = content?.audience.respectOptOut ?? true;
        if (!content || !user || !user.email_verified_at || (optional && !user.notify_email_reminders)) return yield* repo.finish(c.id, "skipped");
        const email = yield* compose(user, content.message, optional);
        yield* sender.send({ to: user.email, ...email }).pipe(
          Effect.flatMap(() => repo.finish(c.id, "sent")),
          Effect.catchTag("EmailDeliveryError", () => (c.attempts < MAX_ATTEMPTS ? repo.finish(c.id, "pending", new Date(Date.now() + 60_000 * 4 ** c.attempts)) : repo.finish(c.id, "failed"))),
        );
        if (pauseMs > 0) yield* Effect.sleep(pauseMs);
      }).pipe(Effect.catchAll((e) => Effect.logWarning(`email ${c.id} failed`, e)));

    yield* Effect.forEach(claimed, deliver, { discard: true });
    return claimed.length;
  });
