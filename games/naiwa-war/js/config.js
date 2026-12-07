(function (global) {
  'use strict';

  var WORLD_W = 2400;
  var GROUND_Y = 395;
  var WAVE_INTERVAL = 7.5;
  var SIDE_UNIT_CAP = 70;
  var COUNTER_MULT = 1.45;
  var MIN_ZOOM = 0.55;
  var MAX_ZOOM = 1.45;

  var UNITS = [
    { id: 'mini_naiwa', name: '小奶蛙', cost: 20, hp: 58, atk: 14, spd: 108, range: 28, cd: 0.68, size: 40, tag: '轻甲人海', counters: ['naidan'] },
    { id: 'naidou', name: '奶豆', cost: 35, hp: 72, atk: 20, spd: 162, range: 28, cd: 0.56, size: 38, tag: '高速切后', counters: ['naitu', 'naicha'] },
    { id: 'naishu', name: '奶鼠', cost: 60, hp: 118, atk: 36, spd: 132, range: 30, cd: 0.46, size: 46, tag: '破甲刺客', counters: ['naidan', 'zodiac_ox'] },
    { id: 'naitu', name: '奶兔', cost: 75, hp: 92, atk: 27, spd: 92, range: 210, cd: 0.95, size: 48, ranged: true, tag: '远程齐射', counters: ['mini_naiwa', 'naishu'] },
    { id: 'naishi', name: '奶屎', cost: 80, hp: 155, atk: 22, spd: 86, range: 30, cd: 0.82, size: 46, deathPoison: true, tag: '亡语毒雾', counters: ['naigou', 'mini_naiwa'] },
    { id: 'naicha', name: '奶茶', cost: 120, hp: 135, atk: 38, spd: 82, range: 230, cd: 1.22, size: 52, ranged: true, aoe: 78, tag: 'AOE法师', counters: ['mini_naiwa', 'naidou', 'naitu'] },
    { id: 'naidan', name: '奶蛋', cost: 130, hp: 470, atk: 21, spd: 64, range: 32, cd: 1.05, size: 56, tag: '轮椅重坦', counters: ['naitu', 'naishu'] },
    { id: 'zodiac_ox', name: '奶牛', cost: 200, hp: 440, atk: 58, spd: 108, range: 38, cd: 0.92, size: 66, knockback: 60, tag: '冲撞击退', counters: ['naicha', 'naidan'] },
    { id: 'zodiac_tiger', name: '奶虎', cost: 320, hp: 580, atk: 96, spd: 122, range: 40, cd: 0.66, size: 70, tag: '爆发战神', counters: ['zodiac_ox', 'naishu'] },
    { id: 'sigma_nai', name: '西格玛奶', cost: 500, hp: 1200, atk: 138, spd: 76, range: 50, cd: 1.00, size: 86, aoe: 92, antiKnockback: true, tag: '抗击退巨人', counters: ['zodiac_tiger', 'zodiac_ox', 'naidan'] }
  ];

  // 额外 Boss/敌军特化兵种（关卡 5 后期或自由模式可用）
  var EXTRA_UNITS = {
    naigou: { id: 'naigou', name: '奶狗', cost: 70, hp: 135, atk: 28, spd: 120, range: 30, cd: 0.70, size: 48, tag: '痴迷奶屎' },
    zodiac_dragon: { id: 'zodiac_dragon', name: '奶龙', cost: 480, hp: 1100, atk: 120, spd: 86, range: 155, cd: 1.12, size: 84, ranged: true, aoe: 86, antiKnockback: true, tag: '龙息领主' }
  };

  var UNIT_MAP = {};
  for (var i = 0; i < UNITS.length; i++) UNIT_MAP[UNITS[i].id] = UNITS[i];
  for (var k in EXTRA_UNITS) {
    if (Object.prototype.hasOwnProperty.call(EXTRA_UNITS, k)) UNIT_MAP[k] = EXTRA_UNITS[k];
  }

  var STAGES = [
    { id: 0, name: '1关 草原遭遇战', desc: '小奶蛙与奶豆的快节奏前哨战', castleHp: 1100, enemyStartGold: 130, enemyIncome: 110, pool: ['mini_naiwa', 'naidou', 'naishu'] },
    { id: 1, name: '2关 铁蛋防线', desc: '轮椅重坦奶蛋与奶狗固守推进', castleHp: 1450, enemyStartGold: 170, enemyIncome: 135, pool: ['mini_naiwa', 'naidan', 'naigou', 'naishi'] },
    { id: 2, name: '3关 远程炮火阵', desc: '奶兔齐射与奶茶AOE火力覆盖', castleHp: 1850, enemyStartGold: 220, enemyIncome: 165, pool: ['naitu', 'naicha', 'naidan', 'naidou'] },
    { id: 3, name: '4关 生肖全明星', desc: 'AI 实时侦测我方阵容换兵反制', castleHp: 2250, enemyStartGold: 260, enemyIncome: 195, adaptive: true, pool: ['naishu', 'naitu', 'naicha', 'zodiac_ox', 'zodiac_tiger'] },
    { id: 4, name: '5关 西格玛终极要塞', desc: '中期起派出奶龙与西格玛奶决战', castleHp: 2800, enemyStartGold: 320, enemyIncome: 230, adaptive: true, bossLate: true, pool: ['naidan', 'naicha', 'zodiac_ox', 'zodiac_tiger', 'sigma_nai', 'zodiac_dragon'] },
    { id: 5, name: '♾ 自由对战模式', desc: '双方全兵种自由乱斗，3分钟极速冲锋！', castleHp: 2100, enemyStartGold: 240, enemyIncome: 185, adaptive: true, freeMode: true, pool: ['mini_naiwa', 'naidou', 'naishu', 'naitu', 'naishi', 'naicha', 'naidan', 'zodiac_ox', 'zodiac_tiger', 'sigma_nai'] }
  ];

  global.NaiwaWarConfig = {
    WORLD_W: WORLD_W,
    GROUND_Y: GROUND_Y,
    WAVE_INTERVAL: WAVE_INTERVAL,
    SIDE_UNIT_CAP: SIDE_UNIT_CAP,
    COUNTER_MULT: COUNTER_MULT,
    MIN_ZOOM: MIN_ZOOM,
    MAX_ZOOM: MAX_ZOOM,
    UNITS: UNITS,
    UNIT_MAP: UNIT_MAP,
    STAGES: STAGES
  };
})(window);
