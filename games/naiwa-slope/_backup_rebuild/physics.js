(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // 相机旋转防眩晕限幅：[-8°, +10°]
  var CAM_MIN_ANGLE_DEG = -8;
  var CAM_MAX_ANGLE_DEG = 10;
  var CAM_MIN_ANGLE_RAD = CAM_MIN_ANGLE_DEG * DEG_TO_RAD;
  var CAM_MAX_ANGLE_RAD = CAM_MAX_ANGLE_DEG * DEG_TO_RAD;

  // 火焰等级定义：1=蓝焰, 2=金焰, 3=红焰（火焰狂飙，短暂无敌撞石，受 650 px/s 硬上限约束）
  var FLAME_TIERS = {
    0: { tier: 0, type: 'none', name: '', speedBonus: 0, speedMult: 1.0, duration: 0, invincibleRocks: false, smashCabins: false },
    1: { tier: 1, type: 'blue', name: '蓝焰加速!', speedBonus: 72, speedMult: 1.12, duration: 2.4, invincibleRocks: false, smashCabins: false },
    2: { tier: 2, type: 'gold', name: '金焰疾驰!', speedBonus: 112, speedMult: 1.20, duration: 3.4, invincibleRocks: false, smashCabins: true },
    3: { tier: 3, type: 'red',  name: '火焰狂飙!', speedBonus: 150, speedMult: 1.26, duration: 4.6, invincibleRocks: true,  smashCabins: true }
  };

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
    return {
      gravity: p.gravity || 1320,
      baseSpeed: p.baseSpeed || 355,
      minSpeed: p.minSpeed || 210,
      maxBaseSpeed: p.maxBaseSpeed || 460,
      maxSpeed: p.maxSpeed || 460,
      maxBoostSpeed: p.maxBoostSpeed || 660,
      baseSpeedRampPer1000m: typeof p.baseSpeedRampPer1000m === 'number' ? p.baseSpeedRampPer1000m : 36,
      slopeGravityAccel: p.slopeGravityAccel || 340,
      uphillDrag: p.uphillDrag || 240,
      groundDrag: p.groundDrag || 42,
      airDrag: p.airDrag || 12,
      jumpVelocity: p.jumpVelocity || 565,
      jumpHoldGravityScale: p.jumpHoldGravityScale || 0.86,
      coyoteTime: typeof p.coyoteTime === 'number' ? p.coyoteTime : 0.12,
      jumpBufferTime: p.jumpBufferTime || 0.12,
      backflipAngularSpeed: p.backflipAngularSpeed || (275 * DEG_TO_RAD),
      backflipCompleteDeg: p.backflipCompleteDeg || 330,
      safeLandingAngleDeg: p.safeLandingAngleDeg || 46,
      cameraMinAngleDeg: typeof p.cameraMinAngleDeg === 'number' ? p.cameraMinAngleDeg : CAM_MIN_ANGLE_DEG,
      cameraMaxAngleDeg: typeof p.cameraMaxAngleDeg === 'number' ? p.cameraMaxAngleDeg : CAM_MAX_ANGLE_DEG,
      landingBoostSpeed: p.landingBoostSpeed || 115,
      tumbleFriction: p.tumbleFriction || 270,
      tumbleTapProgress: p.tumbleTapProgress || 0.28,
      tumbleAutoRecoverSec: p.tumbleAutoRecoverSec || 2.2,
      recoverInvulnSec: typeof p.recoverInvulnSec === 'number' ? p.recoverInvulnSec : 0.8,
      recoverBoostSpeed: typeof p.recoverBoostSpeed === 'number' ? p.recoverBoostSpeed : 60
    };
  }

  function getComboCfg() {
    var cfg = getConfig();
    var c = (cfg && cfg.COMBO) || {};
    return {
      minMultiplier: c.minMultiplier || 1,
      maxMultiplier: c.maxMultiplier || 8,
      speedBonusPerTier: c.speedBonusPerTier || 0.032,
      flameTriggerMultiplier: c.flameTriggerMultiplier || 6,
      comboDecaySec: c.comboDecaySec || 7.5
    };
  }

  function getMudslideCfg() {
    var cfg = getConfig();
    var m = (cfg && cfg.MUDSLIDE) || {};
    return {
      startOffsetPx: typeof m.startOffsetPx === 'number' ? m.startOffsetPx : -460,
      warmupEndM: typeof m.warmupEndM === 'number' ? m.warmupEndM : 350,
      standardEndM: typeof m.standardEndM === 'number' ? m.standardEndM : 1200,
      sprintRampSpanM: typeof m.sprintRampSpanM === 'number' ? m.sprintRampSpanM : 800,
      warmupSpeedRatio: typeof m.warmupSpeedRatio === 'number' ? m.warmupSpeedRatio : 0.90,
      standardSpeedRatio: typeof m.standardSpeedRatio === 'number' ? m.standardSpeedRatio : 1.00,
      sprintSpeedRatio: typeof m.sprintSpeedRatio === 'number' ? m.sprintSpeedRatio : 1.03,
      speedRatio: typeof m.speedRatio === 'number' ? m.speedRatio : 0.90,
      baseSpeed: m.baseSpeed || 319.5,
      speedRampPer1000m: m.speedRampPer1000m || 36,
      maxSpeed: m.maxSpeed || 473.8,
      maxLagDistPx: m.maxLagDistPx || 680,
      warningDistPx: m.warningDistPx || 420,
      dangerDistPx: m.dangerDistPx || 220,
      catchMarginPx: m.catchMarginPx || 22
    };
  }

  function smoothstep01(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  /**
   * 泥石流分段速度倍率：
   * - 0 ~ 350m 新手热身段：0.90x（开局失误 1~2 次可稳稳救回）
   * - 350 ~ 1200m 标准竞速段：平滑过渡至 1.00x
   * - 1200m+ 高压冲刺段：平滑升至 1.03x（需靠后空翻、跳台或坐骑维持速度）
   */
  function getMudslideSpeedRatio(distM) {
    var mCfg = getMudslideCfg();
    var d = Math.max(0, Number(distM) || 0);
    if (d <= mCfg.warmupEndM) {
      return mCfg.warmupSpeedRatio;
    }
    if (d <= mCfg.standardEndM) {
      var tStd = smoothstep01((d - mCfg.warmupEndM) / Math.max(1, mCfg.standardEndM - mCfg.warmupEndM));
      return lerp(mCfg.warmupSpeedRatio, mCfg.standardSpeedRatio, tStd);
    }
    var tSprint = smoothstep01((d - mCfg.standardEndM) / Math.max(1, mCfg.sprintRampSpanM));
    return lerp(mCfg.standardSpeedRatio, mCfg.sprintSpeedRatio, tSprint);
  }

  /**
   * 计算当前距离对应的基础滑行速度（355 px/s 起步，随距离缓慢递增至最高 460 px/s）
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
   * 汇总当前坐骑与载客的物理操控参数（克制化倍率 + 有限受击体力，不再永久无敌）
   */
  function resolveMountPhysics(player) {
    var cfg = getConfig();
    var canonical = normalizeMountKey(player && player.mount);
    var base = (cfg && cfg.BASE_RIDER) || {
      speedMult: 1.0,
      shields: 0,
      maxHits: 0,
      gravityScale: 1.0,
      glideFactor: 0.0,
      jumpMult: 1.0,
      flipSpeedMult: 1.0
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
    var isAtv = canonical === 'yellow_atv';
    var canGlide = isArchaeopteryx || hasArchPassenger;
    var maxHits = canonical ? (spec.maxHits || spec.shields || 1) : 0;

    return {
      mountKey: canonical,
      isArchaeopteryx: isArchaeopteryx,
      isAtv: isAtv,
      canGlide: canGlide,
      maxHits: maxHits,
      speedMult: (spec.speedMult || 1.0) * (1 + Math.min(2, passengerCount) * 0.03),
      jumpMult: spec.jumpMult || 1.0,
      gravityScale: isArchaeopteryx
        ? (spec.gravityScale || 0.50)
        : (hasArchPassenger ? (spec.gravityScale || 1.0) * 0.86 : (spec.gravityScale || 1.0)),
      glideFactor: isArchaeopteryx
        ? (spec.glideFactor || 0.76)
        : (hasArchPassenger ? 0.30 : (spec.glideFactor || 0)),
      flapLift: spec.flapLift || 360,
      flipSpeedMult: spec.flipSpeedMult || 1.0
    };
  }

  /**
   * 同步坐骑有限体力/受击次数（切坐骑时自动初始化，不赋永久无敌）
   */
  function syncMountStamina(player, mountPhys) {
    if (!player) return;
    var key = mountPhys.mountKey;
    if (!key) {
      player.mount = null;
      player._trackedMount = null;
      player.mountHits = 0;
      player.maxMountHits = 0;
      return;
    }
    if (player._trackedMount !== key) {
      player._trackedMount = key;
      player.maxMountHits = mountPhys.maxHits;
      player.mountHits = mountPhys.maxHits;
    } else if (typeof player.mountHits !== 'number' || player.mountHits <= 0) {
      player.mount = null;
      player._trackedMount = null;
      player.mountHits = 0;
      player.maxMountHits = 0;
    }
  }

  /**
   * 扣减一次坐骑/乘客耐久（用于断崖坠落或受击消耗）
   */
  function damageMount(player, events) {
    if (!player) return { lost: false, lostType: null };
    var lostType = null;
    var wasPassenger = false;

    if (Array.isArray(player.passengers) && player.passengers.length > 0) {
      lostType = player.passengers.pop();
      wasPassenger = true;
    } else if (player.mount) {
      lostType = player.mount;
      var hits = typeof player.mountHits === 'number' ? player.mountHits : 1;
      hits -= 1;
      if (hits <= 0) {
        player.mount = null;
        player._trackedMount = null;
        player.mountHits = 0;
        player.maxMountHits = 0;
      } else {
        player.mountHits = hits;
      }
    }

    if (lostType && Array.isArray(events)) {
      events.push({
        type: 'mount_damaged',
        lostType: lostType,
        wasPassenger: wasPassenger,
        remainingHits: player.mountHits || 0,
        x: player.x,
        y: player.y
      });
    }

    return {
      lost: Boolean(lostType),
      lostType: lostType,
      wasPassenger: wasPassenger
    };
  }

  /**
   * 同步玩家火焰相关兼容字段（仅限有限时长火焰冲刺，绝不永久无敌）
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
    player.flameActive = tier >= 2;
    player.isFlame = tier >= 2;
    player.onFire = tier >= 3;
    player.invincibleRocks = Boolean(def.invincibleRocks);
  }

  // ==================== 相机防眩晕旋转角（[-8°, +10°]） ====================

  /**
   * 计算平滑相机旋转角（弧度），严格钳制在 [-8°, +10°] 之间，防止陡坡斜屏眩晕。
   */
  function getCameraAngle(player, terrainArg, currentAngleRad, dt) {
    var terrain = getTerrain(terrainArg);
    var pCfg = getPhysicsCfg();
    var minRad = pCfg.cameraMinAngleDeg * DEG_TO_RAD;
    var maxRad = pCfg.cameraMaxAngleDeg * DEG_TO_RAD;

    var slopeRad = 0;
    if (player && terrain && typeof terrain.getSlopeAngle === 'function') {
      slopeRad = terrain.getSlopeAngle(player.x);
    } else if (player && typeof player.angle === 'number' && player.grounded) {
      slopeRad = player.angle;
    }

    // 仅取坡面倾角的 42% 作为相机微倾参考，空中叠加上下速度微仰俯（±2.5°）
    var targetRad = slopeRad * 0.42;
    if (player && !player.grounded) {
      var airPitch = clamp((player.vy || 0) / 900, -1, 1) * (2.5 * DEG_TO_RAD);
      targetRad += airPitch;
    }

    targetRad = clamp(targetRad, minRad, maxRad);

    if (typeof currentAngleRad !== 'number' || !isFinite(currentAngleRad) || typeof dt !== 'number' || dt <= 0) {
      return targetRad;
    }

    var alpha = 1 - Math.exp(-4.8 * dt);
    return clamp(lerp(currentAngleRad, targetRad, alpha), minRad, maxRad);
  }

  /**
   * 计算平滑相机旋转角（角度制），严格钳制在 [-8°, +10°]。
   */
  function getCameraAngleDeg(player, terrainArg, currentAngleDeg, dt) {
    var curRad = (typeof currentAngleDeg === 'number' && isFinite(currentAngleDeg))
      ? currentAngleDeg * DEG_TO_RAD
      : undefined;
    return getCameraAngle(player, terrainArg, curRad, dt) * RAD_TO_DEG;
  }

  // ==================== 状态工厂 ====================

  function createPlayerState(terrainArg) {
    var terrain = getTerrain(terrainArg);
    var pCfg = getPhysicsCfg();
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

      // 防眩晕相机旋转角（[-8°, +10°]）
      cameraAngle: 0,
      cameraAngleDeg: 0,

      grounded: true,
      altitude: 0,
      distanceM: 0,
      maxAltitudeInAir: 0,

      // 起跳与滞空后空翻状态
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

      // 连击倍率与加速火焰状态（蓝焰1 / 金焰2 / 红焰3）
      multiplier: 1,
      maxMultiplier: 1,
      comboIdleTimer: 0,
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

      // 坐骑状态（含有限受击体力计数）
      mount: null,
      _trackedMount: null,
      mountHits: 0,
      maxMountHits: 0,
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

  // ==================== 外部触发辅助 API ====================

  /**
   * 施加火焰加速（蓝焰1 / 金焰2 / 红焰3），严格受 maxBoostSpeed (650 px/s) 约束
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
    player.vx = Math.min(pCfg.maxBoostSpeed, Math.max(player.vx, pCfg.baseSpeed) + def.speedBonus);
    syncFlameFlags(player);
    return nextDef;
  }

  /**
   * 施加瞬时速度冲量（受 650 px/s 硬上限约束）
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
   * 进入摔倒翻滚状态（着陆过歪、撞石或坠入断崖均可调用）
   */
  function triggerTumble(player, reason, events, force) {
    if (!player || player.dead) return false;
    if (!force) {
      if (player.tumbled || player.invulnTimer > 0 || player.invincibleRocks) return false;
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

    // 保留一部分滑滚初速随后迅速衰减
    player.vx = Math.max(115, player.vx * 0.48);
    player.vy = -110;
    player.angularVel = 9.0;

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
   * 摔倒期间快速连点屏幕/空格：大幅加速爬起
   */
  function tapRecover(player, events) {
    if (!player || !player.tumbled || player.dead) return false;
    var pCfg = getPhysicsCfg();
    player.tumbleTapCount += 1;
    player.tumbleProgress = clamp(player.tumbleProgress + pCfg.tumbleTapProgress, 0, 1);
    player.tumbleBounce = 1.0;
    player.vx = Math.max(player.vx, 145);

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
    var boostPush = typeof pCfg.recoverBoostSpeed === 'number' ? pCfg.recoverBoostSpeed : 60;
    player.tumbled = false;
    player.tumbleProgress = 0;
    player.tumbleTapCount = 0;
    player.tumbleBounce = 0;
    player.invulnTimer = pCfg.recoverInvulnSec;
    player.vx = clamp(Math.max(player.vx + boostPush, safeCruise + boostPush), safeCruise, pCfg.maxBoostSpeed);
    player.vy = -190;
    player.grounded = false;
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

    var nx = Math.sin(slopeAngle);
    var ny = -Math.cos(slopeAngle);
    player.vy = ny * jumpPower;
    player.vx = Math.min(pCfg.maxBoostSpeed, player.vx + Math.max(18, nx * jumpPower * 0.22));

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

    // 宽容补齐最后一圈（330° 以上算完成一圈）
    var totalFlips = player.airFlips;
    var remDeg = (player.flipAccumRad * RAD_TO_DEG) - (totalFlips * 360);
    if (remDeg >= pCfg.backflipCompleteDeg) {
      totalFlips += 1;
      player.totalFlips += 1;
    }

    // 顺坡保留适度动量（受 maxBoostSpeed 650 px/s 限制）
    var downImpact = Math.max(0, player.vy);
    var slopeTransfer = downImpact * Math.max(0.06, Math.sin(Math.max(0, slopeAngle)) * 0.36);
    if (wasDiving) {
      slopeTransfer += downImpact * 0.22;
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
    } else if (wasDiving && prevAirTime > 0.35) {
      player.vx = Math.min(pCfg.maxBoostSpeed, player.vx + 65);
      if (Array.isArray(events)) {
        events.push({
          type: 'dive_landing',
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

  // ==================== 悬崖断崖坠落处理 ====================

  function handleCliffGapFall(player, cliffInfo, terrain, mountPhys, events) {
    var pCfg = getPhysicsCfg();
    var landX = cliffInfo.endX + 18;
    var landSample = terrain && typeof terrain.sample === 'function'
      ? terrain.sample(landX)
      : { y: cliffInfo.landingY, angle: 0.28 };

    // 1. 扣减坐骑/乘客耐久与速度
    var dmg = damageMount(player, events);
    player.vx = Math.max(pCfg.minSpeed, player.vx * 0.62);

    // 2. 将玩家拉回右侧着陆坡面并强制进入摔倒翻滚状态
    player.x = landX;
    player.y = landSample.y - 4;
    player.vy = -120;
    player.grounded = false;
    player.altitude = 4;

    triggerTumble(player, 'cliff_fall', events, true);

    if (Array.isArray(events)) {
      events.push({
        type: 'cliff_fall',
        cliffIndex: cliffInfo.index,
        lostMount: dmg.lostType,
        x: player.x,
        y: player.y
      });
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

    // 2. 摔倒状态：支持快速连点大幅缩短爬起时间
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

    // 3. 预输入跳跃缓冲
    if (!player.tumbled) {
      if (justPressed) {
        player.jumpBufferTimer = pCfg.jumpBufferTime;
      } else if (player.jumpBufferTimer > 0) {
        player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
      }
    }

    var sampleNow = terrain && typeof terrain.sample === 'function'
      ? terrain.sample(player.x)
      : { y: 340, slope: 0.28, angle: Math.atan(0.28), overCliff: false };
    var slopeAngle = sampleNow.angle;

    // 4. 起跳判定（贴地或土狼时间内触发）
    if (!player.tumbled && player.jumpBufferTimer > 0 && (player.grounded || player.coyoteTimer > 0)) {
      executeJump(player, slopeAngle, mountPhys, events);
    }

    // 5. 计算当前基础滑速（330 -> 440 px/s）与上限（火焰上限 650 px/s）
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
      : Math.min(pCfg.maxBoostSpeed, currentBaseSpeed * mountPhys.speedMult * multBonus);

    // 6. 地面滑行 vs 空中运动
    if (player.grounded) {
      var overCliffNow = terrain && typeof terrain.isOverCliff === 'function'
        ? terrain.isOverCliff(player.x)
        : Boolean(sampleNow.overCliff);

      if (overCliffNow) {
        // 冲出悬崖峭壁边缘，自然转为腾空飞行（保留短暂土狼时间）
        player.grounded = false;
        player.coyoteTimer = pCfg.coyoteTime;
        player.vy = Math.tan(slopeAngle) * player.vx;
        player.airTime = 0;
        player.flipAccumRad = 0;
        player.airFlips = 0;
      } else {
        player.coyoteTimer = pCfg.coyoteTime;

        if (player.tumbled) {
          player.vx = Math.max(55, player.vx - pCfg.tumbleFriction * dt);
          player.angle += (player.vx * 0.022 + 5.5) * dt;
        } else {
          // 沿 14°~22° 坡面重力加速 + 向当前巡航速度柔和收束
          var slopeAccel = Math.sin(slopeAngle) * pCfg.slopeGravityAccel;
          if (slopeAngle < 0) {
            slopeAccel -= Math.abs(Math.sin(slopeAngle)) * pCfg.uphillDrag;
          }
          player.vx += slopeAccel * dt;

          if (player.vx < cruiseSpeed) {
            player.vx += (cruiseSpeed - player.vx) * Math.min(1, dt * 3.0);
          } else {
            player.vx -= pCfg.groundDrag * dt;
          }

          player.vx = clamp(player.vx, pCfg.minSpeed, effectiveMaxSpeed);
          var angDiff = normalizeAngleRad(slopeAngle - player.angle);
          player.angle += angDiff * Math.min(1, dt * 18);
        }

        // 沿坡前移
        player.x += player.vx * dt;
        var nextOverCliff = terrain && typeof terrain.isOverCliff === 'function'
          ? terrain.isOverCliff(player.x)
          : false;
        var nextSample = terrain && typeof terrain.sample === 'function'
          ? terrain.sample(player.x)
          : { y: sampleNow.y + Math.tan(slopeAngle) * player.vx * dt, angle: slopeAngle };

        var expectedY = sampleNow.y + Math.tan(slopeAngle) * (player.vx * dt);
        var dropGap = nextSample.y - expectedY;

        if (nextOverCliff || (!player.tumbled && dropGap > 14 && player.vx > pCfg.baseSpeed * 0.88)) {
          player.grounded = false;
          player.coyoteTimer = pCfg.coyoteTime;
          player.y = expectedY;
          player.vy = Math.tan(slopeAngle) * player.vx;
          player.airTime = 0;
          player.flipAccumRad = 0;
          player.airFlips = 0;
        } else {
          player.y = nextSample.y;
          player.vy = Math.tan(nextSample.angle) * player.vx;
        }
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
        player.angle += 9.0 * dt;
      } else if (mountPhys.isArchaeopteryx) {
        // ===== 始祖鸟空气动力学：按住扑翼滑翔，松开俯冲加速（受 650 px/s 约束） =====
        if (held) {
          player.isGliding = true;
          player.isDiving = false;
          player.isFlipping = false;
          player.flapPhase += dt * 15.0;

          var altCeilingFactor = clamp(1 - (curAlt - 220) / 190, 0.12, 1);
          var wingPulse = 0.85 + 0.15 * Math.sin(player.flapPhase);
          var liftAccel = mountPhys.flapLift * 3.2 * altCeilingFactor * wingPulse;
          var glideGrav = pCfg.gravity * mountPhys.gravityScale;

          player.vy += (glideGrav - liftAccel) * dt;
          player.vy = clamp(player.vy, -300, 170);
          player.vx = clamp(player.vx + 35 * dt, pCfg.minSpeed, effectiveMaxSpeed);

          var climbAngle = clamp(Math.atan2(player.vy, Math.max(180, player.vx)), -0.38, 0.26);
          player.angle += normalizeAngleRad(climbAngle - player.angle) * Math.min(1, dt * 10);
        } else {
          player.isGliding = false;
          player.isDiving = true;
          player.isFlipping = false;

          var diveGrav = pCfg.gravity * 1.15;
          player.vy += diveGrav * dt;
          player.vy = Math.min(player.vy, 720);

          var diveBoost = (player.vy > 0 ? 180 : 80) * dt;
          player.vx = clamp(player.vx + diveBoost, pCfg.minSpeed, effectiveMaxSpeed);

          var diveAngle = clamp(Math.atan2(player.vy, Math.max(180, player.vx)), -0.32, 0.52);
          player.angle += normalizeAngleRad(diveAngle - player.angle) * Math.min(1, dt * 9);
        }
      } else {
        // ===== 标准单键空中后空翻逻辑（短跳不够翻一圈，大坡/断崖/跳台可翻 1~2 圈） =====
        var gravScale = mountPhys.gravityScale;
        if (held && player.vy < 0) {
          gravScale *= pCfg.jumpHoldGravityScale;
        } else if (held && mountPhys.canGlide && player.vy > 0) {
          gravScale *= (1 - mountPhys.glideFactor * 0.55);
        }

        player.vy += pCfg.gravity * gravScale * dt;
        player.vy = Math.min(player.vy, 900);
        player.vx = Math.max(pCfg.minSpeed * 0.88, player.vx - pCfg.airDrag * dt);

        if (held && player.airTime > 0.05) {
          player.isFlipping = true;
          var targetAngVel = -pCfg.backflipAngularSpeed * mountPhys.flipSpeedMult;
          player.angularVel = lerp(player.angularVel, targetAngVel, Math.min(1, dt * 20));
          var deltaRot = Math.abs(player.angularVel * dt);
          player.angle += player.angularVel * dt;
          player.flipAccumRad += deltaRot;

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
        } else {
          player.isFlipping = false;
          player.angularVel *= Math.exp(-18 * dt);
          player.angle += player.angularVel * dt;
          if (Math.abs(player.angularVel) < 2.2) {
            var nearDiff = normalizeAngleRad(slopeAngle - player.angle);
            if (Math.abs(nearDiff) < 1.35) {
              player.angle += nearDiff * Math.min(1, dt * 6.0);
            }
          }
        }
      }

      // 更新空中位置
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      // 悬崖断崖坠落检测
      var cliffInfo = terrain && typeof terrain.getCliffGapInfo === 'function'
        ? terrain.getCliffGapInfo(player.x)
        : null;

      if (cliffInfo && cliffInfo.inGap) {
        var rimY = lerp(cliffInfo.takeoffY, cliffInfo.landingY, cliffInfo.progress);
        if (player.y > rimY + 26) {
          handleCliffGapFall(player, cliffInfo, terrain, mountPhys, events);
        } else {
          player.altitude = Math.max(0, rimY - player.y);
        }
      } else {
        // 正常坡面落地检测
        var landSample = terrain && typeof terrain.sample === 'function'
          ? terrain.sample(player.x)
          : { y: sampleNow.y, angle: slopeAngle };

        if (player.y >= landSample.y && player.vy >= -20) {
          player.y = landSample.y;
          player.altitude = 0;
          resolveLanding(player, landSample.angle, mountPhys, events);
        } else {
          player.altitude = Math.max(0, landSample.y - player.y);
        }
      }
    }

    // 7. 汇总距离、速度标量及防眩晕平滑相机旋转角（[-8°, +10°]）
    player.speed = Math.hypot(player.vx, player.vy);
    player.distanceM = terrain && typeof terrain.getDistanceMeters === 'function'
      ? terrain.getDistanceMeters(player.x)
      : Math.max(0, (player.x - 280) / 18);

    player.cameraAngle = getCameraAngle(player, terrain, player.cameraAngle, dt);
    player.cameraAngleDeg = player.cameraAngle * RAD_TO_DEG;

    return events;
  }

  // ==================== 泥石流分段追击动力学（0.90x -> 1.00x -> 1.03x + 680px 橡皮筋） ====================

  function stepMudslide(mudslide, player, dt, terrainArg, events) {
    if (!mudslide || !player || player.dead) return events;
    var terrain = getTerrain(terrainArg);
    var mCfg = getMudslideCfg();
    var ppm = (getConfig() && getConfig().CANVAS && getConfig().CANVAS.pixelsPerMeter) || 18;

    mudslide.wavePhase += dt * 7.5;

    // 1. 泥石流分段移速：0~350m 0.90x -> 350~1200m 平滑至 1.00x -> 1200m+ 平滑至 1.03x
    var distM = player.distanceM || 0;
    var currentBaseSpeed = getCurrentBaseSpeed(distM);
    var speedRatio = getMudslideSpeedRatio(distM);
    var baseTarget = currentBaseSpeed * speedRatio;
    var desiredSpeed = baseTarget;

    if (player.tumbled) {
      // 玩家摔倒时泥石流略微提速施压（热身段克制，确保单次失误可救回）
      desiredSpeed = baseTarget + (distM < mCfg.warmupEndM ? 10 : 18);
    }

    mudslide.targetSpeed = desiredSpeed;
    mudslide.speed += (desiredSpeed - mudslide.speed) * Math.min(1, dt * 6.0);
    mudslide.x += mudslide.speed * dt;

    // 2. 680px 橡皮筋牵引上限：特技加速时有甩开成就感，连续失误时立刻滚进左屏施压
    var maxLag = mCfg.maxLagDistPx || 680;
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
    applyImpulse: applyImpulse,
    triggerTumble: triggerTumble,
    tapRecover: tapRecover,
    damageMount: damageMount,
    syncFlameFlags: syncFlameFlags
  };

  global.SlopePhysics = SlopePhysics;
})(typeof window !== 'undefined' ? window : globalThis);
