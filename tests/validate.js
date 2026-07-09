// ---------------------------------------------------------
// THE DEEP CLAW — headless physics validation
// Run: npm install && npm test
// Imports the SAME core module the game uses — no constant drift.
// ---------------------------------------------------------

const Matter = require('matter-js');
const { Engine, World, Bodies, Constraint } = Matter;
const { CONFIG, jawGap, grabTarget, slipChancePerFrame, depthGain, rollWrongness, MILD_WRONGNESS, MID_WRONGNESS, OVERT_WRONGNESS, ambienceScale, ambienceProfile, sfxProfile, SFX_NAMES, HORROR_LINES, pickHorrorLine, JANITOR_BARKS, janitorBarkFor, shadeColor, tokenRefund, spendTry, insertToken, applyCatch, endingFor, makeArchetypes, makeStaticWorld } = require('../src/claw-core.js');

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
  const prizeWidths = ARCHETYPES.map((archetype) => {
    const probe = archetype.spawn(0, 0);
    return +(probe.bounds.max.x - probe.bounds.min.x).toFixed(1);
  }).sort((a, b) => a - b);
  check(`closed gap smaller than smallest prize (${prizeWidths[0]}px)`, minGap < prizeWidths[0], `${minGap.toFixed(1)}px at closed`);
  check(`open gap wide enough for the biggest prize (${prizeWidths[2]}px)`, maxGap > prizeWidths[2] + 20, `${maxGap.toFixed(1)}px at open`);

  for (const width of prizeWidths) {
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
  check('mild variants match MILD_WRONGNESS set', MILD_WRONGNESS.every((v) => variants.has(v)) && variants.size === MILD_WRONGNESS.length, [...variants].join(', '));

  // Before the mid-stage, mild stage is still bear-only.
  check('mild stage stays bear-only before mid-stage', rollWrongness('bunny', CONFIG.MUTATION_DEPTH_MID - 1, Math.random) === null && rollWrongness('octopus', CONFIG.MUTATION_DEPTH_MID - 1, Math.random) === null);

  // At/after the mid-stage, every archetype is wrong again, but not yet overt.
  let allMidWrong = true;
  const seenMid = { bear: new Set(), bunny: new Set(), octopus: new Set() };
  for (const key of ['bear', 'bunny', 'octopus']) {
    for (let t = 0; t < 300; t++) {
      const w = rollWrongness(key, CONFIG.MUTATION_DEPTH_MID, Math.random);
      if (w === null) allMidWrong = false; else seenMid[key].add(w);
    }
  }
  check(`at depth ${CONFIG.MUTATION_DEPTH_MID}, every archetype arrives mid-stage wrong`, allMidWrong);
  check('mid-stage bear variants match MID_WRONGNESS', MID_WRONGNESS.bear.every((v) => seenMid.bear.has(v)) && seenMid.bear.size === MID_WRONGNESS.bear.length, [...seenMid.bear].join(', '));
  check('mid-stage bunny variants match MID_WRONGNESS', MID_WRONGNESS.bunny.every((v) => seenMid.bunny.has(v)) && seenMid.bunny.size === MID_WRONGNESS.bunny.length, [...seenMid.bunny].join(', '));
  check('mid-stage octopus variants match MID_WRONGNESS', MID_WRONGNESS.octopus.every((v) => seenMid.octopus.has(v)) && seenMid.octopus.size === MID_WRONGNESS.octopus.length, [...seenMid.octopus].join(', '));

  // At/after the overt threshold, EVERY archetype arrives wrong — undeniably.
  let allOvertWrong = true;
  const overtVariants = new Set();
  for (const key of ['bear', 'bunny', 'octopus']) {
    for (let t = 0; t < 300; t++) {
      const w = rollWrongness(key, CONFIG.MUTATION_DEPTH_2, Math.random);
      if (w === null) allOvertWrong = false; else overtVariants.add(w);
    }
  }
  check(`at depth ${CONFIG.MUTATION_DEPTH_2}, every archetype arrives overtly wrong`, allOvertWrong);
  check('overt variants match OVERT_WRONGNESS set', OVERT_WRONGNESS.every((v) => overtVariants.has(v)) && overtVariants.size === OVERT_WRONGNESS.length, [...overtVariants].join(', '));
  check('overt variants are distinct from mild variants', MILD_WRONGNESS.every((v) => !overtVariants.has(v)));
  check('overt variants are distinct from mid variants', Object.values(MID_WRONGNESS).flat().every((v) => !overtVariants.has(v)));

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

  // Ambient sound profile: lower, slower, darker, louder with depth.
  const a0 = ambienceProfile(0);
  const aMid = ambienceProfile(CONFIG.MUTATION_DEPTH_MID);
  const aDeep = ambienceProfile(CONFIG.MUTATION_DEPTH_2);
  check('ambienceProfile lowers the hum with depth', aMid.humHz < a0.humHz && aDeep.humHz <= aMid.humHz, `${a0.humHz.toFixed(1)} → ${aMid.humHz.toFixed(1)} → ${aDeep.humHz.toFixed(1)}`);
  check('ambienceProfile increases wobble with depth', aMid.wobbleHz > a0.wobbleHz && aDeep.wobbleHz >= aMid.wobbleHz, `${a0.wobbleHz.toFixed(2)} → ${aMid.wobbleHz.toFixed(2)} → ${aDeep.wobbleHz.toFixed(2)}`);
  check('ambienceProfile lowers the filter with depth', aMid.lowpassHz < a0.lowpassHz && aDeep.lowpassHz <= aMid.lowpassHz, `${a0.lowpassHz.toFixed(0)} → ${aMid.lowpassHz.toFixed(0)} → ${aDeep.lowpassHz.toFixed(0)}`);
  check('ambienceProfile raises gain with depth', aMid.gain > a0.gain && aDeep.gain >= aMid.gain, `${a0.gain.toFixed(3)} → ${aMid.gain.toFixed(3)} → ${aDeep.gain.toFixed(3)}`);
}

