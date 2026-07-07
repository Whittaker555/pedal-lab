// ============================================================
// content.js — the Green Screamer, fully annotated, plus the
// physical board layout (pads, traces, jumpers, test points).
//
// Board space: x −6.75..6.75 (signal flows left→right),
// z −3.5..3.5 (− = +9V rail at the back, + = GND rail at the
// front). All trace routing is Manhattan (axis-aligned), the
// way a real single-sided board is laid out. Where two nets
// genuinely have to cross, a jumper wire hops one over the
// other — J1 and J2, silkscreened like the real thing.
// ============================================================

export const PEDAL = {
  id: "overdrive",
  name: "GREEN SCREAMER",
  tagline: "soft-clipping overdrive",
  color: "#3fae72",
  theory:
    "Overdrive works in two steps: an op-amp amplifies the guitar signal by up to ~40×, and a pair of diodes inside the amplifier's feedback loop conducts whenever the output tries to swing past about ±0.6 V. Because the diodes act inside the feedback loop, the peaks are rounded off gradually rather than chopped — soft clipping. Rounded peaks add mostly low-order harmonics, which the ear hears as warmth rather than buzz.",
  tips: [
    "Click any placed part — on the board or in the tray — to reopen its notes: what the electricity is doing, why that exact value, and what fails without it.",
    "Set the source to TEST TONE and raise DRIVE — the sine's peaks flatten on the scope, topping out at about ±0.6 V.",
    "Play softly and the diodes barely conduct, so the signal stays nearly clean; play hard and they clip. That is why overdrive responds to picking dynamics.",
    "With DRIVE at zero the gain equation reads 1 + 0/12k = 1× — no clipping at all. All of the distortion lives in that resistor ratio.",
  ],
  knobs: [
    { id: "drive", label: "DRIVE", min: 0, max: 100, value: 0.55, unit: "%" },
    { id: "tone",  label: "TONE",  min: 500, max: 5200, value: 0.5, unit: "Hz", log: true },
    { id: "level", label: "LEVEL", min: 0, max: 100, value: 0.7, unit: "%" },
  ],
};

// ------------------------------------------------------------
// Component 101 — what each part IS, independent of this pedal.
// ------------------------------------------------------------
export const CATALOG = {
  cap: {
    name: "Film capacitor",
    what: "Two metal plates separated by an insulator. Steady voltage (DC) cannot cross the gap, but a changing signal (AC) couples straight through — and because small capacitors only pass fast changes well, they double as frequency filters.",
  },
  resistor: {
    name: "Resistor",
    what: "A component that opposes current by a fixed amount. Designers use that opposition to set signal levels, gains, bias points and time constants.",
  },
  transistor: {
    name: "Transistor",
    what: "A three-terminal valve: a small current into the base controls a much larger current between collector and emitter. Its job here is current amplification.",
  },
  opamp: {
    name: "Op-amp",
    what: "An integrated amplifier. On its own it multiplies the difference between its two inputs by roughly 100,000×; a feedback network tames that into any exact gain you choose.",
  },
  diode: {
    name: "Diode",
    what: "A one-way valve for current that does not begin to conduct until about 0.6 V of forward voltage. That fixed threshold is what makes clipping circuits possible.",
  },
  pot: {
    name: "Potentiometer",
    what: "A resistor with a movable contact (the wiper) that taps any point along its track — an adjustable voltage divider. Every knob on this pedal is one.",
  },
};

