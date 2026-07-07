# Pedal Lab

Two browser-based, dependency-free labs for learning how guitar pedals
work, deployed together as one static site:

- **`/` — Green Screamer 3D · Circuit Lab.** An interactive 3D tool built
  around one pedal, the Green Screamer soft-clipping overdrive. Take it
  off the bookshelf, play it, dismantle it down to bare copper, and
  rebuild it component by component while the real circuit comes alive
  in Web Audio. Component placement and copper routing follow the actual
  simplified netlist; five gold test points feed a phosphor oscilloscope;
  part dossiers and the PEDAL BASICS book teach the theory. All 3D models
  are procedural Three.js primitives — no downloaded assets.
- **`/classic/` — the original Stompbox Lab.** A multi-pedal workbench:
  pick a pedal off the wall, place its parts on a virtual board in signal
  order, and hear each stage drop into the live audio as you build it,
  with probeable oscilloscopes at every stage. Includes a live-input mode
  that runs your own guitar through the pedal you're building.

Both save progress to `localStorage`. No electronics background needed,
no soldering, nothing to install.

## Running it

Zero dependencies, no build step:

```
node serve.mjs
```

Then open http://localhost:5247 (the 3D lab) or
http://localhost:5247/classic/ (the classic workbench).

## Hosting & deploys

The site is hosted on AWS as plain static files: a private S3 bucket
served through CloudFront (HTTPS, which the live-input feature needs on
a non-localhost origin). Every push to `main` triggers
[.github/workflows/deploy.yml](.github/workflows/deploy.yml), which
assumes an AWS role via GitHub OIDC (no stored keys), syncs the site to
S3 and invalidates the CloudFront cache. A CloudFront viewer-request
function resolves directory URLs like `/classic/` to their
`index.html`.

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

## Code layout

The 3D lab lives at the repo root (it began life as the sibling
`green-screamer-3d` repo and was folded in here to deploy):

| File | Responsibility |
|---|---|
| [index.html](index.html) | Shell / overlay scaffold |
| [serve.mjs](serve.mjs) | Dependency-free static server for both apps |
| [js/main.js](js/main.js) | State machine (shelf/bench/build), persistence |
| [js/content.js](js/content.js) | All content + the board netlist (pads, traces, jumpers, test points) |
| [js/models.js](js/models.js) | Procedural low-poly meshes: board, enclosure, shelf, bench props |
| [js/scene.js](js/scene.js) | Renderer, orbit cam, dismantle/assemble/inspection animations |
| [js/audio.js](js/audio.js) | Web Audio circuit, safety chain, DI, amp sim |
| [js/scope.js](js/scope.js) | Phosphor oscilloscope |
| [js/ui.js](js/ui.js) | Overlay: tray, build nav, dossiers, settings, basics book |
| [js/diagrams.js](js/diagrams.js) | Animated SVG electricity diagrams |
| [vendor/three.module.js](vendor/three.module.js) | Three.js r160 (vendored) |

The classic lab is fully self-contained under
[classic/](classic/) with the same structure it always had
(`classic/index.html`, `classic/js/`, `classic/css/`). The two apps
share no code — same audio ideas, independent implementations.

## Playing your own guitar through it

Both labs can run a real instrument through the circuit (`DI IN` in the
3D lab's source switch, `live` in the classic one), opening your audio
input raw — echo cancellation, noise suppression and auto gain disabled,
because browser voice processing eats a guitar signal alive. The device
is released when you stop the transport; there is no hot mic at rest.

- **Wear headphones** — speakers feed straight back into your pickups.
- Live input needs a secure origin: `http://localhost` or the deployed
  HTTPS site both qualify.
- For lowest latency, prefer Chrome/Edge with a class-compliant audio
  interface.