// =========================================================
console.log('\n=== TEST E: token economy (M3.2) ===');
{
  // Pure functions never mutate their input.
  const s0 = { tokens: 4, triesLeft: 5, depth: 2 };
  spendTry(s0); insertToken(s0); applyCatch(s0, 'octopus');
  check('transitions are pure (input untouched)', s0.tokens === 4 && s0.triesLeft === 5 && s0.depth === 2);

  check('a token buys 3 tries', CONFIG.TRIES_PER_TOKEN === 3);
  check('octopus refunds a token', tokenRefund('octopus') === 1);
  check('bear/bunny refund nothing', tokenRefund('bear') === 0 && tokenRefund('bunny') === 0);

  // spendTry: a drop costs exactly one try, nothing else.
  const s1 = spendTry({ tokens: 4, triesLeft: 5, depth: 0 });
  check('spending a try decrements tries only', s1.triesLeft === 4 && s1.tokens === 4 && s1.depth === 0);
  const spent = spendTry(spendTry({ tokens: 4, triesLeft: 1, depth: 0 }));
  check('a spent machine gives no negative tries', spent.triesLeft === 0);

  // insertToken: the offering — reload tries, spend a stash token, +1 depth.
  const ins = insertToken({ tokens: 4, triesLeft: 0, depth: 3 });
  check('insert reloads to 3 tries', ins.triesLeft === 3);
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
  g = insertToken(g);            // tokens 0, tries 3, depth 1
  g = applyCatch(g, 'octopus');  // tokens 1, depth 3
  check('funding loop: an octopus catch refills the token you just fed it', g.tokens === 1);
  check('funding loop: but the well is 3 deeper for the round-trip', g.depth === 3);
}

