(function (global) {
  'use strict';

  var LOGICAL_W = 480;
  var LOGICAL_H = 800;
  var PLAYER_CORE_RADIUS = 5.5;
  var GRAZE_RADIUS = 22;

  var DIFFICULTIES = {
    easy: {
      id: 'easy',
      name: '休闲畅玩',
      bulletSpeedMul: 0.74,
      densityMul: 0.72,
      bossHpMul: 0.8,
      scoreMul: 0.85,
      startBombs: 3
    },
    arcade: {
      id: 'arcade',
      name: '标准·硬核街机',
      bulletSpeedMul: 1.0,
      densityMul: 1.0,
      bossHpMul: 1.0,
      scoreMul: 1.0,
      startBombs: 2
    },
    hell: {
      id: 'hell',
      name: '地狱弹幕',
      bulletSpeedMul: 1.24,
      densityMul: 1.35,
      bossHpMul: 1.3,
      scoreMul: 1.4,
      startBombs: 2
    }
  };

  var WEAPONS = {
    bubble_spread: { id: 'bubble_spread', name: '奶泡散射炮', color: '#7dd3fc', fireRate: 0.125 },
    laugh_laser: { id: 'laugh_laser', name: '笑声穿透激光', color: '#ffe045', fireRate: 0.115 },
    egg_homing: { id: 'egg_homing', name: '追踪奶蛋导弹', color: '#fbcfe8', fireRate: 0.155 }
  };

  var STAGES = [
    {
      index: 0,
      name: '1关 晴空云海',
      bgTop: '#11305c',
      bgBottom: '#3e84cf',
      accent: '#7dd3fc',
      mobs: ['naidou', 'naiyu', 'naishu'],
      bossId: 'naiji',
      bossName: '巨型奶鸡 · 蛋雨风暴',
      bossHp: 1150,
      bossPhases: 2,
      waveDuration: 22
    },
    {
      index: 1,
      name: '2关 落日峡谷',
      bgTop: '#3e182d',
      bgBottom: '#bd4e2a',
      accent: '#fb923c',
      mobs: ['naimao', 'naitu', 'naishi'],
      bossId: 'zodiac_tiger',
      bossName: '霸道奶虎 · 虎啸激光',
      bossHp: 1750,
      bossPhases: 2,
      waveDuration: 24
    },
    {
      index: 2,
      name: '3关 霓虹夜空',
      bgTop: '#0d092b',
      bgBottom: '#3a146b',
      accent: '#e879f9',
      mobs: ['zodiac_monkey', 'zodiac_goat', 'naifen'],
      bossId: 'zodiac_snake',
      bossPartnerId: 'dounai',
      bossName: '妖娆奶蛇 & 豆奶双子',
      bossHp: 2350,
      bossPhases: 2,
      waveDuration: 25
    },
    {
      index: 3,
      name: '4关 星际凌霄',
      bgTop: '#040814',
      bgBottom: '#1a2352',
      accent: '#ffe045',
      mobs: ['zodiac_ox', 'zodiac_rooster', 'naigou', 'zodiac_horse'],
      bossId: 'zodiac_dragon',
      bossPhase2Id: 'sigma_nai',
      bossName: '星际奶龙 · 西格玛圣体',
      bossHp: 3400,
      bossPhases: 3,
      waveDuration: 27
    }
  ];

  var HANGAR_KEY = 'naiwa_shooter_hangar_v1';
  var HANGAR_DEFS = [
    { key: 'atk', name: '主炮攻击力', desc: '每级 +15% 主炮与僚机伤害', max: 5, baseCost: 30, stepCost: 35 },
    { key: 'hp', name: '最大生命值', desc: '每级 +1 格护甲上限', max: 5, baseCost: 25, stepCost: 30 },
    { key: 'overdrive', name: '狂笑暴走时长', desc: '每级 +1.2 秒金色暴走', max: 5, baseCost: 30, stepCost: 35 },
    { key: 'magnet', name: '金币吸引范围', desc: '每级 +45px 自动吸金币', max: 5, baseCost: 20, stepCost: 25 }
  ];

  global.NaiwaShooterConfig = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    PLAYER_CORE_RADIUS: PLAYER_CORE_RADIUS,
    GRAZE_RADIUS: GRAZE_RADIUS,
    DIFFICULTIES: DIFFICULTIES,
    WEAPONS: WEAPONS,
    STAGES: STAGES,
    HANGAR_KEY: HANGAR_KEY,
    HANGAR_DEFS: HANGAR_DEFS
  };
})(window);
