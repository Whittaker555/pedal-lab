// ============================================================
// diagrams.js — hand-drawn-style SVG explainers for the deep
// builds. Keyed by deep.diagram in pedals.js and rendered at
// the top of the ⚡ electricity section of a part's note card.
// All colors come from CSS classes (.dg-*) so the diagrams
// follow the bench theme and the current pedal's family color.
// ============================================================

// --- tiny drawing kit ---------------------------------------

const P = (n) => Number(n.toFixed(1));

// sine wave path centred vertically on ym
function sine(x0, ym, w, amp, cycles = 2, n = 56) {
  let d = `M${P(x0)} ${P(ym)}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    d += ` L${P(x0 + t * w)} ${P(ym - Math.sin(t * cycles * 2 * Math.PI) * amp)}`;
  }
  return d;
}

// sine folded softly at ±clip (tanh), for clipping diagrams
function softSine(x0, ym, w, amp, clip, cycles = 2, n = 72) {
  let d = `M${P(x0)} ${P(ym)}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const y = clip * Math.tanh((Math.sin(t * cycles * 2 * Math.PI) * amp) / clip);
    d += ` L${P(x0 + t * w)} ${P(ym - y)}`;
  }
  return d;
}

// vertical resistor from (x, y) downward, h tall including leads
function vres(x, y, h = 34) {
  const a = 4.5, lead = 3;
  const zh = (h - 2 * lead) / 6;
  return (
    `M${x} ${y} v${lead}` +
    ` l${-a} ${P(zh / 2)}` +
    ` l${2 * a} ${P(zh)} l${-2 * a} ${P(zh)} l${2 * a} ${P(zh)} l${-2 * a} ${P(zh)} l${2 * a} ${P(zh)}` +
    ` l${-a} ${P(zh / 2)} v${lead}`
  );
}

// horizontal resistor from (x, y) rightward, w wide including leads
function hres(x, y, w = 44) {
  const a = 4.5, lead = 3;
  const zw = (w - 2 * lead) / 6;
  return (
    `M${x} ${y} h${lead}` +
    ` l${P(zw / 2)} ${-a}` +
    ` l${P(zw)} ${2 * a} l${P(zw)} ${-2 * a} l${P(zw)} ${2 * a} l${P(zw)} ${-2 * a} l${P(zw)} ${2 * a}` +
    ` l${P(zw / 2)} ${-a} h${lead}`
  );
}

const gnd = (x, y) =>
  `M${x - 9} ${y} h18 M${x - 5.5} ${y + 3.5} h11 M${x - 2} ${y + 7} h4`;

// filled arrowhead at (x,y) pointing along ang° (0 = right, 90 = down)
const arrow = (x, y, ang, s = 5, cls = "dg-arrow") =>
  `<path class="${cls}" transform="translate(${x} ${y}) rotate(${ang})" d="M0 0 L${-s} ${P(-s * 0.62)} L${-s} ${P(s * 0.62)} Z"/>`;

const txt = (x, y, s, cls = "dg-label", anchor = "middle") =>
  `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;

const svg = (w, h, inner) =>
  `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img">${inner}</svg>`;

// --- the diagrams -------------------------------------------

// c_in: the wiggle is relayed across the gap; DC gets one shove
function capRelay() {
  const plates = (yc) =>
    `<path class="dg-part" stroke-width="2.2" d="M136 ${yc - 20} v40 M148 ${yc - 20} v40"/>`;
  const dots = [38, 48, 58, 68]
    .map((y) => `<circle class="dg-dot" cx="130.5" cy="${y}" r="1.7"/>`)
    .join("");
  const field = [40, 52, 64]
    .map((y) => `<line class="dg-fam" stroke-width="1.2" x1="138" y1="${y}" x2="144" y2="${y}"/>` + arrow(146.5, y, 0, 3.5, "dg-arrow-fam"))
    .join("");
  return svg(300, 152,
    txt(150, 14, "a changing voltage keeps the far plate dancing") +
    `<path class="dg-sig" d="${sine(14, 52, 100, 11, 2.5)}"/>` +
    `<line class="dg-wire" x1="114" y1="52" x2="134" y2="52"/>` +
    plates(52) + dots + field +
    `<line class="dg-wire" x1="150" y1="52" x2="170" y2="52"/>` +
    `<path class="dg-sig" d="${sine(170, 52, 100, 11, 2.5)}"/>` +
    txt(70, 84, "electrons pile up…", "dg-note") +
    txt(226, 84, "…and shove these off", "dg-note") +
    `<line class="dg-hot" stroke-width="1.6" x1="14" y1="120" x2="134" y2="120"/>` +
    plates(120) +
    `<line class="dg-wire" x1="150" y1="120" x2="286" y2="120" stroke-dasharray="2 5" opacity="0.35"/>` +
    txt(66, 106, "steady DC: one shove…", "dg-note") +
    txt(218, 106, "…then nothing. blocked.", "dg-note") +
    txt(150, 148, "no electron ever crosses the gap", "dg-note")
  );
}

