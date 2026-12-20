(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function buildSheepGateSchool(scene) {
    var col = QQG.Collision;
    var mats = QQG.Materials;
    var cfg = QQG.CONFIG;
    var vb = cfg.villageBounds;

    var root = new THREE.Group();
    root.name = 'SheepGateAndSchool';
    scene.add(root);

    // 共享材质（控制材质数与 DrawCall）
    var woodWarmMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#b87a44', 'rgba(72, 36, 12, 0.25)'),
      roughness: 0.84
    });
    var woodDarkMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#7c4c26', 'rgba(42, 18, 6, 0.30)'),
      roughness: 0.86
    });
    var ironBlackMat = mats.makeStylized(0x272d36, { roughness: 0.42, metalness: 0.72 });
    var metalSilverMat = mats.makeStylized(0xcfd8e3, { roughness: 0.32, metalness: 0.82 });
    var brassGoldMat = mats.makeStylized(0xe2b64c, { roughness: 0.35, metalness: 0.75 });
    var stoneLightMat = mats.makeStylized(0xd6d2c7, { roughness: 0.92, flatShading: true });
    var stoneDarkMat = mats.makeStylized(0x9b9992, { roughness: 0.94, flatShading: true });
    var wallWhiteMat = mats.makeStylized(0xf9f5ea, { roughness: 0.86 });
    var wallCreamMat = mats.makeStylized(0xf2e8cf, { roughness: 0.88 });
    var roofRedMat = mats.makeStylized(0xffffff, {
      map: mats.getRoofTileTexture('#d95b38', 'rgba(110, 32, 14, 0.38)'),
      roughness: 0.76
    });
    var thatchMat = mats.makeStylized(0xffffff, {
      map: mats.getThatchTexture(),
      roughness: 0.95
    });
    var leafGreenMat = mats.makeStylized(0x46a948, { roughness: 0.82, side: THREE.DoubleSide });
    var doorGreenMat = mats.makeStylized(0x3f8f54, { roughness: 0.74 });
    var windowGlassMat = mats.makeStylized(0x7ccbf2, { roughness: 0.18, metalness: 0.18 });
    var cableBlackMat = mats.makeStylized(0x1f242c, { roughness: 0.72, metalness: 0.2 });
    var insulatorYellowMat = mats.makeStylized(0xf3c642, { roughness: 0.45, metalness: 0.1 });

    // 轻量 Web Audio 开关门音效（无外部资源依赖）
    var audioCtx = null;

    // ------------------------------------------------------------------
    // 1. 2005 经典原版羊村大铁门（X = -24.6, Z = 0，朝向 +X 青青河吊桥）
    //    严格还原：圆润雕塑大木羊头(- -眯眯眼+弯羊角+下垂耳) + 粗饱满红蓝彩绘木桩图腾柱
    //    + 柱顶棕榈叶簇与银色高压电极 + 弧顶细密黑铁双开门 + 两侧夹道弯干带果椰子树
    // ------------------------------------------------------------------
    var gateX = -24.6;
    var gateZ = 0;
    var gateY = col.getTerrainHeight(gateX, gateZ);
    var gateGroup = new THREE.Group();
    gateGroup.position.set(gateX, gateY, gateZ);
    root.add(gateGroup);

    // 门前自然土石过渡地坪
    var gatePad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 9.2), stoneLightMat);
    gatePad.position.set(0, 0.01, 0);
    gatePad.receiveShadow = true;
    gateGroup.add(gatePad);

    var electrodeTips = [];
    var electrodeWorldPos = [];

    // 柔和弯曲扇形棕榈叶辅助函数（告别硬圆锥）
    function addArchingFrond(parent, x, y, z, yaw, len, droop, width) {
      var fg = new THREE.Group();
      fg.position.set(x, y, z);
      fg.rotation.y = yaw;
      parent.add(fg);

      var segs = 4;
      for (var s = 0; s < segs; s++) {
        var u0 = s / segs;
        var u1 = (s + 1) / segs;
        var um = (u0 + u1) * 0.5;
        var px = um * len;
        var py = Math.sin(um * Math.PI * 0.85) * (len * 0.28) - um * um * droop;
        var segW = width * (1.0 - um * 0.62);
        var segL = (len / segs) * 1.12;
        var pitch = Math.cos(um * Math.PI * 0.85) * 0.45 - um * (droop / len) * 1.55;
        var blade = new THREE.Mesh(new THREE.BoxGeometry(segL, 0.05, segW), leafGreenMat);
        blade.position.set(px, py, 0);
        blade.rotation.z = pitch;
        blade.castShadow = true;
        fg.add(blade);
      }
    }

    // 1.1 左右粗饱满红/蓝三段式部落彩绘木桩图腾柱 + 棕榈绿叶冠 + 银色高压电极尖塔
    var totemSides = [
      { z: -3.45, variant: 'left' },
      { z: 3.45, variant: 'right' }
    ];
    totemSides.forEach(function (side) {
      var pillarGroup = new THREE.Group();
      pillarGroup.position.set(0, 0, side.z);
      gateGroup.add(pillarGroup);

      // 圆石基座
      var plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.98, 0.55, 12), stoneDarkMat);
      plinth.position.y = 0.27;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      pillarGroup.add(plinth);

      // 粗壮饱满三段彩绘木桩图腾（正面朝 +X）
      var totemMat = mats.makeStylized(0xffffff, {
        map: mats.getTotemTexture(side.variant),
        roughness: 0.78,
        unique: true
      });
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 4.75, 16), totemMat);
      shaft.position.y = 2.9;
      shaft.rotation.y = Math.PI * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pillarGroup.add(shaft);

      // 柱顶圆润木冠收口
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.68, 0.28, 14), woodWarmMat);
      cap.position.y = 5.38;
      pillarGroup.add(cap);

      // 柱顶茂密扇形绿叶丛（10 片向上舒展的宽叶，还原经典草冠）
      for (var f = 0; f < 10; f++) {
        var ang = (f / 10) * Math.PI * 2;
        addArchingFrond(pillarGroup, Math.cos(ang) * 0.25, 5.45, Math.sin(ang) * 0.25, ang, 1.55, 0.35, 0.42);
      }

      // 图腾后侧竖立的银色高压避雷电极尖柱（与原版一致位于绿叶丛后上方）
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 3.2, 8), metalSilverMat);
      rod.position.set(-0.35, 6.75, 0);
      rod.castShadow = true;
      pillarGroup.add(rod);

      for (var r = 0; r < 3; r++) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 - r * 0.02, 0.05, 6, 12), insulatorYellowMat);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(-0.35, 6.1 + r * 0.55, 0);
        pillarGroup.add(ring);
      }

      var tipMat = mats.makeStylized(0x74e8ff, {
        roughness: 0.2,
        metalness: 0.2,
        emissive: 0x35c9ff,
        emissiveIntensity: 0.85,
        unique: true
      });
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), tipMat);
      tip.position.set(-0.35, 8.45, 0);
      pillarGroup.add(tip);
      electrodeTips.push(tip);
      electrodeWorldPos.push(new THREE.Vector3(gateX - 0.35, gateY + 8.45, gateZ + side.z));

      col.addCylinder(gateX, gateZ + side.z, 0.92, gateY - 1, gateY + 8, 'village_gate_pillar');
    });

    // 1.2 连接左右图腾柱的柔和拱形木梁
    var archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 4.9, -3.45),
      new THREE.Vector3(0, 5.75, -1.75),
      new THREE.Vector3(0, 6.05, 0),
      new THREE.Vector3(0, 5.75, 1.75),
      new THREE.Vector3(0, 4.9, 3.45)
    ]);
    var archBeam = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 24, 0.24, 10, false), woodDarkMat);
    archBeam.castShadow = true;
    gateGroup.add(archBeam);

    // 1.3 门顶经典圆润木雕大羊头（彻底告别硬方块！还原饱满圆脸 + 眯眯眼 + 弯角 + 下垂耳）
    var sheepHeadGroup = new THREE.Group();
    sheepHeadGroup.position.set(0.18, 7.25, 0);
    gateGroup.add(sheepHeadGroup);

    var sheepWoodMat = mats.makeStylized(0xd7a674, {
      map: mats.getWoodTexture('#d7a674', 'rgba(112, 68, 32, 0.22)'),
      roughness: 0.82
    });
    var sheepShadeMat = mats.makeStylized(0xc6935f, { roughness: 0.85 });
    var hornMat = mats.makeStylized(0x8e572b, { roughness: 0.76 });
    var eyeLineMat = mats.makeStylized(0x4b2a12, { roughness: 0.72 });

    // 圆润饱满木雕羊头主轮廓（扁椭球 + 圆润双颊 + 柔和下巴）
    var mainFace = new THREE.Mesh(new THREE.SphereGeometry(1.55, 22, 16), sheepWoodMat);
    mainFace.scale.set(0.55, 0.96, 1.22);
    mainFace.castShadow = true;
    sheepHeadGroup.add(mainFace);

    // 额头圆润木雕隆起 & 两侧圆脸颊
    [-0.95, 0.95].forEach(function (cz) {
      var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.86, 14, 12), sheepWoodMat);
      cheek.scale.set(0.62, 0.88, 0.95);
      cheek.position.set(0.12, -0.32, cz);
      sheepHeadGroup.add(cheek);
    });
    var chin = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 10), sheepShadeMat);
    chin.scale.set(0.6, 0.72, 0.92);
    chin.position.set(0.15, -1.02, 0);
    sheepHeadGroup.add(chin);

    // 头顶三团柔和波浪木雕卷顶
    [[0, 1.38, 0, 0.68], [0, 1.24, -0.78, 0.56], [0, 1.24, 0.78, 0.56]].forEach(function (w) {
      var tuft = new THREE.Mesh(new THREE.SphereGeometry(w[3], 12, 10), sheepWoodMat);
      tuft.position.set(w[0], w[1], w[2]);
      tuft.scale.set(0.65, 0.62, 0.92);
      tuft.castShadow = true;
      sheepHeadGroup.add(tuft);
    });

    // 正反双面立体“眯眯眼（- -）”与竖向木雕中缝（远近都清晰锐利）
    [1, -1].forEach(function (faceDir) {
      [-0.76, 0.76].forEach(function (ez) {
        var eyeBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.68), eyeLineMat);
        eyeBar.position.set(faceDir * 0.86, -0.04, ez);
        sheepHeadGroup.add(eyeBar);
      });
      // 柔和鼻翼小竖线
      var seamL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.05), eyeLineMat);
      seamL.position.set(faceDir * 0.85, 0.05, -0.45);
      sheepHeadGroup.add(seamL);
      var seamR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.05), eyeLineMat);
      seamR.position.set(faceDir * 0.85, 0.05, 0.45);
      sheepHeadGroup.add(seamR);
    });

    // 左右圆润下垂木雕小羊耳 + 经典外弯深棕羊角
    [-1, 1].forEach(function (sideSign) {
      var ear = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), sheepShadeMat);
      ear.scale.set(0.45, 0.95, 0.62);
      ear.position.set(0.05, 0.15, sideSign * 1.98);
      ear.rotation.x = sideSign * 0.48;
      ear.castShadow = true;
      sheepHeadGroup.add(ear);

      var hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, 0.88, sideSign * 1.15),
        new THREE.Vector3(0.08, 1.48, sideSign * 1.92),
        new THREE.Vector3(0.18, 1.56, sideSign * 2.62),
        new THREE.Vector3(0.22, 1.15, sideSign * 2.88)
      ]);
      var horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 18, 0.24, 10, false), hornMat);
      horn.castShadow = true;
      sheepHeadGroup.add(horn);
    });

    // 1.4 弧顶细密黑铁栏杆双开大门（净宽 5.5m，支持交互开关）
    var leftLeafPivot = new THREE.Group();
    leftLeafPivot.position.set(0, 0.06, -2.75);
    gateGroup.add(leftLeafPivot);

    var rightLeafPivot = new THREE.Group();
    rightLeafPivot.position.set(0, 0.06, 2.75);
    gateGroup.add(rightLeafPivot);

    function buildGateLeaf(pivot, dirZ) {
      var leafW = 2.72;
      // 门轴立柱 + 中缝立柱
      var innerPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.15, 0.14), ironBlackMat);
      innerPost.position.set(0, 2.08, dirZ * 0.07);
      innerPost.castShadow = true;
      pivot.add(innerPost);

      var outerPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.72, 0.14), ironBlackMat);
      outerPost.position.set(0, 2.36, dirZ * (leafW - 0.07));
      outerPost.castShadow = true;
      pivot.add(outerPost);

      // 流畅拱形顶梁（CatmullRom 曲线平滑上拱）
      var topArch = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 4.15, dirZ * 0.07),
        new THREE.Vector3(0, 4.55, dirZ * (leafW * 0.5)),
        new THREE.Vector3(0, 4.72, dirZ * (leafW - 0.07))
      ]);
      var topRail = new THREE.Mesh(new THREE.TubeGeometry(topArch, 12, 0.08, 6, false), ironBlackMat);
      topRail.castShadow = true;
      pivot.add(topRail);

      // 底部横梁
      var botRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, leafW), ironBlackMat);
      botRail.position.set(0, 0.22, dirZ * (leafW * 0.5));
      pivot.add(botRail);

      // 9 根细密笔直黑铁栏杆（精准对齐顶弧）
      for (var b = 1; b <= 9; b++) {
        var u = b / 10;
        var barH = 4.15 + Math.sin(u * Math.PI * 0.5) * 0.57;
        var bz = dirZ * (u * leafW);
        var vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, barH, 6), ironBlackMat);
        vBar.position.set(0, barH * 0.5, bz);
        vBar.castShadow = true;
        pivot.add(vBar);
      }

      // 中缝经典铁门锁扣与圆环拉手
      var latch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.22), ironBlackMat);
      latch.position.set(0.06, 2.05, dirZ * (leafW - 0.22));
      pivot.add(latch);
      var handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 14), brassGoldMat);
      handle.rotation.y = Math.PI * 0.5;
      handle.position.set(0.15, 2.05, dirZ * (leafW - 0.3));
      pivot.add(handle);
    }

    buildGateLeaf(leftLeafPivot, 1);
    buildGateLeaf(rightLeafPivot, -1);

    // 门内侧电控门锁箱（红/绿状态灯）
    var lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.42), stoneDarkMat);
    lockBox.position.set(-0.65, 1.55, -2.85);
    gateGroup.add(lockBox);
    var lockLedMat = mats.makeStylized(0xff4d4f, {
      emissive: 0xff3b30,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      unique: true
    });
    var lockLed = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), lockLedMat);
    lockLed.position.set(-0.48, 1.68, -2.85);
    gateGroup.add(lockLed);

    col.addBox(gateX - 0.55, gateX + 0.55, gateY - 0.5, gateY + 5.5, gateZ - 2.8, gateZ + 2.8, 'village_gate');

    // 1.5 大门两侧标志性弯干带果大椰子树（对照 2005 经典画面：夹道成对高大椰子树+成串椰子）
    var gatePalmBarkMat = mats.makeStylized(0xffffff, { map: mats.getPalmBarkTexture(), roughness: 0.88 });
    var coconutMat = mats.makeStylized(0x7c4a22, { roughness: 0.8 });
    function buildHeroCoconutPalm(px, pz, height, leanX, leanZ) {
      var py = col.getTerrainHeight(px, pz);
      var pg = new THREE.Group();
      pg.position.set(px, py, pz);
      root.add(pg);

      var curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(leanX * 0.35, height * 0.45, leanZ * 0.35),
        new THREE.Vector3(leanX, height, leanZ)
      ]);
      var trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.34, 8, false), gatePalmBarkMat);
      trunk.castShadow = true;
      pg.add(trunk);

      // 树冠下 3 颗圆润棕色大椰子
      for (var c = 0; c < 3; c++) {
        var ca = (c / 3) * Math.PI * 2 + 0.4;
        var nut = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), coconutMat);
        nut.scale.set(0.95, 1.15, 0.95);
        nut.position.set(leanX + Math.cos(ca) * 0.42, height - 0.25, leanZ + Math.sin(ca) * 0.42);
        pg.add(nut);
      }

      // 8 片自然下垂的宽大羽状椰叶
      for (var f = 0; f < 8; f++) {
        var fa = (f / 8) * Math.PI * 2;
        addArchingFrond(pg, leanX, height + 0.1, leanZ, fa, 3.85, 1.45, 0.72);
      }
      col.addCylinder(px, pz, 0.48, py - 0.5, py + height, 'gate_palm');
    }

    buildHeroCoconutPalm(-20.8, -7.2, 7.8, 0.9, -0.7);
    buildHeroCoconutPalm(-20.8, 7.2, 8.2, 0.8, 0.8);
    buildHeroCoconutPalm(-22.4, -13.6, 7.2, -0.6, -1.0);
    buildHeroCoconutPalm(-22.4, 13.6, 7.4, -0.5, 1.1);
    buildHeroCoconutPalm(-27.2, -14.8, 6.8, -0.7, -0.6);
    buildHeroCoconutPalm(-27.2, 14.8, 7.0, -0.7, 0.6);

    // ------------------------------------------------------------------
    // 2. 环绕羊村防狼高压电网围栏（灰白石基座 + 6 层横向银灰铁管 + 密集黑铁丝网卷）
    // ------------------------------------------------------------------
    var fenceSegments = [];
    var segCount = 96;
    for (var i = 0; i < segCount; i++) {
      var a0 = (i / segCount) * Math.PI * 2;
      var a1 = ((i + 1) / segCount) * Math.PI * 2;
      var x0 = vb.cx + Math.cos(a0) * vb.rx;
      var z0 = vb.cz + Math.sin(a0) * vb.rz;
      var x1 = vb.cx + Math.cos(a1) * vb.rx;
      var z1 = vb.cz + Math.sin(a1) * vb.rz;
      var mx = (x0 + x1) * 0.5;
      var mz = (z0 + z1) * 0.5;

      if (mx > -30 && Math.abs(mz) < 4.3) continue;

      var dx = x1 - x0;
      var dz = z1 - z0;
      var len = Math.hypot(dx, dz);
      var rotY = Math.atan2(dx, dz);
      var gy = col.getTerrainHeight(mx, mz);

      fenceSegments.push({ x: mx, y: gy, z: mz, x0: x0, z0: z0, len: len, rotY: rotY });

      var c1x = x0 + dx * 0.25;
      var c1z = z0 + dz * 0.25;
      var c2x = x0 + dx * 0.75;
      var c2z = z0 + dz * 0.75;
      col.addCylinder(c1x, c1z, 0.55, gy - 1, gy + 4.4, 'village_fence');
      col.addCylinder(c2x, c2z, 0.55, gy - 1, gy + 4.4, 'village_fence');
    }

    var fCount = fenceSegments.length;
    var dummy = new THREE.Object3D();

    var baseWallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 1.05, 1), stoneLightMat, fCount);
    var postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 4.1, 6), metalSilverMat, fCount);
    var railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1), metalSilverMat, fCount * 6);
    var coilInst = new THREE.InstancedMesh(new THREE.TorusGeometry(0.36, 0.036, 5, 10), ironBlackMat, fCount * 4);

    baseWallInst.receiveShadow = true;
    postInst.castShadow = true;

    var railIdx = 0;
    var coilIdx = 0;
    for (var s = 0; s < fCount; s++) {
      var seg = fenceSegments[s];

      dummy.position.set(seg.x, seg.y + 0.36, seg.z);
      dummy.rotation.set(0, seg.rotY, 0);
      dummy.scale.set(1, 1, seg.len + 0.16);
      dummy.updateMatrix();
      baseWallInst.setMatrixAt(s, dummy.matrix);

      var py = col.getTerrainHeight(seg.x0, seg.z0);
      dummy.position.set(seg.x0, py + 2.02, seg.z0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(s, dummy.matrix);

      for (var rIdx = 0; rIdx < 6; rIdx++) {
        dummy.position.set(seg.x, seg.y + 1.12 + rIdx * 0.54, seg.z);
        dummy.rotation.set(0, seg.rotY, 0);
        dummy.scale.set(1, 1, seg.len + 0.08);
        dummy.updateMatrix();
        railInst.setMatrixAt(railIdx++, dummy.matrix);
      }

      for (var cIdx = 0; cIdx < 4; cIdx++) {
        var frac = ((cIdx + 0.5) / 4 - 0.5) * seg.len;
        dummy.position.set(
          seg.x + Math.sin(seg.rotY) * frac,
          seg.y + 2.35 + (cIdx % 2) * 1.45,
          seg.z + Math.cos(seg.rotY) * frac
        );
        dummy.rotation.set(0.35, seg.rotY + Math.PI * 0.35, 0.15);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coilInst.setMatrixAt(coilIdx++, dummy.matrix);
      }
    }
    baseWallInst.instanceMatrix.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    railInst.instanceMatrix.needsUpdate = true;
    coilInst.instanceMatrix.needsUpdate = true;
    root.add(baseWallInst, postInst, railInst, coilInst);

    // ------------------------------------------------------------------
    // 3. 门内左右双高脚茅草瞭望哨塔（贴近大门后侧，金黄茅草顶高耸出围墙剪影）
    // ------------------------------------------------------------------
    function buildWatchtower(tx, tz, hasTelescope) {
      var ty = col.getTerrainHeight(tx, tz);
      var tg = new THREE.Group();
      tg.position.set(tx, ty, tz);
      root.add(tg);

      var legOffsets = [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]];
      legOffsets.forEach(function (o) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 5.4, 8), woodDarkMat);
        leg.position.set(o[0], 2.65, o[1]);
        leg.castShadow = true;
        tg.add(leg);
      });

      for (var b = 0; b < 4; b++) {
        var brace = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), woodWarmMat);
        brace.position.set(b < 2 ? 0 : (b === 2 ? -1.4 : 1.4), 2.4, b < 2 ? (b === 0 ? -1.4 : 1.4) : 0);
        if (b >= 2) brace.rotation.y = Math.PI * 0.5;
        brace.rotation.z = 0.42;
        tg.add(brace);
      }

      var deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.26, 3.6), woodWarmMat);
      deck.position.y = 5.2;
      deck.castShadow = true;
      deck.receiveShadow = true;
      tg.add(deck);

      var railConfigs = [
        [1.7, 5.8, 0, 0.12, 0.95, 3.4],
        [0, 5.8, -1.7, 3.4, 0.95, 0.12],
        [0, 5.8, 1.7, 3.4, 0.95, 0.12]
      ];
      railConfigs.forEach(function (rc) {
        var rBar = new THREE.Mesh(new THREE.BoxGeometry(rc[3], 0.16, rc[5]), woodDarkMat);
        rBar.position.set(rc[0], 6.1, rc[2]);
        tg.add(rBar);
        var rMid = new THREE.Mesh(new THREE.BoxGeometry(rc[3], 0.12, rc[5]), woodWarmMat);
        rMid.position.set(rc[0], 5.65, rc[2]);
        tg.add(rMid);
      });

      legOffsets.forEach(function (o) {
        var rp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.55, 6), woodDarkMat);
        rp.position.set(o[0], 6.45, o[1]);
        tg.add(rp);
      });

      // 饱满金黄茅草伞顶（比围墙高出近一倍，完美复刻原版远景构图）
      var thatchRoof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 2.75, 14), thatchMat);
      thatchRoof.position.y = 8.95;
      thatchRoof.castShadow = true;
      tg.add(thatchRoof);

      var ladderGroup = new THREE.Group();
      ladderGroup.position.set(-2.05, 2.55, 0);
      ladderGroup.rotation.z = -0.22;
      tg.add(ladderGroup);
      [-0.36, 0.36].forEach(function (lz) {
        var sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.4, 6), woodDarkMat);
        sideRail.position.z = lz;
        ladderGroup.add(sideRail);
      });
      for (var rung = -2.2; rung <= 2.2; rung += 0.48) {
        var step = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.74, 6), woodWarmMat);
        step.rotation.x = Math.PI * 0.5;
        step.position.y = rung;
        ladderGroup.add(step);
      }

      if (hasTelescope) {
        var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.9, 6), ironBlackMat);
        stand.position.set(1.0, 5.75, 0.3);
        tg.add(stand);
        var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.15, 10), brassGoldMat);
        tube.rotation.z = Math.PI * 0.45;
        tube.position.set(1.22, 6.22, 0.3);
        tg.add(tube);
      } else {
        var bell = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 10), brassGoldMat);
        bell.position.set(1.3, 6.8, 0);
        tg.add(bell);
      }

      col.addBox(tx - 1.7, tx + 1.7, ty - 0.5, ty + 9.5, tz - 1.7, tz + 1.7, 'watchtower');
    }

    buildWatchtower(-29.8, -8.8, true);
    buildWatchtower(-29.8, 8.8, false);

    // 左侧椰树间的彩色吊床（还原动画经典细节）
    var hammockGroup = new THREE.Group();
    var hmY = col.getTerrainHeight(-32.5, -17.5);
    hammockGroup.position.set(-32.5, hmY, -17.5);
    root.add(hammockGroup);

    var palmBarkMat = mats.makeStylized(0xffffff, { map: mats.getPalmBarkTexture(), roughness: 0.9 });
    [[-2.2, 0], [2.2, 0]].forEach(function (pPos, idx) {
      var sign = idx === 0 ? -1 : 1;
      var trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(pPos[0], 0, 0),
        new THREE.Vector3(pPos[0] + sign * 0.35, 2.4, 0),
        new THREE.Vector3(pPos[0] + sign * 0.85, 4.9, 0)
      ]);
      var trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 10, 0.22, 8, false), palmBarkMat);
      trunk.castShadow = true;
      hammockGroup.add(trunk);

      for (var lf = 0; lf < 6; lf++) {
        var a = (lf / 6) * Math.PI * 2;
        var leaf = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.1, 5), leafGreenMat);
        leaf.scale.set(1, 1, 0.25);
        leaf.position.set(pPos[0] + sign * 0.85 + Math.cos(a) * 0.9, 4.95, Math.sin(a) * 0.9);
        leaf.rotation.z = -Math.cos(a) * 1.1;
        leaf.rotation.x = Math.sin(a) * 1.1;
        hammockGroup.add(leaf);
      }
      col.addCylinder(-32.5 + pPos[0], -17.5, 0.4, hmY - 1, hmY + 5, 'hammock_palm');
    });

    var hammockPivot = new THREE.Group();
    hammockPivot.position.set(0, 1.7, 0);
    hammockGroup.add(hammockPivot);
    var clothCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.0, 0, 0),
      new THREE.Vector3(-0.9, -0.55, 0),
      new THREE.Vector3(0, -0.72, 0),
      new THREE.Vector3(0.9, -0.55, 0),
      new THREE.Vector3(2.0, 0, 0)
    ]);
    var hammockCloth = new THREE.Mesh(
      new THREE.TubeGeometry(clothCurve, 16, 0.34, 6, false),
      mats.makeStylized(0xff8a4c, { roughness: 0.88 })
    );
    hammockCloth.scale.set(1, 0.32, 1.5);
    hammockPivot.add(hammockCloth);

    // ------------------------------------------------------------------
    // 4. 羊村配电房（-33.5, 16.5）+ 架空高压电缆连接大门电极
    // ------------------------------------------------------------------
    var prX = -33.5;
    var prZ = 16.5;
    var prY = col.getTerrainHeight(prX, prZ);
    var prGroup = new THREE.Group();
    prGroup.position.set(prX, prY, prZ);
    root.add(prGroup);

    var prBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.4, 3.8), wallCreamMat);
    prBody.position.y = 1.7;
    prBody.castShadow = true;
    prBody.receiveShadow = true;
    prGroup.add(prBody);

    var prPlinth = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.45, 4.1), stoneDarkMat);
    prPlinth.position.y = 0.22;
    prGroup.add(prPlinth);

    var prRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 1.55, 4), mats.makeStylized(0x5b6a7c, { roughness: 0.78 }));
    prRoof.rotation.y = Math.PI * 0.25;
    prRoof.position.y = 4.15;
    prRoof.castShadow = true;
    prGroup.add(prRoof);

    // 绿色钢门 + 高压警示牌 + 闪烁电源指示灯
    var prDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.14), doorGreenMat);
    prDoor.position.set(0, 1.15, -1.9);
    prGroup.add(prDoor);

    var warnMat = mats.makeStylized(0xffffff, {
      map: mats.makeSignTexture('⚡ 高压电网', '羊村防狼配电房', '#ffd447', '#2b1c08', '#d93829'),
      roughness: 0.68,
      unique: true
    });
    var warnSign = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.85, 0.08), warnMat);
    warnSign.position.set(1.45, 2.15, -1.93);
    prGroup.add(warnSign);

    var prLedMat = mats.makeStylized(0x38e54d, {
      emissive: 0x22c55e,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      unique: true
    });
    var prLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), prLedMat);
    prLed.position.set(-1.35, 2.35, -1.94);
    prGroup.add(prLed);

    // 屋顶 2 根高压陶瓷绝缘柱 + 架空电缆接到大门电极棒
    var prInsulatorTops = [];
    [-0.9, 0.9].forEach(function (ox) {
      var ins = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.25, 8), insulatorYellowMat);
      ins.position.set(ox, 4.95, 0);
      prGroup.add(ins);
      prInsulatorTops.push(new THREE.Vector3(prX + ox, prY + 5.5, prZ));
    });

    for (var c = 0; c < 2; c++) {
      var pStart = prInsulatorTops[c];
      var pEnd = electrodeWorldPos[c === 0 ? 1 : 0];
      var pMid = pStart.clone().lerp(pEnd, 0.5);
      pMid.y -= 1.65;
      var wireCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
      var wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 18, 0.045, 6, false), cableBlackMat);
      root.add(wire);
    }

    col.addBox(prX - 2.6, prX + 2.6, prY - 0.5, prY + 5.5, prZ - 2.1, prZ + 2.1, 'power_room');

    // ------------------------------------------------------------------
    // 5. 大肥羊学校（按 2005 经典动画重做：卷角原木校门 + 铁艺大门 + 中庭双层喷泉 + 可入内主教学楼教室）
    // ------------------------------------------------------------------
    var scX = -72;
    var scY = col.getTerrainHeight(scX, -24);
    var schoolGroup = new THREE.Group();
    schoolGroup.position.set(scX, scY, 0);
    root.add(schoolGroup);

    var schoolWoodLightMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#d69a5c', 'rgba(112, 62, 22, 0.24)'),
      roughness: 0.82
    });
    var schoolTerracottaMat = mats.makeStylized(0xffffff, {
      map: mats.getRoofTileTexture('#d97642', 'rgba(122, 48, 18, 0.34)'),
      roughness: 0.78
    });
    var schoolWallCreamMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#fbf5e6', 'rgba(148, 124, 92, 0.09)', false),
      roughness: 0.86
    });
    var schoolFloorGreenMat = mats.makeStylized(0x8ed152, { roughness: 0.88 });
    var schoolDoorWoodMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#c48447', 'rgba(84, 44, 16, 0.28)'),
      roughness: 0.8
    });
    var schoolWinFrameMat = mats.makeStylized(0x6b4022, { roughness: 0.84 });

    // 校园暖沙色中庭地坪与通往主路的石板大道
    var courtyardSlab = new THREE.Mesh(
      new THREE.BoxGeometry(31.2, 0.12, 29.2),
      mats.makeStylized(0xebd4a7, { roughness: 0.92 })
    );
    courtyardSlab.position.set(0, 0.01, -28.5);
    courtyardSlab.receiveShadow = true;
    schoolGroup.add(courtyardSlab);

    var entryWalkway = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.12, 16.5),
      mats.makeStylized(0xe5c994, { roughness: 0.92 })
    );
    entryWalkway.position.set(0, 0.015, -6.5);
    entryWalkway.receiveShadow = true;
    schoolGroup.add(entryWalkway);

    // 5.1 经典原版校门（Z = -14：双粗原木圆立柱 + 羊角卷花横木牌匾 + 敞开黑铁艺双门）
    var schoolGateZ = -14;
    var sgGroup = new THREE.Group();
    sgGroup.position.set(0, 0, schoolGateZ);
    schoolGroup.add(sgGroup);

    [-3.55, 3.55].forEach(function (gx) {
      var sgBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.42, 12), stoneLightMat);
      sgBase.position.set(gx, 0.21, 0);
      sgBase.castShadow = true;
      sgGroup.add(sgBase);

      var sgPost = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 4.65, 12), schoolWoodLightMat);
      sgPost.position.set(gx, 2.68, 0);
      sgPost.castShadow = true;
      sgGroup.add(sgPost);

      var sgCap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), schoolWoodLightMat);
      sgCap.scale.set(1, 0.65, 1);
      sgCap.position.set(gx, 5.02, 0);
      sgGroup.add(sgCap);

      col.addCylinder(scX + gx, schoolGateZ, 0.54, scY - 0.5, scY + 5.4, 'school_gate_post');
    });

    // 顶部经典厚木横匾（还原原版宽木板 + 左右上翘羊角卷花装饰）
    var schoolPlaqueMat = mats.makeStylized(0xffffff, {
      map: mats.getSchoolPlaqueTexture(),
      roughness: 0.66,
      unique: true
    });
    var schoolPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(7.9, 1.52, 0.34),
      [schoolWoodLightMat, schoolWoodLightMat, schoolWoodLightMat, schoolWoodLightMat, schoolPlaqueMat, schoolPlaqueMat]
    );
    schoolPlaque.position.set(0, 5.45, 0);
    schoolPlaque.castShadow = true;
    sgGroup.add(schoolPlaque);

    // 牌匾顶边左右卷曲羊角雕花
    [-3.1, 3.1].forEach(function (sx) {
      var sign = sx < 0 ? -1 : 1;
      var scrollCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx - sign * 0.45, 6.18, 0),
        new THREE.Vector3(sx, 6.62, 0),
        new THREE.Vector3(sx + sign * 0.42, 6.46, 0),
        new THREE.Vector3(sx + sign * 0.25, 6.16, 0)
      ]);
      var scrollMesh = new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 12, 0.14, 7, false), schoolWoodLightMat);
      scrollMesh.castShadow = true;
      sgGroup.add(scrollMesh);
    });

    // 敞开式黑铁艺双扇校门（还原动画敞开迎客形态，方便玩家直接步入校园）
    [-1, 1].forEach(function (gSign) {
      var leafPivot = new THREE.Group();
      leafPivot.position.set(gSign * 3.2, 0.12, 0);
      leafPivot.rotation.y = -gSign * 1.25; // 向校内大幅敞开
      sgGroup.add(leafPivot);

      var leafW = 2.6;
      var leafH = 3.55;
      var dir = -gSign;
      // 上下横梁
      [0.25, leafH - 0.15].forEach(function (hy) {
        var hBar = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.08), ironBlackMat);
        hBar.position.set(dir * leafW * 0.5, hy, 0);
        leafPivot.add(hBar);
      });
      // 7 根竖向细铁栏与矛尖
      for (var bi = 0; bi <= 6; bi++) {
        var bx = dir * (0.12 + (bi / 6) * (leafW - 0.24));
        var vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, leafH, 6), ironBlackMat);
        vBar.position.set(bx, leafH * 0.5, 0);
        leafPivot.add(vBar);
        var spear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 5), ironBlackMat);
        spear.position.set(bx, leafH + 0.09, 0);
        leafPivot.add(spear);
      }
    });

    // 校园白色尖顶木栅栏（InstancedMesh）+ 门前木花槽粉花
    var picketCoords = [];
    for (var px = -15.5; px <= -4.1; px += 0.82) picketCoords.push([px, -14, 0]);
    for (var px2 = 4.1; px2 <= 15.5; px2 += 0.82) picketCoords.push([px2, -14, 0]);
    for (var pz = -14.8; pz >= -42.5; pz -= 0.92) {
      picketCoords.push([-15.5, pz, Math.PI * 0.5]);
      picketCoords.push([15.5, pz, Math.PI * 0.5]);
    }
    for (var bpx = -15.0; bpx <= 15.0; bpx += 0.92) picketCoords.push([bpx, -43, 0]);

    var picketInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 1.55, 0.1), wallWhiteMat, picketCoords.length);
    var picketTipInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.34, 4), wallWhiteMat, picketCoords.length);
    picketInst.castShadow = true;
    for (var pi = 0; pi < picketCoords.length; pi++) {
      dummy.position.set(picketCoords[pi][0], 0.78, picketCoords[pi][1]);
      dummy.rotation.set(0, picketCoords[pi][2], 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      picketInst.setMatrixAt(pi, dummy.matrix);

      dummy.position.set(picketCoords[pi][0], 1.72, picketCoords[pi][1]);
      dummy.rotation.set(0, picketCoords[pi][2] + Math.PI * 0.25, 0);
      dummy.updateMatrix();
      picketTipInst.setMatrixAt(pi, dummy.matrix);
    }
    picketInst.instanceMatrix.needsUpdate = true;
    picketTipInst.instanceMatrix.needsUpdate = true;
    schoolGroup.add(picketInst, picketTipInst);

    col.addBox(scX - 15.8, scX - 3.9, scY - 0.5, scY + 2.2, -14.35, -13.65, 'school_fence');
    col.addBox(scX + 3.9, scX + 15.8, scY - 0.5, scY + 2.2, -14.35, -13.65, 'school_fence');
    col.addBox(scX + 15.2, scX + 15.9, scY - 0.5, scY + 2.2, -43.2, -14.0, 'school_fence');
    col.addBox(scX - 15.9, scX - 15.2, scY - 0.5, scY + 2.2, -43.2, -26.5, 'school_fence');
    col.addBox(scX - 15.9, scX - 15.2, scY - 0.5, scY + 2.2, -19.0, -14.0, 'school_fence');
    col.addBox(scX - 15.8, scX + 15.8, scY - 0.5, scY + 2.2, -43.35, -42.65, 'school_fence');

    // 校门前双侧长条木花槽与粉红花卉（贴合原版动画白栅栏后花坛）
    var flowerColors = [0xff88b5, 0xffd447, 0xff6b8b, 0xffb3d1];
    [-9.8, 9.8].forEach(function (fxCenter) {
      var trough = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.72, 0.85), woodWarmMat);
      trough.position.set(fxCenter, 0.36, -13.35);
      trough.castShadow = true;
      schoolGroup.add(trough);
      for (var fi = -4.4; fi <= 4.4; fi += 1.1) {
        var bush = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), leafGreenMat);
        bush.scale.set(1.15, 0.75, 0.95);
        bush.position.set(fxCenter + fi, 0.88, -13.35);
        schoolGroup.add(bush);
        var fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 6, 6),
          mats.makeStylized(flowerColors[Math.abs(Math.round(fi * 2)) % flowerColors.length], { roughness: 0.65 })
        );
        fl.position.set(fxCenter + fi + 0.12, 1.22, -13.28);
        schoolGroup.add(fl);
      }
    });

    // 5.2 中庭经典双层灰石“M”形双弧喷泉（Z = -23）
    var fountainGroup = new THREE.Group();
    fountainGroup.position.set(0, 0.06, -23);
    schoolGroup.add(fountainGroup);

    var basinRim = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.32, 10, 28), stoneLightMat);
    basinRim.rotation.x = Math.PI * 0.5;
    basinRim.position.y = 0.48;
    basinRim.castShadow = true;
    basinRim.receiveShadow = true;
    fountainGroup.add(basinRim);

    var basinWall = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.15, 0.52, 28), stoneLightMat);
    basinWall.position.y = 0.26;
    fountainGroup.add(basinWall);

    var fountainWater = new THREE.Mesh(
      new THREE.CircleGeometry(2.85, 24),
      mats.makeStylized(0x45c8f5, { roughness: 0.16, metalness: 0.12, transparent: true, opacity: 0.88 })
    );
    fountainWater.rotation.x = -Math.PI * 0.5;
    fountainWater.position.y = 0.52;
    fountainGroup.add(fountainWater);

    var spoutBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 1.35, 12), stoneLightMat);
    spoutBase.position.y = 0.88;
    spoutBase.castShadow = true;
    fountainGroup.add(spoutBase);

    var spoutBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.45, 0.42, 16), stoneLightMat);
    spoutBowl.position.y = 1.65;
    fountainGroup.add(spoutBowl);

    var waterDropMat = mats.makeStylized(0xdaf6ff, {
      roughness: 0.12,
      emissive: 0x62d6ff,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.88
    });
    var fountainDrops = [];
    var dropGeo = new THREE.SphereGeometry(0.11, 6, 6);
    for (var d = 0; d < 28; d++) {
      var sideSign = d % 2 === 0 ? 1 : -1;
      var dropMesh = new THREE.Mesh(dropGeo, waterDropMat);
      fountainGroup.add(dropMesh);
      fountainDrops.push({
        mesh: dropMesh,
        side: sideSign,
        phase: (Math.floor(d / 2) / 14)
      });
    }
    col.addCylinder(scX, -23, 3.25, scY - 0.5, scY + 2.5, 'school_fountain');

    // 校园旗杆与飘扬校旗（东侧 X = +11.5, Z = -20.5）
    var flagPoleGroup = new THREE.Group();
    flagPoleGroup.position.set(11.5, 0.06, -20.5);
    schoolGroup.add(flagPoleGroup);

    var flagPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.6, 8), stoneLightMat);
    flagPedestal.position.y = 0.3;
    flagPoleGroup.add(flagPedestal);

    var flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 8.6, 8), metalSilverMat);
    flagPole.position.y = 4.6;
    flagPole.castShadow = true;
    flagPoleGroup.add(flagPole);

    var flagFinial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), brassGoldMat);
    flagFinial.position.y = 8.95;
    flagPoleGroup.add(flagFinial);

    var schoolFlag = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.25, 6, 2),
      mats.makeStylized(0xffc93c, { roughness: 0.72, side: THREE.DoubleSide })
    );
    schoolFlag.position.set(1.08, 8.1, 0);
    flagPoleGroup.add(schoolFlag);
    col.addCylinder(scX + 11.5, -20.5, 1.0, scY - 0.5, scY + 8.5, 'school_flagpole');

    // 5.3 大肥羊学校主教学楼（Z = -35.5，四墙围合可步入经典教室 + 橙棕瓦顶 + 左侧二楼阁楼塔 + 屋顶大望远镜）
    var mainBld = new THREE.Group();
    mainBld.position.set(0, 0.06, -35.5);
    schoolGroup.add(mainBld);

    // 室内亮绿卡通教室地板（与外部石台阶衔接）
    var classFloor = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.46, 9.6), schoolFloorGreenMat);
    classFloor.position.y = 0.23;
    classFloor.receiveShadow = true;
    mainBld.add(classFloor);

    // 室内天花板（防抬头露空）
    var classCeil = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.24, 9.4), schoolWallCreamMat);
    classCeil.position.y = 6.2;
    mainBld.add(classCeil);

    // 四面真实墙体（正面中央留 3.4m 宽大门洞可直接走入教室）
    var backWall = new THREE.Mesh(new THREE.BoxGeometry(18.0, 6.2, 0.55), schoolWallCreamMat);
    backWall.position.set(0, 3.35, -4.52);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    mainBld.add(backWall);

    [-8.72, 8.72].forEach(function (sx) {
      var sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 9.6), schoolWallCreamMat);
      sideWall.position.set(sx, 3.35, 0);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      mainBld.add(sideWall);
    });

    // 正面左右两段墙体 + 门洞上方横梁墙
    [-5.35, 5.35].forEach(function (fx) {
      var fWall = new THREE.Mesh(new THREE.BoxGeometry(7.3, 6.2, 0.55), schoolWallCreamMat);
      fWall.position.set(fx, 3.35, 4.52);
      fWall.castShadow = true;
      fWall.receiveShadow = true;
      mainBld.add(fWall);
    });
    var doorHeaderWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.75, 0.55), schoolWallCreamMat);
    doorHeaderWall.position.set(0, 5.08, 4.52);
    doorHeaderWall.castShadow = true;
    mainBld.add(doorHeaderWall);

    // 敞开的经典木质双开教室大门 + 三级石台阶
    for (var st = 0; st < 3; st++) {
      var stepMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4 + st * 0.45, 0.16, 0.72), stoneLightMat);
      stepMesh.position.set(0, 0.08 + (2 - st) * 0.15, 4.95 + st * 0.42);
      stepMesh.receiveShadow = true;
      mainBld.add(stepMesh);
    }
    [-1, 1].forEach(function (dSign) {
      var dPivot = new THREE.Group();
      dPivot.position.set(dSign * 1.65, 0.46, 4.58);
      dPivot.rotation.y = -dSign * 1.35; // 向教室内敞开
      mainBld.add(dPivot);
      var leaf = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.25, 0.14), schoolDoorWoodMat);
      leaf.position.set(-dSign * 0.77, 1.62, 0);
      dPivot.add(leaf);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), brassGoldMat);
      knob.position.set(-dSign * 1.32, 1.55, 0.1);
      dPivot.add(knob);
    });

    // 橙棕瓦片双坡主屋顶（精准贴合原版大肥羊学校色彩）
    var roofShape = new THREE.Shape();
    roofShape.moveTo(-5.55, 0);
    roofShape.lineTo(0, 3.55);
    roofShape.lineTo(5.55, 0);
    roofShape.closePath();
    var mainRoofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 19.2, bevelEnabled: false });
    mainRoofGeo.translate(0, 0, -9.6);
    var mainRoof = new THREE.Mesh(mainRoofGeo, schoolTerracottaMat);
    mainRoof.rotation.y = Math.PI * 0.5;
    mainRoof.position.y = 6.38;
    mainRoof.castShadow = true;
    mainBld.add(mainRoof);

    var cornice = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.3, 10.4), wallWhiteMat);
    cornice.position.y = 6.38;
    mainBld.add(cornice);
    var ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(19.3, 0.24, 0.42), wallWhiteMat);
    ridgeCap.position.y = 9.95;
    mainBld.add(ridgeCap);

    // 经典左后侧二楼小方阁楼塔（原版大肥羊学校标志性不对称轮廓）
    var atticTower = new THREE.Group();
    atticTower.position.set(-4.8, 8.2, -1.6);
    mainBld.add(atticTower);
    var atticBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.2, 4.2), schoolWallCreamMat);
    atticBody.position.y = 1.6;
    atticBody.castShadow = true;
    atticTower.add(atticBody);
    var atticRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 1.85, 4), schoolTerracottaMat);
    atticRoof.rotation.y = Math.PI * 0.25;
    atticRoof.position.y = 4.1;
    atticRoof.castShadow = true;
    atticTower.add(atticRoof);

    // 中央突出三角形山花门廊 + 经典圆形白底黑针大挂钟
    var pedShape = new THREE.Shape();
    pedShape.moveTo(-3.4, 0);
    pedShape.lineTo(0, 2.7);
    pedShape.lineTo(3.4, 0);
    pedShape.closePath();
    var pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 1.9, bevelEnabled: false });
    var pediment = new THREE.Mesh(pedGeo, schoolWallCreamMat);
    pediment.position.set(0, 6.38, 3.45);
    pediment.castShadow = true;
    mainBld.add(pediment);

    [-1, 1].forEach(function (sSign) {
      var pedEave = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.24, 2.35), schoolTerracottaMat);
      pedEave.position.set(sSign * 1.82, 7.78, 4.4);
      pedEave.rotation.z = -sSign * 0.67;
      pedEave.castShadow = true;
      mainBld.add(pedEave);
    });

    var clockFrame = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.2, 24), schoolWinFrameMat);
    clockFrame.rotation.x = Math.PI * 0.5;
    clockFrame.position.set(0, 7.48, 5.36);
    mainBld.add(clockFrame);

    var clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.96, 24),
      mats.makeStylized(0xffffff, { map: mats.getClockFaceTexture(), roughness: 0.45, unique: true })
    );
    clockFace.position.set(0, 7.48, 5.48);
    mainBld.add(clockFace);

    var clockSecondHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.04), mats.makeStylized(0xd93829, { roughness: 0.4 }));
    clockSecondHand.position.set(0, 7.48, 5.51);
    mainBld.add(clockSecondHand);

    // 经典深棕木框拱形田字格大窗
    function addClassroomWindow(parent, wx, wy, wz, rotY) {
      var wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY || 0;
      parent.add(wg);

      var frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.78, 0.16), schoolWinFrameMat);
      wg.add(frame);
      var archTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 14, 1, false, 0, Math.PI), schoolWinFrameMat);
      archTop.rotation.x = Math.PI * 0.5;
      archTop.rotation.y = Math.PI * 0.5;
      archTop.position.y = 0.88;
      wg.add(archTop);

      var pane = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.54, 0.18), windowGlassMat);
      wg.add(pane);
      var mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.62, 0.22), schoolWinFrameMat);
      var mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.22), schoolWinFrameMat);
      wg.add(mullionV, mullionH);
      var sill = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.16, 0.34), schoolWinFrameMat);
      sill.position.set(0, -0.94, 0.08);
      wg.add(sill);
    }

    [-6.6, -3.9, 3.9, 6.6].forEach(function (wx) {
      addClassroomWindow(mainBld, wx, 2.35, 4.8, 0);
      addClassroomWindow(mainBld, wx, 4.65, 4.8, 0);
    });
    addClassroomWindow(atticTower, 0, 1.65, 2.12, 0);

    // 屋顶右侧经典大型斜立天文望远镜（还原原版动画右侧屋顶望远镜）
    var scopeGroup = new THREE.Group();
    scopeGroup.position.set(4.6, 9.25, 0.9);
    mainBld.add(scopeGroup);

    var scopeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, 0.85, 10), stoneLightMat);
    scopeGroup.add(scopeBase);
    var scopeHead = new THREE.Group();
    scopeHead.position.y = 0.95;
    scopeGroup.add(scopeHead);

    var scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 3.3, 14), schoolWoodLightMat);
    scopeTube.rotation.x = -0.52;
    scopeTube.rotation.z = -0.22;
    scopeTube.position.set(0.25, 0.72, 0.55);
    scopeTube.castShadow = true;
    scopeHead.add(scopeTube);

    var scopeRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.07, 8, 16), metalSilverMat);
    scopeRim.rotation.x = Math.PI * 0.5 - 0.52;
    scopeRim.position.set(0.55, 2.1, 1.38);
    scopeHead.add(scopeRim);

    var scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.4, 14), windowGlassMat);
    scopeLens.rotation.x = -0.52;
    scopeLens.position.set(0.55, 2.1, 1.42);
    scopeHead.add(scopeLens);

    // 5.4 可步入的大肥羊学校经典教室内饰（讲台 + 圆角木框大黑板 + 6 套羊耳镂空木椅课桌 + 侧墙挂画/视力表/书架/吊灯）
    var dais = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.34, 2.55), woodDarkMat);
    dais.position.set(0, 0.62, -3.05);
    dais.receiveShadow = true;
    mainBld.add(dais);

    // 圆角木框巨型黑板 + 粉笔槽 + 彩色粉笔与黑板擦 + 顶部红色标语牌
    var bbFrame = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.88, 0.18), woodWarmMat);
    bbFrame.position.set(0, 2.68, -4.18);
    mainBld.add(bbFrame);
    var bbMat = mats.makeStylized(0xffffff, { map: mats.getLabChalkboardTexture(), roughness: 0.82, unique: true });
    var bbFace = new THREE.Mesh(new THREE.BoxGeometry(7.95, 2.42, 0.2), [woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat, bbMat, woodWarmMat]);
    bbFace.position.set(0, 2.68, -4.16);
    mainBld.add(bbFace);
    var chalkTray = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.12, 0.28), woodDarkMat);
    chalkTray.position.set(0, 1.32, -4.04);
    mainBld.add(chalkTray);
    [[-1.6, 0xffffff], [-1.2, 0xffd447], [-0.8, 0xff8ab8], [0.9, 0x7ce8ff]].forEach(function (ck) {
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), mats.makeStylized(ck[1], { roughness: 0.9 }));
      stick.rotation.z = Math.PI * 0.5;
      stick.position.set(ck[0], 1.4, -3.98);
      mainBld.add(stick);
    });
    var eraser = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.14), mats.makeStylized(0x7c4e28, { roughness: 0.85 }));
    eraser.position.set(1.65, 1.42, -3.98);
    mainBld.add(eraser);

    var bannerMat = mats.makeStylized(0xffffff, {
      map: mats.makeSignTexture('好好学习 · 防狼第一', '大肥羊学校经典教室', '#e8483c', '#fff7d6', '#ffd447'),
      roughness: 0.55,
      unique: true
    });
    var bannerMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 0.1), [woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat, bannerMat, woodWarmMat]);
    bannerMesh.position.set(0, 4.68, -4.16);
    mainBld.add(bannerMesh);

    // 慢羊羊村长木讲桌（含翻开课本、教鞭、粉笔盒与小嫩芽盆栽）
    var podium = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.12, 0.98), woodDarkMat);
    podium.position.set(-2.6, 1.35, -2.48);
    podium.castShadow = true;
    mainBld.add(podium);
    var pBookL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.44), wallWhiteMat);
    pBookL.position.set(-2.82, 1.94, -2.48);
    pBookL.rotation.z = 0.08;
    mainBld.add(pBookL);
    var pBookR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.44), wallWhiteMat);
    pBookR.position.set(-2.46, 1.94, -2.48);
    pBookR.rotation.z = -0.08;
    mainBld.add(pBookR);
    var pointerStick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.92, 6), schoolWoodLightMat);
    pointerStick.rotation.z = Math.PI * 0.5;
    pointerStick.rotation.y = 0.25;
    pointerStick.position.set(-2.15, 1.94, -2.28);
    mainBld.add(pointerStick);
    var pPot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.16, 8), schoolTerracottaMat);
    pPot.position.set(-2.0, 1.99, -2.72);
    mainBld.add(pPot);
    var pSprout = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mats.makeStylized(0x5ad64f, { roughness: 0.7 }));
    pSprout.position.set(-2.0, 2.15, -2.72);
    mainBld.add(pSprout);

    // 6 套动画原版“羊耳朵圆镂空木椅 + 圆木课桌 + 桌面书本文具”（前排3套，后排3套）
    var deskCoords = [
      [-4.6, -0.35], [0, -0.35], [4.6, -0.35],
      [-4.6, 2.05],  [0, 2.05],  [4.6, 2.05]
    ];
    var bookColors = [0x4ea8ff, 0xff82b2, 0xffd447, 0xff7849, 0x9b72f2, 0x5bd47a];
    var cushionMat = mats.makeStylized(0xfff1c9, { roughness: 0.85 });
    deskCoords.forEach(function (dc, idx) {
      var dg = new THREE.Group();
      dg.position.set(dc[0], 0.46, dc[1]);
      mainBld.add(dg);

      // 圆木课桌
      var dLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.78, 8), woodDarkMat);
      dLeg.position.y = 0.39;
      dg.add(dLeg);
      var dTop = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.12, 16), schoolWoodLightMat);
      dTop.position.y = 0.82;
      dTop.castShadow = true;
      dg.add(dTop);

      // 桌面彩色课本 + 铅笔（懒羊羊桌额外放零食盒）
      var bk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.34), mats.makeStylized(bookColors[idx % bookColors.length], { roughness: 0.75 }));
      bk.position.set(-0.18, 0.91, -0.08);
      bk.rotation.y = (idx % 2 === 0 ? 0.14 : -0.18);
      dg.add(bk);
      var pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6), mats.makeStylized(0xffd447, { roughness: 0.6 }));
      pencil.rotation.z = Math.PI * 0.5;
      pencil.rotation.y = 0.35;
      pencil.position.set(0.28, 0.9, 0.08);
      dg.add(pencil);
      if (idx === 4) {
        var snackBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.24), mats.makeStylized(0xff8e53, { roughness: 0.7 }));
        snackBox.position.set(0.32, 0.97, -0.22);
        dg.add(snackBox);
      }

      // 经典“小羊耳朵圆镂空”造型木椅（暖色坐垫 + 圆环形靠背 + 双圆羊耳）
      var chair = new THREE.Group();
      chair.position.set(0, 0, 0.96);
      dg.add(chair);
      var seat = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.38, 0.1, 12), schoolWoodLightMat);
      seat.position.y = 0.46;
      chair.add(seat);
      var seatPad = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12), cushionMat);
      seatPad.position.y = 0.52;
      chair.add(seatPad);
      var cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.17, 0.46, 6), woodDarkMat);
      cLeg.position.y = 0.23;
      chair.add(cLeg);
      // 靠背外框环（还原原版中间圆形镂空木椅）
      var backRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), schoolWoodLightMat);
      backRing.position.set(0, 0.88, 0.34);
      chair.add(backRing);
      [-0.31, 0.31].forEach(function (postX) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.44, 6), woodDarkMat);
        post.position.set(postX, 0.66, 0.34);
        chair.add(post);
      });
      [-0.28, 0.28].forEach(function (ex) {
        var ear = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 10), schoolWoodLightMat);
        ear.rotation.x = Math.PI * 0.5;
        ear.position.set(ex, 1.25, 0.34);
        chair.add(ear);
      });
    });

    // 西侧内墙：青青草原风景挂画 + 经典视力表 + 满载图书的木质书架
    var paintMat = mats.makeStylized(0xffffff, { map: mats.getLandscapePaintingTexture(), roughness: 0.72, unique: true });
    var paintMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.75, 2.65), [paintMat, woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat]);
    paintMesh.position.set(-8.38, 3.05, -1.2);
    mainBld.add(paintMesh);

    var eyeMat = mats.makeStylized(0xffffff, { map: mats.getEyeChartTexture(), roughness: 0.75, unique: true });
    var eyeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 1.25), [eyeMat, woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat]);
    eyeMesh.position.set(-8.38, 3.0, 1.65);
    mainBld.add(eyeMesh);

    var shelfGroup = new THREE.Group();
    shelfGroup.position.set(-7.95, 0.46, 2.75);
    mainBld.add(shelfGroup);
    var shelfBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.1, 2.3), woodWarmMat);
    shelfBody.position.y = 1.05;
    shelfGroup.add(shelfBody);
    for (var sr = 0; sr < 3; sr++) {
      for (var sb = 0; sb < 6; sb++) {
        var bMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.38, 0.24),
          mats.makeStylized(bookColors[(sr * 3 + sb) % bookColors.length], { roughness: 0.75 })
        );
        bMesh.position.set(0.22, 0.45 + sr * 0.62, -0.78 + sb * 0.31);
        shelfGroup.add(bMesh);
      }
    }

    // 东侧内墙：室内大挂钟 + 班级公告栏 + 角落绿植盆栽
    var innerClock = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 20),
      mats.makeStylized(0xffffff, { map: mats.getClockFaceTexture(), roughness: 0.45, unique: true })
    );
    innerClock.rotation.y = -Math.PI * 0.5;
    innerClock.position.set(8.38, 3.75, -1.4);
    mainBld.add(innerClock);

    var boardMat = mats.makeStylized(0xffffff, { map: mats.getNoticeBoardTexture(), roughness: 0.78, unique: true });
    var noticeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.75, 2.65), [woodWarmMat, boardMat, woodWarmMat, woodWarmMat, woodWarmMat, woodWarmMat]);
    noticeMesh.position.set(8.38, 2.75, 1.45);
    mainBld.add(noticeMesh);

    [[-7.6, -3.6], [7.6, -3.6]].forEach(function (pp) {
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.56, 10), schoolTerracottaMat);
      pot.position.set(pp[0], 0.74, pp[1]);
      mainBld.add(pot);
      var foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), mats.makeStylized(0x52c44d, { roughness: 0.78 }));
      foliage.position.set(pp[0], 1.42, pp[1]);
      mainBld.add(foliage);
    });

    // 教室细节打磨：讲桌青青草原地球仪 + 6张课桌侧挂彩色小书包 + 天花板木横梁 + 前窗室内淡蓝窗帘 + 角落扫把与防狼警铃
    var globeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10), brassGoldMat);
    globeStand.position.set(-3.1, 1.97, -2.68);
    mainBld.add(globeStand);
    var globeBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mats.makeStylized(0x4eb8ff, { roughness: 0.45 }));
    globeBall.position.set(-3.1, 2.24, -2.68);
    mainBld.add(globeBall);
    var globeRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 16, Math.PI), brassGoldMat);
    globeRing.position.set(-3.1, 2.24, -2.68);
    globeRing.rotation.z = -0.35;
    mainBld.add(globeRing);

    deskCoords.forEach(function (dc, idx) {
      var bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.38, 0.32),
        mats.makeStylized(bookColors[(idx + 2) % bookColors.length], { roughness: 0.78 })
      );
      bag.position.set(dc[0] + 0.88, 0.94, dc[1] + 0.15);
      mainBld.add(bag);
    });

    // 前墙窗户两侧淡蓝布艺窗帘
    var curtainMat = mats.makeStylized(0x9ed8ff, { roughness: 0.88 });
    [-6.6, -3.9, 3.9, 6.6].forEach(function (wx) {
      [-1.08, 1.08].forEach(function (side) {
        var curt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.1, 8), curtainMat);
        curt.position.set(wx + side, 2.35, 4.16);
        mainBld.add(curt);
      });
    });

    // 门口防狼铜铃 + 后角清扫工具（木扫把与簸箕）
    var classBell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), brassGoldMat);
    classBell.scale.set(1, 1, 0.55);
    classBell.position.set(2.35, 3.25, 4.18);
    mainBld.add(classBell);
    var broomStick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.65, 6), woodWarmMat);
    broomStick.position.set(8.05, 1.28, 3.8);
    broomStick.rotation.z = 0.14;
    mainBld.add(broomStick);
    var broomHead = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 8), mats.makeStylized(0xe2b858, { roughness: 0.9 }));
    broomHead.position.set(8.16, 0.62, 3.8);
    mainBld.add(broomHead);

    // 教室天花板 3 根原木横梁 + 3 盏复古绿罩吊灯 + 室内柔和暖光
    [-4.6, 0, 4.6].forEach(function (lx) {
      var beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 9.0), woodDarkMat);
      beam.position.set(lx, 6.02, 0);
      mainBld.add(beam);
      var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), ironDarkMat);
      cord.position.set(lx, 5.55, 0.4);
      mainBld.add(cord);
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.34, 12, 1, true), mats.makeStylized(0x3f9e52, { roughness: 0.55, side: THREE.DoubleSide }));
      shade.position.set(lx, 4.95, 0.4);
      mainBld.add(shade);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.makeStylized(0xfff5c0, { emissive: 0xffe484, emissiveIntensity: 0.9 }));
      bulb.position.set(lx, 4.78, 0.4);
      mainBld.add(bulb);
    });
    var classLight = QQG.LightPool.create(0xfff4d6, 0.85, 19);
    classLight.position.set(0, 4.6, 0.2);
    mainBld.add(classLight);

    // 东西两侧翼双层白墙红瓦校舍配楼（精准避开东侧旗杆、西侧操场通道与围栏）
    [-12.2, 12.2].forEach(function (wingX) {
      var wg = new THREE.Group();
      wg.position.set(wingX, 0.06, -34.2);
      schoolGroup.add(wg);

      var wBody = new THREE.Mesh(new THREE.BoxGeometry(5.0, 5.8, 7.4), schoolWallCreamMat);
      wBody.position.y = 2.9;
      wBody.castShadow = true;
      wBody.receiveShadow = true;
      wg.add(wBody);

      var wRoof = new THREE.Mesh(new THREE.ConeGeometry(4.65, 2.5, 4), schoolTerracottaMat);
      wRoof.rotation.y = Math.PI * 0.25;
      wRoof.position.y = 7.0;
      wRoof.castShadow = true;
      wg.add(wRoof);

      addClassroomWindow(wg, 0, 2.1, 3.72, 0);
      addClassroomWindow(wg, 0, 4.35, 3.72, 0);

      col.addBox(scX + wingX - 2.6, scX + wingX + 2.6, scY - 0.5, scY + 8.6, -38.0, -30.4, 'school_wing');
    });

    // 主教学楼四面墙体精确碰撞（正面门洞 X = scX - 1.65 ~ scX + 1.65 完全敞开，可直接走入教室）
    col.addBox(scX - 9.2, scX + 9.2, scY - 0.5, scY + 10.5, -40.5, -39.7, 'school_main_back');
    col.addBox(scX - 9.2, scX - 8.3, scY - 0.5, scY + 10.5, -40.5, -30.5, 'school_main_west');
    col.addBox(scX + 8.3, scX + 9.2, scY - 0.5, scY + 10.5, -40.5, -30.5, 'school_main_east');
    col.addBox(scX - 9.2, scX - 1.75, scY - 0.5, scY + 10.5, -31.3, -30.5, 'school_main_front_l');
    col.addBox(scX + 1.75, scX + 9.2, scY - 0.5, scY + 10.5, -31.3, -30.5, 'school_main_front_r');
    col.addSurface(scX - 8.5, scX + 8.5, -39.8, -30.4, scY + 0.52, scY + 0.52, 'flat', 'school_classroom_floor');
    col.addSurface(scX - 2.4, scX + 2.4, -30.5, -29.0, scY + 0.52, scY + 0.06, 'z', 'school_classroom_steps');


    // ------------------------------------------------------------------
    // 6. 校园运动场（X = -99, Z = -24：迷你足球场 + 半场篮球场）
    // ------------------------------------------------------------------
    var spX = -99;
    var spY = col.getTerrainHeight(spX, -24);
    var sportsGroup = new THREE.Group();
    sportsGroup.position.set(spX, spY, 0);
    root.add(sportsGroup);

    // 足球场（Z = -30.5，宽 18m × 深 11m）
    var pitchGroup = new THREE.Group();
    pitchGroup.position.set(0, 0.05, -30.5);
    sportsGroup.add(pitchGroup);

    var pitchTurf = new THREE.Mesh(
      new THREE.PlaneGeometry(18.0, 11.0),
      mats.makeStylized(0x50b848, { roughness: 0.92 })
    );
    pitchTurf.rotation.x = -Math.PI * 0.5;
    pitchTurf.receiveShadow = true;
    pitchGroup.add(pitchTurf);

    // 白色边界线、中线与中圈
    var lineMat = mats.makeStylized(0xffffff, { roughness: 0.75 });
    var lines = [
      [0, -5.2, 17.2, 0.14],
      [0, 5.2, 17.2, 0.14],
      [-8.6, 0, 0.14, 10.5],
      [8.6, 0, 0.14, 10.5],
      [0, 0, 0.14, 10.5]
    ];
    lines.forEach(function (l) {
      var lm = new THREE.Mesh(new THREE.PlaneGeometry(l[2], l[3]), lineMat);
      lm.rotation.x = -Math.PI * 0.5;
      lm.position.set(l[0], 0.02, l[1]);
      pitchGroup.add(lm);
    });
    var centerRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.6, 24), lineMat);
    centerRing.rotation.x = -Math.PI * 0.5;
    centerRing.position.y = 0.02;
    pitchGroup.add(centerRing);

    // 两个白色足球门 + 半透明球网
    var netMat = mats.makeStylized(0xffffff, { roughness: 0.8, transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    [-8.6, 8.6].forEach(function (gx) {
      var dir = gx < 0 ? -1 : 1;
      var gg = new THREE.Group();
      gg.position.set(gx, 0, 0);
      pitchGroup.add(gg);

      [-1.75, 1.75].forEach(function (gz) {
        var gp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), wallWhiteMat);
        gp.position.set(0, 1.1, gz);
        gg.add(gp);
      });
      var crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6), wallWhiteMat);
      crossbar.rotation.x = Math.PI * 0.5;
      crossbar.position.set(0, 2.2, 0);
      gg.add(crossbar);

      var backNet = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.2), netMat);
      backNet.rotation.y = Math.PI * 0.5;
      backNet.position.set(dir * 1.1, 1.1, 0);
      gg.add(backNet);
    });

    // 中场足球
    var soccerBall = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.28, 1),
      mats.makeStylized(0xf7f9fc, { roughness: 0.55, flatShading: true })
    );
    soccerBall.position.set(0.2, 0.28, 0.15);
    soccerBall.castShadow = true;
    pitchGroup.add(soccerBall);

    // 半场篮球场（Z = -18.0，宽 11m × 深 8.5m）
    var bballGroup = new THREE.Group();
    bballGroup.position.set(0, 0.05, -18.0);
    sportsGroup.add(bballGroup);

    var courtFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(11.0, 8.5),
      mats.makeStylized(0xd47a4a, { roughness: 0.85 })
    );
    courtFloor.rotation.x = -Math.PI * 0.5;
    courtFloor.receiveShadow = true;
    bballGroup.add(courtFloor);

    var paintKey = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 3.4),
      mats.makeStylized(0x3a7ca5, { roughness: 0.84 })
    );
    paintKey.rotation.x = -Math.PI * 0.5;
    paintKey.position.set(-3.4, 0.015, 0);
    bballGroup.add(paintKey);

    // 篮球架 + 篮板 + 篮筐 + 篮球
    var hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), ironBlackMat);
    hoopPost.position.set(-5.3, 1.8, 0);
    hoopPost.castShadow = true;
    bballGroup.add(hoopPost);

    var hoopArm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), ironBlackMat);
    hoopArm.position.set(-4.8, 3.35, 0);
    bballGroup.add(hoopArm);

    var backboard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 1.85), wallWhiteMat);
    backboard.position.set(-4.25, 3.45, 0);
    bballGroup.add(backboard);

    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 14), mats.makeStylized(0xe85a2a, { roughness: 0.4 }));
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(-3.88, 3.12, 0);
    bballGroup.add(rim);

    var basketball = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 8),
      mats.makeStylized(0xe86c28, { roughness: 0.65 })
    );
    basketball.position.set(-1.5, 0.26, 0.6);
    basketball.castShadow = true;
    bballGroup.add(basketball);

    col.addCylinder(spX - 5.3, -18.0, 0.45, spY - 0.5, spY + 4.0, 'basketball_hoop');

    // 场边双层木看台长椅
    var bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 6.0), woodWarmMat);
    bench.position.set(10.6, 0.28, -28.0);
    bench.castShadow = true;
    sportsGroup.add(bench);
    col.addBox(spX + 10.0, spX + 11.2, spY - 0.5, spY + 1.2, -31.1, -24.9, 'sports_bench');

    // ------------------------------------------------------------------
    // 7. 羊村大铁门近距离开关交互（E 键 / 屏幕提示按钮双端支持）
    // ------------------------------------------------------------------
    var isGateOpen = false;
    var gateProgress = 0; // 0 = 关闭, 1 = 全开
    var fenceSurgeTimer = 0;
    var fountainBoostTimer = 0;
    var hammockBoostTimer = 0;
    var bballShotTimer = 0;

    function toggleGate() {
      isGateOpen = !isGateOpen;
    }
    function triggerFenceSurge() { fenceSurgeTimer = 4.5; }
    function triggerFountainBoost() { fountainBoostTimer = 6.0; }
    function triggerHammockSwing() { hammockBoostTimer = 5.0; }
    function shootBasketball() { bballShotTimer = 2.6; }

    // ------------------------------------------------------------------
    // 8. 每帧动画更新（铁门平滑开合、喷泉“M”形双弧、望远镜、电极脉冲、吊床摇曳与投篮）
    // ------------------------------------------------------------------
    function update(dt, elapsed) {
      if (fenceSurgeTimer > 0) fenceSurgeTimer = Math.max(0, fenceSurgeTimer - dt);
      if (fountainBoostTimer > 0) fountainBoostTimer = Math.max(0, fountainBoostTimer - dt);
      if (hammockBoostTimer > 0) hammockBoostTimer = Math.max(0, hammockBoostTimer - dt);
      if (bballShotTimer > 0) bballShotTimer = Math.max(0, bballShotTimer - dt);

      var target = isGateOpen ? 1 : 0;
      if (Math.abs(gateProgress - target) > 0.001) {
        var step = dt * 1.45;
        gateProgress = gateProgress < target
          ? Math.min(target, gateProgress + step)
          : Math.max(target, gateProgress - step);
        // 平滑缓动：两扇铁门向村内（-X 方向）推开 102 度
        var ease = gateProgress * gateProgress * (3 - 2 * gateProgress);
        var maxAngle = Math.PI * 0.57;
        leftLeafPivot.rotation.y = -ease * maxAngle;
        rightLeafPivot.rotation.y = ease * maxAngle;

        // 门开度超过 45% 时解除门洞碰撞，允许顺畅通行
        col.setColliderEnabled('village_gate', ease < 0.45);
      }

      // 门锁指示灯（闭门红 / 开门绿）
      lockLedMat.color.setHex(isGateOpen ? 0x38e54d : 0xff4d4f);
      lockLedMat.emissive.setHex(isGateOpen ? 0x22c55e : 0xff3b30);

      // 2) 高压电极棒电弧微闪（电闸测试时高能爆闪）+ 配电房呼吸灯
      var spark = fenceSurgeTimer > 0
        ? (1.8 + Math.abs(Math.sin(elapsed * 38.0)) * 2.4)
        : ((Math.sin(elapsed * 19.0) > 0.92) ? 2.2 : 0.75);
      for (var t = 0; t < electrodeTips.length; t++) {
        electrodeTips[t].material.emissiveIntensity = spark;
      }
      prLedMat.emissiveIntensity = fenceSurgeTimer > 0
        ? (1.2 + Math.sin(elapsed * 26.0) * 0.8)
        : (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 4.2)));

      // 3) 吊床随微风轻晃（互动推动时高幅摆荡）
      var hmAmp = 0.08 + (hammockBoostTimer / 5.0) * 0.36;
      hammockPivot.rotation.x = Math.sin(elapsed * (hammockBoostTimer > 0 ? 3.2 : 1.35)) * hmAmp;

      // 4) 大肥羊学校中庭“M”形双弧喷泉水珠（庆典模式加压高喷）
      var fBoost = fountainBoostTimer > 0 ? 1.75 : 1.0;
      for (var d = 0; d < fountainDrops.length; d++) {
        var fd = fountainDrops[d];
        var u = (fd.phase + elapsed * (0.72 * fBoost)) % 1.0;
        var arcX = fd.side * (0.18 + u * (fountainBoostTimer > 0 ? 2.65 : 2.15));
        var arcY = 1.85 + Math.sin(u * Math.PI) * (1.85 * fBoost) - u * u * 1.3;
        fd.mesh.position.set(arcX, Math.max(0.55, arcY), Math.sin(u * 6.0 + d) * 0.08);
        var s = (0.65 + Math.sin(u * Math.PI) * 0.55) * (fountainBoostTimer > 0 ? 1.32 : 1.0);
        fd.mesh.scale.setScalar(s);
      }

      // 4b) 操场篮球三分投篮抛物线动画
      if (bballShotTimer > 0) {
        var bt = 1.0 - bballShotTimer / 2.6;
        if (bt < 0.55) {
          var p = bt / 0.55;
          basketball.position.set(-1.5 - p * 2.38, 0.26 + Math.sin(p * Math.PI) * 4.1 + p * 2.86, 0.6 * (1 - p));
        } else {
          var p2 = (bt - 0.55) / 0.45;
          basketball.position.set(-3.88 + p2 * 2.38, 0.26 + Math.abs(Math.sin(p2 * Math.PI * 2.5)) * (1 - p2) * 2.2, p2 * 0.6);
        }
      } else {
        basketball.position.set(-1.5, 0.26, 0.6);
      }

      // 5) 校旗柔和飘动 + 挂钟秒针走动 + 屋顶望远镜缓慢巡天
      schoolFlag.rotation.y = Math.sin(elapsed * 3.1) * 0.16;
      clockSecondHand.rotation.z = -elapsed * 0.35;
      scopeHead.rotation.y = Math.sin(elapsed * 0.32) * 0.55;
    }

    return {
      root: root,
      toggleGate: toggleGate,
      isGateOpen: function () { return isGateOpen; },
      triggerFenceSurge: triggerFenceSurge,
      triggerFountainBoost: triggerFountainBoost,
      triggerHammockSwing: triggerHammockSwing,
      shootBasketball: shootBasketball,
      update: update
    };
  }

  QQG.SheepGateSchool = {
    build: buildSheepGateSchool
  };
})(window);
