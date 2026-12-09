(function (global) {
  'use strict';

  // =========================================================================
  // 2.5D 敌人 / 小 Boss / 3 大关底 Boss 全 AI 系统 (window.QuestEnemies)
  // - 2.5D 左右纵深分批包抄站位 AI + 软分离防重叠 + 攻击令牌控制节奏
  // - 受击硬直、击飞浮空弹地、霸体 Boss 预警红框/红圈/射线
  // - 6 种特色小怪 + 3 组小 Boss + 3 大关底 Boss（含宇航员奶蛙半血二阶段）
  // =========================================================================

  var _enemyUid = 1000;
  function nextUid() {
    _enemyUid += 1;
    return _enemyUid;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function getCfg() {
    return global.QuestConfig || {};
  }

  function getGravity() {
    var cfg = getCfg();
    if (typeof cfg.GRAVITY === 'number') return cfg.GRAVITY;
    if (global.QuestCombat && global.QuestCombat.DEFAULTS) return global.QuestCombat.DEFAULTS.GRAVITY;
    return 1680;
  }

  function getLaneBounds(state) {
    var cfg = getCfg();
    var minY = (state && typeof state.laneMinY === 'number')
      ? state.laneMinY
      : (typeof cfg.LANE_MIN_Y === 'number' ? cfg.LANE_MIN_Y : 276);
    var maxY = (state && typeof state.laneMaxY === 'number')
      ? state.laneMaxY
      : (typeof cfg.LANE_MAX_Y === 'number' ? cfg.LANE_MAX_Y : 498);
    return { minY: minY, maxY: maxY };
  }

  function callAudio(methodNames, args) {
    var aud = global.QuestAudio;
    if (!aud) return;
    var list = Array.isArray(methodNames) ? methodNames : [methodNames];
    for (var i = 0; i < list.length; i++) {
      var fn = aud[list[i]];
      if (typeof fn === 'function') {
        try {
          fn.apply(aud, args || []);
        } catch (e) {}
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 全敌人模板库（支持多别名解析，兼容并行编写的 stages.js / sprites.js）
  // -------------------------------------------------------------------------
  var PRESETS = {
    // === 6 种特色小怪 ===
    banana_naiwa: {
      id: 'banana_naiwa',
      spriteId: 'banana_naiwa',
      name: '香蕉奶蛙',
      role: 'mob',
      hp: 86,
      atk: 12,
      speed: 132,
      depthSpeed: 96,
      size: 56,
      radius: 24,
      height: 66,
      score: 120,
      knockResist: 0,
      ai: 'banana_slide'
    },
    cheese_naiwa: {
      id: 'cheese_naiwa',
      spriteId: 'cheese_naiwa',
      name: '奶酪奶蛙',
      role: 'mob',
      hp: 128,
      atk: 15,
      speed: 96,
      depthSpeed: 76,
      size: 64,
      radius: 28,
      height: 70,
      score: 150,
      knockResist: 0.35,
      frontDmgMult: 0.45,
      ai: 'cheese_guard'
    },
    cactus_naiwa: {
      id: 'cactus_naiwa',
      spriteId: 'cactus_naiwa',
      name: '仙人掌奶蛙',
      role: 'mob',
      hp: 102,
      atk: 13,
      speed: 104,
      depthSpeed: 84,
      size: 58,
      radius: 25,
      height: 68,
      score: 145,
      knockResist: 0.15,
      thornDmg: 6,
      ai: 'cactus_spit'
    },
    sushi_naiwa: {
      id: 'sushi_naiwa',
      spriteId: 'sushi_naiwa',
      name: '寿司奶蛙',
      role: 'mob',
      hp: 82,
      atk: 15,
      speed: 152,
      depthSpeed: 112,
      size: 54,
      radius: 23,
      height: 62,
      score: 140,
      knockResist: 0,
      ai: 'sushi_dash'
    },
    donut_naiwa: {
      id: 'donut_naiwa',
      spriteId: 'donut_naiwa',
      name: '甜甜圈奶蛙',
      role: 'mob',
      hp: 112,
      atk: 16,
      speed: 118,
      depthSpeed: 90,
      size: 62,
      radius: 27,
      height: 66,
      score: 155,
      knockResist: 0.25,
      ai: 'donut_roll'
    },
    rage_naiwa: {
      id: 'rage_naiwa',
      spriteId: 'rage_naiwa',
      name: '暴走怒目奶蛙',
      role: 'mob',
      hp: 118,
      atk: 17,
      speed: 168,
      depthSpeed: 126,
      size: 60,
      radius: 26,
      height: 68,
      score: 175,
      knockResist: 0.20,
      aggroPriority: true,
      ai: 'rage_chase'
    },

    // === 3 组小 Boss（4 个独立单位）===
    fried_egg_boss: {
      id: 'fried_egg_boss',
      spriteId: 'fried_egg_boss',
      name: '荷包蛋奶蛙',
      role: 'miniboss',
      isMiniBoss: true,
      hp: 520,
      atk: 19,
      speed: 122,
      depthSpeed: 92,
      size: 92,
      radius: 38,
      height: 92,
      bars: 2,
      score: 480,
      knockResist: 0.65,
      ai: 'miniboss_egg'
    },
    croissant_boss: {
      id: 'croissant_boss',
      spriteId: 'croissant_boss',
      name: '旋风牛角包奶蛙',
      role: 'miniboss',
      isMiniBoss: true,
      hp: 460,
      atk: 20,
      speed: 136,
      depthSpeed: 100,
      size: 88,
      radius: 36,
      height: 88,
      bars: 2,
      score: 460,
      knockResist: 0.60,
      ai: 'miniboss_croissant'
    },
    ice_cream_boss: {
      id: 'ice_cream_boss',
      spriteId: 'ice_cream_boss',
      name: '极寒冰淇淋奶蛙',
      role: 'miniboss',
      isMiniBoss: true,
      hp: 440,
      atk: 18,
      speed: 114,
      depthSpeed: 94,
      size: 86,
      radius: 35,
      height: 90,
      bars: 2,
      score: 460,
      knockResist: 0.60,
      ai: 'miniboss_icecream'
    },
    popcorn_boss: {
      id: 'popcorn_boss',
      spriteId: 'popcorn_boss',
      name: '爆米花轰炸蛙',
      role: 'miniboss',
      isMiniBoss: true,
      hp: 620,
      atk: 22,
      speed: 112,
      depthSpeed: 88,
      size: 96,
      radius: 40,
      height: 98,
      bars: 2,
      score: 560,
      knockResist: 0.70,
      ai: 'miniboss_popcorn'
    },

    // === 3 大关底 Boss ===
    burger_boss: {
      id: 'burger_boss',
      spriteId: 'burger_boss',
      name: '汉堡奶蛙王',
      role: 'boss',
      isBoss: true,
      hp: 1350,
      atk: 24,
      speed: 116,
      depthSpeed: 88,
      size: 126,
      radius: 50,
      height: 118,
      bars: 3,
      score: 1600,
      knockResist: 0.9,
      accent: '#FFB300',
      ai: 'boss_burger'
    },
    boba_boss: {
      id: 'boba_boss',
      spriteId: 'boba_boss',
      name: '珍珠奶茶大王',
      role: 'boss',
      isBoss: true,
      hp: 1850,
      atk: 27,
      speed: 122,
      depthSpeed: 96,
      size: 128,
      radius: 50,
      height: 126,
      bars: 4,
      score: 2200,
      knockResist: 0.92,
      accent: '#D4A373',
      ai: 'boss_boba'
    },
    astronaut_boss: {
      id: 'astronaut_boss',
      spriteId: 'astronaut_boss',
      name: '宇航员奶蛙',
      role: 'boss',
      isBoss: true,
      hp: 2450,
      atk: 30,
      speed: 132,
      depthSpeed: 106,
      size: 130,
      radius: 50,
      height: 128,
      bars: 5,
      score: 3200,
      knockResist: 0.95,
      hoverBaseZ: 22,
      accent: '#B388FF',
      ai: 'boss_astronaut'
    }
  };

  var ALIASES = {
    banana: 'banana_naiwa',
    mob_banana: 'banana_naiwa',
    cheese: 'cheese_naiwa',
    mob_cheese: 'cheese_naiwa',
    cactus: 'cactus_naiwa',
    mob_cactus: 'cactus_naiwa',
    sushi: 'sushi_naiwa',
    mob_sushi: 'sushi_naiwa',
    donut: 'donut_naiwa',
    mob_donut: 'donut_naiwa',
    donut_roller: 'donut_naiwa',
    rage: 'rage_naiwa',
    angry_naiwa: 'rage_naiwa',
    berserk_naiwa: 'rage_naiwa',
    mob_rage: 'rage_naiwa',

    egg_boss: 'fried_egg_boss',
    fried_egg: 'fried_egg_boss',
    egg_naiwa: 'fried_egg_boss',
    miniboss_egg: 'fried_egg_boss',
    croissant_mini: 'croissant_boss',
    miniboss_croissant: 'croissant_boss',
    croissant_naiwa: 'croissant_boss',
    ice_cream_mini: 'ice_cream_boss',
    icecream_boss: 'ice_cream_boss',
    ice_cream_naiwa: 'ice_cream_boss',
    miniboss_icecream: 'ice_cream_boss',
    popcorn_mini: 'popcorn_boss',
    popcorn_naiwa: 'popcorn_boss',
    miniboss_popcorn: 'popcorn_boss',

    burger_king: 'burger_boss',
    hamburger_boss: 'burger_boss',
    boss_burger: 'burger_boss',
    boss_1: 'burger_boss',
    boba_king: 'boba_boss',
    milktea_boss: 'boba_boss',
    naicha_boss: 'boba_boss',
    boss_boba: 'boba_boss',
    boss_2: 'boba_boss',
    astro_boss: 'astronaut_boss',
    space_boss: 'astronaut_boss',
    astronaut_naiwa: 'astronaut_boss',
    boss_astronaut: 'astronaut_boss',
    boss_3: 'astronaut_boss'
  };

  function resolveEnemyType(typeId) {
    if (!typeId) return 'banana_naiwa';
    if (PRESETS[typeId]) return typeId;
    if (ALIASES[typeId]) return ALIASES[typeId];
    return 'banana_naiwa';
  }

  function createEnemy(typeId, opts) {
    var id = resolveEnemyType(typeId);
    var p = PRESETS[id];
    var o = opts || {};
    var stageScale = 1 + (o.stageIndex || 0) * 0.16;
    var hpMult = typeof o.hpMult === 'number' ? o.hpMult : (p.isBoss ? (1 + (o.stageIndex || 0) * 0.05) : stageScale);
    var atkMult = typeof o.atkMult === 'number' ? o.atkMult : (1 + (o.stageIndex || 0) * 0.10);
    var bounds = getLaneBounds();

    var maxHp = Math.round((typeof o.hp === 'number' ? o.hp : p.hp) * hpMult);
    var atk = Math.round((typeof o.atk === 'number' ? o.atk : p.atk) * atkMult);

    return {
      uid: nextUid(),
      id: p.id,
      spriteId: p.spriteId,
      name: o.name || p.name,
      role: p.role,
      ai: p.ai,
      isBoss: !!p.isBoss,
      isMiniBoss: !!p.isMiniBoss,
      accent: p.accent || '#FFE066',
      bars: p.bars || 1,
      score: p.score || 120,

      // 2.5D 坐标
      x: typeof o.x === 'number' ? o.x : 780,
      y: clamp(typeof o.y === 'number' ? o.y : 385, bounds.minY, bounds.maxY),
      z: p.hoverBaseZ || 0,
      hoverBaseZ: p.hoverBaseZ || 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: typeof o.facing === 'number' ? o.facing : -1,

      size: p.size,
      radius: p.radius,
      depthRadius: p.isBoss ? 18 : 11,
      height: p.height,
      hp: maxHp,
      maxHp: maxHp,
      atk: atk,
      speed: p.speed,
      depthSpeed: p.depthSpeed,
      knockResist: p.knockResist || 0,
      frontDmgMult: typeof p.frontDmgMult === 'number' ? p.frontDmgMult : 1,
      thornDmg: p.thornDmg || 0,
      thornCd: 0,
      aggroPriority: !!p.aggroPriority,

      // 状态机
      state: 'move',
      stateTimer: 0,
      windupTimer: 0,
      windupTotal: 0,
      skillName: '',
      skillCd: p.isBoss ? 1.35 : (p.isMiniBoss ? 1.15 : (0.75 + Math.random() * 0.85)),
      skillStep: 0,
      subTimer: 0,
      superArmor: false,
      windupArmor: false,
      telegraph: null,

      // 特色状态
      phase: 1,
      phase2Aura: false,
      shieldTimer: 0,
      shieldDmgMult: 0.40,
      rolling: false,
      whirlwind: false,
      hitPlayerThisSkill: false,

      // 围攻槽位分配
      flankSide: Math.random() < 0.5 ? 1 : -1,
      flankDistX: p.isBoss ? 150 : (82 + Math.random() * 44),
      flankOffY: (Math.random() - 0.5) * 70,
      hasAttackToken: false,

      // 受击 / 浮空 / 倒地 / 减速
      hurtTimer: 0,
      downTimer: 0,
      juggled: false,
      bounced: false,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      dead: false,
      deathTimer: 0,
      animPhase: Math.random() * 6.28
    };
  }

  // =========================================================================
  // 受击前特殊规则回调（被 QuestCombat.applyHitToEnemy 调用）
  // =========================================================================
  function onEnemyDamaged(enemy, state, hitInfo) {
    var dmg = hitInfo.damage;
    var result = {
      damage: dmg,
      blocked: false,
      shielded: false,
      reflectDamage: 0,
      label: ''
    };

    if (hitInfo.slowDuration && hitInfo.slowDuration > 0) {
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, hitInfo.slowDuration);
      enemy.slowFactor = Math.min(enemy.slowFactor || 1, hitInfo.slowFactor || 0.58);
    }

    // 1. 奶酪奶蛙：正面减伤 55%（绕背 / AOE / 穿透炮可破防）
    if (enemy.id === 'cheese_naiwa' && !hitInfo.bypassFrontShield && !hitInfo.isAoE) {
      var attackFromFront = ((hitInfo.sourceX - enemy.x) * enemy.facing) >= -6;
      if (attackFromFront && enemy.z <= 10 && enemy.downTimer <= 0) {
        result.damage = Math.max(1, Math.round(dmg * (enemy.frontDmgMult || 0.45)));
        result.blocked = true;
        result.label = '🧀 奶酪减伤';
      }
    }

    // 2. 珍珠奶茶大王：焦糖护盾期间减伤 60%
    if (enemy.shieldTimer > 0) {
      result.damage = Math.max(1, Math.round(result.damage * (enemy.shieldDmgMult || 0.40)));
      result.shielded = true;
      result.label = '🍯 焦糖护盾';
    }

    // 3. 仙人掌奶蛙：近身受击触发轻反刺
    if (enemy.thornDmg > 0 && hitInfo.isMelee && enemy.thornCd <= 0 && enemy.downTimer <= 0) {
      enemy.thornCd = 0.95;
      result.reflectDamage = enemy.thornDmg;
      result.label = '🌵 反刺!';
      if (global.QuestCombat && global.QuestCombat.addEffect) {
        global.QuestCombat.addEffect(state, {
          type: 'hit_spark',
          x: enemy.x,
          y: enemy.y,
          z: (enemy.z || 0) + 38,
          color: '#76FF03',
          size: 24,
          life: 0.22,
          maxLife: 0.22
        });
      }
    }

    return result;
  }

  // =========================================================================
  // 2.5D 围攻站位 AI（左右纵深分批包抄 + 攻击令牌 + 软分离防重叠）
  // =========================================================================
  var _flankTimer = 0;

  function assignFlankSlots(state) {
    var enemies = state.enemies;
    var player = state.player;
    if (!player || !enemies || enemies.length === 0) return;

    var mobs = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.isBoss || e.isMiniBoss) continue;
      e.hasAttackToken = false;
      mobs.push(e);
    }

    // 按距离玩家由近到远排序，暴走怒目奶蛙享优先攻击权重
    mobs.sort(function (a, b) {
      var da = Math.abs(a.x - player.x) + Math.abs(a.y - player.y) * 1.4 - (a.aggroPriority ? 70 : 0);
      var db = Math.abs(b.x - player.x) + Math.abs(b.y - player.y) * 1.4 - (b.aggroPriority ? 70 : 0);
      return da - db;
    });

    var leftCount = 0;
    var rightCount = 0;
    var tokensLeft = 2;

    for (var k = 0; k < mobs.length; k++) {
      var m = mobs[k];
      // 左右交替分配，确保从两侧包抄而不是全挤在玩家同一侧
      if (leftCount <= rightCount) {
        m.flankSide = -1;
        leftCount += 1;
      } else {
        m.flankSide = 1;
        rightCount += 1;
      }
      var ring = Math.floor(k / 2);
      m.flankDistX = (m.id === 'cactus_naiwa' ? 175 : 74) + ring * 52;
      var lanePattern = ((k % 3) - 1) * 34; // -34, 0, +34 错开纵深
      m.flankOffY = lanePattern;

      if (tokensLeft > 0 || m.aggroPriority) {
        m.hasAttackToken = true;
        if (!m.aggroPriority) tokensLeft -= 1;
      }
    }
  }

  function applySoftSeparation(enemies, dt, bounds) {
    var n = enemies.length;
    for (var i = 0; i < n; i++) {
      var a = enemies[i];
      if (!a || a.dead || a.isBoss) continue;
      for (var j = i + 1; j < n; j++) {
        var b = enemies[j];
        if (!b || b.dead || b.isBoss) continue;
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var minDistX = (a.radius + b.radius) * 0.92;
        var minDistY = 26;
        if (Math.abs(dx) < minDistX && Math.abs(dy) < minDistY) {
          var pushX = (dx >= 0 ? 1 : -1) * (minDistX - Math.abs(dx)) * 2.2 * dt;
          var pushY = (dy >= 0 ? 1 : -1) * (minDistY - Math.abs(dy)) * 2.6 * dt;
          a.x -= pushX;
          b.x += pushX;
          a.y = clamp(a.y - pushY, bounds.minY, bounds.maxY);
          b.y = clamp(b.y + pushY, bounds.minY, bounds.maxY);
        }
      }
    }
  }

  // =========================================================================
  // 公共辅助：近战命中判定 & 生成弹幕/红圈/警告
  // =========================================================================
  function hitPlayerIfInBox(state, e, box, dmgMult, knockX, knockZ, opts) {
    var Combat = global.QuestCombat;
    if (!Combat || !state.player || state.player.dead) return false;
    if (Combat.checkHit25D(box, state.player)) {
      var dir = state.player.x >= e.x ? 1 : -1;
      return Combat.damagePlayer(
        state,
        Math.round(e.atk * (dmgMult || 1)),
        e,
        dir * (knockX || 135),
        knockZ || 0,
        opts
      );
    }
    return false;
  }

  function spawnEnemyProj(state, proj) {
    if (!state || !state.projectiles) return;
    proj.id = nextUid();
    proj.owner = 'enemy';
    state.projectiles.push(proj);
  }

  function spawnHazard(state, hazard) {
    if (!state || !state.hazards) return;
    hazard.id = nextUid();
    hazard.owner = 'enemy';
    state.hazards.push(hazard);
  }

  function moveTowardPoint(e, tx, ty, speedMult, dt, bounds) {
    var slow = e.slowTimer > 0 ? (e.slowFactor || 0.56) : 1;
    var dx = tx - e.x;
    var dy = ty - e.y;
    var mx = Math.abs(dx) > 8 ? (dx > 0 ? 1 : -1) : 0;
    var my = Math.abs(dy) > 6 ? (dy > 0 ? 1 : -1) : 0;
    e.x += mx * e.speed * (speedMult || 1) * slow * dt;
    e.y = clamp(e.y + my * e.depthSpeed * (speedMult || 1) * slow * dt, bounds.minY, bounds.maxY);
    if (Math.abs(dx) > 6) e.facing = dx >= 0 ? 1 : -1;
  }

  // =========================================================================
  // 6 种小怪特色 AI
  // =========================================================================
  function updateMobAI(e, dt, state, bounds) {
    var p = state.player;
    var dx = p.x - e.x;
    var dy = p.y - e.y;
    var absDx = Math.abs(dx);
    var absDy = Math.abs(dy);

    // 1. 蓄力预警阶段
    if (e.state === 'windup') {
      e.windupTimer -= dt;
      if (e.telegraph) {
        e.telegraph.progress = 1 - clamp(e.windupTimer / Math.max(0.05, e.windupTotal), 0, 1);
      }
      if (e.windupTimer <= 0) {
        e.telegraph = null;
        if (e.skillName === 'banana_slide') {
          e.state = 'slide';
          e.stateTimer = 0.44;
          e.vx = e.facing * 420;
          e.hitPlayerThisSkill = false;
        } else if (e.skillName === 'sushi_dash') {
          e.state = 'dash';
          e.stateTimer = 0.38;
          e.vx = e.facing * 560;
          e.hitPlayerThisSkill = false;
        } else if (e.skillName === 'donut_roll') {
          e.state = 'roll';
          e.stateTimer = 0.72;
          e.rolling = true;
          e.vx = e.facing * 365;
          e.hitPlayerThisSkill = false;
        } else if (e.skillName === 'cactus_spit') {
          // 吐 2 根仙人掌刺
          for (var s = 0; s < 2; s++) {
            spawnEnemyProj(state, {
              kind: 'cactus_needle',
              x: e.x + e.facing * 24,
              y: e.y + (s === 0 ? -7 : 7),
              z: 32,
              vx: e.facing * (390 + s * 40),
              vy: 0,
              radius: 10,
              hitW: 16,
              hitDepth: 32,
              damage: Math.round(e.atk * 0.9),
              knockX: 90,
              life: 1.3,
              maxLife: 1.3,
              color: '#76FF03'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.45;
          e.skillCd = 1.9 + Math.random() * 0.6;
        } else {
          // 常规近战挥击 / 暴走二连扑 / 奶酪盾撞
          hitPlayerIfInBox(state, e, {
            x: e.x,
            y: e.y,
            hitW: e.size * 0.72 + 24,
            hitDepth: 40,
            zMin: 0,
            zMax: 84,
            facing: e.facing,
            directional: true,
            backPad: 12
          }, e.skillName === 'rage_flurry' ? 1.05 : 1.0, 125, 0);
          e.vx = e.facing * 120;
          e.state = 'recover';
          e.stateTimer = e.ai === 'rage_chase' ? 0.28 : 0.46;
          e.skillCd = e.ai === 'rage_chase' ? 0.65 : (1.15 + Math.random() * 0.55);
        }
      }
      return;
    }

    // 2. 滑铲 / 寿司高速直冲 / 甜甜圈滚轮撞
    if (e.state === 'slide' || e.state === 'dash' || e.state === 'roll') {
      e.stateTimer -= dt;
      e.x += e.vx * dt;
      if (e.state === 'roll') {
        e.animPhase += dt * 16;
        // 碰到边界轻微反弹
        if (e.x <= state.lockMinX + 34 || e.x >= state.lockMaxX - 34) {
          e.vx = -e.vx * 0.85;
          e.facing = e.vx >= 0 ? 1 : -1;
        }
      }
      if (!e.hitPlayerThisSkill) {
        var hit = hitPlayerIfInBox(state, e, {
          x: e.x,
          y: e.y,
          hitW: e.radius + 18,
          hitDepth: 38,
          zMin: 0,
          zMax: 68,
          directional: false
        }, e.state === 'roll' ? 1.15 : 1.0, 170, e.state === 'roll' ? 130 : 0);
        if (hit) e.hitPlayerThisSkill = true;
      }
      if (e.stateTimer <= 0) {
        e.rolling = false;
        e.vx *= 0.25;
        e.state = 'recover';
        e.stateTimer = 0.45;
        e.skillCd = 1.65 + Math.random() * 0.65;
      }
      return;
    }

    // 3. 后摇恢复
    if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'move';
      return;
    }

    // 4. 2.5D 围攻站位移动 & 技能触发
    e.skillCd -= dt;
    var targetX = p.x + e.flankSide * e.flankDistX;
    var targetY = clamp(p.y + (e.hasAttackToken ? 0 : e.flankOffY), bounds.minY, bounds.maxY);

    if (e.ai === 'rage_chase') {
      // 暴走怒目奶蛙：无视外围，高频直线强追！
      moveTowardPoint(e, p.x + (dx >= 0 ? -52 : 52), p.y, 1.15, dt, bounds);
      if (absDx <= 78 && absDy <= 34 && e.skillCd <= 0) {
        e.facing = dx >= 0 ? 1 : -1;
        e.state = 'windup';
        e.skillName = 'rage_flurry';
        e.windupTotal = 0.26;
        e.windupTimer = 0.26;
        e.telegraph = { kind: 'ring', x: e.x, y: e.y, r: 44, progress: 0 };
      }
      return;
    }

    moveTowardPoint(e, targetX, targetY, 1.0, dt, bounds);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.skillCd > 0) return;

    // 各特色小怪触发各自招牌招
    if (e.ai === 'banana_slide' && absDx > 95 && absDx < 260 && absDy <= 34 && e.hasAttackToken) {
      e.state = 'windup';
      e.skillName = 'banana_slide';
      e.windupTotal = 0.40;
      e.windupTimer = 0.40;
      e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 210, depthH: 38, progress: 0 };
    } else if (e.ai === 'sushi_dash' && absDx > 110 && absDx < 320 && absDy <= 32 && e.hasAttackToken) {
      e.state = 'windup';
      e.skillName = 'sushi_dash';
      e.windupTotal = 0.46;
      e.windupTimer = 0.46;
      e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 265, depthH: 34, progress: 0 };
    } else if (e.ai === 'donut_roll' && absDx > 85 && absDx < 280 && absDy <= 38 && e.hasAttackToken) {
      e.state = 'windup';
      e.skillName = 'donut_roll';
      e.windupTotal = 0.48;
      e.windupTimer = 0.48;
      e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 255, depthH: 44, progress: 0 };
    } else if (e.ai === 'cactus_spit' && absDx > 120 && absDx < 360 && absDy <= 38) {
      e.state = 'windup';
      e.skillName = 'cactus_spit';
      e.windupTotal = 0.46;
      e.windupTimer = 0.46;
      e.telegraph = { kind: 'ring', x: e.x, y: e.y, r: 38, progress: 0 };
    } else if (absDx <= 80 && absDy <= 36 && e.hasAttackToken) {
      e.state = 'windup';
      e.skillName = 'melee';
      e.windupTotal = e.ai === 'cheese_guard' ? 0.46 : 0.36;
      e.windupTimer = e.windupTotal;
      e.telegraph = { kind: 'ring', x: e.x, y: e.y, r: 42, progress: 0 };
    }
  }

  // =========================================================================
  // 3 组小 Boss AI：荷包蛋 / 牛角包+冰淇淋双人组 / 爆米花奶蛙
  // =========================================================================
  function updateMiniBossAI(e, dt, state, bounds) {
    var p = state.player;
    var dx = p.x - e.x;
    var dy = p.y - e.y;

    // 蓄力阶段（带红框预警 + 霸体）
    if (e.state === 'windup') {
      e.windupTimer -= dt;
      e.superArmor = true;
      if (e.telegraph) {
        e.telegraph.progress = 1 - clamp(e.windupTimer / Math.max(0.05, e.windupTotal), 0, 1);
      }
      if (e.windupTimer <= 0) {
        e.telegraph = null;
        if (e.skillName === 'egg_yolk') {
          // 抛洒 3 滩蛋黄毒池
          for (var yk = 0; yk < 3; yk++) {
            var tx = clamp(p.x + (yk - 1) * 95 + (Math.random() - 0.5) * 30, state.lockMinX + 55, state.lockMaxX - 55);
            var ty = clamp(p.y + (yk === 1 ? 0 : (yk === 0 ? -36 : 36)), bounds.minY + 14, bounds.maxY - 14);
            spawnHazard(state, {
              kind: 'yolk_pool',
              x: tx,
              y: ty,
              r: 64,
              depthR: 34,
              damage: Math.round(e.atk * 0.55),
              tickInterval: 0.65,
              slowFactor: 0.72,
              life: 5.5,
              maxLife: 5.5,
              color: '#FFD54F'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.65;
          e.skillCd = 2.4;
        } else if (e.skillName === 'egg_slide') {
          e.state = 'charge';
          e.stateTimer = 0.56;
          e.vx = e.facing * 485;
          e.hitPlayerThisSkill = false;
        } else if (e.skillName === 'croissant_whirlwind') {
          e.state = 'whirlwind';
          e.whirlwind = true;
          e.stateTimer = 1.65;
          e.subTimer = 0;
        } else if (e.skillName === 'icecream_frost') {
          // 冰霜三向散射 + 玩家脚下冰霜减速圈
          var fans = [-0.26, 0, 0.26];
          for (var fi = 0; fi < fans.length; fi++) {
            spawnEnemyProj(state, {
              kind: 'frost_scoop',
              x: e.x + e.facing * 32,
              y: e.y,
              z: 36,
              vx: e.facing * Math.cos(fans[fi]) * 360,
              vy: Math.sin(fans[fi]) * 185,
              radius: 16,
              hitW: 22,
              hitDepth: 36,
              damage: Math.round(e.atk * 0.85),
              slowDuration: 2.8,
              slowFactor: 0.55,
              knockX: 90,
              life: 1.5,
              maxLife: 1.5,
              color: '#7CE8FF'
            });
          }
          spawnHazard(state, {
            kind: 'frost_zone',
            x: p.x,
            y: p.y,
            r: 76,
            depthR: 40,
            damage: Math.round(e.atk * 0.45),
            tickInterval: 0.75,
            slowFactor: 0.52,
            life: 4.5,
            maxLife: 4.5,
            color: '#7CE8FF'
          });
          e.state = 'recover';
          e.stateTimer = 0.70;
          e.skillCd = 2.5;
        } else if (e.skillName === 'popcorn_barrage') {
          // 全屏 6 个红圈延时爆米花轰炸（2 个锁定玩家附近，4 个覆盖场地）
          var minX = state.lockMinX + 65;
          var maxX = state.lockMaxX - 65;
          for (var b = 0; b < 6; b++) {
            var bx = b < 2
              ? clamp(p.x + (b === 0 ? 0 : (Math.random() - 0.5) * 140), minX, maxX)
              : minX + Math.random() * (maxX - minX);
            var by = b < 2
              ? clamp(p.y + (b === 0 ? 0 : (Math.random() - 0.5) * 60), bounds.minY + 12, bounds.maxY - 12)
              : bounds.minY + 12 + Math.random() * (bounds.maxY - bounds.minY - 24);
            spawnHazard(state, {
              kind: 'delayed_bomb',
              x: bx,
              y: by,
              r: 68,
              depthR: 42,
              delay: 0.95 + b * 0.14,
              maxDelay: 0.95 + b * 0.14,
              activeDur: 0.30,
              triggered: false,
              damage: Math.round(e.atk * 1.15),
              color: '#FFF176',
              label: 'POP!'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.85;
          e.skillCd = 2.9;
        } else if (e.skillName === 'popcorn_pop') {
          hitPlayerIfInBox(state, e, {
            x: e.x,
            y: e.y,
            hitW: 128,
            hitDepth: 62,
            zMin: 0,
            zMax: 110,
            directional: false
          }, 1.15, 220, 160);
          e.state = 'recover';
          e.stateTimer = 0.6;
          e.skillCd = 2.1;
        }
      }
      return;
    }

    // 荷包蛋滑撞
    if (e.state === 'charge') {
      e.stateTimer -= dt;
      e.superArmor = true;
      e.x += e.vx * dt;
      if (!e.hitPlayerThisSkill) {
        if (hitPlayerIfInBox(state, e, { x: e.x, y: e.y, hitW: 48, hitDepth: 44, zMin: 0, zMax: 84 }, 1.15, 210, 120)) {
          e.hitPlayerThisSkill = true;
        }
      }
      if (e.stateTimer <= 0) {
        e.superArmor = false;
        e.vx = 0;
        e.state = 'recover';
        e.stateTimer = 0.58;
        e.skillCd = 2.1;
      }
      return;
    }

    // 牛角包旋风斩
    if (e.state === 'whirlwind') {
      e.stateTimer -= dt;
      e.subTimer -= dt;
      e.superArmor = true;
      e.animPhase += dt * 18;
      moveTowardPoint(e, p.x, p.y, 1.28, dt, bounds);
      if (e.subTimer <= 0) {
        e.subTimer = 0.28;
        hitPlayerIfInBox(state, e, {
          x: e.x,
          y: e.y,
          hitW: 78,
          hitDepth: 48,
          zMin: 0,
          zMax: 92,
          directional: false
        }, 0.72, 130, 0);
      }
      if (e.stateTimer <= 0) {
        e.whirlwind = false;
        e.superArmor = false;
        e.state = 'recover';
        e.stateTimer = 0.72;
        e.skillCd = 2.4;
      }
      return;
    }

    if (e.state === 'recover') {
      e.superArmor = false;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'move';
      return;
    }

    // 走位与选招
    e.superArmor = false;
    e.skillCd -= dt;
    var keepDist = (e.ai === 'miniboss_icecream' || e.ai === 'miniboss_popcorn') ? 210 : 120;
    moveTowardPoint(e, p.x + (e.x >= p.x ? keepDist : -keepDist), p.y, 1.0, dt, bounds);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.skillCd <= 0) {
      e.state = 'windup';
      e.superArmor = true;
      callAudio(['playBossWarn'], []);
      if (e.ai === 'miniboss_egg') {
        if (Math.random() < 0.52) {
          e.skillName = 'egg_yolk';
          e.windupTotal = 0.68;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 95, depthR: 48, progress: 0, label: '蛋黄毒池' };
        } else {
          e.skillName = 'egg_slide';
          e.windupTotal = 0.66;
          e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 300, depthH: 52, progress: 0, label: '油锅滑撞' };
        }
      } else if (e.ai === 'miniboss_croissant') {
        e.skillName = 'croissant_whirlwind';
        e.windupTotal = 0.66;
        e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 86, depthR: 48, progress: 0, label: '旋风斩!' };
      } else if (e.ai === 'miniboss_icecream') {
        e.skillName = 'icecream_frost';
        e.windupTotal = 0.68;
        e.telegraph = { kind: 'circle', x: p.x, y: p.y, r: 78, depthR: 42, progress: 0, label: '冰霜减速' };
      } else if (e.ai === 'miniboss_popcorn') {
        if (Math.abs(dx) < 115 && Math.abs(dy) < 50 && Math.random() < 0.45) {
          e.skillName = 'popcorn_pop';
          e.windupTotal = 0.58;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 128, depthR: 62, progress: 0, label: '热油爆裂' };
        } else {
          e.skillName = 'popcorn_barrage';
          e.windupTotal = 0.72;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 86, depthR: 46, progress: 0, label: '全屏爆米花!' };
        }
      }
      e.windupTimer = e.windupTotal;
    }
  }

  // =========================================================================
  // 3 大关底 Boss 完整招式 AI
  // =========================================================================

  // --- 第 1 关 Boss：汉堡奶蛙王 ---
  function updateBurgerBoss(e, dt, state, bounds) {
    var p = state.player;
    var dx = p.x - e.x;

    if (e.state === 'windup') {
      e.windupTimer -= dt;
      e.superArmor = true;
      if (e.telegraph) e.telegraph.progress = 1 - clamp(e.windupTimer / Math.max(0.05, e.windupTotal), 0, 1);
      if (e.windupTimer <= 0) {
        e.telegraph = null;
        if (e.skillName === 'stomp_wave') {
          e.state = 'stomp_air';
          e.vz = 740;
          e.z = 4;
          e.vx = clamp(p.x - e.x, -260, 260) * 1.1;
          e.vy = clamp(p.y - e.y, -90, 90) * 1.1;
          callAudio(['playJump', 'playBossSkill'], ['stomp']);
        } else if (e.skillName === 'cheese_lob') {
          // 芝士三连抛射（高抛物线 + 落地融化芝士滩）
          for (var c = 0; c < 3; c++) {
            var tx = clamp(p.x + (c - 1) * 110, state.lockMinX + 55, state.lockMaxX - 55);
            var ty = clamp(p.y + (c === 1 ? 0 : (c === 0 ? -36 : 36)), bounds.minY + 14, bounds.maxY - 14);
            var flightT = 0.78 + c * 0.14;
            var grav = 1300;
            spawnEnemyProj(state, {
              kind: 'cheese_glob',
              parabolic: true,
              gravity: grav,
              x: e.x,
              y: e.y,
              z: 74,
              vx: (tx - e.x) / flightT,
              vy: (ty - e.y) / flightT,
              vz: (0.5 * grav * flightT * flightT - 74) / flightT,
              targetX: tx,
              targetY: ty,
              radius: 20,
              hitW: 32,
              hitDepth: 38,
              damage: Math.round(e.atk * 0.95),
              life: 2.2,
              maxLife: 2.2,
              color: '#FFD54F',
              onLand: function (st, pr) {
                spawnHazard(st, {
                  kind: 'cheese_pool',
                  x: pr.x,
                  y: pr.y,
                  r: 58,
                  depthR: 32,
                  damage: Math.round(e.atk * 0.42),
                  tickInterval: 0.7,
                  slowFactor: 0.64,
                  life: 4.2,
                  maxLife: 4.2,
                  color: '#FFCA28'
                });
              }
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.78;
          e.skillCd = 2.0;
        } else if (e.skillName === 'burger_roll') {
          e.state = 'burger_roll';
          e.rolling = true;
          e.stateTimer = 0.92;
          e.vx = e.facing * 520;
          e.hitPlayerThisSkill = false;
          callAudio(['playBossSkill', 'playBossDash'], ['roll']);
        }
      }
      return;
    }

    // 蓄力起跳震地波（落地生成可跳躲的低空扩散震地波）
    if (e.state === 'stomp_air') {
      e.superArmor = true;
      e.x += e.vx * dt;
      e.y = clamp(e.y + e.vy * dt, bounds.minY, bounds.maxY);
      if (e.z <= 0 && e.vz === 0) {
        e.vx = 0;
        e.vy = 0;
        if (global.QuestCombat) {
          global.QuestCombat.triggerShake(state, 12, 0.30);
        }
        callAudio(['playGroundSlam', 'playBarrelBoom'], []);
        // 落地贴脸重砸 + 扩散震地波（zMax: 30，跳跃完美躲避！）
        hitPlayerIfInBox(state, e, {
          x: e.x, y: e.y, hitW: 118, hitDepth: 58, zMin: 0, zMax: 80, directional: false
        }, 1.25, 240, 180);
        spawnHazard(state, {
          kind: 'shockwave_ring',
          x: e.x,
          y: e.y,
          r: 42,
          depthR: 18,
          maxR: 460,
          expandSpeed: 360,
          depthScale: 0.44,
          bandWidth: 0.20,
          zMax: 30,
          damage: Math.round(e.atk * 1.15),
          life: 1.4,
          maxLife: 1.4,
          color: '#FFB300',
          label: '跳跃躲避!'
        });
        e.state = 'recover';
        e.stateTimer = 0.85;
        e.skillCd = 2.2;
      }
      return;
    }

    // 横向汉堡滚压
    if (e.state === 'burger_roll') {
      e.superArmor = true;
      e.stateTimer -= dt;
      e.animPhase += dt * 20;
      e.x += e.vx * dt;
      if (e.x <= state.lockMinX + 55 || e.x >= state.lockMaxX - 55) {
        e.vx = -e.vx * 0.8;
        e.facing = e.vx >= 0 ? 1 : -1;
        e.hitPlayerThisSkill = false;
      }
      if (!e.hitPlayerThisSkill) {
        if (hitPlayerIfInBox(state, e, { x: e.x, y: e.y, hitW: 66, hitDepth: 52, zMin: 0, zMax: 92 }, 1.2, 240, 160)) {
          e.hitPlayerThisSkill = true;
        }
      }
      if (e.stateTimer <= 0) {
        e.rolling = false;
        e.vx = 0;
        e.state = 'recover';
        e.stateTimer = 0.82;
        e.skillCd = 2.1;
      }
      return;
    }

    if (e.state === 'recover') {
      e.superArmor = false;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'move';
      return;
    }

    // 走位与三招轮换
    e.superArmor = false;
    e.skillCd -= dt;
    moveTowardPoint(e, p.x + (e.x >= p.x ? 155 : -155), p.y, 1.0, dt, bounds);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.skillCd <= 0) {
      e.state = 'windup';
      e.superArmor = true;
      e.skillStep = (e.skillStep + 1) % 3;
      callAudio(['playBossWarn'], []);
      if (e.skillStep === 0) {
        e.skillName = 'stomp_wave';
        e.windupTotal = 0.78;
        e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 130, depthR: 60, progress: 0, label: '震地波(跳躲)!' };
      } else if (e.skillStep === 1) {
        e.skillName = 'cheese_lob';
        e.windupTotal = 0.70;
        e.telegraph = { kind: 'circle', x: p.x, y: p.y, r: 90, depthR: 48, progress: 0, label: '芝士三连抛!' };
      } else {
        e.skillName = 'burger_roll';
        e.windupTotal = 0.80;
        e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 420, depthH: 64, progress: 0, label: '汉堡滚压!' };
      }
      e.windupTimer = e.windupTotal;
    }
  }

  // --- 第 2 关 Boss：珍珠奶茶大王 ---
  function updateBobaBoss(e, dt, state, bounds) {
    var p = state.player;
    var dx = p.x - e.x;

    if (e.state === 'windup') {
      e.windupTimer -= dt;
      e.superArmor = true;
      if (e.telegraph) e.telegraph.progress = 1 - clamp(e.windupTimer / Math.max(0.05, e.windupTotal), 0, 1);
      if (e.windupTimer <= 0) {
        e.telegraph = null;
        if (e.skillName === 'straw_gatling') {
          e.state = 'gatling';
          e.stateTimer = 1.25;
          e.subTimer = 0;
          e.gatlingCount = 0;
        } else if (e.skillName === 'tea_vortex') {
          var vx = clamp((e.x + p.x) * 0.5, state.lockMinX + 120, state.lockMaxX - 120);
          var vy = clamp((bounds.minY + bounds.maxY) * 0.5, bounds.minY + 30, bounds.maxY - 30);
          spawnHazard(state, {
            kind: 'tea_vortex',
            x: vx,
            y: vy,
            pullRadius: 295,
            coreRadius: 64,
            pullForce: 175,
            damage: Math.round(e.atk * 0.65),
            life: 3.6,
            maxLife: 3.6,
            spin: 0,
            color: '#D4A373'
          });
          e.state = 'recover';
          e.stateTimer = 0.72;
          e.skillCd = 2.4;
        } else if (e.skillName === 'caramel_charge') {
          // 开启焦糖护盾 + 高速猛冲
          e.shieldTimer = 2.8;
          e.state = 'caramel_dash';
          e.stateTimer = 0.68;
          e.vx = e.facing * 560;
          e.hitPlayerThisSkill = false;
          if (global.QuestCombat) {
            global.QuestCombat.addFloatText(state, e.x, e.y, 118, '🍯 焦糖护盾!', '#FFB74D', 1.15);
          }
          callAudio(['playBossDash', 'playBossSkill'], ['caramel']);
        }
      }
      return;
    }

    // 吸管机关枪连射珍珠
    if (e.state === 'gatling') {
      e.superArmor = true;
      e.stateTimer -= dt;
      e.subTimer -= dt;
      e.facing = p.x >= e.x ? 1 : -1;
      if (e.subTimer <= 0) {
        e.subTimer = 0.14;
        e.gatlingCount = (e.gatlingCount || 0) + 1;
        var spreadY = Math.sin(e.gatlingCount * 1.35) * 95;
        spawnEnemyProj(state, {
          kind: 'boba_pearl',
          x: e.x + e.facing * 42,
          y: e.y + (Math.random() - 0.5) * 14,
          z: 46,
          vx: e.facing * 485,
          vy: spreadY,
          radius: 13,
          hitW: 18,
          hitDepth: 34,
          damage: Math.round(e.atk * 0.72),
          knockX: 95,
          life: 1.7,
          maxLife: 1.7,
          color: '#3E2723'
        });
        callAudio(['playShoot'], ['boba']);
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.74;
        e.skillCd = 2.0;
      }
      return;
    }

    // 焦糖护盾猛冲
    if (e.state === 'caramel_dash') {
      e.superArmor = true;
      e.stateTimer -= dt;
      e.x += e.vx * dt;
      if (!e.hitPlayerThisSkill) {
        if (hitPlayerIfInBox(state, e, { x: e.x, y: e.y, hitW: 66, hitDepth: 52, zMin: 0, zMax: 96 }, 1.25, 250, 140)) {
          e.hitPlayerThisSkill = true;
        }
      }
      if (e.stateTimer <= 0) {
        e.vx = 0;
        e.state = 'recover';
        e.stateTimer = 0.75;
        e.skillCd = 2.1;
      }
      return;
    }

    if (e.state === 'recover') {
      e.superArmor = false;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'move';
      return;
    }

    e.superArmor = false;
    e.skillCd -= dt;
    moveTowardPoint(e, p.x + (e.x >= p.x ? 195 : -195), p.y, 1.0, dt, bounds);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.skillCd <= 0) {
      e.state = 'windup';
      e.superArmor = true;
      e.skillStep = (e.skillStep + 1) % 3;
      callAudio(['playBossWarn'], []);
      if (e.skillStep === 0) {
        e.skillName = 'straw_gatling';
        e.windupTotal = 0.72;
        e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 460, depthH: 52, progress: 0, label: '吸管机关枪!' };
      } else if (e.skillStep === 1) {
        e.skillName = 'tea_vortex';
        e.windupTotal = 0.76;
        e.telegraph = { kind: 'circle', x: (e.x + p.x) * 0.5, y: (bounds.minY + bounds.maxY) * 0.5, r: 150, depthR: 72, progress: 0, label: '奶茶漩涡!' };
      } else {
        e.skillName = 'caramel_charge';
        e.windupTotal = 0.76;
        e.telegraph = { kind: 'rect', x: e.x, y: e.y, dir: e.facing, len: 410, depthH: 60, progress: 0, label: '焦糖护盾猛冲!' };
      }
      e.windupTimer = e.windupTotal;
    }
  }

  // --- 第 3 关 Boss：宇航员奶蛙（半血切入二阶段失重紫金护光！）---
  function updateAstronautBoss(e, dt, state, bounds) {
    var p = state.player;
    var dx = p.x - e.x;

    // 浮空微荡
    e.z = (e.hoverBaseZ || 22) + Math.sin(e.animPhase * 1.1) * 9;

    // 半血切入二阶段判定
    if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.phase2Aura = true;
      e.state = 'phase_shift';
      e.stateTimer = 1.05;
      e.superArmor = true;
      e.telegraph = null;
      e.skillCd = 0.9;
      if (global.QuestCombat) {
        global.QuestCombat.triggerShake(state, 13, 0.36);
        global.QuestCombat.addFloatText(state, e.x, e.y, 138, '✨ 失重紫金 · 二阶段觉醒!', '#E040FB', 1.42);
        global.QuestCombat.addEffect(state, {
          type: 'phase2_burst',
          x: e.x,
          y: e.y,
          z: 50,
          r: 24,
          maxR: 260,
          depthScale: 0.45,
          color: '#D500F9',
          accent: '#FFD700',
          life: 0.72,
          maxLife: 0.72
        });
      }
      callAudio(['playBossPhase', 'playRapLaugh', 'playBossWarn'], []);
      return;
    }

    if (e.state === 'phase_shift') {
      e.stateTimer -= dt;
      e.superArmor = true;
      if (e.stateTimer <= 0) {
        e.state = 'move';
        e.skillCd = 0.55;
      }
      return;
    }

    if (e.state === 'windup') {
      e.windupTimer -= dt;
      e.superArmor = true;
      if (e.telegraph) e.telegraph.progress = 1 - clamp(e.windupTimer / Math.max(0.05, e.windupTotal), 0, 1);
      if (e.windupTimer <= 0) {
        e.telegraph = null;
        var p2 = e.phase >= 2;
        if (e.skillName === 'sweep_laser') {
          var startY = clamp(p.y - 64, bounds.minY + 14, bounds.maxY - 14);
          spawnHazard(state, {
            kind: 'laser_beam',
            x: e.x,
            y: startY,
            startY: startY,
            curY: startY,
            dir: e.facing,
            length: 560,
            hitDepth: 36,
            sweepSpeedY: p2 ? 128 : 96,
            windup: 0.32,
            maxWindup: 0.32,
            life: 1.25,
            maxLife: 1.25,
            damage: Math.round(e.atk * 0.92),
            color: p2 ? '#EA80FC' : '#FF5252'
          });
          e.state = 'recover';
          e.stateTimer = 0.95;
          e.skillCd = p2 ? 1.7 : 2.1;
        } else if (e.skillName === 'gravity_pulse') {
          for (var g = 0; g < 2; g++) {
            spawnHazard(state, {
              kind: 'gravity_pulse',
              x: e.x,
              y: e.y,
              r: 34 + g * 28,
              depthR: 16,
              maxR: 470,
              expandSpeed: (p2 ? 340 : 280) + g * 75,
              depthScale: 0.44,
              bandWidth: 0.20,
              zMax: 34,
              damage: Math.round(e.atk * 1.05),
              life: 1.6,
              maxLife: 1.6,
              color: '#B388FF',
              label: '重力脉冲!'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.72;
          e.skillCd = p2 ? 1.6 : 2.0;
        } else if (e.skillName === 'snack_meteors') {
          // 二阶段：连环零食陨石雨（8 颗分 2 波砸落）
          var minX = state.lockMinX + 60;
          var maxX = state.lockMaxX - 60;
          var snacks = ['donut', 'burger', 'ice_cream', 'popcorn'];
          for (var m = 0; m < 8; m++) {
            var mx = (m % 3 === 0)
              ? clamp(p.x + (Math.random() - 0.5) * 90, minX, maxX)
              : minX + Math.random() * (maxX - minX);
            var my = (m % 3 === 0)
              ? clamp(p.y + (Math.random() - 0.5) * 44, bounds.minY + 12, bounds.maxY - 12)
              : bounds.minY + 12 + Math.random() * (bounds.maxY - bounds.minY - 24);
            var waveDelay = 0.85 + Math.floor(m / 4) * 0.65 + (m % 4) * 0.12;
            spawnHazard(state, {
              kind: 'snack_meteor',
              snackType: snacks[m % snacks.length],
              x: mx,
              y: my,
              r: 72,
              depthR: 44,
              delay: waveDelay,
              maxDelay: waveDelay,
              activeDur: 0.32,
              triggered: false,
              damage: Math.round(e.atk * 1.18),
              color: '#EA80FC',
              accent: '#FFD700',
              label: '☄ 陨石!'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.90;
          e.skillCd = 1.85;
        } else if (e.skillName === 'orbit_planets') {
          // 二阶段：6 颗环绕行星弹幕旋转扩散后飞射
          var count = 6;
          for (var pl = 0; pl < count; pl++) {
            var ang = (Math.PI * 2 / count) * pl;
            spawnEnemyProj(state, {
              kind: 'orbit_planet',
              orbitHost: e,
              orbitAngle: ang,
              orbitR: 54,
              orbitSpeed: 3.4,
              orbitExpand: 38,
              orbitTime: 1.55,
              x: e.x + Math.cos(ang) * 54,
              y: e.y + Math.sin(ang) * 24,
              z: 54,
              vx: 0,
              vy: 0,
              radius: 17,
              hitW: 24,
              hitDepth: 36,
              damage: Math.round(e.atk * 0.92),
              knockX: 145,
              life: 3.4,
              maxLife: 3.4,
              color: pl % 2 === 0 ? '#E040FB' : '#FFD700'
            });
          }
          e.state = 'recover';
          e.stateTimer = 0.82;
          e.skillCd = 1.9;
        }
      }
      return;
    }

    if (e.state === 'recover') {
      e.superArmor = false;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'move';
      return;
    }

    e.superArmor = false;
    e.skillCd -= dt;
    moveTowardPoint(e, p.x + (e.x >= p.x ? 225 : -225), p.y, e.phase >= 2 ? 1.22 : 1.0, dt, bounds);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.skillCd <= 0) {
      e.state = 'windup';
      e.superArmor = true;
      callAudio(['playBossWarn'], []);
      if (e.phase === 1) {
        e.skillStep = (e.skillStep + 1) % 2;
        if (e.skillStep === 0) {
          e.skillName = 'sweep_laser';
          e.windupTotal = 0.76;
          e.telegraph = { kind: 'rect', x: e.x, y: p.y, dir: e.facing, len: 540, depthH: 54, progress: 0, label: '浮空扫射激光!' };
        } else {
          e.skillName = 'gravity_pulse';
          e.windupTotal = 0.74;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 150, depthR: 68, progress: 0, label: '重力脉冲环!' };
        }
      } else {
        // 二阶段四招循环，优先高频召唤零食陨石雨与环绕行星弹幕
        e.skillStep = (e.skillStep + 1) % 4;
        if (e.skillStep === 0) {
          e.skillName = 'snack_meteors';
          e.windupTotal = 0.72;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 120, depthR: 56, progress: 0, label: '☄ 零食陨石雨!' };
        } else if (e.skillStep === 1) {
          e.skillName = 'orbit_planets';
          e.windupTotal = 0.68;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 135, depthR: 60, progress: 0, label: '🪐 环绕行星弹幕!' };
        } else if (e.skillStep === 2) {
          e.skillName = 'sweep_laser';
          e.windupTotal = 0.68;
          e.telegraph = { kind: 'rect', x: e.x, y: p.y, dir: e.facing, len: 560, depthH: 58, progress: 0, label: '紫金激光扫射!' };
        } else {
          e.skillName = 'gravity_pulse';
          e.windupTotal = 0.66;
          e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: 160, depthR: 72, progress: 0, label: '失重脉冲!' };
        }
      }
      e.windupTimer = e.windupTotal;
    }
  }

  // =========================================================================
  // 主循环：统一更新全部敌人物理、浮空弹地、AI 决策与边界约束
  // =========================================================================
  function updateAll(state, rawDt) {
    if (!state || !state.enemies) return;
    var dt = clamp(rawDt || 0, 0, 0.05);
    var enemies = state.enemies;
    var bounds = getLaneBounds(state);
    var gravity = getGravity();
    var minX = (typeof state.lockMinX === 'number' ? state.lockMinX : 0) + 28;
    var maxX = (typeof state.lockMaxX === 'number' ? state.lockMaxX : 960) - 28;

    _flankTimer -= dt;
    if (_flankTimer <= 0) {
      _flankTimer = 0.28;
      assignFlankSlots(state);
    }

    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (!e) continue;

      if (e.dead) {
        e.deathTimer += dt;
        e.x += (e.vx || 0) * dt;
        e.vx *= Math.pow(0.08, dt);
        if (e.z > 0 || e.vz !== 0) {
          e.vz -= gravity * dt;
          e.z += e.vz * dt;
          if (e.z < 0) {
            e.z = 0;
            e.vz = 0;
          }
        }
        if (e.deathTimer >= (e.isBoss ? 1.6 : 0.62)) {
          enemies.splice(i, 1);
        }
        continue;
      }

      e.animPhase += dt * (e.isBoss ? 4.4 : 6.4);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.thornCd > 0) e.thornCd = Math.max(0, e.thornCd - dt);
      if (e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowFactor = 1;
      }

      // 浮空物理 + 弹地效果（非宇航员浮空状态）
      if (e.ai !== 'boss_astronaut' && (e.z > 0 || e.vz !== 0)) {
        e.vz -= gravity * dt;
        e.z += e.vz * dt;
        if (e.state !== 'stomp_air') {
          e.x += (e.vx || 0) * dt;
          e.vx *= Math.pow(0.25, dt);
        }
        if (e.z <= 0) {
          e.z = 0;
          if (!e.isBoss && e.juggled && e.vz < -230 && !e.bounced) {
            // 击飞落地弹地一次！
            e.vz = -e.vz * 0.34;
            e.bounced = true;
            if (global.QuestCombat) {
              global.QuestCombat.addEffect(state, {
                type: 'dust',
                x: e.x,
                y: e.y,
                z: 0,
                r: 10,
                maxR: 38,
                color: 'rgba(255,244,214,0.8)',
                life: 0.24,
                maxLife: 0.24
              });
            }
          } else {
            e.vz = 0;
            if (e.juggled) {
              e.juggled = false;
              e.bounced = false;
              e.downTimer = e.isMiniBoss ? 0.22 : 0.42;
            }
          }
        }
        e.x = clamp(e.x, minX, maxX);
        e.y = clamp(e.y, bounds.minY, bounds.maxY);
        if (e.state !== 'stomp_air') continue;
      }

      // 倒地起身阶段
      if (e.downTimer > 0) {
        e.downTimer = Math.max(0, e.downTimer - dt);
        e.vx *= Math.pow(0.01, dt);
        e.x = clamp(e.x + e.vx * dt, minX, maxX);
        continue;
      }

      // 受击硬直阶段
      if (e.hurtTimer > 0) {
        e.hurtTimer = Math.max(0, e.hurtTimer - dt);
        e.x = clamp(e.x + (e.vx || 0) * dt, minX, maxX);
        e.vx *= Math.pow(0.015, dt);
        continue;
      }

      // AI 分发
      if (state.player && !state.player.dead) {
        if (e.ai === 'boss_burger') {
          updateBurgerBoss(e, dt, state, bounds);
        } else if (e.ai === 'boss_boba') {
          updateBobaBoss(e, dt, state, bounds);
        } else if (e.ai === 'boss_astronaut') {
          updateAstronautBoss(e, dt, state, bounds);
        } else if (e.isMiniBoss) {
          updateMiniBossAI(e, dt, state, bounds);
        } else {
          updateMobAI(e, dt, state, bounds);
        }
      }

      e.x = clamp(e.x, minX, maxX);
      e.y = clamp(e.y, bounds.minY, bounds.maxY);
    }

    // 软分离避免小怪重叠到同一像素
    applySoftSeparation(enemies, dt, bounds);
  }

  function getActiveBoss(state) {
    if (!state || !state.enemies) return null;
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (e && !e.dead && (e.isBoss || e.isMiniBoss)) return e;
    }
    return null;
  }

  global.QuestEnemies = {
    PRESETS: PRESETS,
    ALIASES: ALIASES,
    resolveEnemyType: resolveEnemyType,
    createEnemy: createEnemy,
    onEnemyDamaged: onEnemyDamaged,
    assignFlankSlots: assignFlankSlots,
    updateAll: updateAll,
    getActiveBoss: getActiveBoss
  };
})(window);
