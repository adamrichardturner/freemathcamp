"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, Clock, Megaphone, Target, TrendingUp, Users } from "lucide-react";
import { ButtonLink } from "@/components/app/button-link";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/hooks/queries";
import { api, ApiError, type AdminOverview } from "@/lib/api";
import { COURSE_ID } from "@/lib/course";
import { duration, pct } from "@/lib/format";
import { AdminCharts, AdminTime, LessonTable } from "./admin-charts";
import { AdminCrashes } from "./admin-crashes";
import { adminKeys, AdminNav, NoAccess } from "./admin-shared";
import { AdminUsers } from "./admin-users";

/**
 * The admin panel. The page is hidden from everyone but the admin, but that's
 * only cosmetic: every /api/admin route refuses anyone else on the server.
 */
export function AdminView() {
  const { user, ready } = useSession();
  const allowed = !!user?.isAdmin;
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: () => api.get<AdminOverview>(`/admin/overview/${COURSE_ID}`), enabled: allowed });

  if (!ready) return <AdminSkeleton />;
  if (!allowed || (overview.error instanceof ApiError && overview.error.status === 403)) return <NoAccess />;
  if (overview.isError)
    return <p className="py-20 text-center text-muted-foreground">Couldn&apos;t load the admin panel. Refresh to try again.</p>;
  if (!overview.data) return <AdminSkeleton />;
  const t = overview.data.totals;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <AdminNav current="/admin" />
        <h1 className="font-display text-4xl sm:text-5xl">Who is learning</h1>
        <p className="max-w-2xl text-muted-foreground">
          {t.users.toLocaleString()} {t.users === 1 ? "account" : "accounts"}, {t.active7.toLocaleString()} practised in the last 7 days, and {pct(t.accuracy)} of{" "}
          {t.problems.toLocaleString()} problems were solved first time.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Users} label="Accounts" value={t.users.toLocaleString()} sub={`${t.signups7} new in 7 days · ${t.signups30} in 30`} />
        <Kpi icon={Activity} label="Active learners" value={t.active7.toLocaleString()} sub={`${t.active30} in 30 days · ${t.verified} verified`} />
        <Kpi icon={Target} label="Problems solved" value={t.problems.toLocaleString()} sub={`${t.sessionsCompleted.toLocaleString()} sessions completed`} />
        <Kpi icon={TrendingUp} label="First-try accuracy" value={pct(t.accuracy)} sub={`${t.cleanSolves.toLocaleString()} clean solves`} />
      </section>

      <Card className="py-4">
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Megaphone className="size-5" />
          </span>
          <div className="min-w-48 flex-1">
            <h2 className="font-semibold">Push Management</h2>
            <p className="text-sm text-muted-foreground">Write a push, send it to everyone, a segment or chosen learners, and see which accounts and devices each one went to.</p>
          </div>
          <ButtonLink href="/admin/push" variant="outline">
            Open <ArrowRight />
          </ButtonLink>
        </CardContent>
      </Card>

      <AdminTime time={overview.data.time} />
      <AdminCharts overview={overview.data} />
      <LessonTable lessons={overview.data.lessons} />
      <AdminUsers />
      <AdminCrashes />

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3.5" /> Learners have spent {duration(t.timeMs)} practising in total.
      </p>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub }: { icon: typeof Users; label: string; value: string; sub: string }) {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="px-4">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Icon className="size-4 text-primary" /> {label}
        </div>
        <div className="mt-1 text-2xl font-semibold tabular-nums sm:text-3xl">{value}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </CardContent>
    </Card>
  );
}

function AdminSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-24 w-full max-w-xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
