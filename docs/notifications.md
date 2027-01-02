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
unsubscribe link in an email sets), and is off for a new account until the
learner turns it on, so the email defaults above apply from then (migration
`0019`; older accounts keep what they had). Account and security notices ignore all of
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

The web's welcome tour ends on the two widest choices, so a new learner makes
them before anything is sent ("Hear from us your way" in
`apps/web/src/components/app/onboarding.tsx`): **Email** is
`notifyEmailReminders`, and **Push** turns push on for that browser, as the
button in Settings does.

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

## Pushes the admin sends

Push Management, at `/admin/push` (under Administration in the avatar menu and
the side menu, beside User Management;
`apps/web/src/components/admin/admin-push-view.tsx`), is for anything written by
hand: a new version, a service notice. The admin writes a title and message,
chooses where a tap leads and who gets it, sees how many learners and devices
that is, and confirms. A starting point fills the form in: **Update the app**.
There is none that asks for a rating, and a push shouldn't be used for one: App
Review allows only Apple's own prompt for that (see "The iOS app's request for a
rating" below).

**Who gets it** (`Audience` in `apps/api/src/domain/broadcasts.ts`):

- **Everyone** with push on, **a segment**, or **chosen learners** found by
  name, email or username.
- A push can only go to a learner with a device registered for it: someone
  who allowed notifications in the iOS app (asked at the end of its welcome
  tour, or in Settings) or switched them on in a browser. So "everyone" is
  fewer than every account. The page says how many that is out of all
  learners, and a learner with no device gets nothing, not even the copy in
  the notification centre.
- A segment picks devices (all, the iOS app, or browsers) and, for the iOS app,
  the app's version (exactly, this or earlier, this or later, earlier than,
  later than), the iOS version the same way, and iPhone or iPad. It can also
  pick learners by when they last practised.
- Learners who turned reminders off are left out unless the admin says
  otherwise (for a service notice). Chosen learners always get it.

The app's version, the iOS version and the kind of device are read from the
user agent the iOS app sends when it registers for push, which it does on every
launch, so they're as fresh as the last time the app was opened. A device whose
version can't be read matches no version rule.

**How it's sent.** A broadcast is stored in `push_broadcasts`, with every device
it's aimed at in `push_broadcast_devices` (as the device described itself at
that moment), and becomes one ordinary notification (kind `announcement`) per
learner, linked by `notifications.broadcast_id`. So it goes out through the same
push outbox as everything else, waits in the learner's notification centre, and
is never emailed. The push worker sends it to the devices it was aimed at and
no others, and records on each what became of it. Each send carries an id made
up by the admin panel, so a request that's retried can't send the same push
twice.

**What was sent.** The page lists the last 50 pushes, each with its audience and
how it went. Opening one shows the accounts it went to (searchable, a page at a
time) and, for each, the devices it was aimed at with one of:

| On a device | Means |
| --- | --- |
| Going out | Waiting its turn, or being tried again |
| Pushed | Handed to Apple or the browser's push service |
| Failed | The push service didn't take it, even after several tries, or another of the learner's devices got it first and this one needed another try |
| No longer registered | The device signed out or turned push off before it went |
| Not pushed | The learner had already read it in the app, or this server isn't set up to push to that kind of device |

"Opened" is the learner reading it in the notification centre or tapping the
push. These records stay for as long as the broadcast and the account do; the
opened mark goes when the learner's copy of the notification is cleared away
(see below).

**Where a tap leads.** A page of the site (`/learn`,
`/courses/foundations/fractions`), which the iOS app maps to a screen, or an
`https://` address elsewhere, such as the App Store listing. Browsers open an
outside link in a new tab. The iOS app follows one from version 1.6.0
(`linkTarget` in `apps/mobile/src/lib/links.ts`); earlier versions only know
site paths and open their home screen for anything else.
`IOS_APP.outsideLinksFrom` in `apps/web/src/lib/site.ts` holds that version for
the admin page, which says so beside an outside link.

| Method & path | Does |
| --- | --- |
| `GET /api/admin/push` | Who has push on, the app and iOS versions in use, whether each channel is set up, and the last 50 broadcasts with how delivery went |
| `POST /api/admin/push/audience` | `{ audience }` → `{ learners, ios, web }`: who it would reach now |
| `POST /api/admin/push` | `{ id?, title, body, href?, audience }` → sends it |
| `GET /api/admin/push/:id` | `?q&page&pageSize` → the broadcast and a page of the learners it went to, each with their devices and how the push fared on them |

## Emails the admin sends

Email Management, at `/admin/email` (beside Push Management;
`apps/web/src/components/admin/admin-email-view.tsx`), is for an email written
by hand: what's new, an invitation to get the app, a nudge to come back, a
service notice. It's laid out like every other email (see [Emails](#emails)), so
the admin only writes a subject, a label, a heading and the message, picks an
illustration and says where the button leads.

