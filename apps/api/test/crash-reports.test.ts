import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redactLink } from "../src/application/crash-reports";
import { createApp } from "../src/http/app";
import { makeRuntime, type AppRuntime } from "../src/http/runtime";
import { createKysely } from "../src/infrastructure/db/database";

describe("redactLink", () => {
  it("keeps query names but drops their values, which can be secrets", () => {
    expect(redactLink("https://freemathcamp.app/verify-email?token=abc123")).toBe("https://freemathcamp.app/verify-email?token=…");
    expect(redactLink("/lesson/x?mode=review&a=1#top")).toBe("/lesson/x?mode=…&a=…#top");
  });
  it("leaves links without a query alone", () => {
    expect(redactLink("https://freemathcamp.app/settings#security")).toBe("https://freemathcamp.app/settings#security");
    expect(redactLink(null)).toBeNull();
  });
});

/** Reports end to end. Needs DATABASE_URL (skipped otherwise). */
const ORIGIN = "http://localhost:3000";
const enabled = !!process.env.DATABASE_URL;

describe.skipIf(!enabled)("crash reports", () => {
  let runtime: AppRuntime;
  let app: ReturnType<typeof createApp>;
  let db: ReturnType<typeof createKysely>;
  const installId = crypto.randomUUID();

  beforeAll(() => {
    runtime = makeRuntime();
    app = createApp(runtime, { webOrigin: ORIGIN, secureCookies: false });
    db = createKysely(process.env.DATABASE_URL!);
  });
  afterAll(async () => {
    await db.deleteFrom("crash_reports").where("install_id", "=", installId).execute();
    await db.destroy();
    await runtime.dispose();
  });

  const report = (body: object) => request(app).post("/api/crash-reports").set("x-fmc-client", "ios").send(body);

  it("takes a report from the app while signed out, without the link's secrets", async () => {
    const res = await report({
      installId,
      kind: "js_fatal",
      message: "TypeError: undefined is not an object",
      stack: "at LessonScreen (lesson/[id].tsx:42)",
      appVersion: "1.3.0",
      osVersion: "iOS 27.2",
      route: "/lesson/place-value",
      link: "https://freemathcamp.app/verify-email?token=secret-token",
      details: { previousLaunch: true },
      occurredAt: new Date().toISOString(),
    });
    expect(res.status).toBe(201);
    const row = await db.selectFrom("crash_reports").selectAll().where("install_id", "=", installId).executeTakeFirstOrThrow();
    expect(row).toMatchObject({ kind: "js_fatal", platform: "ios", route: "/lesson/place-value", link: "https://freemathcamp.app/verify-email?token=…" });
    expect(row.details).toEqual({ previousLaunch: true });
  });

  it("cuts long text to length instead of refusing it", async () => {
    expect((await report({ installId, kind: "js_error", message: "x".repeat(5_000), stack: "y".repeat(9_000) })).status).toBe(201);
    const row = await db.selectFrom("crash_reports").select(["message", "stack"]).where("install_id", "=", installId).where("kind", "=", "js_error").executeTakeFirstOrThrow();
    expect(row.message).toHaveLength(1_000);
    expect(row.stack).toHaveLength(8_000);
  });

  it("refuses unknown kinds and cross-site posts", async () => {
    expect((await report({ installId, kind: "oops", message: "x" })).status).toBe(400);
    expect((await request(app).post("/api/crash-reports").set("Origin", "https://evil.example").send({ kind: "js_error", message: "x" })).status).toBe(403);
  });

  // The admin's own view of them is covered in admin.test.ts, which owns the admin account.
  it("keeps the list of reports from everyone but the admin", async () => {
    expect((await request(app).get("/api/admin/crash-reports")).status).toBe(401);
  });
});
