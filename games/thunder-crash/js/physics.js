(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  var NODE_NAMES = [
    'head', 'neck', 'hip',
    'elbowL', 'handL', 'elbowR', 'handR',
    'kneeL', 'footL', 'kneeR', 'footR'
  ];

  var CORE7_NODE_NAMES = [
    'head', 'neck', 'hip',
    'elbowL', 'elbowR', 'kneeL', 'kneeR'
  ];

  var CRUSH_CORE_NODES = {
    head: true,
    neck: true,
    hip: true
  };

  var HIGHLIGHT_TIER_FALLBACK = {
    aerial_fireworks: 'T0',
    double_crush: 'T0',
    midair_reunion: 'T1',
    revive_ambush: 'T1',
    multi_spin_slam: 'T2',
    pinball_bounce: 'T2',
    glass_chain: 'T2'
  };

  var BONE_LINKS = [
    ['head', 'neck'],
    ['neck', 'hip'],
    ['neck', 'elbowL'],
    ['elbowL', 'handL'],
    ['neck', 'elbowR'],
    ['elbowR', 'handR'],
    ['hip', 'kneeL'],
    ['kneeL', 'footL'],
    ['hip', 'kneeR'],
    ['kneeR', 'footR']
  ];

  var NODE_SPECS = {
    head:   { r: 11.0, mass: 1.6 },
    neck:   { r: 6.0, mass: 1.4 },
    hip:    { r: 6.0, mass: 2.4 },
    elbowL: { r: 5.0, mass: 0.7 },
    handL:  { r: 5.0, mass: 0.5 },
    elbowR: { r: 5.0, mass: 0.7 },
    handR:  { r: 5.0, mass: 0.5 },
    kneeL:  { r: 5.0, mass: 0.9 },
    footL:  { r: 5.0, mass: 0.7 },
    kneeR:  { r: 5.0, mass: 0.9 },
    footR:  { r: 5.0, mass: 0.7 }
  };

  var CHARGE_FALLBACK = {
    CHARGE_PERFECT_MIN: 1.50,
    CHARGE_PERFECT_MAX: 2.00,
    CHARGE_WARN_START: 2.00,
    OVERLOAD_EJECT_TIME: 2.50
  };

  var CONSTANTS = {
    GRAVITY: 1180,
    MAX_DT: 0.05,
    MAX_SUBSTEP_DT: 1 / 120,

    // Bike & dual-wheel suspension
    BIKE_MASS: 140,
    BIKE_INERTIA: 182000,
    BIKE_MAX_HP: 100,
    WHEEL_BASE_HALF: 36,
    WHEEL_MOUNT_Y: 10,
    WHEEL_RADIUS: 17,
    SUSP_REST: 18,
    SUSP_MAX: 14,
    SUSP_K: 16800,
    SUSP_DAMP: 1680,
    DRIVE_FORCE: 122000,
    BIKE_MAX_SPEED: 840,
    WHEELIE_TORQUE_GROUND: 3250000,
    WHEELIE_TORQUE_AIR: 430000,
    DRIVE_PITCH_TORQUE_GROUND: 2900000,
    CHARGE_PITCH_TORQUE_GROUND: 6250000,
    CHARGE_PITCH_TORQUE_AIR: 980000,
    BIKE_PITCH_DAMP_GROUND: 20.0,
    BIKE_PITCH_DAMP_DETACHED: 5.5,
    BIKE_PITCH_DAMP_AIR: 0.65,
    BIKE_DETACHED_CHASSIS_FRIC_MULT: 0.42,
    BIKE_DETACHED_SLOPE_FRIC_MULT: 0.28,
    BIKE_DETACHED_CORNER_BOUNCE: 0.34,
    BIKE_DETACHED_ROLL_DRAG: 0.28,
    FLIP_ANGLE_DEG: 78,
    FLIP_ANGLE_RAD: 78 * DEG_TO_RAD,

    // Charge / Ejection fallbacks (live values always read from window.TCConfig)
    CHARGE_PERFECT_MIN: CHARGE_FALLBACK.CHARGE_PERFECT_MIN,
    CHARGE_PERFECT_MAX: CHARGE_FALLBACK.CHARGE_PERFECT_MAX,
    CHARGE_WARN_START: CHARGE_FALLBACK.CHARGE_WARN_START,
    OVERLOAD_EJECT_TIME: CHARGE_FALLBACK.OVERLOAD_EJECT_TIME,
    OVERLOAD_POWER_MULT: 0.72,
    RESONANCE_MULT: 1.22,
    REBOUND_WINDOW: 0.18,
    BASE_LAUNCH_SPEED: 830,
    RIDER_MASS: 62,
    BIKE_HIT_GRACE_TIME: 0.28,

    // Ragdoll anti-pancake, lively restitution & exaggerated knockback
    RAGDOLL_SUBSTEPS: 2,
    RAGDOLL_ITERS: 8,
    RAGDOLL_BOUNCE_MIN: 0.58,
    RAGDOLL_BOUNCE_MAX: 0.68,
    RAGDOLL_LOW_SPEED: 45,
    RAGDOLL_FRIC_HIGH: 0.26,
    RAGDOLL_FRIC_LOW: 0.62,
    RAGDOLL_AIR_DAMP_HIGH: 0.9994,
    RAGDOLL_AIR_DAMP_LOW: 0.992,
    RAGDOLL_KNOCK_MULT_MIN: 2.0,
    RAGDOLL_KNOCK_MULT_MAX: 2.6,
    RAGDOLL_KNOCK_SPREAD: 0.65,
    RAGDOLL_KNOCK_POP_MIN: 200,
    RAGDOLL_KNOCK_POP_MAX: 380,
    RAGDOLL_KNOCK_COOLDOWN: 0.14,
    RAGDOLL_MAX_NODE_SPEED: 2200,
    TRAMPOLINE_COOLDOWN: 0.35,
    TRAMPOLINE_RIDER_MIN_SPEED: 110,
    TRAMPOLINE_EXHAUSTED_BOUNCE: 0.25,
    TRAMPOLINE_BOOSTS: [280, 200, 130, 60],
    TRAMPOLINE_RIGID_MIN_SPEED: 120,
    TWITCH_MAX_SPEED: 90,
    TWITCH_COOLDOWN: 1.5,
    TWITCH_MAX_USES: 4,
    PART_HIT_COOLDOWN: 0.25,
    MIN_RAGDOLL_HIT_SPEED: 145,
    MIN_RAGDOLL_SHARP_SPEED: 95,
    LIMB_LOOSEN_HITS: 3,
    LIMB_LOOSEN_HEAVY_SPEED: 380,
    LIMB_LOOSE_STIFFNESS: 0.42,
    LIMB_STUCK_SEC: 0.35,
    LIMB_STUCK_SOFT_STIFFNESS: 0.32,
    LIMB_STUCK_SOFT_DURATION: 0.28,
    LIMB_STUCK_UNSTUCK_IMPULSE: 130,
    GLASS_RIDER_BREAK_SPEED: 85,
    GLASS_RIDER_VEL_RETAIN: 0.96,
    WOOD_RIDER_BREAK_SPEED: 155,
    WOOD_RIDER_VEL_RETAIN: 0.76,

    // Breakables & Explosives (420px blast radius + massive Verlet velocity injection)
    CYLINDER_FUSE: 0.7,
    EXPLOSIVE_BARREL_FUSE: 0.35,
    CHAIN_FUSE: 0.18,
    BIKE_EXPLOSION_RADIUS: 420,
    BIKE_EXPLOSION_POWER: 1450,
    CYLINDER_EXPLOSION_RADIUS: 420,
    CYLINDER_EXPLOSION_POWER: 1380,
    EXPLOSION_RADIAL_MIN: 900,
    EXPLOSION_RADIAL_MAX: 1450,
    EXPLOSION_LIFT_MIN: 550,
    EXPLOSION_LIFT_MAX: 850,
    EXPLOSION_SPIN_MIN: 18,
    EXPLOSION_SPIN_MAX: 30
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }

  // Strictly read 2s golden charge & 2.5s overload timing from window.TCConfig
  function getChargeTiming() {
    var cfg = (global && global.TCConfig) ? global.TCConfig : null;
    var cSub = (cfg && cfg.CHARGE) ? cfg.CHARGE : null;

    function pick(topKey, subKey, fallback) {
      if (cfg && typeof cfg[topKey] === 'number' && isFinite(cfg[topKey])) {
        return cfg[topKey];
      }
      if (cSub && typeof cSub[topKey] === 'number' && isFinite(cSub[topKey])) {
        return cSub[topKey];
      }
      if (cSub && subKey && typeof cSub[subKey] === 'number' && isFinite(cSub[subKey])) {
        return cSub[subKey];
      }
      return fallback;
    }

    var perfectMin = pick('CHARGE_PERFECT_MIN', 'PERFECT_MIN', CHARGE_FALLBACK.CHARGE_PERFECT_MIN);
    var perfectMax = pick('CHARGE_PERFECT_MAX', 'PERFECT_MAX', CHARGE_FALLBACK.CHARGE_PERFECT_MAX);
    var warnStart = pick('CHARGE_WARN_START', 'WARN_START', CHARGE_FALLBACK.CHARGE_WARN_START);
    var overloadTime = pick('OVERLOAD_EJECT_TIME', 'MAX_TIME', CHARGE_FALLBACK.OVERLOAD_EJECT_TIME);

    return {
      CHARGE_PERFECT_MIN: perfectMin,
      CHARGE_PERFECT_MAX: perfectMax,
      CHARGE_WARN_START: warnStart,
      OVERLOAD_EJECT_TIME: overloadTime
    };
  }

  function resolveGravity(opts) {
    if (opts && typeof opts.gravity === 'number' && isFinite(opts.gravity)) {
      return opts.gravity;
    }
    var cfg = (global && global.TCConfig) ? global.TCConfig : null;
    if (cfg && typeof cfg.GRAVITY === 'number' && isFinite(cfg.GRAVITY)) {
      return cfg.GRAVITY;
    }
    if (cfg && cfg.WORLD && typeof cfg.WORLD.GRAVITY === 'number' && isFinite(cfg.WORLD.GRAVITY)) {
      return cfg.WORLD.GRAVITY;
    }
    return CONSTANTS.GRAVITY;
  }

  function getScoringLimits() {
    var cfg = (global && global.TCConfig && global.TCConfig.SCORING) ? global.TCConfig.SCORING : null;
    var minHit = (cfg && typeof cfg.MIN_IMPACT_SPEED === 'number' && isFinite(cfg.MIN_IMPACT_SPEED))
      ? cfg.MIN_IMPACT_SPEED
      : CONSTANTS.MIN_RAGDOLL_HIT_SPEED;
    var partCd = (cfg && typeof cfg.HIT_COOLDOWN_PER_PART === 'number' && isFinite(cfg.HIT_COOLDOWN_PER_PART))
      ? cfg.HIT_COOLDOWN_PER_PART
      : CONSTANTS.PART_HIT_COOLDOWN;
    return {
      minHitSpeed: Math.max(120, minHit),
      minSharpSpeed: Math.max(CONSTANTS.MIN_RAGDOLL_SHARP_SPEED, minHit * 0.65),
      partCooldown: Math.max(0.25, partCd)
    };
  }

  function getTwitchLimits() {
    var cfg = (global && global.TCConfig && global.TCConfig.RAGDOLL) ? global.TCConfig.RAGDOLL : null;
    var cd = (cfg && typeof cfg.TWITCH_COOLDOWN === 'number' && isFinite(cfg.TWITCH_COOLDOWN))
      ? cfg.TWITCH_COOLDOWN
      : CONSTANTS.TWITCH_COOLDOWN;
    var maxUses = (cfg && typeof cfg.TWITCH_MAX_USES === 'number' && isFinite(cfg.TWITCH_MAX_USES))
      ? Math.max(1, Math.floor(cfg.TWITCH_MAX_USES))
      : CONSTANTS.TWITCH_MAX_USES;
    return {
      cooldown: Math.max(1.5, cd),
      maxUses: Math.min(4, maxUses)
    };
  }

  function getRagdollConfig() {
    var cfg = (global && global.TCConfig && global.TCConfig.RAGDOLL) ? global.TCConfig.RAGDOLL : null;
    function pickNum(key, fallback) {
      return (cfg && typeof cfg[key] === 'number' && isFinite(cfg[key])) ? cfg[key] : fallback;
    }
    return {
      substeps: Math.max(2, Math.round(pickNum('SUBSTEPS', CONSTANTS.RAGDOLL_SUBSTEPS))),
      iters: clamp(Math.round(pickNum('CONSTRAINT_ITERATIONS', CONSTANTS.RAGDOLL_ITERS)), 7, 10),
      bounceMin: pickNum('BOUNCE_MIN', CONSTANTS.RAGDOLL_BOUNCE_MIN),
      bounceMax: pickNum('BOUNCE_MAX', CONSTANTS.RAGDOLL_BOUNCE_MAX),
      lowSpeed: pickNum('LOW_SPEED_THRESHOLD', CONSTANTS.RAGDOLL_LOW_SPEED),
      fricHigh: pickNum('FRICTION', CONSTANTS.RAGDOLL_FRIC_HIGH),
      fricLow: pickNum('FRICTION_LOW_SPEED', CONSTANTS.RAGDOLL_FRIC_LOW),
      airDampHigh: pickNum('AIR_DAMPING', CONSTANTS.RAGDOLL_AIR_DAMP_HIGH),
      airDampLow: pickNum('AIR_DAMPING_LOW_SPEED', CONSTANTS.RAGDOLL_AIR_DAMP_LOW),
      knockMultMin: pickNum('KNOCKBACK_MULT_MIN', CONSTANTS.RAGDOLL_KNOCK_MULT_MIN),
      knockMultMax: pickNum('KNOCKBACK_MULT_MAX', CONSTANTS.RAGDOLL_KNOCK_MULT_MAX),
      knockSpread: pickNum('KNOCKBACK_SPREAD_RATIO', CONSTANTS.RAGDOLL_KNOCK_SPREAD),
      knockPopMin: pickNum('KNOCKBACK_POP_MIN', CONSTANTS.RAGDOLL_KNOCK_POP_MIN),
      knockPopMax: pickNum('KNOCKBACK_POP_MAX', CONSTANTS.RAGDOLL_KNOCK_POP_MAX),
      knockCooldown: pickNum('KNOCKBACK_COOLDOWN', CONSTANTS.RAGDOLL_KNOCK_COOLDOWN),
      settleSpeed: pickNum('SETTLE_SPEED_THRESHOLD', 24),
      limbLoosenHits: Math.max(1, Math.round(pickNum('LIMB_LOOSEN_HITS', CONSTANTS.LIMB_LOOSEN_HITS))),
      limbLoosenHeavySpeed: pickNum('LIMB_LOOSEN_HEAVY_SPEED', CONSTANTS.LIMB_LOOSEN_HEAVY_SPEED),
      limbLooseStiffness: clamp(pickNum('LIMB_LOOSE_STIFFNESS', CONSTANTS.LIMB_LOOSE_STIFFNESS), 0.15, 0.98),
      limbStuckSec: Math.max(0.05, pickNum('LIMB_STUCK_SEC', CONSTANTS.LIMB_STUCK_SEC)),
      glassRiderBreakSpeed: pickNum('GLASS_RIDER_BREAK_SPEED', CONSTANTS.GLASS_RIDER_BREAK_SPEED),
      glassRiderVelRetain: clamp(pickNum('GLASS_RIDER_VEL_RETAIN', CONSTANTS.GLASS_RIDER_VEL_RETAIN), 0.5, 1.0),
      woodRiderBreakSpeed: pickNum('WOOD_RIDER_BREAK_SPEED', CONSTANTS.WOOD_RIDER_BREAK_SPEED),
      woodRiderVelRetain: clamp(pickNum('WOOD_RIDER_VEL_RETAIN', CONSTANTS.WOOD_RIDER_VEL_RETAIN), 0.3, 1.0)
    };
  }

  function getExplosionConfig() {
    var root = (global && global.TCConfig) ? global.TCConfig : null;
    var exp = (root && root.EXPLOSION) ? root.EXPLOSION : null;
    var bike = (root && root.BIKE) ? root.BIKE : null;
    function pickNum(obj, key, fallback) {
      return (obj && typeof obj[key] === 'number' && isFinite(obj[key])) ? obj[key] : fallback;
    }
    var radius = pickNum(exp, 'RADIUS', pickNum(bike, 'EXPLOSION_RADIUS', CONSTANTS.BIKE_EXPLOSION_RADIUS));
    return {
      radius: Math.max(420, radius),
      radialMin: pickNum(exp, 'RADIAL_MIN', CONSTANTS.EXPLOSION_RADIAL_MIN),
      radialMax: pickNum(exp, 'RADIAL_MAX', CONSTANTS.EXPLOSION_RADIAL_MAX),
      liftMin: pickNum(exp, 'LIFT_MIN', CONSTANTS.EXPLOSION_LIFT_MIN),
      liftMax: pickNum(exp, 'LIFT_MAX', CONSTANTS.EXPLOSION_LIFT_MAX),
      spinMin: pickNum(exp, 'SPIN_MIN', CONSTANTS.EXPLOSION_SPIN_MIN),
      spinMax: pickNum(exp, 'SPIN_MAX', CONSTANTS.EXPLOSION_SPIN_MAX)
    };
  }

  function getBikeDetachedConfig() {
    var bike = (global && global.TCConfig && global.TCConfig.BIKE) ? global.TCConfig.BIKE : null;
    function pickNum(key, fallback) {
      return (bike && typeof bike[key] === 'number' && isFinite(bike[key])) ? bike[key] : fallback;
    }
    return {
      chassisFricMult: pickNum('DETACHED_CHASSIS_FRICTION_MULT', CONSTANTS.BIKE_DETACHED_CHASSIS_FRIC_MULT),
      slopeFricMult: pickNum('DETACHED_SLOPE_FRICTION_MULT', CONSTANTS.BIKE_DETACHED_SLOPE_FRIC_MULT),
      cornerBounce: pickNum('DETACHED_CORNER_BOUNCE', CONSTANTS.BIKE_DETACHED_CORNER_BOUNCE),
      rollDrag: pickNum('DETACHED_ROLL_DRAG', CONSTANTS.BIKE_DETACHED_ROLL_DRAG)
    };
  }

  function getHighlightsConfig() {
    var root = (global && global.TCConfig && global.TCConfig.HIGHLIGHTS) ? global.TCConfig.HIGHLIGHTS : null;
    var p = (root && root.PARAMS) ? root.PARAMS : null;
    var meta = (root && root.META) ? root.META : null;
    function pickNum(obj, key, fallback) {
      return (obj && typeof obj[key] === 'number' && isFinite(obj[key])) ? obj[key] : fallback;
    }
    return {
      twitchLockSec: pickNum(root, 'TWITCH_LOCK_SEC', 1.40),
      meta: meta,

      // midair_reunion / aerial_fireworks
      midairMinAirSec: pickNum(p, 'MIDAIR_MIN_AIR_SEC', 0.16),
      midairObjMinSpeed: pickNum(p, 'MIDAIR_OBJ_MIN_SPEED', 160),
      midairPalletMinSpeed: pickNum(p, 'MIDAIR_PALLET_MIN_SPEED', 260),
      midairMinRelSpeed: pickNum(p, 'MIDAIR_MIN_REL_SPEED', 240),
      midairMinApproachSpeed: pickNum(p, 'MIDAIR_MIN_APPROACH_SPEED', 180),
      midairCooldown: pickNum(p, 'MIDAIR_COOLDOWN', 0.85),

      // double_crush
      doubleCrushWindow: pickNum(p, 'DOUBLE_CRUSH_WINDOW', 0.16),
      doubleCrushMinSpeed: pickNum(p, 'DOUBLE_CRUSH_MIN_SPEED', 210),
      doubleCrushMaxDot: pickNum(p, 'DOUBLE_CRUSH_MAX_DOT', -0.55),
      doubleCrushDynMinSpeed: pickNum(p, 'DOUBLE_CRUSH_DYN_MIN_SPEED', 130),
      doubleCrushCooldown: pickNum(p, 'DOUBLE_CRUSH_COOLDOWN', 1.20),
      doubleCrushMaxMergedSpeed: pickNum(p, 'DOUBLE_CRUSH_MAX_MERGED_SPEED', 1800),

      // revive_ambush
      reviveStillSpeed: pickNum(p, 'REVIVE_STILL_SPEED', 32),
      reviveStillSec: pickNum(p, 'REVIVE_STILL_SEC', 1.40),
      reviveMinImpactSpeed: pickNum(p, 'REVIVE_MIN_IMPACT_SPEED', 190),

      // multi_spin_slam
      spinMinTurns: pickNum(p, 'SPIN_MIN_TURNS', 2.0),
      spinSlamMinSpeed: pickNum(p, 'SPIN_SLAM_MIN_SPEED', 280),

      // pinball_bounce
      pinballWindow: pickNum(p, 'PINBALL_WINDOW', 0.75),
      pinballMinSpeed: pickNum(p, 'PINBALL_MIN_SPEED', 185),
      pinballMaxDot: pickNum(p, 'PINBALL_MAX_DOT', -0.10),
      pinballCooldown: pickNum(p, 'PINBALL_COOLDOWN', 0.65),
      pinballZoneRadius: pickNum(p, 'PINBALL_ZONE_RADIUS', 160),
      pinballZoneDecaySec: pickNum(p, 'PINBALL_ZONE_DECAY_SEC', 3.0)
    };
  }

  function resolveHighlightTier(hlCfg, id) {
    if (hlCfg && hlCfg.meta && hlCfg.meta[id] && hlCfg.meta[id].tier) {
      return hlCfg.meta[id].tier;
    }
    return HIGHLIGHT_TIER_FALLBACK[id] || 'T2';
  }

  function materialRestitution(mat, explicitBounce) {
    if (typeof explicitBounce === 'number' && isFinite(explicitBounce)) {
      return Math.max(0, explicitBounce);
    }
    switch (mat) {
      case 'rubber':
      case 'trampoline':
      case 'bumper': return 0.92;
      case 'metal':
      case 'steel':  return 0.36;
      case 'glass':  return 0.22;
      case 'wood':   return 0.26;
      case 'ice':    return 0.18;
      default:       return 0.28;
    }
  }

  function materialFriction(mat) {
    switch (mat) {
      case 'ice':     return 0.05;
      case 'glass':   return 0.20;
      case 'metal':
      case 'steel':   return 0.32;
      case 'wood':    return 0.42;
      case 'rubber':  return 0.78;
      default:        return 0.50;
    }
  }

  function defaultBreakableHp(mat) {
    if (mat === 'glass') return 42;
    if (mat === 'wood') return 82;
    return 65;
  }

  // ---- Geometry Primitives ----

  function makeOBB(x, y, w, h, angle) {
    var a = angle || 0;
    var c = Math.cos(a);
    var s = Math.sin(a);
    return {
      x: x,
      y: y,
      w: w,
      h: h,
      hx: w * 0.5,
      hy: h * 0.5,
      angle: a,
      cos: c,
      sin: s
    };
  }

  // Returns null or { nx, ny, penetration, contactX, contactY }
  // Normal (nx, ny) points FROM obb TOWARD circle.
  function circleVsOBB(cx, cy, r, obb) {
    var cos = obb.cos !== undefined ? obb.cos : Math.cos(obb.angle || 0);
    var sin = obb.sin !== undefined ? obb.sin : Math.sin(obb.angle || 0);
    var hx = obb.hx !== undefined ? obb.hx : obb.w * 0.5;
    var hy = obb.hy !== undefined ? obb.hy : obb.h * 0.5;

    var dx = cx - obb.x;
    var dy = cy - obb.y;
    var maxR = r + Math.sqrt(hx * hx + hy * hy);
    if (dx * dx + dy * dy > maxR * maxR) return null;

    var lx = dx * cos + dy * sin;
    var ly = -dx * sin + dy * cos;

    var qx = clamp(lx, -hx, hx);
    var qy = clamp(ly, -hy, hy);

    var diffX = lx - qx;
    var diffY = ly - qy;
    var distSq = diffX * diffX + diffY * diffY;

    var lnx, lny, pen;
    if (distSq > 1e-9) {
      if (distSq >= r * r) return null;
      var dist = Math.sqrt(distSq);
      lnx = diffX / dist;
      lny = diffY / dist;
      pen = r - dist;
    } else {
      var penX = hx - Math.abs(lx);
      var penY = hy - Math.abs(ly);
      if (penX < penY) {
        lnx = lx >= 0 ? 1 : -1;
        lny = 0;
        qx = lnx * hx;
        pen = penX + r;
      } else {
        lnx = 0;
        lny = ly >= 0 ? 1 : -1;
        qy = lny * hy;
        pen = penY + r;
      }
    }

    return {
      nx: lnx * cos - lny * sin,
      ny: lnx * sin + lny * cos,
      penetration: pen,
      contactX: obb.x + qx * cos - qy * sin,
      contactY: obb.y + qx * sin + qy * cos
    };
  }

  function getOBBCorners(obb) {
    var ux = obb.cos * obb.hx;
    var uy = obb.sin * obb.hx;
    var vx = -obb.sin * obb.hy;
    var vy = obb.cos * obb.hy;
    return [
      { x: obb.x - ux - vx, y: obb.y - uy - vy },
      { x: obb.x + ux - vx, y: obb.y + uy - vy },
      { x: obb.x + ux + vx, y: obb.y + uy + vy },
      { x: obb.x - ux + vx, y: obb.y - uy + vy }
    ];
  }

  // SAT OBB vs OBB. Normal (nx, ny) points FROM b TOWARD a.
  function obbVsOBB(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    var rA = Math.sqrt(a.hx * a.hx + a.hy * a.hy);
    var rB = Math.sqrt(b.hx * b.hx + b.hy * b.hy);
    if (dx * dx + dy * dy > (rA + rB) * (rA + rB)) return null;

    var axes = [
      { x: a.cos, y: a.sin, fromA: true },
      { x: -a.sin, y: a.cos, fromA: true },
      { x: b.cos, y: b.sin, fromA: false },
      { x: -b.sin, y: b.cos, fromA: false }
    ];

    var minOverlap = Infinity;
    var bestAxis = null;

    for (var i = 0; i < 4; i++) {
      var ax = axes[i].x;
      var ay = axes[i].y;
      var projA = a.hx * Math.abs(a.cos * ax + a.sin * ay) +
                  a.hy * Math.abs(-a.sin * ax + a.cos * ay);
      var projB = b.hx * Math.abs(b.cos * ax + b.sin * ay) +
                  b.hy * Math.abs(-b.sin * ax + b.cos * ay);
      var dist = Math.abs(dx * ax + dy * ay);
      var overlap = projA + projB - dist;
      if (!isFinite(overlap) || overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = axes[i];
      }
    }

    if (!bestAxis) return null;

    var nx = bestAxis.x;
    var ny = bestAxis.y;
    if (dx * nx + dy * ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    var incident = bestAxis.fromA ? b : a;
    var corners = getOBBCorners(incident);
    var dir = bestAxis.fromA ? 1 : -1;
    var bestProj = -Infinity;
    var projs = [0, 0, 0, 0];
    for (var k = 0; k < 4; k++) {
      var p = (corners[k].x * nx + corners[k].y * ny) * dir;
      projs[k] = p;
      if (p > bestProj) bestProj = p;
    }

    var cx = 0;
    var cy = 0;
    var count = 0;
    var tol = 2.5;
    for (var m = 0; m < 4; m++) {
      if (projs[m] >= bestProj - tol) {
        cx += corners[m].x;
        cy += corners[m].y;
        count++;
      }
    }
    if (count > 0) {
      cx /= count;
      cy /= count;
    } else {
      cx = (a.x + b.x) * 0.5;
      cy = (a.y + b.y) * 0.5;
    }

    return {
      nx: nx,
      ny: ny,
      penetration: minOverlap,
      contactX: cx,
      contactY: cy
    };
  }

  function circleVsCircle(ax, ay, ar, bx, by, br) {
    var dx = ax - bx;
    var dy = ay - by;
    var sumR = ar + br;
    var dSq = dx * dx + dy * dy;
    if (dSq >= sumR * sumR) return null;
    var dist = Math.sqrt(dSq);
    var nx = dist > 1e-6 ? dx / dist : 0;
    var ny = dist > 1e-6 ? dy / dist : -1;
    return {
      nx: nx,
      ny: ny,
      penetration: sumR - dist,
      contactX: bx + nx * br,
      contactY: by + ny * br
    };
  }

  // ---- Built-in Seated Rider Pose Fallback ----
  // Local bike coordinates: +x forward, +y down, chassis center (0, 0)
  function getSeatedJointWorldPos(bike, chargeRatio) {
    var c = clamp(chargeRatio || 0, 0, 1);
    var cos = Math.cos(bike.angle || 0);
    var sin = Math.sin(bike.angle || 0);
    var bx = bike.x || 0;
    var by = bike.y || 0;

    var local = {
      hip:    { x: -14 + 3 * c,  y: -10 + 4 * c },
      neck:   { x:  -2 + 7 * c,  y: -36 + 11 * c },
      head:   { x:   2 + 9 * c,  y: -49 + 13 * c },
      elbowL: { x:   8 + 4 * c,  y: -26 + 7 * c },
      handL:  { x:  21 + 1 * c,  y: -24 + 3 * c },
      elbowR: { x:   6 + 4 * c,  y: -24 + 7 * c },
      handR:  { x:  19 + 1 * c,  y: -23 + 3 * c },
      kneeL:  { x:   2 + 2 * c,  y:   0 + 3 * c },
      footL:  { x:  -5,          y:  15 },
      kneeR:  { x:   0 + 2 * c,  y:   2 + 3 * c },
      footR:  { x:  -7,          y:  16 }
    };

    var out = {};
    for (var i = 0; i < NODE_NAMES.length; i++) {
      var name = NODE_NAMES[i];
      var p = local[name];
      out[name] = {
        x: bx + p.x * cos - p.y * sin,
        y: by + p.x * sin + p.y * cos
      };
    }
    return out;
  }

  function resolveSeatedJointPos(bike, chargeRatio) {
    var fallback = getSeatedJointWorldPos(bike, chargeRatio);
    var external = null;
    if (global && global.TCSprites && typeof global.TCSprites.getSeatedJointWorldPos === 'function') {
      try {
        external = global.TCSprites.getSeatedJointWorldPos(bike, chargeRatio);
      } catch (_err) {
        external = null;
      }
    }
    if (!external || typeof external !== 'object') return fallback;

    var merged = {};
    for (var i = 0; i < NODE_NAMES.length; i++) {
      var name = NODE_NAMES[i];
      var pt = external[name];
      if (pt && typeof pt.x === 'number' && typeof pt.y === 'number' && isFinite(pt.x) && isFinite(pt.y)) {
        merged[name] = { x: pt.x, y: pt.y };
      } else {
        merged[name] = fallback[name];
      }
    }
    return merged;
  }

  // ---- Rotor Blade Helpers ----
  function getRotorBlades(rotor) {
    var blades = Math.max(1, Math.round(rotor.blades || 2));
    var len = rotor.len || 90;
    var thickness = rotor.thickness || 14;
    var baseAngle = rotor.angle || 0;
    var list = [];
    for (var i = 0; i < blades; i++) {
      var a = baseAngle + (i * TWO_PI) / blades;
      var c = Math.cos(a);
      var s = Math.sin(a);
      list.push({
        x: rotor.x + c * len * 0.5,
        y: rotor.y + s * len * 0.5,
        w: len,
        h: thickness,
        hx: len * 0.5,
        hy: thickness * 0.5,
        angle: a,
        cos: c,
        sin: s,
        rotor: rotor
      });
    }
    return list;
  }

  // ---- Movable Factory ----
  function createRuntimeMovable(raw, idx) {
    var kind = raw.kind || 'crate';
    var shape = 'obb';
    var w = raw.w;
    var h = raw.h;
    var r = raw.r;
    var mass = raw.mass;
    var friction = 0.4;
    var bounce = 0.28;
    var explosive = Boolean(raw.explosive);
    var fuseDuration = CONSTANTS.EXPLOSIVE_BARREL_FUSE;

    if (kind === 'boulder') {
      shape = 'circle';
      r = (typeof r === 'number' && isFinite(r) && r > 0) ? r : (w ? w * 0.5 : 24);
      w = r * 2;
      h = r * 2;
      mass = (typeof mass === 'number' && isFinite(mass) && mass > 0) ? mass : 120;
      friction = 0.15;
      bounce = 0.34;
    } else if (kind === 'barrel') {
      if (r && (!w || !h)) {
        shape = 'circle';
        w = r * 2;
        h = r * 2;
      } else {
        shape = 'obb';
        w = w || 28;
        h = h || 40;
        r = hypot(w, h) * 0.5;
      }
      mass = mass || 45;
      friction = 0.18;
      bounce = 0.42;
    } else if (kind === 'minecart') {
      shape = 'obb';
      w = w || 56;
      h = h || 34;
      r = hypot(w, h) * 0.5;
      mass = mass || 90;
      friction = 0.025;
      bounce = 0.34;
    } else if (kind === 'trolley') {
      shape = 'obb';
      w = w || 44;
      h = h || 34;
      r = hypot(w, h) * 0.5;
      mass = mass || 24;
      friction = 0.02;
      bounce = 0.40;
    } else if (kind === 'cylinder') {
      if (r && (!w || !h)) {
        shape = 'circle';
        w = r * 2;
        h = r * 2;
      } else {
        shape = 'obb';
        w = w || 18;
        h = h || 44;
        r = hypot(w, h) * 0.5;
      }
      mass = mass || 35;
      friction = 0.20;
      bounce = 0.45;
      explosive = raw.explosive !== false;
      fuseDuration = CONSTANTS.CYLINDER_FUSE;
    } else if (kind === 'pallet_swing') {
      shape = 'obb';
      w = w || 72;
      h = h || 14;
      r = hypot(w, h) * 0.5;
      mass = mass || 65;
      friction = 0.32;
      bounce = 0.34;
    } else {
      if (r && (!w || !h)) {
        shape = 'circle';
        w = r * 2;
        h = r * 2;
      } else {
        shape = 'obb';
        w = w || 38;
        h = h || 38;
        r = hypot(w, h) * 0.5;
      }
      mass = mass || 28;
      friction = 0.44;
      bounce = 0.22;
    }

    var inertia = shape === 'circle'
      ? 0.5 * mass * r * r
      : (mass * (w * w + h * h)) / 12;

    var anchorX = typeof raw.anchorX === 'number' ? raw.anchorX : raw.x;
    var anchorY = typeof raw.anchorY === 'number' ? raw.anchorY : (raw.y - 120);
    var ropeLen = kind === 'pallet_swing'
      ? Math.max(24, hypot(raw.x - anchorX, raw.y - anchorY))
      : 0;

    return {
      id: raw.id !== undefined ? raw.id : ('mov_' + idx),
      index: idx,
      kind: kind,
      shape: shape,
      x: raw.x || 0,
      y: raw.y || 0,
      w: w,
      h: h,
      hx: w * 0.5,
      hy: h * 0.5,
      r: r,
      angle: raw.angle || 0,
      cos: Math.cos(raw.angle || 0),
      sin: Math.sin(raw.angle || 0),
      vx: raw.vx || 0,
      vy: raw.vy || 0,
      omega: raw.omega || 0,
      mass: mass,
      invMass: 1 / mass,
      inertia: inertia,
      invInertia: 1 / inertia,
      friction: friction,
      bounce: bounce,
      explosive: explosive,
      fuseDuration: fuseDuration,
      hissing: false,
      fuseTimer: 0,
      hissDir: (idx % 2 === 0 ? 1 : -1),
      exploded: false,
      removed: false,
      anchorX: anchorX,
      anchorY: anchorY,
      ropeLen: ropeLen,
      _airTime: 0,
      _wasDisturbed: false,
      _externallyDisturbed: false,
      _hadStaticContact: false,
      _trampolineCd: 0,
      _trampolineStreak: 0,
      _trampolineContact: false,
      _nonTrampolineGround: false
    };
  }

  function syncMovableTrig(m) {
    m.cos = Math.cos(m.angle);
    m.sin = Math.sin(m.angle);
  }

  // ---- Input Normalization ----
  function normalizeInput(input) {
    if (!input) {
      return { throttle: false, charge: false };
    }
    var throttle = Boolean(
      input.throttle || input.gas || input.key1 || input.accelerate
    );
    var charge = Boolean(
      input.charge || input.chargeHeld || input.eject || input.key2 || input.twitch || input.jump
    );
    return { throttle: throttle, charge: charge };
  }

  // ---- World Factory ----
  function createWorld(map, options) {
    var opts = options || {};
    var gravity = resolveGravity(opts);
    var onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : null;

    var world = {
      map: null,
      bounds: { width: 3200, height: 1200 },
      gravity: gravity,
      time: 0,
      bike: null,
      rider: null,
      solids: [],
      rotors: [],
      movables: [],
      events: [],
      _prevCharge: false,
      _prevThrottle: false,
      _hitCooldowns: {},
      _bikeHitRiderCd: 0,
      _movableHitRiderCd: {},
      _knockbackCd: {},
      _terrainBounceCd: 0,
      _trampolineCd: 0,
      _trampolineStreak: 0,
      _bikeTrampolineCd: 0,
      _bikeDamageCd: 0,
      _midairCooldowns: {},
      _doubleCrushCd: 0,
      _pinballCd: 0,
      _pinballZones: [],
      _lastSubDt: CONSTANTS.MAX_SUBSTEP_DT
    };

    function pushEvent(ev) {
      world.events.push(ev);
      if (onEvent) {
        try {
          onEvent(ev);
        } catch (_e) {
          // Keep simulation deterministic if listener throws
        }
      }
    }

    function initFromMap(m) {
      var src = m || {};
      world.map = src;
      world.time = 0;
      world.events = [];
      world._prevCharge = false;
      world._prevThrottle = false;
      world._hitCooldowns = {};
      world._bikeHitRiderCd = 0;
      world._movableHitRiderCd = {};
      world._knockbackCd = {};
      world._terrainBounceCd = 0;
      world._trampolineCd = 0;
      world._trampolineStreak = 0;
      world._bikeTrampolineCd = 0;
      world._bikeDamageCd = 0;
      world._midairCooldowns = {};
      world._doubleCrushCd = 0;
      world._pinballCd = 0;
      world._pinballZones = [];
      world._lastSubDt = CONSTANTS.MAX_SUBSTEP_DT;

      var bounds = src.bounds || {};
      world.bounds = {
        width: bounds.width || 3200,
        height: bounds.height || 1200
      };

      // Clone solids
      world.solids = [];
      var rawSolids = src.solids || [];
      for (var i = 0; i < rawSolids.length; i++) {
        var s = rawSolids[i];
        var angle = s.angle || 0;
        var mat = s.material || 'concrete';
        var hp = typeof s.hp === 'number' ? s.hp : defaultBreakableHp(mat);
        world.solids.push({
          id: s.id !== undefined ? s.id : ('solid_' + i),
          index: i,
          x: s.x || 0,
          y: s.y || 0,
          w: s.w || 100,
          h: s.h || 20,
          hx: (s.w || 100) * 0.5,
          hy: (s.h || 20) * 0.5,
          angle: angle,
          cos: Math.cos(angle),
          sin: Math.sin(angle),
          material: mat,
          breakable: Boolean(s.breakable),
          hp: hp,
          maxHp: hp,
          broken: false,
          sharp: Boolean(s.sharp),
          bounce: materialRestitution(mat, s.bounce),
          friction: materialFriction(mat)
        });
      }

      // Clone rotors
      world.rotors = [];
      var rawRotors = src.rotors || [];
      for (var r = 0; r < rawRotors.length; r++) {
        var rt = rawRotors[r];
        world.rotors.push({
          id: rt.id !== undefined ? rt.id : ('rotor_' + r),
          index: r,
          x: rt.x || 0,
          y: rt.y || 0,
          len: rt.len || 90,
          thickness: rt.thickness || 14,
          speed: typeof rt.speed === 'number' ? rt.speed : 2.5,
          blades: Math.max(1, Math.round(rt.blades || 2)),
          sharp: Boolean(rt.sharp),
          angle: rt.angle || 0
        });
      }

      // Clone movables
      world.movables = [];
      var rawMovables = src.movables || [];
      for (var k = 0; k < rawMovables.length; k++) {
        world.movables.push(createRuntimeMovable(rawMovables[k], k));
      }

      // Init motorcycle
      var start = src.start || { x: 160, y: 200 };
      world.bike = {
        x: start.x,
        y: start.y,
        vx: 0,
        vy: 0,
        angle: 0,
        omega: 0,
        mass: CONSTANTS.BIKE_MASS,
        invMass: 1 / CONSTANTS.BIKE_MASS,
        inertia: CONSTANTS.BIKE_INERTIA,
        invInertia: 1 / CONSTANTS.BIKE_INERTIA,
        hp: CONSTANTS.BIKE_MAX_HP,
        durability: CONSTANTS.BIKE_MAX_HP,
        maxHp: CONSTANTS.BIKE_MAX_HP,
        exploded: false,
        wheelR: {
          x: start.x - CONSTANTS.WHEEL_BASE_HALF,
          y: start.y + CONSTANTS.WHEEL_MOUNT_Y + CONSTANTS.SUSP_REST,
          r: CONSTANTS.WHEEL_RADIUS,
          comp: 0,
          prevComp: 0,
          compVel: 0,
          peakComp: 0,
          grounded: false,
          normalX: 0,
          normalY: -1
        },
        wheelF: {
          x: start.x + CONSTANTS.WHEEL_BASE_HALF,
          y: start.y + CONSTANTS.WHEEL_MOUNT_Y + CONSTANTS.SUSP_REST,
          r: CONSTANTS.WHEEL_RADIUS,
          comp: 0,
          prevComp: 0,
          compVel: 0,
          peakComp: 0,
          grounded: false,
          normalX: 0,
          normalY: -1
        },
        compR: 0,
        compF: 0,
        wheelAngleR: 0,
        wheelAngleF: 0,
        grounded: false,
        reboundTimer: 0,
        isRebounding: false,
        chargeTime: 0,
        chargeRatio: 0,
        overloadWarn: false,
        overloadRatio: 0,
        inPerfectZone: false,
        chargeZone: 'idle',
        isCharging: false,
        throttleActive: false,
        _airTime: 0,
        _trampolineStreak: 0
      };

      // Init rider (seated)
      var seated = resolveSeatedJointPos(world.bike, 0);
      var nodes = {};
      var nodeList = [];
      for (var n = 0; n < NODE_NAMES.length; n++) {
        var name = NODE_NAMES[n];
        var spec = NODE_SPECS[name];
        var pt = seated[name];
        var node = {
          name: name,
          x: pt.x,
          y: pt.y,
          oldX: pt.x,
          oldY: pt.y,
          ox: pt.x,
          oy: pt.y,
          vx: 0,
          vy: 0,
          r: spec.r,
          mass: spec.mass,
          invMass: 1 / spec.mass,
          stuckTimer: 0,
          unstuckCd: 0
        };
        nodes[name] = node;
        nodeList.push(node);
      }

      var bones = [];
      for (var b = 0; b < BONE_LINKS.length; b++) {
        var aName = BONE_LINKS[b][0];
        var bName = BONE_LINKS[b][1];
        var d = hypot(nodes[aName].x - nodes[bName].x, nodes[aName].y - nodes[bName].y);
        var lowerLimbSide = (bName === 'kneeL' || bName === 'footL')
          ? 'L'
          : ((bName === 'kneeR' || bName === 'footR') ? 'R' : null);
        bones.push({
          a: nodes[aName],
          b: nodes[bName],
          aName: aName,
          bName: bName,
          restLen: clamp(d, 8, 48),
          stiffness: 0.98,
          baseStiffness: 0.98,
          stuckSoftTimer: 0,
          straddleTimer: 0,
          lowerLimbSide: lowerLimbSide
        });
      }

      var twitchLim = getTwitchLimits();
      world.rider = {
        seated: true,
        ejected: false,
        ejectTime: -1,
        ejectReason: null,
        nodes: nodes,
        nodeList: nodeList,
        bones: bones,
        shoeLost: null,
        shoeLostSides: { L: false, R: false },
        lowerLimbDamage: {
          L: { hits: 0, heavy: false, hitCd: 0 },
          R: { hits: 0, heavy: false, hitCd: 0 }
        },
        tucking: false,
        twitchCooldown: 0,
        twitchCount: 0,
        twitchMaxUses: twitchLim.maxUses,
        twitchRemaining: twitchLim.maxUses,
        outOfBounds: false,
        com: { x: start.x, y: start.y - 20, vx: 0, vy: 0, speed: 0 },
        _airTime: 0,
        _stillTimer: 0,
        _twitchLockTimer: 0,
        _airSpinSigned: 0,
        _prevTorsoAngle: null,
        _crushHistory: [],
        _pinballChain: [],
        _trampolineCd: 0,
        _trampolineStreak: 0
      };
      updateRiderCOM();
    }

    // ---- Breakable Helper ----
    function damageBreakableSolid(solid, impactForce, by, hitX, hitY) {
      if (!solid.breakable || solid.broken) return false;
      var threshold = solid.material === 'glass' ? 24 : 48;
      if (impactForce < threshold) return false;
      solid.hp -= impactForce;
      if (solid.hp <= 0) {
        solid.hp = 0;
        solid.broken = true;
        pushEvent({
          type: 'breakable_shatter',
          solidIndex: solid.index,
          solidId: solid.id,
          x: hitX !== undefined ? hitX : solid.x,
          y: hitY !== undefined ? hitY : solid.y,
          w: solid.w,
          h: solid.h,
          angle: solid.angle,
          material: solid.material,
          force: impactForce,
          by: by || 'impact'
        });
        return true;
      }
      return false;
    }

    // ---- Lower-Limb Damage / Shoe-Lost & Limb Helpers ----
    function getLowerLimbSide(nodeName) {
      if (nodeName === 'kneeL' || nodeName === 'footL') return 'L';
      if (nodeName === 'kneeR' || nodeName === 'footR') return 'R';
      return null;
    }

    function isLimbNode(nodeName) {
      return nodeName === 'footL' || nodeName === 'footR' ||
             nodeName === 'kneeL' || nodeName === 'kneeR' ||
             nodeName === 'handL' || nodeName === 'handR' ||
             nodeName === 'elbowL' || nodeName === 'elbowR';
    }

    function loosenLowerLimbSide(side, reason) {
      var rider = world.rider;
      if (!rider || (side !== 'L' && side !== 'R')) return;
      if (!rider.shoeLostSides) {
        rider.shoeLostSides = { L: false, R: false };
      }
      if (rider.shoeLostSides[side]) return;

      var ragCfg = getRagdollConfig();
      var looseStiff = ragCfg.limbLooseStiffness;

      rider.shoeLostSides[side] = true;
      rider.shoeLost = (rider.shoeLostSides.L && rider.shoeLostSides.R) ? 'both' : side;

      for (var i = 0; i < rider.bones.length; i++) {
        var bone = rider.bones[i];
        if (bone.lowerLimbSide === side) {
          bone.baseStiffness = looseStiff;
          bone.stiffness = Math.min(bone.stiffness, looseStiff);
        }
      }

      var footNode = (rider.nodes && rider.nodes[side === 'L' ? 'footL' : 'footR']) || rider.com;
      pushEvent({
        type: 'shoe_lost',
        side: side,
        x: footNode.x,
        y: footNode.y,
        vx: footNode.vx || 0,
        vy: footNode.vy || 0,
        reason: reason || 'impact'
      });
    }

    function recordLowerLimbImpact(node, impactSpd, fromExplosion) {
      var rider = world.rider;
      if (!rider || !node) return;
      var side = getLowerLimbSide(node.name);
      if (!side) return;
      if (rider.shoeLostSides && rider.shoeLostSides[side]) return;

      var ragCfg = getRagdollConfig();
      var dmg = rider.lowerLimbDamage[side];
      if (fromExplosion) {
        dmg.heavy = true;
        loosenLowerLimbSide(side, 'explosion');
        return;
      }

      var spd = impactSpd || 0;
      if (spd >= ragCfg.limbLoosenHeavySpeed) {
        dmg.heavy = true;
        dmg.hits += 1;
        loosenLowerLimbSide(side, 'heavy');
        return;
      }

      var limits = getScoringLimits();
      if (spd >= limits.minHitSpeed && dmg.hitCd <= 0) {
        dmg.hits += 1;
        dmg.hitCd = 0.16;
        if (dmg.hits >= ragCfg.limbLoosenHits) {
          loosenLowerLimbSide(side, 'hits');
        }
      }
    }

    // ---- Highlight Detectors (Physical Set-Pieces) ----
    function tryTriggerReviveAmbush(partName, x, y, speed, source, hlCfg) {
      var rider = world.rider;
      if (!rider || rider.seated) return false;
      if (rider._twitchLockTimer > 0) return false;
      if (rider._stillTimer < hlCfg.reviveStillSec) return false;
      if (speed < hlCfg.reviveMinImpactSpeed) return false;

      rider._stillTimer = 0;
      pushEvent({
        type: 'highlight',
        id: 'revive_ambush',
        tier: resolveHighlightTier(hlCfg, 'revive_ambush'),
        x: x,
        y: y,
        speed: speed,
        part: partName || 'hip',
        bodyPart: partName || 'hip',
        source: source || 'dynamic'
      });
      return true;
    }

    function recordCoreCrushImpact(nd, x, y, speed, nx, ny, sourceId, isDynamic, dynSpeed, hlCfg) {
      var rider = world.rider;
      if (!rider || rider.seated || !nd || !CRUSH_CORE_NODES[nd.name]) return false;
      if (speed < hlCfg.doubleCrushMinSpeed) return false;

      var nLen = hypot(nx || 0, ny || 0);
      var unx = nLen > 1e-5 ? nx / nLen : 0;
      var uny = nLen > 1e-5 ? ny / nLen : -1;

      var hist = rider._crushHistory;
      if (!hist) {
        hist = [];
        rider._crushHistory = hist;
      }
      var now = world.time;
      var win = hlCfg.doubleCrushWindow;
      var writeIdx = 0;
      for (var i = 0; i < hist.length; i++) {
        if (now - hist[i].time <= win) {
          hist[writeIdx++] = hist[i];
        }
      }
      hist.length = writeIdx;

      if (world._doubleCrushCd <= 0) {
        var bestMatch = null;
        for (var j = 0; j < hist.length; j++) {
          var prev = hist[j];
          if (prev.sourceId === sourceId) continue;
          var dot = prev.nx * unx + prev.ny * uny;
          if (dot > hlCfg.doubleCrushMaxDot) continue;
          var hasFastDyn = (prev.isDynamic && prev.dynSpeed >= hlCfg.doubleCrushDynMinSpeed) ||
                           (isDynamic && dynSpeed >= hlCfg.doubleCrushDynMinSpeed);
          if (!hasFastDyn) continue;
          if (!bestMatch || prev.speed > bestMatch.speed) {
            bestMatch = prev;
          }
        }
        if (bestMatch) {
          var mergedSpeed = Math.min(hlCfg.doubleCrushMaxMergedSpeed, bestMatch.speed + speed);
          world._doubleCrushCd = hlCfg.doubleCrushCooldown;
          hist.length = 0;
          pushEvent({
            type: 'highlight',
            id: 'double_crush',
            tier: resolveHighlightTier(hlCfg, 'double_crush'),
            x: (bestMatch.x + x) * 0.5,
            y: (bestMatch.y + y) * 0.5,
            speed: mergedSpeed,
            mergedSpeed: mergedSpeed,
            part: nd.name,
            bodyPart: nd.name,
            sources: [bestMatch.sourceId, sourceId]
          });
          return true;
        }
      }

      hist.push({
        time: now,
        x: x,
        y: y,
        speed: speed,
        nx: unx,
        ny: uny,
        sourceId: sourceId,
        isDynamic: Boolean(isDynamic),
        dynSpeed: dynSpeed || 0,
        part: nd.name
      });
      if (hist.length > 16) {
        hist.shift();
      }
      return false;
    }

    function recordPinballImpact(nd, x, y, speed, nx, ny, hlCfg) {
      var rider = world.rider;
      if (!rider || rider.seated || !nd) return false;
      if (rider._twitchLockTimer > 0) return false;
      if (speed < hlCfg.pinballMinSpeed) return false;

      var nLen = hypot(nx || 0, ny || 0);
      var unx = nLen > 1e-5 ? nx / nLen : 0;
      var uny = nLen > 1e-5 ? ny / nLen : -1;

      var chain = rider._pinballChain;
      if (!chain) {
        chain = [];
        rider._pinballChain = chain;
      }
      var now = world.time;
      var win = hlCfg.pinballWindow;
      while (chain.length > 0 && (now - chain[0].time) > win) {
        chain.shift();
      }

      if (chain.length === 0) {
        chain.push({ time: now, x: x, y: y, speed: speed, nx: unx, ny: uny, part: nd.name });
        return false;
      }

      var last = chain[chain.length - 1];
      var dtSinceLast = now - last.time;
      var dot = last.nx * unx + last.ny * uny;

      if (dot <= hlCfg.pinballMaxDot) {
        // Require >1 substep gap so a simultaneous multi-node crush on 1 substep never mimics 3 bounces
        if (dtSinceLast < 0.012) {
          return false;
        }
        chain.push({ time: now, x: x, y: y, speed: speed, nx: unx, ny: uny, part: nd.name });
      } else {
        // Same-surface multi-node cluster within 60ms keeps the chain intact; later non-reversing bounce resets
        if (dtSinceLast <= 0.06) {
          if (speed > last.speed) {
            last.speed = speed;
          }
          return false;
        }
        chain.length = 0;
        chain.push({ time: now, x: x, y: y, speed: speed, nx: unx, ny: uny, part: nd.name });
        return false;
      }

      if (chain.length >= 3 && world._pinballCd <= 0) {
        // Prune expired zones (> 3.0s)
        var zones = world._pinballZones;
        var zWrite = 0;
        for (var zi = 0; zi < zones.length; zi++) {
          if (now - zones[zi].lastTime <= hlCfg.pinballZoneDecaySec) {
            zones[zWrite++] = zones[zi];
          }
        }
        zones.length = zWrite;

        var matchedZone = null;
        for (var zj = 0; zj < zones.length; zj++) {
          if (hypot(x - zones[zj].x, y - zones[zj].y) <= hlCfg.pinballZoneRadius) {
            matchedZone = zones[zj];
            break;
          }
        }

        var zoneCount;
        if (matchedZone) {
          matchedZone.count += 1;
          matchedZone.lastTime = now;
          zoneCount = matchedZone.count;
        } else {
          zones.push({ x: x, y: y, count: 1, lastTime: now });
          zoneCount = 1;
        }

        world._pinballCd = hlCfg.pinballCooldown;
        chain.length = 0;

        if (zoneCount <= 2) {
          pushEvent({
            type: 'highlight',
            id: 'pinball_bounce',
            tier: resolveHighlightTier(hlCfg, 'pinball_bounce'),
            x: x,
            y: y,
            speed: speed,
            part: nd.name,
            bodyPart: nd.name,
            zoneCount: zoneCount
          });
          return true;
        }
      }
      return false;
    }

    // ---- Explosive Ignition & Detonation ----
    function igniteMovable(m, customFuse) {
      if (!m.explosive || m.exploded || m.removed) return;
      if (!m.hissing) {
        m.hissing = true;
        m.fuseTimer = typeof customFuse === 'number' ? customFuse : m.fuseDuration;
        pushEvent({
          type: 'cylinder_hiss',
          movableId: m.id,
          kind: m.kind,
          x: m.x,
          y: m.y,
          fuse: m.fuseTimer
        });
      } else if (typeof customFuse === 'number' && customFuse < m.fuseTimer) {
        m.fuseTimer = customFuse;
      }
    }

    function triggerExplosion(ex, ey, radius, power, source, sourceObj) {
      var expCfg = getExplosionConfig();
      var effRadius = Math.max(radius || 0, expCfg.radius);
      var effPower = Math.max(power || 0, expCfg.radialMax);

      // If rider is still seated and caught in blast, force eject BEFORE pushing explosion event
      if (world.rider.seated) {
        var distBike = hypot(world.bike.x - ex, world.bike.y - ey);
        if (distBike < effRadius * 1.05) {
          ejectRiderInternal('explosion', { powerMult: 0.35, noRecoil: source === 'bike' });
        }
      }

      pushEvent({
        type: 'explosion',
        source: source || 'explosion',
        x: ex,
        y: ey,
        radius: effRadius,
        power: effPower
      });

      // 1. Blast breakable solids in radius
      for (var i = 0; i < world.solids.length; i++) {
        var s = world.solids[i];
        if (!s.breakable || s.broken) continue;
        var hit = circleVsOBB(ex, ey, effRadius, s);
        if (hit) {
          var distS = hypot(hit.contactX - ex, hit.contactY - ey);
          var falloffS = clamp(1 - distS / effRadius, 0.2, 1);
          damageBreakableSolid(s, effPower * 0.48 * falloffS, 'explosion', hit.contactX, hit.contactY);
        }
      }

      // 2. Blast ragdoll nodes via direct Verlet velocity injection (oldX/oldY & ox/oy)
      if (!world.rider.seated) {
        var nodes = world.rider.nodeList;
        var subDt = world._lastSubDt || CONSTANTS.MAX_SUBSTEP_DT;
        var comX = world.rider.com.x;
        var comY = world.rider.com.y;
        var maxForce = 0;
        var bestNode = null;
        var spinDir = (comX - ex) >= 0 ? 1 : -1;

        for (var n = 0; n < nodes.length; n++) {
          var node = nodes[n];
          var dx = node.x - ex;
          var dy = node.y - ey;
          var dist = hypot(dx, dy);
          if (dist < effRadius) {
            var t = clamp(1 - dist / effRadius, 0, 1);
            var falloff = Math.pow(t, 0.55);
            var nx = dist > 1e-4 ? dx / dist : (spinDir * 0.45);
            var ny = dist > 1e-4 ? dy / dist : -0.89;

            // Radial blast 900~1450 px/s + mandatory upward launch -550~-850 px/s + comical high-speed spin
            var radialSpd = expCfg.radialMin + (expCfg.radialMax - expCfg.radialMin) * falloff;
            var liftSpd = -(expCfg.liftMin + (expCfg.liftMax - expCfg.liftMin) * falloff);
            var spinOmega = spinDir * (expCfg.spinMin + (expCfg.spinMax - expCfg.spinMin) * falloff);
            var spinVx = clamp(-spinOmega * (node.y - comY), -650, 650);
            var spinVy = clamp( spinOmega * (node.x - comX), -650, 650);

            var baseDvx = nx * radialSpd;
            var baseDvy = ny > 0
              ? liftSpd
              : Math.max(-1650, ny * radialSpd + liftSpd);

            var curVxExp = (node.x - node.oldX) / subDt;
            var curVyExp = (node.y - node.oldY) / subDt;
            var newVxExp = curVxExp + baseDvx + spinVx;
            var newVyExp = Math.min(curVyExp + baseDvy, liftSpd) + spinVy;
            var totalSpdExp = hypot(newVxExp, newVyExp);
            if (totalSpdExp > CONSTANTS.RAGDOLL_MAX_NODE_SPEED) {
              var expCap = CONSTANTS.RAGDOLL_MAX_NODE_SPEED / totalSpdExp;
              newVxExp *= expCap;
              newVyExp *= expCap;
            }

            node.oldX = node.x - newVxExp * subDt;
            node.oldY = node.y - newVyExp * subDt;
            node.ox = node.oldX;
            node.oy = node.oldY;
            node.vx = newVxExp;
            node.vy = newVyExp;

            var nodeForce = hypot(baseDvx, baseDvy);
            if (nodeForce > maxForce) {
              maxForce = nodeForce;
              bestNode = node;
            }
            recordLowerLimbImpact(node, nodeForce, true);
          }
        }
        updateRiderCOM();

        if (bestNode) {
          tryTriggerReviveAmbush(
            bestNode.name,
            bestNode.x,
            bestNode.y,
            maxForce,
            source || 'explosion',
            getHighlightsConfig()
          );
        }

        var expLimits = getScoringLimits();
        if (bestNode && maxForce >= expLimits.minHitSpeed && (world._hitCooldowns[bestNode.name] || 0) <= 0) {
          world._hitCooldowns[bestNode.name] = expLimits.partCooldown;
          pushEvent({
            type: 'hit',
            part: bestNode.name,
            node: bestNode.name,
            x: bestNode.x,
            y: bestNode.y,
            force: maxForce,
            impact: maxForce,
            speed: maxForce,
            sharp: false,
            material: 'explosion',
            source: source || 'explosion',
            nx: 0,
            ny: -1
          });
        }
      }

      // 3. Blast nearby movables (barrels, crates, minecarts, trolleys, boulders) & chain-ignite explosives
      for (var k = 0; k < world.movables.length; k++) {
        var m = world.movables[k];
        if (m.removed || m === sourceObj) continue;
        var mdx = m.x - ex;
        var mdy = m.y - ey;
        var mdist = hypot(mdx, mdy);
        if (mdist < effRadius + m.r) {
          m._wasDisturbed = true;
          m._externallyDisturbed = true;
          var mt = clamp(1 - mdist / (effRadius + m.r), 0, 1);
          var mfall = 0.2 + 0.8 * Math.pow(mt, 0.6);
          var mnx = mdist > 1e-4 ? mdx / mdist : (k % 2 === 0 ? 0.5 : -0.5);
          var mny = mdist > 1e-4 ? mdy / mdist : -0.86;
          var massFactor = clamp(Math.sqrt(50 / m.mass), 0.55, 1.35);
          var mRadial = (560 + 620 * mfall) * massFactor;
          var mLift = -(360 + 320 * mfall) * massFactor;
          m.vx += mnx * mRadial;
          m.vy += mny > 0 ? mLift : Math.max(-1350, mny * mRadial + mLift);
          m.omega += (mnx >= 0 ? 1 : -1) * (10 + 14 * mfall);
          if (m.explosive && !m.exploded) {
            igniteMovable(m, CONSTANTS.CHAIN_FUSE);
          }
        }
      }

      // 4. Blast bike
      var bike = world.bike;
      if (sourceObj === bike) {
        bike.vx += (Math.random() - 0.5) * 260;
        bike.vy -= 560;
        bike.omega += (bike.vx >= 0 ? 1 : -1) * 12.0;
      } else {
        var bdx = bike.x - ex;
        var bdy = bike.y - ey;
        var bdist = hypot(bdx, bdy);
        if (bdist < effRadius + 55) {
          var bt = clamp(1 - bdist / (effRadius + 55), 0, 1);
          var bfall = 0.2 + 0.8 * Math.pow(bt, 0.6);
          var bnx = bdist > 1e-4 ? bdx / bdist : 0;
          var bny = bdist > 1e-4 ? bdy / bdist : -1;
          var bdv = effPower * bfall * 0.62;
          bike.vx += bnx * bdv;
          bike.vy += (bny > 0 ? -360 * bfall : Math.max(-1050, bny * bdv - 360 * bfall));
          bike.omega += (bnx >= 0 ? 1 : -1) * bfall * 10.5;
          damageBike(bfall * 75, bike.x, bike.y, false);
        }
      }
    }

    function damageBike(amount, hx, hy, sharp) {
      var bike = world.bike;
      if (bike.exploded || amount <= 0) return;
      bike.hp = Math.max(0, bike.hp - amount);
      bike.durability = bike.hp;
      pushEvent({
        type: 'bike_damage',
        x: hx,
        y: hy,
        damage: amount,
        hp: bike.hp,
        durability: bike.durability,
        maxHp: bike.maxHp,
        sharp: Boolean(sharp)
      });
      if (bike.hp <= 0 && !bike.exploded) {
        bike.exploded = true;
        triggerExplosion(
          bike.x,
          bike.y,
          CONSTANTS.BIKE_EXPLOSION_RADIUS,
          CONSTANTS.BIKE_EXPLOSION_POWER,
          'bike',
          bike
        );
      }
    }

    // ---- Rider Ejection (2s Golden Zone + 2.5s Overload + Newton's 3rd Law) ----
    function computeChargePowerMult(chargeTime, timing) {
      var pMin = timing.CHARGE_PERFECT_MIN;
      var pMax = timing.CHARGE_PERFECT_MAX;
      var oTime = timing.OVERLOAD_EJECT_TIME;

      if (chargeTime >= oTime) {
        return CONSTANTS.OVERLOAD_POWER_MULT;
      }
      if (chargeTime >= pMin && chargeTime <= pMax) {
        return 1.0;
      }
      if (chargeTime < pMin) {
        var t = clamp(chargeTime / Math.max(0.01, pMin), 0, 1);
        return 0.42 + t * 0.50;
      }
      // Warning zone between CHARGE_PERFECT_MAX and OVERLOAD_EJECT_TIME
      var over = clamp((chargeTime - pMax) / Math.max(0.01, oTime - pMax), 0, 1);
      return 0.94 - over * 0.14;
    }

    function ejectRiderInternal(reason, overrideOpts) {
      var rider = world.rider;
      var bike = world.bike;
      if (!rider.seated) return;

      var cfg = overrideOpts || {};
      var timing = getChargeTiming();
      var chargeTime = bike.chargeTime;
      var chargeRatio = Math.min(1, Math.max(0, chargeTime / Math.max(0.01, timing.CHARGE_PERFECT_MAX)));
      var chargeZone = bike.chargeZone;

      var isOverload = reason === 'overload';
      var isFlip = reason === 'flip';
      var isPerfect = Boolean(
        reason === 'manual' &&
        chargeTime >= timing.CHARGE_PERFECT_MIN &&
        chargeTime <= timing.CHARGE_PERFECT_MAX
      );

      var powerMult;
      if (typeof cfg.powerMult === 'number') {
        powerMult = cfg.powerMult;
      } else if (isOverload) {
        powerMult = CONSTANTS.OVERLOAD_POWER_MULT;
      } else if (isFlip) {
        powerMult = 0.45;
      } else {
        powerMult = computeChargePowerMult(chargeTime, timing);
      }

      var resonant = false;
      if (!isOverload && !isFlip && reason === 'manual') {
        var rebounding = bike.reboundTimer > 0 ||
          bike.wheelF.compVel < -0.5 ||
          bike.wheelR.compVel < -0.5;
        if (rebounding) {
          resonant = true;
          powerMult *= CONSTANTS.RESONANCE_MULT;
        }
      }

      // Ejection direction: chassis upward normal (sin(a), -cos(a))
      var upX = Math.sin(bike.angle);
      var upY = -Math.cos(bike.angle);
      var launchSpeed = CONSTANTS.BASE_LAUNCH_SPEED * powerMult;
      var launchVx = upX * launchSpeed;
      var launchVy = upY * launchSpeed;

      // Capture exact seated world positions for zero-jump Verlet handoff
      var seated = resolveSeatedJointPos(bike, chargeRatio);
      var nodes = rider.nodes;
      var subDt = world._lastSubDt || CONSTANTS.MAX_SUBSTEP_DT;

      var comX = 0;
      var comY = 0;
      var totalMass = 0;
      for (var i = 0; i < NODE_NAMES.length; i++) {
        var nm = NODE_NAMES[i];
        var nd = nodes[nm];
        nd.x = seated[nm].x;
        nd.y = seated[nm].y;
        comX += nd.x * nd.mass;
        comY += nd.y * nd.mass;
        totalMass += nd.mass;
      }
      comX /= totalMass;
      comY /= totalMass;

      // Lock bone rest lengths to exact seated geometry -> strictly zero frame-1 pop
      for (var b = 0; b < rider.bones.length; b++) {
        var bone = rider.bones[b];
        var bd = hypot(bone.a.x - bone.b.x, bone.a.y - bone.b.y);
        bone.restLen = clamp(bd, 8, 52);
      }

      // Awkward tumble angular velocity on overload auto-eject (or flip)
      var extraSpin = 0;
      if (isOverload) {
        extraSpin = (bike.omega >= 0 ? 1 : -1) * (9.5 + (Math.abs(Math.sin(world.time * 17.3)) * 3.5));
      } else if (isFlip) {
        extraSpin = bike.omega * 0.75;
      }

      // Seamlessly inherit bike velocity + rigid angular velocity + launch impulse
      for (var j = 0; j < NODE_NAMES.length; j++) {
        var node = nodes[NODE_NAMES[j]];
        var rxBike = node.x - bike.x;
        var ryBike = node.y - bike.y;
        var vx = bike.vx - bike.omega * ryBike + launchVx;
        var vy = bike.vy + bike.omega * rxBike + launchVy;

        if (extraSpin !== 0) {
          vx += -extraSpin * (node.y - comY);
          vy += extraSpin * (node.x - comX);
        }

        node.oldX = node.x - vx * subDt;
        node.oldY = node.y - vy * subDt;
        node.ox = node.oldX;
        node.oy = node.oldY;
        node.vx = vx;
        node.vy = vy;
      }

      // Newton's 3rd Law recoil on the motorcycle (equal & opposite impulse)
      if (!cfg.noRecoil) {
        var jx = CONSTANTS.RIDER_MASS * launchVx;
        var jy = CONSTANTS.RIDER_MASS * launchVy;
        bike.vx -= jx * bike.invMass;
        bike.vy -= jy * bike.invMass;
        var seatRx = comX - bike.x;
        var seatRy = comY - bike.y;
        var recoilTorque = seatRx * (-jy) - seatRy * (-jx);
        bike.omega += recoilTorque * bike.invInertia * 0.45;
      }

      rider.seated = false;
      rider.ejected = true;
      rider.ejectTime = world.time;
      rider.ejectReason = reason || 'manual';
      rider.tucking = false;
      rider.twitchCooldown = 0;
      rider._airTime = 0;
      rider._stillTimer = 0;
      rider._twitchLockTimer = 0;
      rider._airSpinSigned = 0;
      rider._prevTorsoAngle = Math.atan2(nodes.neck.y - nodes.hip.y, nodes.neck.x - nodes.hip.x);
      rider._crushHistory = [];
      rider._pinballChain = [];
      rider._trampolineCd = 0;
      rider._trampolineStreak = 0;
      world._trampolineCd = 0;
      world._trampolineStreak = 0;
      bike.isCharging = false;
      bike.chargeTime = 0;
      bike.chargeRatio = 0;
      bike.overloadWarn = false;
      bike.overloadRatio = 0;
      bike.inPerfectZone = false;
      bike.chargeZone = 'idle';

      updateRiderCOM();

      if (isOverload) {
        pushEvent({
          type: 'auto_eject_overload',
          x: comX,
          y: comY,
          chargeTime: chargeTime,
          overloadTime: timing.OVERLOAD_EJECT_TIME,
          powerMult: CONSTANTS.OVERLOAD_POWER_MULT,
          angle: bike.angle
        });
      }

      if (isPerfect) {
        pushEvent({
          type: 'perfect_eject',
          x: comX,
          y: comY,
          vx: rider.com.vx,
          vy: rider.com.vy,
          chargeTime: chargeTime,
          resonant: resonant,
          powerMult: powerMult,
          angle: bike.angle
        });
      }

      pushEvent({
        type: 'eject',
        reason: rider.ejectReason,
        x: comX,
        y: comY,
        vx: rider.com.vx,
        vy: rider.com.vy,
        chargeTime: chargeTime,
        chargeZone: chargeZone,
        perfect: isPerfect,
        overload: isOverload,
        resonant: resonant,
        powerMult: powerMult
      });
    }

    // ---- Sync Seated Rider Nodes ----
    function updateSeatedRiderNodes(subDt) {
      var bike = world.bike;
      var rider = world.rider;
      var seated = resolveSeatedJointPos(bike, bike.chargeRatio);
      for (var i = 0; i < NODE_NAMES.length; i++) {
        var name = NODE_NAMES[i];
        var node = rider.nodes[name];
        var pt = seated[name];
        node.x = pt.x;
        node.y = pt.y;
        var vx = bike.vx - bike.omega * (pt.y - bike.y);
        var vy = bike.vy + bike.omega * (pt.x - bike.x);
        node.oldX = pt.x - vx * subDt;
        node.oldY = pt.y - vy * subDt;
        node.ox = node.oldX;
        node.oy = node.oldY;
        node.vx = vx;
        node.vy = vy;
      }
      rider._airTime = 0;
      rider._stillTimer = 0;
      rider._airSpinSigned = 0;
      rider._prevTorsoAngle = null;
      rider._trampolineCd = 0;
      rider._trampolineStreak = 0;
      world._trampolineCd = 0;
      world._trampolineStreak = 0;
      updateRiderCOM();
    }

    function updateRiderCOM() {
      var list = world.rider.nodeList;
      var cx = 0, cy = 0, vx = 0, vy = 0, tm = 0;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        cx += n.x * n.mass;
        cy += n.y * n.mass;
        vx += n.vx * n.mass;
        vy += n.vy * n.mass;
        tm += n.mass;
      }
      if (tm > 0) {
        cx /= tm;
        cy /= tm;
        vx /= tm;
        vy /= tm;
      }
      world.rider.com.x = cx;
      world.rider.com.y = cy;
      world.rider.com.vx = vx;
      world.rider.com.vy = vy;
      world.rider.com.speed = hypot(vx, vy);
    }

    // ---- Post-Eject Dying Twitch (Pure Torso Torque, Zero Direct Score, Max 4 / 1.5s CD) ----
    function tryDyingTwitch() {
      var rider = world.rider;
      var twitchLim = getTwitchLimits();
      if (rider.seated) return false;
      if (rider.twitchCooldown > 0) return false;
      if (rider.twitchCount >= twitchLim.maxUses || rider.twitchRemaining <= 0) return false;
      if (rider.com.speed >= CONSTANTS.TWITCH_MAX_SPEED) return false;

      var head = rider.nodes.head;
      var neck = rider.nodes.neck;
      var hip = rider.nodes.hip;
      var kneeL = rider.nodes.kneeL;
      var kneeR = rider.nodes.kneeR;

      var tx = neck.x - hip.x;
      var ty = neck.y - hip.y;
      var len = hypot(tx, ty);
      if (len < 1e-3) {
        tx = 0;
        ty = -1;
      } else {
        tx /= len;
        ty /= len;
      }
      var dir = ((Math.floor(world.time * 1000) + Math.floor(hip.x)) % 2 === 0) ? 1 : -1;
      var px = -ty * dir;
      var py = tx * dir;

      var subDt = world._lastSubDt || CONSTANTS.MAX_SUBSTEP_DT;
      var upperDv = 115;
      var upperMass = head.mass + neck.mass;
      var lowerMass = hip.mass + kneeL.mass + kneeR.mass;
      var lowerDv = upperDv * (upperMass / lowerMass);

      // Equal and opposite impulse -> pure rotational torque, zero net linear thrust, no score hit event
      head.oldX -= px * upperDv * subDt;
      head.oldY -= py * upperDv * subDt;
      neck.oldX -= px * upperDv * subDt;
      neck.oldY -= py * upperDv * subDt;

      hip.oldX += px * lowerDv * subDt;
      hip.oldY += py * lowerDv * subDt;
      kneeL.oldX += px * lowerDv * subDt;
      kneeL.oldY += py * lowerDv * subDt;
      kneeR.oldX += px * lowerDv * subDt;
      kneeR.oldY += py * lowerDv * subDt;

      var hlCfg = getHighlightsConfig();
      rider._stillTimer = 0;
      rider._airSpinSigned = 0;
      rider._prevTorsoAngle = Math.atan2(neck.y - hip.y, neck.x - hip.x);
      rider._twitchLockTimer = hlCfg.twitchLockSec;
      if (rider._pinballChain) rider._pinballChain.length = 0;

      rider.twitchCount += 1;
      rider.twitchRemaining = Math.max(0, twitchLim.maxUses - rider.twitchCount);
      rider.twitchCooldown = twitchLim.cooldown;
      pushEvent({
        type: 'twitch',
        x: rider.com.x,
        y: rider.com.y,
        twitchCount: rider.twitchCount,
        twitchRemaining: rider.twitchRemaining,
        twitchMaxUses: twitchLim.maxUses
      });
      return true;
    }

    // ---- Bike Rigid Body & Dual-Wheel Suspension ----
    function stepBike(subDt, input, rotorBladesAll) {
      var bike = world.bike;
      var rider = world.rider;

      bike.vy += world.gravity * subDt;

      var cos = Math.cos(bike.angle);
      var sin = Math.sin(bike.angle);
      var fwdX = cos;
      var fwdY = sin;
      var downX = -sin;
      var downY = cos;

      var wheelDefs = [
        { w: bike.wheelR, lx: -CONSTANTS.WHEEL_BASE_HALF, isRear: true },
        { w: bike.wheelF, lx:  CONSTANTS.WHEEL_BASE_HALF, isRear: false }
      ];

      var anyGrounded = false;
      var anyRebounding = false;
      var bikeTouchedTrampoline = false;
      var bikeTouchedOtherGround = false;

      for (var wi = 0; wi < 2; wi++) {
        var wd = wheelDefs[wi];
        var wh = wd.w;
        var prevComp = wh.comp;

        var mountX = bike.x + wd.lx * cos - CONSTANTS.WHEEL_MOUNT_Y * sin;
        var mountY = bike.y + wd.lx * sin + CONSTANTS.WHEEL_MOUNT_Y * cos;

        var extHubX = mountX + downX * CONSTANTS.SUSP_REST;
        var extHubY = mountY + downY * CONSTANTS.SUSP_REST;

        var bestHit = null;
        var bestCompPx = 0;
        var bestSolid = null;
        var bestRotor = null;

        for (var si = 0; si < world.solids.length; si++) {
          var s = world.solids[si];
          if (s.broken) continue;
          var hit = circleVsOBB(extHubX, extHubY, wh.r, s);
          if (!hit) continue;
          var align = -(hit.nx * downX + hit.ny * downY);
          if (align > 0.15) {
            var compPx = hit.penetration / Math.max(0.4, align);
            if (compPx > bestCompPx) {
              bestCompPx = compPx;
              bestHit = hit;
              bestSolid = s;
              bestRotor = null;
            }
          }
        }

        for (var ri = 0; ri < rotorBladesAll.length; ri++) {
          var rb = rotorBladesAll[ri];
          var rhit = circleVsOBB(extHubX, extHubY, wh.r, rb);
          if (!rhit) continue;
          var ralign = -(rhit.nx * downX + rhit.ny * downY);
          if (ralign > 0.15) {
            var rcompPx = rhit.penetration / Math.max(0.4, ralign);
            if (rcompPx > bestCompPx) {
              bestCompPx = rcompPx;
              bestHit = rhit;
              bestSolid = null;
              bestRotor = rb.rotor;
            }
          }
        }

        if (bestHit) {
          anyGrounded = true;
          wh.grounded = true;
          wh.normalX = bestHit.nx;
          wh.normalY = bestHit.ny;

          var clampedCompPx = clamp(bestCompPx, 0, CONSTANTS.SUSP_MAX);
          wh.comp = clampedCompPx / CONSTANTS.SUSP_MAX;
          wh.compVel = (wh.comp - prevComp) / subDt;
          if (wh.comp > wh.peakComp) wh.peakComp = wh.comp;

          if (wh.peakComp >= 0.22 && wh.compVel < -0.55) {
            anyRebounding = true;
          }

          var travel = CONSTANTS.SUSP_REST - clampedCompPx;
          wh.x = mountX + downX * travel;
          wh.y = mountY + downY * travel;

          var rx = bestHit.contactX - bike.x;
          var ry = bestHit.contactY - bike.y;
          var vSurfX = 0;
          var vSurfY = 0;
          if (bestRotor) {
            vSurfX = -bestRotor.speed * (bestHit.contactY - bestRotor.y);
            vSurfY =  bestRotor.speed * (bestHit.contactX - bestRotor.x);
          }
          var vRelX = (bike.vx - bike.omega * ry) - vSurfX;
          var vRelY = (bike.vy + bike.omega * rx) - vSurfY;
          var vRelN = vRelX * bestHit.nx + vRelY * bestHit.ny;

          var fSpring = CONSTANTS.SUSP_K * clampedCompPx - CONSTANTS.SUSP_DAMP * vRelN;
          if (fSpring < 0) fSpring = 0;

          var surfBounce = bestSolid ? bestSolid.bounce : 0.35;
          var wheelOnTrampoline = Boolean(bestSolid && bestSolid.material === 'trampoline');
          if (wheelOnTrampoline) {
            bikeTouchedTrampoline = true;
          } else if (bestSolid && bestHit.ny < -0.35) {
            bikeTouchedOtherGround = true;
          }
          var bikeTrampExhausted = wheelOnTrampoline && (bike._trampolineStreak || 0) >= 3;
          if (surfBounce > 0.7 && vRelN < -60 && !bikeTrampExhausted) {
            fSpring += (-vRelN) * bike.mass * surfBounce * 18;
          }

          var fx = bestHit.nx * fSpring;
          var fy = bestHit.ny * fSpring;
          bike.vx += fx * bike.invMass * subDt;
          bike.vy += fy * bike.invMass * subDt;
          bike.omega += (rx * fy - ry * fx) * bike.invInertia * subDt;

          if (wheelOnTrampoline && (-vRelN) >= CONSTANTS.TRAMPOLINE_RIGID_MIN_SPEED && bestHit.ny <= 0.35 && world._bikeTrampolineCd <= 0) {
            var wbStreak = bike._trampolineStreak || 0;
            var wbPop = wbStreak === 0 ? 150 : (wbStreak === 1 ? 85 : 0);
            bike._trampolineStreak = wbStreak + 1;
            world._bikeTrampolineCd = 0.32;
            var wbE = bikeTrampExhausted ? 0.30 : Math.min(surfBounce, 0.92);
            var targetOutVn = (-vRelN) * wbE * 0.55 + wbPop;
            if (targetOutVn > 0) {
              var bikeCurVn = bike.vx * bestHit.nx + bike.vy * bestHit.ny;
              var neededDv = targetOutVn - bikeCurVn;
              if (neededDv > 0) {
                var wbnx = bestHit.nx;
                var wbny = Math.min(bestHit.ny - 0.18, -0.45);
                var wbLen = hypot(wbnx, wbny);
                if (wbLen > 1e-4) {
                  wbnx /= wbLen;
                  wbny /= wbLen;
                } else {
                  wbnx = 0;
                  wbny = -1;
                }
                bike.vx += wbnx * neededDv;
                bike.vy += wbny * neededDv;
              }
            }
          }

          if (bestCompPx > CONSTANTS.SUSP_MAX) {
            var excess = bestCompPx - CONSTANTS.SUSP_MAX;
            var impactSpd = -vRelN;
            var brokenThrough = false;
            if (bestSolid && bestSolid.breakable && impactSpd > 140) {
              brokenThrough = damageBreakableSolid(bestSolid, impactSpd * 0.45, 'bike', bestHit.contactX, bestHit.contactY);
            }
            if (!brokenThrough) {
              bike.x += bestHit.nx * excess;
              bike.y += bestHit.ny * excess;
              if (vRelN < 0) {
                var rCrossN = rx * bestHit.ny - ry * bestHit.nx;
                var denom = bike.invMass + rCrossN * rCrossN * bike.invInertia;
                var e = wheelOnTrampoline
                  ? Math.min(surfBounce, bikeTrampExhausted ? 0.30 : 0.92)
                  : Math.min(surfBounce, 0.85);
                var jn = -(1 + e) * vRelN / denom;
                bike.vx += bestHit.nx * jn * bike.invMass;
                bike.vy += bestHit.ny * jn * bike.invMass;
                bike.omega += rCrossN * jn * bike.invInertia;

                if (impactSpd > 260 && world._bikeDamageCd <= 0) {
                  var sharpMult = (bestSolid && bestSolid.sharp) || (bestRotor && bestRotor.sharp) ? 1.8 : 1.0;
                  damageBike((impactSpd - 260) * 0.11 * sharpMult, bestHit.contactX, bestHit.contactY, sharpMult > 1);
                  world._bikeDamageCd = 0.14;
                }
              }
            }
          }

          var tx = -bestHit.ny;
          var ty = bestHit.nx;
          if (tx * fwdX + ty * fwdY < 0) {
            tx = -tx;
            ty = -ty;
          }
          var vRelT = vRelX * tx + vRelY * ty;

          var spinDelta = (vRelT / wh.r) * subDt;
          if (wd.isRear) bike.wheelAngleR += spinDelta;
          else bike.wheelAngleF += spinDelta;

          var surfFric = bestSolid ? bestSolid.friction : 0.45;
          var detachedCfg = getBikeDetachedConfig();
          if (rider.seated && input.throttle) {
            var driveShare = wd.isRear ? 0.85 : 0.25;
            if (vRelT < CONSTANTS.BIKE_MAX_SPEED) {
              var speedFactor = clamp(1 - vRelT / (CONSTANTS.BIKE_MAX_SPEED * 1.15), 0.15, 1);
              var driveF = CONSTANTS.DRIVE_FORCE * driveShare * speedFactor * clamp(surfFric * 2.0, 0.35, 1.15);
              bike.vx += tx * driveF * bike.invMass * subDt;
              bike.vy += ty * driveF * bike.invMass * subDt;
            }
          } else {
            var isSlopeOrStep = Math.abs(bestHit.nx) > 0.18 && bestHit.ny < -0.1;
            var dragMult = rider.seated
              ? 0.55
              : (isSlopeOrStep ? detachedCfg.rollDrag * 0.65 : detachedCfg.rollDrag);
            var rollDrag = -vRelT * dragMult * surfFric;
            bike.vx += tx * rollDrag * subDt;
            bike.vy += ty * rollDrag * subDt;
          }
        } else {
          wh.grounded = false;
          var nextComp = Math.max(0, prevComp - 5.0 * subDt);
          wh.compVel = (nextComp - prevComp) / subDt;
          wh.comp = nextComp;
          if (wh.peakComp >= 0.25 && wh.compVel < -0.55) {
            anyRebounding = true;
          }
          if (wh.comp <= 0.02) wh.peakComp = 0;
          var travelAir = CONSTANTS.SUSP_REST - wh.comp * CONSTANTS.SUSP_MAX;
          wh.x = mountX + downX * travelAir;
          wh.y = mountY + downY * travelAir;
          if (wd.isRear && rider.seated && input.throttle) {
            bike.wheelAngleR += 18 * subDt;
          }
        }
      }

      bike.grounded = anyGrounded;
      bike.compR = bike.wheelR.comp;
      bike.compF = bike.wheelF.comp;

      if (anyRebounding) {
        bike.reboundTimer = CONSTANTS.REBOUND_WINDOW;
      } else if (bike.reboundTimer > 0) {
        bike.reboundTimer = Math.max(0, bike.reboundTimer - subDt);
      }
      bike.isRebounding = bike.reboundTimer > 0;

      // Dual-key torque coupling & 2s golden / 2.5s overload charge logic
      bike.throttleActive = Boolean(rider.seated && input.throttle);
      if (rider.seated) {
        var timing = getChargeTiming();

        // Key 1: Pure throttle -> reduced wheelie torque + rear drive reaction pitch (nose up = negative omega)
        if (input.throttle) {
          var wTorque = bike.wheelR.grounded
            ? CONSTANTS.WHEELIE_TORQUE_GROUND
            : CONSTANTS.WHEELIE_TORQUE_AIR;
          var cosA = Math.max(0, Math.cos(bike.angle));
          var drivePitch = bike.wheelR.grounded
            ? (CONSTANTS.DRIVE_PITCH_TORQUE_GROUND * cosA * cosA)
            : 0;
          bike.omega -= (wTorque + drivePitch) * bike.invInertia * subDt;
        }

        // Key 2: Hold charge -> nose-down stabilizing torque + charge accumulation
        if (input.charge) {
          bike.isCharging = true;
          var pTorque = anyGrounded
            ? CONSTANTS.CHARGE_PITCH_TORQUE_GROUND
            : CONSTANTS.CHARGE_PITCH_TORQUE_AIR;
          // Press nose down to counteract wheelie without face-planting forward
          if (bike.angle < 0.22) {
            bike.omega += pTorque * bike.invInertia * subDt;
          } else if (input.throttle) {
            var cosA2 = Math.max(0, Math.cos(bike.angle));
            var drivePitch2 = bike.wheelR.grounded
              ? (CONSTANTS.DRIVE_PITCH_TORQUE_GROUND * cosA2 * cosA2)
              : 0;
            bike.omega += (CONSTANTS.WHEELIE_TORQUE_GROUND + drivePitch2) * bike.invInertia * subDt;
          }

          bike.chargeTime += subDt;
          bike.chargeRatio = Math.min(1, Math.max(0, bike.chargeTime / Math.max(0.01, timing.CHARGE_PERFECT_MAX)));
          bike.overloadWarn = bike.chargeTime >= timing.CHARGE_WARN_START;
          bike.overloadRatio = bike.overloadWarn
            ? clamp((bike.chargeTime - timing.CHARGE_WARN_START) / Math.max(0.01, timing.OVERLOAD_EJECT_TIME - timing.CHARGE_WARN_START), 0, 1)
            : 0;
          bike.inPerfectZone = bike.chargeTime >= timing.CHARGE_PERFECT_MIN && bike.chargeTime <= timing.CHARGE_PERFECT_MAX;

          if (bike.chargeTime < timing.CHARGE_PERFECT_MIN) {
            bike.chargeZone = 'low';
          } else if (bike.chargeTime <= timing.CHARGE_PERFECT_MAX) {
            bike.chargeZone = 'gold';
          } else {
            bike.chargeZone = 'warn';
          }

          // Overload ceiling: force immediate auto-eject at >= OVERLOAD_EJECT_TIME (2.50s)
          if (bike.chargeTime >= timing.OVERLOAD_EJECT_TIME) {
            ejectRiderInternal('overload');
          }
        } else if (bike.isCharging) {
          // Released charge key -> voluntary ejection along chassis normal
          ejectRiderInternal('manual');
        }
      }

      // Enhanced angular & air damping (detached bike keeps tumbling down slopes/stairs)
      var pitchDampRate = anyGrounded
        ? (rider.seated ? CONSTANTS.BIKE_PITCH_DAMP_GROUND : CONSTANTS.BIKE_PITCH_DAMP_DETACHED)
        : CONSTANTS.BIKE_PITCH_DAMP_AIR;
      bike.omega *= Math.exp(-pitchDampRate * subDt);
      bike.vx *= Math.pow(rider.seated ? 0.96 : 0.985, subDt);
      bike.vy *= Math.pow(0.99, subDt);

      // Integrate bike pose
      bike.x += bike.vx * subDt;
      bike.y += bike.vy * subDt;
      bike.angle = normalizeAngle(bike.angle + bike.omega * subDt);

      // Chassis body collisions (3 circles along hull)
      var detachedBikeCfg = getBikeDetachedConfig();
      var bikeHullStaticContact = false;
      var c2 = Math.cos(bike.angle);
      var s2 = Math.sin(bike.angle);
      var hullPts = [
        { lx: -24, ly: -8, r: 15 },
        { lx:   0, ly: -6, r: 16 },
        { lx:  24, ly: -12, r: 15 }
      ];

      for (var hp = 0; hp < hullPts.length; hp++) {
        var hpt = hullPts[hp];
        var wx = bike.x + hpt.lx * c2 - hpt.ly * s2;
        var wy = bike.y + hpt.lx * s2 + hpt.ly * c2;

        // vs Solids
        for (var sj = 0; sj < world.solids.length; sj++) {
          var sol = world.solids[sj];
          if (sol.broken) continue;
          var chit = circleVsOBB(wx, wy, hpt.r, sol);
          if (!chit) continue;

          var crx = chit.contactX - bike.x;
          var cry = chit.contactY - bike.y;
          var cvx = bike.vx - bike.omega * cry;
          var cvy = bike.vy + bike.omega * crx;
          var cvn = cvx * chit.nx + cvy * chit.ny;
          var impactSpeed = -cvn;

          if (sol.breakable && impactSpeed > 110) {
            if (damageBreakableSolid(sol, impactSpeed * 0.52, 'bike', chit.contactX, chit.contactY)) {
              bike.vx *= 0.88;
              bike.vy *= 0.88;
              continue;
            }
          }

          bikeHullStaticContact = true;
          var hullOnTrampoline = sol.material === 'trampoline';
          if (hullOnTrampoline) {
            bikeTouchedTrampoline = true;
          } else if (chit.ny < -0.35) {
            bikeTouchedOtherGround = true;
          }

          bike.x += chit.nx * chit.penetration;
          bike.y += chit.ny * chit.penetration;
          wx += chit.nx * chit.penetration;
          wy += chit.ny * chit.penetration;

          if (cvn < 0) {
            var rcn = crx * chit.ny - cry * chit.nx;
            var den = bike.invMass + rcn * rcn * bike.invInertia;
            var isCornerOrSlope = Math.abs(chit.nx) > 0.22 && chit.ny < -0.08;
            var hullTrampExhausted = hullOnTrampoline && (bike._trampolineStreak || 0) >= 3;
            var hullBounce = hullOnTrampoline
              ? Math.min(sol.bounce, hullTrampExhausted ? 0.30 : 0.92)
              : Math.min(sol.bounce, 0.75);
            if (!rider.seated) {
              hullBounce = Math.max(hullBounce, isCornerOrSlope ? detachedBikeCfg.cornerBounce : 0.26);
              if (impactSpeed < 22) hullBounce = 0;
            }
            var jImp = -(1 + hullBounce) * cvn / den;
            bike.vx += chit.nx * jImp * bike.invMass;
            bike.vy += chit.ny * jImp * bike.invMass;
            bike.omega += rcn * jImp * bike.invInertia;

            if (hullOnTrampoline && impactSpeed >= CONSTANTS.TRAMPOLINE_RIGID_MIN_SPEED && chit.ny <= 0.35 && world._bikeTrampolineCd <= 0) {
              var hbStreak = bike._trampolineStreak || 0;
              var hbPop = hbStreak === 0 ? 150 : (hbStreak === 1 ? 85 : 0);
              bike._trampolineStreak = hbStreak + 1;
              world._bikeTrampolineCd = 0.32;
              if (hbPop > 0) {
                var hbnx = chit.nx;
                var hbny = Math.min(chit.ny - 0.25, -0.45);
                var hbLen = hypot(hbnx, hbny);
                if (hbLen > 1e-4) {
                  hbnx /= hbLen;
                  hbny /= hbLen;
                } else {
                  hbnx = 0;
                  hbny = -1;
                }
                bike.vx += hbnx * hbPop;
                bike.vy += hbny * hbPop;
              }
            }

            var ftx = -chit.ny;
            var fty = chit.nx;
            var vt = cvx * ftx + cvy * fty;
            var rct = crx * fty - cry * ftx;
            var denT = bike.invMass + rct * rct * bike.invInertia;
            var hullFric = sol.friction;
            if (!rider.seated) {
              hullFric *= isCornerOrSlope ? detachedBikeCfg.slopeFricMult : detachedBikeCfg.chassisFricMult;
            }
            var jt = clamp(-vt / denT, -jImp * hullFric, jImp * hullFric);
            bike.vx += ftx * jt * bike.invMass;
            bike.vy += fty * jt * bike.invMass;
            bike.omega += rct * jt * bike.invInertia;

            if (impactSpeed > 210 && world._bikeDamageCd <= 0) {
              var sm = sol.sharp ? 1.85 : 1.0;
              damageBike((impactSpeed - 210) * 0.14 * sm, chit.contactX, chit.contactY, sol.sharp);
              world._bikeDamageCd = 0.14;
            }
          }
        }

        // vs Rotors
        for (var rj = 0; rj < rotorBladesAll.length; rj++) {
          var rblade = rotorBladesAll[rj];
          var rbhit = circleVsOBB(wx, wy, hpt.r, rblade);
          if (!rbhit) continue;
          var rot = rblade.rotor;
          var rvx = -rot.speed * (rbhit.contactY - rot.y);
          var rvy =  rot.speed * (rbhit.contactX - rot.x);
          var rrx = rbhit.contactX - bike.x;
          var rry = rbhit.contactY - bike.y;
          var rcvx = (bike.vx - bike.omega * rry) - rvx;
          var rcvy = (bike.vy + bike.omega * rrx) - rvy;
          var rcvn = rcvx * rbhit.nx + rcvy * rbhit.ny;

          bike.x += rbhit.nx * rbhit.penetration;
          bike.y += rbhit.ny * rbhit.penetration;
          if (rcvn < 0) {
            var rrcn = rrx * rbhit.ny - rry * rbhit.nx;
            var rden = bike.invMass + rrcn * rrcn * bike.invInertia;
            var rjImp = -(1 + 0.55) * rcvn / rden;
            bike.vx += rbhit.nx * rjImp * bike.invMass;
            bike.vy += rbhit.ny * rjImp * bike.invMass;
            bike.omega += rrcn * rjImp * bike.invInertia;
            if (-rcvn > 160 && world._bikeDamageCd <= 0) {
              var rsm = rot.sharp ? 1.9 : 1.1;
              damageBike((-rcvn - 150) * 0.15 * rsm, rbhit.contactX, rbhit.contactY, rot.sharp);
              world._bikeDamageCd = 0.14;
            }
          }
        }
      }

      // Check flip-over angle (> 78 deg) while seated -> force eject
      if (rider.seated && Math.abs(bike.angle) > CONSTANTS.FLIP_ANGLE_RAD) {
        ejectRiderInternal('flip');
      }

      // Refresh wheel hub world positions post-integration
      var cf = Math.cos(bike.angle);
      var sf = Math.sin(bike.angle);
      var dxf = -sf;
      var dyf = cf;
      var trR = CONSTANTS.SUSP_REST - bike.wheelR.comp * CONSTANTS.SUSP_MAX;
      var trF = CONSTANTS.SUSP_REST - bike.wheelF.comp * CONSTANTS.SUSP_MAX;
      bike.wheelR.x = bike.x - CONSTANTS.WHEEL_BASE_HALF * cf - CONSTANTS.WHEEL_MOUNT_Y * sf + dxf * trR;
      bike.wheelR.y = bike.y - CONSTANTS.WHEEL_BASE_HALF * sf + CONSTANTS.WHEEL_MOUNT_Y * cf + dyf * trR;
      bike.wheelF.x = bike.x + CONSTANTS.WHEEL_BASE_HALF * cf - CONSTANTS.WHEEL_MOUNT_Y * sf + dxf * trF;
      bike.wheelF.y = bike.y + CONSTANTS.WHEEL_BASE_HALF * sf + CONSTANTS.WHEEL_MOUNT_Y * cf + dyf * trF;

      if (bikeTouchedOtherGround && !bikeTouchedTrampoline && bike._trampolineStreak > 0) {
        bike._trampolineStreak = 0;
      }
      if (bikeTouchedTrampoline) {
        var bikeSpdCap = hypot(bike.vx, bike.vy);
        if (bikeSpdCap > CONSTANTS.RAGDOLL_MAX_NODE_SPEED) {
          var bCapScale = CONSTANTS.RAGDOLL_MAX_NODE_SPEED / bikeSpdCap;
          bike.vx *= bCapScale;
          bike.vy *= bCapScale;
        }
      }

      if (bike.x < -120) {
        bike.x = -120;
        if (bike.vx < 0) bike.vx = -bike.vx * 0.4;
      } else if (bike.x > world.bounds.width + 220) {
        bike.x = world.bounds.width + 220;
        if (bike.vx > 0) bike.vx = -bike.vx * 0.4;
      }
      if (bike.y > world.bounds.height + 700) {
        bike.y = world.bounds.height + 700;
        bike.vy = 0;
        bike.vx *= 0.9;
        bikeHullStaticContact = true;
      }

      if (!bike.grounded && !bikeHullStaticContact) {
        bike._airTime = (bike._airTime || 0) + subDt;
      } else {
        bike._airTime = 0;
      }
    }

    // ---- Movables Physics & Chain Collisions ----
    function resolveMovableVsStatic(m, obb, surfBounce, surfFric, vSurfX, vSurfY, solidRef) {
      var hit = m.shape === 'circle'
        ? circleVsOBB(m.x, m.y, m.r, obb)
        : obbVsOBB(m, obb);
      if (!hit) return;

      var rx = hit.contactX - m.x;
      var ry = hit.contactY - m.y;
      var vRelX = (m.vx - m.omega * ry) - vSurfX;
      var vRelY = (m.vy + m.omega * rx) - vSurfY;
      var vn = vRelX * hit.nx + vRelY * hit.ny;
      var impactSpd = -vn;
      var isTrampoline = Boolean(solidRef && solidRef.material === 'trampoline');
      var isBigBoulderEarly = Boolean(
        m.kind === 'boulder' &&
        m.r >= 60 &&
        world.time < 0.8 &&
        !m._externallyDisturbed
      );

      if (solidRef && solidRef.breakable && impactSpd > 115 && !isBigBoulderEarly) {
        var impactForce = impactSpd * Math.sqrt(m.mass / 35) * 0.52;
        if (damageBreakableSolid(solidRef, impactForce, m.kind, hit.contactX, hit.contactY)) {
          m.vx *= 0.84;
          m.vy *= 0.84;
          return;
        }
      }

      if (solidRef) {
        m._hadStaticContact = true;
        if (isTrampoline) {
          m._trampolineContact = true;
        } else if (hit.ny < -0.35) {
          m._nonTrampolineGround = true;
        }
      } else {
        m._wasDisturbed = true;
        m._externallyDisturbed = true;
      }

      m.x += hit.nx * hit.penetration;
      m.y += hit.ny * hit.penetration;

      if (vn < 0) {
        var rcn = rx * hit.ny - ry * hit.nx;
        var denom = m.invMass + rcn * rcn * m.invInertia;
        var isRollingKind = m.kind === 'barrel' || m.kind === 'minecart' || m.kind === 'trolley' || m.kind === 'boulder' || m.kind === 'cylinder';
        var isSlopeOrStep = Math.abs(hit.nx) > 0.18 && hit.ny < -0.08;
        var isFlatGround = Math.abs(hit.nx) < 0.12 && hit.ny < -0.95;
        var e = Math.max(m.bounce, surfBounce);
        if (isTrampoline) {
          var movTrampExhausted = (m._trampolineStreak || 0) >= 3;
          if (movTrampExhausted) {
            e = Math.min(e, 0.30);
          } else {
            e = Math.min(Math.max(m.bounce, surfBounce), 0.92);
          }
          if (impactSpd < 28) e = 0;
        } else if (isBigBoulderEarly && isFlatGround && impactSpd < 120) {
          e = 0;
        } else if (isRollingKind && isSlopeOrStep && impactSpd >= 20) {
          e = Math.max(e, 0.34);
        } else if (impactSpd < (isRollingKind ? 28 : 45)) {
          e = 0;
        }
        var jn = -(1 + e) * vn / denom;

        m.vx += hit.nx * jn * m.invMass;
        m.vy += hit.ny * jn * m.invMass;
        m.omega += rcn * jn * m.invInertia;

        var tx = -hit.ny;
        var ty = hit.nx;
        var vt = vRelX * tx + vRelY * ty;
        var rct = rx * ty - ry * tx;
        var denomT = m.invMass + rct * rct * m.invInertia;
        var mu = Math.min(m.friction, surfFric);
        if (m.kind === 'minecart' || m.kind === 'trolley') {
          mu = isSlopeOrStep ? m.friction * 0.55 : m.friction;
        } else if (isRollingKind && isSlopeOrStep) {
          mu *= 0.48;
        }
        var jt = clamp(-vt / denomT, -jn * mu, jn * mu);
        m.vx += tx * jt * m.invMass;
        m.vy += ty * jt * m.invMass;
        m.omega += rct * jt * m.invInertia;

        if (isBigBoulderEarly && isFlatGround && Math.abs(m.vx) < 35 && Math.abs(m.omega) < 0.8) {
          m.vx = 0;
          m.omega = 0;
        }

        if (isTrampoline && impactSpd >= CONSTANTS.TRAMPOLINE_RIGID_MIN_SPEED && hit.ny <= 0.35 && (m._trampolineCd || 0) <= 0) {
          var mStreak = m._trampolineStreak || 0;
          var mBasePop = mStreak === 0 ? 160 : (mStreak === 1 ? 95 : 0);
          m._trampolineStreak = mStreak + 1;
          m._trampolineCd = 0.32;
          if (mBasePop > 0) {
            var mPopScale = clamp(Math.sqrt(60 / m.mass), 0.55, 1.15);
            var mPop = mBasePop * mPopScale;
            var mbnx = hit.nx;
            var mbny = Math.min(hit.ny - 0.25, -0.45);
            var mbLen = hypot(mbnx, mbny);
            if (mbLen > 1e-4) {
              mbnx /= mbLen;
              mbny /= mbLen;
            } else {
              mbnx = 0;
              mbny = -1;
            }
            m.vx += mbnx * mPop;
            m.vy += mbny * mPop;
            var mSpdNow = hypot(m.vx, m.vy);
            if (mSpdNow > CONSTANTS.RAGDOLL_MAX_NODE_SPEED) {
              var mCap = CONSTANTS.RAGDOLL_MAX_NODE_SPEED / mSpdNow;
              m.vx *= mCap;
              m.vy *= mCap;
            }
          }
        }

        if (m.explosive && impactSpd > 185 && (world.time >= 0.8 || m._externallyDisturbed)) {
          igniteMovable(m);
        }
      }
    }

    function resolveMovablePair(a, b) {
      var hit = null;
      if (a.shape === 'circle' && b.shape === 'circle') {
        hit = circleVsCircle(a.x, a.y, a.r, b.x, b.y, b.r);
      } else if (a.shape === 'circle' && b.shape === 'obb') {
        hit = circleVsOBB(a.x, a.y, a.r, b);
      } else if (a.shape === 'obb' && b.shape === 'circle') {
        var rev = circleVsOBB(b.x, b.y, b.r, a);
        if (rev) {
          hit = {
            nx: -rev.nx,
            ny: -rev.ny,
            penetration: rev.penetration,
            contactX: rev.contactX,
            contactY: rev.contactY
          };
        }
      } else {
        hit = obbVsOBB(a, b);
      }
      if (!hit) return;

      var invSum = a.invMass + b.invMass;
      if (invSum <= 0) return;

      var corr = hit.penetration / invSum;
      a.x += hit.nx * corr * a.invMass;
      a.y += hit.ny * corr * a.invMass;
      b.x -= hit.nx * corr * b.invMass;
      b.y -= hit.ny * corr * b.invMass;

      var rax = hit.contactX - a.x;
      var ray = hit.contactY - a.y;
      var rbx = hit.contactX - b.x;
      var rby = hit.contactY - b.y;

      var vax = a.vx - a.omega * ray;
      var vay = a.vy + a.omega * rax;
      var vbx = b.vx - b.omega * rby;
      var vby = b.vy + b.omega * rbx;

      var rvx = vax - vbx;
      var rvy = vay - vby;
      var vn = rvx * hit.nx + rvy * hit.ny;
      if (vn >= 0) return;

      var raCrossN = rax * hit.ny - ray * hit.nx;
      var rbCrossN = rbx * hit.ny - rby * hit.nx;
      var denom = invSum + raCrossN * raCrossN * a.invInertia + rbCrossN * rbCrossN * b.invInertia;
      var e = Math.min(0.65, (a.bounce + b.bounce) * 0.5);
      var jn = -(1 + e) * vn / denom;

      a.vx += hit.nx * jn * a.invMass;
      a.vy += hit.ny * jn * a.invMass;
      a.omega += raCrossN * jn * a.invInertia;

      b.vx -= hit.nx * jn * b.invMass;
      b.vy -= hit.ny * jn * b.invMass;
      b.omega -= rbCrossN * jn * b.invInertia;

      var tx = -hit.ny;
      var ty = hit.nx;
      var vt = rvx * tx + rvy * ty;
      var raCrossT = rax * ty - ray * tx;
      var rbCrossT = rbx * ty - rby * tx;
      var denomT = invSum + raCrossT * raCrossT * a.invInertia + rbCrossT * rbCrossT * b.invInertia;
      var mu = (a.friction + b.friction) * 0.5;
      var jt = clamp(-vt / denomT, -jn * mu, jn * mu);

      a.vx += tx * jt * a.invMass;
      a.vy += ty * jt * a.invMass;
      a.omega += raCrossT * jt * a.invInertia;
      b.vx -= tx * jt * b.invMass;
      b.vy -= ty * jt * b.invMass;
      b.omega -= rbCrossT * jt * b.invInertia;

      var impactSpd = -vn;
      var pairExternal = Boolean(a._externallyDisturbed || b._externallyDisturbed);
      if (pairExternal) {
        a._externallyDisturbed = true;
        b._externallyDisturbed = true;
      }
      if (pairExternal || impactSpd >= 25 || world.time >= 0.8) {
        a._wasDisturbed = true;
        b._wasDisturbed = true;
      }
      if (impactSpd > 155 && (world.time >= 0.8 || pairExternal)) {
        if (a.explosive) igniteMovable(a);
        if (b.explosive) igniteMovable(b);
      }
    }

    function resolveBikeVsMovable(bike, m) {
      var bikeOBB = makeOBB(bike.x, bike.y, 82, 42, bike.angle);
      var hit = m.shape === 'circle'
        ? circleVsOBB(m.x, m.y, m.r, bikeOBB)
        : obbVsOBB(m, bikeOBB);
      if (!hit) return;

      var invSum = bike.invMass + m.invMass;
      var corr = hit.penetration / invSum;
      m.x += hit.nx * corr * m.invMass;
      m.y += hit.ny * corr * m.invMass;
      bike.x -= hit.nx * corr * bike.invMass;
      bike.y -= hit.ny * corr * bike.invMass;

      var rmx = hit.contactX - m.x;
      var rmy = hit.contactY - m.y;
      var rbx = hit.contactX - bike.x;
      var rby = hit.contactY - bike.y;

      var vmx = m.vx - m.omega * rmy;
      var vmy = m.vy + m.omega * rmx;
      var vbx = bike.vx - bike.omega * rby;
      var vby = bike.vy + bike.omega * rbx;

      var rvx = vmx - vbx;
      var rvy = vmy - vby;
      var vn = rvx * hit.nx + rvy * hit.ny;
      if (vn >= 0) return;

      var rmN = rmx * hit.ny - rmy * hit.nx;
      var rbN = rbx * hit.ny - rby * hit.nx;
      var denom = invSum + rmN * rmN * m.invInertia + rbN * rbN * bike.invInertia;
      var e = Math.max(0.32, m.bounce);
      var jn = -(1 + e) * vn / denom;

      m.vx += hit.nx * jn * m.invMass;
      m.vy += hit.ny * jn * m.invMass;
      m.omega += rmN * jn * m.invInertia;

      bike.vx -= hit.nx * jn * bike.invMass;
      bike.vy -= hit.ny * jn * bike.invMass;
      bike.omega -= rbN * jn * bike.invInertia;

      var impactSpd = -vn;
      m._wasDisturbed = true;
      m._externallyDisturbed = true;
      if (m.explosive && impactSpd > 140) {
        igniteMovable(m);
      }
      if (impactSpd > 220 && world._bikeDamageCd <= 0) {
        var massScale = clamp(m.mass / 70, 0.4, 2.0);
        damageBike((impactSpd - 210) * 0.11 * massScale, hit.contactX, hit.contactY, false);
        world._bikeDamageCd = 0.14;
      }
    }

    function stepMovables(subDt, rotorBladesAll) {
      var list = world.movables;
      var bike = world.bike;

      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.removed) continue;
        if (m._trampolineCd > 0) {
          m._trampolineCd = Math.max(0, m._trampolineCd - subDt);
        }

        if (m.hissing && !m.exploded) {
          m.fuseTimer -= subDt;
          var jet = 420;
          m.vx += Math.sin(m.angle) * jet * m.hissDir * subDt;
          m.vy -= Math.cos(m.angle) * jet * 0.6 * subDt;
          m.omega += m.hissDir * 14 * subDt;
          if (m.fuseTimer <= 0) {
            m.exploded = true;
            m.removed = true;
            triggerExplosion(
              m.x,
              m.y,
              CONSTANTS.CYLINDER_EXPLOSION_RADIUS,
              CONSTANTS.CYLINDER_EXPLOSION_POWER,
              m.kind,
              m
            );
            continue;
          }
        }

        m.vy += world.gravity * subDt;

        m.x += m.vx * subDt;
        m.y += m.vy * subDt;
        m.angle = normalizeAngle(m.angle + m.omega * subDt);
        m.vx *= Math.pow(0.992, subDt);
        m.vy *= Math.pow(0.996, subDt);
        m.omega *= Math.pow(0.92, subDt);

        if (m.kind === 'pallet_swing') {
          var pdx = m.x - m.anchorX;
          var pdy = m.y - m.anchorY;
          var pdist = hypot(pdx, pdy);
          if (pdist > 1e-4) {
            var pnx = pdx / pdist;
            var pny = pdy / pdist;
            m.x = m.anchorX + pnx * m.ropeLen;
            m.y = m.anchorY + pny * m.ropeLen;
            var vRad = m.vx * pnx + m.vy * pny;
            m.vx -= vRad * pnx;
            m.vy -= vRad * pny;
            var targetAngle = normalizeAngle(Math.atan2(pny, pnx) - Math.PI * 0.5);
            var angDiff = normalizeAngle(targetAngle - m.angle);
            m.omega += angDiff * 28 * subDt;
            m.omega *= Math.pow(0.45, subDt);
          }
        }

        syncMovableTrig(m);
        m._hadStaticContact = false;
        m._trampolineContact = false;
        m._nonTrampolineGround = false;

        for (var s = 0; s < world.solids.length; s++) {
          var sol = world.solids[s];
          if (sol.broken) continue;
          resolveMovableVsStatic(m, sol, sol.bounce, sol.friction, 0, 0, sol);
          syncMovableTrig(m);
        }

        if (m._nonTrampolineGround && !m._trampolineContact && m._trampolineStreak > 0) {
          m._trampolineStreak = 0;
        }
        if (m._trampolineContact || m._trampolineStreak > 0) {
          var mClampSpd = hypot(m.vx, m.vy);
          if (mClampSpd > CONSTANTS.RAGDOLL_MAX_NODE_SPEED) {
            var mClampScale = CONSTANTS.RAGDOLL_MAX_NODE_SPEED / mClampSpd;
            m.vx *= mClampScale;
            m.vy *= mClampScale;
          }
          if (m.x < -120) {
            m.x = -120;
            if (m.vx < 0) m.vx = -m.vx * 0.4;
          } else if (m.x > world.bounds.width + 220) {
            m.x = world.bounds.width + 220;
            if (m.vx > 0) m.vx = -m.vx * 0.4;
          }
        }

        for (var r = 0; r < rotorBladesAll.length; r++) {
          var rb = rotorBladesAll[r];
          var rot = rb.rotor;
          var rvx = -rot.speed * (m.y - rot.y);
          var rvy =  rot.speed * (m.x - rot.x);
          resolveMovableVsStatic(m, rb, 0.5, 0.3, rvx, rvy, null);
          syncMovableTrig(m);
        }

        resolveBikeVsMovable(bike, m);
        syncMovableTrig(m);

        if (m.y > world.bounds.height + 700) {
          m.y = world.bounds.height + 700;
          m.vy = 0;
          m.vx *= 0.85;
          m._hadStaticContact = true;
        }
      }

      for (var a = 0; a < list.length; a++) {
        var ma = list[a];
        if (ma.removed) continue;
        for (var b = a + 1; b < list.length; b++) {
          var mb = list[b];
          if (mb.removed) continue;
          resolveMovablePair(ma, mb);
          syncMovableTrig(ma);
          syncMovableTrig(mb);
        }
      }

      for (var u = 0; u < list.length; u++) {
        var mu = list[u];
        if (mu.removed) continue;
        if (mu._hadStaticContact) {
          mu._airTime = 0;
        } else {
          mu._airTime = (mu._airTime || 0) + subDt;
        }
        if (!mu._wasDisturbed && hypot(mu.vx, mu.vy) >= 150) {
          mu._wasDisturbed = true;
        }
      }
    }

    // ---- Verlet Ragdoll Integration, Constraints & Collisions ----
    function emitRagdollHit(node, x, y, speed, sharp, material, source, nx, ny) {
      var limits = getScoringLimits();
      var minSpd = sharp ? limits.minSharpSpeed : limits.minHitSpeed;
      if (speed < minSpd) return;
      var partKey = node.name;
      if ((world._hitCooldowns[partKey] || 0) > 0) return;
      world._hitCooldowns[partKey] = limits.partCooldown;

      var force = speed * (sharp ? 1.45 : 1.0);
      pushEvent({
        type: 'hit',
        part: node.name,
        node: node.name,
        x: x,
        y: y,
        force: force,
        impact: force,
        speed: speed,
        sharp: Boolean(sharp),
        material: material || 'concrete',
        source: source || 'solid',
        nx: nx || 0,
        ny: ny || -1
      });
    }

    function solveDistanceConstraint(a, b, targetLen, stiffness, minOnly, maxOnly) {
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var dist = hypot(dx, dy);
      if (dist < 1e-6) {
        if (maxOnly) return;
        dx = 0;
        dy = -1;
        dist = 1e-4;
      }
      if (minOnly && dist >= targetLen) return;
      if (maxOnly && dist <= targetLen) return;

      var diff = (dist - targetLen) / dist;
      var invSum = a.invMass + b.invMass;
      var corr = diff * stiffness / invSum;
      var ox = dx * corr;
      var oy = dy * corr;

      a.x += ox * a.invMass;
      a.y += oy * a.invMass;
      b.x -= ox * b.invMass;
      b.y -= oy * b.invMass;
    }

    function solveRagdollConstraintsOnce(rider, nodes, ragCfg) {
      for (var b = 0; b < rider.bones.length; b++) {
        var bone = rider.bones[b];
        var baseS = typeof bone.stiffness === 'number' ? bone.stiffness : 0.98;
        var effStiff = bone.stuckSoftTimer > 0
          ? Math.min(baseS, CONSTANTS.LIMB_STUCK_SOFT_STIFFNESS)
          : baseS;
        if (bone.straddleTimer > 0) {
          effStiff = Math.min(effStiff, 0.12);
        }
        solveDistanceConstraint(bone.a, bone.b, bone.restLen, effStiff, false, false);
      }

      var looseStiff = ragCfg ? ragCfg.limbLooseStiffness : CONSTANTS.LIMB_LOOSE_STIFFNESS;
      var hipKneeLStiff = (rider.shoeLostSides && rider.shoeLostSides.L)
        ? Math.min(0.85, looseStiff)
        : 0.85;
      var hipKneeRStiff = (rider.shoeLostSides && rider.shoeLostSides.R)
        ? Math.min(0.85, looseStiff)
        : 0.85;

      // Anti-collapse structural constraints (head-hip, neck-elbow, hip-knee + silhouette guards)
      solveDistanceConstraint(nodes.head, nodes.hip, 36, 0.78, true, false);
      solveDistanceConstraint(nodes.neck, nodes.elbowL, 15, 0.85, true, false);
      solveDistanceConstraint(nodes.neck, nodes.elbowR, 15, 0.85, true, false);
      solveDistanceConstraint(nodes.hip, nodes.kneeL, 17, hipKneeLStiff, true, false);
      solveDistanceConstraint(nodes.hip, nodes.kneeR, 17, hipKneeRStiff, true, false);
      solveDistanceConstraint(nodes.head, nodes.elbowL, 18, 0.38, true, false);
      solveDistanceConstraint(nodes.head, nodes.elbowR, 18, 0.38, true, false);
      solveDistanceConstraint(nodes.hip, nodes.elbowL, 18, 0.35, true, false);
      solveDistanceConstraint(nodes.hip, nodes.elbowR, 18, 0.35, true, false);
      solveDistanceConstraint(nodes.neck, nodes.kneeL, 26, 0.42, true, false);
      solveDistanceConstraint(nodes.neck, nodes.kneeR, 26, 0.42, true, false);
      solveDistanceConstraint(nodes.head, nodes.kneeL, 42, 0.32, true, false);
      solveDistanceConstraint(nodes.head, nodes.kneeR, 42, 0.32, true, false);
      solveDistanceConstraint(nodes.elbowL, nodes.elbowR, 12, 0.16, true, false);
      solveDistanceConstraint(nodes.kneeL, nodes.kneeR, 10, 0.18, true, false);
      solveDistanceConstraint(nodes.handL, nodes.handR, 12, 0.08, true, false);
      solveDistanceConstraint(nodes.footL, nodes.footR, 12, 0.08, true, false);
    }

    function setNodeVerletVelocity(nd, vx, vy, subDt) {
      var spd = hypot(vx, vy);
      if (spd > CONSTANTS.RAGDOLL_MAX_NODE_SPEED) {
        var scale = CONSTANTS.RAGDOLL_MAX_NODE_SPEED / spd;
        vx *= scale;
        vy *= scale;
      }
      nd.oldX = nd.x - vx * subDt;
      nd.oldY = nd.y - vy * subDt;
      nd.ox = nd.oldX;
      nd.oy = nd.oldY;
      nd.vx = vx;
      nd.vy = vy;
    }

    function applyTorsoSpreadKnockback(hitNode, momDvx, momDvy, fallbackVx, fallbackVy, impactSpd, sourceKey, ragCfg, subDt) {
      // Gate exaggerated 2.0x~2.6x impulse + torso spread per source to prevent multi-node stacking blowups
      if ((world._knockbackCd[sourceKey] || 0) > 0) {
        setNodeVerletVelocity(hitNode, fallbackVx, fallbackVy, subDt);
        return false;
      }
      world._knockbackCd[sourceKey] = ragCfg.knockCooldown;

      var rider = world.rider;
      var list = rider.nodeList;
      var t = clamp((impactSpd - 30) / 420, 0, 1);
      var mult = ragCfg.knockMultMin + (ragCfg.knockMultMax - ragCfg.knockMultMin) * t;
      var popUp = -(ragCfg.knockPopMin + (ragCfg.knockPopMax - ragCfg.knockPopMin) * t);

      var kDvx = momDvx * mult;
      var kDvy = momDvy * mult + popUp;
      var kMag = hypot(kDvx, kDvy);
      if (kMag > 1350) {
        var kCap = 1350 / kMag;
        kDvx *= kCap;
        kDvy *= kCap;
      }

      // 100% exaggerated momentum + upward pop on directly hit node
      var curVx = (hitNode.x - hitNode.oldX) / subDt;
      var curVy = (hitNode.y - hitNode.oldY) / subDt;
      var hitNewVx = curVx + kDvx;
      var hitNewVy = Math.min(curVy + kDvy, popUp * 0.85);
      setNodeVerletVelocity(hitNode, hitNewVx, hitNewVy, subDt);

      // 65% spread across the rest of the body + comedic flip torque
      var spread = ragCfg.knockSpread;
      var comX = rider.com.x;
      var comY = rider.com.y;
      var spinDir = kDvx >= 0 ? 1 : -1;
      var spinOmega = spinDir * (8.5 + 10.5 * t);

      for (var i = 0; i < list.length; i++) {
        var other = list[i];
        if (other === hitNode) continue;
        var ovx = (other.x - other.oldX) / subDt;
        var ovy = (other.y - other.oldY) / subDt;
        var svx = clamp(-spinOmega * (other.y - comY), -320, 320);
        var svy = clamp( spinOmega * (other.x - comX), -320, 320);
        var nextVx = ovx + kDvx * spread + svx;
        var nextVy = Math.min(ovy + kDvy * spread, popUp * spread) + svy;
        setNodeVerletVelocity(other, nextVx, nextVy, subDt);
      }
      return true;
    }

    function stepRagdoll(subDt, input, rotorBladesAll) {
      var rider = world.rider;
      var nodes = rider.nodes;
      var list = rider.nodeList;
      var ragCfg = getRagdollConfig();
      var hlCfg = getHighlightsConfig();

      // Tuck/limp physical toggle completely removed to prevent in-place key-spam scoring
      rider.tucking = false;
      if (rider.twitchCooldown > 0) {
        rider.twitchCooldown = Math.max(0, rider.twitchCooldown - subDt);
      }
      if (rider._twitchLockTimer > 0) {
        rider._twitchLockTimer = Math.max(0, rider._twitchLockTimer - subDt);
      }
      if (rider.lowerLimbDamage) {
        if (rider.lowerLimbDamage.L.hitCd > 0) {
          rider.lowerLimbDamage.L.hitCd = Math.max(0, rider.lowerLimbDamage.L.hitCd - subDt);
        }
        if (rider.lowerLimbDamage.R.hitCd > 0) {
          rider.lowerLimbDamage.R.hitCd = Math.max(0, rider.lowerLimbDamage.R.hitCd - subDt);
        }
      }
      for (var bs = 0; bs < rider.bones.length; bs++) {
        var bItem = rider.bones[bs];
        if (bItem.stuckSoftTimer > 0) {
          bItem.stuckSoftTimer = Math.max(0, bItem.stuckSoftTimer - subDt);
          if (bItem.stuckSoftTimer <= 0) {
            bItem.stiffness = bItem.baseStiffness;
          }
        }
        if (bItem.straddleTimer > 0) {
          bItem.straddleTimer = Math.max(0, bItem.straddleTimer - subDt);
        }
      }

      var prevDt = world._lastSubDt || subDt;
      var dtRatio = prevDt > 1e-6 ? clamp(subDt / prevDt, 0.2, 2.5) : 1;
      var lowSpdThresh = ragCfg.lowSpeed;

      // 1. Time-corrected Verlet integration (lively air flow at mid/high speed, normal damping at low speed)
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (n.unstuckCd > 0) {
          n.unstuckCd = Math.max(0, n.unstuckCd - subDt);
        }
        n._solidContactCount = 0;
        n._solidNx = 0;
        n._solidNy = 0;
        n._solidPen = 0;
        n._sharpContact = false;
        n._contactSolid = null;
        n._contactNx = 0;
        n._contactNy = 0;
        n._straddleNode = false;
        var rawVx = (n.x - n.oldX) / prevDt;
        var rawVy = (n.y - n.oldY) / prevDt;
        var nodeSpd = hypot(rawVx, rawVy);
        var airDamp = nodeSpd < lowSpdThresh ? ragCfg.airDampLow : ragCfg.airDampHigh;
        var vxStep = (n.x - n.oldX) * dtRatio * airDamp;
        var vyStep = (n.y - n.oldY) * dtRatio * airDamp;
        n.oldX = n.x;
        n.oldY = n.y;
        n.ox = n.oldX;
        n.oy = n.oldY;
        n.x += vxStep;
        n.y += vyStep + world.gravity * subDt * subDt;
        n._preVx = (n.x - n.oldX) / subDt;
        n._preVy = (n.y - n.oldY) / subDt;
      }
      for (var bsMark = 0; bsMark < rider.bones.length; bsMark++) {
        var bm = rider.bones[bsMark];
        if (bm.straddleTimer > 0) {
          bm.a._straddleNode = true;
          bm.b._straddleNode = true;
        }
      }

      // 2. Pre-collision skeleton + anti-collapse solver passes
      var totalIters = ragCfg.iters;
      var postIters = 3;
      var preIters = Math.max(4, totalIters - postIters);
      for (var iter = 0; iter < preIters; iter++) {
        solveRagdollConstraintsOnce(rider, nodes, ragCfg);
      }

      // 3. Collisions for each ragdoll node
      var limits = getScoringLimits();
      var bike = world.bike;
      var canBikeHitRider = (world.time - rider.ejectTime) >= CONSTANTS.BIKE_HIT_GRACE_TIME;
      var bikeOBB = canBikeHitRider ? makeOBB(bike.x, bike.y, 78, 38, bike.angle) : null;
      var substepBestSolidImpact = null;
      var riderTouchedTrampoline = false;
      var riderTouchedNonTrampoline = false;

      for (var k = 0; k < list.length; k++) {
        var nd = list[k];
        var curVx = (nd.x - nd.oldX) / subDt;
        var curVy = (nd.y - nd.oldY) / subDt;

        // 3a. vs Solids (radius push-out + lively 0.58~0.68 mid/high-speed restitution)
        for (var si = 0; si < world.solids.length; si++) {
          var s = world.solids[si];
          if (s.broken) continue;
          var hit = circleVsOBB(nd.x, nd.y, nd.r, s);
          if (!hit) continue;

          var vn = curVx * hit.nx + curVy * hit.ny;
          var impactSpd = -vn;

          if (s.breakable) {
            var isGlass = s.material === 'glass';
            var isWood = s.material === 'wood';
            var breakThresh = isGlass
              ? ragCfg.glassRiderBreakSpeed
              : (isWood ? ragCfg.woodRiderBreakSpeed : 140);
            if (impactSpd > breakThresh) {
              var forceScale = isGlass ? 0.52 : (isWood ? 0.36 : 0.34);
              if (damageBreakableSolid(s, impactSpd * forceScale, 'rider', hit.contactX, hit.contactY)) {
                recordLowerLimbImpact(nd, impactSpd, false);
                emitRagdollHit(nd, hit.contactX, hit.contactY, impactSpd, Boolean(s.sharp), s.material, 'solid', hit.nx, hit.ny);
                var velRetain = isGlass
                  ? ragCfg.glassRiderVelRetain
                  : (isWood ? ragCfg.woodRiderVelRetain : 0.85);
                curVx *= velRetain;
                curVy *= velRetain;
                setNodeVerletVelocity(nd, curVx, curVy, subDt);
                for (var biRet = 0; biRet < list.length; biRet++) {
                  var rNode = list[biRet];
                  if (rNode === nd) continue;
                  var rVx0 = (rNode.x - rNode.oldX) / subDt;
                  var rVy0 = (rNode.y - rNode.oldY) / subDt;
                  setNodeVerletVelocity(rNode, rVx0 * velRetain, rVy0 * velRetain, subDt);
                }
                continue;
              }
            }
          }

          nd._solidContactCount += 1;
          nd._solidNx += hit.nx;
          nd._solidNy += hit.ny;
          if (s.sharp) nd._sharpContact = true;
          if (s.material === 'trampoline') {
            riderTouchedTrampoline = true;
          } else if (hit.ny < -0.25) {
            riderTouchedNonTrampoline = true;
          }
          if (!nd._contactSolid || hit.penetration > nd._solidPen) {
            nd._contactSolid = s;
            nd._contactNx = hit.nx;
            nd._contactNy = hit.ny;
          }
          if (hit.penetration > nd._solidPen) nd._solidPen = hit.penetration;

          nd.x += hit.nx * hit.penetration;
          nd.y += hit.ny * hit.penetration;

          if (vn < 0) {
            var preVn = nd._preVx * hit.nx + nd._preVy * hit.ny;
            var preImpactSpd = Math.max(0, -preVn);
            var isSharpStraddleJitter = Boolean(nd._straddleNode && s.sharp && rider.com.speed < 65);
            var isConstraintPhantom = Boolean(
              isSharpStraddleJitter ||
              (nd._straddleNode && impactSpd > preImpactSpd + 35) ||
              (s.sharp && rider.com.speed < 55 && preImpactSpd < 45 && impactSpd > preImpactSpd + 45)
            );
            var scoreImpactSpd = isSharpStraddleJitter ? 0 : (isConstraintPhantom ? preImpactSpd : impactSpd);

            recordLowerLimbImpact(nd, scoreImpactSpd, false);
            emitRagdollHit(nd, hit.contactX, hit.contactY, scoreImpactSpd, s.sharp, s.material, 'solid', hit.nx, hit.ny);
            recordCoreCrushImpact(nd, hit.contactX, hit.contactY, scoreImpactSpd, hit.nx, hit.ny, 'solid_' + s.id, false, 0, hlCfg);
            recordPinballImpact(nd, hit.contactX, hit.contactY, scoreImpactSpd, hit.nx, hit.ny, hlCfg);
            if (!substepBestSolidImpact || scoreImpactSpd > substepBestSolidImpact.speed) {
              substepBestSolidImpact = {
                x: hit.contactX,
                y: hit.contactY,
                speed: scoreImpactSpd,
                part: nd.name
              };
            }

            var isTrampoline = s.material === 'trampoline';
            var trampolineBoost = 0;
            var triggerTrampolineBoost = false;
            var e = 0;
            if (!isConstraintPhantom && impactSpd >= lowSpdThresh) {
              var spdT = clamp((impactSpd - lowSpdThresh) / 420, 0, 1);
              var livelyBounce = ragCfg.bounceMin + (ragCfg.bounceMax - ragCfg.bounceMin) * spdT;
              e = s.bounce > 0.72 ? Math.max(livelyBounce, s.bounce) : livelyBounce;
            }

            if (isTrampoline) {
              var tStreak = world._trampolineStreak || 0;
              var tBoosts = CONSTANTS.TRAMPOLINE_BOOSTS;
              var tExhausted = tStreak >= tBoosts.length;
              if (
                !isConstraintPhantom &&
                impactSpd >= CONSTANTS.TRAMPOLINE_RIDER_MIN_SPEED &&
                world._trampolineCd <= 0 &&
                !tExhausted
              ) {
                trampolineBoost = tBoosts[tStreak];
                triggerTrampolineBoost = trampolineBoost > 0;
              } else {
                // Low-speed impact (< 110), exhausted streak (>= 5th bounce), or inside cooldown -> damp to 0.25 so rider settles cleanly
                e = Math.min(e, CONSTANTS.TRAMPOLINE_EXHAUSTED_BOUNCE);
              }
            }

            var tx = -hit.ny;
            var ty = hit.nx;
            var effVx = isConstraintPhantom ? nd._preVx : curVx;
            var effVy = isConstraintPhantom ? nd._preVy : curVy;
            var vt = effVx * tx + effVy * ty;
            var totalSpd = hypot(effVx, effVy);
            var baseFric = totalSpd < lowSpdThresh ? ragCfg.fricLow : ragCfg.fricHigh;
            var fric = clamp(baseFric * (0.65 + s.friction * 0.9), 0.04, 0.86);
            if (s.sharp) fric = Math.min(0.92, fric + 0.25);

            var newVn = isConstraintPhantom ? 0 : (-vn * e);
            var newVt = vt * (1 - fric);
            curVx = hit.nx * newVn + tx * newVt;
            curVy = hit.ny * newVn + ty * newVt;

            if (triggerTrampolineBoost) {
              var tbnx = hit.nx;
              var tbny = Math.min(hit.ny - 0.32, -0.5);
              var tbLen = hypot(tbnx, tbny);
              if (tbLen > 1e-4) {
                tbnx /= tbLen;
                tbny /= tbLen;
              } else {
                tbnx = 0;
                tbny = -1;
              }
              curVx += tbnx * trampolineBoost;
              curVy += tbny * trampolineBoost;
              setNodeVerletVelocity(nd, curVx, curVy, subDt);
              curVx = nd.vx;
              curVy = nd.vy;

              world._trampolineStreak = (world._trampolineStreak || 0) + 1;
              rider._trampolineStreak = world._trampolineStreak;
              world._trampolineCd = CONSTANTS.TRAMPOLINE_COOLDOWN;
              rider._trampolineCd = CONSTANTS.TRAMPOLINE_COOLDOWN;
              world._terrainBounceCd = 0.09;

              for (var tbi = 0; tbi < list.length; tbi++) {
                var tbnd = list[tbi];
                if (tbnd === nd) continue;
                var tbvx = (tbnd.x - tbnd.oldX) / subDt;
                var tbvy = (tbnd.y - tbnd.oldY) / subDt;
                var tbvn = tbvx * hit.nx + tbvy * hit.ny;
                var tbvt = tbvx * tx + tbvy * ty;
                var tbOutVn = tbvn < 0 ? (-tbvn * e) : tbvn;
                var tbOutVt = tbvt * (1 - fric * 0.25);
                var nextTbVx = hit.nx * tbOutVn + tx * tbOutVt + tbnx * trampolineBoost;
                var nextTbVy = hit.ny * tbOutVn + ty * tbOutVt + tbny * trampolineBoost;
                setNodeVerletVelocity(tbnd, nextTbVx, nextTbVy, subDt);
              }

              pushEvent({
                type: 'trampoline_bounce',
                x: hit.contactX,
                y: hit.contactY,
                speed: impactSpd,
                boost: trampolineBoost
              });
            } else {
              setNodeVerletVelocity(nd, curVx, curVy, subDt);
            }

            // Coupled whole-body elastic rebound on mid/high-speed terrain hits so multi-node constraints don't absorb the bounce
            if (!isTrampoline && !isConstraintPhantom && e > 0 && impactSpd >= lowSpdThresh && world._terrainBounceCd <= 0) {
              var comVn = rider.com.vx * hit.nx + rider.com.vy * hit.ny;
              if (comVn < -lowSpdThresh) {
                world._terrainBounceCd = 0.09;
                var comXNow = rider.com.x;
                var comYNow = rider.com.y;
                var lever = (nd.x - comXNow) * hit.ny - (nd.y - comYNow) * hit.nx;
                var tumbleOmega = clamp(lever * (-comVn) * 0.00055, -10, 10);
                for (var bi2 = 0; bi2 < list.length; bi2++) {
                  var bnd = list[bi2];
                  if (bnd === nd) continue;
                  var bvx = (bnd.x - bnd.oldX) / subDt;
                  var bvy = (bnd.y - bnd.oldY) / subDt;
                  var bvn2 = bvx * hit.nx + bvy * hit.ny;
                  if (bvn2 < 0) {
                    var bvt2 = bvx * tx + bvy * ty;
                    var rebVn = -bvn2 * e;
                    var rebVt = bvt2 * (1 - fric * 0.25);
                    var rvx2 = hit.nx * rebVn + tx * rebVt + clamp(-tumbleOmega * (bnd.y - comYNow), -220, 220);
                    var rvy2 = hit.ny * rebVn + ty * rebVt + clamp( tumbleOmega * (bnd.x - comXNow), -220, 220);
                    setNodeVerletVelocity(bnd, rvx2, rvy2, subDt);
                  }
                }
              }
            }
          } else {
            nd.oldX += hit.nx * hit.penetration;
            nd.oldY += hit.ny * hit.penetration;
            nd.ox = nd.oldX;
            nd.oy = nd.oldY;
          }
        }

        // 3b. vs Rotors (2.0x~2.6x exaggerated knockback + torso spread + upward pop)
        for (var ri = 0; ri < rotorBladesAll.length; ri++) {
          var rb = rotorBladesAll[ri];
          var rhit = circleVsOBB(nd.x, nd.y, nd.r, rb);
          if (!rhit) continue;
          var rot = rb.rotor;
          var rSurfX = -rot.speed * (rhit.contactY - rot.y);
          var rSurfY =  rot.speed * (rhit.contactX - rot.x);

          var rvx = curVx - rSurfX;
          var rvy = curVy - rSurfY;
          var rvn = rvx * rhit.nx + rvy * rhit.ny;

          nd.x += rhit.nx * rhit.penetration;
          nd.y += rhit.ny * rhit.penetration;

          if (rvn < 0) {
            var rImpact = -rvn;
            var rSurfSpd = hypot(rSurfX, rSurfY);
            recordLowerLimbImpact(nd, rImpact, false);
            emitRagdollHit(nd, rhit.contactX, rhit.contactY, rImpact, rot.sharp, 'metal', 'rotor', rhit.nx, rhit.ny);
            recordCoreCrushImpact(nd, rhit.contactX, rhit.contactY, rImpact, rhit.nx, rhit.ny, 'rotor_' + rot.id, true, rSurfSpd, hlCfg);
            tryTriggerReviveAmbush(nd.name, rhit.contactX, rhit.contactY, rImpact, 'rotor', hlCfg);
            recordPinballImpact(nd, rhit.contactX, rhit.contactY, rImpact, rhit.nx, rhit.ny, hlCfg);
            var re = Math.max(ragCfg.bounceMax, 0.65);
            var rtx = -rhit.ny;
            var rty = rhit.nx;
            var rvt = rvx * rtx + rvy * rty;
            var targetVx = rSurfX + rhit.nx * (-rvn * re) + rtx * (rvt * 0.78);
            var targetVy = rSurfY + rhit.ny * (-rvn * re) + rty * (rvt * 0.78);
            var rMomDvx = rhit.nx * (-rvn) + rSurfX * 0.18;
            var rMomDvy = rhit.ny * (-rvn) + rSurfY * 0.12;

            if (rImpact >= 35) {
              applyTorsoSpreadKnockback(nd, rMomDvx, rMomDvy, targetVx, targetVy, rImpact, 'rotor_' + rot.id, ragCfg, subDt);
              curVx = nd.vx;
              curVy = nd.vy;
            } else {
              curVx = targetVx;
              curVy = targetVy;
              setNodeVerletVelocity(nd, curVx, curVy, subDt);
            }
          }
        }

        // 3c. vs Movables (2.0x~2.6x exaggerated momentum + 100%/65% torso spread + upward pop)
        for (var mi = 0; mi < world.movables.length; mi++) {
          var m = world.movables[mi];
          if (m.removed) continue;
          var mhit = m.shape === 'circle'
            ? circleVsCircle(nd.x, nd.y, nd.r, m.x, m.y, m.r)
            : circleVsOBB(nd.x, nd.y, nd.r, m);
          if (!mhit) continue;

          var nodeEffMass = nd.mass * 5.2;
          var invNode = 1 / nodeEffMass;
          var invTotal = invNode + m.invMass;
          var sep = mhit.penetration / invTotal;

          nd.x += mhit.nx * sep * invNode;
          nd.y += mhit.ny * sep * invNode;
          m.x -= mhit.nx * sep * m.invMass;
          m.y -= mhit.ny * sep * m.invMass;

          var rmx = mhit.contactX - m.x;
          var rmy = mhit.contactY - m.y;
          var vmx = m.vx - m.omega * rmy;
          var vmy = m.vy + m.omega * rmx;

          var relVx = curVx - vmx;
          var relVy = curVy - vmy;
          var mvn = relVx * mhit.nx + relVy * mhit.ny;

          if (mvn < 0) {
            var mImpact = -mvn;
            var movSpeed = hypot(vmx, vmy);
            var movCenterSpeed = hypot(m.vx, m.vy);
            var movObjSpd = Math.max(movSpeed, movCenterSpeed);
            var mRelSpeed = hypot(relVx, relVy);
            var wasDisturbedBefore = Boolean(m._wasDisturbed);
            m._wasDisturbed = true;
            m._externallyDisturbed = true;

            // T0/T1: midair_reunion / aerial_fireworks
            var midairKey = 'mov_' + m.id;
            var movActiveAir = (m._airTime >= hlCfg.midairMinAirSec) && (
              m.kind === 'pallet_swing'
                ? (movObjSpd >= hlCfg.midairPalletMinSpeed)
                : (wasDisturbedBefore && movObjSpd >= hlCfg.midairObjMinSpeed)
            );
            var triggeredAerialFireworks = false;
            if (
              rider._airTime >= hlCfg.midairMinAirSec &&
              movActiveAir &&
              mRelSpeed >= hlCfg.midairMinRelSpeed &&
              mImpact >= hlCfg.midairMinApproachSpeed &&
              (world._midairCooldowns[midairKey] || 0) <= 0
            ) {
              world._midairCooldowns[midairKey] = hlCfg.midairCooldown;
              if (m.explosive && !m.exploded && !m.removed) {
                triggeredAerialFireworks = true;
                m.exploded = true;
                m.removed = true;
                pushEvent({
                  type: 'highlight',
                  id: 'aerial_fireworks',
                  tier: resolveHighlightTier(hlCfg, 'aerial_fireworks'),
                  x: mhit.contactX,
                  y: mhit.contactY,
                  speed: mRelSpeed,
                  relSpeed: mRelSpeed,
                  approachSpeed: mImpact,
                  part: nd.name,
                  bodyPart: nd.name,
                  source: m.kind,
                  movableId: m.id
                });
                triggerExplosion(
                  m.x,
                  m.y,
                  CONSTANTS.CYLINDER_EXPLOSION_RADIUS,
                  CONSTANTS.CYLINDER_EXPLOSION_POWER,
                  m.kind,
                  m
                );
                curVx = (nd.x - nd.oldX) / subDt;
                curVy = (nd.y - nd.oldY) / subDt;
              } else {
                pushEvent({
                  type: 'highlight',
                  id: 'midair_reunion',
                  tier: resolveHighlightTier(hlCfg, 'midair_reunion'),
                  x: mhit.contactX,
                  y: mhit.contactY,
                  speed: mRelSpeed,
                  relSpeed: mRelSpeed,
                  approachSpeed: mImpact,
                  part: nd.name,
                  bodyPart: nd.name,
                  source: m.kind,
                  movableId: m.id
                });
              }
            }

            if (triggeredAerialFireworks) {
              continue;
            }

            recordCoreCrushImpact(nd, mhit.contactX, mhit.contactY, mImpact, mhit.nx, mhit.ny, 'mov_' + m.id, true, movObjSpd, hlCfg);
            tryTriggerReviveAmbush(nd.name, mhit.contactX, mhit.contactY, mImpact, m.kind, hlCfg);
            recordPinballImpact(nd, mhit.contactX, mhit.contactY, mImpact, mhit.nx, mhit.ny, hlCfg);

            var rmN = rmx * mhit.ny - rmy * mhit.nx;
            var mDenom = invTotal + rmN * rmN * m.invInertia;
            var me = Math.max(ragCfg.bounceMin, m.bounce);
            var mj = -(1 + me) * mvn / mDenom;
            var mjMom = -mvn / mDenom;

            var mMomDvx = mhit.nx * mjMom * invNode + vmx * 0.18;
            var mMomDvy = mhit.ny * mjMom * invNode + vmy * 0.12;
            var mFallbackVx = curVx + mhit.nx * mj * invNode;
            var mFallbackVy = curVy + mhit.ny * mj * invNode;

            m.vx -= mhit.nx * mj * m.invMass;
            m.vy -= mhit.ny * mj * m.invMass;
            m.omega -= rmN * mj * m.invInertia;
            syncMovableTrig(m);

            if (mImpact >= 35 || movSpeed >= 60) {
              var effImpact = Math.max(mImpact, movSpeed);
              applyTorsoSpreadKnockback(nd, mMomDvx, mMomDvy, mFallbackVx, mFallbackVy, effImpact, 'mov_' + m.id, ragCfg, subDt);
              curVx = nd.vx;
              curVy = nd.vy;
            } else {
              curVx = mFallbackVx;
              curVy = mFallbackVy;
              setNodeVerletVelocity(nd, curVx, curVy, subDt);
            }

            if (m.explosive && mImpact > 160) {
              igniteMovable(m);
            }

            recordLowerLimbImpact(nd, mImpact, false);

            if (mImpact >= limits.minHitSpeed) {
              emitRagdollHit(nd, mhit.contactX, mhit.contactY, mImpact, false, m.kind, m.kind, mhit.nx, mhit.ny);
              if ((world._movableHitRiderCd[m.id] || 0) <= 0) {
                world._movableHitRiderCd[m.id] = limits.partCooldown;
                pushEvent({
                  type: 'movable_hit_rider',
                  movableId: m.id,
                  kind: m.kind,
                  part: nd.name,
                  x: mhit.contactX,
                  y: mhit.contactY,
                  force: mImpact,
                  speed: mImpact,
                  movableMass: m.mass,
                  movableSpeed: movSpeed
                });
              }
            }
          }
        }

        // 3d. vs Detached Bike ("爱车补刀" 2.0x~2.6x exaggerated launch + torso spread)
        if (bikeOBB) {
          var bhit = circleVsOBB(nd.x, nd.y, nd.r, bikeOBB);
          if (bhit) {
            var rbx = bhit.contactX - bike.x;
            var rby = bhit.contactY - bike.y;
            var vbx = bike.vx - bike.omega * rby;
            var vby = bike.vy + bike.omega * rbx;
            var brvx = curVx - vbx;
            var brvy = curVy - vby;
            var bvn = brvx * bhit.nx + brvy * bhit.ny;

            nd.x += bhit.nx * bhit.penetration * 0.92;
            nd.y += bhit.ny * bhit.penetration * 0.92;
            bike.x -= bhit.nx * bhit.penetration * 0.08;
            bike.y -= bhit.ny * bhit.penetration * 0.08;

            if (bvn < 0) {
              var bImpact = -bvn;
              var bikeSpdNow = hypot(vbx, vby);
              var bikeCenterSpd = hypot(bike.vx, bike.vy);
              var bikeObjSpd = Math.max(bikeSpdNow, bikeCenterSpd);
              var bRelSpeed = hypot(brvx, brvy);

              // T0/T1: midair_reunion with airborne bike
              if (
                rider._airTime >= hlCfg.midairMinAirSec &&
                bike._airTime >= hlCfg.midairMinAirSec &&
                bikeObjSpd >= hlCfg.midairObjMinSpeed &&
                bRelSpeed >= hlCfg.midairMinRelSpeed &&
                bImpact >= hlCfg.midairMinApproachSpeed &&
                (world._midairCooldowns.bike || 0) <= 0
              ) {
                world._midairCooldowns.bike = hlCfg.midairCooldown;
                pushEvent({
                  type: 'highlight',
                  id: 'midair_reunion',
                  tier: resolveHighlightTier(hlCfg, 'midair_reunion'),
                  x: bhit.contactX,
                  y: bhit.contactY,
                  speed: bRelSpeed,
                  relSpeed: bRelSpeed,
                  approachSpeed: bImpact,
                  part: nd.name,
                  bodyPart: nd.name,
                  source: 'bike'
                });
              }

              recordCoreCrushImpact(nd, bhit.contactX, bhit.contactY, bImpact, bhit.nx, bhit.ny, 'bike', true, bikeObjSpd, hlCfg);
              tryTriggerReviveAmbush(nd.name, bhit.contactX, bhit.contactY, bImpact, 'bike', hlCfg);
              recordPinballImpact(nd, bhit.contactX, bhit.contactY, bImpact, bhit.nx, bhit.ny, hlCfg);

              var nMass = nd.mass * 5.2;
              var nInv = 1 / nMass;
              var rbN = rbx * bhit.ny - rby * bhit.nx;
              var bDenom = nInv + bike.invMass + rbN * rbN * bike.invInertia;
              var bj = -(1 + Math.max(ragCfg.bounceMin, 0.58)) * bvn / bDenom;
              var bjMom = -bvn / bDenom;

              var bMomDvx = bhit.nx * bjMom * nInv + vbx * 0.18;
              var bMomDvy = bhit.ny * bjMom * nInv + vby * 0.12;
              var bFallbackVx = curVx + bhit.nx * bj * nInv;
              var bFallbackVy = curVy + bhit.ny * bj * nInv;

              bike.vx -= bhit.nx * bj * bike.invMass;
              bike.vy -= bhit.ny * bj * bike.invMass;
              bike.omega -= rbN * bj * bike.invInertia;

              if (bImpact >= 35 || bikeSpdNow >= 60) {
                var effBikeImpact = Math.max(bImpact, bikeSpdNow);
                applyTorsoSpreadKnockback(nd, bMomDvx, bMomDvy, bFallbackVx, bFallbackVy, effBikeImpact, 'bike_hull', ragCfg, subDt);
                curVx = nd.vx;
                curVy = nd.vy;
              } else {
                curVx = bFallbackVx;
                curVy = bFallbackVy;
                setNodeVerletVelocity(nd, curVx, curVy, subDt);
              }

              recordLowerLimbImpact(nd, bImpact, false);

              if (bImpact >= limits.minHitSpeed) {
                emitRagdollHit(nd, bhit.contactX, bhit.contactY, bImpact, false, 'bike', 'bike', bhit.nx, bhit.ny);
                if (world._bikeHitRiderCd <= 0) {
                  world._bikeHitRiderCd = limits.partCooldown;
                  pushEvent({
                    type: 'bike_hit_rider',
                    part: nd.name,
                    x: bhit.contactX,
                    y: bhit.contactY,
                    force: bImpact,
                    speed: bImpact,
                    bikeSpeed: hypot(bike.vx, bike.vy)
                  });
                }
              }
            }
          }
        }
      }

      // 4. Post-collision anti-pancake skeleton projection + surface radius push-out
      // Capture true post-collision velocities first so constraint+push-out iterations cannot inject phantom Verlet velocity
      for (var pSave = 0; pSave < list.length; pSave++) {
        var psNode = list[pSave];
        psNode._postVx = (psNode.x - psNode.oldX) / subDt;
        psNode._postVy = (psNode.y - psNode.oldY) / subDt;
        psNode._postPushNx = 0;
        psNode._postPushNy = 0;
        psNode._postPushed = false;
      }
      for (var pIter = 0; pIter < postIters; pIter++) {
        solveRagdollConstraintsOnce(rider, nodes, ragCfg);

        for (var pk = 0; pk < list.length; pk++) {
          var pnd = list[pk];
          for (var psi = 0; psi < world.solids.length; psi++) {
            var ps = world.solids[psi];
            if (ps.broken) continue;
            var phit = circleVsOBB(pnd.x, pnd.y, pnd.r, ps);
            if (!phit) continue;
            pnd._solidContactCount += 1;
            pnd._solidNx += phit.nx;
            pnd._solidNy += phit.ny;
            pnd._postPushNx += phit.nx;
            pnd._postPushNy += phit.ny;
            pnd._postPushed = true;
            if (ps.sharp) pnd._sharpContact = true;
            if (ps.material === 'trampoline') {
              riderTouchedTrampoline = true;
            } else if (phit.ny < -0.25) {
              riderTouchedNonTrampoline = true;
            }
            if (!pnd._contactSolid || phit.penetration > pnd._solidPen) {
              pnd._contactSolid = ps;
              pnd._contactNx = phit.nx;
              pnd._contactNy = phit.ny;
            }
            if (phit.penetration > pnd._solidPen) pnd._solidPen = phit.penetration;
            pnd.x += phit.nx * phit.penetration;
            pnd.y += phit.ny * phit.penetration;
          }
        }
      }
      // Restore post-collision velocity cleanly (clipping any inward component on pushed nodes)
      for (var pRest = 0; pRest < list.length; pRest++) {
        var pr = list[pRest];
        var rvX = pr._postVx;
        var rvY = pr._postVy;
        if (pr._postPushed) {
          var pnLen = hypot(pr._postPushNx, pr._postPushNy);
          if (pnLen > 1e-4) {
            var pnx = pr._postPushNx / pnLen;
            var pny = pr._postPushNy / pnLen;
            var rvn = rvX * pnx + rvY * pny;
            if (rvn < 0) {
              rvX -= pnx * rvn;
              rvY -= pny * rvn;
            }
          }
        }
        setNodeVerletVelocity(pr, rvX, rvY, subDt);
      }

      // 4.4. Straddle anti-infinite-jitter: if a bone straddles opposite faces of a thin solid/spike
      // (or its midpoint cuts through a sharp spike), soften it briefly and gently translate both endpoints
      // along the upward/spike-tip direction (preserving Verlet velocity without injecting phantom speed)
      for (var stIdx = 0; stIdx < rider.bones.length; stIdx++) {
        var stBone = rider.bones[stIdx];
        var stA = stBone.a;
        var stB = stBone.b;
        var stDist = hypot(stA.x - stB.x, stA.y - stB.y);
        var straddleSolid = null;

        if (
          stA._contactSolid &&
          stA._contactSolid === stB._contactSolid &&
          (stA._contactNx * stB._contactNx + stA._contactNy * stB._contactNy) < -0.35 &&
          stDist > stBone.restLen * 1.08
        ) {
          straddleSolid = stA._contactSolid;
        } else if (stA._sharpContact || stB._sharpContact || stDist > stBone.restLen * 1.05) {
          var stMidX = (stA.x + stB.x) * 0.5;
          var stMidY = (stA.y + stB.y) * 0.5;
          for (var spCheck = 0; spCheck < world.solids.length; spCheck++) {
            var spSol = world.solids[spCheck];
            if (spSol.broken || !spSol.sharp) continue;
            if (circleVsOBB(stMidX, stMidY, 2.0, spSol)) {
              straddleSolid = spSol;
              break;
            }
          }
        }

        if (straddleSolid) {
          stBone.straddleTimer = 0.35;
          stA._straddleNode = true;
          stB._straddleNode = true;

          // Slide sideways off the spike tip toward the rider's COM side so both endpoints land on one side
          var sideRefX = (rider.com.x - straddleSolid.x);
          if (Math.abs(sideRefX) < 3) {
            sideRefX = ((stA.x + stB.x) * 0.5) - straddleSolid.x;
          }
          var sideSign = sideRefX >= 0 ? 1 : -1;
          var slideX = sideSign * 0.85;
          var slideY = -0.52;
          var slideStep = 3.2;
          stA.x += slideX * slideStep;
          stA.y += slideY * slideStep;
          stA.oldX += slideX * slideStep;
          stA.oldY += slideY * slideStep;
          stB.x += slideX * slideStep;
          stB.y += slideY * slideStep;
          stB.oldX += slideX * slideStep;
          stB.oldY += slideY * slideStep;

          // Strongly damp high-frequency constraint oscillation on straddling endpoints
          var stAVx = ((stA.x - stA.oldX) / subDt) * 0.25;
          var stAVy = ((stA.y - stA.oldY) / subDt) * 0.25;
          var stBVx = ((stB.x - stB.oldX) / subDt) * 0.25;
          var stBVy = ((stB.y - stB.oldY) / subDt) * 0.25;
          setNodeVerletVelocity(stA, stAVx, stAVy, subDt);
          setNodeVerletVelocity(stB, stBVx, stBVy, subDt);
        }
      }

      // 4.5. Limb anti-snag: if a foot/limb node stays wedged against solids >= limbStuckSec (0.35s)
      // while the rider is still moving or suspended by the limb, soften connected bones and nudge free
      var stuckThresh = ragCfg.limbStuckSec;
      for (var sk = 0; sk < list.length; sk++) {
        var snd = list[sk];
        if (!isLimbNode(snd.name)) continue;

        if (snd._solidContactCount > 0) {
          var sVx = (snd.x - snd.oldX) / subDt;
          var sVy = (snd.y - snd.oldY) / subDt;
          var sSpd = hypot(sVx, sVy);
          var nLen = hypot(snd._solidNx, snd._solidNy);
          var snx = nLen > 1e-4 ? (snd._solidNx / nLen) : 0;
          var sny = nLen > 1e-4 ? (snd._solidNy / nLen) : -1;

          var boneStretched = false;
          for (var sb = 0; sb < rider.bones.length; sb++) {
            var sbone = rider.bones[sb];
            if (sbone.a === snd || sbone.b === snd) {
              var curBLen = hypot(sbone.a.x - sbone.b.x, sbone.a.y - sbone.b.y);
              if (Math.abs(curBLen - sbone.restLen) > sbone.restLen * 0.08) {
                boneStretched = true;
                break;
              }
            }
          }

          var bodyStillMoving = rider.com.speed > ragCfg.settleSpeed;
          var limbHangingBody = snd.y < rider.com.y - 6 && boneStretched;
          var isSnagged = (bodyStillMoving || limbHangingBody) && (
            snd._solidContactCount >= 2 ||
            snd._solidPen > 0.5 ||
            sny > -0.82 ||
            boneStretched
          );

          if (sSpd < 65 && isSnagged) {
            snd.stuckTimer += subDt;
            if (snd.stuckTimer >= stuckThresh && snd.unstuckCd <= 0) {
              for (var sb2 = 0; sb2 < rider.bones.length; sb2++) {
                var softBone = rider.bones[sb2];
                if (softBone.a === snd || softBone.b === snd) {
                  softBone.stuckSoftTimer = CONSTANTS.LIMB_STUCK_SOFT_DURATION;
                  softBone.stiffness = Math.min(softBone.baseStiffness, CONSTANTS.LIMB_STUCK_SOFT_STIFFNESS);
                }
              }
              var pushNx = snx;
              var pushNy = sny;
              var pushSpd = CONSTANTS.LIMB_STUCK_UNSTUCK_IMPULSE;
              if (snd._sharpContact) {
                // On sharp spikes: lift upward with speed strictly below the 95 px/s sharp-hit threshold
                pushNx = snx * 0.35;
                pushNy = Math.min(sny, -0.9);
                var pLen = hypot(pushNx, pushNy);
                if (pLen > 1e-4) {
                  pushNx /= pLen;
                  pushNy /= pLen;
                }
                pushSpd = Math.min(pushSpd, 72);
              }
              snd.x += pushNx * 2.0;
              snd.y += pushNy * 2.0;
              setNodeVerletVelocity(snd, sVx + pushNx * pushSpd, sVy + pushNy * pushSpd, subDt);
              snd.stuckTimer = 0;
              snd.unstuckCd = 0.25;
            }
          } else {
            snd.stuckTimer = Math.max(0, snd.stuckTimer - subDt * 3);
          }
        } else {
          snd.stuckTimer = Math.max(0, snd.stuckTimer - subDt * 3);
        }
      }

      // 5. World boundary clamping & velocity sync
      for (var f = 0; f < list.length; f++) {
        var fnd = list[f];
        var fVx = (fnd.x - fnd.oldX) / subDt;
        var fVy = (fnd.y - fnd.oldY) / subDt;
        if (fnd.x < -140) {
          fnd.x = -140;
          if (fVx < 0) fVx = -fVx * 0.45;
          setNodeVerletVelocity(fnd, fVx, fVy, subDt);
        } else if (fnd.x > world.bounds.width + 260) {
          fnd.x = world.bounds.width + 260;
          if (fVx > 0) fVx = -fVx * 0.45;
          setNodeVerletVelocity(fnd, fVx, fVy, subDt);
        }
        if (fnd.y > world.bounds.height + 700) {
          fnd.y = world.bounds.height + 700;
          setNodeVerletVelocity(fnd, fVx * 0.8, 0, subDt);
        } else {
          fnd.ox = fnd.oldX;
          fnd.oy = fnd.oldY;
          fnd.vx = fVx;
          fnd.vy = fVy;
        }
      }

      updateRiderCOM();

      // 6. Highlight state tracking: rider._airTime, multi_spin_slam, rider._stillTimer
      if (riderTouchedNonTrampoline && !riderTouchedTrampoline && world._trampolineStreak > 0) {
        world._trampolineStreak = 0;
        rider._trampolineStreak = 0;
      }
      rider._trampolineCd = world._trampolineCd;

      var anyNodeSolidContact = false;
      for (var ac = 0; ac < list.length; ac++) {
        if (list[ac]._solidContactCount > 0) {
          anyNodeSolidContact = true;
          break;
        }
      }

      var curTorsoAngle = Math.atan2(nodes.neck.y - nodes.hip.y, nodes.neck.x - nodes.hip.x);
      if (anyNodeSolidContact) {
        if (rider._airSpinSigned !== 0) {
          var spinTurns = Math.abs(rider._airSpinSigned) / TWO_PI;
          if (
            rider._twitchLockTimer <= 0 &&
            spinTurns >= hlCfg.spinMinTurns &&
            substepBestSolidImpact &&
            substepBestSolidImpact.speed >= hlCfg.spinSlamMinSpeed
          ) {
            pushEvent({
              type: 'highlight',
              id: 'multi_spin_slam',
              tier: resolveHighlightTier(hlCfg, 'multi_spin_slam'),
              x: substepBestSolidImpact.x,
              y: substepBestSolidImpact.y,
              speed: substepBestSolidImpact.speed,
              impactSpd: substepBestSolidImpact.speed,
              turns: spinTurns,
              part: substepBestSolidImpact.part,
              bodyPart: substepBestSolidImpact.part
            });
          }
        }
        rider._airTime = 0;
        rider._airSpinSigned = 0;
        rider._prevTorsoAngle = curTorsoAngle;
      } else {
        rider._airTime = (rider._airTime || 0) + subDt;
        if (rider._twitchLockTimer <= 0) {
          if (typeof rider._prevTorsoAngle === 'number' && isFinite(rider._prevTorsoAngle)) {
            var dTorsoAng = normalizeAngle(curTorsoAngle - rider._prevTorsoAngle);
            rider._airSpinSigned = (rider._airSpinSigned || 0) + dTorsoAng;
          }
        } else {
          rider._airSpinSigned = 0;
        }
        rider._prevTorsoAngle = curTorsoAngle;
      }

      if (rider._twitchLockTimer > 0) {
        rider._stillTimer = 0;
      } else {
        var core7MaxSpd = 0;
        for (var c7 = 0; c7 < CORE7_NODE_NAMES.length; c7++) {
          var cnd = nodes[CORE7_NODE_NAMES[c7]];
          if (!cnd) continue;
          var cSpd = hypot(cnd.vx || 0, cnd.vy || 0);
          if (cSpd > core7MaxSpd) core7MaxSpd = cSpd;
        }
        if (core7MaxSpd < hlCfg.reviveStillSpeed && rider._airTime < 0.08) {
          rider._stillTimer = (rider._stillTimer || 0) + subDt;
        } else {
          rider._stillTimer = 0;
        }
      }

      rider.outOfBounds = rider.com.y > world.bounds.height + 160 ||
                          rider.com.x < -120 ||
                          rider.com.x > world.bounds.width + 200;
    }

    // ---- Cooldown Decay ----
    function decayCooldowns(subDt) {
      if (world._bikeHitRiderCd > 0) {
        world._bikeHitRiderCd = Math.max(0, world._bikeHitRiderCd - subDt);
      }
      if (world._bikeDamageCd > 0) {
        world._bikeDamageCd = Math.max(0, world._bikeDamageCd - subDt);
      }
      if (world._terrainBounceCd > 0) {
        world._terrainBounceCd = Math.max(0, world._terrainBounceCd - subDt);
      }
      if (world._trampolineCd > 0) {
        world._trampolineCd = Math.max(0, world._trampolineCd - subDt);
      }
      if (world.rider) {
        world.rider._trampolineCd = world._trampolineCd;
      }
      if (world._bikeTrampolineCd > 0) {
        world._bikeTrampolineCd = Math.max(0, world._bikeTrampolineCd - subDt);
      }
      if (world._doubleCrushCd > 0) {
        world._doubleCrushCd = Math.max(0, world._doubleCrushCd - subDt);
      }
      if (world._pinballCd > 0) {
        world._pinballCd = Math.max(0, world._pinballCd - subDt);
      }
      var hk = Object.keys(world._hitCooldowns);
      for (var i = 0; i < hk.length; i++) {
        var key = hk[i];
        world._hitCooldowns[key] -= subDt;
        if (world._hitCooldowns[key] <= 0) delete world._hitCooldowns[key];
      }
      var mk = Object.keys(world._movableHitRiderCd);
      for (var j = 0; j < mk.length; j++) {
        var mkey = mk[j];
        world._movableHitRiderCd[mkey] -= subDt;
        if (world._movableHitRiderCd[mkey] <= 0) delete world._movableHitRiderCd[mkey];
      }
      var kk = Object.keys(world._knockbackCd);
      for (var k = 0; k < kk.length; k++) {
        var kkey = kk[k];
        world._knockbackCd[kkey] -= subDt;
        if (world._knockbackCd[kkey] <= 0) delete world._knockbackCd[kkey];
      }
      var mac = Object.keys(world._midairCooldowns);
      for (var ma = 0; ma < mac.length; ma++) {
        var makey = mac[ma];
        world._midairCooldowns[makey] -= subDt;
        if (world._midairCooldowns[makey] <= 0) delete world._midairCooldowns[makey];
      }
    }

    // ---- Main Step ----
    world.step = function (dt, rawInput) {
      world.events = [];
      var clampedDt = clamp(dt || 0, 0, CONSTANTS.MAX_DT);
      if (clampedDt <= 0) return world.events;

      var input = normalizeInput(rawInput);

      // Edge-triggered Key 2 post-eject = Dying Twitch (临死抽搐)
      if (!world.rider.seated && input.charge && !world._prevCharge) {
        tryDyingTwitch();
      }

      var ragCfg = getRagdollConfig();
      var minSteps = Math.max(2, ragCfg.substeps);
      var steps = Math.max(minSteps, Math.ceil(clampedDt / CONSTANTS.MAX_SUBSTEP_DT));
      var subDt = clampedDt / steps;

      for (var s = 0; s < steps; s++) {
        world.time += subDt;
        decayCooldowns(subDt);

        var rotorBladesAll = [];
        for (var r = 0; r < world.rotors.length; r++) {
          var rot = world.rotors[r];
          rot.angle = normalizeAngle(rot.angle + rot.speed * subDt);
          var blades = getRotorBlades(rot);
          for (var bi = 0; bi < blades.length; bi++) {
            rotorBladesAll.push(blades[bi]);
          }
        }

        stepBike(subDt, input, rotorBladesAll);
        stepMovables(subDt, rotorBladesAll);

        if (world.rider.seated) {
          updateSeatedRiderNodes(subDt);
        } else {
          stepRagdoll(subDt, input, rotorBladesAll);
        }

        world._lastSubDt = subDt;
      }

      world._prevCharge = input.charge;
      world._prevThrottle = input.throttle;
      return world.events;
    };

    world.reset = function (newMap) {
      initFromMap(newMap || world.map);
      return world;
    };

    world.ejectRider = function (reason, overrideOpts) {
      ejectRiderInternal(reason || 'manual', overrideOpts);
      return world.events;
    };

    world.getChargeTiming = getChargeTiming;

    world.getCameraTarget = function () {
      if (world.rider.seated) {
        return {
          x: world.bike.x,
          y: world.bike.y,
          vx: world.bike.vx,
          vy: world.bike.vy
        };
      }
      return {
        x: world.rider.com.x,
        y: world.rider.com.y,
        vx: world.rider.com.vx,
        vy: world.rider.com.vy
      };
    };

    world.getRiderSpeed = function () {
      return world.rider.com.speed;
    };

    world.getMotionState = function () {
      var riderSpeed = world.rider ? (world.rider.com.speed || 0) : 0;
      var bike = world.bike;
      var bikeSpeed = bike ? hypot(bike.vx || 0, bike.vy || 0) : 0;
      var bikeAngSpeed = bike ? Math.abs(bike.omega || 0) * 36 : 0;
      var bikeInBounds = Boolean(
        bike &&
        bike.y <= world.bounds.height + 260 &&
        bike.x >= -180 &&
        bike.x <= world.bounds.width + 260
      );
      var bikeActive = Boolean(
        bikeInBounds &&
        (bikeSpeed > 26 || bikeAngSpeed > 32)
      );
      var hasHissingExplosive = false;
      for (var i = 0; i < world.movables.length; i++) {
        if (world.movables[i].hissing && !world.movables[i].exploded) {
          hasHissingExplosive = true;
          break;
        }
      }
      return {
        riderSpeed: riderSpeed,
        bikeSpeed: bikeSpeed,
        bikeActive: bikeActive,
        bikeAngularSpeed: bikeAngSpeed,
        bikeExploded: Boolean(bike && bike.exploded),
        riderSeated: Boolean(world.rider && world.rider.seated),
        riderOutOfBounds: Boolean(world.rider && world.rider.outOfBounds),
        hasHissingExplosive: hasHissingExplosive
      };
    };

    world.isSettled = function (speedThreshold, minPostEjectSec) {
      if (world.rider.seated) return false;
      var minT = typeof minPostEjectSec === 'number' ? minPostEjectSec : 1.0;
      if (world.time - world.rider.ejectTime < minT) return false;
      if (world.rider.outOfBounds) return true;
      var thresh = typeof speedThreshold === 'number' ? speedThreshold : 22;
      if (world.rider.com.speed > thresh) return false;
      for (var i = 0; i < world.movables.length; i++) {
        if (world.movables[i].hissing && !world.movables[i].exploded) return false;
      }
      return true;
    };

    world.getRotorBlades = getRotorBlades;

    world.getTwitchStatus = function () {
      var twitchLim = getTwitchLimits();
      var rem = typeof world.rider.twitchRemaining === 'number' ? world.rider.twitchRemaining : twitchLim.maxUses;
      var used = world.rider.twitchCount || 0;
      var cd = world.rider.twitchCooldown || 0;
      return {
        remaining: rem,
        used: used,
        max: twitchLim.maxUses,
        cooldown: cd,
        ready: !world.rider.seated && rem > 0 && cd <= 0 && world.rider.com.speed < CONSTANTS.TWITCH_MAX_SPEED
      };
    };

    world.getSnapshot = function () {
      var twitchLim = getTwitchLimits();
      var rem = typeof world.rider.twitchRemaining === 'number' ? world.rider.twitchRemaining : twitchLim.maxUses;
      var motion = world.getMotionState();
      return {
        time: world.time,
        seated: world.rider.seated,
        motion: motion,
        bike: {
          x: world.bike.x,
          y: world.bike.y,
          angle: world.bike.angle,
          speed: motion.bikeSpeed,
          active: motion.bikeActive,
          hp: world.bike.hp,
          durability: world.bike.durability,
          compF: world.bike.compF,
          compR: world.bike.compR,
          chargeTime: world.bike.chargeTime,
          chargeRatio: world.bike.chargeRatio,
          overloadWarn: world.bike.overloadWarn,
          overloadRatio: world.bike.overloadRatio,
          inPerfectZone: world.bike.inPerfectZone,
          chargeZone: world.bike.chargeZone,
          exploded: world.bike.exploded
        },
        rider: {
          x: world.rider.com.x,
          y: world.rider.com.y,
          speed: world.rider.com.speed,
          shoeLost: world.rider.shoeLost,
          tucking: false,
          twitchCooldown: world.rider.twitchCooldown,
          twitchCount: world.rider.twitchCount || 0,
          twitchRemaining: rem,
          twitchMaxUses: twitchLim.maxUses,
          outOfBounds: world.rider.outOfBounds
        }
      };
    };

    initFromMap(map);
    return world;
  }

  global.TCPhysics = {
    CONSTANTS: CONSTANTS,
    NODE_NAMES: NODE_NAMES,
    BONE_LINKS: BONE_LINKS,
    getChargeTiming: getChargeTiming,
    createWorld: createWorld,
    getSeatedJointWorldPos: getSeatedJointWorldPos,
    getRotorBlades: getRotorBlades,
    circleVsOBB: circleVsOBB,
    obbVsOBB: obbVsOBB
  };
})(typeof window !== 'undefined' ? window : globalThis);
