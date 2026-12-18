"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Flame, Loader2, Mail, MailMinus, MailX, Maximize2, Megaphone, Monitor, PenLine, Send, ShieldAlert, Smartphone, TriangleAlert, Users } from "lucide-react";
import Image from "next/image";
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
import { api, EMAIL_ART, type AdminUser, type EmailArt, type EmailAudience, type EmailBroadcast, type EmailMessage, type EmailOverview, type EmailPreview, type EmailReach, type Joined, type Practised } from "@/lib/api";
import { IOS_APP } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Group, isLink, Labelled, LearnerPicker, MODES, OTHER, Rule, SELECT, TEXTAREA, VERSION, VersionField, type Chosen, type Mode, type Op } from "./admin-form";
import { adminKeys } from "./admin-shared";
import { ART_LABEL, EMAIL_PLATFORMS, EmailAudienceChips, EmailFrame, EmailPreviewDialog, JOINED } from "./email-parts";
import { DESTINATIONS, errorMessage, learners, PRACTISED } from "./push-parts";

/** As the API limits them. */
const MAX = { subject: 120, preheader: 150, eyebrow: 40, heading: 90, body: 5000, button: 40 } as const;
/** Emails the worker sends a minute, to say roughly how long a large send takes. */
const PER_MINUTE = 90;

/** What the form holds. The button's link is one of the usual places, or typed by hand. */
interface Draft {
  subject: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  body: string;
  art: EmailArt;
  buttonLabel: string;
  destination: string;
  path: string;
  greeting: boolean;
  progress: boolean;
}
const BLANK: Draft = { subject: "", preheader: "", eyebrow: "", heading: "", body: "", art: "news", buttonLabel: "Open FreeMathCamp", destination: "/learn", path: "", greeting: true, progress: false };

/** What the segment controls hold. The version stays as typed until it's checked. */
interface Segment {
  platform: EmailAudience["platform"];
  appOp: Op;
  appVersion: string;
  practised: "any" | Practised;
  joined: "any" | Joined;
}
const NO_SEGMENT: Segment = { platform: "all", appOp: "any", appVersion: "", practised: "any", joined: "any" };

/**
 * Emails that get sent again and again, written and aimed, ready to adjust. Each
 * sets who it's for as well as what it says: an invitation to get the app goes to
 * learners on the web alone, a nudge to come back to those who've been away.
 *
 * There is none that asks for a rating, as in Push Management: the iOS app asks
 * for one itself, with Apple's own prompt.
 */
const TEMPLATES: { id: string; label: string; icon: typeof Megaphone; draft: Partial<Draft>; mode: Mode; segment?: Segment; notice?: boolean }[] = [
  {
    id: "news",
    label: "What's new",
    icon: Megaphone,
    mode: "everyone",
    draft: {
      subject: "New in FreeMathCamp",
      eyebrow: "What's new",
      heading: "Here's what's new",
      body: "We've been busy. Here's what's new since you last looked:\n\n- **The first thing**, and why it helps\n- **The second thing**, and why it helps\n- **The third thing**, and why it helps\n\nIt's all there the next time you open a lesson.",
      art: "news",
      buttonLabel: "See what's new",
      destination: "/learn",
    },
  },
  {
    id: "app",
    label: "Get the app",
    icon: Smartphone,
    mode: "segment",
    segment: { ...NO_SEGMENT, platform: "web_only" },
    draft: {
      subject: "FreeMathCamp is on iPhone and iPad",
      eyebrow: "The app",
      heading: "Take the course with you",
      body: "FreeMathCamp has an app for iPhone and iPad, and it's free like everything else.\n\n- Your progress and streak follow you between the app and the web\n- A reminder on your phone when reviews are due\n- A few minutes of practice wherever you are\n\nSign in with the same account and carry on where you left off.",
      art: "app",
      buttonLabel: "Get the app",
      destination: IOS_APP.appStoreUrl,
    },
  },
  {
    id: "update",
    label: "Update the app",
    icon: Download,
    mode: "segment",
    // The version is left to fill in: "earlier than" the release that has just gone out.
    segment: { ...NO_SEGMENT, platform: "ios", appOp: "lt" },
    draft: {
      subject: "A new version of FreeMathCamp is ready",
      eyebrow: "Update",
      heading: "Update for the latest lessons",
      body: "There's a new version of the FreeMathCamp app, with improvements we'd like you to have.\n\n- **What's new**, in a line\n- **What's fixed**, in a line\n\n1. Open the App Store\n2. Tap your picture at the top\n3. Tap Update beside FreeMathCamp",
      art: "app",
      buttonLabel: "Update the app",
      destination: IOS_APP.appStoreUrl,
    },
  },
  {
    id: "comeback",
    label: "We miss you",
    icon: Flame,
    mode: "segment",
    segment: { ...NO_SEGMENT, practised: "inactive30" },
    draft: {
      subject: "Your course is waiting",
      eyebrow: "Welcome back",
      heading: "Pick up where you left off",
      body: "It's been a little while. Nothing has moved: your progress is saved and your next lesson is ready.\n\nA few minutes today is enough to get going again.",
      art: "comeback",
      buttonLabel: "Continue the course",
      destination: "/learn",
      progress: true,
    },
  },
  {
    id: "notice",
    label: "Service notice",
    icon: ShieldAlert,
    mode: "everyone",
    notice: true,
    draft: {
      subject: "A change to FreeMathCamp",
      eyebrow: "Service notice",
      heading: "What's changing, and when",
      body: "Say what's happening, when, and what it means for the learner.\n\nThen say whether they need to do anything.",
      art: "security",
      buttonLabel: "Open FreeMathCamp",
      destination: "/learn",
    },
  },
];

