// Makes sure the next build's version is one App Store Connect will accept.
//
// Apple closes a version to new builds once it is approved, so a build must carry
// a higher version than the one on the App Store. This reads the live version from
// Apple's public lookup and, when the version in package.json is not already ahead
// of it, writes the next patch version there (live 1.0.1 → 1.0.2). app.config.ts
// reads that field.
//
// Changesets bumps the same field whenever a pull request with a @fmc/mobile
// changeset merges (see .changeset/README.md), so this is a safety net for builds
// made when nothing has bumped it since the last App Store release.
//
// Run before every App Store build (CI and the build:ios scripts do). EAS uploads
// the working tree, so the change reaches the build without being committed.
import { readFileSync, writeFileSync } from "node:fs";

const APP_STORE_ID = "6829382170";
const VERSION_FILE = new URL("../package.json", import.meta.url);

const parse = (version) => {
  if (!/^\d+(\.\d+){0,2}$/.test(version)) throw new Error(`Not a version Apple accepts (up to three numbers): "${version}"`);
  const parts = version.split(".").map(Number);
  while (parts.length < 3) parts.push(0);
  return parts;
};

/** Negative when a is the lower version, positive when it is the higher one. */
const compare = (a, b) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

/** The version on the App Store, or null when the app has never been released. */
async function liveVersion() {
  // The timestamp keeps Apple's CDN from answering with a copy from before the last release.
  const url = `https://itunes.apple.com/lookup?id=${APP_STORE_ID}&t=${Date.now()}`;
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { results } = await response.json();
      return results?.[0]?.version ?? null;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  // Building anyway could spend a whole build on a version Apple then rejects.
  throw new Error(`Could not read the App Store version: ${lastError?.message ?? lastError}`);
}

const file = JSON.parse(readFileSync(VERSION_FILE, "utf8"));
const floor = parse(file.version);
const live = await liveVersion();

let next = floor;
if (live === null) {
  console.log(`Nothing on the App Store yet; keeping ${file.version}.`);
} else if (compare(floor, parse(live)) > 0) {
  console.log(`App Store has ${live}; package.json is already ahead at ${file.version}.`);
} else {
  const [major, minor, patch] = parse(live);
  next = [major, minor, patch + 1];
  console.log(`App Store has ${live}, which is closed to new builds; building ${next.join(".")} instead of ${file.version}.`);
}

const version = next.join(".");
if (version !== file.version) writeFileSync(VERSION_FILE, `${JSON.stringify({ ...file, version }, null, 2)}\n`);
console.log(`Version: ${version}`);
