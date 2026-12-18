import type { Art } from "../infrastructure/email/templates";
import { compareVersions, parseVersion, satisfiesVersion, type Practised, type VersionRule } from "./broadcasts";
import { parseDevice, type ClientPlatform } from "./devices";

/*
 * Emails the admin writes by hand. An audience picks learners (everyone, a
 * chosen few, or by where they use FreeMathCamp, when they joined and when
 * they last practised). Only a confirmed address is ever written to.
 */

/** Where a learner uses FreeMathCamp; "web_only" is the web without the iOS app. */
export const EMAIL_PLATFORMS = ["all", "ios", "web", "web_only"] as const;
export type EmailPlatform = (typeof EMAIL_PLATFORMS)[number];

/** When the account was created. */
export const JOINED = ["last7", "last30", "before30"] as const;
export type Joined = (typeof JOINED)[number];

export interface EmailAudience {
  /** Only these learners; everyone when absent. */
  userIds?: readonly string[] | undefined;
  platform: EmailPlatform;
  /** The newest version of the iOS app the learner is known to have. */
  appVersion?: VersionRule | undefined;
  practised?: Practised | undefined;
  joined?: Joined | undefined;
  /**
   * Leaves out learners who turned optional emails off or unsubscribed, and
   * gives the email an unsubscribe link. Off for something every learner needs
   * to know: it then reaches them all and says why.
   */
  respectOptOut: boolean;
}

/** What the admin writes; laid out by announcementEmail in infrastructure/email/templates.ts. */
export interface EmailMessage {
  subject: string;
  /** The line mail apps show beside the subject; the start of the message when null. */
  preheader: string | null;
  /** Small label above the heading. */
  eyebrow: string;
  heading: string;
  /** Plain text with blank lines between paragraphs; see AnnouncementContent for what's marked up. */
  body: string;
  art: Art;
  /** `href` is a page of the site ("/learn") or an https address elsewhere. */
  button: { label: string; href: string };
  /** Opens with "Hi <first name>,". */
  greeting: boolean;
  /** Adds where the learner stands in the course under the button. */
  progress: boolean;
}

/** A learner who can be emailed, with what's known of where they use FreeMathCamp. */
export interface AudienceLearner {
  userId: string;
  email: string;
  name: string;
  /** Optional emails are on for this account. */
  emailsOn: boolean;
  signupPlatform: ClientPlatform | null;
  /** User agents of the places they're signed in now and of the devices they registered for push. */
  agents: readonly string[];
}

/** The platforms a learner is known on: where they signed up, where they're signed in and where push is on. */
export const platformsOf = (learner: Pick<AudienceLearner, "signupPlatform" | "agents">): Set<ClientPlatform> =>
  new Set([...(learner.signupPlatform ? [learner.signupPlatform] : []), ...learner.agents.map((ua) => parseDevice(ua).platform)]);

/**
 * The newest version of the iOS app a learner is known to have. The app names
 * its version when it signs in and each time it registers for push, so this is
 * as fresh as the last of those; null when the app has never said.
 */
export const newestAppVersion = (agents: readonly string[]): string | null => {
  let newest: { version: string; parts: number[] } | null = null;
  for (const ua of agents) {
    const device = parseDevice(ua);
    const parts = device.platform === "ios" ? parseVersion(device.appVersion) : null;
    if (parts && (!newest || compareVersions(parts, newest.parts) > 0)) newest = { version: parts.join("."), parts };
  }
  return newest?.version ?? null;
};

/** Whether a learner is among those the audience's platform and version rules pick. Who was chosen, and the rules on dates, are applied by the repository. */
export const learnerMatches = (audience: Pick<EmailAudience, "platform" | "appVersion">, learner: Pick<AudienceLearner, "signupPlatform" | "agents">): boolean => {
  if (audience.platform !== "all") {
    const on = platformsOf(learner);
    if (audience.platform === "ios" && !on.has("ios")) return false;
    if (audience.platform === "web" && !on.has("web")) return false;
    if (audience.platform === "web_only" && (!on.has("web") || on.has("ios"))) return false;
  }
  // A version that isn't known satisfies no rule: better to miss a learner than send them the wrong message.
  return !audience.appVersion || satisfiesVersion(newestAppVersion(learner.agents), audience.appVersion);
};

/** What's wrong with an audience, in words for the admin; null when it can be sent to. */
export const emailAudienceProblem = (a: EmailAudience): string | null => {
  if (a.appVersion && a.platform !== "ios") return "App version only applies to learners on the iOS app.";
  if (a.userIds && a.userIds.length === 0) return "Choose at least one learner.";
  return null;
};
