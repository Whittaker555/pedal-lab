// ============================================================
// main.js — app shell: the pedal wall (shelf), the workbench
// (bench), placement flow, knobs, the log/guide notes panel,
// part & stage modals, and the glue between board visuals and
// the audio engine.
// ============================================================

import { CATALOG, SYMBOLS } from "./catalog.js";
import { FAMILIES, PEDALS, familyById, partCount, pedalById } from "./pedals.js";
import { Engine } from "./audio.js";
import { renderBoard, updateFlow } from "./board.js";
import { Scopes } from "./scope.js";
import { openPartModal, openStageModal, openDoneModal, openProtectModal, PROT_LABELS } from "./modals.js";

const engine = new Engine();
const scopes = new Scopes(engine);

const state = {
  view: "shelf",
  pedal: null,
  placed: new Set(),
  built: new Set(),
  bypass: false,
  source: "riff",
  mode: "a",
  knobs: {},
  probe: "in",
};

const $ = (sel, root = document) => root.querySelector(sel);
const viewEl = $("#view");
const backBtn = $("#backBtn");

// ---- localStorage badges ----
const LS_KEY = "stomplab.built.v1";
const builtBadges = new Set(JSON.parse(localStorage.getItem(LS_KEY) || "[]"));
function saveBadge(id) {
  builtBadges.add(id);
  localStorage.setItem(LS_KEY, JSON.stringify([...builtBadges]));
}

// ---- audio bootstrap on first real gesture ----
function armBootstrap() {
  const boot = () => engine.bootstrap();
  document.addEventListener("pointerdown", boot, { once: true, capture: true });
  document.addEventListener("keydown", boot, { once: true, capture: true });
  document.addEventListener("click", boot, { once: true, capture: true });
}
armBootstrap();

function engineState() {
  return {
    knobs: { ...state.knobs },
    stagesOn: new Set(state.built),
    bypass: state.bypass,
    mode: state.mode,
  };
}

// context handed to the part/stage/done modals
function modalCtx() {
  return {
    pedal: state.pedal,
    orderedSlots,
    get placedCount() { return state.placed.size; },
    isPlaced: (id) => state.placed.has(id),
    onPlace: () => placeNext(),
  };
}
const showPart = (index) => openPartModal(modalCtx(), index);
const showStage = (stageId) => openStageModal(modalCtx(), stageId, { onPart: showPart });

// ============================================================
// SHELF
// ============================================================

function renderShelf() {
  state.view = "shelf";
  backBtn.hidden = true;
  document.getElementById("app").dataset.view = "shelf";

  const fams = FAMILIES.map((fam) => {
    const cards = PEDALS.filter((p) => p.family === fam.id)
      .map((p) => {
        const n = partCount(p);
        const deep = p.stages.some((s) => s.slots.some((sl) => sl.deep));
        return `<button class="pedal-card" data-pedal="${p.id}" style="--fam:${p.color}">
          ${builtBadges.has(p.id) ? `<span class="pc-built">BUILT ✓</span>` : ""}
          <span class="pc-knobs">${`<span class="pc-knob"></span>`.repeat(Math.min(p.knobs.length, 3))}</span>
          <h4 class="pc-name">${p.name}</h4>
          <p class="pc-tag">${p.tagline}</p>
          ${deep ? `<span class="pc-deep" title="Every part explains what its electrons are doing">★ deep dive</span>` : ""}
          <span class="pc-foot">
            <span class="pc-switch"></span>
            <span class="pc-parts">${n} PARTS · ${p.stages.length} STAGES</span>
          </span>
        </button>`;
      })
      .join("");
    return `<section class="family" style="--fam:${fam.color}">
      <div class="family-head"><h3>${fam.name}</h3><p>${fam.blurb}</p></div>
      <div class="pedal-grid">${cards}</div>
    </section>`;
  }).join("");

  viewEl.innerHTML = `<div class="shelf">
    <div class="shelf-intro">
      <h2>Solder nothing. <em>Understand everything.</em></h2>
      <p>Pick a pedal, drop its parts onto the board one by one, and watch — on real oscilloscopes,
      with real audio — exactly why the sound distorts, breathes, flanges and echoes.
      Headphones on. No prior electronics required.</p>
    </div>
    ${fams}
  </div>`;

  viewEl.querySelectorAll(".pedal-card").forEach((btn) =>
    btn.addEventListener("click", () => openBench(pedalById(btn.dataset.pedal)))
  );
}

// ============================================================
// BENCH
// ============================================================

let orderedSlots = []; // [{slot, stage, index}]
let autoTimer = null;

