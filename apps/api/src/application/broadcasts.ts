import { Effect } from "effect";
import { randomUUID } from "node:crypto";
import { audienceProblem, deviceMatches, versionsInUse, type Audience } from "../domain/broadcasts";
import { parseDevice } from "../domain/devices";
import { NotFound, ValidationError } from "../domain/errors";
import { BroadcastRepository, PushGateway, type AudienceDevice, type BroadcastRow } from "./ports";

/*
 * Pushes the admin writes by hand and sends to everyone, a segment or chosen
 * learners. Routes are guarded by requireAdmin before any of these run.
 *
 * A broadcast becomes one ordinary notification per learner, so it's delivered
 * by the same outbox as every other push (retries, several API instances) and
 * waits in the learner's notification centre. The devices it was aimed at are
 * stored with it: the push worker sends to those alone and records how each
 * went, which is what the admin sees afterwards.
 */

const tally = (devices: AudienceDevice[]) => ({
  learners: new Set(devices.map((d) => d.userId)).size,
  ios: devices.filter((d) => d.platform === "ios").length,
  web: devices.filter((d) => d.platform === "web").length,
});

/** The devices an audience reaches right now. */
const reach = (audience: Audience) =>
  Effect.gen(function* () {
    const problem = audienceProblem(audience);
    if (problem) return yield* Effect.fail(new ValidationError({ message: problem }));
    const devices = yield* Effect.flatMap(BroadcastRepository, (r) =>
      r.devices({ userIds: audience.userIds, practised: audience.practised, remindersOn: audience.respectReminders }),
    );
    return devices.filter((d) => deviceMatches(audience, d));
  });

const view = ({ audience: { userIds, ...audience }, ...b }: BroadcastRow) => ({
  id: b.id,
  title: b.title,
  body: b.body,
  href: b.href,
  /** Chosen learners are counted here; who they were is in the broadcast's recipients. */
  audience: { ...audience, chosen: userIds?.length ?? null },
  /** Learners and devices it was sent to, counted when it went. */
  learners: b.learners,
  devices: b.devices,
  sentBy: b.sentBy,
  sentAt: b.createdAt.toISOString(),
  /** Devices by what became of the push there, and the learners who have opened it. */
  delivery: b.delivery,
});

/** How many learners and devices an audience would reach if it were sent now. */
export const previewBroadcast = (audience: Audience) => Effect.map(reach(audience), tally);

/** What the admin's push section opens with: who can be reached at all, the versions in use to pick from, and what was sent before. */
export const broadcastOverview = Effect.gen(function* () {
  const repo = yield* BroadcastRepository;
  const gateway = yield* PushGateway;
  const everyone = yield* repo.devices({ remindersOn: false });
  const apps = everyone.filter((d) => d.platform === "ios").map((d) => parseDevice(d.userAgent));
  return {
    /** Everyone with push on, whatever the audience. */
    reach: tally(everyone),
    /** Every learner with an account, with push on or not: what those with push on are out of. */
    learners: yield* repo.learners(),
    /** Whether this server is set up to push to each platform at all. */
    channels: gateway.enabled,
    /** Versions of the iOS app and of iOS in use, newest first. */
    appVersions: versionsInUse(apps.map((d) => d.appVersion)),
    osVersions: versionsInUse(apps.map((d) => d.os)),
    broadcasts: (yield* repo.recent(50)).map(view),
  };
});

/** One broadcast and a page of the learners it went to, each with the devices it was aimed at and how the push fared on them. */
export const broadcastDetail = (id: string, opts: { query: string; page: number; pageSize: number }) =>
  Effect.gen(function* () {
    const repo = yield* BroadcastRepository;
    const broadcast = yield* repo.find(id);
    if (!broadcast) return yield* Effect.fail(new NotFound({ resource: "broadcast", id }));
    const { recipients, total } = yield* repo.recipients(id, { query: opts.query, limit: opts.pageSize, offset: (opts.page - 1) * opts.pageSize });
    return {
      broadcast: view(broadcast),
      recipients: recipients.map((r) => ({
        id: r.userId,
        name: r.name,
        email: r.email,
        openedAt: r.openedAt?.toISOString() ?? null,
        devices: r.devices.map((d) => ({ platform: d.platform, label: parseDevice(d.userAgent).label, status: d.status, at: d.settledAt?.toISOString() ?? null })),
      })),
      total,
      page: opts.page,
      pageSize: opts.pageSize,
    };
  });

/**
 * Sends a push to an audience. The audience is worked out again here, so the
 * counts returned are who it really went to. Sending the same `id` twice
 * stores nothing the second time.
 */
export const sendBroadcast = (adminId: string, input: { id?: string | undefined; title: string; body: string; href: string | null; audience: Audience }) =>
  Effect.gen(function* () {
    const devices = yield* reach(input.audience);
    if (devices.length === 0) return yield* Effect.fail(new ValidationError({ message: "Nobody with push notifications on matches this audience." }));
    const id = input.id ?? randomUUID();
    const created = yield* Effect.flatMap(BroadcastRepository, (r) => r.create({ id, title: input.title, body: input.body, href: input.href, audience: input.audience, devices, sentBy: adminId }));
    return { id, learners: new Set(devices.map((d) => d.userId)).size, devices: devices.length, duplicate: !created };
  });
