import { Mail, Megaphone, ShieldAlert, Users } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/app/button-link";
import { COURSE_ID } from "@/lib/course";
import { cn } from "@/lib/utils";

/** The pages of Administration, as the avatar menu, the side menu and the pages themselves name them. */
export const ADMIN_PAGES = [
  { href: "/admin", label: "User Management", detail: "Analytics and accounts", icon: Users },
  { href: "/admin/push", label: "Push Management", detail: "Send and review pushes", icon: Megaphone },
  { href: "/admin/email", label: "Email Management", detail: "Send and review emails", icon: Mail },
] as const;

/** Heads each page of Administration: where you are, and the way to the others. */
export function AdminNav({ current }: { current: (typeof ADMIN_PAGES)[number]["href"] }) {
  return (
    <nav aria-label="Administration" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="font-mono text-xs tracking-wide text-muted-foreground">Administration</span>
      <ul className="flex flex-wrap gap-1">
        {ADMIN_PAGES.map((page) => (
          <li key={page.href}>
            <Link
              href={page.href}
              aria-current={page.href === current ? "page" : undefined}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                page.href === current ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <page.icon className="size-3.5" /> {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Query keys for everything under /api/admin. */
export const adminKeys = {
  overview: ["admin", "overview", COURSE_ID] as const,
  users: (q: string, page: number, platform = "all") => ["admin", "users", q, page, platform] as const,
  user: (id: string) => ["admin", "user", id] as const,
  crashes: (kind: string) => ["admin", "crashes", kind] as const,
  /** Everything about pushes starts with this, so one invalidation refreshes it all. */
  push: ["admin", "push"] as const,
  /** `audience` is the audience as JSON, so the same one is only counted once. */
  pushReach: (audience: string) => ["admin", "push", "reach", audience] as const,
  pushDetail: (id: string, q: string, page: number) => ["admin", "push", "detail", id, q, page] as const,
  /** Accounts found while choosing who to send a push or an email to. */
  learners: (q: string) => ["admin", "learners", q] as const,
  /** Everything about emails starts with this, so one invalidation refreshes it all. */
  email: ["admin", "email"] as const,
  emailReach: (audience: string) => ["admin", "email", "reach", audience] as const,
  /** `draft` is the message as JSON, so the same one is only laid out once. */
  emailPreview: (draft: string) => ["admin", "email", "preview", draft] as const,
  emailDetail: (id: string, q: string, status: string, page: number) => ["admin", "email", "detail", id, q, status, page] as const,
};

/** What anyone but the admin sees on an admin page. */
export function NoAccess() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <ShieldAlert className="size-7" />
      </span>
      <h1 className="font-display text-4xl">No access</h1>
      <p className="text-muted-foreground">This page is only available to the FreeMathCamp team.</p>
      <ButtonLink href="/learn">Back to your dashboard</ButtonLink>
    </div>
  );
}
