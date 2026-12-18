"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Plus, Search, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/debounce";
import { api, type AdminUser, type AdminUserPage, type VersionOp } from "@/lib/api";
import { cn } from "@/lib/utils";
import { adminKeys } from "./admin-shared";

/* The pieces the forms for writing a push and writing an email are both made of. */

/** As the API checks them: a version like 1.5 or 1.5.2, and a link that's a page of the site or an https address elsewhere. */
export const VERSION = /^\d{1,5}(\.\d{1,5}){0,3}$/;
const SITE_PATH = /^\/(?![/\\])[\w\-./~#?=&%]*$/;
export const isOutside = (link: string) => /^https:\/\//.test(link);
export const isLink = (link: string) => {
  if (SITE_PATH.test(link)) return true;
  if (!/^https:\/\/\S+$/.test(link)) return false;
  try {
    const url = new URL(link);
    return !url.username && !url.password && url.hostname.includes(".");
  } catch {
    return false;
  }
};

export const SELECT =
  "h-8 rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";
export const TEXTAREA =
  "block min-h-24 w-full resize-y rounded-lg border border-input bg-white px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** In a list of destinations: a page or link typed by hand. */
export const OTHER = "other";

export type Mode = "everyone" | "segment" | "chosen";
export const MODES: [Mode, string][] = [
  ["everyone", "Everyone"],
  ["segment", "A segment"],
  ["chosen", "Chosen learners"],
];

export type Op = "any" | VersionOp;
const OPS: [Op, string][] = [
  ["any", "Any version"],
  ["eq", "Exactly"],
  ["lte", "This or earlier"],
  ["gte", "This or later"],
  ["lt", "Earlier than"],
  ["gt", "Later than"],
];

export type Chosen = Pick<AdminUser, "id" | "displayName" | "email">;

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** A labelled control; `aside` sits opposite the label (a character count, say). */
export function Labelled({ label, aside, error, help, children }: { label: string; aside?: string; error?: string | null; help?: ReactNode; children: (id: string) => ReactNode }) {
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

/** One line of a segment: what it's about on the left, the choice on the right. */
export function Rule({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3">
      <div className="text-sm font-medium sm:pt-1">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A rule on a version: how to compare, the version, and the versions in use to pick from (with how many are on each). */
export function VersionField({
  what,
  op,
  version,
  inUse,
  counted,
  placeholder,
  onChange,
}: {
  what: string;
  op: Op;
  version: string;
  inUse: { version: string; count: number }[];
  /** What the counts are of: how to say one, and several. */
  counted: [one: string, many: string];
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
              title={`${v.count.toLocaleString()} ${v.count === 1 ? counted[0] : counted[1]}`}
              className={cn("rounded-full border bg-background px-2 py-0.5 tabular-nums transition-colors hover:bg-muted", v.version === version.trim() && "border-primary bg-primary/10 text-primary hover:bg-primary/15")}
            >
              {v.version} <span className="opacity-60">· {v.count.toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Finds learners by name, email or username and collects the ones to send to.
 * `reachable` says, for each account found, whether it can be sent to at all and
 * what to show beside it (how many devices, or why not).
 */
export function LearnerPicker({ chosen, onChange, reachable }: { chosen: Chosen[]; onChange: (c: Chosen[]) => void; reachable: (u: AdminUser) => { ok: boolean; note: ReactNode } }) {
  const [query, setQuery] = useState("");
  const q = useDebouncedValue(query.trim());
  const found = useQuery({
    queryKey: adminKeys.learners(q),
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
              const { ok, note } = reachable(u);
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={added || !ok}
                    onClick={() => onChange([...chosen, { id: u.id, displayName: u.displayName, email: u.email }])}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left enabled:hover:bg-muted/60 disabled:cursor-not-allowed"
                  >
                    <span className={cn("min-w-0 flex-1", !ok && "opacity-60")}>
                      <span className="block truncate font-medium">{u.displayName}</span>
                      <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {added ? (
                        <>
                          <Check className="size-3.5 text-primary" /> Added
                        </>
                      ) : (
                        <>
                          {note}
                          {ok && <Plus className="size-3.5" />}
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
