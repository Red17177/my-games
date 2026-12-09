(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};

  /**
   * 7 关原图路径数组（按用户指定：原第 2 张=LV.1，原第 4 张=LV.7，其余名画梯度排布）
   */
  var LEVEL_IMAGE_PATHS = [
    './assets/level-1.jpg',
    './assets/level-2.jpg',
    './assets/level-3.jpg',
    './assets/level-4.jpg',
    './assets/level-5.jpg',
    './assets/level-6.jpg',
    './assets/level-7.jpg'
  ];

  function buildAltSrcs(index, rawStem) {
    var n = index + 1;
    var list = [
      './assets/level-' + n + '.png',
      './assets/level-' + n + '.webp',
      './assets/level-' + n + '.jpeg'
    ];
    if (rawStem) {
      list.push('./assets/' + rawStem + '.jpg');
      list.push('./assets/' + rawStem + '.png');
      list.push('./assets/' + rawStem + '.webp');
      list.push('./assets/' + rawStem + '.jpeg');
    }
    return list;
  }

  /**
   * 7 大关卡精确难度梯度 + 7 张世界名画奶蛙原图精准焦点裁剪配置
   * crop: { biasX, biasY, trimTop, trimBottom, trimLeft, trimRight }
   * 严格 4:3 等比 center-crop，确保人物脸部居中不切头且避开右下角水印
   */
  var LEVELS = [
    {
      id: 1,
      code: 'LV.1',
      name: '蒙娜丽蛙',
      subtitle: '单向微风 · 神秘微笑开局',
      cols: 3,
      rows: 3,
      pieces: 9,
      driftSpeed: 45,
      driftMode: 'oneway_breeze',
      driftLabel: '单向微风',
      timeLimit: 45,
      snapTolerance: 28,
      baseScore: 900,
      seed: 1013,
      fallbackTheme: 'meadow',
      imageSrc: LEVEL_IMAGE_PATHS[0],
      altSrcs: buildAltSrcs(0, 'e83c44f38ef2ec10d08bcaa281115c69'),
      crop: { biasX: 0.5, biasY: 0.25, trimBottom: 0 },
      accentColor: '#38BDF8'
    },
    {
      id: 2,
      code: 'LV.2',
      name: '珍珠耳环奶蛙',
      subtitle: '单向加速 · 回眸名画特写',
      cols: 4,
      rows: 3,
      pieces: 12,
      driftSpeed: 68,
      driftMode: 'oneway_fast',
      driftLabel: '单向加速',
      timeLimit: 55,
      snapTolerance: 26,
      baseScore: 1200,
      seed: 2027,
      fallbackTheme: 'boba',
      imageSrc: LEVEL_IMAGE_PATHS[1],
      altSrcs: buildAltSrcs(1, '8478db16cdaa186a6bb94766377b93f9'),
      crop: { biasX: 0.5, biasY: 0.16, trimBottom: 0 },
      accentColor: '#F59E0B'
    },
    {
      id: 3,
      code: 'LV.3',
      name: '圣光奶蛙像',
      subtitle: '上下/左右双轨反向飘',
      cols: 4,
      rows: 4,
      pieces: 16,
      driftSpeed: 92,
      driftMode: 'dual_reverse',
      driftLabel: '双轨反向飘',
      timeLimit: 68,
      snapTolerance: 24,
      baseScore: 1600,
      seed: 3049,
      fallbackTheme: 'beach',
      imageSrc: LEVEL_IMAGE_PATHS[2],
      altSrcs: buildAltSrcs(2, 'd1c87120e5b96526374e921bbc0a89d0'),
      crop: { biasX: 0.5, biasY: 0.21, trimBottom: 0 },
      accentColor: '#0EA5E9'
    },
    {
      id: 4,
      code: 'LV.4',
      name: '呐喊大笑奶蛙',
      subtitle: '正弦波浪漂移 · 魔性狂笑',
      cols: 5,
      rows: 4,
      pieces: 20,
      driftSpeed: 120,
      driftMode: 'sine_wave',
      driftLabel: '正弦波浪漂移',
      timeLimit: 82,
      snapTolerance: 22,
      baseScore: 2100,
      seed: 4073,
      fallbackTheme: 'balloon',
      imageSrc: LEVEL_IMAGE_PATHS[3],
      altSrcs: buildAltSrcs(3, 'c2c12974ab4d85bfc9208298159c2d48'),
      crop: { biasX: 0.5, biasY: 0.44, trimBottom: 0 },
      accentColor: '#FB7185'
    },
    {
      id: 5,
      code: 'LV.5',
      name: '拿破仑奶蛙',
      subtitle: '多轨交叉高速 · 纵马越山',
      cols: 5,
      rows: 5,
      pieces: 25,
      driftSpeed: 152,
      driftMode: 'multi_cross',
      driftLabel: '多轨交叉高速',
      timeLimit: 96,
      snapTolerance: 20,
      baseScore: 2700,
      seed: 5099,
      fallbackTheme: 'aurora',
      imageSrc: LEVEL_IMAGE_PATHS[4],
      altSrcs: buildAltSrcs(4, '62a806eece357406580763283172afa6'),
      crop: { biasX: 0.5, biasY: 0.20, trimBottom: 0 },
      accentColor: '#34D399'
    },
    {
      id: 6,
      code: 'LV.6',
      name: '创造奶蛙',
      subtitle: '高速波浪 + 阵风脉冲变速',
      cols: 6,
      rows: 5,
      pieces: 30,
      driftSpeed: 185,
      driftMode: 'wave_gust',
      driftLabel: '波浪阵风脉冲',
      timeLimit: 112,
      snapTolerance: 18,
      baseScore: 3400,
      seed: 6121,
      fallbackTheme: 'space',
      imageSrc: LEVEL_IMAGE_PATHS[5],
      altSrcs: buildAltSrcs(5, '3dfbb55bd574b5d8072682d2f46e9a77'),
      crop: { biasX: 0.36, biasY: 0.45, trimBottom: 0 },
      accentColor: '#818CF8'
    },
    {
      id: 7,
      code: 'LV.7',
      name: '星月奶蛙夜',
      subtitle: '狂风急流高速漂移 · 终极试炼',
      cols: 6,
      rows: 6,
      pieces: 36,
      driftSpeed: 220,
      driftMode: 'gale_stream',
      driftLabel: '狂风急流漂移',
      timeLimit: 128,
      snapTolerance: 17,
      baseScore: 4500,
      seed: 7159,
      fallbackTheme: 'crown',
      imageSrc: LEVEL_IMAGE_PATHS[6],
      altSrcs: buildAltSrcs(6, 'eb3fd7440b79a83cb83f5590bab52767'),
      crop: { biasX: 0.5, biasY: 0.0, trimBottom: 0.085 },
      accentColor: '#FACC15'
    }
  ];

  var Config = {
    GAME_ID: 'naiwa-puzzle',
    STORAGE_KEY: 'naiwa_puzzle_records_v1',
    MUTE_KEY: 'naiwa_puzzle_muted_v1',

    BOARD_ASPECT: 4 / 3,
    WATERMARK_ALPHA: 0.15,

    PEEK_MAX_USES: 3,
    PEEK_DURATION: 1.5,

    GRAB_HIT_PAD: 10,
    GRAB_SCALE: 1.08,
    RETURN_DURATION: 0.26,

    COMBO_TRIGGER_STEP: 3,
    SLOW_MO_DURATION: 2.2,
    SLOW_MO_MULT: 0.45,
    COMBO_TIME_BONUS: 2.0,

    CELEBRATION_DURATION: 2.1,
    FINALE_LAUGH_URL: '../laughing-naiwa/assets/finale-laugh.mp3',

    LEVEL_IMAGE_PATHS: LEVEL_IMAGE_PATHS,
    LEVELS: LEVELS,

    getLevel: function (idOrIndex, isIndex) {
      if (isIndex) {
        return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, idOrIndex))];
      }
      for (var i = 0; i < LEVELS.length; i++) {
        if (LEVELS[i].id === idOrIndex) return LEVELS[i];
      }
      return LEVELS[0];
    },

    computeStars: function (levelCfg, remainingSec) {
      if (remainingSec < 0) return 0;
      var ratio = remainingSec / Math.max(1, levelCfg.timeLimit);
      if (ratio >= 0.40) return 3;
      if (ratio >= 0.18) return 2;
      return 1;
    },

    computeLevelScore: function (levelCfg, remainingSec, maxCombo, peeksLeft) {
      var timeBonus = Math.round(Math.max(0, remainingSec) * (24 + levelCfg.id * 4));
      var comboBonus = Math.round(Math.max(0, maxCombo) * 35);
      var peekBonus = Math.round(Math.max(0, peeksLeft) * 80);
      return levelCfg.baseScore + timeBonus + comboBonus + peekBonus;
    }
  };

  NP.Config = Config;
})(window);
