// ============================================================
// main.js — the conductor. Owns the app state machine and
// wires the 3D scene, audio engine, scope and overlay UI.
//
//   shelf ──take down──▶ bench ──dismantle──▶ build
//     ▲                    │  ▲                 │
//     └────put back────────┘  └────assemble─────┘
//
// build steps forward/backward one component at a time and
// everything (mode, step, knobs, settings) persists to
// localStorage so you can come back where you left off.
// ============================================================

import { PEDAL, STAGES, ALL_SLOTS, LANDED, LAYOUT, REFS, slotById, stageOfSlot } from "./content.js";
import { PedalScene } from "./scene.js";
import { AudioEngine, DEFAULT_SETTINGS } from "./audio.js";
import { Scope } from "./scope.js";
import { UI } from "./ui.js";

const SAVE_KEY = "gs3d:v1";
const TOTAL = ALL_SLOTS.length;

const scene = new PedalScene(document.querySelector("#stage3d"), STAGES, LAYOUT, REFS);
const audio = new AudioEngine();
const scope = new Scope(document.querySelector("#scope"));
const ui = new UI({ stages: STAGES, pedal: PEDAL });

// ---------------- state + persistence ----------------
const saved = loadSave();
const state = {
  mode: saved?.mode ?? "shelf",     // shelf | bench | build
  step: saved?.step ?? TOTAL,       // parts placed (fresh pedal = fully built)
  knobs: saved?.knobs ?? Object.fromEntries(PEDAL.knobs.map((k) => [k.id, k.value])),
  source: saved?.source ?? "riff",
  bypassed: saved?.bypassed ?? false,
  probe: "in",
  busy: false,
};
audio.settings = { ...DEFAULT_SETTINGS, ...(saved?.settings ?? {}) };

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)); }
  catch { return null; }
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      mode: state.mode,
      step: state.step,
      knobs: state.knobs,
      source: state.source,
      bypassed: state.bypassed,
      settings: audio.settings,
    }));
  }, 250);
}

// ---------------- derived helpers ----------------
const placedSlots = () => ALL_SLOTS.slice(0, state.step);
const placedSet = () => new Set(placedSlots().map((s) => s.id));
const nextSlot = () => ALL_SLOTS[state.step] ?? null;
const stageIsLive = (st) => st.slots.every((s) => placedSet().has(s.id));
const currentStage = () => {
  const nxt = nextSlot();
  return nxt ? stageOfSlot(nxt.id) : STAGES[STAGES.length - 1];
};

// ---------------- shared refreshes ----------------
function refreshStepper() {
  const cur = currentStage();
  ui.setStageStates(STAGES.map((st) => {
    if (stageIsLive(st)) return "live";
    return st === cur ? "next" : "locked";
  }));
}

function refreshTray() {
  if (state.mode !== "build") return;
  const st = currentStage();
  const idx = STAGES.indexOf(st);
  if (state.step >= TOTAL) {
    ui.trayDone("ALL PARTS PLACED — the board is complete. Hit <b>ASSEMBLE THE PEDAL</b> above.");
  } else {
    ui.renderTray(st, placedSet(), nextSlot()?.id ?? null, idx, STAGES.length);
  }
  ui.setBuildNav({
    step: state.step,
    total: TOTAL,
    canBack: state.step > 0 && !state.busy,
    canFwd: state.step < TOTAL && !state.busy,
    complete: state.step >= TOTAL,
  });
}

function refreshKnobLocks() {
  for (const k of PEDAL.knobs) {
    const unlocked = state.mode === "bench" ||
      placedSlots().some((s) => s.knob === k.id);
    if (unlocked) ui.unlockKnob(k.id); else ui.lockKnob(k.id);
  }
}

// ---------------- probing: the scope ----------------
function probe(id) {
  const an = audio.analyserFor(id);
  if (!an) return;
  state.probe = id;
  scope.attach(an, id);
  ui.setProbe(id);
}

// ---------------- knobs / bypass ----------------
function applyKnob(id, v01) {
  state.knobs[id] = Math.min(1, Math.max(0, v01));
  const v = state.knobs[id];
  audio.setKnob(id, v);
  scene.setKnobAngle(id, v);
  ui.setKnob(id, v);
  if (id === "drive") scene.setElectronEnergy(v);
  save();
}

function toggleBypass() {
  state.bypassed = !state.bypassed;
  audio.setBypassed(state.bypassed);
  ui.setBypassed(state.bypassed);
  scene.setSignalOn(!state.bypassed);
  if (state.mode === "bench") scene.setLED(!state.bypassed);
  ui.toast(state.bypassed
    ? "True bypass — this is the unprocessed signal."
    : "Engaged — the circuit is back in the path.");
  save();
}

