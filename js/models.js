// ============================================================
// models.js — every mesh in the workshop, built by hand from
// primitives. Low-poly on purpose: flat shading, 6–12 segment
// cylinders, chunky proportions. No external assets.
//
// Board space: x −6.75..6.75 (signal flows left→right),
// z −3.5..3.5 (− = +9V rail at back, + = GND rail at front).
// The PCB group's origin is the centre of its TOP surface.
// Component orientation and pad positions come from content.js
// LAYOUT so the copper matches the netlist exactly.
// ============================================================

import * as THREE from "../vendor/three.module.js";

export const BOARD_W = 13.5;
export const BOARD_D = 7.0;
export const BOARD_T = 0.22;
export const PCB_TOP_Y = 0.42; // world y of the board's top surface

// where things live on the bench / shelf
export const SPOTS = {
  pedalBench: new THREE.Vector3(4.5, 0, 1.5),
  pedalShelf: new THREE.Vector3(-3.2, 5.88, -10.6),
  bookShelf: new THREE.Vector3(2.3, 5.88, -11.35),
};

export const STAGE_FOCUS_X = { buffer: -4.3, clip: -0.2, tone: 3.3, level: 5.1 };

const flat = { flatShading: true };

export const MAT = {
  pcb: new THREE.MeshStandardMaterial({ color: 0xd9c28e, roughness: 0.9, metalness: 0.05, ...flat }),
  pcbEdge: new THREE.MeshStandardMaterial({ color: 0xb59c66, roughness: 0.95, ...flat }),
  copper: new THREE.MeshStandardMaterial({ color: 0xc98a4e, roughness: 0.4, metalness: 0.75, emissive: 0x7dffa8, emissiveIntensity: 0, ...flat }),
  copperPad: new THREE.MeshStandardMaterial({ color: 0xdca05f, roughness: 0.35, metalness: 0.8, ...flat }),
  tpGold: new THREE.MeshStandardMaterial({ color: 0xe8c258, roughness: 0.3, metalness: 0.85, emissive: 0xe8c258, emissiveIntensity: 0.12, ...flat }),
  hole: new THREE.MeshBasicMaterial({ color: 0x241d12 }),
  resistor: new THREE.MeshStandardMaterial({ color: 0xdcbd8f, roughness: 0.7, ...flat }),
  capBody: new THREE.MeshStandardMaterial({ color: 0xe8a83c, roughness: 0.55, ...flat }),
  transistor: new THREE.MeshStandardMaterial({ color: 0x232327, roughness: 0.6, ...flat }),
  chip: new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.55, ...flat }),
  diodeGlass: new THREE.MeshStandardMaterial({ color: 0xd4593a, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.85, ...flat }),
  diodeBand: new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.4, ...flat }),
  lead: new THREE.MeshStandardMaterial({ color: 0xb9c0c6, roughness: 0.35, metalness: 0.9, ...flat }),
  potBody: new THREE.MeshStandardMaterial({ color: 0x9aa4ac, roughness: 0.35, metalness: 0.85, ...flat }),
  potShaft: new THREE.MeshStandardMaterial({ color: 0xd6dbdf, roughness: 0.3, metalness: 0.9, ...flat }),
  enclosure: new THREE.MeshStandardMaterial({ color: 0x2f9e63, roughness: 0.42, metalness: 0.5, ...flat }),
  enclosureDark: new THREE.MeshStandardMaterial({ color: 0x257a4d, roughness: 0.5, metalness: 0.45, ...flat }),
  knob: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.45, ...flat }),
  knobMark: new THREE.MeshStandardMaterial({ color: 0xefe6cd, roughness: 0.5, ...flat }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dee2, roughness: 0.3, metalness: 0.55, ...flat }),
  led: new THREE.MeshStandardMaterial({ color: 0x5a1410, emissive: 0xff2211, emissiveIntensity: 0, roughness: 0.3 }),
  bench: new THREE.MeshStandardMaterial({ color: 0x3a2b1d, roughness: 0.92, ...flat }),
  mat: new THREE.MeshStandardMaterial({ color: 0x18211a, roughness: 0.97, ...flat }),
  wall: new THREE.MeshStandardMaterial({ color: 0x1c241e, roughness: 0.95, ...flat }),
  shelfWood: new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 0.88, ...flat }),
  shelfBack: new THREE.MeshStandardMaterial({ color: 0x362818, roughness: 0.94, ...flat }),
  pages: new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.9, ...flat }),
  wire: new THREE.MeshStandardMaterial({ color: 0x2e9963, roughness: 0.6, ...flat }),
  wireBlack: new THREE.MeshStandardMaterial({ color: 0x1d1d22, roughness: 0.6, ...flat }),
  meterDark: new THREE.MeshStandardMaterial({ color: 0x25251f, roughness: 0.6, ...flat }),
  ghost: new THREE.MeshBasicMaterial({ color: 0x7dffa8, transparent: true, opacity: 0.22, depthWrite: false }),
};

// resistor colour bands per value string (digit-digit-multiplier-tolerance)
const BAND_SETS = {
  "10 kΩ": [0x6b4226, 0x1a1a1a, 0xe07020, 0xc8a038],
  "12 kΩ": [0x6b4226, 0xc03030, 0xe07020, 0xc8a038],
  "2× 510 kΩ": [0x3a8a3a, 0x6b4226, 0xe0c030, 0xc8a038],
};

const bandMat = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, flatShading: true });

