import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handle } from "./helpers";
import { deliverBroadcastEmail } from "../src/application/email-broadcasts";
import { ADMIN_EMAIL, isAdmin } from "../src/domain/admin";
import { createApp } from "../src/http/app";
import { makeRuntime, type AppRuntime } from "../src/http/runtime";
import { createKysely } from "../src/infrastructure/db/database";
import { outbox } from "../src/infrastructure/email/senders";
import { hashToken, newSessionToken } from "../src/infrastructure/security/tokens";

describe("isAdmin", () => {
  it("needs the admin email, confirmed", () => {
    const at = new Date();
    expect(isAdmin({ email: ADMIN_EMAIL, email_verified_at: at })).toBe(true);
    expect(isAdmin({ email: ADMIN_EMAIL.toUpperCase(), email_verified_at: at })).toBe(true);
    expect(isAdmin({ email: ADMIN_EMAIL, email_verified_at: null })).toBe(false);
    expect(isAdmin({ email: `x${ADMIN_EMAIL}`, email_verified_at: at })).toBe(false);
  });
});

/** The admin API end to end. Needs DATABASE_URL (skipped otherwise). */
const ORIGIN = "http://localhost:3000";
const enabled = !!process.env.DATABASE_URL;
const PASSWORD = "correct-horse-42";
const SOME_ID = "00000000-0000-4000-8000-000000000000";

/** An email as the admin's form sends it. */
const EMAIL = {
  subject: "Version 1.6 is here",
  eyebrow: "What's new",
  heading: "Practice modes, and a faster start",
  body: "There's a new way to practise.\n\n- Challenge mode\n- Reviews that fit your day",
  art: "news",
  button: { label: "See what's new", href: "/learn" },
};