**The message** is plain text. A blank line starts a paragraph; lines that all
start with `- ` become a ticked list and lines that start `1.` numbered steps;
`**bold**` is set bold and an `https://` address becomes a link. Everything else
is escaped. Two switches add the learner's first name ("Hi Ada,") and, under the
button, where they are in the course: their next lesson and progress, or the
first lesson and the route through the course for someone who hasn't started.
Five starting points fill the form in and aim it: **What's new**, **Get the app**
(learners on the web without the app), **Update the app** (the iOS app, earlier
than a version to fill in), **We miss you** (not practised in 30 days) and
**Service notice**. As in Push Management, none asks for a rating: the iOS app
does that itself (see "The iOS app's request for a rating" below).

**Who gets it** (`EmailAudience` in `apps/api/src/domain/email-broadcasts.ts`).
Only a confirmed address is ever written to.

- **Everyone**, **a segment**, or **chosen learners** found by name, email or
  username.
- A segment picks where a learner uses FreeMathCamp (anywhere, the iOS app, the
  web, or the web without the app), read from where they signed up, where
  they're signed in and where push is on; for the iOS app, a rule on the app
  version (the newest one the learner has signed in or turned push on with, so
  it can lag behind an update until they next open the app); when they last
  practised; and when they joined.
- **Leave out learners who turned optional emails off** is on by default. Such
  an email carries the unsubscribe link and `List-Unsubscribe` headers, and says
  it was sent because optional emails are on. Turned off, the email is a
  **notice**: it reaches every confirmed address, carries no unsubscribe link
  and says it's about the account. Keep that for what a learner needs to know.

**Before it goes.** The preview beside the form is the email itself, laid out by
the API for the admin's own account as it's written, at full size as a desktop
or a phone shows it. **Send to me first** sends that to the admin's address with
`[Test]` before the subject and stores nothing. The count of learners is worked
out by the API as the audience changes, with how many it leaves out for having
optional emails off, and nothing goes out until it's confirmed.

**Sending.** The email is stored with a row for each learner
(`email_broadcasts`, `email_broadcast_recipients`), and those rows are the
outbox. A worker (`deliverBroadcastEmail` in
`apps/api/src/application/email-broadcasts.ts`) sends them one at a time, about
90 a minute, to stay inside the mail provider's rate limit; a send the provider
refuses is tried again after 4, 16 and 64 minutes. A learner who turns optional
emails off after it was sent, but before their turn, is skipped. Without
`RESEND_API_KEY` emails are written to the server's log, and the page says so.

| State | Means |
| --- | --- |
| Going out | Waiting its turn, or being tried again |
| Sent | Handed to the mail provider, which is as far as the API can see |
| Not sent | The learner turned optional emails off, or their account changed, before their turn |
| Failed | The provider didn't take it after four tries; "Try them again" on the email starts those over |

Opens and clicks aren't tracked (see the note on click tracking under
[Emails](#emails)). A learner's data export lists the emails they were sent.

| Method & path | Does |
| --- | --- |
| `GET /api/admin/email` | Who can be emailed, whether a mail provider is set up, the app versions in use, and the last 50 emails with how delivery went |
| `POST /api/admin/email/audience` | `{ audience }` → `{ learners, leftOut }`: who it would reach now, and how many it leaves out for having optional emails off |
| `POST /api/admin/email/preview` | `{ message, optional? }` → `{ subject, html, text }`, written to the admin |
| `POST /api/admin/email/test` | `{ message, optional? }` → sends it to the admin alone |
| `POST /api/admin/email` | `{ id?, message, audience }` → stores it and starts sending |
| `GET /api/admin/email/:id` | `?q&status&page&pageSize` → the email and a page of the learners it went to, each with how it fared |
| `POST /api/admin/email/:id/retry` | Starts the failed sends over |

## The iOS app's request for a rating

The iOS app asks for a rating once, with Apple's own prompt: the sheet of stars
iOS shows inside the app (`apps/mobile/src/lib/review-request.ts`, through
`expo-store-review`). App Review allows no other way of asking: guideline 5.6.1
rules out prompts an app makes for itself, so there is no notification for it,
no screen of our own and no push from the admin.

- It's asked for when a practice session's summary is showing, the session went
  well (half or more right first try) and the app was installed a week or more
  ago. A session that went badly, or a summary the learner has already left,
  isn't the moment.
- iOS decides whether the sheet appears: at most three times a year, never in a
  TestFlight build, and not for someone who has turned in-app rating requests
  off in Settings. The app isn't told which, so it counts the request as made.
- That the request was made is kept in the keychain, which outlives the app
  being deleted, so reinstalling doesn't bring it back.

Build 50 of version 1.6.0, which only went to TestFlight, asked with a
notification the device sent itself. The app withdraws one that is still
waiting the next time it opens.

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
  `pnpm --filter @fmc/web email-art` after changing a scene (add scene names to
  redraw only those). A new scene also goes in `EMAIL_ART` in the templates and
  in `apps/web/src/lib/api.ts`, which is what Email Management offers.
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
