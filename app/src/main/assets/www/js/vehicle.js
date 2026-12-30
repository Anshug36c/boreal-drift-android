// Boreal34 — Reference-Matched Multi-Panel Exterior & First-Person Winter Rally Cockpit
window.BOREAL_VEHICLE = (() => {
  'use strict';

  function makeDashGrainTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0e0f11'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
      const v = 14 + Math.random() * 20;
      g.fillStyle = `rgb(${v},${v},${v + 2})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1.5);
    return t;
  }

  function createVehicle(scene) {
    const root = new THREE.Group();
    scene.add(root);
    let body = new THREE.Group();
    let cockpit = new THREE.Group();
    let wheels = [];
    let steerGrp = null;
    let freshener = null;
    let brakeMat = null;
    let backfireMesh = null;
    let headL = null, headR = null, barSpot = null, barMesh = null, dashLight = null;
    let cones = [];
    let pedalGas = null, pedalBrake = null;

    // Real-time Mirror RenderTarget (updated periodically for smooth 60 FPS on Android)
    const mirrorRT = new THREE.WebGLRenderTarget(256, 128, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mirrorCam = new THREE.PerspectiveCamera(58, 2.0, 0.3, 180);
    const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorRT.texture });
    let mirrorFrame = 0;

    // Live analog orange-amber instrument cluster
    const dashCanvas = document.createElement('canvas');
    dashCanvas.width = 512; dashCanvas.height = 192;
    const dashCtx = dashCanvas.getContext('2d');
    const dashTex = new THREE.CanvasTexture(dashCanvas);
    const dashGrainTex = makeDashGrainTexture();

    function drawGauge(ctx, cx, cy, r, norm, label, maxN, step) {
      ctx.save();
      const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      grad.addColorStop(0, '#180c06'); grad.addColorStop(1, '#080504');
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,108,42,0.52)'; ctx.stroke();

      const sa = Math.PI * 0.78, ea = Math.PI * 2.22;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, a = sa + t * (ea - sa), maj = i % 3 === 0;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * (maj ? 0.74 : 0.84), cy + Math.sin(a) * r * (maj ? 0.74 : 0.84));
        ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
        ctx.strokeStyle = (label === 'RPM' && t > 0.82) ? '#ef4444' : '#ff8038';
        ctx.lineWidth = maj ? 2.6 : 1.2; ctx.stroke();
        if (maj && step) {
          ctx.fillStyle = '#ff9d5c'; ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(Math.round((t * maxN) / step) * step), cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58);
        }
      }
      ctx.fillStyle = 'rgba(255,148,88,0.75)'; ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center'; ctx.fillText(label, cx, cy + r * 0.38);

      const na = sa + Math.max(0, Math.min(1, norm)) * (ea - sa);
      ctx.beginPath(); ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
      ctx.lineTo(cx + Math.cos(na) * r * 0.82, cy + Math.sin(na) * r * 0.82);
      ctx.strokeStyle = '#ff5722'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fillStyle = '#ff6d30'; ctx.fill();
      ctx.restore();
    }

    function updateDash(sim, started, dist) {
      const ctx = dashCtx;
      ctx.fillStyle = '#060505'; ctx.fillRect(0, 0, 512, 192);
      drawGauge(ctx, 142, 100, 76, (Math.abs(sim.speed) * 3.6) / 240, 'KM/H', 240, 30);
      drawGauge(ctx, 370, 100, 76, sim.rpmNorm, 'RPM', 8, 1);

      ctx.fillStyle = '#ff6d30'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
      ctx.fillText(started ? (sim.speed < -0.5 ? 'R' : String(sim.gear)) : 'OFF', 256, 76);
      ctx.fillStyle = 'rgba(255,148,88,0.78)'; ctx.font = 'bold 11px monospace';
      ctx.fillText(`${Math.floor(dist)}m`, 256, 104);

      const warn = (txt, active, x, col) => {
        ctx.fillStyle = active ? col : 'rgba(255,255,255,0.10)';
        ctx.font = 'bold 10px monospace'; ctx.fillText(txt, x, 134);
      };
      warn('ABS', sim.absActive, 232, '#fbbf24');
      warn('TCS', sim.tcsActive, 256, '#38bdf8');
      warn('ESC', sim.escActive, 280, '#f87171');
      warn(`T:${Math.round(sim.tyreTemp)}°`, sim.tyreTemp > 95, 256, '#ef4444');
      if (sim.dmgBody > 0.25) warn('CHK', true, 256, '#ef4444');
      dashTex.needsUpdate = true;
    }

    function build(car, custom) {
      root.remove(body); root.remove(cockpit);
      body = new THREE.Group(); cockpit = new THREE.Group();
      wheels = []; cones = [];

      const paintHex = custom.paintColor != null ? custom.paintColor : car.color;
      const finish = custom.finish || car.finish || 'metallic';
      const paintMat = new THREE.MeshStandardMaterial({
        color: paintHex,
        metalness: finish === 'matte' ? 0.08 : (finish === 'clearcoat' ? 0.78 : 0.56),
        roughness: finish === 'matte' ? 0.82 : (finish === 'clearcoat' ? 0.14 : 0.28)
      });
      const accent = new THREE.MeshStandardMaterial({ color: car.accent, metalness: 0.42, roughness: 0.34 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x0e1116, roughness: 0.88 });
      const dashMat = new THREE.MeshStandardMaterial({ map: dashGrainTex, roughness: 0.88, metalness: 0.08 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x091018, metalness: 0.88, roughness: 0.08, transparent: true, opacity: 0.72 });
      const discMat = new THREE.MeshStandardMaterial({ color: 0x7c848e, metalness: 0.82, roughness: 0.3 });
      const calMat = new THREE.MeshStandardMaterial({ color: 0xe24624, metalness: 0.4, roughness: 0.4 });
      brakeMat = new THREE.MeshBasicMaterial({ color: 0x8a1818 });

      const L = car.bodyLen, W = car.bodyWid;
      const rideOff = (custom.rideHeight || 0) * 0.01;

      // Exterior body
      const ch = new THREE.Mesh(new THREE.BoxGeometry(W, 0.48, L), paintMat); ch.position.y = 0.50 + rideOff; body.add(ch);
      const bumpF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, 0.26), dark); bumpF.position.set(0, 0.34 + rideOff, L * 0.5); body.add(bumpF);
      const bumpR = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, 0.26), dark); bumpR.position.set(0, 0.34 + rideOff, -L * 0.5); body.add(bumpR);
      const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.18, 0.06), dark); grille.position.set(0, 0.50 + rideOff, L * 0.51); body.add(grille);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.09, L * 0.78), accent); stripe.position.set(0, 0.46 + rideOff, -0.04); body.add(stripe);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, car.roofH, L * 0.48), glass); cab.position.set(0, 0.99 + rideOff, -0.18); body.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.08, L * 0.40), paintMat); roof.position.set(0, 0.99 + car.roofH * 0.5 + rideOff, -0.2); body.add(roof);

      if ((custom.spoiler || 1) > 0) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(custom.spoiler === 2 ? W * 1.02 : W * 0.9, 0.07, custom.spoiler === 2 ? 0.36 : 0.26), accent);
        wing.position.set(0, (custom.spoiler === 2 ? 1.08 : 0.96) + rideOff, -L * 0.46); body.add(wing);
      }

      const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8).rotateX(Math.PI / 2);
      const exL = new THREE.Mesh(exGeo, discMat); exL.position.set(-0.42, 0.28 + rideOff, -L * 0.52);
      const exR = new THREE.Mesh(exGeo, discMat); exR.position.set(0.42, 0.28 + rideOff, -L * 0.52);
      backfireMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.0 }));
      backfireMesh.position.set(-0.42, 0.28 + rideOff, -L * 0.56);
      body.add(exL, exR, backfireMesh);

      barMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: 0xfff0d4 }));
      barMesh.position.set(0, 1.05 + car.roofH * 0.5 + rideOff, 0.22); body.add(barMesh);

      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff2d6 });
      const hL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), hlMat); hL.position.set(-W * 0.34, 0.56 + rideOff, L * 0.51);
      const hR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), hlMat); hR.position.set(W * 0.34, 0.56 + rideOff, L * 0.51);
      const tL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), brakeMat); tL.position.set(-W * 0.33, 0.56 + rideOff, -L * 0.51);
      const tR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), brakeMat); tR.position.set(W * 0.33, 0.56 + rideOff, -L * 0.51);
      body.add(hL, hR, tL, tR);

      const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(Math.PI / 2);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1dae4, metalness: 0.78, roughness: 0.22 });
      const camb = ((custom.camber || 0) * Math.PI) / 180;
      for (const [wx, wy, wz, fr] of [[-W * 0.49, 0.34, L * 0.32, true], [W * 0.49, 0.34, L * 0.32, true], [-W * 0.49, 0.34, -L * 0.32, false], [W * 0.49, 0.34, -L * 0.32, false]]) {
        const p = new THREE.Group(); p.position.set(wx, wy, wz); p.rotation.z = (wx < 0 ? 1 : -1) * camb;
        const tire = new THREE.Mesh(wGeo, dark);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 10).rotateZ(Math.PI / 2), rimMat);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10).rotateZ(Math.PI / 2), discMat);
        const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), calMat); cal.position.set(0, 0.09, -0.09);
        p.add(tire, rim, disc, cal); body.add(p); wheels.push({ p, tire, rim, front: fr });
      }

      // Warm-white halogen low-beam wide near fill + long central high-beam
      headL = new THREE.SpotLight(0xffe1ad, 3.0, 92, Math.PI / 4.2, 0.62, 1.05);
      headL.position.set(-0.62, 0.65, 2.0); headL.target.position.set(-0.9, -0.5, 26);
      headR = new THREE.SpotLight(0xffe1ad, 3.0, 92, Math.PI / 4.2, 0.62, 1.05);
      headR.position.set(0.62, 0.65, 2.0); headR.target.position.set(0.9, -0.5, 26);
      barSpot = new THREE.SpotLight(0xfff0d4, 2.8, 138, Math.PI / 5.2, 0.58, 0.95);
      barSpot.position.set(0, 1.5, 0.4); barSpot.target.position.set(0, -0.2, 42);
      root.add(headL, headL.target, headR, headR.target, barSpot, barSpot.target);

      const coneGeo = new THREE.ConeGeometry(4.2, 24, 12, 1, true).rotateX(-Math.PI / 2);
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xffdfad, transparent: true, opacity: 0.048, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const cL = new THREE.Mesh(coneGeo, coneMat); cL.position.set(-0.6, 0.56, 13.8);
      const cR = new THREE.Mesh(coneGeo, coneMat); cR.position.set(0.6, 0.56, 13.8);
      root.add(cL, cR); cones.push(cL, cR);

      // ---------------- REFERENCE-MATCHED FIRST-PERSON COCKPIT ----------------
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 1.52), paintMat); hood.position.set(0, 0.72, 1.62); cockpit.add(hood);
      // Multi-part sculpted dashboard
      const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.10, 0.56), dashMat); dashTop.position.set(0, 0.90, 0.78);
      const dashMain = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.28, 0.48), dashMat); dashMain.position.set(0, 0.74, 0.74);
      const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.7 })); dashTrim.position.set(0, 0.78, 0.50);
      const binn = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.23, 0.34), dashMat); binn.position.set(-0.28, 0.94, 0.62);
      const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.42), dashMat); consoleBox.position.set(0.16, 0.66, 0.62);
      cockpit.add(dashTop, dashMain, dashTrim, binn, consoleBox);

      // Louvered air vents
      const ventMat = new THREE.MeshStandardMaterial({ color: 0x050506 });
      for (const vx of [-0.66, 0.06, 0.26, 0.64]) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.03), ventMat);
        v.position.set(vx, 0.85, 0.49); cockpit.add(v);
      }

      // Live orange-amber analog gauge panel
      const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.175), new THREE.MeshBasicMaterial({ map: dashTex }));
      cluster.position.set(-0.28, 0.90, 0.448); cluster.rotation.y = Math.PI; cockpit.add(cluster);

      // Subtle warm amber bounce light inside cabin from gauges
      dashLight = new THREE.PointLight(0xff7230, 0.42, 1.3);
      dashLight.position.set(-0.24, 0.90, 0.34); cockpit.add(dashLight);

      const rGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.052), new THREE.MeshBasicMaterial({ color: 0xff5e1f }));
      rGlow.position.set(0.16, 0.78, 0.405); rGlow.rotation.y = Math.PI; cockpit.add(rGlow);

      // Pedals
      const pMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.7 });
      pedalGas = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.02), pMat); pedalGas.position.set(-0.16, 0.46, 0.58);
      pedalBrake = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.10, 0.02), pMat); pedalBrake.position.set(-0.28, 0.46, 0.58);
      cockpit.add(pedalGas, pedalBrake);

      // Steering wheel + SCULPTED DRIVER HANDS & FOREARM SLEEVES
      steerGrp = new THREE.Group(); steerGrp.position.set(-0.28, 0.81, 0.35);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.021, 10, 32), new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.76 }));
      const spH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.032, 0.025), dark);
      const spV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.025), dark); spV.position.y = -0.07;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.04, 14).rotateX(Math.PI / 2), dark);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.042, 0.045), new THREE.MeshBasicMaterial({ color: 0xe24624 })); mark.position.y = 0.168;

      const skinMat = new THREE.MeshStandardMaterial({ color: 0xc29273, roughness: 0.72 });
      const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x18191d, roughness: 0.90 });
      // Left hand + wrist + jacket sleeve
      const hL2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.052), skinMat); hL2.position.set(-0.162, 0.015, -0.015);
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.32, 8).rotateX(Math.PI * 0.42), sleeveMat);
      armL.position.set(-0.22, -0.05, -0.17); armL.rotation.z = -0.35;
      // Right hand + wrist + jacket sleeve
      const hR2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.052), skinMat); hR2.position.set(0.162, 0.015, -0.015);
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.32, 8).rotateX(Math.PI * 0.42), sleeveMat);
      armR.position.set(0.22, -0.05, -0.17); armR.rotation.z = 0.35;
      steerGrp.add(rim, spH, spV, hub, mark, hL2, armL, hR2, armR);
      cockpit.add(steerGrp);

      // A-pillars, door cards & roof liner
      const pG = new THREE.BoxGeometry(0.085, 0.74, 0.095);
      const aL = new THREE.Mesh(pG, dashMat); aL.position.set(-0.80, 1.18, 0.62); aL.rotation.set(0.28, 0, -0.22);
      const aR = new THREE.Mesh(pG, dashMat); aR.position.set(0.80, 1.18, 0.62); aR.rotation.set(0.28, 0, 0.22);
      const lin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.42), dashMat); lin.position.set(0, 1.48, 0.56);
      cockpit.add(aL, aR, lin);

      // LIVE REFLECTIVE REARVIEW MIRROR
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 6), dark); stem.position.set(0, 1.41, 0.66);
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.082, 0.024), dark); mBody.position.set(0, 1.35, 0.66);
      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.276, 0.064), mirrorMat);
      mGlass.position.set(0, 1.35, 0.646); mGlass.rotation.y = Math.PI;
      cockpit.add(stem, mBody, mGlass);

      // LEFT & RIGHT SIDE MIRRORS (real-time reflection texture!)
      const smHousingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), dark); smHousingL.position.set(-0.95, 0.98, 0.64);
      const smGlassL = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.098), mirrorMat); smGlassL.position.set(-0.95, 0.98, 0.596); smGlassL.rotation.y = Math.PI;
      const smHousingR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), dark); smHousingR.position.set(0.95, 0.98, 0.64);
      const smGlassR = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.098), mirrorMat); smGlassR.position.set(0.95, 0.98, 0.596); smGlassR.rotation.y = Math.PI;
      cockpit.add(smHousingL, smGlassL, smHousingR, smGlassR);

      // Hanging pine air freshener (sways smoothly with lateral drift G-force)
      freshener = new THREE.Group(); freshener.position.set(0, 1.31, 0.65);
      const sM = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.10, 0.004), new THREE.MeshBasicMaterial({ color: 0xcccccc })); sM.position.y = -0.05;
      const pine = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.095, 3), new THREE.MeshStandardMaterial({ color: 0x163826, roughness: 0.9 })); pine.position.y = -0.14;
      freshener.add(sM, pine); cockpit.add(freshener);

      root.add(body); root.add(cockpit);
    }

    function renderMirrors(renderer, camMode, sim) {
      if (camMode !== 2) return;
      mirrorFrame = (mirrorFrame + 1) % 2;
      if (mirrorFrame !== 0) return;
      const prevVis = cockpit.visible;
      cockpit.visible = false;
      const pos = root.position;
      mirrorCam.position.set(pos.x, pos.y + 1.35, pos.z);
      mirrorCam.lookAt(
        pos.x - Math.sin(sim.heading) * 30,
        pos.y + 1.10,
        pos.z - Math.cos(sim.heading) * 30
      );
      renderer.setRenderTarget(mirrorRT);
      renderer.render(scene, mirrorCam);
      renderer.setRenderTarget(null);
      cockpit.visible = prevVis;
    }

    function setLights(on, dmgLights) {
      if (!headL || !barSpot) return;
      const dim = Math.max(0.35, 1 - dmgLights * 0.65);
      headL.intensity = 3.0 * dim;
      headR.intensity = 3.0 * (dmgLights > 0.6 ? 0.15 : dim);
      barSpot.visible = on;
      if (barMesh) barMesh.visible = on;
      for (const c of cones) c.material.opacity = on ? 0.055 * dim : 0.025 * dim;
    }

    function updateVisuals(sim, throttle, brake, hb, camMode, dt, flashBackfire, fresAngle) {
      body.visible = camMode !== 2;
      cockpit.visible = camMode === 2;
      body.rotation.z = sim.roll; body.rotation.x = sim.pitch; body.position.y = sim.heave;
      if (steerGrp) steerGrp.rotation.z = sim.steer * 1.18;
      if (pedalGas) pedalGas.rotation.x = throttle * 0.45;
      if (pedalBrake) pedalBrake.rotation.x = brake * 0.45;
      if (freshener) freshener.rotation.z = fresAngle;
      if (brakeMat) brakeMat.color.setHex((brake || hb) ? 0xff2222 : 0x7a1616);
      if (backfireMesh) backfireMesh.material.opacity = flashBackfire ? 0.9 : 0.0;
      for (const w of wheels) {
        w.tire.rotation.x += (sim.speed / 0.34) * dt;
        w.rim.rotation.x += (sim.speed / 0.34) * dt;
        if (w.front) w.p.rotation.y = sim.steer * 0.42;
      }
    }

    return { root, build, setLights, updateDash, updateVisuals, renderMirrors };
  }

  return { createVehicle };
})();
