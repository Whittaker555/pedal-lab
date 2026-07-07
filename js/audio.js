// ============================================================
// audio.js — the Green Screamer's voice. Web Audio graph
// mirroring the real circuit stage-for-stage:
//   buffer:  highpass 60 Hz            (input conditioning)
//   clip:    hp 240 → ×(1+drive·40) → tanh soft clip → ×0.55
//   tone:    lowpass 500..5200 Hz      (the RC corner)
//   level:   ×0..1.35                  (output divider)
// Unbuilt stages pass the signal through untouched; stages
// crossfade in when built and back out when un-built.
//
// After the pedal's output jack comes the monitoring chain:
//   out → safety cut → limiter (optional) → amp sim (optional)
//       → DC blocker → master volume → speakers
// A watchdog analyser watches the final output; if the level
// runs away it cuts the volume fast. All of it is tunable or
// can be switched off in settings.
// ============================================================

const expmap = (k, a, b) => a * Math.pow(b / a, k);
const linmap = (k, a, b) => a + (b - a) * k;

// ------------------------------------------------------------
// Karplus–Strong pluck rendered straight into a Float32Array
// ------------------------------------------------------------
function pluckInto(data, sr, freq, start, dur, amp = 1) {
  const N = Math.floor(sr / freq);
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
  const s0 = Math.floor(start * sr);
  const len = Math.min(Math.floor(dur * sr), data.length - s0);
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = line[idx];
    const nxt = line[(idx + 1) % N];
    line[idx] = (cur + nxt) * 0.5 * 0.9965;
    const env = i < 200 ? i / 200 : 1;
    data[s0 + i] += cur * amp * env * Math.exp(-i / (sr * dur * 0.55));
    idx = (idx + 1) % N;
  }
}

function makePluckBuffer(ctx) {
  const sr = ctx.sampleRate, dur = 2.2;
  const buf = ctx.createBuffer(1, Math.ceil(sr * dur), sr);
  const d = buf.getChannelData(0);
  pluckInto(d, sr, 110, 0.05, 1.9, 0.9);
  pluckInto(d, sr, 220, 0.05, 1.6, 0.35);
  return buf;
}

function makeRiffBuffer(ctx) {
  const sr = ctx.sampleRate, dur = 3.6;
  const buf = ctx.createBuffer(1, Math.ceil(sr * dur), sr);
  const d = buf.getChannelData(0);
  const hits = [
    [0.0, 110.0, 0.5], [0.5, 110.0, 0.45], [1.0, 130.81, 0.5],
    [1.5, 146.83, 0.55], [2.0, 110.0, 0.5], [2.5, 98.0, 0.5],
    [3.0, 110.0, 0.62],
  ];
  for (const [t, f, a] of hits) {
    pluckInto(d, sr, f, t, 0.85, a);
    pluckInto(d, sr, f * 1.5, t, 0.7, a * 0.4);
  }
  return buf;
}

// ------------------------------------------------------------
// a stage that can be switched between "wire" and "circuit"
// ------------------------------------------------------------
class Stage {
  constructor(ctx) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dry = ctx.createGain();   // pass-through until built
    this.wet = ctx.createGain();
    this.dry.gain.value = 1;
    this.wet.gain.value = 0;
    this.input.connect(this.dry).connect(this.output);
    this.tap = ctx.createAnalyser();
    this.tap.fftSize = 2048;
    this.output.connect(this.tap);
    this.live = false;
  }
  wire(first, last = first) {
    this.input.connect(first);
    last.connect(this.wet).connect(this.output);
  }
  enable() {
    if (this.live) return;
    this.live = true;
    const t = this.ctx.currentTime;
    this.dry.gain.setTargetAtTime(0, t, 0.03);
    this.wet.gain.setTargetAtTime(1, t, 0.03);
  }
  disable() {
    if (!this.live) return;
    this.live = false;
    const t = this.ctx.currentTime;
    this.dry.gain.setTargetAtTime(1, t, 0.03);
    this.wet.gain.setTargetAtTime(0, t, 0.03);
  }
}

