import * as Notifications from "expo-notifications";
import { api } from "./api";
import { cancelReviewRequest, scheduleReviewRequest } from "./review-request";

/**
 * APNs for the iOS app. The API sends pushes straight to Apple with its .p8 key
 * (docs/notifications.md), so the app registers the raw device token rather
 * than an Expo push token.
 */
Notifications.setNotificationHandler({
  // In the foreground the in-app centre shows it; just keep the badge right.
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
});

let registered: string | null = null;

/**
 * This device's APNs token. Apple never answers on a simulator or with no
 * connection, so give up after a while rather than leave the caller waiting.
 */
const deviceToken = async () => {
  const { data } = await Promise.race([Notifications.getDevicePushTokenAsync(), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("No push token from Apple")), 12_000))]);
  return String(data).toLowerCase();
};

export const pushPermission = async () => (await Notifications.getPermissionsAsync()).status;

/** Asks once (if `ask`), then sends this device's token to the API. Safe to call on every launch. */
export async function registerPush({ ask }: { ask: boolean }) {
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) status = (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } })).status;
  if (status !== "granted") return false;
  // Notifications are on for this learner here, so the one request for a rating can be lined up. It needs neither Apple's token nor the API, so it goes first.
  void scheduleReviewRequest().catch(() => {});
  const token = await deviceToken();
  if (registered !== token) {
    await api.post("/me/push/subscriptions", { platform: "ios", token });
    registered = token;
  }
  return true;
}

/** Stops pushes to this device, on sign-out or when the learner turns them off. */
export async function unregisterPush() {
  let token = registered;
  if (!token && (await pushPermission()) === "granted") token = await deviceToken().catch(() => null);
  registered = null;
  void cancelReviewRequest().catch(() => {});
  if (token) await api.delete("/me/push/subscriptions", { token });
  await Notifications.setBadgeCountAsync(0).catch(() => {});
}

/** Forgets this device's registration without asking the API: for after the account is gone, taking its subscriptions with it. */
export async function forgetPush() {
  registered = null;
  void cancelReviewRequest().catch(() => {});
  await Notifications.setBadgeCountAsync(0).catch(() => {});
}

/** iOS can hand out a new token at any time; keep the API's copy current. */
export const watchPushToken = () =>
  Notifications.addPushTokenListener(({ data }) => {
    const token = String(data).toLowerCase();
    if (registered && registered !== token) void api.post("/me/push/subscriptions", { platform: "ios", token }).then(() => (registered = token));
  });

export const setBadge = (n: number) => Notifications.setBadgeCountAsync(n).catch(() => {});

/** `id` is the notification in the learner's centre; one the app sent itself (the request for a rating) has none. */
type PushData = { id?: string; href?: string | null };
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/**
 * The notification's id and where it leads, as the API sent them. The library
 * fills `content.data` only from an object under the payload's "body" key and
 * leaves it null otherwise, so the raw payload (kept whole on the trigger) is
 * read as well: an older API sent the keys at the top level only. Whatever
 * arrives, this returns an object: a push with nothing usable opens the home tab.
 */
export const pushData = (r: Notifications.NotificationResponse): PushData => {
  const request = r?.notification?.request;
  const trigger = record(request?.trigger);
  const payload = trigger?.type === "push" ? record(trigger.payload) : null;
  const found = [record(request?.content?.data), record(payload?.body), payload].find((d) => d && (typeof d.id === "string" || typeof d.href === "string"));
  return { id: typeof found?.id === "string" ? found.id : undefined, href: typeof found?.href === "string" ? found.href : null };
};
