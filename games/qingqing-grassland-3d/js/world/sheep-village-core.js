(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function buildSheepVillageCore(scene) {
    var col = QQG.Collision;
    var mats = QQG.Materials;

    var root = new THREE.Group();
    root.name = 'SheepVillageCore';
    scene.add(root);

    // 共享质感材质（全部带程序化表面纹理，告别纯色塑料感）
    var wallWhiteMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#faf6ec', 'rgba(130, 112, 86, 0.08)', false),
      roughness: 0.86
    });
    var wallCreamMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#f4e8cd', 'rgba(135, 102, 62, 0.10)', true),
      roughness: 0.86
    });
    var wallPinkMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#ffe8f1', 'rgba(210, 105, 148, 0.11)', false),
      roughness: 0.84
    });
    var wallYellowMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#fff2be', 'rgba(196, 138, 42, 0.11)', false),
      roughness: 0.84
    });
    var wallMintMat = mats.makeStylized(0xffffff, {
      map: mats.getPlasterTexture('#e6f9ec', 'rgba(78, 152, 108, 0.11)', true),
      roughness: 0.84
    });
    var woodWarmMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#b97e46', 'rgba(72, 36, 12, 0.24)'),
      roughness: 0.84
    });
    var woodDarkMat = mats.makeStylized(0xffffff, {
      map: mats.getWoodTexture('#784924', 'rgba(42, 18, 6, 0.28)'),
      roughness: 0.86
    });
    var brickMat = mats.makeStylized(0xffffff, {
      map: mats.getRoofTileTexture('#c66242', 'rgba(92, 32, 16, 0.36)'),
      roughness: 0.88
    });
    var stoneLightMat = mats.makeStylized(0xd9d4c7, { roughness: 0.9, flatShading: true });
    var stoneDarkMat = mats.makeStylized(0x9a978f, { roughness: 0.92, flatShading: true });
    var cobbleMat = mats.makeStylized(0xffffff, { map: mats.getCobbleTexture(), roughness: 0.92 });
    var redAwningMat = mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#e85a4f', '#fff9ee'), roughness: 0.78 });
    var blueAwningMat = mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#3fa0f0', '#ffffff'), roughness: 0.78 });
    var metalSilverMat = mats.makeStylized(0xcfd8e3, { roughness: 0.28, metalness: 0.84 });
    var ironDarkMat = mats.makeStylized(0x2c3440, { roughness: 0.45, metalness: 0.72 });
    var brassGoldMat = mats.makeStylized(0xe5b84b, { roughness: 0.34, metalness: 0.76 });
    var glassBlueMat = mats.makeStylized(0x88d8ff, { roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.48 });
    var windowWarmMat = mats.makeStylized(0x9ad8f5, { roughness: 0.18, metalness: 0.15 });
    var leafGreenMat = mats.makeStylized(0x4eb44f, { roughness: 0.82 });
    var leafBrightMat = mats.makeStylized(0x6fd45a, { roughness: 0.80 });
    var lampGlowMat = mats.makeStylized(0xfff1a8, { emissive: 0xffd262, emissiveIntensity: 0.95, roughness: 0.3 });
    var smokeMat = mats.makeStylized(0xf2f7fb, { roughness: 0.95, transparent: true, opacity: 0.68 });
    var coreGlowMat = mats.makeStylized(0x52f2c8, { emissive: 0x20d6a8, emissiveIntensity: 0.8, roughness: 0.25 });

    // 通用门前精致双柱木牌匾（带小雨檐）
    function createHouseSign(title, subtitle, bgHex, textHex, borderHex) {
      var sg = new THREE.Group();
      [-0.78, 0.78].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.75, 6), woodDarkMat);
        post.position.set(px, 0.87, 0);
        post.castShadow = true;
        sg.add(post);
      });
      var capRoof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.48), woodDarkMat);
      capRoof.position.set(0, 1.78, 0);
      sg.add(capRoof);

      var signMat = mats.makeStylized(0xffffff, {
        map: mats.makeSignTexture(title, subtitle, bgHex, textHex, borderHex),
        roughness: 0.68,
        unique: true
      });
      var board = new THREE.Mesh(
        new THREE.BoxGeometry(1.96, 0.88, 0.12),
        [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, signMat, signMat]
      );
      board.position.set(0, 1.24, 0);
      board.castShadow = true;
      sg.add(board);
      return sg;
    }

    // 通用带百叶窗框 + 窗台花箱的精致门窗组件
    function addDetailedWindow(parent, x, y, z, rotY, frameColor, flowerColor, isRound) {
      var wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.rotation.y = rotY || 0;
      parent.add(wg);
      var fMat = mats.makeStylized(frameColor || 0xffffff, { roughness: 0.76 });

      if (isRound) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.1, 8, 18), fMat);
        wg.add(ring);
        var glass = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), windowWarmMat);
        glass.position.z = 0.02;
        wg.add(glass);
        var c1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.08), wallWhiteMat);
        var c2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.18, 0.08), wallWhiteMat);
        c1.position.z = 0.04;
        c2.position.z = 0.04;
        wg.add(c1, c2);
      } else {
        var frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.32, 0.16), fMat);
        wg.add(frame);
        var pane = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.08, 0.18), windowWarmMat);
        wg.add(pane);
        var mv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.12, 0.21), wallWhiteMat);
        var mh = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.21), wallWhiteMat);
        wg.add(mv, mh);
        // 左右装饰小百叶窗扇
        [-0.86, 0.86].forEach(function (sx) {
          var shutter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.28, 0.1), fMat);
          shutter.position.set(sx, 0, 0.04);
          wg.add(shutter);
        });
      }

      // 窗台木花箱 + 盛开小花
      var box = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 0.34), woodWarmMat);
      box.position.set(0, -0.78, 0.16);
      wg.add(box);
      var flMat = mats.makeStylized(flowerColor || 0xff6b8b, { roughness: 0.7 });
      for (var fx = -0.48; fx <= 0.48; fx += 0.32) {
        var bush = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), leafGreenMat);
        bush.position.set(fx, -0.58, 0.18);
        wg.add(bush);
        var bloom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), flMat);
        bloom.position.set(fx, -0.44, 0.22);
        wg.add(bloom);
      }
    }

    // 通用庭院低矮木栅栏（环绕前院，正面留宽敞入口）
    function addYardFence(parent, halfW, frontZ, backZ, colorHex) {
      var fenceMat = mats.makeStylized(colorHex || 0xffffff, { roughness: 0.8 });
      var posts = [];
      for (var fx = -halfW; fx <= -1.9; fx += 0.85) posts.push([fx, frontZ]);
      for (var fx2 = 1.9; fx2 <= halfW; fx2 += 0.85) posts.push([fx2, frontZ]);
      for (var fz = frontZ - 0.85; fz >= backZ; fz -= 0.85) {
        posts.push([-halfW, fz]);
        posts.push([halfW, fz]);
      }
      var pGeo = new THREE.BoxGeometry(0.14, 0.88, 0.08);
      posts.forEach(function (p) {
        var m = new THREE.Mesh(pGeo, fenceMat);
        m.position.set(p[0], 0.44, p[1]);
        parent.add(m);
      });
      // 横向连接木条
      var sideLen = frontZ - backZ;
      [-halfW, halfW].forEach(function (sx) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, sideLen), fenceMat);
        rail.position.set(sx, 0.62, (frontZ + backZ) * 0.5);
        parent.add(rail);
      });
      var segW = halfW - 1.9;
      if (segW > 0.4) {
        [-(1.9 + segW * 0.5), (1.9 + segW * 0.5)].forEach(function (cx) {
          var fRail = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.1, 0.08), fenceMat);
          fRail.position.set(cx, 0.62, frontZ);
          parent.add(fRail);
        });
      }
    }

    // 通用庭院信箱
    function addMailbox(parent, x, z, colorHex) {
      var mg = new THREE.Group();
      mg.position.set(x, 0, z);
      parent.add(mg);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.05, 6), woodDarkMat);
      post.position.y = 0.52;
      mg.add(post);
      var box = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.56, 10, 1, false, 0, Math.PI),
        mats.makeStylized(colorHex || 0x3ea6f5, { roughness: 0.6 })
      );
      box.rotation.x = Math.PI * 0.5;
      box.rotation.z = Math.PI * 0.5;
      box.position.y = 1.05;
      mg.add(box);
      var flag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.08), mats.makeStylized(0xff4d4f, { roughness: 0.6 }));
      flag.position.set(0.24, 1.15, 0.1);
      mg.add(flag);
    }

    // ------------------------------------------------------------------
    // 1. 羊村中央庆典广场（-62, 4）+ 软绵绵雕像 + 彩色庆典彩旗 + 羊村公告栏
    // ------------------------------------------------------------------
    var plX = -62;
    var plZ = 4;
    var plY = col.getTerrainHeight(plX, plZ);
    var plazaGroup = new THREE.Group();
    plazaGroup.position.set(plX, plY, plZ);
    root.add(plazaGroup);

    var plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 11.1, 0.16, 40), cobbleMat);
    plazaDisc.position.y = 0.02;
    plazaDisc.receiveShadow = true;
    plazaGroup.add(plazaDisc);

    var mosaicMat = mats.makeStylized(0xd9b87c, { roughness: 0.88 });
    var plazaInnerRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.15, 36), mosaicMat);
    plazaInnerRing.rotation.x = -Math.PI * 0.5;
    plazaInnerRing.position.y = 0.11;
    plazaGroup.add(plazaInnerRing);

    // 8 条放射状金石拼花辐条（连接中心花环与广场外沿）
    for (var spk = 0; spk < 8; spk++) {
      var spkA = (spk / 8) * Math.PI * 2;
      var spoke = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.03, 0.32), mosaicMat);
      spoke.position.set(Math.cos(spkA) * 7.85, 0.105, Math.sin(spkA) * 7.85);
      spoke.rotation.y = -spkA;
      plazaGroup.add(spoke);
    }

    var plazaRim = new THREE.Mesh(new THREE.TorusGeometry(10.85, 0.2, 8, 44), stoneLightMat);
    plazaRim.rotation.x = Math.PI * 0.5;
    plazaRim.position.y = 0.12;
    plazaGroup.add(plazaRim);

    // 共享暖光光晕材质与精灵列表（覆盖雕像石灯、彩旗顶灯与村内路灯）
    var haloMat = new THREE.SpriteMaterial({
      map: mats.getLanternHaloTexture(),
      color: 0xffd280,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var lampHaloSprites = [];

    // 软绵绵先祖纪念雕像（带环形花坛围栏、四角带帽石灯笼、披肩细节与暖光源）
    var statueGroup = new THREE.Group();
    plazaGroup.add(statueGroup);

    var soilMat = mats.makeStylized(0x5c3e26, { roughness: 0.96 });
    var baseFlowerColors = [0xff6b8b, 0xffd447, 0x6ec6ff, 0xff8a4c, 0xc97bff];
    var statueFlowerCurb = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.2, 8, 36), stoneLightMat);
    statueFlowerCurb.rotation.x = Math.PI * 0.5;
    statueFlowerCurb.position.y = 0.22;
    statueGroup.add(statueFlowerCurb);
    var statueSoilBed = new THREE.Mesh(new THREE.CylinderGeometry(3.42, 3.48, 0.22, 28), soilMat);
    statueSoilBed.position.y = 0.12;
    statueGroup.add(statueSoilBed);

    for (var sf = 0; sf < 20; sf++) {
      var sfa = (sf / 20) * Math.PI * 2;
      var sfr = 3.16 + (sf % 2) * 0.14;
      var sfx = Math.cos(sfa) * sfr;
      var sfz = Math.sin(sfa) * sfr;
      var sBush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28 + (sf % 3) * 0.05, 0),
        sf % 2 === 0 ? leafGreenMat : leafBrightMat
      );
      sBush.position.set(sfx, 0.34, sfz);
      statueGroup.add(sBush);
      var sBloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 6),
        mats.makeStylized(baseFlowerColors[sf % baseFlowerColors.length], { roughness: 0.65 })
      );
      sBloom.position.set(sfx, 0.54 + (sf % 2) * 0.06, sfz);
      statueGroup.add(sBloom);
    }

    var base1 = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.15, 0.45, 8), stoneLightMat);
    base1.position.y = 0.24;
    base1.receiveShadow = true;
    statueGroup.add(base1);
    var base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 1.2, 8), stoneLightMat);
    base2.position.y = 1.06;
    base2.castShadow = true;
    statueGroup.add(base2);

    // 基座二层绿叶花环装饰
    var garlandRing = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.09, 6, 28), leafGreenMat);
    garlandRing.rotation.x = Math.PI * 0.5;
    garlandRing.position.y = 1.56;
    statueGroup.add(garlandRing);
    for (var gf = 0; gf < 12; gf++) {
      var gfa = (gf / 12) * Math.PI * 2;
      var gBlossom = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 6, 6),
        mats.makeStylized(baseFlowerColors[gf % baseFlowerColors.length], { roughness: 0.65 })
      );
      gBlossom.position.set(Math.cos(gfa) * 2.08, 1.58, Math.sin(gfa) * 2.08);
      statueGroup.add(gBlossom);
    }

    // 基座四角带石帽小石灯 + 柔光光晕
    for (var sl = 0; sl < 4; sl++) {
      var sla = (sl / 4) * Math.PI * 2 + Math.PI * 0.25;
      var slx = Math.cos(sla) * 2.45;
      var slz = Math.sin(sla) * 2.45;
      var lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.85, 6), stoneDarkMat);
      lPost.position.set(slx, 0.85, slz);
      statueGroup.add(lPost);
      var lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lampGlowMat);
      lOrb.position.set(slx, 1.38, slz);
      statueGroup.add(lOrb);
      var lCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 6), stoneDarkMat);
      lCap.position.set(slx, 1.62, slz);
      statueGroup.add(lCap);
      var slHalo = new THREE.Sprite(haloMat);
      slHalo.position.set(slx, 1.38, slz);
      slHalo.scale.set(1.25, 1.25, 1);
      statueGroup.add(slHalo);
      lampHaloSprites.push({ sprite: slHalo, baseScale: 1.25 });
    }

    var statueMat = mats.makeStylized(0xeee9dc, { roughness: 0.68, metalness: 0.08 });
    var statueTrimMat = mats.makeStylized(0xdad2bf, { roughness: 0.72, metalness: 0.06 });
    var elderBody = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 1.06, 2.2, 14), statueMat);
    elderBody.position.y = 2.7;
    elderBody.castShadow = true;
    statueGroup.add(elderBody);
    // 先祖石雕披肩与肩褶
    var elderCloak = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.16, 1.55, 14, 1, false, Math.PI * 0.25, Math.PI * 1.5), statueTrimMat);
    elderCloak.position.set(-0.04, 2.86, 0);
    elderCloak.castShadow = true;
    statueGroup.add(elderCloak);
    var elderShawl = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.16, 8, 18), statueTrimMat);
    elderShawl.rotation.x = Math.PI * 0.5;
    elderShawl.position.set(0.02, 3.68, 0);
    statueGroup.add(elderShawl);

    var elderHead = new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 12), statueMat);
    elderHead.position.set(0.16, 4.2, 0);
    elderHead.castShadow = true;
    statueGroup.add(elderHead);
    var elderWool = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), statueMat);
    elderWool.position.set(0.05, 4.78, 0);
    statueGroup.add(elderWool);
    var beard = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.4, 8), statueMat);
    beard.rotation.x = Math.PI;
    beard.rotation.z = -0.18;
    beard.position.set(0.64, 3.38, 0);
    statueGroup.add(beard);

    // 慈祥弯眉与垂耳
    [-1, 1].forEach(function (side) {
      var ear = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), statueTrimMat);
      ear.scale.set(0.75, 1.35, 0.65);
      ear.position.set(0.14, 4.16, side * 0.72);
      ear.rotation.x = side * 0.28;
      statueGroup.add(ear);
      var brow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 6, 10, Math.PI), statueTrimMat);
      brow.position.set(0.78, 4.34, side * 0.22);
      brow.rotation.y = Math.PI * 0.5;
      statueGroup.add(brow);

      var hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, 4.46, side * 0.45),
        new THREE.Vector3(-0.15, 4.88, side * 0.94),
        new THREE.Vector3(0.24, 4.38, side * 1.08),
        new THREE.Vector3(0.46, 4.18, side * 0.78)
      ]);
      statueGroup.add(new THREE.Mesh(new THREE.TubeGeometry(hCurve, 12, 0.14, 6, false), statueMat));
    });
    var staff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.3, 8), brassGoldMat);
    staff.position.set(0.68, 3.2, 0.74);
    statueGroup.add(staff);
    var staffOrb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), lampGlowMat);
    staffOrb.position.set(0.68, 4.92, 0.74);
    statueGroup.add(staffOrb);
    var staffHalo = new THREE.Sprite(haloMat);
    staffHalo.position.set(0.68, 4.92, 0.74);
    staffHalo.scale.set(1.3, 1.3, 1);
    statueGroup.add(staffHalo);
    lampHaloSprites.push({ sprite: staffHalo, baseScale: 1.3 });

    // 先祖雕像核心暖光源（夜间自动提亮照耀广场）
    var statueLight = QQG.LightPool.create(0xffcb78, 0.35, 18, 1.65);
    statueLight.position.set(0.4, 3.8, 0.3);
    statueGroup.add(statueLight);

    var statuePlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.65, 1.75),
      [
        mats.makeStylized(0xffffff, {
          map: mats.makeSignTexture('羊村先祖 · 软绵绵', '羊村建村纪念广场', '#f4d98c', '#4a250a', '#9c6b24'),
          roughness: 0.55,
          unique: true
        }),
        stoneDarkMat, stoneDarkMat, stoneDarkMat, stoneDarkMat, stoneDarkMat
      ]
    );
    statuePlaque.position.set(2.05, 1.05, 0);
    statueGroup.add(statuePlaque);
    col.addCylinder(plX, plZ, 3.6, plY - 0.5, plY + 5.5, 'plaza_statue');

    // 广场四周 4 张休闲长椅 + 4 座石砌阶梯花坛地灯 + 4 组庆典彩旗立柱与空中彩旗暖灯串
    var buntingColors = [0xff5a5f, 0xffd447, 0x3ea6f5, 0x6fd45a, 0xff7eb3];
    var buntingPosts = [];
    for (var bi = 0; bi < 4; bi++) {
      var ba = (bi / 4) * Math.PI * 2 + Math.PI * 0.25;
      var bx = Math.cos(ba) * 8.4;
      var bz = Math.sin(ba) * 8.4;
      var bench = new THREE.Group();
      bench.position.set(bx, 0.1, bz);
      bench.rotation.y = -ba + Math.PI * 0.5;
      plazaGroup.add(bench);

      var seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.64), woodWarmMat);
      seat.position.y = 0.52;
      seat.castShadow = true;
      bench.add(seat);
      var back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.54, 0.12), woodWarmMat);
      back.position.set(0, 0.88, -0.26);
      bench.add(back);
      [-1.0, 1.0].forEach(function (lx) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.58), ironDarkMat);
        leg.position.set(lx, 0.26, 0);
        bench.add(leg);
      });
      col.addCylinder(plX + bx, plZ + bz, 1.15, plY - 0.5, plY + 1.4, 'plaza_bench');

      // 外圈石砌圆坛花圃（石边 + 沃土 + 多簇灌木 + 5 朵彩花 + 庭院矮灯柱）
      var fbx = Math.cos(ba) * 10.35;
      var fbz = Math.sin(ba) * 10.35;
      var planterCurb = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.24, 0.36, 12), stoneLightMat);
      planterCurb.position.set(fbx, 0.2, fbz);
      plazaGroup.add(planterCurb);
      var planterSoil = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.0, 0.38, 12), soilMat);
      planterSoil.position.set(fbx, 0.22, fbz);
      plazaGroup.add(planterSoil);
      var bushMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), leafGreenMat);
      bushMain.position.set(fbx, 0.68, fbz);
      plazaGroup.add(bushMain);
      for (var fi2 = 0; fi2 < 5; fi2++) {
        var fa2 = (fi2 / 5) * Math.PI * 2 + bi * 0.4;
        var fx2 = fbx + Math.cos(fa2) * 0.54;
        var fz2 = fbz + Math.sin(fa2) * 0.54;
        var subBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), leafBrightMat);
        subBush.position.set(fx2, 0.54, fz2);
        plazaGroup.add(subBush);
        var fl2 = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 6, 6),
          mats.makeStylized(buntingColors[(bi + fi2) % buntingColors.length], { roughness: 0.65 })
        );
        fl2.position.set(fx2, 0.82 + (fi2 % 2) * 0.1, fz2);
        plazaGroup.add(fl2);
      }
      var topFl = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 6, 6),
        mats.makeStylized(buntingColors[bi], { roughness: 0.62 })
      );
      topFl.position.set(fbx, 1.24, fbz);
      plazaGroup.add(topFl);
      col.addCylinder(plX + fbx, plZ + fbz, 1.24, plY - 0.5, plY + 1.5, 'plaza_planter');

      // 花坛旁发光庭院小地灯
      var bolA = ba + 0.16;
      var bolX = Math.cos(bolA) * 9.55;
      var bolZ = Math.sin(bolA) * 9.55;
      var bolPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.68, 6), ironDarkMat);
      bolPost.position.set(bolX, 0.42, bolZ);
      plazaGroup.add(bolPost);
      var bolBulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lampGlowMat);
      bolBulb.position.set(bolX, 0.82, bolZ);
      plazaGroup.add(bolBulb);
      var bolCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), ironDarkMat);
      bolCap.position.set(bolX, 0.96, bolZ);
      plazaGroup.add(bolCap);

      // 庆典彩旗杆（每根高 4.4m + 顶端暖光球灯与光晕）
      var pa = (bi / 4) * Math.PI * 2 + 0.1;
      var px = Math.cos(pa) * 10.1;
      var pz = Math.sin(pa) * 10.1;
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 6), woodDarkMat);
      pole.position.set(px, 2.2, pz);
      plazaGroup.add(pole);
      col.addCylinder(plX + px, plZ + pz, 0.24, plY - 0.5, plY + 4.6, 'plaza_pole');
      var poleLantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lampGlowMat);
      poleLantern.position.set(px, 4.48, pz);
      plazaGroup.add(poleLantern);
      var poleCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), brassGoldMat);
      poleCap.position.set(px, 4.68, pz);
      plazaGroup.add(poleCap);
      var poleHalo = new THREE.Sprite(haloMat);
      poleHalo.position.set(px, 4.48, pz);
      poleHalo.scale.set(1.55, 1.55, 1);
      plazaGroup.add(poleHalo);
      lampHaloSprites.push({ sprite: poleHalo, baseScale: 1.55 });
      buntingPosts.push(new THREE.Vector3(px, 4.25, pz));
    }

    // 广场高空 4 条下垂庆典三角彩旗绳 + 穿插发光暖色小灯串
    for (var bg = 0; bg < 4; bg++) {
      var pA = buntingPosts[bg];
      var pB = buntingPosts[(bg + 1) % 4];
      var pM = pA.clone().lerp(pB, 0.5);
      pM.y -= 1.05;
      var curve = new THREE.CatmullRomCurve3([pA, pM, pB]);
      plazaGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.025, 4, false), woodDarkMat));
      for (var fi = 1; fi <= 9; fi++) {
        var fp = curve.getPoint(fi / 10);
        var flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.44, 3),
          mats.makeStylized(buntingColors[(bg + fi) % buntingColors.length], { roughness: 0.72 })
        );
        flag.rotation.x = Math.PI;
        flag.position.set(fp.x, fp.y - 0.22, fp.z);
        plazaGroup.add(flag);

        // 彩旗间穿插暖光节日小灯泡
        if (fi < 9) {
          var lp = curve.getPoint((fi + 0.5) / 10);
          var fairyBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), lampGlowMat);
          fairyBulb.position.set(lp.x, lp.y - 0.06, lp.z);
          plazaGroup.add(fairyBulb);
        }
      }
    }

    // 广场东口木质多向路牌（-51, 2.5）+ 羊村木质公告栏（-55, -5.5）
    var signPostGroup = new THREE.Group();
    var spY = col.getTerrainHeight(-51, 2.5);
    signPostGroup.position.set(-51, spY, 2.5);
    root.add(signPostGroup);

    var mainPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.2, 8), woodDarkMat);
    mainPost.position.y = 1.6;
    mainPost.castShadow = true;
    signPostGroup.add(mainPost);

    [
      { y: 2.8, rotY: 0.4, text: '↑ 大肥羊学校', bg: '#f6d488' },
      { y: 2.34, rotY: -1.2, text: '→ 村长实验室', bg: '#c9f0ff' },
      { y: 1.88, rotY: -2.2, text: '↓ 小羊特色住宅', bg: '#ffd2e4' },
      { y: 1.42, rotY: 1.6, text: '← 羊村食堂', bg: '#ffe0a8' }
    ].forEach(function (ar) {
      var armMat = mats.makeStylized(0xffffff, {
        map: mats.makeSignTexture(ar.text, '', ar.bg, '#42200a', '#7c481c'),
        roughness: 0.72,
        unique: true
      });
      var arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.36, 0.08), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, armMat, armMat]);
      arm.position.set(Math.cos(ar.rotY) * 0.58, ar.y, -Math.sin(ar.rotY) * 0.58);
      arm.rotation.y = ar.rotY;
      arm.castShadow = true;
      signPostGroup.add(arm);
    });
    col.addCylinder(-51, 2.5, 0.45, spY - 0.5, spY + 3.2, 'village_signpost');

    // 羊村公告栏（带雨棚与彩色便签纸）
    var nbGroup = new THREE.Group();
    var nbY = col.getTerrainHeight(-54.5, -5.5);
    nbGroup.position.set(-54.5, nbY, -5.5);
    nbGroup.rotation.y = -0.65;
    root.add(nbGroup);
    [-1.25, 1.25].forEach(function (nx) {
      var np = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), woodDarkMat);
      np.position.set(nx, 1.3, 0);
      np.castShadow = true;
      nbGroup.add(np);
    });
    var nbMat = mats.makeStylized(0xffffff, { map: mats.getNoticeBoardTexture(), roughness: 0.72, unique: true });
    var nbBoard = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.55, 0.14), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, nbMat, woodWarmMat]);
    nbBoard.position.set(0, 1.65, 0);
    nbBoard.castShadow = true;
    nbGroup.add(nbBoard);
    var nbRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 0.82), brickMat);
    nbRoof.position.set(0, 2.62, 0.06);
    nbRoof.rotation.x = 0.2;
    nbGroup.add(nbRoof);
    col.addBox(-56.0, -53.0, nbY - 0.5, nbY + 2.8, -6.5, -4.5, 'notice_board');

    // ------------------------------------------------------------------
    // 2. 村内风车（-45, -18，带木质观景环廊、格子布帆与粮袋木推车）
    // ------------------------------------------------------------------
    var wmX = -45;
    var wmZ = -18;
    var wmY = col.getTerrainHeight(wmX, wmZ);
    var wmGroup = new THREE.Group();
    wmGroup.position.set(wmX, wmY, wmZ);
    wmGroup.rotation.y = -0.55;
    root.add(wmGroup);

    var wmBase = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.2, 1.6, 12), stoneLightMat);
    wmBase.position.y = 0.8;
    wmBase.receiveShadow = true;
    wmGroup.add(wmBase);

    var wmTower = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.68, 7.2, 12), wallCreamMat);
    wmTower.position.y = 5.0;
    wmTower.castShadow = true;
    wmTower.receiveShadow = true;
    wmGroup.add(wmTower);

    // 环绕木观景平台与护栏
    var wmDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.24, 12), woodWarmMat);
    wmDeck.position.y = 4.2;
    wmGroup.add(wmDeck);
    var wmRail = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.07, 6, 18), woodDarkMat);
    wmRail.rotation.x = Math.PI * 0.5;
    wmRail.position.y = 5.05;
    wmGroup.add(wmRail);
    for (var wp = 0; wp < 12; wp++) {
      var wa = (wp / 12) * Math.PI * 2;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), woodDarkMat);
      post.position.set(Math.cos(wa) * 2.9, 4.62, Math.sin(wa) * 2.9);
      wmGroup.add(post);
    }

    var wmRoof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 2.75, 12), brickMat);
    wmRoof.position.y = 9.85;
    wmRoof.castShadow = true;
    wmGroup.add(wmRoof);

    var wmDoor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.24), woodDarkMat);
    wmDoor.position.set(0, 1.38, 2.85);
    wmGroup.add(wmDoor);
    addDetailedWindow(wmGroup, 0, 6.25, 2.08, 0, 0x7c4c26, 0xffd447, true);

    // 塔脚装饰：草料麻袋与木推车
    for (var sk = 0; sk < 3; sk++) {
      var sack = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mats.makeStylized(0xdcc28c, { roughness: 0.92 }));
      sack.scale.set(1.0, 1.25, 0.85);
      sack.position.set(2.85 + sk * 0.55, 0.45 + (sk === 2 ? 0.55 : 0), 1.9 - sk * 0.25);
      wmGroup.add(sack);
    }

    // 旋转格子布帆叶片
    var wmRotor = new THREE.Group();
    wmRotor.position.set(0, 7.65, 2.22);
    wmGroup.add(wmRotor);

    var wmHub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.75, 10), woodDarkMat);
    wmHub.rotation.x = Math.PI * 0.5;
    wmRotor.add(wmHub);

    var sailMat = mats.makeStylized(0xfff6dc, { roughness: 0.82, side: THREE.DoubleSide });
    for (var b = 0; b < 4; b++) {
      var bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI) * 0.5;
      wmRotor.add(bladePivot);

      var spar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.75, 0.15), woodDarkMat);
      spar.position.y = 2.38;
      spar.castShadow = true;
      bladePivot.add(spar);

      var sail = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 3.7), sailMat);
      sail.position.set(0.6, 2.6, 0.04);
      sail.rotation.y = 0.18;
      bladePivot.add(sail);

      // 木格子横档
      for (var ry = 1.1; ry <= 4.3; ry += 0.8) {
        var slat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.08), woodDarkMat);
        slat.position.set(0.6, ry, 0.05);
        bladePivot.add(slat);
      }
    }
    col.addCylinder(wmX, wmZ, 3.25, wmY - 0.5, wmY + 11.2, 'village_windmill');

    // ------------------------------------------------------------------
    // 3. 慢羊羊村长实验室（-47, 22，v1.3.0 全可步入：银白网格地砖 + 双荧光绿培养舱 + 多屏蓝光主控台 + 化学长桌 + 玻璃穹顶）
    // ------------------------------------------------------------------
    var labX = -47;
    var labZ = 22;
    var labY = col.getTerrainHeight(labX, labZ);
    var labRot = -Math.PI * 0.72;
    var labGroup = new THREE.Group();
    labGroup.position.set(labX, labY, labZ);
    labGroup.rotation.y = labRot;
    root.add(labGroup);

    var labR = 5.65;
    var labDoorGap = 0.265; // 正面 +Z 留出约 2.96m 宽大门洞

    // 外部卵石基座 + 室内银白淡紫科幻网格地板 + 门口三级踏步
    var labPad = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.9, 0.16, 30), cobbleMat);
    labPad.position.y = 0.04;
    labPad.receiveShadow = true;
    labGroup.add(labPad);

    var labFloorMat = mats.makeStylized(0xffffff, { map: mats.getLabGridFloorTexture(), roughness: 0.45, metalness: 0.15 });
    var labFloor = new THREE.Mesh(new THREE.CylinderGeometry(labR - 0.08, labR - 0.08, 0.24, 28), labFloorMat);
    labFloor.position.y = 0.16;
    labFloor.receiveShadow = true;
    labGroup.add(labFloor);

    // 中空双层圆柱墙体（外奶油白 + 内淡紫科幻装甲壁 + 垂直金属肋条）
    var labWallOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(labR, labR + 0.16, 5.2, 28, 1, true, labDoorGap, Math.PI * 2 - labDoorGap * 2),
      wallCreamMat
    );
    labWallOuter.position.y = 2.68;
    labWallOuter.castShadow = true;
    labWallOuter.receiveShadow = true;
    labGroup.add(labWallOuter);

    var labInnerMat = mats.makeStylized(0xdce2f4, { roughness: 0.52, metalness: 0.12, side: THREE.BackSide });
    var labWallInner = new THREE.Mesh(
      new THREE.CylinderGeometry(labR - 0.34, labR - 0.3, 5.2, 28, 1, true, labDoorGap, Math.PI * 2 - labDoorGap * 2),
      labInnerMat
    );
    labWallInner.position.y = 2.68;
    labWallInner.receiveShadow = true;
    labGroup.add(labWallInner);

    // 室内金属墙面装饰立柱与顶部环梁
    for (var ir = 0; ir < 8; ir++) {
      var ia = labDoorGap + 0.35 + (ir / 7) * (Math.PI * 2 - labDoorGap * 2 - 0.7);
      var iPillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.1, 0.24), metalSilverMat);
      iPillar.position.set(Math.sin(ia) * (labR - 0.42), 2.68, Math.cos(ia) * (labR - 0.42));
      iPillar.rotation.y = ia;
      labGroup.add(iPillar);
    }

    // 门洞两侧厚实门框柱 + 门楣横梁 + 向两侧滑开的蓝银科幻自动门扇
    [-1.48, 1.48].forEach(function (jx) {
      var jamb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 5.2, 0.68), metalSilverMat);
      jamb.position.set(jx, 2.68, labR - 0.16);
      labGroup.add(jamb);
    });
    var labHeader = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.64), metalSilverMat);
    labHeader.position.set(0, 4.28, labR - 0.16);
    labGroup.add(labHeader);

    var slideDoorMat = mats.makeStylized(0x3a94c4, { roughness: 0.36, metalness: 0.48 });
    [-1.78, 1.78].forEach(function (dx) {
      var sLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.0, 0.16), slideDoorMat);
      sLeaf.position.set(dx, 1.78, labR - 0.02);
      labGroup.add(sLeaf);
    });

    // 门前三级平滑金属踏步 + 双侧铜质特斯拉线圈柱
    for (var lst = 0; lst < 2; lst++) {
      var lStep = new THREE.Mesh(new THREE.BoxGeometry(3.5 + lst * 0.4, 0.14, 0.75), stoneDarkMat);
      lStep.position.set(0, 0.1 + (1 - lst) * 0.11, labR + 0.38 + lst * 0.55);
      lStep.receiveShadow = true;
      labGroup.add(lStep);
    }
    [-2.25, 2.25].forEach(function (tx) {
      var tc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.3, 8), brassGoldMat);
      tc.position.set(tx, 1.2, labR + 0.55);
      labGroup.add(tc);
      var tOrb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), coreGlowMat);
      tOrb.position.set(tx, 2.48, labR + 0.55);
      labGroup.add(tOrb);
    });

    // 侧翼副实验舱（外移避开中空内墙，不穿模）
    var annex = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 3.6, 16), wallWhiteMat);
    annex.position.set(-6.35, 1.85, -1.2);
    annex.castShadow = true;
    labGroup.add(annex);
    var annexCap = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), metalSilverMat);
    annexCap.position.set(-6.35, 3.65, -1.2);
    labGroup.add(annexCap);
    var annexWx = labX + (-6.35) * Math.cos(labRot) + (-1.2) * Math.sin(labRot);
    var annexWz = labZ - (-6.35) * Math.sin(labRot) + (-1.2) * Math.cos(labRot);
    col.addCylinder(annexWx, annexWz, 2.3, labY - 0.5, labY + 5.8, 'slowy_lab_annex');

    // 顶部金属环箍 + 透明双面蓝玻璃穹顶（进屋抬头可见天空与飘雪）+ 6 根弧形金属穹顶肋骨
    var labRing = new THREE.Mesh(new THREE.TorusGeometry(labR, 0.26, 10, 30), metalSilverMat);
    labRing.rotation.x = Math.PI * 0.5;
    labRing.position.y = 5.26;
    labGroup.add(labRing);

    var labDomeMat = mats.makeStylized(0x9be2ff, {
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    });
    var labDome = new THREE.Mesh(
      new THREE.SphereGeometry(labR - 0.12, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      labDomeMat
    );
    labDome.position.y = 5.26;
    labGroup.add(labDome);

    for (var rib = 0; rib < 6; rib++) {
      var ribMesh = new THREE.Mesh(new THREE.TorusGeometry(labR - 0.08, 0.09, 6, 22, Math.PI), metalSilverMat);
      ribMesh.rotation.y = (rib / 6) * Math.PI;
      ribMesh.position.y = 5.26;
      labGroup.add(ribMesh);
    }

    // --- 室内原版慢羊羊实验室精细内饰 ---
    // 1) 两座巨型发光荧光绿生物培养舱（内置悬浮奇异标本、动态气泡与弯折银管）
    var bioGreenMat = mats.makeStylized(0x7eff5c, {
      emissive: 0x39e628,
      emissiveIntensity: 0.58,
      roughness: 0.18,
      transparent: true,
      opacity: 0.72
    });
    var tankCapMat = mats.makeStylized(0x6e759c, { roughness: 0.5, metalness: 0.42 });
    var labBubbles = [];
    [[-3.05, -1.65, 0.92, 3.65], [3.05, -1.65, 0.82, 3.35]].forEach(function (tk, tIdx) {
      var tankBase = new THREE.Mesh(new THREE.CylinderGeometry(tk[2] * 1.12, tk[2] * 1.18, 0.36, 16), tankCapMat);
      tankBase.position.set(tk[0], 0.46, tk[1]);
      labGroup.add(tankBase);
      var tankGlass = new THREE.Mesh(new THREE.CylinderGeometry(tk[2], tk[2], tk[3], 16), bioGreenMat);
      tankGlass.position.set(tk[0], 0.64 + tk[3] * 0.5, tk[1]);
      labGroup.add(tankGlass);
      var tankTop = new THREE.Mesh(new THREE.CylinderGeometry(tk[2] * 1.1, tk[2] * 1.1, 0.32, 16), tankCapMat);
      tankTop.position.set(tk[0], 0.64 + tk[3] + 0.16, tk[1]);
      labGroup.add(tankTop);

      // 培养液内的悬浮奇异植物/外星标本轮廓
      var specMat = mats.makeStylized(tIdx === 0 ? 0x1e6b3a : 0x3f8f48, { roughness: 0.65 });
      var specimen = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), specMat);
      specimen.scale.set(0.85, 1.45, 0.85);
      specimen.position.set(tk[0], 0.64 + tk[3] * 0.48, tk[1]);
      labGroup.add(specimen);
      for (var bb = 0; bb < 4; bb++) {
        var bOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.08 + (bb % 2) * 0.04, 6, 6),
          mats.makeStylized(0xd8ffca, { emissive: 0x9eff7a, emissiveIntensity: 0.7 })
        );
        var bx = tk[0] + Math.cos(bb * 1.6) * (tk[2] * 0.45);
        var bz = tk[1] + Math.sin(bb * 1.6) * (tk[2] * 0.45);
        bOrb.position.set(bx, 1.0 + bb * 0.7, bz);
        labGroup.add(bOrb);
        labBubbles.push({ mesh: bOrb, baseX: bx, baseZ: bz, minY: 0.85, maxY: 0.5 + tk[3], phase: (bb / 4) + tIdx * 0.35 });
      }

      // 罐顶弯折金属排气管通向穹顶环
      var zigCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tk[0], 0.96 + tk[3], tk[1]),
        new THREE.Vector3(tk[0] + (tIdx === 0 ? -0.45 : 0.45), 1.45 + tk[3], tk[1] - 0.2),
        new THREE.Vector3(tk[0] + (tIdx === 0 ? -1.1 : 1.1), 5.2, tk[1] - 0.5)
      ]);
      labGroup.add(new THREE.Mesh(new THREE.TubeGeometry(zigCurve, 10, 0.13, 6, false), metalSilverMat));
    });

    // 2) 后墙原版多屏蓝色科研主控台 + 斜面键盘操作桌 + 彩色指示灯 + 村长旋转实验凳
    var consoleGroup = new THREE.Group();
    consoleGroup.position.set(0, 0.28, -3.55);
    labGroup.add(consoleGroup);

    var consoleBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.65, 0.78), mats.makeStylized(0xa8b2d1, { roughness: 0.48 }));
    consoleBody.position.set(0, 1.32, -0.35);
    consoleGroup.add(consoleBody);
    var consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 1.15), metalSilverMat);
    consoleDesk.position.set(0, 0.92, 0.38);
    consoleGroup.add(consoleDesk);
    var keyboard = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.48), mats.makeStylized(0x3c4358, { roughness: 0.6 }));
    keyboard.position.set(0, 1.02, 0.45);
    keyboard.rotation.x = 0.12;
    consoleGroup.add(keyboard);
    [[-1.35, 0xff5a5f], [-1.05, 0xffd447], [1.05, 0x52f2c8], [1.35, 0x52a8ff]].forEach(function (bt) {
      var btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8), mats.makeStylized(bt[1], { emissive: bt[1], emissiveIntensity: 0.7 }));
      btn.position.set(bt[0], 1.02, 0.45);
      consoleGroup.add(btn);
    });
    var monRadarMat = mats.makeStylized(0xffffff, { map: mats.getLabMonitorTexture(0), emissive: 0x1b4d8a, emissiveIntensity: 0.45, roughness: 0.2, unique: true });
    var monWaveMat = mats.makeStylized(0xffffff, { map: mats.getLabMonitorTexture(1), emissive: 0x1b4d8a, emissiveIntensity: 0.45, roughness: 0.2, unique: true });
    [[-1.15, 2.05, 1.05, 0.76, 0], [0.52, 2.05, 1.85, 0.76, 1], [-1.15, 1.28, 1.05, 0.48, 1], [0.52, 1.28, 1.85, 0.48, 0]].forEach(function (sc) {
      var sMat = sc[4] === 0 ? monRadarMat : monWaveMat;
      var scr = new THREE.Mesh(new THREE.BoxGeometry(sc[2], sc[3], 0.08), [metalSilverMat, metalSilverMat, metalSilverMat, metalSilverMat, sMat, metalSilverMat]);
      scr.position.set(sc[0], sc[1], 0.06);
      consoleGroup.add(scr);
    });
    // 地面能量电缆连接主控台与两座荧光培养舱
    [-1, 1].forEach(function (side) {
      var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.8, 6), mats.makeStylized(0x3a4766, { roughness: 0.65 }));
      cable.rotation.z = Math.PI * 0.5;
      cable.rotation.y = side * -0.58;
      cable.position.set(side * 1.9, 0.04, 1.0);
      consoleGroup.add(cable);
    });
    // 村长旋转圆凳
    var labStoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 0.56, 8), metalSilverMat);
    labStoolLeg.position.set(0, 0.28, 1.42);
    consoleGroup.add(labStoolLeg);
    var labStoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 12), mats.makeStylized(0x4b74b8, { roughness: 0.7 }));
    labStoolTop.position.set(0, 0.58, 1.42);
    consoleGroup.add(labStoolTop);

    // 3) 西侧长条化学实验台（彩色发光烧瓶、烧杯、试管架与巨型木框沙漏）
    var chemGroup = new THREE.Group();
    chemGroup.position.set(-2.95, 0.28, 1.65);
    chemGroup.rotation.y = 0.42;
    labGroup.add(chemGroup);
    var chemTable = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.92, 1.02), wallWhiteMat);
    chemTable.position.y = 0.46;
    chemGroup.add(chemTable);
    var chemTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.1, 1.1), mats.makeStylized(0xb8c5de, { roughness: 0.4 }));
    chemTop.position.y = 0.94;
    chemGroup.add(chemTop);
    // 3 只彩色锥形烧瓶
    [[-0.85, 0xff6b9d], [-0.45, 0x52f2c8], [-0.05, 0xffd447]].forEach(function (fl) {
      var flask = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.32, 10),
        mats.makeStylized(fl[1], { emissive: fl[1], emissiveIntensity: 0.45, transparent: true, opacity: 0.85 })
      );
      flask.position.set(fl[0], 1.15, 0.1);
      chemGroup.add(flask);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.18, 8), glassBlueMat);
      neck.position.set(fl[0], 1.36, 0.1);
      chemGroup.add(neck);
    });
    // 巨型木框沙漏
    var hgX = 0.82;
    var hgTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10), woodDarkMat);
    hgTop.position.set(hgX, 1.72, 0);
    var hgBot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10), woodDarkMat);
    hgBot.position.set(hgX, 1.02, 0);
    var hgUpper = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 10), mats.makeStylized(0xffe184, { transparent: true, opacity: 0.82 }));
    hgUpper.rotation.x = Math.PI;
    hgUpper.position.set(hgX, 1.54, 0);
    var hgLower = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 10), mats.makeStylized(0xffe184, { transparent: true, opacity: 0.82 }));
    hgLower.position.set(hgX, 1.2, 0);
    chemGroup.add(hgTop, hgBot, hgUpper, hgLower);
    // 化学桌补充：5 支彩色发光试管架 + 复古黄铜显微镜
    var rackBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.18), woodWarmMat);
    rackBase.position.set(-0.35, 1.02, -0.32);
    chemGroup.add(rackBase);
    [0xff5c8a, 0x52f2c8, 0xffe066, 0x7c8eff, 0x7eff5c].forEach(function (tc, ti) {
      var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), mats.makeStylized(tc, { emissive: tc, emissiveIntensity: 0.5 }));
      tube.position.set(-0.62 + ti * 0.135, 1.22, -0.32);
      chemGroup.add(tube);
    });
    var scopeFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10), brassGoldMat);
    scopeFoot.position.set(0.32, 1.02, -0.22);
    var scopeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.42, 8), brassGoldMat);
    scopeArm.position.set(0.32, 1.24, -0.28);
    scopeArm.rotation.x = 0.28;
    chemGroup.add(scopeFoot, scopeArm);

    // 4) 东侧室内发明展示底座（旋转黄铜能量环 + 发光青晶核心，支持按 E 超频！）
    var gizmoGroup = new THREE.Group();
    gizmoGroup.position.set(2.95, 0.28, 1.65);
    labGroup.add(gizmoGroup);
    var gizmoStand = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.05, 0.95, 12), stoneLightMat);
    gizmoStand.position.y = 0.48;
    gizmoGroup.add(gizmoStand);
    var gizmoRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 18), brassGoldMat);
    gizmoRing.position.y = 1.72;
    gizmoGroup.add(gizmoRing);
    var gizmoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreGlowMat);
    gizmoCore.position.y = 1.72;
    gizmoGroup.add(gizmoCore);

    // 室内柔和青白科幻照明
    var labLight = QQG.LightPool.create(0xdaf6ff, 0.95, 15);
    labLight.position.set(0, 4.35, 0);
    labGroup.add(labLight);

    // 屋顶旋转科学雷达天线
    var radarPivot = new THREE.Group();
    radarPivot.position.set(0, 10.75, 0);
    labGroup.add(radarPivot);
    radarPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.1, 8), metalSilverMat));
    var radarDish = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.38), metalSilverMat);
    radarDish.rotation.x = -Math.PI * 0.65;
    radarDish.position.set(0, 0.88, 0.35);
    radarPivot.add(radarDish);
    var radarTip = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), mats.makeStylized(0xff5a5f, { emissive: 0xff3b30, emissiveIntensity: 0.9 }));
    radarTip.position.set(0, 1.18, 0.96);
    radarPivot.add(radarTip);

    // 侧面黄铜蒸汽排气管 + 升腾白烟
    var pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(5.35, 3.4, -0.5),
      new THREE.Vector3(6.55, 3.9, -0.5),
      new THREE.Vector3(6.75, 6.5, -0.5),
      new THREE.Vector3(6.35, 7.8, -0.5)
    ]);
    var labPipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 16, 0.36, 8, false), brassGoldMat);
    labPipe.castShadow = true;
    labGroup.add(labPipe);

    var labSmokes = [];
    for (var ls = 0; ls < 5; ls++) {
      var puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), smokeMat);
      puff.position.set(6.35, 8.1 + ls * 0.9, -0.5);
      labGroup.add(puff);
      labSmokes.push({ mesh: puff, phase: ls / 5 });
    }

    addDetailedWindow(labGroup, -4.15, 2.85, 3.95, -0.78, 0xcfd8e3, 0x52f2c8, true);
    addDetailedWindow(labGroup, 4.15, 2.85, 3.95, 0.78, 0xcfd8e3, 0x52f2c8, true);

    var labSign = createHouseSign('慢羊羊实验室', '欢迎入内参观发明！', '#d6f4ff', '#16455e', '#2f82ad');
    labSign.position.set(-4.1, 0.1, 6.4);
    labSign.rotation.y = 0.28;
    labGroup.add(labSign);

    // 门前户外公式黑板
    var chalkGroup = new THREE.Group();
    chalkGroup.position.set(4.8, 0.1, 5.4);
    chalkGroup.rotation.y = -0.45;
    labGroup.add(chalkGroup);
    [-1.1, 1.1].forEach(function (cx) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.1, 6), woodDarkMat);
      leg.position.set(cx, 1.05, 0);
      chalkGroup.add(leg);
    });
    var chalkMat = mats.makeStylized(0xffffff, { map: mats.getLabChalkboardTexture(), roughness: 0.82, unique: true });
    var chalkBoard = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.45, 0.1), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, chalkMat, woodWarmMat]);
    chalkBoard.position.set(0, 1.48, 0);
    chalkBoard.castShadow = true;
    chalkGroup.add(chalkBoard);

    // 精确空心圆柱围墙碰撞（正面门洞完全敞开）+ 室内地板与踏步可行走面
    col.addCylindricalWall(labX, labZ, labRot, 5.5, 0.54, labY - 0.5, labY + 8.5, 1.42, 16, 'slowy_lab_wall');
    col.addRotatedSurface(labX, labZ, labRot, -5.2, 5.2, -5.2, 5.2, labY + 0.28, labY + 0.28, 'flat', 'slowy_lab_floor');
    col.addRotatedSurface(labX, labZ, labRot, -1.75, 1.75, 5.1, 6.8, labY + 0.28, labY + 0.04, 'z', 'slowy_lab_steps');

    // ------------------------------------------------------------------
    // 4. 羊村食堂（-96, 4，v1.3.0 全可步入：银色大锅盖穹顶 + 开放式厨房吧台 + 青草蛋糕展示柜 + 菜单黑板 + 双长条餐桌）
    // ------------------------------------------------------------------
    var ctX = -96;
    var ctZ = 4;
    var ctY = col.getTerrainHeight(ctX, ctZ);
    var ctRot = Math.PI * 0.5;
    var ctGroup = new THREE.Group();
    ctGroup.position.set(ctX, ctY, ctZ);
    ctGroup.rotation.y = ctRot;
    root.add(ctGroup);

    var ctR = 5.65;
    var ctDoorGap = 0.265;

    var ctBase = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.9, 0.16, 28), cobbleMat);
    ctBase.position.y = 0.04;
    ctBase.receiveShadow = true;
    ctGroup.add(ctBase);

    // 室内温馨原木食堂地板 + 门前石台阶
    var ctFloorMat = mats.makeStylized(0xffffff, { map: mats.getWoodTexture('#d8a66e', 'rgba(110, 62, 24, 0.24)'), roughness: 0.78 });
    var ctFloor = new THREE.Mesh(new THREE.CylinderGeometry(ctR - 0.08, ctR - 0.08, 0.24, 28), ctFloorMat);
    ctFloor.position.y = 0.15;
    ctFloor.receiveShadow = true;
    ctGroup.add(ctFloor);

    for (var cst = 0; cst < 2; cst++) {
      var cStep = new THREE.Mesh(new THREE.BoxGeometry(3.4 + cst * 0.4, 0.14, 0.72), stoneLightMat);
      cStep.position.set(0, 0.09 + (1 - cst) * 0.11, ctR + 0.35 + cst * 0.52);
      cStep.receiveShadow = true;
      ctGroup.add(cStep);
    }

    // 中空双层圆柱墙体（外奶油白 + 内暖杏色墙面 + 底部木护墙板）
    var ctOuterWall = new THREE.Mesh(
      new THREE.CylinderGeometry(ctR, ctR + 0.16, 4.55, 28, 1, true, ctDoorGap, Math.PI * 2 - ctDoorGap * 2),
      wallCreamMat
    );
    ctOuterWall.position.y = 2.34;
    ctOuterWall.castShadow = true;
    ctOuterWall.receiveShadow = true;
    ctGroup.add(ctOuterWall);

    var ctInnerWallMat = mats.makeStylized(0xfff1d9, { roughness: 0.82, side: THREE.BackSide });
    var ctInnerWall = new THREE.Mesh(
      new THREE.CylinderGeometry(ctR - 0.32, ctR - 0.28, 4.55, 28, 1, true, ctDoorGap, Math.PI * 2 - ctDoorGap * 2),
      ctInnerWallMat
    );
    ctInnerWall.position.y = 2.34;
    ctGroup.add(ctInnerWall);

    var ctWainscot = new THREE.Mesh(
      new THREE.CylinderGeometry(ctR - 0.35, ctR - 0.35, 1.15, 28, 1, true, ctDoorGap, Math.PI * 2 - ctDoorGap * 2),
      mats.makeStylized(0xc6884e, { roughness: 0.8, side: THREE.BackSide })
    );
    ctWainscot.position.y = 0.84;
    ctGroup.add(ctWainscot);

    // 门框柱 + 门楣 + 向内敞开的双开木门 + 红白条纹遮阳篷
    [-1.46, 1.46].forEach(function (jx) {
      var cJamb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.55, 0.62), woodWarmMat);
      cJamb.position.set(jx, 2.34, ctR - 0.14);
      ctGroup.add(cJamb);
    });
    var ctHeader = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.42, 0.58), woodWarmMat);
    ctHeader.position.set(0, 3.9, ctR - 0.14);
    ctGroup.add(ctHeader);

    [-1, 1].forEach(function (dSign) {
      var dp = new THREE.Group();
      dp.position.set(dSign * 1.32, 0.27, ctR - 0.15);
      dp.rotation.y = -dSign * 1.32;
      ctGroup.add(dp);
      var leaf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.85, 0.12), woodWarmMat);
      leaf.position.set(-dSign * 0.61, 1.42, 0);
      dp.add(leaf);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), brassGoldMat);
      knob.position.set(-dSign * 1.05, 1.38, 0.08);
      dp.add(knob);
    });

    var awning = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 1.85), redAwningMat);
    awning.position.set(0, 3.62, ctR + 0.62);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    ctGroup.add(awning);

    // 银色大锅盖屋顶（双面渲染防抬头穿帮）+ 顶盖提手 + 砖砌烟囱炊烟
    var lidRim = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.28, 10, 30), metalSilverMat);
    lidRim.rotation.x = Math.PI * 0.5;
    lidRim.position.y = 4.62;
    ctGroup.add(lidRim);
    var potLidMat = mats.makeStylized(0xd4dce6, { roughness: 0.34, metalness: 0.58, side: THREE.DoubleSide });
    var potLid = new THREE.Mesh(new THREE.SphereGeometry(6.05, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), potLidMat);
    potLid.scale.set(1, 0.62, 1);
    potLid.position.y = 4.54;
    potLid.castShadow = true;
    ctGroup.add(potLid);
    var lidHandle = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.2, 8, 16, Math.PI), ironDarkMat);
    lidHandle.position.y = 8.15;
    ctGroup.add(lidHandle);

    var ctChimney = new THREE.Mesh(new THREE.BoxGeometry(1.08, 3.4, 1.08), brickMat);
    ctChimney.position.set(-2.8, 6.6, -2.4);
    ctChimney.castShadow = true;
    ctGroup.add(ctChimney);
    var ctSmokes = [];
    for (var cs = 0; cs < 4; cs++) {
      var cp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), smokeMat);
      cp.position.set(-2.8, 8.5 + cs * 0.85, -2.4);
      ctGroup.add(cp);
      ctSmokes.push({ mesh: cp, phase: cs / 4 });
    }

    // --- 羊村食堂室内精细内饰 ---
    // 1) 后侧开放式厨房吧台 + 玻璃青草蛋糕展示柜 + 砖砌大烤炉与汤锅 + 挂墙招牌菜单黑板
    var kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.08, 1.05), woodWarmMat);
    kitchenCounter.position.set(0, 0.81, -1.95);
    ctGroup.add(kitchenCounter);
    var counterTop = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.12, 1.22), wallWhiteMat);
    counterTop.position.set(0, 1.38, -1.95);
    ctGroup.add(counterTop);

    // 玻璃甜品展示柜（3 份双层青草蛋糕 + 2 份草莓布丁）
    var pastryCase = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.72, 0.72),
      mats.makeStylized(0xe2f7ff, { transparent: true, opacity: 0.36, roughness: 0.12 })
    );
    pastryCase.position.set(-1.35, 1.8, -1.92);
    ctGroup.add(pastryCase);
    [-2.1, -1.35, -0.6].forEach(function (cx) {
      var c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 10), leafBrightMat);
      c1.position.set(cx, 1.54, -1.92);
      var c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 10), wallWhiteMat);
      c2.position.set(cx, 1.69, -1.92);
      var cb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mats.makeStylized(0xff4d4f, { roughness: 0.5 }));
      cb.position.set(cx, 1.79, -1.92);
      ctGroup.add(c1, c2, cb);
    });
    [0.85, 1.65].forEach(function (px) {
      var pud = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.2, 10), mats.makeStylized(0xff8eb8, { roughness: 0.45 }));
      pud.position.set(px, 1.54, -1.92);
      ctGroup.add(pud);
    });

    // 后厨大烤炉灶台 + 冒热气大汤锅
    var stove = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 1.05), brickMat);
    stove.position.set(-1.1, 0.88, -3.75);
    ctGroup.add(stove);
    var ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.12), ironDarkMat);
    ovenDoor.position.set(-1.1, 0.78, -3.2);
    ctGroup.add(ovenDoor);
    var soupPot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.52, 14), metalSilverMat);
    soupPot.position.set(-1.1, 1.76, -3.72);
    ctGroup.add(soupPot);
    var soupTop = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), mats.makeStylized(0x9be068, { emissive: 0x52c44d, emissiveIntensity: 0.35 }));
    soupTop.rotation.x = -Math.PI * 0.5;
    soupTop.position.set(-1.1, 2.03, -3.72);
    ctGroup.add(soupTop);
    // 后厨细节：挂锅横杆与 3 只铜平底锅 + 调味料架 + 吧台铜摇铃
    var panRail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6), ironDarkMat);
    panRail.rotation.z = Math.PI * 0.5;
    panRail.position.set(-1.1, 2.85, -3.65);
    ctGroup.add(panRail);
    [-1.65, -1.1, -0.55].forEach(function (px) {
      var pan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), brassGoldMat);
      pan.rotation.x = Math.PI * 0.5;
      pan.position.set(px, 2.45, -3.65);
      ctGroup.add(pan);
    });
    var flourSack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), mats.makeStylized(0xf5ead2, { roughness: 0.92 }));
    flourSack.scale.set(1.0, 1.25, 0.9);
    flourSack.position.set(1.85, 0.72, -3.65);
    ctGroup.add(flourSack);
    var servBell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), brassGoldMat);
    servBell.position.set(2.45, 1.45, -1.65);
    ctGroup.add(servBell);

    // 挂墙招牌菜单黑板
    var menuMat = mats.makeStylized(0xffffff, { map: mats.getCanteenMenuTexture(), roughness: 0.75, unique: true });
    var menuBoard = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.85, 0.12), [woodDarkMat, woodDarkMat, woodDarkMat, woodDarkMat, menuMat, woodDarkMat]);
    menuBoard.position.set(0.35, 3.05, -4.82);
    ctGroup.add(menuBoard);

    // 2) 左右两排公共长条原木餐桌 + 配套木椅 + 桌上青草蛋糕与茶壶
    [[-2.75, 1.25], [2.75, 1.25]].forEach(function (dtPos, dIdx) {
      var dtG = new THREE.Group();
      dtG.position.set(dtPos[0], 0.27, dtPos[1]);
      ctGroup.add(dtG);
      var tTop = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 2.65), woodWarmMat);
      tTop.position.y = 0.82;
      dtG.add(tTop);
      var runner = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.02, 2.58), dIdx === 0 ? redAwningMat : blueAwningMat);
      runner.position.y = 0.89;
      dtG.add(runner);
      [[-0.52, -1.05], [0.52, -1.05], [-0.52, 1.05], [0.52, 1.05]].forEach(function (lg) {
        var tLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), woodDarkMat);
        tLeg.position.set(lg[0], 0.4, lg[1]);
        dtG.add(tLeg);
      });
      // 4 把带靠背木餐椅 + 餐盘茶杯
      [[-0.95, -0.68], [-0.95, 0.68], [0.95, -0.68], [0.95, 0.68]].forEach(function (ch) {
        var chSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), woodWarmMat);
        chSeat.position.set(ch[0], 0.46, ch[1]);
        var chLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.46, 6), woodDarkMat);
        chLeg.position.set(ch[0], 0.23, ch[1]);
        var chBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.44), woodWarmMat);
        chBack.position.set(ch[0] + (ch[0] < 0 ? -0.2 : 0.2), 0.74, ch[1]);
        var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.03, 12), wallWhiteMat);
        plate.position.set(ch[0] * 0.42, 0.91, ch[1]);
        dtG.add(chSeat, chLeg, chBack, plate);
      });
      // 桌上招牌双层青草蛋糕 + 草莓 + 橘色茶壶 + 小茶杯
      var dc1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 10), leafBrightMat);
      dc1.position.set(0, 0.98, -0.45);
      var dc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.14, 10), wallWhiteMat);
      dc2.position.set(0, 1.13, -0.45);
      var dcBerry = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mats.makeStylized(0xff4d4f, { roughness: 0.45 }));
      dcBerry.position.set(0, 1.24, -0.45);
      var teapot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mats.makeStylized(0xffa726, { roughness: 0.4 }));
      teapot.position.set(0, 1.02, 0.55);
      dtG.add(dc1, dc2, dcBerry, teapot);
    });

    // 食堂室内 2 盏暖橘色吊灯 + 暖光点光源
    [-1.85, 1.85].forEach(function (lx) {
      var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), ironDarkMat);
      cord.position.set(lx, 4.35, 0.2);
      var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mats.makeStylized(0xffd27d, { emissive: 0xffae42, emissiveIntensity: 0.85 }));
      lamp.position.set(lx, 3.65, 0.2);
      ctGroup.add(cord, lamp);
    });
    var ctLight = QQG.LightPool.create(0xffe0b2, 0.95, 15);
    ctLight.position.set(0, 3.75, 0.2);
    ctGroup.add(ctLight);

    var ctSign = createHouseSign('羊村食堂', '欢迎入内品尝青草蛋糕', '#ffe5a3', '#6b2c0c', '#d65a31');
    ctSign.position.set(-4.2, 0.1, 6.4);
    ctGroup.add(ctSign);

    // 3 套露天带伞青草蛋糕餐桌（略外移让大门入口完全畅通）
    [[-4.2, 9.2], [0, 10.6], [4.2, 9.2]].forEach(function (tp, idx) {
      var tg = new THREE.Group();
      tg.position.set(tp[0], 0.08, tp[1]);
      ctGroup.add(tg);
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 8), woodDarkMat);
      leg.position.y = 0.45;
      tg.add(leg);
      var top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 14), woodWarmMat);
      top.position.y = 0.92;
      tg.add(top);
      for (var st = 0; st < 3; st++) {
        var sa = (st / 3) * Math.PI * 2 + 0.4;
        var stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.52, 8), woodDarkMat);
        stool.position.set(Math.cos(sa) * 1.45, 0.26, Math.sin(sa) * 1.45);
        tg.add(stool);
      }
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.65, 6), metalSilverMat);
      pole.position.y = 1.65;
      tg.add(pole);
      var umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.65, 10), idx % 2 === 0 ? redAwningMat : blueAwningMat);
      umbrella.position.y = 2.88;
      umbrella.castShadow = true;
      tg.add(umbrella);
      var cake1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.22, 10), leafBrightMat);
      cake1.position.set(0.38, 1.08, 0.15);
      tg.add(cake1);
      var cake2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.16, 10), wallWhiteMat);
      cake2.position.set(0.38, 1.26, 0.15);
      tg.add(cake2);
      var berry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mats.makeStylized(0xff4d4f, { roughness: 0.5 }));
      berry.position.set(0.38, 1.38, 0.15);
      tg.add(berry);
    });

    // 精确空心圆柱围墙碰撞（正面门洞完全敞开）+ 室内地板与踏步可行走面
    col.addCylindricalWall(ctX, ctZ, ctRot, 5.5, 0.54, ctY - 0.5, ctY + 8.5, 1.42, 16, 'canteen_wall');
    col.addRotatedSurface(ctX, ctZ, ctRot, -5.2, 5.2, -5.2, 5.2, ctY + 0.27, ctY + 0.27, 'flat', 'canteen_floor');
    col.addRotatedSurface(ctX, ctZ, ctRot, -1.75, 1.75, 5.1, 6.7, ctY + 0.27, ctY + 0.04, 'z', 'canteen_steps');

    // ------------------------------------------------------------------
    // 5. 五位小羊的原版动画还原住宅（v1.3.0 全可步入 + 双层室内楼梯 + 原版精细内饰）
    // ------------------------------------------------------------------
    var hangingBellPivot = null;
    var punchingBagPivot = null;
    var pinkStripeMat = mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#ff8eb8', '#ffffff'), roughness: 0.76 });
    var yellowStripeMat = mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#f5cb42', '#fffdf2'), roughness: 0.76 });
    var bluePlaidMat = mats.makeStylized(0xffffff, { map: mats.getStripedAwningTexture('#64b5f6', '#eef7ff'), roughness: 0.8 });
    var warmFloorMat = mats.makeStylized(0xffffff, { map: mats.getWoodTexture('#d8a66e', 'rgba(110, 62, 24, 0.22)'), roughness: 0.78 });

    // 通用可步入中空房屋建造器（四面真实墙体 + 正面敞开门洞 + 可选2F阳台门洞 + 精确OBB碰撞 + 地板/踏步可行走面）
    function buildHollowHouseShell(g, cx, cz, rotY, baseY, opt) {
      var ox = opt.ox || 0;
      var oz = opt.oz || 0;
      var w = opt.w;
      var d = opt.d;
      var h = opt.h;
      var y1 = opt.y1 || 0.36;
      var wallT = opt.wallT || 0.32;
      var doorX = opt.doorX || 0;
      var doorW = opt.doorW || 1.85;
      var doorH = opt.doorH || 2.65;
      var tag = opt.tag || 'house';
      var halfW = w * 0.5;
      var halfD = d * 0.5;

      // 1F 室内地板 + 门前平滑石台阶
      var floor1 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.24, d - 0.08), opt.floorMat || warmFloorMat);
      floor1.position.set(ox, y1 - 0.12, oz);
      floor1.receiveShadow = true;
      g.add(floor1);

      var step1 = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.55, 0.18, 0.95), stoneLightMat);
      step1.position.set(ox + doorX, y1 * 0.5 - 0.04, oz + halfD + 0.42);
      step1.receiveShadow = true;
      g.add(step1);

      // 天花板封顶（防抬头露屋顶内空）
      var ceil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.22, d - 0.14), opt.intMat || wallCreamMat);
      ceil.position.set(ox, y1 + h - 0.11, oz);
      g.add(ceil);

      // 内部辅助函数：放置一段带精确 OBB 碰撞的墙体（6 面材质数组区分外墙与内壁，零 Z-fighting）
      function addWallSeg(lxMin, lxMax, lzMin, lzMax, wyMin, wyMax, segTag, innerFaceIdx) {
        var sw = lxMax - lxMin;
        var sd = lzMax - lzMin;
        var sh = wyMax - wyMin;
        if (sw < 0.05 || sd < 0.05 || sh < 0.05) return;
        var wallMat = opt.extMat;
        if (opt.intMat && opt.intMat !== opt.extMat && innerFaceIdx !== undefined) {
          wallMat = [opt.extMat, opt.extMat, opt.extMat, opt.extMat, opt.extMat, opt.extMat];
          wallMat[innerFaceIdx] = opt.intMat;
        }
        var m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), wallMat);
        m.position.set((lxMin + lxMax) * 0.5, (wyMin + wyMax) * 0.5, (lzMin + lzMax) * 0.5);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        col.addRotatedBox(cx, cz, rotY, lxMin, lxMax, lzMin, lzMax, baseY + wyMin - 0.2, baseY + wyMax, segTag || tag);
      }

      var xL = ox - halfW;
      var xR = ox + halfW;
      var zB = oz - halfD;
      var zF = oz + halfD;
      var yTop = y1 + h;

      // 后墙(+Z朝内=4)、左墙(+X朝内=0)、右墙(-X朝内=1)
      addWallSeg(xL, xR, zB, zB + wallT, y1, yTop, tag + '_back', 4);
      addWallSeg(xL, xL + wallT, zB, zF, y1, yTop, tag + '_left', 0);
      addWallSeg(xR - wallT, xR, zB, zF, y1, yTop, tag + '_right', 1);

      // 正面墙体(-Z朝内=5，1F 留出敞开门洞；若带 2F 正面阳台门洞则同步留空）
      var dL = ox + doorX - doorW * 0.5;
      var dR = ox + doorX + doorW * 0.5;
      var splitY = opt.balDoor ? opt.balDoor.yBottom : yTop;

      // 1F 正面左右墙段 + 门楣上方墙段
      if (dL > xL + 0.05) addWallSeg(xL, dL, zF - wallT, zF, y1, splitY, tag + '_front_l', 5);
      if (xR > dR + 0.05) addWallSeg(dR, xR, zF - wallT, zF, y1, splitY, tag + '_front_r', 5);
      if (splitY > y1 + doorH + 0.05) {
        addWallSeg(dL, dR, zF - wallT, zF, y1 + doorH, splitY, tag + '_front_hdr', 5);
      }

      // 2F 正面墙（若有阳台门洞则按阳台门洞留空）
      if (opt.balDoor) {
        var bdL = ox + opt.balDoor.x - opt.balDoor.w * 0.5;
        var bdR = ox + opt.balDoor.x + opt.balDoor.w * 0.5;
        var bdTop = opt.balDoor.yBottom + opt.balDoor.h;
        if (bdL > xL + 0.05) addWallSeg(xL, bdL, zF - wallT, zF, splitY, yTop, tag + '_f2_l', 5);
        if (xR > bdR + 0.05) addWallSeg(bdR, xR, zF - wallT, zF, splitY, yTop, tag + '_f2_r', 5);
        if (yTop > bdTop + 0.05) addWallSeg(bdL, bdR, zF - wallT, zF, bdTop, yTop, tag + '_f2_hdr', 5);
      }

      // 室内向内敞开的木门扇
      var doorPivot = new THREE.Group();
      doorPivot.position.set(dL + 0.06, y1, zF - wallT * 0.5);
      doorPivot.rotation.y = 1.38;
      g.add(doorPivot);
      var leafMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.16, doorH - 0.1, 0.1), opt.doorMat || woodWarmMat);
      leafMesh.position.set((doorW - 0.16) * 0.5, (doorH - 0.1) * 0.5, 0);
      doorPivot.add(leafMesh);
      var knobMesh = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), brassGoldMat);
      knobMesh.position.set(doorW - 0.36, 1.2, 0.08);
      doorPivot.add(knobMesh);

      // 1F 可行走地面与门口踏步斜坡
      col.addRotatedSurface(cx, cz, rotY, xL + 0.15, xR - 0.15, zB + 0.15, zF - 0.1, baseY + y1, baseY + y1, 'flat', tag + '_floor1');
      col.addRotatedSurface(cx, cz, rotY, dL - 0.1, dR + 0.1, zF - 0.15, zF + 1.15, baseY + y1, baseY + 0.02, 'z', tag + '_steps');
    }

    // 通用室内 2F 楼板 + 可行走直梯建造器（沿后墙从左向右或右向左平滑登楼，自动留出楼梯井防撞头）
    function addSecondFloorAndStairs(g, cx, cz, rotY, baseY, opt) {
      var ox = opt.ox || 0;
      var oz = opt.oz || 0;
      var w = opt.w;
      var d = opt.d;
      var y1 = opt.y1 || 0.36;
      var y2 = opt.y2 || 3.45;
      var stairW = opt.stairW || 1.25;
      var wallT = opt.wallT || 0.32;
      var tag = opt.tag || 'house';

      var xL = ox - w * 0.5 + wallT;
      var xR = ox + w * 0.5 - wallT;
      var zB = oz - d * 0.5 + wallT;
      var zF = oz + d * 0.5 - wallT;
      var stairZMax = zB + stairW; // 楼梯紧贴后墙

      // 2F 主楼板（避开后墙楼梯井区域 zB ~ stairZMax）
      var mainD = zF - stairZMax;
      var mainFloor = new THREE.Mesh(new THREE.BoxGeometry(xR - xL, 0.2, mainD), opt.floor2Mat || warmFloorMat);
      mainFloor.position.set((xL + xR) * 0.5, y2 - 0.1, (stairZMax + zF) * 0.5);
      mainFloor.receiveShadow = true;
      g.add(mainFloor);
      col.addRotatedSurface(cx, cz, rotY, xL - 0.1, xR + 0.1, stairZMax - 0.05, zF + 0.15, baseY + y2, baseY + y2, 'flat', tag + '_floor2_main');

      // 楼梯顶部平台（左侧 1.45m 宽），楼梯从右侧 xStairStart 向左爬升至 xLandingEnd
      var landW = 1.45;
      var xLandMax = xL + landW;
      var landing = new THREE.Mesh(new THREE.BoxGeometry(landW, 0.2, stairW), opt.floor2Mat || warmFloorMat);
      landing.position.set(xL + landW * 0.5, y2 - 0.1, zB + stairW * 0.5);
      landing.receiveShadow = true;
      g.add(landing);
      col.addRotatedSurface(cx, cz, rotY, xL - 0.1, xLandMax + 0.08, zB - 0.1, stairZMax + 0.1, baseY + y2, baseY + y2, 'flat', tag + '_floor2_land');

      // 11 级实体阶梯 + 扶手栏杆（从 xStairEnd = xR - 0.55 向左爬升至 xLandMax）
      var xLow = xR - 0.55;
      var xHigh = xLandMax;
      var steps = 11;
      var run = xLow - xHigh;
      var rise = y2 - y1;
      var stepMat = opt.stairMat || woodWarmMat;
      var railMat = opt.railMat || woodDarkMat;
      for (var i = 0; i < steps; i++) {
        var t0 = i / steps;
        var t1 = (i + 1) / steps;
        var sx = xLow - (t0 + t1) * 0.5 * run;
        var sh = (t1) * rise;
        var stMesh = new THREE.Mesh(new THREE.BoxGeometry(run / steps + 0.04, 0.18, stairW - 0.06), stepMat);
        stMesh.position.set(sx, y1 + sh - 0.09, zB + stairW * 0.5);
        stMesh.castShadow = true;
        stMesh.receiveShadow = true;
        g.add(stMesh);
      }
      // 阶梯斜向扶手 + 2F 楼梯井安全护栏
      var railLen = Math.hypot(run, rise);
      var railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, railLen, 6), railMat);
      railBar.position.set((xLow + xHigh) * 0.5, (y1 + y2) * 0.5 + 0.78, stairZMax - 0.06);
      railBar.rotation.z = Math.PI * 0.5 - Math.atan2(rise, run);
      g.add(railBar);
      [xLow, (xLow + xHigh) * 0.5, xHigh].forEach(function (px, idx) {
        var py = idx === 0 ? y1 : (idx === 1 ? (y1 + y2) * 0.5 : y2);
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), railMat);
        post.position.set(px, py + 0.42, stairZMax - 0.06);
        g.add(post);
      });
      var wellRail = new THREE.Mesh(new THREE.BoxGeometry(xR - xHigh, 0.1, 0.1), railMat);
      wellRail.position.set((xHigh + xR) * 0.5, y2 + 0.82, stairZMax + 0.04);
      g.add(wellRail);

      // 精确楼梯斜坡可行走面（沿 local X 从 xHigh(y2) 平滑过渡到 xLow(y1)）
      col.addRotatedSurface(cx, cz, rotY, xHigh, xLow, zB, stairZMax + 0.08, baseY + y2, baseY + y1, 'x', tag + '_stairs');
    }

    // 通用室内相框挂画与吊灯辅助建造器（零 Z-fighting）
    function addFramedArt(parent, px, py, pz, rotY, w, h, tex, frameMat) {
      var fg = new THREE.Group();
      fg.position.set(px, py, pz);
      fg.rotation.y = rotY;
      var frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), frameMat || woodWarmMat);
      fg.add(frame);
      var art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.makeStylized(0xffffff, { map: tex, roughness: 0.72 }));
      art.position.z = 0.036;
      fg.add(art);
      parent.add(fg);
    }
    function addCeilingLamp(parent, px, ceilingY, pz, shadeColor) {
      var lg = new THREE.Group();
      lg.position.set(px, ceilingY, pz);
      var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), brassGoldMat);
      rod.position.y = -0.21;
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 12), mats.makeStylized(shadeColor || 0xffe599, { roughness: 0.55 }));
      shade.position.y = -0.44;
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mats.makeStylized(0xfff5cc, { emissive: 0xffd966, emissiveIntensity: 0.95 }));
      bulb.position.y = -0.56;
      lg.add(rod, shade, bulb);
      parent.add(lg);
    }

    // 5.1 喜羊羊家（-62, 36：全可进入双层金黄洋房 + 1F 发明客厅 + 2F 蓝黄卧室直通外挑木阳台 + 蓬松羊毛门廊）
    (function buildXiHouse() {
      var x = -62, z = 36, y = col.getTerrainHeight(x, z), rotY = Math.PI;
      var g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      root.add(g);

      var xiYellowRoofMat = mats.makeStylized(0xf2d45c, { roughness: 0.74 });
      var xiHornBlueMat = mats.makeStylized(0x52a8ff, { roughness: 0.55 });
      var xiWallInnerMat = mats.makeStylized(0xf6f9ff, { roughness: 0.82 });

      var plinth = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.36, 7.4), stoneLightMat);
      plinth.position.y = 0.18;
      g.add(plinth);

      // 中空双层主体墙（正面右侧 1F 大门洞 + 左侧 2F 外挑阳台门洞）
      buildHollowHouseShell(g, x, z, rotY, y, {
        ox: 0, oz: 0, w: 7.8, d: 6.8, h: 6.0, y1: 0.36,
        doorX: 2.35, doorW: 1.75, doorH: 2.55,
        extMat: wallCreamMat, intMat: xiWallInnerMat,
        doorMat: mats.makeStylized(0xe2c088, { roughness: 0.78 }),
        balDoor: { x: -1.75, w: 1.55, h: 2.35, yBottom: 3.45 },
        tag: 'house_xi'
      });
      addSecondFloorAndStairs(g, x, z, rotY, y, {
        ox: 0, oz: 0, w: 7.8, d: 6.8, y1: 0.36, y2: 3.45,
        stairMat: woodWarmMat, railMat: xiHornBlueMat, tag: 'house_xi'
      });

      // --- 喜羊羊家 1F 客厅与发明角内饰 ---
      var xiRugMat = mats.makeStylized(0xffffff, {
        map: mats.getPlaidRugTexture('#e6f4ff', 'rgba(82,168,255,0.42)', 'rgba(242,212,92,0.45)'),
        roughness: 0.9
      });
      var xiRug = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.04, 22), xiRugMat);
      xiRug.position.set(-0.6, 0.38, 0.75);
      g.add(xiRug);
      // 蓝白沙发（含扶手与双色抱枕）+ 原木茶几 + 奖杯茶杯 + 室内足球
      var xiSofa = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.92), mats.makeStylized(0x4ea8ff, { roughness: 0.85 }));
      xiSofa.position.set(-2.45, 0.62, 0.9);
      xiSofa.rotation.y = Math.PI * 0.5;
      g.add(xiSofa);
      var xiSofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 0.22), mats.makeStylized(0x3a8ce0, { roughness: 0.85 }));
      xiSofaBack.position.set(-2.82, 1.05, 0.9);
      xiSofaBack.rotation.y = Math.PI * 0.5;
      g.add(xiSofaBack);
      [-0.98, 0.98].forEach(function (az) {
        var arm = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.18), mats.makeStylized(0x3a8ce0, { roughness: 0.85 }));
        arm.position.set(-2.45, 0.86, 0.9 + az);
        g.add(arm);
      });
      [[-0.48, 0xffe169], [0.48, 0xffffff]].forEach(function (cp) {
        var cush = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.36), mats.makeStylized(cp[1], { roughness: 0.88 }));
        cush.position.set(-2.58, 1.02, 0.9 + cp[0]);
        cush.rotation.z = -0.18;
        g.add(cush);
      });
      var xiTable = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.75), woodWarmMat);
      xiTable.position.set(-1.15, 0.58, 0.9);
      g.add(xiTable);
      var xiTrophy = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.32, 10), brassGoldMat);
      xiTrophy.position.set(-1.15, 0.98, 0.9);
      g.add(xiTrophy);
      [-0.36, 0.36].forEach(function (cx2) {
        var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.11, 8), wallWhiteMat);
        cup.position.set(-1.15 + cx2, 0.86, 0.72);
        g.add(cup);
      });
      var xiInBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), mats.makeStylized(0xffffff, { roughness: 0.5, flatShading: true }));
      xiInBall.position.set(-0.15, 0.58, 1.65);
      g.add(xiInBall);
      // 发明/学习工作台（蓝图 + 黄铜放大镜 + 台灯）与纪念品书架
      var xiBench = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.82, 0.8), woodWarmMat);
      xiBench.position.set(-2.45, 0.77, -1.15);
      g.add(xiBench);
      var blueprint = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.55), mats.makeStylized(0x4aa3ff, { roughness: 0.6 }));
      blueprint.position.set(-2.45, 1.2, -1.15);
      g.add(blueprint);
      var magRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 12), brassGoldMat);
      magRing.rotation.x = Math.PI * 0.5;
      magRing.position.set(-1.82, 1.21, -1.05);
      var magHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), woodDarkMat);
      magHandle.rotation.z = Math.PI * 0.5;
      magHandle.position.set(-1.66, 1.21, -1.05);
      var benchLamp = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.22, 10), mats.makeStylized(0xffe57f, { emissive: 0xffd447, emissiveIntensity: 0.85 }));
      benchLamp.position.set(-3.1, 1.48, -1.25);
      g.add(magRing, magHandle, benchLamp);
      var xiShelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.05, 1.75), woodDarkMat);
      xiShelf.position.set(3.25, 1.38, -0.4);
      g.add(xiShelf);
      [0xffd447, 0x52a8ff, 0xff6b8b].forEach(function (bc, bi) {
        var bk = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.36, 1.35), mats.makeStylized(bc, { roughness: 0.7 }));
        bk.position.set(3.15, 0.85 + bi * 0.55, -0.4);
        g.add(bk);
      });
      // 1F 西墙铃铛徽章挂画 + 天花板暖光吊灯
      addFramedArt(g, -3.52, 2.05, 0.9, Math.PI * 0.5, 1.05, 0.78, mats.getPortraitTexture('xi'), brassGoldMat);
      addCeilingLamp(g, 0, 3.35, 0.65, 0x74c0ff);

      // --- 喜羊羊家 2F 卧室内饰（格仔地毯 + 床头闹钟柜 + 书桌椅笔记本 + 2F 吊灯）---
      var xiRug2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 18), xiRugMat);
      xiRug2.position.set(0.15, 3.47, 1.35);
      g.add(xiRug2);
      var xiBed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 2.25), mats.makeStylized(0x52a8ff, { roughness: 0.82 }));
      xiBed.position.set(2.35, 3.71, 1.25);
      g.add(xiBed);
      var xiQuilt = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.45), mats.makeStylized(0xffe169, { roughness: 0.88 }));
      xiQuilt.position.set(2.35, 4.02, 1.55);
      g.add(xiQuilt);
      var xiPillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.48), wallWhiteMat);
      xiPillow.position.set(2.35, 4.08, 0.45);
      g.add(xiPillow);
      var xiHeadboard = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 0.16), woodWarmMat);
      xiHeadboard.position.set(2.35, 4.18, 0.12);
      g.add(xiHeadboard);
      // 床头柜与小闹钟
      var xiNightstand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.52), woodWarmMat);
      xiNightstand.position.set(1.15, 3.73, 0.46);
      var xiClock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), mats.makeStylized(0xff5238, { roughness: 0.45 }));
      xiClock.rotation.x = Math.PI * 0.5;
      xiClock.position.set(1.15, 4.12, 0.46);
      g.add(xiNightstand, xiClock);
      var xiDesk2 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.72), woodWarmMat);
      xiDesk2.position.set(-2.75, 3.84, 0.65);
      xiDesk2.rotation.y = Math.PI * 0.5;
      g.add(xiDesk2);
      var xiChair2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mats.makeStylized(0x52a8ff, { roughness: 0.8 }));
      xiChair2.position.set(-2.05, 3.68, 0.65);
      var xiNotebook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.42), wallWhiteMat);
      xiNotebook.position.set(-2.72, 4.25, 0.82);
      g.add(xiChair2, xiNotebook);
      var xiLamp2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.32, 10), mats.makeStylized(0xffe57f, { emissive: 0xffd447, emissiveIntensity: 0.85 }));
      xiLamp2.position.set(-2.75, 4.52, 0.35);
      g.add(xiLamp2);
      addCeilingLamp(g, 0, 6.26, 1.05, 0xffe169);

      var xiLight = QQG.LightPool.create(0xfff4d6, 0.88, 13);
      xiLight.position.set(0, 3.1, 0.5);
      g.add(xiLight);

      // 经典圆润脊顶金黄屋顶（抬升至 2F 天花板顶 y = 6.32）
      var roofShape = new THREE.Shape();
      roofShape.moveTo(-4.6, 0);
      roofShape.quadraticCurveTo(-0.4, 3.1, 0, 3.15);
      roofShape.quadraticCurveTo(0.4, 3.1, 4.6, 0);
      roofShape.closePath();
      var roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 8.4, bevelEnabled: false });
      roofGeo.translate(0, 0, -4.2);
      var roof = new THREE.Mesh(roofGeo, xiYellowRoofMat);
      roof.rotation.y = Math.PI * 0.5;
      roof.position.y = 6.28;
      roof.castShadow = true;
      g.add(roof);

      // 屋顶粉白条纹雨篷老虎窗
      var dormer = new THREE.Group();
      dormer.position.set(-1.3, 8.15, 2.15);
      g.add(dormer);
      dormer.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 1.5), mats.makeStylized(0xf2a568, { roughness: 0.8 })));
      var dPane = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.95, 0.14), windowWarmMat);
      dPane.position.set(0, -0.05, 0.76);
      dormer.add(dPane);
      var dAwning = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 1.75, 12, 1, false, 0, Math.PI), pinkStripeMat);
      dAwning.rotation.z = Math.PI * 0.5;
      dAwning.rotation.y = Math.PI * 0.5;
      dAwning.scale.set(1, 0.55, 1);
      dAwning.position.set(0, 0.72, 0.08);
      dormer.add(dAwning);

      // 可直接走出的二楼外挑木阳台（与 2F 地板 y = 3.45 平齐，带完整栏杆碰撞）
      var balFloor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.75), woodWarmMat);
      balFloor.position.set(-1.3, 3.34, 4.22);
      balFloor.castShadow = true;
      g.add(balFloor);
      [-2.9, -1.3, 0.3].forEach(function (bx) {
        var corbel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 1.35), woodDarkMat);
        corbel.position.set(bx, 3.05, 3.95);
        g.add(corbel);
      });
      var balRailTop = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 0.16), woodWarmMat);
      balRailTop.position.set(-1.3, 4.32, 5.02);
      g.add(balRailTop);
      for (var br = -3.4; br <= 0.8; br += 0.6) {
        var bPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), woodWarmMat);
        bPost.position.set(br, 3.86, 5.02);
        g.add(bPost);
      }
      // 2F 阳台花槽盆栽
      var balPlanter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.36), woodDarkMat);
      balPlanter.position.set(-2.65, 3.61, 4.7);
      g.add(balPlanter);
      [-0.36, 0, 0.36].forEach(function (fx, fi) {
        var bush = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), leafBrightMat);
        bush.position.set(-2.65 + fx, 3.84, 4.7);
        var flw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mats.makeStylized(fi === 1 ? 0xff6b8b : 0xffe169, { roughness: 0.6 }));
        flw.position.set(-2.65 + fx, 4.0, 4.7);
        g.add(bush, flw);
      });
      col.addRotatedSurface(x, z, rotY, -3.55, 0.95, 3.2, 5.05, y + 3.45, y + 3.45, 'flat', 'house_xi_balcony');
      col.addRotatedBox(x, z, rotY, -3.65, 1.05, 4.92, 5.15, y + 3.4, y + 4.8, 'house_xi_bal_rail_f');
      col.addRotatedBox(x, z, rotY, -3.68, -3.48, 3.35, 5.1, y + 3.4, y + 4.8, 'house_xi_bal_rail_l');
      col.addRotatedBox(x, z, rotY, 0.88, 1.08, 3.35, 5.1, y + 3.4, y + 4.8, 'house_xi_bal_rail_r');

      var appleBadge = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), leafGreenMat);
      appleBadge.scale.set(1.05, 1.0, 0.35);
      appleBadge.position.set(-0.2, 4.65, 3.45);
      g.add(appleBadge);

      // 右侧经典突出敞开门廊：金黄拱顶 + 蓬松白羊毛门框 + 双蓝小羊角（内部中空可自由穿行进屋）
      var porchGroup = new THREE.Group();
      porchGroup.position.set(2.35, 0, 4.05);
      g.add(porchGroup);
      [-1.18, 1.18].forEach(function (px) {
        var pSide = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.1, 1.45), wallCreamMat);
        pSide.position.set(px, 1.65, 0);
        pSide.castShadow = true;
        porchGroup.add(pSide);
      });
      var pRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 1.85, 12, 1, false, 0, Math.PI), xiYellowRoofMat);
      pRoof.rotation.z = Math.PI * 0.5;
      pRoof.rotation.y = Math.PI * 0.5;
      pRoof.scale.set(1, 0.65, 1);
      pRoof.position.set(0, 3.15, 0.05);
      porchGroup.add(pRoof);
      for (var wf = 0; wf < 9; wf++) {
        var wa = (wf / 8) * Math.PI;
        var puff = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), wallWhiteMat);
        puff.position.set(Math.cos(wa) * 1.05, 1.95 + Math.sin(wa) * 0.95, 0.72);
        porchGroup.add(puff);
      }
      [-0.92, 0.92].forEach(function (hx) {
        var horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 7), xiHornBlueMat);
        horn.position.set(hx, 2.88, 0.78);
        horn.rotation.z = hx < 0 ? 0.58 : -0.58;
        porchGroup.add(horn);
      });

      // 屋檐下摇摆大金铃铛（保留 ringXiBell 交互）
      hangingBellPivot = new THREE.Group();
      hangingBellPivot.position.set(2.35, 5.45, 4.45);
      g.add(hangingBellPivot);
      hangingBellPivot.add(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.16), mats.makeStylized(0x2d8cf0, { roughness: 0.6 })));
      var bell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), brassGoldMat);
      bell.position.y = -0.48;
      hangingBellPivot.add(bell);

      addDetailedWindow(g, -2.35, 1.78, 3.44, 0, 0x8b5a2b, 0xffd447, false);
      addDetailedWindow(g, -0.35, 1.78, 3.44, 0, 0x8b5a2b, 0xff6b8b, false);

      addYardFence(g, 5.6, 7.6, 2.6, 0xfaf6ec);
      addMailbox(g, 2.8, 7.6, 0x3866c4);
      var mbBell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), brassGoldMat);
      mbBell.position.set(2.8, 1.05, 7.9);
      g.add(mbBell);

      var sign = createHouseSign('喜羊羊家', '可入内 · 双层洋房与2F阳台', '#fff4cc', '#6b4208', '#e5b84b');
      sign.position.set(-3.2, 0.05, 7.7);
      g.add(sign);

      var ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), mats.makeStylized(0xffffff, { roughness: 0.5, flatShading: true }));
      ball.position.set(-0.5, 0.3, 6.0);
      g.add(ball);
      for (var ci = 0; ci < 3; ci++) {
        var cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.54, 8), mats.makeStylized(0xff5238, { roughness: 0.7 }));
        cone.position.set(-1.6 + ci * 0.85, 0.27, 6.6);
        g.add(cone);
      }
    })();

    // 5.2 美羊羊家（-78, 40：全可进入双层粉红圆拱童话别墅 + 1F粉白条纹地毯沙发茶具鱼缸 + 2F粉床梳妆台双门衣柜）
    (function buildMeiHouse() {
      var x = -78, z = 40, y = col.getTerrainHeight(x, z), rotY = Math.PI - 0.28;
      var g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      root.add(g);

      var pinkRoofMat = mats.makeStylized(0xff9cc4, { roughness: 0.68 });
      var pinkDeepMat = mats.makeStylized(0xf26ea4, { roughness: 0.64 });
      var bowMat = mats.makeStylized(0xff4f96, { roughness: 0.58 });
      var meiInnerWallMat = mats.makeStylized(0xffffff, {
        map: mats.getMorningGloryWallpaperTexture(),
        roughness: 0.84
      }); // 原版1F淡蓝牵牛花藤壁纸

      var plinth = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.36, 7.4), pinkDeepMat);
      plinth.position.set(0.6, 0.18, 0);
      g.add(plinth);

      buildHollowHouseShell(g, x, z, rotY, y, {
        ox: -1.2, oz: -0.3, w: 7.2, d: 6.2, h: 6.0, y1: 0.36,
        doorX: 0.8, doorW: 1.75, doorH: 2.55,
        extMat: wallPinkMat, intMat: meiInnerWallMat,
        floorMat: pinkStripeMat, doorMat: pinkDeepMat,
        tag: 'house_mei'
      });
      addSecondFloorAndStairs(g, x, z, rotY, y, {
        ox: -1.2, oz: -0.3, w: 7.2, d: 6.2, y1: 0.36, y2: 3.45,
        floor2Mat: pinkStripeMat, stairMat: pinkRoofMat, railMat: pinkDeepMat, tag: 'house_mei'
      });

      // --- 美羊羊家 1F 方厅（粉黄条纹沙发 + 圆木茶几与紫茶壶粉茶杯 + 粉圆凳 + 金鱼缸 + 蝴蝶结挂画）---
      var mSofa = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 0.88), mats.makeStylized(0xff9ec4, { roughness: 0.85 }));
      mSofa.position.set(-3.45, 0.62, 0.45);
      mSofa.rotation.y = Math.PI * 0.5;
      g.add(mSofa);
      var mSofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 0.2), pinkDeepMat);
      mSofaBack.position.set(-3.82, 1.02, 0.45);
      mSofaBack.rotation.y = Math.PI * 0.5;
      g.add(mSofaBack);
      var mSofaCush = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.72), mats.makeStylized(0xffe17d, { roughness: 0.85 }));
      mSofaCush.position.set(-3.45, 0.94, 0.45);
      mSofaCush.rotation.y = Math.PI * 0.5;
      g.add(mSofaCush);
      [-0.48, 0.48].forEach(function (pz) {
        var mp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.makeStylized(0xffc2dc, { roughness: 0.88 }));
        mp.scale.set(0.65, 1.0, 1.1);
        mp.position.set(-3.58, 1.12, 0.45 + pz);
        g.add(mp);
      });
      var mTable = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.52, 14), woodWarmMat);
      mTable.position.set(-2.05, 0.62, 0.45);
      g.add(mTable);
      var mTeapot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.makeStylized(0x9b66d9, { roughness: 0.35 }));
      mTeapot.position.set(-2.05, 1.02, 0.45);
      g.add(mTeapot);
      [-0.36, 0.36].forEach(function (tz) {
        var mCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), pinkRoofMat);
        mCup.position.set(-2.05, 0.93, 0.45 + tz);
        var pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.38, 12), pinkRoofMat);
        pouf.position.set(-2.05, 0.55, 0.45 + tz * 2.75);
        g.add(mCup, pouf);
      });
      // 玻璃鱼缸角架 + 小金鱼与水草
      var fishStand = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.85, 10), wallWhiteMat);
      fishStand.position.set(1.55, 0.78, -0.5);
      g.add(fishStand);
      var fishBowl = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), mats.makeStylized(0x8ee8ff, { transparent: true, opacity: 0.62, roughness: 0.15 }));
      fishBowl.position.set(1.55, 1.48, -0.5);
      var goldfish = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mats.makeStylized(0xff7b29, { roughness: 0.4 }));
      goldfish.scale.set(1.4, 0.8, 0.7);
      goldfish.position.set(1.52, 1.5, -0.45);
      var waterPlant = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), leafBrightMat);
      waterPlant.position.set(1.62, 1.38, -0.55);
      g.add(fishBowl, goldfish, waterPlant);
      addFramedArt(g, -4.42, 2.08, 0.45, Math.PI * 0.5, 1.0, 0.78, mats.getPortraitTexture('mei'), pinkDeepMat);
      addCeilingLamp(g, -1.2, 3.35, 0.35, 0xff9cc4);

      // --- 美羊羊家 2F 粉色卧室（粉床黄被 + 金边镜梳妆台与香水瓶 + 翼纹粉拱衣柜 + 圆形地毯）---
      var mRug2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 18), mats.makeStylized(0xffe6f2, { roughness: 0.9 }));
      mRug2.position.set(-1.1, 3.47, 1.05);
      g.add(mRug2);
      var mBed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 2.25), pinkRoofMat);
      mBed.position.set(-3.15, 3.71, 1.05);
      g.add(mBed);
      var mHead = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.16, 14, 1, false, 0, Math.PI), pinkDeepMat);
      mHead.rotation.x = Math.PI * 0.5;
      mHead.position.set(-3.15, 4.18, -0.04);
      g.add(mHead);
      var mQuilt = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.45), mats.makeStylized(0xffe478, { roughness: 0.88 }));
      mQuilt.position.set(-3.15, 4.02, 1.35);
      g.add(mQuilt);
      var mPillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.48), wallWhiteMat);
      mPillow.position.set(-3.15, 4.08, 0.25);
      g.add(mPillow);
      var mNightstand = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.52), pinkRoofMat);
      mNightstand.position.set(-2.0, 3.72, 0.35);
      var mBedLamp = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.26, 10), mats.makeStylized(0xffc2dc, { emissive: 0xff8eb8, emissiveIntensity: 0.75 }));
      mBedLamp.position.set(-2.0, 4.22, 0.35);
      g.add(mNightstand, mBedLamp);
      // 粉色梳妆台 + 金框椭圆镜 + 3 瓶化妆品/香水 + 粉圆凳
      var vanity = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.78, 0.62), pinkRoofMat);
      vanity.position.set(0.95, 3.84, 1.95);
      g.add(vanity);
      var vMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 16), mats.makeStylized(0xdcf6ff, { roughness: 0.12, metalness: 0.65 }));
      vMirror.rotation.x = Math.PI * 0.5;
      vMirror.position.set(0.95, 4.72, 2.18);
      var vMirrorRim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.04, 8, 20), brassGoldMat);
      vMirrorRim.position.set(0.95, 4.72, 2.18);
      g.add(vMirror, vMirrorRim);
      [[-0.45, 0xff6b9d, 0.18], [-0.24, 0xc99eff, 0.14], [0.42, 0xffe17d, 0.16]].forEach(function (bf) {
        var bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, bf[2], 8), mats.makeStylized(bf[1], { roughness: 0.3 }));
        bottle.position.set(0.95 + bf[0], 4.23 + bf[2] * 0.5, 1.88);
        g.add(bottle);
      });
      var vStool = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.48, 10), pinkDeepMat);
      vStool.position.set(0.95, 3.69, 1.25);
      g.add(vStool);
      // 粉色双门拱顶衣柜（加圆拱皇冠顶 + 白色翅膀饰纹 + 金把手）
      var wardrobe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.15, 1.55), pinkDeepMat);
      wardrobe.position.set(1.75, 4.52, 0.35);
      var wCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.64, 14, 1, false, 0, Math.PI), pinkRoofMat);
      wCrown.rotation.z = Math.PI * 0.5;
      wCrown.scale.set(1, 0.52, 1);
      wCrown.position.set(1.75, 5.58, 0.35);
      g.add(wardrobe, wCrown);
      [-0.36, 0.36].forEach(function (wz) {
        var wingDec = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), wallWhiteMat);
        wingDec.scale.set(0.18, 0.65, 1.25);
        wingDec.position.set(1.39, 4.92, 0.35 + wz);
        var knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), brassGoldMat);
        knob.position.set(1.38, 4.48, 0.35 + (wz < 0 ? -0.1 : 0.1));
        g.add(wingDec, knob);
      });
      addCeilingLamp(g, -1.2, 6.26, 0.85, 0xff9cc4);

      var meiLight = QQG.LightPool.create(0xffe6f2, 0.9, 13);
      meiLight.position.set(-1.2, 3.1, -0.1);
      g.add(meiLight);

      // 主楼圆拱桶形粉红大屋顶（抬升至 y = 6.32）
      var archShape = new THREE.Shape();
      archShape.moveTo(-3.35, 0);
      archShape.absarc(0, 0, 3.35, Math.PI, 0, true);
      archShape.closePath();
      var mainArchGeo = new THREE.ExtrudeGeometry(archShape, { depth: 7.7, bevelEnabled: false });
      mainArchGeo.translate(0, 0, -3.85);
      var mainRoof = new THREE.Mesh(mainArchGeo, pinkRoofMat);
      mainRoof.rotation.y = Math.PI * 0.5;
      mainRoof.scale.set(1, 0.72, 1);
      mainRoof.position.set(-1.2, 6.28, -0.3);
      mainRoof.castShadow = true;
      g.add(mainRoof);

      var mDormer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 12, 1, false, 0, Math.PI), pinkRoofMat);
      mDormer.rotation.z = Math.PI * 0.5;
      mDormer.rotation.y = Math.PI * 0.5;
      mDormer.position.set(-1.6, 7.45, 2.0);
      g.add(mDormer);
      var mDormerGlass = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12, 0, Math.PI), windowWarmMat);
      mDormerGlass.position.set(-1.6, 7.45, 2.78);
      g.add(mDormerGlass);

      // 右翼同款圆拱粉顶副楼 + 精确 OBB 碰撞
      var wingBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.4, 5.2), wallPinkMat);
      wingBody.position.set(4.1, 2.06, 0.65);
      wingBody.castShadow = true;
      g.add(wingBody);
      var wingArchGeo = new THREE.ExtrudeGeometry(archShape, { depth: 5.7, bevelEnabled: false });
      wingArchGeo.translate(0, 0, -2.85);
      var wingRoof = new THREE.Mesh(wingArchGeo, pinkRoofMat);
      wingRoof.scale.set(0.72, 0.56, 1);
      wingRoof.position.set(4.1, 3.74, 0.65);
      wingRoof.castShadow = true;
      g.add(wingRoof);
      var wingAwning = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8, 0, Math.PI, 0, Math.PI * 0.5), pinkStripeMat);
      wingAwning.position.set(4.1, 2.75, 3.25);
      g.add(wingAwning);
      var wingWin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.55, 0.16), windowWarmMat);
      wingWin.position.set(4.1, 1.85, 3.26);
      g.add(wingWin);
      col.addRotatedBox(x, z, rotY, 2.0, 6.25, -2.0, 3.3, y - 0.5, y + 6.0, 'house_mei_wing');

      // 门楣巨型立体蝴蝶结 + 粉红砖烟囱 + 花园围栏玫瑰拱门
      var bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bowMat);
      bowCenter.position.set(-0.4, 3.35, 2.95);
      g.add(bowCenter);
      [-0.65, 0.65].forEach(function (bx) {
        var wing = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), bowMat);
        wing.scale.set(1.25, 0.82, 0.42);
        wing.position.set(-0.4 + bx, 3.35, 2.92);
        g.add(wing);
      });
      var mChim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 0.85), mats.makeStylized(0xc98a74, { roughness: 0.85 }));
      mChim.position.set(1.3, 7.75, -1.4);
      g.add(mChim);
      var mChimCap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.25, 1.05), pinkDeepMat);
      mChimCap.position.set(1.3, 8.72, -1.4);
      g.add(mChimCap);

      addDetailedWindow(g, -2.95, 1.85, 2.86, 0, 0x8b5a2b, 0xff4f96, false);
      addDetailedWindow(g, -1.55, 4.65, 2.86, 0, 0x8b5a2b, 0xff8eb8, false);

      addYardFence(g, 6.6, 7.4, 2.8, 0xffffff);
      addMailbox(g, 2.7, 7.2, 0xff8eb8);
      var roseArch = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.14, 8, 18, Math.PI), leafGreenMat);
      roseArch.position.set(0, 1.65, 7.2);
      g.add(roseArch);
      [-1.85, 1.85].forEach(function (ax) {
        var ap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 6), wallWhiteMat);
        ap.position.set(ax, 0.85, 7.2);
        g.add(ap);
      });
      var sign = createHouseSign('美羊羊家', '可入内 · 双层粉嫩童话别墅', '#ffd9eb', '#8c1d50', '#ff5ca0');
      sign.position.set(-3.6, 0.05, 7.4);
      g.add(sign);
    })();

    // 5.3 懒羊羊家（-94, 34：全可进入双层白枕头屋 + 1F大圆木零食餐桌与爆满零食柜 + 2F蓝床抱枕与冰激凌卷顶衣柜）
    (function buildLanHouse() {
      var x = -94, z = 34, y = col.getTerrainHeight(x, z), rotY = Math.PI * 0.72;
      var g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      root.add(g);

      var lanBrownRoofMat = mats.makeStylized(0x9e5e38, { roughness: 0.82 });
      var lanBeigeMat = mats.makeStylized(0xf7df9c, { roughness: 0.84 });
      var lanPillowMat = mats.makeStylized(0xf9f9fc, { roughness: 0.72 });
      var lanInnerMat = mats.makeStylized(0xfff6dd, { roughness: 0.84 });

      buildHollowHouseShell(g, x, z, rotY, y, {
        ox: -1.3, oz: 0, w: 7.2, d: 6.0, h: 6.0, y1: 0.36,
        doorX: -1.65, doorW: 1.75, doorH: 2.5,
        extMat: lanBeigeMat, intMat: lanInnerMat,
        doorMat: mats.makeStylized(0xc29864, { roughness: 0.8 }),
        tag: 'house_lan'
      });
      addSecondFloorAndStairs(g, x, z, rotY, y, {
        ox: -1.3, oz: 0, w: 7.2, d: 6.0, y1: 0.36, y2: 3.45,
        stairMat: woodWarmMat, railMat: lanBrownRoofMat, tag: 'house_lan'
      });

      // --- 懒羊羊家 1F 零食餐厅（蓝白织纹格仔圆地毯 + 6人带靠背圆木餐桌 + 青草蛋糕草莓布丁 + 爆满零食柜 + 挂钟）---
      var lanRugMat = mats.makeStylized(0xffffff, {
        map: mats.getPlaidRugTexture('#eef7ff', 'rgba(84,168,245,0.45)', 'rgba(38,108,186,0.5)'),
        roughness: 0.9
      });
      var lanRug = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.04, 22), lanRugMat);
      lanRug.position.set(-0.7, 0.38, 0.65);
      g.add(lanRug);
      var lanTable = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.12, 18), woodWarmMat);
      lanTable.position.set(-0.7, 1.15, 0.65);
      g.add(lanTable);
      var lanTableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.76, 8), woodDarkMat);
      lanTableLeg.position.set(-0.7, 0.74, 0.65);
      g.add(lanTableLeg);
      for (var lc = 0; lc < 6; lc++) {
        var la = (lc / 6) * Math.PI * 2 + 0.25;
        var chG = new THREE.Group();
        chG.position.set(-0.7 + Math.cos(la) * 1.48, 0.36, 0.65 + Math.sin(la) * 1.48);
        chG.rotation.y = -la + Math.PI * 0.5;
        var seat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.44, 8), woodWarmMat);
        seat.position.y = 0.22;
        var back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.08), woodDarkMat);
        back.position.set(0, 0.66, 0.22);
        chG.add(seat, back);
        g.add(chG);
      }
      // 桌上青草蛋糕塔 + 3 套餐盘 + 草莓布丁
      var lc1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.24, 10), leafBrightMat);
      lc1.position.set(-0.7, 1.32, 0.65);
      var lc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.18, 10), wallWhiteMat);
      lc2.position.set(-0.7, 1.52, 0.65);
      var lcBerry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mats.makeStylized(0xff425c, { roughness: 0.45 }));
      lcBerry.position.set(-0.7, 1.66, 0.65);
      g.add(lc1, lc2, lcBerry);
      for (var lp2 = 0; lp2 < 3; lp2++) {
        var pa = (lp2 / 3) * Math.PI * 2;
        var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.03, 10), wallWhiteMat);
        plate.position.set(-0.7 + Math.cos(pa) * 0.72, 1.22, 0.65 + Math.sin(pa) * 0.72);
        g.add(plate);
      }
      var pudding = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.15, 10), mats.makeStylized(0xffe17d, { roughness: 0.4 }));
      pudding.position.set(-1.35, 1.29, 0.92);
      g.add(pudding);

      // 爆满蓝色零食柜（东侧内墙）+ 柜顶堆叠饼干罐 + 西墙挂钟
      var snackCab = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.2, 2.2), mats.makeStylized(0x5299e6, { roughness: 0.72 }));
      snackCab.position.set(1.58, 1.46, 0.6);
      g.add(snackCab);
      [0xffd447, 0xff6b8b, 0x7ce872, 0xff9f43].forEach(function (sc, si) {
        var sBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.34), mats.makeStylized(sc, { roughness: 0.65 }));
        sBox.position.set(1.25, 0.95 + (si % 2) * 0.65, 0.05 + si * 0.36);
        g.add(sBox);
      });
      [[-0.55, 0xff6b8b], [0.05, 0xffd447], [0.6, 0x7ce872]].forEach(function (ct) {
        var tin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), mats.makeStylized(ct[1], { roughness: 0.5 }));
        tin.position.set(1.55, 2.69, 0.6 + ct[0]);
        g.add(tin);
      });
      var lanClock = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16), brassGoldMat);
      lanClock.rotation.z = Math.PI * 0.5;
      lanClock.position.set(-4.52, 2.35, 0.65);
      var lanClockFace = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), wallWhiteMat);
      lanClockFace.rotation.y = Math.PI * 0.5;
      lanClockFace.position.set(-4.47, 2.35, 0.65);
      g.add(lanClock, lanClockFace);
      addCeilingLamp(g, -0.9, 3.35, 0.65, 0xffd447);

      // --- 懒羊羊家 2F 巨型枕头卧室（天蓝大床 + 黄白条纹抱枕 + 夜宵床头柜 + 冰激凌卷顶衣柜 + 专属挂画）---
      var lanRug2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 18), mats.makeStylized(0xfff4d6, { roughness: 0.9 }));
      lanRug2.position.set(-1.2, 3.47, 0.95);
      g.add(lanRug2);
      var lanBed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 2.35), mats.makeStylized(0x5eb8ff, { roughness: 0.82 }));
      lanBed.position.set(-3.15, 3.71, 1.05);
      g.add(lanBed);
      var bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 12), yellowStripeMat);
      bolster.rotation.z = Math.PI * 0.5;
      bolster.position.set(-3.15, 4.15, 0.28);
      g.add(bolster);
      // 床头夜宵桌（曲奇盘 + 牛奶杯）
      var lanNs = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.52), woodWarmMat);
      lanNs.position.set(-1.95, 3.72, 0.35);
      var snackPl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.03, 10), wallWhiteMat);
      snackPl.position.set(-1.95, 4.01, 0.42);
      var milkCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.14, 8), wallWhiteMat);
      milkCup.position.set(-1.82, 4.06, 0.24);
      g.add(lanNs, snackPl, milkCup);
      // 标志性“冰激凌卷顶”黄边大木衣柜 + 金色双门把手
      var lanWardrobe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.0, 1.45), mats.makeStylized(0xe5b25d, { roughness: 0.76 }));
      lanWardrobe.position.set(1.55, 4.45, 0.85);
      g.add(lanWardrobe);
      [-0.14, 0.14].forEach(function (kz) {
        var knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), brassGoldMat);
        knob.position.set(1.16, 4.45, 0.85 + kz);
        g.add(knob);
      });
      for (var sw = 0; sw < 3; sw++) {
        var swirl = new THREE.Mesh(new THREE.TorusGeometry(0.32 - sw * 0.08, 0.1, 8, 14), lanPillowMat);
        swirl.rotation.x = Math.PI * 0.5;
        swirl.position.set(1.55, 5.52 + sw * 0.18, 0.85);
        g.add(swirl);
      }
      var lanDesk = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.76, 0.68), woodWarmMat);
      lanDesk.position.set(-0.85, 3.83, 2.15);
      g.add(lanDesk);
      var lanLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mats.makeStylized(0xffe57f, { emissive: 0xffc83d, emissiveIntensity: 0.88 }));
      lanLamp.position.set(-0.45, 4.42, 2.15);
      g.add(lanLamp);
      addFramedArt(g, -4.52, 4.95, 1.05, Math.PI * 0.5, 1.0, 0.78, mats.getPortraitTexture('lan'), woodWarmMat);
      addCeilingLamp(g, -1.2, 6.26, 0.85, 0xffe57f);

      var lanLight = QQG.LightPool.create(0xffefc8, 0.9, 13);
      lanLight.position.set(-1.3, 3.1, 0.2);
      g.add(lanLight);

      // 标志性棕色弧形门廊雨篷 + 巨型白枕头屋顶外罩（覆盖 2F 顶部不遮挡内部）
      var porchArc = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1.55, 16, 1, false, 0, Math.PI), lanBrownRoofMat);
      porchArc.rotation.z = Math.PI * 0.5;
      porchArc.rotation.y = Math.PI * 0.5;
      porchArc.scale.set(1, 0.35, 1);
      porchArc.position.set(-1.3, 2.95, 3.1);
      porchArc.castShadow = true;
      g.add(porchArc);

      var pillowTop = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 7.5, 14, 1, false, 0, Math.PI), lanPillowMat);
      pillowTop.rotation.z = Math.PI * 0.5;
      pillowTop.scale.set(1, 0.42, 1);
      pillowTop.position.set(-1.3, 6.28, 0);
      pillowTop.castShadow = true;
      g.add(pillowTop);
      [[-4.85, 6.55], [2.25, 6.55]].forEach(function (pc) {
        var pEar = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), lanPillowMat);
        pEar.scale.set(1.1, 0.85, 1.6);
        pEar.position.set(pc[0], pc[1], 0);
        g.add(pEar);
      });
      var pAwning = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 8, 0, Math.PI, 0, Math.PI * 0.5), yellowStripeMat);
      pAwning.scale.set(1.05, 0.58, 0.72);
      pAwning.position.set(-1.3, 5.85, 3.05);
      g.add(pAwning);
      var pWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.45, 0.16), windowWarmMat);
      pWin.position.set(-1.3, 5.1, 3.04);
      g.add(pWin);

      // 右侧棕色弧顶副楼 + 斜立烟囱 + 歪扭天线 + 精确 OBB 碰撞
      var wing1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.7, 4.8), lanBeigeMat);
      wing1.position.set(4.6, 1.38, -0.2);
      wing1.castShadow = true;
      g.add(wing1);
      var wingRoof = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 5.0, 14, 1, false, 0, Math.PI), lanBrownRoofMat);
      wingRoof.rotation.z = Math.PI * 0.5;
      wingRoof.scale.set(1, 0.65, 1);
      wingRoof.position.set(4.6, 2.7, -0.2);
      wingRoof.castShadow = true;
      g.add(wingRoof);
      var wChim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.95), stoneLightMat);
      wChim.position.set(5.3, 4.7, -0.5);
      wChim.rotation.z = -0.22;
      g.add(wChim);
      var antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6), ironDarkMat);
      antenna.position.set(3.4, 4.9, -0.2);
      antenna.rotation.z = -0.28;
      g.add(antenna);
      col.addRotatedBox(x, z, rotY, 2.3, 6.95, -2.65, 2.25, y - 0.5, y + 5.5, 'house_lan_wing');

      addYardFence(g, 7.2, 7.4, 2.8, 0xfff0b8);
      addMailbox(g, 2.6, 7.2, 0xffb833);
      [[-4.8, 5.8, 0xff6b8b], [4.8, 5.8, 0x4fc3f7]].forEach(function (lp) {
        var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 6), wallWhiteMat);
        stick.position.set(lp[0], 0.92, lp[1]);
        g.add(stick);
        var candy = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14), mats.makeStylized(lp[2], { roughness: 0.45 }));
        candy.rotation.x = Math.PI * 0.5;
        candy.position.set(lp[0], 1.98, lp[1]);
        g.add(candy);
      });
      var sign = createHouseSign('懒羊羊家', '可入内 · 零食餐厅与枕头卧室', '#fff0a8', '#7a4408', '#f09b22');
      sign.position.set(-3.5, 0.05, 7.4);
      g.add(sign);
    })();

    // 5.4 沸羊羊家（-106, 20：全可进入双层热血健身屋 + 1F电视机晾衣架客厅 + 2F床头迷你篮球框与哑铃杠铃健身卧室）
    (function buildFeiHouse() {
      var x = -106, z = 20, y = col.getTerrainHeight(x, z), rotY = Math.PI * 0.46;
      var g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      root.add(g);

      var feiBlueRoofMat = mats.makeStylized(0xffffff, {
        map: mats.getRoofTileTexture('#4a7aa8', 'rgba(22, 46, 76, 0.36)'),
        roughness: 0.76
      });
      var feiWallMat = mats.makeStylized(0xffffff, {
        map: mats.getPlasterTexture('#e8edf5', 'rgba(84, 100, 124, 0.10)', false),
        roughness: 0.86
      });

      var plinth = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.36, 7.0), stoneDarkMat);
      plinth.position.set(0.9, 0.18, 0);
      g.add(plinth);

      buildHollowHouseShell(g, x, z, rotY, y, {
        ox: -0.9, oz: 0, w: 7.2, d: 6.4, h: 6.0, y1: 0.36,
        doorX: 0.3, doorW: 1.8, doorH: 2.55,
        extMat: feiWallMat, intMat: wallCreamMat,
        doorMat: mats.makeStylized(0xc7bcb0, { roughness: 0.76 }),
        tag: 'house_fei'
      });
      addSecondFloorAndStairs(g, x, z, rotY, y, {
        ox: -0.9, oz: 0, w: 7.2, d: 6.4, y1: 0.36, y2: 3.45,
        stairMat: woodDarkMat, railMat: woodWarmMat, tag: 'house_fei'
      });

      // --- 沸羊羊家 1F 客厅（橙蓝格仔地毯 + 运动沙发茶几水壶 + 兔耳天线复古电视机 + 挂球衣晾衣架 + 运动海报）---
      var fRugMat = mats.makeStylized(0xffffff, {
        map: mats.getPlaidRugTexture('#fff0e5', 'rgba(255,138,76,0.45)', 'rgba(56,120,196,0.42)'),
        roughness: 0.88
      });
      var fRug = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.04, 20), fRugMat);
      fRug.position.set(-1.3, 0.38, 0.75);
      g.add(fRug);
      var fTvStand = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.55), woodDarkMat);
      fTvStand.position.set(-3.55, 0.67, 0.75);
      fTvStand.rotation.y = Math.PI * 0.5;
      g.add(fTvStand);
      var fTv = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.42), mats.makeStylized(0x3a4358, { roughness: 0.5 }));
      fTv.position.set(-3.55, 1.32, 0.75);
      fTv.rotation.y = Math.PI * 0.5;
      g.add(fTv);
      // 复古兔耳 V 形天线
      [-0.22, 0.22].forEach(function (az) {
        var ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.52, 6), metalSilverMat);
        ant.position.set(-3.55, 1.88, 0.75 + az);
        ant.rotation.x = az < 0 ? -0.45 : 0.45;
        g.add(ant);
      });
      var fScreen = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.52, 0.06), mats.makeStylized(0x6ecbff, { emissive: 0x3b9eff, emissiveIntensity: 0.5 }));
      fScreen.position.set(-3.32, 1.32, 0.75);
      fScreen.rotation.y = Math.PI * 0.5;
      g.add(fScreen);
      // 面向电视的深蓝运动沙发 + 茶几与运动水壶
      var fSofa = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.85), mats.makeStylized(0x3878c4, { roughness: 0.85 }));
      fSofa.position.set(-0.35, 0.6, 0.75);
      fSofa.rotation.y = Math.PI * 0.5;
      var fSofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.58, 0.2), mats.makeStylized(0x285a96, { roughness: 0.85 }));
      fSofaBack.position.set(0.02, 0.98, 0.75);
      fSofaBack.rotation.y = Math.PI * 0.5;
      var fTable = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 1.05), woodWarmMat);
      fTable.position.set(-1.65, 0.57, 0.75);
      var fBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), mats.makeStylized(0x38a3ff, { roughness: 0.35 }));
      fBottle.position.set(-1.65, 0.9, 0.92);
      g.add(fSofa, fSofaBack, fTable, fBottle);
      // 晾衣架 + 晾挂红色运动球衣
      var dryRack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 1.4), metalSilverMat);
      dryRack.position.set(2.05, 1.12, 0.75);
      var jersey = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.52), mats.makeStylized(0xff4d4d, { roughness: 0.85 }));
      jersey.position.set(2.05, 1.48, 0.75);
      g.add(dryRack, jersey);
      addFramedArt(g, -4.12, 2.38, 0.75, Math.PI * 0.5, 1.05, 0.78, mats.getPortraitTexture('fei'), woodDarkMat);
      addCeilingLamp(g, -0.9, 3.35, 0.75, 0xff8a4c);

      // --- 沸羊羊家 2F 室内健身卧室（带红方框与白球网迷你篮球框 + 运动大床 + 红拳击手套训练台 + 哑铃杠铃架）---
      var fBed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.52, 2.3), mats.makeStylized(0x3878c4, { roughness: 0.8 }));
      fBed.position.set(-2.85, 3.71, 1.15);
      g.add(fBed);
      var fQuilt = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.45), mats.makeStylized(0xff7849, { roughness: 0.85 }));
      fQuilt.position.set(-2.85, 4.02, 1.45);
      var fPillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.48), wallWhiteMat);
      fPillow.position.set(-2.85, 4.08, 0.35);
      g.add(fQuilt, fPillow);
      // 床头正上方迷你篮球框（含红投篮方框与白色篮网！）
      var miniBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.08), wallWhiteMat);
      miniBoard.position.set(-2.85, 5.25, 0.08);
      var miniSq = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.02), mats.makeStylized(0xff5238, { roughness: 0.5 }));
      miniSq.position.set(-2.85, 5.18, 0.13);
      var miniSqIn = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.02), wallWhiteMat);
      miniSqIn.position.set(-2.85, 5.18, 0.145);
      g.add(miniBoard, miniSq, miniSqIn);
      var miniRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), mats.makeStylized(0xff5238, { roughness: 0.4 }));
      miniRim.rotation.x = Math.PI * 0.5;
      miniRim.position.set(-2.85, 5.02, 0.36);
      var miniNet = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.34, 10, 1, true), mats.makeStylized(0xffffff, { wireframe: true, transparent: true, opacity: 0.85 }));
      miniNet.position.set(-2.85, 4.84, 0.36);
      g.add(miniRim, miniNet);
      // 2F 训练台 + 一对亮红拳击手套 + 银色水壶
      var fBench2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.76, 0.62), woodDarkMat);
      fBench2.position.set(1.42, 3.83, 0.35);
      g.add(fBench2);
      [-0.22, 0.16].forEach(function (gx2) {
        var glove = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mats.makeStylized(0xd92b2b, { roughness: 0.42 }));
        glove.scale.set(1.2, 0.9, 1.1);
        glove.position.set(1.42 + gx2, 4.32, 0.35);
        g.add(glove);
      });
      var flask = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), metalSilverMat);
      flask.position.set(1.85, 4.33, 0.32);
      g.add(flask);
      // 室内哑铃与杠铃架 + 篮球
      var dumbBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8), metalSilverMat);
      dumbBar.rotation.z = Math.PI * 0.5;
      dumbBar.position.set(1.15, 3.72, 1.45);
      g.add(dumbBar);
      [0.45, 1.85].forEach(function (dx) {
        var dp = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), ironDarkMat);
        dp.rotation.z = Math.PI * 0.5;
        dp.position.set(dx, 3.72, 1.45);
        g.add(dp);
      });
      var bball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mats.makeStylized(0xff7838, { roughness: 0.6 }));
      bball.position.set(0.35, 3.69, 2.35);
      g.add(bball);
      addCeilingLamp(g, -0.9, 6.26, 1.05, 0x3878c4);

      var feiLight = QQG.LightPool.create(0xffe9cc, 0.88, 13);
      feiLight.position.set(-0.9, 3.1, 0.3);
      g.add(feiLight);

      // 蓝灰厚檐人字大坡顶（抬升至 y = 6.32）+ 五边形徽章窗
      var fRoofShape = new THREE.Shape();
      fRoofShape.moveTo(-4.45, 0);
      fRoofShape.lineTo(0, 3.05);
      fRoofShape.lineTo(4.45, 0);
      fRoofShape.closePath();
      var fRoofGeo = new THREE.ExtrudeGeometry(fRoofShape, { depth: 7.6, bevelEnabled: false });
      fRoofGeo.translate(0, 0, -3.8);
      var roof = new THREE.Mesh(fRoofGeo, feiBlueRoofMat);
      roof.position.set(-0.9, 6.28, 0);
      roof.castShadow = true;
      g.add(roof);

      var pentFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.22, 5), mats.makeStylized(0x6b4c7a, { roughness: 0.72 }));
      pentFrame.rotation.x = Math.PI * 0.5;
      pentFrame.position.set(-0.9, 7.65, 3.78);
      g.add(pentFrame);
      var pentGlass = new THREE.Mesh(new THREE.CircleGeometry(0.58, 5), windowWarmMat);
      pentGlass.position.set(-0.9, 7.65, 3.9);
      g.add(pentGlass);

      // 右侧蓝灰坡檐平房副翼 + 精确 OBB 碰撞
      var wingBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.1, 5.2), feiWallMat);
      wingBody.position.set(4.8, 1.9, -0.2);
      wingBody.castShadow = true;
      g.add(wingBody);
      var wingRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.75, 5.8), feiBlueRoofMat);
      wingRoof.position.set(4.8, 3.68, -0.2);
      wingRoof.castShadow = true;
      g.add(wingRoof);
      addDetailedWindow(g, 4.8, 1.95, 2.44, 0, 0x6b4426, 0x52a8ff, false);
      col.addRotatedBox(x, z, rotY, 2.7, 6.95, -2.85, 2.45, y - 0.5, y + 5.0, 'house_fei_wing');

      // 二楼外挑木栏杆 + 正面窗 + 烟囱
      var fBalFloor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.26, 1.25), woodDarkMat);
      fBalFloor.position.set(-0.9, 3.45, 3.78);
      g.add(fBalFloor);
      var fBalTop = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.2, 0.2), woodWarmMat);
      fBalTop.position.set(-0.9, 4.35, 4.32);
      g.add(fBalTop);
      addDetailedWindow(g, -0.9, 4.85, 3.24, 0, 0x6b4426, 0xff8a4c, false);
      addDetailedWindow(g, -2.95, 1.78, 3.24, 0, 0x6b4426, 0xff8a4c, false);

      var chim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.95), stoneDarkMat);
      chim.position.set(-3.4, 7.75, -1.2);
      g.add(chim);

      addYardFence(g, 7.2, 7.4, 2.8, 0xb87a44);
      addMailbox(g, 2.5, 7.2, 0x4a7aa8);
      var sign = createHouseSign('沸羊羊家', '可入内 · 双层热血健身卧室', '#d9ecff', '#1c3e66', '#4a7aa8');
      sign.position.set(-3.4, 0.05, 7.4);
      g.add(sign);

      // 户外完整健身区：杠铃卧推架 + 摇摆红沙袋（保留 punchFeiBag 交互）
      var gymGroup = new THREE.Group();
      gymGroup.position.set(2.4, 0, 5.2);
      g.add(gymGroup);
      [-0.78, 0.78].forEach(function (rx) {
        var rack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), ironDarkMat);
        rack.position.set(rx, 0.7, 0);
        gymGroup.add(rack);
      });
      var benchPad = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.55), mats.makeStylized(0x2d8cf0, { roughness: 0.75 }));
      benchPad.position.set(0, 0.55, 0.3);
      gymGroup.add(benchPad);
      var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), metalSilverMat);
      bar.rotation.z = Math.PI * 0.5;
      bar.position.y = 1.32;
      gymGroup.add(bar);
      [-1.05, 1.05].forEach(function (wx) {
        var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 12), ironDarkMat);
        plate.rotation.z = Math.PI * 0.5;
        plate.position.set(wx, 1.32, 0);
        gymGroup.add(plate);
      });

      var bagPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), woodDarkMat);
      bagPost.position.set(2.1, 1.4, -0.5);
      gymGroup.add(bagPost);
      var bagArm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.14), woodDarkMat);
      bagArm.position.set(1.65, 2.72, -0.5);
      gymGroup.add(bagArm);
      punchingBagPivot = new THREE.Group();
      punchingBagPivot.position.set(1.28, 2.65, -0.5);
      gymGroup.add(punchingBagPivot);
      var bag = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 10), mats.makeStylized(0xd93829, { roughness: 0.7 }));
      bag.position.y = -0.85;
      punchingBagPivot.add(bag);
    })();

    // 5.5 暖羊羊家（-80, 21：全可进入薄荷奶油花园茶屋 + 暖光台灯书桌 + 花果茶几 + 温馨紫粉小床 + 图书架）
    (function buildNuanHouse() {
      var x = -80, z = 21, y = col.getTerrainHeight(x, z), rotY = Math.PI - 0.55;
      var g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      root.add(g);

      var lavRoofMat = mats.makeStylized(0xffffff, {
        map: mats.getRoofTileTexture('#a37be8', 'rgba(72, 42, 128, 0.34)'),
        roughness: 0.74
      });
      var nuanInnerMat = mats.makeStylized(0xf9f2ff, { roughness: 0.84 });

      var plinth = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.36, 7.0), stoneLightMat);
      plinth.position.y = 0.18;
      g.add(plinth);

      buildHollowHouseShell(g, x, z, rotY, y, {
        ox: 0, oz: 0, w: 7.2, d: 6.4, h: 4.5, y1: 0.36,
        doorX: 0, doorW: 1.75, doorH: 2.55,
        extMat: wallMintMat, intMat: nuanInnerMat,
        doorMat: mats.makeStylized(0x5bb87c, { roughness: 0.75 }),
        tag: 'house_nuan'
      });

      // --- 暖羊羊家室内温馨茶屋与卧室（紫格地毯 + 满书图书架 + 班长书桌椅日记 + 双座花茶席 + 角落花盆 + 荣誉奖状）---
      var nRugMat = mats.makeStylized(0xffffff, {
        map: mats.getPlaidRugTexture('#f3ebff', 'rgba(176,142,240,0.38)', 'rgba(118,86,196,0.42)'),
        roughness: 0.9
      });
      var nRug = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.04, 22), nRugMat);
      nRug.position.set(0, 0.38, 0.35);
      g.add(nRug);
      // 班长温馨紫粉小床（西侧）
      var nBed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.52, 2.25), mats.makeStylized(0xb794f4, { roughness: 0.82 }));
      nBed.position.set(-2.3, 0.62, -1.25);
      g.add(nBed);
      var nQuilt = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.45), mats.makeStylized(0xffb3d1, { roughness: 0.88 }));
      nQuilt.position.set(-2.3, 0.93, -0.95);
      g.add(nQuilt);
      var nPillow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.48), wallWhiteMat);
      nPillow.position.set(-2.3, 0.99, -2.05);
      g.add(nPillow);
      // 暖光台灯书桌 + 书桌椅 + 翻开的班长日记本 + 满载图书架
      var nDesk = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.78, 0.75), woodWarmMat);
      nDesk.position.set(2.15, 0.75, -2.15);
      g.add(nDesk);
      var nDeskChair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mats.makeStylized(0xb794f4, { roughness: 0.82 }));
      nDeskChair.position.set(2.15, 0.59, -1.42);
      var nDiary = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.32), wallWhiteMat);
      nDiary.position.set(1.88, 1.16, -2.12);
      g.add(nDeskChair, nDiary);
      var nLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.36, 12), mats.makeStylized(0xffe599, { emissive: 0xffc845, emissiveIntensity: 0.9 }));
      nLampShade.position.set(2.52, 1.48, -2.15);
      g.add(nLampShade);
      var nShelf = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.1, 1.85), woodWarmMat);
      nShelf.position.set(2.98, 1.41, 0.55);
      g.add(nShelf);
      [0xff8eb8, 0x74c0ff, 0xffe169].forEach(function (bc, bi) {
        var rowB = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 1.45), mats.makeStylized(bc, { roughness: 0.7 }));
        rowB.position.set(2.86, 0.85 + bi * 0.56, 0.55);
        g.add(rowB);
      });
      // 中央花果茶几 + 粉色茶壶蛋糕双茶杯 + 左右紫垫茶椅
      var inTeaTable = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.62, 14), wallWhiteMat);
      inTeaTable.position.set(0, 0.67, 0.35);
      g.add(inTeaTable);
      var inTeapot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.makeStylized(0xff7eb3, { roughness: 0.38 }));
      inTeapot.position.set(-0.22, 1.12, 0.35);
      g.add(inTeapot);
      var inCake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.18, 10), leafBrightMat);
      inCake.position.set(0.25, 1.07, 0.35);
      g.add(inCake);
      [-1.08, 1.08].forEach(function (tx) {
        var tcSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.44, 10), mats.makeStylized(0xc7a8ff, { roughness: 0.85 }));
        tcSeat.position.set(tx, 0.58, 0.35);
        var tcBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.46), woodWarmMat);
        tcBack.position.set(tx + (tx < 0 ? -0.26 : 0.26), 0.96, 0.35);
        var tCup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.09, 8), mats.makeStylized(0xff9cc4, { roughness: 0.4 }));
        tCup.position.set(tx * 0.36, 1.03, 0.62);
        g.add(tcSeat, tcBack, tCup);
      });
      // 两侧角落盆栽花卉 + “模范班长”荣誉奖状 + 花环 + 吊灯
      [-2.68, 2.68].forEach(function (fx) {
        var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 10), mats.makeStylized(0xd98a5b, { roughness: 0.8 }));
        pot.position.set(fx, 0.57, 2.18);
        var bush = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), leafBrightMat);
        bush.position.set(fx, 0.98, 2.18);
        var blossom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), mats.makeStylized(0xff7eb3, { roughness: 0.6 }));
        blossom.position.set(fx, 1.24, 2.18);
        g.add(pot, bush, blossom);
      });
      addFramedArt(g, -3.22, 2.15, -1.25, Math.PI * 0.5, 1.05, 0.78, mats.getPortraitTexture('nuan'), brassGoldMat);
      var nWreathIn = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 8, 16), mats.makeStylized(0xff6b8b, { roughness: 0.7 }));
      nWreathIn.position.set(0, 2.85, -2.84);
      g.add(nWreathIn);
      addCeilingLamp(g, 0, 4.78, 0.25, 0xd8c4ff);

      var nuanLight = QQG.LightPool.create(0xfff0e6, 0.9, 13);
      nuanLight.position.set(0, 3.65, 0);
      g.add(nuanLight);

      // 淡紫瓦片人字双坡屋顶 + 阁楼小窗 + 烟囱
      var nRoofShape = new THREE.Shape();
      nRoofShape.moveTo(-4.15, 0);
      nRoofShape.quadraticCurveTo(0, 3.0, 0, 3.0);
      nRoofShape.quadraticCurveTo(0, 3.0, 4.15, 0);
      nRoofShape.closePath();
      var nRoofGeo = new THREE.ExtrudeGeometry(nRoofShape, { depth: 7.9, bevelEnabled: false });
      nRoofGeo.translate(0, 0, -3.95);
      var roof = new THREE.Mesh(nRoofGeo, lavRoofMat);
      roof.rotation.y = Math.PI * 0.5;
      roof.position.y = 4.82;
      roof.castShadow = true;
      g.add(roof);

      var nDormer = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 1.4), wallMintMat);
      nDormer.position.set(0, 6.0, 2.05);
      g.add(nDormer);
      var nDormerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.9, 4), lavRoofMat);
      nDormerRoof.rotation.y = Math.PI * 0.25;
      nDormerRoof.position.set(0, 7.08, 2.05);
      g.add(nDormerRoof);
      var nDormerGlass = new THREE.Mesh(new THREE.CircleGeometry(0.48, 12), windowWarmMat);
      nDormerGlass.position.set(0, 6.0, 2.78);
      g.add(nDormerGlass);

      var chim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.0, 0.82), brickMat);
      chim.position.set(2.1, 6.7, -1.2);
      g.add(chim);

      // 木质雨檐门廊（门洞完全敞开）
      [-1.35, 1.35].forEach(function (px) {
        var pp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.1, 8), wallWhiteMat);
        pp.position.set(px, 1.75, 4.28);
        g.add(pp);
      });
      var porchRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 1.65), lavRoofMat);
      porchRoof.position.set(0, 3.35, 3.8);
      porchRoof.rotation.x = 0.24;
      g.add(porchRoof);
      var wreath = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 6, 12), mats.makeStylized(0xff6b8b, { roughness: 0.7 }));
      wreath.position.set(0, 3.05, 3.35);
      g.add(wreath);

      addDetailedWindow(g, -2.2, 2.55, 3.24, 0, 0x7b5cc4, 0xffd447, false);
      addDetailedWindow(g, 2.2, 2.55, 3.24, 0, 0x7b5cc4, 0xff7eb3, false);

      addYardFence(g, 5.2, 6.8, 2.4, 0xeefaf2);
      addMailbox(g, 2.4, 6.8, 0xa37be8);
      var sign = createHouseSign('暖羊羊家', '可入内 · 温柔班长花园茶屋', '#e6dcff', '#45247a', '#8c66d9');
      sign.position.set(-2.9, 0.05, 7.0);
      g.add(sign);

      var gardenFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.34, 1.35), woodWarmMat);
      gardenFrame.position.set(2.4, 0.17, 5.1);
      g.add(gardenFrame);
      for (var gx = -0.8; gx <= 0.8; gx += 0.8) {
        var veg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), leafBrightMat);
        veg.position.set(2.4 + gx, 0.44, 5.1);
        g.add(veg);
      }
    })();

    // ------------------------------------------------------------------
    // 6. 村内石板路网 + 10 盏复古路灯 + 村内童话树影与百花丛（全部 InstancedMesh 合批）
    // ------------------------------------------------------------------
    var steppingStones = [];
    function addStonePath(x0, z0, x1, z1, step) {
      var dist = Math.hypot(x1 - x0, z1 - z0);
      var count = Math.max(2, Math.floor(dist / (step || 1.65)));
      for (var i = 0; i <= count; i++) {
        var t = i / count;
        var sx = x0 + (x1 - x0) * t + Math.sin(i * 1.7) * 0.18;
        var sz = z0 + (z1 - z0) * t + Math.cos(i * 1.3) * 0.18;
        steppingStones.push({ x: sx, y: col.getTerrainHeight(sx, sz) + 0.04, z: sz, r: 0.72 + (i % 3) * 0.14 });
      }
    }

    addStonePath(-51, 2, -29, 0, 1.8);
    addStonePath(-66, -6, -72, -13, 1.6);
    addStonePath(-55, -4, -47, -14, 1.7);
    addStonePath(-55, 11, -50, 17, 1.6);
    addStonePath(-73, 4, -89, 4, 1.7);
    addStonePath(-64, 15, -62, 29, 1.7);
    addStonePath(-69, 13, -77, 16, 1.6);
    addStonePath(-76, 26, -78, 33, 1.6);
    addStonePath(-84, 26, -90, 29, 1.6);
    addStonePath(-87, 18, -100, 20, 1.7);

    var dummy = new THREE.Object3D();
    var stoneInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.05, 0.1, 7), stoneLightMat, steppingStones.length);
    stoneInst.receiveShadow = true;
    for (var si = 0; si < steppingStones.length; si++) {
      var st = steppingStones[si];
      dummy.position.set(st.x, st.y, st.z);
      dummy.rotation.set(0, si * 0.9, 0);
      dummy.scale.set(st.r, 1, st.r * 0.85);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(si, dummy.matrix);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    root.add(stoneInst);

    // 村内 10 盏复古铁艺路灯 + 暖色雪夜光晕与 4 处主街真实暖光源
    var lampCoords = [
      [-51, -4], [-51, 10], [-73, -4], [-73, 12],
      [-57, 25], [-70, 28], [-86, 28], [-94, 15],
      [-41, -7], [-86, -4]
    ];
    var lampPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), ironDarkMat, lampCoords.length);
    var lampBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 10, 8), lampGlowMat, lampCoords.length);
    var lampCapInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 0.34, 8), ironDarkMat, lampCoords.length);
    lampPoleInst.castShadow = true;

    for (var li = 0; li < lampCoords.length; li++) {
      var lx = lampCoords[li][0], lz = lampCoords[li][1], ly = col.getTerrainHeight(lx, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(lx, ly + 1.8, lz);
      dummy.updateMatrix();
      lampPoleInst.setMatrixAt(li, dummy.matrix);
      dummy.position.set(lx, ly + 3.72, lz);
      dummy.updateMatrix();
      lampBulbInst.setMatrixAt(li, dummy.matrix);
      dummy.position.set(lx, ly + 4.02, lz);
      dummy.updateMatrix();
      lampCapInst.setMatrixAt(li, dummy.matrix);
      col.addCylinder(lx, lz, 0.35, ly - 0.5, ly + 4.2, 'village_lamp');

      var lampHalo = new THREE.Sprite(haloMat);
      lampHalo.position.set(lx, ly + 3.72, lz);
      lampHalo.scale.set(2.5, 2.5, 1);
      root.add(lampHalo);
      lampHaloSprites.push({ sprite: lampHalo, baseScale: 2.5 });
    }
    lampPoleInst.instanceMatrix.needsUpdate = true;
    lampBulbInst.instanceMatrix.needsUpdate = true;
    lampCapInst.instanceMatrix.needsUpdate = true;
    root.add(lampPoleInst, lampBulbInst, lampCapInst);

    var nightVillageLights = [];
    [
      [-51, 3],
      [-72, 26],
      [-88, 6],
      [-41, -4]
    ].forEach(function (nlPos) {
      var nly = col.getTerrainHeight(nlPos[0], nlPos[1]);
      var pLight = QQG.LightPool.create(0xffbe66, 0.0, 24, 1.7);
      pLight.position.set(nlPos[0], nly + 4.2, nlPos[1]);
      root.add(pLight);
      nightVillageLights.push(pLight);
    });

    // 村内 8 棵升级版多簇卡通大苹果树（带外露板根 + 双分叉枝干 + 7 球明暗分层树冠 + 红苹果）
    var villageTrees = [
      [-40, 8, 1.08], [-38, -28, 1.18], [-55, -36, 1.05],
      [-108, -6, 1.18], [-115, 10, 1.08], [-108, 36, 1.14],
      [-50, 44, 1.12], [-88, 49, 1.08]
    ];
    var vtLeafDarkMat = mats.makeStylized(0x37943e, { roughness: 0.84 });
    var vtAppleMat = mats.makeStylized(0xf24949, { roughness: 0.42 });
    var vtCrownSpec = [
      [0, 4.35, 0, 1.65, 1.25, 1.65, leafGreenMat],
      [-1.15, 3.85, 0.72, 1.18, 0.96, 1.15, vtLeafDarkMat],
      [1.18, 3.92, -0.58, 1.22, 0.98, 1.18, leafGreenMat],
      [0.42, 3.75, 1.15, 1.12, 0.92, 1.1, vtLeafDarkMat],
      [-0.62, 4.02, -1.08, 1.15, 0.94, 1.12, leafGreenMat],
      [0.32, 5.18, 0.22, 1.18, 0.92, 1.18, leafBrightMat],
      [-0.68, 4.92, -0.25, 0.95, 0.82, 0.95, leafBrightMat]
    ];
    for (var ti = 0; ti < villageTrees.length; ti++) {
      var tx = villageTrees[ti][0], tz = villageTrees[ti][1], ts = villageTrees[ti][2];
      var ty = col.getTerrainHeight(tx, tz);
      var vtG = new THREE.Group();
      vtG.position.set(tx, ty, tz);
      vtG.rotation.y = ti * 1.15;
      vtG.scale.setScalar(ts);
      root.add(vtG);

      var vTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 3.5, 8), woodDarkMat);
      vTrunk.position.y = 1.72;
      vTrunk.castShadow = true;
      vtG.add(vTrunk);

      for (var vr = 0; vr < 3; vr++) {
        var vra = (vr / 3) * Math.PI * 2 + 0.3;
        var vRoot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 1.05, 6), woodDarkMat);
        vRoot.position.set(Math.cos(vra) * 0.46, 0.25, Math.sin(vra) * 0.46);
        vRoot.rotation.z = -Math.cos(vra) * 0.78;
        vRoot.rotation.x = Math.sin(vra) * 0.78;
        vtG.add(vRoot);
      }
      [[-0.52, 0.48], [0.56, -0.45]].forEach(function (bf) {
        var br = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.45, 6), woodDarkMat);
        br.position.set(bf[0], 3.18, 0);
        br.rotation.z = bf[1];
        vtG.add(br);
      });
      vtCrownSpec.forEach(function (cs) {
        var cl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cs[6]);
        cl.scale.set(cs[3], cs[4], cs[5]);
        cl.position.set(cs[0], cs[1], cs[2]);
        cl.castShadow = true;
        vtG.add(cl);
      });
      // 挂上 4 颗红苹果
      [[1.25, 3.6, 0.85], [-1.18, 3.8, 0.92], [0.75, 4.4, -1.12], [-0.4, 3.5, 1.38]].forEach(function (ap) {
        var apple = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), vtAppleMat);
        apple.position.set(ap[0], ap[1], ap[2]);
        vtG.add(apple);
      });
      col.addCylinder(tx, tz, 0.58 * ts, ty - 0.5, ty + 5.8 * ts, 'village_tree');
    }

    // 村内草坪彩色花丛点缀（InstancedMesh 80 簇，零额外 DrawCall 负担）
    var flowerPts = [];
    for (var fi2 = 0; fi2 < 80; fi2++) {
      var fa = fi2 * 2.39996;
      var fr = 12 + (fi2 % 13) * 2.9;
      var fx = -74 + Math.cos(fa) * fr;
      var fz = 6 + Math.sin(fa) * fr;
      // 避开大肥羊学校硬化广场与中央广场
      if (fz < -12 && fx > -90 && fx < -54) continue;
      if (Math.hypot(fx + 62, fz - 4) < 12) continue;
      flowerPts.push([fx, col.getTerrainHeight(fx, fz), fz]);
    }
    var flBushInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0), leafGreenMat, flowerPts.length);
    var flPetalsInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 6, 6), mats.makeStylized(0xffffff, { roughness: 0.65 }), flowerPts.length);
    var flPalette = [new THREE.Color(0xff6b8b), new THREE.Color(0xffd447), new THREE.Color(0xff8a4c), new THREE.Color(0xb388ff), new THREE.Color(0xffffff)];
    for (var k = 0; k < flowerPts.length; k++) {
      var fp2 = flowerPts[k];
      dummy.position.set(fp2[0], fp2[1] + 0.16, fp2[2]);
      dummy.rotation.set(0, k, 0);
      dummy.scale.set(1, 0.75, 1);
      dummy.updateMatrix();
      flBushInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(fp2[0], fp2[1] + 0.36, fp2[2]);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flPetalsInst.setMatrixAt(k, dummy.matrix);
      flPetalsInst.setColorAt(k, flPalette[k % flPalette.length]);
    }
    flBushInst.instanceMatrix.needsUpdate = true;
    flPetalsInst.instanceMatrix.needsUpdate = true;
    if (flPetalsInst.instanceColor) flPetalsInst.instanceColor.needsUpdate = true;
    root.add(flBushInst, flPetalsInst);

    // ------------------------------------------------------------------
    // 7. 每帧动态更新（风车加速、实验室超频、双烟囱、喜羊羊铃铛与沸羊羊沙袋互动）
    // ------------------------------------------------------------------
    var wmBoostTimer = 0;
    var wmAngle = 0;
    var labBoostTimer = 0;
    var bellBoostTimer = 0;
    var punchBoostTimer = 0;

    function boostWindmill() { wmBoostTimer = 6.0; }
    function boostLab() { labBoostTimer = 6.0; }
    function ringXiBell() { bellBoostTimer = 4.0; }
    function punchFeiBag() { punchBoostTimer = 4.0; }

    var winDayEmissive = new THREE.Color(0x000000);
    var winNightEmissive = new THREE.Color(0xffb44c);

    function update(dt, elapsed, nightBlend) {
      var nb = typeof nightBlend === 'number' ? nightBlend : 0;
      if (wmBoostTimer > 0) wmBoostTimer = Math.max(0, wmBoostTimer - dt);
      if (labBoostTimer > 0) labBoostTimer = Math.max(0, labBoostTimer - dt);
      if (bellBoostTimer > 0) bellBoostTimer = Math.max(0, bellBoostTimer - dt);
      if (punchBoostTimer > 0) punchBoostTimer = Math.max(0, punchBoostTimer - dt);

      var wmSpeed = 0.62 + (wmBoostTimer / 6.0) * 3.1;
      wmAngle -= dt * wmSpeed;
      wmRotor.rotation.z = wmAngle;

      var labMul = labBoostTimer > 0 ? 3.8 : 1.0;
      radarPivot.rotation.y += dt * 0.78 * labMul;
      gizmoRing.rotation.y += dt * 1.4 * labMul;
      gizmoRing.rotation.x = Math.sin(elapsed * 1.1 * labMul) * 0.45;
      gizmoCore.rotation.y -= dt * 2.2 * labMul;
      gizmoCore.position.y = 1.72 + Math.sin(elapsed * 2.6 * labMul) * (labBoostTimer > 0 ? 0.32 : 0.14);

      if (hangingBellPivot) {
        var bAmp = 0.12 + (bellBoostTimer / 4.0) * 0.68;
        hangingBellPivot.rotation.z = Math.sin(elapsed * (bellBoostTimer > 0 ? 7.5 : 2.1)) * bAmp;
      }
      if (punchingBagPivot) {
        var pAmp = 0.08 + (punchBoostTimer / 4.0) * 0.85;
        punchingBagPivot.rotation.x = Math.sin(elapsed * (punchBoostTimer > 0 ? 8.5 : 2.5)) * pAmp;
      }

      var smokeRate = labBoostTimer > 0 ? 0.62 : 0.24;
      for (var i = 0; i < labSmokes.length; i++) {
        var s = labSmokes[i];
        var u = (s.phase + elapsed * smokeRate) % 1.0;
        s.mesh.position.set(6.35 + Math.sin(u * 4 + i) * 0.35, 8.0 + u * (labBoostTimer > 0 ? 6.0 : 4.2), -0.5 + u * 0.6);
        s.mesh.scale.setScalar(0.55 + u * (labBoostTimer > 0 ? 1.8 : 1.25));
      }
      var bubRate = labBoostTimer > 0 ? 0.72 : 0.26;
      for (var bi = 0; bi < labBubbles.length; bi++) {
        var b = labBubbles[bi];
        var bu = (b.phase + elapsed * bubRate) % 1.0;
        b.mesh.position.set(
          b.baseX + Math.sin(elapsed * 2.5 + bi) * 0.08,
          b.minY + bu * (b.maxY - b.minY),
          b.baseZ + Math.cos(elapsed * 2.1 + bi) * 0.08
        );
      }
      for (var j = 0; j < ctSmokes.length; j++) {
        var c = ctSmokes[j];
        var v = (c.phase + elapsed * 0.2) % 1.0;
        c.mesh.position.set(-2.8 + Math.cos(v * 3 + j) * 0.3, 8.4 + v * 3.8, -2.4 + v * 0.5);
        c.mesh.scale.setScalar(0.5 + v * 1.15);
      }

      // 雪夜灯光与暖光光晕动态层次
      var pulse = 0.94 + Math.sin(elapsed * 2.3) * 0.06;
      if (statueLight) {
        statueLight.intensity = (0.35 + nb * 1.5) * pulse;
      }
      for (var ni = 0; ni < nightVillageLights.length; ni++) {
        var nPulse = 0.94 + Math.sin(elapsed * 2.0 + ni * 1.35) * 0.06;
        nightVillageLights[ni].intensity = nb * 1.45 * nPulse;
      }
      if (haloMat) {
        haloMat.opacity = 0.2 + nb * 0.7;
      }
      for (var hi = 0; hi < lampHaloSprites.length; hi++) {
        var hItem = lampHaloSprites[hi];
        var hs = hItem.baseScale * (0.72 + nb * 0.58) * (0.95 + Math.sin(elapsed * 2.5 + hi * 0.65) * 0.05);
        hItem.sprite.scale.set(hs, hs, 1);
      }
      if (lampGlowMat && lampGlowMat.emissiveIntensity !== undefined) {
        lampGlowMat.emissiveIntensity = 0.6 + nb * 1.15;
      }
      if (windowWarmMat && windowWarmMat.emissive) {
        windowWarmMat.emissive.copy(winDayEmissive).lerp(winNightEmissive, nb);
        windowWarmMat.emissiveIntensity = nb * 0.95;
      }
    }

    return {
      root: root,
      boostWindmill: boostWindmill,
      boostLab: boostLab,
      ringXiBell: ringXiBell,
      punchFeiBag: punchFeiBag,
      update: update
    };
  }

  QQG.SheepVillageCore = {
    build: buildSheepVillageCore
  };
})(window);
