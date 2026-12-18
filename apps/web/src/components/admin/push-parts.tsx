import { LogoMark } from "@/components/app/logo";
import { Badge } from "@/components/ui/badge";
import { ApiError, type Broadcast, type BroadcastReach, type Practised, type VersionRule } from "@/lib/api";
import { COURSE_ID } from "@/lib/course";
import { IOS_APP } from "@/lib/site";
import { cn } from "@/lib/utils";

/* Words and small pieces shared by the form that writes a push and the record of what was sent. */

/** Where a tap can lead: pages of the site that the iOS app has a screen for, and the app's place in the App Store. */
export const DESTINATIONS: [href: string, label: string][] = [
  ["/learn", "Dashboard"],
  [`/courses/${COURSE_ID}`, "Course"],
  ["/progress", "Progress"],
  ["/leagues", "Leagues"],
  ["/notifications", "Notifications"],
  ["/settings", "Settings"],
  [IOS_APP.appStoreUrl, "App Store listing"],
  [IOS_APP.reviewUrl, "App Store, to write a review"],
];
/** A link in the words the form uses for it, when it's one of the places on offer. */
export const destinationName = (href: string) => DESTINATIONS.find(([value]) => value === href)?.[1] ?? null;

export const PRACTISED: [Practised, string][] = [
  ["active7", "Practised in the last 7 days"],
  ["active30", "Practised in the last 30 days"],
  ["inactive7", "Not practised in the last 7 days"],
  ["inactive30", "Not practised in the last 30 days"],
  ["never", "Never practised"],
];

const versionWords = ({ op, version }: VersionRule) =>
  op === "eq" ? version : op === "lte" ? `${version} or earlier` : op === "gte" ? `${version} or later` : op === "lt" ? `earlier than ${version}` : `later than ${version}`;

/** An audience in a few short phrases, for the confirmation and the record of what was sent. */
export const describeAudience = (a: Broadcast["audience"]): string[] => {
  const parts: string[] = [];
  if (a.chosen !== null) parts.push(`${a.chosen} chosen ${a.chosen === 1 ? "learner" : "learners"}`);
  if (a.platform !== "all") parts.push(a.platform === "ios" ? "iOS app" : "Web browsers");
  if (a.appVersion) parts.push(`App ${versionWords(a.appVersion)}`);
  if (a.osVersion) parts.push(`iOS ${versionWords(a.osVersion)}`);
  if (a.deviceKind) parts.push(a.deviceKind === "phone" ? "iPhone" : "iPad");
  if (a.practised) parts.push(PRACTISED.find(([p]) => p === a.practised)![1]);
  if (parts.length === 0) parts.push("Everyone with push on");
  if (a.chosen === null) parts.push(a.respectReminders ? "Reminders on only" : "Including reminders off");
  return parts;
};

export const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const learners = (n: number) => count(n, "learner", "learners");
export const devicesByPlatform = (r: Pick<BroadcastReach, "ios" | "web">) =>
  [r.ios > 0 && count(r.ios, "iPhone or iPad", "iPhones and iPads"), r.web > 0 && count(r.web, "browser", "browsers")].filter(Boolean).join(" and ") || "no devices";
export const errorMessage = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
export const sentAt = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Roughly how the push looks when it arrives on a phone. */
export function PushPreview({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl bg-muted/60 p-3" aria-label="Preview">
      <div className="flex items-start gap-3 rounded-xl bg-card p-3 shadow-sm ring-1 ring-foreground/5">
        <LogoMark className="size-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
            <span>FreeMathCamp</span>
            <span>now</span>
          </div>
          <div className={cn("truncate text-sm font-semibold", !title.trim() && "text-muted-foreground/60")}>{title.trim() || "Title"}</div>
          <div className={cn("line-clamp-4 text-[13px] leading-snug break-words whitespace-pre-line", body.trim() ? "text-muted-foreground" : "text-muted-foreground/60")}>{body.trim() || "Your message"}</div>
        </div>
      </div>
    </div>
  );
}

export function AudienceChips({ audience }: { audience: Broadcast["audience"] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Audience">
      {describeAudience(audience).map((part) => (
        <li key={part}>
          <Badge variant="outline" className="font-normal">
            {part}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** Where a tap leads, by name when it's one of the usual places. */
export function Destination({ href }: { href: string | null }) {
  if (!href) return <>the dashboard</>;
  return <span className="font-medium text-foreground">{destinationName(href) ?? <span className="font-mono break-all">{href}</span>}</span>;
}
