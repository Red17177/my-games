(function (global) {
  'use strict';

  // 9 阶原创甜点动物定义（与 42 张混元 3D 三视图角色一一对应）
  var TIER_DEFS = [
    { id: 'macaron_chick',   name: '蓝莓马卡龙小鸡', shortName: '小鸡',   radius: 0.36, score: 4,   color: 0x9aa4e8, css: '#9AA4E8', accent: 0x3b4899 },
    { id: 'mochi_bunny',     name: '草莓大福兔',     shortName: '大福兔', radius: 0.46, score: 10,  color: 0xf8c6d4, css: '#F8C6D4', accent: 0xe64962 },
    { id: 'matcha_cat',      name: '抹茶铜锣烧猫',   shortName: '抹茶猫', radius: 0.56, score: 20,  color: 0x9bb86b, css: '#9BB86B', accent: 0x6f8c42 },
    { id: 'pudding_shiba',   name: '焦糖布丁柴犬',   shortName: '布丁柴', radius: 0.68, score: 36,  color: 0xf5cc7a, css: '#F5CC7A', accent: 0xa65c26 },
    { id: 'croissant_panda', name: '可颂小熊猫',     shortName: '可颂熊', radius: 0.80, score: 60,  color: 0xc96f32, css: '#C96F32', accent: 0x6e3514 },
    { id: 'puff_bear',       name: '泡芙北极熊',     shortName: '泡芙熊', radius: 0.93, score: 100, color: 0xf6e6c8, css: '#F6E6C8', accent: 0xd9a760 },
    { id: 'tiramisu_capy',   name: '提拉米苏卡皮巴拉', shortName: '水豚', radius: 1.07, score: 160, color: 0xb38258, css: '#B38258', accent: 0x5c3720 },
    { id: 'cloud_whale',     name: '云朵戚风鲸',     shortName: '戚风鲸', radius: 1.22, score: 240, color: 0xa9cfe8, css: '#A9CFE8', accent: 0xf4f8fc },
    { id: 'souffle_cat',     name: '皇冠舒芙蕾猫',   shortName: '皇冠猫', radius: 1.38, score: 320, color: 0xf5d69b, css: '#F5D69B', accent: 0xd98a2b }
  ];

  var matCache = {};
  var customGlbCache = {};
  var proceduralTierCache = {};

  function matteMat(hex, rough) {
    var k = 'm_' + hex + '_' + (rough || 0.78);
    if (!matCache[k]) {
      matCache[k] = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: rough !== undefined ? rough : 0.78,
        metalness: 0.02
      });
    }
    return matCache[k];
  }

  function glossyMat(hex, rough, opacity) {
    var k = 'g_' + hex + '_' + (rough || 0.12) + '_' + (opacity || 1);
    if (!matCache[k]) {
      matCache[k] = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: rough !== undefined ? rough : 0.12,
        metalness: 0.08,
        transparent: opacity !== undefined && opacity < 1,
        opacity: opacity !== undefined ? opacity : 1
      });
    }
    return matCache[k];
  }

  function addFace(group, r, yOff, zOff) {
    var eyeMat = glossyMat(0x2b1d16, 0.08);
    var hlMat = glossyMat(0xffffff, 0.05);
    var blushMat = matteMat(0xf497a3, 0.85);

    [-1, 1].forEach(function (side) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.1, 10, 8), eyeMat);
      eye.position.set(side * r * 0.28, yOff, zOff);
      group.add(eye);

      var hl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.034, 6, 6), hlMat);
      hl.position.set(side * r * 0.28 + r * 0.03, yOff + r * 0.034, zOff + r * 0.075);
      group.add(hl);

      var blush = new THREE.Mesh(new THREE.SphereGeometry(r * 0.11, 8, 6), blushMat);
      blush.scale.set(1.2, 0.68, 0.4);
      blush.position.set(side * r * 0.46, yOff - r * 0.09, zOff - r * 0.04);
      group.add(blush);
    });

    var nose = new THREE.Mesh(new THREE.SphereGeometry(r * 0.055, 8, 6), matteMat(0xe07a7a, 0.55));
    nose.scale.set(1.2, 0.8, 0.8);
    nose.position.set(0, yOff - r * 0.05, zOff + r * 0.05);
    group.add(nose);
  }

  // 预留混元 3D GLB 自动挂载：把同名 .glb 放进 ./assets/models/<id>.glb 后调用即可自动替换
  function preloadCustomGlbs(onReady) {
    if (!global.THREE || !THREE.GLTFLoader) {
      if (onReady) onReady();
      return;
    }
    var loader = new THREE.GLTFLoader();
    var pending = TIER_DEFS.length;
    TIER_DEFS.forEach(function (def) {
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
          var scale = (def.radius * 2.02) / maxDim;
          var wrapper = new THREE.Group();
          root.scale.setScalar(scale);
          root.position.sub(center.multiplyScalar(scale));
          wrapper.add(root);
          customGlbCache[def.id] = wrapper;
          if (--pending === 0 && onReady) onReady();
        },
        undefined,
        function () {
          // 找不到外部 .glb 时静默回退程序化模型，保证零报错秒开
          if (--pending === 0 && onReady) onReady();
        }
      );
    });
  }

  function createTierMesh(tierIndex) {
    var idx = Math.max(0, Math.min(TIER_DEFS.length - 1, tierIndex | 0));
    var def = TIER_DEFS[idx];

    if (customGlbCache[def.id]) {
      var custom = customGlbCache[def.id].clone(true);
      custom.userData = { tier: idx, radius: def.radius, squashTime: 0, isCustomGlb: true };
      return custom;
    }

    if (proceduralTierCache[idx]) {
      var cached = proceduralTierCache[idx].clone(true);
      cached.userData = { tier: idx, radius: def.radius, squashTime: 0 };
      return cached;
    }

    var g = new THREE.Group();
    var r = def.radius;
    var bodyMat = matteMat(def.color, 0.76);
    var accMat = matteMat(def.accent, 0.65);
    var creamMat = matteMat(0xfff7e8, 0.82);

    var body = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), bodyMat);
    body.scale.set(1.01, 0.96, 0.98);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    if (idx === 0) {
      var fill = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, r * 0.18, 8, 20), creamMat);
      fill.rotation.x = Math.PI / 2;
      g.add(fill);
      var berry = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 10, 8), glossyMat(0x3a4894, 0.2));
      berry.position.set(0, r * 0.92, 0);
      g.add(berry);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.28, 8), matteMat(0xf4a836, 0.5));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, r * 0.1, r * 0.96);
      g.add(beak);
      addFace(g, r, r * 0.22, r * 0.88);
    } else if (idx === 1) {
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.SphereGeometry(r * 0.2, 10, 8), bodyMat);
        ear.scale.set(0.8, 1.75, 0.65);
        ear.position.set(s * r * 0.45, r * 0.84, 0);
        ear.rotation.z = s * -0.25;
        g.add(ear);
      });
      var straw = new THREE.Mesh(new THREE.ConeGeometry(r * 0.2, r * 0.34, 10), glossyMat(0xe6455c, 0.22));
      straw.position.set(r * 0.16, r * 0.98, r * 0.06);
      straw.rotation.z = -0.2;
      g.add(straw);
      addFace(g, r, r * 0.14, r * 0.9);
    } else if (idx === 2) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.11, 8, 22), matteMat(0xd99b52, 0.72));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -r * 0.16;
      g.add(ring);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.34, 8), bodyMat);
        ear.position.set(s * r * 0.5, r * 0.82, 0);
        ear.rotation.z = s * -0.26;
        g.add(ear);
      });
      var butter = new THREE.Mesh(new THREE.BoxGeometry(r * 0.3, r * 0.16, r * 0.3), glossyMat(0xffe999, 0.24));
      butter.position.set(0, r * 0.94, 0);
      g.add(butter);
      addFace(g, r, r * 0.16, r * 0.91);
    } else if (idx === 3) {
      var cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.98, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.43), glossyMat(0x9c4e1c, 0.12));
      cap.position.y = r * 0.05;
      g.add(cap);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(r * 0.23, r * 0.36, 8), accMat);
        ear.position.set(s * r * 0.5, r * 0.84, 0);
        ear.rotation.z = s * -0.28;
        g.add(ear);
      });
      addFace(g, r, r * 0.1, r * 0.92);
    } else if (idx === 4) {
      for (var k = -1; k <= 1; k++) {
        var fold = new THREE.Mesh(new THREE.TorusGeometry(r * (0.93 - Math.abs(k) * 0.08), r * 0.13, 8, 20), accMat);
        fold.rotation.x = Math.PI / 2;
        fold.position.y = k * r * 0.26;
        g.add(fold);
      }
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 10, 8), creamMat);
        ear.position.set(s * r * 0.55, r * 0.78, 0);
        g.add(ear);
      });
      addFace(g, r, r * 0.18, r * 0.92);
    } else if (idx === 5) {
      var whip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, r * 0.42, 12), creamMat);
      whip.position.set(0, r * 1.0, 0);
      g.add(whip);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.SphereGeometry(r * 0.21, 10, 8), bodyMat);
        ear.position.set(s * r * 0.56, r * 0.76, 0);
        g.add(ear);
      });
      var rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.15, 8, 22), creamMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -r * 0.12;
      g.add(rim);
      addFace(g, r, r * 0.16, r * 0.93);
    } else if (idx === 6) {
      var cocoa = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, r * 0.12, 8, 24), accMat);
      cocoa.rotation.x = Math.PI / 2;
      cocoa.position.y = -r * 0.08;
      g.add(cocoa);
      var cLayer = new THREE.Mesh(new THREE.TorusGeometry(r * 0.95, r * 0.12, 8, 24), creamMat);
      cLayer.rotation.x = Math.PI / 2;
      cLayer.position.y = -r * 0.32;
      g.add(cLayer);
      var orange = new THREE.Mesh(new THREE.SphereGeometry(r * 0.18, 12, 10), glossyMat(0xf2871d, 0.28));
      orange.position.set(0, r * 1.0, 0);
      g.add(orange);
      addFace(g, r, r * 0.24, r * 0.92);
    } else if (idx === 7) {
      for (var c = 0; c < 6; c++) {
        var ang = (c / 6) * Math.PI * 2;
        var puff = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 10, 8), creamMat);
        puff.position.set(Math.cos(ang) * r * 0.35, r * 0.8, Math.sin(ang) * r * 0.35);
        g.add(puff);
      }
      [-1, 1].forEach(function (s) {
        var fin = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 10, 8), bodyMat);
        fin.scale.set(1.4, 0.55, 0.85);
        fin.position.set(s * r * 0.88, -r * 0.15, r * 0.08);
        fin.rotation.z = s * -0.32;
        g.add(fin);
      });
      addFace(g, r, r * 0.08, r * 0.94);
    } else {
      var midLayer = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.2, 10, 26), bodyMat);
      midLayer.rotation.x = Math.PI / 2;
      midLayer.position.y = -r * 0.26;
      g.add(midLayer);
      var syrup = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, r * 0.11, 8, 26), glossyMat(0xd98026, 0.1, 0.92));
      syrup.rotation.x = Math.PI / 2;
      syrup.position.y = -r * 0.04;
      g.add(syrup);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.36, 10), matteMat(0xe6a15c, 0.72));
        ear.position.set(s * r * 0.5, r * 0.84, 0);
        ear.rotation.z = s * -0.22;
        g.add(ear);
      });
      var crown = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.34, r * 0.24, r * 0.32, 8, 1, true),
        glossyMat(0xffd25a, 0.12, 0.85)
      );
      crown.material.side = THREE.DoubleSide;
      crown.position.set(0, r * 1.02, 0);
      g.add(crown);
      addFace(g, r, r * 0.24, r * 0.92);
    }

    proceduralTierCache[idx] = g;
    var inst = g.clone(true);
    inst.userData = { tier: idx, radius: def.radius, squashTime: 0 };
    return inst;
  }

  // 创建暖瓷烘焙玻璃罐容器
  function createBakeryJar(halfW, floorY, topY, dangerY) {
    var jar = new THREE.Group();
    var w = halfW * 2;
    var h = topY - floorY;
    var depth = 2.9;

    var woodMat = matteMat(0xd7b793, 0.68);
    var brassMat = new THREE.MeshStandardMaterial({ color: 0xcba662, roughness: 0.3, metalness: 0.68 });
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      depthWrite: false
    });

    // 底部木质暖瓷托盘
    var base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.42, depth + 0.5), woodMat);
    base.position.set(0, floorY - 0.21, 0);
    base.receiveShadow = true;
    jar.add(base);

    // 罐内柔和背板
    var backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 0.12, h + 0.2),
      new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.92, transparent: true, opacity: 0.65 })
    );
    backWall.position.set(0, (floorY + topY) / 2, -depth / 2);
    backWall.receiveShadow = true;
    jar.add(backWall);

    // 左右玻璃侧壁 + 黄铜细边柱
    [-1, 1].forEach(function (s) {
      var sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, depth), glassMat);
      sideGlass.position.set(s * (halfW + 0.06), (floorY + topY) / 2, 0);
      jar.add(sideGlass);

      var pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, h + 0.12, 12), brassMat);
      pillar.position.set(s * (halfW + 0.08), (floorY + topY) / 2, depth / 2);
      jar.add(pillar);
    });

    // 前透明玻璃面
    var frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    frontGlass.position.set(0, (floorY + topY) / 2, depth / 2);
    jar.add(frontGlass);

    // 警戒红虚线
    var lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-halfW, dangerY, depth / 2 + 0.03),
      new THREE.Vector3(halfW, dangerY, depth / 2 + 0.03)
    ]);
    var lineMat = new THREE.LineDashedMaterial({
      color: 0xd94d4d,
      dashSize: 0.24,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.45
    });
    var dangerLine = new THREE.Line(lineGeo, lineMat);
    dangerLine.computeLineDistances();
    jar.add(dangerLine);

    jar.userData = { dangerLine: dangerLine, dangerMat: lineMat };
    return jar;
  }

  function triggerSquash(mesh) {
    if (mesh && mesh.userData) mesh.userData.squashTime = 1.0;
  }

  function updateSquash(mesh, dt) {
    if (!mesh || !mesh.userData || mesh.userData.squashTime <= 0) return;
    mesh.userData.squashTime = Math.max(0, mesh.userData.squashTime - dt * 3.4);
    var t = mesh.userData.squashTime;
    var w = Math.sin(t * Math.PI * 3.0) * t * 0.24;
    mesh.scale.set(1 + w, 1 - w * 1.12, 1 + w);
    if (t <= 0) mesh.scale.set(1, 1, 1);
  }

  function disposeCaches() {
    var disposedGeos = [];
    function disposeGroup(grp) {
      if (!grp || typeof grp.traverse !== 'function') return;
      grp.traverse(function (obj) {
        if (obj.geometry && typeof obj.geometry.dispose === 'function' && disposedGeos.indexOf(obj.geometry) === -1) {
          disposedGeos.push(obj.geometry);
          obj.geometry.dispose();
        }
      });
    }
    for (var k in proceduralTierCache) {
      if (Object.prototype.hasOwnProperty.call(proceduralTierCache, k)) disposeGroup(proceduralTierCache[k]);
    }
    for (var gKey in customGlbCache) {
      if (Object.prototype.hasOwnProperty.call(customGlbCache, gKey)) disposeGroup(customGlbCache[gKey]);
    }
    for (var mKey in matCache) {
      if (Object.prototype.hasOwnProperty.call(matCache, mKey) && matCache[mKey] && typeof matCache[mKey].dispose === 'function') {
        matCache[mKey].dispose();
      }
    }
  }

  global.MochiModels = {
    TIER_DEFS: TIER_DEFS,
    createTierMesh: createTierMesh,
    createBakeryJar: createBakeryJar,
    preloadCustomGlbs: preloadCustomGlbs,
    triggerSquash: triggerSquash,
    updateSquash: updateSquash,
    disposeCaches: disposeCaches
  };
})(window);