function openBench(pedal) {
  state.view = "bench";
  state.pedal = pedal;
  state.placed = new Set();
  state.built = new Set();
  state.mode = "a";
  state.probe = "in";
  state.bypass = false; // a fresh bench always starts engaged
  state.knobs = {};
  pedal.knobs.forEach((k) => (state.knobs[k.id] = k.value));

  orderedSlots = [];
  pedal.stages.forEach((stage) =>
    stage.slots.forEach((slot) =>
      orderedSlots.push({ slot, stage, index: orderedSlots.length })
    )
  );

  backBtn.hidden = false;
  document.getElementById("app").dataset.view = "bench";
  const fam = familyById(pedal.family);
  const trimDb = Math.round(20 * Math.log10(engine.liveTrim || 1) * 2) / 2;

  viewEl.innerHTML = `<div class="bench" style="--fam:${pedal.color}">
    <aside class="panel bin">
      <div class="panel-head"><span class="dot"></span>parts bin</div>
      <div class="bin-list" id="binList"></div>
      <div class="bin-foot">
        <button class="btn primary" id="autoBtn">Auto-build</button>
        <button class="btn" id="resetBtn">Reset</button>
      </div>
    </aside>

    <section class="panel boardwrap">
      <div class="bench-topline">
        <div class="bench-title">
          <h2>${pedal.name}</h2>
          <span class="fam-chip">${fam.name}</span>
        </div>
        <div class="stage-stepper" id="stepper" aria-label="Build progress by stage"></div>
      </div>
      <div id="boardHost"></div>
    </section>

    <aside class="panel notes">
      <div class="panel-head"><span class="dot"></span>bench notes</div>
      <div class="probe-bay">
        <div class="probe-head"><span>oscilloscope · probe</span><b id="probeLabel">INPUT</b></div>
        <canvas id="bigScope"></canvas>
      </div>
      <div class="notes-tabs" role="tablist" aria-label="Bench notes sections">
        <button class="ntab on" role="tab" id="ntabLog" aria-controls="notesFeed" aria-selected="true" data-ntab="log">
          bench log<i class="ntab-dot" hidden></i></button>
        <button class="ntab" role="tab" id="ntabGuide" aria-controls="notesGuide" aria-selected="false" data-ntab="guide">
          field guide</button>
      </div>
      <div class="notes-feed" id="notesFeed" role="tabpanel" aria-labelledby="ntabLog"></div>
      <div class="notes-guide" id="notesGuide" role="tabpanel" aria-labelledby="ntabGuide" hidden></div>
    </aside>

    <section class="panel deck${state.source === "live" ? " live-open" : ""}">
      <div class="live-bar" id="liveBar" ${state.source === "live" ? "" : "hidden"}>
        <div class="lb-field lb-status">
          <span class="lb-led" id="liveLed"></span>
          <span class="lb-text" id="liveStatus">press ▶ to connect your guitar</span>
        </div>
        <label class="lb-field">
          <span class="lb-k">input device</span>
          <select id="liveDevice" class="lb-select" aria-label="Audio input device"></select>
        </label>
        <div class="lb-field">
          <span class="lb-k">channel</span>
          <div class="seg seg-sm" id="liveChanSeg" role="group" aria-label="Input channel">
            <button data-chan="1" ${engine.liveChannel === "1" ? 'class="on"' : ""} title="Left / input 1 — where most interfaces put the guitar">in 1</button>
            <button data-chan="2" ${engine.liveChannel === "2" ? 'class="on"' : ""} title="Right / input 2">in 2</button>
            <button data-chan="sum" ${engine.liveChannel === "sum" ? 'class="on"' : ""} title="Sum both channels to mono">l+r</button>
          </div>
        </div>
        <label class="lb-field">
          <span class="lb-k">trim <b id="liveTrimVal">${fmtDb(trimDb)}</b></span>
          <input type="range" id="liveTrim" min="-24" max="12" step="0.5" value="${trimDb}" aria-label="Input trim" />
        </label>
        <div class="lb-field">
          <span class="lb-k">level</span>
          <div class="lb-meter"><i id="liveMeterBar"></i></div>
        </div>
        <div class="lb-field">
          <span class="lb-k">buffer</span>
          <div class="seg seg-sm" id="liveBufSeg" role="group" aria-label="Latency vs stability">
            <button data-buf="low" ${engine.latencyMode === "low" ? 'class="on"' : ""} title="Smallest hardware buffer this machine runs glitch-free">low&nbsp;lat</button>
            <button data-buf="safe" ${engine.latencyMode === "safe" ? 'class="on"' : ""} title="Bigger buffer — a touch more latency, no crackles on busy machines">stable</button>
          </div>
        </div>
        <div class="lb-field">
          <span class="lb-k">round trip</span>
          <b class="lb-lat" id="liveLat">—</b>
        </div>
        <label class="lb-field" id="liveOutField" hidden>
          <span class="lb-k">output</span>
          <select id="liveOut" class="lb-select" aria-label="Audio output device"></select>
        </label>
      </div>
      <div class="deck-group">
        <div class="deck-row">
          <div class="seg" id="srcSeg">
            <button data-src="tone" ${state.source === "tone" ? 'class="on"' : ""}>tone</button>
            <button data-src="pluck" ${state.source === "pluck" ? 'class="on"' : ""}>pluck</button>
            <button data-src="riff" ${state.source === "riff" ? 'class="on"' : ""}>riff</button>
            <button data-src="live" ${state.source === "live" ? 'class="on"' : ""} title="Your real guitar, through an audio interface or mic">live</button>
          </div>
          <button class="transport-btn" id="playBtn" aria-label="Play / stop">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path id="playIcon" d="M4 2l10 6-10 6z" fill="currentColor"/></svg>
          </button>
          <button class="transport-btn" id="strumBtn" aria-label="Strum one chord" title="Strum once">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 2v12M8 2v12M13 2v12" stroke="currentColor" stroke-width="1.6" fill="none"/>
              <path d="M1 12L15 4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
        <div class="deck-label">guitar</div>
      </div>

      <div class="deck-group" style="flex:1">
        <div class="deck-row">
          <div class="knobs-row" id="knobsRow"></div>
          ${pedal.modeSwitch ? `
          <div class="mode-switch" id="modeSwitch">
            <span class="m-a m-on">${pedal.modeSwitch.a}</span>
            <button id="modeBtn" aria-label="Toggle ${pedal.modeSwitch.label}"></button>
            <span class="m-b">${pedal.modeSwitch.b}</span>
          </div>` : ""}
        </div>
        <div class="deck-label">${pedal.name.toLowerCase()} controls</div>
      </div>

      <div class="deck-group">
        <div class="deck-hint" id="deckHint"></div>
      </div>

      <div class="deck-group">
        <div class="deck-row">
          <div class="stomp-wrap">
            <span class="stomp-led" id="stompLed"></span>
            <button class="stomp" id="stompBtn" aria-label="Bypass footswitch"></button>
          </div>
        </div>
        <div class="deck-label">engage / bypass</div>
      </div>

      <div class="deck-group">
        <div class="deck-row">
          <div class="protect-wrap">
            <span class="protect-led" id="protectLed"></span>
            <button class="protect-btn" id="protectBtn"
              title="Output protection — a watchdog on the output jack. If the level could hurt ears or speakers, this relay clicks open and the sound cuts.">protect</button>
          </div>
        </div>
        <div class="deck-label">output relay</div>
      </div>
    </section>
  </div>`;

  // knobs
  repaintKnobs();

  // listeners
  $("#srcSeg").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-src]");
    if (!b) return;
    const src = b.dataset.src;
    if (src === state.source) return;
    if (src === "live" && !engine.inputSupported()) {
      note(cardHTML("live input", "Not available in this context", `
        <p>The browser only exposes audio inputs on a <b>secure origin</b>. Open the lab at
        <b>http://localhost:5247</b> (or behind HTTPS) and try again.</p>`));
      return;
    }
    state.source = src;
    engine.setSource(src);
    $("#srcSeg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    liveToggle(src === "live");
    if (src === "live") await connectLive();
    refreshTransport();
    refreshFlow();
    updateHint();
  });

  $("#playBtn").addEventListener("click", async () => {
    engine.bootstrap();
    if (state.source === "live") {
      if (engine.playing) {
        engine.setPlaying(false); // releases the device — no hot mic at rest
        liveStatus("input off — press ▶ to reconnect");
      } else {
        await connectLive();
      }
    } else {
      engine.setPlaying(!engine.playing);
    }
    refreshTransport();
    refreshFlow();
    updateHint();
  });

  // live input bar
  $("#liveDevice").addEventListener("change", (e) => {
    const id = e.target.value || null;
    if (engine.liveRunning()) connectLive(id);
    else engine.liveDeviceId = id;
  });
  $("#liveChanSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-chan]");
    if (!b) return;
    engine.setLiveChannel(b.dataset.chan);
    $("#liveChanSeg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  });
  $("#liveTrim").addEventListener("input", (e) => {
    const db = parseFloat(e.target.value);
    engine.setLiveTrim(Math.pow(10, db / 20));
    $("#liveTrimVal").textContent = fmtDb(db);
  });
  $("#liveBufSeg").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-buf]");
    if (!b || b.classList.contains("on")) return;
    const seg = $("#liveBufSeg");
    seg.querySelectorAll("button").forEach((x) => (x.disabled = true));
    try {
      await engine.setLatencyMode(b.dataset.buf);
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      if (state.source === "live")
        liveStatus(engine.liveRunning()
          ? `live · ${engine.liveTrack()?.label || "input"}`
          : "press ▶ to reconnect");
    } catch (err) {
      liveStatus(gumErrorText(err), true);
    }
    seg.querySelectorAll("button").forEach((x) => (x.disabled = false));
    refreshTransport();
    refreshFlow();
  });
  $("#liveOut").addEventListener("change", async (e) => {
    try { await engine.setOutputDevice(e.target.value); }
    catch { liveStatus("couldn't switch the output device", true); livePopulate(); }
  });
  if (state.source === "live") liveToggle(true);

  $("#strumBtn").addEventListener("click", () => {
    engine.bootstrap();
    engine.strum();
  });

  $("#stompBtn").addEventListener("click", () => {
    state.bypass = !state.bypass;
    engine.setBypass(state.bypass);
    $("#stompLed").classList.toggle("on", !state.bypass);
    refreshFlow();
    note(cardHTML("footswitch", state.bypass
      ? "TRUE BYPASS"
      : "ENGAGED",
      state.bypass
        ? "<p>The signal is taking the straight wire along the bottom of the board — every stage skipped. This is your reference tone: compare honestly.</p>"
        : "<p>Back through the circuit. Everything you've built is in the signal path again.</p>"));
  });
  $("#stompLed").classList.toggle("on", !state.bypass);

  // output protection relay — a fresh bench always starts closed
  if (engine.protectTripped) engine.resetProtect();
  syncProtectUI();
  $("#protectBtn").addEventListener("click", () => {
    const st = engine.protectState();
    if (st === "open") return showProtectModal();
    if (st === "cooling")
      return note(cardHTML("output protect", "Cooling — hands off",
        `<p>The relay is waiting for the signal behind it to calm down; it closes itself the
         moment that's safe. Still screaming? Turn the culprit down.</p>`, "protect-note"));
    note(cardHTML("output protect", "Relay armed", `
      <p>A watchdog sits on the output jack, the way a real amp keeps a <b>protection relay</b>
      between its power stage and the speakers. If the signal shoots past full scale, drones at
      near-full-scale, carries DC, or a feedback loop runs away, the relay clicks open — sound
      cuts, and a pop-up explains what tripped it. Nothing to press; it's always listening.</p>`));
  });

  const modeBtn = $("#modeBtn");
  if (modeBtn) {
    modeBtn.addEventListener("click", () => {
      state.mode = state.mode === "a" ? "b" : "a";
      engine.setMode(state.mode);
      modeBtn.classList.toggle("alt", state.mode === "b");
      const sw = $("#modeSwitch");
      sw.querySelector(".m-a").classList.toggle("m-on", state.mode === "a");
      sw.querySelector(".m-b").classList.toggle("m-on", state.mode === "b");
    });
  }

  $("#autoBtn").addEventListener("click", toggleAuto);
  $("#resetBtn").addEventListener("click", resetBuild);

  // notes panel tabs
  $(".notes-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-ntab]");
    if (tab) setNotesTab(tab.dataset.ntab);
  });

  // delegated "open dossier / briefing" clicks from log + guide
  const openFrom = (e) => {
    const p = e.target.closest("[data-open-part]");
    if (p) return showPart(Number(p.dataset.openPart));
    const s = e.target.closest("[data-open-stage]");
    if (s) return showStage(s.dataset.openStage);
  };
  $("#notesFeed").addEventListener("click", openFrom);
  $("#notesGuide").addEventListener("click", openFrom);

  // stage stepper
  $("#stepper").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-stage]");
    if (chip) showStage(chip.dataset.stage);
  });

  // scopes
  scopes.bindBig($("#bigScope"));

  // board + bin + notes
  engine.openPedal(pedal, engineState);
  drawBoard();
  drawBin();
  drawGuide();
  refreshTransport();
  setProbe("in");

  const feed = $("#notesFeed");
  feed.innerHTML = "";
  note(cardHTML("how this works", "Build it, stage by stage", `
    <p>Click the glowing part in the bin (or its slot on the board). Parts go on in signal
    order — the same order the electrons meet them.</p>
    <p>Each time a <b>stage</b> completes, it drops into the audio live. Click any part or
    stage — placed or not — to open its dossier, and keep the
    <b>field guide</b> tab beside you for the whole story of this pedal.</p>`), false);
  updateHint();
}

