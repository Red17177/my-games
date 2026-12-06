/* ==========================================================================
   《奶蛙的试炼》核心数值与时间轴配置 (js/config.js)
   严禁使用 ES Module，所有配置统一挂载于 window.NaiwaConfig
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     【经验曲线与 10 分钟成长节奏数学设计说明（严禁硬性等级锁）】
     1. 全构筑满配等级：
        - 6 个主动技能 × 5 级 = 30 级（开局自带「旋转飞剑 Lv.1」，剩余 29 次升级）
        - 6 个被动技能 × 5 级 = 30 级
        - 满配共需 59 次升级 → Lv.60 达成全满配。

     2. 10 分钟总经验产出估算：
        - 经验球基础面额：绿球 = 4、蓝球 = 15、紫球 = 45、Boss 巨型金核 = 160。
        - 小兵击杀（0~10 分钟总计约 2,100~2,300 只，掉落品质随波次由绿→蓝→紫递进）：
          理论总掉落 ≈ 48,300 EXP；高草丛割草掉落（约 400 丛，36% 掉经验球）≈ 1,100 EXP。
        - 按常规走位 82% 拾取率计算：小兵 + 割草实际入账 ≈ 40,500 EXP。
        - 常规玩家在 10:00 前击杀 7~9 只生肖 Boss（每只约 420~850 EXP）≈ 5,200 EXP，
          偶遇击杀 1 只和平彩蛋 Boss ≈ 1,400 EXP。
        - 【常规玩家 10:00 总经验】≈ 36,000 ~ 56,000 EXP。
        - 【积极追杀彩蛋 + 叠「贪婪学识」经验被动玩家 10:00 总经验】≈ 85,000 ~ 140,000 EXP。

     3. 分段非线性经验曲线 getExpToNextLevel(level)：
        - 1~12 级（开局爽快段）：14 → 325/级，累计 1,876 EXP，前 2 分钟每 10~18 秒升一级。
        - 13~29 级（中期爬坡段）：377 → 1,740/级，到 30 级累计 18,748 EXP。
        - 30 级以上（后期陡增段）：1,955 起按 k^1.85 明显陡增：
          * 32 级累计 ≈ 22,905 EXP   * 35 级累计 ≈ 31,271 EXP
          * 37 级累计 ≈ 38,569 EXP   * 39 级累计 ≈ 47,469 EXP
          * 41 级累计 ≈ 58,156 EXP   * 42 级累计 ≈ 64,225 EXP
          * 45 级累计 ≈ 85,588 EXP   * 48 级累计 ≈ 112,120 EXP
          * 50 级累计 ≈ 132,946 EXP  * 60 级累计 ≈ 272,000+ EXP
        - 最终落点：
          * 普通玩家 10:00 自然落在 **34 ~ 41 级**（完美落入 32~42 级目标区间，成型 2~3 个满级核心技能）；
          * 彩蛋猎人 + 经验被动流可冲上 **45 ~ 51+ 级**；全程无任何硬性等级封顶。
     ------------------------------------------------------------------------ */

  function getExpToNextLevel(level) {
    var lv = Math.max(1, Math.floor(level));
    if (lv <= 12) {
      var n = lv - 1;
      return Math.round(14 + n * 15 + Math.pow(n, 1.5) * 4);
    }
    if (lv <= 29) {
      var d = lv - 12;
      return Math.round(325 + d * 48 + Math.pow(d, 1.75) * 4.2);
    }
    var k = lv - 29;
    return Math.round(1740 + k * 195 + Math.pow(k, 1.85) * 20);
  }

  function getCumulativeExp(targetLevel) {
    var total = 0;
    for (var lv = 1; lv < targetLevel; lv++) {
      total += getExpToNextLevel(lv);
    }
    return total;
  }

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
    grassDropRates: {
      // 割除高草丛后独立判定掉落（总计约 42% 产生物品）
      expOrbChance: 0.36,    // 绿/蓝经验球（随时间提升蓝球权重）
      heartChance: 0.032,    // 红心回复（+24 HP）
      magnetChance: 0.012,   // 全图吸铁石
      bombChance: 0.008      // 清屏炸弹（对小兵秒杀，对 Boss 造成重创）
    }
  };

  var PLAYER = {
    maxHp: 100,
    moveSpeed: 215,
    radius: 15,
    pickupRadius: 82,
    invulnDuration: 0.65,
    hpRegenBase: 0.2,
    startingSkill: 'orbit_blade',
    maxActiveSkills: 6,
    maxPassiveSkills: 6,
    initialRerolls: 2
  };

  var EXP = {
    orbs: {
      green:  { value: 4,   radius: 6.5, color: '#4ade80', glow: '#86efac' },
      blue:   { value: 15,  radius: 7.5, color: '#38bdf8', glow: '#bae6fd' },
      purple: { value: 45,  radius: 9.0, color: '#c084fc', glow: '#e9d5ff' },
      gold:   { value: 160, radius: 11.5, color: '#ffd447', glow: '#fff3b0' }
    },
    getExpToNextLevel: getExpToNextLevel,
    getCumulativeExp: getCumulativeExp
  };

  var PICKUPS = {
    heart:  { healFlat: 24, healPct: 0.14, radius: 11 },
    magnet: { radius: 12 },
    bomb:   { radius: 13, bossDamage: 480 }
  };

  /* ------------------------------------------------------------------------
     普通割草小兵原型（呼应概念图中的蚂蚁、绿史莱姆、苍蝇、甲虫、螳螂）
     ------------------------------------------------------------------------ */
  var MINION_TYPES = {
    slime: {
      id: 'slime',
      name: '草地史莱姆',
      radius: 13,
      hp: 20,
      speed: 74,
      damage: 7,
      expTier: 'green',
      weight: 1.0
    },
    ant: {
      id: 'ant',
      name: '黑工蚁',
      radius: 11,
      hp: 15,
      speed: 106,
      damage: 6,
      expTier: 'green',
      weight: 0.8
    },
    fly: {
      id: 'fly',
      name: '嗡嗡小蝇',
      radius: 10,
      hp: 18,
      speed: 132,
      damage: 8,
      expTier: 'blue',
      weight: 0.6
    },
    beetle: {
      id: 'beetle',
      name: '铁壳甲虫',
      radius: 16,
      hp: 58,
      speed: 82,
      damage: 12,
      expTier: 'blue',
      weight: 1.8
    },
    mantis: {
      id: 'mantis',
      name: '疾风螳螂',
      radius: 15,
      hp: 76,
      speed: 128,
      damage: 15,
      expTier: 'purple',
      weight: 1.4
    }
  };

  /* ------------------------------------------------------------------------
     10 分钟刷怪波次时间轴（每分钟平滑提升刷怪密度、数值与经验球品质）
     ------------------------------------------------------------------------ */
  var WAVES = [
    {
      minute: 0, startSec: 0, label: '00:00 草地热身 · 01:00 奶牛降临',
      spawnInterval: 0.90, batchMin: 1, batchMax: 2, maxMobs: 36,
      hpMult: 1.0, dmgMult: 1.0, spdMult: 1.0,
      pool: ['slime', 'ant'],
      orbWeights: { green: 0.96, blue: 0.04, purple: 0 }
    },
    {
      minute: 1, startSec: 60, label: '01:00 奶牛压境 · 虫群躁动',
      spawnInterval: 0.62, batchMin: 1, batchMax: 2, maxMobs: 52,
      hpMult: 1.25, dmgMult: 1.08, spdMult: 1.02,
      pool: ['slime', 'ant', 'fly'],
      orbWeights: { green: 0.85, blue: 0.15, purple: 0 }
    },
    {
      minute: 2, startSec: 120, label: '02:00 奶蛇吐毒 · 飞蝇来袭',
      spawnInterval: 0.46, batchMin: 1, batchMax: 3, maxMobs: 68,
      hpMult: 1.55, dmgMult: 1.18, spdMult: 1.05,
      pool: ['slime', 'ant', 'fly', 'beetle'],
      orbWeights: { green: 0.65, blue: 0.35, purple: 0 }
    },
    {
      minute: 3, startSec: 180, label: '03:00 奶虎扑猎 · 甲虫成群',
      spawnInterval: 0.37, batchMin: 2, batchMax: 3, maxMobs: 82,
      hpMult: 1.95, dmgMult: 1.30, spdMult: 1.08,
      pool: ['ant', 'fly', 'beetle', 'slime'],
      orbWeights: { green: 0.45, blue: 0.50, purple: 0.05 }
    },
    {
      minute: 4, startSec: 240, label: '04:00 奶兔连跳 · 丛林狂潮',
      spawnInterval: 0.31, batchMin: 2, batchMax: 4, maxMobs: 96,
      hpMult: 2.45, dmgMult: 1.42, spdMult: 1.11,
      pool: ['fly', 'beetle', 'ant', 'mantis'],
      orbWeights: { green: 0.30, blue: 0.58, purple: 0.12 }
    },
    {
      minute: 5, startSec: 300, label: '05:00 猴狗双临 · 半程激战',
      spawnInterval: 0.26, batchMin: 2, batchMax: 4, maxMobs: 112,
      hpMult: 3.10, dmgMult: 1.56, spdMult: 1.14,
      pool: ['beetle', 'fly', 'mantis', 'slime'],
      orbWeights: { green: 0.20, blue: 0.60, purple: 0.20 }
    },
    {
      minute: 6, startSec: 360, label: '06:00 鸡羊并进 · 兽潮翻涌',
      spawnInterval: 0.23, batchMin: 2, batchMax: 5, maxMobs: 126,
      hpMult: 3.85, dmgMult: 1.72, spdMult: 1.17,
      pool: ['beetle', 'mantis', 'fly'],
      orbWeights: { green: 0.15, blue: 0.55, purple: 0.30 }
    },
    {
      minute: 7, startSec: 420, label: '07:00 鼠猪夹击 · 绝境求生',
      spawnInterval: 0.20, batchMin: 3, batchMax: 5, maxMobs: 140,
      hpMult: 4.70, dmgMult: 1.90, spdMult: 1.20,
      pool: ['beetle', 'mantis', 'ant', 'fly'],
      orbWeights: { green: 0.10, blue: 0.50, purple: 0.40 }
    },
    {
      minute: 8, startSec: 480, label: '08:00 烈马奔腾 · 疯狂收割',
      spawnInterval: 0.18, batchMin: 3, batchMax: 6, maxMobs: 155,
      hpMult: 5.70, dmgMult: 2.08, spdMult: 1.23,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.05, blue: 0.45, purple: 0.50 }
    },
    {
      minute: 9, startSec: 540, label: '09:00 奶龙降世 · 决战前夕',
      spawnInterval: 0.16, batchMin: 3, batchMax: 6, maxMobs: 168,
      hpMult: 6.90, dmgMult: 2.28, spdMult: 1.26,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.0, blue: 0.35, purple: 0.65 }
    },
    {
      minute: 10, startSec: 600, label: '10:00 终极试炼 · 大笑奶蛙降临！',
      spawnInterval: 0.42, batchMin: 2, batchMax: 4, maxMobs: 110,
      hpMult: 7.40, dmgMult: 2.35, spdMult: 1.26,
      pool: ['slime', 'mantis', 'beetle'],
      orbWeights: { green: 0.0, blue: 0.25, purple: 0.75 }
    }
  ];

  /* ------------------------------------------------------------------------
     十二生肖奶黄 Boss 完整时间轴（全部 neverDespawn: true，绝不自行消失）
     01:00 奶牛 | 02:00 奶蛇 | 03:00 奶虎 | 04:00 奶兔
     05:00 奶猴+奶狗 | 06:00 奶鸡+奶羊 | 07:00 奶鼠+奶猪
     08:00 奶马 | 09:00 奶龙
     ------------------------------------------------------------------------ */
  var ZODIAC_BOSSES = [
    {
      id: 'cow',
      name: '阶段Boss·奶牛',
      shortName: '奶牛',
      spawnTime: 60,
      neverDespawn: true,
      radius: 34,
      hp: 780,
      speed: 98,
      damage: 16,
      attackType: 'charge',
      attackCooldown: 4.4,
      chargeSpeed: 340,
      chargeWindup: 0.85,
      chargeDuration: 0.75,
      rewardGoldOrbs: 1,
      rewardPurpleOrbs: 4,
      alertSub: '蓄力蛮牛冲锋，注意躲避红色冲撞路径！'
    },
    {
      id: 'snake',
      name: '阶段Boss·奶蛇',
      shortName: '奶蛇',
      spawnTime: 120,
      neverDespawn: true,
      radius: 30,
      hp: 1150,
      speed: 114,
      damage: 17,
      attackType: 'venom_spray',
      attackCooldown: 3.6,
      projectileCount: 5,
      projectileSpeed: 245,
      acidPoolDuration: 5.0,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 4,
      alertSub: '喷吐腐蚀毒雾并在地面留下酸液毒潭！'
    },
    {
      id: 'tiger',
      name: '阶段Boss·奶虎',
      shortName: '奶虎',
      spawnTime: 180,
      neverDespawn: true,
      radius: 34,
      hp: 1750,
      speed: 122,
      damage: 21,
      attackType: 'leap_slam',
      attackCooldown: 3.9,
      leapRadius: 96,
      leapWindup: 0.85,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 6,
      alertSub: '额头带王字的奶虎蓄力飞扑，落地引发震荡！'
    },
    {
      id: 'rabbit',
      name: '阶段Boss·奶兔',
      shortName: '奶兔',
      spawnTime: 240,
      neverDespawn: true,
      radius: 29,
      hp: 2200,
      speed: 138,
      damage: 20,
      attackType: 'hop_volley',
      attackCooldown: 3.2,
      projectileCount: 8,
      projectileSpeed: 265,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 7,
      alertSub: '捂着大耳朵高速连跳并散射环形能量弹！'
    },
    {
      id: 'monkey',
      name: '阶段Boss·奶猴',
      shortName: '奶猴',
      spawnTime: 300,
      neverDespawn: true,
      radius: 30,
      hp: 2550,
      speed: 136,
      damage: 22,
      attackType: 'orbit_throw',
      attackCooldown: 2.8,
      projectileCount: 3,
      projectileSpeed: 290,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '挠头奶猴与奶狗双王降临！灵活绕位抛射奶黄弹！'
    },
    {
      id: 'dog',
      name: '阶段Boss·奶狗',
      shortName: '奶狗',
      spawnTime: 300,
      neverDespawn: true,
      radius: 31,
      hp: 2650,
      speed: 142,
      damage: 23,
      attackType: 'charge',
      attackCooldown: 3.5,
      chargeSpeed: 375,
      chargeWindup: 0.72,
      chargeDuration: 0.70,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '垂耳奶狗高速嗅探追猎，持续疾跑冲撞！'
    },
    {
      id: 'rooster',
      name: '阶段Boss·奶鸡',
      shortName: '奶鸡',
      spawnTime: 360,
      neverDespawn: true,
      radius: 31,
      hp: 3250,
      speed: 118,
      damage: 24,
      attackType: 'sonic_fan',
      attackCooldown: 3.4,
      projectileCount: 7,
      projectileSpeed: 275,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 7,
      alertSub: '红冠奶鸡与奶羊联袂登场！高频啼鸣发射扇形声波！'
    },
    {
      id: 'sheep',
      name: '阶段Boss·奶羊',
      shortName: '奶羊',
      spawnTime: 360,
      neverDespawn: true,
      radius: 33,
      hp: 3600,
      speed: 112,
      damage: 25,
      attackType: 'shock_ring',
      attackCooldown: 4.1,
      ringRadius: 155,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 7,
      alertSub: '温顺外表下暗藏震荡奶波，定期释放环形击退波！'
    },
    {
      id: 'rat',
      name: '阶段Boss·奶鼠',
      shortName: '奶鼠',
      spawnTime: 420,
      neverDespawn: true,
      radius: 28,
      hp: 3800,
      speed: 150,
      damage: 25,
      attackType: 'summon_dash',
      attackCooldown: 4.2,
      summonCount: 5,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 8,
      alertSub: '大耳奶鼠与侧躺奶猪双双现身！极速穿梭并召唤虫潮！'
    },
    {
      id: 'pig',
      name: '阶段Boss·奶猪',
      shortName: '奶猪',
      spawnTime: 420,
      neverDespawn: true,
      radius: 38,
      hp: 4900,
      speed: 108,
      damage: 29,
      attackType: 'roll_crush',
      attackCooldown: 3.8,
      chargeSpeed: 345,
      chargeWindup: 0.78,
      chargeDuration: 0.95,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 8,
      alertSub: '圆滚滚的奶猪翻滚碾压一切，血厚防高！'
    },
    {
      id: 'horse',
      name: '阶段Boss·奶马',
      shortName: '奶马',
      spawnTime: 480,
      neverDespawn: true,
      radius: 36,
      hp: 6200,
      speed: 152,
      damage: 31,
      attackType: 'triple_charge',
      attackCooldown: 4.2,
      chargeSpeed: 420,
      chargeWindup: 0.65,
      chargeDuration: 0.62,
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 10,
      alertSub: '奶马疾驰踏火而来，触发迅猛多段冲锋！'
    },
    {
      id: 'dragon',
      name: '阶段Boss·奶龙',
      shortName: '奶龙',
      spawnTime: 540,
      neverDespawn: true,
      radius: 42,
      hp: 8600,
      speed: 132,
      damage: 35,
      attackType: 'dragon_breath',
      attackCooldown: 3.4,
      projectileCount: 12,
      projectileSpeed: 290,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 12,
      alertSub: '十二生肖最终压轴「奶龙」降世！10:00 大笑奶蛙即将苏醒！'
    }
  ];

  /* ------------------------------------------------------------------------
     5 位奶家族谱和平彩蛋 Boss（不主动攻击，游荡/受惊逃跑，屏幕边缘金色标记）
     追捕击败后掉落丰厚经验球 + 永久专属神装 Relic！
     ------------------------------------------------------------------------ */
  var EASTER_BOSSES = [
    {
      id: 'dounai',
      name: '彩蛋·豆奶',
      shortName: '豆奶',
      spawnTime: 100, // 01:40
      radius: 26,
      hp: 620,
      wanderSpeed: 72,
      fleeSpeed: 178,
      fleeDetectRadius: 270,
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 8,
      alertSub: '混血品种「豆奶」正在草地游荡！跟随金色指示标追捕赢取经验神装！',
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
      name: '彩蛋·奶蛋',
      shortName: '奶蛋',
      spawnTime: 200, // 03:20
      radius: 27,
      hp: 1150,
      wanderSpeed: 68,
      fleeSpeed: 186,
      fleeDetectRadius: 280,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 10,
      alertSub: '圆滚滚的「奶蛋」滚进草地啦！追上它获取无敌护盾神装！',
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
      name: '彩蛋·奶茶',
      shortName: '奶茶',
      spawnTime: 310, // 05:10
      radius: 28,
      hp: 1850,
      wanderSpeed: 76,
      fleeSpeed: 196,
      fleeDetectRadius: 295,
      rewardGoldOrbs: 7,
      rewardPurpleOrbs: 12,
      alertSub: '满杯「奶茶」端着杯子溜达中！追捕成功大幅缩短全技能冷却！',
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
      name: '彩蛋·西格玛奶',
      shortName: '西格玛奶',
      spawnTime: 410, // 06:50
      radius: 31,
      hp: 2900,
      wanderSpeed: 84,
      fleeSpeed: 204,
      fleeDetectRadius: 300,
      rewardGoldOrbs: 9,
      rewardPurpleOrbs: 14,
      alertSub: '方下巴猛男「西格玛奶」现身地图！击破赢取暴力暴击神装！',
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
      name: '彩蛋·奶屎',
      shortName: '奶屎',
      spawnTime: 500, // 08:20
      radius: 29,
      hp: 3800,
      wanderSpeed: 78,
      fleeSpeed: 208,
      fleeDetectRadius: 310,
      rewardGoldOrbs: 11,
      rewardPurpleOrbs: 16,
      alertSub: '传说中的「奶屎」滑稽扭动出没！追捕解锁答辩神装与清场冲击波！',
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
     10:00 终极 Boss：大笑奶蛙（双阶段完整参数）
     ------------------------------------------------------------------------ */
  var FINAL_BOSS = {
    id: 'naiwa',
    name: '终极 Boss：大笑奶蛙',
    spawnTime: 600, // 10:00
    radius: 62,
    hp: 34000,
    phase2Threshold: 0.5, // 半血以下进入【狂暴大笑】二阶段
    phase1: {
      badge: '一阶段 · 普通大笑',
      speed: 112,
      contactDamage: 34,
      laughWaveCooldown: 4.4,     // 捂肚震荡声波环
      laughWaveSpeed: 260,
      laughWaveMaxRadius: 720,
      laughWaveDamage: 24,
      acidRainCooldown: 5.8,      // 红圈预警酸液落地
      acidRainCount: 5,
      acidRadius: 58,
      acidWindup: 1.05,
      acidPoolDuration: 5.5,
      acidDamage: 22,
      jumpSlamCooldown: 7.4,      // 跳压红圈预警
      jumpSlamRadius: 118,
      jumpWindup: 1.0,
      jumpDamage: 34,
      summonCooldown: 9.5,
      summonCount: 6
    },
    phase2: {
      badge: '二阶段 · 狂暴大笑',
      speed: 148,
      contactDamage: 42,
      laughWaveCooldown: 2.7,     // 全屏极致高频多环声波
      laughWaveBurstCount: 2,
      laughWaveSpeed: 330,
      laughWaveMaxRadius: 960,
      laughWaveDamage: 30,
      acidRainCooldown: 3.9,      // 密集酸液雨
      acidRainCount: 9,
      acidRadius: 64,
      acidWindup: 0.85,
      acidPoolDuration: 6.0,
      acidDamage: 26,
      jumpSlamCooldown: 5.2,      // 双脚蹬地狂暴扑压
      jumpSlamRadius: 138,
      jumpWindup: 0.82,
      jumpDamage: 40,
      summonCooldown: 6.2,        // 疯狂召唤小兵
      summonCount: 10
    }
  };

  /* ------------------------------------------------------------------------
     6 种主动自动攻击技能（1~5 级完整数值表）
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
        { count: 2, damage: 22, radius: 74,  rotSpeed: 3.2, bladeSize: 22, desc: '召唤 2 把青光飞剑环绕火柴人，自动劈砍近身敌人与高草丛。' },
        { count: 3, damage: 30, radius: 82,  rotSpeed: 3.6, bladeSize: 24, desc: '飞剑增至 3 把，转速与伤害提升，环绕半径扩大。' },
        { count: 4, damage: 40, radius: 90,  rotSpeed: 4.1, bladeSize: 26, desc: '飞剑增至 4 把，形成绵密护身剑阵，轻松切碎虫群。' },
        { count: 5, damage: 54, radius: 98,  rotSpeed: 4.6, bladeSize: 28, desc: '飞剑增至 5 把，伤害大幅跃升并附带更强击退。' },
        { count: 6, damage: 74, radius: 108, rotSpeed: 5.3, bladeSize: 31, desc: '【满级·万剑归宗】6 把巨型光刃极速狂旋，近战割草无解！' }
      ]
    },
    {
      id: 'homing_dart',
      name: '追踪飞镖',
      icon: '🎯',
      category: 'active',
      kindLabel: '主动 · 锁敌连射',
      color: '#f87171',
      maxLevel: 5,
      levels: [
        { count: 1, damage: 26, cooldown: 1.05, speed: 460, pierce: 1, desc: '自动锁定最近敌人发射绯红追踪飞镖，精准打击彩蛋与 Boss。' },
        { count: 2, damage: 34, cooldown: 0.92, speed: 490, pierce: 1, desc: '齐射 2 枚追踪飞镖，冷却缩短且弹速更快。' },
        { count: 3, damage: 44, cooldown: 0.80, speed: 520, pierce: 2, desc: '齐射 3 枚飞镖，可穿透 2 个目标。' },
        { count: 4, damage: 58, cooldown: 0.70, speed: 560, pierce: 2, desc: '齐射 4 枚高速飞镖，对单体 Boss 火力压制显著提升。' },
        { count: 6, damage: 76, cooldown: 0.58, speed: 610, pierce: 3, desc: '【满级·猩红蜂群】每次齐射 6 枚 3 穿透追踪镖，Boss 融化器！' }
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
        { radius: 88,  damage: 11, tick: 0.42, knockback: 18, desc: '脚下燃起烈焰火环，持续灼烧踏入范围的敌人与高草丛。' },
        { radius: 108, damage: 17, tick: 0.38, knockback: 24, desc: '火环半径扩大至 108，灼烧频率与伤害提升。' },
        { radius: 128, damage: 24, tick: 0.34, knockback: 30, desc: '烈焰更加炽热，对贴脸小兵产生持续击退压制。' },
        { radius: 150, damage: 34, tick: 0.30, knockback: 38, desc: '超大范围炼狱火场，走过之处草木皆焚。' },
        { radius: 176, damage: 48, tick: 0.25, knockback: 46, desc: '【满级·焚天烈域】每 0.25 秒高频爆燃，构筑绝对禁区！' }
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
        { count: 1, damage: 18, radius: 90,  duration: 2.6, cooldown: 4.2, slow: 0.30, desc: '在敌群中心唤起暴风雪漩涡，持续造成伤害并减速 30%。' },
        { count: 2, damage: 24, radius: 102, duration: 2.9, cooldown: 3.8, slow: 0.36, desc: '同时召唤 2 个暴风雪，控场覆盖面积翻倍。' },
        { count: 2, damage: 34, radius: 116, duration: 3.2, cooldown: 3.4, slow: 0.42, desc: '暴风雪范围与冰冻减速增至 42%，显著延缓生肖追击。' },
        { count: 3, damage: 46, radius: 126, duration: 3.5, cooldown: 3.0, slow: 0.48, desc: '召唤 3 道极寒风暴，群控与清怪效率飙升。' },
        { count: 4, damage: 64, radius: 142, duration: 4.0, cooldown: 2.5, slow: 0.55, desc: '【满级·永冬灾厄】4 道巨型冰暴轮番冻结全场，减速高达 55%！' }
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
        { strikes: 2, damage: 52,  aoeRadius: 56, cooldown: 2.5, desc: '随机锁定视野内敌人降下 2 道天雷，造成高额范围雷击。' },
        { strikes: 3, damage: 72,  aoeRadius: 64, cooldown: 2.2, desc: '落雷增至 3 道，优先劈击高威胁 Boss 目标。' },
        { strikes: 4, damage: 98,  aoeRadius: 72, cooldown: 1.9, desc: '4 道强雷轰鸣而下，雷爆范围进一步扩张。' },
        { strikes: 5, damage: 132, aoeRadius: 80, cooldown: 1.65, desc: '5 道雷霆连环天罚，爆发伤害极为惊人。' },
        { strikes: 7, damage: 178, aoeRadius: 92, cooldown: 1.35, desc: '【满级·九霄神雷】7 道雷柱洗地轰炸，对 Boss 杀伤力拉满！' }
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
        { count: 1, damage: 34, cooldown: 2.1, speed: 390, size: 20, maxDist: 280, desc: '向最近敌人掷出穿透回旋战斧，飞出折返双段割草并切碎沿途高草。' },
        { count: 2, damage: 46, cooldown: 1.9, speed: 410, size: 22, maxDist: 310, desc: '双斧齐飞，射程更远，穿透路径更宽。' },
        { count: 3, damage: 60, cooldown: 1.7, speed: 430, size: 25, maxDist: 340, desc: '扇形掷出 3 把大型战斧，来回清扫整片虫潮。' },
        { count: 4, damage: 78, cooldown: 1.5, speed: 455, size: 28, maxDist: 370, desc: '4 把战斧高速回旋，双段总伤炸裂。' },
        { count: 5, damage: 104, cooldown: 1.25, speed: 485, size: 32, maxDist: 410, desc: '【满级·收割风暴】5 把巨斧往返绞杀，全屏割草利器！' }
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
        { maxHpAdd: 25,  regenAdd: 0.8,  instantHeal: 25, desc: '最大生命 +25，每秒自然回血 +0.8，并立刻恢复 25 点生命。' },
        { maxHpAdd: 55,  regenAdd: 1.7,  instantHeal: 30, desc: '累计最大生命 +55，每秒回血 +1.7，立刻恢复 30 点生命。' },
        { maxHpAdd: 90,  regenAdd: 2.8,  instantHeal: 38, desc: '累计最大生命 +90，每秒回血 +2.8，立刻恢复 38 点生命。' },
        { maxHpAdd: 130, regenAdd: 4.2,  instantHeal: 48, desc: '累计最大生命 +130，每秒回血 +4.2，立刻恢复 48 点生命。' },
        { maxHpAdd: 180, regenAdd: 6.0,  instantHeal: 70, desc: '【满级·不屈之躯】累计生命 +180，每秒回血 +6.0，硬扛奶蛙声波！' }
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
        { speedMult: 0.10, desc: '移动速度 +10%，走位躲避奶牛冲锋更从容。' },
        { speedMult: 0.20, desc: '累计移动速度 +20%，追捕和平彩蛋 Boss 更容易。' },
        { speedMult: 0.30, desc: '累计移动速度 +30%，轻松风筝生肖 Boss 群。' },
        { speedMult: 0.40, desc: '累计移动速度 +40%，红圈酸液与跳压随便扭开。' },
        { speedMult: 0.52, desc: '【满级·风行火柴人】累计移动速度 +52%，全图游龙！' }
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
        { damageMult: 0.85, desc: '【满级·暴力美学】累计所有技能伤害 +85%！' }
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
        { cooldownReduce: 0.08, desc: '所有主动技能冷却 -8%（旋转飞剑转速同步提升）。' },
        { cooldownReduce: 0.16, desc: '累计技能冷却 -16%，弹幕密度明显上升。' },
        { cooldownReduce: 0.24, desc: '累计技能冷却 -24%，落雷与暴风雪接连不断。' },
        { cooldownReduce: 0.32, desc: '累计技能冷却 -32%，技能几乎无缝衔接。' },
        { cooldownReduce: 0.40, desc: '【满级·时间加速】累计技能冷却 -40%，火力倾泻不止！' }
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
        { pickupMult: 0.75, desc: '累计吸附范围 +75%，走位不再漏吃经验。' },
        { pickupMult: 1.20, desc: '累计吸附范围 +120%，远距离自动吸球。' },
        { pickupMult: 1.75, desc: '累计吸附范围 +175%，半屏经验尽收囊中。' },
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
        { expMult: 0.10, desc: '所有途径获取的经验值 +10%，提前解锁成型构筑。' },
        { expMult: 0.20, desc: '累计经验值获取 +20%，中后期升级节奏显著加快。' },
        { expMult: 0.30, desc: '累计经验值获取 +30%，配合彩蛋猎杀冲击高等级。' },
        { expMult: 0.42, desc: '累计经验值获取 +42%，向 45+ 级发起冲锋。' },
        { expMult: 0.55, desc: '【满级·博学大师】累计经验值获取 +55%，冲破 50 级大关的核心利器！' }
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
      desc: '立即回复 40% 最大生命，并永久增加 +12 最大生命。',
      effect: { healPct: 0.40, maxHpAdd: 12 }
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
    TRIAL_DURATION: 600, // 10 分钟 = 600 秒
    WORLD: WORLD,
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
