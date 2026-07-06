// ============================================================
// xp/main.js — the Green Screamer tour. One idea runs the whole
// page: scrolling moves you through the circuit. Each stage
// chapter powers its stage into the live audio graph when you
// reach it (and back out when you scroll above it), so what you
// hear is the signal exactly where you're standing.
//
// Reuses the classic lab's Engine (audio.js), pedal content
// (pedals.js) and schematic diagrams (diagrams.js) untouched.
// ============================================================

import { Engine } from "../audio.js";
import { pedalById } from "../pedals.js";
import { CATALOG, SYMBOLS } from "../catalog.js";
import { DIAGRAMS } from "../diagrams.js";
import { makeKnob, buildPedal, fmtKnob } from "./pedal.js";
import { createViz } from "./viz.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const expmap = (t, a, b) => a * Math.pow(b / a, clamp(t, 0, 1));

const PEDAL = pedalById("overdrive");
const STAGE_ORDER = PEDAL.stages.map((s) => s.id); // buffer, clip, tone, level

const state = {
  knobs: {},
  stagesOn: new Set(),
  bypass: false,
  source: "riff",
  probe: "out",
};
PEDAL.knobs.forEach((k) => (state.knobs[k.id] = k.value));
// tour default: enough output to feel it, not enough to worry the
// output-protection watchdog while the riff loops unattended
state.knobs.level = 0.5;

const engine = new Engine();
engine.openPedal(PEDAL, () => ({
  knobs: { ...state.knobs },
  stagesOn: new Set(state.stagesOn),
  bypass: state.bypass,
  mode: "a",
}));

// audio unlocks on the first real gesture.
// The tour runs stages without a volume pot until chapter 05, so a
// clipped wave meets the output watchdog at unity gain — trim the
// master a touch so the guided ride never trips the relay on its
// own. Deliberately cranking LEVEL in the playground still can.
const origBootstrap = engine.bootstrap.bind(engine);
engine.bootstrap = () => {
  origBootstrap();
  if (engine.master) engine.master.gain.value = 0.58;
};
const boot = () => engine.bootstrap();
document.addEventListener("pointerdown", boot, { once: true, capture: true });
document.addEventListener("keydown", boot, { once: true, capture: true });

// ============================================================
// knobs — every widget for a parameter repaints from one place
// ============================================================

const knobWidgets = []; // {id, paint}
const toneHz = () => expmap(state.knobs.tone, 500, 5200);

function setKnob(id, v) {
  state.knobs[id] = clamp(v, 0, 1);
  engine.setKnobs(state.knobs);
  knobWidgets.forEach((w) => w.id === id && w.paint());
  paintEquations();
}

function paintEquations() {
  const eqGain = $("#eqGain");
  if (eqGain) {
    const rk = Math.round(state.knobs.drive * 500);
    const gainX = Math.round(1 + (state.knobs.drive * 500) / 12);
    eqGain.textContent = `${gainX}×`;
    $("#eqNote").textContent =
      gainX <= 2
        ? `drive at zero: 1 + 0/12k = 1× — momentarily a very expensive buffer`
        : `Rdrive ≈ ${rk} kΩ — everything past ±0.6 V is folded into the shoulders`;
  }
  const eqTone = $("#eqTone");
  if (eqTone) {
    const f = toneHz();
    eqTone.textContent = f >= 1000 ? `${(f / 1000).toFixed(1)} kHz` : `${Math.round(f)} Hz`;
  }
}

function mountKnob(slot) {
  const id = slot.dataset.knob;
  const def = PEDAL.knobs.find((k) => k.id === id);
  const w = makeKnob(def, {
    get: () => state.knobs[id],
    set: (v) => setKnob(id, v),
    size: slot.dataset.size,
  });
  slot.appendChild(w.el);
  knobWidgets.push(w);
}
$$(".knob-slot").forEach(mountKnob);

// ============================================================
// the pedals (hero + playground) — same state, same knobs
// ============================================================

