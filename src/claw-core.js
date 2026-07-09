// ---------------------------------------------------------
// THE DEEP CLAW — shared core (claw-core.js)
// Single source of truth for geometry constants, prize archetypes,
// and pure gameplay functions. Loaded by:
//   - src/index.html   (browser: window.ClawCore)
//   - tests/validate.js (node: require)
// If a number here changes, the game AND the tests both see it.
// ---------------------------------------------------------

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ClawCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {

  const CONFIG = {
    W: 480,
    H: 400,
    BIN_LEFT: 32,
    get BIN_RIGHT() { return this.W - 32; },
    get FLOOR_Y() { return this.H - 28; },
    get HOLE_LEFT() { return this.W - 132; },
    get HOLE_RIGHT() { return this.W - 44; },
    get HOLE_CENTER() { return (this.HOLE_LEFT + this.HOLE_RIGHT) / 2; },

    ARM_LEN: 46,
    SHOULDER_OFFSET: 15,
    SPREAD_MIN: 0.10,   // radians at fully closed — gap ~17px
    SPREAD_RANGE: 0.70, // extra radians at fully open
    GRAB_AT_OPENAMOUNT: 0.45,

    CLAW_MIN_Y: 56,
    get CLAW_MAX_Y() { return this.FLOOR_Y - 50; },
    CLAW_SPEED: 3,
    DROP_SPEED: 2.6,

    JAW_HALF_WIDTH: 24, // grab envelope half-width
    SLIP_MASS_FACTOR: 0.8,

    // --- M2/M3: hidden depth + first mutation ---
    // Depth is never shown to the player. No announcement, no sound sting.
    DEPTH_WEIGHTS: { bear: 1, bunny: 1, octopus: 2 }, // octopus is "of the deep"
    MUTATION_DEPTH: 5,       // newly spawned bears arrive mildly wrong at/after this
    MUTATION_DEPTH_MID: 9,   // newly spawned prizes escalate into a clear second stage here
    MUTATION_DEPTH_2: 14,    // newly spawned prizes (any archetype) arrive overtly wrong at/after this
    AMBIENCE_STEP: 0.025,    // background darkens 2.5% per depth level...
    AMBIENCE_FLOOR: 0.55,    // ...but never below this — dim, not black

    // --- M3.2: token economy ---
    // A closed loop: you pay to descend, descending pays you back, and the
    // only exit is refusing the money. Inserting is an offering (+depth);
    // the octopus — the ×2 "of the deep" prize — is the one that pays.
    TRIES_PER_TOKEN: 3,
    START_TOKENS: 4,   // + 1 pre-loaded freebie set = 5 tokens total to spend
    INSERT_DEPTH: 1,           // each token you feed it deepens the well by one
    REFUND: { octopus: 1 },    // the machine bribes you toward the deep
  };

  // Canvas/Matter coords: y is DOWN, positive rotation is CLOCKWISE.
  // Left arm +spread (bottom swings outward-left), right arm -spread.
  function armPose(x, y, openAmount) {
    const spread = CONFIG.SPREAD_MIN + openAmount * CONFIG.SPREAD_RANGE;
    return {
      left:  { sx: x - CONFIG.SHOULDER_OFFSET, sy: y, angle: +spread },
      right: { sx: x + CONFIG.SHOULDER_OFFSET, sy: y, angle: -spread },
    };
  }

  // Px between fingertips at a given openAmount. Fingertip local coords
  // ≈ (hook=10 inward, ARM_LEN+16 down) from each shoulder.
  function jawGap(openAmount) {
    const s = CONFIG.SPREAD_MIN + openAmount * CONFIG.SPREAD_RANGE;
    return 2 * (CONFIG.SHOULDER_OFFSET - 10 * Math.cos(s) + (CONFIG.ARM_LEN + 16) * Math.sin(s));
  }

  // Deterministic pinch: returns the nearest prize inside the jaw envelope,
  // or null. Aim is the skill.
  function grabTarget(prizes, clawX, clawY) {
    const jawTop = clawY + 10;
    const jawBottom = clawY + CONFIG.ARM_LEN + 18;
    let target = null;
    let bestDist = Infinity;
    for (const p of prizes) {
      const dx = Math.abs(p.position.x - clawX);
      const dy = p.position.y;
      if (dx < CONFIG.JAW_HALF_WIDTH && dy > jawTop && dy < jawBottom && dx < bestDist) {
        bestDist = dx;
        target = p;
      }
    }
    return target;
  }

  // Per-frame slip probability during transport: shape × weight.
  function slipChancePerFrame(archetypeSlipRate, mass) {
    return archetypeSlipRate * (1 + mass * CONFIG.SLIP_MASS_FACTOR);
  }

  // Depth gained by landing a prize in the chute. The octopus counts
  // double — it is of the deep.
  function depthGain(archetypeKey) {
    return CONFIG.DEPTH_WEIGHTS[archetypeKey] || 1;
  }

  // Rolled once at spawn time. Below the mild threshold: nothing, ever.
  // Two escalating stages, both permanent once a prize is spawned wrong —
  // prizes already in the bin are untouched, so the player can look at two
  // side by side and doubt themselves.
  //
  // Mild (depth >= MUTATION_DEPTH, bear only): still deniable, but harder
  // to shrug off than a stitch defect. One of:
  // - 'budEye': a tiny extra eye-bud near the brow
  // - 'tendril': a short stitched tendril from one cheek
  // - 'warp': one side of the muzzle pulled into a wrong smile
  //
  // Mid (depth >= MUTATION_DEPTH_MID, any archetype): Act 2 starts. The toy
  // is still recognizably itself, but there's now enough wrongness that the
  // player should notice even in motion.
  //
  // Overt (depth >= MUTATION_DEPTH_2, any archetype): undeniable. A third
  // eye where there shouldn't be one, a tentacle instead of a limb, or the
  // face pulled open into something with too many edges.
  const MILD_WRONGNESS = ['budEye', 'tendril', 'warp'];
  const MID_WRONGNESS = {
    bear: ['crownEye', 'splitSmile'],
    bunny: ['forkEar', 'gashMouth'],
    octopus: ['ringEye', 'hookArm'],
  };
  const OVERT_WRONGNESS = ['extraEye', 'tentacle', 'maw'];

  function rollWrongness(archetypeKey, depth, rand) {
    if (depth >= CONFIG.MUTATION_DEPTH_2) {
      return OVERT_WRONGNESS[Math.floor(rand() * OVERT_WRONGNESS.length)];
    }
    if (depth >= CONFIG.MUTATION_DEPTH_MID) {
      const pool = MID_WRONGNESS[archetypeKey];
      if (pool) return pool[Math.floor(rand() * pool.length)];
    }
    if (archetypeKey === 'bear' && depth >= CONFIG.MUTATION_DEPTH) {
      return MILD_WRONGNESS[Math.floor(rand() * MILD_WRONGNESS.length)];
    }
    return null;
  }

  // Brightness multiplier for the cabinet background at a given depth.
  // One step is imperceptible frame to frame; screenshot depth 0 vs 12
  // and it's unmistakable.
  function ambienceScale(depth) {
    return Math.max(CONFIG.AMBIENCE_FLOOR, 1 - CONFIG.AMBIENCE_STEP * depth);
  }

  // Ambient audio profile for M4. Pure data only — browser audio nodes are
  // driven from this in index.html, and the tests can lock the contract.
  function ambienceProfile(depth) {
    const t = Math.min(1, depth / CONFIG.MUTATION_DEPTH_2);
    return {
      humHz: 58 - 12 * t,
      detuneHz: 0.8 + 3.2 * t,
      wobbleHz: 0.07 + 0.23 * t,
      gain: 0.008 + 0.018 * t,
      lowpassHz: 1700 - 1200 * t,
    };
  }

  // --- Gameplay SFX (M5.2) ---
  // Pure descriptor data only, exactly like ambienceProfile: the Web Audio
  // one-shots in audio-engine.js are built from these numbers, and the tests
  // lock the contract. Each event is a clean arcade blip at depth 0; the same
  // event slowly turns wet/detuned/organic as hidden depth rises. This drift is
  // deliberately *gradual and identical every time the event fires* — it is not
  // a milestone sting, so it never announces the hidden depth (see M2/M3 rule).
  //
  // freqs: one or more tones. A single value is a plain blip; multiple values
  // are stepped (an up-arp for a reward, a down-glide for a slip when
  // glide=true). All other fields feed the envelope/filter/oscillator.
  const SFX_BASE = {
    // Deliberate actions.
    drop:    { wave: 'square',   freqs: [520, 300],       stepDur: 0.05, attack: 0.004, decay: 0.14, gain: 0.16, lowpassHz: 2600, detuneCents: 0, noiseMix: 0.04, glide: true },
    grab:    { wave: 'square',   freqs: [180, 240, 150],  stepDur: 0.035, attack: 0.002, decay: 0.10, gain: 0.20, lowpassHz: 2200, detuneCents: 0, noiseMix: 0.12, glide: false },
    release: { wave: 'triangle', freqs: [300, 420],       stepDur: 0.045, attack: 0.004, decay: 0.10, gain: 0.12, lowpassHz: 2800, detuneCents: 0, noiseMix: 0.03, glide: true },
    insert:  { wave: 'triangle', freqs: [440, 660, 880],  stepDur: 0.06, attack: 0.003, decay: 0.16, gain: 0.17, lowpassHz: 2400, detuneCents: 0, noiseMix: 0.05, glide: false },
    // Consequences.
    miss:    { wave: 'square',   freqs: [150, 110],       stepDur: 0.05, attack: 0.002, decay: 0.12, gain: 0.15, lowpassHz: 1500, detuneCents: 0, noiseMix: 0.18, glide: true },
    slip:    { wave: 'sawtooth', freqs: [520, 130],       stepDur: 0.22, attack: 0.003, decay: 0.24, gain: 0.16, lowpassHz: 1800, detuneCents: 0, noiseMix: 0.10, glide: true },
    catch:   { wave: 'triangle', freqs: [523, 659, 784, 1047], stepDur: 0.07, attack: 0.003, decay: 0.20, gain: 0.19, lowpassHz: 3000, detuneCents: 0, noiseMix: 0.02, glide: false },
    refund:  { wave: 'square',   freqs: [880, 1175, 988, 1319], stepDur: 0.055, attack: 0.002, decay: 0.16, gain: 0.16, lowpassHz: 3200, detuneCents: 0, noiseMix: 0.06, glide: false },
    dry:     { wave: 'sine',     freqs: [70, 55],         stepDur: 0.18, attack: 0.006, decay: 0.34, gain: 0.10, lowpassHz: 500, detuneCents: 0, noiseMix: 0.14, glide: true },
  };
  const SFX_NAMES = Object.keys(SFX_BASE);

  // Returns a FRESH descriptor for one event at the current depth. Never
  // mutates the base table. Corruption factor t matches ambienceProfile's, so
  // sound decays in lockstep with the ambient bed and the mutation art.
  function sfxProfile(name, depth) {
    const base = SFX_BASE[name] || SFX_BASE.drop;
    const t = Math.min(1, Math.max(0, depth) / CONFIG.MUTATION_DEPTH_2);
    return {
      name: SFX_BASE[name] ? name : 'drop',
      wave: base.wave,
      freqs: base.freqs.map((f) => f * (1 - 0.18 * t)), // pitch sinks deeper in
      stepDur: base.stepDur,
      attack: base.attack,
      decay: base.decay * (1 + 0.6 * t),   // tones smear longer
      gain: base.gain,
      lowpassHz: Math.max(320, base.lowpassHz * (1 - 0.55 * t)), // darker
      detuneCents: base.detuneCents + 26 * t, // pull out of tune
      noiseMix: Math.min(1, base.noiseMix + 0.4 * t), // grow wet/organic
      glide: base.glide,
    };
  }

  // --- Cabinet screen horror interjections (Act 2 / Act 3) ---
  // Lines the readout surfaces once the well is deep enough, then reverts.
  // stage2 (depth >= MUTATION_DEPTH): deniable — could be a glitchy attract
  // slogan. stage3 (depth >= MUTATION_DEPTH_2): the machine stops pretending.
  // No line names depth or a mutation; the horror stays in the mundane framing.
  const HORROR_LINES = {
    stage2: [
      'PLAYER 1 IS STILL PLAYING',
      'THANK YOU FOR FEEDING',
      'IT REMEMBERS YOUR HANDS',
      'THE WATER IS LISTENING',
      'PLEASE DO NOT LOOK DOWN',
      'ONE MORE. JUST ONE MORE.',
    ],
    stage3: [
      'IT IS AWAKE NOW',
      'YOU ARE VERY DEEP',
      'THE PRIZES ARE PIECES OF IT',
      'DO NOT UNPLUG THE MACHINE',
      'IT IS PAYING YOU. WHY.',
      'THERE IS NO BOTTOM',
    ],
  };

  // Pure selector: returns a line for the current depth's stage, or null below
  // Stage 2. Takes an injected rand() so tests are deterministic (like rollWrongness).
  function pickHorrorLine(depth, rand) {
    const r = typeof rand === 'function' ? rand : Math.random;
    let pool = null;
    if (depth >= CONFIG.MUTATION_DEPTH_2) pool = HORROR_LINES.stage3;
    else if (depth >= CONFIG.MUTATION_DEPTH) pool = HORROR_LINES.stage2;
    if (!pool) return null;
    return pool[Math.floor(r() * pool.length)];
  }

  // --- Janitor barks (M6 NPC voice) ---
  // A person, not the machine — and the PLOT DRIVER. He is deliberately rare:
  // he speaks only at turning points, one line per beat, once each, in story
  // order. No routine chatter (catches/inserts are silent). Each bark is keyed
  // to a named story beat the game fires at the moment it happens:
  //   firstCatch — the opening; you've just won your first prize
  //   act2       — depth crosses MUTATION_DEPTH; the wrongness begins
  //   firstPay   — the machine refunds you for the first time (it shouldn't)
  //   act3       — depth crosses MUTATION_DEPTH_2; it stops pretending
  //   endSafe    — ran dry before 14: his relief, and his warning
  //   endDeep    — ran dry at/after 14: the last thing you hear
  const JANITOR_BARKS = [
    { beat: 'firstCatch', text: "You're good at this." },
    { beat: 'act2',       text: "The old owner played it every night. Said it kept the water quiet." },
    { beat: 'firstPay',   text: "It started paying you, didn't it. Machines don't do that." },
    { beat: 'act3',       text: "Somebody has to hold it down. He did it till his hands gave out." },
    { beat: 'endSafe',    text: "Go home. You got out light — most don't." },
    { beat: 'endDeep',    text: "Nobody's holding it down now. You had to keep going." },
  ];

  // Pure: the bark for a beat if it hasn't been spoken yet, else null. Order is
  // enforced by the game firing beats in play order; this just guards no-repeat.
  function janitorBarkFor(beat, spokenBeats) {
    const spoken = spokenBeats || [];
    if (spoken.indexOf(beat) !== -1) return null;
    for (let i = 0; i < JANITOR_BARKS.length; i++) {
      if (JANITOR_BARKS[i].beat === beat) return JANITOR_BARKS[i];
    }
    return null;
  }

  // --- Token economy (pure transitions over { tokens, triesLeft, depth }) ---
  // State is a plain object so the game and the tests drive the exact same
  // rules. None of these mutate their argument.

  // Tokens refunded for landing this archetype in the chute. Only the
  // octopus pays — the thing that corrupts fastest is the thing the machine
  // rewards. You fund your own descent; greed is the cult mechanic.
  function tokenRefund(archetypeKey) {
    return CONFIG.REFUND[archetypeKey] || 0;
  }

  // Spend one try to drop the claw. No-op when the machine is spent —
  // that's the moment you have to decide whether to feed it another token.
  function spendTry(state) {
    if (state.triesLeft <= 0) return state;
    return { tokens: state.tokens, triesLeft: state.triesLeft - 1, depth: state.depth };
  }

  // Feed a stash token in: reload the tries and deepen the well by one.
  // No-op on an empty stash (nothing to insert, no free depth).
  function insertToken(state) {
    if (state.tokens <= 0) return state;
    return {
      tokens: state.tokens - 1,
      triesLeft: CONFIG.TRIES_PER_TOKEN,
      depth: state.depth + CONFIG.INSERT_DEPTH,
    };
  }

  // A prize reaching the chute: deepen (weighted) and maybe get paid back.
  // Tries are untouched — catching doesn't cost a try, dropping did.
  function applyCatch(state, archetypeKey) {
    return {
      tokens: state.tokens + tokenRefund(archetypeKey),
      triesLeft: state.triesLeft,
      depth: state.depth + depthGain(archetypeKey),
    };
  }

  // The ending. Fires only at the true dead-stop: no tries, no tokens, and the
  // claw settled (a claw still mid-carry could drop an octopus in the chute and
  // refund a token — so we wait for idle). Branch on how deep you got:
  //   'safe' — ran dry before the point of no return; you get to walk away.
  //   'deep' — ran dry at/after MUTATION_DEPTH_2 (14); it takes you.
  // Depth never decreases, so crossing 14 makes the eventual end always 'deep'.
  // Returns null while play can still continue.
  function endingFor(state, clawState) {
    const dead = state.triesLeft <= 0 && state.tokens <= 0;
    if (!dead || clawState !== 'idle') return null;
    return state.depth >= CONFIG.MUTATION_DEPTH_2 ? 'deep' : 'safe';
  }

  // Multiply a #rrggbb color's channels by scale (0..1).
  function shadeColor(hex, scale) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (shift) => Math.round(((n >> shift) & 0xff) * scale);
    return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
  }

  // Prize archetypes. Takes Matter's Bodies so this file has no hard
  // dependency on how Matter is loaded (CDN global vs require).
  function makeArchetypes(Bodies) {
    return [
      {
        key: 'bear', slipRate: 0.00014,
        spawn: (x, y) => Bodies.rectangle(x, y, 34, 34, { chamfer: { radius: 6 }, density: 0.0018, friction: 0.6, restitution: 0.1 }),
      },
      {
        key: 'bunny', slipRate: 0.00065,
        spawn: (x, y) => Bodies.rectangle(x, y, 28, 42, { chamfer: { radius: 8 }, density: 0.0014, friction: 0.4, restitution: 0.2 }),
      },
      {
        key: 'octopus', slipRate: 0.0011,
        spawn: (x, y) => Bodies.circle(x, y, 19, { density: 0.0035, friction: 0.25, restitution: 0.3 }),
      },
    ];
  }

  // Static world bodies (bin floor with prize hole, walls, divider lip).
  function makeStaticWorld(Bodies) {
    const c = CONFIG;
    const opts = { isStatic: true, friction: 0.5 };
    return [
      Bodies.rectangle((c.BIN_LEFT + c.HOLE_LEFT) / 2, c.FLOOR_Y + 10, c.HOLE_LEFT - c.BIN_LEFT, 20, opts),
      Bodies.rectangle((c.HOLE_RIGHT + c.BIN_RIGHT) / 2, c.FLOOR_Y + 10, c.BIN_RIGHT - c.HOLE_RIGHT, 20, opts),
      Bodies.rectangle(c.BIN_LEFT - 10, c.H / 2, 20, c.H, opts),
      Bodies.rectangle(c.BIN_RIGHT + 10, c.H / 2, 20, c.H, opts),
      Bodies.rectangle(c.HOLE_LEFT - 5, c.FLOOR_Y - 12, 10, 24, opts),
    ];
  }

  return { CONFIG, armPose, jawGap, grabTarget, slipChancePerFrame, depthGain, rollWrongness, MILD_WRONGNESS, MID_WRONGNESS, OVERT_WRONGNESS, ambienceScale, ambienceProfile, sfxProfile, SFX_NAMES, HORROR_LINES, pickHorrorLine, JANITOR_BARKS, janitorBarkFor, shadeColor, tokenRefund, spendTry, insertToken, applyCatch, endingFor, makeArchetypes, makeStaticWorld };
});
