// ============================================================
// ui.js — the HTML overlay. Mode-aware HUD (shelf / bench /
// build), parts tray, build step navigation, stage stepper,
// part dossiers, settings modal (audio safety lives here),
// the BASICS book, banners, toasts, knobs, scope probes.
// All DOM, no 3D.
// ============================================================

import { CATALOG, BASICS } from "./content.js";
import { diagramFor } from "./diagrams.js";

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

const WIRE_BADGES = {
  series: ["in the signal path", "series"],
  shunt: ["down to ground", "shunt"],
  rail: ["to the +9V rail", "rail"],
  feedback: ["output back to input", "feedback"],
};

// plain-English names for the scope's current listening point
const PROBE_NAMES = {
  in: "INPUT", buffer: "BUFFER", clip: "CLIP",
  tone: "TONE", level: "LEVEL", out: "OUTPUT",
};

export class UI {
  constructor({ stages, pedal }) {
    this.stages = stages;
    this.pedal = pedal;

    // wired up by main.js
    this.onStart = null;
    this.onPickPart = null;
    this.onProbe = null;
    this.onSource = null;
    this.onBypass = null;
    this.onKnob = null;
    this.onOpenDossier = null;
    this.onDismantle = null;
    this.onShelve = null;
    this.onTakeDown = null;
    this.onStepBack = null;
    this.onStepForward = null;
    this.onSkipBuild = null;
    this.onAssemble = null;
    this.onSettingsChange = null;
    this.onResetProgress = null;
    this.onRestoreAudio = null;

    this._buildTopbar();
    this._buildDock();
    this._buildDossier();
    this._buildActionbar();
    this._buildSettings();
    this._buildBasics();
    this._buildIntro();
    this.toastEl = $("#toast");
    this.bannerEl = $("#banner");

    $("#safety-restore").addEventListener("click", () => {
      this.hideSafety();
      this.onRestoreAudio?.();
    });
    $("#safety-settings").addEventListener("click", () => {
      this.hideSafety();
      this.onRestoreAudio?.();
      this.openSettings();
    });
  }

  setMode(mode) {
    document.body.dataset.mode = mode;
  }

  // ---------------- topbar ----------------
  _buildTopbar() {
    const stepper = $("#stepper");
    this.stepChips = this.stages.map((st, i) => {
      const chip = el("button", "step-chip locked",
        `<span class="step-n">${i + 1}</span><span class="step-name">${st.name}</span><i class="step-lamp"></i>`);
      chip.addEventListener("click", () => this.onProbe?.(st.id));
      stepper.append(chip);
      return chip;
    });

    const seg = $("#source-switch");
    this.sourceBtns = {};
    for (const [id, lbl] of [
      ["tone", "TEST TONE"], ["pluck", "PLUCK"], ["riff", "RIFF"],
      ["di", "DI IN"], ["mute", "MUTE"],
    ]) {
      const b = el("button", "seg-btn" + (id === "riff" ? " on" : ""), lbl);
      b.dataset.src = id;
      b.addEventListener("click", () => this.onSource?.(id));
      seg.append(b);
      this.sourceBtns[id] = b;
    }

    $("#bypass").addEventListener("click", () => this.onBypass?.());
    $("#open-settings").addEventListener("click", () => this.openSettings());
    $("#open-basics").addEventListener("click", () => this.openBasics());
  }

  setSourceUI(name) {
    for (const [id, b] of Object.entries(this.sourceBtns)) {
      b.classList.toggle("on", id === name);
    }
  }

  setBypassed(b) {
    $("#bypass").classList.toggle("bypassed", b);
    $("#bypass").textContent = b ? "BYPASSED" : "ENGAGED";
  }

  setStageStates(states) {
    // states: array of 'locked' | 'next' | 'live'
    states.forEach((s, i) => {
      this.stepChips[i].className = `step-chip ${s}`;
    });
  }

  // ---------------- action bar ----------------
  _buildActionbar() {
    $("#act-takedown").addEventListener("click", () => this.onTakeDown?.());
    $("#act-dismantle").addEventListener("click", () => this.onDismantle?.());
    $("#act-shelve").addEventListener("click", () => this.onShelve?.());
    $("#act-back").addEventListener("click", () => this.onStepBack?.());
    $("#act-fwd").addEventListener("click", () => this.onStepForward?.());
    $("#act-skip").addEventListener("click", () => this.onSkipBuild?.());
    $("#act-assemble").addEventListener("click", () => this.onAssemble?.());
  }

