// ============================================================
// modals.js — content builders for the bench modals: the part
// dossier (tabbed deep dive), the stage briefing, and the
// build-complete card. Chrome comes from ui.js; main.js wires
// the click paths and passes bench context in.
// ============================================================

import { CATALOG, SYMBOLS } from "./catalog.js";
import { DIAGRAMS } from "./diagrams.js";
import { openModal } from "./ui.js";

const WIRE_INFO = {
  series: { label: "signal path", hint: "sits in the signal's way — everything flows through it" },
  shunt: { label: "shunt to ground", hint: "hangs off the path down to ground — an exit, not a gate" },
  rail: { label: "+9 V rail", hint: "lives on the power rail — support crew, not in the signal" },
  feedback: { label: "feedback loop", hint: "arcs from the stage's output back to its input" },
};

const WIRE_GLYPHS = {
  series: `<path d="M1 8h22" stroke-linecap="round"/><circle cx="12" cy="8" r="3.4" fill="currentColor" stroke="none"/>`,
  shunt: `<path d="M1 3h22M12 3v7M8 12h8M9.5 14.5h5M11 17h2" stroke-linecap="round"/>`,
  rail: `<path d="M1 3h22M12 3v10" stroke-linecap="round"/><path d="M9 9l3 4 3-4" fill="currentColor" stroke="none"/>`,
  feedback: `<path d="M3 13c0-9 18-9 18 0" stroke-linecap="round"/><path d="M6.4 10.5 3 13.6.6 9.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
};

const wireChip = (wire) => {
  const w = WIRE_INFO[wire];
  if (!w) return "";
  return `<span class="chip chip-wire" data-wire="${wire}" title="${w.hint}">
    <svg viewBox="0 0 24 18" aria-hidden="true">${WIRE_GLYPHS[wire] || ""}</svg>${w.label}</span>`;
};

const paras = (arr) => arr.map((p) => `<p>${p}</p>`).join("");

// ------------------------------------------------------------
// PART DOSSIER
// ctx: { pedal, orderedSlots, placedCount, isPlaced(id), onPlace() }
// ------------------------------------------------------------
export function openPartModal(ctx, index) {
  const dlg = openModal(buildPartModal(ctx, index));
  wirePartModal(dlg, ctx, index);
  return dlg;
}

function wirePartModal(dlg, ctx, index) {
  dlg.querySelectorAll("[data-part-nav]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const next = index + Number(btn.dataset.partNav);
      dlg.setContent(buildPartModal(ctx, next));
      wirePartModal(dlg, ctx, next);
    })
  );
  const placeBtn = dlg.querySelector("[data-place]");
  if (placeBtn)
    placeBtn.addEventListener("click", () => {
      dlg.close();
      ctx.onPlace();
    });
}

function buildPartModal(ctx, index) {
  const { slot, stage } = ctx.orderedSlots[index];
  const part = CATALOG[slot.part];
  const placed = ctx.isPlaced(slot.id);
  const isNext = index === ctx.placedCount;
  const deep = slot.deep || {};
  const stageIdx = ctx.pedal.stages.indexOf(stage);

  const status = placed
    ? `<span class="chip chip-on">on board ✓</span>`
    : isNext
      ? `<span class="chip chip-next">up next</span>`
      : `<span class="chip chip-later">later in the build</span>`;

  const headHTML = `<header class="modal-head">
    <span class="mh-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
    <div class="mh-text">
      <div class="mh-kicker">part ${index + 1} of ${ctx.orderedSlots.length} · ${stage.name} · stage ${stageIdx + 1}/${ctx.pedal.stages.length}</div>
      <h3 class="mh-title" id="modalTitle">${part.name} <span class="mh-val">${slot.value}</span></h3>
      <div class="mh-chips">${wireChip(slot.wire)}${status}</div>
    </div>
  </header>`;

  const lockedNote = !placed && !isNext
    ? `<p class="mm-note">Not on the board yet — parts go on in signal order, the same order the
       electrons meet them. You're reading ahead, which is allowed.</p>`
    : "";

  const jobHTML = `${lockedNote}
    <p class="mm-lead">${slot.role}</p>
    <div class="mm-101"><span class="mm-101-k">component 101 · what a ${part.name.toLowerCase()} is</span>
      <p>${part.what}</p></div>`;

  const tabs = [{ id: "job", label: "its job here", html: jobHTML }];

  if (deep.electricity) {
    const dia = deep.diagram && DIAGRAMS[deep.diagram]
      ? `<div class="mm-diagram">${DIAGRAMS[deep.diagram]}</div>`
      : "";
    tabs.push({ id: "elec", label: "⚡ the electricity", html: dia + paras(deep.electricity) });
  }
  if (deep.numbers)
    tabs.push({ id: "numbers", label: deep.numbersLabel || "the numbers", html: `<p>${deep.numbers}</p>` });
  if (deep.without)
    tabs.push({ id: "without", label: "pull it out and…", html: `<p>${deep.without}</p>` });

  const prev = index > 0
    ? `<button class="btn ghost" data-part-nav="-1">◂ ${CATALOG[ctx.orderedSlots[index - 1].slot.part].name}</button>`
    : `<span></span>`;
  const next = index < ctx.orderedSlots.length - 1
    ? `<button class="btn ghost" data-part-nav="1">${CATALOG[ctx.orderedSlots[index + 1].slot.part].name} ▸</button>`
    : `<span></span>`;
  const place = isNext ? `<button class="btn primary" data-place>place it on the board</button>` : "";
  const footHTML = `${prev}<span class="mf-mid">${place}</span>${next}`;

  return {
    className: "part-modal",
    accent: ctx.pedal.color,
    headHTML,
    tabs,
    footHTML,
  };
}

