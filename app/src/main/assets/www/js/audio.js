// Boreal34 — Multi-Bus Procedural Web Audio Engine + BT-01 Ambient Radio
window.BOREAL_AUDIO = (() => {
  'use strict';

  const a = {
    ctx: null, master: null, cabinFilter: null,
    engGain: null, exhGain: null, tyreGain: null, windGain: null, rainGain: null, radioGain: null,
    osc1: null, osc2: null, engFilter: null, exhOsc: null, exhFilter: null,
    turboOsc: null, turboGain: null, skidFilter: null,
    radioTimer: null, radioEl: null, radioTrack: 0,
    prevBoost: 0, prevThrottle: 0, prevGear: 1,
    ready: false
  };

  function init(volMaster = 0.65, volRadio = 0.32) {
    if (a.ready) {
      if (a.ctx.state === 'suspended') a.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = volMaster;
      master.connect(ctx.destination);

      // Cabin acoustic low-pass filter (muffled inside cockpit, open outside)
      const cabinFilter = ctx.createBiquadFilter();
      cabinFilter.type = 'lowpass';
      cabinFilter.frequency.value = 1800;
      cabinFilter.connect(master);

      // Engine harmonic synth
      const engGain = ctx.createGain(); engGain.gain.value = 0;
      const engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 340;
      const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth';
      const osc2 = ctx.createOscillator(); osc2.type = 'triangle';
      osc1.connect(engFilter); osc2.connect(engFilter); engFilter.connect(engGain); engGain.connect(cabinFilter);
      osc1.start(); osc2.start();

      // Exhaust sub-rumble
      const exhGain = ctx.createGain(); exhGain.gain.value = 0;
      const exhFilter = ctx.createBiquadFilter(); exhFilter.type = 'lowpass'; exhFilter.frequency.value = 210;
      const exhOsc = ctx.createOscillator(); exhOsc.type = 'square';
      exhOsc.connect(exhFilter); exhFilter.connect(exhGain); exhGain.connect(cabinFilter);
      exhOsc.start();

      // Turbo whine
      const turboOsc = ctx.createOscillator(); turboOsc.type = 'sine';
      const turboGain = ctx.createGain(); turboGain.gain.value = 0;
      turboOsc.connect(turboGain); turboGain.connect(cabinFilter);
      turboOsc.start();

      // Shared white noise buffer
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      const tyreSrc = ctx.createBufferSource(); tyreSrc.buffer = buf; tyreSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter(); skidFilter.type = 'bandpass'; skidFilter.frequency.value = 800; skidFilter.Q.value = 1.4;
      const tyreGain = ctx.createGain(); tyreGain.gain.value = 0;
      tyreSrc.connect(skidFilter); skidFilter.connect(tyreGain); tyreGain.connect(cabinFilter);
      tyreSrc.start();

      const windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 240;
      const windGain = ctx.createGain(); windGain.gain.value = 0.04;
      windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(cabinFilter);
      windSrc.start();

      const rainSrc = ctx.createBufferSource(); rainSrc.buffer = buf; rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter(); rainFilter.type = 'bandpass'; rainFilter.frequency.value = 2200; rainFilter.Q.value = 0.7;
      const rainGain = ctx.createGain(); rainGain.gain.value = 0;
      rainSrc.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(cabinFilter);
      rainSrc.start();

      const radioGain = ctx.createGain(); radioGain.gain.value = volRadio * 0.45;
      radioGain.connect(master);

      Object.assign(a, { ctx, master, cabinFilter, engGain, exhGain, tyreGain, windGain, rainGain, radioGain, osc1, osc2, engFilter, exhOsc, exhFilter, turboOsc, turboGain, skidFilter, ready: true });
      if (a.radioTrack > 0) setRadioTrack(a.radioTrack);
    } catch {}
  }

  function update(sim, car, throttle, weather, vols, camMode, running, paused, engineStarted, cranking) {
    if (!a.ready) return;
    const now = a.ctx.currentTime;
    a.master.gain.setTargetAtTime(paused ? vols.master * 0.25 : vols.master, now, 0.06);
    a.radioGain.gain.setTargetAtTime(vols.radio * 0.45, now, 0.08);
    // Interior muffled vs exterior bright
    a.cabinFilter.frequency.setTargetAtTime(camMode === 2 ? 1450 : 6200, now, 0.08);

    if (!running || !engineStarted) {
      if (cranking > 0) {
        const chug = Math.sin(now * 28) > 0 ? 1 : 0.35;
        a.osc1.frequency.setTargetAtTime(46 + chug * 18, now, 0.02);
        a.engGain.gain.setTargetAtTime(0.10 * chug * vols.engine, now, 0.02);
        a.exhGain.gain.setTargetAtTime(0.06 * chug * vols.exhaust, now, 0.02);
      } else {
        a.engGain.gain.setTargetAtTime(0, now, 0.08);
        a.exhGain.gain.setTargetAtTime(0, now, 0.08);
      }
      a.turboGain.gain.setTargetAtTime(0, now, 0.06);
      a.tyreGain.gain.setTargetAtTime(0, now, 0.08);
      a.rainGain.gain.setTargetAtTime(weather ? weather.rain * 0.06 : 0, now, 0.15);
      return;
    }

    const f = car.pitchBase + sim.rpmNorm * (car.pitchBase * 2.65);
    a.osc1.frequency.setTargetAtTime(f, now, 0.03);
    a.osc2.frequency.setTargetAtTime(f * (car.cyl === 8 ? 0.5 : 1.498), now, 0.03);
    a.engFilter.frequency.setTargetAtTime(220 + sim.rpmNorm * 880 + throttle * 360, now, 0.04);
    a.engGain.gain.setTargetAtTime((0.06 + throttle * 0.12 + sim.rpmNorm * 0.06) * vols.engine, now, 0.04);

    a.exhOsc.frequency.setTargetAtTime(f * 0.5, now, 0.035);
    a.exhFilter.frequency.setTargetAtTime(140 + throttle * 280 + sim.rpmNorm * 220, now, 0.04);
    a.exhGain.gain.setTargetAtTime((0.04 + throttle * 0.075) * vols.exhaust, now, 0.04);

    // Turbo spool & wastegate flutter on lift-off
    if (car.turbo) {
      a.turboOsc.frequency.setTargetAtTime(1450 + sim.boost * 1950, now, 0.05);
      a.turboGain.gain.setTargetAtTime(sim.boost * 0.045 * vols.exhaust, now, 0.05);
      if (a.prevThrottle > 0.5 && throttle < 0.1 && a.prevBoost > 0.45) playFlutter();
    } else {
      a.turboGain.gain.setTargetAtTime(0, now, 0.05);
    }

    // Exhaust pop on upshift
    if (sim.gear > a.prevGear && throttle > 0.4) playPop();
    a.prevGear = sim.gear;
    a.prevBoost = sim.boost;
    a.prevThrottle = throttle;

    // Surface-specific tyre slip & rolling noise
    const surfFreq = sim.surface?.soundFreq || 760;
    const slipMag = Math.min(1, Math.abs(sim.slipAngle) * 1.9) * Math.min(1, Math.abs(sim.speed) / 10);
    const roll = Math.min(0.09, Math.abs(sim.speed) / 620);
    a.skidFilter.frequency.setTargetAtTime(surfFreq, now, 0.06);
    a.tyreGain.gain.setTargetAtTime((slipMag * 0.22 + roll) * vols.tyres, now, 0.05);

    a.windGain.gain.setTargetAtTime(0.03 + Math.min(0.18, (Math.abs(sim.speed) / 62) * 0.15) * (weather ? Math.max(0.7, weather.wind * 0.65) : 1), now, 0.1);
    a.rainGain.gain.setTargetAtTime(weather ? weather.rain * 0.085 : 0, now, 0.15);
  }

  function playPop() {
    if (!a.ready) return;
    const now = a.ctx.currentTime;
    const o = a.ctx.createOscillator(), g = a.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(160, now); o.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    o.connect(g); g.connect(a.cabinFilter); o.start(now); o.stop(now + 0.11);
  }

  function playFlutter() {
    if (!a.ready) return;
    const now = a.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.065;
      const o = a.ctx.createOscillator(), g = a.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(2100 - i * 190, t);
      g.gain.setValueAtTime(0.045 * (1 - i * 0.2), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o.connect(g); g.connect(a.cabinFilter); o.start(t); o.stop(t + 0.055);
    }
  }

  function playImpact(strength = 0.6) {
    if (!a.ready) return;
    const now = a.ctx.currentTime;
    const o = a.ctx.createOscillator(), g = a.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(118, now); o.frequency.exponentialRampToValueAtTime(30, now + 0.21);
    g.gain.setValueAtTime(Math.min(0.4, strength * 0.38), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    o.connect(g); g.connect(a.master); o.start(now); o.stop(now + 0.25);
  }

  function playChime(freq = 660, dur = 0.14) {
    if (!a.ready) return;
    const now = a.ctx.currentTime;
    const o = a.ctx.createOscillator(), g = a.ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(a.master); o.start(now); o.stop(now + dur + 0.02);
  }

  const RADIO_NAMES = ['Off', 'Night Drive (Synth)', 'Sub-Zero Pulse', 'Pine Static (Lo-Fi)'];
  function stopRadio() {
    if (a.radioTimer) { clearInterval(a.radioTimer); a.radioTimer = null; }
    if (a.radioEl) { a.radioEl.pause(); a.radioEl = null; }
  }
  function setRadioTrack(id) {
    stopRadio();
    a.radioTrack = id;
    const nm = document.getElementById('radio-track-name');
    if (nm) nm.textContent = RADIO_NAMES[id] || 'Local File';
    if (id === 0 || !a.ready) return;
    const chords = id === 1
      ? [[110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [98, 146.8, 196, 246.9], [82.4, 123.5, 164.8, 196]]
      : id === 2
        ? [[98, 146.8, 196], [116.5, 174.6, 233], [130.8, 196, 261.6], [110, 164.8, 220]]
        : [[130.8, 164.8, 196, 246.9], [110, 146.8, 174.6, 220]];
    let step = 0;
    const play = () => {
      if (!a.ready || a.radioTrack !== id) return;
      const now = a.ctx.currentTime;
      const ch = chords[step++ % chords.length];
      for (const f of ch) {
        const o = a.ctx.createOscillator(), fl = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
        o.type = id === 2 ? 'sawtooth' : 'sine'; o.frequency.setValueAtTime(f, now);
        fl.type = 'lowpass'; fl.frequency.value = id === 2 ? 480 : 620;
        g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.11, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
        o.connect(fl); fl.connect(g); g.connect(a.radioGain);
        o.start(now); o.stop(now + 2.45);
      }
    };
    play();
    a.radioTimer = setInterval(play, 2400);
  }
  function playLocalFile(file, vol) {
    stopRadio();
    const url = URL.createObjectURL(file);
    const el = new Audio(url); el.loop = true; el.volume = vol; el.play().catch(() => {});
    a.radioEl = el;
    const nm = document.getElementById('radio-track-name');
    if (nm) nm.textContent = file.name.slice(0, 26);
  }

  return { init, update, playImpact, playChime, setRadioTrack, playLocalFile, RADIO_NAMES };
})();