// ---------------- board / bin rendering ----------------

function drawBoard() {
  const host = $("#boardHost");
  host.innerHTML = renderBoard(state.pedal, state.placed, state.built);
  const svg = host.querySelector("svg");

  svg.addEventListener("click", (e) => {
    const slotEl = e.target.closest("[data-slot]");
    if (slotEl) return onSlotActivate(slotEl.dataset.slot);
    const scope = e.target.closest("canvas.scope");
    if (scope) setProbe(scope.dataset.probe);
  });
  svg.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const slotEl = e.target.closest("[data-slot]");
    if (slotEl) { e.preventDefault(); onSlotActivate(slotEl.dataset.slot); }
  });

  // hint-glow the next empty slot
  const next = orderedSlots[state.placed.size];
  if (next) {
    const el = svg.querySelector(`[data-slot="${next.slot.id}"]`);
    if (el) el.classList.add("hint");
  }

  scopes.bindBoard(svg);
  refreshFlow();
  refreshProgress();
}

function drawBin() {
  const list = $("#binList");
  list.innerHTML = orderedSlots
    .map(({ slot, stage, index }) => {
      const part = CATALOG[slot.part];
      const placed = state.placed.has(slot.id);
      const isNext = index === state.placed.size;
      const cls = placed ? "placed" : isNext ? "next" : "locked";
      return `<div class="part-row ${cls}">
        <button class="part-main" data-index="${index}"
          aria-label="${part.name} ${slot.value}${placed ? ", on board — open dossier" : isNext ? ", up next — place it" : ", later in the build"}">
          <span class="part-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
          <span>
            <span class="part-name">${part.name}</span>
            <span class="part-val">${slot.value} · ${stage.name.toLowerCase()}</span>
            ${placed ? `<span class="part-check">ON BOARD ✓</span>` : ""}
          </span>
        </button>
        <button class="part-info" data-info="${index}" aria-label="About the ${part.name}" title="Open the part dossier">
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="4.8" r="1" fill="currentColor"/></svg>
        </button>
      </div>`;
    })
    .join("");

  list.querySelectorAll(".part-main").forEach((row) =>
    row.addEventListener("click", () => onBinClick(parseInt(row.dataset.index, 10)))
  );
  list.querySelectorAll(".part-info").forEach((btn) =>
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      showPart(parseInt(btn.dataset.info, 10));
    })
  );
}

