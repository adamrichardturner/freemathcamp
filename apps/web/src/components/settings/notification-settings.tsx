"use client";

import { useQueryClient } from "@tanstack/react-query";
import { BellRing, Check, CircleAlert, Clock, Loader2, Lock, Mail, Minus, ShieldCheck, Smartphone, Sparkles, Trophy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAutosave, type AutosaveStatus } from "@/hooks/debounce";
import { usePush, type PushState } from "@/hooks/notifications";
import { keys } from "@/hooks/queries";
import { api, ApiError, type AccountSettings, type NotificationPreferences, type NotificationPreferencesPatch, type User } from "@/lib/api";
import { DEFAULT_REMINDER_HOURS, emailedTopics, hourLabel, mergePatch, missedReminders, TOPIC_GROUPS, TOPICS, withPending, type TopicGroup } from "@/lib/notification-prefs";
import { cn } from "@/lib/utils";
import { Section, SettingRow, SettingsCard } from "./settings-ui";

const PUSH_COPY: Record<PushState, string> = {
  on: "This device shows notifications even when FreeMathCamp isn't open.",
  off: "Get milestones and reminders as notifications on this device.",
  denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
  unsupported: "This browser doesn't support push notifications. You'll still see everything in the notification centre.",
  "needs-install": "On iPhone and iPad, add FreeMathCamp to your Home Screen (Share → Add to Home Screen), then open it from there to turn on notifications.",
};

const GROUP_ICONS: Record<TopicGroup, ReactNode> = {
  progress: <Trophy className="size-4 text-success" />,
  reminders: <Sparkles className="size-4 text-warning" />,
};

