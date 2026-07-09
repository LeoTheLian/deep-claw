# The Deep Claw — Project Doc
*(working title — bikeshed later, not now)*

Last updated: 2026-07-08
Status: **M7 shipped — the game now ends. Running dry branches on how deep you got: walk away (safe) if you never crossed depth 14, or the claw takes you (deep) if you did. Story bible lives in `LORE.md`.**

### Implementation note (M7 — the ending: dead-stop, branched at depth 14)
The loop had no terminus: depth was uncapped and running dry (0 tries + 0 tokens) just printed "Out of tokens." That dead-stop is now the **ending**, branched on how far you fell — giving the descent a destination and making the octopus/greed loop finally *cost* something.
- **The arc.** Budget is bounded: **5 tokens total** (one pre-loaded freebie + `START_TOKENS: 4` stash), now **`TRIES_PER_TOKEN: 3`** (was 5). The only way past your budget is the octopus refund — and the octopus is ×2 depth. So restraint runs you dry shallow (**safe**); chasing the paying prize funds you past **depth 14 = `MUTATION_DEPTH_2`**, the point of no return (**deep**). Depth never decreases, so once you cross 14 the eventual dead-stop is always the deep ending.
- **Pure trigger.** `endingFor(state, clawState)` in `claw-core.js` returns `null` unless dead **and** idle (a claw mid-carry could still drop an octopus and refund), else `'safe'` below 14 / `'deep'` at ≥14. Locked by TEST I. `index.html` calls it each frame (`checkEnding`) and, once, runs the sequence; input is frozen via an `ended` flag.
- **Two endings** (`#ending` overlay, `runSafeEnding`/`runDeepEnding`). *Safe* — a calm "YOU WALK AWAY" card, the janitor's relieved `endSafe` line, then one last **wrong** line in the machine's glitch font (it followed you a little). *Deep* — "the claw takes you": the readout floods, black "water" rises over the stage, narration types out (*"The claw rises. Empty." → "Then the floor is above you." → "The jaws open over your head."*, reusing the janitor typewriter + `audio.blip`), the janitor's last `endDeep` line, then cut to black. Both offer a reload to play again.
- **Slip eased a notch** (catching is a touch more forgiving now that tries are scarcer): base `slipRate`s bear `.0002→.00014`, bunny `.0009→.00065`, octopus `.0015→.0011`. TEST C bands still hold (per-carry ≈ bear 5.5% / bunny 22% / octopus 55%).
- **Janitor.** His `dry` beat was replaced by `endSafe`/`endDeep`, fired from the ending (not `plot.update`); his subtitle bar is raised above the ending overlay so his last words show over it.

### Implementation note (M6.1 — narrative delivery layer: screen readout + janitor voice)

