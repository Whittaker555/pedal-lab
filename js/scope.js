// ============================================================
// scope.js — a little phosphor oscilloscope. Feed it an
// AnalyserNode and it draws a triggered, glowing trace.
// ============================================================

export class Scope {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.analyser = null;
    this.label = "";
    this.buf = new Float32Array(2048);
    this.running = false;
  }

  attach(analyser, label = "") {
    this.analyser = analyser;
    this.label = label;
    if (analyser && this.buf.length !== analyser.fftSize) {
      this.buf = new Float32Array(analyser.fftSize);
    }
    if (!this.running) { this.running = true; this._loop(); }
  }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this._loop());
    this._draw();
  }

  _draw() {
    const { canvas, ctx } = this;
    const w = canvas.width = canvas.clientWidth * (devicePixelRatio > 1 ? 2 : 1);
    const h = canvas.height = canvas.clientHeight * (devicePixelRatio > 1 ? 2 : 1);
    ctx.clearRect(0, 0, w, h);

    // graticule
    ctx.strokeStyle = "rgba(125,255,168,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(0, (h / 4) * i); ctx.lineTo(w, (h / 4) * i);
    }
    for (let i = 1; i < 8; i++) {
      ctx.moveTo((w / 8) * i, 0); ctx.lineTo((w / 8) * i, h);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(125,255,168,0.22)";
    ctx.beginPath();
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!this.analyser) {
      ctx.fillStyle = "rgba(125,255,168,0.4)";
      ctx.font = `${12 * (devicePixelRatio > 1 ? 2 : 1)}px 'IBM Plex Mono', monospace`;
      ctx.textAlign = "center";
      ctx.fillText("— no signal —", w / 2, h / 2 - 8);
      return;
    }

    this.analyser.getFloatTimeDomainData(this.buf);
    const data = this.buf;

    // trigger on a rising zero-crossing in the first half
    let start = 0;
    for (let i = 1; i < data.length / 2; i++) {
      if (data[i - 1] <= 0 && data[i] > 0) { start = i; break; }
    }
    const span = Math.floor(data.length / 2.2);

    ctx.save();
    ctx.strokeStyle = "#7dffa8";
    ctx.lineWidth = 2 * (devicePixelRatio > 1 ? 2 : 1);
    ctx.shadowColor = "#4be284";
    ctx.shadowBlur = 12;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < span; i++) {
      const x = (i / span) * w;
      const v = data[start + i] ?? 0;
      const y = h / 2 - v * h * 0.44;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
}
