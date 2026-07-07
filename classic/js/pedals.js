// ============================================================
// pedals.js — the pedal wall. Pure content: stages, slots,
// roles, physics explanations, knobs, tips. DSP lives in
// audio.js keyed by the same pedal/stage ids.
//
// slot.wire: 'series'   — sits in the signal path
//            'shunt'    — hangs off the path down to ground
//            'rail'     — lives up on the +9V rail
//            'feedback' — arcs from stage output back to input
// knobs: normalized 0..1 values; min/max/unit only for display.
// ============================================================

export const FAMILIES = [
  {
    id: "dirt",
    name: "BOOST & DIRT",
    color: "#f4703a",
    blurb: "Make the wave taller until something says no. How boost becomes crunch becomes chaos.",
  },
  {
    id: "dynamics",
    name: "DYNAMICS",
    color: "#ffd166",
    blurb: "Circuits that ride your volume knob for you — evening out picking, stretching sustain.",
  },
  {
    id: "filter",
    name: "FILTER & EQ",
    color: "#a8d35f",
    blurb: "Nothing new is created — frequencies are carved away or crowned. Sculpture, not paint.",
  },
  {
    id: "modulation",
    name: "MODULATION",
    color: "#7fb4ff",
    blurb: "A slow invisible hand (the LFO) turns some knob for you, over and over, forever.",
  },
  {
    id: "time",
    name: "TIME & SPACE",
    color: "#5ad4c8",
    blurb: "Store the signal, replay it late. Echoes, rooms, and everything between.",
  },
  {
    id: "pitch",
    name: "PITCH",
    color: "#e07be0",
    blurb: "Folding the wave itself so new notes appear that you never played.",
  },
];

