import { egHint, example, key, multipleChoice, numberAnswer, rule, step, text, tip, visual, warn } from "../../../core/builders";
import { DEG, gcd, pythagoreanTriples, round, texFrac } from "../../../core/math";
import type { Unit } from "../../../core/types";
import { chain, lines } from "../../../core/working";

const r = String.raw;

const special: Record<number, { sin: string; cos: string; tan: string }> = {
  0: { sin: "0", cos: "1", tan: "0" },
  30: { sin: r`\frac{1}{2}`, cos: r`\frac{\sqrt3}{2}`, tan: r`\frac{\sqrt3}{3}` },
  45: { sin: r`\frac{\sqrt2}{2}`, cos: r`\frac{\sqrt2}{2}`, tan: "1" },
  60: { sin: r`\frac{\sqrt3}{2}`, cos: r`\frac{1}{2}`, tan: r`\sqrt3` },
  90: { sin: "1", cos: "0", tan: r`\text{undefined}` },
};

const radTex = (deg: number) => {
  const g = gcd(deg, 180);
  const n = deg / g, d = 180 / g;
  if (n === 0) return "0";
  return d === 1 ? `${n === 1 ? "" : n}\\pi` : `\\frac{${n === 1 ? "" : n}\\pi}{${d}}`;
};

/** How each quadrant's angle relates to the reference angle r. */
const fromReference = (d: number, ref: number) =>
  d < 90 ? `${d}^\\circ` : d < 180 ? `180^\\circ - ${ref}^\\circ = ${d}^\\circ` : d < 270 ? `180^\\circ + ${ref}^\\circ = ${d}^\\circ` : `360^\\circ - ${ref}^\\circ = ${d}^\\circ`;
const quadrantOf = (d: number) => ["I", "II", "III", "IV"][Math.floor(d / 90)]!;

/** sin²θ + cos²θ = 1 turned into the missing ratio, for an acute angle in an (o, a, h) triangle. */
const otherRatio = (o: number, a: number, h: number, givenSin: boolean) => {
  const [g, w, f] = givenSin ? [o, a, "cos"] : [a, o, "sin"];
  return step(
    `Use $\\sin^2\\theta + \\cos^2\\theta = 1$ to find $\\${f}\\theta$. The angle is acute, so it's positive.`,
    lines(r`${"\\" + f}^2\theta &= 1 - \left(\frac{${g}}{${h}}\right)^2 = \frac{${h * h}}{${h * h}} - \frac{${g * g}}{${h * h}} = \frac{${w * w}}{${h * h}}`, r`${"\\" + f}\theta &= \sqrt{\frac{${w * w}}{${h * h}}} = \frac{${w}}{${h}}`),
  );
};

