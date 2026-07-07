// ============================================================
// diagrams.js — the ⚡ electricity diagrams, redrawn as living
// SVGs. Current flows, waves wiggle, thresholds glow. Keyframes
// (dgDash, dgBob, dgPulse, dgSweep, dgGrow) live in style.css.
// ============================================================

const SILK = "#e9e0c8";
const PH = "#7dffa8";
const AMBER = "#ffb454";
const RED = "#ff6a5c";
const DIM = "rgba(233,224,200,0.3)";

const svg = (inner, vb = "0 0 320 150") =>
  `<svg class="dg" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img">${inner}</svg>`;

const flow = (d, color = PH, w = 2, dur = "1.1s") =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"
     stroke-dasharray="4 8" stroke-linecap="round" class="dg-flow" style="animation-duration:${dur}"/>`;

const wireP = (d, color = DIM, w = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;

const label = (x, y, t, color = SILK, size = 11, anchor = "middle") =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}"
     font-family="'IBM Plex Mono',monospace">${t}</text>`;

const sine = (x0, y0, amp, cycles, len, step = 4) => {
  let d = `M${x0} ${y0}`;
  for (let x = 0; x <= len; x += step) {
    d += ` L${x0 + x} ${y0 - Math.sin((x / len) * Math.PI * 2 * cycles) * amp}`;
  }
  return d;
};

const clippedSine = (x0, y0, amp, clip, cycles, len, step = 3) => {
  let d = `M${x0} ${y0}`;
  for (let x = 0; x <= len; x += step) {
    let v = Math.sin((x / len) * Math.PI * 2 * cycles) * amp;
    v = Math.max(-clip, Math.min(clip, v));
    d += ` L${x0 + x} ${y0 - v}`;
  }
  return d;
};

const softSine = (x0, y0, amp, cycles, len, k = 2.6, step = 3) => {
  let d = `M${x0} ${y0}`;
  const norm = Math.tanh(k);
  for (let x = 0; x <= len; x += step) {
    const v = Math.tanh(k * Math.sin((x / len) * Math.PI * 2 * cycles)) / norm * amp;
    d += ` L${x0 + x} ${y0 - v}`;
  }
  return d;
};

