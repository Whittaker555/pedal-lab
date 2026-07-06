// ============================================================
// xp/pedal.js — the Green Screamer itself (SVG enclosure with
// live HTML knobs + stomp), and the rotary knob widget shared
// by the pedal faces and the big chapter consoles.
// ============================================================

export function fmtKnob(def, v) {
  const val = def.log
    ? def.min * Math.pow(def.max / def.min, v)
    : def.min + (def.max - def.min) * v;
  switch (def.unit) {
    case "×": return `${val.toFixed(1)}×`;
    case "Hz": return val >= 1000 ? `${(val / 1000).toFixed(1)} kHz` : `${Math.round(val)} Hz`;
    default: return `${Math.round(val)}%`;
  }
}

// A rotary knob. get/set speak normalized 0..1; every knob for
// the same parameter stays in sync because paint() reads get().
export function makeKnob(def, { get, set, size }) {
  const el = document.createElement("div");
  el.className = "knob";
  if (size) el.dataset.size = size;
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  el.setAttribute("aria-label", def.label);
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  el.innerHTML = `
    <div class="knob-dial"><span class="knob-ptr"></span></div>
    <span class="knob-name">${def.label.toUpperCase()}</span>
    <span class="knob-val"></span>`;
  const dial = el.querySelector(".knob-dial");
  const ptr = el.querySelector(".knob-ptr");
  const valEl = el.querySelector(".knob-val");

  const paint = () => {
    const v = get();
    dial.style.setProperty("--pct", `${(v * 75).toFixed(1)}%`);
    ptr.style.setProperty("--rot", `${(-135 + v * 270).toFixed(1)}deg`);
    valEl.textContent = fmtKnob(def, v);
    el.setAttribute("aria-valuenow", String(Math.round(v * 100)));
    el.setAttribute("aria-valuetext", fmtKnob(def, v));
  };

  let drag = null;
  dial.addEventListener("pointerdown", (e) => {
    drag = { y: e.clientY, v: get() };
    dial.setPointerCapture(e.pointerId);
  });
  dial.addEventListener("pointermove", (e) => {
    if (!drag) return;
    set(Math.min(1, Math.max(0, drag.v + (drag.y - e.clientY) / 150)));
  });
  dial.addEventListener("pointerup", () => (drag = null));
  dial.addEventListener("dblclick", () => set(def.value));
  el.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") { set(Math.min(1, get() + 0.05)); e.preventDefault(); }
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") { set(Math.max(0, get() - 0.05)); e.preventDefault(); }
  });

  paint();
  return { el, paint, id: def.id };
}

// ------------------------------------------------------------
// The enclosure. Knobs + LED + stomp are HTML overlaid on the
// SVG so they share the exact interaction code everywhere.
// ------------------------------------------------------------

const screw = (x, y) => `
  <g transform="translate(${x} ${y})">
    <circle r="7.5" fill="url(#pgScrew)" stroke="#10251a" stroke-width="1.2"/>
    <line x1="-4" y1="0" x2="4" y2="0" stroke="#22402f" stroke-width="1.8" transform="rotate(${(x * 7 + y) % 90})"/>
  </g>`;

const PEDAL_SVG = `
<svg viewBox="0 0 300 520" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="pgBody" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#4cb981"/>
      <stop offset="0.45" stop-color="#33925f"/>
      <stop offset="1" stop-color="#226e48"/>
    </linearGradient>
    <radialGradient id="pgScrew" cx="0.35" cy="0.3" r="1">
      <stop offset="0" stop-color="#d7dfd3"/>
      <stop offset="1" stop-color="#6d7a6e"/>
    </radialGradient>
    <linearGradient id="pgPlate" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7f0da"/>
      <stop offset="1" stop-color="#e2d7b4"/>
    </linearGradient>
  </defs>

  <rect x="8" y="8" width="284" height="504" rx="30" fill="url(#pgBody)" stroke="#0d2418" stroke-width="2.5"/>
  <rect x="15" y="15" width="270" height="490" rx="24" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.4"/>
  <rect x="8" y="8" width="284" height="504" rx="30" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="1" transform="translate(2 3)" opacity="0.4"/>

  <!-- jacks -->
  <rect x="0" y="150" width="9" height="30" rx="3" fill="#141a15"/>
  <rect x="291" y="150" width="9" height="30" rx="3" fill="#141a15"/>

  ${screw(28, 28)}${screw(272, 28)}${screw(28, 492)}${screw(272, 492)}

  <!-- knob recesses -->
  <circle cx="66" cy="86" r="40" fill="rgba(0,0,0,0.16)"/>
  <circle cx="150" cy="86" r="40" fill="rgba(0,0,0,0.16)"/>
  <circle cx="234" cy="86" r="40" fill="rgba(0,0,0,0.16)"/>

  <!-- LED recess -->
  <circle cx="150" cy="169" r="10" fill="#0b120c" stroke="rgba(255,255,255,0.14)"/>

  <!-- brand plate -->
  <rect x="34" y="192" width="232" height="152" rx="10" fill="url(#pgPlate)" stroke="#17402b" stroke-width="1.6"/>
  <text x="150" y="248" text-anchor="middle" fill="#1d5c3c"
    style="font-family:'Big Shoulders',sans-serif;font-weight:900;font-size:46px;letter-spacing:1px">GREEN</text>
  <text x="150" y="296" text-anchor="middle" fill="#1d5c3c"
    style="font-family:'Big Shoulders',sans-serif;font-weight:900;font-size:46px;letter-spacing:1px">SCREAMER</text>
  <path d="M64 316 h36 l7-14 9 28 8-22 5 8 h36" fill="none" stroke="#37a06b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(43 0)"/>
  <text x="150" y="334" text-anchor="middle" fill="#55604f"
    style="font-family:'Sometype Mono',monospace;font-size:9.5px;letter-spacing:2px">OVERDRIVE · THE POLITE PUSH</text>

  <!-- footswitch surround -->
  <circle cx="150" cy="395" r="66" fill="rgba(0,0,0,0.16)"/>
  <circle cx="150" cy="395" r="66" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1.2"/>

  <text x="150" y="493" text-anchor="middle" fill="rgba(240,255,244,0.4)"
    style="font-family:'Sometype Mono',monospace;font-size:8.5px;letter-spacing:3px">TRUE BYPASS</text>
</svg>`;

// knob centers in enclosure coords: (66,86) (150,86) (234,86), dial Ø 78
const KNOB_POS = { drive: "p-drive", tone: "p-tone", level: "p-level" };

export function buildPedal(host, { defs, get, set, onStomp, isEngaged }) {
  const root = document.createElement("div");
  root.className = "pedal";
  root.innerHTML = PEDAL_SVG;

  const knobs = defs.map((def) => {
    const k = makeKnob(def, { get: () => get(def.id), set: (v) => set(def.id, v) });
    k.el.classList.add(KNOB_POS[def.id] || "");
    root.appendChild(k.el);
    return k;
  });

  const led = document.createElement("i");
  led.className = "pedal-led";
  root.appendChild(led);

  const stomp = document.createElement("button");
  stomp.className = "pedal-stomp";
  stomp.setAttribute("aria-label", "Bypass footswitch");
  stomp.title = "True bypass — A/B against the dry signal";
  stomp.addEventListener("click", onStomp);
  root.appendChild(stomp);

  host.appendChild(root);

  const sync = () => {
    knobs.forEach((k) => k.paint());
    led.classList.toggle("on", isEngaged());
  };
  sync();
  return { root, knobs, sync };
}
