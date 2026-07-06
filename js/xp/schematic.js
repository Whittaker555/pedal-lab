// ============================================================
// xp/schematic.js — the breadboard soul of the tour. Each stage
// chapter gets a schematic strip with empty dashed slots wired
// in the classic lab's grammar (series / shunt / rail /
// feedback); parts snap in one at a time, and the copper only
// carries animated current once the stage is built AND the
// reader is standing at or past it.
//
// Also renders the full four-stage circuit for the playground,
// with clickable probe nodes at every stage boundary.
// ============================================================

import { CATALOG, SYMBOLS } from "../catalog.js";

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// hand-tuned positions for the Green Screamer's stages — this is
// a one-pedal design study; the classic board stays generic.
const STRIP = {
  w: 640, h: 252, sig: 150, rail: 40, gndTop: 196,
  layout: {
    buffer: {
      series: { c_in: 150, q_buf: 385 },
      rail: { r_bias: 265 },
      shunt: { r_e: 510 },
    },
    clip: {
      series: { u1: 330 },
      shunt: { r_g: 175 },
      arc: [175, 490],
      feedback: { d_pair: 255, r_drive: 405 },
    },
    tone: {
      series: { r_tone: 250 },
      shunt: { c_tone: 425 },
    },
    level: {
      shunt: { r_vol: 320 },
    },
  },
};

// compact variant for the playground's full-circuit board
const FULL = {
  zoneW: 292, gap: 14, h: 232, sig: 140, rail: 34, gndTop: 180,
  layout: {
    buffer: {
      series: { c_in: 66, q_buf: 178 },
      rail: { r_bias: 122 },
      shunt: { r_e: 240 },
    },
    clip: {
      series: { u1: 150 },
      shunt: { r_g: 78 },
      arc: [78, 226],
      feedback: { d_pair: 115, r_drive: 190 },
    },
    tone: {
      series: { r_tone: 105 },
      shunt: { c_tone: 210 },
    },
    level: {
      shunt: { r_vol: 146 },
    },
  },
};

const gndGlyph = (x, y) =>
  `<path class="sch-gnd" d="M${x - 11} ${y} h22 M${x - 7} ${y + 4.5} h14 M${x - 3} ${y + 9} h6"/>`;

function symbolMarkup(slot, cx, cy, s, vertical) {
  const part = CATALOG[slot.part];
  const rot = vertical ? " rotate(90)" : "";
  const chip = slot.chipText && !vertical
    ? `<text class="sch-chiptext" x="${cx}" y="${cy + 2.5}" text-anchor="middle">${esc(slot.chipText)}</text>`
    : "";
  return `<g class="sch-sym" transform="translate(${cx} ${cy})${rot} scale(${s}) translate(-32 -20)">
    ${SYMBOLS[part.sym]}</g>${chip}`;
}

function slotMarkup(slot, stageId, cx, cy, { s = 0.9, vertical = false, labelSide = false, valueOnly = false, compact = false } = {}) {
  const part = CATALOG[slot.part];
  const bw = (vertical ? 52 : 84) * s + 10;
  const bh = (vertical ? 84 : 52) * s + 10;
  const label = compact || valueOnly ? slot.value : `${part.name.toLowerCase()} · ${slot.value}`;
  const lx = labelSide ? cx + bw / 2 + 8 : cx;
  // vertical parts sit above a ground glyph — drop their label below it
  const ly = labelSide ? cy + 3 : cy + bh / 2 + (vertical ? 22 : 13);
  return `<g class="slot" data-slot="${slot.id}" data-slot-stage="${stageId}" tabindex="0" role="button"
      aria-label="${esc(part.name)} ${esc(slot.value)}">
    <title>${esc(part.name)} · ${esc(slot.value)}</title>
    <rect class="slot-box" x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="7"/>
    ${symbolMarkup(slot, cx, cy, s, vertical)}
    <text class="slot-label" x="${lx}" y="${ly}" ${labelSide ? "" : 'text-anchor="middle"'}>${esc(label)}</text>
  </g>`;
}