// ---------------- stepper / progress ----------------

function refreshProgress() {
  const stepper = $("#stepper");
  if (!stepper) return;
  const activeIdx = state.pedal.stages.findIndex((s) => !state.built.has(s.id));
  stepper.innerHTML = state.pedal.stages
    .map((s, i) => {
      const built = state.built.has(s.id);
      const placedN = s.slots.filter((sl) => state.placed.has(sl.id)).length;
      const cls = built ? "built" : i === activeIdx ? "active" : "";
      return `<button class="stage-step ${cls}" data-stage="${s.id}"
          title="${s.name} — ${built ? "live in the signal path" : `${placedN}/${s.slots.length} parts placed`}. Click for the stage briefing.">
        <i>${built ? "✓" : i + 1}</i><span>${s.name}</span><b>${placedN}/${s.slots.length}</b>
      </button>`;
    })
    .join(`<span class="step-wire" aria-hidden="true"></span>`);
}

function refreshTransport() {
  const btn = $("#playBtn");
  if (!btn) return;
  btn.classList.toggle("playing", engine.playing);
  btn.title = state.source === "live"
    ? (engine.playing ? "Disconnect your guitar" : "Connect your guitar")
    : (engine.playing ? "Stop" : "Play");
  $("#playIcon").setAttribute(
    "d",
    engine.playing ? "M3 3h10v10H3z" : "M4 2l10 6-10 6z"
  );
}

