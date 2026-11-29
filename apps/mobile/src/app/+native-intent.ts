import { pendingLink, siteLinkPath } from "@/lib/links";

/**
 * Universal links arrive with the site's paths (https://freemathcamp.app/courses/foundations/division);
 * this sends each to the screen that shows the same thing in the app.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    const target = siteLinkPath(path);
    if (target === null) return path;
    // Confirming an email has to work signed out, so it opens directly.
    if (!initial || target === "/" || target.startsWith("/verify-email")) return target;
    pendingLink.set(target);
    return "/";
  } catch {
    return path;
  }
}