// draw one stage's slots + wiring into an <g>, origin at x0
function stageInner(stage, geo, layoutMap, x0, x1, compact) {
  const L = layoutMap[stage.id] || {};
  const { sig, rail, gndTop } = geo;
  const t = [];   // traces under everything
  const el = [];  // slots on top
  const scale = compact ? 0.62 : 0.9;

  // rail segment (only where rail parts live)
  const railXs = Object.values(L.rail || {});
  if (railXs.length) {
    const rx0 = Math.min(...railXs) - (compact ? 34 : 60);
    const rx1 = Math.max(...railXs) + (compact ? 34 : 60);
    t.push(`<line class="sch-rail" x1="${x0 + rx0}" y1="${rail}" x2="${x0 + rx1}" y2="${rail}"/>`);
    t.push(`<text class="sch-rail-label" x="${x0 + rx0}" y="${rail - 7}">+9V</text>`);
  }

  for (const slot of stage.slots) {
    const wire = slot.wire;
    const lx = (L[wire] || {})[slot.id];
    if (lx == null) continue;
    const cx = x0 + lx;

    if (wire === "series") {
      el.push(slotMarkup(slot, stage.id, cx, sig, { s: scale, compact }));
    } else if (wire === "rail") {
      const cy = (rail + sig) / 2 - (compact ? 2 : 4);
      t.push(`<line class="sch-trace thin" x1="${cx}" y1="${rail}" x2="${cx}" y2="${sig}"/>`);
      t.push(`<circle class="sch-solder" cx="${cx}" cy="${rail}" r="3"/>`);
      t.push(`<circle class="sch-solder" cx="${cx}" cy="${sig}" r="3"/>`);
      el.push(slotMarkup(slot, stage.id, cx, cy, { s: scale, vertical: true, labelSide: !compact, compact }));
    } else if (wire === "shunt") {
      const cy = (sig + gndTop) / 2 + (compact ? 6 : 10);
      t.push(`<line class="sch-trace thin" x1="${cx}" y1="${sig}" x2="${cx}" y2="${gndTop + (compact ? 22 : 30)}"/>`);
      t.push(`<circle class="sch-solder" cx="${cx}" cy="${sig}" r="3"/>`);
      t.push(gndGlyph(cx, gndTop + (compact ? 22 : 30)));
      el.push(slotMarkup(slot, stage.id, cx, cy, { s: scale, vertical: true, valueOnly: true, compact }));
    } else if (wire === "feedback") {
      const [a0, a1] = L.arc;
      const apex = compact ? 56 : 62;
      if (!t.some((x) => x.includes("sch-arc")))
        t.push(`<path class="sch-trace thin sch-arc" d="M${x0 + a0} ${sig} C ${x0 + a0} ${apex}, ${x0 + a1} ${apex}, ${x0 + a1} ${sig}"/>
          <circle class="sch-solder" cx="${x0 + a0}" cy="${sig}" r="3"/>
          <circle class="sch-solder" cx="${x0 + a1}" cy="${sig}" r="3"/>`);
      const cy = compact ? 66 : 76;
      el.push(slotMarkup(slot, stage.id, cx, cy, { s: scale * 0.94, compact }));
    }
  }
  return { traces: t, slots: el };
}

// ------------------------------------------------------------
// per-chapter strip
// ------------------------------------------------------------

export function renderStrip(stage) {
  const geo = STRIP;
  const { w, h, sig } = geo;
  const inner = stageInner(stage, geo, geo.layout, 0, w, false);
  return `<svg class="sch" viewBox="0 0 ${w} ${h}" role="group"
      aria-label="Schematic for the ${esc(stage.name)} stage">
    <line class="sch-trace main" x1="30" y1="${sig}" x2="${w - 30}" y2="${sig}"/>
    <path class="sch-flow" data-flowstage="${stage.id}" d="M30 ${sig} H${w - 30}"/>
    <circle class="sch-node" cx="30" cy="${sig}" r="4.5"/>
    <circle class="sch-node" cx="${w - 30}" cy="${sig}" r="4.5"/>
    <text class="sch-io" x="30" y="${sig + 24}">in</text>
    <text class="sch-io" x="${w - 30}" y="${sig + 24}" text-anchor="end">out</text>
    ${inner.traces.join("")}
    ${inner.slots.join("")}
  </svg>`;
}