// ------------------------------------------------------------
// STAGE BRIEFING
// ------------------------------------------------------------
export function openStageModal(ctx, stageId, { onPart } = {}) {
  const stage = ctx.pedal.stages.find((s) => s.id === stageId);
  if (!stage) return null;
  const stageIdx = ctx.pedal.stages.indexOf(stage);
  const built = stage.slots.every((s) => ctx.isPlaced(s.id));
  const placedN = stage.slots.filter((s) => ctx.isPlaced(s.id)).length;

  const rows = stage.slots
    .map((slot) => {
      const part = CATALOG[slot.part];
      const idx = ctx.orderedSlots.findIndex((o) => o.slot.id === slot.id);
      return `<button class="mm-partrow ${ctx.isPlaced(slot.id) ? "done" : ""}" data-part-index="${idx}">
        <span class="mm-partrow-sym"><svg viewBox="0 0 64 40" aria-hidden="true">${SYMBOLS[part.sym]}</svg></span>
        <span class="mm-partrow-text"><b>${part.name}</b> <i>${slot.value}</i></span>
        <span class="mm-partrow-go">read ▸</span>
      </button>`;
    })
    .join("");

  const headHTML = `<header class="modal-head">
    <span class="mh-stagenum">${stageIdx + 1}</span>
    <div class="mh-text">
      <div class="mh-kicker">stage ${stageIdx + 1} of ${ctx.pedal.stages.length} · ${ctx.pedal.name}</div>
      <h3 class="mh-title" id="modalTitle">${stage.name}</h3>
      <div class="mh-chips">${
        built
          ? `<span class="chip chip-on">live in the signal path</span>`
          : `<span class="chip chip-later">${placedN}/${stage.slots.length} parts placed</span>`
      }</div>
    </div>
  </header>`;

  const bodyHTML = `
    <div class="mm-sec-k">${built ? "⚡ what you're hearing" : "⚡ what you'll hear when it's built"}</div>
    <p class="mm-lead">${stage.now}</p>
    <div class="mm-sec-k">the parts that do it</div>
    <div class="mm-partlist">${rows}</div>`;

  const dlg = openModal({
    className: "stage-modal",
    accent: ctx.pedal.color,
    headHTML,
    bodyHTML,
  });

  dlg.querySelectorAll("[data-part-index]").forEach((btn) =>
    btn.addEventListener("click", () => {
      dlg.close();
      onPart?.(Number(btn.dataset.partIndex));
    })
  );
  return dlg;
}

