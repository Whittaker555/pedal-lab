// ============================================================
// scene.js — the workshop. Renderer, lights, a hand-rolled
// orbit camera, and every animation: taking the pedal off the
// shelf, flipping it and unscrewing the bottom plate, sliding
// the board out, parts dropping in (and lifting back off when
// you step backwards), current markers riding the copper, and
// reassembly.
// ============================================================

import * as THREE from "../vendor/three.module.js";
import {
  MAT, PCB_TOP_Y, SPOTS, STAGE_FOCUS_X,
  buildPart, buildGhost, buildPCB, buildEnclosure, buildBench,
  buildShelf, glowTexture, contactShadow,
} from "./models.js";

const EASE = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
};

// camera presets per app mode
const CAMS = {
  shelf: { target: [0, 4.6, -9.5], az: 0, pol: 1.22, r: 19 },
  bench: { target: [0, 0.6, 0], az: 0, pol: 0.98, r: 15.5 },
  pedal: { target: [4.5, 0.9, 1.5], az: 0.12, pol: 0.78, r: 11 },
  inspect: { target: [4.5, 0.8, 1.5], az: 0.3, pol: 0.55, r: 8.5 },
};

const PEDAL_PARK = new THREE.Vector3(11, 0, -5);
const PLATE_PARK = new THREE.Vector3(8.6, 0.06, -5.4);

// On the shelf the pedal is a display piece: shrunk and stood on its
// footswitch end so it reads like the books beside it (face to the room,
// knobs up). On the bench it returns to full size, lying flat to work on.
const PEDAL_SHELF_SCALE = 0.33;
const PEDAL_SHELF_TILT = Math.PI / 2; // tip it upright about its long axis
// enclosure is L=8.2 long; standing, its base is half that below centre,
// so lift the origin to rest the footswitch end on the shelf surface (y=5.88)
const PEDAL_SHELF_POS = new THREE.Vector3(-3.2, 5.88 + 4.1 * PEDAL_SHELF_SCALE, -11.1);

export class PedalScene {
  constructor(canvas, stages, layout, refs) {
    this.canvas = canvas;
    this.stages = stages;
    this.layout = layout;
    this.refs = refs;

    // callbacks the app wires up
    this.onPartClick = null;
    this.onKnob = null;
    this.onFootswitch = null;
    this.onPedalClick = null;
    this.onBookClick = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.65;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0f0b);
    this.scene.fog = new THREE.Fog(0x0a0f0b, 34, 80);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

    // ---- orbit state (damped spherical drag) ----
    this.target = new THREE.Vector3(0, 4.6, -9.5);
    this.sph = { az: 0.0, pol: 1.22, r: 19 };
    this.sphGoal = { az: 0.0, pol: 1.22, r: 19 };
    this.targetGoal = this.target.clone();
    this.idleT = 0;
    this.controlsLocked = false;

    this._lights();
    this._world();
    this._pointer();

    this.tweens = [];
    this.sparks = [];
    this.electrons = {};       // stageId -> flock
    this.feedbackFlock = null; // clip stage's feedback loop
    this.electronEnergy = 0.5;
    this.signalOn = true;
    this.ghost = null;
    this.hoverId = null;
    this._bookHover = false;
    this.placed = {}; // slotId -> group
    this.pedalHome = "shelf";
    this.clock = new THREE.Clock();