const hrefOf = (d: Draft) => (d.destination === OTHER ? d.path.trim() : d.destination);
const messageOf = (d: Draft): EmailMessage => ({
  subject: d.subject.trim(),
  preheader: d.preheader.trim() || null,
  eyebrow: d.eyebrow.trim(),
  heading: d.heading.trim(),
  body: d.body.trim(),
  art: d.art,
  button: { label: d.buttonLabel.trim(), href: hrefOf(d) },
  greeting: d.greeting,
  progress: d.progress,
});
/** What still has to be written before the email can go, first things first; null when it's ready. */
const messageProblem = (m: EmailMessage): string | null =>
  !m.subject ? "Give the email a subject." : !m.eyebrow ? "Give the email a label." : !m.heading ? "Give the email a heading." : !m.body ? "Write the message." : !m.button.label ? "Give the button a label." : !isLink(m.button.href) ? "Say where the button leads." : null;
/** The message with stand-ins where nothing is written yet, so the preview shows the layout from the first keystroke. */
const withStandIns = (m: EmailMessage): EmailMessage => ({
  ...m,
  subject: m.subject || "Subject",
  eyebrow: m.eyebrow || "Label",
  heading: m.heading || "Your heading",
  body: m.body || "Your message.",
  button: { label: m.button.label || "Button", href: isLink(m.button.href) ? m.button.href : "/learn" },
});

/** A message that was sent before, back in the form. */
const draftFrom = (m: EmailMessage): Draft => {
  const listed = DESTINATIONS.some(([href]) => href === m.button.href);
  return { ...m, preheader: m.preheader ?? "", buttonLabel: m.button.label, destination: listed ? m.button.href : OTHER, path: listed ? "" : m.button.href };
};
const segmentFrom = (a: EmailBroadcast["audience"]): Segment => ({
  platform: a.platform,
  appOp: a.appVersion?.op ?? "any",
  appVersion: a.appVersion?.version ?? "",
  practised: a.practised ?? "any",
  joined: a.joined ?? "any",
});
/** Who an earlier email was for. The learners of a hand-picked one aren't kept with it, so they're chosen again. */
const modeFrom = (a: EmailBroadcast["audience"]): Mode => (a.chosen !== null ? "chosen" : a.platform !== "all" || a.appVersion || a.practised || a.joined ? "segment" : "everyone");

