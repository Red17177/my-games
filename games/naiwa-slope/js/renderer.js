/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 多生态森林渲染器 (js/renderer.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，全程零 shadowBlur
 * - 全局挂载: window.SlopeRenderer
 * - 安全对接:
 *     · window.SlopeConfig（生态配色与像素/米换算，内置安全回退）
 *     · window.SlopeEntities（地形采样、坐骑规范化、实体与粒子数据）
 *     · window.SlopeCharSprites（角色/坐骑精灵，安全判空 + 软粘土占位）
 *     · window.SlopeWorldSprites（木屋/道具/泥石流精灵，安全判空 + 软粘土占位）
 * - 核心渲染管线：
 *     1. 3 层森林视差背景（动态渐变天空 + 远山轮廓 + 随生态切换松林/红枫/古树
 *        剪影 + 斜射光柱 + 细碎落叶/阳光光斑）
 *     2. 卡通分层地表（翠绿/秋金/夕阳草皮顶层 + 波浪草裙 + 泥土剖面纹理 +
 *        确定性路边花草与黄色里程路牌）
 *     3. 森林木屋、道具流、金色奶豆、野生坐骑、主角与叠乘坐骑、粒子池
 *     4. 左侧泥石流巨浪、加速速度线、左侧泥石流距离警戒标、空中特技飘字
 * ============================================================================ */
(function (global) {
  'use strict';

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

  // --------------------------------------------------------------------------
  // 2. 数学、颜色插值与确定性哈希工具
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

  function isPlayerFlame(player, state) {
    if (state && state.flameActive) return true;
    if (global.SlopeEntities && typeof global.SlopeEntities.isFlameActive === 'function') {
      return global.SlopeEntities.isFlameActive(player);
    }
    return !!(player && (player.flameActive || player.isFlame || (player.flameTimer && player.flameTimer > 0)));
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
  // 3. 安全精灵库桥接 + 无黑边软粘土占位绘制器
  // --------------------------------------------------------------------------
  function tryCallWorldSprite(methodNames, args) {
    var ws = global.SlopeWorldSprites;
    if (!ws) return false;
    for (var i = 0; i < methodNames.length; i++) {
      var fn = ws[methodNames[i]];
      if (typeof fn === 'function') {
        try {
          var ret = fn.apply(ws, args);
          if (ret !== false) return true;
        } catch (err) {
          // 外部精灵签名不匹配时无缝回退至软粘土占位绘制
          return false;
        }
      }
    }
    return false;
  }

  function tryCallCharSprite(methodNames, args) {
    var cs = global.SlopeCharSprites;
    if (!cs) return false;
    for (var i = 0; i < methodNames.length; i++) {
      var fn = cs[methodNames[i]];
      if (typeof fn === 'function') {
        try {
          var ret = fn.apply(cs, args);
          if (ret !== false) return true;
        } catch (err) {
          return false;
        }
      }
    }
    return false;
  }

  // --- 3A. 软粘土道具与世界物件兜底绘制 ---
  function drawFallbackRock(ctx, prop, pal) {
    var s = prop.scale || 1;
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

    // 亮面软高光
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-7 * s, -24 * s, 9 * s, 4.5 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 顶部青苔点缀
    ctx.fillStyle = pal.groundTop || '#78c264';
    ctx.beginPath();
    ctx.ellipse(-3 * s, -32 * s, 8 * s, 3.2 * s, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackLog(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.smashed ? prop.rot : (prop.angle || 0));
    if (!prop.smashed) drawSoftShadow(ctx, 0, 3, 40, 7, 0.24);

    var g = ctx.createLinearGradient(0, -28, 0, 2);
    g.addColorStop(0, '#a66b3c');
    g.addColorStop(0.5, '#7d4a26');
    g.addColorStop(1, '#543016');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -38, -26, 76, 26, 12);
    ctx.fill();

    // 树皮高光条
    ctx.fillStyle = 'rgba(255,228,185,0.22)';
    drawRoundedRectPath(ctx, -30, -22, 54, 6, 3);
    ctx.fill();

    // 右侧年轮切面
    ctx.fillStyle = '#f2d39b';
    ctx.beginPath();
    ctx.ellipse(34, -13, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c49052';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(34, -13, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackSnail(ctx, prop, time) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.smashed ? prop.rot : (prop.angle || 0));
    if (!prop.smashed) drawSoftShadow(ctx, 0, 2, 24, 6, 0.22);

    var squish = 1 + Math.sin((prop.phase || time * 5)) * 0.05;
    ctx.scale(squish, 2 - squish);

    // 软身体
    var bodyG = ctx.createLinearGradient(0, -16, 0, 2);
    bodyG.addColorStop(0, '#fff5cc');
    bodyG.addColorStop(1, '#f4d378');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.ellipse(4, -7, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 奶黄螺旋壳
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

    // 呆萌小触角与豆豆眼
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

    // 支撑木架
    ctx.fillStyle = '#c47b1e';
    ctx.fillRect(16, -34, 12, 34);
    ctx.fillRect(-10, -20, 10, 20);

    // 明黄斜坡主体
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

    // 顶面亮黄高光滑道 + 白色起飞箭头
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

    // 内嵌木框与斜撑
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

    ctx.fillStyle = '#fff9db';
    ctx.beginPath();
    ctx.arc(-17, -39, 2.2, 0, Math.PI * 2);
    ctx.arc(17, -39, 2.2, 0, Math.PI * 2);
    ctx.arc(-17, -5, 2.2, 0, Math.PI * 2);
    ctx.arc(17, -5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackCabin(ctx, prop, pal, time) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);

    var w = prop.width || 156;
    var h = prop.height || 114;

    if (prop.smashed) {
      // 撞碎后的木屋废墟基座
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

    // 烟囱与淡淡白烟
    ctx.fillStyle = '#b55426';
    drawRoundedRectPath(ctx, w * 0.18, -h * 1.06, 20, 34, 4);
    ctx.fill();
    var smokeY = ((time * 24 + (prop.phase || 0) * 10) % 28);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.45 - smokeY / 70).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(w * 0.24 + Math.sin(time * 3 + (prop.phase || 0)) * 5, -h * 1.12 - smokeY, 7 + smokeY * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 黄色木屋主体（横向圆木纹理）
    var wallG = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
    wallG.addColorStop(0, '#ffe066');
    wallG.addColorStop(0.5, pal.cabinWall || '#f4c542');
    wallG.addColorStop(1, '#d6901c');
    ctx.fillStyle = wallG;
    drawRoundedRectPath(ctx, -w * 0.44, -h * 0.68, w * 0.88, h * 0.68, 10);
    ctx.fill();

    // 横向木板拼接线
    ctx.strokeStyle = 'rgba(148, 82, 16, 0.24)';
    ctx.lineWidth = 2;
    for (var row = 1; row <= 4; row++) {
      var ly = -h * 0.68 + row * (h * 0.68 / 5);
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, ly);
      ctx.lineTo(w * 0.42, ly);
      ctx.stroke();
    }

    // 拱形木门 + 暖黄窗户
    ctx.fillStyle = '#8c471b';
    drawRoundedRectPath(ctx, -w * 0.30, -h * 0.46, 36, h * 0.46, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(-w * 0.30 + 28, -h * 0.22, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 发光暖窗
    ctx.fillStyle = '#fff3bf';
    drawRoundedRectPath(ctx, w * 0.04, -h * 0.46, 36, 30, 8);
    ctx.fill();
    ctx.strokeStyle = '#a6571e';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.04 + 2, -h * 0.46 + 2, 32, 26);
    ctx.beginPath();
    ctx.moveTo(w * 0.04 + 18, -h * 0.46 + 2);
    ctx.lineTo(w * 0.04 + 18, -h * 0.46 + 28);
    ctx.moveTo(w * 0.04 + 2, -h * 0.46 + 15);
    ctx.lineTo(w * 0.04 + 34, -h * 0.46 + 15);
    ctx.stroke();

    // 彩蛋奶蛙在窗边或门廊探头
    if (prop.hasEasterFrog && !prop.easterFrogReleased) {
      var bob = Math.sin(time * 6 + (prop.phase || 0)) * 3;
      var fx = prop.frogSide === 'porch' ? w * 0.48 : (w * 0.04 + 18);
      var fy = prop.frogSide === 'porch' ? -14 + bob : (-h * 0.30 + bob * 0.6);
      drawFallbackMiniNaiwa(ctx, fx, fy, 0.72, 2, time);
    }

    // 卡通斜屋顶（暖橙棕 + 金黄檐边）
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

    // 屋顶亮黄招牌圆徽章
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(0, -h * 0.76, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c3310';
    ctx.beginPath();
    ctx.arc(-3.5, -h * 0.77, 1.8, 0, Math.PI * 2);
    ctx.arc(3.5, -h * 0.77, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFallbackBean(ctx, bean, time) {
    var pulse = 1 + Math.sin(time * 7 + (bean.phase || 0)) * 0.09;
    ctx.save();
    ctx.translate(bean.x, bean.y);
    ctx.scale(pulse, pulse);

    // 柔和外晕（无 shadowBlur）
    ctx.fillStyle = 'rgba(255, 224, 102, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    // 立体金色奶豆
    var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 12);
    g.addColorStop(0, '#fff9db');
    g.addColorStop(0.45, '#ffd43b');
    g.addColorStop(1, '#e08600');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // 高光小月牙
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-3.5, -3.5, 3.6, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --- 3B. 软粘土角色与坐骑兜底绘制（奶蛙家族圆润梨形无黑边风格） ---
  function drawFallbackMiniNaiwa(ctx, x, y, scale, hatStyle, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale || 1, scale || 1);

    // 梨形奶黄身体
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

    // 鼓鼓腮红
    ctx.fillStyle = 'rgba(255, 135, 135, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-8, -5, 3.8, 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(8, -5, 3.8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 大眼 + 咧嘴笑
    ctx.fillStyle = '#2b2016';
    ctx.beginPath();
    ctx.arc(-5, -12, 2.5, 0, Math.PI * 2);
    ctx.arc(5, -12, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-5.8, -12.8, 0.9, 0, Math.PI * 2);
    ctx.arc(4.2, -12.8, 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#5c3416';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -7, 4.5, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // 彩蛋装饰（荷叶帽 / 墨镜 / 小皇冠）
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
      // 胖乎乎奶黄大鱼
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

      // 奶白肚皮
      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.ellipse(4, -8 + bob * 0.4, 19, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 眼睛与腮红
      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.arc(16, -18 + bob * 0.4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(17, -19 + bob * 0.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,140,140,0.5)';
      ctx.beginPath();
      ctx.ellipse(12, -12 + bob * 0.4, 4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'long_naiwa') {
      // 长条奶蛙（加长软萌奶黄身体 + 四条摆动小短腿）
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

      // 高光脊背
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      drawRoundedRectPath(ctx, -30, -30 + bob * 0.4, 54, 7, 3.5);
      ctx.fill();

      // 头部大眼
      ctx.fillStyle = '#2d2014';
      ctx.beginPath();
      ctx.arc(27, -23 + bob * 0.4, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(28, -24 + bob * 0.4, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,120,120,0.55)';
      ctx.beginPath();
      ctx.ellipse(22, -16 + bob * 0.4, 4.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'yellow_atv') {
      // 奶黄越野车（圆润黄车壳 + 防滚架 + 越野大轮）
      var wheelRot = (time * 14) % (Math.PI * 2);
      var chassisY = -16 + Math.sin(time * 22) * 1.4;

      // 防滚架
      ctx.strokeStyle = '#493c30';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, chassisY - 18);
      ctx.lineTo(-24, chassisY - 40);
      ctx.lineTo(14, chassisY - 40);
      ctx.lineTo(26, chassisY - 18);
      ctx.stroke();

      // 车身
      var jg = ctx.createLinearGradient(0, chassisY - 26, 0, chassisY + 8);
      jg.addColorStop(0, '#ffe066');
      jg.addColorStop(0.55, '#ffc82c');
      jg.addColorStop(1, '#d98816');
      ctx.fillStyle = jg;
      drawRoundedRectPath(ctx, -48, chassisY - 22, 96, 26, 11);
      ctx.fill();

      // 车头灯
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.ellipse(46, chassisY - 12, 4.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 装饰条纹
      ctx.fillStyle = '#5c3c1e';
      drawRoundedRectPath(ctx, -40, chassisY - 10, 74, 5, 2.5);
      ctx.fill();

      // 前后大越野轮胎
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
        ctx.fillStyle = '#5c4b3b';
        ctx.fillRect(-5, -1.5, 10, 3);
        ctx.fillRect(-1.5, -5, 3, 10);
        ctx.restore();
      }
    } else if (type === 'archaeopteryx') {
      // 奶蛙始祖鸟（展翅橙绿羽毛 + 呆萌黄鸟头）
      var flap = Math.sin(time * 13 + (opts.phase || 0)) * 18;
      // 后翼
      ctx.fillStyle = '#3da382';
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.quadraticCurveTo(-24, -36 - flap * 0.7, -38, -16 - flap);
      ctx.quadraticCurveTo(-20, -4, -6, -12);
      ctx.fill();

      // 尾羽
      ctx.fillStyle = '#f49836';
      ctx.beginPath();
      ctx.moveTo(-22, -6);
      ctx.lineTo(-44, -14);
      ctx.lineTo(-40, -2);
      ctx.lineTo(-44, 6);
      ctx.lineTo(-22, 0);
      ctx.closePath();
      ctx.fill();

      // 身体
      var ag = ctx.createRadialGradient(4, -14, 3, 0, -8, 28);
      ag.addColorStop(0, '#fff3b0');
      ag.addColorStop(0.55, '#f6a83b');
      ag.addColorStop(1, '#c9621a');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.ellipse(0, -8, 26, 13, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // 鸟喙与头羽
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.moveTo(22, -14);
      ctx.lineTo(38, -10);
      ctx.lineTo(22, -4);
      ctx.closePath();
      ctx.fill();

      // 眼睛
      ctx.fillStyle = '#221a12';
      ctx.beginPath();
      ctx.arc(17, -13, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(18, -14, 1, 0, Math.PI * 2);
      ctx.fill();

      // 前翼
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

    // 火焰狂飙流光罩（零 shadowBlur）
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

    // 徒步滑雪板（无坐骑且非睡觉态）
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

    // 奶蛙主角身体（经典梨形奶黄软粘土）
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

    // 奶白肚皮高光
    ctx.fillStyle = 'rgba(255, 252, 224, 0.72)';
    ctx.beginPath();
    ctx.ellipse(2, -14, 11, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 飘扬红围巾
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

    // 腮红
    ctx.fillStyle = 'rgba(255, 115, 115, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-6, -27, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(12, -27, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 表情（睡觉 / 摔倒晕眩 / 正常大笑）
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
      // 睡觉鼻涕泡
      var bubble = 4 + Math.sin(time * 3.2) * 2.4;
      ctx.fillStyle = 'rgba(215, 245, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(14, -27, bubble, 0, Math.PI * 2);
      ctx.fill();
    } else if (player.tumbling || player.state === 'tumble') {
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
      // 开心大嘴
      ctx.fillStyle = '#d94848';
      ctx.beginPath();
      ctx.arc(5, -28, 4.8, 0, Math.PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 4. 渲染器主体 (SlopeRenderer)
  // --------------------------------------------------------------------------
  function SlopeRenderer(opts) {
    opts = opts || {};
    this._ambientMotes = [];
    this._motesInit = false;
    this._lastTime = 0;
  }

  SlopeRenderer.prototype._ensureAmbientMotes = function (w, h) {
    if (this._motesInit) return;
    this._motesInit = true;
    this._ambientMotes = [];
    var count = 34;
    for (var i = 0; i < count; i++) {
      this._ambientMotes.push({
        x: hash1(i * 1.7) * w,
        y: hash1(i * 3.1) * h,
        size: 3.5 + hash1(i * 5.3) * 6.5,
        speedX: 28 + hash1(i * 7.9) * 58,
        speedY: 16 + hash1(i * 11.3) * 38,
        phase: hash1(i * 13.7) * Math.PI * 2,
        rotSpeed: (hash1(i * 17.1) - 0.5) * 4.5,
        isSunSpot: i % 3 === 0
      });
    }
  };

  // --- 4.1 3 层森林视差背景 ---
  SlopeRenderer.prototype.drawBackground = function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed) {
    // 1) 动态渐变天空
    var skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(0.55, pal.skyMid);
    skyGrad.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2) 太阳与柔和多层光晕（随生态高度微移）
    var sunX = w * 0.78 - (tr.index * 0.08 + tr.blend * 0.08) * w * 0.5;
    var sunY = h * (0.20 + tr.index * 0.08 + tr.blend * 0.06);
    var sunHalo = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 145);
    sunHalo.addColorStop(0, rgbaStr(pal.sunColor, 0.75));
    sunHalo.addColorStop(0.38, rgbaStr(pal.sunGlow, 0.32));
    sunHalo.addColorStop(1, rgbaStr(pal.sunGlow, 0));
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // 柔云
    ctx.fillStyle = rgbaStr(pal.skyBottom, 0.42);
    for (var c = 0; c < 5; c++) {
      var cw = 110 + hash1(c * 4.2) * 80;
      var cx = ((c * 240 - cameraX * 0.045 - time * 8) % (w + 260) + (w + 260)) % (w + 260) - 130;
      var cy = 54 + hash1(c * 9.1) * 95;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.22, cy + 5, cw * 0.3, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.24, cy + 4, cw * 0.32, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) 视差第 1 层：远山轮廓
    var farYBase = h * 0.62 - clamp(cameraY * 0.02, -40, 40);
    ctx.fillStyle = pal.farMountain;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var mx = -20; mx <= w + 40; mx += 28) {
      var wx1 = mx + cameraX * 0.11;
      var mh = Math.sin(wx1 * 0.0028) * 62 + Math.cos(wx1 * 0.0063) * 28 + Math.sin(wx1 * 0.0011) * 34;
      ctx.lineTo(mx, farYBase - mh);
    }
    ctx.lineTo(w + 40, h);
    ctx.closePath();
    ctx.fill();

    // 远山薄雾带
    var mistG = ctx.createLinearGradient(0, farYBase - 40, 0, farYBase + 90);
    mistG.addColorStop(0, rgbaStr(pal.mistColor, 0));
    mistG.addColorStop(0.55, rgbaStr(pal.mistColor, 0.36));
    mistG.addColorStop(1, rgbaStr(pal.mistColor, 0));
    ctx.fillStyle = mistG;
    ctx.fillRect(0, farYBase - 40, w, 130);

    // 4) 视差第 2 层：中景丘陵 + 生态树木剪影（松林 / 红枫 / 古树）
    var midYBase = h * 0.72 - clamp(cameraY * 0.035, -50, 50);
    ctx.fillStyle = pal.midHill;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var hx = -20; hx <= w + 40; hx += 24) {
      var wx2 = hx + cameraX * 0.25;
      var hh = Math.sin(wx2 * 0.0045 + 1.2) * 40 + Math.cos(wx2 * 0.009) * 16;
      ctx.lineTo(hx, midYBase - hh);
    }
    ctx.lineTo(w + 40, h);
    ctx.closePath();
    ctx.fill();

    this._drawForestSilhouetteLayer(ctx, w, h, cameraX * 0.28, midYBase + 8, 56, 0.78, tr, pal.treeFar, false);

    // 5) 视差第 3 层：近景大树剪影 + 斜射阳光光柱
    var nearYBase = h * 0.80 - clamp(cameraY * 0.05, -55, 55);
    this._drawForestSilhouetteLayer(ctx, w, h, cameraX * 0.52, nearYBase + 16, 92, 1.15, tr, pal.treeNear, true);

    // 斜射阳光光束
    ctx.save();
    for (var b = 0; b < 3; b++) {
      var bx = ((b * 360 - cameraX * 0.18) % (w + 320) + (w + 320)) % (w + 320) - 120;
      var beamG = ctx.createLinearGradient(bx, 0, bx - 140, h * 0.88);
      beamG.addColorStop(0, rgbaStr(pal.sunColor, 0.16));
      beamG.addColorStop(0.7, rgbaStr(pal.sunGlow, 0.07));
      beamG.addColorStop(1, rgbaStr(pal.sunGlow, 0));
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 76, 0);
      ctx.lineTo(bx - 64, h);
      ctx.lineTo(bx - 165, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 6) 细碎落叶与阳光光斑
    this._drawAmbientMotes(ctx, w, h, time, tr, pal, speed);
  };

  SlopeRenderer.prototype._drawForestSilhouetteLayer = function (ctx, w, h, scrollX, baseY, spacing, scaleMul, tr, color, isNear) {
    var startIdx = Math.floor((scrollX - 120) / spacing);
    var endIdx = Math.ceil((scrollX + w + 120) / spacing);
    var biomeIdx = tr.index;
    var nextIdx = tr.nextBiome ? (biomeIdx + 1) : biomeIdx;

    ctx.fillStyle = color;
    for (var idx = startIdx; idx <= endIdx; idx++) {
      var r1 = hash1(idx * 19.3 + (isNear ? 7 : 0));
      var r2 = hash1(idx * 43.7 + (isNear ? 13 : 0));
      var sx = idx * spacing - scrollX + (r1 - 0.5) * spacing * 0.55;
      var hillOffset = Math.sin((idx * spacing) * 0.0045 + 1.2) * (isNear ? 24 : 34);
      var sy = baseY - hillOffset + (r2 - 0.5) * 20;
      var treeH = (56 + r1 * 52) * scaleMul;

      // 生态过渡带按确定性阈值平滑混入下个生态树种
      var styleIdx = (tr.blend > 0 && r2 < tr.blend) ? nextIdx : biomeIdx;

      if (styleIdx === 0) {
        // 晨光松林：三层针叶尖塔松
        var tw = treeH * 0.44;
        ctx.fillRect(sx - tw * 0.11, sy - treeH * 0.24, tw * 0.22, h - sy + treeH * 0.24);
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
        // 秋叶红枫谷：蓬松三团红枫树冠
        var rw = treeH * 0.36;
        ctx.fillRect(sx - rw * 0.14, sy - treeH * 0.46, rw * 0.28, h - sy + treeH * 0.46);
        ctx.beginPath();
        ctx.arc(sx, sy - treeH * 0.72, rw * 0.72, 0, Math.PI * 2);
        ctx.arc(sx - rw * 0.58, sy - treeH * 0.52, rw * 0.56, 0, Math.PI * 2);
        ctx.arc(sx + rw * 0.56, sy - treeH * 0.54, rw * 0.58, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 夕阳古林：粗壮古干 + 宽阔华盖树冠
        var aw = treeH * 0.52;
        ctx.beginPath();
        ctx.moveTo(sx - aw * 0.16, h);
        ctx.lineTo(sx - aw * 0.11, sy - treeH * 0.58);
        ctx.lineTo(sx + aw * 0.11, sy - treeH * 0.58);
        ctx.lineTo(sx + aw * 0.18, h);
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
    this._ensureAmbientMotes(w, h);
    var spdFactor = clamp((speed || 320) / 360, 0.6, 2.2);
    var biomeIdx = tr.index;

    for (var i = 0; i < this._ambientMotes.length; i++) {
      var m = this._ambientMotes[i];
      var px = ((m.x - time * m.speedX * spdFactor) % (w + 40) + (w + 40)) % (w + 40) - 20;
      var py = ((m.y + time * m.speedY) % (h + 40) + (h + 40)) % (h + 40) - 20;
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

  // --- 4.2 卡通分层地表 + 路边花草与黄色路牌 ---
  SlopeRenderer.prototype.drawTerrain = function (ctx, w, h, cameraX, cameraY, terrain, pal, tr, time) {
    var step = 20;
    var startX = Math.floor((cameraX - 40) / step) * step;
    var endX = cameraX + w + 80;
    var pts = [];
    for (var x = startX; x <= endX; x += step) {
      var g = sampleTerrainSafe(terrain, x);
      pts.push({ x: x, y: g.y, angle: g.angle });
    }
    if (pts.length < 2) return;

    var bottomY = cameraY + h + 180;

    // 1) 深层泥土剖面渐变
    var soilGrad = ctx.createLinearGradient(0, cameraY + h * 0.35, 0, bottomY);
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

    // 2) 泥土剖面内层暗纹带 & 嵌入式石砾（随世界坐标固定，不抖动）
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

    var pebbleSpacing = 74;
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
    var tuftStep = 86;
    var tStart = Math.floor(startX / tuftStep);
    var tEnd = Math.ceil(endX / tuftStep);
    for (var ti = tStart; ti <= tEnd; ti++) {
      var tr1 = hash1(ti * 17.3);
      if (tr1 < 0.25) continue;
      var tx = ti * tuftStep + (tr1 - 0.5) * 48;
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

      // 野花或小蘑菇点缀
      if (tr1 > 0.72) {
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

    // 木桩
    ctx.fillStyle = '#8c5322';
    drawRoundedRectPath(ctx, -4.5, -62, 9, 64, 3);
    ctx.fill();

    // 黄色箭头路牌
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

  // --- 4.3 实体流渲染（木屋、道具、奶豆、野生坐骑、彩蛋奶蛙、弹出坐骑） ---
  SlopeRenderer.prototype.drawWorldEntities = function (ctx, entities, pal, time, viewLeft, viewRight) {
    if (!entities) return;

    var props = entities.props || [];
    var beans = entities.beans || [];
    var mounts = entities.mounts || [];
    var easterFrogs = entities.easterFrogs || [];
    var ejected = entities.ejectedMounts || [];

    // 1) 森林木屋先画（作为背景中层建筑）
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (p.type !== 'cabin') continue;
      if (p.x < viewLeft - 220 || p.x > viewRight + 220) continue;
      if (!tryCallWorldSprite(['drawCabin', 'drawProp'], [ctx, p, time, pal])) {
        drawFallbackCabin(ctx, p, pal, time);
      }
    }

    // 2) 其余道具（跳台、木箱、石头、倒木、奶蜗牛）
    for (var j = 0; j < props.length; j++) {
      var prop = props[j];
      if (prop.type === 'cabin') continue;
      if (prop.x < viewLeft - 140 || prop.x > viewRight + 140) continue;

      var worldMethods = [];
      if (prop.type === 'rock') worldMethods = ['drawRock', 'drawProp'];
      else if (prop.type === 'log') worldMethods = ['drawLog', 'drawProp'];
      else if (prop.type === 'snail') worldMethods = ['drawSnail', 'drawProp'];
      else if (prop.type === 'ramp') worldMethods = ['drawRamp', 'drawProp'];
      else if (prop.type === 'crate') worldMethods = ['drawCrate', 'drawProp'];

      if (tryCallWorldSprite(worldMethods, [ctx, prop, time, pal])) continue;

      if (prop.type === 'rock') drawFallbackRock(ctx, prop, pal);
      else if (prop.type === 'log') drawFallbackLog(ctx, prop);
      else if (prop.type === 'snail') drawFallbackSnail(ctx, prop, time);
      else if (prop.type === 'ramp') drawFallbackRamp(ctx, prop);
      else if (prop.type === 'crate') drawFallbackCrate(ctx, prop);
    }

    // 3) 抛物线金色奶豆
    for (var b = 0; b < beans.length; b++) {
      var bean = beans[b];
      if (bean.collected || bean.x < viewLeft - 40 || bean.x > viewRight + 40) continue;
      if (!tryCallWorldSprite(['drawBean', 'drawGoldBean', 'drawCoin'], [ctx, bean.x, bean.y, time, bean])) {
        drawFallbackBean(ctx, bean, time);
      }
    }

    // 4) 野生坐骑（奶鱼、长条奶蛙、奶黄越野车、高空始祖鸟）
    for (var m = 0; m < mounts.length; m++) {
      var mt = mounts[m];
      if (mt.collected || mt.x < viewLeft - 140 || mt.x > viewRight + 140) continue;
      ctx.save();
      ctx.translate(mt.x, mt.y);
      ctx.rotate(mt.angle || 0);
      if (mt.type !== 'archaeopteryx') {
        drawSoftShadow(ctx, 0, 3, (mt.width || 60) * 0.44, 7, 0.24);
      }
      if (!tryCallCharSprite(['drawMount', 'drawWildMount'], [ctx, mt.type, 0, 0, { time: time, phase: mt.phase, mode: mt.mode, wild: true }])) {
        drawFallbackMountShape(ctx, mt.type, time, { phase: mt.phase });
      }
      ctx.restore();
    }

    // 5) 彩蛋奶蛙（从木屋蹦出欢呼）
    for (var f = 0; f < easterFrogs.length; f++) {
      var ef = easterFrogs[f];
      if (ef.x < viewLeft - 80 || ef.x > viewRight + 80) continue;
      if (!tryCallCharSprite(['drawEasterFrog', 'drawNaiwa'], [ctx, ef.x, ef.y, { time: time, scale: 0.78, hatStyle: ef.hatStyle }])) {
        drawFallbackMiniNaiwa(ctx, ef.x, ef.y, 0.82, ef.hatStyle, time);
      }
    }

    // 6) 被撞弹飞的护驾坐骑
    for (var e = 0; e < ejected.length; e++) {
      var ej = ejected[e];
      var alpha = clamp(1 - ej.life / ej.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ej.x, ej.y);
      ctx.rotate(ej.rot || 0);
      if (!tryCallCharSprite(['drawMount'], [ctx, ej.type, 0, 0, { time: time, phase: ej.phase, ejected: true }])) {
        drawFallbackMountShape(ctx, ej.type, time, { phase: ej.phase, scale: 0.88 });
      }
      ctx.restore();
    }
  };

  // --- 4.4 主角与叠乘坐骑组合渲染 ---
  SlopeRenderer.prototype.drawPlayerAndStack = function (ctx, player, terrain, time, state) {
    if (!player) return;

    var mountId = normalizeMountId(player.mount);
    var passengers = Array.isArray(player.passengers) ? player.passengers : [];
    var flame = isPlayerFlame(player, state);

    // 无敌闪烁提示
    var blinkAlpha = 1;
    if (player.invulnTimer > 0) {
      blinkAlpha = (Math.floor(time * 18) % 2 === 0) ? 0.58 : 1;
    }

    // 1) 地面投影（随离地高度缩放变淡）
    var ground = sampleTerrainSafe(terrain, player.x);
    var altitude = Math.max(0, ground.y - player.y);
    var shadowScale = clamp(1 - altitude / 280, 0.28, 1);
    var shadowRx = (mountId === 'yellow_atv' ? 50 : (mountId === 'long_naiwa' ? 40 : 24)) * shadowScale;
    drawSoftShadow(ctx, player.x, ground.y + 2, shadowRx, 7.5 * shadowScale, 0.28 * shadowScale);

    // 2) 尝试整套叠乘由外部 SlopeCharSprites.drawRiderStack 接管
    ctx.save();
    ctx.globalAlpha = blinkAlpha;
    ctx.translate(player.x, player.y);
    var rot = typeof player.rotation === 'number'
      ? player.rotation
      : (typeof player.angle === 'number' ? player.angle : ground.angle);
    ctx.rotate(rot);

    // 火焰狂飙外围炽热光晕
    if (flame) {
      var haloR = mountId === 'yellow_atv' ? 74 : 56;
      var hg = ctx.createRadialGradient(-8, -28, 10, -4, -26, haloR);
      hg.addColorStop(0, 'rgba(255, 240, 160, 0.55)');
      hg.addColorStop(0.55, 'rgba(255, 120, 28, 0.30)');
      hg.addColorStop(1, 'rgba(255, 64, 16, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(-4, -26, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tryCallCharSprite(['drawRiderStack'], [ctx, player, { mount: mountId, passengers: passengers, flame: flame, time: time }])) {
      ctx.restore();
      return;
    }

    // 3) 分层绘制：主坐骑 -> 乘客槽位 -> 主角奶蛙
    var riderOffsetX = 0;
    var riderOffsetY = 0;
    var passengerSlots = [];

    if (mountId === 'milk_fish') {
      riderOffsetX = -2;
      riderOffsetY = -24;
    } else if (mountId === 'long_naiwa') {
      riderOffsetX = 14;
      riderOffsetY = -28;
      // 长条奶蛙后背 1 个乘客位
      passengerSlots = [{ x: -22, y: -26, scale: 0.66 }];
    } else if (mountId === 'yellow_atv') {
      riderOffsetX = 12;
      riderOffsetY = -32;
      // 奶黄越野车最多 2 个乘客位（中后座 + 尾箱）
      passengerSlots = [
        { x: -12, y: -32, scale: 0.66 },
        { x: -34, y: -30, scale: 0.62 }
      ];
    } else if (mountId === 'archaeopteryx') {
      riderOffsetX = 2;
      riderOffsetY = -16;
    }

    // (a) 主坐骑
    if (mountId) {
      if (!tryCallCharSprite(['drawMount'], [ctx, mountId, 0, 0, { time: time, flame: flame, ridden: true }])) {
        drawFallbackMountShape(ctx, mountId, time, { flame: flame });
      }
    }

    // (b) 叠乘乘客（坐于长条奶蛙背上或越野车后座）
    for (var p = 0; p < passengers.length && p < passengerSlots.length; p++) {
      var pType = normalizeMountId(passengers[p]);
      var slot = passengerSlots[p];
      if (!pType) continue;
      ctx.save();
      ctx.translate(slot.x, slot.y);
      if (!tryCallCharSprite(['drawPassenger', 'drawMount'], [ctx, pType, 0, 0, { time: time, scale: slot.scale, passenger: true }])) {
        drawFallbackMountShape(ctx, pType, time, { scale: slot.scale, phase: p * 1.9 });
      }
      ctx.restore();
    }

    // (c) 主角奶蛙
    ctx.save();
    ctx.translate(riderOffsetX, riderOffsetY);
    if (!tryCallCharSprite(['drawPlayer', 'drawNaiwa'], [ctx, 0, 0, {
      time: time,
      mount: mountId,
      flame: flame,
      sleeping: !!player.sleeping,
      tumbling: !!(player.tumbling || player.state === 'tumble'),
      airborne: !(player.grounded || player.onGround)
    }])) {
      drawFallbackPlayer(ctx, player, time, flame);
    }
    ctx.restore();

    // (d) 睡觉呼呼 Zzz 气泡（开局木屋待机画面）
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

  // --- 4.5 粒子池渲染（零 shadowBlur） ---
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
        // 四角金币闪星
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
        // 炽热尾焰外圈 + 亮芯
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.1, size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color2 || '#fff9db';
        ctx.beginPath();
        ctx.arc(size * 0.15, 0, size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wood') {
        // 木屋/木箱黄木片
        ctx.fillStyle = p.color;
        ctx.fillRect(-size * 0.7, -size * 0.26, size * 1.4, size * 0.52);
        ctx.fillStyle = p.color2 || '#fff3bf';
        ctx.fillRect(-size * 0.55, -size * 0.22, size * 1.1, size * 0.14);
      } else if (p.kind === 'rock') {
        // 碎石多边形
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
        // 泥点水滴
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 草屑细长叶片
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.75, size * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  };

  // --- 4.6 左侧泥石流巨浪 ---
  SlopeRenderer.prototype.drawMudslideWave = function (ctx, mudslideX, terrain, cameraX, cameraY, w, h, time) {
    if (typeof mudslideX !== 'number' || !isFinite(mudslideX)) return;
    if (mudslideX < cameraX - 240) return;

    if (tryCallWorldSprite(['drawMudslide', 'drawMudslideWave'], [ctx, mudslideX, terrain, cameraX, cameraY, w, h, time])) {
      return;
    }

    var frontG = sampleTerrainSafe(terrain, mudslideX);
    var leftEdge = cameraX - 180;
    var bottomY = cameraY + h + 180;
    var crestY = frontG.y - 168;

    ctx.save();

    // 1) 后排翻滚巨浪剪影（更深褐）
    var backG = ctx.createLinearGradient(leftEdge, crestY - 60, mudslideX + 60, bottomY);
    backG.addColorStop(0, '#3a1f10');
    backG.addColorStop(0.6, '#59331b');
    backG.addColorStop(1, '#2b160a');
    ctx.fillStyle = backG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, cameraY - 80);
    ctx.lineTo(mudslideX - 36, cameraY - 80);
    for (var sy = cameraY - 40; sy <= frontG.y + 40; sy += 26) {
      var wave = Math.sin(sy * 0.045 - time * 8) * 18;
      ctx.lineTo(mudslideX + 24 + wave, sy);
    }
    ctx.lineTo(mudslideX + 44, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2) 主体泥浆卷浪（带弧形浪峰）
    var mainG = ctx.createLinearGradient(mudslideX - 220, crestY, mudslideX + 65, frontG.y + 50);
    mainG.addColorStop(0, '#4f2c16');
    mainG.addColorStop(0.5, '#784626');
    mainG.addColorStop(0.88, '#965c34');
    mainG.addColorStop(1, '#b87c4b');
    ctx.fillStyle = mainG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, cameraY - 60);
    ctx.lineTo(mudslideX - 18, crestY - 12);
    ctx.quadraticCurveTo(mudslideX + 76, crestY + 18 + Math.sin(time * 9) * 10, mudslideX + 38, crestY + 76);
    ctx.quadraticCurveTo(mudslideX + 92, frontG.y - 34, mudslideX + 54, frontG.y + 20);
    ctx.lineTo(mudslideX + 32, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    // 3) 翻卷泥浆泡沫团与挟带滚石
    for (var i = 0; i < 9; i++) {
      var t = i / 8;
      var py = lerp(crestY - 20, frontG.y + 18, t);
      var px = mudslideX + 24 + Math.sin(time * 10 + i * 1.4) * 24 + Math.sin(t * Math.PI) * 28;
      var r = 16 + (i % 3) * 8 + Math.sin(time * 12 + i) * 3;
      ctx.fillStyle = i % 2 === 0 ? '#a87043' : '#63391e';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      // 泡沫高光
      ctx.fillStyle = 'rgba(247, 224, 186, 0.34)';
      ctx.beginPath();
      ctx.arc(px + r * 0.25, py - r * 0.25, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4) 浪头中翻滚的碎木与石头剪影
    for (var k = 0; k < 4; k++) {
      var rx = mudslideX - 12 + Math.cos(time * 7 + k * 2.1) * 32;
      var ry = frontG.y - 30 - k * 34 + Math.sin(time * 8 + k) * 10;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(time * 6 + k);
      ctx.fillStyle = k % 2 === 0 ? '#575d63' : '#d6972b';
      if (k % 2 === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-14, -4, 28, 8);
      }
      ctx.restore();
    }

    ctx.restore();
  };

  // --- 4.7 屏幕空间特效：加速速度线 + 左侧泥石流距离警戒标 + 空中特技飘字 ---
  SlopeRenderer.prototype.drawSpeedLines = function (ctx, w, h, speed, flame, time) {
    var intensity = clamp((speed - 440) / 480, 0, 1);
    if (flame) intensity = Math.max(intensity, 0.85);
    if (intensity <= 0.04) return;

    ctx.save();
    // 火焰狂飙暖金边缘氛围光
    if (flame) {
      var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.32, w * 0.5, h * 0.5, w * 0.72);
      vg.addColorStop(0, 'rgba(255, 160, 40, 0)');
      vg.addColorStop(1, 'rgba(255, 102, 24, 0.26)');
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
    var cfgMud = (global.SlopeConfig && global.SlopeConfig.MUDSLIDE) || {};
    var warningPx = cfgMud.warningDistPx || 740;
    var dangerPx = cfgMud.dangerDistPx || 290;
    var ppm = getPixelsPerMeter();
    var distM = Math.max(0, Math.round(distPx / ppm));

    // 当泥石流处于警戒范围内或已逼近左边界时在画布左侧渲染警戒标
    if (distPx > warningPx * 1.35) return;

    var urgency = clamp(1 - (distPx - dangerPx * 0.4) / (warningPx * 1.1), 0, 1);
    var isDanger = distPx <= dangerPx;
    var pulse = 1 + Math.sin(time * (isDanger ? 14 : 7)) * (isDanger ? 0.10 : 0.04);

    // 危急红边闪烁提示
    if (isDanger) {
      var redAlpha = 0.10 + 0.12 * (0.5 + 0.5 * Math.sin(time * 12));
      var rg = ctx.createLinearGradient(0, 0, w * 0.22, 0);
      rg.addColorStop(0, 'rgba(230, 57, 70, ' + redAlpha.toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(230, 57, 70, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w * 0.22, h);
    }

    var bx = 26;
    var by = clamp(h * 0.52, 130, h - 110);

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(pulse, pulse);

    // 警示胶囊底板
    var bgColor = isDanger ? '#e63946' : (urgency > 0.45 ? '#f77f00' : '#f4b829');
    var borderColor = '#fff9db';
    ctx.fillStyle = bgColor;
    drawRoundedRectPath(ctx, -10, -24, 86, 48, 16);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 左侧指向箭头
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();

    // 感叹号三角图标
    ctx.fillStyle = '#fff9db';
    ctx.beginPath();
    ctx.moveTo(10, -13);
    ctx.lineTo(22, 9);
    ctx.lineTo(-2, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = bgColor;
    ctx.fillRect(8.5, -6, 3, 8);
    ctx.fillRect(8.5, 4, 3, 3);

    // 距离米数文本
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(distM + 'm', 28, -4);

    ctx.font = 'bold 10px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = 'rgba(255,249,219,0.92)';
    ctx.fillText(isDanger ? '极危!' : '泥石流', 28, 11);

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

    // 1) 屏幕空间：3 层森林视差背景 + 细碎落叶与光斑
    this.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed);

    // 2) 世界空间：地表 -> 木屋与道具 -> 主角与叠乘坐骑 -> 粒子 -> 泥石流巨浪
    ctx.save();
    ctx.translate(-(cameraX - shakeX), -(cameraY - shakeY));

    var viewLeft = cameraX - 80;
    var viewRight = cameraX + w + 80;

    this.drawTerrain(ctx, w, h, cameraX, cameraY, terrain, pal, tr, time);
    this.drawWorldEntities(ctx, entities, pal, time, viewLeft, viewRight);
    this.drawPlayerAndStack(ctx, player, terrain, time, state);

    if (entities && entities.particles) {
      this.drawParticles(ctx, entities.particles, viewLeft, viewRight);
    } else if (state.particles) {
      this.drawParticles(ctx, state.particles, viewLeft, viewRight);
    }

    this.drawMudslideWave(ctx, mudslideX, terrain, cameraX, cameraY, w, h, time);

    ctx.restore();

    // 3) 屏幕空间：加速速度线 + 左侧泥石流距离警戒标 + 空中特技飘字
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
    Renderer: SlopeRenderer,
    createRenderer: function (opts) {
      return new SlopeRenderer(opts);
    },
    render: function (ctx, state) {
      return defaultInstance.render(ctx, state);
    },
    drawBackground: function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed) {
      return defaultInstance.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed);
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