// ------------------------------------------------------------
// playground full circuit
// ------------------------------------------------------------

const PROBE_AFTER = { buffer: "buffer", clip: "clip", tone: "tone", level: "out" };

export function renderFullCircuit(pedal) {
  const geo = FULL;
  const { zoneW, gap, h, sig } = geo;
  const m = 64;
  const W = m * 2 + pedal.stages.length * zoneW + (pedal.stages.length - 1) * gap;
  const parts = [];

  parts.push(`<line class="sch-trace main" x1="18" y1="${sig}" x2="${W - 18}" y2="${sig}"/>`);

  // IN jack + probe
  parts.push(`<circle class="sch-jack" cx="26" cy="${sig}" r="9"/>`);
  parts.push(`<text class="sch-io" x="26" y="${sig + 30}" text-anchor="middle">IN</text>`);
  parts.push(probeNode(48, sig, "in", "•"));

  pedal.stages.forEach((stage, i) => {
    const x0 = m + i * (zoneW + gap);
    const x1 = x0 + zoneW;
    parts.push(`<g class="sch-zone" data-zone="${stage.id}">
      <rect class="sch-zone-box" x="${x0}" y="16" width="${zoneW}" height="${h - 46}" rx="9"/>
      <text class="sch-zone-name" x="${x0 + 9}" y="${h - 38}">${String(i + 1).padStart(2, "0")} · ${esc(stage.name.toUpperCase())}</text>
      <path class="sch-flow" data-flowstage="${stage.id}" d="M${x0 - gap / 2 - (i === 0 ? m - 48 : 0)} ${sig} H${x1 + gap / 2}"/>
      ${(() => { const inn = stageInner(stage, geo, geo.layout, x0, x1, true); return inn.traces.join("") + inn.slots.join(""); })()}
    </g>`);
    // probe node after this stage
    const probe = PROBE_AFTER[stage.id];
    if (probe && probe !== "out") parts.push(probeNode(x1 + gap / 2, sig, probe, ""));
  });

  // OUT jack + probe
  parts.push(probeNode(W - 46, sig, "out", ""));
  parts.push(`<circle class="sch-jack" cx="${W - 26}" cy="${sig}" r="9"/>`);
  parts.push(`<text class="sch-io" x="${W - 26}" y="${sig + 30}" text-anchor="middle">OUT</text>`);

  return `<svg class="sch sch-full" viewBox="0 0 ${W} ${h}" role="group"
      aria-label="The full Green Screamer circuit">${parts.join("")}</svg>`;
}

function probeNode(x, y, probe, _) {
  return `<g class="sch-probe" data-schprobe="${probe}" tabindex="0" role="button"
      aria-label="Probe the signal at ${probe === "in" ? "the input" : probe === "out" ? "the output" : "after the " + probe + " stage"}">
    <circle class="sch-probe-ring" cx="${x}" cy="${y}" r="8"/>
    <circle class="sch-probe-dot" cx="${x}" cy="${y}" r="3.2"/>
  </g>`;
}

// ------------------------------------------------------------
// state painting — cheap class toggles, no re-render
// ------------------------------------------------------------

// host: element containing one or more .sch svgs
export function paintSchematic(host, { placed, hintId, liveStages, builtStages }) {
  host.querySelectorAll(".slot").forEach((el) => {
    const id = el.dataset.slot;
    el.classList.toggle("filled", placed.has(id));
    el.classList.toggle("hint", id === hintId);
  });
  host.querySelectorAll(".sch-flow").forEach((el) => {
    el.classList.toggle("on", liveStages.has(el.dataset.flowstage));
  });
  host.querySelectorAll(".sch-zone").forEach((el) => {
    el.classList.toggle("live", liveStages.has(el.dataset.zone));
    el.classList.toggle("built", builtStages ? builtStages.has(el.dataset.zone) : false);
  });
}
