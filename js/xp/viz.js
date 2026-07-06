// ============================================================
// xp/viz.js — canvas instruments for the tour. All of them read
// AnalyserNodes straight off the audio engine every frame:
//   scope    — phosphor waveform at one probe point
//   ab       — dry input vs output jack, overlaid
//   spectrum — log-frequency magnitude with the tone corner
//   curve    — the clipping transfer function, live-annotated
// Each returns { el, active, resize(), draw() }; main.js runs
// one rAF loop and only draws what's on screen.
// ============================================================

const css = getComputedStyle(document.documentElement);
const C = {
  phos: css.getPropertyValue("--phos").trim() || "#6fff9f",
  amber: css.getPropertyValue("--amber").trim() || "#ffbb5e",
  cream: css.getPropertyValue("--cream").trim() || "#f2ead0",
  dim: css.getPropertyValue("--dim").trim() || "#93a08f",
  grid: "rgba(111,255,159,0.07)",
  gridStrong: "rgba(111,255,159,0.14)",
};
const MONO = "10px 'Sometype Mono', monospace";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const expmap = (t, a, b) => a * Math.pow(b / a, clamp(t, 0, 1));

function risingEdge(buf, n) {
  for (let i = 2; i < n / 2; i++) if (buf[i - 1] <= 0 && buf[i] > 0) return i;
  return 0;
}

class BaseViz {
  constructor(canvas) {
    this.el = canvas;
    this.g = canvas.getContext("2d");
    this.active = false;
    this.buf = new Float32Array(2048);
    this.resize();
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.el.clientWidth || 300;
    const h = this.el.clientHeight || 190;
    if (this.el.width !== w * dpr || this.el.height !== h * dpr) {
      this.el.width = w * dpr;
      this.el.height = h * dpr;
    }
    this.W = w; this.H = h; this.dpr = dpr;
  }
  begin() {
    const { g, dpr } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
  }
  grat(divs = 8) {
    const { g, W, H } = this;
    g.strokeStyle = C.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < divs; i++) {
      const x = (W / divs) * i;
      g.moveTo(x, 0); g.lineTo(x, H);
    }
    g.moveTo(0, H / 2); g.lineTo(W, H / 2);
    g.stroke();
  }
  flatline(color = "rgba(147,160,143,0.3)") {
    const { g, W, H } = this;
    g.strokeStyle = color;
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
  }
  trace(an, color, { glow = true, alpha = 1, amp = 0.42 } = {}) {
    const { g, W, H, buf } = this;
    an.getFloatTimeDomainData(buf);
    const n = an.fftSize;
    const start = risingEdge(buf, n);
    const span = Math.floor(n / 2);
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = 2;
    if (glow) { g.shadowColor = color; g.shadowBlur = 10; }
    g.beginPath();
    for (let x = 0; x <= W; x++) {
      const v = buf[Math.min(start + Math.floor((x / W) * span), n - 1)];
      const y = H / 2 - v * H * amp;
      x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
    g.shadowBlur = 0;
    g.globalAlpha = 1;
  }
}

// ---- waveform scope ----------------------------------------

export class ScopeViz extends BaseViz {
  constructor(canvas, engine, probe) {
    super(canvas);
    this.engine = engine;
    this.probe = probe;
    this.color = canvas.dataset.color === "amber" ? C.amber : C.phos;
    this.ruler = canvas.dataset.ruler;
  }
  draw() {
    this.begin();
    this.grat();
    if (this.ruler === "mv") {
      const { g, W, H } = this;
      g.strokeStyle = "rgba(255,187,94,0.28)";
      g.setLineDash([5, 6]);
      g.beginPath();
      g.moveTo(0, H * 0.27); g.lineTo(W, H * 0.27);
      g.moveTo(0, H * 0.73); g.lineTo(W, H * 0.73);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = C.amber;
      g.font = MONO;
      g.fillText("+100 mV — the whole voice", 10, H * 0.27 - 6);
      g.fillText("−100 mV", 10, H * 0.73 + 14);
    }
    const an = this.engine.analyser(this.probe);
    if (!an) return this.flatline();
    this.trace(an, this.color);
  }
}

// ---- A/B: dry input vs output jack -------------------------