// ------------------------------------------------------------
// The build — four stages, eleven parts, in signal order.
// Positions are pad-accurate for the trace layout below.
// orient: 'x' = body along the signal row, 'z' = body across it.
// ------------------------------------------------------------
export const STAGES = [
  {
    id: "buffer",
    name: "BUFFER",
    sub: "input stage",
    now:
      "No audible change — that is the point. The capacitor passed the audio while blocking DC, the two 510 kΩ resistors set a 4.5 V bias point so a single 9 V supply can carry a wave that swings both ways, and the transistor now re-drives the signal with the battery's current instead of the pickup's. Same voltage waveform, about two hundred times more current available. The waveform at TP2 is identical to TP1 — same shape, and that is the whole achievement.",
    slots: [
      {
        id: "c_in", part: "cap", value: "47 nF", wire: "series", orient: "x",
        pos: { x: -5.5, z: 0 },
        pads: [[-5.74, 0], [-5.26, 0]],
        role: "Input coupling capacitor: passes the audio signal, blocks DC in both directions.",
        deep: {
          electricity: [
            "Inside are two metal plates a fraction of a millimetre apart, <b>never touching</b> — no electron ever passes through this part. When the guitar side swings negative, electrons pile onto the near plate and their electric field pushes electrons off the far plate into the circuit beyond. Swing back and they are pulled the other way. The signal is relayed across the gap by push and pull.",
            "A steady (DC) voltage gets one push: it charges the plates once, the field balances, and current stops. A changing voltage keeps the far plate moving indefinitely. That is the entire mechanism: AC crosses, DC does not.",
            "It also shifts the signal's centre: the circuit side of this cap sits at 4.5 V (set by the bias divider), so the guitar's wave arrives re-centred on that level.",
          ],
          diagram: "cap-relay",
          numbersLabel: "why 47 nF?",
          numbers: "With the bias resistors it forms a high-pass filter: f = 1/(2πRC) ≈ 1/(2π × 255 kΩ × 47 nF) ≈ 13 Hz. Low E on a guitar is 82 Hz, so no note is affected, but sub-audio interference — cable thumps, switching pops — is filtered out.",
          without: "The divider's 4.5 V would flow backwards out of the pedal, through the cable, into the pickups — a steady current through coils never meant to carry one. A loud pop on plugging in, then hum, and a bias point that shifts with whatever guitar is connected.",
        },
      },
      {
        id: "r_bias", part: "resistor", value: "2× 510 kΩ", wire: "rail", twin: true, orient: "z",
        pos: { x: -4.7, z: 0 },
        pads: [[-4.7, -0.72], [-4.7, -2.28], [-4.7, 0.72], [-4.7, 2.28]],
        role: "Bias divider: two equal resistors from +9 V to ground hold the transistor's base at 4.5 V. R1 runs to the +9 V rail, R2 to ground — you can follow both traces on the board.",
        deep: {
          electricity: [
            "A 9 V battery pushes current one way only, from 9 V toward 0 V. An audio wave needs to swing below its centre as well as above. The fix: chain two equal resistors from + to −, so a small steady current flows through them, and halfway along, half the voltage has been dropped — that point sits at <b>4.5 V</b>.",
            "Tie the transistor's base there and the guitar signal now swings around 4.5 V — up to 4.6, down to 4.4 — with headroom in both directions. Nearly every battery-powered pedal contains one of these dividers; it is how a one-way supply carries a two-way wave.",
          ],
          diagram: "divider-half",
          numbersLabel: "why 510 kΩ, twice?",
          numbers: "Equal values put the midpoint at exactly half: 9 × 510/(510+510) = 4.5 V. They are deliberately large: I = V/R = 9 V / 1.02 MΩ ≈ 9 µA of standing current, so the battery lasts months and the input stays a light load on the pickups (about 255 kΩ).",
          without: "The base would sit at 0 V, and a transistor needs its base about 0.6 V above its emitter to conduct at all. Only wave peaks taller than 0.6 V would pass — a broken, crackling gate instead of a copy.",
        },
      },
      {
        id: "q_buf", part: "transistor", value: "2N3904", wire: "series", orient: "z",
        pos: { x: -3.6, z: 0 },
        pads: [[-3.6, -0.35], [-3.6, 0], [-3.6, 0.35]],
        role: "Emitter follower: the emitter copies the base voltage exactly, but the current now comes from the 9 V rail. Collector to +9 V (back trace), base to the bias node, emitter to the output row.",
        deep: {
          electricity: [
            "Three legs: collector (to +9 V), base (the signal), emitter (the output). The base–emitter junction behaves like a diode: once the base sits about 0.6 V above the emitter, current flows from collector to emitter. Below that, it is off.",
            "The transistor conducts exactly hard enough to hold its emitter 0.6 V below its base. If the signal lifts the base by 10 mV, the emitter is dragged up 10 mV to keep the gap — the output <b>follows</b> the input, millivolt for millivolt.",
            "What changes is where the current comes from. The wave at the emitter is driven by electrons from the 9 V rail through the collector — the battery's current, not the guitar's. The pickups supply only the small base current: for every electron into the base, about 200 flow collector-to-emitter.",
          ],
          diagram: "follower",
          numbersLabel: "why a 2N3904?",
          numbers: "Its current gain (β) is about 200, so the load ahead appears 200× lighter to the guitar. The input looks like roughly 2 MΩ (β × the 10 kΩ emitter resistor), while the output can drive the clipping stage without losing level.",
          without: "The pickups — coils with real internal resistance — would drive the clipping stage directly and sag under the load: treble dulls, attack softens, volume drops. The distortion stage would receive an already-degraded signal.",
        },
      },
      {
        id: "r_e", part: "resistor", value: "10 kΩ", wire: "shunt", orient: "z",
        pos: { x: -3.6, z: 1.75 },
        pads: [[-3.6, 0.97], [-3.6, 2.53]],
        role: "Emitter resistor: the follower's current must flow through it to ground, and that current through resistance is what creates the output voltage (V = I × R).",
        deep: {
          electricity: [
            "The transistor meters out current; this resistor converts that current back into a voltage the next stage can read. Whatever current the transistor passes must cross these 10,000 ohms on its way to ground, and crossing them develops a voltage — more current, more voltage. The signal at this node exists <b>across this resistor</b>.",
            "It is also self-correcting. If the transistor conducts too hard, the extra current raises the voltage here, which lifts the emitter, which narrows the 0.6 V base–emitter gap, which throttles the transistor back. Negative feedback in a single part.",
          ],
          diagram: "ir-drop",
          numbersLabel: "why 10 kΩ?",
          numbers: "Base rests at 4.5 V, emitter 0.6 V below it: 3.9 V. Standing current is I = V/R = 3.9 V / 10 kΩ ≈ 0.4 mA — enough to swing both directions without the transistor ever switching fully off (which would be its own distortion).",
          without: "An open circuit at the emitter: no current path, no output voltage. A follower without its emitter resistor is not a circuit.",
        },
      },
    ],
  },
  {
    id: "clip",
    name: "SOFT CLIP",
    sub: "gain + diodes",
    now:
      "This is the distortion stage. The op-amp's gain is set by the feedback network: output → 500 kΩ drive pot → 12 kΩ to ground, giving 1 + R_drive/12k, up to about 41×. The moment the output swings past ±0.6 V, the diodes across the feedback path conduct and collapse the gain to 1× — for that part of the wave only. Quiet portions get amplified, peaks get rounded. With the test tone, TP3 shows the peaks flattening at roughly ±0.6 V no matter how hard the input is driven.",
    slots: [
      {
        id: "u1", part: "opamp", value: "JRC4558", wire: "series", chipText: "JRC4558",
        pos: { x: -0.7, z: 0 },
        pads: [
          [-1.33, 0.52], [-0.91, 0.52], [-0.49, 0.52], [-0.07, 0.52],
          [-1.33, -0.52], [-0.91, -0.52], [-0.49, -0.52], [-0.07, -0.52],
        ],
        role: "The amplifier. It multiplies the difference between its two inputs by ~100,000 and drives its output to erase that difference. Pin 3 (+) takes the buffered signal, pin 2 (−) listens to the feedback, pin 1 is the output. Pin 8 runs to +9 V, pin 4 to ground.",
        deep: {
          electricity: [
            "Inside the chip, about twenty transistors do one job: compare pin (+) — the signal — against pin (−) — a sample of the output fed back through the resistor network — and drive the output in whichever direction shrinks the difference. Raw gain is ~100,000× and is never used directly.",
            "That huge gain turns it into a <b>servo chasing an error to zero</b>. If (+) rises slightly above (−), the output rises until the feedback sample catches up; the two pins never differ by more than microvolts. The op-amp is not 'set' to 40× — the resistor network decides how far the output must swing before the (−) pin catches up.",
            "The output pin is two transistors taking turns connecting it toward +9 V or toward ground, sourcing or sinking current as needed. The 4558 is a slow, dark chip by modern standards, and that limited bandwidth audibly smooths the clipping.",
          ],
          diagram: "servo",
          numbersLabel: "why a 4558?",
          numbers: "Open-loop gain ≈ 100,000×, reined in by feedback to between 1× (drive at zero) and ~41× (drive maxed). It cannot swing past its 9 V supply, but the diodes act at ±0.6 V — long before that ceiling matters.",
          without: "No amplification. The diodes only clip what the op-amp amplifies — a 100 mV guitar signal never reaches their 0.6 V threshold on its own. The drive knob would do nothing.",
        },
      },
      {
        id: "r_g", part: "resistor", value: "12 kΩ", wire: "shunt", orient: "z",
        pos: { x: -0.49, z: 1.6 },
        pads: [[-0.49, 0.82], [-0.49, 2.38]],
        role: "Gain-set resistor: with the drive pot it divides the output down before the (−) pin sees it. That division ratio is the gain: 1 + R_drive/R_g.",
        deep: {
          electricity: [
            "The drive pot and this resistor hang on the output as a voltage divider: output → 500 kΩ → this 12 kΩ → ground, with the op-amp's (−) pin listening at the junction. Whatever the output does, the (−) pin hears only the divided-down fraction: 12k / (12k + R_drive).",
            "Apply the op-amp's one rule — drive the output until (−) matches (+). If the (−) pin receives a 1/41-sized sample, the output must swing <b>41× larger</b> than the input before the sample catches up. The amount of amplification lives entirely in a ratio of two resistances.",
          ],
          diagram: "ratio",
          numbersLabel: "why 12 kΩ?",
          numbers: "Gain = 1 + R_drive/R_g. Drive maxed: 1 + 500k/12k ≈ 43×. Drive at zero: 1 + 0/12k = 1×, fully clean. Swap it for 4.7 kΩ and max gain becomes 107× — the same board tips from overdrive into distortion. One value defines the pedal's range.",
          without: "With no path to ground, the (−) pin hears the output at full strength: a 1:1 sample. The op-amp catches up instantly at any amplitude — gain locked at 1×, and nothing downstream ever gets a signal tall enough to clip.",
        },
      },
      {
        id: "d_pair", part: "diode", value: "2× 1N914", wire: "feedback", twin: true, orient: "x",
        pos: { x: -0.85, z: -1.55 },
        pads: [[-1.39, -1.55], [-0.31, -1.55]],
        role: "Clipping diodes, anti-parallel across the feedback path: invisible below 0.6 V, conducting above it — which collapses the gain exactly where the wave is loudest.",
        deep: {
          electricity: [
            "A diode is a one-way junction with a depletion zone in the middle: a thin region empty of charge carriers that blocks flow. Forward voltage squeezes that zone thinner; at about 0.6 V it collapses and current flows freely. Below the threshold, an open switch; above it, a conductor.",
            "The turn-on is not a hard step but a curve: every extra 60 millivolts multiplies the current by ten. The diode eases from barely leaking to fully open over a small but real voltage range — and that gradual exponential curve is, literally, the softness of soft clipping.",
            "The pair sits in parallel with the drive pot. While the output stays within ±0.6 V of the (−) pin, they might as well not exist. The instant a peak tries to exceed that, the conducting diode becomes a <b>low-resistance bypass around the pot</b> — the (−) pin suddenly receives a full-strength sample, the op-amp sees the error erased, and gain collapses to ~1× for the top of that peak only. Middle of the wave: 40×. Peaks: 1×.",
            "Two diodes, pointed opposite ways, because the wave swings both directions — each one clips one half.",
          ],
          diagram: "knee",
          numbersLabel: "why 0.6 V matters",
          numbers: "0.6 V is the silicon junction's conduction threshold — a property of the crystal, identical in every 1N914. It caps the output at roughly ±0.6–0.7 V regardless of playing strength; everything louder is folded into the rounded shoulders. The 60 mV-per-decade curve keeps the fold gradual.",
          without: "The full 40× would apply to the whole wave: a large, clean boost, until the op-amp hits its own 9 V supply ceiling and clips hard — square-edged and harsh. This pair of parts is the difference between louder and warmer.",
        },
      },
      {
        id: "r_drive", part: "pot", value: "500 kΩ", wire: "feedback", knob: "drive",
        pos: { x: 1.6, z: -2.45 },
        pads: [[1.3, -1.95], [1.6, -1.95], [1.9, -1.95]],
        role: "DRIVE: a variable resistor in the feedback path. Its ratio against the 12 kΩ sets the gain, and the gain decides how much of each wave crosses the diodes' threshold.",
        deep: {
          electricity: [
            "Inside the pot is a curved track of carbon and a metal wiper that rotates along it. Turning the knob changes how much of the track the feedback current must cross — physically lengthening or shortening the resistive path. The wiper is tied to one end here, so it works as a variable resistor.",
            "More resistance shrinks the (−) pin's sample of the output, so the output must swing further to catch up: gain rises. Rising gain also means the wave crosses the diodes' 0.6 V threshold <b>earlier in each cycle</b>, so a larger fraction of every wave gets clipped. This knob sets what fraction of each cycle the diodes own.",
          ],
          diagram: "drive-fraction",
          numbersLabel: "why 500 kΩ?",
          numbers: "It sweeps the gain from 1× to ~43×. At 43×, a gently picked 15 mV becomes 0.65 V — past the threshold, so even soft playing clips. At low drive only the hardest pick attacks cross the line — which is why the pedal cleans up when you play softly.",
          without: "Below 0.6 V the op-amp would have no feedback path at all and would swing at its full 100,000× until the diodes catch it: everything becomes a near-square wave. Some fuzz circuits do exactly this on purpose; an overdrive does not.",
        },
      },
    ],
  },
  {
    id: "tone",
    name: "TONE",
    sub: "low-pass filter",
    now:
      "Clipping creates new high-frequency harmonics — sharp corners in a waveform are made of high frequencies — and the topmost ones sound like fizz. This resistor–capacitor pair is a low-pass filter: frequencies above the corner drain away through the capacitor to ground, and the rest continue. The TONE knob moves the corner between about 500 Hz and 5.2 kHz. On the scope, TP4's corners are rounder than TP3's.",
    slots: [
      {
        id: "r_tone", part: "pot", value: "20 kΩ", wire: "series", knob: "tone",
        pos: { x: 3.2, z: -2.45 },
        pads: [[2.9, -1.95], [3.2, -1.95], [3.5, -1.95]],
        role: "The R of the RC low-pass: it stands between the signal and the draining capacitor, setting how easily high frequencies escape to ground.",
        deep: {
          electricity: [
            "This resistor and the capacitor after it run a race against time. Every change in signal voltage must push charge <b>through this resistor</b> to charge or discharge the capacitor on the other side — and that takes roughly R × C seconds.",
            "A slow, low-frequency swing gives the capacitor time to follow, so the junction between R and C tracks the signal: lows pass. A fast, high-frequency flutter reverses before the capacitor has charged — it gets averaged away instead of passed on. The resistor is what makes the capacitor too slow to follow the highs.",
            "The knob moves the wiper, changing R, changing the charging time — moving the boundary between slow-enough-to-pass and fast-enough-to-be-filtered.",
          ],
          diagram: "rc-corner",
          numbersLabel: "why 20 kΩ?",
          numbers: "Corner frequency f = 1/(2πRC). Wiper near maximum (≈14.5 kΩ against 22 nF): f ≈ 500 Hz — dark. Wiper near minimum (≈1.4 kΩ): f ≈ 5.2 kHz — the full guitar range passes. The TONE knob is this equation with a shaft on it.",
          without: "Only the op-amp stage's small output resistance would limit current into the capacitor, pushing the corner far above hearing. No filter: every harmonic the clipping stage created reaches the output.",
        },
      },
      {
        id: "c_tone", part: "cap", value: "22 nF", wire: "shunt", orient: "z",
        pos: { x: 3.9, z: 1.6 },
        pads: [[3.9, 1.36], [3.9, 1.84]],
        role: "The C of the low-pass: hanging from the signal line down to ground, it drains fast changes and ignores slow ones.",
        deep: {
          electricity: [
            "The same two-plates construction as the input cap, used differently. Instead of standing in the signal path (pass AC, block DC), it hangs off the signal line down to ground, offering high frequencies an exit.",
            "For a slow wave, the plates charge early in each swing and then accept no more: no current flows to ground and the low frequency continues down the line. A fast wave never gives the plates time to fill — charge moves in and out continuously, and that movement is a current to ground, <b>carrying the treble with it</b>.",
            "A capacitor's opposition to current is not fixed like a resistor's; it falls as frequency rises. To bass this part is a wall; to fizz it is a drain.",
          ],
          diagram: "reactance",
          numbersLabel: "why 22 nF?",
          numbers: "A capacitor's reactance is X = 1/(2πfC). For 22 nF: at 100 Hz ≈ 72 kΩ — barely conducts. At 5 kHz ≈ 1.4 kΩ — a firm path to ground. That fifty-fold slide across the guitar's range is the entire tone control.",
          without: "No path to ground, no filter — the resistor before it becomes a series resistor doing nothing audible. Every harmonic from the clipping stage, wanted or not, reaches the amp.",
        },
      },
    ],
  },
  {
    id: "level",
    name: "LEVEL",
    sub: "output divider",
    now:
      "Build complete. The level pot is a voltage divider: the whole signal falls across its track, and the wiper taps off the fraction you keep. One design habit worth noticing: this circuit filters bass down before clipping, so low notes stay tight instead of turning to mud — that is the origin of its famous mid-focused character. Use BYPASS to A/B against the clean signal.",
    slots: [
      {
        id: "r_vol", part: "pot", value: "100 kΩ", wire: "shunt", knob: "level",
        pos: { x: 5.0, z: -2.45 },
        pads: [[4.7, -1.95], [5.0, -1.95], [5.3, -1.95]],
        role: "LEVEL: the filtered signal is applied across the whole track (one end signal, one end ground); the wiper taps the output jack in at any fraction of it.",
        deep: {
          electricity: [
            "The full clipped-and-filtered wave is connected across this pot's carbon track, top to ground. Current through the track loses voltage steadily along its length — like pressure dropping along a thin pipe. At the top: the whole signal. At the bottom: zero. Every point between: an exact fraction.",
            "The wiper is a sliding contact that taps the track wherever you set it. It does not absorb or throttle the signal — it <b>selects a point</b> along the voltage drop and passes whatever voltage exists there to the output jack. Turning to zero moves the tap to the grounded end, where the signal has already been fully dropped.",
          ],
          diagram: "pot-divider",
          numbersLabel: "why 100 kΩ?",
          numbers: "High enough that the tone stage barely notices the load; low enough that cable capacitance cannot combine with it to roll off treble. Volume pots use a logarithmic taper — hearing judges loudness in ratios, so the resistance is laid out unevenly to make equal turns sound like equal steps.",
          without: "The pedal's full output — clipped at ±0.6 V and re-amplified by the stage gain — hits the amp at maximum, always. No output control at all.",
        },
      },
    ],
  },
];

