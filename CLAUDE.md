# FreeMathCamp

## Every pull request needs a changeset

Versions and changelogs are automatic, driven by Changesets. Before opening a pull
request that changes anything under `apps/` or `packages/`, add a file
`.changeset/<short-name>.md`:

```md
---
"@fmc/web": minor
"@fmc/api": patch
---

Add weekly leagues to the progress page.
```

- List each package the change touches: `@fmc/web`, `@fmc/mobile`, `@fmc/api`, `@fmc/curriculum`. The three apps get a patch bump automatically whenever `@fmc/curriculum` is bumped, so list them alongside it only for a bigger bump or their own changelog line.
- `patch` for fixes, copy, refactors and dependency updates; `minor` for something new that breaks nothing; `major` for a breaking change (an API response or route older apps cannot use, a removed feature, a redesign).
- The text becomes the changelog line. Write one or two plain sentences about what changed for the learner or the client, not how the code changed.
- A pull request that touches no package (CI, docs, tooling) needs none; if the Changeset check asks anyway, add one with an empty front matter (`---` / `---`) and no text.
- Never edit `version` in a `package.json` or a `CHANGELOG.md` by hand. The Release workflow does both when the pull request merges.

`@fmc/mobile`'s version is the App Store version, so every bump there starts a new version in App Store Connect. Leave `@fmc/mobile` out of a changeset when the iOS app's own code does not change.

Details: `.changeset/README.md`.
