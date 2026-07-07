# Green Screamer 3D — Circuit Lab

An interactive **3D educational tool** for understanding how guitar pedals
work, built around one pedal: the Green Screamer, a soft-clipping overdrive.
Take it off the bookshelf, dismantle it, and rebuild it component by
component while the real circuit comes alive in Web Audio.

The original 2D multi-pedal workbench this project grew out of lives on
as [Whittaker555/stompbox-lab](https://github.com/Whittaker555/stompbox-lab),
deployed alongside this app at `/classic/` on the same site.

## Running it

Zero dependencies, no build step:

```
node serve.mjs
```

Then open http://localhost:5247 (Chrome/Edge/Firefox, desktop recommended).

## The flow

- **The shelf** — the pedal sits on a bookshelf next to a reference book.
  Click the pedal to take it down to the workbench.
- **The bench** — play the assembled pedal: drag its knobs in 3D, stomp the
  footswitch for true bypass.
- **Dismantle** — the pedal flips over, the bottom plate unscrews, the
  board slides out, every part lifts off, and you're
  left with bare copper. Rebuild it in signal order, one component at a
  time, with **STEP FORWARD / STEP BACK** (or click the highlighted tray
  card). Each stage crossfades into the audio path the moment its last part
  lands — and back out if you step backwards past it.
- **Assemble** — board into the shell, plate on, screws in, LED on.
- Progress, knob positions and settings **save to localStorage**
  automatically; the intro offers to resume where you left off.

## The board is real

Component placement and copper routing follow the actual simplified
netlist: bias resistors stand rail-to-rail, the feedback network routes
under the DIP-8 and around the chip, and where two nets genuinely must
cross on a single-sided board, silkscreened jumper wires (J1, J2) hop one
over the other — the honest vintage solution. Animated current markers
ride the live traces, including a separate flock on the feedback loop.

## Instruments

- **Probing** — five gold test points (TP1–TP5) on the main signal path.
  Click one (or a probe chip in the scope panel) and the phosphor
  oscilloscope taps that point. With the test tone playing, TP3 shows the
  clip stage's peaks stopping at ~0.6 V — the diode threshold the dossiers
  teach.
- **Sources** — test tone (C3 sine), a Karplus–Strong pluck, a looping
  riff, **DI IN** (your own instrument via `getUserMedia`, browser
  processing disabled), or mute.
- **Amp sim** — an optional speaker-cab EQ on the monitor path (settings),
  because a raw pedal into full-range speakers sounds harsher than into a
  guitar amp.

## Audio safety

All tunable or removable in **settings**:

- a brick-wall limiter before the speakers,
- an auto-cut watchdog that mutes fast if the output runs away
  (threshold adjustable), with one-click restore,
- master volume and DI input trim.

## Learning

- **Part dossiers** — click any part (board or tray): its job, what the
  electricity is physically doing (animated diagrams), why its exact
  value, and what breaks without it.
- **PEDAL BASICS** — the book on the shelf: voltage & current, dividers,
  filter circuits (what low-pass and high-pass actually look like),
  buffers & impedance, op-amp feedback, and clipping — each chapter
  cross-referenced to where the idea appears on this board.

More pedals will join the shelf later; the placard is already up.

## Hosting & deploys

The site is hosted on AWS as plain static files: a private S3 bucket
served through CloudFront (HTTPS, which the DI-input feature needs on a
non-localhost origin). Every push to `main` triggers
[.github/workflows/deploy.yml](.github/workflows/deploy.yml), which
assumes an AWS role via GitHub OIDC (no stored keys), syncs the site to
S3 and invalidates the CloudFront cache. The pipeline never touches the
`classic/` prefix — that's owned by the stompbox-lab repo's own
pipeline, deploying into the same bucket with a role that can only
write under `classic/`.

All the infrastructure — bucket, distribution, the directory-index
viewer function, and both deploy roles — is described in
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

## Code layout

| File | Responsibility |
|---|---|
| [index.html](index.html) | Shell / overlay scaffold |
| [serve.mjs](serve.mjs) | Dependency-free static server |
| [js/main.js](js/main.js) | State machine (shelf/bench/build), persistence |
| [js/content.js](js/content.js) | All content + the board netlist (pads, traces, jumpers, test points) |
| [js/models.js](js/models.js) | Procedural low-poly meshes: board, enclosure, shelf, bench props |
| [js/scene.js](js/scene.js) | Renderer, orbit cam, dismantle/assemble/inspection animations |
| [js/audio.js](js/audio.js) | Web Audio circuit, safety chain, DI, amp sim |
| [js/scope.js](js/scope.js) | Phosphor oscilloscope |
| [js/ui.js](js/ui.js) | Overlay: tray, build nav, dossiers, settings, basics book |
| [js/diagrams.js](js/diagrams.js) | Animated SVG electricity diagrams |
| [vendor/three.module.js](vendor/three.module.js) | Three.js r160 (vendored) |

All 3D models are generated procedurally from Three.js primitives —
no downloaded assets, nothing to license.
