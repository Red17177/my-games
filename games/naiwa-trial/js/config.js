/* ==========================================================================
   《奶蛙的试炼》核心数值与时间轴配置 (js/config.js)
   定位：偏硬核、有挑战性、强调走位拉扯与构筑规划的生存试炼
   严禁使用 ES Module，所有配置统一挂载于 window.NaiwaConfig
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     【硬核非线性经验曲线设计说明（严禁硬性等级锁）】
     1. 全构筑理论满配：6 主动 × 5 级 + 6 被动 × 5 级 = 59 次升级（Lv.60）。
        在偏硬核定位下，10 分钟常规局不再允许“闭眼全满配”，玩家必须在有限等级内
        精打细算核心输出、控场与保命构筑。

     2. 三段式真正非线性成长 getExpToNextLevel(level)：
        - 【前段 Lv.1 ~ Lv.8（高起步防连弹窗）】：
          Lv.1→2 门槛由 14 大幅提升至 75，前 1 分钟稳定控制在 2~3 次升级，
          彻底杜绝开局几秒疯狂连升弹窗；Lv.1 升至 Lv.8 累计 1,682 EXP。
        - 【中段 Lv.8 ~ Lv.22（流畅构筑成型段）】：
          Lv.8→9 为 492 起平滑过渡至 Lv.21→22 的 1,958，累计至 Lv.22 约 18,208 EXP，
          对应 02:00 ~ 05:30 蓝/紫球与前期生肖阶段，升级节奏紧实流畅。
        - 【后段 Lv.22+（陡峭多项式 + 指数复合曲线）】：
          22 级起叠加强项 k^2.15 与指数项 1.135^k，升级所需经验急剧拉升：
          * Lv.22→23 = 2,293    * Lv.25→26 = 3,968    * Lv.29→30 = 8,036
          * Lv.32→33 ≈ 12,620   * Lv.35→36 ≈ 18,750
          * Lv.25 累计 ≈ 26,520 * Lv.28 累计 ≈ 40,991 * Lv.30 累计 ≈ 55,836
          * Lv.33 累计 ≈ 88,800 * Lv.35 累计 ≈ 119,790
        - 最终落点：
          * 常规玩家 10:00 自然落在 **Lv.27 ~ Lv.31**（必须精细规划 2~3 核心构筑）；
          * 高风险猎杀中立彩蛋 Boss + 叠「贪婪学识」玩家可冲至 **Lv.33 ~ Lv.37+**。
     ------------------------------------------------------------------------ */

  function getExpToNextLevel(level) {
    var lv = Math.max(1, Math.floor(level));
    // 1~8 级：显著提高前期基础门槛，彻底避免开局几秒连续弹窗
    if (lv <= 8) {
      var n = lv - 1;
      return Math.round(75 + n * 38 + Math.pow(n, 1.45) * 9);
    }
    // 9~21 级（8→22 级区间）：中期平滑爬坡，构筑成型流畅
    if (lv <= 21) {
      var d = lv - 8;
      return Math.round(492 + d * 78 + Math.pow(d, 1.55) * 8.5);
    }
    // 22 级以后：陡峭多项式 + 指数复合曲线，倒逼中后期精打细算构筑
    var k = lv - 21;
    return Math.round(
      1958 +
      k * 280 +
      Math.pow(k, 2.15) * 42 +
      (Math.pow(1.135, k) - 1) * 95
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
     终极 Boss 专属领地配置：「大笑奶蛙领地」
     - 位于 6000×6000 地图远离中心出生点 (3000, 3000) 的东北深处象限
     - 直线距离出生点约 2,758px，四周距地图边缘留足安全缓冲，便于走位决战
     - 玩家可选择 10:00 自然迎战，也可在任意时刻孤身闯入领地提前唤醒终极 Boss！
     ------------------------------------------------------------------------ */
  var FINAL_BOSS_TERRITORY = {
    id: 'naiwa_sanctum',
    name: '大笑奶蛙领地',
    subtitle: '终极禁区 · 擅闯者将提前唤醒大笑奶蛙',
    quadrant: 'NE',            // 东北深处固定象限
    x: 4950,                   // 领地中心 X（6000×6000 地图）
    y: 1050,                   // 领地中心 Y
    radius: 560,               // 领地主体疆域半径
    triggerRadius: 520,        // 玩家踏入此半径即刻触发提前迎战
    warningRadius: 760,        // 外围压迫预警半径（接近禁区时触发危险提示）
    clearObstacleRadius: 620,  // 领地内部清理障碍物半径，保证纯净拉扯战场
    bossSpawnOffsetX: 0,       // 奶蛙在领地内的苏醒偏移 X
    bossSpawnOffsetY: -60,     // 奶蛙在领地内的苏醒偏移 Y
    themeColor: '#facc15',     // 禁区主色（狂笑奶黄）
    dangerColor: '#ef4444'     // 禁区警戒边界色
  };

  var WORLD = {
    width: 6000,
    height: 6000,
    tileSize: 120,
    treeCount: 150,
    rockCount: 95,
    grassCount: 620,
    grassRespawnInterval: 2.8,
    maxGrass: 660,
    safeSpawnRadius: 280,
    bossTerritory: FINAL_BOSS_TERRITORY,
    grassDropRates: {
      // 硬核化微调：减少免费割草经验与免费回血/炸弹，强化资源稀缺感
      expOrbChance: 0.30,    // 绿/蓝经验球
      heartChance: 0.020,    // 红心回复
      magnetChance: 0.010,   // 全图吸铁石
      bombChance: 0.005      // 清屏炸弹（对小兵秒杀，对 Boss 仅造成有限伤害）
    }
  };

  var PLAYER = {
    maxHp: 100,
    moveSpeed: 215,
    radius: 15,
    pickupRadius: 76,
    invulnDuration: 0.52,
    hpRegenBase: 0.1,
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
    heart:  { healFlat: 20, healPct: 0.12, radius: 11 },
    magnet: { radius: 12 },
    bomb:   { radius: 13, bossDamage: 420 }
  };

  /* ------------------------------------------------------------------------
     【一阶梯队】普通割草小兵原型（蚂蚁、绿史莱姆、苍蝇、甲虫、螳螂）
     整体数值适度收紧，确保站桩失误会被迅速消耗，同时严格处于最低战力梯队
     ------------------------------------------------------------------------ */
  var MINION_TYPES = {
    slime: {
      id: 'slime',
      name: '草地史莱姆',
      radius: 13,
      hp: 25,
      speed: 82,
      damage: 9,
      expTier: 'green',
      weight: 1.0
    },
    ant: {
      id: 'ant',
      name: '黑工蚁',
      radius: 11,
      hp: 19,
      speed: 116,
      damage: 8,
      expTier: 'green',
      weight: 0.8
    },
    fly: {
      id: 'fly',
      name: '嗡嗡小蝇',
      radius: 10,
      hp: 23,
      speed: 144,
      damage: 10,
      expTier: 'blue',
      weight: 0.6
    },
    beetle: {
      id: 'beetle',
      name: '铁壳甲虫',
      radius: 16,
      hp: 72,
      speed: 90,
      damage: 15,
      expTier: 'blue',
      weight: 1.8
    },
    mantis: {
      id: 'mantis',
      name: '疾风螳螂',
      radius: 15,
      hp: 94,
      speed: 140,
      damage: 19,
      expTier: 'purple',
      weight: 1.4
    }
  };

  /* ------------------------------------------------------------------------
     10 分钟硬核刷怪波次时间轴（每分钟压迫感递增）
     ------------------------------------------------------------------------ */
  var WAVES = [
    {
      minute: 0, startSec: 0, label: '00:00 草地热身 · 01:00 奶牛降临',
      spawnInterval: 0.85, batchMin: 1, batchMax: 2, maxMobs: 38,
      hpMult: 1.0, dmgMult: 1.0, spdMult: 1.0,
      pool: ['slime', 'ant'],
      orbWeights: { green: 0.96, blue: 0.04, purple: 0 }
    },
    {
      minute: 1, startSec: 60, label: '01:00 奶牛压境 · 虫群躁动',
      spawnInterval: 0.58, batchMin: 1, batchMax: 2, maxMobs: 56,
      hpMult: 1.30, dmgMult: 1.12, spdMult: 1.04,
      pool: ['slime', 'ant', 'fly'],
      orbWeights: { green: 0.85, blue: 0.15, purple: 0 }
    },
    {
      minute: 2, startSec: 120, label: '02:00 奶蛇吐毒 · 飞蝇来袭',
      spawnInterval: 0.44, batchMin: 1, batchMax: 3, maxMobs: 72,
      hpMult: 1.65, dmgMult: 1.24, spdMult: 1.08,
      pool: ['slime', 'ant', 'fly', 'beetle'],
      orbWeights: { green: 0.65, blue: 0.35, purple: 0 }
    },
    {
      minute: 3, startSec: 180, label: '03:00 奶虎扑猎 · 甲虫成群',
      spawnInterval: 0.35, batchMin: 2, batchMax: 3, maxMobs: 88,
      hpMult: 2.10, dmgMult: 1.38, spdMult: 1.11,
      pool: ['ant', 'fly', 'beetle', 'slime'],
      orbWeights: { green: 0.45, blue: 0.50, purple: 0.05 }
    },
    {
      minute: 4, startSec: 240, label: '04:00 奶兔连跳 · 丛林狂潮',
      spawnInterval: 0.29, batchMin: 2, batchMax: 4, maxMobs: 102,
      hpMult: 2.65, dmgMult: 1.52, spdMult: 1.14,
      pool: ['fly', 'beetle', 'ant', 'mantis'],
      orbWeights: { green: 0.30, blue: 0.58, purple: 0.12 }
    },
    {
      minute: 5, startSec: 300, label: '05:00 猴狗双临 · 半程激战',
      spawnInterval: 0.25, batchMin: 2, batchMax: 4, maxMobs: 118,
      hpMult: 3.35, dmgMult: 1.68, spdMult: 1.18,
      pool: ['beetle', 'fly', 'mantis', 'slime'],
      orbWeights: { green: 0.20, blue: 0.60, purple: 0.20 }
    },
    {
      minute: 6, startSec: 360, label: '06:00 鸡羊并进 · 兽潮翻涌',
      spawnInterval: 0.22, batchMin: 2, batchMax: 5, maxMobs: 132,
      hpMult: 4.15, dmgMult: 1.85, spdMult: 1.21,
      pool: ['beetle', 'mantis', 'fly'],
      orbWeights: { green: 0.15, blue: 0.55, purple: 0.30 }
    },
    {
      minute: 7, startSec: 420, label: '07:00 鼠猪夹击 · 绝境求生',
      spawnInterval: 0.19, batchMin: 3, batchMax: 5, maxMobs: 146,
      hpMult: 5.10, dmgMult: 2.04, spdMult: 1.24,
      pool: ['beetle', 'mantis', 'ant', 'fly'],
      orbWeights: { green: 0.10, blue: 0.50, purple: 0.40 }
    },
    {
      minute: 8, startSec: 480, label: '08:00 烈马奔腾 · 疯狂收割',
      spawnInterval: 0.17, batchMin: 3, batchMax: 6, maxMobs: 162,
      hpMult: 6.20, dmgMult: 2.24, spdMult: 1.27,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.05, blue: 0.45, purple: 0.50 }
    },
    {
      minute: 9, startSec: 540, label: '09:00 奶龙降世 · 决战前夕',
      spawnInterval: 0.15, batchMin: 3, batchMax: 6, maxMobs: 176,
      hpMult: 7.50, dmgMult: 2.46, spdMult: 1.30,
      pool: ['mantis', 'beetle', 'fly'],
      orbWeights: { green: 0.0, blue: 0.35, purple: 0.65 }
    },
    {
      minute: 10, startSec: 600, label: '10:00 终极试炼 · 大笑奶蛙降临！',
      spawnInterval: 0.42, batchMin: 2, batchMax: 4, maxMobs: 110,
      hpMult: 8.00, dmgMult: 2.55, spdMult: 1.30,
      pool: ['slime', 'mantis', 'beetle'],
      orbWeights: { green: 0.0, blue: 0.25, purple: 0.75 }
    }
  ];

  /* ------------------------------------------------------------------------
     【二阶梯队】十二生肖奶黄 Boss 完整时间轴（全部 neverDespawn: true）
     血量（1,100 ~ 12,800）、移速（132 ~ 200）、伤害（23 ~ 52）统一上调 30%~50%
     01:00 奶牛 | 02:00 奶蛇 | 03:00 奶虎 | 04:00 奶兔
     05:00 奶猴+奶狗 | 06:00 奶鸡+奶羊 | 07:00 奶鼠+奶猪
     08:00 奶马 | 09:00 奶龙
     ------------------------------------------------------------------------ */
  var ZODIAC_BOSSES = [
    {
      id: 'cow',
      name: '阶段Boss·奶牛',
      shortName: '奶牛',
      tier: 'zodiac',
      spawnTime: 60,
      neverDespawn: true,
      radius: 34,
      hp: 1100,             // 原 780 (+41%)
      speed: 132,           // 原 98 (+35%)
      damage: 23,           // 原 16 (+44%)
      attackType: 'charge',
      attackCooldown: 3.7,
      chargeSpeed: 430,
      chargeWindup: 0.78,
      chargeDuration: 0.75,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 4,
      alertSub: '狂暴蛮牛蓄力冲锋，移速与撞击极痛，务必横向闪避！'
    },
    {
      id: 'snake',
      name: '阶段Boss·奶蛇',
      shortName: '奶蛇',
      tier: 'zodiac',
      spawnTime: 120,
      neverDespawn: true,
      radius: 30,
      hp: 1650,             // 原 1150 (+43%)
      speed: 152,           // 原 114 (+33%)
      damage: 24,           // 原 17 (+41%)
      attackType: 'venom_spray',
      attackCooldown: 3.1,
      projectileCount: 6,
      projectileSpeed: 310,
      acidPoolDuration: 5.5,
      rewardGoldOrbs: 2,
      rewardPurpleOrbs: 5,
      alertSub: '高速喷吐 6 道腐蚀毒弹并封锁走位空间！'
    },
    {
      id: 'tiger',
      name: '阶段Boss·奶虎',
      shortName: '奶虎',
      tier: 'zodiac',
      spawnTime: 180,
      neverDespawn: true,
      radius: 35,
      hp: 2500,             // 原 1750 (+43%)
      speed: 162,           // 原 122 (+33%)
      damage: 30,           // 原 21 (+43%)
      attackType: 'leap_slam',
      attackCooldown: 3.3,
      leapRadius: 112,
      leapWindup: 0.76,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 6,
      alertSub: '额头带王字的凶猛奶虎预判飞扑，落地重创！'
    },
    {
      id: 'rabbit',
      name: '阶段Boss·奶兔',
      shortName: '奶兔',
      tier: 'zodiac',
      spawnTime: 240,
      neverDespawn: true,
      radius: 29,
      hp: 3150,             // 原 2200 (+43%)
      speed: 182,           // 原 138 (+32%)
      damage: 29,           // 原 20 (+45%)
      attackType: 'hop_volley',
      attackCooldown: 2.7,
      projectileCount: 10,
      projectileSpeed: 335,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 7,
      alertSub: '极速弹跳并高频散射 10 向环形能量弹！'
    },
    {
      id: 'monkey',
      name: '阶段Boss·奶猴',
      shortName: '奶猴',
      tier: 'zodiac',
      spawnTime: 300,
      neverDespawn: true,
      radius: 30,
      hp: 3650,             // 原 2550 (+43%)
      speed: 180,           // 原 136 (+32%)
      damage: 31,           // 原 22 (+41%)
      attackType: 'orbit_throw',
      attackCooldown: 2.4,
      projectileCount: 4,
      projectileSpeed: 365,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 7,
      alertSub: '奶猴与奶狗双王压境！高速绕位连抛致命奶黄弹！'
    },
    {
      id: 'dog',
      name: '阶段Boss·奶狗',
      shortName: '奶狗',
      tier: 'zodiac',
      spawnTime: 300,
      neverDespawn: true,
      radius: 31,
      hp: 3800,             // 原 2650 (+43%)
      speed: 188,           // 原 142 (+32%)
      damage: 33,           // 原 23 (+43%)
      attackType: 'charge',
      attackCooldown: 3.0,
      chargeSpeed: 470,
      chargeWindup: 0.66,
      chargeDuration: 0.72,
      rewardGoldOrbs: 3,
      rewardPurpleOrbs: 7,
      alertSub: '垂耳奶狗疯狂追猎，高速冲撞紧逼走位！'
    },
    {
      id: 'rooster',
      name: '阶段Boss·奶鸡',
      shortName: '奶鸡',
      tier: 'zodiac',
      spawnTime: 360,
      neverDespawn: true,
      radius: 31,
      hp: 4650,             // 原 3250 (+43%)
      speed: 158,           // 原 118 (+34%)
      damage: 35,           // 原 24 (+46%)
      attackType: 'sonic_fan',
      attackCooldown: 2.8,
      projectileCount: 9,
      projectileSpeed: 350,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 7,
      alertSub: '红冠奶鸡与奶羊联袂强攻！宽幅 9 道声波弹幕封路！'
    },
    {
      id: 'sheep',
      name: '阶段Boss·奶羊',
      shortName: '奶羊',
      tier: 'zodiac',
      spawnTime: 360,
      neverDespawn: true,
      radius: 33,
      hp: 5150,             // 原 3600 (+43%)
      speed: 150,           // 原 112 (+34%)
      damage: 36,           // 原 25 (+44%)
      attackType: 'shock_ring',
      attackCooldown: 3.4,
      ringRadius: 185,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 7,
      alertSub: '厚重奶羊释放大范围高频震荡奶波，近身极具威胁！'
    },
    {
      id: 'rat',
      name: '阶段Boss·奶鼠',
      shortName: '奶鼠',
      tier: 'zodiac',
      spawnTime: 420,
      neverDespawn: true,
      radius: 28,
      hp: 5450,             // 原 3800 (+43%)
      speed: 198,           // 原 150 (+32%)
      damage: 36,           // 原 25 (+44%)
      attackType: 'summon_dash',
      attackCooldown: 3.5,
      summonCount: 6,
      rewardGoldOrbs: 4,
      rewardPurpleOrbs: 8,
      alertSub: '大耳奶鼠与奶猪双王夹击！极速突袭并持续召唤虫群！'
    },
    {
      id: 'pig',
      name: '阶段Boss·奶猪',
      shortName: '奶猪',
      tier: 'zodiac',
      spawnTime: 420,
      neverDespawn: true,
      radius: 38,
      hp: 7100,             // 原 4900 (+45%)
      speed: 146,           // 原 108 (+35%)
      damage: 42,           // 原 29 (+45%)
      attackType: 'roll_crush',
      attackCooldown: 3.2,
      chargeSpeed: 440,
      chargeWindup: 0.72,
      chargeDuration: 0.95,
      rewardGoldOrbs: 5,
      rewardPurpleOrbs: 9,
      alertSub: '重装奶猪高伤翻滚碾压，血厚防高不容硬吃！'
    },
    {
      id: 'horse',
      name: '阶段Boss·奶马',
      shortName: '奶马',
      tier: 'zodiac',
      spawnTime: 480,
      neverDespawn: true,
      radius: 36,
      hp: 9000,             // 原 6200 (+45%)
      speed: 200,           // 原 152 (+32%)
      damage: 45,           // 原 31 (+45%)
      attackType: 'triple_charge',
      attackCooldown: 3.5,
      chargeSpeed: 520,
      chargeWindup: 0.58,
      chargeDuration: 0.62,
      rewardGoldOrbs: 6,
      rewardPurpleOrbs: 10,
      alertSub: '烈火奶马三段极速连冲，走位稍慢即遭重创！'
    },
    {
      id: 'dragon',
      name: '阶段Boss·奶龙',
      shortName: '奶龙',
      tier: 'zodiac',
      spawnTime: 540,
      neverDespawn: true,
      radius: 42,
      hp: 12800,            // 原 8600 (+49%)
      speed: 178,           // 原 132 (+35%)
      damage: 52,           // 原 35 (+49%)
      attackType: 'dragon_breath',
      attackCooldown: 2.8,
      projectileCount: 14,
      projectileSpeed: 370,
      rewardGoldOrbs: 7,
      rewardPurpleOrbs: 12,
      alertSub: '十二生肖最强压轴「奶龙」降世！14 向旋转龙息封天锁地！'
    }
  ];

  /* ------------------------------------------------------------------------
     【三阶梯队】5 位中立彩蛋 Boss（高风险高回报！）
     - 严格强于全部 12 生肖 Boss（血量 15,000 ~ 32,000 > 奶龙 12,800；
       反击伤害 56 ~ 72 > 奶龙 52），且严格弱于终极 Boss「大笑奶蛙」（96,000 HP / 76~112 伤）
     - 平时中立游荡不主动进攻，一旦遭玩家攻击即刻激怒并施展高伤专属反击！
     - 成功讨伐将掉落巨额金/紫经验核 + 永久逆天专属神装 Relic！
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
      spawnTime: 100, // 01:40
      radius: 33,
      hp: 15000,
      wanderSpeed: 76,
      aggroSpeed: 168,
      fleeSpeed: 168,
      fleeDetectRadius: 260,
      deaggroRadius: 1150,
      damage: 56,
      counterDamage: 56,
      counterType: 'soy_burst',
      attackCooldown: 2.8,
      projectileCount: 10,
      projectileSpeed: 340,
      rewardGoldOrbs: 8,
      rewardPurpleOrbs: 10,
      alertSub: '中立彩蛋「豆奶」现身草地！不主动进攻，但激怒后反击极痛——高风险高回报！',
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
      spawnTime: 200, // 03:20
      radius: 35,
      hp: 18500,
      wanderSpeed: 72,
      aggroSpeed: 174,
      fleeSpeed: 174,
      fleeDetectRadius: 270,
      deaggroRadius: 1200,
      damage: 60,
      counterDamage: 60,
      counterType: 'shell_slam',
      attackCooldown: 3.0,
      chargeSpeed: 465,
      chargeWindup: 0.68,
      chargeDuration: 0.80,
      ringRadius: 195,
      rewardGoldOrbs: 10,
      rewardPurpleOrbs: 12,
      alertSub: '中立彩蛋「奶蛋」滚入战场！铁壳冲撞与震荡反击凶猛，击破赢取护盾神装！',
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
      spawnTime: 310, // 05:10
      radius: 36,
      hp: 22500,
      wanderSpeed: 80,
      aggroSpeed: 184,
      fleeSpeed: 184,
      fleeDetectRadius: 285,
      deaggroRadius: 1250,
      damage: 63,
      counterDamage: 63,
      counterType: 'boba_barrage',
      attackCooldown: 2.5,
      projectileCount: 12,
      projectileSpeed: 375,
      acidPoolDuration: 5.5,
      rewardGoldOrbs: 12,
      rewardPurpleOrbs: 14,
      alertSub: '中立彩蛋「奶茶」游荡中！受击将倾泻高伤珍珠弹幕，胜者独享极速冷却神装！',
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
      spawnTime: 410, // 06:50
      radius: 39,
      hp: 27000,
      wanderSpeed: 86,
      aggroSpeed: 196,
      fleeSpeed: 196,
      fleeDetectRadius: 300,
      deaggroRadius: 1300,
      damage: 68,
      counterDamage: 68,
      counterType: 'sigma_dash',
      attackCooldown: 2.7,
      chargeSpeed: 530,
      chargeWindup: 0.58,
      chargeDuration: 0.68,
      ringRadius: 220,
      rewardGoldOrbs: 15,
      rewardPurpleOrbs: 16,
      alertSub: '猛男彩蛋「西格玛奶」降临！挑衅它必遭极速二连突袭，击败可获暴力暴击神装！',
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
      spawnTime: 500, // 08:20
      radius: 40,
      hp: 32000,
      wanderSpeed: 82,
      aggroSpeed: 190,
      fleeSpeed: 190,
      fleeDetectRadius: 310,
      deaggroRadius: 1350,
      damage: 72,
      counterDamage: 72,
      counterType: 'toxic_nova',
      attackCooldown: 2.6,
      projectileCount: 14,
      projectileSpeed: 360,
      ringRadius: 245,
      acidPoolDuration: 6.5,
      rewardGoldOrbs: 18,
      rewardPurpleOrbs: 20,
      alertSub: '终极彩蛋「奶屎」出没！全场次强存在，敢招惹它便直面剧毒核爆反击！',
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
     【四阶梯队 · 碾压级存在】终极 Boss：大笑奶蛙（双阶段完整硬核参数）
     - 体型（radius: 96）、血量（96,000 = 3×最强彩蛋 / 7.5×奶龙）、
       技能覆盖范围（声波 1280~1650、酸雨 8~13 发×88~102 半径、漩涡 620）
       与伤害（76 ~ 112）全面碾压场上任何其他 Boss！
     - 不认真观察红圈/红线、不利用移速与走位拉扯必死！
     ------------------------------------------------------------------------ */
  var FINAL_BOSS = {
    id: 'naiwa',
    name: '终极 Boss：大笑奶蛙',
    tier: 'final_apex',
    spawnTime: 600, // 10:00（也可闯入东北深处「大笑奶蛙领地」提前唤醒）
    territory: FINAL_BOSS_TERRITORY,
    radius: 96,
    hp: 96000,
    phase2Threshold: 0.5, // 48,000 HP 以下进入【灭世狂暴大笑】二阶段
    phase1: {
      badge: '一阶段 · 碾压大笑',
      speed: 158,
      contactDamage: 84,
      laughWaveCooldown: 3.1,     // 超大覆盖捂肚震荡声波环
      laughWaveSpeed: 355,
      laughWaveMaxRadius: 1280,
      laughWaveDamage: 76,
      bellyBounceCooldown: 5.4,   // 巨型肚皮二连弹射
      bellyBounceSpeed: 560,
      bellyBounceCount: 2,
      bellyBounceRadius: 230,
      bellyBounceDamage: 88,
      acidRainCooldown: 4.1,      // 红圈预警笑震落石/酸液
      acidRainCount: 8,
      acidRadius: 88,
      acidWindup: 0.90,
      acidPoolDuration: 6.5,
      acidDamage: 78,
      jumpSlamCooldown: 5.8,      // 巨型震地跳压
      jumpSlamRadius: 185,
      jumpWindup: 0.88,
      jumpDamage: 90,
      summonCooldown: 7.5,
      summonCount: 8
    },
    phase2: {
      badge: '二阶段 · 灭世狂暴大笑',
      speed: 196,
      contactDamage: 108,
      laughWaveCooldown: 2.0,     // 全场高频三连狂笑声波
      laughWaveBurstCount: 3,
      laughWaveSpeed: 430,
      laughWaveMaxRadius: 1650,
      laughWaveDamage: 92,
      acidRainCooldown: 2.8,      // 密集大范围酸液轰炸
      acidRainCount: 13,
      acidRadius: 102,
      acidWindup: 0.74,
      acidPoolDuration: 7.5,
      acidDamage: 86,
      vortexCooldown: 6.4,        // 笑到肚子疼巨型引力漩涡
      vortexDuration: 2.8,
      vortexRadius: 620,
      vortexPullStrength: 235,
      jumpSlamCooldown: 4.0,      // 狂暴重压
      jumpSlamRadius: 230,
      jumpWindup: 0.72,
      jumpDamage: 112,
      summonCooldown: 4.6,        // 高频狂笑自爆小蛙潮
      summonCount: 12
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
        { count: 4, damage: 40, radius: 90,  rotSpeed: 4.1, bladeSize: 26, desc: '飞剑增至 4 把，形成绵密护身剑阵，切碎逼近的虫群。' },
        { count: 5, damage: 54, radius: 98,  rotSpeed: 4.6, bladeSize: 28, desc: '飞剑增至 5 把，伤害大幅跃升并附带更强击退。' },
        { count: 6, damage: 74, radius: 108, rotSpeed: 5.3, bladeSize: 31, desc: '【满级·万剑归宗】6 把巨型光刃极速狂旋，近战防御与割草核心！' }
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
        { count: 1, damage: 26, cooldown: 1.05, speed: 460, pierce: 1, desc: '自动锁定最近敌人发射绯红追踪飞镖，远程风筝 Boss 利器。' },
        { count: 2, damage: 34, cooldown: 0.92, speed: 490, pierce: 1, desc: '齐射 2 枚追踪飞镖，冷却缩短且弹速更快。' },
        { count: 3, damage: 44, cooldown: 0.80, speed: 520, pierce: 2, desc: '齐射 3 枚飞镖，可穿透 2 个目标。' },
        { count: 4, damage: 58, cooldown: 0.70, speed: 560, pierce: 2, desc: '齐射 4 枚高速飞镖，对单体 Boss 远程拉扯压制显著提升。' },
        { count: 6, damage: 76, cooldown: 0.58, speed: 610, pierce: 3, desc: '【满级·猩红蜂群】每次齐射 6 枚 3 穿透追踪镖，Boss 攻坚主力！' }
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
        { radius: 176, damage: 48, tick: 0.25, knockback: 46, desc: '【满级·焚天烈域】每 0.25 秒高频爆燃，构筑贴身清怪禁区！' }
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
        { count: 2, damage: 34, radius: 116, duration: 3.2, cooldown: 3.4, slow: 0.42, desc: '暴风雪范围与冰冻减速增至 42%，显著延缓高速 Boss 追击。' },
        { count: 3, damage: 46, radius: 126, duration: 3.5, cooldown: 3.0, slow: 0.48, desc: '召唤 3 道极寒风暴，群控与风筝空间大幅提升。' },
        { count: 4, damage: 64, radius: 142, duration: 4.0, cooldown: 2.5, slow: 0.55, desc: '【满级·永冬灾厄】4 道巨型冰暴轮番控场，硬核拉扯神技！' }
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
        { strikes: 7, damage: 178, aoeRadius: 92, cooldown: 1.35, desc: '【满级·九霄神雷】7 道雷柱洗地轰炸，讨伐高血 Boss 爆发利器！' }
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
        { count: 1, damage: 34, cooldown: 2.1, speed: 390, size: 20, maxDist: 280, desc: '向最近敌人掷出穿透回旋战斧，飞出折返双段打击并切碎沿途高草。' },
        { count: 2, damage: 46, cooldown: 1.9, speed: 410, size: 22, maxDist: 310, desc: '双斧齐飞，射程更远，穿透路径更宽。' },
        { count: 3, damage: 60, cooldown: 1.7, speed: 430, size: 25, maxDist: 340, desc: '扇形掷出 3 把大型战斧，来回清扫整片虫潮。' },
        { count: 4, damage: 78, cooldown: 1.5, speed: 455, size: 28, maxDist: 370, desc: '4 把战斧高速回旋，双段总伤炸裂。' },
        { count: 5, damage: 104, cooldown: 1.25, speed: 485, size: 32, maxDist: 410, desc: '【满级·收割风暴】5 把巨斧往返绞杀，中距离压制利器！' }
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
        { maxHpAdd: 25,  regenAdd: 0.7, instantHeal: 25, desc: '最大生命 +25，每秒自然回血 +0.7，并立刻恢复 25 点生命。' },
        { maxHpAdd: 55,  regenAdd: 1.5, instantHeal: 30, desc: '累计最大生命 +55，每秒回血 +1.5，立刻恢复 30 点生命。' },
        { maxHpAdd: 90,  regenAdd: 2.4, instantHeal: 38, desc: '累计最大生命 +90，每秒回血 +2.4，立刻恢复 38 点生命。' },
        { maxHpAdd: 130, regenAdd: 3.5, instantHeal: 48, desc: '累计最大生命 +130，每秒回血 +3.5，立刻恢复 48 点生命。' },
        { maxHpAdd: 180, regenAdd: 5.0, instantHeal: 65, desc: '【满级·不屈之躯】累计生命 +180，每秒回血 +5.0，提升直面大笑奶蛙的容错率！' }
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
        { speedMult: 0.10, desc: '移动速度 +10%，走位躲避高速生肖冲锋更从容。' },
        { speedMult: 0.20, desc: '累计移动速度 +20%，有效拉扯奶兔与奶马追击。' },
        { speedMult: 0.30, desc: '累计移动速度 +30%，应对中立彩蛋反击更具腾挪空间。' },
        { speedMult: 0.40, desc: '累计移动速度 +40%，躲避大笑奶蛙红圈酸雨与漩涡关键被动。' },
        { speedMult: 0.52, desc: '【满级·风行火柴人】累计移动速度 +52%，硬核拉扯核心神技！' }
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
        { damageMult: 0.85, desc: '【满级·暴力美学】累计所有技能伤害 +85%，破局高血 Boss 必备！' }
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
        { cooldownReduce: 0.16, desc: '累计技能冷却 -16%，弹幕与控场密度明显上升。' },
        { cooldownReduce: 0.24, desc: '累计技能冷却 -24%，落雷与暴风雪衔接更紧凑。' },
        { cooldownReduce: 0.32, desc: '累计技能冷却 -32%，高强度输出循环成型。' },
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
        { pickupMult: 0.75, desc: '累计吸附范围 +75%，激烈走位中不再漏吃经验。' },
        { pickupMult: 1.20, desc: '累计吸附范围 +120%，安全距离外回收经验核。' },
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
        { expMult: 0.10, desc: '所有途径获取的经验值 +10%，缓解后期陡峭升级曲线。' },
        { expMult: 0.20, desc: '累计经验值获取 +20%，提前渡过 22 级后的成长分水岭。' },
        { expMult: 0.30, desc: '累计经验值获取 +30%，配合高风险彩蛋讨伐拉大等级优势。' },
        { expMult: 0.42, desc: '累计经验值获取 +42%，助力在终极战前多成型一套核心技能。' },
        { expMult: 0.55, desc: '【满级·博学大师】累计经验值获取 +55%，冲破 35+ 级极限构筑的利器！' }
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
    FINAL_BOSS_TERRITORY: FINAL_BOSS_TERRITORY,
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