  setBenchBusy(busy) {
    for (const id of ["#act-dismantle", "#act-shelve"]) {
      $(id).disabled = busy;
    }
  }

  setBuildNav({ step, total, canBack, canFwd, complete }) {
    $("#build-step").textContent = `STEP ${step} / ${total}`;
    $("#act-back").disabled = !canBack;
    $("#act-fwd").disabled = !canFwd;
    $("#act-fwd").hidden = complete;
    // the escape hatch: always offer a way out of the build until it's
    // complete, at which point the celebratory ASSEMBLE takes its place
    $("#act-skip").hidden = complete;
    $("#act-skip").disabled = !canFwd;
    $("#act-assemble").hidden = !complete;
  }

  // ---------------- dock: tray, knobs, scope ----------------
  _buildDock() {
    const knobsWrap = $("#knobs");
    knobsWrap.append(el("div", "panel-head", "CONTROLS"));
    this.knobEls = {};
    for (const k of this.pedal.knobs) {
      const wrap = el("div", "knob locked");
      wrap.innerHTML = `
        <div class="knob-dial"><div class="knob-cap"><i></i></div></div>
        <div class="knob-label">${k.label}</div>
        <div class="knob-val">—</div>`;
      knobsWrap.append(wrap);
      this.knobEls[k.id] = { wrap, def: k, value: k.value };
      this._wireKnobDrag(wrap, k.id);
      this._paintKnob(k.id, k.value);
    }

    // the scope follows the build automatically; this just names where
    // it is currently listening (see setProbe)
    this.probeNow = $("#probe-now");
  }

