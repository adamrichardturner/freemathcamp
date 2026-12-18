"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/hooks/queries";
import { api, ApiError, type BroadcastOverview } from "@/lib/api";
import { PushCompose } from "./admin-push";
import { PushHistory } from "./admin-push-history";
import { adminKeys, AdminNav, NoAccess } from "./admin-shared";
import { devicesByPlatform, learners } from "./push-parts";

/**
 * Push Management: write a push notification and send it, and look back at what
 * was sent and who it went to. Hidden from everyone but the admin, which is
 * only cosmetic: every /api/admin route refuses anyone else on the server.
 */
export function AdminPushView() {
  const { user, ready } = useSession();
  const allowed = !!user?.isAdmin;
  const overview = useQuery({
    queryKey: adminKeys.push,
    queryFn: () => api.get<BroadcastOverview>("/admin/push"),
    enabled: allowed,
    // While a push is still going out, keep the numbers moving.
    refetchInterval: (q) => (q.state.data?.broadcasts.some((b) => b.delivery.pending > 0) ? 4000 : false),
  });

  if (!ready)
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full max-w-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  if (!allowed || (overview.error instanceof ApiError && overview.error.status === 403)) return <NoAccess />;
  const reach = overview.data?.reach;
  const total = overview.data?.learners;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <AdminNav current="/admin/push" />
        <h1 className="font-display text-4xl sm:text-5xl">Push notifications</h1>
        <p className="max-w-2xl text-muted-foreground">
          {reach
            ? reach.learners === 0
              ? "No learner has push switched on yet. "
              : `${total === undefined ? learners(reach.learners) : `${reach.learners.toLocaleString()} of ${learners(total)}`} ${reach.learners === 1 ? "has" : "have"} push on, across ${devicesByPlatform(reach)}. `
            : ""}
          A push only reaches a learner who has turned notifications on, in the iOS app or in a browser. Whatever you send also waits in their notification centre.
        </p>
      </header>

      <PushCompose overview={overview.data} />
      <PushHistory overview={overview} />
    </div>
  );
}
