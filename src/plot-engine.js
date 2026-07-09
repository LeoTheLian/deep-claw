(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeepClawPlot = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function createPlotEngine(opts) {
    const {
      targetEl,
      config,
      showMessage,
      flashMessage,
      pickHorrorLine,
      speak,
      janitorBarkFor,
      now,
    } = opts;

    const clock = typeof now === 'function' ? now : function () { return Date.now(); };
    const rand = Math.random;

    // Timed horror-interjection scheduler (Act 2+). Decoupled from threshold
    // crossings on purpose — it never fires *because* depth changed, so hidden
    // depth stays deniable (DESIGN_DOC M2/M3). Idle-gated so it never stomps
    // live gameplay feedback.
    const HOLD_MS = 5200;        // stays lit ≥5s so the player notices
    const GAP_MIN_MS = 13000;
    const GAP_MAX_MS = 27000;
    let nextAt = null;

    function reschedule() {
      nextAt = clock() + GAP_MIN_MS + rand() * (GAP_MAX_MS - GAP_MIN_MS);
    }

    // Janitor = plot driver. He speaks once per named story beat, in play order.
    // No time cooldown and no routine chatter — sparseness comes from beats being
    // rare. Overlapping beats are handled downstream by the speak queue.
    const spokenBeats = [];

    function bark(beat, econ) {
      if (typeof speak !== 'function' || typeof janitorBarkFor !== 'function') return;
      const b = janitorBarkFor(beat, spokenBeats);
      if (!b) return;
      spokenBeats.push(beat);
      speak(b.text);
    }

    const seen = new Set();

    function setHint(text) {
      if (!targetEl) return;
      targetEl.textContent = text;
    }

    function emitOnce(key, text, msgMs) {
      if (seen.has(key)) return;
      seen.add(key);
      setHint(text);
      if (typeof showMessage === 'function') {
        showMessage(text, msgMs || 1600);
      }
    }

    function update(econ, clawState) {
      if (econ.depth >= config.MUTATION_DEPTH) {
        emitOnce('depth-mild', 'A seam blinks where thread should be.', 1700);
        bark('act2', econ); // the janitor drives the act transition
      }
      if (econ.depth >= config.MUTATION_DEPTH_MID) {
        emitOnce('depth-mid', 'The machine hums like it knows your name.', 1800);
      }
      if (econ.depth >= config.MUTATION_DEPTH_2) {
        emitOnce('depth-overt', 'Whatever this is, it is no longer pretending.', 1900);
        bark('act3', econ);
      }
      if (econ.tokens <= 0 && econ.triesLeft <= 0) {
        emitOnce('dry', 'No tokens left. The cabinet waits in silence.', 1800);
        // The janitor's dead-stop line now belongs to the ending sequence
        // (endSafe / endDeep), fired from the game once the claw settles.
      }
      if (clawState === 'carrying' && econ.depth >= config.MUTATION_DEPTH_MID && !seen.has('carry-mid')) {
        emitOnce('carry-mid', 'It feels heavier than it should.', 1200);
      }
    }

    // Per-frame: surface a random Lovecraftian line on the readout at a
    // randomized cadence, only while deep enough and only when the claw is idle.
    function tick(econ, clawState) {
      if (typeof flashMessage !== 'function' || typeof pickHorrorLine !== 'function') return;
      if (econ.depth < config.MUTATION_DEPTH) { nextAt = null; return; }
      if (clawState !== 'idle') return;
      if (nextAt === null) { reschedule(); return; } // don't fire the instant we get deep enough
      if (clock() < nextAt) return;
      const line = pickHorrorLine(econ.depth, rand);
      if (line) flashMessage(line, HOLD_MS);
      reschedule();
    }

    // Discrete gameplay beats the loop reports. Only the plot-driving ones speak,
    // and each maps to a once-only janitor beat: your first catch (the opening)
    // and the first time the machine pays you back (it shouldn't). Routine
    // catches, inserts, misses stay silent.
    function event(name, econ) {
      if (name === 'catch') bark('firstCatch', econ);
      else if (name === 'refund') bark('firstPay', econ);
      else if (name === 'end-safe') bark('endSafe', econ);
      else if (name === 'end-deep') bark('endDeep', econ);
    }

    return { update, tick, event, setHint };
  }

  return { createPlotEngine };
});
