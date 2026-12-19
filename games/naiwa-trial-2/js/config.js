/* ==========================================================================
   《奶蛙的试炼 修仙版》核心配置表 (js/config.js)
   - 全面超越第一部体量：
     * 8 种修仙主动法宝 + 6 种飞升超武 + 6 种修仙心法 + 5 大上古仙宝遗物
     * 8 大宗门妖王小 Boss + 5 大秘境中立灵兽 + 双形态奶蛙剑尊 + 隐藏真结局「鸿蒙奶道祖」
     * 3 档可击破仙侠宝箱（青铜丹匣 / 碧玉仙箱 / 紫金道藏箱）+ 急救丹/吸灵符/天雷符
   - 前期经验曲线依然克制，避免开局频繁弹窗打断御剑手感；所有数值集中便于后续精调
   ========================================================================== */

(function (global) {
  'use strict';

  var WORLD = {
    width: 7200,
    height: 7200,
    centerX: 3600,
    centerY: 3600,
    border: 100
  };

  // 稳健克制的经验曲线：前期放缓升级节奏，避免开局 90 秒速升十余级
  function getExpToNextLevel(level) {
    var lv = Math.max(1, Math.floor(level));
    if (lv <= 5) {
      return Math.round(135 + (lv - 1) * 95 + (lv - 1) * (lv - 1) * 20);
    }
    if (lv <= 15) {
      var d = lv - 5;
      return Math.round(835 + d * 150 + Math.pow(d, 1.48) * 22);
    }
    var k = lv - 15;
    return Math.round(3000 + k * 320 + Math.pow(k, 1.72) * 36);
  }

  var REALMS = [
    { minLv: 1,  name: '炼气一层' },
    { minLv: 3,  name: '炼气圆满' },
    { minLv: 5,  name: '筑基初期' },
    { minLv: 8,  name: '筑基圆满' },
    { minLv: 11, name: '金丹大道' },
    { minLv: 14, name: '元婴出窍' },
    { minLv: 18, name: '化神剑尊' },
    { minLv: 22, name: '渡劫飞升' },
    { minLv: 26, name: '大罗剑仙' }
  ];

  function getRealmName(lv) {
    var out = REALMS[0].name;
    for (var i = 0; i < REALMS.length; i++) {
      if (lv >= REALMS[i].minLv) out = REALMS[i].name;
    }
    return out;
  }

  var PLAYER = {
    radius: 18,
    maxHp: 155,
    speed: 250,
    pickupRadius: 98,
    hitInvuln: 0.48,
    intentMax: 100
  };

  // 8 种修仙主动法宝 + 6 种满级飞升超武（完全区隔第一部）
  var WEAPONS = {
    flying_sword: {
      id: 'flying_sword',
      name: '本命青锋剑阵',
      evolvedName: '诛仙十二剑轮',
      evolvePassive: 'sword_heart',
      icon: '⚔️',
      maxLv: 5,
      isStarter: true,
      desc: '传统青锋大宝剑环绕护体斩妖，贴身斩击(≤140px)触发「剑心共鸣」+24%伤与+40%剑意！',
      evolveDesc: '双层内外十二巨剑高速绞杀，贴脸双环共鸣爆发拉满，并周期自动飞刺强敌！'
    },
    taiji_seal: {
      id: 'taiji_seal',
      name: '太极镇魔印',
      evolvedName: '翻天八卦神印',
      evolvePassive: 'earth_body',
      icon: '☯️',
      maxLv: 5,
      desc: '锁定怪群最密集处镇落金色八卦巨印，高额范围伤害并眩晕减速。',
      evolveDesc: '镇落后留下持续聚怪镇压的巨型太极阵！'
    },
    spirit_chain: {
      id: 'spirit_chain',
      name: '锁妖灵链',
      evolvedName: '九霄缚龙雷链',
      evolvePassive: 'thunder_root',
      icon: '⛓️',
      maxLv: 5,
      desc: '金光符链将多名敌人首尾串联并共享伤害，配合飞剑一扫连锁爆杀。',
      evolveDesc: '锁链间持续炸裂紫霄天雷折线，高频麻痹并大幅增伤！'
    },
    alchemy_cannon: {
      id: 'alchemy_cannon',
      name: '赤焰丹炉炮',
      evolvedName: '焚天九品丹莲',
      evolvePassive: 'flame_core',
      icon: '🔥',
      maxLv: 5,
      desc: '抛射三昧丹火弹，落地炸开持续灼烧的丹火莲池，封路烧烤 Boss。',
      evolveDesc: '丹火绽放九品赤金火莲，周期向四周爆射烈焰花瓣波！'
    },
    qiankun_ring: {
      id: 'qiankun_ring',
      name: '紫金乾坤圈',
      evolvedName: '混天乾坤双轮',
      evolvePassive: 'wind_step',
      icon: '⭕',
      maxLv: 5,
      desc: '掷出高速旋转的炽焰紫金乾坤圈，在视野与妖群间反复弹射割草。',
      evolveDesc: '化作带炽焰拖尾的混天双轮，极速连环弹射并引爆火焰冲击！'
    },
    soul_banner: {
      id: 'soul_banner',
      name: '招魂镇魔幡',
      evolvedName: '万魂青莲仙幡',
      evolvePassive: 'spirit_absorb',
      icon: '🚩',
      maxLv: 5,
      desc: '插地展开镇魔灵幡(同场1面)，唤出追踪青光剑灵并在阵内提供稳健增伤光环。',
      evolveDesc: '仙幡范围大增，三连追踪青莲剑灵并在阵内提供 +20% 阵地增伤！'
    },
    bamboo_prison: {
      id: 'bamboo_prison',
      name: '青竹剑牢',
      icon: '🎋',
      maxLv: 5,
      desc: '在强敌周围升起青竹剑柱连成激光剑网，持续切割并减速围困。'
    },
    spirit_gourd: {
      id: 'spirit_gourd',
      name: '阴阳聚灵葫',
      icon: '🏺',
      maxLv: 5,
      desc: '旋涡吸拢周围残血小怪，蓄满后喷吐高穿透阴阳灵气冲击波。'
    }
  };

  // 6 种修仙心法被动（对应 6 大飞升超武）
  var PASSIVES = {
    sword_heart:   { id: 'sword_heart',   name: '剑心通明',   icon: '💠', maxLv: 5, desc: '全法宝伤害 +10%（高叠加软上限），可助「本命青锋剑阵」飞升合成。' },
    earth_body:    { id: 'earth_body',    name: '厚土道体',   icon: '🛡️', maxLv: 5, desc: '最大生命 +30 并回复 28 血量，贴脸容错更稳，可助「太极镇魔印」飞升合成。' },
    thunder_root:  { id: 'thunder_root',  name: '九霄雷灵根', icon: '⚡', maxLv: 5, desc: '冷却 -7%（下限 62%）、剑意积攒 +16%，可助「锁妖灵链」飞升合成。' },
    wind_step:     { id: 'wind_step',     name: '御风身法',   icon: '🍃', maxLv: 5, desc: '移速 +9%，踏冰与绕桩更丝滑，可助「紫金乾坤圈」飞升合成。' },
    spirit_absorb: { id: 'spirit_absorb', name: '聚灵心法',   icon: '🔮', maxLv: 5, desc: '拾取范围 +28%、经验 +12%，可助「招魂镇魔幡」飞升合成。' },
    flame_core:    { id: 'flame_core',    name: '离火丹心',   icon: '☀️', maxLv: 5, desc: '全法宝暴击率 +6%（上限 50%）、范围 +10%，可助「赤焰丹炉炮」飞升合成。' }
  };

  // 5 大上古仙宝遗物（击破秘境中立灵兽永久掉落）
  var RELICS = {
    relic_bell:    { id: 'relic_bell',    name: '东皇混沌钟', icon: '🔔', desc: '每 8.5 秒震出金色钟波，粉碎周围敌方弹幕并击退群怪！' },
    relic_ginseng: { id: 'relic_ginseng', name: '长生灵果露', icon: '🌿', desc: '永久生命上限 +20%，并持续每秒回复生命值！' },
    relic_toad:    { id: 'relic_toad',    name: '招财聚宝盆', icon: '🪙', desc: '灵珠吸取范围 +60%，每 9 秒在身旁凝结高额金元宝！' },
    relic_yinyang: { id: 'relic_yinyang', name: '太极两仪图', icon: '☯️', desc: '每 10 秒阴阳轮转：阳态暴击 +18%，阴态剑速 +20%、冷却 -14%！' },
    relic_monkey:  { id: 'relic_monkey',  name: '定海如意金箍', icon: '🪄', desc: '每 6 秒召唤巨型金箍棒虚影横扫大范围扇形妖群！' }
  };

  // 5 大秘境中立灵兽（固定散落在 7200×7200 五行秘境，和平游荡，击破掉落专属上古仙宝）
  var NEUTRAL_BEASTS = [
    { id: 'neutral_bell',    name: '青铜镇妖钟灵', relicId: 'relic_bell',    x: 1860, y: 1640, hp: 4000, radius: 36, speed: 74,  dmg: 24, exp: 240, score: 850 },
    { id: 'neutral_ginseng', name: '千年人参果仙', relicId: 'relic_ginseng', x: 2880, y: 2740, hp: 3400, radius: 34, speed: 86,  dmg: 22, exp: 220, score: 800 },
    { id: 'neutral_toad',    name: '聚宝金蟾尊者', relicId: 'relic_toad',    x: 5420, y: 1680, hp: 4600, radius: 38, speed: 78,  dmg: 25, exp: 280, score: 920 },
    { id: 'neutral_yinyang', name: '太极阴阳双鱼', relicId: 'relic_yinyang', x: 1780, y: 5380, hp: 5400, radius: 40, speed: 100, dmg: 26, exp: 280, score: 950 },
    { id: 'neutral_monkey',  name: '镇山石猴大圣', relicId: 'relic_monkey',  x: 4920, y: 4860, hp: 6800, radius: 45, speed: 116, dmg: 30, exp: 340, score: 1150 }
  ];

  // 8 位概念图宗门妖王小 Boss 时间轴（覆盖 00:45 ~ 06:00，血量与伤害随进度阶梯递增）
  var BOSS_TIMELINE = [
    { time: 45,  id: 'boss_lion',           name: '镇魔金狮护法', tag: '护法妖王', sub: '小心狮子吼震天波与金刚跃扑！', hp: 2400,  speed: 126, radius: 48, dmg: 22, exp: 260, score: 650 },
    { time: 90,  id: 'boss_cauldron',       name: '炼丹青铜鼎魔', tag: '丹炉魔灵', sub: '喷吐丹火陨星留灼烧池并炼傀！', hp: 4200,  speed: 98,  radius: 52, dmg: 25, exp: 360, score: 880 },
    { time: 135, id: 'boss_nine_fox',       name: '九尾妖狐仙姬', tag: '青丘妖仙', sub: '青焰鬼火折线追击与桃花魅惑阵！', hp: 6500,  speed: 134, radius: 46, dmg: 28, exp: 460, score: 1120 },
    { time: 180, id: 'boss_jiangshi',       name: '镇尸符箓道长', tag: '古宗道傀', sub: '镇魂黄符雨、尸雷阵与锁魂链！', hp: 9500,  speed: 124, radius: 46, dmg: 31, exp: 560, score: 1350 },
    { time: 225, id: 'boss_pipa_demon',     name: '墨玉琵琶魔姬', tag: '音律魔灵', sub: '月牙音刃、裂帛环与魔音五弦阵！', hp: 13200, speed: 132, radius: 46, dmg: 34, exp: 680, score: 1620 },
    { time: 270, id: 'boss_xuanwu',         name: '玄武镇海巨龟', tag: '镇海神兽', sub: '六角镇海潮、腾蛇毒水与玄甲反震！', hp: 17500, speed: 94,  radius: 56, dmg: 38, exp: 820, score: 1920 },
    { time: 315, id: 'boss_sword_puppet',   name: '寒霜剑傀长老', tag: '镜像剑修', sub: '四极冰剑、万剑陨落与极寒拔剑斩！', hp: 23500, speed: 136, radius: 50, dmg: 42, exp: 960, score: 2250 },
    { time: 360, id: 'boss_vermilion_bird', name: '焚天朱雀炎灵', tag: '离火神禽', sub: '二段炎羽扇、离火俯冲与涅槃日冕！', hp: 31000, speed: 150, radius: 50, dmg: 46, exp: 1120, score: 2650 }
  ];

  // 终极双形态 Boss（07:00 自动降临，或提前踏入东南飞升祭坛惊醒）
  var FINAL_BOSS = {
    time: 420,
    id: 'boss_naiwa_immortal',
    namePhase1: '青莲奶蛙剑尊',
    namePhase2: '九霄雷劫金身奶帝',
    hp: 68000,
    speed: 124,
    radius: 62,
    dmgPhase1: 44,
    dmgPhase2: 54,
    sanctumX: 6040,
    sanctumY: 6040,
    sanctumRadius: 620,
    wakeRadius: 240,
    score: 5600
  };

  // 隐藏真结局 Boss：若击破 ≥2 只中立灵兽后斩杀雷劫金身奶帝，则触发「鸿蒙奶道祖」渡劫弑神战！
  var HIDDEN_BOSS = {
    id: 'boss_chaos_naiwa',
    name: '鸿蒙奶道祖 · 混沌真身',
    tag: '隐藏真结局',
    minRelicsRequired: 2,
    hp: 96000,
    speed: 132,
    radius: 88,
    dmg: 48,
    score: 9999
  };

  // 3 档可击破仙侠宝箱
  var CHEST_TIERS = {
    bronze_box: { id: 'bronze_box', name: '青铜丹匣', hp: 110, radius: 22, color: '#d97706', exp: 70,  score: 120 },
    jade_box:   { id: 'jade_box',   name: '碧玉仙箱', hp: 240, radius: 24, color: '#10b981', exp: 165, score: 260 },
    gold_box:   { id: 'gold_box',   name: '紫金道藏箱', hp: 420, radius: 26, color: '#a855f7', exp: 320, score: 480 }
  };

  global.Trial2Config = {
    WORLD: WORLD,
    PLAYER: PLAYER,
    WEAPONS: WEAPONS,
    PASSIVES: PASSIVES,
    RELICS: RELICS,
    NEUTRAL_BEASTS: NEUTRAL_BEASTS,
    BOSS_TIMELINE: BOSS_TIMELINE,
    FINAL_BOSS: FINAL_BOSS,
    HIDDEN_BOSS: HIDDEN_BOSS,
    CHEST_TIERS: CHEST_TIERS,
    getExpToNextLevel: getExpToNextLevel,
    getRealmName: getRealmName
  };
})(window);
