# Notifications

FreeMathCamp tells learners about account activity, celebrates progress and
nudges them back to practice. Everything is stored in Postgres and delivered by
the API itself: there is no Firebase or other paid relay.

## Channels

| Channel | When | Delivered by |
| --- | --- | --- |
| **In-app** (notification centre) | Every notification | `notifications` table, read by the web app (and later the iOS app) |
| **Web Push** | Every notification, to browsers the learner turned push on for | The browser vendors' push services, using the open Web Push protocol signed with our VAPID keys (free) |
| **APNs** (iOS) | Every notification, to registered iPhones/iPads | Apple's push service directly, with a token-based `.p8` key (free with an Apple Developer account) |
| **Email** | Security notices (always); the topics a learner chose to get by email (see below) | Resend, through the existing email sender |

Lessons, streaks and daily nudges (streak at risk, reviews due, nearly at your
goal) are never emailed, so inboxes stay quiet.

## What learners can choose

Settings → Notifications gives one row per **topic** (`TOPICS` in
`apps/api/src/domain/notifications.ts`). A topic that's off records nothing at
all; one that's on always appears in the app, and the learner chooses whether it
also goes to push and to email.

| Topic | Kinds | Group | Email |
| --- | --- | --- | --- |
| `lessons` | lesson completed, lesson mastered | Progress | never |
| `milestones` | unit mastered, course milestones, problem counts | Progress | off by default |
| `streaks` | streak milestones, daily goal reached | Progress | never |
| `leagues` | weekly league result | Progress | off by default |
| `nudges` | streak at risk, reviews due, nearly at the goal | Reminders | never |
| `comeback` | first-lesson and "come back" nudges | Reminders | on by default |
| `weekly` | Monday weekly summary | Reminders | on by default |

Above the topics sit three wider switches, which keep the choices beneath them:
`notifyProgress` and `notifyReminders` turn a whole group off, and
`notifyEmailReminders` turns off every optional email (it's also what the
unsubscribe link in an email sets). Account and security notices ignore all of
these. Only the learner's changes are stored (`users.notification_topics`), so
a new default reaches everyone who hasn't chosen otherwise.

Learners also set their **reminder hours** (`users.reminder_hour_from` /
`_to`, 09:00–20:00 by default): practice reminders are only created inside
them. A reminder tied to a time of day (streak reminders after 18:00, review
reminders before 13:00) isn't sent if the hours rule it out, and a reminder
topic that's off is skipped so the next one in priority can take the day's slot.

The web page and the iOS app show the same choices (the copy and logic are
shared from `apps/web/src/lib/notification-prefs.ts`) and save them as they're
changed: quick changes are merged and sent as one `PATCH` once they pause
(`useAutosave` in `apps/web/src/hooks/debounce.ts` and `apps/mobile/src/lib/debounce.ts`).

## What triggers a notification

- **Account and security:** welcome, email confirmed, a sign-in from a different IP
  address than the previous sign-in (`users.last_login_ip`), Google sign-in linked, password changed or
  added, other devices signed out, course progress reset. These can't be
  switched off.
- **Progress:** the first completed session on a lesson (and, in Path mode, the
  lesson it unlocks), lesson mastered, unit mastered, 25/50/75/100% of the
  course mastered, streak milestones (3, 7, 14, 30… days), daily goal reached,
  and problem-count milestones. Learners can switch these off.
- **Reminders** (`apps/api/src/domain/reminders.ts`): a sweep every 10 minutes
  sends at most **one** reminder per learner per local day, only between 09:00
  and 20:00 in their time zone (synced automatically from the browser). In
  priority order: Monday weekly summary, streak at risk (evening), reviews due
  (morning), nearly at the daily goal (afternoon), first-lesson nudges 1/3/7 days
  after sign-up, and "come back" nudges after 2/4/7/14/30 days away (each step
  once per lapse). Learners can switch reminders off, or choose which they get.

Every one-off notification carries a dedupe key (unique per learner), so a
milestone or a day's reminder is never stored twice, even with several API
instances.

## How delivery works

```
event / reminder sweep ──► notifications row ──► push outbox ──► Web Push / APNs
                                   │
                                   └──────────► email outbox ──► Resend
```

- A notification row is the source of truth and doubles as the outbox:
  `push_status` and `email_status` start as `pending`.
- Workers in the API process (`apps/api/src/application/jobs.ts`) claim pending
  rows with `FOR UPDATE SKIP LOCKED` and a short lease, so several API instances
  can run them safely. Push is drained every 5 seconds and email every 15.
- Failures retry with exponential backoff (5 attempts for push, 4 for email).
  Endpoints the push service reports as gone are deleted. Pushes older than a
  day and optional emails older than 12 hours are dropped rather than sent late.
  An optional email is also dropped if the learner read it in the app first, or
  turned that email off before it went out.
- Reminders run under a lease row (`job_leases`), so only one instance sweeps at
  a time. Dismissed notifications are pruned after 30 days, and read ones that
  aren't kept after 180 days. Kept notifications stay until the learner removes them.

## Emails