// r_bias: two equal drops → the middle holds half
function dividerHalf() {
  return svg(300, 172,
    `<line class="dg-hot" stroke-width="2" x1="46" y1="18" x2="120" y2="18"/>` +
    txt(30, 21, "+9 V", "dg-hot-t") +
    `<line class="dg-wire" x1="70" y1="18" x2="70" y2="26"/>` +
    `<path class="dg-part" d="${vres(70, 26, 40)}"/>` +
    txt(84, 44, "510 kΩ", "dg-label", "start") +
    txt(84, 55, "spends 4.5 V", "dg-note", "start") +
    `<line class="dg-wire" x1="70" y1="66" x2="70" y2="80"/>` +
    `<circle class="dg-node" cx="70" cy="82" r="3"/>` +
    `<line class="dg-fam" x1="70" y1="82" x2="262" y2="82" stroke-dasharray="2 4" opacity="0.55"/>` +
    txt(96, 75, "4.5 V", "dg-fam-t", "start") +
    `<path class="dg-sig" d="${sine(160, 82, 96, 15, 2)}"/>` +
    txt(264, 70, "4.6", "dg-note", "start") +
    txt(264, 99, "4.4", "dg-note", "start") +
    `<line class="dg-wire" x1="70" y1="84" x2="70" y2="94"/>` +
    `<path class="dg-part" d="${vres(70, 94, 40)}"/>` +
    txt(84, 112, "510 kΩ", "dg-label", "start") +
    txt(84, 123, "spends the rest", "dg-note", "start") +
    `<line class="dg-wire" x1="70" y1="134" x2="70" y2="142"/>` +
    `<path class="dg-gnd" d="${gnd(70, 142)}"/>` +
    txt(70, 160, "0 V", "dg-note") +
    `<line class="dg-fam" stroke-width="1.2" opacity="0.6" x1="46" y1="30" x2="46" y2="120"/>` +
    arrow(46, 126, 90, 4.5, "dg-arrow-fam") +
    txt(40, 76, "9 µA", "dg-note", "end") +
    txt(150, 170, "two equal drops — the midpoint holds at exactly half", "dg-note")
  );
}

// q_buf: whisper steers, battery pushes, emitter copies
function follower() {
  return svg(300, 186,
    `<line class="dg-hot" stroke-width="2" x1="60" y1="20" x2="250" y2="20"/>` +
    txt(42, 23, "+9 V", "dg-hot-t") +
    `<line class="dg-wire" x1="150" y1="20" x2="150" y2="71"/>` +
    `<line class="dg-fam" stroke-width="2" x1="163" y1="28" x2="163" y2="58"/>` +
    arrow(163, 64, 90, 6, "dg-arrow-fam") +
    txt(172, 40, "the battery's muscle", "dg-note", "start") +
    txt(172, 51, "≈200 electrons", "dg-note", "start") +
    `<circle class="dg-part" cx="150" cy="98" r="27"/>` +
    `<line class="dg-part" stroke-width="2.4" x1="138" y1="84" x2="138" y2="112"/>` +
    `<path class="dg-part" d="M138 92 L152 79 M138 104 L152 117"/>` +
    `<path class="dg-sig" d="${sine(30, 98, 60, 8, 2)}"/>` +
    `<line class="dg-wire" x1="90" y1="98" x2="138" y2="98"/>` +
    txt(60, 118, "in — a whisper", "dg-note") +
    txt(60, 129, "(1 electron)", "dg-note") +
    txt(128, 92, "B", "dg-label", "end") +
    txt(158, 68, "C", "dg-label", "start") +
    txt(165, 116, "E", "dg-label", "start") +
    `<path class="dg-wire" d="M152 117 L162 127 V132 H190" fill="none"/>` +
    `<path class="dg-sig" d="${sine(190, 132, 56, 8, 2)}"/>` +
    `<line class="dg-wire" x1="246" y1="132" x2="264" y2="132"/>` +
    arrow(268, 132, 0, 4.5) +
    txt(272, 148, "out — same wave,", "dg-note", "end") +
    txt(272, 159, "200× the current", "dg-note", "end") +
    `<line class="dg-wire" opacity="0.45" x1="162" y1="132" x2="162" y2="138"/>` +
    `<path class="dg-part" opacity="0.45" d="${vres(162, 138, 26)}"/>` +
    `<path class="dg-gnd" opacity="0.45" d="${gnd(162, 166)}"/>` +
    txt(150, 183, "dragged along 0.6 V below the base — a forced copy", "dg-note")
  );
}