// ---------------------------------------------------------
// small helpers
// ---------------------------------------------------------
function tube(points, r = 0.05, mat = MAT.lead, closedCurve = false) {
  const curve = new THREE.CatmullRomCurve3(points, closedCurve, "catmullrom", 0.4);
  const geo = new THREE.TubeGeometry(curve, Math.max(6, points.length * 4), r, 5, false);
  return new THREE.Mesh(geo, mat);
}

function cyl(r1, r2, h, seg, mat) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
}

function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// a soft painted contact shadow — cleaner than shadow maps here
export function contactShadow(w, d, opacity = 0.42) {
  const tex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, `rgba(0,0,0,${opacity})`);
    g.addColorStop(0.7, `rgba(0,0,0,${opacity * 0.55})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

// soft round glow sprite texture (sparks, LED halo, current markers)
export function glowTexture(color = "#7dffa8") {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.25, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

// an axial leg: out from the body end, then a smooth 90° down into the board
function axialLeg(xEnd, y, dir) {
  return tube([
    new THREE.Vector3(xEnd, y, 0),
    new THREE.Vector3(xEnd + dir * 0.22, y, 0),
    new THREE.Vector3(xEnd + dir * 0.3, y * 0.4, 0),
    new THREE.Vector3(xEnd + dir * 0.3, -0.18, 0),
  ], 0.045);
}

// ---------------------------------------------------------
// component builders — origin at board surface, part above.
// Bodies are built along x; slot.orient === 'z' rotates them
// across the signal row (used by parts that run rail-to-rail).
// ---------------------------------------------------------
function buildResistor(value) {
  const g = new THREE.Group();
  const bodyLen = 0.95, r = 0.21, y = 0.3;
  const body = cyl(r, r, bodyLen, 8, MAT.resistor);
  body.rotation.z = Math.PI / 2;
  body.position.y = y;
  g.add(body);
  const bands = BAND_SETS[value] || BAND_SETS["10 kΩ"];
  bands.forEach((hex, i) => {
    const b = cyl(r + 0.025, r + 0.025, 0.09, 8, bandMat(hex));
    b.rotation.z = Math.PI / 2;
    b.position.set(-bodyLen / 2 + 0.2 + i * 0.17, y, 0);
    g.add(b);
  });
  g.add(axialLeg(-bodyLen / 2, y, -1));
  g.add(axialLeg(bodyLen / 2, y, 1));
  return g;
}

// the bias pair: two resistors standing rail-to-rail, one above
// the signal row (to +9V) and one below (to GND)
function buildBiasPair(value) {
  const g = new THREE.Group();
  for (const zOff of [-1.5, 1.5]) {
    const r = buildResistor(value);
    r.rotation.y = Math.PI / 2; // body along z
    r.position.z = zOff;
    g.add(r);
  }
  return g;
}

function buildCap() {
  const g = new THREE.Group();
  const body = box(0.72, 0.62, 0.34, MAT.capBody);
  body.position.y = 0.5;
  g.add(body);
  const ridge = box(0.72, 0.1, 0.38, MAT.capBody);
  ridge.position.y = 0.83;
  g.add(ridge);
  const legL = tube([new THREE.Vector3(-0.24, 0.3, 0), new THREE.Vector3(-0.24, -0.18, 0)], 0.045);
  const legR = tube([new THREE.Vector3(0.24, 0.3, 0), new THREE.Vector3(0.24, -0.18, 0)], 0.045);
  g.add(legL, legR);
  return g;
}

function buildTransistor() {
  const g = new THREE.Group();
  // TO-92: D-shaped can — extruded arc + chord. Legs along local x
  // (C, B, E); the slot's orient rotates them across the board.
  const shape = new THREE.Shape();
  const R = 0.42;
  shape.absarc(0, 0, R, Math.PI * 0.82, Math.PI * 2.18, false);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false, curveSegments: 7 });
  geo.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(geo, MAT.transistor);
  body.position.y = 0.42;
  g.add(body);
  for (let i = -1; i <= 1; i++) {
    const leg = tube([new THREE.Vector3(i * 0.35, 0.45, 0), new THREE.Vector3(i * 0.35, -0.18, 0)], 0.04);
    g.add(leg);
  }
  return g;
}

function buildChip(text = "JRC4558") {
  const g = new THREE.Group();
  const W = 1.7, H = 0.36, D = 0.78;
  // pin 1 sits front-right on this board, so the notch faces right
  const topTex = canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#1b1b1f";
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "#e9e2cf";
    ctx.font = "700 74px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 236, 118);
    ctx.font = "48px 'IBM Plex Mono', monospace";
    ctx.fillText("D", 236, 196);
    // notch on the right end + pin-1 dot front-right
    ctx.fillStyle = "#101013";
    ctx.beginPath(); ctx.arc(506, 128, 36, Math.PI / 2, Math.PI * 1.5); ctx.fill();
    ctx.fillStyle = "#e9e2cf";
    ctx.beginPath(); ctx.arc(452, 214, 13, 0, Math.PI * 2); ctx.fill();
  });
  const mats = [
    MAT.chip, MAT.chip,
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.55, flatShading: true }),
    MAT.chip, MAT.chip, MAT.chip,
  ];
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats);
  body.position.y = 0.34;
  g.add(body);
  // 8 gull-wing legs
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 4; i++) {
      const x = -0.63 + i * 0.42;
      const leg = tube([
        new THREE.Vector3(x, 0.3, s * 0.36),
        new THREE.Vector3(x, 0.22, s * 0.5),
        new THREE.Vector3(x, -0.16, s * 0.52),
      ], 0.045);
      g.add(leg);
    }
  }
  return g;
}

function buildDiode(flip = false) {
  const g = new THREE.Group();
  const len = 0.48, r = 0.13, y = 0.22;
  const body = cyl(r, r, len, 7, MAT.diodeGlass);
  body.rotation.z = Math.PI / 2;
  body.position.y = y;
  g.add(body);
  const band = cyl(r + 0.02, r + 0.02, 0.08, 7, MAT.diodeBand);
  band.rotation.z = Math.PI / 2;
  band.position.set(flip ? -len / 2 + 0.1 : len / 2 - 0.1, y, 0);
  g.add(band);
  g.add(axialLeg(-len / 2, y, -1));
  g.add(axialLeg(len / 2, y, 1));
  return g;
}

function buildPot() {
  const g = new THREE.Group();
  const body = cyl(0.58, 0.58, 0.42, 12, MAT.potBody);
  body.position.y = 0.55;
  g.add(body);
  const collar = cyl(0.2, 0.24, 0.18, 8, MAT.potBody);
  collar.position.y = 0.85;
  g.add(collar);
  const shaft = cyl(0.13, 0.13, 0.55, 8, MAT.potShaft);
  shaft.position.y = 1.2;
  g.add(shaft);
  const flatFace = box(0.05, 0.4, 0.2, MAT.knob);
  flatFace.position.set(0.1, 1.24, 0);
  g.add(flatFace);
  for (let i = -1; i <= 1; i++) {
    const leg = tube([
      new THREE.Vector3(i * 0.3, 0.45, 0.42),
      new THREE.Vector3(i * 0.3, 0.1, 0.5),
      new THREE.Vector3(i * 0.3, -0.16, 0.5),
    ], 0.04);
    g.add(leg);
  }
  return g;
}

export function buildPart(slot) {
  let g;
  switch (slot.part) {
    case "cap":
      g = buildCap();
      if (slot.orient === "z") g.rotation.y = Math.PI / 2;
      break;
    case "resistor":
      if (slot.twin) g = buildBiasPair(slot.value);
      else {
        g = buildResistor(slot.value);
        if (slot.orient === "z") g.rotation.y = Math.PI / 2;
      }
      break;
    case "transistor":
      g = buildTransistor();
      if (slot.orient === "z") g.rotation.y = Math.PI / 2;
      break;
    case "opamp": g = buildChip(slot.chipText || "JRC4558"); break;
    case "diode":
      if (slot.twin) {
        g = new THREE.Group();
        const d1 = buildDiode(false); d1.position.z = -0.17;
        const d2 = buildDiode(true); d2.position.z = 0.17;
        g.add(d1, d2);
      } else g = buildDiode();
      break;
    case "pot": g = buildPot(); break;
    default: g = buildResistor("10 kΩ");
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

// a translucent "ghost" copy showing where the next part goes
export function buildGhost(slot) {
  const g = buildPart(slot);
  g.traverse((o) => {
    if (o.isMesh) { o.material = MAT.ghost; o.castShadow = false; }
  });
  return g;
}

// ---------------------------------------------------------
// PCB — tan board, netlist copper, pads, test points, jumpers
// ---------------------------------------------------------
function traceSegment(p1, p2, mat, w = 0.16) {
  const dx = Math.abs(p2[0] - p1[0]);
  const dz = Math.abs(p2[1] - p1[1]);
  const m = box(Math.max(dx, w), 0.03, Math.max(dz, w), mat);
  m.position.set((p1[0] + p2[0]) / 2, 0.015, (p1[1] + p2[1]) / 2);
  return m;
}

function pad(x, z, mat = MAT.copperPad, r = 0.16) {
  const g = new THREE.Group();
  const ring = cyl(r, r, 0.045, 10, mat);
  ring.position.set(x, 0.02, z);
  const holeM = cyl(r * 0.38, r * 0.38, 0.05, 8, MAT.hole);
  holeM.position.set(x, 0.024, z);
  g.add(ring, holeM);
  return g;
}

function silkscreenTexture(slots, layout, refs) {
  const W = 1024, H = 536;
  const bx = (x) => ((x + BOARD_W / 2) / BOARD_W) * W;
  const bz = (z) => ((z + BOARD_D / 2) / BOARD_D) * H;
  const sx = W / BOARD_W, sz = H / BOARD_D; // board units → px
  return canvasTexture(W, H, (ctx) => {
    ctx.clearRect(0, 0, W, H);
    const ink = "rgba(240,231,206,0.85)";
    const inkDim = "rgba(240,231,206,0.5)";
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.font = "700 28px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("GREEN SCREAMER  rev.4", 34, 52);
    ctx.font = "22px 'IBM Plex Mono', monospace";
    ctx.fillText("overdrive · soft clip · signal →", 34, 84);
    ctx.textAlign = "center";
    ctx.font = "700 24px 'IBM Plex Mono', monospace";
    ctx.fillText("+9V", W - 46, bz(layout.railZ.pwr) - 12);
    ctx.fillText("GND", W - 46, bz(layout.railZ.gnd) + 30);
    ctx.font = "700 28px 'IBM Plex Mono', monospace";
    ctx.fillText("IN →", bx(-6.25), bz(-0.75));
    ctx.fillText("→ OUT", bx(6.15), bz(-0.75));

    // component outlines
    ctx.strokeStyle = inkDim;
    ctx.lineWidth = 2.5;
    for (const s of slots) {
      const cx = bx(s.pos.x), cz = bz(s.pos.z);
      if (s.part === "resistor" && s.twin) {
        for (const off of [-1.5, 1.5]) {
          ctx.strokeRect(cx - 0.24 * sx, bz(s.pos.z + off) - 0.5 * sz, 0.48 * sx, 1.0 * sz);
        }
      } else if (s.part === "resistor") {
        if (s.orient === "z") ctx.strokeRect(cx - 0.24 * sx, cz - 0.5 * sz, 0.48 * sx, 1.0 * sz);
        else ctx.strokeRect(cx - 0.5 * sx, cz - 0.24 * sz, 1.0 * sx, 0.48 * sz);
      } else if (s.part === "cap") {
        if (s.orient === "z") ctx.strokeRect(cx - 0.2 * sx, cz - 0.4 * sz, 0.4 * sx, 0.8 * sz);
        else ctx.strokeRect(cx - 0.4 * sx, cz - 0.2 * sz, 0.8 * sx, 0.4 * sz);
      } else if (s.part === "transistor") {
        ctx.beginPath();
        ctx.arc(cx, cz, 0.46 * sx, 0, Math.PI * 2);
        ctx.stroke();
        // pin letters C B E along z
        ctx.fillStyle = inkDim;
        ctx.font = "700 17px 'IBM Plex Mono', monospace";
        ctx.fillText("C", cx + 0.62 * sx, bz(s.pos.z - 0.35) + 6);
        ctx.fillText("B", cx + 0.62 * sx, bz(s.pos.z) + 6);
        ctx.fillText("E", cx + 0.62 * sx, bz(s.pos.z + 0.35) + 6);
        ctx.fillStyle = ink;
      } else if (s.part === "opamp") {
        ctx.strokeRect(cx - 0.85 * sx, cz - 0.39 * sz, 1.7 * sx, 0.78 * sz);
        // notch (right end) + pin-1 dot (front-right)
        ctx.beginPath();
        ctx.arc(cx + 0.85 * sx, cz, 0.12 * sx, Math.PI / 2, Math.PI * 1.5);
        ctx.stroke();
        ctx.fillStyle = inkDim;
        ctx.beginPath();
        ctx.arc(bx(s.pos.x + 0.63), bz(s.pos.z + 0.72), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "700 16px 'IBM Plex Mono', monospace";
        ctx.fillText("1", bx(s.pos.x + 0.78), bz(s.pos.z + 0.78));
        ctx.fillStyle = ink;
      } else if (s.part === "diode") {
        ctx.strokeRect(cx - 0.35 * sx, cz - 0.28 * sz, 0.7 * sx, 0.56 * sz);
      } else if (s.part === "pot") {
        ctx.beginPath();
        ctx.arc(cx, cz, 0.58 * sx, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // reference designators
    ctx.fillStyle = ink;
    ctx.font = "20px 'IBM Plex Mono', monospace";
    for (const s of slots) {
      const label = refs[s.id];
      if (!label) continue;
      const zoff = s.pos.z >= 0 ? -0.62 : 0.78;
      const off = s.part === "pot" ? 0.95 : zoff;
      ctx.fillText(label, bx(s.pos.x), bz(s.pos.z + off));
    }
    // bias pair gets individual refs
    ctx.fillText("R1", bx(-4.7 + 0.45), bz(-1.5));
    ctx.fillText("R2", bx(-4.7 + 0.45), bz(1.5));

    // test points
    ctx.font = "700 19px 'IBM Plex Mono', monospace";
    for (const tp of layout.testPoints) {
      ctx.fillText(tp.label, bx(tp.pos[0]), bz(tp.pos[1] + 0.42));
    }
    // jumpers
    for (const j of layout.jumpers) {
      ctx.fillText(j.id, bx(j.from[0] - 0.35), bz((j.from[1] + j.to[1]) / 2));
    }
  });
}

export function buildPCB(stages, layout, refs) {
  const group = new THREE.Group();
  const allSlots = stages.flatMap((s) => s.slots);

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_W, BOARD_T, BOARD_D),
    [MAT.pcbEdge, MAT.pcbEdge, MAT.pcb, MAT.pcbEdge, MAT.pcbEdge, MAT.pcbEdge]
  );
  board.position.y = -BOARD_T / 2;
  board.receiveShadow = true;
  group.add(board);

  // silkscreen overlay
  const silk = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD_W, BOARD_D),
    new THREE.MeshBasicMaterial({ map: silkscreenTexture(allSlots, layout, refs), transparent: true, opacity: 0.92 })
  );
  silk.rotation.x = -Math.PI / 2;
  silk.position.y = 0.005;
  group.add(silk);

  // power + ground rails (always-on copper)
  group.add(traceSegment([-6.5, layout.railZ.pwr], [6.5, layout.railZ.pwr], MAT.copperPad));
  group.add(traceSegment([-6.5, layout.railZ.gnd], [6.5, layout.railZ.gnd], MAT.copperPad));

  // per-stage copper from the netlist
  const traceMats = {};
  for (const st of stages) {
    const mat = MAT.copper.clone();
    traceMats[st.id] = mat;
    const tg = new THREE.Group();
    for (const poly of layout.traces[st.id] ?? []) {
      for (let i = 0; i < poly.length - 1; i++) {
        tg.add(traceSegment(poly[i], poly[i + 1], mat));
      }
      // corner patches at intermediate vertices
      for (let i = 1; i < poly.length - 1; i++) {
        tg.add(traceSegment(poly[i], poly[i], mat));
      }
    }
    group.add(tg);
  }

  // junction dots
  for (const [x, z] of layout.junctions) {
    const dot = cyl(0.11, 0.11, 0.05, 8, MAT.copperPad);
    dot.position.set(x, 0.03, z);
    group.add(dot);
  }

  // jumper wires — insulated hops where nets cross
  for (const j of layout.jumpers) {
    const arc = buildWireArc(
      new THREE.Vector3(j.from[0], 0.02, j.from[1]),
      new THREE.Vector3(j.to[0], 0.02, j.to[1]),
      0.42, MAT.wire, 0.05
    );
    group.add(arc);
    group.add(pad(j.from[0], j.from[1], MAT.copperPad, 0.12));
    group.add(pad(j.to[0], j.to[1], MAT.copperPad, 0.12));
  }

  // pads for every slot, drilled and waiting
  for (const s of allSlots) {
    const r = (s.part === "pot" || s.part === "transistor") ? 0.13 : 0.16;
    for (const [px, pz] of s.pads) group.add(pad(px, pz, MAT.copperPad, r));
  }

  // IN / OUT terminal pads
  group.add(pad(layout.inPad[0], layout.inPad[1], MAT.copperPad, 0.2));
  group.add(pad(layout.outPad[0], layout.outPad[1], MAT.copperPad, 0.2));

  // test points — gold, clickable
  const tpMeshes = {};
  for (const tp of layout.testPoints) {
    const g = new THREE.Group();
    const ring = cyl(0.19, 0.19, 0.06, 8, MAT.tpGold);
    ring.position.set(tp.pos[0], 0.03, tp.pos[1]);
    const post = cyl(0.07, 0.07, 0.22, 6, MAT.tpGold);
    post.position.set(tp.pos[0], 0.14, tp.pos[1]);
    g.add(ring, post);
    g.traverse((o) => { o.userData.tpId = tp.id; o.userData.tap = tp.tap; });
    g.userData.tpId = tp.id;
    g.userData.tap = tp.tap;
    group.add(g);
    tpMeshes[tp.id] = g;
  }

  // electron paths per stage: arc-length parametrised polylines
  const stagePaths = {};
  for (const st of stages) {
    stagePaths[st.id] = makePath(layout.signalPaths[st.id]);
  }
  const feedbackPath = makePath(layout.feedbackPath);

  return { group, traceMats, stagePaths, feedbackPath, tpMeshes };
}

// polyline [[x,z],...] → sampleable path with constant speed
export function makePath(poly) {
  const pts = poly.map(([x, z]) => new THREE.Vector3(x, 0.09, z));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  }
  const total = cum[cum.length - 1];
  return {
    total,
    sample(t, out = new THREE.Vector3()) {
      const d = Math.min(Math.max(t, 0), 1) * total;
      let i = 1;
      while (i < cum.length - 1 && cum[i] < d) i++;
      const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return out.lerpVectors(pts[i - 1], pts[i], f);
    },
  };
}

// insulated hookup-wire arc between two board points
export function buildWireArc(p1, p2, height = 1.1, mat = MAT.wire, r = 0.06) {
  const mid = p1.clone().lerp(p2, 0.5);
  mid.y += height;
  const m = tube([p1, mid, p2], r, mat);
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------
// the enclosure — green die-cast shell + removable bottom
// plate (pedals open from the bottom, so inspection means
// flipping it over and unscrewing the plate)
// ---------------------------------------------------------
export function buildEnclosure() {
  const g = new THREE.Group();
  const W = 4.9, L = 8.2, H = 1.75, TAPER = 0.22;

  // tapered box: 8 custom vertices, open bottom
  const geo = new THREE.BufferGeometry();
  const w2 = W / 2, l2 = L / 2, t = TAPER;
  const v = [
    [-w2, 0, -l2], [w2, 0, -l2], [w2, 0, l2], [-w2, 0, l2],
    [-w2 + t, H, -l2 + t], [w2 - t, H, -l2 + t], [w2 - t, H, l2 - t], [-w2 + t, H, l2 - t],
  ];
  const quads = [
    [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3], [7, 6, 5, 4],
  ];
  const pos = [];
  for (const q of quads) {
    const [a, b, c, d] = q.map((i) => v[i]);
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const shell = new THREE.Mesh(geo, MAT.enclosure);
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  // inner floor (visible when the plate is off)
  const floor = box(W - 0.5, 0.06, L - 0.5, MAT.enclosureDark);
  floor.position.y = 0.32;
  g.add(floor);

  // the removable bottom plate + its 4 screws (a group so it
  // can slide off as one piece; screws animate individually)
  const plateGroup = new THREE.Group();
  const plate = box(W - 0.36, 0.1, L - 0.36, MAT.enclosureDark);
  plateGroup.add(plate);
  const plateScrews = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const screw = cyl(0.13, 0.13, 0.1, 6, MAT.chrome);
    screw.position.set(sx * (w2 - 0.5), -0.07, sz * (l2 - 0.5));
    plateGroup.add(screw);
    plateScrews.push(screw);
  }
  plateGroup.position.y = 0.06;
  g.add(plateGroup);

  // label plate
  const plateTex = canvasTexture(512, 640, (ctx) => {
    ctx.fillStyle = "#efe6cd";
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = "#141a15";
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 480, 608);
    ctx.fillStyle = "#141a15";
    ctx.textAlign = "center";
    ctx.font = "900 72px 'Archivo Black', sans-serif";
    ctx.fillText("GREEN", 256, 250);
    ctx.font = "900 58px 'Archivo Black', sans-serif";
    ctx.fillText("SCREAMER", 256, 330);
    ctx.font = "700 38px 'IBM Plex Mono', monospace";
    ctx.fillText("— OVERDRIVE —", 256, 440);
  });
  const label = new THREE.Mesh(
    new THREE.BoxGeometry(W - 1.1, 0.06, 3.4),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5, flatShading: true })
  );
  label.position.set(0, H + 0.055, 1.0);
  g.add(label);

  // knobs (drive, tone, level) across the top-back
  const knobs = {};
  const knobIds = ["drive", "tone", "level"];
  knobIds.forEach((id, i) => {
    const kg = new THREE.Group();
    const base = cyl(0.42, 0.48, 0.3, 10, MAT.knob);
    base.position.y = 0.15;
    const capTop = cyl(0.34, 0.42, 0.22, 10, MAT.knob);
    capTop.position.y = 0.4;
    const mark = box(0.07, 0.1, 0.36, MAT.knobMark);
    mark.position.set(0, 0.48, -0.2);
    kg.add(base, capTop, mark);
    kg.position.set(-1.55 + i * 1.55, H, -2.55);
    kg.userData.knobId = id;
    g.add(kg);
    knobs[id] = kg;
  });

  // LED
  const led = cyl(0.14, 0.14, 0.22, 8, MAT.led.clone());
  led.position.set(0, H + 0.08, -1.35);
  g.add(led);
  const ledHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture("#ff5040"), color: 0xff4433, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  ledHalo.scale.setScalar(1.6);
  ledHalo.position.copy(led.position).add(new THREE.Vector3(0, 0.25, 0));
  g.add(ledHalo);

  // footswitch: chrome button + hex surround
  const fsRing = cyl(0.62, 0.68, 0.22, 6, MAT.enclosureDark);
  fsRing.position.set(0, H + 0.05, 2.9);
  const fsBtn = cyl(0.4, 0.4, 0.34, 10, MAT.chrome);
  fsBtn.position.set(0, H + 0.2, 2.9);
  fsBtn.userData.isFootswitch = true;
  g.add(fsRing, fsBtn);

  // side jacks + DC in
  const jackL = cyl(0.26, 0.26, 0.5, 8, MAT.chrome);
  jackL.rotation.z = Math.PI / 2;
  jackL.position.set(-W / 2 - 0.1, H * 0.55, 0.6);
  const jackR = jackL.clone();
  jackR.position.x = W / 2 + 0.1;
  const dc = box(0.5, 0.36, 0.3, MAT.chip);
  dc.position.set(0, H * 0.6, -l2 - 0.12);
  g.add(jackL, jackR, dc);

  return {
    group: g, shell, plateGroup, plateScrews, knobs, led, ledHalo,
    footswitch: fsBtn, H,
  };
}

// ---------------------------------------------------------
// the bookshelf — wall, a proper bookcase, the pedal's museum
// spot, the BASICS handbook on display, decor books and props
// ---------------------------------------------------------
function buildBook({ w = 0.55, h = 2.5, d = 1.9, color = 0x8a4030, spine = null, flatSpine = false }) {
  const g = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...flat });
  const body = box(w, h, d, coverMat);
  body.position.y = h / 2;
  g.add(body);
  // page block — fore-edge pokes out the back; the spine faces the room
  const pages = box(w - 0.12, h - 0.16, d - 0.14, MAT.pages);
  pages.position.set(0, h / 2, -0.09);
  g.add(pages);
  if (spine) {
    // flatSpine: for books lying on their side — title drawn along
    // the canvas so the glyphs stand upright once the book is rotated
    const [cw, ch] = flatSpine ? [512, 128] : [128, 512];
    const spineTex = canvasTexture(cw, ch, (ctx) => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = "#efe6cd";
      // spine rules along the length
      ctx.fillRect(0, ch * 0.06, cw, ch * 0.02);
      ctx.fillRect(0, ch * 0.92, cw, ch * 0.02);
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      // classic top-down spine; lying books need the opposite compensation
      ctx.rotate(flatSpine ? Math.PI : -Math.PI / 2);
      ctx.textAlign = "center";
      ctx.font = `900 ${spine.length > 9 ? 32 : 42}px 'Archivo Black', sans-serif`;
      ctx.fillText(spine, 0, 15);
      ctx.restore();
    });
    const spinePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(h * 0.9, w * 0.85),
      new THREE.MeshBasicMaterial({ map: spineTex, transparent: true })
    );
    // on the +z face (front of shelf), title reading top-down
    spinePlate.rotation.set(0, 0, -Math.PI / 2);
    spinePlate.position.set(0, h / 2, d / 2 + 0.01);
    g.add(spinePlate);
  }
  return g;
}

// the BASICS handbook — displayed cover-forward like a shop
// window, so it reads as "the book you open". Clickable.
function buildBasicsBook() {
  const w = 0.6, h = 2.7, d = 2.0; // thickness, height, cover width
  const g = new THREE.Group();
  const body = box(d, h, w, new THREE.MeshStandardMaterial({ color: 0x2f9e63, roughness: 0.7, ...flat }));
  body.position.y = h / 2;
  g.add(body);
  const pages = box(d - 0.1, h - 0.16, w - 0.14, MAT.pages);
  pages.position.set(0.06, h / 2, 0);
  g.add(pages);
  const coverTex = canvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = "#2f9e63";
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = "#12331f";
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, 224, 480);
    // bolt emblem
    ctx.fillStyle = "#efe6cd";
    ctx.beginPath();
    ctx.moveTo(148, 78); ctx.lineTo(100, 176); ctx.lineTo(130, 176);
    ctx.lineTo(112, 254); ctx.lineTo(170, 152); ctx.lineTo(138, 152);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = "center";
    ctx.font = "900 46px 'Archivo Black', sans-serif";
    ctx.fillText("PEDAL", 128, 330);
    ctx.fillText("BASICS", 128, 382);
    ctx.font = "700 19px 'IBM Plex Mono', monospace";
    ctx.fillText("THE HANDBOOK", 128, 420);
    // click-me ribbon
    ctx.fillStyle = "#141a15";
    ctx.fillRect(24, 442, 208, 42);
    ctx.fillStyle = "#7dffa8";
    ctx.font = "700 21px 'IBM Plex Mono', monospace";
    ctx.fillText("▶ CLICK TO OPEN", 128, 470);
  });
  const cover = new THREE.Mesh(
    new THREE.PlaneGeometry(d * 0.98, h * 0.98),
    new THREE.MeshBasicMaterial({ map: coverTex })
  );
  cover.position.set(0, h / 2, w / 2 + 0.012);
  g.add(cover);
  return g;
}

// a jar of spare parts — pure shelf decor
function buildJar() {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({
    color: 0xcfe8d8, roughness: 0.15, transparent: true, opacity: 0.3, ...flat,
  });
  for (let i = 0; i < 4; i++) {
    const p = cyl(0.09, 0.09, 0.42, 6, i % 2 ? MAT.resistor : MAT.capBody);
    p.position.set((i - 1.5) * 0.16, 0.18 + (i % 2) * 0.12, (i % 2 ? -1 : 1) * 0.1);
    p.rotation.set((Math.PI / 2) * (i % 2), 0, 0.4 + i * 0.55);
    g.add(p);
  }
  const body = cyl(0.5, 0.46, 1.0, 10, glass);
  body.position.y = 0.5;
  const lid = cyl(0.52, 0.52, 0.16, 10, MAT.meterDark);
  lid.position.y = 1.06;
  g.add(body, lid);
  return g;
}

export function buildShelf() {
  const g = new THREE.Group();

  // back wall
  const wall = box(46, 20, 0.6, MAT.wall);
  wall.position.set(0, 9, -12.6);
  g.add(wall);

  // bookcase: two planks, side panels, top cap, back panel
  const unit = new THREE.Group();
  for (const y of [2.7, 5.7]) {
    const plank = box(15.5, 0.36, 5.2, MAT.shelfWood);
    plank.position.set(-0.5, y, -10.4);
    unit.add(plank);
  }
  const cap = box(16.3, 0.36, 5.5, MAT.shelfWood);
  cap.position.set(-0.5, 9.0, -10.4);
  unit.add(cap);
  for (const x of [-8.05, 7.05]) {
    const side = box(0.4, 7.8, 5.2, MAT.shelfWood);
    side.position.set(x, 4.9, -10.4);
    unit.add(side);
  }
  const backPanel = box(15.5, 7.8, 0.28, MAT.shelfBack);
  backPanel.position.set(-0.5, 4.9, -12.1);
  unit.add(backPanel);
  g.add(unit);

  // the pedal's museum spot: a taped outline with its name,
  // revealed whenever the pedal is off the shelf
  const homeTex = canvasTexture(512, 288, (ctx) => {
    ctx.strokeStyle = "rgba(240,231,206,0.55)";
    ctx.lineWidth = 5;
    ctx.setLineDash([24, 14]);
    ctx.strokeRect(12, 12, 488, 264);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(240,231,206,0.8)";
    ctx.textAlign = "center";
    ctx.font = "700 36px 'IBM Plex Mono', monospace";
    ctx.fillText("GREEN SCREAMER", 256, 250);
  });
  const homeSpot = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 4.9),
    new THREE.MeshBasicMaterial({ map: homeTex, transparent: true, depthWrite: false })
  );
  homeSpot.rotation.x = -Math.PI / 2;
  homeSpot.position.set(-3.2, 5.895, -10.5);
  g.add(homeSpot);

  // the BASICS book — cover forward, leaning on the back panel
  const basics = buildBasicsBook();
  basics.position.copy(SPOTS.bookShelf);
  basics.rotation.x = -0.1;
  basics.rotation.y = 0.04;
  basics.traverse((o) => { o.userData.isBook = true; });
  basics.userData.isBook = true;
  g.add(basics);

  // top shelf decor: two upright books (one leaning) + a flat stack
  const tubeAmps = buildBook({ color: 0x30507a, h: 2.3, spine: "TUBE AMPS" });
  tubeAmps.position.set(3.85, 5.88, -10.8);
  const diyFx = buildBook({ color: 0x8a4030, h: 2.45, spine: "DIY FX" });
  diyFx.position.set(4.6, 5.88, -10.68);
  diyFx.rotation.z = 0.14; // leans on its neighbour
  g.add(tubeAmps, diyFx);

  const flat1 = buildBook({ color: 0x5c6b3c, h: 1.9, spine: "SIGNALS", flatSpine: true });
  flat1.rotation.z = -Math.PI / 2;
  flat1.position.set(4.9, 5.88 + 0.275, -10.7);
  const flat2 = buildBook({ w: 0.5, color: 0xb98a2e, h: 1.7, spine: "OP-AMPS", flatSpine: true });
  flat2.rotation.z = -Math.PI / 2;
  flat2.rotation.y = 0.06;
  flat2.position.set(5.05, 5.88 + 0.55 + 0.25, -10.75);
  g.add(flat1, flat2);

  // lower shelf: a run of reference books against the side panel
  // staggered depths keep the coplanar spine plates from z-fighting
  const row = [
    { x: -7.35, z: -10.78, color: 0x3a3f44, h: 2.5, spine: "THEORY" },
    { x: -6.75, z: -10.62, color: 0x8a4030, h: 2.35, spine: "SOLDER 101" },
    { x: -6.15, z: -10.74, color: 0x2e6b66, h: 2.55, spine: "CAP & COIL" },
    { x: -5.55, z: -10.66, color: 0xb98a2e, h: 2.3, spine: "SCHEMATIC" },
    { x: -4.85, z: -10.5, color: 0x30507a, h: 2.4, spine: "FUZZ", lean: 0.16 },
  ];
  for (const b of row) {
    const bk = buildBook({ color: b.color, h: b.h, spine: b.spine });
    bk.position.set(b.x, 2.88, b.z);
    if (b.lean) bk.rotation.z = b.lean;
    g.add(bk);
  }

  // a small placard where future pedals will sit
  const placardTex = canvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = "#efe6cd";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#141a15";
    ctx.textAlign = "center";
    ctx.font = "700 26px 'IBM Plex Mono', monospace";
    ctx.fillText("MORE PEDALS", 128, 56);
    ctx.fillText("SOON", 128, 92);
  });
  const placard = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.9, 0.08),
    new THREE.MeshStandardMaterial({ map: placardTex, roughness: 0.6, flatShading: true })
  );
  placard.position.set(2.2, 3.35, -10.6);
  placard.rotation.x = -0.12;
  g.add(placard);

  // jar of spares next to the placard
  const jar = buildJar();
  jar.position.set(5.2, 2.88, -10.3);
  g.add(jar);

  // the hanging lamp the warm shelf light comes from
  const lamp = new THREE.Group();
  const cord = cyl(0.035, 0.035, 8.4, 5, MAT.wireBlack);
  cord.position.y = 14.75;
  const shade = cyl(0.28, 1.15, 0.85, 8, new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5, ...flat }));
  shade.position.y = 10.15;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffe9c0, emissive: 0xffd9a6, emissiveIntensity: 2.4, roughness: 0.4 })
  );
  bulb.position.y = 9.62;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture("#ffd9a6"), color: 0xffd9a6, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(2.2);
  halo.position.y = 9.6;
  lamp.add(cord, shade, bulb, halo);
  lamp.position.set(0, 0.5, -8.5);
  g.add(lamp);

  return { group: g, basicsBook: basics };
}

// ---------------------------------------------------------
// the bench — wood, mat, a few props
// ---------------------------------------------------------
export function buildBench() {
  const g = new THREE.Group();
  const wood = box(90, 1.2, 60, MAT.bench);
  wood.position.y = -0.8;
  wood.receiveShadow = true;
  g.add(wood);

  // work mat under the board
  const workMat = box(19, 0.4, 11.5, MAT.mat);
  workMat.position.y = 0;
  workMat.receiveShadow = true;
  g.add(workMat);

  // prop: solder spool
  const spool = new THREE.Group();
  const core = cyl(0.7, 0.7, 1.0, 10, new THREE.MeshStandardMaterial({ color: 0x30507a, roughness: 0.7, flatShading: true }));
  const winding = cyl(0.55, 0.55, 0.86, 10, MAT.chrome);
  spool.add(core, winding);
  spool.rotation.z = Math.PI / 2;
  spool.position.set(-11.5, 0.9, 4.2);
  g.add(spool);

  // prop: screwdriver
  const sd = new THREE.Group();
  const handle = cyl(0.28, 0.34, 1.6, 7, new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.6, flatShading: true }));
  const shaft2 = cyl(0.07, 0.07, 2.2, 6, MAT.chrome);
  shaft2.position.y = -1.8;
  sd.add(handle, shaft2);
  sd.rotation.set(Math.PI / 2, 0, 0.5);
  sd.position.set(-10.2, 0.45, -3.8);
  g.add(sd);

  // prop: 9V battery
  const bat = new THREE.Group();
  const body = box(1.05, 1.7, 0.62, new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5, flatShading: true }));
  body.position.y = 0.85;
  const cap1 = cyl(0.14, 0.14, 0.16, 6, MAT.chrome);
  cap1.position.set(-0.24, 1.78, 0);
  const cap2 = cyl(0.19, 0.19, 0.14, 6, MAT.chrome);
  cap2.position.set(0.26, 1.77, 0);
  bat.add(body, cap1, cap2);
  bat.rotation.set(Math.PI / 2, 0, 0.5);
  bat.position.set(-11.3, 0.31, -3.4);
  g.add(bat);

  g.traverse((o) => { if (o.isMesh) o.castShadow = o.castShadow ?? false; });
  return g;
}