export const ALL_SLOTS = STAGES.flatMap((s) =>
  s.slots.map((slot) => ({ ...slot, stageId: s.id }))
);

export const slotById = (id) => ALL_SLOTS.find((s) => s.id === id);
export const stageOfSlot = (id) => STAGES.find((st) => st.slots.some((s) => s.id === id));

// One factual line when a part lands.
export const LANDED = {
  c_in: "C1 placed — audio passes, DC is blocked.",
  r_bias: "R1 + R2 placed — the input now rests at 4.5 V.",
  q_buf: "Q1 placed — the signal is re-driven from the 9 V rail.",
  r_e: "R3 placed — the follower has its current path to ground.",
  u1: "IC1 socketed — pin 3 in, pin 1 out, pin 8 to +9 V.",
  r_g: "R4 placed — the gain ratio has its bottom half.",
  d_pair: "D1 + D2 placed, anti-parallel — clipping threshold armed at ±0.6 V.",
  r_drive: "DRIVE pot mounted — gain is now adjustable, 1× to ~43×.",
  r_tone: "TONE pot mounted — the filter corner has its handle.",
  c_tone: "C2 placed — highs above the corner now drain to ground.",
  r_vol: "LEVEL pot mounted — output divider complete.",
};

// ============================================================
// LAYOUT — the physical board: reference designators, copper
// traces (Manhattan polylines, in signal-stage groups so each
// stage's copper lights when it goes live), jumper wires where
// nets must cross on a single-sided board, junction dots, and
// the test points the scope taps.
// ============================================================