// ------------------------------------------------------------
// BUILD COMPLETE
// ------------------------------------------------------------
export function openDoneModal(ctx, { onStomp } = {}) {
  const p = ctx.pedal;
  const tips = p.tips.map((t) => `<li>${t}</li>`).join("");
  const knobs = p.knobs.length
    ? `<div class="mm-sec-k">on the control deck</div>
       <div class="mm-knobs">${p.knobs
         .map((k) => `<span class="chip">${k.label}</span>`)
         .join("")}${p.modeSwitch ? `<span class="chip">${p.modeSwitch.a} / ${p.modeSwitch.b}</span>` : ""}</div>`
    : "";

  const headHTML = `<header class="modal-head done-head">
    <span class="mh-led"></span>
    <div class="mh-text">
      <div class="mh-kicker">build complete · every stage live</div>
      <h3 class="mh-title" id="modalTitle">${p.name} is alive</h3>
    </div>
  </header>`;

  const bodyHTML = `
    <p class="mm-lead">All ${ctx.orderedSlots.length} parts are on the board and every stage is in the
    signal path. The circuit is yours now — here's how to make it talk:</p>
    <ul class="mm-tips">${tips}</ul>
    ${knobs}`;

  const footHTML = `<span></span><span class="mf-mid">
      <button class="btn primary" data-stomp>stomp it — A/B against bypass</button>
      <button class="btn ghost" data-keep>keep tweaking</button>
    </span><span></span>`;

  const dlg = openModal({
    className: "done-modal",
    accent: p.color,
    headHTML,
    bodyHTML,
    footHTML,
  });
  dlg.querySelector("[data-stomp]").addEventListener("click", () => {
    dlg.close();
    onStomp?.();
  });
  dlg.querySelector("[data-keep]").addEventListener("click", () => dlg.close());
  return dlg;
}

// ------------------------------------------------------------
// OUTPUT PROTECT — the relay tripped, the sound is cut
// ctx: { reason, metrics, tripCount, culprit,
//        getLevel(), isHot(), onReset(), onFix(culprit) }
// ------------------------------------------------------------

export const PROT_LABELS = {
  over: "over full scale",
  runaway: "feedback runaway",
  loud: "sustained scream",
  dc: "dc on the output",
  blown: "loop overflow",
};

const dbfs = (v) =>
  v > 0.00001 ? `${(20 * Math.log10(v)).toFixed(1)} dBFS` : "silence";

const PROT_STORIES = {
  over: (m) => `The output jack just saw <b>${m.peak.toFixed(2)}× digital full scale</b> — past the
    loudest sample a converter can reproduce. Everything above 1.0 arrives as hard clipping, and
    your DAC, speakers and ears take it raw.`,
  runaway: (m) => `The circuit was slamming the safety limiter at <b>${m.prePeak.toFixed(1)}× full
    scale</b> and climbing — a feedback loop regenerating faster than it decays. The limiter was
    the only thing between that and your ears, and it was losing.`,
  loud: (m) => `The output held <b>${dbfs(m.rms)} RMS</b> for nearly half a second straight. That's
    not a note — notes breathe. A continuous near-full-scale drone is self-oscillation, and in
    headphones it can do real damage fast.`,
  dc: (m) => `The output is carrying <b>DC</b> — a constant ${dbfs(Math.abs(m.dc))} push that never
    crosses zero. A speaker can't reproduce it: the voice coil just shoves to one side and heats
    up. DC is the classic silent speaker-killer.`,
  blown: () => `A feedback loop ran away until the samples overflowed past what floating-point
    audio can count — the digital equivalent of letting the smoke out. The delay lines are now
    full of <b>NaN</b> (not-a-number), and NaN never decays. Closing the relay rebuilds the
    circuit from the parts on your board, settings intact.`,
};

