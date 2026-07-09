# The Deep Claw

A cosmic-horror claw machine game. Catch plushies. Notice something is wrong with them. Keep playing anyway.

## Play it

Open `src/index.html` in any browser. No build step, no server needed.

- **← / → arrows** (or on-screen buttons): move the claw — including while carrying a prize
- **Space** (or Drop button): drop and grab; press again while carrying to release
- **Enter** (or Insert 🪙 button): feed a token when the machine is spent
- The claw doesn't return by itself: carry your catch to the glowing chute and let go. It can slip the whole way.
- Works on a phone: tap-and-hold the on-screen buttons, no pinch-zoom or page scroll to fight with.

## Project layout

```
deep-claw/
├── README.md          ← you are here
├── DESIGN_DOC.md      ← plot, milestone roadmap, playtest history, design lessons
├── LORE.md            ← story bible (mechanic→meaning map, acts, endings) — feeds M6/M7
├── package.json
├── src/
│   ├── index.html     ← the game (current milestone: M7)
│   └── claw-core.js   ← shared physics constants & pure gameplay functions (incl. horror lines + janitor barks)
│   ├── audio-engine.js ← depth-phased procedural BGM bed + degrading gameplay SFX + janitor voice blips
│   ├── atmosphere-engine.js ← modular backdrop/eye/tentacle atmosphere controller
│   └── plot-engine.js  ← plot beats: milestone lines, timed horror interjections, janitor barks
├── tests/
│   └── validate.js    ← headless physics test suite (runs against claw-core.js)
└── archive/           ← superseded prototypes, kept for reference
```

`claw-core.js` is the single source of truth for physics constants and gameplay
math. The game and the test suite both import it, so a tuning change is
automatically covered by tests.

`index.html` now acts as an orchestrator that wires modules together. This keeps
core gameplay untouched while making it safer to evolve music, visual realism,
and narrative beats independently.

## Run the tests

```bash
npm install
npm test
```

Tests cover: jaw geometry (arms never cross, contact-stop is reachable for every
prize size), the full grab→carry→deposit cycle for every plush archetype,
Monte Carlo slip odds per carry, and the hidden depth / mutation / ambience
rules (thresholds, restraint bounds, floor).

## Current state (through M7)

Core claw mechanic complete and validated:
- Articulated two-arm claw driven by Matter.js; jaws stop closing on contact with the prize
- Deterministic pinch (aim is the skill), probabilistic slip during transport (shape × weight is the drama)
- Three plush archetypes: bear (~6% slip), bunny (~22%), octopus (~55%) — slip eased a notch at M7
- Prize hole in the bin floor; knocked-in prizes count too
- Manual carry: you steer the loaded claw yourself and release it over the chute
- Token economy: **5 tokens total, 3 tries each**; the octopus refunds a token (and sinks you ×2), so greed funds your own descent; running dry is the terminus
- Token art now mutates with hidden depth (HUD + Insert icon) as a subtle corruption cue
- Playable on a phone: responsive canvas, touch-friendly buttons, no accidental page zoom/scroll
- M4 started: a second mutation stage appears before the overt one, and a procedural ambient hum shifts with hidden depth
- M5.2 audio: discrete procedural SFX for every event (drop, grab, miss, slip, catch, token clatter, insert) that slowly turn wet and detuned as hidden depth rises — no audio files
- M6.1 narrative layer: the machine is now **The Deep Claw**; a persistent cabinet readout keeps the last line lit and, deep enough in, randomly flickers Lovecraftian lines that hold a beat then revert; a janitor interrupts in his own subtitle bar, typed out in a procedural synth "voice" — all asset-free (story bible in `LORE.md`)
- **M7 the ending**: running dry ends the game, branched on how deep you got — run dry before depth 14 and you **walk away** (safe, with a faint final unease); cross 14 and the eventual dead-stop is **the claw taking you** (deep). Depth only ever rises, so 14 is the point of no return.

And the game has started keeping score in a way it doesn't show you.
Play long enough and look closely at what comes out of the chute — first
a small wrongness (`budEye`, `tendril`, or `warp` on bears), then a clearer
second-stage corruption across all archetypes, then, deeper in, something
undeniable.

See `DESIGN_DOC.md` for the full roadmap and `LORE.md` for the story (next up: a janitor visual presence, and a wider mid-game beat pass).
