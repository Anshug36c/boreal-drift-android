// Boreal34 — Advanced Automotive Physics Engine
// Pacejka-inspired tyre model, 4-corner suspension, weight transfer, drivetrain,
// aero, brake fade, tyre temperature, assists (ABS/TCS/ESC), and mechanical damage.
window.BOREAL_PHYSICS = (() => {
  'use strict';

  const G = 9.81;
  const RHO_AIR = 1.225;

  // Pacejka Magic Formula approximation: F = D * sin(C * atan(B*x - E*(B*x - atan(B*x))))
  function pacejka(slip, mu, loadN, B = 8.5, C = 1.45, E = 0.65) {
    const x = slip;
    const raw = Math.sin(C * Math.atan(B * x - E * (B * x - Math.atan(B * x))));
    // Subtle load sensitivity: heavier load slightly reduces peak mu
    const loadEff = mu * Math.max(0.74, 1.0 - (loadN - 3200) * 0.00003);
    return loadEff * loadN * raw;
  }

  // Normalized engine torque curve (0..1 RPM -> 0..1 torque factor)
  function torqueCurve(rpmNorm) {
    if (rpmNorm < 0.12) return 0.48;
    if (rpmNorm < 0.55) return 0.55 + ((rpmNorm - 0.12) / 0.43) * 0.45;
    if (rpmNorm < 0.80) return 1.0 - ((rpmNorm - 0.55) / 0.25) * 0.12;
    return Math.max(0.55, 0.88 - ((rpmNorm - 0.80) / 0.20) * 0.30);
  }

  function createSimState() {
    return {
      s: 2,
      lat: 0,
      speed: 0,
      vx: 0, // local lateral velocity (m/s)
      vy: 0, // local forward velocity (m/s)
      heading: 0,
      yawRate: 0,
      slipAngle: 0,
      slipRatio: 0,
      steer: 0,
      gear: 1,
      rpm: 0,
      rpmNorm: 0,
      boost: 0,
      clutch: 1,
      // Weight transfer & suspension 4-corner compression (FL, FR, RL, RR) in meters
      susp: [0, 0, 0, 0],
      suspVel: [0, 0, 0, 0],
      pitch: 0,
      roll: 0,
      heave: 0,
      longG: 0,
      latG: 0,
      // Tyre temps (C) & wear (0..1)
      tyreTemp: 28,
      tyreWear: 0,
      // Brakes
      brakeTemp: 35,
      brakeFade: 1.0,
      absActive: false,
      tcsActive: false,
      escActive: false,
      // Damage (0 = pristine, 1 = wrecked)
      dmgBody: 0,
      dmgEngine: 0,
      dmgAlign: 0,
      dmgLights: 0,
      // Scoring & Telemetry
      surface: window.BOREAL_CONFIG.SURFACES.snow,
      lastY: 0,
      slopePitch: 0
    };
  }

  function resetSim(sim, startYaw, startY = 0) {
    Object.assign(sim, createSimState());
    sim.heading = startYaw;
    sim.lastY = startY;
  }

  function repairSim(sim) {
    sim.dmgBody = 0;
    sim.dmgEngine = 0;
    sim.dmgAlign = 0;
    sim.dmgLights = 0;
    sim.tyreWear = 0;
    sim.brakeTemp = 40;
    sim.brakeFade = 1.0;
  }

  function step(sim, car, inputs, road, dt, tuning, assists, weather) {
    const surf = road.surf || window.BOREAL_CONFIG.SURFACES.snow;
    sim.surface = surf;

    // Off-road surface override
    const offRoad = Math.abs(sim.lat) > window.BOREAL_CONFIG.ROAD_HALF_WIDTH - 0.5;
    const effSurf = offRoad ? window.BOREAL_CONFIG.SURFACES.grass : surf;
    const wetPenalty = (weather && weather.wet > 0 && effSurf.id === 'asphalt_dry') ? (1 - weather.wet * 0.25) : 1.0;
    const muBase = effSurf.mu * car.tyreGripScale * wetPenalty * (1 - sim.tyreWear * 0.22);

    // Steering with speed-sensitive ratio + damage alignment pull
    const steerRatio = Math.max(0.42, 1.0 - Math.abs(sim.vy) / 88);
    const alignPull = sim.dmgAlign * 0.14;
    const targetSteer = inputs.steer * steerRatio + alignPull;
    sim.steer += (targetSteer - sim.steer) * Math.min(1, dt * 8.8);

    // Aerodynamics (Drag + Downforce)
    const speedMag = Math.abs(sim.vy);
    const v2 = speedMag * speedMag;
    const aeroDrag = 0.5 * RHO_AIR * car.cd * 2.1 * v2;
    const spoilerBonus = 1 + (tuning.spoiler || 0) * 0.18;
    const downforce = 0.5 * RHO_AIR * car.downforce * spoilerBonus * v2;

    // Normal axle loads with longitudinal weight transfer
    const totalWeight = car.mass * G + downforce;
    const baseFrontLoad = totalWeight * 0.52;
    const baseRearLoad = totalWeight * 0.48;
    const dLoadLong = (sim.longG * car.mass * car.cgHeight) / car.wheelBase;
    const loadF = Math.max(800, baseFrontLoad - dLoadLong);
    const loadR = Math.max(800, baseRearLoad + dLoadLong);

    // Drivetrain: Torque curve * gear ratio * final drive * engine power upgrade
    const powerMult = (1 + (tuning.powerStage || 0) * 0.10) * (1 - sim.dmgEngine * 0.38);
    const gearRatio = car.gearRatios[Math.max(0, Math.min(5, sim.gear - 1))];
    const wheelRadius = 0.335;
    const wheelRpm = (Math.abs(sim.vy) / (2 * Math.PI * wheelRadius)) * 60;
    const rawRpm = Math.max(car.idleRpm, wheelRpm * gearRatio * car.finalDrive);
    sim.rpm = Math.min(car.redline * 1.04, rawRpm);
    sim.rpmNorm = Math.max(0, Math.min(1, sim.rpm / car.redline));

    // Automatic transmission shifting
    if (inputs.autoGear) {
      if (sim.vy > 1 && sim.rpmNorm > 0.90 && sim.gear < 6) sim.gear++;
      else if (sim.rpmNorm < 0.38 && sim.gear > 1) sim.gear--;
    }

    // Turbo boost spool
    const targetBoost = (car.turbo && inputs.throttle > 0.25 && sim.rpmNorm > 0.38) ? Math.min(1, (sim.rpmNorm - 0.30) * 1.4) : 0;
    sim.boost += (targetBoost - sim.boost) * Math.min(1, dt * (targetBoost > sim.boost ? 3.2 : 5.5));
    const boostMult = 1 + sim.boost * 0.28;

    const engTorque = car.peakTorque * torqueCurve(sim.rpmNorm) * inputs.throttle * powerMult * boostMult;
    const engBrake = (inputs.throttle < 0.05 && sim.vy > 1.5) ? (car.peakTorque * 0.14 * gearRatio * car.finalDrive / wheelRadius) : 0;
    let driveForce = (engTorque * gearRatio * car.finalDrive * 0.88) / wheelRadius - engBrake;

    // Reverse gear handling
    if (inputs.brake > 0.2 && sim.vy < 0.6) {
      driveForce = -inputs.brake * 6200;
    }

    // TCS (Traction Control)
    sim.tcsActive = false;
    const maxRearTraction = muBase * loadR;
    if (assists.tcs && car.drivetrain === 'RWD' && driveForce > maxRearTraction * 1.04) {
      driveForce = maxRearTraction * 0.98;
      sim.tcsActive = true;
    }

    // Braking + Brake Temperature & Fade + ABS
    let brakeForce = 0;
    sim.absActive = false;
    if (inputs.brake > 0.05 && sim.vy > 0.6) {
      brakeForce = inputs.brake * car.maxBrake * sim.brakeFade;
      if (assists.abs && brakeForce > muBase * totalWeight * 0.98) {
        brakeForce = muBase * totalWeight * 0.96;
        sim.absActive = true;
      }
      sim.brakeTemp = Math.min(680, sim.brakeTemp + inputs.brake * speedMag * 1.15 * dt);
    } else {
      sim.brakeTemp = Math.max(35, sim.brakeTemp - (18 + speedMag * 0.8) * dt);
    }
    sim.brakeFade = sim.brakeTemp > 420 ? Math.max(0.58, 1 - (sim.brakeTemp - 420) / 700) : 1.0;

    // Handbrake locks rear tyres
    const hbForce = inputs.handbrake * (muBase * loadR * 1.15);

    // Longitudinal acceleration
    const rollingRes = effSurf.roll * totalWeight * Math.sign(sim.vy || 1);
    const totalLongF = driveForce - brakeForce * Math.sign(sim.vy) - hbForce * Math.sign(sim.vy) - aeroDrag * Math.sign(sim.vy) - (speedMag > 0.2 ? rollingRes : 0);
    const ay = totalLongF / car.mass;
    sim.longG = Math.max(-2.2, Math.min(2.2, ay / G));
    sim.vy += ay * dt;
    if (Math.abs(sim.vy) < 0.08 && inputs.throttle === 0 && inputs.brake === 0) sim.vy = 0;
    sim.vy = Math.max(-18, Math.min(72, sim.vy));

    // Pacejka lateral tyre forces (front & rear axles)
    const vSafe = Math.max(2.5, Math.abs(sim.vy));
    const frontSlip = Math.atan2(sim.vx + sim.yawRate * (car.wheelBase * 0.48), vSafe) - sim.steer * 0.62;
    const rearSlip = Math.atan2(sim.vx - sim.yawRate * (car.wheelBase * 0.52), vSafe);

    const rearMuScale = inputs.handbrake > 0.2 ? 0.36 : (sim.tcsActive ? 1.0 : (driveForce > maxRearTraction * 0.9 ? 0.68 : 1.0));
    const FyF = -pacejka(frontSlip, muBase, loadF, 8.8, 1.48, 0.60);
    const FyR = -pacejka(rearSlip, muBase * rearMuScale, loadR, 8.2, 1.42, 0.65);

    // Torque moment around CG + ESC stabilization
    const Iz = car.mass * (car.wheelBase * car.wheelBase + car.track * car.track) * 0.22;
    let mz = FyF * (car.wheelBase * 0.48) - FyR * (car.wheelBase * 0.52);

    sim.escActive = false;
    if (assists.esc && Math.abs(rearSlip) > 0.34 && inputs.handbrake < 0.2 && speedMag > 10) {
      mz += -Math.sign(sim.yawRate) * Math.abs(rearSlip) * 14500;
      sim.escActive = true;
    }

    const latAccel = (FyF + FyR) / car.mass - sim.yawRate * sim.vy;
    sim.vx += latAccel * dt;
    sim.vx *= Math.max(0.84, 1 - dt * 1.15); // natural damping
    sim.latG = Math.max(-2.4, Math.min(2.4, (FyF + FyR) / (car.mass * G)));

    sim.yawRate += (mz / Iz) * dt;
    sim.yawRate *= Math.max(0.82, 1 - dt * 2.1);
    if (speedMag < 0.5) sim.yawRate *= 0.4;
    sim.heading += sim.yawRate * dt;

    // Combined slip angle (for drift scoring & audio)
    sim.slipAngle = speedMag > 3 ? Math.atan2(sim.vx, vSafe) : 0;

    // Tyre temperature & wear
    const slipWork = Math.abs(sim.slipAngle) * speedMag;
    sim.tyreTemp = Math.min(130, Math.max(12, sim.tyreTemp + (slipWork * 0.38 - (sim.tyreTemp - 24) * 0.14) * dt));
    sim.tyreWear = Math.min(1, sim.tyreWear + slipWork * 0.00018 * dt);

    // Project local velocity onto road spline coordinates (s, lat)
    const relYaw = sim.heading - road.yaw;
    const worldFwd = sim.vy * Math.cos(relYaw) - sim.vx * Math.sin(relYaw);
    const worldLat = -sim.vy * Math.sin(relYaw) - sim.vx * Math.cos(relYaw);
    sim.s = Math.max(0, sim.s + worldFwd * dt);
    sim.lat += worldLat * dt;
    sim.speed = sim.vy;

    // 4-Corner Suspension heave/pitch/roll spring-damper response
    const roadBump = effSurf.bump * (speedMag / 35) * Math.sin(sim.s * 3.8);
    const targetPitch = -sim.longG * 0.032 + (sim.slopePitch * 0.4);
    const targetRoll = Math.max(-0.085, Math.min(0.085, sim.latG * 0.042));
    sim.pitch += (targetPitch - sim.pitch) * Math.min(1, dt * 8.5);
    sim.roll += (targetRoll - sim.roll) * Math.min(1, dt * 8.5);
    sim.heave += (roadBump * 0.028 - sim.heave) * Math.min(1, dt * 12);

    const dy = road.y - sim.lastY;
    sim.lastY = road.y;
    sim.slopePitch += (Math.max(-0.10, Math.min(0.10, -dy * 1.45)) - sim.slopePitch) * Math.min(1, dt * 7);

    // Barrier collision & damage calculation
    const maxLat = window.BOREAL_CONFIG.ROAD_HALF_WIDTH + 0.65;
    let impactStrength = 0;
    if (Math.abs(sim.lat) > maxLat) {
      sim.lat = Math.sign(sim.lat) * maxLat;
      impactStrength = Math.min(1, (Math.abs(worldLat) + speedMag * 0.25) / 28);
      if (impactStrength > 0.14) {
        sim.dmgBody = Math.min(1, sim.dmgBody + impactStrength * 0.22);
        sim.dmgEngine = Math.min(1, sim.dmgEngine + impactStrength * 0.09);
        sim.dmgAlign = Math.min(1, sim.dmgAlign + impactStrength * 0.11 * (Math.sign(sim.lat)));
        if (impactStrength > 0.45) sim.dmgLights = Math.min(1, sim.dmgLights + 0.35);
      }
      sim.vy *= 0.68;
      sim.vx *= -0.25;
      const nd = Math.atan2(Math.sin(road.yaw - sim.heading), Math.cos(road.yaw - sim.heading));
      sim.heading += nd * 0.38;
      sim.yawRate *= 0.3;
    }

    return { offRoad, impactStrength, slipDeg: Math.abs(sim.slipAngle) * 57.2958 };
  }

  return { createSimState, resetSim, repairSim, step };
})();
