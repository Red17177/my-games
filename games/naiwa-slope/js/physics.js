(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // 相机彻底水平不旋转（0°）
  var CAM_MIN_ANGLE_DEG = 0;
  var CAM_MAX_ANGLE_DEG = 0;

  // 3 档喷火加速定义（全部赋予短暂无敌撞碎石头 invincibleRocks = true）
  var FLAME_TIERS = {
    0: { tier: 0, type: 'none', name: '',         speedBonus: 0,   speedMult: 1.00, duration: 0,   invincibleRocks: false, smashCabins: false },
    1: { tier: 1, type: 'blue', name: '蓝焰加速!', speedBonus: 145, speedMult: 1.16, duration: 1.8, invincibleRocks: true,  smashCabins: false },
    2: { tier: 2, type: 'gold', name: '金焰疾驰!', speedBonus: 190, speedMult: 1.25, duration: 2.8, invincibleRocks: true,  smashCabins: true  },
    3: { tier: 3, type: 'red',  name: '火焰狂飙!', speedBonus: 245, speedMult: 1.34, duration: 4.2, invincibleRocks: true,  smashCabins: true  }
  };

  var DEFAULT_MUDSLIDE_STEPS = [
    { distM: 0, ratio: 0.88 },
    { distM: 1000, ratio: 0.96 },
    { distM: 2500, ratio: 1.01 },
    { distM: 5000, ratio: 1.05 }
  ];

  function getConfig() {
    return global.SlopeConfig || null;
  }

  function getTerrain(terrainArg) {
    return terrainArg || global.SlopeTerrain || null;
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

  function normalizeAngleRad(rad) {
    var a = rad % TWO_PI;
    if (a > Math.PI) a -= TWO_PI;
    if (a < -Math.PI) a += TWO_PI;
    return a;
  }

  function normalizeMountKey(mountId) {
    if (!mountId || mountId === 'none') return null;
    var s = String(mountId).toLowerCase();
    if (s === 'milk_fish' || s === 'milkfish' || s === 'fish' || s === 'naifish') return 'milk_fish';
    if (s === 'long_naiwa' || s === 'longfrog' || s === 'long_frog' || s === 'longnaiwa') return 'long_naiwa';
    if (s === 'archaeopteryx' || s === 'bird' || s === 'arch' || s === 'shizuniao') return 'archaeopteryx';
    if (s === 'yellow_atv' || s === 'jeep' || s === 'atv' || s === 'car' || s === 'offroad') return 'yellow_atv';
    return null;
  }

  function getPhysicsCfg() {
    var cfg = getConfig();
    var p = (cfg && cfg.PHYSICS) || {};
    var backflipDeg = typeof p.backflipDegPerSec === 'number' ? p.backflipDegPerSec : 525;
    return {
      gravity: p.gravity || 1260,
      jumpVelocity: p.jumpVelocity || 625,
      jumpHoldGravityScale: typeof p.jumpHoldGravityScale === 'number' ? p.jumpHoldGravityScale : 0.82,
      coyoteTime: typeof p.coyoteTime === 'number' ? p.coyoteTime : 0.13,
      jumpBufferTime: typeof p.jumpBufferTime === 'number' ? p.jumpBufferTime : 0.14,
      backflipDegPerSec: backflipDeg,
      backflipAngularSpeed: p.backflipAngularSpeed || (backflipDeg * DEG_TO_RAD),
      backflipCompleteDeg: typeof p.backflipCompleteDeg === 'number' ? p.backflipCompleteDeg : 305,
      safeLandingAngleDeg: typeof p.safeLandingAngleDeg === 'number' ? p.safeLandingAngleDeg : 56,
      baseSpeed: p.baseSpeed || 390,
      minSpeed: p.minSpeed || 230,
      maxBaseSpeed: p.maxBaseSpeed || 560,
      maxSpeed: p.maxSpeed || p.maxBaseSpeed || 560,
      maxBoostSpeed: p.maxBoostSpeed || 840,
      baseSpeedRampPer1000m: typeof p.baseSpeedRampPer1000m === 'number' ? p.baseSpeedRampPer1000m : 42,
      slopeGravityAccel: p.slopeGravityAccel || 520,
      uphillDrag: p.uphillDrag || 210,
      groundDrag: typeof p.groundDrag === 'number' ? p.groundDrag : 38,
      airDrag: typeof p.airDrag === 'number' ? p.airDrag : 10,
      landingBoostSpeed: typeof p.landingBoostSpeed === 'number' ? p.landingBoostSpeed : 145,
      tumbleFriction: p.tumbleFriction || 300,
      tumbleTapProgress: typeof p.tumbleTapProgress === 'number' ? p.tumbleTapProgress : 0.30,
      tumbleAutoRecoverSec: p.tumbleAutoRecoverSec || 2.0,
      recoverInvulnSec: typeof p.recoverInvulnSec === 'number' ? p.recoverInvulnSec : 0.9,
      recoverBoostSpeed: typeof p.recoverBoostSpeed === 'number' ? p.recoverBoostSpeed : 95,
      cameraMinAngleDeg: 0,
      cameraMaxAngleDeg: 0
    };
  }

  function getComboCfg() {
    var cfg = getConfig();
    var c = (cfg && cfg.COMBO) || {};
    return {
      minMultiplier: c.minMultiplier || 1,
      maxMultiplier: c.maxMultiplier || 8,
      speedBonusPerTier: typeof c.speedBonusPerTier === 'number' ? c.speedBonusPerTier : 0.036,
      comboDecaySec: c.comboDecaySec || 8.5,
      boostMeterMax: c.boostMeterMax || 100,
      boostMeterPerBean: c.boostMeterPerBean || 8,
      boostMeterPerArc: c.boostMeterPerArc || 28,
      boostMeterPerCabin: c.boostMeterPerCabin || 35,
      flameTriggerMultiplier: c.flameTriggerMultiplier || 6
    };
  }

  function getMudslideCfg() {
    var cfg = getConfig();
    var m = (cfg && cfg.MUDSLIDE) || {};
    return {
      startOffsetPx: typeof m.startOffsetPx === 'number' ? m.startOffsetPx : -420,
      maxLagDistPx: m.maxLagDistPx || 760,
      warningDistPx: m.warningDistPx || 460,
      dangerDistPx: m.dangerDistPx || 240,
      catchMarginPx: m.catchMarginPx || 24,
      speedSteps: (Array.isArray(m.speedSteps) && m.speedSteps.length >= 2) ? m.speedSteps : DEFAULT_MUDSLIDE_STEPS
    };
  }

  /**
   * 泥石流阶梯升温速度倍率（平滑插值）：
   * 0m -> 0.88x，1000m -> 0.96x，2500m -> 1.01x，5000m+ -> 1.05x
   */
  function getMudslideSpeedRatio(distM) {
    var mCfg = getMudslideCfg();
    var steps = mCfg.speedSteps;
    var d = Math.max(0, Number(distM) || 0);

    if (d <= steps[0].distM) return steps[0].ratio;
    var last = steps[steps.length - 1];
    if (d >= last.distM) return last.ratio;

    for (var i = 0; i < steps.length - 1; i++) {
      var a = steps[i];
      var b = steps[i + 1];
      if (d >= a.distM && d <= b.distM) {
        var t = smoothstep01((d - a.distM) / Math.max(1, b.distM - a.distM));
        return lerp(a.ratio, b.ratio, t);
      }
    }
    return last.ratio;
  }

  /**
   * 计算当前距离对应的基础滑行速度（390 px/s 起步，随距离递增至 560 px/s）
   */
  function getCurrentBaseSpeed(distM) {
    var pCfg = getPhysicsCfg();
    var d = Math.max(0, Number(distM) || 0);
    return Math.min(
      pCfg.maxBaseSpeed,
      pCfg.baseSpeed + (d / 1000) * pCfg.baseSpeedRampPer1000m
    );
  }

  /**
   * 汇总当前坐骑、趴姿状态与乘客的物理操控参数
   */
  function resolveMountPhysics(player) {
    var cfg = getConfig();
    var canonical = normalizeMountKey(player && player.mount);
    var base = (cfg && cfg.BASE_RIDER) || {
      speedMult: 1.0,
      proneSpeedMult: 1.0,
      shields: 0,
      maxHits: 0,
      gravityScale: 1.0,
      glideFactor: 0.0,
      jumpMult: 1.0,
      flipSpeedMult: 1.0,
      canSmashRocks: false,
      canSmashCabins: false
    };

    var spec = canonical && cfg && cfg.MOUNTS && cfg.MOUNTS[canonical]
      ? cfg.MOUNTS[canonical]
      : base;

    var passengerCount = (player && Array.isArray(player.passengers)) ? player.passengers.length : 0;
    var hasArchPassenger = false;
    if (passengerCount > 0) {
      for (var i = 0; i < player.passengers.length; i++) {
        if (normalizeMountKey(player.passengers[i]) === 'archaeopteryx') {
          hasArchPassenger = true;
          break;
        }
      }
    }

    var isArchaeopteryx = canonical === 'archaeopteryx';
    var isLongNaiwa = canonical === 'long_naiwa';
    var isAtv = canonical === 'yellow_atv';
    var isProne = Boolean(isLongNaiwa && player && player.longNaiwaProne);
    var canGlide = isArchaeopteryx || hasArchPassenger;
    var maxHits = canonical ? (spec.maxHits || spec.shields || 1) : 0;

    var baseSpeedMult = isProne
      ? (spec.proneSpeedMult || 1.22)
      : (spec.speedMult || 1.0);

    return {
      mountKey: canonical,
      isArchaeopteryx: isArchaeopteryx,
      isLongNaiwa: isLongNaiwa,
      isLongNaiwaProne: isProne,
      isAtv: isAtv,
      canGlide: canGlide,
      canSmashRocks: Boolean(spec.canSmashRocks),
      canSmashCabins: Boolean(spec.canSmashCabins),
      maxHits: maxHits,
      speedMult: baseSpeedMult * (1 + Math.min(3, passengerCount) * 0.03),
      jumpMult: spec.jumpMult || 1.0,
      gravityScale: isArchaeopteryx
        ? (spec.gravityScale || 0.56)
        : (hasArchPassenger ? (spec.gravityScale || 1.0) * 0.86 : (spec.gravityScale || 1.0)),
      glideFactor: isArchaeopteryx
        ? (spec.glideFactor || 0.72)
        : (hasArchPassenger ? 0.30 : (spec.glideFactor || 0)),
      flapLift: spec.flapLift || 340,
      flipSpeedMult: spec.flipSpeedMult || 1.0
    };
  }

  /**
   * 同步坐骑切换与二段状态
   */
  function syncMountStamina(player, mountPhys) {
    if (!player) return;
    var key = mountPhys.mountKey;
    if (!key) {
      player.mount = null;
      player._trackedMount = null;
      player.mountHits = 0;
      player.maxMountHits = 0;
      player.longNaiwaProne = false;
      return;
    }
    if (player._trackedMount !== key) {
      player._trackedMount = key;
      player.maxMountHits = mountPhys.maxHits;
      if (key === 'long_naiwa') {
        player.mountHits = player.longNaiwaProne ? 1 : mountPhys.maxHits;
      } else {
        player.longNaiwaProne = false;
        player.mountHits = mountPhys.maxHits;
      }
    }
  }

  /**
   * 同步玩家火焰状态标记（3 档火焰均赋予 invincibleRocks = true）
   */
  function syncFlameFlags(player) {
    var tier = player.flameTier || 0;
    var active = tier > 0 && player.flameTimer > 0;
    if (!active) {
      player.flameTier = 0;
      player.flameType = 'none';
      player.flameTimer = 0;
      player.flameMaxDuration = 0;
      player.boostTier = 0;
      player.boostLevel = 0;
      player.flameActive = false;
      player.isFlame = false;
      player.onFire = false;
      player.invincibleRocks = false;
      return;
    }
    var def = FLAME_TIERS[tier] || FLAME_TIERS[1];
    player.flameType = def.type;
    player.boostTier = tier;
    player.boostLevel = tier;
    player.flameActive = tier >= 1;
    player.isFlame = tier >= 1;
    player.onFire = tier >= 3;
    player.invincibleRocks = Boolean(def.invincibleRocks);
  }

  // ==================== 相机恒定水平（0° 不旋转） ====================

  function getCameraAngle() {
    return 0;
  }

  function getCameraAngleDeg() {
    return 0;
  }

  // ==================== 状态工厂 ====================

  function createPlayerState(terrainArg) {
    var terrain = getTerrain(terrainArg);
    var pCfg = getPhysicsCfg();
    var cCfg = getComboCfg();
    var startX = (terrain && typeof terrain.CABIN_START_X === 'number') ? terrain.CABIN_START_X : 280;
    var startY = terrain && typeof terrain.getGroundY === 'function' ? terrain.getGroundY(startX) : 340;
    var startAngle = terrain && typeof terrain.getSlopeAngle === 'function' ? terrain.getSlopeAngle(startX) : 0;

    return {
      x: startX,
      y: startY,
      vx: pCfg.baseSpeed,
      vy: 0,
      speed: pCfg.baseSpeed,
      angle: startAngle,
      angularVel: 0,

      // 画面彻底水平（0°）
      cameraAngle: 0,
      cameraAngleDeg: 0,

      grounded: true,
      altitude: 0,
      distanceM: 0,
      maxAltitudeInAir: 0,

      // 单指起跳与后空翻状态
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      airTime: 0,
      flipAccumRad: 0,
      airFlips: 0,
      totalFlips: 0,
      isFlipping: false,

      // 始祖鸟滑翔 / 俯冲状态
      isGliding: false,
      isDiving: false,
      flapPhase: 0,

      // 连击倍率、金币加速槽与 3 档火焰状态
      multiplier: 1,
      maxMultiplier: 1,
      comboIdleTimer: 0,
      boostMeter: 0,
      boostMeterMax: cCfg.boostMeterMax,
      flameTier: 0,
      flameType: 'none',
      flameTimer: 0,
      flameMaxDuration: 0,
      boostTier: 0,
      boostLevel: 0,
      flameActive: false,
      isFlame: false,
      onFire: false,
      invincibleRocks: false,

      // 摔倒翻滚与狂点爬起状态
      tumbled: false,
      tumbleProgress: 0,
      tumbleTapCount: 0,
      tumbleBounce: 0,
      invulnTimer: 0,

      // 坐骑与二段护盾状态
      mount: null,
      _trackedMount: null,
      mountHits: 0,
      maxMountHits: 0,
      longNaiwaProne: false,
      passengers: [],

      // 生存状态
      dead: false,
      sleeping: false
    };
  }

  function createMudslideState(player, terrainArg) {
    var terrain = getTerrain(terrainArg);
    var mCfg = getMudslideCfg();
    var pCfg = getPhysicsCfg();
    var px = player ? player.x : ((terrain && terrain.CABIN_START_X) || 280);
    var mx = px + mCfg.startOffsetPx;
    var my = terrain && typeof terrain.getGroundY === 'function' ? terrain.getGroundY(mx) : 340;
    var gapPx = Math.max(0, px - mx);
    var ppm = (getConfig() && getConfig().CANVAS && getConfig().CANVAS.pixelsPerMeter) || 18;
    var initTarget = pCfg.baseSpeed * getMudslideSpeedRatio(0);

    return {
      x: mx,
      y: my,
      speed: initTarget * 0.92,
      targetSpeed: initTarget,
      gapPx: gapPx,
      gapMeters: gapPx / ppm,
      dangerRatio: 0,
      warningLevel: 'safe',
      offscreen: false,
      engulfed: false,
      wavePhase: 0
    };
  }

  // ==================== 外部触发与核心动作 API ====================

  /**
   * 施加喷火加速（蓝焰 tier1 1.8s / 金焰 tier2 2.8s / 红焰 tier3 4.2s），3 档全赋 invincibleRocks = true
   */
  function applyFlameBoost(player, tier, customDuration) {
    if (!player) return null;
    var clampedTier = clamp(Math.floor(Number(tier) || 1), 1, 3);
    var def = FLAME_TIERS[clampedTier];
    var prevTier = (player.flameTimer > 0) ? (player.flameTier || 0) : 0;
    var nextTier = Math.max(prevTier, clampedTier);
    var nextDef = FLAME_TIERS[nextTier];

    var duration = (typeof customDuration === 'number' && customDuration > 0)
      ? customDuration
      : nextDef.duration;

    player.flameTier = nextTier;
    player.flameTimer = Math.max(player.flameTimer || 0, duration);
    player.flameMaxDuration = Math.max(player.flameMaxDuration || 0, duration);

    var pCfg = getPhysicsCfg();
    var boostAdd = Math.max(pCfg.landingBoostSpeed, def.speedBonus);
    player.vx = Math.min(pCfg.maxBoostSpeed, Math.max(player.vx || 0, pCfg.baseSpeed) + boostAdd);
    syncFlameFlags(player);
    return nextDef;
  }

  /**
   * 金币加速槽充能 API：满 100 自动清零并触发 tier1 喷火加速 + 推入 { type: 'meter_boost' }
   */
  function addBoostMeter(player, amount, events) {
    var cCfg = getComboCfg();
    var maxVal = cCfg.boostMeterMax || 100;
    if (!player || player.dead) {
      return { meter: 0, max: maxVal, triggered: false };
    }

    var gain = Math.max(0, Number(amount) || 0);
    var cur = typeof player.boostMeter === 'number' && isFinite(player.boostMeter) ? player.boostMeter : 0;
    player.boostMeterMax = maxVal;
    player.boostMeter = cur + gain;

    if (player.boostMeter >= maxVal) {
      player.boostMeter = 0;
      var flameDef = applyFlameBoost(player, 1);
      if (Array.isArray(events)) {
        events.push({
          type: 'meter_boost',
          flameTier: flameDef ? flameDef.tier : 1,
          flameType: flameDef ? flameDef.type : 'blue',
          flameName: flameDef ? flameDef.name : '蓝焰加速!',
          invincibleRocks: true,
          x: player.x,
          y: player.y
        });
      }
      return { meter: 0, max: maxVal, triggered: true };
    }

    return { meter: player.boostMeter, max: maxVal, triggered: false };
  }

  /**
   * 施加瞬时速度冲量
   */
  function applyImpulse(player, dvx, dvy) {
    if (!player || player.dead) return;
    var pCfg = getPhysicsCfg();
    if (typeof dvx === 'number' && isFinite(dvx)) {
      player.vx = clamp(player.vx + dvx, 40, pCfg.maxBoostSpeed);
    }
    if (typeof dvy === 'number' && isFinite(dvy)) {
      player.vy += dvy;
      if (dvy < -60) {
        player.grounded = false;
        player.coyoteTimer = 0;
      }
    }
  }

  /**
   * 进入摔倒翻滚状态（大角度拍地或空身受击）
   */
  function triggerTumble(player, reason, events, force) {
    if (!player || player.dead) return false;
    if (!force) {
      if (player.tumbled || player.invulnTimer > 0 || player.invincibleRocks) return false;
    } else if (player.tumbled) {
      return false;
    }

    player.tumbled = true;
    player.tumbleProgress = 0;
    player.tumbleTapCount = 0;
    player.tumbleBounce = 1.0;
    player.isFlipping = false;
    player.isGliding = false;
    player.isDiving = false;
    player.flipAccumRad = 0;
    player.airFlips = 0;

    // 摔倒重置倍率与火焰
    player.multiplier = 1;
    player.comboIdleTimer = 0;
    player.flameTier = 0;
    player.flameTimer = 0;
    syncFlameFlags(player);

    // 速度骤降并滑滚
    player.vx = Math.max(120, (player.vx || 0) * 0.44);
    player.vy = -105;
    player.angularVel = 9.5;

    if (Array.isArray(events)) {
      events.push({
        type: 'tumble',
        reason: reason || 'bad_landing',
        x: player.x,
        y: player.y
      });
    }
    return true;
  }

  /**
   * 统一受击与坐骑护盾二段 API：
   * 1. 有乘客 -> 弹出最外层乘客（passengers.pop()），0.75s 无敌 + 小跳，不摔倒；
   * 2. 无乘客且骑 long_naiwa 且 !longNaiwaProne -> 变为趴姿冲刺（longNaiwaProne = true），0.75s 无敌，不摔倒，推入 long_naiwa_prone；
   * 3. 其余有坐骑（奶鱼 / 趴姿长条奶蛙 / 始祖鸟 / 空载越野车）-> 甩掉主坐骑，0.75s 无敌 + 小跳，不摔倒；
   * 4. 空身 -> 调用 triggerTumble 进入摔倒滚地。
   */
  function damageMountOrTumble(player, reason, events) {
    if (!player || player.dead) {
      return { outcome: 'none', lost: false, lostType: null, wasPassenger: false, tumbled: false };
    }
    var hitReason = reason || 'obstacle';

    // 1. 有乘客：弹出最外层乘客
    if (Array.isArray(player.passengers) && player.passengers.length > 0) {
      var lostPassenger = player.passengers.pop();
      player.invulnTimer = Math.max(player.invulnTimer || 0, 0.75);
      player.vy = Math.min(player.vy || 0, -210);
      player.grounded = false;
      player.coyoteTimer = 0;

      if (Array.isArray(events)) {
        events.push({
          type: 'mount_damaged',
          lostType: lostPassenger,
          wasPassenger: true,
          reason: hitReason,
          x: player.x,
          y: player.y
        });
      }
      return {
        outcome: 'passenger_ejected',
        lost: true,
        lostType: lostPassenger,
        wasPassenger: true,
        tumbled: false
      };
    }

    var canonical = normalizeMountKey(player.mount);

    // 2. 无乘客且骑长条奶蛙且尚未进入趴姿：进入二段趴姿冲刺（proneSpeedMult: 1.22），不摔倒
    if (canonical === 'long_naiwa' && !player.longNaiwaProne) {
      player.longNaiwaProne = true;
      player.mountHits = 1;
      player.invulnTimer = Math.max(player.invulnTimer || 0, 0.75);

      if (Array.isArray(events)) {
        events.push({
          type: 'long_naiwa_prone',
          mount: 'long_naiwa',
          reason: hitReason,
          x: player.x,
          y: player.y
        });
      }
      return {
        outcome: 'long_naiwa_prone',
        lost: false,
        lostType: null,
        wasPassenger: false,
        tumbled: false
      };
    }

    // 3. 其余有坐骑（奶鱼 / 趴姿长条奶蛙 / 始祖鸟 / 空载越野车）：甩掉主坐骑，0.75s 无敌 + 小跳，不摔倒
    if (canonical) {
      var lostMount = canonical;
      player.mount = null;
      player._trackedMount = null;
      player.mountHits = 0;
      player.maxMountHits = 0;
      player.longNaiwaProne = false;
      player.invulnTimer = Math.max(player.invulnTimer || 0, 0.75);
      player.vy = Math.min(player.vy || 0, -220);
      player.grounded = false;
      player.coyoteTimer = 0;

      if (Array.isArray(events)) {
        events.push({
          type: 'mount_damaged',
          lostType: lostMount,
          wasPassenger: false,
          reason: hitReason,
          x: player.x,
          y: player.y
        });
      }
      return {
        outcome: 'mount_ejected',
        lost: true,
        lostType: lostMount,
        wasPassenger: false,
        tumbled: false
      };
    }

    // 4. 空身：摔倒滚地
    var didTumble = triggerTumble(player, hitReason, events, true);
    return {
      outcome: 'tumble',
      lost: false,
      lostType: null,
      wasPassenger: false,
      tumbled: Boolean(didTumble || player.tumbled)
    };
  }

  /**
   * 兼容旧接口 damageMount(player, events)
   */
  function damageMount(player, events) {
    return damageMountOrTumble(player, 'obstacle', events);
  }

  /**
   * 摔倒期间狂点屏幕/空格：每次 +30% 进度（3~4 下秒起）
   */
  function tapRecover(player, events) {
    if (!player || !player.tumbled || player.dead) return false;
    var pCfg = getPhysicsCfg();
    player.tumbleTapCount += 1;
    player.tumbleProgress = clamp(player.tumbleProgress + pCfg.tumbleTapProgress, 0, 1);
    player.tumbleBounce = 1.0;
    player.vx = Math.max(player.vx, 165);

    if (Array.isArray(events)) {
      events.push({
        type: 'recover_tap',
        progress: player.tumbleProgress,
        taps: player.tumbleTapCount
      });
    }

    if (player.tumbleProgress >= 1) {
      finishRecover(player, events);
    }
    return true;
  }

  function finishRecover(player, events) {
    var pCfg = getPhysicsCfg();
    var safeCruise = getCurrentBaseSpeed(player.distanceM || 0);
    var boostPush = pCfg.recoverBoostSpeed;
    player.tumbled = false;
    player.tumbleProgress = 0;
    player.tumbleTapCount = 0;
    player.tumbleBounce = 0;
    player.invulnTimer = pCfg.recoverInvulnSec;
    player.vx = clamp(Math.max(player.vx + boostPush, safeCruise + boostPush), safeCruise, pCfg.maxBoostSpeed);
    player.vy = -210;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.angularVel = 0;

    if (Array.isArray(events)) {
      events.push({
        type: 'recovered',
        x: player.x,
        y: player.y
      });
    }
  }

  // ==================== 起跳与丝滑着陆结算 ====================

  function executeJump(player, slopeAngle, mountPhys, events) {
    var pCfg = getPhysicsCfg();
    var jumpPower = pCfg.jumpVelocity * mountPhys.jumpMult;

    // 沿坡面法向 + 切向助推起跳，响应干脆不粘滞
    var nx = Math.sin(slopeAngle);
    var ny = -Math.cos(slopeAngle);
    player.vy = ny * jumpPower;
    player.vx = Math.min(pCfg.maxBoostSpeed, player.vx + Math.max(22, nx * jumpPower * 0.24));

    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.airTime = 0;
    player.flipAccumRad = 0;
    player.airFlips = 0;
    player.maxAltitudeInAir = 0;
    player.isFlipping = false;
    player.isGliding = false;
    player.isDiving = false;

    if (Array.isArray(events)) {
      events.push({
        type: 'jump',
        mount: mountPhys.mountKey,
        mountKey: mountPhys.mountKey,
        x: player.x,
        y: player.y
      });
    }
  }

  function resolveLanding(player, slopeAngle, mountPhys, events) {
    var pCfg = getPhysicsCfg();
    var cCfg = getComboCfg();

    var angleDiffRad = Math.abs(normalizeAngleRad(player.angle - slopeAngle));
    var angleDiffDeg = angleDiffRad * RAD_TO_DEG;

    var wasDiving = player.isDiving && mountPhys.isArchaeopteryx;
    var prevAirTime = player.airTime;

    player.grounded = true;
    player.coyoteTimer = pCfg.coyoteTime;
    player.angularVel = 0;
    player.isFlipping = false;
    player.isGliding = false;
    player.isDiving = false;

    if (player.tumbled) {
      player.vy = 0;
      return;
    }

    var safeLanding = angleDiffDeg <= pCfg.safeLandingAngleDeg || player.invulnTimer > 0 || player.invincibleRocks;

    if (!safeLanding) {
      triggerTumble(player, 'bad_landing', events, false);
      return;
    }

    // 宽容补圈：剩余旋转 >= 305° 计满一圈
    var totalFlips = player.airFlips;
    var remDeg = (player.flipAccumRad * RAD_TO_DEG) - (totalFlips * 360);
    if (remDeg >= pCfg.backflipCompleteDeg) {
      totalFlips += 1;
      player.totalFlips += 1;
    }

    // 顺坡保留下冲动量（凹谷着陆越陡越爽快）
    var downImpact = Math.max(0, player.vy);
    var slopeTransfer = downImpact * Math.max(0.08, Math.sin(Math.max(0, slopeAngle)) * 0.42);
    if (wasDiving) {
      slopeTransfer += downImpact * 0.26;
    }
    player.vx = clamp(player.vx + slopeTransfer, pCfg.minSpeed, pCfg.maxBoostSpeed);
    player.vy = Math.tan(slopeAngle) * player.vx;
    player.angle = slopeAngle;

    if (totalFlips >= 1) {
      var prevMult = player.multiplier;
      player.multiplier = Math.min(cCfg.maxMultiplier, player.multiplier + totalFlips);
      if (player.multiplier > player.maxMultiplier) {
        player.maxMultiplier = player.multiplier;
      }
      player.comboIdleTimer = 0;

      // 蓝焰 tier1 (1.8s) / 金焰 tier2 (2.8s) / 红焰 tier3 (4.2s)
      var targetTier = 1;
      if (totalFlips >= 3 || player.multiplier >= cCfg.flameTriggerMultiplier) {
        targetTier = 3;
      } else if (totalFlips >= 2 || player.multiplier >= 4) {
        targetTier = 2;
      }

      var flameDef = applyFlameBoost(player, targetTier);

      if (Array.isArray(events)) {
        events.push({
          type: 'perfect_landing',
          flips: totalFlips,
          prevMultiplier: prevMult,
          multiplier: player.multiplier,
          flameTier: flameDef.tier,
          flameType: flameDef.type,
          flameName: flameDef.name,
          invincibleRocks: flameDef.invincibleRocks,
          angleDiffDeg: angleDiffDeg,
          x: player.x,
          y: player.y
        });

        if (flameDef.tier === 3) {
          events.push({
            type: 'flame_rush',
            flameTier: 3,
            flameType: 'red',
            multiplier: player.multiplier,
            x: player.x,
            y: player.y
          });
        }
      }
    } else if (wasDiving && prevAirTime > 0.30) {
      // 始祖鸟低头俯冲落地加速，亦可触发蓝焰冲刺
      var diveFlame = applyFlameBoost(player, 1, 1.4);
      if (Array.isArray(events)) {
        events.push({
          type: 'dive_landing',
          flameTier: diveFlame.tier,
          flameType: diveFlame.type,
          x: player.x,
          y: player.y
        });
      }
    } else if (prevAirTime > 0.25 && Array.isArray(events)) {
      events.push({
        type: 'soft_landing',
        x: player.x,
        y: player.y
      });
    }

    player.flipAccumRad = 0;
    player.airFlips = 0;
    player.airTime = 0;
    player.maxAltitudeInAir = 0;
  }

  // ==================== 空中后空翻旋转助手（零延迟顺滑加速） ====================

  function advanceBackflipSpin(player, dt, pCfg, mountPhys, events) {
    player.isFlipping = true;
    var targetAngVel = -pCfg.backflipAngularSpeed * mountPhys.flipSpeedMult;
    var spinAlpha = 1 - Math.exp(-46 * dt);
    player.angularVel = lerp(player.angularVel, targetAngVel, spinAlpha);

    var dAngle = player.angularVel * dt;
    player.angle += dAngle;
    player.flipAccumRad += Math.abs(dAngle);

    var reachedFlips = Math.floor(player.flipAccumRad / TWO_PI);
    if (reachedFlips > player.airFlips) {
      var gained = reachedFlips - player.airFlips;
      player.airFlips = reachedFlips;
      player.totalFlips += gained;
      if (Array.isArray(events)) {
        events.push({
          type: 'flip_midair',
          airFlips: player.airFlips,
          totalFlips: player.totalFlips,
          x: player.x,
          y: player.y
        });
      }
    }
  }

  // ==================== 玩家单步物理推进 ====================

  function stepPlayer(player, input, dt, terrainArg, events) {
    if (!player || player.dead) return events;
    var terrain = getTerrain(terrainArg);
    var pCfg = getPhysicsCfg();
    var cCfg = getComboCfg();
    var mountPhys = resolveMountPhysics(player);
    syncMountStamina(player, mountPhys);

    var held = Boolean(input && input.held);
    var justPressed = Boolean(input && input.justPressed);
    var tapCount = (input && typeof input.tapCount === 'number' && input.tapCount > 0)
      ? Math.floor(input.tapCount)
      : (justPressed ? 1 : 0);

    // 1. 计时器衰减
    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }

    if (player.flameTimer > 0) {
      player.flameTimer = Math.max(0, player.flameTimer - dt);
      syncFlameFlags(player);
    }

    // 倍率闲置回落
    if (player.multiplier > cCfg.minMultiplier && player.flameTimer <= 0 && !player.tumbled) {
      player.comboIdleTimer += dt;
      if (player.comboIdleTimer >= cCfg.comboDecaySec) {
        player.comboIdleTimer = cCfg.comboDecaySec * 0.55;
        player.multiplier = Math.max(cCfg.minMultiplier, player.multiplier - 1);
      }
    }

    if (player.tumbleBounce > 0) {
      player.tumbleBounce = Math.max(0, player.tumbleBounce - dt * 4.5);
    }

    // 2. 摔倒状态：狂点 3~4 下闪电起身 + 自动起身兜底
    if (player.tumbled) {
      for (var t = 0; t < tapCount; t++) {
        tapRecover(player, events);
        if (!player.tumbled) break;
      }

      if (player.tumbled) {
        player.tumbleProgress = clamp(player.tumbleProgress + dt / pCfg.tumbleAutoRecoverSec, 0, 1);
        if (player.tumbleProgress >= 1) {
          finishRecover(player, events);
        }
      }
    }

    // 3. 预输入跳跃缓冲（0.14s）
    if (!player.tumbled) {
      if (justPressed) {
        player.jumpBufferTimer = pCfg.jumpBufferTime;
      } else if (player.jumpBufferTimer > 0) {
        player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
      }
    }

    var sampleNow = terrain && typeof terrain.sample === 'function'
      ? terrain.sample(player.x)
      : { y: 340, slope: 0.30, angle: Math.atan(0.30) };
    var slopeAngle = sampleNow.angle;

    // 4. 起跳判定（贴地或土狼时间 0.13s 内立即起跳）
    if (!player.tumbled && player.jumpBufferTimer > 0 && (player.grounded || player.coyoteTimer > 0)) {
      executeJump(player, slopeAngle, mountPhys, events);
    }

    // 5. 计算当前基础滑速、巡航速度与速度上限
    var distM = terrain && typeof terrain.getDistanceMeters === 'function'
      ? terrain.getDistanceMeters(player.x)
      : Math.max(0, (player.x - 280) / 18);
    var currentBaseSpeed = getCurrentBaseSpeed(distM);

    var multBonus = 1 + (player.multiplier - 1) * cCfg.speedBonusPerTier;
    var flameDef = FLAME_TIERS[player.flameTier || 0] || FLAME_TIERS[0];
    var flameMult = player.flameTimer > 0 ? flameDef.speedMult : 1.0;

    var cruiseSpeed = Math.min(
      pCfg.maxBoostSpeed,
      currentBaseSpeed * mountPhys.speedMult * multBonus * flameMult
    );
    var effectiveMaxSpeed = player.flameTimer > 0
      ? pCfg.maxBoostSpeed
      : Math.min(pCfg.maxBoostSpeed, currentBaseSpeed * mountPhys.speedMult * multBonus * 1.24);

    // 6. 地面滑行 vs 空中运动
    if (player.grounded) {
      player.coyoteTimer = pCfg.coyoteTime;

      if (player.tumbled) {
        player.vx = Math.max(60, player.vx - pCfg.tumbleFriction * dt);
        player.angle += (player.vx * 0.024 + 5.8) * dt;
      } else {
        // 沿波浪下坡重力加速 + 向巡航速柔和收束
        var slopeAccel = Math.sin(slopeAngle) * pCfg.slopeGravityAccel;
        if (slopeAngle < 0) {
          slopeAccel -= Math.abs(Math.sin(slopeAngle)) * pCfg.uphillDrag;
        }
        player.vx += slopeAccel * dt;

        if (player.vx < cruiseSpeed) {
          player.vx += (cruiseSpeed - player.vx) * Math.min(1, dt * 3.2);
        } else {
          player.vx -= pCfg.groundDrag * dt;
        }

        player.vx = clamp(player.vx, pCfg.minSpeed, effectiveMaxSpeed);
        var angDiff = normalizeAngleRad(slopeAngle - player.angle);
        player.angle += angDiff * Math.min(1, dt * 20);
      }

      // 沿坡前移并检测凸丘坡顶自然抛飞（高速冲过 crest 不起跳也能自然腾空）
      var prevSlope = sampleNow.slope;
      player.x += player.vx * dt;

      var nextSample = terrain && typeof terrain.sample === 'function'
        ? terrain.sample(player.x)
        : { y: sampleNow.y + Math.tan(slopeAngle) * player.vx * dt, slope: prevSlope, angle: slopeAngle };

      // 计算局部下弯曲率 d(slope)/dx，用于真实离心抛飞判定
      var slopeCurvature = 0;
      if (terrain && typeof terrain.getSlope === 'function') {
        var hCurv = 8;
        slopeCurvature = (terrain.getSlope(player.x + hCurv) - terrain.getSlope(player.x - hCurv)) / (2 * hCurv);
      }
      var centrifugalAccel = slopeCurvature * player.vx * player.vx;
      var launchThreshold = pCfg.gravity * mountPhys.gravityScale * 0.72;

      var expectedY = sampleNow.y + prevSlope * (player.vx * dt);
      var dropGap = nextSample.y - expectedY;

      if (!player.tumbled && player.vx > pCfg.baseSpeed * 0.92 &&
          (centrifugalAccel > launchThreshold || dropGap > 10)) {
        // 高速冲过凸丘坡顶：自然抛向高空，保留土狼起跳时间
        player.grounded = false;
        player.coyoteTimer = pCfg.coyoteTime;
        var extraLipPop = Math.min(105, Math.max(18, (centrifugalAccel - launchThreshold) * 0.14));
        player.y = Math.min(expectedY, nextSample.y - 2);
        player.vy = prevSlope * player.vx - extraLipPop;
        player.airTime = 0;
        player.flipAccumRad = 0;
        player.airFlips = 0;
        player.maxAltitudeInAir = 0;
      } else {
        player.y = nextSample.y;
        player.vy = nextSample.slope * player.vx;
        player.altitude = 0;
      }
    }

    if (!player.grounded) {
      // 空中运动
      if (player.coyoteTimer > 0) {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }
      player.airTime += dt;

      var curGroundY = sampleNow.y;
      var curAlt = Math.max(0, curGroundY - player.y);
      if (curAlt > player.maxAltitudeInAir) {
        player.maxAltitudeInAir = curAlt;
      }

      if (player.tumbled) {
        player.vy += pCfg.gravity * dt;
        player.vx = Math.max(60, player.vx - pCfg.airDrag * 2 * dt);
        player.angle += 9.5 * dt;
      } else if (mountPhys.isArchaeopteryx) {
        // ===== 始祖鸟空中特技：长按滑翔拉升兼持续大回环后空翻，松手低头俯冲攒高速 =====
        if (held) {
          player.isGliding = true;
          player.isDiving = false;
          player.flapPhase += dt * 15.0;

          var altCeilingFactor = clamp(1 - (curAlt - 240) / 220, 0.14, 1);
          var wingPulse = 0.86 + 0.14 * Math.sin(player.flapPhase);
          var liftAccel = mountPhys.flapLift * 3.1 * altCeilingFactor * wingPulse;
          var glideGrav = pCfg.gravity * mountPhys.gravityScale;

          player.vy += (glideGrav - liftAccel) * dt;
          player.vy = clamp(player.vy, -320, 175);
          player.vx = clamp(player.vx + 45 * dt, pCfg.minSpeed, effectiveMaxSpeed);

          // 长按持续大回环后空翻，每满一圈照样计空翻连击
          advanceBackflipSpin(player, dt, pCfg, mountPhys, events);
        } else {
          player.isGliding = false;
          player.isDiving = true;
          player.isFlipping = false;

          var diveGrav = pCfg.gravity * 1.18;
          player.vy += diveGrav * dt;
          player.vy = Math.min(player.vy, 760);

          var diveBoost = (player.vy > 0 ? 220 : 95) * dt;
          player.vx = clamp(player.vx + diveBoost, pCfg.minSpeed, pCfg.maxBoostSpeed);

          // 松手迅速收束角速度并低头对准俯冲航线，准备完美着陆
          player.angularVel *= Math.exp(-20 * dt);
          player.angle += player.angularVel * dt;
          var diveAngle = clamp(Math.atan2(player.vy, Math.max(180, player.vx)), -0.32, 0.56);
          var diveDiff = normalizeAngleRad(diveAngle - player.angle);
          if (Math.abs(diveDiff) <= 95 * DEG_TO_RAD) {
            player.angle += diveDiff * Math.min(1, dt * 10.0);
          }
        }
      } else {
        // ===== 标准单指空中后空翻：零延迟平滑加速，松手 ±75° 内柔和自动对准坡面 =====
        var gravScale = mountPhys.gravityScale;
        if (held && player.vy < 0) {
          gravScale *= pCfg.jumpHoldGravityScale;
        } else if (held && mountPhys.canGlide && player.vy > 0) {
          gravScale *= (1 - mountPhys.glideFactor * 0.55);
        }

        player.vy += pCfg.gravity * gravScale * dt;
        player.vy = Math.min(player.vy, 920);
        player.vx = Math.max(pCfg.minSpeed * 0.90, player.vx - pCfg.airDrag * dt);

        if (held) {
          advanceBackflipSpin(player, dt, pCfg, mountPhys, events);
        } else {
          player.isFlipping = false;
          player.angularVel *= Math.exp(-20 * dt);
          player.angle += player.angularVel * dt;

          // 松手后与下方坡面夹角在 ±75° 内柔和自动对准坡面
          if (Math.abs(player.angularVel) < 3.4) {
            var nearDiff = normalizeAngleRad(slopeAngle - player.angle);
            if (Math.abs(nearDiff) <= 75 * DEG_TO_RAD) {
              player.angle += nearDiff * Math.min(1, dt * 8.5);
            }
          }
        }
      }

      // 更新空中位置
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      // 连续无断崖坡面落地检测
      var landSample = terrain && typeof terrain.sample === 'function'
        ? terrain.sample(player.x)
        : { y: sampleNow.y, angle: slopeAngle };

      if (player.y >= landSample.y && player.vy >= -20 && (player.airTime > 0.04 || player.vy > 0)) {
        player.y = landSample.y;
        player.altitude = 0;
        resolveLanding(player, landSample.angle, mountPhys, events);
      } else {
        player.altitude = Math.max(0, landSample.y - player.y);
      }
    }

    // 7. 汇总距离、速度标量，相机角恒定 0° 水平
    player.speed = Math.hypot(player.vx, player.vy);
    player.distanceM = terrain && typeof terrain.getDistanceMeters === 'function'
      ? terrain.getDistanceMeters(player.x)
      : Math.max(0, (player.x - 280) / 18);

    player.cameraAngle = 0;
    player.cameraAngleDeg = 0;

    return events;
  }

  // ==================== 泥石流阶梯升温追击动力学 ====================

  function stepMudslide(mudslide, player, dt, terrainArg, events) {
    if (!mudslide || !player || player.dead) return events;
    var terrain = getTerrain(terrainArg);
    var mCfg = getMudslideCfg();
    var ppm = (getConfig() && getConfig().CANVAS && getConfig().CANVAS.pixelsPerMeter) || 18;

    mudslide.wavePhase += dt * 7.5;

    // 1. 按 0m / 1000m / 2500m / 5000m 阶梯升温（0.88x -> 0.96x -> 1.01x -> 1.05x）
    var distM = player.distanceM || 0;
    var currentBaseSpeed = getCurrentBaseSpeed(distM);
    var speedRatio = getMudslideSpeedRatio(distM);
    var baseTarget = currentBaseSpeed * speedRatio;
    var desiredSpeed = baseTarget;

    if (player.tumbled) {
      // 玩家摔倒时泥石流迅速逼近施压，但 0.8s 内狂点爬起仍有充分逃生窗口
      desiredSpeed = baseTarget + (distM < 1000 ? 24 : 36);
    }

    mudslide.targetSpeed = desiredSpeed;
    mudslide.speed += (desiredSpeed - mudslide.speed) * Math.min(1, dt * 6.5);
    mudslide.x += mudslide.speed * dt;

    // 2. 760px 橡皮筋牵引上限
    var maxLag = mCfg.maxLagDistPx || 760;
    if (player.x - mudslide.x > maxLag) {
      mudslide.x = player.x - maxLag;
    }

    if (terrain && typeof terrain.getGroundY === 'function') {
      mudslide.y = terrain.getGroundY(mudslide.x);
    }

    // 3. 更新差距、屏幕外标记与警示等级
    var gapPx = player.x - mudslide.x;
    mudslide.gapPx = gapPx;
    mudslide.gapMeters = Math.max(0, gapPx / ppm);
    mudslide.offscreen = gapPx > maxLag + 20;

    if (gapPx >= mCfg.warningDistPx) {
      mudslide.dangerRatio = 0;
      mudslide.warningLevel = 'safe';
    } else {
      mudslide.dangerRatio = clamp(1 - (gapPx - mCfg.catchMarginPx) / Math.max(1, mCfg.warningDistPx - mCfg.catchMarginPx), 0, 1);
      mudslide.warningLevel = gapPx <= mCfg.dangerDistPx ? 'danger' : 'warn';
    }

    // 4. 吞没判定（游戏结束）
    if (gapPx <= mCfg.catchMarginPx) {
      mudslide.engulfed = true;
      mudslide.dangerRatio = 1;
      mudslide.warningLevel = 'danger';
      player.dead = true;
      player.vx = 0;
      player.vy = 0;

      if (Array.isArray(events)) {
        events.push({
          type: 'engulfed',
          distanceM: player.distanceM,
          x: player.x,
          y: player.y
        });
      }
    }

    return events;
  }

  // ==================== 一帧完整物理推进 ====================

  function step(player, mudslide, input, dt, terrainArg) {
    var cfg = getConfig();
    var maxDt = (cfg && cfg.CANVAS && cfg.CANVAS.maxDt) || 0.05;
    var safeDt = clamp(Number(dt) || 0, 0, maxDt);
    var events = [];
    if (safeDt <= 0) return events;

    stepPlayer(player, input, safeDt, terrainArg, events);
    stepMudslide(mudslide, player, safeDt, terrainArg, events);
    return events;
  }

  var SlopePhysics = {
    FLAME_TIERS: FLAME_TIERS,
    CAM_MIN_ANGLE_DEG: CAM_MIN_ANGLE_DEG,
    CAM_MAX_ANGLE_DEG: CAM_MAX_ANGLE_DEG,

    createPlayerState: createPlayerState,
    createMudslideState: createMudslideState,
    resolveMountPhysics: resolveMountPhysics,
    getCurrentBaseSpeed: getCurrentBaseSpeed,
    getMudslideSpeedRatio: getMudslideSpeedRatio,
    getCameraAngle: getCameraAngle,
    getCameraAngleDeg: getCameraAngleDeg,

    step: step,
    stepPlayer: stepPlayer,
    stepMudslide: stepMudslide,

    applyFlameBoost: applyFlameBoost,
    addBoostMeter: addBoostMeter,
    applyImpulse: applyImpulse,
    triggerTumble: triggerTumble,
    tapRecover: tapRecover,
    damageMount: damageMount,
    damageMountOrTumble: damageMountOrTumble,
    syncFlameFlags: syncFlameFlags
  };

  global.SlopePhysics = SlopePhysics;
})(typeof window !== 'undefined' ? window : globalThis);