// ------------------------------------------------------------
export const DEFAULT_SETTINGS = {
  masterVolume: 0.85, // 0..1
  limiterOn: true,    // brick-wall limiter before the speakers
  autocutOn: true,    // watchdog that cuts runaway output
  autocutLevel: 0.85, // sustained RMS (full-scale) that trips it
  ampSimOn: false,    // speaker-cab EQ on the monitor path
  diGain: 0.8,        // input trim for the DI source
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.knobs = { drive: 0.55, tone: 0.5, level: 0.7 };
    this.bypassed = false;
    this.sourceName = "riff";
    this._srcNode = null;
    this._diStream = null;
    this.settings = { ...DEFAULT_SETTINGS };
    this.safetyCut = false;
    this.onSafetyCut = null; // callback when the watchdog trips
    this._hotSince = 0;
    this._scratch = new Float32Array(2048);
  }

  get running() { return !!this.ctx; }

  async start() {
    if (this.ctx) { await this.ctx.resume(); return; }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;

    this.inputBus = ctx.createGain();
    this.inputBus.gain.value = 0.7;
    this.inTap = ctx.createAnalyser();
    this.inTap.fftSize = 2048;
    this.inputBus.connect(this.inTap);

    // ---- the circuit, stage by stage ----
    const sBuf = new Stage(ctx);
    const hp60 = ctx.createBiquadFilter();
    hp60.type = "highpass"; hp60.frequency.value = 60;
    sBuf.wire(hp60);

    const sClip = new Stage(ctx);
    const hp240 = ctx.createBiquadFilter();
    hp240.type = "highpass"; hp240.frequency.value = 240; hp240.Q.value = 0.6;
    this.pre = ctx.createGain();
    const ws = ctx.createWaveShaper();
    ws.curve = this._tanhCurve(2.8);
    ws.oversample = "4x";
    const post = ctx.createGain();
    post.gain.value = 0.55;
    hp240.connect(this.pre).connect(ws).connect(post);
    sClip.wire(hp240, post);

    const sTone = new Stage(ctx);
    this.lp = ctx.createBiquadFilter();
    this.lp.type = "lowpass"; this.lp.Q.value = 0.8;
    sTone.wire(this.lp);

    const sLvl = new Stage(ctx);
    this.lvl = ctx.createGain();
    sLvl.wire(this.lvl);

    this.stages = { buffer: sBuf, clip: sClip, tone: sTone, level: sLvl };

    this.inputBus.connect(sBuf.input);
    sBuf.output.connect(sClip.input);
    sClip.output.connect(sTone.input);
    sTone.output.connect(sLvl.input);

    // ---- the output jack: true-bypass A/B ----
    this.wetOut = ctx.createGain();
    this.dryOut = ctx.createGain();
    this.dryOut.gain.value = 0;
    sLvl.output.connect(this.wetOut);
    this.inputBus.connect(this.dryOut);

    const jack = ctx.createGain(); // what leaves the pedal
    this.wetOut.connect(jack);
    this.dryOut.connect(jack);
    this.outTap = ctx.createAnalyser();
    this.outTap.fftSize = 2048;
    jack.connect(this.outTap);

    // ---- monitoring chain: safety → limiter → amp sim → out ----
    this.cutGain = ctx.createGain(); // safety watchdog's kill switch
    this.cutGain.gain.value = 1;
    jack.connect(this.cutGain);

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -9;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 14;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.12;
    this.limOnG = ctx.createGain();
    this.limOffG = ctx.createGain();
    this.cutGain.connect(this.limiter).connect(this.limOnG);
    this.cutGain.connect(this.limOffG);

    // amp sim: a simple speaker-cab EQ (a raw pedal into
    // full-range speakers sounds harsher than into a guitar amp)
    const ampBus = ctx.createGain();
    this.limOnG.connect(ampBus);
    this.limOffG.connect(ampBus);
    const cabHp = ctx.createBiquadFilter();
    cabHp.type = "highpass"; cabHp.frequency.value = 75;
    const cabPresence = ctx.createBiquadFilter();
    cabPresence.type = "peaking"; cabPresence.frequency.value = 2400;
    cabPresence.Q.value = 0.9; cabPresence.gain.value = 2.5;
    const cabLp = ctx.createBiquadFilter();
    cabLp.type = "lowpass"; cabLp.frequency.value = 4500; cabLp.Q.value = 0.7;
    this.ampOnG = ctx.createGain();
    this.ampOffG = ctx.createGain();
    ampBus.connect(cabHp).connect(cabPresence).connect(cabLp).connect(this.ampOnG);
    ampBus.connect(this.ampOffG);

    // DC blocker + master volume → speakers
    const dcBlock = ctx.createBiquadFilter();
    dcBlock.type = "highpass"; dcBlock.frequency.value = 10;
    this.master = ctx.createGain();
    this.ampOnG.connect(dcBlock);
    this.ampOffG.connect(dcBlock);
    dcBlock.connect(this.master).connect(ctx.destination);

    // watchdog listens at the very end of the chain
    this.finalTap = ctx.createAnalyser();
    this.finalTap.fftSize = 1024;
    this.master.connect(this.finalTap);
    this._watchdog = setInterval(() => this._watch(), 80);

    this.pluckBuf = makePluckBuffer(ctx);
    this.riffBuf = makeRiffBuffer(ctx);

    this._applyKnobs();
    this.applySettings(this.settings);
    this.setSource(this.sourceName);
  }

  _tanhCurve(k, n = 2048) {
    const c = new Float32Array(n);
    const norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / norm;
    }
    return c;
  }

  // ---------------- sources ----------------
  async setSource(name) {
    this.sourceName = name;
    if (!this.ctx) return;
    if (this._srcNode) {
      try { this._srcNode.stop(); } catch { /* not a buffer/osc */ }
      this._srcNode.disconnect();
      this._srcNode = null;
    }
    if (this._srcGain) this._srcGain.disconnect();
    if (name !== "di") this._stopDI();
    const ctx = this.ctx;
    const g = ctx.createGain();
    this._srcGain = g;
    g.connect(this.inputBus);
    if (name === "tone") {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 130.81; // C3
      g.gain.value = 0.45;
      osc.connect(g);
      osc.start();
      this._srcNode = osc;
    } else if (name === "pluck" || name === "riff") {
      const src = ctx.createBufferSource();
      src.buffer = name === "pluck" ? this.pluckBuf : this.riffBuf;
      src.loop = true;
      g.gain.value = 0.8;
      src.connect(g);
      src.start();
      this._srcNode = src;
    } else if (name === "di") {
      // live instrument in — raw, no browser processing
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      this._diStream = stream;
      const src = ctx.createMediaStreamSource(stream);
      g.gain.value = this.settings.diGain;
      src.connect(g);
      this._srcNode = { stop() {}, disconnect: () => src.disconnect() };
    } // 'mute' leaves silence
  }

  _stopDI() {
    if (this._diStream) {
      for (const tr of this._diStream.getTracks()) tr.stop();
      this._diStream = null;
    }
  }

  // ---------------- stages ----------------
  enableStage(id) { this.stages?.[id]?.enable(); }
  disableStage(id) { this.stages?.[id]?.disable(); }
  isStageLive(id) { return !!this.stages?.[id]?.live; }

  // ---------------- knobs ----------------
  setKnob(id, v01) {
    this.knobs[id] = Math.min(1, Math.max(0, v01));
    this._applyKnobs();
  }

  _applyKnobs() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const k = this.knobs;
    // the taught equation: gain = 1 + Rdrive/Rg = 1× .. ~41×
    this.pre.gain.setTargetAtTime(1 + k.drive * 40, t, 0.02);
    this.lp.frequency.setTargetAtTime(expmap(k.tone, 500, 5200), t, 0.02);
    this.lvl.gain.setTargetAtTime(linmap(k.level, 0, 1.35), t, 0.02);
  }

  setBypassed(b) {
    this.bypassed = b;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wetOut.gain.setTargetAtTime(b ? 0 : 1, t, 0.02);
    this.dryOut.gain.setTargetAtTime(b ? 1 : 0, t, 0.02);
  }

  // ---------------- settings / safety ----------------
  applySettings(s) {
    this.settings = { ...this.settings, ...s };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const st = this.settings;
    this.master.gain.setTargetAtTime(st.masterVolume, t, 0.03);
    this.limOnG.gain.setTargetAtTime(st.limiterOn ? 1 : 0, t, 0.03);
    this.limOffG.gain.setTargetAtTime(st.limiterOn ? 0 : 1, t, 0.03);
    this.ampOnG.gain.setTargetAtTime(st.ampSimOn ? 1 : 0, t, 0.03);
    this.ampOffG.gain.setTargetAtTime(st.ampSimOn ? 0 : 1, t, 0.03);
    if (this.sourceName === "di" && this._srcGain) {
      this._srcGain.gain.setTargetAtTime(st.diGain, t, 0.03);
    }
  }

  _watch() {
    if (!this.settings.autocutOn || this.safetyCut || !this.finalTap) return;
    const buf = this._scratch.subarray(0, this.finalTap.fftSize);
    this.finalTap.getFloatTimeDomainData(buf);
    let peak = 0, sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
      sum += buf[i] * buf[i];
    }
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    const hot = rms > this.settings.autocutLevel;
    if (!hot) { this._hotSince = 0; }
    else if (!this._hotSince) { this._hotSince = now; }
    // instant cut on a slam, or 350 ms of sustained overload
    if (peak > 1.35 || (this._hotSince && now - this._hotSince > 350)) {
      this._cut();
    }
  }

  _cut() {
    this.safetyCut = true;
    this._hotSince = 0;
    const t = this.ctx.currentTime;
    this.cutGain.gain.cancelScheduledValues(t);
    this.cutGain.gain.setTargetAtTime(0.02, t, 0.015); // ~fast mute
    this.onSafetyCut?.();
  }

  restoreAfterCut() {
    if (!this.safetyCut) return;
    this.safetyCut = false;
    const t = this.ctx.currentTime;
    this.cutGain.gain.setTargetAtTime(1, t, 0.15);
  }

  // ---------------- probes / scope ----------------
  analyserFor(id) {
    if (id === "in") return this.inTap ?? null;
    if (id === "out") return this.outTap ?? null;
    return this.stages?.[id]?.tap ?? null;
  }
}