function refreshFlow() {
  const svg = $("#boardHost svg");
  if (svg) updateFlow(svg, state.pedal, state.built, engine.playing, state.bypass);
}

// ---------------- live input ----------------

const fmtDb = (db) => `${db > 0 ? "+" : ""}${Math.round(db * 10) / 10} dB`;
const esc = (s) => String(s).replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function liveStatus(msg, isErr = false) {
  const el = $("#liveStatus");
  if (el) { el.textContent = msg; el.classList.toggle("err", isErr); }
  const led = $("#liveLed");
  if (led) {
    led.classList.toggle("on", engine.liveRunning());
    led.classList.toggle("err", isErr);
  }
}

function liveToggle(show) {
  const bar = $("#liveBar");
  if (!bar) return;
  bar.hidden = !show;
  const deck = $(".deck");
  if (deck) deck.classList.toggle("live-open", show);
  if (show) {
    livePopulate();
    liveStatus(engine.liveRunning()
      ? `live · ${engine.liveTrack()?.label || "input"}`
      : "press ▶ to connect your guitar");
  }
}

async function livePopulate() {
  const inSel = $("#liveDevice");
  if (!inSel) return;
  const { inputs, outputs } = await engine.listDevices();
  inSel.innerHTML = inputs.length
    ? inputs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `input ${i + 1}`)}</option>`).join("")
    : `<option value="">(no inputs found)</option>`;
  if (engine.liveDeviceId && [...inSel.options].some((o) => o.value === engine.liveDeviceId))
    inSel.value = engine.liveDeviceId;
  const outField = $("#liveOutField");
  if (outField && engine.supportsOutputSelect() && outputs.length) {
    outField.hidden = false;
    const outSel = $("#liveOut");
    outSel.innerHTML = outputs
      .map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `output ${i + 1}`)}</option>`)
      .join("");
    const cur = engine.sinkId || "default";
    if ([...outSel.options].some((o) => o.value === cur)) outSel.value = cur;
  }
}

function gumErrorText(err) {
  switch (err && err.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "mic access denied — allow it from the address-bar icon, then press ▶";
    case "NotFoundError":
    case "OverconstrainedError":
      return "input device not found — is the interface plugged in?";
    case "NotReadableError":
      return "device busy — another app (a DAW?) may hold it exclusively";
    default:
      return `couldn't open the input — ${err && err.message ? err.message : err}`;
  }
}

let liveNoteShown = false;
async function connectLive(deviceId) {
  liveStatus("connecting…");
  try {
    const track = await engine.startLive(deviceId);
    await livePopulate(); // device labels unlock after permission
    liveStatus(`live · ${track.label || "input"}`);
    if (!liveNoteShown) {
      liveNoteShown = true;
      note(cardHTML("live input", "Your guitar is on the bench", `
        <p><b>Wear headphones</b> — speakers feed straight back into your pickups. If your
        interface has direct monitoring, turn it down or you'll hear your dry signal doubled.</p>
        <p>Every scope on the board now shows <i>your</i> signal — probe any stage to watch
        your playing get clipped, filtered and echoed mid-circuit.</p>`));
    }
  } catch (err) {
    engine.setPlaying(false);
    liveStatus(gumErrorText(err), true);
  }
  refreshTransport();
  refreshFlow();
  updateHint();
}

// level meter — peak-reading, with a sticky clip lamp
const meterBuf = new Float32Array(2048);
let meterDisp = 0, clipHold = 0;
function meterLoop() {
  requestAnimationFrame(meterLoop);
  const bar = $("#liveMeterBar");
  if (!bar) return;
  const an = engine.liveRunning() ? engine.liveMeter() : null;
  let peak = 0;
  if (an) {
    an.getFloatTimeDomainData(meterBuf);
    for (let i = 0; i < meterBuf.length; i++) {
      const a = Math.abs(meterBuf[i]);
      if (a > peak) peak = a;
    }
  }
  meterDisp = Math.max(peak, meterDisp * 0.88);
  bar.style.width = `${Math.min(1, Math.sqrt(meterDisp)) * 100}%`;
  if (peak >= 0.99) clipHold = 45;
  else if (clipHold > 0) clipHold--;
  bar.parentElement.classList.toggle("clip", clipHold > 0);
}

function refreshLatencyReadout() {
  const el = $("#liveLat");
  const bar = $("#liveBar");
  if (!el || !bar || bar.hidden) return;
  const info = engine.latencyInfo();
  if (!info) { el.textContent = "—"; el.title = ""; return; }
  const ms = (s) => (s * 1000).toFixed(1);
  el.textContent = `${info.input == null ? "≥" : "≈"}${ms(info.total)} ms`;
  el.title =
    `input ${info.input == null ? "unreported by browser" : `${ms(info.input)} ms`}` +
    ` · processing ${ms(info.base)} ms · output ${ms(info.output)} ms` +
    ` · ${(info.sampleRate / 1000).toFixed(1)} kHz`;
}

// device hot-plug: keep the pickers fresh…
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    if (state.view === "bench" && state.source === "live") livePopulate();
  });
}