// r_e: metered current crosses 10k → the output voltage appears
function irDrop() {
  return svg(300, 152,
    `<path class="dg-sig" d="${sine(30, 34, 64, 8, 2)}"/>` +
    txt(62, 16, "from the emitter", "dg-note") +
    `<line class="dg-wire" x1="94" y1="34" x2="196" y2="34"/>` +
    `<circle class="dg-node" cx="140" cy="34" r="3"/>` +
    `<path class="dg-sig" d="${sine(196, 34, 56, 8, 2)}"/>` +
    `<line class="dg-wire" x1="252" y1="34" x2="268" y2="34"/>` +
    arrow(272, 34, 0, 4.5) +
    txt(230, 16, "to the next stage", "dg-note") +
    `<line class="dg-wire" x1="140" y1="34" x2="140" y2="46"/>` +
    `<path class="dg-part" d="${vres(140, 46, 42)}"/>` +
    `<line class="dg-wire" x1="140" y1="88" x2="140" y2="98"/>` +
    `<path class="dg-gnd" d="${gnd(140, 98)}"/>` +
    `<line class="dg-fam" stroke-width="1.4" x1="122" y1="44" x2="122" y2="84"/>` +
    arrow(122, 90, 90, 5, "dg-arrow-fam") +
    txt(114, 68, "I", "dg-fam-t", "end") +
    `<path class="dg-fam" fill="none" d="M158 46 h7 v42 h-7"/>` +
    txt(174, 64, "V = I × R", "dg-fam-t", "start") +
    txt(174, 76, "the wave lives here", "dg-note", "start") +
    txt(150, 134, "metered current × 10,000 Ω = the output voltage", "dg-note")
  );
}

// u1: a servo that chases until the sample matches you
function servo() {
  return svg(300, 168,
    txt(150, 14, "rule: shove the output until (−) matches (+)") +
    `<path class="dg-part" fill="none" d="M118 42 L118 118 L202 80 Z"/>` +
    `<path class="dg-sig" d="${sine(42, 62, 52, 6, 2)}"/>` +
    `<line class="dg-wire" x1="94" y1="62" x2="118" y2="62"/>` +
    txt(66, 44, "your signal", "dg-note") +
    txt(126, 66, "+", "dg-label", "start") +
    `<line class="dg-wire" x1="96" y1="98" x2="118" y2="98"/>` +
    txt(126, 102, "−", "dg-label", "start") +
    txt(146, 76, "raw gain", "dg-note") +
    txt(146, 87, "×100,000", "dg-label") +
    `<line class="dg-wire" x1="202" y1="80" x2="222" y2="80"/>` +
    `<path class="dg-sig" d="${sine(222, 80, 52, 18, 2)}"/>` +
    txt(248, 46, "out — up to 41×", "dg-note") +
    `<path class="dg-fam" fill="none" opacity="0.8" d="M212 80 V138 H84 V98 H94"/>` +
    arrow(97, 98, 0, 4.5, "dg-arrow-fam") +
    txt(150, 152, "the sample — divided down to 1/41", "dg-fam-t") +
    txt(150, 165, "it just chases — and the divider sets the race", "dg-note")
  );
}

