(function (global) {
  'use strict';

  // 6 款原创星云盲盒玩偶（与三视图目录一一对应）+ 马卡龙扭蛋
  var DOLL_DEFS = [
    { id: 'cloud_sheep',    name: '瞌睡云朵羊',   shortName: '云朵羊',   rarity: '普通',   rank: 1, points: 260, grip: 0.68, radius: 0.28, height: 0.72, mass: 1.0,  color: 0xf7e6cc },
    { id: 'space_axolotl',  name: '星光美西螈',   shortName: '美西螈',   rarity: '普通',   rank: 2, points: 280, grip: 0.64, radius: 0.27, height: 0.72, mass: 0.95, color: 0xf39ac4 },
    { id: 'moon_fox',       name: '弯月小狐狸',   shortName: '弯月狐',   rarity: '稀有',   rank: 3, points: 420, grip: 0.55, radius: 0.28, height: 0.74, mass: 1.08, color: 0xb985f0 },
    { id: 'aurora_penguin', name: '极光小企鹅',   shortName: '极光企鹅', rarity: '稀有',   rank: 3, points: 460, grip: 0.50, radius: 0.28, height: 0.78, mass: 1.12, color: 0x67a7eb },
    { id: 'jelly_seal',     name: '珠光果冻海豹', shortName: '果冻豹',   rarity: '隐藏',   rank: 4, points: 650, grip: 0.42, radius: 0.30, height: 0.56, mass: 1.25, color: 0x6cd8eb },
    { id: 'star_whale',     name: '虹彩星云鲸',   shortName: '星云鲸',   rarity: '超稀有', rank: 5, points: 950, grip: 0.34, radius: 0.32, height: 0.62, mass: 1.38, color: 0x6d8ef5 }
  ];

  var CAPSULE_DEF = { id: 'capsule', name: '马卡龙扭蛋', shortName: '扭蛋', rarity: '扭蛋', rank: 0, points: 120, grip: 0.72, radius: 0.21, height: 0.42, mass: 0.72 };
  var customGlbCache = {};

  function stdMat(hex, rough, metal, opacity, emissive) {
    var transparent = opacity !== undefined && opacity < 1;
    var opts = {
      color: hex,
      roughness: rough !== undefined ? rough : 0.68,
      metalness: metal !== undefined ? metal : 0.05,
      transparent: transparent,
      opacity: opacity !== undefined ? opacity : 1,
      depthWrite: !transparent
    };
    if (emissive !== undefined) {
      opts.emissive = emissive;
      opts.emissiveIntensity = 0.28;
    }
    return new THREE.MeshStandardMaterial(opts);
  }

  // 自动尝试加载 ./assets/models/<id>.glb（混元3D建模部署后自动替换）
  function preloadCustomGlbs(onReady) {
    if (!global.THREE || !THREE.GLTFLoader) {
      if (onReady) onReady();
      return;
    }
    var loader = new THREE.GLTFLoader();
    var pending = DOLL_DEFS.length;
    DOLL_DEFS.forEach(function (def) {
      loader.load(
        './assets/models/' + def.id + '.glb',
        function (gltf) {
          var root = gltf.scene;
          root.traverse(function (node) {
            if (node.isMesh) {
              node.castShadow = true;
              node.receiveShadow = true;
              node.frustumCulled = false;
              var mats = Array.isArray(node.material) ? node.material : [node.material];
              mats.forEach(function (m) {
                if (!m) return;
                if (typeof m.metalness === 'number' && m.metalness > 0.30) m.metalness = 0.22;
                if (typeof m.roughness === 'number' && m.roughness < 0.42) m.roughness = 0.46;
                if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 0.65;
                if (m.map && THREE.sRGBEncoding !== undefined) {
                  m.map.encoding = THREE.sRGBEncoding;
                  m.map.needsUpdate = true;
                }
              });
            }
          });
          var box = new THREE.Box3().setFromObject(root);
          var size = new THREE.Vector3();
          var center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          var maxDim = Math.max(size.x, size.y, size.z) || 1;
          var targetSize = def.rank >= 4 ? 0.80 : 0.74;
          var scale = targetSize / maxDim;
          var wrapper = new THREE.Group();
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          wrapper.add(root);
          wrapper.userData = {
            isCustomGlb: true,
            radius: Math.max(0.22, Math.min(0.36, Math.max(size.x, size.z) * scale * 0.46)),
            height: Math.max(0.45, Math.min(0.86, size.y * scale))
          };
          customGlbCache[def.id] = wrapper;
          if (--pending === 0 && onReady) onReady();
        },
        undefined,
        function () {
          if (--pending === 0 && onReady) onReady();
        }
      );
    });
  }

  function createClawCabinet() {
    var root = new THREE.Group();
    // 精品复古暮色松绿 + 暖香槟金 + 深紫绒底板（高对比度，清晰衬托浅色玩偶）
    var ivory = stdMat(0xece4d4, 0.58, 0.04);
    var sage = stdMat(0x3f6e66, 0.48, 0.08);
    var sageDeep = stdMat(0x2d514b, 0.55, 0.08);
    var velvetFloor = stdMat(0x2c243b, 0.86, 0.04);
    var backWallMat = stdMat(0x231d33, 0.78, 0.06);
    var brass = stdMat(0xd4ad58, 0.26, 0.78);
    var coral = stdMat(0xe86d78, 0.34, 0.06);
    var glass = new THREE.MeshStandardMaterial({
      color: 0xdce8ff,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.10,
      depthWrite: false
    });
    var chuteGlass = new THREE.MeshStandardMaterial({
      color: 0xffe2a8,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.26,
      depthWrite: false
    });
    var ledMat = new THREE.MeshStandardMaterial({
      color: 0xffe8a6,
      emissive: 0xffd578,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });

    // 底座
    var base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.8), sage);
    base.position.y = 1.1;
    base.receiveShadow = true;
    root.add(base);

    var frontPanel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.66, 0.08), ivory);
    frontPanel.position.set(0, 1.08, 1.41);
    frontPanel.receiveShadow = true;
    root.add(frontPanel);

    // 底座出奖口装饰框
    var frontChuteDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.1), sageDeep);
    frontChuteDoor.position.set(-0.92, 0.82, 1.44);
    root.add(frontChuteDoor);

    // 舱内深紫丝绒展台底板（高对比度，阴影清晰可见）
    var floor = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.12, 2.56), velvetFloor);
    floor.position.set(0, 2.24, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // 舱底金色细镶边
    var floorTrim = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.05, 2.62), brass);
    floorTrim.position.set(0, 2.21, 0);
    root.add(floorTrim);

    // 舱内背板（深星空暮色，避免玩偶与亮背景融成一团）
    var backWall = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 2.94), backWallMat);
    backWall.position.set(0, 3.72, -1.32);
    backWall.receiveShadow = true;
    root.add(backWall);

    // 背板点缀金色星点装饰
    var starDotMat = new THREE.MeshBasicMaterial({ color: 0xffe394 });
    [
      [-1.1, 4.65], [-0.55, 4.9], [0.25, 4.78], [0.95, 4.55],
      [-0.85, 3.95], [0.65, 4.15], [1.18, 3.72], [-0.15, 4.35]
    ].forEach(function (pt, idx) {
      var star = new THREE.Mesh(new THREE.OctahedronGeometry(idx % 2 === 0 ? 0.04 : 0.028, 0), starDotMat);
      star.position.set(pt[0], pt[1], -1.29);
      root.add(star);
    });

    // 左前角出奖口深井与透明护栏
    var chuteWell = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), stdMat(0x120f1c, 0.95, 0.0));
    chuteWell.position.set(-1.08, 2.29, 0.78);
    root.add(chuteWell);

    var chuteRimA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.96), chuteGlass);
    chuteRimA.position.set(-0.62, 2.56, 0.78);
    root.add(chuteRimA);
    var chuteRimB = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 0.06), chuteGlass);
    chuteRimB.position.set(-1.1, 2.56, 0.31);
    root.add(chuteRimB);

    // 护栏顶部金色防撞压条
    var railCapA = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.98), brass);
    railCapA.position.set(-0.62, 2.85, 0.78);
    root.add(railCapA);
    var railCapB = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.075), brass);
    railCapB.position.set(-1.1, 2.85, 0.31);
    root.add(railCapB);

    // 四角立柱与暖光灯条
    var corners = [[-1.62, -1.32], [1.62, -1.32], [-1.62, 1.32], [1.62, 1.32]];
    corners.forEach(function (c) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 0.16), ivory);
      post.position.set(c[0], 3.7, c[1]);
      post.castShadow = true;
      post.receiveShadow = true;
      root.add(post);

      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), brass);
      trim.position.set(c[0], 2.24, c[1]);
      root.add(trim);

      var topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), brass);
      topTrim.position.set(c[0], 5.18, c[1]);
      root.add(topTrim);

      var led = new THREE.Mesh(new THREE.BoxGeometry(0.042, 2.74, 0.042), ledMat);
      led.position.set(c[0] * 0.91, 3.7, c[1] * 0.91);
      root.add(led);
    });

    // 顶箱与招牌灯箱
    var topBox = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.65, 2.88), sage);
    topBox.position.y = 5.52;
    root.add(topBox);

    var marqueeFrame = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.42, 0.08), brass);
    marqueeFrame.position.set(0, 5.52, 1.43);
    root.add(marqueeFrame);

    var marquee = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.32, 0.1), ledMat);
    marquee.position.set(0, 5.52, 1.45);
    root.add(marquee);

    // 前左右三面低反光玻璃
    var frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.08, 2.95), glass);
    frontGlass.position.set(0, 3.7, 1.36);
    root.add(frontGlass);
    [-1, 1].forEach(function (s) {
      var sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 2.95), glass);
      sideGlass.position.set(s * 1.66, 3.7, 0);
      sideGlass.rotation.y = s * Math.PI / 2;
      root.add(sideGlass);
    });

    // 前置控制台与摇杆
    var consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.68), ivory);
    consoleDesk.position.set(0.35, 2.02, 1.72);
    consoleDesk.receiveShadow = true;
    root.add(consoleDesk);

    var stick = new THREE.Group();
    stick.position.set(0.05, 2.2, 1.74);
    var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 10), brass);
    rod.position.y = 0.14;
    stick.add(rod);
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), coral);
    knob.position.y = 0.3;
    stick.add(knob);
    root.add(stick);

    var btn = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.09, 14), coral);
    btn.position.set(0.55, 2.22, 1.74);
    root.add(btn);

    root.userData = { joystick: stick, button: btn };
    return root;
  }

  function createClawAssembly() {
    var brass = stdMat(0xdcb866, 0.24, 0.78);
    var darkBrass = stdMat(0x7c6132, 0.38, 0.72);
    var rubberTip = stdMat(0xe86d78, 0.78, 0.05);
    var assembly = new THREE.Group();
    assembly.position.set(0, 5.05, 0);

    var rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 10), darkBrass);
    rail.rotation.z = Math.PI / 2;
    assembly.add(rail);

    var carriage = new THREE.Group();
    assembly.add(carriage);
    carriage.add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.32), brass));

    var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), darkBrass);
    cable.position.y = -0.5;
    carriage.add(cable);

    var head = new THREE.Group();
    head.position.y = -0.7;
    carriage.add(head);
    var housing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.26, 14), brass);
    housing.castShadow = true;
    head.add(housing);

    var prongs = [];
    for (var i = 0; i < 3; i++) {
      var angle = (i / 3) * Math.PI * 2;
      var pivot = new THREE.Group();
      pivot.position.set(Math.cos(angle) * 0.17, -0.10, Math.sin(angle) * 0.17);
      pivot.rotation.y = -angle;

      // 加宽加长三爪外廓，完整包住玩偶且与机身外壳留出安全间隙，彻底杜绝穿模
      var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8), brass);
      upper.position.set(0.145, -0.165, 0);
      upper.rotation.z = 0.72;
      upper.castShadow = true;
      pivot.add(upper);

      var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.020, 0.44, 8), brass);
      lower.position.set(0.217, -0.538, 0);
      lower.rotation.z = -0.34;
      lower.castShadow = true;
      pivot.add(lower);

      // 爪尖防滑硅胶套（托住玩偶下半身，清晰指示抓点）
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), rubberTip);
      tip.position.set(0.143, -0.746, 0);
      pivot.add(tip);

      head.add(pivot);
      prongs.push(pivot);
    }

    // 底部瞄准光环（暖金发光环，在深紫底板上清晰定位）
    var aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.27, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd66b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    aimRing.rotation.x = -Math.PI / 2;
    aimRing.position.y = 2.32 - 5.05;
    carriage.add(aimRing);

    assembly.userData = { carriage: carriage, cable: cable, head: head, prongs: prongs, aimRing: aimRing };
    setClawOpen(assembly, 0.62);
    return assembly;
  }

  function setClawOpen(assembly, ratio) {
    var clamped = Math.max(0, Math.min(1, ratio));
    var rot = -0.16 + clamped * 0.68;
    assembly.userData.prongs.forEach(function (p) { p.rotation.z = rot; });
  }

  function setClawPosition(assembly, x, z, depth, swayX, swayZ) {
    var cx = Math.max(-1.12, Math.min(1.12, x));
    var cz = Math.max(-0.88, Math.min(0.88, z));
    var len = Math.max(0.45, Math.min(2.05, depth));
    assembly.position.z = cz;
    assembly.userData.carriage.position.x = cx;
    assembly.userData.cable.scale.y = len;
    assembly.userData.cable.position.y = -len * 0.5;
    assembly.userData.head.position.y = -len;
    assembly.userData.head.rotation.z = swayX || 0;
    assembly.userData.head.rotation.x = swayZ || 0;
  }

  function addEyesAndCheeks(g, eyeY, eyeZ, eyeSpread, cheekColor) {
    var eyeMat = stdMat(0x1f1720, 0.10, 0.08);
    var shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var cheekMat = stdMat(cheekColor || 0xf48da4, 0.72, 0.0);
    [-1, 1].forEach(function (s) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
      eye.position.set(s * eyeSpread, eyeY, eyeZ);
      g.add(eye);
      var hi = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), shineMat);
      hi.position.set(s * eyeSpread + 0.012, eyeY + 0.013, eyeZ + 0.028);
      g.add(hi);
      var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), cheekMat);
      cheek.scale.set(1.25, 0.72, 0.45);
      cheek.position.set(s * (eyeSpread + 0.048), eyeY - 0.036, eyeZ - 0.012);
      g.add(cheek);
    });
  }

  function createDollMesh(def) {
    if (customGlbCache[def.id]) {
      var custom = customGlbCache[def.id].clone(true);
      custom.userData = {
        isCustomGlb: true,
        radius: customGlbCache[def.id].userData.radius || def.radius || 0.28,
        height: customGlbCache[def.id].userData.height || def.height || 0.72
      };
      return custom;
    }
    var g = new THREE.Group();

    if (def.id === 'cloud_sheep') {
      // 瞌睡云朵羊：暖奶油蓬松毛团 + 浅蜜桃脸 + 金色卷角 + 淡紫星月睡帽
      var wool = stdMat(0xfff4df, 0.88, 0.0);
      var skin = stdMat(0xffd2be, 0.68, 0.0);
      var hornMat = stdMat(0xe5b85c, 0.30, 0.52);
      var capMat = stdMat(0x9b87e0, 0.78, 0.04);
      var starMat = stdMat(0xffe173, 0.25, 0.25, 1, 0xffd24d);

      var b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), wool);
      b.position.y = 0.25;
      g.add(b);
      // 蓬松云朵毛球环绕身体
      for (var k = 0; k < 6; k++) {
        var ang = (k / 6) * Math.PI * 2;
        var puff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), wool);
        puff.position.set(Math.cos(ang) * 0.18, 0.24 + (k % 2) * 0.05, Math.sin(ang) * 0.18);
        g.add(puff);
      }
      var h = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), wool);
      h.position.y = 0.56;
      g.add(h);
      var face = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), skin);
      face.position.set(0, 0.54, 0.105);
      g.add(face);
      addEyesAndCheeks(g, 0.56, 0.24, 0.068, 0xf28c9c);
      var sleepCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 12), capMat);
      sleepCap.position.set(0.06, 0.78, -0.02);
      sleepCap.rotation.z = -0.35;
      g.add(sleepCap);
      var capStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), starMat);
      capStar.position.set(0.14, 0.90, -0.02);
      g.add(capStar);
      [-1, 1].forEach(function (s) {
        var horn = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.032, 8, 14, Math.PI * 1.4), hornMat);
        horn.position.set(s * 0.19, 0.67, 0.02);
        horn.rotation.y = s * 0.45;
        g.add(horn);
        var hoof = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), hornMat);
        hoof.position.set(s * 0.11, 0.05, 0.09);
        g.add(hoof);
      });
    } else if (def.id === 'space_axolotl') {
      // 星光美西螈：樱花粉体 + 薰衣草羽鳃 + 奶白小肚皮 + 透明太空头环
      var pink = stdMat(0xf497c4, 0.62, 0.04);
      var bellyM = stdMat(0xffe8f3, 0.72, 0.0);
      var frill = stdMat(0xa57ee8, 0.52, 0.06);
      var ringM = stdMat(0x88e6ff, 0.22, 0.35, 0.72);
      var ab = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), pink);
      ab.scale.set(0.96, 1.12, 0.92);
      ab.position.y = 0.25;
      g.add(ab);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bellyM);
      belly.position.set(0, 0.24, 0.10);
      g.add(belly);
      var ah = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), pink);
      ah.scale.set(1.14, 0.92, 0.98);
      ah.position.y = 0.56;
      g.add(ah);
      addEyesAndCheeks(g, 0.58, 0.195, 0.088, 0xff6b9d);
      var halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 20), ringM);
      halo.rotation.x = Math.PI * 0.42;
      halo.position.set(0, 0.78, 0);
      g.add(halo);
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 10), pink);
      tail.rotation.x = -Math.PI * 0.42;
      tail.position.set(0, 0.18, -0.25);
      g.add(tail);
      [-1, 1].forEach(function (s) {
        for (var j = -1; j <= 1; j++) {
          var gill = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.17, 8), frill);
          gill.position.set(s * 0.26, 0.56 + j * 0.062, -0.01);
          gill.rotation.z = s * (-1.32 + j * 0.28);
          g.add(gill);
        }
        var paw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pink);
        paw.position.set(s * 0.16, 0.24, 0.12);
        g.add(paw);
      });
    } else if (def.id === 'moon_fox') {
      // 弯月小狐狸：丁香紫毛 + 奶油蓬松胸毛与大尾巴 + 额头金弯月
      var fur = stdMat(0xb982f0, 0.72, 0.02);
      var cream = stdMat(0xfff4e2, 0.80, 0.0);
      var gold = stdMat(0xffd85e, 0.22, 0.50, 1, 0xffc83d);
      var fb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), fur);
      fb.scale.set(0.98, 1.02, 1.15);
      fb.position.y = 0.24;
      g.add(fb);
      var chest = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), cream);
      chest.position.set(0, 0.27, 0.12);
      g.add(chest);
      var fh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), fur);
      fh.position.set(0, 0.54, 0.08);
      g.add(fh);
      var snout = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), cream);
      snout.scale.set(1.1, 0.78, 0.9);
      snout.position.set(0, 0.49, 0.24);
      g.add(snout);
      addEyesAndCheeks(g, 0.56, 0.255, 0.082, 0xf28db8);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.23, 8), fur);
        ear.position.set(s * 0.13, 0.76, 0.06);
        ear.rotation.z = s * -0.22;
        g.add(ear);
        var earIn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 8), cream);
        earIn.position.set(s * 0.13, 0.75, 0.095);
        earIn.rotation.z = s * -0.22;
        g.add(earIn);
      });
      var moon = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.015, 8, 14, Math.PI * 1.25), gold);
      moon.position.set(0, 0.63, 0.275);
      g.add(moon);
      var tailF = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), fur);
      tailF.scale.set(0.85, 0.92, 1.45);
      tailF.position.set(0.10, 0.22, -0.24);
      g.add(tailF);
      var tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), cream);
      tailTip.position.set(0.14, 0.28, -0.36);
      g.add(tailTip);
    } else if (def.id === 'aurora_penguin') {
      // 极光小企鹅：冰川钴蓝 + 奶油肚 + 薄荷针织帽 + 金星毛球 + 橙黄小嘴脚蹼
      var ice = stdMat(0x5d9ee6, 0.62, 0.04);
      var bellyMat = stdMat(0xfffaf0, 0.74, 0.0);
      var beanieMat = stdMat(0x52cba8, 0.80, 0.0);
      var starMat = stdMat(0xffe066, 0.28, 0.22, 1, 0xffcc33);
      var beakMat = stdMat(0xff9c4a, 0.45, 0.02);

      var pb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), ice);
      pb.scale.set(1.0, 1.18, 0.95);
      pb.position.y = 0.28;
      g.add(pb);
      var pBelly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), bellyMat);
      pBelly.scale.set(0.92, 1.1, 0.78);
      pBelly.position.set(0, 0.26, 0.11);
      g.add(pBelly);
      var ph = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), ice);
      ph.position.y = 0.56;
      g.add(ph);
      var hat = new THREE.Mesh(new THREE.SphereGeometry(0.218, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
      hat.position.y = 0.60;
      g.add(hat);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.198, 0.044, 8, 18), beanieMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.62;
      g.add(rim);
      var pom = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), starMat);
      pom.position.y = 0.85;
      g.add(pom);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.11, 8), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.53, 0.23);
      g.add(beak);
      addEyesAndCheeks(g, 0.57, 0.185, 0.085, 0xff8ea6);
      [-1, 1].forEach(function (s) {
        var wing = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), ice);
        wing.scale.set(0.55, 1.55, 0.7);
        wing.position.set(s * 0.25, 0.3, 0.02);
        wing.rotation.z = s * 0.35;
        g.add(wing);
        var foot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), beakMat);
        foot.scale.set(1.0, 0.45, 1.35);
        foot.position.set(s * 0.1, 0.03, 0.06);
        g.add(foot);
      });
    } else if (def.id === 'jelly_seal') {
      // 珠光果冻海豹：湖蓝透亮软胶外壳 + 粉紫星芯 + 珍珠头饰 + 小鳍
      var sofubi = new THREE.MeshStandardMaterial({
        color: 0x5ed6f0, roughness: 0.16, metalness: 0.18, transparent: true, opacity: 0.86
      });
      var coreMat = stdMat(0xffb5e8, 0.4, 0.1, 1, 0xff77cc);
      var pearlMat = stdMat(0xfff4c2, 0.15, 0.35);
      var sb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), sofubi);
      sb.scale.set(1.06, 0.86, 1.32);
      sb.position.y = 0.23;
      g.add(sb);
      var innerStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat);
      innerStar.position.set(0, 0.23, 0.02);
      g.add(innerStar);
      var pearl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), pearlMat);
      pearl.position.set(0, 0.46, 0.08);
      g.add(pearl);
      addEyesAndCheeks(g, 0.28, 0.32, 0.095, 0xff89b5);
      [-1, 1].forEach(function (s) {
        var fin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), sofubi);
        fin.scale.set(1.3, 0.42, 0.78);
        fin.position.set(s * 0.28, 0.12, 0.06);
        fin.rotation.y = s * -0.4;
        g.add(fin);
      });
    } else if (def.id === 'star_whale') {
      // 虹彩星云鲸：深星空钴蓝鲸身 + 淡紫圆肚 + 璀璨金冠 + 双侧鲸鳍
      var whaleMat = new THREE.MeshStandardMaterial({
        color: 0x5c7ef2, roughness: 0.20, metalness: 0.24
      });
      var bellyW = stdMat(0xd9c8ff, 0.65, 0.05);
      var crownMat = stdMat(0xffdb58, 0.22, 0.55, 1, 0xffc433);
      var wb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), whaleMat);
      wb.scale.set(1.04, 0.86, 1.28);
      wb.position.y = 0.26;
      g.add(wb);
      var wBelly = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), bellyW);
      wBelly.scale.set(0.98, 0.55, 1.12);
      wBelly.position.set(0, 0.14, 0.06);
      g.add(wBelly);
      var crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crownMat);
      crown.position.set(0, 0.54, 0.06);
      g.add(crown);
      var wt = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 8), whaleMat);
      wt.rotation.x = -Math.PI * 0.45;
      wt.position.set(0, 0.30, -0.38);
      g.add(wt);
      addEyesAndCheeks(g, 0.28, 0.33, 0.12, 0xff9ec4);
      [-1, 1].forEach(function (s) {
        var finW = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), whaleMat);
        finW.scale.set(1.35, 0.38, 0.72);
        finW.position.set(s * 0.31, 0.18, 0.04);
        g.add(finW);
      });
    } else {
      // 马卡龙扭蛋：高饱和马卡龙双色壳 + 内部亮色小惊喜球
      var capColors = [0xf27d9b, 0x5cc9a7, 0xf6c358, 0xa882f2, 0x62aef0];
      var cHex = capColors[Math.floor(Math.random() * capColors.length)];
      var topM = new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.18, metalness: 0.08 });
      var botM = new THREE.MeshStandardMaterial({ color: 0xf4f0ff, roughness: 0.22, transparent: true, opacity: 0.72 });
      var seamM = stdMat(0xffffff, 0.35, 0.1);
      var tHalf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), topM);
      var bHalf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), botM);
      var seam = new THREE.Mesh(new THREE.TorusGeometry(0.201, 0.014, 8, 22), seamM);
      seam.rotation.x = Math.PI / 2;
      tHalf.position.y = 0.2;
      bHalf.position.y = 0.2;
      seam.position.y = 0.2;
      g.add(tHalf);
      g.add(bHalf);
      g.add(seam);
    }

    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData = {
      isCustomGlb: false,
      radius: def.radius || 0.26,
      height: def.height || 0.65
    };
    return g;
  }

  global.ClawModels = {
    DOLL_DEFS: DOLL_DEFS,
    CAPSULE_DEF: CAPSULE_DEF,
    preloadCustomGlbs: preloadCustomGlbs,
    createClawCabinet: createClawCabinet,
    createClawAssembly: createClawAssembly,
    setClawOpen: setClawOpen,
    setClawPosition: setClawPosition,
    createDollMesh: createDollMesh
  };
})(window);
