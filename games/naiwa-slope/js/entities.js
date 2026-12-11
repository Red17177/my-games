/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope v3) — 场景物件程序化生成与碰撞系统 (js/entities.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 ES5+ IIFE，严禁 ES Module，严禁使用画布阴影模糊
 * - 全局挂载: window.NSEntities
 * - 导出接口: reset(terrain), update(dt, state, terrain),
 *            getVisible(minX, maxX), resolveCollisions(state, terrain)
 * ============================================================================ */
(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. 核心节奏常量（《滑雪大冒险》黄金节奏）
  // --------------------------------------------------------------------------
  var CFG = {
    START_CABIN_X: 120,
    DEFAULT_PX_PER_METER: 10,

    // 前瞻生成与回收边界
    SPAWN_AHEAD_PX: 2200,
    INIT_SPAWN_TO_X: 2800,
    RECYCLE_BEHIND_AVALANCHE: 400,

    // 偏黄森林木屋（cabin）
    CABIN_GAP_MIN: 1600,
    CABIN_GAP_MAX: 2400,
    CABIN_W: 168,
    CABIN_H: 108,
    CABIN_SMASH_SCORE: 300,
    CABIN_SMASH_BOOST_VX: 95,
    CABIN_SMASH_BOOST_METER: 20,
    CABIN_ROOF_LAUNCH_VX: 75,
    CABIN_ROOF_LAUNCH_VY: -440,
    CABIN_ROOF_SCORE: 120,
    CABIN_CLEAR_RADIUS: 230,

    // 抛物线金币串（coin）
    COIN_RADIUS: 14,
    COIN_SCORE: 20,
    COIN_BOOST_METER: 4,
    COIN_ARC_BONUS_SCORE: 100,
    COIN_ARC_BONUS_METER: 14,
    COIN_STREAK_DECAY_SEC: 1.05,
    COIN_GROUP_GAP_MIN: 310,
    COIN_GROUP_GAP_MAX: 500,

    // 石块障碍（rock）与提前预警牌（sign）
    ROCK_SAFE_START_PX: 520,       // 起步 520px 内无石块
    ROCK_EARLY_ZONE_M: 250,        // 前 250m 稀疏
    ROCK_EARLY_GAP_MIN: 550,
    ROCK_EARLY_GAP_MAX: 750,
    ROCK_REGULAR_GAP_MIN: 380,
    ROCK_REGULAR_GAP_MAX: 620,
    ROCK_SMASH_SCORE: 150,
    ROCK_SMASH_BOOST_METER: 10,
    SIGN_LEAD_PX: 220,

    // 黄色木跳台（ramp）
    RAMP_GAP_MIN: 880,
    RAMP_GAP_MAX: 1380,
    RAMP_W: 88,
    RAMP_H: 38,
    RAMP_LAUNCH_VX: 115,
    RAMP_LAUNCH_VY: -490,
    RAMP_SCORE: 50,

    // 坐骑刷新参数（全动物刷新频率压至 ≤ 原 1/10；越野车仅刷在木屋内部）
    CABIN_JEEP_MIN_DIST_M: 340,    // 340m 后木屋内按概率刷出越野车
    CABIN_JEEP_CHANCE: 0.05,       // 每间木屋刷出越野车概率（均距 ~40000px，≤ 原 1/10）
    MOUNT_FIRST_FISH_MIN_PX: 8200, // 首只奶鱼距离同步拉长 10 倍
    MOUNT_FIRST_FISH_MAX_PX: 12600,
    MOUNT_GAP_MIN: 11250,          // 动物刷新间隔拉长 15 倍（移除 jeep 后确保各动物实刷率均 ≤ 1/10）
    MOUNT_GAP_MAX: 20250,
    MOUNT_ACTIVATE_AHEAD_PX: 1450,
    MOUNT_PICKUP_SCORE: 120,
    MOUNT_PICKUP_BOOST_VX: 80,
    MOUNT_PICKUP_BOOST_METER: 15,
    BIRD_ALT_MIN: 170,
    BIRD_ALT_MAX: 280
  };

  // 坐骑基础属性（用于 AI 移动与叠罗汉判定）
  var MOUNT_SPECS = {
    fish: {
      kind: 'fish',
      name: '奶鱼',
      w: 58,
      h: 34,
      radius: 26,
      aiSpeedMin: 165,
      aiSpeedMax: 215,
      aerial: false,
      smashRocks: false,
      maxPassengers: 0,
      tier: 1
    },
    longfrog: {
      kind: 'longfrog',
      name: '长条奶蛙',
      w: 76,
      h: 58,
      radius: 34,
      aiSpeedMin: 205,
      aiSpeedMax: 255,
      aerial: false,
      smashRocks: false,
      maxPassengers: 1,
      tier: 2
    },
    bird: {
      kind: 'bird',
      name: '始祖鸟',
      w: 68,
      h: 44,
      radius: 32,
      aiSpeedMin: 155,
      aiSpeedMax: 205,
      aerial: true,
      smashRocks: false,
      maxPassengers: 0,
      tier: 2
    },
    jeep: {
      kind: 'jeep',
      name: '奶黄越野车',
      w: 112,
      h: 64,
      radius: 44,
      aiSpeedMin: 245,
      aiSpeedMax: 305,
      aerial: false,
      smashRocks: false,
      maxPassengers: 3,
      tier: 3
    }
  };

  // --------------------------------------------------------------------------
  // 2. 内部状态
  // --------------------------------------------------------------------------
  var entities = [];
  var nextEntityId = 1;
  var nextArcId = 1;
  var elapsedTime = 0;

  // 各赛道独立前瞻生成游标
  var cursors = {
    cabinX: 0,
    rockX: 0,
    rampX: 0,
    mountX: 0,
    coinX: 0,
    steepSignX: 0
  };

  var firstFishSpawned = false;
  var lastMountKind = '';
  var secondLastMountKind = '';
  var mountSpawnIndex = 0;

  // 金币连击与整串追踪（定期回收防泄漏）
  var coinStreak = 0;
  var lastCoinTime = -999;
  var arcProgress = Object.create(null);

  // --------------------------------------------------------------------------
  // 3. 数学与地形安全采样工具
  // --------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }

  function getPxPerMeter(state, terrain) {
    if (state && typeof state.pxPerMeter === 'number' && state.pxPerMeter > 0) {
      return state.pxPerMeter;
    }
    if (state && typeof state.pixelsPerMeter === 'number' && state.pixelsPerMeter > 0) {
      return state.pixelsPerMeter;
    }
    if (terrain && typeof terrain.pxPerMeter === 'number' && terrain.pxPerMeter > 0) {
      return terrain.pxPerMeter;
    }
    if (terrain && typeof terrain.PIXELS_PER_METER === 'number' && terrain.PIXELS_PER_METER > 0) {
      return terrain.PIXELS_PER_METER;
    }
    if (global.NSConfig && typeof global.NSConfig.PIXELS_PER_METER === 'number' && global.NSConfig.PIXELS_PER_METER > 0) {
      return global.NSConfig.PIXELS_PER_METER;
    }
    if (global.SlopeConfig && global.SlopeConfig.CANVAS && typeof global.SlopeConfig.CANVAS.pixelsPerMeter === 'number') {
      return global.SlopeConfig.CANVAS.pixelsPerMeter;
    }
    return CFG.DEFAULT_PX_PER_METER;
  }

  function worldXToMeters(x, state, terrain) {
    var ppm = getPxPerMeter(state, terrain);
    return Math.max(0, (x - CFG.START_CABIN_X) / ppm);
  }

  function sampleY(terrain, x) {
    if (terrain) {
      if (typeof terrain.getHeight === 'function') {
        var h = terrain.getHeight(x);
        if (typeof h === 'number' && isFinite(h)) return h;
      }
      if (typeof terrain.getGroundY === 'function') {
        var g = terrain.getGroundY(x);
        if (typeof g === 'number' && isFinite(g)) return g;
      }
    }
    return 320 + x * 0.24;
  }

  function sampleSlope(terrain, x) {
    if (terrain && typeof terrain.getSlope === 'function') {
      var s = terrain.getSlope(x);
      if (typeof s === 'number' && isFinite(s)) return s;
    }
    var dx = 8;
    return (sampleY(terrain, x + dx) - sampleY(terrain, x - dx)) / (dx * 2);
  }

  function sampleAngle(terrain, x) {
    return Math.atan(sampleSlope(terrain, x));
  }

  // 二阶导数估算：Canvas 坐标 y 向下，>0 表示凸坡起飞点，<0 表示凹谷
  function sampleCurvature(terrain, x) {
    var span = 56;
    return (sampleSlope(terrain, x + span) - sampleSlope(terrain, x - span)) / (span * 2);
  }

  function normalizeMountKind(raw) {
    if (!raw || raw === 'none') return null;
    var s = String(raw).toLowerCase();
    if (s === 'fish' || s === 'milk_fish' || s === 'milkfish' || s === 'naifish') return 'fish';
    if (s === 'longfrog' || s === 'long_frog' || s === 'long_naiwa' || s === 'longnaiwa') return 'longfrog';
    if (s === 'bird' || s === 'archaeopteryx' || s === 'arch' || s === 'shizuniao') return 'bird';
    if (s === 'jeep' || s === 'yellow_atv' || s === 'atv' || s === 'car' || s === 'offroad') return 'jeep';
    return null;
  }

  function extractPlayer(state) {
    if (!state) return null;
    var p = (state.player && typeof state.player === 'object') ? state.player : state;
    var px = typeof p.x === 'number' ? p.x : (typeof state.x === 'number' ? state.x : CFG.START_CABIN_X);
    var py = typeof p.y === 'number' ? p.y : (typeof state.y === 'number' ? state.y : 320);
    var vx = typeof p.vx === 'number' ? p.vx : (typeof p.speed === 'number' ? p.speed : 360);
    var vy = typeof p.vy === 'number' ? p.vy : 0;
    var radius = typeof p.radius === 'number' ? p.radius : 22;

    var mountRaw = p.mount !== undefined ? p.mount : (p.mountKind !== undefined ? p.mountKind : state.mount);
    var mount = normalizeMountKind(mountRaw);

    var passengers = Array.isArray(p.passengers) ? p.passengers
      : (Array.isArray(state.passengers) ? state.passengers : []);

    var flameLevel = 0;
    if (typeof p.flameLevel === 'number') flameLevel = p.flameLevel;
    else if (typeof p.flameTier === 'number') flameLevel = p.flameTier;
    else if (typeof state.flameLevel === 'number') flameLevel = state.flameLevel;
    else if (typeof state.flameTier === 'number') flameLevel = state.flameTier;

    var flameTimer = 0;
    if (typeof p.flameTimer === 'number') flameTimer = p.flameTimer;
    else if (typeof state.flameTimer === 'number') flameTimer = state.flameTimer;

    var isFlame = Boolean(
      flameLevel > 0 ||
      flameTimer > 0 ||
      p.onFire ||
      p.isFlame ||
      p.isFlaming ||
      p.invincibleRocks ||
      state.onFire ||
      state.isFlame ||
      state.isFlaming
    );

    var invulnTimer = 0;
    if (typeof p.invincibleTimer === 'number') invulnTimer = p.invincibleTimer;
    else if (typeof p.invulnTimer === 'number') invulnTimer = p.invulnTimer;
    else if (typeof state.invincibleTimer === 'number') invulnTimer = state.invincibleTimer;

    var tumbled = Boolean(p.tumbled || p.crashed || p.state === 'tumble' || p.state === 'crashed');
    var grounded = Boolean(p.grounded || p.onGround);

    return {
      raw: p,
      x: px,
      y: py,
      vx: vx,
      vy: vy,
      radius: radius,
      mount: mount,
      passengers: passengers,
      isFlame: isFlame,
      flameLevel: flameLevel,
      invulnTimer: invulnTimer,
      tumbled: tumbled,
      grounded: grounded
    };
  }

  function extractAvalancheX(state, fallbackPlayerX) {
    if (state) {
      if (typeof state.avalancheX === 'number' && isFinite(state.avalancheX)) {
        return state.avalancheX;
      }
      if (state.avalanche && typeof state.avalanche.x === 'number' && isFinite(state.avalanche.x)) {
        return state.avalanche.x;
      }
      if (state.mudslide && typeof state.mudslide.x === 'number' && isFinite(state.mudslide.x)) {
        return state.mudslide.x;
      }
    }
    return (typeof fallbackPlayerX === 'number' ? fallbackPlayerX : CFG.START_CABIN_X) - 700;
  }

  // --------------------------------------------------------------------------
  // 4. 空间冲突检查工具（避免木屋、石块、跳台互相卡位）
  // --------------------------------------------------------------------------
  function isNearEntityOfType(x, type, minDist) {
    for (var i = entities.length - 1; i >= 0; i--) {
      var e = entities[i];
      if (e.type !== type) continue;
      if (Math.abs(e.x - x) < minDist) return true;
      // 实体大体按 X 递增生成，显著落后后可早停
      if (x - e.x > minDist + 2600) break;
    }
    return false;
  }

  function isInRampZone(x, marginBefore, marginAfter) {
    for (var i = entities.length - 1; i >= 0; i--) {
      var e = entities[i];
      if (e.type !== 'ramp') continue;
      if (x >= e.x - marginBefore && x <= e.x + marginAfter) return true;
      if (x - e.x > marginAfter + 2200) break;
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // 5. 各类实体工厂
  // --------------------------------------------------------------------------
  function createCabin(x, terrain, isStart) {
    var y = sampleY(terrain, x);
    var slope = sampleSlope(terrain, x);
    var angle = Math.atan(slope);
    var w = CFG.CABIN_W;
    var h = CFG.CABIN_H;
    var cabin = {
      id: nextEntityId++,
      type: 'cabin',
      isStartCabin: Boolean(isStart),
      x: x,
      y: y,
      w: w,
      h: h,
      angle: angle,
      slope: slope,
      // 偏黄森林木屋视觉主题色提示（供渲染器读取）
      colorTheme: 'warm_yellow',
      wallColor: '#e8b95c',
      roofColor: '#9c5a2c',
      roofLeftOffsetY: -68,
      roofRightOffsetY: -94,
      smashed: false,
      smashTimer: 0,
      roofUsed: false,
      roofCooldown: 0
    };
    entities.push(cabin);
    return cabin;
  }

  function createCoin(x, y, arcId, arcIndex, arcTotal, pattern) {
    var coin = {
      id: nextEntityId++,
      type: 'coin',
      x: x,
      y: y,
      r: CFG.COIN_RADIUS,
      radius: CFG.COIN_RADIUS,
      w: CFG.COIN_RADIUS * 2,
      h: CFG.COIN_RADIUS * 2,
      collected: false,
      collectAge: 0,
      arcId: arcId,
      arcIndex: arcIndex,
      arcTotal: arcTotal,
      pattern: pattern || 'parabola',
      value: CFG.COIN_SCORE,
      boostGain: CFG.COIN_BOOST_METER,
      phase: arcIndex * 0.55
    };
    entities.push(coin);
    return coin;
  }

  function createRock(x, terrain) {
    var y = sampleY(terrain, x);
    var angle = sampleAngle(terrain, x);
    var isLarge = Math.random() < 0.46;
    var w = isLarge ? randRange(60, 74) : randRange(46, 58);
    var h = isLarge ? randRange(44, 54) : randRange(34, 42);
    var rock = {
      id: nextEntityId++,
      type: 'rock',
      x: x,
      y: y,
      w: w,
      h: h,
      radius: Math.round((w + h) * 0.25),
      angle: angle,
      size: isLarge ? 'large' : 'medium',
      variant: randInt(0, 2),
      smashed: false,
      smashTimer: 0,
      hit: false,
      smashScore: CFG.ROCK_SMASH_SCORE
    };
    entities.push(rock);
    return rock;
  }

  function createSign(x, terrain, signKind, targetX) {
    var y = sampleY(terrain, x);
    var angle = sampleAngle(terrain, x);
    var kind = signKind === 'steep' ? 'steep' : 'rock';
    var sign = {
      id: nextEntityId++,
      type: 'sign',
      signKind: kind,
      label: kind === 'steep' ? '注意陡坡' : '注意石块',
      x: x,
      y: y,
      w: 36,
      h: 50,
      angle: angle,
      targetX: targetX || (x + CFG.SIGN_LEAD_PX),
      passed: false,
      wobbleTimer: 0
    };
    entities.push(sign);
    return sign;
  }

  function createRamp(x, terrain) {
    var y = sampleY(terrain, x);
    var angle = sampleAngle(terrain, x);
    var ramp = {
      id: nextEntityId++,
      type: 'ramp',
      x: x,
      y: y,
      w: CFG.RAMP_W,
      h: CFG.RAMP_H,
      angle: angle,
      colorTheme: 'yellow_wood',
      launchVx: CFG.RAMP_LAUNCH_VX,
      launchVy: CFG.RAMP_LAUNCH_VY,
      used: false,
      useCooldown: 0
    };
    entities.push(ramp);
    return ramp;
  }

  function createMount(x, terrain, kind) {
    var spec = MOUNT_SPECS[kind] || MOUNT_SPECS.fish;
    var groundY = sampleY(terrain, x);
    var angle = sampleAngle(terrain, x);
    var altitude = spec.aerial ? randRange(CFG.BIRD_ALT_MIN, CFG.BIRD_ALT_MAX) : 0;
    var y = groundY - altitude;

    var mount = {
      id: nextEntityId++,
      type: 'mount',
      kind: spec.kind,
      mountKind: spec.kind,
      name: spec.name,
      isMount: true,
      aerial: spec.aerial,
      x: x,
      y: y,
      w: spec.w,
      h: spec.h,
      radius: spec.radius,
      angle: spec.aerial ? clamp(angle * 0.45, -0.25, 0.32) : angle,
      vx: randRange(spec.aiSpeedMin, spec.aiSpeedMax),
      vy: 0,
      altitude: altitude,
      baseAltitude: altitude,
      aiActive: false,
      animPhase: Math.random() * Math.PI * 2,
      hopOffset: 0,
      mounted: false,
      consumed: false
    };
    entities.push(mount);
    return mount;
  }

  function createCabinJeep(cabin, terrain) {
    var jeep = createMount(cabin.x, terrain, 'jeep');
    jeep.x = cabin.x;
    jeep.y = cabin.y;
    jeep.angle = cabin.angle;
    jeep.vx = 0;
    jeep.vy = 0;
    jeep.inCabin = true;
    jeep.cabinId = cabin.id;
    jeep.cabinRef = cabin;
    cabin.hasJeep = true;
    cabin.jeepEntity = jeep;
    return jeep;
  }

  // --------------------------------------------------------------------------
  // 6. 抛物线金币串 & 凹谷贴地金币串生成
  // --------------------------------------------------------------------------
  function spawnParabolicCoinArc(launchX, launchY, terrain, count, vxEst, vy0Est) {
    var total = clamp(count || randInt(5, 9), 5, 9);
    var arcId = nextArcId++;
    var vx = vxEst || randRange(450, 540);
    var vy0 = vy0Est || -randRange(320, 430);
    var g = 1160;
    var flightT = clamp((-2 * vy0) / g * 0.88, 0.50, 0.86);
    var tStart = flightT * 0.06;
    var tEnd = flightT * 0.94;
    var lastX = launchX;

    arcProgress[arcId] = {
      total: total,
      collected: 0,
      completed: false,
      endX: launchX + vx * tEnd
    };

    for (var i = 0; i < total; i++) {
      var frac = total > 1 ? (i / (total - 1)) : 0.5;
      var t = tStart + (tEnd - tStart) * frac;
      var cx = launchX + vx * t;
      var rawY = launchY - 26 + vy0 * t + 0.5 * g * t * t;
      var groundY = sampleY(terrain, cx);
      // 保证每枚金币都在坡面上方 [28px, 255px] 可达高度内
      var alt = clamp(groundY - rawY, 28, 255);
      var cy = groundY - alt;
      createCoin(cx, cy, arcId, i, total, 'parabola');
      lastX = cx;
    }

    return lastX;
  }

  function spawnValleyCoinTrail(startX, terrain, count) {
    var total = clamp(count || randInt(5, 8), 5, 9);
    var stepX = randRange(48, 56);
    var arcId = nextArcId++;
    var lastX = startX;

    arcProgress[arcId] = {
      total: total,
      collected: 0,
      completed: false,
      endX: startX + stepX * (total - 1)
    };

    for (var i = 0; i < total; i++) {
      var cx = startX + i * stepX;
      var groundY = sampleY(terrain, cx);
      var cy = groundY - 30;
      createCoin(cx, cy, arcId, i, total, 'valley');
      lastX = cx;
    }

    return lastX;
  }

  // --------------------------------------------------------------------------
  // 7. 程序化前瞻生成（spawnAhead）
  // --------------------------------------------------------------------------
  function findGentleSlopeX(centerX, terrain) {
    var bestX = centerX;
    var bestScore = Infinity;
    var step = 24;
    for (var dx = -168; dx <= 168; dx += step) {
      var candX = centerX + dx;
      var s = sampleSlope(terrain, candX);
      var c = Math.abs(sampleCurvature(terrain, candX));
      // 偏爱平缓平滑的下坡段（约 0.08 ~ 0.24 坡度且曲率小）
      var score = Math.abs(s - 0.16) * 2.2 + c * 900;
      if (score < bestScore) {
        bestScore = score;
        bestX = candX;
      }
    }
    return bestX;
  }

  function pickNextMountKind(distM) {
    if (!firstFishSpawned) {
      firstFishSpawned = true;
      lastMountKind = 'fish';
      secondLastMountKind = '';
      mountSpawnIndex++;
      return 'fish';
    }

    var pool;
    if (distM < 180) {
      pool = ['fish', 'longfrog', 'fish'];
    } else if (distM < 340) {
      pool = ['longfrog', 'bird', 'fish', 'longfrog', 'bird'];
    } else {
      // 野外开放雪道只刷动物，越野车（jeep）严格仅随木屋生成在屋内
      pool = ['longfrog', 'bird', 'fish', 'bird', 'longfrog'];
    }

    // 轮换选出坐骑，避免连续刷同一只导致节奏单调
    var chosen = pool[mountSpawnIndex % pool.length];
    for (var attempt = 0; attempt < 5; attempt++) {
      var cand = pool[randInt(0, pool.length - 1)];
      if (cand !== lastMountKind || (cand === lastMountKind && cand !== secondLastMountKind && attempt === 4)) {
        chosen = cand;
        break;
      }
    }

    secondLastMountKind = lastMountKind;
    lastMountKind = chosen;
    mountSpawnIndex++;
    return chosen;
  }

  function spawnCabinsAhead(targetX, terrain, state) {
    while (cursors.cabinX < targetX) {
      var placedX = findGentleSlopeX(cursors.cabinX, terrain);
      var cabin = createCabin(placedX, terrain, false);
      // 越野车（雪地摩托）只能随木屋生成并停放在木屋内部，冲进/撞开木屋才能骑上
      var distM = worldXToMeters(placedX, state, terrain);
      if (distM >= CFG.CABIN_JEEP_MIN_DIST_M && Math.random() < CFG.CABIN_JEEP_CHANCE) {
        createCabinJeep(cabin, terrain);
      }
      // 在木屋屋顶后方附带一小段腾空抛物线金币，鼓励屋顶跳台起飞或撞穿加速
      spawnParabolicCoinArc(
        cabin.x + cabin.w * 0.42,
        cabin.y - cabin.h * 0.72,
        terrain,
        randInt(5, 7),
        470,
        -330
      );
      cursors.cabinX = placedX + randRange(CFG.CABIN_GAP_MIN, CFG.CABIN_GAP_MAX);
    }
  }

  function spawnRampsAhead(targetX, terrain) {
    while (cursors.rampX < targetX) {
      var rx = cursors.rampX;
      var slope = sampleSlope(terrain, rx);
      // 避开木屋附近与极端上坡
      if (!isNearEntityOfType(rx, 'cabin', CFG.CABIN_CLEAR_RADIUS + 40) && slope > -0.05) {
        var ramp = createRamp(rx, terrain);
        // 紧贴木跳台前沿摆出真实抛物线起飞金币串
        spawnParabolicCoinArc(
          ramp.x + ramp.w * 0.44,
          ramp.y - ramp.h * 0.85,
          terrain,
          randInt(6, 9),
          500,
          -410
        );
      }
      cursors.rampX += randRange(CFG.RAMP_GAP_MIN, CFG.RAMP_GAP_MAX);
    }
  }

  function spawnRocksAndSignsAhead(targetX, terrain, state) {
    while (cursors.rockX < targetX) {
      var rx = cursors.rockX;
      var distM = worldXToMeters(rx, state, terrain);
      var gap = distM < CFG.ROCK_EARLY_ZONE_M
        ? randRange(CFG.ROCK_EARLY_GAP_MIN, CFG.ROCK_EARLY_GAP_MAX)
        : randRange(CFG.ROCK_REGULAR_GAP_MIN, CFG.ROCK_REGULAR_GAP_MAX);

      // 不与木屋、跳台重叠
      if (
        !isNearEntityOfType(rx, 'cabin', CFG.CABIN_CLEAR_RADIUS) &&
        !isInRampZone(rx, 150, 250)
      ) {
        var rock = createRock(rx, terrain);
        // 前方 220px 提前立木质警示牌
        var signX = rock.x - CFG.SIGN_LEAD_PX;
        if (
          signX > CFG.START_CABIN_X + 180 &&
          !isNearEntityOfType(signX, 'sign', 140) &&
          !isNearEntityOfType(signX, 'cabin', 130)
        ) {
          createSign(signX, terrain, 'rock', rock.x);
        }
      }

      cursors.rockX += gap;
    }

    // 额外扫描陡坡点，提前 220px 立「注意陡坡」牌
    while (cursors.steepSignX < targetX) {
      var sx = cursors.steepSignX;
      var slopeHere = sampleSlope(terrain, sx);
      var slopeBefore = sampleSlope(terrain, sx - 120);
      if (slopeHere > 0.44 && (slopeHere - slopeBefore) > 0.14) {
        var warnX = sx - CFG.SIGN_LEAD_PX;
        if (
          warnX > CFG.START_CABIN_X + 260 &&
          !isNearEntityOfType(warnX, 'sign', 240) &&
          !isNearEntityOfType(warnX, 'cabin', 140)
        ) {
          createSign(warnX, terrain, 'steep', sx);
          cursors.steepSignX += 420;
          continue;
        }
      }
      cursors.steepSignX += 90;
    }
  }

  function spawnMountsAhead(targetX, terrain, state) {
    while (cursors.mountX < targetX) {
      var mx = cursors.mountX;
      var distM = worldXToMeters(mx, state, terrain);
      var kind = pickNextMountKind(distM);
      var spec = MOUNT_SPECS[kind] || MOUNT_SPECS.fish;

      // 地面坐骑微调位置避开木屋正中
      if (!spec.aerial && isNearEntityOfType(mx, 'cabin', 140)) {
        mx += 170;
      }

      createMount(mx, terrain, kind);
      cursors.mountX = mx + randRange(CFG.MOUNT_GAP_MIN, CFG.MOUNT_GAP_MAX);
    }
  }

  function spawnCoinsAhead(targetX, terrain) {
    while (cursors.coinX < targetX) {
      var scanStart = cursors.coinX;
      var bestCrestX = -1;
      var bestCrestCurv = 0.00055;
      var bestValleyX = -1;
      var bestValleyCurv = -0.00045;

      // 扫描前方 340px 寻找凸坡起飞点或凹谷最低段
      for (var sx = scanStart; sx <= scanStart + 340; sx += 34) {
        var curv = sampleCurvature(terrain, sx);
        if (curv > bestCrestCurv) {
          bestCrestCurv = curv;
          bestCrestX = sx;
        }
        if (curv < bestValleyCurv) {
          bestValleyCurv = curv;
          bestValleyX = sx;
        }
      }

      var endX = scanStart;
      if (bestCrestX >= 0 && !isNearEntityOfType(bestCrestX, 'coin', 140)) {
        // 凸坡起飞点：精准抛物线金币串（5~9 枚，引导最佳起跳与后空翻高度）
        var crestY = sampleY(terrain, bestCrestX);
        var vyBoost = -clamp(320 + bestCrestCurv * 42000, 320, 440);
        endX = spawnParabolicCoinArc(
          bestCrestX,
          crestY,
          terrain,
          randInt(5, 9),
          randRange(460, 540),
          vyBoost
        );
      } else if (bestValleyX >= 0 && !isNearEntityOfType(bestValleyX, 'coin', 140)) {
        // 凹谷段：贴地流畅引导金币串
        endX = spawnValleyCoinTrail(bestValleyX - 90, terrain, randInt(5, 8));
      } else if (!isNearEntityOfType(scanStart + 80, 'coin', 140)) {
        // 常规下坡段：交替刷小跳抛物线与贴地引导线
        if (Math.random() < 0.58) {
          var sy = sampleY(terrain, scanStart + 40);
          endX = spawnParabolicCoinArc(
            scanStart + 40,
            sy,
            terrain,
            randInt(5, 8),
            randRange(440, 510),
            -randRange(290, 360)
          );
        } else {
          endX = spawnValleyCoinTrail(scanStart + 40, terrain, randInt(5, 7));
        }
      } else {
        endX = scanStart + 180;
      }

      cursors.coinX = Math.max(scanStart + 260, endX + randRange(CFG.COIN_GROUP_GAP_MIN, CFG.COIN_GROUP_GAP_MAX));
    }
  }

  function spawnAhead(targetX, terrain, state) {
    // 优先级顺序：先铺木屋 -> 再铺跳台 -> 再铺石块/预警牌 -> 再铺坐骑 -> 最后铺地形贴合金币串
    spawnCabinsAhead(targetX, terrain, state);
    spawnRampsAhead(targetX, terrain);
    spawnRocksAndSignsAhead(targetX, terrain, state);
    spawnMountsAhead(targetX, terrain, state);
    spawnCoinsAhead(targetX, terrain);
  }

  // --------------------------------------------------------------------------
  // 8. 实体更新（AI 移动、动画相位与严格内存回收）
  // --------------------------------------------------------------------------
  function updateWildMountAI(ent, dt, playerX, terrain) {
    ent.animPhase += dt * (ent.aerial ? 7.5 : 8.8);

    // 停放在木屋内部的车子原地待命，绝不自己溜出到空旷雪道上
    if (ent.inCabin) {
      if (ent.cabinRef) {
        ent.x = ent.cabinRef.x;
        ent.y = ent.cabinRef.y;
        ent.angle = ent.cabinRef.angle;
      }
      ent.vx = 0;
      ent.vy = 0;
      ent.hopOffset = 0;
      return;
    }

    // 玩家接近到 1450px 内才激活野生坐骑自主沿坡滑行/滑翔，避免提前跑远
    if (!ent.aiActive) {
      if (ent.x - playerX <= CFG.MOUNT_ACTIVATE_AHEAD_PX) {
        ent.aiActive = true;
      } else {
        var idleGroundY = sampleY(terrain, ent.x);
        ent.y = ent.aerial
          ? (idleGroundY - ent.baseAltitude + Math.sin(ent.animPhase * 0.45) * 14)
          : idleGroundY;
        return;
      }
    }

    var slope = sampleSlope(terrain, ent.x);
    var angle = Math.atan(slope);

    if (ent.aerial) {
      // 始祖鸟：保持在坡面上方 170~280px 平滑滑翔俯冲
      ent.x += ent.vx * dt;
      var airGroundY = sampleY(terrain, ent.x);
      var bob = Math.sin(ent.animPhase * 0.48) * 18;
      var targetAlt = clamp(ent.baseAltitude + bob, CFG.BIRD_ALT_MIN, CFG.BIRD_ALT_MAX);
      var targetY = airGroundY - targetAlt;
      ent.vy = (targetY - ent.y) / Math.max(dt, 0.016);
      ent.y += (targetY - ent.y) * Math.min(1, dt * 8.0);
      ent.altitude = airGroundY - ent.y;
      ent.angle = clamp(angle * 0.45 + Math.cos(ent.animPhase * 0.48) * 0.08, -0.32, 0.38);
    } else {
      // 地面坐骑：沿坡自主滑行/奔跑/飞驰
      var slopeBoost = clamp(slope * 90, -35, 65);
      ent.x += Math.max(110, ent.vx + slopeBoost) * dt;
      var gY = sampleY(terrain, ent.x);

      if (ent.kind === 'longfrog') {
        // 长条奶蛙：欢快小跳奔跑
        ent.hopOffset = Math.abs(Math.sin(ent.animPhase * 0.9)) * 12;
        ent.y = gY - ent.hopOffset;
      } else if (ent.kind === 'jeep') {
        // 越野车：轻微颠簸避震
        ent.hopOffset = Math.sin(ent.animPhase * 2.2) * 2.2;
        ent.y = gY - ent.hopOffset;
      } else {
        // 奶鱼：贴地扭动滑行
        ent.hopOffset = Math.abs(Math.sin(ent.animPhase * 1.1)) * 4;
        ent.y = gY - ent.hopOffset;
      }
      ent.angle = angle;
    }
  }

  function recycleExpired(cutoffX) {
    var writeIdx = 0;
    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];
      var halfW = (e.w || 40) * 0.5;
      var drop = false;

      if (e.x + halfW < cutoffX) {
        drop = true;
      } else if (e.type === 'mount' && (e.mounted || e.consumed)) {
        drop = true;
      } else if (e.type === 'coin' && e.collected && e.collectAge > 0.3) {
        drop = true;
      }

      if (!drop) {
        entities[writeIdx++] = e;
      }
    }
    entities.length = writeIdx;

    // 清理过期的金币串进度表，杜绝长期运行内存泄漏
    for (var arcKey in arcProgress) {
      if (arcProgress[arcKey].endX < cutoffX || arcProgress[arcKey].completed) {
        delete arcProgress[arcKey];
      }
    }
  }

  // --------------------------------------------------------------------------
  // 9. 碰撞判定（resolveCollisions -> 返回碰撞事件数组）
  // --------------------------------------------------------------------------
  function determineMountAction(player, pickedKind) {
    var cur = player.mount;
    var passengers = player.passengers || [];

    if (!cur) {
      return 'mount';
    }
    if (cur === 'jeep') {
      if (pickedKind === 'jeep') return 'refresh';
      if (passengers.length < MOUNT_SPECS.jeep.maxPassengers) return 'stack';
      return 'refresh';
    }
    if (cur === 'longfrog') {
      if (pickedKind === 'jeep') return 'upgrade_stack';
      if (pickedKind === 'longfrog') return 'refresh';
      if (passengers.length < MOUNT_SPECS.longfrog.maxPassengers) return 'stack';
      return 'switch';
    }
    // 当前骑乘 fish 或 bird
    if (pickedKind === 'jeep' || pickedKind === 'longfrog') {
      return 'upgrade_stack';
    }
    if (pickedKind === cur) {
      return 'refresh';
    }
    return 'switch';
  }

  function resolveCollisions(state, terrain) {
    var events = [];
    var p = extractPlayer(state);
    if (!p) return events;

    var px = p.x;
    var py = p.y;
    var pr = p.radius;
    var pickupBonusR = (p.mount === 'jeep' ? 22 : (p.mount === 'longfrog' || p.mount === 'bird' ? 14 : 6));

    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];

      // 快速水平裁剪
      var maxReach = (e.w || 60) * 0.65 + pr + 48;
      if (Math.abs(e.x - px) > maxReach) continue;

      if (e.type === 'coin') {
        if (e.collected) continue;
        var cdx = e.x - px;
        var cdy = e.y - py;
        var hitR = pr + e.r + 14 + pickupBonusR;
        if (cdx * cdx + cdy * cdy <= hitR * hitR) {
          e.collected = true;
          e.collectAge = 0;

          if (elapsedTime - lastCoinTime <= CFG.COIN_STREAK_DECAY_SEC) {
            coinStreak++;
          } else {
            coinStreak = 1;
          }
          lastCoinTime = elapsedTime;

          var arcCompleted = false;
          var scoreGain = e.value;
          var boostGain = e.boostGain;
          var info = arcProgress[e.arcId];
          if (info) {
            info.collected++;
            if (!info.completed && info.collected >= info.total) {
              info.completed = true;
              arcCompleted = true;
              scoreGain += CFG.COIN_ARC_BONUS_SCORE;
              boostGain += CFG.COIN_ARC_BONUS_METER;
            }
          }

          events.push({
            type: 'coin',
            entity: e,
            x: e.x,
            y: e.y,
            score: scoreGain,
            boostMeter: boostGain,
            streak: coinStreak,
            arcCompleted: arcCompleted,
            arcId: e.arcId,
            pattern: e.pattern
          });
        }
        continue;
      }

      if (e.type === 'cabin') {
        if (e.isStartCabin) continue;
        var halfW = e.w * 0.5;
        if (px < e.x - halfW - pr * 0.4 || px > e.x + halfW + pr * 0.4) continue;

        var localGroundY = sampleY(terrain, px);
        var altAboveBase = localGroundY - py;

        // 高空落下 -> 倾斜屋顶当天然跳台起飞
        if (
          !e.roofUsed &&
          e.roofCooldown <= 0 &&
          p.vy >= -80 &&
          altAboveBase >= e.h * 0.56 &&
          altAboveBase <= e.h + 36
        ) {
          e.roofUsed = true;
          e.roofCooldown = 0.55;
          events.push({
            type: 'cabin_roof_launch',
            entity: e,
            x: px,
            y: py,
            score: CFG.CABIN_ROOF_SCORE,
            launchVx: CFG.CABIN_ROOF_LAUNCH_VX,
            launchVy: CFG.CABIN_ROOF_LAUNCH_VY,
            boostMeter: 12
          });
          continue;
        }

        // 低空冲入 -> 一头撞穿木墙飞出木屑（+300 分 + 小加速推力）
        if (!e.smashed && altAboveBase < e.h * 0.64 && altAboveBase > -28) {
          e.smashed = true;
          e.smashTimer = 0.001;
          events.push({
            type: 'cabin_smash',
            entity: e,
            x: e.x,
            y: e.y - e.h * 0.4,
            score: CFG.CABIN_SMASH_SCORE,
            boostVx: CFG.CABIN_SMASH_BOOST_VX,
            boostMeter: CFG.CABIN_SMASH_BOOST_METER,
            debris: true
          });
          // 若该木屋内停放着越野车，撞开木屋瞬间立即骑上
          if (e.jeepEntity && !e.jeepEntity.mounted && !e.jeepEntity.consumed) {
            var cabinJeep = e.jeepEntity;
            cabinJeep.mounted = true;
            cabinJeep.consumed = true;
            events.push({
              type: 'mount_pickup',
              action: determineMountAction(p, 'jeep'),
              kind: 'jeep',
              mountKind: 'jeep',
              entity: cabinJeep,
              x: cabinJeep.x,
              y: cabinJeep.y,
              score: CFG.MOUNT_PICKUP_SCORE,
              boostVx: CFG.MOUNT_PICKUP_BOOST_VX,
              boostMeter: CFG.MOUNT_PICKUP_BOOST_METER
            });
          }
        }
        continue;
      }

      if (e.type === 'ramp') {
        if (e.used || e.useCooldown > 0) continue;
        if (px >= e.x - e.w * 0.45 && px <= e.x + e.w * 0.55) {
          var rampGroundY = sampleY(terrain, px);
          var distAboveRamp = rampGroundY - py;
          if (distAboveRamp >= -20 && distAboveRamp <= e.h + 26 && p.vy >= -120) {
            e.used = true;
            e.useCooldown = 0.5;
            events.push({
              type: 'ramp_launch',
              entity: e,
              x: e.x + e.w * 0.35,
              y: e.y - e.h * 0.7,
              score: CFG.RAMP_SCORE,
              launchVx: e.launchVx,
              launchVy: e.launchVy,
              boostMeter: 8
            });
          }
        }
        continue;
      }

      if (e.type === 'rock') {
        if (e.smashed || e.hit) continue;
        var rdx = e.x - px;
        var rdy = (e.y - e.h * 0.45) - py;
        var rockHitR = e.radius + pr * 0.82;
        if (rdx * rdx + rdy * rdy <= rockHitR * rockHitR) {
          if (p.invulnTimer > 0) {
            // 仅作用于受击/卸坐骑后的极短防同帧连判窗口，严禁借此无敌碎石加分
            continue;
          }
          if (p.mount) {
            // 任何坐骑（车子/长条奶蛙/奶鱼/始祖鸟）撞石均触发正常受击（掉乘员/趴地/卸坐骑）
            e.smashed = true;
            e.smashTimer = 0.001;
            events.push({
              type: 'rock_hit_mount',
              entity: e,
              x: e.x,
              y: e.y - e.h * 0.45,
              mount: p.mount,
              absorb: true,
              debris: true
            });
          } else {
            e.hit = true;
            events.push({
              type: 'rock_crash',
              entity: e,
              x: e.x,
              y: e.y - e.h * 0.45,
              tumble: true
            });
          }
        }
        continue;
      }

      if (e.type === 'mount') {
        if (e.mounted || e.consumed || p.tumbled) continue;
        // 停在未撞开木屋内的车子只能通过冲入/撞开木屋骑上，飞跃屋顶不会隔空吸走
        if (e.inCabin && !(e.cabinRef && e.cabinRef.smashed)) continue;
        var mdx = e.x - px;
        var mdy = (e.y - e.h * 0.35) - py;
        // 空中抓始祖鸟与高速贴近坐骑给予丝滑宽松吸附半径
        var grabR = e.radius + pr + (e.aerial ? 26 : 18);
        if (mdx * mdx + mdy * mdy <= grabR * grabR) {
          e.mounted = true;
          e.consumed = true;
          var action = determineMountAction(p, e.kind);
          events.push({
            type: 'mount_pickup',
            action: action,
            kind: e.kind,
            mountKind: e.kind,
            entity: e,
            x: e.x,
            y: e.y,
            score: CFG.MOUNT_PICKUP_SCORE,
            boostVx: CFG.MOUNT_PICKUP_BOOST_VX,
            boostMeter: CFG.MOUNT_PICKUP_BOOST_METER
          });
        }
        continue;
      }

      if (e.type === 'sign') {
        if (!e.passed && px >= e.x - 16) {
          e.passed = true;
          e.wobbleTimer = 0.45;
          events.push({
            type: 'sign_pass',
            signKind: e.signKind,
            label: e.label,
            entity: e,
            x: e.x,
            y: e.y
          });
        }
      }
    }

    return events;
  }

  // --------------------------------------------------------------------------
  // 10. 公共导出方法
  // --------------------------------------------------------------------------
  function reset(terrain) {
    entities.length = 0;
    nextEntityId = 1;
    nextArcId = 1;
    elapsedTime = 0;
    firstFishSpawned = false;
    lastMountKind = '';
    secondLastMountKind = '';
    mountSpawnIndex = 0;
    coinStreak = 0;
    lastCoinTime = -999;
    arcProgress = Object.create(null);

    // 1. 固定在 x = 120 生成开局偏黄森林木屋
    createCabin(CFG.START_CABIN_X, terrain, true);

    // 2. 开局门口冲坡立刻送一串贴地引导金币，拉满爽感
    spawnValleyCoinTrail(CFG.START_CABIN_X + 220, terrain, 7);

    // 3. 初始化各实体赛道游标
    cursors.cabinX = CFG.START_CABIN_X + randRange(CFG.CABIN_GAP_MIN, CFG.CABIN_GAP_MAX);
    cursors.rockX = CFG.START_CABIN_X + CFG.ROCK_SAFE_START_PX + randRange(120, 260);
    cursors.rampX = CFG.START_CABIN_X + randRange(760, 1080);
    // 首只奶鱼严格安排在开局 220m 内（相对起点 820~1260px）
    cursors.mountX = CFG.START_CABIN_X + randRange(CFG.MOUNT_FIRST_FISH_MIN_PX, CFG.MOUNT_FIRST_FISH_MAX_PX);
    cursors.coinX = CFG.START_CABIN_X + 720;
    cursors.steepSignX = CFG.START_CABIN_X + 900;

    // 4. 预先生成首屏与前方坡道物件
    spawnAhead(CFG.INIT_SPAWN_TO_X, terrain, null);
    return entities;
  }

  function update(dt, state, terrain) {
    var safeDt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 0;
    elapsedTime += safeDt;

    var p = extractPlayer(state);
    var playerX = p ? p.x : CFG.START_CABIN_X;
    var avalancheX = extractAvalancheX(state, playerX);

    // 1. 程序化前瞻补刷
    spawnAhead(playerX + CFG.SPAWN_AHEAD_PX, terrain, state);

    // 2. 更新动态实体（坐骑 AI、金币闪烁、木屋/石块冷却与计时）
    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];
      if (e.type === 'mount' && !e.mounted && !e.consumed) {
        updateWildMountAI(e, safeDt, playerX, terrain);
      } else if (e.type === 'coin') {
        e.phase += safeDt * 5.2;
        if (e.collected) {
          e.collectAge += safeDt;
        }
      } else if (e.type === 'cabin') {
        if (e.smashed) e.smashTimer += safeDt;
        if (e.roofCooldown > 0) e.roofCooldown = Math.max(0, e.roofCooldown - safeDt);
      } else if (e.type === 'rock') {
        if (e.smashed) e.smashTimer += safeDt;
      } else if (e.type === 'ramp') {
        if (e.useCooldown > 0) e.useCooldown = Math.max(0, e.useCooldown - safeDt);
      } else if (e.type === 'sign') {
        if (e.wobbleTimer > 0) e.wobbleTimer = Math.max(0, e.wobbleTimer - safeDt);
      }
    }

    // 3. 自动回收落后于 avalancheX - 400 的过期实体
    recycleExpired(avalancheX - CFG.RECYCLE_BEHIND_AVALANCHE);
  }

  function getVisible(minX, maxX) {
    var lo = (typeof minX === 'number' && isFinite(minX)) ? minX : -Infinity;
    var hi = (typeof maxX === 'number' && isFinite(maxX)) ? maxX : Infinity;
    var visible = [];

    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];
      if (e.type === 'coin' && e.collected) continue;
      if (e.type === 'mount' && (e.mounted || e.consumed)) continue;
      var halfW = (e.w || 64) * 0.5 + 32;
      if (e.x + halfW >= lo && e.x - halfW <= hi) {
        visible.push(e);
      }
    }
    return visible;
  }

  // --------------------------------------------------------------------------
  // 11. 全局挂载 window.NSEntities
  // --------------------------------------------------------------------------
  var NSEntities = {
    CFG: CFG,
    MOUNT_SPECS: MOUNT_SPECS,
    reset: reset,
    update: update,
    getVisible: getVisible,
    resolveCollisions: resolveCollisions
  };

  global.NSEntities = NSEntities;
})(typeof window !== 'undefined' ? window : globalThis);
