// ---------------------------------------------------------
// THE DEEP CLAW — headless physics validation
// Run: npm install && npm test
// Imports the SAME core module the game uses — no constant drift.
// ---------------------------------------------------------

const Matter = require('matter-js');
const { Engine, World, Bodies, Constraint } = Matter;
const { CONFIG, jawGap, grabTarget, slipChancePerFrame, depthGain, rollWrongness, ambienceScale, shadeColor, tokenRefund, spendTry, insertToken, applyCatch, makeArchetypes, makeStaticWorld } = require('../src/claw-core.js');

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
  console.log(`  (transport ≈ ${frames} frames: ${riseFrames} rise + ~${avgReturnFrames} direct carry — best case; the carry is player-paced, so dawdling only makes these odds worse)`);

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
console.log('\n=== TEST D: hidden depth + first mutation (M2/M3) ===');
{
  // Depth weighting: octopus counts double.
  check('bear is worth 1 depth', depthGain('bear') === 1);
  check('bunny is worth 1 depth', depthGain('bunny') === 1);
  check('octopus is worth 2 depth (of the deep)', depthGain('octopus') === 2);

  // Below the threshold, NOTHING mutates — no matter how the dice land.
  let earlyWrong = 0;
  for (let d = 0; d < CONFIG.MUTATION_DEPTH; d++) {
    for (let t = 0; t < 200; t++) {
      if (rollWrongness('bear', d, Math.random) !== null) earlyWrong++;
    }
  }
  check(`no mutation below depth ${CONFIG.MUTATION_DEPTH} (1000 rolls)`, earlyWrong === 0);

  // At/after the threshold, every new bear is wrong — one variant each.
  const variants = new Set();
  let allWrong = true;
  for (let t = 0; t < 500; t++) {
    const w = rollWrongness('bear', CONFIG.MUTATION_DEPTH, Math.random);
    if (w === null) allWrong = false; else variants.add(w);
  }
  check(`at depth ${CONFIG.MUTATION_DEPTH}, every new bear arrives wrong`, allWrong);
  check('both variants occur (seam + eye)', variants.has('seam') && variants.has('eye'), [...variants].join(', '));
  check('only bears mutate for now', rollWrongness('bunny', 99, Math.random) === null && rollWrongness('octopus', 99, Math.random) === null);

  // Ambience: monotonic, restrained per step (deniable), floored (never black).
  check('depth 0 is full brightness', ambienceScale(0) === 1);
  let monotonic = true, maxStep = 0;
  for (let d = 1; d <= 40; d++) {
    const delta = ambienceScale(d - 1) - ambienceScale(d);
    if (delta < 0) monotonic = false;
    maxStep = Math.max(maxStep, delta);
  }
  check('ambience only ever darkens', monotonic);
  check('single-step change stays subtle (≤ 3%)', maxStep <= 0.03, `max step ${(maxStep * 100).toFixed(1)}%`);
  check('ambience floors out — never fully dark', ambienceScale(1000) === CONFIG.AMBIENCE_FLOOR, `floor ${CONFIG.AMBIENCE_FLOOR}`);
  const startVsEnd = 1 - ambienceScale(12);
  check('but start-vs-depth-12 screenshot is unmistakable (≥ 20%)', startVsEnd >= 0.20, `${(startVsEnd * 100).toFixed(0)}% darker`);

  // shadeColor sanity.
  check('shadeColor at scale 1 is identity', shadeColor('#12181f', 1) === '#12181f');
  check('shadeColor halves channels', shadeColor('#204080', 0.5) === '#102040');
  check('shadeColor pads small channels', shadeColor('#0a0a0a', 0.5) === '#050505');
}

// =========================================================
console.log('\n=== TEST E: token economy (M3.2) ===');
{
  // Pure functions never mutate their input.
  const s0 = { tokens: 4, triesLeft: 5, depth: 2 };
  spendTry(s0); insertToken(s0); applyCatch(s0, 'octopus');
  check('transitions are pure (input untouched)', s0.tokens === 4 && s0.triesLeft === 5 && s0.depth === 2);

  check('a token buys 5 tries', CONFIG.TRIES_PER_TOKEN === 5);
  check('octopus refunds a token', tokenRefund('octopus') === 1);
  check('bear/bunny refund nothing', tokenRefund('bear') === 0 && tokenRefund('bunny') === 0);

  // spendTry: a drop costs exactly one try, nothing else.
  const s1 = spendTry({ tokens: 4, triesLeft: 5, depth: 0 });
  check('spending a try decrements tries only', s1.triesLeft === 4 && s1.tokens === 4 && s1.depth === 0);
  const spent = spendTry(spendTry({ tokens: 4, triesLeft: 1, depth: 0 }));
  check('a spent machine gives no negative tries', spent.triesLeft === 0);

  // insertToken: the offering — reload tries, spend a stash token, +1 depth.
  const ins = insertToken({ tokens: 4, triesLeft: 0, depth: 3 });
  check('insert reloads to 5 tries', ins.triesLeft === 5);
  check('insert spends a stash token', ins.tokens === 3);
  check('insert is an offering (+1 depth)', ins.depth === 4);
  const dry = insertToken({ tokens: 0, triesLeft: 0, depth: 9 });
  check('empty stash cannot insert (no free tries, no free depth)', dry.triesLeft === 0 && dry.depth === 9 && dry.tokens === 0);

  // applyCatch: the payout — deepen (weighted), maybe get paid, tries untouched.
  const oct = applyCatch({ tokens: 2, triesLeft: 3, depth: 4 }, 'octopus');
  check('octopus catch: +2 depth (of the deep)', oct.depth === 6);
  check('octopus catch: +1 token (machine pays)', oct.tokens === 3);
  check('octopus catch leaves tries untouched', oct.triesLeft === 3);
  const bear = applyCatch({ tokens: 2, triesLeft: 3, depth: 4 }, 'bear');
  check('bear catch: +1 depth, no refund', bear.depth === 5 && bear.tokens === 2);

  // The closed loop: spend your last stash token to insert, then an octopus
  // catch refills it — you can ride the machine's dime deeper and deeper.
  let g = { tokens: 1, triesLeft: 0, depth: 0 };
  g = insertToken(g);            // tokens 0, tries 5, depth 1
  g = applyCatch(g, 'octopus');  // tokens 1, depth 3
  check('funding loop: an octopus catch refills the token you just fed it', g.tokens === 1);
  check('funding loop: but the well is 3 deeper for the round-trip', g.depth === 3);
}

// =========================================================
console.log(`\n=== RESULT: ${failures === 0 ? 'ALL TESTS PASSED' : failures + ' FAILURE(S)'} ===\n`);
process.exit(failures === 0 ? 0 : 1);
