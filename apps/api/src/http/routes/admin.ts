import { Effect } from "effect";
import { Router } from "express";
import { adminDeleteUser, adminOverview, adminResetProgress, adminSetPassword, adminUserDetail, adminUsers } from "../../application/admin";
import { broadcastDetail, broadcastOverview, previewBroadcast, sendBroadcast } from "../../application/broadcasts";
import { recentCrashReports } from "../../application/crash-reports";
import { currentUser, requireAdmin } from "../middleware/auth";
import { handle, type AppRuntime } from "../runtime";
import {
  AdminDeleteBody,
  AdminPasswordBody,
  AdminUserCourseParams,
  AdminUserParams,
  AdminUsersQuery,
  BroadcastAudienceBody,
  BroadcastBody,
  BroadcastParams,
  BroadcastRecipientsQuery,
  CourseParams,
  CrashReportsQuery,
  decode,
  ResetProgressBody,
} from "../validation";

/** /api/admin — analytics and account management. Every route is behind requireAdmin. */
export const adminRoutes = (runtime: AppRuntime) => {
  const router = Router();
  const h = handle(runtime);

  router.use(requireAdmin);

  router.get("/overview/:courseId", h((req) => Effect.flatMap(decode(CourseParams, req.params), (p) => adminOverview(p.courseId))));

  router.get(
    "/users",
    h((req) => Effect.flatMap(decode(AdminUsersQuery, req.query), (q) => adminUsers({ query: q.q, platform: q.platform, page: q.page, pageSize: q.pageSize }))),
  );

  // Crash and error reports from the iOS app, newest first.
  router.get("/crash-reports", h((req) => Effect.flatMap(decode(CrashReportsQuery, req.query), (q) => recentCrashReports(q.limit, q.kind))));

  // Pushes the admin sends by hand: who can be reached and what was sent, a count for an audience, sending one, and who one went to.
  router.get("/push", h(() => broadcastOverview));
  router.post("/push/audience", h((req) => Effect.flatMap(decode(BroadcastAudienceBody, req.body), (b) => previewBroadcast(b.audience))));
  router.post(
    "/push",
    h((req, res) =>
      Effect.gen(function* () {
        const body = yield* decode(BroadcastBody, req.body);
        const admin = yield* currentUser(req);
        res.status(201);
        return yield* sendBroadcast(admin.id, body);
      }),
    ),
  );

  // One push: the accounts it went to, the devices it was aimed at on each, and how it fared there.
  router.get(
    "/push/:id",
    h((req) =>
      Effect.gen(function* () {
        const { id } = yield* decode(BroadcastParams, req.params);
        const q = yield* decode(BroadcastRecipientsQuery, req.query);
        return yield* broadcastDetail(id, { query: q.q, page: q.page, pageSize: q.pageSize });
      }),
    ),
  );

  router.get(
    "/users/:id/:courseId",
    h((req) => Effect.flatMap(decode(AdminUserCourseParams, req.params), (p) => adminUserDetail(p.id, p.courseId))),
  );

  router.post(
    "/users/:id/password",
    h((req) =>
      Effect.gen(function* () {
        const { id } = yield* decode(AdminUserParams, req.params);
        const { password } = yield* decode(AdminPasswordBody, req.body);
        return yield* adminSetPassword(id, password);
      }),
    ),
  );

  router.post(
    "/users/:id/reset-progress",
    h((req) =>
      Effect.gen(function* () {
        const { id } = yield* decode(AdminUserParams, req.params);
        const { courseId } = yield* decode(ResetProgressBody, req.body);
        return yield* adminResetProgress(id, courseId);
      }),
    ),
  );

  router.delete(
    "/users/:id",
    h((req) =>
      Effect.gen(function* () {
        const { id } = yield* decode(AdminUserParams, req.params);
        const { confirmEmail } = yield* decode(AdminDeleteBody, req.body);
        return yield* adminDeleteUser(id, confirmEmail);
      }),
    ),
  );

  return router;
};
