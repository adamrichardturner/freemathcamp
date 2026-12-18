"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing, Check, Download, Loader2, Monitor, PenLine, Plus, Search, Send, Smartphone, TriangleAlert, Users, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDebouncedValue } from "@/hooks/debounce";
import { useSession } from "@/hooks/queries";
import {
  api,
  ApiError,
  type AdminUser,
  type AdminUserPage,
  type BroadcastAudience,
  type BroadcastOverview,
  type BroadcastReach,
  type Practised,
  type VersionOp,
} from "@/lib/api";
import { IOS_APP } from "@/lib/site";
import { cn } from "@/lib/utils";
import { adminKeys } from "./admin-shared";
import { AudienceChips, count, Destination, DESTINATIONS, devicesByPlatform, errorMessage, learners, PRACTISED, PushPreview } from "./push-parts";

const TITLE_MAX = 80;
const BODY_MAX = 300;
/** As the API checks them: a version like 1.5 or 1.5.2, and a link that's a page of the site or an https address elsewhere. */
const VERSION = /^\d{1,5}(\.\d{1,5}){0,3}$/;
const SITE_PATH = /^\/(?![/\\])[\w\-./~#?=&%]*$/;
const isOutside = (link: string) => /^https:\/\//.test(link);
const isLink = (link: string) => {
  if (SITE_PATH.test(link)) return true;
  if (!/^https:\/\/\S+$/.test(link)) return false;
  try {
    const url = new URL(link);
    return !url.username && !url.password && url.hostname.includes(".");
  } catch {
    return false;
  }
};

const SELECT =
  "h-8 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";
const TEXTAREA =
  "block min-h-24 w-full resize-y rounded-lg border border-input bg-white px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

const OTHER = "other";

type Mode = "everyone" | "segment" | "chosen";
const MODES: [Mode, string][] = [
  ["everyone", "Everyone"],
  ["segment", "A segment"],
  ["chosen", "Chosen learners"],
];

type Op = "any" | VersionOp;
const OPS: [Op, string][] = [
  ["any", "Any version"],
  ["eq", "Exactly"],
  ["lte", "This or earlier"],
  ["gte", "This or later"],
  ["lt", "Earlier than"],
  ["gt", "Later than"],
];
/** What the segment controls hold. Versions stay as typed until they're checked. */
interface Segment {
  platform: BroadcastAudience["platform"];
  appOp: Op;
  appVersion: string;
  osOp: Op;
  osVersion: string;
  deviceKind: "any" | "phone" | "tablet";
  practised: "any" | Practised;
}
const NO_SEGMENT: Segment = { platform: "all", appOp: "any", appVersion: "", osOp: "any", osVersion: "", deviceKind: "any", practised: "any" };

/**
 * Pushes that get sent again and again, ready to adjust. The update one leads
 * out of the app, so it's aimed at the iOS app alone, and leaves the version to
 * fill in: "earlier than" the release that has just gone out.
 *
 * There is none that asks for a rating, on purpose: App Review allows only
 * Apple's own prompt for that (guideline 5.6.1), which the iOS app shows itself.
 */
const TEMPLATES: { id: string; label: string; icon: typeof Download; title: string; body: string; destination: string; segment: Segment }[] = [
  {
    id: "update",
    label: "Update the app",
    icon: Download,
    title: "A new version is ready",
    body: "Update FreeMathCamp for the latest lessons and improvements.",
    destination: IOS_APP.appStoreUrl,
    segment: { ...NO_SEGMENT, platform: "ios", appOp: "lt", appVersion: "" },
  },
];

type Chosen = Pick<AdminUser, "id" | "displayName" | "email">;

/** The audience the form describes, or what still has to be filled in before it means anything. */
const buildAudience = (mode: Mode, segment: Segment, chosen: Chosen[], respectReminders: boolean): { audience: BroadcastAudience; problem?: undefined } | { audience?: undefined; problem: string } => {
  if (mode === "everyone") return { audience: { platform: "all", respectReminders } };
  // A learner picked by name gets it whatever their reminder setting: the admin chose them.
  if (mode === "chosen") return chosen.length ? { audience: { userIds: chosen.map((u) => u.id), platform: "all", respectReminders: false } } : { problem: "Choose at least one learner." };

  const audience: BroadcastAudience = { platform: segment.platform, respectReminders };
  if (segment.practised !== "any") audience.practised = segment.practised;
  if (segment.platform !== "ios") return { audience };
  for (const [key, op, typed, what] of [
    ["appVersion", segment.appOp, segment.appVersion, "an app version, such as 1.5.2"],
    ["osVersion", segment.osOp, segment.osVersion, "an iOS version, such as 18 or 18.1"],
  ] as const) {
    if (op === "any") continue;
    const version = typed.trim();
    if (!VERSION.test(version)) return { problem: `Enter ${what}.` };
    audience[key] = { op, version };
  }
  if (segment.deviceKind !== "any") audience.deviceKind = segment.deviceKind;
  return { audience };
};

/**
 * Write a push and send it to everyone, a segment or chosen learners. The count
 * beside the form is worked out by the API as the audience changes, and nothing
 * goes out until it's confirmed.
 */
export function PushCompose({ overview }: { overview: BroadcastOverview | undefined }) {
  const { user } = useSession();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [destination, setDestination] = useState<string>(DESTINATIONS[0]![0]);
  const [path, setPath] = useState("");
  const [mode, setMode] = useState<Mode>("everyone");
  const [segment, setSegment] = useState<Segment>(NO_SEGMENT);
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [respectReminders, setRespectReminders] = useState(true);
  /** Set while the confirmation is open: the id this send will have, so a retry can't send it twice. */
  const [sendId, setSendId] = useState<string | null>(null);

  const href = destination === OTHER ? path.trim() : destination;
  const hrefProblem = destination === OTHER && !isLink(href) ? "Enter a path on the site, such as /courses/foundations/fractions, or an https:// link." : null;
  const messageReady = title.trim().length > 0 && body.trim().length > 0 && !hrefProblem;

  const { audience, problem } = buildAudience(mode, segment, chosen, respectReminders);
  // Counting is a request, so wait for typing and clicking to pause.
  const audienceKey = audience ? JSON.stringify(audience) : "";
  const countedKey = useDebouncedValue(audienceKey);
  const reach = useQuery({
    queryKey: adminKeys.pushReach(countedKey),
    queryFn: () => api.post<BroadcastReach>("/admin/push/audience", { audience: JSON.parse(countedKey) }),
    enabled: countedKey !== "",
    placeholderData: keepPreviousData,
  });
  const counting = !!audience && (countedKey !== audienceKey || reach.isPlaceholderData || reach.isPending);
  const reached = audience && reach.data ? reach.data : null;
  // "Everyone" is everyone a push can reach, which is fewer than everyone with an account: say how many, and who else is left out.
  const everyone = mode === "everyone" && overview?.learners !== undefined && reached && !counting ? { pushOn: overview.reach.learners, of: overview.learners } : null;
  const remindersOff = everyone && reached && respectReminders ? Math.max(0, everyone.pushOn - reached.learners) : 0;

  const send = useMutation({
    mutationFn: (v: { id: string; audience: BroadcastAudience; toMe: boolean }) =>
      api.post<{ id: string; learners: number; devices: number; duplicate: boolean }>("/admin/push", { id: v.id, title: title.trim(), body: body.trim(), href, audience: v.audience }),
    onSuccess: (r, v) => {
      void qc.invalidateQueries({ queryKey: adminKeys.push });
      if (v.toMe) return toast.success(`Sent to your ${r.devices === 1 ? "device" : `${r.devices} devices`}`);
      toast.success(r.duplicate ? "That push had already gone out" : `Sent to ${learners(r.learners)} on ${count(r.devices, "device", "devices")}`);
      setSendId(null);
      setTitle("");
      setBody("");
    },
    onError: (e, v) =>
      // Without `issues` it's the API saying the audience is empty, which for a test means the admin has no device registered.
      toast.error(v.toMe && e instanceof ApiError && e.status === 400 && !e.issues ? "Push isn't on for your own account on any device. Turn it on in Settings, then try again." : errorMessage(e, "Couldn't send the push.")),
  });

  const startFrom = (t: (typeof TEMPLATES)[number]) => {
    setTitle(t.title);
    setBody(t.body);
    setDestination(t.destination);
    setMode("segment");
    setSegment(t.segment);
  };

  const channels = overview?.channels;
  const unreachable = reached && channels ? [reached.ios > 0 && !channels.ios && "iPhones and iPads", reached.web > 0 && !channels.web && "browsers"].filter(Boolean) : [];
  const canSend = messageReady && !!reached && reached.learners > 0 && !counting && !send.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4 text-primary" /> Write a push
        </CardTitle>
        <CardDescription>Nothing goes out until you&apos;ve seen who it reaches and confirmed.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <fieldset disabled={send.isPending} className="min-w-0 space-y-6">
          <Group title="Message">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Start from</span>
              {TEMPLATES.map((t) => (
                <Button key={t.id} type="button" variant="outline" size="sm" onClick={() => startFrom(t)}>
                  <t.icon /> {t.label}
                </Button>
              ))}
            </div>
            <Labelled label="Title" aside={`${title.trim().length}/${TITLE_MAX}`}>
              {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder="Version 1.6 is here" />}
            </Labelled>
            <Labelled label="Message" aside={`${body.trim().length}/${BODY_MAX}`}>
              {(id) => (
                <textarea id={id} className={TEXTAREA} value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} placeholder="Update for the new practice modes and a faster start." />
              )}
            </Labelled>
            <Labelled
              label="A tap opens"
              error={destination === OTHER && path !== "" ? hrefProblem : null}
              help={isOutside(href) && !hrefProblem ? `Browsers open this link. The iOS app opens it from version ${IOS_APP.outsideLinksFrom} on; earlier versions open their home screen instead.` : null}
            >
              {(id) => (
                <div className="flex flex-wrap gap-2">
                  <select id={id} className={SELECT} value={destination} onChange={(e) => setDestination(e.target.value)}>
                    {DESTINATIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                    <option value={OTHER}>Another page or link</option>
                  </select>
                  {destination === OTHER && (
                    <Input value={path} onChange={(e) => setPath(e.target.value)} maxLength={300} placeholder="/courses/foundations/fractions" aria-label="Path on the site, or an https link" className="min-w-48 flex-1 font-mono" spellCheck={false} />
                  )}
                </div>
              )}
            </Labelled>
          </Group>

          <Group title="Audience">
            <ToggleGroup value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as Mode)} variant="outline" size="sm" aria-label="Who gets it">
              {MODES.map(([value, label]) => (
                <ToggleGroupItem key={value} value={value}>
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            {mode === "segment" && <SegmentFields segment={segment} onChange={setSegment} overview={overview} />}
            {mode === "chosen" && <LearnerPicker chosen={chosen} onChange={setChosen} />}

            {mode !== "chosen" && (
              <label className="flex items-start gap-3">
                <Switch className="mt-0.5" checked={respectReminders} onCheckedChange={setRespectReminders} />
                <span>
                  <span className="block text-sm font-medium">Leave out learners who turned reminders off</span>
                  <span className="block text-xs text-muted-foreground">Turn this off only for something everyone needs to know, such as a service notice.</span>
                </span>
              </label>
            )}
          </Group>
        </fieldset>

        <aside className="space-y-4">
          <PushPreview title={title} body={body} />
          <div className="rounded-xl border p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Users className="size-3.5" /> Reaches
            </div>
            {problem ? (
              <p className="mt-1 text-sm text-muted-foreground">{problem}</p>
            ) : reach.isError ? (
              <p className="mt-1 text-sm text-danger">{errorMessage(reach.error, "Couldn't count this audience.")}</p>
            ) : !reached ? (
              <Skeleton className="mt-2 h-12" />
            ) : (
              <div className={cn("transition-opacity", counting && "opacity-50")} aria-live="polite">
                <div className="mt-1 text-3xl font-semibold tabular-nums">
                  {reached.learners.toLocaleString()} <span className="text-base font-normal text-muted-foreground">{reached.learners === 1 ? "learner" : "learners"}</span>
                </div>
                <div className="text-xs text-muted-foreground">{reached.learners === 0 ? "Nobody with push on matches." : `On ${devicesByPlatform(reached)}.`}</div>
                {everyone && (
                  <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                    Everyone means everyone with push on: {everyone.pushOn.toLocaleString()} of {learners(everyone.of)}.
                    {remindersOff > 0 && ` ${remindersOff.toLocaleString()} of them turned reminders off, so ${remindersOff === 1 ? "is" : "are"} left out.`}
                  </p>
                )}
              </div>
            )}
            {unreachable.length > 0 && (
              <p className="mt-3 flex gap-2 rounded-lg bg-warning/15 p-2 text-xs">
                <TriangleAlert className="mt-px size-3.5 shrink-0 text-warning" />
                <span>This server isn&apos;t set up to push to {unreachable.join(" or ")}, so those devices won&apos;t receive it.</span>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Button size="lg" disabled={!canSend} onClick={() => setSendId(crypto.randomUUID())}>
              <Send /> {reached && reached.learners > 0 && !problem ? `Send to ${learners(reached.learners)}` : "Send"}
            </Button>
            <Button
              variant="outline"
              disabled={!messageReady || !user || send.isPending}
              onClick={() => user && send.mutate({ id: crypto.randomUUID(), audience: { userIds: [user.id], platform: "all", respectReminders: false }, toMe: true })}
            >
              {send.isPending && send.variables.toMe ? <Loader2 className="animate-spin" /> : <Smartphone />} Send to me first
            </Button>
          </div>
        </aside>
      </CardContent>

      <Dialog open={sendId !== null} onOpenChange={(open) => !open && !send.isPending && setSendId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send to {learners(reached?.learners ?? 0)}?</DialogTitle>
            <DialogDescription>
              It goes out straight away to {reached ? devicesByPlatform(reached) : "their devices"}, and can&apos;t be taken back once it&apos;s sent.
            </DialogDescription>
          </DialogHeader>
          <PushPreview title={title} body={body} />
          <p className="text-xs text-muted-foreground">
            A tap opens <Destination href={href} />.
          </p>
          {audience && <AudienceChips audience={{ ...audience, chosen: audience.userIds?.length ?? null }} />}
          <DialogFooter>
            <Button variant="outline" disabled={send.isPending} onClick={() => setSendId(null)}>
              Cancel
            </Button>
            <Button disabled={send.isPending || !audience || !sendId} onClick={() => audience && sendId && send.mutate({ id: sendId, audience, toMe: false })}>
              {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** A labelled control; `aside` sits opposite the label (a character count, say). */
function Labelled({ label, aside, error, help, children }: { label: string; aside?: string; error?: string | null; help?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {aside && <span className="text-xs text-muted-foreground tabular-nums">{aside}</span>}
      </div>
      {children(id)}
      {error ? <p className="text-xs text-danger">{error}</p> : help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
    </div>
  );
}

/** One line of the segment: what it's about on the left, the choice on the right. */
function Rule({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3">
      <div className="text-sm font-medium sm:pt-1">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SegmentFields({ segment, onChange, overview }: { segment: Segment; onChange: (s: Segment) => void; overview: BroadcastOverview | undefined }) {
  const set = (patch: Partial<Segment>) => onChange({ ...segment, ...patch });
  return (
    <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
      <Rule label="Devices">
        <ToggleGroup value={[segment.platform]} onValueChange={(v) => v[0] && set({ platform: v[0] as Segment["platform"] })} variant="outline" size="sm" aria-label="Devices">
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="ios">
            <Smartphone /> iOS app
          </ToggleGroupItem>
          <ToggleGroupItem value="web">
            <Monitor /> Web browsers
          </ToggleGroupItem>
        </ToggleGroup>
      </Rule>
      {segment.platform === "ios" && (
        <>
          <Rule label="App version">
            <VersionField what="App version" op={segment.appOp} version={segment.appVersion} inUse={overview?.appVersions ?? []} placeholder="1.5.2" onChange={(appOp, appVersion) => set({ appOp, appVersion })} />
          </Rule>
          <Rule label="iOS version">
            <VersionField what="iOS version" op={segment.osOp} version={segment.osVersion} inUse={overview?.osVersions ?? []} placeholder="18.1" onChange={(osOp, osVersion) => set({ osOp, osVersion })} />
          </Rule>
          <Rule label="Device">
            <ToggleGroup value={[segment.deviceKind]} onValueChange={(v) => v[0] && set({ deviceKind: v[0] as Segment["deviceKind"] })} variant="outline" size="sm" aria-label="Kind of device">
              <ToggleGroupItem value="any">Either</ToggleGroupItem>
              <ToggleGroupItem value="phone">iPhone</ToggleGroupItem>
              <ToggleGroupItem value="tablet">iPad</ToggleGroupItem>
            </ToggleGroup>
          </Rule>
        </>
      )}
      <Rule label="Practice">
        <select className={SELECT} value={segment.practised} onChange={(e) => set({ practised: e.target.value as Segment["practised"] })} aria-label="When they last practised">
          <option value="any">Whenever they last practised</option>
          {PRACTISED.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Rule>
      {segment.platform !== "ios" && <p className="text-xs text-muted-foreground">Choose the iOS app to target by app version, iOS version, or iPhone and iPad.</p>}
    </div>
  );
}

/** A rule on a version: how to compare, the version, and the versions in use to pick from (with how many devices are on each). */
function VersionField({
  what,
  op,
  version,
  inUse,
  placeholder,
  onChange,
}: {
  what: string;
  op: Op;
  version: string;
  inUse: { version: string; devices: number }[];
  placeholder: string;
  onChange: (op: Op, version: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <select className={SELECT} value={op} onChange={(e) => onChange(e.target.value as Op, version)} aria-label={`${what}: how to compare`}>
          {OPS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {op !== "any" && (
          <Input
            value={version}
            onChange={(e) => onChange(op, e.target.value)}
            placeholder={placeholder}
            inputMode="decimal"
            maxLength={20}
            aria-label={what}
            aria-invalid={version.trim() !== "" && !VERSION.test(version.trim())}
            className="w-28 tabular-nums"
          />
        )}
      </div>
      {op !== "any" && inUse.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          In use:
          {inUse.slice(0, 8).map((v) => (
            <button
              key={v.version}
              type="button"
              onClick={() => onChange(op, v.version)}
              aria-pressed={v.version === version.trim()}
              title={count(v.devices, "device", "devices")}
              className={cn("rounded-full border bg-background px-2 py-0.5 tabular-nums transition-colors hover:bg-muted", v.version === version.trim() && "border-primary bg-primary/10 text-primary hover:bg-primary/15")}
            >
              {v.version} <span className="opacity-60">· {v.devices.toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Finds learners by name, email or username and collects the ones to send to. Only those with push on can be added. */
function LearnerPicker({ chosen, onChange }: { chosen: Chosen[]; onChange: (c: Chosen[]) => void }) {
  const [query, setQuery] = useState("");
  const q = useDebouncedValue(query.trim());
  const found = useQuery({
    queryKey: adminKeys.pushLearners(q),
    queryFn: ({ signal }) => api.get<AdminUserPage>(`/admin/users?${new URLSearchParams({ q, pageSize: "8" })}`, { signal }),
    enabled: q !== "",
    placeholderData: keepPreviousData,
  });
  const picked = new Set(chosen.map((u) => u.id));
  return (
    <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
      {/* The empty line is as tall as a row of names, so the list below doesn't jump when the first is added. */}
      {chosen.length === 0 ? (
        <p className="flex h-6 items-center text-sm text-muted-foreground">Nobody chosen yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label="Chosen learners">
          {chosen.map((u) => (
            <li key={u.id}>
              <Badge variant="secondary" className="h-6 gap-1 pr-1" title={u.email}>
                {u.displayName}
                <button type="button" onClick={() => onChange(chosen.filter((c) => c.id !== u.id))} aria-label={`Remove ${u.displayName}`} className="grid size-4 place-items-center rounded-full hover:bg-foreground/10">
                  <X className="size-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or username" aria-label="Find learners to send to" className="pl-8" maxLength={100} />
      </div>
      {q !== "" &&
        (found.isError ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t search accounts.</p>
        ) : !found.data ? (
          <Skeleton className="h-10" />
        ) : found.data.users.length === 0 ? (
          <p className="text-sm text-muted-foreground">No accounts match &ldquo;{q}&rdquo;.</p>
        ) : (
          <ul className={cn("divide-y rounded-lg border bg-card text-sm transition-opacity", found.isPlaceholderData && "opacity-60")}>
            {found.data.users.map((u) => {
              const added = picked.has(u.id);
              const pushOff = u.pushDevices === 0;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={added || pushOff}
                    onClick={() => onChange([...chosen, { id: u.id, displayName: u.displayName, email: u.email }])}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left enabled:hover:bg-muted/60 disabled:cursor-not-allowed"
                  >
                    <span className={cn("min-w-0 flex-1", pushOff && "opacity-60")}>
                      <span className="block truncate font-medium">{u.displayName}</span>
                      <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {added ? (
                        <>
                          <Check className="size-3.5 text-primary" /> Added
                        </>
                      ) : pushOff ? (
                        <>
                          <BellOff className="size-3.5" /> Push off
                        </>
                      ) : (
                        <>
                          <BellRing className="size-3.5 text-primary" /> {count(u.pushDevices, "device", "devices")} <Plus className="size-3.5" />
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ))}
      {q !== "" && found.data && found.data.total > found.data.users.length && <p className="text-xs text-muted-foreground">Showing the first {found.data.users.length} of {found.data.total.toLocaleString()}. Keep typing to narrow it down.</p>}
    </div>
  );
}
