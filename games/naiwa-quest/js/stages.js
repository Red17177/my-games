(function (global) {
  'use strict';

  /**
   * 《闯关吧奶蛙》关卡战区管理器、可破坏零食箱/饮料桶、甜品与回复掉落系统、3套分层视差背景
   * 挂载到全局 window.QuestStages
   * 技术规范：纯原生 Canvas 2D，严禁 type="module"，严禁模糊滤镜阴影
   */

  var STAGE_LENGTH = 3600;
  var _uidSeq = 5000;

  function nextUid() {
    _uidSeq += 1;
    return _uidSeq;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getCfg() {
    return global.QuestConfig || {};
  }

  function getCanvasW() {
    var c = getCfg();
    return typeof c.CANVAS_W === 'number' ? c.CANVAS_W : 960;
  }

  function getCanvasH() {
    var c = getCfg();
    return typeof c.CANVAS_H === 'number' ? c.CANVAS_H : 540;
  }

  function getLaneTop() {
    var c = getCfg();
    return typeof c.LANE_TOP === 'number' ? c.LANE_TOP : 285;
  }

  function getLaneBottom() {
    var c = getCfg();
    return typeof c.LANE_BOTTOM === 'number' ? c.LANE_BOTTOM : 505;
  }

  function getGravity() {
    var c = getCfg();
    return typeof c.GRAVITY === 'number' ? c.GRAVITY : 1550;
  }

  function callAudio(names, args) {
    var aud = global.QuestAudio;
    if (!aud) return;
    var list = Array.isArray(names) ? names : [names];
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

  // ==================== 1. 回复道具与品质梯度掉落表 ====================

  var HEAL_ITEMS = {
    strawberry_milk: {
      id: 'strawberry_milk',
      name: '草莓牛奶',
      shortName: '草莓牛奶',
      hpRatio: 0.30,
      qiGain: 0,
      color: '#FF7EB6',
      accent: '#FFF0F6',
      desc: '恢复 30% 最大生命值'
    },
    golden_candy: {
      id: 'golden_candy',
      name: '黄金奶糖',
      shortName: '黄金奶糖',
      hpRatio: 0.55,
      qiGain: 25,
      color: '#FACC15',
      accent: '#FEF9C3',
      desc: '恢复 55% 最大生命值 + 25 气槽'
    }
  };

  var RARITY_META = {
    white:   { label: '白', color: '#F8FAFC', edge: '#CBD5E1', bg: 'rgba(15,23,42,0.84)' },
    green:   { label: '绿', color: '#4ADE80', edge: '#22C55E', bg: 'rgba(6,44,24,0.86)' },
    blue:    { label: '蓝', color: '#38BDF8', edge: '#0284C7', bg: 'rgba(8,36,64,0.86)' },
    purple:  { label: '紫', color: '#C084FC', edge: '#9333EA', bg: 'rgba(42,14,68,0.88)' },
    gold:    { label: '金', color: '#FACC15', edge: '#D97706', bg: 'rgba(54,32,6,0.88)' },
    rainbow: { label: '彩', color: '#FF80DF', edge: '#FDE047', bg: 'rgba(48,14,56,0.90)' }
  };

  // 甜品品质与名称兜底表（优先读取 QuestConfig.DESSERTS）
  var FALLBACK_DESSERTS = {
    ice_cream_cone:   { id: 'ice_cream_cone',   name: '脆筒冰淇淋',   rarity: 'white',   rarityLabel: '白', color: '#E0F2FE' },
    donut_ring:       { id: 'donut_ring',       name: '草莓甜甜圈',   rarity: 'green',   rarityLabel: '绿', color: '#4ADE80' },
    croissant_wave:   { id: 'croissant_wave',   name: '法式牛角包',   rarity: 'blue',    rarityLabel: '蓝', color: '#38BDF8' },
    burger_bass:      { id: 'burger_bass',      name: '巨无霸汉堡',   rarity: 'purple',  rarityLabel: '紫', color: '#C084FC' },
    boba_chord:       { id: 'boba_chord',       name: '黑糖珍珠奶茶', rarity: 'gold',    rarityLabel: '金', color: '#FACC15' },
    popcorn_symphony: { id: 'popcorn_symphony', name: '黄金爆米花桶', rarity: 'rainbow', rarityLabel: '彩', color: '#FF80DF' }
  };

  function getDessertMeta(dessertId) {
    var c = getCfg();
    if (c.DESSERTS && c.DESSERTS[dessertId]) {
      var d = c.DESSERTS[dessertId];
      var rm = RARITY_META[d.rarity] || RARITY_META.white;
      return {
        id: d.id,
        name: d.name,
        rarity: d.rarity || 'white',
        rarityLabel: d.rarityLabel || rm.label,
        color: rm.color,
        edge: rm.edge,
        bg: rm.bg
      };
    }
    var fb = FALLBACK_DESSERTS[dessertId] || FALLBACK_DESSERTS.ice_cream_cone;
    var rmf = RARITY_META[fb.rarity] || RARITY_META.white;
    return {
      id: fb.id,
      name: fb.name,
      rarity: fb.rarity,
      rarityLabel: fb.rarityLabel,
      color: rmf.color,
      edge: rmf.edge,
      bg: rmf.bg
    };
  }

  // 各关卡箱子与小 Boss 的品质梯度掉落权重表
  // 第 1 关：主掉白/绿/蓝，小 Boss 必掉蓝/紫
  // 第 2 关：主掉绿/蓝/紫，小 Boss 必掉紫/金
  // 第 3 关：主掉蓝/紫/金，小 Boss 必掉金/彩
  var STAGE_DROP_TABLES = [
    {
      crateDesserts: [
        { id: 'ice_cream_cone', weight: 38 },
        { id: 'donut_ring',     weight: 38 },
        { id: 'croissant_wave', weight: 24 }
      ],
      minibossDesserts: [
        { id: 'croissant_wave', weight: 45 },
        { id: 'burger_bass',    weight: 55 }
      ],
      heals: [
        { id: 'strawberry_milk', weight: 72 },
        { id: 'golden_candy',    weight: 28 }
      ]
    },
    {
      crateDesserts: [
        { id: 'donut_ring',     weight: 34 },
        { id: 'croissant_wave', weight: 40 },
        { id: 'burger_bass',    weight: 26 }
      ],
      minibossDesserts: [
        { id: 'burger_bass', weight: 45 },
        { id: 'boba_chord',  weight: 55 }
      ],
      heals: [
        { id: 'strawberry_milk', weight: 60 },
        { id: 'golden_candy',    weight: 40 }
      ]
    },
    {
      crateDesserts: [
        { id: 'croissant_wave', weight: 28 },
        { id: 'burger_bass',    weight: 40 },
        { id: 'boba_chord',     weight: 32 }
      ],
      minibossDesserts: [
        { id: 'boba_chord',       weight: 35 },
        { id: 'popcorn_symphony', weight: 65 }
      ],
      heals: [
        { id: 'strawberry_milk', weight: 50 },
        { id: 'golden_candy',    weight: 50 }
      ]
    }
  ];

  function pickWeighted(list) {
    if (!list || !list.length) return null;
    var total = 0;
    for (var i = 0; i < list.length; i++) total += (list[i].weight || 1);
    var r = Math.random() * total;
    var acc = 0;
    for (var j = 0; j < list.length; j++) {
      acc += (list[j].weight || 1);
      if (r <= acc) return list[j].id;
    }
    return list[list.length - 1].id;
  }

  function rollStageDessert(stageIndex, isMiniBoss) {
    var idx = clamp(stageIndex | 0, 0, STAGE_DROP_TABLES.length - 1);
    var table = STAGE_DROP_TABLES[idx];
    return pickWeighted(isMiniBoss ? table.minibossDesserts : table.crateDesserts);
  }

  function rollStageHeal(stageIndex) {
    var idx = clamp(stageIndex | 0, 0, STAGE_DROP_TABLES.length - 1);
    return pickWeighted(STAGE_DROP_TABLES[idx].heals);
  }

  // ==================== 2. 3 大关卡 3600px 战区与可破坏道具编排 ====================
  // Zone 0 约 x=900（锁屏 460~1420），Zone 1 小 Boss 约 x=2050（锁屏 1580~2540），Zone 2 关底 Boss 约 x=3200（锁屏 2640~3600）

  var STAGE_BLUEPRINTS = [
    {
      index: 0,
      id: 'dessert_street',
      name: '甜品商业街',
      shortName: '1关 · 甜品商业街',
      length: STAGE_LENGTH,
      startDessert: 'ice_cream_cone',
      bossId: 'burger_boss',
      clearBonus: 1200,
      props: [
        // 开局过道零食箱
        { propType: 'snack_crate',  x: 420,  y: 332, hp: 36, dropKind: 'dessert', forcedDropId: 'donut_ring' },
        // Zone 0 战区两侧箱桶
        { propType: 'drink_barrel', x: 760,  y: 472, hp: 40, dropKind: 'heal',    forcedDropId: 'strawberry_milk' },
        { propType: 'snack_crate',  x: 1260, y: 336, hp: 40, dropKind: 'dessert' },
        // Zone 0 -> Zone 1 走廊贩卖柜
        { propType: 'vending_cart', x: 1580, y: 318, hp: 52, dropKind: 'dessert', forcedDropId: 'croissant_wave' },
        // Zone 1 小 Boss 战区补给
        { propType: 'drink_barrel', x: 1840, y: 474, hp: 42, dropKind: 'heal',    forcedDropId: 'strawberry_milk' },
        { propType: 'snack_crate',  x: 2360, y: 342, hp: 42, dropKind: 'dessert' },
        // Zone 1 -> Zone 2 走廊高能补给
        { propType: 'drink_barrel', x: 2660, y: 332, hp: 46, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        // Zone 2 关底 Boss 战场补给
        { propType: 'vending_cart', x: 2890, y: 326, hp: 54, dropKind: 'dessert', forcedDropId: 'burger_bass' },
        { propType: 'drink_barrel', x: 3420, y: 472, hp: 46, dropKind: 'heal',    forcedDropId: 'strawberry_milk' }
      ],
      zones: [
        {
          index: 0,
          name: '甜品街入口',
          triggerX: 900,
          cameraLockX: 460,
          lockMinX: 460,
          lockMaxX: 1420,
          bannerBadge: 'ZONE 1 / 3',
          bannerTitle: '甜品商业街开演！',
          bannerSub: '用「跳」连招积气，砸开零食箱换装新甜品！',
          isMiniBossZone: false,
          isBossZone: false,
          waves: [
            [
              { type: 'banana_naiwa', side: 'right', delay: 0.2, y: 350 },
              { type: 'banana_naiwa', side: 'right', delay: 0.55, y: 445 },
              { type: 'donut_naiwa',  side: 'left',  delay: 0.95, y: 395 }
            ],
            [
              { type: 'sushi_naiwa',  side: 'right', delay: 0.2, y: 340 },
              { type: 'cheese_naiwa', side: 'right', delay: 0.55, y: 430 },
              { type: 'banana_naiwa', side: 'left',  delay: 0.9, y: 385 },
              { type: 'donut_naiwa',  side: 'right', delay: 1.25, y: 465 }
            ]
          ]
        },
        {
          index: 1,
          name: '铁板煎蛋广场',
          triggerX: 2050,
          cameraLockX: 1580,
          lockMinX: 1580,
          lockMaxX: 2540,
          bannerBadge: 'MINI BOSS · ZONE 2',
          bannerTitle: '小 Boss · 荷包蛋奶蛙登场！',
          bannerSub: '击破小 Boss 必掉蓝/紫高阶甜品武器！',
          isMiniBossZone: true,
          isBossZone: false,
          waves: [
            [
              { type: 'fried_egg_boss', side: 'right', delay: 0.35, y: 395, isMiniBoss: true },
              { type: 'banana_naiwa',   side: 'left',  delay: 0.85, y: 345 },
              { type: 'donut_naiwa',    side: 'right', delay: 1.4,  y: 455 }
            ]
          ]
        },
        {
          index: 2,
          name: '巨无霸中央舞台',
          triggerX: 3120,
          cameraLockX: 2640,
          lockMinX: 2640,
          lockMaxX: 3600,
          bannerBadge: 'FINAL BOSS · STAGE 1',
          bannerTitle: '关底 Boss · 汉堡奶蛙王！',
          bannerSub: '躲开芝士跃砸与重低音波，满气开 Rap 一波带走！',
          isMiniBossZone: false,
          isBossZone: true,
          waves: [
            [
              { type: 'burger_boss',  side: 'right', delay: 0.45, y: 400, isBoss: true },
              { type: 'banana_naiwa', side: 'left',  delay: 2.8,  y: 355 },
              { type: 'donut_naiwa',  side: 'right', delay: 5.5,  y: 455 }
            ]
          ]
        }
      ]
    },
    {
      index: 1,
      id: 'tropical_oasis',
      name: '热带甜品绿洲',
      shortName: '2关 · 热带甜品绿洲',
      length: STAGE_LENGTH,
      startDessert: 'donut_ring',
      bossId: 'boba_boss',
      clearBonus: 1800,
      props: [
        { propType: 'snack_crate',  x: 410,  y: 336, hp: 42, dropKind: 'dessert', forcedDropId: 'croissant_wave' },
        { propType: 'drink_barrel', x: 790,  y: 472, hp: 44, dropKind: 'heal',    forcedDropId: 'strawberry_milk' },
        { propType: 'snack_crate',  x: 1270, y: 340, hp: 44, dropKind: 'dessert' },
        { propType: 'vending_cart', x: 1590, y: 320, hp: 56, dropKind: 'dessert', forcedDropId: 'burger_bass' },
        { propType: 'drink_barrel', x: 1860, y: 476, hp: 46, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        { propType: 'snack_crate',  x: 2350, y: 338, hp: 46, dropKind: 'dessert' },
        { propType: 'drink_barrel', x: 2670, y: 334, hp: 48, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        { propType: 'vending_cart', x: 2910, y: 326, hp: 58, dropKind: 'dessert', forcedDropId: 'boba_chord' },
        { propType: 'drink_barrel', x: 3410, y: 474, hp: 48, dropKind: 'heal',    forcedDropId: 'strawberry_milk' }
      ],
      zones: [
        {
          index: 0,
          name: '椰林华夫海滩',
          triggerX: 900,
          cameraLockX: 460,
          lockMinX: 460,
          lockMaxX: 1420,
          bannerBadge: 'ZONE 1 / 3',
          bannerTitle: '热带甜品绿洲来袭！',
          bannerSub: '当心仙人掌尖刺与正面举盾的奶酪奶蛙！',
          isMiniBossZone: false,
          isBossZone: false,
          waves: [
            [
              { type: 'cactus_naiwa', side: 'right', delay: 0.2, y: 345 },
              { type: 'sushi_naiwa',  side: 'right', delay: 0.55, y: 445 },
              { type: 'cheese_naiwa', side: 'left',  delay: 0.95, y: 395 }
            ],
            [
              { type: 'cactus_naiwa', side: 'left',  delay: 0.2, y: 350 },
              { type: 'donut_naiwa',  side: 'right', delay: 0.55, y: 440 },
              { type: 'sushi_naiwa',  side: 'right', delay: 0.9, y: 370 },
              { type: 'cheese_naiwa', side: 'left',  delay: 1.25, y: 455 }
            ]
          ]
        },
        {
          index: 1,
          name: '冰火双味吧台',
          triggerX: 2050,
          cameraLockX: 1580,
          lockMinX: 1580,
          lockMaxX: 2540,
          bannerBadge: 'MINI BOSS DUO · ZONE 2',
          bannerTitle: '双人小 Boss · 牛角包 + 冰淇淋！',
          bannerSub: '一近一远夹击！击破必掉紫/金强力甜品！',
          isMiniBossZone: true,
          isBossZone: false,
          waves: [
            [
              { type: 'croissant_boss', side: 'right', delay: 0.35, y: 365, isMiniBoss: true },
              { type: 'ice_cream_boss', side: 'left',  delay: 0.70, y: 445, isMiniBoss: true }
            ]
          ]
        },
        {
          index: 2,
          name: '黑糖珍珠绿洲王座',
          triggerX: 3120,
          cameraLockX: 2640,
          lockMinX: 2640,
          lockMaxX: 3600,
          bannerBadge: 'FINAL BOSS · STAGE 2',
          bannerTitle: '关底 Boss · 珍珠奶茶大王！',
          bannerSub: '冲出奶茶旋涡吸力区，抓住硬直火力全开！',
          isMiniBossZone: false,
          isBossZone: true,
          waves: [
            [
              { type: 'boba_boss',    side: 'right', delay: 0.45, y: 400, isBoss: true },
              { type: 'cactus_naiwa', side: 'left',  delay: 3.2,  y: 355 },
              { type: 'sushi_naiwa',  side: 'right', delay: 6.2,  y: 460 }
            ]
          ]
        }
      ]
    },
    {
      index: 2,
      id: 'star_snack_city',
      name: '星际零食天空城',
      shortName: '3关 · 星际零食天空城',
      length: STAGE_LENGTH,
      startDessert: 'croissant_wave',
      bossId: 'astronaut_boss',
      clearBonus: 2800,
      props: [
        { propType: 'snack_crate',  x: 420,  y: 334, hp: 46, dropKind: 'dessert', forcedDropId: 'burger_bass' },
        { propType: 'drink_barrel', x: 780,  y: 474, hp: 48, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        { propType: 'vending_cart', x: 1280, y: 330, hp: 58, dropKind: 'dessert' },
        { propType: 'vending_cart', x: 1595, y: 320, hp: 60, dropKind: 'dessert', forcedDropId: 'boba_chord' },
        { propType: 'drink_barrel', x: 1855, y: 476, hp: 50, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        { propType: 'snack_crate',  x: 2370, y: 342, hp: 50, dropKind: 'dessert' },
        { propType: 'drink_barrel', x: 2670, y: 332, hp: 52, dropKind: 'heal',    forcedDropId: 'golden_candy' },
        { propType: 'vending_cart', x: 2900, y: 326, hp: 62, dropKind: 'dessert', forcedDropId: 'popcorn_symphony' },
        { propType: 'drink_barrel', x: 3420, y: 474, hp: 52, dropKind: 'heal',    forcedDropId: 'golden_candy' }
      ],
      zones: [
        {
          index: 0,
          name: '霓虹星云长廊',
          triggerX: 900,
          cameraLockX: 460,
          lockMinX: 460,
          lockMaxX: 1420,
          bannerBadge: 'ZONE 1 / 3',
          bannerTitle: '精英军团与怒目奶蛙伏击！',
          bannerSub: '怒目奶蛙高速狂追，利用「跃」无敌帧反手控场！',
          isMiniBossZone: false,
          isBossZone: false,
          waves: [
            [
              { type: 'rage_naiwa',   side: 'right', delay: 0.2, y: 360 },
              { type: 'cheese_naiwa', side: 'right', delay: 0.55, y: 445 },
              { type: 'cactus_naiwa', side: 'left',  delay: 0.9, y: 395 }
            ],
            [
              { type: 'rage_naiwa',   side: 'left',  delay: 0.2, y: 345 },
              { type: 'rage_naiwa',   side: 'right', delay: 0.55, y: 455 },
              { type: 'sushi_naiwa',  side: 'right', delay: 0.95, y: 380 },
              { type: 'donut_naiwa',  side: 'left',  delay: 1.3, y: 435 }
            ]
          ]
        },
        {
          index: 1,
          name: '黄金爆米花甲板',
          triggerX: 2050,
          cameraLockX: 1580,
          lockMinX: 1580,
          lockMaxX: 2540,
          bannerBadge: 'MINI BOSS · ZONE 2',
          bannerTitle: '小 Boss · 爆米花奶蛙！',
          bannerSub: '躲开地面轰炸圈！击败必掉金/彩神级甜品！',
          isMiniBossZone: true,
          isBossZone: false,
          waves: [
            [
              { type: 'popcorn_boss', side: 'right', delay: 0.35, y: 395, isMiniBoss: true },
              { type: 'rage_naiwa',   side: 'left',  delay: 1.0,  y: 350 },
              { type: 'cactus_naiwa', side: 'right', delay: 1.65, y: 460 }
            ]
          ]
        },
        {
          index: 2,
          name: '天空城终极星舰台',
          triggerX: 3120,
          cameraLockX: 2640,
          lockMinX: 2640,
          lockMaxX: 3600,
          bannerBadge: 'ULTIMATE BOSS · STAGE 3',
          bannerTitle: '终极 Boss · 宇航员奶蛙！',
          bannerSub: '半血切入二阶段失重紫金暴走，保留 Rap 大招一决胜负！',
          isMiniBossZone: false,
          isBossZone: true,
          waves: [
            [
              { type: 'astronaut_boss', side: 'right', delay: 0.45, y: 400, isBoss: true }
            ]
          ]
        }
      ]
    }
  ];

  // ==================== 3. 关卡运行时状态工厂 ====================

  function clonePropBlueprint(bp) {
    return {
      uid: nextUid(),
      propType: bp.propType || 'snack_crate',
      x: bp.x,
      y: clamp(bp.y, getLaneTop() + 14, getLaneBottom() - 12),
      z: 0,
      hp: bp.hp || 40,
      maxHp: bp.hp || 40,
      radius: bp.propType === 'vending_cart' ? 28 : 25,
      depthRadius: 16,
      height: bp.propType === 'vending_cart' ? 50 : 42,
      dropKind: bp.dropKind || 'auto',
      forcedDropId: bp.forcedDropId || null,
      broken: false,
      hitFlash: 0,
      shakeTimer: 0,
      lastHitAttackId: -1,
      hitProjIds: {}
    };
  }

  function cloneZoneBlueprint(z) {
    var waves = [];
    for (var i = 0; i < z.waves.length; i++) {
      var w = [];
      for (var j = 0; j < z.waves[i].length; j++) {
        var sp = z.waves[i][j];
        w.push({
          type: sp.type,
          side: sp.side || 'right',
          delay: sp.delay || 0,
          y: sp.y,
          isMiniBoss: !!sp.isMiniBoss,
          isBoss: !!sp.isBoss
        });
      }
      waves.push(w);
    }
    return {
      index: z.index,
      name: z.name,
      triggerX: z.triggerX,
      cameraLockX: z.cameraLockX,
      lockMinX: z.lockMinX,
      lockMaxX: z.lockMaxX,
      bannerBadge: z.bannerBadge,
      bannerTitle: z.bannerTitle,
      bannerSub: z.bannerSub,
      isMiniBossZone: !!z.isMiniBossZone,
      isBossZone: !!z.isBossZone,
      waves: waves,
      waveCursor: 0,
      triggered: false,
      cleared: false,
      minibossDropped: false
    };
  }

  function createStageState(stageIndex, opts) {
    var idx = clamp(stageIndex | 0, 0, STAGE_BLUEPRINTS.length - 1);
    var bp = STAGE_BLUEPRINTS[idx];
    var o = opts || {};

    var props = [];
    for (var i = 0; i < bp.props.length; i++) {
      props.push(clonePropBlueprint(bp.props[i]));
    }

    var zones = [];
    for (var j = 0; j < bp.zones.length; j++) {
      zones.push(cloneZoneBlueprint(bp.zones[j]));
    }

    return {
      stageIndex: idx,
      stageId: bp.id,
      stageName: bp.name,
      shortName: bp.shortName,
      stageLength: bp.length || STAGE_LENGTH,
      startDessert: bp.startDessert || 'ice_cream_cone',
      clearBonus: bp.clearBonus || 1200,
      bossId: bp.bossId,

      // 状态机：'scrolling' | 'locked' | 'stage_clear'
      mode: 'scrolling',
      cameraX: 0,
      targetCameraX: 0,
      minUnlockedCamX: 0,
      lockMinX: 0,
      lockMaxX: bp.length || STAGE_LENGTH,

      zones: zones,
      activeZoneIndex: -1,
      nextZoneIndex: 0,
      clearedZones: 0,
      pendingSpawns: [],

      // 场景道具 & 地面拾取物
      props: props,
      pickups: [],
      nearbyDessert: null,

      // GO! ➔ 与横幅演出计时
      goArrowTimer: 2.2,
      goArrowActive: false,
      bannerTimer: 2.6,
      bannerData: {
        badge: 'STAGE ' + (idx + 1),
        title: bp.name,
        sub: '一路向右推进，打爆甜品箱与奶蛙军团！'
      },
      bossDefeated: false,
      stageCleared: false,
      victoryTriggered: false,
      elapsedTime: 0,

      // 可选回调（由 game.js 注入）
      callbacks: {
        onZoneStart: o.onZoneStart || null,
        onZoneClear: o.onZoneClear || null,
        onBossSpawn: o.onBossSpawn || null,
        onStageClear: o.onStageClear || null,
        onPickupHeal: o.onPickupHeal || null,
        onPickupDessert: o.onPickupDessert || null
      }
    };
  }

  // ==================== 4. 刷怪与战区状态机更新 ====================

  function spawnEnemyFromSpec(stageState, combatState, spec, zone) {
    if (!combatState || !combatState.enemies) return null;
    var laneTop = getLaneTop();
    var laneBot = getLaneBottom();
    var spawnX = spec.side === 'left'
      ? (zone.lockMinX - 36)
      : (zone.lockMaxX + 36);
    var spawnY = typeof spec.y === 'number'
      ? clamp(spec.y, laneTop + 18, laneBot - 16)
      : (laneTop + 26 + Math.random() * (laneBot - laneTop - 52));

    var enemy = null;
    if (global.QuestEnemies && typeof global.QuestEnemies.createEnemy === 'function') {
      enemy = global.QuestEnemies.createEnemy(spec.type, {
        x: spawnX,
        y: spawnY,
        stageIndex: stageState.stageIndex,
        facing: spec.side === 'left' ? 1 : -1
      });
    } else {
      // 极简兜底实体（确保单独测试 stages.js 时也不报错）
      enemy = {
        uid: nextUid(),
        id: spec.type,
        spriteId: spec.type,
        name: spec.type,
        x: spawnX,
        y: spawnY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        facing: spec.side === 'left' ? 1 : -1,
        hp: spec.isBoss ? 1200 : (spec.isMiniBoss ? 500 : 90),
        maxHp: spec.isBoss ? 1200 : (spec.isMiniBoss ? 500 : 90),
        radius: spec.isBoss ? 48 : 26,
        height: spec.isBoss ? 110 : 64,
        isBoss: !!spec.isBoss,
        isMiniBoss: !!spec.isMiniBoss,
        dead: false
      };
    }

    if (enemy) {
      enemy.zoneIndex = zone.index;
      if (spec.isMiniBoss) enemy.isMiniBoss = true;
      if (spec.isBoss) {
        enemy.isBoss = true;
        zone.bossSpawned = true;
      }
      combatState.enemies.push(enemy);
      if (enemy.isBoss || enemy.isMiniBoss) {
        callAudio(['playBossWarning', 'playBossWarn'], []);
        if (stageState.callbacks.onBossSpawn) {
          stageState.callbacks.onBossSpawn(enemy, zone, stageState);
        }
      }
    }
    return enemy;
  }

  function queueZoneWave(stageState, zone, waveIndex) {
    if (!zone || !zone.waves || waveIndex >= zone.waves.length) return false;
    var wave = zone.waves[waveIndex];
    for (var i = 0; i < wave.length; i++) {
      var sp = wave[i];
      stageState.pendingSpawns.push({
        timer: Math.max(0, sp.delay || 0),
        spec: sp,
        zone: zone
      });
    }
    zone.waveCursor = waveIndex + 1;
    return true;
  }

  function countAliveEnemies(combatState) {
    if (!combatState || !combatState.enemies) return 0;
    var n = 0;
    for (var i = 0; i < combatState.enemies.length; i++) {
      var e = combatState.enemies[i];
      if (e && !e.dead) n++;
    }
    return n;
  }

  function lockIntoZone(stageState, zone, combatState) {
    zone.triggered = true;
    stageState.mode = 'locked';
    stageState.activeZoneIndex = zone.index;
    stageState.targetCameraX = zone.cameraLockX;
    stageState.minUnlockedCamX = Math.max(stageState.minUnlockedCamX, zone.cameraLockX);
    stageState.lockMinX = zone.lockMinX;
    stageState.lockMaxX = zone.lockMaxX;
    stageState.goArrowTimer = 0;
    stageState.goArrowActive = false;

    stageState.bannerData = {
      badge: zone.bannerBadge,
      title: zone.bannerTitle,
      sub: zone.bannerSub
    };
    stageState.bannerTimer = zone.isBossZone ? 3.2 : 2.5;

    if (combatState) {
      combatState.lockMinX = zone.lockMinX;
      combatState.lockMaxX = zone.lockMaxX;
    }

    queueZoneWave(stageState, zone, 0);

    if (zone.isBossZone || zone.isMiniBossZone) {
      callAudio(['playBossWarning', 'playBossWarn'], []);
    } else {
      callAudio(['playUiClick'], []);
    }

    if (stageState.callbacks.onZoneStart) {
      stageState.callbacks.onZoneStart(zone, stageState);
    }
  }

  function unlockAfterZoneClear(stageState, zone, combatState) {
    zone.cleared = true;
    stageState.clearedZones += 1;
    stageState.activeZoneIndex = -1;
    stageState.nextZoneIndex = zone.index + 1;

    // 最后一个 Boss 战区清空 -> 进入通关「胜利招架 → 大笑」流程！
    if (zone.isBossZone || stageState.nextZoneIndex >= stageState.zones.length) {
      stageState.mode = 'stage_clear';
      stageState.bossDefeated = true;
      stageState.stageCleared = true;
      stageState.victoryTriggered = true;
      stageState.goArrowActive = false;
      stageState.goArrowTimer = 0;
      stageState.bannerData = {
        badge: 'STAGE CLEAR!',
        title: '关底 Boss 击破！',
        sub: '奶蛙摆出招牌招架姿势，准备魔性爆笑！'
      };
      stageState.bannerTimer = 3.6;

      if (stageState.callbacks.onStageClear) {
        stageState.callbacks.onStageClear(stageState, combatState);
      }
      return;
    }

    // 普通/小 Boss 战区清空 -> 立即解锁卷轴 + 弹跳 GO! ➔ 提示与指引音
    stageState.mode = 'scrolling';
    stageState.lockMinX = Math.max(0, stageState.cameraX);
    stageState.lockMaxX = stageState.stageLength;
    if (combatState) {
      combatState.lockMinX = stageState.lockMinX;
      combatState.lockMaxX = stageState.lockMaxX;
    }

    stageState.goArrowActive = true;
    stageState.goArrowTimer = 4.5;
    stageState.bannerData = {
      badge: 'AREA CLEAR!',
      title: '战区肃清 · GO! ➔',
      sub: '卷轴已解锁，向右推进迎战下一战区！'
    };
    stageState.bannerTimer = 2.0;

    // 播放清脆 GO 指引音
    callAudio(['playPickup', 'playUiClick'], ['blue']);

    // 如果小 Boss 战区未在击杀回调里掉过甜品，兜底在战场中央偏右必掉一把该关小 Boss 档位甜品
    if (zone.isMiniBossZone && !zone.minibossDropped) {
      zone.minibossDropped = true;
      var dropId = rollStageDessert(stageState.stageIndex, true);
      var dropX = clamp(
        (combatState && combatState.player) ? (combatState.player.x + 110) : (zone.cameraLockX + 540),
        zone.lockMinX + 90,
        zone.lockMaxX - 90
      );
      var dropY = clamp(
        (combatState && combatState.player) ? combatState.player.y : 400,
        getLaneTop() + 26,
        getLaneBottom() - 24
      );
      spawnDessertPickup(stageState, dropId, dropX, dropY, combatState, true);
    }

    if (stageState.callbacks.onZoneClear) {
      stageState.callbacks.onZoneClear(zone, stageState);
    }
  }

  // ==================== 5. 可破坏场景道具 & 地面拾取物物理系统 ====================

  function spawnDessertPickup(stageState, dessertId, x, y, combatState, isBossLoot) {
    var meta = getDessertMeta(dessertId);
    var dir = Math.random() < 0.5 ? -1 : 1;
    var item = {
      uid: nextUid(),
      kind: 'dessert',
      dessertId: meta.id,
      name: meta.name,
      rarity: meta.rarity,
      rarityLabel: meta.rarityLabel,
      color: meta.color,
      edge: meta.edge,
      bg: meta.bg,
      x: clamp(x, 36, stageState.stageLength - 36),
      y: clamp(y, getLaneTop() + 18, getLaneBottom() - 16),
      z: 20,
      vx: dir * (isBossLoot ? 68 : (48 + Math.random() * 52)),
      vy: (Math.random() - 0.5) * 44,
      vz: isBossLoot ? 350 : (285 + Math.random() * 55),
      bounces: 0,
      maxBounces: 2,
      bobPhase: Math.random() * Math.PI * 2,
      age: 0,
      life: 48,
      collected: false
    };
    stageState.pickups.push(item);

    if (combatState && global.QuestCombat && isBossLoot) {
      global.QuestCombat.addFloatText(
        combatState,
        item.x,
        item.y,
        66,
        '✨ 掉落 ' + item.name + '(' + item.rarityLabel + ')',
        item.color,
        1.18
      );
    }
    return item;
  }

  function spawnHealPickup(stageState, healId, x, y) {
    var spec = HEAL_ITEMS[healId] || HEAL_ITEMS.strawberry_milk;
    var dir = Math.random() < 0.5 ? -1 : 1;
    var item = {
      uid: nextUid(),
      kind: 'heal',
      healId: spec.id,
      name: spec.name,
      hpRatio: spec.hpRatio,
      qiGain: spec.qiGain,
      color: spec.color,
      accent: spec.accent,
      x: clamp(x, 36, stageState.stageLength - 36),
      y: clamp(y, getLaneTop() + 18, getLaneBottom() - 16),
      z: 18,
      vx: dir * (44 + Math.random() * 48),
      vy: (Math.random() - 0.5) * 40,
      vz: 270 + Math.random() * 50,
      bounces: 0,
      maxBounces: 2,
      bobPhase: Math.random() * Math.PI * 2,
      age: 0,
      life: 42,
      collected: false
    };
    stageState.pickups.push(item);
    return item;
  }

  function spawnCrateLoot(stageState, prop, combatState) {
    if (prop.dropKind === 'heal') {
      var hId = prop.forcedDropId || rollStageHeal(stageState.stageIndex);
      spawnHealPickup(stageState, hId, prop.x, prop.y);
      return;
    }
    if (prop.dropKind === 'dessert') {
      var dId = prop.forcedDropId || rollStageDessert(stageState.stageIndex, false);
      spawnDessertPickup(stageState, dId, prop.x, prop.y, combatState, false);
      return;
    }
    // 自动按比例掉甜品(70%)或回复(30%)
    if (Math.random() < 0.30) {
      spawnHealPickup(stageState, rollStageHeal(stageState.stageIndex), prop.x, prop.y);
    } else {
      spawnDessertPickup(stageState, rollStageDessert(stageState.stageIndex, false), prop.x, prop.y, combatState, false);
    }
  }

  function damageProp(stageState, prop, dmg, sourceX, combatState) {
    if (!prop || prop.broken) return false;
    var finalDmg = Math.max(10, Math.round(dmg || 18));
    prop.hp -= finalDmg;
    prop.hitFlash = 0.14;
    prop.shakeTimer = 0.18;

    if (combatState && global.QuestCombat) {
      global.QuestCombat.addEffect(combatState, {
        type: 'spark',
        x: prop.x,
        y: prop.y,
        z: 24,
        r: 8,
        maxR: 28,
        color: '#FDE047',
        life: 0.18,
        maxLife: 0.18
      });
    }

    if (prop.hp <= 0) {
      prop.hp = 0;
      prop.broken = true;
      callAudio(['playCrateBreak', 'playHit'], [true]);

      if (combatState && global.QuestCombat) {
        global.QuestCombat.triggerShake(combatState, 3.8, 0.11);
        global.QuestCombat.addEffect(combatState, {
          type: 'ring',
          x: prop.x,
          y: prop.y,
          z: 8,
          r: 12,
          maxR: 54,
          depthScale: 0.42,
          color: prop.propType === 'drink_barrel' ? '#FF7043' : '#F5CB86',
          life: 0.28,
          maxLife: 0.28
        });
        combatState.score = (combatState.score || 0) + 50;
      }

      spawnCrateLoot(stageState, prop, combatState);
      return true;
    } else {
      callAudio(['playDanceHit', 'playHit'], [1, false]);
      return false;
    }
  }

  // 检测玩家的「跳」普攻与「唱」甜品弹幕/爆米花音柱是否砸到零食箱/饮料桶
  function checkPlayerAttacksAgainstProps(stageState, combatState) {
    if (!stageState || !combatState || !stageState.props.length) return;
    var p = combatState.player;
    var check25D = (global.QuestCombat && global.QuestCombat.checkHit25D) || null;

    // 1. 玩家近战舞步 / 空中跳砸检测
    if (p && !p.dead) {
      var isMeleeActive = (
        (p.action === 'dance' && p.actionElapsed >= 0.04) ||
        p.action === 'air_dive' ||
        p.action === 'rap_cast'
      );
      if (isMeleeActive) {
        var atkId = p.attackId || 0;
        var meleeBox = {
          x: p.x,
          y: p.y,
          facing: p.facing || 1,
          directional: p.action !== 'rap_cast' && p.action !== 'air_dive',
          hitW: p.action === 'rap_cast' ? 170 : 94,
          hitDepth: 48,
          zMin: -10,
          zMax: 110,
          backPad: 22
        };

        for (var i = 0; i < stageState.props.length; i++) {
          var prop = stageState.props[i];
          if (!prop || prop.broken) continue;
          if (atkId && prop.lastHitAttackId === atkId) continue;

          var hit = check25D
            ? check25D(meleeBox, prop)
            : (Math.abs(prop.x - p.x) <= 95 && Math.abs(prop.y - p.y) <= 48);

          if (hit) {
            prop.lastHitAttackId = atkId;
            damageProp(stageState, prop, 24, p.x, combatState);
          }
        }
      }
    }

    // 2. 玩家「唱」甜品弹幕检测
    var projs = combatState.projectiles || [];
    for (var pi = projs.length - 1; pi >= 0; pi--) {
      var pr = projs[pi];
      if (!pr || pr.owner !== 'player') continue;
      var pUid = pr.uid || ('p_' + pi + '_' + Math.round(pr.maxLife * 100));

      for (var k = 0; k < stageState.props.length; k++) {
        var boxProp = stageState.props[k];
        if (!boxProp || boxProp.broken || boxProp.hitProjIds[pUid]) continue;

        var dx = Math.abs(boxProp.x - pr.x);
        var dy = Math.abs(boxProp.y - pr.y);
        if (dx <= (pr.hitW || pr.radius || 22) + boxProp.radius && dy <= (pr.hitDepth || 38) + 12) {
          boxProp.hitProjIds[pUid] = true;
          damageProp(stageState, boxProp, pr.damage || 22, pr.x, combatState);
          if (!pr.pierce) {
            projs.splice(pi, 1);
            break;
          }
        }
      }
    }

    // 3. 爆米花音柱等玩家范围技能检测
    var hazards = combatState.hazards || [];
    for (var hi = 0; hi < hazards.length; hi++) {
      var h = hazards[hi];
      if (!h || h.kind !== 'popcorn_pillar' || !h.triggered) continue;
      for (var j = 0; j < stageState.props.length; j++) {
        var hpProp = stageState.props[j];
        if (!hpProp || hpProp.broken) continue;
        if (Math.abs(hpProp.x - h.x) <= (h.r || 62) + hpProp.radius && Math.abs(hpProp.y - h.y) <= (h.depthR || 46) + 12) {
          damageProp(stageState, hpProp, h.damage || 40, h.x, combatState);
        }
      }
    }
  }

  // 当敌人（尤其是小 Boss）阵亡时调用，自动掉落对应品质甜品或回血
  function onEnemyKilled(stageState, enemy, combatState) {
    if (!stageState || !enemy || enemy._stageDropHandled) return;
    enemy._stageDropHandled = true;
    var zone = stageState.activeZoneIndex >= 0 ? stageState.zones[stageState.activeZoneIndex] : null;

    if (enemy.isMiniBoss) {
      if (zone) zone.minibossDropped = true;
      var bossDessertId = rollStageDessert(stageState.stageIndex, true);
      spawnDessertPickup(stageState, bossDessertId, enemy.x, enemy.y, combatState, true);
      // 顺带奖励一颗草莓牛奶，保持高爽快街机续航
      spawnHealPickup(stageState, 'strawberry_milk', enemy.x + 28, enemy.y + 8);
      return;
    }

    if (!enemy.isBoss) {
      var roll = Math.random();
      if (roll < 0.11) {
        spawnDessertPickup(stageState, rollStageDessert(stageState.stageIndex, false), enemy.x, enemy.y, combatState, false);
      } else if (roll < 0.18) {
        spawnHealPickup(stageState, rollStageHeal(stageState.stageIndex), enemy.x, enemy.y);
      }
    }
  }

  function applyHealToPlayer(stageState, item, combatState) {
    if (!combatState || !combatState.player) return;
    var p = combatState.player;
    var healAmt = Math.max(20, Math.round((p.maxHp || 260) * (item.hpRatio || 0.30)));
    var beforeHp = p.hp;
    p.hp = Math.min(p.maxHp || 260, p.hp + healAmt);
    var actualHeal = Math.round(p.hp - beforeHp);

    if (item.qiGain && item.qiGain > 0) {
      p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + item.qiGain);
    }

    callAudio(['playHeal', 'playPickup'], ['green']);

    if (global.QuestCombat) {
      var label = '+' + (actualHeal > 0 ? actualHeal : healAmt) + ' HP ' + item.name;
      if (item.qiGain > 0) label += ' +' + item.qiGain + '气!';
      global.QuestCombat.addFloatText(combatState, p.x, p.y, (p.z || 0) + 86, label, item.color, 1.15);
      global.QuestCombat.addEffect(combatState, {
        type: 'ring',
        x: p.x,
        y: p.y,
        z: 10,
        r: 14,
        maxR: 64,
        depthScale: 0.42,
        color: item.color,
        life: 0.32,
        maxLife: 0.32
      });
    }

    if (stageState.callbacks.onPickupHeal) {
      stageState.callbacks.onPickupHeal(item, actualHeal, stageState, combatState);
    }
  }

  // 玩家按 E / 跃 / 拾取键拾取附近甜品
  function tryPickupNearby(stageState, combatState) {
    if (!stageState || !combatState || !combatState.player) return false;
    var item = stageState.nearbyDessert;
    if (!item || item.collected) return false;

    var p = combatState.player;
    var prevWeaponId = p.weaponId;
    var prevDur = p.weaponDurability || 0;

    item.collected = true;
    var idx = stageState.pickups.indexOf(item);
    if (idx !== -1) stageState.pickups.splice(idx, 1);
    stageState.nearbyDessert = null;

    if (global.QuestCombat && typeof global.QuestCombat.equipWeapon === 'function') {
      global.QuestCombat.equipWeapon(p, item.dessertId, combatState);
    } else {
      var cfg = getCfg();
      var spec = (cfg.DESSERTS && cfg.DESSERTS[item.dessertId]) || { durability: 20 };
      p.weaponId = item.dessertId;
      p.weaponDurability = spec.durability || 20;
      p.weaponMaxDurability = spec.durability || 20;
    }

    callAudio(['playPickup'], [item.rarity]);

    // 如果换下的是另一把有剩余耐久的甜品，轻轻弹回地面避免玩家误操作亏武器
    if (prevWeaponId && prevWeaponId !== 'bare_hum' && prevWeaponId !== item.dessertId && prevDur > 0) {
      var dropped = spawnDessertPickup(stageState, prevWeaponId, p.x - (p.facing || 1) * 24, p.y + 8, null, false);
      if (dropped) {
        dropped.remainingDurability = prevDur;
        dropped.vz = 190;
      }
    }

    // 如果拾取的是之前换下来的旧甜品，保留其剩余耐久
    if (typeof item.remainingDurability === 'number' && item.remainingDurability > 0) {
      p.weaponDurability = Math.min(p.weaponDurability || item.remainingDurability, item.remainingDurability);
    }

    if (stageState.callbacks.onPickupDessert) {
      stageState.callbacks.onPickupDessert(item, stageState, combatState);
    }
    return true;
  }

  function updatePickups(stageState, dt, combatState) {
    var list = stageState.pickups;
    var p = combatState && combatState.player;
    var gravity = getGravity() * 0.85;
    var laneTop = getLaneTop();
    var laneBot = getLaneBottom();

    var nearestDessert = null;
    var bestDistSq = Infinity;

    for (var i = list.length - 1; i >= 0; i--) {
      var it = list[i];
      if (!it || it.collected) {
        list.splice(i, 1);
        continue;
      }

      it.age += dt;
      it.bobPhase += dt * 3.6;
      it.life -= dt;
      if (it.life <= 0) {
        list.splice(i, 1);
        continue;
      }

      // 抛物线弹跳落地（z 轴清脆弹 2 下）
      if (it.z > 0 || it.vz !== 0) {
        it.vz -= gravity * dt;
        it.z += it.vz * dt;
        it.x = clamp(it.x + it.vx * dt, Math.max(24, stageState.lockMinX + 24), Math.min(stageState.stageLength - 24, stageState.lockMaxX - 24));
        it.y = clamp(it.y + it.vy * dt, laneTop + 16, laneBot - 14);

        if (it.z <= 0) {
          it.z = 0;
          if (it.bounces < (it.maxBounces || 2)) {
            it.bounces += 1;
            it.vz = Math.abs(it.vz) * (it.bounces === 1 ? 0.50 : 0.42);
            it.vx *= 0.55;
            it.vy *= 0.55;
            if (it.vz < 55) {
              it.vz = 0;
              it.vx = 0;
              it.vy = 0;
            }
          } else {
            it.vz = 0;
            it.vx = 0;
            it.vy = 0;
          }
        }
      }

      if (!p || p.dead || it.age < 0.22) continue;

      var dx = p.x - it.x;
      var dy = p.y - it.y;

      // 回复道具：踩上自动吃
      if (it.kind === 'heal') {
        if (Math.abs(dx) <= 56 && Math.abs(dy) <= 38 && (p.z || 0) <= 55) {
          it.collected = true;
          list.splice(i, 1);
          applyHealToPlayer(stageState, it, combatState);
          continue;
        }
      } else if (it.kind === 'dessert') {
        // 甜品武器：靠近高亮并提示 `[E] 换装: 巨无霸汉堡(紫)`
        if (Math.abs(dx) <= 74 && Math.abs(dy) <= 46) {
          var dSq = dx * dx + dy * dy * 1.8;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            nearestDessert = it;
          }
        }
      }
    }

    stageState.nearbyDessert = nearestDessert;
  }

  function getNearbyPromptText(stageState) {
    if (!stageState || !stageState.nearbyDessert) return '';
    var it = stageState.nearbyDessert;
    return '[E] 换装: ' + it.name + '(' + it.rarityLabel + ')';
  }

  // ==================== 6. 主更新入口 update(stageState, rawDt, combatState) ====================

  function update(stageState, rawDt, combatState) {
    if (!stageState) return null;
    var dt = clamp(rawDt || 0, 0, 0.05);
    stageState.elapsedTime += dt;

    if (stageState.bannerTimer > 0) {
      stageState.bannerTimer = Math.max(0, stageState.bannerTimer - dt);
    }

    if (stageState.goArrowTimer > 0) {
      stageState.goArrowTimer = Math.max(0, stageState.goArrowTimer - dt);
      if (stageState.goArrowTimer <= 0) stageState.goArrowActive = false;
    }

    // 刷新道具受击闪烁/抖动
    for (var pi = 0; pi < stageState.props.length; pi++) {
      var pr = stageState.props[pi];
      if (!pr || pr.broken) continue;
      if (pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
      if (pr.shakeTimer > 0) pr.shakeTimer = Math.max(0, pr.shakeTimer - dt);
    }

    // 检测玩家普攻/甜品技砸箱子
    checkPlayerAttacksAgainstProps(stageState, combatState);

    // 更新地面拾取物弹跳、自动回血、甜品拾取提示
    updatePickups(stageState, dt, combatState);

    var p = combatState && combatState.player;
    var canvasW = getCanvasW();
    var maxCamX = Math.max(0, stageState.stageLength - canvasW);

    if (stageState.mode === 'scrolling') {
      // 自由横版卷轴：相机平滑跟随主角向右推进
      if (p) {
        var desiredCam = clamp(p.x - canvasW * 0.34, stageState.minUnlockedCamX, maxCamX);
        if (desiredCam > stageState.targetCameraX) {
          stageState.targetCameraX = desiredCam;
        }
      }
      stageState.cameraX = lerp(stageState.cameraX, stageState.targetCameraX, Math.min(1, dt * 6.5));
      stageState.minUnlockedCamX = Math.max(stageState.minUnlockedCamX, stageState.cameraX - 40);
      stageState.lockMinX = Math.max(0, stageState.cameraX);
      stageState.lockMaxX = stageState.stageLength;

      if (combatState) {
        combatState.cameraX = stageState.cameraX;
        combatState.lockMinX = stageState.lockMinX;
        combatState.lockMaxX = stageState.lockMaxX;
      }

      // 检查是否踩中下一战区触发线
      var nextZone = stageState.zones[stageState.nextZoneIndex];
      if (nextZone && !nextZone.triggered && p && p.x >= nextZone.triggerX) {
        lockIntoZone(stageState, nextZone, combatState);
      }
    } else if (stageState.mode === 'locked') {
      var curZone = stageState.zones[stageState.activeZoneIndex];
      if (curZone) {
        // 相机平滑定格于战区锁屏位置
        stageState.cameraX = lerp(stageState.cameraX, curZone.cameraLockX, Math.min(1, dt * 5.8));
        if (Math.abs(stageState.cameraX - curZone.cameraLockX) < 0.8) {
          stageState.cameraX = curZone.cameraLockX;
        }
        if (combatState) {
          combatState.cameraX = stageState.cameraX;
          combatState.lockMinX = curZone.lockMinX;
          combatState.lockMaxX = curZone.lockMaxX;
        }

        // 处理分批刷怪队列
        for (var si = stageState.pendingSpawns.length - 1; si >= 0; si--) {
          var task = stageState.pendingSpawns[si];
          task.timer -= dt;
          if (task.timer <= 0) {
            spawnEnemyFromSpec(stageState, combatState, task.spec, task.zone);
            stageState.pendingSpawns.splice(si, 1);
          }
        }

        // 扫描刚阵亡但尚未触发掉落的敌人（确保即使未显式调用 onEnemyKilled 也会正常掉落）
        if (combatState && combatState.enemies) {
          for (var di = 0; di < combatState.enemies.length; di++) {
            var de = combatState.enemies[di];
            if (de && de.dead && !de._stageDropHandled) {
              onEnemyKilled(stageState, de, combatState);
            }
          }
        }

        // 关底 Boss 战区：若 Boss 已出场且全部 Boss 已被击败，清掉剩余增援队列与杂兵直接进入通关演出
        if (curZone.isBossZone && curZone.bossSpawned && combatState && combatState.enemies) {
          var bossAlive = false;
          for (var bi = 0; bi < combatState.enemies.length; bi++) {
            var be = combatState.enemies[bi];
            if (be && be.isBoss && !be.dead) {
              bossAlive = true;
              break;
            }
          }
          if (!bossAlive) {
            stageState.pendingSpawns.length = 0;
            for (var ki = 0; ki < combatState.enemies.length; ki++) {
              var ke = combatState.enemies[ki];
              if (ke && !ke.dead && !ke.isBoss) {
                ke.dead = true;
                ke.hp = 0;
                ke._stageDropHandled = true;
              }
            }
          }
        }

        // 检查当前波次是否全灭 -> 刷下一波或解锁战区
        var alive = countAliveEnemies(combatState);
        if (stageState.pendingSpawns.length === 0 && alive === 0) {
          if (curZone.waveCursor < curZone.waves.length) {
            queueZoneWave(stageState, curZone, curZone.waveCursor);
          } else {
            unlockAfterZoneClear(stageState, curZone, combatState);
          }
        }
      }
    } else if (stageState.mode === 'stage_clear') {
      if (combatState) {
        combatState.cameraX = stageState.cameraX;
      }
    }

    return {
      mode: stageState.mode,
      cameraX: stageState.cameraX,
      activeZoneIndex: stageState.activeZoneIndex,
      clearedZones: stageState.clearedZones,
      totalZones: stageState.zones.length,
      aliveEnemies: countAliveEnemies(combatState) + stageState.pendingSpawns.length,
      goArrowActive: stageState.goArrowActive,
      nearbyDessert: stageState.nearbyDessert,
      nearbyPrompt: getNearbyPromptText(stageState),
      stageCleared: stageState.stageCleared,
      progressRatio: clamp(
        ((p ? p.x : stageState.cameraX) / Math.max(1, stageState.stageLength - 180)),
        0,
        1
      )
    };
  }

  // ==================== 7. 场景道具与地面拾取物渲染（零模糊阴影） ====================

  function drawPropItem(ctx, prop, cameraX, time) {
    if (!prop || prop.broken) return;
    var sx = prop.x - (cameraX || 0);
    if (sx < -80 || sx > getCanvasW() + 80) return;
    var sy = prop.y;
    var shakeX = prop.shakeTimer > 0 ? Math.sin((time || 0) * 75) * 4.2 : 0;
    var hpRatio = clamp(prop.hp / Math.max(1, prop.maxHp), 0, 1);

    ctx.save();
    if (global.QuestSprites && typeof global.QuestSprites.drawProp === 'function') {
      global.QuestSprites.drawProp(ctx, prop.propType, sx + shakeX, sy, hpRatio);
    } else {
      // 兜底简洁木箱绘制
      ctx.fillStyle = 'rgba(20,12,8,0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = prop.propType === 'drink_barrel' ? '#F97316' : '#D99B4E';
      ctx.fillRect(sx + shakeX - 18, sy - 36, 36, 36);
      ctx.strokeStyle = '#7C4712';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + shakeX - 18, sy - 36, 36, 36);
    }

    // 受击白光反馈（纯半透明椭圆）
    if (prop.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 252, 232, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sx + shakeX, sy - 20, 22, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawProps(ctx, stageState, cameraX, time) {
    if (!stageState || !stageState.props) return;
    var sorted = stageState.props.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < sorted.length; i++) {
      drawPropItem(ctx, sorted[i], cameraX, time);
    }
  }

  function drawHealVisual(ctx, item, sx, sy, bobY, time) {
    ctx.save();
    ctx.translate(sx, sy);

    // 地面柔光底圈
    var glow = ctx.createRadialGradient(0, 4, 2, 0, 4, 20);
    glow.addColorStop(0, item.healId === 'golden_candy' ? 'rgba(250,204,21,0.52)' : 'rgba(255,126,182,0.48)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -14 + bobY);

    if (item.healId === 'golden_candy') {
      // 黄金奶糖：闪亮金糖纸 + 蝴蝶结两端
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-18, 6);
      ctx.closePath();
      ctx.moveTo(18, -6);
      ctx.lineTo(10, 0);
      ctx.lineTo(18, 6);
      ctx.closePath();
      ctx.fill();

      var cg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 12);
      cg.addColorStop(0, '#FFFBEB');
      cg.addColorStop(0.5, '#FDE047');
      cg.addColorStop(1, '#D97706');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFF7C2';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -4);
      ctx.quadraticCurveTo(0, 0, 5, -4);
      ctx.stroke();
    } else {
      // 草莓牛奶：萌萌粉白牛奶盒 + 吸管
      ctx.strokeStyle = '#FFF';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -10);
      ctx.lineTo(7, -18);
      ctx.lineTo(11, -17);
      ctx.stroke();

      var mg = ctx.createLinearGradient(-9, -10, 9, 10);
      mg.addColorStop(0, '#FFF5F8');
      mg.addColorStop(0.5, '#FBCFE8');
      mg.addColorStop(1, '#F472B6');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-9, -10, 18, 20, 4) : ctx.rect(-9, -10, 18, 20);
      ctx.fill();

      // 草莓红小心心/徽标
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.ellipse(0, -3.2, 3.2, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 浮空小星光
    var spX = Math.cos((time || 0) * 3.2) * 13;
    var spY = -10 + Math.sin((time || 0) * 4.0) * 4;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(spX, spY, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRoundedPill(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawPickupItem(ctx, item, isNearby, cameraX, time) {
    if (!item || item.collected) return;
    var sx = item.x - (cameraX || 0);
    if (sx < -90 || sx > getCanvasW() + 90) return;
    var groundY = item.y;
    var drawY = groundY - (item.z || 0);
    var bobY = item.z <= 0.5 ? Math.sin(item.bobPhase) * 3.5 : 0;

    // 地面投影（随 z 高度微缩）
    var shadowScale = clamp(1 - (item.z || 0) / 220, 0.42, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(18, 10, 26, 0.30)';
    ctx.beginPath();
    ctx.ellipse(sx, groundY + 4, 16 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (item.kind === 'heal') {
      drawHealVisual(ctx, item, sx, drawY, bobY, time);
      return;
    }

    // 甜品武器：优先调用 window.QuestSprites.drawDessertItem
    if (global.QuestSprites && typeof global.QuestSprites.drawDessertItem === 'function') {
      global.QuestSprites.drawDessertItem(ctx, item.dessertId, sx, drawY - 4, isNearby ? 1.16 : 1.0, item.bobPhase);
    } else {
      ctx.save();
      ctx.fillStyle = item.color || '#FDE047';
      ctx.beginPath();
      ctx.arc(sx, drawY - 12 + bobY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 靠近甜品时头顶高亮提示条：[E] 换装: 巨无霸汉堡(紫)
    if (isNearby) {
      var label = '[E] 换装: ' + item.name + '(' + item.rarityLabel + ')';
      ctx.save();
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(label).width;
      var pw = tw + 18;
      var ph = 24;
      var px = sx - pw * 0.5;
      var py = drawY - 58 + Math.sin((time || 0) * 6) * 2.5;

      drawRoundedPill(ctx, px, py, pw, ph, 12);
      ctx.fillStyle = item.bg || 'rgba(20, 12, 34, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = item.color || '#FDE047';
      ctx.stroke();

      // 向下指示小三角
      ctx.fillStyle = item.color || '#FDE047';
      ctx.beginPath();
      ctx.moveTo(sx - 5, py + ph);
      ctx.lineTo(sx + 5, py + ph);
      ctx.lineTo(sx, py + ph + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, py + ph * 0.5 + 0.5);
      ctx.restore();
    }
  }

  function drawPickups(ctx, stageState, cameraX, time) {
    if (!stageState || !stageState.pickups) return;
    var sorted = stageState.pickups.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < sorted.length; i++) {
      var it = sorted[i];
      var isNear = stageState.nearbyDessert && stageState.nearbyDessert.uid === it.uid;
      drawPickupItem(ctx, it, isNear, cameraX, time);
    }
  }

  // 可选 Canvas 端跳动 GO! ➔ 指引（供纯 Canvas 渲染器调用）
  function drawGoPrompt(ctx, stageState, time) {
    if (!stageState || !stageState.goArrowActive) return;
    var t = time || 0;
    var bounce = Math.sin(t * 7.5) * 9;
    var alpha = 0.72 + Math.sin(t * 7.5) * 0.25;
    var cx = getCanvasW() - 88 + bounce;
    var cy = 190;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0.4, 1);

    // 箭头圆角徽标
    var g = ctx.createLinearGradient(cx - 54, cy - 22, cx + 54, cy + 22);
    g.addColorStop(0, '#FEF08A');
    g.addColorStop(0.55, '#F59E0B');
    g.addColorStop(1, '#EA580C');
    drawRoundedPill(ctx, cx - 54, cy - 21, 108, 42, 21);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFDF5';
    ctx.stroke();

    ctx.font = '900 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#241002';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GO! ➔', cx, cy + 1);
    ctx.restore();
  }

  // ==================== 8. 3 套分层视差背景渲染（零模糊阴影） ====================

  function modWrap(val, period) {
    var m = val % period;
    return m < 0 ? m + period : m;
  }

  // --- 第 1 关：甜品商业街（奶蓝晴空 + 蛋糕高楼 + 甜品遮阳棚与路灯 + 温暖石板大道） ---
  function drawStage1Street(ctx, camX, time, W, H, laneTop, laneBot) {
    // 1. 晴朗奶蓝天空
    var sky = ctx.createLinearGradient(0, 0, 0, laneTop);
    sky.addColorStop(0, '#58B6F6');
    sky.addColorStop(0.55, '#A7E2FF');
    sky.addColorStop(1, '#FFF3D4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, laneTop);

    // 暖阳柔和光环
    var sunX = 760 - camX * 0.04;
    var sunG = ctx.createRadialGradient(sunX, 74, 10, sunX, 74, 92);
    sunG.addColorStop(0, '#FFFDF0');
    sunG.addColorStop(0.35, 'rgba(255, 241, 168, 0.72)');
    sunG.addColorStop(1, 'rgba(255, 241, 168, 0)');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(sunX, 74, 92, 0, Math.PI * 2);
    ctx.fill();

    // 奶油白云（0.08x 视差 + 缓飘）
    var cloudScroll = camX * 0.08 + time * 8;
    ctx.fillStyle = 'rgba(255, 253, 246, 0.88)';
    for (var c = 0; c < 6; c++) {
      var cx = W + 90 - modWrap(cloudScroll + c * 210, W + 220);
      var cy = 48 + (c % 3) * 28;
      var cr = 18 + (c % 2) * 7;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.arc(cx + cr * 0.9, cy + 3, cr * 0.78, 0, Math.PI * 2);
      ctx.arc(cx - cr * 0.85, cy + 4, cr * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 远景（0.20x）：奶油蛋糕摩天楼 + 远方甜甜圈摩天轮
    var wheelX = 640 - modWrap(camX * 0.16, 1280) + 120;
    ctx.save();
    ctx.translate(wheelX, laneTop - 95);
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.65)';
    ctx.lineWidth = 1.6;
    for (var sp = 0; sp < 8; sp++) {
      var ang = time * 0.25 + sp * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * 56, Math.sin(ang) * 56);
      ctx.stroke();
      ctx.fillStyle = sp % 2 === 0 ? '#FDE047' : '#FF80B5';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * 56, Math.sin(ang) * 56, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    var farStep = 140;
    var farOffset = modWrap(camX * 0.20, farStep * 4);
    var farColors = ['#F9C8D9', '#FCE3B6', '#C9E9F6', '#E9D5FF'];
    for (var fb = -1; fb < 10; fb++) {
      var bx = fb * farStep - farOffset;
      var idx = ((fb % 4) + 4) % 4;
      var bh = 88 + (idx * 24) % 64;
      var bw = 96 + (idx % 2) * 18;
      var by = laneTop - bh;

      ctx.fillStyle = farColors[idx];
      ctx.fillRect(bx, by, bw, bh);

      // 奶油淋面屋顶波浪
      ctx.fillStyle = '#FFFDF6';
      ctx.fillRect(bx - 3, by, bw + 6, 12);
      for (var d = 0; d < 5; d++) {
        ctx.beginPath();
        ctx.arc(bx + 8 + d * (bw / 4.6), by + 12, 7.5, 0, Math.PI);
        ctx.fill();
      }
      // 屋顶小樱桃
      if (idx % 2 === 0) {
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.arc(bx + bw * 0.5, by - 6, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // 远景窗格
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (var wy = by + 26; wy < laneTop - 22; wy += 18) {
        for (var wx = bx + 14; wx < bx + bw - 18; wx += 22) {
          ctx.fillRect(wx, wy, 10, 10);
        }
      }
    }

    // 3. 中景（0.50x）：甜品商店立面 + 彩色条纹遮阳棚 + 暖光街灯
    var shopW = 240;
    var shopOffset = modWrap(camX * 0.50, shopW * 3);
    var shopThemes = [
      { wall: '#FFF2E2', stripe: '#FF6B9D', trim: '#E59866' },
      { wall: '#EBF8FF', stripe: '#38BDF8', trim: '#7DD3FC' },
      { wall: '#FEF9E7', stripe: '#F59E0B', trim: '#FBBF24' }
    ];

    for (var s = -1; s < 6; s++) {
      var sx = s * shopW - shopOffset;
      var st = shopThemes[((s % 3) + 3) % 3];
      var sh = 128;
      var sy = laneTop - sh;

      // 店面墙体
      ctx.fillStyle = st.wall;
      ctx.fillRect(sx + 8, sy, shopW - 16, sh);
      ctx.fillStyle = st.trim;
      ctx.fillRect(sx + 4, sy - 6, shopW - 8, 9);

      // 暖光大玻璃橱窗
      var winG = ctx.createLinearGradient(0, sy + 44, 0, laneTop - 16);
      winG.addColorStop(0, '#FFF8D6');
      winG.addColorStop(1, '#FDE68A');
      ctx.fillStyle = winG;
      ctx.fillRect(sx + 24, sy + 48, 114, 62);
      ctx.strokeStyle = '#C08457';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx + 24, sy + 48, 114, 62);

      // 木质店门
      ctx.fillStyle = '#B47240';
      ctx.fillRect(sx + 152, sy + 52, 56, 76);
      ctx.fillStyle = '#FFE4A3';
      ctx.fillRect(sx + 160, sy + 60, 40, 34);

      // 条纹遮阳棚（粉白/蓝白/橙白）
      var awningY = sy + 24;
      var stripes = 8;
      var sw = (shopW - 12) / stripes;
      for (var k = 0; k < stripes; k++) {
        ctx.fillStyle = k % 2 === 0 ? st.stripe : '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(sx + 6 + k * sw, awningY);
        ctx.lineTo(sx + 6 + (k + 1) * sw, awningY);
        ctx.lineTo(sx + 2 + (k + 1) * sw, awningY + 24);
        ctx.lineTo(sx + 2 + k * sw, awningY + 24);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx + 2 + (k + 0.5) * sw, awningY + 24, sw * 0.5, 0, Math.PI);
        ctx.fill();
      }

      // 路灯柱（位于商店接缝处）
      var lampX = sx + shopW - 2;
      ctx.fillStyle = '#5B4B6B';
      ctx.fillRect(lampX - 3, laneTop - 134, 6, 134);
      ctx.fillRect(lampX - 8, laneTop - 14, 16, 14);
      // 暖光灯球
      var lg = ctx.createRadialGradient(lampX, laneTop - 138, 3, lampX, laneTop - 138, 28);
      lg.addColorStop(0, '#FFFBEB');
      lg.addColorStop(0.45, 'rgba(254, 240, 138, 0.72)');
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lampX, laneTop - 138, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(lampX, laneTop - 138, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 温暖石板大道与路沿（1.0x 精确贴合行动纵深）
    // 上路沿人行道台面
    ctx.fillStyle = '#EAD2B5';
    ctx.fillRect(0, laneTop - 12, W, 14);
    ctx.fillStyle = '#C9A47D';
    ctx.fillRect(0, laneTop, W, 6);

    // 行动区暖色石板大道
    var roadG = ctx.createLinearGradient(0, laneTop, 0, H);
    roadG.addColorStop(0, '#F5DEC0');
    roadG.addColorStop(0.55, '#E4C198');
    roadG.addColorStop(1, '#C59A6E');
    ctx.fillStyle = roadG;
    ctx.fillRect(0, laneTop + 5, W, H - laneTop - 5);

    // 透视石板横缝与竖缝
    var tileW = 96;
    var tileOff = modWrap(camX, tileW);
    ctx.strokeStyle = 'rgba(148, 102, 58, 0.22)';
    ctx.lineWidth = 1.5;
    for (var ry = laneTop + 38; ry < laneBot; ry += 42) {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(W, ry);
      ctx.stroke();
    }
    for (var tx = -tileOff; tx <= W + tileW; tx += tileW) {
      ctx.beginPath();
      ctx.moveTo(tx, laneTop + 6);
      ctx.lineTo(tx - 26, laneBot);
      ctx.stroke();
    }

    // 中央轻柔奶油双虚线
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 24]);
    ctx.lineDashOffset = modWrap(camX, 52);
    ctx.beginPath();
    ctx.moveTo(0, (laneTop + laneBot) * 0.5);
    ctx.lineTo(W, (laneTop + laneBot) * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    // 底部前景路沿装饰带
    ctx.fillStyle = '#A67C52';
    ctx.fillRect(0, laneBot + 2, W, 8);
    ctx.fillStyle = '#7C5A3B';
    ctx.fillRect(0, laneBot + 10, W, H - laneBot - 10);
  }

  // --- 第 2 关：热带甜品绿洲（夕阳暖橙 + 华夫饼沙丘与仙人掌 + 椰树水池 + 金黄沙石大道） ---
  function drawStage2Oasis(ctx, camX, time, W, H, laneTop, laneBot) {
    // 1. 夕阳暖橙渐变天空
    var sky = ctx.createLinearGradient(0, 0, 0, laneTop);
    sky.addColorStop(0, '#E8534A');
    sky.addColorStop(0.45, '#FF9650');
    sky.addColorStop(0.85, '#FFD67B');
    sky.addColorStop(1, '#FFF3C4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, laneTop);

    // 巨大落日
    var sunX = 520 - camX * 0.03;
    var sunY = 148;
    var sunHalo = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 125);
    sunHalo.addColorStop(0, '#FFF8D6');
    sunHalo.addColorStop(0.42, 'rgba(255, 214, 102, 0.75)');
    sunHalo.addColorStop(1, 'rgba(255, 136, 72, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 125, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();

    // 2. 远景（0.18x）：华夫饼沙丘与巨大仙人掌剪影
    var duneSpan = 320;
    var duneOff = modWrap(camX * 0.18, duneSpan);
    ctx.fillStyle = '#E69F4E';
    ctx.beginPath();
    ctx.moveTo(0, laneTop);
    for (var dx = -duneSpan; dx <= W + duneSpan; dx += duneSpan) {
      var sx0 = dx - duneOff;
      ctx.quadraticCurveTo(sx0 + duneSpan * 0.5, laneTop - 108, sx0 + duneSpan, laneTop - 36);
    }
    ctx.lineTo(W, laneTop);
    ctx.closePath();
    ctx.fill();

    // 华夫饼格纹淡线
    ctx.strokeStyle = 'rgba(180, 96, 30, 0.20)';
    ctx.lineWidth = 1.5;
    for (var wg = -duneOff; wg < W + 100; wg += 36) {
      ctx.beginPath();
      ctx.moveTo(wg, laneTop - 75);
      ctx.lineTo(wg + 40, laneTop - 18);
      ctx.moveTo(wg + 40, laneTop - 75);
      ctx.lineTo(wg, laneTop - 18);
      ctx.stroke();
    }

    // 仙人掌剪影（0.28x）
    var cacSpan = 260;
    var cacOff = modWrap(camX * 0.28, cacSpan);
    ctx.fillStyle = '#8F4C2F';
    for (var ci = -1; ci < 6; ci++) {
      var cx = ci * cacSpan - cacOff + 80;
      var ch = 46 + (ci % 2) * 20;
      var cy = laneTop - 22;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 7, cy - ch, 14, ch, 7) : ctx.rect(cx - 7, cy - ch, 14, ch);
      ctx.fill();
      ctx.fillRect(cx - 20, cy - ch * 0.65, 13, 8);
      ctx.fillRect(cx - 20, cy - ch * 0.85, 8, ch * 0.25);
      ctx.fillRect(cx + 7, cy - ch * 0.52, 13, 8);
      ctx.fillRect(cx + 12, cy - ch * 0.74, 8, ch * 0.26);
    }

    // 3. 中景（0.48x）：碧蓝绿洲水池 + 摇曳椰子树 + 热带草棚
    // 绿洲水带
    var waterG = ctx.createLinearGradient(0, laneTop - 38, 0, laneTop);
    waterG.addColorStop(0, '#0EA5E9');
    waterG.addColorStop(0.6, '#22D3EE');
    waterG.addColorStop(1, '#67E8F9');
    ctx.fillStyle = waterG;
    ctx.fillRect(0, laneTop - 34, W, 34);

    // 水面动态波光
    ctx.strokeStyle = 'rgba(255, 250, 224, 0.58)';
    ctx.lineWidth = 2;
    var waveOff = modWrap(camX * 0.55 - time * 18, 90);
    for (var wy = laneTop - 26; wy < laneTop - 4; wy += 9) {
      for (var wx = -waveOff; wx < W + 90; wx += 90) {
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 32, wy);
        ctx.stroke();
      }
    }

    // 椰子树群（0.50x）
    var palmSpan = 210;
    var palmOff = modWrap(camX * 0.50, palmSpan);
    for (var pi = -1; pi < 7; pi++) {
      var px = pi * palmSpan - palmOff + 48;
      var py = laneTop - 6;
      var sway = Math.sin(time * 2.1 + pi * 1.4) * 5;
      var topX = px + (pi % 2 === 0 ? 18 : -16) + sway;
      var topY = py - 118 - (pi % 2) * 18;

      // 弧形树干
      ctx.strokeStyle = '#9A5B2C';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + (topX - px) * 0.35, py - 58, topX, topY);
      ctx.stroke();

      // 6 片大椰叶
      ctx.fillStyle = '#15803D';
      for (var lf = 0; lf < 6; lf++) {
        var ang = -Math.PI + lf * (Math.PI / 2.6) + sway * 0.015;
        var lx = topX + Math.cos(ang) * 44;
        var ly = topY + Math.sin(ang) * 26 + 10;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo((topX + lx) * 0.5, topY - 16, lx, ly);
        ctx.quadraticCurveTo((topX + lx) * 0.5, topY + 2, topX, topY);
        ctx.fill();
      }
      // 两颗小椰子
      ctx.fillStyle = '#713F12';
      ctx.beginPath();
      ctx.arc(topX - 4, topY + 5, 4.5, 0, Math.PI * 2);
      ctx.arc(topX + 4, topY + 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 金黄沙石大道（1.0x）
    // 浅岸沙沿
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(0, laneTop - 8, W, 12);

    var sandG = ctx.createLinearGradient(0, laneTop, 0, H);
    sandG.addColorStop(0, '#FDE68A');
    sandG.addColorStop(0.55, '#F5C45E');
    sandG.addColorStop(1, '#D99B38');
    ctx.fillStyle = sandG;
    ctx.fillRect(0, laneTop + 3, W, H - laneTop - 3);

    // 沙石纹理与浅木栈道横条
    var plankStep = 128;
    var plankOff = modWrap(camX, plankStep);
    ctx.fillStyle = 'rgba(180, 110, 32, 0.16)';
    for (var s = -plankOff; s < W + plankStep; s += plankStep) {
      ctx.beginPath();
      ctx.ellipse(s + 38, laneTop + 56, 26, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(s + 92, laneTop + 146, 32, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 底部热带沙岸深色边缘
    ctx.fillStyle = '#B47624';
    ctx.fillRect(0, laneBot + 2, W, 8);
    ctx.fillStyle = '#855218';
    ctx.fillRect(0, laneBot + 10, W, H - laneBot - 10);
  }

  // --- 第 3 关：星际零食天空城（深蓝紫星云 + 漂浮甜甜圈星球与流光云轨 + 霓虹廊柱与星光地砖） ---
  function drawStage3SkyCity(ctx, camX, time, W, H, laneTop, laneBot) {
    // 1. 深蓝紫星云星空
    var sky = ctx.createLinearGradient(0, 0, 0, laneTop);
    sky.addColorStop(0, '#090B24');
    sky.addColorStop(0.5, '#1E154B');
    sky.addColorStop(1, '#4C1D95');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, laneTop);

    // 星云柔光云团（纯 radialGradient 渐变）
    var neb1 = ctx.createRadialGradient(240 - camX * 0.04, 110, 12, 240 - camX * 0.04, 110, 175);
    neb1.addColorStop(0, 'rgba(236, 72, 153, 0.34)');
    neb1.addColorStop(0.6, 'rgba(139, 92, 246, 0.16)');
    neb1.addColorStop(1, 'rgba(76, 29, 149, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, W, laneTop);

    var neb2 = ctx.createRadialGradient(730 - camX * 0.05, 86, 10, 730 - camX * 0.05, 86, 190);
    neb2.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    neb2.addColorStop(0.55, 'rgba(168, 85, 247, 0.16)');
    neb2.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, laneTop);

    // 闪烁星点（0.08x）
    for (var st = 0; st < 42; st++) {
      var sx = W - modWrap(camX * 0.08 + st * 97.3, W);
      var sy = 14 + ((st * 53) % (laneTop - 42));
      var tw = 0.45 + 0.55 * Math.sin(time * 2.8 + st * 1.7);
      ctx.fillStyle = st % 5 === 0 ? 'rgba(253, 224, 71,' + tw.toFixed(2) + ')' : 'rgba(241, 245, 249,' + tw.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, st % 6 === 0 ? 2.1 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 远景（0.16x）：漂浮甜甜圈星球 + 流光云轨
    var pX = 680 - modWrap(camX * 0.14, 1300) + 120;
    var pY = 98 + Math.sin(time * 0.9) * 6;
    ctx.save();
    ctx.translate(pX, pY);
    // 倾斜行星环（后半）
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 76, 18, -0.22, Math.PI, Math.PI * 2);
    ctx.stroke();

    // 甜甜圈星球本体
    var dg = ctx.createRadialGradient(-12, -14, 8, 0, 0, 46);
    dg.addColorStop(0, '#FBCFE8');
    dg.addColorStop(0.55, '#F472B6');
    dg.addColorStop(1, '#9D174D');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    // 星球中空甜甜圈洞
    ctx.fillStyle = '#241452';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    // 糖针星饰
    var sprCols = ['#FDE047', '#38BDF8', '#4ADE80', '#FFF'];
    for (var sp = 0; sp < 8; sp++) {
      var a = sp * (Math.PI / 4) + 0.3;
      ctx.fillStyle = sprCols[sp % sprCols.length];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 28, Math.sin(a) * 28, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // 倾斜行星环（前半）
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 76, 18, -0.22, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // 流光云轨（横跨天际的霓虹轨道弧线）
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, laneTop - 92);
    ctx.bezierCurveTo(W * 0.33, laneTop - 134, W * 0.66, laneTop - 56, W, laneTop - 96);
    ctx.stroke();

    // 云轨流动星光列车点
    var trainT = (time * 0.18) % 1;
    var tx0 = trainT * W;
    var ty0 = laneTop - 94 + Math.sin(trainT * Math.PI * 2) * -18;
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(tx0, ty0, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 中景（0.48x）：霓虹金属廊柱与星港穹顶栏杆
    var colSpan = 200;
    var colOff = modWrap(camX * 0.48, colSpan);
    for (var ci = -1; ci < 7; ci++) {
      var cx = ci * colSpan - colOff + 60;
      var colG = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
      colG.addColorStop(0, '#312E81');
      colG.addColorStop(0.5, '#6366F1');
      colG.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = colG;
      ctx.fillRect(cx - 14, laneTop - 145, 28, 145);

      // 柱身霓虹亮条
      ctx.fillStyle = ci % 2 === 0 ? '#38BDF8' : '#F472B6';
      ctx.fillRect(cx - 3, laneTop - 132, 6, 118);

      // 廊柱顶部拱门连梁
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx + colSpan * 0.5, laneTop - 125, colSpan * 0.5, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // 天空城玻璃护栏
    ctx.fillStyle = 'rgba(129, 140, 248, 0.22)';
    ctx.fillRect(0, laneTop - 28, W, 28);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, laneTop - 30, W, 3);

    // 4. 星光地砖大道（1.0x）
    var floorG = ctx.createLinearGradient(0, laneTop, 0, H);
    floorG.addColorStop(0, '#2B245C');
    floorG.addColorStop(0.55, '#1D1842');
    floorG.addColorStop(1, '#120E2C');
    ctx.fillStyle = floorG;
    ctx.fillRect(0, laneTop, W, H - laneTop);

    // 上下双霓虹导轨灯带
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(0, laneTop, W, 4);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, laneBot, W, 4);

    // 透视星光地砖网格
    var gridW = 88;
    var gridOff = modWrap(camX, gridW);
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.28)';
    ctx.lineWidth = 1.4;
    for (var gy = laneTop + 36; gy < laneBot; gy += 38) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
    }
    for (var gx = -gridOff; gx <= W + gridW; gx += gridW) {
      ctx.beginPath();
      ctx.moveTo(gx, laneTop + 4);
      ctx.lineTo(gx - 34, laneBot);
      ctx.stroke();
    }

    // 地面闪烁星光地砖高光块
    for (var gl = -gridOff; gl <= W + gridW; gl += gridW * 2) {
      var pulse = 0.14 + 0.10 * Math.sin(time * 3.2 + gl * 0.02);
      ctx.fillStyle = 'rgba(253, 224, 71,' + pulse.toFixed(2) + ')';
      ctx.fillRect(gl + 16, (laneTop + laneBot) * 0.5 - 8, 28, 16);
    }

    // 底部星舰甲板暗边
    ctx.fillStyle = '#09071A';
    ctx.fillRect(0, laneBot + 4, W, H - laneBot - 4);
  }

  function drawBackground(ctx, stageIndex, cameraX, time) {
    if (!ctx) return;
    var W = getCanvasW();
    var H = getCanvasH();
    var laneTop = getLaneTop();
    var laneBot = getLaneBottom();
    var camX = cameraX || 0;
    var t = time || 0;
    var idx = clamp(stageIndex | 0, 0, 2);

    ctx.save();
    if (idx === 0) {
      drawStage1Street(ctx, camX, t, W, H, laneTop, laneBot);
    } else if (idx === 1) {
      drawStage2Oasis(ctx, camX, t, W, H, laneTop, laneBot);
    } else {
      drawStage3SkyCity(ctx, camX, t, W, H, laneTop, laneBot);
    }
    ctx.restore();
  }

  // ==================== 9. 暴露全局接口 window.QuestStages ====================

  global.QuestStages = {
    STAGE_LENGTH: STAGE_LENGTH,
    HEAL_ITEMS: HEAL_ITEMS,
    STAGE_DROP_TABLES: STAGE_DROP_TABLES,
    STAGE_BLUEPRINTS: STAGE_BLUEPRINTS,

    // 生命周期与状态机
    createStageState: createStageState,
    update: update,

    // 掉落与道具交互
    rollStageDessert: rollStageDessert,
    rollStageHeal: rollStageHeal,
    spawnDessertPickup: spawnDessertPickup,
    spawnHealPickup: spawnHealPickup,
    damageProp: damageProp,
    checkPlayerAttacksAgainstProps: checkPlayerAttacksAgainstProps,
    onEnemyKilled: onEnemyKilled,
    tryPickupNearby: tryPickupNearby,
    getNearbyPromptText: getNearbyPromptText,

    // 渲染接口（零模糊阴影）
    drawBackground: drawBackground,
    drawProps: drawProps,
    drawPropItem: drawPropItem,
    drawPickups: drawPickups,
    drawPickupItem: drawPickupItem,
    drawGoPrompt: drawGoPrompt
  };
})(window);
