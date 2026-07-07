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
import { renderStrip, renderFullCircuit, paintSchematic } from "./schematic.js";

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

// the build: which parts are on the board, which stages complete.
// A stage is AUDIBLE only when it's built AND the reader stands at
// or past its chapter — building is the ritual, scroll is the probe.
const placed = new Set();
const built = new Set();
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
  document.body.classList.toggle("playing", playing);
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
let reachedPrefix = new Set();
let hereNode = null;

function applyScroll() {
  let deepest = -1;
  chapters.forEach((el, i) => { if (visible.get(el)) deepest = i; });
  reachedPrefix = new Set();
  for (let i = 0; i <= deepest; i++) {
    const st = stageOfChapter.get(chapters[i]);
    if (st) reachedPrefix.add(st);
  }
  if (deepest >= 0 && chapters[deepest].dataset.ch === "play")
    STAGE_ORDER.forEach((s) => reachedPrefix.add(s));
  hereNode = deepest >= 0 ? chapters[deepest].dataset.node : null;
  chapters.forEach((el, i) => el.classList.toggle("is-reached", i <= deepest));
  syncAudio();
}

// audible = built ∩ reached — you hear what you've made, where you stand
function syncAudio() {
  for (const sid of STAGE_ORDER) {
    const on = built.has(sid) && reachedPrefix.has(sid);
    if (state.stagesOn.has(sid) !== on) {
      on ? state.stagesOn.add(sid) : state.stagesOn.delete(sid);
      engine.setStage(sid, on);
    }
  }
  paintStageStates();
}

function paintStageStates() {
  for (const stage of PEDAL.stages) {
    const sid = stage.id;
    const lamp = $(`.stage-lamp[data-lamp="${sid}"]`);
    if (!lamp) continue;
    const audible = state.stagesOn.has(sid);
    const isBuilt = built.has(sid);
    const n = stage.slots.filter((sl) => placed.has(sl.id)).length;
    lamp.classList.toggle("live", audible);
    lamp.classList.toggle("ready", !isBuilt && reachedPrefix.has(sid));
    lamp.querySelector("i").nextSibling.textContent = audible
      ? "STAGE LIVE"
      : isBuilt
        ? "built · upstream of you"
        : reachedPrefix.has(sid)
          ? `place its parts — ${n}/${stage.slots.length}`
          : n
            ? `${n}/${stage.slots.length} placed`
            : "waiting for you";
  }

  // dock map: lit = in the audible path, here = where you are
  const litNodes = new Set(["in"]);
  state.stagesOn.forEach((s) => litNodes.add(s));
  if (hereNode === "out" && STAGE_ORDER.every((s) => state.stagesOn.has(s)))
    litNodes.add("out");
  $$("#dockMap li").forEach((li) => {
    const btn = li.querySelector("button");
    li.classList.toggle("lit", litNodes.has(btn.dataset.node));
    li.classList.toggle("here", btn.dataset.node === hereNode);
  });

  paintBoards();
  paintBuildBar();
}

const chObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => visible.set(e.target, e.isIntersecting));
    applyScroll();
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
  return `<details class="part" data-drawer="${slot.id}">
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

// ============================================================
// THE BUILD — bins, schematic strips, placement
// ============================================================

const stageById = (sid) => PEDAL.stages.find((s) => s.id === sid);
const stageOfSlot = (slotId) =>
  PEDAL.stages.find((s) => s.slots.some((sl) => sl.id === slotId));
const nextSlotOf = (stage) => {
  const sl = stage.slots.find((s) => !placed.has(s.id));
  return sl ? sl.id : null;
};
const totalParts = PEDAL.stages.reduce((n, s) => n + s.slots.length, 0);

// schematic strips into each chapter, the full board into the playground
$$("[data-schematic]").forEach((host) => {
  const stage = stageById(host.dataset.schematic);
  if (stage) host.insertAdjacentHTML("beforeend", renderStrip(stage));
});
// the same full circuit twice: the overarching map up top (a live
// progress chart + signpost) and the probeable board in the playground
const fullHost = $("#fullCircuit");
const mapHost = $("#circuitMap");
const circuitHosts = [mapHost, fullHost].filter(Boolean);
circuitHosts.forEach((h) => (h.innerHTML = renderFullCircuit(PEDAL)));

// the "now you hear it" reveals, straight from pedals.js
$$(".stage-now").forEach((el) => {
  const stage = stageById(el.dataset.now);
  if (stage)
    el.innerHTML = `<b>⚡ now you hear it</b><p>${stage.now}</p>`;
});

function renderBins() {
  for (const stage of PEDAL.stages) {
    const host = $(`[data-bin="${stage.id}"]`);
    if (!host) continue;
    const nextId = nextSlotOf(stage);
    host.innerHTML =
      stage.slots
        .map((slot) => {
          const part = CATALOG[slot.part];
          const isPlaced = placed.has(slot.id);
          const cls = isPlaced ? "placed" : slot.id === nextId ? "next" : "locked";
          return `<button class="bin-chip ${cls}" data-chip="${slot.id}"
              aria-label="${part.name} ${slot.value}${isPlaced ? ", on the board — open its story" : slot.id === nextId ? ", up next — place it" : ", later in this stage"}">
            <span class="bc-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
            <span class="bc-txt"><b>${part.name}</b><i>${slot.value}</i></span>
            ${isPlaced ? `<span class="bc-state ok">✓</span>` : slot.id === nextId ? `<span class="bc-state go">place ▸</span>` : ""}
          </button>`;
        })
        .join("") +
      (built.has(stage.id)
        ? `<span class="bin-done">stage complete</span>`
        : `<button class="bin-auto" data-auto="${stage.id}">place all ✦</button>`);
  }
}

function paintBoards() {
  $$("[data-schematic]").forEach((host) => {
    const stage = stageById(host.dataset.schematic);
    paintSchematic(host, {
      placed,
      hintId: nextSlotOf(stage),
      liveStages: state.stagesOn,
      builtStages: built,
    });
  });
  if (circuitHosts.length) {
    const firstUnplaced = PEDAL.stages.map(nextSlotOf).find(Boolean) || null;
    circuitHosts.forEach((host) =>
      paintSchematic(host, {
        placed,
        hintId: firstUnplaced,
        liveStages: state.stagesOn,
        builtStages: built,
      }));
  }
  if (fullHost)
    $$(".sch-probe", fullHost).forEach((p) =>
      p.classList.toggle("on", p.dataset.schprobe === state.probe));
}

function paintBuildBar() {
  const el = $("#buildStatus");
  if (!el) return;
  const n = placed.size;
  el.textContent =
    n === totalParts
      ? `${n}/${totalParts} parts placed — the circuit is complete`
      : `${n}/${totalParts} parts placed — ${totalParts - n} still in the bin`;
  $("#autoBuildBtn").hidden = n === totalParts;
}

function placeSlot(slotId) {
  const stage = stageOfSlot(slotId);
  if (!stage || placed.has(slotId)) return;
  if (nextSlotOf(stage) !== slotId) return openDrawer(slotId); // read ahead instead
  placed.add(slotId);
  engine.bootstrap();
  if (stage.slots.every((sl) => placed.has(sl.id))) {
    built.add(stage.id);
    const nowEl = $(`.stage-now[data-now="${stage.id}"]`);
    if (nowEl) {
      nowEl.hidden = false;
      nowEl.classList.add("pop");
    }
    // let them HEAR the stage drop in, even before pressing play
    if (!engine.playing) engine.strum();
  }
  renderBins();
  syncAudio(); // repaints lamps, boards, dock, build bar
}

function openDrawer(slotId) {
  const d = $(`details.part[data-drawer="${slotId}"]`);
  if (!d) return;
  d.open = true;
  d.scrollIntoView({ behavior: "smooth", block: "center" });
  d.classList.remove("flash");
  void d.offsetWidth;
  d.classList.add("flash");
}

function activateSlot(slotId) {
  if (placed.has(slotId)) return openDrawer(slotId);
  placeSlot(slotId);
}

let autoTimer = null;
function autoBuild(stageIds) {
  clearInterval(autoTimer);
  autoTimer = setInterval(() => {
    const sid = stageIds
      .map(stageById)
      .map(nextSlotOf)
      .find(Boolean);
    if (!sid) return clearInterval(autoTimer);
    placeSlot(sid);
  }, 300);
}

function resetBuild() {
  clearInterval(autoTimer);
  placed.clear();
  built.clear();
  $$(".stage-now").forEach((el) => { el.hidden = true; el.classList.remove("pop"); });
  renderBins();
  syncAudio();
}

// one delegate for chips, slots, probes and auto buttons
document.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-chip]");
  if (chip) return activateSlot(chip.dataset.chip);
  const slot = e.target.closest(".slot[data-slot]");
  if (slot) {
    // on the full boards (map + playground), empty slots lead to their chapter
    if (slot.closest(".full-scroll") && !placed.has(slot.dataset.slot)) {
      const ch = $(`#ch-${slot.dataset.slotStage}`);
      if (ch) ch.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    return activateSlot(slot.dataset.slot);
  }
  const probe = e.target.closest("[data-schprobe]");
  if (probe) {
    // on the map the probes are signposts — travel there; listening
    // stations live in the playground
    if (mapHost && mapHost.contains(probe)) {
      const p = probe.dataset.schprobe;
      const ch = $(`#${p === "in" ? "ch-input" : p === "out" ? "ch-play" : `ch-${p}`}`);
      if (ch) ch.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    return setProbe(probe.dataset.schprobe);
  }
  const auto = e.target.closest("[data-auto]");
  if (auto) return autoBuild([auto.dataset.auto]);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const t = e.target.closest("g[data-slot], g[data-schprobe]");
  if (!t) return;
  e.preventDefault();
  t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});

const autoAllBtn = $("#autoBuildBtn");
if (autoAllBtn) autoAllBtn.addEventListener("click", () => autoBuild(STAGE_ORDER));
const resetBtn = $("#resetBuildBtn");
if (resetBtn) resetBtn.addEventListener("click", resetBuild);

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
function setProbe(p) {
  state.probe = p;
  $$("#probeStrip button").forEach((x) => x.classList.toggle("on", x.dataset.probe === p));
  const lbl = $("#playProbeLbl");
  if (lbl) lbl.textContent = PROBE_LABELS[p];
  const scope = vizes.find((v) => v.el.id === "playScope");
  const spec = vizes.find((v) => v.el.id === "playSpec");
  if (scope) scope.probe = p;
  if (spec) spec.probe = p;
  if (fullHost)
    $$(".sch-probe", fullHost).forEach((x) =>
      x.classList.toggle("on", x.dataset.schprobe === p));
}
const probeStrip = $("#probeStrip");
if (probeStrip)
  probeStrip.addEventListener("click", (e) => {
    const b = e.target.closest("[data-probe]");
    if (b) setProbe(b.dataset.probe);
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
renderBins();
applyScroll();

window.__xp = { engine, state, placed, built };
