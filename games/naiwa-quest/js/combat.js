(function (global) {
  'use strict';

  // =========================================================================
  // 2.5D 唱跳 Rap 战斗核心 (window.QuestCombat)
  // - 严格 2.5D 判定：同时检测 |dx| <= hitW、纵深 |dy| <= hitDepth、高度 z
  // - 「跳」4段舞步连招状态机 + 预输入缓冲 + 空中俯冲臀坠 + 顿帧 & 伤害飘字
  // - 「唱」空手干唱 + 6 档甜品武器差异化弹幕/技能实体池 + 耐久归0清怪爆裂
  // - 「Rap」100 气槽 + 22s CD + 9s 大笑模式觉醒 + 金色 RAP 节拍冲击波
  // =========================================================================

  var DEFAULTS = {
    LOGICAL_W: 960,
    LOGICAL_H: 540,
    LANE_MIN_Y: 276,
    LANE_MAX_Y: 498,
    GRAVITY: 1680,
    HIT_DEPTH: 42,
    COMBO_WINDOW: 0.42,
    INPUT_BUFFER: 0.22,
    COMBO_DECAY: 3.4,
    RAP_MAX_QI: 100,
    RAP_DURATION: 9.0,
    RAP_COOLDOWN: 22.0,
    RAP_MOVE_MULT: 1.35,
    RAP_ATK_SPEED_MULT: 1.45,
    RAP_DMG_MULT: 1.75,
    RAP_DMG_TAKEN_MULT: 0.55
  };

  // 默认 4 段舞步连招参数
  var DANCE_STEPS = [
    {
      step: 1,
      name: '滑步侧踢',
      duration: 0.24,
      activeStart: 0.055,
      activeEnd: 0.165,
      hitW: 86,
      hitDepth: 40,
      zMin: 0,
      zMax: 84,
      dmgMult: 0.95,
      qiGain: 7,
      lungeVx: 135,
      knockX: 92,
      launchZ: 0,
      hitStop: 0.036,
      shake: 2.5,
      color: '#FFE066'
    },
    {
      step: 2,
      name: '鬼步摆腿',
      duration: 0.26,
      activeStart: 0.065,
      activeEnd: 0.18,
      hitW: 94,
      hitDepth: 42,
      zMin: 0,
      zMax: 92,
      dmgMult: 1.12,
      qiGain: 8,
      lungeVx: 165,
      knockX: 118,
      launchZ: 95,
      hitStop: 0.040,
      shake: 3.2,
      color: '#FFC947'
    },
    {
      step: 3,
      name: '旋风霹雳踢',
      duration: 0.30,
      activeStart: 0.075,
      activeEnd: 0.215,
      hitW: 108,
      hitDepth: 45,
      zMin: 0,
      zMax: 104,
      dmgMult: 1.32,
      qiGain: 10,
      lungeVx: 185,
      knockX: 150,
      launchZ: 210,
      hitStop: 0.044,
      shake: 4.4,
      bothSides: true,
      color: '#FF9F43'
    },
    {
      step: 4,
      name: '大字跳终结',
      duration: 0.42,
      activeStart: 0.105,
      activeEnd: 0.28,
      hitW: 126,
      hitDepth: 48,
      zMin: 0,
      zMax: 136,
      dmgMult: 1.88,
      qiGain: 15,
      lungeVx: 220,
      leapVz: 315,
      knockX: 285,
      launchZ: 455,
      hitStop: 0.050,
      shake: 7.5,
      finisher: true,
      color: '#FF6B6B'
    }
  ];

  // 空手干唱 + 6 档甜品武器默认定义（优先合并 window.QuestConfig.WEAPONS）
  var DEFAULT_WEAPONS = {
    bare_hum: {
      id: 'bare_hum',
      name: '空手干唱',
      durability: 0,
      infinite: true,
      cd: 0.36,
      dmgMult: 0.85,
      qiGain: 5,
      color: '#FFE680',
      accent: '#FFF6CC',
      burstColor: '#FFE066'
    },
    ice_cream_cone: {
      id: 'ice_cream_cone',
      name: '甜筒冰激凌',
      durability: 14,
      infinite: false,
      cd: 0.34,
      dmgMult: 1.15,
      qiGain: 6,
      slowDuration: 3.2,
      slowFactor: 0.56,
      color: '#7CE8FF',
      accent: '#E0FAFF',
      burstColor: '#56D8FF'
    },
    donut_ring: {
      id: 'donut_ring',
      name: '彩虹甜甜圈',
      durability: 12,
      infinite: false,
      cd: 0.46,
      dmgMult: 1.04,
      qiGain: 5,
      color: '#FF85C0',
      accent: '#FFE58F',
      burstColor: '#FF6B9D'
    },
    croissant_wave: {
      id: 'croissant_wave',
      name: '黄金牛角包',
      durability: 12,
      infinite: false,
      cd: 0.44,
      dmgMult: 0.90,
      qiGain: 4,
      color: '#FFB84D',
      accent: '#FFF0B3',
      burstColor: '#FFA726'
    },
    burger_bass: {
      id: 'burger_bass',
      name: '重低音汉堡',
      durability: 10,
      infinite: false,
      cd: 0.56,
      dmgMult: 1.98,
      qiGain: 10,
      color: '#FFCA28',
      accent: '#FF7043',
      burstColor: '#FF9800'
    },
    boba_chord: {
      id: 'boba_chord',
      name: '珍珠奶茶和弦',
      durability: 11,
      infinite: false,
      cd: 0.50,
      dmgMult: 1.12,
      splashMult: 0.68,
      qiGain: 6,
      color: '#D4A373',
      accent: '#4A2C2A',
      burstColor: '#E6B88A'
    },
    popcorn_symphony: {
      id: 'popcorn_symphony',
      name: '爆米花交响曲',
      durability: 9,
      infinite: false,
      cd: 0.62,
      dmgMult: 1.18,
      qiGain: 6,
      color: '#FFF176',
      accent: '#FFCA28',
      burstColor: '#FFD54F'
    }
  };

  var _nextId = 1;
  function genId() {
    _nextId += 1;
    return _nextId;
  }

  function getTargetKey(target) {
    if (!target) return '';
    if (target.uid !== undefined && target.uid !== null) return target.uid;
    if (target._uid === undefined) target._uid = genId();
    return target._uid;
  }

  // 安全读取 window.QuestConfig
  function getCfg() {
    return global.QuestConfig || {};
  }

  function cfgNum(keys, fallback) {
    var cfg = getCfg();
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (typeof cfg[k] === 'number' && !isNaN(cfg[k])) return cfg[k];
      if (cfg.COMBAT && typeof cfg.COMBAT[k] === 'number' && !isNaN(cfg.COMBAT[k])) return cfg.COMBAT[k];
      if (cfg.RAP && typeof cfg.RAP[k] === 'number' && !isNaN(cfg.RAP[k])) return cfg.RAP[k];
      if (cfg.PLAYFIELD && typeof cfg.PLAYFIELD[k] === 'number' && !isNaN(cfg.PLAYFIELD[k])) return cfg.PLAYFIELD[k];
    }
    return fallback;
  }

  function getLaneBounds(state) {
    var minY = (state && typeof state.laneMinY === 'number')
      ? state.laneMinY
      : cfgNum(['LANE_MIN_Y', 'DEPTH_MIN_Y', 'WALK_MIN_Y', 'minY'], DEFAULTS.LANE_MIN_Y);
    var maxY = (state && typeof state.laneMaxY === 'number')
      ? state.laneMaxY
      : cfgNum(['LANE_MAX_Y', 'DEPTH_MAX_Y', 'WALK_MAX_Y', 'maxY'], DEFAULTS.LANE_MAX_Y);
    return { minY: minY, maxY: maxY };
  }

  function getGravity() {
    return cfgNum(['GRAVITY', 'gravity'], DEFAULTS.GRAVITY);
  }

  // 安全调用 window.QuestAudio（防并行开发期方法名缺失报错）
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

  function getWeaponSpec(weaponId) {
    var id = weaponId && DEFAULT_WEAPONS[weaponId] ? weaponId : 'bare_hum';
    var base = DEFAULT_WEAPONS[id];
    var cfg = getCfg();
    var ext = null;
    var table = cfg.DESSERTS || cfg.WEAPONS;
    if (table) {
      if (Array.isArray(table)) {
        for (var i = 0; i < table.length; i++) {
          if (table[i] && table[i].id === id) {
            ext = table[i];
            break;
          }
        }
      } else if (table[id]) {
        ext = table[id];
      }
    }
    if (!ext) return base;
    var dur = (typeof ext.durability === 'number' && isFinite(ext.durability)) ? ext.durability : base.durability;
    var cdVal = typeof ext.cd === 'number' ? ext.cd : (typeof ext.cooldown === 'number' ? ext.cooldown : base.cd);
    return {
      id: id,
      name: ext.name || base.name,
      durability: dur,
      infinite: typeof ext.infinite === 'boolean' ? ext.infinite : base.infinite,
      cd: cdVal,
      dmgMult: typeof ext.dmgMult === 'number' ? ext.dmgMult : base.dmgMult,
      splashMult: typeof ext.splashMult === 'number' ? ext.splashMult : base.splashMult,
      qiGain: typeof ext.qiGain === 'number' ? ext.qiGain : base.qiGain,
      slowDuration: typeof ext.slowDuration === 'number' ? ext.slowDuration : base.slowDuration,
      slowFactor: typeof ext.slowFactor === 'number' ? ext.slowFactor : base.slowFactor,
      color: ext.color || base.color,
      accent: ext.accent || base.accent,
      burstColor: ext.burstColor || base.burstColor
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function entityKey(e) {
    return e ? (e.uid != null ? e.uid : e.id) : 0;
  }

  // =========================================================================
  // 2.5D 判定铁律：水平 |dx| <= hitW + 纵深 |dy| <= hitDepth + 高度 z 重叠
  // =========================================================================
  function checkHit25D(box, target) {
    if (!box || !target || target.dead) return false;
    var tx = target.x || 0;
    var ty = target.y || 0;
    var tz = target.z || 0;
    var tRadius = typeof target.radius === 'number' ? target.radius : (target.size ? target.size * 0.36 : 24);
    var tHeight = typeof target.height === 'number' ? target.height : (target.size ? target.size * 0.85 : 68);

    // 1. 水平 X 判定
    var dx = tx - box.x;
    var hitW = (box.hitW || 60) + tRadius;
    if (box.directional && box.facing) {
      var backPad = typeof box.backPad === 'number' ? box.backPad : 18;
      var forwardDist = dx * box.facing;
      if (forwardDist < -(backPad + tRadius) || forwardDist > hitW) return false;
    } else {
      if (Math.abs(dx) > hitW) return false;
    }

    // 2. 纵深 Y 判定（2.5D 街机手感核心，默认 38~48px）
    var hitDepth = (typeof box.hitDepth === 'number' ? box.hitDepth : DEFAULTS.HIT_DEPTH) + (target.depthRadius || 10);
    if (Math.abs(ty - box.y) > hitDepth) return false;

    // 3. 高度 Z 判定（地面冲击波可通过跳跃躲避，空中连招可打浮空怪）
    var zMin = typeof box.zMin === 'number' ? box.zMin : -10;
    var zMax = typeof box.zMax === 'number' ? box.zMax : 110;
    if (tz + tHeight < zMin || tz > zMax) return false;

    return true;
  }

  // =========================================================================
  // 状态与玩家工厂
  // =========================================================================
  function createPlayer(opts) {
    var o = opts || {};
    var bounds = getLaneBounds();
    var maxHp = typeof o.maxHp === 'number' ? o.maxHp : cfgNum(['PLAYER_MAX_HP', 'playerMaxHp'], 260);
    var weaponId = o.weaponId && DEFAULT_WEAPONS[o.weaponId] ? o.weaponId : 'bare_hum';
    var wSpec = getWeaponSpec(weaponId);

    return {
      x: typeof o.x === 'number' ? o.x : 180,
      y: typeof o.y === 'number' ? o.y : Math.round((bounds.minY + bounds.maxY) * 0.52),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      radius: 26,
      depthRadius: 10,
      height: 74,
      hp: maxHp,
      maxHp: maxHp,
      atk: typeof o.atk === 'number' ? o.atk : cfgNum(['PLAYER_ATK', 'playerAtk'], 24),
      baseSpeed: typeof o.baseSpeed === 'number' ? o.baseSpeed : cfgNum(['PLAYER_SPEED', 'playerSpeed'], 240),
      depthSpeed: typeof o.depthSpeed === 'number' ? o.depthSpeed : cfgNum(['PLAYER_DEPTH_SPEED', 'playerDepthSpeed'], 158),
      jumpVel: typeof o.jumpVel === 'number' ? o.jumpVel : cfgNum(['PLAYER_JUMP_VEL', 'playerJumpVel'], 630),

      // 武器（甜品唱技）
      weaponId: wSpec.id,
      weaponDurability: wSpec.infinite ? 0 : wSpec.durability,
      weaponMaxDurability: wSpec.infinite ? 0 : wSpec.durability,
      singCd: 0,
      singAnimTimer: 0,

      // Rap 觉醒系统
      qi: 0,
      maxQi: cfgNum(['RAP_MAX_QI', 'maxQi'], DEFAULTS.RAP_MAX_QI),
      rapCd: 0,
      rapMaxCd: cfgNum(['RAP_COOLDOWN', 'rapCooldown'], DEFAULTS.RAP_COOLDOWN),
      rapTimer: 0,
      rapMaxDuration: cfgNum(['RAP_DURATION', 'rapDuration'], DEFAULTS.RAP_DURATION),
      rapActive: false,
      rapCastTimer: 0,
      rapAuraPhase: 0,

      // 「跳」4段舞步状态机 + 预输入 + 空中俯冲
      action: 'idle',
      comboStep: 0,
      comboWindowTimer: 0,
      actionTimer: 0,
      actionDuration: 0,
      actionElapsed: 0,
      attackId: 0,
      hitTargets: {},
      diveHangTimer: 0,
      diveAirHitId: 0,
      inputBuffer: { action: null, timer: 0 },

      // 受击 / 异常状态 / 外力
      invulnTimer: 0,
      hurtTimer: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowFactor: 1,
      pullVx: 0,
      pullVy: 0,
      dead: false,

      // 渲染动画表现字段
      animPhase: 0,
      squashX: 1,
      squashY: 1,
      stepWaveFired: false
    };
  }

  function createCombatState(opts) {
    var o = opts || {};
    var bounds = getLaneBounds(o);
    return {
      time: 0,
      hitStop: 0,
      shakeTimer: 0,
      shakeMag: 0,
      cameraX: 0,
      lockMinX: typeof o.lockMinX === 'number' ? o.lockMinX : 0,
      lockMaxX: typeof o.lockMaxX === 'number' ? o.lockMaxX : DEFAULTS.LOGICAL_W,
      laneMinY: bounds.minY,
      laneMaxY: bounds.maxY,
      stageIndex: o.stageIndex || 0,
      player: o.player || createPlayer(o.playerOpts),
      enemies: o.enemies || [],
      projectiles: [],
      hazards: [],
      effects: [],
      floatTexts: [],
      score: 0,
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      kills: 0
    };
  }

  function getPlayerBuffs(player) {
    var rapOn = !!(player && player.rapTimer > 0);
    var slowMult = (player && player.slowTimer > 0) ? (player.slowFactor || 0.58) : 1;
    return {
      rapActive: rapOn,
      moveMult: (rapOn ? DEFAULTS.RAP_MOVE_MULT : 1) * slowMult,
      atkSpeedMult: rapOn ? DEFAULTS.RAP_ATK_SPEED_MULT : 1,
      dmgMult: rapOn ? DEFAULTS.RAP_DMG_MULT : 1,
      dmgTakenMult: rapOn ? DEFAULTS.RAP_DMG_TAKEN_MULT : 1,
      superArmor: rapOn,
      freeDurability: rapOn
    };
  }

  function equipWeapon(player, weaponId, state) {
    if (!player) return false;
    var spec = getWeaponSpec(weaponId);
    player.weaponId = spec.id;
    player.weaponDurability = spec.infinite ? 0 : spec.durability;
    player.weaponMaxDurability = spec.infinite ? 0 : spec.durability;
    if (state) {
      addFloatText(state, player.x, player.y, (player.z || 0) + 84, '装备 ' + spec.name + '!', spec.color, 1.15);
      addEffect(state, {
        type: 'ring',
        x: player.x,
        y: player.y,
        z: 10,
        r: 16,
        maxR: 72,
        depthScale: 0.42,
        color: spec.color,
        life: 0.34,
        maxLife: 0.34
      });
    }
    callAudio(['playPickup', 'playLoot'], [spec.id]);
    return true;
  }

  // =========================================================================
  // 飘字、特效与震屏工具
  // =========================================================================
  function addFloatText(state, x, y, z, text, color, scale) {
    if (!state || !state.floatTexts) return;
    if (state.floatTexts.length > 64) state.floatTexts.shift();
    state.floatTexts.push({
      id: genId(),
      x: x + (Math.random() - 0.5) * 20,
      y: y,
      z: typeof z === 'number' ? z : 64,
      vz: 78 + Math.random() * 26,
      vx: (Math.random() - 0.5) * 26,
      text: String(text),
      color: color || '#FFFFFF',
      scale: scale || 1,
      life: 0.78,
      maxLife: 0.78
    });
  }

  function addEffect(state, fx) {
    if (!state || !state.effects || !fx) return;
    if (state.effects.length > 140) state.effects.shift();
    if (!fx.id) fx.id = genId();
    if (typeof fx.maxLife !== 'number') fx.maxLife = fx.life || 0.3;
    state.effects.push(fx);
  }

  function triggerHitStop(state, sec) {
    if (!state) return;
    // 顿帧控制在 35~50ms，避免卡顿感
    var clamped = clamp(sec || 0.04, 0.025, 0.065);
    if (clamped > (state.hitStop || 0)) {
      state.hitStop = clamped;
    }
  }

  function triggerShake(state, mag, dur) {
    if (!state) return;
    if ((mag || 0) >= (state.shakeMag || 0) * 0.7) {
      state.shakeMag = Math.max(state.shakeMag || 0, mag || 4);
      state.shakeTimer = Math.max(state.shakeTimer || 0, dur || 0.14);
    }
  }

  // =========================================================================
  // 伤害结算（含顿帧、飘字、气槽回充、Boss霸体/怪特色交互）
  // =========================================================================
  function applyHitToEnemy(state, enemy, opts) {
    if (!state || !enemy || enemy.dead) return 0;
    var player = state.player;
    var o = opts || {};
    var buffs = getPlayerBuffs(player);

    var rawDmg = typeof o.damage === 'number' ? o.damage : (player ? player.atk : 20);
    if (o.applyRapMult !== false && buffs.rapActive) {
      rawDmg *= buffs.dmgMult;
    }

    var finalDmg = Math.max(1, Math.round(rawDmg));
    var dmgMeta = {
      damage: finalDmg,
      blocked: false,
      shielded: false,
      reflectDamage: 0,
      label: ''
    };

    // 交由 QuestEnemies 处理怪物的特殊减伤/反伤（奶酪正面减伤、仙人掌反刺、焦糖护盾等）
    var Enemies = global.QuestEnemies;
    if (Enemies && typeof Enemies.onEnemyDamaged === 'function') {
      dmgMeta = Enemies.onEnemyDamaged(enemy, state, {
        damage: finalDmg,
        sourceX: typeof o.sourceX === 'number' ? o.sourceX : (player ? player.x : enemy.x),
        sourceY: typeof o.sourceY === 'number' ? o.sourceY : (player ? player.y : enemy.y),
        isMelee: !!o.isMelee,
        isAoE: !!o.isAoE,
        isFinisher: !!o.isFinisher,
        bypassFrontShield: !!o.bypassFrontShield,
        slowDuration: o.slowDuration || 0,
        slowFactor: o.slowFactor || 1
      }) || dmgMeta;
      finalDmg = Math.max(1, Math.round(dmgMeta.damage));
    } else if (o.slowDuration && o.slowDuration > 0) {
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, o.slowDuration);
      enemy.slowFactor = Math.min(enemy.slowFactor || 1, o.slowFactor || 0.58);
    }

    enemy.hp = Math.max(0, enemy.hp - finalDmg);
    enemy.hitFlash = 0.14;

    // 击退与浮空（Boss 霸体/技能期间免疫硬直，仍吃伤害）
    var dir = typeof o.knockDir === 'number' && o.knockDir !== 0
      ? o.knockDir
      : ((enemy.x >= (typeof o.sourceX === 'number' ? o.sourceX : (player ? player.x : 0))) ? 1 : -1);
    var armored = !!(enemy.superArmor || enemy.windupArmor || (enemy.isBoss && enemy.state !== 'idle' && enemy.state !== 'move'));

    if (!armored && !enemy.isBoss) {
      var kX = (typeof o.knockX === 'number' ? o.knockX : 85) * (enemy.knockResist ? (1 - enemy.knockResist) : 1);
      var lZ = (typeof o.launchZ === 'number' ? o.launchZ : 0) * (enemy.knockResist ? (1 - enemy.knockResist * 0.6) : 1);
      enemy.vx = dir * kX;
      if (lZ > 0) {
        enemy.vz = Math.max(enemy.vz || 0, lZ);
        if ((enemy.z || 0) <= 0) enemy.z = 2;
        enemy.juggled = true;
      }
      enemy.hurtTimer = Math.max(enemy.hurtTimer || 0, o.stun || 0.24);
      if (enemy.windupTimer > 0 && !enemy.superArmor) {
        enemy.windupTimer = 0;
        enemy.telegraph = null;
        enemy.state = 'hurt';
      }
    } else if (!enemy.isBoss && o.knockX) {
      enemy.vx = dir * (o.knockX * 0.25);
    }

    // 玩家连击与 Rap 气槽回复（大笑觉醒中不重复攒满，结束后快速再充）
    state.combo = (state.combo || 0) + 1;
    if (state.combo > (state.maxCombo || 0)) state.maxCombo = state.combo;
    state.comboTimer = DEFAULTS.COMBO_DECAY;
    if (player && !buffs.rapActive && o.qiGain) {
      player.qi = clamp((player.qi || 0) + o.qiGain, 0, player.maxQi || DEFAULTS.RAP_MAX_QI);
    }

    // 顿帧与震屏
    if (o.hitStop) triggerHitStop(state, o.hitStop);
    if (o.shake) triggerShake(state, o.shake, 0.12);

    // 伤害飘字与打击火花
    var textColor = o.textColor || (buffs.rapActive ? '#FFD700' : (o.isFinisher ? '#FF6B6B' : '#FFF7D6'));
    var textScale = o.isFinisher ? 1.35 : (buffs.rapActive ? 1.18 : 1.0);
    var prefix = o.isFinisher ? '💥' : (buffs.rapActive ? '♪' : '');
    addFloatText(state, enemy.x, enemy.y, (enemy.z || 0) + (enemy.height || 66) * 0.85, prefix + finalDmg, textColor, textScale);

    if (dmgMeta.label) {
      addFloatText(state, enemy.x, enemy.y, (enemy.z || 0) + (enemy.height || 66) + 22, dmgMeta.label, '#B8E9FF', 0.92);
    }

    addEffect(state, {
      type: 'hit_spark',
      x: enemy.x - dir * 10,
      y: enemy.y,
      z: (enemy.z || 0) + (enemy.height || 64) * 0.55,
      color: o.sparkColor || (buffs.rapActive ? '#FFD700' : '#FFF3B0'),
      size: o.isFinisher ? 34 : 22,
      life: 0.20,
      maxLife: 0.20
    });

    // 仙人掌反刺反馈
    if (dmgMeta.reflectDamage > 0 && player && !player.dead) {
      damagePlayer(state, dmgMeta.reflectDamage, enemy, -dir * 90, 0, { isReflect: true });
    }

    // 击杀结算
    if (enemy.hp <= 0) {
      enemy.dead = true;
      enemy.deathTimer = 0;
      enemy.telegraph = null;
      enemy.vx = dir * Math.max(160, o.knockX || 180);
      enemy.vz = Math.max(enemy.vz || 0, 260);
      state.kills = (state.kills || 0) + 1;
      state.score = (state.score || 0) + (enemy.score || (enemy.isBoss ? 1500 : (enemy.isMiniBoss ? 450 : 120)));
      addEffect(state, {
        type: 'ko_burst',
        x: enemy.x,
        y: enemy.y,
        z: (enemy.z || 0) + 34,
        color: enemy.isBoss ? '#FFD700' : '#FFAE42',
        r: 18,
        maxR: enemy.isBoss ? 150 : 76,
        life: enemy.isBoss ? 0.65 : 0.36,
        maxLife: enemy.isBoss ? 0.65 : 0.36
      });
      callAudio(['playEnemyDefeat', 'playKO', 'playHit'], [enemy.isBoss]);
    } else {
      callAudio(['playHit'], [!!o.isFinisher, buffs.rapActive]);
    }

    return finalDmg;
  }

  function damagePlayer(state, amount, source, knockX, knockZ, opts) {
    if (!state || !state.player) return false;
    var p = state.player;
    var o = opts || {};
    if (p.dead) return false;
    if (!o.ignoreInvuln && (p.invulnTimer > 0 || p.rapCastTimer > 0)) return false;

    var buffs = getPlayerBuffs(p);
    var finalDmg = Math.max(1, Math.round(amount * buffs.dmgTakenMult));
    p.hp = Math.max(0, p.hp - finalDmg);
    p.hitFlash = 0.22;

    if (buffs.superArmor) {
      // Rap 霸体：45% 减伤 + 不打断连招与移动
      p.invulnTimer = o.isReflect ? 0.35 : 0.42;
      addFloatText(state, p.x, p.y, p.z + 78, '-' + finalDmg + ' 霸体', '#FFD166', 0.95);
    } else {
      p.invulnTimer = o.isReflect ? 0.45 : 0.72;
      if (!o.isReflect) {
        p.hurtTimer = 0.26;
        p.action = 'hurt';
        p.comboStep = 0;
        p.comboWindowTimer = 0;
        if (knockX) p.vx = knockX;
        if (knockZ && knockZ > 0) {
          p.vz = Math.max(p.vz, knockZ);
          if (p.z <= 0) p.z = 2;
        }
      }
      addFloatText(state, p.x, p.y, p.z + 78, '-' + finalDmg, '#FF5C77', 1.1);
      triggerShake(state, o.isReflect ? 3 : 6, 0.16);
    }

    if (o.slowDuration && o.slowDuration > 0) {
      p.slowTimer = Math.max(p.slowTimer || 0, o.slowDuration);
      p.slowFactor = Math.min(p.slowFactor || 1, o.slowFactor || 0.58);
      addFloatText(state, p.x, p.y, p.z + 100, '❄ 冰霜减速!', '#7CE8FF', 0.95);
    }

    if (p.hp <= 0) {
      p.dead = true;
      p.action = 'dead';
      p.rapTimer = 0;
      p.rapActive = false;
    }

    callAudio(['playPlayerHurt', 'playHit'], [false]);
    return true;
  }

  // =========================================================================
  // Rap 模式觉醒 + 金色 RAP 节拍冲击波
  // =========================================================================
  function spawnRapBeatWave(state, x, y, z, facing, style) {
    if (!state || !state.player) return;
    var p = state.player;
    var words = ['RAP!', 'YO!', 'CHECK!', 'HAHA!', 'BEAT!'];
    var word = words[Math.floor(Math.random() * words.length)];

    state.projectiles.push({
      id: genId(),
      owner: 'player',
      kind: 'rap_beat_wave',
      x: x + facing * 26,
      y: y,
      z: z + 26,
      vx: facing * (style === 'sing' ? 660 : 540),
      vy: 0,
      vz: 0,
      facing: facing,
      radius: 34,
      hitW: 44,
      hitDepth: 48,
      zMin: -10,
      zMax: 120,
      pierce: true,
      damage: Math.round(p.atk * 0.72), // 再叠 Rap 的 +75% 伤害
      qiGain: 0,
      knockX: 110,
      launchZ: style === 'dive' ? 180 : 60,
      hitStop: 0.032,
      life: 0.52,
      maxLife: 0.52,
      color: '#FFD700',
      label: word,
      hitSet: {}
    });

    addEffect(state, {
      type: 'rap_ring',
      x: x,
      y: y,
      z: z + 24,
      r: 18,
      maxR: 92,
      depthScale: 0.44,
      color: '#FFD700',
      label: word,
      life: 0.28,
      maxLife: 0.28
    });
  }

  function triggerRap(state) {
    if (!state || !state.player) return false;
    var p = state.player;
    var maxQi = p.maxQi || DEFAULTS.RAP_MAX_QI;
    if (p.dead || p.qi < maxQi || p.rapCd > 0) return false;

    p.qi = 0;
    p.rapCd = p.rapMaxCd || DEFAULTS.RAP_COOLDOWN;
    p.rapTimer = p.rapMaxDuration || DEFAULTS.RAP_DURATION;
    p.rapActive = true;
    p.rapCastTimer = 0.28;
    p.hurtTimer = 0;
    p.squashX = 1.24;
    p.squashY = 0.80;

    callAudio(['playRapLaugh', 'playRap', 'playSkill'], ['rap']);

    // 觉醒瞬间震退身边敌人 + 清除周围敌方弹幕
    var shockBox = {
      x: p.x,
      y: p.y,
      hitW: 220,
      hitDepth: 96,
      zMin: -20,
      zMax: 180,
      directional: false
    };
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!e || e.dead) continue;
      if (checkHit25D(shockBox, e)) {
        var pushDir = e.x >= p.x ? 1 : -1;
        applyHitToEnemy(state, e, {
          damage: p.atk * 1.35,
          sourceX: p.x,
          sourceY: p.y,
          knockDir: pushDir,
          knockX: 310,
          launchZ: 240,
          hitStop: 0.048,
          shake: 8,
          isAoE: true,
          isFinisher: true,
          bypassFrontShield: true,
          applyRapMult: true,
          sparkColor: '#FFD700',
          textColor: '#FFE045'
        });
      }
    }

    // 震碎附近敌方弹幕
    for (var j = state.projectiles.length - 1; j >= 0; j--) {
      var pr = state.projectiles[j];
      if (pr.owner === 'enemy' && Math.abs(pr.x - p.x) <= 230 && Math.abs(pr.y - p.y) <= 105) {
        addEffect(state, {
          type: 'hit_spark',
          x: pr.x,
          y: pr.y,
          z: pr.z || 24,
          color: '#FFD700',
          size: 18,
          life: 0.18,
          maxLife: 0.18
        });
        state.projectiles.splice(j, 1);
      }
    }

    addEffect(state, {
      type: 'rap_awakening',
      x: p.x,
      y: p.y,
      z: p.z + 20,
      r: 24,
      maxR: 235,
      depthScale: 0.44,
      color: '#FFD700',
      life: 0.55,
      maxLife: 0.55
    });
    addFloatText(state, p.x, p.y, p.z + 96, '😂 大笑 RAP 觉醒!', '#FFD700', 1.45);
    triggerShake(state, 10, 0.28);
    return true;
  }

  // =========================================================================
  // 「跳」：4 段舞步连招 + 预输入缓冲 + 空中俯冲臀坠
  // =========================================================================
  function startDanceStep(state, nextStep) {
    var p = state.player;
    var stepData = DANCE_STEPS[clamp(nextStep, 1, 4) - 1];
    var buffs = getPlayerBuffs(p);
    var dur = stepData.duration / buffs.atkSpeedMult;

    p.action = 'dance';
    p.comboStep = stepData.step;
    p.actionDuration = dur;
    p.actionTimer = dur;
    p.actionElapsed = 0;
    p.comboWindowTimer = DEFAULTS.COMBO_WINDOW;
    p.attackId = genId();
    p.hitTargets = {};
    p.stepWaveFired = false;

    p.vx = p.facing * stepData.lungeVx * (buffs.rapActive ? 1.15 : 1);
    if (stepData.leapVz && p.z <= 4) {
      p.vz = stepData.leapVz;
      p.z = 2;
    }
    p.squashX = stepData.finisher ? 1.24 : 1.14;
    p.squashY = stepData.finisher ? 0.80 : 0.88;

    addEffect(state, {
      type: 'dance_arc',
      x: p.x + p.facing * 24,
      y: p.y,
      z: p.z + 34,
      facing: p.facing,
      step: stepData.step,
      radius: stepData.hitW * 0.72,
      color: buffs.rapActive ? '#FFD700' : stepData.color,
      life: dur * 0.75,
      maxLife: dur * 0.75
    });

    callAudio(['playDanceStep', 'playMelee', 'playSwing'], [stepData.step, buffs.rapActive]);
  }

  function startAirDive(state) {
    var p = state.player;
    p.action = 'dive';
    p.diveHangTimer = 0.065;
    p.diveAirHitId = genId();
    p.hitTargets = {};
    p.vx = p.facing * 125;
    p.vz = Math.max(0, p.vz * 0.2);
    p.squashX = 1.22;
    p.squashY = 0.78;
    addFloatText(state, p.x, p.y, p.z + 72, '臀坠!', '#FFE066', 0.98);
    callAudio(['playDiveStart', 'playJump'], []);
  }

  function triggerDance(state) {
    if (!state || !state.player) return false;
    var p = state.player;
    if (p.dead || p.hurtTimer > 0) return false;

    // 空中按「跳」触发俯冲臀坠（除非是大字跳终结起跳前半程）
    if (p.z > 24 && p.action !== 'dive' && !(p.action === 'dance' && p.comboStep === 4)) {
      startAirDive(state);
      return true;
    }

    // 当前正在出招：写入预输入缓冲，松弛衔接下一段
    if (p.action === 'dance' || p.action === 'sing' || p.action === 'dive') {
      p.inputBuffer.action = 'dance';
      p.inputBuffer.timer = DEFAULTS.INPUT_BUFFER;
      return true;
    }

    var nextStep = (p.comboWindowTimer > 0 && p.comboStep >= 1 && p.comboStep < 4) ? (p.comboStep + 1) : 1;
    startDanceStep(state, nextStep);
    return true;
  }

  function triggerJump(state) {
    if (!state || !state.player) return false;
    var p = state.player;
    if (p.dead || p.hurtTimer > 0) return false;
    if (p.z > 2) return false;
    p.vz = p.jumpVel || 630;
    p.z = 2;
    p.squashX = 0.84;
    p.squashY = 1.22;
    if (p.action === 'dance' && p.comboStep < 4) {
      p.action = 'idle';
      p.actionTimer = 0;
    }
    addEffect(state, {
      type: 'dust',
      x: p.x,
      y: p.y,
      z: 0,
      r: 12,
      maxR: 38,
      color: 'rgba(255,248,220,0.75)',
      life: 0.24,
      maxLife: 0.24
    });
    callAudio(['playJump'], []);
    return true;
  }

  // =========================================================================
  // 「唱」：空手干唱 + 6 档甜品差异化技能 + 耐久归 0 清怪爆裂
  // =========================================================================
  function triggerDessertBurst(state, brokenWeaponSpec) {
    var p = state.player;
    var spec = brokenWeaponSpec || getWeaponSpec(p.weaponId);

    addEffect(state, {
      type: 'dessert_burst',
      x: p.x,
      y: p.y,
      z: p.z + 24,
      r: 22,
      maxR: 295,
      depthScale: 0.42,
      color: spec.burstColor || '#FF85C0',
      accent: spec.accent || '#FFF6CC',
      weaponId: spec.id,
      life: 0.62,
      maxLife: 0.62
    });
    addFloatText(state, p.x, p.y, p.z + 96, '💥 ' + spec.name + ' 甜品大爆裂!', spec.burstColor || '#FFD54F', 1.38);
    triggerShake(state, 11, 0.30);
    triggerHitStop(state, 0.050);

    var burstBox = {
      x: p.x,
      y: p.y,
      hitW: 290,
      hitDepth: 118,
      zMin: -20,
      zMax: 180,
      directional: false
    };
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!e || e.dead) continue;
      if (checkHit25D(burstBox, e)) {
        var dir = e.x >= p.x ? 1 : -1;
        applyHitToEnemy(state, e, {
          damage: p.atk * 3.1,
          sourceX: p.x,
          sourceY: p.y,
          knockDir: dir,
          knockX: 320,
          launchZ: 380,
          qiGain: 4,
          hitStop: 0.048,
          isAoE: true,
          isFinisher: true,
          bypassFrontShield: true,
          sparkColor: spec.burstColor,
          textColor: spec.burstColor
        });
      }
    }

    // 清除爆裂范围内敌方弹幕
    for (var j = state.projectiles.length - 1; j >= 0; j--) {
      var pr = state.projectiles[j];
      if (pr.owner === 'enemy' && Math.abs(pr.x - p.x) <= 280 && Math.abs(pr.y - p.y) <= 120) {
        state.projectiles.splice(j, 1);
      }
    }

    // 切回空手干唱
    p.weaponId = 'bare_hum';
    p.weaponDurability = 0;
    p.weaponMaxDurability = 0;
    callAudio(['playWeaponBreak', 'playDessertBurst', 'playBarrelBoom'], [spec.id]);
  }

  function findNearestEnemies(state, originX, originY, count, maxDist) {
    var list = [];
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!e || e.dead) continue;
      var dx = e.x - originX;
      var dy = (e.y - originY) * 1.65;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (!maxDist || d <= maxDist) {
        list.push({ enemy: e, dist: d });
      }
    }
    list.sort(function (a, b) { return a.dist - b.dist; });
    var out = [];
    for (var k = 0; k < Math.min(count, list.length); k++) out.push(list[k].enemy);
    return out;
  }

  function spawnSingSkill(state, spec) {
    var p = state.player;
    var f = p.facing;
    var ox = p.x + f * 30;
    var oy = p.y;
    var oz = p.z + 36;
    var baseDmg = p.atk * spec.dmgMult;

    if (spec.id === 'bare_hum') {
      // 空手干唱：清晰金色小音符波
      state.projectiles.push({
        id: genId(),
        owner: 'player',
        kind: 'bare_hum',
        x: ox,
        y: oy,
        z: oz,
        vx: f * 520,
        vy: 0,
        vz: 0,
        facing: f,
        radius: 18,
        hitW: 26,
        hitDepth: 40,
        zMin: -10,
        zMax: 100,
        pierce: false,
        damage: baseDmg,
        qiGain: spec.qiGain,
        knockX: 72,
        launchZ: 0,
        hitStop: 0.035,
        life: 0.68,
        maxLife: 0.68,
        color: spec.color,
        hitSet: {}
      });
    } else if (spec.id === 'ice_cream_cone') {
      // 甜筒冰激凌：双发减速冰音符
      for (var ic = 0; ic < 2; ic++) {
        state.projectiles.push({
          id: genId(),
          owner: 'player',
          kind: 'ice_note',
          x: ox - f * (ic * 16),
          y: oy + (ic === 0 ? -9 : 9),
          z: oz + (ic === 0 ? 4 : -4),
          vx: f * (585 - ic * 45),
          vy: (ic === 0 ? -18 : 18),
          vz: 0,
          facing: f,
          radius: 18,
          hitW: 26,
          hitDepth: 42,
          zMin: -10,
          zMax: 105,
          pierce: false,
          damage: baseDmg * 0.72,
          qiGain: Math.ceil(spec.qiGain * 0.6),
          knockX: 68,
          launchZ: 0,
          hitStop: 0.036,
          slowDuration: spec.slowDuration || 3.2,
          slowFactor: spec.slowFactor || 0.56,
          life: 0.85,
          maxLife: 0.85,
          color: spec.color,
          accent: spec.accent,
          hitSet: {}
        });
      }
    } else if (spec.id === 'donut_ring') {
      // 彩虹甜甜圈：三回旋穿透环（去程+回程各可命中一次）
      var angles = [-0.22, 0, 0.22];
      for (var d = 0; d < angles.length; d++) {
        var ang = angles[d];
        state.projectiles.push({
          id: genId(),
          owner: 'player',
          kind: 'donut_ring',
          x: ox,
          y: oy + d * 4 - 4,
          z: oz,
          vx: f * Math.cos(ang) * 590,
          vy: Math.sin(ang) * 230,
          vz: 0,
          facing: f,
          radius: 22,
          hitW: 30,
          hitDepth: 42,
          zMin: -10,
          zMax: 110,
          pierce: true,
          boomerang: true,
          returning: false,
          returnTime: 0.42,
          age: 0,
          spin: d * 1.4,
          damage: baseDmg * 0.76,
          qiGain: 3,
          knockX: 84,
          launchZ: 40,
          hitStop: 0.036,
          life: 1.25,
          maxLife: 1.25,
          color: spec.color,
          accent: spec.accent,
          hitSet: {}
        });
      }
    } else if (spec.id === 'croissant_wave') {
      // 黄金牛角包：五连扇形月牙波
      var spreads = [-0.42, -0.21, 0, 0.21, 0.42];
      for (var c = 0; c < spreads.length; c++) {
        var sp = spreads[c];
        state.projectiles.push({
          id: genId(),
          owner: 'player',
          kind: 'croissant_wave',
          x: ox,
          y: oy,
          z: oz,
          vx: f * Math.cos(sp) * 550,
          vy: Math.sin(sp) * 265,
          vz: 0,
          facing: f,
          radius: 20,
          hitW: 28,
          hitDepth: 38,
          zMin: -10,
          zMax: 105,
          pierce: false,
          damage: baseDmg,
          qiGain: 3,
          knockX: 110,
          launchZ: 60,
          hitStop: 0.036,
          life: 0.72,
          maxLife: 0.72,
          color: spec.color,
          accent: spec.accent,
          hitSet: {}
        });
      }
    } else if (spec.id === 'burger_bass') {
      // 重低音汉堡：宽幅芝士贯穿炮
      state.projectiles.push({
        id: genId(),
        owner: 'player',
        kind: 'burger_bass',
        x: ox + f * 18,
        y: oy,
        z: oz - 4,
        vx: f * 640,
        vy: 0,
        vz: 0,
        facing: f,
        radius: 42,
        hitW: 66,
        hitDepth: 56,
        zMin: -10,
        zMax: 125,
        pierce: true,
        damage: baseDmg,
        qiGain: spec.qiGain,
        knockX: 230,
        launchZ: 170,
        hitStop: 0.046,
        bypassFrontShield: true,
        life: 0.92,
        maxLife: 0.92,
        color: spec.color,
        accent: spec.accent,
        hitSet: {}
      });
      triggerShake(state, 5.5, 0.16);
    } else if (spec.id === 'boba_chord') {
      // 珍珠奶茶和弦：3 颗追踪珍珠 + 命中圈爆
      var targets = findNearestEnemies(state, p.x, p.y, 3, 620);
      for (var b = 0; b < 3; b++) {
        var tgt = targets.length > 0 ? targets[b % targets.length] : null;
        state.projectiles.push({
          id: genId(),
          owner: 'player',
          kind: 'boba_chord',
          x: ox,
          y: oy + (b - 1) * 18,
          z: oz + (b === 1 ? 10 : -4),
          vx: f * 410,
          vy: (b - 1) * 95,
          vz: 0,
          facing: f,
          homing: true,
          homingTarget: tgt,
          homingSpeed: 490,
          homingTurn: 6.2,
          radius: 16,
          hitW: 24,
          hitDepth: 40,
          zMin: -10,
          zMax: 120,
          pierce: false,
          explodeRadius: 74,
          explodeDepth: 48,
          splashDamage: p.atk * (spec.splashMult || 0.68),
          damage: baseDmg,
          qiGain: 4,
          knockX: 90,
          launchZ: 85,
          hitStop: 0.038,
          life: 1.35,
          maxLife: 1.35,
          color: spec.color,
          accent: spec.accent,
          hitSet: {}
        });
      }
    } else if (spec.id === 'popcorn_symphony') {
      // 爆米花交响曲：敌脚 3 轮连爆黄金音柱
      var near = findNearestEnemies(state, p.x, p.y, 3, 640);
      var bounds = getLaneBounds(state);
      for (var wave = 0; wave < 3; wave++) {
        var chosen = near.length > 0 ? near[wave % near.length] : null;
        var px = chosen
          ? chosen.x + (wave === 0 ? 0 : (Math.random() - 0.5) * 44)
          : clamp(p.x + f * (145 + wave * 105), state.lockMinX + 40, state.lockMaxX - 40);
        var py = chosen
          ? clamp(chosen.y + (wave === 0 ? 0 : (Math.random() - 0.5) * 28), bounds.minY, bounds.maxY)
          : clamp(p.y + (wave - 1) * 32, bounds.minY, bounds.maxY);

        state.hazards.push({
          id: genId(),
          owner: 'player',
          kind: 'popcorn_pillar',
          x: px,
          y: py,
          z: 0,
          r: 62,
          depthR: 46,
          delay: 0.08 + wave * 0.22,
          maxDelay: 0.08 + wave * 0.22,
          activeDur: 0.28,
          triggered: false,
          damage: baseDmg,
          qiGain: 4,
          knockX: 115,
          launchZ: 265,
          color: spec.color,
          accent: spec.accent,
          hitSet: {}
        });
      }
    }
  }

  function triggerSing(state) {
    if (!state || !state.player) return false;
    var p = state.player;
    if (p.dead || p.hurtTimer > 0) return false;

    if (p.singCd > 0) {
      p.inputBuffer.action = 'sing';
      p.inputBuffer.timer = DEFAULTS.INPUT_BUFFER;
      return false;
    }

    var buffs = getPlayerBuffs(p);
    var spec = getWeaponSpec(p.weaponId);

    p.singCd = (spec.cd || 0.38) / buffs.atkSpeedMult;
    p.singAnimTimer = 0.24 / buffs.atkSpeedMult;
    if (p.action === 'idle' || p.action === 'move') {
      p.action = 'sing';
      p.actionDuration = p.singAnimTimer;
      p.actionTimer = p.singAnimTimer;
      p.actionElapsed = 0;
    }
    p.squashX = 0.90;
    p.squashY = 1.16;

    spawnSingSkill(state, spec);

    // Rap 模式下「唱」同样追加金色 RAP 节拍冲击波
    if (buffs.rapActive) {
      spawnRapBeatWave(state, p.x, p.y, p.z, p.facing, 'sing');
    }

    callAudio(['playSing', 'playShoot', 'playSkill'], [spec.id, buffs.rapActive]);

    // 消耗 1 点耐久（Rap 模式下不消耗耐久！）
    if (!spec.infinite && !buffs.freeDurability) {
      p.weaponDurability = Math.max(0, (p.weaponDurability || 1) - 1);
      if (p.weaponDurability <= 0) {
        triggerDessertBurst(state, spec);
      }
    }
    return true;
  }

  // =========================================================================
  // 每帧更新：玩家动作、物理、弹幕实体池、技能区域与特效
  // =========================================================================
  function updatePlayer(state, dt, input) {
    var p = state.player;
    if (!p || p.dead) return;
    var inp = input || {};
    var buffs = getPlayerBuffs(p);
    var gravity = getGravity();
    var bounds = getLaneBounds(state);

    // 计时器递减
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.singCd > 0) p.singCd = Math.max(0, p.singCd - dt);
    if (p.singAnimTimer > 0) p.singAnimTimer = Math.max(0, p.singAnimTimer - dt);
    if (p.rapCastTimer > 0) p.rapCastTimer = Math.max(0, p.rapCastTimer - dt);
    if (p.rapCd > 0) p.rapCd = Math.max(0, p.rapCd - dt);
    if (p.slowTimer > 0) {
      p.slowTimer = Math.max(0, p.slowTimer - dt);
      if (p.slowTimer <= 0) p.slowFactor = 1;
    }

    // Rap 觉醒持续时间
    if (p.rapTimer > 0) {
      p.rapTimer = Math.max(0, p.rapTimer - dt);
      p.rapActive = p.rapTimer > 0;
      p.rapAuraPhase += dt * 11;
      if (!p.rapActive) {
        addFloatText(state, p.x, p.y, p.z + 82, '大笑余韵结束', '#FFE082', 0.92);
      }
    } else {
      p.rapActive = false;
    }

    // 预输入缓冲计时
    if (p.inputBuffer.timer > 0) {
      p.inputBuffer.timer = Math.max(0, p.inputBuffer.timer - dt);
      if (p.inputBuffer.timer <= 0) p.inputBuffer.action = null;
    }

    // 弹性复位
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

    // 连招衔接窗口（非出招时倒计时）
    if (p.action !== 'dance' && p.comboWindowTimer > 0) {
      p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
      if (p.comboWindowTimer <= 0) p.comboStep = 0;
    }

    // 读取方向输入（-1..1）
    var mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (typeof inp.axisX === 'number' && Math.abs(inp.axisX) > 0.05) mx = clamp(inp.axisX, -1, 1);
    if (typeof inp.axisY === 'number' && Math.abs(inp.axisY) > 0.05) my = clamp(inp.axisY, -1, 1);

    // 受击硬直状态
    if (p.hurtTimer > 0) {
      p.vx *= Math.pow(0.02, dt);
      p.vy *= Math.pow(0.02, dt);
    } else if (p.action === 'dive') {
      // 空中俯冲臀坠
      if (p.diveHangTimer > 0) {
        p.diveHangTimer -= dt;
        p.vz = 0;
      } else {
        p.vz = -960;
      }
      // 下落沿途轻微压伤
      var airBox = {
        x: p.x,
        y: p.y,
        hitW: 46,
        hitDepth: 42,
        zMin: Math.max(0, p.z - 22),
        zMax: p.z + 52,
        directional: false
      };
      for (var ai = 0; ai < state.enemies.length; ai++) {
        var ae = state.enemies[ai];
        var aeKey = getTargetKey(ae);
        if (!ae || ae.dead || p.hitTargets[aeKey]) continue;
        if (checkHit25D(airBox, ae)) {
          p.hitTargets[aeKey] = true;
          applyHitToEnemy(state, ae, {
            damage: p.atk * 0.9,
            sourceX: p.x,
            sourceY: p.y,
            knockX: 80,
            launchZ: 120,
            qiGain: 5,
            hitStop: 0.035,
            isMelee: true,
            bypassFrontShield: true
          });
        }
      }
    } else if (p.action === 'dance') {
      p.actionElapsed += dt;
      p.actionTimer -= dt;
      var stepData = DANCE_STEPS[clamp(p.comboStep, 1, 4) - 1];
      var speedScale = buffs.atkSpeedMult;
      var actStart = stepData.activeStart / speedScale;
      var actEnd = stepData.activeEnd / speedScale;

      // 出招期水平减速、允许极微弱纵深微调
      p.vx *= Math.pow(0.015, dt);
      p.vy = my * p.depthSpeed * 0.35 * buffs.moveMult;

      // 判定有效帧
      if (p.actionElapsed >= actStart && p.actionElapsed <= actEnd) {
        if (buffs.rapActive && !p.stepWaveFired) {
          p.stepWaveFired = true;
          spawnRapBeatWave(state, p.x, p.y, p.z, p.facing, 'dance');
        }
        var meleeBox = {
          x: p.x,
          y: p.y,
          hitW: stepData.hitW,
          hitDepth: stepData.hitDepth,
          zMin: p.z + stepData.zMin - 8,
          zMax: p.z + stepData.zMax,
          facing: p.facing,
          directional: !stepData.bothSides,
          backPad: stepData.bothSides ? stepData.hitW * 0.72 : 22
        };
        for (var ei = 0; ei < state.enemies.length; ei++) {
          var en = state.enemies[ei];
          var enKey = getTargetKey(en);
          if (!en || en.dead || p.hitTargets[enKey]) continue;
          if (checkHit25D(meleeBox, en)) {
            p.hitTargets[enKey] = true;
            applyHitToEnemy(state, en, {
              damage: p.atk * stepData.dmgMult,
              sourceX: p.x,
              sourceY: p.y,
              knockDir: stepData.bothSides ? (en.x >= p.x ? 1 : -1) : p.facing,
              knockX: stepData.knockX,
              launchZ: stepData.launchZ,
              qiGain: stepData.qiGain,
              hitStop: stepData.hitStop,
              shake: stepData.shake,
              isMelee: true,
              isFinisher: !!stepData.finisher,
              sparkColor: stepData.color
            });
          }
        }
      }

      if (p.actionTimer <= 0) {
        p.action = 'idle';
        p.actionTimer = 0;
        if (p.comboStep >= 4) {
          p.comboStep = 0;
          p.comboWindowTimer = 0;
        }
        // 消费预输入缓冲
        if (p.inputBuffer.action === 'dance' && p.inputBuffer.timer > 0) {
          p.inputBuffer.action = null;
          p.inputBuffer.timer = 0;
          if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
          var next = (p.comboWindowTimer > 0 && p.comboStep >= 1 && p.comboStep < 4) ? (p.comboStep + 1) : 1;
          startDanceStep(state, next);
        } else if (p.inputBuffer.action === 'sing' && p.inputBuffer.timer > 0) {
          p.inputBuffer.action = null;
          p.inputBuffer.timer = 0;
          triggerSing(state);
        }
      }
    } else {
      // 自由移动 / 唱后摇
      if (p.action === 'sing') {
        p.actionTimer -= dt;
        if (p.actionTimer <= 0) p.action = 'idle';
      }
      var moveFactor = p.action === 'sing' ? 0.55 : 1.0;
      p.vx = mx * p.baseSpeed * buffs.moveMult * moveFactor;
      p.vy = my * p.depthSpeed * buffs.moveMult * moveFactor;
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      if (p.action !== 'sing') {
        p.action = (Math.abs(mx) > 0.05 || Math.abs(my) > 0.05) ? 'move' : 'idle';
      }
      if (p.action === 'move') {
        p.animPhase += dt * (buffs.rapActive ? 13 : 9.5);
      } else {
        p.animPhase += dt * 4.0;
      }

      // 消费唱预输入
      if (p.inputBuffer.action === 'sing' && p.inputBuffer.timer > 0 && p.singCd <= 0) {
        p.inputBuffer.action = null;
        p.inputBuffer.timer = 0;
        triggerSing(state);
      }
    }

    // 施加外力（例如奶茶漩涡缓吸）并衰减
    var totalVx = p.vx + (p.pullVx || 0);
    var totalVy = p.vy + (p.pullVy || 0);
    p.pullVx = 0;
    p.pullVy = 0;

    p.x += totalVx * dt;
    p.y += totalVy * dt;

    // 垂直高度 Z 物理
    if (p.z > 0 || p.vz !== 0) {
      if (!(p.action === 'dive' && p.diveHangTimer > 0)) {
        p.vz -= gravity * dt;
      }
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = 0;
        var wasDive = (p.action === 'dive');
        p.vz = 0;
        if (wasDive) {
          // 俯冲臀坠落地冲击波！
          p.action = 'idle';
          p.squashX = 1.32;
          p.squashY = 0.70;
          triggerShake(state, 7.5, 0.18);
          callAudio(['playDiveLand', 'playGroundSlam', 'playHit'], [true]);

          addEffect(state, {
            type: 'dive_slam',
            x: p.x,
            y: p.y,
            z: 2,
            r: 20,
            maxR: 142,
            depthScale: 0.42,
            color: buffs.rapActive ? '#FFD700' : '#FFAE42',
            life: 0.34,
            maxLife: 0.34
          });

          var slamBox = {
            x: p.x,
            y: p.y,
            hitW: 142,
            hitDepth: 54,
            zMin: -10,
            zMax: 110,
            directional: false
          };
          for (var si = 0; si < state.enemies.length; si++) {
            var se = state.enemies[si];
            if (!se || se.dead) continue;
            if (checkHit25D(slamBox, se)) {
              applyHitToEnemy(state, se, {
                damage: p.atk * 1.68,
                sourceX: p.x,
                sourceY: p.y,
                knockDir: se.x >= p.x ? 1 : -1,
                knockX: 230,
                launchZ: 350,
                qiGain: 10,
                hitStop: 0.048,
                shake: 6.5,
                isAoE: true,
                isFinisher: true,
                bypassFrontShield: true,
                sparkColor: '#FFD54F'
              });
            }
          }
          if (buffs.rapActive) {
            spawnRapBeatWave(state, p.x, p.y, 0, p.facing, 'dive');
            spawnRapBeatWave(state, p.x, p.y, 0, -p.facing, 'dive');
          }
        } else {
          p.squashX = 1.14;
          p.squashY = 0.86;
        }
      }
    }

    // 边界约束
    var minX = (typeof state.lockMinX === 'number' ? state.lockMinX : 0) + 28;
    var maxX = (typeof state.lockMaxX === 'number' ? state.lockMaxX : DEFAULTS.LOGICAL_W) - 28;
    p.x = clamp(p.x, minX, maxX);
    p.y = clamp(p.y, bounds.minY, bounds.maxY);
  }

  function spawnBobaExplosion(state, pr) {
    addEffect(state, {
      type: 'boba_burst',
      x: pr.x,
      y: pr.y,
      z: pr.z || 18,
      r: 14,
      maxR: pr.explodeRadius || 74,
      depthScale: 0.44,
      color: pr.color || '#D4A373',
      accent: pr.accent || '#4A2C2A',
      life: 0.30,
      maxLife: 0.30
    });
    var splashBox = {
      x: pr.x,
      y: pr.y,
      hitW: pr.explodeRadius || 74,
      hitDepth: pr.explodeDepth || 48,
      zMin: -10,
      zMax: 120,
      directional: false
    };
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!e || e.dead || pr.hitSet[getTargetKey(e)]) continue;
      if (checkHit25D(splashBox, e)) {
        applyHitToEnemy(state, e, {
          damage: pr.splashDamage || pr.damage * 0.65,
          sourceX: pr.x,
          sourceY: pr.y,
          knockDir: e.x >= pr.x ? 1 : -1,
          knockX: 95,
          launchZ: 90,
          qiGain: 2,
          hitStop: 0.032,
          isAoE: true,
          bypassFrontShield: true,
          sparkColor: '#E6B88A'
        });
      }
    }
  }

  function updateProjectiles(state, dt) {
    var list = state.projectiles;
    var p = state.player;
    var gravity = getGravity();
    var bounds = getLaneBounds(state);

    for (var i = list.length - 1; i >= 0; i--) {
      var pr = list[i];
      pr.life -= dt;
      pr.age = (pr.age || 0) + dt;
      if (pr.spin !== undefined) pr.spin += dt * 16;

      // 彩虹甜甜圈回旋逻辑
      if (pr.boomerang) {
        if (!pr.returning && pr.age >= pr.returnTime) {
          pr.returning = true;
          pr.hitSet = {}; // 回程可再次穿透造成二段伤害！
        }
        if (pr.returning && p) {
          var rdx = p.x - pr.x;
          var rdy = p.y - pr.y;
          var rdist = Math.sqrt(rdx * rdx + rdy * rdy) || 1;
          pr.vx += (rdx / rdist) * 1950 * dt;
          pr.vy += (rdy / rdist) * 1150 * dt;
          var spd = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy);
          if (spd > 680) {
            pr.vx = (pr.vx / spd) * 680;
            pr.vy = (pr.vy / spd) * 680;
          }
          if (rdist < 34) {
            list.splice(i, 1);
            continue;
          }
        }
      }

      // 珍珠奶茶和弦追踪逻辑
      if (pr.homing && pr.owner === 'player') {
        var tgt = pr.homingTarget;
        if (!tgt || tgt.dead) {
          var found = findNearestEnemies(state, pr.x, pr.y, 1, 560);
          tgt = found.length > 0 ? found[0] : null;
          pr.homingTarget = tgt;
        }
        if (tgt && !tgt.dead) {
          var hdx = tgt.x - pr.x;
          var hdy = tgt.y - pr.y;
          var hdz = ((tgt.z || 0) + 34) - (pr.z || 34);
          var hdist = Math.sqrt(hdx * hdx + hdy * hdy) || 1;
          var desiredVx = (hdx / hdist) * (pr.homingSpeed || 480);
          var desiredVy = (hdy / hdist) * (pr.homingSpeed || 480) * 0.72;
          var turn = Math.min(1, dt * (pr.homingTurn || 6));
          pr.vx += (desiredVx - pr.vx) * turn;
          pr.vy += (desiredVy - pr.vy) * turn;
          pr.z = (pr.z || 34) + hdz * Math.min(1, dt * 4);
        }
      }

      // 环绕行星弹幕（宇航员二阶段）
      if (pr.orbitHost) {
        var host = pr.orbitHost;
        if (host.dead) {
          pr.orbitHost = null;
        } else if (pr.orbitTime > 0) {
          pr.orbitTime -= dt;
          pr.orbitAngle += (pr.orbitSpeed || 3.4) * dt;
          pr.orbitR += (pr.orbitExpand || 26) * dt;
          pr.x = host.x + Math.cos(pr.orbitAngle) * pr.orbitR;
          pr.y = clamp(host.y + Math.sin(pr.orbitAngle) * pr.orbitR * 0.44, bounds.minY, bounds.maxY);
          pr.z = (host.z || 0) + 46 + Math.sin(pr.orbitAngle * 2) * 14;
          if (pr.orbitTime <= 0) {
            // 释放向外直飞
            pr.vx = Math.cos(pr.orbitAngle) * 340;
            pr.vy = Math.sin(pr.orbitAngle) * 155;
            pr.orbitHost = null;
          }
        }
      }

      // 抛物线弹幕（如汉堡王芝士三连抛射）
      if (pr.parabolic) {
        pr.vz -= (pr.gravity || gravity * 0.78) * dt;
        pr.z += pr.vz * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.z <= 0) {
          pr.z = 0;
          if (typeof pr.onLand === 'function') {
            pr.onLand(state, pr);
          }
          list.splice(i, 1);
          continue;
        }
      } else if (!pr.orbitHost) {
        pr.x += (pr.vx || 0) * dt;
        pr.y += (pr.vy || 0) * dt;
        if (pr.vz) pr.z = Math.max(0, (pr.z || 0) + pr.vz * dt);
      }

      // 碰撞检测
      if (pr.owner === 'player') {
        var hitAny = false;
        var pBox = {
          x: pr.x,
          y: pr.y,
          hitW: pr.hitW || pr.radius || 24,
          hitDepth: pr.hitDepth || 42,
          zMin: typeof pr.zMin === 'number' ? pr.zMin : -10,
          zMax: typeof pr.zMax === 'number' ? pr.zMax : 120,
          directional: false
        };
        for (var ei = 0; ei < state.enemies.length; ei++) {
          var e = state.enemies[ei];
          var eKey = getTargetKey(e);
          if (!e || e.dead || (pr.hitSet && pr.hitSet[eKey])) continue;
          if (checkHit25D(pBox, e)) {
            if (pr.hitSet) pr.hitSet[eKey] = true;
            hitAny = true;
            applyHitToEnemy(state, e, {
              damage: pr.damage,
              sourceX: pr.x,
              sourceY: pr.y,
              knockDir: pr.vx >= 0 ? 1 : -1,
              knockX: pr.knockX || 85,
              launchZ: pr.launchZ || 0,
              qiGain: pr.qiGain || 0,
              hitStop: pr.hitStop || 0.035,
              slowDuration: pr.slowDuration || 0,
              slowFactor: pr.slowFactor || 1,
              bypassFrontShield: !!pr.bypassFrontShield,
              sparkColor: pr.color,
              textColor: pr.kind === 'ice_note' ? '#7CE8FF' : (pr.kind === 'rap_beat_wave' ? '#FFD700' : '#FFF7D6')
            });
            if (!pr.pierce) break;
          }
        }
        if (hitAny && !pr.pierce) {
          if (pr.kind === 'boba_chord') spawnBobaExplosion(state, pr);
          list.splice(i, 1);
          continue;
        }
      } else if (pr.owner === 'enemy' && p && !p.dead) {
        var eBox = {
          x: pr.x,
          y: pr.y,
          hitW: pr.hitW || pr.radius || 20,
          hitDepth: pr.hitDepth || 36,
          zMin: typeof pr.zMin === 'number' ? pr.zMin : Math.max(-10, (pr.z || 0) - 24),
          zMax: typeof pr.zMax === 'number' ? pr.zMax : (pr.z || 28) + 44,
          directional: false
        };
        if (checkHit25D(eBox, p)) {
          damagePlayer(state, pr.damage || 14, pr, (pr.vx >= 0 ? 1 : -1) * (pr.knockX || 120), pr.knockZ || 0, {
            slowDuration: pr.slowDuration || 0,
            slowFactor: pr.slowFactor || 1
          });
          if (!pr.pierce) {
            list.splice(i, 1);
            continue;
          }
        }
      }

      if (pr.life <= 0) {
        if (pr.owner === 'player' && pr.kind === 'boba_chord') {
          spawnBobaExplosion(state, pr);
        }
        list.splice(i, 1);
      }
    }
  }

  function updateHazards(state, dt) {
    var list = state.hazards;
    var p = state.player;

    for (var i = list.length - 1; i >= 0; i--) {
      var h = list[i];

      // 1. 爆米花交响曲黄金音柱（玩家技能）
      if (h.kind === 'popcorn_pillar') {
        if (!h.triggered) {
          h.delay -= dt;
          if (h.delay <= 0) {
            h.triggered = true;
            triggerShake(state, 4.5, 0.12);
            callAudio(['playPopcornPop', 'playHit'], [true]);
            var pillarBox = {
              x: h.x,
              y: h.y,
              hitW: h.r || 62,
              hitDepth: h.depthR || 46,
              zMin: -10,
              zMax: 160,
              directional: false
            };
            for (var ei = 0; ei < state.enemies.length; ei++) {
              var en = state.enemies[ei];
              var enKey = getTargetKey(en);
              if (!en || en.dead || h.hitSet[enKey]) continue;
              if (checkHit25D(pillarBox, en)) {
                h.hitSet[enKey] = true;
                applyHitToEnemy(state, en, {
                  damage: h.damage,
                  sourceX: h.x,
                  sourceY: h.y,
                  knockDir: en.x >= h.x ? 1 : -1,
                  knockX: h.knockX || 110,
                  launchZ: h.launchZ || 265,
                  qiGain: h.qiGain || 4,
                  hitStop: 0.038,
                  isAoE: true,
                  bypassFrontShield: true,
                  sparkColor: '#FFD54F',
                  textColor: '#FFF176'
                });
              }
            }
          }
        } else {
          h.activeDur -= dt;
          if (h.activeDur <= 0) list.splice(i, 1);
        }
        continue;
      }

      // 2. 延时红圈轰炸（爆米花小Boss / 宇航员零食陨石雨）
      if (h.kind === 'delayed_bomb' || h.kind === 'snack_meteor') {
        if (!h.triggered) {
          h.delay -= dt;
          h.progress = 1 - clamp(h.delay / (h.maxDelay || 1), 0, 1);
          if (h.delay <= 0) {
            h.triggered = true;
            h.activeDur = h.activeDur || 0.30;
            triggerShake(state, h.kind === 'snack_meteor' ? 7 : 5, 0.16);
            callAudio(['playBarrelBoom', 'playGroundSlam', 'playHit'], [true]);
            if (p && !p.dead) {
              var bBox = {
                x: h.x,
                y: h.y,
                hitW: h.r || 64,
                hitDepth: h.depthR || 42,
                zMin: -10,
                zMax: 110,
                directional: false
              };
              if (checkHit25D(bBox, p)) {
                damagePlayer(state, h.damage || 22, h, (p.x >= h.x ? 1 : -1) * 160, 190);
              }
            }
          }
        } else {
          h.activeDur -= dt;
          if (h.activeDur <= 0) list.splice(i, 1);
        }
        continue;
      }

      // 3. 持续地面区域（蛋黄毒池 / 冰霜区 / 融化芝士滩）
      if (h.kind === 'yolk_pool' || h.kind === 'frost_zone' || h.kind === 'cheese_pool') {
        h.life -= dt;
        h.tickTimer = (h.tickTimer || 0) - dt;
        if (p && !p.dead && p.z <= 12) {
          var dx = (p.x - h.x) / (h.r || 68);
          var dy = (p.y - h.y) / (h.depthR || 36);
          if (dx * dx + dy * dy <= 1) {
            if (h.slowFactor && h.slowFactor < 1) {
              p.slowTimer = Math.max(p.slowTimer || 0, 0.35);
              p.slowFactor = Math.min(p.slowFactor || 1, h.slowFactor);
            }
            if (h.tickTimer <= 0 && h.damage > 0) {
              h.tickTimer = h.tickInterval || 0.72;
              damagePlayer(state, h.damage, h, 0, 0, { isReflect: true });
            }
          }
        }
        if (h.life <= 0) list.splice(i, 1);
        continue;
      }

      // 4. 奶茶漩涡缓吸（珍珠奶茶大王）
      if (h.kind === 'tea_vortex') {
        h.life -= dt;
        h.spin = (h.spin || 0) + dt * 7.5;
        h.tickTimer = (h.tickTimer || 0) - dt;
        if (p && !p.dead) {
          var vdx = h.x - p.x;
          var vdy = h.y - p.y;
          var dist = Math.sqrt(vdx * vdx + vdy * vdy * 2.2) || 1;
          if (dist < (h.pullRadius || 270)) {
            var strength = (1 - dist / (h.pullRadius || 270)) * (h.pullForce || 165);
            p.pullVx += (vdx / dist) * strength;
            p.pullVy += (vdy / dist) * strength * 0.65;
          }
          if (dist < (h.coreRadius || 62) && p.z < 46 && h.tickTimer <= 0) {
            h.tickTimer = 0.65;
            damagePlayer(state, h.damage || 15, h, (p.x >= h.x ? 1 : -1) * 110, 0);
          }
        }
        if (h.life <= 0) list.splice(i, 1);
        continue;
      }

      // 5. 扩散冲击波环（汉堡王震地波：可跳躲！/ 宇航员重力脉冲环）
      if (h.kind === 'shockwave_ring' || h.kind === 'gravity_pulse') {
        h.life -= dt;
        h.r += (h.expandSpeed || 320) * dt;
        h.depthR = h.r * (h.depthScale || 0.42);
        if (p && !p.dead && !h.hitPlayer) {
          var normX = (p.x - h.x) / Math.max(12, h.r);
          var normY = (p.y - h.y) / Math.max(10, h.depthR);
          var ringDist = Math.sqrt(normX * normX + normY * normY);
          var band = h.bandWidth || 0.24;
          var zHit = p.z <= (typeof h.zMax === 'number' ? h.zMax : 30);
          if (ringDist >= 1 - band && ringDist <= 1 + band && zHit) {
            h.hitPlayer = true;
            damagePlayer(state, h.damage || 22, h, (p.x >= h.x ? 1 : -1) * 195, 160);
          }
        }
        if (h.life <= 0 || h.r >= (h.maxR || 420)) list.splice(i, 1);
        continue;
      }

      // 6. 宇航员浮空扫射激光
      if (h.kind === 'laser_beam') {
        if (h.windup > 0) {
          h.windup -= dt;
          h.progress = 1 - clamp(h.windup / (h.maxWindup || 0.75), 0, 1);
        } else {
          h.life -= dt;
          h.active = true;
          h.curY = (h.curY || h.startY) + (h.sweepSpeedY || 0) * dt;
          if (p && !p.dead) {
            var inX = h.dir >= 0 ? (p.x >= h.x - 10 && p.x <= h.x + (h.length || 520))
              : (p.x <= h.x + 10 && p.x >= h.x - (h.length || 520));
            if (inX && Math.abs(p.y - h.curY) <= (h.hitDepth || 34) && p.z <= 86) {
              damagePlayer(state, h.damage || 20, h, h.dir * 165, 0);
            }
          }
          if (h.life <= 0) list.splice(i, 1);
        }
        continue;
      }

      // 兜底寿命清理
      if (typeof h.life === 'number') {
        h.life -= dt;
        if (h.life <= 0) list.splice(i, 1);
      }
    }
  }

  function updateEffectsAndTexts(state, dt) {
    var fx = state.effects;
    for (var i = fx.length - 1; i >= 0; i--) {
      fx[i].life -= dt;
      if (fx[i].life <= 0) fx.splice(i, 1);
    }

    var ft = state.floatTexts;
    for (var j = ft.length - 1; j >= 0; j--) {
      var t = ft[j];
      t.life -= dt;
      t.x += (t.vx || 0) * dt;
      t.z += (t.vz || 60) * dt;
      t.vz *= Math.pow(0.18, dt);
      if (t.life <= 0) ft.splice(j, 1);
    }
  }

  // 主更新入口（返回 true 表示本帧处于 hit-stop 顿帧）
  function update(state, rawDt, input) {
    if (!state) return false;
    var dt = clamp(rawDt || 0, 0, 0.05);
    state.time = (state.time || 0) + dt;

    if (state.shakeTimer > 0) {
      state.shakeTimer = Math.max(0, state.shakeTimer - dt);
      if (state.shakeTimer <= 0) state.shakeMag = 0;
    }

    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer <= 0) state.combo = 0;
    }

    // 顿帧期间：仅推进顿帧与微弱特效，暂停位移/物理，打造清脆街机打击感
    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      return true;
    }

    updatePlayer(state, dt, input);
    updateProjectiles(state, dt);
    updateHazards(state, dt);
    updateEffectsAndTexts(state, dt);
    return false;
  }

  global.QuestCombat = {
    DEFAULTS: DEFAULTS,
    DANCE_STEPS: DANCE_STEPS,
    DEFAULT_WEAPONS: DEFAULT_WEAPONS,
    createPlayer: createPlayer,
    createCombatState: createCombatState,
    getWeaponSpec: getWeaponSpec,
    getPlayerBuffs: getPlayerBuffs,
    equipWeapon: equipWeapon,
    checkHit25D: checkHit25D,
    triggerJump: triggerJump,
    triggerDance: triggerDance,
    triggerSing: triggerSing,
    triggerRap: triggerRap,
    triggerDessertBurst: triggerDessertBurst,
    applyHitToEnemy: applyHitToEnemy,
    damagePlayer: damagePlayer,
    addFloatText: addFloatText,
    addEffect: addEffect,
    triggerHitStop: triggerHitStop,
    triggerShake: triggerShake,
    update: update
  };
})(window);