export class ABViz extends BaseViz {
  constructor(canvas, engine) {
    super(canvas);
    this.engine = engine;
  }
  draw() {
    this.begin();
    this.grat();
    const dry = this.engine.analyser("in");
    const wet = this.engine.analyser("out");
    if (!dry && !wet) return this.flatline();
    if (dry) this.trace(dry, C.dim, { glow: false, alpha: 0.65 });
    if (wet) this.trace(wet, C.phos);
  }
}

// ---- spectrum with the tone corner -------------------------

const FMIN = 60, FMAX = 9000;

export class SpectrumViz extends BaseViz {
  constructor(canvas, engine, probe, getToneHz) {
    super(canvas);
    this.engine = engine;
    this.probe = probe;
    this.getToneHz = getToneHz; // null → no corner marker
    this.fbuf = new Float32Array(1024);
    this.smooth = new Float32Array(0);
  }
  xOf(f) { return (Math.log(f / FMIN) / Math.log(FMAX / FMIN)) * this.W; }
  draw() {
    this.begin();
    const { g, W, H } = this;

    // log-grid + axis labels
    g.strokeStyle = C.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (const f of [100, 200, 500, 1000, 2000, 5000]) {
      const x = this.xOf(f);
      g.moveTo(x, 0); g.lineTo(x, H);
    }
    g.stroke();
    g.fillStyle = "rgba(147,160,143,0.55)";
    g.font = MONO;
    for (const [f, s] of [[100, "100"], [500, "500"], [1000, "1k"], [2000, "2k"], [5000, "5k"]])
      g.fillText(s, this.xOf(f) + 4, H - 8);

    const an = this.engine.analyser(this.probe);
    if (!an) return this.flatline("rgba(147,160,143,0.2)");

    if (this.fbuf.length !== an.frequencyBinCount) this.fbuf = new Float32Array(an.frequencyBinCount);
    if (this.smooth.length !== W + 1) this.smooth = new Float32Array(W + 1).fill(H);
    an.getFloatFrequencyData(this.fbuf);
    const sr = this.engine.ctx ? this.engine.ctx.sampleRate : 48000;
    const binHz = sr / an.fftSize;

    // per-pixel max, then temporal smoothing so the trace breathes
    const col = new Float32Array(W + 1).fill(-140);
    for (let i = 1; i < this.fbuf.length; i++) {
      const f = i * binHz;
      if (f < FMIN || f > FMAX) continue;
      const x = Math.round(this.xOf(f));
      if (this.fbuf[i] > col[x]) col[x] = this.fbuf[i];
    }
    let last = null;
    for (let x = 0; x <= W; x++) {
      if (col[x] > -139) last = col[x];
      const db = last == null ? -140 : last;
      const yT = H - ((clamp(db, -96, -18) + 96) / 78) * (H - 14);
      this.smooth[x] += (yT - this.smooth[x]) * 0.35;
    }

    // filled trace
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(111,255,159,0.35)");
    grad.addColorStop(1, "rgba(111,255,159,0.02)");
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x++) g.lineTo(x, this.smooth[x]);
    g.lineTo(W, H);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.beginPath();
    for (let x = 0; x <= W; x++) x === 0 ? g.moveTo(x, this.smooth[x]) : g.lineTo(x, this.smooth[x]);
    g.strokeStyle = C.phos;
    g.lineWidth = 1.8;
    g.shadowColor = C.phos; g.shadowBlur = 8;
    g.stroke();
    g.shadowBlur = 0;

    // the corner the TONE knob is holding
    const fc = this.getToneHz ? this.getToneHz() : null;
    if (fc) {
      const x = this.xOf(fc);
      g.fillStyle = "rgba(255,91,71,0.05)";
      g.fillRect(x, 0, W - x, H);
      g.strokeStyle = "rgba(255,187,94,0.75)";
      g.setLineDash([5, 5]);
      g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H); g.stroke();
      g.setLineDash([]);
      g.fillStyle = C.amber;
      g.font = MONO;
      const lbl = `corner ${fc >= 1000 ? (fc / 1000).toFixed(1) + " kHz" : Math.round(fc) + " Hz"} — fizz drains ⟶`;
      g.fillText(lbl, Math.min(x + 8, W - 200), 16);
    }
  }
}