// ---------------- build: forward / back ----------------
async function placeNext(slotId = null) {
  if (state.busy || state.mode !== "build" || state.step >= TOTAL) return;
  const slot = nextSlot();
  if (!slot || (slotId && slot.id !== slotId)) return;
  state.busy = true;
  refreshTray();

  ui.closeDossier();
  await scene.placePart(slot);
  state.step += 1;
  ui.toast(LANDED[slot.id] ?? "Placed.");
  if (slot.knob) {
    ui.unlockKnob(slot.knob);
    applyKnob(slot.knob, state.knobs[slot.knob]);
  }
  ui.openDossier(slot);

  const st = stageOfSlot(slot.id);
  if (stageIsLive(st)) {
    audio.enableStage(st.id);
    scene.setStageLive(st.id);
    probe(st.id);
    refreshStepper();
    ui.closeDossier();
    await ui.showBanner(st, state.step >= TOTAL);
  }

  if (state.step < TOTAL) {
    scene.showGhost(nextSlot());
    scene.focusStage(currentStage().id);
  } else {
    scene.clearGhost();
  }
  state.busy = false;
  refreshStepper();
  refreshTray();
  save();
}

async function stepBack() {
  if (state.busy || state.mode !== "build" || state.step <= 0) return;
  state.busy = true;
  refreshTray();
  ui.closeDossier();

  state.step -= 1;
  const slot = ALL_SLOTS[state.step];
  const st = stageOfSlot(slot.id);

  // if this un-completes a stage, take its circuit back out
  if (audio.isStageLive(st.id)) {
    audio.disableStage(st.id);
    scene.setStageDead(st.id);
    ui.toast(`${st.name} stage is no longer complete — its circuit dropped back out of the path.`);
  }
  if (slot.knob) ui.lockKnob(slot.knob);
  if (state.probe === st.id || (st.id === "level" && (state.probe === "out" || state.probe === "level"))) {
    probe("in");
  }

  await scene.removePart(slot.id);
  scene.showGhost(slot);
  scene.focusStage(st.id);

  state.busy = false;
  refreshStepper();
  refreshTray();
  refreshKnobLocks();
  save();
}

// ---------------- big transitions ----------------
async function takeDown() {
  if (state.busy || state.mode !== "shelf") return;
  state.busy = true;
  await scene.takeDownPedal();
  state.mode = "bench";
  ui.setMode("bench");
  scene.setLED(!state.bypassed);
  refreshKnobLocks();
  probe("out");
  ui.toast("On the bench. Play it, probe any stage up top, or DISMANTLE to see inside.");
  state.busy = false;
  save();
}

async function shelve() {
  if (state.busy || state.mode !== "bench") return;
  state.busy = true;
  ui.setBenchBusy(true);
  scene.setLED(false);
  await scene.putBackPedal();
  state.mode = "shelf";
  ui.setMode("shelf");
  state.busy = false;
  ui.setBenchBusy(false);
  save();
}

async function dismantle() {
  if (state.busy || state.mode !== "bench") return;
  state.busy = true;
  ui.setBenchBusy(true);
  ui.toast("Opening it up…");
  await scene.dismantle();

  // the circuit leaves the signal path stage by stage
  for (const st of [...STAGES].reverse()) {
    audio.disableStage(st.id);
    scene.setStageDead(st.id);
  }
  probe("in");
  await scene.stripBoard(placedSlots().map((s) => s.id).reverse());

  state.step = 0;
  state.mode = "build";
  state.busy = false;
  ui.setMode("build");
  ui.setBenchBusy(false);
  scene.setLED(false);
  scene.showGhost(nextSlot());
  scene.focusStage("buffer");
  refreshStepper();
  refreshTray();
  refreshKnobLocks();
  probe("in");
  ui.toast("Stripped to the bare board. Rebuild it in signal order — the highlighted card is next.");
  save();
}

// the build's escape hatch: fill in whatever parts are left (instantly,
// bringing each completed stage online) and put the pedal back together,
// so you're never stranded mid-build with no way back to the bench/shelf.
async function finishBuild() {
  if (state.busy || state.mode !== "build" || state.step >= TOTAL) return;
  ui.closeDossier();
  while (state.step < TOTAL) {
    const slot = ALL_SLOTS[state.step];
    scene.placePartInstant(slot);
    state.step += 1;
    if (slot.knob) {
      ui.unlockKnob(slot.knob);
      applyKnob(slot.knob, state.knobs[slot.knob]);
    }
    const st = stageOfSlot(slot.id);
    if (stageIsLive(st)) {
      audio.enableStage(st.id);
      scene.setStageLive(st.id);
    }
  }
  scene.clearGhost();
  refreshStepper();
  refreshTray();
  refreshKnobLocks();
  ui.toast("Placed the rest for you — putting it back together.");
  await assemble();
}

