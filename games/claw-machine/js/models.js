(function (global) {
  'use strict';

  // 6 款原创星云盲盒玩偶（与三视图目录一一对应）+ 马卡龙扭蛋
  var DOLL_DEFS = [
    { id: 'cloud_sheep',    name: '瞌睡云朵羊',   shortName: '云朵羊',   rarity: '普通',   rank: 1, points: 260, grip: 0.86, color: 0xf7efe1 },
    { id: 'space_axolotl',  name: '星光美西螈',   shortName: '美西螈',   rarity: '普通',   rank: 2, points: 280, grip: 0.84, color: 0xf2c6de },
    { id: 'moon_fox',       name: '弯月小狐狸',   shortName: '弯月狐',   rarity: '稀有',   rank: 3, points: 420, grip: 0.76, color: 0xe6c8f5 },
    { id: 'aurora_penguin', name: '极光小企鹅',   shortName: '极光企鹅', rarity: '稀有',   rank: 3, points: 460, grip: 0.74, color: 0xbad6f5 },
    { id: 'jelly_seal',     name: '珠光果冻海豹', shortName: '果冻豹',   rarity: '隐藏',   rank: 4, points: 650, grip: 0.68, color: 0xd9f2fa },
    { id: 'star_whale',     name: '虹彩星云鲸',   shortName: '星云鲸',   rarity: '超稀有', rank: 5, points: 950, grip: 0.60, color: 0xbdd5fa }
  ];

  var CAPSULE_DEF = { id: 'capsule', name: '马卡龙扭蛋', shortName: '扭蛋', rarity: '扭蛋', rank: 0, points: 120, grip: 0.90 };
  var customGlbCache = {};

  function stdMat(hex, rough, metal, opacity) {
    var transparent = opacity !== undefined && opacity < 1;
    return new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough !== undefined ? rough : 0.72,
      metalness: metal !== undefined ? metal : 0.05,
      transparent: transparent,
      opacity: opacity !== undefined ? opacity : 1,
      depthWrite: !transparent
    });
  }

  // 自动尝试加载 ./assets/models/<id>.glb（混元3D建模完成后直接放入即自动替换）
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
              var mats = Array.isArray(node.material) ? node.material : [node.material];
              mats.forEach(function (m) {
                if (!m) return;
                if (typeof m.metalness === 'number' && m.metalness > 0.25) m.metalness = 0.25;
                if (typeof m.roughness === 'number' && m.roughness < 0.45) m.roughness = 0.45;
              });
            }
          });
          var box = new THREE.Box3().setFromObject(root);
          var size = new THREE.Vector3();
          var center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          var maxDim = Math.max(size.x, size.y, size.z) || 1;
          var scale = 0.72 / maxDim;
          var wrapper = new THREE.Group();
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          wrapper.add(root);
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
    var ivory = stdMat(0xf7f3e8, 0.54, 0.04);
    var sage = stdMat(0x9ec4b7, 0.50, 0.05);
    var brass = stdMat(0xc8a45c, 0.26, 0.78);
    var coral = stdMat(0xf08c8c, 0.34, 0.05);
    var glass = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.14,
      depthWrite: false
    });
    var ledMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8 });

    var base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.8), sage);
    base.position.y = 1.1;
    base.receiveShadow = true;
    root.add(base);

    var frontPanel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.7, 0.08), ivory);
    frontPanel.position.set(0, 1.1, 1.41);
    root.add(frontPanel);

    var floor = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.12, 2.56), ivory);
    floor.position.set(0, 2.24, 0);
    floor.receiveShadow = true;
    root.add(floor);

    // 左前角出奖口洞口标识与护栏
    var chuteFloor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.92), stdMat(0x3a322a, 0.9, 0.0));
    chuteFloor.position.set(-1.08, 2.29, 0.78);
    root.add(chuteFloor);

    var chuteWallA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.96), glass);
    chuteWallA.position.set(-0.62, 2.56, 0.78);
    root.add(chuteWallA);
    var chuteWallB = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 0.06), glass);
    chuteWallB.position.set(-1.1, 2.56, 0.31);
    root.add(chuteWallB);

    var corners = [[-1.62, -1.32], [1.62, -1.32], [-1.62, 1.32], [1.62, 1.32]];
    corners.forEach(function (c) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 0.16), ivory);
      post.position.set(c[0], 3.7, c[1]);
      root.add(post);

      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), brass);
      trim.position.set(c[0], 2.24, c[1]);
      root.add(trim);

      var led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.75, 0.05), ledMat);
      led.position.set(c[0] * 0.91, 3.7, c[1] * 0.91);
      root.add(led);
    });

    var topBox = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.65, 2.88), sage);
    topBox.position.y = 5.52;
    root.add(topBox);

    var marquee = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 0.1), ledMat);
    marquee.position.set(0, 5.52, 1.44);
    root.add(marquee);

    var frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.08, 2.95), glass);
    frontGlass.position.set(0, 3.7, 1.36);
    root.add(frontGlass);
    var backGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.08, 2.95), glass);
    backGlass.position.set(0, 3.7, -1.36);
    backGlass.rotation.y = Math.PI;
    root.add(backGlass);
    [-1, 1].forEach(function (s) {
      var sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 2.95), glass);
      sideGlass.position.set(s * 1.66, 3.7, 0);
      sideGlass.rotation.y = s * Math.PI / 2;
      root.add(sideGlass);
    });

    var consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.68), ivory);
    consoleDesk.position.set(0.35, 2.02, 1.72);
    root.add(consoleDesk);

    var stick = new THREE.Group();
    stick.position.set(0.05, 2.2, 1.74);
    var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 10), brass);
    rod.position.y = 0.14;
    stick.add(rod);
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), coral);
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
    var brass = stdMat(0xc8a45c, 0.24, 0.82);
    var darkBrass = stdMat(0x7c6334, 0.4, 0.72);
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
    head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 12), brass));

    var prongs = [];
    for (var i = 0; i < 3; i++) {
      var angle = (i / 3) * Math.PI * 2;
      var pivot = new THREE.Group();
      pivot.position.set(Math.cos(angle) * 0.13, -0.1, Math.sin(angle) * 0.13);
      pivot.rotation.y = -angle;

      var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 8), brass);
      upper.position.set(0.1, -0.14, 0);
      upper.rotation.z = 0.58;
      pivot.add(upper);

      var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.32, 8), brass);
      lower.position.set(0.14, -0.4, 0);
      lower.rotation.z = -0.42;
      pivot.add(lower);

      head.add(pivot);
      prongs.push(pivot);
    }

    // 底部瞄准光环（投射到舱底，辅助深度定位）
    var aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xf08c8c, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    aimRing.rotation.x = -Math.PI / 2;
    aimRing.position.y = 2.33 - 5.05;
    carriage.add(aimRing);

    assembly.userData = { carriage: carriage, cable: cable, head: head, prongs: prongs, aimRing: aimRing };
    setClawOpen(assembly, 0.55);
    return assembly;
  }

  function setClawOpen(assembly, ratio) {
    var rot = -0.18 + Math.max(0, Math.min(1, ratio)) * 0.64;
    assembly.userData.prongs.forEach(function (p) { p.rotation.z = rot; });
  }

  function setClawPosition(assembly, x, z, depth) {
    var cx = Math.max(-1.12, Math.min(1.12, x));
    var cz = Math.max(-0.88, Math.min(0.88, z));
    var len = Math.max(0.45, Math.min(2.15, depth));
    assembly.position.z = cz;
    assembly.userData.carriage.position.x = cx;
    assembly.userData.cable.scale.y = len;
    assembly.userData.cable.position.y = -len * 0.5;
    assembly.userData.head.position.y = -len;
  }

  function createDollMesh(def) {
    if (customGlbCache[def.id]) {
      var custom = customGlbCache[def.id].clone(true);
      custom.userData = { isCustomGlb: true };
      return custom;
    }
    var g = new THREE.Group();
    var eyeMat = stdMat(0x2d201c, 0.1, 0.05);

    if (def.id === 'cloud_sheep') {
      var wool = stdMat(0xf7efe1, 0.88, 0.0);
      var skin = stdMat(0xffe4d6, 0.72, 0.0);
      var hornMat = stdMat(0xdcb466, 0.32, 0.55);
      var b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), wool);
      b.position.y = 0.26;
      g.add(b);
      var h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), wool);
      h.position.y = 0.58;
      g.add(h);
      var face = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), skin);
      face.position.set(0, 0.56, 0.1);
      g.add(face);
      [-1, 1].forEach(function (s) {
        var horn = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.036, 8, 12, Math.PI * 1.4), hornMat);
        horn.position.set(s * 0.2, 0.72, 0.02);
        horn.rotation.y = s * 0.5;
        g.add(horn);
      });
    } else if (def.id === 'space_axolotl') {
      var pink = stdMat(0xf2c6de, 0.65, 0.04);
      var frill = stdMat(0xc8a8ea, 0.55, 0.05);
      var ab = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), pink);
      ab.scale.set(0.95, 1.12, 0.9);
      ab.position.y = 0.26;
      g.add(ab);
      var ah = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), pink);
      ah.scale.set(1.12, 0.92, 0.98);
      ah.position.y = 0.58;
      g.add(ah);
      [-1, 1].forEach(function (s) {
        var e = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), eyeMat);
        e.position.set(s * 0.09, 0.6, 0.2);
        g.add(e);
        for (var j = -1; j <= 1; j++) {
          var gill = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 8), frill);
          gill.position.set(s * 0.26, 0.58 + j * 0.06, 0);
          gill.rotation.z = s * (-1.3 + j * 0.3);
          g.add(gill);
        }
      });
    } else if (def.id === 'moon_fox') {
      var fur = stdMat(0xe5c8f7, 0.76, 0.02);
      var gold = stdMat(0xf7d774, 0.25, 0.45);
      var fb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), fur);
      fb.scale.set(1.0, 0.92, 1.2);
      fb.position.y = 0.24;
      g.add(fb);
      var fh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), fur);
      fh.position.set(0, 0.52, 0.12);
      g.add(fh);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 8), fur);
        ear.position.set(s * 0.13, 0.74, 0.1);
        ear.rotation.z = s * -0.2;
        g.add(ear);
      });
      var moon = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.014, 6, 12, Math.PI * 1.2), gold);
      moon.position.set(0, 0.6, 0.32);
      g.add(moon);
    } else if (def.id === 'aurora_penguin') {
      var ice = stdMat(0xb6cff2, 0.68, 0.04);
      var bellyMat = stdMat(0xfbf8f1, 0.74, 0.0);
      var beanieMat = stdMat(0xa5dfd0, 0.82, 0.0);
      var starMat = stdMat(0xf7e188, 0.35, 0.12);
      var beakMat = stdMat(0xf3ad6f, 0.52, 0.02);

      var pb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), ice);
      pb.scale.set(1.0, 1.18, 0.95);
      pb.position.y = 0.28;
      g.add(pb);

      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), bellyMat);
      belly.scale.set(0.92, 1.1, 0.78);
      belly.position.set(0, 0.26, 0.11);
      g.add(belly);

      var ph = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), ice);
      ph.position.y = 0.56;
      g.add(ph);

      var hat = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
      hat.position.y = 0.6;
      g.add(hat);

      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.045, 8, 16), beanieMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.62;
      g.add(rim);

      var pom = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), starMat);
      pom.position.y = 0.85;
      g.add(pom);

      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 8), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.54, 0.22);
      g.add(beak);

      [-1, 1].forEach(function (s) {
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
        eye.position.set(s * 0.085, 0.57, 0.18);
        g.add(eye);
        var wing = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), ice);
        wing.scale.set(0.55, 1.55, 0.7);
        wing.position.set(s * 0.25, 0.3, 0.02);
        wing.rotation.z = s * 0.35;
        g.add(wing);
        var foot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beakMat);
        foot.scale.set(1.0, 0.45, 1.35);
        foot.position.set(s * 0.1, 0.03, 0.06);
        g.add(foot);
      });
    } else if (def.id === 'jelly_seal') {
      var sofubi = new THREE.MeshStandardMaterial({
        color: 0xd9f2fa, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.78
      });
      var sb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), sofubi);
      sb.scale.set(1.05, 0.84, 1.34);
      sb.position.y = 0.22;
      g.add(sb);
      [-1, 1].forEach(function (s) {
        var e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
        e.position.set(s * 0.09, 0.28, 0.32);
        g.add(e);
      });
    } else if (def.id === 'star_whale') {
      var starWhaleMat = new THREE.MeshStandardMaterial({
        color: 0xbdd5fa, roughness: 0.15, metalness: 0.22, transparent: true, opacity: 0.85
      });
      var wb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), starWhaleMat);
      wb.scale.set(1.0, 0.82, 1.32);
      wb.position.y = 0.26;
      g.add(wb);
      var wt = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 8), starWhaleMat);
      wt.rotation.x = -Math.PI * 0.45;
      wt.position.set(0, 0.32, -0.4);
      g.add(wt);
    } else {
      // 马卡龙扭蛋
      var capColors = [0xf6b8c6, 0xb8e0d2, 0xf7e1a0, 0xd4c1f0, 0xb5d8f7];
      var cHex = capColors[Math.floor(Math.random() * capColors.length)];
      var topM = new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.14, transparent: true, opacity: 0.8 });
      var botM = stdMat(0xffffff, 0.25, 0.04, 0.65);
      var tHalf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), topM);
      var bHalf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), botM);
      tHalf.position.y = 0.2;
      bHalf.position.y = 0.2;
      g.add(tHalf);
      g.add(bHalf);
    }

    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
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