// =========================================================
console.log('\n=== TEST F: gameplay SFX descriptors (M5.2) ===');
{
  const REQUIRED = ['name', 'wave', 'freqs', 'stepDur', 'attack', 'decay', 'gain', 'lowpassHz', 'detuneCents', 'noiseMix', 'glide'];

  // Every event returns a well-formed descriptor.
  let allWellFormed = true;
  for (const name of SFX_NAMES) {
    const p = sfxProfile(name, 0);
    const ok = REQUIRED.every((k) => p[k] !== undefined) && Array.isArray(p.freqs) && p.freqs.length > 0 && p.name === name;
    if (!ok) allWellFormed = false;
  }
  check(`every SFX name yields a full descriptor (${SFX_NAMES.length} events)`, allWellFormed, SFX_NAMES.join(', '));

  // Unknown names fall back safely rather than throwing / returning junk.
  check('unknown event falls back to a valid descriptor', sfxProfile('nope', 0).name === 'drop');

  // Purity: repeated calls never mutate shared base state.
  const a1 = sfxProfile('catch', 0);
  const a2 = sfxProfile('catch', 0);
  check('sfxProfile is pure (depth 0 stable across calls)', a1.freqs[0] === a2.freqs[0] && a1 !== a2 && a1.freqs !== a2.freqs);
  sfxProfile('catch', CONFIG.MUTATION_DEPTH_2); // corrupt call must not bleed back
  check('a deep call does not corrupt the depth-0 descriptor', sfxProfile('catch', 0).freqs[0] === a1.freqs[0]);

  // Corruption is monotonic across depth (shallow -> mid -> overt): pitch sinks,
  // detune/wetness rise, filter darkens, tails smear. Same drift as the ambient
  // bed, so it never becomes a milestone sting.
  const c0 = sfxProfile('catch', 0);
  const cMid = sfxProfile('catch', CONFIG.MUTATION_DEPTH_MID);
  const cDeep = sfxProfile('catch', CONFIG.MUTATION_DEPTH_2);
  check('SFX pitch sinks with depth', cMid.freqs[0] < c0.freqs[0] && cDeep.freqs[0] <= cMid.freqs[0], `${c0.freqs[0].toFixed(0)} → ${cMid.freqs[0].toFixed(0)} → ${cDeep.freqs[0].toFixed(0)}`);
  check('SFX detune grows with depth', cMid.detuneCents > c0.detuneCents && cDeep.detuneCents >= cMid.detuneCents);
  check('SFX gets wetter with depth (noiseMix up)', cMid.noiseMix > c0.noiseMix && cDeep.noiseMix >= cMid.noiseMix);
  check('SFX filter darkens with depth', cMid.lowpassHz < c0.lowpassHz && cDeep.lowpassHz <= cMid.lowpassHz);
  check('SFX tails lengthen with depth', cMid.decay > c0.decay && cDeep.decay >= cMid.decay);
  check('SFX lowpass never collapses to zero', cDeep.lowpassHz >= 320);

  // Distinct events are actually distinct sounds.
  check('catch and miss are different sounds', JSON.stringify(sfxProfile('catch', 0).freqs) !== JSON.stringify(sfxProfile('miss', 0).freqs));
}

// =========================================================
console.log('\n=== TEST G: cabinet screen horror interjections (narrative layer) ===');
{
  // Pools exist, are non-empty, and Stage 3 is a different pool than Stage 2.
  check('stage2 pool is non-empty', Array.isArray(HORROR_LINES.stage2) && HORROR_LINES.stage2.length > 0);
  check('stage3 pool is non-empty', Array.isArray(HORROR_LINES.stage3) && HORROR_LINES.stage3.length > 0);
  const overlap = HORROR_LINES.stage2.filter((l) => HORROR_LINES.stage3.indexOf(l) !== -1);
  check('stage2 and stage3 lines never overlap', overlap.length === 0, overlap.join(', '));

  // Depth gating: nothing surfaces before Stage 2; the right pool surfaces after.
  const always0 = () => 0; // deterministic RNG → first element of whichever pool
  check('no horror line below Stage 2 (depth 0)', pickHorrorLine(0, always0) === null);
  check('no horror line at depth MUTATION_DEPTH-1', pickHorrorLine(CONFIG.MUTATION_DEPTH - 1, always0) === null);
  check('Stage 2 line surfaces in [MUTATION_DEPTH, MUTATION_DEPTH_2)',
    HORROR_LINES.stage2.indexOf(pickHorrorLine(CONFIG.MUTATION_DEPTH, always0)) !== -1);
  check('Stage 2 line still surfaces just below overt',
    HORROR_LINES.stage2.indexOf(pickHorrorLine(CONFIG.MUTATION_DEPTH_2 - 1, always0)) !== -1);
  check('Stage 3 line surfaces at/after MUTATION_DEPTH_2',
    HORROR_LINES.stage3.indexOf(pickHorrorLine(CONFIG.MUTATION_DEPTH_2, always0)) !== -1);

  // Deterministic under a seeded RNG; selector is pure (data not mutated).
  check('pickHorrorLine is deterministic under a fixed RNG',
    pickHorrorLine(CONFIG.MUTATION_DEPTH, always0) === pickHorrorLine(CONFIG.MUTATION_DEPTH, always0));
  const s2Len = HORROR_LINES.stage2.length;
  pickHorrorLine(CONFIG.MUTATION_DEPTH, () => 0.99);
  check('pickHorrorLine does not mutate the source pool', HORROR_LINES.stage2.length === s2Len);
}