describe.skipIf(!enabled)("admin API", () => {
  let runtime: AppRuntime;
  let app: ReturnType<typeof createApp>;
  let db: ReturnType<typeof createKysely>;
  let adminCookie: string;
  let adminSession: string;
  let createdAdmin: string | null = null;

  beforeAll(async () => {
    runtime = makeRuntime();
    app = createApp(runtime, { webOrigin: ORIGIN, secureCookies: false });
    db = createKysely(process.env.DATABASE_URL!);
    // Sign in as the admin by minting a session, so an existing admin's password is never touched.
    let admin = await db.selectFrom("users").select(["id", "email_verified_at"]).where("email", "=", ADMIN_EMAIL).executeTakeFirst();
    if (!admin) {
      admin = await db.insertInto("users").values({ email: ADMIN_EMAIL, display_name: "Admin", password_hash: null, email_verified_at: new Date() }).returning(["id", "email_verified_at"]).executeTakeFirstOrThrow();
      createdAdmin = admin.id;
    }
    expect(admin.email_verified_at).not.toBeNull();
    const token = newSessionToken();
    adminSession = hashToken(token);
    await db.insertInto("sessions").values({ id: adminSession, user_id: admin.id, expires_at: new Date(Date.now() + 3_600_000), user_agent: "admin-test", ip: null }).execute();
    adminCookie = `fmc_session=${token}`;
  });
  afterAll(async () => {
    await db.deleteFrom("sessions").where("id", "=", adminSession).execute();
    if (createdAdmin) await db.deleteFrom("users").where("id", "=", createdAdmin).execute();
    await db.destroy();
    await runtime.dispose();
  });

  const signUp = async (verified = true, on = app) => {
    const agent = request.agent(on);
    const email = `admin-target+${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
    expect((await agent.post("/api/auth/register").set("Origin", ORIGIN).send({ email, password: PASSWORD, displayName: "Learner", username: handle() })).status).toBe(201);
    if (verified) await db.updateTable("users").set({ email_verified_at: new Date() }).where("email", "=", email).execute();
    const id = (await agent.get("/api/auth/me")).body.user.id as string;
    return { agent, email, id };
  };

  const asAdmin = (method: "get" | "post" | "delete", path: string, body?: object) => {
    const req = request(app)[method](path).set("Cookie", adminCookie).set("Origin", ORIGIN);
    return body ? req.send(body) : req;
  };

  /** Every admin route, so the access check is proven for each one. */
  const routes = (id: string) =>
    [
      ["get", "/api/admin/overview/foundations"],
      ["get", "/api/admin/users"],
      ["get", `/api/admin/users/${id}/foundations`],
      ["post", `/api/admin/users/${id}/password`, {}],
      ["post", `/api/admin/users/${id}/reset-progress`, { courseId: "foundations" }],
      ["delete", `/api/admin/users/${id}`, { confirmEmail: "x@example.com" }],
      ["get", "/api/admin/push"],
      ["post", "/api/admin/push/audience", { audience: { userIds: [id] } }],
      ["get", `/api/admin/push/${id}`],
      ["post", "/api/admin/push", { title: "Hello", body: "From someone who isn't the admin.", audience: { userIds: [id] } }],
      ["get", "/api/admin/email"],
      ["post", "/api/admin/email/audience", { audience: { userIds: [id] } }],
      ["post", "/api/admin/email/preview", { message: EMAIL }],
      ["post", "/api/admin/email/test", { message: EMAIL }],
      ["post", "/api/admin/email", { message: EMAIL, audience: { userIds: [id] } }],
      ["get", `/api/admin/email/${id}`],
      ["post", `/api/admin/email/${id}/retry`, {}],
    ] as const;

  it("refuses signed-out callers on every route", async () => {
    for (const [method, path, body] of routes(SOME_ID)) {
      const res = await request(app)[method](path).set("Origin", ORIGIN).send(body);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it("refuses every other account, verified or not, and leaves the target untouched", async () => {
    const target = await signUp();
    for (const verified of [true, false]) {
      const { agent } = await signUp(verified);
      expect((await agent.get("/api/auth/me")).body.user.isAdmin).toBe(false);
      for (const [method, path, body] of routes(target.id)) {
        const res = await agent[method](path).set("Origin", ORIGIN).send(body);
        expect(res.status, `${method} ${path}`).toBe(403);
        expect(res.body.error.code).toBe("Forbidden");
      }
    }
    // The target can still sign in with the original password.
    expect((await request(app).post("/api/auth/login").set("Origin", ORIGIN).send({ email: target.email, password: PASSWORD })).status).toBe(200);
  });

  it("sends a push to the learners and devices an audience picks", async () => {
    const hex = () => randomBytes(32).toString("hex");
    const appAgent = (version: string, device = "iPhone 16 Pro", kind = "phone") => `FreeMathCamp/${version} iOS (${device}; iOS 18.1; ${kind})`;
    const pushOn = (agent: Awaited<ReturnType<typeof signUp>>["agent"], userAgent: string, body: object) =>
      agent.post("/api/me/push/subscriptions").set("Origin", ORIGIN).set("User-Agent", userAgent).send(body);
    const browser = () => ({ platform: "web", endpoint: `https://fcm.googleapis.com/fcm/send/${hex()}`, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } });

    // One learner on an older app and in a browser, one on the newest app on an iPad, one in a browser with reminders off.
    const older = await signUp();
    const newer = await signUp();
    const quiet = await signUp();
    expect((await pushOn(older.agent, appAgent("1.5.1"), { platform: "ios", token: hex() })).status).toBe(201);
    expect((await pushOn(older.agent, "Mozilla/5.0 (Macintosh) Chrome/131.0 Safari/537.36", browser())).status).toBe(201);
    expect((await pushOn(newer.agent, appAgent("1.6.0", "iPad Air", "tablet"), { platform: "ios", token: hex() })).status).toBe(201);
    expect((await pushOn(quiet.agent, "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36", browser())).status).toBe(201);
    await db.updateTable("users").set({ notify_reminders: false }).where("id", "=", quiet.id).execute();

    // Counted among these three, so other tests' accounts don't change the numbers.
    const userIds = [older.id, newer.id, quiet.id];
    const count = async (audience: object) => (await asAdmin("post", "/api/admin/push/audience", { audience: { userIds, ...audience } })).body;
    expect(await count({})).toEqual({ learners: 2, ios: 2, web: 1 });
    expect(await count({ respectReminders: false })).toEqual({ learners: 3, ios: 2, web: 2 });
    expect(await count({ platform: "web", respectReminders: false })).toEqual({ learners: 2, ios: 0, web: 2 });
    expect(await count({ platform: "ios", appVersion: { op: "lte", version: "1.5.2" } })).toEqual({ learners: 1, ios: 1, web: 0 });
    expect(await count({ platform: "ios", appVersion: { op: "gt", version: "1.5.2" } })).toEqual({ learners: 1, ios: 1, web: 0 });
    expect(await count({ platform: "ios", appVersion: { op: "eq", version: "1.6" } })).toEqual({ learners: 1, ios: 1, web: 0 });
    expect(await count({ platform: "ios", osVersion: { op: "gte", version: "18" }, deviceKind: "tablet" })).toEqual({ learners: 1, ios: 1, web: 0 });
    expect(await count({ platform: "ios", appVersion: { op: "lt", version: "1.0" } })).toEqual({ learners: 0, ios: 0, web: 0 });
    // Nobody here has practised yet.
    expect(await count({ practised: "never", respectReminders: false })).toMatchObject({ learners: 3 });
    expect(await count({ practised: "inactive30", respectReminders: false })).toMatchObject({ learners: 3 });
    expect(await count({ practised: "active30", respectReminders: false })).toMatchObject({ learners: 0 });

    // An audience that can't mean anything, a link off the site and an empty message are all refused.
    const message = { title: "  Version 1.6 is here  ", body: "Update for the new practice modes.", href: "/learn" };
    const olderApps = { userIds, platform: "ios", appVersion: { op: "lte", version: "1.5.2" } };
    expect((await asAdmin("post", "/api/admin/push/audience", { audience: { appVersion: { op: "lte", version: "1.5.2" } } })).status).toBe(400);
    expect((await asAdmin("post", "/api/admin/push/audience", { audience: { platform: "ios", appVersion: { op: "lte", version: "newest" } } })).status).toBe(400);
    for (const href of ["//evil.example", "http://insecure.example", "/\\evil.example", "learn", "javascript:alert(1)"])
      expect((await asAdmin("post", "/api/admin/push", { ...message, href, audience: olderApps })).status, href).toBe(400);
    expect((await asAdmin("post", "/api/admin/push", { ...message, title: "   ", audience: olderApps })).status).toBe(400);
    const nobody = await asAdmin("post", "/api/admin/push", { ...message, audience: { ...olderApps, appVersion: { op: "lt", version: "1.0" } } });
    expect(nobody.status).toBe(400);
    expect(nobody.body.error.message).toMatch(/Nobody/);

    // Sending stores one notification for the one learner it reaches, to be pushed but never emailed.
    const id = randomUUID();
    const sent = await asAdmin("post", "/api/admin/push", { id, ...message, audience: olderApps });
    expect(sent.status).toBe(201);
    expect(sent.body).toEqual({ id, learners: 1, devices: 1, duplicate: false });
    const stored = await db.selectFrom("notifications").select(["user_id", "kind", "category", "title", "href", "email_status"]).where("broadcast_id", "=", id).execute();
    expect(stored).toEqual([{ user_id: older.id, kind: "announcement", category: "account", title: "Version 1.6 is here", href: "/learn", email_status: "skipped" }]);
    const centre = (await older.agent.get("/api/me/notifications")).body.items as { kind: string; title: string }[];
    expect(centre.find((n) => n.kind === "announcement")).toMatchObject({ title: "Version 1.6 is here", body: message.body, href: "/learn", read: false });
    expect(((await newer.agent.get("/api/me/notifications")).body.items as { kind: string }[]).some((n) => n.kind === "announcement")).toBe(false);

    // A tap can also lead off the site: to the App Store listing for an update, or straight to writing a review there.
    const store = "https://apps.apple.com/app/freemathcamp/id6829382170";
    const update = await asAdmin("post", "/api/admin/push", { title: "Time to update", body: "Version 1.6 is in the App Store.", href: store, audience: olderApps });
    expect(update.status).toBe(201);
    expect(((await older.agent.get("/api/me/notifications")).body.items as { title: string; href: string }[]).find((n) => n.title === "Time to update")).toMatchObject({ href: store });
    const review = `${store}?action=write-review`;
    expect((await asAdmin("post", "/api/admin/push", { title: "Enjoying FreeMathCamp?", body: "A rating helps other learners find it.", href: review, audience: olderApps })).status).toBe(201);
    expect(((await older.agent.get("/api/me/notifications")).body.items as { title: string; href: string }[]).find((n) => n.title === "Enjoying FreeMathCamp?")).toMatchObject({ href: review });

    // The same request again (a retry after a timeout, say) sends nothing more.
    expect((await asAdmin("post", "/api/admin/push", { id, ...message, audience: olderApps })).body).toMatchObject({ id, duplicate: true });
    expect(await db.selectFrom("notifications").select("id").where("broadcast_id", "=", id).execute()).toHaveLength(1);

    // It's in the history with who it was aimed at; chosen learners are counted, not listed.
    const overview = await asAdmin("get", "/api/admin/push");
    expect(overview.status).toBe(200);
    type Delivery = Record<"pending" | "sent" | "failed" | "gone" | "skipped" | "opened", number>;
    const listed = (overview.body.broadcasts as { id: string; delivery: Delivery }[]).find((b) => b.id === id)!;
    expect(listed).toMatchObject({ title: "Version 1.6 is here", href: "/learn", learners: 1, devices: 1, audience: { platform: "ios", appVersion: { op: "lte", version: "1.5.2" }, chosen: 3, respectReminders: true } });
    expect(listed).not.toHaveProperty("audience.userIds");
    // One device, whichever state the push worker (another test may be running it) has left it in; nobody has opened it yet.
    const { opened, ...byDevice } = listed.delivery;
    expect(Object.values(byDevice).reduce((a, b) => a + b, 0)).toBe(1);
    expect(opened).toBe(0);
    expect(overview.body.reach.learners).toBeGreaterThanOrEqual(3);
    // Those with push on are counted out of every learner there is. Other test files add and remove learners in this
    // database while this one runs, so the total can't be pinned to a figure: it's a whole number, and no fewer than those with push on.
    expect(Number.isInteger(overview.body.learners)).toBe(true);
    expect(overview.body.learners).toBeGreaterThanOrEqual(overview.body.reach.learners);
    expect((overview.body.appVersions as { version: string }[]).map((v) => v.version)).toEqual(expect.arrayContaining(["1.6.0", "1.5.1"]));
    expect(overview.body.osVersions).toEqual(expect.arrayContaining([expect.objectContaining({ version: "18.1" })]));

    // Each push lists the accounts it went to and the devices it was aimed at on each: the older app here, not that learner's browser.
    const detail = await asAdmin("get", `/api/admin/push/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      broadcast: { id, title: "Version 1.6 is here", learners: 1, devices: 1 },
      total: 1,
      page: 1,
      recipients: [{ id: older.id, name: "Learner", email: older.email, openedAt: null, devices: [{ platform: "ios", label: "iPhone 16 Pro · iOS 18.1 · app 1.5.1" }] }],
    });
    expect(detail.body.recipients[0].devices).toHaveLength(1);
    expect(["pending", "sent"]).toContain(detail.body.recipients[0].devices[0].status);
    expect(detail.body).not.toHaveProperty("broadcast.audience.userIds");

    // Once the learner reads it, the admin sees that it was opened.
    const mine = ((await older.agent.get("/api/me/notifications")).body.items as { id: string; title: string }[]).find((n) => n.title === "Version 1.6 is here")!;
    expect((await older.agent.patch(`/api/me/notifications/${mine.id}`).set("Origin", ORIGIN).send({ read: true })).status).toBe(200);
    expect((await asAdmin("get", `/api/admin/push/${id}`)).body.recipients[0].openedAt).toEqual(expect.any(String));
    expect(((await asAdmin("get", "/api/admin/push")).body.broadcasts as { id: string; delivery: Delivery }[]).find((b) => b.id === id)!.delivery.opened).toBe(1);

    // Recipients can be searched by email or name, and an unknown push is a 404.
    expect((await asAdmin("get", `/api/admin/push/${id}?q=${encodeURIComponent(older.email.toUpperCase())}`)).body).toMatchObject({ total: 1, recipients: [{ id: older.id }] });
    expect((await asAdmin("get", `/api/admin/push/${id}?q=nobody-by-this-name`)).body).toMatchObject({ total: 0, recipients: [] });
    expect((await asAdmin("get", `/api/admin/push/${randomUUID()}`)).status).toBe(404);
    expect((await asAdmin("get", "/api/admin/push/not-an-id")).status).toBe(400);
  });

  it("sends an email to the learners an audience picks", async () => {
    const appAgent = (version: string) => `FreeMathCamp/${version} iOS (iPhone 16 Pro; iOS 18.1; phone)`;
    const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    // Its own app, so these sign-ups don't count towards the limit the rest of this file shares.
    const own = createApp(runtime, { webOrigin: ORIGIN, secureCookies: false });
    const signIn = (email: string, agent: string, native = false) => {
      const req = request(own).post("/api/auth/login").set("User-Agent", agent);
      return (native ? req.set("x-fmc-client", "ios") : req.set("Origin", ORIGIN)).send({ email, password: PASSWORD });
    };

    // One learner on the web alone, one also on an older app, one on the newest app who never turned optional emails on, and one who never confirmed their address.
    const onWeb = await signUp(true, own);
    const older = await signUp(true, own);
    const quiet = await signUp(true, own);
    const unconfirmed = await signUp(false, own);
    const theirs = (from: number, subject: string) => outbox.slice(from).filter((m) => m.subject === subject && [onWeb, older, quiet, unconfirmed].some((l) => l.email === m.to));
    expect((await signIn(onWeb.email, CHROME)).status).toBe(200);
    expect((await signIn(older.email, appAgent("1.5.1"), true)).status).toBe(200);
    expect((await signIn(quiet.email, appAgent("1.6.0"), true)).status).toBe(200);
    for (const l of [onWeb, older]) expect((await l.agent.patch("/api/me/preferences").set("Origin", ORIGIN).send({ notifyEmailReminders: true })).status).toBe(200);

    // Counted among these four, so other tests' accounts don't change the numbers. An unconfirmed address is never written to.
    const userIds = [onWeb.id, older.id, quiet.id, unconfirmed.id];
    const count = async (audience: object) => (await asAdmin("post", "/api/admin/email/audience", { audience: { userIds, ...audience } })).body;
    expect(await count({})).toEqual({ learners: 2, leftOut: 1 });
    expect(await count({ respectOptOut: false })).toEqual({ learners: 3, leftOut: 0 });
    expect(await count({ platform: "ios", respectOptOut: false })).toEqual({ learners: 2, leftOut: 0 });
    expect(await count({ platform: "web_only", respectOptOut: false })).toEqual({ learners: 1, leftOut: 0 });
    expect(await count({ platform: "ios", appVersion: { op: "lt", version: "1.6.0" } })).toEqual({ learners: 1, leftOut: 0 });
    expect(await count({ platform: "ios", appVersion: { op: "gte", version: "1.6.0" } })).toEqual({ learners: 0, leftOut: 1 });
    // Nobody here has practised yet, and all of them have just joined.
    expect(await count({ practised: "never", joined: "last7" })).toEqual({ learners: 2, leftOut: 1 });
    expect(await count({ practised: "active30" })).toEqual({ learners: 0, leftOut: 0 });
    expect(await count({ joined: "before30" })).toEqual({ learners: 0, leftOut: 0 });

    // An audience that can't mean anything, a link off the site's rules, an unknown illustration and an empty message are all refused.
    const olderApps = { userIds, platform: "ios", appVersion: { op: "lt", version: "1.6.0" } };
    expect((await asAdmin("post", "/api/admin/email/audience", { audience: { appVersion: { op: "lt", version: "1.6.0" } } })).status).toBe(400);
    expect((await asAdmin("post", "/api/admin/email/audience", { audience: { platform: "android" } })).status).toBe(400);
    for (const href of ["//evil.example", "http://insecure.example", "learn", "javascript:alert(1)"])
      expect((await asAdmin("post", "/api/admin/email", { message: { ...EMAIL, button: { label: "Go", href } }, audience: olderApps })).status, href).toBe(400);
    expect((await asAdmin("post", "/api/admin/email", { message: { ...EMAIL, art: "kitten" }, audience: olderApps })).status).toBe(400);
    expect((await asAdmin("post", "/api/admin/email", { message: { ...EMAIL, body: "   " }, audience: olderApps })).status).toBe(400);
    expect((await asAdmin("post", "/api/admin/email", { message: { ...EMAIL, subject: "Two\nlines" }, audience: olderApps })).status).toBe(400);
    const nobody = await asAdmin("post", "/api/admin/email", { message: EMAIL, audience: { ...olderApps, appVersion: { op: "lt", version: "1.0" } } });
    expect(nobody.status).toBe(400);
    expect(nobody.body.error.message).toMatch(/Nobody/);

    // The preview is the email itself, written to the admin; a test goes to the admin's own address and nowhere else, and isn't kept.
    const preview = await asAdmin("post", "/api/admin/email/preview", { message: EMAIL });
    expect(preview.status).toBe(200);
    expect(preview.body.subject).toBe("Version 1.6 is here");
    expect(preview.body.html).toContain("Practice modes, and a faster start</h1>");
    expect(preview.body.html).toContain(`href="${ORIGIN}/learn"`);
    expect(preview.body.html).toContain("Unsubscribe from all optional emails");
    expect((await asAdmin("post", "/api/admin/email/preview", { message: EMAIL, optional: false })).body.html).not.toContain("Unsubscribe");
    const before = outbox.length;
    expect((await asAdmin("post", "/api/admin/email/test", { message: EMAIL })).body).toEqual({ to: ADMIN_EMAIL });
    expect(outbox.slice(before)).toMatchObject([{ to: ADMIN_EMAIL, subject: "[Test] Version 1.6 is here" }]);

    // Sending stores the email with a row for each learner it's going to. The same request again (a retry, say) sends nothing more.
    const id = randomUUID();
    const audience = { userIds, respectOptOut: true };
    const sent = await asAdmin("post", "/api/admin/email", { id, message: EMAIL, audience });
    expect(sent.status).toBe(201);
    expect(sent.body).toEqual({ id, learners: 2, duplicate: false });
    expect((await asAdmin("post", "/api/admin/email", { id, message: EMAIL, audience })).body).toMatchObject({ id, duplicate: true });
    expect(await db.selectFrom("email_broadcast_recipients").select("user_id").where("broadcast_id", "=", id).execute()).toHaveLength(2);

    // One of them unsubscribes before it has gone out, so the worker leaves them be and emails the other, in the real layout.
    expect((await older.agent.patch("/api/me/preferences").set("Origin", ORIGIN).send({ notifyEmailReminders: false })).status).toBe(200);
    const from = outbox.length;
    while ((await runtime.runPromise(deliverBroadcastEmail({ pauseMs: 0 }))) > 0);
    const delivered = theirs(from, "Version 1.6 is here");
    expect(delivered.map((m) => m.to)).toEqual([onWeb.email]);
    expect(delivered[0]!.html).toContain("Hi Learner,");
    expect(delivered[0]!.html).toContain(`${ORIGIN}/email/news.png`);
    expect(delivered[0]!.headers).toMatchObject({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

    // It's in the history with who it was aimed at and how it went; chosen learners are counted, not listed.
    const overview = await asAdmin("get", "/api/admin/email");
    expect(overview.status).toBe(200);
    expect(overview.body.sender).toMatchObject({ live: false });
    expect(overview.body.reach.learners).toBeGreaterThanOrEqual(3);
    expect(overview.body.reach.emailsOn).toBeLessThan(overview.body.reach.learners);
    expect((overview.body.appVersions as { version: string }[]).map((v) => v.version)).toEqual(expect.arrayContaining(["1.6.0", "1.5.1"]));
    const listed = (overview.body.broadcasts as { id: string }[]).find((b) => b.id === id)!;
    expect(listed).toMatchObject({ message: { subject: "Version 1.6 is here", art: "news", greeting: true, progress: false }, learners: 2, audience: { platform: "all", chosen: 4, respectOptOut: true }, delivery: { pending: 0, sent: 1, failed: 0, skipped: 1 } });
    expect(listed).not.toHaveProperty("audience.userIds");

    // Each email lists the accounts it went to and how it fared for each, searchable and by outcome.
    const detail = await asAdmin("get", `/api/admin/email/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ broadcast: { id, learners: 2 }, total: 2, page: 1 });
    expect((detail.body.recipients as { id: string; status: string }[]).map((r) => [r.id, r.status]).sort()).toEqual(
      [
        [onWeb.id, "sent"],
        [older.id, "skipped"],
      ].sort(),
    );
    expect((await asAdmin("get", `/api/admin/email/${id}?status=skipped`)).body).toMatchObject({ total: 1, recipients: [{ id: older.id, email: older.email }] });
    expect((await asAdmin("get", `/api/admin/email/${id}?q=${encodeURIComponent(onWeb.email.toUpperCase())}`)).body).toMatchObject({ total: 1, recipients: [{ id: onWeb.id }] });
    expect((await asAdmin("get", `/api/admin/email/${randomUUID()}`)).status).toBe(404);
    expect((await asAdmin("get", "/api/admin/email/not-an-id")).status).toBe(400);

    // A notice goes to everyone with a confirmed address whatever their email setting, and says so instead of offering an unsubscribe.
    const notice = await asAdmin("post", "/api/admin/email", { message: { ...EMAIL, subject: "Planned maintenance" }, audience: { userIds, respectOptOut: false } });
    expect(notice.body).toMatchObject({ learners: 3, duplicate: false });
    const start = outbox.length;
    while ((await runtime.runPromise(deliverBroadcastEmail({ pauseMs: 0 }))) > 0);
    const notices = theirs(start, "Planned maintenance");
    expect(notices.map((m) => m.to).sort()).toEqual([onWeb.email, older.email, quiet.email].sort());
    expect(notices.every((m) => !m.html.includes("Unsubscribe") && m.headers === undefined)).toBe(true);

    // Sends that failed can be tried again, and only those: there are none until one is marked as failed.
    expect((await asAdmin("post", `/api/admin/email/${id}/retry`, {})).body).toEqual({ retried: 0 });
    await db.updateTable("email_broadcast_recipients").set({ status: "failed" }).where("broadcast_id", "=", id).where("user_id", "=", onWeb.id).execute();
    expect((await asAdmin("get", `/api/admin/email/${id}?status=failed`)).body).toMatchObject({ total: 1, broadcast: { delivery: { sent: 0, failed: 1, skipped: 1 } } });
    expect((await asAdmin("post", `/api/admin/email/${id}/retry`, {})).body).toEqual({ retried: 1 });
    const again = outbox.length;
    while ((await runtime.runPromise(deliverBroadcastEmail({ pauseMs: 0 }))) > 0);
    expect(theirs(again, "Version 1.6 is here").map((m) => m.to)).toEqual([onWeb.email]);
    expect((await asAdmin("post", `/api/admin/email/${randomUUID()}/retry`, {})).status).toBe(404);

    // The learner's own data export names the emails they were sent.
    const exported = (await onWeb.agent.get("/api/me/export")).body;
    expect(exported.emailsFromFreeMathCamp).toEqual(expect.arrayContaining([expect.objectContaining({ subject: "Version 1.6 is here" }), expect.objectContaining({ subject: "Planned maintenance", status: "sent" })]));
  });

  it("lets the admin see analytics and find accounts", async () => {
    const { email, id } = await signUp();
    expect((await asAdmin("get", "/api/auth/me")).body.user.isAdmin).toBe(true);

    const overview = await asAdmin("get", "/api/admin/overview/foundations");
    expect(overview.status).toBe(200);
    expect(overview.body.daily).toHaveLength(30);
    expect(overview.body.totals.users).toBeGreaterThan(0);
    expect(overview.body.lessons.length).toBeGreaterThan(90);

    const found = await asAdmin("get", `/api/admin/users?q=${encodeURIComponent(email.toUpperCase())}`);
    expect(found.body).toMatchObject({
      total: 1,
      users: [{ id, email, problems: 0, mastered: 0, signInMethods: ["password"], signup: { platform: "web", method: "password" }, activeOn: { ios: false, web: true } }],
    });
    // LIKE wildcards are searched literally.
    expect((await asAdmin("get", "/api/admin/users?q=%25%25%25nobody").send()).body.total).toBe(0);

    const detail = await asAdmin("get", `/api/admin/users/${id}/foundations`);
    expect(detail.body.user).toMatchObject({ id, email, emailVerified: true });
    expect(detail.body).not.toHaveProperty("user.passwordHash");
    expect((await asAdmin("get", `/api/admin/users/${SOME_ID}/foundations`)).status).toBe(404);
  });

  it("shows where an account signed up and which devices it's signed in on", async () => {
    const email = `admin-ios+${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
    const agentString = "FreeMathCamp/1.0.1 iOS (iPhone 16 Pro; iOS 18.1; phone)";
    // The iOS app: no Origin, its own header and user agent, and a bearer token back.
    const signUp = await request(app)
      .post("/api/auth/register")
      .set("x-fmc-client", "ios")
      .set("User-Agent", agentString)
      .send({ email, password: PASSWORD, displayName: "Phone Learner", username: handle() });
    expect(signUp.status).toBe(201);
    const id = signUp.body.user.id as string;
    await request(app)
      .post("/api/me/push/subscriptions")
      .set("x-fmc-client", "ios")
      .set("User-Agent", agentString)
      .set("Authorization", `Bearer ${signUp.body.session.token}`)
      .send({ platform: "ios", token: "ab".repeat(32) });
    // Then the same learner signs in on the web.
    const web = await request(app).post("/api/auth/login").set("Origin", ORIGIN).set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36").send({ email, password: PASSWORD });
    expect(web.status).toBe(200);

    const onIos = await asAdmin("get", `/api/admin/users?platform=ios&q=${encodeURIComponent(email)}`);
    expect(onIos.body.users).toMatchObject([
      { id, signup: { platform: "ios", method: "password", device: "iPhone 16 Pro · iOS 18.1 · app 1.0.1" }, activeOn: { ios: true, web: true } },
    ]);
    expect((await asAdmin("get", `/api/admin/users?platform=web&q=${encodeURIComponent(email)}`)).body.total).toBe(0);
    expect((await asAdmin("get", "/api/admin/users?platform=android")).status).toBe(400);

    const detail = (await asAdmin("get", `/api/admin/users/${id}/foundations`)).body;
    expect(detail.user).toMatchObject({ signupUserAgent: agentString, notifications: { reminders: true, emailReminders: false }, league: { tier: "Bronze" }, providers: [] });
    expect(detail.devices).toMatchObject([
      { platform: "web", kind: "desktop", browser: "Chrome 131", os: "macOS", label: "Chrome 131 on macOS" },
      { platform: "ios", kind: "phone", model: "iPhone 16 Pro", os: "iOS 18.1", appVersion: "1.0.1" },
    ]);
    expect(detail.push).toMatchObject([{ platform: "ios", device: "iPhone 16 Pro · iOS 18.1 · app 1.0.1", failures: 0 }]);
    expect(JSON.stringify(detail)).not.toContain(signUp.body.session.token);

    const overview = (await asAdmin("get", "/api/admin/overview/foundations")).body;
    expect(overview.signupPlatforms.ios).toBeGreaterThan(0);
    expect(overview.reach.bothUsers).toBeGreaterThan(0);
    expect(overview.reach.iosPush).toBeGreaterThan(0);
    expect(overview.signIn.password).toBeGreaterThan(0);
    await asAdmin("delete", `/api/admin/users/${id}`, { confirmEmail: email });
  });

  it("serves the app-links file only when the app's id is known", async () => {
    expect((await request(app).get("/api/app-links/apple-app-site-association")).status).toBe(404);
    const withApp = createApp(runtime, { webOrigin: ORIGIN, secureCookies: false, appleApp: { teamId: "TEAM123456", bundleId: "com.freemathcamp.app" } });
    const res = await request(withApp).get("/api/app-links/apple-app-site-association");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.body.applinks.details[0].appIDs).toEqual(["TEAM123456.com.freemathcamp.app"]);
  });

  it("sets or resets a password, signing the learner out everywhere", async () => {
    const { agent, email, id } = await signUp();
    const set = await asAdmin("post", `/api/admin/users/${id}/password`, { password: "admin-chosen-9" });
    expect(set.body).toMatchObject({ signedOutSessions: 1, temporaryPassword: null });
    expect((await agent.get("/api/auth/me")).body.user).toBeNull();
    const login = (password: string) => request(app).post("/api/auth/login").set("Origin", ORIGIN).send({ email, password });
    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login("admin-chosen-9")).status).toBe(200);

    expect((await asAdmin("post", `/api/admin/users/${id}/password`, { password: "short" })).status).toBe(400);
    const reset = await asAdmin("post", `/api/admin/users/${id}/password`, {});
    expect(reset.body.temporaryPassword).toMatch(/^[A-Za-z0-9]{16}$/);
    expect((await login(reset.body.temporaryPassword)).status).toBe(200);
  });

  it("resets progress and deletes accounts, but never the admin's", async () => {
    const { email, id } = await signUp();
    expect((await asAdmin("post", `/api/admin/users/${id}/reset-progress`, { courseId: "foundations" })).body).toEqual({ ok: true });

    expect((await asAdmin("delete", `/api/admin/users/${id}`, { confirmEmail: "someone@else.com" })).status).toBe(400);
    expect((await asAdmin("delete", `/api/admin/users/${id}`, { confirmEmail: email })).body).toEqual({ deleted: true });
    expect((await asAdmin("get", `/api/admin/users/${id}/foundations`)).status).toBe(404);

    const adminId = (await asAdmin("get", "/api/auth/me")).body.user.id;
    expect((await asAdmin("delete", `/api/admin/users/${adminId}`, { confirmEmail: ADMIN_EMAIL })).status).toBe(400);
  });

  it("lists the app's crash reports, newest first and by kind", async () => {
    const installId = crypto.randomUUID();
    const report = (kind: string, message: string) => request(app).post("/api/crash-reports").set("x-fmc-client", "ios").send({ installId, kind, message, route: "/lesson/place-value" });
    expect((await report("js_fatal", "TypeError: undefined is not an object")).status).toBe(201);
    expect((await report("hang", "App hang (2 sec)")).status).toBe(201);
    try {
      const all = (await asAdmin("get", "/api/admin/crash-reports?limit=200")).body.reports as { installId: string; kind: string; message: string }[];
      expect(all.filter((r) => r.installId === installId).map((r) => r.kind)).toEqual(["hang", "js_fatal"]);
      const fatal = (await asAdmin("get", "/api/admin/crash-reports?kind=js_fatal&limit=200")).body.reports as { installId: string; kind: string }[];
      expect(fatal.every((r) => r.kind === "js_fatal")).toBe(true);
      expect(fatal.some((r) => r.installId === installId)).toBe(true);
    } finally {
      await db.deleteFrom("crash_reports").where("install_id", "=", installId).execute();
    }
  });
});
