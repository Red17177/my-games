(function (global) {
  'use strict';

  var LOGICAL_W = 480;
  var LOGICAL_H = 800;

  var WEAPONS = {
    bubble_spread: { id: 'bubble_spread', name: '奶泡散射炮', color: '#7dd3fc', fireRate: 0.14 },
    laugh_laser: { id: 'laugh_laser', name: '笑声穿透激光', color: '#ffe045', fireRate: 0.13 },
    egg_homing: { id: 'egg_homing', name: '追踪奶蛋导弹', color: '#fbcfe8', fireRate: 0.17 }
  };

  var STAGES = [
    {
      index: 0,
      name: '1关 晴空云海',
      bgTop: '#163b6e',
      bgBottom: '#3c7ec4',
      mobs: ['naidou', 'naiyu', 'naishu'],
      bossId: 'naiji',
      bossName: '巨型奶鸡 · 蛋雨风暴',
      bossHp: 900,
      waveDuration: 22
    },
    {
      index: 1,
      name: '2关 落日峡谷',
      bgTop: '#3e182d',
      bgBottom: '#b84b2c',
      mobs: ['naimao', 'naitu', 'naishi'],
      bossId: 'zodiac_tiger',
      bossName: '霸道奶虎 · 虎啸激光',
      bossHp: 1350,
      waveDuration: 24
    },
    {
      index: 2,
      name: '3关 霓虹夜空',
      bgTop: '#0d092b',
      bgBottom: '#3a146b',
      mobs: ['zodiac_monkey', 'zodiac_goat', 'naifen'],
      bossId: 'zodiac_snake',
      bossPartnerId: 'dounai',
      bossName: '妖娆奶蛇 & 豆奶双子',
      bossHp: 1800,
      waveDuration: 25
    },
    {
      index: 3,
      name: '4关 星际凌霄',
      bgTop: '#040814',
      bgBottom: '#181e46',
      mobs: ['zodiac_ox', 'zodiac_rooster', 'naigou', 'zodiac_horse'],
      bossId: 'zodiac_dragon',
      bossPhase2Id: 'sigma_nai',
      bossName: '星际奶龙 / 西格玛奶',
      bossHp: 2600,
      waveDuration: 26
    }
  ];

  var HANGAR_KEY = 'naiwa_shooter_hangar_v1';
  var HANGAR_DEFS = [
    { key: 'atk', name: '主炮攻击力', desc: '每级 +15% 主炮与僚机伤害', max: 5, baseCost: 30, stepCost: 35 },
    { key: 'hp', name: '最大生命值', desc: '每级 +1 格护甲上限', max: 5, baseCost: 25, stepCost: 30 },
    { key: 'overdrive', name: '狂笑暴走时长', desc: '每级 +1.2 秒金色暴走', max: 5, baseCost: 30, stepCost: 35 },
    { key: 'magnet', name: '金币吸引范围', desc: '每级 +40px 自动吸金币', max: 5, baseCost: 20, stepCost: 25 }
  ];

  global.NaiwaShooterConfig = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    WEAPONS: WEAPONS,
    STAGES: STAGES,
    HANGAR_KEY: HANGAR_KEY,
    HANGAR_DEFS: HANGAR_DEFS
  };
})(window);
