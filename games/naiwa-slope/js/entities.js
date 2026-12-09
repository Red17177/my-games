/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 坐骑叠乘实体系统与粒子池 (js/entities.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，严禁 ctx.shadowBlur
 * - 全局挂载: window.SlopeEntities
 * - 对接 window.SlopeConfig（做安全判空兜底）
 * - 职责：
 *   1. 程序化森林道具流生成与后方回收：
 *      石头(rock)、倒木(log)、奶蜗牛(snail)、黄色跳台(ramp)、黄色木箱(crate)、
 *      黄色森林木屋(cabin，内/旁偶有彩蛋奶蛙)、沿抛物线排布的金色奶豆串(beans，
 *      吃满整串给一次额外小加速！)
 *   2. 坐骑刷出与叠乘规则：
 *      - 地面刷出奔跑的奶鱼(milk_fish)、长条奶蛙(long_naiwa)、停放/飞驰的奶黄越野车(yellow_atv)
 *      - 高空刷出盘旋的奶蛙始祖鸟(archaeopteryx)
 *      - 碰撞交互：
 *        · 空身撞动物直接骑上
 *        · 骑长条奶蛙时可再驮 1 只奶鱼或始祖鸟
 *        · 骑奶黄越野车时最多再搭 2 只乘客
 *        · 撞石头：火焰加速态直接撞碎加分，否则优先扣除乘客/坐骑保命并弹开碎石
 *   3. 固定对象池粒子（草屑、泥点、木屋/木箱黄木片、金币闪星、加速火焰尾焰、碎石）
 * ============================================================================ */
(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. 常量与数值配置（安全兼容 window.SlopeConfig）
  // --------------------------------------------------------------------------
  var CONST = {
    SPAWN_AHEAD: 1280,
    RECYCLE_BEHIND: 480,
    MAX_PARTICLES: 420,
    MAX_FLOATING_TEXTS: 48,
    MAX_EJECTED_MOUNTS: 16,
    INVULN_DURATION: 1.15,
    PIXELS_PER_METER: 18,
    DEFAULT_BASE_Y: 280,
    DEFAULT_SLOPE: 0.24
  };

  function getPixelsPerMeter() {
    var cfg = global.SlopeConfig;
    if (cfg && cfg.CANVAS && typeof cfg.CANVAS.pixelsPerMeter === 'number' && cfg.CANVAS.pixelsPerMeter > 0) {
      return cfg.CANVAS.pixelsPerMeter;
    }
    return CONST.PIXELS_PER_METER;
  }

  // 标准坐骑 ID 与 SlopeConfig.MOUNTS 严格对齐：
  // 'milk_fish' | 'long_naiwa' | 'yellow_atv' | 'archaeopteryx'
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
      moveSpeed: 175,
      score: 120,
      boostVx: 90
    },
    long_naiwa: {
      id: 'long_naiwa',
      name: '长条奶蛙',
      maxPassengers: 1,
      allowedPassengers: ['milk_fish', 'archaeopteryx'],
      speedMul: 1.24,
      jumpMul: 1.06,
      gravityMul: 0.98,
      canGlide: false,
      canSmashLog: true,
      isAir: false,
      width: 84,
      height: 42,
      radius: 30,
      moveSpeed: 195,
      score: 150,
      boostVx: 115
    },
    yellow_atv: {
      id: 'yellow_atv',
      name: '奶黄越野车',
      maxPassengers: 2,
      allowedPassengers: ['milk_fish', 'long_naiwa', 'archaeopteryx'],
      speedMul: 1.44,
      jumpMul: 1.04,
      gravityMul: 1.08,
      canGlide: false,
      canSmashLog: true,
      isAir: false,
      width: 110,
      height: 62,
      radius: 40,
      moveSpeed: 245,
      score: 180,
      boostVx: 155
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
      radius: 30,
      moveSpeed: 165,
      score: 160,
      boostVx: 110
    }
  };

  // 别名映射，确保外部模块无论传 milk_fish 还是 milkfish / jeep / longfrog 都能无缝工作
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
      name: '石头',
      width: 54,
      height: 44,
      radius: 24,
      smashScore: 90
    },
    log: {
      id: 'log',
      name: '倒木',
      width: 80,
      height: 30,
      radius: 24,
      smashScore: 75
    },
    snail: {
      id: 'snail',
      name: '奶蜗牛',
      width: 48,
      height: 36,
      radius: 22,
      moveSpeed: 34,
      bounceVy: -420,
      score: 60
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
      name: '黄色森林木屋',
      width: 156,
      height: 114,
      radius: 64,
      score: 260,
      boostVx: 170,
      flameAdd: 0.34
    }
  };

  // --------------------------------------------------------------------------
  // 2. 工具函数 & 地形安全适配器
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

  function isFlameActive(player) {
    if (!player) return false;
    return !!(
      player.flameActive ||
      player.isFlame ||
      player.onFire ||
      (typeof player.flameTimer === 'number' && player.flameTimer > 0) ||
      (typeof player.boostTier === 'number' && player.boostTier >= 2) ||
      (typeof player.boostLevel === 'number' && player.boostLevel >= 2) ||
      (typeof player.multiplier === 'number' && player.multiplier >= 6 && player.flameRush)
    );
  }

  // --------------------------------------------------------------------------
  // 3. 坐骑叠乘规则系统 (Mount & Stack API)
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
    return def.allowedPassengers.indexOf(pType) !== -1;
  }

  function getMountStats(player) {
    ensurePlayerMountState(player);
    var mountType = normalizeMountType(player && player.mount);
    var passengers = (player && Array.isArray(player.passengers)) ? player.passengers : [];

    var stats = {
      mount: mountType,
      passengers: passengers.slice(),
      stackCount: (mountType ? 1 : 0) + passengers.length,
      shields: (mountType ? 1 : 0) + passengers.length,
      maxPassengers: mountType && MOUNT_DEFS[mountType] ? MOUNT_DEFS[mountType].maxPassengers : 0,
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
   * 尝试骑乘或叠乘野生坐骑：
   * - 空身撞动物/越野车 -> 直接骑上
   * - 骑长条奶蛙时 -> 可再驮 1 只奶鱼或始祖鸟
   * - 骑奶黄越野车时 -> 最多再搭 2 只乘客（奶鱼/长条奶蛙/始祖鸟）
   * - 低阶坐骑撞高阶坐骑（如骑奶鱼撞长条奶蛙或越野车）-> 高阶升为主坐骑，原坐骑自动转为乘客位
   * - 已满员再撞 -> 触发顺风助推加速加分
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
      return {
        action: 'mount',
        mountType: incoming,
        mount: player.mount,
        passengers: [],
        text: '骑上' + def.name + '!',
        score: def.score,
        boostVx: def.boostVx
      };
    }

    // 2) 当前主坐骑可收纳为乘客（长条奶蛙 1 只奶鱼/始祖鸟；奶黄越野车最多 2 只乘客）
    if (canAcceptPassenger(curMount, incoming, player.passengers)) {
      player.passengers.push(incoming);
      var fullNow = player.passengers.length >= MOUNT_DEFS[curMount].maxPassengers;
      var msg = curMount === 'yellow_atv'
        ? (fullNow ? '越野车满员发车!' : '越野车载客 +' + player.passengers.length + '!')
        : ('长条奶蛙叠乘 ' + def.name + '!');
      return {
        action: 'stack',
        mountType: incoming,
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: msg,
        score: def.score + (fullNow ? 90 : 45),
        boostVx: def.boostVx + (fullNow ? 60 : 30)
      };
    }

    // 3) 骑奶鱼/始祖鸟撞长条奶蛙 -> 升级主坐骑为长条奶蛙，原坐骑变为 1 号乘客
    if (incoming === 'long_naiwa' && (curMount === 'milk_fish' || curMount === 'archaeopteryx')) {
      player.mount = 'long_naiwa';
      player.passengers = [curMount];
      return {
        action: 'upgrade_stack',
        mountType: 'long_naiwa',
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: '长条奶蛙叠乘换驾!',
        score: def.score + 60,
        boostVx: def.boostVx + 45
      };
    }

    // 4) 骑任何非越野车坐骑撞奶黄越野车 -> 越野车做主坐骑，原坐骑和乘客顺位登车（最多 2 客）
    if (incoming === 'yellow_atv' && curMount !== 'yellow_atv') {
      var nextPassengers = [];
      if (MOUNT_DEFS.yellow_atv.allowedPassengers.indexOf(curMount) !== -1) {
        nextPassengers.push(curMount);
      }
      for (var i = 0; i < player.passengers.length && nextPassengers.length < 2; i++) {
        var pt = normalizeMountType(player.passengers[i]);
        if (pt && MOUNT_DEFS.yellow_atv.allowedPassengers.indexOf(pt) !== -1) {
          nextPassengers.push(pt);
        }
      }
      player.mount = 'yellow_atv';
      player.passengers = nextPassengers;
      return {
        action: 'upgrade_stack',
        mountType: 'yellow_atv',
        mount: player.mount,
        passengers: player.passengers.slice(),
        text: nextPassengers.length >= 2 ? '越野车全员登车!' : '换乘奶黄越野车!',
        score: def.score + 80,
        boostVx: def.boostVx + 55
      };
    }

    // 5) 已满员或同类 -> 顺风助推加速
    return {
      action: 'draft_boost',
      mountType: incoming,
      mount: player.mount,
      passengers: player.passengers.slice(),
      text: def.name + ' 顺风助推!',
      score: Math.round(def.score * 0.65),
      boostVx: 90
    };
  }

  /**
   * 撞障碍物时优先扣除乘客，其次扣除主坐骑保命
   */
  function absorbObstacleHit(player, manager, worldX, worldY) {
    ensurePlayerMountState(player);
    var lostType = null;
    var wasPassenger = false;

    if (player.passengers.length > 0) {
      lostType = player.passengers.pop();
      wasPassenger = true;
    } else if (player.mount) {
      lostType = player.mount;
      player.mount = null;
    }

    if (!lostType) {
      return { absorbed: false, lostType: null, wasPassenger: false, remainingStack: 0 };
    }

    player.invulnTimer = Math.max(player.invulnTimer || 0, CONST.INVULN_DURATION);

    if (manager && typeof manager.spawnEjectedMount === 'function') {
      manager.spawnEjectedMount(lostType, worldX, worldY);
    }

    var remaining = (player.mount ? 1 : 0) + player.passengers.length;
    var lostDef = MOUNT_DEFS[lostType];
    return {
      absorbed: true,
      lostType: lostType,
      wasPassenger: wasPassenger,
      remainingStack: remaining,
      text: wasPassenger
        ? ((lostDef ? lostDef.name : '伙伴') + '护驾!')
        : ((lostDef ? lostDef.name : '坐骑') + '挡灾保命!')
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
        kind: 'grass', // 'grass' | 'mud' | 'wood' | 'sparkle' | 'flame' | 'rock'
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

  ParticlePool.prototype.emitGrassSpray = function (x, y, count, biomeIndex) {
    var palette = biomeIndex === 1
      ? ['#f4a825', '#e57c23', '#ffd166', '#c26f27']
      : (biomeIndex === 2
        ? ['#b8834d', '#9c6e46', '#d9a45b', '#734932']
        : ['#5bc25b', '#78c264', '#3da148', '#b9e882']);
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      this.spawn({
        kind: 'grass',
        x: x + randRange(-14, 14),
        y: y + randRange(-5, 4),
        vx: randRange(-175, -25),
        vy: randRange(-215, -55),
        size: randRange(6, 12),
        sizeEnd: 3,
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-11, 11),
        maxLife: randRange(0.32, 0.65),
        gravity: 560,
        drag: 0.97,
        color: pick(palette),
        color2: '#f4ffca'
      });
    }
  };

  ParticlePool.prototype.emitMudSplash = function (x, y, count, vxBias) {
    var palette = ['#6d4428', '#52301a', '#8c5a36', '#422512'];
    var n = count || 8;
    var bias = vxBias || 0;
    for (var i = 0; i < n; i++) {
      this.spawn({
        kind: 'mud',
        x: x + randRange(-18, 18),
        y: y + randRange(-10, 8),
        vx: bias + randRange(-120, 140),
        vy: randRange(-275, -70),
        size: randRange(5, 13),
        sizeEnd: 2.5,
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-7, 7),
        maxLife: randRange(0.38, 0.78),
        gravity: 680,
        drag: 0.98,
        color: pick(palette),
        color2: '#a6744c'
      });
    }
  };

  ParticlePool.prototype.emitWoodShatter = function (x, y, count, isCabin) {
    var palette = ['#ffd43b', '#f4c542', '#ffe680', '#d98a1c', '#b85c28'];
    var n = count || (isCabin ? 26 : 12);
    var spread = isCabin ? 46 : 18;
    for (var i = 0; i < n; i++) {
      this.spawn({
        kind: 'wood',
        x: x + randRange(-spread, spread),
        y: y + randRange(-spread, spread * 0.5),
        vx: randRange(-110, 340),
        vy: randRange(isCabin ? -430 : -320, -90),
        size: randRange(isCabin ? 12 : 8, isCabin ? 24 : 15),
        sizeEnd: isCabin ? 10 : 6,
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-14, 14),
        maxLife: randRange(0.55, 1.05),
        gravity: 640,
        drag: 0.985,
        color: pick(palette),
        color2: '#fff3bf'
      });
    }
  };

  ParticlePool.prototype.emitCoinSparkle = function (x, y, count, isArcComplete) {
    var palette = isArcComplete
      ? ['#fff9db', '#ffe066', '#ff922b', '#ffffff']
      : ['#fff9db', '#ffd43b', '#fcc419', '#ffffff'];
    var n = count || (isArcComplete ? 20 : 8);
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + randRange(-0.25, 0.25);
      var spd = isArcComplete ? randRange(110, 290) : randRange(55, 165);
      this.spawn({
        kind: 'sparkle',
        x: x + randRange(-6, 6),
        y: y + randRange(-6, 6),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isArcComplete ? 60 : 25),
        size: randRange(isArcComplete ? 9 : 6, isArcComplete ? 16 : 11),
        sizeEnd: 1,
        rot: randRange(0, Math.PI),
        vrot: randRange(-6, 6),
        maxLife: randRange(0.28, isArcComplete ? 0.65 : 0.45),
        gravity: 110,
        drag: 0.93,
        color: pick(palette),
        color2: '#ffffff'
      });
    }
  };

  ParticlePool.prototype.emitFlameTrail = function (x, y, vx, vy, count) {
    var palette = ['#ff5a1f', '#ff922b', '#ffd43b', '#fff3bf'];
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      this.spawn({
        kind: 'flame',
        x: x + randRange(-12, 6),
        y: y + randRange(-10, 10),
        vx: (vx || -120) * 0.22 + randRange(-95, -20),
        vy: (vy || 0) * 0.12 + randRange(-65, 35),
        size: randRange(10, 20),
        sizeEnd: 2,
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-5, 5),
        maxLife: randRange(0.18, 0.36),
        gravity: -110,
        drag: 0.95,
        color: pick(palette),
        color2: '#fff9db'
      });
    }
  };

  ParticlePool.prototype.emitRockShatter = function (x, y, count) {
    var palette = ['#868e96', '#adb5bd', '#5c646c', '#ced4da', '#6e6259'];
    var n = count || 14;
    for (var i = 0; i < n; i++) {
      this.spawn({
        kind: 'rock',
        x: x + randRange(-16, 16),
        y: y + randRange(-16, 8),
        vx: randRange(-90, 320),
        vy: randRange(-380, -100),
        size: randRange(7, 15),
        sizeEnd: 4,
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-13, 13),
        maxLife: randRange(0.45, 0.88),
        gravity: 720,
        drag: 0.985,
        color: pick(palette),
        color2: '#e9ecef'
      });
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
    this.beans = [];
    this.ejectedMounts = [];
    this.easterFrogs = [];
    this.floatingTexts = [];
    this.particles = new ParticlePool(opts.maxParticles || CONST.MAX_PARTICLES);

    this._arcTracker = {};
    this._nextId = 1;
    this._nextArcId = 1;
    this._propCursorX = 520;
    this._mountCursorX = 620;
    this._airMountCursorX = 980;
    this._cabinCursorX = 960;
    this._beanCursorX = 480;
    this._particleAccum = 0;
    this._mudParticleAccum = 0;
  }

  EntityManager.prototype.reset = function (startX) {
    var sx = typeof startX === 'number' ? startX : 0;
    this.props.length = 0;
    this.mounts.length = 0;
    this.beans.length = 0;
    this.ejectedMounts.length = 0;
    this.easterFrogs.length = 0;
    this.floatingTexts.length = 0;
    this.particles.reset();
    this._arcTracker = {};
    this._nextId = 1;
    this._nextArcId = 1;

    this._propCursorX = sx + 540;
    this._mountCursorX = sx + 640;
    this._airMountCursorX = sx + 1020;
    this._cabinCursorX = sx + 960;
    this._beanCursorX = sx + 460;
    this._particleAccum = 0;
    this._mudParticleAccum = 0;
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
      vx: randRange(-140, -55),
      vy: randRange(-320, -210),
      rot: 0,
      vrot: randRange(-8, -4),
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
      hatStyle: randInt(0, 2), // 0: 荷叶帽 1: 墨镜 2: 小皇冠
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
    var lift = typeof baseLift === 'number' ? baseLift : 36;
    var height = typeof arcHeight === 'number' ? arcHeight : 115;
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

  // --- 内部流式生成器 ---
  EntityManager.prototype._hasNearbyProp = function (x, minDist) {
    for (var i = this.props.length - 1; i >= 0; i--) {
      if (Math.abs(this.props[i].x - x) < minDist) return true;
    }
    return false;
  };

  EntityManager.prototype._spawnNextCabin = function (terrain, difficulty) {
    var x = this._cabinCursorX;
    var g = sampleTerrain(terrain, x);
    var hasEasterFrog = Math.random() < 0.5;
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
      smashed: false,
      smashTime: 0,
      hasEasterFrog: hasEasterFrog,
      easterFrogReleased: false,
      frogSide: frogSide,
      phase: randRange(0, Math.PI * 2)
    };
    this.props.push(cabin);

    // 木屋旁偶尔停放一辆奶黄越野车或挂一串奶豆
    if (Math.random() < 0.34) {
      var jx = x + 155;
      var jg = sampleTerrain(terrain, jx);
      this.mounts.push({
        id: this._nextId++,
        type: 'yellow_atv',
        mode: 'parked',
        x: jx,
        y: jg.y,
        angle: jg.angle,
        vx: 0,
        vy: 0,
        radius: MOUNT_DEFS.yellow_atv.radius,
        width: MOUNT_DEFS.yellow_atv.width,
        height: MOUNT_DEFS.yellow_atv.height,
        collected: false,
        phase: randRange(0, Math.PI * 2)
      });
    } else if (Math.random() < 0.48) {
      this.spawnBeanArc(terrain, x + 115, 6, 240, 90, 34);
    }

    var gap = randRange(960, 1520) - difficulty * 110;
    this._cabinCursorX = x + Math.max(780, gap);
  };

  EntityManager.prototype._spawnNextProp = function (terrain, difficulty) {
    var x = this._propCursorX;
    if (this._hasNearbyProp(x, 155)) {
      this._propCursorX += 175;
      return;
    }

    var g = sampleTerrain(terrain, x);
    var r = Math.random();
    var propType = 'rock';
    if (r < 0.27 + difficulty * 0.08) propType = 'rock';
    else if (r < 0.44 + difficulty * 0.04) propType = 'log';
    else if (r < 0.58) propType = 'snail';
    else if (r < 0.77) propType = 'ramp';
    else propType = 'crate';

    var def = PROP_DEFS[propType];
    var scale = propType === 'rock' ? randRange(0.84, 1.24) : 1.0;

    var prop = {
      id: this._nextId++,
      type: propType,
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
      vx: propType === 'snail' ? def.moveSpeed : 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      phase: randRange(0, Math.PI * 2),
      variant: randInt(0, 2)
    };
    this.props.push(prop);

    // 黄色木箱有概率连放 2 个
    if (propType === 'crate' && Math.random() < 0.42) {
      var cx2 = x + 48;
      var cg2 = sampleTerrain(terrain, cx2);
      this.props.push({
        id: this._nextId++,
        type: 'crate',
        x: cx2,
        y: cg2.y,
        angle: cg2.angle,
        width: def.width,
        height: def.height,
        radius: def.radius,
        scale: 1,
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
    }

    // 黄色跳台前方自动挂一串高抛物线金色奶豆串，并有机会刷新高空始祖鸟
    if (propType === 'ramp') {
      this.spawnBeanArc(terrain, x + 78, randInt(6, 9), randRange(290, 390), randRange(135, 195), 52);
      if (Math.random() < 0.42) {
        var ax = x + randRange(250, 420);
        var ag = sampleTerrain(terrain, ax);
        var alt = randRange(185, 265);
        this.mounts.push({
          id: this._nextId++,
          type: 'archaeopteryx',
          mode: 'soaring',
          x: ax,
          y: ag.y - alt,
          baseAltitude: alt,
          angle: 0,
          vx: MOUNT_DEFS.archaeopteryx.moveSpeed,
          vy: 0,
          radius: MOUNT_DEFS.archaeopteryx.radius,
          width: MOUNT_DEFS.archaeopteryx.width,
          height: MOUNT_DEFS.archaeopteryx.height,
          collected: false,
          phase: randRange(0, Math.PI * 2)
        });
      }
    } else if ((propType === 'rock' || propType === 'log') && Math.random() < 0.35) {
      this.spawnBeanArc(terrain, x - 95, 5, 190, 95, 42);
    }

    var spacing = randRange(240, 410) - difficulty * 45;
    this._propCursorX = x + Math.max(190, spacing);
  };

  EntityManager.prototype._spawnNextGroundMount = function (terrain, difficulty) {
    var x = this._mountCursorX;
    var g = sampleTerrain(terrain, x);
    var r = Math.random();
    var mType = 'milk_fish';
    var mode = 'running';

    if (r < 0.44) {
      mType = 'milk_fish';
      mode = 'running';
    } else if (r < 0.78) {
      mType = 'long_naiwa';
      mode = 'running';
    } else {
      mType = 'yellow_atv';
      mode = Math.random() < 0.55 ? 'cruising' : 'parked';
    }

    var def = MOUNT_DEFS[mType];
    this.mounts.push({
      id: this._nextId++,
      type: mType,
      mode: mode,
      x: x,
      y: g.y,
      angle: g.angle,
      vx: mode === 'parked' ? 0 : def.moveSpeed * randRange(0.88, 1.12),
      vy: 0,
      radius: def.radius,
      width: def.width,
      height: def.height,
      collected: false,
      phase: randRange(0, Math.PI * 2)
    });

    var gap = randRange(520, 860) + difficulty * 60;
    this._mountCursorX = x + gap;
  };

  EntityManager.prototype._spawnNextAirMount = function (terrain) {
    var x = this._airMountCursorX;
    var g = sampleTerrain(terrain, x);
    var alt = randRange(180, 300);
    var def = MOUNT_DEFS.archaeopteryx;
    this.mounts.push({
      id: this._nextId++,
      type: 'archaeopteryx',
      mode: 'soaring',
      x: x,
      y: g.y - alt,
      baseAltitude: alt,
      angle: 0,
      vx: def.moveSpeed * randRange(0.85, 1.15),
      vy: 0,
      radius: def.radius,
      width: def.width,
      height: def.height,
      collected: false,
      phase: randRange(0, Math.PI * 2)
    });
    this._airMountCursorX = x + randRange(920, 1480);
  };

  EntityManager.prototype._spawnNextBeanArc = function (terrain) {
    var x = this._beanCursorX;
    var count = randInt(5, 8);
    var span = count * randRange(38, 48);
    var height = randRange(72, 130);
    var lift = randRange(30, 52);
    this.spawnBeanArc(terrain, x, count, span, height, lift);
    this._beanCursorX = x + span + randRange(420, 740);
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
    var mudslideX = typeof context.mudslideX === 'number' ? context.mudslideX : null;
    var onEvent = context.onEvent || null;
    var ppm = getPixelsPerMeter();
    var distanceM = typeof context.distanceM === 'number'
      ? context.distanceM
      : (typeof context.distance === 'number'
        ? context.distance
        : (player ? Math.max(0, player.x / ppm) : 0));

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
      if (player.invulnTimer > 0) {
        player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      }
    }

    // 1) 流式生成前方实体
    while (this._cabinCursorX < spawnLimitX) {
      this._spawnNextCabin(terrain, difficulty);
    }
    while (this._propCursorX < spawnLimitX) {
      this._spawnNextProp(terrain, difficulty);
    }
    while (this._mountCursorX < spawnLimitX) {
      this._spawnNextGroundMount(terrain, difficulty);
    }
    while (this._airMountCursorX < spawnLimitX) {
      this._spawnNextAirMount(terrain);
    }
    while (this._beanCursorX < spawnLimitX) {
      this._spawnNextBeanArc(terrain);
    }

    // 2) 更新道具状态与回收
    for (var i = this.props.length - 1; i >= 0; i--) {
      var prop = this.props[i];
      prop.phase += dt * 4.5;
      if (prop.smashed) {
        prop.smashTime += dt;
        if (prop.type === 'rock' || prop.type === 'log' || prop.type === 'snail') {
          prop.x += prop.vx * dt;
          prop.y += prop.vy * dt;
          prop.vy += 880 * dt;
          prop.rot += prop.vrot * dt;
        }
        if (prop.smashTime > 1.35 && prop.type !== 'cabin') {
          this.props.splice(i, 1);
          continue;
        }
      } else if (prop.type === 'snail') {
        prop.x += prop.vx * dt;
        var sg = sampleTerrain(terrain, prop.x);
        prop.y = sg.y;
        prop.angle = sg.angle;
      }

      if (prop.x < recycleLeftX) {
        this.props.splice(i, 1);
      }
    }

    // 3) 更新野生坐骑运动与回收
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
        mt.y = ag.y - mt.baseAltitude + Math.sin(mt.phase * 0.55) * 34;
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

    // 4) 更新金色奶豆动画与回收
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
      bean.y = bean.baseY + Math.sin(bean.phase) * 5.5;
    }

    // 5) 更新被弹出的护驾坐骑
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

    // 6) 更新彩蛋奶蛙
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

    // 7) 玩家碰撞检测与交互
    if (player && !player.dead && !player.sleeping) {
      this._resolvePlayerCollisions(player, terrain, biomeIndex, events, onEvent);
      this._emitPlayerAmbientParticles(dt, player, terrain, biomeIndex);
    }

    // 8) 泥石流持续飞溅泥点
    if (mudslideX !== null) {
      this._mudParticleAccum += dt * 28;
      while (this._mudParticleAccum >= 1) {
        this._mudParticleAccum -= 1;
        var mx = mudslideX + randRange(-24, 24);
        var mg2 = sampleTerrain(terrain, mx);
        this.particles.emitMudSplash(mx, mg2.y - randRange(8, 70), 1, randRange(40, 140));
      }
    }

    // 9) 更新浮字与粒子池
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
    var pRadius = player.radius || (player.mount === 'yellow_atv' ? 36 : 26);
    var pCenterY = py - pRadius * 0.72;
    var flame = isFlameActive(player);
    var stats = getMountStats(player);

    // --- A. 金色奶豆串拾取（吃满整串给一次额外小加速！） ---
    var magnetRadius = flame ? pRadius + 40 : pRadius + 22;
    for (var b = 0; b < this.beans.length; b++) {
      var bean = this.beans[b];
      if (bean.collected) continue;
      var dbx = px - bean.x;
      var dby = pCenterY - bean.y;
      var hitR = magnetRadius + bean.radius;
      if (dbx * dbx + dby * dby <= hitR * hitR) {
        bean.collected = true;
        this.particles.emitCoinSparkle(bean.x, bean.y, 7, false);
        this._emitEvent(events, onEvent, {
          type: 'bean',
          x: bean.x,
          y: bean.y,
          score: 25,
          coins: 1,
          flameAdd: 0.04,
          arcId: bean.arcId
        });

        var tracker = this._arcTracker[bean.arcId];
        if (tracker && !tracker.completed) {
          tracker.collected++;
          if (tracker.collected >= tracker.total) {
            tracker.completed = true;
            this.particles.emitCoinSparkle(bean.x, bean.y, 22, true);
            this.particles.emitFlameTrail(px - 10, py - 14, -(player.vx || 400), 0, 10);
            this._applySafeVelocityBoost(player, 165, null);
            this.addFloatingText('整串奶豆全吃! 小加速!', bean.x, bean.y - 34, {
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
              score: 140,
              boostVx: 165,
              miniBoostSec: 1.35,
              flameAdd: 0.35
            });
          }
        }
      }
    }

    // --- B. 野生坐骑碰撞与叠乘 ---
    for (var m = 0; m < this.mounts.length; m++) {
      var mt = this.mounts[m];
      if (mt.collected) continue;
      var mCenterY = mt.type === 'archaeopteryx' ? mt.y : (mt.y - mt.height * 0.45);
      var dmx = px - mt.x;
      var dmy = pCenterY - mCenterY;
      var mHitR = pRadius + mt.radius + 8;
      if (dmx * dmx + dmy * dmy <= mHitR * mHitR) {
        mt.collected = true;
        var res = tryMountOrStack(player, mt.type);
        this.particles.emitCoinSparkle(mt.x, mCenterY, 12, false);
        if (mt.type !== 'archaeopteryx') {
          this.particles.emitGrassSpray(mt.x, mt.y, 8, biomeIndex);
        }
        this._applySafeVelocityBoost(player, res.boostVx || 85, mt.type === 'archaeopteryx' ? -180 : null);
        this.addFloatingText(res.text || '叠乘成功!', mt.x, mCenterY - 38, {
          color: res.action === 'stack' || res.action === 'upgrade_stack' ? '#74f2ce' : '#ffe066',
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
          boostVx: res.boostVx || 85
        });
      }
    }

    // --- C. 森林道具与障碍物交互 ---
    for (var i = 0; i < this.props.length; i++) {
      var prop = this.props[i];
      if (prop.smashed) continue;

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

      // 2) 黄色森林木屋（直接撞碎喷黄木片 + 彩蛋奶蛙）
      if (prop.type === 'cabin') {
        if (Math.abs(dx) < prop.width * 0.46 + pRadius * 0.5 && Math.abs(dy) < prop.height * 0.54 + pRadius * 0.5) {
          prop.smashed = true;
          this.particles.emitWoodShatter(prop.x, propCenterY, 28, true);
          this.particles.emitCoinSparkle(prop.x, propCenterY - 12, 12, false);
          this._applySafeVelocityBoost(player, PROP_DEFS.cabin.boostVx, -120);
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
            flameAdd: PROP_DEFS.cabin.flameAdd,
            hasEasterFrog: bonusEgg,
            shake: 10
          });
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

      // 4) 奶蜗牛
      if (prop.type === 'snail') {
        var sHitR = pRadius + prop.radius;
        if (dx * dx + dy * dy <= sHitR * sHitR) {
          prop.smashed = true;
          prop.vx = (player.vx || 320) * 0.65 + 160;
          prop.vy = -300;
          prop.vrot = 11;
          this.particles.emitCoinSparkle(prop.x, propCenterY, 9, false);
          this._applySafeVelocityBoost(player, 75, PROP_DEFS.snail.bounceVy);
          this.addFloatingText('奶蜗牛弹跳! +' + PROP_DEFS.snail.score, prop.x, propCenterY - 34, {
            color: '#b2f2bb',
            strokeColor: '#1b4332',
            scale: 1.08,
            isTrick: true
          });
          this._emitEvent(events, onEvent, {
            type: 'snailBounce',
            x: prop.x,
            y: propCenterY,
            bounceVy: PROP_DEFS.snail.bounceVy,
            score: PROP_DEFS.snail.score
          });
        }
        continue;
      }

      // 5) 石头 & 倒木（撞石头：火焰态直接撞碎加分，否则优先扣除乘客/坐骑保命并弹开碎石）
      if (prop.type === 'rock' || prop.type === 'log') {
        var oHitR = pRadius * 0.85 + prop.radius * 0.85;
        if (dx * dx + dy * dy <= oHitR * oHitR) {
          var canSmashDirectly = flame || (prop.type === 'log' && stats.canSmashLog);

          if (canSmashDirectly) {
            prop.smashed = true;
            prop.vx = (player.vx || 420) * 0.8 + 220;
            prop.vy = -340;
            prop.vrot = 12;
            if (prop.type === 'rock') {
              this.particles.emitRockShatter(prop.x, propCenterY, 18);
            } else {
              this.particles.emitWoodShatter(prop.x, propCenterY, 14, false);
            }
            var smashScore = PROP_DEFS[prop.type].smashScore;
            this.addFloatingText(flame ? ('火焰碎石! +' + smashScore) : ('碾碎倒木! +' + smashScore), prop.x, propCenterY - 36, {
              color: flame ? '#ff922b' : '#ffe066',
              strokeColor: '#4a1800',
              scale: 1.15,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: prop.type === 'rock' ? 'rockSmash' : 'logSmash',
              x: prop.x,
              y: propCenterY,
              score: smashScore,
              shake: 7
            });
            continue;
          }

          if (player.invulnTimer > 0) {
            prop.smashed = true;
            prop.vx = (player.vx || 320) * 0.6 + 180;
            prop.vy = -280;
            prop.vrot = 9;
            this.particles.emitRockShatter(prop.x, propCenterY, 10);
            continue;
          }

          // 优先扣除乘客/坐骑保命并弹开碎石
          var absorb = absorbObstacleHit(player, this, px, py);
          if (absorb.absorbed) {
            prop.smashed = true;
            prop.vx = (player.vx || 340) * 0.75 + 210;
            prop.vy = -330;
            prop.vrot = 13;
            if (prop.type === 'rock') {
              this.particles.emitRockShatter(prop.x, propCenterY, 16);
            } else {
              this.particles.emitWoodShatter(prop.x, propCenterY, 12, false);
            }
            this._applySafeVelocityBoost(player, 25, -240);
            this.addFloatingText(absorb.text, px, py - 58, {
              color: '#ffec99',
              strokeColor: '#7a2000',
              scale: 1.18,
              isTrick: true
            });
            this._emitEvent(events, onEvent, {
              type: 'mountAbsorb',
              obstacleType: prop.type,
              lostType: absorb.lostType,
              wasPassenger: absorb.wasPassenger,
              remainingStack: absorb.remainingStack,
              x: prop.x,
              y: propCenterY,
              bounceVy: -240,
              shake: 9
            });
          } else {
            // 徒步撞石：摔倒减速并弹开碎石
            prop.smashed = true;
            prop.vx = 140;
            prop.vy = -210;
            prop.vrot = 8;
            player.invulnTimer = 0.85;
            this.particles.emitMudSplash(px, py, 12, -40);
            this.particles.emitRockShatter(prop.x, propCenterY, 10);
            if (this.autoApplyPhysics && typeof player.vx === 'number') {
              player.vx *= 0.42;
            }
            this.addFloatingText('哎呀! 绊倒了!', px, py - 48, {
              color: '#ffa8a8',
              strokeColor: '#5c0000',
              scale: 1.1
            });
            this._emitEvent(events, onEvent, {
              type: 'obstacleTumble',
              obstacleType: prop.type,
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
    normalizeMountType: normalizeMountType,
    ensurePlayerMountState: ensurePlayerMountState,
    canAcceptPassenger: canAcceptPassenger,
    getMountStats: getMountStats,
    tryMountOrStack: tryMountOrStack,
    absorbObstacleHit: absorbObstacleHit,
    isFlameActive: isFlameActive
  };
})(typeof window !== 'undefined' ? window : globalThis);
