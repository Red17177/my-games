(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  // 开局平台与地形常量
  var CABIN_START_X = 280;          // 玩家与黄色木屋起点世界 X（对应 0m）
  var PLATFORM_Y = 340;             // 开局木屋平台基准 Y 高度
  var PLATFORM_LEFT_X = -80;        // 平台左边界（再往左缓慢抬升，供泥石流倾泻而下）
  var PLATFORM_END_X = 430;         // 平台右边界（之后平滑过渡进森林下坡）
  var TRANSITION_SPAN = 380;        // 平台过渡到全下坡的距离（px）

  // 舒适主坡度区间：14° ~ 20°
  var MIN_DOWNHILL_DEG = 14.0;
  var MAX_DOWNHILL_DEG = 20.0;
  var MIN_DOWNHILL_SLOPE = Math.tan(MIN_DOWNHILL_DEG * DEG_TO_RAD); // ~0.2493
  var MAX_DOWNHILL_SLOPE = Math.tan(MAX_DOWNHILL_DEG * DEG_TO_RAD); // ~0.3640

  // 周期性「悬崖峭壁断崖（cliff gap）」参数：350m 之后才开始生成（前期零断崖）
  // 350m = 280 + 350 * 18 = 6580px；加上 125px 扰动缓冲 -> 首座断崖基准 6760px（实测首崖 >= 353m）
  var CLIFF_FIRST_M = 350;
  var CLIFF_FIRST_X = 6760;         // 首座悬崖断崖起始基准 X（严格在 350m 之后）
  var CLIFF_CELL_STRIDE = 1350;     // 断崖槽平均步距（配合 ±125px 扰动，相邻断崖严格落在 1100~1600px）
  var CLIFF_JITTER_X = 125;         // 槽位中心扰动幅度 -> 相邻断崖间隔严格 1100 ~ 1600px
  var CLIFF_MIN_WIDTH = 130;        // 断崖最小宽度 (px)
  var CLIFF_MAX_WIDTH = 200;        // 断崖最大宽度 (px)
  var CLIFF_LIP_LEN = 64;           // 左侧悬崖起跳唇口长度 (px)
  var CLIFF_WALL_SPAN = 12;         // 悬崖峭壁陡降/陡升水平过渡宽 (px)
  var CLIFF_ABYSS_DEPTH = 430;      // 深谷断崖下切深度 (px)
  var CLIFF_RECOVER_SPAN = 360;     // 右侧着陆坡面平滑并入主坡的过渡长度 (px)

  // 相机动态缩放参数
  var CAM_BASE_ZOOM = 1.0;
  var CAM_MIN_ZOOM = 0.72;
  var CAM_MAX_ZOOM = 1.04;
  var CAM_ZOOM_OUT_RATE = 3.6;      // 高速/腾空时视野拉远响应速率
  var CAM_ZOOM_IN_RATE = 2.2;       // 落地/减速后平滑拉回速率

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

  // 默认内置生态回退（主坡度控制在 14°~22°）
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
        baseAngleDeg: 15.5, minAngleDeg: 14.0, maxAngleDeg: 19.5,
        waveAmplitude: 24, waveLength: 680, secondaryAmp: 10, secondaryLen: 310,
        roughness: 0.20, rampChance: 0.30, rockDensity: 0.32, cabinIntervalM: 320, speedScale: 1.0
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
        baseAngleDeg: 17.5, minAngleDeg: 14.5, maxAngleDeg: 21.0,
        waveAmplitude: 30, waveLength: 620, secondaryAmp: 12, secondaryLen: 280,
        roughness: 0.34, rampChance: 0.38, rockDensity: 0.50, cabinIntervalM: 380, speedScale: 1.08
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
        baseAngleDeg: 19.0, minAngleDeg: 15.0, maxAngleDeg: 22.0,
        waveAmplitude: 34, waveLength: 560, secondaryAmp: 14, secondaryLen: 250,
        roughness: 0.46, rampChance: 0.44, rockDensity: 0.66, cabinIntervalM: 440, speedScale: 1.15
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

  // ==================== 连续平缓主坡道（14° ~ 20°） ====================

  /**
   * 解析积分得到平滑单调递增的基础下坡高度增量（相对于 PLATFORM_Y）：
   * 基础斜率 m(s) = s0 + (sMax - s0) * (1 - exp(-s / L))
   * 从 ~15.4°（tan=0.275）随距离渐进至 ~18.5°（tan=0.335），叠加柔和波浪后稳定落在 14°~20°。
   */
  function baseDescentIntegral(s) {
    if (s <= 0) return 0;
    var s0 = 0.275;       // 起步平均坡度 ~15.4°
    var sMax = 0.335;     // 深林平均坡度 ~18.5°
    var scaleL = 45000;   // 约 2500m 特征渐进距离
    return sMax * s - (sMax - s0) * scaleL * (1 - Math.exp(-s / scaleL));
  }

  /**
   * 连续无断崖时的基准山坡高度（保证导数严格处于 14°~20° 柔和节奏区间）
   */
  function getContinuousBaseY(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return PLATFORM_Y;

    // 1. 木屋平台左侧（泥石流来袭方向）：平滑向左上方抬升
    if (x < PLATFORM_LEFT_X) {
      var backDist = PLATFORM_LEFT_X - x;
      var backBlend = smootherstep(backDist / 260);
      return PLATFORM_Y - backDist * 0.22 * backBlend;
    }

    // 2. 开局平坦木屋平台
    if (x <= PLATFORM_END_X) {
      return PLATFORM_Y;
    }

    // 3. 下坡主山脉：从平台末端以 C2 smoothstep 丝滑引入
    var s = x - PLATFORM_END_X;
    var intro = smootherstep(s / TRANSITION_SPAN);

    var distM = getDistanceMeters(x);
    var difficulty = clamp(distM / 4500, 0, 1);

    // 基准下坡趋势
    var baseY = baseDescentIntegral(s);

    // 柔和长波起伏（严格控制导数幅度 <= ±0.028，使总斜率稳居 14°~20°）
    var ampPrimary = lerp(7.5, 10.0, difficulty);
    var ampSecondary = lerp(2.2, 3.4, difficulty);
    var wave1 = Math.sin(s * 0.0026 + state.phaseA) * ampPrimary;
    var wave2 = Math.sin(s * 0.0058 + state.phaseB) * ampSecondary;

    return PLATFORM_Y + intro * (baseY + wave1 + wave2);
  }

  // ==================== 周期性「悬崖峭壁断崖（Cliff Gap）」 ====================

  /**
   * 计算第 k 个断崖槽的确定性几何参数（k >= 0）
   * - 350m 之后才开始生成（前期零断崖）
   * - 相邻断崖间距严格落在 1100 ~ 1600px
   * - 断崖宽度严格落在 130 ~ 200px
   * - 左侧有陡峭悬崖起跳唇口（lipRise），右侧为略低着陆坡面（landingDrop）
   */
  function buildCliffSpec(k) {
    var firstX = metersToWorldX(CLIFF_FIRST_M) + CLIFF_JITTER_X;
    var jitter = (hashCell(k, 101) - 0.5) * 2 * CLIFF_JITTER_X;
    var startX = firstX + k * CLIFF_CELL_STRIDE + jitter;
    var width = CLIFF_MIN_WIDTH + hashCell(k, 202) * (CLIFF_MAX_WIDTH - CLIFF_MIN_WIDTH);
    var endX = startX + width;

    // 左侧起跳唇口抬升量（12~20px）与右侧着陆落差（24~40px）
    var lipRise = 12 + hashCell(k, 303) * 8;
    var landingDrop = 24 + hashCell(k, 404) * 16;

    var baseTakeoffY = getContinuousBaseY(startX);
    var baseLandingY = getContinuousBaseY(endX);
    var takeoffY = baseTakeoffY - lipRise;
    var landingY = baseLandingY + landingDrop;

    return {
      index: k,
      startX: startX,
      endX: endX,
      width: width,
      lipStartX: startX - CLIFF_LIP_LEN,
      recoverEndX: endX + CLIFF_RECOVER_SPAN,
      lipRise: lipRise,
      landingDrop: landingDrop,
      takeoffY: takeoffY,
      landingY: landingY,
      abyssY: takeoffY + CLIFF_ABYSS_DEPTH,
      dropHeight: landingY - takeoffY
    };
  }

  /**
   * O(1) 查找覆盖或邻近 worldX 的断崖规格（若不在影响区间则返回 null）
   */
  function findRelevantCliff(worldX) {
    var firstX = metersToWorldX(CLIFF_FIRST_M) + CLIFF_JITTER_X;
    if (!isFinite(worldX) || worldX < firstX - CLIFF_JITTER_X - CLIFF_LIP_LEN - 40) {
      return null;
    }
    var approxK = Math.floor((worldX - firstX) / CLIFF_CELL_STRIDE);
    var minK = Math.max(0, approxK - 1);
    var maxK = Math.max(0, approxK + 1);

    for (var k = minK; k <= maxK; k++) {
      var spec = buildCliffSpec(k);
      if (worldX >= spec.lipStartX && worldX <= spec.recoverEndX) {
        return spec;
      }
    }
    return null;
  }

  /**
   * 导出 API：判断 worldX 是否处于悬崖断崖上方（不含左右安全边缘）
   */
  function isOverCliff(worldX) {
    var spec = findRelevantCliff(worldX);
    if (!spec) return false;
    return worldX > spec.startX + 6 && worldX < spec.endX - 6;
  }

  /**
   * 导出 API：查询 worldX 处的断崖详情（供物理坠崖判定与渲染使用）
   * 处于断崖及前后起跳/着陆影响区时返回详细信息对象，否则返回 null。
   */
  function getCliffGapInfo(worldX) {
    var spec = findRelevantCliff(worldX);
    if (!spec) return null;

    var inGap = worldX > spec.startX + 6 && worldX < spec.endX - 6;
    var onLip = worldX >= spec.lipStartX && worldX <= spec.startX + 6;
    var onLanding = worldX >= spec.endX - 6 && worldX <= spec.recoverEndX;
    var progress = clamp((worldX - spec.startX) / Math.max(1, spec.width), 0, 1);

    return {
      index: spec.index,
      startX: spec.startX,
      endX: spec.endX,
      width: spec.width,
      inGap: inGap,
      isOverCliff: inGap,
      onLip: onLip,
      onLanding: onLanding,
      takeoffY: spec.takeoffY,
      landingY: spec.landingY,
      abyssY: spec.abyssY,
      dropHeight: spec.dropHeight,
      progress: progress
    };
  }

  /**
   * 含周期性「悬崖峭壁断崖」的地形 Y 坐标查询
   */
  function getGroundY(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return PLATFORM_Y;

    var baseY = getContinuousBaseY(x);
    var spec = findRelevantCliff(x);
    if (!spec) {
      return baseY;
    }

    // 1. 左侧起跳唇口（平缓上翘，助推飞跃断崖）
    if (x < spec.startX) {
      var tLip = clamp((x - spec.lipStartX) / CLIFF_LIP_LEN, 0, 1);
      var rise = smootherstep(tLip) * spec.lipRise;
      return baseY - rise;
    }

    // 2. 深谷断崖内部（左侧陡崖垂直下切 -> 深谷底 -> 右侧陡壁升至略低着陆面）
    if (x <= spec.endX) {
      var wallSpan = Math.min(CLIFF_WALL_SPAN, spec.width * 0.2);
      var rimY = lerp(spec.takeoffY, spec.landingY, clamp((x - spec.startX) / spec.width, 0, 1));
      var bottomY = rimY + CLIFF_ABYSS_DEPTH;

      if (x < spec.startX + wallSpan) {
        var tLeft = smootherstep((x - spec.startX) / wallSpan);
        return lerp(spec.takeoffY, bottomY, tLeft);
      }
      if (x > spec.endX - wallSpan) {
        var tRight = smootherstep((spec.endX - x) / wallSpan);
        return lerp(spec.landingY, bottomY, tRight);
      }
      // 谷底轻微碎石起伏
      var floorWave = Math.sin((x - spec.startX) * 0.14) * 6;
      return bottomY + floorWave;
    }

    // 3. 右侧略低着陆坡面：从 landingY 平滑并回主山坡曲线
    var tRec = clamp((x - spec.endX) / CLIFF_RECOVER_SPAN, 0, 1);
    var dropOffset = spec.landingDrop * (1 - smootherstep(tRec));
    return baseY + dropOffset;
  }

  /**
   * 坡面斜率 dy/dx：
   * - 常规下坡段严格控制在 14° ~ 22°（[MIN_DOWNHILL_SLOPE, MAX_DOWNHILL_SLOPE]）
   * - 断崖起跳唇口允许轻微上翘至 ~9°（slope >= 0.15），断崖内部返回平滑跨谷弦斜率，避免垂直壁造成 90° 翻转异常
   */
  function getSlope(worldX) {
    var x = Number(worldX);
    if (!isFinite(x)) return 0;

    // 木屋起点平台区
    if (x <= PLATFORM_END_X) {
      var h0 = 4;
      return (getContinuousBaseY(x + h0) - getContinuousBaseY(x - h0)) / (2 * h0);
    }

    var spec = findRelevantCliff(x);
    if (spec) {
      // 断崖内部或紧邻峭壁边缘：返回平滑起跳/跨谷坡度（14°~20°），绝不返回 90° 悬崖壁导数
      if (x >= spec.startX - 8 && x <= spec.endX + 8) {
        var chordSlope = (spec.landingY - spec.takeoffY) / Math.max(1, spec.width);
        return clamp(chordSlope, MIN_DOWNHILL_SLOPE, MAX_DOWNHILL_SLOPE);
      }
      // 左侧起跳唇口：斜率略缓（最低约 8°~12°），提供自然抛射感
      if (x >= spec.lipStartX && x < spec.startX - 8) {
        var hLip = 4;
        var sLip = (getGroundY(x + hLip) - getGroundY(x - hLip)) / (2 * hLip);
        return clamp(sLip, 0.14, MAX_DOWNHILL_SLOPE);
      }
    }

    var h = 6;
    var sBase = (getContinuousBaseY(x + h) - getContinuousBaseY(x - h)) / (2 * h);

    // 起步过渡区（430 ~ 810px）从 0° 平滑渐入 14°~22°
    var introT = clamp((x - PLATFORM_END_X) / TRANSITION_SPAN, 0, 1);
    if (introT < 1) {
      var minS = MIN_DOWNHILL_SLOPE * smootherstep(introT);
      return clamp(sBase, minS, MAX_DOWNHILL_SLOPE);
    }

    return clamp(sBase, MIN_DOWNHILL_SLOPE, MAX_DOWNHILL_SLOPE);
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
    var cliffInfo = getCliffGapInfo(worldX);
    return {
      x: worldX,
      y: y,
      slope: slope,
      angle: angle,
      deg: angle * RAD_TO_DEG,
      nx: Math.sin(angle),
      ny: -Math.cos(angle),
      overCliff: Boolean(cliffInfo && cliffInfo.inGap),
      cliff: cliffInfo
    };
  }

  /**
   * 批量采样区间地形折线点（在断崖边缘加密采样，清晰勾勒悬崖峭壁轮廓）
   */
  function samplePolyline(startX, endX, stepPx) {
    var step = Math.max(4, Number(stepPx) || 16);
    var pts = [];
    var x = startX;
    while (x <= endX) {
      pts.push({ x: x, y: getGroundY(x), overCliff: isOverCliff(x) });
      var spec = findRelevantCliff(x + step);
      var localStep = (spec && x >= spec.startX - step && x <= spec.endX + step) ? Math.min(step, 8) : step;
      x += localStep;
    }
    if (pts.length === 0 || pts[pts.length - 1].x < endX) {
      pts.push({ x: endX, y: getGroundY(endX), overCliff: isOverCliff(endX) });
    }
    return pts;
  }

  // ==================== 动态远景相机缩放 ====================

  function getCameraZoom(speed, altitude, currentZoom, dt) {
    var spd = Math.max(0, Number(speed) || 0);
    var alt = Math.max(0, Number(altitude) || 0);

    var cfg = getConfig();
    var baseSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.baseSpeed) || 355;
    var maxBoostSpeed = (cfg && cfg.PHYSICS && cfg.PHYSICS.maxBoostSpeed) || 660;

    // 速度拉远因子（适度拉远，保持视觉清晰）
    var speedNorm = clamp((spd - baseSpeed * 0.95) / Math.max(1, maxBoostSpeed - baseSpeed * 0.95), 0, 1);
    var speedZoomOut = Math.pow(speedNorm, 0.85) * 0.11;

    // 离地高度拉远因子
    var altNorm = clamp((alt - 28) / 340, 0, 1);
    var altZoomOut = Math.pow(altNorm, 0.78) * 0.17;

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

    isOverCliff: isOverCliff,
    getCliffGapInfo: getCliffGapInfo,

    getDistanceMeters: getDistanceMeters,
    metersToWorldX: metersToWorldX,
    getBiome: getBiome,
    lerpColor: lerpColor,

    getCameraZoom: getCameraZoom
  };

  global.SlopeTerrain = SlopeTerrain;
})(typeof window !== 'undefined' ? window : globalThis);