function mountPedal(hostId) {
  const host = $(hostId);
  if (!host) return;
  const p = buildPedal(host, {
    defs: PEDAL.knobs,
    get: (id) => state.knobs[id],
    set: (id, v) => setKnob(id, v),
    onStomp: () => setBypass(!state.bypass),
    isEngaged: () => !state.bypass,
  });
  p.knobs.forEach((k) => knobWidgets.push(k));
  pedalFaces.push(p);
}
const pedalFaces = [];
mountPedal("#heroPedal");
mountPedal("#playPedal");

// ============================================================
// transport: play / strum / source / bypass
// ============================================================

function paintTransport() {
  const playing = engine.playing;
  $("#dockPlay").classList.toggle("playing", playing);
  $("#dockPlayIcon").setAttribute("d", playing ? "M3 3h10v10H3z" : "M4 2l10 6-10 6z");
  const hero = $("#heroPlay");
  hero.classList.toggle("playing", playing);
  hero.innerHTML = playing
    ? `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h10v10H3z"/></svg> SOUND ON — SCROLL ↓`
    : `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2l10 6-10 6z"/></svg> POWER ON`;
}

function togglePlay() {
  engine.bootstrap();
  engine.setPlaying(!engine.playing);
  paintTransport();
}
$("#dockPlay").addEventListener("click", togglePlay);
$("#heroPlay").addEventListener("click", togglePlay);
$("#dockStrum").addEventListener("click", () => { engine.bootstrap(); engine.strum(); });
const chStrum = $("#chStrum");
if (chStrum) chStrum.addEventListener("click", () => { engine.bootstrap(); engine.strum(); });

function setSource(src) {
  state.source = src;
  engine.setSource(src);
  $$("#dockSrc button, #chSrc button").forEach((b) =>
    b.classList.toggle("on", b.dataset.src === src));
}
$$("#dockSrc, #chSrc").forEach((seg) =>
  seg.addEventListener("click", (e) => {
    const b = e.target.closest("[data-src]");
    if (b) setSource(b.dataset.src);
  }));

function setBypass(b) {
  state.bypass = b;
  engine.setBypass(b);
  $("#dockLed").classList.toggle("on", !b);
  $("#dockStompLbl").textContent = b ? "bypassed" : "engaged";
  const led = $("#bigStompLed");
  if (led) {
    led.classList.toggle("on", !b);
    $("#bigStompLbl").textContent = b ? "BYPASSED — THE DRY TRUTH" : "ENGAGED — STOMP TO COMPARE";
  }
  pedalFaces.forEach((p) => p.sync());
}
$("#dockStomp").addEventListener("click", () => setBypass(!state.bypass));
const bigStomp = $("#bigStomp");
if (bigStomp) bigStomp.addEventListener("click", () => setBypass(!state.bypass));
setBypass(false);

// ============================================================
// scroll = position in the circuit
// ============================================================

const chapters = $$("main .ch");
const stageOfChapter = new Map(chapters.map((el) => [el, el.dataset.stage || null]));
const visible = new Map();

function applyStages() {
  // deepest visible chapter wins; every stage at or above it is live
  let deepest = -1;
  chapters.forEach((el, i) => { if (visible.get(el)) deepest = i; });
  const want = new Set();
  for (let i = 0; i <= deepest; i++) {
    const st = stageOfChapter.get(chapters[i]);
    if (st) want.add(st);
  }
  // playground = everything on
  if (deepest >= 0 && chapters[deepest].dataset.ch === "play")
    STAGE_ORDER.forEach((s) => want.add(s));

  for (const sid of STAGE_ORDER) {
    const on = want.has(sid);
    if (state.stagesOn.has(sid) === on) continue;
    on ? state.stagesOn.add(sid) : state.stagesOn.delete(sid);
    engine.setStage(sid, on);
    const lamp = $(`.stage-lamp[data-lamp="${sid}"]`);
    if (lamp) {
      lamp.classList.toggle("live", on);
      lamp.querySelector("i").nextSibling.textContent = on ? "STAGE LIVE" : "waiting for you";
    }
  }

  // dock map: lit = powered, here = where you are
  const hereNode = deepest >= 0 ? chapters[deepest].dataset.node : null;
  const reachedNodes = new Set(["in"]);
  state.stagesOn.forEach((s) => reachedNodes.add(s));
  if (hereNode === "out") reachedNodes.add("out");
  $$("#dockMap li").forEach((li) => {
    const btn = li.querySelector("button");
    li.classList.toggle("lit", reachedNodes.has(btn.dataset.node));
    li.classList.toggle("here", btn.dataset.node === hereNode);
  });

  chapters.forEach((el, i) => el.classList.toggle("is-reached", i <= deepest));
}

const chObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => visible.set(e.target, e.isIntersecting));
    applyStages();
  },
  { rootMargin: "-30% 0px -30% 0px" }
);
chapters.forEach((el) => { visible.set(el, false); chObserver.observe(el); });

$("#dockMap").addEventListener("click", (e) => {
  const b = e.target.closest("[data-goto]");
  if (b) $(`#${b.dataset.goto}`).scrollIntoView({ behavior: "smooth", block: "start" });
});

// ============================================================
// part drawers — the deep teaching content, from pedals.js
// ============================================================

function partDrawer(slot) {
  const part = CATALOG[slot.part];
  const d = slot.deep;
  const deepHTML = d
    ? `<div class="part-deep"><div class="part-deep-grid">
        <div>
          <p class="pd-k">⚡ what the electricity is doing</p>
          ${d.electricity.map((p) => `<p>${p}</p>`).join("")}
        </div>
        <div>
          ${d.diagram && DIAGRAMS[d.diagram] ? `<div class="pd-diagram">${DIAGRAMS[d.diagram]}</div>` : ""}
          <p class="pd-k green">${d.numbersLabel || "why this value"}</p>
          <p>${d.numbers}</p>
          <p class="pd-k" style="color:var(--red)">without it</p>
          <div class="pd-without"><p>${d.without}</p></div>
        </div>
      </div></div>`
    : "";
  return `<details class="part">
    <summary>
      <span class="part-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
      <span class="part-id">
        <span class="part-name">${part.name}</span><span class="part-val">${slot.value}</span>
        <p class="part-role">${slot.role}</p>
      </span>
      ${d ? `<span class="part-zap">FULL STORY</span>` : ""}
      <span class="part-open-ind">▸</span>
    </summary>
    ${deepHTML}
  </details>`;
}

$$(".parts").forEach((host) => {
  const stage = PEDAL.stages.find((s) => s.id === host.dataset.parts);
  if (stage) host.innerHTML = stage.slots.map(partDrawer).join("");
});

// inline field-sketch diagrams
$$(".dg-host").forEach((host) => {
  const d = DIAGRAMS[host.dataset.diagram];
  if (d) host.innerHTML = d;
});

// tips → field-note cards. The first classic-lab tip talks about
// the parts bin, which doesn't exist here — swap it for the tour.
const XP_TIPS = [
  "Scroll back up mid-riff. Stages drop out of the audio as you leave them — the circuit is only ever what you've traveled through.",
  ...PEDAL.tips.slice(1),
];
const tipsHost = $("#tips");
if (tipsHost)
  tipsHost.innerHTML = XP_TIPS
    .map((t, i) => `<div class="tip"><b>TRY ${String(i + 1).padStart(2, "0")}</b>${t}</div>`)
    .join("");

// ============================================================
// instruments
// ============================================================

const vizHooks = {
  getDrive: () => state.knobs.drive,
  getToneHz: toneHz,
  onConduct: (amt) => {
    const up = $("#diodeUp"), dn = $("#diodeDn");
    if (!up) return;
    up.classList.toggle("hot", amt > 0.02);
    dn.classList.toggle("hot", amt > 0.02);
    up.style.opacity = dn.style.opacity = String(0.6 + amt * 0.4);
  },
};