// …and survive the active interface being yanked mid-note
let liveReconnecting = false;
engine.onLiveLost = async () => {
  if (state.view !== "bench" || state.source !== "live" || liveReconnecting) return;
  liveReconnecting = true;
  refreshTransport();
  liveStatus("input lost — trying the default device…", true);
  try {
    const track = await engine.startLive(null);
    await livePopulate();
    liveStatus(`live · ${track.label || "default input"}`);
    note(cardHTML("live input", "Device disappeared",
      "<p>Your input device vanished mid-note (unplugged?). Reconnected to the system default input.</p>"));
  } catch {
    liveStatus("input lost — check your interface, then press ▶", true);
  }
  liveReconnecting = false;
  refreshTransport();
  refreshFlow();
  updateHint();
};

// ---------------- output protection ----------------

let protTrips = 0, protLastTripAt = 0;
let protReason = "loud", protMetrics = null;

function syncProtectUI() {
  const led = $("#protectLed"), btn = $("#protectBtn");
  if (!led || !btn) return;
  const st = engine.protectState();
  led.classList.toggle("tripped", st === "open");
  led.classList.toggle("cooling", st === "cooling");
  btn.classList.toggle("tripped", st === "open");
  btn.classList.toggle("cooling", st === "cooling");
  btn.textContent = st === "armed" ? "protect" : st === "cooling" ? "cooling…" : "reset";
}

// which control most likely caused the trip? feedback knobs first —
// they're the usual suspects — then raw gain.
function protectCulprit() {
  const p = state.pedal;
  if (!p) return null;
  if (state.source === "live")
    return {
      knob: null,
      label: "acoustic feedback",
      hint: "your speakers are feeding your pickups and the loop is growing — headphones break it, or drop the input trim",
    };
  const suspects = [
    { id: "repeats", min: 0.75, to: 0.55, hint: "past ~85% every echo returns nearly as loud as it left — the loop grows instead of dying" },
    { id: "regen",   min: 0.75, to: 0.55, hint: "the delay line is re-feeding itself close to unity gain — the comb filter becomes a siren" },
    { id: "mix",     min: 0.9,  to: 0.6,  hint: "the wet path is stacked on top of an already-hot dry signal" },
    { id: "boost",   min: 0.7,  to: 0.45, hint: "everything downstream is being hit with several times the signal it expects" },
    { id: "level",   min: 0.75, to: 0.5,  hint: "the output stage is pushing the whole circuit's work well past unity" },
  ];
  for (const c of suspects) {
    const def = p.knobs.find((k) => k.id === c.id);
    if (def && state.knobs[c.id] > c.min)
      return { knob: c.id, label: def.label, to: c.to, hint: c.hint };
  }
  return null;
}

function showProtectModal() {
  openProtectModal({
    reason: protReason,
    metrics: protMetrics || engine.protectMetrics(),
    tripCount: protTrips,
    culprit: protectCulprit(),
    getLevel: () => engine.protectMetrics(),
    isHot: () => engine.protectHot(),
    onReset: closeRelay,
    onFix: (culprit) => {
      if (culprit.knob) {
        state.knobs[culprit.knob] = culprit.to;
        engine.setKnobs(state.knobs);
        repaintKnobs();
      }
      closeRelay();
    },
  });
}

async function closeRelay() {
  const how = await engine.resetProtect();
  syncProtectUI();
  if (how === "cooling") {
    note(cardHTML("output protect", "Relay waiting — circuit still hot",
      `<p>A real protection relay refuses to close onto a live fault. The output stays muted
       until the signal behind the relay calms down, then the relay closes itself. If it never
       cools, something is still screaming — turn it down.</p>`, "protect-note"));
  } else if (how === "rebuilt") {
    note(cardHTML("output protect", "Circuit rebuilt — relay closed",
      `<p>The runaway filled the delay lines with numbers too big to count. The board was
       rebuilt from your placed parts — settings intact — and sound is back with a soft
       start.</p>`));
  } else {
    note(cardHTML("output protect", "Relay closed — soft start",
      `<p>Sound ramps back over half a second, the way a real relay spares the speakers an
       inrush thump. If the danger is still there, the watchdog trips again.</p>`));
  }
}

engine.onProtectReady = () => {
  syncProtectUI();
  note(cardHTML("output protect", "Cooled — relay closed itself",
    `<p>The signal behind the relay dropped back to safe levels, so the relay closed with a
     soft start. Exactly how the real circuit behaves.</p>`));
};

engine.onProtect = (reason, metrics) => {
  const now = Date.now();
  protTrips = now - protLastTripAt < 30000 ? protTrips + 1 : 1;
  protLastTripAt = now;
  protReason = reason;
  protMetrics = metrics;
  syncProtectUI();
  if (state.view !== "bench") return;
  note(cardHTML("output protect", "Relay OPEN — sound cut",
    `<p>The output watchdog caught <b>${PROT_LABELS[reason] || reason}</b> — a level that could
     hurt ears or speakers. Output is muted until you close the relay.</p>`, "protect-note"));
  showProtectModal();
};

// ---------------- placement ----------------

function onBinClick(index) {
  const entry = orderedSlots[index];
  if (index === state.placed.size && !state.placed.has(entry.slot.id)) return placeNext();
  // placed → dossier as refresher; locked → dossier with "reading ahead" note
  showPart(index);
}

function onSlotActivate(slotId) {
  const entry = orderedSlots.find((o) => o.slot.id === slotId);
  if (!entry) return;
  onBinClick(entry.index);
}

