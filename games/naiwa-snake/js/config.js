(function (global) {
  'use strict';

  var ARENA_W = 2400;
  var ARENA_H = 2400;

  var MODES = {
    timed_3m: {
      id: 'timed_3m',
      name: '3分钟争霸赛',
      durationSec: 180
    },
    endless: {
      id: 'endless',
      name: '无尽吞噬',
      durationSec: 0
    }
  };

  var ITEMS = {
    naidou: { id: 'naidou', name: '奶豆', score: 10, growth: 1, radius: 13, spriteSize: 28 },
    naidan: { id: 'naidan', name: '奶蛋', score: 40, growth: 3.5, radius: 18, spriteSize: 40 },
    naicha: { id: 'naicha', name: '奶茶', score: 30, growth: 1.5, radius: 20, spriteSize: 44, magnetSec: 6.0 },
    naiping: { id: 'naiping', name: '奶瓶', score: 30, growth: 1.5, radius: 20, spriteSize: 44, shield: 1 },
    naishi: { id: 'naishi', name: '奶屎', score: 50, growth: 2.0, radius: 20, spriteSize: 44, rampageSec: 4.0 }
  };

  var AI_ARCHETYPES = [
    { id: 'zodiac_snake', name: '奶蛇霸主', segSprite: 'naidou', tier: 'high', speedMul: 1.04 },
    { id: 'zodiac_dragon', name: '奶龙战神', segSprite: 'naidan', tier: 'high', speedMul: 1.05 },
    { id: 'sigma_nai', name: '西格玛大佬', segSprite: 'naidan', tier: 'high', speedMul: 1.02 },
    { id: 'naigou', name: '寻屎奶狗', segSprite: 'naidou', tier: 'mid', lovesNaishi: true, speedMul: 1.03 },
    { id: 'naishu', name: '贪吃奶鼠', segSprite: 'naidou', tier: 'mid', speedMul: 1.00 },
    { id: 'naimao', name: '傲娇奶猫', segSprite: 'mini_naiwa', tier: 'mid', speedMul: 0.99 },
    { id: 'naifen', name: '甜心奶粉', segSprite: 'mini_naiwa', tier: 'low', speedMul: 0.97 },
    { id: 'dounai', name: '混血豆奶', segSprite: 'naidou', tier: 'mid', speedMul: 1.00 }
  ];

  global.NaiwaSnakeConfig = {
    ARENA_W: ARENA_W,
    ARENA_H: ARENA_H,
    PLAYER_START_LENGTH: 12,
    BASE_SPEED: 195,
    BOOST_MULTIPLIER: 1.75,
    SEGMENT_SPACING: 22,
    MAX_NATURAL_FOOD: 135,
    MAX_POWER_ITEMS: 16,
    MODES: MODES,
    ITEMS: ITEMS,
    AI_ARCHETYPES: AI_ARCHETYPES
  };
})(window);