  _wireKnobDrag(wrap, id) {
    const dial = wrap.querySelector(".knob-dial");
    let y0 = null, v0 = 0;
    dial.addEventListener("pointerdown", (e) => {
      if (wrap.classList.contains("locked")) return;
      try { dial.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      y0 = e.clientY; v0 = this.knobEls[id].value;
      e.preventDefault();
    });
    dial.addEventListener("pointermove", (e) => {
      if (y0 == null) return;
      const v = Math.min(1, Math.max(0, v0 + (y0 - e.clientY) / 150));
      this.onKnob?.(id, v);
    });
    dial.addEventListener("pointerup", () => { y0 = null; });
  }

  _paintKnob(id, v) {
    const { wrap, def } = this.knobEls[id];
    this.knobEls[id].value = v;
    const deg = -135 + v * 270;
    wrap.querySelector(".knob-cap").style.transform = `rotate(${deg}deg)`;
    let shown;
    if (def.log) {
      const val = def.min * Math.pow(def.max / def.min, v);
      shown = val >= 1000 ? (val / 1000).toFixed(1) + " k" + def.unit : Math.round(val) + " " + def.unit;
    } else {
      shown = Math.round(def.min + (def.max - def.min) * v) + " " + def.unit;
    }
    wrap.querySelector(".knob-val").textContent = shown;
  }

  setKnob(id, v) { this._paintKnob(id, v); }
  unlockKnob(id) { this.knobEls[id].wrap.classList.remove("locked"); }
  lockKnob(id) { this.knobEls[id].wrap.classList.add("locked"); }

  setProbe(id) {
    if (this.probeNow) this.probeNow.textContent = PROBE_NAMES[id] ?? id.toUpperCase();
  }

  // ---------------- tray ----------------
  renderTray(stage, placedSet, nextSlotId, stageIdx, total) {
    const head = $("#tray .tray-head");
    head.innerHTML = `STAGE ${stageIdx + 1}/${total} — <b>${stage.name}</b> <span class="tray-sub">${stage.sub}</span>`;
    const wrap = $("#tray-cards");
    wrap.innerHTML = "";
    for (const slot of stage.slots) {
      const placed = placedSet.has(slot.id);
      const isNext = slot.id === nextSlotId;
      const card = el("button",
        "part-card" + (placed ? " placed" : "") + (isNext ? " next" : ""));
      const [wireDesc] = WIRE_BADGES[slot.wire];
      card.innerHTML = `
        <div class="pc-top">
          <span class="pc-name">${CATALOG[slot.part].name}</span>
          <span class="pc-wire pc-${slot.wire}" title="${wireDesc}">${slot.wire}</span>
        </div>
        <div class="pc-value">${slot.value}</div>
        <div class="pc-cta">${placed ? "placed — click to inspect" : isNext ? "▶ PLACE THIS PART" : "waits its turn"}</div>`;
      card.addEventListener("click", () => {
        if (placed) this.onOpenDossier?.(slot.id);
        else if (isNext) this.onPickPart?.(slot.id);
        else this._shake(card);
      });
      wrap.append(card);
    }
  }

  trayDone(message) {
    $("#tray .tray-head").innerHTML = message;
    $("#tray-cards").innerHTML = "";
  }

  _shake(elm) {
    elm.classList.remove("shake");
    void elm.offsetWidth;
    elm.classList.add("shake");
    this.toast("Parts go in signal order — the highlighted card is next.");
  }

  // ---------------- dossier ----------------
  _buildDossier() {
    this.dossier = $("#dossier");
    $("#dossier-close").addEventListener("click", () => this.closeDossier());
  }

  openDossier(slot) {
    const d = slot.deep;
    const cat = CATALOG[slot.part];
    const [wireDesc, wireShort] = WIRE_BADGES[slot.wire];
    $("#dossier-title").innerHTML =
      `${cat.name} <span class="d-val">${slot.value}</span>`;
    $("#dossier-sub").innerHTML =
      `<span class="pc-wire pc-${slot.wire}">${wireShort}</span> ${wireDesc}`;

    const tabs = [
      ["job", "THE JOB", `<p class="d-role">${slot.role}</p><p class="d-what">${cat.what}</p>`],
      ["zap", "⚡ ELECTRICITY",
        `${diagramFor(d.diagram)}${d.electricity.map((p) => `<p>${p}</p>`).join("")}`],
      ["num", d.numbersLabel.toUpperCase(), `<p>${d.numbers}</p>`],
      ["wo", "WITHOUT IT", `<p class="d-without">${d.without}</p>`],
    ];
    const tabBar = $("#dossier-tabs");
    const body = $("#dossier-body");
    tabBar.innerHTML = "";
    const panes = {};
    tabs.forEach(([id, lbl, html], i) => {
      const b = el("button", "d-tab" + (i === 1 ? " on" : ""), lbl);
      b.addEventListener("click", () => {
        tabBar.querySelectorAll(".d-tab").forEach((x) => x.classList.remove("on"));
        b.classList.add("on");
        body.innerHTML = "";
        body.append(panes[id]);
        body.scrollTop = 0;
      });
      tabBar.append(b);
      panes[id] = el("div", "d-pane", html);
    });
    body.innerHTML = "";
    body.append(panes.zap); // lead with the electricity
    this.dossier.hidden = false;
    this.dossier.classList.remove("in");
    void this.dossier.offsetWidth;
    this.dossier.classList.add("in");
  }

  closeDossier() { this.dossier.hidden = true; }

  // ---------------- settings ----------------
  _buildSettings() {
    const modal = $("#settings-modal");
    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.dataset.close) this.closeSettings();
    });

    const emit = (patch) => this.onSettingsChange?.(patch);
    $("#set-limiter").addEventListener("change", (e) => emit({ limiterOn: e.target.checked }));
    $("#set-autocut").addEventListener("change", (e) => emit({ autocutOn: e.target.checked }));
    $("#set-autocut-level").addEventListener("input", (e) => {
      $("#set-autocut-val").textContent = `${e.target.value}%`;
      emit({ autocutLevel: e.target.value / 100 });
    });
    $("#set-volume").addEventListener("input", (e) => {
      $("#set-volume-val").textContent = `${e.target.value}%`;
      emit({ masterVolume: e.target.value / 100 });
    });
    $("#set-digain").addEventListener("input", (e) => {
      $("#set-digain-val").textContent = `${e.target.value}%`;
      emit({ diGain: e.target.value / 100 });
    });
    $("#set-ampsim").addEventListener("change", (e) => emit({ ampSimOn: e.target.checked }));
    $("#set-reset").addEventListener("click", () => {
      if (confirm("Reset build progress and settings?")) {
        this.closeSettings();
        this.onResetProgress?.();
      }
    });
  }

  setSettings(s) {
    $("#set-limiter").checked = s.limiterOn;
    $("#set-autocut").checked = s.autocutOn;
    $("#set-autocut-level").value = Math.round(s.autocutLevel * 100);
    $("#set-autocut-val").textContent = `${Math.round(s.autocutLevel * 100)}%`;
    $("#set-volume").value = Math.round(s.masterVolume * 100);
    $("#set-volume-val").textContent = `${Math.round(s.masterVolume * 100)}%`;
    $("#set-digain").value = Math.round(s.diGain * 100);
    $("#set-digain-val").textContent = `${Math.round(s.diGain * 100)}%`;
    $("#set-ampsim").checked = s.ampSimOn;
  }

  openSettings() { $("#settings-modal").hidden = false; }
  closeSettings() { $("#settings-modal").hidden = true; }

  // ---------------- the basics book ----------------
  _buildBasics() {
    const modal = $("#basics-modal");
    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.dataset.close) this.closeBasics();
    });
    $("#basics-title").textContent = BASICS.title;
    const nav = $("#basics-nav");
    this.chapterBtns = BASICS.chapters.map((ch, i) => {
      const b = el("button", "book-chapter" + (i === 0 ? " on" : ""), ch.title);
      b.addEventListener("click", () => this._showChapter(ch, b));
      nav.append(b);
      return b;
    });
    this._showChapter(BASICS.chapters[0], this.chapterBtns[0]);
  }

  _showChapter(ch, btn) {
    this.chapterBtns.forEach((b) => b.classList.remove("on"));
    btn.classList.add("on");
    const c = $("#basics-content");
    c.innerHTML = `
      <h4>${ch.title}</h4>
      ${ch.diagrams.map((d) => diagramFor(d)).join("")}
      ${ch.body.map((p) => `<p>${p}</p>`).join("")}
      ${ch.seeIt ? `<div class="book-seeit">${ch.seeIt}</div>` : ""}`;
    c.scrollTop = 0;
  }

  openBasics() { $("#basics-modal").hidden = false; }
  closeBasics() { $("#basics-modal").hidden = true; }

  // ---------------- safety ----------------
  showSafety() { $("#safety").hidden = false; }
  hideSafety() { $("#safety").hidden = true; }

  // ---------------- banner, toast, intro, finale ----------------
  showBanner(stage, isLast) {
    return new Promise((res) => {
      this.bannerEl.innerHTML = `
        <div class="banner-card">
          <div class="banner-kicker">STAGE ${isLast ? "COMPLETE — BUILD DONE" : "LIVE"}</div>
          <h2>${stage.name} <em>· ${stage.sub}</em></h2>
          <p>${stage.now}</p>
          <button class="btn-big" id="banner-go">${isLast ? "CONTINUE →" : "KEEP BUILDING →"}</button>
        </div>`;
      this.bannerEl.hidden = false;
      $("#banner-go").addEventListener("click", () => {
        this.bannerEl.hidden = true;
        res();
      }, { once: true });
    });
  }

  toast(text, ms = 2600) {
    const t = el("div", "toast-line", text);
    this.toastEl.append(t);
    requestAnimationFrame(() => t.classList.add("in"));
    setTimeout(() => {
      t.classList.remove("in");
      setTimeout(() => t.remove(), 400);
    }, ms);
  }

  setIntro(resume) {
    if (resume) {
      $("#intro-start").textContent = "RESUME WHERE YOU LEFT OFF";
    }
  }

  _buildIntro() {
    $("#intro-start").addEventListener("click", async () => {
      $("#intro").classList.add("gone");
      setTimeout(() => { $("#intro").hidden = true; }, 700);
      this.onStart?.();
    });
  }

  showFinale() {
    const f = $("#finale");
    f.querySelector("#finale-tips").innerHTML =
      this.pedal.tips.map((t) => `<li>${t}</li>`).join("");
    f.hidden = false;
    requestAnimationFrame(() => f.classList.add("in"));
    $("#finale-play").addEventListener("click", () => {
      f.classList.remove("in");
      setTimeout(() => { f.hidden = true; }, 500);
    }, { once: true });
  }
}
