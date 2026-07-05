// ============================================================
// board.js — renders the PCB as SVG: silkscreen, rails, jacks,
// stage zones, schematic-symbol slots, copper traces, and the
// animated "electricity" overlay. Re-rendered wholesale on
// every placement (cheap); main.js drives flow classes.
//
// Wiring grammar (slot.wire):
//   series   — sits on the signal line
//   shunt    — hangs below, trace down to the GND rail
//   rail     — lives up by the +9V rail
//   feedback — perches on an arc from stage-out back to stage-in
// ============================================================

import { SYMBOLS, CATALOG } from "./catalog.js";

export const VIEW_W = 1180;
export const VIEW_H = 440;

const SIG_Y = 258;
const RAIL_Y = 52;
const GND_Y = 400;
const ZONE_X0 = 110;
const ZONE_X1 = 1070;
const ZONE_Y0 = 92;
const ZONE_Y1 = 378;
const GAP = 16;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function zoneRects(pedal) {
  const n = pedal.stages.length;
  const zw = (ZONE_X1 - ZONE_X0 - (n - 1) * GAP) / n;
  return pedal.stages.map((stage, i) => ({
    stage,
    x: ZONE_X0 + i * (zw + GAP),
    w: zw,
  }));
}

function symbolAt(slot, cx, cy, scale) {
  const part = CATALOG[slot.part];
  const s = scale;
  const chip = slot.chipText
    ? `<text x="${cx}" y="${cy + 2.5}" text-anchor="middle"
         style="font-family:var(--font-mono);font-size:7px;letter-spacing:.04em"
         fill="currentColor" stroke="none">${esc(slot.chipText)}</text>`
    : "";
  return `<g class="slot-sym" transform="translate(${cx - 32 * s} ${cy - 20 * s}) scale(${s})">
    ${SYMBOLS[part.sym]}</g>${chip}`;
}

function slotMarkup(slot, stage, cx, cy, scale, placed) {
  const part = CATALOG[slot.part];
  const filled = placed.has(slot.id);
  const bw = 84 * scale + 8;
  const bh = 52 * scale + 8;
  const label = filled ? slot.value : part.name.toLowerCase();
  return `<g class="slot ${filled ? "filled" : "empty"}" data-slot="${slot.id}" data-stage="${stage.id}" tabindex="0" role="button"
      aria-label="${esc(part.name)} — ${filled ? "placed, click for info" : "empty slot"}">
    <title>${esc(part.name)}${filled ? " · " + esc(slot.value) : ""}</title>
    <rect class="slot-box" x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="8"/>
    ${filled ? `<g class="slot-pop">${symbolAt(slot, cx, cy, scale)}</g>` : symbolAt(slot, cx, cy, scale)}
    <text class="slot-label" x="${cx}" y="${cy + bh / 2 + 12}">${esc(label)}</text>
  </g>`;
}

