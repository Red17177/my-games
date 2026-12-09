(function (global) {
  'use strict';

  /**
   * 《闯关吧奶蛙》核心数值与战场配置（挂载 window.QuestConfig）
   * 供 stages.js / combat.js / enemies.js / renderer.js / game.js 统一读取
   */

  // ==================== 1. 2.5D 战场几何常量 ====================
  var CANVAS_W = 960;
  var CANVAS_H = 540;
  var LANE_TOP = 285;
  var LANE_BOTTOM = 505;
  var GRAVITY = 1550;

  // ==================== 2. 主角基础属性 ====================
  var PLAYER = {
    hp: 260,
    maxHp: 260,
    speedX: 255,
    speedY: 175,
    jumpVel: 540,
    radius: 24,
    height: 58,
    maxQi: 100,
    depthBand: 34,
    dodgeSpeed: 540,
    dodgeDuration: 0.24,
    dodgeCooldown: 0.72,
    dodgeInvuln: 0.28,
    hurtInvuln: 0.68,
    pickupRadius: 70,
    airAtkDmg: 28,
    airAtkRangeX: 86,
    airAtkRangeY: 38,
    airAtkKnockback: 145,
    airAtkVz: 180,
    airAtkQiGain: 8
  };

  // ==================== 3. 「跳」4 段舞步连招表 ====================
  // 气槽回复严格对应：+7 / +8 / +10 / +14
  var DANCE_COMBO = [
    {
      step: 1,
      id: 'dance_1',
      name: '左摇节拍',
      dmg: 22,
      rangeX: 80,
      rangeY: 34,
      knockback: 92,
      vz: 0,
      qiGain: 7,
      startup: 0.06,
      active: 0.10,
      recovery: 0.14,
      comboWindow: 0.42,
      hitstop: 0.032,
      hitStun: 0.26,
      lungeX: 16,
      finisher: false
    },
    {
      step: 2,
      id: 'dance_2',
      name: '右拧旋肘',
      dmg: 26,
      rangeX: 86,
      rangeY: 36,
      knockback: 118,
      vz: 60,
      qiGain: 8,
      startup: 0.06,
      active: 0.10,
      recovery: 0.15,
      comboWindow: 0.44,
      hitstop: 0.038,
      hitStun: 0.29,
      lungeX: 22,
      finisher: false
    },
    {
      step: 3,
      id: 'dance_3',
      name: '踢踏挑空',
      dmg: 33,
      rangeX: 96,
      rangeY: 40,
      knockback: 148,
      vz: 350,
      qiGain: 10,
      startup: 0.08,
      active: 0.12,
      recovery: 0.18,
      comboWindow: 0.48,
      hitstop: 0.048,
      hitStun: 0.36,
      lungeX: 28,
      finisher: false
    },
    {
      step: 4,
      id: 'dance_4',
      name: '旋风铁山靠',
      dmg: 48,
      rangeX: 122,
      rangeY: 48,
      knockback: 285,
      vz: 455,
      qiGain: 14,
      startup: 0.10,
      active: 0.15,
      recovery: 0.27,
      comboWindow: 0.0,
      hitstop: 0.072,
      hitStun: 0.52,
      lungeX: 44,
      finisher: true
    }
  ];

  // ==================== 4. 「唱」6 档甜品武器表 + 空手兜底 ====================
  var RARITIES = {
    bare:    { label: '默认', color: '#e2e8f0', bg: 'rgba(226,232,240,0.16)', cssClass: 'rarity-bare' },
    white:   { label: '白',   color: '#f8fafc', bg: 'rgba(248,250,252,0.22)', cssClass: 'rarity-white' },
    green:   { label: '绿',   color: '#4ade80', bg: 'rgba(74,222,128,0.22)',  cssClass: 'rarity-green' },
    blue:    { label: '蓝',   color: '#38bdf8', bg: 'rgba(56,189,248,0.22)',  cssClass: 'rarity-blue' },
    purple:  { label: '紫',   color: '#c084fc', bg: 'rgba(192,132,252,0.24)', cssClass: 'rarity-purple' },
    gold:    { label: '金',   color: '#facc15', bg: 'rgba(250,204,21,0.26)',  cssClass: 'rarity-gold' },
    rainbow: { label: '彩',   color: '#ff80df', bg: 'rgba(255,128,223,0.28)', cssClass: 'rarity-rainbow' }
  };

  var DESSERTS = {
    bare_hum: {
      id: 'bare_hum',
      name: '空手干唱',
      shortName: '干唱',
      tier: 0,
      rarity: 'bare',
      rarityLabel: '默认',
      icon: '🎵',
      color: '#fef08a',
      accent: '#fde047',
      durability: Infinity,
      infinite: true,
      dmg: 14,
      cooldown: 0.34,
      qiGain: 4,
      pattern: 'short_note',
      count: 1,
      speed: 440,
      range: 270,
      radius: 14,
      depthBand: 30,
      knockback: 58,
      vz: 0,
      pierce: false,
      desc: '空手兜底干唱短音符，无限次、轻量压制'
    },
    ice_cream_cone: {
      id: 'ice_cream_cone',
      name: '脆筒冰淇淋',
      shortName: '冰淇淋',
      tier: 1,
      rarity: 'white',
      rarityLabel: '白',
      icon: '🍦',
      color: '#e0f2fe',
      accent: '#7dd3fc',
      durability: 24,
      infinite: false,
      dmg: 26,
      cooldown: 0.30,
      qiGain: 5,
      pattern: 'frost_note',
      count: 1,
      speed: 560,
      range: 480,
      radius: 17,
      depthBand: 32,
      knockback: 82,
      vz: 40,
      pierce: false,
      slowRatio: 0.25,
      slowDuration: 2.6,
      desc: '单发冰晶音符，命中附加 25% 冰霜减速'
    },
    donut_ring: {
      id: 'donut_ring',
      name: '草莓甜甜圈',
      shortName: '甜甜圈',
      tier: 2,
      rarity: 'green',
      rarityLabel: '绿',
      icon: '🍩',
      color: '#4ade80',
      accent: '#f472b6',
      durability: 22,
      infinite: false,
      dmg: 24,
      cooldown: 0.38,
      qiGain: 6,
      pattern: 'boomerang_rings',
      count: 3,
      spreadDeg: 18,
      speed: 490,
      range: 365,
      radius: 19,
      depthBand: 34,
      knockback: 88,
      vz: 50,
      pierce: true,
      boomerang: true,
      returnDmgMult: 0.85,
      desc: '3 枚回旋穿透草莓音符环，往返双重打击'
    },
    croissant_wave: {
      id: 'croissant_wave',
      name: '法式牛角包',
      shortName: '牛角包',
      tier: 3,
      rarity: 'blue',
      rarityLabel: '蓝',
      icon: '🥐',
      color: '#38bdf8',
      accent: '#fbbf24',
      durability: 20,
      infinite: false,
      dmg: 26,
      cooldown: 0.42,
      qiGain: 7,
      pattern: 'fan_waves',
      count: 5,
      spreadDeg: 46,
      speed: 540,
      range: 380,
      radius: 20,
      depthBand: 36,
      knockback: 215,
      vz: 110,
      pierce: false,
      desc: '扇形 5 道酥脆金黄声波，强力击退控场'
    },
    burger_bass: {
      id: 'burger_bass',
      name: '巨无霸汉堡',
      shortName: '巨无霸',
      tier: 4,
      rarity: 'purple',
      rarityLabel: '紫',
      icon: '🍔',
      color: '#c084fc',
      accent: '#f59e0b',
      durability: 16,
      infinite: false,
      dmg: 62,
      cooldown: 0.56,
      qiGain: 9,
      pattern: 'cheese_cannon',
      count: 1,
      speed: 620,
      range: 620,
      width: 96,
      height: 56,
      radius: 38,
      depthBand: 46,
      knockback: 315,
      vz: 385,
      pierce: true,
      desc: '宽幅贯穿芝士重低音炮，强力击飞整排敌军'
    },
    boba_chord: {
      id: 'boba_chord',
      name: '黑糖珍珠奶茶',
      shortName: '珍珠奶茶',
      tier: 5,
      rarity: 'gold',
      rarityLabel: '金',
      icon: '🧋',
      color: '#facc15',
      accent: '#d97706',
      durability: 15,
      infinite: false,
      dmg: 31,
      cooldown: 0.48,
      qiGain: 10,
      pattern: 'homing_boba',
      count: 5,
      burstInterval: 0.055,
      speed: 525,
      turnRate: 7.5,
      range: 560,
      radius: 15,
      depthBand: 38,
      knockback: 145,
      vz: 140,
      pierce: false,
      homing: true,
      shockwaveDmg: 28,
      shockwaveRadius: 94,
      desc: '5 连追踪黑糖珍珠和弦，命中迸发甜韵范围震波'
    },
    popcorn_symphony: {
      id: 'popcorn_symphony',
      name: '黄金爆米花桶',
      shortName: '爆米花桶',
      tier: 6,
      rarity: 'rainbow',
      rarityLabel: '彩',
      icon: '🍿',
      color: '#ff80df',
      accent: '#fde047',
      durability: 12,
      infinite: false,
      dmg: 46,
      cooldown: 0.62,
      qiGain: 12,
      pattern: 'pillar_symphony',
      waves: 3,
      waveInterval: 0.18,
      pillarsPerWave: 3,
      pillarRadius: 60,
      range: 500,
      depthBand: 52,
      knockback: 185,
      vz: 370,
      pierce: true,
      desc: '前方敌群脚下 3 轮连环黄金爆米花音柱轰炸'
    }
  };

  var DESSERT_ORDER = [
    'ice_cream_cone',
    'donut_ring',
    'croissant_wave',
    'burger_bass',
    'boba_chord',
    'popcorn_symphony'
  ];

  var HEAL_PICKUP = {
    id: 'milk_cake_heal',
    name: '草莓鲜奶蛋糕',
    icon: '🍰',
    healHp: 85,
    qiGain: 15,
    radius: 22
  };

  // ==================== 5. 「Rap」觉醒大招配置 ====================
  var RAP_CONFIG = {
    qiCost: 100,
    cooldown: 22.0,
    duration: 9.0,
    speedMult: 1.35,
    atkSpeedMult: 1.45,
    dmgMult: 1.75,
    damageReduction: 0.45,
    superArmor: true,
    freeDessertDurability: true,
    beatInterval: 0.42,
    burstRadius: 215,
    burstDmg: 56,
    burstKnockback: 280,
    burstVz: 320,
    lines: [
      'Yo! 奶蛙节奏起飞!',
      'Check it! 甜品全火力!',
      '哈哈哈哈哈! 根本停不下来!',
      'Drop the Beat! 全场起舞!'
    ]
  };

  // ==================== 6. 敌人 / 小 Boss / 关底 Boss 完整配置 ====================
  var ENEMIES = {
    // --- 普通与精英小怪 ---
    slime_naiwa: {
      id: 'slime_naiwa',
      spriteId: 'slime_naiwa',
      name: '街区小奶蛙',
      role: 'mob',
      hp: 88,
      speedX: 118,
      speedY: 82,
      dmg: 14,
      radius: 22,
      height: 50,
      score: 120,
      ai: 'melee',
      atkRange: 64,
      atkWindup: 0.36,
      atkCooldown: 1.25,
      knockbackResist: 0.0,
      dropChance: 0.14
    },
    donut_hopper: {
      id: 'donut_hopper',
      spriteId: 'donut_hopper',
      name: '甜甜圈跳跳蛙',
      role: 'mob',
      hp: 105,
      speedX: 138,
      speedY: 94,
      dmg: 17,
      radius: 23,
      height: 52,
      score: 150,
      ai: 'hopper',
      atkRange: 135,
      atkWindup: 0.40,
      atkCooldown: 1.65,
      leapVelX: 290,
      leapVelZ: 420,
      knockbackResist: 0.1,
      dropChance: 0.18
    },
    cone_thrower: {
      id: 'cone_thrower',
      spriteId: 'cone_thrower',
      name: '蛋筒投掷蛙',
      role: 'mob',
      hp: 92,
      speedX: 104,
      speedY: 84,
      dmg: 15,
      radius: 22,
      height: 52,
      score: 160,
      ai: 'ranged',
      preferDist: 260,
      atkRange: 340,
      atkWindup: 0.44,
      atkCooldown: 1.95,
      projSpeed: 310,
      projColor: '#7dd3fc',
      knockbackResist: 0.05,
      dropChance: 0.18
    },
    palm_crab_naiwa: {
      id: 'palm_crab_naiwa',
      spriteId: 'palm_crab_naiwa',
      name: '椰林钳蟹奶蛙',
      role: 'mob',
      hp: 142,
      speedX: 136,
      speedY: 96,
      dmg: 20,
      radius: 25,
      height: 54,
      score: 190,
      ai: 'charger',
      atkRange: 175,
      atkWindup: 0.46,
      atkCooldown: 1.75,
      chargeSpeed: 350,
      knockbackResist: 0.22,
      dropChance: 0.18
    },
    boba_spitter: {
      id: 'boba_spitter',
      spriteId: 'boba_spitter',
      name: '珍珠喷射蛙',
      role: 'mob',
      hp: 122,
      speedX: 112,
      speedY: 88,
      dmg: 17,
      radius: 23,
      height: 54,
      score: 200,
      ai: 'ranged_burst',
      preferDist: 280,
      atkRange: 370,
      atkWindup: 0.42,
      atkCooldown: 2.05,
      burstCount: 3,
      projSpeed: 335,
      projColor: '#451a03',
      knockbackResist: 0.1,
      dropChance: 0.20
    },
    angry_naiwa: {
      id: 'angry_naiwa',
      spriteId: 'angry_naiwa',
      name: '怒目奶蛙',
      role: 'elite',
      hp: 215,
      speedX: 162,
      speedY: 112,
      dmg: 25,
      radius: 27,
      height: 60,
      score: 320,
      ai: 'berserker',
      atkRange: 110,
      atkWindup: 0.34,
      atkCooldown: 1.20,
      chargeSpeed: 380,
      knockbackResist: 0.40,
      dropChance: 0.28
    },
    star_drone_naiwa: {
      id: 'star_drone_naiwa',
      spriteId: 'star_drone_naiwa',
      name: '星际浮游奶蛙',
      role: 'elite',
      hp: 180,
      speedX: 132,
      speedY: 102,
      dmg: 22,
      radius: 25,
      height: 58,
      score: 300,
      ai: 'ranged_fan',
      preferDist: 300,
      atkRange: 400,
      atkWindup: 0.46,
      atkCooldown: 1.85,
      burstCount: 3,
      projSpeed: 365,
      projColor: '#c084fc',
      knockbackResist: 0.25,
      dropChance: 0.26
    },

    // --- 第 1 关：小 Boss & 关底 Boss ---
    fried_egg_naiwa: {
      id: 'fried_egg_naiwa',
      spriteId: 'fried_egg_naiwa',
      name: '荷包蛋奶蛙',
      title: '小 BOSS · 荷包蛋奶蛙',
      role: 'miniboss',
      hp: 620,
      speedX: 135,
      speedY: 96,
      dmg: 24,
      radius: 34,
      height: 74,
      score: 850,
      ai: 'miniboss_egg',
      knockbackResist: 0.62,
      guaranteedDrop: 'croissant_wave',
      skills: [
        { id: 'yolk_slam', name: '蛋黄砸地波', windup: 0.58, cooldown: 3.4, dmg: 28, radius: 112 },
        { id: 'egg_roll', name: '铁板翻滚冲撞', windup: 0.48, cooldown: 2.8, dmg: 24, speed: 410, duration: 0.62 }
      ]
    },
    burger_king_naiwa: {
      id: 'burger_king_naiwa',
      spriteId: 'burger_king_naiwa',
      name: '汉堡奶蛙王',
      title: 'BOSS · 汉堡奶蛙王',
      role: 'boss',
      hp: 1450,
      hpBars: 3,
      speedX: 132,
      speedY: 94,
      dmg: 28,
      radius: 44,
      height: 92,
      score: 2200,
      ai: 'boss_burger',
      knockbackResist: 0.80,
      skills: [
        { id: 'cheese_crush', name: '芝士泰山压顶', windup: 0.65, cooldown: 3.8, dmg: 34, radius: 138, leapZ: 520 },
        { id: 'patty_charge', name: '巨无霸冲锋', windup: 0.52, cooldown: 3.1, dmg: 28, speed: 455, duration: 0.68 },
        { id: 'sesame_wave', name: '芝麻重低音波', windup: 0.55, cooldown: 4.2, dmg: 24, count: 5, speed: 340 }
      ]
    },

    // --- 第 2 关：小 Boss 双人组 & 关底 Boss ---
    croissant_duo_naiwa: {
      id: 'croissant_duo_naiwa',
      spriteId: 'croissant_duo_naiwa',
      name: '牛角包奶蛙',
      title: '双子小 BOSS · 牛角包奶蛙',
      role: 'miniboss',
      hp: 520,
      speedX: 158,
      speedY: 110,
      dmg: 24,
      radius: 32,
      height: 70,
      score: 750,
      ai: 'miniboss_croissant',
      knockbackResist: 0.58,
      guaranteedDrop: 'burger_bass',
      skills: [
        { id: 'butter_dash', name: '酥皮旋风冲刺', windup: 0.44, cooldown: 2.7, dmg: 26, speed: 465, duration: 0.56 },
        { id: 'crescent_arc', name: '月牙牛角回旋镖', windup: 0.50, cooldown: 3.3, dmg: 22, count: 3, speed: 360 }
      ]
    },
    icecream_duo_naiwa: {
      id: 'icecream_duo_naiwa',
      spriteId: 'icecream_duo_naiwa',
      name: '冰淇淋奶蛙',
      title: '双子小 BOSS · 冰淇淋奶蛙',
      role: 'miniboss',
      hp: 500,
      speedX: 130,
      speedY: 98,
      dmg: 22,
      radius: 32,
      height: 72,
      score: 750,
      ai: 'miniboss_icecream',
      knockbackResist: 0.55,
      guaranteedDrop: 'boba_chord',
      skills: [
        { id: 'frost_volley', name: '三连冰霜甜筒', windup: 0.50, cooldown: 2.9, dmg: 20, count: 3, speed: 350, slowRatio: 0.25 },
        { id: 'sundae_ring', name: '寒冰圣代圈', windup: 0.62, cooldown: 4.0, dmg: 24, radius: 120, slowRatio: 0.30 }
      ]
    },
    boba_king_naiwa: {
      id: 'boba_king_naiwa',
      spriteId: 'boba_king_naiwa',
      name: '珍珠奶茶大王',
      title: 'BOSS · 珍珠奶茶大王',
      role: 'boss',
      hp: 1950,
      hpBars: 4,
      speedX: 142,
      speedY: 102,
      dmg: 30,
      radius: 46,
      height: 98,
      score: 3000,
      ai: 'boss_boba',
      knockbackResist: 0.84,
      skills: [
        { id: 'boba_gatling', name: '黑糖珍珠机枪', windup: 0.52, cooldown: 3.0, dmg: 22, count: 6, speed: 380 },
        { id: 'milk_vortex', name: '奶茶旋涡重击', windup: 0.64, cooldown: 4.2, dmg: 32, radius: 155, pullStrength: 210 },
        { id: 'pearl_meteor', name: '巨型波霸陨落', windup: 0.68, cooldown: 4.6, dmg: 34, count: 4, radius: 74 }
      ]
    },

    // --- 第 3 关：小 Boss & 二阶段终极 Boss ---
    popcorn_naiwa: {
      id: 'popcorn_naiwa',
      spriteId: 'popcorn_naiwa',
      name: '爆米花奶蛙',
      title: '小 BOSS · 爆米花奶蛙',
      role: 'miniboss',
      hp: 960,
      speedX: 152,
      speedY: 106,
      dmg: 28,
      radius: 36,
      height: 78,
      score: 1250,
      ai: 'miniboss_popcorn',
      knockbackResist: 0.68,
      guaranteedDrop: 'popcorn_symphony',
      skills: [
        { id: 'pop_carpet', name: '黄金爆米花轰炸', windup: 0.58, cooldown: 3.3, dmg: 28, count: 5, radius: 66 },
        { id: 'kettle_bounce', name: '热锅三连跳砸', windup: 0.48, cooldown: 3.6, dmg: 30, bounces: 3, radius: 95 }
      ]
    },
    astronaut_naiwa: {
      id: 'astronaut_naiwa',
      spriteId: 'astronaut_naiwa',
      name: '宇航员奶蛙',
      title: '终极 BOSS · 宇航员奶蛙',
      phase2Title: '二阶段 · 超新星宇航奶蛙',
      role: 'boss',
      hp: 2650,
      hpBars: 5,
      hasPhase2: true,
      phase2Threshold: 0.5,
      phase2SpeedMult: 1.24,
      phase2CooldownMult: 0.78,
      phase2DmgMult: 1.18,
      speedX: 156,
      speedY: 112,
      dmg: 32,
      radius: 48,
      height: 102,
      score: 4500,
      ai: 'boss_astronaut',
      knockbackResist: 0.88,
      skills: [
        { id: 'jetpack_rush', name: '低重力喷射冲撞', windup: 0.48, cooldown: 2.9, dmg: 32, speed: 520, duration: 0.65 },
        { id: 'snack_meteor', name: '星际零食流星雨', windup: 0.62, cooldown: 3.8, dmg: 30, count: 5, phase2Count: 8, radius: 72 },
        { id: 'orbital_beam', name: '轨道音符扫射', windup: 0.66, cooldown: 4.3, dmg: 34, width: 520, height: 54 },
        { id: 'supernova_pulse', name: '超新星引力震波', windup: 0.72, cooldown: 4.8, dmg: 38, radius: 195, phase2Only: true }
      ]
    }
  };

  // ==================== 7. 3 大关卡完整配置（每关 3 战区） ====================
  var STAGES = [
    {
      index: 0,
      id: 'dessert_street',
      name: '甜品商业街',
      shortName: '1关 · 甜品商业街',
      subtitle: '霓虹糖果橱窗下，击碎补给箱迎战汉堡奶蛙王！',
      stageWidth: 2880,
      bossId: 'burger_king_naiwa',
      clearBonus: 1200,
      startDessert: 'ice_cream_cone',
      theme: {
        skyTop: '#ff9a8b',
        skyMid: '#ffd1a9',
        skyBot: '#fff0d6',
        farColor: '#e88b9c',
        midColor: '#c96b8c',
        roadTop: '#f3d5b5',
        roadBot: '#d9ae84',
        stripeColor: 'rgba(255,255,255,0.45)',
        accent: '#ff6fb5'
      },
      zones: [
        {
          index: 0,
          name: '甜品街入口',
          lockX: 0,
          maxX: 960,
          bannerTitle: '战区 1 · 甜品商业街开演！',
          bannerSub: '用「跳」连招积攒 Rap 气槽，砸箱拾取新甜品！',
          crates: [
            { x: 430, y: 345, drop: 'donut_ring' },
            { x: 760, y: 455, drop: 'ice_cream_cone' }
          ],
          waves: [
            [
              { type: 'slime_naiwa', side: 'right', delay: 0.2 },
              { type: 'slime_naiwa', side: 'right', delay: 0.6 },
              { type: 'donut_hopper', side: 'right', delay: 1.1 }
            ],
            [
              { type: 'slime_naiwa', side: 'left', delay: 0.2 },
              { type: 'cone_thrower', side: 'right', delay: 0.5 },
              { type: 'donut_hopper', side: 'right', delay: 0.9 },
              { type: 'slime_naiwa', side: 'right', delay: 1.3 }
            ]
          ]
        },
        {
          index: 1,
          name: '煎蛋铁板广场',
          lockX: 960,
          maxX: 1920,
          bannerTitle: '战区 2 · 小 Boss 荷包蛋奶蛙登场！',
          bannerSub: '注意蛋黄砸地预警圈，闪避后反手连招！',
          crates: [
            { x: 1290, y: 340, drop: 'croissant_wave' },
            { x: 1690, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'fried_egg_naiwa', side: 'right', delay: 0.3, isBossUnit: true },
              { type: 'slime_naiwa', side: 'left', delay: 0.8 },
              { type: 'cone_thrower', side: 'right', delay: 1.4 }
            ]
          ]
        },
        {
          index: 2,
          name: '巨无霸中心舞台',
          lockX: 1920,
          maxX: 2880,
          isBossZone: true,
          bannerTitle: '关底决战 · 汉堡奶蛙王！',
          bannerSub: '拾取紫色巨无霸汉堡，开启 Rap 觉醒一波带走！',
          crates: [
            { x: 2150, y: 340, drop: 'burger_bass' },
            { x: 2660, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'burger_king_naiwa', side: 'right', delay: 0.4, isBossUnit: true },
              { type: 'donut_hopper', side: 'left', delay: 2.4 }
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
      subtitle: '椰风冷饮海滩，击破双子小 Boss 与珍珠奶茶大王！',
      stageWidth: 2880,
      bossId: 'boba_king_naiwa',
      clearBonus: 1800,
      startDessert: 'donut_ring',
      theme: {
        skyTop: '#0ea5e9',
        skyMid: '#38bdf8',
        skyBot: '#fef3c7',
        farColor: '#0284c7',
        midColor: '#14b8a6',
        roadTop: '#fde68a',
        roadBot: '#eab308',
        stripeColor: 'rgba(255,255,255,0.4)',
        accent: '#22d3ee'
      },
      zones: [
        {
          index: 0,
          name: '椰林冷饮湾',
          lockX: 0,
          maxX: 960,
          bannerTitle: '战区 1 · 热带甜品绿洲来袭！',
          bannerSub: '当心椰林钳蟹突进与远程珍珠连射！',
          crates: [
            { x: 420, y: 340, drop: 'croissant_wave' },
            { x: 770, y: 460, drop: 'donut_ring' }
          ],
          waves: [
            [
              { type: 'palm_crab_naiwa', side: 'right', delay: 0.2 },
              { type: 'boba_spitter', side: 'right', delay: 0.7 },
              { type: 'donut_hopper', side: 'left', delay: 1.2 }
            ],
            [
              { type: 'palm_crab_naiwa', side: 'left', delay: 0.2 },
              { type: 'palm_crab_naiwa', side: 'right', delay: 0.6 },
              { type: 'boba_spitter', side: 'right', delay: 1.0 },
              { type: 'cone_thrower', side: 'left', delay: 1.4 }
            ]
          ]
        },
        {
          index: 1,
          name: '双味冰火吧台',
          lockX: 960,
          maxX: 1920,
          bannerTitle: '战区 2 · 牛角包 + 冰淇淋双人组！',
          bannerSub: '一近一远双小 Boss 夹击，优先打断冰霜弹幕！',
          crates: [
            { x: 1260, y: 335, drop: 'burger_bass' },
            { x: 1680, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'croissant_duo_naiwa', side: 'right', delay: 0.3, isBossUnit: true },
              { type: 'icecream_duo_naiwa', side: 'left', delay: 0.6, isBossUnit: true }
            ]
          ]
        },
        {
          index: 2,
          name: '黑糖珍珠王座',
          lockX: 1920,
          maxX: 2880,
          isBossZone: true,
          bannerTitle: '关底决战 · 珍珠奶茶大王！',
          bannerSub: '抢下金色黑糖珍珠奶茶，追踪和弦正面硬刚！',
          crates: [
            { x: 2140, y: 340, drop: 'boba_chord' },
            { x: 2660, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'boba_king_naiwa', side: 'right', delay: 0.4, isBossUnit: true },
              { type: 'boba_spitter', side: 'left', delay: 3.0 }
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
      subtitle: '云端星港高燃终战，突破爆米花与二阶段宇航员奶蛙！',
      stageWidth: 2880,
      bossId: 'astronaut_naiwa',
      clearBonus: 2800,
      startDessert: 'croissant_wave',
      theme: {
        skyTop: '#0f172a',
        skyMid: '#312e81',
        skyBot: '#7c3aed',
        farColor: '#4338ca',
        midColor: '#6d28d9',
        roadTop: '#334155',
        roadBot: '#1e293b',
        stripeColor: 'rgba(250,204,21,0.42)',
        accent: '#ff80df'
      },
      zones: [
        {
          index: 0,
          name: '霓虹零食星桥',
          lockX: 0,
          maxX: 960,
          bannerTitle: '战区 1 · 精英与怒目奶蛙伏击！',
          bannerSub: '怒目奶蛙霸体冲锋极猛，善用「跃」拉扯反击！',
          crates: [
            { x: 430, y: 340, drop: 'burger_bass' },
            { x: 780, y: 460, drop: 'boba_chord' }
          ],
          waves: [
            [
              { type: 'angry_naiwa', side: 'right', delay: 0.2 },
              { type: 'star_drone_naiwa', side: 'right', delay: 0.7 },
              { type: 'palm_crab_naiwa', side: 'left', delay: 1.1 }
            ],
            [
              { type: 'angry_naiwa', side: 'left', delay: 0.2 },
              { type: 'angry_naiwa', side: 'right', delay: 0.6 },
              { type: 'star_drone_naiwa', side: 'right', delay: 1.0 },
              { type: 'star_drone_naiwa', side: 'left', delay: 1.4 }
            ]
          ]
        },
        {
          index: 1,
          name: '黄金爆米花发射台',
          lockX: 960,
          maxX: 1920,
          bannerTitle: '战区 2 · 小 Boss 爆米花奶蛙！',
          bannerSub: '躲开地面爆米花轰炸红圈，缴获彩色黄金爆米花桶！',
          crates: [
            { x: 1260, y: 340, drop: 'boba_chord' },
            { x: 1690, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'popcorn_naiwa', side: 'right', delay: 0.3, isBossUnit: true },
              { type: 'angry_naiwa', side: 'left', delay: 1.4 },
              { type: 'star_drone_naiwa', side: 'right', delay: 2.2 }
            ]
          ]
        },
        {
          index: 2,
          name: '天空城终极星舰甲板',
          lockX: 1920,
          maxX: 2880,
          isBossZone: true,
          bannerTitle: '最终决战 · 宇航员奶蛙！',
          bannerSub: '半血进入二阶段超新星暴走，保留 Rap 大招一决胜负！',
          crates: [
            { x: 2130, y: 340, drop: 'popcorn_symphony' },
            { x: 2670, y: 465, drop: 'milk_cake_heal' }
          ],
          waves: [
            [
              { type: 'astronaut_naiwa', side: 'right', delay: 0.4, isBossUnit: true }
            ]
          ]
        }
      ]
    }
  ];

  // ==================== 8. 评分、连击与存档配置 ====================
  var SCORING = {
    comboTimeout: 3.2,
    comboBonusPerHit: 12,
    hpBonusMult: 6,
    timeTargetSec: 120,
    timeBonusPerSec: 15,
    grades: [
      { grade: 'S', minScore: 4200 },
      { grade: 'A', minScore: 2800 },
      { grade: 'B', minScore: 1600 },
      { grade: 'C', minScore: 0 }
    ]
  };

  function getDessert(id) {
    if (id && DESSERTS[id]) return DESSERTS[id];
    return DESSERTS.bare_hum;
  }

  function getStage(index) {
    var i = Math.max(0, Math.min(STAGES.length - 1, index | 0));
    return STAGES[i];
  }

  function getEnemy(id) {
    return ENEMIES[id] || ENEMIES.slime_naiwa;
  }

  function getGrade(score) {
    for (var i = 0; i < SCORING.grades.length; i++) {
      if (score >= SCORING.grades[i].minScore) return SCORING.grades[i].grade;
    }
    return 'C';
  }

  global.QuestConfig = {
    CANVAS_W: CANVAS_W,
    CANVAS_H: CANVAS_H,
    LANE_TOP: LANE_TOP,
    LANE_BOTTOM: LANE_BOTTOM,
    GRAVITY: GRAVITY,
    DEPTH_TOLERANCE: 34,
    PLAYER: PLAYER,
    DANCE_COMBO: DANCE_COMBO,
    RARITIES: RARITIES,
    DESSERTS: DESSERTS,
    WEAPONS: DESSERTS,
    DESSERT_ORDER: DESSERT_ORDER,
    HEAL_PICKUP: HEAL_PICKUP,
    RAP_CONFIG: RAP_CONFIG,
    ENEMIES: ENEMIES,
    STAGES: STAGES,
    SCORING: SCORING,
    SAVE_KEY: 'naiwa_quest_arcade_v2',
    LEADERBOARD_ID: 'naiwa-quest',
    getDessert: getDessert,
    getStage: getStage,
    getEnemy: getEnemy,
    getGrade: getGrade
  };
})(window);
