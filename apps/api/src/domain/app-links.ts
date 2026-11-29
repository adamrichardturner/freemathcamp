/**
 * Universal links: the site paths iOS opens in the app instead of Safari when
 * it's installed. Every one has a matching screen (apps/mobile/src/lib/links.ts
 * maps them); anything else, such as password resets, unsubscribe pages and the
 * legal pages, stays on the web. Emails link to plain https addresses, so the
 * same link works on every device.
 */
export const APP_LINK_PATHS = [
  "/learn",
  "/courses",
  "/courses/*",
  "/progress",
  "/leagues",
  "/settings",
  "/notifications",
  "/verify-email",
] as const;

/** Article pages open in the app; the index and category pages have no screen there. */
const ARTICLE_COMPONENTS = [{ "/": "/articles/categories/*", exclude: true }, { "/": "/articles/?*" }];

/** The apple-app-site-association document Apple fetches from the site's /.well-known. */
export const appleAppSiteAssociation = (teamId: string, bundleId: string) => ({
  applinks: {
    details: [
      {
        appIDs: [`${teamId}.${bundleId}`],
        components: [...APP_LINK_PATHS.map((path) => ({ "/": path })), ...ARTICLE_COMPONENTS],
      },
    ],
  },
});