// r_g: the divider that decides how far the op-amp must run
function ratio() {
  return svg(300, 162,
    `<path class="dg-sig" d="${sine(20, 40, 46, 13, 2)}"/>` +
    txt(43, 16, "output (big)", "dg-note") +
    `<line class="dg-wire" x1="66" y1="40" x2="96" y2="40"/>` +
    `<path class="dg-part" d="${hres(96, 40, 46)}"/>` +
    txt(119, 22, "Drive 500 kΩ", "dg-label") +
    `<line class="dg-wire" x1="142" y1="40" x2="168" y2="40"/>` +
    `<circle class="dg-node" cx="168" cy="40" r="3"/>` +
    `<line class="dg-wire" x1="168" y1="40" x2="204" y2="40"/>` +
    arrow(208, 40, 0, 4.5) +
    `<path class="dg-sig" d="${sine(214, 40, 40, 3, 2)}"/>` +
    txt(236, 18, "(−) hears this", "dg-note") +
    txt(236, 28, "(tiny)", "dg-note") +
    `<line class="dg-wire" x1="168" y1="40" x2="168" y2="52"/>` +
    `<path class="dg-part" d="${vres(168, 52, 40)}"/>` +
    txt(182, 72, "12 kΩ", "dg-label", "start") +
    `<line class="dg-wire" x1="168" y1="92" x2="168" y2="100"/>` +
    `<path class="dg-gnd" d="${gnd(168, 100)}"/>` +
    txt(150, 128, "the sample = 12k / 512k ≈ 1/43 of the output", "dg-label") +
    txt(150, 141, "so the output must swing 43× to catch your signal", "dg-note") +
    txt(150, 157, "gain = 1 + 500k/12k ≈ 43×", "dg-fam-t")
  );
}

// d_pair: the exponential knee at 0.6 V
function knee() {
  const xv = (v) => 40 + (v / 0.8) * 230;
  let d = `M40 130`;
  for (let v = 0; v <= 0.8; v += 0.01) {
    const i = Math.min(96, Math.exp((v - 0.6) / 0.045) * 18);
    d += ` L${P(xv(v))} ${P(130 - i)}`;
  }
  return svg(300, 174,
    `<line class="dg-axis" x1="40" y1="130" x2="272" y2="130"/>` +
    `<line class="dg-axis" x1="40" y1="130" x2="40" y2="30"/>` +
    [0.2, 0.4, 0.8].map((v) => txt(xv(v), 144, v.toFixed(1), "dg-note")).join("") +
    txt(xv(0.6), 144, "0.6", "dg-hot-t") +
    `<line class="dg-thresh" x1="${xv(0.6)}" y1="130" x2="${xv(0.6)}" y2="36"/>` +
    `<path class="dg-fam" stroke-width="2" fill="none" d="${d}"/>` +
    txt(120, 120, "shut", "dg-note") +
    txt(212, 84, "easing", "dg-note", "end") +
    txt(258, 28, "wide open", "dg-note", "end") +
    txt(46, 24, "current through the diode", "dg-note", "start") +
    txt(156, 158, "volts across the diode →", "dg-note") +
    txt(150, 172, "every +60 mV: ×10 current — a curve, not a cliff", "dg-label")
  );
}

// r_drive: what fraction of each cycle the diodes own
function driveFraction() {
  const th = 30, ym = 82;
  return svg(300, 160,
    `<line class="dg-thresh" x1="26" y1="${ym - th}" x2="284" y2="${ym - th}"/>` +
    `<line class="dg-thresh" x1="26" y1="${ym + th}" x2="284" y2="${ym + th}"/>` +
    txt(26, ym - th - 6, "+0.6 V", "dg-hot-t", "start") +
    txt(26, ym + th + 13, "−0.6 V", "dg-hot-t", "start") +
    `<path class="dg-sig" d="${softSine(34, ym, 104, 55, th, 2.5)}"/>` +
    `<path class="dg-sig" d="${softSine(168, ym, 104, 260, th, 2.5)}"/>` +
    txt(86, 24, "low DRIVE") +
    txt(220, 24, "high DRIVE") +
    txt(86, 136, "tips only — nearly clean", "dg-note") +
    txt(220, 136, "the diodes own the wave", "dg-note") +
    txt(155, 154, "gain decides how much of each cycle crosses the line", "dg-note")
  );
}

