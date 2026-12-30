// Boreal34 — Reference-Matched Winter Forest, Sculpted Snowbanks & PBR Road Surfaces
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
    const g = c.getContext('2d'), bg = b.getContext('2d');

    g.fillStyle = surf.color; g.fillRect(0, 0, 512, 512);
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, 512, 512);

    const isIce = surf.id === 'ice';
    const isWet = surf.id === 'asphalt_wet';
    const isSnow = surf.id === 'snow';

    for (let i = 0; i < 7500; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const v = isIce ? 68 + Math.random() * 68 : (isSnow ? 132 + Math.random() * 112 : 98 + Math.random() * 88);
      g.fillStyle = `rgba(${v},${v},${v},${isIce ? 0.14 : 0.19})`;
      g.fillRect(x, y, 2 + Math.random() * 2, 4 + Math.random() * 3);
      const bv = Math.floor(72 + Math.random() * 136);
      bg.fillStyle = `rgb(${bv},${bv},${bv})`;
      bg.fillRect(x, y, 3, 4);
    }

    // Deep compressed tire tracks + slush grit
    g.fillStyle = isIce ? 'rgba(12,18,26,0.56)' : 'rgba(32,29,26,0.44)';
    g.fillRect(108, 0, 88, 512);
    g.fillRect(316, 0, 88, 512);

    // Subtle dirty snow/slush streaks beside ruts
    g.fillStyle = 'rgba(72,62,52,0.16)';
    g.fillRect(72, 0, 36, 512);
    g.fillRect(404, 0, 36, 512);

    if (isWet || isIce) {
      g.strokeStyle = 'rgba(205,228,255,0.28)'; g.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        const sx = Math.random() * 512;
        g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx + (Math.random() - 0.5) * 35, 512); g.stroke();
      }
    }

    // Soft irregular snow shoulder edges
    const lG = g.createLinearGradient(0, 0, 66, 0);
    lG.addColorStop(0, 'rgba(218,226,235,0.92)'); lG.addColorStop(1, 'rgba(218,226,235,0)');
    g.fillStyle = lG; g.fillRect(0, 0, 66, 512);
    const rG = g.createLinearGradient(512, 0, 446, 0);
    rG.addColorStop(0, 'rgba(218,226,235,0.92)'); rG.addColorStop(1, 'rgba(218,226,235,0)');
    g.fillStyle = rG; g.fillRect(446, 0, 66, 512);

    const map = new THREE.CanvasTexture(c); map.wrapS = THREE.ClampToEdgeWrapping; map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(b); bumpMap.wrapS = THREE.ClampToEdgeWrapping; bumpMap.wrapT = THREE.RepeatWrapping;

    return new THREE.MeshStandardMaterial({
      map, bumpMap, bumpScale: Math.max(0.08, surf.bump * 0.16),
      roughness: isIce ? 0.14 : (isWet ? 0.22 : 0.74),
      metalness: isIce ? 0.56 : (isWet ? 0.48 : 0.06)
    });
  }

  function createWorld(scene) {
    const cfg = window.BOREAL_CONFIG;
    const surfMats = {};
    for (const k of Object.keys(cfg.SURFACES)) surfMats[k] = makeSurfaceMaterial(cfg.SURFACES[k]);

    // Cold desaturated blue-grey snowbanks
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x8b9aa8, roughness: 0.92, metalness: 0.02 });
    const stakeMat = new THREE.MeshBasicMaterial({ color: 0xff4d28 });
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, metalness: 0.5 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffcf82 });
    const finishMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide });

    // 4-tier realistic dense dark evergreen pine geometries
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.5, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x201812, roughness: 0.96 });
    const folMat = new THREE.MeshStandardMaterial({ color: 0x0b1713, roughness: 0.94 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xbfc9d4, roughness: 0.88 });
    const tG1 = new THREE.ConeGeometry(2.15, 3.2, 7);
    const tG2 = new THREE.ConeGeometry(1.75, 3.0, 7);
    const tG3 = new THREE.ConeGeometry(1.30, 2.7, 7);
    const tG4 = new THREE.ConeGeometry(0.82, 2.1, 7);
    const capGeo = new THREE.ConeGeometry(0.95, 1.15, 7);
    const stakeGeo = new THREE.BoxGeometry(0.13, 1.12, 0.13);
    const chevGeo = new THREE.BoxGeometry(0.95, 0.56, 0.08);

    // Distant silhouette alpine ridge
    const mtnGrp = new THREE.Group();
    const mtnMat = new THREE.MeshBasicMaterial({ color: 0x090e16, fog: false });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(44 + (i % 4) * 14, 48 + (i % 5) * 18, 5), mtnMat);
      peak.position.set(Math.cos(a) * 255, 12, Math.sin(a) * 255);
      mtnGrp.add(peak);
    }
    scene.add(mtnGrp);

    const starGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.44 + 0.06;
      sPos[i * 3] = Math.sin(ph) * Math.cos(th) * 280;
      sPos[i * 3 + 1] = Math.cos(ph) * 280;
      sPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 280;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe8c2, size: 1.2, fog: false }));
    scene.add(stars);

    const roadGroup = new THREE.Group();
    scene.add(roadGroup);
    const segmentPool = new Map();
    let roadNodes = [], rng = mulberry32(1047);
    let targetCurv = 0, curCurv = 0, curvHold = 18, hillPhase = 0;
    let activeStage = cfg.STAGES[0], treesPerSeg = 3;

    function reset(stage, mode, gfxTreeCount) {
      activeStage = stage;
      treesPerSeg = Math.max(2, gfxTreeCount);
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
        roadNodes.push({ x: prev.x + Math.sin(yaw) * cfg.SEG_LEN, y, z: prev.z + Math.cos(yaw) * cfg.SEG_LEN, yaw, curv: curCurv, surf: cfg.SURFACES[surfKey], s: prev.s + cfg.SEG_LEN });
      }
    }

    function sample(s, mode) {
      const fi = Math.max(0, s) / cfg.SEG_LEN;
      const i0 = Math.floor(fi);
      if (i0 + 6 > roadNodes.length) extend(i0 + 120, mode);
      const i1 = Math.min(roadNodes.length - 1, i0 + 1);
      const t = fi - i0, a = roadNodes[i0], b = roadNodes[i1];
      const yd = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      return {
        x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
        yaw: a.yaw + yd * t, curv: a.curv + (b.curv - a.curv) * t, surf: a.surf, idx: i0
      };
    }

    function buildPine(sv) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunkGeo, trunkMat); t.position.y = 1.25;
      const f1 = new THREE.Mesh(tG1, folMat); f1.position.y = 2.9;
      const f2 = new THREE.Mesh(tG2, folMat); f2.position.y = 4.6;
      const f3 = new THREE.Mesh(tG3, folMat); f3.position.y = 6.2;
      const f4 = new THREE.Mesh(tG4, folMat); f4.position.y = 7.6;
      const c = new THREE.Mesh(capGeo, capMat); c.position.y = 8.4;
      g.add(t, f1, f2, f3, f4, c);
      g.scale.set(0.75 + (sv % 45) / 90, 0.78 + (sv % 100) / 130, 0.75 + (sv % 45) / 90);
      return g;
    }

    function buildSeg(idx, mode) {
      const a = roadNodes[idx], b = roadNodes[idx + 1];
      if (!a || !b) return null;
      const grp = new THREE.Group();
      const sr = mulberry32(idx * 7919 + activeStage.seed);
      const hw = cfg.ROAD_HALF_WIDTH - 0.35; // Tighter rally-stage road width!

      const axL = a.x - Math.cos(a.yaw) * hw, azL = a.z + Math.sin(a.yaw) * hw;
      const axR = a.x + Math.cos(a.yaw) * hw, azR = a.z - Math.sin(a.yaw) * hw;
      const bxL = b.x - Math.cos(b.yaw) * hw, bzL = b.z + Math.sin(b.yaw) * hw;
      const bxR = b.x + Math.cos(b.yaw) * hw, bzR = b.z - Math.sin(b.yaw) * hw;

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute([axL, a.y, azL, axR, a.y, azR, bxR, b.y, bzR, axL, a.y, azL, bxR, b.y, bzR, bxL, b.y, bzL], 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      rGeo.computeVertexNormals();
      grp.add(new THREE.Mesh(rGeo, surfMats[a.surf.id] || surfMats.snow));

      // Irregular sculpted snowbank berms
      const bankH_aL = 1.45 + Math.sin(idx * 0.9) * 0.48;
      const bankH_aR = 1.45 + Math.cos(idx * 0.77) * 0.48;
      const bankH_bL = 1.45 + Math.sin((idx + 1) * 0.9) * 0.48;
      const bankH_bR = 1.45 + Math.cos((idx + 1) * 0.77) * 0.48;
      const bOut = hw + 22;
      const alO = a.x - Math.cos(a.yaw) * bOut, azlO = a.z + Math.sin(a.yaw) * bOut;
      const arO = a.x + Math.cos(a.yaw) * bOut, azrO = a.z - Math.sin(a.yaw) * bOut;
      const blO = b.x - Math.cos(b.yaw) * bOut, bzlO = b.z + Math.sin(b.yaw) * bOut;
      const brO = b.x + Math.cos(b.yaw) * bOut, bzrO = b.z - Math.sin(b.yaw) * bOut;
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        alO, a.y + bankH_aL, azlO, axL, a.y - 0.04, azL, bxL, b.y - 0.04, bzL,
        alO, a.y + bankH_aL, azlO, bxL, b.y - 0.04, bzL, blO, b.y + bankH_bL, bzlO,
        axR, a.y - 0.04, azR, arO, a.y + bankH_aR, azrO, brO, b.y + bankH_bR, bzrO,
        axR, a.y - 0.04, azR, brO, b.y + bankH_bR, bzrO, bxR, b.y - 0.04, bzR
      ], 3));
      bGeo.computeVertexNormals();
      grp.add(new THREE.Mesh(bGeo, bankMat));

      // Reflective snow stakes
      if (idx % 3 === 0) {
        const sL = new THREE.Mesh(stakeGeo, stakeMat); sL.position.set(axL - Math.cos(a.yaw) * 0.45, a.y + 0.56, azL + Math.sin(a.yaw) * 0.45);
        const sR = new THREE.Mesh(stakeGeo, stakeMat); sR.position.set(axR + Math.cos(a.yaw) * 0.45, a.y + 0.56, azR - Math.sin(a.yaw) * 0.45);
        grp.add(sL, sR);
      }

      if (Math.abs(a.curv) > 0.022 && idx % 2 === 0) {
        const outLeft = a.curv > 0;
        const cx = outLeft ? axL - Math.cos(a.yaw) * 0.72 : axR + Math.cos(a.yaw) * 0.72;
        const cz = outLeft ? azL + Math.sin(a.yaw) * 0.72 : azR - Math.sin(a.yaw) * 0.72;
        const cv = new THREE.Mesh(chevGeo, chevMat);
        cv.position.set(cx, a.y + 1.15, cz); cv.rotation.y = a.yaw;
        grp.add(cv);
      }

      // Sparse warm amber alpine poles (breaks darkness naturally like a real rally stage)
      if (idx % 24 === 8) {
        const side = (idx % 48 === 8) ? 1 : -1;
        const px = a.x + side * Math.cos(a.yaw) * (hw + 1.25);
        const pz = a.z - side * Math.sin(a.yaw) * (hw + 1.25);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 6), lampPoleMat);
        pole.position.set(px, a.y + 2.7, pz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.25), lampBulbMat);
        bulb.position.set(px - side * Math.cos(a.yaw) * 0.4, a.y + 5.3, pz + side * Math.sin(a.yaw) * 0.4);
        grp.add(pole, bulb);
      }

      // Dense evergreen conifer forest wall framing the road
      for (let t = 0; t < treesPerSeg + 1; t++) {
        const side = (t % 2 === 0) ? -1 : 1;
        const off = hw + 2.3 + sr() * 14.0;
        const tree = buildPine(Math.floor(sr() * 1000));
        tree.position.set(a.x + side * Math.cos(a.yaw) * off, a.y + Math.min(1.6, (off - hw) * 0.08) - 0.15, a.z - side * Math.sin(a.yaw) * off);
        tree.rotation.y = sr() * Math.PI * 2;
        grp.add(tree);
      }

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
      const minI = Math.max(0, ci - 16), maxI = ci + 80;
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

    function followSky(x, z) { mtnGrp.position.set(x, 0, z); stars.position.set(x, 0, z); }
    return { reset, sample, updateWindow, followSky };
  }

  return { createWorld };
})();