export function NotificationSettings({ user }: { user: User }) {
  const qc = useQueryClient();
  /** The last save's answer, and the cached value it's about to replace. */
  const [saved, setSaved] = useState<{ replaces: NotificationPreferences; value: NotificationPreferences } | null>(null);
  const autosave = useAutosave<NotificationPreferencesPatch, { user: User }>({
    save: (patch) => api.patch<{ user: User }>("/me/preferences", patch, { keepalive: true }),
    merge: mergePatch,
    // Only the notification preferences are taken from the answer, so an edit elsewhere on the page isn't overwritten.
    onSaved: ({ user: u }) => {
      setSaved({ replaces: user.notifications, value: u.notifications });
      qc.setQueryData<User | null>(keys.me, (me) => me && { ...me, notifications: u.notifications });
      qc.setQueryData<AccountSettings>(keys.settings, (s) => s && { ...s, user: { ...s.user, notifications: u.notifications } });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Couldn't save your notification settings. Your last changes were undone."),
  });
  // The cache tells this page about a save a moment after the pending changes are cleared; until it
  // does, show the answer itself, so a switch never falls back to its old position for a frame.
  const prefs = withPending(saved?.replaces === user.notifications ? saved.value : user.notifications, autosave.pending);

  return (
    <Section id="notifications" title="Notifications" aside={<SaveStatus status={autosave.status} />}>
      <PushCard />
      <EmailCard user={user} prefs={prefs} change={autosave.change} />
      <TopicsCard prefs={prefs} change={autosave.change} />
      <ScheduleCard user={user} prefs={prefs} change={autosave.change} />
    </Section>
  );
}

/** Says what autosave is doing, so there's no need for a toast per switch. */
function SaveStatus({ status }: { status: AutosaveStatus }) {
  // "Saved" lingers briefly, then gets out of the way.
  const [fadedAt, setFadedAt] = useState<AutosaveStatus | null>(null);
  useEffect(() => {
    if (status !== "saved") return;
    const timer = setTimeout(() => setFadedAt("saved"), 2500);
    return () => {
      clearTimeout(timer);
      setFadedAt(null);
    };
  }, [status]);
  const shown = status === "saved" && fadedAt === "saved" ? "idle" : status;
  return (
    <span role="status" aria-live="polite" className={cn("flex items-center gap-1.5 text-xs font-medium normal-case tracking-normal text-muted-foreground transition-opacity", shown === "idle" && "opacity-0")}>
      {shown === "saving" ? (
        <>
          <Loader2 className="size-3.5 animate-spin" /> Saving…
        </>
      ) : shown === "error" ? (
        <>
          <CircleAlert className="size-3.5 text-danger" /> Not saved
        </>
      ) : shown === "saved" ? (
        <>
          <Check className="size-3.5 text-success" /> Saved
        </>
      ) : null}
    </span>
  );
}

function PushCard() {
  const push = usePush();
  const busy = push.enable.isPending || push.disable.isPending;
  const state = push.state;
  const fail = (e: unknown, fallback: string) => toast.error(e instanceof ApiError || e instanceof Error ? e.message : fallback);

  return (
    <SettingsCard title="Push on this device" description="Turn push on separately in each browser or device you use. What gets pushed is chosen below, once for all of them.">
      <SettingRow
        title={
          <span className="flex items-center gap-2">
            <Smartphone className="size-4 text-muted-foreground" /> This device
            {state === "on" && <span className="rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success">On</span>}
          </span>
        }
        description={state ? (!push.available && state === "off" ? "Push isn't available on this server yet. Everything still appears in the notification centre." : PUSH_COPY[state]) : "Checking this device…"}
        action={
          state === "on" ? (
            <Button variant="outline" size="sm" disabled={busy} aria-busy={push.disable.isPending} onClick={() => push.disable.mutate(undefined, { onSuccess: () => toast.success("Push notifications turned off on this device"), onError: (e) => fail(e, "Couldn't turn them off.") })}>
              {push.disable.isPending && <Loader2 className="animate-spin" />} Turn off
            </Button>
          ) : state === "off" ? (
            <Button size="sm" disabled={busy || !push.available} aria-busy={push.enable.isPending} onClick={() => push.enable.mutate(undefined, { onSuccess: () => toast.success("Push notifications are on"), onError: (e) => fail(e, "Couldn't turn them on.") })}>
              {push.enable.isPending ? <Loader2 className="animate-spin" /> : <BellRing />} Turn on
            </Button>
          ) : null
        }
      />
    </SettingsCard>
  );
}

type Change = (patch: NotificationPreferencesPatch) => void;

function EmailCard({ user, prefs, change }: { user: User; prefs: NotificationPreferences; change: Change }) {
  const chosen = emailedTopics(prefs);
  return (
    <SettingsCard title="Email" description={<>Sent to {user.email}. Only ever about FreeMathCamp, never anyone else&apos;s products.</>}>
      <SettingRow
        title={
          <label htmlFor="pref-optional-emails" className="flex items-center gap-2">
            <Mail className="size-4 text-info" /> Optional emails
          </label>
        }
        description={
          !prefs.emailReminders
            ? "Off: you'll only get security emails and, rarely, a notice about the service itself. Your choices below are kept for when you turn this back on."
            : chosen.length
              ? `On for occasional news about FreeMathCamp, and for: ${chosen.map((t) => t.title.toLowerCase()).join(", ")}. Choose those below.`
              : "On for occasional news about FreeMathCamp. No other email is chosen below."
        }
        action={<Switch id="pref-optional-emails" checked={prefs.emailReminders} onCheckedChange={(on) => change({ notifyEmailReminders: on })} />}
      />
      <div className="border-t" />
      <SettingRow
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-muted-foreground" /> Security emails
          </span>
        }
        description="New sign-ins, password changes and other account activity. Always sent, to keep your account safe."
        action={<LockedOn label="Security emails are always on" />}
      />
    </SettingsCard>
  );
}

const COLUMNS = "sm:grid sm:grid-cols-[minmax(0,1fr)_repeat(3,4rem)] sm:items-center sm:gap-x-2";

