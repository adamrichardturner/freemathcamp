"use client";

import { useQuery } from "@tanstack/react-query";
import { Bug, ChevronRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api, type CrashKind, type CrashReport } from "@/lib/api";
import { relative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminKeys } from "./admin-shared";

type Filter = "all" | CrashKind;
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["native_crash", "Crashes"],
  ["js_fatal", "Fatal errors"],
  ["render", "Screen errors"],
  ["js_error", "Other errors"],
  ["hang", "Hangs"],
];
/** What each kind meant for the learner. */
const KIND: Record<CrashKind, { label: string; tone: "destructive" | "secondary" | "outline" }> = {
  native_crash: { label: "Crash", tone: "destructive" },
  js_fatal: { label: "Fatal error", tone: "destructive" },
  render: { label: "Screen error", tone: "secondary" },
  js_error: { label: "Error", tone: "outline" },
  hang: { label: "Hang", tone: "outline" },
};

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The same failure on the same app version, however many times and phones it came from. */
const grouped = (reports: CrashReport[]) => {
  const groups = new Map<string, CrashReport[]>();
  for (const r of reports) {
    const key = `${r.kind}|${r.appVersion ?? ""}|${r.message}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].map(([key, items]) => ({ key, items, latest: items[0]!, phones: new Set(items.map((i) => i.installId ?? i.id)).size }));
};

/**
 * Crash and error reports from the iOS app (the newest 200), grouped so one
 * failure reads as one row. Open a row for the stack, and for each time it
 * happened: the phone, the screen that was open and the link that opened the app.
 */
export function AdminCrashes() {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const reports = useQuery({
    queryKey: adminKeys.crashes(filter),
    queryFn: () => api.get<{ reports: CrashReport[] }>(`/admin/crash-reports?limit=200${filter === "all" ? "" : `&kind=${filter}`}`),
  });
  const groups = grouped(reports.data?.reports ?? []);

  return (
    <Card>
      <CardHeader className="sm:grid-cols-[1fr_auto]">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Bug className="size-4 text-primary" /> iOS app crash reports
          </CardTitle>
          <CardDescription>
            {reports.data ? `${reports.data.reports.length} recent ${reports.data.reports.length === 1 ? "report" : "reports"} in ${groups.length} ${groups.length === 1 ? "group" : "groups"}. ` : ""}
            Kept for 90 days and not linked to accounts.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as Filter)} variant="outline" size="sm" aria-label="Kind of report">
            {FILTERS.map(([value, label]) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button variant="outline" size="sm" onClick={() => void reports.refetch()} disabled={reports.isFetching} aria-label="Refresh crash reports">
            <RefreshCw className={cn("size-3.5", reports.isFetching && "animate-spin")} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="px-0">
        {reports.isPending ? (
          <div className="space-y-2 px-4">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : reports.isError ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load the crash reports. Refresh to try again.</p>
        ) : groups.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">No reports{filter === "all" ? "" : " of this kind"} in the last 90 days.</p>
        ) : (
          <ul className="max-h-[36rem] divide-y overflow-auto border-t">
            {groups.map(({ key, items, latest, phones }) => {
              const expanded = open === key;
              return (
                <li key={key}>
                  <button type="button" onClick={() => setOpen(expanded ? null : key)} aria-expanded={expanded} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50">
                    <ChevronRight className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge variant={KIND[latest.kind].tone}>{KIND[latest.kind].label}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {latest.appVersion ? `v${latest.appVersion}${latest.build ? ` (${latest.build})` : ""}` : "Unknown version"} · {relative(latest.receivedAt)}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm font-medium break-words">{latest.message}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                      <span className="block text-sm font-semibold text-foreground">×{items.length}</span>
                      {phones} {phones === 1 ? "phone" : "phones"}
                    </span>
                  </button>
                  {expanded && (
                    <div className="space-y-3 bg-muted/30 px-4 pt-1 pb-4 sm:pl-11">
                      {latest.stack && <pre className="max-h-72 overflow-auto rounded-lg border bg-card p-3 text-xs leading-relaxed whitespace-pre-wrap">{latest.stack}</pre>}
                      <div className="overflow-auto">
                        <table className="w-full min-w-[560px] text-xs">
                          <thead className="text-left text-muted-foreground">
                            <tr>
                              <th className="py-1 pr-3 font-medium">When</th>
                              <th className="py-1 pr-3 font-medium">Phone</th>
                              <th className="py-1 pr-3 font-medium">Screen</th>
                              <th className="py-1 font-medium">Opened by</th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.slice(0, 25).map((r) => (
                              <tr key={r.id} className="border-t align-top">
                                <td className="py-1.5 pr-3 whitespace-nowrap">{when(r.occurredAt)}</td>
                                <td className="py-1.5 pr-3">{[r.device, r.osVersion].filter(Boolean).join(" · ") || "Unknown"}</td>
                                <td className="py-1.5 pr-3 font-mono break-all">{r.route ?? "–"}</td>
                                <td className="py-1.5 font-mono break-all">{r.link ?? "–"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {items.length > 25 && <p className="pt-2 text-xs text-muted-foreground">And {items.length - 25} more.</p>}
                      </div>
                      {latest.details && Object.keys(latest.details).length > 0 && (
                        <pre className="max-h-48 overflow-auto rounded-lg border bg-card p-3 text-xs whitespace-pre-wrap">{JSON.stringify(latest.details, null, 2)}</pre>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
