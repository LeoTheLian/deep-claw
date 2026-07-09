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
    } = opts;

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
      }
      if (econ.depth >= config.MUTATION_DEPTH_MID) {
        emitOnce('depth-mid', 'The machine hums like it knows your name.', 1800);
      }
      if (econ.depth >= config.MUTATION_DEPTH_2) {
        emitOnce('depth-overt', 'Whatever this is, it is no longer pretending.', 1900);
      }
      if (econ.tokens <= 0 && econ.triesLeft <= 0) {
        emitOnce('dry', 'No tokens left. The cabinet waits in silence.', 1800);
      }
      if (clawState === 'carrying' && econ.depth >= config.MUTATION_DEPTH_MID && !seen.has('carry-mid')) {
        emitOnce('carry-mid', 'It feels heavier than it should.', 1200);
      }
    }

    return { update, setHint };
  }

  return { createPlotEngine };
});