Every email shares one layout (`apps/api/src/infrastructure/email/templates.ts`):
the logo, a card that opens with an illustration, the message, one button and a
footer. Notification emails pick their illustration, label and button from the
notification's kind, and add extras from its `data`: the week's numbers in the
weekly summary, the lesson that's next in reminders, the device, address and
time of a new sign-in.

- **Artwork** lives in `apps/web/public/email/*.png` and is served by the site.
  It's drawn in `apps/web/scripts/generate-email-art.mjs`; run
  `pnpm --filter @fmc/web email-art` after changing a scene.
- **Preview** every email in a browser with `pnpm --filter @fmc/api emails`
  (writes HTML to `apps/api/.email-preview`; run the web app alongside so the
  artwork loads).
- **Links** are plain `https://freemathcamp.app/…` addresses. On an iPhone or
  iPad with the app installed, iOS opens them in the app (universal links):
  the site serves `/.well-known/apple-app-site-association` (the web proxy
  forwards it to the API, which builds it from `APNS_TEAM_ID` or
  `APPLE_TEAM_ID` and `APPLE_BUNDLE_ID`), listing the paths in
  `apps/api/src/domain/app-links.ts`. The app maps each to a screen in
  `apps/mobile/src/lib/links.ts`. Password resets, unsubscribe pages and the
  legal pages always open on the web. Don't turn on click tracking at the email
  provider: rewritten links no longer open the app.

## Configuration

| Variable | Purpose |
| --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push keys. `pnpm setup` generates them for new env files; add them to an existing file with `node scripts/vapid-keys.mjs <file>`. Rotating them invalidates every browser subscription. |
| `VAPID_SUBJECT` | Contact for push services (default `https://freemathcamp.app`). |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_PRIVATE_KEY`, `APNS_PRODUCTION` | iOS push. Create a key with APNs enabled under Apple Developer → Keys; paste the `.p8` contents with newlines as `\n`. |
| `JOBS_ENABLED` | Set `false` to stop this instance running the push, email and reminder workers. |
| `RESEND_API_KEY` | Email delivery (already used for verification emails). |

Without VAPID or APNs settings the matching channel is simply off, and
notifications still appear in the app.

## API

All routes are under the signed-in session.

| Method & path | Does |
| --- | --- |
| `GET /api/me/notifications?filter=all\|unread\|kept&cursor=…` | A page of notifications (newest first) plus counts |
| `GET /api/me/notifications/counts` | `{ unseen, unread, kept, total }`, cheap to poll (drives the badge) |
| `POST /api/me/notifications/seen` | Marks everything seen (clears the badge) |
| `PATCH /api/me/notifications/:id` | `{ "read": bool }` or `{ "kept": bool }` |
| `DELETE /api/me/notifications/:id` | Dismisses one |
| `POST /api/me/notifications/read-all` | Marks all read |
| `POST /api/me/notifications/dismiss-read` | Clears read notifications that aren't kept |
| `GET /api/me/push/config` | VAPID public key and which channels are enabled |
| `POST /api/me/push/subscriptions` | Registers a device (see below) |
| `DELETE /api/me/push/subscriptions` | `{ "endpoint" }` or `{ "token" }` |
| `PATCH /api/me/preferences` | `notifyProgress`, `notifyReminders`, `notifyEmailReminders`, `timezone`, `reminderHours: { from, to }`, and `notificationTopics: { <topic>: { enabled?, push?, email? } }` (only what's changing; the rest is kept) |
| `POST /api/email/unsubscribe?token=…` | One-click unsubscribe from every optional email (RFC 8058) |

The user returned by the API carries the resolved choices under
`notifications`: `{ progress, reminders, emailReminders, topics, reminderHours }`.

## Building the iOS app

1. Ask for permission with `UNUserNotificationCenter`, call
   `registerForRemoteNotifications()`, and send the hex device token after sign-in:

   ```http
   POST /api/me/push/subscriptions
   { "platform": "ios", "token": "<64+ hex chars>" }
   ```

   Send it again whenever iOS hands you a new token. Call `DELETE` with
   `{ "token" }` on sign-out.
2. Pushes arrive as standard APNs alerts with a badge (the unread count), grouped
   by `thread-id` (`account`, `progress` or `reminder`). Beside `aps` the
   payload carries `id`, `kind`, `category` and `href` (a site path such as
   `/courses/foundations/division`, to deep-link to), both at the top level and
   as an object under `body`. The app uses expo-notifications, which hands a
   tapped push's data to the app only from an object under `body`; with text
   there (as it once was) the app gets no data and the tap fails. `apnsPayload`
   in `apps/api/src/infrastructure/push/gateway.ts` builds it.
3. When the learner opens a push, call `PATCH /api/me/notifications/:id` with
   `{ "read": true }`, and show the same centre using the list endpoints above.
4. The app (`apps/mobile`) signs in with a bearer token: it sends `x-fmc-client: ios`
   on every request and `Authorization: Bearer <token>` once signed in, and the
   sign-in routes return `{ user, session: { token, expiresAt } }` instead of
   setting a cookie. Its `User-Agent` is `FreeMathCamp/<version> iOS (<model>; iOS <version>; phone|tablet)`, so sign-in
   notices read "the FreeMathCamp iOS app".
