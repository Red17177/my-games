(function (global) {
  'use strict';

  var WORLD_W = 2200;
  var GROUND_Y = 390;
  var WAVE_INTERVAL = 12.0;
  var SIDE_UNIT_CAP = 70;
  var COUNTER_MULT = 1.45;

  var UNITS = [
    { id: 'mini_naiwa', name: '小奶蛙', cost: 20, hp: 55, atk: 12, spd: 82, range: 26, cd: 0.75, size: 38, tag: '轻甲人海', counters: ['naidan'] },
    { id: 'naidou', name: '奶豆', cost: 35, hp: 70, atk: 18, spd: 128, range: 26, cd: 0.62, size: 36, tag: '高速切后', counters: ['naitu', 'naicha'] },
    { id: 'naishu', name: '奶鼠', cost: 60, hp: 115, atk: 32, spd: 105, range: 28, cd: 0.50, size: 44, tag: '破甲刺客', counters: ['naidan', 'zodiac_ox'] },
    { id: 'naitu', name: '奶兔', cost: 75, hp: 90, atk: 24, spd: 72, range: 195, cd: 1.05, size: 46, ranged: true, tag: '远程齐射', counters: ['mini_naiwa', 'naishu'] },
    { id: 'naishi', name: '奶屎', cost: 80, hp: 150, atk: 20, spd: 68, range: 28, cd: 0.90, size: 44, deathPoison: true, tag: '亡语毒雾', counters: ['naigou', 'mini_naiwa'] },
    { id: 'naicha', name: '奶茶', cost: 120, hp: 130, atk: 34, spd: 64, range: 215, cd: 1.35, size: 50, ranged: true, aoe: 72, tag: 'AOE法师', counters: ['mini_naiwa', 'naidou', 'naitu'] },
    { id: 'naidan', name: '奶蛋', cost: 130, hp: 460, atk: 18, spd: 50, range: 30, cd: 1.15, size: 54, tag: '轮椅重坦', counters: ['naitu', 'naishu'] },
    { id: 'zodiac_ox', name: '奶牛', cost: 200, hp: 420, atk: 52, spd: 86, range: 36, cd: 1.00, size: 64, knockback: 55, tag: '冲撞击退', counters: ['naicha', 'naidan'] },
    { id: 'zodiac_tiger', name: '奶虎', cost: 320, hp: 560, atk: 88, spd: 96, range: 38, cd: 0.72, size: 68, tag: '爆发战神', counters: ['zodiac_ox', 'naishu'] },
    { id: 'sigma_nai', name: '西格玛奶', cost: 500, hp: 1150, atk: 125, spd: 58, range: 48, cd: 1.10, size: 84, aoe: 85, antiKnockback: true, tag: '抗击退巨人', counters: ['zodiac_tiger', 'zodiac_ox', 'naidan'] }
  ];

  // 额外 Boss/敌军特化兵种（关卡 5 后期或自由模式可用）
  var EXTRA_UNITS = {
    naigou: { id: 'naigou', name: '奶狗', cost: 70, hp: 130, atk: 26, spd: 98, range: 28, cd: 0.75, size: 46, tag: '痴迷奶屎' },
    zodiac_dragon: { id: 'zodiac_dragon', name: '奶龙', cost: 480, hp: 1050, atk: 110, spd: 68, range: 140, cd: 1.25, size: 82, ranged: true, aoe: 80, antiKnockback: true, tag: '龙息领主' }
  };

  var UNIT_MAP = {};
  for (var i = 0; i < UNITS.length; i++) UNIT_MAP[UNITS[i].id] = UNITS[i];
  for (var k in EXTRA_UNITS) {
    if (Object.prototype.hasOwnProperty.call(EXTRA_UNITS, k)) UNIT_MAP[k] = EXTRA_UNITS[k];
  }

  var STAGES = [
    { id: 0, name: '1关 草原遭遇战', desc: '小奶蛙与奶豆的轻甲前哨战', castleHp: 1200, enemyStartGold: 100, enemyIncome: 90, pool: ['mini_naiwa', 'naidou', 'naishu'] },
    { id: 1, name: '2关 铁蛋防线', desc: '重甲奶蛋与奶狗领衔固守', castleHp: 1600, enemyStartGold: 140, enemyIncome: 115, pool: ['mini_naiwa', 'naidan', 'naigou', 'naishi'] },
    { id: 2, name: '3关 远程炮火阵', desc: '奶兔齐射与奶茶AOE轰炸', castleHp: 2100, enemyStartGold: 180, enemyIncome: 140, pool: ['naitu', 'naicha', 'naidan', 'naidou'] },
    { id: 3, name: '4关 生肖全明星', desc: 'AI 实时侦测我方阵容换兵反制', castleHp: 2600, enemyStartGold: 220, enemyIncome: 165, adaptive: true, pool: ['naishu', 'naitu', 'naicha', 'zodiac_ox', 'zodiac_tiger'] },
    { id: 4, name: '5关 西格玛终极要塞', desc: '后期派出奶龙与西格玛奶决战', castleHp: 3400, enemyStartGold: 280, enemyIncome: 200, adaptive: true, bossLate: true, pool: ['naidan', 'naicha', 'zodiac_ox', 'zodiac_tiger', 'sigma_nai', 'zodiac_dragon'] },
    { id: 5, name: '♾ 自由对战模式', desc: '双方全兵种自由乱斗，冲刺连胜！', castleHp: 2400, enemyStartGold: 200, enemyIncome: 155, adaptive: true, freeMode: true, pool: ['mini_naiwa', 'naidou', 'naishu', 'naitu', 'naishi', 'naicha', 'naidan', 'zodiac_ox', 'zodiac_tiger', 'sigma_nai'] }
  ];

  global.NaiwaWarConfig = {
    WORLD_W: WORLD_W,
    GROUND_Y: GROUND_Y,
    WAVE_INTERVAL: WAVE_INTERVAL,
    SIDE_UNIT_CAP: SIDE_UNIT_CAP,
    COUNTER_MULT: COUNTER_MULT,
    UNITS: UNITS,
    UNIT_MAP: UNIT_MAP,
    STAGES: STAGES
  };
})(window);
