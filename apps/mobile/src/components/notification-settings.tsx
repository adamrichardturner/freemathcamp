import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, Switch, View } from "react-native";
import { api, type AccountSettings, type NotificationPreferences, type NotificationPreferencesPatch, type User } from "@/lib/api";
import { useAutosave, type AutosaveStatus } from "@/lib/debounce";
import { DEFAULT_REMINDER_HOURS, emailedTopics, hourLabel, mergePatch, missedReminders, TOPIC_GROUPS, TOPICS, withPending, type TopicGroup } from "@/lib/notification-prefs";
import { pushPermission, registerPush, unregisterPush } from "@/lib/push";
import { keys } from "@/lib/queries";
import { alpha, useTheme } from "@/lib/theme";
import { toast } from "@/lib/toast";
import { Group, ToggleRow } from "./settings-ui";
import { Button, Icon, IconChip, Row, Separator, Text, type SymbolName } from "./ui";

/** What to call the device in settings copy. */
const DEVICE = Platform.OS === "ios" && Platform.isPad ? "iPad" : "iPhone";

const GROUP_ICONS: Record<TopicGroup, { icon: SymbolName; tone: "success" | "warning" }> = {
  progress: { icon: "trophy.fill", tone: "success" },
  reminders: { icon: "sparkles", tone: "warning" },
};

type Change = (patch: NotificationPreferencesPatch) => void;

/**
 * The web's notification settings, grouped the iOS way: push on this device,
 * email, then each topic with the channels it may use, and the hours reminders
 * may arrive in. Changes save as they're made, merged into one request once
 * they pause (see useAutosave).
 */
export function NotificationSettings({ user }: { user: User }) {
  const qc = useQueryClient();
  /** The last save's answer, and the cached value it's about to replace. */
  const [saved, setSaved] = useState<{ replaces: NotificationPreferences; value: NotificationPreferences } | null>(null);
  const autosave = useAutosave<NotificationPreferencesPatch, { user: User }>({
    save: (patch) => api.patch<{ user: User }>("/me/preferences", patch),
    merge: mergePatch,
    // Only the notification preferences are taken from the answer, so an edit elsewhere on the screen isn't overwritten.
    onSaved: ({ user: u }) => {
      setSaved({ replaces: user.notifications, value: u.notifications });
      qc.setQueryData<User | null>(keys.me, (me) => me && { ...me, notifications: u.notifications });
      qc.setQueryData<AccountSettings>(keys.settings, (s) => s && { ...s, user: { ...s.user, notifications: u.notifications } });
    },
    onError: (e) => toast.error(e, "Couldn't save your notification settings. Your last changes were undone."),
  });
  // The cache tells this screen about a save a moment after the pending changes are cleared; until it
  // does, show the answer itself, so a switch never falls back to its old position for a frame.
  const prefs = withPending(saved?.replaces === user.notifications ? saved.value : user.notifications, autosave.pending);

  return (
    <>
      <PushGroup status={autosave.status} />
      <EmailGroup user={user} prefs={prefs} change={autosave.change} />
      {TOPIC_GROUPS.map((g) => (
        <TopicGroupCard key={g.id} group={g} prefs={prefs} change={autosave.change} />
      ))}
      <ReminderHours user={user} prefs={prefs} change={autosave.change} />
    </>
  );
}

/** Says what autosave is doing, so there's no need for a toast per switch. */
function SaveStatus({ status }: { status: AutosaveStatus }) {
  const { c } = useTheme();
  // "Saved" lingers briefly, then gets out of the way.
  const [faded, setFaded] = useState(false);
  useEffect(() => {
    if (status !== "saved") return;
    const timer = setTimeout(() => setFaded(true), 2500);
    return () => {
      clearTimeout(timer);
      setFaded(false);
    };
  }, [status]);
  const shown = status === "saved" && faded ? "idle" : status;
  if (shown === "idle") return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      {shown === "saving" ? <ActivityIndicator size="small" color={c.mutedForeground} style={{ transform: [{ scale: 0.7 }], height: 14 }} /> : <Icon name={shown === "saved" ? "checkmark" : "exclamationmark.circle"} size={11} tone={shown === "saved" ? "success" : "danger"} weight="bold" />}
      <Text variant="caption" muted weight="medium">
        {shown === "saving" ? "Saving…" : shown === "saved" ? "Saved" : "Not saved"}
      </Text>
    </View>
  );
}

