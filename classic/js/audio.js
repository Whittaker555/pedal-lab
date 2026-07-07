// ============================================================
// audio.js — the sound of the lab.
//
// * SourceRig: a Karplus-Strong "guitar" (test tone / pluck /
//   riff loop) so every effect can be heard, not just believed.
// * Per-pedal DSP graphs whose stage ids mirror pedals.js.
//   Standard stages crossfade dry↔wet as parts are placed;
//   loop-y stages (delay feedback, flanger regen…) flip real
//   feedback paths on instead.
// * An AnalyserNode taps every stage boundary — the scopes on
//   the board read straight from these.
// ============================================================

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const expmap = (t, a, b) => a * Math.pow(b / a, clamp(t, 0, 1));
const linmap = (t, a, b) => a + (b - a) * clamp(t, 0, 1);

function makeCurve(fn, n = 2049) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = fn(x);
  }
  return c;
}

function shaper(ctx, fn) {
  const s = ctx.createWaveShaper();
  s.curve = makeCurve(fn);
  s.oversample = "4x";
  return s;
}

function biquad(ctx, type, freq, q = 0.707, gain = 0) {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = freq;
  b.Q.value = q;
  b.gain.value = gain;
  return b;
}

function gain(ctx, v = 1) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

function tapNode(ctx) {
  const a = ctx.createAnalyser();
  a.fftSize = 2048;
  return a;
}

const RAMP = 0.035;
function setP(param, v, ctx, ramp = 0.03) {
  param.setTargetAtTime(v, ctx.currentTime, ramp);
}

// ---- stage frameworks --------------------------------------

// crossfade stage: dry passthrough until "built", then wet path
function xStage(ctx) {
  const input = gain(ctx);
  const output = gain(ctx);
  const dry = gain(ctx, 1);
  const wet = gain(ctx, 0);
  input.connect(dry);
  dry.connect(output);
  wet.connect(output);
  const tap = tapNode(ctx);
  output.connect(tap);
  const st = {
    input,
    output,
    tap,
    on: false,
    // wire the wet path: input -> first ... last -> wet
    wire(first, last) {
      input.connect(first);
      (last || first).connect(wet);
    },
    // wet path assembled manually from st.input elsewhere;
    // only hook its final node into the crossfade
    wireOut(last) {
      last.connect(wet);
    },
    setOn(v) {
      st.on = v;
      setP(dry.gain, v ? 0 : 1, ctx, RAMP);
      setP(wet.gain, v ? 1 : 0, ctx, RAMP);
    },
  };
  return st;
}

// passthrough stage whose completion flips a side effect
function passStage(ctx, onToggle) {
  const input = gain(ctx);
  const output = gain(ctx);
  input.connect(output);
  const tap = tapNode(ctx);
  output.connect(tap);
  const st = {
    input,
    output,
    tap,
    on: false,
    setOn(v) {
      st.on = v;
      onToggle && onToggle(v);
    },
  };
  return st;
}

function series(...stages) {
  for (let i = 0; i < stages.length - 1; i++)
    stages[i].output.connect(stages[i + 1].input);
  return { input: stages[0].input, output: stages[stages.length - 1].output };
}

function makeLFO(ctx, freq = 1) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const g = gain(ctx, 0);
  osc.connect(g);
  osc.start();
  return { osc, g };
}

// ---- reverb impulse response -------------------------------

function makeIR(ctx, decaySec) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * Math.min(decaySec * 1.4, 6)));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp((-3 * t) / decaySec);
      // progressively darker noise = high frequencies dying first
      const coef = clamp(0.25 + (0.65 * i) / len, 0, 0.92);
      lp = lp * coef + (Math.random() * 2 - 1) * (1 - coef);
      d[i] = lp * env;
    }
  }
  return buf;
}

// ============================================================
// SourceRig — the guitarist in the box
// ============================================================