export const REFS = {
  c_in: "C1", r_bias: "", q_buf: "Q1", r_e: "R3",
  u1: "IC1", r_g: "R4", d_pair: "D1 D2",
  r_drive: "VR1 DRIVE", r_tone: "VR2 TONE", r_vol: "VR3 LEVEL",
  c_tone: "C2",
};

export const LAYOUT = {
  inPad: [-6.3, 0],
  outPad: [6.3, 0],
  railZ: { pwr: -2.85, gnd: 2.85 },

  // stage → array of polylines [[x,z],...]. Rendered as flat
  // copper, lit when the stage goes live.
  traces: {
    buffer: [
      [[-6.3, 0], [-5.74, 0]],                       // IN → C1
      [[-5.26, 0], [-3.6, 0]],                       // C1 → node A → Q1 base
      [[-4.7, 0], [-4.7, -0.72]],                    // node A → R1
      [[-4.7, -2.28], [-4.7, -2.85]],                // R1 → +9V rail
      [[-4.7, 0], [-4.7, 0.72]],                     // node A → R2
      [[-4.7, 2.28], [-4.7, 2.85]],                  // R2 → GND rail
      [[-3.6, -0.35], [-3.6, -2.85]],                // Q1 collector → +9V
      [[-3.6, 0.35], [-3.6, 0.97]],                  // Q1 emitter → R3 (node B on the way)
      [[-3.6, 2.53], [-3.6, 2.85]],                  // R3 → GND
      [[-3.6, 0.65], [-0.91, 0.65], [-0.91, 0.52]],  // node B → IC1 pin 3 (+)
      [[-6.0, 1.3], [-6.0, 0]],                      // TP1 stub (input net)
      [[-2.4, 1.3], [-2.4, 0.65]],                   // TP2 stub (buffer out)
    ],
    clip: [
      [[-1.33, 0.52], [-1.33, 0.62]],                // pin 4 → J1
      [[-1.33, 1.3], [-1.33, 2.85]],                 // J1 → GND
      [[-0.07, -0.52], [-0.07, -0.9], [2.5, -0.9], [2.5, -2.85]], // pin 8 → +9V
      [[-0.07, 0.52], [-0.07, 0.9]],                 // pin 1 (out) → node D
      [[-0.07, 0.9], [2.65, 0.9], [2.65, -1.95], [2.9, -1.95]],   // node D → tone pot
      [[-0.07, 0.9], [-1.75, 0.9]],                  // node D → feedback branch → J2
      [[-1.75, 0.4], [-1.75, -1.55], [-1.39, -1.55]], // J2 → D1/D2 anode side
      [[-1.75, -1.55], [-1.75, -2.35], [1.3, -2.35], [1.3, -1.95]], // → drive pot end
      [[-0.31, -1.55], [-0.31, 0.75], [-0.49, 0.75]], // diodes → under IC1 → (−) net
      [[-0.49, 0.52], [-0.49, 0.82]],                // pin 2 (−) → R4
      [[1.6, -1.95], [1.9, -1.95]],                  // drive wiper–end tie (rheostat)
      [[1.5, 1.5], [1.5, 0.9]],                      // TP3 stub (clip out)
    ],
    tone: [
      [[3.2, -1.95], [3.2, 0.9], [3.9, 0.9]],        // tone wiper → node E
      [[3.2, -1.95], [3.5, -1.95]],                  // tone wiper–end tie
      [[3.9, 0.9], [3.9, 1.36]],                     // node E → C2
      [[3.9, 1.84], [3.9, 2.85]],                    // C2 → GND
      [[3.55, 1.5], [3.55, 0.9]],                    // TP4 stub (tone out)
    ],
    level: [
      [[3.9, 0.9], [4.7, 0.9], [4.7, -1.95]],        // node E → level pot top
      [[5.3, -1.95], [5.3, 2.85]],                   // level pot cold end → GND
      [[5.0, -1.95], [5.0, -2.55], [6.05, -2.55], [6.05, 0], [6.3, 0]], // wiper → OUT
      [[6.05, 1.3], [6.05, 0]],                      // TP5 stub (output net)
    ],
  },

  // insulated jumper wires hopping one net over another —
  // the honest single-sided-board solution to a crossing.
  jumpers: [
    { id: "J1", stage: "clip", from: [-1.33, 0.62], to: [-1.33, 1.3] },
    { id: "J2", stage: "clip", from: [-1.75, 0.9], to: [-1.75, 0.4] },
  ],

  // solder junction dots where a trace branches
  junctions: [
    [-4.7, 0], [-3.6, 0.65], [-0.07, 0.9], [-1.75, -1.55],
    [-0.49, 0.75], [3.9, 0.9],
    [-6.0, 0], [-2.4, 0.65], [1.5, 0.9], [3.55, 0.9], [6.05, 0],
  ],

  // scope probe points. `tap` is the AudioEngine analyser id.
  testPoints: [
    { id: "tp1", label: "TP1", name: "INPUT",      tap: "in",     pos: [-6.0, 1.3] },
    { id: "tp2", label: "TP2", name: "BUFFER OUT", tap: "buffer", pos: [-2.4, 1.3] },
    { id: "tp3", label: "TP3", name: "CLIP OUT",   tap: "clip",   pos: [1.5, 1.5] },
    { id: "tp4", label: "TP4", name: "TONE OUT",   tap: "tone",   pos: [3.55, 1.5] },
    { id: "tp5", label: "TP5", name: "OUTPUT",     tap: "out",    pos: [6.05, 1.3] },
  ],

  // main signal route per stage — the paths the animated
  // current markers ride once a stage is live.
  signalPaths: {
    buffer: [[-6.3, 0], [-3.6, 0], [-3.6, 0.65], [-0.91, 0.65], [-0.91, 0.52]],
    clip: [[-0.07, 0.52], [-0.07, 0.9], [2.65, 0.9], [2.65, -1.95], [2.9, -1.95]],
    tone: [[3.2, -1.95], [3.2, 0.9], [3.9, 0.9]],
    level: [[3.9, 0.9], [4.7, 0.9], [4.7, -1.95], [5.0, -1.95], [5.0, -2.55], [6.05, -2.55], [6.05, 0], [6.3, 0]],
  },
  // the feedback loop route (clip stage only) — a second,
  // slower flock rides output → diodes/pot → back to pin 2.
  feedbackPath: [
    [-0.07, 0.9], [-1.75, 0.9], [-1.75, -1.55], [-0.31, -1.55], [-0.31, 0.75], [-0.49, 0.75], [-0.49, 0.52],
  ],
};