function placeNext() {
  const entry = orderedSlots[state.placed.size];
  if (!entry) return;
  const { slot, stage, index } = entry;
  state.placed.add(slot.id);
  const part = CATALOG[slot.part];
  note(cardHTML(
    `part placed · ${stage.name}`,
    `${part.name} — ${slot.value}`,
    `<p>${slot.role}</p>
     <button class="nc-more" data-open-part="${index}">${slot.deep ? "⚡ the full story — electricity, numbers, what breaks" : "open the part dossier"} ▸</button>`
  ));

  const stageDone = stage.slots.every((s) => state.placed.has(s.id));
  if (stageDone) {
    state.built.add(stage.id);
    engine.setStage(stage.id, true);
    engine.setKnobs(state.knobs);
    note(cardHTML("⚡ now you hear it", stage.name,
      `<p>${stage.now}</p>
       <button class="nc-more" data-open-stage="${stage.id}">stage briefing ▸</button>`, "stage-note"));
    setProbe(stage.id);
  }

  const allDone = state.pedal.stages.every((s) => state.built.has(s.id));
  if (allDone) {
    saveBadge(state.pedal.id);
    stopAuto();
    const tips = state.pedal.tips.map((t) => `<li>${t}</li>`).join("");
    note(cardHTML("build complete", `${state.pedal.name} is alive`,
      `<p>Every stage is in the path. Now play with it:</p><ul>${tips}</ul>`, "done-note"));
    if (engine.ready && !engine.playing) engine.strum();
    openDoneModal(modalCtx(), { onStomp: () => $("#stompBtn")?.click() });
  }

  drawBoard();
  drawBin();
  refreshGuide();
  updateHint();
}

function resetBuild() {
  stopAuto();
  state.placed.clear();
  state.built.clear();
  engine.openPedal(state.pedal, engineState);
  drawBoard();
  drawBin();
  refreshGuide();
  setProbe("in");
  note(cardHTML("bench", "Board cleared", "<p>All parts back in the bin. Build it again — repetition is how circuits stick.</p>"));
  updateHint();
}

function toggleAuto() {
  if (autoTimer) return stopAuto();
  const btn = $("#autoBtn");
  btn.textContent = "Pause";
  autoTimer = setInterval(() => {
    if (state.placed.size >= orderedSlots.length) return stopAuto();
    placeNext();
  }, 1400);
  placeNext();
}

function stopAuto() {
  clearInterval(autoTimer);
  autoTimer = null;
  const btn = $("#autoBtn");
  if (btn) btn.textContent = "Auto-build";
}

// ---------------- notes panel: log + guide ----------------

function setNotesTab(which) {
  const isLog = which === "log";
  $("#ntabLog").classList.toggle("on", isLog);
  $("#ntabLog").setAttribute("aria-selected", String(isLog));
  $("#ntabGuide").classList.toggle("on", !isLog);
  $("#ntabGuide").setAttribute("aria-selected", String(!isLog));
  $("#notesFeed").hidden = !isLog;
  $("#notesGuide").hidden = isLog;
  if (isLog) $("#ntabLog .ntab-dot").hidden = true;
}

function cardHTML(kicker, title, bodyHTML, cls = "") {
  return `<div class="note-card ${cls}">
    <div class="nc-kicker">${kicker}</div>
    <h4>${title}</h4>
    ${bodyHTML}
  </div>`;
}

function note(html, prepend = true) {
  const feed = $("#notesFeed");
  if (!feed) return;
  const tpl = document.createElement("template");
  tpl.innerHTML = html.trim();
  const el = tpl.content.firstChild;
  if (prepend) feed.prepend(el);
  else feed.appendChild(el);
  while (feed.children.length > 40) feed.lastChild.remove();
  // reading the guide? light the log tab so the moment isn't lost
  if (feed.hidden) $("#ntabLog .ntab-dot").hidden = false;
}