export function renderBoard(pedal, placed, builtStages) {
  const zones = zoneRects(pedal);
  const parts = [];
  const flows = [];
  const slots = [];
  const traces = [];
  const solder = [];

  // --- static traces: signal line, rails, bypass wire ---
  traces.push(`<line class="rail v9" x1="100" y1="${RAIL_Y}" x2="1080" y2="${RAIL_Y}"/>`);
  traces.push(`<text class="rail-label v9" x="46" y="${RAIL_Y + 4}">+9V</text>`);
  traces.push(`<line class="rail gnd" x1="100" y1="${GND_Y}" x2="1080" y2="${GND_Y}"/>`);
  traces.push(`<text class="rail-label gnd" x="42" y="${GND_Y + 4}">GND</text>`);
  // ground hatches
  for (let hx = 120; hx <= 1060; hx += 120)
    traces.push(`<path class="rail gnd" style="opacity:.45" d="M${hx} ${GND_Y}l-7 9M${hx + 8} ${GND_Y}l-7 9"/>`);

  traces.push(`<path class="trace" d="M66 ${SIG_Y} H1114"/>`);
  const BYP = `M38 ${SIG_Y} H26 V418 H1154 V${SIG_Y} H1142`;
  traces.push(`<path class="trace thin" style="opacity:.5" d="${BYP}"/>`);
  flows.push(`<path class="flow bypass-wire" data-flow="bypass" d="${BYP}"/>`);

  // --- flow segments per stage (+ lead-in / lead-out) ---
  const firstX = zones[0].x;
  const lastZone = zones[zones.length - 1];
  flows.push(`<path class="flow" data-flow="lead" d="M66 ${SIG_Y} H${firstX}"/>`);
  zones.forEach(({ stage, x, w }, i) => {
    const x0 = i === 0 ? x : x - GAP / 2;
    const x1 = i === zones.length - 1 ? x + w : x + w + GAP / 2;
    flows.push(`<path class="flow" data-flow="${stage.id}" data-kind="stage" d="M${x0} ${SIG_Y} H${x1}"/>`);
  });
  flows.push(`<path class="flow" data-flow="tail" d="M${lastZone.x + lastZone.w} ${SIG_Y} H1114"/>`);

  // --- jacks + LED ---
  const jack = (cx, label) => `
    <circle class="jack-ring" cx="${cx}" cy="${SIG_Y}" r="14"/>
    <circle class="jack-tip" cx="${cx}" cy="${SIG_Y}" r="4.5"/>
    <text class="jack-label" x="${cx}" y="${SIG_Y + 38}">${label}</text>`;
  parts.push(jack(52, "IN"), jack(1128, "OUT"));
  const allBuilt = pedal.stages.every((s) => builtStages.has(s.id));
  parts.push(`<circle class="${allBuilt ? "led-on" : "led-off"}" cx="1128" cy="${SIG_Y - 42}" r="6"/>`);
  parts.push(`<text class="silk-text" style="font-size:8px" x="1116" y="${SIG_Y - 56}">PWR</text>`);
  solder.push(`<circle class="solder" cx="66" cy="${SIG_Y}" r="4"/>`, `<circle class="solder" cx="1114" cy="${SIG_Y}" r="4"/>`);

  // --- IN / OUT probe scopes in the margins ---
  const scopeFO = (x, y, w, h, probe) =>
    `<foreignObject x="${x}" y="${y}" width="${w}" height="${h}">
      <canvas xmlns="http://www.w3.org/1999/xhtml" class="scope" data-probe="${probe}"
        width="${Math.round(w * 2)}" height="${Math.round(h * 2)}"></canvas>
    </foreignObject>`;
  parts.push(scopeFO(14, 96, 84, 46, "in"));
  parts.push(`<text class="silk-text" style="font-size:8px" x="16" y="156">PROBE·IN</text>`);
  parts.push(scopeFO(1082, 96, 84, 46, "out"));
  parts.push(`<text class="silk-text" style="font-size:8px" x="1084" y="156">PROBE·OUT</text>`);

  // --- stage zones ---
  zones.forEach(({ stage, x, w }, idx) => {
    const built = builtStages.has(stage.id);
    const bySeries = stage.slots.filter((s) => s.wire === "series");
    const byShunt = stage.slots.filter((s) => s.wire === "shunt");
    const byRail = stage.slots.filter((s) => s.wire === "rail");
    const byFb = stage.slots.filter((s) => s.wire === "feedback");

    const inner = [];
    inner.push(`<rect class="stage-zone" x="${x}" y="${ZONE_Y0}" width="${w}" height="${ZONE_Y1 - ZONE_Y0}" rx="10"/>`);
    inner.push(`<text class="stage-name" x="${x + 10}" y="${ZONE_Y1 - 10}">${esc(stage.name)}</text>`);
    inner.push(`<text class="stage-step" x="${x + w - 10}" y="${ZONE_Y1 - 10}" text-anchor="end">${idx + 1}/${zones.length}</text>`);

    // stage scope, top-right; leave room for rail slots top-left
    const railRoomNeeded = byRail.length * 76 + 20;
    let scw = Math.min(150, byRail.length ? w - railRoomNeeded - 12 : w - 16);
    scw = Math.max(scw, 88);
    inner.push(scopeFO(x + w - scw - 8, 98, scw, 52, stage.id));

    // rail slots
    byRail.forEach((slot, i) => {
      const s = 0.78;
      const cx = x + 14 + 38 + i * 76;
      const cy = 124;
      inner.push(`<path class="trace thin" d="M${cx} ${cy - 22} V${RAIL_Y}"/>`);
      solder.push(`<circle class="solder" cx="${cx}" cy="${RAIL_Y}" r="3.5"/>`);
      slots.push(slotMarkup(slot, stage, cx, cy, s, placed));
    });

    // feedback arc + slots
    if (byFb.length) {
      const x1 = x + 18, x2 = x + w - 18;
      inner.push(`<path class="trace thin" d="M${x1} ${SIG_Y} C ${x1} 150, ${x2} 150, ${x2} ${SIG_Y}"/>`);
      solder.push(`<circle class="solder" cx="${x1}" cy="${SIG_Y}" r="3.5"/>`, `<circle class="solder" cx="${x2}" cy="${SIG_Y}" r="3.5"/>`);
      if (byFb.length === 1) {
        slots.push(slotMarkup(byFb[0], stage, (x1 + x2) / 2, 177, 0.85, placed));
      } else {
        const fr = [0.216, 0.784];
        byFb.forEach((slot, i) => {
          const cx = x1 + (x2 - x1) * fr[i] + (i === 0 ? 6 : -6);
          slots.push(slotMarkup(slot, stage, cx, 190, 0.8, placed));
        });
      }
    }

    // series slots, on the signal line
    bySeries.forEach((slot, i) => {
      const cx = x + 14 + ((w - 28) * (i + 0.5)) / bySeries.length;
      const s = bySeries.length >= 3 ? 0.85 : 1;
      slots.push(slotMarkup(slot, stage, cx, SIG_Y, s, placed));
    });

    // shunt slots, hanging to ground
    byShunt.forEach((slot, i) => {
      const cx = x + w / 2 + (i - (byShunt.length - 1) / 2) * 96;
      const cy = 316;
      inner.push(`<path class="trace thin" d="M${cx} ${SIG_Y} V${cy - 22} M${cx} ${cy + 22} V${GND_Y}"/>`);
      solder.push(
        `<circle class="solder" cx="${cx}" cy="${SIG_Y}" r="3.5"/>`,
        `<circle class="solder" cx="${cx}" cy="${GND_Y}" r="3.5"/>`
      );
      slots.push(slotMarkup(slot, stage, cx, cy, 0.9, placed));
    });

    parts.push(`<g class="stage ${built ? "built" : ""}" data-stage="${stage.id}">${inner.join("")}</g>`);
  });

  // --- chrome: PCB, screws, silkscreen ---
  const chrome = `
    <rect class="pcb-body" x="10" y="10" width="${VIEW_W - 20}" height="${VIEW_H - 20}" rx="18"/>
    <g class="pcb-holes">
      <circle cx="32" cy="32" r="7"/><circle cx="${VIEW_W - 32}" cy="32" r="7"/>
      <circle cx="32" cy="${VIEW_H - 32}" r="7"/><circle cx="${VIEW_W - 32}" cy="${VIEW_H - 32}" r="7"/>
    </g>
    <text class="silk-title" style="font-size:9px" x="52" y="30">STOMPBOX LAB · ${esc(pedal.name)} · REV 1.1</text>
    <text class="silk-title" style="font-size:9px" x="${VIEW_W - 52}" y="30" text-anchor="end">SOLDER-FREE ZONE</text>`;

  return `<svg class="board-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" xmlns="http://www.w3.org/2000/svg"
      role="img" aria-label="Circuit board for ${esc(pedal.name)}">
    ${chrome}
    <g class="layer-traces">${traces.join("")}</g>
    <g class="layer-flows">${flows.join("")}</g>
    <g class="layer-solder">${solder.join("")}</g>
    <g class="layer-parts">${parts.join("")}</g>
    <g class="layer-slots">${slots.join("")}</g>
  </svg>`;
}

// main.js calls this whenever playing / bypass / built-set changes:
// energized copper for built stages, faint jumper glow elsewhere.
export function updateFlow(svgRoot, pedal, builtStages, playing, bypass) {
  const segs = svgRoot.querySelectorAll(".flow");
  segs.forEach((seg) => {
    seg.classList.remove("on", "dim");
    if (!playing) return;
    const id = seg.dataset.flow;
    if (id === "bypass") {
      if (bypass) seg.classList.add("on");
      return;
    }
    if (bypass) return; // signal is taking the bottom wire
    if (id === "lead" || id === "tail") {
      seg.classList.add("on");
    } else {
      seg.classList.add(builtStages.has(id) ? "on" : "dim");
    }
  });
}