const SEMI = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
function noteHz(name) {
  const m = name.match(/^([A-G]#?)(\d)$/);
  const midi = 12 * (parseInt(m[2], 10) + 1) + SEMI[m[1]];
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const RIFF_BPM = 104;
const RIFF_BEATS = 8;
const RIFF = [
  [0, "E2", 1], [1, "G2", 0.9], [1.75, "A2", 0.9], [2.5, "E3", 0.85],
  [3.25, "D3", 0.85], [4, "B2", 0.95], [5, "G2", 0.85], [5.5, "A2", 1.5],
  [7, "E2", 0.6], [7.5, "E2", 0.7],
];
const PLUCK_BEATS = 4; // one lonely note every ~2.3s — perfect for echoes

class SourceRig {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.bus = gain(ctx, 0.62);
    const smooth = biquad(ctx, "lowpass", 6500, 0.5);
    this.bus.connect(smooth);
    smooth.connect(dest);
    this.type = "riff";
    this.playing = false;
    this._timer = null;
    this._nextBeat = 0;
    this._nextTime = 0;
    this._tone = null;
    this._bufs = new Map();
  }

  _pluckBuf(hz) {
    const key = hz.toFixed(1);
    if (this._bufs.has(key)) return this._bufs.get(key);
    const sr = this.ctx.sampleRate;
    const N = Math.max(2, Math.round(sr / hz));
    const len = Math.floor(sr * 2.2);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    let last = 0;
    for (let i = 0; i < N; i++) {
      const w = Math.random() * 2 - 1;
      last = 0.55 * w + 0.45 * last; // pre-soften the pluck
      ring[i] = last;
    }
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      const nxt = ring[(idx + 1) % N];
      d[i] = cur;
      ring[idx] = (cur + nxt) * 0.499; // decay + string damping
      idx = (idx + 1) % N;
    }
    this._bufs.set(key, buf);
    return buf;
  }

  _playNote(name, when, vel = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._pluckBuf(noteHz(name));
    const g = gain(this.ctx, vel);
    src.connect(g);
    g.connect(this.bus);
    src.start(when);
    src.stop(when + 2.3);
    src.onended = () => g.disconnect();
  }

  strum() {
    const t = this.ctx.currentTime + 0.02;
    ["E2", "B2", "E3"].forEach((n, i) => this._playNote(n, t + i * 0.014, 0.85));
  }

  setType(t) {
    const was = this.playing;
    if (was) this.stop();
    this.type = t;
    if (was) this.start();
  }

  start() {
    if (this.playing) return;
    this.playing = true;
    if (this.type === "tone") {
      this._tone = this.ctx.createOscillator();
      this._tone.frequency.value = 110;
      const g = gain(this.ctx, 0.42);
      this._tone.connect(g);
      g.connect(this.bus);
      this._tone.start();
      this._toneGain = g;
      return;
    }
    const spb = 60 / RIFF_BPM;
    const pattern = this.type === "riff" ? RIFF : [[0, "A2", 1]];
    const loop = this.type === "riff" ? RIFF_BEATS : PLUCK_BEATS;
    this._nextBeat = 0;
    this._nextTime = this.ctx.currentTime + 0.08;
    const tick = () => {
      const horizon = this.ctx.currentTime + 0.4;
      while (this._nextTime < horizon) {
        const base = this._nextBeat;
        for (const [b, n, v] of pattern)
          this._playNote(n, this._nextTime + b * spb, v * 0.95);
        this._nextBeat = base + loop;
        this._nextTime += loop * spb;
      }
    };
    tick();
    this._timer = setInterval(tick, 120);
  }

  stop() {
    this.playing = false;
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this._tone) {
      const t = this._tone, g = this._toneGain;
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      setTimeout(() => { try { t.stop(); } catch {} g.disconnect(); }, 120);
      this._tone = null;
    }
  }
}

// ============================================================
// LiveInput — a real guitar through a real interface.
// getUserMedia with all "voice" processing off (echo cancellation
// would hear the monitored output and cancel the guitar as echo),
// a channel picker (interfaces put the guitar on input 1 of a
// stereo pair), a trim gain, and a meter tap for level checks.
// ============================================================

class LiveInput {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.stream = null;
    this.node = null; // MediaStreamAudioSourceNode
    this.split = null;
    this.pick = null;
    this.channel = "1"; // "1" | "2" | "sum"
    this.trim = gain(ctx, 1);
    this.meter = tapNode(ctx);
    this.monitor = gain(ctx, 0);
    this.trim.connect(this.meter);
    this.trim.connect(this.monitor);
    this.monitor.connect(dest);
    this.onEnded = null; // device unplugged mid-note
  }

  static supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  async start(deviceId) {
    this.stop();
    const audio = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      voiceIsolation: false,
      latency: 0,
      channelCount: { ideal: 2 },
      sampleRate: { ideal: this.ctx.sampleRate },
    };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    track.addEventListener("ended", () => this.onEnded && this.onEnded());
    this.node = this.ctx.createMediaStreamSource(stream);
    this._wireChannel();
    return track;
  }

  _wireChannel() {
    if (!this.node) return;
    try { this.node.disconnect(); } catch {}
    if (this.split) { try { this.split.disconnect(); } catch {} this.split = null; }
    if (this.pick) { try { this.pick.disconnect(); } catch {} this.pick = null; }
    const track = this.stream && this.stream.getAudioTracks()[0];
    const chans = (track && track.getSettings && track.getSettings().channelCount) || 2;
    if (this.channel === "sum" || chans < 2) {
      const mono = gain(this.ctx, 1);
      mono.channelCount = 1;
      mono.channelCountMode = "explicit";
      mono.channelInterpretation = "speakers"; // downmix, don't discard
      this.node.connect(mono);
      mono.connect(this.trim);
      this.pick = mono;
    } else {
      this.split = this.ctx.createChannelSplitter(2);
      const pick = gain(this.ctx, 1);
      this.node.connect(this.split);
      this.split.connect(pick, this.channel === "2" ? 1 : 0, 0);
      pick.connect(this.trim);
      this.pick = pick;
    }
  }

  setChannel(ch) {
    this.channel = ch;
    this._wireChannel();
  }

  setTrim(v) { setP(this.trim.gain, v, this.ctx, 0.02); }
  setMonitor(on) { setP(this.monitor.gain, on ? 1 : 0, this.ctx, 0.02); }

  stop() {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    if (this.node) { try { this.node.disconnect(); } catch {} this.node = null; }
    if (this.split) { try { this.split.disconnect(); } catch {} this.split = null; }
    if (this.pick) { try { this.pick.disconnect(); } catch {} this.pick = null; }
    try {
      this.monitor.gain.cancelScheduledValues(this.ctx.currentTime);
      this.monitor.gain.value = 0;
    } catch {}
  }

  get running() { return !!this.stream; }

  track() { return this.stream ? this.stream.getAudioTracks()[0] : null; }

  inputLatency() {
    const t = this.track();
    if (!t || !t.getSettings) return null;
    const s = t.getSettings();
    return typeof s.latency === "number" ? s.latency : null;
  }
}

// ============================================================
// Per-pedal DSP builders — stage ids mirror pedals.js
// Each returns { stages: {id: stage}, chainIO, update(k), setMode? }
// ============================================================