export const trigonometry: Unit = {
  id: "trigonometry",
  title: "Trigonometry",
  icon: "Compass",
  description: "Right-triangle ratios, radians, the unit circle, trig graphs and identities.",
  exercises: [
    {
      id: "right-triangle-trig",
      title: "SOH CAH TOA",
      summary: "Sine, cosine and tangent in right triangles.",
      prerequisites: ["pythagorean-theorem", "proportions"],
      estimatedMinutes: 12,
      expectedSeconds: 60,
      calculator: true,
      keyIdeas: ["$\\sin = \\frac{O}{H},\\ \\cos = \\frac{A}{H},\\ \\tan = \\frac{O}{A}$", "Use inverse trig to find angles."],
      lesson: [
        text("In similar right triangles, the **ratios** of sides depend only on the angle. These ratios have names: sine, cosine and tangent."),
        visual({ type: "rightTriangle", a: 4, b: 3, labels: { a: "opposite", b: "adjacent", c: "hypotenuse", angle: "θ" } }),
        rule("SOH CAH TOA", r`\sin\theta = \frac{\text{opp}}{\text{hyp}} \qquad \cos\theta = \frac{\text{adj}}{\text{hyp}} \qquad \tan\theta = \frac{\text{opp}}{\text{adj}}`),
        example("A ramp makes a $20°$ angle and is 5 m long. How high does it rise?", [["We want the opposite; we know the hypotenuse → sine.", r`\sin 20^\circ = \frac{h}{5}`], ["Solve.", r`h = 5\sin20^\circ \approx 1.71\text{ m}`]]),
        tip("Labels are relative to the angle: \"opposite\" is across from $\\theta$, \"adjacent\" is next to it (but not the hypotenuse)."),
      ],
      generate: (rng, level) => {
        const theta = rng.int(15, 75), hyp = rng.int(5, 20);
        const fn = rng.pick(["sin", "cos", "tan"] as const);
        if (level === 3) {
          const opp = rng.int(2, 12), adj = rng.int(2, 12);
          const ang = round(Math.atan(opp / adj) / DEG, 1);
          return {
            prompt: `A right triangle has opposite side $${opp}$ and adjacent side $${adj}$. Find the angle $\\theta$ in degrees (1 d.p.).`,
            answer: numberAnswer(ang, { tolerance: 0.002 }),
            visual: { type: "rightTriangle", a: opp, b: adj, labels: { a: `${opp}`, b: `${adj}`, angle: "θ" } },
            inputHint: "degrees",
            hints: ["Opposite and adjacent → tangent.", "Use the inverse: θ = tan⁻¹(opp/adj)."],
            solution: [
              step("You know the opposite and adjacent sides, so use tangent (TOA).", r`\tan\theta = \frac{\text{opp}}{\text{adj}} = \frac{${opp}}{${adj}}`),
              step("To find the angle itself, undo tan with the inverse tangent.", r`\theta = \tan^{-1}\!\left(\frac{${opp}}{${adj}}\right)`),
              step("Use a calculator (in degree mode), then round to 1 decimal place.", r`\theta = \tan^{-1}(${round(opp / adj, 4)}) \approx ${ang}^\circ`),
            ],
          };
        }
        if (level === 1) {
          const [o, a, h] = rng.pick(pythagoreanTriples);
          const ratio = fn === "sin" ? [o, h] : fn === "cos" ? [a, h] : [o, a];
          return {
            prompt: `In the triangle, find $\\${fn}\\theta$ as a fraction.`,
            calculator: false,
            visual: { type: "rightTriangle", a: o, b: a, labels: { a: `${o}`, b: `${a}`, c: `${h}`, angle: "θ" } },
            answer: numberAnswer(ratio[0]! / ratio[1]!),
            inputHint: "e.g. 3/5",
            hints: ["SOH CAH TOA.", fn === "sin" ? "Opposite over hypotenuse." : fn === "cos" ? "Adjacent over hypotenuse." : "Opposite over adjacent."],
            solution: [
              step(`Label the sides from $\\theta$'s point of view: opposite $= ${o}$, adjacent $= ${a}$, hypotenuse (the longest side) $= ${h}$.`),
              step(
                `SOH CAH TOA: $\\${fn}$ is ${fn === "sin" ? "opposite over hypotenuse" : fn === "cos" ? "adjacent over hypotenuse" : "opposite over adjacent"}.`,
                r`${"\\" + fn}\theta = \frac{\text{${fn === "cos" ? "adj" : "opp"}}}{\text{${fn === "tan" ? "adj" : "hyp"}}} = \frac{${ratio[0]}}{${ratio[1]}}${gcd(ratio[0]!, ratio[1]!) > 1 ? ` = ${texFrac(ratio[0]!, ratio[1]!)}` : ""}`,
              ),
            ],
          };
        }
        const side = fn === "sin" ? hyp * Math.sin(theta * DEG) : fn === "cos" ? hyp * Math.cos(theta * DEG) : hyp * Math.tan(theta * DEG);
        const label = fn === "sin" ? "opposite" : fn === "cos" ? "adjacent" : "opposite";
        return {
          prompt: `A right triangle has angle $${theta}°$ and ${fn === "tan" ? "adjacent side" : "hypotenuse"} $${hyp}$. Find the ${label} side (2 d.p.).`,
          answer: numberAnswer(round(side, 2), { tolerance: 0.003 }),
          hints: [`You know the ${fn === "tan" ? "adjacent" : "hypotenuse"} and want the ${label}: use ${fn}.`],
          solution: [
            step(
              `You know the ${fn === "tan" ? "adjacent side" : "hypotenuse"} and want the ${label} side, so use $\\${fn}$ (${fn === "sin" ? "SOH" : fn === "cos" ? "CAH" : "TOA"}).`,
              r`${"\\" + fn} ${theta}^\circ = \frac{\text{${label === "opposite" ? "opp" : "adj"}}}{${hyp}}`,
            ),
            step(`Multiply both sides by $${hyp}$.`, r`\text{${label === "opposite" ? "opp" : "adj"}} = ${hyp}${"\\" + fn} ${theta}^\circ`),
            step("Use a calculator (in degree mode), then round to 2 decimal places.", r`${hyp}\times${round(fn === "sin" ? Math.sin(theta * DEG) : fn === "cos" ? Math.cos(theta * DEG) : Math.tan(theta * DEG), 4)} \approx ${round(side, 2)}`),
          ],
        };
      },
    },
    {
      id: "radians",
      title: "Radians",
      summary: "Measuring angles by arc length.",
      prerequisites: ["circles", "angles"],
      estimatedMinutes: 8,
      expectedSeconds: 40,
      calculator: false,
      keyIdeas: ["$180° = \\pi$ radians.", "One radian: the arc equals the radius."],
      lesson: [
        text("A **radian** is the angle where the arc length equals the radius. A full circle has circumference $2\\pi r$, so a full turn is $2\\pi$ radians."),
        rule("Conversion", r`180^\circ = \pi \text{ rad} \qquad \text{deg} \to \text{rad}: \times\frac{\pi}{180}`),
        example("Convert $135°$ to radians.", [["Multiply by $\\frac{\\pi}{180}$.", r`135\cdot\frac{\pi}{180} = \frac{3\pi}{4}`]]),
        key("Calculus uses radians exclusively — the derivative of $\\sin x$ is $\\cos x$ **only** in radians."),
      ],
      generate: (rng, level) => {
        const deg = rng.pick(level === 1 ? [30, 45, 60, 90, 120, 135, 150, 180, 270, 360] : [15, 18, 20, 36, 40, 72, 75, 105, 108, 144, 210, 225, 240, 300, 315, 330]);
        // π → 180°: 2π/3 becomes (2 × 180°)/3.
        const inDegrees = radTex(deg).replace(/(\d)\\pi/, "$1\\times 180^\\circ").replace("\\pi", "180^\\circ");
        if (rng.chance(0.5))
          return {
            prompt: `Convert $${radTex(deg)}$ radians to degrees.`,
            answer: numberAnswer(deg),
            inputHint: "degrees",
            hints: ["Replace π with 180°."],
            solution: [
              step("$\\pi$ radians is half a turn, which is $180^\\circ$. So replace $\\pi$ with $180^\\circ$.", r`${radTex(deg)} \to ${inDegrees}`),
              step("Work it out.", r`${inDegrees} = ${deg}^\circ`),
            ],
          };
        return {
          prompt: `Convert $${deg}°$ to radians.`,
          ...multipleChoice(rng, `$${radTex(deg)}$`, [`$${radTex((deg * 2) % 360 || 90)}$`, `$${radTex(180 - (deg % 180) || 45)}$`, `$${radTex(deg + 30)}$`]),
          hints: ["Multiply by π/180 and simplify."],
          solution: [
            step("$180^\\circ$ is $\\pi$ radians, so multiply the degrees by $\\frac{\\pi}{180}$.", r`${deg}^\circ = \frac{${deg}}{180}\pi`),
            step(`Simplify the fraction: divide the top and bottom by $${gcd(deg, 180)}$.`, r`\frac{${deg}}{180}\pi = ${radTex(deg)}`),
          ],
        };
      },
    },
    {
      id: "unit-circle",
      title: "The Unit Circle",
      summary: "Trig for every angle: $(\\cos\\theta, \\sin\\theta)$.",
      prerequisites: ["right-triangle-trig", "radians"],
      estimatedMinutes: 12,
      expectedSeconds: 45,
      calculator: false,
      keyIdeas: ["The point at angle $\\theta$ is $(\\cos\\theta, \\sin\\theta)$.", "Signs by quadrant: All, Sin, Tan, Cos."],
      lesson: [
        text("Put a right triangle inside a circle of radius 1. With hypotenuse 1, the legs **are** $\\cos\\theta$ and $\\sin\\theta$. This lets us define trig for **any** angle — even beyond $90°$. Drag the point:"),
        visual({ type: "unitCircle", angle: 40 }),
        rule("Unit circle definition", r`P(\theta) = (\cos\theta,\ \sin\theta) \qquad \tan\theta = \frac{\sin\theta}{\cos\theta}`),
        visual({ type: "rightTriangle", a: 1, b: 1.732, labels: { a: "1", b: "√3", c: "2", angle: "30°" } }, "The 30-60-90 triangle gives $\\sin30° = \\frac12$, $\\cos30° = \\frac{\\sqrt3}{2}$."),
        tip("Memorise the first quadrant: $\\sin$ of $0°, 30°, 45°, 60°, 90°$ is $\\frac{\\sqrt0}{2}, \\frac{\\sqrt1}{2}, \\frac{\\sqrt2}{2}, \\frac{\\sqrt3}{2}, \\frac{\\sqrt4}{2}$."),
      ],
      generate: (rng, level) => {
        type Fn = "sin" | "cos" | "tan";
        // Level 1 stays in the top half of the circle, where the picture is easiest to read.
        const deg = rng.pick(level === 1 ? [0, 30, 45, 60, 90, 120, 135, 150, 180] : [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]);
        // tan has no value where cos is 0.
        const fn = rng.pick<Fn>(deg % 180 === 90 ? ["sin", "cos"] : ["sin", "cos", "tan"]);
        const ref = deg % 180 > 90 ? 180 - (deg % 180) : deg % 180;
        const value = fn === "sin" ? Math.sin(deg * DEG) : fn === "cos" ? Math.cos(deg * DEG) : Math.tan(deg * DEG);
        const negative = value < -1e-9;
        const withSign = (magnitude: string, minus: boolean) => (minus && magnitude !== "0" ? `-${magnitude}` : magnitude);
        const mag = special[ref]![fn];
        const answerTex = withSign(mag, negative);
        // Tempting wrong answers first (wrong sign, the other function's value), then anything else the function can equal.
        // The fill-ins come in a fixed order so the same question always has the same options, and is recognised as a repeat.
        const partner = fn === "tan" ? special[90 - ref]!.tan : special[ref]![fn === "sin" ? "cos" : "sin"];
        const pool = fn === "tan" ? ["0", r`\frac{\sqrt3}{3}`, "1", r`\sqrt3`] : ["0", r`\frac{1}{2}`, r`\frac{\sqrt2}{2}`, r`\frac{\sqrt3}{2}`, "1"];
        const wrong = [withSign(mag, !negative), withSign(partner, negative), withSign(partner, !negative), ...pool.flatMap((m) => [m, withSign(m, true)])].filter((w) => !w.includes("undefined"));
        const arg = level === 3 ? radTex(deg) : `${deg}^\\circ`;
        const axis = deg % 90 === 0;
        const coordinate = fn === "sin" ? "$y$-coordinate" : "$x$-coordinate";
        const signWord = negative ? "negative" : "positive";
        const point = `(${Math.round(Math.cos(deg * DEG))}, ${Math.round(Math.sin(deg * DEG))})`;
        return {
          prompt: `Find the exact value of $\\${fn}(${arg})$.`,
          ...multipleChoice(rng, `$${answerTex}$`, wrong.map((w) => `$${w}$`)),
          solutionVisual: level === 1 ? { type: "unitCircle", angle: deg } : undefined,
          hints: axis
            ? ["This angle lands on an axis. Which point of the unit circle is there?", fn === "tan" ? "tan is the y-coordinate divided by the x-coordinate." : `${fn} is the ${fn === "sin" ? "y" : "x"}-coordinate of that point.`]
            : [`The reference angle is ${ref}°.`, `In quadrant ${quadrantOf(deg)}, ${fn} is ${signWord}.`],
          solution: [
            ...(level === 3 && deg !== 0 ? [step("Convert to degrees first: replace $\\pi$ with $180^\\circ$.", r`${radTex(deg)} = ${deg}^\circ`)] : []),
            ...(axis
              ? [
                  step(`$${deg}^\\circ$ lands on an axis, so the point on the unit circle is easy to read off.`, `(x, y) = ${point}`),
                  step(
                    fn === "tan" ? "$\\tan$ is the $y$-coordinate divided by the $x$-coordinate." : `On the unit circle $\\${fn}$ is the ${coordinate}.`,
                    r`${"\\" + fn}(${arg}) = ${fn === "tan" ? r`\frac{${Math.round(Math.sin(deg * DEG))}}{${Math.round(Math.cos(deg * DEG))}} = ` : ""}${answerTex}`,
                  ),
                ]
              : [
                  step(
                    deg < 90 ? `$${deg}^\\circ$ is in quadrant I, so it is its own reference angle.` : `$${deg}^\\circ$ is in quadrant ${quadrantOf(deg)}. Its reference angle (its angle to the $x$-axis) is`,
                    deg < 90 ? undefined : [`180^\\circ - ${deg}^\\circ`, `${deg}^\\circ - 180^\\circ`, `360^\\circ - ${deg}^\\circ`][Math.floor(deg / 90) - 1] + ` = ${ref}^\\circ`,
                  ),
                  step(`From the special triangles, $\\${fn} ${ref}^\\circ = ${mag}$.`),
                  step(
                    fn === "tan"
                      ? `$\\tan$ is $\\sin$ divided by $\\cos$. In quadrant ${quadrantOf(deg)} they have ${negative ? "opposite signs, so $\\tan$ is negative" : "the same sign, so $\\tan$ is positive"}.`
                      : `On the unit circle $\\${fn}$ is the ${coordinate}, which is ${signWord} in quadrant ${quadrantOf(deg)}.`,
                    r`${"\\" + fn}(${arg}) = ${answerTex}`,
                  ),
                ]),
          ],
        };
      },
    },
    {
      id: "trig-graphs",
      title: "Graphs of Sine & Cosine",
      summary: "Waves: amplitude, period and shifts.",
      prerequisites: ["unit-circle", "transformations"],
      estimatedMinutes: 10,
      expectedSeconds: 45,
      calculator: false,
      keyIdeas: ["$y = A\\sin(Bx)$: amplitude $|A|$, period $\\frac{2\\pi}{B}$.", "$\\cos$ is $\\sin$ shifted left by $\\frac{\\pi}{2}$."],
      lesson: [
        text("Unroll the unit circle: track the $y$-coordinate as the angle grows and you trace the **sine wave**. Track $x$ and you get cosine."),
        visual({ type: "functionPlot", functions: [{ fn: Math.sin, label: "sin x" }, { fn: Math.cos, tone: "accent", label: "cos x" }], viewBox: { x: [-1, 7], y: [-2, 2] } }),
        rule("Sinusoidal parameters", r`y = A\sin\big(B(x - h)\big) + k \qquad \text{amplitude } |A|,\ \text{period } \frac{2\pi}{|B|}`),
        visual({ type: "transformExplorer", base: "sin" }),
      ],
      generate: (rng, level) => {
        const A = rng.nonZero(-5, 5), B = rng.int(1, 6);
        const askAmp = level === 1 || rng.chance(0.5);
        const fn = rng.pick(["sin", "cos"]);
        return askAmp
          ? {
              prompt: `What is the amplitude of $y = ${A === 1 ? "" : A === -1 ? "-" : A}\\${fn}(${B === 1 ? "" : B}x)$?`,
              answer: numberAnswer(Math.abs(A)),
              hints: ["Amplitude is the size of the coefficient in front — always positive."],
              solution: [
                step(
                  Math.abs(A) === 1
                    ? `$\\${fn}$ on its own swings between $-1$ and $1$. ${A < 0 ? "The minus sign flips it upside down, but it" : "Nothing stretches it, so it"} still swings between $-1$ and $1$.`
                    : `$\\${fn}$ on its own swings between $-1$ and $1$. Multiplying by $${A}$ stretches that to between $-${Math.abs(A)}$ and $${Math.abs(A)}$${A < 0 ? " (the minus sign just flips it upside down)" : ""}.`,
                ),
                step("The amplitude is the size of that swing from the middle, so it's the number in front without its sign.", `|${A}| = ${Math.abs(A)}`),
              ],
            }
          : {
              prompt: `What is the period of $y = ${A === 1 ? "" : A === -1 ? "-" : A}\\${fn}(${B === 1 ? "" : B}x)$? Give an exact answer in terms of $\\pi$.`,
              answer: numberAnswer((2 * Math.PI) / B),
              inputHint: "e.g. 3pi/4",
              hints: ["Period = 2π ÷ B."],
              solution: [
                step(
                  B === 1
                    ? `$\\${fn} x$ repeats every $2\\pi$. Nothing multiplies the $x$ here, so the graph isn't squeezed or stretched sideways.`
                    : `$\\${fn} x$ repeats every $2\\pi$. Multiplying $x$ by $${B}$ makes it run through a cycle $${B}$ times as fast.`,
                  r`\text{period} = \frac{2\pi}{B}`,
                ),
                step(B === 1 ? "Here $B = 1$." : "Substitute and simplify.", chain(r`\text{period}`, r`\frac{2\pi}{${B}}`, radTex(360 / B))),
              ],
            };
      },
    },
    {
      id: "trig-identities",
      title: "Trig Identities",
      summary: "$\\sin^2\\theta + \\cos^2\\theta = 1$ and friends.",
      prerequisites: ["unit-circle", "pythagorean-theorem"],
      estimatedMinutes: 10,
      expectedSeconds: 55,
      calculator: false,
      keyIdeas: [
        "$\\sin^2\\theta + \\cos^2\\theta = 1$ is Pythagoras on the unit circle.",
        "$\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta}$",
        "Double angles: $\\sin 2\\theta = 2\\sin\\theta\\cos\\theta$ and $\\cos 2\\theta = \\cos^2\\theta - \\sin^2\\theta$.",
      ],
      lesson: [
        text("On the unit circle the point $(\\cos\\theta, \\sin\\theta)$ is distance 1 from the origin. Pythagoras immediately gives the most important identity in trigonometry."),
        rule("Pythagorean identity", r`\sin^2\theta + \cos^2\theta = 1`),
        rule("Quotient identity", r`\tan\theta = \frac{\sin\theta}{\cos\theta}`),
        example("If $\\sin\\theta = \\frac35$ and $\\theta$ is acute, find $\\cos\\theta$.", [["Use the identity.", r`\cos^2\theta = 1 - \frac{9}{25} = \frac{16}{25}`], ["Acute → positive.", r`\cos\theta = \frac45`]]),
        warn("$\\sin^2\\theta$ means $(\\sin\\theta)^2$, not $\\sin(\\theta^2)$."),
        rule("Double-angle identities", r`\sin 2\theta = 2\sin\theta\cos\theta \qquad \cos 2\theta = \cos^2\theta - \sin^2\theta = 1 - 2\sin^2\theta`, "Calculus leans on these to simplify integrals like $\\int \\sin^2 x\\,dx$."),
        example("If $\\sin\\theta = \\frac35$ and $\\theta$ is acute, find $\\sin 2\\theta$.", [["From the first example, $\\cos\\theta = \\frac45$.", r`\sin 2\theta = 2\cdot\frac35\cdot\frac45`], ["Multiply.", r`\sin 2\theta = \frac{24}{25}`]]),
      ],
      generate: (rng, level) => {
        const double = level === 3 && rng.chance(0.5);
        // Hypotenuses stop at 17 (3-4-5, 5-12-13 and 8-15-17): 35/37 means squaring 37 by hand.
        const [o, a, h] = rng.pick(pythagoreanTriples.filter(([p, q, hyp]) => gcd(p, q) === 1 && hyp <= 17));
        const givenSin = rng.chance(0.5);
        if (double) {
          const sin2 = rng.chance(0.5);
          return {
            prompt: `If $\\${givenSin ? "sin" : "cos"}\\theta = \\frac{${givenSin ? o : a}}{${h}}$ and $\\theta$ is acute, find $\\${sin2 ? "sin" : "cos"} 2\\theta$.`,
            answer: numberAnswer(sin2 ? (2 * o * a) / (h * h) : (a * a - o * o) / (h * h)),
            inputHint: "e.g. 24/25",
            hints: ["Find the other ratio first with sin²θ + cos²θ = 1.", sin2 ? "sin 2θ = 2 sin θ cos θ" : "cos 2θ = cos²θ − sin²θ"],
            solution: [
              otherRatio(o, a, h, givenSin),
              sin2
                ? step("Use the double angle formula for sine.", r`\sin 2\theta = 2\sin\theta\cos\theta`)
                : step("Use the double angle formula for cosine.", r`\cos 2\theta = \cos^2\theta - \sin^2\theta`),
              sin2
                ? step("Substitute and multiply.", r`\sin 2\theta = 2\cdot\frac{${o}}{${h}}\cdot\frac{${a}}{${h}} = ${texFrac(2 * o * a, h * h)}`)
                : step("Substitute and subtract.", r`\cos 2\theta = \frac{${a * a}}{${h * h}} - \frac{${o * o}}{${h * h}} = ${texFrac(a * a - o * o, h * h)}`),
            ],
          };
        }
        // Tan comes from the same two ratios, so it is asked at every level (always, at the top one).
        if (level === 3 || rng.chance(0.4))
          return {
            prompt: `If $\\${givenSin ? "sin" : "cos"}\\theta = \\frac{${givenSin ? o : a}}{${h}}$ and $\\theta$ is acute, find $\\tan\\theta$.`,
            answer: numberAnswer(o / a),
            inputHint: "e.g. 3/4",
            hints: ["Find the other ratio with the Pythagorean identity.", "Then tan = sin / cos."],
            solution: [
              otherRatio(o, a, h, givenSin),
              step(`$\\tan\\theta$ is $\\sin\\theta$ divided by $\\cos\\theta$. The $${h}$s cancel.`, r`\tan\theta = \frac{\sin\theta}{\cos\theta} = \frac{${o}/${h}}{${a}/${h}} = \frac{${o}}{${a}}`),
            ],
          };
        return {
          prompt: `If $\\${givenSin ? "sin" : "cos"}\\theta = \\frac{${givenSin ? o : a}}{${h}}$ and $\\theta$ is acute, find $\\${givenSin ? "cos" : "sin"}\\theta$.`,
          answer: numberAnswer((givenSin ? a : o) / h),
          inputHint: "e.g. 4/5",
          hints: ["Use sin²θ + cos²θ = 1.", "Acute angle → positive value."],
          solution: [step("Every angle satisfies the Pythagorean identity.", r`\sin^2\theta + \cos^2\theta = 1`), otherRatio(o, a, h, givenSin)],
        };
      },
    },
    {
      id: "trig-equations",
      title: "Solving Trig Equations",
      summary: "Inverse trig functions, and finding every angle that works.",
      prerequisites: ["unit-circle", "trig-identities"],
      estimatedMinutes: 12,
      expectedSeconds: 70,
      calculator: false,
      keyIdeas: [
        "$\\sin^{-1}$, $\\cos^{-1}$ and $\\tan^{-1}$ each return one **principal** angle.",
        "Use the reference angle and each quadrant's signs to find every solution in $[0°, 360°)$.",
        "Isolate the trig function first, just as you'd isolate $x$.",
      ],
      lesson: [
        text("$\\sin x = \\frac12$ has infinitely many solutions, because sine repeats every 360°. Usually we want every solution in one turn: $0° \\le x < 360°$."),
        rule(
          "Inverse trig functions",
          r`\sin^{-1}\!\left(\tfrac12\right) = 30^\circ, \quad \cos^{-1}\!\left(-\tfrac12\right) = 120^\circ, \quad \tan^{-1}(1) = 45^\circ`,
          "Each returns one **principal** value: $\\sin^{-1}$ in $[-90°, 90°]$, $\\cos^{-1}$ in $[0°, 180°]$ and $\\tan^{-1}$ in $(-90°, 90°)$.",
        ),
        visual({ type: "unitCircle", angle: 30 }, "$\\sin x = \\frac12$ at $30°$, and again at $150°$, its mirror image across the $y$-axis."),
        rule("Where each function is positive", r`\sin > 0:\ \text{QI, QII} \qquad \cos > 0:\ \text{QI, QIV} \qquad \tan > 0:\ \text{QI, QIII}`),
        example("Solve $2\\cos x + \\sqrt3 = 0$ for $0° \\le x < 360°$.", [
          ["Isolate cosine.", r`\cos x = -\frac{\sqrt3}{2}`],
          ["The reference angle is $30°$, and cosine is negative in quadrants II and III.", r`x = 180^\circ - 30^\circ = 150^\circ \;\text{ or }\; x = 180^\circ + 30^\circ = 210^\circ`],
        ]),
        key("Calculus finds turning points by solving $f'(x) = 0$. For trig functions, that means solving equations exactly like these."),
      ],
      generate: (rng, level) => {
        type Fn = "sin" | "cos" | "tan";
        type Value = [tex: string, value: number];
        const fns: Record<Fn, (d: number) => number> = { sin: (d) => Math.sin(d * DEG), cos: (d) => Math.cos(d * DEG), tan: (d) => Math.tan(d * DEG) };
        // Every solution in [0°, 360°) among the special angles.
        const solve = (fn: Fn, value: number) =>
          Array.from({ length: 24 }, (_, i) => i * 15).filter((d) => (fn !== "tan" || d % 180 !== 90) && Math.abs(fns[fn](d) - value) < 1e-9);
        const prompt = "Solve for $0^\\circ \\le x < 360^\\circ$. Enter every solution in degrees.";
        /** The special values of each function at 30°, 45° and 60° (in the order that pairs with `coefficients` below). */
        const halves: Value[] = [[r`\frac12`, 0.5], [r`\frac{\sqrt2}{2}`, Math.SQRT1_2], [r`\frac{\sqrt3}{2}`, Math.sqrt(3) / 2]];
        const tans: Value[] = [[r`\frac{\sqrt3}{3}`, Math.sqrt(3) / 3], ["1", 1], [r`\sqrt3`, Math.sqrt(3)]];
        const specialValues = (fn: Fn) => (fn === "tan" ? tans : halves);
        const negated = (values: Value[]): Value[] => values.map(([tex, value]) => [`-${tex}`, -value]);
        /** Values where the answer sits on an axis rather than coming from a reference angle. */
        const onAxis = (fn: Fn, value: number) => value === 0 || (fn !== "tan" && Math.abs(value) === 1);
        const quadrantHint = (fn: Fn, value: number) =>
          `${fn === "sin" ? "Sine" : fn === "cos" ? "Cosine" : "Tangent"} is ${value < 0 ? "negative" : "positive"} in quadrants ${
            { sin: value < 0 ? "III and IV" : "I and II", cos: value < 0 ? "II and III" : "I and IV", tan: value < 0 ? "II and IV" : "I and III" }[fn]
          }.`;
        const listed = (sols: number[]) => sols.map((d) => `${d}^\\circ`).join(", ");
        /** Reference angle, the quadrants with the right sign, then each solution built from the reference angle. */
        const allSolutions = (fn: Fn, value: number, tex: string, sols: number[]) => {
          const list = step(sols.length === 1 ? "So the only solution in one turn is" : "So every solution in one turn is", listed(sols));
          const places = sols.map((d) => `$${d}^\\circ$`).join(" and ");
          if (onAxis(fn, value))
            return [
              step(
                fn === "tan"
                  ? `$\\tan x$ is $\\sin x$ divided by $\\cos x$, so it is $0$ exactly where $\\sin x = 0$: where the unit circle meets the $x$-axis, at ${places}.`
                  : `On the unit circle, $\\${fn}$ is the ${fn === "sin" ? "$y$" : "$x$"}-coordinate. It equals $${value}$ only where the circle meets an axis: at ${places}.`,
              ),
              list,
            ];
          const ref = solve(fn, Math.abs(value))[0]!;
          return [
            step(`${value < 0 ? "Ignore the minus sign first. " : ""}The reference angle is the acute angle with $\\${fn}$ equal to $${tex.replace(/^-/, "")}$: that's $${ref}^\\circ$.`),
            step(`${quadrantHint(fn, value)} Build each solution from the reference angle.`, lines(...sols.map((d) => r`\text{${quadrantOf(d)}: } & ${fromReference(d, ref)}`))),
            list,
          ];
        };
        const hintsFor = (fn: Fn, value: number) => [
          onAxis(fn, value) ? "Picture the unit circle: this value sits on an axis." : "Find the reference angle from the value without its sign.",
          onAxis(fn, value) ? (fn === "tan" ? "tan is 0 wherever sin is 0." : `${fn} is the ${fn === "sin" ? "y" : "x"}-coordinate on the unit circle.`) : quadrantHint(fn, value),
        ];
        const fn = rng.pick<Fn>(["sin", "cos", "tan"]);
        const axisValues: Value[] = fn === "tan" ? [["0", 0]] : [["0", 0], ["1", 1]];

        if (level === 1) {
          const [tex, value] = rng.pick([...specialValues(fn), ...axisValues]);
          const sols = solve(fn, value);
          if (rng.chance(0.3)) {
            const principal = sols[0]!;
            return {
              prompt: "Find the value in degrees.",
              tex: `\\${fn}^{-1}\\!\\left(${tex}\\right)`,
              answer: numberAnswer(principal),
              hints: [`Which special angle has ${fn} equal to this?`, "Inverse trig gives the principal value, here an angle from 0° to 90°."],
              solution: [
                step(`$\\${fn}^{-1}$ asks: which angle has $\\${fn}$ equal to $${tex}$? It gives the principal value, here an angle from $0^\\circ$ to $90^\\circ$.`),
                step(`From the special angles, $\\${fn}(${principal}^\\circ) = ${tex}$.`, `${principal}^\\circ`),
              ],
            };
          }
          return {
            prompt,
            tex: `\\${fn} x = ${tex}`,
            answer: { kind: "set", values: sols },
            inputHint: egHint({ kind: "set", values: sols }, "45, 135", "60, 300"),
            hints: hintsFor(fn, value),
            solution: allSolutions(fn, value, tex, sols),
          };
        }
        if (level === 2) {
          const [tex, value] = rng.pick([...specialValues(fn), ...negated(specialValues(fn)), ...axisValues, ...(fn === "tan" ? [] : ([["-1", -1]] as Value[]))]);
          const sols = solve(fn, value);
          return {
            prompt,
            tex: `\\${fn} x = ${tex}`,
            answer: { kind: "set", values: sols },
            inputHint: egHint({ kind: "set", values: sols }, "120, 240", "45, 135"),
            hints: hintsFor(fn, value),
            solution: allSolutions(fn, value, tex, sols),
          };
        }
        // Level 3: the function has to be isolated first. Each special value comes from one tidy equation.
        const coefficients = fn === "tan" ? [r`\sqrt3`, "", ""] : ["2", r`\sqrt2`, "2"];
        const constants = fn === "tan" ? ["1", "1", r`\sqrt3`] : ["1", "1", r`\sqrt3`];
        const squares = fn === "tan" ? [r`3\tan^2 x = 1`, r`\tan^2 x = 1`, r`\tan^2 x = 3`] : [`4\\${fn}^2 x = 1`, `2\\${fn}^2 x = 1`, `4\\${fn}^2 x = 3`];
        const i = rng.int(0, 2);
        const [magTex, mag] = specialValues(fn)[i]!;
        const kind = rng.pick(["plus", "minus", "square"] as const);
        const inputHint = (sols: number[]) => egHint({ kind: "set", values: sols }, "30, 150", "45, 225");
        if (kind === "square") {
          const sols = [...solve(fn, mag), ...solve(fn, -mag)].sort((a, b) => a - b);
          const ref = solve(fn, mag)[0]!;
          return {
            prompt,
            tex: squares[i]!,
            answer: { kind: "set", values: sols },
            inputHint: inputHint(sols),
            hints: ["Isolate the squared trig function first.", "Taking a square root gives both a positive and a negative value."],
            solution: [
              step(`Get $\\${fn}^2 x$ on its own, then take the square root. Remember the root can be positive **or** negative.`, `\\${fn} x = \\pm${magTex}`),
              step(
                `The reference angle is $${ref}^\\circ$, since $\\${fn} ${ref}^\\circ = ${magTex}$. With both signs allowed, there is a solution in every quadrant.`,
                lines(...sols.map((d) => r`x &= ${fromReference(d, ref)}`)),
              ),
              step("Every solution in one turn:", listed(sols)),
            ],
          };
        }
        const value = kind === "minus" ? mag : -mag;
        const tex = kind === "minus" ? magTex : `-${magTex}`;
        const sols = solve(fn, value);
        return {
          prompt,
          tex: `${coefficients[i]}\\${fn} x ${kind === "minus" ? "-" : "+"} ${constants[i]} = 0`,
          answer: { kind: "set", values: sols },
          inputHint: inputHint(sols),
          hints: ["Isolate the trig function first.", quadrantHint(fn, value)],
          solution: [step("Get the trig function on its own, like solving for a variable.", `\\${fn} x = ${tex}`), ...allSolutions(fn, value, tex, sols)],
        };
      },
    },
  ],
};
