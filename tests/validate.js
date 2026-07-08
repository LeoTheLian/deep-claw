// ---------------------------------------------------------
// THE DEEP CLAW — headless physics validation
// Run: npm install && npm test
// Imports the SAME core module the game uses — no constant drift.
// ---------------------------------------------------------

const Matter = require('matter-js');
const { Engine, World, Bodies, Constraint } = Matter;
const { CONFIG, jawGap, grabTarget, slipChancePerFrame, makeArchetypes, makeStaticWorld } = require('../src/claw-core.js');

const { W, H, BIN_LEFT, FLOOR_Y, HOLE_CENTER, HOLE_LEFT, ARM_LEN } = CONFIG;
const ARCHETYPES = makeArchetypes(Bodies);

let failures = 0;
function check(name, cond, detail = '') {
  const status = cond ? 'PASS' : 'FAIL';
  if (!cond) failures++;
  console.log(`  [${status}] ${name}${detail ? ' — ' + detail : ''}`);
}

// Fingertip world-x, mirrors the drawn fingertip at local (hook, ARM_LEN+16)
function fingertipX(clawX, side, openAmount) {
  const spread = CONFIG.SPREAD_MIN + openAmount * CONFIG.SPREAD_RANGE;
  const angle = side === 'left' ? +spread : -spread;
  const sx = clawX + (side === 'left' ? -CONFIG.SHOULDER_OFFSET : +CONFIG.SHOULDER_OFFSET);
  const hook = side === 'left' ? 10 : -10;
  return sx + (hook * Math.cos(angle) - (ARM_LEN + 16) * Math.sin(angle));
}

// =========================================================
console.log('\n=== TEST A: jaw geometry — arms must never cross ===');
{
  let minGap = Infinity, maxGap = -Infinity, crossed = false;
  for (let a = 0; a <= 1.0001; a += 0.01) {
    const gap = fingertipX(240, 'right', a) - fingertipX(240, 'left', a);
    if (gap < 0) crossed = true;
    minGap = Math.min(minGap, gap);
    maxGap = Math.max(maxGap, gap);
  }
  check('fingertips never cross (gap always > 0)', !crossed, `min gap ${minGap.toFixed(1)}px`);
  check('closed gap smaller than smallest prize (24px)', minGap < 24, `${minGap.toFixed(1)}px at closed`);
  check('open gap wide enough for the biggest prize (36px)', maxGap > 60, `${maxGap.toFixed(1)}px at open`);

  for (const width of [24, 30, 34]) {
    let found = false;
    for (let a = 0; a <= 1.0001; a += 0.01) {
      if (jawGap(a) <= width + 4) { found = true; break; }
    }
    check(`jaws can rest against a ${width}px prize (contact-stop reachable)`, found);
  }
}

// =========================================================
console.log('\n=== TEST B: full grab cycle — settle, grab, carry, deposit ===');

function runGrabCycle(archetype, offsetX) {
  const engine = Engine.create();
  engine.gravity.y = 1;
  const world = engine.world;
  World.add(world, makeStaticWorld(Bodies));

  const prize = archetype.spawn(200, 60);
  prize.archetype = archetype;
  World.add(world, prize);

  for (let i = 0; i < 240; i++) Engine.update(engine, 1000 / 60);
  const settledY = prize.position.y;

  const clawX = prize.position.x + offsetX;
  let clawY = CONFIG.CLAW_MIN_Y;
  while (clawY < CONFIG.CLAW_MAX_Y) { clawY += CONFIG.DROP_SPEED; Engine.update(engine, 1000 / 60); }
  clawY = CONFIG.CLAW_MAX_Y;

  // Same envelope function the game calls
  const target = grabTarget([prize], clawX, clawY);

  let deposited = false;
  if (target) {
    const constraint = Constraint.create({
      pointA: { x: clawX, y: clawY + 30 },
      bodyB: prize,
      stiffness: 0.9, damping: 0.1, length: 2,
    });
    World.add(world, constraint);

    let cy = clawY, cx = clawX;
    while (cy > CONFIG.CLAW_MIN_Y) {
      cy -= CONFIG.DROP_SPEED;
      constraint.pointA.y = cy + 30;
      Engine.update(engine, 1000 / 60);
    }
    while (Math.abs(cx - HOLE_CENTER) > CONFIG.CLAW_SPEED) {
      cx += Math.sign(HOLE_CENTER - cx) * CONFIG.CLAW_SPEED;
      constraint.pointA.x = cx;
      Engine.update(engine, 1000 / 60);
    }
    World.remove(world, constraint);
    for (let i = 0; i < 300 && !deposited; i++) {
      Engine.update(engine, 1000 / 60);
      if (prize.position.y > H + 30) deposited = true;
    }
  }

  return { settledY, grabbed: !!target, deposited, finalY: prize.position.y };
}

for (const archetype of ARCHETYPES) {
  const r = runGrabCycle(archetype, 0);
  check(`${archetype.key}: settles on floor`, r.settledY > FLOOR_Y - 60 && r.settledY < FLOOR_Y, `y=${r.settledY.toFixed(1)}`);
  check(`${archetype.key}: aligned drop → grabbed`, r.grabbed);
  check(`${archetype.key}: carried + falls through hole`, r.deposited, `final y=${r.finalY.toFixed(1)}`);
}

{
  const r = runGrabCycle(ARCHETYPES[0], 60);
  check('bear: 60px-off drop → correctly missed', !r.grabbed);
}

// =========================================================
console.log('\n=== TEST C: slip odds per full carry (Monte Carlo, 5000 runs each) ===');
{
  const riseFrames = Math.ceil((CONFIG.CLAW_MAX_Y - CONFIG.CLAW_MIN_Y) / CONFIG.DROP_SPEED);
  const avgReturnFrames = Math.ceil((HOLE_CENTER - (BIN_LEFT + HOLE_LEFT) / 2) / CONFIG.CLAW_SPEED);
  const frames = riseFrames + avgReturnFrames;
  console.log(`  (transport ≈ ${frames} frames: ${riseFrames} rise + ~${avgReturnFrames} return)`);

  for (const archetype of ARCHETYPES) {
    const body = archetype.spawn(200, 200);
    const perFrame = slipChancePerFrame(archetype.slipRate, body.mass);
    let slips = 0;
    const TRIALS = 5000;
    for (let t = 0; t < TRIALS; t++) {
      for (let f = 0; f < frames; f++) {
        if (Math.random() < perFrame) { slips++; break; }
      }
    }
    const pct = (100 * slips / TRIALS);
    console.log(`  ${archetype.key.padEnd(8)} mass=${body.mass.toFixed(2)}  slip/carry ≈ ${pct.toFixed(1)}%`);
    if (archetype.key === 'bear') check('bear is near-safe (< 12%)', pct < 12, `${pct.toFixed(1)}%`);
    if (archetype.key === 'bunny') check('bunny is mid-risk (10–40%)', pct >= 10 && pct <= 40, `${pct.toFixed(1)}%`);
    if (archetype.key === 'octopus') check('octopus is a gamble (35–70%)', pct >= 35 && pct <= 70, `${pct.toFixed(1)}%`);
  }
}

// =========================================================
console.log(`\n=== RESULT: ${failures === 0 ? 'ALL TESTS PASSED' : failures + ' FAILURE(S)'} ===\n`);
process.exit(failures === 0 ? 0 : 1);
