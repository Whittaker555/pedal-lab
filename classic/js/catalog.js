// ============================================================
// catalog.js — every component type: schematic symbol + plain-
// English "what is this thing" explanation, shared by the parts
// bin (main.js) and the board renderer (board.js).
//
// Symbols live in a 64×40 box, signal line at y=20, stroke-based
// (stroke: currentColor), so they tint with CSS.
// ============================================================

const S = (inner) =>
  `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;

const springPath = (y) => `M14 ${y} ` + "a2.5 3 0 0 1 5 0 ".repeat(7);

export const SYMBOLS = {
  resistor: S(`<path d="M0 20h10l4-9 8 18 8-18 8 18 8-18 4 9h14"/>`),

  pot: S(`<path d="M0 20h10l4-9 8 18 8-18 8 18 8-18 4 9h14"/>
          <path d="M32 1v7"/><path d="M28 5l4 4 4-4"/>`),

  cap: S(`<path d="M0 20h26M38 20h64M26 8v24M38 8v24" transform="translate(0 0)"/>`),

  ecap: S(`<path d="M0 20h26M38 20h26M26 8v24"/>
           <path d="M38 8q7 12 0 24"/>
           <path d="M12 9h8M16 5v8"/>`),

  diode: S(`<path d="M0 20h20M38 20h26M38 10v20"/>
            <path d="M20 10v20l18-10z" fill="currentColor" stroke="none" opacity="0.9"/>`),

  led: S(`<path d="M0 20h20M38 20h26M38 10v20"/>
          <path d="M20 10v20l18-10z" fill="currentColor" stroke="none" opacity="0.9"/>
          <path d="M40 8l6-7M46 12l6-7" stroke-width="1.6"/>
          <path d="M46 1h1M52 6h1" stroke-width="1.6"/>`),

  opamp: S(`<path d="M12 4v32l40-16z"/>
            <path d="M0 13h12M0 27h12M52 20h12"/>
            <path d="M16 13h6" stroke-width="1.6"/>
            <path d="M16 27h6M19 24v6" stroke-width="1.6"/>`),

  ota: S(`<path d="M12 4v32l40-16z"/>
          <path d="M0 13h12M0 27h12M52 20h12M30 2v10"/>
          <path d="M16 13h6" stroke-width="1.6"/>
          <path d="M16 27h6M19 24v6" stroke-width="1.6"/>`),

  transistor: S(`<circle cx="32" cy="20" r="13.5"/>
                 <path d="M0 20h26M26 12v16"/>
                 <path d="M26 16l14-9v-6M26 24l14 9v6"/>
                 <path d="M36 30l4 3-5 1z" fill="currentColor" stroke="none"/>
                 <path d="M45 20h19" stroke-dasharray="2 4" stroke-width="1.4"/>`),

  inductor: S(`<path d="M0 20h8a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0h8"/>`),

  bbd: S(`<rect x="14" y="6" width="36" height="28" rx="3"/>
          <path d="M0 20h14M50 20h14M20 12h4M28 12h4M36 12h4"/>
          <path d="M20 26h24" stroke-dasharray="3 3" stroke-width="1.5"/>`),

  chip: S(`<rect x="14" y="6" width="36" height="28" rx="3"/>
           <path d="M0 20h14M50 20h14M8 12h6M8 28h6M50 12h6M50 28h6" stroke-width="1.6"/>`),

  lfo: S(`<rect x="12" y="4" width="40" height="32" rx="4"/>
          <path d="M18 22q6-14 13 0t13 0" stroke-width="1.8"/>`),

  opto: S(`<rect x="10" y="4" width="44" height="32" rx="4"/>
           <path d="M16 14v12"/>
           <path d="M16 14l9 6-9 6z" fill="currentColor" stroke="none" opacity="0.9"/>
           <path d="M28 17l5 2m-5 4l5 2" stroke-width="1.5"/>
           <path d="M44 9l-5 4 7 4-7 4 5 4" stroke-width="1.8"/>
           <path d="M0 20h10M54 20h10" stroke-width="1.6"/>`),

  envdet: S(`<path d="M0 20h10M24 14v12M24 20h12"/>
             <path d="M10 14v12l14-6z" fill="currentColor" stroke="none" opacity="0.9"/>
             <path d="M36 12v16M42 12v16M42 20h8"/>
             <path d="M46 27h8M48 30.5h4M49.5 34h1" stroke-width="1.6"/>`),

  xformer: S(`<path d="M0 14h10M46 14h18M0 26h10M46 26h18"/>
              <path d="M10 14a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0" stroke-width="1.8"/>
              <path d="M10 26a6 6 0 0 0 12 0a6 6 0 0 0 12 0a6 6 0 0 0 12 0" stroke-width="1.8"/>
              <path d="M12 18.5h40M12 21.5h40" stroke-width="1.2"/>`),

  tank: S(`<rect x="8" y="6" width="48" height="28" rx="4"/>
           <path d="M0 20h8M56 20h8" stroke-width="1.6"/>
           <path d="${springPath(13)}" stroke-width="1.4"/>
           <path d="${springPath(20)}" stroke-width="1.4"/>
           <path d="${springPath(27)}" stroke-width="1.4"/>`),
};

// ------------------------------------------------------------
// Component 101 — what each part IS, independent of any pedal.
// Shown in italics under the role explanation when placed.
// ------------------------------------------------------------

export const CATALOG = {
  resistor: {
    name: "Resistor",
    sym: "resistor",
    what: "A narrow pipe for electricity. It pushes back against current, which lets designers set exact signal levels, gains and time constants. The humblest part on the board — and on every board.",
  },
  pot: {
    name: "Potentiometer",
    sym: "pot",
    what: "A resistor with a wiper you can drag along it — a divider you twist. Every knob on every pedal you've ever stomped is one of these.",
  },
  cap: {
    name: "Capacitor",
    sym: "cap",
    what: "Two metal plates that never touch. Steady voltage (DC) can't cross the gap, but a wiggling audio signal (AC) passes straight through — and small caps only pass fast wiggles, which makes them frequency filters.",
  },
  ecap: {
    name: "Electrolytic capacitor",
    sym: "ecap",
    what: "A big-value capacitor (note the + leg — it's polarised). Big enough to pass all audio, or to act as a little reservoir that smooths a bumpy voltage flat.",
  },
  diode: {
    name: "Diode",
    sym: "diode",
    what: "A one-way valve that won't even open until it feels about 0.6 V (0.3 V for germanium). That stubborn threshold is the entire secret of distortion.",
  },
  led: {
    name: "LED",
    sym: "led",
    what: "A diode that pays you in light. Higher threshold (~1.8 V) than a normal diode, so as a clipper it lets more signal through before it bites.",
  },
  opamp: {
    name: "Op-amp",
    sym: "opamp",
    what: "A tiny amplifier brain. On its own it multiplies the difference between its two inputs by ~100,000×; a feedback resistor tames that into any exact gain you want.",
  },
  ota: {
    name: "OTA chip",
    sym: "ota",
    what: "An operational transconductance amplifier — an op-amp with a remote-control pin. Feed that pin a voltage and the gain itself goes up and down. The heart of most compressors.",
  },
  transistor: {
    name: "Transistor",
    sym: "transistor",
    what: "A valve where a trickle of current at the base controls a torrent through the other two legs. Three legs, one job: make small things big.",
  },
  inductor: {
    name: "Inductor",
    sym: "inductor",
    what: "A coil of wire that stores energy in a magnetic field. The capacitor's opposite twin — put them together and they ring at one frequency, like a struck wine glass.",
  },
  bbd: {
    name: "BBD chip",
    sym: "bbd",
    what: "A bucket-brigade device: a chain of hundreds of tiny capacitor 'buckets' that hand your signal along one click at a time. Slow the clock, and the signal comes out later. Analog delay in a fingernail.",
  },
  chip: {
    name: "Delay chip",
    sym: "chip",
    what: "A little digital brain that records the signal into memory and replays it after a set wait. The budget descendant of tape echoes and bucket brigades.",
  },
  lfo: {
    name: "LFO",
    sym: "lfo",
    what: "A low-frequency oscillator: a wave so slow (0.1–12 Hz) you can't hear it. It's never heard directly — it's a slow invisible hand that turns some other knob for you, forever.",
  },
  opto: {
    name: "Optocoupler",
    sym: "opto",
    what: "An LED staring at a light-sensitive resistor, sealed in the dark together. Blink the LED and the resistance dances — a volume control with no moving parts.",
  },
  envdet: {
    name: "Envelope detector",
    sym: "envdet",
    what: "A diode plus a reservoir cap: it folds the wave to one side and smooths it into a single slow voltage that means 'this is how loud you're playing right now'.",
  },
  xformer: {
    name: "Transformer",
    sym: "xformer",
    what: "Two coils sharing a magnetic core. Signal in one appears in the other — and a centre-tapped one hands you the wave and its upside-down mirror twin at the same time.",
  },
  tank: {
    name: "Spring tank",
    sym: "tank",
    what: "Two or three long springs in a tray. Audio shakes one end, a pickup listens at the other, and the waves ricochet up and down the metal for seconds. A physical room, folded into a box.",
  },
};
