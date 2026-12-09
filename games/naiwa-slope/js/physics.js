(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // 火焰等级定义：1=蓝焰, 2=金焰, 3=红焰（火焰狂飙，无敌撞石）
  var FLAME_TIERS = {
    0: { tier: 0, type: 'none', name: '', speedBonus: 0, speedMult: 1.0, duration: 0, invincibleRocks: false, smashCabins: false },
    1: { tier: 1, type: 'blue', name: '蓝焰加速!', speedBonus: 145, speedMult: 1.12, duration: 2.6, invincibleRocks: false, smashCabins: false },
    2: { tier: 2, type: 'gold', name: '金焰疾驰!', speedBonus: 225, speedMult: 1.20, duration: 3.8, invincibleRocks: false, smashCabins: true },
    3: { tier: 3, type: 'red',  name: '火焰狂飙!', speedBonus: 310, speedMult: 1.28, duration: 5.2, invincibleRocks: true,  smashCabins: true }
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
      gravity: p.gravity || 1180,
      baseSpeed: p.baseSpeed || 320,
      minSpeed: p.minSpeed || 185,
      maxSpeed: p.maxSpeed || 840,
      maxBoostSpeed: p.maxBoostSpeed || 1080,
      slopeGravityAccel: p.slopeGravityAccel || 460,
      uphillDrag: p.uphillDrag || 260,
      groundDrag: p.groundDrag || 26,
      airDrag: p.airDrag || 10,
      jumpVelocity: p.jumpVelocity || 515,
      jumpHoldGravityScale: p.jumpHoldGravityScale || 0.78,
      coyoteTime: p.coyoteTime || 0.11,
      jumpBufferTime: p.jumpBufferTime || 0.12,
      backflipAngularSpeed: p.backflipAngularSpeed || 6.8,
      backflipCompleteDeg: p.backflipCompleteDeg || 315,
      safeLandingAngleDeg: p.safeLandingAngleDeg || 48,
      landingBoostSpeed: p.landingBoostSpeed || 150,
      tumbleFriction: p.tumbleFriction || 270,
      tumbleTapProgress: p.tumbleTapProgress || 0.24,
      tumbleAutoRecoverSec: p.tumbleAutoRecoverSec || 2.6,
      recoverInvulnSec: p.recoverInvulnSec || 1.15
    };
  }

  function getComboCfg() {
    var cfg = getConfig();
    var c = (cfg && cfg.COMBO) || {};
    return {
      minMultiplier: c.minMultiplier || 1,
      maxMultiplier: c.maxMultiplier || 8,
      speedBonusPerTier: c.speedBonusPerTier || 0.045,
      flameTriggerMultiplier: c.flameTriggerMultiplier || 6,
      comboDecaySec: c.comboDecaySec || 8.0
    };
  }

  function getMudslideCfg() {
    var cfg = getConfig();
    var m = (cfg && cfg.MUDSLIDE) || {};
    return {
      startOffsetPx: typeof m.startOffsetPx === 'number' ? m.startOffsetPx : -460,
      baseSpeed: m.baseSpeed || 292,
      speedRampPer1000m: m.speedRampPer1000m || 28,
      maxSpeed: m.maxSpeed || 545,
      maxLagDistPx: m.maxLagDistPx || 1380,
      warningDistPx: m.warningDistPx || 740,
      dangerDistPx: m.dangerDistPx || 290,
      catchMarginPx: m.catchMarginPx || 22
    };
  }

  /**
   * 汇总当前坐骑与载客的物理操控参数（同时兼容 SlopeConfig 与 SlopeEntities 命名）
   */
  function resolveMountPhysics(player) {
    var cfg = getConfig();
    var canonical = normalizeMountKey(player && player.mount);
    var base = (cfg && cfg.BASE_RIDER) || {
      speedMult: 1.0,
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

    return {
      mountKey: canonical,
      isArchaeopteryx: isArchaeopteryx,
      isAtv: isAtv,
      canGlide: canGlide,
      speedMult: (spec.speedMult || 1.0) * (1 + Math.min(3, passengerCount) * 0.045),
      jumpMult: spec.jumpMult || 1.0,
      gravityScale: isArchaeopteryx
        ? (spec.gravityScale || 0.48)
        : (hasArchPassenger ? (spec.gravityScale || 1.0) * 0.84 : (spec.gravityScale || 1.0)),
      glideFactor: isArchaeopteryx
        ? (spec.glideFactor || 0.78)
        : (hasArchPassenger ? 0.32 : (spec.glideFactor || 0)),
      flapLift: spec.flapLift || 340,
      flipSpeedMult: spec.flipSpeedMult || 1.0
    };
  }

  /**
   * 同步玩家火焰相关兼容字段（兼容 renderer.js 与 entities.js）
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

      // 坐骑状态（由外部或 entities.js 协作维护）
      mount: null,
      passengers: [],

      // 生存状态
      dead: false,
      sleeping: false
    };
  }

  function createMudslideState(player, terrainArg) {
    var terrain = getTerrain(terrainArg);
    var mCfg = getMudslideCfg();
    var px = player ? player.x : ((terrain && terrain.CABIN_START_X) || 280);
    var mx = px + mCfg.startOffsetPx;
    var my = terrain && typeof terrain.getGroundY === 'function' ? terrain.getGroundY(mx) : 340;
    var gapPx = Math.max(0, px - mx);
    var ppm = (getConfig() && getConfig().CANVAS && getConfig().CANVAS.pixelsPerMeter) || 18;

    return {
      x: mx,
      y: my,
      speed: mCfg.baseSpeed * 0.72,
      targetSpeed: mCfg.baseSpeed,
      gapPx: gapPx,
      gapMeters: gapPx / ppm,
      dangerRatio: 0.25,
      warningLevel: 'safe',
      offscreen: false,
      engulfed: false,
      wavePhase: 0
    };
  }

  // ==================== 外部触发辅助 API ====================

  /**
   * 施加火焰加速（蓝焰1 / 金焰2 / 红焰3），不会将高等级火焰降级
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
   * 施加瞬时速度冲量（供跳台、吃满奶豆、上坐骑等外部事件调用）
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
   * 进入摔倒翻滚状态（着陆过歪或无盾撞石均可调用）
   */
  function triggerTumble(player, reason, events) {
    if (!player || player.dead || player.tumbled) return false;
    if (player.invulnTimer > 0 || player.invincibleRocks) return false;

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
    player.vx = Math.max(120, player.vx * 0.52);
    player.vy = -120;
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
   * 摔倒期间快速连点屏幕/空格：大幅加速爬起
   */
  function tapRecover(player, events) {
    if (!player || !player.tumbled || player.dead) return false;
    var pCfg = getPhysicsCfg();
    player.tumbleTapCount += 1;
    player.tumbleProgress = clamp(player.tumbleProgress + pCfg.tumbleTapProgress, 0, 1);
    player.tumbleBounce = 1.0;
    // 连点时给轻微前滑缓冲，避免瞬间死停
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
    player.tumbled = false;
    player.tumbleProgress = 0;
    player.tumbleTapCount = 0;
    player.tumbleBounce = 0;
    player.invulnTimer = pCfg.recoverInvulnSec;
    player.vx = Math.max(player.vx, pCfg.baseSpeed * 0.92);
    player.vy = -210;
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

    // 沿斜坡法向偏前起跳，兼具腾空高度与向前延续感
    var nx = Math.sin(slopeAngle);
    var ny = -Math.cos(slopeAngle);
    player.vy = ny * jumpPower;
    player.vx = Math.min(pCfg.maxBoostSpeed, player.vx + Math.max(22, nx * jumpPower * 0.28));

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
        x: player.x,
        y: player.y
      });
    }
  }

  function resolveLanding(player, slopeAngle, mountPhys, events) {
    var pCfg = getPhysicsCfg();
    var cCfg = getComboCfg();

    // 计算角色当前朝向与坡面的最小夹角差（°）
    var angleDiffRad = Math.abs(normalizeAngleRad(player.angle - slopeAngle));
    var angleDiffDeg = angleDiffRad * RAD_TO_DEG;

    // 是否俯冲着陆（始祖鸟松手俯冲高速切地额外顺滑提速）
    var wasDiving = player.isDiving && mountPhys.isArchaeopteryx;
    var prevAirTime = player.airTime;

    // 贴合地面
    player.grounded = true;
    player.coyoteTimer = pCfg.coyoteTime;
    player.angularVel = 0;
    player.isFlipping = false;
    player.isGliding = false;
    player.isDiving = false;

    // 若已摔倒，落地继续翻滚减速即可
    if (player.tumbled) {
      player.vy = 0;
      return;
    }

    // 判定：夹角 <= 48° 算丝滑完美着陆；更陡则摔倒（红焰无敌或无敌帧免摔）
    var safeLanding = angleDiffDeg <= pCfg.safeLandingAngleDeg || player.invulnTimer > 0 || player.invincibleRocks;

    if (!safeLanding) {
      triggerTumble(player, 'bad_landing', events);
      return;
    }

    // 宽容补齐最后一圈（例：逆时针转了 >= 315° 且完美落地，算满这 1 圈）
    var totalFlips = player.airFlips;
    var remDeg = (player.flipAccumRad * RAD_TO_DEG) - (totalFlips * 360);
    if (remDeg >= pCfg.backflipCompleteDeg) {
      totalFlips += 1;
      player.totalFlips += 1;
    }

    // 顺坡保留动量（把垂直下落速度部分转化为沿坡前冲速度）
    var downImpact = Math.max(0, player.vy);
    var slopeTransfer = downImpact * Math.max(0.08, Math.sin(Math.max(0, slopeAngle)) * 0.52);
    if (wasDiving) {
      slopeTransfer += downImpact * 0.34;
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

      // 判定火焰等级：
      // 3连空翻 或 倍率>=6 -> 红焰(3, 火焰狂飙+无敌撞石)
      // 2连空翻 或 倍率>=4 -> 金焰(2)
      // 1次空翻 -> 蓝焰(1)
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
      // 始祖鸟俯冲丝滑落地，附带小段蓝焰冲刺感
      player.vx = Math.min(pCfg.maxBoostSpeed, player.vx + 85);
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

  // ==================== 玩家单步物理推进 ====================

  function stepPlayer(player, input, dt, terrainArg, events) {
    if (!player || player.dead) return events;
    var terrain = getTerrain(terrainArg);
    var pCfg = getPhysicsCfg();
    var cCfg = getComboCfg();
    var mountPhys = resolveMountPhysics(player);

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
      if (player.flameTimer <= 0) {
        syncFlameFlags(player);
      } else {
        syncFlameFlags(player);
      }
    }

    // 倍率闲置回落（仅非火焰状态、贴地且无新动作超 comboDecaySec 后逐级温和回落）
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
        // 未点击时极慢自动爬起（增加被泥石流追上的紧迫感）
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
      : { y: 340, slope: 0.22, angle: Math.atan(0.22) };
    var slopeAngle = sampleNow.angle;

    // 4. 起跳判定（贴地或土狼时间内触发）
    if (!player.tumbled && player.jumpBufferTimer > 0 && (player.grounded || player.coyoteTimer > 0)) {
      executeJump(player, slopeAngle, mountPhys, events);
    }

    // 5. 计算目标巡航/加速速度范围
    var distM = terrain && typeof terrain.getDistanceMeters === 'function'
      ? terrain.getDistanceMeters(player.x)
      : Math.max(0, (player.x - 280) / 18);
    var biomeInfo = terrain && typeof terrain.getBiome === 'function' ? terrain.getBiome(distM) : null;
    var biomeSpeedScale = (biomeInfo && biomeInfo.slope && biomeInfo.slope.speedScale) || 1.0;

    var multBonus = 1 + (player.multiplier - 1) * cCfg.speedBonusPerTier;
    var flameDef = FLAME_TIERS[player.flameTier || 0] || FLAME_TIERS[0];
    var flameMult = player.flameTimer > 0 ? flameDef.speedMult : 1.0;

    var cruiseSpeed = pCfg.baseSpeed * biomeSpeedScale * mountPhys.speedMult * multBonus * flameMult;
    var effectiveMaxSpeed = player.flameTimer > 0
      ? pCfg.maxBoostSpeed
      : Math.min(pCfg.maxBoostSpeed, pCfg.maxSpeed * mountPhys.speedMult * multBonus);

    // 6. 地面滑行 vs 空中运动
    if (player.grounded) {
      player.coyoteTimer = pCfg.coyoteTime;

      if (player.tumbled) {
        // 摔倒翻滚迅速减速
        player.vx = Math.max(55, player.vx - pCfg.tumbleFriction * dt);
        player.angle += (player.vx * 0.022 + 5.5) * dt;
      } else {
        // 沿坡重力加速 + 向目标巡航速度柔和收束
        var slopeAccel = Math.sin(slopeAngle) * pCfg.slopeGravityAccel;
        if (slopeAngle < 0) {
          slopeAccel -= Math.abs(Math.sin(slopeAngle)) * pCfg.uphillDrag;
        }
        player.vx += slopeAccel * dt;

        // 低于巡航速度时自动补足滑行动力，高于时缓慢受风阻回落
        if (player.vx < cruiseSpeed) {
          player.vx += (cruiseSpeed - player.vx) * Math.min(1, dt * 2.6);
        } else {
          player.vx -= pCfg.groundDrag * dt;
        }

        player.vx = clamp(player.vx, pCfg.minSpeed, effectiveMaxSpeed);
        // 角度顺滑贴合坡面
        var angDiff = normalizeAngleRad(slopeAngle - player.angle);
        player.angle += angDiff * Math.min(1, dt * 18);
      }

      // 沿坡前移
      player.x += player.vx * dt;
      var nextSample = terrain && typeof terrain.sample === 'function'
        ? terrain.sample(player.x)
        : { y: sampleNow.y + Math.tan(slopeAngle) * player.vx * dt, angle: slopeAngle };

      // 越过陡凸起跳唇时自然腾空
      var expectedY = sampleNow.y + Math.tan(slopeAngle) * (player.vx * dt);
      var dropGap = nextSample.y - expectedY;
      if (!player.tumbled && dropGap > 11 && player.vx > pCfg.baseSpeed * 0.9) {
        player.grounded = false;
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
    } else {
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
        // 摔倒弹跳在空中
        player.vy += pCfg.gravity * dt;
        player.vx = Math.max(60, player.vx - pCfg.airDrag * 2 * dt);
        player.angle += 9.0 * dt;
      } else if (mountPhys.isArchaeopteryx) {
        // ===== 始祖鸟专属空气动力学：按住扑翼拉升，松开俯冲加速 =====
        if (held) {
          player.isGliding = true;
          player.isDiving = false;
          player.isFlipping = false;
          player.flapPhase += dt * 15.5;

          // 低重力滑翔 + 扑翼升力（距地面过高时平滑衰减升力，防飞出屏幕顶）
          var altCeilingFactor = clamp(1 - (curAlt - 230) / 200, 0.12, 1);
          var wingPulse = 0.84 + 0.16 * Math.sin(player.flapPhase);
          var liftAccel = mountPhys.flapLift * 3.1 * altCeilingFactor * wingPulse;
          var glideGrav = pCfg.gravity * mountPhys.gravityScale;

          player.vy += (glideGrav - liftAccel) * dt;
          player.vy = clamp(player.vy, -320, 180);

          // 滑翔时水平保持稳健巡航
          player.vx = clamp(player.vx + 45 * dt, pCfg.minSpeed, effectiveMaxSpeed);

          // 机头柔和上仰
          var climbAngle = clamp(Math.atan2(player.vy, Math.max(180, player.vx)), -0.42, 0.28);
          player.angle += normalizeAngleRad(climbAngle - player.angle) * Math.min(1, dt * 10);
        } else {
          // 松开按键：收翅俯冲加速！
          player.isGliding = false;
          player.isDiving = true;
          player.isFlipping = false;

          var diveGrav = pCfg.gravity * 1.18;
          player.vy += diveGrav * dt;
          player.vy = Math.min(player.vy, 760);

          // 俯冲势能转化为强劲向前加速
          var diveBoost = (player.vy > 0 ? 290 : 120) * dt;
          player.vx = clamp(player.vx + diveBoost, pCfg.minSpeed, pCfg.maxBoostSpeed);

          // 机头顺着俯冲轨迹自然压低（贴合下坡角，落地超丝滑）
          var diveAngle = clamp(Math.atan2(player.vy, Math.max(180, player.vx)), -0.35, 0.62);
          player.angle += normalizeAngleRad(diveAngle - player.angle) * Math.min(1, dt * 9);
        }
      } else {
        // ===== 标准单键空中后空翻逻辑 =====
        var gravScale = mountPhys.gravityScale;
        if (held && player.vy < 0) {
          // 上升期按住轻微延长滞空
          gravScale *= pCfg.jumpHoldGravityScale;
        } else if (held && mountPhys.canGlide && player.vy > 0) {
          // 搭载始祖鸟乘客时，下落略带滑翔缓冲
          gravScale *= (1 - mountPhys.glideFactor * 0.6);
        }

        player.vy += pCfg.gravity * gravScale * dt;
        player.vy = Math.min(player.vy, 920);
        player.vx = Math.max(pCfg.minSpeed * 0.85, player.vx - pCfg.airDrag * dt);

        if (held && player.airTime > 0.04) {
          // 空中按住：逆时针高速后空翻
          player.isFlipping = true;
          var targetAngVel = -pCfg.backflipAngularSpeed * mountPhys.flipSpeedMult;
          player.angularVel = lerp(player.angularVel, targetAngVel, Math.min(1, dt * 22));
          var deltaRot = Math.abs(player.angularVel * dt);
          player.angle += player.angularVel * dt;
          player.flipAccumRad += deltaRot;

          // 每累计满 360° 实时记录一次空翻（支持 2 连 / 3 连后空翻！）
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
          // 松开按键：干脆刹停翻转，非倒立姿态时平滑贴合坡面角度以便丝滑落地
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

      // 落地检测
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

    // 7. 汇总距离与速度标量
    player.speed = Math.hypot(player.vx, player.vy);
    player.distanceM = terrain && typeof terrain.getDistanceMeters === 'function'
      ? terrain.getDistanceMeters(player.x)
      : Math.max(0, (player.x - 280) / 18);

    return events;
  }

  // ==================== 泥石流追击动力学 ====================

  function stepMudslide(mudslide, player, dt, terrainArg, events) {
    if (!mudslide || !player || player.dead) return events;
    var terrain = getTerrain(terrainArg);
    var mCfg = getMudslideCfg();
    var ppm = (getConfig() && getConfig().CANVAS && getConfig().CANVAS.pixelsPerMeter) || 18;

    mudslide.wavePhase += dt * 7.5;

    // 1. 随距离缓慢提速（始终维持递增压迫感）
    var distM = player.distanceM || 0;
    var baseTarget = Math.min(
      mCfg.maxSpeed,
      mCfg.baseSpeed + (distM / 1000) * mCfg.speedRampPer1000m
    );

    var gapPx = player.x - mudslide.x;
    var desiredSpeed = baseTarget;

    // 2. 远距离温和橡胶筋：玩家飙车/火焰甩出屏幕外时，允许彻底甩出视野，
    //    但超出 maxLagDistPx 后缓慢跟上以保持长局追逐悬念（绝不瞬移）
    if (gapPx > mCfg.maxLagDistPx) {
      var excess = gapPx - mCfg.maxLagDistPx;
      desiredSpeed = Math.min(mCfg.maxSpeed * 1.18, baseTarget + excess * 0.28);
    } else if (player.tumbled) {
      // 玩家摔倒时泥石流气势逼人，略微提速加速逼近
      desiredSpeed = Math.min(mCfg.maxSpeed * 1.06, baseTarget + 26);
    }

    mudslide.targetSpeed = desiredSpeed;
    mudslide.speed += (desiredSpeed - mudslide.speed) * Math.min(1, dt * 3.2);
    mudslide.x += mudslide.speed * dt;

    if (terrain && typeof terrain.getGroundY === 'function') {
      mudslide.y = terrain.getGroundY(mudslide.x);
    }

    // 3. 更新差距、屏幕外标记与警示等级
    gapPx = player.x - mudslide.x;
    mudslide.gapPx = gapPx;
    mudslide.gapMeters = Math.max(0, gapPx / ppm);
    mudslide.offscreen = gapPx > mCfg.warningDistPx * 1.12;

    if (gapPx >= mCfg.warningDistPx) {
      mudslide.dangerRatio = 0;
      mudslide.warningLevel = 'safe';
    } else {
      mudslide.dangerRatio = clamp(1 - (gapPx - mCfg.catchMarginPx) / (mCfg.warningDistPx - mCfg.catchMarginPx), 0, 1);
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

    createPlayerState: createPlayerState,
    createMudslideState: createMudslideState,
    resolveMountPhysics: resolveMountPhysics,

    step: step,
    stepPlayer: stepPlayer,
    stepMudslide: stepMudslide,

    applyFlameBoost: applyFlameBoost,
    applyImpulse: applyImpulse,
    triggerTumble: triggerTumble,
    tapRecover: tapRecover,
    syncFlameFlags: syncFlameFlags
  };

  global.SlopePhysics = SlopePhysics;
})(window);