function TopicsCard({ prefs, change }: { prefs: NotificationPreferences; change: Change }) {
  return (
    <SettingsCard title="What you're told about" description="Keep a topic in the app only, or also send it to your devices and inbox. Changes save as you make them.">
      <div className={cn("hidden text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase", COLUMNS)} aria-hidden>
        <span />
        <span>In app</span>
        <span>Push</span>
        <span>Email</span>
      </div>
      {TOPIC_GROUPS.map((g) => {
        const on = prefs[g.id];
        return (
          <div key={g.id} role="group" aria-label={g.title} className="space-y-3 border-t pt-4">
            <SettingRow
              title={
                <label htmlFor={`pref-${g.id}`} className="flex items-center gap-2">
                  {GROUP_ICONS[g.id]} {g.title}
                </label>
              }
              description={on ? g.description : "Off: nothing in this group is sent. Your choices are kept."}
              action={<Switch id={`pref-${g.id}`} checked={on} onCheckedChange={(c) => change({ [g.pref]: c })} />}
            />
            <ul className={cn("space-y-3 rounded-lg bg-muted/40 p-3 transition-opacity", !on && "opacity-50")}>
              {TOPICS.filter((t) => t.group === g.id).map((t) => {
                const p = prefs.topics[t.id];
                const set = (c: Partial<typeof p>) => change({ notificationTopics: { [t.id]: c } });
                const live = on && p.enabled;
                return (
                  <li key={t.id} className={cn("space-y-2", COLUMNS)}>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{t.title}</div>
                      <div className="text-xs text-muted-foreground">{t.description}</div>
                    </div>
                    <div className="flex flex-wrap gap-x-5 gap-y-2 sm:contents">
                      <Channel label="In app" topic={t.title} checked={live} disabled={!on} onChange={(c) => set({ enabled: c })} />
                      <Channel label="Push" topic={t.title} checked={live && p.push} disabled={!live} onChange={(c) => set({ push: c })} />
                      {t.email ? (
                        <Channel
                          label="Email"
                          topic={t.title}
                          checked={live && p.email && prefs.emailReminders}
                          disabled={!live || !prefs.emailReminders}
                          hint={live && !prefs.emailReminders ? "Turn on optional emails first" : undefined}
                          onChange={(c) => set({ email: c })}
                        />
                      ) : (
                        <span className="hidden justify-center text-muted-foreground/60 sm:flex" title="Not sent by email">
                          <Minus className="size-4" aria-hidden />
                          <span className="sr-only">{t.title} isn&apos;t sent by email</span>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div className={cn("space-y-2 border-t pt-4", COLUMNS)}>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="size-4 text-muted-foreground" /> Account & security
          </div>
          <div className="text-xs text-muted-foreground">New sign-ins, password changes and other account activity. Always on, everywhere.</div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 sm:contents">
          {["In app", "Push", "Email"].map((c) => (
            <span key={c} className="flex items-center gap-2 sm:justify-center">
              <LockedOn label={`Account & security: ${c.toLowerCase()} is always on`} />
              <span className="text-xs text-muted-foreground sm:hidden">{c}</span>
            </span>
          ))}
        </div>
      </div>
    </SettingsCard>
  );
}

/** One channel of one topic. The column header names it on wide screens; on phones the label sits beside it. */
function Channel({ label, topic, checked, disabled, hint, onChange }: { label: string; topic: string; checked: boolean; disabled: boolean; hint?: string | undefined; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 sm:justify-center" title={hint}>
      <Switch size="sm" aria-label={`${topic}: ${label.toLowerCase()}`} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <span className={cn("text-xs text-muted-foreground sm:hidden", disabled && "opacity-60")}>{label}</span>
    </label>
  );
}

function LockedOn({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground" title={label}>
      <Lock className="size-3" aria-hidden /> <span aria-hidden>On</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

const SELECT = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

function ScheduleCard({ user, prefs, change }: { user: User; prefs: NotificationPreferences; change: Change }) {
  const { from, to } = prefs.reminderHours;
  const missed = missedReminders(prefs);
  return (
    <SettingsCard title="Reminder hours" description="Practice reminders only arrive between these times. Progress and security notices arrive when they happen.">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">From</span>
          <select className={SELECT} value={from} disabled={!prefs.reminders} onChange={(e) => change({ reminderHours: { from: Number(e.target.value), to } })}>
            {Array.from({ length: to }, (_, h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Until</span>
          <select className={SELECT} value={to} disabled={!prefs.reminders} onChange={(e) => change({ reminderHours: { from, to: Number(e.target.value) } })}>
            {Array.from({ length: 24 - from }, (_, i) => from + 1 + i).map((h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </label>
        {(from !== DEFAULT_REMINDER_HOURS.from || to !== DEFAULT_REMINDER_HOURS.to) && (
          <Button variant="ghost" size="sm" disabled={!prefs.reminders} onClick={() => change({ reminderHours: { ...DEFAULT_REMINDER_HOURS } })}>
            Reset to default
          </Button>
        )}
      </div>
      {!prefs.reminders ? (
        <p className="text-xs text-muted-foreground">Practice reminders are off, so these hours aren&apos;t used.</p>
      ) : (
        missed.length > 0 && <p className="text-xs text-warning">With these hours you won&apos;t get {missed.join(" or ")}.</p>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3.5 shrink-0" /> Times are in {user.timezone.replace(/_/g, " ")}, set automatically from this device.
      </p>
    </SettingsCard>
  );
}
