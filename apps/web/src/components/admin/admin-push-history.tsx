"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, History, Loader2, MailOpen, Monitor, Search, Smartphone } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/debounce";
import { api, ApiError, type Broadcast, type BroadcastDetail, type BroadcastDeviceStatus, type BroadcastOverview } from "@/lib/api";
import { relative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { adminKeys } from "./admin-shared";
import { AudienceChips, count, Destination, learners, PushPreview, sentAt } from "./push-parts";

const PAGE_SIZE = 20;

/** What became of a push on a device, in the admin's words. */
const STATUS: Record<BroadcastDeviceStatus, { label: string; hint: string; tone: string }> = {
  sent: { label: "Pushed", hint: "Handed to Apple or the browser's push service.", tone: "text-success" },
  pending: { label: "Going out", hint: "Waiting its turn, or being tried again.", tone: "text-muted-foreground" },
  failed: { label: "Failed", hint: "The push service didn't take it, even after several tries.", tone: "text-danger" },
  gone: { label: "No longer registered", hint: "The device signed out or turned push off before it went.", tone: "text-warning" },
  skipped: { label: "Not pushed", hint: "The learner had already read it in the app, or this server isn't set up to push to this kind of device.", tone: "text-muted-foreground" },
};
/** Everything that isn't pushed or still on its way, most worth knowing about first. */
const MISSED: BroadcastDeviceStatus[] = ["failed", "gone", "skipped"];

/** What was sent before, newest first. Each one opens to the accounts and devices it went to. */
export function PushHistory({ overview }: { overview: { data: BroadcastOverview | undefined; isError: boolean } }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const sent = overview.data?.broadcasts;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-primary" /> Sent
        </CardTitle>
        <CardDescription>The last 50 pushes, newest first. Open one to see the accounts and devices it went to.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {overview.isError ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load what was sent. Refresh to try again.</p>
        ) : !sent ? (
          <div className="space-y-2 px-4">
            <Skeleton className="h-20 rounded-lg" />
            <Skeleton className="h-20 rounded-lg" />
          </div>
        ) : sent.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing sent yet.</p>
        ) : (
          <ul className="divide-y border-t">
            {sent.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => setOpenId(b.id)} className="group flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted/50">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-semibold">{b.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground" title={sentAt(b.sentAt)}>
                        {relative(b.sentAt)}
                        {b.sentBy && ` · ${b.sentBy}`}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{b.body}</p>
                    <AudienceChips audience={b.audience} />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {learners(b.learners)} on {count(b.devices, "device", "devices")} · <DeliveryLine d={b.delivery} />
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <Sheet open={openId !== null} onOpenChange={(open) => !open && setOpenId(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">{openId && <PushDetail key={openId} id={openId} />}</SheetContent>
      </Sheet>
    </Card>
  );
}

/** How a push went, in one line: devices pushed, still going out and missed, and learners who opened it. */
function DeliveryLine({ d }: { d: Broadcast["delivery"] }) {
  const missed = MISSED.reduce((n, s) => n + d[s], 0);
  return (
    <>
      <span className="font-medium text-foreground">{d.sent.toLocaleString()} pushed</span>
      {d.pending > 0 && (
        <>
          {" "}
          · <Loader2 className="inline size-3 animate-spin align-[-2px]" /> {d.pending.toLocaleString()} going out
        </>
      )}
      {missed > 0 && <> · {missed.toLocaleString()} not pushed</>} · {d.opened.toLocaleString()} opened
    </>
  );
}

/** One push: what it said, who it was aimed at, and every account it went to with the devices it was aimed at on each. */
function PushDetail({ id }: { id: string }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(query.trim());
  const { data, error, isPlaceholderData } = useQuery({
    queryKey: adminKeys.pushDetail(id, q, page),
    queryFn: ({ signal }) => api.get<BroadcastDetail>(`/admin/push/${id}?${new URLSearchParams({ q, page: String(page), pageSize: String(PAGE_SIZE) })}`, { signal }),
    placeholderData: keepPreviousData,
    // While it's still going out, keep the devices' states moving.
    refetchInterval: (query) => ((query.state.data?.broadcast.delivery.pending ?? 0) > 0 ? 4000 : false),
  });

  if (error && !data)
    return (
      <SheetHeader>
        <SheetTitle>{error instanceof ApiError && error.status === 404 ? "Push not found" : "Couldn't load this push"}</SheetTitle>
        <SheetDescription>{error instanceof ApiError && error.status === 404 ? "It isn't in the record any more." : "Close this and try again."}</SheetDescription>
      </SheetHeader>
    );
  if (!data)
    return (
      <div className="space-y-4 p-4">
        <SheetTitle className="sr-only">Loading the push</SheetTitle>
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );

  const b = data.broadcast;
  const d = b.delivery;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const tiles: [label: string, value: number][] = [
    ["Learners", b.learners],
    ["Devices", b.devices],
    ["Pushed", d.sent],
    ["Opened", d.opened],
  ];
  const others = (["pending", ...MISSED] as const).filter((s) => d[s] > 0);

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="pr-8 text-base">{b.title}</SheetTitle>
        <SheetDescription>
          Sent {sentAt(b.sentAt)}
          {b.sentBy && ` by ${b.sentBy}`}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-6 p-4">
        <div className="space-y-3">
          <PushPreview title={b.title} body={b.body} />
          <p className="text-xs text-muted-foreground">
            A tap opens <Destination href={b.href} />.
          </p>
          <AudienceChips audience={b.audience} />
        </div>

        <div className="space-y-2">
          <dl className="grid grid-cols-4 gap-2 text-center">
            {tiles.map(([label, value]) => (
              <div key={label} className="rounded-lg border px-1 py-2">
                <dd className="text-xl font-semibold tabular-nums">{value.toLocaleString()}</dd>
                <dt className="text-xs text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>
          {others.length > 0 && (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {others.map((s) => (
                <li key={s} title={STATUS[s].hint}>
                  <span className={cn("font-medium tabular-nums", STATUS[s].tone)}>{d[s].toLocaleString()}</span> {STATUS[s].label.toLowerCase()}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Learners and devices are counted as they were when it was sent. Opened means read in the notification centre or tapped as a push.
          </p>
        </div>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Who it went to</h3>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email or username"
              aria-label="Search the learners it went to"
              className="pl-8"
              maxLength={100}
            />
          </div>
          {data.recipients.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{q ? <>Nobody it went to matches &ldquo;{q}&rdquo;.</> : "The accounts it went to have since been deleted."}</p>
          ) : (
            <ul className={cn("divide-y rounded-lg border transition-opacity", isPlaceholderData && "opacity-60")}>
              {data.recipients.map((r) => (
                <li key={r.id} className="space-y-2 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{r.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{r.email}</div>
                    </div>
                    {r.openedAt && (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-success" title={sentAt(r.openedAt)}>
                        <MailOpen className="size-3.5" /> Opened {relative(r.openedAt)}
                      </span>
                    )}
                  </div>
                  <ul className="space-y-1">
                    {r.devices.map((device, i) => {
                      const Icon = device.platform === "ios" ? Smartphone : Monitor;
                      const status = STATUS[device.status];
                      return (
                        <li key={i} className="flex items-center justify-between gap-3 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                            <Icon className="size-3.5 shrink-0" />
                            <span className="truncate">{device.label}</span>
                          </span>
                          <span className={cn("flex shrink-0 items-center gap-1 font-medium", status.tone)} title={device.at ? `${status.hint} ${sentAt(device.at)}.` : status.hint}>
                            {device.status === "pending" && <Loader2 className="size-3 animate-spin" />}
                            {status.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground tabular-nums">
                Page {page} of {pages} · {learners(data.total)}
              </span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
                  <ChevronLeft />
                </Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
                  <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
