// Boreal34 — Procedural PBR World, Road Surfaces, Alpine Props & Dynamic Weather
window.BOREAL_WORLD = (() => {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeSurfaceMaterial(surf) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const b = document.createElement('canvas'); b.width = 512; b.height = 512;
    const g = c.getContext('2d');
    const bg = b.getContext('2d');

    g.fillStyle = surf.color; g.fillRect(0, 0, 512, 512);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, 512, 512);

    const isIce = surf.id === 'ice';
    const isWet = surf.id === 'asphalt_wet';
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const v = isIce ? 70 + Math.random() * 65 : 120 + Math.random() * 110;
      g.fillStyle = `rgba(${v},${v},${v},${isIce ? 0.14 : 0.16})`;
      g.fillRect(x, y, 3, 4);
      const bv = Math.floor(80 + Math.random() * 120);
      bg.fillStyle = `rgb(${bv},${bv},${bv})`;
      bg.fillRect(x, y, 3, 4);
    }

    // Tire ruts / lane wear
    g.fillStyle = isIce ? 'rgba(12,18,26,0.52)' : 'rgba(28,28,32,0.34)';
    g.fillRect(112, 0, 82, 512);
    g.fillRect(318, 0, 82, 512);

    // Subtle dashed center line for asphalt / concrete
    if (surf.id === 'asphalt_dry' || surf.id === 'asphalt_wet' || surf.id === 'concrete') {
      g.fillStyle = 'rgba(235,235,220,0.45)';
      for (let y = 0; y < 512; y += 96) g.fillRect(252, y, 8, 48);
    }

    if (isWet || isIce) {
      g.strokeStyle = 'rgba(200,228,255,0.24)'; g.lineWidth = 2.5;
      for (let i = 0; i < 14; i++) {
        const sx = Math.random() * 512;
        g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx + (Math.random() - 0.5) * 35, 512); g.stroke();
      }
    }

    // Frost/shoulder blend
    const lG = g.createLinearGradient(0, 0, 56, 0);
    lG.addColorStop(0, 'rgba(230,235,240,0.72)'); lG.addColorStop(1, 'rgba(230,235,240,0)');
    g.fillStyle = lG; g.fillRect(0, 0, 56, 512);
    const rG = g.createLinearGradient(512, 0, 456, 0);
    rG.addColorStop(0, 'rgba(230,235,240,0.72)'); rG.addColorStop(1, 'rgba(230,235,240,0)');
    g.fillStyle = rG; g.fillRect(456, 0, 56, 512);

    const map = new THREE.CanvasTexture(c); map.wrapS = THREE.ClampToEdgeWrapping; map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(b); bumpMap.wrapS = THREE.ClampToEdgeWrapping; bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: surf.bump * 0.14,
      roughness: isIce ? 0.14 : (isWet ? 0.22 : 0.78),
      metalness: isIce ? 0.56 : (isWet ? 0.48 : 0.06)
    });
  }

  function createWorld(scene) {
    const cfg = window.BOREAL_CONFIG;
    const surfMats = {};
    for (const k of Object.keys(cfg.SURFACES)) surfMats[k] = makeSurfaceMaterial(cfg.SURFACES[k]);

    const bankMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.92, metalness: 0.02 });
    const stakeMat = new THREE.MeshBasicMaterial({ color: 0xff4d28 });
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x6f7b87, metalness: 0.6, roughness: 0.4 });
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.5 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffcf82 });
    const cabinWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.95 });
    const cabinWinMat = new THREE.MeshBasicMaterial({ color: 0xffae4a });
    const finishMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide });

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.3, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x261d16, roughness: 0.95 });
    const folGeo1 = new THREE.ConeGeometry(1.95, 4.4, 6);
    const folGeo2 = new THREE.ConeGeometry(1.4, 3.6, 6);
    const folMat = new THREE.MeshStandardMaterial({ color: 0x0f211b, roughness: 0.92 });
    const capGeo = new THREE.ConeGeometry(1.46, 1.4, 6);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.85 });
    const stakeGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
    const chevGeo = new THREE.BoxGeometry(0.95, 0.56, 0.08);
    const railGeo = new THREE.BoxGeometry(0.12, 0.42, cfg.SEG_LEN + 0.3);

    // Distant alpine mountain ridge silhouette ring
    const mtnGrp = new THREE.Group();
    const mtnMat = new THREE.MeshBasicMaterial({ color: 0x0c131d, fog: false });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(42 + (i % 4) * 14, 48 + (i % 5) * 18, 5), mtnMat);
      peak.position.set(Math.cos(a) * 260, 12, Math.sin(a) * 260);
      mtnGrp.add(peak);
    }
    scene.add(mtnGrp);

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(550 * 3);
    for (let i = 0; i < 550; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.44 + 0.06;
      sPos[i * 3] = Math.sin(ph) * Math.cos(th) * 280;
      sPos[i * 3 + 1] = Math.cos(ph) * 280;
      sPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 280;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe8c2, size: 1.25, fog: false }));
    scene.add(stars);

    const roadGroup = new THREE.Group();
    scene.add(roadGroup);
    const segmentPool = new Map();
    let roadNodes = [];
    let rng = mulberry32(1047);
    let targetCurv = 0, curCurv = 0, curvHold = 18, hillPhase = 0;
    let activeStage = cfg.STAGES[0];
    let treesPerSeg = 2;

    function reset(stage, mode, gfxTreeCount) {
      activeStage = stage;
      treesPerSeg = gfxTreeCount;
      rng = mulberry32(stage.seed);
      roadNodes = [{ x: 0, y: 0, z: 0, yaw: 0, curv: 0, surf: cfg.SURFACES[stage.primarySurf || 'snow'], s: 0 }];
      targetCurv = 0; curCurv = 0; curvHold = 18; hillPhase = 0;
      for (const g of segmentPool.values()) roadGroup.remove(g);
      segmentPool.clear();
      extend(130, mode);
    }

    function extend(targetCount, mode) {
      while (roadNodes.length < targetCount) {
        const prev = roadNodes[roadNodes.length - 1];
        const idx = roadNodes.length;
        if (curvHold <= 0) {
          const diff = mode === 'endless' ? Math.min(0.65, prev.s / 7000) : 0;
          if (rng() < 0.24) { targetCurv = 0; curvHold = Math.floor(8 + rng() * 14); }
          else {
            const sgn = rng() < 0.5 ? -1 : 1;
            targetCurv = sgn * (0.009 + Math.pow(rng(), 1.32) * 0.036) * (activeStage.curveScale + diff);
            curvHold = Math.floor(9 + rng() * 18);
          }
        } else curvHold--;
        curCurv += (targetCurv - curCurv) * 0.14;
        const yaw = prev.yaw + curCurv * cfg.SEG_LEN;
        hillPhase += 0.068;
        const y = (Math.sin(hillPhase * 0.72) * 0.7 + Math.cos(hillPhase * 0.34) * 0.5) * activeStage.hillAmp;
        const useAlt = idx > 18 && (Math.sin(idx * 0.24 + activeStage.seed * 0.01) > (1 - (activeStage.altFreq || 0.2) * 2.1));
        const surfKey = useAlt ? (activeStage.altSurf || 'ice') : (activeStage.primarySurf || 'snow');
        roadNodes.push({
          x: prev.x + Math.sin(yaw) * cfg.SEG_LEN,
          y,
          z: prev.z + Math.cos(yaw) * cfg.SEG_LEN,
          yaw, curv: curCurv, surf: cfg.SURFACES[surfKey], s: prev.s + cfg.SEG_LEN
        });
      }
    }

    function sample(s, mode) {
      const fi = Math.max(0, s) / cfg.SEG_LEN;
      const i0 = Math.floor(fi);
      if (i0 + 6 > roadNodes.length) extend(i0 + 120, mode);
      const i1 = Math.min(roadNodes.length - 1, i0 + 1);
      const t = fi - i0;
      const a = roadNodes[i0], b = roadNodes[i1];
      const yd = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      return {
        x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
        yaw: a.yaw + yd * t, curv: a.curv + (b.curv - a.curv) * t, surf: a.surf, idx: i0
      };
    }

    function buildPine(sv) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunkGeo, trunkMat); t.position.y = 1.15;
      const f1 = new THREE.Mesh(folGeo1, folMat); f1.position.y = 3.7;
      const f2 = new THREE.Mesh(folGeo2, folMat); f2.position.y = 5.8;
      const c = new THREE.Mesh(capGeo, capMat); c.position.y = 6.95;
      g.add(t, f1, f2, c);
      g.scale.setScalar(0.8 + (sv % 100) / 140);
      return g;
    }

    function buildSeg(idx, mode) {
      const a = roadNodes[idx], b = roadNodes[idx + 1];
      if (!a || !b) return null;
      const grp = new THREE.Group();
      const sr = mulberry32(idx * 7919 + activeStage.seed);
      const hw = cfg.ROAD_HALF_WIDTH;

      const axL = a.x - Math.cos(a.yaw) * hw, azL = a.z + Math.sin(a.yaw) * hw;
      const axR = a.x + Math.cos(a.yaw) * hw, azR = a.z - Math.sin(a.yaw) * hw;
      const bxL = b.x - Math.cos(b.yaw) * hw, bzL = b.z + Math.sin(b.yaw) * hw;
      const bxR = b.x + Math.cos(b.yaw) * hw, bzR = b.z - Math.sin(b.yaw) * hw;

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute([axL, a.y, azL, axR, a.y, azR, bxR, b.y, bzR, axL, a.y, azL, bxR, b.y, bzR, bxL, b.y, bzL], 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      rGeo.computeVertexNormals();
      grp.add(new THREE.Mesh(rGeo, surfMats[a.surf.id] || surfMats.snow));

      // Banks
      const bOut = hw + 24, bH = 1.85;
      const alO = a.x - Math.cos(a.yaw) * bOut, azlO = a.z + Math.sin(a.yaw) * bOut;
      const arO = a.x + Math.cos(a.yaw) * bOut, azrO = a.z - Math.sin(a.yaw) * bOut;
      const blO = b.x - Math.cos(b.yaw) * bOut, bzlO = b.z + Math.sin(b.yaw) * bOut;
      const brO = b.x + Math.cos(b.yaw) * bOut, bzrO = b.z - Math.sin(b.yaw) * bOut;
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        alO, a.y + bH, azlO, axL, a.y - 0.05, azL, bxL, b.y - 0.05, bzL,
        alO, a.y + bH, azlO, bxL, b.y - 0.05, bzL, blO, b.y + bH, bzlO,
        axR, a.y - 0.05, azR, arO, a.y + bH, azrO, brO, b.y + bH, bzrO,
        axR, a.y - 0.05, azR, brO, b.y + bH, bzrO, bxR, b.y - 0.05, bzR
      ], 3));
      bGeo.computeVertexNormals();
      grp.add(new THREE.Mesh(bGeo, bankMat));

      // Stakes
      if (idx % 3 === 0) {
        const sL = new THREE.Mesh(stakeGeo, stakeMat); sL.position.set(axL - Math.cos(a.yaw) * 0.45, a.y + 0.55, azL + Math.sin(a.yaw) * 0.45);
        const sR = new THREE.Mesh(stakeGeo, stakeMat); sR.position.set(axR + Math.cos(a.yaw) * 0.45, a.y + 0.55, azR - Math.sin(a.yaw) * 0.45);
        grp.add(sL, sR);
      }

      // Guardrails & Chevrons on sharper corners
      if (Math.abs(a.curv) > 0.018) {
        const outLeft = a.curv > 0;
        const rx = outLeft ? (axL + bxL) * 0.5 - Math.cos(a.yaw) * 0.65 : (axR + bxR) * 0.5 + Math.cos(a.yaw) * 0.65;
        const rz = outLeft ? (azL + bzL) * 0.5 + Math.sin(a.yaw) * 0.65 : (azR + bzR) * 0.5 - Math.sin(a.yaw) * 0.65;
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(rx, (a.y + b.y) * 0.5 + 0.52, rz); rail.rotation.y = a.yaw;
        grp.add(rail);
        if (idx % 2 === 0) {
          const cv = new THREE.Mesh(chevGeo, chevMat);
          cv.position.set(rx, (a.y + b.y) * 0.5 + 1.15, rz); cv.rotation.y = a.yaw;
          grp.add(cv);
        }
      }

      // Occasional glowing warm alpine streetlight
      if (idx % 19 === 6) {
        const side = (idx % 38 === 6) ? 1 : -1;
        const px = a.x + side * Math.cos(a.yaw) * (hw + 1.15);
        const pz = a.z - side * Math.sin(a.yaw) * (hw + 1.15);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 6), lampPoleMat);
        pole.position.set(px, a.y + 2.7, pz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.25), lampBulbMat);
        bulb.position.set(px - side * Math.cos(a.yaw) * 0.4, a.y + 5.3, pz + side * Math.sin(a.yaw) * 0.4);
        grp.add(pole, bulb);
      }

      // Occasional alpine wooden cabin with warm glowing windows
      if (idx % 34 === 14) {
        const side = sr() < 0.5 ? -1 : 1;
        const cx = a.x + side * Math.cos(a.yaw) * (hw + 12);
        const cz = a.z - side * Math.sin(a.yaw) * (hw + 12);
        const cab = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.4, 5.0), cabinWoodMat); body.position.y = 1.7;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(5.0, 2.5, 4), capMat); roof.position.y = 4.6; roof.rotation.y = Math.PI / 4;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9), cabinWinMat);
        win.position.set(-side * 3.12, 1.9, 0); win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        cab.add(body, roof, win);
        cab.position.set(cx, a.y + 0.5, cz); cab.rotation.y = a.yaw;
        grp.add(cab);
      }

      // Multi-tier pine forest
      for (let t = 0; t < treesPerSeg; t++) {
        const side = (t % 2 === 0) ? -1 : 1;
        const off = hw + 2.9 + sr() * 14.5;
        const tree = buildPine(Math.floor(sr() * 1000));
        tree.position.set(a.x + side * Math.cos(a.yaw) * off, a.y + Math.min(bH, (off - hw) * 0.08) - 0.15, a.z - side * Math.sin(a.yaw) * off);
        tree.rotation.y = sr() * Math.PI * 2;
        grp.add(tree);
      }

      // Sprint Finish Arch
      if (mode === 'sprint' && Math.abs(a.s - activeStage.length) < cfg.SEG_LEN * 0.55) {
        const arch = new THREE.Group();
        const pg = new THREE.BoxGeometry(0.45, 5.2, 0.45);
        const pL = new THREE.Mesh(pg, finishMat); pL.position.set(-hw - 0.2, 2.6, 0);
        const pR = new THREE.Mesh(pg, finishMat); pR.position.set(hw + 0.2, 2.6, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.9, 1.0, 0.35), finishMat); bar.position.set(0, 5.1, 0);
        arch.add(pL, pR, bar); arch.position.set(a.x, a.y, a.z); arch.rotation.y = a.yaw;
        grp.add(arch);
      }
      return grp;
    }

    function updateWindow(centerS, mode) {
      const ci = Math.floor(centerS / cfg.SEG_LEN);
      const minI = Math.max(0, ci - 16), maxI = ci + 82;
      if (maxI + 8 > roadNodes.length) extend(maxI + 40, mode);
      for (const [idx, grp] of segmentPool.entries()) {
        if (idx < minI || idx > maxI) { roadGroup.remove(grp); segmentPool.delete(idx); }
      }
      for (let i = minI; i <= maxI; i++) {
        if (!segmentPool.has(i)) {
          const s = buildSeg(i, mode);
          if (s) { segmentPool.set(i, s); roadGroup.add(s); }
        }
      }
    }

    function followSky(x, z) {
      mtnGrp.position.set(x, 0, z);
      stars.position.set(x, 0, z);
    }

    return { reset, sample, updateWindow, followSky };
  }

  return { createWorld };
})();
