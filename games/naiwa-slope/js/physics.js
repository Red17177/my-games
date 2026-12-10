(function (global) {
  'use strict';

  var PI = Math.PI;
  var TWO_PI = Math.PI * 2;

  function getCfg() {
    return global.NSConfig || {
      PIXELS_PER_METER: 18,
      MAX_DT: 0.05,
      GRAVITY: 1520,
      BASE_SPEED: 420,
      MIN_SPEED: 210,
      MAX_CRUISE_SPEED: 680,
      MAX_BOOST_SPEED: 860,
      BASE_SLOPE: 0.305,
      BASE_ANGLE: Math.atan(0.305),
      JUMP_VELOCITY: 615,
      COYOTE_TIME: 0.13,
      JUMP_BUFFER_TIME: 0.14,
      FLIP_ANG_SPEED: -9.6,
      LANDING_TOLERANCE: 0.62,
      AUTO_LEVEL_SPEED: 3.9,
      CREST_LAUNCH_FACTOR: 0.62,
      MAX_COMBO: 8,
      COMBO_DECAY_SEC: 8.5,
      FLAME_DURATION: 2.4,
      FLAME_MULTI_BONUS_SEC: 0.6,
      FLAME_MAX_DURATION: 4.2,
      FLAME_SPEED_BURST: 190,
      TUMBLE_DURATION: 1.85,
      TUMBLE_TAP_REDUCE: 0.48,
      TUMBLE_RECOVER_INVULN: 0.9,
      TUMBLE_RECOVER_PUSH: 120,
      MOUNT_HIT_INVULN: 1.0,
      AVALANCHE_START_LAG: 420,
      AVALANCHE_MAX_LAG: 780,
      AVALANCHE_EARLY_DIST_M: 300,
      AVALANCHE_RAMP_END_M: 2400,
      AVALANCHE_MIN_RATIO: 0.88,
      AVALANCHE_MAX_RATIO: 1.02,
      AVALANCHE_TUMBLE_SURGE: 85,
      AVALANCHE_WARN_GAP: 460,
      AVALANCHE_DANGER_GAP: 240,
      AVALANCHE_CATCH_GAP: 24,
      MOUNTS: {}
    };
  }

  function getTerrain(terrainArg) {
    return terrainArg || global.NSTerrain || null;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep01(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function normalizeAngle(rad) {
    var a = rad % TWO_PI;
    if (a > PI) a -= TWO_PI;
    if (a < -PI) a += TWO_PI;
    return a;
  }

  function normalizeMountId(mountId) {
    var cfg = getCfg();
    if (cfg && typeof cfg.normalizeMountId === 'function') {
      return cfg.normalizeMountId(mountId);
    }
    if (!mountId || mountId === 'none') return null;
    var s = String(mountId).toLowerCase();
    if (s === 'fish' || s === 'milk_fish' || s === 'milkfish') return 'fish';
    if (s === 'longfrog' || s === 'long_frog' || s === 'long_naiwa') return 'longfrog';
    if (s === 'bird' || s === 'archaeopteryx') return 'bird';
    if (s === 'jeep' || s === 'yellow_atv' || s === 'atv') return 'jeep';
    return null;
  }

  function getMountSpec(mountId) {
    var key = normalizeMountId(mountId);
    if (!key) return null;
    var cfg = getCfg();
    return (cfg.MOUNTS && cfg.MOUNTS[key]) ? cfg.MOUNTS[key] : null;
  }

  function containsItem(arr, item) {
    if (!Array.isArray(arr)) return false;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === item) return true;
    }
    return false;
  }

  /**
   * 汇总当前主坐骑 + 趴地形态 + 叠罗汉乘客的综合操控属性
   */
  function resolveMountStats(state) {
    var primary = normalizeMountId(state.mount);
    var spec = primary ? getMountSpec(primary) : null;
    var passengers = Array.isArray(state.passengers) ? state.passengers : [];
    var hasBirdPassenger = containsItem(passengers, 'bird');
    var hasFishPassenger = containsItem(passengers, 'fish');
    var isProne = Boolean(primary === 'longfrog' && state.longfrogProne);

    var speedBonus = 0;
    var gravityScale = 1.0;
    var glideLift = 0;
    var jumpBonus = 0;
    var flipSpeedScale = 1.0;
    var canSmashRocks = false;
    var canSmashCabins = false;
    var maxClimbVy = -260;
    var maxGlideFallVy = 0;
    var maxCruiseAltitude = 480;

    if (spec) {
      speedBonus = isProne && typeof spec.proneSpeedBonus === 'number'
        ? spec.proneSpeedBonus
        : (spec.speedBonus || 0);
      gravityScale = typeof spec.gravityScale === 'number' ? spec.gravityScale : 1.0;
      glideLift = spec.glideLift || 0;
      jumpBonus = spec.jumpBonus || 0;
      flipSpeedScale = spec.flipSpeedScale || 1.0;
      canSmashRocks = Boolean(spec.canSmashRocks);
      canSmashCabins = Boolean(spec.canSmashCabins);
      if (typeof spec.maxClimbVy === 'number') maxClimbVy = spec.maxClimbVy;
      if (typeof spec.maxGlideFallVy === 'number') maxGlideFallVy = spec.maxGlideFallVy;
      if (typeof spec.maxCruiseAltitude === 'number') maxCruiseAltitude = spec.maxCruiseAltitude;
    }

    // 叠罗汉乘客协同加成（每多背 1 位额外 +18 px/s，携带始祖鸟获得滑翔减重）
    if (passengers.length > 0) {
      speedBonus += Math.min(3, passengers.length) * 18;
      if (hasBirdPassenger && primary !== 'bird') {
        gravityScale *= 0.78;
        glideLift = Math.max(glideLift, 210);
      } else if (hasFishPassenger && primary !== 'fish' && primary !== 'bird') {
        gravityScale *= 0.93;
      }
    }

    return {
      primary: primary,
      spec: spec,
      isProne: isProne,
      isBird: primary === 'bird',
      hasBird: primary === 'bird' || hasBirdPassenger,
      speedBonus: speedBonus,
      gravityScale: gravityScale,
      glideLift: glideLift,
      jumpBonus: jumpBonus,
      flipSpeedScale: flipSpeedScale,
      canSmashRocks: canSmashRocks,
      canSmashCabins: canSmashCabins,
      maxClimbVy: maxClimbVy,
      maxGlideFallVy: maxGlideFallVy,
      maxCruiseAltitude: maxCruiseAltitude
    };
  }

  /**
   * 统计当前总护盾层数（乘客层 + 主坐骑剩余耐撞段数）
   */
  function getTotalShieldLayers(state) {
    var layers = Array.isArray(state.passengers) ? state.passengers.length : 0;
    if (state.mount) {
      layers += Math.max(1, state.mountHits || 1);
    }
    return layers;
  }

  /**
   * 泥石流目标速度：前 300m 为 0.88x 基础速，随后平滑升至 1.02x
   */
  function getAvalancheTargetSpeed(distanceM) {
    var cfg = getCfg();
    var d = Math.max(0, Number(distanceM) || 0);
    var earlyM = cfg.AVALANCHE_EARLY_DIST_M || 300;
    var endM = cfg.AVALANCHE_RAMP_END_M || 2400;
    var minRatio = typeof cfg.AVALANCHE_MIN_RATIO === 'number' ? cfg.AVALANCHE_MIN_RATIO : 0.88;
    var maxRatio = typeof cfg.AVALANCHE_MAX_RATIO === 'number' ? cfg.AVALANCHE_MAX_RATIO : 1.02;

    var ratio = minRatio;
    if (d > earlyM) {
      var t = smoothstep01((d - earlyM) / Math.max(1, endM - earlyM));
      ratio = lerp(minRatio, maxRatio, t);
    }
    return cfg.BASE_SPEED * ratio;
  }

  /**
   * 创建全新的物理运行态
   */
  function createState(terrainArg) {
    var cfg = getCfg();
    var terrain = getTerrain(terrainArg);
    var startX = 0;
    var startY = terrain && typeof terrain.getHeight === 'function' ? terrain.getHeight(startX) : 320;
    var startAngle = terrain && typeof terrain.getAngle === 'function' ? terrain.getAngle(startX) : (cfg.BASE_ANGLE || 0.296);
    var startSpeed = cfg.BASE_SPEED;
    var avalX = startX - (cfg.AVALANCHE_START_LAG || 420);
    var avalY = terrain && typeof terrain.getHeight === 'function' ? terrain.getHeight(avalX) : (startY - 120);

    return {
      // 位置与运动学
      startX: startX,
      x: startX,
      y: startY,
      vx: startSpeed * Math.cos(startAngle),
      vy: startSpeed * Math.sin(startAngle),
      speed: startSpeed,
      angle: startAngle,
      angVel: 0,

      // 地形接触与高度
      grounded: true,
      groundY: startY,
      groundAngle: startAngle,
      groundCurvature: 0,
      altitude: 0,
      maxAirAltitude: 0,

      // 起跳宽容与空中后空翻
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      launchGraceTimer: 0,
      airTime: 0,
      isFlipping: false,
      flipAccumRad: 0,
      flipCount: 0,
      totalFlips: 0,
      isGliding: false,
      wingPhase: 0,

      // 喷火加速与连击倍率
      combo: 1,
      maxCombo: 1,
      comboTimer: 0,
      flameTimer: 0,
      flameDuration: 0,
      flameTier: 0,
      isFlame: false,
      canSmashRocks: false,
      canSmashCabins: false,

      // 坐骑与叠罗汉护盾
      mount: null,            // null | 'fish' | 'longfrog' | 'bird' | 'jeep'
      mountHits: 0,
      longfrogProne: false,
      passengers: [],         // 叠罗汉栈（栈顶为最外层，受击优先弹飞）
      invulnTimer: 0,

      // 摔倒翻滚与狂点起身
      tumbled: false,
      tumbleTimer: 0,
      tumbleDuration: cfg.TUMBLE_DURATION || 1.85,
      tumbleProgress: 0,
      tumbleTaps: 0,
      tumbleSpinPhase: 0,

      // 泥石流追击张力
      avalancheX: avalX,
      avalancheY: avalY,
      avalancheSpeed: getAvalancheTargetSpeed(0),
      avalancheGap: startX - avalX,
      avalancheDanger: 0,
      _avalancheWarned: false,

      // 局内里程与结束标记
      distance: 0,
      score: 0,
      time: 0,
      lastLandingQuality: 'none',
      cameraZoomHint: 1.0,
      gameOver: false,
      gameOverReason: null
    };
  }

  /**
   * 同步状态派生标记（火焰护体、碎石能力、距离等）
   */
  function syncDerivedFlags(state) {
    var cfg = getCfg();
    var mStats = resolveMountStats(state);
    state.isFlame = state.flameTimer > 0;
    if (!state.isFlame) {
      state.flameTier = 0;
      state.flameDuration = 0;
    }
    state.canSmashRocks = state.isFlame || mStats.canSmashRocks;
    state.canSmashCabins = state.flameTier >= 2 || mStats.canSmashCabins;
    state.distance = Math.max(0, (state.x - state.startX) / (cfg.PIXELS_PER_METER || 18));
    return mStats;
  }

  /**
   * 拾取/骑乘坐骑（完整支持奶鱼、长条奶蛙站/趴背客、始祖鸟、奶黄越野车满编叠罗汉）
   */
  function pickupMount(state, rawMountId, events) {
    var mountId = normalizeMountId(rawMountId);
    var spec = getMountSpec(mountId);
    if (!mountId || !spec || state.gameOver) return false;

    var cfg = getCfg();
    var outEvents = Array.isArray(events) ? events : null;

    // 若正处于摔倒态，抢到坐骑立刻脱困起身！
    if (state.tumbled) {
      state.tumbled = false;
      state.tumbleTimer = 0;
      state.tumbleProgress = 1;
      state.invulnTimer = Math.max(state.invulnTimer, 0.7);
    }

    var role = 'primary';
    var cur = normalizeMountId(state.mount);

    if (!cur) {
      // 空身直接骑乘
      state.mount = mountId;
      state.mountHits = spec.maxHits || 1;
      state.longfrogProne = false;
      state.passengers = [];
      role = 'primary';
    } else if (cur === 'jeep') {
      // 奶黄越野车：满编叠罗汉（最多同时载 fish + longfrog + bird）
      if (mountId === 'jeep') {
        state.mountHits = Math.max(state.mountHits, spec.maxHits || 1);
        role = 'refresh';
      } else if (!containsItem(state.passengers, mountId) && state.passengers.length < 3) {
        state.passengers.push(mountId);
        role = 'passenger';
      } else {
        role = 'refresh';
      }
    } else if (cur === 'longfrog') {
      if (mountId === 'jeep') {
        // 升级为奶黄越野车，将长条奶蛙及原有乘客无缝收编为叠罗汉护盾！
        var oldPassengers = state.passengers.slice();
        state.mount = 'jeep';
        state.mountHits = spec.maxHits || 1;
        state.longfrogProne = false;
        state.passengers = ['longfrog'];
        for (var i = 0; i < oldPassengers.length; i++) {
          if (!containsItem(state.passengers, oldPassengers[i]) && state.passengers.length < 3) {
            state.passengers.push(oldPassengers[i]);
          }
        }
        role = 'upgrade';
      } else if (mountId === 'longfrog') {
        // 恢复满耐撞站姿
        state.longfrogProne = false;
        state.mountHits = spec.maxHits || 2;
        role = 'refresh';
      } else if (mountId === 'fish' || mountId === 'bird') {
        // 长条奶蛙（无论站姿还是第 1 撞趴地狂飙形态）均可背 1 只奶鱼或抓 1 只始祖鸟
        if (state.passengers.length < 1) {
          state.passengers.push(mountId);
          role = 'passenger';
        } else if (state.passengers[0] !== mountId) {
          state.passengers[0] = mountId;
          role = 'passenger';
        } else {
          role = 'refresh';
        }
      }
    } else {
      // 当前骑乘 fish 或 bird
      if (mountId === 'jeep' || mountId === 'longfrog') {
        // 升级高阶坐骑，原有 fish/bird 自动成为叠罗汉乘客
        state.mount = mountId;
        state.mountHits = spec.maxHits || 1;
        state.longfrogProne = false;
        state.passengers = [cur];
        role = 'upgrade';
      } else if (mountId !== cur) {
        // 切换 fish <-> bird
        state.mount = mountId;
        state.mountHits = spec.maxHits || 1;
        state.longfrogProne = false;
        role = 'switch';
      } else {
        role = 'refresh';
      }
    }

    // 骑乘瞬时提速爽感
    var boostKick = role === 'passenger' ? 55 : 75;
    state.speed = Math.min(cfg.MAX_BOOST_SPEED, Math.max(state.speed + boostKick, cfg.BASE_SPEED + (spec.speedBonus || 0) * 0.7));
    if (state.grounded) {
      state.vx = state.speed * Math.cos(state.groundAngle);
      state.vy = state.speed * Math.sin(state.groundAngle);
    } else {
      state.vx = Math.max(state.vx, state.speed * 0.85);
    }

    state.score += 150 * state.combo;
    state.comboTimer = Math.max(state.comboTimer, cfg.COMBO_DECAY_SEC * 0.65);
    syncDerivedFlags(state);

    if (outEvents) {
      outEvents.push({
        type: 'mount_pickup',
        mount: mountId,
        activeMount: state.mount,
        role: role,
        passengers: state.passengers.slice(),
        shieldLayers: getTotalShieldLayers(state),
        x: state.x,
        y: state.y
      });
    }
    return true;
  }

  /**
   * 触发完美落地喷火加速态
   */
  function triggerFlameBoost(state, flips, events) {
    var cfg = getCfg();
    var flipNum = Math.max(1, Math.floor(flips || 1));

    state.combo = Math.min(cfg.MAX_COMBO || 8, state.combo + 1);
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.comboTimer = cfg.COMBO_DECAY_SEC || 8.5;

    var baseDur = cfg.FLAME_DURATION || 2.4;
    var dur = Math.min(
      cfg.FLAME_MAX_DURATION || 4.2,
      baseDur + (flipNum - 1) * (cfg.FLAME_MULTI_BONUS_SEC || 0.6)
    );
    state.flameTimer = Math.max(state.flameTimer, dur);
    state.flameDuration = Math.max(state.flameDuration, dur);

    var tier = 1;
    if (flipNum >= 3 || state.combo >= 6) tier = 3;
    else if (flipNum >= 2 || state.combo >= 3) tier = 2;
    state.flameTier = Math.max(state.flameTier, tier);
    state.isFlame = true;

    var burst = (cfg.FLAME_SPEED_BURST || 190) + (flipNum - 1) * 45 + (state.combo - 1) * 14;
    state.speed = Math.min(cfg.MAX_BOOST_SPEED, Math.max(state.speed, cfg.BASE_SPEED) + burst);

    var trickScore = flipNum * 200 * state.combo;
    state.score += trickScore;
    syncDerivedFlags(state);

    if (Array.isArray(events)) {
      events.push({
        type: 'flame_boost',
        flips: flipNum,
        combo: state.combo,
        flameTier: state.flameTier,
        duration: state.flameTimer,
        speed: state.speed,
        score: trickScore,
        x: state.x,
        y: state.y
      });
    }
  }

  /**
   * 拍地或撞击受损处理：
   * 1. 有叠罗汉乘客 -> 优先弹飞最外层乘客 + 1.0s 无敌
   * 2. 有主坐骑：
   *    - longfrog 首撞 -> 变趴地狂飙形态（保留 +120 提速与背客能力）+ 1.0s 无敌
   *    - 其他坐骑或 longfrog 第 2 撞 -> 弹飞主坐骑 + 1.0s 无敌
   * 3. 空身 -> 进入摔倒翻滚减速态（等待狂点起身）
   */
  function damageOrTumble(state, reason, events) {
    var cfg = getCfg();
    var outEvents = Array.isArray(events) ? events : null;
    var hitInvuln = cfg.MOUNT_HIT_INVULN || 1.0;

    // 无敌保护期间免疫常规障碍撞击；若是不良落地则柔和回正不连环摔倒
    if (state.invulnTimer > 0) {
      if (reason === 'bad_landing') {
        state.angle = state.groundAngle;
        state.angVel = 0;
        state.vx = state.speed * Math.cos(state.groundAngle);
        state.vy = state.speed * Math.sin(state.groundAngle);
      }
      return 'ignored';
    }

    // 层级 1：优先弹飞最外层叠罗汉乘客保命
    if (Array.isArray(state.passengers) && state.passengers.length > 0) {
      var ejectedPassenger = state.passengers.pop();
      state.invulnTimer = hitInvuln;
      state.angle = state.groundAngle;
      state.angVel = 0;
      state.speed = Math.max(cfg.BASE_SPEED * 0.92, state.speed * 0.92);
      state.grounded = false;
      state.launchGraceTimer = 0.07;
      state.vx = state.speed * Math.cos(state.groundAngle);
      state.vy = Math.min(state.speed * Math.sin(state.groundAngle), 0) - 180;
      syncDerivedFlags(state);

      if (outEvents) {
        outEvents.push({
          type: 'mount_lost',
          mount: ejectedPassenger,
          role: 'passenger',
          reason: reason,
          remainingMount: state.mount,
          shieldLayers: getTotalShieldLayers(state),
          x: state.x,
          y: state.y
        });
      }
      return 'passenger_lost';
    }

    // 层级 2：主坐骑吸收撞击
    if (state.mount) {
      var curMount = normalizeMountId(state.mount);

      // 长条奶蛙 2 段耐撞：第 1 撞进入趴地狂飙形态
      if (curMount === 'longfrog' && !state.longfrogProne && state.mountHits > 1) {
        state.longfrogProne = true;
        state.mountHits = 1;
        state.invulnTimer = hitInvuln;
        state.angle = state.groundAngle;
        state.angVel = 0;
        state.speed = Math.max(cfg.BASE_SPEED + 95, state.speed * 0.92);
        state.vx = state.speed * Math.cos(state.groundAngle);
        state.vy = state.speed * Math.sin(state.groundAngle);
        syncDerivedFlags(state);

        if (outEvents) {
          outEvents.push({
            type: 'mount_prone',
            mount: 'longfrog',
            reason: reason,
            shieldLayers: getTotalShieldLayers(state),
            x: state.x,
            y: state.y
          });
        }
        return 'mount_prone';
      }

      // 其他坐骑或长条奶蛙第 2 撞：弹飞脱离，玩家保命获 1.0s 无敌
      var lostMount = curMount;
      state.mount = null;
      state.mountHits = 0;
      state.longfrogProne = false;
      state.invulnTimer = hitInvuln;
      state.angle = state.groundAngle;
      state.angVel = 0;
      state.speed = Math.max(cfg.BASE_SPEED * 0.86, state.speed * 0.86);
      state.grounded = false;
      state.launchGraceTimer = 0.08;
      state.vx = state.speed * Math.cos(state.groundAngle);
      state.vy = Math.min(state.speed * Math.sin(state.groundAngle), 0) - 210;
      syncDerivedFlags(state);

      if (outEvents) {
        outEvents.push({
          type: 'mount_lost',
          mount: lostMount,
          role: 'primary',
          reason: reason,
          remainingMount: null,
          shieldLayers: 0,
          x: state.x,
          y: state.y
        });
      }
      return 'mount_lost';
    }

    // 层级 3：空身摔倒，进入翻滚减速态（狂点 3~4 下闪电起身）
    if (state.tumbled) return 'already_tumbled';

    var tumbleDur = cfg.TUMBLE_DURATION || 1.85;
    state.tumbled = true;
    state.tumbleDuration = tumbleDur;
    state.tumbleTimer = tumbleDur;
    state.tumbleProgress = 0;
    state.tumbleTaps = 0;
    state.tumbleSpinPhase = 0;

    state.combo = 1;
    state.comboTimer = 0;
    state.flameTimer = 0;
    state.flameDuration = 0;
    state.flameTier = 0;
    state.isFlame = false;

    state.grounded = true;
    state.y = state.groundY;
    state.speed = Math.max(150, state.speed * 0.52);
    state.vx = state.speed * Math.cos(state.groundAngle);
    state.vy = state.speed * Math.sin(state.groundAngle);
    state.angVel = 0;
    syncDerivedFlags(state);

    if (outEvents) {
      outEvents.push({
        type: 'tumble',
        reason: reason,
        duration: tumbleDur,
        x: state.x,
        y: state.y
      });
    }
    return 'tumbled';
  }

  /**
   * 外部障碍碰撞快捷入口（供窗口 2/4 主动触发撞石/撞木屋）
   */
  function hitObstacle(state, kind, events) {
    if (!state || state.gameOver) return 'ignored';
    var cfg = getCfg();
    var mStats = syncDerivedFlags(state);
    var outEvents = Array.isArray(events) ? events : null;
    var obstacleType = String(kind || 'rock').toLowerCase();

    if (obstacleType === 'cabin' || obstacleType === 'house') {
      if (state.canSmashCabins || state.isFlame || state.speed > cfg.BASE_SPEED * 1.12) {
        state.speed = Math.min(cfg.MAX_BOOST_SPEED, state.speed + 85);
        state.score += 300 * state.combo;
        if (outEvents) {
          outEvents.push({
            type: 'cabin_smash',
            combo: state.combo,
            x: state.x,
            y: state.y
          });
        }
        return 'smashed';
      }
    }

    if (obstacleType === 'rock' || obstacleType === 'stone' || obstacleType === 'obstacle') {
      if (state.canSmashRocks || state.isFlame || mStats.canSmashRocks) {
        state.speed = Math.min(cfg.MAX_BOOST_SPEED, state.speed + 24);
        state.score += 80 * state.combo;
        if (outEvents) {
          outEvents.push({
            type: 'rock_smash',
            byFlame: state.isFlame,
            mount: state.mount,
            combo: state.combo,
            x: state.x,
            y: state.y
          });
        }
        return 'smashed';
      }
    }

    return damageOrTumble(state, obstacleType, outEvents);
  }

  /**
   * 可选实体集合碰撞扫描（支持数组或 { rocks, mounts, coins, cabins, items } 对象）
   */
  function processEntities(state, entities, events) {
    if (!entities || state.gameOver) return;

    var list = null;
    if (Array.isArray(entities)) {
      list = entities;
    } else if (typeof entities.getActive === 'function') {
      list = entities.getActive();
    } else if (Array.isArray(entities.items)) {
      list = entities.items;
    } else {
      var merged = [];
      var buckets = ['coins', 'beans', 'mounts', 'rocks', 'obstacles', 'cabins'];
      for (var b = 0; b < buckets.length; b++) {
        var arr = entities[buckets[b]];
        if (Array.isArray(arr)) {
          for (var j = 0; j < arr.length; j++) merged.push(arr[j]);
        }
      }
      if (merged.length > 0) list = merged;
    }

    if (!list || list.length === 0) return;

    var px = state.x;
    var py = state.y - 22;
    var pRadius = state.mount === 'jeep' ? 32 : 24;

    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || e.collected || e.destroyed || e.hit || e.dead || e.active === false) continue;
      if (typeof e.x !== 'number' || typeof e.y !== 'number') continue;

      // 粗筛水平距离
      var dx = e.x - px;
      if (dx < -90 || dx > 90) continue;

      var eType = String(e.type || e.kind || '').toLowerCase();
      var eRadius = typeof e.radius === 'number'
        ? e.radius
        : (eType === 'coin' || eType === 'bean' ? 20 : (eType === 'cabin' ? 46 : 26));
      var ey = typeof e.centerY === 'number' ? e.centerY : (e.y - eRadius * 0.5);
      var dy = ey - py;
      var hitDist = pRadius + eRadius;

      if (dx * dx + dy * dy > hitDist * hitDist) continue;

      if (eType === 'coin' || eType === 'bean') {
        e.collected = true;
        var coinScore = 25 * state.combo;
        state.score += coinScore;
        state.comboTimer = Math.max(state.comboTimer, (getCfg().COMBO_DECAY_SEC || 8.5) * 0.5);
        events.push({ type: 'coin', entity: e, score: coinScore, x: e.x, y: e.y });
      } else if (eType === 'mount' || normalizeMountId(e.mountType || e.mount || eType)) {
        var mId = normalizeMountId(e.mountType || e.mount || eType);
        if (mId) {
          e.collected = true;
          pickupMount(state, mId, events);
        }
      } else if (eType === 'rock' || eType === 'stone' || eType === 'obstacle') {
        var res = hitObstacle(state, 'rock', events);
        if (res === 'smashed') {
          e.destroyed = true;
          e.hit = true;
        } else if (res !== 'ignored') {
          e.hit = true;
        }
      } else if (eType === 'cabin' || eType === 'house') {
        var cabRes = hitObstacle(state, 'cabin', events);
        if (cabRes === 'smashed') {
          e.destroyed = true;
          e.hit = true;
        }
      }
    }
  }

  /**
   * 推进一帧完整核心物理（玩家贴坡/腾空/后空翻/摔倒起身 + 泥石流追击 + 可选实体碰撞）
   * @param {Object} state - createState() 创建的状态对象
   * @param {Object} input - { holding: boolean, justPressed: boolean }
   * @param {number} dt - 帧间隔（秒）
   * @param {Object} terrain - NSTerrain 实例
   * @param {Array|Object} [entities] - 可选实体集合
   * @returns {Array} 本帧事件数组 events
   */
  function step(state, input, dt, terrainArg, entities) {
    var events = [];
    if (!state || state.gameOver) return events;

    var cfg = getCfg();
    var terrain = getTerrain(terrainArg);
    if (!terrain || typeof terrain.getHeight !== 'function') return events;

    var maxDt = cfg.MAX_DT || 0.05;
    var safeDt = clamp(Number(dt) || 0, 0, maxDt);
    if (safeDt <= 0) return events;

    var holding = Boolean(input && input.holding);
    var justPressed = Boolean(input && input.justPressed);

    state.time += safeDt;

    // 1. 递减计时器（无敌、火焰、连击衰减、土狼/预输入缓冲）
    if (state.invulnTimer > 0) {
      state.invulnTimer = Math.max(0, state.invulnTimer - safeDt);
    }
    if (state.launchGraceTimer > 0) {
      state.launchGraceTimer = Math.max(0, state.launchGraceTimer - safeDt);
    }
    if (state.flameTimer > 0) {
      state.flameTimer = Math.max(0, state.flameTimer - safeDt);
      if (state.flameTimer <= 0) {
        state.flameTier = 0;
        state.flameDuration = 0;
        state.isFlame = false;
        events.push({ type: 'flame_end', x: state.x, y: state.y });
      }
    }
    if (state.combo > 1 && !state.tumbled) {
      state.comboTimer -= safeDt;
      if (state.comboTimer <= 0) {
        state.combo = Math.max(1, state.combo - 1);
        state.comboTimer = state.combo > 1 ? 3.5 : 0;
      }
    }

    var mStats = syncDerivedFlags(state);
    var gravity = cfg.GRAVITY || 1520;
    var effGravity = gravity * mStats.gravityScale;
    var baseSin = Math.sin(cfg.BASE_ANGLE || Math.atan(cfg.BASE_SLOPE || 0.305));

    // 2. 摔倒翻滚态与狂点快速起身
    if (state.tumbled) {
      state.coyoteTimer = 0;
      state.jumpBufferTimer = 0;
      state.isFlipping = false;
      state.isGliding = false;

      if (justPressed) {
        state.tumbleTaps += 1;
        state.tumbleTimer = Math.max(0, state.tumbleTimer - (cfg.TUMBLE_TAP_REDUCE || 0.48));
        state.tumbleProgress = clamp(1 - state.tumbleTimer / Math.max(0.01, state.tumbleDuration), 0, 1);
        events.push({
          type: 'tumble_tap',
          taps: state.tumbleTaps,
          progress: state.tumbleProgress,
          remaining: state.tumbleTimer,
          x: state.x,
          y: state.y
        });
      }

      state.tumbleTimer = Math.max(0, state.tumbleTimer - safeDt);
      state.tumbleProgress = clamp(1 - state.tumbleTimer / Math.max(0.01, state.tumbleDuration), 0, 1);

      // 沿坡面翻滚减速
      var tAngle = terrain.getAngle(state.x);
      var tumbleDecel = 310 - gravity * Math.sin(tAngle) * 0.22;
      state.speed = Math.max(95, state.speed - Math.max(80, tumbleDecel) * safeDt);
      state.vx = state.speed * Math.cos(tAngle);
      state.vy = state.speed * Math.sin(tAngle);
      state.x += state.vx * safeDt;
      state.groundY = terrain.getHeight(state.x);
      state.groundAngle = terrain.getAngle(state.x);
      state.groundCurvature = terrain.getCurvature(state.x);
      state.y = state.groundY;
      state.altitude = 0;
      state.grounded = true;
      state.tumbleSpinPhase += safeDt * 13.5;
      state.angle = state.groundAngle + state.tumbleSpinPhase;

      // 达成起身条件：恢复滑行 + 0.9s 防二次绊倒保护 + 小推力
      if (state.tumbleTimer <= 0) {
        state.tumbled = false;
        state.tumbleProgress = 1;
        state.invulnTimer = cfg.TUMBLE_RECOVER_INVULN || 0.9;
        state.speed = Math.max(
          state.speed + (cfg.TUMBLE_RECOVER_PUSH || 120),
          cfg.BASE_SPEED * 0.96
        );
        state.angle = state.groundAngle;
        state.angVel = 0;
        state.vx = state.speed * Math.cos(state.groundAngle);
        state.vy = state.speed * Math.sin(state.groundAngle);

        events.push({
          type: 'recover',
          taps: state.tumbleTaps,
          speed: state.speed,
          x: state.x,
          y: state.y
        });
      }
    } else {
      // 3. 常规滑行/腾空输入缓冲（0.14s 预输入 + 0.13s 土狼起跳）
      if (justPressed) {
        state.jumpBufferTimer = cfg.JUMP_BUFFER_TIME || 0.14;
      } else if (state.jumpBufferTimer > 0) {
        state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - safeDt);
      }

      if (state.grounded) {
        state.coyoteTimer = cfg.COYOTE_TIME || 0.13;
      } else if (state.coyoteTimer > 0) {
        state.coyoteTimer = Math.max(0, state.coyoteTimer - safeDt);
      }

      // 执行起跳（贴地或土狼宽容期内）
      if (state.jumpBufferTimer > 0 && (state.grounded || state.coyoteTimer > 0)) {
        var jumpGroundAngle = terrain.getAngle(state.x);
        var jCos = Math.cos(jumpGroundAngle);
        var jSin = Math.sin(jumpGroundAngle);
        var jumpImpulse = (cfg.JUMP_VELOCITY || 615) + mStats.jumpBonus;

        state.grounded = false;
        state.coyoteTimer = 0;
        state.jumpBufferTimer = 0;
        state.launchGraceTimer = 0.07;
        state.airTime = 0;
        state.flipAccumRad = 0;
        state.flipCount = 0;
        state.maxAirAltitude = 0;
        state.isFlipping = false;

        // 保持坡面切向高速，叠加上挑法向跳跃冲量
        var tangentSpeed = Math.max(state.speed, cfg.BASE_SPEED * 0.92);
        state.vx = tangentSpeed * jCos + Math.max(0, jSin) * 85;
        state.vy = Math.min(state.vy, tangentSpeed * jSin) - jumpImpulse;
        state.speed = Math.hypot(state.vx, state.vy);
        state.y = Math.min(state.y, terrain.getHeight(state.x) - 2);

        events.push({
          type: 'jump',
          mount: state.mount,
          speed: state.speed,
          x: state.x,
          y: state.y
        });
      }

      // 4A. 贴地切线物理
      if (state.grounded) {
        var curAngle = terrain.getAngle(state.x);
        var sinA = Math.sin(curAngle);
        var cosA = Math.cos(curAngle);

        // 随距离微涨的基础巡航速度 + 坐骑提速 + 连击加成 + 火焰爆发
        var distSpeedRamp = Math.min(110, (state.distance / 1000) * 32);
        var comboBonus = (state.combo - 1) * 16;
        var flameBonus = state.isFlame ? (150 + state.flameTier * 40) : 0;
        var maxCap = state.isFlame ? cfg.MAX_BOOST_SPEED : Math.min(cfg.MAX_BOOST_SPEED, (cfg.MAX_CRUISE_SPEED || 680) + mStats.speedBonus * 0.5);
        var cruiseSpeed = Math.min(
          maxCap,
          cfg.BASE_SPEED + distSpeedRamp + mStats.speedBonus + comboBonus + flameBonus
        );

        // 坡面切向重力分量 g * sin(angle) 驱动自然加减速，陡坡大俯冲畅快提速
        var slopeDeltaAccel = gravity * (sinA - baseSin) * (sinA >= baseSin ? 1.05 : 0.65);
        var restoreRate = state.speed < cruiseSpeed ? 2.25 : (state.isFlame ? 0.42 : 0.78);
        var accel = slopeDeltaAccel + (cruiseSpeed - state.speed) * restoreRate;

        state.speed = clamp(state.speed + accel * safeDt, cfg.MIN_SPEED || 210, maxCap);
        state.vx = state.speed * cosA;
        state.vy = state.speed * sinA;

        var prevX = state.x;
        state.x += state.vx * safeDt;

        var newGroundY = terrain.getHeight(state.x);
        var newAngle = terrain.getAngle(state.x);
        var newCurv = terrain.getCurvature(state.x);

        state.groundY = newGroundY;
        state.groundAngle = newAngle;
        state.groundCurvature = newCurv;

        // 凸坡顶自然腾空判定：离心需求 v^2 * kappa 超过法向重力分量 g_eff * cos(angle)
        var centripetal = state.speed * state.speed * Math.max(0, newCurv);
        var normalGrav = effGravity * Math.cos(newAngle);
        var launchThreshold = normalGrav * (cfg.CREST_LAUNCH_FACTOR || 0.62);

        if (
          state.x > (terrain.INTRO_LENGTH || 450) &&
          centripetal > launchThreshold &&
          state.speed > cfg.BASE_SPEED * 0.92
        ) {
          state.grounded = false;
          state.coyoteTimer = cfg.COYOTE_TIME || 0.13;
          state.launchGraceTimer = 0.07;
          state.airTime = 0;
          state.flipAccumRad = 0;
          state.flipCount = 0;
          state.maxAirAltitude = 0;
          state.y = newGroundY - 2;
          // 保留切向惯性并附带轻微离坡上挑，防止下一帧误吸附
          state.vy -= 36;
          state.speed = Math.hypot(state.vx, state.vy);

          events.push({
            type: 'crest_launch',
            speed: state.speed,
            curvature: newCurv,
            x: state.x,
            y: state.y
          });
        } else {
          state.y = newGroundY;
          state.altitude = 0;
          state.isFlipping = false;
          state.isGliding = false;
          state.angVel = 0;
          // 身体柔和贴合坡面倾角
          var angleDiffG = normalizeAngle(newAngle - state.angle);
          state.angle += angleDiffG * (1 - Math.exp(-22 * safeDt));
        }

        // 滑行里程微积分
        if (state.x > prevX) {
          state.score += ((state.x - prevX) / (cfg.PIXELS_PER_METER || 18)) * 2 * state.combo;
        }
      } else {
        // 4B. 空中飞行、始祖鸟扑翼滑翔、丝滑后空翻与松手自动对齐
        state.airTime += safeDt;

        // 始祖鸟高空扑翼滑翔（0.42x 重力 + 空中按住可微抬升或高空连翻）
        if (mStats.hasBird && holding) {
          state.isGliding = true;
          state.wingPhase += safeDt * 18;
          // 高空柔和升限衰减，防止无限飙出画面顶部
          var altCeilingFactor = clamp(1 - state.altitude / Math.max(200, mStats.maxCruiseAltitude), 0.15, 1);
          state.vy -= mStats.glideLift * altCeilingFactor * safeDt;
          if (mStats.isBird && state.vy < mStats.maxClimbVy) {
            state.vy = lerp(state.vy, mStats.maxClimbVy, 1 - Math.exp(-10 * safeDt));
          }
        } else {
          state.isGliding = false;
          // 奶鱼空中按住微托举，增强轻盈滑翔感
          if (mStats.primary === 'fish' && holding && mStats.glideLift > 0) {
            state.vy -= mStats.glideLift * safeDt;
          }
        }

        // 应用有效重力
        state.vy += effGravity * safeDt;

        // 始祖鸟松手滑翔柔和限速，避免猛砸地面
        if (mStats.isBird && !holding && mStats.maxGlideFallVy > 0 && state.vy > mStats.maxGlideFallVy) {
          state.vy = lerp(state.vy, mStats.maxGlideFallVy, 1 - Math.exp(-6 * safeDt));
        }

        // 空中极轻阻力，保持水平冲力
        var airDrag = state.isFlame ? 6 : 12;
        state.vx = Math.max(cfg.MIN_SPEED || 210, state.vx - airDrag * safeDt);
        if (state.vx > cfg.MAX_BOOST_SPEED) {
          state.vx = lerp(state.vx, cfg.MAX_BOOST_SPEED, 1 - Math.exp(-4 * safeDt));
        }

        var prevAirX = state.x;
        state.x += state.vx * safeDt;
        state.y += state.vy * safeDt;
        state.speed = Math.hypot(state.vx, state.vy);

        var airGroundY = terrain.getHeight(state.x);
        var airGroundAngle = terrain.getAngle(state.x);
        state.groundY = airGroundY;
        state.groundAngle = airGroundAngle;
        state.groundCurvature = terrain.getCurvature(state.x);
        state.altitude = Math.max(0, airGroundY - state.y);
        if (state.altitude > state.maxAirAltitude) {
          state.maxAirAltitude = state.altitude;
        }

        if (state.x > prevAirX) {
          state.score += ((state.x - prevAirX) / (cfg.PIXELS_PER_METER || 18)) * 2 * state.combo;
        }

        // 后空翻 vs 松手自动向下方坡面角微调对齐
        if (holding && state.airTime > 0.02) {
          state.isFlipping = true;
          var targetFlipVel = (cfg.FLIP_ANG_SPEED || -9.6) * mStats.flipSpeedScale;
          state.angVel = lerp(state.angVel, targetFlipVel, 1 - Math.exp(-36 * safeDt));
          var dTheta = state.angVel * safeDt;
          state.angle += dTheta;
          state.flipAccumRad += Math.abs(dTheta);

          var fullFlips = Math.floor(state.flipAccumRad / TWO_PI);
          if (fullFlips > state.flipCount) {
            var deltaFlips = fullFlips - state.flipCount;
            state.flipCount = fullFlips;
            state.totalFlips += deltaFlips;
            events.push({
              type: 'air_flip',
              flipCount: state.flipCount,
              totalFlips: state.totalFlips,
              altitude: state.altitude,
              x: state.x,
              y: state.y
            });
          }
        } else {
          state.isFlipping = false;
          // 柔和阻尼残余角速度，并自动向下方坡面角微调对齐
          state.angVel *= Math.exp(-14 * safeDt);
          state.angle += state.angVel * safeDt;

          var toSlope = normalizeAngle(airGroundAngle - state.angle);
          var absToSlope = Math.abs(toSlope);
          var levelRate = absToSlope <= 1.45
            ? (cfg.AUTO_LEVEL_SPEED || 3.9)
            : 1.05; // 明显倒立松手时不强行瞬间回正，保留空翻节奏掌控感
          var maxStep = levelRate * safeDt;
          if (absToSlope <= maxStep) {
            state.angle = airGroundAngle;
          } else {
            state.angle += (toSlope > 0 ? 1 : -1) * maxStep;
          }
        }

        // 落地判定
        if (state.launchGraceTimer <= 0 && state.y >= airGroundY) {
          state.y = airGroundY;
          state.altitude = 0;
          state.grounded = true;

          var landingDiff = Math.abs(normalizeAngle(state.angle - airGroundAngle));
          var tolerance = cfg.LANDING_TOLERANCE || 0.62;

          // 若安全着陆且转角已接近完整一圈（在容错夹角内），顺手补计满圈
          var landedFlips = state.flipCount;
          if (landingDiff <= tolerance && state.flipAccumRad >= TWO_PI - tolerance) {
            var credited = Math.floor((state.flipAccumRad + tolerance) / TWO_PI);
            if (credited > landedFlips) {
              state.totalFlips += (credited - landedFlips);
              landedFlips = credited;
              state.flipCount = credited;
            }
          }

          var wasMeaningfulAir = state.airTime >= 0.14;

          if (landingDiff <= tolerance || !wasMeaningfulAir) {
            // 安全顺滑落地：将空中俯冲速度投影到下坡切线，下坡着陆获得丝滑提速！
            var landCos = Math.cos(airGroundAngle);
            var landSin = Math.sin(airGroundAngle);
            var projectedSpeed = state.vx * landCos + state.vy * landSin;
            var landedSpeed = clamp(
              Math.max(state.vx * 0.94, projectedSpeed),
              cfg.MIN_SPEED || 210,
              cfg.MAX_BOOST_SPEED
            );

            state.speed = landedSpeed;
            state.angle = airGroundAngle;
            state.angVel = 0;

            if (landedFlips >= 1) {
              state.lastLandingQuality = 'perfect';
              triggerFlameBoost(state, landedFlips, events);
              events.push({
                type: 'land',
                quality: 'perfect',
                flips: landedFlips,
                combo: state.combo,
                speed: state.speed,
                x: state.x,
                y: state.y
              });
            } else {
              state.lastLandingQuality = 'clean';
              events.push({
                type: 'land',
                quality: 'clean',
                flips: 0,
                combo: state.combo,
                speed: state.speed,
                x: state.x,
                y: state.y
              });
            }

            state.vx = state.speed * landCos;
            state.vy = state.speed * landSin;
          } else {
            // 头朝下 / 夹角过大拍地 -> 优先弹飞最外层坐骑保命，空身则摔倒翻滚
            state.lastLandingQuality = 'tumble';
            damageOrTumble(state, 'bad_landing', events);
          }

          // 重置本次腾空计数
          state.airTime = 0;
          state.flipAccumRad = 0;
          state.flipCount = 0;
          state.maxAirAltitude = 0;
          state.isFlipping = false;
          state.isGliding = false;
        }
      }
    }

    // 5. 可选实体碰撞检测（若调用方传入 entities）
    if (entities) {
      processEntities(state, entities, events);
    }

    // 6. 泥石流追击张力更新（前 300m 0.88x -> 平滑升至 1.02x，橡皮筋上限 780px）
    syncDerivedFlags(state);
    var avalTarget = getAvalancheTargetSpeed(state.distance);
    if (state.tumbled) {
      // 失误摔倒立刻加速轰鸣滚入左屏施压
      avalTarget += (cfg.AVALANCHE_TUMBLE_SURGE || 85);
    }
    state.avalancheSpeed = lerp(state.avalancheSpeed, avalTarget, 1 - Math.exp(-6.0 * safeDt));
    state.avalancheX += state.avalancheSpeed * safeDt;

    var maxLag = cfg.AVALANCHE_MAX_LAG || 780;
    if (state.x - state.avalancheX > maxLag) {
      state.avalancheX = state.x - maxLag;
    }

    state.avalancheY = terrain.getHeight(state.avalancheX);
    var gap = state.x - state.avalancheX;
    state.avalancheGap = gap;

    var warnGap = cfg.AVALANCHE_WARN_GAP || 460;
    var dangerGap = cfg.AVALANCHE_DANGER_GAP || 240;
    var catchGap = cfg.AVALANCHE_CATCH_GAP || 24;

    if (gap >= warnGap) {
      state.avalancheDanger = 0;
      state._avalancheWarned = false;
    } else {
      state.avalancheDanger = clamp(1 - (gap - catchGap) / Math.max(1, warnGap - catchGap), 0, 1);
      if (gap <= dangerGap && !state._avalancheWarned) {
        state._avalancheWarned = true;
        events.push({
          type: 'avalanche_warning',
          gap: gap,
          danger: state.avalancheDanger,
          x: state.avalancheX,
          y: state.avalancheY
        });
      }
    }

    // 吞没判定 -> game_over
    if (gap <= catchGap) {
      state.avalancheDanger = 1;
      state.gameOver = true;
      state.gameOverReason = 'avalanche';
      state.vx = 0;
      state.vy = 0;
      state.speed = 0;
      events.push({
        type: 'game_over',
        reason: 'avalanche',
        distance: state.distance,
        score: Math.floor(state.score),
        maxCombo: state.maxCombo,
        totalFlips: state.totalFlips,
        x: state.x,
        y: state.y
      });
    }

    // 高空/高速动态镜头缩放提示（1.0 贴地 -> 0.62 高空俯瞰）
    var altNorm = clamp((state.altitude - 30) / 360, 0, 1);
    var spdNorm = clamp((state.speed - cfg.BASE_SPEED) / Math.max(1, cfg.MAX_BOOST_SPEED - cfg.BASE_SPEED), 0, 1);
    var targetZoom = clamp(1.0 - Math.pow(altNorm, 0.78) * 0.34 - spdNorm * 0.08, 0.60, 1.0);
    state.cameraZoomHint = lerp(state.cameraZoomHint, targetZoom, 1 - Math.exp(-(targetZoom < state.cameraZoomHint ? 4.5 : 2.2) * safeDt));

    return events;
  }

  var NSPhysics = {
    createState: createState,
    step: step,

    // 坐骑、火焰、障碍与查询辅助接口（供窗口 2/3/4 直接对接）
    pickupMount: pickupMount,
    hitObstacle: hitObstacle,
    damageOrTumble: damageOrTumble,
    triggerFlameBoost: triggerFlameBoost,
    resolveMountStats: resolveMountStats,
    getTotalShieldLayers: getTotalShieldLayers,
    getAvalancheTargetSpeed: getAvalancheTargetSpeed
  };

  global.NSPhysics = NSPhysics;
})(typeof window !== 'undefined' ? window : globalThis);