export const PEDALS = [
  // ==========================================================
  // DIRT
  // ==========================================================
  {
    id: "boost",
    family: "dirt",
    name: "SPARKPLUG BOOST",
    tagline: "same wave, just more of it",
    color: "#e8a13c",
    theory:
      "Your pickups produce a tiny wiggling voltage — around a tenth of a volt. A boost simply makes that wiggle taller without changing its shape. It's the atom every dirt pedal is built from, and the honest baseline for everything else on the wall: first learn what louder-but-clean looks like, then learn what breaks.",
    tips: [
      "Watch the OUT scope while turning BOOST — the wave grows but keeps its exact shape. That's the definition of 'clean'.",
      "Real players use boosts to shove the NEXT amp past clean. Louder in = dirtier out, somewhere downstream.",
    ],
    knobs: [
      { id: "boost", label: "Boost", min: 1, max: 12, value: 0.5, unit: "×" },
      { id: "level", label: "Level", min: 0, max: 100, value: 0.8, unit: "%" },
    ],
    stages: [
      {
        id: "input",
        name: "Input Gate",
        now:
          "Honestly? It sounds exactly the same — and that's the achievement. The capacitor passed your guitar's wiggle through while blocking any stray steady voltage, and the resistor pinned the wire to a calm reference point so the wiggle has a fixed centre to swing around. Every pedal you'll ever build starts with this handshake.",
        slots: [
          {
            id: "c_in", part: "cap", value: "100 nF", wire: "series",
            role: "The doorman. Guitar signal is AC (a wiggle), so it sails through the gap between the plates; any DC voltage lurking on the cable is stopped cold.",
          },
          {
            id: "r_bias", part: "resistor", value: "1 MΩ", wire: "rail",
            role: "Holds the input wire at a steady resting voltage, so the incoming wiggle swings around a known centre instead of floating anywhere it likes.",
          },
        ],
      },
      {
        id: "amp",
        name: "Gain Stage",
        now:
          "Now it's louder — but look at the scope: the wave is taller, not different. Amplification multiplies every point of the wave by the same number, so no new harmonics appear and the tone doesn't change. The feedback pot decides the multiplier: the op-amp wants to amplify 100,000×, and the feedback loop politely holds it down to the gain you dialed.",
        slots: [
          {
            id: "u1", part: "opamp", value: "TL072", wire: "series",
            role: "The muscle. It compares its two inputs and amplifies the difference enormously — raw, unusable power until feedback tames it.",
          },
          {
            id: "r_gain", part: "pot", value: "100 kΩ", wire: "feedback",
            role: "Feeds a slice of the output back to the input. The size of that slice sets the exact gain: small slice, big boost. This loop IS the Boost knob.",
          },
        ],
      },
      {
        id: "output",
        name: "Output",
        now:
          "Build complete — a bigger, faithful copy of your guitar. The big electrolytic cap couples the boosted wiggle out while keeping the amp's internal DC to itself, and the volume pot divides the result down to taste. Stomp the footswitch to A/B it: same tone, more shove.",
        slots: [
          {
            id: "c_out", part: "ecap", value: "10 µF", wire: "series",
            role: "Exit doorman. Big enough to pass every audible frequency, it hands only the wiggle to the output jack.",
          },
          {
            id: "r_vol", part: "pot", value: "50 kΩ", wire: "shunt",
            role: "A divider to ground: the wiper taps off as much or as little of the boosted signal as you want to send out.",
          },
        ],
      },
    ],
  },

  {
    id: "overdrive",
    family: "dirt",
    name: "GREEN SCREAMER",
    tagline: "the polite push",
    color: "#3aa06a",
    theory:
      "Overdrive is controlled disappointment: amplify the wave hard, then let two diodes quietly refuse to pass the loudest parts. Because the diodes sit inside the amplifier's feedback loop, they round the peaks off gently instead of chopping them — soft clipping. Rounded peaks mean warm, tube-flavoured harmonics and a natural squish when you dig in. This is the deep build: every part's card tells you what the electricity is physically doing inside it, why that exact value was chosen, and what would break without it.",
    tips: [
      "Click any placed part — on the board or in the bin — to reopen its full story: the ⚡ electricity section, why its exact value, and what breaks without it.",
      "Set the source to TEST TONE and watch the CLIP stage scope while raising DRIVE — the sine's shoulders visibly squash.",
      "Play softly and the diodes barely conduct (nearly clean); pick hard and they bite. That touch response is why players love overdrive.",
      "Turn DRIVE to zero and the gain equation reads 1 + 0/12k = 1× — momentarily a very expensive buffer. All the dirt lives in that ratio.",
    ],
    knobs: [
      { id: "drive", label: "Drive", min: 0, max: 100, value: 0.55, unit: "%" },
      { id: "tone", label: "Tone", min: 500, max: 5200, value: 0.5, unit: "Hz", log: true },
      { id: "level", label: "Level", min: 0, max: 100, value: 0.7, unit: "%" },
    ],
    stages: [
      {
        id: "buffer",
        name: "Buffer",
        now:
          "No audible change — and that's the achievement. Four parts just solved three invisible problems: the cap let the wiggle in while refusing DC, the divider built a 4.5 V perch so a one-way battery can carry a two-way wave, and the transistor now re-issues the wiggle with the battery's muscle behind it, developing its copy across the emitter resistor. Same sound, two hundred times the current available — the delicate pickup signal has a bodyguard.",
        slots: [
          {
            id: "c_in", part: "cap", value: "47 nF", wire: "series",
            role: "The doorman. The guitar's wiggle crosses; any steady DC voltage is stopped cold.",
            deep: {
              electricity: [
                "Inside are two metal plates a hair apart, <b>never touching</b> — no electron ever passes through this part. When your string swings the guitar side negative, electrons pile onto the near plate, and their electric field shoves electrons OFF the far plate into the circuit beyond. Swing back, and they are pulled the other way. The wiggle is relayed across the gap by pure push-and-pull, like pressing one end of a seesaw.",
                "A steady (DC) voltage only gets one shove: it fills the plates once, the field balances, and current stops dead. That is the whole trick — a changing voltage keeps the far plate dancing forever; a constant one is ignored after the first instant. AC crosses, DC does not.",
                "It also works as a level-shifter: the circuit side of this cap sits at 4.5 V (courtesy of the bias divider next door), so your guitar's wiggle gets re-centred on that perch. Same wiggle, new sea level.",
              ],
              diagram: "cap-relay",
              numbersLabel: "why 47 nF?",
              numbers: "With the bias resistors it forms a high-pass filter: f = 1/(2πRC) ≈ 1/(2π × 255 kΩ × 47 nF) ≈ 13 Hz. Low E on a guitar is 82 Hz — five times higher — so no note is touched, but sub-audio junk (cable thumps, plug-in pops) is refused at the door.",
              without: "The divider's 4.5 V would flow backwards out of the pedal, through your cable, into your pickups — a steady current through coils that were never meant to carry one. A loud POP on plugging in, then hum, and the transistor's resting point dragged around by whatever guitar you connect.",
            },
          },
          {
            id: "r_bias", part: "resistor", value: "2× 510 kΩ", wire: "rail",
            role: "Two equal resistors from +9 V to ground; the point between them holds the input at a calm 4.5 V — man-made sea level for the wave.",
            deep: {
              electricity: [
                "A 9 V battery only pushes one way: from 9 V down toward 0 V. But an audio wave needs to swing DOWN as well as UP. The trick is to build a fake zero in the middle: chain two equal resistors from + to −, and a slow, steady trickle of electrons flows through them. Halfway along, exactly half the push has been spent — that point sits at <b>4.5 V</b>.",
                "Tie the transistor's base there and the guitar wiggle now swings around 4.5 V — up to 4.6, down to 4.4 — with headroom in both directions. Every battery pedal ever made hides one of these dividers; it is the answer to 'how does a one-way supply carry a two-way wave?'",
              ],
              diagram: "divider-half",
              numbersLabel: "why 510 kΩ, twice?",
              numbers: "Equal values put the perch exactly halfway: 9 × 510/(510+510) = 4.5 V. And they are huge on purpose: I = V/R = 9 V / 1.02 MΩ ≈ 9 millionths of an amp trickling day and night, so the battery lasts months — and the input stays feather-light to your pickups (they see roughly 255 kΩ).",
              without: "The base would idle at 0 V, and a transistor needs its base about 0.6 V above its emitter to conduct at all. Only wave-tips taller than 0.6 V would sneak through — a broken, crackling gate instead of a copy.",
            },
          },
          {
            id: "q_buf", part: "transistor", value: "2N3904", wire: "series",
            role: "Wired as an 'emitter follower': the output copies the input's shape exactly — but backed by two hundred times more current.",
            deep: {
              electricity: [
                "Three silicon layers, three legs: collector (tied to +9 V), base (your signal), emitter (the output). The base–emitter junction behaves like a diode: the moment the base sits ~0.6 V above the emitter, current is allowed to pour from collector to emitter. Below that, the tap is shut.",
                "The mechanism: the transistor conducts exactly hard enough to hold its emitter 0.6 V below its base. If your signal lifts the base by 10 mV, the emitter gets dragged up 10 mV to keep the gap — the output <b>follows</b> the input, millivolt for millivolt.",
                "The magic is WHERE the current comes from. The wave at the emitter is pushed by electrons flowing from the 9 V rail through the collector — the battery's muscle, not the guitar's. Your pickups only supply the whisper that operates the tap: for every 1 electron of base current, about 200 ride through from collector to emitter. Same voltage wave out; two hundred times the current available to push it.",
              ],
              diagram: "follower",
              numbersLabel: "why a 2N3904?",
              numbers: "Its current gain (β) is about 200: the load ahead feels 200× lighter to your guitar. The input looks like ~2 MΩ (β × the 10 kΩ emitter resistor) — feather-light — while the output can drive the hungry clipping stage without sagging.",
              without: "Your pickups — thin coils with real internal resistance — would have to feed the clipping stage themselves, and they would sag under the load: treble dulls first, attack goes mushy, volume drops. The distortion downstream would be chewing on a starved, blunted signal. Buffers are why a good pedal 'feels' fast under your fingers.",
            },
          },
          {
            id: "r_e", part: "resistor", value: "10 kΩ", wire: "shunt",
            role: "The follower's current has to flow through something — and current through this resistor is what CREATES the output voltage (V = I × R).",
            deep: {
              electricity: [
                "The transistor meters out current; this resistor turns that current back into a voltage the next stage can read. Ohm's law does the work: whatever current the transistor lets through must cross these 10,000 ohms on its way to ground, and crossing them develops a voltage — more current, more voltage. The wave on this stage's scope literally lives <b>across this resistor</b>.",
                "It is also a built-in governor. If the transistor conducts too hard, the extra current raises the voltage here, which lifts the emitter, which narrows the 0.6 V base–emitter gap, which throttles the transistor back down. Any drift corrects itself — negative feedback in one humble part.",
              ],
              diagram: "ir-drop",
              numbersLabel: "why 10 kΩ?",
              numbers: "Base rests at 4.5 V, emitter 0.6 V below it: 3.9 V. So the standing current is I = V/R = 3.9 V / 10 kΩ ≈ 0.4 mA — a comfortable idle with room to swing both ways without the tap ever slamming fully shut (that shut-off is its own ugly distortion).",
              without: "An open circuit at the emitter: no path, no current, no voltage. A follower without its emitter resistor is not a weaker circuit — it is not a circuit.",
            },
          },
        ],
      },
      {
        id: "clip",
        name: "Soft Clip",
        now:
          "There it is — the growl. The op-amp chases its feedback sample with monstrous raw gain, and the 500k-over-12k divider forces it to swing up to ~40× your signal just to catch up. But the moment a wave-tip crosses ±0.6 V, the diodes open a shortcut in the loop: gain collapses to 1× for that tip only, and the peak is rounded, not chopped. Quiet middles amplified, loud tips surrendered — soft clipping. Round corners = mellow extra harmonics = warmth, not buzz.",
        slots: [
          {
            id: "u1", part: "opamp", value: "JRC4558", wire: "series",
            role: "The muscle: it multiplies the disagreement between its two inputs by ~100,000 and pours output current to erase it.",
            deep: {
              electricity: [
                "Inside this chip, about twenty transistors do one job as a team: compare pin (+) — your signal — against pin (−) — a sample of the output fed back through the resistors — and shove the output in whichever direction shrinks the disagreement. Its raw gain is ~100,000×: absurd, and never used directly.",
                "That absurd gain makes it a <b>servo chasing an error to zero</b>. If (+) rises a hair above (−), the output surges until the feedback sample catches up; the two pins never disagree by more than microvolts. The op-amp is not 'set to 40×' — it is endlessly chasing, and the resistor network decides how far it must run to catch up.",
                "The output pin is two transistors taking turns connecting it toward +9 V or toward ground, sourcing or sinking current as the chase demands. The 4558 is slightly slow and dark by op-amp standards — and that laziness is audible: it is half the reason this circuit's fizz stays smooth.",
              ],
              diagram: "servo",
              numbersLabel: "why a 4558?",
              numbers: "Open-loop gain ≈ 100,000×, reined by feedback to between 1× (Drive at zero) and ~40× (Drive maxed). It also cannot swing past its 9 V supply — but the diodes act at ±0.6 V, long before that ceiling ever matters.",
              without: "No engine. The diodes only bend what the op-amp amplifies — a 100 mV guitar signal never reaches their 0.6 V threshold on its own. You would have a wire with delusions; the Drive knob would turn nothing.",
            },
          },
          {
            id: "r_g", part: "resistor", value: "12 kΩ", wire: "shunt",
            role: "The measuring stick: with the Drive pot it divides the output down before the op-amp's (−) pin gets to see it — and that ratio IS the gain.",
            deep: {
              electricity: [
                "The Drive pot and this resistor hang on the output as a voltage divider: output → 500 kΩ → this 12 kΩ → ground, with the op-amp's (−) pin listening at the joint. Whatever the output does, the (−) pin only hears the divided-down fraction: 12k / (12k + drive).",
                "Now replay the op-amp's one rule — drive the output until (−) matches (+). If the (−) pin only receives a one-forty-first-sized sample, the output must swing <b>41× larger</b> than your signal before the sample catches up. Gain by stubbornness: the amount of amplification lives entirely in a ratio of two resistances; the op-amp just supplies the effort.",
              ],
              diagram: "ratio",
              numbersLabel: "why 12 kΩ?",
              numbers: "Gain = 1 + R_drive/R_g. Drive maxed: 1 + 500k/12k ≈ 43×. Drive at zero: 1 + 0/12k = 1× — dead clean. This one value rewrites the whole pedal: swap it for 4.7 kΩ and max gain becomes 107×, and the same box tips from overdrive toward distortion.",
              without: "With no path to ground, the (−) pin hears the output full-strength: a 1:1 sample. The op-amp catches up instantly at any size — gain locked at 1×, and every part downstream waits forever for a wave that never grows tall enough to bend.",
            },
          },
          {
            id: "d_pair", part: "diode", value: "2× 1N914", wire: "feedback",
            role: "Back-to-back across the feedback loop — invisible below 0.6 V, and above it they bleed the gain away exactly where the wave is loudest.",
            deep: {
              electricity: [
                "A diode is a one-way junction with a no-man's-land in the middle: a thin zone empty of charge carriers that blocks all flow. Forward voltage squeezes that zone thinner; at about 0.6 V it collapses and current floods through. Below the threshold, an open switch. Above it, a rush.",
                "Crucially the turn-on is not a cliff but a curve: every extra 60 millivolts of push multiplies the current tenfold. The diode eases from 'barely leaking' to 'wide open' over a small but real range — and that gentle exponential bend is, literally, the softness of soft clipping.",
                "Here the pair sits in parallel with the Drive pot. While the output stays within ±0.6 V of the (−) pin, they do not exist. The instant a wave-tip tries to exceed that, the diode opens a <b>shortcut around the pot</b> — the (−) pin suddenly gets a full-strength sample, the op-amp believes it has caught up, and gain collapses to ~1× for the top of that peak only. Middle of the wave: 40×. Tips: 1×. That selective surrender is the rounded shoulder on the scope.",
                "Two diodes, pointed opposite ways, because the wave swings both ways — each takes one half.",
              ],
              diagram: "knee",
              numbersLabel: "why 0.6 V matters",
              numbers: "0.6 V is the silicon junction's collapse point — physics of the crystal, identical in every 1N914 ever made. It caps the output at roughly ±0.6–0.7 V no matter how hard you play; everything louder is folded into the shoulders. The 60 mV-per-tenfold curve is what keeps the fold gradual instead of sharp.",
              without: "The full 40× would apply to the entire wave: a huge, CLEAN boost, until the op-amp's own 9 V ceiling finally chops it — hard, like the Rodent next door. This pair of two-cent parts is the entire difference between 'more' and 'warm'.",
            },
          },
          {
            id: "r_drive", part: "pot", value: "500 kΩ", wire: "feedback",
            role: "THE DRIVE KNOB: a variable resistor in the feedback path. Its ratio against the 12 kΩ sets the gain, and the gain decides how much of each wave the diodes get to eat.",
            deep: {
              electricity: [
                "Inside the pot is a horseshoe-shaped track of carbon and a metal wiper you rotate along it. Turning the knob changes how much carbon the feedback current must cross — physically lengthening or shortening the resistive path. No switches, no magic: the knob literally moves a contact along a resistor.",
                "More resistance shrinks the (−) pin's sample of the output, so the op-amp must swing harder to catch up: gain rises. And rising gain has a second, musical consequence — the wave now crosses the diodes' 0.6 V line <b>earlier in each cycle</b>, so more of every wave gets folded. This knob really chooses what fraction of each cycle the diodes own.",
              ],
              diagram: "drive-fraction",
              numbersLabel: "why 500 kΩ?",
              numbers: "It sweeps the gain from 1× to ~43×. At 43×, even a gently-picked 15 mV becomes 0.65 V — past the threshold, so everything clips. At low drive only your hardest pick attacks poke over the line — which is why the pedal cleans up when you play softly.",
              without: "Below 0.6 V the op-amp would have NO feedback path at all and slam at its full 100,000× until the diodes catch it: everything becomes a near-square buzz. (Some fuzz circuits do exactly this on purpose. This pedal is politer.)",
            },
          },
        ],
      },
      {
        id: "tone",
        name: "Tone",
        now:
          "Smoother now. Clipping manufactures brand-new high harmonics — that's physics, sharp corners contain high frequencies — and some of them are fizzy trash. This resistor–capacitor pair is a low-pass filter: highs above the knob's corner frequency drain away through the cap to ground, and only the keepers continue. TONE decides where 'too high' begins.",
        slots: [
          {
            id: "r_tone", part: "pot", value: "20 kΩ", wire: "series",
            role: "One half of an RC low-pass: it stands between the signal and the draining cap, deciding how hard it is for highs to escape.",
            deep: {
              electricity: [
                "This resistor and the cap after it run a race against time. Every change in signal voltage must push charge <b>through this resistor</b> to fill or empty the capacitor's plates on the other side — and that filling takes time: roughly R × C seconds.",
                "A slow, low-frequency swing gives the cap plenty of time to fill, so the junction between R and C follows the signal faithfully: lows pass untouched. A fast, high-frequency flutter reverses before the cap ever fills — the flutter gets averaged away into the cap instead of continuing down the line. The resistor is what makes the cap 'too slow to follow' the highs.",
                "The knob slides the wiper, changing R, changing the filling time — moving the line between slow-enough-to-survive and fast-enough-to-vanish.",
              ],
              diagram: "rc-corner",
              numbersLabel: "why 20 kΩ?",
              numbers: "Corner frequency f = 1/(2πRC). Wiper near max (≈14.5 kΩ against 22 nF): f ≈ 500 Hz — dark and woolly. Wiper near min (≈1.4 kΩ): f ≈ 5.2 kHz — the whole guitar range breathes. The TONE knob is nothing but this arithmetic with a handle on it.",
              without: "The cap would hang on the signal with nothing limiting the current into it except the op-amp stage's tiny output resistance — pushing the corner far above hearing. No filter at all: every last splinter of clipping fizz, mainlined to your amp.",
            },
          },
          {
            id: "c_tone", part: "cap", value: "22 nF", wire: "shunt",
            role: "The drain. Hanging off the path down to ground, it swallows fast wiggles and ignores slow ones.",
            deep: {
              electricity: [
                "The same two-plates-and-a-gap as the input cap — but pointed sideways. Instead of standing IN the signal's way (pass AC, block DC), it hangs OFF the signal line down to ground, offering wiggles an exit.",
                "For a slow wave, the plates fill early in each swing and then refuse more charge: no current flows to ground, and the low frequency continues down the path untouched. A fast wave never gives the plates time to fill — charge sloshes in and out continuously, and that sloshing IS a current, flowing to ground, <b>carrying the treble with it</b>.",
                "So a capacitor's opposition to flow is not fixed like a resistor's; it falls as frequency rises. One part, two faces: to bass it is a wall, to fizz it is an open drain.",
              ],
              diagram: "reactance",
              numbersLabel: "why 22 nF?",
              numbers: "A cap's 'resistance' (reactance) is X = 1/(2πfC). For 22 nF: at 100 Hz ≈ 72 kΩ — barely leaks. At 5 kHz ≈ 1.4 kΩ — a firehose to ground. That fifty-fold slide across the guitar's range is the entire tone control.",
              without: "No exit to ground, no filter — the resistor before it becomes a plain series resistor doing nothing audible. Every harmonic the clipping stage manufactured — the warm, the fizzy, the ugly — arrives at your amp democratically.",
            },
          },
        ],
      },
      {
        id: "level",
        name: "Level",
        now:
          "Build complete. One habit of this circuit is worth knowing: the bass is filtered down BEFORE clipping, so low notes stay tight instead of farting out — that's the famous 'mid-hump' character. Stomp the bypass to compare, then try picking soft/hard to feel the diodes respond to your hands.",
        slots: [
          {
            id: "r_vol", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "A voltage divider to ground: the whole signal falls across the track, and the wiper taps off exactly as much as you want to keep.",
            deep: {
              electricity: [
                "The full clipped-and-filtered wave is connected across this pot's entire carbon track, top to ground. Electrons flowing through the track lose voltage steadily along its length — like water pressure dropping along a long thin hose. At the top: everything. At the bottom: zero. Every point between: some exact fraction.",
                "The wiper is a sliding contact that taps the track wherever you set it. It does not throttle or absorb the signal — it simply <b>chooses an address</b> along the pressure drop and hands whatever voltage lives there to the output jack. Turning to zero does not block the wave; it walks the tap down to ground, where the signal has already spent itself.",
              ],
              diagram: "pot-divider",
              numbersLabel: "why 100 kΩ?",
              numbers: "High enough that the tone stage barely feels the load; low enough that your cable's capacitance cannot team up with it to dull the top end. Real volume pots also use a logarithmic taper — your ear hears loudness in ratios, not steps, so the resistance is laid out unevenly on purpose to make equal turns sound like equal changes.",
              without: "The pedal's full roar — a wave the diodes froze at ±0.6 V and the stage gain re-inflated — hits your amp at maximum, always. Ask the neighbours how they feel about circuit topology.",
            },
          },
        ],
      },
    ],
  },

  {
    id: "distortion",
    family: "dirt",
    name: "RODENT",
    tagline: "flat-top fury",
    color: "#d94f36",
    theory:
      "Distortion is overdrive with the manners removed. Massive gain first, then diodes wired straight from the signal to ground — outside any feedback loop — so everything past their threshold is simply beheaded. Flat-topped waves are nearly square, and square waves scream with strong odd harmonics. Where overdrive rounds, distortion chops.",
    tips: [
      "Compare the CLIP stage scope here with the Green Screamer's — flat guillotined tops versus rounded shoulders. That visual difference IS the sound difference.",
      "FILTER after heavy clipping is essential: try it fully open and hear why every distortion pedal ships with one.",
    ],
    knobs: [
      { id: "dist", label: "Distortion", min: 0, max: 100, value: 0.6, unit: "%" },
      { id: "filter", label: "Filter", min: 500, max: 6000, value: 0.45, unit: "Hz", log: true },
      { id: "level", label: "Volume", min: 0, max: 100, value: 0.65, unit: "%" },
    ],
    stages: [
      {
        id: "gain",
        name: "Gain Monster",
        now:
          "Already filthy — and we haven't placed a single clipping diode. At this much gain the op-amp runs out of ceiling: it cannot swing above its own 9 V supply, so the wave flattens against the power rails. Lesson one of distortion: push ANY amplifier past its supply and it clips whether you asked or not.",
        slots: [
          {
            id: "u1", part: "opamp", value: "LM308", wire: "series",
            role: "An op-amp asked to amplify up to ~100× on a 9 V battery. It will hit its head on the ceiling, and that's intentional.",
          },
          {
            id: "r_dist", part: "pot", value: "100 kΩ", wire: "feedback",
            role: "The DISTORTION knob: shrinks the feedback slice so the gain balloons, driving the wave into the supply rails.",
          },
        ],
      },
      {
        id: "clip",
        name: "Hard Clip",
        now:
          "Now the true guillotine. These diodes connect the signal directly to ground — no feedback loop softening the blow — so any voltage beyond roughly ±0.35 V is dumped instantly. The scope shows flat tops with sharp corners: a near-square wave, ringing with aggressive odd harmonics. That corner sharpness is the difference between 'crunch' and 'saw'.",
        slots: [
          {
            id: "d1", part: "diode", value: "1N4148 ↑", wire: "shunt",
            role: "Clips the positive half: the moment the wave exceeds the threshold, it shorts the excess straight to ground.",
          },
          {
            id: "d2", part: "diode", value: "1N4148 ↓", wire: "shunt",
            role: "Mirror twin for the negative half — flipped polarity, same beheading.",
          },
        ],
      },
      {
        id: "filter",
        name: "Filter",
        now:
          "Relief. Square-ish waves carry harmonics far above anything musical — ice-pick territory. This RC low-pass drains them off, and the FILTER knob chooses how dark the aftermath is. Fun fact: on the original rodent this knob is wired backwards, confusing guitarists since 1978.",
        slots: [
          {
            id: "r_f", part: "resistor", value: "1.5 kΩ", wire: "series",
            role: "The R of the RC low-pass guarding the exit.",
          },
          {
            id: "c_f", part: "cap", value: "10 nF", wire: "shunt",
            role: "The C — an easy exit to ground for the harshest of the new harmonics.",
          },
        ],
      },
      {
        id: "out",
        name: "Volume",
        now:
          "Build complete. Flick between this and bypass: the clipped wave doesn't just sound dirtier, it sounds LOUDER at the same peak height, because squared-off waves carry more average energy. Your ears read energy, not peaks.",
        slots: [
          {
            id: "r_vol", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "Final output divider — from whisper to war.",
          },
        ],
      },
    ],
  },

  {
    id: "fuzz",
    family: "dirt",
    name: "HAIRBALL FUZZ",
    tagline: "sixties chaos in a can",
    color: "#b33a2f",
    theory:
      "Fuzz is the oldest and rudest dirt: two transistors amplifying each other with almost nothing holding them back. Germanium transistors start conducting at just 0.3 V, the pair overloads instantly, and the wave comes out closer to a square than a sine. Sputtery, wooly, gloriously uncivilised — the sound of Satisfaction and the Summer of Love.",
    tips: [
      "Fuzz reacts to your guitar's volume knob like no other pedal — back it off and the fuzz cleans up. Simulate it: lower the source, or pick the quiet PLUCK source.",
      "Watch the Q2 scope: the wave isn't just squared, it's lopsided. That asymmetry is a germanium fingerprint.",
    ],
    knobs: [
      { id: "fuzz", label: "Fuzz", min: 0, max: 100, value: 0.7, unit: "%" },
      { id: "level", label: "Volume", min: 0, max: 100, value: 0.6, unit: "%" },
    ],
    stages: [
      {
        id: "q1",
        name: "First Transistor",
        now:
          "Listen closely — it's already leaning. A single germanium transistor amplifies the signal, but with a threshold of only 0.3 V and sloppy vintage manners, it favours one half of the wave over the other. The scope shows the wave going lopsided: asymmetry means even harmonics are creeping in, the first hair on the note.",
        slots: [
          {
            id: "q1", part: "transistor", value: "AC128 (Ge)", wire: "series",
            role: "A 1960s germanium transistor: turns on at a whisper (0.3 V), amplifies unevenly, and drifts with the weather. Terrible engineering, immortal tone.",
          },
          {
            id: "r_b1", part: "resistor", value: "33 kΩ", wire: "rail",
            role: "Bias resistor: props the transistor at its operating point — deliberately balanced right on the edge of misbehaving.",
          },
        ],
      },
      {
        id: "q2",
        name: "The Snowball",
        now:
          "Full fuzz. The second transistor multiplies the first's already-dirty output, the total gain snowballs past what a 9 V battery can express, and the wave slams flat against both supply rails — very nearly a square wave. The feedback resistor loops a little of Q2's output back to bias Q1, locking the pair in a self-balancing wrestle. That fizzy, gated sputter as notes die is the transistors falling off the edge they're biased on.",
        slots: [
          {
            id: "q2", part: "transistor", value: "AC128 (Ge)", wire: "series",
            role: "Round two. Multiplies the mess from Q1 until the battery itself becomes the limit.",
          },
          {
            id: "r_fb", part: "resistor", value: "100 kΩ", wire: "feedback",
            role: "Feedback bias: lets the two transistors hold each other upright — the famous self-stabilising Fuzz Face trick.",
          },
        ],
      },
      {
        id: "out",
        name: "Fuzz Pot",
        now:
          "Build complete. The FUZZ pot controls how much of Q2's fury reaches the output. Sixty years on, players still argue about which ancient transistors fuzz best — because with a circuit this simple, every part's personality is audible.",
        slots: [
          {
            id: "r_fuzz", part: "pot", value: "1 kΩ", wire: "shunt",
            role: "Taps off anywhere from a growl to the full snowball.",
          },
          {
            id: "c_out", part: "cap", value: "10 nF", wire: "series",
            role: "Couples the chaos out, keeping the transistors' DC bias private.",
          },
        ],
      },
    ],
  },

  // ==========================================================
  // DYNAMICS
  // ==========================================================
  {
    id: "comp",
    family: "dynamics",
    name: "IRON HAND",
    tagline: "your picking, ironed flat",
    color: "#e9b83c",
    theory:
      "A compressor is an automatic volume knob with superhuman reflexes. One half of the circuit measures how loud you are right now; the other half is an amplifier whose gain that measurement remote-controls — hit hard and it ducks, let a note die and it swells the gain to carry it. The result: even picking, endless sustain, the 'squish' of country and funk.",
    tips: [
      "Use the PLUCK source and watch the OUT scope: the attack spike shrinks and the tail holds up — the envelope is being ironed.",
      "Slow ATTACK lets the pick's first millisecond through before the clamp — that 'spank' is the classic chicken-pickin' sound.",
    ],
    knobs: [
      { id: "sustain", label: "Sustain", min: 0, max: 100, value: 0.55, unit: "%" },
      { id: "attack", label: "Attack", min: 1, max: 60, value: 0.3, unit: "ms" },
      { id: "level", label: "Level", min: 0, max: 100, value: 0.7, unit: "%" },
    ],
    stages: [
      {
        id: "env",
        name: "Envelope Ear",
        now:
          "Nothing changed on the scope — because this stage doesn't touch the audio at all. It eavesdrops. The diode folds the wave to one side and the reservoir cap smooths it into a single slow voltage that simply means 'this loud, right now'. Every compressor, auto-wah and noise gate begins with this little ear.",
        slots: [
          {
            id: "d_env", part: "envdet", value: "1N60 + cap", wire: "shunt",
            role: "Rectifier + reservoir: folds the wiggle one-way and fills a small tank whose level tracks your playing intensity.",
          },
          {
            id: "c_env", part: "ecap", value: "4.7 µF", wire: "shunt",
            role: "The tank itself. Bigger cap = slower emptying = the circuit remembers loudness longer.",
          },
        ],
      },
      {
        id: "ota",
        name: "Volume Robot",
        now:
          "Now the ear grabs the wheel. The OTA is an amplifier with a remote-control pin, and the envelope voltage is plugged straight into it: play hard, gain drops instantly; note fades, gain climbs to prop it up. Watch the scope — attack spikes flatten, tails inflate. Nothing is clipped and no harmonics are added; only the outline of your volume is being redrawn.",
        slots: [
          {
            id: "u_ota", part: "ota", value: "CA3080", wire: "series", chipText: "CA3080",
            role: "The remote-controlled amplifier. Its gain pin obeys the envelope: loud in, quiet gain — the see-saw that flattens dynamics.",
          },
          {
            id: "r_att", part: "pot", value: "500 kΩ", wire: "feedback",
            role: "ATTACK: how fast the robot reacts. Slower reaction lets the pick's transient sneak through before the squeeze.",
          },
        ],
      },
      {
        id: "makeup",
        name: "Make-up Gain",
        now:
          "Build complete. Squashing peaks costs overall volume, so the last stage buys it back — 'make-up gain'. Side effect worth knowing: raising the floor also raises hiss, which is why heavy compression always breathes a little.",
        slots: [
          {
            id: "r_lvl", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "LEVEL: restores the loudness the squeeze took away.",
          },
        ],
      },
    ],
  },

  // ==========================================================
  // FILTER & EQ
  // ==========================================================
  {
    id: "wah",
    family: "filter",
    name: "WEEPER WAH",
    tagline: "the talking filter",
    color: "#8fbf4d",
    theory:
      "A wah is a resonant peak that you drag across the frequency range with your foot. The magic part is an inductor–capacitor 'tank' that rings at one frequency like a struck wine glass; the treadle moves that ring point. Sweep a peak through a note's harmonics and your ear hears the one thing filters can say: a vowel — 'oo…AH'.",
    tips: [
      "Rock the PEDAL knob slowly with the RIFF playing — listen for the vowel change 'oo → ah' as the peak crosses the harmonics.",
      "Park it! A wah left half-open is a classic trick: one resonant honk that makes solos cut like a horn.",
    ],
    knobs: [
      { id: "pedal", label: "Pedal", min: 350, max: 2100, value: 0.5, unit: "Hz", log: true },
      { id: "reso", label: "Resonance", min: 1, max: 12, value: 0.5, unit: "Q" },
    ],
    stages: [
      {
        id: "drive",
        name: "Input Drive",
        now:
          "A small clean push — nothing dramatic, but necessary: the resonant tank ahead is power-hungry, and driven weakly it would ring feebly. Wah pedals whisper this lesson: filters are only as vocal as the signal feeding them.",
        slots: [
          {
            id: "c_in", part: "cap", value: "10 nF", wire: "series",
            role: "Couples the guitar into the filter, DC stays out.",
          },
          {
            id: "q1", part: "transistor", value: "2N3904", wire: "series",
            role: "Gain to feed the tank with authority — the ringing needs something worth ringing about.",
          },
        ],
      },
      {
        id: "tank",
        name: "Resonant Tank",
        now:
          "Hear that honk? The inductor and capacitor are trading energy back and forth — magnetic field to electric field and back — and that trade has a natural rhythm: one resonant frequency, boosted sharply above everything else. Right now the peak is parked, so you've built a fixed 'half-open wah'. It's a wine glass that only sings one note… until we add the foot.",
        slots: [
          {
            id: "l1", part: "inductor", value: "500 mH", wire: "shunt",
            role: "The famous wah inductor — stores energy magnetically. Guitarists trade vintage 'halo' inductors like relics, and this is the part they mean.",
          },
          {
            id: "c_res", part: "cap", value: "10 nF", wire: "shunt",
            role: "The inductor's dance partner: stores energy electrically. Their swap rate sets the resonant frequency.",
          },
        ],
      },
      {
        id: "rock",
        name: "Rocker Pot",
        now:
          "Build complete — now it talks. The treadle pot changes how much feedback reaches the tank, which drags the resonant peak anywhere from 350 Hz to 2 kHz. As the peak sweeps across your note's harmonics, each one blooms and fades in turn, and your ear — hardwired for speech — hears 'wah'. The PEDAL knob is your foot; RESONANCE is how pointed the vowel is.",
        slots: [
          {
            id: "r_pedal", part: "pot", value: "100 kΩ", wire: "feedback",
            role: "The treadle. Wired into the feedback path so rocking your foot slides the resonant peak up and down the neck of the sound.",
          },
          {
            id: "r_q", part: "resistor", value: "33 kΩ", wire: "shunt",
            role: "Damping: sets how sharply the tank rings — the width of the vowel.",
          },
        ],
      },
    ],
  },

  {
    id: "eq",
    family: "filter",
    name: "TONE LATHE",
    tagline: "carve, don't create",
    color: "#7fae3f",
    theory:
      "An equalizer is three or more volume knobs, each in charge of one slice of the spectrum. Capacitors make it possible: they pass highs easily and lows grudgingly, so pairing them with pots lets each band be boosted or drained independently. EQ adds no new harmonics — it can only re-balance what your strings already made. Sculpture, not paint.",
    tips: [
      "Scoop the mids (MID down, BASS and TREBLE up) — instant 80s metal. Now reverse it: mids forward is how solos cut through a band.",
      "Compare with the Rodent: EQ changes the wave's balance, clipping invents new content. Two different verbs.",
    ],
    knobs: [
      { id: "bass", label: "Bass", min: -15, max: 15, value: 0.5, unit: "dB" },
      { id: "mid", label: "Mid", min: -15, max: 15, value: 0.5, unit: "dB" },
      { id: "treble", label: "Treble", min: -15, max: 15, value: 0.5, unit: "dB" },
    ],
    stages: [
      {
        id: "bass",
        name: "Bass Shelf",
        now:
          "The low shelf is live: everything below about 150 Hz now obeys the BASS knob. The capacitor is chosen big enough that only the slowest wiggles interact with it — turn the knob and the wave's whole foundation tilts, thump to mud and back, while mids and highs pass untouched.",
        slots: [
          {
            id: "c_b", part: "ecap", value: "1 µF", wire: "shunt",
            role: "A big cap that only bothers with slow (low) wiggles — it defines where 'bass' begins.",
          },
          {
            id: "r_b", part: "pot", value: "50 kΩ", wire: "series",
            role: "The BASS knob: boosts or drains whatever the big cap has singled out.",
          },
        ],
      },
      {
        id: "mid",
        name: "Mid Bell",
        now:
          "A bell curve centred near 800 Hz — the room where guitars talk. Scoop it and the sound turns huge but distant (the metal trick); push it and every note pokes through a band mix. If a mix ever swallowed your solo, this knob is the one that was set wrong.",
        slots: [
          {
            id: "c_m", part: "cap", value: "47 nF", wire: "shunt",
            role: "Mid-sized cap: with its resistor it singles out the middle of the spectrum for the bell.",
          },
          {
            id: "r_m", part: "pot", value: "50 kΩ", wire: "series",
            role: "The MID knob: raises or sinks the bell.",
          },
        ],
      },
      {
        id: "treble",
        name: "Treble Shelf",
        now:
          "Build complete. The top shelf governs everything above ~3 kHz: pick attack, string zing, and unfortunately also hiss and fizz — 'air' and 'ice-pick' are the same knob in different moods. Three bands, three RC pairs, one lesson: an EQ is just volume knobs with a frequency address.",
        slots: [
          {
            id: "c_t", part: "cap", value: "4.7 nF", wire: "shunt",
            role: "A small cap that only fast (high) wiggles can cross — it defines where 'treble' begins.",
          },
          {
            id: "r_t", part: "pot", value: "50 kΩ", wire: "series",
            role: "The TREBLE knob: sparkle or smooth.",
          },
        ],
      },
    ],
  },

  // ==========================================================
  // MODULATION
  // ==========================================================
  {
    id: "trem",
    family: "modulation",
    name: "HEARTBEAT TREM",
    tagline: "volume, breathing",
    color: "#6ea8ff",
    theory:
      "Tremolo is the simplest modulation there is: volume turned up and down rhythmically, a few times a second. An LFO — a wave too slow to hear — does the turning, and an optocoupler does the touching, blinking an LED at a light-sensitive resistor so the volume follows the blink. Get this pedal and you understand every modulation effect: they're all an LFO turning some knob for you.",
    tips: [
      "Watch the VALVE stage scope: the waveform's height breathes at exactly the RATE you dialed.",
      "Pedantry with a purpose: tremolo = volume wobble, vibrato = pitch wobble. Fender labelled them backwards on their amps in the 50s and the confusion never died.",
    ],
    knobs: [
      { id: "rate", label: "Rate", min: 0.5, max: 12, value: 0.4, unit: "Hz", log: true },
      { id: "depth", label: "Depth", min: 0, max: 100, value: 0.75, unit: "%" },
    ],
    stages: [
      {
        id: "lfo",
        name: "The Slow Hand",
        now:
          "Total silence from this stage — as designed. You've built an oscillator swinging at a few hertz, far below hearing (your ear gives up around 20 Hz). It's a hand waving in the dark: patient, rhythmic, and holding absolutely nothing. Yet. Every 'movement' effect on the wall hides one of these.",
        slots: [
          {
            id: "u_lfo", part: "lfo", value: "0.5–12 Hz", wire: "rail", chipText: "LFO",
            role: "The metronome: generates a smooth slow wave that will steer the effect. Never heard, always felt.",
          },
          {
            id: "r_rate", part: "pot", value: "1 MΩ", wire: "rail",
            role: "RATE: how fast the invisible hand waves.",
          },
        ],
      },
      {
        id: "valve",
        name: "Light Valve",
        now:
          "Now it breathes. Inside the optocoupler the LFO blinks an LED at a light-sensitive resistor; more light, less resistance, more signal through — so your volume rises and falls in perfect time with the blink. The scope shows the wave's envelope pulsing. No clipping, no filtering: pure, periodic loudness. That throb under Gimme Shelter? This.",
        slots: [
          {
            id: "u_opto", part: "opto", value: "VTL5C3", wire: "series", chipText: "VTL5C3",
            role: "LED + light-dependent resistor sealed in the dark: the LFO's blinking becomes a hands-free volume control.",
          },
          {
            id: "r_depth", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "DEPTH: blends between untouched signal and fully-chopped — from gentle sway to helicopter.",
          },
        ],
      },
      {
        id: "out",
        name: "Output",
        now:
          "Build complete. Try RATE slow with DEPTH high for seasick surf, or RATE fast with DEPTH low for shimmer. One more secret: choppy square-wave tremolo at high rate is half a step from ring modulation — volume wobble fast enough becomes a new pitch.",
        slots: [
          {
            id: "c_out", part: "cap", value: "100 nF", wire: "series",
            role: "Couples the breathing signal out to the jack.",
          },
        ],
      },
    ],
  },

  {
    id: "phaser",
    family: "modulation",
    name: "ORBITER",
    tagline: "notches on the move",
    color: "#5f95f5",
    theory:
      "A phaser builds moving holes in your sound. All-pass filters shift the timing of some frequencies relative to others — inaudible by itself — until the shifted copy is mixed back with the original: any frequency now half-a-cycle out of step cancels itself and leaves a notch. An LFO slides those notches endlessly up and down: the swoosh of Breathe and Eruption.",
    tips: [
      "Place everything up to the phase ladder and listen — almost nothing! The lesson: your ear is deaf to phase until mixing makes it audible.",
      "Slow RATE + full DEPTH = tidal sweep. Fast RATE turns it into a warbling rotary-speaker cousin.",
    ],
    knobs: [
      { id: "rate", label: "Rate", min: 0.1, max: 6, value: 0.35, unit: "Hz", log: true },
      { id: "depth", label: "Depth", min: 0, max: 100, value: 0.7, unit: "%" },
    ],
    stages: [
      {
        id: "lfo",
        name: "The Slow Hand",
        now:
          "Silent, as every LFO stage is. This one's job will be to slide filter frequencies rather than volume — same invisible hand, different knob in its grip.",
        slots: [
          {
            id: "u_lfo", part: "lfo", value: "0.1–6 Hz", wire: "rail", chipText: "LFO",
            role: "The sweep generator: a slow wave that will drag the phase stages up and down the spectrum.",
          },
          {
            id: "r_rate", part: "pot", value: "500 kΩ", wire: "rail",
            role: "RATE: from tide (0.1 Hz) to wobble (6 Hz).",
          },
        ],
      },
      {
        id: "stages",
        name: "Phase Ladder",
        now:
          "Four all-pass filters are now shifting your signal's phase — and you can barely hear a thing. Not broken: proof. All-pass filters delay each frequency by a different amount without touching loudness, and human ears simply don't register absolute phase. The wave on the scope even looks subtly different. The trap is set; it springs at the mixer.",
        slots: [
          {
            id: "u_ap1", part: "opamp", value: "AP stage 1–2", wire: "series",
            role: "Two all-pass sections: each rotates the phase of frequencies around its centre point, loudness untouched.",
          },
          {
            id: "u_ap2", part: "opamp", value: "AP stage 3–4", wire: "series",
            role: "Two more sections. Four total ⇒ enough rotation for two full cancellation notches once mixing happens.",
          },
          {
            id: "c_ap", part: "cap", value: "4× 47 nF", wire: "shunt",
            role: "One cap per stage sets each section's centre frequency — the rungs of the ladder the LFO will slide.",
          },
        ],
      },
      {
        id: "mix",
        name: "Recombine",
        now:
          "Build complete — and NOW you hear it. Mixing the phase-shifted copy with the dry original makes any frequency that arrives half-a-cycle late cancel itself: two notches carved into the spectrum. The LFO slides them up and down, and a moving notch is something your ear tracks instantly. Nothing was ever removed or added — the signal was made to disagree with itself.",
        slots: [
          {
            id: "r_mix1", part: "resistor", value: "22 kΩ", wire: "series",
            role: "Delivers the shifted copy to the summing point at equal strength — equal levels give the deepest cancellation.",
          },
          {
            id: "r_mix2", part: "resistor", value: "22 kΩ", wire: "feedback",
            role: "Carries the dry signal around the ladder to the same summing point: the collision that creates the notches.",
          },
        ],
      },
    ],
  },

  {
    id: "chorus",
    family: "modulation",
    name: "DOUBLE VISION",
    tagline: "two guitars, one string",
    color: "#4f86e8",
    modeSwitch: { label: "mode", a: "CHORUS", b: "VIBRATO" },
    theory:
      "Chorus fakes a second guitarist. A bucket-brigade chip delays a copy of your signal by ~16 ms; an LFO gently speeds and slows that delay, which nudges the copy's pitch sharp and flat; mixed with the dry signal, you get two performances that never quite agree — the shimmer of every 80s ballad. Skip the dry mix and the same circuit is a vibrato.",
    tips: [
      "Flip the mode switch to VIBRATO: dry signal gone, and the 'shimmer' collapses into honest pitch-wobble. Chorus = vibrato + yourself.",
      "Slow-ish RATE with moderate DEPTH is 'Come As You Are'; crank DEPTH until it's seasick tape-warble.",
    ],
    knobs: [
      { id: "rate", label: "Rate", min: 0.15, max: 5, value: 0.4, unit: "Hz", log: true },
      { id: "depth", label: "Depth", min: 0, max: 100, value: 0.6, unit: "%" },
    ],
    stages: [
      {
        id: "bbd",
        name: "Bucket Brigade",
        now:
          "You've delayed yourself by 16 milliseconds — and can barely tell. A chain of 1,024 tiny capacitor buckets is handing your signal along at clock speed, and 16 ms is too quick for the ear to separate into an echo; at most it's a faint thickening. A copy standing by, waiting for a reason to matter.",
        slots: [
          {
            id: "u_bbd", part: "bbd", value: "MN3007", wire: "series", chipText: "MN3007",
            role: "1,024 buckets in a row: each clock tick, every bucket pours into the next. Signal in one end, the recent past out the other.",
          },
          {
            id: "c_clk", part: "cap", value: "clock 100 pF", wire: "rail",
            role: "Sets the bucket-passing tempo. This clock IS the delay time — remember that for the next stage.",
          },
        ],
      },
      {
        id: "lfo",
        name: "The Wobble",
        now:
          "Now the copy won't hold still. The LFO leans on the bucket clock, so the delay drifts between roughly 12 and 20 ms — and here's the beautiful physics: while the delay is stretching, the wave comes out slower ⇒ pitch drops; while it's shrinking, pitch rises. A moving delay is a pitch bend. Since you're hearing mostly the wet copy right now, this is literally VIBRATO.",
        slots: [
          {
            id: "u_lfo", part: "lfo", value: "0.15–5 Hz", wire: "rail", chipText: "LFO",
            role: "Leans rhythmically on the bucket clock — the hand that stretches and squeezes time itself.",
          },
          {
            id: "r_rate", part: "pot", value: "250 kΩ", wire: "rail",
            role: "RATE: how fast the pitch leans sharp and flat.",
          },
          {
            id: "r_depth", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "DEPTH: how far the delay (and so the pitch) drifts each cycle.",
          },
        ],
      },
      {
        id: "mix",
        name: "The Shimmer",
        now:
          "Build complete. Adding the steady dry signal back beside the drifting copy creates two guitarists who can't quite sync — their tiny disagreements beat and swirl, and your brain reads 'ensemble'. That's the whole trick: chorus is you, plus a slightly drunk clone. Flip to VIBRATO mode to fire the clone and hear the wobble naked again.",
        slots: [
          {
            id: "r_mix", part: "resistor", value: "10 kΩ", wire: "series",
            role: "The wet copy's seat at the summing table.",
          },
          {
            id: "r_dry", part: "resistor", value: "10 kΩ", wire: "feedback",
            role: "Carries the untouched dry signal around the buckets to the mixer — the 'you' in the duet.",
          },
        ],
      },
    ],
  },

  {
    id: "flanger",
    family: "modulation",
    name: "JETSTREAM",
    tagline: "comb the sky",
    color: "#4676cf",
    theory:
      "Flanging is chorus's intense sibling: the delayed copy arrives just 1–8 ms late — so close that mixing it with the dry signal carves a whole comb of evenly-spaced notches into the spectrum. Sweep the delay and the comb's teeth slide: the jet-engine whoosh. Add regeneration (feeding output back through the delay) and the comb turns metallic. Named for a thumb pressed on a tape reel's flange in the 60s.",
    tips: [
      "REGEN is the personality knob: low = soft whoosh, high = resonant sci-fi whistle on the edge of howling.",
      "Compare with Double Vision at similar settings — same circuit family, but 4 ms versus 16 ms of delay is the entire difference between 'jet' and 'ensemble'.",
    ],
    knobs: [
      { id: "rate", label: "Rate", min: 0.08, max: 4, value: 0.3, unit: "Hz", log: true },
      { id: "depth", label: "Depth", min: 0, max: 100, value: 0.7, unit: "%" },
      { id: "regen", label: "Regen", min: 0, max: 90, value: 0.55, unit: "%" },
    ],
    stages: [
      {
        id: "bbd",
        name: "Short Buckets",
        now:
          "A copy of your signal now trails you by about 4 milliseconds — sound crossing a small room. Alone it's indistinguishable from the original; the ear can't file it as an echo or even a thickening. But 4 ms is precisely the range where, once mixed, wave peaks and troughs will collide across the whole audible spectrum. Loaded spring.",
        slots: [
          {
            id: "u_bbd", part: "bbd", value: "SAD1024", wire: "series", chipText: "SAD1024",
            role: "The bucket chain again, clocked fast so the copy lags a mere 1–8 ms.",
          },
          {
            id: "c_clk", part: "cap", value: "clock 47 pF", wire: "rail",
            role: "A smaller clock cap than the chorus used — faster ticks, shorter lag. Same chip, different neighbourhood.",
          },
        ],
      },
      {
        id: "lfo",
        name: "The Sweep",
        now:
          "The lag is now gliding between 1 and 8 ms. On its own that's a queasy micro-vibrato — pitch leaning as time stretches, exactly like the chorus taught you, just subtler. The interesting part is armed and waiting at the mixer.",
        slots: [
          {
            id: "u_lfo", part: "lfo", value: "0.08–4 Hz", wire: "rail", chipText: "LFO",
            role: "Slides the bucket clock so the comb — once it exists — will crawl up and down the spectrum.",
          },
          {
            id: "r_rate", part: "pot", value: "500 kΩ", wire: "rail",
            role: "RATE: glacial tape-sweep to fast warble.",
          },
        ],
      },
      {
        id: "regen",
        name: "Regen & Mix",
        now:
          "Build complete — jet engine acquired. Dry plus 4-ms copy = a comb of notches at every frequency where the two arrive half-a-cycle apart; the LFO drags the comb, and dozens of moving notches read as 'whoosh'. REGEN feeds the output back through the buckets so each pass deepens the comb's teeth into resonant peaks — push it and the flange starts to whistle like it's alive.",
        slots: [
          {
            id: "r_mix", part: "resistor", value: "10 kΩ", wire: "series",
            role: "Mixes wet and dry at equal strength — maximum tooth depth for the comb.",
          },
          {
            id: "r_regen", part: "pot", value: "50 kΩ", wire: "feedback",
            role: "REGEN: recycles output back into the buckets. Every extra lap sharpens the comb toward a howl.",
          },
        ],
      },
    ],
  },

  // ==========================================================
  // TIME & SPACE
  // ==========================================================
  {
    id: "delay",
    family: "time",
    name: "BUCKET ECHO",
    tagline: "now, again, again…",
    color: "#43bdb1",
    theory:
      "Push the delay past ~50 ms and the ear stops hearing 'thickening' and starts hearing 'again': an echo. A delay pedal stores your signal and replays it later; a feedback path re-records the replay for repeat after repeat; and a filter in that loop steals a little treble every lap, so echoes fade into the dark the way real ones do.",
    tips: [
      "Use PLUCK and set TIME long — count the repeats and hear each one arrive darker. That's the loop filter eating treble, lap after lap.",
      "Crank REPEATS toward max and the loop feeds itself faster than it decays: self-oscillation. Every delay pedal hides this spaceship — find it.",
    ],
    knobs: [
      { id: "time", label: "Time", min: 60, max: 900, value: 0.5, unit: "ms", log: true },
      { id: "repeats", label: "Repeats", min: 0, max: 95, value: 0.45, unit: "%" },
      { id: "mix", label: "Mix", min: 0, max: 100, value: 0.5, unit: "%" },
    ],
    stages: [
      {
        id: "chip",
        name: "Echo Chip",
        now:
          "One clean echo. The chip records your signal into memory and replays it 60–900 ms later — past the ~50 ms threshold where the brain files a copy as a separate event. A single repeat at short time is 'slapback': the fifties rockabilly trick, one polite 'again'.",
        slots: [
          {
            id: "u_dly", part: "chip", value: "PT2399", wire: "series", chipText: "PT2399",
            role: "The echo engine: signal goes into memory, waits, comes back out. TIME sets the wait.",
          },
          {
            id: "r_time", part: "pot", value: "50 kΩ", wire: "rail",
            role: "TIME: how far into the past the replay reaches. Nudge it while playing — analog-style pitch smears as the wait changes.",
          },
        ],
      },
      {
        id: "fb",
        name: "Feedback Loop",
        now:
          "Now the echo echoes. A slice of the delayed output is wired back into the chip's input, so the repeat gets re-recorded and returns again, and again — each pass multiplied by less than one, so the series dies away geometrically. Turn REPEATS past the break-even point and it grows instead: runaway self-oscillation, the delay playing itself.",
        slots: [
          {
            id: "r_fb", part: "pot", value: "50 kΩ", wire: "feedback",
            role: "REPEATS: the fraction of each echo sent around for another lap. Below 1× = decay; at 1× = forever; above = liftoff.",
          },
        ],
      },
      {
        id: "tone",
        name: "Tape Darken",
        now:
          "Listen to the repeats age. This capacitor sits inside the feedback loop, so every lap shaves off a little more treble — repeat three is duller than repeat one, exactly like tape echo heads wearing the signal down. This darkening is why echoes sit politely behind your playing instead of fighting it.",
        slots: [
          {
            id: "c_dark", part: "cap", value: "15 nF", wire: "shunt",
            role: "The aging agent: one gentle treble haircut per lap around the loop.",
          },
        ],
      },
      {
        id: "mix",
        name: "Mix",
        now:
          "Build complete. MIX balances 'now' against 'again' — low for a hint of room, half for rhythmic bounce, high for ambient wash where the echoes matter more than the notes. Time travel, sold separately, batteries included.",
        slots: [
          {
            id: "r_mix", part: "pot", value: "50 kΩ", wire: "shunt",
            role: "The dry/wet balance at the output jack.",
          },
        ],
      },
    ],
  },

  {
    id: "reverb",
    family: "time",
    name: "TIN CATHEDRAL",
    tagline: "a room in a box",
    color: "#3aa89d",
    theory:
      "Reverb is a thousand echoes standing too close together to count. A real room reflects sound off every surface, each reflection spawning more, until they smear into a dying wash. The spring tank fakes it mechanically: shake springs at one end, listen at the other, and the waves ricochet along the coils for seconds. Surf music's secret ingredient is literally seasick springs.",
    tips: [
      "PLUCK a single note with MIX high and long DECAY — hear the wash bloom after the note, not beside it like delay's discrete repeats.",
      "Kick the (virtual) amp: real spring tanks crash like thunder when bumped. Sadly not simulated. Yet.",
    ],
    knobs: [
      { id: "decay", label: "Decay", min: 0.4, max: 5, value: 0.5, unit: "s" },
      { id: "mix", label: "Mix", min: 0, max: 100, value: 0.5, unit: "%" },
    ],
    stages: [
      {
        id: "tank",
        name: "Spring Tank",
        now:
          "Full splash — you're hearing almost pure room. The driver coil shakes the springs with your signal; the waves ripple down the coils, bounce off the far end, ripple back, collide, and multiply into thousands of overlapping micro-echoes. By the time the pickup coil collects them, they've smeared into that unmistakable metallic bloom. A cathedral, if the cathedral were 40 cm of bedspring.",
        slots: [
          {
            id: "t_in", part: "xformer", value: "driver coil", wire: "series",
            role: "Converts your electrical signal into physical shaking at the springs' near end — an anti-pickup.",
          },
          {
            id: "spr", part: "tank", value: "3-spring pan", wire: "series",
            role: "The room itself: waves ricochet along the springs for seconds, breeding reflections at every pass.",
          },
          {
            id: "t_out", part: "xformer", value: "pickup coil", wire: "series",
            role: "Listens at the far end and turns the springs' shimmering back into voltage.",
          },
        ],
      },
      {
        id: "recover",
        name: "Recovery Amp",
        now:
          "Louder, fuller splash. What comes off the pickup coil is faint — most of the energy died in the metal — so a recovery amp lifts the wash back to signal level. Every spring amp ever made has this stage; springs give atmosphere away for free but charge you in volume.",
        slots: [
          {
            id: "u_rec", part: "opamp", value: "TL072", wire: "series",
            role: "Rebuilds the faint spring signal into something the mixer can use.",
          },
        ],
      },
      {
        id: "mix",
        name: "Dwell & Mix",
        now:
          "Build complete. Dry is your guitar standing in the room; wet is the room answering. Low MIX puts you in a garage, high MIX in a canyon at midnight. DECAY damps the springs — short for surf spank, long for gothic doom. Notice reverb and delay are the same idea at different densities: countable 'agains' versus an uncountable wash.",
        slots: [
          {
            id: "r_mix", part: "pot", value: "50 kΩ", wire: "shunt",
            role: "How much of the room you let into the photograph.",
          },
        ],
      },
    ],
  },

  // ==========================================================
  // PITCH
  // ==========================================================
  {
    id: "octave",
    family: "pitch",
    name: "MIRROR FUZZ",
    tagline: "the note above appears",
    color: "#cf5fcf",
    theory:
      "The cheapest pitch-shifter ever invented needs no memory and no math — just a mirror. A transformer hands you the signal and its upside-down twin; two diodes each keep only their copy's positive half; summed, the wave's bottom half is folded up on top. A wave that used to repeat once per cycle now repeats twice: double frequency, one octave up. Hendrix's Purple Haze solo is this trick.",
    tips: [
      "Play high on the (virtual) neck — the fold is cleanest on pure high notes; low chords smear into ring-mod clang (also fun).",
      "Watch the FOLD stage scope with the TEST TONE: one hump becomes two per cycle. You can literally see the octave.",
    ],
    knobs: [
      { id: "fuzz", label: "Fuzz", min: 0, max: 100, value: 0.6, unit: "%" },
      { id: "level", label: "Level", min: 0, max: 100, value: 0.7, unit: "%" },
    ],
    stages: [
      {
        id: "split",
        name: "Mirror Maker",
        now:
          "Nothing strange to hear yet — the transformer is just doing its quiet party trick: its centre-tapped output winding hands over two copies of your signal, one right-side-up and one flipped upside-down, perfectly in step. Two mirrored twins walking toward a pair of one-way doors.",
        slots: [
          {
            id: "t1", part: "xformer", value: "42TM018", wire: "series",
            role: "The mirror: one winding in, a centre-tapped winding out — the wave and its inverted twin, delivered simultaneously.",
          },
        ],
      },
      {
        id: "fold",
        name: "The Fold",
        now:
          "There's the shimmer — an octave UP, conjured with two diodes. Each diode passes only the positive half of its copy: the original's positive half, plus the flipped twin's positive half (which was the original's negative half, upturned). Sum them and the wave is fully folded — every trough now a peak. Twice the repeats per second = twice the frequency = the note above the note you played.",
        slots: [
          {
            id: "d1", part: "diode", value: "1N34A (Ge)", wire: "shunt",
            role: "One-way door for the right-side-up twin: positive halves only.",
          },
          {
            id: "d2", part: "diode", value: "1N34A (Ge)", wire: "shunt",
            role: "One-way door for the upside-down twin — its 'positive halves' are the original's troughs, now flipped skyward.",
          },
        ],
      },
      {
        id: "fuzzout",
        name: "Fuzz & Level",
        now:
          "Build complete. Rectified waves are thin and buzzy on their own, so a fuzz stage thickens the fold into something rude enough to gig with. The octave rings clearest with pure notes — high frets, neck pickup, tone rolled off — because the fold doubles EVERY frequency present, and chords fold into beautiful chaos.",
        slots: [
          {
            id: "q1", part: "transistor", value: "BC108", wire: "series",
            role: "Fuzzes the folded wave so the new octave has meat on its bones.",
          },
          {
            id: "r_vol", part: "pot", value: "100 kΩ", wire: "shunt",
            role: "LEVEL: from ghostly overtone to full mirror-world.",
          },
        ],
      },
    ],
  },
];

export const pedalById = (id) => PEDALS.find((p) => p.id === id);
export const familyById = (id) => FAMILIES.find((f) => f.id === id);
export const partCount = (pedal) =>
  pedal.stages.reduce((n, s) => n + s.slots.length, 0);