const BUILDERS = {
  // ---------------- boost ----------------
  boost(ctx) {
    const sIn = xStage(ctx);
    sIn.wire(biquad(ctx, "highpass", 25));
    const sAmp = xStage(ctx);
    const g = gain(ctx, 3);
    sAmp.wire(g);
    const sOut = xStage(ctx);
    const lvl = gain(ctx, 0.8);
    sOut.wire(lvl);
    return {
      stages: { input: sIn, amp: sAmp, output: sOut },
      chainIO: series(sIn, sAmp, sOut),
      update(k) {
        setP(g.gain, expmap(k.boost, 1, 8), ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.1), ctx);
      },
    };
  },

  // ---------------- overdrive ----------------
  overdrive(ctx) {
    const sBuf = xStage(ctx);
    sBuf.wire(biquad(ctx, "highpass", 60));

    const sClip = xStage(ctx);
    const hp = biquad(ctx, "highpass", 240, 0.6);
    const pre = gain(ctx, 8);
    const ws = shaper(ctx, (x) => Math.tanh(2.8 * x) / Math.tanh(2.8));
    const post = gain(ctx, 0.55);
    hp.connect(pre); pre.connect(ws); ws.connect(post);
    sClip.wire(hp, post);

    const sTone = xStage(ctx);
    const lp = biquad(ctx, "lowpass", 1800, 0.8);
    sTone.wire(lp);

    const sLvl = xStage(ctx);
    const lvl = gain(ctx, 0.9);
    sLvl.wire(lvl);

    return {
      stages: { buffer: sBuf, clip: sClip, tone: sTone, level: sLvl },
      chainIO: series(sBuf, sClip, sTone, sLvl),
      update(k) {
        // mirrors the taught equation: gain = 1 + Rdrive/Rg = 1x .. ~41x
        setP(pre.gain, 1 + k.drive * 40, ctx);
        setP(lp.frequency, expmap(k.tone, 500, 5200), ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.35), ctx);
      },
    };
  },

  // ---------------- distortion ----------------
  distortion(ctx) {
    const sGain = xStage(ctx);
    const pre = gain(ctx, 20);
    const rail = shaper(ctx, (x) => clamp(x, -1, 1)); // op-amp hits the 9V ceiling
    const post = gain(ctx, 0.7);
    pre.connect(rail); rail.connect(post);
    sGain.wire(pre, post);

    const sClip = xStage(ctx);
    const dio = shaper(ctx, (x) => clamp(x * 2.5, -0.35, 0.35));
    const make = gain(ctx, 2.1);
    dio.connect(make);
    sClip.wire(dio, make);

    const sFil = xStage(ctx);
    const lp = biquad(ctx, "lowpass", 1600, 0.7);
    sFil.wire(lp);

    const sOut = xStage(ctx);
    const lvl = gain(ctx, 0.8);
    sOut.wire(lvl);

    return {
      stages: { gain: sGain, clip: sClip, filter: sFil, out: sOut },
      chainIO: series(sGain, sClip, sFil, sOut),
      update(k) {
        setP(pre.gain, 3 + k.dist * 80, ctx);
        setP(lp.frequency, expmap(k.filter, 500, 6000), ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.2), ctx);
      },
    };
  },

  // ---------------- fuzz ----------------
  fuzz(ctx) {
    const sQ1 = xStage(ctx);
    const pre1 = gain(ctx, 6);
    const ws1 = shaper(ctx, (x) => Math.tanh(1.6 * (x + 0.22)) - Math.tanh(1.6 * 0.22));
    const post1 = gain(ctx, 0.85);
    pre1.connect(ws1); ws1.connect(post1);
    sQ1.wire(pre1, post1);

    const sQ2 = xStage(ctx);
    const pre2 = gain(ctx, 12);
    const ws2 = shaper(ctx, (x) => {
      const gated = Math.abs(x) < 0.035 ? x * 0.25 : x; // sputter as notes die
      return Math.tanh(4 * gated);
    });
    const post2 = gain(ctx, 0.5);
    pre2.connect(ws2); ws2.connect(post2);
    sQ2.wire(pre2, post2);

    const sOut = xStage(ctx);
    const lvl = gain(ctx, 0.75);
    sOut.wire(lvl);

    return {
      stages: { q1: sQ1, q2: sQ2, out: sOut },
      chainIO: series(sQ1, sQ2, sOut),
      update(k) {
        setP(pre2.gain, 3 + k.fuzz * 30, ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.1), ctx);
      },
    };
  },

  // ---------------- compressor ----------------
  comp(ctx) {
    const sEnv = xStage(ctx);
    sEnv.wire(gain(ctx, 1)); // the "ear" listens; audio passes untouched

    const sOta = xStage(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.ratio.value = 10;
    comp.knee.value = 6;
    comp.release.value = 0.25;
    const make = gain(ctx, 1.6);
    comp.connect(make);
    sOta.wire(comp, make);

    const sMk = xStage(ctx);
    const lvl = gain(ctx, 1);
    sMk.wire(lvl);

    return {
      stages: { env: sEnv, ota: sOta, makeup: sMk },
      chainIO: series(sEnv, sOta, sMk),
      update(k) {
        setP(comp.threshold, -16 - k.sustain * 32, ctx);
        setP(comp.attack, linmap(k.attack, 0.001, 0.06), ctx);
        setP(make.gain, 1 + k.sustain * 2.2, ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.4), ctx);
      },
    };
  },

  // ---------------- wah ----------------
  wah(ctx) {
    const sDrv = xStage(ctx);
    sDrv.wire(gain(ctx, 1.15));

    const sTank = xStage(ctx);
    const bp = biquad(ctx, "bandpass", 660, 6);
    const make = gain(ctx, 1.7);
    bp.connect(make);
    sTank.wire(bp, make);

    let rockOn = false;
    const sRock = passStage(ctx, (v) => { rockOn = v; api.update(lastK); });

    let lastK = {};
    const api = {
      stages: { drive: sDrv, tank: sTank, rock: sRock },
      chainIO: series(sDrv, sTank, sRock),
      update(k) {
        lastK = k;
        // until the treadle exists, the peak is parked half-open at 660 Hz
        setP(bp.frequency, rockOn ? expmap(k.pedal, 350, 2100) : 660, ctx, 0.02);
        setP(bp.Q, linmap(k.reso, 1.5, 12), ctx);
      },
    };
    return api;
  },

  // ---------------- eq ----------------
  eq(ctx) {
    const sB = xStage(ctx);
    const b = biquad(ctx, "lowshelf", 150);
    sB.wire(b);
    const sM = xStage(ctx);
    const m = biquad(ctx, "peaking", 800, 1.1);
    sM.wire(m);
    const sT = xStage(ctx);
    const t = biquad(ctx, "highshelf", 3200);
    sT.wire(t);
    return {
      stages: { bass: sB, mid: sM, treble: sT },
      chainIO: series(sB, sM, sT),
      update(k) {
        setP(b.gain, (k.bass - 0.5) * 30, ctx);
        setP(m.gain, (k.mid - 0.5) * 30, ctx);
        setP(t.gain, (k.treble - 0.5) * 30, ctx);
      },
    };
  },

  // ---------------- tremolo ----------------
  trem(ctx) {
    let lfoOn = false, valveOn = false, lastK = {};
    const { osc, g: lg } = makeLFO(ctx, 4);

    const sLfo = passStage(ctx, (v) => { lfoOn = v; api.update(lastK); });

    const sValve = xStage(ctx);
    const valve = gain(ctx, 1);
    lg.connect(valve.gain);
    sValve.wire(valve);
    const origSetOn = sValve.setOn;
    sValve.setOn = (v) => { valveOn = v; origSetOn(v); api.update(lastK); };

    const sOut = xStage(ctx);
    sOut.wire(biquad(ctx, "highpass", 25));

    const api = {
      stages: { lfo: sLfo, valve: sValve, out: sOut },
      chainIO: series(sLfo, sValve, sOut),
      update(k) {
        lastK = k;
        const d = lfoOn && valveOn ? k.depth : 0;
        setP(osc.frequency, expmap(k.rate, 0.5, 12), ctx);
        setP(valve.gain, 1 - d * 0.48, ctx);
        setP(lg.gain, d * 0.48, ctx);
      },
    };
    return api;
  },

  // ---------------- phaser ----------------
  phaser(ctx) {
    let lfoOn = false, lastK = {};
    const { osc, g: lg } = makeLFO(ctx, 0.6);

    const sLfo = passStage(ctx, (v) => { lfoOn = v; api.update(lastK); });

    const sStages = xStage(ctx);
    const aps = [300, 450, 650, 900].map((f) => biquad(ctx, "allpass", f, 0.6));
    for (let i = 0; i < aps.length - 1; i++) aps[i].connect(aps[i + 1]);
    aps.forEach((ap) => lg.connect(ap.frequency));
    sStages.wire(aps[0], aps[3]);

    const sMix = xStage(ctx);
    const sum = gain(ctx, 1);
    const wetG = gain(ctx, 0.5);
    const dryG = gain(ctx, 0.5);
    sMix.input.connect(wetG);      // the phase-shifted copy
    sStages.input.connect(dryG);   // the dry signal, pre-ladder
    wetG.connect(sum);
    dryG.connect(sum);
    sMix.wireOut(sum);             // notches appear only when this stage is built

    const api = {
      stages: { lfo: sLfo, stages: sStages, mix: sMix },
      chainIO: series(sLfo, sStages, sMix),
      update(k) {
        lastK = k;
        setP(osc.frequency, expmap(k.rate, 0.1, 6), ctx);
        setP(lg.gain, lfoOn ? 80 + k.depth * 620 : 0, ctx);
      },
    };
    return api;
  },

  // ---------------- chorus ----------------
  chorus(ctx) {
    let mode = "a"; // a = chorus, b = vibrato
    const { osc, g: lg } = makeLFO(ctx, 0.8);
    let lfoOn = false, lastK = {};

    const sBbd = xStage(ctx);
    const dly = ctx.createDelay(0.1);
    dly.delayTime.value = 0.016;
    lg.connect(dly.delayTime);
    sBbd.wire(dly);

    const sLfo = passStage(ctx, (v) => { lfoOn = v; api.update(lastK); });

    const sMix = xStage(ctx);
    const sum = gain(ctx, 1);
    const wetG = gain(ctx, 0.85);
    const dryG = gain(ctx, 0.85);
    sMix.input.connect(wetG);
    sBbd.input.connect(dryG); // true dry, from before the buckets
    wetG.connect(sum);
    dryG.connect(sum);
    sMix.wireOut(sum);

    const api = {
      stages: { bbd: sBbd, lfo: sLfo, mix: sMix },
      chainIO: series(sBbd, sLfo, sMix),
      setMode(m) {
        mode = m;
        setP(dryG.gain, m === "a" ? 0.85 : 0, ctx);
        setP(wetG.gain, m === "a" ? 0.85 : 1.15, ctx);
      },
      update(k) {
        lastK = k;
        setP(osc.frequency, expmap(k.rate, 0.15, 5), ctx);
        setP(lg.gain, lfoOn ? 0.0002 + k.depth * 0.0038 : 0, ctx);
      },
    };
    return api;
  },

  // ---------------- flanger ----------------
  flanger(ctx) {
    const { osc, g: lg } = makeLFO(ctx, 0.4);
    let lfoOn = false, regenOn = false, lastK = {};

    const sBbd = xStage(ctx);
    const dlyIn = gain(ctx, 1);
    const dly = ctx.createDelay(0.05);
    dly.delayTime.value = 0.0045;
    lg.connect(dly.delayTime);
    const fbG = gain(ctx, 0);
    dlyIn.connect(dly);
    dly.connect(fbG);
    fbG.connect(dlyIn); // regen loop, silent until REGEN stage exists
    sBbd.wire(dlyIn, dly);

    const sLfo = passStage(ctx, (v) => { lfoOn = v; api.update(lastK); });

    const sRegen = xStage(ctx);
    const sum = gain(ctx, 1);
    const wetG = gain(ctx, 0.55);
    const dryG = gain(ctx, 0.55);
    sRegen.input.connect(wetG);
    sBbd.input.connect(dryG);
    wetG.connect(sum);
    dryG.connect(sum);
    sRegen.wireOut(sum);
    const orig = sRegen.setOn;
    sRegen.setOn = (v) => { regenOn = v; orig(v); api.update(lastK); };

    const api = {
      stages: { bbd: sBbd, lfo: sLfo, regen: sRegen },
      chainIO: series(sBbd, sLfo, sRegen),
      update(k) {
        lastK = k;
        setP(osc.frequency, expmap(k.rate, 0.08, 4), ctx);
        setP(lg.gain, lfoOn ? 0.0002 + k.depth * 0.0029 : 0, ctx);
        setP(fbG.gain, regenOn ? k.regen * 0.88 : 0, ctx);
      },
    };
    return api;
  },

  // ---------------- delay ----------------
  delay(ctx) {
    let fbOn = false, toneOn = false, mixOn = false, lastK = {};

    const sChip = xStage(ctx);
    const dlyIn = gain(ctx, 1);
    const dly = ctx.createDelay(1.5);
    dly.delayTime.value = 0.35;
    const loopLP = biquad(ctx, "lowpass", 12000, 0.5);
    // Web Audio lowpass Q is peaking-in-dB, so loopLP lifts the
    // band just under its cutoff (~×1.2 near 1.6 kHz when TONE
    // pulls it to 2200) above unity — max REPEATS puts loop gain
    // past break-even, which is the self-oscillation the pedal
    // teaches. Real BBD/tape loops survive that because the
    // medium saturates; this tanh is that medium. Unity gain for
    // small signals (repeats decay untouched), compressing as the
    // loop heats up, so oscillation parks at a level instead of
    // growing until the numbers overflow to NaN.
    const loopSat = shaper(ctx, Math.tanh);
    const fbG = gain(ctx, 0);
    dlyIn.connect(dly);
    dly.connect(loopLP);
    loopLP.connect(loopSat);
    loopSat.connect(fbG);
    fbG.connect(dlyIn);
    const echoG = gain(ctx, 0.55);
    const sum = gain(ctx, 1);
    const dryG = gain(ctx, 1);
    sChip.input.connect(dryG);
    dryG.connect(sum);
    sChip.input.connect(dlyIn);
    dly.connect(echoG);
    echoG.connect(sum);
    sChip.wireOut(sum);

    const sFb = passStage(ctx, (v) => { fbOn = v; api.update(lastK); });
    const sTone = passStage(ctx, (v) => { toneOn = v; api.update(lastK); });
    const sMix = passStage(ctx, (v) => { mixOn = v; api.update(lastK); });

    const api = {
      stages: { chip: sChip, fb: sFb, tone: sTone, mix: sMix },
      chainIO: series(sChip, sFb, sTone, sMix),
      update(k) {
        lastK = k;
        setP(dly.delayTime, expmap(k.time, 0.06, 0.9), ctx, 0.06);
        setP(fbG.gain, fbOn ? k.repeats * 0.92 : 0, ctx);
        setP(loopLP.frequency, toneOn ? 2200 : 12000, ctx);
        setP(echoG.gain, mixOn ? k.mix * 1.1 : 0.55, ctx);
      },
    };
    return api;
  },

  // ---------------- reverb ----------------
  reverb(ctx) {
    let mixOn = false, lastK = {}, irTimer = null;

    const sTank = xStage(ctx);
    const preDly = ctx.createDelay(0.1);
    preDly.delayTime.value = 0.02;
    const conv = ctx.createConvolver();
    conv.buffer = makeIR(ctx, 2.2);
    const wetG = gain(ctx, 0.9);
    const dryG = gain(ctx, 1);
    const sum = gain(ctx, 1);
    sTank.input.connect(dryG);
    dryG.connect(sum);
    sTank.input.connect(preDly);
    preDly.connect(conv);
    conv.connect(wetG);
    wetG.connect(sum);
    sTank.wireOut(sum);

    const sRec = xStage(ctx);
    sRec.wire(gain(ctx, 1.2));

    const sMix = passStage(ctx, (v) => { mixOn = v; api.update(lastK); });

    const api = {
      stages: { tank: sTank, recover: sRec, mix: sMix },
      chainIO: series(sTank, sRec, sMix),
      update(k) {
        lastK = k;
        setP(wetG.gain, mixOn ? k.mix * 1.5 : 0.9, ctx);
        clearTimeout(irTimer);
        const target = linmap(k.decay, 0.4, 5);
        irTimer = setTimeout(() => { conv.buffer = makeIR(ctx, target); }, 280);
      },
    };
    return api;
  },

  // ---------------- octave fuzz ----------------
  octave(ctx) {
    const sSplit = xStage(ctx);
    const bp = biquad(ctx, "bandpass", 700, 0.9);
    const g1 = gain(ctx, 1.35);
    bp.connect(g1);
    sSplit.wire(bp, g1);

    const sFold = xStage(ctx);
    const rect = shaper(ctx, (x) => Math.abs(x));
    const hp = biquad(ctx, "highpass", 120, 0.6);
    const g2 = gain(ctx, 1.7);
    rect.connect(hp);
    hp.connect(g2);
    sFold.wire(rect, g2);

    const sFz = xStage(ctx);
    const pre = gain(ctx, 6);
    const ws = shaper(ctx, (x) => Math.tanh(3 * x));
    const lvl = gain(ctx, 0.7);
    pre.connect(ws);
    ws.connect(lvl);
    sFz.wire(pre, lvl);

    return {
      stages: { split: sSplit, fold: sFold, fuzzout: sFz },
      chainIO: series(sSplit, sFold, sFz),
      update(k) {
        setP(pre.gain, 1 + k.fuzz * 12, ctx);
        setP(lvl.gain, linmap(k.level, 0, 1.0), ctx);
      },
    };
  },
};

