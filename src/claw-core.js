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
    get HOLE_LEFT() { return this.W - 108; },
    get HOLE_RIGHT() { return this.W - 56; },
    get HOLE_CENTER() { return (this.HOLE_LEFT + this.HOLE_RIGHT) / 2; },

    ARM_LEN: 40,
    SHOULDER_OFFSET: 13,
    SPREAD_MIN: 0.10,   // radians at fully closed — gap ~17px
    SPREAD_RANGE: 0.70, // extra radians at fully open
    GRAB_AT_OPENAMOUNT: 0.45,

    CLAW_MIN_Y: 56,
    get CLAW_MAX_Y() { return this.FLOOR_Y - 50; },
    CLAW_SPEED: 3,
    DROP_SPEED: 2.6,

    JAW_HALF_WIDTH: 20, // grab envelope half-width
    SLIP_MASS_FACTOR: 0.8,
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
    return 2 * (CONFIG.SHOULDER_OFFSET - 10 * Math.cos(s) + 56 * Math.sin(s));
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

  // Prize archetypes. Takes Matter's Bodies so this file has no hard
  // dependency on how Matter is loaded (CDN global vs require).
  function makeArchetypes(Bodies) {
    return [
      {
        key: 'bear', slipRate: 0.0002,
        spawn: (x, y) => Bodies.rectangle(x, y, 30, 30, { chamfer: { radius: 5 }, density: 0.0018, friction: 0.6, restitution: 0.1 }),
      },
      {
        key: 'bunny', slipRate: 0.0009,
        spawn: (x, y) => Bodies.rectangle(x, y, 24, 36, { chamfer: { radius: 7 }, density: 0.0014, friction: 0.4, restitution: 0.2 }),
      },
      {
        key: 'octopus', slipRate: 0.0015,
        spawn: (x, y) => Bodies.circle(x, y, 17, { density: 0.0035, friction: 0.25, restitution: 0.3 }),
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
      Bodies.rectangle(c.HOLE_LEFT - 4, c.FLOOR_Y - 12, 8, 24, opts),
    ];
  }

  return { CONFIG, armPose, jawGap, grabTarget, slipChancePerFrame, makeArchetypes, makeStaticWorld };
});
