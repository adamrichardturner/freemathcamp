#!/bin/sh
# Vercel "Ignored Build Step" for the web project (root directory apps/web).
# Exit 0 skips the build, exit 1 builds. The web app also depends on the
# shared curriculum package and the lockfile.
set -eu

if [ -z "${VERCEL_GIT_PREVIOUS_SHA:-}" ]; then
  exit 1
fi

changed() {
  ! git diff --quiet "$VERCEL_GIT_PREVIOUS_SHA" "$VERCEL_GIT_COMMIT_SHA" -- "$@"
}

# A release commit only bumps "version" in the package.json files and adds to the
# changelogs (see .changeset/README.md). Neither changes what gets built.
if changed . ../../packages/curriculum ../../pnpm-lock.yaml ../../deploy/vercel-ignore.sh \
  ':(exclude)CHANGELOG.md' ':(exclude)../../packages/curriculum/CHANGELOG.md' \
  ':(exclude)package.json' ':(exclude)../../packages/curriculum/package.json'; then
  exit 1
fi

# The package.json files count when anything other than the version line changed.
if git diff -U0 "$VERCEL_GIT_PREVIOUS_SHA" "$VERCEL_GIT_COMMIT_SHA" -- package.json ../../packages/curriculum/package.json |
  grep -E '^[+-][^+-]' | grep -qvE '^[+-][[:space:]]*"version":'; then
  exit 1
fi

exit 0
