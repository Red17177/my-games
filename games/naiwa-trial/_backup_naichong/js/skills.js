/* ==========================================================================
   《奶蛙的试炼》主角控制、技能系统与三选一升级面板 (js/skills.js)
   - 火柴人全端移动控制（WASD / 方向键 + 手机/平板动态虚拟摇杆）
   - 无敌帧、受击减伤、周期护盾（奶蛋神装/重力护盾）与自然回血
   - 非线性经验曲线升级（window.NaiwaConfig.getExpToNextLevel）与三选一弹窗
   - 6 种全自动主动技能（全部支持顺便割草）与 6 种防御辅助被动 + 5 彩蛋神装
   严禁 ES Module，统一挂载于 window.NaiwaSkills
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var JOYSTICK_MAX_DIST = 46;

  // 输入状态（键盘 + 动态触屏摇杆）
  var keys = {};
  var joystick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0
  };

  var dom = {
    canvas: null,
    touchJoystick: null,
    joystickBase: null,
    joystickKnob: null,
    levelUpModal: null,
    levelUpBadge: null,
    upgradeCardsContainer: null,
    btnRerollUpgrade: null,
    rerollCountText: null,
    hudActiveSkills: null,
    hudPassiveSkills: null,
    damageVignette: null
  };

  var inputBound = false;
  var onLevelUpOpenCb = null;
  var onLevelUpCloseCb = null;
  var onDamageShakeCb = null;

  // 火柴人主角运行时状态
  var player = null;

  // 技能运行时实体与计时器
  var skillState = {
    orbitAngle: 0,
    orbitBlades: [],
    slashArcs: [],        // 狂风斩击近战弧形刀光特效
    slashQueue: [],       // 狂风斩击多段连斩队列
    projectiles: [],      // 回旋大镰刀/战斧(boomerang)
    blizzards: [],        // 极寒暴风雪漩涡
    thunderBolts: [],     // 天罚雷霆落雷视觉柱
    flameTrails: [],      // 烈焰路径余烬
    sonicOrbs: [],        // 声波反弹球（视野内弹射割草）
    flameRing: { active: false, radius: 0 },
    timers: {
      galeSlash: 0.25,
      flameTick: 0,
      flameTrailDrop: 0,
      blizzard: 1.2,
      sonicOrb: 1.8,
      thunder: 1.0,
      boomerang: 0.8,
      gravityPulse: 0
    },
    hitCooldowns: {}      // 防止旋转飞剑/回旋斧每帧重复判定同一敌人
  };

  // 三选一面板运行时状态
  var levelUpState = {
    open: false,
    pendingCount: 0,
    options: [],
    rerollsLeft: 2
  };

  function getCfg() {
    return global.NaiwaConfig || {};
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     1. DOM 缓存与输入绑定（键盘 + 动态触屏摇杆）
     ======================================================================== */
  function cacheDom() {
    dom.canvas = document.getElementById('gameCanvas');
    dom.touchJoystick = document.getElementById('touchJoystick');
    dom.joystickBase = document.getElementById('joystickBase');
    dom.joystickKnob = document.getElementById('joystickKnob');
    dom.levelUpModal = document.getElementById('levelUpModal');
    dom.levelUpBadge = document.getElementById('levelUpBadge');
    dom.upgradeCardsContainer = document.getElementById('upgradeCardsContainer');
    dom.btnRerollUpgrade = document.getElementById('btnRerollUpgrade');
    dom.rerollCountText = document.getElementById('rerollCountText');
    dom.hudActiveSkills = document.getElementById('hudActiveSkills');
    dom.hudPassiveSkills = document.getElementById('hudPassiveSkills');
    dom.damageVignette = document.getElementById('damageVignette');
  }

  function showJoystickVisual() {
    if (!dom.touchJoystick || !dom.joystickBase || !dom.joystickKnob) return;
    dom.touchJoystick.classList.remove('hidden');
    dom.joystickBase.style.left = joystick.originX + 'px';
    dom.joystickBase.style.top = joystick.originY + 'px';
    dom.joystickKnob.style.transform = 'translate3d(' + joystick.dx + 'px, ' + joystick.dy + 'px, 0)';
  }

  function hideJoystickVisual() {
    if (!dom.touchJoystick || !dom.joystickKnob) return;
    dom.touchJoystick.classList.add('hidden');
    dom.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  function resetJoystick() {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    joystick.vx = 0;
    joystick.vy = 0;
    hideJoystickVisual();
  }

  function isInteractiveTarget(el) {
    if (!el || !el.closest) return false;
    return !!el.closest('button, a, .modal-backdrop, .hud-icon-btn, .back-hall-btn');
  }

  function bindInputListeners() {
    if (inputBound) return;
    inputBound = true;
    cacheDom();

    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();

      // 升级弹窗开启时支持数字键 1 / 2 / 3 快捷选卡
      if (levelUpState.open) {
        if (key === '1' || code === 'Digit1' || code === 'Numpad1') {
          e.preventDefault();
          chooseUpgrade(0);
          return;
        }
        if (key === '2' || code === 'Digit2' || code === 'Numpad2') {
          e.preventDefault();
          chooseUpgrade(1);
          return;
        }
        if (key === '3' || code === 'Digit3' || code === 'Numpad3') {
          e.preventDefault();
          chooseUpgrade(2);
          return;
        }
      }

      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
      keys[code] = true;
      keys[key] = true;
    }, { passive: false });

    global.addEventListener('keyup', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();
      keys[code] = false;
      keys[key] = false;
    });

    global.addEventListener('blur', function () {
      keys = {};
      resetJoystick();
    });

    // 动态虚拟摇杆（Pointer Events 兼容手机/平板触屏，同时避免干扰鼠标点击按钮）
    var surface = dom.canvas || document.body;
    surface.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveTarget(e.target)) return;
      if (levelUpState.open) return;

      // 仅触屏/笔在屏幕任意位置（尤其左手区）按住浮现动态摇杆；鼠标拖拽也可测试
      if (e.pointerType === 'mouse') return;

      if (global.NaiwaAudio && global.NaiwaAudio.unlock) {
        global.NaiwaAudio.unlock();
      }

      if (!joystick.active) {
        joystick.active = true;
        joystick.pointerId = e.pointerId;
        joystick.originX = e.clientX;
        joystick.originY = e.clientY;
        joystick.dx = 0;
        joystick.dy = 0;
        joystick.vx = 0;
        joystick.vy = 0;
        showJoystickVisual();
      }
    }, { passive: true });

    global.addEventListener('pointermove', function (e) {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      var rawDx = e.clientX - joystick.originX;
      var rawDy = e.clientY - joystick.originY;
      var dist = Math.hypot(rawDx, rawDy);
      if (dist > JOYSTICK_MAX_DIST) {
        joystick.dx = (rawDx / dist) * JOYSTICK_MAX_DIST;
        joystick.dy = (rawDy / dist) * JOYSTICK_MAX_DIST;
      } else {
        joystick.dx = rawDx;
        joystick.dy = rawDy;
      }

      if (dist > 6) {
        var mag = Math.min(1, dist / JOYSTICK_MAX_DIST);
        joystick.vx = (rawDx / dist) * mag;
        joystick.vy = (rawDy / dist) * mag;
      } else {
        joystick.vx = 0;
        joystick.vy = 0;
      }
      showJoystickVisual();
    }, { passive: true });

    function onPointerEnd(e) {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      resetJoystick();
    }
    global.addEventListener('pointerup', onPointerEnd, { passive: true });
    global.addEventListener('pointercancel', onPointerEnd, { passive: true });

    // 刷新三选一按钮
    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.addEventListener('click', function () {
        rerollUpgrades();
      });
    }
  }

  /* ========================================================================
     2. 初始化与属性重算
     ======================================================================== */
  function resolveStartingSkill(requestedId) {
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var actives = cfg.ACTIVE_SKILLS || [];
    if (requestedId && requestedId !== 'random' && aMap[requestedId]) {
      return requestedId;
    }
    if (actives.length > 0) {
      return actives[Math.floor(Math.random() * actives.length)].id;
    }
    return 'orbit_blade';
  }

  function createFreshPlayer(startingSkillOpt) {
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var wCfg = cfg.WORLD || {};
    var startX = (wCfg.width || 6000) * 0.5;
    var startY = (wCfg.height || 6000) * 0.5;
    var startSkill = resolveStartingSkill(startingSkillOpt != null ? startingSkillOpt : pCfg.startingSkill);

    var p = {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      radius: pCfg.radius || 15,
      facing: 1,
      aimAngle: 0,
      isMoving: false,
      walkPhase: 0,

      // 生命与生存属性
      hp: pCfg.maxHp || 110,
      maxHp: pCfg.maxHp || 110,
      baseMaxHp: pCfg.maxHp || 110,
      hpRegen: pCfg.hpRegenBase || 0.25,
      damageReduce: 0,
      invulnTimer: 0,
      invulnDuration: pCfg.invulnDuration || 0.58,
      hitFlash: 0,
      vignetteTimer: 0,

      // 周期免伤/重力护盾
      hasShield: false,
      shieldCooldown: 0,
      shieldInterval: 0,

      // 成长与经验
      level: 1,
      exp: 0,
      expToNext: cfg.getExpToNextLevel ? cfg.getExpToNextLevel(1) : 42,
      totalExp: 0,

      // 全局派生倍率
      moveSpeed: pCfg.moveSpeed || 222,
      pickupRadius: pCfg.pickupRadius || 82,
      damageMult: 1.0,
      cooldownMult: 1.0,
      areaMult: 1.0,
      expMult: 1.0,
      critChance: 0.08,
      critMult: 1.8,
      poisonResist: 0,
      holyFeatherHalo: false,
      holyFeatherInterval: 7.0,
      holyFeatherHealPct: 0.038,
      holyFeatherRadius: 90,
      holyFeatherTimer: 7.0,
      holyFeatherWaveTimer: 0,
      holyFeatherWaveMax: 0.72,
      pigFartStacks: 0,
      pigFartTickTimer: 0,
      pigFartDecayTimer: 0,
      slowPitTimer: 0,
      slowPitFactor: 1.0,

      // 技能释放动作联动计时器
      attackAnim: null,

      // 技能与神装记录
      startingSkillId: startSkill,
      startingWasRandom: (!startingSkillOpt || startingSkillOpt === 'random'),
      activeSkills: {},
      activeOrder: [],
      passiveSkills: {},
      passiveOrder: [],
      relics: [],
      overflowBonus: {
        maxHpAdd: 0,
        damageMultAdd: 0,
        speedMultAdd: 0,
        areaMultAdd: 0
      },
      dead: false
    };

    p.activeSkills[startSkill] = 1;
    p.activeOrder.push(startSkill);

    return p;
  }

  function recalcStats(keepHpRatio) {
    if (!player) return;
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var prevMaxHp = player.maxHp;

    var maxHpAdd = player.overflowBonus.maxHpAdd;
    var maxHpMultAdd = 0;
    var regenAdd = 0;
    var speedMultAdd = player.overflowBonus.speedMultAdd;
    var damageMultAdd = player.overflowBonus.damageMultAdd;
    var cooldownReduce = 0;
    var pickupMultAdd = 0;
    var expMultAdd = 0;
    var damageReduce = 0;
    var critChanceAdd = 0;
    var critDamageAdd = 0;
    var poisonResistAdd = 0;
    var holyFeatherHalo = false;
    var holyFeatherInterval = 7.0;
    var holyFeatherHealPct = 0.038;
    var holyFeatherRadius = 90;
    var areaMultAdd = player.overflowBonus.areaMultAdd;
    var shieldInterval = 0;

    // 1) 汇总所有被动技能（支持 Lv.1~20）
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    for (var i = 0; i < player.passiveOrder.length; i++) {
      var pid = player.passiveOrder[i];
      var lv = player.passiveSkills[pid] || 0;
      var def = pMap[pid];
      if (!def || lv <= 0) continue;
      var lvData = cfg.getPassiveSkillLevelStats
        ? cfg.getPassiveSkillLevelStats(pid, lv)
        : def.levels[Math.min(lv, def.levels.length) - 1];
      if (!lvData) continue;
      if (lvData.maxHpAdd) maxHpAdd += lvData.maxHpAdd;
      if (lvData.regenAdd) regenAdd += lvData.regenAdd;
      if (lvData.speedMult) speedMultAdd += lvData.speedMult;
      if (lvData.damageMult) damageMultAdd += lvData.damageMult;
      if (lvData.cooldownReduce) cooldownReduce += lvData.cooldownReduce;
      if (lvData.pickupMult) pickupMultAdd += lvData.pickupMult;
      if (lvData.expMult) expMultAdd += lvData.expMult;
    }

    // 生命恢复被动达到 3 级及以上时解锁周期重力击退护盾
    var vitLv = player.passiveSkills.vitality || 0;
    if (vitLv >= 3) {
      shieldInterval = vitLv >= 10 ? 8.5 : (vitLv >= 5 ? 11 : 15);
    }

    // 2) 汇总彩蛋 Boss 专属永久圣物（支持 maxHpMultAdd 等精准加成）
    for (var r = 0; r < player.relics.length; r++) {
      var fx = player.relics[r].effects || {};
      if (fx.maxHpAdd) maxHpAdd += fx.maxHpAdd;
      if (fx.maxHpMultAdd) maxHpMultAdd += fx.maxHpMultAdd;
      if (fx.damageReduceAdd) damageReduce += fx.damageReduceAdd;
      if (fx.speedMultAdd) speedMultAdd += fx.speedMultAdd;
      if (fx.damageMultAdd) damageMultAdd += fx.damageMultAdd;
      if (fx.cooldownReduceAdd) cooldownReduce += fx.cooldownReduceAdd;
      if (fx.pickupMultAdd) pickupMultAdd += fx.pickupMultAdd;
      if (fx.expMultAdd) expMultAdd += fx.expMultAdd;
      if (fx.critChanceAdd) critChanceAdd += fx.critChanceAdd;
      if (fx.critDamageAdd) critDamageAdd += fx.critDamageAdd;
      if (fx.poisonResistAdd) poisonResistAdd += fx.poisonResistAdd;
      if (fx.areaMultAdd) areaMultAdd += fx.areaMultAdd;
      if (fx.holyFeatherHalo) {
        holyFeatherHalo = true;
        if (fx.holyFeatherInterval) holyFeatherInterval = fx.holyFeatherInterval;
        if (fx.holyFeatherHealPct) holyFeatherHealPct = fx.holyFeatherHealPct;
        if (fx.holyFeatherRadius) holyFeatherRadius = fx.holyFeatherRadius;
      }
      if (fx.shieldInterval) {
        shieldInterval = shieldInterval > 0 ? Math.min(shieldInterval, fx.shieldInterval) : fx.shieldInterval;
      }
    }

    player.maxHp = Math.round(((pCfg.maxHp || 110) + maxHpAdd) * (1 + maxHpMultAdd));
    if (!keepHpRatio && player.maxHp > prevMaxHp) {
      player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - prevMaxHp));
    } else {
      player.hp = Math.min(player.maxHp, player.hp);
    }

    player.hpRegen = (pCfg.hpRegenBase || 0.25) + regenAdd;
    player.moveSpeed = (pCfg.moveSpeed || 222) * (1 + speedMultAdd);
    player.pickupRadius = (pCfg.pickupRadius || 82) * (1 + pickupMultAdd);
    player.damageMult = 1 + damageMultAdd;
    player.cooldownMult = Math.max(0.32, 1 - cooldownReduce);
    player.areaMult = 1 + areaMultAdd;
    player.expMult = 1 + expMultAdd;
    player.damageReduce = Math.min(0.65, damageReduce);
    player.critChance = Math.min(0.80, 0.08 + critChanceAdd);
    player.critMult = 1.8 + critDamageAdd;
    player.poisonResist = Math.min(0.60, poisonResistAdd);
    player.holyFeatherHalo = holyFeatherHalo;
    player.holyFeatherInterval = holyFeatherInterval;
    player.holyFeatherHealPct = holyFeatherHealPct;
    player.holyFeatherRadius = holyFeatherRadius;
    player.shieldInterval = shieldInterval;
    if (shieldInterval > 0 && !player.hasShield && player.shieldCooldown <= 0) {
      player.hasShield = true;
    }

    updateHudSlots();
  }

  function reset(callbacks) {
    bindInputListeners();
    var cb = callbacks || {};
    onLevelUpOpenCb = cb.onLevelUpOpen || null;
    onLevelUpCloseCb = cb.onLevelUpClose || null;
    onDamageShakeCb = cb.onDamageShake || null;

    keys = {};
    resetJoystick();

    player = createFreshPlayer(cb.startingSkill);
    skillState.orbitAngle = 0;
    skillState.orbitBlades = [];
    skillState.slashArcs = [];
    skillState.slashQueue = [];
    skillState.projectiles = [];
    skillState.blizzards = [];
    skillState.thunderBolts = [];
    skillState.flameTrails = [];
    skillState.sonicOrbs = [];
    skillState.flameRing = { active: false, radius: 0 };
    skillState.timers = {
      galeSlash: 0.20,
      flameTick: 0,
      flameTrailDrop: 0,
      blizzard: 0.85,
      sonicOrb: 0.45,
      thunder: 0.55,
      boomerang: 0.45,
      gravityPulse: 0
    };
    skillState.hitCooldowns = {};

    var cfg = getCfg();
    levelUpState.open = false;
    levelUpState.pendingCount = 0;
    levelUpState.options = [];
    levelUpState.rerollsLeft = (cfg.PLAYER && cfg.PLAYER.initialRerolls != null) ? cfg.PLAYER.initialRerolls : 2;
    if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');
    if (dom.damageVignette) dom.damageVignette.classList.remove('active');

    recalcStats(true);
    return player;
  }

  /* ========================================================================
     3. 玩家受击、治疗、神装与经验升级
     ======================================================================== */
  function healPlayer(amount) {
    if (!player || player.dead || amount <= 0) return;
    player.hp = Math.min(player.maxHp, player.hp + amount);
  }

  function damagePlayer(rawAmount, srcX, srcY, enemyList) {
    if (!player || player.dead || rawAmount <= 0) return false;
    if (player.invulnTimer > 0) return false;

    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    // 重力/奶蛋免伤护盾格挡并弹开周围小兵
    if (player.hasShield) {
      player.hasShield = false;
      player.shieldCooldown = player.shieldInterval || 12;
      player.invulnTimer = 0.55;
      if (A && A.playPickup) A.playPickup('magnet');
      if (W) {
        W.spawnRing(player.x, player.y, 145, '#FFE066', 6, 0.38);
        W.spawnFloatingText(player.x, player.y - 24, '护盾格挡！', '#FFE066', true);
      }
      if (enemyList) {
        for (var i = 0; i < enemyList.length; i++) {
          var en = enemyList[i];
          if (!en || en.dead) continue;
          var dx = en.x - player.x;
          var dy = en.y - player.y;
          var d = Math.hypot(dx, dy) || 1;
          if (d < 165) {
            var push = en.isBoss ? 36 : 110;
            en.x += (dx / d) * push;
            en.y += (dy / d) * push;
          }
        }
      }
      return false;
    }

    var finalDmg = Math.max(1, Math.round(rawAmount * (1 - player.damageReduce)));
    player.hp = Math.max(0, player.hp - finalDmg);
    player.invulnTimer = player.invulnDuration;
    player.hitFlash = 0.16;
    player.vignetteTimer = 0.24;

    if (dom.damageVignette) dom.damageVignette.classList.add('active');
    if (A && A.playPlayerHit) A.playPlayerHit();
    if (W) {
      W.spawnFloatingText(player.x, player.y - 22, '-' + finalDmg, '#FF5A5F', false);
      W.spawnBurst(player.x, player.y, 7, '#FCA5A5', 110, 'dot');
    }
    if (onDamageShakeCb) onDamageShakeCb(7.5);

    if (player.hp <= 0) {
      player.dead = true;
    }
    return true;
  }

  function applyRelic(relic, onTriggerBomb) {
    if (!player || !relic) return;
    // 防重复叠加同一彩蛋神装
    for (var i = 0; i < player.relics.length; i++) {
      if (player.relics[i].id === relic.id) return;
    }
    player.relics.push(relic);
    recalcStats(false);

    var fx = relic.effects || {};
    if (fx.instantHealPct) {
      healPlayer(Math.round(player.maxHp * fx.instantHealPct));
    }
    if (fx.shieldInterval) {
      player.hasShield = true;
      player.shieldCooldown = 0;
    }
    if (fx.triggerBomb && typeof onTriggerBomb === 'function') {
      onTriggerBomb(560);
    }
  }

  function gainExp(baseAmount) {
    if (!player || player.dead || baseAmount <= 0) return;
    var cfg = getCfg();
    var gained = baseAmount * player.expMult;
    player.exp += gained;
    player.totalExp += gained;

    var leveled = 0;
    var maxPlayerLv = (cfg.PLAYER && cfg.PLAYER.maxLevel) || 99;
    while (player.level < maxPlayerLv && player.exp >= player.expToNext) {
      player.exp -= player.expToNext;
      player.level += 1;
      player.expToNext = cfg.getExpToNextLevel ? cfg.getExpToNextLevel(player.level) : Math.round(player.expToNext * 1.25);
      leveled++;
    }
    if (player.level >= maxPlayerLv && player.exp > player.expToNext) {
      player.exp = player.expToNext;
    }

    if (leveled > 0) {
      // 升级自动回复配置比例的最大生命值（默认 14%）并飘出醒目绿色 +HP 数字
      var lvHealPct = (cfg.PLAYER && cfg.PLAYER.levelUpHealPct != null) ? cfg.PLAYER.levelUpHealPct : 0.14;
      var rawLvHeal = Math.max(1, Math.round(player.maxHp * lvHealPct * leveled));
      var hpBefore = player.hp;
      healPlayer(rawLvHeal);
      var actualLvHeal = Math.max(0, Math.round(player.hp - hpBefore));
      var displayHeal = actualLvHeal > 0 ? actualLvHeal : rawLvHeal;
      var W = global.NaiwaWorld;
      if (W) {
        W.spawnRing(player.x, player.y, 96, '#4ADE80', 4, 0.36);
        W.spawnBurst(player.x, player.y, 8, '#86EFAC', 120, 'dot');
        W.spawnFloatingText(
          player.x,
          player.y - 34,
          '+' + displayHeal + ' HP',
          '#4ADE80',
          true
        );
      }

      levelUpState.pendingCount += leveled;
      if (!levelUpState.open) {
        openLevelUpModal();
      }
    }
  }

  function grantFreeUpgrade(count) {
    if (!player || player.dead) return false;
    var n = Math.max(1, Math.floor(count || 1));
    levelUpState.pendingCount += n;
    if (!levelUpState.open) {
      openLevelUpModal();
    } else if (dom.levelUpBadge) {
      var remText = levelUpState.pendingCount > 1 ? (' (待选×' + levelUpState.pendingCount + ')') : '';
      dom.levelUpBadge.textContent = 'LEVEL UP · LV.' + player.level + remText;
    }
    return true;
  }

  /* ========================================================================
     4. 升级「三选一」卡片池生成与弹窗交互
     ======================================================================== */
  function buildUpgradePool() {
    var cfg = getCfg();
    var pCfg = cfg.PLAYER || {};
    var maxAct = pCfg.maxActiveSkills || 6;
    var maxPas = pCfg.maxPassiveSkills || 6;
    var pool = [];

    // 主动技能候选
    var actives = cfg.ACTIVE_SKILLS || [];
    for (var i = 0; i < actives.length; i++) {
      var a = actives[i];
      var curLv = player.activeSkills[a.id] || 0;
      if (curLv >= a.maxLevel) continue;
      if (curLv === 0 && player.activeOrder.length >= maxAct) continue;
      var nextLv = curLv + 1;
      var lvInfo = a.levels[nextLv - 1];
      pool.push({
        source: 'active',
        id: a.id,
        name: a.name,
        icon: a.icon,
        category: a.category || 'active',
        kindLabel: a.kindLabel,
        nextLevel: nextLv,
        isNew: curLv === 0,
        desc: lvInfo ? lvInfo.desc : '',
        // 已装备技能稍微提高权重，帮助玩家自然成型 2~3 个满级主力技能
        weight: curLv > 0 ? 1.55 : 1.0
      });
    }

    // 被动技能候选
    var passives = cfg.PASSIVE_SKILLS || [];
    for (var j = 0; j < passives.length; j++) {
      var ps = passives[j];
      var pLv = player.passiveSkills[ps.id] || 0;
      if (pLv >= ps.maxLevel) continue;
      if (pLv === 0 && player.passiveOrder.length >= maxPas) continue;
      var pNext = pLv + 1;
      var pInfo = ps.levels[pNext - 1];
      pool.push({
        source: 'passive',
        id: ps.id,
        name: ps.name,
        icon: ps.icon,
        category: ps.category || 'passive',
        kindLabel: ps.kindLabel,
        nextLevel: pNext,
        isNew: pLv === 0,
        desc: pInfo ? pInfo.desc : '',
        weight: pLv > 0 ? 1.35 : 0.95
      });
    }

    // 若全技能+被动已满配（Lv.60+），启用无限极限突破卡（无硬性等级锁）
    if (pool.length === 0) {
      var overflows = cfg.OVERFLOW_UPGRADES || [];
      for (var k = 0; k < overflows.length; k++) {
        var ov = overflows[k];
        pool.push({
          source: 'overflow',
          id: ov.id,
          name: ov.name,
          icon: ov.icon,
          category: 'max',
          kindLabel: ov.kindLabel,
          nextLevel: 0,
          isNew: false,
          desc: ov.desc,
          effect: ov.effect,
          weight: 1.0
        });
      }
    }

    return pool;
  }

  function rollThreeOptions() {
    var pool = buildUpgradePool();
    var chosen = [];

    while (chosen.length < 3 && pool.length > 0) {
      var totalW = 0;
      for (var i = 0; i < pool.length; i++) totalW += pool[i].weight;
      var r = Math.random() * totalW;
      var acc = 0;
      var pickedIdx = 0;
      for (var j = 0; j < pool.length; j++) {
        acc += pool[j].weight;
        if (r <= acc) {
          pickedIdx = j;
          break;
        }
      }
      chosen.push(pool.splice(pickedIdx, 1)[0]);
    }

    return chosen;
  }

  function renderUpgradeCards() {
    if (!dom.upgradeCardsContainer) return;
    dom.upgradeCardsContainer.innerHTML = '';

    for (var i = 0; i < levelUpState.options.length; i++) {
      var opt = levelUpState.options[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      var typeClass = opt.category === 'max' ? 'type-max'
        : opt.category === 'utility' ? 'type-utility'
        : opt.category === 'passive' ? 'type-passive'
        : 'type-active';
      btn.className = 'upgrade-card ' + typeClass;
      btn.setAttribute('data-idx', String(i));

      var tagText = opt.source === 'overflow' ? '突破'
        : opt.isNew ? 'NEW'
        : ('LV.' + opt.nextLevel);

      btn.innerHTML =
        '<span class="upgrade-hotkey">' + (i + 1) + '</span>' +
        '<span class="upgrade-tag' + (opt.isNew ? ' is-new' : '') + '">' + escapeHtml(tagText) + '</span>' +
        '<div class="upgrade-icon-circle">' + escapeHtml(opt.icon) + '</div>' +
        '<div class="upgrade-name">' + escapeHtml(opt.name) + '</div>' +
        '<div class="upgrade-kind">' + escapeHtml(opt.kindLabel) + '</div>' +
        '<p class="upgrade-desc">' + escapeHtml(opt.desc) + '</p>';

      (function (idx) {
        btn.addEventListener('click', function () {
          chooseUpgrade(idx);
        });
      })(i);

      dom.upgradeCardsContainer.appendChild(btn);
    }

    if (dom.rerollCountText) {
      dom.rerollCountText.textContent = String(levelUpState.rerollsLeft);
    }
    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.disabled = levelUpState.rerollsLeft <= 0;
    }
  }

  function openLevelUpModal() {
    if (!player || player.dead) return;
    levelUpState.open = true;
    levelUpState.options = rollThreeOptions();
    keys = {};
    resetJoystick();

    if (global.NaiwaAudio && global.NaiwaAudio.playLevelUp) {
      global.NaiwaAudio.playLevelUp();
    }

    if (dom.levelUpBadge) {
      var remText = levelUpState.pendingCount > 1 ? (' (待选×' + levelUpState.pendingCount + ')') : '';
      dom.levelUpBadge.textContent = 'LEVEL UP · LV.' + player.level + remText;
    }

    renderUpgradeCards();
    if (dom.levelUpModal) dom.levelUpModal.classList.remove('hidden');
    if (onLevelUpOpenCb) onLevelUpOpenCb(player.level);
  }

  function rerollUpgrades() {
    if (!levelUpState.open || levelUpState.rerollsLeft <= 0) return;
    levelUpState.rerollsLeft--;
    if (global.NaiwaAudio && global.NaiwaAudio.playUiClick) {
      global.NaiwaAudio.playUiClick();
    }
    levelUpState.options = rollThreeOptions();
    renderUpgradeCards();
  }

  function chooseUpgrade(index) {
    if (!levelUpState.open) return;
    var opt = levelUpState.options[index];
    if (!opt) return;

    if (global.NaiwaAudio && global.NaiwaAudio.playUiClick) {
      global.NaiwaAudio.playUiClick();
    }

    var cfg = getCfg();
    if (opt.source === 'active') {
      if (!player.activeSkills[opt.id]) {
        player.activeOrder.push(opt.id);
      }
      player.activeSkills[opt.id] = opt.nextLevel;
    } else if (opt.source === 'passive') {
      if (!player.passiveSkills[opt.id]) {
        player.passiveOrder.push(opt.id);
      }
      player.passiveSkills[opt.id] = opt.nextLevel;
      // 生命恢复升级立刻回血
      var pDef = cfg.PASSIVE_SKILL_MAP && cfg.PASSIVE_SKILL_MAP[opt.id];
      var pLvData = pDef && pDef.levels[opt.nextLevel - 1];
      recalcStats(false);
      if (pLvData && pLvData.instantHeal) {
        healPlayer(pLvData.instantHeal);
      }
    } else if (opt.source === 'overflow' && opt.effect) {
      var ef = opt.effect;
      if (ef.maxHpAdd) player.overflowBonus.maxHpAdd += ef.maxHpAdd;
      if (ef.damageMultAdd) player.overflowBonus.damageMultAdd += ef.damageMultAdd;
      if (ef.speedMultAdd) player.overflowBonus.speedMultAdd += ef.speedMultAdd;
      if (ef.areaMultAdd) player.overflowBonus.areaMultAdd += ef.areaMultAdd;
      recalcStats(false);
      if (ef.healPct) healPlayer(Math.round(player.maxHp * ef.healPct));
    }

    if (opt.source === 'active') {
      recalcStats(true);
    }

    if (global.NaiwaWorld) {
      global.NaiwaWorld.spawnRing(player.x, player.y, 130, '#38BDF8', 5, 0.35);
      global.NaiwaWorld.spawnFloatingText(player.x, player.y - 26, opt.name + ' UP!', '#FFE066', true);
    }

    levelUpState.pendingCount = Math.max(0, levelUpState.pendingCount - 1);
    if (levelUpState.pendingCount > 0) {
      openLevelUpModal();
    } else {
      levelUpState.open = false;
      if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');
      if (onLevelUpCloseCb) onLevelUpCloseCb();
    }
  }

  /* ========================================================================
     5. HUD 技能槽与构筑总览同步
     ======================================================================== */
  function updateHudSlots() {
    if (!player) return;
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};

    if (dom.hudActiveSkills) {
      var maxAct = (cfg.PLAYER && cfg.PLAYER.maxActiveSkills) || 6;
      var html = '';
      for (var i = 0; i < maxAct; i++) {
        var id = player.activeOrder[i];
        if (id && aMap[id]) {
          var def = aMap[id];
          var lv = player.activeSkills[id] || 1;
          var maxed = lv >= def.maxLevel;
          html += '<div class="skill-slot' + (maxed ? ' maxed' : '') + '" title="' + escapeHtml(def.name + ' LV.' + lv) + '">' +
            escapeHtml(def.icon) +
            '<span class="skill-lv-tag">' + (maxed ? 'MAX' : lv) + '</span></div>';
        } else {
          html += '<div class="skill-slot empty"></div>';
        }
      }
      dom.hudActiveSkills.innerHTML = html;
    }

    if (dom.hudPassiveSkills) {
      var pHtml = '';
      for (var j = 0; j < player.passiveOrder.length; j++) {
        var pid = player.passiveOrder[j];
        var pDef = pMap[pid];
        if (!pDef) continue;
        var pLv = player.passiveSkills[pid] || 1;
        var pMax = pLv >= pDef.maxLevel;
        pHtml += '<div class="skill-slot passive' + (pMax ? ' maxed' : '') + '" title="' + escapeHtml(pDef.name + ' LV.' + pLv) + '">' +
          escapeHtml(pDef.icon) +
          '<span class="skill-lv-tag">' + (pMax ? 'M' : pLv) + '</span></div>';
      }
      for (var r = 0; r < player.relics.length; r++) {
        var rel = player.relics[r];
        pHtml += '<div class="skill-slot relic" title="' + escapeHtml(rel.name + '：' + rel.desc) + '">' +
          escapeHtml(rel.icon || '✨') + '</div>';
      }
      dom.hudPassiveSkills.innerHTML = pHtml;
    }
  }

  function getBuildTagsHtml() {
    if (!player) return '';
    var cfg = getCfg();
    var aMap = cfg.ACTIVE_SKILL_MAP || {};
    var pMap = cfg.PASSIVE_SKILL_MAP || {};
    var out = '';

    for (var i = 0; i < player.activeOrder.length; i++) {
      var aid = player.activeOrder[i];
      var ad = aMap[aid];
      if (!ad) continue;
      out += '<span class="build-tag">' + escapeHtml(ad.icon + ' ' + ad.name + ' LV.' + player.activeSkills[aid]) + '</span>';
    }
    for (var j = 0; j < player.passiveOrder.length; j++) {
      var pid = player.passiveOrder[j];
      var pd = pMap[pid];
      if (!pd) continue;
      out += '<span class="build-tag">' + escapeHtml(pd.icon + ' ' + pd.name + ' LV.' + player.passiveSkills[pid]) + '</span>';
    }
    for (var r = 0; r < player.relics.length; r++) {
      var rel = player.relics[r];
      out += '<span class="build-tag relic-tag">' + escapeHtml((rel.icon || '✨') + ' ' + rel.name) + '</span>';
    }
    return out;
  }

  /* ========================================================================
     6. 战斗辅助：目标检索与伤害暴击结算
     ======================================================================== */
  function findNearestEnemy(enemies, x, y, maxDist, excludeSet) {
    var best = null;
    var bestD2 = (maxDist || 900) * (maxDist || 900);
    var peacefulMaxD2 = 220 * 220; // 未惊扰的沉睡终极 Boss 与和平驻守彩蛋仅在极近距离才允许自动锁敌，防止屏幕外误开怪
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if (excludeSet && excludeSet[e.uid]) continue;
      var dx = e.x - x;
      var dy = e.y - y;
      var d2 = dx * dx + dy * dy;
      if ((e.isSleepingFinal || (e.bossCategory === 'easter' && e.peaceful)) && d2 > peacefulMaxD2) {
        continue;
      }
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  function dealDamage(enemy, rawDamage, opts, callbacks) {
    if (!enemy || enemy.dead) return;
    var isCrit = Math.random() < player.critChance;
    var dmg = Math.max(1, Math.round(rawDamage * player.damageMult * (isCrit ? player.critMult : 1)));

    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    if (W) {
      W.spawnFloatingText(
        enemy.x,
        enemy.y - (enemy.radius || 16),
        isCrit ? (dmg + '!') : String(dmg),
        isCrit ? '#FACC15' : ((opts && opts.color) || '#FFFFFF'),
        isCrit
      );
    }
    if (A) {
      if (isCrit && A.playCrit) A.playCrit();
      else if (A.playHit) A.playHit();
    }

    var kbX = 0;
    var kbY = 0;
    if (opts && opts.knockback) {
      var ox = opts.originX != null ? opts.originX : player.x;
      var oy = opts.originY != null ? opts.originY : player.y;
      var dx = enemy.x - ox;
      var dy = enemy.y - oy;
      var d = Math.hypot(dx, dy) || 1;
      kbX = (dx / d) * opts.knockback;
      kbY = (dy / d) * opts.knockback;
    }

    if (callbacks && callbacks.onDamageEnemy) {
      var srcX = (opts && opts.originX != null) ? opts.originX : player.x;
      var srcY = (opts && opts.originY != null) ? opts.originY : player.y;
      callbacks.onDamageEnemy(enemy, dmg, isCrit, kbX, kbY, opts && opts.slow ? opts.slow : 0, srcX, srcY);
    }
  }

  function getActiveLvCfg(skillId) {
    var lv = player.activeSkills[skillId] || 0;
    if (lv <= 0) return null;
    var cfg = getCfg();
    if (cfg.getActiveSkillLevelStats) {
      return cfg.getActiveSkillLevelStats(skillId, lv);
    }
    var map = cfg.ACTIVE_SKILL_MAP;
    var def = map && map[skillId];
    if (!def) return null;
    return def.levels[Math.min(lv, def.levels.length) - 1];
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }

  function triggerAttackAnim(type, duration, angle, color, priority, sweepDir) {
    if (!player) return;
    var dur = duration || 0.24;
    var prio = priority || 1;
    var cur = player.attackAnim;
    if (cur && cur.timer > 0.04 && (cur.priority || 1) > prio) return;
    player.attackAnim = {
      type: type || 'slash',
      timer: dur,
      duration: dur,
      angle: typeof angle === 'number' ? angle : (player.facing < 0 ? Math.PI : 0),
      color: color || '#38BDF8',
      priority: prio,
      sweepDir: sweepDir === -1 ? -1 : 1
    };
  }

  /* ------------------------------------------------------------------------
     主动技能 2 核心执行器：狂风斩击 (gale_slash) 单段挥砍
     - 扇形/半圆近战大范围刀光 + 强力击退 + 自动割草 + 宝箱破坏钩子 + 火柴人挥砍联动
     ------------------------------------------------------------------------ */
  function executeGaleSlash(spec, enemies, elapsedSec, callbacks) {
    if (!player || player.dead) return;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;
    var area = player.areaMult;

    var range = spec.range * area;
    var arcRad = (spec.arcDeg * Math.PI) / 180;
    var halfArc = arcRad * 0.5;
    var angle = spec.angle;
    var sweepDir = spec.sweepDir || 1;
    var isFinisher = !!spec.isFinisher;
    var arcDuration = isFinisher ? 0.28 : 0.23;

    // 同步驱动火柴人挥砍联动动作
    triggerAttackAnim(
      'slash',
      Math.max(0.20, arcDuration * 0.95),
      angle,
      isFinisher ? '#FACC15' : '#F43F5E',
      3,
      sweepDir
    );

    // 播放凌厉挥砍破风音效
    if (A) {
      if (A.playSlash) A.playSlash(isFinisher);
      else if (A.playGrassCut) A.playGrassCut();
    }

    // 推入可视化刀光特效
    skillState.slashArcs.push({
      x: player.x,
      y: player.y,
      angle: angle,
      arcRad: arcRad,
      range: range,
      sweepDir: sweepDir,
      timer: arcDuration,
      maxTimer: arcDuration,
      comboIndex: spec.comboIndex || 0,
      isFinisher: isFinisher,
      color: isFinisher ? '#F59E0B' : '#F43F5E',
      edgeColor: isFinisher ? '#FEF08A' : '#FDA4AF',
      coreColor: '#FFFFFF'
    });
    if (skillState.slashArcs.length > 10) {
      skillState.slashArcs.shift();
    }

    // 扇形区域自动割草（沿刀光弧面多点采样，一刀割倒整片高草）
    if (W && spec.cutGrass !== false) {
      var sampleSteps = Math.max(4, Math.ceil(spec.arcDeg / 38));
      var cutR = Math.max(30, range * 0.34);
      W.cutGrassInCircle(
        player.x + Math.cos(angle) * (range * 0.36),
        player.y + Math.sin(angle) * (range * 0.36),
        cutR,
        elapsedSec
      );
      for (var gs = 0; gs <= sampleSteps; gs++) {
        var frac = sampleSteps > 0 ? (gs / sampleSteps) : 0.5;
        var ga = angle - halfArc + frac * arcRad;
        W.cutGrassInCircle(
          player.x + Math.cos(ga) * (range * 0.68),
          player.y + Math.sin(ga) * (range * 0.68),
          cutR * 0.95,
          elapsedSec
        );
      }

      // 预留宝箱近战扇形破坏接口（下一轮 world.js 实装宝箱时无缝联动）
      if (W.damageChestsInArc) {
        var chestDmg = Math.max(1, Math.round(spec.damage * player.damageMult));
        W.damageChestsInArc(player.x, player.y, range, angle, halfArc, chestDmg);
      }
    }

    // 扇形范围内敌人群体命中判定 + 强力击退 + 刀花溅射
    var hitCount = 0;
    for (var ei = 0; ei < enemies.length; ei++) {
      var en = enemies[ei];
      if (!en || en.dead) continue;
      var er = en.radius || 14;
      var dx = en.x - player.x;
      var dy = en.y - player.y;
      var dist = Math.hypot(dx, dy);
      if (dist > range + er) continue;

      var inArc = (dist <= er + 26); // 贴脸必中，杜绝零距离漏刀
      if (!inArc) {
        var angDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - angle));
        var angularPad = Math.asin(Math.min(1, er / Math.max(1, dist)));
        inArc = angDiff <= (halfArc + angularPad);
      }
      if (!inArc) continue;

      hitCount++;
      dealDamage(en, spec.damage, {
        color: isFinisher ? '#FDE047' : '#FDA4AF',
        knockback: en.isBoss ? Math.round(spec.knockback * 0.14) : spec.knockback,
        originX: player.x,
        originY: player.y
      }, callbacks);

      if (W && hitCount <= 6) {
        W.spawnBurst(en.x, en.y, 4, isFinisher ? '#FEF08A' : '#FDA4AF', 165, 'dot');
      }
    }
  }

  /* ========================================================================
     7. 每帧更新：主角移动 + 6 大主动技能 + 重力护盾脉冲 + 自动割草
     ======================================================================== */
  function updatePlayerMovement(dt) {
    var mx = 0;
    var my = 0;

    if (keys.KeyW || keys.ArrowUp || keys.w) my -= 1;
    if (keys.KeyS || keys.ArrowDown || keys.s) my += 1;
    if (keys.KeyA || keys.ArrowLeft || keys.a) mx -= 1;
    if (keys.KeyD || keys.ArrowRight || keys.d) mx += 1;

    if (mx !== 0 || my !== 0) {
      var len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    } else if (joystick.active && (joystick.vx !== 0 || joystick.vy !== 0)) {
      mx = joystick.vx;
      my = joystick.vy;
    }

    var W = global.NaiwaWorld;
    var grassSlow = (W && W.getPlayerSlowFactor) ? W.getPlayerSlowFactor(player.x, player.y, player.radius) : 1.0;
    if (player.slowPitTimer > 0) {
      player.slowPitTimer = Math.max(0, player.slowPitTimer - dt);
    }
    var pitSlow = player.slowPitTimer > 0 ? (player.slowPitFactor || 0.65) : 1.0;
    var candyTime = Math.min(dt, player.candyTimer || 0);
    var candySpeed = 1;
    if (candyTime > 0) {
      candySpeed += player.candySpeedBoost;
      player.candyTimer = Math.max(0, player.candyTimer - dt);
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * player.candyHealRate * candyTime);
    }
    var spd = player.moveSpeed * grassSlow * pitSlow * candySpeed;

    player.vx = mx * spd;
    player.vy = my * spd;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    if (W && W.resolveObstacleCollision) {
      W.resolveObstacleCollision(player, player.radius);
    }

    var moving = Math.hypot(player.vx, player.vy) > 4;
    player.isMoving = moving;
    if (moving) {
      player.aimAngle = Math.atan2(player.vy, player.vx);
    }
    if (Math.abs(mx) > 0.08) {
      player.facing = mx < 0 ? -1 : 1;
    }
    if (moving) {
      player.walkPhase += dt * (11.5 * (spd / 215));
    }

    // 状态计时器衰减
    if (player.attackAnim) {
      player.attackAnim.timer -= dt;
      if (player.attackAnim.timer <= 0) {
        player.attackAnim = null;
      }
    }
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
    if (player.vignetteTimer > 0) {
      player.vignetteTimer = Math.max(0, player.vignetteTimer - dt);
      if (player.vignetteTimer <= 0 && dom.damageVignette) {
        dom.damageVignette.classList.remove('active');
      }
    }

    // 自然回血、奶鸽「圣羽庇护」每 7 秒自动治疗光环与周期免伤护盾充能
    if (player.hp > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + player.hpRegen * dt);
    }
    if (player.holyFeatherWaveTimer > 0) {
      player.holyFeatherWaveTimer = Math.max(0, player.holyFeatherWaveTimer - dt);
    }
    if (player.holyFeatherHalo && player.hp > 0) {
      player.holyFeatherTimer -= dt;
      if (player.holyFeatherTimer <= 0) {
        player.holyFeatherTimer = player.holyFeatherInterval || 7.0;
        player.holyFeatherWaveMax = 0.72;
        player.holyFeatherWaveTimer = 0.72;
        var healAmt = Math.max(1, Math.round(player.maxHp * (player.holyFeatherHealPct || 0.038)));
        healPlayer(healAmt);
        if (W) {
          W.spawnRing(player.x, player.y, player.holyFeatherRadius || 90, '#FEF08A', 4, 0.48);
          W.spawnFloatingText(player.x, player.y - 26, '+' + healAmt + ' HP', '#4ADE80', false);
        }
      }
    }
    if (player.shieldInterval > 0 && !player.hasShield) {
      player.shieldCooldown -= dt;
      if (player.shieldCooldown <= 0) {
        player.hasShield = true;
        if (W) W.spawnRing(player.x, player.y, 46, '#FFE066', 3, 0.25);
      }
    }
  }

  function update(dt, enemies, viewRect, elapsedSec, callbacks) {
    if (!player || player.dead) return;
    var W = global.NaiwaWorld;

    updatePlayerMovement(dt);

    // 清理过期的单技能命中冷却
    for (var k in skillState.hitCooldowns) {
      if (Object.prototype.hasOwnProperty.call(skillState.hitCooldowns, k)) {
        skillState.hitCooldowns[k] -= dt;
        if (skillState.hitCooldowns[k] <= 0) {
          delete skillState.hitCooldowns[k];
        }
      }
    }

    var area = player.areaMult;
    var cdMult = player.cooldownMult;

    /* ----------------------------------------------------------------------
       主动技能 1：旋转飞剑 (orbit_blade) — 环绕斩击 + 持续割草
       ---------------------------------------------------------------------- */
    var bladeCfg = getActiveLvCfg('orbit_blade');
    skillState.orbitBlades.length = 0;
    if (bladeCfg) {
      var rotSpeed = bladeCfg.rotSpeed / Math.max(0.55, cdMult);
      skillState.orbitAngle = (skillState.orbitAngle + rotSpeed * dt) % TWO_PI;
      var orbitR = bladeCfg.radius * area;
      var bladeSize = bladeCfg.bladeSize * (0.88 + 0.12 * area);

      for (var bi = 0; bi < bladeCfg.count; bi++) {
        var ang = skillState.orbitAngle + (TWO_PI / bladeCfg.count) * bi;
        var bx = player.x + Math.cos(ang) * orbitR;
        var by = player.y + Math.sin(ang) * orbitR;
        skillState.orbitBlades.push({
          x: bx,
          y: by,
          angle: ang,
          orbitRadius: orbitR,
          size: bladeSize
        });

        // 顺便割除飞剑掠过的高草丛
        if (W) W.cutGrassInCircle(bx, by, bladeSize * 0.72, elapsedSec);

        // 敌人命中判定
        var hitR = bladeSize * 0.68;
        for (var ei = 0; ei < enemies.length; ei++) {
          var en = enemies[ei];
          if (!en || en.dead) continue;
          var key = 'ob_' + bi + '_' + en.uid;
          if (skillState.hitCooldowns[key]) continue;
          var rr = hitR + (en.radius || 14);
          var dx = en.x - bx;
          var dy = en.y - by;
          if (dx * dx + dy * dy <= rr * rr) {
            skillState.hitCooldowns[key] = 0.28;
            var hitAng = Math.atan2(en.y - player.y, en.x - player.x);
            triggerAttackAnim('slash', 0.20, hitAng, '#7DD3FC', 1);
            dealDamage(en, bladeCfg.damage, {
              color: '#7DD3FC',
              knockback: en.isBoss ? 8 : 26,
              originX: player.x,
              originY: player.y
            }, callbacks);
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 2：狂风斩击 (gale_slash) — 大范围近战扇形/半圆连斩 + 强力击退 + 割草
       ---------------------------------------------------------------------- */
    var galeCfg = getActiveLvCfg('gale_slash');
    if (galeCfg) {
      skillState.timers.galeSlash -= dt;
      if (skillState.timers.galeSlash <= 0) {
        skillState.timers.galeSlash = Math.max(0.28, galeCfg.cooldown * cdMult);

        // 优先沿主角面朝方向挥砍；静止时若近身存在目标则自动顺势朝向最近目标
        var slashBaseAngle = typeof player.aimAngle === 'number'
          ? player.aimAngle
          : (player.facing < 0 ? Math.PI : 0);
        if (!player.isMoving) {
          var nearTarget = findNearestEnemy(enemies, player.x, player.y, (galeCfg.range || 120) * area * 1.45);
          if (nearTarget) {
            slashBaseAngle = Math.atan2(nearTarget.y - player.y, nearTarget.x - player.x);
          }
        }

        var totalSlashes = galeCfg.slashes || 1;
        var interval = (galeCfg.slashInterval || 0.12) * Math.max(0.65, cdMult);

        for (var si = 0; si < totalSlashes; si++) {
          var segAngle = slashBaseAngle;
          var segSweep = (si % 2 === 0) ? 1 : -1;
          var rangeScale = 1.0;
          var dmgScale = 1.0;
          var isFinisher = (totalSlashes >= 3 && si === totalSlashes - 1);

          if (totalSlashes === 3) {
            // 3 连斩：正面顺斩 -> 背后反斩 -> 正面强化重斩
            if (si === 1) segAngle = slashBaseAngle + Math.PI;
            if (si === 2) { rangeScale = 1.10; dmgScale = 1.15; }
          } else if (totalSlashes >= 4) {
            // 4 连斩（满级）：正面 -> 背后 -> 正面重斩 -> 背后终结巨斩，前后 360° 无死角横扫
            if (si === 1) segAngle = slashBaseAngle + Math.PI;
            if (si === 2) { rangeScale = 1.08; dmgScale = 1.10; }
            if (si === 3) { segAngle = slashBaseAngle + Math.PI; rangeScale = 1.16; dmgScale = 1.22; }
          }

          var slashSpec = {
            delay: si * interval,
            angle: segAngle,
            sweepDir: segSweep,
            range: galeCfg.range * rangeScale,
            arcDeg: isFinisher ? Math.min(260, galeCfg.arcDeg + 24) : galeCfg.arcDeg,
            damage: galeCfg.damage * dmgScale,
            knockback: isFinisher ? galeCfg.knockback * 1.18 : galeCfg.knockback,
            cutGrass: galeCfg.cutGrass !== false,
            comboIndex: si,
            isFinisher: isFinisher
          };

          if (si === 0) {
            executeGaleSlash(slashSpec, enemies, elapsedSec, callbacks);
          } else {
            skillState.slashQueue.push(slashSpec);
          }
        }
      }
    }

    // 处理多段连斩延迟队列（保持紧随主角当前位置挥出）
    for (var sqi = skillState.slashQueue.length - 1; sqi >= 0; sqi--) {
      var queued = skillState.slashQueue[sqi];
      queued.delay -= dt;
      if (queued.delay <= 0) {
        skillState.slashQueue.splice(sqi, 1);
        executeGaleSlash(queued, enemies, elapsedSec, callbacks);
      }
    }

    // 更新近战刀光特效生命周期（微微跟随主角位移保持一体感）
    for (var sai = skillState.slashArcs.length - 1; sai >= 0; sai--) {
      var sa = skillState.slashArcs[sai];
      sa.timer -= dt;
      sa.x = player.x;
      sa.y = player.y;
      if (sa.timer <= 0) {
        skillState.slashArcs.splice(sai, 1);
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 3：炽焰光环 & 烈焰路径 (flame_ring) — 光环灼烧 + 奔跑留火路 + 割草
       ---------------------------------------------------------------------- */
    var flameCfg = getActiveLvCfg('flame_ring');
    if (flameCfg) {
      var fRadius = flameCfg.radius * area;
      skillState.flameRing.active = true;
      skillState.flameRing.radius = fRadius;

      // 移动时脚下留下烈焰路径火团
      if (player.isMoving) {
        skillState.timers.flameTrailDrop -= dt;
        if (skillState.timers.flameTrailDrop <= 0) {
          skillState.timers.flameTrailDrop = 0.22;
          skillState.flameTrails.push({
            x: player.x,
            y: player.y + 6,
            radius: 28 * area,
            damage: flameCfg.damage * 0.85,
            timer: 2.1,
            maxTimer: 2.1,
            tickTimer: 0.05
          });
          if (skillState.flameTrails.length > 18) skillState.flameTrails.shift();
        }
      }

      skillState.timers.flameTick -= dt;
      if (skillState.timers.flameTick <= 0) {
        skillState.timers.flameTick = flameCfg.tick * Math.max(0.55, cdMult);
        if (W) W.cutGrassInCircle(player.x, player.y, fRadius * 0.94, elapsedSec);

        var anyFlameHit = false;
        var flameHitAngle = -Math.PI * 0.5;
        for (var fi = 0; fi < enemies.length; fi++) {
          var fe = enemies[fi];
          if (!fe || fe.dead) continue;
          var frr = fRadius + (fe.radius || 14);
          var fdx = fe.x - player.x;
          var fdy = fe.y - player.y;
          if (fdx * fdx + fdy * fdy <= frr * frr) {
            if (!anyFlameHit) {
              flameHitAngle = Math.atan2(fdy, fdx);
            }
            anyFlameHit = true;
            dealDamage(fe, flameCfg.damage, {
              color: '#FB923C',
              knockback: fe.isBoss ? 4 : flameCfg.knockback,
              originX: player.x,
              originY: player.y
            }, callbacks);
          }
        }
        if (anyFlameHit) {
          triggerAttackAnim('cast', 0.22, flameHitAngle, '#FB923C', 1);
        }
      }
    } else {
      skillState.flameRing.active = false;
    }

    // 更新烈焰路径余烬
    for (var ti = skillState.flameTrails.length - 1; ti >= 0; ti--) {
      var tr = skillState.flameTrails[ti];
      tr.timer -= dt;
      if (tr.timer <= 0) {
        skillState.flameTrails.splice(ti, 1);
        continue;
      }
      tr.tickTimer -= dt;
      if (tr.tickTimer <= 0) {
        tr.tickTimer = 0.36;
        if (W) W.cutGrassInCircle(tr.x, tr.y, tr.radius, elapsedSec);
        for (var tei = 0; tei < enemies.length; tei++) {
          var ten = enemies[tei];
          if (!ten || ten.dead) continue;
          var trr = tr.radius + (ten.radius || 14);
          var tdx = ten.x - tr.x;
          var tdy = ten.y - tr.y;
          if (tdx * tdx + tdy * tdy <= trr * trr) {
            dealDamage(ten, tr.damage, { color: '#FDBA74' }, callbacks);
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 4：极寒暴风雪 & 声波反弹球 (blizzard) — 冰暴减速 + 视野弹射声波球 + 割草
       ---------------------------------------------------------------------- */
    var blizCfg = getActiveLvCfg('blizzard');
    if (blizCfg) {
      skillState.timers.blizzard -= dt;
      if (skillState.timers.blizzard <= 0) {
        skillState.timers.blizzard = blizCfg.cooldown * cdMult;
        var blizCastAngle = -Math.PI * 0.5;
        for (var bzi = 0; bzi < blizCfg.count; bzi++) {
          // 优先在视野内敌群附近释放暴风雪
          var targetE = null;
          if (enemies.length > 0) {
            var cand = enemies[Math.floor(Math.random() * enemies.length)];
            if (cand && !cand.dead && Math.hypot(cand.x - player.x, cand.y - player.y) < 520) {
              targetE = cand;
            }
          }
          var angB = Math.random() * TWO_PI;
          var distB = 110 + Math.random() * 140;
          var sx = targetE ? targetE.x : (player.x + Math.cos(angB) * distB);
          var sy = targetE ? targetE.y : (player.y + Math.sin(angB) * distB);
          if (bzi === 0) {
            blizCastAngle = Math.atan2(sy - player.y, sx - player.x);
          }
          skillState.blizzards.push({
            x: sx,
            y: sy,
            radius: blizCfg.radius * area,
            damage: blizCfg.damage,
            slow: blizCfg.slow,
            timer: blizCfg.duration,
            tickTimer: 0.08
          });
          if (skillState.blizzards.length > 12) skillState.blizzards.shift();
        }
        triggerAttackAnim('cast', 0.30, blizCastAngle, '#60A5FA', 2);
      }

      // 同步周期发射 QQ 弹力珍珠（在当前屏幕视野边界内高频弹射并挤压变形）
      skillState.timers.sonicOrb -= dt;
      if (skillState.timers.sonicOrb <= 0) {
        skillState.timers.sonicOrb = Math.max(0.95, blizCfg.cooldown * 0.68 * cdMult);
        var orbCount = Math.min(6, blizCfg.orbCount || Math.ceil(blizCfg.count * 0.85));
        var orbTarget = findNearestEnemy(enemies, player.x, player.y, 680);
        var firstOrbAng = orbTarget
          ? Math.atan2(orbTarget.y - player.y, orbTarget.x - player.x)
          : Math.random() * TWO_PI;
        triggerAttackAnim('throw', 0.22, firstOrbAng, '#D97706', 2);
        for (var oi = 0; oi < orbCount; oi++) {
          var oAng = oi === 0 ? firstOrbAng : (firstOrbAng + (oi * TWO_PI) / orbCount + (Math.random() - 0.5) * 0.35);
          var oSpd = 350 + oi * 22;
          skillState.sonicOrbs.push({
            x: player.x,
            y: player.y,
            vx: Math.cos(oAng) * oSpd,
            vy: Math.sin(oAng) * oSpd,
            radius: 13.5 * area,
            damage: (blizCfg.orbDamage || blizCfg.damage * 1.2),
            slow: blizCfg.slow,
            life: 4.3,
            bounces: 6,
            squashTimer: 0,
            squashAngle: oAng,
            hitCd: {}
          });
          if (skillState.sonicOrbs.length > 14) skillState.sonicOrbs.shift();
        }
      }
    }

    // 更新暴风雪漩涡
    for (var bi2 = skillState.blizzards.length - 1; bi2 >= 0; bi2--) {
      var bz = skillState.blizzards[bi2];
      bz.timer -= dt;
      if (bz.timer <= 0) {
        skillState.blizzards.splice(bi2, 1);
        continue;
      }
      bz.tickTimer -= dt;
      if (bz.tickTimer <= 0) {
        bz.tickTimer = 0.42;
        if (W) W.cutGrassInCircle(bz.x, bz.y, bz.radius * 0.9, elapsedSec);
        for (var bei = 0; bei < enemies.length; bei++) {
          var ben = enemies[bei];
          if (!ben || ben.dead) continue;
          var brr = bz.radius + (ben.radius || 14);
          var bdx = ben.x - bz.x;
          var bdy = ben.y - bz.y;
          if (bdx * bdx + bdy * bdy <= brr * brr) {
            dealDamage(ben, bz.damage, { color: '#93C5FD', slow: bz.slow }, callbacks);
          }
        }
      }
    }

    // 更新 QQ 弹力珍珠
    for (var si = skillState.sonicOrbs.length - 1; si >= 0; si--) {
      var orb = skillState.sonicOrbs[si];
      orb.life -= dt;
      if (orb.squashTimer > 0) orb.squashTimer = Math.max(0, orb.squashTimer - dt);
      if (orb.life <= 0) {
        skillState.sonicOrbs.splice(si, 1);
        continue;
      }
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      // 在当前镜头视野内壁反弹并触发 Q 弹挤压形变
      if (viewRect) {
        var minX = viewRect.x + orb.radius + 10;
        var maxX = viewRect.x + viewRect.w - orb.radius - 10;
        var minY = viewRect.y + orb.radius + 10;
        var maxY = viewRect.y + viewRect.h - orb.radius - 10;
        var bounced = false;
        if (orb.x < minX) { orb.x = minX; orb.vx = Math.abs(orb.vx); bounced = true; }
        else if (orb.x > maxX) { orb.x = maxX; orb.vx = -Math.abs(orb.vx); bounced = true; }
        if (orb.y < minY) { orb.y = minY; orb.vy = Math.abs(orb.vy); bounced = true; }
        else if (orb.y > maxY) { orb.y = maxY; orb.vy = -Math.abs(orb.vy); bounced = true; }
        if (bounced) {
          orb.bounces--;
          orb.squashTimer = 0.22;
          orb.squashAngle = Math.atan2(orb.vy, orb.vx);
          if (W) W.spawnRing(orb.x, orb.y, 44, '#FDE68A', 3, 0.22);
          if (orb.bounces < 0) {
            skillState.sonicOrbs.splice(si, 1);
            continue;
          }
        }
      }

      if (W) W.cutGrassInCircle(orb.x, orb.y, orb.radius * 1.15, elapsedSec);

      for (var hk in orb.hitCd) {
        if (Object.prototype.hasOwnProperty.call(orb.hitCd, hk)) {
          orb.hitCd[hk] -= dt;
          if (orb.hitCd[hk] <= 0) delete orb.hitCd[hk];
        }
      }

      for (var sei = 0; sei < enemies.length; sei++) {
        var sen = enemies[sei];
        if (!sen || sen.dead || orb.hitCd[sen.uid]) continue;
        var srr = orb.radius + (sen.radius || 14);
        var sdx = sen.x - orb.x;
        var sdy = sen.y - orb.y;
        if (sdx * sdx + sdy * sdy <= srr * srr) {
          orb.hitCd[sen.uid] = 0.24;
          orb.squashTimer = 0.20;
          orb.squashAngle = Math.atan2(orb.vy, orb.vx);
          dealDamage(sen, orb.damage, {
            color: '#FDE68A',
            slow: orb.slow,
            knockback: sen.isBoss ? 4 : 22,
            originX: orb.x,
            originY: orb.y
          }, callbacks);
        }
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 5：天罚雷霆 (thunder_strike) — 优先劈击视野内 Boss + 雷爆割草
       ---------------------------------------------------------------------- */
    var thCfg = getActiveLvCfg('thunder_strike');
    if (thCfg) {
      skillState.timers.thunder -= dt;
      if (skillState.timers.thunder <= 0) {
        var visibleBosses = [];
        var visibleMinions = [];
        for (var vi = 0; vi < enemies.length; vi++) {
          var ve = enemies[vi];
          if (!ve || ve.dead) continue;
          var inRange = viewRect
            ? (ve.x >= viewRect.x - 40 && ve.x <= viewRect.x + viewRect.w + 40 &&
               ve.y >= viewRect.y - 40 && ve.y <= viewRect.y + viewRect.h + 40)
            : (Math.hypot(ve.x - player.x, ve.y - player.y) < 580);
          if (!inRange) continue;
          if (ve.isBoss) visibleBosses.push(ve);
          else visibleMinions.push(ve);
        }

        if (visibleBosses.length > 0 || visibleMinions.length > 0) {
          skillState.timers.thunder = thCfg.cooldown * cdMult;
          // 终极 Boss 优先级最高，其次生肖 Boss，再彩蛋 Boss
          visibleBosses.sort(function (a, b) {
            var pa = a.bossCategory === 'final' ? 3 : a.bossCategory === 'zodiac' ? 2 : 1;
            var pb = b.bossCategory === 'final' ? 3 : b.bossCategory === 'zodiac' ? 2 : 1;
            return pb - pa;
          });
          var primaryThTarget = visibleBosses[0] || visibleMinions[0];
          var thAngle = primaryThTarget
            ? Math.atan2(primaryThTarget.y - player.y, primaryThTarget.x - player.x)
            : -Math.PI * 0.5;
          triggerAttackAnim('cast', 0.30, thAngle, '#FACC15', 3);

          if (global.NaiwaAudio && global.NaiwaAudio.playThunder) {
            global.NaiwaAudio.playThunder();
          }

          var aoeR = thCfg.aoeRadius * area;
          for (var st = 0; st < thCfg.strikes; st++) {
            var target = null;
            if (visibleBosses.length > 0 && (st < visibleBosses.length || Math.random() < 0.55)) {
              target = visibleBosses[st % visibleBosses.length];
            } else if (visibleMinions.length > 0) {
              target = visibleMinions[Math.floor(Math.random() * visibleMinions.length)];
            } else {
              target = visibleBosses[0];
            }
            if (!target) continue;

            var lx = target.x + (Math.random() - 0.5) * 18;
            var ly = target.y + (Math.random() - 0.5) * 18;
            skillState.thunderBolts.push({ x: lx, y: ly, radius: aoeR, timer: 0.42, maxTimer: 0.42 });

            if (W) {
              W.cutGrassInCircle(lx, ly, aoeR, elapsedSec);
              W.spawnBurst(lx, ly, 6, '#FEF08A', 150, 'dot');
            }

            for (var te = 0; te < enemies.length; te++) {
              var ene = enemies[te];
              if (!ene || ene.dead) continue;
              var lrr = aoeR + (ene.radius || 14);
              var ldx = ene.x - lx;
              var ldy = ene.y - ly;
              if (ldx * ldx + ldy * ldy <= lrr * lrr) {
                dealDamage(ene, thCfg.damage, { color: '#FEF08A' }, callbacks);
              }
            }
          }
        } else {
          skillState.timers.thunder = 0.25;
        }
      }
    }

    for (var lbi = skillState.thunderBolts.length - 1; lbi >= 0; lbi--) {
      skillState.thunderBolts[lbi].timer -= dt;
      if (skillState.thunderBolts[lbi].timer <= 0) {
        skillState.thunderBolts.splice(lbi, 1);
      }
    }

    /* ----------------------------------------------------------------------
       主动技能 6：回旋战斧/大镰刀 (boomerang) — 穿透往返双段割草
       ---------------------------------------------------------------------- */
    var boomCfg = getActiveLvCfg('boomerang');
    if (boomCfg) {
      skillState.timers.boomerang -= dt;
      if (skillState.timers.boomerang <= 0) {
        var bTarget = findNearestEnemy(enemies, player.x, player.y, 700);
        skillState.timers.boomerang = boomCfg.cooldown * cdMult;
        var dirBase = bTarget
          ? Math.atan2(bTarget.y - player.y, bTarget.x - player.x)
          : (player.facing < 0 ? Math.PI : 0);
        triggerAttackAnim('throw', 0.26, dirBase, '#A3E635', 2);
        var bSpread = boomCfg.count > 1 ? 0.24 : 0;

        for (var bci = 0; bci < boomCfg.count; bci++) {
          var bAng = dirBase + (bci - (boomCfg.count - 1) * 0.5) * bSpread;
          skillState.projectiles.push({
            kind: 'boomerang',
            x: player.x,
            y: player.y,
            vx: Math.cos(bAng) * boomCfg.speed,
            vy: Math.sin(bAng) * boomCfg.speed,
            speed: boomCfg.speed,
            damage: boomCfg.damage,
            size: boomCfg.size * area,
            traveled: 0,
            maxDist: boomCfg.maxDist * area,
            returning: false,
            squashTimer: 0,
            life: 4.5,
            hitMap: {}
          });
        }
      }
    }

    /* ----------------------------------------------------------------------
       更新飞行投射物（Q 弹爆打年糕）
       ---------------------------------------------------------------------- */
    for (var pi = skillState.projectiles.length - 1; pi >= 0; pi--) {
      var pr = skillState.projectiles[pi];
      pr.life -= dt;
      if (pr.squashTimer > 0) pr.squashTimer = Math.max(0, pr.squashTimer - dt);
      if (pr.life <= 0) {
        skillState.projectiles.splice(pi, 1);
        continue;
      }

      if (pr.kind === 'boomerang') {
        if (!pr.returning) {
          var step = pr.speed * dt;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.traveled += step;
          if (pr.traveled >= pr.maxDist) {
            pr.returning = true;
            pr.squashTimer = 0.16;
            pr.hitMap = {}; // 折返重置命中表，实现双段切割！
          }
        } else {
          var rdx = player.x - pr.x;
          var rdy = player.y - pr.y;
          var rDist = Math.hypot(rdx, rdy) || 1;
          var retSpd = pr.speed * 1.25;
          if (rDist <= retSpd * dt + player.radius + 8) {
            skillState.projectiles.splice(pi, 1);
            continue;
          }
          pr.vx = (rdx / rDist) * retSpd;
          pr.vy = (rdy / rDist) * retSpd;
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
        }

        // Q 弹年糕一路砸倒高草丛
        if (W) W.cutGrassInCircle(pr.x, pr.y, pr.size * 0.95, elapsedSec);

        for (var bei2 = 0; bei2 < enemies.length; bei2++) {
          var ben2 = enemies[bei2];
          if (!ben2 || ben2.dead || pr.hitMap[ben2.uid]) continue;
          var brr2 = pr.size * 0.72 + (ben2.radius || 14);
          var bdx2 = ben2.x - pr.x;
          var bdy2 = ben2.y - pr.y;
          if (bdx2 * bdx2 + bdy2 * bdy2 <= brr2 * brr2) {
            pr.hitMap[ben2.uid] = true;
            pr.squashTimer = 0.22;
            if (W) W.spawnBurst(ben2.x, ben2.y, 4, '#FEF08A', 135, 'dot');
            dealDamage(ben2, pr.damage, {
              color: '#FEF9C3',
              knockback: ben2.isBoss ? 6 : 26,
              originX: player.x,
              originY: player.y
            }, callbacks);
          }
        }
      }
    }
  }

  /* ========================================================================
     8. 补充技能特效渲染（离屏贴图缓存：滚烫芝士泡足迹 & QQ 弹力珍珠）
     ======================================================================== */
  var flameTrailSprite = null;
  var sonicOrbSprite = null;

  function getFlameTrailSprite() {
    if (flameTrailSprite) return flameTrailSprite;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    var g = gctx.createRadialGradient(32, 32, 4, 32, 32, 29);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    g.addColorStop(0.48, 'rgba(251, 146, 60, 0.76)');
    g.addColorStop(0.84, 'rgba(234, 88, 12, 0.35)');
    g.addColorStop(1, 'rgba(234, 88, 12, 0)');
    gctx.fillStyle = g;
    gctx.beginPath();
    gctx.arc(32, 32, 29, 0, TWO_PI);
    gctx.fill();

    // 预绘 2 个奶黄芝士泡泡轮廓
    gctx.fillStyle = 'rgba(255, 251, 235, 0.78)';
    gctx.beginPath();
    gctx.arc(24, 25, 4.2, 0, TWO_PI);
    gctx.arc(40, 36, 3.0, 0, TWO_PI);
    gctx.fill();
    flameTrailSprite = c;
    return c;
  }

  function getSonicOrbSprite() {
    if (sonicOrbSprite) return sonicOrbSprite;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;

    // 外圈奶茶金糖浆晕光
    var aura = gctx.createRadialGradient(32, 32, 10, 32, 32, 30);
    aura.addColorStop(0, 'rgba(245, 158, 11, 0.52)');
    aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    gctx.fillStyle = aura;
    gctx.beginPath();
    gctx.arc(32, 32, 30, 0, TWO_PI);
    gctx.fill();

    // 光泽 QQ 黑糖珍珠主体
    var bg = gctx.createRadialGradient(25, 24, 3, 32, 32, 20);
    bg.addColorStop(0, '#92400E');
    bg.addColorStop(0.45, '#451A03');
    bg.addColorStop(1, '#1C0A00');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.arc(32, 32, 19, 0, TWO_PI);
    gctx.fill();

    // 焦糖月牙高光
    gctx.fillStyle = 'rgba(255, 251, 235, 0.88)';
    gctx.beginPath();
    gctx.ellipse(25, 24, 5.2, 3.0, -0.55, 0, TWO_PI);
    gctx.fill();
    gctx.beginPath();
    gctx.arc(39, 39, 1.8, 0, TWO_PI);
    gctx.fill();

    sonicOrbSprite = c;
    return c;
  }

  function renderExtraEffects(ctx, time) {
    // 滚烫芝士泡足迹（复用离屏贴图）
    var flameSpr = getFlameTrailSprite();
    for (var i = 0; i < skillState.flameTrails.length; i++) {
      var tr = skillState.flameTrails[i];
      var alpha = Math.min(1, tr.timer / 0.55);
      var wobble = 0.90 + Math.sin(time * 12 + i * 2.1) * 0.10;
      var rad = tr.radius * wobble;
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      if (flameSpr) {
        ctx.drawImage(flameSpr, tr.x - rad, tr.y - rad, rad * 2, rad * 2);
      } else {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, rad, 0, TWO_PI);
        ctx.fill();
      }
      // 冒起 Q 弹小芝士泡
      var bubY = tr.y - ((time * 24 + i * 7) % 14);
      var bubR = 3.2 + Math.sin(time * 10 + i) * 1.1;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(tr.x + Math.sin(i * 1.9 + time * 4) * rad * 0.42, bubY, Math.max(1.5, bubR), 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // QQ 弹力珍珠（复用离屏贴图 + Q 弹挤压形变）
    var orbSpr = getSonicOrbSprite();
    for (var j = 0; j < skillState.sonicOrbs.length; j++) {
      var orb = skillState.sonicOrbs[j];
      var orbDrawR = orb.radius * 1.55;
      ctx.save();
      ctx.translate(orb.x, orb.y);
      if (orb.squashTimer > 0) {
        var sq = Math.sin((orb.squashTimer / 0.22) * Math.PI) * 0.34;
        ctx.rotate(orb.squashAngle || 0);
        ctx.scale(1 - sq * 0.75, 1 + sq);
        ctx.rotate(-(orb.squashAngle || 0));
      }
      if (orbSpr) {
        ctx.drawImage(orbSpr, -orbDrawR, -orbDrawR, orbDrawR * 2, orbDrawR * 2);
      } else {
        ctx.fillStyle = '#451A03';
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function getPlayer() {
    return player;
  }

  function getSkillVisualState() {
    return skillState;
  }

  function isLevelUpOpen() {
    return levelUpState.open;
  }

  function getAverageWeaponHitDamage() {
    if (!player) return 45;
    var total = 0;
    var count = 0;
    for (var i = 0; i < player.activeOrder.length; i++) {
      var sid = player.activeOrder[i];
      var lvCfg = getActiveLvCfg(sid);
      if (!lvCfg) continue;
      var baseD = lvCfg.orbDamage || lvCfg.damage || 30;
      total += baseD * (player.damageMult || 1);
      count++;
    }
    if (count === 0) return Math.round(45 * (player.damageMult || 1));
    return Math.max(30, Math.round(total / count));
  }

  global.NaiwaSkills = {
    reset: reset,
    getPlayer: getPlayer,
    getSkillVisualState: getSkillVisualState,
    isLevelUpOpen: isLevelUpOpen,
    getAverageWeaponHitDamage: getAverageWeaponHitDamage,
    healPlayer: healPlayer,
    damagePlayer: damagePlayer,
    applyRelic: applyRelic,
    gainExp: gainExp,
    grantFreeUpgrade: grantFreeUpgrade,
    chooseUpgrade: chooseUpgrade,
    rerollUpgrades: rerollUpgrades,
    update: update,
    renderExtraEffects: renderExtraEffects,
    updateHudSlots: updateHudSlots,
    getBuildTagsHtml: getBuildTagsHtml,
    resetJoystick: resetJoystick
  };
})(window);
