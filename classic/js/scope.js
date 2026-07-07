// ============================================================
// scope.js — phosphor oscilloscopes. Mini scopes live on the
// board (one per stage + IN/OUT probes); the big scope in the
// notes panel mirrors whichever probe is selected. All read
// AnalyserNode time-domain data with a rising-zero-cross
// trigger so waveforms hold still.
// ============================================================

const COLORS = {
  in: "#7dffa8",
  out: "#8dffb4",
  stage: "#ffc46b",
};

export class Scopes {
  constructor(engine) {
    this.engine = engine;
    this.minis = [];
    this.big = null;
    this.bigProbe = "in";
    this.buf = new Float32Array(2048);
    this._raf = null;
  }

  bindBoard(root) {
    this.minis = [...root.querySelectorAll("canvas.scope")];
    this.minis.forEach((c) =>
      c.classList.toggle("probed", c.dataset.probe === this.bigProbe)
    );
  }

  bindBig(canvas) {
    this.big = canvas;
    canvas.width = 600;
    canvas.height = 220;
  }

  setProbe(id) {
    this.bigProbe = id;
    this.minis.forEach((c) => c.classList.toggle("probed", c.dataset.probe === id));
  }

  start() {
    if (this._raf) return;
    const loop = () => {
      this.draw();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  draw() {
    for (const c of this.minis) this._drawScope(c, c.dataset.probe, false);
    if (this.big) this._drawScope(this.big, this.bigProbe, true);
  }

  _trigger(buf, n) {
    // first rising zero-crossing in the first half → stable image
    for (let i = 2; i < n / 2; i++) {
      if (buf[i - 1] <= 0 && buf[i] > 0) return i;
    }
    return 0;
  }

  _drawScope(canvas, probe, isBig) {
    const g = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    g.clearRect(0, 0, W, H);

    // faint graticule
    g.strokeStyle = "rgba(125,255,168,0.07)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    if (isBig) {
      for (let x = W / 8; x < W; x += W / 8) {
        g.moveTo(x, 0);
        g.lineTo(x, H);
      }
    }
    g.stroke();

    const an = this.engine.analyser(probe);
    const color =
      probe === "in" || probe === "out" ? COLORS[probe] : COLORS.stage;

    if (!an) {
      g.strokeStyle = "rgba(140,160,140,0.35)";
      g.beginPath();
      g.moveTo(0, H / 2);
      g.lineTo(W, H / 2);
      g.stroke();
      return;
    }

    const buf = this.buf;
    an.getFloatTimeDomainData(buf);
    const n = an.fftSize;
    const start = this._trigger(buf, n);
    const span = Math.floor(n / 2);

    g.strokeStyle = color;
    g.lineWidth = isBig ? 2 : 1.6;
    if (isBig) {
      g.shadowColor = color;
      g.shadowBlur = 8;
    }
    g.beginPath();
    const amp = H * 0.42;
    for (let x = 0; x < W; x++) {
      const i = start + Math.floor((x / W) * span);
      const v = buf[Math.min(i, n - 1)];
      const y = H / 2 - v * amp;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.shadowBlur = 0;
  }
}