// ============================================================
// BASICS — the reference book on the shelf. Short, direct
// chapters on the building blocks every pedal is made of.
// The pedal-specific detail stays in the build dossiers.
// ============================================================

export const BASICS = {
  title: "PEDAL BASICS",
  chapters: [
    {
      id: "vi",
      title: "Voltage, current, ground",
      body: [
        "<b>Voltage</b> is electrical pressure — a difference in charge between two points. <b>Current</b> is the flow that pressure causes. A <b>resistor</b> restricts the flow, and Ohm's law ties the three together: V = I × R.",
        "<b>Ground</b> is not a magic drain; it is simply the point the circuit agrees to call 0 V, so every other voltage can be measured against it. In a pedal, ground is the battery's negative terminal, the enclosure, and the sleeve of both jacks.",
        "A consequence worth remembering: current through a resistor <i>creates</i> a voltage across it. Circuits constantly use this in both directions — to turn currents into readable voltages and to set exact levels.",
      ],
      diagrams: ["ir-drop"],
      seeIt: "In this build: R3, the emitter resistor, exists purely to turn the transistor's current into an output voltage.",
    },
    {
      id: "divider",
      title: "The voltage divider",
      body: [
        "Two resistors in series across a supply. Current through them drops voltage in proportion to each resistance, so the midpoint sits at a fixed fraction: V_mid = V × R2/(R1+R2). Equal resistors give exactly half.",
        "This is the most-used sub-circuit in electronics. Pedals use it to make a <b>bias point</b> — a fake mid-supply level so a one-way battery can carry a wave that swings both directions.",
        "A potentiometer is a voltage divider you can move: the wiper slides the tap along the track, selecting any fraction from all to nothing. Every volume and level knob works this way.",
      ],
      diagrams: ["divider-half", "pot-divider"],
      seeIt: "In this build: R1/R2 make the 4.5 V bias point; the LEVEL pot is a divider with a handle.",
    },
    {
      id: "filters",
      title: "Filter circuits",
      body: [
        "A filter passes some frequencies and attenuates others. The simplest ones need only a resistor and a capacitor, and the layout tells you which kind you have.",
        "<b>Low-pass</b> — resistor in the signal path, capacitor from the line down to ground: highs drain away through the cap, lows continue. <b>High-pass</b> — capacitor in the signal path, resistor to ground: the cap refuses to pass slow changes, so only highs cross.",
        "Both share one number, the <b>corner frequency</b> f = 1/(2πRC): the boundary between passed and filtered. Change R or C and the corner moves — put a pot in as the R and the corner becomes a knob.",
        "Why it works: charging the capacitor through the resistor takes time (about R × C seconds). Signals slower than that are followed faithfully; faster ones are averaged away.",
      ],
      diagrams: ["schem-lowpass", "schem-highpass", "rc-corner"],
      seeIt: "In this build: C1 with the bias resistors is a 13 Hz high-pass at the input; the TONE control is a variable low-pass.",
    },
    {
      id: "buffer",
      title: "Buffers and impedance",
      body: [
        "Every signal source has a limit to how much current it can supply. Guitar pickups — thin coils of wire — have very little. Ask them to drive a heavy load and the signal sags: treble dulls first, then level drops.",
        "<b>Impedance</b> is the measure of that loading. A high-impedance input draws little current (light load, kind to pickups); a low-impedance output can supply plenty (strong source, drives anything).",
        "A <b>buffer</b> converts one to the other: voltage gain of exactly 1 — the waveform is unchanged — but the output current now comes from the power supply instead of the source. An emitter follower does this with one transistor.",
      ],
      diagrams: ["follower"],
      seeIt: "In this build: the whole first stage (C1, R1/R2, Q1, R3) is a buffer protecting the pickups from the clipping stage's load.",
    },
    {
      id: "opamp",
      title: "Op-amps and feedback",
      body: [
        "An op-amp amplifies the <i>difference</i> between its two inputs by an enormous factor — around 100,000×. That raw gain is never used directly; it is tamed with <b>negative feedback</b>: a resistor network sends a fraction of the output back to the inverting (−) input.",
        "The op-amp drives its output until the two inputs match. If the feedback network sends back a 1/10 sample, the output must swing 10× the input before the (−) pin catches up — so the circuit's gain is 10, set entirely by resistor ratio: gain = 1 + Rf/Rg.",
        "This is why op-amp circuits are predictable: the chip supplies brute effort, the resistors supply the arithmetic. Change a resistor, change the gain — no other part of the circuit needs to know.",
      ],
      diagrams: ["servo", "ratio"],
      seeIt: "In this build: IC1's gain is 1 + R_drive/12k — the DRIVE knob is Rf in that equation.",
    },
    {
      id: "clipping",
      title: "Clipping — how distortion is made",
      body: [
        "Clipping means flattening the peaks of a wave. Any flattening adds harmonics that were not in the original signal — that is what distortion <i>is</i>. The character depends on how abruptly the peaks are flattened.",
        "<b>Hard clipping</b> chops the wave at a ceiling: square corners, strong high harmonics, a buzzy sound. <b>Soft clipping</b> rounds the peaks gradually: mostly low-order harmonics, heard as warmth.",
        "Diodes make it possible: they conduct only above ~0.6 V, so they ignore the quiet middle of every wave and act only on the peaks. Put them in an amplifier's feedback loop and they reduce gain smoothly as the signal crosses the threshold — soft clipping. Put them straight across the signal to ground and they shear it off — hard clipping.",
      ],
      diagrams: ["knee", "drive-fraction"],
      seeIt: "In this build: D1/D2 sit in IC1's feedback loop — the soft version. The scope at TP3 shows the rounded shoulders.",
    },
    {
      id: "reading",
      title: "Reading the scope",
      body: [
        "The <b>oscilloscope</b> draws voltage against time. Height is amplitude; the repeating shape is one cycle of the wave. A clean guitar note is roughly a sine; clipping shows up as flattened or rounded tops.",
        "Raise DRIVE and watch the peaks flatten, then stop growing near ±0.6 V — that ceiling is the diodes conducting.",
        "Watching a circuit change stage by stage is the fastest way to understand it: find where the signal transforms, and you've found what that stage does. As you build, the scope follows each stage you complete — TP1 through TP5 mark those points on the board.",
      ],
      diagrams: [],
      seeIt: "Try it: play the test tone and build the pedal stage by stage — the scope follows each stage as it goes live, so you watch the wave transform on its own.",
    },
  ],
};
