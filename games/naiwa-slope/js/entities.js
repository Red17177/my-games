/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 实体生成流、坐骑叠罗汉、金币引导线与木屋/障碍交互 (js/entities.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，严禁使用画布阴影模糊
 * - 全局挂载: window.SlopeEntities
 * - 对接契约（均做安全判空兜底）：
 *   1. terrain.getUpcomingFeatures(fromX, toX) -> [{ id, kind, startX, peakX, endX, launchAngle, dropHeight }]
 *   2. window.SlopePhysics.damageMountOrTumble(player, reason, events) -> { absorbed, becameProne, lostType, wasPassenger, tumbled }
 *   3. window.SlopePhysics.addBoostMeter(player, amount, events)
 * - 4 种坐骑标准 ID: 'milk_fish' | 'long_naiwa' | 'archaeopteryx' | 'yellow_atv'
 * - 粒子池与对象池严格保持零 GC 风格
 * ============================================================================ */
(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. 常量与数值配置（安全兼容 window.SlopeConfig）
  // --------------------------------------------------------------------------
  var CONST = {
    SPAWN_AHEAD: 1420,
    RECYCLE_BEHIND: 540,
    MAX_PARTICLES: 420,
    MAX_FLOATING_TEXTS: 48,
    MAX_EJECTED_MOUNTS: 16,
    INVULN_DURATION: 0.78,
    PIXELS_PER_METER: 18,
    DEFAULT_CABIN_START_X: 280,
    DEFAULT_BASE_Y: 340,
    DEFAULT_SLOPE: 0.26,

    // 开局 0~70m 安全无障碍区（先吃一串引导奶珠顺畅起滑）
    SAFE_START_END_M: 70,

    // 经典《滑雪大冒险》坐骑稳定流参数（彻底废除反向限流）
    EARLY_MOUNT_MIN_M: 90,
    EARLY_MOUNT_MAX_M: 130,
    MOUNT_GAP_MIN_M: 110,
    MOUNT_GAP_MAX_M: 185,
    MOUNT_GAP_MIN_PX: 2000,
    MOUNT_GAP_MAX_PX: 3300,
    MAX_ACTIVE_WILD_MOUNTS: 3,

    // 距离解锁门槛（米）
    LONG_NAIWA_UNLOCK_M: 150,
    ARCH_UNLOCK_M: 320,
    ATV_UNLOCK_M: 480,

    // 高空始祖鸟独立巡航参数（不阻塞地面坐骑）
    AIR_MOUNT_ALT_MIN: 150,
    AIR_MOUNT_ALT_MAX: 250,
    AIR_MOUNT_GAP_MIN_PX: 2300,
    AIR_MOUNT_GAP_MAX_PX: 3600,

    // 偏黄森林木屋间隔（220m ~ 340m）
    CABIN_GAP_MIN_M: 220,
    CABIN_GAP_MAX_M: 340,
    CABIN_WIDTH: 156,
    CABIN_HEIGHT: 110,
    CABIN_ROOF_LEFT_OFFSET: -42,
    CABIN_ROOF_RIGHT_OFFSET: -76,

    // 障碍物与警示牌节奏（彻底移除断崖扫描）
    EARLY_OBSTACLE_ZONE_END_M: 210,
    EARLY_OBSTACLE_GAP_MIN: 460,
    EARLY_OBSTACLE_GAP_MAX: 650,
    OBSTACLE_GAP_MIN: 350,
    OBSTACLE_GAP_MAX: 540,
    BIG_ROCK_UNLOCK_M: 155,
    SIGN_LEAD_PX: 240,

    // 金币（奶珠）加速槽与得分
    BEAN_SCORE: 25,
    BEAN_BOOST_METER: 8,
    BEAN_ARC_BONUS_SCORE: 140,
    BEAN_ARC_BONUS_METER: 28,
    GROUND_BEAN_LIFT: 32,

    // 物理高速阈值（长条奶蛙趴姿高速撞小石判定）
    HIGH_SPEED_SMASH_VX: 480
  };

  function getPixelsPerMeter() {
    var cfg = global.SlopeConfig;
    if (cfg && cfg.CANVAS && typeof cfg.CANVAS.pixelsPerMeter === 'number' && cfg.CANVAS.pixelsPerMeter > 0) {
      return cfg.CANVAS.pixelsPerMeter;
    }
    return CONST.PIXELS_PER_METER;
  }

  function getCabinStartX() {
    var cfg = global.SlopeConfig;
    if (cfg && cfg.ENTITIES && typeof cfg.ENTITIES.cabinStartX === 'number') {
      return cfg.ENTITIES.cabinStartX;
    }
    if (global.SlopeTerrain && typeof global.SlopeTerrain.CABIN_START_X === 'number') {
      return global.SlopeTerrain.CABIN_START_X;
    }
    return CONST.DEFAULT_CABIN_START_X;
  }

  function worldXToMeters(worldX) {
    return Math.max(0, (worldX - getCabinStartX()) / getPixelsPerMeter());
  }

  function metersToWorldX(distM) {
    return getCabinStartX() + Math.max(0, Number(distM) || 0) * getPixelsPerMeter();
  }

  // 标准坐骑 ID 与 SlopeConfig.MOUNTS 严格对齐：
  // 'milk_fish' | 'long_naiwa' | 'archaeopteryx' | 'yellow_atv'
  var MOUNT_DEFS = {
    milk_fish: {
      id: 'milk_fish',
      name: '奶鱼',
      maxPassengers: 0,
      allowedPassengers: [],
      speedMul: 1.22,
      jumpMul: 1.08,
      gravityMul: 0.94,
      canGlide: false,
      canSmashLog: false,
      isAir: false,
      width: 58,
      height: 36,
      radius: 26,
      moveSpeed: 185,
      score: 120,
      boostVx: 90
    },
    long_naiwa: {
      id: 'long_naiwa',
      name: '长条奶蛙',
      maxPassengers: 1,
      allowedPassengers: ['milk_fish', 'archaeopteryx'],
      speedMul: 1.26,
      jumpMul: 1.06,
      gravityMul: 0.98,
      canGlide: false,
      canSmashLog: true,
      isAir: false,
      width: 84,
      height: 42,
      radius: 30,
      moveSpeed: 205,
      score: 150,
      boostVx: 115
    },
    archaeopteryx: {
      id: 'archaeopteryx',
      name: '奶蛙始祖鸟',
      maxPassengers: 0,
      allowedPassengers: [],
      speedMul: 1.28,
      jumpMul: 1.22,
      gravityMul: 0.48,
      canGlide: true,
      canSmashLog: false,
      isAir: true,
      width: 78,
      height: 44,
      radius: 32,
      moveSpeed: 175,
      score: 160,
      boostVx: 115
    },
    yellow_atv: {
      id: 'yellow_atv',
      name: '奶黄越野车',
      maxPassengers: 3,
      allowedPassengers: ['milk_fish', 'long_naiwa', 'archaeopteryx'],
      speedMul: 1.44,
      jumpMul: 1.06,
      gravityMul: 1.08,
      canGlide: false,
      canSmashLog: true,
      isAir: false,
      width: 110,
      height: 62,
      radius: 40,
      moveSpeed: 250,
      score: 180,
      boostVx: 155
    }
  };

  // 别名映射，确保外部模块传任意别名都能规范为 4 种标准 ID
  var MOUNT_ALIAS_MAP = {
    milk_fish: 'milk_fish',
    milkfish: 'milk_fish',
    fish: 'milk_fish',
    naifish: 'milk_fish',
    long_naiwa: 'long_naiwa',
    longnaiwa: 'long_naiwa',
    long_frog: 'long_naiwa',
    longfrog: 'long_naiwa',
    frog: 'long_naiwa',
    yellow_atv: 'yellow_atv',
    atv: 'yellow_atv',
    jeep: 'yellow_atv',
    car: 'yellow_atv',
    offroad: 'yellow_atv',
    milk_jeep: 'yellow_atv',
    archaeopteryx: 'archaeopteryx',
    bird: 'archaeopteryx',
    arch: 'archaeopteryx',
    dino: 'archaeopteryx',
    shizuniao: 'archaeopteryx'
  };

  var PROP_DEFS = {
    rock: {
      id: 'rock',
      name: '青灰巨石',
      width: 56,
      height: 44,
      radius: 25,
      smashScore: 95
    },
    stump: {
      id: 'stump',
      name: '倒木树桩',
      width: 62,
      height: 36,
      radius: 24,
      smashScore: 80
    },
    log: {
      id: 'log',
      name: '倒木',
      width: 76,
      height: 30,
      radius: 24,
      smashScore: 80
    },
    milk_snail: {
      id: 'milk_snail',
      name: '慢爬奶蜗牛',
      width: 48,
      height: 36,
      radius: 22,
      moveSpeed: 24,
      bounceVy: -430,
      score: 65
    },
    snail: {
      id: 'snail',
      name: '慢爬奶蜗牛',
      width: 48,
      height: 36,
      radius: 22,
      moveSpeed: 24,
      bounceVy: -430,
      score: 65
    },
    yellow_sign: {
      id: 'yellow_sign',
      name: '偏黄警示牌',
      width: 38,
      height: 54,
      radius: 18,
      score: 0
    },
    ramp: {
      id: 'ramp',
      name: '黄色跳台',
      width: 106,
      height: 46,
      radius: 40,
      launchVy: -520,
      boostVx: 135,
      score: 45
    },
    crate: {
      id: 'crate',
      name: '黄色木箱',
      width: 46,
      height: 46,
      radius: 24,
      score: 60,
      boostVx: 70,
      flameAdd: 0.14
    },
    cabin: {
      id: 'cabin',
      name: '偏黄森林木屋',
      width: CONST.CABIN_WIDTH,
      height: CONST.CABIN_HEIGHT,
      radius: 64,
      roofLeftOffset: CONST.CABIN_ROOF_LEFT_OFFSET,
      roofRightOffset: CONST.CABIN_ROOF_RIGHT_OFFSET,
      roofBoostVx: 110,
      roofLaunchVy: -520,
      roofScore: 160,
      roofBoostAdd: 18,
      score: 260,
      boostVx: 155,
      boostAdd: 35,
      flameAdd: 0.34
    }
  };

  // --------------------------------------------------------------------------
  // 2. 工具函数 & 地形/物理安全适配器
  // --------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }

  function randInt(a, b) {
    return Math.floor(randRange(a, b + 1));
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function defaultTerrainY(x) {
    return CONST.DEFAULT_BASE_Y + x * CONST.DEFAULT_SLOPE +
      Math.sin(x * 0.0038) * 44 + Math.cos(x * 0.0017) * 28;
  }

  function sampleTerrain(terrain, x) {
    var y = 0;
    var slope = CONST.DEFAULT_SLOPE;

    if (typeof terrain === 'function') {
      y = terrain(x);
      var y2 = terrain(x + 8);
      slope = (y2 - y) / 8;
    } else if (terrain && typeof terrain === 'object') {
      if (typeof terrain.sample === 'function') {
        var s = terrain.sample(x);
        if (typeof s === 'number') {
          y = s;
        } else if (s && typeof s.y === 'number') {
          y = s.y;
          if (typeof s.slope === 'number') {
            return { y: y, slope: s.slope, angle: Math.atan(s.slope) };
          }
          if (typeof s.angle === 'number') {
            return { y: y, slope: Math.tan(s.angle), angle: s.angle };
          }
        }
      } else if (typeof terrain.getY === 'function') {
        y = terrain.getY(x);
      } else if (typeof terrain.getHeight === 'function') {
        y = terrain.getHeight(x);
      } else if (typeof terrain.getGroundY === 'function') {
        y = terrain.getGroundY(x);
      } else if (typeof terrain.heightAt === 'function') {
        y = terrain.heightAt(x);
      } else {
        y = defaultTerrainY(x);
      }

      if (typeof terrain.getSlope === 'function') {
        slope = terrain.getSlope(x);
      } else if (typeof terrain.slopeAt === 'function') {
        slope = terrain.slopeAt(x);
      } else if (typeof terrain.getAngle === 'function') {
        var ang = terrain.getAngle(x);
        if (isFinite(ang)) {
          return { y: y, slope: Math.tan(ang), angle: ang };
        }
      } else {
        var ny;
        if (typeof terrain.getY === 'function') ny = terrain.getY(x + 8);
        else if (typeof terrain.getHeight === 'function') ny = terrain.getHeight(x + 8);
        else if (typeof terrain.getGroundY === 'function') ny = terrain.getGroundY(x + 8);
        else if (typeof terrain.heightAt === 'function') ny = terrain.heightAt(x + 8);
        else ny = defaultTerrainY(x + 8);
        slope = (ny - y) / 8;
      }
    } else {
      y = defaultTerrainY(x);
      slope = (defaultTerrainY(x + 8) - y) / 8;
    }

    if (!isFinite(y)) y = defaultTerrainY(x);
    if (!isFinite(slope)) slope = CONST.DEFAULT_SLOPE;
    return { y: y, slope: slope, angle: Math.atan(slope) };
  }

  /**
   * 计算偏黄森林木屋斜坡屋顶在指定 worldX 处的 Y 坐标
   * 屋顶左矮 (-42px)、右高 (-76px)
   */
  function getCabinRoofY(cabin, worldX) {
    var w = (cabin && typeof cabin.width === 'number' && cabin.width > 0) ? cabin.width : CONST.CABIN_WIDTH;
    var leftX = cabin.x - w * 0.5;
    var t = clamp((worldX - leftX) / w, 0, 1);
    var leftOff = typeof cabin.roofLeftOffset === 'number' ? cabin.roofLeftOffset : CONST.CABIN_ROOF_LEFT_OFFSET;
    var rightOff = typeof cabin.roofRightOffset === 'number' ? cabin.roofRightOffset : CONST.CABIN_ROOF_RIGHT_OFFSET;
    return cabin.y + leftOff + (rightOff - leftOff) * t;
  }

  /**
   * 判定玩家是否处于火焰加速态（蓝焰1 / 金焰2 / 红焰3 任意激活期）
   */
  function isFlameActive(player) {
    if (!player) return false;
    var hasActiveTier = (typeof player.flameTier === 'number' && player.flameTier >= 1) &&
      (typeof player.flameTimer !== 'number' || player.flameTimer > 0);
    return !!(
      hasActiveTier ||
      player.flameActive ||
      player.isFlame ||
      player.onFire ||
      player.invincibleRocks ||
      (typeof player.flameTimer === 'number' && player.flameTimer > 0) ||
      (typeof player.boostTier === 'number' && player.boostTier >= 1) ||
      (typeof player.boostLevel === 'number' && player.boostLevel >= 1) ||
      (typeof player.multiplier === 'number' && player.multiplier >= 6 && player.flameRush)
    );
  }

  /**
   * 安全调用 SlopePhysics.addBoostMeter（若未加载则本地兜底累计 player.boostMeter）
   */
  function addBoostMeterSafe(player, amount, physEvents) {
    if (!player || typeof amount !== 'number' || amount <= 0) return null;
    var phys = global.SlopePhysics;
    if (phys && typeof phys.addBoostMeter === 'function') {
      return phys.addBoostMeter(player, amount, physEvents);
    }
    var cur = typeof player.boostMeter === 'number' ? player.boostMeter : 0;
    var next = cur + amount;
    if (next >= 100) {
      player.boostMeter = next - 100;
      player.flameTier = Math.min(3, (player.flameTier || 0) + 1);
      player.flameTimer = Math.max(player.flameTimer || 0, 2.8);
      player.flameActive = true;
    } else {
      player.boostMeter = next;
    }
    return { boostMeter: player.boostMeter, added: amount };
  }

  /**
   * 本地兜底受击结算：与 SlopePhysics.damageMountOrTumble(player, reason, events) 保持严格同契约
   * 返回 { absorbed, becameProne, lostType, wasPassenger, tumbled }
   */
  function fallbackDamageMountOrTumble(player, reason, events) {
    ensurePlayerMountState(player);
    if (!player || player.dead) {
      return { absorbed: false, becameProne: false, lostType: null, wasPassenger: false, tumbled: false };
    }
    if (player.invulnTimer > 0 || player.tumbled) {
      return { absorbed: false, becameProne: false, lostType: null, wasPassenger: false, tumbled: false };
    }

    // 1) 优先剥离最后一位乘客挡伤，主角不摔倒
    if (player.passengers.length > 0) {
      var lostPass = player.passengers.pop();
      player.invulnTimer = CONST.INVULN_DURATION;
      if (typeof player.vy === 'number' && player.vy > -180) {
        player.vy = -210;
      }
      if (Array.isArray(events)) {
        events.push({ type: 'mount_damaged', lostType: lostPass, wasPassenger: true, reason: reason || 'rock', x: player.x, y: player.y });
      }
      return {
        absorbed: true,
        becameProne: false,
        lostType: lostPass,
        wasPassenger: true,
        tumbled: false
      };
    }

    // 2) 长条奶蛙未趴地时 -> 首次受击转为趴地狂飙态（经典雪怪俯冲！）
    if (player.mount === 'long_naiwa' && !player.longNaiwaProne) {
      player.longNaiwaProne = true;
      player.invulnTimer = CONST.INVULN_DURATION;
      if (typeof player.vx === 'number') {
        player.vx = Math.max(player.vx + 85, 500);
      }
      if (Array.isArray(events)) {
        events.push({ type: 'long_naiwa_prone', reason: reason || 'rock', x: player.x, y: player.y });
      }
      return {
        absorbed: true,
        becameProne: true,
        lostType: null,
        wasPassenger: false,
        tumbled: false
      };
    }

    // 3) 有主坐骑 -> 弹飞主坐骑挡伤，主角丝毫不摔倒继续滑
    if (player.mount) {
      var lostMain = player.mount;
      player.mount = null;
      player.longNaiwaProne = false;
      player.invulnTimer = CONST.INVULN_DURATION;
      if (typeof player.vy === 'number' && player.vy > -180) {
        player.vy = -210;
      }
      if (Array.isArray(events)) {
        events.push({ type: 'mount_damaged', lostType: lostMain, wasPassenger: false, reason: reason || 'rock', x: player.x, y: player.y });
      }
      return {
        absorbed: true,
        becameProne: false,
        lostType: lostMain,
        wasPassenger: false,
        tumbled: false
      };
    }

    // 4) 空身受击 -> 绊倒翻滚
    player.tumbled = true;
    player.tumbleProgress = 0;
    player.tumbleTapCount = 0;
    player.tumbleBounce = 1.0;
    player.isFlipping = false;
    player.isGliding = false;
    player.isDiving = false;
    player.multiplier = 1;
    player.comboIdleTimer = 0;
    player.flameTier = 0;
    player.flameTimer = 0;
    player.flameActive = false;
    player.isFlame = false;
    player.onFire = false;
    player.invincibleRocks = false;
    player.invulnTimer = 0.35;

    if (typeof player.vx === 'number') {
      player.vx = Math.max(120, player.vx * 0.48);
    }
    if (typeof player.vy === 'number') {
      player.vy = -125;
    }
    player.grounded = false;

    if (Array.isArray(events)) {
      events.push({ type: 'tumble', reason: reason || 'rock', x: player.x, y: player.y });
    }
    return {
      absorbed: false,
      becameProne: false,
      lostType: null,
      wasPassenger: false,
      tumbled: true
    };
  }

  /**
   * 唯一受击结算代理：优先调用 window.SlopePhysics.damageMountOrTumble，否则本地同逻辑兜底
   */
  function damageMountOrTumbleSafe(player, reason, physEvents) {
    var phys = global.SlopePhysics;
    if (phys && typeof phys.damageMountOrTumble === 'function') {
      var res = phys.damageMountOrTumble(player, reason || 'rock', physEvents);
      if (res && typeof res === 'object') {
        return {
          absorbed: !!res.absorbed,
          becameProne: !!res.becameProne,
          lostType: res.lostType ? normalizeMountType(res.lostType) || res.lostType : null,
          wasPassenger: !!res.wasPassenger,
          tumbled: !!res.tumbled
        };
      }
    }
    return fallbackDamageMountOrTumble(player, reason || 'rock', physEvents);
  }

  // --------------------------------------------------------------------------
  // 3. 完整坐骑叠罗汉矩阵 (Mount & Stack API)
  // --------------------------------------------------------------------------
  function normalizeMountType(type) {
    if (!type || type === 'none') return null;
    var key = String(type).toLowerCase();
    return MOUNT_ALIAS_MAP[key] || null;
  }

  function ensurePlayerMountState(player) {
    if (!player) return null;
    if (typeof player.mount === 'undefined' || player.mount === 'none') {
      player.mount = null;
    } else if (player.mount) {
      player.mount = normalizeMountType(player.mount);
    }
    if (!Array.isArray(player.passengers)) {
      player.passengers = [];
    } else {
      for (var i = 0; i < player.passengers.length; i++) {
        player.passengers[i] = normalizeMountType(player.passengers[i]) || player.passengers[i];
      }
    }
    if (typeof player.invulnTimer !== 'number') player.invulnTimer = 0;
    if (typeof player.longNaiwaProne !== 'boolean') player.longNaiwaProne = false;
    return player;
  }

  function canAcceptPassenger(mountType, passengerType, currentPassengers) {
    var mType = normalizeMountType(mountType);
    var pType = normalizeMountType(passengerType);
    if (!mType || !pType) return false;
    var def = MOUNT_DEFS[mType];
    if (!def || def.maxPassengers <= 0) return false;
    var list = Array.isArray(currentPassengers) ? currentPassengers : [];
    if (list.length >= def.maxPassengers) return false;
    if (def.allowedPassengers.indexOf(pType) === -1) return false;
    // 同类不重复叠加
    for (var i = 0; i < list.length; i++) {
      if (normalizeMountType(list[i]) === pType) return false;
    }
    return true;
  }

  function getMountStats(player) {
    ensurePlayerMountState(player);
    var mountType = normalizeMountType(player && player.mount);
    var passengers = (player && Array.isArray(player.passengers)) ? player.passengers : [];

    var stats = {
      mount: mountType,
      passengers: passengers.slice(),
      stackCount: (mountType ? 1 : 0) + passengers.length,
      shields: (mountType ? 1 : 0) + passengers.length + (mountType === 'long_naiwa' && !player.longNaiwaProne ? 1 : 0),
      maxPassengers: mountType && MOUNT_DEFS[mountType] ? MOUNT_DEFS[mountType].maxPassengers : 0,
      longNaiwaProne: !!(player && player.longNaiwaProne),
      maxSpeedMul: 1.0,
      jumpMul: 1.0,
      gravityMul: 1.0,
      canGlide: false,
      canSmashLog: false,
      label: '徒步滑雪'
    };

    if (mountType && MOUNT_DEFS[mountType]) {
      var def = MOUNT_DEFS[mountType];
      stats.maxSpeedMul = def.speedMul;
      stats.jumpMul = def.jumpMul;
      stats.gravityMul = def.gravityMul;
      stats.canGlide = !!def.canGlide;
      stats.canSmashLog = !!def.canSmashLog;
      stats.label = def.name;
      if (mountType === 'long_naiwa' && player.longNaiwaProne) {
        stats.maxSpeedMul += 0.14;
        stats.label = '长条奶蛙(趴冲)';
      }
    }

    for (var i = 0; i < passengers.length; i++) {
      var pt = normalizeMountType(passengers[i]);
      stats.maxSpeedMul += 0.06;
      if (pt === 'archaeopteryx') {
        stats.canGlide = true;
        stats.gravityMul = Math.min(stats.gravityMul, 0.72);
        stats.jumpMul = Math.max(stats.jumpMul, 1.14);
      } else if (pt === 'milk_fish') {
        stats.maxSpeedMul += 0.04;
        stats.jumpMul += 0.04;
      } else if (pt === 'long_naiwa') {
        stats.canSmashLog = true;
        stats.jumpMul += 0.04;
      }
    }

    if (passengers.length > 0) {
      stats.label += ' +' + passengers.length;
    }
    return stats;
  }

  /**
   * 完整叠罗汉矩阵：
   * - 空身：直骑（longNaiwaProne = false）
   * - 骑奶鱼：遇长条奶蛙 -> long_naiwa + ['milk_fish']；遇越野车 -> yellow_atv + ['milk_fish']；遇始祖鸟 -> 换乘始祖鸟高空滑翔并拉升
   * - 骑长条奶蛙（最多 1 客：milk_fish / archaeopteryx）：遇奶鱼/始祖鸟且未满 -> 收入乘客（趴冲态恢复站姿并保留高速）；遇越野车 -> 升级越野车并把 long_naiwa 与原乘客一起装上车（最多 3 客）
   * - 骑始祖鸟：遇长条奶蛙 -> long_naiwa + ['archaeopteryx']；遇越野车 -> yellow_atv + ['archaeopteryx']
   * - 骑奶黄越野车（最多 3 客：milk_fish / long_naiwa / archaeopteryx，同类不重复叠加，已满给顺风加速+加分）
   */
  function tryMountOrStack(player, wildMountType) {
    ensurePlayerMountState(player);
    var incoming = normalizeMountType(wildMountType);
    if (!incoming || !MOUNT_DEFS[incoming]) {
      return { action: 'none', mount: player.mount, passengers: player.passengers.slice() };
    }

    var curMount = normalizeMountType(player.mount);
    var def = MOUNT_DEFS[incoming];

    // 1) 空身直骑
    if (!curMount) {
      player.mount = incoming;
      player.passengers = [];
      player.longNaiwaProne = false;
      return {
        action: 'mount',
        mountType: incoming,
        mount: player.mount,
        passengers: [],
        text: '骑上' + def.name + '!',
        score: def.score,
        boostVx: def.boostVx,
        launchVy: incoming === 'archaeopteryx' ? -220 : null
      };
    }

    // 2) 骑奶鱼
    if (curMount === 'milk_fish') {
      if (incoming === 'long_naiwa') {
        player.mount = 'long_naiwa';
        player.passengers = ['milk_fish'];
        player.longNaiwaProne = false;
        return {
          action: 'upgrade_stack',
          mountType: 'long_naiwa',
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: '长条奶蛙背奶鱼!',
          score: def.score + 60,
          boostVx: def.boostVx + 45,
          launchVy: null
        };
      }
      if (incoming === 'yellow_atv') {
        player.mount = 'yellow_atv';
        player.passengers = ['milk_fish'];
        player.longNaiwaProne = false;
        return {
          action: 'upgrade_stack',
          mountType: 'yellow_atv',
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: '奶黄越野车载奶鱼!',
          score: def.score + 80,
          boostVx: def.boostVx + 55,
          launchVy: null
        };
      }
      if (incoming === 'archaeopteryx') {
        player.mount = 'archaeopteryx';
        player.passengers = [];
        player.longNaiwaProne = false;
        return {
          action: 'switch_mount',
          mountType: 'archaeopteryx',
          mount: player.mount,
          passengers: [],
          text: '换乘始祖鸟高空滑翔!',
          score: def.score + 40,
          boostVx: def.boostVx + 35,
          launchVy: -260
        };
      }
      // 奶鱼遇同类 -> 顺风加速
      return {
        action: 'draft_boost',
        mountType: incoming,
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: '奶鱼顺风助推!',
        score: Math.round(def.score * 0.65),
        boostVx: 95,
        launchVy: null
      };
    }

    // 3) 骑长条奶蛙（最多 1 乘客：milk_fish 或 archaeopteryx）
    if (curMount === 'long_naiwa') {
      if (incoming === 'yellow_atv') {
        var nextAtvPass = ['long_naiwa'];
        for (var i = 0; i < player.passengers.length && nextAtvPass.length < MOUNT_DEFS.yellow_atv.maxPassengers; i++) {
          var pt = normalizeMountType(player.passengers[i]);
          if (pt && MOUNT_DEFS.yellow_atv.allowedPassengers.indexOf(pt) !== -1 && nextAtvPass.indexOf(pt) === -1) {
            nextAtvPass.push(pt);
          }
        }
        player.mount = 'yellow_atv';
        player.passengers = nextAtvPass;
        player.longNaiwaProne = false;
        return {
          action: 'upgrade_stack',
          mountType: 'yellow_atv',
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: nextAtvPass.length >= 2 ? '越野车整队登车!' : '长条奶蛙上越野车!',
          score: def.score + 80 + nextAtvPass.length * 30,
          boostVx: def.boostVx + 60,
          launchVy: null
        };
      }

      if ((incoming === 'milk_fish' || incoming === 'archaeopteryx') && canAcceptPassenger('long_naiwa', incoming, player.passengers)) {
        var wasProne = !!player.longNaiwaProne;
        player.passengers.push(incoming);
        // 原本处于趴冲态时顺带恢复站姿并保留高速加成
        if (wasProne) {
          player.longNaiwaProne = false;
        }
        return {
          action: 'stack',
          mountType: incoming,
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: wasProne ? ('长条奶蛙起身叠乘' + def.name + '!') : ('长条奶蛙叠乘' + def.name + '!'),
          score: def.score + (wasProne ? 75 : 55),
          boostVx: def.boostVx + (wasProne ? 75 : 35),
          launchVy: incoming === 'archaeopteryx' ? -150 : null
        };
      }

      // 趴姿遇同类长条奶蛙时顺便恢复站姿+顺风加速
      if (incoming === 'long_naiwa' && player.longNaiwaProne) {
        player.longNaiwaProne = false;
        return {
          action: 'draft_boost',
          mountType: incoming,
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: '长条奶蛙满血起身冲刺!',
          score: Math.round(def.score * 0.8),
          boostVx: 115,
          launchVy: null
        };
      }

      return {
        action: 'draft_boost',
        mountType: incoming,
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: def.name + ' 顺风助推!',
        score: Math.round(def.score * 0.65),
        boostVx: 95,
        launchVy: incoming === 'archaeopteryx' ? -160 : null
      };
    }

    // 4) 骑始祖鸟
    if (curMount === 'archaeopteryx') {
      if (incoming === 'long_naiwa') {
        player.mount = 'long_naiwa';
        player.passengers = ['archaeopteryx'];
        player.longNaiwaProne = false;
        return {
          action: 'upgrade_stack',
          mountType: 'long_naiwa',
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: '长条奶蛙抓起始祖鸟!',
          score: def.score + 65,
          boostVx: def.boostVx + 45,
          launchVy: null
        };
      }
      if (incoming === 'yellow_atv') {
        player.mount = 'yellow_atv';
        player.passengers = ['archaeopteryx'];
        player.longNaiwaProne = false;
        return {
          action: 'upgrade_stack',
          mountType: 'yellow_atv',
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: '越野车带飞始祖鸟!',
          score: def.score + 85,
          boostVx: def.boostVx + 55,
          launchVy: null
        };
      }
      return {
        action: 'draft_boost',
        mountType: incoming,
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: def.name + ' 顺风拉升!',
        score: Math.round(def.score * 0.65),
        boostVx: 95,
        launchVy: incoming === 'archaeopteryx' ? -220 : null
      };
    }

    // 5) 骑奶黄越野车（最多 3 客：milk_fish / long_naiwa / archaeopteryx，同类不重复叠加）
    if (curMount === 'yellow_atv') {
      if (canAcceptPassenger('yellow_atv', incoming, player.passengers)) {
        player.passengers.push(incoming);
        var fullNow = player.passengers.length >= MOUNT_DEFS.yellow_atv.maxPassengers;
        return {
          action: 'stack',
          mountType: incoming,
          mount: player.mount,
          passengers: player.passengers.slice(),
          text: fullNow ? '越野车全员叠罗汉满载!' : ('越野车搭上' + def.name + ' (' + player.passengers.length + '/3)!'),
          score: def.score + (fullNow ? 150 : 60),
          boostVx: def.boostVx + (fullNow ? 90 : 40),
          launchVy: null
        };
      }
      return {
        action: 'draft_boost',
        mountType: incoming,
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: def.name + ' 顺风助推!',
        score: Math.round(def.score * 0.75),
        boostVx: 105,
        launchVy: null
      };
    }

    return {
      action: 'draft_boost',
      mountType: incoming,
      mount: player.mount,
      passengers: player.passengers.slice(),
      text: def.name + ' 顺风助推!',
      score: Math.round(def.score * 0.65),
      boostVx: 90,
      launchVy: null
    };
  }

  /**
   * 兼容旧外部调用：单次护盾剥离接口
   */
  function absorbObstacleHit(player, manager, worldX, worldY) {
    var dmg = damageMountOrTumbleSafe(player, 'rock', null);
    if (dmg.absorbed && dmg.lostType && manager && typeof manager.spawnEjectedMount === 'function') {
      manager.spawnEjectedMount(dmg.lostType, worldX, worldY);
    }
    var remaining = (player && player.mount ? 1 : 0) + (player && Array.isArray(player.passengers) ? player.passengers.length : 0);
    var lostDef = dmg.lostType ? MOUNT_DEFS[dmg.lostType] : null;
    return {
      absorbed: dmg.absorbed,
      becameProne: dmg.becameProne,
      lostType: dmg.lostType,
      wasPassenger: dmg.wasPassenger,
      tumbled: dmg.tumbled,
      remainingStack: remaining,
      text: dmg.becameProne
        ? '长条奶蛙趴地狂飙!'
        : (lostDef ? (lostDef.name + '挡下撞击!') : '')
    };
  }

  // --------------------------------------------------------------------------
  // 4. 固定对象池粒子系统 (ParticlePool — 零 GC 分配)
  // --------------------------------------------------------------------------
  function ParticlePool(maxCount) {
    this.maxCount = maxCount || CONST.MAX_PARTICLES;
    this.items = new Array(this.maxCount);
    this.cursor = 0;
    this.activeCount = 0;
    for (var i = 0; i < this.maxCount; i++) {
      this.items[i] = {
        active: false,
        kind: 'grass',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        sizeEnd: 2,
        rot: 0,
        vrot: 0,
        life: 0,
        maxLife: 0.6,
        gravity: 420,
        drag: 0.98,
        color: '#63d45c',
        color2: '#fff4a3',
        alpha: 1
      };
    }
  }

  ParticlePool.prototype.reset = function () {
    for (var i = 0; i < this.maxCount; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
    this.activeCount = 0;
  };

  ParticlePool.prototype.spawn = function (cfg) {
    var p = null;
    for (var n = 0; n < this.maxCount; n++) {
      var idx = (this.cursor + n) % this.maxCount;
      if (!this.items[idx].active) {
        p = this.items[idx];
        this.cursor = (idx + 1) % this.maxCount;
        break;
      }
    }
    if (!p) {
      p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxCount;
    }

    p.active = true;
    p.kind = cfg.kind || 'grass';
    p.x = cfg.x || 0;
    p.y = cfg.y || 0;
    p.vx = cfg.vx || 0;
    p.vy = cfg.vy || 0;
    p.size = cfg.size || 6;
    p.sizeEnd = typeof cfg.sizeEnd === 'number' ? cfg.sizeEnd : p.size * 0.35;
    p.rot = cfg.rot || 0;
    p.vrot = cfg.vrot || 0;
    p.life = 0;
    p.maxLife = cfg.maxLife || 0.55;
    p.gravity = typeof cfg.gravity === 'number' ? cfg.gravity : 480;
    p.drag = typeof cfg.drag === 'number' ? cfg.drag : 0.985;
    p.color = cfg.color || '#6cd458';
    p.color2 = cfg.color2 || '#ffffff';
    p.alpha = typeof cfg.alpha === 'number' ? cfg.alpha : 1;
    return p;
  };

  ParticlePool.prototype.update = function (dt, cullLeftX) {
    var active = 0;
    var dragPow = Math.pow(0.98, dt * 60);
    for (var i = 0; i < this.maxCount; i++) {
      var p = this.items[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife || (typeof cullLeftX === 'number' && p.x < cullLeftX)) {
        p.active = false;
        continue;
      }
      var d = p.drag === 0.98 ? dragPow : Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy = p.vy * d + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      active++;
    }
    this.activeCount = active;
  };

  var GRASS_PAL_0 = ['#5bc25b', '#78c264', '#3da148', '#b9e882'];
  var GRASS_PAL_1 = ['#f4a825', '#e57c23', '#ffd166', '#c26f27'];
  var GRASS_PAL_2 = ['#b8834d', '#9c6e46', '#d9a45b', '#734932'];
  var MUD_PAL = ['#6d4428', '#52301a', '#8c5a36', '#422512'];
  var WOOD_PAL = ['#ffd43b', '#f4c542', '#ffe680', '#d98a1c', '#b85c28'];
  var COIN_PAL = ['#fff9db', '#ffd43b', '#fcc419', '#ffffff'];
  var COIN_ARC_PAL = ['#fff9db', '#ffe066', '#ff922b', '#ffffff'];
  var FLAME_PAL = ['#ff5a1f', '#ff922b', '#ffd43b', '#fff3bf'];
  var ROCK_PAL = ['#868e96', '#adb5bd', '#5c646c', '#ced4da', '#6e6259'];

  // 复用临时配置对象，保持零 GC 粒子发射
  var _pCfg = {
    kind: 'grass', x: 0, y: 0, vx: 0, vy: 0, size: 6, sizeEnd: 2,
    rot: 0, vrot: 0, maxLife: 0.5, gravity: 480, drag: 0.98,
    color: '#ffffff', color2: '#ffffff', alpha: 1
  };

  ParticlePool.prototype.emitGrassSpray = function (x, y, count, biomeIndex) {
    var palette = biomeIndex === 1 ? GRASS_PAL_1 : (biomeIndex === 2 ? GRASS_PAL_2 : GRASS_PAL_0);
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      _pCfg.kind = 'grass';
      _pCfg.x = x + randRange(-14, 14);
      _pCfg.y = y + randRange(-5, 4);
      _pCfg.vx = randRange(-175, -25);
      _pCfg.vy = randRange(-215, -55);
      _pCfg.size = randRange(6, 12);
      _pCfg.sizeEnd = 3;
      _pCfg.rot = randRange(0, Math.PI * 2);
      _pCfg.vrot = randRange(-11, 11);
      _pCfg.maxLife = randRange(0.32, 0.65);
      _pCfg.gravity = 560;
      _pCfg.drag = 0.97;
      _pCfg.color = pick(palette);
      _pCfg.color2 = '#f4ffca';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  ParticlePool.prototype.emitMudSplash = function (x, y, count, vxBias) {
    var n = count || 8;
    var bias = vxBias || 0;
    for (var i = 0; i < n; i++) {
      _pCfg.kind = 'mud';
      _pCfg.x = x + randRange(-18, 18);
      _pCfg.y = y + randRange(-10, 8);
      _pCfg.vx = bias + randRange(-120, 140);
      _pCfg.vy = randRange(-275, -70);
      _pCfg.size = randRange(5, 13);
      _pCfg.sizeEnd = 2.5;
      _pCfg.rot = randRange(0, Math.PI * 2);
      _pCfg.vrot = randRange(-7, 7);
      _pCfg.maxLife = randRange(0.38, 0.78);
      _pCfg.gravity = 680;
      _pCfg.drag = 0.98;
      _pCfg.color = pick(MUD_PAL);
      _pCfg.color2 = '#a6744c';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  ParticlePool.prototype.emitWoodShatter = function (x, y, count, isCabin) {
    var n = count || (isCabin ? 28 : 12);
    var spread = isCabin ? 48 : 18;
    for (var i = 0; i < n; i++) {
      _pCfg.kind = 'wood';
      _pCfg.x = x + randRange(-spread, spread);
      _pCfg.y = y + randRange(-spread, spread * 0.5);
      _pCfg.vx = randRange(-110, 350);
      _pCfg.vy = randRange(isCabin ? -440 : -320, -90);
      _pCfg.size = randRange(isCabin ? 12 : 8, isCabin ? 24 : 15);
      _pCfg.sizeEnd = isCabin ? 10 : 6;
      _pCfg.rot = randRange(0, Math.PI * 2);
      _pCfg.vrot = randRange(-14, 14);
      _pCfg.maxLife = randRange(0.55, 1.05);
      _pCfg.gravity = 640;
      _pCfg.drag = 0.985;
      _pCfg.color = pick(WOOD_PAL);
      _pCfg.color2 = '#fff3bf';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  ParticlePool.prototype.emitCoinSparkle = function (x, y, count, isArcComplete) {
    var palette = isArcComplete ? COIN_ARC_PAL : COIN_PAL;
    var n = count || (isArcComplete ? 22 : 8);
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + randRange(-0.25, 0.25);
      var spd = isArcComplete ? randRange(115, 295) : randRange(55, 165);
      _pCfg.kind = 'sparkle';
      _pCfg.x = x + randRange(-6, 6);
      _pCfg.y = y + randRange(-6, 6);
      _pCfg.vx = Math.cos(a) * spd;
      _pCfg.vy = Math.sin(a) * spd - (isArcComplete ? 60 : 25);
      _pCfg.size = randRange(isArcComplete ? 9 : 6, isArcComplete ? 16 : 11);
      _pCfg.sizeEnd = 1;
      _pCfg.rot = randRange(0, Math.PI);
      _pCfg.vrot = randRange(-6, 6);
      _pCfg.maxLife = randRange(0.28, isArcComplete ? 0.65 : 0.45);
      _pCfg.gravity = 110;
      _pCfg.drag = 0.93;
      _pCfg.color = pick(palette);
      _pCfg.color2 = '#ffffff';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  ParticlePool.prototype.emitFlameTrail = function (x, y, vx, vy, count) {
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      _pCfg.kind = 'flame';
      _pCfg.x = x + randRange(-12, 6);
      _pCfg.y = y + randRange(-10, 10);
      _pCfg.vx = (vx || -120) * 0.22 + randRange(-95, -20);
      _pCfg.vy = (vy || 0) * 0.12 + randRange(-65, 35);
      _pCfg.size = randRange(10, 20);
      _pCfg.sizeEnd = 2;
      _pCfg.rot = randRange(0, Math.PI * 2);
      _pCfg.vrot = randRange(-5, 5);
      _pCfg.maxLife = randRange(0.18, 0.36);
      _pCfg.gravity = -110;
      _pCfg.drag = 0.95;
      _pCfg.color = pick(FLAME_PAL);
      _pCfg.color2 = '#fff9db';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  ParticlePool.prototype.emitRockShatter = function (x, y, count) {
    var n = count || 14;
    for (var i = 0; i < n; i++) {
      _pCfg.kind = 'rock';
      _pCfg.x = x + randRange(-16, 16);
      _pCfg.y = y + randRange(-16, 8);
      _pCfg.vx = randRange(-90, 320);
      _pCfg.vy = randRange(-380, -100);
      _pCfg.size = randRange(7, 15);
      _pCfg.sizeEnd = 4;
      _pCfg.rot = randRange(0, Math.PI * 2);
      _pCfg.vrot = randRange(-13, 13);
      _pCfg.maxLife = randRange(0.45, 0.88);
      _pCfg.gravity = 720;
      _pCfg.drag = 0.985;
      _pCfg.color = pick(ROCK_PAL);
      _pCfg.color2 = '#e9ecef';
      _pCfg.alpha = 1;
      this.spawn(_pCfg);
    }
  };

  // --------------------------------------------------------------------------
  // 5. 实体流与坐骑管理器 (EntityManager)
  // --------------------------------------------------------------------------
  function EntityManager(opts) {
    opts = opts || {};
    this.spawnAhead = opts.spawnAhead || CONST.SPAWN_AHEAD;
    this.recycleBehind = opts.recycleBehind || CONST.RECYCLE_BEHIND;
    this.autoApplyPhysics = opts.autoApplyPhysics !== false;

    this.props = [];
    this.mounts = [];
    // 保留空数组兼容外部渲染器对 entities.cliffs 的只读访问（已彻底移除断崖生成）
    this.cliffs = [];
    this.beans = [];
    this.ejectedMounts = [];
    this.easterFrogs = [];
    this.floatingTexts = [];
    this.particles = new ParticlePool(opts.maxParticles || CONST.MAX_PARTICLES);

    this._arcTracker = {};
    this._processedFeatures = {};
    this._nextId = 1;
    this._nextArcId = 1;

    this._openingBeansSpawned = false;
    this._earlyMountTargetX = metersToWorldX(110);
    this._earlyMountSpawned = false;

    this._propCursorX = metersToWorldX(CONST.SAFE_START_END_M + 6);
    this._mountCursorX = this._earlyMountTargetX + CONST.MOUNT_GAP_MIN_PX;
    this._airMountCursorX = metersToWorldX(CONST.ARCH_UNLOCK_M + 10);
    this._cabinCursorX = metersToWorldX(240);
    this._beanCursorX = metersToWorldX(85);
    this._featureScanX = getCabinStartX() + 180;

    this._particleAccum = 0;
    this._mudParticleAccum = 0;
    this._physEventsScratch = [];
  }

  EntityManager.prototype.reset = function (startX) {
    var sx = typeof startX === 'number' ? startX : getCabinStartX();
    this.props.length = 0;
    this.mounts.length = 0;
    this.cliffs.length = 0;
    this.beans.length = 0;
    this.ejectedMounts.length = 0;
    this.easterFrogs.length = 0;
    this.floatingTexts.length = 0;
    this.particles.reset();

    this._arcTracker = {};
    this._processedFeatures = {};
    this._nextId = 1;
    this._nextArcId = 1;

    this._openingBeansSpawned = false;

    // 开局 90m ~ 130m 必刷首只奶鱼，让玩家很快尝到坐骑甜头
    this._earlyMountTargetX = metersToWorldX(randRange(CONST.EARLY_MOUNT_MIN_M, CONST.EARLY_MOUNT_MAX_M));
    this._earlyMountSpawned = false;

    // 0 ~ 70m 安全无障碍
    var safeEndX = metersToWorldX(CONST.SAFE_START_END_M);
    this._propCursorX = Math.max(sx + 260, safeEndX + randRange(70, 140));

    // 地面坐骑与高空始祖鸟完全独立游标
    this._mountCursorX = this._earlyMountTargetX + this._getGroundMountGapPx(0);
    this._airMountCursorX = metersToWorldX(CONST.ARCH_UNLOCK_M + randRange(5, 35));

    // 木屋：首座约 220m ~ 300m，随后每 220m ~ 340m 定期刷新
    this._cabinCursorX = Math.max(sx + 1800, metersToWorldX(randRange(CONST.CABIN_GAP_MIN_M, 300)));
    this._beanCursorX = Math.max(sx + 320, metersToWorldX(82));
    this._featureScanX = Math.max(getCabinStartX() + 140, sx - 100);

    this._particleAccum = 0;
    this._mudParticleAccum = 0;
  };

  EntityManager.prototype._getGroundMountGapPx = function (difficulty) {
    var ppm = getPixelsPerMeter();
    var minPx = Math.max(CONST.MOUNT_GAP_MIN_PX, CONST.MOUNT_GAP_MIN_M * ppm);
    var maxPx = Math.max(CONST.MOUNT_GAP_MAX_PX, CONST.MOUNT_GAP_MAX_M * ppm);
    var d = clamp(difficulty || 0, 0, 1);
    // 随距离微调间隔（长距离略紧凑以保持叠罗汉爽感）
    var adjMin = Math.max(1980, minPx - d * 180);
    var adjMax = Math.max(adjMin + 600, maxPx - d * 320);
    return randRange(adjMin, adjMax);
  };

  EntityManager.prototype.addFloatingText = function (text, x, y, opts) {
    opts = opts || {};
    if (this.floatingTexts.length >= CONST.MAX_FLOATING_TEXTS) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      id: this._nextId++,
      text: String(text || ''),
      x: x,
      y: y,
      vx: opts.vx || 0,
      vy: typeof opts.vy === 'number' ? opts.vy : -78,
      life: 0,
      maxLife: opts.maxLife || 1.15,
      color: opts.color || '#ffe066',
      strokeColor: opts.strokeColor || '#4a2500',
      scale: opts.scale || 1.0,
      isTrick: !!opts.isTrick,
      screenSpace: !!opts.screenSpace
    });
  };

  EntityManager.prototype.spawnEjectedMount = function (mountType, x, y) {
    var mType = normalizeMountType(mountType) || 'milk_fish';
    if (this.ejectedMounts.length >= CONST.MAX_EJECTED_MOUNTS) {
      this.ejectedMounts.shift();
    }
    this.ejectedMounts.push({
      id: this._nextId++,
      type: mType,
      x: x,
      y: y - 12,
      vx: randRange(-145, -55),
      vy: randRange(-330, -215),
      rot: 0,
      vrot: randRange(-8.5, -4),
      life: 0,
      maxLife: 1.45,
      phase: 0
    });
  };

  EntityManager.prototype.spawnEasterFrog = function (x, y, fromCabin) {
    this.easterFrogs.push({
      id: this._nextId++,
      x: x,
      y: y,
      baseY: y,
      vx: fromCabin ? randRange(50, 120) : 0,
      vy: fromCabin ? -260 : 0,
      hatStyle: randInt(0, 2),
      cheering: !!fromCabin,
      collected: !!fromCabin,
      phase: randRange(0, Math.PI * 2),
      life: 0,
      maxLife: fromCabin ? 2.4 : 999
    });
  };

  EntityManager.prototype.spawnBeanArc = function (terrain, startX, count, spanX, arcHeight, baseLift) {
    var n = clamp(count || 7, 4, 12);
    var span = spanX || (n * 44);
    var lift = typeof baseLift === 'number' ? baseLift : 34;
    var height = typeof arcHeight === 'number' ? arcHeight : 110;
    var arcId = this._nextArcId++;

    this._arcTracker[arcId] = {
      id: arcId,
      total: n,
      collected: 0,
      completed: false
    };

    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0.5 : i / (n - 1);
      var bx = startX + t * span;
      var g = sampleTerrain(terrain, bx);
      var parabola = 4 * t * (1 - t);
      var by = g.y - lift - parabola * height;
      this.beans.push({
        id: this._nextId++,
        arcId: arcId,
        arcIndex: i,
        arcTotal: n,
        x: bx,
        y: by,
        baseY: by,
        radius: 17,
        collected: false,
        phase: i * 0.45
      });
    }
    return arcId;
  };

  /**
   * 凸丘起跳点后方：沿真实起跳抛物线摆放 6~9 颗金色奶珠
   */
  EntityManager.prototype.spawnParabolicBeanArc = function (terrain, peakX, launchAngle, dropHeight, count) {
    var n = clamp(count || randInt(6, 9), 6, 9);
    var arcId = this._nextArcId++;
    this._arcTracker[arcId] = {
      id: arcId,
      total: n,
      collected: 0,
      completed: false
    };

    var gPeak = sampleTerrain(terrain, peakX);
    var ang = typeof launchAngle === 'number' && isFinite(launchAngle) ? launchAngle : gPeak.angle;
    var vx0 = 450;
    // 结合地形起跳角与自然腾空抛射初速
    var vy0 = clamp(-355 - Math.max(0, (dropHeight || 30) * 0.6) + Math.sin(ang) * 90, -470, -290);
    var gravity = 1220;
    var dtStep = 0.088;
    var startX = peakX + 16;
    var startY = gPeak.y - 34;

    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) * dtStep;
      var bx = startX + vx0 * t;
      var rawY = startY + vy0 * t + 0.5 * gravity * t * t;
      var gHere = sampleTerrain(terrain, bx);
      var by = Math.min(rawY, gHere.y - CONST.GROUND_BEAN_LIFT);
      this.beans.push({
        id: this._nextId++,
        arcId: arcId,
        arcIndex: i,
        arcTotal: n,
        x: bx,
        y: by,
        baseY: by,
        radius: 17,
        collected: false,
        phase: i * 0.45
      });
    }
    return arcId;
  };

  /**
   * 凹谷 / 大陡坡：沿贴地 32px 轨迹摆放 5~8 颗贴地导流奶珠
   */
  EntityManager.prototype.spawnGroundBeanLine = function (terrain, startX, endX, count, liftPx) {
    var n = clamp(count || randInt(5, 8), 5, 8);
    var lift = typeof liftPx === 'number' ? liftPx : CONST.GROUND_BEAN_LIFT;
    var span = Math.max((n - 1) * 42, (typeof endX === 'number' ? (endX - startX) : 0));
    span = clamp(span, (n - 1) * 40, (n - 1) * 58);

    var arcId = this._nextArcId++;
    this._arcTracker[arcId] = {
      id: arcId,
      total: n,
      collected: 0,
      completed: false
    };

    for (var i = 0; i < n; i++) {
      var t = n === 1 ? 0.5 : i / (n - 1);
      var bx = startX + t * span;
      var g = sampleTerrain(terrain, bx);
      var by = g.y - lift;
      this.beans.push({
        id: this._nextId++,
        arcId: arcId,
        arcIndex: i,
        arcTotal: n,
        x: bx,
        y: by,
        baseY: by,
        radius: 17,
        collected: false,
        phase: i * 0.42
      });
    }
    return arcId;
  };

  // --- 空间邻近查询与活跃野生坐骑计数 ---
  EntityManager.prototype._countActiveWildMounts = function (recycleLeftX) {
    var count = 0;
    for (var i = 0; i < this.mounts.length; i++) {
      var mt = this.mounts[i];
      if (!mt.collected && (typeof recycleLeftX !== 'number' || mt.x >= recycleLeftX)) {
        count++;
      }
    }
    return count;
  };

  EntityManager.prototype._hasNearbySign = function (x, minDist) {
    for (var i = this.props.length - 1; i >= 0; i--) {
      if (this.props[i].type === 'yellow_sign' && Math.abs(this.props[i].x - x) < minDist) {
        return true;
      }
    }
    return false;
  };

  EntityManager.prototype._hasNearbyProp = function (x, minDist) {
    for (var i = this.props.length - 1; i >= 0; i--) {
      var p = this.props[i];
      if (p.type === 'yellow_sign') continue;
      if (Math.abs(p.x - x) < minDist) return true;
    }
    return false;
  };

  EntityManager.prototype._hasNearbyBeans = function (x, minDist) {
    for (var i = this.beans.length - 1; i >= 0; i--) {
      if (!this.beans[i].collected && Math.abs(this.beans[i].x - x) < minDist) {
        return true;
      }
    }
    return false;
  };

  EntityManager.prototype._spawnWarningSign = function (terrain, signX, signKind) {
    var safeEndX = metersToWorldX(CONST.SAFE_START_END_M - 15);
    if (signX < safeEndX) return false;
    if (this._hasNearbySign(signX, 160)) return false;
    var sg = sampleTerrain(terrain, signX);
    this.props.push({
      id: this._nextId++,
      type: 'yellow_sign',
      signKind: signKind || 'hazard',
      x: signX,
      y: sg.y,
      angle: sg.angle,
      width: PROP_DEFS.yellow_sign.width,
      height: PROP_DEFS.yellow_sign.height,
      radius: PROP_DEFS.yellow_sign.radius,
      scale: 1.0,
      smashed: false,
      triggered: false,
      smashTime: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      phase: 0,
      variant: signKind === 'crest' ? 1 : 0
    });
    return true;
  };

  // --- 地形特征获取（优先 terrain.getUpcomingFeatures，缺失时按固定步长优雅降级采样） ---
  EntityManager.prototype._getUpcomingFeatures = function (terrain, fromX, toX) {
    if (terrain && typeof terrain.getUpcomingFeatures === 'function') {
      var feats = terrain.getUpcomingFeatures(fromX, toX);
      if (Array.isArray(feats)) {
        return feats;
      }
    }
    // 优雅降级：按固定 120px 步长采样合成地形特征
    var step = 120;
    var start = Math.floor(fromX / step) * step;
    var result = [];
    var lastFeatX = -1e9;
    for (var x = start; x <= toX; x += step) {
      if (x - lastFeatX < 420) continue;
      var sPrev = sampleTerrain(terrain, x - 90);
      var sCur = sampleTerrain(terrain, x);
      var sNext = sampleTerrain(terrain, x + 90);
      var sDrop = sampleTerrain(terrain, x + 180);
      var curv = sNext.slope - sPrev.slope;
      var dropH = Math.max(0, sDrop.y - sCur.y);
      var kind = null;
      if (curv > 0.032) {
        kind = 'crest';
      } else if (curv < -0.032) {
        kind = 'valley';
      } else if (sCur.slope >= 0.31) {
        kind = 'steep';
      } else if (sCur.slope <= 0.27) {
        kind = 'gentle';
      }
      if (kind) {
        result.push({
          id: 'fb_' + kind + '_' + Math.round(x / step),
          kind: kind,
          startX: x - 110,
          peakX: x,
          endX: x + 210,
          launchAngle: sCur.angle,
          dropHeight: dropH
        });
        lastFeatX = x;
      }
    }
    return result;
  };

  EntityManager.prototype._spawnArchaeopteryxAt = function (terrain, x, altOverride) {
    var g = sampleTerrain(terrain, x);
    var alt = typeof altOverride === 'number'
      ? clamp(altOverride, CONST.AIR_MOUNT_ALT_MIN, CONST.AIR_MOUNT_ALT_MAX)
      : randRange(CONST.AIR_MOUNT_ALT_MIN, CONST.AIR_MOUNT_ALT_MAX);
    var def = MOUNT_DEFS.archaeopteryx;
    this.mounts.push({
      id: this._nextId++,
      type: 'archaeopteryx',
      mode: 'soaring',
      x: x,
      y: g.y - alt,
      baseAltitude: alt,
      angle: 0,
      vx: def.moveSpeed * randRange(0.9, 1.12),
      vy: 0,
      radius: def.radius,
      width: def.width,
      height: def.height,
      collected: false,
      phase: randRange(0, Math.PI * 2)
    });
  };

  /**
   * 遍历前方地形特征：
   * - crest：后方抛物线奶珠 + 提前 240px 警示牌 + 320m+ 高空始祖鸟巡航
   * - valley / steep：贴地 32px 导流奶珠 + 320m+ 高空始祖鸟巡航
   * - gentle / valley：优先对齐刷新偏黄森林木屋
   */
  EntityManager.prototype._processTerrainFeatures = function (terrain, fromX, toX, recycleLeftX) {
    var features = this._getUpcomingFeatures(terrain, fromX, toX);
    var minStartX = getCabinStartX() + 260;

    // 清理已远离左侧的已处理记录
    for (var k in this._processedFeatures) {
      if (Object.prototype.hasOwnProperty.call(this._processedFeatures, k)) {
        if (this._processedFeatures[k] < recycleLeftX - 320) {
          delete this._processedFeatures[k];
        }
      }
    }

    for (var i = 0; i < features.length; i++) {
      var feat = features[i];
      if (!feat || !feat.kind) continue;
      var peakX = typeof feat.peakX === 'number'
        ? feat.peakX
        : ((typeof feat.startX === 'number' && typeof feat.endX === 'number')
          ? (feat.startX + feat.endX) * 0.5
          : (feat.startX || 0));
      var endX = typeof feat.endX === 'number' ? feat.endX : (peakX + 240);
      var startX = typeof feat.startX === 'number' ? feat.startX : (peakX - 100);
      if (peakX < minStartX) continue;

      var fid = (feat.id !== undefined && feat.id !== null)
        ? String(feat.id)
        : (feat.kind + '_' + Math.round(peakX));
      if (this._processedFeatures[fid]) continue;
      this._processedFeatures[fid] = endX;

      var distM = worldXToMeters(peakX);

      if (feat.kind === 'crest') {
        // 1) 凸丘起跳点后方沿真实起跳抛物线摆放 6~9 颗金色奶珠
        if (!this._hasNearbyBeans(peakX + 100, 170)) {
          this.spawnParabolicBeanArc(terrain, peakX, feat.launchAngle, feat.dropHeight, randInt(6, 9));
        }

        // 2) 大陡坡起跳凸丘前 240px 布置偏黄警示牌
        if (distM >= CONST.SAFE_START_END_M && ((feat.dropHeight || 0) >= 26 || Math.abs(feat.launchAngle || 0) >= 0.08)) {
          this._spawnWarningSign(terrain, peakX - CONST.SIGN_LEAD_PX, 'crest');
        }

        // 3) 320m+ 高空始祖鸟独立巡航（凸丘上方 150~250px，不阻塞地面坐骑）
        if (
          distM >= CONST.ARCH_UNLOCK_M &&
          peakX >= this._airMountCursorX &&
          this._countActiveWildMounts(recycleLeftX) < CONST.MAX_ACTIVE_WILD_MOUNTS
        ) {
          this._spawnArchaeopteryxAt(terrain, peakX + 110);
          this._airMountCursorX = peakX + randRange(CONST.AIR_MOUNT_GAP_MIN_PX, CONST.AIR_MOUNT_GAP_MAX_PX);
        }
      } else if (feat.kind === 'valley' || feat.kind === 'steep') {
        // 1) 凹谷/大陡坡沿贴地 32px 轨迹摆放 5~8 颗贴地导流奶珠
        if (!this._hasNearbyBeans(startX + 90, 170)) {
          this.spawnGroundBeanLine(terrain, startX + 24, endX - 16, randInt(5, 8), CONST.GROUND_BEAN_LIFT);
        }

        // 2) 凹谷上方同样支持 320m+ 高空始祖鸟巡航（150~250px）
        if (
          feat.kind === 'valley' &&
          distM >= CONST.ARCH_UNLOCK_M &&
          peakX >= this._airMountCursorX &&
          this._countActiveWildMounts(recycleLeftX) < CONST.MAX_ACTIVE_WILD_MOUNTS
        ) {
          this._spawnArchaeopteryxAt(terrain, peakX + 40);
          this._airMountCursorX = peakX + randRange(CONST.AIR_MOUNT_GAP_MIN_PX, CONST.AIR_MOUNT_GAP_MAX_PX);
        }
      }

      // 偏黄森林木屋优先吸附到平缓/凹谷段
      if ((feat.kind === 'gentle' || feat.kind === 'valley') && peakX >= this._cabinCursorX - 160 && peakX <= this._cabinCursorX + 420) {
        if (!this._hasNearbyProp(peakX, 220)) {
          this._spawnCabinAt(terrain, peakX);
        }
      }
    }
  };

  EntityManager.prototype._spawnCabinAt = function (terrain, x) {
    var g = sampleTerrain(terrain, x);
    var hasEasterFrog = Math.random() < 0.55;
    var frogSide = Math.random() < 0.5 ? 'porch' : 'inside';
    var cabin = {
      id: this._nextId++,
      type: 'cabin',
      x: x,
      y: g.y,
      angle: g.angle,
      width: PROP_DEFS.cabin.width,
      height: PROP_DEFS.cabin.height,
      radius: PROP_DEFS.cabin.radius,
      roofLeftOffset: CONST.CABIN_ROOF_LEFT_OFFSET,
      roofRightOffset: CONST.CABIN_ROOF_RIGHT_OFFSET,
      roofRiding: false,
      roofLaunched: false,
      smashed: false,
      smashTime: 0,
      hasEasterFrog: hasEasterFrog,
      easterFrogReleased: false,
      frogSide: frogSide,
      phase: randRange(0, Math.PI * 2)
    };
    this.props.push(cabin);

    // 木屋顶上方挂一串高空奶珠诱导踩斜屋顶起飞！
    this.spawnBeanArc(terrain, x - 18, randInt(5, 7), 270, 128, 92);

    var ppm = getPixelsPerMeter();
    var gapPx = randRange(CONST.CABIN_GAP_MIN_M * ppm, CONST.CABIN_GAP_MAX_M * ppm);
    this._cabinCursorX = x + gapPx;
  };

  EntityManager.prototype._spawnNextCabin = function (terrain) {
    var x = this._cabinCursorX;
    if (this._hasNearbyProp(x, 180)) {
      this._cabinCursorX += 200;
      return;
    }
    this._spawnCabinAt(terrain, x);
  };

  /**
   * 开局 0~70m 引导奶豆 + 90m~130m 必刷首只奶鱼
   */
  EntityManager.prototype._spawnOpeningElements = function (terrain, recycleLeftX, spawnLimitX) {
    if (!this._openingBeansSpawned) {
      var introBeanStartX = metersToWorldX(18);
      if (introBeanStartX <= spawnLimitX && introBeanStartX >= recycleLeftX) {
        this._openingBeansSpawned = true;
        this.spawnGroundBeanLine(terrain, introBeanStartX, metersToWorldX(48), 7, CONST.GROUND_BEAN_LIFT);
      } else if (introBeanStartX < recycleLeftX) {
        this._openingBeansSpawned = true;
      }
    }

    if (!this._earlyMountSpawned && this._earlyMountTargetX <= spawnLimitX) {
      this._earlyMountSpawned = true;
      if (
        this._earlyMountTargetX >= recycleLeftX &&
        this._countActiveWildMounts(recycleLeftX) < CONST.MAX_ACTIVE_WILD_MOUNTS
      ) {
        var mx = this._earlyMountTargetX;
        var mg = sampleTerrain(terrain, mx);
        var mDef = MOUNT_DEFS.milk_fish;
        this.mounts.push({
          id: this._nextId++,
          type: 'milk_fish',
          mode: 'running',
          x: mx,
          y: mg.y,
          angle: mg.angle,
          vx: mDef.moveSpeed * 0.65,
          vy: 0,
          radius: mDef.radius,
          width: mDef.width,
          height: mDef.height,
          collected: false,
          phase: 0,
          isEarlyGuaranteed: true
        });
      }
    }
  };

  /**
   * 障碍/跳台/木箱生成（0~70m 安全无障碍；大巨石前 240px 放警示牌）
   */
  EntityManager.prototype._spawnNextProp = function (terrain, difficulty) {
    var safeEndX = metersToWorldX(CONST.SAFE_START_END_M);
    if (this._propCursorX < safeEndX) {
      this._propCursorX = safeEndX + randRange(40, 110);
    }
    var x = this._propCursorX;

    // 避开木屋及过近障碍
    if (this._hasNearbyProp(x, 165)) {
      this._propCursorX += 140;
      return;
    }

    var distM = worldXToMeters(x);
    var isEarlyZone = distM < CONST.EARLY_OBSTACLE_ZONE_END_M;
    var g = sampleTerrain(terrain, x);
    var r = Math.random();
    var propType = 'rock';

    if (isEarlyZone) {
      if (r < 0.44) propType = 'rock';
      else if (r < 0.74) propType = 'stump';
      else if (r < 0.88) propType = 'milk_snail';
      else propType = 'ramp';
    } else if (r < 0.44 + difficulty * 0.06) {
      propType = 'rock';
    } else if (r < 0.74) {
      propType = 'stump';
    } else if (r < 0.88) {
      propType = 'milk_snail';
    } else {
      propType = 'ramp';
    }

    var def = PROP_DEFS[propType];
    var isBigRock = false;
    var scale = 1.0;

    if (propType === 'rock') {
      var bigChance = distM >= CONST.BIG_ROCK_UNLOCK_M ? (0.26 + difficulty * 0.14) : 0;
      isBigRock = Math.random() < bigChance;
      scale = isBigRock ? randRange(1.34, 1.54) : randRange(0.86, 1.12);
    } else if (propType === 'stump') {
      scale = randRange(0.92, 1.14);
    } else if (propType === 'milk_snail') {
      scale = 1.02;
    }

    var prop = {
      id: this._nextId++,
      type: propType,
      isBigRock: isBigRock,
      x: x,
      y: g.y,
      angle: g.angle,
      width: def.width * scale,
      height: def.height * scale,
      radius: def.radius * scale,
      scale: scale,
      smashed: false,
      triggered: false,
      smashTime: 0,
      vx: propType === 'milk_snail' ? def.moveSpeed : 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      phase: randRange(0, Math.PI * 2),
      variant: propType === 'stump' ? (Math.random() < 0.42 ? 'log' : 'stump') : randInt(0, 2)
    };
    this.props.push(prop);

    // 大石块前 240px 提前放置偏黄警示牌
    if (isBigRock) {
      this._spawnWarningSign(terrain, x - CONST.SIGN_LEAD_PX, 'big_rock');
    }

    var gap = isEarlyZone
      ? randRange(CONST.EARLY_OBSTACLE_GAP_MIN, CONST.EARLY_OBSTACLE_GAP_MAX)
      : randRange(CONST.OBSTACLE_GAP_MIN, CONST.OBSTACLE_GAP_MAX);

    // 跳台/石块引导奶珠或偶发木箱
    if (propType === 'ramp') {
      if (!this._hasNearbyBeans(x + 120, 150)) {
        this.spawnBeanArc(terrain, x + 70, randInt(5, 7), 260, 128, 48);
      }
    } else if ((propType === 'rock' || propType === 'stump') && Math.random() < 0.34 && !this._hasNearbyBeans(x, 160)) {
      this.spawnBeanArc(terrain, x - 88, 5, 176, 94, 42);
    } else if (gap >= 430 && Math.random() < 0.24) {
      var bonusX = x + gap * 0.5;
      if (!this._hasNearbyProp(bonusX, 150)) {
        var bonusType = Math.random() < 0.55 ? 'ramp' : 'crate';
        var bDef = PROP_DEFS[bonusType];
        var bg = sampleTerrain(terrain, bonusX);
        this.props.push({
          id: this._nextId++,
          type: bonusType,
          isBigRock: false,
          x: bonusX,
          y: bg.y,
          angle: bg.angle,
          width: bDef.width,
          height: bDef.height,
          radius: bDef.radius,
          scale: 1.0,
          smashed: false,
          triggered: false,
          smashTime: 0,
          vx: 0,
          vy: 0,
          rot: 0,
          vrot: 0,
          phase: randRange(0, Math.PI * 2),
          variant: randInt(0, 2)
        });
        if (bonusType === 'ramp' && !this._hasNearbyBeans(bonusX + 120, 150)) {
          this.spawnBeanArc(terrain, bonusX + 70, randInt(5, 7), 260, 128, 48);
        }
      }
    }

    this._propCursorX = x + gap;
  };

  /**
   * 按距离解锁权重选择地面坐骑：
   * 0m+ 奶鱼 | 150m+ 长条奶蛙 | 480m+ 奶黄越野车
   */
  EntityManager.prototype._pickGroundMountType = function (distM) {
    if (distM < CONST.LONG_NAIWA_UNLOCK_M) {
      return 'milk_fish';
    }
    var r = Math.random();
    if (distM < CONST.ATV_UNLOCK_M) {
      return r < 0.50 ? 'milk_fish' : 'long_naiwa';
    }
    if (r < 0.32) return 'milk_fish';
    if (r < 0.68) return 'long_naiwa';
    return 'yellow_atv';
  };

  /**
   * 地面坐骑稳定生成流（不因玩家已骑坐骑而暂停！最多同时存在 3 只野生坐骑）
   */
  EntityManager.prototype._spawnNextGroundMount = function (terrain, difficulty, recycleLeftX, spawnLimitX) {
    if (this._countActiveWildMounts(recycleLeftX) >= CONST.MAX_ACTIVE_WILD_MOUNTS) {
      return false;
    }
    var x = this._mountCursorX;
    if (x > spawnLimitX) return false;

    var distM = worldXToMeters(x);
    var mType = this._pickGroundMountType(distM);
    var mode = mType === 'yellow_atv' ? (Math.random() < 0.6 ? 'cruising' : 'parked') : 'running';
    var g = sampleTerrain(terrain, x);
    var def = MOUNT_DEFS[mType];

    this.mounts.push({
      id: this._nextId++,
      type: mType,
      mode: mode,
      x: x,
      y: g.y,
      angle: g.angle,
      vx: mode === 'parked' ? 0 : def.moveSpeed * randRange(0.9, 1.12),
      vy: 0,
      radius: def.radius,
      width: def.width,
      height: def.height,
      collected: false,
      phase: randRange(0, Math.PI * 2)
    });

    this._mountCursorX = x + this._getGroundMountGapPx(difficulty);
    return true;
  };

  /**
   * 高空始祖鸟独立巡航流（320m+，不阻塞地面坐骑）
   */
  EntityManager.prototype._spawnNextAirMount = function (terrain, recycleLeftX, spawnLimitX) {
    if (this._countActiveWildMounts(recycleLeftX) >= CONST.MAX_ACTIVE_WILD_MOUNTS) {
      return false;
    }
    var x = this._airMountCursorX;
    if (x > spawnLimitX) return false;
    var minArchX = metersToWorldX(CONST.ARCH_UNLOCK_M);
    if (x < minArchX) {
      this._airMountCursorX = minArchX;
      return false;
    }

    this._spawnArchaeopteryxAt(terrain, x);
    this._airMountCursorX = x + randRange(CONST.AIR_MOUNT_GAP_MIN_PX, CONST.AIR_MOUNT_GAP_MAX_PX);
    return true;
  };

  EntityManager.prototype._spawnNextFallbackBeanArc = function (terrain) {
    var x = this._beanCursorX;
    if (!this._hasNearbyBeans(x + 80, 260)) {
      var count = randInt(5, 8);
      var span = count * randRange(40, 48);
      this.spawnBeanArc(terrain, x, count, span, randRange(65, 118), CONST.GROUND_BEAN_LIFT);
    }
    this._beanCursorX = x + randRange(640, 960);
  };

  EntityManager.prototype._emitEvent = function (events, onEvent, ev) {
    events.push(ev);
    if (typeof onEvent === 'function') {
      onEvent(ev);
    }
  };

  // --------------------------------------------------------------------------
  // 6. 主帧更新与碰撞交互
  // --------------------------------------------------------------------------
  EntityManager.prototype.update = function (dt, context) {
    dt = clamp(dt || 0.016, 0, 0.05);
    context = context || {};

    var player = context.player || null;
    var terrain = context.terrain || null;
    var viewW = context.viewW || 960;
    var cameraX = typeof context.cameraX === 'number'
      ? context.cameraX
      : (player ? player.x - viewW * 0.28 : 0);
    var mudslide = context.mudslide || null;
    var mudslideX = typeof context.mudslideX === 'number'
      ? context.mudslideX
      : (mudslide && typeof mudslide.x === 'number' ? mudslide.x : null);
    var onEvent = context.onEvent || null;
    var ppm = getPixelsPerMeter();
    var distanceM = typeof context.distanceM === 'number'
      ? context.distanceM
      : (typeof context.distance === 'number'
        ? context.distance
        : (player ? worldXToMeters(player.x) : 0));

    var biomeIndex = typeof context.biomeIndex === 'number'
      ? context.biomeIndex
      : (global.SlopeConfig && typeof global.SlopeConfig.getBiomeTransition === 'function'
        ? global.SlopeConfig.getBiomeTransition(distanceM).index
        : (distanceM < 1500 ? 0 : (distanceM < 3500 ? 1 : 2)));

    var difficulty = clamp(distanceM / 3500, 0, 1);
    var spawnLimitX = cameraX + viewW + this.spawnAhead;
    var recycleLeftX = cameraX - this.recycleBehind;
    var events = [];

    if (player) {
      ensurePlayerMountState(player);
      if (this.autoApplyPhysics && player.invulnTimer > 0) {
        player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      }
    }

    // 若玩家瞬移至远方，将落后视野左侧的生成游标平稳追平至前方生成区
    var safeStartX = metersToWorldX(CONST.SAFE_START_END_M);
    var catchupX = cameraX + viewW * 0.65;
    if (this._propCursorX < cameraX) {
      this._propCursorX = Math.max(safeStartX, catchupX);
    }
    if (this._mountCursorX < cameraX) {
      this._mountCursorX = Math.max(this._earlyMountTargetX + 260, catchupX);
    }
    if (this._airMountCursorX < cameraX) {
      this._airMountCursorX = Math.max(metersToWorldX(CONST.ARCH_UNLOCK_M), catchupX + 180);
    }
    if (this._cabinCursorX < cameraX) {
      this._cabinCursorX = Math.max(metersToWorldX(CONST.CABIN_GAP_MIN_M), catchupX + 360);
    }
    if (this._beanCursorX < cameraX) {
      this._beanCursorX = catchupX;
    }
    if (this._featureScanX < cameraX) {
      this._featureScanX = cameraX;
    }

    // 1) 开局 0~70m 引导奶豆 & 90~130m 保底首只奶鱼
    this._spawnOpeningElements(terrain, recycleLeftX, spawnLimitX);

    // 2) 扫描地形特征：抛物线/贴地引导奶珠、凸丘警示牌、高空始祖鸟、平缓段木屋
    this._processTerrainFeatures(terrain, this._featureScanX, spawnLimitX + 260, recycleLeftX);
    this._featureScanX = Math.max(this._featureScanX, spawnLimitX - 180);

    // 3) 流式生成木屋、障碍、地面坐骑、高空始祖鸟与兜底奶珠
    while (this._cabinCursorX < spawnLimitX) {
      this._spawnNextCabin(terrain);
    }
    while (this._propCursorX < spawnLimitX) {
      this._spawnNextProp(terrain, difficulty);
    }
    while (this._mountCursorX < spawnLimitX) {
      if (!this._spawnNextGroundMount(terrain, difficulty, recycleLeftX, spawnLimitX)) {
        break;
      }
    }
    while (this._airMountCursorX < spawnLimitX) {
      if (!this._spawnNextAirMount(terrain, recycleLeftX, spawnLimitX)) {
        break;
      }
    }
    while (this._beanCursorX < spawnLimitX) {
      this._spawnNextFallbackBeanArc(terrain);
    }

    // 4) 更新道具状态与回收
    for (var i = this.props.length - 1; i >= 0; i--) {
      var prop = this.props[i];
      prop.phase += dt * 4.5;
      if (prop.smashed) {
        prop.smashTime += dt;
        if (prop.type === 'rock' || prop.type === 'stump' || prop.type === 'log' || prop.type === 'milk_snail' || prop.type === 'snail') {
          prop.x += prop.vx * dt;
          prop.y += prop.vy * dt;
          prop.vy += 880 * dt;
          prop.rot += prop.vrot * dt;
        }
        if (prop.smashTime > 1.35 && prop.type !== 'cabin') {
          this.props.splice(i, 1);
          continue;
        }
      } else if (prop.type === 'milk_snail' || prop.type === 'snail') {
        prop.x += prop.vx * dt;
        var sg = sampleTerrain(terrain, prop.x);
        prop.y = sg.y;
        prop.angle = sg.angle;
      }

      if (prop.x < recycleLeftX) {
        this.props.splice(i, 1);
      }
    }

    // 5) 更新野生坐骑运动与回收
    for (var m = this.mounts.length - 1; m >= 0; m--) {
      var mt = this.mounts[m];
      if (mt.collected || mt.x < recycleLeftX) {
        this.mounts.splice(m, 1);
        continue;
      }
      mt.phase += dt * (mt.type === 'archaeopteryx' ? 7.5 : 8.5);
      if (mt.type === 'archaeopteryx') {
        mt.x += mt.vx * dt;
        var ag = sampleTerrain(terrain, mt.x);
        mt.y = ag.y - mt.baseAltitude + Math.sin(mt.phase * 0.55) * 28;
        mt.angle = Math.cos(mt.phase * 0.55) * 0.14;
      } else {
        if (mt.mode !== 'parked') {
          mt.x += mt.vx * dt;
        }
        var mg = sampleTerrain(terrain, mt.x);
        mt.y = mg.y;
        mt.angle = mg.angle;
      }
    }

    // 6) 更新金色奶珠动画与回收
    for (var b = this.beans.length - 1; b >= 0; b--) {
      var bean = this.beans[b];
      if (bean.collected || bean.x < recycleLeftX) {
        var oldArcId = bean.arcId;
        this.beans.splice(b, 1);
        if (oldArcId && this._arcTracker[oldArcId] && bean.x < recycleLeftX) {
          delete this._arcTracker[oldArcId];
        }
        continue;
      }
      bean.phase += dt * 5.2;
      bean.y = bean.baseY + Math.sin(bean.phase) * 5.0;
    }

    // 7) 更新被弹出的挡伤坐骑
    for (var e = this.ejectedMounts.length - 1; e >= 0; e--) {
      var ej = this.ejectedMounts[e];
      ej.life += dt;
      ej.phase += dt * 12;
      ej.x += ej.vx * dt;
      ej.y += ej.vy * dt;
      ej.vy += 680 * dt;
      ej.rot += ej.vrot * dt;
      if (ej.life >= ej.maxLife || ej.x < recycleLeftX) {
        this.ejectedMounts.splice(e, 1);
      }
    }

    // 8) 更新彩蛋奶蛙
    for (var f = this.easterFrogs.length - 1; f >= 0; f--) {
      var ef = this.easterFrogs[f];
      ef.life += dt;
      ef.phase += dt * 9;
      if (ef.cheering) {
        ef.x += ef.vx * dt;
        ef.y += ef.vy * dt;
        ef.vy += 620 * dt;
        var efg = sampleTerrain(terrain, ef.x);
        if (ef.y > efg.y - 12) {
          ef.y = efg.y - 12;
          ef.vy = -210;
        }
      }
      if (ef.life >= ef.maxLife || ef.x < recycleLeftX) {
        this.easterFrogs.splice(f, 1);
      }
    }

    // 9) 玩家碰撞检测与交互
    if (player && !player.dead && !player.sleeping) {
      this._resolvePlayerCollisions(player, terrain, biomeIndex, events, onEvent);
      this._emitPlayerAmbientParticles(dt, player, terrain, biomeIndex);
    }

    // 10) 泥石流持续飞溅泥点
    if (mudslideX !== null) {
      this._mudParticleAccum += dt * 28;
      while (this._mudParticleAccum >= 1) {
        this._mudParticleAccum -= 1;
        var mx = mudslideX + randRange(-24, 24);
        var mg2 = sampleTerrain(terrain, mx);
        this.particles.emitMudSplash(mx, mg2.y - randRange(8, 70), 1, randRange(40, 140));
      }
    }

    // 11) 更新浮字与粒子池
    for (var t = this.floatingTexts.length - 1; t >= 0; t--) {
      var ft = this.floatingTexts[t];
      ft.life += dt;
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.95, dt * 60);
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(t, 1);
      }
    }

    this.particles.update(dt, recycleLeftX);
    return events;
  };

  EntityManager.prototype._emitPlayerAmbientParticles = function (dt, player, terrain, biomeIndex) {
    var speed = Math.abs(player.vx || 0);
    var flame = isFlameActive(player);
    var grounded = !!player.grounded || !!player.onGround;
    var px = player.x;
    var py = player.y;

    if (flame) {
      this._particleAccum += dt * 46;
      while (this._particleAccum >= 1) {
        this._particleAccum -= 1;
        this.particles.emitFlameTrail(px - 22, py - 14, -(player.vx || 360), player.vy || 0, 1);
      }
    } else if (grounded && speed > 180) {
      this._particleAccum += dt * clamp(speed / 42, 4, 18);
      while (this._particleAccum >= 1) {
        this._particleAccum -= 1;
        var g = sampleTerrain(terrain, px - 12);
        this.particles.emitGrassSpray(px - 14, g.y - 2, 1, biomeIndex);
      }
    }
  };

  EntityManager.prototype._applySafeVelocityBoost = function (player, boostVx, launchVy) {
    if (!this.autoApplyPhysics || !player) return;
    var maxSpd = (global.SlopeConfig && global.SlopeConfig.PHYSICS && global.SlopeConfig.PHYSICS.maxBoostSpeed) || 1080;
    if (typeof boostVx === 'number' && typeof player.vx === 'number') {
      player.vx = Math.min(player.vx + boostVx, player.maxVx || maxSpd);
    }
    if (typeof launchVy === 'number' && typeof player.vy === 'number') {
      if (player.vy > launchVy) {
        player.vy = launchVy;
      }
      if (typeof player.grounded === 'boolean') player.grounded = false;
      if (typeof player.onGround === 'boolean') player.onGround = false;
    }
  };

  EntityManager.prototype._resolvePlayerCollisions = function (player, terrain, biomeIndex, events, onEvent) {
    var px = player.x;
    var py = player.y;
    var curMount = normalizeMountType(player.mount);
    var pRadius = player.radius || (curMount === 'yellow_atv' ? 36 : 26);
    var pCenterY = py - pRadius * 0.72;
    var flame = isFlameActive(player);
    var isAtv = curMount === 'yellow_atv';
    var isLongNaiwa = curMount === 'long_naiwa';
    var stats = getMountStats(player);
    var physEvents = this._physEventsScratch;
    physEvents.length = 0;

    // --- A. 金色奶珠引导线拾取与加速槽 ---
    var magnetRadius = flame ? pRadius + 42 : pRadius + 24;
    for (var b = 0; b < this.beans.length; b++) {
      var bean = this.beans[b];
      if (bean.collected) continue;
      var dbx = px - bean.x;
      var dby = pCenterY - bean.y;
      var hitR = magnetRadius + bean.radius;
      if (dbx * dbx + dby * dby <= hitR * hitR) {
        bean.collected = true;
        addBoostMeterSafe(player, CONST.BEAN_BOOST_METER, physEvents);
        this.particles.emitCoinSparkle(bean.x, bean.y, 7, false);
        this._emitEvent(events, onEvent, {
          type: 'bean',
          x: bean.x,
          y: bean.y,
          score: CONST.BEAN_SCORE,
          coins: 1,
          boostAdd: CONST.BEAN_BOOST_METER,
          flameAdd: 0.04,
          arcId: bean.arcId
        });

        var tracker = this._arcTracker[bean.arcId];
        if (tracker && !tracker.completed) {
          tracker.collected++;
          if (tracker.collected >= tracker.total) {
            tracker.completed = true;
            addBoostMeterSafe(player, CONST.BEAN_ARC_BONUS_METER, physEvents);
            this.particles.emitCoinSparkle(bean.x, bean.y, 24, true);
            this.particles.emitFlameTrail(px - 10, py - 14, -(player.vx || 400), 0, 10);
            this._applySafeVelocityBoost(player, 165, null);
            this.addFloatingText('整串奶珠全吃! +' + CONST.BEAN_ARC_BONUS_SCORE, bean.x, bean.y - 34, {
              color: '#fff3bf',
              strokeColor: '#b35900',
              scale: 1.24,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'beanArcComplete',
              x: bean.x,
              y: bean.y,
              arcId: bean.arcId,
              count: tracker.total,
              score: CONST.BEAN_ARC_BONUS_SCORE,
              boostAdd: CONST.BEAN_ARC_BONUS_METER,
              boostVx: 165,
              miniBoostSec: 1.35,
              flameAdd: 0.35
            });
          }
        }
      }
    }

    // --- B. 野生坐骑碰撞与完整叠罗汉（无反向限流） ---
    for (var m = 0; m < this.mounts.length; m++) {
      var mt = this.mounts[m];
      if (mt.collected) continue;
      var mCenterY = mt.type === 'archaeopteryx' ? mt.y : (mt.y - mt.height * 0.45);
      var dmx = px - mt.x;
      var dmy = pCenterY - mCenterY;
      var mHitR = pRadius + mt.radius + 10;
      if (dmx * dmx + dmy * dmy <= mHitR * mHitR) {
        mt.collected = true;
        var res = tryMountOrStack(player, mt.type);

        // 同步局部坐骑缓存以便同一帧后续障碍判定准确
        curMount = normalizeMountType(player.mount);
        isAtv = curMount === 'yellow_atv';
        isLongNaiwa = curMount === 'long_naiwa';

        this.particles.emitCoinSparkle(mt.x, mCenterY, 12, false);
        if (mt.type !== 'archaeopteryx') {
          this.particles.emitGrassSpray(mt.x, mt.y, 8, biomeIndex);
        }
        var mountLaunchVy = typeof res.launchVy === 'number'
          ? res.launchVy
          : (mt.type === 'archaeopteryx' ? -200 : null);
        this._applySafeVelocityBoost(player, res.boostVx || 90, mountLaunchVy);
        this.addFloatingText(res.text || '骑乘成功!', mt.x, mCenterY - 38, {
          color: (res.action === 'stack' || res.action === 'upgrade_stack') ? '#74f2ce' : '#ffe066',
          strokeColor: '#1f3a2e',
          scale: 1.18,
          isTrick: true
        });
        this._emitEvent(events, onEvent, {
          type: 'mount',
          action: res.action,
          mountType: mt.type,
          currentMount: player.mount,
          passengers: player.passengers.slice(),
          stackCount: (player.mount ? 1 : 0) + player.passengers.length,
          x: mt.x,
          y: mCenterY,
          score: res.score || 120,
          boostVx: res.boostVx || 90,
          launchVy: mountLaunchVy
        });
      }
    }

    // --- C. 森林道具、偏黄木屋双交互与障碍物碰撞 ---
    for (var i = 0; i < this.props.length; i++) {
      var prop = this.props[i];
      if (prop.smashed) continue;

      // 偏黄警示牌纯视觉预警，不阻挡滑行
      if (prop.type === 'yellow_sign') continue;

      var propCenterY = prop.y - prop.height * 0.45;
      var dx = px - prop.x;
      var dy = pCenterY - propCenterY;

      // 1) 黄色跳台
      if (prop.type === 'ramp') {
        if (!prop.triggered && Math.abs(dx) < prop.width * 0.56 && Math.abs(py - prop.y) < 44) {
          prop.triggered = true;
          var launchVy = PROP_DEFS.ramp.launchVy * (stats.jumpMul || 1);
          this._applySafeVelocityBoost(player, PROP_DEFS.ramp.boostVx, launchVy);
          this.particles.emitGrassSpray(prop.x, prop.y, 9, biomeIndex);
          this.particles.emitCoinSparkle(prop.x + 20, prop.y - 26, 8, false);
          this.addFloatingText('跳台起飞!', prop.x, prop.y - 54, {
            color: '#ffe066',
            strokeColor: '#7a3e00',
            scale: 1.12,
            isTrick: true
          });
          this._emitEvent(events, onEvent, {
            type: 'ramp',
            x: prop.x,
            y: prop.y,
            launchVy: launchVy,
            boostVx: PROP_DEFS.ramp.boostVx,
            score: PROP_DEFS.ramp.score
          });
        }
        continue;
      }

      // 2) 偏黄森林木屋双交互：踩斜屋顶做跳台 vs 一头撞穿木墙
      if (prop.type === 'cabin') {
        var halfW = prop.width * 0.5;
        var leftX = prop.x - halfW;
        var rightX = prop.x + halfW;
        var roofY = getCabinRoofY(prop, px);
        var pVy = typeof player.vy === 'number' ? player.vy : 0;

        // 2a) 已踩上斜屋顶并到达/越过右檐 -> 触发屋顶跳台大起飞
        if (prop.roofRiding && !prop.roofLaunched && px >= rightX - 24) {
          prop.roofLaunched = true;
          prop.roofRiding = false;
          var launchX = rightX;
          var launchY = prop.y + (typeof prop.roofRightOffset === 'number' ? prop.roofRightOffset : CONST.CABIN_ROOF_RIGHT_OFFSET);
          player.y = Math.min(player.y, launchY);
          this._applySafeVelocityBoost(player, PROP_DEFS.cabin.roofBoostVx, PROP_DEFS.cabin.roofLaunchVy);
          player.grounded = false;
          if (typeof player.onGround === 'boolean') player.onGround = false;
          addBoostMeterSafe(player, PROP_DEFS.cabin.roofBoostAdd, physEvents);
          this.particles.emitCoinSparkle(launchX, launchY, 16, false);
          this.particles.emitWoodShatter(launchX - 10, launchY + 8, 6, false);
          this.addFloatingText('屋顶起飞!', prop.x + 24, launchY - 34, {
            color: '#ffe066',
            strokeColor: '#7a3e00',
            scale: 1.24,
            isTrick: true
          });
          this._emitEvent(events, onEvent, {
            type: 'cabinRoofLaunch',
            x: launchX,
            y: launchY,
            boostVx: PROP_DEFS.cabin.roofBoostVx,
            launchVy: PROP_DEFS.cabin.roofLaunchVy,
            score: PROP_DEFS.cabin.roofScore,
            boostAdd: PROP_DEFS.cabin.roofBoostAdd
          });
          continue;
        }

        // 2b) 玩家靠近木屋且位于斜屋顶上方附近（py <= roofY + 18 且 vy >= -40）-> 踩屋顶加速滑行/起飞，不撞碎木屋
        var inRoofHorizontal = (px >= leftX - 18 && px <= rightX + 24);
        var onOrNearRoof = (py <= roofY + 18 && py >= roofY - 52 && (pVy >= -40 || prop.roofRiding));
        if (!prop.roofLaunched && inRoofHorizontal && onOrNearRoof) {
          prop.roofRiding = true;
          var roofSlopeAngle = Math.atan2(
            (typeof prop.roofRightOffset === 'number' ? prop.roofRightOffset : CONST.CABIN_ROOF_RIGHT_OFFSET) -
            (typeof prop.roofLeftOffset === 'number' ? prop.roofLeftOffset : CONST.CABIN_ROOF_LEFT_OFFSET),
            prop.width
          );
          player.y = roofY;
          if (typeof player.angle === 'number') {
            player.angle = roofSlopeAngle;
          }
          if (this.autoApplyPhysics && typeof player.vx === 'number') {
            player.vx = Math.min(player.vx + 10, player.maxVx || 1080);
          }

          if (px >= rightX - 24) {
            prop.roofLaunched = true;
            prop.roofRiding = false;
            var eaveY = prop.y + (typeof prop.roofRightOffset === 'number' ? prop.roofRightOffset : CONST.CABIN_ROOF_RIGHT_OFFSET);
            this._applySafeVelocityBoost(player, PROP_DEFS.cabin.roofBoostVx, PROP_DEFS.cabin.roofLaunchVy);
            player.grounded = false;
            if (typeof player.onGround === 'boolean') player.onGround = false;
            addBoostMeterSafe(player, PROP_DEFS.cabin.roofBoostAdd, physEvents);
            this.particles.emitCoinSparkle(rightX, eaveY, 16, false);
            this.particles.emitWoodShatter(rightX - 10, eaveY + 8, 6, false);
            this.addFloatingText('屋顶起飞!', prop.x + 24, eaveY - 34, {
              color: '#ffe066',
              strokeColor: '#7a3e00',
              scale: 1.24,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'cabinRoofLaunch',
              x: rightX,
              y: eaveY,
              boostVx: PROP_DEFS.cabin.roofBoostVx,
              launchVy: PROP_DEFS.cabin.roofLaunchVy,
              score: PROP_DEFS.cabin.roofScore,
              boostAdd: PROP_DEFS.cabin.roofBoostAdd
            });
          } else {
            player.grounded = true;
            if (typeof player.onGround === 'boolean') player.onGround = true;
            if (typeof player.vy === 'number' && player.vy > -30) {
              player.vy = -30;
            }
          }
          continue;
        }

        // 2c) 从正面/中低高度撞进木屋木墙（py > roofY + 18）-> 一头撞穿木屋！
        if (!prop.roofRiding && !prop.roofLaunched) {
          var hitCabinX = Math.abs(dx) < halfW + pRadius * 0.45;
          var hitCabinWallY = (py > roofY + 18 && py <= prop.y + 34);
          if (hitCabinX && hitCabinWallY) {
            prop.smashed = true;
            this.particles.emitWoodShatter(prop.x, propCenterY, 30, true);
            this.particles.emitCoinSparkle(prop.x, propCenterY - 12, 12, false);
            this._applySafeVelocityBoost(player, PROP_DEFS.cabin.boostVx, -110);
            addBoostMeterSafe(player, PROP_DEFS.cabin.boostAdd, physEvents);
            this.addFloatingText('冲破木屋! +' + PROP_DEFS.cabin.score, prop.x, propCenterY - 48, {
              color: '#ffd43b',
              strokeColor: '#5c2d00',
              scale: 1.25,
              isTrick: true
            });

            var bonusEgg = false;
            if (prop.hasEasterFrog && !prop.easterFrogReleased) {
              prop.easterFrogReleased = true;
              bonusEgg = true;
              this.spawnEasterFrog(prop.x + 18, prop.y - 26, true);
              this.particles.emitCoinSparkle(prop.x + 18, prop.y - 36, 16, true);
              this.addFloatingText('彩蛋奶蛙! +200', prop.x + 26, propCenterY - 82, {
                color: '#a9e34b',
                strokeColor: '#1b4332',
                scale: 1.28,
                isTrick: true
              });
              this._emitEvent(events, onEvent, {
                type: 'easterFrog',
                x: prop.x + 18,
                y: prop.y - 26,
                score: 200,
                boostVx: 130,
                flameAdd: 0.35
              });
            }

            this._emitEvent(events, onEvent, {
              type: 'cabinSmash',
              x: prop.x,
              y: propCenterY,
              score: PROP_DEFS.cabin.score,
              boostVx: PROP_DEFS.cabin.boostVx,
              boostAdd: PROP_DEFS.cabin.boostAdd,
              flameAdd: PROP_DEFS.cabin.flameAdd,
              hasEasterFrog: bonusEgg,
              shake: 10
            });
          }
        }
        continue;
      }

      // 3) 黄色木箱
      if (prop.type === 'crate') {
        var cHitR = pRadius + prop.radius;
        if (dx * dx + dy * dy <= cHitR * cHitR) {
          prop.smashed = true;
          this.particles.emitWoodShatter(prop.x, propCenterY, 13, false);
          this._applySafeVelocityBoost(player, PROP_DEFS.crate.boostVx, null);
          this.addFloatingText('木箱粉碎 +' + PROP_DEFS.crate.score, prop.x, propCenterY - 28, {
            color: '#ffe066',
            strokeColor: '#663600',
            scale: 0.98
          });
          this._emitEvent(events, onEvent, {
            type: 'crateSmash',
            x: prop.x,
            y: propCenterY,
            score: PROP_DEFS.crate.score,
            boostVx: PROP_DEFS.crate.boostVx,
            flameAdd: PROP_DEFS.crate.flameAdd,
            shake: 4
          });
        }
        continue;
      }

      // 4) 慢爬奶蜗牛 (milk_snail / snail)
      if (prop.type === 'milk_snail' || prop.type === 'snail') {
        var sHitR = pRadius + prop.radius;
        if (dx * dx + dy * dy <= sHitR * sHitR) {
          prop.smashed = true;
          prop.vx = (player.vx || 320) * 0.65 + 160;
          prop.vy = -300;
          prop.vrot = 11;
          this.particles.emitCoinSparkle(prop.x, propCenterY, 9, false);

          var stompedFromAbove = (py < prop.y - 10) || ((player.vy || 0) > 35) || flame || isAtv || isLongNaiwa;
          if (stompedFromAbove) {
            this._applySafeVelocityBoost(player, 75, PROP_DEFS.milk_snail.bounceVy);
            this.addFloatingText('踩壳弹跳! +' + PROP_DEFS.milk_snail.score, prop.x, propCenterY - 34, {
              color: '#b2f2bb',
              strokeColor: '#1b4332',
              scale: 1.08,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'snailBounce',
              x: prop.x,
              y: propCenterY,
              bounceVy: PROP_DEFS.milk_snail.bounceVy,
              score: PROP_DEFS.milk_snail.score
            });
          } else {
            if (typeof player.vx === 'number') {
              player.vx = Math.max(150, player.vx * 0.68);
            }
            this.particles.emitMudSplash(prop.x, prop.y, 7, -30);
            this.addFloatingText('粘到奶蜗牛! 减速!', prop.x, propCenterY - 34, {
              color: '#ffe066',
              strokeColor: '#5c3400',
              scale: 1.04
            });
            this._emitEvent(events, onEvent, {
              type: 'snailSlow',
              x: prop.x,
              y: propCenterY,
              shake: 5
            });
          }
        }
        continue;
      }

      // 5) 青灰石头 (rock) & 倒木树桩 (stump / log)
      if (prop.type === 'rock' || prop.type === 'stump' || prop.type === 'log') {
        var oHitR = pRadius * 0.84 + prop.radius * 0.84;
        if (dx * dx + dy * dy <= oHitR * oHitR) {
          var isBigRock = (prop.type === 'rock' && !!prop.isBigRock);
          var isHighSpeed = (player.vx || 0) >= CONST.HIGH_SPEED_SMASH_VX;
          var longNaiwaCanSmashSmall = isLongNaiwa && (!player.longNaiwaProne || isHighSpeed);
          // 火焰态可撞碎一切（含超大巨石）；越野车与站姿/高速长条奶蛙可直接撞碎小石头/树桩
          var canSmashDirectly = flame || (!isBigRock && (isAtv || longNaiwaCanSmashSmall));

          if (canSmashDirectly) {
            prop.smashed = true;
            prop.vx = (player.vx || 420) * 0.8 + 220;
            prop.vy = -340;
            prop.vrot = 12;
            if (prop.type === 'rock') {
              this.particles.emitRockShatter(prop.x, propCenterY, isBigRock ? 24 : 16);
            } else {
              this.particles.emitWoodShatter(prop.x, propCenterY, 14, false);
            }
            var smashScore = PROP_DEFS[prop.type].smashScore + (isBigRock ? 55 : 0);
            var smashLabel = flame
              ? (prop.type === 'rock' ? ('火焰碎石! +' + smashScore) : ('火焰劈木! +' + smashScore))
              : (isAtv ? ('越野车碾碎! +' + smashScore) : ('长条奶蛙撞碎! +' + smashScore));
            this.addFloatingText(smashLabel, prop.x, propCenterY - 36, {
              color: flame ? '#ff922b' : '#ffe066',
              strokeColor: '#4a1800',
              scale: 1.15,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: prop.type === 'rock' ? 'rockSmash' : 'logSmash',
              isBigRock: isBigRock,
              x: prop.x,
              y: propCenterY,
              score: smashScore,
              shake: isBigRock ? 9 : 6
            });
            continue;
          }

          if (player.invulnTimer > 0 || player.tumbled) {
            prop.smashed = true;
            prop.vx = (player.vx || 320) * 0.6 + 180;
            prop.vy = -280;
            prop.vrot = 9;
            if (prop.type === 'rock') {
              this.particles.emitRockShatter(prop.x, propCenterY, 10);
            } else {
              this.particles.emitWoodShatter(prop.x, propCenterY, 10, false);
            }
            continue;
          }

          // 撞碎障碍物并走统一受击结算入口 SlopePhysics.damageMountOrTumble
          prop.smashed = true;
          prop.vx = 150;
          prop.vy = -220;
          prop.vrot = 8;

          var dmg = damageMountOrTumbleSafe(player, 'rock', physEvents);
          // 同步局部坐骑状态
          curMount = normalizeMountType(player.mount);
          isAtv = curMount === 'yellow_atv';
          isLongNaiwa = curMount === 'long_naiwa';

          if (prop.type === 'rock') {
            this.particles.emitRockShatter(prop.x, propCenterY, isBigRock ? 18 : 12);
          } else {
            this.particles.emitWoodShatter(prop.x, propCenterY, 12, false);
          }

          if (dmg.becameProne) {
            this.particles.emitGrassSpray(px, py, 10, biomeIndex);
            this.addFloatingText('长条奶蛙趴地狂飙!', px, py - 54, {
              color: '#ffe066',
              strokeColor: '#5c2d00',
              scale: 1.2,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'longNaiwaProne',
              obstacleType: prop.type,
              isBigRock: isBigRock,
              x: prop.x,
              y: propCenterY,
              shake: 8
            });
          } else if (dmg.absorbed && dmg.lostType) {
            this.spawnEjectedMount(dmg.lostType, px, py);
            var lostDef = MOUNT_DEFS[dmg.lostType];
            this.addFloatingText((lostDef ? lostDef.name : '坐骑') + '挡下撞击!', px, py - 52, {
              color: '#74f2ce',
              strokeColor: '#1b4332',
              scale: 1.15,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'mountAbsorb',
              lostType: dmg.lostType,
              wasPassenger: !!dmg.wasPassenger,
              obstacleType: prop.type,
              isBigRock: isBigRock,
              x: prop.x,
              y: propCenterY,
              bounceVy: -220,
              shake: 8
            });
          } else if (dmg.absorbed) {
            this.addFloatingText('护盾抵挡!', px, py - 50, {
              color: '#74f2ce',
              strokeColor: '#1b4332',
              scale: 1.12,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'mountAbsorb',
              lostType: null,
              wasPassenger: false,
              obstacleType: prop.type,
              isBigRock: isBigRock,
              x: prop.x,
              y: propCenterY,
              shake: 7
            });
          } else if (dmg.tumbled) {
            this.particles.emitMudSplash(px, py, 14, -40);
            this.addFloatingText('绊倒啦! 狂点爬起!', px, py - 52, {
              color: '#ff8787',
              strokeColor: '#5c0000',
              scale: 1.15,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'obstacleTumble',
              obstacleType: prop.type,
              isBigRock: isBigRock,
              x: prop.x,
              y: propCenterY,
              shake: 10
            });
          }
        }
      }
    }
  };

  // --------------------------------------------------------------------------
  // 7. 全局导出 window.SlopeEntities
  // --------------------------------------------------------------------------
  global.SlopeEntities = {
    CONST: CONST,
    MOUNT_DEFS: MOUNT_DEFS,
    PROP_DEFS: PROP_DEFS,
    ParticlePool: ParticlePool,
    EntityManager: EntityManager,
    createManager: function (opts) {
      return new EntityManager(opts);
    },
    sampleTerrain: sampleTerrain,
    getCabinRoofY: getCabinRoofY,
    normalizeMountType: normalizeMountType,
    ensurePlayerMountState: ensurePlayerMountState,
    canAcceptPassenger: canAcceptPassenger,
    getMountStats: getMountStats,
    tryMountOrStack: tryMountOrStack,
    absorbObstacleHit: absorbObstacleHit,
    isFlameActive: isFlameActive
  };
})(typeof window !== 'undefined' ? window : globalThis);
