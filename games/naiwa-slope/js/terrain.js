(function (global) {
  'use strict';

  var PI = Math.PI;
  var HALF_PI = Math.PI * 0.5;
  var TWO_PI = Math.PI * 2;

  function getCfg() {
    return global.NSConfig || null;
  }

  function getBaseSlope() {
    var cfg = getCfg();
    return (cfg && typeof cfg.BASE_SLOPE === 'number') ? cfg.BASE_SLOPE : 0.305;
  }

  function getTerrainCfg() {
    var cfg = getCfg();
    var t = (cfg && cfg.TERRAIN) || {};
    return {
      originY: typeof t.originY === 'number' ? t.originY : 320,
      introLength: typeof t.introLength === 'number' ? t.introLength : 450,
      introStartSlope: typeof t.introStartSlope === 'number' ? t.introStartSlope : 0.08,
      segMinWidth: typeof t.segMinWidth === 'number' ? t.segMinWidth : 520,
      segMaxWidth: typeof t.segMaxWidth === 'number' ? t.segMaxWidth : 1150,
      ampMin: typeof t.ampMin === 'number' ? t.ampMin : 45,
      ampMax: typeof t.ampMax === 'number' ? t.ampMax : 175,
      steepDropMinInterval: typeof t.steepDropMinInterval === 'number' ? t.steepDropMinInterval : 2200,
      steepDropMaxInterval: typeof t.steepDropMaxInterval === 'number' ? t.steepDropMaxInterval : 3400,
      steepDropMinExtra: typeof t.steepDropMinExtra === 'number' ? t.steepDropMinExtra : 185,
      steepDropMaxExtra: typeof t.steepDropMaxExtra === 'number' ? t.steepDropMaxExtra : 295
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  // Mulberry32 deterministic PRNG
  function createRng(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Terrain runtime state
  var state = {
    seed: 1337,
    rng: null,
    baseSlope: 0.305,
    originY: 320,
    introLength: 450,
    introStartSlope: 0.08,
    introEndY: 320,
    preIntroSpan: 450,
    preIntroStartY: 320,
    segments: [],
    lastSegIdx: 0,
    baselineWaveY: 0,
    nextDirection: 1, // +1 = down-wave (trough/dive), -1 = up-wave (crest/kicker)
    pendingPhase: 'normal', // 'normal' | 'steep_drop' | 'recovery'
    nextSteepDropX: 2800
  };

  function randRange(min, max) {
    return min + state.rng() * (max - min);
  }

  /**
   * 评估半余弦斜率过渡段积分值（用于 [-450, 0] 与 [0, 450]）
   * s(t) = s0 + (s1 - s0) * (1 - cos(pi * t)) * 0.5
   * int_0^t s(u) du * L = L * [ s0 * t + (s1 - s0) * (0.5 * t - sin(pi * t) / (2 * pi)) ]
   */
  function evalSlopeRampY(startY, length, s0, s1, t) {
    var u = clamp(t, 0, 1);
    return startY + length * (s0 * u + (s1 - s0) * (0.5 * u - Math.sin(PI * u) / TWO_PI));
  }

  function evalSlopeRampSlope(s0, s1, t) {
    var u = clamp(t, 0, 1);
    return s0 + (s1 - s0) * 0.5 * (1 - Math.cos(PI * u));
  }

  function evalSlopeRampD2(length, s0, s1, t) {
    var u = clamp(t, 0, 1);
    return (s1 - s0) * (PI / (2 * length)) * Math.sin(PI * u);
  }

  /**
   * 生成下一段 Pony-Wings C1 连续半余弦 HillSegment
   * 段内高度：Y(x) = introEndY + BASE_SLOPE * (x - introLength) + startWaveY + (endWaveY - startWaveY) * (1 - cos(pi * t)) * 0.5
   * 段端点导数恒等于 BASE_SLOPE，任意连接处严格 C1 连续、永无断崖与卡脚！
   */
  function appendNextSegment() {
    var tCfg = getTerrainCfg();
    var baseSlope = state.baseSlope;
    var segs = state.segments;
    var idx = segs.length;
    var prev = idx > 0 ? segs[idx - 1] : null;

    var startX = prev ? prev.endX : state.introLength;
    var startWaveY = prev ? prev.endWaveY : 0;

    // 随距离平滑增强起伏张力（0 ~ 1）
    var distFactor = clamp((startX - state.introLength) / 28000, 0, 1);

    var type = 'trough';
    var width = 700;
    var targetWaveY = startWaveY;
    var isSteepDrop = false;
    var isLaunchCrest = false;

    // 1. 刚完成起飞坡顶 -> 立即衔接大落差爽快俯冲陡谷！
    if (state.pendingPhase === 'steep_drop') {
      type = 'steep_drop';
      isSteepDrop = true;
      width = randRange(860, tCfg.segMaxWidth); // 860 ~ 1150px 宽敞俯冲长谷
      var dropExtra = randRange(tCfg.steepDropMinExtra, tCfg.steepDropMaxExtra) * (0.92 + 0.16 * distFactor);
      var valleyAmp = randRange(95, tCfg.ampMax);
      state.baselineWaveY += dropExtra;
      targetWaveY = state.baselineWaveY + valleyAmp;

      // 限制最大下坡斜率 <= 0.76 (~37.2°)，爽滑俯冲且不失控
      var maxDownDelta = ((0.76 - baseSlope) * 2 * width) / PI;
      if (targetWaveY - startWaveY > maxDownDelta) {
        targetWaveY = startWaveY + maxDownDelta;
        state.baselineWaveY = targetWaveY - valleyAmp * 0.65;
      }

      state.pendingPhase = 'recovery';
      state.nextDirection = -1;
      state.nextSteepDropX = startX + width + randRange(tCfg.steepDropMinInterval, tCfg.steepDropMaxInterval);

    // 2. 俯冲陡谷后接一段舒展平滑承接坡（让玩家高速贴地冲刺或再次弹跳）
    } else if (state.pendingPhase === 'recovery') {
      type = 'recovery';
      width = randRange(700, 980);
      var recAmp = randRange(tCfg.ampMin, 105);
      targetWaveY = state.baselineWaveY - recAmp * 0.45;
      state.pendingPhase = 'normal';
      state.nextDirection = 1;

    // 3. 到达大落差间隔 -> 先铺一段爽脆冲坡起飞凸丘（launch_crest），下一段接 steep_drop
    } else if (startX >= state.nextSteepDropX) {
      type = 'launch_crest';
      isLaunchCrest = true;
      width = randRange(tCfg.segMinWidth, 680); // 520 ~ 680px 紧凑起飞唇
      var launchAmp = randRange(115, tCfg.ampMax);
      targetWaveY = state.baselineWaveY - launchAmp;
      state.pendingPhase = 'steep_drop';
      state.nextDirection = 1;

    // 4. 常规 Pony-Wings 连续余弦波浪坡（交替下俯与上扬起飞坡）
    } else {
      width = randRange(tCfg.segMinWidth, tCfg.segMaxWidth);
      var amp = randRange(
        tCfg.ampMin + distFactor * 20,
        Math.min(tCfg.ampMax, 130 + distFactor * 45)
      );

      if (state.nextDirection > 0) {
        type = 'trough';
        targetWaveY = state.baselineWaveY + amp;
        state.nextDirection = -1;
      } else {
        type = 'crest';
        targetWaveY = state.baselineWaveY - amp;
        state.nextDirection = 1;
      }
    }

    // 严格斜率安全护栏：
    // 上扬段最陡上坡不超过 -0.14 (~ -8°)，既有清脆抛射感又绝不会撞墙减速
    // 下俯段最陡下坡不超过 +0.76 (~ +37.2°)，保证贴坡顺滑高速
    var deltaWaveY = targetWaveY - startWaveY;
    var maxUpMag = ((baseSlope + 0.14) * 2 * width) / PI;
    var maxDownMag = ((0.76 - baseSlope) * 2 * width) / PI;
    if (deltaWaveY < -maxUpMag) {
      deltaWaveY = -maxUpMag;
      targetWaveY = startWaveY + deltaWaveY;
    } else if (deltaWaveY > maxDownMag) {
      deltaWaveY = maxDownMag;
      targetWaveY = startWaveY + deltaWaveY;
    }

    var endX = startX + width;
    var startY = state.introEndY + baseSlope * (startX - state.introLength) + startWaveY;
    var endY = state.introEndY + baseSlope * (endX - state.introLength) + targetWaveY;

    var seg = {
      index: idx,
      type: type,
      startX: startX,
      endX: endX,
      width: width,
      startWaveY: startWaveY,
      endWaveY: targetWaveY,
      deltaWaveY: deltaWaveY,
      amplitude: Math.abs(deltaWaveY) * 0.5,
      startY: startY,
      endY: endY,
      dropHeight: endY - startY,
      isSteepDrop: isSteepDrop,
      isLaunchCrest: isLaunchCrest
    };

    segs.push(seg);
    return seg;
  }

  function ensureGeneratedTo(targetX) {
    var limitX = Math.max(state.introLength + 4000, targetX + 3200);
    var segs = state.segments;
    while (segs.length === 0 || segs[segs.length - 1].endX < limitX) {
      appendNextSegment();
    }
  }

  /**
   * 定位包含 x 的 HillSegment（O(1) 缓存命中 + O(log N) 二分查找）
   */
  function findSegment(x) {
    ensureGeneratedTo(x);
    var segs = state.segments;
    var n = segs.length;
    if (n === 0) return null;

    // 快速命中上一次访问的段及其相邻段
    var hint = state.lastSegIdx;
    if (hint >= 0 && hint < n) {
      var sHint = segs[hint];
      if (x >= sHint.startX && x <= sHint.endX) return sHint;
      if (hint + 1 < n && x >= segs[hint + 1].startX && x <= segs[hint + 1].endX) {
        state.lastSegIdx = hint + 1;
        return segs[hint + 1];
      }
      if (hint - 1 >= 0 && x >= segs[hint - 1].startX && x <= segs[hint - 1].endX) {
        state.lastSegIdx = hint - 1;
        return segs[hint - 1];
      }
    }

    var lo = 0;
    var hi = n - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var seg = segs[mid];
      if (x < seg.startX) {
        hi = mid - 1;
      } else if (x > seg.endX) {
        lo = mid + 1;
      } else {
        state.lastSegIdx = mid;
        return seg;
      }
    }

    var fallbackIdx = clamp(lo, 0, n - 1);
    state.lastSegIdx = fallbackIdx;
    return segs[fallbackIdx];
  }

  /**
   * 重置地形并按种子生成全新山坡
   */
  function reset(seed) {
    var tCfg = getTerrainCfg();
    var s = (typeof seed === 'number' && isFinite(seed))
      ? Math.floor(seed)
      : Math.floor(Math.random() * 1000000) + 1;

    state.seed = s;
    state.rng = createRng(s);
    state.baseSlope = getBaseSlope();
    state.originY = tCfg.originY;
    state.introLength = tCfg.introLength;
    state.introStartSlope = tCfg.introStartSlope;
    state.preIntroSpan = tCfg.introLength;

    // 预计算 [-450, 0] 与 [0, 450] 边界高度，保证全实数轴 C1 连续
    var preDrop = evalSlopeRampY(0, state.preIntroSpan, state.baseSlope, state.introStartSlope, 1);
    state.preIntroStartY = state.originY - preDrop;
    state.introEndY = evalSlopeRampY(
      state.originY,
      state.introLength,
      state.introStartSlope,
      state.baseSlope,
      1
    );

    state.segments = [];
    state.lastSegIdx = 0;
    state.baselineWaveY = 0;
    state.nextDirection = 1; // 开局 450px 出坡后先接一段舒畅下俯波谷，立刻提速起飞
    state.pendingPhase = 'normal';
    state.nextSteepDropX = state.introLength + randRange(tCfg.steepDropMinInterval, tCfg.steepDropMaxInterval);

    ensureGeneratedTo(6000);
    return state.seed;
  }

  /**
   * 精确查询任意世界坐标 x 的坡面高度 Y(x)
   */
  function getHeight(x) {
    var baseSlope = state.baseSlope;

    if (x < 0) {
      var preSpan = state.preIntroSpan;
      if (x <= -preSpan) {
        return state.preIntroStartY + baseSlope * (x + preSpan);
      }
      var uPre = (x + preSpan) / preSpan;
      return evalSlopeRampY(state.preIntroStartY, preSpan, baseSlope, state.introStartSlope, uPre);
    }

    if (x <= state.introLength) {
      var uIntro = x / state.introLength;
      return evalSlopeRampY(state.originY, state.introLength, state.introStartSlope, baseSlope, uIntro);
    }

    var seg = findSegment(x);
    var t = clamp((x - seg.startX) / seg.width, 0, 1);
    var waveOffset = seg.startWaveY + seg.deltaWaveY * (1 - Math.cos(PI * t)) * 0.5;
    return state.introEndY + baseSlope * (x - state.introLength) + waveOffset;
  }

  /**
   * 精确解析导数 dy/dx（严格对应 getHeight(x) 的微商）
   */
  function getSlope(x) {
    var baseSlope = state.baseSlope;

    if (x < 0) {
      var preSpan = state.preIntroSpan;
      if (x <= -preSpan) {
        return baseSlope;
      }
      var uPre = (x + preSpan) / preSpan;
      return evalSlopeRampSlope(baseSlope, state.introStartSlope, uPre);
    }

    if (x <= state.introLength) {
      var uIntro = x / state.introLength;
      return evalSlopeRampSlope(state.introStartSlope, baseSlope, uIntro);
    }

    var seg = findSegment(x);
    var t = clamp((x - seg.startX) / seg.width, 0, 1);
    return baseSlope + seg.deltaWaveY * (PI / (2 * seg.width)) * Math.sin(PI * t);
  }

  /**
   * 精确坡面倾角（弧度），Canvas Y 轴向下时下坡为正角（约 +0.30 rad）
   */
  function getAngle(x) {
    return Math.atan(getSlope(x));
  }

  /**
   * 精确解析二阶导数 d²y/dx²
   */
  function getSecondDerivative(x) {
    var baseSlope = state.baseSlope;

    if (x < 0) {
      var preSpan = state.preIntroSpan;
      if (x <= -preSpan) {
        return 0;
      }
      var uPre = (x + preSpan) / preSpan;
      return evalSlopeRampD2(preSpan, baseSlope, state.introStartSlope, uPre);
    }

    if (x <= state.introLength) {
      var uIntro = x / state.introLength;
      return evalSlopeRampD2(state.introLength, state.introStartSlope, baseSlope, uIntro);
    }

    var seg = findSegment(x);
    var t = clamp((x - seg.startX) / seg.width, 0, 1);
    return seg.deltaWaveY * (PI * PI / (2 * seg.width * seg.width)) * Math.cos(PI * t);
  }

  /**
   * 精确有符号曲率 kappa = y'' / (1 + y'^2)^(3/2)
   * Canvas Y 轴向下坐标系下：
   *   kappa > 0 表示凸坡顶（地面向下弯曲，高速冲过会自然腾空起飞）
   *   kappa < 0 表示凹坡谷（地面向上兜底，着陆顺滑承接）
   */
  function getCurvature(x) {
    var s = getSlope(x);
    var d2 = getSecondDerivative(x);
    var denom = Math.pow(1 + s * s, 1.5);
    return denom > 1e-9 ? (d2 / denom) : 0;
  }

  /**
   * 坡面朝上单位法向量 { nx, ny }（垂直于切线指向天空）
   */
  function getNormal(x) {
    var angle = getAngle(x);
    return {
      nx: Math.sin(angle),
      ny: -Math.cos(angle)
    };
  }

  /**
   * 高速采样区间 [x0, x1]（供渲染器与碰撞网格直接绘制）
   * 返回点列：[{ x, y, slope, angle, curvature }, ...]
   */
  function sampleRange(x0, x1, step) {
    var start = Number(x0);
    var end = Number(x1);
    if (!isFinite(start) || !isFinite(end) || end < start) return [];

    var dx = (typeof step === 'number' && isFinite(step) && step > 0) ? step : 16;
    if (end > state.introLength) {
      ensureGeneratedTo(end);
    }

    var out = [];
    var x = start;
    var guard = 0;
    var maxPoints = 4096;

    while (x < end && guard < maxPoints) {
      var s = getSlope(x);
      var d2 = getSecondDerivative(x);
      var denom = Math.pow(1 + s * s, 1.5);
      out.push({
        x: x,
        y: getHeight(x),
        slope: s,
        angle: Math.atan(s),
        curvature: denom > 1e-9 ? (d2 / denom) : 0
      });
      x += dx;
      guard++;
    }

    // 始终补齐精确右端点 x1
    var sEnd = getSlope(end);
    var d2End = getSecondDerivative(end);
    var denomEnd = Math.pow(1 + sEnd * sEnd, 1.5);
    out.push({
      x: end,
      y: getHeight(end),
      slope: sEnd,
      angle: Math.atan(sEnd),
      curvature: denomEnd > 1e-9 ? (d2End / denomEnd) : 0
    });

    return out;
  }

  /**
   * 获取 x 所在的坡段元数据（供实体生成器安排飞跃金币弧、大落差始祖鸟、平缓段木屋）
   */
  function getSegmentAt(x) {
    if (x < 0) {
      return {
        index: -2,
        type: 'pre_intro',
        startX: -Infinity,
        endX: 0,
        width: Infinity,
        amplitude: 0,
        isSteepDrop: false,
        isLaunchCrest: false
      };
    }
    if (x <= state.introLength) {
      return {
        index: -1,
        type: 'intro',
        startX: 0,
        endX: state.introLength,
        width: state.introLength,
        amplitude: 0,
        isSteepDrop: false,
        isLaunchCrest: false
      };
    }
    return findSegment(x);
  }

  /**
   * 获取与 [x0, x1] 相交的所有 HillSegment
   */
  function getSegmentsInRange(x0, x1) {
    if (x1 < state.introLength) return [];
    ensureGeneratedTo(x1);
    var out = [];
    var segs = state.segments;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.endX < x0) continue;
      if (seg.startX > x1) break;
      out.push(seg);
    }
    return out;
  }

  function getDistanceMeters(x) {
    var cfg = getCfg();
    var ppm = (cfg && cfg.PIXELS_PER_METER > 0) ? cfg.PIXELS_PER_METER : 18;
    return Math.max(0, x / ppm);
  }

  // 启动即初始化默认种子，确保开局前渲染可直接采样
  reset(1337);

  var NSTerrain = {
    ORIGIN_Y: state.originY,
    INTRO_LENGTH: state.introLength,
    BASE_SLOPE: state.baseSlope,

    reset: reset,
    getHeight: getHeight,
    getSlope: getSlope,
    getAngle: getAngle,
    getCurvature: getCurvature,
    sampleRange: sampleRange,

    // 实用辅助查询（供窗口 2/3/4 使用）
    getNormal: getNormal,
    getSegmentAt: getSegmentAt,
    getSegmentsInRange: getSegmentsInRange,
    getDistanceMeters: getDistanceMeters,
    getSeed: function () { return state.seed; }
  };

  global.NSTerrain = NSTerrain;
})(typeof window !== 'undefined' ? window : globalThis);
