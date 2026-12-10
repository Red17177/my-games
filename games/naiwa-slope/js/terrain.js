(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;
  var PI = Math.PI;
  var TWO_PI = Math.PI * 2;

  // 开局平台与地形常量
  var CABIN_START_X = 280;          // 玩家与黄色木屋起点世界 X（对应 0m）
  var PLATFORM_Y = 340;             // 开局木屋平台基准 Y 高度
  var PLATFORM_LEFT_X = -80;        // 平台左边界（再往左平滑抬升，供泥石流倾泻而下）
  var PLATFORM_END_X = 420;         // 平台右边界（之后 320px 平滑引入连续波浪下坡）
  var TRANSITION_SPAN = 320;        // 平台过渡到全下坡的距离（px）

  // 局部坡度安全爽滑区间：[-6°, +31°]
  var MIN_SAFE_SLOPE = Math.tan(-5.6 * DEG_TO_RAD);  // ~ -0.0980
  var MAX_SAFE_SLOPE = Math.tan(30.4 * DEG_TO_RAD);  // ~ +0.5867

  // 相机动态缩放参数（贴地 1.0 -> 高速 ~0.88 -> 高空 360px 缩小至 0.56）
  var CAM_BASE_ZOOM = 1.0;
  var CAM_MIN_ZOOM = 0.56;
  var CAM_MAX_ZOOM = 1.0;
  var CAM_ZOOM_OUT_RATE = 4.8;      // 高空/高速缩小快
  var CAM_ZOOM_IN_RATE = 2.4;       // 落地回拉柔和

  // 种子与确定性分段波浪缓存
  var state = {
    seed: 1337,
    segments: [],
    introEndY: PLATFORM_Y
  };

  function getConfig() {
    return global.SlopeConfig || null;
  }

  function getPixelsPerMeter() {
    var cfg = getConfig();
    if (cfg && cfg.CANVAS && cfg.CANVAS.pixelsPerMeter > 0) {
      return cfg.CANVAS.pixelsPerMeter;
    }
    return 18;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smootherstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  // 确定性哈希（返回 [0, 1)）
  function hash01(index, salt) {
    var n = Math.sin((index + 1) * 127.1 + (state.seed + salt) * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  /**
   * 距离换算：worldX -> 米（木屋起点 CABIN_START_X 为 0m）
   */
  function getDistanceMeters(worldX) {
    var ppm = getPixelsPerMeter();
    return Math.max(0, (worldX - CABIN_START_X) / ppm);
  }

  function metersToWorldX(distMeters) {
    var ppm = getPixelsPerMeter();
    return CABIN_START_X + Math.max(0, Number(distMeters) || 0) * ppm;
  }

  // ==================== 颜色解析与无缝生态插值 ====================

  function parseColor(colorStr) {
    if (!colorStr || typeof colorStr !== 'string') {
      return { r: 128, g: 128, b: 128, a: 1 };
    }
    var s = colorStr.trim();
    if (s.charAt(0) === '#') {
      var hex = s.slice(1);
      if (hex.length === 3) {
        hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
      }
      var num = parseInt(hex, 16);
      if (!isNaN(num)) {
        return {
          r: (num >> 16) & 255,
          g: (num >> 8) & 255,
          b: num & 255,
          a: 1
        };
      }
    }
    var m = s.match(/rgba?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (m) {
      return {
        r: Number(m[1]) || 0,
        g: Number(m[2]) || 0,
        b: Number(m[3]) || 0,
        a: m[4] !== undefined ? Number(m[4]) : 1
      };
    }
    return { r: 128, g: 128, b: 128, a: 1 };
  }

  function lerpColor(c1, c2, t) {
    var w = clamp(t, 0, 1);
    if (w <= 0.0001) return c1;
    if (w >= 0.9999) return c2;
    var a = parseColor(c1);
    var b = parseColor(c2);
    var r = Math.round(lerp(a.r, b.r, w));
    var g = Math.round(lerp(a.g, b.g, w));
    var bl = Math.round(lerp(a.b, b.b, w));
    var al = lerp(a.a, b.a, w);
    if (al >= 0.999) {
      return 'rgb(' + r + ',' + g + ',' + bl + ')';
    }
    return 'rgba(' + r + ',' + g + ',' + bl + ',' + al.toFixed(3) + ')';
  }

  function blendObjects(objA, objB, t, isColorObj) {
    var out = {};
    var key;
    for (key in objA) {
      if (!Object.prototype.hasOwnProperty.call(objA, key)) continue;
      var va = objA[key];
      var vb = objB && Object.prototype.hasOwnProperty.call(objB, key) ? objB[key] : va;
      if (isColorObj && typeof va === 'string' && typeof vb === 'string') {
        out[key] = lerpColor(va, vb, t);
      } else if (typeof va === 'number' && typeof vb === 'number') {
        out[key] = lerp(va, vb, t);
      } else {
        out[key] = t < 0.5 ? va : vb;
      }
    }
    return out;
  }

  var FALLBACK_BIOMES = [
    {
      id: 'morning_pine',
      name: '晨光松林',
      icon: '🌲',
      startM: 0,
      endM: 1500,
      palette: {
        skyTop: '#6ec6e8', skyMid: '#b9e8dd', skyBottom: '#fff3cf',
        sunColor: '#fff6b3', sunGlow: 'rgba(255, 240, 166, 0.42)',
        mistColor: 'rgba(232, 248, 236, 0.5)', farMountain: '#6fa09c',
        midHill: '#4c8866', treeFar: '#2e6a4a', treeNear: '#215338',
        groundTop: '#78c264', groundEdge: '#5ca34d', groundSoil: '#6e4c30',
        groundDeep: '#4a311e', rockLight: '#9ca8a4', rockDark: '#5b6764',
        cabinWall: '#f4c542', cabinRoof: '#b85c28', particleColor: '#d9f7b5'
      },
      slope: {
        baseAngleDeg: 17.0, minAngleDeg: -4.0, maxAngleDeg: 27.5,
        waveAmplitude: 28, waveLength: 640, secondaryAmp: 12, secondaryLen: 300,
        roughness: 0.22, rampChance: 0.34, rockDensity: 0.32, cabinIntervalM: 320, speedScale: 1.0
      }
    },
    {
      id: 'autumn_maple',
      name: '秋叶红枫谷',
      icon: '🍁',
      startM: 1500,
      endM: 3500,
      palette: {
        skyTop: '#5d98c4', skyMid: '#f2c58a', skyBottom: '#ffe6b8',
        sunColor: '#ffe08a', sunGlow: 'rgba(255, 198, 102, 0.46)',
        mistColor: 'rgba(255, 224, 178, 0.44)', farMountain: '#9c7874',
        midHill: '#b8683c', treeFar: '#c74c2c', treeNear: '#8f2d1e',
        groundTop: '#e39a42', groundEdge: '#c26f27', groundSoil: '#754124',
        groundDeep: '#4c2614', rockLight: '#a68c7c', rockDark: '#634d42',
        cabinWall: '#f2ba3d', cabinRoof: '#8f321e', particleColor: '#ff7b3b'
      },
      slope: {
        baseAngleDeg: 18.8, minAngleDeg: -5.0, maxAngleDeg: 29.0,
        waveAmplitude: 34, waveLength: 590, secondaryAmp: 14, secondaryLen: 275,
        roughness: 0.36, rampChance: 0.42, rockDensity: 0.50, cabinIntervalM: 380, speedScale: 1.08
      }
    },
    {
      id: 'sunset_ancient',
      name: '夕阳古林',
      icon: '🌅',
      startM: 3500,
      endM: Infinity,
      palette: {
        skyTop: '#3c2e66', skyMid: '#c4565e', skyBottom: '#ffae57',
        sunColor: '#ffcf6b', sunGlow: 'rgba(255, 140, 74, 0.5)',
        mistColor: 'rgba(255, 168, 107, 0.34)', farMountain: '#573a5e',
        midHill: '#6c384a', treeFar: '#3d2a42', treeNear: '#261b2e',
        groundTop: '#9c6e46', groundEdge: '#734932', groundSoil: '#4a2b25',
        groundDeep: '#2b1718', rockLight: '#7b6878', rockDark: '#423545',
        cabinWall: '#e6a832', cabinRoof: '#6e2a2a', particleColor: '#ffd975'
      },
      slope: {
        baseAngleDeg: 20.2, minAngleDeg: -5.5, maxAngleDeg: 30.5,
        waveAmplitude: 38, waveLength: 550, secondaryAmp: 16, secondaryLen: 250,
        roughness: 0.48, rampChance: 0.48, rockDensity: 0.66, cabinIntervalM: 440, speedScale: 1.15
      }
    }
  ];

  function getBiomesList() {
    var cfg = getConfig();
    if (cfg && Array.isArray(cfg.BIOMES) && cfg.BIOMES.length > 0) {
      return cfg.BIOMES;
    }
    return FALLBACK_BIOMES;
  }

  function getBiome(distMeters, blendWindowM) {
    var d = Math.max(0, Number(distMeters) || 0);
    var win = (typeof blendWindowM === 'number' && blendWindowM > 0) ? blendWindowM : 180;
    var biomes = getBiomesList();

    var idx = 0;
    for (var i = biomes.length - 1; i >= 0; i--) {
      if (d >= biomes[i].startM) {
        idx = i;
        break;
      }
    }

    var current = biomes[idx];
    var next = biomes[idx + 1] || null;
    var rawBlend = 0;
    var progress = 1;

    if (isFinite(current.endM) && current.endM > current.startM) {
      progress = clamp((d - current.startM) / (current.endM - current.startM), 0, 1);
      if (next) {
        var remain = current.endM - d;
        if (remain < win) {
          rawBlend = smootherstep(1 - remain / win);
        }
      }
    }

    var palette = next && rawBlend > 0
      ? blendObjects(current.palette, next.palette, rawBlend, true)
      : blendObjects(current.palette, current.palette, 0, true);

    var slope = next && rawBlend > 0
      ? blendObjects(current.slope, next.slope, rawBlend, false)
      : blendObjects(current.slope, current.slope, 0, false);

    return {
      index: idx,
      id: current.id,
      name: current.name,
      icon: current.icon,
      biome: current,
      nextBiome: next,
      blend: rawBlend,
      weight: rawBlend,
      progress: progress,
      palette: palette,
      slope: slope
    };
  }

  // ==================== C2 连续分段波浪曲线（解析积分，零断崖、零突变） ====================
  //
  // 每段斜率函数（t ∈ [0, 1]）：
  //   m(t) = m0 + (m1 - m0) * 0.5 * (1 - cos(π t)) + amp * 0.5 * (1 - cos(2π t))
  // 性质：
  //   1. m(0) = m0, m(1) = m1, 且 m'(0) = m'(1) = 0 -> 相邻段之间 Y、Y'、Y'' 严格 C2 连续！
  //   2. 解析积分：
  //      Y(t) = startY + L * [ m0 * t + (m1 - m0) * (0.5 * t - sin(π t) / (2π))
  //                                    + amp * (0.5 * t - sin(2π t) / (4π)) ]
  //   3. 每 4 段构成一个经典《滑雪大冒险》节奏循环：
  //      gentle（平缓提速）-> crest（冲坡起飞凸丘）-> valley（宽敞大俯冲着陆凹谷）-> steep（爽滑大陡坡）

  function evalSegmentSlope(seg, t) {
    var u = clamp(t, 0, 1);
    var sCurve = 0.5 * (1 - Math.cos(PI * u));
    var bLobe = 0.5 * (1 - Math.cos(TWO_PI * u));
    return seg.m0 + (seg.m1 - seg.m0) * sCurve + seg.amp * bLobe;
  }

  function evalSegmentY(seg, t) {
    var u = clamp(t, 0, 1);
    var intS = 0.5 * u - Math.sin(PI * u) / TWO_PI;
    var intB = 0.5 * u - Math.sin(TWO_PI * u) / (4 * PI);
    return seg.startY + seg.length * (seg.m0 * u + (seg.m1 - seg.m0) * intS + seg.amp * intB);
  }

  /**
   * 约束单段 amp，确保整段解析斜率严格处于 [-5.6°, +30.4°] 安全爽滑区间内
   */
  function clampSegmentAmp(m0, m1, amp) {
    var safeAmp = amp;
    for (var iter = 0; iter < 2; iter++) {
      var minM = Infinity;
      var maxM = -Infinity;
      for (var k = 0; k <= 16; k++) {
        var u = k / 16;
        var sCurve = 0.5 * (1 - Math.cos(PI * u));
        var bLobe = 0.5 * (1 - Math.cos(TWO_PI * u));
        var val = m0 + (m1 - m0) * sCurve + safeAmp * bLobe;
        if (val < minM) minM = val;
        if (val > maxM) maxM = val;
      }
      if (minM < MIN_SAFE_SLOPE && safeAmp < 0) {
        var excessLow = MIN_SAFE_SLOPE - minM;
        safeAmp += excessLow * 1.05;
      }
      if (maxM > MAX_SAFE_SLOPE && safeAmp > 0) {
        var excessHigh = maxM - MAX_SAFE_SLOPE;
        safeAmp -= excessHigh * 1.05;
      }
    }
    return safeAmp;
  }

  var CYCLE_KINDS = ['gentle', 'crest', 'valley', 'steep'];

  function resetSegments() {
    state.segments = [];

    // 第 0 段：开局平滑引入段 [PLATFORM_END_X(420), 740]（320px 从 0° 平滑过渡至 16.5°）
    var introM1 = Math.tan(16.5 * DEG_TO_RAD);
    var introSeg = {
      index: 0,
      id: 'seg_0',
      kind: 'gentle',
      startX: PLATFORM_END_X,
      endX: PLATFORM_END_X + TRANSITION_SPAN,
      length: TRANSITION_SPAN,
      startY: PLATFORM_Y,
      m0: 0,
      m1: introM1,
      amp: 0
    };
    introSeg.endY = evalSegmentY(introSeg, 1);
    introSeg.peakX = introSeg.startX + introSeg.length * 0.5;
    introSeg.launchAngle = Math.atan(evalSegmentSlope(introSeg, 0.5));
    introSeg.dropHeight = Math.max(0, introSeg.endY - introSeg.startY);

    state.segments.push(introSeg);
    state.introEndY = introSeg.endY;
  }

  function appendNextSegment() {
    var prev = state.segments[state.segments.length - 1];
    var idx = prev.index + 1;
    var kind = CYCLE_KINDS[(idx - 1) % 4];
    var startX = prev.endX;
    var startY = prev.endY;
    var m0 = prev.m1;

    var distM = getDistanceMeters(startX);
    var diff = clamp(distM / 4200, 0, 1); // 0 -> 1 随距离平缓增强坡度与起伏

    var rLen = hash01(idx, 11);
    var rEnd = hash01(idx, 23);
    var rAmp = hash01(idx, 37);

    var length = 540;
    var targetEndDeg = 17.5;
    var amp = 0;
    var peakT = 0.5;

    if (kind === 'gentle') {
      // 平缓滑行蓄速段：14.5° ~ 18.5°
      length = 480 + rLen * 200;
      targetEndDeg = lerp(15.2, 18.2, diff) + (rEnd - 0.5) * 2.4;
      amp = (rAmp - 0.5) * 0.04;
      peakT = 0.5;
    } else if (kind === 'crest') {
      // 冲坡起飞凸丘：坡顶平滑抬缓至 -2.5° ~ +5.5°，后半段迅速转向 22°~26.5° 抛飞坡肩
      length = 340 + rLen * 110;
      targetEndDeg = lerp(22.0, 26.2, diff) + (rEnd - 0.5) * 2.4;
      var m1Raw = Math.tan(targetEndDeg * DEG_TO_RAD);
      // 目标坡顶斜率：早期约 +3°~+6.5°（柔和抬缓），中后期出现 -2.5°~+3.5° 的微凸起飞唇
      var crestApexDeg = lerp(4.2, -1.2, diff) + (rAmp - 0.5) * 4.4;
      crestApexDeg = clamp(crestApexDeg, -4.5, 8.2);
      var targetApexSlope = Math.tan(crestApexDeg * DEG_TO_RAD);
      amp = targetApexSlope - 0.5 * (m0 + m1Raw);
      peakT = 0.48;
    } else if (kind === 'valley') {
      // 漫长宽敞大俯冲着陆凹谷：承接 22°~26.5° 着陆，中段保持 22°~28° 宽敞顺滑，尾部收回 16°~19.5°
      length = 640 + rLen * 200;
      targetEndDeg = lerp(16.2, 19.6, diff) + (rEnd - 0.5) * 2.2;
      var valleyPeakDeg = lerp(23.5, 28.0, diff) + (rAmp - 0.5) * 2.6;
      var m1Val = Math.tan(targetEndDeg * DEG_TO_RAD);
      amp = Math.max(0.015, Math.tan(valleyPeakDeg * DEG_TO_RAD) - 0.5 * (m0 + m1Val));
      peakT = 0.46;
    } else {
      // steep：高速俯冲大陡坡（中段 23°~29.5°），尾部柔和回落至 15.5°~19° 衔接下一个 gentle
      length = 480 + rLen * 180;
      targetEndDeg = lerp(15.5, 19.0, diff) + (rEnd - 0.5) * 2.2;
      var steepPeakDeg = lerp(23.8, 29.2, diff) + (rAmp - 0.5) * 2.4;
      var m1Steep = Math.tan(targetEndDeg * DEG_TO_RAD);
      amp = Math.max(0.03, Math.tan(steepPeakDeg * DEG_TO_RAD) - 0.5 * (m0 + m1Steep));
      peakT = 0.5;
    }

    var m1 = clamp(Math.tan(targetEndDeg * DEG_TO_RAD), MIN_SAFE_SLOPE, MAX_SAFE_SLOPE);
    amp = clampSegmentAmp(m0, m1, amp);

    var seg = {
      index: idx,
      id: 'seg_' + idx,
      kind: kind,
      startX: startX,
      endX: startX + length,
      length: length,
      startY: startY,
      m0: m0,
      m1: m1,
      amp: amp
    };
    seg.endY = evalSegmentY(seg, 1);

    // 精确定位 crest 极值（最小斜率点）或 valley/steep 最大斜率点作为 peakX
    if (kind === 'crest') {
      var bestT = peakT;
      var minS = Infinity;
      for (var c = 2; c <= 14; c++) {
        var tc = c / 16;
        var sc = evalSegmentSlope(seg, tc);
        if (sc < minS) {
          minS = sc;
          bestT = tc;
        }
      }
      peakT = bestT;
    } else if (kind === 'valley' || kind === 'steep') {
      var bestMaxT = peakT;
      var maxS = -Infinity;
      for (var v = 2; v <= 14; v++) {
        var tv = v / 16;
        var sv = evalSegmentSlope(seg, tv);
        if (sv > maxS) {
          maxS = sv;
          bestMaxT = tv;
        }
      }
      peakT = bestMaxT;
    }

    seg.peakX = seg.startX + seg.length * peakT;
    seg.peakY = evalSegmentY(seg, peakT);
    seg.launchAngle = Math.atan(evalSegmentSlope(seg, peakT));
    seg.dropHeight = Math.max(0, seg.endY - seg.startY);

    state.segments.push(seg);
    return seg;
  }

  function ensureSegmentsUpTo(worldX) {
    if (state.segments.length === 0) {
      resetSegments();
    }
    var targetX = Math.max(PLATFORM_END_X + TRANSITION_SPAN, Number(worldX) || 0);
    while (state.segments[state.segments.length - 1].endX < targetX + 1200) {
      appendNextSegment();
    }
  }

  function findSegmentAt(worldX) {
    ensureSegmentsUpTo(worldX);
    var segs = state.segments;
    var lo = 0;
    var hi = segs.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var seg = segs[mid];
      if (worldX < seg.startX) {
        hi = mid - 1;
      } else if (worldX > seg.endX) {
        lo = mid + 1;
      } else {
        return seg;
      }
    }
    return segs[segs.length - 1];
  }

  // ==================== 平台左侧泥石流引坡（与 PLATFORM_LEFT_X 处 C2 连续） ====================
  var BACK_TRANSITION = 260;
  var BACK_SLOPE = 0.24;

  function evalLeftBackY(worldX) {
    var u = PLATFORM_LEFT_X - worldX; // u > 0
    if (u <= BACK_TRANSITION) {
      var t = u / BACK_TRANSITION;
      var intS = 0.5 * t - Math.sin(PI * t) / TWO_PI;
      return PLATFORM_Y - BACK_SLOPE * BACK_TRANSITION * intS;
    }
    var baseDrop = BACK_SLOPE * BACK_TRANSITION * 0.5;
    return PLATFORM_Y - baseDrop - BACK_SLOPE * (u - BACK_TRANSITION);
  }

  function evalLeftBackSlope(worldX) {
    var u = PLATFORM_LEFT_X - worldX;
    if (u <= BACK_TRANSITION) {
      var t = u / BACK_TRANSITION;
      return BACK_SLOPE * 0.5 * (1 - Math.cos(PI * t));
    }
    return BACK_SLOPE;
  }

  // ==================== 地形核心查询 API ====================

  /**
   * 彻底取消悬崖断崖：恒返回 false（保留接口防外部引用报错）
   */
  function isOverCliff() {
    return false;
  }

  /**
   * 彻底取消悬崖断崖：恒返回 null（保留接口防外部引用报错）
   */
  function getCliffGapInfo() {
    return null;
  }

  /**
   * 连续无断崖地形高度 Y 查询
   */
  function getGroundY(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return PLATFORM_Y;

    if (x < PLATFORM_LEFT_X) {
      return evalLeftBackY(x);
    }
    if (x <= PLATFORM_END_X) {
      return PLATFORM_Y;
    }

    var seg = findSegmentAt(x);
    var t = (x - seg.startX) / seg.length;
    return evalSegmentY(seg, t);
  }

  /**
   * 精确解析坡面斜率 dy/dx（严格连续无突变，任意位置处于 [-6°, +31°]）
   */
  function getSlope(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return 0;

    if (x < PLATFORM_LEFT_X) {
      return evalLeftBackSlope(x);
    }
    if (x <= PLATFORM_END_X) {
      return 0;
    }

    var seg = findSegmentAt(x);
    var t = (x - seg.startX) / seg.length;
    return evalSegmentSlope(seg, t);
  }

  /**
   * 坡度角（弧度，正值代表向右下方倾斜）
   */
  function getSlopeAngle(worldX) {
    return Math.atan(getSlope(worldX));
  }

  /**
   * 坡度角（角度制）
   */
  function getSlopeDeg(worldX) {
    return getSlopeAngle(worldX) * RAD_TO_DEG;
  }

  /**
   * 坡面单位法向量（指向天空上方，ny < 0）
   */
  function getNormal(worldX) {
    var ang = getSlopeAngle(worldX);
    return {
      nx: Math.sin(ang),
      ny: -Math.cos(ang)
    };
  }

  /**
   * 一次采样指定 worldX 处的全部地形几何数据
   */
  function sample(worldX) {
    var y = getGroundY(worldX);
    var slope = getSlope(worldX);
    var angle = Math.atan(slope);
    return {
      x: worldX,
      y: y,
      slope: slope,
      angle: angle,
      deg: angle * RAD_TO_DEG,
      nx: Math.sin(angle),
      ny: -Math.cos(angle),
      overCliff: false,
      cliff: null
    };
  }

  /**
   * 批量采样区间地形折线点
   */
  function samplePolyline(startX, endX, stepPx) {
    var step = Math.max(4, Number(stepPx) || 16);
    var pts = [];
    var x = startX;
    while (x <= endX) {
      pts.push({ x: x, y: getGroundY(x), overCliff: false });
      x += step;
    }
    if (pts.length === 0 || pts[pts.length - 1].x < endX) {
      pts.push({ x: endX, y: getGroundY(endX), overCliff: false });
    }
    return pts;
  }

  /**
   * 地形特征查询 API：返回与 [fromX, toX] 相交的所有分段特征列表
   * 供 entities.js 沿凸丘起跳抛物线与凹谷贴地线精准排布金币、警示牌与木屋
   */
  function getUpcomingFeatures(fromX, toX) {
    var lo = Number(fromX);
    var hi = Number(toX);
    if (!isFinite(lo)) lo = PLATFORM_END_X;
    if (!isFinite(hi)) hi = lo + 2400;
    if (hi < lo) {
      var tmp = lo;
      lo = hi;
      hi = tmp;
    }

    ensureSegmentsUpTo(hi);
    var segs = state.segments;
    var out = [];
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.endX < lo) continue;
      if (seg.startX > hi) break;
      out.push({
        id: seg.id,
        kind: seg.kind,
        startX: seg.startX,
        peakX: seg.peakX,
        endX: seg.endX,
        launchAngle: seg.launchAngle,
        dropHeight: seg.dropHeight
      });
    }
    return out;
  }

  // ==================== 神级高空拉远镜头算法 ====================

  /**
   * 动态缩放：
   * - 贴地常态 1.0
   * - 高速微缩至 ~0.88
   * - 高空腾空（altitude 30px -> 360px）平滑缩小至 0.56
   * - 缩小快（4.8）、落地回拉柔和（2.4）
   */
  function getCameraZoom(speed, altitude, currentZoom, dt) {
    var spd = Math.max(0, Number(speed) || 0);
    var alt = Math.max(0, Number(altitude) || 0);

    var cfg = getConfig();
    var baseSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.baseSpeed) || 390;
    var maxBoostSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.maxBoostSpeed) || 840;

    // 高速微缩因子（贴地满速 ~0.88）
    var speedNorm = clamp((spd - baseSpeed) / Math.max(1, maxBoostSpeed - baseSpeed), 0, 1);
    var speedZoomOut = Math.pow(speedNorm, 0.90) * 0.12;

    // 高空拉远因子（altitude 从 30px 到 360px 缩至 0.56）
    var altNorm = clamp((alt - 30) / 330, 0, 1);
    var altZoomOut = Math.pow(altNorm, 0.72) * 0.44;

    var targetZoom = clamp(CAM_BASE_ZOOM - speedZoomOut - altZoomOut, CAM_MIN_ZOOM, CAM_MAX_ZOOM);

    if (typeof currentZoom !== 'number' || !isFinite(currentZoom) || typeof dt !== 'number' || dt <= 0) {
      return targetZoom;
    }

    var rate = targetZoom < currentZoom ? CAM_ZOOM_OUT_RATE : CAM_ZOOM_IN_RATE;
    var alpha = 1 - Math.exp(-rate * dt);
    return clamp(lerp(currentZoom, targetZoom, alpha), CAM_MIN_ZOOM, CAM_MAX_ZOOM);
  }

  /**
   * 高空拉远镜头目标计算：
   * - 返回 { x, y, zoom }，画面恒定 0° 水平
   * - 计算脚下真实地面高度 groundY = getGroundY(player.x + 120)
   * - 腾空时 camera.y 平滑下移，确保 groundY 始终清晰落在视口底部 74%~84% 之间，
   *   同时主角绝不飞出顶边 16% 以上
   */
  function computeCameraTarget(player, viewportW, viewportH, currentCam, dt) {
    var vw = (typeof viewportW === 'number' && viewportW > 0) ? viewportW : 960;
    var vh = (typeof viewportH === 'number' && viewportH > 0) ? viewportH : 540;

    var px = (player && typeof player.x === 'number' && isFinite(player.x)) ? player.x : CABIN_START_X;
    var groundUnderPlayer = getGroundY(px);
    var py = (player && typeof player.y === 'number' && isFinite(player.y)) ? player.y : groundUnderPlayer;

    var alt = (player && typeof player.altitude === 'number' && isFinite(player.altitude))
      ? Math.max(0, player.altitude)
      : Math.max(0, groundUnderPlayer - py);

    var spd = (player && typeof player.speed === 'number' && isFinite(player.speed))
      ? player.speed
      : Math.hypot((player && player.vx) || 0, (player && player.vy) || 0);

    var hasCurrent = Boolean(currentCam && typeof currentCam.x === 'number' && typeof currentCam.y === 'number');
    var hasDt = typeof dt === 'number' && isFinite(dt) && dt > 0;

    var prevZoom = (currentCam && typeof currentCam.zoom === 'number' && isFinite(currentCam.zoom))
      ? currentCam.zoom
      : undefined;

    var zoom = getCameraZoom(spd, alt, hasDt ? prevZoom : undefined, hasDt ? dt : 0);
    var visW = vw / zoom;
    var visH = vh / zoom;

    // 水平领先：主角位于视口左起 ~26% 处，右侧留足前瞻，左侧清晰看到泥石流
    var leadRatio = lerp(0.27, 0.23, clamp(alt / 300, 0, 1));
    var targetX = px - visW * leadRatio;

    // 纵向智能框景：基于脚下前瞻地面 groundY = getGroundY(player.x + 120)
    var groundY = getGroundY(px + 120);
    var altWeight = clamp(alt / 320, 0, 1);

    // 贴地时坡面位于底部 75%，高空时 camera.y 相对主角平滑下移，使坡面稳居底部 75%~82% 之间
    var groundScreenRatio = lerp(0.75, 0.815, altWeight);
    var targetY = groundY - visH * groundScreenRatio;

    // 安全护栏 1：确保主角不飞出视口顶边 16% 以上
    var maxCamYForPlayerTop = py - visH * 0.16;
    if (targetY > maxCamYForPlayerTop) {
      targetY = maxCamYForPlayerTop;
    }

    // 安全护栏 2：尽量把 groundY 保持在 [74%, 84%] 可见带内（除非主角已逼近顶边 16%）
    var minCamYForGround = groundY - visH * 0.84;
    var maxCamYForGround = groundY - visH * 0.74;
    if (targetY < minCamYForGround) {
      targetY = Math.min(minCamYForGround, maxCamYForPlayerTop);
    } else if (targetY > maxCamYForGround) {
      targetY = maxCamYForGround;
    }

    if (!hasCurrent || !hasDt) {
      return {
        x: targetX,
        y: targetY,
        zoom: zoom
      };
    }

    var alphaX = 1 - Math.exp(-12.0 * dt);
    var alphaY = 1 - Math.exp(-8.8 * dt);
    return {
      x: lerp(currentCam.x, targetX, alphaX),
      y: lerp(currentCam.y, targetY, alphaY),
      zoom: zoom
    };
  }

  function reset(seed) {
    var s = (typeof seed === 'number' && isFinite(seed))
      ? Math.floor(seed)
      : Math.floor(Math.random() * 100000);
    state.seed = s;
    resetSegments();
    return state.seed;
  }

  // 默认初始化基础段表
  resetSegments();

  var SlopeTerrain = {
    CABIN_START_X: CABIN_START_X,
    PLATFORM_LEFT_X: PLATFORM_LEFT_X,
    PLATFORM_Y: PLATFORM_Y,
    PLATFORM_END_X: PLATFORM_END_X,
    TRANSITION_SPAN: TRANSITION_SPAN,

    reset: reset,
    getGroundY: getGroundY,
    getSlope: getSlope,
    getSlopeAngle: getSlopeAngle,
    getSlopeDeg: getSlopeDeg,
    getNormal: getNormal,
    sample: sample,
    samplePolyline: samplePolyline,
    getUpcomingFeatures: getUpcomingFeatures,

    isOverCliff: isOverCliff,
    getCliffGapInfo: getCliffGapInfo,

    getDistanceMeters: getDistanceMeters,
    metersToWorldX: metersToWorldX,
    getBiome: getBiome,
    lerpColor: lerpColor,

    getCameraZoom: getCameraZoom,
    computeCameraTarget: computeCameraTarget
  };

  global.SlopeTerrain = SlopeTerrain;
})(typeof window !== 'undefined' ? window : globalThis);
