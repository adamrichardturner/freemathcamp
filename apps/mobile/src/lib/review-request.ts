import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as StoreReview from "expo-store-review";

/**
 * Asks for a rating, once, with Apple's own prompt: the sheet of stars iOS
 * shows inside the app. App Review allows no other way of asking (guideline
 * 5.6.1 rules out prompts an app makes for itself), so there is no
 * notification, no screen of our own and no link to the App Store here.
 *
 * It's asked for at the end of a practice session that went well, once the app
 * has been installed for a week. iOS decides whether the sheet appears: at most
 * three times a year, never in a TestFlight build, and not at all for someone
 * who has turned such requests off in Settings. The app isn't told which.
 */

/** When the prompt was asked for, kept so it's only ever asked for once. The keychain outlives the app being deleted. */
const KEY = "fmc.ratingRequestedAt";
const AFTER_INSTALL_MS = 7 * 86_400_000;
/** First-try accuracy from which a session counts as having gone well: "Solid progress" and better on its summary. */
const WENT_WELL = 0.5;

/** Whether this is a moment to ask: a week after the install, at the end of a session that went well. */
export const ratingDue = (installedAt: number, now: number, accuracy: number) => now - installedAt >= AFTER_INSTALL_MS && accuracy >= WENT_WELL;

/** Asks iOS for its rating prompt if this is the moment and it hasn't been asked for before. Call it when a session's summary is showing. */
export async function requestRatingIfDue(accuracy: number) {
  if (await SecureStore.getItemAsync(KEY)) return;
  if (!ratingDue((await Application.getInstallationTimeAsync()).getTime(), Date.now(), accuracy)) return;
  if (!(await StoreReview.isAvailableAsync())) return;
  // Recorded first, so nothing that goes wrong from here can make it ask twice.
  await SecureStore.setItemAsync(KEY, new Date().toISOString());
  await StoreReview.requestReview();
}

/**
 * Build 50 of version 1.6.0, which only went to TestFlight, asked with a
 * notification the device set up for itself. Withdraws one that is still waiting.
 */
export async function withdrawRatingNotification() {
  if (!(await SecureStore.getItemAsync("fmc.reviewRequestAt"))) return;
  await Notifications.cancelScheduledNotificationAsync("fmc.review-request");
  await SecureStore.deleteItemAsync("fmc.reviewRequestAt");
}
