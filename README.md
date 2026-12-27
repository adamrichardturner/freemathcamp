# FreeMathCamp

![The Foundations course on FreeMathCamp, with Number Sense & Arithmetic open and each lesson marked by progress.](preview.png)

FreeMathCamp is a free online maths course for everything a learner needs before calculus. The first course, **Foundations**, is a connected path of 95 lessons across 15 units, from place value to a first look at limits.

Each lesson explains an idea, shows it, and then practises it. Problems are generated for the person in front of the screen. Difficulty moves with them, and reviews return before an idea fades.

It is live at [freemathcamp.app](https://freemathcamp.app). There is no paywall and no advertising. An account saves progress and builds a personal plan.

## Who it is for

Foundations starts from the basics and does not assume earlier study. It suits:

- students getting ready for calculus
- adults returning to maths
- anyone filling gaps before algebra, physics, data science or programming

Anyone can read the lessons; an account adds practice, progress and a daily plan. Learners choose how to move through the course:

- **Path mode** (the default): lessons open in order, each one unlocking when a practice session on the one before it is finished.
- **Audit mode**: every lesson is open, in any order.

The mode can be switched on the course page or in Settings, with a confirmation step. Either way, each lesson lists the earlier lessons it builds on. A short welcome tour introduces the course once the email is confirmed, each step beside a real screenshot of the page it describes (lessons and practice, the daily plan, the course modes and the leagues), and can be replayed from the account menu. Its pictures are captured from the running app: `apps/web/scripts/capture-onboarding.mjs` for the site, `apps/mobile/store/capture/tour-images.py` for the iOS app.

## The Foundations course

Fifteen units, taught in order and linked by the ideas they share. The last one bridges straight into calculus.

| | Unit | Lessons |
| --- | --- | --- |
| 1 | Number Sense & Arithmetic | 8 |
| 2 | Integers & Negative Numbers | 4 |
| 3 | Fractions | 7 |
| 4 | Decimals & Percentages | 5 |
| 5 | Ratios & Proportions | 3 |
| 6 | Exponents & Roots | 7 |
| 7 | Algebra Foundations | 11 |
| 8 | Graphs & Linear Equations | 5 |
| 9 | Functions | 8 |
| 10 | Polynomials, Quadratics & Rational Functions | 12 |
| 11 | Exponentials & Logarithms | 5 |
| 12 | Geometry | 8 |
| 13 | Trigonometry | 6 |
| 14 | Sequences & Series | 4 |
| 15 | Ready for Calculus | 2 |

The course map shows where each lesson sits: not started, learning, needs work, review due, or mastered, and in Path mode, which lessons are still locked. A prerequisite map draws the whole graph, so a topic’s dependencies are visible at a glance.

## How learning works

A session is short and specific. Learn mode is six problems, a review is five, and a challenge set is eight. There are three difficulty levels.

**The level moves during the session.** Two clean solves in a row step the difficulty up. A heavy struggle steps it back. Challenge sets always begin gently.

**Struggle is measured, not guessed.** A wrong answer weighs most, then time against a baseline for that problem, then hints. Revealing the solution counts as a full struggle. These combine so no single factor can dominate the score.

**Mastery is a probability.** Bayesian knowledge tracing updates the chance that the idea has been learned, with a forgetting curve whose stability is the current review interval. Well-spaced topics fade slowly. Harder problems count as stronger evidence.

**Reviews follow a spaced schedule** in the style of SM-2. A solid session stretches the interval. A poor one brings the topic back the next day. Intervals are capped at 180 days.

After each session the home page rebuilds four queues, then interleaves them into a plan for the day:

- **Review** — topics that are due.
- **Strengthen** — topics with a high struggle score, plus weak prerequisites worth a short brush-up.
- **New** — lessons not yet started (in Path mode, only unlocked ones), ranked by how ready the prerequisites are and how much later material they unlock.
- **Keep going** — lessons already in progress.

The plan is sized to a daily goal (ten problems by default, adjustable in settings): it holds just enough sessions to reach it, and once the goal is met it says the day is done and adds nothing more. Anything beyond that waits under **Upcoming**, for learners who want to keep going. A streak sits alongside.

## What a lesson contains

Lessons are read on the page. They are not videos.

- Explanations with typeset mathematics (KaTeX), named rules, callouts and step-through worked examples.
- Animated diagrams and interactive explorers for slope, lines, parabolas, transformations, the unit circle, systems of equations, Pythagoras and more.
- Unlimited practice. Each problem is produced from a seed. The API regenerates that same problem to mark the answer, so a score cannot be submitted from the browser. Each problem also carries a check, so an app or an open page that is behind on a lesson's questions shows the API's problem in place of its own.
- Questions never show their own answer. A diagram that would give it away, such as a completed area model or a graph of the roots, appears with the worked solution once the problem is answered. A test checks every lesson for this.
- Answers can be typed as fractions, decimals, roots, `pi`, `e`, `ln(…)` or `log(…)`, and multiple solutions as a comma-separated list.
- Hints, and the option to reveal a solution when you are stuck.

## Articles

[freemathcamp.app/articles](https://freemathcamp.app/articles) holds 67 longer explainers, one question per article, grouped into 12 categories that follow the course. They use the same blocks as the lessons (visuals, explorers and step-through examples), plus animated derivations, Pascal's triangle and a secant-to-tangent explorer.

- The first mention of each concept in a lesson links to its article. Hovering shows a preview card with a short definition and summary, and an icon opens the article in a new tab.
- Each lesson has a scrolling Suggested reading list: the articles written for it, then every concept its copy mentions.
- Articles live in `packages/curriculum/src/articles`, behind their own entry point (`@fmc/curriculum/articles`) so lesson pages never ship article text. Each one lists the terms that link to it, the lessons it supports and related reading; a test checks every link, term and lesson id.
- Pages carry Article, FAQ and breadcrumb structured data, a share image each, and appear in the sitemap and `llms.txt`.

## Progress, account and settings

The progress page fills in once practice begins: an activity heatmap, first-try accuracy, time spent, hints and reveals, mastery by unit, a difficulty breakdown, and a view of strengths and weak spots.

Accounts support email and password, with email verification, and optional Google sign-in. The iOS app adds Sign in with Apple. Settings cover profile, course mode (Path or Audit), daily goal, light, dark and system appearance, notifications, password, active sessions, a data export, resetting progress, and deleting the account. The email address is shown with its verification status; it cannot yet be changed from Settings.

**Leagues** add optional, friendly competition. Every account has a unique username (asked for at sign-up, or after sign-in for older accounts), and it is the only thing other learners see. Everyone is in by default and can leave from the welcome tour, the Dashboard, the leagues page or Settings. Learners in the leagues join a weekly table of up to 30 at their tier (Bronze, Silver, Gold, Platinum, Diamond, Obsidian). Solving problems earns XP, weighted by difficulty and first-try accuracy; at the end of the week the top of each table moves up and the bottom moves down. See [docs/leagues.md](docs/leagues.md).

An admin panel at `/admin` shows sign-ups, active learners, practice volume and accuracy, sign-in methods, course progress and per-lesson statistics, and manages accounts: search, details, setting or resetting a password, resetting progress and deleting an account. Only the confirmed `hello@adamrichardturner.dev` account can use it; every `/api/admin` route checks this on the server, and the web app only hides the link for everyone else.

A notification centre (behind the avatar) collects account notices, milestones and practice reminders. Notifications can be kept or dismissed. The API delivers them itself, by Web Push, APNs for the coming iOS app, and email for security notices and re-engagement reminders, with no Firebase. See [docs/notifications.md](docs/notifications.md).

## Stack

| Area | Choice |
| --- | --- |
| Monorepo | pnpm workspaces, TypeScript throughout |
| Curriculum | `packages/curriculum` — lessons, seeded generators, answer checking and the prerequisite graph, shared by the API and the web app |
| API | Node, Express 5, Effect 3, Kysely, Postgres 17, Argon2id, Web Push (VAPID) and APNs, Resend, Vitest |
| Web | Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, shadcn/ui (Base UI), TanStack Query, Motion, KaTeX, Mafs, Recharts, React Flow |
| iOS | Expo SDK 58, React Native 0.88, Expo Router (native tabs), Expo DOM components for lessons (reusing the web's visuals), `@expo/ui` (SwiftUI), Sign in with Apple and Google, APNs |

```
apps/
  api/                 Express + Effect API
    src/domain/          learning engine (pure) and errors
    src/application/     use cases and repository ports
    src/infrastructure/  Postgres, migrations, security, email, push, Google OAuth
    src/http/            Express adapters, validation, middleware
  web/                 Next.js app
  mobile/              Expo app for iOS (see apps/mobile/README.md)
packages/
  curriculum/          Foundations content and generators
```

The engine itself has no I/O. Signals, mastery, scheduling, difficulty and recommendations are pure functions, covered by unit tests. Curriculum generators are fuzz-tested. API tests run against Postgres.

## Getting started

You need Node 22 or newer, pnpm 10, and Docker.

```bash
pnpm install
pnpm setup   # writes .env files with generated secrets and push keys, starts Postgres, runs migrations
pnpm dev     # API on :4100, web on :3000
```

Open http://localhost:3000. The web app proxies `/api/*` to the API, so cookies stay first-party.

`pnpm setup` leaves existing env files alone. Keep a copy of `.env` and `.env.production` before you replace them.

### Google sign-in

Optional. In Google Cloud Console, create an OAuth client of type *Web application* with this redirect URI:

```
${WEB_ORIGIN}/api/auth/google/callback
```

In production that is `https://freemathcamp.app/api/auth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The “Continue with Google” button appears once both are set.

## Docker

**Development.** `pnpm db:up` starts Postgres on its own. `pnpm dev:docker` also runs the API in a hot-reloading container.

**Production.** `pnpm docker:prod` starts Postgres on a private network, runs migrations as a one-shot job, then starts read-only, non-root containers for the API (`127.0.0.1:4100`) and the web app (`127.0.0.1:4005`). Put a TLS-terminating proxy in front of them.

## Deployment

Pushes to `main` deploy the two halves separately.

**Web, on Vercel.** The Vercel project `freemathcamp` uses `apps/web` as its root and serves [freemathcamp.app](https://freemathcamp.app). `www` redirects to the apex. `deploy/vercel-ignore.sh` skips a build unless `apps/web`, `packages/curriculum` or the lockfile changed.

Set `API_URL=https://api.freemathcamp.app` and `PROXY_SECRET`.

**Web, on the VPS as well.** The site is moving off Vercel. Until DNS for the apex and `www` points at the VPS, Vercel still serves visitors and the container below runs beside it. `.github/workflows/deploy-web.yml` runs when a push touches `apps/web`, `packages/curriculum`, the lockfile, `docker-compose.prod.yml` or `deploy/vps-web.sh`.

1. Typecheck, lint and run the curriculum tests.
2. Build the image from `apps/web/Dockerfile` on an arm64 runner (the VPS is arm64 and has too little memory to spare for a Next.js build), start it and request a few pages.
3. Send the image to the VPS over SSH (`docker save` into `docker load`; no registry), update `/var/www/freemathcamp` to `origin/main`, and run `deploy/vps-web.sh <commit>`.
4. The script points `freemathcamp-web:latest` at that image and swaps the `web` container once the new one is healthy. It listens on `127.0.0.1:4005` and reaches the API over the private Docker network (`API_URL=http://api:4100`), with `PROXY_SECRET` from the server's `.env`.

The three newest images stay on the server. To go back to one, run `sh deploy/vps-web.sh <commit>` in `/var/www/freemathcamp` (`docker images freemathcamp-web` lists them).

The container has a read-only filesystem, no Linux capabilities, and memory, CPU and process limits. A self-hosted Next.js server has no platform firewall in front of it, so keep `next` on a patched release.

Nginx terminates TLS for `freemathcamp.app` and `www`, proxies to the container and caches optimised images (the container cannot, with nowhere to write). See `deploy/nginx/freemathcamp.app`, which also says how to issue the certificate before DNS moves.

**API and Postgres, on the VPS.** `.github/workflows/deploy-api.yml` runs when a push touches `apps/api`, `packages/curriculum`, the lockfile, `docker-compose.prod.yml` or `deploy/vps.sh`.

1. Typecheck, migrate and run the tests against a Postgres service container.
2. SSH to the VPS (secret `VPS_SSH_KEY`, host key pinned), update `/var/www/freemathcamp` to `origin/main`, and run `deploy/vps.sh`.
3. The script builds the image, starts Postgres, runs migrations, and swaps the API container once it is healthy. The API listens on `127.0.0.1:4003`. Postgres is not published.

Nginx terminates TLS for `api.freemathcamp.app` (certbot) and proxies to the API. See `deploy/nginx/api.freemathcamp.app`. Server secrets live in `/var/www/freemathcamp/.env`, taken from `.env.production`. That includes `RESEND_API_KEY` for email and the VAPID keys for browser push; add VAPID keys to an existing env file with `node scripts/vapid-keys.mjs <file>`. The API also runs the background workers there: push and email delivery, and the daily reminder sweep.

The browser only talks to `freemathcamp.app`. Next.js forwards `/api/*` to the API, signed with `PROXY_SECRET` and carrying the visitor’s IP. The API trusts that IP when the signature matches, so rate limits apply per learner. `PROXY_SECRET` must be the same for the web app (on Vercel, and in the VPS's `.env` for the container) and the API.

DNS for `freemathcamp.app` is on Cloudflare, with every record set to DNS-only: `api` points at the VPS, and the apex and `www` point at Vercel.

## Versions and changelogs

Each app and the curriculum package has its own version and its own changelog:

| Package | Version in | Changelog |
| --- | --- | --- |
| Website (`@fmc/web`) | `apps/web/package.json` | [apps/web/CHANGELOG.md](apps/web/CHANGELOG.md) |
| iOS app (`@fmc/mobile`) | `apps/mobile/package.json`, which is also the App Store version | [apps/mobile/CHANGELOG.md](apps/mobile/CHANGELOG.md) |
| API (`@fmc/api`) | `apps/api/package.json` | [apps/api/CHANGELOG.md](apps/api/CHANGELOG.md) |
| Curriculum (`@fmc/curriculum`) | `packages/curriculum/package.json` | [packages/curriculum/CHANGELOG.md](packages/curriculum/CHANGELOG.md) |

[Changesets](https://github.com/changesets/changesets) keeps them up to date:

1. A pull request adds a file under `.changeset/` naming the packages it changes, a patch, minor or major bump for each, and a line for the changelog. Run `pnpm changeset` to write one. The `Changeset` check fails a pull request that changes a package without one.
2. When the pull request merges, `.github/workflows/release.yml` bumps the versions, adds the line to each changelog with a link to the pull request, commits that to `main` as "Version packages", and tags each new version (for example `@fmc/mobile@1.1.0`).

The TestFlight build that the same merge starts applies the bump before building, so the binary carries the new version. `.changeset/README.md` explains how to choose the bump.

## Scripts

Run these from the repository root.

| Command | What it does |
| --- | --- |
| `pnpm setup` | First run: create any missing env files, start Postgres, migrate |
| `pnpm dev` | API and web in watch mode |
| `pnpm dev:full` | Start Postgres, migrate, then run `pnpm dev` |
| `pnpm dev:api` / `pnpm dev:web` | Run one side only |
| `pnpm ios` / `pnpm dev:mobile` | Build and run the iOS app in the simulator / start Metro for it |
| `pnpm build:ios` / `pnpm submit:ios` | Build the App Store `.ipa` locally / upload it to App Store Connect (see `apps/mobile/README.md`) |
| `pnpm build` | Production builds of the API and the web app |
| `pnpm start` | Run the production builds (`start:api` / `start:web` for one side) |
| `pnpm check` | Typecheck, lint and test |
| `pnpm test` | Curriculum fuzz tests, engine unit tests, API integration tests (needs the database) |
| `pnpm test:engine` / `pnpm test:curriculum` | Fast subsets that do not need a database |
| `pnpm db:up` / `pnpm db:down` | Start (and wait for) or stop the dev Postgres |
| `pnpm db:migrate` / `pnpm db:rollback` | Apply or revert migrations |
| `pnpm db:psql` | Open a psql shell on the dev database |
| `pnpm db:reset` | Delete the dev database volume, recreate it and migrate |
| `pnpm dev:docker` / `pnpm dev:docker:down` | Postgres plus a hot-reloading API in Docker. Ctrl+C stops the stack; `down` removes the containers and keeps the data |
| `pnpm docker:prod` | Build and start the production stack, using `.env.production` |
| `pnpm docker:prod:logs` / `pnpm docker:prod:down` | Follow API logs, or stop the production stack |
| `pnpm changeset` | Describe a change for the changelog and choose its version bump |
| `pnpm clean` | Remove build output |

## Security

- Passwords are hashed with Argon2id at OWASP parameters. Login compares in constant time.
- Session tokens are 256-bit random values. Only the SHA-256 is stored. Cookies are `HttpOnly` and `SameSite=Lax`, and use the `__Host-` prefix with `Secure` in production. Expiry slides forward with use.
- State-changing requests must come from the web origin and carry JSON. The one exception is the one-click unsubscribe link in reminder emails, which mail apps call directly; its random token is the credential, and it can only turn reminder emails off.
- Rate limits apply globally, with stricter per-IP and per-email limits on authentication. Responses use Helmet headers, schema-validated input, and no-store caching.
- Google OAuth uses state and PKCE and requires an email Google has verified. It links to an existing account with that address, and the owner is told by email and notification. An unverified password account with the same address is reclaimed: its password is cleared and its sessions are ended.
- Push endpoints are accepted only from the browsers’ own push services, so the API can’t be pointed at arbitrary URLs.
