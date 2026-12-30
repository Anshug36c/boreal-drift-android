// Boreal34 — Main Orchestrator, Cameras, Weather FX, Telemetry & UI
(() => {
  'use strict';

  const CFG = window.BOREAL_CONFIG;
  const PHYS = window.BOREAL_PHYSICS;
  const AUD = window.BOREAL_AUDIO;
  const WORLD = window.BOREAL_WORLD;
  const VEH = window.BOREAL_VEHICLE;

  const state = {
    mode: 'sprint',
    stageIdx: 0,
    carIdx: 0,
    weatherIdx: 0,
    camMode: 2, // 0: Chase, 1: Hood, 2: Cockpit, 3: Bumper, 4: Cinematic
    gfx: 'high',
    lightsOn: true,
    wipersOn: true,
    autoGear: true,
    showHud: true,
    showFps: false,
    assists: { abs: true, tcs: true, esc: true },
    custom: { paintColor: null, finish: 'metallic', spoiler: 1, rideHeight: 0, camber: 0, powerStage: 0 },
    vols: { master: 0.65, engine: 0.95, exhaust: 0.85, tyres: 0.90, radio: 0.32 },
    seat: { fov: 68, y: 0, z: 0, speedFov: 14, shake: 1.0 },
    running: false,
    paused: false,
    finished: false,
    engineStarted: false,
    cranking: 0,
    timer: 0,
    dist: 0,
    score: 0,
    driftBank: 0,
    driftDist: 0,
    driftMult: 1,
    driftComboTimer: 0,
    spinToast: 0,
    topSpeedKmh: 0,
    shake: 0,
    impactFlash: 0,
    backfireTimer: 0,
    prevGear: 1,
    fresAngle: 0,
    fresVel: 0,
    lightningTimer: 4,
    lightningFlash: 0,
    cineAngle: 0
  };

  const sim = PHYS.createSimState();
  // Native Android bridges (tilt steering + haptic impacts)
  let nativeTiltSteer = 0;
  window.onBorealTilt = (v) => {
    nativeTiltSteer = Math.max(-1, Math.min(1, Number(v) || 0));
  };
  function triggerHaptic(ms) {
    try { if (window.BorealNative && window.BorealNative.vibrate) window.BorealNative.vibrate(ms); } catch {}
  }

  const keys = {};
  const touch = { left: false, right: false, gas: false, brake: false, hb: false };
  const STORAGE_KEY = 'boreal34_aaa_v3';
  const loadRec = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; } };
  const saveRec = (r) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(r)); } catch {} };
  const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t % 1) * 100)).padStart(2, '0')}`;
  const el = (id) => document.getElementById(id);

  // Renderer & Scene
  const canvas = el('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.36;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080d);
  scene.fog = new THREE.FogExp2(0x090d14, 0.0085);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.12, 390);
  const hemi = new THREE.HemisphereLight(0x4e6788, 0x161210, 0.58);
  const moon = new THREE.DirectionalLight(0xaad2ff, 0.44); moon.position.set(35, 85, -55);
  scene.add(hemi, moon);

  const world = WORLD.createWorld(scene);
  const vehicle = VEH.createVehicle(scene);

  // Weather Particles (Snow + Rain)
  const MAX_PART = 1700;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(MAX_PART * 3);
  for (let i = 0; i < MAX_PART; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 66;
    pPos[i * 3 + 1] = Math.random() * 24;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 66;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0xffe8c2, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false });
  const pPoints = new THREE.Points(pGeo, pMat);
  scene.add(pPoints);

  // Windshield 2D overlay
  const wsCanvas = el('windshield-canvas');
  const wsCtx = wsCanvas.getContext('2d');
  let wiperPhase = 0;
  const wsDrops = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.74, r: 1.2 + Math.random() * 3.0, a: 0.25 + Math.random() * 0.5 }));
  function resizeAll() {
    const pr = Math.min(window.devicePixelRatio || 1, CFG.GFX_PRESETS[state.gfx].pixelRatio);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    wsCanvas.width = window.innerWidth;
    wsCanvas.height = window.innerHeight;
  }
  resizeAll();
  window.addEventListener('resize', resizeAll);

  let activeStage = CFG.STAGES[0];
  let activeWeather = CFG.WEATHER[0];

  function applyWeather(w) {
    activeWeather = w;
    scene.background.setHex(w.sky);
    scene.fog.color.setHex(w.fog);
    scene.fog.density = w.fogD * CFG.GFX_PRESETS[state.gfx].fogScale;
    hemi.color.setHex(w.hemiTop);
    hemi.groundColor.setHex(w.hemiBot);
    moon.intensity = w.moon;
    pMat.color.setHex(w.rain > w.snow ? 0xbddcff : 0xffe8c2);
    pMat.size = w.rain > w.snow ? 0.11 : 0.17;
  }

  function applyGfx(presetKey) {
    state.gfx = presetKey;
    resizeAll();
    applyWeather(activeWeather);
    const btn = el('menu-btn-gfx');
    if (btn) btn.innerHTML = `Graphics: <strong>${CFG.GFX_PRESETS[presetKey].label}</strong>`;
    document.querySelectorAll('#gfx-modes .gfx-btn').forEach((b) => b.classList.toggle('active', b.dataset.gfx === presetKey));
  }

  // Renderers for Menu & Customization
  function renderCarStrip() {
    const host = el('car-list'); host.innerHTML = '';
    CFG.CARS.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'car-pill' + (i === state.carIdx ? ' active' : '');
      const hex = '#' + c.color.toString(16).padStart(6, '0');
      b.innerHTML = `<span class="sw" style="background:${hex}"></span><span>${c.name}</span>`;
      b.addEventListener('click', () => {
        state.carIdx = i;
        state.custom.paintColor = null;
        vehicle.build(CFG.CARS[i], state.custom);
        renderCarStrip();
      });
      host.appendChild(b);
    });
    const cur = CFG.CARS[state.carIdx];
    el('selected-car-spec').textContent = `${cur.name} · ${cur.drivetrain} · ${cur.hp} hp · ${cur.mass} kg`;
  }

  function renderStages() {
    const grid = el('stage-grid'); grid.innerHTML = '';
    const rec = loadRec();
    CFG.STAGES.forEach((st, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-item' + (i === state.stageIdx ? ' active' : '');
      const best = rec[`s_${st.id}`];
      b.innerHTML = `
        <div class="st-num">${i + 1}</div>
        <div class="st-info">
          <div class="st-name">${st.name}</div>
          <div class="st-desc">${st.desc}</div>
        </div>
        <div class="st-right">
          <div class="st-len">${(st.length / 1000).toFixed(1)} km</div>
          <div class="st-best">${best ? fmtTime(best) : '—'}</div>
        </div>
      `;
      b.addEventListener('click', () => { state.stageIdx = i; renderStages(); });
      grid.appendChild(b);
    });
    el('stage-foot-car').textContent = `${CFG.CARS[state.carIdx].name} · ${state.autoGear ? 'Automatic' : 'Manual'}`;
  }

  function renderWeatherSelect() {
    const host = el('weather-list'); if (!host) return; host.innerHTML = '';
    CFG.WEATHER.forEach((w, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn' + (i === state.weatherIdx ? ' active' : '');
      b.textContent = w.name;
      b.addEventListener('click', () => {
        state.weatherIdx = i;
        applyWeather(w);
        renderWeatherSelect();
      });
      host.appendChild(b);
    });
  }

  // Launch & Reset
  function launchWithLoader() {
    AUD.init(state.vols.master, state.vols.radio);
    const st = state.mode === 'sprint'
      ? CFG.STAGES[state.stageIdx]
      : { id: 99, name: 'Endless Rally', desc: 'Infinite dynamic rally', length: 999999, seed: Math.floor(Math.random() * 99999) + 100, curveScale: 1.05, hillAmp: 2.8, primarySurf: 'snow', altSurf: 'ice', altFreq: 0.24, weather: CFG.WEATHER[state.weatherIdx].id };
    activeStage = st;
    const wi = CFG.WEATHER.findIndex((x) => x.id === st.weather);
    if (wi >= 0 && state.mode === 'sprint') state.weatherIdx = wi;
    applyWeather(CFG.WEATHER[state.weatherIdx]);

    el('menu-screen').classList.add('hidden');
    el('stages-screen').classList.add('hidden');
    el('pause-screen').classList.add('hidden');
    el('finish-screen').classList.add('hidden');
    el('loading-stage').textContent = st.name;
    el('loading-fill').style.width = '20%';
    el('loading-screen').classList.remove('hidden');

    setTimeout(() => {
      el('loading-fill').style.width = '72%';
      world.reset(st, state.mode, CFG.GFX_PRESETS[state.gfx].trees);
      world.updateWindow(0, state.mode);
      vehicle.build(CFG.CARS[state.carIdx], state.custom);
    }, 80);

    setTimeout(() => {
      el('loading-fill').style.width = '100%';
      startSession();
      el('loading-screen').classList.add('hidden');
    }, 340);
  }

  function startSession() {
    const r0 = world.sample(2, state.mode);
    PHYS.resetSim(sim, r0.yaw, r0.y);
    state.running = true; state.paused = false; state.finished = false;
    state.engineStarted = false; state.cranking = 0;
    state.timer = 0; state.dist = 0; state.score = 0;
    state.driftBank = 0; state.driftDist = 0; state.driftMult = 1; state.driftComboTimer = 0;
    state.spinToast = 0; state.topSpeedKmh = 0; state.shake = 0; state.prevGear = 1;

    el('btn-cam').textContent = ['CHS', 'HOD', 'CKP', 'BMP', 'CIN'][state.camMode];
    el('pause-title').textContent = activeStage.name;
    el('hud-car-tag').textContent = CFG.CARS[state.carIdx].short;
    el('hud-dist-total').textContent = state.mode === 'sprint' ? `/ ${activeStage.length} m` : 'ENDLESS';
    el('hud').classList.remove('hidden');
    el('engine-prompt').classList.remove('hidden');
  }

  function finishSession() {
    state.finished = true; state.running = false;
    state.score += Math.floor(state.driftBank * state.driftMult);
    AUD.playChime(523, 0.14); setTimeout(() => AUD.playChime(659, 0.14), 120); setTimeout(() => AUD.playChime(784, 0.25), 240);
    const rec = loadRec();
    let medal = 'STAGE CLEARED';
    if (state.mode === 'sprint') {
      const k = `s_${activeStage.id}`;
      const isNew = !rec[k] || state.timer < rec[k];
      if (isNew) { rec[k] = state.timer; saveRec(rec); }
      if (state.timer <= activeStage.gold) medal = isNew ? '★ GOLD MEDAL · NEW RECORD' : '★ GOLD MEDAL';
      else if (state.timer <= activeStage.silver) medal = isNew ? '◆ SILVER MEDAL · NEW RECORD' : '◆ SILVER MEDAL';
      else medal = isNew ? '● FINISHED · NEW RECORD' : '● FINISHED';
      el('btn-next').classList.remove('hidden');
    } else el('btn-next').classList.add('hidden');
    el('finish-title').textContent = activeStage.name;
    el('finish-time').textContent = fmtTime(state.timer);
    el('finish-score').textContent = String(Math.floor(state.score));
    el('finish-top').textContent = `${Math.floor(state.topSpeedKmh)} km/h`;
    el('finish-dist').textContent = `${Math.floor(state.dist)} m`;
    el('finish-medal').textContent = medal;
    el('finish-screen').classList.remove('hidden');
  }

  // UI Bindings
  el('btn-endless').addEventListener('click', () => { state.mode = 'endless'; launchWithLoader(); });
  el('btn-sprint-open').addEventListener('click', () => { state.mode = 'sprint'; renderStages(); el('stages-screen').classList.remove('hidden'); });
  el('btn-close-stages').addEventListener('click', () => el('stages-screen').classList.add('hidden'));
  el('btn-launch-stage').addEventListener('click', launchWithLoader);
  el('menu-btn-gearbox').addEventListener('click', () => {
    state.autoGear = !state.autoGear;
    el('menu-btn-gearbox').innerHTML = `Gearbox: <strong>${state.autoGear ? 'automatic' : 'manual'}</strong>`;
    el('opt-gearbox').textContent = state.autoGear ? 'Automatic' : 'Manual';
  });
  el('menu-btn-gfx').addEventListener('click', () => {
    const ks = Object.keys(CFG.GFX_PRESETS);
    applyGfx(ks[(ks.indexOf(state.gfx) + 1) % ks.length]);
  });
  el('menu-btn-fs').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  });

  // Pause Tabs
  document.querySelectorAll('.p-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.p-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.p-pane').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      el(`pane-${tab.dataset.tab}`).classList.add('active');
    });
  });

  const bindRange = (id, vid, fmt, fn) => {
    const n = el(id); if (!n) return;
    n.addEventListener('input', (e) => { const v = Number(e.target.value); el(vid).textContent = fmt(v); fn(v); });
  };
  bindRange('vol-master', 'val-master', (v) => `${v}%`, (v) => state.vols.master = v / 100);
  bindRange('vol-engine', 'val-engine', (v) => `${v}%`, (v) => state.vols.engine = v / 100);
  bindRange('vol-exhaust', 'val-exhaust', (v) => `${v}%`, (v) => state.vols.exhaust = v / 100);
  bindRange('vol-tyres', 'val-tyres', (v) => `${v}%`, (v) => state.vols.tyres = v / 100);
  bindRange('vol-radio', 'val-radio', (v) => `${v}%`, (v) => state.vols.radio = v / 100);
  bindRange('seat-fov', 'val-fov', (v) => `${v}°`, (v) => state.seat.fov = v);
  bindRange('seat-y', 'val-seat-y', (v) => `${v} cm`, (v) => state.seat.y = v / 100);
  bindRange('seat-z', 'val-seat-z', (v) => `${v} cm`, (v) => state.seat.z = v / 100);
  bindRange('seat-speed-fov', 'val-speed-fov', (v) => `+${v}°`, (v) => state.seat.speedFov = v);
  bindRange('seat-shake', 'val-shake', (v) => `${v}%`, (v) => state.seat.shake = v / 100);

  // Customization bindings
  bindRange('cust-height', 'val-height', (v) => `${v} cm`, (v) => { state.custom.rideHeight = v; vehicle.build(CFG.CARS[state.carIdx], state.custom); });
  bindRange('cust-camber', 'val-camber', (v) => `${v}°`, (v) => { state.custom.camber = v; vehicle.build(CFG.CARS[state.carIdx], state.custom); });
  bindRange('cust-power', 'val-power', (v) => `Stage ${v}`, (v) => { state.custom.powerStage = v; });
  document.querySelectorAll('[data-paint]').forEach((b) => b.addEventListener('click', () => {
    state.custom.paintColor = Number(b.dataset.paint);
    vehicle.build(CFG.CARS[state.carIdx], state.custom);
  }));
  document.querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => {
    state.custom.finish = b.dataset.finish;
    vehicle.build(CFG.CARS[state.carIdx], state.custom);
  }));
  document.querySelectorAll('[data-spoiler]').forEach((b) => b.addEventListener('click', () => {
    state.custom.spoiler = Number(b.dataset.spoiler);
    vehicle.build(CFG.CARS[state.carIdx], state.custom);
  }));

  // Assists & toggles
  el('opt-hud').addEventListener('change', (e) => { state.showHud = e.target.checked; el('hud-tl').classList.toggle('hidden', !state.showHud); el('hud-bc').classList.toggle('hidden', !state.showHud); });
  el('opt-gearbox').addEventListener('click', () => { state.autoGear = !state.autoGear; el('opt-gearbox').textContent = state.autoGear ? 'Automatic' : 'Manual'; el('menu-btn-gearbox').innerHTML = `Gearbox: <strong>${state.autoGear ? 'automatic' : 'manual'}</strong>`; });
  el('opt-wipers').addEventListener('change', (e) => { state.wipersOn = e.target.checked; el('btn-wipers').classList.toggle('active', state.wipersOn); });
  el('opt-lights').addEventListener('change', (e) => { state.lightsOn = e.target.checked; el('btn-lights').classList.toggle('active', state.lightsOn); vehicle.setLights(state.lightsOn, sim.dmgLights); });
  el('opt-fps').addEventListener('change', (e) => { state.showFps = e.target.checked; el('hud-fps').classList.toggle('hidden', !state.showFps); });
  el('opt-abs').addEventListener('change', (e) => state.assists.abs = e.target.checked);
  el('opt-tcs').addEventListener('change', (e) => state.assists.tcs = e.target.checked);
  el('opt-esc').addEventListener('change', (e) => state.assists.esc = e.target.checked);
  el('btn-repair').addEventListener('click', () => { PHYS.repairSim(sim); vehicle.setLights(state.lightsOn, 0); AUD.playChime(580, 0.1); });

  document.querySelectorAll('#gfx-modes .gfx-btn').forEach((b) => b.addEventListener('click', () => {
    applyGfx(b.dataset.gfx);
    world.reset(activeStage, state.mode, CFG.GFX_PRESETS[state.gfx].trees);
    world.updateWindow(sim.s, state.mode);
  }));

  document.querySelectorAll('[data-radio]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-radio]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active'); AUD.init(state.vols.master, state.vols.radio);
    AUD.setRadioTrack(Number(b.dataset.radio));
    el('btn-radio').classList.toggle('active', Number(b.dataset.radio) > 0);
  }));
  el('radio-file').addEventListener('change', (e) => {
    const f = e.target.files?.[0]; if (f) { AUD.init(state.vols.master, state.vols.radio); AUD.playLocalFile(f, state.vols.radio); el('btn-radio').classList.add('active'); }
  });

  // HUD action buttons
  const cycleCam = () => {
    state.camMode = (state.camMode + 1) % 5;
    el('btn-cam').textContent = ['CHS', 'HOD', 'CKP', 'BMP', 'CIN'][state.camMode];
  };
  el('btn-cam').addEventListener('click', cycleCam);
  el('btn-wipers').addEventListener('click', () => { state.wipersOn = !state.wipersOn; el('btn-wipers').classList.toggle('active', state.wipersOn); el('opt-wipers').checked = state.wipersOn; });
  el('btn-lights').addEventListener('click', () => { state.lightsOn = !state.lightsOn; el('btn-lights').classList.toggle('active', state.lightsOn); el('opt-lights').checked = state.lightsOn; vehicle.setLights(state.lightsOn, sim.dmgLights); });
  el('btn-radio').addEventListener('click', () => { AUD.init(state.vols.master, state.vols.radio); const n = (window.BOREAL_AUDIO._t = ((window.BOREAL_AUDIO._t || 0) + 1) % 4); AUD.setRadioTrack(n); el('btn-radio').classList.toggle('active', n > 0); });
  el('btn-pause').addEventListener('click', () => togglePause(!state.paused));
  el('btn-pause-x').addEventListener('click', () => togglePause(false));
  el('btn-resume').addEventListener('click', () => togglePause(false));
  el('btn-restart').addEventListener('click', launchWithLoader);
  el('btn-menu').addEventListener('click', showMenu);
  el('btn-retry').addEventListener('click', launchWithLoader);
  el('btn-finish-menu').addEventListener('click', showMenu);
  el('btn-next').addEventListener('click', () => { if (state.mode === 'sprint') state.stageIdx = (state.stageIdx + 1) % CFG.STAGES.length; launchWithLoader(); });

  function togglePause(p) { if (state.running && !state.finished) { state.paused = p; el('pause-screen').classList.toggle('hidden', !p); } }
  function showMenu() {
    state.running = false; state.paused = false; state.finished = false;
    el('menu-screen').classList.remove('hidden'); el('hud').classList.add('hidden');
    el('pause-screen').classList.add('hidden'); el('finish-screen').classList.add('hidden');
    wsCanvas.classList.add('hidden');
  }

  const bindTouch = (id, key) => {
    const n = el(id); if (!n) return;
    const on = (e) => { e.preventDefault(); touch[key] = true; };
    const off = (e) => { e.preventDefault(); touch[key] = false; };
    n.addEventListener('touchstart', on, { passive: false }); n.addEventListener('touchend', off, { passive: false });
    n.addEventListener('touchcancel', off, { passive: false });
    n.addEventListener('mousedown', on); n.addEventListener('mouseup', off); n.addEventListener('mouseleave', off);
  };
  bindTouch('tc-left', 'left'); bindTouch('tc-right', 'right'); bindTouch('tc-gas', 'gas'); bindTouch('tc-brake', 'brake'); bindTouch('tc-hb', 'hb');

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyC') cycleCam();
    if (e.code === 'KeyV') el('btn-wipers').click();
    if (e.code === 'KeyL') el('btn-lights').click();
    if (e.code === 'KeyR' && state.running && !state.paused) {
      const r = world.sample(sim.s, state.mode);
      sim.lat = 0; sim.heading = r.yaw; sim.vx = 0; sim.vy *= 0.25; sim.yawRate = 0;
    }
    if (e.code === 'KeyE' && !state.autoGear && sim.gear < 6) sim.gear++;
    if (e.code === 'KeyQ' && !state.autoGear && sim.gear > 1) sim.gear--;
    if (e.code === 'Escape') togglePause(!state.paused);
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  // Main Animation & Simulation Loop
  let lastT = performance.now(), fpsF = 0, fpsT = 0;

  function stepWeather(dt) {
    world.followSky(vehicle.root.position.x, vehicle.root.position.z);
    const activeN = Math.min(MAX_PART, CFG.GFX_PRESETS[state.gfx].snow);
    pGeo.setDrawRange(0, activeN);
    const arr = pGeo.attributes.position.array;
    const isRain = activeWeather.rain > activeWeather.snow;
    const fall = isRain ? 18 * activeWeather.rain : 6.2 * Math.max(0.4, activeWeather.snow);
    const wind = activeWeather.wind * 1.4;
    for (let i = 0; i < activeN; i++) {
      arr[i * 3 + 1] -= fall * dt;
      arr[i * 3] += Math.sin(performance.now() * 0.001 + i) * wind * dt;
      if (arr[i * 3 + 1] < -2) {
        arr[i * 3] = vehicle.root.position.x + (Math.random() - 0.5) * 64;
        arr[i * 3 + 1] = vehicle.root.position.y + 16 + Math.random() * 14;
        arr[i * 3 + 2] = vehicle.root.position.z + (Math.random() - 0.5) * 64;
      }
    }
    pGeo.attributes.position.needsUpdate = true;

    // Thunderstorm lightning flash
    if (activeWeather.thunder) {
      state.lightningTimer -= dt;
      if (state.lightningTimer <= 0) {
        state.lightningTimer = 4 + Math.random() * 9;
        state.lightningFlash = 0.22;
      }
      if (state.lightningFlash > 0) {
        state.lightningFlash -= dt;
        scene.background.setHex(0x28364d);
        hemi.intensity = 2.4;
      } else {
        scene.background.setHex(activeWeather.sky);
        hemi.intensity = 0.58;
      }
    }
  }

  function stepWindshield(dt) {
    if (state.camMode !== 2 || !state.running) { wsCanvas.classList.add('hidden'); return; }
    wsCanvas.classList.remove('hidden');
    const W = wsCanvas.width, H = wsCanvas.height;
    wsCtx.clearRect(0, 0, W, H);
    const isRain = activeWeather.rain > 0.4;
    for (const d of wsDrops) {
      d.y += dt * (isRain ? 0.09 + Math.abs(sim.speed) * 0.004 : 0.015 + Math.abs(sim.speed) * 0.001);
      if (d.y > 0.76) { d.y = Math.random() * 0.08; d.x = Math.random(); }
      const streak = Math.min(24, Math.abs(sim.speed) * (isRain ? 0.42 : 0.18));
      wsCtx.beginPath();
      wsCtx.arc(d.x * W, d.y * H, d.r, 0, Math.PI * 2);
      wsCtx.fillStyle = isRain ? `rgba(215,234,255,${d.a * 0.78})` : `rgba(255,236,204,${d.a})`;
      wsCtx.fill();
      if (streak > 1.8) {
        wsCtx.beginPath();
        wsCtx.moveTo(d.x * W, d.y * H);
        wsCtx.lineTo(d.x * W + (d.x - 0.5) * streak * 0.45, d.y * H - streak);
        wsCtx.strokeStyle = `rgba(255,236,204,${d.a * 0.35})`;
        wsCtx.lineWidth = Math.max(1, d.r * 0.55);
        wsCtx.stroke();
      }
    }
    if (state.wipersOn) {
      wiperPhase += dt * (isRain ? 4.4 : 3.0);
      const sw = (Math.sin(wiperPhase) * 0.5 + 0.5) * 1.15;
      wsCtx.strokeStyle = 'rgba(18,18,22,0.88)';
      wsCtx.lineWidth = Math.max(4, W * 0.0045); wsCtx.lineCap = 'round';
      for (const fx of [0.22, 0.68]) {
        const bx = W * fx, by = H * 0.76, len = H * 0.48;
        wsCtx.beginPath(); wsCtx.moveTo(bx, by);
        wsCtx.lineTo(bx + Math.cos(-Math.PI * 0.92 + sw) * len, by + Math.sin(-Math.PI * 0.92 + sw) * len);
        wsCtx.stroke();
      }
      for (const d of wsDrops) {
        if (d.y > 0.30 && d.y < 0.76 && Math.abs(Math.sin(wiperPhase)) < 0.14) d.a = 0.08;
        else d.a = Math.min(0.6, d.a + dt * 0.18);
      }
    }
  }

  function stepCamera(dt) {
    if (!state.running && !state.finished) {
      const r = world.sample(8, state.mode);
      vehicle.root.position.set(r.x, r.y + 0.04, r.z);
      vehicle.root.rotation.set(0, r.yaw, 0);
      vehicle.updateVisuals(sim, 0, 0, 0, 2, dt, false, 0);
      camera.fov = 68; camera.updateProjectionMatrix();
      camera.position.set(r.x - 0.28 * Math.cos(r.yaw), r.y + 1.18 + Math.sin(performance.now() * 0.0012) * 0.008, r.z + 0.28 * Math.sin(r.yaw));
      camera.lookAt(r.x + Math.sin(r.yaw) * 28, r.y + 0.96, r.z + Math.cos(r.yaw) * 28);
      vehicle.updateDash(sim, false, 0);
      return;
    }

    const sx = (Math.random() - 0.5) * state.shake;
    const sy = (Math.random() - 0.5) * state.shake;
    state.shake = Math.max(0, state.shake - dt * 1.9);
    if (state.impactFlash > 0) { state.impactFlash -= dt; el('fx-overlay').classList.add('impact'); }
    else el('fx-overlay').classList.remove('impact');

    const tf = state.seat.fov + Math.min(1, Math.abs(sim.speed) / 48) * state.seat.speedFov;
    camera.fov += (tf - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading);
    const rx = Math.cos(sim.heading), rz = -Math.sin(sim.heading);

    if (state.camMode === 2) {
      // Cockpit
      camera.position.set(
        vehicle.root.position.x + rx * -0.28 + fx * (0.04 + state.seat.z) + sx * 0.3,
        vehicle.root.position.y + 1.15 + state.seat.y + sim.heave + sy * 0.3,
        vehicle.root.position.z + rz * -0.28 + fz * (0.04 + state.seat.z)
      );
      camera.lookAt(
        vehicle.root.position.x + fx * 26 + rx * (sim.slipAngle * 2.4),
        vehicle.root.position.y + 0.92 + state.seat.y * 0.5 + sim.pitch * 4,
        vehicle.root.position.z + fz * 26 + rz * (sim.slipAngle * 2.4)
      );
      camera.rotation.z += Math.max(-0.07, Math.min(0.07, -sim.latG * 0.025 * state.seat.shake));
    } else if (state.camMode === 1) {
      // Hood
      camera.position.set(vehicle.root.position.x + fx * 1.15 + sx * 0.35, vehicle.root.position.y + 1.38 + sy * 0.35, vehicle.root.position.z + fz * 1.15);
      camera.lookAt(vehicle.root.position.x + fx * 28, vehicle.root.position.y + 0.85, vehicle.root.position.z + fz * 28);
    } else if (state.camMode === 3) {
      // Bumper
      camera.position.set(vehicle.root.position.x + fx * 2.15 + sx * 0.25, vehicle.root.position.y + 0.62 + sy * 0.25, vehicle.root.position.z + fz * 2.15);
      camera.lookAt(vehicle.root.position.x + fx * 30, vehicle.root.position.y + 0.55, vehicle.root.position.z + fz * 30);
    } else if (state.camMode === 4) {
      // Cinematic orbit
      state.cineAngle += dt * 0.42;
      camera.position.set(vehicle.root.position.x + Math.sin(state.cineAngle) * 8.2, vehicle.root.position.y + 2.6, vehicle.root.position.z + Math.cos(state.cineAngle) * 8.2);
      camera.lookAt(vehicle.root.position.x, vehicle.root.position.y + 0.9, vehicle.root.position.z);
    } else {
      // Chase
      camera.position.lerp(new THREE.Vector3(vehicle.root.position.x - fx * 7.2 + sx, vehicle.root.position.y + 3.0 + sy, vehicle.root.position.z - fz * 7.2), Math.min(1, dt * 9));
      camera.lookAt(vehicle.root.position.x + fx * 7, vehicle.root.position.y + 1.05, vehicle.root.position.z + fz * 7);
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;

    if (state.showFps) {
      fpsF++; fpsT += dt;
      if (fpsT >= 0.5) { el('hud-fps').textContent = `${Math.round(fpsF / fpsT)} FPS`; fpsF = 0; fpsT = 0; }
    }

    if (state.running && !state.paused) {
      const car = CFG.CARS[state.carIdx];
      const throttle = (keys['KeyW'] || keys['ArrowUp'] || touch.gas) ? 1 : 0;
      const brake = (keys['KeyS'] || keys['ArrowDown'] || touch.brake) ? 1 : 0;
      const btnSteer = ((keys['KeyA'] || keys['ArrowLeft'] || touch.left) ? 1 : 0) - ((keys['KeyD'] || keys['ArrowRight'] || touch.right) ? 1 : 0);
      const steer = Math.abs(btnSteer) > 0 ? btnSteer : (Math.abs(nativeTiltSteer) > 0.08 ? nativeTiltSteer : 0);
      const handbrake = (keys['Space'] || touch.hb) ? 1 : 0;

      if (!state.engineStarted) {
        if (throttle) {
          state.cranking += dt;
          sim.rpmNorm = Math.min(0.62, state.cranking * 0.95);
          if (state.cranking > 0.55) { state.engineStarted = true; state.cranking = 0; el('engine-prompt').classList.add('hidden'); AUD.playChime(320, 0.08); }
        } else { state.cranking = Math.max(0, state.cranking - dt * 1.5); sim.rpmNorm = Math.max(0, sim.rpmNorm - dt * 1.4); }
        vehicle.updateDash(sim, false, state.dist);
        AUD.update(sim, car, throttle, activeWeather, state.vols, state.camMode, state.running, state.paused, false, state.cranking);
      } else {
        state.timer += dt;
        const road = world.sample(sim.s, state.mode);
        const res = PHYS.step(sim, car, { throttle, brake, steer, handbrake, autoGear: state.autoGear }, road, dt, state.custom, state.assists, activeWeather);
        if (res.impactStrength > 0.14) {
          AUD.playImpact(res.impactStrength); triggerHaptic(Math.round(35 + res.impactStrength * 140));
          state.shake = Math.min(0.45, res.impactStrength * 0.45) * state.seat.shake;
          state.impactFlash = 0.28;
          vehicle.setLights(state.lightsOn, sim.dmgLights);
        }
        if (sim.gear > state.prevGear && throttle > 0.4) state.backfireTimer = 0.12;
        state.prevGear = sim.gear;
        if (state.backfireTimer > 0) state.backfireTimer -= dt;

        // Drift scoring & spin penalty
        if (res.slipDeg > 74 && Math.abs(sim.speed) > 10 && state.driftBank > 15) {
          state.spinToast = 1.6; state.driftBank = 0; state.driftDist = 0; state.driftMult = 1;
        } else if (res.slipDeg > 11 && Math.abs(sim.speed) > 10) {
          state.driftBank += res.slipDeg * Math.abs(sim.speed) * 0.38 * dt;
          state.driftDist += Math.abs(sim.speed) * dt;
          state.driftComboTimer = 1.35;
          state.driftMult = Math.min(6, 1 + Math.floor(state.driftBank / 340));
        } else if (state.driftComboTimer > 0) {
          state.driftComboTimer -= dt;
          if (state.driftComboTimer <= 0 && state.driftBank > 10) {
            state.score += Math.floor(state.driftBank * state.driftMult);
            state.driftBank = 0; state.driftDist = 0; state.driftMult = 1;
          }
        }
        if (state.spinToast > 0) state.spinToast -= dt;
        state.dist = Math.max(state.dist, sim.s);
        const kmh = Math.abs(sim.speed) * 3.6;
        if (kmh > state.topSpeedKmh) state.topSpeedKmh = kmh;

        // Update vehicle transform
        const nr = world.sample(sim.s, state.mode);
        vehicle.root.position.set(nr.x + Math.cos(nr.yaw) * sim.lat, nr.y + 0.04, nr.z - Math.sin(nr.yaw) * sim.lat);
        vehicle.root.rotation.set(sim.slopePitch, sim.heading, 0);

        const latG = Math.max(-0.65, Math.min(0.65, sim.latG * 0.4));
        state.fresVel += (-latG - state.fresAngle * 14 - state.fresVel * 2.8) * dt;
        state.fresAngle += state.fresVel * dt;

        vehicle.updateVisuals(sim, throttle, brake, handbrake, state.camMode, dt, state.backfireTimer > 0, state.fresAngle);
        vehicle.updateDash(sim, true, state.dist);
        AUD.update(sim, car, throttle, activeWeather, state.vols, state.camMode, state.running, state.paused, true, 0);
        world.updateWindow(sim.s, state.mode);

        // HUD updates
        el('hud-timer').textContent = fmtTime(state.timer);
        el('hud-dist').textContent = String(Math.floor(state.dist));
        el('hud-score').textContent = `${Math.floor(state.score)} points`;
        el('hud-speed').textContent = String(Math.floor(kmh));
        el('hud-gear').textContent = sim.speed < -0.5 ? 'R' : String(sim.gear);
        el('hud-rpm-bar').style.width = `${Math.floor(sim.rpmNorm * 100)}%`;
        el('hud-surface').textContent = `${sim.surface.name} · TYRE ${Math.round(sim.tyreTemp)}°C`;
        el('hud-assists').textContent = `${state.assists.abs ? 'ABS' : ''}${state.assists.tcs ? ' TCS' : ''}${state.assists.esc ? ' ESC' : ''}`.trim() || 'ASSISTS OFF';
        el('hud-dmg').textContent = sim.dmgBody > 0.05 ? `DMG ${Math.round(sim.dmgBody * 100)}%` : 'OK';
        el('hud-dmg').style.color = sim.dmgBody > 0.4 ? '#ef4444' : (sim.dmgBody > 0.1 ? '#fbbf24' : '#34d399');

        const dl = el('drift-live');
        if (state.driftBank > 12) {
          dl.classList.remove('hidden');
          el('dl-angle').textContent = `${Math.floor(res.slipDeg)}°`;
          el('dl-dist').textContent = `${state.driftDist.toFixed(1)} m`;
          el('dl-pts').textContent = `${Math.floor(state.driftBank)} × ${state.driftMult}`;
        } else dl.classList.add('hidden');
        el('spin-toast').classList.toggle('hidden', state.spinToast <= 0);

        if (state.mode === 'sprint' && sim.s >= activeStage.length) finishSession();
      }
    }

    stepWeather(dt);
    stepWindshield(dt);
    stepCamera(dt);
    vehicle.renderMirrors(renderer, state.camMode, sim);
    renderer.render(scene, camera);
  }

  // Boot
  world.reset(CFG.STAGES[0], 'sprint', CFG.GFX_PRESETS[state.gfx].trees);
  world.updateWindow(0, 'sprint');
  vehicle.build(CFG.CARS[0], state.custom);
  renderCarStrip();
  renderWeatherSelect();
  applyWeather(CFG.WEATHER[0]);
  requestAnimationFrame(animate);
})();