console.log('\n=== TEST H: janitor bark script — beat-keyed plot driver (M6 voice) ===');
{
  check('janitor script is non-empty', Array.isArray(JANITOR_BARKS) && JANITOR_BARKS.length > 0);
  check('every bark has beat/text',
    JANITOR_BARKS.every((b) => typeof b.beat === 'string' && typeof b.text === 'string'));
  const beats = JANITOR_BARKS.map((b) => b.beat);
  check('bark beats are unique (one line per beat)', new Set(beats).size === beats.length);

  // The plot-driving beats the game fires all resolve to a line.
  const EXPECTED_BEATS = ['firstCatch', 'act2', 'firstPay', 'act3', 'endSafe', 'endDeep'];
  check('every expected story beat has a bark',
    EXPECTED_BEATS.every((be) => !!janitorBarkFor(be, [])), EXPECTED_BEATS.join(', '));

  // A beat only speaks once: after it's in the spoken set, it returns null.
  check('a beat is offered when unspoken', janitorBarkFor('act2', []) !== null);
  check('the same beat is silent once spoken', janitorBarkFor('act2', ['act2']) === null);

  // Unknown beats don't throw or invent a line.
  check('an unknown beat yields no bark', janitorBarkFor('nope', []) === null);

  // Purity: selector mutates neither the spoken list nor the script.
  const spoken = [];
  const beforeLen = JANITOR_BARKS.length;
  janitorBarkFor('dry', spoken);
  check('janitorBarkFor does not mutate the spoken set', spoken.length === 0);
  check('janitorBarkFor does not mutate the script', JANITOR_BARKS.length === beforeLen);

  // Whole script is reachable by firing each beat once.
  const said = EXPECTED_BEATS.map((be) => janitorBarkFor(be, [])).filter(Boolean);
  check('firing every beat once covers the whole script', said.length === JANITOR_BARKS.length);
}

// =========================================================
console.log('\n=== TEST I: the ending — dead-stop, branched at depth 14 (M7) ===');
{
  const D = CONFIG.MUTATION_DEPTH_2; // 14 — the point of no return

  // No ending while play can still continue.
  check('no ending with tries left', endingFor({ tokens: 0, triesLeft: 2, depth: 20 }, 'idle') === null);
  check('no ending with tokens left', endingFor({ tokens: 1, triesLeft: 0, depth: 20 }, 'idle') === null);

  // Dead (0/0) but the claw hasn't settled: a carried octopus could still refund.
  check('no ending until the claw is idle (carrying)', endingFor({ tokens: 0, triesLeft: 0, depth: 20 }, 'carrying') === null);
  check('no ending until the claw is idle (rising)', endingFor({ tokens: 0, triesLeft: 0, depth: 20 }, 'rising') === null);

  // Dead + idle: the branch is on depth.
  check('dead & idle & shallow → safe', endingFor({ tokens: 0, triesLeft: 0, depth: D - 1 }, 'idle') === 'safe');
  check('dead & idle at depth 0 → safe', endingFor({ tokens: 0, triesLeft: 0, depth: 0 }, 'idle') === 'safe');
  check('dead & idle at exactly 14 → deep (point of no return)', endingFor({ tokens: 0, triesLeft: 0, depth: D }, 'idle') === 'deep');
  check('dead & idle well past 14 → deep', endingFor({ tokens: 0, triesLeft: 0, depth: D + 8 }, 'idle') === 'deep');

  // Pure: endingFor reads state, never mutates it.
  const s = { tokens: 0, triesLeft: 0, depth: D };
  endingFor(s, 'idle');
  check('endingFor does not mutate state', s.tokens === 0 && s.triesLeft === 0 && s.depth === D);
}

// =========================================================
console.log(`\n=== RESULT: ${failures === 0 ? 'ALL TESTS PASSED' : failures + ' FAILURE(S)'} ===\n`);
process.exit(failures === 0 ? 0 : 1);
