// Procedural WebAudio for «سپرِ پارس» — no audio files needed.
export function createAudio() {
  let ctx = null;
  let master = null;
  let ambientGain = null;
  let enabled = true;
  let unlocked = false;
  let noiseBuf = null;
  let ambientNodes = [];
  let pendingLaunch = 0; // launch happened while audio was still locked by the browser
  const PENDING_MS = 6000;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    // shared white-noise buffer (2s)
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function noiseSource() {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    return s;
  }

  function startAmbient() {
    if (!ctx || ambientNodes.length) return;
    const now = ctx.currentTime;
    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0;
    ambientGain.gain.linearRampToValueAtTime(enabled ? 0.5 : 0, now + 2.2);
    ambientGain.connect(master);

    // --- low desert wind (filtered noise) ---
    const wind = noiseSource();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    wind.connect(windFilter).connect(windGain).connect(ambientGain);

    // slow LFO on wind filter + gain
    const lfo1 = ctx.createOscillator();
    lfo1.frequency.value = 0.07;
    const lfo1Gain = ctx.createGain();
    lfo1Gain.gain.value = 170;
    lfo1.connect(lfo1Gain).connect(windFilter.frequency);

    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.11;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 0.06;
    lfo2.connect(lfo2Gain).connect(windGain.gain);

    // --- low drone pad (distant tension) ---
    const padGain = ctx.createGain();
    padGain.gain.value = 0.07;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;
    padFilter.Q.value = 0.8;
    padFilter.connect(padGain).connect(ambientGain);

    [55, 82.4, 110.4].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      o.detune.value = (i - 1) * 6;
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.12 : 0.3;
      o.connect(g).connect(padFilter);
      o.start();
      ambientNodes.push(o);
    });

    // breathing pad gain
    const lfo3 = ctx.createOscillator();
    lfo3.frequency.value = 0.05;
    const lfo3Gain = ctx.createGain();
    lfo3Gain.gain.value = 0.025;
    lfo3.connect(lfo3Gain).connect(padGain.gain);

    wind.start();
    lfo1.start(); lfo2.start(); lfo3.start();
    ambientNodes.push(wind, lfo1, lfo2, lfo3);
  }

  function unlock() {
    if (!ensure()) return;
    if (!unlocked) {
      unlocked = true;
      startAmbient();
    }
    if (ctx.state === 'suspended') ctx.resume().then(flushPending).catch(() => {});
    else flushPending();
  }

  function setEnabled(v) {
    enabled = !!v;
    if (!enabled) pendingLaunch = 0;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (ambientGain) {
      ambientGain.gain.cancelScheduledValues(now);
      ambientGain.gain.setTargetAtTime(enabled ? 0.5 : 0, now, 0.25);
    }
  }

  function ui(kind = 'tap') {
    if (!enabled || !ensure() || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    let f0 = 620, f1 = 420, dur = 0.09, vol = 0.07;
    if (kind === 'back') { f0 = 420; f1 = 300; }
    if (kind === 'heavy') { f0 = 190; f1 = 70; dur = 0.22; vol = 0.14; }
    if (kind === 'toggle') { f0 = 760; f1 = 900; dur = 0.06; vol = 0.05; }
    o.type = kind === 'heavy' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  // missile ignition whoosh + launch rumble — always fades out and cuts off within `dur` s
  function playWhoosh(delay = 0, dur = 2.2) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(180, t0);
    bp.frequency.exponentialRampToValueAtTime(1500, t0 + Math.min(0.6, dur * 0.32));
    bp.frequency.exponentialRampToValueAtTime(260, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.17, t0 + 0.09);
    g.gain.setValueAtTime(0.17, t0 + Math.min(0.9, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);

    // low rumble, ends slightly earlier so the tail cuts cleanly
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(64, t0);
    o.frequency.exponentialRampToValueAtTime(32, t0 + Math.min(1.8, dur));
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(0.13, t0 + 0.12);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(1.9, dur));
    o.connect(og).connect(master);
    o.start(t0);
    o.stop(t0 + Math.min(1.95, dur) + 0.05);
  }

  function flushPending() {
    if (!pendingLaunch) return;
    const age = performance.now() - pendingLaunch;
    if (age > PENDING_MS || !enabled) { pendingLaunch = 0; return; }
    if (!ctx || ctx.state !== 'running') return; // still locked — unlock() will call again
    pendingLaunch = 0;
    playWhoosh(0, Math.max(1.2, 2.2 - age / 1000));
  }

  function whoosh() {
    if (!enabled || !ensure() || !noiseBuf) return;
    if (ctx.state === 'running') {
      pendingLaunch = 0;
      playWhoosh(0, 2.2);
      return;
    }
    // Browser autoplay lock: remember this launch briefly; the first tap within
    // PENDING_MS unlocks audio and plays the whoosh once (then it cuts off).
    pendingLaunch = performance.now();
    try { ctx.resume().then(flushPending).catch(() => {}); } catch (e) { /* stays pending for unlock() */ }
  }

  // distant burst boom
  function boom() {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    src.connect(lp).connect(g).connect(master);
    src.start(now);
    src.stop(now + 1.2);

    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(64, now);
    o.frequency.exponentialRampToValueAtTime(30, now + 0.7);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.18, now + 0.03);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    o.connect(og).connect(master);
    o.start(now);
    o.stop(now + 1.0);
  }

  // jet flyby
  function flyby() {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(380, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 3.2);
    bp.frequency.exponentialRampToValueAtTime(260, now + 6.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 2.4);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 6.6);
    src.connect(bp).connect(g).connect(master);
    src.start(now);
    src.stop(now + 6.7);
  }

  return { unlock, setEnabled, ui, whoosh, boom, flyby };
}
