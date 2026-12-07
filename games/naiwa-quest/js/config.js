(function (global) {
  'use strict';

  var LOGICAL_W = 960;
  var LOGICAL_H = 540;
  var GROUND_Y = 445;
  var STAGE_WIDTH = 3400;
  var GRAVITY = 1500;

  var SKILLS = [
    { key: 'U', id: 'u', name: '【唱】声波狂想曲', mp: 16, cd: 3.8, desc: '仰头高歌扩散金色音符声波，中大范围AOE并震晕打断Boss施法' },
    { key: 'I', id: 'i', name: '【跳】魔性铁山跳砸', mp: 18, cd: 4.4, desc: '空中鬼畜回旋带无敌帧随后俯冲重砸，挑飞敌人震碎机关' },
    { key: 'O', id: 'o', name: '【Rap】疾风嘴炮连打', mp: 22, cd: 5.5, desc: '霸体高速连喷Yo!/Check!/哈!弹幕，狂飙连击与高额削韧' },
    { key: 'H', id: 'h', name: '捧腹无双', mp: 0, cd: 14.0, desc: '10秒金身狂笑(+35%攻速 +40%暴击 回血)' }
  ];

  var STAGES = [
    {
      index: 0,
      name: '1关 奶村南天门',
      desc: '奶猪守门，冲撞与泰山压顶初试身手',
      bgTop: '#1e3a5f',
      bgBot: '#4c7ca8',
      floorColor: '#3b6b43',
      mobs: ['mini_naiwa', 'naidou', 'naishu'],
      bossId: 'zodiac_pig',
      bossName: '守门霸猪 · 猪刚鬣',
      bossHp: 950,
      bossBars: 3,
      soulsReward: 45
    },
    {
      index: 1,
      name: '2关 花果奶竹林',
      desc: '奶猴三连跳砸并召唤分身围攻',
      bgTop: '#133a2c',
      bgBot: '#2f7a53',
      floorColor: '#2d5c34',
      mobs: ['naitu', 'naigou', 'zodiac_rat'],
      bossId: 'zodiac_monkey',
      bossName: '灵猴战将 · 奶大圣',
      bossHp: 1450,
      bossBars: 4,
      soulsReward: 70
    },
    {
      index: 2,
      name: '3关 熔岩蛋壳谷',
      desc: '奶虎红光扑杀与贴地王字冲击波',
      bgTop: '#3b1219',
      bgBot: '#992b24',
      floorColor: '#4c231c',
      mobs: ['naidan', 'zodiac_ox', 'naimao'],
      bossId: 'zodiac_tiger',
      bossName: '熔岩猛虎 · 奶虎王',
      bossHp: 2100,
      bossBars: 5,
      soulsReward: 100
    },
    {
      index: 3,
      name: '4关 混血豆奶塔',
      desc: '豆奶瞬移追踪黑球与落雷预警阵',
      bgTop: '#19133a',
      bgBot: '#4d2b7a',
      floorColor: '#31234d',
      mobs: ['naifen', 'naicha', 'zodiac_snake'],
      bossId: 'dounai',
      bossName: '混血幻术师 · 豆奶',
      bossHp: 2800,
      bossBars: 6,
      soulsReward: 140
    },
    {
      index: 4,
      name: '5关 西格玛凌霄殿',
      desc: '终极 Boss 西格玛奶 & 半血召唤奶龙！',
      bgTop: '#0d0d1f',
      bgBot: '#4c1d95',
      floorColor: '#422006',
      mobs: ['zodiac_rooster', 'zodiac_horse', 'zodiac_tiger'],
      bossId: 'sigma_nai',
      bossName: '天帝 · 西格玛奶',
      bossHp: 3900,
      bossBars: 8,
      soulsReward: 220
    }
  ];

  global.NaiwaQuestConfig = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    GROUND_Y: GROUND_Y,
    STAGE_WIDTH: STAGE_WIDTH,
    GRAVITY: GRAVITY,
    SKILLS: SKILLS,
    STAGES: STAGES,
    SAVE_KEY: 'naiwa_quest_save_v1'
  };
})(window);