const vizes = $$("canvas.viz").map((c) => createViz(c, engine, vizHooks)).filter(Boolean);

const vizObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    const v = vizes.find((x) => x.el === e.target);
    if (v) v.active = e.isIntersecting;
  }),
  { rootMargin: "60px 0px" }
);
vizes.forEach((v) => vizObserver.observe(v.el));

let resizePending = false;
window.addEventListener("resize", () => {
  if (resizePending) return;
  resizePending = true;
  requestAnimationFrame(() => { vizes.forEach((v) => v.resize()); resizePending = false; });
});

function loop() {
  for (const v of vizes) if (v.active) v.draw();
  // nudge the play button when instruments are in view but silent
  $("#dockPlay").classList.toggle("nudge", !engine.playing && vizes.some((v) => v.active));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ============================================================
// playground probe strip
// ============================================================

const PROBE_LABELS = {
  in: "PROBE · INPUT JACK (DRY)",
  buffer: "PROBE · AFTER THE BUFFER",
  clip: "PROBE · AFTER THE DIODES",
  tone: "PROBE · AFTER THE TONE STAGE",
  out: "PROBE · OUTPUT JACK",
};
const probeStrip = $("#probeStrip");
if (probeStrip)
  probeStrip.addEventListener("click", (e) => {
    const b = e.target.closest("[data-probe]");
    if (!b) return;
    state.probe = b.dataset.probe;
    $$("#probeStrip button").forEach((x) => x.classList.toggle("on", x === b));
    $("#playProbeLbl").textContent = PROBE_LABELS[state.probe];
    const scope = vizes.find((v) => v.el.id === "playScope");
    const spec = vizes.find((v) => v.el.id === "playSpec");
    if (scope) scope.probe = state.probe;
    if (spec) spec.probe = state.probe;
  });

// the playground spectrum only shows the corner when the probe
// point actually sits after the tone stage
const playSpecViz = vizes.find((v) => v.el.id === "playSpec");
if (playSpecViz)
  playSpecViz.getToneHz = () =>
    state.probe === "tone" || state.probe === "out" ? toneHz() : null;

// ============================================================
// hero backdrop: a soft-clipped wave on a faint grid
// ============================================================

(function heroBg() {
  const grid = $(".hbg-grid");
  if (grid) {
    let s = "";
    for (let x = 0; x <= 1200; x += 60) s += `<line x1="${x}" y1="0" x2="${x}" y2="700"/>`;
    for (let y = 0; y <= 700; y += 60) s += `<line x1="0" y1="${y}" x2="1200" y2="${y}"/>`;
    grid.innerHTML = s;
  }
  const wave = $("#hbgWave");
  if (wave) {
    let d = "M -20 350";
    for (let x = -20; x <= 1220; x += 6) {
      const y = 350 - Math.tanh(2.2 * Math.sin(x / 70)) * 160;
      d += ` L ${x} ${y.toFixed(1)}`;
    }
    wave.setAttribute("d", d);
  }
})();

// ============================================================
// output protection (rare here, but wired like a real amp)
// ============================================================

const PROT_MSG = {
  over: "output peaks past full scale — relay opened",
  loud: "sustained scream at the output — relay opened",
  dc: "DC on the output — relay opened",
  runaway: "a feedback loop is growing — relay opened",
  blown: "the numbers overflowed — relay opened",
};
engine.onProtect = (reason) => {
  $("#protMsg").textContent = PROT_MSG[reason] || "output relay tripped";
  $("#protBanner").hidden = false;
};
engine.onProtectReady = () => { $("#protBanner").hidden = true; };
$("#protReset").addEventListener("click", async () => {
  const how = await engine.resetProtect();
  if (how !== "cooling") $("#protBanner").hidden = true;
  else $("#protMsg").textContent = "still hot — turn something down, the relay closes itself when it's safe";
});

// ============================================================
// boot
// ============================================================

paintEquations();
paintTransport();
applyStages();

window.__xp = { engine, state };
