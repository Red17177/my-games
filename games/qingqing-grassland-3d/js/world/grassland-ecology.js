(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function buildGrasslandEcology(scene) {
    var col = QQG.Collision;
    var mats = QQG.Materials;
    var cfg = QQG.CONFIG;
    var vb = cfg.villageBounds;

    var root = new THREE.Group();
    root.name = 'GrasslandEcologyAndAtmosphere';
    scene.add(root);

    // 共享材质（保持低 DrawCall 与高质感）
    var woodWarmMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#b87a44', 'rgba(72, 36, 12, 0.24)'),
      roughness: 0.85
    });
    var woodDarkMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#784924', 'rgba(42, 18, 6, 0.28)'),
      roughness: 0.88
    });
    var wallCreamMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#f5ecd6', 'rgba(130, 108, 76, 0.10)', true),
      roughness: 0.86
    });
    var roofRedMat = mats.makeStylized(0xffffff, {
      map: mats.getRoofTileTexture('#d95b38', 'rgba(110, 32, 14, 0.36)'),
      roughness: 0.76
    });
    var stoneLightMat = mats.makeStylized(0xd6d2c7, { roughness: 0.92, flatShading: true });
    var rockMat = mats.makeStylized(0x9b9e96, { roughness: 0.94, flatShading: true });
    var leafDeepMat = mats.makeStylized(0x3f9e46, { roughness: 0.84 });
    var leafBrightMat = mats.makeStylized(0x63c852, { roughness: 0.82 });
    var pineMat = mats.makeStylized(0x2f7d4a, { roughness: 0.86 });
    var grassTuftMat = mats.makeStylized(0x52b848, { roughness: 0.86, side: THREE.DoubleSide });
    var whiteWoodMat = mats.makeStylized(0xfaf6ec, { roughness: 0.82 });
    var cloudMat = mats.makeStylized(0xffffff, { roughness: 0.92, emissive: 0xdff2ff, emissiveIntensity: 0.16 });

    // 确定性伪随机（保证每次加载地图布局稳定可复现）
    var seed = 20050803;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // 校验外围自然生态放置点是否避开建筑、河道、道路与景点
    function isEcologySpotClear(x, z, riverMargin) {
      if (Math.abs(x) > 158 || Math.abs(z) > 154) return false;
      // 避开青青河道
      var rDist = Math.abs(x - col.getRiverCenterX(z));
      if (rDist < col.getRiverHalfWidth(z) + (riverMargin || 3.5)) return false;
      // 避开羊村围栏及外圈走廊
      var vNorm = Math.pow((x - vb.cx) / (vb.rx + 4.5), 2) + Math.pow((z - vb.cz) / (vb.rz + 4.5), 2);
      if (vNorm < 1.0) return false;
      // 避开主干东西土路
      if (Math.abs(z) < 6.8 && x > -34 && x < 92) return false;
      // 避开东岸魔鬼森林与狼堡核心区（保持暗黑荒林氛围纯粹）
      if (x > 22 && Math.abs(z) < 42) return false;
      if (x > 64 && Math.abs(z) < 62) return false;
      // 避开 4 个外围特色小景点
      if (Math.hypot(x + 42, z + 84) < 13.5) return false; // 北山坡大风车
      if (Math.hypot(x + 32, z - 44) < 10.5) return false; // 森林野餐空地
      if (Math.hypot(x + 20, z + 14) < 7.5) return false;  // 青青草原欢迎牌
      if (Math.hypot(x + 2.2, z - 28) < 8.5) return false; // 河岸钓鱼小码头
      return true;
    }

    var dummy = new THREE.Object3D();

    // ------------------------------------------------------------------
    // 1. 动画级青青草原树林全面升级（带根岔多簇苹果/阔叶树 + 4层叠伞松树 + 河岸弯干椰子树 + 灌木丛）
    // ------------------------------------------------------------------
    var leafShadowMat = mats.makeStylized(0x2d7b38, { roughness: 0.88 });
    var appleRedMat = mats.makeStylized(0xe83b3b, { roughness: 0.45 });
    var palmBarkMat = mats.makeStylized(0xffffff, { map: mats.getPalmBarkTexture(), roughness: 0.88 });
    var coconutMat = mats.makeStylized(0x7c4a22, { roughness: 0.82 });

    var broadTrees = [];
    var pineTrees = [];
    var palmTrees = [];
    for (var attempt = 0; attempt < 1100 && (broadTrees.length < 80 || pineTrees.length < 55 || palmTrees.length < 24); attempt++) {
      var tx = -152 + rand() * 240;
      var tz = -148 + rand() * 296;
      if (!isEcologySpotClear(tx, tz, 4.8)) continue;
      var ty = col.getTerrainHeight(tx, tz);
      if (ty < 0.1) continue;
      var scale = 0.88 + rand() * 0.68;
      var distRiver = Math.abs(tx - col.getRiverCenterX(tz));
      // 河岸附近优先生成标志性弯干椰子树
      if (distRiver < 22 && tx < 24 && palmTrees.length < 24 && rand() < 0.55) {
        palmTrees.push({ x: tx, y: ty, z: tz, s: 0.9 + rand() * 0.45, rot: rand() * Math.PI * 2 });
        continue;
      }
      var isPine = (tx > 25) || (Math.abs(tz) > 95 && rand() < 0.65) || (rand() < 0.34);
      if (isPine && pineTrees.length < 55) {
        pineTrees.push({ x: tx, y: ty, z: tz, s: scale, rot: rand() * Math.PI * 2 });
      } else if (!isPine && broadTrees.length < 80) {
        broadTrees.push({ x: tx, y: ty, z: tz, s: scale, rot: rand() * Math.PI * 2, hasFruit: broadTrees.length % 2 === 0 });
      }
    }

    // 1.1 动画级多簇蓬松阔叶树 / 苹果树（树干 + 3根外露根岔 + 2根分叉主枝 + 6团深浅双色云朵树冠 + 红苹果）
    var btN = broadTrees.length;
    var btTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.56, 3.6, 8), woodDarkMat, btN);
    var btRoots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.32, 1.35, 6), woodDarkMat, btN * 3);
    var btBranches = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 2.2, 6), woodDarkMat, btN * 2);
    var btCrownShadow = new THREE.InstancedMesh(new THREE.SphereGeometry(1.75, 10, 8), leafShadowMat, btN * 3);
    var btCrownMid = new THREE.InstancedMesh(new THREE.SphereGeometry(1.55, 10, 8), leafDeepMat, btN * 2);
    var btCrownTop = new THREE.InstancedMesh(new THREE.SphereGeometry(1.38, 10, 8), leafBrightMat, btN * 2);
    var fruitCount = 0;
    for (var fc = 0; fc < btN; fc++) if (broadTrees[fc].hasFruit) fruitCount += 4;
    var btFruits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 7, 6), appleRedMat, Math.max(1, fruitCount));

    btTrunk.castShadow = !cfg.isMobile;
    btCrownShadow.castShadow = true;

    var rtIdx = 0, brIdx = 0, csIdx = 0, cmIdx = 0, ctIdx = 0, frIdx = 0;
    for (var i = 0; i < btN; i++) {
      var bt = broadTrees[i];
      var cosR = Math.cos(bt.rot), sinR = Math.sin(bt.rot);

      // 粗壮微倾主干
      dummy.rotation.set(0.04, bt.rot, 0.05);
      dummy.scale.set(bt.s, bt.s, bt.s);
      dummy.position.set(bt.x, bt.y + 1.75 * bt.s, bt.z);
      dummy.updateMatrix();
      btTrunk.setMatrixAt(i, dummy.matrix);

      // 3 条外露抓地树根
      for (var rk = 0; rk < 3; rk++) {
        var ra = bt.rot + (rk / 3) * Math.PI * 2;
        dummy.position.set(bt.x + Math.cos(ra) * 0.56 * bt.s, bt.y + 0.36 * bt.s, bt.z + Math.sin(ra) * 0.56 * bt.s);
        dummy.rotation.set(Math.sin(ra) * 0.72, 0, -Math.cos(ra) * 0.72);
        dummy.scale.set(bt.s, bt.s, bt.s);
        dummy.updateMatrix();
        btRoots.setMatrixAt(rtIdx++, dummy.matrix);
      }

      // 2 条斜伸主枝杈
      for (var bk = 0; bk < 2; bk++) {
        var ba = bt.rot + bk * Math.PI + 0.5;
        dummy.position.set(bt.x + Math.cos(ba) * 0.85 * bt.s, bt.y + 3.15 * bt.s, bt.z + Math.sin(ba) * 0.85 * bt.s);
        dummy.rotation.set(Math.sin(ba) * 0.68, 0, -Math.cos(ba) * 0.68);
        dummy.scale.set(bt.s, bt.s, bt.s);
        dummy.updateMatrix();
        btBranches.setMatrixAt(brIdx++, dummy.matrix);
      }

      // 下层 3 团深绿背光树冠（宽厚蓬松）
      var shOffs = [[-1.15, 3.85, 0.45, 1.05], [1.15, 3.9, -0.35, 1.02], [0.05, 3.95, -1.05, 0.98]];
      for (var sk = 0; sk < 3; sk++) {
        var ox = shOffs[sk][0] * cosR - shOffs[sk][2] * sinR;
        var oz = shOffs[sk][0] * sinR + shOffs[sk][2] * cosR;
        dummy.position.set(bt.x + ox * bt.s, bt.y + shOffs[sk][1] * bt.s, bt.z + oz * bt.s);
        dummy.rotation.set(0, bt.rot + sk, 0);
        dummy.scale.set(bt.s * shOffs[sk][3] * 1.12, bt.s * 0.84, bt.s * shOffs[sk][3] * 1.08);
        dummy.updateMatrix();
        btCrownShadow.setMatrixAt(csIdx++, dummy.matrix);
      }

      // 中层 2 团翠绿主冠
      var midOffs = [[0.2, 4.65, 0.78, 1.05], [-0.55, 4.75, -0.55, 1.0]];
      for (var mk = 0; mk < 2; mk++) {
        var mox = midOffs[mk][0] * cosR - midOffs[mk][2] * sinR;
        var moz = midOffs[mk][0] * sinR + midOffs[mk][2] * cosR;
        dummy.position.set(bt.x + mox * bt.s, bt.y + midOffs[mk][1] * bt.s, bt.z + moz * bt.s);
        dummy.rotation.set(0, bt.rot, 0);
        dummy.scale.set(bt.s * midOffs[mk][3] * 1.1, bt.s * 0.88, bt.s * midOffs[mk][3]);
        dummy.updateMatrix();
        btCrownMid.setMatrixAt(cmIdx++, dummy.matrix);
      }

      // 顶层 2 团向阳亮绿高光云冠
      var topOffs = [[0.0, 5.55, 0.12, 1.08], [0.75, 5.2, -0.35, 0.85]];
      for (var tk = 0; tk < 2; tk++) {
        var tox = topOffs[tk][0] * cosR - topOffs[tk][2] * sinR;
        var toz = topOffs[tk][0] * sinR + topOffs[tk][2] * cosR;
        dummy.position.set(bt.x + tox * bt.s, bt.y + topOffs[tk][1] * bt.s, bt.z + toz * bt.s);
        dummy.rotation.set(0, bt.rot, 0);
        dummy.scale.set(bt.s * topOffs[tk][3] * 1.12, bt.s * 0.85, bt.s * topOffs[tk][3]);
        dummy.updateMatrix();
        btCrownTop.setMatrixAt(ctIdx++, dummy.matrix);
      }

      // 苹果树点缀 4 颗饱满红苹果
      if (bt.hasFruit && frIdx + 3 < Math.max(1, fruitCount)) {
        var fOffs = [[-1.3, 4.1, 1.1], [1.4, 4.3, 0.7], [-0.4, 5.2, -1.2], [0.9, 5.0, -0.9]];
        for (var fk = 0; fk < 4; fk++) {
          var fox = fOffs[fk][0] * cosR - fOffs[fk][2] * sinR;
          var foz = fOffs[fk][0] * sinR + fOffs[fk][2] * cosR;
          dummy.position.set(bt.x + fox * bt.s, bt.y + fOffs[fk][1] * bt.s, bt.z + foz * bt.s);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(bt.s, bt.s, bt.s);
          dummy.updateMatrix();
          btFruits.setMatrixAt(frIdx++, dummy.matrix);
        }
      }

      col.addCylinder(bt.x, bt.z, 0.62 * bt.s, bt.y - 0.5, bt.y + 6.0, 'eco_tree');
    }
    btTrunk.instanceMatrix.needsUpdate = true;
    btRoots.instanceMatrix.needsUpdate = true;
    btBranches.instanceMatrix.needsUpdate = true;
    btCrownShadow.instanceMatrix.needsUpdate = true;
    btCrownMid.instanceMatrix.needsUpdate = true;
    btCrownTop.instanceMatrix.needsUpdate = true;
    btFruits.instanceMatrix.needsUpdate = true;
    root.add(btTrunk, btRoots, btBranches, btCrownShadow, btCrownMid, btCrownTop, btFruits);

    // 1.2 河岸与草原经典弯干椰子树（24 棵，带弯曲环纹树干 + 7 片下垂宽椰叶 + 椰子）
    palmTrees.forEach(function (pm) {
      var pg = new THREE.Group();
      pg.position.set(pm.x, pm.y, pm.z);
      pg.rotation.y = pm.rot;
      root.add(pg);

      var h = 6.2 * pm.s;
      var lean = 1.1 * pm.s;
      var pCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * 0.35, h * 0.48, 0),
        new THREE.Vector3(lean, h, 0)
      ]);
      var pTrunk = new THREE.Mesh(new THREE.TubeGeometry(pCurve, 8, 0.28 * pm.s, 7, false), palmBarkMat);
      pTrunk.castShadow = !cfg.isMobile;
      pg.add(pTrunk);

      for (var cn = 0; cn < 3; cn++) {
        var ca = (cn / 3) * Math.PI * 2;
        var nut = new THREE.Mesh(new THREE.SphereGeometry(0.26 * pm.s, 6, 6), coconutMat);
        nut.position.set(lean + Math.cos(ca) * 0.34 * pm.s, h - 0.22 * pm.s, Math.sin(ca) * 0.34 * pm.s);
        pg.add(nut);
      }

      for (var lf = 0; lf < 7; lf++) {
        var la = (lf / 7) * Math.PI * 2;
        var fg = new THREE.Group();
        fg.position.set(lean, h + 0.05 * pm.s, 0);
        fg.rotation.y = la;
        pg.add(fg);
        var b1 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * pm.s, 0.06, 0.62 * pm.s), leafDeepMat);
        b1.position.set(0.75 * pm.s, 0.25 * pm.s, 0);
        b1.rotation.z = 0.25;
        fg.add(b1);
        var b2 = new THREE.Mesh(new THREE.BoxGeometry(1.6 * pm.s, 0.05, 0.44 * pm.s), leafBrightMat);
        b2.position.set(2.1 * pm.s, -0.25 * pm.s, 0);
        b2.rotation.z = -0.58;
        fg.add(b2);
      }
      col.addCylinder(pm.x, pm.z, 0.45 * pm.s, pm.y - 0.5, pm.y + h, 'eco_palm');
    });

    // 1.3 远丘 4 层叠伞卡通松树（彻底告别 2 层简易圆锥）
    var ptN = pineTrees.length;
    var ptTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.42, 3.2, 7), woodDarkMat, ptN);
    var ptTier1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.35, 2.5, 9), leafShadowMat, ptN);
    var ptTier2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.92, 2.35, 9), pineMat, ptN);
    var ptTier3 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 2.15, 9), leafDeepMat, ptN);
    var ptTier4 = new THREE.InstancedMesh(new THREE.ConeGeometry(0.96, 1.85, 9), leafBrightMat, ptN);
    ptTier1.castShadow = !cfg.isMobile;

    for (var p = 0; p < ptN; p++) {
      var pt = pineTrees[p];
      dummy.rotation.set(0, pt.rot, 0);
      dummy.scale.set(pt.s, pt.s, pt.s);
      dummy.position.set(pt.x, pt.y + 1.55 * pt.s, pt.z);
      dummy.updateMatrix();
      ptTrunk.setMatrixAt(p, dummy.matrix);

      dummy.position.set(pt.x, pt.y + 3.1 * pt.s, pt.z);
      dummy.updateMatrix();
      ptTier1.setMatrixAt(p, dummy.matrix);

      dummy.rotation.set(0, pt.rot + 0.35, 0);
      dummy.position.set(pt.x, pt.y + 4.45 * pt.s, pt.z);
      dummy.updateMatrix();
      ptTier2.setMatrixAt(p, dummy.matrix);

      dummy.rotation.set(0, pt.rot + 0.7, 0);
      dummy.position.set(pt.x, pt.y + 5.7 * pt.s, pt.z);
      dummy.updateMatrix();
      ptTier3.setMatrixAt(p, dummy.matrix);

      dummy.rotation.set(0, pt.rot + 1.05, 0);
      dummy.position.set(pt.x, pt.y + 6.8 * pt.s, pt.z);
      dummy.updateMatrix();
      ptTier4.setMatrixAt(p, dummy.matrix);

      col.addCylinder(pt.x, pt.z, 0.52 * pt.s, pt.y - 0.5, pt.y + 7.2, 'eco_pine');
    }
    ptTrunk.instanceMatrix.needsUpdate = true;
    ptTier1.instanceMatrix.needsUpdate = true;
    ptTier2.instanceMatrix.needsUpdate = true;
    ptTier3.instanceMatrix.needsUpdate = true;
    ptTier4.instanceMatrix.needsUpdate = true;
    root.add(ptTrunk, ptTier1, ptTier2, ptTier3, ptTier4);

    // 1.4 饱满双色灌木丛（90 丛，增加草原层次与地面丰富度）
    var bushCoords = [];
    for (var bu = 0; bu < 320 && bushCoords.length < 90; bu++) {
      var bx2 = -146 + rand() * 185;
      var bz2 = -138 + rand() * 276;
      if (!isEcologySpotClear(bx2, bz2, 2.8)) continue;
      var by2 = col.getTerrainHeight(bx2, bz2);
      if (by2 < 0.1) continue;
      bushCoords.push({ x: bx2, y: by2, z: bz2, s: 0.75 + rand() * 0.75, rot: rand() * Math.PI * 2 });
    }
    var bushDarkInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.95, 8, 6), leafDeepMat, bushCoords.length);
    var bushBrightInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.72, 8, 6), leafBrightMat, bushCoords.length);
    for (var bi = 0; bi < bushCoords.length; bi++) {
      var bs = bushCoords[bi];
      dummy.rotation.set(0, bs.rot, 0);
      dummy.scale.set(bs.s * 1.25, bs.s * 0.76, bs.s * 1.1);
      dummy.position.set(bs.x, bs.y + 0.42 * bs.s, bs.z);
      dummy.updateMatrix();
      bushDarkInst.setMatrixAt(bi, dummy.matrix);

      dummy.scale.set(bs.s * 1.05, bs.s * 0.72, bs.s * 0.95);
      dummy.position.set(bs.x + 0.45 * bs.s, bs.y + 0.56 * bs.s, bs.z - 0.3 * bs.s);
      dummy.updateMatrix();
      bushBrightInst.setMatrixAt(bi, dummy.matrix);
    }
    bushDarkInst.instanceMatrix.needsUpdate = true;
    bushBrightInst.instanceMatrix.needsUpdate = true;
    root.add(bushDarkInst, bushBrightInst);

    // ------------------------------------------------------------------
    // 2. 草原花海、草簇与自然卧石（InstancedMesh：360 簇野花 + 420 簇草叶 + 42 块草原石）
    // ------------------------------------------------------------------
    var flowerMax = cfg.isMobile ? 220 : 360;
    var flowerCoords = [];
    // 在河谷草坡、北山坡与野餐林地附近成片聚落生成花海
    var flowerCenters = [
      [-18, -32], [-44, -68], [-22, 22], [-34, 56],
      [-76, -72], [-112, -56], [-128, 42], [-56, 78], [8, -46], [10, 52]
    ];
    for (var f = 0; f < flowerMax * 3 && flowerCoords.length < flowerMax; f++) {
      var c = flowerCenters[f % flowerCenters.length];
      var fx = c[0] + (rand() - 0.5) * 44;
      var fz = c[1] + (rand() - 0.5) * 44;
      if (!isEcologySpotClear(fx, fz, 2.2)) continue;
      var fy = col.getTerrainHeight(fx, fz);
      if (fy < 0.1) continue;
      flowerCoords.push({ x: fx, y: fy, z: fz, s: 0.75 + rand() * 0.65, rot: rand() * Math.PI });
    }

    var flLeafInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.36, 0), leafBrightMat, flowerCoords.length);
    var flBloomInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 6, 6), mats.makeStylized(0xffffff, { roughness: 0.62 }), flowerCoords.length);
    var flPalette = [
      new THREE.Color(0xff6b8b), new THREE.Color(0xffd447), new THREE.Color(0xff8a4c),
      new THREE.Color(0xb388ff), new THREE.Color(0xffffff), new THREE.Color(0x63d8ff)
    ];
    for (var fi = 0; fi < flowerCoords.length; fi++) {
      var fl = flowerCoords[fi];
      dummy.rotation.set(0, fl.rot, 0);
      dummy.scale.set(fl.s, fl.s * 0.68, fl.s);
      dummy.position.set(fl.x, fl.y + 0.16 * fl.s, fl.z);
      dummy.updateMatrix();
      flLeafInst.setMatrixAt(fi, dummy.matrix);

      dummy.scale.set(fl.s, fl.s, fl.s);
      dummy.position.set(fl.x, fl.y + 0.4 * fl.s, fl.z);
      dummy.updateMatrix();
      flBloomInst.setMatrixAt(fi, dummy.matrix);
      flBloomInst.setColorAt(fi, flPalette[fi % flPalette.length]);
    }
    flLeafInst.instanceMatrix.needsUpdate = true;
    flBloomInst.instanceMatrix.needsUpdate = true;
    if (flBloomInst.instanceColor) flBloomInst.instanceColor.needsUpdate = true;
    root.add(flLeafInst, flBloomInst);

    // 草原草簇（十字双片草丛，1 DrawCall）
    var grassMax = cfg.isMobile ? 240 : 420;
    var grassCoords = [];
    for (var g = 0; g < grassMax * 3 && grassCoords.length < grassMax; g++) {
      var gx = -148 + rand() * 195;
      var gz = -142 + rand() * 284;
      if (!isEcologySpotClear(gx, gz, 2.0)) continue;
      var gy = col.getTerrainHeight(gx, gz);
      if (gy < 0.1) continue;
      grassCoords.push({ x: gx, y: gy, z: gz, s: 0.7 + rand() * 0.75, rot: rand() * Math.PI });
    }
    var grassInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 0.78, 4), grassTuftMat, grassCoords.length);
    for (var gi = 0; gi < grassCoords.length; gi++) {
      var gr = grassCoords[gi];
      dummy.position.set(gr.x, gr.y + 0.32 * gr.s, gr.z);
      dummy.rotation.set(0.08, gr.rot, 0.08);
      dummy.scale.set(gr.s, gr.s, gr.s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gi, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    root.add(grassInst);

    // 草原自然卧石（42 块，1 DrawCall）
    var rockCoords = [];
    for (var r = 0; r < 240 && rockCoords.length < 42; r++) {
      var rx = -142 + rand() * 250;
      var rz = -138 + rand() * 276;
      if (!isEcologySpotClear(rx, rz, 3.0)) continue;
      var ry = col.getTerrainHeight(rx, rz);
      if (ry < 0.1) continue;
      rockCoords.push({ x: rx, y: ry, z: rz, s: 0.8 + rand() * 1.45, rot: rand() * Math.PI });
    }
    var rockInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.0, 0), rockMat, rockCoords.length);
    rockInst.receiveShadow = true;
    for (var ri = 0; ri < rockCoords.length; ri++) {
      var rk = rockCoords[ri];
      dummy.position.set(rk.x, rk.y + 0.25 * rk.s, rk.z);
      dummy.rotation.set(0.3, rk.rot, 0.2);
      dummy.scale.set(rk.s * 1.25, rk.s * 0.62, rk.s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(ri, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    root.add(rockInst);

    // ------------------------------------------------------------------
    // 3. 外围经典小景点 ①：北山坡巨型观景大风车（X = -42, Z = -84）
    // ------------------------------------------------------------------
    var hillX = -42;
    var hillZ = -84;
    var hillY = col.getTerrainHeight(hillX, hillZ);
    var hillMill = new THREE.Group();
    hillMill.position.set(hillX, hillY, hillZ);
    hillMill.rotation.y = 0.28; // 面向南方青青草原与羊村全景
    root.add(hillMill);

    // 观景木质栈台与白木护栏
    var millDeck = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 0.42, 16), woodWarmMat);
    millDeck.position.y = 0.15;
    millDeck.receiveShadow = true;
    hillMill.add(millDeck);

    var millBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.1, 2.8, 12), stoneLightMat);
    millBase.position.y = 1.6;
    millBase.castShadow = true;
    hillMill.add(millBase);

    var millTower = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.3, 9.2, 12), wallCreamMat);
    millTower.position.y = 7.4;
    millTower.castShadow = true;
    millTower.receiveShadow = true;
    hillMill.add(millTower);

    var millRoof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 3.4, 12), roofRedMat);
    millRoof.position.y = 13.5;
    millRoof.castShadow = true;
    hillMill.add(millRoof);

    var millDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.25), woodDarkMat);
    millDoor.position.set(0, 1.55, 3.85);
    hillMill.add(millDoor);

    // 巨型 4 翼木格布帆旋转叶片（直径约 13m，高空与地面均极醒目）
    var hillRotor = new THREE.Group();
    hillRotor.position.set(0, 10.8, 2.75);
    hillMill.add(hillRotor);
    var hillHub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.9, 10), woodDarkMat);
    hillHub.rotation.x = Math.PI * 0.5;
    hillRotor.add(hillHub);

    var sailClothMat = mats.makeStylized(0xfff7e2, { roughness: 0.8, side: THREE.DoubleSide });
    for (var hb = 0; hb < 4; hb++) {
      var bp = new THREE.Group();
      bp.rotation.z = hb * Math.PI * 0.5;
      hillRotor.add(bp);
      var spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.4, 0.18), woodDarkMat);
      spar.position.y = 3.2;
      spar.castShadow = true;
      bp.add(spar);
      var sail = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 5.1), sailClothMat);
      sail.position.set(0.76, 3.5, 0.05);
      sail.rotation.y = 0.16;
      bp.add(sail);
      for (var sl = 1.4; sl <= 5.8; sl += 1.1) {
        var slat = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.09), woodDarkMat);
        slat.position.set(0.76, sl, 0.06);
        bp.add(slat);
      }
    }
    col.addCylinder(hillX, hillZ, 4.15, hillY - 0.5, hillY + 14.5, 'north_hill_windmill');

    // ------------------------------------------------------------------
    // 4. 外围经典小景点 ②：森林野餐空地（X = -32, Z = 44，野餐布、篮子、蛋糕与摇摆秋千）
    // ------------------------------------------------------------------
    var picX = -32;
    var picZ = 44;
    var picY = col.getTerrainHeight(picX, picZ);
    var picnic = new THREE.Group();
    picnic.position.set(picX, picY, picZ);
    root.add(picnic);

    // 红白格纹野餐布
    var blanket = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.06, 3.6),
      mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#ff6b6b', '#fff8ee'), roughness: 0.9 })
    );
    blanket.position.y = 0.06;
    blanket.receiveShadow = true;
    picnic.add(blanket);

    // 野餐藤篮 + 双层青草蛋糕 + 果汁瓶
    var basket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.68), woodWarmMat);
    basket.position.set(-1.1, 0.36, -0.7);
    basket.castShadow = true;
    picnic.add(basket);
    var basketHandle = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 12, Math.PI), woodDarkMat);
    basketHandle.position.set(-1.1, 0.62, -0.7);
    picnic.add(basketHandle);

    var picCake = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.28, 12), leafBrightMat);
    picCake.position.set(0.25, 0.23, 0.15);
    picnic.add(picCake);
    var picBerry = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), mats.makeStylized(0xff4d4f, { roughness: 0.5 }));
    picBerry.position.set(0.25, 0.42, 0.15);
    picnic.add(picBerry);

    // 4 个原木墩小凳
    [[-2.8, 0], [2.8, 0], [0, -2.6], [0, 2.6]].forEach(function (st) {
      var stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.56, 8), woodDarkMat);
      stump.position.set(st[0], 0.28, st[1]);
      stump.castShadow = true;
      picnic.add(stump);
    });

    // 原木秋千架（带轻晃木秋千）
    var swingFrame = new THREE.Group();
    swingFrame.position.set(4.8, 0, -2.2);
    swingFrame.rotation.y = -0.45;
    picnic.add(swingFrame);
    [-1.6, 1.6].forEach(function (sx) {
      var p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.6, 6), woodDarkMat);
      p1.position.set(sx, 1.75, -0.45);
      p1.rotation.x = 0.22;
      swingFrame.add(p1);
      var p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.6, 6), woodDarkMat);
      p2.position.set(sx, 1.75, 0.45);
      p2.rotation.x = -0.22;
      swingFrame.add(p2);
    });
    var topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.7, 8), woodDarkMat);
    topBar.rotation.z = Math.PI * 0.5;
    topBar.position.y = 3.4;
    swingFrame.add(topBar);

    var swingPivot = new THREE.Group();
    swingPivot.position.set(0, 3.4, 0);
    swingFrame.add(swingPivot);
    [-0.55, 0.55].forEach(function (rx) {
      var rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 4), whiteWoodMat);
      rope.position.set(rx, -1.18, 0);
      swingPivot.add(rope);
    });
    var swingSeat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.48), woodWarmMat);
    swingSeat.position.set(0, -2.35, 0);
    swingSeat.castShadow = true;
    swingPivot.add(swingSeat);

    // ------------------------------------------------------------------
    // 5. 外围经典小景点 ③：青青草原大欢迎牌（X = -20, Z = -14）
    // ------------------------------------------------------------------
    var welX = -20;
    var welZ = -14;
    var welY = col.getTerrainHeight(welX, welZ);
    var welcomeGroup = new THREE.Group();
    welcomeGroup.position.set(welX, welY, welZ);
    welcomeGroup.rotation.y = 0.52;
    root.add(welcomeGroup);

    [-2.4, 2.4].forEach(function (wx) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), woodDarkMat);
      post.position.set(wx, 2.2, 0);
      post.castShadow = true;
      welcomeGroup.add(post);
    });
    var welRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 1.35), roofRedMat);
    welRoof.position.set(0, 4.5, 0);
    welRoof.castShadow = true;
    welcomeGroup.add(welRoof);

    var welMat = mats.makeStylized(0xffffff, {
      map: mats.makeSignTexture('欢迎来到 · 青青草原', '羊村 · 大肥羊学校 · 狼堡', '#f7df9c', '#2d5e24', '#6b3e16'),
      roughness: 0.66,
      unique: true
    });
    var welBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.85, 0.22),
      [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, welMat, welMat]
    );
    welBoard.position.set(0, 3.1, 0);
    welBoard.castShadow = true;
    welcomeGroup.add(welBoard);
    col.addBox(welX - 2.6, welX + 2.6, welY - 0.5, welY + 4.8, welZ - 0.8, welZ + 0.8, 'welcome_sign');

    // ------------------------------------------------------------------
    // 6. 外围经典小景点 ④：青青河西岸钓鱼小码头（X = -2.2, Z = 28）
    // ------------------------------------------------------------------
    var pierX = -2.2;
    var pierZ = 28;
    var pierY = col.getTerrainHeight(pierX, pierZ);
    var pierBaseY = Math.max(pierY, 0.35);
    var pier = new THREE.Group();
    pier.position.set(pierX, pierBaseY, pierZ);
    root.add(pier);

    var pierDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 2.8), woodWarmMat);
    pierDeck.position.set(1.4, 0.15, 0);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pier.add(pierDeck);
    // 注册钓鱼小码头可行走木栈道台面（玩家可走到码头尽头观河赏灯）
    col.addSurface(pierX - 1.4, pierX + 4.2, pierZ - 1.4, pierZ + 1.4, pierBaseY + 0.26, pierBaseY + 0.26, 'flat', 'fishing_pier');

    [[-0.8, -1.1], [-0.8, 1.1], [3.6, -1.1], [3.6, 1.1]].forEach(function (pp) {
      var pile = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 8), woodDarkMat);
      pile.position.set(pp[0], -0.45, pp[1]);
      pier.add(pile);
    });
    // 竹制钓鱼竿 + 钓鱼线 + 浮漂 + 小木桶
    var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 3.8, 6), mats.makeStylized(0xc9a84c, { roughness: 0.75 }));
    rod.position.set(4.1, 1.25, 0.4);
    rod.rotation.z = -0.82;
    pier.add(rod);
    var bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.55, 10), woodWarmMat);
    bucket.position.set(2.8, 0.52, -0.75);
    pier.add(bucket);

    // 钓鱼码头木柱暖光风灯 + 河面暖光点光源
    var ecoLanternHaloMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0xffd27a,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var ecoLanternMat = mats.makeStylized(0xffe699, { emissive: 0xffb84d, emissiveIntensity: 0.9, roughness: 0.25 });
    var ecoNightLights = [];
    var ecoNightHalos = [];

    var pierPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 6), woodDarkMat);
    pierPost.position.set(3.55, 1.35, -1.05);
    var pierArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), woodDarkMat);
    pierArm.position.set(3.8, 2.48, -1.05);
    var pierBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), ecoLanternMat);
    pierBulb.position.set(4.02, 2.28, -1.05);
    var pierHalo = new THREE.Sprite(ecoLanternHaloMat);
    pierHalo.position.set(4.02, 2.28, -1.05);
    pierHalo.scale.set(1.8, 1.8, 1);
    var pierLight = QQG.LightPool.create(0xffbe66, 0.0, 20, 1.7);
    pierLight.position.set(4.02, 2.5, -1.05);
    pier.add(pierPost, pierArm, pierBulb, pierHalo, pierLight);
    ecoNightLights.push(pierLight);
    ecoNightHalos.push(pierHalo);

    // 北山坡大风车门口暖光挂灯
    var millBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), ecoLanternMat);
    millBulb.position.set(0, 3.15, 4.15);
    var millHalo = new THREE.Sprite(ecoLanternHaloMat);
    millHalo.position.set(0, 3.15, 4.15);
    millHalo.scale.set(2.0, 2.0, 1);
    var millLight = QQG.LightPool.create(0xffbe66, 0.0, 20, 1.7);
    millLight.position.set(0, 3.4, 4.6);
    hillMill.add(millBulb, millHalo, millLight);
    ecoNightLights.push(millLight);
    ecoNightHalos.push(millHalo);

    // ------------------------------------------------------------------
    // 7. 动态生机氛围：西岸晴空飘动卡通白云（Step 7 InstancedMesh 合批为 1 DrawCall）+ 花瓣萤火
    // ------------------------------------------------------------------
    var clouds = [];
    var cloudCount = cfg.isMobile ? 12 : 18;
    var ecoPuffs = [
      [0, 0, 0, 4.2], [-3.6, -0.6, 0.4, 3.0], [3.8, -0.5, -0.3, 3.2],
      [1.4, 1.5, 0.2, 2.8], [-1.5, 1.2, -0.4, 2.6]
    ];
    var ecoCloudInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 9, 7),
      cloudMat,
      cloudCount * ecoPuffs.length
    );
    ecoCloudInst.frustumCulled = false;
    root.add(ecoCloudInst);

    for (var ci = 0; ci < cloudCount; ci++) {
      clouds.push({
        x: -170 + (ci / cloudCount) * 215,
        baseY: 38 + (ci % 4) * 5.5,
        z: -125 + ((ci * 47) % 250),
        scale: 0.75 + (ci % 3) * 0.28,
        speed: 0.85 + (ci % 4) * 0.35,
        phase: ci
      });
    }

    // 晴天备用：柔和花瓣与萤火粒子（晴天模式显示）
    var pCount = cfg.isMobile ? 75 : 150;
    var pPositions = new Float32Array(pCount * 3);
    var pColors = new Float32Array(pCount * 3);
    var pSeeds = [];
    var petalPalette = [
      new THREE.Color(0xffb3c8), new THREE.Color(0xfff5b8),
      new THREE.Color(0xffffff), new THREE.Color(0xffe67a)
    ];

    for (var pi = 0; pi < pCount; pi++) {
      var px = -128 + rand() * 145;
      var py = 1.2 + rand() * 12.0;
      var pz = -105 + rand() * 210;
      pPositions[pi * 3] = px;
      pPositions[pi * 3 + 1] = py;
      pPositions[pi * 3 + 2] = pz;

      var colr = petalPalette[pi % petalPalette.length];
      pColors[pi * 3] = colr.r;
      pColors[pi * 3 + 1] = colr.g;
      pColors[pi * 3 + 2] = colr.b;

      pSeeds.push({
        baseX: px, baseZ: pz,
        speedY: 0.45 + rand() * 0.55,
        phase: rand() * Math.PI * 2,
        isFirefly: pi % 3 === 0
      });
    }

    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    var pMat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    var ambientParticles = new THREE.Points(pGeo, pMat);
    ambientParticles.visible = false;
    root.add(ambientParticles);

    // ------------------------------------------------------------------
    // 7.5 真正的大雪纷飞 3 层动态飘雪系统（围绕玩家 96m 范围无缝循环，默认开启“大雪”）
    // ------------------------------------------------------------------
    var snowTex = mats.getSnowflakeTexture();
    var snowRange = 96;
    var snowHeight = 36;
    var weatherMode = 'heavy'; // 'heavy' | 'blizzard' | 'clear'

    function createSnowLayer(count, size, speedMin, speedMax, driftAmp, opacity) {
      var pos = new Float32Array(count * 3);
      var vel = new Float32Array(count * 3);
      for (var si = 0; si < count; si++) {
        pos[si * 3] = (rand() - 0.5) * snowRange;
        pos[si * 3 + 1] = rand() * snowHeight;
        pos[si * 3 + 2] = (rand() - 0.5) * snowRange;
        vel[si * 3] = (rand() - 0.5) * driftAmp;
        vel[si * 3 + 1] = speedMin + rand() * (speedMax - speedMin);
        vel[si * 3 + 2] = rand() * Math.PI * 2;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var mat = new THREE.PointsMaterial({
        color: 0xffffff,
        map: snowTex,
        size: size,
        transparent: true,
        opacity: opacity,
        alphaTest: 0.02,
        depthWrite: false
      });
      var pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      root.add(pts);
      return { pts: pts, geo: geo, mat: mat, vel: vel, count: count, baseOpacity: opacity };
    }

    var snowLayers = [
      // 第 1 层：鹅毛大雪片（近景最吸睛）
      createSnowLayer(cfg.isMobile ? 160 : 320, 0.92, 2.2, 3.6, 1.4, 0.95),
      // 第 2 层：中层密集主飞雪
      createSnowLayer(cfg.isMobile ? 340 : 680, 0.58, 3.2, 5.2, 2.0, 0.88),
      // 第 3 层：远景漫天细雪幕
      createSnowLayer(cfg.isMobile ? 250 : 500, 0.36, 4.0, 6.4, 2.4, 0.72)
    ];

    function setWeatherMode(mode) {
      weatherMode = mode || 'heavy';
      var isSnow = weatherMode !== 'clear';
      for (var l = 0; l < snowLayers.length; l++) {
        snowLayers[l].pts.visible = isSnow;
        var extra = weatherMode === 'blizzard' ? 0.12 : (weatherMode === 'snowy_night' ? 0.08 : 0);
        snowLayers[l].mat.opacity = Math.min(1.0, snowLayers[l].baseOpacity + extra);
      }
      ambientParticles.visible = !isSnow;
    }
    setWeatherMode('heavy');

    // ------------------------------------------------------------------
    // 8. 每帧动态更新（大风车、秋千、白云、3 层大雪无缝跟随玩家飘落）
    // ------------------------------------------------------------------
    var hillBoostTimer = 0;
    var hillAngle = 0;
    var swingBoostTimer = 0;
    function boostHillWindmill() { hillBoostTimer = 6.5; }
    function pushSwing() { swingBoostTimer = 6.0; }

    function update(dt, elapsed, playerPos, nightBlend) {
      if (hillBoostTimer > 0) hillBoostTimer = Math.max(0, hillBoostTimer - dt);
      if (swingBoostTimer > 0) swingBoostTimer = Math.max(0, swingBoostTimer - dt);
      hillAngle -= dt * (0.52 + (hillBoostTimer / 6.5) * 2.9);
      hillRotor.rotation.z = hillAngle;
      var swAmp = 0.22 + (swingBoostTimer / 6.0) * 0.62;
      swingPivot.rotation.x = Math.sin(elapsed * (swingBoostTimer > 0 ? 2.8 : 1.65)) * swAmp;

      var cIdx = 0;
      dummy.rotation.set(0, 0, 0);
      for (var c = 0; c < clouds.length; c++) {
        var cl = clouds[c];
        cl.x += cl.speed * dt;
        if (cl.x > 42) cl.x = -175;
        var cyNow = cl.baseY + Math.sin(elapsed * 0.4 + cl.phase) * 0.45;
        for (var pf = 0; pf < ecoPuffs.length; pf++) {
          var pInfo = ecoPuffs[pf];
          dummy.position.set(
            cl.x + pInfo[0] * cl.scale,
            cyNow + pInfo[1] * cl.scale,
            cl.z + pInfo[2] * cl.scale
          );
          dummy.scale.set(
            pInfo[3] * cl.scale * 1.25,
            pInfo[3] * cl.scale * 0.72,
            pInfo[3] * cl.scale * 0.95
          );
          dummy.updateMatrix();
          ecoCloudInst.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      ecoCloudInst.instanceMatrix.needsUpdate = true;

      if (weatherMode !== 'clear') {
        var cx = playerPos ? playerPos.x : -20;
        var cy = playerPos ? playerPos.y : 2;
        var cz = playerPos ? playerPos.z : 0;
        var halfR = snowRange * 0.5;
        var speedMul = weatherMode === 'blizzard' ? 1.65 : 1.0;
        var windX = (weatherMode === 'blizzard' ? 4.8 : 1.6) + Math.sin(elapsed * 0.35) * 0.9;
        var windZ = (weatherMode === 'blizzard' ? 2.6 : 0.85) + Math.cos(elapsed * 0.28) * 0.6;

        for (var li = 0; li < snowLayers.length; li++) {
          var ly = snowLayers[li];
          var sAttr = ly.geo.attributes.position;
          var sArr = sAttr.array;
          var sVel = ly.vel;
          for (var si = 0; si < ly.count; si++) {
            var idx3 = si * 3;
            var ph = sVel[idx3 + 2];
            sArr[idx3] += (windX + Math.sin(elapsed * 1.4 + ph) * 1.15) * dt;
            sArr[idx3 + 1] -= sVel[idx3 + 1] * speedMul * dt;
            sArr[idx3 + 2] += (windZ + Math.cos(elapsed * 1.2 + ph) * 0.95) * dt;

            // 无缝循环包裹在玩家周围，走到哪里（含狼堡 4 楼）都漫天大雪
            if (sArr[idx3 + 1] < cy - 6) sArr[idx3 + 1] = cy + snowHeight - 4;
            else if (sArr[idx3 + 1] > cy + snowHeight) sArr[idx3 + 1] = cy - 2;
            if (sArr[idx3] < cx - halfR) sArr[idx3] += snowRange;
            else if (sArr[idx3] > cx + halfR) sArr[idx3] -= snowRange;
            if (sArr[idx3 + 2] < cz - halfR) sArr[idx3 + 2] += snowRange;
            else if (sArr[idx3 + 2] > cz + halfR) sArr[idx3 + 2] -= snowRange;
          }
          sAttr.needsUpdate = true;
        }
      } else {
        var posAttr = pGeo.attributes.position;
        var arr = posAttr.array;
        for (var i = 0; i < pCount; i++) {
          var sd = pSeeds[i];
          var idx = i * 3;
          if (sd.isFirefly) {
            arr[idx] = sd.baseX + Math.sin(elapsed * 0.7 + sd.phase) * 1.8;
            arr[idx + 1] = 1.8 + Math.sin(elapsed * 1.1 + sd.phase) * 1.1 + (i % 3) * 0.8;
            arr[idx + 2] = sd.baseZ + Math.cos(elapsed * 0.6 + sd.phase) * 1.8;
          } else {
            arr[idx] = sd.baseX + Math.sin(elapsed * 0.85 + sd.phase) * 2.2;
            arr[idx + 1] -= sd.speedY * dt;
            if (arr[idx + 1] < 0.6) arr[idx + 1] = 11.5 + (i % 4);
            arr[idx + 2] = sd.baseZ + Math.cos(elapsed * 0.65 + sd.phase) * 1.5;
          }
        }
        posAttr.needsUpdate = true;
      }

      // 河岸钓鱼码头与北山坡大风车雪夜暖灯动态
      var nb = typeof nightBlend === 'number' ? nightBlend : 0;
      ecoLanternHaloMat.opacity = 0.2 + nb * 0.68;
      for (var el = 0; el < ecoNightLights.length; el++) {
        ecoNightLights[el].intensity = nb * 1.4 * (0.94 + Math.sin(elapsed * 2.3 + el) * 0.06);
      }
      for (var eh = 0; eh < ecoNightHalos.length; eh++) {
        var es = (1.35 + nb * 1.1) * (0.95 + Math.sin(elapsed * 2.5 + eh * 1.1) * 0.05);
        ecoNightHalos[eh].scale.set(es, es, 1);
      }
    }

    return {
      root: root,
      boostHillWindmill: boostHillWindmill,
      pushSwing: pushSwing,
      setWeatherMode: setWeatherMode,
      update: update
    };
  }

  QQG.GrasslandEcology = {
    build: buildGrasslandEcology
  };
})(window);
