"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, CopyPlus, History, Loader2, Maximize2, RotateCw, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/debounce";
import { api, ApiError, type EmailBroadcast, type EmailBroadcastDetail, type EmailOverview, type EmailPreview, type EmailStatus } from "@/lib/api";
import { relative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SELECT } from "./admin-form";
import { adminKeys } from "./admin-shared";
import { EMAIL_STATUS, EmailAudienceChips, EmailFrame, EmailPreviewDialog } from "./email-parts";
import { errorMessage, learners, sentAt } from "./push-parts";

const PAGE_SIZE = 20;
const STATUSES: EmailStatus[] = ["sent", "pending", "skipped", "failed"];

/** What was sent before, newest first. Each one opens to the email itself and the learners it went to. */
export function EmailHistory({ overview, onReuse }: { overview: { data: EmailOverview | undefined; isError: boolean }; onReuse: (email: EmailBroadcast) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const sent = overview.data?.broadcasts;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-primary" /> Sent
        </CardTitle>
        <CardDescription>The last 50 emails, newest first. Open one to see it and the learners it went to.</CardDescription>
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
                      <span className="min-w-0 truncate text-sm font-semibold">{b.message.subject}</span>
                      <span className="shrink-0 text-xs text-muted-foreground" title={sentAt(b.sentAt)}>
                        {relative(b.sentAt)}
                        {b.sentBy && ` · ${b.sentBy}`}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                      <span className="text-foreground">{b.message.heading}</span> · {b.message.body}
                    </p>
                    <EmailAudienceChips audience={b.audience} />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {learners(b.learners)} · <DeliveryLine d={b.delivery} />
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
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">
          {openId && (
            <EmailDetail
              key={openId}
              id={openId}
              onReuse={(email) => {
                setOpenId(null);
                onReuse(email);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </Card>
  );
}

/** How an email went, in one line: learners it was sent to, still going out, and missed. */
function DeliveryLine({ d }: { d: EmailBroadcast["delivery"] }) {
  return (
    <>
      <span className="font-medium text-foreground">{d.sent.toLocaleString()} sent</span>
      {d.pending > 0 && (
        <>
          {" "}
          · <Loader2 className="inline size-3 animate-spin align-[-2px]" /> {d.pending.toLocaleString()} going out
        </>
      )}
      {d.skipped > 0 && <> · {d.skipped.toLocaleString()} not sent</>}
      {d.failed > 0 && (
        <>
          {" "}
          · <span className="text-danger">{d.failed.toLocaleString()} failed</span>
        </>
      )}
    </>
  );
}

/** One email: how it looked, who it was aimed at, and every learner it went to with how it fared. */
function EmailDetail({ id, onReuse }: { id: string; onReuse: (email: EmailBroadcast) => void }) {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | EmailStatus>("all");
  const [page, setPage] = useState(1);
  const [fullSize, setFullSize] = useState(false);
  const q = useDebouncedValue(query.trim());
  const { data, error, isPlaceholderData } = useQuery({
    queryKey: adminKeys.emailDetail(id, q, status, page),
    queryFn: ({ signal }) =>
      api.get<EmailBroadcastDetail>(`/admin/email/${id}?${new URLSearchParams({ q, page: String(page), pageSize: String(PAGE_SIZE), ...(status !== "all" && { status }) })}`, { signal }),
    placeholderData: keepPreviousData,
    // While it's still going out, keep each learner's state moving.
    refetchInterval: (query) => ((query.state.data?.broadcast.delivery.pending ?? 0) > 0 ? 4000 : false),
  });
  const b = data?.broadcast;
  // The email as it was written, laid out again for the admin's own account.
  const shown = b ? JSON.stringify({ message: b.message, optional: b.audience.respectOptOut }) : "";
  const preview = useQuery({
    queryKey: adminKeys.emailPreview(shown),
    queryFn: () => api.post<EmailPreview>("/admin/email/preview", JSON.parse(shown)),
    enabled: shown !== "",
    staleTime: Infinity,
  });
  const retry = useMutation({
    mutationFn: () => api.post<{ retried: number }>(`/admin/email/${id}/retry`),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: adminKeys.email });
      toast.success(r.retried === 0 ? "Nothing had failed" : `Trying ${learners(r.retried)} again`);
    },
    onError: (e) => toast.error(errorMessage(e, "Couldn't try them again.")),
  });

  if (error && !data)
    return (
      <SheetHeader>
        <SheetTitle>{error instanceof ApiError && error.status === 404 ? "Email not found" : "Couldn't load this email"}</SheetTitle>
        <SheetDescription>{error instanceof ApiError && error.status === 404 ? "It isn't in the record any more." : "Close this and try again."}</SheetDescription>
      </SheetHeader>
    );
  if (!data || !b)
    return (
      <div className="space-y-4 p-4">
        <SheetTitle className="sr-only">Loading the email</SheetTitle>
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );

  const d = b.delivery;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const tiles: [label: string, value: number, tone?: string][] = [
    ["Learners", b.learners],
    ["Sent", d.sent],
    ["Not sent", d.skipped],
    ["Failed", d.failed, d.failed > 0 ? "text-danger" : undefined],
  ];

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="pr-8 text-base">{b.message.subject}</SheetTitle>
        <SheetDescription>
          Sent {sentAt(b.sentAt)}
          {b.sentBy && ` by ${b.sentBy}`}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-6 p-4">
        <div className="space-y-3">
          <div className="overflow-hidden rounded-xl border">
            <div className="max-h-80 overflow-y-auto bg-[#f1f3fa]">{preview.data ? <EmailFrame html={preview.data.html} title="The email as it was sent" /> : <Skeleton className="h-80 rounded-none" />}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setFullSize(true)} disabled={!preview.data}>
              <Maximize2 /> Full size
            </Button>
            <Button variant="outline" size="sm" onClick={() => onReuse(b)}>
              <CopyPlus /> Use it again
            </Button>
          </div>
          <EmailAudienceChips audience={b.audience} />
        </div>

        <div className="space-y-2">
          <dl className="grid grid-cols-4 gap-2 text-center">
            {tiles.map(([label, value, tone]) => (
              <div key={label} className="rounded-lg border px-1 py-2">
                <dd className={cn("text-xl font-semibold tabular-nums", tone)}>{value.toLocaleString()}</dd>
                <dt className="text-xs text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>
          {d.pending > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> {d.pending.toLocaleString()} still going out, a few at a time.
            </p>
          )}
          {d.failed > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger/10 px-3 py-2 text-xs">
              <span>The mail provider didn&apos;t take {d.failed === 1 ? "one of them" : `${d.failed.toLocaleString()} of them`}, even after several tries.</span>
              <Button variant="outline" size="sm" disabled={retry.isPending} onClick={() => retry.mutate()}>
                {retry.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />} Try them again
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Sent means handed to the mail provider, which is as far as this can see. Not sent means the learner turned optional emails off, or their account changed, before it reached their turn.
          </p>
        </div>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Who it went to</h3>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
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
            <select
              className={SELECT}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status);
                setPage(1);
              }}
              aria-label="How it went"
            >
              <option value="all">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EMAIL_STATUS[s].label}
                </option>
              ))}
            </select>
          </div>
          {data.recipients.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {q ? <>Nobody it went to matches &ldquo;{q}&rdquo;.</> : status !== "all" ? `None of them is marked ${EMAIL_STATUS[status].label.toLowerCase()}.` : "The accounts it went to have since been deleted."}
            </p>
          ) : (
            <ul className={cn("divide-y rounded-lg border transition-opacity", isPlaceholderData && "opacity-60")}>
              {data.recipients.map((r) => {
                const s = EMAIL_STATUS[r.status];
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{r.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{r.email}</div>
                    </div>
                    <span className={cn("flex shrink-0 items-center gap-1 text-xs font-medium", s.tone)} title={r.at ? `${s.hint} ${sentAt(r.at)}.` : s.hint}>
                      {r.status === "pending" && <Loader2 className="size-3 animate-spin" />}
                      {s.label}
                      {r.at && r.status === "sent" && <span className="font-normal text-muted-foreground">{relative(r.at)}</span>}
                    </span>
                  </li>
                );
              })}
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
      <EmailPreviewDialog open={fullSize} onOpenChange={setFullSize} subject={b.message.subject} html={preview.data?.html} />
    </>
  );
}
