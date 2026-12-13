/* 奶蛙快跑 · 东北雪林世界生成、特色地形、障碍道具与雪怪雪球追兵
 * - 跑向为 -Z（z 递减，distance = -player.z）
 * - 三大循环生态：东北松林木栈道 / 冰冻小溪 / 伐木雪场（每 480m 切换）
 * - 四种分道地形：snow（常规雪地）/ deep（深雪区，-12% 速度 & 踩雪深印）/ ice（冰面，+10% 速度滑冰飘逸）/ plank（木栈道）+ 斜坡跳桥
 * - 追兵组合：开局营地偷吃烤红薯触发，暴走大雪怪推着越滚越大的巨型雪球紧追其后
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;
  var C = SR.CONFIG;

  var CHUNK_LEN = C.CHUNK_LEN; // 40m
  var ROW_LEN = 8;             // 每段 5 行 × 8m
  var ROWS_PER_CHUNK = 5;
  var BIOME_SPAN = 480;

  var scene = null;
  var lowQuality = false;

  var chunks = [];
  var nextChunkZ = 20;         // 从 +20m 覆盖到 -20m 起步区，便于起点后面呈现雪怪与雪地背景
  var chunkIdx = 0;

  var activeItems = [];        // 障碍、斜坡、奶盖豆、道具统一列表
  var campGroup = null;        // 开局偷吃烤红薯篝火营地
  var chaser = null;           // 雪怪 + 巨型雪球追兵

  var nextCoinDist = 45;       // 首串奶盖豆在 45m 引导，随后遵循 COIN_ROW_GAP_MIN..MAX
  var nextPowerDist = 90;

  var scheduledChasms = [];    // 预排程冰窟奇观 [{ zCenter, zEntry, zExit, length, spawned }]
  var nextChasmDist = 370;     // 下一次冰窟中心距离（米）
  var lastSetpieceDist = 0;    // 上一次新立体障碍放置距离（米）

  function getSpCfg() {
    var sp = C.SETPIECES || {};
    var u = sp.UNLOCK_DIST || {};
    return {
      INTRO_SAFE_DIST: sp.INTRO_SAFE_DIST !== undefined ? sp.INTRO_SAFE_DIST : 250,
      UNLOCK_DIST: {
        rolling_snowball: u.rolling_snowball !== undefined ? u.rolling_snowball : 250,
        icicle_gate: u.icicle_gate !== undefined ? u.icicle_gate : 340,
        cracked_ice: u.cracked_ice !== undefined ? u.cracked_ice : 460,
        sliding_log: u.sliding_log !== undefined ? u.sliding_log : 620
      },
      CHASM_FIRST_MIN: sp.CHASM_FIRST_MIN !== undefined ? sp.CHASM_FIRST_MIN : 350,
      CHASM_FIRST_MAX: sp.CHASM_FIRST_MAX !== undefined ? sp.CHASM_FIRST_MAX : 410,
      CHASM_GAP_MIN: sp.CHASM_GAP_MIN !== undefined ? sp.CHASM_GAP_MIN : 350,
      CHASM_GAP_MAX: sp.CHASM_GAP_MAX !== undefined ? sp.CHASM_GAP_MAX : 500,
      CHASM_LEN_MIN: sp.CHASM_LEN_MIN !== undefined ? sp.CHASM_LEN_MIN : 22,
      CHASM_LEN_MAX: sp.CHASM_LEN_MAX !== undefined ? sp.CHASM_LEN_MAX : 26,
      CHASM_CLEAR_BUFFER: sp.CHASM_CLEAR_BUFFER !== undefined ? sp.CHASM_CLEAR_BUFFER : 25,
      SNOWBALL_AFTER_CHASM_PAD: sp.SNOWBALL_AFTER_CHASM_PAD !== undefined ? sp.SNOWBALL_AFTER_CHASM_PAD : 55,
      SETPIECE_ROW_MIN_GAP: sp.SETPIECE_ROW_MIN_GAP !== undefined ? sp.SETPIECE_ROW_MIN_GAP : 14
    };
  }

  function ensureChasmsUpTo(targetDist) {
    var sp = getSpCfg();
    while (nextChasmDist <= targetDist) {
      var len = sp.CHASM_LEN_MIN + Math.random() * (sp.CHASM_LEN_MAX - sp.CHASM_LEN_MIN);
      var zCenter = -nextChasmDist;
      scheduledChasms.push({
        zCenter: zCenter,
        zEntry: zCenter + len * 0.5,
        zExit: zCenter - len * 0.5,
        length: len,
        spawned: false
      });
      nextChasmDist += sp.CHASM_GAP_MIN + Math.random() * (sp.CHASM_GAP_MAX - sp.CHASM_GAP_MIN);
    }
  }

  function isInChasmZone(z, pad) {
    var m = typeof pad === 'number' ? pad : 0;
    for (var i = 0; i < scheduledChasms.length; i++) {
      var ch = scheduledChasms[i];
      if (z <= ch.zEntry + m && z >= ch.zExit - m) return true;
    }
    return false;
  }

  function isNearChasmExit(z, afterPad) {
    var m = typeof afterPad === 'number' ? afterPad : 55;
    for (var i = 0; i < scheduledChasms.length; i++) {
      var ch = scheduledChasms[i];
      if (z <= ch.zEntry + 10 && z >= ch.zExit - m) return true;
    }
    return false;
  }

  function spawnDueChasms(zStart, zEnd) {
    if (!SR.Setpieces || typeof SR.Setpieces.spawnSetpiece !== 'function') return;
    for (var i = 0; i < scheduledChasms.length; i++) {
      var ch = scheduledChasms[i];
      if (!ch.spawned && ch.zCenter <= zStart && ch.zCenter > zEnd) {
        ch.spawned = true;
        SR.Setpieces.spawnSetpiece('ice_chasm_vine', ch.zCenter, { length: ch.length });
      }
    }
  }

  var mats = {};
  var geoms = {};

  function initMaterials() {
    if (mats.ready) return;
    mats.ready = true;

    mats.snowSide = new THREE.MeshStandardMaterial({ color: 0xe6f1fb, roughness: 0.92, metalness: 0.0 });
    mats.woodDark = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    mats.woodPlank = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.82 });
    mats.woodLight = new THREE.MeshStandardMaterial({ color: 0xb07c4f, roughness: 0.8 });
    mats.pineDark = new THREE.MeshStandardMaterial({ color: 0x204d34, roughness: 0.85 });
    mats.pineMid = new THREE.MeshStandardMaterial({ color: 0x2c6343, roughness: 0.85 });
    mats.snowCap = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    mats.ice = new THREE.MeshStandardMaterial({
      color: 0x8be2ff,
      roughness: 0.09,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82
    });
    mats.iceCrack = new THREE.MeshBasicMaterial({ color: 0xeafaff, transparent: true, opacity: 0.7 });
    mats.iceRock = new THREE.MeshStandardMaterial({ color: 0x99d9f2, roughness: 0.22, metalness: 0.15 });
    mats.creekBank = new THREE.MeshStandardMaterial({ color: 0x7ba8c7, roughness: 0.35 });
    mats.lantern = new THREE.MeshStandardMaterial({
      color: 0xe63928,
      emissive: 0xff3b1f,
      emissiveIntensity: 0.65,
      roughness: 0.4
    });
    // 3D 软陶「奶盖冻 / 迷你奶盖杯」共用低多边形材质（零额外分配，高帧率）
    mats.naigaiCup = new THREE.MeshStandardMaterial({
      color: 0xe38c2b,
      emissive: 0x8f3f05,
      emissiveIntensity: 0.28,
      roughness: 0.52,
      metalness: 0.04
    });
    mats.naigaiRim = new THREE.MeshStandardMaterial({
      color: 0xf7c865,
      emissive: 0x995a00,
      emissiveIntensity: 0.22,
      roughness: 0.44,
      metalness: 0.06
    });
    mats.naigaiFoam = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      emissive: 0xffe4b5,
      emissiveIntensity: 0.24,
      roughness: 0.58,
      metalness: 0.0
    });
    mats.naigaiSwirl = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff0d4,
      emissiveIntensity: 0.26,
      roughness: 0.50,
      metalness: 0.0
    });
    mats.naigaiPearl = new THREE.MeshStandardMaterial({
      color: 0xf4a51c,
      emissive: 0xb85e00,
      emissiveIntensity: 0.36,
      roughness: 0.30,
      metalness: 0.08
    });
    mats.naigaiAura = new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      transparent: true,
      opacity: 0.56
    });
    mats.carrot = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.55 });
    mats.charcoal = new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.7 });
    mats.redCloth = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.7 });
    mats.gold = new THREE.MeshStandardMaterial({ color: 0xffb830, emissive: 0x995500, emissiveIntensity: 0.3, roughness: 0.3 });
    mats.warmer = new THREE.MeshStandardMaterial({ color: 0xff6820, emissive: 0xff3b00, emissiveIntensity: 0.65, roughness: 0.35 });
    mats.sugar = new THREE.MeshStandardMaterial({ color: 0xe82a34, emissive: 0x881018, emissiveIntensity: 0.35, roughness: 0.25 });
    mats.hatGreen = new THREE.MeshStandardMaterial({ color: 0x3b6344, roughness: 0.85 });
    mats.hatFur = new THREE.MeshStandardMaterial({ color: 0x8c735a, roughness: 0.95 });
    mats.boot = new THREE.MeshStandardMaterial({ color: 0x3f88f5, roughness: 0.5 });
    mats.potatoSkin = new THREE.MeshStandardMaterial({ color: 0x7a3822, roughness: 0.85 });
    mats.potatoInside = new THREE.MeshStandardMaterial({ color: 0xffa82b, emissive: 0xd96600, emissiveIntensity: 0.45, roughness: 0.6 });
    mats.yetiFur = new THREE.MeshStandardMaterial({ color: 0xd8e6f2, roughness: 0.92 });
    mats.yetiBack = new THREE.MeshStandardMaterial({ color: 0x8fa8c4, roughness: 0.92 });
    mats.yetiFace = new THREE.MeshStandardMaterial({ color: 0x5c7288, roughness: 0.75 });
    mats.yetiEye = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1e1e, emissiveIntensity: 0.9 });
    mats.fireGlow = new THREE.MeshBasicMaterial({ color: 0xff8a24, transparent: true, opacity: 0.9 });

    geoms.box = new THREE.BoxGeometry(1, 1, 1);
    geoms.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
    geoms.cone = new THREE.ConeGeometry(0.5, 1, 10);
    geoms.sphere = new THREE.SphereGeometry(0.5, 14, 10);

    // 3D 软陶奶盖杯共用几何体：暖琥珀圆杯托 + 焦糖杯沿 + 乳白厚奶霜 + 溢出奶滴 + 软萌奶油尖尖 + 焦糖珍珠 + 暖金光环
    geoms.naigaiCup = new THREE.CylinderGeometry(0.24, 0.165, 0.27, 12);
    geoms.naigaiRim = new THREE.TorusGeometry(0.232, 0.032, 6, 14);
    geoms.naigaiRim.rotateX(Math.PI / 2);
    geoms.naigaiFoam = new THREE.SphereGeometry(0.285, 12, 8);
    geoms.naigaiDrip = new THREE.SphereGeometry(0.082, 8, 6);
    geoms.naigaiSwirl = new THREE.ConeGeometry(0.115, 0.19, 10);
    geoms.naigaiSwirlTip = new THREE.SphereGeometry(0.044, 7, 5);
    geoms.naigaiPearl = new THREE.SphereGeometry(0.048, 7, 5);
    geoms.naigaiAura = new THREE.TorusGeometry(0.35, 0.022, 6, 16);
    geoms.naigaiAura.rotateX(Math.PI / 2 - 0.28);
  }

  // 创建与 SnowCanvas 完全对齐世界 UV 的厚雪带几何体
  function createWorldMappedPlane(w, len, wxCenter, wzCenter, zStart) {
    var geom = new THREE.PlaneGeometry(w, len, 1, 2);
    geom.rotateX(-Math.PI / 2);
    var pos = geom.attributes.position;
    var uv = geom.attributes.uv;
    var zEnd = zStart - CHUNK_LEN;
    for (var i = 0; i < pos.count; i++) {
      var wx = wxCenter + pos.getX(i);
      var wz = wzCenter + pos.getZ(i);
      uv.setXY(i, (wx + 4.0) / 8.0, (zStart - wz) / CHUNK_LEN);
    }
    uv.needsUpdate = true;
    return geom;
  }

  function biomeIndexAtDist(dist) {
    var idx = Math.floor(Math.max(0, dist) / BIOME_SPAN) % C.BIOMES.length;
    return idx;
  }

  // ------------------------------------------------------------------
  // 装饰物建造器（松树 / 东北木屋 / 冰溪岩石芦苇 / 原木堆）
  // ------------------------------------------------------------------
  function buildPine(scale, withSnow) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(geoms.cyl, mats.woodDark);
    trunk.scale.set(0.32, 1.5, 0.32);
    trunk.position.y = 0.75;
    g.add(trunk);

    var tiers = [
      { y: 1.5, r: 1.35, h: 1.6 },
      { y: 2.5, r: 1.05, h: 1.45 },
      { y: 3.4, r: 0.72, h: 1.3 }
    ];
    tiers.forEach(function (t, i) {
      var c = new THREE.Mesh(geoms.cone, i === 0 ? mats.pineDark : mats.pineMid);
      c.scale.set(t.r * 2, t.h, t.r * 2);
      c.position.y = t.y;
      if (!lowQuality) c.castShadow = true;
      g.add(c);
      if (withSnow !== false) {
        var cap = new THREE.Mesh(geoms.cone, mats.snowCap);
        cap.scale.set(t.r * 1.65, t.h * 0.45, t.r * 1.65);
        cap.position.y = t.y + t.h * 0.32;
        g.add(cap);
      }
    });
    g.scale.setScalar(scale || 1);
    return g;
  }

  function buildLogCabin() {
    var g = new THREE.Group();
    var body = new THREE.Mesh(geoms.box, mats.woodPlank);
    body.scale.set(3.2, 2.2, 3.6);
    body.position.y = 1.1;
    g.add(body);

    // 温暖灯光小窗
    var winMat = new THREE.MeshBasicMaterial({ color: 0xffd26a });
    var win = new THREE.Mesh(geoms.box, winMat);
    win.scale.set(0.15, 0.75, 0.9);
    win.position.set(1.62, 1.2, 0.4);
    g.add(win);

    // 人字斜顶 + 厚雪屋顶
    var roof = new THREE.Mesh(geoms.cone, mats.snowCap);
    roof.scale.set(4.6, 1.7, 4.9);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.95;
    g.add(roof);

    // 东北玉米串与红灯笼
    var lantern = new THREE.Mesh(geoms.sphere, mats.lantern);
    lantern.scale.set(0.36, 0.45, 0.36);
    lantern.position.set(1.78, 1.9, -1.0);
    g.add(lantern);

    var corn = new THREE.Mesh(geoms.cyl, mats.gold);
    corn.scale.set(0.16, 0.55, 0.16);
    corn.position.set(1.66, 1.6, 1.2);
    g.add(corn);
    return g;
  }

  function buildLumberPile() {
    var g = new THREE.Group();
    for (var row = 0; row < 3; row++) {
      var cnt = 3 - row;
      for (var i = 0; i < cnt; i++) {
        var log = new THREE.Mesh(geoms.cyl, mats.woodPlank);
        log.rotation.z = Math.PI / 2;
        log.scale.set(0.45, 2.2, 0.45);
        log.position.set(0, 0.23 + row * 0.39, (i - (cnt - 1) * 0.5) * 0.48);
        g.add(log);
      }
    }
    var snowTop = new THREE.Mesh(geoms.box, mats.snowCap);
    snowTop.scale.set(2.1, 0.14, 1.1);
    snowTop.position.set(0, 1.28, 0);
    g.add(snowTop);
    return g;
  }

  // ------------------------------------------------------------------
  // 障碍与道具建造器
  // ------------------------------------------------------------------
  function createObstacleMesh(kind) {
    var g = new THREE.Group();
    if (kind === 'low_log') {
      // 横倒覆雪圆木（可跳越）
      var log = new THREE.Mesh(geoms.cyl, mats.woodPlank);
      log.rotation.z = Math.PI / 2;
      log.scale.set(0.58, 1.85, 0.58);
      log.position.y = 0.29;
      if (!lowQuality) log.castShadow = true;
      g.add(log);
      var cap = new THREE.Mesh(geoms.box, mats.snowCap);
      cap.scale.set(1.75, 0.14, 0.42);
      cap.position.y = 0.56;
      g.add(cap);
    } else if (kind === 'snowman') {
      // 东北大雪人（可跳越，狂笑时震碎成雪球与帽子胡萝卜）
      var btm = new THREE.Mesh(geoms.sphere, mats.snowCap);
      btm.scale.set(0.86, 0.78, 0.86); btm.position.y = 0.38;
      if (!lowQuality) btm.castShadow = true;
      g.add(btm);
      var top = new THREE.Mesh(geoms.sphere, mats.snowCap);
      top.scale.set(0.58, 0.55, 0.58); top.position.y = 0.88;
      g.add(top);
      var scarf = new THREE.Mesh(geoms.cyl, mats.redCloth);
      scarf.scale.set(0.56, 0.12, 0.56); scarf.position.y = 0.68;
      g.add(scarf);
      var hat = new THREE.Mesh(geoms.cyl, mats.redCloth);
      hat.scale.set(0.45, 0.26, 0.45); hat.position.y = 1.22;
      g.add(hat);
      var nose = new THREE.Mesh(geoms.cone, mats.carrot);
      nose.rotation.x = Math.PI / 2;
      nose.scale.set(0.11, 0.28, 0.11); nose.position.set(0, 0.9, 0.34);
      g.add(nose);
    } else if (kind === 'snow_mound') {
      var mound = new THREE.Mesh(geoms.sphere, mats.snowCap);
      mound.scale.set(1.7, 0.9, 1.35);
      mound.position.y = 0.15;
      g.add(mound);
    } else if (kind === 'high_beam') {
      // 挂红灯笼原木高架横梁（必须滑铲钻过）
      [-0.88, 0.88].forEach(function (sx) {
        var post = new THREE.Mesh(geoms.cyl, mats.woodDark);
        post.scale.set(0.22, 2.35, 0.22);
        post.position.set(sx, 1.18, 0);
        if (!lowQuality) post.castShadow = true;
        g.add(post);
      });
      var beam = new THREE.Mesh(geoms.box, mats.woodPlank);
      beam.scale.set(2.05, 0.55, 0.45);
      beam.position.y = 1.26;
      if (!lowQuality) beam.castShadow = true;
      g.add(beam);
      var snow = new THREE.Mesh(geoms.box, mats.snowCap);
      snow.scale.set(2.1, 0.14, 0.48);
      snow.position.y = 1.56;
      g.add(snow);
      var lan = new THREE.Mesh(geoms.sphere, mats.lantern);
      lan.scale.set(0.28, 0.34, 0.28);
      lan.position.set(0, 1.0, 0.3);
      g.add(lan);
    } else if (kind === 'tall_pine') {
      g.add(buildPine(0.75, true));
    } else if (kind === 'lumber_stack') {
      var st = buildLumberPile();
      st.rotation.y = Math.PI / 2;
      st.scale.set(0.85, 1.3, 0.85);
      g.add(st);
    } else if (kind === 'ice_boulder') {
      var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), mats.iceRock);
      rock.scale.set(1.05, 1.65, 1.0);
      rock.position.y = 1.05;
      if (!lowQuality) rock.castShadow = true;
      g.add(rock);
    }
    return g;
  }

  function createRampMesh() {
    var g = new THREE.Group();
    // 斜坡部分（前半 6m 从 0 爬升至 1.45m）+ 高台部分（后半 4m）
    var slope = new THREE.Mesh(geoms.box, mats.woodPlank);
    slope.scale.set(1.85, 0.2, 6.2);
    slope.rotation.x = Math.atan2(1.45, 6.0);
    slope.position.set(0, 0.68, 2.0);
    g.add(slope);

    var deck = new THREE.Mesh(geoms.box, mats.woodPlank);
    deck.scale.set(1.85, 0.22, 4.0);
    deck.position.set(0, 1.38, -3.0);
    g.add(deck);

    // 两侧红色提示旗杆
    [-0.9, 0.9].forEach(function (sx) {
      var p = new THREE.Mesh(geoms.cyl, mats.woodDark);
      p.scale.set(0.12, 1.5, 0.12);
      p.position.set(sx, 0.72, -3.0);
      g.add(p);
    });
    return g;
  }

  function createPowerMesh(ptype) {
    var g = new THREE.Group();
    if (ptype === 'warmer') {
      // 大笑暖宝宝：炽热橙红心形/暖炉包 + 金光外环
      var pad = new THREE.Mesh(geoms.box, mats.warmer);
      pad.scale.set(0.62, 0.68, 0.24);
      g.add(pad);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 20), mats.gold);
      g.add(ring);
    } else if (ptype === 'magnet') {
      // 冰糖葫芦磁铁
      var stick = new THREE.Mesh(geoms.cyl, mats.woodLight);
      stick.scale.set(0.06, 1.05, 0.06);
      g.add(stick);
      [-0.18, 0.06, 0.3].forEach(function (yy) {
        var haw = new THREE.Mesh(geoms.sphere, mats.sugar);
        haw.scale.setScalar(0.24);
        haw.position.y = yy;
        g.add(haw);
      });
    } else if (ptype === 'hat') {
      // 雷锋帽护盾
      var crown = new THREE.Mesh(geoms.sphere, mats.hatGreen);
      crown.scale.set(0.62, 0.5, 0.62); crown.position.y = 0.05;
      g.add(crown);
      var visor = new THREE.Mesh(geoms.box, mats.hatFur);
      visor.scale.set(0.55, 0.22, 0.2); visor.position.set(0, 0.06, 0.28);
      g.add(visor);
      var star = new THREE.Mesh(geoms.sphere, mats.redCloth);
      star.scale.set(0.14, 0.14, 0.08); star.position.set(0, 0.12, 0.38);
      g.add(star);
    } else if (ptype === 'boots') {
      // 弹簧棉靴
      [-0.16, 0.16].forEach(function (sx) {
        var b = new THREE.Mesh(geoms.box, mats.boot);
        b.scale.set(0.24, 0.36, 0.38); b.position.set(sx, 0, 0);
        g.add(b);
      });
    } else {
      // 极稀有烤红薯
      var pot = new THREE.Mesh(geoms.sphere, mats.potatoSkin);
      pot.scale.set(0.62, 0.34, 0.36);
      pot.rotation.z = 0.3;
      g.add(pot);
      var meat = new THREE.Mesh(geoms.sphere, mats.potatoInside);
      meat.scale.set(0.32, 0.26, 0.26);
      meat.position.x = 0.18;
      g.add(meat);
    }
    g.position.y = 0.72;
    return g;
  }

  // ------------------------------------------------------------------
  // Chunk 生成与地形布局
  // ------------------------------------------------------------------
  var OBSTACLE_DEF = {
    low_log:      { halfW: 0.72, halfD: 0.32, yMin: 0,    yMax: 0.62, smashable: true },
    snowman:      { halfW: 0.45, halfD: 0.42, yMin: 0,    yMax: 1.05, smashable: true },
    snow_mound:   { halfW: 0.72, halfD: 0.55, yMin: 0,    yMax: 0.56, smashable: true },
    high_beam:    { halfW: 0.85, halfD: 0.30, yMin: 0.78, yMax: 2.35, smashable: true },
    tall_pine:    { halfW: 0.52, halfD: 0.52, yMin: 0,    yMax: 3.80, smashable: false },
    lumber_stack: { halfW: 0.78, halfD: 0.62, yMin: 0,    yMax: 2.00, smashable: false },
    ice_boulder:  { halfW: 0.68, halfD: 0.65, yMin: 0,    yMax: 2.30, smashable: false }
  };

  function generateChunk(zStart) {
    var spCfg = getSpCfg();
    var zEnd = zStart - CHUNK_LEN;
    var dist = Math.max(0, -zStart);
    ensureChasmsUpTo(Math.max(0, -zEnd) + spCfg.CHASM_CLEAR_BUFFER + 60);
    spawnDueChasms(zStart, zEnd);

    var bIdx = biomeIndexAtDist(dist);
    var biomeId = C.BIOMES[bIdx].id;
    var slot = SR.SnowCanvas.acquire(zStart);

    var group = new THREE.Group();
    var zCenter = zStart - CHUNK_LEN * 0.5;

    // 1. 主跑道雪面（带实时雪痕 map + bumpMap）
    var roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: slot.tex,
      bumpMap: slot.tex,
      bumpScale: 0.22,
      roughness: 0.88,
      metalness: 0.0
    });
    var roadGeom = new THREE.PlaneGeometry(8, CHUNK_LEN);
    roadGeom.rotateX(-Math.PI / 2);
    var roadMesh = new THREE.Mesh(roadGeom, roadMat);
    roadMesh.position.set(0, 0, zCenter);
    roadMesh.receiveShadow = !lowQuality;
    group.add(roadMesh);

    // 2. 两侧路外环境（松林雪坡 / 冰封小溪 / 伐木场）
    [-1, 1].forEach(function (side) {
      var sideGeo = new THREE.PlaneGeometry(34, CHUNK_LEN);
      sideGeo.rotateX(-Math.PI / 2);
      var mat = biomeId === 'creek' ? mats.creekBank : mats.snowSide;
      var mesh = new THREE.Mesh(sideGeo, mat);
      mesh.position.set(side * 21, biomeId === 'creek' ? -0.18 : 0.04, zCenter);
      mesh.receiveShadow = !lowQuality;
      group.add(mesh);

      if (biomeId === 'creek') {
        var iceBand = new THREE.Mesh(new THREE.PlaneGeometry(16, CHUNK_LEN), mats.ice);
        iceBand.rotation.x = -Math.PI / 2;
        iceBand.position.set(side * 12, -0.05, zCenter);
        group.add(iceBand);
      }
    });

    // 跑道两侧木栈桩/护栏（冰窟奇观区间内自动避让，改由冰窟专属警示桩与古松拱门承接）
    for (var p = 0; p < 5; p++) {
      var pz = zStart - 4 - p * 8;
      if (isInChasmZone(pz, 2.5)) continue;
      [-4.1, 4.1].forEach(function (sx) {
        var post = new THREE.Mesh(geoms.cyl, mats.woodDark);
        post.scale.set(0.18, 0.8, 0.18);
        post.position.set(sx, 0.35, pz);
        group.add(post);
      });
    }

    // 路边东北风景装饰（冰窟本体与拱门立柱附近留白，避免视觉穿插）
    for (var d = 0; d < 6; d++) {
      var dz = zStart - 3 - d * 6.5;
      if (isInChasmZone(dz, 3.2)) continue;
      [-1, 1].forEach(function (side) {
        var rx = side * (5.6 + ((d * 37 + chunkIdx * 13) % 7));
        if (biomeId === 'logging' && d === 2 && side > 0) {
          var pile = buildLumberPile();
          pile.position.set(rx, 0, dz);
          group.add(pile);
        } else if (biomeId === 'forest' && d === 3 && ((chunkIdx + (side > 0 ? 1 : 0)) % 2 === 0)) {
          var cabin = buildLogCabin();
          cabin.position.set(side * 8.2, 0, dz);
          cabin.rotation.y = side > 0 ? Math.PI : 0;
          group.add(cabin);
        } else if (biomeId === 'creek' && d % 2 === 0) {
          var boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.iceRock);
          boulder.scale.set(1.2, 0.65, 1.0);
          boulder.position.set(side * (6.2 + (d % 3)), 0.15, dz);
          group.add(boulder);
        } else {
          var pine = buildPine(0.85 + ((d + chunkIdx) % 4) * 0.22, true);
          pine.position.set(rx, 0, dz);
          group.add(pine);
        }
      });
    }

    // 3. 5 行 × 3 道地形分配（保证起步段安全，其后生动交错；冰窟区间保持平整底面不与深渊穿模）
    var rows = [];
    var isStartZone = zStart >= 0 && zStart <= 25;
    for (var r = 0; r < ROWS_PER_CHUNK; r++) {
      var rowZStart = zStart - r * ROW_LEN;
      var rowZCenter = rowZStart - ROW_LEN * 0.5;
      var lanes = ['snow', 'snow', 'snow'];
      var inChasmBody = isInChasmZone(rowZCenter, ROW_LEN * 0.5 + 1.0);
      var inChasmClear = isInChasmZone(rowZCenter, spCfg.CHASM_CLEAR_BUFFER);

      if (inChasmBody) {
        lanes = ['snow', 'snow', 'snow'];
      } else if (isStartZone) {
        // 起步区整段 40m 中间铺木栈道，两侧连续厚雪，让玩家充分体验踩雪留痕与滑铲犁雪沟
        lanes = ['deep', 'plank', 'deep'];
      } else {
        for (var l = 0; l < 3; l++) {
          var roll = Math.random();
          if (biomeId === 'forest') {
            lanes[l] = roll < 0.34 ? 'deep' : (roll < 0.52 ? 'plank' : (roll < 0.64 ? 'ice' : 'snow'));
          } else if (biomeId === 'creek') {
            lanes[l] = roll < 0.42 ? 'ice' : (roll < 0.62 ? 'deep' : (roll < 0.76 ? 'plank' : 'snow'));
          } else {
            lanes[l] = roll < 0.42 ? 'deep' : (roll < 0.60 ? 'ice' : (roll < 0.72 ? 'plank' : 'snow'));
          }
        }
        // 确保不会整行全是深雪被迫减速：至少留一条非深雪路线可规划绕行
        if (lanes[0] === 'deep' && lanes[1] === 'deep' && lanes[2] === 'deep') {
          lanes[Math.floor(Math.random() * 3)] = biomeId === 'creek' ? 'ice' : 'snow';
        }
      }

      // 构建地形视觉层
      for (var ln = 0; ln < 3; ln++) {
        var t = lanes[ln];
        var lx = C.LANES[ln];
        if (t === 'deep') {
          // 凸起 5.5cm 松软厚雪层，泛冷蓝雪影 + 蓬松白雪边棱，与常规压实雪面一眼区分
          var dMat = new THREE.MeshStandardMaterial({
            color: 0xd5e8fc,
            map: slot.tex,
            bumpMap: slot.tex,
            bumpScale: 0.36,
            roughness: 0.96,
            metalness: 0.0
          });
          var dGeo = createWorldMappedPlane(2.14, ROW_LEN, lx, rowZCenter, zStart);
          var dMesh = new THREE.Mesh(dGeo, dMat);
          dMesh.position.set(lx, 0.055, rowZCenter);
          dMesh.receiveShadow = !lowQuality;
          group.add(dMesh);

          // 厚雪边界软雪棱 + 点缀蓬松雪包
          [-1.02, 1.02].forEach(function (ox) {
            var rim = new THREE.Mesh(geoms.box, mats.snowCap);
            rim.scale.set(0.22, 0.12, ROW_LEN);
            rim.position.set(lx + ox, 0.05, rowZCenter);
            group.add(rim);
          });
        } else if (t === 'ice') {
          var iMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.14, ROW_LEN), mats.ice);
          iMesh.rotation.x = -Math.PI / 2;
          iMesh.position.set(lx, 0.025, rowZCenter);
          group.add(iMesh);
          // 冰裂纹高光细节
          var crk = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.08), mats.iceCrack);
          crk.rotation.x = -Math.PI / 2;
          crk.rotation.z = (ln === 1 ? 0.4 : -0.45);
          crk.position.set(lx, 0.032, rowZCenter);
          group.add(crk);
        } else if (t === 'plank') {
          var basePlank = new THREE.Mesh(geoms.box, mats.woodDark);
          basePlank.scale.set(2.08, 0.04, ROW_LEN);
          basePlank.position.set(lx, 0.015, rowZCenter);
          group.add(basePlank);
          for (var pl = 0; pl < 8; pl++) {
            var strip = new THREE.Mesh(geoms.box, mats.woodPlank);
            strip.scale.set(2.0, 0.04, 0.78);
            strip.position.set(lx, 0.028, rowZStart - 0.5 - pl * 1.0);
            group.add(strip);
          }
        }
      }

      rows.push({ zStart: rowZStart, zEnd: rowZStart - ROW_LEN, lanes: lanes });

      // 4. 在该行布置障碍 / 斜坡 / 奶盖豆 / 道具（跳过前 28m 新手缓冲，以及冰窟前后 25m 清场缓冲带）
      var rowDist = -rowZCenter;
      if (rowDist > 26 && !inChasmClear) {
        populateRow(group, rowZCenter, rowDist, biomeId, r, isStartZone);
      }
    }

    scene.add(group);
    var ch = {
      id: chunkIdx++,
      zStart: zStart,
      zEnd: zStart - CHUNK_LEN,
      biomeIdx: bIdx,
      slot: slot,
      group: group,
      roadMat: roadMat,
      rows: rows
    };
    chunks.push(ch);
    return ch;
  }

  function spawnRowCollectibles(group, rz, rowDist, usedLanes) {
    // 找一条没有障碍的空闲道放奶盖豆串或道具（避开冰窟本体与缓冲边缘）
    if (isInChasmZone(rz, 8)) return;
    var freeLanes = [0, 1, 2].filter(function (l) { return !usedLanes[l]; });
    if (!freeLanes.length) return;
    var fLane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    if (rowDist >= nextCoinDist) {
      var len = C.COIN_ROW_LEN[0] + Math.floor(Math.random() * (C.COIN_ROW_LEN[1] - C.COIN_ROW_LEN[0] + 1));
      for (var k = 0; k < len; k++) {
        var cz = rz + 2.4 - k * 1.45;
        if (!isInChasmZone(cz, 6)) {
          spawnCoin(group, fLane, C.LANES[fLane], 0.74, cz);
        }
      }
      nextCoinDist = rowDist + C.COIN_ROW_GAP_MIN + Math.random() * (C.COIN_ROW_GAP_MAX - C.COIN_ROW_GAP_MIN);
    } else if (rowDist >= nextPowerDist) {
      var pRoll = Math.random();
      var pType = pRoll < 0.30 ? 'warmer'
        : (pRoll < 0.56 ? 'magnet'
          : (pRoll < 0.78 ? 'hat'
            : (pRoll < 0.94 ? 'boots' : 'potato')));
      var pm = createPowerMesh(pType);
      pm.position.set(C.LANES[fLane], 0.72, rz);
      group.add(pm);
      activeItems.push({
        type: 'power',
        ptype: pType,
        lane: fLane,
        x: C.LANES[fLane],
        y: 0.72,
        z: rz,
        mesh: pm,
        collected: false
      });
      nextPowerDist = rowDist + 85 + Math.random() * 65;
    }
  }

  function spawnClassicObstacleInLane(group, rz, ln, biomeId, allowNonSmashable) {
    var kinds;
    if (!allowNonSmashable) {
      kinds = ['low_log', 'snowman', 'high_beam'];
    } else {
      kinds = biomeId === 'creek'
        ? ['low_log', 'high_beam', 'ice_boulder', 'snowman']
        : (biomeId === 'logging'
          ? ['low_log', 'high_beam', 'lumber_stack', 'snowman']
          : ['low_log', 'snowman', 'high_beam', 'tall_pine', 'snow_mound']);
    }
    var kind = kinds[Math.floor(Math.random() * kinds.length)];
    var om = createObstacleMesh(kind);
    om.position.set(C.LANES[ln], 0, rz);
    group.add(om);
    activeItems.push({
      type: 'obs',
      kind: kind,
      def: OBSTACLE_DEF[kind],
      lane: ln,
      x: C.LANES[ln],
      z: rz,
      mesh: om,
      hit: false,
      nearMissed: false
    });
    return kind;
  }

  function populateRow(group, rz, rowDist, biomeId, rowIdx, isStartZone) {
    var spCfg = getSpCfg();
    // 冰窟前后 25m 绝对清场缓冲（防杂乱障碍干扰起跳与落地）
    if (isInChasmZone(rz, spCfg.CHASM_CLEAR_BUFFER)) return;

    // 10% 概率出现斜坡跳桥（仅不在相邻行连续出现，且距离冰窟足够远）
    if (!isStartZone && rowIdx === 2 && !isInChasmZone(rz, spCfg.CHASM_CLEAR_BUFFER + 8) && Math.random() < 0.35) {
      var rLane = Math.floor(Math.random() * 3);
      var rampMesh = createRampMesh();
      rampMesh.position.set(C.LANES[rLane], 0, rz);
      group.add(rampMesh);
      activeItems.push({
        type: 'ramp',
        lane: rLane,
        x: C.LANES[rLane],
        z: rz,
        zStart: rz + 5.0,
        zEnd: rz - 5.0,
        mesh: rampMesh,
        chunkGroup: group
      });
      // 在高台上放 3 颗奖励奶盖豆
      for (var c = 0; c < 3; c++) {
        spawnCoin(group, rLane, C.LANES[rLane], 1.95, rz - 1.5 - c * 1.6);
      }
      return;
    }

    var usedLanes = [false, false, false];

    // 250m+ 中后期穿插刷新 SR.Setpieces 4 种全新立体障碍（按距离渐进解锁，严格防死局）
    if (!isStartZone &&
        rowDist >= spCfg.INTRO_SAFE_DIST &&
        SR.Setpieces && typeof SR.Setpieces.spawnSetpiece === 'function' &&
        (rowDist - lastSetpieceDist) >= spCfg.SETPIECE_ROW_MIN_GAP) {
      var u = spCfg.UNLOCK_DIST;
      var spPool = [];
      if (rowDist >= u.rolling_snowball && !isNearChasmExit(rz, spCfg.SNOWBALL_AFTER_CHASM_PAD)) {
        spPool.push('rolling_snowball');
      }
      if (rowDist >= u.icicle_gate) spPool.push('icicle_gate');
      if (rowDist >= u.cracked_ice) spPool.push('cracked_ice');
      if (rowDist >= u.sliding_log) spPool.push('sliding_log');

      var spChance = Math.min(0.46, 0.24 + (rowDist - spCfg.INTRO_SAFE_DIST) / 2600);
      if (spPool.length && Math.random() < spChance) {
        var spType = spPool[Math.floor(Math.random() * spPool.length)];
        lastSetpieceDist = rowDist;

        if (spType === 'sliding_log') {
          // 横移滚木占据 2 条相邻轨道：剩余 1 条安全道完全留空，绝不叠加其他障碍
          var sLaneA = Math.floor(Math.random() * 2);
          SR.Setpieces.spawnSetpiece('sliding_log', rz, { lane: sLaneA, laneEnd: sLaneA + 1 });
          usedLanes[sLaneA] = true;
          usedLanes[sLaneA + 1] = true;
        } else if (spType === 'icicle_gate') {
          // 冰柱矮拱门：450m+ 后可刷双道拱门（仍留 1 道畅通 + 拱门本身可滑铲）
          var gateSpan = (rowDist >= 450 && Math.random() < 0.36) ? 2 : 1;
          var gLane = gateSpan === 2 ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3);
          SR.Setpieces.spawnSetpiece('icicle_gate', rz, { lane: gLane, span: gateSpan });
          usedLanes[gLane] = true;
          if (gateSpan === 2) {
            usedLanes[gLane + 1] = true;
          } else if (Math.random() < 0.45) {
            // 单道矮拱门最多在另一道配 1 个可解经典障碍，始终保留至少 1 条完全安全通道
            var remG = [0, 1, 2].filter(function (l) { return !usedLanes[l]; });
            var auxG = remG[Math.floor(Math.random() * remG.length)];
            spawnClassicObstacleInLane(group, rz, auxG, biomeId, false);
            usedLanes[auxG] = true;
          }
        } else if (spType === 'rolling_snowball') {
          var bLane = Math.floor(Math.random() * 3);
          var rollSpd = 6.2 + Math.min(3.2, (rowDist - spCfg.INTRO_SAFE_DIST) / 900);
          SR.Setpieces.spawnSetpiece('rolling_snowball', rz, { lane: bLane, rollSpeed: rollSpd });
          usedLanes[bLane] = true;
          if (Math.random() < 0.38) {
            var remB = [0, 1, 2].filter(function (l) { return !usedLanes[l]; });
            var auxB = remB[Math.floor(Math.random() * remB.length)];
            spawnClassicObstacleInLane(group, rz, auxB, biomeId, false);
            usedLanes[auxB] = true;
          }
        } else if (spType === 'cracked_ice') {
          var cLane = Math.floor(Math.random() * 3);
          SR.Setpieces.spawnSetpiece('cracked_ice', rz, { lane: cLane });
          usedLanes[cLane] = true;
          if (Math.random() < 0.45) {
            var remC = [0, 1, 2].filter(function (l) { return !usedLanes[l]; });
            var auxC = remC[Math.floor(Math.random() * remC.length)];
            spawnClassicObstacleInLane(group, rz, auxC, biomeId, true);
            usedLanes[auxC] = true;
          }
        }

        spawnRowCollectibles(group, rz, rowDist, usedLanes);
        return;
      }
    }

    // 决定本行放置多少个经典障碍（1~2 道，必留至少 1 条安全通关路径）
    var diff = Math.min(1, rowDist / 2600);
    var obsChance = isStartZone ? 0.5 : (0.68 + diff * 0.2);
    var blockedFull = 0;

    if (Math.random() < obsChance) {
      var numObs = (Math.random() < (0.35 + diff * 0.35)) ? 2 : 1;
      var order = [0, 1, 2].sort(function () { return Math.random() - 0.5; });
      for (var i = 0; i < numObs; i++) {
        var ln = order[i];
        var kind = spawnClassicObstacleInLane(group, rz, ln, biomeId, blockedFull < 2);
        var def = OBSTACLE_DEF[kind];
        if (def && !def.smashable) blockedFull++;
        usedLanes[ln] = true;
      }
    }

    spawnRowCollectibles(group, rz, rowDist, usedLanes);
  }

  function createNaigaiMesh() {
    var g = new THREE.Group();

    // 1. 底部暖琥珀小圆杯托 + 焦糖杯沿
    var cup = new THREE.Mesh(geoms.naigaiCup, mats.naigaiCup);
    cup.position.y = -0.105;
    g.add(cup);

    var rim = new THREE.Mesh(geoms.naigaiRim, mats.naigaiRim);
    rim.position.y = 0.025;
    g.add(rim);

    // 2. 顶部饱满乳白厚奶霜圆盖
    var foam = new THREE.Mesh(geoms.naigaiFoam, mats.naigaiFoam);
    foam.scale.set(1.0, 0.66, 1.0);
    foam.position.y = 0.088;
    g.add(foam);

    // 3. 垂落厚奶盖小奶滴（低画质下略过以省 draw call）
    if (!lowQuality) {
      var drips = [
        { a: 0.35, dy: -0.025, sy: 1.38 },
        { a: 2.42, dy: -0.005, sy: 1.15 },
        { a: 4.52, dy: -0.018, sy: 1.28 }
      ];
      for (var di = 0; di < drips.length; di++) {
        var dr = drips[di];
        var drop = new THREE.Mesh(geoms.naigaiDrip, mats.naigaiFoam);
        drop.scale.set(0.95, dr.sy, 0.85);
        drop.position.set(Math.cos(dr.a) * 0.225, dr.dy, Math.sin(dr.a) * 0.225);
        g.add(drop);
      }
    }

    // 4. 可爱小奶油尖尖（软陶微微歪头圆润收尖）
    var swirl = new THREE.Mesh(geoms.naigaiSwirl, mats.naigaiSwirl);
    swirl.position.set(0.012, 0.27, 0);
    swirl.rotation.z = -0.22;
    g.add(swirl);

    var swirlTip = new THREE.Mesh(geoms.naigaiSwirlTip, mats.naigaiSwirl);
    swirlTip.position.set(0.036, 0.352, 0);
    g.add(swirlTip);

    // 5. 焦糖珍珠点缀（在雪地背景下增强暖色辨识度）
    var pearl1 = new THREE.Mesh(geoms.naigaiPearl, mats.naigaiPearl);
    pearl1.position.set(0.155, 0.16, 0.115);
    g.add(pearl1);

    var pearl2 = new THREE.Mesh(geoms.naigaiPearl, mats.naigaiPearl);
    pearl2.scale.setScalar(0.75);
    pearl2.position.set(-0.145, 0.135, -0.125);
    g.add(pearl2);

    // 6. 暖金浮光细环：雪地远景一眼醒目
    var aura = new THREE.Mesh(geoms.naigaiAura, mats.naigaiAura);
    aura.position.y = -0.01;
    g.add(aura);

    g.scale.setScalar(1.06);
    return g;
  }

  function spawnCoin(group, lane, x, y, z) {
    var m = createNaigaiMesh();
    m.position.set(x, y, z);
    group.add(m);
    activeItems.push({
      type: 'coin',
      lane: lane,
      x: x,
      y: y,
      baseY: y,
      z: z,
      mesh: m,
      collected: false,
      magnetized: false
    });
  }

  // ------------------------------------------------------------------
  // 开局篝火偷吃烤红薯营地 + 暴走大雪怪与巨型雪球追兵
  // ------------------------------------------------------------------
  function buildCamp() {
    if (campGroup) scene.remove(campGroup);
    campGroup = new THREE.Group();
    // 篝火架在奶蛙身侧 (+0.85, 0, -0.95)
    for (var i = 0; i < 6; i++) {
      var log = new THREE.Mesh(geoms.cyl, mats.woodDark);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 6) * Math.PI;
      log.scale.set(0.14, 0.75, 0.14);
      log.position.set(0.85, 0.08, -0.95);
      campGroup.add(log);
    }
    var flame = new THREE.Mesh(geoms.cone, mats.fireGlow);
    flame.scale.set(0.38, 0.58, 0.38);
    flame.position.set(0.85, 0.32, -0.95);
    campGroup.add(flame);

    // 烤红薯木棍与被咬了一口的烤红薯
    var pot = new THREE.Mesh(geoms.sphere, mats.potatoSkin);
    pot.scale.set(0.34, 0.2, 0.22);
    pot.position.set(0.55, 0.34, -0.65);
    campGroup.add(pot);
    var meat = new THREE.Mesh(geoms.sphere, mats.potatoInside);
    meat.scale.set(0.22, 0.18, 0.18);
    meat.position.set(0.65, 0.35, -0.63);
    campGroup.add(meat);

    // 营地木牌：“雪怪烤红薯，禁偷！”（柱子置于牌背避免遮挡文字）
    var post = new THREE.Mesh(geoms.cyl, mats.woodDark);
    post.scale.set(0.1, 1.15, 0.1);
    post.position.set(-1.42, 0.56, -1.26);
    campGroup.add(post);

    var signCv = document.createElement('canvas');
    signCv.width = 256; signCv.height = 128;
    var sctx = signCv.getContext('2d');
    sctx.fillStyle = '#c4894d'; sctx.fillRect(0, 0, 256, 128);
    sctx.strokeStyle = '#6b3e1b'; sctx.lineWidth = 8; sctx.strokeRect(4, 4, 248, 120);
    sctx.fillStyle = '#4a230b'; sctx.font = 'bold 30px sans-serif'; sctx.textAlign = 'center';
    sctx.fillText('🍠 雪怪烤红薯', 128, 56);
    sctx.fillStyle = '#b91c1c'; sctx.font = 'bold 28px sans-serif';
    sctx.fillText('严禁偷吃！', 128, 98);
    var signTex = new THREE.CanvasTexture(signCv);
    signTex.encoding = THREE.sRGBEncoding;
    var signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 });

    var board = new THREE.Mesh(geoms.box, [mats.woodDark, mats.woodDark, mats.woodDark, mats.woodDark, signMat, mats.woodPlank]);
    board.scale.set(1.05, 0.52, 0.08);
    board.position.set(-1.42, 0.98, -1.18);
    board.rotation.y = 0.24;
    campGroup.add(board);

    campGroup.userData.flame = flame;
    scene.add(campGroup);
  }

  function buildChaser() {
    if (chaser && chaser.group) scene.remove(chaser.group);
    var root = new THREE.Group();

    // 1. 越滚越大的巨型雪球（在雪怪前方）
    var ballGroup = new THREE.Group();
    var ballMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 2), mats.snowCap);
    if (!lowQuality) ballMesh.castShadow = true;
    ballGroup.add(ballMesh);
    // 雪球表面镶嵌几个小雪块与枯枝增强滚动可见性
    for (var i = 0; i < 8; i++) {
      var lump = new THREE.Mesh(geoms.sphere, mats.snowSide);
      var phi = (i / 8) * Math.PI * 2;
      var theta = (i % 3 - 1) * 0.7;
      lump.scale.setScalar(0.32);
      lump.position.set(Math.cos(phi) * Math.cos(theta), Math.sin(theta), Math.sin(phi) * Math.cos(theta));
      ballGroup.add(lump);
    }
    root.add(ballGroup);

    // 2. 暴走大雪怪（在雪球后面推球咆哮）
    var yeti = new THREE.Group();
    var torso = new THREE.Mesh(geoms.sphere, mats.yetiFur);
    torso.scale.set(1.35, 1.45, 1.15);
    torso.position.y = 1.35;
    yeti.add(torso);

    // 灰蓝背毛披肩：让雪怪在白雪与雪球背景上清晰可辨
    var mantle = new THREE.Mesh(geoms.sphere, mats.yetiBack);
    mantle.scale.set(1.42, 0.95, 1.05);
    mantle.position.set(0, 1.62, 0.08);
    yeti.add(mantle);

    var head = new THREE.Mesh(geoms.sphere, mats.yetiFur);
    head.scale.set(0.95, 0.88, 0.9);
    head.position.set(0, 2.22, -0.18);
    yeti.add(head);

    var face = new THREE.Mesh(geoms.sphere, mats.yetiFace);
    face.scale.set(0.68, 0.56, 0.35);
    face.position.set(0, 2.18, -0.52);
    yeti.add(face);

    [-0.18, 0.18].forEach(function (ex) {
      var eye = new THREE.Mesh(geoms.sphere, mats.yetiEye);
      eye.scale.setScalar(0.14);
      eye.position.set(ex, 2.28, -0.62);
      yeti.add(eye);
      var horn = new THREE.Mesh(geoms.cone, mats.woodDark);
      horn.scale.set(0.18, 0.42, 0.18);
      horn.position.set(ex * 1.9, 2.68, -0.15);
      horn.rotation.z = -ex * 1.4;
      yeti.add(horn);
    });

    var armL = new THREE.Group(); armL.position.set(-0.78, 1.72, -0.1);
    var armMeshL = new THREE.Mesh(geoms.cyl, mats.yetiFur);
    armMeshL.scale.set(0.36, 1.1, 0.36); armMeshL.position.set(0, -0.45, -0.25); armMeshL.rotation.x = 0.7;
    armL.add(armMeshL); yeti.add(armL);

    var armR = new THREE.Group(); armR.position.set(0.78, 1.72, -0.1);
    var armMeshR = new THREE.Mesh(geoms.cyl, mats.yetiFur);
    armMeshR.scale.set(0.36, 1.1, 0.36); armMeshR.position.set(0, -0.45, -0.25); armMeshR.rotation.x = 0.7;
    armR.add(armMeshR); yeti.add(armR);

    var legL = new THREE.Mesh(geoms.cyl, mats.yetiFur);
    legL.scale.set(0.42, 0.75, 0.42); legL.position.set(-0.42, 0.42, 0);
    yeti.add(legL);
    var legR = new THREE.Mesh(geoms.cyl, mats.yetiFur);
    legR.scale.set(0.42, 0.75, 0.42); legR.position.set(0.42, 0.42, 0);
    yeti.add(legR);

    yeti.scale.setScalar(0.68);
    yeti.position.set(0, 0, 1.45);
    root.add(yeti);
    scene.add(root);

    chaser = {
      group: root,
      ball: ballGroup,
      yeti: yeti,
      armL: armL,
      armR: armR,
      legL: legL,
      legR: legR,
      head: head
    };
  }

  function updateChaser(playerX, playerZ, distBehind, runDist, speed, t, isDanger) {
    if (!chaser) return;
    // 雪球随总距离越滚越大（半径 0.72m -> 1.17m），保证视觉有压迫感且不遮挡奶蛙与前方视野
    var radius = 0.72 + Math.min(0.45, runDist / 4000);
    chaser.ball.scale.setScalar(radius);
    chaser.ball.position.y = radius * 0.96;
    chaser.ball.rotation.x -= (speed * 0.045) / radius;

    var sideOff = isDanger ? (playerX > 0.2 ? -0.85 : 0.85) : 0;
    var targetX = isDanger ? (playerX + sideOff) : (playerX * 0.75);
    chaser.group.position.x += (targetX - chaser.group.position.x) * 0.16;
    chaser.group.position.z = playerZ + distBehind;

    var stride = Math.sin(t * 14);
    chaser.yeti.position.z = radius + 0.75;
    chaser.yeti.position.x = isDanger ? (playerX > 0.2 ? -0.28 : 0.28) : 0;
    chaser.yeti.position.y = Math.abs(stride) * 0.12;
    chaser.legL.position.z = stride * 0.28;
    chaser.legR.position.z = -stride * 0.28;
    chaser.armL.rotation.x = -0.35 + stride * 0.55;
    chaser.armR.rotation.x = -0.35 - stride * 0.55;
    chaser.head.rotation.z = isDanger ? Math.sin(t * 22) * 0.12 : 0;
  }

  function getTerrainAt(x, z) {
    var lane = 1;
    if (x < -1.1) lane = 0;
    else if (x > 1.1) lane = 2;
    for (var i = 0; i < chunks.length; i++) {
      var ch = chunks[i];
      if (z <= ch.zStart && z > ch.zEnd) {
        for (var r = 0; r < ch.rows.length; r++) {
          var row = ch.rows[r];
          if (z <= row.zStart && z > row.zEnd) {
            return row.lanes[lane];
          }
        }
      }
    }
    return 'snow';
  }

  function getSurfaceHeight(x, z) {
    var h = 0;
    for (var i = 0; i < activeItems.length; i++) {
      var it = activeItems[i];
      if (it.type !== 'ramp') continue;
      if (Math.abs(x - it.x) < 1.0 && z <= it.zStart && z >= it.zEnd) {
        if (z >= it.z - 1.0) {
          // 爬升坡段（it.zStart = rz+5 到 rz-1，总长 6m）
          var prog = Math.max(0, Math.min(1, (it.zStart - z) / 6.0));
          h = Math.max(h, prog * 1.45);
        } else {
          // 高台段
          h = Math.max(h, 1.45);
        }
      }
    }
    return h;
  }

  function update(playerZ, dt) {
    // 向前生成新 chunk
    while (nextChunkZ > playerZ - C.VIEW_AHEAD) {
      generateChunk(nextChunkZ);
      nextChunkZ -= CHUNK_LEN;
    }
    // 回收身后过期 chunk
    for (var i = chunks.length - 1; i >= 0; i--) {
      if (chunks[i].zEnd > playerZ + C.VIEW_BEHIND + 15) {
        var old = chunks[i];
        scene.remove(old.group);
        SR.SnowCanvas.release(old.slot);
        chunks.splice(i, 1);
      }
    }
    // 回收已远落身后的冰窟排程记录
    for (var sc = scheduledChasms.length - 1; sc >= 0; sc--) {
      if (scheduledChasms[sc].zExit > playerZ + C.VIEW_BEHIND + 45) {
        scheduledChasms.splice(sc, 1);
      }
    }
    // 清理过期的 item 引用并让 3D 奶盖杯 / 道具轻盈旋转漂浮
    var nowMs = Date.now();
    for (var j = activeItems.length - 1; j >= 0; j--) {
      var it = activeItems[j];
      if (it.z > playerZ + C.VIEW_BEHIND + 15) {
        activeItems.splice(j, 1);
        continue;
      }
      if (it.type === 'coin' && !it.collected && it.mesh.visible) {
        if (!it.magnetized) {
          var phase = it.z * 0.62 + nowMs * 0.0046;
          it.mesh.rotation.y += dt * 2.75;
          it.mesh.rotation.z = Math.sin(phase * 0.75) * 0.13;
          it.mesh.position.y = (it.baseY || it.y || 0.74) + Math.sin(phase) * 0.09;
        }
      } else if (it.type === 'power' && !it.collected && it.mesh.visible) {
        it.mesh.rotation.y += dt * 2.1;
        it.mesh.position.y = (it.y || 0.72) + Math.sin(it.z * 0.6 + nowMs * 0.005) * 0.08;
      }
    }
    if (campGroup && campGroup.userData.flame) {
      var fl = campGroup.userData.flame;
      fl.scale.y = 0.55 + Math.sin(Date.now() * 0.015) * 0.1;
    }
  }

  function reset() {
    for (var i = 0; i < chunks.length; i++) {
      scene.remove(chunks[i].group);
      SR.SnowCanvas.release(chunks[i].slot);
    }
    chunks.length = 0;
    activeItems.length = 0;
    scheduledChasms.length = 0;
    SR.SnowCanvas.resetAll();
    if (SR.Setpieces && typeof SR.Setpieces.clearAll === 'function') {
      SR.Setpieces.clearAll();
    }
    var spCfg = getSpCfg();
    nextChasmDist = spCfg.CHASM_FIRST_MIN + Math.random() * (spCfg.CHASM_FIRST_MAX - spCfg.CHASM_FIRST_MIN);
    lastSetpieceDist = 0;
    nextChunkZ = 20;
    chunkIdx = 0;
    nextCoinDist = 45;
    nextPowerDist = 85;
    buildCamp();
    buildChaser();
    while (nextChunkZ > -C.VIEW_AHEAD) {
      generateChunk(nextChunkZ);
      nextChunkZ -= CHUNK_LEN;
    }
  }

  function init(sc, opts) {
    scene = sc;
    lowQuality = !!(opts && opts.lowQuality);
    initMaterials();
    reset();
  }

  SR.World = {
    init: init,
    reset: reset,
    update: update,
    updateChaser: updateChaser,
    getTerrainAt: getTerrainAt,
    getSurfaceHeight: getSurfaceHeight,
    biomeIndexAtDist: biomeIndexAtDist,
    get items() { return activeItems; },
    get camp() { return campGroup; },
    get chaser() { return chaser; }
  };
})(window);