// ============================================================
// Output protection — the software version of the relay a real
// amp keeps between its power stage and the speakers. A watchdog
// samples the output jack every PROT_TICK ms; when a condition
// below persists for its hold time, the relay opens (output hard-
// muted) and stays latched until resetProtect().
//
//   over:    peaks past digital full scale at the jack
//   loud:    sustained near-full-scale RMS — a scream, not a note
//   dc:      constant offset — the classic voice-coil cooker
//   runaway: the raw circuit slamming the limiter at several times
//            full scale — a feedback loop growing, not decaying
//   blown:   non-finite samples — a loop grew until the numbers
//            overflowed; NaN never decays, so reset rebuilds
//
// Like the real circuit, the relay refuses to re-close while the
// fault is still live: resetProtect() on a hot signal arms a
// "cooling" state and the watchdog closes the relay itself once
// the level drops.
// ============================================================

const PROT_TICK = 50; // ms between watchdog looks
const PROT_HOLD = { over: 100, runaway: 300, loud: 450, dc: 700 }; // ms to trip
const PROT_LVL = { over: 1.2, runaway: 4.0, loud: 0.4, dc: 0.25 };
const PROT_COOL_MS = 300; // hot-free time before a pending relay re-closes

// ============================================================
// Engine — owns the context, the rig, and the current graph
// ============================================================