// r_tone: the RC corner, and the knob that slides it
function rcCorner() {
  const curve = (xc, cls) =>
    `<path class="${cls}" fill="none" stroke-width="2" d="M40 48 H${xc - 16} C ${xc - 2} 48 ${xc + 2} 52 ${xc + 12} 64 L ${xc + 46} 106"/>`;
  return svg(300, 158,
    `<line class="dg-axis" x1="40" y1="112" x2="272" y2="112"/>` +
    `<line class="dg-axis" x1="40" y1="112" x2="40" y2="30"/>` +
    curve(108, "dg-dimline") + curve(206, "dg-fam") +
    txt(70, 126, "100 Hz", "dg-note") +
    txt(108, 126, "500 Hz", "dg-note") +
    txt(206, 126, "5.2 kHz", "dg-note") +
    `<line class="dg-fam" stroke-width="1.2" opacity="0.7" x1="118" y1="36" x2="196" y2="36"/>` +
    arrow(202, 36, 0, 4.5, "dg-arrow-fam") +
    arrow(112, 36, 180, 4.5, "dg-arrow-fam") +
    txt(157, 28, "TONE slides the corner") +
    txt(44, 42, "lows pass", "dg-note", "start") +
    txt(160, 100, "dark", "dg-note", "start") +
    txt(256, 100, "bright", "dg-note", "start") +
    txt(150, 148, "f = 1/(2πRC) — R is the knob")
  );
}

// c_tone: reactance falls as frequency rises
function reactance() {
  const pts = [[55, 40], [85, 56], [115, 70], [145, 81], [175, 90], [205, 96], [235, 100], [262, 103]];
  const d = `M${pts.map((p) => p.join(" ")).join(" L")}`;
  return svg(300, 152,
    `<line class="dg-axis" x1="40" y1="112" x2="272" y2="112"/>` +
    `<line class="dg-axis" x1="40" y1="112" x2="40" y2="26"/>` +
    `<path class="dg-fam" fill="none" stroke-width="2" d="${d}"/>` +
    `<circle class="dg-node" cx="55" cy="40" r="3"/>` +
    txt(66, 36, "72 kΩ at 100 Hz — a wall", "dg-note", "start") +
    `<circle class="dg-node" cx="235" cy="100" r="3"/>` +
    txt(64, 105, "1.4 kΩ at 5 kHz — a drain", "dg-note", "start") +
    `<line class="dg-axis" x1="188" y1="102" x2="228" y2="100"/>` +
    txt(55, 126, "100 Hz", "dg-note") +
    txt(145, 126, "1 kHz", "dg-note") +
    txt(235, 126, "5 kHz", "dg-note") +
    txt(46, 18, "how hard it is to reach ground", "dg-note", "start") +
    txt(150, 146, "X = 1/(2πfC): double the frequency, half the wall")
  );
}

// r_vol: voltage falls down the track; the wiper picks a spot
function potDivider() {
  return svg(300, 172,
    `<path class="dg-sig" d="${sine(18, 30, 50, 10, 2)}"/>` +
    `<line class="dg-wire" x1="68" y1="30" x2="120" y2="30"/>` +
    txt(43, 12, "the full roar", "dg-note") +
    `<rect class="dg-part" fill="none" x="120" y="30" width="16" height="104" rx="5"/>` +
    `<line class="dg-wire" x1="128" y1="134" x2="128" y2="142"/>` +
    `<path class="dg-gnd" d="${gnd(128, 142)}"/>` +
    txt(146, 148, "0 V", "dg-note", "start") +
    `<path class="dg-sig" d="${sine(64, 52, 44, 9, 1.5)}"/>` +
    `<path class="dg-sig" opacity="0.75" d="${sine(64, 78, 44, 5.5, 1.5)}"/>` +
    `<path class="dg-sig" opacity="0.5" d="${sine(64, 104, 44, 2.8, 1.5)}"/>` +
    `<path class="dg-sig" opacity="0.3" d="${sine(64, 126, 44, 0.9, 1.5)}"/>` +
    `<line class="dg-fam" stroke-width="1.6" x1="170" y1="78" x2="142" y2="78"/>` +
    arrow(140, 78, 180, 5, "dg-arrow-fam") +
    `<line class="dg-wire" x1="170" y1="78" x2="196" y2="78"/>` +
    `<path class="dg-sig" d="${sine(196, 78, 48, 5.5, 2)}"/>` +
    `<line class="dg-wire" x1="244" y1="78" x2="262" y2="78"/>` +
    arrow(266, 78, 0, 4.5) +
    txt(226, 100, "OUT — your fraction", "dg-note") +
    txt(150, 168, "voltage falls down the track; the wiper picks a spot", "dg-note")
  );
}

export const DIAGRAMS = {
  "cap-relay": capRelay(),
  "divider-half": dividerHalf(),
  "follower": follower(),
  "ir-drop": irDrop(),
  "servo": servo(),
  "ratio": ratio(),
  "knee": knee(),
  "drive-fraction": driveFraction(),
  "rc-corner": rcCorner(),
  "reactance": reactance(),
  "pot-divider": potDivider(),
};