function PushGroup({ status }: { status: AutosaveStatus }) {
  // What's known to be true, and what the switch shows while a change is still being made.
  const [push, setPush] = useState(false);
  const [target, setTarget] = useState<boolean | null>(null);
  useEffect(() => {
    void pushPermission()
      .then((s) => setPush(s === "granted"))
      .catch(() => {});
  }, []);
  const togglePush = async (on: boolean) => {
    if (target !== null) return;
    // The switch moves straight away and settles once iOS and the API have answered.
    setTarget(on);
    try {
      if (on) {
        // No time limit here: the learner may be reading iOS's permission prompt.
        const ok = await registerPush({ ask: true });
        setPush(ok);
        if (!ok)
          Alert.alert("Notifications are off", "Turn on notifications for FreeMathCamp in iOS Settings to get reminders and milestones.", [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => void Linking.openSettings() },
          ]);
      } else {
        setPush(false);
        await unregisterPush().catch(() => {});
      }
    } catch (e) {
      setPush(false);
      toast.error(e, `Couldn't turn on push for this ${DEVICE}. Check your connection and try again.`);
    } finally {
      setTarget(null);
    }
  };
  return (
    <Group title="Notifications" aside={<SaveStatus status={status} />} footer="Turn push on separately on each device you use. What gets pushed is chosen below, once for all of them.">
      <ToggleRow icon="bell.badge.fill" title={`Push on this ${DEVICE}`} subtitle={target === true ? "Turning on…" : (target ?? push) ? "On for this device" : "Off for this device"} value={target ?? push} onChange={(on) => void togglePush(on)} />
    </Group>
  );
}

function EmailGroup({ user, prefs, change }: { user: User; prefs: NotificationPreferences; change: Change }) {
  const chosen = emailedTopics(prefs);
  return (
    <Group title="Email" footer={`Sent to ${user.email}. News is occasional and only ever about FreeMathCamp, never anyone else's products.`}>
      <ToggleRow
        icon="envelope.fill"
        tone="info"
        title="Optional emails"
        subtitle={
          !prefs.emailReminders
            ? "Off: only security emails and, rarely, a service notice. Your choices are kept."
            : chosen.length
              ? `On for news and: ${chosen.map((t) => t.title.toLowerCase()).join(", ")}.`
              : "On for news. No other email is chosen below."
        }
        // The longest of these runs to three lines on the narrowest iPhone.
        subtitleLines={3}
        value={prefs.emailReminders}
        onChange={(on) => change({ notifyEmailReminders: on })}
      />
      <Separator inset={58} />
      <Row leading={<IconChip name="lock.shield.fill" size={30} tone="muted" />} title="Security emails" subtitle="New sign-ins and password changes. Always sent." right={<LockedOn />} chevron={false} />
    </Group>
  );
}