### Implementation note (M6.1 — narrative delivery layer: screen readout + janitor voice)
The lore existed only in `LORE.md`; nothing surfaced it in play. Added three things, all mechanics-first and asset-free, and **renamed the machine** in-fiction from the placeholder "Depth Charge Deluxe" to **"The Deep Claw"** (marquee + aria-label + docs).
- **Persistent cabinet readout.** The `#message` line was transient (printed, then wiped to blank after ~1.5s). It's now a fixed LCD-style panel with a small display controller (`screen.show`/`screen.flash`): the **last line always stays lit** (baseline persists; no auto-clear). `showMessage` keeps its call sites but the `ms` arg is now ignored.
- **Stage 2 / Stage 3 horror interjections.** New pure data in `claw-core.js` (`HORROR_LINES` + `pickHorrorLine(depth, rand)`): once depth ≥ `MUTATION_DEPTH` a Stage-2 pool applies, and ≥ `MUTATION_DEPTH_2` a darker Stage-3 pool. `plot-engine.js` gained a per-frame `tick()` scheduler that, **only while idle and deep enough**, flashes a line on the readout (glitch entrance, holds ≥5s so it's noticed, then reverts to baseline) at a randomized 13–27s cadence. Decoupled from threshold crossings on purpose — it never fires *because* depth changed, so hidden depth stays deniable (M2/M3 rule).
- **Janitor NPC with procedural text-voice — the plot driver.** New `#janitorBar` — a distinct serif subtitle bar (clearly a person, not the machine) that slides in over the stage and types out char-by-char, with a tiny per-glyph synth "voice" pluck (`audio.blip(depth)`, routed through the existing `sfxBus`, bounded depth-detune, honors the Sound toggle). He is deliberately **rare**: the script is **beat-keyed** (`JANITOR_BARKS` + `janitorBarkFor(beat, spoken)` in `claw-core.js`), one line per named turning point — `firstCatch`, `act2`, `firstPay` (the machine's first refund), `act3`, `dry` — fired once each, in play order, from `plot-engine.js` (act crossings + the dry decision moment drive from `update()`; first-catch/first-pay from `event()`). No time cooldown and no routine chatter; a `speak` queue plays coincident beats back-to-back. He carries the plot instead of narrating every catch.
- **Known gap (feeds M7):** the game still has **no ending** — depth is uncapped and the loop only terminates on the economic dead-stop (0 tries / 0 tokens). The janitor's `dry` line is currently his last word; the feed/smash/walk-away endings (`LORE.md` §5) hook here next.
- **Tests:** TEST G locks the horror pools/selector (depth gating, no pool overlap, determinism, purity); TEST H locks the beat-keyed janitor script (every expected beat resolves, once-only per beat, unknown beats are silent, purity). All prior tests (A–F) stay green — additive, no constants moved.

### Implementation note (M5.2 — procedural gameplay SFX)
The audio layer had only a *continuous* voice — the depth-phased drone/BGM bed. Every discrete moment (drop, grab, miss, slip, catch, refund, insert, running dry) was silent. Added short procedural one-shots for all of them, still with **no audio assets**.
- **Pure descriptors in `claw-core.js`** (`sfxProfile(name, depth)` + `SFX_NAMES`): a base table of clean arcade blips, plus a depth-driven corruption transform sharing `ambienceProfile`'s normalization (`t = depth / MUTATION_DEPTH_2`). As depth rises the *same* event sinks in pitch, detunes, wettens (a noise layer grows), darkens under a falling lowpass, and its tail smears — "chiptune degrading to organic." TEST F locks that this drift is monotonic and that the function is pure.
- **One-shot player in `audio-engine.js`** (`play(name, depth)`): builds short-lived oscillator (+ optional noise) → envelope → per-shot lowpass into a dedicated `sfxBus` parallel to the ambient master, so SFX keep their own level. Guards on the same enabled/supported/failed state and respects the Sound toggle; a playback failure disables audio via the existing path.
- **Deniability preserved:** SFX fire on player-facing *events*, never on a mutation threshold, and the corruption is gradual and identical every time an event repeats — so hidden depth still gets no sting or announcement (M2/M3 rule). Left/Right stay silent on purpose. This closes the §6 "sound: chiptune-degrading-to-organic" open item procedurally, without a sound designer.

### Implementation note (M5.1 — architecture split for future features)
Refactored the runtime so future features can land without turning `index.html` into a bottleneck.
- Added `audio-engine.js`: owns Web Audio graph setup, failure handling, and depth-phased BGM transitions.
- Added `atmosphere-engine.js`: owns depth→horror mapping, background CSS variable updates, eye twinkle logic, and ambient tentacle overlay drawing.
- Added `plot-engine.js`: lightweight story-beat system that sits outside the gameplay loop and reacts to state milestones (depth thresholds, dry machine state) without changing mechanics.
- `index.html` now primarily orchestrates modules + game loop state rather than containing all systems inline.

### Implementation note (M4.2 — token art mutation)
Closed one of the open visual to-dos: tokens now mutate with depth as a subtle corruption tell.
- The HUD token indicator and Insert button icon now swap in stages aligned to depth thresholds (`MUTATION_DEPTH`, `MUTATION_DEPTH_MID`, `MUTATION_DEPTH_2`).
- At shallow depth the machine still shows a normal coin; deeper in, the icon shifts into progressively less-normal glyphs and color/glow treatment.
- The economy rules are unchanged; this is presentation-only, but it reinforces that depth is changing even though the number is never shown.

### Implementation note (M4.1 — Act 2 begins to register)
Started milestone 4 by making the machine change in two new ways: what spawns gets another escalation tier, and the cabinet itself now sounds wrong once the player touches it.
- **Second mutation stage** (`MUTATION_DEPTH_MID = 9`): before the overt depth-14 override, every newly spawned prize now rolls from an archetype-specific mid-stage set. Bears escalate to `['crownEye', 'splitSmile']`, bunnies to `['forkEar', 'gashMouth']`, and octopi to `['ringEye', 'hookArm']`. This stage overrides the bear-only mild set, and the overt stage still overrides everything.
- **Ambient sound shift** (`ambienceProfile(depth)`): added a pure audio-profile helper in `claw-core.js` so the browser layer can drive a procedural low hum without audio assets. As depth rises, the hum drops in pitch, wobbles more, gets darker under a lower filter ceiling, and grows slightly louder.
- **Browser audio implementation**: `index.html` now creates a tiny Web Audio graph on first user interaction and updates it from hidden depth. There is still no explicit corruption sting or announcement; the sound is just the cabinet settling into a worse register. Added a `Sound` toggle because mobile/browser autoplay rules require user control anyway.

### Implementation note (M3.4 — make the "small" wrongness land)
Kept the same thresholds and progression, but tuned the first mutation stage so players actually notice it while still being able to doubt what they saw.
- **Mild wrongness pass** (`MUTATION_DEPTH = 5`, bear-only): replaced `['seam', 'eye']` with `MILD_WRONGNESS = ['budEye', 'tendril', 'warp']`. In practice: a tiny extra eye-bud near the brow, a short cheek tendril, or a slightly warped muzzle smile. Overt stage at depth 14 is unchanged and still overrides mild.
- **Contract update**: `rollWrongness()` now draws mild variants from `MILD_WRONGNESS` and exports the set so TEST D can verify mild/overt separation directly against source constants.
- **Mobile browser hardening**: safe-area padding for notched screens, canvas sizing that respects short viewports, wrapped controls with wider touch targets, and `touchend`/`touchcancel` handling in `bindHold` to avoid sticky input on mobile.

### Implementation note (M3.3 — undeniable, and playable in your pocket)
Two changes shipped together because the second was only worth doing once the first gave us something worth testing on a phone.
- **Overt wrongness stage** (`MUTATION_DEPTH_2 = 14`, `OVERT_WRONGNESS = ['extraEye', 'tentacle', 'maw']`): past this depth, every **newly spawned** prize — bear, bunny, *or* octopus — arrives with an undeniable mutation instead of the mild bear-only one: a small third eye, a curling tentacle emerging from the body, or a jagged extra maw. Checked in `rollWrongness()` before the mild-stage check, so depth ≥ 14 always overrides depth ≥ 5. Rendering is one shared `drawOvertWrongness()` helper called from all three plushie-drawing functions in `index.html`, layered on top of each archetype's existing art (mild-stage bear rendering and the octopus's baseline mismatched eyes are untouched). TEST D locks the threshold, the variant set, and that mild/overt never overlap.
- **Mobile playability**: viewport meta tag (`width=device-width, initial-scale=1, user-scalable=no`), responsive canvas (`max-width: 96vw`), `touch-action`/`overscroll-behavior`/tap-highlight rules to stop the page from scrolling or zooming under a thumb, and a narrow-screen media query that enlarges buttons and stacks the legend. Touch handling itself (`bindHold`) already existed from M1; this was purely the missing viewport/CSS layer.

### Implementation note (M3.2 — the funding loop)
Wired the token economy the design sketch (§6) landed on — options 1+2+3 stacked into one closed loop, and the loop is the point: **you pay to descend, descending pays you back, and the only exit is refusing the money.**
- **A token buys 5 tries.** A "try" is spent on each drop (`spendTry`). Start loaded (5 tries) with a stash of 4. The old "Attempts" HUD field is gone; the HUD now shows **Tries** and **Tokens**.
- **Inserting a token is an offering** (`insertToken`): when the machine is spent (0 tries), the **Insert 🪙** button/Enter feeds a stash token, reloads to 5 tries, and adds **+1 depth**. So depth = weighted catches **+** tokens fed. The pre-loaded starting token is a freebie — only inserts from your stash count as offerings.
- **The machine pays for the deep** (`applyCatch` + `tokenRefund`): landing an **octopus** in the chute refunds a token *and* is already worth ×2 depth. The thing that corrupts you fastest is the thing the machine rewards — greed is the cult mechanic, and a claw machine that gets *generous* is wrong in a way players feel before they can name it.
- **Running dry is the walk-away point.** 0 tries + 0 tokens = the machine goes dormant; drops just print "Out of tokens." This is deliberately a dead stop (reload to reset for now) — it's the decision hook M6's endings need. No auto-restart on purpose.
- All economy rules are pure transitions over `{ tokens, triesLeft, depth }` in `claw-core.js` (`spendTry`, `insertToken`, `applyCatch`, `tokenRefund`); TEST E locks the loop, including that an octopus round-trip refills the token you fed it while leaving the well 3 deeper.

### Implementation note (M3.1 — manual carry)
The auto-return was doing the most dramatic part of the game *for* the player. Now, after the claw rises with a prize, the player steers it themselves (state `carrying`) and presses Drop/Space again to open the jaws (button relabels to **Release** while loaded). The slip clock keeps ticking during the whole carry, so slip odds scale with how long you take — the Monte Carlo numbers in TEST C are now the *best case* for a direct carry. Release anywhere: over the chute it scores; over the bin it just falls back (real-machine behavior, and the knock-in exploit still works). A slip mid-carry drops the claw back to `idle` where it stands.

### Implementation note (M2 + M3 — the quiet turn)
Shipped together because M2 alone has nothing to playtest. Design rule for this milestone was **restraint — the moment must be deniable**:
- **Hidden depth value** (`depth`): +1 per prize in the chute, **+2 for the octopus** (it is of the deep). Never displayed — no HUD field, no message, no sound. It only leaks out through consequences.
- **Mutation threshold** (`MUTATION_DEPTH = 5`): at depth ≥ 5, every **newly spawned** bear arrives with exactly one small wrongness, rolled at spawn from `MILD_WRONGNESS = ['budEye', 'tendril', 'warp']` (tiny extra eye-bud, short cheek tendril, or subtly warped smile). Bears already in the bin are untouched, so a player can hold two bears side by side and doubt themselves. At depth 9, all archetypes escalate into the new M4 mid-stage; at depth 14, all archetypes escalate again into the overt stage.
- **Ambience** (`ambienceScale`): background surfaces darken 2.5% per depth level, floored at 55% brightness. Imperceptible frame to frame; screenshot depth 0 vs depth 12 and it's ~30% darker — unmistakable.
- All of it lives in `claw-core.js` as pure functions (`depthGain`, `rollWrongness`, `ambienceScale`, `ambienceProfile`, `shadeColor`), so TEST D in `validate.js` locks the contract: nothing mutates below threshold, every later threshold overrides the earlier one, ambience still darkens subtly, and the audio profile shifts monotonically deeper.

Deliberately **not** done yet (candidate for next): continue M4 with more cabinet/environment response, then do a dedicated UI beauty pass before bringing in plot-forward NPC/cult beats. Add to that pass: make the prize hole/drop target read immediately at a glance, and revisit claw/prize scale until the machine feels chunkier on screen.

### Repo restructure (post-M1.2)
Project moved into a proper git repository (`deep-claw/`). The flagged refactor is done: **`src/claw-core.js`** is now the single source of truth for physics constants and pure gameplay functions, imported by both the game (`src/index.html`) and the test suite (`tests/validate.js`) — constants can no longer drift between them. Old prototypes preserved in `archive/`. Run tests with `npm install && npm test`.

### Playtest note (M0)
M0 (simple distance-check grab) was too easy — no real risk. Pulled in **Matter.js** ahead of the original schedule to add real rigid-body physics, shape-dependent grip, and a genuine slip chance. This became the new M1, replacing the originally-planned "M1 — multiple prizes + basic scoring" milestone with something more foundational. Scope note for future us: it's normal for early playtesting to reorder the roadmap — that's what M0 was for.

### Playtest note (M1.1 → M1.2)
Two bugs found: (1) **arm rotation sign was flipped** — in canvas coordinates y points down, so the "open" pose actually crossed the jaws inward (also, the physics arm pose didn't match the drawn arms). Fixed: one shared `armPose()` function drives both physics and rendering. (2) Prizes were bare shapes. Now drawn as plushies whose silhouettes match their physics bodies: **bear** (cube, best grip), **bunny** (tall/tippy, mid grip), **octopus** (round + heavy, slippery — and its eyes are deliberately mismatched sizes: our first Act 1 "slightly wrong" detail, hiding in plain sight from level one).

Also added **contact-stop closing**: jaws stop when they touch the prize instead of closing to a fixed pose — more realistic, and it stops the physics solver fighting the grip constraint.

**Headless validation added (`validate.js`, run with `node validate.js`):** installs matter-js in Node and tests (A) jaw geometry never crosses and can rest against every prize size, (B) full grab-carry-deposit cycle works for all three plushies and correctly misses at 60px offset, (C) Monte Carlo slip odds per carry — bear ≈ 7%, bunny ≈ 25%, octopus ≈ 59%. All passing as of this version. Constants are mirrored between the HTML and validate.js — **future refactor: extract shared `claw-core.js` so they can't drift.**

### Playtest note (M1 → M1.1)
M1 overcorrected: the pinch itself was a dice roll, so even perfect aim could fail — felt broken, not hard. **Design lesson to keep: randomness at the moment of player input feels unfair; randomness during a consequence phase feels tense.** M1.1 fix:
- Pinch is **deterministic** — if the prize is inside the jaw envelope when jaws close, it's grabbed. Aiming is the skill.
- Slip happens **only during transport** (per-frame chance scaled by shape slipRate × mass). Crate ≈ almost never, ball ≈ sometimes, idol ≈ often. The carry is the drama.
- Claw is now a real articulated two-arm mechanism (hinged arms that splay open/swing closed and physically shove prizes).
- Bin floor has a real **prize hole** — claw carries the catch over the corner hole and drops it through, like an actual machine. Loose prizes can also be knocked in, which counts (a real-machine exploit we get for free).

---

## 1. One-line pitch
A carnival claw machine game where every successful catch pulls you one step deeper into a Cthulhu-cult mystery — plushies slowly mutate into ritual objects, and the arcade around you stops being normal.

## 2. Engine decision
**HTML5 Canvas + vanilla JavaScript.**

Why:
- No install, no build tools — open a file in a browser and it runs.
- Best learning curve for a first game project — you're learning game logic, not also learning an engine's opinions.
- Fully portable later: if the prototype proves fun, the core loop can be rebuilt in Godot or Phaser without throwing away the design work.

We are **not** using Unity/Godot/Phaser yet. That's a deliberate scope decision — add engine complexity only when the simple version stops being enough.

**Physics library: Matter.js** (2D rigid-body physics, loaded via CDN, no build step). Added at M1 once M0 playtesting showed the naive "close enough = catch" logic had no real risk. Matter.js gives us actual collision, mass, and friction so shape and weight can matter for real, instead of us hand-simulating an approximation of it.

## 3. Scope for v1 (this week)
Smallest possible playable thing. No corruption meter, no story, no mutation yet. Just:
- [x] Claw moves left/right
- [x] Claw drops on command
- [x] Claw grabs a prize if it's close enough when it drops
- [x] Claw returns to top and deposits the prize
- [x] Simple counter for prizes caught

This is **Milestone 0**. Everything else in the original pitch (corruption meter, prize mutation, NPCs, branching ending) comes after this feels good to play.

## 4. Milestone roadmap
1. **M0 — Grab mechanic prototype** ✅ *done, but too easy — see playtest note above*: one claw, one prize type, catch it, repeat. Pure distance-check, no physics.
2. **M1 — Real physics + shape-dependent grip** ✅: Matter.js rigid bodies, 3 prize archetypes. *Superseded by M1.1 — random pinch felt unfair.*
   - **M1.1 — Deterministic pinch + transport slip + articulated claw** ✅: aim decides the grab, shape/weight decide whether you keep it; floor hole for deposits. *Superseded by M1.2 — arm geometry bug.*
   - **M1.2 — Fixed jaw geometry + plushies + headless validation** ✅: arms splay properly, contact-stop closing, bear/bunny/octopus plush art matching physics silhouettes, automated physics test suite (`validate.js`).
3. **M2 — Corruption meter** ✅: each successful catch increments a hidden "depth" value, weighted (octopus ×2); never displayed.
4. **M3 — First mutation** ✅: at depth ≥ 5, new bears spawn with one small wrongness (`budEye`, `tendril`, or `warp`) and the ambience darkens per depth level. No announcement — the reveal must be deniable.
   - **M3.1 — Manual carry** ✅: player steers the loaded claw and releases it manually; slip risk is player-paced.
   - **M3.2 — Token economy** ✅: a token buys 5 tries; catches can refund a token (octopus always does); running dry with no tokens left is a dead stop. Pay to descend, descending pays you back.
   - **M3.3 — Overt mutation + mobile playability** ✅: at depth ≥ 14, every newly spawned prize (any archetype) gets an undeniable mutation (extra eye, tentacle, or extra maw); viewport/CSS pass makes the game playable on a phone.
   - **M3.4 — Mild mutation + mobile hardening pass** ✅: depth-5 bear wrongness now uses more disturbing but still deniable variants (`budEye`, `tendril`, `warp`), and mobile layout/input handling was tightened for real browser playtests.
5. **M4 — Full Act 1 + Act 2 start**: multiple mutation stages, ambient sound shift.
   - **M4.1 — Second mutation stage + ambient sound bed** ✅ *current*: added the depth-9 archetype-specific mutation tier and a procedural cabinet hum driven by hidden depth.
6. **M5 — UI beautification / cabinet presentation pass**: rework the whole visual presentation, cabinet framing, typography, and HUD polish before plot-heavy content starts competing for attention.
   - **M5.1 — modular audio/atmosphere/plot split** ✅: extracted `audio-engine.js`, `atmosphere-engine.js`, `plot-engine.js` so future features land without bloating `index.html`.
   - **M5.2 — procedural gameplay SFX** ✅: discrete one-shot sounds for every event (drop/grab/miss/slip/catch/refund/insert/dry), degrading with hidden depth. No assets; no depth sting.
7. **M6 — NPC / cult presence**: janitor figure, dialogue barks.
   - **M6.1 — narrative delivery layer** ✅: machine renamed **The Deep Claw**; persistent cabinet readout; Stage 2/3 random Lovecraftian interjections (idle-gated, ≥5s hold, then revert); janitor subtitle bar with procedural per-glyph text-voice; beat-keyed plot-driver bark script. Story bible in `LORE.md`.
   - *Next for M6:* janitor visual presence (figure/sprite).
8. **M7 — The ending** ✅ *current*: running dry is the terminus, branched at **depth 14**. Under 14 → **walk away** (safe, with a faint final unease); at/after 14 → **the claw takes you** (deep). Pure `endingFor` locked by TEST I. *(Supersedes the earlier feed/smash/walk three-way sketch with a stronger single deep ending; see `LORE.md` §5.)*

Rule of thumb: don't start the next milestone until the current one is actually fun in isolation.

## 5. Plot summary (reference — from initial brainstorm)
New hire works the night shift on a cursed claw machine ("The Deep Claw") at a rundown boardwalk arcade. The machine is a conduit to something dumped in the water beneath the pier by an old cult. Playing it further "attunes" it. Other employees are cult members using winners' toys as offerings. *Implemented ending (M7):* the original feed/destroy/walk three-way was replaced by a depth-branched terminus — run dry before depth 14 and you walk away (safe); cross 14 and the eventual dead-stop is the claw taking you (deep).

## 6. Open questions / decisions for later
- **Token economy (under design, not implemented).** One token = 5 tries; out of tokens → insert another. Candidate links to the depth meter, roughly in order of preference:
  1. *The machine starts paying.* Catches can refund tries/tokens, and the octopus — the thing that corrupts fastest at ×2 depth — pays best. The player funds their own descent; greed is the cult mechanic. Deeper = more generous, which is exactly backwards for a claw machine, which is the point.
  2. *Inserting a token is an offering.* Each insert = +1 depth. Depth becomes catches + payments; you attune the machine with money as well as wins.
  3. *Tokens are sessions, depth is permanent.* New token never resets depth — the corruption is in the machine, not the visit. Running out of tokens is the natural "walk away?" decision point that M6's endings need.
4. *Token art mutates with depth* like the bears do (wet, barnacled, wrong mint year) — ✅ now implemented (HUD + Insert glyph staging).
- UI beautification scope: cabinet framing, HUD treatment, background atmosphere, button styling, and a much clearer drop-hole target now has its own milestone before NPC/plot work.
- Art style: pixel art vs. flat vector shapes (placeholder shapes fine through M2)
- Sound: chiptune-degrading-to-organic — ✅ implemented procedurally (M4.1 ambient bed + M5.2 event SFX), no assets or sound designer needed
- Save/progress system — not needed until M4+

## 7. File index
- `README.md` — repo overview and how to play/test
- `DESIGN_DOC.md` — this file (systems/technical milestones)
- `LORE.md` — story bible / narrative reference (mechanic→meaning map, acts, endings) — feeds M6/M7
- `src/index.html` — the game orchestrator (current: M5.2 — wires modules + game loop, triggers event SFX)
- `src/claw-core.js` — shared physics constants + pure gameplay functions (single source of truth), incl. depth/mutation/ambience/SFX rules
- `src/audio-engine.js` — depth-phased procedural BGM bed + one-shot gameplay SFX player
- `src/atmosphere-engine.js` — depth→horror backdrop, eye field, ambient tentacle overlay
- `src/plot-engine.js` — lightweight story-beat emitter reacting to state milestones
- `tests/validate.js` — headless physics test suite (`npm test`)
- `archive/` — superseded prototypes (m0, m1, m1.1), kept for reference
