/* ==========================================================================
   《奶蛙的试炼》核心数值与时间轴配置 (js/config.js)
   定位：5 分钟快节奏爽快割草 + 适度挑战的生存试炼
   严禁使用 ES Module，所有配置统一挂载于 window.NaiwaConfig
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     【5 分钟快节奏非线性经验曲线设计说明（严禁硬性等级锁）】
     1. 全构筑理论满配：6 主动 × 5 级 + 6 被动 × 5 级 = 59 次升级（Lv.60）。
        适配 5 分钟（300 秒）快节奏单局，前期升级顺滑不卡手、中段构筑迅速成型、
        后段保持非线性爬坡以维持构筑策略感。

     2. 三段式非线性成长 getExpToNextLevel(level)：
        - 【前段 Lv.1 ~ Lv.7（顺滑起步且防连弹窗）】：
          Lv.1→2 门槛 42，约开局 10~15 秒首次升级，00:22 首位生肖奶牛降临前即可
          稳定获得 1~2 次强化；Lv.1 升至 Lv.8 累计 1,027 EXP。
        - 【中段 Lv.8 ~ Lv.20（流畅构筑成型段）】：
          Lv.8→9 为 317 起平滑爬坡至 Lv.20→21 的 1,191，累计至 Lv.21 约 10,415 EXP，
          配合 12 生肖密集登场与铜/银/金宝箱掉落，03:30 前轻松成型 2~3 套核心技能。
        - 【后段 Lv.21+（陡峭多项式 + 指数复合曲线）】：
          21 级起叠加 k^2.08 与指数项 1.125^k：
          * Lv.21→22 = 1,420    * Lv.25→26 = 3,050    * Lv.30→31 = 6,854
          * Lv.35→36 ≈ 12,758
        - 最终落点：
          * 常规玩家 05:00 自然落在 **Lv.25 ~ Lv.30**；
          * 积极开箱 + 猎杀中立彩蛋 Boss + 叠「贪婪学识」可冲至 **Lv.32 ~ Lv.36+**。
     ------------------------------------------------------------------------ */

  function getExpToNextLevel(level) {
    var lv = Math.max(1, Math.floor(level));
    // 1~7 级：顺滑起步，避免开局瞬间连弹窗同时保证前期成长手感
    if (lv <= 7) {
      var n = lv - 1;
      return Math.round(42 + n * 24 + Math.pow(n, 1.42) * 6);
    }
    // 8~20 级：中段平滑爬坡，5 分钟局核心构筑流畅成型
    if (lv <= 20) {
      var d = lv - 7;
      return Math.round(262 + d * 48 + Math.pow(d, 1.50) * 6.5);
    }
    // 21 级以后：多项式 + 指数复合陡峭曲线，无硬性等级锁
    var k = lv - 20;
    return Math.round(
      1191 +
      k * 190 +
      Math.pow(k, 2.08) * 30 +
      (Math.pow(1.125, k) - 1) * 70
    );
  }

  function getCumulativeExp(targetLevel) {
    var total = 0;
    for (var lv = 1; lv < targetLevel; lv++) {
      total += getExpToNextLevel(lv);
    }
    return total;
  }

  /* ------------------------------------------------------------------------
     非最终 Boss 弹幕数量硬性上限配置
     - 所有小怪、12 生肖 Boss、5 位中立彩蛋 Boss 单次发射炮弹严格限制在 4 颗以内，
       绝不封死走位空间；密集弹幕与全屏压迫仅保留给最终 Boss「大笑奶蛙」。
     ------------------------------------------------------------------------ */
  var PROJECTILE_LIMITS = {
    nonFinalMaxPerShot: 4,
    minionMaxPerShot: 2,
    zodiacMaxPerShot: 4,
    easterMaxPerShot: 4
  };

  /* ------------------------------------------------------------------------
     终极 Boss 专属领地配置：「大笑奶蛙领地」
     - 位于 6000×6000 地图远离中心出生点 (3000, 3000) 的东北深处象限
     - triggerRadius 大幅收紧至 165px：玩家必须走到能在屏幕上亲眼看到沉睡奶蛙、
       贴近或直接打中它，才会提前唤醒终极 Boss；也可等 05:00 自然降临决战！
     ------------------------------------------------------------------------ */
  var FINAL_BOSS_TERRITORY = {
    id: 'naiwa_sanctum',
    name: '大笑奶蛙领地',
    subtitle: '终极禁区 · 贴近或惊扰沉睡奶蛙将提前开战',
    quadrant: 'NE',            // 东北深处固定象限
    x: 4950,                   // 领地中心 X（6000×6000 地图）
    y: 1050,                   // 领地中心 Y
    radius: 560,               // 领地主体疆域半径
    triggerRadius: 165,        // 贴近沉睡奶蛙（150~180px）才触发提前唤醒
    wakeOnDamage: true,        // 攻击命中沉睡奶蛙亦可直接唤醒
    warningRadius: 640,        // 外围压迫预警半径（接近禁区时提示危险）
    clearObstacleRadius: 620,  // 领地内部清理障碍物半径，保证纯净拉扯战场
    bossSpawnOffsetX: 0,       // 奶蛙在领地内的苏醒偏移 X
    bossSpawnOffsetY: -60,     // 奶蛙在领地内的苏醒偏移 Y
    themeColor: '#facc15',     // 禁区主色（狂笑奶黄）
    dangerColor: '#ef4444'     // 禁区警戒边界色
  };

  /* ------------------------------------------------------------------------
     宝箱系统配置（铜 / 银 / 金三种固定不动宝箱）
     - 铜箱：前期 00:00 ~ 01:40 (0 ~ 100s)
     - 银箱：中期 01:40 ~ 03:20 (100 ~ 200s)
     - 金箱：后期 03:20 ~ 05:00 (200 ~ 300s)
     - 打破后掉落大量经验球 + 急救血包（回复 45%~50% 最大生命值）
     ------------------------------------------------------------------------ */
  var CHESTS = {
    maxActive: 6,              // 场上同时存在的最大宝箱数
    initialSpawnCount: 3,      // 开局在周边生成 3 个青铜宝箱鼓励探索
    spawnInterval: 22,         // 每 22 秒补充刷新 1 个对应时段的宝箱
    minPlayerDist: 380,        // 刷新点距玩家最小距离
    maxPlayerDist: 1250,       // 刷新点距玩家最大距离
    minSpacing: 320,           // 宝箱之间最小间距
    tierOrder: ['bronze', 'silver', 'gold'],
    tiers: {
      bronze: {
        id: 'bronze',
        name: '青铜宝箱',
        startSec: 0,           // 00:00
        endSec: 100,           // 01:40
        hp: 95,
        radius: 22,
        color: '#cd7f32',
        trimColor: '#fde68a',
        glowColor: 'rgba(205, 127, 50, 0.45)',
        drops: {
          expOrbs: { green: 6, blue: 4, purple: 0, gold: 0 },
          medkitCount: 1,
          magnetChance: 0.15
        }
      },
      silver: {
        id: 'silver',
        name: '白银宝箱',
        startSec: 100,         // 01:40
        endSec: 200,           // 03:20
        hp: 260,
        radius: 24,
        color: '#cbd5e1',
        trimColor: '#e0f2fe',
        glowColor: 'rgba(148, 163, 184, 0.50)',
        drops: {
          expOrbs: { green: 0, blue: 8, purple: 3, gold: 0 },
          medkitCount: 1,
          magnetChance: 0.25
        }
      },
      gold: {
        id: 'gold',
        name: '黄金宝箱',
        startSec: 200,         // 03:20
        endSec: 300,           // 05:00
        hp: 520,
        radius: 26,
        color: '#facc15',
        trimColor: '#fef9c3',
        glowColor: 'rgba(250, 204, 21, 0.60)',
        drops: {
          expOrbs: { green: 0, blue: 4, purple: 6, gold: 2 },
          medkitCount: 1,
          magnetChance: 0.35
        }
      }
    },
    getTierByTime: function (elapsedSec) {
      var t = Math.max(0, Number(elapsedSec) || 0);
      if (t < CHESTS.tiers.bronze.endSec) return CHESTS.tiers.bronze;
      if (t < CHESTS.tiers.silver.endSec) return CHESTS.tiers.silver;
      return CHESTS.tiers.gold;
    }
  };

  var WORLD = {
    width: 6000,
    height: 6000,
    tileSize: 120,
    treeCount: 150,
    rockCount: 95,
    grassCount: 620,
    grassRespawnInterval: 2.6,
    maxGrass: 660,
    safeSpawnRadius: 280,
    bossTerritory: FINAL_BOSS_TERRITORY,
    chests: CHESTS,
    grassDropRates: {
      // 适配 5 分钟节奏与舒适续航
      expOrbChance: 0.34,    // 绿/蓝经验球
      heartChance: 0.028,    // 红心回复
      magnetChance: 0.012,   // 全图吸铁石
      bombChance: 0.006      // 清屏炸弹（对小兵秒杀，对 Boss 造成固定高伤）
    }
  };

  var PLAYER = {
    maxHp: 110,
    moveSpeed: 222,
    radius: 15,
    pickupRadius: 82,
    invulnDuration: 0.58,
    hpRegenBase: 0.25,
    levelUpHealPct: 0.14,    // 每次升级自动回复 14% 最大生命值（12%~15% 区间）
    startingSkill: 'orbit_blade',
    maxActiveSkills: 6,
    maxPassiveSkills: 6,
    initialRerolls: 2
  };

  var EXP = {
    orbs: {
      green:  { value: 5,   radius: 6.5, color: '#4ade80', glow: '#86efac' },
      blue:   { value: 18,  radius: 7.5, color: '#38bdf8', glow: '#bae6fd' },
      purple: { value: 55,  radius: 9.0, color: '#c084fc', glow: '#e9d5ff' },
      gold:   { value: 180, radius: 11.5, color: '#ffd447', glow: '#fff3b0' }
    },
    getExpToNextLevel: getExpToNextLevel,
    getCumulativeExp: getCumulativeExp
  };

  var PICKUPS = {
    heart:  { healFlat: 24, healPct: 0.16, radius: 11 },
    medkit: { healPctMin: 0.45, healPctMax: 0.50, healPct: 0.48, minHeal: 45, radius: 14 },
    magnet: { radius: 12 },
    bomb:   { radius: 13, bossDamage: 480 }
  };

  /* ------------------------------------------------------------------------
     【一阶梯队】普通割草小兵原型（蚂蚁、绿史莱姆、苍蝇、甲虫、螳螂）
     血量与伤害较上一版适度下调，保证前期丝滑发育、不按着打
     ------------------------------------------------------------------------ */
  var MINION_TYPES = {
    slime: {
      id: 'slime',
      name: '草地史莱姆',
      radius: 13,
      hp: 20,
      speed: 76,
      damage: 7,
      expTier: 'green',
      weight: 1.0
    },
    ant: {
      id: 'ant',
      name: '黑工蚁',
      radius: 11,
      hp: 16,
      speed: 104,
      damage: 6,
      expTier: 'green',
      weight: 0.8
    },
    fly: {
      id: 'fly',
      name: '嗡嗡小蝇',
      radius: 10,
      hp: 19,
      speed: 128,
      damage: 8,
      expTier: 'blue',
      weight: 0.6
    },
    beetle: {
      id: 'beetle',
      name: '铁壳甲虫',
      radius: 16,
      hp: 56,
      speed: 84,
      damage: 12,
      expTier: 'blue',
      weight: 1.8
    },
    mantis: {
      id: 'mantis',
      name: '疾风螳螂',
      radius: 15,
      hp: 74,
      speed: 126,
      damage: 15,
      expTier: 'purple',
      weight: 1.4
    }
  };

  /* ------------------------------------------------------------------------
     5 分钟快节奏刷怪波次时间轴（每 30 秒推进一阶，共 10 阶 + 05:00 决战波）
     ------------------------------------------------------------------------ */
  var WAVES = [
    {
      minute: 0, startSec: 0, label: '00:00 草地热身 · 00:22 奶牛首秀',
      spawnInterval: 0.82, batchMin: 1, batchMax: 2, maxMobs: 32,
      hpMult: 1.00, dmgMult: 1.00, spdMult: 1.00,
      pool: ['slime', 'ant'],
      orbWeights: { green: 0.92, blue: 0.08, purple: 0 }
    },
    {
      minute: 0.5, startSec: 30, label: '00:30 虫群初动 · 铜箱探索',
      spawnInterval: 0.64, batchMin: 1, batchMax: 2, maxMobs: 44,
      hpMult: 1.18, dmgMult: 1.06, spdMult: 1.02,
      pool: ['slime', 'ant', 'fly'],
      orbWeights: { green: 0.82, blue: 0.18, purple: 0 }
    },
    {
      minute: 1, startSec: 60, label: '01:00 虎啸蛇影 · 飞蝇袭来',
      spawnInterval: 0.50, batchMin: 1, batchMax: 3, maxMobs: 56,
      hpMult: 1.40, dmgMult: 1.13, spdMult: 1.04,
      pool: ['slime', 'ant', 'fly', 'beetle'],
      orbWeights: { green: 0.66, blue: 0.34, purple: 0 }
    },
    {
      minute: 1.5, startSec: 90, label: '01:30 奶兔跃进 · 甲虫集结',
      spawnInterval: 0.41, batchMin: 2, batchMax: 3, maxMobs: 68,
      hpMult: 1.66, dmgMult: 1.21, spdMult: 1.06,
      pool: ['ant', 'fly', 'beetle', 'slime'],
      orbWeights: { green: 0.48, blue: 0.46, purple: 0.06 }
    },
    {
      minute: 2, startSec: 120, label: '02:00 猴狗奔袭 · 银箱现世',
      spawnInterval: 0.34, batchMin: 2, batchMax: 3, maxMobs: 80,
      hpMult: 1.98, dmgMult: 1.30, spdMult: 1.08,
      pool: ['fly', 'beetle', 'ant', 'mantis'],
      orbWeights: { green: 0.32, blue: 0.54, purple: 0.14 }
    },
    {
      minute: 2.5, startSec: 150, label: '02:30 半程升温 · 螳螂入阵',
      spawnInterval: 0.29, batchMin: 2, batchMax: 4, maxMobs: 92,
      hpMult: 2.34, dmgMult: 1.39, spdMult: 1.10,
      pool: ['beetle', 'fly', 'mantis', 'slime'],
      orbWeights: { green: 0.20, blue: 0.56, purple: 0.24 }
    },
    {
      minute: 3, startSec: 180, label: '03:00 鸡羊轮番 · 兽潮翻涌',
      spawnInterval: 0.25, batchMin: 2, batchMax: 4, maxMobs: 104,
      hpMult: 2.75, dmgMult: 1.49, spdMult: 1.12,
      pool: ['beetle', 'mantis', 'fly'],
      orbWeights: { green: 0.12, blue: 0.52, purple: 0.36 }
    },
    {
      minute: 3.5, startSec: 210, label: '03:30 鼠猪齐进 · 金箱现世',
      spawnInterval: 0.22, batchMin: 2, batchMax: 5, maxMobs: 116,
      hpMult: 3.20, dmgMult: 1.60, spdMult: 1.14,
      pool: ['beetle', 'mantis', 'ant', 'fly'],
      orbWeights: { green: 0.06, blue: 0.46, purple: 0.48 }
    },
    {
      minute: 4, startSec: 240, label: '04:00 烈马疾驰 · 疯狂割草',
      spawnInterval: 0.20, batchMin: 3, batchMax: 5, maxMobs: 126,
      hpMult: 3.70, dmgMult: 1.71, spdMult: 1.16,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.02, blue: 0.38, purple: 0.60 }
    },
    {
      minute: 4.5, startSec: 270, label: '04:30 奶龙压轴 · 终战将临',
      spawnInterval: 0.18, batchMin: 3, batchMax: 5, maxMobs: 135,
      hpMult: 4.20, dmgMult: 1.80, spdMult: 1.18,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.0, blue: 0.30, purple: 0.70 }
    },
    {
      minute: 5, startSec: 300, label: '05:00 终极试炼 · 大笑奶蛙降临！',
      spawnInterval: 0.46, batchMin: 2, batchMax: 3, maxMobs: 85,
      hpMult: 4.40, dmgMult: 1.85, spdMult: 1.18,
      pool: ['slime', 'mantis', 'beetle'],
      orbWeights: { green: 0.0, blue: 0.25, purple: 0.75 }
    }
  ];

  /* ------------------------------------------------------------------------
     【二阶梯队】十二生肖奶黄 Boss 完整时间轴（全部 neverDespawn: true）
     - 5 分钟紧凑节奏：00:22 奶牛首发，每 23 秒均匀刷新一位，04:35 奶龙压轴！
     - 数值较上一版适度下调（血量 680 ~ 8,600，伤害 16 ~ 38），更利于顺滑通关。
     - 严格限弹：所有生肖远程单次炮弹上限 <= 4 颗，绝不封死走位空间！
     00:22 奶牛 | 00:45 奶蛇 | 01:08 奶虎 | 01:31 奶兔
     01:54 奶猴 | 02:17 奶狗 | 02:40 奶鸡 | 03:03 奶羊
     03:26 奶鼠 | 03:49 奶猪 | 04:12 奶马 | 04:35 奶龙
     ------------------------------------------------------------------------ */
  var ZODIAC_BOSSES = [
    {
      id: 'cow',
      name: '阶段Boss·奶牛',
      shortName: '奶牛',
      tier: 'zodiac',
      spawnTime: 22,        // 00:22
      neverDespawn: true,
      radius: 34,
      hp: 680,
      speed: 116,
      damage: 16,
      attackType: 'charge',
      attackCooldown: 3.9,
      chargeSpeed: 375,
      chargeWindup: 0.85,
      chargeDuration: 0.72,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 3,
      alertSub: '首位生肖「奶牛」登场！蓄力直线冲锋，横向闪避即可轻松化解！'
    },
    {
      id: 'snake',
      name: '阶段Boss·奶蛇',
      shortName: '奶蛇',
      tier: 'zodiac',
      spawnTime: 45,        // 00:45
      neverDespawn: true,
      radius: 30,
      hp: 1050,
      speed: 130,
      damage: 18,
      attackType: 'venom_spray',
      attackCooldown: 3.4,
      projectileCount: 3,   // 严格限弹 <= 4
      projectileSpeed: 280,
      acidPoolDuration: 4.5,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 4,
      alertSub: '「奶蛇」出洞！喷吐 3 道腐蚀毒弹，注意拉开走位！'
    },
    {
      id: 'tiger',
      name: '阶段Boss·奶虎',
      shortName: '奶虎',
      tier: 'zodiac',
      spawnTime: 68,        // 01:08
      neverDespawn: true,
      radius: 35,
      hp: 1600,
      speed: 140,
      damage: 22,
      attackType: 'leap_slam',
      attackCooldown: 3.5,
      leapRadius: 104,
      leapWindup: 0.82,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 5,
      alertSub: '额头带王字的「奶虎」扑猎而来，看准红圈躲开飞扑落地！'
    },
    {
      id: 'rabbit',
      name: '阶段Boss·奶兔',
      shortName: '奶兔',
      tier: 'zodiac',
      spawnTime: 91,        // 01:31
      neverDespawn: true,
      radius: 29,
      hp: 2100,
      speed: 154,
      damage: 22,
      attackType: 'hop_volley',
      attackCooldown: 3.0,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 295,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 5,
      alertSub: '「奶兔」轻快弹跳并散射 4 向能量弹，轻松穿隙反打！'
    },
    {
      id: 'monkey',
      name: '阶段Boss·奶猴',
      shortName: '奶猴',
      tier: 'zodiac',
      spawnTime: 114,       // 01:54
      neverDespawn: true,
      radius: 30,
      hp: 2550,
      speed: 154,
      damage: 24,
      attackType: 'orbit_throw',
      attackCooldown: 2.8,
      projectileCount: 3,   // 严格限弹 <= 4
      projectileSpeed: 325,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '灵巧「奶猴」绕位游走，连抛 3 颗奶黄弹！'
    },
    {
      id: 'dog',
      name: '阶段Boss·奶狗',
      shortName: '奶狗',
      tier: 'zodiac',
      spawnTime: 137,       // 02:17
      neverDespawn: true,
      radius: 31,
      hp: 2800,
      speed: 160,
      damage: 25,
      attackType: 'charge',
      attackCooldown: 3.3,
      chargeSpeed: 420,
      chargeWindup: 0.74,
      chargeDuration: 0.68,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '垂耳「奶狗」加速追猎，看清冲刺轨迹侧身闪避！'
    },
    {
      id: 'rooster',
      name: '阶段Boss·奶鸡',
      shortName: '奶鸡',
      tier: 'zodiac',
      spawnTime: 160,       // 02:40
      neverDespawn: true,
      radius: 31,
      hp: 3300,
      speed: 142,
      damage: 26,
      attackType: 'sonic_fan',
      attackCooldown: 3.1,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 315,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '红冠「奶鸡」扇形发射 4 道声波弹，把握宽敞间隙突进！'
    },
    {
      id: 'sheep',
      name: '阶段Boss·奶羊',
      shortName: '奶羊',
      tier: 'zodiac',
      spawnTime: 183,       // 03:03
      neverDespawn: true,
      radius: 33,
      hp: 3750,
      speed: 136,
      damage: 27,
      attackType: 'shock_ring',
      attackCooldown: 3.6,
      ringRadius: 170,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 6,
      alertSub: '厚重「奶羊」释放震荡奶波，注意控制近身节奏！'
    },
    {
      id: 'rat',
      name: '阶段Boss·奶鼠',
      shortName: '奶鼠',
      tier: 'zodiac',
      spawnTime: 206,       // 03:26
      neverDespawn: true,
      radius: 28,
      hp: 4100,
      speed: 168,
      damage: 27,
      attackType: 'summon_dash',
      attackCooldown: 3.7,
      summonCount: 4,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 7,
      alertSub: '大耳「奶鼠」疾驰突袭并召唤虫群，顺手清场收割经验！'
    },
    {
      id: 'pig',
      name: '阶段Boss·奶猪',
      shortName: '奶猪',
      tier: 'zodiac',
      spawnTime: 229,       // 03:49
      neverDespawn: true,
      radius: 38,
      hp: 5200,
      speed: 132,
      damage: 31,
      attackType: 'roll_crush',
      attackCooldown: 3.5,
      chargeSpeed: 395,
      chargeWindup: 0.78,
      chargeDuration: 0.88,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 8,
      alertSub: '重装「奶猪」翻滚碾压，拉开身位持续输出！'
    },
    {
      id: 'horse',
      name: '阶段Boss·奶马',
      shortName: '奶马',
      tier: 'zodiac',
      spawnTime: 252,       // 04:12
      neverDespawn: true,
      radius: 36,
      hp: 6400,
      speed: 172,
      damage: 34,
      attackType: 'triple_charge',
      attackCooldown: 3.7,
      chargeSpeed: 465,
      chargeWindup: 0.66,
      chargeDuration: 0.58,
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 8,
      alertSub: '烈火「奶马」三段连冲，保持横向走位切勿硬抗！'
    },
    {
      id: 'dragon',
      name: '阶段Boss·奶龙',
      shortName: '奶龙',
      tier: 'zodiac',
      spawnTime: 275,       // 04:35（距大笑奶蛙降临前 25 秒、预警前 10 秒）
      neverDespawn: true,
      radius: 42,
      hp: 8600,
      speed: 156,
      damage: 38,
      attackType: 'dragon_breath',
      attackCooldown: 3.1,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 335,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 10,
      alertSub: '十二生肖压轴「奶龙」降世！喷吐 4 道高伤旋转龙息弹！'
    }
  ];

  /* ------------------------------------------------------------------------
     【三阶梯队】5 位中立彩蛋 Boss（高风险高回报！）
     - 5 分钟局节奏压缩：00:45 / 01:35 / 02:25 / 03:15 / 04:05 陆续现身
     - 依然严格强于全部 12 生肖 Boss（血量 10,500 ~ 24,000 > 奶龙 8,600；
       反击伤害 42 ~ 55 > 奶龙 38），且弱于终极 Boss「大笑奶蛙」（68,000 HP）
     - 严格限弹：单次远程反击弹幕上限 <= 4 颗，不封死走位！
     ------------------------------------------------------------------------ */
  var EASTER_BOSSES = [
    {
      id: 'dounai',
      name: '中立彩蛋·豆奶',
      shortName: '豆奶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 45,        // 00:45
      radius: 33,
      hp: 10500,
      wanderSpeed: 74,
      aggroSpeed: 150,
      fleeSpeed: 150,
      fleeDetectRadius: 250,
      deaggroRadius: 1100,
      damage: 42,
      counterDamage: 42,
      counterType: 'soy_burst',
      attackCooldown: 3.1,
      projectileCount: 3,   // 严格限弹 <= 4
      projectileSpeed: 305,
      rewardGoldOrbs: 7,
      rewardPurpleOrbs: 8,
      alertSub: '中立彩蛋「豆奶」现身草地！不主动进攻，激怒后会反击 3 发高伤豆乳弹！',
      relic: {
        id: 'relic_dounai',
        name: '混血灵露',
        icon: '🥛',
        desc: '【豆奶专属神装】经验获取 +25%，拾取范围 +35%',
        effects: { expMultAdd: 0.25, pickupMultAdd: 0.35 }
      }
    },
    {
      id: 'naidan',
      name: '中立彩蛋·奶蛋',
      shortName: '奶蛋',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 95,        // 01:35
      radius: 35,
      hp: 13200,
      wanderSpeed: 70,
      aggroSpeed: 156,
      fleeSpeed: 156,
      fleeDetectRadius: 260,
      deaggroRadius: 1150,
      damage: 45,
      counterDamage: 45,
      counterType: 'shell_slam',
      attackCooldown: 3.3,
      chargeSpeed: 420,
      chargeWindup: 0.74,
      chargeDuration: 0.76,
      ringRadius: 180,
      rewardGoldOrbs: 8,
      rewardPurpleOrbs: 10,
      alertSub: '中立彩蛋「奶蛋」滚入战场！受击将铁壳冲撞反击，击破赢取护盾神装！',
      relic: {
        id: 'relic_naidan',
        name: '不碎奶蛋壳',
        icon: '🥚',
        desc: '【奶蛋专属神装】生命上限 +60，减伤 +18%，每 12 秒生成免伤蛋壳护盾',
        effects: { maxHpAdd: 60, damageReduceAdd: 0.18, shieldInterval: 12 }
      }
    },
    {
      id: 'naicha',
      name: '中立彩蛋·奶茶',
      shortName: '奶茶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 145,       // 02:25
      radius: 36,
      hp: 16500,
      wanderSpeed: 76,
      aggroSpeed: 164,
      fleeSpeed: 164,
      fleeDetectRadius: 275,
      deaggroRadius: 1200,
      damage: 48,
      counterDamage: 48,
      counterType: 'boba_barrage',
      attackCooldown: 2.9,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 335,
      acidPoolDuration: 4.8,
      rewardGoldOrbs: 10,
      rewardPurpleOrbs: 12,
      alertSub: '中立彩蛋「奶茶」游荡中！受击将发射 4 颗高伤珍珠弹，胜者独享极速冷却神装！',
      relic: {
        id: 'relic_naicha',
        name: '满杯珍珠奶茶',
        icon: '🧋',
        desc: '【奶茶专属神装】全技能冷却 -16%，移速 +14%，并立刻回复 50% 生命',
        effects: { cooldownReduceAdd: 0.16, speedMultAdd: 0.14, instantHealPct: 0.50 }
      }
    },
    {
      id: 'sigmanai',
      name: '中立彩蛋·西格玛奶',
      shortName: '西格玛奶',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 195,       // 03:15
      radius: 39,
      hp: 20000,
      wanderSpeed: 82,
      aggroSpeed: 174,
      fleeSpeed: 174,
      fleeDetectRadius: 285,
      deaggroRadius: 1250,
      damage: 52,
      counterDamage: 52,
      counterType: 'sigma_dash',
      attackCooldown: 3.0,
      chargeSpeed: 475,
      chargeWindup: 0.65,
      chargeDuration: 0.64,
      ringRadius: 205,
      rewardGoldOrbs: 12,
      rewardPurpleOrbs: 14,
      alertSub: '猛男彩蛋「西格玛奶」降临！挑衅它必遭极速突袭，击败可获暴力暴击神装！',
      relic: {
        id: 'relic_sigmanai',
        name: '西格玛秘籍',
        icon: '🗿',
        desc: '【西格玛奶专属神装】全攻击伤害 +28%，暴击率 +22%（1.8倍暴击）',
        effects: { damageMultAdd: 0.28, critChanceAdd: 0.22 }
      }
    },
    {
      id: 'naishi',
      name: '中立彩蛋·奶屎',
      shortName: '奶屎',
      tier: 'easter_neutral',
      neutral: true,
      aggroOnHit: true,
      neverDespawn: true,
      spawnTime: 245,       // 04:05
      radius: 40,
      hp: 24000,
      wanderSpeed: 78,
      aggroSpeed: 170,
      fleeSpeed: 170,
      fleeDetectRadius: 295,
      deaggroRadius: 1300,
      damage: 55,
      counterDamage: 55,
      counterType: 'toxic_nova',
      attackCooldown: 2.9,
      projectileCount: 4,   // 严格限弹 <= 4
      projectileSpeed: 325,
      ringRadius: 225,
      acidPoolDuration: 5.5,
      rewardGoldOrbs: 14,
      rewardPurpleOrbs: 16,
      alertSub: '终极彩蛋「奶屎」出没！激怒后会爆发 4 向剧毒反击弹，击败赢取清场神装！',
      relic: {
        id: 'relic_naishi',
        name: '答辩护身符',
        icon: '💩',
        desc: '【奶屎专属神装】技能范围 +20%，全攻击附加额外 +15% 剧毒增伤并清场一次',
        effects: { areaMultAdd: 0.20, damageMultAdd: 0.15, triggerBomb: true }
      }
    }
  ];

  /* ------------------------------------------------------------------------
     【四阶梯队 · 碾压级存在】终极 Boss：大笑奶蛙（双阶段完整弹幕压迫）
     - 05:00（300 秒）准时降临，降临前 15 秒（04:45 / 285 秒）触发全屏倒计时预警
     - 全场唯一保留密集弹幕、超大声波与巨型漩涡的终极决战存在！
     - 血量（68,000）与伤害适配 5 分钟节奏适度微调，保留压迫感且不刮痧
     ------------------------------------------------------------------------ */
  var FINAL_BOSS = {
    id: 'naiwa',
    name: '终极 Boss：大笑奶蛙',
    tier: 'final_apex',
    spawnTime: 300,            // 05:00 正式降临（或闯入领地贴近/攻击提前唤醒）
    countdownWarningSec: 15,   // 降临前 15 秒触发全屏倒计时预警
    warningStartTime: 285,     // 04:45 触发全屏倒计时预警
    territory: FINAL_BOSS_TERRITORY,
    radius: 96,
    hp: 68000,
    phase2Threshold: 0.5,      // 34,000 HP 以下进入【灭世狂暴大笑】二阶段
    phase1: {
      badge: '一阶段 · 碾压大笑',
      speed: 146,
      contactDamage: 62,
      laughWaveCooldown: 3.3,     // 超大覆盖捂肚震荡声波环
      laughWaveSpeed: 335,
      laughWaveMaxRadius: 1220,
      laughWaveDamage: 56,
      bellyBounceCooldown: 5.6,   // 巨型肚皮二连弹射
      bellyBounceSpeed: 520,
      bellyBounceCount: 2,
      bellyBounceRadius: 215,
      bellyBounceDamage: 66,
      acidRainCooldown: 4.2,      // 红圈预警密集笑震落石/酸液（最终 Boss 专属密集弹幕）
      acidRainCount: 8,
      acidRadius: 84,
      acidWindup: 0.96,
      acidPoolDuration: 5.8,
      acidDamage: 58,
      jumpSlamCooldown: 6.0,      // 巨型震地跳压
      jumpSlamRadius: 175,
      jumpWindup: 0.94,
      jumpDamage: 68,
      summonCooldown: 8.0,
      summonCount: 6
    },
    phase2: {
      badge: '二阶段 · 灭世狂暴大笑',
      speed: 178,
      contactDamage: 78,
      laughWaveCooldown: 2.2,     // 全场高频三连狂笑声波
      laughWaveBurstCount: 3,
      laughWaveSpeed: 405,
      laughWaveMaxRadius: 1560,
      laughWaveDamage: 68,
      acidRainCooldown: 3.0,      // 密集大范围酸液轰炸（最终 Boss 专属密集弹幕）
      acidRainCount: 12,
      acidRadius: 96,
      acidWindup: 0.80,
      acidPoolDuration: 6.5,
      acidDamage: 64,
      vortexCooldown: 6.8,        // 笑到肚子疼巨型引力漩涡
      vortexDuration: 2.6,
      vortexRadius: 580,
      vortexPullStrength: 210,
      jumpSlamCooldown: 4.3,      // 狂暴重压
      jumpSlamRadius: 215,
      jumpWindup: 0.78,
      jumpDamage: 82,
      summonCooldown: 5.2,        // 狂笑自爆小蛙潮
      summonCount: 10
    }
  };

  /* ------------------------------------------------------------------------
     6 种主动自动攻击技能（1~5 级完整数值表）
     已删除「追踪飞镖」，替换为近战爆发割草神技「狂风斩击 (gale_slash)」
     ------------------------------------------------------------------------ */
  var ACTIVE_SKILLS = [
    {
      id: 'orbit_blade',
      name: '旋转飞剑',
      icon: '⚔️',
      category: 'active',
      kindLabel: '主动 · 环绕斩击',
      color: '#38bdf8',
      maxLevel: 5,
      levels: [
        { count: 2, damage: 24, radius: 76,  rotSpeed: 3.3, bladeSize: 22, desc: '召唤 2 把青光飞剑环绕火柴人，自动劈砍近身敌人与高草丛。' },
        { count: 3, damage: 32, radius: 84,  rotSpeed: 3.7, bladeSize: 24, desc: '飞剑增至 3 把，转速与伤害提升，环绕半径扩大。' },
        { count: 4, damage: 43, radius: 92,  rotSpeed: 4.2, bladeSize: 26, desc: '飞剑增至 4 把，形成绵密护身剑阵，切碎逼近的虫群。' },
        { count: 5, damage: 58, radius: 100, rotSpeed: 4.7, bladeSize: 28, desc: '飞剑增至 5 把，伤害大幅跃升并附带更强击退。' },
        { count: 6, damage: 78, radius: 110, rotSpeed: 5.4, bladeSize: 31, desc: '【满级·万剑归宗】6 把巨型光刃极速狂旋，近战防御与割草核心！' }
      ]
    },
    {
      id: 'gale_slash',
      name: '狂风斩击',
      icon: '🗡️',
      category: 'active',
      kindLabel: '主动 · 近战横扫',
      color: '#f43f5e',
      maxLevel: 5,
      levels: [
        { slashes: 1, damage: 46,  cooldown: 1.25, range: 112, arcDeg: 130, slashInterval: 0.14,  knockback: 230, cutGrass: true, desc: '朝面朝方向挥出大范围狂风刀光，高额近战伤害、强力击退并顺手割草。' },
        { slashes: 2, damage: 60,  cooldown: 1.12, range: 128, arcDeg: 145, slashInterval: 0.13,  knockback: 270, cutGrass: true, desc: '升级为正反 2 连斩，挥砍范围扩大且攻速加快，击退更猛。' },
        { slashes: 2, damage: 78,  cooldown: 0.98, range: 146, arcDeg: 165, slashInterval: 0.12,  knockback: 315, cutGrass: true, desc: '2 连斩刀气暴涨至 165° 宽幅扇面，轻松劈开整片虫潮与宝箱。' },
        { slashes: 3, damage: 102, cooldown: 0.85, range: 166, arcDeg: 185, slashInterval: 0.10,  knockback: 365, cutGrass: true, desc: '极速挥出 3 连狂风重斩（覆盖前后），击退与割草打击感拉满。' },
        { slashes: 4, damage: 136, cooldown: 0.72, range: 192, arcDeg: 220, slashInterval: 0.085, knockback: 430, cutGrass: true, desc: '【满级·灭世风刃】0.72 秒极速 4 连巨型刀光横扫全场，近战霸主！' }
      ]
    },
    {
      id: 'flame_ring',
      name: '炽焰光环',
      icon: '🔥',
      category: 'active',
      kindLabel: '主动 · 持续灼烧',
      color: '#fb923c',
      maxLevel: 5,
      levels: [
        { radius: 90,  damage: 12, tick: 0.40, knockback: 20, desc: '脚下燃起烈焰火环，持续灼烧踏入范围的敌人与高草丛。' },
        { radius: 110, damage: 18, tick: 0.36, knockback: 26, desc: '火环半径扩大至 110，灼烧频率与伤害提升。' },
        { radius: 130, damage: 26, tick: 0.32, knockback: 32, desc: '烈焰更加炽热，对贴脸小兵产生持续击退压制。' },
        { radius: 152, damage: 36, tick: 0.28, knockback: 40, desc: '超大范围炼狱火场，走过之处草木皆焚。' },
        { radius: 178, damage: 50, tick: 0.24, knockback: 48, desc: '【满级·焚天烈域】每 0.24 秒高频爆燃，构筑贴身清怪禁区！' }
      ]
    },
    {
      id: 'blizzard',
      name: '极寒暴风雪',
      icon: '🌪️',
      category: 'utility',
      kindLabel: '主动 · 范围减速',
      color: '#60a5fa',
      maxLevel: 5,
      levels: [
        { count: 1, damage: 20, radius: 92,  duration: 2.7, cooldown: 4.0, slow: 0.30, desc: '在敌群中心唤起暴风雪漩涡，持续造成伤害并减速 30%。' },
        { count: 2, damage: 26, radius: 104, duration: 3.0, cooldown: 3.6, slow: 0.36, desc: '同时召唤 2 个暴风雪，控场覆盖面积翻倍。' },
        { count: 2, damage: 36, radius: 118, duration: 3.3, cooldown: 3.2, slow: 0.42, desc: '暴风雪范围与冰冻减速增至 42%，显著延缓高速 Boss 追击。' },
        { count: 3, damage: 48, radius: 128, duration: 3.6, cooldown: 2.8, slow: 0.48, desc: '召唤 3 道极寒风暴，群控与风筝空间大幅提升。' },
        { count: 4, damage: 66, radius: 144, duration: 4.0, cooldown: 2.4, slow: 0.55, desc: '【满级·永冬灾厄】4 道巨型冰暴轮番控场，拉扯神技！' }
      ]
    },
    {
      id: 'thunder_strike',
      name: '天罚雷霆',
      icon: '⚡',
      category: 'active',
      kindLabel: '主动 · 爆发落雷',
      color: '#facc15',
      maxLevel: 5,
      levels: [
        { strikes: 2, damage: 56,  aoeRadius: 58, cooldown: 2.4, desc: '随机锁定视野内敌人降下 2 道天雷，造成高额范围雷击。' },
        { strikes: 3, damage: 76,  aoeRadius: 66, cooldown: 2.1, desc: '落雷增至 3 道，优先劈击高威胁 Boss 目标。' },
        { strikes: 4, damage: 102, aoeRadius: 74, cooldown: 1.85, desc: '4 道强雷轰鸣而下，雷爆范围进一步扩张。' },
        { strikes: 5, damage: 136, aoeRadius: 82, cooldown: 1.6, desc: '5 道雷霆连环天罚，爆发伤害极为惊人。' },
        { strikes: 7, damage: 184, aoeRadius: 94, cooldown: 1.3, desc: '【满级·九霄神雷】7 道雷柱洗地轰炸，讨伐高血 Boss 爆发利器！' }
      ]
    },
    {
      id: 'boomerang',
      name: '回旋战斧',
      icon: '🪓',
      category: 'active',
      kindLabel: '主动 · 穿透回旋',
      color: '#a3e635',
      maxLevel: 5,
      levels: [
        { count: 1, damage: 36, cooldown: 2.0, speed: 400, size: 20, maxDist: 285, desc: '向最近敌人掷出穿透回旋战斧，飞出折返双段打击并切碎沿途高草。' },
        { count: 2, damage: 48, cooldown: 1.8, speed: 420, size: 22, maxDist: 315, desc: '双斧齐飞，射程更远，穿透路径更宽。' },
        { count: 3, damage: 64, cooldown: 1.6, speed: 440, size: 25, maxDist: 345, desc: '扇形掷出 3 把大型战斧，来回清扫整片虫潮。' },
        { count: 4, damage: 82, cooldown: 1.4, speed: 465, size: 28, maxDist: 375, desc: '4 把战斧高速回旋，双段总伤炸裂。' },
        { count: 5, damage: 108, cooldown: 1.2, speed: 495, size: 32, maxDist: 415, desc: '【满级·收割风暴】5 把巨斧往返绞杀，中距离压制利器！' }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     6 种防御与辅助被动技能（1~5 级完整数值表）
     ------------------------------------------------------------------------ */
  var PASSIVE_SKILLS = [
    {
      id: 'vitality',
      name: '生命恢复',
      icon: '❤️',
      category: 'passive',
      kindLabel: '被动 · 生存续航',
      maxLevel: 5,
      levels: [
        { maxHpAdd: 25,  regenAdd: 0.8, instantHeal: 28, desc: '最大生命 +25，每秒自然回血 +0.8，并立刻恢复 28 点生命。' },
        { maxHpAdd: 55,  regenAdd: 1.6, instantHeal: 35, desc: '累计最大生命 +55，每秒回血 +1.6，立刻恢复 35 点生命。' },
        { maxHpAdd: 90,  regenAdd: 2.6, instantHeal: 45, desc: '累计最大生命 +90，每秒回血 +2.6，立刻恢复 45 点生命。' },
        { maxHpAdd: 130, regenAdd: 3.8, instantHeal: 55, desc: '累计最大生命 +130，每秒回血 +3.8，立刻恢复 55 点生命。' },
        { maxHpAdd: 180, regenAdd: 5.4, instantHeal: 75, desc: '【满级·不屈之躯】累计生命 +180，每秒回血 +5.4，直面大笑奶蛙从容不迫！' }
      ]
    },
    {
      id: 'swiftness',
      name: '疾风步履',
      icon: '👟',
      category: 'utility',
      kindLabel: '被动 · 移速拉扯',
      maxLevel: 5,
      levels: [
        { speedMult: 0.10, desc: '移动速度 +10%，走位躲避生肖冲锋更从容。' },
        { speedMult: 0.20, desc: '累计移动速度 +20%，有效拉扯奶兔与奶马追击。' },
        { speedMult: 0.30, desc: '累计移动速度 +30%，应对中立彩蛋反击更具腾挪空间。' },
        { speedMult: 0.40, desc: '累计移动速度 +40%，躲避大笑奶蛙红圈酸雨与漩涡关键被动。' },
        { speedMult: 0.52, desc: '【满级·风行火柴人】累计移动速度 +52%，灵动走位核心神技！' }
      ]
    },
    {
      id: 'might',
      name: '狂暴之力',
      icon: '💪',
      category: 'active',
      kindLabel: '被动 · 全局增伤',
      maxLevel: 5,
      levels: [
        { damageMult: 0.14, desc: '所有技能伤害 +14%。' },
        { damageMult: 0.28, desc: '累计所有技能伤害 +28%。' },
        { damageMult: 0.44, desc: '累计所有技能伤害 +44%。' },
        { damageMult: 0.62, desc: '累计所有技能伤害 +62%。' },
        { damageMult: 0.85, desc: '【满级·暴力美学】累计所有技能伤害 +85%，速破宝箱与 Boss 必备！' }
      ]
    },
    {
      id: 'haste',
      name: '急速施法',
      icon: '⏱️',
      category: 'utility',
      kindLabel: '被动 · 冷却缩减',
      maxLevel: 5,
      levels: [
        { cooldownReduce: 0.08, desc: '所有主动技能冷却 -8%（旋转飞剑转速与斩击攻速同步提升）。' },
        { cooldownReduce: 0.16, desc: '累计技能冷却 -16%，斩击与控场衔接更紧凑。' },
        { cooldownReduce: 0.24, desc: '累计技能冷却 -24%，落雷、战斧与暴风雪高频轮转。' },
        { cooldownReduce: 0.32, desc: '累计技能冷却 -32%，高强度输出循环成型。' },
        { cooldownReduce: 0.40, desc: '【满级·时间加速】累计技能冷却 -40%，刀光与雷霆倾泻不止！' }
      ]
    },
    {
      id: 'magnet',
      name: '强力磁铁',
      icon: '🧲',
      category: 'passive',
      kindLabel: '被动 · 拾取范围',
      maxLevel: 5,
      levels: [
        { pickupMult: 0.35, desc: '经验球与道具吸附范围 +35%。' },
        { pickupMult: 0.75, desc: '累计吸附范围 +75%，走位与开箱时不再漏吃经验。' },
        { pickupMult: 1.20, desc: '累计吸附范围 +120%，安全距离外回收经验核与血包。' },
        { pickupMult: 1.75, desc: '累计吸附范围 +175%，拉扯期间稳步吸球发育。' },
        { pickupMult: 2.40, desc: '【满级·引力奇点】累计吸附范围 +240%，颗粒归仓！' }
      ]
    },
    {
      id: 'wisdom',
      name: '贪婪学识',
      icon: '📘',
      category: 'passive',
      kindLabel: '被动 · 经验成长',
      maxLevel: 5,
      levels: [
        { expMult: 0.10, desc: '所有途径获取的经验值 +10%，5 分钟局内更快成型构筑。' },
        { expMult: 0.20, desc: '累计经验值获取 +20%，提前突破 21 级后的成长分水岭。' },
        { expMult: 0.30, desc: '累计经验值获取 +30%，配合宝箱与彩蛋讨伐迅速滚雪球。' },
        { expMult: 0.42, desc: '累计经验值获取 +42%，助力在 05:00 终战前多成型一套满级技能。' },
        { expMult: 0.55, desc: '【满级·博学大师】累计经验值获取 +55%，冲破 35+ 级极限构筑！' }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     突破全满配（Lv.60+）后的兜底祝福卡片（确保无硬性等级锁）
     ------------------------------------------------------------------------ */
  var OVERFLOW_UPGRADES = [
    {
      id: 'overflow_heal',
      name: '奶黄生命甘露',
      icon: '✨',
      category: 'max',
      kindLabel: '极限突破 · 恢复强化',
      desc: '立即回复 45% 最大生命，并永久增加 +15 最大生命。',
      effect: { healPct: 0.45, maxHpAdd: 15 }
    },
    {
      id: 'overflow_power',
      name: '奶黄极限之力',
      icon: '👑',
      category: 'max',
      kindLabel: '极限突破 · 无尽增伤',
      desc: '永久增加 +8% 全局攻击伤害，无上限叠加！',
      effect: { damageMultAdd: 0.08 }
    },
    {
      id: 'overflow_speed',
      name: '奶黄极速脉冲',
      icon: '⚡',
      category: 'max',
      kindLabel: '极限突破 · 极速祝福',
      desc: '永久增加 +4% 移速与 +5% 技能范围，并清空附近弹幕。',
      effect: { speedMultAdd: 0.04, areaMultAdd: 0.05 }
    }
  ];

  // 快速索引表，供其他模块 O(1) 查询
  var ACTIVE_SKILL_MAP = {};
  for (var i = 0; i < ACTIVE_SKILLS.length; i++) {
    ACTIVE_SKILL_MAP[ACTIVE_SKILLS[i].id] = ACTIVE_SKILLS[i];
  }

  var PASSIVE_SKILL_MAP = {};
  for (var j = 0; j < PASSIVE_SKILLS.length; j++) {
    PASSIVE_SKILL_MAP[PASSIVE_SKILLS[j].id] = PASSIVE_SKILLS[j];
  }

  global.NaiwaConfig = {
    TRIAL_DURATION: 300, // 5 分钟 = 300 秒
    PROJECTILE_LIMITS: PROJECTILE_LIMITS,
    WORLD: WORLD,
    FINAL_BOSS_TERRITORY: FINAL_BOSS_TERRITORY,
    CHESTS: CHESTS,
    PLAYER: PLAYER,
    EXP: EXP,
    PICKUPS: PICKUPS,
    MINION_TYPES: MINION_TYPES,
    WAVES: WAVES,
    ZODIAC_BOSSES: ZODIAC_BOSSES,
    EASTER_BOSSES: EASTER_BOSSES,
    FINAL_BOSS: FINAL_BOSS,
    ACTIVE_SKILLS: ACTIVE_SKILLS,
    PASSIVE_SKILLS: PASSIVE_SKILLS,
    ACTIVE_SKILL_MAP: ACTIVE_SKILL_MAP,
    PASSIVE_SKILL_MAP: PASSIVE_SKILL_MAP,
    OVERFLOW_UPGRADES: OVERFLOW_UPGRADES,
    getExpToNextLevel: getExpToNextLevel,
    getCumulativeExp: getCumulativeExp
  };
})(window);
