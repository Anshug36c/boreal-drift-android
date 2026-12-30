// Boreal34 — Vehicle, Surface, Stage & Weather Configuration
window.BOREAL_CONFIG = (() => {
  'use strict';

  // 10 Physically Differentiated Road Surfaces
  const SURFACES = {
    asphalt_dry:  { id: 'asphalt_dry',  name: 'DRY ASPHALT',  mu: 1.05, roll: 0.012, bump: 0.15, spray: 0x999999, soundFreq: 1650, color: '#2b2d30' },
    asphalt_wet:  { id: 'asphalt_wet',  name: 'WET ASPHALT',  mu: 0.78, roll: 0.018, bump: 0.16, spray: 0xbdd7ee, soundFreq: 1200, color: '#1d2228' },
    concrete:     { id: 'concrete',     name: 'CONCRETE',     mu: 0.96, roll: 0.014, bump: 0.25, spray: 0xaaaaaa, soundFreq: 1500, color: '#5b5e63' },
    gravel:       { id: 'gravel',       name: 'GRAVEL',       mu: 0.72, roll: 0.032, bump: 0.65, spray: 0x9e9284, soundFreq: 620,  color: '#6b6258' },
    dirt:         { id: 'dirt',         name: 'DIRT',         mu: 0.68, roll: 0.038, bump: 0.72, spray: 0x7b634b, soundFreq: 540,  color: '#5a4938' },
    sand:         { id: 'sand',         name: 'SAND',         mu: 0.56, roll: 0.062, bump: 0.55, spray: 0xc8b48e, soundFreq: 480,  color: '#9c8a6b' },
    grass:        { id: 'grass',        name: 'GRASS',        mu: 0.52, roll: 0.048, bump: 0.85, spray: 0x5f7a4c, soundFreq: 450,  color: '#34472c' },
    mud:          { id: 'mud',          name: 'MUD',          mu: 0.44, roll: 0.078, bump: 0.90, spray: 0x4b3b2c, soundFreq: 380,  color: '#3b2e22' },
    snow:         { id: 'snow',         name: 'PACKED SNOW',  mu: 0.62, roll: 0.030, bump: 0.45, spray: 0xe6eff7, soundFreq: 760,  color: '#7d838a' },
    ice:          { id: 'ice',          name: 'BLACK ICE',    mu: 0.31, roll: 0.010, bump: 0.12, spray: 0xd0e9ff, soundFreq: 1480, color: '#2b3948' }
  };

  // Weather & Time-of-Day Presets
  const WEATHER = [
    { id: 'night_snow',   name: 'Night Snow',    sky: 0x05080d, fog: 0x090d14, fogD: 0.0085, hemiTop: 0x4e6788, hemiBot: 0x161210, moon: 0.42, snow: 1.0,  rain: 0.0, wind: 0.8, wet: 0.0, thunder: false },
    { id: 'blizzard',     name: 'Blizzard',      sky: 0x0a0f18, fog: 0x101824, fogD: 0.0145, hemiTop: 0x627a98, hemiBot: 0x1e2228, moon: 0.32, snow: 2.3,  rain: 0.0, wind: 2.4, wet: 0.0, thunder: false },
    { id: 'freezing_rain',name: 'Freezing Rain', sky: 0x06090e, fog: 0x0a0f16, fogD: 0.0102, hemiTop: 0x4a5e78, hemiBot: 0x11151b, moon: 0.35, snow: 0.35, rain: 1.6, wind: 1.4, wet: 0.85, thunder: false },
    { id: 'thunderstorm', name: 'Thunderstorm',  sky: 0x04060a, fog: 0x070a10, fogD: 0.0112, hemiTop: 0x3b4960, hemiBot: 0x0b0e12, moon: 0.20, snow: 0.0,  rain: 2.2, wind: 2.2, wet: 1.0, thunder: true },
    { id: 'heavy_fog',    name: 'Heavy Fog',     sky: 0x131a22, fog: 0x1c2530, fogD: 0.0185, hemiTop: 0x728496, hemiBot: 0x20242a, moon: 0.45, snow: 0.45, rain: 0.0, wind: 0.4, wet: 0.15, thunder: false },
    { id: 'dawn_clear',   name: 'Alpine Dawn',   sky: 0x2a3548, fog: 0x3a323b, fogD: 0.0058, hemiTop: 0xe6a788, hemiBot: 0x262a34, moon: 0.95, snow: 0.2,  rain: 0.0, wind: 0.5, wet: 0.0, thunder: false },
    { id: 'sunset_frost', name: 'Amber Sunset',  sky: 0x3c2224, fog: 0x4d2a24, fogD: 0.0064, hemiTop: 0xffa66b, hemiBot: 0x241d22, moon: 0.88, snow: 0.15, rain: 0.0, wind: 0.6, wet: 0.0, thunder: false }
  ];

  // 5 Original Rally Cars with Real Mechanical Specs
  const CARS = [
    {
      id: 'v30', short: 'V30', name: 'Valkyrie 30', hp: 178, tag: 'RWD · 1989',
      drivetrain: 'RWD', torqueSplitRear: 1.0,
      mass: 1140, wheelBase: 2.57, track: 1.44, cgHeight: 0.50,
      bodyLen: 4.18, bodyWid: 1.76, roofH: 0.56,
      peakTorque: 215, redline: 6800, idleRpm: 880,
      gearRatios: [3.83, 2.20, 1.40, 1.00, 0.81, 0.68], finalDrive: 3.91,
      cd: 0.34, downforce: 0.28, brakeBias: 0.62, maxBrake: 11800,
      springK: 28000, damperC: 3200,
      tyreGripScale: 1.00, lsdLock: 0.35,
      color: 0xe8edf2, accent: 0xe24624, finish: 'metallic',
      pitchBase: 58, cyl: 4, turbo: false
    },
    {
      id: 'k34', short: 'K34', name: 'Kestrel 34', hp: 215, tag: 'RWD · 1992',
      drivetrain: 'RWD', torqueSplitRear: 1.0,
      mass: 1380, wheelBase: 2.76, track: 1.50, cgHeight: 0.53,
      bodyLen: 4.58, bodyWid: 1.82, roofH: 0.58,
      peakTorque: 295, redline: 6600, idleRpm: 820,
      gearRatios: [4.20, 2.49, 1.66, 1.24, 1.00, 0.82], finalDrive: 3.46,
      cd: 0.31, downforce: 0.34, brakeBias: 0.60, maxBrake: 13400,
      springK: 31000, damperC: 3500,
      tyreGripScale: 1.03, lsdLock: 0.42,
      color: 0x344254, accent: 0xf59e0b, finish: 'metallic',
      pitchBase: 50, cyl: 6, turbo: true
    },
    {
      id: 't46', short: 'T46', name: 'Tundra 46', hp: 248, tag: 'RWD · 2001',
      drivetrain: 'RWD', torqueSplitRear: 1.0,
      mass: 1320, wheelBase: 2.72, track: 1.52, cgHeight: 0.49,
      bodyLen: 4.44, bodyWid: 1.86, roofH: 0.54,
      peakTorque: 310, redline: 7600, idleRpm: 900,
      gearRatios: [4.23, 2.53, 1.67, 1.23, 1.00, 0.83], finalDrive: 3.62,
      cd: 0.30, downforce: 0.52, brakeBias: 0.63, maxBrake: 14600,
      springK: 36000, damperC: 4100,
      tyreGripScale: 1.10, lsdLock: 0.48,
      color: 0xab2420, accent: 0xf8fafc, finish: 'clearcoat',
      pitchBase: 63, cyl: 6, turbo: false
    },
    {
      id: 'n39', short: 'N39', name: 'Nordic V8', hp: 286, tag: 'RWD · 1998',
      drivetrain: 'RWD', torqueSplitRear: 1.0,
      mass: 1520, wheelBase: 2.83, track: 1.54, cgHeight: 0.52,
      bodyLen: 4.70, bodyWid: 1.88, roofH: 0.57,
      peakTorque: 420, redline: 6400, idleRpm: 720,
      gearRatios: [4.23, 2.51, 1.67, 1.23, 1.00, 0.83], finalDrive: 3.15,
      cd: 0.29, downforce: 0.38, brakeBias: 0.60, maxBrake: 15200,
      springK: 33000, damperC: 3700,
      tyreGripScale: 1.05, lsdLock: 0.52,
      color: 0x1b3a63, accent: 0x60c5ff, finish: 'metallic',
      pitchBase: 41, cyl: 8, turbo: false
    },
    {
      id: 'brs', short: 'RS', name: 'Boreal RS', hp: 305, tag: 'AWD · 2004',
      drivetrain: 'AWD', torqueSplitRear: 0.62,
      mass: 1360, wheelBase: 2.54, track: 1.53, cgHeight: 0.48,
      bodyLen: 4.30, bodyWid: 1.88, roofH: 0.55,
      peakTorque: 407, redline: 7200, idleRpm: 920,
      gearRatios: [3.64, 2.38, 1.76, 1.35, 1.06, 0.84], finalDrive: 3.90,
      cd: 0.33, downforce: 0.68, brakeBias: 0.58, maxBrake: 15800,
      springK: 38000, damperC: 4400,
      tyreGripScale: 1.18, lsdLock: 0.55,
      color: 0x9aa8b8, accent: 0x38bdf8, finish: 'clearcoat',
      pitchBase: 55, cyl: 4, turbo: true
    }
  ];

  // 6 Sprint Stages with Surface Profiles & Weather Defaults
  const STAGES = [
    { id: 0, name: 'First Frost',    desc: 'Packed snow valley · sweeping warm-up', length: 2500, seed: 1047, curveScale: 0.86, hillAmp: 2.1, primarySurf: 'snow',        altSurf: 'ice',         altFreq: 0.14, weather: 'night_snow',    gold: 74,  silver: 92  },
    { id: 1, name: 'Crests & Jumps', desc: 'Rolling ridges · gravel & frost crests',  length: 4400, seed: 2281, curveScale: 1.02, hillAmp: 3.9, primarySurf: 'snow',        altSurf: 'gravel',      altFreq: 0.22, weather: 'heavy_fog',     gold: 122, silver: 148 },
    { id: 2, name: 'Serpentine',     desc: 'Tight alpine hairpins · heavy drift',     length: 3700, seed: 3391, curveScale: 1.28, hillAmp: 2.6, primarySurf: 'snow',        altSurf: 'ice',         altFreq: 0.26, weather: 'night_snow',    gold: 112, silver: 138 },
    { id: 3, name: 'White Field',    desc: 'Wide tundra · wet asphalt & black ice',   length: 5900, seed: 5113, curveScale: 0.96, hillAmp: 1.6, primarySurf: 'asphalt_wet', altSurf: 'ice',         altFreq: 0.34, weather: 'freezing_rain', gold: 158, silver: 192 },
    { id: 4, name: 'Black Forest',   desc: 'Dense pine corridor · thunderstorm wet',  length: 5100, seed: 7459, curveScale: 1.22, hillAmp: 2.9, primarySurf: 'gravel',      altSurf: 'mud',         altFreq: 0.22, weather: 'thunderstorm',  gold: 145, silver: 176 },
    { id: 5, name: 'Long Night',     desc: 'Endurance sprint · blizzard visibility',  length: 9300, seed: 8821, curveScale: 1.18, hillAmp: 3.4, primarySurf: 'snow',        altSurf: 'ice',         altFreq: 0.30, weather: 'blizzard',      gold: 248, silver: 298 }
  ];

  const GFX_PRESETS = {
    low:     { label: 'Low',     pixelRatio: 0.75, snow: 260,  trees: 1, fogScale: 1.15, dynamicLights: false, bloom: false },
    medium:  { label: 'Medium',  pixelRatio: 1.0,  snow: 500,  trees: 1, fogScale: 1.0,  dynamicLights: true,  bloom: false },
    high:    { label: 'High',    pixelRatio: 1.25, snow: 820,  trees: 2, fogScale: 1.0,  dynamicLights: true,  bloom: true  },
    ultra:   { label: 'Ultra',   pixelRatio: 1.5,  snow: 1200, trees: 3, fogScale: 0.94, dynamicLights: true,  bloom: true  },
    extreme: { label: 'Extreme', pixelRatio: 2.0,  snow: 1650, trees: 3, fogScale: 0.88, dynamicLights: true,  bloom: true  }
  };

  return { SURFACES, WEATHER, CARS, STAGES, GFX_PRESETS, ROAD_HALF_WIDTH: 6.4, SEG_LEN: 6.0 };
})();