async function assemble() {
  if (state.busy || state.mode !== "build" || state.step < TOTAL) return;
  state.busy = true;
  ui.trayDone("⚙ ASSEMBLING — the board goes home…");
  await scene.assemble();
  scene.setLED(!state.bypassed);
  state.mode = "bench";
  ui.setMode("bench");
  refreshKnobLocks();
  probe("out");
  ui.showFinale();
  state.busy = false;
  save();
}

// ---------------- restore a saved session ----------------
function restore() {
  ui.setMode(state.mode);
  ui.setBypassed(state.bypassed);
  ui.setSourceUI(state.source);
  ui.setSettings(audio.settings);
  for (const [id, v] of Object.entries(state.knobs)) applyKnob(id, v);

  if (state.mode === "build") {
    scene.restoreBuild(placedSlots());
    scene.snapCamera("bench");
    for (const st of STAGES) {
      if (stageIsLive(st)) {
        audio.enableStage(st.id);
        scene.setStageLive(st.id);
      }
    }
    if (state.step < TOTAL) {
      scene.showGhost(nextSlot());
      scene.focusStage(currentStage().id);
    }
    probe("in");
  } else {
    // assembled: the full board lives inside the enclosure
    for (const slot of ALL_SLOTS) scene.placePartInstant(slot);
    scene.boardRig.visible = false;
    for (const st of STAGES) {
      audio.enableStage(st.id);
      scene.setStageLive(st.id);
    }
    if (state.mode === "bench") {
      scene.restorePedal("bench");
      scene.snapCamera("pedal");
      scene.setLED(!state.bypassed);
      probe("out");
    } else {
      scene.restorePedal("shelf");
      scene.snapCamera("shelf");
      probe("in");
    }
  }
  audio.setBypassed(state.bypassed);
  scene.setSignalOn(!state.bypassed);
  refreshStepper();
  refreshTray();
  refreshKnobLocks();
}

// ---------------- wiring ----------------
ui.onStart = async () => {
  await audio.start();
  try {
    await audio.setSource(state.source);
  } catch {
    state.source = "riff";
    await audio.setSource("riff");
  }
  ui.setSourceUI(state.source);
  restore();
  if (state.mode === "shelf") {
    ui.toast("The workshop. Click the pedal to take it down; the green book covers the basics.");
  }
};

ui.onPickPart = (slotId) => placeNext(slotId);
ui.onStepForward = () => placeNext();
ui.onStepBack = stepBack;
ui.onSkipBuild = finishBuild;
ui.onAssemble = assemble;
ui.onTakeDown = takeDown;
ui.onDismantle = dismantle;
ui.onShelve = shelve;
ui.onOpenDossier = (id) => ui.openDossier(slotById(id));
ui.onProbe = (id) => {
  const ok = id === "in" ||
    (id === "out" && stageIsLive(STAGES[STAGES.length - 1])) ||
    audio.isStageLive(id);
  if (ok) probe(id);
};
ui.onSource = async (id) => {
  const prev = state.source;
  try {
    await audio.setSource(id);
    state.source = id;
    ui.setSourceUI(id);
    if (id === "di") ui.toast("DI live — wear headphones, or the pedal will feed back through your speakers.");
    save();
  } catch {
    ui.toast("Couldn't open the audio input — check microphone permissions.");
    await audio.setSource(prev);
    ui.setSourceUI(prev);
  }
};
ui.onBypass = toggleBypass;
ui.onKnob = applyKnob;
ui.onSettingsChange = (patch) => {
  audio.applySettings(patch);
  save();
};
ui.onResetProgress = () => {
  localStorage.removeItem(SAVE_KEY);
  location.reload();
};
ui.onRestoreAudio = () => audio.restoreAfterCut();

audio.onSafetyCut = () => ui.showSafety();

scene.onPartClick = (slotId) => {
  const slot = slotById(slotId);
  if (slot) ui.openDossier(slot);
};
scene.onFootswitch = toggleBypass;
scene.onKnob = (id, dv) => applyKnob(id, state.knobs[id] + dv);
scene.onPedalClick = takeDown;
scene.onBookClick = () => ui.openBasics();

// ---------------- keyboard ----------------
addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    // close the topmost overlay, outermost first
    if (!document.querySelector("#settings-modal").hidden) ui.closeSettings();
    else if (!document.querySelector("#basics-modal").hidden) ui.closeBasics();
    else if (!ui.dossier.hidden) ui.closeDossier();
    return;
  }
  // don't hijack arrows while typing in a control or a modal is open
  if (e.target instanceof HTMLInputElement) return;
  if (!document.querySelector("#settings-modal").hidden ||
      !document.querySelector("#basics-modal").hidden) return;
  if (state.mode === "build" && !state.busy) {
    if (e.key === "ArrowRight") { e.preventDefault(); placeNext(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); stepBack(); }
  }
});

// resume hint on the intro screen
if (saved) ui.setIntro(true);

// dev/debug hook
window.__gs = { scene, audio, ui, state };
