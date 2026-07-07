# Stompbox Lab

> **This branch is Design Study 01 — "ride the signal".**
> `index.html` is a reimagined single-pedal experience built around the
> Green Screamer: a scroll-driven tour where the page *is* the circuit.
> Each stage chapter carries a solder-free schematic strip and a parts
> bin — you place the parts in signal order, and a stage only enters the
> live audio once **you've built it and you're standing at or past it**
> (scroll back up and downstream stages drop out again). Input whisper →
> buffer → soft clip (live transfer curve) → tone (live spectrum) →
> level (A/B stomp) → a playground with the full built circuit and
> clickable probe points at every stage boundary. The other pedals are hidden
> until this direction is signed off; the original multi-pedal workbench
> is preserved unchanged at [`classic.html`](classic.html). The new UI
> lives in `css/experience.css` + `js/xp/`, and reuses the same audio
> engine, pedal content and diagrams as the classic lab.

A browser-based interactive lab for learning how guitar pedals work. Pick a
pedal off the wall, drop its parts onto a virtual circuit board one at a
time — in signal order — and hear each stage drop into the live audio as you
build it, while an oscilloscope shows the waveform at any point in the
circuit.

No electronics background required, no soldering, no dependencies to install.

## Running it

This is a static site served by a tiny zero-dependency Node server (no
build step, no `npm install`):

```
node serve.mjs
```

Then open http://localhost:5247.

## Hosting & deploys

The site is hosted on AWS as plain static files: a private S3 bucket
served through CloudFront (HTTPS, which the live-input feature needs on
a non-localhost origin). Every push to `main` triggers
[.github/workflows/deploy.yml](.github/workflows/deploy.yml), which
assumes an AWS role via GitHub OIDC (no stored keys), syncs the site to
S3 and invalidates the CloudFront cache.

All the infrastructure is described in
[infra/stack.yml](infra/stack.yml) and can be recreated with:

```
aws cloudformation deploy \
  --template-file infra/stack.yml \
  --stack-name pedal-lab \
  --capabilities CAPABILITY_NAMED_IAM \
  --region eu-west-2
```

The workflow reads four GitHub repo variables taken from the stack's
outputs: `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `S3_BUCKET` and
`CLOUDFRONT_DISTRIBUTION_ID`.

## How it works

- **Pedal wall (shelf view)** — browse pedals grouped by family (Boost &
  Dirt, Dynamics, Filter & EQ, Modulation, Time & Space, Pitch).
- **Workbench (bench view)** — click parts in the bin to place them on the
  board in the correct signal order. When all the parts in a stage are
  placed, that stage switches live into the signal path, its trace lights
  up on the board, and its scope becomes probeable. A stage stepper above
  the board tracks the build and opens per-stage briefings.
- **Part dossiers & stage briefings** — clicking any part (bin or board,
  placed or not) opens a tabbed modal: its job in this circuit, what the
  electricity is physically doing (with diagrams), why its exact value, and
  what breaks without it. The bench notes panel is split into a live
  **bench log** and a persistent **field guide** (theory, stage-by-stage
  reference, knobs, tips).
- **Audio engine** — built on the Web Audio API, driving a real signal chain
  (tone/pluck/riff sources) through whatever stages you've built so far, with
  a true-bypass footswitch to A/B against the dry signal.
- **Live input** — the fourth source, `live`, runs *your* guitar through the
  pedal you're building, so every stage scope shows your real signal
  mid-circuit. See "Playing your own guitar through it" below.
- **Oscilloscopes** — click any stage's scope to send it to the big display
  and see the waveform at that point in the circuit.
- Progress (which pedals you've fully built) is saved to `localStorage`.

## Playing your own guitar through it

Pick **live** in the source switch on the bench deck. The lab opens your
audio input (asking for mic permission the first time) and monitors it
through whatever stages you've built — probe any scope to watch your own
playing get clipped, filtered and echoed at each point in the circuit.

A control strip appears above the deck:

- **input device** — pick your audio interface / soundcard. The list
  refreshes on hot-plug, and if the active device is yanked mid-note the lab
  falls back to the system default automatically.
- **channel** — most interfaces put the guitar on input 1 of a stereo pair;
  choose `in 1`, `in 2`, or `l+r` (mono sum).
- **trim + level meter** — set input gain; the meter's rim lights red when
  you clip the input.
- **buffer** — `low lat` asks the browser for the smallest glitch-free
  hardware buffer; `stable` trades ~15–25 ms for crackle-free audio on busy
  machines. Switching rebuilds the audio graph in place.
- **round trip** — live estimate of input → processing → output latency
  (`≥` when the browser won't report input latency).
- **output** — pick the playback device, on browsers that support
  `AudioContext.setSinkId` (Chrome/Edge).

The input is opened raw: echo cancellation, noise suppression and auto gain
are all disabled — browser voice processing would otherwise eat a guitar
signal alive (echo cancellation literally subtracts the monitored output).
Stopping the transport releases the device entirely; there is no hot mic
at rest.

Practical notes:

- **Wear headphones.** Speakers feed straight back into your pickups.
- If your interface has **direct monitoring**, turn it down while playing
  through the lab, or you'll hear your dry signal doubled.
- Live input needs a **secure origin** — `http://localhost` is fine (the
  bundled server), but a plain-HTTP LAN address will not expose inputs.
- For lowest latency, prefer Chrome/Edge with a class-compliant audio
  interface, and keep the interface's own buffer small in its control panel.

## Code layout

| File | Responsibility |
|---|---|
| [index.html](index.html) | App shell / DOM scaffold |
| [serve.mjs](serve.mjs) | Dependency-free static file server |
| [js/main.js](js/main.js) | App state, shelf/bench views, placement flow, UI wiring |
| [js/ui.js](js/ui.js) | UI primitives: modal (native `<dialog>`) and tab strip |
| [js/modals.js](js/modals.js) | Content builders: part dossier, stage briefing, build-complete |
| [js/pedals.js](js/pedals.js) | Pedal content: families, stages, slots, roles, theory, knobs, tips |
| [js/catalog.js](js/catalog.js) | Shared part catalog (symbols, descriptions) referenced by slots |
| [js/audio.js](js/audio.js) | Web Audio engine — sources, stage DSP, bypass, knobs |
| [js/board.js](js/board.js) | SVG board rendering and signal-flow highlighting |
| [js/scope.js](js/scope.js) | Oscilloscope rendering, tapped off the audio engine |
| [js/diagrams.js](js/diagrams.js) | Inline diagrams used in the "deep dive" notes |
| [css/style.css](css/style.css) | All styling |

Pedal content (`pedals.js`) and DSP (`audio.js`) are kept separate but keyed
by the same pedal/stage ids, so adding a new pedal means adding an entry in
both places.
