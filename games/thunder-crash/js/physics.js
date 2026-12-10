(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  var NODE_NAMES = [
    'head', 'neck', 'hip',
    'elbowL', 'handL', 'elbowR', 'handR',
    'kneeL', 'footL', 'kneeR', 'footR'
  ];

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
    head:   { r: 9.0, mass: 1.6 },
    neck:   { r: 6.0, mass: 1.4 },
    hip:    { r: 8.0, mass: 2.4 },
    elbowL: { r: 5.0, mass: 0.7 },
    handL:  { r: 5.0, mass: 0.5 },
    elbowR: { r: 5.0, mass: 0.7 },
    handR:  { r: 5.0, mass: 0.5 },
    kneeL:  { r: 5.5, mass: 0.9 },
    footL:  { r: 5.5, mass: 0.7 },
    kneeR:  { r: 5.5, mass: 0.9 },
    footR:  { r: 5.5, mass: 0.7 }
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
    BIKE_PITCH_DAMP_AIR: 0.65,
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

    // Ragdoll post-eject controls (strictly zero air steering, no tuck/limp toggle)
    RAGDOLL_ITERS: 12,
    TWITCH_MAX_SPEED: 90,
    TWITCH_COOLDOWN: 1.5,
    TWITCH_MAX_USES: 4,
    PART_HIT_COOLDOWN: 0.25,
    MIN_RAGDOLL_HIT_SPEED: 145,
    MIN_RAGDOLL_SHARP_SPEED: 95,

    // Breakables & Explosives
    CYLINDER_FUSE: 0.7,
    EXPLOSIVE_BARREL_FUSE: 0.35,
    CHAIN_FUSE: 0.18,
    BIKE_EXPLOSION_RADIUS: 270,
    BIKE_EXPLOSION_POWER: 1240,
    CYLINDER_EXPLOSION_RADIUS: 250,
    CYLINDER_EXPLOSION_POWER: 1180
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
      r = r || (w ? w * 0.5 : 24);
      w = r * 2;
      h = r * 2;
      mass = mass || 120;
      friction = 0.25;
      bounce = 0.25;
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
      friction = 0.32;
      bounce = 0.34;
    } else if (kind === 'minecart') {
      shape = 'obb';
      w = w || 56;
      h = h || 34;
      r = hypot(w, h) * 0.5;
      mass = mass || 90;
      friction = 0.04;
      bounce = 0.24;
    } else if (kind === 'trolley') {
      shape = 'obb';
      w = w || 44;
      h = h || 34;
      r = hypot(w, h) * 0.5;
      mass = mass || 24;
      friction = 0.03;
      bounce = 0.36;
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
      friction = 0.28;
      bounce = 0.40;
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
      ropeLen: ropeLen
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
      _bikeDamageCd: 0,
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
      world._bikeDamageCd = 0;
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
        throttleActive: false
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
          vx: 0,
          vy: 0,
          r: spec.r,
          mass: spec.mass,
          invMass: 1 / spec.mass
        };
        nodes[name] = node;
        nodeList.push(node);
      }

      var bones = [];
      for (var b = 0; b < BONE_LINKS.length; b++) {
        var aName = BONE_LINKS[b][0];
        var bName = BONE_LINKS[b][1];
        var d = hypot(nodes[aName].x - nodes[bName].x, nodes[aName].y - nodes[bName].y);
        bones.push({
          a: nodes[aName],
          b: nodes[bName],
          aName: aName,
          bName: bName,
          restLen: clamp(d, 8, 48)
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
        tucking: false,
        twitchCooldown: 0,
        twitchCount: 0,
        twitchMaxUses: twitchLim.maxUses,
        twitchRemaining: twitchLim.maxUses,
        outOfBounds: false,
        com: { x: start.x, y: start.y - 20, vx: 0, vy: 0, speed: 0 }
      };
      updateRiderCOM();
    }

    // ---- Breakable Helper ----
    function damageBreakableSolid(solid, impactForce, by, hitX, hitY) {
      if (!solid.breakable || solid.broken) return false;
      var threshold = solid.material === 'glass' ? 28 : 48;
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
      pushEvent({
        type: 'explosion',
        source: source || 'explosion',
        x: ex,
        y: ey,
        radius: radius,
        power: power
      });

      // If rider is still seated and caught in blast, force eject first
      if (world.rider.seated) {
        var distBike = hypot(world.bike.x - ex, world.bike.y - ey);
        if (distBike < radius * 1.1) {
          ejectRiderInternal('explosion', { powerMult: 0.45, noRecoil: source === 'bike' });
        }
      }

      // 1. Blast breakable solids in radius
      for (var i = 0; i < world.solids.length; i++) {
        var s = world.solids[i];
        if (!s.breakable || s.broken) continue;
        var hit = circleVsOBB(ex, ey, radius, s);
        if (hit) {
          var distS = hypot(hit.contactX - ex, hit.contactY - ey);
          var falloffS = clamp(1 - distS / radius, 0.15, 1);
          damageBreakableSolid(s, power * 0.4 * falloffS, 'explosion', hit.contactX, hit.contactY);
        }
      }

      // 2. Blast ragdoll nodes
      if (!world.rider.seated) {
        var nodes = world.rider.nodeList;
        var subDt = world._lastSubDt || CONSTANTS.MAX_SUBSTEP_DT;
        var maxForce = 0;
        var bestNode = null;
        for (var n = 0; n < nodes.length; n++) {
          var node = nodes[n];
          var dx = node.x - ex;
          var dy = node.y - ey;
          var dist = hypot(dx, dy);
          if (dist < radius) {
            var falloff = clamp(1 - dist / radius, 0.12, 1);
            var nx = dist > 1e-4 ? dx / dist : 0;
            var ny = dist > 1e-4 ? dy / dist : -1;
            var dv = power * falloff * 0.85;
            var dvx = nx * dv;
            var dvy = (ny - 0.32) * dv;
            node.oldX -= dvx * subDt;
            node.oldY -= dvy * subDt;
            if (dv > maxForce) {
              maxForce = dv;
              bestNode = node;
            }
          }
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

      // 3. Blast movables & chain-ignite nearby explosives
      for (var k = 0; k < world.movables.length; k++) {
        var m = world.movables[k];
        if (m.removed || m === sourceObj) continue;
        var mdx = m.x - ex;
        var mdy = m.y - ey;
        var mdist = hypot(mdx, mdy);
        if (mdist < radius + m.r) {
          var mfall = clamp(1 - mdist / (radius + m.r), 0.15, 1);
          var mnx = mdist > 1e-4 ? mdx / mdist : 0;
          var mny = mdist > 1e-4 ? mdy / mdist : -1;
          var impulse = power * mfall * 36;
          m.vx += (mnx * impulse) * m.invMass;
          m.vy += ((mny - 0.35) * impulse) * m.invMass;
          m.omega += (mnx >= 0 ? 1 : -1) * mfall * 10;
          if (m.explosive && !m.exploded) {
            igniteMovable(m, CONSTANTS.CHAIN_FUSE);
          }
        }
      }

      // 4. Blast bike
      var bike = world.bike;
      if (sourceObj === bike) {
        bike.vx += (Math.random() - 0.5) * 180;
        bike.vy -= 440;
        bike.omega += (bike.vx >= 0 ? 1 : -1) * 9.5;
      } else {
        var bdx = bike.x - ex;
        var bdy = bike.y - ey;
        var bdist = hypot(bdx, bdy);
        if (bdist < radius + 45) {
          var bfall = clamp(1 - bdist / (radius + 45), 0.15, 1);
          var bnx = bdist > 1e-4 ? bdx / bdist : 0;
          var bny = bdist > 1e-4 ? bdy / bdist : -1;
          var bdv = power * bfall * 0.52;
          bike.vx += bnx * bdv;
          bike.vy += (bny - 0.3) * bdv;
          bike.omega += (bnx >= 0 ? 1 : -1) * bfall * 7.5;
          damageBike(bfall * 65, bike.x, bike.y, false);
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
        node.vx = vx;
        node.vy = vy;
      }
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
          if (surfBounce > 0.7 && vRelN < -60) {
            fSpring += (-vRelN) * bike.mass * surfBounce * 18;
          }

          var fx = bestHit.nx * fSpring;
          var fy = bestHit.ny * fSpring;
          bike.vx += fx * bike.invMass * subDt;
          bike.vy += fy * bike.invMass * subDt;
          bike.omega += (rx * fy - ry * fx) * bike.invInertia * subDt;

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
                var e = Math.min(surfBounce, 0.85);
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
          if (rider.seated && input.throttle) {
            var driveShare = wd.isRear ? 0.85 : 0.25;
            if (vRelT < CONSTANTS.BIKE_MAX_SPEED) {
              var speedFactor = clamp(1 - vRelT / (CONSTANTS.BIKE_MAX_SPEED * 1.15), 0.15, 1);
              var driveF = CONSTANTS.DRIVE_FORCE * driveShare * speedFactor * clamp(surfFric * 2.0, 0.35, 1.15);
              bike.vx += tx * driveF * bike.invMass * subDt;
              bike.vy += ty * driveF * bike.invMass * subDt;
            }
          } else {
            var rollDrag = -vRelT * (rider.seated ? 0.55 : 0.9) * surfFric;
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

      // Enhanced angular & air damping
      var pitchDampRate = anyGrounded
        ? CONSTANTS.BIKE_PITCH_DAMP_GROUND
        : CONSTANTS.BIKE_PITCH_DAMP_AIR;
      bike.omega *= Math.exp(-pitchDampRate * subDt);
      bike.vx *= Math.pow(0.96, subDt);
      bike.vy *= Math.pow(0.99, subDt);

      // Integrate bike pose
      bike.x += bike.vx * subDt;
      bike.y += bike.vy * subDt;
      bike.angle = normalizeAngle(bike.angle + bike.omega * subDt);

      // Chassis body collisions (3 circles along hull)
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

          bike.x += chit.nx * chit.penetration;
          bike.y += chit.ny * chit.penetration;
          wx += chit.nx * chit.penetration;
          wy += chit.ny * chit.penetration;

          if (cvn < 0) {
            var rcn = crx * chit.ny - cry * chit.nx;
            var den = bike.invMass + rcn * rcn * bike.invInertia;
            var jImp = -(1 + Math.min(sol.bounce, 0.75)) * cvn / den;
            bike.vx += chit.nx * jImp * bike.invMass;
            bike.vy += chit.ny * jImp * bike.invMass;
            bike.omega += rcn * jImp * bike.invInertia;

            var ftx = -chit.ny;
            var fty = chit.nx;
            var vt = cvx * ftx + cvy * fty;
            var rct = crx * fty - cry * ftx;
            var denT = bike.invMass + rct * rct * bike.invInertia;
            var jt = clamp(-vt / denT, -jImp * sol.friction, jImp * sol.friction);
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

      if (solidRef && solidRef.breakable && impactSpd > 115) {
        var impactForce = impactSpd * Math.sqrt(m.mass / 35) * 0.52;
        if (damageBreakableSolid(solidRef, impactForce, m.kind, hit.contactX, hit.contactY)) {
          m.vx *= 0.84;
          m.vy *= 0.84;
          return;
        }
      }

      m.x += hit.nx * hit.penetration;
      m.y += hit.ny * hit.penetration;

      if (vn < 0) {
        var rcn = rx * hit.ny - ry * hit.nx;
        var denom = m.invMass + rcn * rcn * m.invInertia;
        var e = Math.max(m.bounce, surfBounce);
        if (impactSpd < 45) e = 0;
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
          mu = m.friction;
        }
        var jt = clamp(-vt / denomT, -jn * mu, jn * mu);
        m.vx += tx * jt * m.invMass;
        m.vy += ty * jt * m.invMass;
        m.omega += rct * jt * m.invInertia;

        if (m.explosive && impactSpd > 185) {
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
      if (impactSpd > 155) {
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

        for (var s = 0; s < world.solids.length; s++) {
          var sol = world.solids[s];
          if (sol.broken) continue;
          resolveMovableVsStatic(m, sol, sol.bounce, sol.friction, 0, 0, sol);
          syncMovableTrig(m);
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
      if (dist < 1e-6) return;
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

    function stepRagdoll(subDt, input, rotorBladesAll) {
      var rider = world.rider;
      var nodes = rider.nodes;
      var list = rider.nodeList;

      // Tuck/limp physical toggle completely removed to prevent in-place key-spam scoring
      rider.tucking = false;
      if (rider.twitchCooldown > 0) {
        rider.twitchCooldown = Math.max(0, rider.twitchCooldown - subDt);
      }

      var prevDt = world._lastSubDt || subDt;
      var dtRatio = prevDt > 1e-6 ? clamp(subDt / prevDt, 0.2, 2.5) : 1;
      var airDamp = 0.9988;

      // 1. Time-corrected Verlet integration (gravity only)
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        var vxStep = (n.x - n.oldX) * dtRatio * airDamp;
        var vyStep = (n.y - n.oldY) * dtRatio * airDamp;
        n.oldX = n.x;
        n.oldY = n.y;
        n.x += vxStep;
        n.y += vyStep + world.gravity * subDt * subDt;
      }

      // 2. Fixed rest-length constraint solver iterations (no constraint scaling)
      for (var iter = 0; iter < CONSTANTS.RAGDOLL_ITERS; iter++) {
        for (var b = 0; b < rider.bones.length; b++) {
          var bone = rider.bones[b];
          solveDistanceConstraint(bone.a, bone.b, bone.restLen, 0.98, false, false);
        }

        solveDistanceConstraint(nodes.head, nodes.hip, 32, 0.55, true, false);
        solveDistanceConstraint(nodes.handL, nodes.handR, 10, 0.04, true, false);
        solveDistanceConstraint(nodes.footL, nodes.footR, 10, 0.04, true, false);
      }

      // 3. Collisions for each ragdoll node
      var ragBounce = 0.24;
      var ragFric = 0.56;
      var limits = getScoringLimits();
      var bike = world.bike;
      var canBikeHitRider = (world.time - rider.ejectTime) >= CONSTANTS.BIKE_HIT_GRACE_TIME;
      var bikeOBB = canBikeHitRider ? makeOBB(bike.x, bike.y, 78, 38, bike.angle) : null;

      for (var k = 0; k < list.length; k++) {
        var nd = list[k];
        var curVx = (nd.x - nd.oldX) / subDt;
        var curVy = (nd.y - nd.oldY) / subDt;

        // 3a. vs Solids
        for (var si = 0; si < world.solids.length; si++) {
          var s = world.solids[si];
          if (s.broken) continue;
          var hit = circleVsOBB(nd.x, nd.y, nd.r, s);
          if (!hit) continue;

          var vn = curVx * hit.nx + curVy * hit.ny;
          var impactSpd = -vn;

          if (s.breakable && impactSpd > 140) {
            if (damageBreakableSolid(s, impactSpd * 0.34, 'rider', hit.contactX, hit.contactY)) {
              emitRagdollHit(nd, hit.contactX, hit.contactY, impactSpd, s.material === 'glass' || s.sharp, s.material, 'solid', hit.nx, hit.ny);
              curVx *= 0.85;
              curVy *= 0.85;
              nd.oldX = nd.x - curVx * subDt;
              nd.oldY = nd.y - curVy * subDt;
              continue;
            }
          }

          nd.x += hit.nx * hit.penetration;
          nd.y += hit.ny * hit.penetration;

          if (vn < 0) {
            emitRagdollHit(nd, hit.contactX, hit.contactY, impactSpd, s.sharp, s.material, 'solid', hit.nx, hit.ny);
            var e = Math.max(ragBounce, s.bounce > 0.65 ? s.bounce : ragBounce);
            if (impactSpd < 45) e = 0;

            var tx = -hit.ny;
            var ty = hit.nx;
            var vt = curVx * tx + curVy * ty;
            var fric = clamp(ragFric * (s.friction * 1.4), 0.04, 0.85);
            if (s.sharp) fric = Math.min(0.92, fric + 0.25);

            var newVn = -vn * e;
            var newVt = vt * (1 - fric);
            curVx = hit.nx * newVn + tx * newVt;
            curVy = hit.ny * newVn + ty * newVt;
            nd.oldX = nd.x - curVx * subDt;
            nd.oldY = nd.y - curVy * subDt;
          }
        }

        // 3b. vs Rotors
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
            emitRagdollHit(nd, rhit.contactX, rhit.contactY, rImpact, rot.sharp, 'metal', 'rotor', rhit.nx, rhit.ny);
            var re = Math.max(ragBounce, 0.55);
            var rtx = -rhit.ny;
            var rty = rhit.nx;
            var rvt = rvx * rtx + rvy * rty;
            var nVn = -rvn * re;
            var nVt = rvt * 0.72;
            curVx = rSurfX + rhit.nx * nVn + rtx * nVt;
            curVy = rSurfY + rhit.ny * nVn + rty * nVt;
            nd.oldX = nd.x - curVx * subDt;
            nd.oldY = nd.y - curVy * subDt;
          }
        }

        // 3c. vs Movables (two-way momentum + movable_hit_rider)
        for (var mi = 0; mi < world.movables.length; mi++) {
          var m = world.movables[mi];
          if (m.removed) continue;
          var mhit = m.shape === 'circle'
            ? circleVsCircle(nd.x, nd.y, nd.r, m.x, m.y, m.r)
            : circleVsOBB(nd.x, nd.y, nd.r, m);
          if (!mhit) continue;

          var nodeEffMass = nd.mass * 5.6;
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
            var rmN = rmx * mhit.ny - rmy * mhit.nx;
            var mDenom = invTotal + rmN * rmN * m.invInertia;
            var me = Math.max(ragBounce, m.bounce);
            var mj = -(1 + me) * mvn / mDenom;

            curVx += mhit.nx * mj * invNode;
            curVy += mhit.ny * mj * invNode;
            nd.oldX = nd.x - curVx * subDt;
            nd.oldY = nd.y - curVy * subDt;

            m.vx -= mhit.nx * mj * m.invMass;
            m.vy -= mhit.ny * mj * m.invMass;
            m.omega -= rmN * mj * m.invInertia;
            syncMovableTrig(m);

            if (m.explosive && mImpact > 175) {
              igniteMovable(m);
            }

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
                  speed: mImpact
                });
              }
            }
          }
        }

        // 3d. vs Detached Bike ("爱车补刀" bike_hit_rider)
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
              var nMass = nd.mass * 5.6;
              var nInv = 1 / nMass;
              var rbN = rbx * bhit.ny - rby * bhit.nx;
              var bDenom = nInv + bike.invMass + rbN * rbN * bike.invInertia;
              var bj = -(1 + Math.max(ragBounce, 0.48)) * bvn / bDenom;

              curVx += bhit.nx * bj * nInv;
              curVy += bhit.ny * bj * nInv;
              nd.oldX = nd.x - curVx * subDt;
              nd.oldY = nd.y - curVy * subDt;

              bike.vx -= bhit.nx * bj * bike.invMass;
              bike.vy -= bhit.ny * bj * bike.invMass;
              bike.omega -= rbN * bj * bike.invInertia;

              if (bImpact >= limits.minHitSpeed) {
                emitRagdollHit(nd, bhit.contactX, bhit.contactY, bImpact, false, 'metal', 'bike', bhit.nx, bhit.ny);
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

        if (nd.x < -140) {
          nd.x = -140;
          if (curVx < 0) nd.oldX = nd.x + curVx * 0.35 * subDt;
        } else if (nd.x > world.bounds.width + 260) {
          nd.x = world.bounds.width + 260;
          if (curVx > 0) nd.oldX = nd.x + curVx * 0.35 * subDt;
        }
        if (nd.y > world.bounds.height + 700) {
          nd.y = world.bounds.height + 700;
          nd.oldY = nd.y;
          nd.oldX = nd.x - curVx * 0.8 * subDt;
        }

        nd.vx = (nd.x - nd.oldX) / subDt;
        nd.vy = (nd.y - nd.oldY) / subDt;
      }

      updateRiderCOM();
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

      var steps = Math.max(1, Math.ceil(clampedDt / CONSTANTS.MAX_SUBSTEP_DT));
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
      return {
        time: world.time,
        seated: world.rider.seated,
        bike: {
          x: world.bike.x,
          y: world.bike.y,
          angle: world.bike.angle,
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
