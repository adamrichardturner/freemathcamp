"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/hooks/queries";
import { api, ApiError, type EmailBroadcast, type EmailOverview } from "@/lib/api";
import { EmailCompose } from "./admin-email";
import { EmailHistory } from "./admin-email-history";
import { adminKeys, AdminNav, NoAccess } from "./admin-shared";
import { learners } from "./push-parts";

/**
 * Email Management: write an email in the same layout as every other one and
 * send it to everyone, a segment or chosen learners, and look back at what was
 * sent and who it went to. Hidden from everyone but the admin, which is only
 * cosmetic: every /api/admin route refuses anyone else on the server.
 */
export function AdminEmailView() {
  const { user, ready } = useSession();
  const allowed = !!user?.isAdmin;
  const overview = useQuery({
    queryKey: adminKeys.email,
    queryFn: () => api.get<EmailOverview>("/admin/email"),
    enabled: allowed,
    // While an email is still going out, keep the numbers moving.
    refetchInterval: (q) => (q.state.data?.broadcasts.some((b) => b.delivery.pending > 0) ? 4000 : false),
  });
  /** An earlier email put back in the form; `n` changes each time, so the form starts over from it. */
  const [seed, setSeed] = useState<{ n: number; email: EmailBroadcast } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  if (!ready)
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full max-w-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  if (!allowed || (overview.error instanceof ApiError && overview.error.status === 403)) return <NoAccess />;
  const reach = overview.data?.reach;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <AdminNav current="/admin/email" />
        <h1 className="font-display text-4xl sm:text-5xl">Emails</h1>
        <p className="max-w-2xl text-muted-foreground">
          {reach
            ? reach.learners === 0
              ? "No learner has confirmed their email yet. "
              : `${learners(reach.learners)} ${reach.learners === 1 ? "has" : "have"} a confirmed email, and ${reach.emailsOn === reach.learners ? "all of them have" : `${reach.emailsOn.toLocaleString()} of them have`} optional emails on. `
            : ""}
          Learners can turn optional emails off in their settings or from the link in any of them.
        </p>
      </header>

      <div ref={top} className="scroll-mt-24">
        <EmailCompose key={seed?.n ?? 0} overview={overview.data} seed={seed?.email} />
      </div>
      <EmailHistory
        overview={overview}
        onReuse={(email) => {
          setSeed((s) => ({ n: (s?.n ?? 0) + 1, email }));
          top.current?.scrollIntoView({ behavior: "smooth" });
          toast.success("It's back in the form, ready to change");
        }}
      />
    </div>
  );
}
