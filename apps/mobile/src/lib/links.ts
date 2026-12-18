import { articleBySlug } from "@fmc/curriculum/articles";
import type { Href } from "expo-router";
import { WEB_URL } from "./api";
import { COURSE_ID, exerciseRef } from "./course";

/**
 * Maps a site path, as notifications and emails carry them
 * (e.g. "/courses/foundations/division"), to the matching screen in the app,
 * as a route string. Anything unknown opens the home tab.
 */
export const appPath = (webPath: string | null | undefined): string => {
  if (!webPath) return "/";
  const [path = "", query = ""] = webPath.split("#")[0]!.split("?");
  const lesson = new RegExp(`^/courses/${COURSE_ID}/([a-z0-9-]+)`).exec(path);
  // A lesson that's been renamed or removed since the link was written opens the course map instead of an empty page.
  if (lesson) return exerciseRef(lesson[1]!) ? `/lesson/${lesson[1]}` : "/course";
  const article = /^\/articles\/([a-z0-9-]+)\/?$/.exec(path);
  if (article) return articleBySlug(article[1]!) ? `/article/${article[1]}` : "/course/articles";
  if (path.startsWith("/verify-email")) {
    const token = /(?:^|&)token=([^&]+)/.exec(query)?.[1];
    return token ? `/verify-email?token=${token}` : "/";
  }
  if (path.startsWith("/courses")) return "/course";
  if (path.startsWith("/leagues")) return "/leagues";
  if (path.startsWith("/progress")) return "/progress";
  if (path.startsWith("/settings")) return "/settings";
  if (path.startsWith("/notifications")) return "/notifications";
  return "/";
};

/** The same, typed for the router. */
export const appHref = (webPath: string | null | undefined): Href => appPath(webPath) as Href;

const SITE_HOSTS = new Set(["freemathcamp.app", "www.freemathcamp.app", /^https?:\/\/([^/?#]+)/i.exec(WEB_URL)?.[1]?.toLowerCase() ?? ""]);
/** Site paths with no screen of the same name in the app. */
const SITE_ONLY = /^\/(courses|learn|articles)(\/|\?|#|$)/;

/**
 * The app route for a link iOS handed to the app: a universal link to the site
 * (https://freemathcamp.app/courses/…, from an email or anywhere else), or null
 * when the link isn't one of the site's, so the router treats it as usual.
 */
export const siteLinkPath = (url: string): string | null => {
  const site = /^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(url);
  if (site) return SITE_HOSTS.has(site[1]!.toLowerCase()) ? appPath(`${site[2] || "/"}${site[3] ?? ""}`) : null;
  return SITE_ONLY.test(url) ? appPath(url) : null;
};

/**
 * Where a notification's link leads: a screen of the app, for a site path or a
 * link to the site, or an address outside the app, such as its App Store
 * listing. Only https leads out; anything else unknown opens the home tab.
 */
export const linkTarget = (link: string | null | undefined): { screen: Href } | { url: string } => {
  if (link && /^https:\/\/[^/?#\s]/i.test(link)) {
    const path = siteLinkPath(link);
    return path === null ? { url: link } : { screen: path as Href };
  }
  return { screen: appHref(link) };
};

/**
 * A link that opened the app from cold. The app starts on the home tab and
 * pushes this once the learner is signed in, so Back leads somewhere and a
 * signed-out learner still lands on the lesson after signing in.
 */
let pending: string | null = null;
export const pendingLink = {
  set: (path: string) => {
    pending = path;
  },
  take: () => {
    const path = pending;
    pending = null;
    return path;
  },
};
