# The Deep Claw

A cosmic-horror claw machine game. Catch plushies. Notice something is wrong with them. Keep playing anyway.

## Play it

Open `src/index.html` in any browser. No build step, no server needed.

- **← / → arrows** (or on-screen buttons): move the claw — including while carrying a prize
- **Space** (or Drop button): drop and grab; press again while carrying to release
- The claw doesn't return by itself: carry your catch to the glowing chute and let go. It can slip the whole way.

## Project layout

```
deep-claw/
├── README.md          ← you are here
├── DESIGN_DOC.md      ← plot, milestone roadmap, playtest history, design lessons
├── package.json
├── src/
│   ├── index.html     ← the game (current milestone: M2+M3)
│   └── claw-core.js   ← shared physics constants & pure gameplay functions
├── tests/
│   └── validate.js    ← headless physics test suite (runs against claw-core.js)
└── archive/           ← superseded prototypes, kept for reference
```

`claw-core.js` is the single source of truth for physics constants and gameplay
math. The game and the test suite both import it, so a tuning change is
automatically covered by tests.

## Run the tests

```bash
npm install
npm test
```

Tests cover: jaw geometry (arms never cross, contact-stop is reachable for every
prize size), the full grab→carry→deposit cycle for every plush archetype,
Monte Carlo slip odds per carry, and the hidden depth / mutation / ambience
rules (thresholds, restraint bounds, floor).

## Current state (Milestones 2 + 3)

Core claw mechanic complete and validated:
- Articulated two-arm claw driven by Matter.js; jaws stop closing on contact with the prize
- Deterministic pinch (aim is the skill), probabilistic slip during transport (shape × weight is the drama)
- Three plush archetypes: bear (~7% slip), bunny (~25%), octopus (~59%)
- Prize hole in the bin floor; knocked-in prizes count too

And the game has started keeping score in a way it doesn't show you.
Play long enough and look closely at what comes out of the chute.

See `DESIGN_DOC.md` for the full roadmap (M4: more mutation stages + sound → M6: branching endings).
