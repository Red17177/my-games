(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function buildTerrainAndRiver(scene) {
    var cfg = QQG.CONFIG;
    var col = QQG.Collision;
    var mats = QQG.Materials;

    var root = new THREE.Group();
    root.name = 'TerrainAndRiver';

    // =========================================================================
    // 1. 400m × 400m 高质感起伏地形（顶点色分区 + 无缝细草贴图叠加）
    // =========================================================================
    var segs = cfg.isMobile ? 116 : 152;
    var terrainGeo = new THREE.PlaneGeometry(cfg.worldSize, cfg.worldSize, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    var posAttr = terrainGeo.attributes.position;
    var count = posAttr.count;
    var colors = new Float32Array(count * 3);

    var cGrassBright = new THREE.Color(0x64c658);
    var cGrassLush = new THREE.Color(0x95de62);
    var cGrassDeep = new THREE.Color(0x4ca44a);
    var cPathWarm = new THREE.Color(0xe6c78d);
    var cBankSand = new THREE.Color(0xd2ce99);
    var cRiverBed = new THREE.Color(0x2d6772);
    var cDevilGrass = new THREE.Color(0x4a5543);
    var cDevilGround = new THREE.Color(0x52485e);
    var cCliffRock = new THREE.Color(0x3f3a4d);
    var tmpColor = new THREE.Color();

    for (var i = 0; i < count; i++) {
      var x = posAttr.getX(i);
      var z = posAttr.getZ(i);
      var y = col.getTerrainHeight(x, z);
      posAttr.setY(i, y);

      // 多频自然草坡色差
      var n1 = 0.5 + 0.5 * Math.sin(x * 0.042 + Math.cos(z * 0.031));
      var n2 = 0.5 + 0.5 * Math.cos(z * 0.055 - x * 0.025);
      tmpColor.copy(cGrassBright).lerp(cGrassLush, n1 * 0.45).lerp(cGrassDeep, n2 * 0.22);

      // 主干土路（羊村广场 → 羊村大门 → 木桥 → 魔鬼森林 → 狼堡坡道）
      var roadCenterZ = Math.sin(x * 0.042) * 1.3;
      var distMainRoad = Math.abs(z - roadCenterZ);
      var onMainRoad = (x > -76 && x < 80) ? (1 - col.smoothstep(1.9, 4.3, distMainRoad)) : 0;
      if (onMainRoad > 0.01) {
        tmpColor.lerp(cPathWarm, onMainRoad * 0.88);
      }

      // 羊村内部环形广场淡暖土色提示
      var plazaDist = Math.hypot(x + 66, z - 4);
      var onPlaza = 1 - col.smoothstep(8.5, 13.5, plazaDist);
      if (onPlaza > 0.01) {
        tmpColor.lerp(new THREE.Color(0xdfd6bc), onPlaza * 0.72);
      }

      // 东岸魔鬼森林暗紫枯草平滑过渡
      var wolfZone = col.smoothstep(18, 54, x);
      if (wolfZone > 0.001) {
        var darkTone = tmpColor.clone()
          .lerp(cDevilGrass, 0.8)
          .lerp(cDevilGround, col.smoothstep(45, 84, x) * 0.76);
        tmpColor.lerp(darkTone, wolfZone);
      }

      // 狼堡崖坡岩石肌理着色
      if (x > 64 && y > 2.0) {
        var rockMix = col.smoothstep(2.0, 4.6, y);
        tmpColor.lerp(cCliffRock, rockMix * 0.72);
      }

      // 青青河浅滩沙砾与深水河床着色
      var rx = col.getRiverCenterX(z);
      var rHalf = col.getRiverHalfWidth(z);
      var distRiver = Math.abs(x - rx);
      var bankMix = 1 - col.smoothstep(rHalf - 0.8, rHalf + 3.8, distRiver);
      if (bankMix > 0.01) {
        tmpColor.lerp(cBankSand, bankMix * 0.78);
      }
      var bedMix = 1 - col.smoothstep(rHalf * 0.35, rHalf * 0.92, distRiver);
      if (bedMix > 0.01) {
        tmpColor.lerp(cRiverBed, bedMix * 0.85);
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    var terrainMat = mats.makeStylized(0xffffff, {
      vertexColors: true,
      map: mats.getGrassDetailTexture(),
      roughness: 0.92,
      metalness: 0.0
    });
    var terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    root.add(terrainMesh);

    // 羊村入口石板步石路（桥西至羊村大门选址，InstancedMesh 1 DrawCall）
    root.add(buildSteppingStones(col, mats));

    // =========================================================================
    // 2. 蜿蜒青青河动态波光水面 + 岸边白沫 + 经典食人鱼彩蛋
    // =========================================================================
    var riverSteps = 104;
    var riverPositions = [];
    var riverUVs = [];
    var riverBaseY = [];
    var riverIndices = [];
    var zMin = -196;
    var zMax = 196;

    for (var s = 0; s <= riverSteps; s++) {
      var t = s / riverSteps;
      var rz = zMin + (zMax - zMin) * t;
      var rcx = col.getRiverCenterX(rz);
      var hw = col.getRiverHalfWidth(rz) + 2.0;

      for (var k = 0; k < 5; k++) {
        var frac = -1 + (2 * k) / 4; // -1, -0.5, 0, 0.5, 1
        var vx = rcx + frac * hw;
        var vy = -0.34;
        riverPositions.push(vx, vy, rz);
        riverUVs.push((frac + 1) * 0.5, t * 14);
        riverBaseY.push(vy);
      }

      if (s < riverSteps) {
        var row0 = s * 5;
        var row1 = (s + 1) * 5;
        for (var q = 0; q < 4; q++) {
          riverIndices.push(row0 + q, row1 + q, row0 + q + 1);
          riverIndices.push(row0 + q + 1, row1 + q, row1 + q + 1);
        }
      }
    }

    var riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(riverPositions, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(riverUVs, 2));
    riverGeo.setIndex(riverIndices);
    riverGeo.computeVertexNormals();

    var waterTex = mats.getWaterTexture();
    var riverMat = new THREE.MeshStandardMaterial({
      color: 0x52c7f2,
      map: waterTex,
      emissive: 0x0d4f6e,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.16,
      transparent: true,
      opacity: 0.84
    });
    var riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.receiveShadow = true;
    root.add(riverMesh);

    // 河面漂浮荷花灯（8 盏，雪夜随波微漾并泛起柔暖光晕）+ 月光水辉精灵
    var riverLanternHaloMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0xffcc70,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var riverShimmerMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0x9cd8ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var lotusCoreMat = mats.makeStylized(0xffe699, { emissive: 0xffaa38, emissiveIntensity: 0.5, roughness: 0.3 });
    var lotusPetalMat = mats.makeStylized(0xffa6c9, { emissive: 0xd94c7a, emissiveIntensity: 0.2, roughness: 0.5 });
    var riverLanterns = [];
    var lanternZs = [-46, -30, -16, 12, 22, 33, 46, -60];
    for (var rl = 0; rl < lanternZs.length; rl++) {
      var rlz = lanternZs[rl];
      var rlx = col.getRiverCenterX(rlz) + (rl % 2 === 0 ? -1 : 1) * (col.getRiverHalfWidth(rlz) * 0.42);
      var lg = new THREE.Group();
      lg.position.set(rlx, -0.22, rlz);
      var lPad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 8), mats.makeStylized(0x3a9440, { roughness: 0.72 }));
      var lPetal = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), lotusPetalMat);
      lPetal.rotation.x = Math.PI;
      lPetal.position.y = 0.14;
      var lCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lotusCoreMat);
      lCore.position.y = 0.2;
      var lHalo = new THREE.Sprite(riverLanternHaloMat);
      lHalo.position.y = 0.28;
      lHalo.scale.set(1.6, 1.6, 1);
      lg.add(lPad, lPetal, lCore, lHalo);
      root.add(lg);
      riverLanterns.push({ group: lg, halo: lHalo, baseX: rlx, baseZ: rlz, phase: rl * 1.15 });
    }

    var riverShimmers = [];
    [-22, -9, 8, 19, 31, -36].forEach(function (sz2, idx2) {
      var sh = new THREE.Sprite(riverShimmerMat);
      sh.position.set(col.getRiverCenterX(sz2), -0.15, sz2);
      sh.scale.set(5.5, 2.2, 1);
      root.add(sh);
      riverShimmers.push({ sprite: sh, baseX: sh.position.x, phase: idx2 * 1.2 });
    });

    // 河岸生态：青苔鹅卵石、带棕穗香蒲芦苇、睡莲荷花
    root.add(buildRiverBankDetails(col, mats));

    // 青青河经典食人鱼跃水彩蛋（3 条周期性跃出水面并激起白色涟漪环）
    var piranhas = buildRiverPiranhas(col, mats);
    root.add(piranhas.group);

    // =========================================================================
    // 3. 精修版青青河木板吊桥（石基木塔 + 捆绳 + 提灯 + 错落木纹板 + 菱形绳网）
    // =========================================================================
    var bridgeObj = buildSuspensionBridge(cfg, col, mats);
    root.add(bridgeObj.group);

    // =========================================================================
    // 4. 桥头精致雕花迎客木牌 & 两岸代表性考证树种（西岸弯曲椰子树 / 东岸鬼脸魔鬼树）
    // =========================================================================
    var bridgeSignObj = buildBridgeSign(col, mats);
    root.add(bridgeSignObj.group);
    var bankTreesObj = buildSignatureBankTrees(col, mats);
    root.add(bankTreesObj.group);

    // =========================================================================
    // 5. 双层自然起伏低多边形远山群（彻底告别单调纸片圆锥）
    // =========================================================================
    root.add(buildDistantMountains(cfg, mats));

    scene.add(root);

    // 每帧动态更新（水波、流动 UV、提灯微摆、食人鱼跃水涟漪、雪夜月光河面与荷花灯）
    var riverPosAttr = riverGeo.attributes.position;
    var riverDayEmissive = new THREE.Color(0x000000);
    var riverNightEmissive = new THREE.Color(0x16416e);

    function update(elapsed, nightBlend) {
      var nb = typeof nightBlend === 'number' ? nightBlend : 0;
      waterTex.offset.y = -elapsed * 0.16;
      waterTex.offset.x = Math.sin(elapsed * 0.45) * 0.04;

      for (var idx = 0; idx < riverPosAttr.count; idx++) {
        var wx = riverPosAttr.getX(idx);
        var wz = riverPosAttr.getZ(idx);
        var wave = Math.sin(elapsed * 2.1 + wz * 0.26 + wx * 0.2) * 0.065;
        riverPosAttr.setY(idx, riverBaseY[idx] + wave);
      }
      riverPosAttr.needsUpdate = true;

      // 雪夜月光倒影河面与荷花灯脉动
      if (riverMat.emissive) {
        riverMat.emissive.copy(riverDayEmissive).lerp(riverNightEmissive, nb);
        riverMat.emissiveIntensity = nb * 0.48;
      }
      riverLanternHaloMat.opacity = 0.14 + nb * 0.72;
      lotusCoreMat.emissiveIntensity = 0.45 + nb * 1.35;
      lotusPetalMat.emissiveIntensity = 0.12 + nb * 0.55;
      for (var rl2 = 0; rl2 < riverLanterns.length; rl2++) {
        var item = riverLanterns[rl2];
        item.group.position.y = -0.22 + Math.sin(elapsed * 2.1 + item.phase) * 0.05;
        item.group.rotation.y = elapsed * 0.25 + item.phase;
        var lsc = (1.15 + nb * 1.15) * (0.94 + Math.sin(elapsed * 2.6 + item.phase) * 0.06);
        item.halo.scale.set(lsc, lsc, 1);
      }
      riverShimmerMat.opacity = nb * 0.34;
      for (var sh2 = 0; sh2 < riverShimmers.length; sh2++) {
        var shm = riverShimmers[sh2];
        shm.sprite.position.x = shm.baseX + Math.sin(elapsed * 0.8 + shm.phase) * 0.9;
      }

      piranhas.update(elapsed);
      bridgeObj.update(elapsed, nb);
      bridgeSignObj.update(elapsed, nb);
      bankTreesObj.update(elapsed, nb);
    }

    return {
      root: root,
      update: update
    };
  }

  // 桥西至羊村大门的石板步石路
  function buildSteppingStones(col, mats) {
    var count = 28;
    var geo = new THREE.CylinderGeometry(0.68, 0.78, 0.14, 7);
    var mat = mats.makeStylized(0xd8d3c5, { roughness: 0.9 });
    var inst = new THREE.InstancedMesh(geo, mat, count);
    inst.receiveShadow = true;
    var dummy = new THREE.Object3D();

    for (var i = 0; i < count; i++) {
      var x = -14.2 - i * 1.45;
      var z = Math.sin(x * 0.042) * 1.3 + ((i % 2 === 0) ? 0.55 : -0.55);
      var y = col.getTerrainHeight(x, z) + 0.02;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, i * 0.85, 0);
      dummy.scale.set(1.1 + (i % 3) * 0.16, 1, 0.8 + (i % 2) * 0.25);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  }

  // 河岸青苔石、香蒲芦苇（绿茎+棕绒穗）、睡莲与粉色荷花
  function buildRiverBankDetails(col, mats) {
    var group = new THREE.Group();
    var dummy = new THREE.Object3D();

    // 1) 河岸鹅卵石（双色）
    var stoneCount = 110;
    var stoneGeo = new THREE.DodecahedronGeometry(0.55, 1);
    var stoneMat = mats.makeStylized(0x98a2aa, { roughness: 0.88, flatShading: true });
    var stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
    stoneInst.receiveShadow = true;
    for (var si = 0; si < stoneCount; si++) {
      var sz = -145 + (si / stoneCount) * 290;
      if (Math.abs(sz) < 5.5) sz += 7.5;
      var side = (si % 2 === 0) ? -1 : 1;
      var sx = col.getRiverCenterX(sz) + side * (col.getRiverHalfWidth(sz) + 0.2 + (si % 5) * 0.42);
      var sy = col.getTerrainHeight(sx, sz) + 0.06;
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(si * 0.6, si * 1.4, si * 0.3);
      var sc = 0.55 + (si % 5) * 0.26;
      dummy.scale.set(sc * 1.3, sc * 0.62, sc);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(si, dummy.matrix);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    group.add(stoneInst);

    // 2) 香蒲芦苇：绿茎 + 棕黄色香蒲棒穗（各 1 DrawCall）
    var reedCount = 150;
    var stemGeo = new THREE.CylinderGeometry(0.03, 0.06, 1.85, 5);
    var stemMat = mats.makeStylized(0x4b9d48, { roughness: 0.85 });
    var headGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.36, 6);
    var headMat = mats.makeStylized(0x7c4a24, { roughness: 0.9 });

    var stemInst = new THREE.InstancedMesh(stemGeo, stemMat, reedCount);
    var headInst = new THREE.InstancedMesh(headGeo, headMat, reedCount);

    for (var ri = 0; ri < reedCount; ri++) {
      var rz = -135 + (ri / reedCount) * 270;
      if (Math.abs(rz) < 5.8) rz += 8.2;
      var rSide = (ri % 2 === 0) ? -1 : 1;
      var rx = col.getRiverCenterX(rz) + rSide * (col.getRiverHalfWidth(rz) + 0.45 + ((ri * 7) % 5) * 0.34);
      var ry = col.getTerrainHeight(rx, rz);
      var hScale = 0.72 + (ri % 4) * 0.24;
      var tiltX = ((ri % 5) - 2) * 0.06;
      var tiltZ = ((ri % 3) - 1) * 0.07;

      dummy.position.set(rx, ry + 0.85 * hScale, rz);
      dummy.rotation.set(tiltX, ri * 0.9, tiltZ);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      stemInst.setMatrixAt(ri, dummy.matrix);

      dummy.position.set(rx - tiltZ * 0.85, ry + 1.62 * hScale, rz + tiltX * 0.85);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      headInst.setMatrixAt(ri, dummy.matrix);
    }
    stemInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    group.add(stemInst, headInst);

    // 3) 河湾漂浮睡莲叶 + 粉色小荷花（各 1 DrawCall）
    var padCount = 42;
    var padGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.04, 10, 1, false, 0.25, Math.PI * 1.85);
    var padMat = mats.makeStylized(0x43a849, { roughness: 0.7 });
    var lotusGeo = new THREE.ConeGeometry(0.18, 0.24, 6);
    var lotusMat = mats.makeStylized(0xff9ac2, { roughness: 0.65 });

    var padInst = new THREE.InstancedMesh(padGeo, padMat, padCount);
    var lotusInst = new THREE.InstancedMesh(lotusGeo, lotusMat, 14);
    var lotusIdx = 0;

    for (var li = 0; li < padCount; li++) {
      var lz = -85 + (li / padCount) * 170;
      if (Math.abs(lz) < 8) lz += 12;
      var lSide = (li % 2 === 0) ? -1 : 1;
      var lx = col.getRiverCenterX(lz) + lSide * (col.getRiverHalfWidth(lz) - 2.2 - (li % 3) * 0.8);
      var lScale = 0.7 + (li % 4) * 0.22;
      dummy.position.set(lx, -0.27, lz);
      dummy.rotation.set(0, li * 1.7, 0);
      dummy.scale.set(lScale, 1, lScale);
      dummy.updateMatrix();
      padInst.setMatrixAt(li, dummy.matrix);

      if (li % 3 === 0 && lotusIdx < 14) {
        dummy.position.set(lx, -0.15, lz);
        dummy.rotation.set(Math.PI, li, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lotusInst.setMatrixAt(lotusIdx++, dummy.matrix);
      }
    }
    padInst.instanceMatrix.needsUpdate = true;
    lotusInst.instanceMatrix.needsUpdate = true;
    group.add(padInst, lotusInst);

    return group;
  }

  // 青青河经典食人鱼彩蛋（周期性跃出水面并触发白色扩散水环）
  function buildRiverPiranhas(col, mats) {
    var group = new THREE.Group();
    var bodyMat = mats.makeStylized(0x2e6485, { roughness: 0.45 });
    var bellyMat = mats.makeStylized(0xf26d5b, { roughness: 0.55 });
    var finMat = mats.makeStylized(0x1f425c, { roughness: 0.6 });
    var toothMat = mats.makeStylized(0xffffff, { roughness: 0.4 });
    var ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });

    var specs = [
      { z: 16, phase: 0.0, period: 5.5 },
      { z: -19, phase: 2.2, period: 6.2 },
      { z: 36, phase: 4.1, period: 5.8 }
    ];

    var items = [];
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var fish = new THREE.Group();

      var body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), bodyMat);
      body.scale.set(1.45, 0.95, 0.62);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), bellyMat);
      belly.position.set(0.08, -0.14, 0);
      belly.scale.set(1.25, 0.72, 0.56);
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 4), finMat);
      tail.rotation.z = -Math.PI * 0.5;
      tail.position.set(-0.68, 0, 0);
      var dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.35, 4), finMat);
      dorsal.position.set(-0.05, 0.42, 0);
      var jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), toothMat);
      jaw.position.set(0.46, -0.08, 0);

      fish.add(body, belly, tail, dorsal, jaw);
      group.add(fish);

      var ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.58, 16), ringMat.clone());
      ring.rotation.x = -Math.PI / 2;
      group.add(ring);

      items.push({
        fish: fish,
        ring: ring,
        cx: col.getRiverCenterX(sp.z),
        cz: sp.z,
        phase: sp.phase,
        period: sp.period
      });
    }

    function update(elapsed) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var cycle = ((elapsed + it.phase) % it.period) / it.period; // 0 ~ 1
        if (cycle < 0.24) {
          // 跃出水面的抛物线弧度
          var u = cycle / 0.24; // 0 ~ 1
          it.fish.visible = true;
          var jumpY = -0.5 + Math.sin(u * Math.PI) * 2.55;
          var jumpX = it.cx + (u - 0.5) * 3.4;
          it.fish.position.set(jumpX, jumpY, it.cz);
          it.fish.rotation.z = (0.5 - u) * 1.8;
          it.ring.visible = true;
          var rScale = 0.6 + u * 2.6;
          it.ring.position.set(it.cx + (u < 0.5 ? -1.4 : 1.4), -0.26, it.cz);
          it.ring.scale.set(rScale, rScale, 1);
          it.ring.material.opacity = (1 - u) * 0.72;
        } else {
          it.fish.visible = false;
          it.ring.visible = false;
        }
      }
    }

    return { group: group, update: update };
  }

  // 精修版经典青青河木板吊桥
  function buildSuspensionBridge(cfg, col, mats) {
    var b = cfg.bridge;
    var group = new THREE.Group();
    group.name = 'QingqingBridge';

    var woodTex = mats.getWoodTexture('#be824a', 'rgba(72, 36, 12, 0.24)');
    var woodDarkTex = mats.getWoodTexture('#805029', 'rgba(42, 20, 6, 0.3)');
    var ropeTex = mats.getRopeTexture();

    var woodMat = mats.makeStylized(0xffffff, { map: woodTex, roughness: 0.85 });
    var woodDarkMat = mats.makeStylized(0xffffff, { map: woodDarkTex, roughness: 0.88 });
    var ropeMat = mats.makeStylized(0xffffff, { map: ropeTex, roughness: 0.92 });
    var stoneBaseMat = mats.makeStylized(0x8c929c, { roughness: 0.9, flatShading: true });
    var ironMat = mats.makeStylized(0x3a3e47, { roughness: 0.45, metalness: 0.55 });
    var lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe48f });
    var bridgeHaloMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0xffd27a,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // 1) 古朴微倾错落木板（InstancedMesh 1 DrawCall + 颜色微差）
    var plankCount = 36;
    var plankGeo = new THREE.BoxGeometry(0.66, 0.17, b.halfWidth * 2 - 0.16);
    var plankInst = new THREE.InstancedMesh(plankGeo, woodMat, plankCount);
    plankInst.castShadow = true;
    plankInst.receiveShadow = true;
    var dummy = new THREE.Object3D();
    var pColor = new THREE.Color();

    for (var i = 0; i < plankCount; i++) {
      var u = (i + 0.5) / plankCount;
      var px = b.xMin + u * (b.xMax - b.xMin);
      var py = b.baseY + Math.sin(u * Math.PI) * b.archHeight - 0.08;
      var slope = Math.cos(u * Math.PI) * (Math.PI / (b.xMax - b.xMin)) * b.archHeight;
      dummy.position.set(px, py, ((i % 3) - 1) * 0.045);
      dummy.rotation.set(0, ((i % 2 === 0) ? 0.022 : -0.018), Math.atan(slope));
      dummy.scale.set(0.94 + (i % 3) * 0.06, 1, 0.98 + (i % 2) * 0.04);
      dummy.updateMatrix();
      plankInst.setMatrixAt(i, dummy.matrix);

      if (plankInst.setColorAt) {
        var shade = 0.88 + (i % 4) * 0.05;
        pColor.setRGB(shade, shade * 0.97, shade * 0.93);
        plankInst.setColorAt(i, pColor);
      }
    }
    plankInst.instanceMatrix.needsUpdate = true;
    if (plankInst.instanceColor) plankInst.instanceColor.needsUpdate = true;
    group.add(plankInst);

    // 2) 两端 4 座石基加固木桩桥塔 + 捆绳线圈 + 摇曳提灯
    var postGeo = new THREE.CylinderGeometry(0.24, 0.30, 4.1, 8);
    var capGeo = new THREE.ConeGeometry(0.35, 0.48, 8);
    var coilGeo = new THREE.TorusGeometry(0.28, 0.065, 6, 12);
    var plinthGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.72, 7);

    var postCoords = [
      [b.xMin + 0.25, -b.halfWidth],
      [b.xMin + 0.25,  b.halfWidth],
      [b.xMax - 0.25, -b.halfWidth],
      [b.xMax - 0.25,  b.halfWidth]
    ];

    var lanterns = [];
    for (var p = 0; p < postCoords.length; p++) {
      var cx = postCoords[p][0];
      var cz = postCoords[p][1];

      // 石块加固基座
      var plinth = new THREE.Mesh(plinthGeo, stoneBaseMat);
      plinth.position.set(cx, b.baseY - 0.18, cz);
      plinth.receiveShadow = true;
      group.add(plinth);

      // 粗原木塔柱
      var post = new THREE.Mesh(postGeo, woodDarkMat);
      post.position.set(cx, b.baseY + 1.65, cz);
      post.castShadow = true;
      group.add(post);

      // 锥顶木帽
      var cap = new THREE.Mesh(capGeo, woodMat);
      cap.position.set(cx, b.baseY + 3.85, cz);
      group.add(cap);

      // 顶部捆扎麻绳线圈
      for (var r = 0; r < 2; r++) {
        var coil = new THREE.Mesh(coilGeo, ropeMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(cx, b.baseY + 2.75 + r * 0.14, cz);
        group.add(coil);
      }

      // 桥头横木挑梁与暖光铁艺提灯
      var inward = cz > 0 ? -1 : 1;
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.75), woodDarkMat);
      arm.position.set(cx, b.baseY + 3.25, cz + inward * 0.35);
      group.add(arm);

      var lantern = new THREE.Group();
      lantern.position.set(cx, b.baseY + 3.18, cz + inward * 0.65);
      var lTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), ironMat);
      lTop.position.y = -0.14;
      var lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.24, 6), lanternGlowMat);
      lGlass.position.y = -0.32;
      var lBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.06, 6), ironMat);
      lBot.position.y = -0.46;
      var lHalo = new THREE.Sprite(bridgeHaloMat);
      lHalo.position.y = -0.32;
      lHalo.scale.set(2.1, 2.1, 1);
      lantern.add(lTop, lGlass, lBot, lHalo);
      group.add(lantern);
      lanterns.push({ group: lantern, halo: lHalo });

      col.addCylinder(cx, cz, 0.36, 0, b.baseY + 4.0, 'bridge_post');
    }

    // 桥头东西两端 2 盏暖色雪夜真实点光源（照亮木板与河面倒影）
    var bridgeLights = [];
    [b.xMin + 2.4, b.xMax - 2.4].forEach(function (blx) {
      var bLight = QQG.LightPool.create(0xffbe66, 0.0, 22, 1.7);
      bLight.position.set(blx, b.baseY + 3.6, 0);
      group.add(bLight);
      bridgeLights.push(bLight);
    });

    // 3) 两侧三层悬垂麻绳索 + 菱形交叉护网 + 桥索暖色灯串
    var sides = [-b.halfWidth, b.halfWidth];
    var ropeSegs = 22;
    var fairyHalos = [];
    for (var s = 0; s < sides.length; s++) {
      var sz = sides[s];
      var topPts = [];
      var midPts = [];
      var botPts = [];

      for (var k = 0; k <= ropeSegs; k++) {
        var t = k / ropeSegs;
        var rx = b.xMin + 0.25 + t * (b.xMax - b.xMin - 0.5);
        var arch = Math.sin(t * Math.PI) * b.archHeight;
        var sag = Math.sin(t * Math.PI) * -0.58;
        var topY = b.baseY + 2.85 + arch * 0.42 + sag;
        var midY = b.baseY + 1.55 + arch * 0.76 + sag * 0.35;
        var botY = b.baseY + 0.32 + arch;

        topPts.push(new THREE.Vector3(rx, topY, sz));
        midPts.push(new THREE.Vector3(rx, midY, sz));
        botPts.push(new THREE.Vector3(rx, botY, sz));

        // 竖直吊绳 + X 型斜拉绳网
        if (k > 0 && k < ropeSegs) {
          var hLen = topY - botY;
          var drop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, hLen, 5), ropeMat);
          drop.position.set(rx, botY + hLen * 0.5, sz);
          group.add(drop);
        }

        // 顶索每隔 3 节悬挂暖色小灯泡与柔和光晕
        if (k >= 2 && k <= ropeSegs - 2 && k % 3 === 0) {
          var fBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), lanternGlowMat);
          fBulb.position.set(rx, topY - 0.12, sz);
          group.add(fBulb);
          var fHalo = new THREE.Sprite(bridgeHaloMat);
          fHalo.position.set(rx, topY - 0.12, sz);
          fHalo.scale.set(0.95, 0.95, 1);
          group.add(fHalo);
          fairyHalos.push(fHalo);
        }
      }

      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 28, 0.088, 6, false), ropeMat));
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midPts), 24, 0.055, 5, false), ropeMat));
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(botPts), 24, 0.068, 5, false), ropeMat));
    }

    // 底部双纵梁
    var beamGeo = new THREE.BoxGeometry(b.xMax - b.xMin - 0.4, 0.26, 0.26);
    var beamL = new THREE.Mesh(beamGeo, woodDarkMat);
    beamL.position.set(0, b.baseY + 0.28, -b.halfWidth + 0.48);
    var beamR = beamL.clone();
    beamR.position.z = b.halfWidth - 0.48;
    group.add(beamL, beamR);

    function update(elapsed, nb) {
      var n = nb || 0;
      bridgeHaloMat.opacity = 0.22 + n * 0.68;
      for (var bi = 0; bi < bridgeLights.length; bi++) {
        bridgeLights[bi].intensity = n * 1.45 * (0.94 + Math.sin(elapsed * 2.2 + bi * 1.4) * 0.06);
      }
      for (var li = 0; li < lanterns.length; li++) {
        lanterns[li].group.rotation.z = Math.sin(elapsed * 1.8 + li * 1.3) * 0.08;
        lanterns[li].group.rotation.x = Math.cos(elapsed * 1.4 + li) * 0.05;
        var hs = (1.65 + n * 1.2) * (0.95 + Math.sin(elapsed * 2.4 + li) * 0.05);
        lanterns[li].halo.scale.set(hs, hs, 1);
      }
      for (var fi = 0; fi < fairyHalos.length; fi++) {
        var fs = (0.7 + n * 0.65) * (0.94 + Math.sin(elapsed * 3.0 + fi * 0.8) * 0.06);
        fairyHalos[fi].scale.set(fs, fs, 1);
      }
    }

    return { group: group, update: update };
  }

  // 精致雕花斜檐迎客木牌 + 底部小花石圈
  function buildBridgeSign(col, mats) {
    var group = new THREE.Group();
    var x = -16.8;
    var z = 5.4;
    var y = col.getTerrainHeight(x, z);

    var postMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#804d25', 'rgba(42,20,6,0.3)'),
      roughness: 0.88
    });
    var roofMat = mats.makeStylized(0xc95838, { roughness: 0.82 });

    // 双木立柱
    var postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7);
    var pL = new THREE.Mesh(postGeo, postMat);
    pL.position.set(-1.32, 1.5, 0);
    pL.castShadow = true;
    var pR = pL.clone();
    pR.position.x = 1.32;
    group.add(pL, pR);

    // 顶部人字小木檐
    var roofL = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.12, 0.72), roofMat);
    roofL.position.set(0, 3.12, 0.24);
    roofL.rotation.x = 0.42;
    roofL.castShadow = true;
    var roofR = roofL.clone();
    roofR.position.z = -0.24;
    roofR.rotation.x = -0.42;
    group.add(roofL, roofR);

    // 雕花招牌面
    var tex = mats.makeSignTexture('青青草原', '← 羊村  |  狼堡 →');
    var faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 });
    var board = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 1.35, 0.14),
      [postMat, postMat, postMat, postMat, faceMat, faceMat]
    );
    board.position.set(0, 2.15, 0);
    board.castShadow = true;
    group.add(board);

    // 底座小石块与鲜花点缀
    var stoneMat = mats.makeStylized(0x9ca4ac, { roughness: 0.9, flatShading: true });
    var flowerColors = [0xff7aa8, 0xffe055, 0x6fd4ff];
    for (var f = 0; f < 6; f++) {
      var ang = (f / 6) * Math.PI * 2;
      var st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
      st.position.set(Math.cos(ang) * 1.45, 0.12, Math.sin(ang) * 0.65);
      group.add(st);
      var fl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), mats.makeStylized(flowerColors[f % 3]));
      fl.position.set(Math.cos(ang) * 1.15, 0.28, Math.sin(ang) * 0.52);
      group.add(fl);
    }

    // 招牌右檐垂挂暖光小灯笼（夜间照亮青青草原指路牌）
    var signHaloMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0xffd27a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var signLantern = new THREE.Group();
    signLantern.position.set(1.52, 2.86, 0.34);
    var slCord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4), postMat);
    slCord.position.y = -0.15;
    var slBulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mats.makeStylized(0xffe699, { emissive: 0xffb84d, emissiveIntensity: 0.85 }));
    slBulb.position.y = -0.36;
    var slHalo = new THREE.Sprite(signHaloMat);
    slHalo.position.y = -0.36;
    slHalo.scale.set(1.4, 1.4, 1);
    signLantern.add(slCord, slBulb, slHalo);
    group.add(signLantern);

    group.position.set(x, y, z);
    group.rotation.y = Math.PI * 0.22;
    col.addBox(x - 1.5, x + 1.5, y, y + 3.2, z - 0.6, z + 0.6, 'bridge_sign');
    return {
      group: group,
      update: function (elapsed, nb) {
        signLantern.rotation.z = Math.sin(elapsed * 1.9) * 0.08;
        signHaloMat.opacity = 0.2 + nb * 0.68;
        var sc2 = 1.2 + nb * 0.9;
        slHalo.scale.set(sc2, sc2, 1);
      }
    };
  }

  // 两岸标志性考证树种（西岸：经典弯曲椰子树挂果；东岸：阴郁扭曲魔鬼树）
  function buildSignatureBankTrees(col, mats) {
    var group = new THREE.Group();
    var palmBarkMat = mats.makeStylized(0xffffff, { map: mats.getPalmBarkTexture(), roughness: 0.9 });
    var palmLeafMat = mats.makeStylized(0x47b549, { roughness: 0.78, side: THREE.DoubleSide });
    var coconutMat = mats.makeStylized(0x6d421f, { roughness: 0.85 });

    // 西岸经典弯曲椰子树（羊村大门与青青河西岸标志树种）
    var palmCoords = [
      [-18.5, -6.5, 1.05, 0.4],
      [-21.0,  8.8, 0.95, 2.3],
      [-14.5, -18.0, 1.12, 1.1],
      [-19.5,  21.5, 1.00, 3.8],
      [-28.0, -13.0, 1.18, 5.1]
    ];

    for (var i = 0; i < palmCoords.length; i++) {
      var pc = palmCoords[i];
      var px = pc[0], pz = pc[1], ps = pc[2], rotY = pc[3];
      var py = col.getTerrainHeight(px, pz);
      var palm = new THREE.Group();

      // 弯曲弧形树干
      var curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.45, 2.4, 0.1),
        new THREE.Vector3(1.15, 4.9, 0.2),
        new THREE.Vector3(1.55, 7.1, 0.15)
      ]);
      var trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.28, 7, false), palmBarkMat);
      trunk.castShadow = true;
      palm.add(trunk);

      // 树顶 3 颗圆滚滚的棕椰子
      for (var c = 0; c < 3; c++) {
        var ca = (c / 3) * Math.PI * 2;
        var nut = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 6), coconutMat);
        nut.position.set(1.55 + Math.cos(ca) * 0.34, 6.85, 0.15 + Math.sin(ca) * 0.34);
        palm.add(nut);
      }

      // 7 片展开下垂的羽状大椰叶
      for (var lf = 0; lf < 7; lf++) {
        var la = (lf / 7) * Math.PI * 2;
        var leafCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(1.3, 0.65, 0),
          new THREE.Vector3(2.8, 0.15, 0),
          new THREE.Vector3(3.6, -0.85, 0)
        ]);
        var leafGeo = new THREE.TubeGeometry(leafCurve, 8, 0.24, 4, false);
        leafGeo.scale(1, 0.28, 1.45);
        var leaf = new THREE.Mesh(leafGeo, palmLeafMat);
        leaf.position.set(1.55, 7.15, 0.15);
        leaf.rotation.y = la;
        leaf.castShadow = true;
        palm.add(leaf);
      }

      palm.position.set(px, py - 0.1, pz);
      palm.rotation.y = rotY;
      palm.scale.setScalar(ps);
      group.add(palm);
      col.addCylinder(px, pz, 0.42 * ps, py, py + 7.5 * ps, 'palm_tree');
    }

    // 东岸桥头过渡带：考证版鬼脸魔鬼树（鬼脸扭曲树皮 + 外露树根 + 肘弯怪枝 + 垂藤 + 暗绿树冠）
    var devilBarkMat = mats.makeStylized(0xffffff, {
      map: mats.getDevilBarkTexture ? mats.getDevilBarkTexture() : mats.getWoodTexture('#555b3e', 'rgba(24,28,18,0.4)'),
      roughness: 0.94
    });
    var devilLeafMat = mats.makeStylized(0x3a4934, { roughness: 0.9 });
    var devilLeafDarkMat = mats.makeStylized(0x2b3628, { roughness: 0.92 });
    var vineMat = mats.makeStylized(0x2f3b26, { roughness: 0.92 });
    var ghostIronMat = mats.makeStylized(0x221d2b, { roughness: 0.5, metalness: 0.65 });
    var ghostCoreMat = mats.makeStylized(0x7cffb2, { emissive: 0x35e88a, emissiveIntensity: 0.65, roughness: 0.25 });
    var ghostHaloMat = new THREE.SpriteMaterial({
      map: mats.getSoftGlowTexture(),
      color: 0x5effa8,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var ghostLanterns = [];
    var devilCoords = [
      [18.5, -7.2, 1.08, 0.8],
      [20.2,  8.5, 0.98, 2.6],
      [28.5, -11.5, 1.18, 4.1],
      [31.0,  12.2, 1.12, 1.4],
      [38.5, -5.8, 1.24, 5.2]
    ];

    for (var d = 0; d < devilCoords.length; d++) {
      var dc = devilCoords[d];
      var dx = dc[0], dz = dc[1], ds = dc[2], dRot = dc[3];
      var dy = col.getTerrainHeight(dx, dz);
      var tree = new THREE.Group();

      var mainT = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 5.4, 8), devilBarkMat);
      mainT.position.y = 2.65;
      mainT.rotation.z = 0.08;
      mainT.castShadow = true;
      tree.add(mainT);

      // 3 条扭曲外露树根
      for (var r = 0; r < 3; r++) {
        var ra = (r / 3) * Math.PI * 2 + 0.4;
        var rt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 1.5, 6), devilBarkMat);
        rt.position.set(Math.cos(ra) * 0.72, 0.35, Math.sin(ra) * 0.72);
        rt.rotation.z = -Math.cos(ra) * 0.85;
        rt.rotation.x = Math.sin(ra) * 0.85;
        tree.add(rt);
      }

      // 魔鬼树标志性的两条肘弯怪手枝干 + 垂藤 + 暗绿树冠
      for (var b = -1; b <= 1; b += 2) {
        var armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(b * 0.25, 3.2, 0),
          new THREE.Vector3(b * 1.45, 3.85, b * 0.25),
          new THREE.Vector3(b * 2.35, 5.15, b * 0.15)
        ]);
        var arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.18, 6, false), devilBarkMat);
        arm.castShadow = true;
        tree.add(arm);

        var crown = new THREE.Mesh(new THREE.SphereGeometry(1.25, 9, 7), devilLeafMat);
        crown.position.set(b * 2.25, 5.35, 0.15 * b);
        crown.scale.set(1.25, 0.74, 1.05);
        crown.castShadow = true;
        tree.add(crown);

        var vine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 1.7, 5), vineMat);
        vine.position.set(b * 1.85, 4.2, 0.25 * b);
        tree.add(vine);
      }

      var topCrown = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 8), devilLeafDarkMat);
      topCrown.position.set(0.18, 5.85, 0);
      topCrown.scale.set(1.3, 0.76, 1.18);
      topCrown.castShadow = true;
      tree.add(topCrown);

      // 桥东魔鬼树挂上幽绿摇曳幽灵灯（雪夜过渡氛围核心）
      if (d < 4) {
        var gPivot = new THREE.Group();
        gPivot.position.set(1.95, 4.65, 0.2);
        var gCord = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 4), ghostIronMat);
        gCord.position.y = -0.36;
        var gCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), ghostIronMat);
        gCap.position.y = -0.74;
        var gCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), ghostCoreMat);
        gCore.position.y = -0.96;
        var gHalo = new THREE.Sprite(ghostHaloMat);
        gHalo.position.y = -0.96;
        gHalo.scale.set(1.8, 1.8, 1);
        gPivot.add(gCord, gCap, gCore, gHalo);
        tree.add(gPivot);
        ghostLanterns.push({ pivot: gPivot, halo: gHalo, phase: d * 1.45 });
      }

      tree.position.set(dx, dy - 0.15, dz);
      tree.rotation.y = dRot;
      tree.scale.setScalar(ds);
      group.add(tree);
      col.addCylinder(dx, dz, 0.65 * ds, dy, dy + 6.4 * ds, 'devil_tree');
    }

    // 桥东魔鬼树林入口幽绿环境点光源（仅雪夜亮起）
    var bankGhostLight = QQG.LightPool.create(0x4dff9e, 0.0, 24, 1.7);
    bankGhostLight.position.set(21.5, col.getTerrainHeight(21.5, 0) + 4.0, 0);
    group.add(bankGhostLight);

    function update(elapsed, nb) {
      ghostHaloMat.opacity = 0.18 + nb * 0.72;
      ghostCoreMat.emissiveIntensity = 0.65 + nb * 1.35;
      bankGhostLight.intensity = nb * 1.35 * (0.92 + Math.sin(elapsed * 2.2) * 0.08);
      for (var gi = 0; gi < ghostLanterns.length; gi++) {
        var gl = ghostLanterns[gi];
        gl.pivot.rotation.z = Math.sin(elapsed * 1.65 + gl.phase) * 0.11;
        var gs = (1.35 + nb * 1.05) * (0.94 + Math.sin(elapsed * 2.8 + gl.phase) * 0.06);
        gl.halo.scale.set(gs, gs, 1);
      }
    }

    return { group: group, update: update };
  }

  // 双层起伏连绵低多边形远山环（近层柔绿丘陵 + 远层高山，东侧暗紫狼牙山）
  function buildDistantMountains(cfg, mats) {
    var group = new THREE.Group();
    group.name = 'DistantMountains';

    var nearGreen = mats.makeStylized(0x63b567, { roughness: 0.94, flatShading: true });
    var farGreen = mats.makeStylized(0x509866, { roughness: 0.95, flatShading: true });
    var nearWolf = mats.makeStylized(0x4c4064, { roughness: 0.95, flatShading: true });
    var farWolf = mats.makeStylized(0x3a2f52, { roughness: 0.96, flatShading: true });

    var count = 42;
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2;
      var radius = 186 + (i % 3) * 14;
      var mx = Math.cos(ang) * radius;
      var mz = Math.sin(ang) * radius;
      var isWolf = mx > 34;

      // 用非均匀缩放的二十面体/多面山体替代生硬圆锥，形态更自然连绵
      var h = isWolf ? (36 + (i % 4) * 12) : (20 + (i % 5) * 7);
      var w = isWolf ? (28 + (i % 3) * 9) : (38 + (i % 4) * 10);
      var geo = isWolf ? new THREE.ConeGeometry(w, h, 5) : new THREE.DodecahedronGeometry(w * 0.72, 1);

      var m = new THREE.Mesh(
        geo,
        isWolf ? (i % 2 === 0 ? nearWolf : farWolf) : (i % 2 === 0 ? nearGreen : farGreen)
      );
      if (isWolf) {
        m.position.set(mx, h * 0.44 - 3, mz);
        m.scale.set(1.15, 1.0, 0.85);
      } else {
        m.position.set(mx, h * 0.25 - 6, mz);
        m.scale.set(1.35, h / (w * 0.85), 1.1);
      }
      m.rotation.y = i * 1.1;
      group.add(m);
    }

    return group;
  }

  QQG.TerrainRiver = {
    build: buildTerrainAndRiver
  };
})(window);
