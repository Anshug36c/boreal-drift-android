// Boreal34 — Multi-Panel Car Exterior + Functional First-Person 3D Cockpit
window.BOREAL_VEHICLE = (() => {
  'use strict';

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
    let headL = null, headR = null, barSpot = null, barMesh = null;
    let cones = [];
    let pedalGas = null, pedalBrake = null;

    // Live analog orange-amber instrument cluster
    const dashCanvas = document.createElement('canvas');
    dashCanvas.width = 512; dashCanvas.height = 192;
    const dashCtx = dashCanvas.getContext('2d');
    const dashTex = new THREE.CanvasTexture(dashCanvas);

    function drawGauge(ctx, cx, cy, r, norm, label, maxN, step) {
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#090706'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,98,31,0.45)'; ctx.stroke();
      const sa = Math.PI * 0.78, ea = Math.PI * 2.22;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, a = sa + t * (ea - sa), maj = i % 3 === 0;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * (maj ? 0.76 : 0.84), cy + Math.sin(a) * r * (maj ? 0.76 : 0.84));
        ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
        ctx.strokeStyle = (label === 'RPM' && t > 0.82) ? '#ef4444' : '#ff7b33';
        ctx.lineWidth = maj ? 2.5 : 1.2; ctx.stroke();
        if (maj && step) {
          ctx.fillStyle = '#ff9955'; ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(Math.round((t * maxN) / step) * step), cx + Math.cos(a) * r * 0.61, cy + Math.sin(a) * r * 0.61);
        }
      }
      ctx.fillStyle = 'rgba(255,140,80,0.72)'; ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center'; ctx.fillText(label, cx, cy + r * 0.38);
      const na = sa + Math.max(0, Math.min(1, norm)) * (ea - sa);
      ctx.beginPath(); ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
      ctx.lineTo(cx + Math.cos(na) * r * 0.8, cy + Math.sin(na) * r * 0.8);
      ctx.strokeStyle = '#ff5722'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fillStyle = '#ff6d30'; ctx.fill();
      ctx.restore();
    }

    function updateDash(sim, started, dist) {
      const ctx = dashCtx;
      ctx.fillStyle = '#070606'; ctx.fillRect(0, 0, 512, 192);
      const kmh = Math.abs(sim.speed) * 3.6;
      drawGauge(ctx, 148, 102, 74, kmh / 240, 'KM/H', 240, 30);
      drawGauge(ctx, 364, 102, 74, sim.rpmNorm, 'RPM', 8, 1);

      ctx.fillStyle = '#ff6d30'; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center';
      ctx.fillText(started ? (sim.speed < -0.5 ? 'R' : String(sim.gear)) : 'OFF', 256, 78);
      ctx.fillStyle = 'rgba(255,140,80,0.78)'; ctx.font = 'bold 11px monospace';
      ctx.fillText(`${Math.floor(dist)}m`, 256, 106);

      // Warning indicators
      const warn = (txt, active, x, col) => {
        ctx.fillStyle = active ? col : 'rgba(255,255,255,0.12)';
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
      const glass = new THREE.MeshStandardMaterial({ color: 0x091018, metalness: 0.88, roughness: 0.08, transparent: true, opacity: 0.72 });
      const discMat = new THREE.MeshStandardMaterial({ color: 0x7c848e, metalness: 0.82, roughness: 0.3 });
      const calMat = new THREE.MeshStandardMaterial({ color: 0xe24624, metalness: 0.4, roughness: 0.4 });
      brakeMat = new THREE.MeshBasicMaterial({ color: 0x8a1818 });

      const L = car.bodyLen, W = car.bodyWid;
      const rideOff = (custom.rideHeight || 0) * 0.01;

      // Multi-panel exterior body
      const ch = new THREE.Mesh(new THREE.BoxGeometry(W, 0.48, L), paintMat); ch.position.y = 0.50 + rideOff; body.add(ch);
      const bumpF = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, 0.26), dark); bumpF.position.set(0, 0.34 + rideOff, L * 0.5); body.add(bumpF);
      const bumpR = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, 0.26), dark); bumpR.position.set(0, 0.34 + rideOff, -L * 0.5); body.add(bumpR);
      const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.18, 0.06), dark); grille.position.set(0, 0.50 + rideOff, L * 0.51); body.add(grille);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.09, L * 0.78), accent); stripe.position.set(0, 0.46 + rideOff, -0.04); body.add(stripe);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, car.roofH, L * 0.48), glass); cab.position.set(0, 0.99 + rideOff, -0.18); body.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.08, L * 0.40), paintMat); roof.position.set(0, 0.99 + car.roofH * 0.5 + rideOff, -0.2); body.add(roof);

      // Customizable spoiler
      if ((custom.spoiler || 1) > 0) {
        const sw = custom.spoiler === 2 ? W * 1.02 : W * 0.9;
        const sh = custom.spoiler === 2 ? 1.08 : 0.96;
        const wing = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.07, custom.spoiler === 2 ? 0.36 : 0.26), accent);
        wing.position.set(0, sh + rideOff, -L * 0.46); body.add(wing);
      }

      // Twin exhaust + backfire flash
      const exGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8).rotateX(Math.PI / 2);
      const exL = new THREE.Mesh(exGeo, discMat); exL.position.set(-0.42, 0.28 + rideOff, -L * 0.52);
      const exR = new THREE.Mesh(exGeo, discMat); exR.position.set(0.42, 0.28 + rideOff, -L * 0.52);
      backfireMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.0 }));
      backfireMesh.position.set(-0.42, 0.28 + rideOff, -L * 0.56);
      body.add(exL, exR, backfireMesh);

      barMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: 0xffefc2 }));
      barMesh.position.set(0, 1.05 + car.roofH * 0.5 + rideOff, 0.22); body.add(barMesh);

      const hlMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });
      const hL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), hlMat); hL.position.set(-W * 0.34, 0.56 + rideOff, L * 0.51);
      const hR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), hlMat); hR.position.set(W * 0.34, 0.56 + rideOff, L * 0.51);
      const tL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), brakeMat); tL.position.set(-W * 0.33, 0.56 + rideOff, -L * 0.51);
      const tR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), brakeMat); tR.position.set(W * 0.33, 0.56 + rideOff, -L * 0.51);
      body.add(hL, hR, tL, tR);

      // Wheels with brake discs & calipers + camber tuning
      const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(Math.PI / 2);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1dae4, metalness: 0.78, roughness: 0.22 });
      const camb = ((custom.camber || 0) * Math.PI) / 180;
      for (const [wx, wy, wz, fr] of [[-W * 0.49, 0.34, L * 0.32, true], [W * 0.49, 0.34, L * 0.32, true], [-W * 0.49, 0.34, -L * 0.32, false], [W * 0.49, 0.34, -L * 0.32, false]]) {
        const p = new THREE.Group(); p.position.set(wx, wy, wz);
        p.rotation.z = (wx < 0 ? 1 : -1) * camb;
        const tire = new THREE.Mesh(wGeo, dark);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 10).rotateZ(Math.PI / 2), rimMat);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10).rotateZ(Math.PI / 2), discMat);
        const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), calMat); cal.position.set(0, 0.09, -0.09);
        p.add(tire, rim, disc, cal);
        body.add(p);
        wheels.push({ p, tire, rim, front: fr });
      }

      // Warm amber halogen headlights
      headL = new THREE.SpotLight(0xffcb78, 3.2, 96, Math.PI / 4.8, 0.55, 1.05);
      headL.position.set(-0.62, 0.65, 2.0); headL.target.position.set(-0.8, -0.45, 28);
      headR = new THREE.SpotLight(0xffcb78, 3.2, 96, Math.PI / 4.8, 0.55, 1.05);
      headR.position.set(0.62, 0.65, 2.0); headR.target.position.set(0.8, -0.45, 28);
      barSpot = new THREE.SpotLight(0xffe4aa, 2.8, 132, Math.PI / 3.9, 0.65, 1.0);
      barSpot.position.set(0, 1.5, 0.4); barSpot.target.position.set(0, -0.2, 38);
      root.add(headL, headL.target, headR, headR.target, barSpot, barSpot.target);

      const coneGeo = new THREE.ConeGeometry(4.4, 24, 12, 1, true).rotateX(-Math.PI / 2);
      const coneMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const cL = new THREE.Mesh(coneGeo, coneMat); cL.position.set(-0.6, 0.56, 13.8);
      const cR = new THREE.Mesh(coneGeo, coneMat); cR.position.set(0.6, 0.56, 13.8);
      root.add(cL, cR); cones.push(cL, cR);

      // ---------------- FUNCTIONAL 3D COCKPIT ----------------
      const dashMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92 });
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.14, 1.48), paintMat); hood.position.set(0, 0.72, 1.62); cockpit.add(hood);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.36, 0.52), dashMat); dash.position.set(0, 0.78, 0.76); cockpit.add(dash);
      const binn = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.32), dashMat); binn.position.set(-0.28, 0.92, 0.62); cockpit.add(binn);

      const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.172), new THREE.MeshBasicMaterial({ map: dashTex }));
      cluster.position.set(-0.28, 0.90, 0.455); cluster.rotation.y = Math.PI; cockpit.add(cluster);

      const rGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.055), new THREE.MeshBasicMaterial({ color: 0xff5e1f }));
      rGlow.position.set(0.16, 0.80, 0.495); rGlow.rotation.y = Math.PI; cockpit.add(rGlow);

      // Animated pedals visible at lower edge
      const pMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.7 });
      pedalGas = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.02), pMat); pedalGas.position.set(-0.16, 0.46, 0.58);
      pedalBrake = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.10, 0.02), pMat); pedalBrake.position.set(-0.28, 0.46, 0.58);
      cockpit.add(pedalGas, pedalBrake);

      // Steering wheel + gloved hands
      steerGrp = new THREE.Group(); steerGrp.position.set(-0.28, 0.81, 0.36);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.021, 8, 28), new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.78 }));
      const spH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.032, 0.025), dark);
      const spV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.025), dark); spV.position.y = -0.07;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12).rotateX(Math.PI / 2), dark);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.042, 0.045), new THREE.MeshBasicMaterial({ color: 0xe24624 })); mark.position.y = 0.165;
      const gloveMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.8 });
      const gL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), gloveMat); gL.position.set(-0.158, 0.02, -0.01);
      const gR = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), gloveMat); gR.position.set(0.158, 0.02, -0.01);
      steerGrp.add(rim, spH, spV, hub, mark, gL, gR); cockpit.add(steerGrp);

      // A-pillars & roof liner
      const pG = new THREE.BoxGeometry(0.08, 0.72, 0.09);
      const aL = new THREE.Mesh(pG, dashMat); aL.position.set(-0.78, 1.18, 0.62); aL.rotation.set(0.28, 0, -0.22);
      const aR = new THREE.Mesh(pG, dashMat); aR.position.set(0.78, 1.18, 0.62); aR.rotation.set(0.28, 0, 0.22);
      const lin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.42), dashMat); lin.position.set(0, 1.48, 0.56);
      cockpit.add(aL, aR, lin);

      // Rearview mirror + pine freshener
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 6), dark); stem.position.set(0, 1.41, 0.66);
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.025), dark); mBody.position.set(0, 1.35, 0.66);
      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.056), new THREE.MeshBasicMaterial({ color: 0x1a222b }));
      mGlass.position.set(0, 1.35, 0.646); mGlass.rotation.y = Math.PI;
      freshener = new THREE.Group(); freshener.position.set(0, 1.31, 0.65);
      const sM = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.10, 0.004), new THREE.MeshBasicMaterial({ color: 0xcccccc })); sM.position.y = -0.05;
      const pine = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.095, 3), new THREE.MeshStandardMaterial({ color: 0x183c28, roughness: 0.9 })); pine.position.y = -0.14;
      freshener.add(sM, pine);
      cockpit.add(stem, mBody, mGlass, freshener);

      root.add(body); root.add(cockpit);
    }

    function setLights(on, dmgLights) {
      if (!headL || !barSpot) return;
      const dim = Math.max(0.35, 1 - dmgLights * 0.65);
      headL.intensity = 3.2 * dim;
      headR.intensity = 3.2 * (dmgLights > 0.6 ? 0.15 : dim);
      barSpot.visible = on;
      if (barMesh) barMesh.visible = on;
      for (const c of cones) c.material.opacity = on ? 0.065 * dim : 0.03 * dim;
    }

    function updateVisuals(sim, throttle, brake, hb, camMode, dt, flashBackfire, fresAngle) {
      body.visible = camMode !== 2;
      cockpit.visible = camMode === 2;
      body.rotation.z = sim.roll;
      body.rotation.x = sim.pitch;
      body.position.y = sim.heave;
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

    return { root, build, setLights, updateDash, updateVisuals };
  }

  return { createVehicle };
})();
