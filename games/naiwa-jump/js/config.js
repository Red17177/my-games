/* 奶蛙跳一跳 · 核心配置与参数表（window.NaiwaJumpConfig）
 * - 30° 等轴测投影参数、蓄力映射曲线、连续靶心翻倍规则
 * - 6 种常规软陶方块 + 4 种经典彩蛋方块（停留 1.5s 触发奖励）
 */
(function (global) {
  'use strict';

  var ANGLE_DEG = 30;
  var ANGLE_RAD = (ANGLE_DEG * Math.PI) / 180;
  var COS30 = Math.cos(ANGLE_RAD); // ~0.8660254
  var SIN30 = Math.sin(ANGLE_RAD); // 0.5

  var ISO = {
    ANGLE_DEG: ANGLE_DEG,
    ANGLE_RAD: ANGLE_RAD,
    COS: COS30,
    SIN: SIN30,
    // 沿 +x 向右上方跳，沿 +z 向左上方跳
    DIRS: {
      x: { axis: 'x', dx: 1, dz: 0 },
      z: { axis: 'z', dx: 0, dz: 1 }
    }
  };

  var BLOCK = {
    BASE_SIZE: 108,        // 基准方块边长 / 直径（世界单位）
    FIRST_SIZE: 120,       // 初始起跳台略宽，开局更稳
    MIN_SIZE: 74,          // 高分阶段最小方块尺寸
    BASE_HEIGHT: 56,       // 基准方块高度（世界单位）
    MIN_GAP: 118,          // 中心到中心最小间距
    MAX_GAP: 266,          // 中心到中心最大间距
    CENTER_RADIUS: 15,     // 精准靶心判定半径（世界单位）
    EDGE_SLIP_MARGIN: 10,  // 边缘打滑临界区宽
    COMPRESS_MAX_Y: 16,    // 蓄力最大下沉偏移（世界单位）
    DROP_SPAWN_Y: 110      // 新方块从上方轻盈落下的初始高度
  };

  var CHARGE = {
    MIN_SEC: 0.05,          // 有效最短蓄力时间（秒）
    MAX_SEC: 1.45,          // 蓄力时间上限（秒）
    MIN_DIST: 58,           // 最短跳跃距离（世界单位）
    MAX_DIST: 352,          // 满蓄力跳跃距离（世界单位）
    ARC_HEIGHT_BASE: 94,    // 跳跃基础弧高（世界单位）
    ARC_HEIGHT_EXTRA: 78,   // 满蓄力额外弧高（世界单位）
    JUMP_DURATION_MIN: 0.42,// 短跳滞空时间（秒）
    JUMP_DURATION_MAX: 0.56,// 远跳滞空时间（秒）
    FLIP_THRESHOLD: 0.28    // 超过该蓄力比例触发空中俏皮前翻
  };

  var SCORING = {
    NORMAL_POINTS: 1,
    CENTER_COMBO_POINTS: [2, 4, 8, 16, 32],
    CENTER_MAX_POINTS: 32,
    LAUGH_TRIGGER_COMBO: 2, // centerCombo >= 2 触发奶蛙捧腹大笑
    LAUGH_DURATION_SEC: 2.35,
    EASTER_DWELL_SEC: 1.5   // 彩蛋方块停留 1.5s 触发惊喜奖励
  };

  // ==================== 6 种常规软陶方块 ====================
  var REGULAR_BLOCKS = [
    {
      id: 'porcelain',
      name: '暖白积木',
      shape: 'box',
      material: 'porcelain',
      isEaster: false,
      weight: 1.25,
      sizeMul: 1.0,
      heightMul: 1.0,
      sinkMul: 1.0,
      palette: {
        topLight: '#FFFFFF',
        topDark: '#F5EBDC',
        leftTop: '#EEE1CE',
        leftBot: '#DDCCB4',
        rightTop: '#D9C5AA',
        rightBot: '#C4AD8F',
        rimHighlight: '#FFFFFF',
        accent: '#E9D6BE',
        dot: '#E85D4A'
      }
    },
    {
      id: 'matcha',
      name: '抹茶圆柱',
      shape: 'cylinder',
      material: 'porcelain',
      isEaster: false,
      weight: 1.1,
      sizeMul: 1.02,
      heightMul: 1.0,
      sinkMul: 1.0,
      palette: {
        topLight: '#E0F3C8',
        topDark: '#A8CF87',
        sideLeft: '#9CC57B',
        sideMid: '#85B165',
        sideRight: '#69924D',
        sideDeep: '#567B3E',
        rimHighlight: '#F4FDE8',
        accent: '#EDF9DC',
        dot: '#E85D4A'
      }
    },
    {
      id: 'donut',
      name: '珊瑚甜甜圈',
      shape: 'donut',
      material: 'plush',
      isEaster: false,
      weight: 1.0,
      sizeMul: 1.04,
      heightMul: 0.92,
      sinkMul: 1.12,
      palette: {
        topLight: '#FFBDAE',
        topDark: '#EF7D68',
        icingDrip: '#E76F5A',
        sideLeft: '#F5C993',
        sideMid: '#E3AC6C',
        sideRight: '#C88D4C',
        sideDeep: '#AE7338',
        rimHighlight: '#FFE3DA',
        holeDark: '#B36F46',
        sprinkles: ['#FFF7B2', '#B7E69E', '#9DD9FF', '#FFFFFF', '#FFD08A'],
        dot: '#D93B2B'
      }
    },
    {
      id: 'crate',
      name: '木质货箱',
      shape: 'box',
      material: 'wood',
      isEaster: false,
      weight: 1.0,
      sizeMul: 1.0,
      heightMul: 1.02,
      sinkMul: 0.88,
      palette: {
        topLight: '#EBC390',
        topDark: '#D39E63',
        leftTop: '#CC955B',
        leftBot: '#B27B43',
        rightTop: '#AE7640',
        rightBot: '#915E2E',
        rimHighlight: '#FCE2BA',
        groove: '#8C592B',
        nail: '#5F3C1E',
        dot: '#E64E3D'
      }
    },
    {
      id: 'milk',
      name: '牛奶盒',
      shape: 'box',
      material: 'porcelain',
      isEaster: false,
      weight: 1.0,
      sizeMul: 0.98,
      heightMul: 1.08,
      sinkMul: 0.96,
      palette: {
        topLight: '#FFFFFF',
        topDark: '#F2F6FA',
        leftTop: '#F8FBFE',
        leftBot: '#E1ECF5',
        rightTop: '#DDE8F2',
        rightBot: '#C4D5E5',
        stripeLeft: '#76B7E6',
        stripeRight: '#5798C9',
        capTop: '#6DB3E4',
        capSide: '#4B89B8',
        rimHighlight: '#FFFFFF',
        emblemYellow: '#FAD44B',
        dot: '#E85D4A'
      }
    },
    {
      id: 'cushion',
      name: '软垫',
      shape: 'cushion',
      material: 'plush',
      isEaster: false,
      weight: 1.0,
      sizeMul: 1.05,
      heightMul: 0.88,
      sinkMul: 1.32,
      palette: {
        topLight: '#FBE6F4',
        topDark: '#DFB6DC',
        leftTop: '#D9AED6',
        leftBot: '#C08FBE',
        rightTop: '#BF90BC',
        rightBot: '#A473A3',
        rimHighlight: '#FFF3FB',
        stitch: '#B17EB0',
        button: '#FFF4C2',
        dot: '#E25468'
      }
    }
  ];

  // ==================== 4 种经典彩蛋方块（停留 1.5s 触发加分） ====================
  var EASTER_BLOCKS = [
    {
      id: 'music_box',
      name: '音乐盒',
      shape: 'box',
      material: 'wood',
      isEaster: true,
      bonus: 15,
      dwellSec: SCORING.EASTER_DWELL_SEC,
      toastIcon: '🎵',
      toastText: '音乐盒奏响 +15',
      weight: 1.0,
      sizeMul: 1.02,
      heightMul: 1.06,
      sinkMul: 0.9,
      palette: {
        topLight: '#C58A5E',
        topDark: '#9B623B',
        leftTop: '#9D653F',
        leftBot: '#7B4A2B',
        rightTop: '#7E4D2D',
        rightBot: '#61381E',
        rimHighlight: '#E6B98F',
        goldLight: '#FFF0A6',
        goldMid: '#F2BC3D',
        goldDark: '#B57B14',
        inlayBg: '#FFF6E4',
        dot: '#FF5D4C'
      }
    },
    {
      id: 'convenience_store',
      name: '奶蛙便利店',
      shape: 'box',
      material: 'porcelain',
      isEaster: true,
      bonus: 15,
      dwellSec: SCORING.EASTER_DWELL_SEC,
      toastIcon: '🏪',
      toastText: '奶蛙便利店营业 +15',
      weight: 1.0,
      sizeMul: 1.08,
      heightMul: 1.12,
      sinkMul: 0.9,
      palette: {
        topLight: '#FFFDF8',
        topDark: '#F0E4D2',
        leftTop: '#F9F0E1',
        leftBot: '#E6D5BD',
        rightTop: '#E2CEB4',
        rightBot: '#CCAFA0',
        rimHighlight: '#FFFFFF',
        awningRed: '#EB5C4B',
        awningCream: '#FFFBF2',
        windowWarm: '#FFE58A',
        windowBright: '#FFF7C4',
        windowFrame: '#8E6747',
        doorGlass: '#BFE4E6',
        signGreen: '#63A355',
        dot: '#E85242'
      }
    },
    {
      id: 'manhole',
      name: '蒸汽井盖',
      shape: 'cylinder',
      material: 'metal',
      isEaster: true,
      bonus: 5,
      dwellSec: SCORING.EASTER_DWELL_SEC,
      toastIcon: '♨️',
      toastText: '热气腾腾井盖 +5',
      weight: 1.15,
      sizeMul: 1.0,
      heightMul: 0.78,
      sinkMul: 0.72,
      palette: {
        topLight: '#969FA9',
        topDark: '#6A737D',
        sideLeft: '#7B838D',
        sideMid: '#636B74',
        sideRight: '#4F5760',
        sideDeep: '#3E454D',
        rimHighlight: '#C0C8D1',
        ringDark: '#474F58',
        steam: '#FFFFFF',
        dot: '#F2624E'
      }
    },
    {
      id: 'rubik',
      name: '旋转魔方',
      shape: 'box',
      material: 'porcelain',
      isEaster: true,
      bonus: 10,
      dwellSec: SCORING.EASTER_DWELL_SEC,
      toastIcon: '🧊',
      toastText: '魔方归位 +10',
      weight: 1.05,
      sizeMul: 0.98,
      heightMul: 1.12,
      sinkMul: 0.92,
      palette: {
        topLight: '#59463B',
        topDark: '#43332A',
        leftTop: '#4A3930',
        leftBot: '#382A22',
        rightTop: '#3C2D25',
        rightBot: '#2D211B',
        rimHighlight: '#856F62',
        tilesTop: [
          '#FFF9EE', '#FFD859', '#FF8C7A',
          '#A7DA87', '#FFF9EE', '#8BC8F2',
          '#FFAE5C', '#FFD859', '#A7DA87'
        ],
        tilesLeft: [
          '#FF8C7A', '#FFF4DE', '#FFD34E',
          '#82C0EB', '#FF8C7A', '#9DD27D',
          '#FFF4DE', '#FFAA56', '#82C0EB'
        ],
        tilesRight: [
          '#75B2DE', '#8EC26F', '#E67A68',
          '#F0C140', '#75B2DE', '#F0E4CE',
          '#E69748', '#8EC26F', '#F0C140'
        ],
        dot: '#E63D2E'
      }
    }
  ];

  var ALL_BLOCKS = REGULAR_BLOCKS.concat(EASTER_BLOCKS);
  var BLOCKS_BY_ID = {};
  for (var i = 0; i < ALL_BLOCKS.length; i++) {
    BLOCKS_BY_ID[ALL_BLOCKS[i].id] = ALL_BLOCKS[i];
  }

  // 柔和暖瓷主题色板（随得分缓慢过渡，保持全时段清透柔和）
  var BG_THEMES = [
    {
      name: '晨瓷奶白',
      top: '#FFFDF8',
      mid: '#F7ECDC',
      bot: '#EBD9C1',
      glow: 'rgba(255, 245, 206, 0.72)',
      orbA: 'rgba(255, 255, 255, 0.42)',
      orbB: 'rgba(246, 212, 178, 0.30)',
      gridDot: 'rgba(164, 132, 98, 0.14)'
    },
    {
      name: '蜜桃暖釉',
      top: '#FFF9F4',
      mid: '#F9E6DA',
      bot: '#EDD0BE',
      glow: 'rgba(255, 232, 206, 0.68)',
      orbA: 'rgba(255, 248, 240, 0.44)',
      orbB: 'rgba(244, 194, 174, 0.28)',
      gridDot: 'rgba(176, 124, 98, 0.14)'
    },
    {
      name: '抹茶薄雾',
      top: '#FAFDF7',
      mid: '#ECF3E5',
      bot: '#DCE7D2',
      glow: 'rgba(245, 252, 224, 0.72)',
      orbA: 'rgba(255, 255, 255, 0.46)',
      orbB: 'rgba(196, 222, 175, 0.28)',
      gridDot: 'rgba(122, 148, 106, 0.14)'
    },
    {
      name: '杏仁晴空',
      top: '#FBFDFD',
      mid: '#EAEFF2',
      bot: '#D8E1E8',
      glow: 'rgba(255, 248, 224, 0.66)',
      orbA: 'rgba(255, 255, 255, 0.48)',
      orbB: 'rgba(194, 215, 232, 0.28)',
      gridDot: 'rgba(116, 138, 156, 0.14)'
    },
    {
      name: '薰衣草瓷',
      top: '#FDFBFE',
      mid: '#F2E9F4',
      bot: '#E3D5E8',
      glow: 'rgba(255, 240, 234, 0.66)',
      orbA: 'rgba(255, 255, 255, 0.45)',
      orbB: 'rgba(216, 190, 224, 0.28)',
      gridDot: 'rgba(148, 122, 156, 0.14)'
    }
  ];

  var PERF = {
    MAX_DPR_MOBILE: 1.5,
    MAX_DPR_DESKTOP: 2.0,
    TARGET_FPS: 60
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // 连续中心加分：1->2, 2->4, 3->8, 4->16, 5+->32（封顶 32）
  function getCenterScore(centerCombo) {
    var c = Math.floor(centerCombo || 0);
    if (c < 1) return 0;
    var table = SCORING.CENTER_COMBO_POINTS;
    return c <= table.length ? table[c - 1] : SCORING.CENTER_MAX_POINTS;
  }

  function shouldTriggerLaugh(centerCombo) {
    return (centerCombo || 0) >= SCORING.LAUGH_TRIGGER_COMBO;
  }

  function chargeToRatio(chargeSec) {
    var span = CHARGE.MAX_SEC - CHARGE.MIN_SEC;
    if (span <= 0) return 0;
    return clamp((chargeSec - CHARGE.MIN_SEC) / span, 0, 1);
  }

  function chargeToDistance(chargeSec) {
    var r = chargeToRatio(chargeSec);
    return lerp(CHARGE.MIN_DIST, CHARGE.MAX_DIST, r);
  }

  function chargeToArcHeight(chargeSec) {
    var r = chargeToRatio(chargeSec);
    return CHARGE.ARC_HEIGHT_BASE + CHARGE.ARC_HEIGHT_EXTRA * Math.pow(r, 0.85);
  }

  function chargeToJumpDuration(chargeSec) {
    var r = chargeToRatio(chargeSec);
    return lerp(CHARGE.JUMP_DURATION_MIN, CHARGE.JUMP_DURATION_MAX, r);
  }

  // 根据当前分数平滑调整方块缩放、间距与彩蛋概率
  function getDifficulty(score) {
    var s = Math.max(0, score || 0);
    var t = clamp(s / 180, 0, 1);
    return {
      sizeScale: lerp(1.0, BLOCK.MIN_SIZE / BLOCK.BASE_SIZE, t * 0.88),
      minGap: lerp(BLOCK.MIN_GAP, BLOCK.MIN_GAP + 28, t),
      maxGap: lerp(218, BLOCK.MAX_GAP, t),
      easterChance: s < 2 ? 0 : lerp(0.16, 0.22, t)
    };
  }

  function getBlockDef(typeId) {
    return BLOCKS_BY_ID[typeId] || REGULAR_BLOCKS[0];
  }

  function pickWeighted(list, excludeId) {
    var total = 0;
    var i;
    for (i = 0; i < list.length; i++) {
      if (excludeId && list[i].id === excludeId && list.length > 1) continue;
      total += list[i].weight || 1;
    }
    var r = Math.random() * total;
    for (i = 0; i < list.length; i++) {
      if (excludeId && list[i].id === excludeId && list.length > 1) continue;
      r -= list[i].weight || 1;
      if (r <= 0) return list[i];
    }
    return list[0];
  }

  // 为下一块平台随机挑选常规或彩蛋方块定义
  function pickNextBlockDef(score, options) {
    var opts = options || {};
    var diff = getDifficulty(score);
    var allowEaster = opts.allowEaster !== false && !opts.lastWasEaster;
    if (allowEaster && Math.random() < diff.easterChance) {
      return pickWeighted(EASTER_BLOCKS, opts.lastEasterId || null);
    }
    return pickWeighted(REGULAR_BLOCKS, opts.lastTypeId || null);
  }

  function getThemeByScore(score) {
    var idx = Math.floor(Math.max(0, score || 0) / 25) % BG_THEMES.length;
    return BG_THEMES[idx];
  }

  global.NaiwaJumpConfig = {
    GAME_ID: 'naiwa-jump',
    STORAGE_KEY: 'naiwa_jump_best_v1',
    ISO: ISO,
    BLOCK: BLOCK,
    CHARGE: CHARGE,
    SCORING: SCORING,
    REGULAR_BLOCKS: REGULAR_BLOCKS,
    EASTER_BLOCKS: EASTER_BLOCKS,
    ALL_BLOCKS: ALL_BLOCKS,
    BLOCKS_BY_ID: BLOCKS_BY_ID,
    BG_THEMES: BG_THEMES,
    PERF: PERF,
    clamp: clamp,
    lerp: lerp,
    getCenterScore: getCenterScore,
    shouldTriggerLaugh: shouldTriggerLaugh,
    chargeToRatio: chargeToRatio,
    chargeToDistance: chargeToDistance,
    chargeToArcHeight: chargeToArcHeight,
    chargeToJumpDuration: chargeToJumpDuration,
    getDifficulty: getDifficulty,
    getBlockDef: getBlockDef,
    pickNextBlockDef: pickNextBlockDef,
    getThemeByScore: getThemeByScore
  };
})(window);