export class Engine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.playing = false;
    this.sourceType = "riff";
    this._pending = null; // {pedal, state}
    this._getState = null;
    this.graph = null;
    this.pedal = null;
    this.live = null;
    this.liveDeviceId = null; // sticky input-device preference
    this.liveChannel = "1";
    this.liveTrim = 1;
    this.latencyMode = "low"; // "low" | "safe"
    this.sinkId = ""; // "" = system default output
    this.onLiveLost = null; // input device vanished mid-session
    this.onProtect = null; // (reason, metrics) => {} — relay opened
    this.onProtectReady = null; // cooling finished, relay closed itself
    this.protectTripped = false;
    this._protMetrics = { peak: 0, rms: 0, dc: 0, prePeak: 0, broken: false };
    this._protHot = { over: 0, runaway: 0, loud: 0, dc: 0 };
    this._protGraceUntil = 0;
    this._protPending = false; // reset requested but signal still hot
    this._protCool = 0;
    this._protBroken = false; // latched: NaN seen since the trip
    this._protTimer = null;
  }

  // called on first user gesture
  bootstrap() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    // "interactive" asks for the smallest glitch-free hardware buffer;
    // "balanced" trades ~20-40ms for stability on struggling machines
    this.ctx = new AC({ latencyHint: this.latencyMode === "safe" ? "balanced" : "interactive" });
    const ctx = this.ctx;
    if (this.sinkId && this.supportsOutputSelect())
      ctx.setSinkId(this.sinkId).catch(() => { this.sinkId = ""; });

    this.master = gain(ctx, 0.85);
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.knee.value = 4;
    this.limiter.ratio.value = 14;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.12;

    this.outBus = gain(ctx, 1);
    this.outTap = tapNode(ctx);
    this.outBus.connect(this.outTap);
    this.outBus.connect(this.limiter);
    this.limiter.connect(this.master);

    // protection relay: the last thing before the jack. The
    // watchdog taps *before* the relay, so a muted scream is
    // still measurable while the user fixes the settings.
    this.protectG = gain(ctx, 1);
    this.safetyTap = tapNode(ctx);
    this.master.connect(this.safetyTap);
    this.master.connect(this.protectG);
    this.protectG.connect(ctx.destination);
    this.protectTripped = false;
    this._protPending = false;
    this._protCool = 0;
    this._protBroken = false;
    this._protHot = { over: 0, runaway: 0, loud: 0, dc: 0 };
    this._protBuf = new Float32Array(2048);
    if (this._protTimer) clearInterval(this._protTimer);
    this._protTimer = setInterval(() => this._protWatch(), PROT_TICK);

    this.srcBus = gain(ctx, 1);
    this.inTap = tapNode(ctx);
    this.srcBus.connect(this.inTap);

    this.fxSend = gain(ctx, 1);
    this.fxReturn = gain(ctx, 1);
    this.bypassG = gain(ctx, 0);
    this.srcBus.connect(this.fxSend);
    this.srcBus.connect(this.bypassG);
    this.bypassG.connect(this.outBus);
    this.fxReturn.connect(this.outBus);

    this.rig = new SourceRig(ctx, this.srcBus);
    this.rig.setType(this.sourceType === "live" ? "riff" : this.sourceType);

    this.live = new LiveInput(ctx, this.srcBus);
    this.live.channel = this.liveChannel;
    this.live.setTrim(this.liveTrim);
    this.live.onEnded = () => this._liveLost();

    this.ready = true;
    if (this._pending) {
      const { pedal, getState } = this._pending;
      this._pending = null;
      this.openPedal(pedal, getState);
    }
    if (ctx.state === "suspended") ctx.resume();
  }

  // getState is a provider, not a snapshot — parts may be placed
  // before the first user gesture creates the AudioContext, and
  // the graph must reflect the build as it is *now*.
  openPedal(pedal, getState) {
    this.pedal = pedal;
    this._getState = getState;
    if (!this.ready) {
      this._pending = { pedal, getState };
      return;
    }
    this._pending = null;
    this._teardownGraph();
    const build = BUILDERS[pedal.id];
    if (!build) return;
    this.graph = build(this.ctx);
    this.fxSend.connect(this.graph.chainIO.input);
    this.graph.chainIO.output.connect(this.fxReturn);
    this.applyState(getState());
  }

  _teardownGraph() {
    if (!this.graph) return;
    try { this.fxSend.disconnect(); } catch {}
    try { this.graph.chainIO.output.disconnect(this.fxReturn); } catch {}
    this.graph = null;
  }

  closePedal() {
    this._teardownGraph();
    this.pedal = null;
    this.setPlaying(false);
    this.stopLive();
  }

  applyState(state) {
    if (!this.graph || !state) return;
    this.graph.update(state.knobs);
    for (const [sid, st] of Object.entries(this.graph.stages))
      st.setOn(state.stagesOn.has(sid));
    if (this.graph.setMode) this.graph.setMode(state.mode || "a");
    this.setBypass(state.bypass);
    this.graph.update(state.knobs);
  }

  setStage(sid, on) {
    if (!this.graph) return;
    const st = this.graph.stages[sid];
    if (st) st.setOn(on);
  }

  setKnobs(knobs) {
    if (this.graph) this.graph.update(knobs);
  }

  setMode(m) {
    if (this.graph && this.graph.setMode) this.graph.setMode(m);
  }

  setBypass(b) {
    this.bypass = b;
    if (!this.ready) return;
    setP(this.bypassG.gain, b ? 1 : 0, this.ctx, 0.02);
    setP(this.fxReturn.gain, b ? 0 : 1, this.ctx, 0.02);
  }

  setSource(t) {
    const prev = this.sourceType;
    this.sourceType = t;
    if (!this.ready) return;
    if (t === "live") {
      this.rig.stop(); // the live connect itself happens via startLive()
    } else if (prev === "live") {
      this.stopLive();
      this.rig.setType(t);
      if (this.playing) this.rig.start();
    } else {
      this.rig.setType(t); // preserves its own play state
    }
  }

  setPlaying(p) {
    this.playing = p;
    if (!this.ready) return;
    if (this.sourceType === "live") {
      // turning ON goes through startLive() (async, needs permission);
      // turning OFF releases the device entirely — no hot mic at rest
      if (!p) { this.live.setMonitor(false); this.stopLive(); }
    } else if (p) {
      this.rig.start();
    } else {
      this.rig.stop();
    }
  }

  strum() {
    if (this.ready) this.rig.strum();
  }

  // ---- live input ------------------------------------------

  inputSupported() { return LiveInput.supported(); }

  async startLive(deviceId) {
    this.bootstrap();
    if (deviceId !== undefined) this.liveDeviceId = deviceId;
    const track = await this.live.start(this.liveDeviceId);
    const got = track.getSettings ? track.getSettings().deviceId : null;
    if (got) this.liveDeviceId = got;
    this.playing = true;
    this.live.setMonitor(true);
    return track;
  }

  stopLive() {
    if (this.live) this.live.stop();
  }

  liveRunning() { return !!(this.live && this.live.running); }
  liveMeter() { return this.live ? this.live.meter : null; }
  liveTrack() { return this.live ? this.live.track() : null; }

  _liveLost() {
    this.stopLive();
    if (this.sourceType === "live") this.playing = false;
    if (this.onLiveLost) this.onLiveLost();
  }

  setLiveChannel(ch) {
    this.liveChannel = ch;
    if (this.live) this.live.setChannel(ch);
  }

  setLiveTrim(v) {
    this.liveTrim = v;
    if (this.live) this.live.setTrim(v);
  }

  // ---- devices & latency -----------------------------------

  async listDevices() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.enumerateDevices))
      return { inputs: [], outputs: [] };
    const devs = await navigator.mediaDevices.enumerateDevices();
    return {
      inputs: devs.filter((d) => d.kind === "audioinput"),
      outputs: devs.filter((d) => d.kind === "audiooutput"),
    };
  }

  supportsOutputSelect() {
    const AC = window.AudioContext || window.webkitAudioContext;
    return !!(AC && "setSinkId" in AC.prototype);
  }

  async setOutputDevice(id) {
    this.sinkId = !id || id === "default" ? "" : id;
    if (this.ctx && this.supportsOutputSelect())
      await this.ctx.setSinkId(this.sinkId);
  }

  latencyInfo() {
    if (!this.ready) return null;
    const base = this.ctx.baseLatency || 0;
    const output = this.ctx.outputLatency || 0;
    const input = this.live ? this.live.inputLatency() : null;
    return {
      sampleRate: this.ctx.sampleRate,
      base,
      output,
      input, // null when the browser won't say
      total: base + output + (input || 0),
    };
  }

  // swap the hardware buffer size: tear the context down and
  // rebuild the whole rig + pedal graph at the new latencyHint
  async setLatencyMode(mode) {
    if (mode === this.latencyMode) return;
    this.latencyMode = mode;
    if (!this.ctx) return;
    await this._rebuild();
  }

  // tear down the AudioContext and rebuild rig + pedal graph,
  // preserving play state. Also the only cure for a NaN-poisoned
  // graph — stateful nodes never forget a non-finite sample.
  async _rebuild() {
    const wasLive = this.liveRunning();
    const wasPlaying = this.playing;
    this.stopLive();
    this.rig.stop();
    const old = this.ctx;
    this.ctx = null;
    this.ready = false;
    try { await old.close(); } catch {}
    this.bootstrap();
    if (this.pedal && this._getState) this.openPedal(this.pedal, this._getState);
    if (this.sourceType === "live") {
      if (wasLive && wasPlaying) {
        try { await this.startLive(); }
        catch (e) { this.playing = false; throw e; }
      } else {
        this.playing = false;
      }
    } else if (wasPlaying) {
      this.rig.start();
    }
  }

  analyser(probeId) {
    if (!this.ready) return null;
    if (probeId === "in") return this.inTap;
    if (probeId === "out") return this.outTap;
    if (this.graph && this.graph.stages[probeId]) return this.graph.stages[probeId].tap;
    return null;
  }

  // ---- output protection -----------------------------------

  _protWatch() {
    if (!this.ready) return;
    const buf = this._protBuf;
    this.safetyTap.getFloatTimeDomainData(buf);
    let peak = 0, sum = 0, mean = 0, bad = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      if (!Number.isFinite(v)) { bad++; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sum += v * v;
      mean += v;
    }
    this.outTap.getFloatTimeDomainData(buf);
    let prePeak = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      if (!Number.isFinite(v)) { bad++; continue; }
      const a = Math.abs(v);
      if (a > prePeak) prePeak = a;
    }
    const m = {
      peak,
      rms: Math.sqrt(sum / buf.length),
      dc: mean / buf.length,
      prePeak,
      broken: bad > 0, // NaN/Inf in the graph — it will never decay on its own
    };
    this._protMetrics = m;

    if (this.protectTripped) {
      // NaN recirculates as a periodic sliver the 46 ms analyser
      // window can miss — latch it so reset knows to rebuild
      if (m.broken) this._protBroken = true;
      // a pending reset closes the relay only after the signal has
      // stayed calm — a real relay won't re-close onto a live fault
      if (this._protPending && !this._protBroken && !this.protectHot()) {
        this._protCool += PROT_TICK;
        if (this._protCool >= PROT_COOL_MS) {
          this._protClose();
          if (this.onProtectReady) this.onProtectReady();
        }
      } else {
        this._protCool = 0;
      }
      return;
    }

    if (performance.now() < this._protGraceUntil) return;
    if (m.broken) return this._protTrip("blown");
    const hot = this._protHot;
    hot.over = m.peak > PROT_LVL.over ? hot.over + PROT_TICK : 0;
    hot.runaway = m.prePeak > PROT_LVL.runaway ? hot.runaway + PROT_TICK : 0;
    hot.loud = m.rms > PROT_LVL.loud ? hot.loud + PROT_TICK : 0;
    hot.dc = Math.abs(m.dc) > PROT_LVL.dc ? hot.dc + PROT_TICK : 0;
    for (const reason of Object.keys(PROT_HOLD))
      if (hot[reason] >= PROT_HOLD[reason]) return this._protTrip(reason);
  }

  _protTrip(reason) {
    this.protectTripped = true;
    this._protPending = false;
    this._protCool = 0;
    this._protBroken = this._protMetrics.broken;
    this._protHot = { over: 0, runaway: 0, loud: 0, dc: 0 };
    const t = this.ctx.currentTime;
    const g = this.protectG.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.02); // instant to the ear, no click
    if (this.onProtect) this.onProtect(reason, { ...this._protMetrics });
  }

  _protClose() {
    this.protectTripped = false;
    this._protPending = false;
    this._protCool = 0;
    this._protBroken = false;
    this._protHot = { over: 0, runaway: 0, loud: 0, dc: 0 };
    this._protGraceUntil = performance.now() + 1500; // let the soft-start land
    const t = this.ctx.currentTime;
    const g = this.protectG.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(1, t + 0.6); // soft-start, no inrush thump
  }

  // returns how the reset resolved: "closed" | "cooling" | "rebuilt"
  async resetProtect() {
    if (!this.protectTripped) return "closed";
    if (!this.ready) { this.protectTripped = false; return "closed"; }
    if (this._protBroken) {
      // NaN sits in the delay lines forever — only a rebuild clears it
      this.protectTripped = false;
      this._protBroken = false;
      this._protGraceUntil = performance.now() + 1500;
      await this._rebuild();
      return "rebuilt";
    }
    if (this.protectHot()) {
      this._protPending = true;
      this._protCool = 0;
      return "cooling";
    }
    this._protClose();
    return "closed";
  }

  protectMetrics() {
    return { ...this._protMetrics, broken: this._protMetrics.broken || this._protBroken };
  }

  protectState() {
    if (!this.protectTripped) return "armed";
    return this._protPending ? "cooling" : "open";
  }

  // is the signal behind the open relay still dangerous?
  protectHot() {
    const m = this._protMetrics;
    return m.broken || this._protBroken || m.rms > 0.35 || m.prePeak > 3 || Math.abs(m.dc) > 0.2;
  }
}