// ---- the clipping transfer curve ---------------------------

export class CurveViz extends BaseViz {
  constructor(canvas, engine, getDrive, onConduct) {
    super(canvas);
    this.engine = engine;
    this.getDrive = getDrive;
    this.onConduct = onConduct;
    this.peak = 0;
  }
  draw() {
    this.begin();
    const { g, W, H } = this;
    const pad = 18;
    const px = (x) => pad + ((x + 1) / 2) * (W - pad * 2);
    const py = (y) => H - pad - ((y + 1) / 2) * (H - pad * 2);
    const gGain = 1 + this.getDrive() * 40; // mirrors the DSP pre-gain
    const f = (x) => Math.tanh(2.8 * gGain * x) / Math.tanh(2.8);

    // axes
    g.strokeStyle = C.gridStrong;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(px(-1), py(0)); g.lineTo(px(1), py(0));
    g.moveTo(px(0), py(-1)); g.lineTo(px(0), py(1));
    g.stroke();

    // the diode ceiling
    g.strokeStyle = "rgba(255,187,94,0.4)";
    g.setLineDash([4, 5]);
    g.beginPath();
    g.moveTo(px(-1), py(1)); g.lineTo(px(1), py(1));
    g.moveTo(px(-1), py(-1)); g.lineTo(px(1), py(-1));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = C.amber;
    g.font = MONO;
    g.fillText("+0.6 V — the diodes refuse", px(-1) + 2, py(1) - 5);
    g.fillText("−0.6 V", px(-1) + 2, py(-1) + 13);

    // what the op-amp WANTS (clean gain, no diodes)
    g.strokeStyle = "rgba(255,187,94,0.3)";
    g.setLineDash([2, 5]);
    g.beginPath();
    const xr = Math.min(1, 1 / gGain);
    g.moveTo(px(-xr * 1.6), py(clamp(-xr * 1.6 * gGain, -1.55, 1.55)));
    g.lineTo(px(xr * 1.6), py(clamp(xr * 1.6 * gGain, -1.55, 1.55)));
    g.stroke();
    g.setLineDash([]);

    // the curve itself
    g.strokeStyle = C.phos;
    g.lineWidth = 2.4;
    g.shadowColor = C.phos; g.shadowBlur = 10;
    g.beginPath();
    for (let i = 0; i <= 160; i++) {
      const x = -1 + (i / 160) * 2;
      i === 0 ? g.moveTo(px(x), py(f(x))) : g.lineTo(px(x), py(f(x)));
    }
    g.stroke();
    g.shadowBlur = 0;

    // where the signal is living on the curve right now
    const an = this.engine.analyser("buffer");
    let peak = 0;
    if (an) {
      an.getFloatTimeDomainData(this.buf);
      for (let i = 0; i < this.buf.length; i++) {
        const a = Math.abs(this.buf[i]);
        if (a > peak) peak = a;
      }
    }
    this.peak = Math.max(peak, this.peak * 0.9);
    const p = clamp(this.peak, 0, 1);
    if (p > 0.004) {
      g.fillStyle = C.cream;
      g.shadowColor = C.cream; g.shadowBlur = 8;
      for (const s of [p, -p]) {
        g.beginPath();
        g.arc(px(s), py(f(s)), 4, 0, Math.PI * 2);
        g.fill();
      }
      g.shadowBlur = 0;
    }

    g.fillStyle = "rgba(147,160,143,0.65)";
    g.fillText("in →", px(1) - 34, py(0) + 14);
    g.fillText("out ↑", px(0) + 6, py(1) + 2);

    // are the diodes conducting? (how far past the knee we are)
    if (this.onConduct) this.onConduct(clamp((2.8 * gGain * p - 1.1) / 3, 0, 1));
  }
}

export function createViz(canvas, engine, hooks = {}) {
  switch (canvas.dataset.viz) {
    case "scope": return new ScopeViz(canvas, engine, canvas.dataset.probe);
    case "ab": return new ABViz(canvas, engine);
    case "spectrum": return new SpectrumViz(canvas, engine, canvas.dataset.probe, hooks.getToneHz || null);
    case "curve": return new CurveViz(canvas, engine, hooks.getDrive, hooks.onConduct);
  }
  return null;
}
