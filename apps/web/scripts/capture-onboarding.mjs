#!/usr/bin/env node
/**
 * Captures the welcome tour's screenshots from the running web app, signed in as
 * the local screenshot learner (apps/api/scripts/seed-screenshot-learner.ts):
 * each step's page at a desktop and a phone width, in light and dark, saved to
 * public/onboarding/<desktop|mobile>/<step>-<light|dark>.webp.
 *
 *   BASE=http://localhost:3000 SHOTS_PASSWORD=… node scripts/capture-onboarding.mjs
 *
 * Needs Google Chrome (driven headless over the DevTools protocol, so there's
 * nothing to install) and the web app and API running against the seeded
 * database. OUT=<dir> writes somewhere else; ONLY="plan leagues" retakes a few.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
const EMAIL = process.env.SHOTS_EMAIL ?? "shots@freemathcamp.test";
const PASSWORD = process.env.SHOTS_PASSWORD;
const OUT = resolve(process.env.OUT ?? join(here, "../public/onboarding"));
const ONLY = (process.env.ONLY ?? "").split(/\s+/).filter(Boolean);
if (!PASSWORD) throw new Error("Set SHOTS_PASSWORD to the seeded learner's password.");

/**
 * One page per step of the tour (the names match STEPS in
 * src/components/app/onboarding.tsx). `anchor` scrolls a heading to the top of
 * the shot, so it opens on the part of the page the step talks about.
 */
const STEPS = [
  { name: "lesson", path: "/courses/foundations/equivalent-fractions" },
  { name: "plan", path: "/learn" },
  { name: "path", path: "/courses/foundations", anchor: { desktop: "How do you want to take this course?", mobile: "How do you want to take this course?" } },
  { name: "leagues", path: "/leagues" },
  { name: "updates", path: "/settings", anchor: { desktop: "Notifications", mobile: "Notifications" } },
];

/**
 * The tour shows the top-left of each shot in a small window, so the pages are
 * captured narrow (but still in their desktop layout) to keep the text readable.
 */
const SIZES = {
  desktop: { width: 920, height: 700, scale: 2, mobile: false, quality: 82 },
  mobile: { width: 390, height: 700, scale: 3, mobile: true, quality: 80 },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "fmc-shots-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  try {
    const portFile = join(profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
    const port = readFileSync(portFile, "utf8").split("\n")[0];
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const goto = async (url) => {
      const loaded = cdp.once("Page.loadEventFired");
      await cdp.send("Page.navigate", { url });
      await loaded;
    };
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };

    // Sign in through the site's own origin, as the sign-in form does.
    await goto(`${BASE}/login`);
    const status = await evaluate(
      `fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(${JSON.stringify({ email: EMAIL, password: PASSWORD })}) }).then((r) => r.status)`,
    );
    if (status !== 200) throw new Error(`Sign-in failed (${status}). Is the seeded learner in this database?`);

    for (const [sizeName, size] of Object.entries(SIZES)) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: size.mobile });
      if (size.mobile) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      for (const theme of ["light", "dark"]) {
        await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] });
        await evaluate(`localStorage.setItem("theme", ${JSON.stringify(theme)})`);
        for (const step of STEPS) {
          if (ONLY.length && !ONLY.includes(step.name)) continue;
          await goto(BASE + step.path);
          // Data arrives after the page does (and the dev server compiles a page on its first visit).
          await evaluate(`document.fonts.ready.then(() => true)`);
          for (let i = 0; i < 60; i++) {
            await sleep(250);
            if (await evaluate(`!document.querySelector('[data-slot="skeleton"], .animate-pulse') && document.querySelector("main") !== null`)) break;
          }
          await evaluate(`(() => {
            const style = document.createElement("style");
            style.textContent = "nextjs-portal, [data-sonner-toaster] { display: none !important } *, *::before, *::after { caret-color: transparent !important }";
            document.head.append(style);
            const text = ${JSON.stringify(step.anchor?.[sizeName] ?? null)};
            if (!text) return window.scrollTo(0, 0);
            const el = [...document.querySelectorAll("h1, h2, h3, p, span, div")].find((e) => e.childElementCount === 0 && e.textContent.trim() === text);
            if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - ${size.mobile ? 96 : 110});
          })()`);
          await sleep(1200);
          const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
          const file = join(OUT, sizeName, `${step.name}-${theme}.webp`);
          mkdirSync(dirname(file), { recursive: true });
          await sharp(Buffer.from(data, "base64")).webp({ quality: size.quality, effort: 6 }).toFile(file);
          console.log(file.replace(`${OUT}/`, ""));
        }
      }
    }
    cdp.close();
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

/** A minimal DevTools-protocol client over Node's built-in WebSocket. */
function connect(url) {
  return new Promise((ok, fail) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const waiting = new Map();
    ws.onerror = () => fail(new Error("Couldn't reach Chrome's DevTools port."));
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.fail(new Error(msg.error.message));
        else p.ok(msg.result);
      } else if (waiting.has(msg.method)) {
        waiting.get(msg.method)(msg.params);
        waiting.delete(msg.method);
      }
    };
    ws.onopen = () =>
      ok({
        send: (method, params = {}) =>
          new Promise((ok, fail) => {
            pending.set(++id, { ok, fail });
            ws.send(JSON.stringify({ id, method, params }));
          }),
        once: (method) => new Promise((ok) => waiting.set(method, ok)),
        close: () => ws.close(),
      });
  });
}

await main();
