// Draws the header illustrations for FreeMathCamp's emails and rasterises them to
// public/email/*.png (email clients don't render SVG). Every scene shares one
// backdrop (the brand gradient, graph paper and a curve) so the set reads as a family.
// Run with `pnpm --filter @fmc/web email-art` after changing a scene.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const W = 1200;
const H = 440;
/** Twice the card's 16px corner, so the art follows the card's top edge. */
const R = 32;

const INDIGO = "#5b4be0";
const ROSE = "#d9547a";
const NAVY = "#1b1d4d";
const AMBER = "#ffc857";
const MINT = "#3ddc97";

const backdrop = ({ from, to, glow = "#ffffff" }) => `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${glow}" stop-opacity="0.34"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
    <clipPath id="card"><path d="M0 ${H} V${R} Q0 0 ${R} 0 H${W - R} Q${W} 0 ${W} ${R} V${H} Z"/></clipPath>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0b0a2a" flood-opacity="0.28"/></filter>
  </defs>
  <g clip-path="url(#card)">
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <g stroke="#ffffff" stroke-opacity="0.07" stroke-width="2">
      ${Array.from({ length: 29 }, (_, i) => `<path d="M${(i + 1) * 40} 0 V${H}"/>`).join("")}
      ${Array.from({ length: 10 }, (_, i) => `<path d="M0 ${(i + 1) * 40} H${W}"/>`).join("")}
    </g>
    <ellipse cx="600" cy="220" rx="430" ry="300" fill="url(#glow)"/>
    <path d="M-20 330 C 160 330, 220 110, 400 110 S 640 330, 820 330 S 1060 110, 1240 110" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="5" stroke-linecap="round"/>
    <g fill="#ffffff" fill-opacity="0.2" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="56">
      <text x="84" y="118" transform="rotate(-12 84 118)">π</text>
      <text x="176" y="362" transform="rotate(8 176 362)">√x</text>
      <text x="1010" y="104" transform="rotate(10 1010 104)">x²</text>
      <text x="1060" y="350" transform="rotate(-8 1060 350)">∑</text>
      <text x="930" y="392" font-size="40">+</text>
      <text x="262" y="86" font-size="40">÷</text>
    </g>
`;

const sparkle = (x, y, s = 1, fill = "#ffffff", opacity = 0.9) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -18 C2 -6 6 -2 18 0 C6 2 2 6 0 18 C-2 6 -6 2 -18 0 C-6 -2 -2 -6 0 -18Z" fill="${fill}" fill-opacity="${opacity}"/>`;