/** The audience the form describes, or what still has to be filled in before it means anything. */
const buildAudience = (mode: Mode, segment: Segment, chosen: Chosen[], respectOptOut: boolean): { audience: EmailAudience; problem?: undefined } | { audience?: undefined; problem: string } => {
  if (mode === "everyone") return { audience: { platform: "all", respectOptOut } };
  if (mode === "chosen") return chosen.length ? { audience: { userIds: chosen.map((u) => u.id), platform: "all", respectOptOut } } : { problem: "Choose at least one learner." };

  const audience: EmailAudience = { platform: segment.platform, respectOptOut };
  if (segment.practised !== "any") audience.practised = segment.practised;
  if (segment.joined !== "any") audience.joined = segment.joined;
  if (segment.platform === "ios" && segment.appOp !== "any") {
    const version = segment.appVersion.trim();
    if (!VERSION.test(version)) return { problem: "Enter an app version, such as 1.5.2." };
    audience.appVersion = { op: segment.appOp, version };
  }
  return { audience };
};

/** Anyone with a confirmed address can be chosen; whether optional emails are on is shown, since it decides if they get it. */
const emailReachable = (u: AdminUser) =>
  !u.emailVerified
    ? {
        ok: false,
        note: (
          <>
            <MailX className="size-3.5" /> Email not confirmed
          </>
        ),
      }
    : {
        ok: true,
        note: u.optionalEmails ? (
          <>
            <Mail className="size-3.5 text-primary" /> Emails on
          </>
        ) : (
          <>
            <MailMinus className="size-3.5" /> Optional emails off
          </>
        ),
      };

/**
 * Write an email and send it to everyone, a segment or chosen learners. The
 * preview beside the form is the real email, laid out by the API for the admin's
 * own account as it's written; the count is worked out by the API as the
 * audience changes; and nothing goes out until it's confirmed. `seed` is an
 * earlier email to start from.
 */