function TopicGroupCard({ group, prefs, change }: { group: (typeof TOPIC_GROUPS)[number]; prefs: NotificationPreferences; change: Change }) {
  const { c: theme } = useTheme();
  const on = prefs[group.id];
  const topics = TOPICS.filter((t) => t.group === group.id);
  return (
    <Group
      title={group.id === "progress" ? "Progress" : "Reminders"}
      footer={group.id === "progress" ? "Account and security notices are always on, in the app, on push and by email." : undefined}
    >
      <ToggleRow {...GROUP_ICONS[group.id]} title={group.title} subtitle={group.description} value={on} onChange={(c) => change({ [group.pref]: c })} />
      {topics.map((t) => {
        const p = prefs.topics[t.id];
        const set = (c: Partial<typeof p>) => change({ notificationTopics: { [t.id]: c } });
        const live = on && p.enabled;
        return (
          <View key={t.id} style={{ opacity: on ? 1 : 0.55 }}>
            <Separator inset={16} />
            {/* One full-width row per topic: its switch turns it on (it then shows in the app), and the chips beneath add push and email. */}
            <View style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text weight="medium">{t.title}</Text>
                  <Text variant="caption" muted>
                    {t.description}
                  </Text>
                </View>
                <Switch value={p.enabled} onValueChange={(c) => set({ enabled: c })} disabled={!on} trackColor={{ true: theme.primary }} accessibilityLabel={t.title} />
              </View>
              {/* Always there, so nothing below jumps when a switch flips; an off topic keeps its choices, dimmed. */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text variant="caption" muted>
                  Also send by
                </Text>
                <Channel label="Push" topic={t.title} checked={p.push} disabled={!live} onChange={(c) => set({ push: c })} />
                {t.email && <Channel label="Email" topic={t.title} checked={p.email && prefs.emailReminders} disabled={!live || !prefs.emailReminders} onChange={(c) => set({ email: c })} />}
              </View>
            </View>
          </View>
        );
      })}
    </Group>
  );
}

/** One channel of one topic, as a chip that's filled when on. Tall enough to tap, and announced as a switch. */
function Channel({ label, topic, checked, disabled = false, onChange }: { label: string; topic: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${topic}: ${label.toLowerCase()}`}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        height: 34,
        paddingHorizontal: 12,
        borderRadius: 17,
        borderWidth: 1,
        borderColor: checked ? alpha(c.primary, 0.45) : c.border,
        backgroundColor: checked ? alpha(c.primary, pressed ? 0.22 : 0.14) : pressed ? c.muted : "transparent",
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Icon name={checked ? "checkmark.circle.fill" : "circle"} size={14} color={checked ? c.primary : c.mutedForeground} />
      <Text variant="small" weight="medium" style={{ color: checked ? c.primary : c.mutedForeground }}>
        {label}
      </Text>
    </Pressable>
  );
}

function LockedOn() {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel="Always on" style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.muted, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
      <Icon name="lock.fill" size={10} color={c.mutedForeground} />
      <Text variant="caption" muted weight="semibold">
        On
      </Text>
    </View>
  );
}

function ReminderHours({ user, prefs, change }: { user: User; prefs: NotificationPreferences; change: Change }) {
  const { from, to } = prefs.reminderHours;
  const off = !prefs.reminders;
  const missed = missedReminders(prefs);
  const isDefault = from === DEFAULT_REMINDER_HOURS.from && to === DEFAULT_REMINDER_HOURS.to;
  const set = (hours: { from: number; to: number }) => change({ reminderHours: hours });
  const stepper = (label: string, value: number, min: number, max: number, apply: (h: number) => void) => (
    <View style={{ flexDirection: "row", gap: 6 }}>
      <Button variant="secondary" size="sm" icon="minus" accessibilityLabel={`${label} earlier`} disabled={off || value <= min} onPress={() => apply(value - 1)} />
      <Button variant="secondary" size="sm" icon="plus" accessibilityLabel={`${label} later`} disabled={off || value >= max} onPress={() => apply(value + 1)} />
    </View>
  );
  return (
    <Group
      title="Reminder hours"
      footer={
        <View style={{ paddingHorizontal: 16, gap: 4 }}>
          {off ? (
            <Text variant="caption" muted>
              Practice reminders are off, so these hours aren&apos;t used.
            </Text>
          ) : (
            missed.length > 0 && (
              <Text variant="caption" tone="warning">
                With these hours you won&apos;t get {missed.join(" or ")}.
              </Text>
            )
          )}
          <Text variant="caption" muted>
            Practice reminders only arrive between these times, in {user.timezone.replace(/_/g, " ")} (set from this {DEVICE}). Progress and security notices arrive when they happen.
          </Text>
        </View>
      }
    >
      <Row leading={<IconChip name="sunrise.fill" size={30} tone="warning" />} title="From" subtitle={hourLabel(from)} disabled={off} right={stepper("Start", from, 0, to - 1, (h) => set({ from: h, to }))} chevron={false} />
      <Separator inset={58} />
      <Row leading={<IconChip name="moon.fill" size={30} tone="chart4" />} title="Until" subtitle={hourLabel(to)} disabled={off} right={stepper("End", to, from + 1, 24, (h) => set({ from, to: h }))} chevron={false} />
      <Separator inset={58} />
      {/* Always there (dimmed when there's nothing to reset), so the card doesn't change height as the hours change. */}
      <Row leading={<IconChip name="arrow.counterclockwise" size={30} tone="muted" />} title="Reset to default" subtitle={`${hourLabel(DEFAULT_REMINDER_HOURS.from)} to ${hourLabel(DEFAULT_REMINDER_HOURS.to)}`} disabled={off || isDefault} onPress={() => set({ ...DEFAULT_REMINDER_HOURS })} chevron={false} />
    </Group>
  );
}