const scenes = {
  // An opened letter with a tick: confirm your email.
  verify: {
    colors: { from: INDIGO, to: ROSE },
    art: `
      <g transform="translate(600 228)" filter="url(#shadow)">
        <rect x="-170" y="-104" width="340" height="216" rx="26" fill="#ffffff"/>
        <path d="M-170 -78 L-22 22 Q0 36 22 22 L170 -78" fill="none" stroke="#c9c5f7" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M-150 96 L-52 14 M150 96 L52 14" stroke="#e4e2fb" stroke-width="10" stroke-linecap="round"/>
      </g>
      <g transform="translate(752 318)" filter="url(#shadow)">
        <circle r="56" fill="${MINT}"/><circle r="56" fill="none" stroke="#ffffff" stroke-width="8"/>
        <path d="M-24 2 L-7 19 L26 -17" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(408, 112, 1.3)}${sparkle(826, 132, 0.8)}${sparkle(372, 326, 0.7, AMBER, 1)}`,
  },

  // A padlock and its key: reset your password.
  reset: {
    colors: { from: NAVY, to: INDIGO },
    art: `
      <g transform="translate(548 236)" filter="url(#shadow)">
        <path d="M-56 -30 V-74 A56 56 0 0 1 56 -74 V-30" fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round"/>
        <rect x="-100" y="-34" width="200" height="160" rx="30" fill="#ffffff"/>
        <circle cy="30" r="22" fill="${INDIGO}"/><rect x="-9" y="36" width="18" height="46" rx="9" fill="${INDIGO}"/>
      </g>
      <g transform="translate(748 252) rotate(-38)" filter="url(#shadow)">
        <circle r="44" fill="none" stroke="${AMBER}" stroke-width="22"/>
        <path d="M44 0 H168 M120 0 V34 M156 0 V26" fill="none" stroke="${AMBER}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(398, 128, 1.2)}${sparkle(846, 108, 0.9)}${sparkle(410, 330, 0.7, AMBER, 1)}`,
  },

  // A shield with a tick: security notices.
  security: {
    colors: { from: NAVY, to: "#4a43d6" },
    art: `
      <g transform="translate(600 220)" fill="none" stroke="#ffffff">
        <circle r="150" stroke-opacity="0.22" stroke-width="4"/><circle r="198" stroke-opacity="0.12" stroke-width="4"/>
      </g>
      <g transform="translate(600 224)" filter="url(#shadow)">
        <path d="M0 -128 L104 -88 V-6 C104 62 58 108 0 132 C-58 108 -104 62 -104 -6 V-88 Z" fill="#ffffff"/>
        <path d="M0 -92 L72 -64 V-6 C72 44 40 78 0 96 C-40 78 -72 44 -72 -6 V-64 Z" fill="#edebff"/>
        <path d="M-36 0 L-10 26 L40 -28" fill="none" stroke="${INDIGO}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(410, 120, 1.1)}${sparkle(800, 330, 0.9)}${sparkle(820, 110, 0.7, MINT, 1)}`,
  },

  // A tent at the trailhead with a flag: the first lesson is ready.
  start: {
    colors: { from: INDIGO, to: ROSE },
    art: `
      <circle cx="880" cy="118" r="46" fill="${AMBER}"/>
      <path d="M0 ${H} V352 Q300 286 600 330 T1200 318 V${H}Z" fill="#2a2470" fill-opacity="0.55"/>
      <path d="M0 ${H} V392 Q320 342 640 376 T1200 368 V${H}Z" fill="#1d1a55" fill-opacity="0.7"/>
      <path d="M250 430 C 330 400, 380 392, 470 378" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 20"/>
      <g transform="translate(600 352)" filter="url(#shadow)">
        <path d="M0 -206 L156 0 H-156 Z" fill="#ffffff"/>
        <path d="M0 -206 L156 0 H52 Z" fill="#e3e0fb"/>
        <path d="M0 -112 L44 0 H-44 Z" fill="${INDIGO}"/>
        <path d="M0 -206 V-262" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/>
        <path d="M4 -262 L62 -244 L4 -224 Z" fill="${AMBER}"/>
      </g>
      <g transform="translate(868 372)"><rect x="-8" y="-20" width="16" height="34" rx="4" fill="#1d1a55"/><path d="M0 -112 L44 -16 H-44 Z" fill="#2f2a80"/><path d="M0 -80 L36 -4 H-36 Z" fill="#2f2a80"/></g>
      <g transform="translate(348 382) scale(0.8)"><rect x="-8" y="-20" width="16" height="34" rx="4" fill="#1d1a55"/><path d="M0 -112 L44 -16 H-44 Z" fill="#2f2a80"/><path d="M0 -80 L36 -4 H-36 Z" fill="#2f2a80"/></g>
      ${sparkle(420, 120, 1.1)}${sparkle(742, 96, 0.7)}${sparkle(300, 214, 0.6)}`,
  },

  // A campfire under the stars: come back to the course.
  comeback: {
    colors: { from: "#17163f", to: "#5a3aa8", glow: "#ff9d5c" },
    art: `
      <path d="M0 ${H} V318 L190 196 L330 300 L470 214 L640 330 L800 232 L980 318 L1090 252 L1200 310 V${H}Z" fill="#100f33" fill-opacity="0.6"/>
      <path d="M0 ${H} V396 Q600 352 1200 396 V${H}Z" fill="#0c0b29" fill-opacity="0.8"/>
      <ellipse cx="600" cy="372" rx="210" ry="26" fill="#ff9d5c" fill-opacity="0.28"/>
      <g transform="translate(600 300)" filter="url(#shadow)">
        <path d="M0 -150 C52 -92 84 -52 84 -4 A84 84 0 0 1 -84 -4 C-84 -44 -58 -62 -40 -96 C-28 -72 -14 -66 -8 -84 C-2 -104 -6 -128 0 -150Z" fill="#ff7847"/>
        <path d="M2 -84 C30 -52 48 -30 48 -2 A48 48 0 0 1 -48 -2 C-48 -24 -34 -36 -22 -54 C-14 -40 -4 -40 0 -52 C3 -62 0 -74 2 -84Z" fill="${AMBER}"/>
        <path d="M2 -40 C14 -26 22 -16 22 -2 A22 22 0 0 1 -22 -2 C-22 -14 -12 -22 2 -40Z" fill="#fff6d8"/>
      </g>
      <g transform="translate(600 362)" stroke-linecap="round" stroke-width="30">
        <path d="M-112 -14 L112 26" stroke="#8a5a3c"/><path d="M112 -14 L-112 26" stroke="#a66f48"/>
      </g>
      ${sparkle(250, 96, 1)}${sparkle(432, 132, 0.6)}${sparkle(790, 88, 0.8)}${sparkle(962, 150, 1.1)}${sparkle(1094, 84, 0.6)}${sparkle(138, 170, 0.6)}`,
  },

  // Rising bars with the logo's zigzag: the weekly summary.
  week: {
    colors: { from: "#3f37c9", to: ROSE },
    art: `
      <g transform="translate(600 364)" filter="url(#shadow)">
        ${[
          [-228, 84, 0.55],
          [-134, 132, 0.68],
          [-40, 108, 0.8],
          [54, 188, 0.92],
        ]
          .map(([x, h, o]) => `<rect x="${x}" y="${-h}" width="76" height="${h}" rx="16" fill="#ffffff" fill-opacity="${o}"/>`)
          .join("")}
        <rect x="148" y="-252" width="76" height="252" rx="16" fill="${AMBER}"/>
        <path d="M-260 0 H256" stroke="#ffffff" stroke-opacity="0.85" stroke-width="8" stroke-linecap="round"/>
      </g>
      <g transform="translate(600 364)" filter="url(#shadow)">
        <path d="M-190 -128 L-96 -176 L-2 -150 L92 -230 L186 -292" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="186" cy="-292" r="22" fill="#ffffff"/><circle cx="186" cy="-292" r="10" fill="${ROSE}"/>
      </g>
      ${sparkle(884, 84, 1.3, AMBER, 1)}${sparkle(332, 110, 1)}${sparkle(934, 220, 0.7)}`,
  },

  // Sunrise over the hills: a fresh start after a progress reset.
  fresh: {
    colors: { from: "#4a43d6", to: "#f08a6b", glow: "#ffe2a8" },
    art: `
      <g transform="translate(600 318)">
        <g stroke="${AMBER}" stroke-opacity="0.75" stroke-width="10" stroke-linecap="round">
          ${[-150, -120, -90, -60, -30].map((a) => `<path transform="rotate(${a + 90})" d="M0 -152 V-204"/>`).join("")}
        </g>
        <circle r="118" fill="${AMBER}"/><circle r="84" fill="#ffe08f"/>
      </g>
      <path d="M0 ${H} V330 L170 236 L330 322 L500 250 L640 320 L820 230 L1010 326 L1200 262 V${H}Z" fill="#3a3396"/>
      <path d="M0 ${H} V372 Q300 322 600 362 T1200 352 V${H}Z" fill="#241f66"/>
      <path d="M420 412 C 500 396, 560 392, 600 380" fill="none" stroke="#ffffff" stroke-opacity="0.7" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 20"/>
      ${sparkle(250, 110, 1)}${sparkle(950, 96, 0.8)}${sparkle(1060, 190, 0.6)}`,
  },
};

const out = new URL("../public/email/", import.meta.url);
mkdirSync(out, { recursive: true });

for (const [name, { colors, art }] of Object.entries(scenes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${backdrop(colors)}${art}</g></svg>`;
  const file = new URL(`${name}.png`, out).pathname;
  const { size } = await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 100, colors: 256, dither: 1, effort: 10 }).toFile(file);
  console.log(`✓ public/email/${name}.png (${W}×${H}, ${Math.round(size / 1024)} kB)`);
}
