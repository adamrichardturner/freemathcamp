// Draws the header illustrations for FreeMathCamp's emails and rasterises them to
// public/email/*.png (email clients don't render SVG). Every scene shares one
// backdrop (the brand gradient, graph paper and a curve) so the set reads as a family.
// Run with `pnpm --filter @fmc/web email-art` after changing a scene; name scenes
// to redraw only those (`pnpm --filter @fmc/web email-art news app`).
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

  // A phone showing who signed in, with a location pin: a new sign-in.
  signin: {
    colors: { from: NAVY, to: "#4a43d6" },
    art: `
      <g transform="translate(600 220)" fill="none" stroke="#ffffff">
        <circle r="168" stroke-opacity="0.2" stroke-width="4" stroke-dasharray="6 16"/><circle r="214" stroke-opacity="0.1" stroke-width="4"/>
      </g>
      <g transform="translate(572 226) rotate(-6)" filter="url(#shadow)">
        <rect x="-92" y="-160" width="184" height="320" rx="34" fill="#ffffff"/>
        <rect x="-74" y="-132" width="148" height="264" rx="18" fill="#edebff"/>
        <rect x="-26" y="-150" width="52" height="8" rx="4" fill="#c9c5f7"/>
        <circle cy="-46" r="34" fill="${INDIGO}"/>
        <path d="M-52 52 A52 46 0 0 1 52 52 V60 H-52 Z" fill="${INDIGO}"/>
        <rect x="-50" y="80" width="100" height="12" rx="6" fill="#c9c5f7"/><rect x="-34" y="102" width="68" height="12" rx="6" fill="#dcd9fa"/>
      </g>
      <g transform="translate(748 176)" filter="url(#shadow)">
        <path d="M0 78 C-44 26 -62 2 -62 -26 A62 62 0 0 1 62 -26 C62 2 44 26 0 78Z" fill="${AMBER}"/>
        <circle cy="-26" r="24" fill="#ffffff"/>
      </g>
      ${sparkle(394, 118, 1.1)}${sparkle(838, 330, 0.9)}${sparkle(420, 336, 0.7, MINT, 1)}`,
  },

  // Two links of a chain joined, with a tick: another way to sign in was connected.
  linked: {
    colors: { from: "#2a2a8f", to: "#7a4be0" },
    art: `
      <g transform="translate(600 226) rotate(-18)" filter="url(#shadow)" fill="none" stroke-linecap="round">
        <rect x="-236" y="-70" width="270" height="140" rx="70" stroke="#ffffff" stroke-width="40"/>
        <rect x="-34" y="-70" width="270" height="140" rx="70" stroke="${AMBER}" stroke-width="40"/>
        <path d="M-34 0 V-18 A52 52 0 0 1 14 -70" stroke="#ffffff" stroke-width="40"/>
      </g>
      <g transform="translate(804 318)" filter="url(#shadow)">
        <circle r="52" fill="${MINT}"/><circle r="52" fill="none" stroke="#ffffff" stroke-width="8"/>
        <path d="M-22 2 L-6 18 L24 -16" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(372, 112, 1.2)}${sparkle(852, 104, 0.9)}${sparkle(330, 330, 0.7, AMBER, 1)}`,
  },

  // A closed padlock with a tick: the password was changed.
  password: {
    colors: { from: NAVY, to: INDIGO },
    art: `
      <g transform="translate(600 220)" fill="none" stroke="#ffffff">
        <circle r="160" stroke-opacity="0.2" stroke-width="4"/><circle r="206" stroke-opacity="0.1" stroke-width="4"/>
      </g>
      <g transform="translate(600 240)" filter="url(#shadow)">
        <path d="M-58 -34 V-80 A58 58 0 0 1 58 -80 V-34" fill="none" stroke="#ffffff" stroke-width="28" stroke-linecap="round"/>
        <rect x="-108" y="-38" width="216" height="168" rx="32" fill="#ffffff"/>
        <g fill="${INDIGO}"><circle cx="-54" cy="46" r="13"/><circle cx="-18" cy="46" r="13"/><circle cx="18" cy="46" r="13"/><circle cx="54" cy="46" r="13"/></g>
      </g>
      <g transform="translate(726 330)" filter="url(#shadow)">
        <circle r="50" fill="${MINT}"/><circle r="50" fill="none" stroke="#ffffff" stroke-width="8"/>
        <path d="M-21 2 L-6 17 L23 -15" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(404, 124, 1.2)}${sparkle(826, 116, 0.9)}${sparkle(418, 334, 0.7, AMBER, 1)}`,
  },

  // A new key on a ring: a password was added to the account.
  key: {
    colors: { from: "#2c2a86", to: ROSE },
    art: `
      <g transform="translate(520 214)" fill="none" stroke="#ffffff" stroke-opacity="0.9" filter="url(#shadow)">
        <circle r="74" stroke-width="16"/>
      </g>
      <g transform="translate(560 262) rotate(28)" filter="url(#shadow)">
        <circle r="58" fill="none" stroke="${AMBER}" stroke-width="28"/>
        <path d="M58 0 H250 M190 0 V46 M236 0 V36" fill="none" stroke="${AMBER}" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g transform="translate(804 132)" filter="url(#shadow)">
        <circle r="46" fill="#ffffff"/>
        <path d="M-20 0 H20 M0 -20 V20" stroke="${INDIGO}" stroke-width="12" stroke-linecap="round"/>
      </g>
      ${sparkle(372, 110, 1.2)}${sparkle(898, 286, 0.9)}${sparkle(380, 344, 0.7, MINT, 1)}`,
  },

  // A lifebuoy around a padlock: support reset the password.
  support: {
    colors: { from: NAVY, to: "#3a57d6" },
    art: `
      <g transform="translate(600 222)" filter="url(#shadow)">
        <circle r="132" fill="none" stroke="#ffffff" stroke-width="64"/>
        <g fill="none" stroke="${ROSE}" stroke-width="64">
          ${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a + 45})" d="M-50.5 -122 A132 132 0 0 1 50.5 -122"/>`).join("")}
        </g>
      </g>
      <g transform="translate(600 232)" filter="url(#shadow)">
        <path d="M-26 -16 V-36 A26 26 0 0 1 26 -36 V-16" fill="none" stroke="${AMBER}" stroke-width="14" stroke-linecap="round"/>
        <rect x="-48" y="-20" width="96" height="76" rx="16" fill="${AMBER}"/>
        <circle cy="12" r="10" fill="${NAVY}"/><rect x="-4" y="14" width="8" height="22" rx="4" fill="${NAVY}"/>
      </g>
      ${sparkle(360, 116, 1.2)}${sparkle(846, 108, 0.9)}${sparkle(858, 332, 0.7, MINT, 1)}`,
  },

  // A laptop still signed in, a phone and a tablet signed out: other devices were signed out.
  devices: {
    colors: { from: NAVY, to: "#4a43d6" },
    art: `
      <g transform="translate(344 262)" filter="url(#shadow)" opacity="0.6">
        <rect x="-62" y="-108" width="124" height="216" rx="24" fill="#ffffff"/><rect x="-48" y="-86" width="96" height="172" rx="12" fill="#c9c5f7"/>
        <path d="M-20 -20 L20 20 M20 -20 L-20 20" stroke="#ffffff" stroke-width="12" stroke-linecap="round"/>
      </g>
      <g transform="translate(872 250)" filter="url(#shadow)" opacity="0.6">
        <rect x="-96" y="-124" width="192" height="248" rx="24" fill="#ffffff"/><rect x="-78" y="-104" width="156" height="208" rx="12" fill="#c9c5f7"/>
        <path d="M-24 -24 L24 24 M24 -24 L-24 24" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
      </g>
      <g transform="translate(600 236)" filter="url(#shadow)">
        <rect x="-168" y="-124" width="336" height="216" rx="20" fill="#ffffff"/>
        <rect x="-148" y="-104" width="296" height="176" rx="10" fill="#edebff"/>
        <path d="M-214 92 H214 L196 124 Q192 130 184 130 H-184 Q-192 130 -196 124 Z" fill="#ffffff"/>
        <rect x="-40" y="100" width="80" height="10" rx="5" fill="#c9c5f7"/>
        <circle cy="-16" r="50" fill="${MINT}"/>
        <path d="M-22 -14 L-6 2 L24 -32" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(470, 78, 1)}${sparkle(742, 66, 0.7)}${sparkle(1040, 96, 0.8, AMBER, 1)}`,
  },

  // A rosette with a star: a whole unit mastered.
  unit: {
    colors: { from: "#3f37c9", to: "#b24ad6", glow: "#ffe2a8" },
    art: `
      <g transform="translate(600 196)" filter="url(#shadow)">
        <path d="M-64 60 L-104 232 L-44 196 L-8 250 L20 70 Z" fill="${ROSE}"/>
        <path d="M64 60 L104 232 L44 196 L8 250 L-20 70 Z" fill="#f07a9c"/>
        <path d="${Array.from({ length: 24 }, (_, i) => {
          const a = (i * Math.PI) / 12;
          const r = i % 2 ? 122 : 138;
          return `${i ? "L" : "M"}${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
        }).join(" ")} Z" fill="${AMBER}"/>
        <circle r="98" fill="#ffffff"/>
        <path d="${Array.from({ length: 10 }, (_, i) => {
          const a = (i * Math.PI) / 5;
          const r = i % 2 ? 28 : 66;
          return `${i ? "L" : "M"}${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
        }).join(" ")} Z" fill="${INDIGO}" stroke="${INDIGO}" stroke-width="10" stroke-linejoin="round"/>
      </g>
      ${sparkle(360, 120, 1.4, AMBER, 1)}${sparkle(850, 96, 1.1)}${sparkle(894, 292, 0.8, AMBER, 1)}${sparkle(318, 300, 0.8)}`,
  },

  // A marked trail up a mountain to the flag on top: a share of the course mastered.
  summit: {
    colors: { from: "#3a34b8", to: "#e0668a", glow: "#ffe2a8" },
    art: `
      <circle cx="932" cy="112" r="44" fill="${AMBER}"/>
      <path d="M0 ${H} V360 L170 262 L300 340 L420 280 L520 ${H}Z" fill="#2a2470" fill-opacity="0.55"/>
      <path d="M1200 ${H} V330 L1050 246 L900 350 L800 ${H}Z" fill="#2a2470" fill-opacity="0.55"/>
      <g filter="url(#shadow)">
        <path d="M250 ${H} L600 92 L950 ${H} Z" fill="#ffffff"/>
        <path d="M600 92 L950 ${H} H700 L640 320 L690 250 L610 190 Z" fill="#e3e0fb"/>
        <path d="M600 92 L668 172 L630 164 L606 196 L578 160 L540 178 Z" fill="#c9c5f7"/>
      </g>
      <path d="M352 420 C 470 404, 560 380, 520 336 S 600 286, 650 262 S 560 208, 598 150" fill="none" stroke="${INDIGO}" stroke-width="8" stroke-linecap="round" stroke-dasharray="2 20"/>
      ${[
        [520, 336],
        [650, 262],
        [572, 200],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="${MINT}" stroke="#ffffff" stroke-width="6"/>`)
        .join("")}
      <g transform="translate(600 92)" filter="url(#shadow)">
        <path d="M0 4 V-74" stroke="${NAVY}" stroke-width="8" stroke-linecap="round"/>
        <path d="M4 -74 L78 -52 L4 -28 Z" fill="${AMBER}"/>
      </g>
      ${sparkle(310, 110, 1.1)}${sparkle(782, 90, 0.7)}${sparkle(1040, 220, 0.7)}`,
  },

  // A stack of solved problem cards and a pencil: a problems-solved milestone.
  problems: {
    colors: { from: "#3f37c9", to: ROSE },
    art: `
      <g transform="translate(566 226)">
        <g transform="rotate(-13)" filter="url(#shadow)"><rect x="-150" y="-112" width="300" height="224" rx="24" fill="#ffffff" fill-opacity="0.55"/></g>
        <g transform="rotate(-6)" filter="url(#shadow)"><rect x="-150" y="-112" width="300" height="224" rx="24" fill="#ffffff" fill-opacity="0.8"/></g>
        <g filter="url(#shadow)">
          <rect x="-150" y="-112" width="300" height="224" rx="24" fill="#ffffff"/>
          ${[-62, 0, 62]
            .map(
              (y, i) => `<circle cx="-104" cy="${y}" r="20" fill="${MINT}"/><path d="M-113 ${y + 1} L-106 ${y + 8} L-94 ${y - 7}" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="-70" y="${y - 8}" width="${[176, 132, 158][i]}" height="16" rx="8" fill="#dcd9fa"/>`,
            )
            .join("")}
        </g>
      </g>
      <g transform="translate(792 258) rotate(38)" filter="url(#shadow)">
        <rect x="-22" y="-150" width="44" height="210" rx="6" fill="${AMBER}"/>
        <rect x="-22" y="-150" width="44" height="34" rx="6" fill="${ROSE}"/>
        <path d="M-22 60 L0 112 L22 60 Z" fill="#ffe9bd"/><path d="M-8 92 L0 112 L8 92 Z" fill="${NAVY}"/>
      </g>
      ${sparkle(350, 104, 1.2)}${sparkle(900, 100, 1, AMBER, 1)}${sparkle(940, 340, 0.7)}`,
  },

  // A podium with a trophy on the top step: promoted to the next league.
  promoted: {
    colors: { from: "#3f37c9", to: "#d9547a", glow: "#ffe2a8" },
    art: `
      <g transform="translate(600 ${H})" filter="url(#shadow)">
        <rect x="-246" y="-112" width="164" height="112" rx="14" fill="#ffffff" fill-opacity="0.72"/>
        <rect x="-82" y="-170" width="164" height="170" rx="14" fill="#ffffff"/>
        <rect x="82" y="-76" width="164" height="76" rx="14" fill="#ffffff" fill-opacity="0.6"/>
        <g font-family="Georgia, 'Times New Roman', serif" font-size="64" text-anchor="middle" fill="${INDIGO}">
          <text x="0" y="-76">1</text><text x="-164" y="-34" fill-opacity="0.75">2</text><text x="164" y="-14" fill-opacity="0.75">3</text>
        </g>
      </g>
      <g transform="translate(600 196)" filter="url(#shadow)">
        <path d="M-58 -84 H58 V-30 A58 58 0 0 1 -58 -30 Z" fill="${AMBER}"/>
        <path d="M-58 -66 H-92 A34 34 0 0 0 -58 -22 M58 -66 H92 A34 34 0 0 1 58 -22" fill="none" stroke="${AMBER}" stroke-width="14"/>
        <rect x="-10" y="24" width="20" height="30" fill="${AMBER}"/><rect x="-44" y="50" width="88" height="20" rx="8" fill="${AMBER}"/>
        <path d="M0 -70 L8 -50 L30 -50 L12 -36 L19 -14 L0 -27 L-19 -14 L-12 -36 L-30 -50 L-8 -50 Z" fill="#ffffff"/>
      </g>
      <g transform="translate(868 196)" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9">
        <path d="M0 50 V-50 M-34 -16 L0 -50 L34 -16"/>
      </g>
      ${sparkle(350, 110, 1.3, AMBER, 1)}${sparkle(432, 232, 0.8)}${sparkle(934, 92, 0.9)}`,
  },

  // The ladder of league shields with one lit: a new week in a different league.
  league: {
    colors: { from: "#23225f", to: "#5b4be0" },
    art: `
      <path d="M150 372 L1050 150" stroke="#ffffff" stroke-opacity="0.3" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 18"/>
      ${[
        [240, 336, 0.62, 0.5],
        [420, 292, 0.72, 0.6],
        [600, 240, 1.18, 1],
        [786, 204, 0.72, 0.6],
        [960, 160, 0.62, 0.5],
      ]
        .map(
          ([x, y, s, o], i) => `<g transform="translate(${x} ${y}) scale(${s})" ${i === 2 ? 'filter="url(#shadow)"' : `opacity="${o}"`}>
        <path d="M0 -112 L92 -78 V-4 C92 54 52 94 0 116 C-52 94 -92 54 -92 -4 V-78 Z" fill="${i === 2 ? AMBER : "#ffffff"}"/>
        <path d="M0 -78 L62 -54 V-4 C62 36 34 66 0 82 C-34 66 -62 36 -62 -4 V-54 Z" fill="${i === 2 ? "#ffe08f" : "#dcd9fa"}"/>
        ${i === 2 ? `<path d="M0 -46 L12 -16 L44 -16 L18 4 L28 36 L0 16 L-28 36 L-18 4 L-44 -16 L-12 -16 Z" fill="${NAVY}"/>` : ""}
      </g>`,
        )
        .join("")}
      ${sparkle(330, 120, 1.1)}${sparkle(820, 350, 0.9)}${sparkle(1080, 300, 0.7, MINT, 1)}`,
  },

  // A megaphone: news from FreeMathCamp, in emails the admin writes.
  news: {
    colors: { from: INDIGO, to: "#b24ad6", glow: "#ffe2a8" },
    art: `
      <g transform="translate(560 232) rotate(-14)">
        <g filter="url(#shadow)">
          <path d="M-62 46 L-34 150 Q-28 170 -8 170 H10 Q32 170 26 148 L0 52 Z" fill="#c9c5f7"/>
          <rect x="-178" y="-52" width="92" height="104" rx="26" fill="#e3e0fb"/>
          <path d="M-128 -52 L92 -138 V138 L-128 52 Z" fill="#ffffff"/>
          <rect x="78" y="-158" width="40" height="316" rx="20" fill="${AMBER}"/>
        </g>
        <g fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round">
          <path d="M168 -62 Q206 0 168 62" stroke-opacity="0.95"/>
          <path d="M222 -108 Q288 0 222 108" stroke-opacity="0.6"/>
          <path d="M276 -152 Q368 0 276 152" stroke-opacity="0.3"/>
        </g>
      </g>
      ${sparkle(330, 110, 1.2)}${sparkle(1000, 230, 0.8)}${sparkle(352, 352, 0.7, AMBER, 1)}${sparkle(836, 74, 0.7, MINT, 1)}`,
  },

  // A phone with the course on its screen and a download badge: get or update the iOS app.
  app: {
    colors: { from: NAVY, to: INDIGO },
    art: `
      <g transform="translate(600 236) rotate(6)" filter="url(#shadow)">
        <rect x="-104" y="-180" width="208" height="360" rx="38" fill="#ffffff"/>
        <rect x="-86" y="-160" width="172" height="320" rx="24" fill="#edebff"/>
        <rect x="-34" y="-150" width="68" height="16" rx="8" fill="#ffffff"/>
        <rect x="-64" y="-108" width="96" height="16" rx="8" fill="${INDIGO}"/>
        <rect x="-64" y="-80" width="128" height="10" rx="5" fill="#c9c5f7"/>
        <g transform="translate(0 16)">
          <rect x="-64" y="-58" width="128" height="92" rx="14" fill="#ffffff"/>
          <path d="M-44 12 L-18 -18 L4 4 L40 -34" fill="none" stroke="${ROSE}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="40" cy="-34" r="9" fill="${ROSE}"/>
        </g>
        <rect x="-64" y="70" width="128" height="14" rx="7" fill="#c9c5f7"/>
        <rect x="-64" y="70" width="84" height="14" rx="7" fill="${MINT}"/>
        <rect x="-64" y="102" width="128" height="34" rx="12" fill="${INDIGO}"/>
      </g>
      <g transform="translate(756 322)" filter="url(#shadow)">
        <circle r="58" fill="${AMBER}"/><circle r="58" fill="none" stroke="#ffffff" stroke-width="8"/>
        <path d="M0 -26 V18 M-20 0 L0 20 L20 0" fill="none" stroke="${NAVY}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      ${sparkle(398, 124, 1.2)}${sparkle(838, 110, 0.9)}${sparkle(410, 336, 0.7, MINT, 1)}`,
  },

  // Five stars, the middle one largest: asking for a rating.
  rating: {
    colors: { from: "#3f37c9", to: ROSE, glow: "#ffe2a8" },
    art: `
      ${[
        [312, 266, 1.15, -10],
        [452, 232, 1.5, -5],
        [600, 208, 2, 0],
        [748, 232, 1.5, 5],
        [888, 266, 1.15, 10],
      ]
        .map(
          ([x, y, s, r]) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" filter="url(#shadow)">
        <path d="M0 -46 L12 -16 L44 -16 L18 4 L28 36 L0 16 L-28 36 L-18 4 L-44 -16 L-12 -16 Z" fill="${AMBER}" stroke="#ffffff" stroke-width="${7 / s}" stroke-linejoin="round"/>
      </g>`,
        )
        .join("")}
      ${sparkle(226, 130, 1.1)}${sparkle(980, 124, 0.9)}${sparkle(600, 372, 0.8, MINT, 1)}${sparkle(1010, 340, 0.6)}`,
  },
};

const out = new URL("../public/email/", import.meta.url);
mkdirSync(out, { recursive: true });

const only = process.argv.slice(2);
const unknown = only.filter((name) => !(name in scenes));
if (unknown.length) throw new Error(`No scene called ${unknown.join(", ")}. There's ${Object.keys(scenes).join(", ")}.`);

for (const [name, { colors, art }] of Object.entries(scenes)) {
  if (only.length && !only.includes(name)) continue;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${backdrop(colors)}${art}</g></svg>`;
  const file = new URL(`${name}.png`, out).pathname;
  const { size } = await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 100, colors: 256, dither: 1, effort: 10 }).toFile(file);
  console.log(`✓ public/email/${name}.png (${W}×${H}, ${Math.round(size / 1024)} kB)`);
}