export function openProtectModal(ctx) {
  const m = ctx.metrics;
  const story = (PROT_STORIES[ctx.reason] || PROT_STORIES.loud)(m);

  const headHTML = `<header class="modal-head protect-head">
    <span class="mh-relay" aria-hidden="true">
      <svg viewBox="0 0 40 40"><path d="M20 4 8 22h9l-3 14L32 16h-10l4-12z" fill="currentColor"/></svg>
    </span>
    <div class="mh-text">
      <div class="mh-kicker">output protection · the relay is open</div>
      <h3 class="mh-title" id="modalTitle">Sound cut — that could have hurt</h3>
      <div class="mh-chips"><span class="chip chip-trip">${PROT_LABELS[ctx.reason] || ctx.reason}</span>${
        ctx.tripCount > 1 ? `<span class="chip chip-trip">trip #${ctx.tripCount}</span>` : ""
      }</div>
    </div>
  </header>`;

  const culpritHTML = ctx.culprit
    ? `<div class="prot-culprit">likely culprit: <b>${ctx.culprit.label}</b> — ${ctx.culprit.hint}</div>`
    : "";

  const repeatHTML = ctx.tripCount > 1
    ? `<p class="mm-note">That's trip ${ctx.tripCount} in a row — the settings themselves are the
       problem. Turn the culprit down before you close the relay again.</p>`
    : "";

  const bodyHTML = `
    <p class="mm-lead">${story}</p>
    <div class="prot-live">
      <span class="prot-live-k">behind the relay now</span>
      <div class="prot-meter"><i data-prot-bar></i></div>
      <b class="prot-state" data-prot-state>—</b>
    </div>
    ${culpritHTML}
    ${repeatHTML}
    <div class="mm-101"><span class="mm-101-k">why real amps do exactly this</span>
      <p>Between a power amp and its speakers sits a <b>protection relay</b>. A watchdog circuit
      measures what's about to hit the voice coils, and on DC, runaway level or thermal panic it
      clicks the relay open — silence beats a blown driver or ringing ears. You just met the
      software version. The scopes are still probing the muted circuit, so you can watch the
      problem while you fix it.</p></div>`;

  const blown = ctx.reason === "blown";
  const fixBtn = ctx.culprit && ctx.culprit.knob
    ? `<button class="btn primary" data-fix>turn ${ctx.culprit.label} down &amp; ${blown ? "rebuild" : "close the relay"}</button>`
    : "";
  const resetLabel = blown
    ? (fixBtn ? "rebuild as is" : "rebuild the circuit — sound back on")
    : (fixBtn ? "close it anyway" : "close the relay — sound back on");
  const footHTML = `<span></span><span class="mf-mid">
      ${fixBtn}
      <button class="btn ${fixBtn ? "ghost" : "primary"}" data-reset>${resetLabel}</button>
      <button class="btn ghost" data-mute>keep it muted</button>
    </span><span></span>`;

  const dlg = openModal({
    className: "protect-modal",
    accent: "#ff5a4a",
    headHTML,
    bodyHTML,
    footHTML,
  });

  // live meter of the (muted) signal — is it safe to reconnect?
  const bar = dlg.querySelector("[data-prot-bar]");
  const stateEl = dlg.querySelector("[data-prot-state]");
  const paintLevel = () => {
    const lvl = ctx.getLevel();
    if (lvl.broken) {
      // NaN reads as silence on a meter — don't let it look safe
      bar.style.width = "100%";
      stateEl.textContent = "GRAPH WRECKED";
      stateEl.classList.add("hot");
      return;
    }
    const hot = ctx.isHot();
    bar.style.width = `${Math.min(1, Math.sqrt(lvl.peak)) * 100}%`;
    stateEl.textContent = hot ? "STILL HOT" : "COOLED OFF";
    stateEl.classList.toggle("hot", hot);
  };
  paintLevel();
  const meterTimer = setInterval(paintLevel, 120);
  dlg.addEventListener("close", () => clearInterval(meterTimer));

  dlg.querySelector("[data-reset]").addEventListener("click", () => {
    dlg.close();
    ctx.onReset();
  });
  const fix = dlg.querySelector("[data-fix]");
  if (fix)
    fix.addEventListener("click", () => {
      dlg.close();
      ctx.onFix(ctx.culprit);
    });
  dlg.querySelector("[data-mute]").addEventListener("click", () => dlg.close());
  return dlg;
}
