"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing, Download, Loader2, Monitor, PenLine, Send, Smartphone, TriangleAlert, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDebouncedValue } from "@/hooks/debounce";
import { useSession } from "@/hooks/queries";
import { api, ApiError, type BroadcastAudience, type BroadcastOverview, type BroadcastReach, type Practised } from "@/lib/api";
import { IOS_APP } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Group, isLink, isOutside, Labelled, LearnerPicker, MODES, OTHER, Rule, SELECT, TEXTAREA, VERSION, VersionField, type Chosen, type Mode, type Op } from "./admin-form";
import { adminKeys } from "./admin-shared";
import { AudienceChips, count, Destination, DESTINATIONS, devicesByPlatform, errorMessage, learners, PRACTISED, PushPreview } from "./push-parts";

const TITLE_MAX = 80;
const BODY_MAX = 300;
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

/** Only a learner with push on somewhere can be chosen. */
const pushReachable = (u: { pushDevices: number }) =>
  u.pushDevices === 0
    ? {
        ok: false,
        note: (
          <>
            <BellOff className="size-3.5" /> Push off
          </>
        ),
      }
    : {
        ok: true,
        note: (
          <>
            <BellRing className="size-3.5 text-primary" /> {count(u.pushDevices, "device", "devices")}
          </>
        ),
      };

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
            {mode === "chosen" && <LearnerPicker chosen={chosen} onChange={setChosen} reachable={pushReachable} />}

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

const DEVICES: [string, string] = ["device", "devices"];
const inUse = (versions: { version: string; devices: number }[] | undefined) => (versions ?? []).map((v) => ({ version: v.version, count: v.devices }));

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
            <VersionField what="App version" op={segment.appOp} version={segment.appVersion} inUse={inUse(overview?.appVersions)} counted={DEVICES} placeholder="1.5.2" onChange={(appOp, appVersion) => set({ appOp, appVersion })} />
          </Rule>
          <Rule label="iOS version">
            <VersionField what="iOS version" op={segment.osOp} version={segment.osVersion} inUse={inUse(overview?.osVersions)} counted={DEVICES} placeholder="18.1" onChange={(osOp, osVersion) => set({ osOp, osVersion })} />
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