export function EmailCompose({ overview, seed }: { overview: EmailOverview | undefined; seed?: EmailBroadcast | undefined }) {
  const { user } = useSession();
  const qc = useQueryClient();

  const [draft, setDraft] = useState<Draft>(() => (seed ? draftFrom(seed.message) : BLANK));
  const [mode, setMode] = useState<Mode>(() => (seed ? modeFrom(seed.audience) : "everyone"));
  const [segment, setSegment] = useState<Segment>(() => (seed ? segmentFrom(seed.audience) : NO_SEGMENT));
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [respectOptOut, setRespectOptOut] = useState(seed?.audience.respectOptOut ?? true);
  const [fullSize, setFullSize] = useState(false);
  /** Set while the confirmation is open: the id this send will have, so a retry can't send it twice. */
  const [sendId, setSendId] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const message = messageOf(draft);
  const incomplete = messageProblem(message);
  const hrefProblem = draft.destination === OTHER && !isLink(message.button.href) ? "Enter a path on the site, such as /courses/foundations/fractions, or an https:// link." : null;

  // Laying out the email is a request, so wait for typing to pause.
  const shownKey = JSON.stringify({ message: withStandIns(message), optional: respectOptOut });
  const laidOutKey = useDebouncedValue(shownKey, 500);
  const preview = useQuery({
    queryKey: adminKeys.emailPreview(laidOutKey),
    queryFn: () => api.post<EmailPreview>("/admin/email/preview", JSON.parse(laidOutKey)),
    placeholderData: keepPreviousData,
  });
  const laying = laidOutKey !== shownKey || preview.isPlaceholderData;

  const { audience, problem } = buildAudience(mode, segment, chosen, respectOptOut);
  // Counting is a request too.
  const audienceKey = audience ? JSON.stringify(audience) : "";
  const countedKey = useDebouncedValue(audienceKey);
  const reach = useQuery({
    queryKey: adminKeys.emailReach(countedKey),
    queryFn: () => api.post<EmailReach>("/admin/email/audience", { audience: JSON.parse(countedKey) }),
    enabled: countedKey !== "",
    placeholderData: keepPreviousData,
  });
  const counting = !!audience && (countedKey !== audienceKey || reach.isPlaceholderData || reach.isPending);
  const reached = audience && reach.data ? reach.data : null;
  const live = overview?.sender.live ?? true;

  const send = useMutation({
    mutationFn: (v: { id: string; audience: EmailAudience }) => api.post<{ id: string; learners: number; duplicate: boolean }>("/admin/email", { id: v.id, message, audience: v.audience }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: adminKeys.email });
      toast.success(r.duplicate ? "That email had already been sent" : `On its way to ${learners(r.learners)}`);
      setSendId(null);
      setDraft(BLANK);
    },
    onError: (e) => toast.error(errorMessage(e, "Couldn't send the email.")),
  });
  const test = useMutation({
    mutationFn: () => api.post<{ to: string }>("/admin/email/test", { message, optional: respectOptOut }),
    onSuccess: (r) => (live ? toast.success(`Sent to ${r.to}`) : toast.info("Written to the server's log: no mail provider is set up here.")),
    onError: (e) => toast.error(errorMessage(e, "Couldn't send the test.")),
  });

  const startFrom = (t: (typeof TEMPLATES)[number]) => {
    setDraft({ ...BLANK, ...t.draft });
    setMode(t.mode);
    setSegment(t.segment ?? NO_SEGMENT);
    setRespectOptOut(!t.notice);
  };

  const busy = send.isPending || test.isPending;
  const canSend = !incomplete && !!reached && reached.learners > 0 && !counting && !busy;
  const minutes = reached ? Math.ceil(reached.learners / PER_MINUTE) : 0;

  return (
    // Clipped rather than hidden, so the preview can stay in view beside a form this long.
    <Card className="overflow-clip">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4 text-primary" /> Write an email
        </CardTitle>
        <CardDescription>It&apos;s laid out like every other FreeMathCamp email. Nothing goes out until you&apos;ve seen it, seen who it reaches and confirmed.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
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
            <Labelled label="Subject" aside={`${message.subject.length}/${MAX.subject}`}>
              {(id) => <Input id={id} value={draft.subject} onChange={(e) => set({ subject: e.target.value })} maxLength={MAX.subject} placeholder="New in FreeMathCamp: challenge mode" />}
            </Labelled>
            <Labelled label="Inbox preview" aside="Optional" help="The line mail apps show beside the subject. Left empty, it's the start of your message.">
              {(id) => <Input id={id} value={draft.preheader} onChange={(e) => set({ preheader: e.target.value })} maxLength={MAX.preheader} placeholder="A harder set of problems, when you want one." />}
            </Labelled>
            <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <Labelled label="Label">{(id) => <Input id={id} value={draft.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} maxLength={MAX.eyebrow} placeholder="What's new" />}</Labelled>
              <Labelled label="Heading">{(id) => <Input id={id} value={draft.heading} onChange={(e) => set({ heading: e.target.value })} maxLength={MAX.heading} placeholder="A harder set, when you want one" />}</Labelled>
            </div>
            <Labelled
              label="Message"
              aside={`${message.body.length.toLocaleString()}/${MAX.body.toLocaleString()}`}
              help={
                <>
                  A blank line starts a new paragraph. Lines that start with <Code>- </Code> become a ticked list and <Code>1. </Code> numbered steps. <Code>**bold**</Code> is set bold, and an https:// address becomes a link.
                </>
              }
            >
              {(id) => (
                <textarea
                  id={id}
                  className={cn(TEXTAREA, "min-h-56")}
                  value={draft.body}
                  onChange={(e) => set({ body: e.target.value })}
                  maxLength={MAX.body}
                  placeholder={"We've added a new way to practise.\n\n- Challenge mode, for a harder set\n- Reviews that fit the time you have"}
                />
              )}
            </Labelled>
            <ArtPicker art={draft.art} onChange={(art) => set({ art })} />
            <Labelled label="Button" error={draft.destination === OTHER && draft.path !== "" ? hrefProblem : null} help="The illustration leads to the same place.">
              {(id) => (
                <div className="flex flex-wrap gap-2">
                  <Input id={id} value={draft.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} maxLength={MAX.button} placeholder="See what's new" className="w-48" />
                  <select className={SELECT} value={draft.destination} onChange={(e) => set({ destination: e.target.value })} aria-label="Where the button leads">
                    {DESTINATIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                    <option value={OTHER}>Another page or link</option>
                  </select>
                  {draft.destination === OTHER && (
                    <Input value={draft.path} onChange={(e) => set({ path: e.target.value })} maxLength={300} placeholder="/courses/foundations/fractions" aria-label="Path on the site, or an https link" className="min-w-48 flex-1 font-mono" spellCheck={false} />
                  )}
                </div>
              )}
            </Labelled>
            <Toggle checked={draft.greeting} onChange={(greeting) => set({ greeting })} title="Open with the learner's first name" detail={`“Hi ${user?.displayName.trim().split(/\s+/)[0] || "Ada"},” before your message.`} />
            <Toggle
              checked={draft.progress}
              onChange={(progress) => set({ progress })}
              title="Show each learner where they are"
              detail="Their next lesson and progress through the course, under the button. Someone who hasn't started sees where the course begins."
            />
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
            {mode === "chosen" && <LearnerPicker chosen={chosen} onChange={setChosen} reachable={emailReachable} />}

            <Toggle
              checked={respectOptOut}
              onChange={setRespectOptOut}
              title="Leave out learners who turned optional emails off"
              detail={
                respectOptOut
                  ? "Everyone else gets a link to unsubscribe. Turn this off only for something every learner needs to know, such as a service notice."
                  : "Sent as a notice: it reaches learners who unsubscribed, carries no unsubscribe link and says it's about their account. Keep it to what they need to know."
              }
              warn={!respectOptOut}
            />
          </Group>
        </fieldset>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="overflow-hidden rounded-xl border">
            <div className="flex items-center justify-between gap-2 border-b bg-muted/40 py-1.5 pr-1.5 pl-3">
              <div className="min-w-0">
                <div className={cn("truncate text-sm font-medium", !message.subject && "text-muted-foreground/70")}>{message.subject || "Subject"}</div>
                <div className="truncate text-xs text-muted-foreground">{overview ? overview.sender.from : "FreeMathCamp"}</div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setFullSize(true)} disabled={!preview.data}>
                <Maximize2 /> Full size
              </Button>
            </div>
            <div className="max-h-[46dvh] overflow-y-auto bg-[#f1f3fa]">
              {preview.data ? (
                <EmailFrame html={preview.data.html} title="Preview of the email" className={cn("transition-opacity", laying && "opacity-60")} />
              ) : preview.isError ? (
                <p className="p-4 text-sm text-danger">{errorMessage(preview.error, "Couldn't lay out the email.")}</p>
              ) : (
                <Skeleton className="h-80 rounded-none" />
              )}
            </div>
          </div>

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
                <div className="text-xs text-muted-foreground">
                  {reached.learners === 0 ? "Nobody with a confirmed email matches." : "Each at their confirmed email address."}
                  {reached.leftOut > 0 && ` ${reached.leftOut.toLocaleString()} more ${reached.leftOut === 1 ? "matches but has" : "match but have"} optional emails off.`}
                </div>
              </div>
            )}
            {!live && (
              <p className="mt-3 flex gap-2 rounded-lg bg-warning/15 p-2 text-xs">
                <TriangleAlert className="mt-px size-3.5 shrink-0 text-warning" />
                <span>No mail provider is set up on this server, so emails are written to its log instead of sent.</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button size="lg" disabled={!canSend} onClick={() => setSendId(crypto.randomUUID())}>
              <Send /> {reached && reached.learners > 0 && !problem ? `Send to ${learners(reached.learners)}` : "Send"}
            </Button>
            <Button variant="outline" disabled={!!incomplete || !user || busy} onClick={() => test.mutate()}>
              {test.isPending ? <Loader2 className="animate-spin" /> : <Mail />} Send to me first
            </Button>
            <p className="text-center text-xs text-muted-foreground">{incomplete ?? (user ? `The test goes to ${user.email}, marked [Test].` : "")}</p>
          </div>
        </aside>
      </CardContent>

      <EmailPreviewDialog open={fullSize} onOpenChange={setFullSize} subject={message.subject || "Subject"} html={preview.data?.html} />

      <Dialog open={sendId !== null} onOpenChange={(open) => !open && !send.isPending && setSendId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send to {learners(reached?.learners ?? 0)}?</DialogTitle>
            <DialogDescription>
              It starts going out straight away{minutes > 1 ? `, taking about ${minutes} minutes to reach everyone,` : ""} and can&apos;t be taken back once it&apos;s sent.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border px-3 py-2">
            <div className="text-sm font-medium">{message.subject}</div>
            <div className="text-xs text-muted-foreground">{message.heading}</div>
          </div>
          {audience && <EmailAudienceChips audience={{ ...audience, chosen: audience.userIds?.length ?? null }} />}
          {!live && (
            <p className="flex gap-2 rounded-lg bg-warning/15 p-2 text-xs">
              <TriangleAlert className="mt-px size-3.5 shrink-0 text-warning" />
              <span>No mail provider is set up on this server, so nothing will really be delivered.</span>
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={send.isPending} onClick={() => setSendId(null)}>
              Cancel
            </Button>
            <Button disabled={send.isPending || !audience || !sendId} onClick={() => audience && sendId && send.mutate({ id: sendId, audience })}>
              {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Code({ children }: { children: string }) {
  return <code className="rounded bg-muted px-1 py-px font-mono text-[11px] whitespace-pre text-foreground">{children}</code>;
}

/** A switch with what it does beside it. */
function Toggle({ checked, onChange, title, detail, warn = false }: { checked: boolean; onChange: (checked: boolean) => void; title: string; detail: string; warn?: boolean }) {
  return (
    <label className="flex items-start gap-3">
      <Switch className="mt-0.5" checked={checked} onCheckedChange={onChange} />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className={cn("block text-xs", warn ? "text-warning" : "text-muted-foreground")}>{detail}</span>
      </span>
    </label>
  );
}

/** The illustration the email opens with, picked by sight. */
function ArtPicker({ art, onChange }: { art: EmailArt; onChange: (art: EmailArt) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span id="email-art" className="text-sm font-medium">
          Illustration
        </span>
        <span className="text-xs text-muted-foreground">{ART_LABEL[art]}</span>
      </div>
      <div role="radiogroup" aria-labelledby="email-art" className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-7">
        {EMAIL_ART.map((name) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={name === art}
            aria-label={ART_LABEL[name]}
            title={ART_LABEL[name]}
            onClick={() => onChange(name)}
            className={cn(
              "overflow-hidden rounded-md ring-offset-2 ring-offset-background outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring",
              name === art ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100",
            )}
          >
            <Image src={`/email/${name}.png`} alt="" width={1200} height={440} sizes="140px" className="block h-auto w-full" />
          </button>
        ))}
      </div>
    </div>
  );
}

function SegmentFields({ segment, onChange, overview }: { segment: Segment; onChange: (s: Segment) => void; overview: EmailOverview | undefined }) {
  const set = (patch: Partial<Segment>) => onChange({ ...segment, ...patch });
  return (
    <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
      <Rule label="Uses">
        <ToggleGroup value={[segment.platform]} onValueChange={(v) => v[0] && set({ platform: v[0] as Segment["platform"] })} variant="outline" size="sm" aria-label="Where they use FreeMathCamp" className="flex-wrap">
          {EMAIL_PLATFORMS.map(([value, label]) => (
            <ToggleGroupItem key={value} value={value}>
              {value === "ios" ? <Smartphone /> : value === "web" ? <Monitor /> : null} {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Rule>
      {segment.platform === "ios" && (
        <Rule label="App version">
          <VersionField
            what="App version"
            op={segment.appOp}
            version={segment.appVersion}
            inUse={(overview?.appVersions ?? []).map((v) => ({ version: v.version, count: v.learners }))}
            counted={["learner", "learners"]}
            placeholder="1.5.2"
            onChange={(appOp, appVersion) => set({ appOp, appVersion })}
          />
        </Rule>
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
      <Rule label="Joined">
        <select className={SELECT} value={segment.joined} onChange={(e) => set({ joined: e.target.value as Segment["joined"] })} aria-label="When they joined">
          <option value="any">Whenever they joined</option>
          {JOINED.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Rule>
      <p className="text-xs text-muted-foreground">
        {segment.platform === "ios"
          ? "A learner's app version is the newest one they've signed in or turned push on with, so it can lag behind an update until they next open the app."
          : "Where a learner uses FreeMathCamp is read from where they signed up, where they're signed in and where push is on. Choose the iOS app to target by app version."}
      </p>
    </div>
  );
}
