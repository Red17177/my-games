/* 会大笑的奶蛙 3D · 全局配置（全站统一【奶盖】货币 / 高难度笑点系统 / 汤姆猫整蛊道具 / 舞台） */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};

  LN.CONFIG = {
    GAME_ID: 'laughing-naiwa',
    GAME_TITLE: '会大笑的奶蛙',
    SAVE_KEY: 'laughing_naiwa_3d_save_v1',
    LEGACY_COIN_DIVISOR: 7.5,

    // 五套带骨骼 3D 模型皮肤（对齐最新共享模型资产，按实测耗时不变 7.5:1 重标定全站奶盖价）
    SKINS: [
      {
        id: 'naiwa', name: '奶蛙', price: 0, rarity: '初始', color: '#ffd23f',
        laughRate: 1.00, talkPitch: 1.38,
        desc: '自带魔性大笑的黄色原味奶蛙，嘴硬心软，耐不住全身痒痒肉。'
      },
      {
        id: 'naimei', name: '奶妹', price: 150, rarity: '稀有', color: '#ff9fb2',
        laughRate: 1.06, talkPitch: 1.46,
        desc: '软萌又鬼马的奶妹，笑点超低，学舌声调清甜中透着一股魔性！'
      },
      {
        id: 'naishu', name: '奶叔', price: 350, rarity: '史诗', color: '#8fd3ff',
        laughRate: 0.85, talkPitch: 1.15,
        desc: '稳重老道的奶叔，憋笑耐受定力极强，破防后的大笑低沉浑厚！'
      },
      {
        id: 'naiyan', name: '奶炎', price: 600, rarity: '传说', color: '#ffb347',
        laughRate: 0.94, talkPitch: 1.30,
        desc: '炽热拉风的奶炎，高燃外表下藏着一挠就破防的痒痒肉！'
      },
      {
        id: 'naihao', name: '奶豪', price: 1100, rarity: '至尊', color: '#7cff6b',
        laughRate: 0.96, talkPitch: 1.24,
        desc: '黑衣潮酷的奶豪！至尊 3D 模型皮肤，高冷外表下破防狂笑反差感拉满。'
      }
    ],

    // 5 阶笑点温度计（高难度憋笑设定）
    LEVELS: [
      { lv: 0, min: 0,  label: 'Lv.0 死鱼眼憋笑', color: '#64748b' },
      { lv: 1, min: 20, label: 'Lv.1 嘴角抽搐',   color: '#0ea5e9' },
      { lv: 2, min: 45, label: 'Lv.2 捂嘴偷笑',   color: '#f59e0b' },
      { lv: 3, min: 72, label: 'Lv.3 破防边缘',   color: '#f97316' },
      { lv: 4, min: 100, label: 'Lv.4 终极捧腹狂笑', color: '#ef4444' }
    ],

    FINALE_DURATION: 6.5,

    // 部位定义（对应 3D 射线拾取区域）
    ZONES: {
      head:    { name: '脑门',   baseGain: 7.5, line: '哎呀别弹脑门！好晕~' },
      belly:   { name: '大肚皮', baseGain: 9.0, line: '咕叽…肚皮弹弹的有点痒！' },
      armpitL: { name: '左咯吱窝', baseGain: 11.5, line: '唔噗！那里不能随便搓！' },
      armpitR: { name: '右咯吱窝', baseGain: 11.5, line: '住手哇！咯吱窝要失守了！' },
      footL:   { name: '左脚心', baseGain: 12.5, line: '哈哈别挠脚底板！！' },
      footR:   { name: '右脚心', baseGain: 12.5, line: '脚趾头都在抽筋啦哈哈！' }
    },

    // 6 种汤姆猫整蛊互动方式
    PROPS: [
      { id: 'hand',    name: '空手戳挠', icon: '🖐️', desc: '点按/搓揉奶蛙全身部位', cooldown: 0, gain: 0, instant: false },
      { id: 'feather', name: '挠痒羽毛', icon: '🪶', desc: '刷腋下与脚心破防 +35%', cooldown: 0, gain: 0, instant: false },
      { id: 'chili',   name: '魔鬼辣椒', icon: '🌶️', desc: '辣到跳脚喷火 +20%', cooldown: 6.0, gain: 20, instant: true },
      { id: 'ice',     name: '冰块塞领', icon: '🧊', desc: '冰得抱肩哆嗦 +18%', cooldown: 5.0, gain: 18, instant: true },
      { id: 'chicken', name: '尖叫黄鸡', icon: '🐔', desc: '吓到蹦起并清除全身耐受！', cooldown: 5.0, gain: 12, instant: true },
      { id: 'cushion', name: '整蛊屁垫', icon: '💨', desc: '害羞捂脸偷笑 +18%', cooldown: 5.0, gain: 18, instant: true }
    ],

    // 3 套免费 3D 灯光舞台
    SCENES: [
      { id: 'studio', name: '奶油摄影棚', icon: '☀️', bg: 0xf4efe6, floor: 0xfff8ec, hemi: [0xfffdf8, 0xd8c8b0, 0.62], dir: [0xfff6e5, 0.72] },
      { id: 'neon',   name: '霓虹脱口秀', icon: '🎙️', bg: 0x161229, floor: 0x261d45, hemi: [0xb49dff, 0x3b2663, 0.58], dir: [0xffb7ea, 0.76] },
      { id: 'cabin',  name: '东北暖炕屋', icon: '❄️', bg: 0xdbe9f6, floor: 0x9c6b43, hemi: [0xfff5e4, 0x7c97b3, 0.56], dir: [0xffdfba, 0.74] }
    ],

    // 无麦兜底趣味学舌台词
    PHRASES: [
      '不知道大家有没有听过奶蛙？哇咔咔！',
      '就凭这点痒痒肉？本蛙才不会笑呢哼！',
      '快别挠脚心啦，待会儿真的憋不住喽！',
      '今天也是能量满满的一天，一起大笑吧！'
    ],

    // 限时挑战模式（通关由全站 PlayroomStore 统一结算奶盖）
    CHALLENGES: [
      { id: 'speed25', name: '25秒极速破防赛', desc: '在高衰减高耐受机制下，25 秒内把奶蛙逗到 100% 捧腹狂笑！', sec: 25, scoreBonus: 180 },
      { id: 'hold15',  name: '15秒连续逗笑赛', desc: '15 秒内触发 2 次以上终极大笑或维持 Lv.3+ 高笑点累计达标！', sec: 15, scoreBonus: 240 }
    ],

    // 每日 3 项逗蛙任务池（单项 8~15 奶盖，受全站每日福利上限控制）
    MISSION_POOL: [
      { id: 'finales', text: '累计触发 {n} 次 Lv.4 终极大笑', stat: 'finales', n: [2, 4, 6], reward: [10, 12, 15] },
      { id: 'mimics',  text: '让奶蛙变声学舌 {n} 次', stat: 'mimics', n: [2, 4, 7], reward: [8, 10, 12] },
      { id: 'props',   text: '使用整蛊道具逗蛙 {n} 次', stat: 'props', n: [4, 8, 12], reward: [8, 11, 14] },
      { id: 'weak',    text: '命中怕痒弱点部位 {n} 次', stat: 'weakHits', n: [3, 6, 10], reward: [9, 12, 14] },
      { id: 'chal',    text: '通关任意限时挑战 {n} 次', stat: 'challenges', n: [1, 2, 3], reward: [10, 13, 15] }
    ]
  };
})(window);
