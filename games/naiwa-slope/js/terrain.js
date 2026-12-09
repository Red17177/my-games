(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // 开局平台与地形常量
  var CABIN_START_X = 280;          // 玩家与黄色木屋起点世界 X（对应 0m）
  var PLATFORM_Y = 340;             // 开局木屋平台基准 Y 高度
  var PLATFORM_LEFT_X = -80;        // 平台左边界（再往左缓慢抬升，供泥石流倾泻而下）
  var PLATFORM_END_X = 430;         // 平台右边界（之后平滑过渡进森林下坡）
  var TRANSITION_SPAN = 420;        // 平台过渡到全下坡的距离（px）

  // 相机动态缩放参数
  var CAM_BASE_ZOOM = 1.0;
  var CAM_MIN_ZOOM = 0.62;
  var CAM_MAX_ZOOM = 1.04;
  var CAM_ZOOM_OUT_RATE = 3.8;      // 高速/腾空时视野拉远响应速率
  var CAM_ZOOM_IN_RATE = 2.1;       // 落地/减速后平滑拉回速率

  // 大跳坡特征分段参数（确定性周期分布，保证每个跳坡平滑且有落差）
  var FEATURE_CELL_LEN = 1280;      // 每 ~71m 一个地形特征槽

  // 种子相位（reset 时可切换，保持同一局内完全确定性 O(1) 查询）
  var state = {
    seed: 1337,
    phaseA: 0.42,
    phaseB: 1.75,
    phaseC: 3.11,
    phaseWave: 0.88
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

  // C2 连续五次平滑插值（0~1）
  function smootherstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  // 确定性哈希（返回 0..1）
  function hashCell(cellIndex, salt) {
    var n = Math.sin((cellIndex + 1) * 127.1 + (state.seed + salt) * 311.7) * 43758.5453123;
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

  // ==================== 颜色解析与无缝插值 ====================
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

  // 默认内置生态回退（防止单独加载 terrain.js 时缺少 SlopeConfig）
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
        baseAngleDeg: 13.0, minAngleDeg: 5.0, maxAngleDeg: 24.0,
        waveAmplitude: 58, waveLength: 520, secondaryAmp: 20, secondaryLen: 210,
        roughness: 0.24, rampChance: 0.28, rockDensity: 0.34, cabinIntervalM: 320, speedScale: 1.0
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
        baseAngleDeg: 16.5, minAngleDeg: 6.0, maxAngleDeg: 31.0,
        waveAmplitude: 86, waveLength: 440, secondaryAmp: 30, secondaryLen: 185,
        roughness: 0.48, rampChance: 0.38, rockDensity: 0.56, cabinIntervalM: 380, speedScale: 1.12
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
        baseAngleDeg: 20.0, minAngleDeg: 8.0, maxAngleDeg: 38.0,
        waveAmplitude: 112, waveLength: 380, secondaryAmp: 40, secondaryLen: 165,
        roughness: 0.72, rampChance: 0.46, rockDensity: 0.78, cabinIntervalM: 440, speedScale: 1.25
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

  /**
   * 获取指定距离（米）对应的森林生态区、过渡权重与无缝插值后的配色/难度参数。
   */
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

  // ==================== 连续无缝下坡山脉曲线 ====================

  /**
   * 解析积分得到平滑单调变陡的基础下坡高度增量（相对于 PLATFORM_Y）：
   * 基础斜率 m(s) = s0 + (sMax - s0) * (1 - exp(-s / L))
   * 其闭式积分为：sMax * s - (sMax - s0) * L * (1 - exp(-s / L))
   * 特点：从 ~13° 随距离平滑递增到 ~22.5°，C∞ 连续、无任何分段拐点。
   */
  function baseDescentIntegral(s) {
    if (s <= 0) return 0;
    var s0 = 0.225;       // 起步坡度 tan(~12.7°)
    var sMax = 0.415;     // 远距离深林坡度 tan(~22.5°)
    var scaleL = 42000;   // 约 2333m 特征渐进距离
    return sMax * s - (sMax - s0) * scaleL * (1 - Math.exp(-s / scaleL));
  }

  /**
   * 计算单个特征槽内的大落差跳坡 / 波浪谷局部形态偏移（保证在槽边界值与导数均为 0）
   */
  function evaluateFeatureOffset(s, difficulty) {
    if (s < 320) return 0;

    var cell = Math.floor(s / FEATURE_CELL_LEN);
    var local = (s - cell * FEATURE_CELL_LEN) / FEATURE_CELL_LEN; // 0..1
    var roll = hashCell(cell, 17);

    // 边界 C2 包络：sin^2(pi * local)，在 local=0 和 local=1 处值与斜率皆为 0
    var env = Math.sin(Math.PI * local);
    env = env * env;

    // 约 42% 槽位生成「大落差跳坡」：前段缓唇起跳（负偏移抬高）+ 后段深谷大落差（正偏移下沉）
    if (roll < 0.42 + difficulty * 0.14) {
      var dropAmp = lerp(64, 128, difficulty) * lerp(0.82, 1.18, hashCell(cell, 31));
      // 非对称跳坡波形：local ~0.26 处形成平滑起跳唇，0.38~0.78 快速跌落
      var kicker = -Math.exp(-Math.pow((local - 0.26) / 0.11, 2)) * (dropAmp * 0.34);
      var dropValley = Math.exp(-Math.pow((local - 0.66) / 0.19, 2)) * (dropAmp * 0.92);
      return env * (kicker + dropValley);
    }

    // 约 33% 槽位生成「连续波浪谷」：3 个丝滑节奏小起伏，适合连跳刷奶豆
    if (roll < 0.78) {
      var waveAmp = lerp(28, 52, difficulty) * lerp(0.85, 1.15, hashCell(cell, 53));
      return env * Math.sin(local * Math.PI * 6) * waveAmp;
    }

    // 其余槽位为「长视野俯冲滑道」：轻微凹弧，便于高速攒势能
    var bowlAmp = lerp(34, 62, difficulty);
    return env * Math.sin(local * Math.PI) * bowlAmp * 0.55;
  }

  /**
   * 连续无缝山脉地面 Y 坐标（Canvas 坐标系：Y 向下增大，因此下坡时 Y 单调增大为主）
   * - worldX <= PLATFORM_LEFT_X：木屋后方上坡（供泥石流从高处涌下）
   * - PLATFORM_LEFT_X < worldX <= PLATFORM_END_X：开局平坦木屋平台
   * - worldX > PLATFORM_END_X：平滑衔接森林连绵下坡、波浪谷与大落差跳坡
   */
  function getGroundY(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return PLATFORM_Y;

    // 1. 木屋平台左侧（泥石流来袭方向）：平滑向左上方抬升
    if (x < PLATFORM_LEFT_X) {
      var backDist = PLATFORM_LEFT_X - x;
      var backBlend = smootherstep(backDist / 260);
      return PLATFORM_Y - backDist * 0.24 * backBlend;
    }

    // 2. 开局平坦木屋平台
    if (x <= PLATFORM_END_X) {
      return PLATFORM_Y;
    }

    // 3. 下坡主山脉：从平台末端以 C2 smoothstep 丝滑引入
    var s = x - PLATFORM_END_X;
    var intro = smootherstep(s / TRANSITION_SPAN);

    // 难度系数随距离（0 -> 4500m）平滑增长 0 -> 1
    var distM = getDistanceMeters(x);
    var difficulty = clamp(distM / 4500, 0, 1);

    // 基准下坡趋势
    var baseY = baseDescentIntegral(s);

    // 森林主起伏长波（波长随生态区平滑收紧的等效多频叠加，保证全局导数有界且连续）
    var ampPrimary = lerp(52, 92, difficulty);
    var ampSecondary = lerp(18, 36, difficulty);
    var ampRipple = lerp(7, 15, difficulty);

    var wave1 = Math.sin(s * 0.0044 + state.phaseA) * ampPrimary;
    var wave2 = Math.sin(s * 0.0102 + state.phaseB) * ampSecondary;
    var wave3 = Math.cos(s * 0.0178 + state.phaseC) * ampRipple;

    // 让起步处波浪也从 0 平滑起振（乘 intro）
    var waves = (wave1 + wave2 + wave3);

    // 周期性大落差跳坡 & 波浪谷
    var featureY = evaluateFeatureOffset(s, difficulty);

    return PLATFORM_Y + intro * (baseY + waves + featureY);
  }

  /**
   * 坡面斜率 dy/dx（通过高精度中心差分计算，并保证绝不出现垂直断崖或陡逆坡）
   */
  function getSlope(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return 0;
    var h = 4;
    var dy = getGroundY(x + h) - getGroundY(x - h);
    var slope = dy / (2 * h);
    // 安全限幅：最陡下坡 <= ~42°，局部起跳唇上翘 <= ~14°
    return clamp(slope, -0.25, 0.90);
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
      ny: -Math.cos(angle)
    };
  }

  /**
   * 批量采样区间地形折线点（用于 Canvas 绘制连续山坡）
   */
  function samplePolyline(startX, endX, stepPx) {
    var step = Math.max(4, Number(stepPx) || 16);
    var pts = [];
    for (var x = startX; x <= endX; x += step) {
      pts.push({ x: x, y: getGroundY(x) });
    }
    if (pts.length === 0 || pts[pts.length - 1].x < endX) {
      pts.push({ x: endX, y: getGroundY(endX) });
    }
    return pts;
  }

  // ==================== 动态远景相机缩放 ====================

  /**
   * 计算动态远景缩放：
   * - 飞得越高（altitude 越大）、滑得越快（speed 越大），视野自动拉远（zoom 减小）
   * - 仅传 (speed, altitude) 返回目标 zoom；
   * - 传入 (speed, altitude, currentZoom, dt) 返回经非对称平滑滤波后的本帧 zoom（拉远爽快、落地平滑拉回）。
   */
  function getCameraZoom(speed, altitude, currentZoom, dt) {
    var spd = Math.max(0, Number(speed) || 0);
    var alt = Math.max(0, Number(altitude) || 0);

    var cfg = getConfig();
    var baseSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.baseSpeed) || 320;
    var maxBoostSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.maxBoostSpeed) || 1080;

    // 速度拉远因子（超过 baseSpeed 后平滑展开，最高贡献 0.16 拉远）
    var speedNorm = clamp((spd - baseSpeed * 0.92) / (maxBoostSpeed - baseSpeed * 0.92), 0, 1);
    var speedZoomOut = Math.pow(speedNorm, 0.85) * 0.16;

    // 离地高度拉远因子（高度超过 28px 后逐渐拉远，最高贡献 0.24 拉远）
    var altNorm = clamp((alt - 28) / 360, 0, 1);
    var altZoomOut = Math.pow(altNorm, 0.78) * 0.24;

    var targetZoom = clamp(CAM_BASE_ZOOM - speedZoomOut - altZoomOut, CAM_MIN_ZOOM, CAM_MAX_ZOOM);

    if (typeof currentZoom !== 'number' || !isFinite(currentZoom) || typeof dt !== 'number' || dt <= 0) {
      return targetZoom;
    }

    var rate = targetZoom < currentZoom ? CAM_ZOOM_OUT_RATE : CAM_ZOOM_IN_RATE;
    var alpha = 1 - Math.exp(-rate * dt);
    return lerp(currentZoom, targetZoom, alpha);
  }

  function reset(seed) {
    var s = (typeof seed === 'number' && isFinite(seed))
      ? Math.floor(seed)
      : Math.floor(Math.random() * 100000);
    state.seed = s;
    state.phaseA = (Math.abs(Math.sin(s * 0.17)) * 6.28318);
    state.phaseB = (Math.abs(Math.cos(s * 0.31)) * 6.28318);
    state.phaseC = (Math.abs(Math.sin(s * 0.53 + 1.2)) * 6.28318);
    state.phaseWave = (Math.abs(Math.cos(s * 0.71)) * 6.28318);
    return state.seed;
  }

  var SlopeTerrain = {
    CABIN_START_X: CABIN_START_X,
    PLATFORM_Y: PLATFORM_Y,
    PLATFORM_END_X: PLATFORM_END_X,

    reset: reset,
    getGroundY: getGroundY,
    getSlope: getSlope,
    getSlopeAngle: getSlopeAngle,
    getSlopeDeg: getSlopeDeg,
    getNormal: getNormal,
    sample: sample,
    samplePolyline: samplePolyline,

    getDistanceMeters: getDistanceMeters,
    metersToWorldX: metersToWorldX,
    getBiome: getBiome,
    lerpColor: lerpColor,

    getCameraZoom: getCameraZoom
  };

  global.SlopeTerrain = SlopeTerrain;
})(window);
