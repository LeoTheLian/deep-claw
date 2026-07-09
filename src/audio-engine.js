(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DeepClawAudio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function createAudioController(opts) {
    const {
      soundBtn,
      ambienceProfile,
      getPhaseProfile,
      sfxProfile,
      onFailure,
    } = opts;

    const state = {
      enabled: true,
      supported: !!(window.AudioContext || window.webkitAudioContext),
      failed: false,
      ctx: null,
      master: null,
      lowpass: null,
      humA: null,
      humB: null,
      humGainA: null,
      humGainB: null,
      pulse: null,
      pulseGain: null,
      wobble: null,
      wobbleDepth: null,
      sfxBus: null,
      noiseBuffer: null,
      lastDepth: null,
      lastPhase: null,
      lastStep: null,
    };

    function disable(label) {
      state.enabled = false;
      state.failed = true;
      if (soundBtn) {
        soundBtn.textContent = label;
        soundBtn.disabled = true;
      }
      if (typeof onFailure === 'function') {
        onFailure();
      }
    }

    function ensure(depth) {
      if (!state.enabled || !state.supported || state.failed) return;

      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!state.ctx) {
          const ctx = new AudioCtx();
          const master = ctx.createGain();
          const lowpass = ctx.createBiquadFilter();
          const humA = ctx.createOscillator();
          const humB = ctx.createOscillator();
          const humGainA = ctx.createGain();
          const humGainB = ctx.createGain();
          const pulse = ctx.createOscillator();
          const pulseGain = ctx.createGain();
          const wobble = ctx.createOscillator();
          const wobbleDepth = ctx.createGain();

          humA.type = 'triangle';
          humB.type = 'sine';
          pulse.type = 'triangle';
          wobble.type = 'sine';
          lowpass.type = 'lowpass';
          humGainA.gain.value = 0;
          humGainB.gain.value = 0;
          pulseGain.gain.value = 0;
          master.gain.value = 0;
          wobbleDepth.gain.value = 0;

          wobble.connect(wobbleDepth);
          wobbleDepth.connect(humA.frequency);
          wobbleDepth.connect(humB.frequency);
          wobbleDepth.connect(pulse.frequency);
          humA.connect(humGainA);
          humB.connect(humGainB);
          pulse.connect(pulseGain);
          humGainA.connect(lowpass);
          humGainB.connect(lowpass);
          pulseGain.connect(lowpass);
          lowpass.connect(master);
          master.connect(ctx.destination);

          // Dedicated one-shot SFX bus, parallel to the ambient master so
          // event sounds keep their own level and aren't swallowed by the
          // drone's lowpass. Each shot builds short-lived nodes into this bus.
          const sfxBus = ctx.createGain();
          sfxBus.gain.value = 0.9;
          sfxBus.connect(ctx.destination);

          // Short shared noise buffer for the wet/organic component (noiseMix).
          const noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
          const noiseData = noiseBuffer.getChannelData(0);
          for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;

          humA.start();
          humB.start();
          pulse.start();
          wobble.start();

          state.ctx = ctx;
          state.master = master;
          state.lowpass = lowpass;
          state.humA = humA;
          state.humB = humB;
          state.humGainA = humGainA;
          state.humGainB = humGainB;
          state.pulse = pulse;
          state.pulseGain = pulseGain;
          state.wobble = wobble;
          state.wobbleDepth = wobbleDepth;
          state.sfxBus = sfxBus;
          state.noiseBuffer = noiseBuffer;
          state.lastDepth = null;
          state.lastPhase = null;
          state.lastStep = null;
        }

        if (state.ctx.state === 'suspended') {
          state.ctx.resume();
        }

        update(depth, true);
      } catch (err) {
        disable('Sound: Error');
        console.warn('Deep Claw ambience audio disabled after init failure.', err);
      }
    }

    function update(depth, force) {
      if (!state.ctx || !state.enabled || state.failed) return;

      try {
        const now = state.ctx.currentTime;
        const profile = ambienceProfile(depth);
        const phase = getPhaseProfile(depth, now);

        if (!force && state.lastDepth === depth && state.lastPhase === phase.phase && state.lastStep === phase.step) {
          return;
        }

        if (state.humA.type !== phase.leadType) state.humA.type = phase.leadType;
        if (state.humB.type !== phase.harmonyType) state.humB.type = phase.harmonyType;
        if (state.pulse.type !== phase.pulseType) state.pulse.type = phase.pulseType;

        state.humA.frequency.setTargetAtTime(phase.leadHz, now, 0.24);
        state.humB.frequency.setTargetAtTime(phase.harmonyHz, now, 0.27);
        state.pulse.frequency.setTargetAtTime(phase.pulseHz, now, 0.18);
        state.wobble.frequency.setTargetAtTime(profile.wobbleHz, now, 0.4);
        state.wobbleDepth.gain.setTargetAtTime(0.8 + profile.detuneHz * 0.35, now, 0.4);
        state.humA.detune.setTargetAtTime(0, now, 0.32);
        state.humB.detune.setTargetAtTime(-phase.detuneCents, now, 0.34);
        state.pulse.detune.setTargetAtTime(phase.detuneCents * 0.5, now, 0.34);
        state.lowpass.frequency.setTargetAtTime(Math.max(320, profile.lowpassHz + phase.lowpassBias), now, 0.4);
        state.humGainA.gain.setTargetAtTime(profile.gain * phase.gainLeadMul, now, 0.3);
        state.humGainB.gain.setTargetAtTime(profile.gain * phase.gainHarmonyMul, now, 0.33);
        state.pulseGain.gain.setTargetAtTime(profile.gain * phase.gainPulseMul, now, 0.21);
        state.master.gain.setTargetAtTime(profile.gain * phase.masterMul, now, 0.35);

        state.lastDepth = depth;
        state.lastPhase = phase.phase;
        state.lastStep = phase.step;
      } catch (err) {
        disable('Sound: Error');
        console.warn('Deep Claw ambience audio disabled after update failure.', err);
      }
    }

    // One-shot gameplay SFX. No-op unless audio is unlocked and enabled — by
    // the time in-loop events fire (grab/slip/catch), the player has already
    // pressed Drop, which called ensure() and unlocked the context.
    function play(name, depth) {
      if (!state.enabled || !state.supported || state.failed) return;
      if (!state.ctx || !state.sfxBus || typeof sfxProfile !== 'function') return;

      try {
        if (state.ctx.state === 'suspended') state.ctx.resume();

        const ctx = state.ctx;
        const now = ctx.currentTime;
        const p = sfxProfile(name, depth);

        const env = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = p.lowpassHz;
        env.connect(lp);
        lp.connect(state.sfxBus);

        const stepDur = p.stepDur;
        const total = p.attack + p.decay + stepDur * Math.max(1, p.freqs.length - 1);

        // Tonal core: stepped tones, or a glide between the first and last.
        const osc = ctx.createOscillator();
        osc.type = p.wave;
        osc.detune.value = p.detuneCents;
        const toneGain = ctx.createGain();
        toneGain.gain.value = 1 - Math.min(0.85, p.noiseMix);
        osc.connect(toneGain);
        toneGain.connect(env);

        if (p.glide && p.freqs.length >= 2) {
          osc.frequency.setValueAtTime(p.freqs[0], now);
          osc.frequency.linearRampToValueAtTime(p.freqs[p.freqs.length - 1], now + total);
        } else {
          p.freqs.forEach((f, i) => osc.frequency.setValueAtTime(f, now + i * stepDur));
        }

        // Wet/organic layer that grows with depth (noiseMix).
        let noise = null;
        if (p.noiseMix > 0.001 && state.noiseBuffer) {
          noise = ctx.createBufferSource();
          noise.buffer = state.noiseBuffer;
          noise.loop = true;
          const noiseGain = ctx.createGain();
          noiseGain.gain.value = Math.min(0.85, p.noiseMix);
          noise.connect(noiseGain);
          noiseGain.connect(env);
        }

        // Shared attack/decay envelope.
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(p.gain, now + p.attack);
        env.gain.exponentialRampToValueAtTime(0.0001, now + total);

        osc.start(now);
        osc.stop(now + total + 0.02);
        if (noise) {
          noise.start(now);
          noise.stop(now + total + 0.02);
        }
      } catch (err) {
        disable('Sound: Error');
        console.warn('Deep Claw SFX disabled after playback failure.', err);
      }
    }

    // Tiny per-character "voice" pluck for the janitor's typewriter reveal.
    // Kept very short and quiet so a stream of them reads as speech, not beeps.
    // Slightly lowered/detuned deeper in (bounded, no threshold constant) so his
    // voice wets with everything else without announcing a milestone.
    function blip(depth) {
      if (!state.enabled || !state.supported || state.failed) return;
      if (!state.ctx || !state.sfxBus) return;

      try {
        if (state.ctx.state === 'suspended') state.ctx.resume();
        const ctx = state.ctx;
        const now = ctx.currentTime;
        const sink = Math.min(0.32, Math.max(0, depth) * 0.02); // gentle, bounded

        const osc = ctx.createOscillator();
        osc.type = 'square';
        const base = 300 + Math.random() * 130; // jitter per glyph → speech texture
        osc.frequency.value = base * (1 - 0.5 * sink);
        osc.detune.value = 90 * sink;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        osc.connect(g);
        g.connect(state.sfxBus);
        osc.start(now);
        osc.stop(now + 0.07);
      } catch (err) {
        disable('Sound: Error');
        console.warn('Deep Claw voice blip disabled after playback failure.', err);
      }
    }

    function toggle(depth) {
      if (!state.supported || state.failed) return;
      state.enabled = !state.enabled;
      soundBtn.textContent = state.enabled ? 'Sound: On' : 'Sound: Off';
      if (state.enabled) {
        ensure(depth);
      } else if (state.master && state.ctx) {
        state.master.gain.setTargetAtTime(0, state.ctx.currentTime, 0.15);
      }
    }

    if (!state.supported && soundBtn) {
      soundBtn.disabled = true;
      soundBtn.textContent = 'Sound: N/A';
    }

    return {
      ensure,
      update,
      play,
      blip,
      toggle,
      get supported() { return state.supported; },
      get failed() { return state.failed; },
      get enabled() { return state.enabled; },
    };
  }

  return { createAudioController };
});
