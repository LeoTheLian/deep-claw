# The Deep Claw — Story Bible
*(narrative reference — companion to `DESIGN_DOC.md`)*

Last updated: 2026-07-08
Status: **Narrative foundation. Mechanics-first — every beat below maps to a system already in the code.**
Purpose: record the story/lore so the next phase (M6 NPC beats, M7 endings) has a canonical reference. This doc must never contradict `DESIGN_DOC.md`; where they touch, the code wins and this doc bends.

> **Design rule that governs all narrative work:** the horror is the *mechanics*, not text on top of them. The story never announces what the code is doing. Hidden depth stays hidden — in the fiction as much as the HUD.

---

## 1. Premise — the thing under the pier

Sixty years ago a small congregation — they didn't call themselves a cult, they called themselves **the Tenants** — sank something off the end of **Brindle Pier**. Not to destroy it. To *keep* it, the way you keep a thing alive at the bottom of a well: fed, unseen, and reachable. When the boardwalk was built over the old moorings, one of the Tenants installed an arcade machine directly above the drop point. A claw machine. **THE DEEP CLAW.**

It was never a game. It is a **plumb line** — a way to lower something down and bring something back up, dressed as a toy so the town would let it stay. Every catch is a *sounding*. Every token is a coin dropped into the well to hear how long until it lands. The machine has quietly *attuned* players for decades. The staff who last understood it have grown old, gone down, or become the ones who sweep the floors now and never meet your eye.

The one number the machine will never show you is the only one that matters: **how deep you already are.** (That is the hidden `depth` value — the game refuses to display it, and so does the story.)

---

## 2. The player — cold opens

Three framings, same first thirty seconds of gameplay. **A is the recommended default** because it seeds the walk-away ending for free.

- **A — The night shift (recommended).** You're the new hire. Off-season boardwalk arcade, half the machines dark. The manager hands you a lanyard and one instruction: *"The Deep Claw stays on. Don't unplug it, don't move it, and if it's paying out, let it."* Your first shift is empty. You get bored. There's a stack of tokens nobody counts. You play your own machine. → You can just clock out. The exit is always there.
- **B — The winner's ticket.** You won a plushie here as a kid — you still have it, and lately it's *wrong*, an eye where no eye was. You came back to prove you remember it right. The machine remembers you.
- **C — The last coin.** Broke, late, one token, a bear in the chute that looks worth something. One try. Then it starts refunding you, and *one try* becomes a problem.

First catch should feel like a small triumph and nothing more. The horror is that you *earned* it.

---

## 3. Mechanic → meaning (the core of the bible)

This table is the contract. Anyone writing future narrative reads this first, so new text never fights the systems already shipped.

| Mechanic (already built) | What it *is* in the fiction |
|---|---|
| Insert token → +5 tries, **+1 depth** (`insertToken`) | An **offering.** You aren't buying plays; you're paying out the well. Every coin lands a little lower. |
| Catch a prize → chute → +depth (`applyCatch`, `depthGain`) | A **sounding** returned. The line touched bottom and brought a piece of it up wearing fur. |
| **Octopus** — heavy, slippery, ×2 depth, **refunds a token** (`tokenRefund`) | The deep answering *directly.* The only prize that pays you to take it — the well handing coins back up the line: *again, again.* The mismatched eyes (shipped since M1.2) were never stylization; that's what's down there, mimicking a toy. |
| Machine gets **more generous** deeper in | The wrongest detail, felt before it's named. A well doesn't fill your bucket for you. Something wants the line kept down. |
| Prizes **mutate** with depth (`rollWrongness`: bud-eye/tendril/warp → mid → extraEye/tentacle/maw) | The line is dragging bottom. What surfaces is less toy, more a **cast of the thing** — a mold pulled off it, detail by detail, as you close in. |
| Ambience **darkens**, hum drops pitch, SFX go wet/organic (`ambienceScale`, `ambienceProfile`, `sfxProfile`) | Not the room changing — *you* changing, attuning. The arcade was always this dark; you're just far enough down to see the water in it. |
| **Running dry** (0 tries, 0 tokens) → dormant | The one honest moment the machine offers. It stops. It waits. **This is where you get to leave — the only place.** |

The engine of the whole thing: mechanics **reward** descent, story **punishes** it, and they never contradict on screen. The player does the math (*the octopus pays best*) and chooses it. The story just watches.

---

## 4. Three acts, pinned to depth thresholds

Each act is anchored to a threshold already in `claw-core.js`, so the writing lands exactly where the code already changes state.

### ACT 1 — "It's a nice machine." (depth 0–4)
Everything normal and slightly too clean. The octopus already has mismatched eyes — the one honest tell, hiding in plain sight since the first drop. Hum almost pleasant. The **janitor** (M6) is present but wordless; he collects the plushies people *leave behind* and never the ones they take home. *He's sorting offerings.*
- First bark, if any: *"You're good at this."* — flat, after the third catch. Not congratulation.

