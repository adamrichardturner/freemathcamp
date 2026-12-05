import { Effect } from "effect";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { recordCrashReport } from "../../application/crash-reports";
import { handle, type AppRuntime } from "../runtime";
import { CrashReportBody, decode } from "../validation";

/**
 * /api/crash-reports: the iOS app reports its crashes and errors here. It works
 * signed out too (a crash can happen before sign-in) and nothing ties a report
 * to an account. Limited per network so a crash loop can't flood the table.
 */
export const crashReportRoutes = (runtime: AppRuntime) => {
  const router = Router();
  const h = handle(runtime);
  const limiter = rateLimit({
    windowMs: 60 * 60_000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(req.clientIp),
    message: { error: { code: "RateLimited", message: "Too many reports." } },
  });

  router.post(
    "/",
    limiter,
    h((req, res) =>
      Effect.gen(function* () {
        const b = yield* decode(CrashReportBody, req.body);
        res.status(201);
        return yield* recordCrashReport({
          installId: b.installId ?? null,
          kind: b.kind,
          message: b.message,
          stack: b.stack ?? null,
          platform: b.platform,
          appVersion: b.appVersion ?? null,
          build: b.build ?? null,
          osVersion: b.osVersion ?? null,
          device: b.device ?? null,
          route: b.route ?? null,
          link: b.link ?? null,
          details: (b.details as Record<string, unknown> | null | undefined) ?? null,
          occurredAt: b.occurredAt,
        });
      }),
    ),
  );

  return router;
};
