(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeepClawAtmosphere = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  }

  function mixHex(a, b, t) {
    const m = (x, y) => Math.round(x + (y - x) * t);
    const [ar, ag, ab] = hexToRgb(a);
    const [br, bg, bb] = hexToRgb(b);
    return `rgb(${m(ar, br)}, ${m(ag, bg)}, ${m(ab, bb)})`;
  }

  function createAtmosphereController(opts) {
    const {
      rootStyle,
      bgEyes,
      config,
    } = opts;

    const eyeField = {
      nodes: [],
      nextShuffleAt: 0,
    };
    let lastBackdropKey = '';

    function randBetween(min, max) {
      return min + Math.random() * (max - min);
    }

    function depthToHorror(depth) {
      const startDepth = 1.5;
      const fullDepth = Math.max(startDepth + 1, config.MUTATION_DEPTH_2 - 1.5);
      const norm = clamp01((depth - startDepth) / (fullDepth - startDepth));
      return Math.pow(norm, 0.82);
    }

    function initEyes() {
      if (!bgEyes || eyeField.nodes.length > 0) return;
      const poolSize = 12;
      for (let i = 0; i < poolSize; i++) {
        const eye = document.createElement('span');
        eye.className = 'bg-eye';
        bgEyes.appendChild(eye);
        eyeField.nodes.push(eye);
      }
    }

    function shuffleEyes(horror, timeSec) {
      if (!bgEyes || eyeField.nodes.length === 0) return;
      if (timeSec < eyeField.nextShuffleAt) return;

      const maxVisible = Math.max(1, Math.floor(1 + horror * 9));
      const fadeOutChance = 0.22 + horror * 0.34;
      const appearChance = 0.2 + horror * 0.72;
      let visibleNow = eyeField.nodes.reduce((n, eye) => n + (eye.classList.contains('active') ? 1 : 0), 0);

      for (let i = 0; i < eyeField.nodes.length; i++) {
        const eye = eyeField.nodes[i];
        const reappearAt = Number(eye.dataset.reappearAt || '0');

        if (eye.classList.contains('active')) {
          if (Math.random() < fadeOutChance) {
            eye.classList.remove('active');
            eye.dataset.reappearAt = (timeSec + randBetween(0.16, 1.2 - horror * 0.6)).toFixed(2);
            visibleNow = Math.max(0, visibleNow - 1);
          }
          continue;
        }

        if (visibleNow >= maxVisible || timeSec < reappearAt || Math.random() > appearChance) {
          continue;
        }

        const x = randBetween(8, 92);
        const y = randBetween(8, 88);
        const w = randBetween(24, 66);
        const h = w * randBetween(0.5, 0.72);
        const scale = randBetween(0.74, 1.42 + horror * 0.38);
        const eyeOpacity = Math.min(0.98, (0.04 + Math.random() * 0.11) * (0.24 + horror * 1.9));

        eye.style.left = `${x.toFixed(2)}%`;
        eye.style.top = `${y.toFixed(2)}%`;
        eye.style.width = `${w.toFixed(1)}px`;
        eye.style.height = `${h.toFixed(1)}px`;
        eye.style.setProperty('--eye-s', scale.toFixed(3));
        eye.style.setProperty('--eye-o', eyeOpacity.toFixed(3));
        eye.classList.add('active');
        visibleNow++;
      }

      eyeField.nextShuffleAt = timeSec + randBetween(0.14, Math.max(0.26, 0.88 - horror * 0.54));
    }

    function updateBackdrop(horror, timeSec) {
      const top = mixHex('#fff4db', '#8ebec8', horror);
      const bottom = mixHex('#d8eeff', '#365d69', horror);
      const eyeAlpha = Math.max(0, (horror - 0.18) * 1.15);
      const tentAlpha = Math.max(0, (horror - 0.32) * 1.2);

      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 0.85 + horror * 2.6);
      const jitter = 0.5 + 0.5 * Math.sin(timeSec * 12.7 + Math.sin(timeSec * 1.9) * 2.2);
      const marqueeFlicker = clamp01(0.9 + horror * 0.05 + (0.015 + horror * 0.06) * (jitter - 0.5));
      const cabinetGlow = clamp01(0.05 + horror * 0.22 + (0.03 + horror * 0.16) * pulse);
      const driftX = Math.sin(timeSec * 0.23 + 0.7) * (2 + horror * 9);
      const driftY = Math.cos(timeSec * 0.19 + 1.4) * (1 + horror * 6);

      const key = `${top}|${bottom}|${eyeAlpha.toFixed(3)}|${tentAlpha.toFixed(3)}|${marqueeFlicker.toFixed(3)}|${cabinetGlow.toFixed(3)}|${driftX.toFixed(2)}|${driftY.toFixed(2)}`;
      if (key === lastBackdropKey) return;
      lastBackdropKey = key;

      rootStyle.setProperty('--bg-top', top);
      rootStyle.setProperty('--bg-bottom', bottom);
      rootStyle.setProperty('--horror', horror.toFixed(3));
      rootStyle.setProperty('--eye-alpha', eyeAlpha.toFixed(3));
      rootStyle.setProperty('--tentacle-alpha', tentAlpha.toFixed(3));
      rootStyle.setProperty('--marquee-flicker', marqueeFlicker.toFixed(3));
      rootStyle.setProperty('--cabinet-glow', cabinetGlow.toFixed(3));
      rootStyle.setProperty('--tentacle-drift-x', `${driftX.toFixed(2)}px`);
      rootStyle.setProperty('--tentacle-drift-y', `${driftY.toFixed(2)}px`);
      rootStyle.setProperty('--tentacle-sway', `${(Math.sin(timeSec * 0.55) * (1.4 + horror * 8)).toFixed(2)}deg`);

      shuffleEyes(horror, timeSec);
    }

    function drawDepthArtifacts(ctx, width, height, horror, amb, timeSec) {
      if (horror <= 0.08) return;

      const tentacleOpacity = (0.08 + horror * 0.26) * amb;
      if (horror > 0.3) {
        const swayL = Math.sin(timeSec * 0.72) * (2 + horror * 7);
        const swayR = Math.cos(timeSec * 0.61 + 1.2) * (2 + horror * 7);
        const riseL = Math.cos(timeSec * 0.38 + 0.6) * (1 + horror * 3);
        const riseR = Math.sin(timeSec * 0.35 + 2.0) * (1 + horror * 3);
        ctx.strokeStyle = `rgba(34, 91, 94, ${tentacleOpacity})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(42 + swayL * 0.35, height - 8 + riseL * 0.4);
        ctx.quadraticCurveTo(78 + swayL, height - 58 + riseL * 0.8, 120 + swayL * 1.25, height - 82 + riseL * 1.1);
        ctx.quadraticCurveTo(155 + swayL * 0.95, height - 104 + riseL * 1.25, 180 + swayL * 0.6, height - 132 + riseL * 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(width - 36 + swayR * 0.35, height - 8 + riseR * 0.4);
        ctx.quadraticCurveTo(width - 76 + swayR, height - 56 + riseR * 0.9, width - 126 + swayR * 1.2, height - 76 + riseR * 1.1);
        ctx.quadraticCurveTo(width - 166 + swayR * 0.95, height - 96 + riseR * 1.3, width - 210 + swayR * 0.65, height - 128 + riseR * 1.55);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }

    initEyes();

    return {
      depthToHorror,
      updateBackdrop,
      drawDepthArtifacts,
      clamp01,
    };
  }

  return { createAtmosphereController };
});
