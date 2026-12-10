/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 水平稳定高性能渲染管线 (js/renderer.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，全程零阴影滤镜开销
 * - 全局挂载: window.SlopeRenderer
 * - 安全对接:
 *     · window.SlopeConfig（生态配色与像素/米换算，内置安全回退）
 *     · window.SlopeEntities（地形采样、坐骑规范化与实体数据）
 *     · window.SlopeCharSprites（中心锚点角色/坐骑/奶蜗牛精灵，安全判空 + 兜底）
 *     · window.SlopeWorldSprites（木屋/道具/树林/泥石流精灵，安全判空 + 兜底）
 * - 核心渲染特性：
 *     1. 100% 水平稳定视角（MAX_CAM_TILT_RAD = 0），全面适配高空拉远缩放（zoom >= 0.55）
 *     2. 精确精灵底面偏移锚点与全员叠罗汉座槽（ATV 3 客槽优先防滚架顶放始祖鸟）
 *     3. 离屏 Canvas 1.5x 林木与灌木 Sprite Cache，drawSlopeEdgeForest 全量 drawImage
 *     4. 可撞碎小石 vs 需跳过大巨石（红苔+体积强化）一眼可辨
 *     5. 左侧清爽泥石流距离胶囊（◀ XXm），仅 < 260px 进入柔和红晕与轻抖预警
 * ============================================================================ */
(function (global) {
  'use strict';

  var MAX_CAM_TILT_RAD = 0; // 100% 水平稳定视角，彻底取消相机倾斜旋转
  var TREE_CACHE_RES = 1.5; // 离屏树林精灵缓存倍率

  // --------------------------------------------------------------------------
  // 1. 默认生态配色表（与 SlopeConfig.BIOMES 对齐，未加载时无缝兜底）
  // --------------------------------------------------------------------------
  var DEFAULT_BIOMES = [
    {
      id: 'morning_pine',
      name: '晨光松林',
      startM: 0,
      endM: 1500,
      palette: {
        skyTop: '#6ec6e8',
        skyMid: '#b9e8dd',
        skyBottom: '#fff3cf',
        sunColor: '#fff6b3',
        sunGlow: '#ffe999',
        mistColor: '#e8f8ec',
        farMountain: '#6fa09c',
        midHill: '#4c8866',
        treeFar: '#2e6a4a',
        treeNear: '#215338',
        groundTop: '#78c264',
        groundEdge: '#5ca34d',
        groundSoil: '#6e4c30',
        groundDeep: '#4a311e',
        rockLight: '#9ca8a4',
        rockDark: '#5b6764',
        cabinWall: '#f4c542',
        cabinRoof: '#b85c28',
        particleColor: '#d9f7b5'
      }
    },
    {
      id: 'autumn_maple',
      name: '秋叶红枫谷',
      startM: 1500,
      endM: 3500,
      palette: {
        skyTop: '#5d98c4',
        skyMid: '#f2c58a',
        skyBottom: '#ffe6b8',
        sunColor: '#ffe08a',
        sunGlow: '#ffc666',
        mistColor: '#ffe0b2',
        farMountain: '#9c7874',
        midHill: '#b8683c',
        treeFar: '#c74c2c',
        treeNear: '#8f2d1e',
        groundTop: '#e39a42',
        groundEdge: '#c26f27',
        groundSoil: '#754124',
        groundDeep: '#4c2614',
        rockLight: '#a68c7c',
        rockDark: '#634d42',
        cabinWall: '#f2ba3d',
        cabinRoof: '#8f321e',
        particleColor: '#ff7b3b'
      }
    },
    {
      id: 'sunset_ancient',
      name: '夕阳古林',
      startM: 3500,
      endM: Infinity,
      palette: {
        skyTop: '#3c2e66',
        skyMid: '#c4565e',
        skyBottom: '#ffae57',
        sunColor: '#ffcf6b',
        sunGlow: '#ff8c4a',
        mistColor: '#ffa86b',
        farMountain: '#573a5e',
        midHill: '#6c384a',
        treeFar: '#3d2a42',
        treeNear: '#261b2e',
        groundTop: '#9c6e46',
        groundEdge: '#734932',
        groundSoil: '#4a2b25',
        groundDeep: '#2b1718',
        rockLight: '#7b6878',
        rockDark: '#423545',
        cabinWall: '#e6a832',
        cabinRoof: '#6e2a2a',
        particleColor: '#ffd975'
      }
    }
  ];

  // 离屏树林/灌木逻辑画布尺寸与树干触地锚点配置
  var TREE_CACHE_SPECS = {
    pine:    { logW: 116, logH: 164, anchorX: 58, anchorY: 148 },
    maple:   { logW: 128, logH: 152, anchorX: 64, anchorY: 136 },
    ancient: { logW: 176, logH: 186, anchorX: 88, anchorY: 164 },
    bush:    { logW: 68,  logH: 50,  anchorX: 34, anchorY: 38 }
  };

  // --------------------------------------------------------------------------
  // 2. 数学、颜色插值、确定性哈希与锚点工具
  // --------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash1(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [120, 180, 120];
    if (hex.indexOf('rgb') === 0) {
      var m = hex.match(/\d+/g);
      if (m && m.length >= 3) {
        return [parseInt(m[0], 10), parseInt(m[1], 10), parseInt(m[2], 10)];
      }
      return [120, 180, 120];
    }
    var c = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (c.length === 3) {
      c = c.charAt(0) + c.charAt(0) + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2);
    }
    var num = parseInt(c, 16);
    if (isNaN(num)) return [120, 180, 120];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function lerpColor(hexA, hexB, t) {
    if (t <= 0.001 || !hexB) return hexA;
    if (t >= 0.999) return hexB;
    var a = hexToRgb(hexA);
    var b = hexToRgb(hexB);
    var r = Math.round(lerp(a[0], b[0], t));
    var g = Math.round(lerp(a[1], b[1], t));
    var bl = Math.round(lerp(a[2], b[2], t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function rgbaStr(hex, alpha) {
    var rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function getPixelsPerMeter() {
    var cfg = global.SlopeConfig;
    if (cfg && cfg.CANVAS && typeof cfg.CANVAS.pixelsPerMeter === 'number' && cfg.CANVAS.pixelsPerMeter > 0) {
      return cfg.CANVAS.pixelsPerMeter;
    }
    return 18;
  }

  function getBiomeBlendState(distanceM) {
    var cfg = global.SlopeConfig;
    if (cfg && typeof cfg.getBiomeTransition === 'function') {
      var tr = cfg.getBiomeTransition(distanceM, 200);
      if (tr && tr.biome && tr.biome.palette) {
        return tr;
      }
    }
    var d = Math.max(0, Number(distanceM) || 0);
    var idx = d < 1500 ? 0 : (d < 3500 ? 1 : 2);
    var current = DEFAULT_BIOMES[idx];
    var next = DEFAULT_BIOMES[idx + 1] || null;
    var blend = 0;
    if (next && isFinite(current.endM)) {
      var remain = current.endM - d;
      if (remain < 200) {
        blend = clamp(1 - remain / 200, 0, 1);
      }
    }
    return { index: idx, biome: current, nextBiome: next, blend: blend };
  }

  function buildBlendedPalette(tr) {
    var pA = tr.biome.palette;
    var pB = tr.nextBiome ? tr.nextBiome.palette : null;
    var t = pB ? tr.blend : 0;
    if (!pB || t <= 0.001) return pA;

    var out = {};
    var keys = [
      'skyTop', 'skyMid', 'skyBottom', 'sunColor', 'sunGlow', 'mistColor',
      'farMountain', 'midHill', 'treeFar', 'treeNear',
      'groundTop', 'groundEdge', 'groundSoil', 'groundDeep',
      'rockLight', 'rockDark', 'cabinWall', 'cabinRoof', 'particleColor'
    ];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = lerpColor(pA[k], pB[k], t);
    }
    return out;
  }

  function sampleTerrainSafe(terrain, x) {
    if (global.SlopeEntities && typeof global.SlopeEntities.sampleTerrain === 'function') {
      return global.SlopeEntities.sampleTerrain(terrain, x);
    }
    var y;
    if (typeof terrain === 'function') {
      y = terrain(x);
      var y2 = terrain(x + 8);
      return { y: y, slope: (y2 - y) / 8, angle: Math.atan((y2 - y) / 8) };
    }
    if (terrain && typeof terrain.getY === 'function') {
      y = terrain.getY(x);
      var sl = typeof terrain.getSlope === 'function' ? terrain.getSlope(x) : (terrain.getY(x + 8) - y) / 8;
      return { y: y, slope: sl, angle: Math.atan(sl) };
    }
    if (terrain && typeof terrain.sample === 'function') {
      var s = terrain.sample(x);
      if (s && typeof s.y === 'number') {
        var ang = typeof s.angle === 'number' ? s.angle : Math.atan(s.slope || 0.24);
        return { y: s.y, slope: typeof s.slope === 'number' ? s.slope : Math.tan(ang), angle: ang };
      }
    }
    y = 280 + x * 0.24 + Math.sin(x * 0.0038) * 44 + Math.cos(x * 0.0017) * 28;
    var yNext = 280 + (x + 8) * 0.24 + Math.sin((x + 8) * 0.0038) * 44 + Math.cos((x + 8) * 0.0017) * 28;
    return { y: y, slope: (yNext - y) / 8, angle: Math.atan((yNext - y) / 8) };
  }

  function normalizeMountId(id) {
    if (global.SlopeEntities && typeof global.SlopeEntities.normalizeMountType === 'function') {
      return global.SlopeEntities.normalizeMountType(id);
    }
    if (!id || id === 'none') return null;
    var s = String(id).toLowerCase();
    if (s === 'milkfish' || s === 'fish') return 'milk_fish';
    if (s === 'longfrog' || s === 'long_frog') return 'long_naiwa';
    if (s === 'jeep' || s === 'atv' || s === 'car') return 'yellow_atv';
    if (s === 'bird' || s === 'arch') return 'archaeopteryx';
    return s;
  }

  // 中心锚点精灵底面向上抬升补偿，确保踩实草皮表面不陷地
  function getBaseLiftY(mountId, isLongNaiwaProne) {
    if (!mountId) return -26;
    if (mountId === 'milk_fish') return -18;
    if (mountId === 'long_naiwa') return isLongNaiwaProne ? -15 : -22;
    if (mountId === 'archaeopteryx') return -20;
    if (mountId === 'yellow_atv') return -27;
    return -22;
  }

  function isPlayerFlame(player, state) {
    if (state && state.flameActive) return true;
    if (global.SlopeEntities && typeof global.SlopeEntities.isFlameActive === 'function') {
      return global.SlopeEntities.isFlameActive(player);
    }
    return !!(player && (player.flameActive || player.isFlame || (player.flameTier && player.flameTier > 0) || (player.flameTimer && player.flameTimer > 0)));
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawSoftShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 34, 20, ' + (alpha || 0.24) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(4, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 3. 森林林木、道具、大巨石警示红苔与软粘土兜底绘制器
  // --------------------------------------------------------------------------

  // --- 3A. 茂密多层次林木 & 灌木绘制（用于离线缓存预渲染及无 DOM 兜底） ---
  function drawFallbackTree(ctx, style, x, y, scale, pal) {
    var s = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    if (style === 'bush') {
      drawSoftShadow(ctx, 0, 2, 26, 5.5, 0.22);
      var cDeep = (pal && pal.treeNear) || '#245936';
      var cMid = (pal && pal.groundEdge) || '#4b9648';
      var cTop = (pal && pal.groundTop) || '#78c264';
      ctx.fillStyle = cDeep;
      ctx.beginPath();
      ctx.arc(-14, -10, 13, 0, Math.PI * 2);
      ctx.arc(14, -9, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cMid;
      ctx.beginPath();
      ctx.arc(0, -14, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cTop;
      ctx.beginPath();
      ctx.arc(-4, -18, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    drawSoftShadow(ctx, 0, 2, 30, 6.5, 0.22);

    ctx.fillStyle = '#6c4526';
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.lineTo(-5, -36);
    ctx.lineTo(5, -36);
    ctx.lineTo(7, 1);
    ctx.closePath();
    ctx.fill();

    if (style === 'maple') {
      ctx.fillStyle = '#b8291e';
      ctx.beginPath();
      ctx.arc(-18, -56, 20, 0, Math.PI * 2);
      ctx.arc(18, -54, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e85828';
      ctx.beginPath();
      ctx.arc(0, -64, 24, 0, Math.PI * 2);
      ctx.arc(-12, -78, 17, 0, Math.PI * 2);
      ctx.arc(13, -76, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9c38';
      ctx.beginPath();
      ctx.arc(-4, -84, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'ancient') {
      ctx.fillStyle = '#254f2d';
      ctx.beginPath();
      ctx.ellipse(-26, -74, 24, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(26, -72, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b7c3c';
      ctx.beginPath();
      ctx.ellipse(0, -82, 32, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#67b54a';
      ctx.beginPath();
      ctx.ellipse(-6, -94, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var tiers = [
        { y: -24, w: 36, h: 32, c: '#235933' },
        { y: -44, w: 30, h: 30, c: '#30753b' },
        { y: -62, w: 23, h: 27, c: '#449445' },
        { y: -79, w: 15, h: 22, c: '#65b852' }
      ];
      for (var i = 0; i < tiers.length; i++) {
        var tr = tiers[i];
        ctx.fillStyle = tr.c;
        ctx.beginPath();
        ctx.moveTo(0, tr.y - tr.h);
        ctx.lineTo(tr.w, tr.y);
        ctx.lineTo(-tr.w, tr.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawForestTreeElement(ctx, style, x, y, scale, pal) {
    var ws = global.SlopeWorldSprites;
    if (style !== 'bush' && ws && typeof ws.drawForestTree === 'function') {
      ws.drawForestTree(ctx, style, x, y, scale);
      return;
    }
    drawFallbackTree(ctx, style, x, y, scale, pal);
  }

  // --- 3B. 大巨石警示红苔与体积强化叠加层（一眼区分需跳过的大巨石 vs 可撞碎小石头） ---
  function drawBigRockDangerOverlay(ctx, x, y, rot, scale) {
    var s = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(s, s);

    // 1) 底部加厚深岩基座与重型体积轮廓
    ctx.fillStyle = 'rgba(28, 36, 42, 0.42)';
    ctx.beginPath();
    ctx.moveTo(-40, 2);
    ctx.quadraticCurveTo(-36, -12, -24, -14);
    ctx.lineTo(26, -12);
    ctx.quadraticCurveTo(38, -8, 41, 2);
    ctx.closePath();
    ctx.fill();

    // 2) 岩石正面深红警告岩缝裂纹（醒目高对比度）
    ctx.strokeStyle = 'rgba(224, 49, 49, 0.82)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -24);
    ctx.lineTo(-6, -17);
    ctx.lineTo(4, -22);
    ctx.lineTo(14, -13);
    ctx.moveTo(-6, -17);
    ctx.lineTo(-1, -5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 192, 168, 0.62)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-17, -25);
    ctx.lineTo(-6, -18.5);
    ctx.lineTo(4, -23.5);
    ctx.stroke();

    // 3) 顶部醒目警示红苔斑冠（与普通青绿苔藓小石形成强烈色彩区分）
    var mossGrad = ctx.createRadialGradient(-8, -38, 3, -2, -33, 28);
    mossGrad.addColorStop(0, '#ff8787');
    mossGrad.addColorStop(0.48, '#e03131');
    mossGrad.addColorStop(1, '#8c1616');
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.moveTo(-27, -25);
    ctx.bezierCurveTo(-24, -40, -8, -46, 9, -43);
    ctx.bezierCurveTo(22, -40, 27, -30, 21, -24);
    ctx.bezierCurveTo(14, -21, 9, -28, 2, -24);
    ctx.bezierCurveTo(-5, -20, -11, -28, -17, -23);
    ctx.quadraticCurveTo(-23, -21, -27, -25);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#661010';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 4) 红苔顶面亮橙高光与两枚竖立猩红警示茸芽
    ctx.fillStyle = 'rgba(255, 224, 214, 0.50)';
    ctx.beginPath();
    ctx.ellipse(-6, -37, 10, 3.6, -0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff595e';
    ctx.beginPath();
    ctx.moveTo(-12, -42);
    ctx.lineTo(-8, -52);
    ctx.lineTo(-3, -42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ff922b';
    ctx.beginPath();
    ctx.moveTo(2, -42);
    ctx.lineTo(6, -50);
    ctx.lineTo(10, -41);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // --- 3C. 软粘土道具与世界物件兜底绘制 ---
  function drawFallbackRock(ctx, prop, pal, scaleOverride) {
    var s = scaleOverride || prop.scale || 1;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.smashed ? prop.rot : (prop.angle || 0));
    if (!prop.smashed) drawSoftShadow(ctx, 0, 3, 28 * s, 7 * s, 0.24);

    var g = ctx.createRadialGradient(-8 * s, -28 * s, 4 * s, 0, -16 * s, 32 * s);
    g.addColorStop(0, pal.rockLight || '#b0bab7');
    g.addColorStop(0.65, '#7e8a87');
    g.addColorStop(1, pal.rockDark || '#4f5b58');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-25 * s, 2 * s);
    ctx.quadraticCurveTo(-28 * s, -18 * s, -12 * s, -34 * s);
    ctx.quadraticCurveTo(4 * s, -42 * s, 20 * s, -24 * s);
    ctx.quadraticCurveTo(28 * s, -10 * s, 24 * s, 2 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-7 * s, -24 * s, 9 * s, 4.5 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = prop.isBigRock ? '#e03131' : (pal.groundTop || '#78c264');
    ctx.beginPath();
    ctx.ellipse(-3 * s, -32 * s, 8 * s, 3.2 * s, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackStump(ctx, prop) {
    var isLog = prop.type === 'log' || prop.variant === 'log';
    var s = prop.scale || 1;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.smashed ? prop.rot : (prop.angle || 0));
    ctx.scale(s, s);

    if (isLog) {
      if (!prop.smashed) drawSoftShadow(ctx, 0, 3, 40, 7, 0.24);
      var g = ctx.createLinearGradient(0, -28, 0, 2);
      g.addColorStop(0, '#a66b3c');
      g.addColorStop(0.5, '#7d4a26');
      g.addColorStop(1, '#543016');
      ctx.fillStyle = g;
      drawRoundedRectPath(ctx, -38, -26, 76, 26, 12);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,228,185,0.22)';
      drawRoundedRectPath(ctx, -30, -22, 54, 6, 3);
      ctx.fill();

      ctx.fillStyle = '#f2d39b';
      ctx.beginPath();
      ctx.ellipse(34, -13, 8, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c49052';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(34, -13, 4.5, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      if (!prop.smashed) drawSoftShadow(ctx, 0, 3, 28, 7, 0.25);
      var sg = ctx.createLinearGradient(-22, -26, 22, 0);
      sg.addColorStop(0, '#a87548');
      sg.addColorStop(0.55, '#7a4d2a');
      sg.addColorStop(1, '#472914');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-26, 2);
      ctx.quadraticCurveTo(-18, -10, -16, -28);
      ctx.lineTo(16, -28);
      ctx.quadraticCurveTo(18, -10, 26, 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8e1b0';
      ctx.beginPath();
      ctx.ellipse(0, -28, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8c5828';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -28, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFallbackYellowSign(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate((prop.angle || 0) * 0.45);
    drawSoftShadow(ctx, 0, 2, 16, 4.5, 0.24);

    ctx.fillStyle = '#c97d1c';
    drawRoundedRectPath(ctx, -4, -48, 8, 50, 3);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -44);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = '#b86e0e';
    drawRoundedRectPath(ctx, -18, -18, 37, 37, 6);
    ctx.fill();
    var sg = ctx.createLinearGradient(-16, -16, 16, 16);
    sg.addColorStop(0, '#fff7bd');
    sg.addColorStop(0.55, '#ffd43b');
    sg.addColorStop(1, '#f09c18');
    ctx.fillStyle = sg;
    drawRoundedRectPath(ctx, -17, -17, 34, 34, 5.5);
    ctx.fill();
    ctx.strokeStyle = '#c2670a';
    ctx.lineWidth = 2.2;
    drawRoundedRectPath(ctx, -13, -13, 26, 26, 3.5);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#d92626';
    drawRoundedRectPath(ctx, -2.2, -55, 4.4, 13, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -37, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFallbackSnail(ctx, prop, time) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.smashed ? prop.rot : (prop.angle || 0));
    if (!prop.smashed) drawSoftShadow(ctx, 0, 2, 24, 6, 0.22);

    var squish = 1 + Math.sin((prop.phase || time * 5)) * 0.05;
    ctx.scale(squish, 2 - squish);

    var bodyG = ctx.createLinearGradient(0, -16, 0, 2);
    bodyG.addColorStop(0, '#fff5cc');
    bodyG.addColorStop(1, '#f4d378');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.ellipse(4, -7, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    var shellG = ctx.createRadialGradient(-9, -25, 3, -5, -18, 20);
    shellG.addColorStop(0, '#ffe87c');
    shellG.addColorStop(0.65, '#f2a830');
    shellG.addColorStop(1, '#c96f18');
    ctx.fillStyle = shellG;
    ctx.beginPath();
    ctx.arc(-5, -19, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,248,214,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-5, -19, 8.5, 0.2, Math.PI * 1.65);
    ctx.stroke();

    ctx.strokeStyle = '#f2c864';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(17, -11);
    ctx.lineTo(22, -21);
    ctx.moveTo(21, -10);
    ctx.lineTo(27, -18);
    ctx.stroke();

    ctx.fillStyle = '#2d2418';
    ctx.beginPath();
    ctx.arc(22, -22, 2.5, 0, Math.PI * 2);
    ctx.arc(27, -19, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackRamp(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 2, 3, 52, 8, 0.24);

    ctx.fillStyle = '#c47b1e';
    ctx.fillRect(16, -34, 12, 34);
    ctx.fillRect(-10, -20, 10, 20);

    var g = ctx.createLinearGradient(-50, -6, 52, -46);
    g.addColorStop(0, '#ffd43b');
    g.addColorStop(0.55, '#fcc419');
    g.addColorStop(1, '#f08c00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-52, 2);
    ctx.lineTo(50, -44);
    ctx.lineTo(52, 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fff3bf';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(48, -42);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.lineTo(22, -20);
    ctx.lineTo(17, -9);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackCrate(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 0, 3, 24, 6, 0.24);

    var g = ctx.createLinearGradient(-22, -44, 22, 0);
    g.addColorStop(0, '#ffe066');
    g.addColorStop(0.6, '#f4b829');
    g.addColorStop(1, '#cc8414');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -22, -44, 44, 44, 7);
    ctx.fill();

    ctx.fillStyle = '#ffec99';
    drawRoundedRectPath(ctx, -16, -38, 32, 32, 4);
    ctx.fill();

    ctx.strokeStyle = '#d98a18';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(14, -8);
    ctx.moveTo(14, -36);
    ctx.lineTo(-14, -8);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackCabin(ctx, prop, pal, time) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);

    var w = prop.width || 156;
    var h = prop.height || 114;

    if (prop.smashed) {
      var fade = clamp(1 - (prop.smashTime || 0) * 0.16, 0.45, 1);
      ctx.globalAlpha = fade;
      drawSoftShadow(ctx, 0, 4, w * 0.48, 10, 0.2);
      ctx.fillStyle = '#c47b1e';
      drawRoundedRectPath(ctx, -w * 0.44, -14, w * 0.88, 16, 5);
      ctx.fill();
      ctx.fillStyle = '#ffd43b';
      ctx.save();
      ctx.rotate(-0.22);
      drawRoundedRectPath(ctx, -w * 0.36, -36, 46, 12, 4);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(0.32);
      drawRoundedRectPath(ctx, 10, -28, 42, 11, 4);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    drawSoftShadow(ctx, 0, 5, w * 0.52, 11, 0.28);

    ctx.fillStyle = '#b55426';
    drawRoundedRectPath(ctx, w * 0.18, -h * 1.06, 20, 34, 4);
    ctx.fill();
    var smokeY = ((time * 24 + (prop.phase || 0) * 10) % 28);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.45 - smokeY / 70).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(w * 0.24 + Math.sin(time * 3 + (prop.phase || 0)) * 5, -h * 1.12 - smokeY, 7 + smokeY * 0.2, 0, Math.PI * 2);
    ctx.fill();

    var wallG = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
    wallG.addColorStop(0, '#ffe066');
    wallG.addColorStop(0.5, pal.cabinWall || '#f4c542');
    wallG.addColorStop(1, '#d6901c');
    ctx.fillStyle = wallG;
    drawRoundedRectPath(ctx, -w * 0.44, -h * 0.68, w * 0.88, h * 0.68, 10);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 82, 16, 0.24)';
    ctx.lineWidth = 2;
    for (var row = 1; row <= 4; row++) {
      var ly = -h * 0.68 + row * (h * 0.68 / 5);
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, ly);
      ctx.lineTo(w * 0.42, ly);
      ctx.stroke();
    }

    ctx.fillStyle = '#8c471b';
    drawRoundedRectPath(ctx, -w * 0.30, -h * 0.46, 36, h * 0.46, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(-w * 0.30 + 28, -h * 0.22, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff3bf';
    drawRoundedRectPath(ctx, w * 0.04, -h * 0.46, 36, 30, 8);
    ctx.fill();
    ctx.strokeStyle = '#a6571e';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.04 + 2, -h * 0.46 + 2, 32, 26);

    if (prop.hasEasterFrog && !prop.easterFrogReleased) {
      var bob = Math.sin(time * 6 + (prop.phase || 0)) * 3;
      var fx = prop.frogSide === 'porch' ? w * 0.48 : (w * 0.04 + 18);
      var fy = prop.frogSide === 'porch' ? -14 + bob : (-h * 0.30 + bob * 0.6);
      drawFallbackMiniNaiwa(ctx, fx, fy, 0.72, 2, time);
    }

    var roofG = ctx.createLinearGradient(0, -h * 1.12, 0, -h * 0.56);
    roofG.addColorStop(0, '#e37730');
    roofG.addColorStop(1, pal.cabinRoof || '#b85c28');
    ctx.fillStyle = roofG;
    ctx.beginPath();
    ctx.moveTo(-w * 0.54, -h * 0.60);
    ctx.quadraticCurveTo(0, -h * 1.18, w * 0.54, -h * 0.60);
    ctx.lineTo(w * 0.46, -h * 0.54);
    ctx.quadraticCurveTo(0, -h * 1.00, -w * 0.46, -h * 0.54);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawFallbackBean(ctx, bean, time) {
    var pulse = 1 + Math.sin(time * 7 + (bean.phase || 0)) * 0.09;
    ctx.save();
    ctx.translate(bean.x, bean.y);
    ctx.scale(pulse, pulse);

    ctx.fillStyle = 'rgba(255, 224, 102, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 12);
    g.addColorStop(0, '#fff9db');
    g.addColorStop(0.45, '#ffd43b');
    g.addColorStop(1, '#e08600');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-3.5, -3.5, 3.6, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --- 3D. 软粘土角色与坐骑兜底绘制 ---
  function drawFallbackMiniNaiwa(ctx, x, y, scale, hatStyle, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale || 1, scale || 1);

    var g = ctx.createRadialGradient(-5, -14, 3, 0, -8, 22);
    g.addColorStop(0, '#fff7bd');
    g.addColorStop(0.55, '#ffe066');
    g.addColorStop(1, '#e8a628');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.bezierCurveTo(13, -24, 18, -6, 15, 6);
    ctx.bezierCurveTo(12, 13, -12, 13, -15, 6);
    ctx.bezierCurveTo(-18, -6, -13, -24, 0, -24);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 135, 135, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-8, -5, 3.8, 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(8, -5, 3.8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b2016';
    ctx.beginPath();
    ctx.arc(-5, -12, 2.5, 0, Math.PI * 2);
    ctx.arc(5, -12, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#5c3416';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -7, 4.5, 0.15, Math.PI - 0.15);
    ctx.stroke();

    if (hatStyle === 2) {
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.moveTo(-7, -23);
      ctx.lineTo(-5, -31);
      ctx.lineTo(0, -26);
      ctx.lineTo(5, -31);
      ctx.lineTo(7, -23);
      ctx.closePath();
      ctx.fill();
    } else if (hatStyle === 0) {
      ctx.fillStyle = '#51cf66';
      ctx.beginPath();
      ctx.ellipse(0, -24, 12, 4, Math.sin(time * 5) * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackMountShape(ctx, mountType, time, opts) {
    opts = opts || {};
    var type = normalizeMountId(mountType) || 'milk_fish';
    var bob = Math.sin(time * 9 + (opts.phase || 0)) * 2.5;

    ctx.save();
    if (opts.scale && opts.scale !== 1) {
      ctx.scale(opts.scale, opts.scale);
    }

    if (type === 'milk_fish') {
      var tailWag = Math.sin(time * 16 + (opts.phase || 0)) * 0.25;
      ctx.save();
      ctx.translate(-26, -15 + bob * 0.5);
      ctx.rotate(tailWag);
      ctx.fillStyle = '#6ec8ff';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-16, -12);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-16, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      var fg = ctx.createRadialGradient(4, -22, 4, 0, -15, 32);
      fg.addColorStop(0, '#fff9db');
      fg.addColorStop(0.55, '#a8dcff');
      fg.addColorStop(1, '#4ea8de');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(0, -15 + bob * 0.4, 29, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.ellipse(4, -8 + bob * 0.4, 19, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.arc(16, -18 + bob * 0.4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'long_naiwa') {
      var legPhase = Math.sin(time * 14 + (opts.phase || 0)) * 7;
      ctx.fillStyle = '#e39a1c';
      ctx.beginPath();
      ctx.ellipse(-26 + legPhase, -4, 9, 5, 0.2, 0, Math.PI * 2);
      ctx.ellipse(22 - legPhase, -4, 9, 5, -0.2, 0, Math.PI * 2);
      ctx.fill();

      var lg = ctx.createLinearGradient(0, -36, 0, -4);
      lg.addColorStop(0, '#fff6b8');
      lg.addColorStop(0.5, '#ffd94a');
      lg.addColorStop(1, '#e89a1c');
      ctx.fillStyle = lg;
      drawRoundedRectPath(ctx, -40, -34 + bob * 0.4, 82, 28, 14);
      ctx.fill();

      ctx.fillStyle = '#2d2014';
      ctx.beginPath();
      ctx.arc(27, -23 + bob * 0.4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'yellow_atv') {
      var wheelRot = (time * 14) % (Math.PI * 2);
      var chassisY = -16 + Math.sin(time * 22) * 1.4;
      ctx.strokeStyle = '#493c30';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, chassisY - 18);
      ctx.lineTo(-24, chassisY - 40);
      ctx.lineTo(14, chassisY - 40);
      ctx.lineTo(26, chassisY - 18);
      ctx.stroke();

      var jg = ctx.createLinearGradient(0, chassisY - 26, 0, chassisY + 8);
      jg.addColorStop(0, '#ffe066');
      jg.addColorStop(0.55, '#ffc82c');
      jg.addColorStop(1, '#d98816');
      ctx.fillStyle = jg;
      drawRoundedRectPath(ctx, -48, chassisY - 22, 96, 26, 11);
      ctx.fill();

      var wheels = [-29, 30];
      for (var w = 0; w < wheels.length; w++) {
        ctx.save();
        ctx.translate(wheels[w], -12);
        ctx.rotate(wheelRot);
        ctx.fillStyle = '#362e27';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (type === 'archaeopteryx') {
      var flap = Math.sin(time * 13 + (opts.phase || 0)) * 18;
      ctx.fillStyle = '#3da382';
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.quadraticCurveTo(-24, -36 - flap * 0.7, -38, -16 - flap);
      ctx.quadraticCurveTo(-20, -4, -6, -12);
      ctx.fill();

      var ag = ctx.createRadialGradient(4, -14, 3, 0, -8, 28);
      ag.addColorStop(0, '#fff3b0');
      ag.addColorStop(0.55, '#f6a83b');
      ag.addColorStop(1, '#c9621a');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.ellipse(0, -8, 26, 13, -0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.moveTo(22, -14);
      ctx.lineTo(38, -10);
      ctx.lineTo(22, -4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5ec9a3';
      ctx.beginPath();
      ctx.moveTo(4, -10);
      ctx.quadraticCurveTo(-8, -34 + flap * 0.85, -24, -14 + flap);
      ctx.quadraticCurveTo(-8, 2, 4, -10);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackPlayer(ctx, player, time, flame) {
    ctx.save();

    if (flame) {
      var fg = ctx.createRadialGradient(-4, -22, 6, 0, -22, 44);
      fg.addColorStop(0, 'rgba(255, 245, 180, 0.72)');
      fg.addColorStop(0.5, 'rgba(255, 138, 36, 0.42)');
      fg.addColorStop(1, 'rgba(255, 72, 20, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(-2, -22, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!player.mount && !player.sleeping) {
      ctx.fillStyle = '#ff922b';
      drawRoundedRectPath(ctx, -22, -4, 46, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath();
      ctx.moveTo(20, -4);
      ctx.quadraticCurveTo(28, -5, 29, -11);
      ctx.lineTo(24, 1);
      ctx.closePath();
      ctx.fill();
    }

    var g = ctx.createRadialGradient(-6, -32, 4, 0, -20, 28);
    g.addColorStop(0, '#fff9c4');
    g.addColorStop(0.55, '#ffe055');
    g.addColorStop(1, '#e69f1e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(17, -44, 24, -20, 20, -5);
    ctx.bezierCurveTo(16, 2, -16, 2, -20, -5);
    ctx.bezierCurveTo(-24, -20, -17, -44, 0, -44);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 252, 224, 0.72)';
    ctx.beginPath();
    ctx.ellipse(2, -14, 11, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    var scarfWave = Math.sin(time * 18) * 5;
    ctx.fillStyle = '#ff595e';
    drawRoundedRectPath(ctx, -14, -24, 28, 7, 3.5);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, -21);
    ctx.quadraticCurveTo(-26, -24 + scarfWave, -36, -15 + scarfWave * 1.2);
    ctx.lineTo(-32, -10 + scarfWave * 1.2);
    ctx.quadraticCurveTo(-22, -16 + scarfWave, -11, -17);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 115, 115, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-6, -27, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(12, -27, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (player.sleeping) {
      ctx.strokeStyle = '#4a2d14';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-1, -33, 3.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(9, -33, 3.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else if (player.tumbling || player.tumbled || player.state === 'tumble') {
      ctx.strokeStyle = '#3d2210';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-4, -36); ctx.lineTo(1, -31);
      ctx.moveTo(1, -36); ctx.lineTo(-4, -31);
      ctx.moveTo(7, -36); ctx.lineTo(12, -31);
      ctx.moveTo(12, -36); ctx.lineTo(7, -31);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#261b12';
      ctx.beginPath();
      ctx.arc(-1, -34, 3.2, 0, Math.PI * 2);
      ctx.arc(10, -34, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -35, 1.1, 0, Math.PI * 2);
      ctx.arc(11, -35, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94848';
      ctx.beginPath();
      ctx.arc(5, -28, 4.8, 0, Math.PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // --- 3E. 离屏 Canvas 树林精灵缓存生成器（1.5x 清晰度，消灭每帧渐变与路径开销） ---
  function buildSingleTreeCache(style, spec, pal) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    var canvas = document.createElement('canvas');
    canvas.width = Math.ceil(spec.logW * TREE_CACHE_RES);
    canvas.height = Math.ceil(spec.logH * TREE_CACHE_RES);
    var cctx = canvas.getContext('2d');
    if (!cctx) return null;

    var ws = global.SlopeWorldSprites;
    var usedWorldSprites = false;
    cctx.save();
    cctx.scale(TREE_CACHE_RES, TREE_CACHE_RES);
    if (style !== 'bush' && ws && typeof ws.drawForestTree === 'function') {
      ws.drawForestTree(cctx, style, spec.anchorX, spec.anchorY, 1);
      usedWorldSprites = true;
    } else {
      drawFallbackTree(cctx, style, spec.anchorX, spec.anchorY, 1, pal);
    }
    cctx.restore();

    return {
      canvas: canvas,
      logW: spec.logW,
      logH: spec.logH,
      anchorX: spec.anchorX,
      anchorY: spec.anchorY,
      usedWorldSprites: usedWorldSprites
    };
  }

  // 模块级共享离屏树林缓存，避免 defaultInstance 与 createRenderer() 重复分配显存
  var sharedTreeCache = {};
  var sharedTreeCacheInit = false;
  var sharedTreeCacheBuiltWithWorld = false;

  // --------------------------------------------------------------------------
  // 4. 渲染器主体 (SlopeRenderer)
  // --------------------------------------------------------------------------
  function SlopeRenderer(opts) {
    opts = opts || {};
    this._ambientMotes = [];
    this._motesInit = false;
    this._lastTime = 0;
    this._smoothCamAngle = 0;
    this._treeCache = sharedTreeCache;
    this._initTreeSpriteCache();
  }

  SlopeRenderer.prototype._initTreeSpriteCache = function () {
    var ws = global.SlopeWorldSprites;
    var hasWorld = !!(ws && typeof ws.drawForestTree === 'function');
    if (sharedTreeCacheInit && (sharedTreeCacheBuiltWithWorld || !hasWorld)) {
      this._treeCache = sharedTreeCache;
      return;
    }

    var treeStyles = ['pine', 'maple', 'ancient'];
    for (var i = 0; i < treeStyles.length; i++) {
      var st = treeStyles[i];
      var entry = buildSingleTreeCache(st, TREE_CACHE_SPECS[st], DEFAULT_BIOMES[0].palette);
      if (entry) {
        sharedTreeCache[st] = entry;
      }
    }

    // 灌木按 3 套生态色板各预渲染一份，贴合各生态过渡
    if (!sharedTreeCacheInit) {
      for (var b = 0; b < DEFAULT_BIOMES.length; b++) {
        var bushEntry = buildSingleTreeCache('bush', TREE_CACHE_SPECS.bush, DEFAULT_BIOMES[b].palette);
        if (bushEntry) {
          sharedTreeCache['bush_' + b] = bushEntry;
        }
      }
      if (sharedTreeCache.bush_0) {
        sharedTreeCache.bush = sharedTreeCache.bush_0;
      }
    }

    sharedTreeCacheInit = true;
    sharedTreeCacheBuiltWithWorld = hasWorld;
    this._treeCache = sharedTreeCache;
  };

  SlopeRenderer.prototype._ensureTreeCacheReady = function () {
    var ws = global.SlopeWorldSprites;
    if (!sharedTreeCacheBuiltWithWorld && ws && typeof ws.drawForestTree === 'function') {
      this._initTreeSpriteCache();
    }
  };

  SlopeRenderer.prototype._ensureAmbientMotes = function () {
    if (this._motesInit) return;
    this._motesInit = true;
    this._ambientMotes = [];
    var count = 34;
    for (var i = 0; i < count; i++) {
      this._ambientMotes.push({
        nx: hash1(i * 1.7),
        ny: hash1(i * 3.1),
        size: 3.5 + hash1(i * 5.3) * 6.5,
        speedX: 28 + hash1(i * 7.9) * 58,
        speedY: 16 + hash1(i * 11.3) * 38,
        phase: hash1(i * 13.7) * Math.PI * 2,
        rotSpeed: (hash1(i * 17.1) - 0.5) * 4.5,
        isSunSpot: i % 3 === 0
      });
    }
  };

  // 恒返 0：100% 水平稳定视角，保留方法签名兼容
  SlopeRenderer.prototype._updateSmoothCameraTilt = function (dt, player, terrain, state) {
    this._smoothCamAngle = 0;
    return 0;
  };

  // --- 4.1 远景、中景山坡边缘林带与光斑视差背景（无倾斜旋转，全量适配高空缩放） ---
  SlopeRenderer.prototype.drawBackground = function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed, camTilt) {
    var padX = 200;
    var padY = 200;

    // 1) 动态渐变天空（全量铺满高空拉远扩展视口，绝不露白边）
    var skyGrad = ctx.createLinearGradient(0, -padY, 0, h + padY);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.55, pal.skyMid);
    skyGrad.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-padX, -padY, w + padX * 2, h + padY * 2);

    // 2) 太阳与柔和多层光晕
    var sunScale = clamp(h / 540, 1, 1.55);
    var sunX = w * 0.78 - (tr.index * 0.08 + tr.blend * 0.08) * w * 0.5;
    var sunY = h * (0.20 + tr.index * 0.08 + tr.blend * 0.06);
    var haloR = 145 * sunScale;
    var sunHalo = ctx.createRadialGradient(sunX, sunY, 16 * sunScale, sunX, sunY, haloR);
    sunHalo.addColorStop(0, rgbaStr(pal.sunColor, 0.75));
    sunHalo.addColorStop(0.38, rgbaStr(pal.sunGlow, 0.32));
    sunHalo.addColorStop(1, rgbaStr(pal.sunGlow, 0));
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34 * sunScale, 0, Math.PI * 2);
    ctx.fill();

    // 3) 柔云（按扩展视口宽度动态铺满，绝不出现右侧断档）
    var cloudSpan = w + 340;
    var cloudCount = Math.max(5, Math.ceil(cloudSpan / 260));
    var cloudStep = cloudSpan / cloudCount;
    ctx.fillStyle = rgbaStr(pal.skyBottom, 0.42);
    for (var c = 0; c < cloudCount; c++) {
      var cw = (110 + hash1(c * 4.2 + 1.1) * 84) * clamp(w / 960, 1, 1.35);
      var rawCx = c * cloudStep + (hash1(c * 6.7) - 0.5) * 90 - cameraX * 0.045 - time * 8;
      var cx = ((rawCx % cloudSpan) + cloudSpan) % cloudSpan - 170;
      var cy = h * 0.09 + hash1(c * 9.1) * (h * 0.22);
      var ch = 18 * clamp(h / 540, 1, 1.3);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.22, cy + ch * 0.28, cw * 0.3, ch * 0.78, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.24, cy + ch * 0.22, cw * 0.32, ch * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4) 视差第 1 层：远山轮廓（水平稳定，底部延伸至 h + 260）
    var farYBase = h * 0.58 - clamp(cameraY * 0.02, -55, 55);
    var farStep = Math.max(28, Math.round(w / 40));
    ctx.fillStyle = pal.farMountain;
    ctx.beginPath();
    ctx.moveTo(-padX, h + 260);
    for (var mx = -padX; mx <= w + padX + farStep; mx += farStep) {
      var wx1 = mx + cameraX * 0.11;
      var mh = Math.sin(wx1 * 0.0028) * 62 + Math.cos(wx1 * 0.0063) * 28 + Math.sin(wx1 * 0.0011) * 34;
      ctx.lineTo(mx, farYBase - mh);
    }
    ctx.lineTo(w + padX + farStep, h + 260);
    ctx.closePath();
    ctx.fill();

    // 远山薄雾带
    var mistG = ctx.createLinearGradient(0, farYBase - 50, 0, farYBase + 110);
    mistG.addColorStop(0, rgbaStr(pal.mistColor, 0));
    mistG.addColorStop(0.55, rgbaStr(pal.mistColor, 0.36));
    mistG.addColorStop(1, rgbaStr(pal.mistColor, 0));
    ctx.fillStyle = mistG;
    ctx.fillRect(-padX, farYBase - 50, w + padX * 2, 160);

    // 5) 视差第 2 层：中景山坡丘陵 + 高密度生态树木剪影
    var midYBase = h * 0.69 - clamp(cameraY * 0.035, -65, 65);
    var midStep = Math.max(24, Math.round(w / 46));
    ctx.fillStyle = pal.midHill;
    ctx.beginPath();
    ctx.moveTo(-padX, h + 260);
    for (var hx = -padX; hx <= w + padX + midStep; hx += midStep) {
      var wx2 = hx + cameraX * 0.25;
      var hh = Math.sin(wx2 * 0.0045 + 1.2) * 40 + Math.cos(wx2 * 0.009) * 16;
      ctx.lineTo(hx, midYBase - hh);
    }
    ctx.lineTo(w + padX + midStep, h + 260);
    ctx.closePath();
    ctx.fill();

    this._drawForestSilhouetteLayer(ctx, w, h, cameraX * 0.26, midYBase + 6, 46, 0.76, tr, pal.treeFar, false);

    // 6) 视差第 3 层：中近景山坡边缘林木剪影
    var nearYBase = h * 0.78 - clamp(cameraY * 0.05, -70, 70);
    this._drawForestSilhouetteLayer(ctx, w, h, cameraX * 0.48, nearYBase + 14, 72, 1.08, tr, pal.treeNear, true);

    // 7) 斜射阳光光束（按扩展视口宽度自适应数量）
    var beamSpan = w + 360;
    var beamCount = Math.max(3, Math.ceil(beamSpan / 380));
    var beamStep = beamSpan / beamCount;
    ctx.save();
    for (var b = 0; b < beamCount; b++) {
      var bx = (((b * beamStep - cameraX * 0.18) % beamSpan) + beamSpan) % beamSpan - 140;
      var beamG = ctx.createLinearGradient(bx, -100, bx - 160, h * 0.92);
      beamG.addColorStop(0, rgbaStr(pal.sunColor, 0.16));
      beamG.addColorStop(0.7, rgbaStr(pal.sunGlow, 0.07));
      beamG.addColorStop(1, rgbaStr(pal.sunGlow, 0));
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(bx, -100);
      ctx.lineTo(bx + 76, -100);
      ctx.lineTo(bx - 64, h + 120);
      ctx.lineTo(bx - 165, h + 120);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 8) 细碎落叶与阳光光斑
    this._drawAmbientMotes(ctx, w, h, time, tr, pal, speed);
  };

  SlopeRenderer.prototype._drawForestSilhouetteLayer = function (ctx, w, h, scrollX, baseY, spacing, scaleMul, tr, color, isNear) {
    var startIdx = Math.floor((scrollX - 200) / spacing);
    var endIdx = Math.ceil((scrollX + w + 200) / spacing);
    var biomeIdx = tr.index;
    var nextIdx = tr.nextBiome ? (biomeIdx + 1) : biomeIdx;
    var floorY = h + 260;

    ctx.fillStyle = color;
    for (var idx = startIdx; idx <= endIdx; idx++) {
      var r1 = hash1(idx * 19.3 + (isNear ? 7 : 0));
      var r2 = hash1(idx * 43.7 + (isNear ? 13 : 0));
      var sx = idx * spacing - scrollX + (r1 - 0.5) * spacing * 0.55;
      var hillOffset = Math.sin((idx * spacing) * 0.0045 + 1.2) * (isNear ? 24 : 34);
      var sy = baseY - hillOffset + (r2 - 0.5) * 20;
      var treeH = (56 + r1 * 52) * scaleMul;

      var styleIdx = (tr.blend > 0 && r2 < tr.blend) ? nextIdx : biomeIdx;

      if (styleIdx === 0) {
        var tw = treeH * 0.44;
        ctx.fillRect(sx - tw * 0.11, sy - treeH * 0.24, tw * 0.22, floorY - (sy - treeH * 0.24));
        ctx.beginPath();
        ctx.moveTo(sx, sy - treeH);
        ctx.lineTo(sx - tw * 0.44, sy - treeH * 0.56);
        ctx.lineTo(sx - tw * 0.22, sy - treeH * 0.56);
        ctx.lineTo(sx - tw * 0.58, sy - treeH * 0.22);
        ctx.lineTo(sx + tw * 0.58, sy - treeH * 0.22);
        ctx.lineTo(sx + tw * 0.22, sy - treeH * 0.56);
        ctx.lineTo(sx + tw * 0.44, sy - treeH * 0.56);
        ctx.closePath();
        ctx.fill();
      } else if (styleIdx === 1) {
        var rw = treeH * 0.36;
        ctx.fillRect(sx - rw * 0.14, sy - treeH * 0.46, rw * 0.28, floorY - (sy - treeH * 0.46));
        ctx.beginPath();
        ctx.arc(sx, sy - treeH * 0.72, rw * 0.72, 0, Math.PI * 2);
        ctx.arc(sx - rw * 0.58, sy - treeH * 0.52, rw * 0.56, 0, Math.PI * 2);
        ctx.arc(sx + rw * 0.56, sy - treeH * 0.54, rw * 0.58, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var aw = treeH * 0.52;
        ctx.beginPath();
        ctx.moveTo(sx - aw * 0.16, floorY);
        ctx.lineTo(sx - aw * 0.11, sy - treeH * 0.58);
        ctx.lineTo(sx + aw * 0.11, sy - treeH * 0.58);
        ctx.lineTo(sx + aw * 0.18, floorY);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(sx, sy - treeH * 0.72, aw * 0.88, treeH * 0.28, 0, 0, Math.PI * 2);
        ctx.ellipse(sx - aw * 0.48, sy - treeH * 0.60, aw * 0.48, treeH * 0.20, -0.15, 0, Math.PI * 2);
        ctx.ellipse(sx + aw * 0.50, sy - treeH * 0.62, aw * 0.50, treeH * 0.20, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  SlopeRenderer.prototype._drawAmbientMotes = function (ctx, w, h, time, tr, pal, speed) {
    this._ensureAmbientMotes();
    var spdFactor = clamp((speed || 320) / 360, 0.6, 2.2);
    var biomeIdx = tr.index;
    var spanW = w + 60;
    var spanH = h + 60;

    for (var i = 0; i < this._ambientMotes.length; i++) {
      var m = this._ambientMotes[i];
      var px = (((m.nx * spanW - time * m.speedX * spdFactor) % spanW) + spanW) % spanW - 30;
      var py = (((m.ny * spanH + time * m.speedY) % spanH) + spanH) % spanH - 30;
      var sway = Math.sin(time * 2.8 + m.phase) * 14;

      if (m.isSunSpot) {
        var alpha = 0.16 + 0.14 * Math.sin(time * 3.5 + m.phase);
        ctx.fillStyle = rgbaStr(pal.sunColor, alpha);
        ctx.beginPath();
        ctx.arc(px + sway * 0.5, py, m.size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(px + sway, py);
        ctx.rotate(time * m.rotSpeed + m.phase);
        ctx.fillStyle = biomeIdx === 1
          ? (i % 2 === 0 ? '#ff6b35' : '#ffb703')
          : (biomeIdx === 2 ? '#ffd166' : pal.particleColor);
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 0.95, m.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  // --- 4.2 滑道坡缘高密度森林树木与灌木（全量使用离屏 Canvas Sprite Cache + ctx.drawImage） ---
  SlopeRenderer.prototype._blitCachedTree = function (ctx, cacheKey, fallbackStyle, x, y, scale, pal) {
    var entry = this._treeCache[cacheKey] || this._treeCache[fallbackStyle];
    if (entry && entry.canvas) {
      var drawW = entry.logW * scale;
      var drawH = entry.logH * scale;
      ctx.drawImage(
        entry.canvas,
        x - entry.anchorX * scale,
        y - entry.anchorY * scale,
        drawW,
        drawH
      );
      return;
    }
    drawForestTreeElement(ctx, fallbackStyle, x, y, scale, pal);
  };

  SlopeRenderer.prototype.drawSlopeEdgeForest = function (ctx, terrain, pal, tr, viewLeft, viewRight) {
    this._ensureTreeCacheReady();

    var biomeIdx = tr ? tr.index : 0;
    var nextIdx = (tr && tr.nextBiome) ? (biomeIdx + 1) : biomeIdx;
    var blend = tr ? (tr.blend || 0) : 0;

    // 1) 后排坡缘高大乔木带（单次 drawImage 绘制，彻底告别逐帧渐变与路径开销）
    var treeSpacing = 112;
    var tStart = Math.floor((viewLeft - 140) / treeSpacing);
    var tEnd = Math.ceil((viewRight + 140) / treeSpacing);

    for (var ti = tStart; ti <= tEnd; ti++) {
      var r1 = hash1(ti * 31.7 + 3.1);
      var r2 = hash1(ti * 67.3 + 9.4);
      var r3 = hash1(ti * 91.1 + 5.7);

      var tx = ti * treeSpacing + (r1 - 0.5) * 44;
      if (Math.abs(tx - 280) < 92) continue;

      var tg = sampleTerrainSafe(terrain, tx);
      var styleIdx = (blend > 0 && r2 < blend) ? nextIdx : biomeIdx;
      var style = styleIdx === 0 ? 'pine' : (styleIdx === 1 ? 'maple' : 'ancient');
      if (r3 > 0.78) {
        style = styleIdx === 0 ? 'ancient' : (styleIdx === 1 ? 'pine' : 'maple');
      }
      var scale = 0.74 + r2 * 0.46;
      this._blitCachedTree(ctx, style, style, tx, tg.y + 4, scale, pal);
    }

    // 2) 中层林间灌木与低矮幼树
    var bushSpacing = 128;
    var bStart = Math.floor((viewLeft - 120) / bushSpacing);
    var bEnd = Math.ceil((viewRight + 120) / bushSpacing);
    for (var bi = bStart; bi <= bEnd; bi++) {
      var rb1 = hash1(bi * 53.9 + 11.2);
      var rb2 = hash1(bi * 83.1 + 2.6);
      if (rb1 < 0.16) continue;
      var bx = bi * bushSpacing + (rb2 - 0.5) * 52;
      if (Math.abs(bx - 280) < 88) continue;

      var bg = sampleTerrainSafe(terrain, bx);
      var isYoungTree = rb1 > 0.64;
      if (isYoungTree) {
        var yStyle = biomeIdx === 1 ? 'maple' : 'pine';
        this._blitCachedTree(ctx, yStyle, yStyle, bx, bg.y + 3, 0.54 + rb2 * 0.22, pal);
      } else {
        var bushBiomeIdx = (blend > 0 && rb2 < blend) ? nextIdx : biomeIdx;
        var bushKey = 'bush_' + clamp(bushBiomeIdx, 0, DEFAULT_BIOMES.length - 1);
        this._blitCachedTree(ctx, bushKey, 'bush', bx, bg.y + 3, 0.75 + rb2 * 0.42, pal);
      }
    }
  };

  // --- 4.3 近景前景林木剪影与低矮灌木视差（无倾斜旋转，全量覆盖扩展视口） ---
  SlopeRenderer.prototype.drawForegroundForest = function (ctx, w, h, cameraX, pal, tr, camTilt) {
    var scrollX = cameraX * 1.24;
    var spacing = 220;
    var startIdx = Math.floor((scrollX - 180) / spacing);
    var endIdx = Math.ceil((scrollX + w + 180) / spacing);

    ctx.save();
    for (var idx = startIdx; idx <= endIdx; idx++) {
      var r1 = hash1(idx * 37.3 + 19.1);
      var r2 = hash1(idx * 71.9 + 4.3);
      var fx = idx * spacing - scrollX + (r1 - 0.5) * 70;
      var fy = h + 18;

      ctx.fillStyle = rgbaStr(pal.treeNear || '#1c422c', 0.58);
      var bw = 42 + r2 * 30;
      ctx.beginPath();
      ctx.arc(fx - bw * 0.45, fy - 12, bw * 0.52, 0, Math.PI * 2);
      ctx.arc(fx, fy - 18, bw * 0.64, 0, Math.PI * 2);
      ctx.arc(fx + bw * 0.48, fy - 10, bw * 0.48, 0, Math.PI * 2);
      ctx.fill();

      if (r1 > 0.58) {
        ctx.fillStyle = rgbaStr('#24170e', 0.22);
        var trunkW = 18 + r2 * 14;
        ctx.fillRect(fx + 52 - trunkW * 0.5, -100, trunkW, h + 200);
      }
    }
    ctx.restore();
  };

  // --- 4.4 断崖峭壁剖面渲染（已清空实际绘制，保留空方法签名兼容） ---
  SlopeRenderer.prototype.drawCliffSections = function (ctx, entities, terrain, pal, viewLeft, viewRight) {
    // 砍掉断崖峭壁绘制，保持大开大合连绵波浪山坡
  };

  // --- 4.5 卡通分层地表 + 路边花草与黄色路牌（高空缩放自适应步长 + 深底无缝填充） ---
  SlopeRenderer.prototype.drawTerrain = function (ctx, w, h, cameraX, cameraY, terrain, pal, tr, time) {
    // 高空远景拉远（visW > 1200）自动微调采样步长，保障移动端 60 FPS
    var step = Math.max(20, Math.round(w / 55));
    var marginX = Math.max(200, Math.round(w * 0.16));
    var startX = Math.floor((cameraX - marginX) / step) * step;
    var endX = cameraX + w + marginX + step;
    var pts = [];
    var minTerrainY = Infinity;
    var maxTerrainY = -Infinity;

    for (var x = startX; x <= endX; x += step) {
      var g = sampleTerrainSafe(terrain, x);
      pts.push({ x: x, y: g.y, angle: g.angle });
      if (g.y < minTerrainY) minTerrainY = g.y;
      if (g.y > maxTerrainY) maxTerrainY = g.y;
    }
    if (pts.length < 2) return;

    // 底部深泥土填充同时覆盖视口底边与最低地形点下方，彻底消灭高空缩放底边断层
    var bottomY = Math.max(cameraY + h + 460, maxTerrainY + 460);
    var gradTopY = Math.min(minTerrainY, cameraY + h * 0.35);

    // 1) 深层泥土剖面渐变
    var soilGrad = ctx.createLinearGradient(0, gradTopY, 0, bottomY);
    soilGrad.addColorStop(0, pal.groundSoil);
    soilGrad.addColorStop(0.55, pal.groundDeep);
    soilGrad.addColorStop(1, '#1e120c');
    ctx.fillStyle = soilGrad;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 12);
    for (var i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + 12);
    }
    ctx.lineTo(pts[pts.length - 1].x, bottomY);
    ctx.lineTo(pts[0].x, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2) 泥土剖面内层暗纹带 & 嵌入式石砾
    ctx.fillStyle = 'rgba(255, 214, 165, 0.08)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 42);
    for (var j = 1; j < pts.length; j++) {
      ctx.lineTo(pts[j].x, pts[j].y + 42 + Math.sin(pts[j].x * 0.015) * 6);
    }
    for (var j2 = pts.length - 1; j2 >= 0; j2--) {
      ctx.lineTo(pts[j2].x, pts[j2].y + 68 + Math.sin(pts[j2].x * 0.015) * 6);
    }
    ctx.closePath();
    ctx.fill();

    var pebbleSpacing = w > 1200 ? 96 : 74;
    var pStart = Math.floor(startX / pebbleSpacing);
    var pEnd = Math.ceil(endX / pebbleSpacing);
    for (var pIdx = pStart; pIdx <= pEnd; pIdx++) {
      var rA = hash1(pIdx * 11.7);
      var rB = hash1(pIdx * 29.3);
      var px = pIdx * pebbleSpacing + (rA - 0.5) * 44;
      var pg = sampleTerrainSafe(terrain, px);
      var depth = 36 + rB * 125;
      ctx.fillStyle = rA > 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,175,0.12)';
      ctx.beginPath();
      ctx.ellipse(px, pg.y + depth, 6 + rA * 10, 3.5 + rB * 5, (rA - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) 草皮阴影波浪裙边
    ctx.fillStyle = pal.groundEdge;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 4);
    for (var k = 1; k < pts.length; k++) {
      ctx.lineTo(pts[k].x, pts[k].y + 4);
    }
    for (var k2 = pts.length - 1; k2 >= 0; k2--) {
      var wave = 24 + Math.sin(pts[k2].x * 0.06) * 5;
      ctx.lineTo(pts[k2].x, pts[k2].y + wave);
    }
    ctx.closePath();
    ctx.fill();

    // 4) 顶层翠绿/秋金/夕阳草皮带
    ctx.fillStyle = pal.groundTop;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 3);
    for (var m = 1; m < pts.length; m++) {
      ctx.lineTo(pts[m].x, pts[m].y - 3);
    }
    for (var m2 = pts.length - 1; m2 >= 0; m2--) {
      var topWave = 14 + Math.cos(pts[m2].x * 0.08) * 3.5;
      ctx.lineTo(pts[m2].x, pts[m2].y + topWave);
    }
    ctx.closePath();
    ctx.fill();

    // 5) 顶边柔和阳光高光线
    ctx.strokeStyle = rgbaStr(pal.particleColor || '#ffffff', 0.58);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 1.5);
    for (var n = 1; n < pts.length; n++) {
      ctx.lineTo(pts[n].x, pts[n].y - 1.5);
    }
    ctx.stroke();

    // 6) 路边花草簇（确定性锚定）
    var tuftStep = w > 1200 ? 96 : 72;
    var tStart = Math.floor(startX / tuftStep);
    var tEnd = Math.ceil(endX / tuftStep);
    for (var ti = tStart; ti <= tEnd; ti++) {
      var tr1 = hash1(ti * 17.3);
      if (tr1 < 0.22) continue;
      var tx = ti * tuftStep + (tr1 - 0.5) * 44;
      var tg = sampleTerrainSafe(terrain, tx);
      var sway = Math.sin(time * 4 + ti) * 2.2;

      ctx.save();
      ctx.translate(tx, tg.y);
      ctx.rotate(tg.angle);
      ctx.strokeStyle = pal.groundEdge;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 2); ctx.quadraticCurveTo(-7 + sway, -9, -10 + sway, -13);
      ctx.moveTo(0, 2); ctx.quadraticCurveTo(sway, -11, 1 + sway, -16);
      ctx.moveTo(4, 2); ctx.quadraticCurveTo(7 + sway, -8, 10 + sway, -12);
      ctx.stroke();

      if (tr1 > 0.70) {
        ctx.fillStyle = tr.index === 1 ? '#ffe066' : (tr.index === 2 ? '#ff922b' : '#fff3bf');
        ctx.beginPath();
        ctx.arc(1 + sway, -16, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.arc(1 + sway, -16, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7) 黄色森林里程路牌（每 250m 一块）
    var ppm = getPixelsPerMeter();
    var signSpanPx = 250 * ppm;
    var sStart = Math.max(1, Math.floor(startX / signSpanPx));
    var sEnd = Math.ceil(endX / signSpanPx);
    for (var si = sStart; si <= sEnd; si++) {
      var sx = si * signSpanPx;
      var sg = sampleTerrainSafe(terrain, sx);
      this._drawYellowSignpost(ctx, sx, sg.y, sg.angle, (si * 250) + 'm');
    }
  };

  SlopeRenderer.prototype._drawYellowSignpost = function (ctx, x, y, angle, label) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(angle * 0.45, -0.25, 0.25));

    ctx.fillStyle = '#8c5322';
    drawRoundedRectPath(ctx, -4.5, -62, 9, 64, 3);
    ctx.fill();

    var g = ctx.createLinearGradient(0, -64, 0, -34);
    g.addColorStop(0, '#ffe87c');
    g.addColorStop(1, '#f4b829');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-26, -60);
    ctx.lineTo(24, -60);
    ctx.lineTo(36, -47);
    ctx.lineTo(24, -34);
    ctx.lineTo(-26, -34);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#c47914';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#542e0c';
    ctx.font = 'bold 13px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -47);
    ctx.restore();
  };

  // --- 4.6 实体流渲染（木屋、小石/红苔大巨石、树桩、警示牌、奶蜗牛、奶豆、野生坐骑） ---
  SlopeRenderer.prototype.drawWorldEntities = function (ctx, entities, pal, time, viewLeft, viewRight) {
    if (!entities) return;

    var ws = global.SlopeWorldSprites;
    var cs = global.SlopeCharSprites;

    var props = entities.props || [];
    var beans = entities.beans || [];
    var mounts = entities.mounts || [];
    var easterFrogs = entities.easterFrogs || [];
    var ejected = entities.ejectedMounts || [];

    // 1) 森林木屋先画（作为背景中层建筑）
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (p.type !== 'cabin') continue;
      if (p.x < viewLeft - 240 || p.x > viewRight + 240) continue;
      if (ws && typeof ws.drawYellowCabin === 'function') {
        ws.drawYellowCabin(ctx, p.x, p.y, p.angle || 0, p.smashed ? (1 + (p.smashTime || 0)) : 0, { time: time });
        if (p.hasEasterFrog && !p.easterFrogReleased && !p.smashed) {
          var bob = Math.sin(time * 6 + (p.phase || 0)) * 3;
          drawFallbackMiniNaiwa(ctx, p.x + 56, p.y - 16 + bob, 0.72, 2, time);
        }
      } else {
        drawFallbackCabin(ctx, p, pal, time);
      }
    }

    // 2) 其余道具与障碍物（小石 vs 红苔大巨石、树桩/倒木、警示牌、奶蜗牛、跳台、木箱）
    for (var j = 0; j < props.length; j++) {
      var prop = props[j];
      if (prop.type === 'cabin') continue;
      if (prop.x < viewLeft - 180 || prop.x > viewRight + 180) continue;

      var rot = prop.smashed ? (prop.rot || 0) : (prop.angle || 0);

      if (prop.type === 'milk_snail' || prop.type === 'snail') {
        if (cs && typeof cs.drawCreature === 'function') {
          ctx.save();
          ctx.translate(prop.x, prop.y);
          ctx.rotate(prop.smashed ? rot : (prop.angle || 0));
          cs.drawCreature(ctx, 'milk_snail', 0, 0, { time: time, scale: prop.scale || 1.05 });
          ctx.restore();
        } else {
          drawFallbackSnail(ctx, prop, time);
        }
        continue;
      }

      var isBigRock = prop.type === 'rock' && prop.isBigRock === true;
      var effectiveScale = isBigRock ? ((prop.scale || 1) * 1.24) : (prop.scale || 1);

      if (ws && typeof ws.drawProp === 'function') {
        var mappedType = prop.type;
        var spriteOpts = { scale: effectiveScale, variant: prop.variant, broken: prop.smashed, time: time };
        if (prop.type === 'stump') {
          mappedType = 'stump';
          spriteOpts.variant = prop.variant === 'log' ? 'log' : 'stump';
        } else if (prop.type === 'log') {
          mappedType = 'stump';
          spriteOpts.variant = 'log';
        } else if (prop.type === 'ramp') {
          mappedType = 'yellow_ramp';
        } else if (prop.type === 'crate') {
          mappedType = 'yellow_crate';
        } else if (prop.type === 'yellow_sign') {
          mappedType = 'yellow_sign';
          spriteOpts.tilt = 0.04;
        }

        if (isBigRock && !prop.smashed) {
          drawSoftShadow(ctx, prop.x + 2, prop.y + 4, 52 * effectiveScale, 12 * effectiveScale, 0.36);
        }
        ws.drawProp(ctx, mappedType, prop.x, prop.y, rot, spriteOpts);
        if (isBigRock) {
          drawBigRockDangerOverlay(ctx, prop.x, prop.y, rot, effectiveScale);
        }
        continue;
      }

      if (prop.type === 'rock') {
        drawFallbackRock(ctx, prop, pal, effectiveScale);
        if (isBigRock) {
          drawBigRockDangerOverlay(ctx, prop.x, prop.y, rot, effectiveScale * 0.78);
        }
      } else if (prop.type === 'stump' || prop.type === 'log') {
        drawFallbackStump(ctx, prop);
      } else if (prop.type === 'yellow_sign') {
        drawFallbackYellowSign(ctx, prop);
      } else if (prop.type === 'ramp') {
        drawFallbackRamp(ctx, prop);
      } else if (prop.type === 'crate') {
        drawFallbackCrate(ctx, prop);
      }
    }

    // 3) 抛物线金色奶豆
    for (var b = 0; b < beans.length; b++) {
      var bean = beans[b];
      if (bean.collected || bean.x < viewLeft - 60 || bean.x > viewRight + 60) continue;
      if (ws && typeof ws.drawProp === 'function') {
        ws.drawProp(ctx, 'coin', bean.x, bean.y, 0, {
          time: time + (bean.phase || 0) * 0.2,
          variant: (bean.arcIndex === bean.arcTotal - 1) ? 'bottle' : 'coin'
        });
      } else {
        drawFallbackBean(ctx, bean, time);
      }
    }

    // 4) 野生坐骑（中心锚点坐骑施加底面抬升，确保地面坐骑稳踩草皮表面）
    for (var m = 0; m < mounts.length; m++) {
      var mt = mounts[m];
      if (mt.collected || mt.x < viewLeft - 180 || mt.x > viewRight + 180) continue;
      var mtType = normalizeMountId(mt.type) || mt.type;
      if (cs && typeof cs.drawMount === 'function') {
        var wildLiftY = mtType === 'archaeopteryx' ? 0 : getBaseLiftY(mtType, false);
        if (mtType !== 'archaeopteryx') {
          drawSoftShadow(ctx, mt.x, mt.y + 3, (mt.width || 60) * 0.44, 7, 0.24);
        }
        ctx.save();
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.angle || 0);
        cs.drawMount(ctx, mtType, 0, wildLiftY, 0, {
          time: time,
          phase: mt.phase,
          mode: mt.mode,
          wild: true,
          sliding: false,
          boostTier: 0,
          wheelPhase: time * 10,
          wingPhase: time * 9 + (mt.phase || 0)
        });
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.angle || 0);
        if (mtType !== 'archaeopteryx') {
          drawSoftShadow(ctx, 0, 3, (mt.width || 60) * 0.44, 7, 0.24);
        }
        drawFallbackMountShape(ctx, mtType, time, { phase: mt.phase });
        ctx.restore();
      }
    }

    // 5) 彩蛋奶蛙（从木屋蹦出欢呼）
    for (var f = 0; f < easterFrogs.length; f++) {
      var ef = easterFrogs[f];
      if (ef.x < viewLeft - 80 || ef.x > viewRight + 80) continue;
      if (cs && typeof cs.drawCreature === 'function') {
        cs.drawCreature(ctx, ef.hatStyle === 1 ? 'cameo_chips' : 'cameo_cake', ef.x, ef.y, { time: time, scale: 0.78 });
      } else {
        drawFallbackMiniNaiwa(ctx, ef.x, ef.y, 0.82, ef.hatStyle, time);
      }
    }

    // 6) 被撞弹飞的坐骑
    for (var e = 0; e < ejected.length; e++) {
      var ej = ejected[e];
      var alpha = clamp(1 - ej.life / ej.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (cs && typeof cs.drawMount === 'function') {
        cs.drawMount(ctx, ej.type, ej.x, ej.y, ej.rot || 0, {
          time: time,
          phase: ej.phase,
          scale: 0.88,
          sliding: false,
          boostTier: 0,
          wheelPhase: time * 14,
          wingPhase: time * 12
        });
      } else {
        ctx.translate(ej.x, ej.y);
        ctx.rotate(ej.rot || 0);
        drawFallbackMountShape(ctx, ej.type, time, { phase: ej.phase, scale: 0.88 });
      }
      ctx.restore();
    }
  };

  // --- 4.7 主角与全员叠罗汉坐骑组合渲染（精确底面锚点 + 完整参数透传 + 后空翻轨迹弧） ---
  SlopeRenderer.prototype._drawBackflipTrailArc = function (ctx, radius, time) {
    ctx.save();
    ctx.lineCap = 'round';

    // 主金色/橙色运动轨迹弧（指示 360° 后空翻旋转轨迹）
    var outerR = radius;
    ctx.strokeStyle = 'rgba(255, 146, 43, 0.36)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0.35, 2.75);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 128, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0.52, 2.55);
    ctx.stroke();

    // 对侧辅助细光弧
    var innerR = Math.max(24, radius - 8);
    ctx.strokeStyle = 'rgba(255, 208, 92, 0.34)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, Math.PI + 0.55, Math.PI + 2.25);
    ctx.stroke();

    // 轨迹末端微闪金星
    var pulse = 0.6 + 0.4 * Math.sin(time * 24);
    ctx.fillStyle = 'rgba(255, 245, 184, ' + (0.72 * pulse).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(Math.cos(0.45) * outerR, Math.sin(0.45) * outerR, 3.0, 0, Math.PI * 2);
    ctx.arc(Math.cos(Math.PI + 0.6) * innerR, Math.sin(Math.PI + 0.6) * innerR, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  SlopeRenderer.prototype.drawPlayerAndStack = function (ctx, player, terrain, time, state) {
    if (!player) return;

    var mountId = normalizeMountId(player.mount);
    var passengers = Array.isArray(player.passengers) ? player.passengers : [];
    var isProne = Boolean(player.longNaiwaProne);
    var flame = isPlayerFlame(player, state);
    var boostTier = (typeof player.flameTier === 'number' && player.flameTier > 0)
      ? player.flameTier
      : (flame ? 1 : 0);
    var cs = global.SlopeCharSprites;
    var hasCharSprites = !!(cs && typeof cs.drawPlayer === 'function' && typeof cs.drawMount === 'function');

    var blinkAlpha = 1;
    if (player.invulnTimer > 0) {
      blinkAlpha = (Math.floor(time * 18) % 2 === 0) ? 0.58 : 1;
    }

    // 1) 地面投影（随离地高度缩放变淡）
    var ground = sampleTerrainSafe(terrain, player.x);
    var altitude = Math.max(0, ground.y - player.y);
    var shadowScale = clamp(1 - altitude / 280, 0.28, 1);
    var shadowRx = (mountId === 'yellow_atv' ? 52 : (mountId === 'long_naiwa' ? 44 : 26)) * shadowScale;
    drawSoftShadow(ctx, player.x, ground.y + 2, shadowRx, 7.5 * shadowScale, 0.28 * shadowScale);

    ctx.save();
    ctx.globalAlpha = blinkAlpha;
    ctx.translate(player.x, player.y);
    var rot = typeof player.rotation === 'number'
      ? player.rotation
      : (typeof player.angle === 'number' ? player.angle : ground.angle);
    ctx.rotate(rot);

    // 2) 精确底面抬升偏移，确保主角雪板/坐骑轮胎爪底严丝合缝踩在草皮表面
    var baseLiftY = getBaseLiftY(mountId, isProne);
    if (hasCharSprites) {
      ctx.translate(0, baseLiftY);
    }

    // 3) 火焰狂飙外围炽热光晕
    if (boostTier > 0) {
      var haloR = mountId === 'yellow_atv' ? (72 + boostTier * 6) : (52 + boostTier * 6);
      var haloY = hasCharSprites ? -6 : -26;
      var hg = ctx.createRadialGradient(-8, haloY, 10, -4, haloY, haloR);
      hg.addColorStop(0, 'rgba(255, 240, 160, 0.50)');
      hg.addColorStop(0.55, 'rgba(255, 120, 28, 0.28)');
      hg.addColorStop(1, 'rgba(255, 64, 16, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(-4, haloY, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4) 空中后空翻运动轨迹弧（增强 360° 翻滚可读性）
    if (player.isFlipping) {
      var arcR = mountId === 'yellow_atv' ? 62 : (mountId ? 50 : 38);
      this._drawBackflipTrailArc(ctx, arcR, time);
    }

    // 5) 精确坐骑与全员叠罗汉座槽布局
    var riderOffsetX = 0;
    var riderOffsetY = 0;
    var underPassengers = []; // 绘制在主角之前（后座/后背）
    var overPassengers = [];  // 绘制在主角之后（防滚架顶/头顶抓飞始祖鸟）

    if (mountId === 'milk_fish') {
      riderOffsetX = 2;
      riderOffsetY = -24;
    } else if (mountId === 'long_naiwa') {
      riderOffsetX = 14;
      riderOffsetY = isProne ? -16 : -22;
      if (passengers.length > 0) {
        var lnPass = normalizeMountId(passengers[0]);
        if (lnPass === 'archaeopteryx') {
          overPassengers.push({ type: lnPass, x: -4, y: -56, scale: 0.66 });
        } else if (lnPass) {
          underPassengers.push({ type: lnPass, x: -24, y: isProne ? -15 : -20, scale: 0.66 });
        }
      }
    } else if (mountId === 'archaeopteryx') {
      riderOffsetX = 2;
      riderOffsetY = -18;
    } else if (mountId === 'yellow_atv') {
      riderOffsetX = 6;
      riderOffsetY = -24;

      // 越野车支持 3 个乘客槽实现全员叠罗汉：
      // 槽 0 (-18, -24, 0.68)、槽 1 (-36, -22, 0.62)、槽 2 (0, -52, 0.64 优先放始祖鸟在防滚架顶)
      var atvSlots = [
        { x: -18, y: -24, scale: 0.68 },
        { x: -36, y: -22, scale: 0.62 },
        { x: 0,   y: -52, scale: 0.64 }
      ];
      var assigned = [null, null, null];
      var usedFlags = [];
      var maxP = Math.min(passengers.length, 3);
      var normList = [];
      for (var pi = 0; pi < maxP; pi++) {
        normList.push(normalizeMountId(passengers[pi]));
        usedFlags.push(false);
      }

      // 第一遍：优先将始祖鸟放入槽 2（防滚架顶）
      for (var aIdx = 0; aIdx < normList.length; aIdx++) {
        if (normList[aIdx] === 'archaeopteryx' && !assigned[2]) {
          assigned[2] = normList[aIdx];
          usedFlags[aIdx] = true;
          break;
        }
      }
      // 第二遍：其余乘客依次填入空槽 0 -> 1 -> 2
      for (var bIdx = 0; bIdx < normList.length; bIdx++) {
        if (usedFlags[bIdx] || !normList[bIdx]) continue;
        for (var sIdx = 0; sIdx < 3; sIdx++) {
          if (!assigned[sIdx]) {
            assigned[sIdx] = normList[bIdx];
            usedFlags[bIdx] = true;
            break;
          }
        }
      }

      // 按前后纵深入队：后排槽 1 -> 中排槽 0（主角前）；顶槽 2（主角与防滚架顶之上）
      if (assigned[1]) underPassengers.push({ type: assigned[1], x: atvSlots[1].x, y: atvSlots[1].y, scale: atvSlots[1].scale });
      if (assigned[0]) underPassengers.push({ type: assigned[0], x: atvSlots[0].x, y: atvSlots[0].y, scale: atvSlots[0].scale });
      if (assigned[2]) overPassengers.push({ type: assigned[2], x: atvSlots[2].x, y: atvSlots[2].y, scale: atvSlots[2].scale });
    }

    var wheelPhase = time * Math.max(8, (player.vx || 360) * 0.04);
    var wingPhase = player.isGliding ? time * 16 : time * 8;

    // (a) 主坐骑
    if (mountId) {
      if (hasCharSprites) {
        cs.drawMount(ctx, mountId, 0, 0, 0, {
          time: time,
          sliding: isProne,
          boostTier: boostTier,
          wheelPhase: wheelPhase,
          wingPhase: wingPhase
        });
      } else {
        drawFallbackMountShape(ctx, mountId, time, { flame: flame, sliding: isProne });
      }
    }

    // (b) 后背/后座叠乘乘客
    for (var u = 0; u < underPassengers.length; u++) {
      var up = underPassengers[u];
      if (hasCharSprites) {
        cs.drawMount(ctx, up.type, up.x, up.y, 0, {
          time: time,
          scale: up.scale,
          sliding: false,
          boostTier: boostTier,
          wheelPhase: wheelPhase,
          wingPhase: wingPhase,
          passenger: true
        });
      } else {
        ctx.save();
        ctx.translate(up.x, up.y);
        drawFallbackMountShape(ctx, up.type, time, { scale: up.scale, phase: u * 1.9 });
        ctx.restore();
      }
    }

    // (c) 主角奶蛙（正确透传 ride、boostTier、pose、laughPhase）
    var pose = 'ski';
    if (player.sleeping) pose = 'sleep';
    else if (player.tumbling || player.tumbled || player.state === 'tumble') pose = 'crash';
    else if (player.isFlipping) pose = 'flip';
    else if (player.pose === 'laugh' || player.isLaughing || player.laughing) pose = 'laugh';

    if (hasCharSprites) {
      cs.drawPlayer(ctx, riderOffsetX, riderOffsetY, 0, {
        pose: pose,
        time: time,
        ride: Boolean(mountId),
        boostTier: boostTier,
        laughPhase: time * 2.4
      });
    } else {
      ctx.save();
      ctx.translate(riderOffsetX, riderOffsetY);
      drawFallbackPlayer(ctx, player, time, flame);
      ctx.restore();
    }

    // (d) 顶部/防滚架顶抓飞叠乘乘客（始祖鸟等）
    for (var o = 0; o < overPassengers.length; o++) {
      var op = overPassengers[o];
      if (hasCharSprites) {
        cs.drawMount(ctx, op.type, op.x, op.y, 0, {
          time: time,
          scale: op.scale,
          sliding: false,
          boostTier: boostTier,
          wheelPhase: wheelPhase,
          wingPhase: wingPhase,
          passenger: true
        });
      } else {
        ctx.save();
        ctx.translate(op.x, op.y);
        drawFallbackMountShape(ctx, op.type, time, { scale: op.scale, phase: 3.1 + o });
        ctx.restore();
      }
    }

    // (e) 睡觉呼呼 Zzz 气泡
    if (player.sleeping) {
      ctx.fillStyle = '#fff9db';
      ctx.strokeStyle = '#5c3b12';
      ctx.lineWidth = 2.4;
      for (var z = 0; z < 3; z++) {
        var zp = (time * 0.75 + z * 0.33) % 1;
        var zx = riderOffsetX + 18 + zp * 26 + Math.sin(zp * 6) * 4;
        var zy = riderOffsetY - 40 - zp * 36;
        ctx.save();
        ctx.globalAlpha = clamp(Math.sin(zp * Math.PI), 0, 1);
        ctx.font = 'bold ' + Math.round(12 + zp * 8) + 'px sans-serif';
        ctx.strokeText('Z', zx, zy);
        ctx.fillText('Z', zx, zy);
        ctx.restore();
      }
    }

    ctx.restore();
  };

  // --- 4.8 粒子池渲染（零阴影滤镜） ---
  SlopeRenderer.prototype.drawParticles = function (ctx, particlePool, viewLeft, viewRight) {
    if (!particlePool || !particlePool.items) return;
    var items = particlePool.items;
    var len = items.length;

    for (var i = 0; i < len; i++) {
      var p = items[i];
      if (!p.active) continue;
      if (p.x < viewLeft - 60 || p.x > viewRight + 60) continue;

      var t = clamp(p.life / p.maxLife, 0, 1);
      var size = lerp(p.size, p.sizeEnd, t);
      var alpha = (1 - t) * (p.alpha || 1);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.28, -size * 0.28);
        ctx.lineTo(size, 0);
        ctx.lineTo(size * 0.28, size * 0.28);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.28, size * 0.28);
        ctx.lineTo(-size, 0);
        ctx.lineTo(-size * 0.28, -size * 0.28);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'flame') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.1, size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color2 || '#fff9db';
        ctx.beginPath();
        ctx.arc(size * 0.15, 0, size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wood') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-size * 0.7, -size * 0.26, size * 1.4, size * 0.52);
        ctx.fillStyle = p.color2 || '#fff3bf';
        ctx.fillRect(-size * 0.55, -size * 0.22, size * 1.1, size * 0.14);
      } else if (p.kind === 'rock') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-size * 0.6, -size * 0.2);
        ctx.lineTo(0, -size * 0.7);
        ctx.lineTo(size * 0.65, -size * 0.1);
        ctx.lineTo(size * 0.35, size * 0.6);
        ctx.lineTo(-size * 0.45, size * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'mud') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.75, size * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  };

  // --- 4.9 左侧泥石流翻滚巨浪（全量覆盖高空拉远扩展视口） ---
  SlopeRenderer.prototype.drawMudslideWave = function (ctx, mudslideX, terrain, cameraX, cameraY, w, h, time) {
    if (typeof mudslideX !== 'number' || !isFinite(mudslideX)) return;
    if (mudslideX < cameraX - 360) return;

    var frontG = sampleTerrainSafe(terrain, mudslideX);
    var leftEdge = Math.min(cameraX - 360, mudslideX - Math.max(w * 0.85, 620));
    var topY = Math.min(cameraY - 320, frontG.y - Math.max(h, 540) - 240);
    var bottomY = Math.max(cameraY + h + 460, frontG.y + 460);
    var crestY = frontG.y - 178;

    ctx.save();

    // 1) 左侧全屏兜底泥墙体（高空拉远至 0.55x 时上下左右也严丝合缝）
    var backG = ctx.createLinearGradient(leftEdge, topY, mudslideX + 60, bottomY);
    backG.addColorStop(0, '#3a1f10');
    backG.addColorStop(0.55, '#59331b');
    backG.addColorStop(1, '#2b160a');
    ctx.fillStyle = backG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, topY);
    ctx.lineTo(mudslideX - 24, topY);
    var wallStep = Math.max(26, Math.round((frontG.y + 60 - topY) / 36));
    for (var sy = topY; sy <= frontG.y + 60; sy += wallStep) {
      var wave = Math.sin(sy * 0.045 - time * 8) * 18;
      ctx.lineTo(mudslideX + 20 + wave, sy);
    }
    ctx.lineTo(mudslideX + 40, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2) 前锋精致翻滚泥石流巨浪（调用 SlopeWorldSprites.drawLandslide 若存在）
    var ws = global.SlopeWorldSprites;
    if (ws && typeof ws.drawLandslide === 'function') {
      var waveH = Math.max(265, Math.min(420, h * 0.48));
      ws.drawLandslide(ctx, mudslideX + 18, frontG.y + 12, waveH, time);
      ctx.restore();
      return;
    }

    // 3) 内置主体泥浆卷浪兜底
    var mainG = ctx.createLinearGradient(mudslideX - 220, crestY, mudslideX + 65, frontG.y + 50);
    mainG.addColorStop(0, '#4f2c16');
    mainG.addColorStop(0.5, '#784626');
    mainG.addColorStop(0.88, '#965c34');
    mainG.addColorStop(1, '#b87c4b');
    ctx.fillStyle = mainG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, topY);
    ctx.lineTo(mudslideX - 18, crestY - 12);
    ctx.quadraticCurveTo(mudslideX + 76, crestY + 18 + Math.sin(time * 9) * 10, mudslideX + 38, crestY + 76);
    ctx.quadraticCurveTo(mudslideX + 92, frontG.y - 34, mudslideX + 54, frontG.y + 20);
    ctx.lineTo(mudslideX + 32, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    for (var i = 0; i < 9; i++) {
      var t = i / 8;
      var py = lerp(crestY - 20, frontG.y + 18, t);
      var px = mudslideX + 24 + Math.sin(time * 10 + i * 1.4) * 24 + Math.sin(t * Math.PI) * 28;
      var r = 16 + (i % 3) * 8 + Math.sin(time * 12 + i) * 3;
      ctx.fillStyle = i % 2 === 0 ? '#a87043' : '#63391e';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(247, 224, 186, 0.34)';
      ctx.beginPath();
      ctx.arc(px + r * 0.25, py - r * 0.25, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // --- 4.10 屏幕空间特效：高速速度线 + 清爽左侧泥石流安全距离胶囊（唯一警示来源） ---
  SlopeRenderer.prototype.drawSpeedLines = function (ctx, w, h, speed, flame, time) {
    var intensity = clamp((speed - 440) / 480, 0, 1);
    if (flame) intensity = Math.max(intensity, 0.85);
    if (intensity <= 0.04) return;

    ctx.save();
    if (flame) {
      var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.32, w * 0.5, h * 0.5, w * 0.72);
      vg.addColorStop(0, 'rgba(255, 160, 40, 0)');
      vg.addColorStop(1, 'rgba(255, 102, 24, 0.24)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    var count = Math.round(10 + intensity * 16);
    ctx.lineCap = 'round';
    for (var i = 0; i < count; i++) {
      var seed = hash1(i * 23.7);
      var edgeZone = (i % 2 === 0) ? (seed * h * 0.32) : (h - seed * h * 0.32);
      var len = 70 + hash1(i * 11.3) * 150 * intensity;
      var sx = w - ((time * (950 + seed * 700) + i * 173) % (w + len + 80)) + 40;
      var sy = edgeZone + Math.sin(i * 4.1) * 16;

      ctx.strokeStyle = flame
        ? (i % 3 === 0 ? 'rgba(255, 240, 160, ' + (0.45 * intensity).toFixed(2) + ')' : 'rgba(255, 146, 43, ' + (0.38 * intensity).toFixed(2) + ')')
        : ('rgba(255, 255, 255, ' + (0.28 * intensity).toFixed(2) + ')');
      ctx.lineWidth = flame ? (2.2 + (i % 3)) : (1.5 + (i % 2));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - len, sy - len * 0.14);
      ctx.stroke();
    }
    ctx.restore();
  };

  SlopeRenderer.prototype.drawMudslideAlertMarker = function (ctx, w, h, player, mudslideX, cameraX, time, state) {
    if (!player || player.sleeping || typeof mudslideX !== 'number' || !isFinite(mudslideX)) return;
    if (state && (state.phase === 'start' || state.mode === 'title')) return;

    var distPx = Math.max(0, player.x - mudslideX);
    var ppm = getPixelsPerMeter();
    var distM = Math.max(0, Math.round(distPx / ppm));
    var isDanger = distPx < 260;
    var dangerT = isDanger ? clamp(1 - distPx / 260, 0, 1) : 0;

    // 当高空拉远缩放导致逻辑可视宽度变大时，等比反向补偿胶囊尺寸，保持屏幕实体小巧清晰
    var uiScale = clamp(w / 960, 1, 1.85);

    ctx.save();

    // 仅进入 < 260px 危险区间时，才绘制柔和的左侧红晕（绝不使用大块遮挡红条）
    if (isDanger) {
      var glowPulse = 0.5 + 0.5 * Math.sin(time * 10);
      var edgeW = Math.min(w * 0.15, 150 * uiScale);
      var maxAlpha = 0.10 + dangerT * 0.18 + glowPulse * 0.06;
      var redGlow = ctx.createLinearGradient(0, 0, edgeW, 0);
      redGlow.addColorStop(0, 'rgba(230, 57, 70, ' + maxAlpha.toFixed(3) + ')');
      redGlow.addColorStop(0.55, 'rgba(230, 57, 70, ' + (maxAlpha * 0.38).toFixed(3) + ')');
      redGlow.addColorStop(1, 'rgba(230, 57, 70, 0)');
      ctx.fillStyle = redGlow;
      ctx.fillRect(0, 0, edgeW, h);
    }

    // 泥石流已经明显滚入屏幕中左部且处于安全区间时无需遮挡，否则始终保留小巧清爽的左侧距离胶囊
    if (!isDanger && mudslideX > cameraX + 60) {
      ctx.restore();
      return;
    }

    var vibX = isDanger ? Math.sin(time * 38) * (1.2 + dangerT * 2.2) : 0;
    var vibY = isDanger ? Math.cos(time * 31) * (0.9 + dangerT * 1.6) : 0;
    var pulse = isDanger ? (1 + Math.sin(time * 11) * 0.04) : 1;

    var bx = 14 * uiScale + vibX * uiScale;
    var by = clamp(h * 0.48, 72 * uiScale, h - 72 * uiScale) + vibY * uiScale;

    ctx.translate(bx, by);
    ctx.scale(uiScale * pulse, uiScale * pulse);

    var pillW = distM >= 100 ? 78 : 70;
    var pillH = 26;
    var pillY = -pillH * 0.5;

    ctx.fillStyle = isDanger ? 'rgba(224, 49, 49, 0.88)' : 'rgba(34, 24, 18, 0.62)';
    drawRoundedRectPath(ctx, 0, pillY, pillW, pillH, pillH * 0.5);
    ctx.fill();

    ctx.strokeStyle = isDanger
      ? 'rgba(255, 244, 244, 0.92)'
      : (distPx < 480 ? 'rgba(255, 212, 59, 0.72)' : 'rgba(255, 246, 224, 0.50)');
    ctx.lineWidth = isDanger ? 2.0 : 1.4;
    ctx.stroke();

    // 左侧小三角箭头 ◀
    ctx.fillStyle = isDanger ? '#ffffff' : (distPx < 480 ? '#ffd43b' : '#fff3bf');
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(17, -4.5);
    ctx.lineTo(17, 4.5);
    ctx.closePath();
    ctx.fill();

    // 清晰紧凑的距离文字（如 28m）
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(distM + 'm', 23, 0.5);

    ctx.restore();
  };

  SlopeRenderer.prototype.drawFloatingTexts = function (ctx, texts, cameraX, cameraY) {
    if (!Array.isArray(texts) || texts.length === 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < texts.length; i++) {
      var ft = texts[i];
      var maxL = ft.maxLife || 1.1;
      var t = clamp((ft.life || 0) / maxL, 0, 1);
      var pop = t < 0.18 ? lerp(0.55, 1.16, t / 0.18) : lerp(1.16, 0.96, (t - 0.18) / 0.82);
      var alpha = t > 0.72 ? clamp(1 - (t - 0.72) / 0.28, 0, 1) : 1;
      var sx = ft.screenSpace ? ft.x : (ft.x - cameraX);
      var sy = ft.screenSpace ? ft.y : (ft.y - cameraY);
      var scale = (ft.scale || 1) * pop;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);

      var fontSize = ft.isTrick ? 22 : 17;
      ctx.font = '900 ' + fontSize + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = ft.isTrick ? 5.5 : 4.2;
      ctx.strokeStyle = ft.strokeColor || '#4a2500';
      ctx.strokeText(ft.text, 0, 0);

      ctx.fillStyle = ft.color || '#ffe066';
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  };

  // --------------------------------------------------------------------------
  // 5. 统一渲染入口 render(ctx, state)
  // --------------------------------------------------------------------------
  SlopeRenderer.prototype.render = function (ctx, state) {
    if (!ctx) return;
    state = state || {};

    var w = state.width || state.viewW || (ctx.canvas ? ctx.canvas.width : 960);
    var h = state.height || state.viewH || (ctx.canvas ? ctx.canvas.height : 540);
    var time = typeof state.time === 'number' ? state.time : (this._lastTime + 0.016);
    var dt = clamp(time - this._lastTime, 0.001, 0.05);
    this._lastTime = time;

    var player = state.player || null;
    var terrain = state.terrain || null;
    var entities = state.entities || null;
    var camera = state.camera || {};

    var cameraX = typeof state.cameraX === 'number'
      ? state.cameraX
      : (typeof camera.x === 'number' ? camera.x : (player ? player.x - w * 0.28 : 0));
    var cameraY = typeof state.cameraY === 'number'
      ? state.cameraY
      : (typeof camera.y === 'number' ? camera.y : (player ? player.y - h * 0.62 : 0));

    var shakeX = state.shakeX || camera.shakeX || 0;
    var shakeY = state.shakeY || camera.shakeY || 0;

    var ppm = getPixelsPerMeter();
    var distanceM = typeof state.distanceM === 'number'
      ? state.distanceM
      : (typeof state.distance === 'number'
        ? state.distance
        : (player ? Math.max(0, player.x / ppm) : Math.max(0, cameraX / ppm)));

    var mudslideX = typeof state.mudslideX === 'number'
      ? state.mudslideX
      : (state.mudslide && typeof state.mudslide.x === 'number' ? state.mudslide.x : null);

    var speed = typeof state.speed === 'number'
      ? state.speed
      : (player && typeof player.vx === 'number' ? Math.abs(player.vx) : 320);

    var flame = isPlayerFlame(player, state);
    var tr = getBiomeBlendState(distanceM);
    var pal = buildBlendedPalette(tr);

    // 100% 水平稳定视角（恒返 0）
    var camTilt = this._updateSmoothCameraTilt(dt, player, terrain, state);

    // 1) 屏幕空间：多层森林视差背景 + 细碎落叶与光斑
    this.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed, camTilt);

    // 2) 世界空间（纯粹水平平移，无任何歪屏旋转）：
    //    坡缘缓存树林 -> 分层地表 -> 实体道具 -> 主角与全员叠罗汉 -> 粒子 -> 泥石流巨浪
    ctx.save();
    ctx.translate(-(cameraX - shakeX), -(cameraY - shakeY));

    var marginX = Math.max(220, Math.round(w * 0.16));
    var viewLeft = cameraX - marginX;
    var viewRight = cameraX + w + marginX;

    this.drawSlopeEdgeForest(ctx, terrain, pal, tr, viewLeft, viewRight);
    this.drawTerrain(ctx, w, h, cameraX, cameraY, terrain, pal, tr, time);
    this.drawCliffSections(ctx, entities, terrain, pal, viewLeft, viewRight);
    this.drawWorldEntities(ctx, entities, pal, time, viewLeft, viewRight);
    this.drawPlayerAndStack(ctx, player, terrain, time, state);

    if (entities && entities.particles) {
      this.drawParticles(ctx, entities.particles, viewLeft, viewRight);
    } else if (state.particles) {
      this.drawParticles(ctx, state.particles, viewLeft, viewRight);
    }

    this.drawMudslideWave(ctx, mudslideX, terrain, cameraX, cameraY, w, h, time);

    ctx.restore();

    // 3) 近景前景低矮灌木/树干视差层
    this.drawForegroundForest(ctx, w, h, cameraX, pal, tr, camTilt);

    // 4) 屏幕空间：加速速度线 + 清爽左侧泥石流安全距离标 + 空中特技飘字
    this.drawSpeedLines(ctx, w, h, speed, flame, time);
    this.drawMudslideAlertMarker(ctx, w, h, player, mudslideX, cameraX, time, state);

    if (entities && entities.floatingTexts) {
      this.drawFloatingTexts(ctx, entities.floatingTexts, cameraX, cameraY);
    }
    if (Array.isArray(state.floatingTexts)) {
      this.drawFloatingTexts(ctx, state.floatingTexts, cameraX, cameraY);
    }
    if (Array.isArray(state.trickTexts)) {
      this.drawFloatingTexts(ctx, state.trickTexts, cameraX, cameraY);
    }
  };

  // --------------------------------------------------------------------------
  // 6. 全局导出 window.SlopeRenderer
  // --------------------------------------------------------------------------
  var defaultInstance = new SlopeRenderer();

  global.SlopeRenderer = {
    DEFAULT_BIOMES: DEFAULT_BIOMES,
    MAX_CAM_TILT_RAD: MAX_CAM_TILT_RAD,
    Renderer: SlopeRenderer,
    createRenderer: function (opts) {
      return new SlopeRenderer(opts);
    },
    render: function (ctx, state) {
      return defaultInstance.render(ctx, state);
    },
    drawBackground: function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed, camTilt) {
      return defaultInstance.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed, camTilt);
    },
    drawSlopeEdgeForest: function (ctx, terrain, pal, tr, viewLeft, viewRight) {
      return defaultInstance.drawSlopeEdgeForest(ctx, terrain, pal, tr, viewLeft, viewRight);
    },
    drawForegroundForest: function (ctx, w, h, cameraX, pal, tr, camTilt) {
      return defaultInstance.drawForegroundForest(ctx, w, h, cameraX, pal, tr, camTilt);
    },
    drawCliffSections: function (ctx, entities, terrain, pal, viewLeft, viewRight) {
      return defaultInstance.drawCliffSections(ctx, entities, terrain, pal, viewLeft, viewRight);
    },
    drawTerrain: function (ctx, w, h, cameraX, cameraY, terrain, pal, tr, time) {
      return defaultInstance.drawTerrain(ctx, w, h, cameraX, cameraY, terrain, pal, tr, time);
    },
    drawWorldEntities: function (ctx, entities, pal, time, viewLeft, viewRight) {
      return defaultInstance.drawWorldEntities(ctx, entities, pal, time, viewLeft, viewRight);
    },
    drawPlayerAndStack: function (ctx, player, terrain, time, state) {
      return defaultInstance.drawPlayerAndStack(ctx, player, terrain, time, state);
    },
    drawParticles: function (ctx, particlePool, viewLeft, viewRight) {
      return defaultInstance.drawParticles(ctx, particlePool, viewLeft, viewRight);
    },
    drawMudslideWave: function (ctx, mudslideX, terrain, cameraX, cameraY, w, h, time) {
      return defaultInstance.drawMudslideWave(ctx, mudslideX, terrain, cameraX, cameraY, w, h, time);
    },
    drawSpeedLines: function (ctx, w, h, speed, flame, time) {
      return defaultInstance.drawSpeedLines(ctx, w, h, speed, flame, time);
    },
    drawMudslideAlertMarker: function (ctx, w, h, player, mudslideX, cameraX, time, state) {
      return defaultInstance.drawMudslideAlertMarker(ctx, w, h, player, mudslideX, cameraX, time, state);
    },
    drawFloatingTexts: function (ctx, texts, cameraX, cameraY) {
      return defaultInstance.drawFloatingTexts(ctx, texts, cameraX, cameraY);
    },
    getBiomeBlendState: getBiomeBlendState,
    buildBlendedPalette: buildBlendedPalette
  };
})(typeof window !== 'undefined' ? window : globalThis);
