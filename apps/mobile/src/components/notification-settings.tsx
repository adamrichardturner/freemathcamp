import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, View } from "react-native";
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
  const autosave = useAutosave<NotificationPreferencesPatch, { user: User }>({
    save: (patch) => api.patch<{ user: User }>("/me/preferences", patch),
    merge: mergePatch,
    // Only the notification preferences are taken from the answer, so an edit elsewhere on the screen isn't overwritten.
    onSaved: ({ user: u }) => {
      qc.setQueryData<User | null>(keys.me, (me) => me && { ...me, notifications: u.notifications });
      qc.setQueryData<AccountSettings>(keys.settings, (s) => s && { ...s, user: { ...s.user, notifications: u.notifications } });
    },
    onError: (e) => toast.error(e, "Couldn't save your notification settings. Your last changes were undone."),
  });
  const prefs = withPending(user.notifications, autosave.pending);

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
  const [push, setPush] = useState<boolean | null>(null);
  useEffect(() => void pushPermission().then((s) => setPush(s === "granted")), []);
  const togglePush = async (on: boolean) => {
    if (on) {
      const ok = await registerPush({ ask: true }).catch(() => false);
      if (!ok) {
        Alert.alert("Notifications are off", "Turn on notifications for FreeMathCamp in iOS Settings to get reminders and milestones.", [
          { text: "Not now", style: "cancel" },
          { text: "Open Settings", onPress: () => void Linking.openSettings() },
        ]);
      }
      setPush(ok);
    } else {
      await unregisterPush().catch(() => {});
      setPush(false);
    }
  };
  return (
    <Group title="Notifications" aside={<SaveStatus status={status} />} footer="Turn push on separately on each device you use. What gets pushed is chosen below, once for all of them.">
      <ToggleRow icon="bell.badge.fill" title={`Push on this ${DEVICE}`} value={!!push} onChange={(on) => void togglePush(on)} disabled={push === null} />
    </Group>
  );
}

function EmailGroup({ user, prefs, change }: { user: User; prefs: NotificationPreferences; change: Change }) {
  const chosen = emailedTopics(prefs);
  return (
    <Group title="Email" footer={`Sent to ${user.email}. We never send marketing.`}>
      <ToggleRow
        icon="envelope.fill"
        tone="info"
        title="Optional emails"
        subtitle={!prefs.emailReminders ? "Off: only security emails are sent. Your choices are kept." : chosen.length ? `On for: ${chosen.map((t) => t.title.toLowerCase()).join(", ")}.` : "On, but no email is chosen below."}
        value={prefs.emailReminders}
        onChange={(on) => change({ notifyEmailReminders: on })}
      />
      <Separator inset={58} />
      <Row leading={<IconChip name="lock.shield.fill" size={30} tone="muted" />} title="Security emails" subtitle="New sign-ins and password changes. Always sent." right={<LockedOn />} chevron={false} />
    </Group>
  );
}

function TopicGroupCard({ group, prefs, change }: { group: (typeof TOPIC_GROUPS)[number]; prefs: NotificationPreferences; change: Change }) {
  const on = prefs[group.id];
  const topics = TOPICS.filter((t) => t.group === group.id);
  return (
    <Group
      {...(group.id === "progress" && { title: "What you're told about" })}
      footer={group.id === "progress" ? "Account and security notices are always on, in the app, on push and by email." : undefined}
    >
      <ToggleRow {...GROUP_ICONS[group.id]} title={group.title} subtitle={on ? group.description : "Off: nothing in this group is sent. Your choices are kept."} value={on} onChange={(c) => change({ [group.pref]: c })} />
      {topics.map((t) => {
        const p = prefs.topics[t.id];
        const set = (c: Partial<typeof p>) => change({ notificationTopics: { [t.id]: c } });
        const live = on && p.enabled;
        return (
          <View key={t.id} style={{ opacity: on ? 1 : 0.5 }}>
            <Separator inset={16} />
            {/* Title on the left with its channels beside it where there's room (iPad, the open Duo); they wrap beneath on a phone. */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 16, rowGap: 8, paddingVertical: 11, paddingHorizontal: 16 }}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: 1 }}>
                <Text weight="medium">{t.title}</Text>
                <Text variant="caption" muted>
                  {t.description}
                </Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Channel label="In app" topic={t.title} checked={live} disabled={!on} onChange={(c) => set({ enabled: c })} />
                <Channel label="Push" topic={t.title} checked={live && p.push} disabled={!live} onChange={(c) => set({ push: c })} />
                {t.email && <Channel label="Email" topic={t.title} checked={live && p.email && prefs.emailReminders} disabled={!live || !prefs.emailReminders} onChange={(c) => set({ email: c })} />}
              </View>
            </View>
          </View>
        );
      })}
    </Group>
  );
}

/** One channel of one topic, as a chip that's filled when on. Tall enough to tap, and announced as a switch. */
function Channel({ label, topic, checked, disabled, onChange }: { label: string; topic: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${topic}: ${label.toLowerCase()}`}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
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
      {!isDefault && (
        <>
          <Separator inset={58} />
          <Row leading={<IconChip name="arrow.counterclockwise" size={30} tone="muted" />} title="Reset to default" subtitle={`${hourLabel(DEFAULT_REMINDER_HOURS.from)} to ${hourLabel(DEFAULT_REMINDER_HOURS.to)}`} disabled={off} onPress={() => set({ ...DEFAULT_REMINDER_HOURS })} chevron={false} />
        </>
      )}
    </Group>
  );
}
