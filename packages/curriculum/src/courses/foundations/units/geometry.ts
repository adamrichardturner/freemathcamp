import { example, key, numberAnswer, rule, step, text, tip, visual, warn } from "../../../core/builders";
import { gcd, linear, paren, poly, round, simplifyRoot, texRoot, pythagoreanTriples } from "../../../core/math";
import type { Unit, Visual } from "../../../core/types";
import { lines, type Step } from "../../../core/working";

const r = String.raw;

const triples = pythagoreanTriples;
/** Squares up to 25² are ones to know or work out on paper; a root past that is calculator work. */
const bigRoot = (c: number) => c > 25;

export const geometry: Unit = {
  id: "geometry",
  title: "Geometry",
  icon: "Triangle",
  description: "Angles, triangles, Pythagoras, area, circles, volume and coordinate geometry.",
  exercises: [
    {
      id: "angles",
      title: "Angles",
      summary: "Measuring turns; angles on a line and around a point.",
      prerequisites: ["add-subtract"],
      estimatedMinutes: 7,
      expectedSeconds: 30,
      calculator: false,
      keyIdeas: ["Angles on a straight line sum to 180°.", "Angles around a point sum to 360°.", "Vertically opposite angles are equal."],
      lesson: [
        text("An **angle** measures a turn. A full turn is $360°$, a straight line $180°$, a right angle $90°$. Drag the slider to explore:"),
        visual({ type: "angleExplorer", angle: 130 }),
        rule("Angle facts", r`\text{line: } 180^\circ \qquad \text{point: } 360^\circ \qquad \text{vertically opposite: equal}`),
        tip("**Acute** < 90° < **obtuse** < 180° < **reflex** < 360°."),
      ],
      generate: (rng, level) => {
        const a = rng.int(15, 165);
        if (level === 1)
          return {
            prompt: `Two angles form a straight line. One is $${a}°$. Find the other.`,
            answer: numberAnswer(180 - a, { unit: "°" }),
            inputHint: "degrees",
            hints: ["Angles on a straight line add to 180°."],
            solution: [
              step("Angles on a straight line add up to $180^\\circ$.", r`${a}^\circ + x = 180^\circ`),
              step(`Subtract the angle you know from $180^\\circ$.`, r`x = 180^\circ - ${a}^\circ = ${180 - a}^\circ`),
            ],
          };
        const b = rng.int(30, 120), c = rng.int(30, 360 - a - b - 10);
        return {
          prompt: `Angles of $${a}°$, $${b}°$, $${c}°$ and $x$ meet at a point. Find $x$.`,
          answer: numberAnswer(360 - a - b - c),
          inputHint: "degrees",
          hints: ["Angles around a point add to 360°."],
          solution: [
            step("Angles around a point make a full turn: they add up to $360^\\circ$."),
            step("Add the angles you know.", r`${a}^\circ + ${b}^\circ + ${c}^\circ = ${a + b + c}^\circ`),
            step("The missing angle is whatever is left of the full turn.", r`x = 360^\circ - ${a + b + c}^\circ = ${360 - a - b - c}^\circ`),
          ],
        };
      },
    },
    {
      id: "triangles",
      title: "Triangle Angles",
      summary: "Interior angles sum to 180°.",
      prerequisites: ["angles"],
      estimatedMinutes: 6,
      expectedSeconds: 35,
      calculator: false,
      keyIdeas: ["$A + B + C = 180°$", "Isosceles triangles have two equal base angles."],
      lesson: [
        text("Tear the corners off any paper triangle and line them up: they always form a straight line. The interior angles of a triangle sum to $180°$."),
        visual({ type: "triangleAngles", angles: [50, 60, 70] }),
        key("**Isosceles**: two equal sides and two equal angles. **Equilateral**: all sides equal, all angles $60°$."),
        example("An isosceles triangle has apex angle $40°$. Find each base angle.", [["The two base angles share what's left.", r`180 - 40 = 140`], ["Split equally.", r`140 \div 2 = 70^\circ`]]),
      ],
      generate: (rng, level) => {
        const A = rng.int(20, 100), B = rng.int(20, 160 - A - 10), C = 180 - A - B;
        if (level === 3) {
          const apex = rng.int(10, 80) * 2;
          return {
            prompt: `An isosceles triangle has an apex angle of $${apex}°$. Find one base angle.`,
            answer: numberAnswer((180 - apex) / 2),
            inputHint: "degrees",
            hints: ["The two base angles are equal.", "They share 180° minus the apex."],
            solution: [
              step("The angles in a triangle add up to $180^\\circ$, and in an isosceles triangle the two base angles are equal."),
              step("Take away the apex to find what the two base angles share.", r`180^\circ - ${apex}^\circ = ${180 - apex}^\circ`),
              step("Split it equally between the two base angles.", r`${180 - apex}^\circ \div 2 = ${(180 - apex) / 2}^\circ`),
            ],
          };
        }
        return {
          prompt: "Find the missing angle.",
          visual: { type: "triangleAngles", angles: [A, B, C], hidden: 2 },
          answer: numberAnswer(C),
          inputHint: "degrees",
          hints: ["Angles in a triangle add to 180°."],
          solution: [
            step("The three angles in any triangle add up to $180^\\circ$."),
            step("Add the two angles you know.", r`${A}^\circ + ${B}^\circ = ${A + B}^\circ`),
            step("Subtract from $180^\\circ$ to find the missing one.", r`180^\circ - ${A + B}^\circ = ${C}^\circ`),
          ],
        };
      },
    },
    {
      id: "pythagorean-theorem",
      title: "Pythagorean Theorem",
      summary: "$a^2 + b^2 = c^2$ in right triangles.",
      prerequisites: ["square-roots", "triangles"],
      estimatedMinutes: 10,
      expectedSeconds: 50,
      calculator: false,
      keyIdeas: ["$a^2 + b^2 = c^2$, where $c$ is the hypotenuse.", "To find a leg, subtract: $a^2 = c^2 - b^2$."],
      lesson: [
        text("In a right triangle, the squares on the two shorter sides together have exactly the same area as the square on the longest side (the **hypotenuse**). Change the legs and watch the areas:"),
        visual({ type: "rightTriangle", a: 3, b: 4, showSquares: true }),
        rule("Pythagorean theorem", r`a^2 + b^2 = c^2`),
        example("A ladder 13 m long reaches 12 m up a wall. How far is its foot from the wall?", [["The ladder is the hypotenuse.", r`a^2 + 12^2 = 13^2`], ["Solve.", r`a^2 = 169 - 144 = 25 \Rightarrow a = 5\text{ m}`]]),
        warn("The hypotenuse is always opposite the right angle and always the **longest** side."),
      ],
      generate: (rng, level) => {
        const [a, b, c] = rng.pick(triples);
        if (level === 3) {
          const x = rng.int(2, 9), y = rng.int(2, 9);
          const [o, i] = simplifyRoot(x * x + y * y);
          return {
            prompt: `The legs of a right triangle are $${x}$ and $${y}$. Find the hypotenuse to 2 d.p.`,
            // Only a whole-number hypotenuse (legs 3 and 4, 6 and 8) comes out without one.
            calculator: i !== 1,
            answer: numberAnswer(round(Math.sqrt(x * x + y * y), 2), { tolerance: 0.003 }),
            visual: { type: "rightTriangle", a: x, b: y, labels: { a: `${x}`, b: `${y}`, c: "c" } },
            hints: ["c² = a² + b²", "Take the square root at the end."],
            solution: [
              step("In a right triangle, the squares of the two legs add up to the square of the hypotenuse.", "c^2 = a^2 + b^2"),
              step("Square the legs and add.", r`c^2 = ${x}^2 + ${y}^2 = ${x * x} + ${y * y} = ${x * x + y * y}`),
              step(
                `Take the square root.${i === 1 ? "" : ` (Exactly, that's $${texRoot(o, i)}$.)`}`,
                r`c = \sqrt{${x * x + y * y}} ${i === 1 ? "=" : "\\approx"} ${round(Math.sqrt(x * x + y * y), 2)}`,
              ),
            ],
          };
        }
        const findHyp = level === 1 || rng.chance(0.5);
        return findHyp
          ? {
              prompt: "Find the hypotenuse $c$.",
              calculator: bigRoot(c),
              visual: { type: "rightTriangle", a, b, labels: { a: `${a}`, b: `${b}`, c: "c" } },
              answer: numberAnswer(c),
              hints: ["Square both legs and add them.", "Take the square root."],
              solution: [
                step("In a right triangle, the squares of the two legs add up to the square of the hypotenuse.", "c^2 = a^2 + b^2"),
                step("Square the legs and add.", r`c^2 = ${a}^2 + ${b}^2 = ${a * a} + ${b * b} = ${a * a + b * b}`),
                step(`Take the square root: $${c}\\times${c} = ${c * c}$.`, r`c = \sqrt{${a * a + b * b}} = ${c}`),
              ],
            }
          : {
              prompt: "Find the missing leg $a$.",
              calculator: bigRoot(c),
              visual: { type: "rightTriangle", a, b, labels: { a: "a", b: `${b}`, c: `${c}` } },
              answer: numberAnswer(a),
              hints: ["The hypotenuse is the longest side.", "a² = c² − b²"],
              solution: [
                step("The hypotenuse is the longest side. Rearrange Pythagoras to find a leg: subtract the other leg's square from the hypotenuse's square.", "a^2 = c^2 - b^2"),
                step("Substitute and work it out.", r`a^2 = ${c}^2 - ${b}^2 = ${c * c} - ${b * b} = ${c * c - b * b}`),
                step(`Take the square root: $${a}\\times${a} = ${a * a}$.`, r`a = \sqrt{${c * c - b * b}} = ${a}`),
              ],
            };
      },
    },
    {
      id: "area-perimeter",
      title: "Area & Perimeter",
      summary: "Rectangles, triangles, parallelograms and trapezoids.",
      prerequisites: ["multiplication", "fraction-basics"],
      estimatedMinutes: 8,
      expectedSeconds: 40,
      calculator: false,
      keyIdeas: ["Perimeter: distance around. Area: space inside.", "Triangle = half a rectangle: $\\frac12 bh$."],
      lesson: [
        text("**Perimeter** is the distance around a shape (units). **Area** is the surface it covers (square units)."),
        visual({ type: "arrayGrid", rows: 4, cols: 7 }, "A 4 × 7 rectangle: area 28, perimeter 22."),
        rule("Area formulas", r`\text{rectangle } bh \quad \text{triangle } \tfrac12 bh \quad \text{parallelogram } bh \quad \text{trapezoid } \tfrac12(a + b)h`),
        tip("The height is always measured **perpendicular** to the base, not along a slanted side."),
      ],
      generate: (rng, level) => {
        const b = rng.int(3, 15), h = rng.int(2, 12);
        const shapes: [string, number, Step[]][] = [
          [`A rectangle measures $${b}$ by $${h}$. Find its **area**.`, b * h, [
            step("The area of a rectangle is length times width: the number of unit squares that fit inside.", r`A = l\times w`),
            step("Substitute.", r`A = ${b}\times${h} = ${b * h}`),
          ]],
          [`A rectangle measures $${b}$ by $${h}$. Find its **perimeter**.`, 2 * (b + h), [
            step("The perimeter is the distance all the way round: two lengths and two widths.", r`P = 2(l + w)`),
            step("Add one length and one width.", `${b} + ${h} = ${b + h}`),
            step("Double it for the other two sides.", r`P = 2\times${b + h} = ${2 * (b + h)}`),
          ]],
          [`A triangle has base $${b}$ and height $${h}$. Find its **area**.`, (b * h) / 2, [
            step("A triangle is half of a rectangle with the same base and height.", r`A = \tfrac12\times b\times h`),
            step("Multiply the base by the height.", r`${b}\times${h} = ${b * h}`),
            step("Halve it.", r`A = ${b * h}\div2 = ${(b * h) / 2}`),
          ]],
        ];
        if (level >= 2) {
          const a2 = rng.int(2, 10);
          shapes.push([`A trapezoid has parallel sides $${a2}$ and $${b}$, and height $${h}$. Find its **area**.`, ((a2 + b) * h) / 2, [
            step("A trapezoid's area is the average of the parallel sides times the height.", r`A = \tfrac12(a + b)\times h`),
            step("Add the parallel sides.", `${a2} + ${b} = ${a2 + b}`),
            step("Multiply by the height, then halve.", r`A = \tfrac12\times${a2 + b}\times${h} = ${(a2 + b) * h}\div2 = ${((a2 + b) * h) / 2}`),
          ]]);
        }
        const [desc, ans, work] = rng.pick(shapes);
        return {
          prompt: desc,
          answer: numberAnswer(ans),
          hints: ["Pick the right formula.", "Check: are you measuring around (perimeter) or inside (area)?"],
          solution: work,
        };
      },
    },
    {
      id: "circles",
      title: "Circles",
      summary: "Circumference, area, and the number $\\pi$.",
      prerequisites: ["area-perimeter", "exponent-basics"],
      estimatedMinutes: 8,
      expectedSeconds: 45,
      calculator: true,
      keyIdeas: ["$C = 2\\pi r$", "$A = \\pi r^2$"],
      lesson: [
        text("For every circle, circumference ÷ diameter is the same number: $\\pi \\approx 3.14159$. Drag the radius:"),
        visual({ type: "circleExplorer", r: 2 }),
        rule("Circle formulas", r`C = 2\pi r = \pi d \qquad A = \pi r^2`),
        warn("Area uses the **radius**. If you're given a diameter, halve it first."),
      ],
      generate: (rng, level) => {
        const rad = rng.int(1, 12);
        const useDiam = level >= 2 && rng.chance(0.5);
        const askArea = rng.chance(0.5);
        const ans = askArea ? Math.PI * rad * rad : 2 * Math.PI * rad;
        return {
          prompt: `A circle has ${useDiam ? `diameter $${2 * rad}$` : `radius $${rad}$`}. Find its ${askArea ? "area" : "circumference"}, to 2 d.p. or exactly in terms of $\\pi$.`,
          answer: numberAnswer(ans, { tolerance: 0.0006 }),
          inputHint: "e.g. 15.71 or 5pi",
          hints: [useDiam ? `The radius is ${rad}.` : "Use the radius directly.", askArea ? "A = πr²" : "C = 2πr"],
          solution: [
            ...(useDiam ? [step("The radius is half the diameter.", r`r = ${2 * rad}\div2 = ${rad}`)] : []),
            step(askArea ? "The area of a circle is $\\pi$ times the radius squared." : "The circumference is $2\\pi$ times the radius (or $\\pi$ times the diameter).", askArea ? r`A = \pi r^2` : r`C = 2\pi r`),
            step(
              "Substitute. This is the exact answer, in terms of $\\pi$.",
              askArea ? r`A = \pi\times${rad}^2 = ${rad * rad === 1 ? "" : rad * rad}\pi` : r`C = 2\pi\times${rad} = ${2 * rad}\pi`,
            ),
            step("Use $\\pi \\approx 3.14159$ and round to 2 decimal places.", askArea ? r`${rad * rad === 1 ? "" : rad * rad}\pi \approx ${round(ans, 2)}` : r`${2 * rad}\pi \approx ${round(ans, 2)}`),
          ],
        };
      },
    },
    {
      id: "volume",
      title: "Volume & Surface Area",
      summary: "Prisms, cylinders, cones and spheres.",
      prerequisites: ["circles"],
      estimatedMinutes: 9,
      expectedSeconds: 55,
      calculator: true,
      keyIdeas: ["Prism/cylinder: base area × height.", "Cone/pyramid: one third of that."],
      lesson: [
        text("The volume of any **prism** or **cylinder** is its cross-sectional area times its length. Pointed shapes (cones, pyramids) hold exactly **one third** as much."),
        rule("Volumes", r`\text{box } lwh \qquad \text{cylinder } \pi r^2 h \qquad \text{cone } \tfrac13\pi r^2 h \qquad \text{sphere } \tfrac43\pi r^3`),
        example("Find the volume of a cylinder with radius 3 and height 10.", [["Base area.", r`\pi\cdot3^2 = 9\pi`], ["Times height.", r`90\pi \approx 282.74`]]),
      ],
      generate: (rng, level) => {
        // One side of the box is 6 at most, so the volume is a times-table fact times a single number.
        const l = rng.int(2, 10), w = rng.int(2, 6), h = rng.int(2, 10), rad = rng.int(1, 6);
        const piTimes = (n: number, d = 1) => (d === 1 || n % d === 0 ? `${n / d === 1 ? "" : n / d}\\pi` : r`\frac{${n / gcd(n, d)}}{${d / gcd(n, d)}}\pi`);
        const shapes: [string, number, Step[]][] = [[`a box measuring $${l} \\times ${w} \\times ${h}$`, l * w * h, [
          step("The volume of a box is length × width × height: the area of the base times the height.", r`V = l\times w\times h`),
          step("Find the area of the base.", r`${l}\times${w} = ${l * w}`),
          step("Multiply by the height.", r`V = ${l * w}\times${h} = ${l * w * h}`),
        ]]];
        if (level >= 2)
          shapes.push([`a cylinder with radius $${rad}$ and height $${h}$`, Math.PI * rad * rad * h, [
            step("A cylinder is a circle stacked up: base area $\\pi r^2$ times the height.", r`V = \pi r^2 h`),
            step("Substitute.", r`V = \pi\times${rad}^2\times${h} = \pi\times${rad * rad}\times${h} = ${piTimes(rad * rad * h)}`),
            step("Use $\\pi \\approx 3.14159$ and round to 2 decimal places.", r`${piTimes(rad * rad * h)} \approx ${round(Math.PI * rad * rad * h, 2)}`),
          ]]);
        if (level === 3)
          shapes.push(
            [`a cone with radius $${rad}$ and height $${h}$`, (Math.PI * rad * rad * h) / 3, [
              step("A cone holds exactly a third of the cylinder with the same base and height.", r`V = \tfrac13\pi r^2 h`),
              step("Substitute.", r`V = \tfrac13\times\pi\times${rad}^2\times${h} = \tfrac13\times${rad * rad * h}\pi = ${piTimes(rad * rad * h, 3)}`),
              step("Use $\\pi \\approx 3.14159$ and round to 2 decimal places.", r`${piTimes(rad * rad * h, 3)} \approx ${round((Math.PI * rad * rad * h) / 3, 2)}`),
            ]],
            [`a sphere with radius $${rad}$`, (4 / 3) * Math.PI * rad ** 3, [
              step("The volume of a sphere is four-thirds of $\\pi$ times the radius cubed.", r`V = \tfrac43\pi r^3`),
              step("Substitute.", r`V = \tfrac43\times\pi\times${rad}^3 = \tfrac43\times${rad ** 3}\pi = ${piTimes(4 * rad ** 3, 3)}`),
              step("Use $\\pi \\approx 3.14159$ and round to 2 decimal places.", r`${piTimes(4 * rad ** 3, 3)} \approx ${round((4 / 3) * Math.PI * rad ** 3, 2)}`),
            ]],
          );
        const [desc, ans, work] = rng.pick(shapes);
        const curved = !desc.startsWith("a box");
        return {
          prompt: `Find the volume of ${desc}${curved ? ", to 2 d.p. or exactly in terms of $\\pi$" : ""}.`,
          calculator: curved,
          answer: numberAnswer(ans, { tolerance: 0.0006 }),
          inputHint: curved ? "e.g. 53.41 or 17pi" : undefined,
          hints: ["Find the area of the base, then multiply by the height.", "Cones and pyramids: divide by 3."],
          solution: work,
        };
      },
    },
    {
      id: "distance-midpoint",
      title: "Distance & Midpoint",
      summary: "Pythagoras on the coordinate plane.",
      prerequisites: ["pythagorean-theorem", "coordinate-plane"],
      estimatedMinutes: 8,
      expectedSeconds: 50,
      calculator: false,
      keyIdeas: ["$d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}$", "Midpoint: average the coordinates."],
      lesson: [
        text("The horizontal and vertical gaps between two points form the legs of a right triangle. Pythagoras gives the straight-line distance."),
        rule("Distance formula", r`d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}`),
        rule("Midpoint", r`M = \left(\frac{x_1 + x_2}{2},\; \frac{y_1 + y_2}{2}\right)`),
        visual({ type: "functionPlot", functions: [{ fn: (x) => (x >= -2 && x <= 4 ? -2 + ((x + 2) * 8) / 6 : NaN), tone: "primary" }], points: [{ x: -2, y: -2, label: "(-2, -2)" }, { x: 4, y: 6, label: "(4, 6)" }, { x: 1, y: 2, label: "M(1, 2)", tone: "accent" }], viewBox: { x: [-5, 7], y: [-4, 8] } }, "Gaps 6 and 8, so $d = 10$."),
      ],
      generate: (rng, level) => {
        // Shorter triples keep both points close enough to the origin to picture.
        const [a, b, c] = rng.pick(triples.filter(([, , hyp]) => hyp <= 29));
        const x1 = rng.int(-6, 4), y1 = rng.int(-6, 4);
        const sx = rng.sign(), sy = rng.sign();
        const x2 = x1 + sx * a, y2 = y1 + sy * b;
        if (level === 1 || rng.chance(0.4))
          return {
            prompt: `Find the midpoint of $(${x1}, ${y1})$ and $(${x2}, ${y2})$. Enter $(x, y)$.`,
            answer: { kind: "tuple", values: [(x1 + x2) / 2, (y1 + y2) / 2] },
            inputHint: "e.g. (1, 2.5)",
            hints: ["Average the x's, then average the y's."],
            solution: [
              step("The midpoint is halfway along in both directions: average the $x$-coordinates, and average the $y$-coordinates."),
              step("Add each pair and halve.", lines(r`x &= \frac{${x1} + ${paren(x2)}}{2} = \frac{${x1 + x2}}{2} = ${(x1 + x2) / 2}`, r`y &= \frac{${y1} + ${paren(y2)}}{2} = \frac{${y1 + y2}}{2} = ${(y1 + y2) / 2}`)),
              step("So the midpoint is", r`\left(${(x1 + x2) / 2},\ ${(y1 + y2) / 2}\right)`),
            ],
          };
        return {
          prompt: `Find the distance between $(${x1}, ${y1})$ and $(${x2}, ${y2})$.`,
          calculator: bigRoot(c),
          answer: numberAnswer(Math.hypot(a, b)),
          hints: [`Horizontal gap: ${a}. Vertical gap: ${b}.`, "Use Pythagoras."],
          solution: [
            step("Find how far apart the points are across and up: these are the legs of a right triangle.", lines(r`\text{across: } & |${x2} - ${paren(x1)}| = ${a}`, r`\text{up/down: } & |${y2} - ${paren(y1)}| = ${b}`)),
            step("The distance is the hypotenuse, so use Pythagoras.", r`d^2 = ${a}^2 + ${b}^2 = ${a * a} + ${b * b} = ${a * a + b * b}`),
            step("Take the square root.", r`d = \sqrt{${a * a + b * b}} = ${Math.hypot(a, b)}`),
          ],
        };
      },
    },
    {
      id: "circle-equations",
      title: "Equations of Circles",
      summary: "$(x - h)^2 + (y - k)^2 = r^2$, straight from the distance formula.",
      prerequisites: ["distance-midpoint", "completing-the-square"],
      estimatedMinutes: 10,
      expectedSeconds: 60,
      calculator: false,
      keyIdeas: [
        "A circle is every point at distance $r$ from its centre $(h, k)$.",
        "$(x - h)^2 + (y - k)^2 = r^2$. Watch the signs: $(x + 3)^2$ means $h = -3$.",
        "Given the expanded form, complete the square in $x$ and in $y$.",
      ],
      lesson: [
        text("Every point on a circle is the same distance $r$ from its centre $(h, k)$. Write that with the distance formula, square both sides, and you have the circle's equation."),
        rule("Circle", r`(x - h)^2 + (y - k)^2 = r^2`),
        visual(
          { type: "functionPlot", functions: [], circles: [{ x: 2, y: 1, r: 3 }], points: [{ x: 2, y: 1, label: "(2, 1)" }], viewBox: { x: [-3, 7], y: [-4, 5] }, equalAspect: true },
          "$(x - 2)^2 + (y - 1)^2 = 9$ has centre $(2, 1)$ and radius 3.",
        ),
        warn("$(x + 3)^2 + (y - 5)^2 = 16$ has centre $(-3, 5)$ and radius $4$, not 16."),
        example("Find the centre and radius of $x^2 + y^2 - 6x + 4y - 3 = 0$.", [
          ["Group the $x$ and $y$ terms and complete each square.", r`(x^2 - 6x + 9) + (y^2 + 4y + 4) = 3 + 9 + 4`],
          ["Factor.", r`(x - 3)^2 + (y + 2)^2 = 16`],
          ["Read off the centre and radius.", r`\text{centre } (3, -2), \quad r = 4`],
        ]),
        key("In calculus you'll find the slope of a circle at any point using **implicit differentiation**, starting from exactly this equation."),
      ],
      generate: (rng, level) => {
        const h = rng.int(-6, 6), k = rng.int(-6, 6), rad = rng.int(1, 9);
        const sq = (v: string, c: number) => (c === 0 ? `${v}^2` : `(${linear(1, -c, v)})^2`);
        const solutionVisual: Visual = {
          type: "functionPlot",
          functions: [],
          circles: [{ x: h, y: k, r: rad }],
          points: [{ x: h, y: k, label: `(${h}, ${k})` }],
          viewBox: { x: [h - rad - 2, h + rad + 2], y: [k - rad - 2, k + rad + 2] },
          equalAspect: true,
        };
        if (level === 1) {
          const eq = `${sq("x", h)} + ${sq("y", k)} = ${rad * rad}`;
          return rng.chance(0.5)
            ? {
                prompt: "What is the radius of this circle?",
                tex: eq,
                answer: numberAnswer(rad),
                hints: ["The right-hand side is r², not r."],
                solution: [
                  step("A circle's equation is $(x - h)^2 + (y - k)^2 = r^2$. The number on the right is the radius **squared**.", `r^2 = ${rad * rad}`),
                  step("Take the square root.", r`r = \sqrt{${rad * rad}} = ${rad}`),
                ],
                solutionVisual,
              }
            : {
                prompt: "What is the centre of this circle? Enter it as $(h, k)$.",
                tex: eq,
                answer: { kind: "tuple", values: [h, k] },
                inputHint: "e.g. (2, -3)",
                hints: ["Compare with (x − h)² + (y − k)² = r².", "The signs inside the brackets are opposite to the coordinates."],
                solution: [
                  step("Compare with $(x - h)^2 + (y - k)^2 = r^2$. Each bracket shows the centre's coordinate with the **opposite** sign, because it's subtracted."),
                  step("Read off each coordinate.", lines(h === 0 ? r`x^2 = (x - 0)^2 &\Rightarrow h = 0` : r`${sq("x", h)} &\Rightarrow h = ${h}`, k === 0 ? r`y^2 = (y - 0)^2 &\Rightarrow k = 0` : r`${sq("y", k)} &\Rightarrow k = ${k}`)),
                  step("So the centre is", `(${h}, ${k})`),
                ],
                solutionVisual,
              };
        }
        if (level === 2) {
          const [dx, dy] = rng.pick([[3, 4], [4, 3], [0, 5], [5, 0], [6, 8], [5, 12], [1, 1], [2, 1], [1, 3]] as [number, number][]);
          const sx = rng.sign(), sy = rng.sign();
          const px = h + sx * dx, py = k + sy * dy, r2 = dx * dx + dy * dy;
          return {
            prompt: `A circle has centre $(${h}, ${k})$ and passes through $(${px}, ${py})$. Its equation is $${sq("x", h)} + ${sq("y", k)} = c$. Find $c$.`,
            answer: numberAnswer(r2),
            hints: ["c is r², the squared distance from the centre to the point.", "Use (x₂ − x₁)² + (y₂ − y₁)²."],
            solution: [
              step("The number on the right is $r^2$, and $r$ is the distance from the centre to any point on the circle."),
              step("So find the squared distance from the centre to the point.", r`(${px} - ${paren(h)})^2 + (${py} - ${paren(k)})^2 = ${paren(sx * dx)}^2 + ${paren(sy * dy)}^2 = ${dx * dx} + ${dy * dy} = ${r2}`),
              step(`So $c = r^2 = ${r2}$.`),
            ],
          };
        }
        const D = -2 * h, E = -2 * k, F = h * h + k * k - rad * rad;
        const expanded = `${poly([[1, "x^2"], [1, "y^2"], [D, "x"], [E, "y"], [F, ""]])} = 0`;
        const centre = rng.chance(0.5);
        return {
          prompt: centre ? "Find the centre of this circle. Enter it as $(h, k)$." : "Find the radius of this circle.",
          tex: expanded,
          answer: centre ? { kind: "tuple", values: [h, k] } : numberAnswer(rad),
          inputHint: centre ? "e.g. (2, -3)" : undefined,
          hints: ["Complete the square in x, then in y.", "Add the same amounts to both sides."],
          solution: [
            step("Group the $x$ terms and the $y$ terms, and move the plain number to the right.", `(${poly([[1, "x^2"], [D, "x"]])}) + (${poly([[1, "y^2"], [E, "y"]])}) = ${-F}`),
            step(
              "Complete the square in each bracket: halve the coefficient, square it, and add that to **both** sides.",
              lines(
                ...(h === 0 ? [] : [r`x^2 ${D < 0 ? "-" : "+"} ${Math.abs(D)}x &= (${linear(1, -h)})^2 - ${h * h}`]),
                ...(k === 0 ? [] : [r`y^2 ${E < 0 ? "-" : "+"} ${Math.abs(E)}y &= (${linear(1, -k, "y")})^2 - ${k * k}`]),
              ),
            ),
            step("Substitute and tidy up.", `${sq("x", h)} + ${sq("y", k)} = ${-F}${h ? ` + ${h * h}` : ""}${k ? ` + ${k * k}` : ""} = ${rad * rad}`),
            step(
              centre ? "Read the centre from the brackets, flipping the signs." : `The right side is $r^2$, so take its square root.`,
              centre ? `(${h}, ${k})` : r`r = \sqrt{${rad * rad}} = ${rad}`,
            ),
          ],
          solutionVisual,
        };
      },
    },
  ],
};
