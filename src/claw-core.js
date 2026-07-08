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
    TRIES_PER_TOKEN: 5,
    START_TOKENS: 4,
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
        key: 'bear', slipRate: 0.0002,
        spawn: (x, y) => Bodies.rectangle(x, y, 34, 34, { chamfer: { radius: 6 }, density: 0.0018, friction: 0.6, restitution: 0.1 }),
      },
      {
        key: 'bunny', slipRate: 0.0009,
        spawn: (x, y) => Bodies.rectangle(x, y, 28, 42, { chamfer: { radius: 8 }, density: 0.0014, friction: 0.4, restitution: 0.2 }),
      },
      {
        key: 'octopus', slipRate: 0.0015,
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

  return { CONFIG, armPose, jawGap, grabTarget, slipChancePerFrame, depthGain, rollWrongness, MILD_WRONGNESS, MID_WRONGNESS, OVERT_WRONGNESS, ambienceScale, ambienceProfile, shadeColor, tokenRefund, spendTry, insertToken, applyCatch, makeArchetypes, makeStaticWorld };
});