function drawGuide() {
  const p = state.pedal;
  const stages = p.stages
    .map((s, i) => {
      const partsRows = s.slots
        .map((slot) => {
          const part = CATALOG[slot.part];
          const idx = orderedSlots.findIndex((o) => o.slot.id === slot.id);
          return `<button class="guide-part" data-open-part="${idx}">
            <span class="gp-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
            <span class="gp-name">${part.name} <i>${slot.value}</i></span>
            ${slot.deep ? `<span class="gp-deep" title="Full deep dive available">⚡</span>` : ""}
          </button>`;
        })
        .join("");
      return `<details class="guide-stage" data-guide-stage="${s.id}" ${i === 0 ? "open" : ""}>
        <summary><i class="gs-num">${i + 1}</i><span class="gs-name">${s.name}</span><b class="gs-count">0/${s.slots.length}</b></summary>
        <div class="gs-body">
          <p>${s.now}</p>
          <div class="gs-parts">${partsRows}</div>
        </div>
      </details>`;
    })
    .join("");

  const knobs = p.knobs.length
    ? `<div class="guide-k">the knobs</div>
       <div class="guide-knobs">${p.knobs
         .map((k) => `<div class="guide-knob"><b>${k.label}</b><span>${fmtKnob(k, 0)} → ${fmtKnob(k, 1)}</span></div>`)
         .join("")}
       ${p.modeSwitch ? `<div class="guide-knob"><b>${p.modeSwitch.label}</b><span>${p.modeSwitch.a} / ${p.modeSwitch.b}</span></div>` : ""}</div>`
    : "";

  $("#notesGuide").innerHTML = `
    <div class="guide-k">why this pedal works</div>
    <p class="guide-theory">${p.theory}</p>
    <div class="guide-k">the build, stage by stage</div>
    <div class="guide-stages">${stages}</div>
    ${knobs}
    <div class="guide-k">once it's built, try…</div>
    <ul class="guide-tips">${p.tips.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  refreshGuide();
}

// keep the guide's stage counters live without rebuilding the DOM
// (rebuilding would slam every <details> shut mid-read)
function refreshGuide() {
  const guide = $("#notesGuide");
  if (!guide) return;
  state.pedal.stages.forEach((s) => {
    const det = guide.querySelector(`[data-guide-stage="${s.id}"]`);
    if (!det) return;
    const placedN = s.slots.filter((sl) => state.placed.has(sl.id)).length;
    det.querySelector(".gs-count").textContent = `${placedN}/${s.slots.length}`;
    det.classList.toggle("built", state.built.has(s.id));
  });
}

function updateHint() {
  const el = $("#deckHint");
  if (!el) return;
  const allDone = state.pedal && state.pedal.stages.every((s) => state.built.has(s.id));
  if (allDone) {
    el.innerHTML = `build finished — <b>stomp it</b> to A/B against bypass, and abuse the knobs`;
  } else if (state.placed.size === 0) {
    el.innerHTML = `click the <b>glowing part</b> in the bin to start the build`;
  } else if (!engine.playing) {
    el.innerHTML = state.source === "live"
      ? `press <b>play</b> to open your guitar input`
      : `press <b>play</b> — hear the build so far while you work`;
  } else if (state.source === "live") {
    el.innerHTML = `your guitar is <b>in the circuit</b> — probe any scope to see your signal mid-flight`;
  } else {
    el.innerHTML = `keep placing parts — each finished stage <b>drops into the sound live</b>`;
  }
}

// ---------------- probes ----------------

function setProbe(id) {
  state.probe = id;
  scopes.setProbe(id);
  const label = $("#probeLabel");
  if (!label) return;
  if (id === "in") label.textContent = "INPUT (DRY)";
  else if (id === "out") label.textContent = "OUTPUT JACK";
  else {
    const st = state.pedal.stages.find((s) => s.id === id);
    label.textContent = st ? `AFTER: ${st.name.toUpperCase()}` : id.toUpperCase();
  }
}

// ---------------- knobs ----------------

function fmtKnob(def, v) {
  const val = def.log
    ? def.min * Math.pow(def.max / def.min, v)
    : def.min + (def.max - def.min) * v;
  switch (def.unit) {
    case "×": return `${val.toFixed(1)}×`;
    case "Hz": return val >= 1000 ? `${(val / 1000).toFixed(1)} kHz` : `${Math.round(val)} Hz`;
    case "ms": return `${Math.round(val)} ms`;
    case "s": return `${val.toFixed(1)} s`;
    case "dB": return `${val > 0 ? "+" : ""}${Math.round(val)} dB`;
    case "Q": return `Q ${val.toFixed(1)}`;
    default: return `${Math.round(val)}%`;
  }
}

function repaintKnobs() {
  const row = $("#knobsRow");
  if (!row || !state.pedal) return;
  row.innerHTML = state.pedal.knobs.length
    ? ""
    : `<span class="knobs-empty">no knobs — pure circuit</span>`;
  state.pedal.knobs.forEach((def) => row.appendChild(knobEl(def)));
}

function knobEl(def) {
  const wrap = document.createElement("div");
  wrap.className = "knob";
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "slider");
  wrap.setAttribute("aria-label", def.label);
  wrap.setAttribute("aria-valuemin", "0");
  wrap.setAttribute("aria-valuemax", "100");
  wrap.innerHTML = `
    <div class="knob-dial"><span class="knob-ptr"></span></div>
    <span class="knob-name">${def.label}</span>
    <span class="knob-val"></span>`;
  const dial = wrap.querySelector(".knob-dial");
  const ptr = wrap.querySelector(".knob-ptr");
  const valEl = wrap.querySelector(".knob-val");

  const paint = () => {
    const v = state.knobs[def.id];
    dial.style.setProperty("--pct", `${(v * 75).toFixed(1)}%`);
    ptr.style.setProperty("--rot", `${(-135 + v * 270).toFixed(1)}deg`);
    valEl.textContent = fmtKnob(def, v);
    wrap.setAttribute("aria-valuenow", String(Math.round(v * 100)));
    wrap.setAttribute("aria-valuetext", fmtKnob(def, v));
  };

  const setV = (v) => {
    state.knobs[def.id] = Math.min(1, Math.max(0, v));
    engine.setKnobs(state.knobs);
    paint();
  };

  let dragging = null;
  dial.addEventListener("pointerdown", (e) => {
    dragging = { y: e.clientY, v: state.knobs[def.id] };
    dial.setPointerCapture(e.pointerId);
  });
  dial.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    setV(dragging.v + (dragging.y - e.clientY) / 140);
  });
  dial.addEventListener("pointerup", () => (dragging = null));
  dial.addEventListener("dblclick", () => setV(def.value));
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") { setV(state.knobs[def.id] + 0.05); e.preventDefault(); }
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") { setV(state.knobs[def.id] - 0.05); e.preventDefault(); }
  });

  paint();
  return wrap;
}

// ============================================================
// boot
// ============================================================

backBtn.addEventListener("click", () => {
  stopAuto();
  engine.closePedal();
  renderShelf();
});

renderShelf();
scopes.start();
meterLoop();
setInterval(refreshLatencyReadout, 1000);

// debug handle (harmless in production, invaluable on the bench)
window.__lab = { engine, state, scopes };