    addEventListener("resize", () => this._resize());
    new ResizeObserver(() => this._resize()).observe(this.canvas);
    this._resize();
    this.renderer.setAnimationLoop(() => this._frame());
  }

  // ---------------------------------------------------------
  _lights() {
    this.scene.add(new THREE.AmbientLight(0x4d5a52, 1.7));

    const key = new THREE.DirectionalLight(0xffd9a6, 3.4);
    key.position.set(7, 16, 7);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x6fb0ff, 1.4);
    rim.position.set(-10, 7, -12);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0x7dffa8, 10, 32, 1.6);
    fill.position.set(0, 4.5, 5.5);
    this.scene.add(fill);
    this.greenFill = fill;

    // warm lamp over the shelf
    const shelfLamp = new THREE.PointLight(0xffd9a6, 7, 22, 1.4);
    shelfLamp.position.set(0, 9.5, -8.5);
    this.scene.add(shelfLamp);
  }

  _world() {
    this.scene.add(buildBench());

    const shelf = buildShelf();
    this.basicsBook = shelf.basicsBook;
    this.scene.add(shelf.group);

    // board rig: PCB + parts, animated as one
    this.boardRig = new THREE.Group();
    this.boardRig.position.y = PCB_TOP_Y;
    this.scene.add(this.boardRig);

    const pcb = buildPCB(this.stages, this.layout, this.refs ?? {});
    this.pcb = pcb;
    this.boardRig.add(pcb.group);

    const boardShadow = contactShadow(19, 10.5, 0.5);
    boardShadow.position.y = -PCB_TOP_Y + 0.215;
    this.boardRig.add(boardShadow);

    const enc = buildEnclosure();
    const encShadow = contactShadow(7.4, 11.2, 0.5);
    encShadow.position.y = 0.02;
    enc.group.add(encShadow);
    this.enclosure = enc;
    this.encShadow = encShadow;
    this.scene.add(enc.group);
    enc.group.userData.isPedal = true;
    this._applyPedalPose("shelf"); // display pose: shrunk & upright

    this.sparkTex = glowTexture("#ffd27d");
    this.electronTex = glowTexture("#7dffa8");
    this.feedbackTex = glowTexture("#ffb454");
  }

  _resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------
  // pointer: orbit drag, hover, clicks, knob drags
  // ---------------------------------------------------------
  _pointer() {
    const el = this.canvas;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down = null, dragKnob = null, moved = 0;

    const cast = (e) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const targets = [
        ...Object.values(this.placed),
        ...Object.values(this.enclosure.knobs),
        this.enclosure.footswitch,
        this.enclosure.group,
        this.basicsBook,
      ];
      const hits = ray.intersectObjects(targets, true);
      if (!hits.length) return null;
      let o = hits[0].object;
      while (o) {
        if (o.userData.slotId || o.userData.knobId || o.userData.isFootswitch ||
            o.userData.isBook || o.userData.isPedal) return o;
        o = o.parent;
      }
      return null;
    };

    el.addEventListener("pointerdown", (e) => {
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      moved = 0;
      const hit = cast(e);
      if (hit && hit.userData.knobId && !this.controlsLocked) {
        dragKnob = { id: hit.userData.knobId, y: e.clientY };
        return;
      }
      down = { x: e.clientX, y: e.clientY, az: this.sphGoal.az, pol: this.sphGoal.pol };
    });

    el.addEventListener("pointermove", (e) => {
      this.idleT = 0;
      if (dragKnob) {
        const dv = (dragKnob.y - e.clientY) / 160;
        dragKnob.y = e.clientY;
        this.onKnob?.(dragKnob.id, dv);
        return;
      }
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        moved += Math.abs(dx) + Math.abs(dy);
        if (!this.controlsLocked) {
          this.sphGoal.az = down.az - dx * 0.006;
          this.sphGoal.pol = THREE.MathUtils.clamp(down.pol - dy * 0.005, 0.2, 1.42);
        }
        return;
      }
      const hit = cast(e);
      const id = hit?.userData.slotId || null;
      el.style.cursor = hit ? "pointer" : "grab";
      if (id !== this.hoverId) {
        if (this.hoverId && this.placed[this.hoverId]) this._hoverScale(this.placed[this.hoverId], 1);
        this.hoverId = id;
        if (id && this.placed[id]) this._hoverScale(this.placed[id], 1.09);
      }
      const overBook = !!hit?.userData.isBook;
      if (overBook !== this._bookHover) {
        this._bookHover = overBook;
        this._hoverScale(this.basicsBook, overBook ? 1.06 : 1);
      }
    });

    el.addEventListener("pointerup", (e) => {
      if (dragKnob) { dragKnob = null; return; }
      down = null;
      if (moved < 6) {
        const hit = cast(e);
        if (!hit) return;
        const u = hit.userData;
        if (u.isFootswitch) this.onFootswitch?.();
        else if (u.knobId) { /* click-less knobs */ }
        else if (u.slotId) this.onPartClick?.(u.slotId);
        else if (u.isBook) this.onBookClick?.();
        else if (u.isPedal) this.onPedalClick?.();
      }
    });

    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.idleT = 0;
      if (this.controlsLocked) return;
      this.sphGoal.r = THREE.MathUtils.clamp(this.sphGoal.r * (1 + e.deltaY * 0.0011), 5, 34);
    }, { passive: false });
  }

  _hoverScale(group, s) {
    this.tween(140, (k) => {
      const cur = group.scale.x + (s - group.scale.x) * k;
      group.scale.setScalar(cur);
    });
  }

  // ---------------------------------------------------------
  // tiny tween engine
  // ---------------------------------------------------------
  tween(ms, update, ease = EASE.outCubic) {
    return new Promise((res) => {
      this.tweens.push({ t: 0, ms, update, ease, res });
    });
  }

  wait(ms) { return this.tween(ms, () => {}); }

  // ---------------------------------------------------------
  // camera
  // ---------------------------------------------------------
  goTo(mode, ms = 900) {
    const c = CAMS[mode];
    if (!c) return Promise.resolve();
    const from = {
      az: this.sph.az, pol: this.sph.pol, r: this.sph.r,
      t: this.target.clone(),
    };
    const to = new THREE.Vector3(...c.target);
    return this.tween(ms, (k) => {
      this.sphGoal.az = this.sph.az = from.az + (c.az - from.az) * k;
      this.sphGoal.pol = this.sph.pol = from.pol + (c.pol - from.pol) * k;
      this.sphGoal.r = this.sph.r = from.r + (c.r - from.r) * k;
      this.target.lerpVectors(from.t, to, k);
      this.targetGoal.copy(this.target);
    }, EASE.inOut);
  }

  focusStage(stageId) {
    const x = (STAGE_FOCUS_X[stageId] ?? 0) * 0.55;
    this.targetGoal.setX(x);
  }

  // ---------------------------------------------------------
  // shelf ↔ bench
  // ---------------------------------------------------------
  async takeDownPedal() {
    this.controlsLocked = true;
    const enc = this.enclosure.group;
    const from = enc.position.clone();
    const to = SPOTS.pedalBench;
    const tilt0 = enc.rotation.x, s0 = enc.scale.x;
    const cam = this.goTo("pedal", 1400);
    await this.tween(1300, (k) => {
      enc.position.lerpVectors(from, to, k);
      enc.position.y += Math.sin(k * Math.PI) * 2.2; // carry arc
      enc.rotation.x = tilt0 * (1 - k);              // lay it flat
      enc.rotation.y = 0.3 * Math.sin(k * Math.PI);
      enc.scale.setScalar(s0 + (1 - s0) * k);        // grow to full size
    }, EASE.inOut);
    this._applyPedalPose("bench");
    await cam;
    this.controlsLocked = false;
  }

  async putBackPedal() {
    this.controlsLocked = true;
    const enc = this.enclosure.group;
    const from = enc.position.clone();
    const s0 = enc.scale.x;
    this.encShadow.visible = false; // lifted off the bench
    const cam = this.goTo("shelf", 1400);
    await this.tween(1300, (k) => {
      enc.position.lerpVectors(from, PEDAL_SHELF_POS, k);
      enc.position.y += Math.sin(k * Math.PI) * 2.0;
      enc.rotation.x = PEDAL_SHELF_TILT * k;                     // stand it up
      enc.rotation.y = 0.3 * Math.sin(k * Math.PI);
      enc.scale.setScalar(s0 + (PEDAL_SHELF_SCALE - s0) * k);    // shrink to display size
    }, EASE.inOut);
    this._applyPedalPose("shelf");
    await cam;
    this.controlsLocked = false;
  }

  // instant placement, for restoring saved state without animation
  restorePedal(where) {
    this._applyPedalPose(where);
  }

  // set the pedal's transform for a given home. On the shelf it's the
  // shrunk, upright display pose; on the bench/park it's full-size and flat.
  _applyPedalPose(where) {
    const enc = this.enclosure.group;
    this.pedalHome = where;
    if (where === "shelf") {
      enc.position.copy(PEDAL_SHELF_POS);
      enc.rotation.set(PEDAL_SHELF_TILT, 0, 0);
      enc.scale.setScalar(PEDAL_SHELF_SCALE);
    } else {
      enc.position.copy(where === "park" ? PEDAL_PARK : SPOTS.pedalBench);
      enc.rotation.set(0, 0, 0);
      enc.scale.setScalar(1);
    }
    this.encShadow.visible = where !== "shelf"; // real shadow map covers the shelf
  }

  snapCamera(mode) {
    const c = CAMS[mode];
    if (!c) return;
    this.sph = { az: c.az, pol: c.pol, r: c.r };
    this.sphGoal = { ...this.sph };
    this.target.set(...c.target);
    this.targetGoal.copy(this.target);
  }

  // ---------------------------------------------------------
  // flip / unscrew helpers shared by dismantle and assemble
  // ---------------------------------------------------------
  async _flipPedal() {
    const enc = this.enclosure.group;
    const H = this.enclosure.H;
    await this.tween(700, (k) => {
      enc.rotation.z = Math.PI * k;
      enc.position.y = (H + 0.35) * Math.sin(k * Math.PI * 0.5) * 1 + 0; // rise to rest on top face
      enc.position.y = H * k + Math.sin(k * Math.PI) * 1.6;
    }, EASE.inOut);
    enc.position.y = H;
  }

  async _unflipPedal() {
    const enc = this.enclosure.group;
    const H = this.enclosure.H;
    await this.tween(700, (k) => {
      enc.rotation.z = Math.PI * (1 - k);
      enc.position.y = H * (1 - k) + Math.sin(k * Math.PI) * 1.6;
    }, EASE.inOut);
    enc.position.y = 0;
    enc.rotation.z = 0;
  }

  async _screwsOut() {
    for (const screw of this.enclosure.plateScrews) {
      this.tween(420, (k) => {
        screw.rotation.y = k * Math.PI * 6;
        screw.position.y = -0.07 - k * 0.65;
      });
      await this.wait(110);
    }
    await this.wait(360);
  }

  async _screwsIn() {
    for (const screw of this.enclosure.plateScrews) {
      this.spawnSparks(screw.getWorldPosition(new THREE.Vector3()), 6);
      this.tween(380, (k) => {
        screw.rotation.y = (1 - k) * Math.PI * 6;
        screw.position.y = -0.07 - (1 - k) * 0.65;
      });
      await this.wait(100);
    }
    await this.wait(320);
  }

  async _plateOff() {
    const plate = this.enclosure.plateGroup;
    // lift (local −y is world up while flipped), then swing aside
    await this.tween(500, (k) => { plate.position.y = 0.06 - k * 1.0; }, EASE.inOut);
    await this.tween(650, (k) => {
      plate.position.x = -4.6 * k;
      plate.position.y = -1.0 + (1.0 + (this.enclosure.H - 0.06)) * k; // settle to bench level
      plate.rotation.z = 0.0;
    }, EASE.inOut);
  }

  // place the (assembled, mini) board inside the open, flipped shell
  _boardIntoCavity() {
    const rig = this.boardRig;
    rig.visible = true;
    rig.scale.setScalar(0.32);
    rig.rotation.set(0, 0, 0);
    rig.position.set(SPOTS.pedalBench.x, 0.62, SPOTS.pedalBench.z);
  }

  // ---------------------------------------------------------
  // dismantle: flip, unscrew, slide the plate off, extract the
  // board, park the shell
  // ---------------------------------------------------------
  async dismantle() {
    this.controlsLocked = true;
    await this.goTo("inspect", 800);
    await this._flipPedal();
    await this._screwsOut();
    this._boardIntoCavity(); // revealed as the plate slides away
    await this._plateOff();
    // board rises out, grows, and lands on the work mat
    const rig = this.boardRig;
    const from = rig.position.clone();
    const cam = this.goTo("bench", 1500);
    await this.tween(1400, (k) => {
      const s = THREE.MathUtils.lerp(0.32, 1, EASE.inOut(k));
      rig.scale.setScalar(s);
      rig.position.set(
        THREE.MathUtils.lerp(from.x, 0, k),
        THREE.MathUtils.lerp(from.y, PCB_TOP_Y, k) + Math.sin(k * Math.PI) * 3.4,
        THREE.MathUtils.lerp(from.z, 0, k)
      );
    }, EASE.inOut);
    rig.position.set(0, PCB_TOP_Y, 0);

    // plate becomes a world object parked next to the shell
    this.scene.attach(this.enclosure.plateGroup);
    const plate = this.enclosure.plateGroup;
    const pFrom = plate.position.clone();
    this.tween(900, (k) => {
      plate.position.lerpVectors(pFrom, PLATE_PARK, k);
      plate.rotation.z *= (1 - k);
      plate.rotation.x *= (1 - k);
    }, EASE.inOut);

    // shell rights itself and parks off the mat
    const enc = this.enclosure.group;
    const eFrom = enc.position.clone();
    await this.tween(900, (k) => {
      enc.rotation.z = Math.PI * (1 - k);
      enc.position.set(
        THREE.MathUtils.lerp(eFrom.x, PEDAL_PARK.x, k),
        this.enclosure.H * (1 - k) + Math.sin(k * Math.PI) * 1.4,
        THREE.MathUtils.lerp(eFrom.z, PEDAL_PARK.z, k)
      );
    }, EASE.inOut);
    enc.rotation.z = 0;
    enc.position.copy(PEDAL_PARK);
    this.pedalHome = "park";
    await cam;
    this.controlsLocked = false;
  }

  // parts lift off one by one (reverse signal order)
  async stripBoard(slotIdsReversed) {
    for (const id of slotIdsReversed) {
      this.removePart(id, 300);
      await this.wait(120);
    }
    await this.wait(320);
  }

  // ---------------------------------------------------------
  // assemble: board into the shell, plate on, upright, LED
  // ---------------------------------------------------------
  async assemble() {
    this.controlsLocked = true;
    this.clearGhost();
    const enc = this.enclosure.group;
    const H = this.enclosure.H;

    await this.goTo("pedal", 1000);

    // shell slides to centre stage and flips belly-up
    const eFrom = enc.position.clone();
    await this.tween(800, (k) => {
      enc.position.set(
        THREE.MathUtils.lerp(eFrom.x, SPOTS.pedalBench.x, k),
        H * k + Math.sin(k * Math.PI) * 1.4,
        THREE.MathUtils.lerp(eFrom.z, SPOTS.pedalBench.z, k)
      );
      enc.rotation.z = Math.PI * k;
    }, EASE.inOut);

    // board lifts, shrinks, settles into the cavity
    const rig = this.boardRig;
    await this.tween(1400, (k) => {
      const lift = Math.sin(Math.min(k * 1.5, 1) * Math.PI) * 3.8;
      rig.position.set(
        THREE.MathUtils.lerp(0, SPOTS.pedalBench.x, k),
        THREE.MathUtils.lerp(PCB_TOP_Y, 0.62, k) + lift,
        THREE.MathUtils.lerp(0, SPOTS.pedalBench.z, k)
      );
      rig.scale.setScalar(THREE.MathUtils.lerp(1, 0.32, EASE.inOut(k)));
    }, EASE.inOut);
    this.spawnSparks(rig.position.clone().add(new THREE.Vector3(0, 1, 0)), 22);

    // plate flies back on
    const plate = this.enclosure.plateGroup;
    enc.attach(plate);
    const pl = { x: plate.position.x, y: plate.position.y, z: plate.position.z };
    await this.tween(700, (k) => {
      plate.position.set(pl.x * (1 - k), THREE.MathUtils.lerp(pl.y, -1.0, k), pl.z * (1 - k));
      plate.rotation.set(0, 0, 0);
    }, EASE.inOut);
    rig.visible = false;
    await this.tween(360, (k) => { plate.position.y = -1.0 + 1.06 * k; }, EASE.inOut);
    plate.position.set(0, 0.06, 0);

    await this._screwsIn();
    await this._unflipPedal();

    // impact squash + sparks, LED handled by caller
    this.spawnSparks(enc.position.clone().add(new THREE.Vector3(0, 2, 0)), 32);
    await this.tween(300, (k) => {
      const s = EASE.outBack(k);
      enc.scale.set(1 + 0.1 * (1 - s), 0.86 + 0.14 * s, 1 + 0.1 * (1 - s));
    });
    enc.scale.setScalar(1);
    this.pedalHome = "bench";
    this.controlsLocked = false;
  }

  // restore helpers for saved state
  restoreAssembled() {
    this.boardRig.visible = false;
    this._applyPedalPose(this.pedalHome === "shelf" ? "shelf" : "bench");
  }

  restoreBuild(placedSlots) {
    this.restorePedal("park");
    this.scene.attach(this.enclosure.plateGroup);
    this.enclosure.plateGroup.position.copy(PLATE_PARK);
    this.enclosure.plateGroup.rotation.set(0, 0, 0);
    this.boardRig.visible = true;
    this.boardRig.scale.setScalar(1);
    this.boardRig.position.set(0, PCB_TOP_Y, 0);
    for (const slot of placedSlots) this.placePartInstant(slot);
  }

  // ---------------------------------------------------------
  // build actions
  // ---------------------------------------------------------
  showGhost(slot) {
    this.clearGhost();
    if (!slot) return;
    const g = buildGhost(slot);
    g.position.set(slot.pos.x, 0, slot.pos.z);
    this.boardRig.add(g);
    this.ghost = g;
  }

  clearGhost() {
    if (this.ghost) { this.boardRig.remove(this.ghost); this.ghost = null; }
  }

  placePartInstant(slot) {
    const part = buildPart(slot);
    part.traverse((o) => { o.userData.slotId = slot.id; });
    part.userData.slotId = slot.id;
    part.position.set(slot.pos.x, 0, slot.pos.z);
    this.boardRig.add(part);
    this.placed[slot.id] = part;
  }

  async placePart(slot) {
    this.clearGhost();
    const part = buildPart(slot);
    part.traverse((o) => { o.userData.slotId = slot.id; });
    part.userData.slotId = slot.id;
    const { x, z } = slot.pos;
    part.position.set(x, 7, z);
    const spin = (Math.random() - 0.5) * 1.4;
    part.rotation.y += spin;
    this.boardRig.add(part);
    this.placed[slot.id] = part;

    const restY = part.rotation.y - spin;
    await this.tween(420, (k) => {
      part.position.y = 7 * (1 - k);
      part.rotation.y = restY + spin * (1 - k);
    }, EASE.inCubic);
    part.rotation.y = restY;

    this.spawnSparks(new THREE.Vector3(x, PCB_TOP_Y + 0.1, z), 26);
    await this.tween(320, (k) => {
      const s = EASE.outBack(k);
      part.scale.set(1 + 0.25 * (1 - s), 0.6 + 0.4 * s, 1 + 0.25 * (1 - s));
    });
    part.scale.setScalar(1);
    return part;
  }

  // lift a part back off the board (stepping backwards)
  async removePart(slotId, ms = 340) {
    const part = this.placed[slotId];
    if (!part) return;
    delete this.placed[slotId];
    if (this.hoverId === slotId) this.hoverId = null;
    await this.tween(ms, (k) => {
      part.position.y = k * 2.6;
      part.scale.setScalar(Math.max(0.001, 1 - k));
      part.rotation.y += 0.04;
    }, EASE.inCubic);
    this.boardRig.remove(part);
  }

  // ---------------------------------------------------------
  // stage copper + current markers
  // ---------------------------------------------------------
  setStageLive(stageId) {
    const mat = this.pcb.traceMats[stageId];
    if (mat) this.tween(900, (k) => { mat.emissiveIntensity = 0.55 * k; });
    if (this.electrons[stageId]) return;
    const path = this.pcb.stagePaths[stageId];
    this.electrons[stageId] = this._spawnFlock(path, 5, this.electronTex, 0x9dffbe);
    if (stageId === "clip" && !this.feedbackFlock) {
      this.feedbackFlock = this._spawnFlock(this.pcb.feedbackPath, 4, this.feedbackTex, 0xffcf8a, 0.55);
    }
  }

  setStageDead(stageId) {
    const mat = this.pcb.traceMats[stageId];
    if (mat) this.tween(500, (k) => { mat.emissiveIntensity = 0.55 * (1 - k); });
    this._killFlock(this.electrons[stageId]);
    delete this.electrons[stageId];
    if (stageId === "clip") {
      this._killFlock(this.feedbackFlock);
      this.feedbackFlock = null;
    }
  }

  _spawnFlock(path, n, tex, color, speedScale = 1) {
    const flock = { path, speedScale, items: [] };
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9,
      }));
      sp.scale.setScalar(0.34);
      this.boardRig.add(sp);
      flock.items.push({ sp, t: i / n });
    }
    return flock;
  }

  _killFlock(flock) {
    if (!flock) return;
    for (const e of flock.items) {
      this.boardRig.remove(e.sp);
      e.sp.material.dispose();
    }
  }

  setElectronEnergy(v) { this.electronEnergy = v; }
  setSignalOn(on) {
    this.signalOn = on;
    const all = [...Object.values(this.electrons), this.feedbackFlock].filter(Boolean);
    for (const flock of all) for (const e of flock.items) e.sp.visible = on;
  }

  setLED(on) {
    const led = this.enclosure.led;
    this.tween(220, (k) => {
      led.material.emissiveIntensity = on ? 2.4 * k : 2.4 * (1 - k);
      this.enclosure.ledHalo.material.opacity = on ? 0.75 * k : 0.75 * (1 - k);
    });
  }

  setKnobAngle(id, v01) {
    const k = this.enclosure.knobs[id];
    if (k) k.rotation.y = THREE.MathUtils.lerp(2.4, -2.4, v01);
  }

  spawnSparks(worldPos, n = 20) {
    const group = [];
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.sparkTex, color: i % 3 ? 0xffc46a : 0x7dffa8,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sp.position.copy(worldPos);
      sp.scale.setScalar(0.12 + Math.random() * 0.22);
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a), 1.6 + Math.random() * 2.2, Math.sin(a))
        .multiplyScalar(0.9 + Math.random() * 1.6);
      v.y = Math.abs(v.y);
      this.scene.add(sp);
      group.push({ sp, v, life: 0.55 + Math.random() * 0.3, t: 0 });
    }
    this.sparks.push(...group);
  }

  // ---------------------------------------------------------
  // frame loop
  // ---------------------------------------------------------
  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt * 1000;
      const k = Math.min(tw.t / tw.ms, 1);
      tw.update(tw.ease(k));
      if (k >= 1) { this.tweens.splice(i, 1); tw.res(); }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.t += dt;
      s.v.y -= 9.5 * dt;
      s.sp.position.addScaledVector(s.v, dt);
      s.sp.material.opacity = Math.max(0, 1 - s.t / s.life);
      if (s.t >= s.life) {
        this.scene.remove(s.sp);
        s.sp.material.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // current markers riding the copper
    const speed = 0.1 + this.electronEnergy * 0.4;
    const flocks = [...Object.values(this.electrons), this.feedbackFlock].filter(Boolean);
    for (const flock of flocks) {
      if (!this.signalOn) continue;
      const spd = (speed * flock.speedScale) / Math.max(flock.path.total * 0.14, 1);
      for (const e of flock.items) {
        e.t = (e.t + dt * spd * 3.2) % 1;
        flock.path.sample(e.t, e.sp.position);
        e.sp.position.y = 0.12 + Math.sin(t * 7 + e.t * 20) * 0.03;
        e.sp.material.opacity = 0.45 + 0.45 * Math.sin(e.t * Math.PI);
      }
    }

    // ghost pulse
    MAT.ghost.opacity = 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(t * 3.4));

    // idle sway after 7s untouched
    this.idleT += dt;
    if (this.idleT > 7 && !this.controlsLocked) {
      if (this.idleBaseAz == null) this.idleBaseAz = this.sphGoal.az;
      this.sphGoal.az = this.idleBaseAz + Math.sin((this.idleT - 7) * 0.22) * 0.09;
    } else {
      this.idleBaseAz = null;
    }

    // damped orbit
    this.sph.az += (this.sphGoal.az - this.sph.az) * Math.min(1, dt * 7);
    this.sph.pol += (this.sphGoal.pol - this.sph.pol) * Math.min(1, dt * 7);
    this.sph.r += (this.sphGoal.r - this.sph.r) * Math.min(1, dt * 7);
    this.target.lerp(this.targetGoal, Math.min(1, dt * 4));

    const { az, pol, r } = this.sph;
    this.camera.position.set(
      this.target.x + r * Math.sin(pol) * Math.sin(az),
      this.target.y + r * Math.cos(pol),
      this.target.z + r * Math.sin(pol) * Math.cos(az)
    );
    this.camera.lookAt(this.target);

    this.greenFill.intensity = 8 + Math.sin(t * 2.2) * 2;

    this.renderer.render(this.scene, this.camera);
  }
}
