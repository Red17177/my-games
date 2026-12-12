(function (global) {
  'use strict';

  // =========================================================================
  // 闯关吧奶蛙 · 2.5D 主循环、演示模式、操作响应、两拍胜利演出与排行榜
  // 挂载: window.QuestGame
  // =========================================================================

  var LOGICAL_W = 960;
  var LOGICAL_H = 540;
  var RECORDS_KEY = 'naiwa_quest_arcade_v2';
  var MIN_FRAME_MS = 1000 / 60.5;

  // 甜品元数据（兼容 HUD 展示与稀有度样式）
  var DESSERT_META = {
    bare_hum: { name: '空手干唱', tier: '默认', rarity: 'bare', emoji: '🎵' },
    ice_cream_cone: { name: '脆筒冰淇淋', tier: '白', rarity: 'white', emoji: '🍦' },
    donut_ring: { name: '草莓甜甜圈', tier: '绿', rarity: 'green', emoji: '🍩' },
    croissant_wave: { name: '法式牛角包', tier: '蓝', rarity: 'blue', emoji: '🥐' },
    burger_bass: { name: '巨无霸汉堡', tier: '紫', rarity: 'purple', emoji: '🍔' },
    boba_chord: { name: '黑糖珍珠奶茶', tier: '金', rarity: 'gold', emoji: '🧋' },
    popcorn_symphony: { name: '黄金爆米花桶', tier: '彩', rarity: 'rainbow', emoji: '🍿' }
  };

  // 内置 3 大关完整战区配置（若 window.QuestStages 提供同名配置则自动合并）
  var BUILTIN_STAGES = [
    {
      index: 0,
      name: '甜品商业街',
      shortName: '1关 · 甜品商业街',
      length: 2640,
      demoMobs: ['banana_naiwa', 'cheese_naiwa', 'cactus_naiwa'],
      zones: [
        {
          lockX: 0,
          triggerX: 0,
          mobs: [
            { id: 'banana_naiwa', x: 640, y: 340 },
            { id: 'banana_naiwa', x: 760, y: 420 },
            { id: 'cheese_naiwa', x: 835, y: 382 },
            { id: 'banana_naiwa', x: 890, y: 326 }
          ],
          props: [
            { type: 'snack_crate', x: 420, y: 325, drop: 'ice_cream_cone' },
            { type: 'drink_barrel', x: 700, y: 458, drop: 'donut_ring' }
          ]
        },
        {
          lockX: 840,
          triggerX: 980,
          alertTitle: '小 BOSS · 荷包蛋奶蛙！',
          alertSub: '小心滚烫蛋黄毒池与油锅滑撞',
          mobs: [
            { id: 'fried_egg_boss', x: 1620, y: 384 },
            { id: 'banana_naiwa', x: 1520, y: 328 },
            { id: 'cactus_naiwa', x: 1690, y: 448 }
          ],
          props: [
            { type: 'snack_crate', x: 1120, y: 332, drop: 'croissant_wave' },
            { type: 'vending_cart', x: 1460, y: 462, drop: 'heal' }
          ]
        },
        {
          lockX: 1680,
          triggerX: 1820,
          isBossZone: true,
          alertTitle: '关底 BOSS · 汉堡奶蛙王！',
          alertSub: '起跳震地波可用跳跃完美躲避！',
          mobs: [
            { id: 'burger_boss', x: 2430, y: 392 }
          ],
          props: [
            { type: 'snack_crate', x: 1940, y: 322, drop: 'burger_bass' },
            { type: 'drink_barrel', x: 2150, y: 468, drop: 'heal' }
          ]
        }
      ]
    },
    {
      index: 1,
      name: '热带甜品绿洲',
      shortName: '2关 · 热带甜品绿洲',
      length: 2700,
      demoMobs: ['sushi_naiwa', 'donut_naiwa', 'cactus_naiwa'],
      zones: [
        {
          lockX: 0,
          triggerX: 0,
          mobs: [
            { id: 'cactus_naiwa', x: 640, y: 334 },
            { id: 'sushi_naiwa', x: 740, y: 422 },
            { id: 'donut_naiwa', x: 830, y: 382 },
            { id: 'sushi_naiwa', x: 895, y: 336 }
          ],
          props: [
            { type: 'snack_crate', x: 430, y: 336, drop: 'donut_ring' },
            { type: 'drink_barrel', x: 720, y: 460, drop: 'croissant_wave' }
          ]
        },
        {
          lockX: 870,
          triggerX: 1010,
          alertTitle: '双人小 BOSS · 牛角包 & 冰淇淋！',
          alertSub: '先拉纵深躲开旋风斩与冰霜减速',
          mobs: [
            { id: 'croissant_boss', x: 1600, y: 350 },
            { id: 'ice_cream_boss', x: 1680, y: 436 },
            { id: 'sushi_naiwa', x: 1520, y: 446 }
          ],
          props: [
            { type: 'vending_cart', x: 1150, y: 324, drop: 'boba_chord' },
            { type: 'drink_barrel', x: 1470, y: 466, drop: 'heal' }
          ]
        },
        {
          lockX: 1740,
          triggerX: 1880,
          isBossZone: true,
          alertTitle: '关底 BOSS · 珍珠奶茶大王！',
          alertSub: '绕开奶茶漩涡与吸管连射珍珠！',
          mobs: [
            { id: 'boba_boss', x: 2490, y: 392 }
          ],
          props: [
            { type: 'snack_crate', x: 1990, y: 324, drop: 'boba_chord' },
            { type: 'drink_barrel', x: 2210, y: 466, drop: 'heal' }
          ]
        }
      ]
    },
    {
      index: 2,
      name: '星际零食天空城',
      shortName: '3关 · 星际零食天空城',
      length: 2760,
      demoMobs: ['rage_naiwa', 'donut_naiwa', 'cheese_naiwa'],
      zones: [
        {
          lockX: 0,
          triggerX: 0,
          mobs: [
            { id: 'donut_naiwa', x: 630, y: 332 },
            { id: 'rage_naiwa', x: 730, y: 418 },
            { id: 'cheese_naiwa', x: 820, y: 378 },
            { id: 'rage_naiwa', x: 890, y: 332 },
            { id: 'sushi_naiwa', x: 910, y: 446 }
          ],
          props: [
            { type: 'snack_crate', x: 420, y: 330, drop: 'croissant_wave' },
            { type: 'vending_cart', x: 700, y: 462, drop: 'boba_chord' }
          ]
        },
        {
          lockX: 900,
          triggerX: 1040,
          alertTitle: '小 BOSS · 爆米花轰炸蛙！',
          alertSub: '全屏红圈延时轰炸，灵活走位闪避！',
          mobs: [
            { id: 'popcorn_boss', x: 1660, y: 390 },
            { id: 'rage_naiwa', x: 1550, y: 336 },
            { id: 'cheese_naiwa', x: 1710, y: 448 }
          ],
          props: [
            { type: 'snack_crate', x: 1180, y: 326, drop: 'popcorn_symphony' },
            { type: 'drink_barrel', x: 1500, y: 466, drop: 'heal' }
          ]
        },
        {
          lockX: 1800,
          triggerX: 1940,
          isBossZone: true,
          alertTitle: '终极 BOSS · 宇航员奶蛙！',
          alertSub: '半血切入失重紫金二阶段，召唤陨石雨！',
          mobs: [
            { id: 'astronaut_boss', x: 2540, y: 390 }
          ],
          props: [
            { type: 'vending_cart', x: 2040, y: 322, drop: 'popcorn_symphony' },
            { type: 'drink_barrel', x: 2260, y: 468, drop: 'heal' }
          ]
        }
      ]
    }
  ];

  // =========================================================================
  // DOM 缓存与运行时状态
  // =========================================================================
  var canvas = null;
  var ctx = null;
  var dom = {};

  var mode = 'demo'; // 'demo' | 'playing' | 'paused' | 'victory' | 'gameover'
  var selectedStageIdx = 0;
  var state = null;
  var currentStageDef = null;
  var activeZoneIdx = 0;
  var zoneCleared = false;
  var stageElapsed = 0;
  var dessertsUsed = 0;
  var alertTimer = 0;
  var rapBeatTimer = 0;
  var rapBeatStep = 0;
  var hudPortraitTick = 0;
  var lastHudWeaponId = '';
  var delayedHpPct = 100;
  var delayedBossPct = 100;
  var isTouchMode = false;

  // PC 键盘与触控输入状态
  var keys = {};
  var joy = { active: false, pointerId: null, originX: 0, originY: 0, axisX: 0, axisY: 0 };

  // RAF 循环控制
  var rafId = 0;
  var lastFrameMs = 0;
  var lastRenderMs = 0;
  var demoAiTimer = 0;
  var demoMoveX = 1;
  var demoMoveY = 0;

  function $(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function callAudio(name, args) {
    var aud = global.QuestAudio;
    if (!aud || typeof aud[name] !== 'function') return;
    try {
      aud[name].apply(aud, args || []);
    } catch (e) {}
  }

  function getStageDef(idx) {
    var i = clamp(idx || 0, 0, BUILTIN_STAGES.length - 1);
    return BUILTIN_STAGES[i];
  }

  // =========================================================================
  // 本地战绩存储（键名 naiwa_quest_arcade_v2）与排行榜对接
  // =========================================================================
  function loadRecords() {
    var def = { bestScore: 0, bestCombo: 0, clearedStages: [false, false, false], stageScores: [0, 0, 0] };
    try {
      var raw = global.localStorage && global.localStorage.getItem(RECORDS_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestCombo: Number(parsed.bestCombo) || 0,
        clearedStages: Array.isArray(parsed.clearedStages) ? [!!parsed.clearedStages[0], !!parsed.clearedStages[1], !!parsed.clearedStages[2]] : [false, false, false],
        stageScores: Array.isArray(parsed.stageScores) ? [Number(parsed.stageScores[0]) || 0, Number(parsed.stageScores[1]) || 0, Number(parsed.stageScores[2]) || 0] : [0, 0, 0]
      };
    } catch (e) {
      return def;
    }
  }

  function saveRecords(rec) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(RECORDS_KEY, JSON.stringify(rec));
      }
    } catch (e) {}
  }

  function refreshStartRecordsUI() {
    var rec = loadRecords();
    if (dom.startBestScore) dom.startBestScore.textContent = String(rec.bestScore);
    var clearedCount = (rec.clearedStages[0] ? 1 : 0) + (rec.clearedStages[1] ? 1 : 0) + (rec.clearedStages[2] ? 1 : 0);
    if (dom.startClearedCount) dom.startClearedCount.textContent = clearedCount + ' / 3';

    var defaultMarks = ['街区开演', '热浪甜潮', '终极星域'];
    if (typeof document !== 'undefined') {
      for (var i = 0; i < 3; i++) {
        var el = document.querySelector('[data-clear-mark="' + i + '"]');
        if (el) {
          el.textContent = rec.clearedStages[i] ? '已通关 ★' : defaultMarks[i];
        }
        var card = document.querySelector('.stage-card[data-stage="' + i + '"]');
        if (card) {
          card.classList.toggle('cleared', !!rec.clearedStages[i]);
        }
      }
    }
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  // =========================================================================
  // 画布 DPR 适配（移动端上限 1.5，桌面端上限 2）
  // =========================================================================
  function resizeCanvas() {
    if (!canvas) return;
    var dpr = Math.min(global.devicePixelRatio || 1, isTouchMode ? 1.5 : 2);
    var targetW = Math.round(LOGICAL_W * dpr);
    var targetH = Math.round(LOGICAL_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // =========================================================================
  // 战区、零食箱、甜品掉落与拾取系统
  // =========================================================================
  function spawnZoneContent(zoneIndex) {
    var zone = currentStageDef.zones[zoneIndex];
    if (!zone) return;
    var Enemies = global.QuestEnemies;

    state.lockMinX = zone.lockX;
    state.lockMaxX = zone.lockX + LOGICAL_W;
    activeZoneIdx = zoneIndex;
    zoneCleared = false;
    state.showGoCue = false;

    if (Enemies && Array.isArray(zone.mobs)) {
      for (var i = 0; i < zone.mobs.length; i++) {
        var m = zone.mobs[i];
        var e = Enemies.createEnemy(m.id, {
          x: m.x,
          y: m.y,
          stageIndex: selectedStageIdx
        });
        state.enemies.push(e);
      }
    }

    if (Array.isArray(zone.props)) {
      for (var j = 0; j < zone.props.length; j++) {
        var pr = zone.props[j];
        state.props.push({
          id: 'prop_' + zoneIndex + '_' + j + '_' + Math.random().toString(36).slice(2, 6),
          type: pr.type || 'snack_crate',
          x: pr.x,
          y: pr.y,
          hp: 40,
          maxHp: 40,
          radius: 26,
          hitFlash: 0,
          hitCooldown: 0,
          drop: pr.drop || 'ice_cream_cone',
          broken: false
        });
      }
    }

    if (zone.alertTitle && mode === 'playing') {
      showWaveBanner(zone.isBossZone ? 'FINAL BOSS' : 'MINI BOSS', zone.alertTitle, zone.alertSub || '');
      callAudio('playBossWarning');
    } else if (mode === 'playing' && zoneIndex === 0) {
      showWaveBanner('ZONE 1 / 3', currentStageDef.name + ' · 开演！', '用「跳」连招积气，砸开补给箱换装强力甜品');
    }
    updateZoneProgressUI();
  }

  function spawnDropItem(x, y, dropId) {
    if (!state || !state.items) return;
    var isHeal = (dropId === 'heal');
    var meta = DESSERT_META[dropId] || DESSERT_META.ice_cream_cone;
    state.items.push({
      id: 'item_' + Math.random().toString(36).slice(2, 8),
      kind: isHeal ? 'heal' : 'dessert',
      dessertId: isHeal ? null : (DESSERT_META[dropId] ? dropId : 'ice_cream_cone'),
      label: isHeal ? '回血牛奶' : meta.name,
      x: clamp(x, state.lockMinX + 42, state.lockMaxX - 42),
      y: clamp(y, state.laneMinY + 10, state.laneMaxY - 10),
      z: 18,
      vz: 260,
      phase: Math.random() * 6.28,
      collected: false
    });
  }

  function smashProp(prop) {
    if (!prop || prop.broken) return;
    prop.broken = true;
    callAudio('playCrateSmash');
    if (global.QuestCombat) {
      global.QuestCombat.triggerShake(state, 4, 0.12);
      for (var d = 0; d < 8; d++) {
        global.QuestCombat.addEffect(state, {
          type: 'crate_debris',
          x: prop.x,
          y: prop.y,
          z: 16,
          vx: (Math.random() - 0.5) * 220,
          vy: -120 - Math.random() * 140,
          spin: (Math.random() - 0.5) * 16,
          color: d % 2 === 0 ? '#E0A450' : '#FFE082',
          life: 0.45,
          maxLife: 0.45
        });
      }
    }
    spawnDropItem(prop.x, prop.y, prop.drop);
  }

  function updatePropsAndItems(dt) {
    var Combat = global.QuestCombat;
    var p = state.player;
    var gravity = Combat ? Combat.DEFAULTS.GRAVITY : 1680;

    // 1. 零食箱受击检测（主角舞步、我方弹幕均可砸碎箱子）
    for (var i = 0; i < state.props.length; i++) {
      var prop = state.props[i];
      if (!prop || prop.broken) continue;
      if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - dt);
      if (prop.hitCooldown > 0) prop.hitCooldown = Math.max(0, prop.hitCooldown - dt);

      // 近战舞步判定
      if (p && !p.dead && p.action === 'dance' && prop.hitCooldown <= 0) {
        var dx = (prop.x - p.x) * p.facing;
        if (dx >= -26 && dx <= 108 && Math.abs(prop.y - p.y) <= 46) {
          prop.hp -= 24;
          prop.hitFlash = 0.18;
          prop.hitCooldown = 0.22;
          if (Combat) Combat.addFloatText(state, prop.x, prop.y, 44, '砸!', '#FFE082', 0.95);
          if (prop.hp <= 0) smashProp(prop);
          continue;
        }
      }

      // 玩家弹幕砸箱
      for (var j = 0; j < state.projectiles.length; j++) {
        var pr = state.projectiles[j];
        if (!pr || pr.owner !== 'player') continue;
        if (Math.abs(pr.x - prop.x) <= (pr.radius || 20) + prop.radius && Math.abs(pr.y - prop.y) <= 42) {
          prop.hp -= 26;
          prop.hitFlash = 0.16;
          if (!pr.pierce) pr.life = 0;
          if (prop.hp <= 0) {
            smashProp(prop);
            break;
          }
        }
      }
    }

    // 2. 掉落物弹跳物理 & 自动回血/空手自动拾取
    for (var k = state.items.length - 1; k >= 0; k--) {
      var it = state.items[k];
      if (!it || it.collected) {
        state.items.splice(k, 1);
        continue;
      }
      if (it.z > 0 || it.vz !== 0) {
        it.vz -= gravity * dt;
        it.z += it.vz * dt;
        if (it.z <= 0) {
          it.z = 0;
          it.vz = Math.abs(it.vz) > 120 ? -it.vz * 0.32 : 0;
        }
      }

      if (p && !p.dead && it.z <= 12) {
        var distX = Math.abs(p.x - it.x);
        var distY = Math.abs(p.y - it.y);
        if (it.kind === 'heal' && distX <= 46 && distY <= 34) {
          it.collected = true;
          var healAmt = Math.min(p.maxHp - p.hp, 78);
          p.hp = Math.min(p.maxHp, p.hp + 78);
          if (Combat) Combat.addFloatText(state, p.x, p.y, 82, '+' + (healAmt || 78) + ' HP 🥛', '#4ADE80', 1.2);
          if (mode === 'playing') callAudio('playHeal');
        } else if (it.kind === 'dessert' && p.weaponId === 'bare_hum' && distX <= 42 && distY <= 30) {
          // 空手时路过甜品自动装备
          pickupDessertItem(it);
        }
      }
    }
  }

  function findNearbyDessertItem() {
    if (!state || !state.player || !state.items) return null;
    var p = state.player;
    var best = null;
    var bestD = 9999;
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      if (!it || it.collected || it.kind !== 'dessert') continue;
      var dx = Math.abs(p.x - it.x);
      var dy = Math.abs(p.y - it.y);
      if (dx <= 78 && dy <= 48) {
        var d = dx + dy * 1.5;
        if (d < bestD) {
          bestD = d;
          best = it;
        }
      }
    }
    return best;
  }

  function pickupDessertItem(item) {
    if (!item || item.collected || !state || !state.player) return false;
    var p = state.player;
    var Combat = global.QuestCombat;
    var prevWeapon = p.weaponId;
    var prevDur = p.weaponDurability;

    item.collected = true;
    if (Combat) Combat.equipWeapon(p, item.dessertId, state);

    // 若原本手里已有未耗尽的其他甜品，则换下留在地上方便随时切换
    if (prevWeapon && prevWeapon !== 'bare_hum' && prevWeapon !== item.dessertId && prevDur > 0) {
      var swapped = DESSERT_META[prevWeapon] || DESSERT_META.ice_cream_cone;
      state.items.push({
        id: 'swap_' + Math.random().toString(36).slice(2, 8),
        kind: 'dessert',
        dessertId: prevWeapon,
        label: swapped.name,
        x: clamp(p.x - p.facing * 28, state.lockMinX + 42, state.lockMaxX - 42),
        y: clamp(p.y + 8, state.laneMinY + 10, state.laneMaxY - 10),
        z: 10,
        vz: 160,
        phase: 0,
        collected: false
      });
    }
    if (mode === 'playing') {
      var meta = DESSERT_META[item.dessertId] || {};
      callAudio('playPickup', [meta.rarity || 'white']);
    }
    return true;
  }

  function tryPickupOrSwap() {
    var near = findNearbyDessertItem();
    if (!near) return false;
    return pickupDessertItem(near);
  }

  // =========================================================================
  // 战斗操作统一封装（PC & 触屏共用）
  // =========================================================================
  function doDance() {
    if (mode !== 'playing' || !state || state.victoryMode) return;
    if (global.QuestCombat) {
      var ok = global.QuestCombat.triggerDance(state);
      if (ok) callAudio('playDanceSwing', [state.player.comboStep || 1]);
    }
  }

  function doSing() {
    if (mode !== 'playing' || !state || state.victoryMode) return;
    if (global.QuestCombat) {
      var prevW = state.player.weaponId;
      var ok = global.QuestCombat.triggerSing(state);
      if (ok && prevW && prevW !== 'bare_hum') {
        dessertsUsed += 1;
      }
    }
  }

  function doRap() {
    if (mode !== 'playing' || !state || state.victoryMode) return;
    if (global.QuestCombat) {
      var ok = global.QuestCombat.triggerRap(state);
      if (ok) {
        rapBeatTimer = 0.25;
        rapBeatStep = 0;
        callAudio('playRapActivate');
      }
    }
  }

  function doJump(allowPickupFirst) {
    if (mode !== 'playing' || !state || state.victoryMode) return;
    if (allowPickupFirst && tryPickupOrSwap()) return;
    if (global.QuestCombat) {
      global.QuestCombat.triggerJump(state);
    }
  }

  // =========================================================================
  // 通关两拍胜利演出（0.6s 慢动作定格 -> 0.85s 马步招架 -> 1.8s 狂笑彩带 -> 结算卡）
  // =========================================================================
  function spawnVictoryConfetti() {
    var colors = ['#FFE045', '#FF6B9D', '#38BDF8', '#4ADE80', '#C084FC', '#FB923C', '#FFFFFF'];
    state.confetti = [];
    for (var i = 0; i < 96; i++) {
      state.confetti.push({
        x: Math.random() * LOGICAL_W,
        y: -20 - Math.random() * 240,
        vx: (Math.random() - 0.5) * 140,
        vy: 110 + Math.random() * 190,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length]
      });
    }
  }

  function startVictorySequence() {
    if (!state || state.victoryMode) return;
    mode = 'victory';
    state.victoryMode = true;
    state.victoryBeat = 'slowmo';
    state.victoryTimer = 0;
    state.victoryLaughPhase = 0;
    state.showGoCue = false;
    state.confetti = [];

    // 清屏敌弹、敌方地面危险区与残余小怪
    state.projectiles = [];
    state.hazards = [];
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (e && !e.dead && !e.isBoss) {
        e.hp = 0;
        e.dead = true;
        e.deathTimer = 0;
      }
    }
    if (global.QuestCombat) {
      global.QuestCombat.triggerShake(state, 11, 0.32);
    }
    callAudio('playEnemyDefeat', [true]);
  }

  function updateVictorySequence(dt) {
    state.victoryTimer += dt;
    var p = state.player;

    if (state.victoryBeat === 'slowmo') {
      // 第 0 拍：0.60s 慢动作击杀定格
      var slowDt = dt * 0.22;
      if (global.QuestCombat) global.QuestCombat.update(state, slowDt, {});
      if (global.QuestEnemies) global.QuestEnemies.updateAll(state, slowDt);
      if (state.victoryTimer >= 0.60) {
        // 进入第 1 拍：主角归位聚光灯中央，摆出招牌马步招架姿势保持 0.85s
        state.victoryBeat = 'parry';
        state.victoryTimer = 0;
        state.enemies = [];
        p.action = 'victory';
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.z = 0;
        p.facing = 1;
        p.hurtTimer = 0;
        p.rapTimer = 0;
        p.rapActive = false;
        callAudio('playDanceSwing', [3]);
      }
      return;
    }

    // 聚光灯中心平滑归位
    var centerX = (state.cameraX || 0) + LOGICAL_W * 0.5;
    var centerY = 398;
    p.x += (centerX - p.x) * Math.min(1, dt * 10);
    p.y += (centerY - p.y) * Math.min(1, dt * 10);
    p.z = 0;
    state.time += dt;

    if (state.victoryBeat === 'parry') {
      if (state.victoryTimer >= 0.85) {
        // 进入第 2 拍：切换大笑奶蛙前仰后合狂笑 + 彩带礼花 + 播放 finale-laugh.mp3！
        state.victoryBeat = 'laugh';
        state.victoryTimer = 0;
        state.victoryLaughPhase = 0;
        spawnVictoryConfetti();
        callAudio('playVictoryLaugh');
        callAudio('playVictoryFanfare');
      }
      return;
    }

    if (state.victoryBeat === 'laugh' || state.victoryBeat === 'done') {
      state.victoryLaughPhase += dt * 12;
      var cf = state.confetti || [];
      for (var i = 0; i < cf.length; i++) {
        var c = cf[i];
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
        if (c.y > LOGICAL_H + 20) {
          c.y = -18;
          c.x = Math.random() * LOGICAL_W;
        }
      }
      if (state.victoryBeat === 'laugh' && state.victoryTimer >= 1.80) {
        state.victoryBeat = 'done';
        finishRun(true);
      }
    }
  }

  // =========================================================================
  // 结算与 PlayroomStore 实时排行榜提交
  // =========================================================================
  function calcGrade(score, hpRatio, elapsed) {
    if (score >= 4200 && hpRatio >= 0.65 && elapsed <= 150) return 'S+';
    if (score >= 2800 && hpRatio >= 0.40) return 'S';
    if (score >= 1600) return 'A';
    return 'B';
  }

  function finishRun(isWin) {
    if (!state) return;
    if (!isWin) {
      mode = 'gameover';
      callAudio('playDefeat');
    }

    var p = state.player;
    var hpRatio = p ? (p.hp / Math.max(1, p.maxHp)) : 0;
    var clearBonus = isWin ? (1000 + Math.round(hpRatio * 600) + Math.max(0, 400 - Math.floor(stageElapsed) * 2)) : 0;
    var finalScore = Math.round((state.score || 0) + (state.maxCombo || 0) * 18 + clearBonus);
    var grade = isWin ? calcGrade(finalScore, hpRatio, stageElapsed) : 'C';

    // 更新本地战绩 (naiwa_quest_arcade_v2)
    var rec = loadRecords();
    if (finalScore > rec.bestScore) rec.bestScore = finalScore;
    if ((state.maxCombo || 0) > rec.bestCombo) rec.bestCombo = state.maxCombo || 0;
    if (isWin) {
      rec.clearedStages[selectedStageIdx] = true;
      if (finalScore > (rec.stageScores[selectedStageIdx] || 0)) {
        rec.stageScores[selectedStageIdx] = finalScore;
      }
    }
    var allCleared = rec.clearedStages[0] && rec.clearedStages[1] && rec.clearedStages[2];
    saveRecords(rec);
    refreshStartRecordsUI();

    // 提交实时排行榜 PlayroomStore
    var rankHint = '';
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function' && (isWin || finalScore > 0)) {
      try {
        var stageLabel = allCleared && isWin ? '全通3关' : currentStageDef.shortName;
        var res = global.PlayroomStore.submitScore('naiwa-quest', finalScore, {
          stage: stageLabel,
          grade: grade,
          maxCombo: state.maxCombo || 0,
          power: Math.max(100, Math.round(finalScore * 0.25 + dessertsUsed * 15)),
          clearTime: Math.round(stageElapsed),
          dessertsUsed: dessertsUsed,
          allCleared: allCleared
        });
        if (res && res.rank > 0) {
          rankHint = ' · 🏆 实时榜第 ' + res.rank + ' 名' + (res.isPersonalBest ? ' (新纪录!)' : '');
        }
      } catch (e) {}
    }

    // 渲染结算弹窗
    if (dom.endBadge) dom.endBadge.textContent = isWin ? (allCleared ? 'ALL STAGES CLEAR!' : 'STAGE CLEAR!') : 'KNOCKED OUT';
    if (dom.endTitle) dom.endTitle.textContent = isWin ? (allCleared && selectedStageIdx === 2 ? '🎉 全通三大甜品圣地！' : '🎉 ' + currentStageDef.shortName + ' 通关大捷！') : '💥 体力耗尽，差一点点！';
    if (dom.endSub) {
      dom.endSub.textContent = (isWin ? '使用甜品 ' + dessertsUsed + ' 次 · 招牌招架后爆笑凯旋' : '已使用甜品 ' + dessertsUsed + ' 次，换个甜品再来一战！') + rankHint;
    }
    if (dom.endScore) dom.endScore.textContent = String(finalScore);
    if (dom.endCombo) dom.endCombo.textContent = String(state.maxCombo || 0);
    if (dom.endTime) dom.endTime.textContent = formatTime(stageElapsed);
    if (dom.endStageName) dom.endStageName.textContent = currentStageDef.name;
    if (dom.endGrade) dom.endGrade.textContent = grade;

    if (dom.btnNextStage) {
      var hasNext = isWin && selectedStageIdx < BUILTIN_STAGES.length - 1;
      dom.btnNextStage.classList.toggle('hidden', !hasNext);
    }
    showModal(dom.endModal);
    hideHudForModal();
  }

  // =========================================================================
  // 启动正式关卡 / 实时演示模式 / 暂停切换
  // =========================================================================
  function initDemoScene(stageIdx) {
    selectedStageIdx = clamp(stageIdx || 0, 0, BUILTIN_STAGES.length - 1);
    currentStageDef = getStageDef(selectedStageIdx);
    mode = 'demo';

    var Combat = global.QuestCombat;
    var Enemies = global.QuestEnemies;
    state = Combat.createCombatState({
      stageIndex: selectedStageIdx,
      lockMinX: 0,
      lockMaxX: currentStageDef.length || 2640,
      playerOpts: { x: 260, y: 386, weaponId: selectedStageIdx === 0 ? 'donut_ring' : (selectedStageIdx === 1 ? 'boba_chord' : 'popcorn_symphony') }
    });
    state.props = [
      { id: 'demo_p1', type: 'snack_crate', x: 520, y: 332, hp: 50, maxHp: 50, radius: 26, drop: 'ice_cream_cone', broken: false },
      { id: 'demo_p2', type: 'drink_barrel', x: 780, y: 454, hp: 50, maxHp: 50, radius: 26, drop: 'burger_bass', broken: false }
    ];
    state.items = [
      { id: 'demo_it1', kind: 'dessert', dessertId: 'burger_bass', label: '巨无霸汉堡', x: 640, y: 422, z: 0, vz: 0, phase: 0, collected: false }
    ];

    var demoPool = currentStageDef.demoMobs || ['banana_naiwa', 'cheese_naiwa', 'cactus_naiwa'];
    if (Enemies) {
      for (var i = 0; i < 3; i++) {
        state.enemies.push(Enemies.createEnemy(demoPool[i % demoPool.length], {
          x: 560 + i * 110,
          y: 340 + i * 44,
          stageIndex: selectedStageIdx
        }));
      }
    }

    // 同步选中卡片高亮与 aria-checked
    if (typeof document !== 'undefined') {
      var cards = document.querySelectorAll('#stageCards .stage-card');
      for (var c = 0; c < cards.length; c++) {
        var isAct = Number(cards[c].getAttribute('data-stage')) === selectedStageIdx;
        cards[c].classList.toggle('active', isAct);
        cards[c].setAttribute('aria-checked', isAct ? 'true' : 'false');
      }
    }
    refreshStartRecordsUI();
    showModal(dom.startModal);
    hideHudForModal();
  }

  function startStage(stageIdx) {
    callAudio('unlock');
    callAudio('stopLaugh');
    callAudio('playUiClick');

    selectedStageIdx = clamp(stageIdx != null ? stageIdx : selectedStageIdx, 0, BUILTIN_STAGES.length - 1);
    currentStageDef = getStageDef(selectedStageIdx);
    mode = 'playing';
    stageElapsed = 0;
    dessertsUsed = 0;
    alertTimer = 0;
    rapBeatTimer = 0;
    rapBeatStep = 0;
    delayedHpPct = 100;
    delayedBossPct = 100;
    lastHudWeaponId = '';
    clearKeys();

    var Combat = global.QuestCombat;
    state = Combat.createCombatState({
      stageIndex: selectedStageIdx,
      lockMinX: 0,
      lockMaxX: LOGICAL_W,
      playerOpts: { x: 165, y: 390, weaponId: 'bare_hum' }
    });
    state.props = [];
    state.items = [];
    state.showGoCue = false;
    state.victoryMode = false;
    state.victoryBeat = null;
    state.victoryTimer = 0;
    state.victoryLaughPhase = 0;
    state.confetti = [];

    spawnZoneContent(0);

    hideAllModals();
    showHudForPlay();
    if (dom.hudStageName) dom.hudStageName.textContent = currentStageDef.shortName;
    updateHud(0);
  }

  function togglePause(forcePause) {
    if (mode === 'playing') {
      mode = 'paused';
      clearKeys();
      callAudio('suspend');
      if (dom.pauseSub) {
        dom.pauseSub.textContent = currentStageDef.shortName + ' · 战区 ' + (activeZoneIdx + 1) + ' / ' + currentStageDef.zones.length + '，随时继续开跳！';
      }
      showModal(dom.pauseModal);
    } else if (mode === 'paused' && !forcePause) {
      mode = 'playing';
      callAudio('resume');
      hideAllModals();
    }
  }

  // =========================================================================
  // UI 显隐与 HUD 实时同步
  // =========================================================================
  function hideAllModals() {
    if (dom.startModal) dom.startModal.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.endModal) dom.endModal.classList.add('hidden');
  }

  function showModal(el) {
    hideAllModals();
    if (el) el.classList.remove('hidden');
  }

  function showHudForPlay() {
    if (dom.topHud) dom.topHud.classList.remove('hidden');
    if (dom.desktopSkillBar) dom.desktopSkillBar.classList.toggle('hidden', isTouchMode);
    if (dom.touchControls) dom.touchControls.classList.toggle('hidden', !isTouchMode);
  }

  function hideHudForModal() {
    if (dom.topHud) dom.topHud.classList.add('hidden');
    if (dom.desktopSkillBar) dom.desktopSkillBar.classList.add('hidden');
    if (dom.touchControls) dom.touchControls.classList.add('hidden');
    if (dom.goBanner) dom.goBanner.classList.add('hidden');
    if (dom.rapBanner) dom.rapBanner.classList.add('hidden');
    if (dom.comboBadge) dom.comboBadge.classList.add('hidden');
    if (dom.waveBanner) dom.waveBanner.classList.add('hidden');
    if (dom.pickupToast) dom.pickupToast.classList.add('hidden');
  }

  function showWaveBanner(badge, title, sub) {
    if (!dom.waveBanner) return;
    if (dom.waveBannerBadge) dom.waveBannerBadge.textContent = badge || 'WARNING';
    if (dom.waveBannerTitle) dom.waveBannerTitle.textContent = title || '';
    if (dom.waveBannerSub) dom.waveBannerSub.textContent = sub || '';
    dom.waveBanner.classList.remove('hidden');
    alertTimer = 2.6;
  }

  function updateZoneProgressUI(aliveCount) {
    var total = currentStageDef ? currentStageDef.zones.length : 3;
    if (dom.hudZoneLabel) dom.hudZoneLabel.textContent = '战区 ' + (activeZoneIdx + 1) + ' / ' + total;
    if (dom.hudRemainLabel && typeof aliveCount === 'number') {
      dom.hudRemainLabel.textContent = '剩余敌军 ' + aliveCount;
    }
    if (dom.hudStageProgressBar && state && state.player && currentStageDef) {
      var stageLen = Math.max(960, currentStageDef.length || 2640);
      var pct = clamp((state.player.x / (stageLen - 180)) * 100, 0, 100);
      dom.hudStageProgressBar.style.width = pct.toFixed(1) + '%';
    }
  }

  function updateHud(dt) {
    if (!state || !state.player) return;
    var p = state.player;
    var Renderer = global.QuestRenderer;

    // 血条与缓降残影
    var hpPct = clamp((p.hp / Math.max(1, p.maxHp)) * 100, 0, 100);
    delayedHpPct += (hpPct - delayedHpPct) * Math.min(1, (dt || 0.016) * 6);
    if (dom.hudHpBar) dom.hudHpBar.style.width = hpPct.toFixed(1) + '%';
    if (dom.hudHpDelayed) dom.hudHpDelayed.style.width = Math.max(hpPct, delayedHpPct).toFixed(1) + '%';
    if (dom.hudHpText) dom.hudHpText.textContent = Math.ceil(p.hp) + '/' + p.maxHp;

    // Rap 气槽 / 觉醒 / CD
    var qiPct = p.rapActive
      ? clamp((p.rapTimer / Math.max(0.1, p.rapMaxDuration || 9)) * 100, 0, 100)
      : clamp((p.qi / Math.max(1, p.maxQi || 100)) * 100, 0, 100);
    var isRapReady = !p.rapActive && p.qi >= 100 && p.rapCd <= 0;
    if (dom.hudQiBar) dom.hudQiBar.style.width = qiPct.toFixed(1) + '%';
    if (dom.hudQiText) dom.hudQiText.textContent = p.rapActive ? (p.rapTimer.toFixed(1) + 's') : (Math.floor(p.qi) + '%');
    if (dom.hudQiRow) {
      dom.hudQiRow.classList.toggle('rap-ready', isRapReady);
      dom.hudQiRow.classList.toggle('rap-active', !!p.rapActive);
      dom.hudQiRow.classList.toggle('rap-cooling', !p.rapActive && p.rapCd > 0.1);
    }
    if (dom.hudRapCd) {
      if (p.rapActive) {
        dom.hudRapCd.textContent = '觉醒中';
      } else if (p.rapCd > 0.1) {
        dom.hudRapCd.textContent = 'CD ' + Math.ceil(p.rapCd) + 's';
      } else if (p.qi >= 100) {
        dom.hudRapCd.textContent = '就绪!';
      } else {
        dom.hudRapCd.textContent = '蓄力';
      }
    }
    if (dom.hudRapCrown) dom.hudRapCrown.classList.toggle('hidden', !p.rapActive);
    if (dom.rapBanner) dom.rapBanner.classList.toggle('hidden', !p.rapActive);

    // 触控 Rap / 唱 / 跃 按钮动态反馈
    if (dom.touchRapBadge) {
      dom.touchRapBadge.textContent = p.rapActive ? (p.rapTimer.toFixed(1) + 's') : (p.rapCd > 0.1 ? ('CD ' + Math.ceil(p.rapCd) + 's') : (p.qi >= 100 ? '就绪!' : Math.floor(qiPct) + '%'));
    }
    if (dom.btnTouchRap) dom.btnTouchRap.classList.toggle('rap-ready', isRapReady);

    var nearDessert = findNearbyDessertItem();
    if (dom.pickupToast) {
      dom.pickupToast.classList.toggle('hidden', !nearDessert || mode !== 'playing');
      if (nearDessert && dom.pickupToastName) {
        dom.pickupToastName.textContent = nearDessert.label || '甜品';
      }
    }
    if (dom.btnTouchLeap) {
      dom.btnTouchLeap.classList.toggle('can-pickup', !!nearDessert);
    }
    if (dom.touchLeapLabel) {
      dom.touchLeapLabel.textContent = nearDessert ? '拾取' : '跃';
    }

    // 当前手持甜品槽
    var wId = p.weaponId || 'bare_hum';
    var meta = DESSERT_META[wId] || DESSERT_META.bare_hum;
    if (wId !== lastHudWeaponId) {
      lastHudWeaponId = wId;
      if (dom.hudDessertName) dom.hudDessertName.textContent = meta.name;
      if (dom.hudDessertTier) dom.hudDessertTier.textContent = meta.tier;
      if (dom.hudDessertIcon) dom.hudDessertIcon.textContent = meta.emoji;
      if (dom.touchSingIcon) dom.touchSingIcon.textContent = meta.emoji;
      if (dom.hudDessertSlot) {
        dom.hudDessertSlot.className = 'dessert-slot rarity-' + meta.rarity;
      }
    }
    var durPct = (wId === 'bare_hum' || p.rapActive) ? 100 : clamp((p.weaponDurability / Math.max(1, p.weaponMaxDurability || 1)) * 100, 0, 100);
    if (dom.hudDessertDurBar) dom.hudDessertDurBar.style.width = durPct.toFixed(1) + '%';
    if (dom.hudDessertDurText) dom.hudDessertDurText.textContent = wId === 'bare_hum' ? '∞' : (p.rapActive ? 'FREE' : (p.weaponDurability + '/' + p.weaponMaxDurability));
    if (dom.touchSingDur) {
      dom.touchSingDur.textContent = wId === 'bare_hum' ? '干唱' : (p.rapActive ? '∞' : (p.weaponDurability + '次'));
    }

    // 分数与连击
    if (dom.hudScore) dom.hudScore.textContent = String(state.score || 0);
    var showCombo = (state.combo || 0) >= 2;
    if (dom.hudComboMini) dom.hudComboMini.classList.toggle('hidden', !showCombo);
    if (dom.hudComboMiniNum) dom.hudComboMiniNum.textContent = String(state.combo || 0);
    if (dom.comboBadge) dom.comboBadge.classList.toggle('hidden', !showCombo || mode !== 'playing');
    if (dom.comboNum) dom.comboNum.textContent = String(state.combo || 0);
    if (dom.goBanner) dom.goBanner.classList.toggle('hidden', !state.showGoCue || mode !== 'playing');

    // 战区进度与剩余敌军数
    var aliveEnemies = 0;
    for (var ei = 0; ei < state.enemies.length; ei++) {
      if (state.enemies[ei] && !state.enemies[ei].dead) aliveEnemies += 1;
    }
    updateZoneProgressUI(aliveEnemies);

    // Boss 多管血条
    var boss = global.QuestEnemies ? global.QuestEnemies.getActiveBoss(state) : null;
    if (dom.bossHud) {
      dom.bossHud.classList.toggle('hidden', !boss);
      if (boss) {
        var bars = Math.max(1, boss.bars || 1);
        var perBar = boss.maxHp / bars;
        var curBarIdx = Math.min(bars - 1, Math.floor(Math.max(0, boss.hp - 0.01) / perBar));
        var curBarPct = clamp(((boss.hp - curBarIdx * perBar) / perBar) * 100, 0, 100);
        delayedBossPct += (curBarPct - delayedBossPct) * Math.min(1, (dt || 0.016) * 7);
        if (dom.bossName) dom.bossName.textContent = boss.name + (bars > 1 ? (' ×' + (curBarIdx + 1)) : '');
        if (dom.bossPhaseTag) {
          dom.bossPhaseTag.textContent = boss.phase >= 2 ? 'P2 失重' : (boss.isBoss ? 'BOSS' : 'MINI');
          dom.bossPhaseTag.classList.toggle('phase-2', boss.phase >= 2);
        }
        if (dom.bossHpText) {
          var totalPct = Math.ceil((Math.max(0, boss.hp) / Math.max(1, boss.maxHp)) * 100);
          dom.bossHpText.textContent = totalPct + '%';
        }
        if (dom.bossCurFill) dom.bossCurFill.style.width = curBarPct.toFixed(1) + '%';
        if (dom.bossDelayedFill) dom.bossDelayedFill.style.width = Math.max(curBarPct, delayedBossPct).toFixed(1) + '%';
        if (dom.bossUnderFill) dom.bossUnderFill.style.width = curBarIdx > 0 ? '100%' : '0%';
        if (dom.bossPhaseDivider) dom.bossPhaseDivider.classList.toggle('hidden', boss.id !== 'astronaut_boss');
      }
    }

    // 头像小画布低频刷新（省电）
    hudPortraitTick -= (dt || 0.016);
    if (hudPortraitTick <= 0 && Renderer && dom.hudAvatarCanvas) {
      hudPortraitTick = 0.12;
      Renderer.drawHudPortrait(dom.hudAvatarCanvas, state);
      if (dom.hudAvatar) dom.hudAvatar.classList.add('has-canvas');
    }

    if (alertTimer > 0) {
      alertTimer -= (dt || 0.016);
      if (alertTimer <= 0 && dom.waveBanner) dom.waveBanner.classList.add('hidden');
    }
  }

  // =========================================================================
  // 每帧游戏逻辑（演示 AI + 正式闯关 + 战区推进 + 相机跟踪）
  // =========================================================================
  function updateDemoAI(dt) {
    var p = state.player;
    var Combat = global.QuestCombat;
    var Enemies = global.QuestEnemies;
    if (!p || !Combat) return;

    p.hp = p.maxHp; // 演示模式永不阵亡
    demoAiTimer -= dt;

    // 补充演示小怪
    var aliveCount = 0;
    var nearest = null;
    var bestD = 9999;
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (!e || e.dead) continue;
      aliveCount += 1;
      var d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
    if (aliveCount < 3 && Enemies) {
      var pool = currentStageDef.demoMobs || ['banana_naiwa', 'cheese_naiwa'];
      var pick = pool[Math.floor(Math.random() * pool.length)];
      state.enemies.push(Enemies.createEnemy(pick, {
        x: clamp(p.x + (Math.random() < 0.65 ? 280 : -240), 80, (currentStageDef.length || 2600) - 80),
        y: state.laneMinY + 35 + Math.random() * (state.laneMaxY - state.laneMinY - 70),
        stageIndex: selectedStageIdx
      }));
    }

    if (nearest) {
      var dx = nearest.x - p.x;
      var dy = nearest.y - p.y;
      demoMoveX = Math.abs(dx) > 76 ? (dx > 0 ? 1 : -1) : 0;
      demoMoveY = Math.abs(dy) > 22 ? (dy > 0 ? 1 : -1) : 0;
      p.facing = dx >= 0 ? 1 : -1;
      if (demoAiTimer <= 0) {
        if (Math.abs(dx) <= 105 && Math.abs(dy) <= 36) {
          Combat.triggerDance(state);
          demoAiTimer = 0.24;
        } else if (Math.abs(dx) <= 340 && Math.abs(dy) <= 44 && Math.random() < 0.45) {
          p.weaponDurability = Math.max(4, p.weaponDurability || 6);
          Combat.triggerSing(state);
          demoAiTimer = 0.55;
        } else {
          demoAiTimer = 0.18;
        }
      }
    } else {
      demoMoveX = 1;
      demoMoveY = 0;
    }

    // 演示镜头缓慢跟着主角游街
    var stageLen = currentStageDef.length || 2600;
    if (p.x > stageLen - 260) p.x = 200;
    var targetCam = clamp(p.x - LOGICAL_W * 0.36, 0, Math.max(0, stageLen - LOGICAL_W));
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 4);

    var hitStopped = Combat.update(state, dt, { axisX: demoMoveX, axisY: demoMoveY });
    if (!hitStopped && Enemies) {
      Enemies.updateAll(state, dt);
    }
    updatePropsAndItems(dt);
  }

  function gatherPlayerInput() {
    var ax = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    var ay = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (joy.active && (Math.abs(joy.axisX) > 0.05 || Math.abs(joy.axisY) > 0.05)) {
      ax = joy.axisX;
      ay = joy.axisY;
    }
    return {
      left: ax < -0.15,
      right: ax > 0.15,
      up: ay < -0.15,
      down: ay > 0.15,
      axisX: ax,
      axisY: ay
    };
  }

  function updatePlaying(dt) {
    var Combat = global.QuestCombat;
    var Enemies = global.QuestEnemies;
    if (!state || !Combat) return;

    stageElapsed += dt;
    var input = gatherPlayerInput();
    var hitStopped = Combat.update(state, dt, input);
    if (!hitStopped && Enemies) {
      Enemies.updateAll(state, dt);
    }
    updatePropsAndItems(dt);

    // Rap 模式 4 拍节奏鼓点反馈
    if (state.player && state.player.rapActive) {
      rapBeatTimer -= dt;
      if (rapBeatTimer <= 0) {
        rapBeatTimer = 0.42;
        callAudio('playRapBeat', [rapBeatStep]);
        rapBeatStep = (rapBeatStep + 1) % 4;
      }
    }

    // 检测玩家阵亡
    if (state.player && state.player.dead) {
      finishRun(false);
      return;
    }

    // 战区清怪与 GO! ➔ 推进 / 关底 Boss 击杀判定
    var aliveEnemies = 0;
    for (var i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i] && !state.enemies[i].dead) aliveEnemies += 1;
    }

    var zone = currentStageDef.zones[activeZoneIdx];
    if (aliveEnemies === 0 && !zoneCleared) {
      zoneCleared = true;
      if (zone && zone.isBossZone) {
        // 击败关底 Boss -> 进入严格两拍胜利演出！
        startVictorySequence();
        return;
      }
      var nextZone = currentStageDef.zones[activeZoneIdx + 1];
      if (nextZone) {
        state.lockMaxX = nextZone.lockX + LOGICAL_W;
        state.showGoCue = true;
        callAudio('playGoCue');
      }
    }

    // 解锁推进期间：相机随主角前进，踏入下个战区触发新波次
    if (zoneCleared) {
      var nextZ = currentStageDef.zones[activeZoneIdx + 1];
      if (nextZ) {
        var desiredCam = clamp(state.player.x - LOGICAL_W * 0.35, state.cameraX, nextZ.lockX);
        state.cameraX += (desiredCam - state.cameraX) * Math.min(1, dt * 6);
        state.lockMinX = Math.max(state.lockMinX, state.cameraX);
        if (state.player.x >= nextZ.triggerX) {
          state.cameraX = nextZ.lockX;
          spawnZoneContent(activeZoneIdx + 1);
        }
      }
    } else if (zone) {
      state.cameraX += (zone.lockX - state.cameraX) * Math.min(1, dt * 6);
    }

    updateHud(dt);
  }

  // =========================================================================
  // 主帧循环（60FPS 温控节流 + visibilitychange 保护）
  // =========================================================================
  function loop(nowMs) {
    rafId = global.requestAnimationFrame(loop);
    if (typeof document !== 'undefined' && document.hidden) return;
    if (lastRenderMs && (nowMs - lastRenderMs) < MIN_FRAME_MS) return;

    var dt = lastFrameMs ? clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.05) : 0.016;
    lastFrameMs = nowMs;
    lastRenderMs = nowMs;

    if (mode === 'demo') {
      updateDemoAI(dt);
    } else if (mode === 'playing') {
      updatePlaying(dt);
    } else if (mode === 'victory') {
      updateVictorySequence(dt);
    }

    if (ctx && state && global.QuestRenderer) {
      global.QuestRenderer.render(ctx, state, { width: LOGICAL_W, height: LOGICAL_H });
    }
  }

  // =========================================================================
  // PC 键盘、鼠标与移动端 360° 虚拟摇杆 + 四键触控绑定
  // =========================================================================
  var touchBtnResetters = [];

  function clearKeys() {
    keys = {};
    joy.active = false;
    joy.pointerId = null;
    joy.axisX = 0;
    joy.axisY = 0;
    if (dom.touchJoystick) dom.touchJoystick.classList.add('hidden');
    for (var i = 0; i < touchBtnResetters.length; i++) {
      touchBtnResetters[i]();
    }
  }

  function enableTouchMode() {
    if (isTouchMode) return;
    isTouchMode = true;
    resizeCanvas();
    if (mode === 'playing') showHudForPlay();
  }

  function bindInputs() {
    global.addEventListener('keydown', function (ev) {
      var code = ev.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(code) !== -1) {
        ev.preventDefault();
      }
      var wasDown = !!keys[code];
      keys[code] = true;

      if (code === 'KeyP' || code === 'Escape') {
        if (mode === 'playing' || mode === 'paused') togglePause();
        return;
      }
      if (code === 'KeyM') {
        toggleMuteUI();
        return;
      }
      if (mode !== 'playing' || wasDown) return;

      callAudio('unlock');
      if (code === 'KeyJ') doDance();
      else if (code === 'KeyK') doSing();
      else if (code === 'KeyL' || code === 'KeyU' || code === 'KeyR') doRap();
      else if (code === 'Space' || code === 'KeyI') doJump(true);
      else if (code === 'KeyE') tryPickupOrSwap();
    });

    global.addEventListener('keyup', function (ev) {
      keys[ev.code] = false;
    });

    global.addEventListener('blur', clearKeys);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          clearKeys();
          if (mode === 'playing') togglePause(true);
          callAudio('suspend');
        } else {
          lastFrameMs = 0;
          if (mode !== 'paused') callAudio('resume');
        }
      });
    }

    // 鼠标左右键：左键「跳」连招，右键「唱」甜品技（触屏模式屏蔽兼容 mousedown 防误触）
    if (canvas) {
      canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
      canvas.addEventListener('mousedown', function (ev) {
        if (mode !== 'playing' || isTouchMode) return;
        callAudio('unlock');
        if (ev.button === 0) doDance();
        else if (ev.button === 2) doSing();
      });
    }

    // 自动探测触屏
    if (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) {
      isTouchMode = true;
    }
    global.addEventListener('touchstart', function () {
      enableTouchMode();
    }, { passive: true, once: true });

    // 左下动态 360° 虚拟摇杆（纯移动，独立 pointerId 不与右手技能键抢占触点）
    if (dom.joystickZone) {
      var getJoyMaxR = function () {
        return (global.innerHeight <= 520 && global.innerWidth > global.innerHeight) ? 40 : 46;
      };
      dom.joystickZone.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        enableTouchMode();
        callAudio('unlock');
        if (joy.active) return;
        joy.active = true;
        joy.pointerId = ev.pointerId;
        joy.originX = ev.clientX;
        joy.originY = ev.clientY;
        joy.axisX = 0;
        joy.axisY = 0;
        try { dom.joystickZone.setPointerCapture(ev.pointerId); } catch (e) {}
        if (dom.touchJoystick && dom.joystickBase) {
          var rect = dom.stageFrame ? dom.stageFrame.getBoundingClientRect() : { left: 0, top: 0 };
          dom.joystickBase.style.left = (ev.clientX - rect.left) + 'px';
          dom.joystickBase.style.top = (ev.clientY - rect.top) + 'px';
          dom.touchJoystick.classList.remove('hidden');
        }
        if (dom.joystickKnob) dom.joystickKnob.style.transform = 'translate(0px, 0px)';
      });

      dom.joystickZone.addEventListener('pointermove', function (ev) {
        if (!joy.active || ev.pointerId !== joy.pointerId) return;
        ev.preventDefault();
        var maxR = getJoyMaxR();
        var dx = ev.clientX - joy.originX;
        var dy = ev.clientY - joy.originY;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var clamped = Math.min(dist, maxR);
        var ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
        var kx = Math.cos(ang) * clamped;
        var ky = Math.sin(ang) * clamped;
        joy.axisX = dist > 7 ? (kx / maxR) : 0;
        joy.axisY = dist > 7 ? (ky / maxR) : 0;
        if (dom.joystickKnob) {
          dom.joystickKnob.style.transform = 'translate(' + kx.toFixed(1) + 'px, ' + ky.toFixed(1) + 'px)';
        }
      });

      var endJoy = function (ev) {
        if (!joy.active || ev.pointerId !== joy.pointerId) return;
        joy.active = false;
        joy.pointerId = null;
        joy.axisX = 0;
        joy.axisY = 0;
        if (dom.touchJoystick) dom.touchJoystick.classList.add('hidden');
      };
      dom.joystickZone.addEventListener('pointerup', endJoy);
      dom.joystickZone.addEventListener('pointercancel', endJoy);
      dom.joystickZone.addEventListener('lostpointercapture', endJoy);
    }

    // 右下 4 枚触控技能键（按 pointerId 独立追踪，支持左手摇杆 + 右手多指并行）
    var bindTouchBtn = function (el, handler) {
      if (!el) return;
      var activePointers = [];
      touchBtnResetters.push(function () {
        activePointers.length = 0;
        el.classList.remove('pressed');
      });
      el.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        enableTouchMode();
        callAudio('unlock');
        if (activePointers.indexOf(ev.pointerId) === -1) {
          activePointers.push(ev.pointerId);
        }
        el.classList.add('pressed');
        handler();
      });
      var rel = function (ev) {
        var idx = activePointers.indexOf(ev.pointerId);
        if (idx !== -1) activePointers.splice(idx, 1);
        if (activePointers.length === 0) {
          el.classList.remove('pressed');
        }
      };
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
      el.addEventListener('pointerleave', rel);
      el.addEventListener('lostpointercapture', rel);
    };

    bindTouchBtn(dom.btnTouchDance, doDance);
    bindTouchBtn(dom.btnTouchSing, doSing);
    bindTouchBtn(dom.btnTouchRap, doRap);
    bindTouchBtn(dom.btnTouchLeap, function () { doJump(true); });
  }

  function toggleMuteUI() {
    var muted = false;
    if (global.QuestAudio && typeof global.QuestAudio.toggleMuted === 'function') {
      muted = global.QuestAudio.toggleMuted();
    }
    if (dom.btnMute) dom.btnMute.textContent = muted ? '🔇' : '🔊';
    if (dom.btnPauseMute) dom.btnPauseMute.textContent = muted ? '🔇 音效：关' : '🔊 音效：开';
  }

  function openLeaderboard() {
    callAudio('playUiClick');
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal('naiwa-quest');
    }
  }

  function bindUIButtons() {
    // 选关卡片切换：立刻切换背后实时街景演示！
    if (dom.stageCards) {
      dom.stageCards.addEventListener('click', function (ev) {
        var card = ev.target && ev.target.closest ? ev.target.closest('.stage-card') : null;
        if (!card) return;
        var idx = Number(card.getAttribute('data-stage')) || 0;
        callAudio('playUiClick');
        initDemoScene(idx);
      });
    }

    if (dom.btnStartGame) dom.btnStartGame.addEventListener('click', function () { startStage(selectedStageIdx); });
    if (dom.btnStartBoard) dom.btnStartBoard.addEventListener('click', openLeaderboard);
    if (dom.btnMute) dom.btnMute.addEventListener('click', toggleMuteUI);
    if (dom.btnPauseMute) dom.btnPauseMute.addEventListener('click', toggleMuteUI);
    if (dom.btnPause) dom.btnPause.addEventListener('click', function () { togglePause(); });
    if (dom.btnResume) dom.btnResume.addEventListener('click', function () { togglePause(false); });
    if (dom.btnRestartStage) dom.btnRestartStage.addEventListener('click', function () { startStage(selectedStageIdx); });
    if (dom.btnBackTitle) dom.btnBackTitle.addEventListener('click', function () { callAudio('stopLaugh'); initDemoScene(selectedStageIdx); });

    if (dom.btnNextStage) {
      dom.btnNextStage.addEventListener('click', function () {
        startStage(Math.min(BUILTIN_STAGES.length - 1, selectedStageIdx + 1));
      });
    }
    if (dom.btnReplayStage) dom.btnReplayStage.addEventListener('click', function () { startStage(selectedStageIdx); });
    if (dom.btnBoardEnd) dom.btnBoardEnd.addEventListener('click', openLeaderboard);
    if (dom.btnEndTitle) dom.btnEndTitle.addEventListener('click', function () { callAudio('stopLaugh'); initDemoScene(selectedStageIdx); });
  }

  // =========================================================================
  // 初始化入口
  // =========================================================================
  function init() {
    if (typeof document === 'undefined') return;
    canvas = $('gameCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');

    dom = {
      stageFrame: $('stageFrame'),
      topHud: $('topHud'),
      hudAvatar: $('hudAvatar'),
      hudAvatarCanvas: $('hudAvatarCanvas'),
      hudRapCrown: $('hudRapCrown'),
      hudHpDelayed: $('hudHpDelayed'),
      hudHpBar: $('hudHpBar'),
      hudHpText: $('hudHpText'),
      hudQiRow: $('hudQiRow'),
      hudQiBar: $('hudQiBar'),
      hudQiText: $('hudQiText'),
      hudRapCd: $('hudRapCd'),
      hudDessertSlot: $('hudDessertSlot'),
      hudDessertIcon: $('hudDessertIcon'),
      hudDessertName: $('hudDessertName'),
      hudDessertTier: $('hudDessertTier'),
      hudDessertDurBar: $('hudDessertDurBar'),
      hudDessertDurText: $('hudDessertDurText'),
      hudStageName: $('hudStageName'),
      hudZoneLabel: $('hudZoneLabel'),
      hudRemainLabel: $('hudRemainLabel'),
      hudStageProgressBar: $('hudStageProgressBar'),
      bossHud: $('bossHud'),
      bossPhaseTag: $('bossPhaseTag'),
      bossName: $('bossName'),
      bossHpText: $('bossHpText'),
      bossUnderFill: $('bossUnderFill'),
      bossDelayedFill: $('bossDelayedFill'),
      bossCurFill: $('bossCurFill'),
      bossPhaseDivider: $('bossPhaseDivider'),
      hudScore: $('hudScore'),
      hudComboMini: $('hudComboMini'),
      hudComboMiniNum: $('hudComboMiniNum'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      goBanner: $('goBanner'),
      comboBadge: $('comboBadge'),
      comboNum: $('comboNum'),
      rapBanner: $('rapBanner'),
      waveBanner: $('waveBanner'),
      waveBannerBadge: $('waveBannerBadge'),
      waveBannerTitle: $('waveBannerTitle'),
      waveBannerSub: $('waveBannerSub'),
      pickupToast: $('pickupToast'),
      pickupToastName: $('pickupToastName'),
      desktopSkillBar: $('desktopSkillBar'),
      touchControls: $('touchControls'),
      joystickZone: $('joystickZone'),
      touchJoystick: $('touchJoystick'),
      joystickBase: $('joystickBase'),
      joystickKnob: $('joystickKnob'),
      btnTouchRap: $('btnTouchRap'),
      touchRapBadge: $('touchRapBadge'),
      btnTouchSing: $('btnTouchSing'),
      touchSingIcon: $('touchSingIcon'),
      touchSingDur: $('touchSingDur'),
      btnTouchLeap: $('btnTouchLeap'),
      touchLeapLabel: $('touchLeapLabel'),
      btnTouchDance: $('btnTouchDance'),
      startModal: $('startModal'),
      startBestScore: $('startBestScore'),
      startClearedCount: $('startClearedCount'),
      stageCards: $('stageCards'),
      btnStartGame: $('btnStartGame'),
      btnStartBoard: $('btnStartBoard'),
      pauseModal: $('pauseModal'),
      pauseSub: $('pauseSub'),
      btnResume: $('btnResume'),
      btnRestartStage: $('btnRestartStage'),
      btnPauseMute: $('btnPauseMute'),
      btnBackTitle: $('btnBackTitle'),
      endModal: $('endModal'),
      endBadge: $('endBadge'),
      endTitle: $('endTitle'),
      endSub: $('endSub'),
      endScore: $('endScore'),
      endCombo: $('endCombo'),
      endTime: $('endTime'),
      endStageName: $('endStageName'),
      endGrade: $('endGrade'),
      btnNextStage: $('btnNextStage'),
      btnReplayStage: $('btnReplayStage'),
      btnBoardEnd: $('btnBoardEnd'),
      btnEndTitle: $('btnEndTitle')
    };

    resizeCanvas();
    global.addEventListener('resize', resizeCanvas);
    bindInputs();
    bindUIButtons();
    initDemoScene(0);

    if (!rafId && typeof global.requestAnimationFrame === 'function') {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  global.QuestGame = {
    RECORDS_KEY: RECORDS_KEY,
    BUILTIN_STAGES: BUILTIN_STAGES,
    init: init,
    initDemoScene: initDemoScene,
    startStage: startStage,
    togglePause: togglePause,
    startVictorySequence: startVictorySequence,
    getState: function () { return state; },
    getMode: function () { return mode; }
  };
})(window);