### ACT 2 — "Did that always look like that?" (depth 5–13, i.e. `MUTATION_DEPTH`→pre-`MUTATION_DEPTH_2`)
First mutation (`MUTATION_DEPTH = 5`): a bear surfaces with a bud-eye, a cheek tendril, a warped smile. Per the M2/M3 restraint rule, **nothing announces it.** The bear in your hand is wrong; the identical bear in the bin is fine. Hold both, doubt yourself. Deniability is the act's whole engine. At depth 9 (`MUTATION_DEPTH_MID`) it spreads to bunnies and octopi and stops being deniable per-object.
- Environmental lore (never stated aloud): a decades-old "OUT OF ORDER" sign on the *next* machine; a child's height-chart scratched into the cabinet that only goes *down*; a tide table taped inside the coin door.
- Janitor bark: *"The old owner played it every night. Said it kept the water quiet."*

### ACT 3 — "This isn't a toy." (depth 14+, `MUTATION_DEPTH_2`)
Overt mutation: every new prize, any archetype, arrives with an extra eye, a live tentacle, a jagged maw. Tokens are wet and barnacled (mutating token art, shipped M4.2). Hum subsonic, SFX organic. Prizes aren't representing the thing anymore — they're **pieces of it**, and the machine is generous because it wants the line to stay down. The janitor speaks plainly.
- The reveal, in fragments across barks: the Tenants didn't worship it — they **contained** it, and the game is the leash. Every attuned player is a new hand on the line. The old owner played every night for forty years so no one else had to. He's gone. That's the vacancy you were hired into.
- Janitor bark (the turn): *"Somebody has to hold it down. He did it till his hands gave out. Now it's paying you instead. You noticed that, didn't you — how it started paying."*

---

## 5. The ending (M7 — **implemented**)

The machine going dormant at 0 tries / 0 tokens is the terminus. It is **not** a menu of choices — it's a verdict on how deep you let it take you. The player already made their choice, one octopus at a time, across the whole run: **the branch is depth, not a button.**

- **WALK AWAY (safe — ran dry before depth 14).** ✅ *Built.* You never crossed the point of no return. A calm "YOU WALK AWAY" card; the janitor's relieved goodbye ("Go home. You got out light — most don't."); you gather your prizes and leave. → The survivable ending — but not wholly clean: one last **wrong** line surfaces in the machine's glitch font on the way out (*"the bear you won is watching the door."*). You got out; it followed you a little.
- **THE CLAW TAKES YOU (deep — ran dry at/after depth 14).** ✅ *Built.* You chased the paying prize past the point of no return, and depth only ever rises, so this end was sealed the moment you crossed 14. The readout floods (*THERE IS NO BOTTOM*), black water climbs the cabinet, the view inverts — *"The claw rises. Empty." → "Then the floor is above you." → "The jaws open over your head."* — the janitor's last word ("Nobody's holding it down now. You had to keep going."), cut to black. → The prizes were pieces of it; now you go down the chute.

*Design note:* this **supersedes** the earlier feed / smash / walk three-way sketch. The three-way gave the player a tidy moral choice at the end; the depth-branch is stronger because it makes the *whole run* the choice — greed (the octopus refund) is the only road past 14, exactly the §6 thesis. `endingFor(state, clawState)` (in `claw-core.js`, locked by TEST I) is the pure trigger.

---

## 6. Thesis (design north star)

**The horror was never the monster. It was that going deeper kept paying, and stopping was always allowed — and you didn't.**

Every narrative decision should serve that sentence. If a beat makes the monster scarier but the *choice* less tempting, cut it.

---

## 7. Open naming decisions (placeholders — decide before M6 text is authored)

- **Pier / town:** "Brindle Pier" (placeholder).
- **Cult:** "the Tenants" (placeholder — chosen for the containment/landlord double meaning; keep that flavor).
- **Machine:** **"THE DEEP CLAW"** (decided — matches the project name; the plainness *is* the point, the name isn't a tell). *Former placeholder "Depth Charge Deluxe" retired as too cheesy.*
- **The janitor:** unnamed by design in Act 1–2; consider whether he's ever named at all.
- **The old owner:** referenced, never seen. Name TBD or deliberately withheld.

---

## 8. Next-phase hooks (what this doc feeds, in order)

1. **Janitor bark script (M6).** Turn §4's barks into a depth-keyed list that plugs into `plot-engine.js` (which already fires on depth thresholds and dry-machine state). Keep barks rare, flat, and never explanatory until Act 3. *This is the recommended next deliverable — it plugs straight into shipped code.*
2. **Naming pass (§7).** Lock names before any bark text is finalized, so nothing has to be rewritten.
3. **M7 endings.** Wire the three §5 endings to the existing dormant-machine (0/0) state — the dead stop was built in M3.2 specifically as this decision hook.

> Cross-reference: gameplay/technical milestones live in `DESIGN_DOC.md`. This file owns *meaning and text*; that file owns *systems*. When adding a story beat, confirm the mechanic it rides on already exists there first.
