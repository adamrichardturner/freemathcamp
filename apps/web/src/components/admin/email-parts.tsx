"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { EmailArt, EmailBroadcast, EmailPlatform, EmailStatus, Joined, VersionRule } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PRACTISED } from "./push-parts";

/* Words and small pieces shared by the form that writes an email and the record of what was sent. */

/** The illustrations by name, in the order the picker shows them: the ones drawn for these emails first. */
export const ART_LABEL: Record<EmailArt, string> = {
  news: "Megaphone",
  app: "The app",
  rating: "Five stars",
  start: "Trailhead",
  comeback: "Campfire",
  fresh: "Sunrise",
  week: "Rising bars",
  unit: "Rosette",
  summit: "Summit",
  problems: "Solved problems",
  promoted: "Podium",
  league: "League shields",
  support: "Lifebuoy",
  devices: "Devices",
  security: "Shield",
  signin: "New sign-in",
  linked: "Chain link",
  password: "Padlock",
  key: "Key",
  verify: "Opened letter",
  reset: "Lock and key",
};

export const EMAIL_PLATFORMS: [EmailPlatform, string][] = [
  ["all", "Anywhere"],
  ["ios", "iOS app"],
  ["web", "Web"],
  ["web_only", "Web, without the app"],
];
export const JOINED: [Joined, string][] = [
  ["last7", "Joined in the last 7 days"],
  ["last30", "Joined in the last 30 days"],
  ["before30", "Joined more than 30 days ago"],
];

const versionWords = ({ op, version }: VersionRule) =>
  op === "eq" ? version : op === "lte" ? `${version} or earlier` : op === "gte" ? `${version} or later` : op === "lt" ? `earlier than ${version}` : `later than ${version}`;

/** An audience in a few short phrases, for the confirmation and the record of what was sent. */
export const describeEmailAudience = (a: EmailBroadcast["audience"]): string[] => {
  const parts: string[] = [];
  if (a.chosen !== null) parts.push(`${a.chosen} chosen ${a.chosen === 1 ? "learner" : "learners"}`);
  if (a.platform !== "all") parts.push(a.platform === "ios" ? "Uses the iOS app" : a.platform === "web" ? "Uses the web" : "Web, without the app");
  if (a.appVersion) parts.push(`App ${versionWords(a.appVersion)}`);
  if (a.practised) parts.push(PRACTISED.find(([p]) => p === a.practised)![1]);
  if (a.joined) parts.push(JOINED.find(([j]) => j === a.joined)![1]);
  if (parts.length === 0) parts.push("Everyone with a confirmed email");
  parts.push(a.respectOptOut ? "Optional emails on only" : "Notice: whatever their email setting");
  return parts;
};

export function EmailAudienceChips({ audience }: { audience: EmailBroadcast["audience"] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Audience">
      {describeEmailAudience(audience).map((part) => (
        <li key={part}>
          <Badge variant="outline" className="font-normal">
            {part}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** What became of an email for a learner, in the admin's words. */
export const EMAIL_STATUS: Record<EmailStatus, { label: string; hint: string; tone: string }> = {
  sent: { label: "Sent", hint: "Handed to the mail provider.", tone: "text-success" },
  pending: { label: "Going out", hint: "Waiting its turn, or being tried again.", tone: "text-muted-foreground" },
  failed: { label: "Failed", hint: "The mail provider didn't take it, even after several tries.", tone: "text-danger" },
  skipped: { label: "Not sent", hint: "They turned optional emails off, or their account changed, before it went.", tone: "text-warning" },
};

/** How wide mail apps show an email: a desktop reading pane, and a phone. */
const WIDTHS = { desktop: 640, phone: 375 } as const;
type Device = keyof typeof WIDTHS;

/**
 * An email shown as mail apps show it. The frame is laid out at a real width and
 * scaled down to fit the space, so a narrow column shows the desktop layout in
 * miniature instead of the phone one. Nothing in the frame can run script; links
 * open in a new tab, to check where they lead.
 */
export function EmailFrame({ html, device = "desktop", title, className }: { html: string; device?: Device; title: string; className?: string }) {
  const width = WIDTHS[device];
  const box = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState<number>(width);
  const [height, setHeight] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => entry && setAvailable(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, available / width);
  return (
    <div ref={box} className={cn("overflow-hidden", className)} style={{ height: height * scale }}>
      <iframe
        title={title}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        // The frame is as tall as the email, so it never scrolls itself: whatever holds it does.
        srcDoc={html.replace("<head>", '<head><base target="_blank"><style>html{overflow:hidden}</style>')}
        onLoad={(e) => setHeight(e.currentTarget.contentDocument?.documentElement.scrollHeight ?? 600)}
        className="block origin-top-left border-0"
        style={{ width, height, transform: `scale(${scale})`, marginInline: scale === 1 ? "auto" : undefined }}
      />
    </div>
  );
}

/** The email at full size, as a desktop mail app and as a phone show it. */
export function EmailPreviewDialog({ open, onOpenChange, subject, html }: { open: boolean; onOpenChange: (open: boolean) => void; subject: string; html: string | undefined }) {
  const [device, setDevice] = useState<Device>("desktop");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-3 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="pr-8">{subject}</DialogTitle>
          <DialogDescription>Written to you, as each learner gets it written to them. Links open in a new tab.</DialogDescription>
        </DialogHeader>
        <ToggleGroup value={[device]} onValueChange={(v) => v[0] && setDevice(v[0] as Device)} variant="outline" size="sm" aria-label="Show it as">
          <ToggleGroupItem value="desktop">
            <Monitor /> Desktop
          </ToggleGroupItem>
          <ToggleGroupItem value="phone">
            <Smartphone /> Phone
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-[#f1f3fa]">
          {html ? <EmailFrame key={device} html={html} device={device} title={`Preview of the email on a ${device}`} className={device === "phone" ? "mx-auto max-w-[375px]" : undefined} /> : <Skeleton className="h-96 rounded-none" />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
