# Changesets

Every pull request that changes an app or the curriculum package adds one file here.
It names the packages the change ships in, the size of the bump for each, and the
line that goes into the changelog.

```md
---
"@fmc/web": minor
"@fmc/api": patch
---

Add weekly leagues to the progress page.
```

Write one with `pnpm changeset`, or by hand as `.changeset/<any-name>.md`.

| Package | What it is | Changelog |
| --- | --- | --- |
| `@fmc/web` | The website | `apps/web/CHANGELOG.md` |
| `@fmc/mobile` | The iOS app (this is the App Store version) | `apps/mobile/CHANGELOG.md` |
| `@fmc/api` | The API | `apps/api/CHANGELOG.md` |
| `@fmc/curriculum` | Lessons and question generators | `packages/curriculum/CHANGELOG.md` |

Choosing the bump:

- **patch**: a fix, a copy change, a refactor, a dependency update.
- **minor**: something new a learner or a client can use, added without breaking anything.
- **major**: a breaking change. For the API, a response or route an older app can no longer use. For the apps, a redesign or a removed feature.

The website, the iOS app and the API all depend on `@fmc/curriculum`, so a curriculum
changeset gives each of them a patch bump and an "Updated dependencies" changelog line
without being listed. List an app next to `@fmc/curriculum` only when it deserves a
bigger bump or its own changelog line.

A pull request that touches no package (CI, docs, repo tooling) needs no changeset.
If the check still asks for one, run `pnpm changeset --empty`.

When the pull request merges, the Release workflow applies the changesets: it bumps
each `package.json`, writes the changelogs, deletes the files here, commits to `main`
and tags each new version (for example `@fmc/mobile@1.1.0`).
