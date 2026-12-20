(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function buildWolfCastle(scene) {
    var col = QQG.Collision;
    var mats = QQG.Materials;

    var root = new THREE.Group();
    root.name = 'WolfCastleAndDevilForest';
    scene.add(root);

    // ------------------------------------------------------------------
    // 共享材质（严格还原经典动画紫灰补丁石砖 + 粉红瓦片尖顶配色）
    // ------------------------------------------------------------------
    var wolfStoneMat = mats.makeStylized(0xffffff, {
      map: mats.getWolfStoneTexture(),
      roughness: 0.88
    });
    var wolfDarkStoneMat = mats.makeStylized(0x4a3b58, { roughness: 0.92, flatShading: true });
    var wolfTrimStoneMat = mats.makeStylized(0x5c4a6b, { roughness: 0.88 });
    var wolfRoofMat = mats.makeStylized(0xffffff, {
      map: mats.getWolfRoofTexture(),
      roughness: 0.76
    });
    var wolfDoorMat = mats.makeStylized(0xffffff, {
      map: mats.getWolfDoorTexture(),
      roughness: 0.72
    });
    var hallFloorMat = mats.makeStylized(0xffffff, {
      map: mats.getWolfHallFloorTexture(),
      roughness: 0.86
    });
    var woodFloorMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#5e4032', 'rgba(22, 12, 10, 0.34)'),
      roughness: 0.88
    });
    var woodDarkMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#4c3326', 'rgba(18, 10, 8, 0.38)'),
      roughness: 0.90
    });
    var devilBarkMat = mats.makeStylized(0xffffff, {
      map: mats.getDevilBarkTexture(),
      roughness: 0.94
    });
    var devilBranchMat = mats.makeStylized(0x4b4238, { roughness: 0.95, flatShading: true });
    var vineDarkMat = mats.makeStylized(0x2a3b28, { roughness: 0.92 });
    var ironBlackMat = mats.makeStylized(0x1f1b28, { roughness: 0.44, metalness: 0.76 });
    var metalDarkMat = mats.makeStylized(0x525a6a, { roughness: 0.36, metalness: 0.82 });
    var carpetRedMat = mats.makeStylized(0x9a2042, { roughness: 0.86 });
    var velvetPurpleMat = mats.makeStylized(0x63255e, { roughness: 0.82 });
    var drapePurpleMat = mats.makeStylized(0x49355c, { roughness: 0.90, side: THREE.DoubleSide });
    var brassMat = mats.makeStylized(0xd4a644, { roughness: 0.36, metalness: 0.78 });
    var pawBlackMat = mats.makeStylized(0x181320, { roughness: 0.75 });
    var windowDarkMat = mats.makeStylized(0x140f1d, { roughness: 0.85 });
    var flameMat = mats.makeStylized(0xff7b29, {
      emissive: 0xff5a12,
      emissiveIntensity: 1.25,
      roughness: 0.3
    });
    var blueFireMat = mats.makeStylized(0x5ae2ff, {
      emissive: 0x24b8ff,
      emissiveIntensity: 1.35,
      roughness: 0.25
    });
    var brothMat = mats.makeStylized(0x9ee040, {
      emissive: 0x67b81e,
      emissiveIntensity: 0.48,
      roughness: 0.22
    });
    var magicPurpleMat = mats.makeStylized(0xc070ff, {
      emissive: 0x9938ff,
      emissiveIntensity: 0.95,
      roughness: 0.22
    });
    var glassLabMat = mats.makeStylized(0x9ce2ff, {
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.42
    });
    var darkSmokeMat = mats.makeStylized(0x3a3248, {
      roughness: 0.95,
      transparent: true,
      opacity: 0.72
    });
    var steamMat = mats.makeStylized(0xe9f7e8, {
      roughness: 0.95,
      transparent: true,
      opacity: 0.65
    });

    var animatedFlames = [];
    var cauldronBubbles = [];
    var castleSmokes = [];
    var cauldronSteams = [];
    var torchHaloItems = [];
    var ghostLanterns = [];
    var devilNightLights = [];

    var softGlowTex = mats.getSoftGlowTexture();
    var fireHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xff8a33,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var blueFireHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0x4de2ff,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var purpleHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xb05cff,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var ghostHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0x5effa8,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var ghostCoreMat = mats.makeStylized(0x7cffb2, {
      emissive: 0x35e88a,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });
    var wolfWinPurpleMat = mats.makeStylized(0x28183b, {
      emissive: 0x160a24,
      emissiveIntensity: 0.15,
      roughness: 0.45
    });
    var wolfWinGoldMat = mats.makeStylized(0xffdc6b, {
      emissive: 0xffb324,
      emissiveIntensity: 0.85,
      roughness: 0.3
    });

    function addTorch(parent, x, y, z, scale, isBlue) {
      var s = scale || 1.0;
      var tg = new THREE.Group();
      tg.position.set(x, y, z);
      parent.add(tg);

      var holder = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.08 * s, 0.72 * s, 6), ironBlackMat);
      holder.position.y = -0.25 * s;
      tg.add(holder);

      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, 0.68 * s, 6), isBlue ? blueFireMat : flameMat);
      flame.position.y = 0.28 * s;
      tg.add(flame);
      animatedFlames.push({ mesh: flame, baseY: 0.28 * s, phase: (x * 1.7 + z * 2.3) });

      var halo = new THREE.Sprite(isBlue ? blueFireHaloMat : fireHaloMat);
      halo.position.y = 0.36 * s;
      var baseSc = 2.0 * s;
      halo.scale.set(baseSc, baseSc, 1);
      tg.add(halo);
      torchHaloItems.push({ sprite: halo, baseScale: baseSc, phase: x * 1.3 + z * 1.9 });
    }

    // 立体黑色狼爪印徽记（1 大掌垫 + 4 脚趾垫，动画狼堡标志性图腾）
    function createWolfPawEmblem(scale) {
      var s = scale || 1.0;
      var g = new THREE.Group();
      var palm = new THREE.Mesh(new THREE.CylinderGeometry(0.82 * s, 0.82 * s, 0.22 * s, 14), pawBlackMat);
      palm.rotation.z = Math.PI * 0.5;
      palm.scale.set(0.88, 1.0, 1.08);
      palm.position.set(0, -0.35 * s, 0);
      g.add(palm);

      var toes = [
        [0.48, -0.95, -0.35],
        [0.86, -0.36, -0.12],
        [0.86, 0.36, 0.12],
        [0.48, 0.95, 0.35]
      ];
      toes.forEach(function (t) {
        var toe = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 0.22 * s, 10), pawBlackMat);
        toe.rotation.z = Math.PI * 0.5;
        toe.rotation.x = t[2];
        toe.scale.set(1.25, 1.0, 0.86);
        toe.position.set(0, t[0] * s, t[1] * s);
        g.add(toe);
      });
      return g;
    }

    // 经典拱形暗窗辅助函数（圆拱顶 + 雪夜紫光/金光切换窗洞 + 石窗台 + 外立面紫光晕）
    function addArchedWindow(parent, x, y, z, rotY, w, h, glowing) {
      var wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.rotation.y = rotY;
      parent.add(wg);

      var mat = glowing ? wolfWinGoldMat : wolfWinPurpleMat;

      var rectH = h * 0.62;
      var rect = new THREE.Mesh(new THREE.BoxGeometry(0.26, rectH, w), mat);
      rect.position.y = rectH * 0.5;
      wg.add(rect);

      var arch = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.26, 12, 1, false, 0, Math.PI), mat);
      arch.rotation.z = Math.PI * 0.5;
      arch.rotation.x = Math.PI * 0.5;
      arch.position.y = rectH;
      wg.add(arch);

      var sill = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, w + 0.32), wolfDarkStoneMat);
      sill.position.y = -0.06;
      wg.add(sill);

      // 正立面与侧塔紫光拱窗附加神秘紫色外溢光晕
      if (!glowing && rotY === 0) {
        var wHalo = new THREE.Sprite(purpleHaloMat);
        wHalo.position.set(-0.35, rectH * 0.72, 0);
        wHalo.scale.set(w * 2.1, h * 1.45, 1);
        wg.add(wHalo);
        torchHaloItems.push({ sprite: wHalo, baseScale: w * 2.1, phase: y * 0.7 + z });
      }
    }

    // 狼堡室内挂画/菜谱/蓝图相框（零 Z-fighting）
    function addWolfFrame(parent, px, py, pz, rotY, w, h, tex, frameMat) {
      var fg = new THREE.Group();
      fg.position.set(px, py, pz);
      fg.rotation.y = rotY;
      var frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08), frameMat || brassMat);
      fg.add(frame);
      var art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.makeStylized(0xffffff, { map: tex, roughness: 0.68 }));
      art.position.z = 0.048;
      fg.add(art);
      parent.add(fg);
    }

    // 哥特铁艺四烛吊灯（营造狼堡各层压迫与温馨反差氛围）
    function addGothicChandelier(parent, px, ceilingY, pz, isBlue, isWarmKid) {
      var cg = new THREE.Group();
      cg.position.set(px, ceilingY, pz);
      var chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6), ironBlackMat);
      chain.position.y = -0.42;
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 16), isWarmKid ? brassMat : ironBlackMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = -0.88;
      cg.add(chain, ring);
      for (var ci = 0; ci < 4; ci++) {
        var ca = (ci / 4) * Math.PI * 2;
        var cx = Math.cos(ca) * 0.95;
        var cz = Math.sin(ca) * 0.95;
        var candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.28, 6), mats.makeStylized(0xfff5dc, { roughness: 0.7 }));
        candle.position.set(cx, -0.72, cz);
        var fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), isBlue ? blueFireMat : flameMat);
        fl.position.set(cx, -0.48, cz);
        cg.add(candle, fl);
        animatedFlames.push({ mesh: fl, baseY: -0.48, phase: px + pz + ci * 1.4 });
      }
      parent.add(cg);
    }

    // 楼梯平台楼层导览木牌
    function addFloorPlaque(parent, px, py, pz, rotY, title, sub) {
      var mat = mats.makeStylized(0xffffff, {
        map: mats.makeSignTexture(title, sub, '#3e2952', '#ffe57f', '#c49347'),
        roughness: 0.74,
        unique: true
      });
      var board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 0.08), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, mat, woodDarkMat]);
      board.position.set(px, py, pz);
      board.rotation.y = rotY;
      parent.add(board);
    }

    // ------------------------------------------------------------------
    // 1. 魔鬼森林荒林带（X = 26 ~ 74：标志性“鬼脸魔鬼树” + 藤蔓 + 毒蘑菇 + 捕羊陷阱）
    // ------------------------------------------------------------------
    var devilTreeSpots = [
      [30, -14, 1.15], [36, 13, 1.08], [44, -18, 1.25], [48, 16, 1.18],
      [56, -12, 1.12], [60, 14, 1.24], [67, -17, 1.30], [69, 18, 1.16],
      [38, -32, 1.28], [54, -29, 1.20], [52, 31, 1.25], [68, -33, 1.35],
      [74, 28, 1.22], [86, -26, 1.25], [90, 27, 1.20], [118, -22, 1.35],
      [120, 22, 1.28], [124, -4, 1.32]
    ];

    devilTreeSpots.forEach(function (sp, idx) {
      var tx = sp[0];
      var tz = sp[1];
      var ts = sp[2];
      var ty = col.getTerrainHeight(tx, tz);

      var tree = new THREE.Group();
      tree.position.set(tx, ty, tz);
      // 让鬼脸朝向荒路方向（面向西/路中）
      tree.rotation.y = Math.atan2(-tz, -18) + (idx % 3 - 1) * 0.25;
      root.add(tree);

      // 粗壮带鬼脸的微弯主树干
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * ts, 0.82 * ts, 4.8 * ts, 9), devilBarkMat);
      trunk.position.y = 2.35 * ts;
      trunk.rotation.z = (idx % 2 === 0 ? 0.06 : -0.06);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      // 3 条外露扭曲根岔
      for (var r = 0; r < 3; r++) {
        var ra = (r / 3) * Math.PI * 2 + idx * 0.7;
        var rt = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * ts, 0.34 * ts, 1.65 * ts, 6), devilBranchMat);
        rt.position.set(Math.cos(ra) * 0.65 * ts, 0.45 * ts, Math.sin(ra) * 0.65 * ts);
        rt.rotation.z = -Math.cos(ra) * 0.75;
        rt.rotation.x = Math.sin(ra) * 0.75;
        tree.add(rt);
      }

      // 左右两条“臂状弯曲枯枝”（带肘关节上扬，酷似动画魔鬼树）
      [-1, 1].forEach(function (side) {
        var armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.4 * ts, 2.8 * ts, 0),
          new THREE.Vector3(side * 1.55 * ts, 3.35 * ts, side * 0.25 * ts),
          new THREE.Vector3(side * 2.1 * ts, 4.65 * ts, -side * 0.2 * ts),
          new THREE.Vector3(side * 1.75 * ts, 5.55 * ts, side * 0.1 * ts)
        ]);
        var arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.17 * ts, 6, false), devilBranchMat);
        arm.castShadow = true;
        tree.add(arm);

        // 垂挂暗绿藤蔓
        var vine = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * ts, 0.025 * ts, 2.0 * ts, 5), vineDarkMat);
        vine.position.set(side * 1.6 * ts, 2.6 * ts, side * 0.2 * ts);
        tree.add(vine);
      });

      // 树顶暗黄绿稀疏冠簇（魔鬼森林原版设定：树干黄褐+顶冠暗黄绿）
      var darkCanopyMat = mats.makeStylized(0x3a4d32, { roughness: 0.92, flatShading: true });
      var cPos = [
        [0, 5.3, 0, 1.45],
        [-1.1, 4.9, 0.5, 1.05],
        [1.15, 5.0, -0.4, 1.0]
      ];
      cPos.forEach(function (cp) {
        var puff = new THREE.Mesh(new THREE.DodecahedronGeometry(cp[3] * ts, 1), darkCanopyMat);
        puff.position.set(cp[0] * ts, cp[1] * ts, cp[2] * ts);
        puff.scale.set(1.15, 0.78, 1.05);
        puff.castShadow = true;
        tree.add(puff);
      });

      col.addCylinder(tx, tz, 0.72 * ts, ty - 0.5, ty + 6.0, 'devil_tree');
    });

    // 魔鬼森林道路两侧 8 盏树梢垂挂幽灵灯（铁艺灯笼框 + 幽绿鬼火核心 + 幽绿光晕）
    for (var gi2 = 0; gi2 < 8; gi2++) {
      var gsp = devilTreeSpots[gi2];
      var gtx = gsp[0], gtz = gsp[1], gts = gsp[2];
      var gty = col.getTerrainHeight(gtx, gtz);
      var towardRoad = gtz > 0 ? -1.85 : 1.85;
      var gPivot = new THREE.Group();
      gPivot.position.set(gtx - 0.5, gty + 3.85 * gts, gtz + towardRoad);
      var gChain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 4), ironBlackMat);
      gChain.position.y = -0.39;
      var gRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), ironBlackMat);
      gRoof.position.y = -0.82;
      var gCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), ghostCoreMat);
      gCore.position.y = -1.06;
      var gBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.08, 6), ironBlackMat);
      gBase.position.y = -1.28;
      var gHalo = new THREE.Sprite(ghostHaloMat);
      gHalo.position.y = -1.06;
      gHalo.scale.set(2.2, 2.2, 1);
      gPivot.add(gChain, gRoof, gCore, gBase, gHalo);
      root.add(gPivot);
      ghostLanterns.push({ pivot: gPivot, halo: gHalo, baseScale: 2.2, phase: gi2 * 1.35 });
    }

    // 魔鬼森林雪夜幽绿鬼火环境光源（2 处）
    [[36, 0], [58, 0]].forEach(function (gp) {
      var gLight = QQG.LightPool.create(0x4dff9e, 0.0, 26, 1.7);
      gLight.position.set(gp[0], col.getTerrainHeight(gp[0], gp[1]) + 4.2, gp[1]);
      root.add(gLight);
      devilNightLights.push({ light: gLight, dayIntensity: 0.0, nightBoost: 1.35, flicker: false });
    });

    // 发光毒蘑菇群（InstancedMesh 28 株，雪夜紫红荧光增强）
    var dummy = new THREE.Object3D();
    var mushStemInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 0.42, 6), mats.makeStylized(0xe2d9e8, { roughness: 0.8 }), 28);
    var mushCapMat = mats.makeStylized(0xb842d9, { emissive: 0x7a1ca6, emissiveIntensity: 0.55, roughness: 0.5 });
    var mushCapInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 0.28, 8), mushCapMat, 28);
    for (var mi = 0; mi < 28; mi++) {
      var mx = 28 + (mi * 17) % 44;
      var mz = ((mi % 2 === 0) ? 1 : -1) * (6.5 + (mi * 7) % 18);
      var my = col.getTerrainHeight(mx, mz);
      var ms = 0.75 + (mi % 4) * 0.25;
      dummy.rotation.set(0, mi, 0);
      dummy.scale.set(ms, ms, ms);
      dummy.position.set(mx, my + 0.2 * ms, mz);
      dummy.updateMatrix();
      mushStemInst.setMatrixAt(mi, dummy.matrix);
      dummy.position.set(mx, my + 0.46 * ms, mz);
      dummy.updateMatrix();
      mushCapInst.setMatrixAt(mi, dummy.matrix);
    }
    mushStemInst.instanceMatrix.needsUpdate = true;
    mushCapInst.instanceMatrix.needsUpdate = true;
    root.add(mushStemInst, mushCapInst);

    // 荒路两侧 6 根黑铁火把柱 + 2 处真实摇曳火把光源
    [34, 52, 70].forEach(function (rx) {
      [-4.2, 4.2].forEach(function (rz) {
        var ry = col.getTerrainHeight(rx, rz);
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.8, 6), ironBlackMat);
        post.position.set(rx, ry + 1.4, rz);
        post.castShadow = true;
        root.add(post);
        addTorch(root, rx, ry + 3.0, rz, 1.15, false);
      });
    });
    [[43, 0], [68, 0]].forEach(function (tp) {
      var tLight = QQG.LightPool.create(0xff7b29, 0.0, 24, 1.7);
      tLight.position.set(tp[0], col.getTerrainHeight(tp[0], tp[1]) + 3.8, tp[1]);
      root.add(tLight);
      devilNightLights.push({ light: tLight, dayIntensity: 0.0, nightBoost: 1.5, flicker: true });
    });

    // 路边警示木牌
    var warnGroup = new THREE.Group();
    var wy = col.getTerrainHeight(40, -5.2);
    warnGroup.position.set(40, wy, -5.2);
    warnGroup.rotation.set(0.06, -0.55, -0.08);
    root.add(warnGroup);
    var wPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.5, 6), woodDarkMat);
    wPost.position.y = 1.25;
    warnGroup.add(wPost);
    var wSignMat = mats.makeStylized(0xffffff, {
      map: mats.makeSignTexture('⚠ 狼堡领地', '灰太狼重地 · 肥羊止步', '#5c3c6b', '#ffe680', '#2b1838'),
      roughness: 0.78,
      unique: true
    });
    var wBoard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 0.14), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, wSignMat, wSignMat]);
    wBoard.position.set(0, 2.1, 0);
    wBoard.castShadow = true;
    warnGroup.add(wBoard);

    // 路边“灰太狼捕羊陷阱”彩蛋
    var trapGroup = new THREE.Group();
    var trapY = col.getTerrainHeight(56, 5.8);
    trapGroup.position.set(56, trapY, 5.8);
    root.add(trapGroup);
    var trapBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.12, 12), mats.makeStylized(0x557544, { roughness: 0.92 }));
    trapBase.position.y = 0.06;
    trapGroup.add(trapBase);
    var trapPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), woodDarkMat);
    trapPole.position.set(1.4, 1.6, 0);
    trapGroup.add(trapPole);
    var trapArm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), woodDarkMat);
    trapArm.position.set(0.7, 3.15, 0);
    trapGroup.add(trapArm);
    var baitCake = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.28, 10), mats.makeStylized(0x7be05c, { roughness: 0.7 }));
    baitCake.position.set(0, 1.65, 0);
    trapGroup.add(baitCake);
    var baitRope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 4), brassMat);
    baitRope.position.set(0, 2.45, 0);
    trapGroup.add(baitRope);

    // ------------------------------------------------------------------
    // 2. 护城毒雾沟 + 重型铁链吊桥（X = 75.5 ~ 87.5, Z = 0）
    // ------------------------------------------------------------------
    var moatMistMat = mats.makeStylized(0x46a868, {
      emissive: 0x226842,
      emissiveIntensity: 0.5,
      roughness: 0.4,
      transparent: true,
      opacity: 0.62
    });
    var moatMist = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 36.0), moatMistMat);
    moatMist.rotation.x = -Math.PI * 0.5;
    moatMist.position.set(81.0, 2.35, 0);
    root.add(moatMist);

    // 护城沟幽绿毒雾光晕
    [-6.0, 6.0].forEach(function (mz3, idx3) {
      var mHalo = new THREE.Sprite(ghostHaloMat);
      mHalo.position.set(81.0, 3.0, mz3);
      mHalo.scale.set(5.2, 3.2, 1);
      root.add(mHalo);
      torchHaloItems.push({ sprite: mHalo, baseScale: 4.5, phase: idx3 * 2.1 });
    });

    var bridgeGroup = new THREE.Group();
    root.add(bridgeGroup);
    var plankCount = 16;
    for (var pi = 0; pi < plankCount; pi++) {
      var u = (pi + 0.5) / plankCount;
      var bx = 75.5 + u * 12.0;
      var by = 4.25 + (5.46 - 4.25) * u + Math.sin(u * Math.PI) * 0.16;
      var plank = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 5.2), woodDarkMat);
      plank.position.set(bx, by - 0.11, 0);
      plank.rotation.z = 0.095;
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);
    }
    [-2.55, 2.55].forEach(function (cz) {
      var edgeBeam = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.26, 0.22), ironBlackMat);
      edgeBeam.position.set(81.5, 4.92, cz);
      edgeBeam.rotation.z = 0.10;
      bridgeGroup.add(edgeBeam);

      var chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(76.2, 4.55, cz),
        new THREE.Vector3(84.5, 8.2, cz * 1.08),
        new THREE.Vector3(93.4, 13.0, cz * 1.15)
      ]);
      var chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 18, 0.12, 6, false), ironBlackMat);
      chain.castShadow = true;
      bridgeGroup.add(chain);

      // 吊桥入口两侧紫火黑铁石柱灯
      var dbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6), ironBlackMat);
      dbPost.position.set(75.8, 5.1, cz * 1.18);
      var dbOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), magicPurpleMat);
      dbOrb.position.set(75.8, 6.45, cz * 1.18);
      var dbHalo = new THREE.Sprite(purpleHaloMat);
      dbHalo.position.set(75.8, 6.45, cz * 1.18);
      dbHalo.scale.set(2.4, 2.4, 1);
      bridgeGroup.add(dbPost, dbOrb, dbHalo);
      torchHaloItems.push({ sprite: dbHalo, baseScale: 2.4, phase: cz * 1.5 });
    });

    // ------------------------------------------------------------------
    // 3. 经典 4 层高耸哥特狼堡本体（原点 X = 102, Y = 5.4, Z = 0，正门朝西 -X）
    //    严格还原：高耸修长紫灰主塔(26.4m+双尖顶达35m) + 两侧粉红瓦片尖顶侧塔
    //    + 黑色狼爪印拱门 + 中层大拱形外挑阳台 + 室内四层可步行登楼探索
    // ------------------------------------------------------------------
    var baseY = 5.4;
    var castleX = 102;
    var castle = new THREE.Group();
    castle.position.set(castleX, baseY, 0);
    root.add(castle);

    // 吊桥落脚前庭石板台（local X = -14.8 ~ -8.5）
    var forecourt = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.32, 11.2), wolfDarkStoneMat);
    forecourt.position.set(-11.6, -0.14, 0);
    forecourt.receiveShadow = true;
    castle.add(forecourt);

    // 环抱孤崖岩石底座
    for (var rk = 0; rk < 18; rk++) {
      var ra = (rk / 18) * Math.PI * 2;
      if (Math.abs(Math.sin(ra)) < 0.30 && Math.cos(ra) < 0) continue;
      var rx2 = Math.cos(ra) * 15.8;
      var rz2 = Math.sin(ra) * 15.2;
      var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.1 + (rk % 3) * 0.85, 0), wolfDarkStoneMat);
      rock.position.set(rx2, -1.6 + (rk % 2) * 0.65, rz2);
      rock.scale.set(1.2, 1.35, 1.0);
      castle.add(rock);
    }

    // 主塔尺寸：local X = -8.5..+8.5 (17m), Z = -9.5..+9.5 (19m), 4 层 × 6.6m = 26.4m 高
    var floorH = 6.6;
    var towerH = floorH * 4; // 26.4m
    var halfX = 8.5;
    var halfZ = 9.5;
    var wallT = 1.1;

    // 1F 棋盘格地板
    var f1Floor = new THREE.Mesh(new THREE.BoxGeometry(halfX * 2, 0.28, halfZ * 2), hallFloorMat);
    f1Floor.position.set(0, -0.10, 0);
    f1Floor.receiveShadow = true;
    castle.add(f1Floor);

    // 2F / 3F / 4F / 天台 楼板（每层在东侧 X = +3.2..+7.8, Z = -5.5..+5.5 预留楼梯井开口！）
    function buildFloorSlab(localY, mat) {
      // 主区（西半及中部 X = -8.2..+3.2, Z = -9.2..+9.2）
      var mainSlab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.36, 18.4), mat);
      mainSlab.position.set(-2.5, localY - 0.18, 0);
      mainSlab.receiveShadow = true;
      castle.add(mainSlab);

      // 东侧北休息平台（X = +3.2..+8.2, Z = -9.2..-5.5）
      var landN = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.36, 3.7), mat);
      landN.position.set(5.7, localY - 0.18, -7.35);
      landN.receiveShadow = true;
      castle.add(landN);

      // 东侧南休息平台（X = +3.2..+8.2, Z = +5.5..+9.2）
      var landS = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.36, 3.7), mat);
      landS.position.set(5.7, localY - 0.18, 7.35);
      landS.receiveShadow = true;
      castle.add(landS);

      // 注册可行走楼板碰撞面
      col.addSurface(castleX - 8.2, castleX + 3.2, -9.2, 9.2, baseY + localY, baseY + localY, 'flat', 'wolf_slab');
      col.addSurface(castleX + 3.2, castleX + 8.2, -9.2, -5.4, baseY + localY, baseY + localY, 'flat', 'wolf_landN');
      col.addSurface(castleX + 3.2, castleX + 8.2, 5.4, 9.2, baseY + localY, baseY + localY, 'flat', 'wolf_landS');

      // 楼梯井西侧安全护栏
      var guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 11.0), ironBlackMat);
      guard.position.set(3.12, localY + 0.52, 0);
      castle.add(guard);
    }

    buildFloorSlab(floorH * 1, woodFloorMat);     // 2F (Y=6.6)
    buildFloorSlab(floorH * 2, woodFloorMat);     // 3F (Y=13.2)
    buildFloorSlab(floorH * 3, hallFloorMat);     // 4F (Y=19.8)
    buildFloorSlab(floorH * 4, wolfDarkStoneMat); // 天台 (Y=26.4)

    // 室内 4 段折返宽楼梯（1F→2F→3F→4F→天台，实打实可步行登顶！）
    function buildStairFlight(xCenter, zStart, zEnd, yLow, yHigh, tag) {
      var steps = 16;
      var width = 2.15;
      var runZ = zEnd - zStart;
      var stepLen = Math.abs(runZ) / steps;
      var stepRise = (yHigh - yLow) / steps;
      var dir = runZ > 0 ? 1 : -1;

      for (var st = 0; st < steps; st++) {
        var sy = yLow + (st + 0.5) * stepRise;
        var sz = zStart + dir * (st + 0.5) * stepLen;
        var tread = new THREE.Mesh(new THREE.BoxGeometry(width, stepRise + 0.14, stepLen + 0.08), woodDarkMat);
        tread.position.set(xCenter, sy, sz);
        tread.receiveShadow = true;
        castle.add(tread);
      }

      // 两侧扶手斜梁
      var len3D = Math.hypot(runZ, yHigh - yLow);
      var pitch = Math.atan2(yHigh - yLow, Math.abs(runZ));
      [-width * 0.48, width * 0.48].forEach(function (ox) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, len3D), ironBlackMat);
        rail.position.set(xCenter + ox, (yLow + yHigh) * 0.5 + 0.85, (zStart + zEnd) * 0.5);
        rail.rotation.x = dir > 0 ? -pitch : pitch;
        castle.add(rail);
      });

      // 注册斜坡可行走高度面（z从minZ到maxZ线性插值）
      var minZ = Math.min(zStart, zEnd);
      var maxZ = Math.max(zStart, zEnd);
      var yAtMinZ = dir > 0 ? baseY + yLow : baseY + yHigh;
      var yAtMaxZ = dir > 0 ? baseY + yHigh : baseY + yLow;
      col.addSurface(castleX + xCenter - width * 0.52, castleX + xCenter + width * 0.52, minZ, maxZ, yAtMinZ, yAtMaxZ, 'z', tag);
    }

    buildStairFlight(6.7, -5.5, 5.5, 0, floorH * 1, 'wolf_stair_1');           // 1F -> 2F
    buildStairFlight(4.3, 5.5, -5.5, floorH * 1, floorH * 2, 'wolf_stair_2'); // 2F -> 3F
    buildStairFlight(6.7, -5.5, 5.5, floorH * 2, floorH * 3, 'wolf_stair_3'); // 3F -> 4F
    buildStairFlight(4.3, 5.5, -5.5, floorH * 3, floorH * 4, 'wolf_stair_4'); // 4F -> 天台

    // ------------------------------------------------------------------
    // 3.1 主塔四面高耸外墙（西面正墙留 1F 狼爪拱门 + 2F 经典偏右大拱形阳台缺口）
    // ------------------------------------------------------------------
    // 北墙、南墙、东墙（通高 26.4m）
    var northWall = new THREE.Mesh(new THREE.BoxGeometry(halfX * 2, towerH, wallT), wolfStoneMat);
    northWall.position.set(0, towerH * 0.5, -halfZ);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    castle.add(northWall);

    var southWall = new THREE.Mesh(new THREE.BoxGeometry(halfX * 2, towerH, wallT), wolfStoneMat);
    southWall.position.set(0, towerH * 0.5, halfZ);
    southWall.castShadow = true;
    southWall.receiveShadow = true;
    castle.add(southWall);

    var eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, towerH, halfZ * 2 + wallT), wolfStoneMat);
    eastWall.position.set(halfX, towerH * 0.5, 0);
    eastWall.castShadow = true;
    eastWall.receiveShadow = true;
    castle.add(eastWall);

    // 西面正立面（分层留洞：1F 中央大门洞 Z=-2.3..+2.3, Y=0..4.8；2F 偏右大拱形阳台洞 Z=+0.5..+5.5, Y=6.6..11.2）
    // 1F 左段、右段、门洞上方横墙（Y=4.8..6.6）
    var w1L = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorH, 7.2), wolfStoneMat);
    w1L.position.set(-halfX, floorH * 0.5, -5.9);
    w1L.castShadow = true;
    castle.add(w1L);
    var w1R = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorH, 7.2), wolfStoneMat);
    w1R.position.set(-halfX, floorH * 0.5, 5.9);
    w1R.castShadow = true;
    castle.add(w1R);
    var w1Top = new THREE.Mesh(new THREE.BoxGeometry(wallT, 1.8, 4.6), wolfStoneMat);
    w1Top.position.set(-halfX, 5.7, 0);
    castle.add(w1Top);

    // 2F 西墙（留出 Z=+0.5..+5.5 经典大拱形阳台出口）
    var w2L = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorH, 10.0), wolfStoneMat);
    w2L.position.set(-halfX, floorH * 1.5, -4.5);
    w2L.castShadow = true;
    castle.add(w2L);
    var w2R = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorH, 4.0), wolfStoneMat);
    w2R.position.set(-halfX, floorH * 1.5, 7.5);
    w2R.castShadow = true;
    castle.add(w2R);
    var w2Top = new THREE.Mesh(new THREE.BoxGeometry(wallT, 2.0, 5.0), wolfStoneMat);
    w2Top.position.set(-halfX, floorH + 5.6, 3.0);
    castle.add(w2Top);

    // 3F + 4F 西墙（Y=13.2..26.4，整面高耸墙体）
    var w34 = new THREE.Mesh(new THREE.BoxGeometry(wallT, floorH * 2, halfZ * 2), wolfStoneMat);
    w34.position.set(-halfX, floorH * 3.0, 0);
    w34.castShadow = true;
    castle.add(w34);

    // 主塔外墙碰撞盒（覆盖 1F~4F，精准留出 1F 大门洞与 2F 大阳台出口）
    col.addBox(castleX - halfX - 0.6, castleX - halfX + 0.6, baseY - 0.5, baseY + floorH, -halfZ - 0.5, -2.3, 'wc_w1L');
    col.addBox(castleX - halfX - 0.6, castleX - halfX + 0.6, baseY - 0.5, baseY + floorH, 2.3, halfZ + 0.5, 'wc_w1R');
    col.addBox(castleX - halfX - 0.6, castleX - halfX + 0.6, baseY + floorH, baseY + floorH * 2, -halfZ - 0.5, 0.5, 'wc_w2L');
    col.addBox(castleX - halfX - 0.6, castleX - halfX + 0.6, baseY + floorH, baseY + floorH * 2, 5.5, halfZ + 0.5, 'wc_w2R');
    col.addBox(castleX - halfX - 0.6, castleX - halfX + 0.6, baseY + floorH * 2, baseY + towerH + 1.5, -halfZ - 0.5, halfZ + 0.5, 'wc_w34');
    col.addBox(castleX - halfX, castleX + halfX, baseY - 0.5, baseY + towerH + 1.5, -halfZ - 0.6, -halfZ + 0.6, 'wc_north');
    col.addBox(castleX - halfX, castleX + halfX, baseY - 0.5, baseY + towerH + 1.5, halfZ - 0.6, halfZ + 0.6, 'wc_south');
    col.addBox(castleX + halfX - 0.6, castleX + halfX + 0.6, baseY - 0.5, baseY + towerH + 1.5, -halfZ - 0.5, halfZ + 0.5, 'wc_east');

    // 2F 经典外挑大拱形阳台（正立面偏右 Z=+0.5..+5.5，可走出来远眺青青草原！）
    var balDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 5.4), wolfDarkStoneMat);
    balDeck.position.set(-halfX - 1.5, floorH - 0.16, 3.0);
    balDeck.castShadow = true;
    balDeck.receiveShadow = true;
    castle.add(balDeck);
    // 阳台石护栏
    var balFrontRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 5.4), wolfStoneMat);
    balFrontRail.position.set(-halfX - 2.95, floorH + 0.55, 3.0);
    castle.add(balFrontRail);
    [0.46, 5.54].forEach(function (bz) {
      var sideR = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.15, 0.32), wolfStoneMat);
      sideR.position.set(-halfX - 1.5, floorH + 0.55, bz);
      castle.add(sideR);
    });
    // 阳台圆拱门框装饰 + 两侧铁艺壁灯 + 护栏小单筒望远镜
    var balArch = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.36, 8, 18, Math.PI), wolfDarkStoneMat);
    balArch.rotation.y = Math.PI * 0.5;
    balArch.position.set(-halfX - 0.2, floorH + 2.4, 3.0);
    castle.add(balArch);
    [0.85, 5.15].forEach(function (lz) {
      addTorch(castle, -halfX - 0.72, floorH + 2.2, lz, 0.72, true);
    });
    var balScope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.85, 8), brassMat);
    balScope.rotation.z = Math.PI * 0.5;
    balScope.position.set(-halfX - 2.95, floorH + 1.25, 3.0);
    castle.add(balScope);
    // 阳台可行走地面与护栏碰撞（向室内延伸 0.6m 与 2F 楼板无缝衔接，彻底消除门洞掉落缝隙）
    col.addSurface(castleX - halfX - 3.0, castleX - halfX + 0.6, 0.4, 5.6, baseY + floorH, baseY + floorH, 'flat', 'wolf_balcony');
    col.addBox(castleX - halfX - 3.3, castleX - halfX - 2.7, baseY + floorH, baseY + floorH + 2.5, 0.3, 5.7, 'wc_bal_f');
    col.addBox(castleX - halfX - 3.2, castleX - halfX, baseY + floorH, baseY + floorH + 2.5, 0.1, 0.5, 'wc_bal_l');
    col.addBox(castleX - halfX - 3.2, castleX - halfX, baseY + floorH, baseY + floorH + 2.5, 5.5, 5.9, 'wc_bal_r');

    // ------------------------------------------------------------------
    // 3.2 正门狼爪拱门 + 门楣标志性黑色狼爪印 + 立面错落拱形小窗
    // ------------------------------------------------------------------
    // 拱门石框
    var doorArch = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.38, 8, 18, Math.PI), wolfDarkStoneMat);
    doorArch.rotation.y = Math.PI * 0.5;
    doorArch.position.set(-halfX - 0.25, 2.55, 0);
    castle.add(doorArch);

    // 半敞开的狼爪铁木双开门（玩家畅通无阻步入大厅，同时正立面能清晰看到狼爪门板）
    [-1, 1].forEach(function (side) {
      var leaf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 2.15), [wolfDoorMat, wolfDoorMat, ironBlackMat, ironBlackMat, ironBlackMat, ironBlackMat]);
      leaf.position.set(-halfX + 0.9, 2.2, side * 2.15);
      leaf.rotation.y = side * 1.15;
      castle.add(leaf);
    });

    // 正门上方标志性巨型黑色狼爪印（原版动画一眼认出！）
    var mainPaw = createWolfPawEmblem(1.18);
    mainPaw.position.set(-halfX - 0.62, 6.4, 0);
    castle.add(mainPaw);

    // 正门两侧熊熊燃烧的铁火盆
    [-3.6, 3.6].forEach(function (bz) {
      var brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.38, 1.35, 8), ironBlackMat);
      brazier.position.set(-halfX - 1.1, 0.68, bz);
      castle.add(brazier);
      addTorch(castle, -halfX - 1.1, 1.55, bz, 1.45, false);
    });

    // 正立面（-X）标志性错落分布的暗色拱形小窗（复刻原版经典布局）
    var frontWins = [
      [-halfX - 0.52, 2.6, -5.6, 1.35, 2.1, false],
      [-halfX - 0.52, 2.6, 5.6, 1.35, 2.1, true],
      [-halfX - 0.52, 8.6, -5.2, 1.4, 2.2, false],
      [-halfX - 0.52, 14.8, -4.4, 1.45, 2.2, true],
      [-halfX - 0.52, 16.0, 3.8, 1.35, 2.0, false],
      [-halfX - 0.52, 21.8, -5.0, 1.45, 2.2, true],
      [-halfX - 0.52, 21.4, 4.6, 1.45, 2.2, false]
    ];
    frontWins.forEach(function (w) {
      addArchedWindow(castle, w[0], w[1], w[2], 0, w[3], w[4], w[5]);
    });

    // 背面与南北侧面拱窗
    [8.5, 15.2, 21.8].forEach(function (wy2, idx) {
      addArchedWindow(castle, halfX + 0.52, wy2, -3.5, Math.PI, 1.4, 2.2, idx === 1);
      addArchedWindow(castle, halfX + 0.52, wy2, 3.5, Math.PI, 1.4, 2.2, idx === 0);
      addArchedWindow(castle, -2.5, wy2, -halfZ - 0.52, -Math.PI * 0.5, 1.35, 2.1, idx === 2);
      addArchedWindow(castle, 2.5, wy2, halfZ + 0.52, Math.PI * 0.5, 1.35, 2.1, idx === 1);
    });

    // ------------------------------------------------------------------
    // 3.3 主塔楼顶锯齿垛口（merlons）+ 左右双小尖顶瞭望塔 + 两侧腰部粉红瓦片大侧塔
    // ------------------------------------------------------------------
    var merlonCoords = [];
    for (var mx2 = -8.2; mx2 <= 8.2; mx2 += 2.35) {
      merlonCoords.push([mx2, -halfZ]);
      merlonCoords.push([mx2, halfZ]);
    }
    for (var mz2 = -7.2; mz2 <= 7.2; mz2 += 2.4) {
      merlonCoords.push([-halfX, mz2]);
      merlonCoords.push([halfX, mz2]);
    }
    var merlonInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.18, 1.55, 1.18), wolfStoneMat, merlonCoords.length);
    merlonInst.castShadow = true;
    for (var mIdx = 0; mIdx < merlonCoords.length; mIdx++) {
      dummy.position.set(merlonCoords[mIdx][0], towerH + 0.78, merlonCoords[mIdx][1]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(mIdx, dummy.matrix);
    }
    merlonInst.instanceMatrix.needsUpdate = true;
    castle.add(merlonInst);

    // 经典狼堡侧塔/顶塔构造函数（带粉红暗红补丁锥形尖顶 + 垛口 + 暗拱窗）
    function buildWolfTurret(tx, baseH, tz, radius, shaftH, spireH, tiltZ, hasFlag) {
      var tg = new THREE.Group();
      tg.position.set(tx, baseH, tz);
      castle.add(tg);

      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, shaftH, 12), wolfStoneMat);
      shaft.position.y = shaftH * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      tg.add(shaft);

      // 塔顶外扩石檐环
      var corbel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 0.96, 1.0, 12), wolfTrimStoneMat);
      corbel.position.y = shaftH + 0.35;
      tg.add(corbel);

      // 经典粉红/暗红补丁瓦片锥形尖顶
      var spire = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.28, spireH, 12), wolfRoofMat);
      spire.position.y = shaftH + 0.8 + spireH * 0.5;
      spire.rotation.z = tiltZ || 0;
      spire.castShadow = true;
      tg.add(spire);

      // 塔尖黑铁避雷针 + 雪夜紫晶塔尖信标
      var finialX = -Math.sin(tiltZ || 0) * spireH * 0.45;
      var finialTopY = shaftH + 0.8 + spireH + 1.65;
      var finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.0, 6), ironBlackMat);
      finial.position.set(finialX, shaftH + 0.8 + spireH + 0.7, 0);
      tg.add(finial);
      var spireOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), magicPurpleMat);
      spireOrb.position.set(finialX, finialTopY, 0);
      tg.add(spireOrb);
      var spireHalo = new THREE.Sprite(purpleHaloMat);
      spireHalo.position.set(finialX, finialTopY, 0);
      spireHalo.scale.set(2.4, 2.4, 1);
      tg.add(spireHalo);
      torchHaloItems.push({ sprite: spireHalo, baseScale: 2.4, phase: tx + tz });

      // 塔身正面与侧面暗拱窗
      addArchedWindow(tg, -radius * 0.95, shaftH - 2.6, 0, 0, 1.1, 1.75, false);
      addArchedWindow(tg, 0, shaftH - 4.4, tz < 0 ? -radius * 0.95 : radius * 0.95, tz < 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 1.0, 1.6, true);

      if (hasFlag) {
        var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.15), velvetPurpleMat);
        flag.material.side = THREE.DoubleSide;
        flag.position.set(0, shaftH + spireH + 1.1, 1.15);
        tg.add(flag);
      }
      return tg;
    }

    // 两侧最具辨识度的对称粉红瓦片尖顶侧塔楼（与原版动画剪影完全一致！）
    buildWolfTurret(-1.2, 0, -12.4, 3.0, 16.4, 7.6, -0.04, false);
    buildWolfTurret(-1.2, 0, 12.4, 3.0, 16.4, 7.6, 0.04, false);
    // 侧塔碰撞圆柱
    col.addCylinder(castleX - 1.2, -12.4, 3.2, baseY - 0.5, baseY + 18, 'wc_turret_n');
    col.addCylinder(castleX - 1.2, 12.4, 3.2, baseY - 0.5, baseY + 18, 'wc_turret_s');

    // 主塔顶端左右两座经典瞭望小尖塔（总高约 35.5m！）
    buildWolfTurret(-4.2, towerH, -5.8, 2.35, 4.4, 4.8, -0.05, true);
    buildWolfTurret(-4.2, towerH, 5.8, 2.35, 3.8, 4.4, 0.05, false);

    // 狼堡正门火盆暖红光源 + 正立面哥特紫光外立面轮廓灯（雪夜极具戏剧张力）
    var gateFireLight = QQG.LightPool.create(0xff7733, 0.25, 22, 1.65);
    gateFireLight.position.set(-halfX - 2.6, 3.2, 0);
    castle.add(gateFireLight);
    devilNightLights.push({ light: gateFireLight, dayIntensity: 0.25, nightBoost: 1.85, flicker: true });

    var facadePurpleLight = QQG.LightPool.create(0xa44dff, 0.0, 32, 1.55);
    facadePurpleLight.position.set(-halfX - 5.5, 13.5, 0);
    castle.add(facadePurpleLight);
    devilNightLights.push({ light: facadePurpleLight, dayIntensity: 0.0, nightBoost: 1.9, flicker: false });

    // 狼堡后侧弯折粗黑铁烟囱（持续冒出滚滚紫黑浓烟）
    var chimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(6.5, 18.0, 8.8),
      new THREE.Vector3(8.8, 23.5, 9.6),
      new THREE.Vector3(8.2, 28.0, 10.2),
      new THREE.Vector3(8.4, 31.2, 10.2)
    ]);
    var wolfChimney = new THREE.Mesh(new THREE.TubeGeometry(chimCurve, 16, 0.78, 8, false), ironBlackMat);
    wolfChimney.castShadow = true;
    castle.add(wolfChimney);

    for (var sm = 0; sm < 7; sm++) {
      var spuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), darkSmokeMat);
      spuff.position.set(8.4, 32.0 + sm * 1.4, 10.2);
      castle.add(spuff);
      castleSmokes.push({ mesh: spuff, phase: sm / 7 });
    }

    // ------------------------------------------------------------------
    // 4. 狼堡 1F 内部：暗黑大厅、尖拱王座、幽蓝双火盆、煮羊大铁锅、铁笼、克隆机实验室
    // ------------------------------------------------------------------
    var hallLight = QQG.LightPool.create(0xffaa66, 1.35, 30, 1.5);
    hallLight.position.set(-1.5, 5.2, 0);
    castle.add(hallLight);

    // 室内 4 根高挑哥特石柱 + 壁挂火把
    [[-4.8, -6.2], [-4.8, 6.2], [1.8, -6.2], [1.8, 6.2]].forEach(function (cp) {
      var colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, floorH, 10), wolfDarkStoneMat);
      colMesh.position.set(cp[0], floorH * 0.5, cp[1]);
      castle.add(colMesh);
      addTorch(castle, cp[0] - 0.62, 3.2, cp[1], 0.88, false);
    });

    // 1F 大厅中央暗红地毯 + 东侧尖拱大王座（对照动画狼堡大厅参考图）
    var carpet = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.06, 3.6), carpetRedMat);
    carpet.position.set(-2.6, 0.06, 0);
    castle.add(carpet);

    var dais = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 5.2), wolfDarkStoneMat);
    dais.position.set(1.6, 0.22, 0);
    castle.add(dais);

    // 1F 大厅哥特铁艺吊灯 + 楼层导览牌
    addGothicChandelier(castle, -2.4, floorH - 0.35, 0, false, false);
    addFloorPlaque(castle, 5.6, 2.6, -8.86, 0, '1F 狼堡大厅', '煮羊铁锅 · 灰太狼实验室');

    // 标志性高背尖拱王座（金冠饰顶 + 扶手 + 脚凳 + 随手搁置的平底锅）+ 紫色垂幔 + 双侧幽蓝火盆
    var throneArch = new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.6, 4), velvetPurpleMat);
    throneArch.position.set(2.2, 2.7, 0);
    throneArch.scale.set(0.45, 1.0, 1.15);
    var throneCrown = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.68, 5), brassMat);
    throneCrown.position.set(2.2, 5.15, 0);
    castle.add(throneArch, throneCrown);

    var throneSeat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 2.1), carpetRedMat);
    throneSeat.position.set(1.8, 0.82, 0);
    var footstool = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 1.15), velvetPurpleMat);
    footstool.position.set(0.62, 0.62, 0);
    castle.add(throneSeat, footstool);
    [-1.08, 1.08].forEach(function (az) {
      var tArm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.26), velvetPurpleMat);
      tArm.position.set(1.8, 1.35, az);
      castle.add(tArm);
    });
    var armPan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.08, 12), ironBlackMat);
    armPan.position.set(1.75, 1.62, 1.08);
    var armPanH = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6), ironBlackMat);
    armPanH.rotation.z = Math.PI * 0.5;
    armPanH.position.set(1.25, 1.62, 1.08);
    castle.add(armPan, armPanH);

    // 王座后方双侧紫色帷幔
    [-2.4, 2.4].forEach(function (dz) {
      var drape = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 5.4, 8), drapePurpleMat);
      drape.position.set(2.5, 2.9, dz);
      castle.add(drape);
      // 动画大厅标志性幽蓝鬼火火盆
      var bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 1.3, 8), ironBlackMat);
      bStand.position.set(1.2, 0.65, dz * 0.95);
      castle.add(bStand);
      addTorch(castle, 1.2, 1.5, dz * 0.95, 1.1, true);
    });

    // 1F 核心彩蛋 ①：大厅中央“沸腾煮羊大铁锅”（world X = 99.6, Z = 0）
    var potGroup = new THREE.Group();
    potGroup.position.set(-2.4, 0, 0);
    castle.add(potGroup);

    for (var lg = 0; lg < 5; lg++) {
      var log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), woodDarkMat);
      log.rotation.z = Math.PI * 0.5;
      log.rotation.y = (lg / 5) * Math.PI;
      log.position.y = 0.2;
      potGroup.add(log);
    }
    addTorch(potGroup, 0, 0.5, 0, 2.0, false);

    var cauldron = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 18, 12, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68),
      ironBlackMat
    );
    cauldron.position.y = 2.05;
    cauldron.castShadow = true;
    potGroup.add(cauldron);

    var potRim = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.16, 8, 20), ironBlackMat);
    potRim.rotation.x = Math.PI * 0.5;
    potRim.position.y = 3.0;
    potGroup.add(potRim);

    var broth = new THREE.Mesh(new THREE.CircleGeometry(1.52, 18), brothMat);
    broth.rotation.x = -Math.PI * 0.5;
    broth.position.y = 2.84;
    potGroup.add(broth);

    for (var bb = 0; bb < 8; bb++) {
      var ba = (bb / 8) * Math.PI * 2;
      var br = 0.35 + (bb % 3) * 0.38;
      var bub = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), brothMat);
      bub.position.set(Math.cos(ba) * br, 2.84, Math.sin(ba) * br);
      potGroup.add(bub);
      cauldronBubbles.push({ mesh: bub, phase: bb / 8 });
    }
    for (var st2 = 0; st2 < 5; st2++) {
      var stm = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), steamMat);
      stm.position.set(0, 3.3 + st2 * 0.6, 0);
      potGroup.add(stm);
      cauldronSteams.push({ mesh: stm, phase: st2 / 5 });
    }

    var ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.0, 6), woodDarkMat);
    ladle.position.set(0.8, 3.25, 0.5);
    ladle.rotation.z = -0.45;
    potGroup.add(ladle);
    col.addCylinder(castleX - 2.4, 0, 2.0, baseY - 0.5, baseY + 4.0, 'wolf_cauldron');

    // 1F 北侧：关羊大铁笼 + 《抓羊大计 1001 号》黑板
    var cageGroup = new THREE.Group();
    cageGroup.position.set(-2.5, 0, -6.2);
    castle.add(cageGroup);
    var cageFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.18, 12), ironBlackMat);
    cageFloor.position.y = 0.09;
    cageGroup.add(cageFloor);
    var cageTop = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.2, 12), ironBlackMat);
    cageTop.position.y = 3.4;
    cageGroup.add(cageTop);
    for (var cb = 0; cb < 10; cb++) {
      var ca = (cb / 10) * Math.PI * 2;
      var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 6), ironBlackMat);
      bar.position.set(Math.cos(ca) * 1.78, 1.75, Math.sin(ca) * 1.78);
      cageGroup.add(bar);
    }
    // 铁笼黄铜大挂锁 + 旁侧切菜案板与调料罐
    var cageLock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), brassMat);
    cageLock.position.set(0, 1.65, 1.82);
    cageGroup.add(cageLock);
    col.addCylinder(castleX - 2.5, -6.2, 2.05, baseY - 0.5, baseY + 4.0, 'wolf_cage');

    var prepBlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.92, 0.95), woodDarkMat);
    prepBlock.position.set(-5.6, 0.46, -2.8);
    castle.add(prepBlock);
    [[-0.38, 0xffffff], [-0.12, 0xff5238], [0.14, 0xffd447]].forEach(function (sp) {
      var jar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 8), mats.makeStylized(sp[1], { roughness: 0.4 }));
      jar.position.set(-5.6 + sp[0], 1.04, -2.95);
      castle.add(jar);
    });
    var cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.18), metalDarkMat);
    cleaver.position.set(-5.2, 0.94, -2.55);
    castle.add(cleaver);

    var planMat = mats.makeStylized(0xffffff, { map: mats.getWolfPlanBoardTexture(), roughness: 0.75, unique: true });
    var planBoard = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.9, 0.16), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, planMat, woodDarkMat]);
    planBoard.position.set(-2.0, 3.2, -8.8);
    var planTray = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 0.24), woodDarkMat);
    planTray.position.set(-2.0, 1.72, -8.68);
    castle.add(planBoard, planTray);

    // 1F 南侧：灰太狼实验室（KL-001 克隆机 + 荧光监控控制台 + 供电电缆 + 药水工具实验桌 + 蓝图挂墙）
    var invGroup = new THREE.Group();
    invGroup.position.set(-2.0, 0, 6.2);
    castle.add(invGroup);

    var bench = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.6), woodDarkMat);
    bench.position.set(-2.2, 0.52, 1.2);
    var labStool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.62, 10), ironBlackMat);
    labStool.position.set(-2.2, 0.31, -0.15);
    invGroup.add(bench, labStool);

    var flaskColors = [0x4de8ff, 0xd85bff, 0x80ff52];
    for (var fk = 0; fk < 3; fk++) {
      var flask = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        mats.makeStylized(flaskColors[fk], { emissive: flaskColors[fk], emissiveIntensity: 0.65, roughness: 0.2 })
      );
      flask.position.set(-3.4 + fk * 0.7, 1.26, 1.15);
      invGroup.add(flask);
    }
    var gear1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 10), brassMat);
    gear1.rotation.x = Math.PI * 0.5;
    gear1.position.set(-1.1, 1.09, 1.25);
    var wrench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.1), metalDarkMat);
    wrench.rotation.y = 0.4;
    wrench.position.set(-0.55, 1.07, 0.95);
    invGroup.add(gear1, wrench);

    var consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.9), metalDarkMat);
    consoleDesk.position.set(0.35, 0.55, 1.5);
    var consoleScreen = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.82, 0.12), mats.makeStylized(0xffffff, { map: mats.getWolfConsoleTexture(), emissive: 0x3b1e66, emissiveIntensity: 0.45 }));
    consoleScreen.position.set(0.35, 1.52, 1.65);
    consoleScreen.rotation.x = -0.16;
    var labCable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 6), ironBlackMat);
    labCable.rotation.z = Math.PI * 0.5;
    labCable.position.set(1.25, 0.06, 1.05);
    invGroup.add(consoleDesk, consoleScreen, labCable);
    addWolfFrame(castle, -4.0, 3.05, 8.86, Math.PI, 2.1, 1.55, mats.getWolfPortraitTexture('blueprint'), ironBlackMat);

    // KL-001 克隆机电弧实验舱
    var cloneBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.55, 14), metalDarkMat);
    cloneBase.position.set(2.2, 0.28, 0.6);
    invGroup.add(cloneBase);
    var cloneGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3.1, 16), glassLabMat);
    cloneGlass.position.set(2.2, 2.1, 0.6);
    invGroup.add(cloneGlass);
    var cloneCap = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.35, 0.52, 14), metalDarkMat);
    cloneCap.position.set(2.2, 3.85, 0.6);
    invGroup.add(cloneCap);

    var cloneRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 16), brassMat);
    cloneRing.position.set(2.2, 2.1, 0.6);
    invGroup.add(cloneRing);
    var cloneCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), magicPurpleMat);
    cloneCore.position.set(2.2, 2.1, 0.6);
    invGroup.add(cloneCore);

    // ------------------------------------------------------------------
    // 5. 狼堡 2F 内部：红太狼与灰太狼贵族卧室（大床、梳妆台、平底锅墙架、直通外挑阳台）
    // ------------------------------------------------------------------
    var f2Light = QQG.LightPool.create(0xffb5d8, 1.15, 24, 1.6);
    f2Light.position.set(-2.5, floorH + 4.8, -1.5);
    castle.add(f2Light);

    var f2Group = new THREE.Group();
    f2Group.position.set(0, floorH, 0);
    castle.add(f2Group);
    addGothicChandelier(f2Group, -2.2, floorH - 0.35, -1.0, false, false);
    addFloorPlaque(f2Group, 5.6, 2.6, -8.86, 0, '2F 贵妃客厅与主卧', '红太狼梳妆台 · 平底锅架 · 外挑阳台');

    // 贵族四柱华盖紫色大床（靠北墙）+ 枕头 + 双侧床头柜与夜灯
    var bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 4.4), velvetPurpleMat);
    bedFrame.position.set(-4.2, 0.36, -6.2);
    f2Group.add(bedFrame);
    var bedQuilt = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 3.2), carpetRedMat);
    bedQuilt.position.set(-4.2, 0.82, -5.7);
    f2Group.add(bedQuilt);
    [-0.9, 0.9].forEach(function (px2) {
      var pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.62), mats.makeStylized(0xffe5b4, { roughness: 0.85 }));
      pil.position.set(-4.2 + px2, 0.94, -7.6);
      f2Group.add(pil);
    });
    var bedHead = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.6, 0.28), velvetPurpleMat);
    bedHead.position.set(-4.2, 1.4, -8.3);
    f2Group.add(bedHead);
    [[-6.0, -8.3], [-2.4, -8.3], [-6.0, -4.1], [-2.4, -4.1]].forEach(function (bp) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.2, 8), woodDarkMat);
      post.position.set(bp[0], 2.1, bp[1]);
      f2Group.add(post);
    });
    var canopyTop = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.32, 4.55), velvetPurpleMat);
    canopyTop.position.set(-4.2, 4.2, -6.2);
    f2Group.add(canopyTop);
    var bedCrown = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 5), brassMat);
    bedCrown.position.set(-4.2, 3.0, -8.12);
    f2Group.add(bedCrown);
    [-6.65, -1.75].forEach(function (nx) {
      var ns = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.78, 0.85), woodDarkMat);
      ns.position.set(nx, 0.39, -7.6);
      var nl = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 10), mats.makeStylized(0xffc2dc, { emissive: 0xff7eb3, emissiveIntensity: 0.72 }));
      nl.position.set(nx, 1.05, -7.6);
      f2Group.add(ns, nl);
    });

    // 红太狼梳妆台 + 金框大镜 + 紫绒圆凳 + 珠宝盒/香水/备用王冠
    var vanity = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 3.0), woodDarkMat);
    vanity.position.set(-7.1, 0.55, -2.0);
    f2Group.add(vanity);
    var mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 1.3), mats.makeStylized(0xd8f4ff, { roughness: 0.1, metalness: 0.85 }));
    mirror.position.set(-7.65, 2.0, -2.0);
    var mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 1.5), brassMat);
    mirrorFrame.position.set(-7.72, 2.0, -2.0);
    var vStool2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.62, 12), velvetPurpleMat);
    vStool2.position.set(-5.85, 0.31, -2.0);
    var tiara = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 5), brassMat);
    tiara.position.set(-7.0, 1.24, -1.25);
    var jewelBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.52), carpetRedMat);
    jewelBox.position.set(-7.0, 1.2, -2.7);
    f2Group.add(mirror, mirrorFrame, vStool2, tiara, jewelBox);
    [-2.15, -1.9, -1.65].forEach(function (pz, pi) {
      var perf = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22 + pi * 0.04, 8), mats.makeStylized([0xff6aa8, 0xc070ff, 0xffe169][pi], { roughness: 0.25 }));
      perf.position.set(-7.0, 1.22, pz);
      f2Group.add(perf);
    });

    // 3 把挂墙平底锅兵器架彩蛋（带金属横梁）
    var panRail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.12), brassMat);
    panRail.position.set(-0.1, 3.45, -8.82);
    f2Group.add(panRail);
    for (var pn = 0; pn < 3; pn++) {
      var panG = new THREE.Group();
      panG.position.set(-1.5 + pn * 1.4, 2.4, -8.75);
      f2Group.add(panG);
      var pR = 0.42 + pn * 0.12;
      var pDisc = new THREE.Mesh(new THREE.CylinderGeometry(pR, pR * 0.88, 0.14, 14), ironBlackMat);
      pDisc.rotation.x = Math.PI * 0.5;
      panG.add(pDisc);
      var pHand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 6), ironBlackMat);
      pHand.position.y = pR + 0.42;
      panG.add(pHand);
    }

    // 2F 红太狼贵妃客厅（金边圆地毯 + 紫绒贵妃沙发 + 茶几金茶具果盘 + 南墙高挑衣柜 + 肖像与全家福）
    var f2RugTrim = new THREE.Mesh(new THREE.CircleGeometry(3.0, 22), brassMat);
    f2RugTrim.rotation.x = -Math.PI * 0.5;
    f2RugTrim.position.set(-1.8, 0.03, 2.8);
    var f2Rug = new THREE.Mesh(new THREE.CircleGeometry(2.8, 22), carpetRedMat);
    f2Rug.rotation.x = -Math.PI * 0.5;
    f2Rug.position.set(-1.8, 0.05, 2.8);
    f2Group.add(f2RugTrim, f2Rug);

    var hSofa = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.65, 3.6), velvetPurpleMat);
    hSofa.position.set(0.85, 0.34, 2.8);
    var hSofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.35, 3.6), carpetRedMat);
    hSofaBack.position.set(1.42, 0.88, 2.8);
    var hCoffee = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.56, 2.0), woodDarkMat);
    hCoffee.position.set(-1.1, 0.28, 2.8);
    var hPot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), brassMat);
    hPot.position.set(-1.1, 0.72, 2.55);
    var hBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.14, 10), brassMat);
    hBowl.position.set(-1.1, 0.64, 3.25);
    f2Group.add(hSofa, hSofaBack, hCoffee, hPot, hBowl);
    var hWardrobe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 1.1), velvetPurpleMat);
    hWardrobe.position.set(-4.2, 1.7, 8.15);
    [-0.18, 0.18].forEach(function (kx) {
      var kn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), brassMat);
      kn.position.set(-4.2 + kx, 1.65, 7.56);
      f2Group.add(kn);
    });
    f2Group.add(hWardrobe);
    addWolfFrame(f2Group, 1.8, 3.15, -8.86, 0, 1.75, 1.75, mats.getWolfPortraitTexture('hong'), brassMat);
    addWolfFrame(f2Group, -0.4, 3.15, 8.86, Math.PI, 1.95, 1.65, mats.getWolfPortraitTexture('family'), brassMat);

    // ------------------------------------------------------------------
    // 6. 狼堡 3F 内部：小灰灰童趣房间 & 狼堡经典大厨房
    // ------------------------------------------------------------------
    var f3Light = QQG.LightPool.create(0xffe0a6, 1.1, 24, 1.6);
    f3Light.position.set(-2.5, floorH * 2 + 4.8, 0);
    castle.add(f3Light);

    var f3Group = new THREE.Group();
    f3Group.position.set(0, floorH * 2, 0);
    castle.add(f3Group);
    addGothicChandelier(f3Group, -3.4, floorH - 0.35, -4.8, false, true);
    addGothicChandelier(f3Group, -3.2, floorH - 0.35, 3.8, false, false);
    addFloorPlaque(f3Group, 5.6, 2.6, -8.86, 0, '3F 小灰灰房与大厨房', '童趣玩具角 · 全羊宴御膳房');

    // 小灰灰童趣软垫 + 天蓝小床（床头板 + 枕头 + 喜羊羊小玩偶）+ 蜡笔涂鸦墙画
    var playMat = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.04, 24),
      mats.makeStylized(0xffffff, { map: mats.getPlaidRugTexture('#fff6e0', 'rgba(92,184,255,0.38)', 'rgba(255,152,182,0.42)'), roughness: 0.9 })
    );
    playMat.position.set(-3.0, 0.04, -4.6);
    f3Group.add(playMat);

    var kidBed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 3.2), mats.makeStylized(0x52a8f2, { roughness: 0.78 }));
    kidBed.position.set(-5.2, 0.29, -5.8);
    var kidHead = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.35, 0.2), mats.makeStylized(0x3a8ce0, { roughness: 0.78 }));
    kidHead.position.set(-5.2, 0.85, -7.35);
    var kidQuilt = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 2.2), mats.makeStylized(0xffda57, { roughness: 0.82 }));
    kidQuilt.position.set(-5.2, 0.66, -5.4);
    var kidPillow = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.55), mats.makeStylized(0xffffff, { roughness: 0.88 }));
    kidPillow.position.set(-5.2, 0.72, -6.85);
    var sheepPlush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mats.makeStylized(0xffffff, { roughness: 0.9 }));
    sheepPlush.position.set(-4.55, 0.95, -6.2);
    var sheepPlushBell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), brassMat);
    sheepPlushBell.position.set(-4.55, 0.88, -5.98);
    f3Group.add(kidBed, kidHead, kidQuilt, kidPillow, sheepPlush, sheepPlushBell);
    addWolfFrame(f3Group, -5.2, 2.75, -8.86, 0, 1.85, 1.55, mats.getWolfPortraitTexture('hui_crayon'), mats.makeStylized(0x52a8f2, { roughness: 0.6 }));

    // 彩色积木堆 + 原木小摇摇马 + 玩具宝箱 + 小画桌蜡笔
    var blockCols = [0xff6b6b, 0xffd93d, 0x6bcb77, 0x4d96ff];
    for (var bk = 0; bk < 4; bk++) {
      var blk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.65), mats.makeStylized(blockCols[bk], { roughness: 0.65 }));
      blk.position.set(-2.0 + (bk % 2) * 0.85, 0.33 + Math.floor(bk / 2) * 0.66, -5.2);
      blk.rotation.y = bk * 0.35;
      f3Group.add(blk);
    }
    var horseBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 0.38), mats.makeStylized(0xc98249, { roughness: 0.78 }));
    horseBody.position.set(-1.1, 0.68, -7.1);
    var horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.48, 0.3), mats.makeStylized(0xc98249, { roughness: 0.78 }));
    horseHead.position.set(-1.62, 1.02, -7.1);
    var horseRocker = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 14, Math.PI), woodDarkMat);
    horseRocker.rotation.z = Math.PI;
    horseRocker.position.set(-1.1, 0.75, -7.1);
    f3Group.add(horseBody, horseHead, horseRocker);

    var toyChest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 1.65), mats.makeStylized(0xff9f43, { roughness: 0.72 }));
    toyChest.position.set(-7.0, 0.39, -2.4);
    var drawDesk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.62, 0.88), mats.makeStylized(0xffe17d, { roughness: 0.78 }));
    drawDesk.position.set(0.8, 0.31, -6.5);
    var drawPaper = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.02, 0.48), mats.makeStylized(0xffffff, { roughness: 0.8 }));
    drawPaper.position.set(0.8, 0.64, -6.5);
    f3Group.add(toyChest, drawDesk, drawPaper);

    // 3F 南侧：狼堡经典大厨房灶台（青蛙汤锅 + 切菜案板 + 悬挂铜锅架 + 食材储藏柜 + 菜谱黑板）+ 4 人温馨餐桌
    var counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.08, 1.6), wolfTrimStoneMat);
    counter.position.set(-4.2, 0.54, 7.6);
    f3Group.add(counter);
    var soupPot = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.62, 12), ironBlackMat);
    soupPot.position.set(-5.2, 1.38, 7.6);
    var frogSoup = new THREE.Mesh(new THREE.CircleGeometry(0.46, 12), brothMat);
    frogSoup.rotation.x = -Math.PI * 0.5;
    frogSoup.position.set(-5.2, 1.68, 7.6);
    var chopBoard = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.55), mats.makeStylized(0xd4a373, { roughness: 0.82 }));
    chopBoard.position.set(-3.4, 1.12, 7.5);
    var potRail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 8), ironBlackMat);
    potRail.rotation.z = Math.PI * 0.5;
    potRail.position.set(-4.2, 3.05, 7.8);
    f3Group.add(soupPot, frogSoup, chopBoard, potRail);
    [-5.4, -4.2, -3.0].forEach(function (px3) {
      var cPan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.1, 10), brassMat);
      cPan.rotation.x = Math.PI * 0.5;
      cPan.position.set(px3, 2.62, 7.8);
      f3Group.add(cPan);
    });
    var pantry = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.8, 1.2), woodDarkMat);
    pantry.position.set(1.2, 1.4, 7.8);
    f3Group.add(pantry);
    addWolfFrame(f3Group, -7.86, 2.85, 5.2, Math.PI * 0.5, 2.5, 1.6, mats.getWolfRecipeTexture(), woodDarkMat);

    var dineTable = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.2), woodDarkMat);
    dineTable.position.set(-3.2, 1.0, 2.5);
    var runner = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.02, 0.65), carpetRedMat);
    runner.position.set(-3.2, 1.09, 2.5);
    var candleMid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.42, 8), brassMat);
    candleMid.position.set(-3.2, 1.28, 2.5);
    f3Group.add(dineTable, runner, candleMid);
    [[-1.6, -0.85], [1.6, -0.85], [-1.6, 0.85], [1.6, 0.85]].forEach(function (tl) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 6), woodDarkMat);
      leg.position.set(-3.2 + tl[0], 0.5, 2.5 + tl[1]);
      f3Group.add(leg);
    });
    [[-4.2, 1.05, 0, woodDarkMat], [-2.2, 1.05, 0, woodDarkMat], [-4.2, 3.95, Math.PI, woodDarkMat], [-2.2, 3.95, Math.PI, mats.makeStylized(0x52a8f2, { roughness: 0.78 })]].forEach(function (ch) {
      var cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.65), ch[3]);
      cSeat.position.set(ch[0], 0.58, ch[1]);
      var cBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.75, 0.1), ch[3]);
      cBack.position.set(ch[0], 0.96, ch[1] + (ch[2] === 0 ? -0.28 : 0.28));
      f3Group.add(cSeat, cBack);
    });
    [[-4.2, 1.9], [-2.2, 1.9], [-3.2, 3.1]].forEach(function (pl) {
      var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.04, 12), mats.makeStylized(0xffffff, { roughness: 0.35 }));
      plate.position.set(pl[0], 1.11, pl[1]);
      f3Group.add(plate);
    });

    // ------------------------------------------------------------------
    // 7. 狼堡 4F 内部：顶层发明机库（“移动狼堡”微缩机甲 + 羊村侦察望远镜）
    // ------------------------------------------------------------------
    var f4Light = QQG.LightPool.create(0xb896ff, 1.15, 24, 1.6);
    f4Light.position.set(-2.5, floorH * 3 + 4.8, 0);
    castle.add(f4Light);

    var f4Group = new THREE.Group();
    f4Group.position.set(0, floorH * 3, 0);
    castle.add(f4Group);
    addGothicChandelier(f4Group, -2.5, floorH - 0.35, 0, true, false);
    addFloorPlaque(f4Group, 5.6, 2.6, -8.86, 0, '4F 顶层发明机库', '移动狼堡机甲 · 羊村侦察台');

    // 顶部铁艺吊车横梁与吊钩 + 4 座紫晶能量柱环绕转盘
    var gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.34, 0.34), ironBlackMat);
    gantryBeam.position.set(-2.5, floorH - 0.45, 0);
    var craneHook = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 12, Math.PI * 1.4), brassMat);
    craneHook.position.set(-2.5, 4.85, 0);
    f4Group.add(gantryBeam, craneHook);

    // 中央转盘上的“移动狼堡”机械模型（第 169 集经典彩蛋）
    var mechBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.45, 16), metalDarkMat);
    mechBase.position.set(-2.5, 0.22, 0);
    f4Group.add(mechBase);
    for (var py = 0; py < 4; py++) {
      var pa = (py / 4) * Math.PI * 2 + Math.PI * 0.25;
      var pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.35, 8), ironBlackMat);
      pylon.position.set(-2.5 + Math.cos(pa) * 3.1, 0.68, Math.sin(pa) * 3.1);
      var orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), magicPurpleMat);
      orb.position.set(-2.5 + Math.cos(pa) * 3.1, 1.48, Math.sin(pa) * 3.1);
      f4Group.add(pylon, orb);
    }

    var mobileWolfCastle = new THREE.Group();
    mobileWolfCastle.position.set(-2.5, 1.45, 0);
    f4Group.add(mobileWolfCastle);

    var miniKeep = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 1.6), wolfStoneMat);
    miniKeep.position.y = 1.1;
    mobileWolfCastle.add(miniKeep);
    var miniRoof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.4, 8), wolfRoofMat);
    miniRoof.position.y = 2.85;
    mobileWolfCastle.add(miniRoof);
    // 4 条机械蜘蛛腿
    for (var ml = 0; ml < 4; ml++) {
      var ma = (ml / 4) * Math.PI * 2 + Math.PI * 0.25;
      var mLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.18), ironBlackMat);
      mLeg.position.set(Math.cos(ma) * 1.15, -0.25, Math.sin(ma) * 1.15);
      mLeg.rotation.z = Math.cos(ma) * 0.55;
      mLeg.rotation.x = -Math.sin(ma) * 0.55;
      mobileWolfCastle.add(mLeg);
    }

    // 4F 北侧：灰太狼工程绘图桌 + 羊村监控主控制台 + 零件工具货架
    var draftDesk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 1.4), woodDarkMat);
    draftDesk.position.set(-4.8, 0.52, -7.0);
    var draftSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.15), mats.makeStylized(0xffffff, { map: mats.getWolfPortraitTexture('blueprint'), roughness: 0.6 }));
    draftSheet.rotation.x = -Math.PI * 0.42;
    draftSheet.position.set(-4.8, 1.12, -7.0);
    f4Group.add(draftDesk, draftSheet);

    var survConsole = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 1.1), metalDarkMat);
    survConsole.position.set(0.2, 0.58, -7.2);
    var survScreen = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.1, 0.12), mats.makeStylized(0xffffff, { map: mats.getWolfConsoleTexture(), emissive: 0x3b1e66, emissiveIntensity: 0.5 }));
    survScreen.position.set(0.2, 1.72, -7.4);
    f4Group.add(survConsole, survScreen);

    var partRack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 2.6), ironBlackMat);
    partRack.position.set(-7.3, 1.4, -3.2);
    var bigGear = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), brassMat);
    bigGear.rotation.y = Math.PI * 0.5;
    bigGear.position.set(-6.75, 1.85, -3.7);
    var roboSheep = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), metalDarkMat);
    roboSheep.position.set(-7.2, 2.98, -2.6);
    f4Group.add(partRack, bigGear, roboSheep);
    [[0.8, 6.2, 0.55], [0.8, 7.45, 0.55], [0.8, 6.8, 1.65]].forEach(function (cr) {
      var crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), woodDarkMat);
      crate.position.set(cr[0], cr[2], cr[1]);
      f4Group.add(crate);
    });

    // 朝向西边羊村的巨型黄铜侦察望远镜（带蓝色反光镜片与观测圆凳）
    var scopeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.35, 1.6, 8), ironBlackMat);
    scopeStand.position.set(-6.6, 0.8, 4.6);
    f4Group.add(scopeStand);
    var scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.2, 12), brassMat);
    scopeTube.rotation.z = Math.PI * 0.48;
    scopeTube.position.set(-7.1, 1.7, 4.6);
    var scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12), mats.makeStylized(0x5ae2ff, { emissive: 0x24b8ff, emissiveIntensity: 0.7 }));
    scopeLens.rotation.z = Math.PI * 0.48;
    scopeLens.position.set(-8.15, 1.64, 4.6);
    var scopeStool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.65, 10), woodDarkMat);
    scopeStool.position.set(-5.4, 0.33, 4.6);
    f4Group.add(scopeTube, scopeLens, scopeStool);

    // 顶层天台瞭望望远镜彩蛋
    var roofScope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.35, 10), brassMat);
    roofScope.rotation.z = Math.PI * 0.45;
    roofScope.position.set(-6.8, floorH * 4 + 1.35, 0);
    var roofPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 1.25, 8), ironBlackMat);
    roofPost.position.set(-6.5, floorH * 4 + 0.62, 0);
    castle.add(roofScope, roofPost);

    // ------------------------------------------------------------------
    // 8. 每帧动态更新（火把跳动、大铁锅添柴猛沸、黑烟升腾、克隆机 & 移动狼堡旋转）
    // ------------------------------------------------------------------
    var cauldronBoostTimer = 0;
    var cloneBoostTimer = 0;
    function stokeCauldron() { cauldronBoostTimer = 6.5; }
    function overclockCloneMachine() { cloneBoostTimer = 6.0; }

    var wolfWinDayEmissive = new THREE.Color(0x160a24);
    var wolfWinNightEmissive = new THREE.Color(0xa84dff);

    function update(dt, elapsed, nightBlend) {
      var nb = typeof nightBlend === 'number' ? nightBlend : 0;
      if (cauldronBoostTimer > 0) cauldronBoostTimer = Math.max(0, cauldronBoostTimer - dt);
      if (cloneBoostTimer > 0) cloneBoostTimer = Math.max(0, cloneBoostTimer - dt);

      var fireMul = cauldronBoostTimer > 0 ? 1.55 : 1.0;
      for (var f = 0; f < animatedFlames.length; f++) {
        var fl = animatedFlames[f];
        var flick = (0.85 + Math.sin(elapsed * 11.5 + fl.phase) * 0.22 + Math.cos(elapsed * 17.0 + fl.phase) * 0.1) * fireMul;
        fl.mesh.scale.set(0.9 + flick * 0.15, flick, 0.9 + flick * 0.15);
      }

      var boilMul = cauldronBoostTimer > 0 ? 2.6 : 1.0;
      for (var b = 0; b < cauldronBubbles.length; b++) {
        var cb2 = cauldronBubbles[b];
        var bu = (cb2.phase + elapsed * 0.85 * boilMul) % 1.0;
        cb2.mesh.position.y = 2.8 + Math.sin(bu * Math.PI) * (cauldronBoostTimer > 0 ? 0.68 : 0.32);
        cb2.mesh.scale.setScalar((0.45 + Math.sin(bu * Math.PI) * 0.95) * (cauldronBoostTimer > 0 ? 1.45 : 1.0));
      }
      for (var s = 0; s < cauldronSteams.length; s++) {
        var cs2 = cauldronSteams[s];
        var su = (cs2.phase + elapsed * 0.32 * boilMul) % 1.0;
        cs2.mesh.position.set(Math.sin(su * 5 + s) * 0.5, 3.25 + su * (cauldronBoostTimer > 0 ? 4.4 : 2.8), Math.cos(su * 4 + s) * 0.5);
        cs2.mesh.scale.setScalar(0.5 + su * (cauldronBoostTimer > 0 ? 1.8 : 1.2));
      }

      for (var k = 0; k < castleSmokes.length; k++) {
        var sm2 = castleSmokes[k];
        var ku = (sm2.phase + elapsed * (cauldronBoostTimer > 0 ? 0.34 : 0.16)) % 1.0;
        sm2.mesh.position.set(8.4 + ku * 3.4, 31.4 + ku * 8.5, 10.2 + Math.sin(ku * 4 + k) * 0.9);
        sm2.mesh.scale.setScalar(0.65 + ku * 1.9);
      }

      var cloneMul = cloneBoostTimer > 0 ? 4.5 : 1.0;
      cloneRing.rotation.y += dt * 1.8 * cloneMul;
      cloneRing.rotation.x = Math.sin(elapsed * 1.3 * cloneMul) * (cloneBoostTimer > 0 ? 0.95 : 0.55);
      cloneCore.rotation.y -= dt * 2.6 * cloneMul;
      cloneCore.position.y = 2.1 + Math.sin(elapsed * 3.2 * cloneMul) * (cloneBoostTimer > 0 ? 0.45 : 0.22);
      mobileWolfCastle.rotation.y += dt * 0.55;
      hallLight.intensity = (cauldronBoostTimer > 0 ? 2.1 : 1.35) + Math.sin(elapsed * 8.0 * fireMul) * 0.22;

      // 雪夜魔鬼森林与狼堡外围动态光效（火把、紫光窗户、幽灵灯、毒雾沟）
      fireHaloMat.opacity = 0.22 + nb * 0.68;
      blueFireHaloMat.opacity = 0.24 + nb * 0.7;
      purpleHaloMat.opacity = 0.08 + nb * 0.72;
      ghostHaloMat.opacity = 0.18 + nb * 0.74;
      ghostCoreMat.emissiveIntensity = 0.6 + nb * 1.45;
      mushCapMat.emissiveIntensity = 0.45 + nb * 1.15;
      moatMistMat.emissiveIntensity = 0.45 + nb * 1.05;

      if (wolfWinPurpleMat.emissive) {
        wolfWinPurpleMat.emissive.copy(wolfWinDayEmissive).lerp(wolfWinNightEmissive, nb);
        wolfWinPurpleMat.emissiveIntensity = 0.12 + nb * 1.45;
      }
      wolfWinGoldMat.emissiveIntensity = 0.65 + nb * 1.1;

      for (var th = 0; th < torchHaloItems.length; th++) {
        var ti = torchHaloItems[th];
        var tf = (0.8 + nb * 0.55) * (0.92 + Math.sin(elapsed * 6.5 + ti.phase) * 0.08);
        var ts2 = ti.baseScale * tf;
        ti.sprite.scale.set(ts2, ts2, 1);
      }
      for (var gl = 0; gl < ghostLanterns.length; gl++) {
        var gItem = ghostLanterns[gl];
        gItem.pivot.rotation.z = Math.sin(elapsed * 1.7 + gItem.phase) * 0.12;
        gItem.pivot.rotation.x = Math.cos(elapsed * 1.3 + gItem.phase) * 0.06;
        var gSc = gItem.baseScale * (0.72 + nb * 0.62) * (0.93 + Math.sin(elapsed * 2.6 + gItem.phase) * 0.07);
        gItem.halo.scale.set(gSc, gSc, 1);
      }
      for (var nl = 0; nl < devilNightLights.length; nl++) {
        var dl = devilNightLights[nl];
        var flicker = dl.flicker ? (0.88 + Math.sin(elapsed * 8.5 + nl * 1.7) * 0.12) : (0.94 + Math.sin(elapsed * 2.2 + nl) * 0.06);
        dl.light.intensity = (dl.dayIntensity + nb * dl.nightBoost) * flicker;
      }
    }

    return {
      root: root,
      stokeCauldron: stokeCauldron,
      overclockCloneMachine: overclockCloneMachine,
      update: update
    };
  }

  QQG.WolfCastle = {
    build: buildWolfCastle
  };
})(window);
