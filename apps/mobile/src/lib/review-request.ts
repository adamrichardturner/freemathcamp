import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

/**
 * Asks for a rating, once: a notification a week after the app was installed
 * that opens the App Store on the sheet for writing a review. The device sends
 * it to itself, so it arrives whether or not the app is opened that day, and
 * the API has no part in it. (The admin can also send the same request as a
 * push, to whoever they choose.)
 *
 * It's set up when this device registers for push, so only someone who has
 * notifications on gets it, and withdrawn if they turn push off or sign out
 * before it arrives.
 */

/** The app's App Store listing, opened for writing a review. The id is `ascAppId` in eas.json. */
export const REVIEW_URL = "https://apps.apple.com/app/freemathcamp/id6829382170?action=write-review";

const ID = "fmc.review-request";
/** When the request is set to arrive, kept so it's only ever sent once. */
const KEY = "fmc.reviewRequestAt";
const DAY_MS = 86_400_000;
const AFTER_INSTALL_MS = 7 * DAY_MS;

/**
 * When to ask: a week after the install, or a day from now for someone who has
 * had the app longer than that already (it was installed before this existed,
 * or push was only just turned on), so it never arrives the moment the app is opened.
 */
export const reviewRequestTime = (installedAt: number, now: number) => Math.max(installedAt + AFTER_INSTALL_MS, now + DAY_MS);

/** Sets the request up if it hasn't been already. Safe to call on every launch; needs permission to notify. */
export async function scheduleReviewRequest() {
  const now = Date.now();
  const due = Date.parse((await SecureStore.getItemAsync(KEY)) ?? "");
  // It has been shown: never again.
  if (due <= now) return;
  // It's on its way. (The record outlives the app being deleted and the notification doesn't, hence the check.)
  if (due > now && (await Notifications.getAllScheduledNotificationsAsync()).some((n) => n.identifier === ID)) return;
  const at = reviewRequestTime((await Application.getInstallationTimeAsync()).getTime(), now);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: "Enjoying FreeMathCamp?",
      body: "If it's helping you, a rating on the App Store helps other learners find it. Tap to leave one.",
      // Read by the same code that opens a push: see pushData and linkTarget.
      data: { href: REVIEW_URL },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
  });
  await SecureStore.setItemAsync(KEY, new Date(at).toISOString());
}

/** Withdraws a request that hasn't arrived yet, so it can be set up again if push comes back on. One that has been shown stays shown. */
export async function cancelReviewRequest() {
  const due = Date.parse((await SecureStore.getItemAsync(KEY)) ?? "");
  if (!(due > Date.now())) return;
  await Notifications.cancelScheduledNotificationAsync(ID);
  await SecureStore.deleteItemAsync(KEY);
}
