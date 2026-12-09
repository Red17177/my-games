/* ==========================================================================
   《奶蛙危机》核心数值配置表 (js/config.js)
   挂载于 window.CrisisConfig，零依赖原生脚本
   ========================================================================== */

(function (global) {
  'use strict';

  var WORLD = {
    width: 2000,
    height: 1440,
    tileSize: 40,
    cols: 50,
    rows: 36,
    borderThickness: 40
  };

  var AUDIO_PATHS = {
    finaleLaugh: '../laughing-naiwa/assets/finale-laugh.mp3',
    kangarooWave: '../naiwa-trial/assets/kangaroo-wave.mp3'
  };

  var PLAYER = {
    radius: 20,
    maxHp: 130,
    speed: 255,
    rollSpeed: 640,
    rollDuration: 0.24,
    rollCooldown: 1.35,
    rollInvuln: 0.28,
    hitInvuln: 0.55,
    pickupRadius: 72,
    magnetRadius: 155,
    autoAimRange: 640
  };

  var COMBO = {
    decaySec: 4.2,
    tiers: [
      { min: 0, mult: 1.0, dmgBonus: 0.00, label: '×1.0' },
      { min: 6, mult: 1.25, dmgBonus: 0.04, label: '×1.25' },
      { min: 15, mult: 1.5, dmgBonus: 0.08, label: '×1.5' },
      { min: 28, mult: 2.0, dmgBonus: 0.12, label: '×2.0' },
      { min: 45, mult: 2.5, dmgBonus: 0.16, label: '×2.5' },
      { min: 70, mult: 3.0, dmgBonus: 0.22, label: '×3.0' },
      { min: 105, mult: 4.0, dmgBonus: 0.28, label: '×4.0' }
    ]
  };

  // =========================================================================
  // 升级经验曲线铁律：
  // 小怪经验仅 4~10，而升级经验从 60 起陡峭成长（第 3 轮后光刷小怪几乎升不动），
  // 击败每轮阶段 Boss 发放 100%~160% 当前级巨额经验核 + 解锁武器/补给箱！
  // =========================================================================
  var EXP_TABLE = [
    60,    // LV 1 -> 2
    140,   // LV 2 -> 3
    280,   // LV 3 -> 4
    520,   // LV 4 -> 5
    900,   // LV 5 -> 6
    1450,  // LV 6 -> 7
    2200,  // LV 7 -> 8
    3200,  // LV 8 -> 9
    4500,  // LV 9 -> 10
    6200,  // LV 10 -> 11
    8400,  // LV 11 -> 12
    11200  // LV 12 -> 13
  ];

  function getExpForLevel(level) {
    var lv = Math.max(1, Math.floor(level || 1));
    if (lv - 1 < EXP_TABLE.length) {
      return EXP_TABLE[lv - 1];
    }
    var extra = lv - EXP_TABLE.length;
    return EXP_TABLE[EXP_TABLE.length - 1] + extra * 3400 + extra * extra * 420;
  }

  // =========================================================================
  // 7 把零食 / 珍珠武器配置
  // =========================================================================
  var WEAPON_ORDER = [
    'pearl_pistol',
    'pearl_uzi',
    'popcorn_shotgun',
    'cola_barrel',
    'chip_grenade',
    'pudding_wall',
    'milkshake_rail'
  ];

  var WEAPONS = {
    pearl_pistol: {
      id: 'pearl_pistol',
      slot: 1,
      key: '1',
      name: '珍珠手枪',
      shortName: '珍珠枪',
      icon: '🧋',
      desc: '无限弹药，单发高准度珍珠弹，稳定点杀与引爆可乐罐。',
      type: 'projectile',
      unlockedByDefault: true,
      unlockWave: 0,
      infiniteAmmo: true,
      startAmmo: Infinity,
      maxAmmo: Infinity,
      crateAmmo: 0,
      damage: 38,
      cooldown: 0.24,
      projectileSpeed: 880,
      projectileRadius: 6,
      spread: 0.025,
      range: 920,
      knockback: 95,
      staggerSec: 0.04,
      pierce: 0,
      ignoresCover: false,
      autoFire: true,
      color: '#2b1b12',
      glowColor: '#ffd447'
    },
    pearl_uzi: {
      id: 'pearl_uzi',
      slot: 2,
      key: '2',
      name: '连射珍珠机枪',
      shortName: '珍珠机枪',
      icon: '🫧',
      desc: '0.085s 极速泼水压制，附带微硬直打断冲锋怪。',
      type: 'projectile',
      unlockedByDefault: false,
      unlockWave: 1,
      infiniteAmmo: false,
      startAmmo: 160,
      maxAmmo: 280,
      crateAmmo: 95,
      damage: 22,
      cooldown: 0.085,
      projectileSpeed: 940,
      projectileRadius: 5,
      spread: 0.095,
      range: 820,
      knockback: 46,
      staggerSec: 0.14,
      pierce: 0,
      ignoresCover: false,
      autoFire: true,
      color: '#3f2213',
      glowColor: '#ffe07d'
    },
    popcorn_shotgun: {
      id: 'popcorn_shotgun',
      slot: 3,
      key: '3',
      name: '爆米花霰弹',
      shortName: '爆米花',
      icon: '🍿',
      desc: '扇形 6 发焦糖爆米花近战爆发，强击退瞬间清开怪墙。',
      type: 'shotgun',
      unlockedByDefault: false,
      unlockWave: 2,
      infiniteAmmo: false,
      startAmmo: 42,
      maxAmmo: 76,
      crateAmmo: 22,
      damage: 28,
      pellets: 6,
      cooldown: 0.58,
      projectileSpeed: 760,
      projectileRadius: 7,
      spread: 0.44,
      range: 430,
      knockback: 265,
      staggerSec: 0.18,
      pierce: 0,
      ignoresCover: false,
      autoFire: true,
      color: '#fff4c2',
      glowColor: '#f59e0b'
    },
    cola_barrel: {
      id: 'cola_barrel',
      slot: 4,
      key: '4',
      name: '高压可乐罐',
      shortName: '可乐罐',
      icon: '🥫',
      desc: '放置阻挡怪群，被子弹或 Boss 炮弹打爆触发 210px 巨型连锁汽水轰爆！',
      type: 'place_barrel',
      unlockedByDefault: false,
      unlockWave: 3,
      infiniteAmmo: false,
      startAmmo: 10,
      maxAmmo: 18,
      crateAmmo: 5,
      damage: 250,
      explosionRadius: 210,
      cooldown: 0.62,
      placeRange: 120,
      barrelRadius: 24,
      barrelHp: 35,
      selfDamageRatio: 0.15,
      maxSelfDamage: 22,
      knockback: 460,
      chainDelay: 0.09,
      ignoresCover: false,
      autoFire: false,
      color: '#ef4444',
      glowColor: '#fb923c'
    },
    chip_grenade: {
      id: 'chip_grenade',
      slot: 5,
      key: '5',
      name: '脆片手雷',
      shortName: '脆片雷',
      icon: '🥔',
      desc: '抛物线无视可乐罐与牛奶盒掩体，落地 160px 酥脆爆破！',
      type: 'grenade',
      unlockedByDefault: false,
      unlockWave: 4,
      infiniteAmmo: false,
      startAmmo: 16,
      maxAmmo: 30,
      crateAmmo: 8,
      damage: 180,
      explosionRadius: 160,
      cooldown: 0.70,
      minRange: 110,
      maxRange: 520,
      flightTime: 0.56,
      arcHeight: 112,
      knockback: 310,
      ignoresCover: true,
      autoFire: false,
      color: '#fbbf24',
      glowColor: '#f97316'
    },
    pudding_wall: {
      id: 'pudding_wall',
      slot: 6,
      key: '6',
      name: '焦糖布丁墙',
      shortName: '布丁墙',
      icon: '🍮',
      desc: 'Q 弹可爱焦糖方墙，独立耐久可卡怪流并硬抗 Boss 炮弹！',
      type: 'place_wall',
      unlockedByDefault: false,
      unlockWave: 5,
      infiniteAmmo: false,
      startAmmo: 8,
      maxAmmo: 14,
      crateAmmo: 4,
      cooldown: 0.72,
      placeRange: 122,
      wallLong: 92,
      wallShort: 38,
      wallHp: 420,
      maxActiveWalls: 6,
      bounceForce: 150,
      ignoresCover: false,
      autoFire: false,
      color: '#fde047',
      glowColor: '#b45309'
    },
    milkshake_rail: {
      id: 'milkshake_rail',
      slot: 7,
      key: '7',
      name: '奶昔激光炮',
      shortName: '奶昔炮',
      icon: '🥤',
      desc: '贯穿整条直线与所有掩体的超高伤冰沙光束，一炮串烧整队怪！',
      type: 'railgun',
      unlockedByDefault: false,
      unlockWave: 6,
      infiniteAmmo: false,
      startAmmo: 18,
      maxAmmo: 32,
      crateAmmo: 8,
      damage: 225,
      cooldown: 0.95,
      beamLength: 1120,
      beamWidth: 26,
      beamDuration: 0.24,
      knockback: 230,
      staggerSec: 0.22,
      pierce: 999,
      ignoresCover: true,
      autoFire: true,
      color: '#f472b6',
      glowColor: '#38bdf8'
    }
  };

  // =========================================================================
  // 4 种高伤小怪（单只经验严格限定 4 ~ 10）
  // =========================================================================
  var MOBS = {
    daidai_frog: {
      id: 'daidai_frog',
      spriteId: 'daidai_frog',
      name: '呆呆奶蛙',
      hp: 62,
      damage: 16,
      speed: 128,
      radius: 20,
      exp: 4,
      score: 30,
      attackType: 'melee',
      attackRange: 30,
      attackCooldown: 0.85,
      mass: 1.0
    },
    milk_elephant: {
      id: 'milk_elephant',
      spriteId: 'milk_elephant',
      name: '小奶象',
      hp: 158,
      damage: 25,
      speed: 92,
      radius: 27,
      exp: 8,
      score: 65,
      attackType: 'charger',
      chargeRange: 260,
      chargeSpeed: 245,
      attackCooldown: 2.6,
      mass: 2.3
    },
    pterosaur: {
      id: 'pterosaur',
      spriteId: 'pterosaur',
      name: '奶蛙翼龙',
      hp: 80,
      damage: 20,
      speed: 160,
      radius: 21,
      exp: 6,
      score: 50,
      attackType: 'ranged',
      attackRange: 340,
      projectileSpeed: 370,
      attackCooldown: 2.0,
      mass: 0.9
    },
    archaeopteryx: {
      id: 'archaeopteryx',
      spriteId: 'archaeopteryx',
      name: '奶蛙始祖鸟',
      hp: 114,
      damage: 23,
      speed: 138,
      radius: 23,
      exp: 10,
      score: 80,
      attackType: 'burst_ranged',
      attackRange: 390,
      projectileSpeed: 420,
      attackCooldown: 2.2,
      mass: 1.2
    }
  };

  // =========================================================================
  // 阶段 Boss 档案（对应 10 张图角色 + 终局三巨头）
  // =========================================================================
  var BOSSES = {
    boss_elephant_king: {
      id: 'boss_elephant_king',
      spriteId: 'milk_elephant',
      name: '奶象王',
      title: '第 1 轮 Boss · 奶象王',
      hp: 1150,
      damage: 28,
      speed: 106,
      radius: 44,
      score: 1200,
      expRatio: 1.15,
      unlockWeapon: 'pearl_uzi',
      crown: true,
      mass: 7.5,
      skills: ['charge', 'stomp_ring'],
      desc: '重蹄冲锋 + 奶浪震荡环，善用可乐罐挡路！'
    },
    boss_triceratops: {
      id: 'boss_triceratops',
      spriteId: 'triceratops',
      name: '奶蛙三角龙',
      title: '第 2 轮 Boss · 奶蛙三角龙',
      hp: 1650,
      damage: 32,
      speed: 116,
      radius: 46,
      score: 1600,
      expRatio: 1.20,
      unlockWeapon: 'popcorn_shotgun',
      mass: 8.5,
      skills: ['horn_dash', 'triple_shell'],
      desc: '三连角冲刺与扇形炮弹，绕开直线走位！'
    },
    boss_pterosaur_king: {
      id: 'boss_pterosaur_king',
      spriteId: 'pterosaur',
      name: '奶蛙翼龙王',
      title: '第 3 轮 Boss · 奶蛙翼龙王',
      hp: 2100,
      damage: 30,
      speed: 152,
      radius: 42,
      score: 2100,
      expRatio: 1.25,
      unlockWeapon: 'cola_barrel',
      crown: true,
      mass: 6.2,
      skills: ['swoop', 'feather_fan'],
      desc: '高速俯冲 + 弹幕轰炸，引爆场中可乐罐重创它！'
    },
    boss_laughing_debut: {
      id: 'boss_laughing_debut',
      spriteId: 'laughing_naiwa',
      name: '大笑奶蛙（初登场）',
      title: '第 4 轮 Boss · 大笑奶蛙初登场',
      hp: 2800,
      damage: 34,
      speed: 126,
      radius: 48,
      score: 3000,
      expRatio: 1.35,
      unlockWeapon: 'chip_grenade',
      playLaughAudio: true,
      mass: 9.0,
      skills: ['laugh_nova', 'belly_leap', 'cola_cannon'],
      desc: '魔性前仰后合狂笑震荡波，听到笑声快翻滚！'
    },
    boss_stegosaurus: {
      id: 'boss_stegosaurus',
      spriteId: 'stegosaurus',
      name: '奶蛙剑龙',
      title: '第 5 轮 Boss · 奶蛙剑龙',
      hp: 3400,
      damage: 36,
      speed: 112,
      radius: 48,
      score: 3500,
      expRatio: 1.30,
      unlockWeapon: 'pudding_wall',
      mass: 9.5,
      skills: ['plate_barrage', 'tail_slam'],
      desc: '背甲尖刺齐射与重尾震击，用脆片雷隔墙消耗！'
    },
    boss_ankylosaurus: {
      id: 'boss_ankylosaurus',
      spriteId: 'ankylosaurus',
      name: '奶蛙甲龙',
      title: '第 6 轮 Boss · 奶蛙甲龙',
      hp: 4100,
      damage: 38,
      speed: 108,
      radius: 50,
      score: 4200,
      expRatio: 1.40,
      unlockWeapon: 'milkshake_rail',
      mass: 11.0,
      skills: ['armor_roll', 'shell_ring'],
      desc: '重甲滚球撞击 + 环形弹幕，摆布丁墙拦截滚冲！'
    },
    boss_archaeopteryx_king: {
      id: 'boss_archaeopteryx_king',
      spriteId: 'archaeopteryx',
      name: '奶蛙始祖鸟王',
      title: '第 7 轮 Boss · 奶蛙始祖鸟王',
      hp: 4700,
      damage: 36,
      speed: 162,
      radius: 44,
      score: 5000,
      expRatio: 1.40,
      unlockWeapon: null,
      crown: true,
      mass: 7.0,
      skills: ['dart_storm', 'blink_swoop'],
      desc: '高速闪袭与羽毛箭风暴，奶昔激光炮正面贯穿！'
    },
    boss_mammoth: {
      id: 'boss_mammoth',
      spriteId: 'mammoth',
      name: '奶蛙猛犸象',
      title: '第 8 轮 Boss · 奶蛙猛犸象',
      hp: 5800,
      damage: 42,
      speed: 110,
      radius: 54,
      score: 6200,
      expRatio: 1.45,
      unlockWeapon: null,
      mass: 13.0,
      skills: ['frost_cannon', 'mammoth_stampede', 'stomp_ring'],
      desc: '冰霜炮弹与泰山冲撞，连锁引爆高压可乐罐！'
    },
    boss_laughing_finale: {
      id: 'boss_laughing_finale',
      spriteId: 'laughing_naiwa',
      name: '大笑奶蛙（终局回归）',
      title: '第 10 轮终极 Boss · 大笑奶蛙回归',
      hp: 7600,
      damage: 42,
      speed: 138,
      radius: 54,
      score: 10000,
      expRatio: 1.60,
      unlockWeapon: null,
      playLaughAudio: true,
      enragedAudio: true,
      mass: 12.0,
      skills: ['laugh_nova', 'belly_leap', 'cola_cannon', 'radial_laugh_storm'],
      desc: '携手河马与袋鼠总决战！击溃三兄弟赢得广场大胜利！'
    },
    boss_hippo: {
      id: 'boss_hippo',
      spriteId: 'hippo',
      name: '橘子河马',
      title: '终局护法 · 橘子河马',
      hp: 3900,
      damage: 38,
      speed: 142,
      radius: 44,
      score: 4000,
      expRatio: 0.45,
      unlockWeapon: null,
      mass: 9.5,
      skills: ['orange_bomb', 'water_cannon', 'hippo_rush'],
      desc: '投掷头顶小橘子爆裂炮弹 + 大嘴水压冲击炮 + 短距离重装冲撞！'
    },
    boss_daishu: {
      id: 'boss_daishu',
      spriteId: 'kangaroo',
      name: '袋鼠',
      title: '终局护法 · 袋鼠',
      hp: 3600,
      damage: 34,
      speed: 148,
      radius: 40,
      score: 4000,
      expRatio: 0.45,
      unlockWeapon: null,
      playKangarooOnHit: true,
      mass: 8.0,
      skills: ['sonic_wave', 'hop_slam'],
      desc: '高跃重拳 + 招牌袋鼠音波，切勿硬吃音波正面！'
    }
  };

  // =========================================================================
  // 10 轮波次剧本
  // =========================================================================
  var WAVES = [
    {
      wave: 1,
      title: '零食广场遇袭',
      subtitle: '清场热身，迎接 Boss 1 奶象王！',
      mobCount: 16,
      spawnInterval: 1.15,
      maxConcurrent: 11,
      hpMult: 1.0,
      dmgMult: 1.0,
      pool: [
        { id: 'daidai_frog', weight: 72 },
        { id: 'milk_elephant', weight: 28 }
      ],
      bossIds: ['boss_elephant_king'],
      clearExpRatio: 1.15,
      unlockWeapon: 'pearl_uzi'
    },
    {
      wave: 2,
      title: '脆片角斗场',
      subtitle: '翼龙加入战局，Boss 2 奶蛙三角龙逼近！',
      mobCount: 22,
      spawnInterval: 1.02,
      maxConcurrent: 14,
      hpMult: 1.14,
      dmgMult: 1.05,
      pool: [
        { id: 'daidai_frog', weight: 50 },
        { id: 'milk_elephant', weight: 26 },
        { id: 'pterosaur', weight: 24 }
      ],
      bossIds: ['boss_triceratops'],
      clearExpRatio: 1.20,
      unlockWeapon: 'popcorn_shotgun'
    },
    {
      wave: 3,
      title: '汽水空袭警报',
      subtitle: '始祖鸟登场，Boss 3 奶蛙翼龙王盘旋俯冲！',
      mobCount: 26,
      spawnInterval: 0.94,
      maxConcurrent: 16,
      hpMult: 1.28,
      dmgMult: 1.10,
      pool: [
        { id: 'daidai_frog', weight: 36 },
        { id: 'milk_elephant', weight: 20 },
        { id: 'pterosaur', weight: 26 },
        { id: 'archaeopteryx', weight: 18 }
      ],
      bossIds: ['boss_pterosaur_king'],
      clearExpRatio: 1.25,
      unlockWeapon: 'cola_barrel'
    },
    {
      wave: 4,
      title: '魔性笑声回荡',
      subtitle: '警惕！大笑奶蛙初登场！',
      mobCount: 30,
      spawnInterval: 0.88,
      maxConcurrent: 18,
      hpMult: 1.44,
      dmgMult: 1.16,
      pool: [
        { id: 'daidai_frog', weight: 34 },
        { id: 'milk_elephant', weight: 22 },
        { id: 'pterosaur', weight: 22 },
        { id: 'archaeopteryx', weight: 22 }
      ],
      bossIds: ['boss_laughing_debut'],
      clearExpRatio: 1.35,
      unlockWeapon: 'chip_grenade'
    },
    {
      wave: 5,
      title: '焦糖背刺阵线',
      subtitle: '全怪齐出，迎战 Boss 5 奶蛙剑龙！',
      mobCount: 34,
      spawnInterval: 0.82,
      maxConcurrent: 20,
      hpMult: 1.62,
      dmgMult: 1.22,
      pool: [
        { id: 'daidai_frog', weight: 28 },
        { id: 'milk_elephant', weight: 26 },
        { id: 'pterosaur', weight: 22 },
        { id: 'archaeopteryx', weight: 24 }
      ],
      bossIds: ['boss_stegosaurus'],
      clearExpRatio: 1.30,
      unlockWeapon: 'pudding_wall'
    },
    {
      wave: 6,
      title: '重甲碾压风暴',
      subtitle: '重装来袭，Boss 6 奶蛙甲龙登场！',
      mobCount: 38,
      spawnInterval: 0.78,
      maxConcurrent: 22,
      hpMult: 1.82,
      dmgMult: 1.28,
      pool: [
        { id: 'daidai_frog', weight: 24 },
        { id: 'milk_elephant', weight: 30 },
        { id: 'pterosaur', weight: 22 },
        { id: 'archaeopteryx', weight: 24 }
      ],
      bossIds: ['boss_ankylosaurus'],
      clearExpRatio: 1.40,
      unlockWeapon: 'milkshake_rail'
    },
    {
      wave: 7,
      title: '羽箭疾风突袭',
      subtitle: '全武器集齐！Boss 7 奶蛙始祖鸟王降临！',
      mobCount: 42,
      spawnInterval: 0.72,
      maxConcurrent: 24,
      hpMult: 2.04,
      dmgMult: 1.34,
      pool: [
        { id: 'daidai_frog', weight: 22 },
        { id: 'milk_elephant', weight: 22 },
        { id: 'pterosaur', weight: 26 },
        { id: 'archaeopteryx', weight: 30 }
      ],
      bossIds: ['boss_archaeopteryx_king'],
      clearExpRatio: 1.40,
      unlockWeapon: null
    },
    {
      wave: 8,
      title: '极寒奶霜压境',
      subtitle: '重装巨兽出动，Boss 8 奶蛙猛犸象踏平广场！',
      mobCount: 46,
      spawnInterval: 0.68,
      maxConcurrent: 26,
      hpMult: 2.28,
      dmgMult: 1.40,
      pool: [
        { id: 'daidai_frog', weight: 20 },
        { id: 'milk_elephant', weight: 32 },
        { id: 'pterosaur', weight: 22 },
        { id: 'archaeopteryx', weight: 26 }
      ],
      bossIds: ['boss_mammoth'],
      clearExpRatio: 1.45,
      unlockWeapon: null
    },
    {
      wave: 9,
      title: '精英围城大考',
      subtitle: '四路精英大军疯狂合围，撑过围城获巨额经验核与满弹补给！',
      mobCount: 56,
      spawnInterval: 0.56,
      maxConcurrent: 30,
      hpMult: 2.55,
      dmgMult: 1.46,
      eliteChance: 0.34,
      isSiegeWave: true,
      pool: [
        { id: 'daidai_frog', weight: 24 },
        { id: 'milk_elephant', weight: 28 },
        { id: 'pterosaur', weight: 24 },
        { id: 'archaeopteryx', weight: 24 }
      ],
      bossIds: [],
      clearExpRatio: 1.50,
      unlockWeapon: null
    },
    {
      wave: 10,
      title: '终极狂笑总决战',
      subtitle: '大笑奶蛙回归 + 河马 + 袋鼠三兄弟齐聚！决胜零食广场！',
      mobCount: 28,
      spawnInterval: 0.92,
      maxConcurrent: 20,
      hpMult: 2.65,
      dmgMult: 1.50,
      eliteChance: 0.22,
      isFinalWave: true,
      pool: [
        { id: 'daidai_frog', weight: 30 },
        { id: 'milk_elephant', weight: 24 },
        { id: 'pterosaur', weight: 23 },
        { id: 'archaeopteryx', weight: 23 }
      ],
      bossIds: ['boss_laughing_finale', 'boss_hippo', 'boss_daishu'],
      clearExpRatio: 1.60,
      unlockWeapon: null
    }
  ];

  // =========================================================================
  // 升级三选一词条池
  // =========================================================================
  var UPGRADES = [
    {
      id: 'sugar_overdrive',
      name: '全糖火力增幅',
      tag: '伤害 +18%',
      icon: '🍬',
      desc: '所有零食武器与爆炸伤害提升 18%。',
      maxStacks: 6
    },
    {
      id: 'rapid_straw',
      name: '加粗吸管连射',
      tag: '射速 +15%',
      icon: '🧋',
      desc: '全武器射击与放置冷却缩减 15%。',
      maxStacks: 5
    },
    {
      id: 'soda_pressure',
      name: '高压汽水罐装',
      tag: '爆破 +20%',
      icon: '💥',
      desc: '可乐炸弹罐与脆片手雷的爆炸范围与威力提升 20%。',
      maxStacks: 4
    },
    {
      id: 'cream_armor',
      name: '厚奶盖护体',
      tag: '生命 +35 & 回血',
      icon: '🥛',
      desc: '最大生命值 +35，并立刻恢复 50 点生命值。',
      maxStacks: 6
    },
    {
      id: 'agile_roll',
      name: '焦糖滑步',
      tag: '移速 +12% / 翻滚更快',
      icon: '💨',
      desc: '移动速度 +12%，翻滚冷却缩减 18%。',
      maxStacks: 4
    },
    {
      id: 'snack_pouch',
      name: '超大零食背包',
      tag: '弹药上限 +30% & 补弹',
      icon: '🎒',
      desc: '所有有限弹药上限 +30%，并立刻补充 45% 弹药。',
      maxStacks: 4
    },
    {
      id: 'caramel_crit',
      name: '焦糖暴击弹',
      tag: '暴击率 +14%',
      icon: '⚡',
      desc: '暴击率 +14%，暴击造成 175% 酥脆伤害。',
      maxStacks: 4
    },
    {
      id: 'pearl_pierce',
      name: '硬化珍珠弹芯',
      tag: '子弹穿透 +1',
      icon: '🔮',
      desc: '珍珠手枪、机枪与爆米花弹丸可额外穿透 1 名敌人。',
      maxStacks: 2
    },
    {
      id: 'elastic_pudding',
      name: '双倍Q弹布丁',
      tag: '布丁耐久 +45% & 击退',
      icon: '🍮',
      desc: '焦糖布丁路障耐久 +45%，全武器击退力度 +22%。',
      maxStacks: 3
    },
    {
      id: 'sweet_recovery',
      name: '连击回甘',
      tag: '高连击回血',
      icon: '🍓',
      desc: '每达成 15 次连击恢复 8 点生命，并延长连击维持时间。',
      maxStacks: 3
    }
  ];

  // =========================================================================
  // 地图动态刷新参数
  // =========================================================================
  var MAP_SPAWNS = {
    maxMapBarrels: 8,
    initialMapBarrels: 6,
    barrelRespawnInterval: 9.5,
    maxPickups: 5,
    supplySpawnInterval: 14.0
  };

  global.CrisisConfig = {
    GAME_ID: 'naiwa-crisis',
    WORLD: WORLD,
    AUDIO_PATHS: AUDIO_PATHS,
    PLAYER: PLAYER,
    COMBO: COMBO,
    EXP_TABLE: EXP_TABLE,
    getExpForLevel: getExpForLevel,
    WEAPON_ORDER: WEAPON_ORDER,
    WEAPONS: WEAPONS,
    MOBS: MOBS,
    BOSSES: BOSSES,
    WAVES: WAVES,
    UPGRADES: UPGRADES,
    MAP_SPAWNS: MAP_SPAWNS
  };
})(window);