export const DIAGRAMS = {
  // two plates, never touching — push one side, the other dances
  "cap-relay": () => svg(`
    ${wireP("M10 75 H140")} ${wireP("M180 75 H310")}
    <rect x="146" y="35" width="10" height="80" fill="${SILK}" rx="2"/>
    <rect x="164" y="35" width="10" height="80" fill="${SILK}" rx="2"/>
    ${label(160, 25, "no electron crosses", DIM, 10)}
    ${flow("M10 75 H140", PH, 2.5)}
    ${flow("M180 75 H310", PH, 2.5)}
    <g class="dg-bob">
      ${label(75, 60, "push…", AMBER, 11)}
    </g>
    <g class="dg-bob" style="animation-delay:-.9s">
      ${label(245, 60, "…and it answers", AMBER, 11)}
    </g>
    ${label(160, 138, "AC crosses the gap · DC fills it once and stops", SILK, 10)}
  `),

  // two equal resistors, a 4.5 V perch in the middle
  "divider-half": () => svg(`
    ${label(40, 20, "+9 V", AMBER, 12)}
    ${wireP("M40 26 V40")}
    <path d="M40 40 l8 6 -16 8 16 8 -16 8 16 8 -8 6" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M40 84 V96")}
    <path d="M40 96 l8 6 -16 8 16 8 -16 8 16 8 -8 6" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M40 140 V146")} ${wireP("M28 146 H52")} ${wireP("M32 150 H48", DIM, 1.5)}
    ${flow("M40 26 V146", PH, 2, "2.4s")}
    ${wireP("M40 90 H120")}
    <circle cx="40" cy="90" r="4" fill="${PH}"/>
    ${label(128, 94, "4.5 V — man-made sea level", PH, 11, "start")}
    <g class="dg-bob">
      <path d="${sine(150, 118, 12, 2, 130)}" fill="none" stroke="${AMBER}" stroke-width="2"/>
    </g>
    ${wireP("M150 118 H280", DIM, 1)}
    ${label(215, 144, "the wiggle swings around the perch", SILK, 10)}
  `),

  // emitter follows base, but the current comes from the rail
  "follower": () => svg(`
    ${label(35, 20, "base (you)", SILK, 10)}
    <path d="${sine(10, 45, 8, 2, 90)}" fill="none" stroke="${SILK}" stroke-width="1.6"/>
    ${label(272, 20, "+9 V rail", AMBER, 10)}
    ${flow("M272 26 V70 L215 96", AMBER, 3, ".8s")}
    <circle cx="180" cy="85" r="26" fill="none" stroke="${DIM}" stroke-width="2"/>
    ${wireP("M100 45 C130 45 140 70 158 78")}
    ${label(180, 89, "Q1", SILK, 12)}
    ${flow("M198 100 C220 118 240 122 260 122", PH, 3, ".8s")}
    <path d="${sine(180, 132, 8, 2, 90)}" fill="none" stroke="${PH}" stroke-width="2.4"/>
    ${label(225, 118, "emitter: same wave,", PH, 10)}
    ${label(225, 130, "200× the muscle", PH, 10)}
    ${label(90, 138, "1 electron in ⇒ 200 through", SILK, 10)}
  `),

  // current through a resistor CREATES the voltage
  "ir-drop": () => svg(`
    ${wireP("M20 60 H90")}
    <path d="M90 60 l6 -9 10 18 10 -18 10 18 10 -18 10 18 6 -9" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M152 60 H230")}
    ${wireP("M230 60 V120")} ${wireP("M218 120 H242")} ${wireP("M222 125 H238", DIM, 1.5)}
    ${flow("M20 60 H230", PH, 2.5)}
    ${label(120, 40, "I", PH, 14)}
    <g class="dg-grow">
      <path d="M120 112 V78" stroke="${AMBER}" stroke-width="3" fill="none"/>
      <path d="M114 86 L120 76 L126 86" fill="none" stroke="${AMBER}" stroke-width="3"/>
    </g>
    ${label(120, 132, "V = I × R", AMBER, 13)}
    ${label(120, 146, "more current → taller voltage", SILK, 10)}
  `),

  // the op-amp: a servo chasing disagreement to zero
  "servo": () => svg(`
    <path d="M110 40 L110 110 L190 75 Z" fill="none" stroke="${SILK}" stroke-width="2.4"/>
    ${label(120, 62, "+", PH, 15)} ${label(120, 96, "−", RED, 15)}
    ${wireP("M40 55 H110")} ${wireP("M40 95 H110")} ${wireP("M190 75 H290")}
    <path d="${sine(42, 55, 6, 1.5, 60)}" fill="none" stroke="${PH}" stroke-width="1.8"/>
    ${wireP("M250 75 V125 H70 V95", DIM, 1.6)}
    ${flow("M250 75 V125 H70 V95", RED, 2, "1.6s")}
    ${label(160, 140, "feedback: a sample sent back to (−)", SILK, 10)}
    <g class="dg-pulse">${label(238, 60, "×100,000 of want", AMBER, 11)}</g>
    ${label(76, 42, "signal", PH, 10)}
  `),

  // gain = 1 + Rdrive/Rg: the ratio is the amplifier
  "ratio": () => svg(`
    ${wireP("M160 20 V50")}
    ${label(185, 30, "output", SILK, 10, "start")}
    <path d="M160 50 l8 5 -16 7 16 7 -16 7 8 5" fill="none" stroke="${AMBER}" stroke-width="2.2"/>
    ${label(185, 68, "500k DRIVE", AMBER, 10, "start")}
    <circle cx="160" cy="90" r="4" fill="${PH}"/>
    ${wireP("M160 90 H60")} ${label(60, 82, "to (−) pin", PH, 10)}
    <path d="M160 94 l8 5 -16 7 16 7 -16 7 8 5" fill="none" stroke="${SILK}" stroke-width="2.2"/>
    ${label(185, 112, "12k", SILK, 10, "start")}
    ${wireP("M160 130 V138")} ${wireP("M148 138 H172")}
    ${flow("M160 20 V138", PH, 2, "2s")}
    <g class="dg-pulse">${label(262, 95, "hears 1/41th", PH, 11)}</g>
    ${label(160, 148, "so the output must swing 41× to catch up", SILK, 10)}
  `),

  // the diode knee: soft threshold, soft clipping
  "knee": () => svg(`
    ${wireP("M30 130 H290", DIM, 1.5)} ${wireP("M40 140 V20", DIM, 1.5)}
    ${label(285, 144, "volts", DIM, 9)}
    ${wireP("M40 130 H160", SILK, 2.4)}
    <path d="M160 130 C 200 128 210 90 222 20" fill="none" stroke="${RED}" stroke-width="2.6"/>
    <g class="dg-pulse"><circle cx="160" cy="130" r="5" fill="${RED}"/></g>
    ${label(160, 118, "0.6 V", RED, 11)}
    ${label(105, 118, "closed", SILK, 10)}
    ${label(250, 60, "open!", RED, 11)}
    <path d="${softSine(30, 60, 34, 1.2, 120)}" fill="none" stroke="${PH}" stroke-width="2.2" class="dg-pulse"/>
    ${label(90, 22, "the bend IS the warmth", PH, 10)}
  `),

  // drive decides what fraction of the wave the diodes own
  "drive-fraction": () => svg(`
    ${wireP("M20 40 H300", RED, 1.4)} ${wireP("M20 110 H300", RED, 1.4)}
    ${label(292, 34, "+0.6", RED, 9)} ${label(292, 124, "−0.6", RED, 9)}
    <g class="dg-grow" style="transform-origin:160px 75px">
      <path d="${sine(30, 75, 52, 2.5, 260)}" fill="none" stroke="${PH}" stroke-width="2.2"/>
    </g>
    ${label(160, 146, "more gain ⇒ the wave crosses the line earlier ⇒ more fold", SILK, 10)}
  `),

  // RC low-pass: a race against filling time
  "rc-corner": () => svg(`
    ${wireP("M15 55 H70")}
    <path d="M70 55 l6 -8 9 16 9 -16 9 16 9 -16 9 16 6 -8" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M127 55 H300")}
    ${wireP("M190 55 V85")}
    ${wireP("M175 85 H205", SILK, 2.5)} ${wireP("M175 97 H205", SILK, 2.5)}
    ${wireP("M190 97 V115")} ${wireP("M178 115 H202")} ${wireP("M182 120 H198", DIM, 1.5)}
    <path d="${sine(15, 40, 9, 1, 50, 3)}" fill="none" stroke="${PH}" stroke-width="2"/>
    ${label(40, 20, "slow: passes", PH, 10)}
    <path d="${sine(210, 40, 5, 5, 60, 2)}" fill="none" stroke="${AMBER}" stroke-width="1.8"/>
    ${label(245, 20, "fast: drained", AMBER, 10)}
    ${flow("M190 55 V115", AMBER, 2, ".7s")}
    ${label(160, 140, "filling takes R×C seconds — too fast to fill? gone.", SILK, 10)}
  `),

  // reactance: to bass a wall, to fizz an open drain
  "reactance": () => svg(`
    ${wireP("M15 60 H305")}
    <path d="${sine(20, 45, 11, 1.5, 120, 3)}" fill="none" stroke="${PH}" stroke-width="2.2"/>
    ${label(75, 22, "100 Hz → 72 kΩ wall", PH, 10)}
    ${wireP("M215 60 V85")}
    ${wireP("M200 85 H230", SILK, 2.5)} ${wireP("M200 96 H230", SILK, 2.5)}
    ${wireP("M215 96 V116")} ${wireP("M203 116 H227")} ${wireP("M207 121 H223", DIM, 1.5)}
    <path d="${sine(200, 42, 5, 6, 70, 2)}" fill="none" stroke="${AMBER}" stroke-width="1.8"/>
    ${label(245, 22, "5 kHz → 1.4 kΩ drain", AMBER, 10)}
    ${flow("M215 60 V116", AMBER, 2.4, ".6s")}
    ${label(160, 142, "opposition falls as frequency rises", SILK, 10)}
  `),

  // schematic: RC low-pass — R in the path, C to ground
  "schem-lowpass": () => svg(`
    ${label(160, 18, "LOW-PASS — R in the path, C to ground", SILK, 11)}
    ${wireP("M20 60 H90")}
    <path d="M90 60 l6 -9 10 18 10 -18 10 18 10 -18 10 18 6 -9" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M152 60 H300")}
    <circle cx="210" cy="60" r="3.5" fill="${SILK}"/>
    ${wireP("M210 60 V88")}
    ${wireP("M195 88 H225", SILK, 2.5)} ${wireP("M195 100 H225", SILK, 2.5)}
    ${wireP("M210 100 V118")} ${wireP("M198 118 H222")} ${wireP("M202 123 H218", DIM, 1.5)}
    ${label(120, 48, "R", SILK, 12)} ${label(232, 96, "C", SILK, 12, "start")}
    ${label(40, 48, "in", PH, 11)} ${label(285, 48, "out", PH, 11)}
    ${flow("M210 60 V118", AMBER, 2, ".7s")}
    ${label(160, 142, "highs drain through C · lows continue", SILK, 10)}
  `),

  // schematic: RC high-pass — C in the path, R to ground
  "schem-highpass": () => svg(`
    ${label(160, 18, "HIGH-PASS — C in the path, R to ground", SILK, 11)}
    ${wireP("M20 60 H140")}
    <rect x="146" y="42" width="7" height="36" fill="${SILK}" rx="1.5"/>
    <rect x="159" y="42" width="7" height="36" fill="${SILK}" rx="1.5"/>
    ${wireP("M172 60 H300")}
    <circle cx="210" cy="60" r="3.5" fill="${SILK}"/>
    ${wireP("M210 60 V80")}
    <path d="M210 80 l8 5 -16 7 16 7 -16 7 8 5" fill="none" stroke="${SILK}" stroke-width="2"/>
    ${wireP("M210 111 V122")} ${wireP("M198 122 H222")} ${wireP("M202 127 H218", DIM, 1.5)}
    ${label(156, 34, "C", SILK, 12)} ${label(232, 100, "R", SILK, 12, "start")}
    ${label(40, 48, "in", PH, 11)} ${label(285, 48, "out", PH, 11)}
    ${flow("M20 60 H140", PH, 2, "1s")}
    ${label(160, 146, "C blocks slow changes · only highs cross", SILK, 10)}
  `),

  // the pot: a pressure drop with a sliding tap
  "pot-divider": () => svg(`
    <defs>
      <linearGradient id="dgPress" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${PH}"/>
        <stop offset="1" stop-color="rgba(125,255,168,0.06)"/>
      </linearGradient>
    </defs>
    ${label(70, 22, "everything", PH, 10)}
    <rect x="55" y="30" width="30" height="100" rx="4" fill="url(#dgPress)" stroke="${DIM}"/>
    ${label(70, 146, "zero", DIM, 10)}
    <g class="dg-sweep">
      ${wireP("M85 60 H150", AMBER, 2.5)}
      <path d="M95 54 L85 60 L95 66 Z" fill="${AMBER}"/>
      <path d="${sine(160, 60, 14, 2, 130, 3)}" fill="none" stroke="${AMBER}" stroke-width="2.2"/>
    </g>
    ${label(212, 142, "the wiper picks an address, not a fight", SILK, 10)}
  `),
};

export function diagramFor(id) {
  const fn = DIAGRAMS[id];
  return fn ? fn() : "";
}
