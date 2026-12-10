/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — Pony-Wings 级高空缩放镜头渲染器 (js/renderer.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，全程零阴影模糊开销
 * - 全局导出: window.NSRenderer（并兼容挂载 window.SlopeRenderer）
 * - 优先兼容调用:
 *     · window.SlopeCharSprites（粘土主角/4 坐骑/彩蛋生物，内置高质量兜底）
 *     · window.SlopeWorldSprites（偏黄木屋/道具/泥石流/林木，内置高质量兜底）
 *     · window.NSConfig / window.SlopeConfig（生态配色与像素/米换算）
 * - 核心渲染能力:
 *     1. Pony-Wings 级动态高度缩放镜头：画面 100% 水平不歪转，贴地 0.95~1.02（窄竖屏按宽比微缩），
 *        腾空平滑拉远最低至 0.46，镜头 Y 向玩家与地面加权中点下移，400px 高空翻滚仍清晰看见脚下坡面角度
 *     2. 清爽多层森林山坡：晴朗渐变天空 + 2 层雾蒙蒙远景山峦视差 + 离屏 1.5x 林木缓存 +
 *        沿 terrain.sampleRange 平滑二次曲线坡面（零锯齿、厚实绿草暖土与速度肌理）
 *     3. 清晰实体与叠罗汉骑乘：完好/撞穿黄木屋、亮金奶珠、木跳台、警示牌、可碎小石/巨石、
 *        4 粘土坐骑及越野车全员叠罗汉（长条奶蛙+奶鱼+主角+顶置始祖鸟）
 *     4. 左侧翻滚泥石流巨墙 + 视野外/逼近醒目距离预警胶囊（泥石流 XXm）
 *     5. 丰富粒子渲染 + 偏离主角绝不遮挡的清爽连击/空翻飘字
 * ============================================================================ */
(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var MAX_CAM_TILT_RAD = 0; // 画面始终 100% 水平不歪转
  var CAM_MIN_ZOOM = 0.46;  // 高空极限缩放下限（Pony-Wings 级俯瞰视野）
  var CAM_MAX_ZOOM = 1.02;  // 贴地近景缩放上限
  var TREE_CACHE_RES = 1.5; // 离屏树林精灵缓存倍率

  // --------------------------------------------------------------------------
  // 1. 默认 3 生态森林配色表（自动兼容 NSConfig / SlopeConfig）
  // --------------------------------------------------------------------------
  var DEFAULT_BIOMES = [
    {
      id: 'morning_pine',
      name: '晨光松林',
      startM: 0,
      endM: 1500,
      palette: {
        skyTop: '#5ec0e8',
        skyMid: '#b5eadc',
        skyBottom: '#fff5d1',
        sunColor: '#fff8bf',
        sunGlow: '#ffe899',
        mistColor: '#e9f9ee',
        farMountain: '#6c9fa0',
        midHill: '#468867',
        treeFar: '#2c6c4a',
        treeNear: '#1e5237',
        groundTop: '#76c75d',
        groundEdge: '#549f47',
        groundSoil: '#755032',
        groundDeep: '#4b311d',
        rockLight: '#9faea8',
        rockDark: '#586662',
        cabinWall: '#f5c742',
        cabinRoof: '#c26129',
        particleColor: '#dcfaaf'
      }
    },
    {
      id: 'autumn_maple',
      name: '秋叶红枫谷',
      startM: 1500,
      endM: 3500,
      palette: {
        skyTop: '#5c97c4',
        skyMid: '#f2c78c',
        skyBottom: '#ffe8bd',
        sunColor: '#ffe394',
        sunGlow: '#ffc96b',
        mistColor: '#ffe2b6',
        farMountain: '#9b7975',
        midHill: '#b96a3f',
        treeFar: '#c84f2e',
        treeNear: '#8f2e1f',
        groundTop: '#e49c44',
        groundEdge: '#c17028',
        groundSoil: '#774325',
        groundDeep: '#4c2715',
        rockLight: '#a88e7e',
        rockDark: '#644e43',
        cabinWall: '#f2bc3f',
        cabinRoof: '#943420',
        particleColor: '#ff8140'
      }
    },
    {
      id: 'sunset_ancient',
      name: '夕阳古林',
      startM: 3500,
      endM: Infinity,
      palette: {
        skyTop: '#3e2f68',
        skyMid: '#c65860',
        skyBottom: '#ffb15a',
        sunColor: '#ffd270',
        sunGlow: '#ff904d',
        mistColor: '#ffac70',
        farMountain: '#5a3c61',
        midHill: '#6f3a4d',
        treeFar: '#3f2c44',
        treeNear: '#271c30',
        groundTop: '#9e7048',
        groundEdge: '#744b34',
        groundSoil: '#4c2d26',
        groundDeep: '#2c1819',
        rockLight: '#7d6a7a',
        rockDark: '#443747',
        cabinWall: '#e8aa34',
        cabinRoof: '#702c2c',
        particleColor: '#ffdc7a'
      }
    }
  ];

  // 离屏树林/灌木逻辑尺寸与触地锚点
  var TREE_CACHE_SPECS = {
    pine:    { logW: 116, logH: 164, anchorX: 58, anchorY: 148 },
    maple:   { logW: 128, logH: 152, anchorX: 64, anchorY: 136 },
    ancient: { logW: 176, logH: 186, anchorX: 88, anchorY: 164 },
    bush:    { logW: 68,  logH: 50,  anchorX: 34, anchorY: 38 }
  };

  // --------------------------------------------------------------------------
  // 2. 数学、颜色混合、配置与地形兼容适配器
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

  function hexToRgb(colorStr) {
    if (!colorStr || typeof colorStr !== 'string') return [120, 180, 120];
    var s = colorStr.trim();
    if (s.indexOf('rgb') === 0) {
      var m = s.match(/[\d.]+/g);
      if (m && m.length >= 3) {
        return [parseInt(m[0], 10) || 0, parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0];
      }
      return [120, 180, 120];
    }
    var c = s.charAt(0) === '#' ? s.slice(1) : s;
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
    return 'rgb(' +
      Math.round(lerp(a[0], b[0], t)) + ',' +
      Math.round(lerp(a[1], b[1], t)) + ',' +
      Math.round(lerp(a[2], b[2], t)) + ')';
  }

  function rgbaStr(hex, alpha) {
    var rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function getConfig() {
    return global.NSConfig || global.SlopeConfig || null;
  }

  function getPixelsPerMeter() {
    var cfg = getConfig();
    if (cfg) {
      if (cfg.CANVAS && typeof cfg.CANVAS.pixelsPerMeter === 'number' && cfg.CANVAS.pixelsPerMeter > 0) {
        return cfg.CANVAS.pixelsPerMeter;
      }
      if (typeof cfg.PIXELS_PER_METER === 'number' && cfg.PIXELS_PER_METER > 0) {
        return cfg.PIXELS_PER_METER;
      }
    }
    return 18;
  }

  function getTerrainHeight(terrain, x) {
    if (terrain) {
      if (typeof terrain.getHeight === 'function') {
        var hy = terrain.getHeight(x);
        if (typeof hy === 'number' && isFinite(hy)) return hy;
      }
      if (typeof terrain.getGroundY === 'function') {
        var gy = terrain.getGroundY(x);
        if (typeof gy === 'number' && isFinite(gy)) return gy;
      }
      if (typeof terrain.sample === 'function') {
        var sp = terrain.sample(x);
        if (sp && typeof sp.y === 'number' && isFinite(sp.y)) return sp.y;
      }
    }
    return 340 + (x - 280) * 0.28 + Math.sin(x * 0.0045) * 34;
  }

  function sampleTerrainSafe(terrain, x) {
    if (terrain && typeof terrain.sample === 'function') {
      var res = terrain.sample(x);
      if (res && typeof res.y === 'number' && isFinite(res.y)) {
        var ang = typeof res.angle === 'number' && isFinite(res.angle)
          ? res.angle
          : (typeof res.slope === 'number' ? Math.atan(res.slope) : 0);
        return {
          y: res.y,
          slope: typeof res.slope === 'number' ? res.slope : Math.tan(ang),
          angle: ang
        };
      }
    }
    var y = getTerrainHeight(terrain, x);
    var y2 = getTerrainHeight(terrain, x + 8);
    var sl = (y2 - y) / 8;
    return { y: y, slope: sl, angle: Math.atan(sl) };
  }

  /**
   * 优先沿 terrain.sampleRange(startX, endX, step) 批量采样地形点，兼容多种返回格式
   */
  function sampleTerrainRangeSafe(terrain, startX, endX, step) {
    var pts = [];
    var sStep = Math.max(12, step || 24);
    if (terrain && typeof terrain.sampleRange === 'function') {
      var raw = terrain.sampleRange(startX, endX, sStep);
      if (Array.isArray(raw) && raw.length >= 2) {
        for (var i = 0; i < raw.length; i++) {
          var item = raw[i];
          if (item && typeof item.x === 'number' && typeof item.y === 'number') {
            pts.push({
              x: item.x,
              y: item.y,
              angle: typeof item.angle === 'number' ? item.angle : 0
            });
          } else if (Array.isArray(item) && item.length >= 2) {
            pts.push({ x: item[0], y: item[1], angle: item[2] || 0 });
          }
        }
        if (pts.length >= 2) return pts;
      }
    }
    for (var x = startX; x <= endX; x += sStep) {
      var g = sampleTerrainSafe(terrain, x);
      pts.push({ x: x, y: g.y, angle: g.angle });
    }
    return pts;
  }

  function normalizeMountId(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') {
      raw = raw.type || raw.id || raw.kind || null;
    }
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.toLowerCase();
    if (s === 'none') return null;
    if (s === 'milk_fish' || s === 'fish' || s === 'milkfish' || s === 'naifish') return 'milk_fish';
    if (s === 'long_naiwa' || s === 'long' || s === 'longnaiwa' || s === 'longfrog' || s === 'long_frog') return 'long_naiwa';
    if (s === 'archaeopteryx' || s === 'bird' || s === 'arch' || s === 'dino_bird') return 'archaeopteryx';
    if (s === 'yellow_atv' || s === 'atv' || s === 'jeep' || s === 'offroad' || s === 'car') return 'yellow_atv';
    return s;
  }

  function getBaseLiftY(mountId, isProne) {
    if (!mountId) return -22;
    if (mountId === 'milk_fish') return -19;
    if (mountId === 'long_naiwa') return isProne ? -16 : -24;
    if (mountId === 'archaeopteryx') return -16;
    if (mountId === 'yellow_atv') return -26;
    return -22;
  }

  function isPlayerFlame(player, state) {
    if (state && (state.flameActive || state.isFlame)) return true;
    if (!player) return false;
    return Boolean(
      player.flameActive ||
      player.isFlame ||
      (player.flameTier && player.flameTier > 0) ||
      (player.flameTimer && player.flameTimer > 0) ||
      (player.boostTimer && player.boostTimer > 0.35 && (player.combo || player.multiplier || 1) >= 4)
    );
  }

  function getBiomeBlendState(distanceM) {
    var cfg = getConfig();
    if (cfg && typeof cfg.getBiomeTransition === 'function') {
      var tr = cfg.getBiomeTransition(distanceM, 200);
      if (tr && tr.biome && tr.biome.palette) return tr;
    }
    var biomes = (cfg && Array.isArray(cfg.BIOMES) && cfg.BIOMES.length > 0) ? cfg.BIOMES : DEFAULT_BIOMES;
    var d = Math.max(0, Number(distanceM) || 0);
    var idx = 0;
    for (var i = biomes.length - 1; i >= 0; i--) {
      if (d >= (biomes[i].startM || 0)) {
        idx = i;
        break;
      }
    }
    var current = biomes[idx] || DEFAULT_BIOMES[0];
    var next = biomes[idx + 1] || null;
    var blend = 0;
    if (next && isFinite(current.endM) && current.endM > (current.startM || 0)) {
      var remain = current.endM - d;
      if (remain < 200) {
        blend = clamp(1 - remain / 200, 0, 1);
      }
    }
    return { index: idx, biome: current, nextBiome: next, blend: blend };
  }

  function buildBlendedPalette(tr) {
    var base = DEFAULT_BIOMES[0].palette;
    var pA = (tr && tr.biome && tr.biome.palette) ? tr.biome.palette : base;
    var pB = (tr && tr.nextBiome && tr.nextBiome.palette) ? tr.nextBiome.palette : null;
    var b = (tr && typeof tr.blend === 'number') ? tr.blend : 0;
    var out = {};
    for (var k in base) {
      if (!Object.prototype.hasOwnProperty.call(base, k)) continue;
      var va = pA[k] || base[k];
      var vb = pB ? (pB[k] || va) : null;
      out[k] = (vb && b > 0.001) ? lerpColor(va, vb, b) : va;
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // 3. 通用绘图原语（平滑曲线、圆角路径、软投影，零阴影模糊滤镜）
  // --------------------------------------------------------------------------
  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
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
    if (rx <= 1 || ry <= 1 || alpha <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, 'rgba(22, 42, 18, ' + clamp(alpha, 0, 0.55).toFixed(3) + ')');
    g.addColorStop(0.62, 'rgba(22, 42, 18, ' + clamp(alpha * 0.42, 0, 0.35).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(22, 42, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 二次贝塞尔中点平滑连线：彻底消除地形斜坡折线锯齿
   */
  function traceSmoothPoints(ctx, pts, offsetY, waveAmp, waveFreq, moveToFirst) {
    var n = pts.length;
    if (n < 2) return;
    var y0 = pts[0].y + offsetY + (waveAmp ? Math.sin(pts[0].x * waveFreq) * waveAmp : 0);
    if (moveToFirst) ctx.moveTo(pts[0].x, y0);
    else ctx.lineTo(pts[0].x, y0);

    for (var i = 1; i < n - 1; i++) {
      var xi = pts[i].x;
      var yi = pts[i].y + offsetY + (waveAmp ? Math.sin(xi * waveFreq) * waveAmp : 0);
      var xn = pts[i + 1].x;
      var yn = pts[i + 1].y + offsetY + (waveAmp ? Math.sin(xn * waveFreq) * waveAmp : 0);
      ctx.quadraticCurveTo(xi, yi, (xi + xn) * 0.5, (yi + yn) * 0.5);
    }
    var xl = pts[n - 1].x;
    var yl = pts[n - 1].y + offsetY + (waveAmp ? Math.sin(xl * waveFreq) * waveAmp : 0);
    ctx.lineTo(xl, yl);
  }

  function traceSmoothPointsReverse(ctx, pts, offsetY, waveAmp, waveFreq) {
    var n = pts.length;
    if (n < 2) return;
    var xl = pts[n - 1].x;
    var yl = pts[n - 1].y + offsetY + (waveAmp ? Math.sin(xl * waveFreq) * waveAmp : 0);
    ctx.lineTo(xl, yl);
    for (var i = n - 2; i >= 1; i--) {
      var xi = pts[i].x;
      var yi = pts[i].y + offsetY + (waveAmp ? Math.sin(xi * waveFreq) * waveAmp : 0);
      var xp = pts[i - 1].x;
      var yp = pts[i - 1].y + offsetY + (waveAmp ? Math.sin(xp * waveFreq) * waveAmp : 0);
      ctx.quadraticCurveTo(xi, yi, (xi + xp) * 0.5, (yi + yp) * 0.5);
    }
    var x0 = pts[0].x;
    var y0 = pts[0].y + offsetY + (waveAmp ? Math.sin(x0 * waveFreq) * waveAmp : 0);
    ctx.lineTo(x0, y0);
  }

  // --------------------------------------------------------------------------
  // 4. 高品质无黑边软粘土兜底绘制库（当精灵库缺失或自定义实体时零报错兜底）
  // --------------------------------------------------------------------------
  function drawFallbackTree(ctx, style, x, y, scale, pal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale || 1, scale || 1);

    if (style === 'bush') {
      var cMid = (pal && pal.treeFar) || '#357a4f';
      var cHi = (pal && pal.groundTop) || '#76c75d';
      ctx.fillStyle = cMid;
      ctx.beginPath();
      ctx.arc(-14, -10, 14, 0, TWO_PI);
      ctx.arc(0, -16, 17, 0, TWO_PI);
      ctx.arc(15, -10, 13, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = cHi;
      ctx.beginPath();
      ctx.arc(-4, -19, 10, 0, TWO_PI);
      ctx.arc(8, -14, 7.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 树干
    var trunkG = ctx.createLinearGradient(-7, 0, 7, 0);
    trunkG.addColorStop(0, '#8d5b34');
    trunkG.addColorStop(0.55, '#6a4021');
    trunkG.addColorStop(1, '#442611');
    ctx.fillStyle = trunkG;
    drawRoundedRectPath(ctx, -7, -44, 14, 48, 4);
    ctx.fill();

    if (style === 'maple') {
      var mg = ctx.createRadialGradient(-10, -86, 6, 0, -78, 48);
      mg.addColorStop(0, '#ffae4a');
      mg.addColorStop(0.55, '#d9532b');
      mg.addColorStop(1, '#8c2818');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(-20, -68, 24, 0, TWO_PI);
      ctx.arc(20, -66, 22, 0, TWO_PI);
      ctx.arc(0, -90, 29, 0, TWO_PI);
      ctx.fill();
    } else if (style === 'ancient') {
      var ag = ctx.createRadialGradient(-12, -102, 8, 0, -92, 62);
      ag.addColorStop(0, '#72b86d');
      ag.addColorStop(0.55, '#2f7049');
      ag.addColorStop(1, '#1b472f');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(-28, -80, 26, 0, TWO_PI);
      ctx.arc(26, -78, 25, 0, TWO_PI);
      ctx.arc(0, -106, 34, 0, TWO_PI);
      ctx.fill();
    } else {
      // 松树三层柔和锥冠
      var tiers = [
        { y: -36, w: 42, h: 46, hi: '#4fa362', lo: '#22593a' },
        { y: -66, w: 34, h: 42, hi: '#5db36d', lo: '#276441' },
        { y: -94, w: 25, h: 38, hi: '#78c978', lo: '#32764c' }
      ];
      for (var t = 0; t < tiers.length; t++) {
        var tr = tiers[t];
        var pg = ctx.createLinearGradient(-tr.w * 0.5, tr.y - tr.h, tr.w * 0.5, tr.y);
        pg.addColorStop(0, tr.hi);
        pg.addColorStop(1, tr.lo);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(0, tr.y - tr.h);
        ctx.quadraticCurveTo(tr.w * 0.56, tr.y - tr.h * 0.25, tr.w, tr.y);
        ctx.quadraticCurveTo(0, tr.y + 8, -tr.w, tr.y);
        ctx.quadraticCurveTo(-tr.w * 0.56, tr.y - tr.h * 0.25, 0, tr.y - tr.h);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFallbackRock(ctx, prop, pal, scale) {
    var s = scale || prop.scale || 1;
    var isBig = Boolean(prop.isBigRock);
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    ctx.scale(s, s);
    drawSoftShadow(ctx, 2, 3, isBig ? 38 : 26, isBig ? 10 : 7, isBig ? 0.34 : 0.24);

    var r = isBig ? 30 : 21;
    var rg = ctx.createRadialGradient(-r * 0.35, -r * 0.9, 3, 0, -r * 0.45, r * 1.45);
    rg.addColorStop(0, (pal && pal.rockLight) || '#b5c3be');
    rg.addColorStop(0.55, '#7e8f8b');
    rg.addColorStop(1, (pal && pal.rockDark) || '#495653');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-r * 1.15, 2);
    ctx.quadraticCurveTo(-r * 1.05, -r * 1.02, -r * 0.2, -r * 1.18);
    ctx.quadraticCurveTo(r * 0.65, -r * 1.24, r * 1.12, -r * 0.28);
    ctx.quadraticCurveTo(r * 1.18, 3, r * 0.95, 3);
    ctx.closePath();
    ctx.fill();

    // 顶面柔光苔藓/警示红苔（大石一眼可辨）
    ctx.fillStyle = isBig ? '#e05a3f' : '#7ec857';
    ctx.beginPath();
    ctx.ellipse(-r * 0.16, -r * 0.92, r * 0.48, r * 0.18, -0.18, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawBigRockDangerOverlay(ctx, x, y, rot, scale) {
    var s = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(226, 74, 48, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-8, -33, 14, 5.5, -0.22, 0, TWO_PI);
    ctx.ellipse(9, -29, 10, 4.2, 0.24, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 224, 130, 0.78)';
    ctx.beginPath();
    ctx.arc(-10, -34, 2.2, 0, TWO_PI);
    ctx.arc(8, -30, 1.9, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackStump(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 0, 3, 28, 7, 0.24);
    var g = ctx.createLinearGradient(-22, -26, 22, 4);
    g.addColorStop(0, '#9c683d');
    g.addColorStop(0.6, '#6e4322');
    g.addColorStop(1, '#442611');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -22, -28, 44, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#f2d399';
    ctx.beginPath();
    ctx.ellipse(0, -26, 20, 6.5, 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#c48f47';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -26, 11, 3.4, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackYellowSign(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(clamp((prop.angle || 0) * 0.5, -0.28, 0.28));
    drawSoftShadow(ctx, 0, 3, 18, 5, 0.22);
    ctx.fillStyle = '#8b5424';
    drawRoundedRectPath(ctx, -4.5, -56, 9, 58, 3);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -56);
    ctx.rotate(Math.PI * 0.25);
    var g = ctx.createLinearGradient(-16, -16, 16, 16);
    g.addColorStop(0, '#fff299');
    g.addColorStop(0.55, '#ffd43b');
    g.addColorStop(1, '#e69b14');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -16, -16, 32, 32, 6);
    ctx.fill();
    ctx.strokeStyle = '#6b3e11';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#5c2e0a';
    ctx.font = '900 18px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, -55);
    ctx.restore();
  }

  function drawFallbackRamp(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 2, 3, 52, 8, 0.24);
    ctx.fillStyle = '#bf771b';
    ctx.fillRect(16, -34, 12, 34);
    ctx.fillRect(-10, -20, 10, 20);
    var g = ctx.createLinearGradient(-50, -6, 52, -46);
    g.addColorStop(0, '#ffe066');
    g.addColorStop(0.55, '#fcc419');
    g.addColorStop(1, '#e88908');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-52, 2);
    ctx.lineTo(50, -44);
    ctx.lineTo(52, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(48, -42);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackCrate(ctx, prop) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 0, 3, 24, 6, 0.24);
    var g = ctx.createLinearGradient(-22, -44, 22, 0);
    g.addColorStop(0, '#ffe478');
    g.addColorStop(0.6, '#f4b829');
    g.addColorStop(1, '#c98014');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -22, -44, 44, 44, 7);
    ctx.fill();
    ctx.fillStyle = '#fff0ad';
    drawRoundedRectPath(ctx, -16, -38, 32, 32, 4);
    ctx.fill();
    ctx.strokeStyle = '#d48617';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(14, -8);
    ctx.moveTo(14, -36);
    ctx.lineTo(-14, -8);
    ctx.stroke();
    ctx.restore();
  }

  function drawFallbackSnail(ctx, prop, time) {
    var bob = Math.sin(time * 6 + (prop.phase || 0)) * 1.5;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    drawSoftShadow(ctx, 0, 3, 24, 6, 0.22);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.ellipse(3, -7, 22, 8, 0, 0, TWO_PI);
    ctx.fill();
    var sg = ctx.createRadialGradient(-6, -24 + bob, 3, -4, -18 + bob, 16);
    sg.addColorStop(0, '#fff4b8');
    sg.addColorStop(0.55, '#f8cc46');
    sg.addColorStop(1, '#c98216');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(-4, -18 + bob, 14, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#2c2116';
    ctx.beginPath();
    ctx.arc(20, -17, 2.3, 0, TWO_PI);
    ctx.arc(25, -14, 2.3, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawFallbackCabin(ctx, prop, pal, time) {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.angle || 0);
    var w = prop.width || 156;
    var h = prop.height || 112;

    if (prop.smashed) {
      var st = prop.smashTime || 0;
      var fade = clamp(1 - st * 0.14, 0.48, 1);
      ctx.globalAlpha = fade;
      drawSoftShadow(ctx, 0, 4, w * 0.5, 10, 0.22);
      // 碎裂底座
      ctx.fillStyle = '#c47b1e';
      drawRoundedRectPath(ctx, -w * 0.44, -15, w * 0.88, 17, 5);
      ctx.fill();
      // 飞散的奶黄木板碎片
      var planks = [
        { x: -w * 0.34 - st * 32, y: -36 - st * 18, w: 46, h: 12, r: -0.26 - st * 1.4 },
        { x: 14 + st * 48, y: -30 - st * 26, w: 44, h: 11, r: 0.34 + st * 1.8 },
        { x: -6 + st * 22, y: -56 - st * 38, w: 38, h: 10, r: 0.62 - st * 2.1 }
      ];
      for (var k = 0; k < planks.length; k++) {
        var pk = planks[k];
        ctx.save();
        ctx.translate(pk.x, pk.y);
        ctx.rotate(pk.r);
        ctx.fillStyle = k % 2 === 0 ? '#ffd84a' : '#f2ad24';
        drawRoundedRectPath(ctx, -pk.w * 0.5, -pk.h * 0.5, pk.w, pk.h, 3.5);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    drawSoftShadow(ctx, 0, 5, w * 0.54, 11, 0.28);

    // 烟囱与白烟
    ctx.fillStyle = '#b95826';
    drawRoundedRectPath(ctx, w * 0.18, -h * 1.06, 20, 34, 4);
    ctx.fill();
    var smokeY = (time * 24 + (prop.phase || 0) * 10) % 28;
    ctx.fillStyle = 'rgba(255,255,255,' + clamp(0.45 - smokeY / 70, 0, 0.45).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(w * 0.24 + Math.sin(time * 3 + (prop.phase || 0)) * 5, -h * 1.12 - smokeY, 7 + smokeY * 0.2, 0, TWO_PI);
    ctx.fill();

    // 偏黄暖木墙体
    var wallG = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
    wallG.addColorStop(0, '#ffe87c');
    wallG.addColorStop(0.52, (pal && pal.cabinWall) || '#f5c742');
    wallG.addColorStop(1, '#d68f1c');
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

    // 拱形木门 + 暖光窗户
    ctx.fillStyle = '#8b461a';
    drawRoundedRectPath(ctx, -w * 0.30, -h * 0.46, 36, h * 0.46, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(-w * 0.30 + 28, -h * 0.22, 3.2, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#fff4c4';
    drawRoundedRectPath(ctx, w * 0.04, -h * 0.46, 36, 30, 8);
    ctx.fill();
    ctx.strokeStyle = '#a6571e';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.04 + 2, -h * 0.46 + 2, 32, 26);

    // 弧形暖木屋顶
    var roofG = ctx.createLinearGradient(0, -h * 1.12, 0, -h * 0.56);
    roofG.addColorStop(0, '#e87e34');
    roofG.addColorStop(1, (pal && pal.cabinRoof) || '#b85c28');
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

    ctx.fillStyle = 'rgba(255, 224, 96, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, TWO_PI);
    ctx.fill();

    var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 12);
    g.addColorStop(0, '#fffce3');
    g.addColorStop(0.45, '#ffe052');
    g.addColorStop(1, '#e08600');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 9.2, -0.22, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(-3.5, -3.5, 3.6, 2.0, -0.48, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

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

    ctx.fillStyle = '#8ef0c2';
    ctx.beginPath();
    ctx.arc(-5, -12, 4.2, 0, TWO_PI);
    ctx.arc(5, -12, 4.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#2b2016';
    ctx.beginPath();
    ctx.arc(-5, -12, 2.4, 0, TWO_PI);
    ctx.arc(5, -12, 2.4, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#5c3416';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -6.5, 4.5, 0.15, Math.PI - 0.15);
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
      ctx.ellipse(0, -24, 12, 4, Math.sin(time * 5) * 0.08, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackPlayer(ctx, player, time, flame, pose) {
    var isFlip = pose === 'flip';
    var isCrash = pose === 'crash';
    var isSleep = pose === 'sleep';

    ctx.save();
    if (!player.mount) {
      // 奶黄滑雪板
      var bg = ctx.createLinearGradient(-26, -5, 28, 3);
      bg.addColorStop(0, '#fff2a6');
      bg.addColorStop(0.55, '#f8c42c');
      bg.addColorStop(1, '#c87e12');
      ctx.fillStyle = bg;
      drawRoundedRectPath(ctx, -26, -5, 52, 7, 3.5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22, -5);
      ctx.quadraticCurveTo(32, -7, 34, -13);
      ctx.lineTo(27, 2);
      ctx.closePath();
      ctx.fill();
    }

    // 蜷缩后空翻时微缩成圆滚粘土球
    if (isFlip) {
      ctx.scale(0.92, 0.92);
    }

    // 梨形大肚软粘土奶蛙
    var bodyG = ctx.createRadialGradient(-7, -28, 4, 0, -18, 28);
    bodyG.addColorStop(0, '#fff9c4');
    bodyG.addColorStop(0.48, '#ffd94a');
    bodyG.addColorStop(0.84, '#e59c22');
    bodyG.addColorStop(1, '#b56c12');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.bezierCurveTo(16, -40, 23, -18, 20, -4);
    ctx.bezierCurveTo(16, 4, -16, 4, -20, -4);
    ctx.bezierCurveTo(-23, -18, -16, -40, 0, -40);
    ctx.fill();

    // 柔和奶白圆肚皮
    ctx.fillStyle = 'rgba(255, 250, 224, 0.72)';
    ctx.beginPath();
    ctx.ellipse(2, -13, 12, 10, 0, 0, TWO_PI);
    ctx.fill();

    // 标志性薄荷绿眼圈 + 黑睛
    ctx.fillStyle = '#8ef0c2';
    ctx.beginPath();
    ctx.arc(4, -28, 5.2, 0, TWO_PI);
    ctx.arc(13, -27, 4.6, 0, TWO_PI);
    ctx.fill();

    if (isSleep) {
      ctx.strokeStyle = '#3c240c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(1, -28); ctx.lineTo(7, -28);
      ctx.moveTo(10, -27); ctx.lineTo(16, -27);
      ctx.stroke();
    } else if (isCrash) {
      ctx.strokeStyle = '#3c240c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, -30); ctx.lineTo(6, -26);
      ctx.moveTo(6, -30); ctx.lineTo(2, -26);
      ctx.moveTo(11, -29); ctx.lineTo(15, -25);
      ctx.moveTo(15, -29); ctx.lineTo(11, -25);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#251a10';
      ctx.beginPath();
      ctx.arc(5, -28, 2.8, 0, TWO_PI);
      ctx.arc(13.5, -27, 2.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4.2, -29, 1.0, 0, TWO_PI);
      ctx.arc(12.8, -28, 0.9, 0, TWO_PI);
      ctx.fill();
    }

    // 微笑 / 火焰兴奋大笑嘴
    ctx.strokeStyle = '#5c3310';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (flame || pose === 'laugh') {
      ctx.fillStyle = '#d9483b';
      ctx.arc(9, -20, 5.5, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.arc(9, -21, 4.5, 0.12, Math.PI - 0.12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFallbackMountShape(ctx, mountType, time, opts) {
    opts = opts || {};
    var type = normalizeMountId(mountType) || 'milk_fish';
    var bob = Math.sin(time * 9 + (opts.phase || 0)) * 2.2;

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
      ctx.ellipse(0, -15 + bob * 0.4, 29, 17, 0, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.ellipse(4, -8 + bob * 0.4, 19, 8, 0, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.arc(16, -18 + bob * 0.4, 3.2, 0, TWO_PI);
      ctx.fill();
    } else if (type === 'long_naiwa') {
      var legPhase = Math.sin(time * 14 + (opts.phase || 0)) * 7;
      ctx.fillStyle = '#e39a1c';
      ctx.beginPath();
      ctx.ellipse(-26 + legPhase, -4, 9, 5, 0.2, 0, TWO_PI);
      ctx.ellipse(22 - legPhase, -4, 9, 5, -0.2, 0, TWO_PI);
      ctx.fill();

      var lg = ctx.createLinearGradient(0, -36, 0, -4);
      lg.addColorStop(0, '#fff6b8');
      lg.addColorStop(0.5, '#ffd94a');
      lg.addColorStop(1, '#e89a1c');
      ctx.fillStyle = lg;
      drawRoundedRectPath(ctx, -40, (opts.sliding ? -26 : -34) + bob * 0.4, 82, opts.sliding ? 22 : 28, 14);
      ctx.fill();

      ctx.fillStyle = '#8ef0c2';
      ctx.beginPath();
      ctx.arc(27, (opts.sliding ? -17 : -23) + bob * 0.4, 5.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#2d2014';
      ctx.beginPath();
      ctx.arc(28, (opts.sliding ? -17 : -23) + bob * 0.4, 3.0, 0, TWO_PI);
      ctx.fill();
    } else if (type === 'yellow_atv') {
      var wheelRot = (time * 14) % TWO_PI;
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
      jg.addColorStop(0, '#ffe473');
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
        ctx.arc(0, 0, 14, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, TWO_PI);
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
      ctx.ellipse(0, -8, 26, 13, -0.08, 0, TWO_PI);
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

  // --------------------------------------------------------------------------
  // 5. 核心渲染器类 NSRenderer（含 Pony-Wings 级动态高度缩放镜头）
  // --------------------------------------------------------------------------
  function NSRenderer(opts) {
    opts = opts || {};
    this._lastTime = 0;
    this._treeCache = {};
    this._treeCacheReady = false;
    this._syncedOverBest = false;

    this.camera = {
      x: 0,
      y: 0,
      zoom: 1.0,
      targetZoom: 1.0,
      shakeAmp: 0,
      shakeX: 0,
      shakeY: 0,
      altitude: 0,
      groundY: 340
    };
  }

  NSRenderer.prototype.getBiomeBlendState = getBiomeBlendState;
  NSRenderer.prototype.buildBlendedPalette = buildBlendedPalette;

  NSRenderer.prototype.addShake = function (amp) {
    this.camera.shakeAmp = Math.min(22, Math.max(this.camera.shakeAmp || 0, Number(amp) || 0));
  };

  NSRenderer.prototype.resetCamera = function (player, terrain, viewW, viewH) {
    var res = this.computeCameraTarget(player, terrain, viewW, viewH, null, 0);
    this.camera.x = res.x;
    this.camera.y = res.y;
    this.camera.zoom = res.zoom;
    this.camera.targetZoom = res.targetZoom;
    this.camera.altitude = res.altitude;
    this.camera.groundY = res.groundY;
    this.camera.shakeAmp = 0;
    this.camera.shakeX = 0;
    this.camera.shakeY = 0;
    return this.camera;
  };

  /**
   * Pony-Wings 级动态高度缩放镜头目标计算：
   * - 画面始终 100% 水平不歪转
   * - 贴地约 0.95 ~ 1.02（窄竖屏按宽比自动微缩），高空平滑缩至最低 0.46
   * - 目标 Y 下移到玩家与地面之间的加权中点，400px 高空翻跟头仍清晰看见脚下坡面角度
   */
  NSRenderer.prototype.computeCameraTarget = function (player, terrain, viewW, viewH, currentCam, dt) {
    var vw = (typeof viewW === 'number' && viewW > 0) ? viewW : 960;
    var vh = (typeof viewH === 'number' && viewH > 0) ? viewH : 540;
    var aspect = vw / Math.max(1, vh);

    var px = (player && typeof player.x === 'number' && isFinite(player.x)) ? player.x : 280;
    var groundUnder = getTerrainHeight(terrain, px);
    var py = (player && typeof player.y === 'number' && isFinite(player.y)) ? player.y : groundUnder;

    var alt = Math.max(0, groundUnder - py);
    var speed = (player && typeof player.speed === 'number' && isFinite(player.speed))
      ? player.speed
      : Math.hypot((player && player.vx) || 0, (player && player.vy) || 0);

    // 窄竖屏按宽比柔和微缩，保证前方坡道可视预判充足
    var portraitScale = aspect < 1.0 ? clamp(0.84 + (aspect - 0.45) * 0.28, 0.80, 1.0) : 1.0;

    // 贴地滑行：慢速 ~1.02，高速 ~0.95
    var speedNorm = clamp((speed - 320) / 520, 0, 1);
    var groundedZoom = lerp(1.02, 0.95, Math.pow(speedNorm, 0.85)) * portraitScale;

    // 高空缩放曲线：16px 起步平滑缩至 0.46
    var altNorm = clamp((alt - 16) / 410, 0, 1);
    var formulaZoom = groundedZoom - Math.pow(altNorm, 0.72) * (groundedZoom - CAM_MIN_ZOOM);

    // 几何可见性兜底：确保玩家头顶与前方落坡同时稳稳落在视口内
    var prevZoom = (currentCam && typeof currentCam.zoom === 'number' && isFinite(currentCam.zoom))
      ? currentCam.zoom
      : clamp(formulaZoom, CAM_MIN_ZOOM, CAM_MAX_ZOOM);
    var lookAheadPx = 155 / Math.max(CAM_MIN_ZOOM, prevZoom);
    var groundAhead = getTerrainHeight(terrain, px + lookAheadPx);
    var lowestGround = Math.max(groundUnder, groundAhead);
    var verticalSpanNeeded = (lowestGround - py) + 125;
    var geoZoom = vh / Math.max(vh, verticalSpanNeeded / 0.68);

    var targetZoom = clamp(Math.min(formulaZoom, geoZoom), CAM_MIN_ZOOM, CAM_MAX_ZOOM);

    var zoom = targetZoom;
    var hasDt = typeof dt === 'number' && isFinite(dt) && dt > 0;
    if (currentCam && typeof currentCam.zoom === 'number' && isFinite(currentCam.zoom) && hasDt) {
      var zoomRate = targetZoom < currentCam.zoom ? 5.4 : 2.6;
      zoom = clamp(lerp(currentCam.zoom, targetZoom, 1 - Math.exp(-zoomRate * dt)), CAM_MIN_ZOOM, CAM_MAX_ZOOM);
    }

    var visW = vw / zoom;
    var visH = vh / zoom;
    var altWeight = clamp(alt / 340, 0, 1);

    // 水平领先：主角位于视口偏左 22%~27%，右侧视野宽裕，左侧清晰观察泥石流
    var leadRatio = lerp(aspect < 1.0 ? 0.24 : 0.27, 0.21, altWeight);
    var targetX = px - visW * leadRatio;

    // 纵向加权中点：离地越高，焦点越向脚下前瞻坡面下移，清晰呈现坡面角度
    var refGroundY = lerp(groundUnder, groundAhead, 0.52);
    var groundPull = lerp(0.26, 0.58, altWeight);
    var focusY = lerp(py, refGroundY, groundPull);
    var anchorY = aspect < 1.0 ? 0.54 : 0.56;
    var targetY = focusY - visH * anchorY;

    // 双护栏：底边必现坡面角度（<= 84% 视口高），顶边不裁主角（>= 15% 视口高）
    var minCamYForGround = refGroundY - visH * 0.84;
    if (targetY < minCamYForGround) targetY = minCamYForGround;
    var maxCamYForPlayer = py - visH * 0.15;
    if (targetY > maxCamYForPlayer) targetY = maxCamYForPlayer;

    var outX = targetX;
    var outY = targetY;
    if (currentCam && typeof currentCam.x === 'number' && typeof currentCam.y === 'number' && hasDt) {
      outX = lerp(currentCam.x, targetX, 1 - Math.exp(-12.5 * dt));
      outY = lerp(currentCam.y, targetY, 1 - Math.exp(-9.0 * dt));
    }

    return {
      x: outX,
      y: outY,
      zoom: zoom,
      targetZoom: targetZoom,
      visW: visW,
      visH: visH,
      altitude: alt,
      groundY: refGroundY
    };
  };

  NSRenderer.prototype.updateCamera = function (player, terrain, viewW, viewH, dt) {
    var stepDt = (typeof dt === 'number' && isFinite(dt)) ? clamp(dt, 0.001, 0.05) : 0.016;
    var res = this.computeCameraTarget(player, terrain, viewW, viewH, this.camera, stepDt);
    this.camera.x = res.x;
    this.camera.y = res.y;
    this.camera.zoom = res.zoom;
    this.camera.targetZoom = res.targetZoom;
    this.camera.altitude = res.altitude;
    this.camera.groundY = res.groundY;

    if (this.camera.shakeAmp > 0.1) {
      this.camera.shakeX = (Math.random() * 2 - 1) * this.camera.shakeAmp;
      this.camera.shakeY = (Math.random() * 2 - 1) * this.camera.shakeAmp * 0.75;
      this.camera.shakeAmp *= Math.exp(-11 * stepDt);
    } else {
      this.camera.shakeAmp = 0;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }
    return this.camera;
  };

  // --- 5.1 离屏 1.5x 林木精灵缓存 ---
  NSRenderer.prototype._ensureTreeCacheReady = function () {
    if (this._treeCacheReady) return;
    this._treeCacheReady = true;
    if (typeof document === 'undefined' || !document.createElement) return;

    var ws = global.SlopeWorldSprites;
    var styles = ['pine', 'maple', 'ancient'];
    for (var i = 0; i < styles.length; i++) {
      var st = styles[i];
      var spec = TREE_CACHE_SPECS[st];
      var cv = document.createElement('canvas');
      cv.width = Math.round(spec.logW * TREE_CACHE_RES);
      cv.height = Math.round(spec.logH * TREE_CACHE_RES);
      var c = cv.getContext('2d');
      if (!c) continue;
      c.scale(TREE_CACHE_RES, TREE_CACHE_RES);
      if (ws && typeof ws.drawForestTree === 'function') {
        ws.drawForestTree(c, st, spec.anchorX, spec.anchorY, 1.0);
      } else {
        drawFallbackTree(c, st, spec.anchorX, spec.anchorY, 1.0, DEFAULT_BIOMES[i] ? DEFAULT_BIOMES[i].palette : null);
      }
      this._treeCache[st] = { canvas: cv, spec: spec };
    }

    var bSpec = TREE_CACHE_SPECS.bush;
    for (var b = 0; b < DEFAULT_BIOMES.length; b++) {
      var bcv = document.createElement('canvas');
      bcv.width = Math.round(bSpec.logW * TREE_CACHE_RES);
      bcv.height = Math.round(bSpec.logH * TREE_CACHE_RES);
      var bc = bcv.getContext('2d');
      if (!bc) continue;
      bc.scale(TREE_CACHE_RES, TREE_CACHE_RES);
      drawFallbackTree(bc, 'bush', bSpec.anchorX, bSpec.anchorY, 1.0, DEFAULT_BIOMES[b].palette);
      this._treeCache['bush_' + b] = { canvas: bcv, spec: bSpec };
    }
  };

  NSRenderer.prototype._blitCachedTree = function (ctx, key, fallbackStyle, x, y, scale, pal) {
    var entry = this._treeCache[key];
    if (entry && entry.canvas) {
      var sp = entry.spec;
      var s = scale || 1;
      ctx.drawImage(
        entry.canvas,
        x - sp.anchorX * s,
        y - sp.anchorY * s,
        sp.logW * s,
        sp.logH * s
      );
      return;
    }
    drawFallbackTree(ctx, fallbackStyle, x, y, scale, pal);
  };

  // --- 5.2 清爽晴朗渐变天空 + 2 层雾蒙蒙远景森林山峦视差 ---
  NSRenderer.prototype.drawBackground = function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed) {
    pal = pal || DEFAULT_BIOMES[0].palette;
    var camX = cameraX || 0;
    var t = time || 0;

    // 1) 晴朗三段天空渐变
    var skyG = ctx.createLinearGradient(0, 0, 0, h);
    skyG.addColorStop(0, pal.skyTop || '#5ec0e8');
    skyG.addColorStop(0.56, pal.skyMid || '#b5eadc');
    skyG.addColorStop(1, pal.skyBottom || '#fff5d1');
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, w, h);

    // 2) 温暖太阳与柔和光晕（纯径向渐变）
    var sunX = w * 0.78 - (camX * 0.004) % (w * 0.16);
    var sunY = h * 0.19;
    var sunR = Math.min(w, h) * 0.075;
    var glowG = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 3.6);
    glowG.addColorStop(0, rgbaStr(pal.sunColor || '#fff8bf', 0.85));
    glowG.addColorStop(0.35, rgbaStr(pal.sunGlow || '#ffe899', 0.36));
    glowG.addColorStop(1, rgbaStr(pal.sunGlow || '#ffe899', 0));
    ctx.fillStyle = glowG;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.6, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = pal.sunColor || '#fff8bf';
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TWO_PI);
    ctx.fill();

    // 3) 轻盈柔和浮云
    ctx.fillStyle = 'rgba(255, 255, 250, 0.56)';
    var cloudSpan = Math.max(1200, w + 360);
    for (var c = 0; c < 5; c++) {
      var cxRaw = (c * 290 + t * (8 + c * 1.4) - camX * 0.03) % cloudSpan;
      var cx = cxRaw < -140 ? cxRaw + cloudSpan : cxRaw;
      var cy = h * (0.11 + (c % 3) * 0.075);
      var cs = 0.78 + (c % 3) * 0.24;
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * cs, 0, TWO_PI);
      ctx.arc(cx + 22 * cs, cy - 8 * cs, 20 * cs, 0, TWO_PI);
      ctx.arc(cx + 42 * cs, cy + 1 * cs, 18 * cs, 0, TWO_PI);
      ctx.arc(cx - 20 * cs, cy + 4 * cs, 17 * cs, 0, TWO_PI);
      ctx.fill();
    }

    // 4) 视差第 1 层：远景雾蒙蒙森林雪岭山峦（0.09x）
    var farBaseY = h * 0.56;
    var farScroll = camX * 0.09;
    var farStep = Math.max(40, Math.round(w / 18));
    var farGrad = ctx.createLinearGradient(0, farBaseY - 140, 0, h);
    farGrad.addColorStop(0, rgbaStr(pal.farMountain || '#6c9fa0', 0.68));
    farGrad.addColorStop(0.68, rgbaStr(pal.mistColor || '#e9f9ee', 0.45));
    farGrad.addColorStop(1, rgbaStr(pal.mistColor || '#e9f9ee', 0.2));
    ctx.fillStyle = farGrad;
    ctx.beginPath();
    ctx.moveTo(-farStep, h + 10);
    for (var fx = -farStep; fx <= w + farStep; fx += farStep) {
      var wx1 = fx + farScroll;
      var ridge1 = Math.sin(wx1 * 0.0022) * 58 + Math.sin(wx1 * 0.0051 + 1.4) * 26 + Math.cos(wx1 * 0.0011) * 24;
      ctx.lineTo(fx, farBaseY - ridge1);
    }
    ctx.lineTo(w + farStep, h + 10);
    ctx.closePath();
    ctx.fill();

    // 远山薄雾过渡带
    var mist1 = ctx.createLinearGradient(0, farBaseY - 30, 0, farBaseY + 120);
    mist1.addColorStop(0, rgbaStr(pal.mistColor || '#e9f9ee', 0));
    mist1.addColorStop(0.55, rgbaStr(pal.mistColor || '#e9f9ee', 0.42));
    mist1.addColorStop(1, rgbaStr(pal.mistColor || '#e9f9ee', 0));
    ctx.fillStyle = mist1;
    ctx.fillRect(0, farBaseY - 30, w, 150);

    // 5) 视差第 2 层：中远景连绵森林山丘与柔和松林剪影（0.22x）
    var midBaseY = h * 0.68;
    var midScroll = camX * 0.22;
    var midStep = Math.max(26, Math.round(w / 28));
    var midGrad = ctx.createLinearGradient(0, midBaseY - 110, 0, h);
    midGrad.addColorStop(0, rgbaStr(pal.midHill || '#468867', 0.86));
    midGrad.addColorStop(0.75, rgbaStr(pal.treeFar || '#2c6c4a', 0.74));
    midGrad.addColorStop(1, rgbaStr(pal.treeNear || '#1e5237', 0.65));
    ctx.fillStyle = midGrad;
    ctx.beginPath();
    ctx.moveTo(-midStep, h + 10);
    for (var mx = -midStep; mx <= w + midStep; mx += midStep) {
      var wx2 = mx + midScroll;
      var hill = Math.sin(wx2 * 0.0036 + 0.7) * 42 + Math.sin(wx2 * 0.0085) * 16;
      var canopy = Math.abs(Math.sin(wx2 * 0.045)) * 10;
      ctx.lineTo(mx, midBaseY - hill - canopy);
    }
    ctx.lineTo(w + midStep, h + 10);
    ctx.closePath();
    ctx.fill();

    // 6) 林间轻盈飘动光斑/微叶
    var leafCount = 9;
    var driftSpd = Math.max(40, (speed || 260) * 0.14);
    ctx.fillStyle = rgbaStr(pal.particleColor || '#dcfaaf', 0.45);
    for (var l = 0; l < leafCount; l++) {
      var lx = w - ((t * driftSpd * (0.6 + (l % 3) * 0.25) + l * 197) % (w + 60)) + 30;
      var ly = ((l * 89 + Math.sin(t * 2.2 + l) * 24) % Math.max(120, h * 0.72)) + 24;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4.2, 2.2, t * 1.8 + l, 0, TWO_PI);
      ctx.fill();
    }
  };

  // --- 5.3 坡缘缓存松枫森林带 ---
  NSRenderer.prototype.drawSlopeEdgeForest = function (ctx, terrain, pal, tr, viewLeft, viewRight) {
    this._ensureTreeCacheReady();
    var biomeIdx = tr ? tr.index : 0;
    var nextIdx = (tr && tr.nextBiome) ? (biomeIdx + 1) : biomeIdx;
    var blend = tr ? (tr.blend || 0) : 0;
    var span = Math.max(600, viewRight - viewLeft);
    var treeSpacing = span > 1550 ? 148 : 114;

    var tStart = Math.floor((viewLeft - 140) / treeSpacing);
    var tEnd = Math.ceil((viewRight + 140) / treeSpacing);
    for (var ti = tStart; ti <= tEnd; ti++) {
      var r1 = hash1(ti * 31.7 + 3.1);
      var r2 = hash1(ti * 67.3 + 9.4);
      var r3 = hash1(ti * 91.1 + 5.7);
      var tx = ti * treeSpacing + (r1 - 0.5) * 44;
      if (Math.abs(tx - 280) < 92) continue;

      var ty = getTerrainHeight(terrain, tx);
      var sIdx = (blend > 0 && r2 < blend) ? nextIdx : biomeIdx;
      var style = sIdx === 0 ? 'pine' : (sIdx === 1 ? 'maple' : 'ancient');
      if (r3 > 0.8) style = sIdx === 0 ? 'ancient' : (sIdx === 1 ? 'pine' : 'maple');
      this._blitCachedTree(ctx, style, style, tx, ty + 5, 0.72 + r2 * 0.44, pal);
    }

    var bushSpacing = span > 1550 ? 170 : 132;
    var bStart = Math.floor((viewLeft - 120) / bushSpacing);
    var bEnd = Math.ceil((viewRight + 120) / bushSpacing);
    for (var bi = bStart; bi <= bEnd; bi++) {
      var rb1 = hash1(bi * 53.9 + 11.2);
      var rb2 = hash1(bi * 83.1 + 2.6);
      if (rb1 < 0.22) continue;
      var bx = bi * bushSpacing + (rb2 - 0.5) * 48;
      if (Math.abs(bx - 280) < 88) continue;

      var by = getTerrainHeight(terrain, bx);
      var bIdx = clamp((blend > 0 && rb2 < blend) ? nextIdx : biomeIdx, 0, DEFAULT_BIOMES.length - 1);
      this._blitCachedTree(ctx, 'bush_' + bIdx, 'bush', bx, by + 4, 0.75 + rb2 * 0.38, pal);
    }
  };

  // --- 5.4 近景前景低矮灌木视差（轻透不遮挡） ---
  NSRenderer.prototype.drawForegroundForest = function (ctx, w, h, cameraX, pal) {
    var scrollX = (cameraX || 0) * 1.22;
    var spacing = 260;
    var startIdx = Math.floor((scrollX - 180) / spacing);
    var endIdx = Math.ceil((scrollX + w + 180) / spacing);

    ctx.save();
    ctx.fillStyle = rgbaStr((pal && pal.treeNear) || '#1c422c', 0.46);
    for (var idx = startIdx; idx <= endIdx; idx++) {
      var r1 = hash1(idx * 37.3 + 19.1);
      var r2 = hash1(idx * 71.9 + 4.3);
      var fx = idx * spacing - scrollX + (r1 - 0.5) * 76;
      var fy = h + 18;
      var bw = 38 + r2 * 26;
      ctx.beginPath();
      ctx.arc(fx - bw * 0.45, fy - 10, bw * 0.48, 0, TWO_PI);
      ctx.arc(fx, fy - 16, bw * 0.58, 0, TWO_PI);
      ctx.arc(fx + bw * 0.46, fy - 8, bw * 0.44, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  };

  NSRenderer.prototype.drawCliffSections = function () {
    // 保持连绵波浪森林斜坡，保留兼容空签名
  };

  // --- 5.5 质感厚实的森林绿草/暖土斜坡（terrain.sampleRange 平滑曲线填充，零锯齿） ---
  NSRenderer.prototype.drawTerrain = function (ctx, w, h, cameraX, cameraY, terrain, pal, tr, time) {
    pal = pal || DEFAULT_BIOMES[0].palette;
    var step = clamp(Math.round(w / 52), 18, 42);
    var marginX = Math.max(220, Math.round(w * 0.18));
    var startX = Math.floor((cameraX - marginX) / step) * step;
    var endX = cameraX + w + marginX + step;

    var pts = sampleTerrainRangeSafe(terrain, startX, endX, step);
    if (pts.length < 2) return;

    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }

    // 深厚土体覆盖至高空缩放 0.46 下的最低视口之外，杜绝底边断层
    var bottomY = Math.max(cameraY + h + 620, maxY + 620);
    var gradTopY = Math.min(minY, cameraY + h * 0.32);

    // 1) 暖土深层渐变主体
    var soilG = ctx.createLinearGradient(0, gradTopY, 0, bottomY);
    soilG.addColorStop(0, pal.groundSoil || '#755032');
    soilG.addColorStop(0.52, pal.groundDeep || '#4b311d');
    soilG.addColorStop(1, '#1f130c');
    ctx.fillStyle = soilG;
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, 10, 0, 0, true);
    ctx.lineTo(pts[pts.length - 1].x, bottomY);
    ctx.lineTo(pts[0].x, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2) 土层速度质感纹理带与嵌入圆润卵石
    ctx.fillStyle = 'rgba(255, 224, 178, 0.08)';
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, 42, 6, 0.015, true);
    traceSmoothPointsReverse(ctx, pts, 70, 6, 0.015);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(24, 12, 6, 0.14)';
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, 102, 8, 0.011, true);
    traceSmoothPointsReverse(ctx, pts, 134, 8, 0.011);
    ctx.closePath();
    ctx.fill();

    var pebbleSpacing = w > 1300 ? 110 : 78;
    var pStart = Math.floor(startX / pebbleSpacing);
    var pEnd = Math.ceil(endX / pebbleSpacing);
    for (var pIdx = pStart; pIdx <= pEnd; pIdx++) {
      var rA = hash1(pIdx * 11.7);
      var rB = hash1(pIdx * 29.3);
      var px = pIdx * pebbleSpacing + (rA - 0.5) * 44;
      var py = getTerrainHeight(terrain, px) + 38 + rB * 135;
      ctx.fillStyle = rA > 0.5 ? 'rgba(0, 0, 0, 0.17)' : 'rgba(255, 225, 180, 0.12)';
      ctx.beginPath();
      ctx.ellipse(px, py, 6.5 + rA * 11, 3.6 + rB * 5, (rA - 0.5) * 0.7, 0, TWO_PI);
      ctx.fill();
    }

    // 3) 浓密草坡阴影裙边（平滑曲线）
    ctx.fillStyle = pal.groundEdge || '#549f47';
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, 4, 0, 0, true);
    traceSmoothPointsReverse(ctx, pts, 25, 4.5, 0.055);
    ctx.closePath();
    ctx.fill();

    // 4) 明快森林翠绿草皮主带（平滑曲线，零锯齿）
    ctx.fillStyle = pal.groundTop || '#76c75d';
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, -3, 0, 0, true);
    traceSmoothPointsReverse(ctx, pts, 14, 3.2, 0.075);
    ctx.closePath();
    ctx.fill();

    // 5) 清晰阳光草缘高光线（400px 高空下坡面角度一眼可读！）
    ctx.strokeStyle = rgbaStr(pal.particleColor || '#ebffbf', 0.72);
    ctx.lineWidth = w > 1400 ? 4.4 : 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    traceSmoothPoints(ctx, pts, -1.5, 0, 0, true);
    ctx.stroke();

    // 6) 路边轻摇小草与野花
    var tuftStep = w > 1300 ? 108 : 76;
    var tStart = Math.floor(startX / tuftStep);
    var tEnd = Math.ceil(endX / tuftStep);
    for (var ti = tStart; ti <= tEnd; ti++) {
      var tr1 = hash1(ti * 17.3);
      if (tr1 < 0.25) continue;
      var tx = ti * tuftStep + (tr1 - 0.5) * 44;
      var tg = sampleTerrainSafe(terrain, tx);
      var sway = Math.sin((time || 0) * 4 + ti) * 2.2;
      ctx.save();
      ctx.translate(tx, tg.y);
      ctx.rotate(tg.angle);
      ctx.strokeStyle = pal.groundEdge || '#549f47';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 2); ctx.quadraticCurveTo(-7 + sway, -9, -10 + sway, -13);
      ctx.moveTo(0, 2); ctx.quadraticCurveTo(sway, -11, 1 + sway, -16);
      ctx.moveTo(4, 2); ctx.quadraticCurveTo(7 + sway, -8, 10 + sway, -12);
      ctx.stroke();
      if (tr1 > 0.72) {
        ctx.fillStyle = (tr && tr.index === 1) ? '#ffe066' : ((tr && tr.index === 2) ? '#ff922b' : '#fff5c4');
        ctx.beginPath();
        ctx.arc(1 + sway, -16, 3.5, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.arc(1 + sway, -16, 1.4, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7) 偏黄森林里程路牌（每 250m）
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

  NSRenderer.prototype._drawYellowSignpost = function (ctx, x, y, angle, label) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(angle * 0.45, -0.25, 0.25));
    ctx.fillStyle = '#8c5322';
    drawRoundedRectPath(ctx, -4.5, -62, 9, 64, 3);
    ctx.fill();
    var g = ctx.createLinearGradient(0, -64, 0, -34);
    g.addColorStop(0, '#ffea80');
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

  // --- 5.6 世界实体渲染（木屋/奶珠金币/跳台/警示牌/岩石/野生坐骑） ---
  NSRenderer.prototype.drawWorldEntities = function (ctx, entities, pal, time, viewLeft, viewRight) {
    if (!entities) return;
    var ws = global.SlopeWorldSprites;
    var cs = global.SlopeCharSprites;

    var props = entities.props || entities.obstacles || [];
    var extraCabins = Array.isArray(entities.cabins) ? entities.cabins : null;
    var beans = entities.beans || entities.coins || [];
    var mounts = entities.mounts || [];
    var easterFrogs = entities.easterFrogs || [];
    var ejected = entities.ejectedMounts || [];

    // 1) 偏黄森林木屋（完好与撞穿态）
    var drawCabinItem = function (p) {
      if (!p || p.x < viewLeft - 240 || p.x > viewRight + 240) return;
      if (ws && typeof ws.drawYellowCabin === 'function') {
        ws.drawYellowCabin(ctx, p.x, p.y, p.angle || 0, p.smashed ? (1 + (p.smashTime || p.smashTimer || 0)) : 0, { time: time });
        if (p.hasEasterFrog && !p.easterFrogReleased && !p.smashed) {
          var bob = Math.sin(time * 6 + (p.phase || 0)) * 3;
          drawFallbackMiniNaiwa(ctx, p.x + 56, p.y - 16 + bob, 0.72, 2, time);
        }
      } else {
        drawFallbackCabin(ctx, p, pal, time);
      }
    };

    for (var i = 0; i < props.length; i++) {
      if (props[i] && props[i].type === 'cabin') drawCabinItem(props[i]);
    }
    if (extraCabins) {
      for (var ci = 0; ci < extraCabins.length; ci++) drawCabinItem(extraCabins[ci]);
    }

    // 2) 跳台、警示牌、可碎岩石/大巨石、树桩、奶蜗牛、木箱
    for (var j = 0; j < props.length; j++) {
      var prop = props[j];
      if (!prop || prop.type === 'cabin') continue;
      if (prop.x < viewLeft - 180 || prop.x > viewRight + 180) continue;

      var rot = prop.smashed ? (prop.rot || 0) : (prop.angle || 0);

      if (prop.type === 'milk_snail' || prop.type === 'snail') {
        if (cs && typeof cs.drawCreature === 'function') {
          ctx.save();
          ctx.translate(prop.x, prop.y);
          ctx.rotate(rot);
          cs.drawCreature(ctx, 'milk_snail', 0, 0, { time: time, scale: prop.scale || 1.05 });
          ctx.restore();
        } else {
          drawFallbackSnail(ctx, prop, time);
        }
        continue;
      }

      var isBigRock = prop.type === 'rock' && (prop.isBigRock === true || prop.size === 'large');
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
        } else if (prop.type === 'ramp' || prop.type === 'yellow_ramp') {
          mappedType = 'yellow_ramp';
        } else if (prop.type === 'crate' || prop.type === 'yellow_crate') {
          mappedType = 'yellow_crate';
        } else if (prop.type === 'yellow_sign' || prop.type === 'sign') {
          mappedType = 'yellow_sign';
          spriteOpts.tilt = 0.04;
        }

        if (isBigRock && !prop.smashed) {
          drawSoftShadow(ctx, prop.x + 2, prop.y + 4, 52 * effectiveScale, 12 * effectiveScale, 0.36);
        }
        var ok = ws.drawProp(ctx, mappedType, prop.x, prop.y, rot, spriteOpts);
        if (ok !== false) {
          if (isBigRock) drawBigRockDangerOverlay(ctx, prop.x, prop.y, rot, effectiveScale);
          continue;
        }
      }

      if (prop.type === 'rock') {
        drawFallbackRock(ctx, prop, pal, effectiveScale);
        if (isBigRock) drawBigRockDangerOverlay(ctx, prop.x, prop.y, rot, effectiveScale * 0.78);
      } else if (prop.type === 'stump' || prop.type === 'log') {
        drawFallbackStump(ctx, prop);
      } else if (prop.type === 'yellow_sign' || prop.type === 'sign') {
        drawFallbackYellowSign(ctx, prop);
      } else if (prop.type === 'ramp' || prop.type === 'yellow_ramp') {
        drawFallbackRamp(ctx, prop);
      } else if (prop.type === 'crate' || prop.type === 'yellow_crate') {
        drawFallbackCrate(ctx, prop);
      }
    }

    // 3) 亮金奶珠金币
    for (var b = 0; b < beans.length; b++) {
      var bean = beans[b];
      if (!bean || bean.collected || bean.x < viewLeft - 60 || bean.x > viewRight + 60) continue;
      if (ws && typeof ws.drawProp === 'function') {
        ws.drawProp(ctx, 'coin', bean.x, bean.y, 0, {
          time: time + (bean.phase || 0) * 0.2,
          variant: (bean.arcIndex != null && bean.arcTotal != null && bean.arcIndex === bean.arcTotal - 1) ? 'bottle' : 'coin'
        });
      } else {
        drawFallbackBean(ctx, bean, time);
      }
    }

    // 4) 野生 4 种粘土坐骑
    for (var m = 0; m < mounts.length; m++) {
      var mt = mounts[m];
      if (!mt || mt.collected || mt.mounted || mt.consumed || mt.x < viewLeft - 180 || mt.x > viewRight + 180) continue;
      var mtType = normalizeMountId(mt.mountKind || mt.kind || mt.type) || mt.kind || mt.type;
      var mtPhase = mt.phase != null ? mt.phase : (mt.animPhase || 0);
      var mtWidth = mt.width || mt.w || 60;
      if (cs && typeof cs.drawMount === 'function') {
        var wildLiftY = mtType === 'archaeopteryx' ? 0 : getBaseLiftY(mtType, false);
        if (mtType !== 'archaeopteryx') {
          drawSoftShadow(ctx, mt.x, mt.y + 3, mtWidth * 0.44, 7, 0.24);
        }
        ctx.save();
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.angle || 0);
        cs.drawMount(ctx, mtType, 0, wildLiftY, 0, {
          time: time,
          phase: mtPhase,
          mode: mt.mode,
          wild: true,
          sliding: false,
          boostTier: 0,
          wheelPhase: time * 10,
          wingPhase: time * 9 + mtPhase
        });
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.angle || 0);
        if (mtType !== 'archaeopteryx') drawSoftShadow(ctx, 0, 3, mtWidth * 0.44, 7, 0.24);
        drawFallbackMountShape(ctx, mtType, time, { phase: mtPhase });
        ctx.restore();
      }
    }

    // 5) 彩蛋小奶蛙
    for (var f = 0; f < easterFrogs.length; f++) {
      var ef = easterFrogs[f];
      if (!ef || ef.x < viewLeft - 80 || ef.x > viewRight + 80) continue;
      if (cs && typeof cs.drawCreature === 'function') {
        cs.drawCreature(ctx, ef.hatStyle === 1 ? 'cameo_chips' : 'cameo_cake', ef.x, ef.y, { time: time, scale: 0.78 });
      } else {
        drawFallbackMiniNaiwa(ctx, ef.x, ef.y, 0.82, ef.hatStyle, time);
      }
    }

    // 6) 被撞弹飞坐骑
    for (var e = 0; e < ejected.length; e++) {
      var ej = ejected[e];
      if (!ej) continue;
      var alpha = clamp(1 - (ej.life || 0) / Math.max(0.01, ej.maxLife || 1), 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      var ejType = normalizeMountId(ej.type) || ej.type;
      if (cs && typeof cs.drawMount === 'function') {
        cs.drawMount(ctx, ejType, ej.x, ej.y, ej.rot || 0, {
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
        drawFallbackMountShape(ctx, ejType, time, { phase: ej.phase, scale: 0.88 });
      }
      ctx.restore();
    }
  };

  // --- 5.7 主角奶蛙 + 火焰尾焰 + 摔倒冒星 + 4 坐骑叠罗汉骑乘 ---
  NSRenderer.prototype._drawBackflipTrailArc = function (ctx, radius, time) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 146, 43, 0.38)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0.35, 2.75);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 236, 136, 0.68)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0.52, 2.55);
    ctx.stroke();

    var innerR = Math.max(24, radius - 8);
    ctx.strokeStyle = 'rgba(255, 208, 92, 0.36)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, Math.PI + 0.55, Math.PI + 2.25);
    ctx.stroke();

    var pulse = 0.6 + 0.4 * Math.sin(time * 24);
    ctx.fillStyle = 'rgba(255, 248, 196, ' + (0.76 * pulse).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(Math.cos(0.45) * radius, Math.sin(0.45) * radius, 3.0, 0, TWO_PI);
    ctx.arc(Math.cos(Math.PI + 0.6) * innerR, Math.sin(Math.PI + 0.6) * innerR, 2.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  };

  NSRenderer.prototype._drawFlameTail = function (ctx, mountId, boostTier, time, hasSprites) {
    var baseX = mountId === 'yellow_atv' ? -46 : (mountId === 'long_naiwa' ? -38 : -24);
    var baseY = hasSprites ? 2 : -14;
    var tailLen = (mountId === 'yellow_atv' ? 58 : 44) + boostTier * 18 + Math.sin(time * 36) * 8;
    var tailH = 14 + boostTier * 4;

    ctx.save();
    // 外层炽焰
    var fg = ctx.createLinearGradient(baseX, baseY, baseX - tailLen, baseY);
    if (boostTier >= 2) {
      fg.addColorStop(0, 'rgba(255, 244, 170, 0.92)');
      fg.addColorStop(0.45, 'rgba(255, 118, 28, 0.78)');
      fg.addColorStop(1, 'rgba(224, 36, 24, 0)');
    } else {
      fg.addColorStop(0, 'rgba(218, 252, 255, 0.92)');
      fg.addColorStop(0.45, 'rgba(72, 206, 255, 0.74)');
      fg.addColorStop(1, 'rgba(255, 180, 48, 0)');
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY - tailH * 0.55);
    ctx.quadraticCurveTo(baseX - tailLen * 0.55, baseY - tailH * 0.25 + Math.sin(time * 30) * 5, baseX - tailLen, baseY);
    ctx.quadraticCurveTo(baseX - tailLen * 0.55, baseY + tailH * 0.25 - Math.cos(time * 28) * 5, baseX, baseY + tailH * 0.55);
    ctx.closePath();
    ctx.fill();

    // 炽热白金焰芯
    ctx.fillStyle = 'rgba(255, 252, 224, 0.88)';
    ctx.beginPath();
    ctx.ellipse(baseX - tailLen * 0.16, baseY, tailLen * 0.24, tailH * 0.26, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  };

  NSRenderer.prototype._drawDizzyStars = function (ctx, cx, cy, time) {
    ctx.save();
    ctx.translate(cx, cy);
    for (var s = 0; s < 3; s++) {
      var a = time * 6.5 + s * (TWO_PI / 3);
      var sx = Math.cos(a) * 20;
      var sy = Math.sin(a) * 7;
      var r = 4.6 + Math.sin(a) * 1.2;
      ctx.fillStyle = s % 2 === 0 ? '#ffe45e' : '#fff8cf';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.34, sy - r * 0.34);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.34, sy + r * 0.34);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.34, sy + r * 0.34);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.34, sy - r * 0.34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  NSRenderer.prototype.drawPlayerAndStack = function (ctx, player, terrain, time, state) {
    if (!player) return;

    var mountId = normalizeMountId(player.mount);
    var passengers = Array.isArray(player.passengers) ? player.passengers : [];
    var isProne = Boolean(player.longNaiwaProne || player.longfrogProne);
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

    // 1) 地面高度感应软投影（腾空越高越淡越小，辅助落地距离感）
    var ground = sampleTerrainSafe(terrain, player.x);
    var altitude = Math.max(0, ground.y - player.y);
    var shadowScale = clamp(1 - altitude / 340, 0.24, 1);
    var shadowRx = (mountId === 'yellow_atv' ? 52 : (mountId === 'long_naiwa' ? 44 : 26)) * shadowScale;
    drawSoftShadow(ctx, player.x, ground.y + 2, shadowRx, 7.5 * shadowScale, 0.28 * shadowScale);

    ctx.save();
    ctx.globalAlpha = blinkAlpha;
    ctx.translate(player.x, player.y);
    var rot = typeof player.rotation === 'number'
      ? player.rotation
      : (typeof player.angle === 'number' ? player.angle : ground.angle);
    ctx.rotate(rot);

    var baseLiftY = getBaseLiftY(mountId, isProne);
    if (hasCharSprites) {
      ctx.translate(0, baseLiftY);
    }

    // 2) 火焰尾焰与炽热光晕
    if (boostTier > 0) {
      this._drawFlameTail(ctx, mountId, boostTier, time, hasCharSprites);
      var haloR = mountId === 'yellow_atv' ? (70 + boostTier * 6) : (50 + boostTier * 6);
      var haloY = hasCharSprites ? -6 : -24;
      var hg = ctx.createRadialGradient(-8, haloY, 10, -4, haloY, haloR);
      hg.addColorStop(0, boostTier >= 2 ? 'rgba(255, 240, 155, 0.46)' : 'rgba(166, 242, 255, 0.40)');
      hg.addColorStop(0.55, boostTier >= 2 ? 'rgba(255, 118, 28, 0.26)' : 'rgba(64, 192, 255, 0.22)');
      hg.addColorStop(1, 'rgba(255, 64, 16, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(-4, haloY, haloR, 0, TWO_PI);
      ctx.fill();
    }

    // 3) 空中后空翻旋转轨迹弧
    var isFlipping = Boolean(player.isFlipping || player.flipping);
    if (isFlipping) {
      var arcR = mountId === 'yellow_atv' ? 62 : (mountId ? 50 : 38);
      this._drawBackflipTrailArc(ctx, arcR, time);
    }

    // 4) 层次分明的坐骑与叠罗汉座槽排布
    //    越野车上叠：长条奶蛙(后座中层) + 奶鱼(后尾座) + 主角驾驶位 + 头顶/防滚架顶始祖鸟
    var riderOffsetX = 0;
    var riderOffsetY = 0;
    var underPassengers = [];
    var overPassengers = [];

    if (mountId === 'milk_fish') {
      riderOffsetX = 2;
      riderOffsetY = -24;
    } else if (mountId === 'long_naiwa') {
      riderOffsetX = 14;
      riderOffsetY = isProne ? -16 : -22;
      if (passengers.length > 0) {
        var lnPass = normalizeMountId(passengers[0]);
        if (lnPass === 'archaeopteryx') {
          overPassengers.push({ type: lnPass, x: -2, y: -56, scale: 0.68 });
        } else if (lnPass) {
          underPassengers.push({ type: lnPass, x: -24, y: isProne ? -15 : -20, scale: 0.68 });
        }
      }
    } else if (mountId === 'archaeopteryx') {
      riderOffsetX = 2;
      riderOffsetY = -18;
    } else if (mountId === 'yellow_atv') {
      riderOffsetX = 8;
      riderOffsetY = -24;
      var atvSlots = [
        { x: -17, y: -25, scale: 0.70 }, // 槽 0：中座（优先长条奶蛙）
        { x: -35, y: -23, scale: 0.64 }, // 槽 1：尾座（优先奶鱼）
        { x: 0,   y: -55, scale: 0.66 }  // 槽 2：防滚架顶/头顶（优先始祖鸟）
      ];
      var assigned = [null, null, null];
      var used = [];
      var maxP = Math.min(passengers.length, 3);
      var normList = [];
      for (var pi = 0; pi < maxP; pi++) {
        normList.push(normalizeMountId(passengers[pi]));
        used.push(false);
      }
      // 优先归位：始祖鸟 -> 顶槽 2；长条奶蛙 -> 中槽 0；奶鱼 -> 尾槽 1
      for (var a = 0; a < normList.length; a++) {
        if (normList[a] === 'archaeopteryx' && !assigned[2]) { assigned[2] = normList[a]; used[a] = true; }
        else if (normList[a] === 'long_naiwa' && !assigned[0]) { assigned[0] = normList[a]; used[a] = true; }
        else if (normList[a] === 'milk_fish' && !assigned[1]) { assigned[1] = normList[a]; used[a] = true; }
      }
      for (var b = 0; b < normList.length; b++) {
        if (used[b] || !normList[b]) continue;
        for (var s = 0; s < 3; s++) {
          if (!assigned[s]) { assigned[s] = normList[b]; used[b] = true; break; }
        }
      }
      if (assigned[1]) underPassengers.push({ type: assigned[1], x: atvSlots[1].x, y: atvSlots[1].y, scale: atvSlots[1].scale });
      if (assigned[0]) underPassengers.push({ type: assigned[0], x: atvSlots[0].x, y: atvSlots[0].y, scale: atvSlots[0].scale });
      if (assigned[2]) overPassengers.push({ type: assigned[2], x: atvSlots[2].x, y: atvSlots[2].y, scale: atvSlots[2].scale });
    }

    var wheelPhase = time * Math.max(8, (player.vx || 360) * 0.04);
    var wingPhase = player.isGliding ? time * 16 : time * 8;

    // (a) 底层主坐骑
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

    // (b) 中后排叠乘伙伴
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

    // (c) 主角奶蛙
    var pose = 'ski';
    if (player.sleeping) pose = 'sleep';
    else if (player.tumbling || player.tumbled || player.state === 'tumble') pose = 'crash';
    else if (isFlipping) pose = 'flip';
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
      drawFallbackPlayer(ctx, player, time, flame, pose);
      ctx.restore();
    }

    // (d) 顶部/头顶始祖鸟等叠乘伙伴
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

    // (e) 摔倒冒星动画（晕乎乎旋转金星）
    if (pose === 'crash') {
      this._drawDizzyStars(ctx, riderOffsetX, riderOffsetY - (hasCharSprites ? 28 : 44), time);
    }

    // (f) 睡觉呼呼 Zzz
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

  // --- 5.8 粒子系统渲染（草花/雪花/落地火焰/飞木屑/碎石/泥浆/金星） ---
  NSRenderer.prototype.drawParticles = function (ctx, particlePool, viewLeft, viewRight) {
    var items = Array.isArray(particlePool)
      ? particlePool
      : (particlePool && Array.isArray(particlePool.items) ? particlePool.items : null);
    if (!items || items.length === 0) return;

    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      if (!p || p.active === false) continue;
      if (p.x < viewLeft - 70 || p.x > viewRight + 70) continue;

      var maxL = p.maxLife || 0.6;
      var t = clamp((p.life || 0) / maxL, 0, 1);
      var size = lerp(p.size || 6, p.sizeEnd != null ? p.sizeEnd : 1, t);
      var alpha = (1 - t) * (p.alpha != null ? p.alpha : 1);
      if (alpha <= 0.02 || size <= 0.3) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);

      if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color || '#ffe45e';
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
        ctx.fillStyle = p.color || '#ff7b24';
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.15, size * 0.72, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = p.color2 || '#fff9db';
        ctx.beginPath();
        ctx.arc(size * 0.16, 0, size * 0.4, 0, TWO_PI);
        ctx.fill();
      } else if (p.kind === 'wood') {
        ctx.fillStyle = p.color || '#f4b829';
        ctx.fillRect(-size * 0.75, -size * 0.26, size * 1.5, size * 0.52);
        ctx.fillStyle = p.color2 || '#fff3bf';
        ctx.fillRect(-size * 0.6, -size * 0.22, size * 1.2, size * 0.14);
      } else if (p.kind === 'rock') {
        ctx.fillStyle = p.color || '#8d9b97';
        ctx.beginPath();
        ctx.moveTo(-size * 0.6, -size * 0.2);
        ctx.lineTo(0, -size * 0.72);
        ctx.lineTo(size * 0.65, -size * 0.1);
        ctx.lineTo(size * 0.35, size * 0.62);
        ctx.lineTo(-size * 0.45, size * 0.52);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'mud' || p.kind === 'dust') {
        ctx.fillStyle = p.color || '#7a4b29';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.56, 0, TWO_PI);
        ctx.fill();
      } else {
        // 草花/雪花溅射
        ctx.fillStyle = p.color || '#d9f7b5';
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.78, size * 0.32, 0, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  // --- 5.9 左侧翻滚泥石流巨墙（完美覆盖 0.46 极宽视野） ---
  NSRenderer.prototype.drawMudslideWave = function (ctx, mudslideX, terrain, cameraX, cameraY, w, h, time) {
    if (typeof mudslideX !== 'number' || !isFinite(mudslideX)) return;
    if (mudslideX < cameraX - 380) return;

    var frontY = getTerrainHeight(terrain, mudslideX);
    var leftEdge = Math.min(cameraX - 420, mudslideX - Math.max(w * 0.9, 680));
    var topY = Math.min(cameraY - 380, frontY - Math.max(h, 580) - 260);
    var bottomY = Math.max(cameraY + h + 620, frontY + 620);
    var crestY = frontY - 185;

    ctx.save();

    // 1) 左侧厚重泥石流主体墙（绝无穿帮缝隙）
    var backG = ctx.createLinearGradient(leftEdge, topY, mudslideX + 60, bottomY);
    backG.addColorStop(0, '#361c0e');
    backG.addColorStop(0.55, '#59331b');
    backG.addColorStop(1, '#29150a');
    ctx.fillStyle = backG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, topY);
    ctx.lineTo(mudslideX - 24, topY);
    var wallStep = Math.max(28, Math.round((frontY + 60 - topY) / 34));
    for (var sy = topY; sy <= frontY + 60; sy += wallStep) {
      var wave = Math.sin(sy * 0.045 - time * 8.2) * 18;
      ctx.lineTo(mudslideX + 20 + wave, sy);
    }
    ctx.lineTo(mudslideX + 42, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    // 2) 优先调用 SlopeWorldSprites.drawLandslide 绘制翻滚前锋巨浪
    var ws = global.SlopeWorldSprites;
    if (ws && typeof ws.drawLandslide === 'function') {
      var waveH = clamp(h * 0.5, 270, 440);
      ws.drawLandslide(ctx, mudslideX + 18, frontY + 12, waveH, time);
      ctx.restore();
      return;
    }

    // 3) 内置泥浪 + 滚动碎石 + 扬尘兜底
    var mainG = ctx.createLinearGradient(mudslideX - 220, crestY, mudslideX + 70, frontY + 50);
    mainG.addColorStop(0, '#4f2c16');
    mainG.addColorStop(0.5, '#784626');
    mainG.addColorStop(0.88, '#965c34');
    mainG.addColorStop(1, '#ba7e4d');
    ctx.fillStyle = mainG;
    ctx.beginPath();
    ctx.moveTo(leftEdge, topY);
    ctx.lineTo(mudslideX - 18, crestY - 12);
    ctx.quadraticCurveTo(mudslideX + 80, crestY + 18 + Math.sin(time * 9) * 10, mudslideX + 40, crestY + 78);
    ctx.quadraticCurveTo(mudslideX + 96, frontY - 34, mudslideX + 56, frontY + 20);
    ctx.lineTo(mudslideX + 34, bottomY);
    ctx.lineTo(leftEdge, bottomY);
    ctx.closePath();
    ctx.fill();

    // 翻滚泥团与碎石块
    for (var i = 0; i < 9; i++) {
      var f = i / 8;
      var py = lerp(crestY - 16, frontY + 16, f);
      var px = mudslideX + 26 + Math.sin(time * 10 + i * 1.4) * 22 + Math.sin(f * Math.PI) * 26;
      var r = 16 + (i % 3) * 8 + Math.sin(time * 12 + i) * 3;
      ctx.fillStyle = i % 2 === 0 ? '#a87043' : '#63391e';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TWO_PI);
      ctx.fill();
      if (i % 3 === 0) {
        ctx.fillStyle = '#5e6b68';
        ctx.beginPath();
        ctx.ellipse(px + 10, py + 4, 8, 6, time * 5 + i, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  // --- 5.10 屏幕空间：速度线 + 左侧泥石流距离预警胶囊（泥石流 XXm） ---
  NSRenderer.prototype.drawSpeedLines = function (ctx, w, h, speed, flame, time) {
    var intensity = clamp((speed - 450) / 460, 0, 1);
    if (flame) intensity = Math.max(intensity, 0.84);
    if (intensity <= 0.04) return;

    ctx.save();
    if (flame) {
      var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.34, w * 0.5, h * 0.5, w * 0.72);
      vg.addColorStop(0, 'rgba(255, 160, 40, 0)');
      vg.addColorStop(1, 'rgba(255, 102, 24, 0.22)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    var count = Math.round(9 + intensity * 14);
    ctx.lineCap = 'round';
    for (var i = 0; i < count; i++) {
      var seed = hash1(i * 23.7);
      var edgeZone = (i % 2 === 0) ? (seed * h * 0.3) : (h - seed * h * 0.3);
      var len = 68 + hash1(i * 11.3) * 145 * intensity;
      var sx = w - ((time * (950 + seed * 680) + i * 173) % (w + len + 80)) + 40;
      var sy = edgeZone + Math.sin(i * 4.1) * 16;

      ctx.strokeStyle = flame
        ? (i % 3 === 0 ? 'rgba(255, 242, 168, ' + (0.44 * intensity).toFixed(2) + ')' : 'rgba(255, 146, 43, ' + (0.36 * intensity).toFixed(2) + ')')
        : ('rgba(255, 255, 255, ' + (0.26 * intensity).toFixed(2) + ')');
      ctx.lineWidth = flame ? (2.2 + (i % 3)) : (1.5 + (i % 2));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - len, sy - len * 0.14);
      ctx.stroke();
    }
    ctx.restore();
  };

  NSRenderer.prototype.drawMudslideAlertMarker = function (ctx, w, h, player, mudslideX, cameraX, time, state) {
    if (!player || player.sleeping || typeof mudslideX !== 'number' || !isFinite(mudslideX)) return;
    if (state && (state.phase === 'start' || state.mode === 'title')) return;

    var distPx = Math.max(0, player.x - mudslideX);
    var ppm = getPixelsPerMeter();
    var distM = Math.max(0, Math.round(distPx / ppm));
    var isDanger = distPx < 260;
    var dangerT = isDanger ? clamp(1 - distPx / 260, 0, 1) : 0;

    // 外部缩小时自动反向等比补偿，保证预警胶囊在任何缩放倍率下始终精致可读
    var uiScale = (state && state._internalZoomApplied) ? 1.0 : clamp(w / 960, 0.92, 2.15);

    ctx.save();
    // 危急靠近时仅在左缘叠一层柔和红晕
    if (isDanger) {
      var glowPulse = 0.5 + 0.5 * Math.sin(time * 10);
      var edgeW = Math.min(w * 0.14, 145 * uiScale);
      var maxAlpha = 0.10 + dangerT * 0.18 + glowPulse * 0.06;
      var redGlow = ctx.createLinearGradient(0, 0, edgeW, 0);
      redGlow.addColorStop(0, 'rgba(228, 52, 64, ' + maxAlpha.toFixed(3) + ')');
      redGlow.addColorStop(0.55, 'rgba(228, 52, 64, ' + (maxAlpha * 0.35).toFixed(3) + ')');
      redGlow.addColorStop(1, 'rgba(228, 52, 64, 0)');
      ctx.fillStyle = redGlow;
      ctx.fillRect(0, 0, edgeW, h);
    }

    // 当泥石流清晰在屏内且尚未进危急态时隐藏胶囊；在视野外较远或危急逼近时醒目展示「泥石流 XXm」
    if (!isDanger && mudslideX > cameraX + 60) {
      ctx.restore();
      return;
    }

    var vibX = isDanger ? Math.sin(time * 36) * (1.2 + dangerT * 2.0) : 0;
    var vibY = isDanger ? Math.cos(time * 29) * (0.9 + dangerT * 1.4) : 0;
    var pulse = isDanger ? (1 + Math.sin(time * 11) * 0.04) : 1;

    var bx = 14 * uiScale + vibX * uiScale;
    var by = clamp(h * 0.46, 74 * uiScale, h - 74 * uiScale) + vibY * uiScale;

    ctx.translate(bx, by);
    ctx.scale(uiScale * pulse, uiScale * pulse);

    var label = '泥石流 ' + distM + 'm';
    ctx.font = '800 12.5px "PingFang SC","Microsoft YaHei",sans-serif';
    var textW = ctx.measureText(label).width;
    var pillW = Math.ceil(textW + 30);
    var pillH = 26;
    var pillY = -pillH * 0.5;

    ctx.fillStyle = isDanger ? 'rgba(218, 44, 44, 0.90)' : 'rgba(38, 24, 15, 0.72)';
    drawRoundedRectPath(ctx, 0, pillY, pillW, pillH, pillH * 0.5);
    ctx.fill();

    ctx.strokeStyle = isDanger
      ? 'rgba(255, 242, 242, 0.95)'
      : (distPx < 520 ? 'rgba(255, 214, 72, 0.85)' : 'rgba(255, 238, 196, 0.56)');
    ctx.lineWidth = isDanger ? 2.0 : 1.4;
    ctx.stroke();

    // 左侧小三角箭头 ◀
    ctx.fillStyle = isDanger ? '#ffffff' : '#ffd84a';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(15.5, -4.4);
    ctx.lineTo(15.5, 4.4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 21, 0.5);
    ctx.restore();
  };

  // --- 5.11 清爽偏离主角不遮挡的连击/空翻飘字 ---
  NSRenderer.prototype.drawFloatingTexts = function (ctx, texts, cameraX, cameraY, player, zoomScale) {
    if (!Array.isArray(texts) || texts.length === 0) return;

    var z = (typeof zoomScale === 'number' && zoomScale > 0) ? zoomScale : 1;
    var playerSx = player ? (player.x - cameraX) * z : -9999;
    var playerSy = player ? (player.y - cameraY) * z : -9999;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < texts.length; i++) {
      var ft = texts[i];
      if (!ft || !ft.text) continue;
      var maxL = ft.maxLife || 1.1;
      var t = clamp((ft.life || 0) / maxL, 0, 1);
      var pop = t < 0.18 ? lerp(0.55, 1.16, t / 0.18) : lerp(1.16, 0.96, (t - 0.18) / 0.82);
      var alpha = t > 0.72 ? clamp(1 - (t - 0.72) / 0.28, 0, 1) : 1;

      var sx = ft.screenSpace ? ft.x : (ft.x - cameraX) * z;
      var sy = ft.screenSpace ? ft.y : (ft.y - cameraY) * z;

      // 自动避让主角身躯：若太靠近主角中心，向右上偏移并向上错位，绝不遮挡人物动作
      if (!ft.screenSpace && player) {
        var dx = sx - playerSx;
        var dy = sy - playerSy;
        if (Math.abs(dx) < 58 && dy > -56 && dy < 32) {
          sx = playerSx + 54;
          sy = Math.min(sy, playerSy - 66) - (i % 3) * 18;
        }
      }

      var scale = (ft.scale || 1) * pop;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);

      var fontSize = ft.isTrick ? 21 : 16.5;
      ctx.font = '900 ' + fontSize + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = ft.isTrick ? 5.2 : 4.0;
      ctx.strokeStyle = ft.strokeColor || '#4a2500';
      ctx.strokeText(ft.text, 0, 0);

      ctx.fillStyle = ft.color || '#ffe066';
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  /**
   * 结算界面个人最佳轻量兜底同步（仅在进入 gameover 时触发一次，绝不每帧操作 DOM）
   */
  NSRenderer.prototype._syncGameOverBestOnce = function (phase) {
    if (phase !== 'gameover') {
      this._syncedOverBest = false;
      return;
    }
    if (this._syncedOverBest || typeof document === 'undefined') return;
    this._syncedOverBest = true;

    var el = document.getElementById('finalBestVal');
    if (!el) return;
    var cur = (el.textContent || '').trim();
    if (cur && cur !== '—' && cur !== '-') return;

    try {
      var cfg = getConfig();
      var key = (cfg && cfg.STORAGE && cfg.STORAGE.recordsKey) || 'naiwa_slope_records_v1';
      var raw = global.localStorage && global.localStorage.getItem(key);
      if (!raw) return;
      var rec = JSON.parse(raw);
      if (rec && (rec.bestScore > 0 || rec.bestDistance > 0)) {
        el.textContent = Math.floor(rec.bestScore || 0) + ' 分 · ' + Math.floor(rec.bestDistance || 0) + 'm';
      }
    } catch (e) {
      // 忽略隐私存储限制
    }
  };

  // --------------------------------------------------------------------------
  // 6. 统一渲染入口 render(ctx, state)
  //    兼容两种模式：
  //    A) 内置 Pony-Wings 高空缩放镜头模式（未传外部 cameraX/cameraY 或 manageCamera:true）
  //    B) 外部已缩放画布兼容模式（传入 cameraX/cameraY 与 visW/visH，如 SlopeGame）
  // --------------------------------------------------------------------------
  NSRenderer.prototype.render = function (ctx, state) {
    if (!ctx) return;
    state = state || {};

    var w = state.width || state.viewW || (ctx.canvas ? ctx.canvas.width : 960);
    var h = state.height || state.viewH || (ctx.canvas ? ctx.canvas.height : 540);
    var time = typeof state.time === 'number' ? state.time : (this._lastTime + 0.016);
    var dt = typeof state.dt === 'number' && isFinite(state.dt)
      ? clamp(state.dt, 0.001, 0.05)
      : clamp(time - this._lastTime, 0.001, 0.05);
    this._lastTime = time;

    var player = state.player || null;
    var terrain = state.terrain || null;
    var entities = state.entities || null;

    this._syncGameOverBestOnce(state.phase);

    var useInternalCamera = Boolean(
      state.manageCamera === true ||
      state.useInternalCamera === true ||
      (typeof state.cameraX !== 'number' && !(state.camera && typeof state.camera.x === 'number'))
    );

    var cameraX = 0;
    var cameraY = 0;
    var shakeX = 0;
    var shakeY = 0;
    var zoom = 1.0;
    var worldW = w;
    var worldH = h;

    if (useInternalCamera) {
      var cam = this.updateCamera(player, terrain, w, h, dt);
      cameraX = cam.x;
      cameraY = cam.y;
      shakeX = state.shakeX != null ? state.shakeX : cam.shakeX;
      shakeY = state.shakeY != null ? state.shakeY : cam.shakeY;
      zoom = cam.zoom;
      worldW = w / zoom;
      worldH = h / zoom;
    } else {
      var extCam = state.camera || {};
      cameraX = typeof state.cameraX === 'number' ? state.cameraX : (extCam.x || 0);
      cameraY = typeof state.cameraY === 'number' ? state.cameraY : (extCam.y || 0);
      shakeX = state.shakeX || extCam.shakeX || 0;
      shakeY = state.shakeY || extCam.shakeY || 0;
      zoom = typeof state.zoom === 'number' ? state.zoom : (extCam.zoom || 1.0);
    }

    var ppm = getPixelsPerMeter();
    var distanceM = typeof state.distanceM === 'number'
      ? state.distanceM
      : (typeof state.distance === 'number'
        ? state.distance
        : (player ? Math.max(0, (player.x - 280) / ppm) : Math.max(0, cameraX / ppm)));

    var mudslideX = typeof state.mudslideX === 'number'
      ? state.mudslideX
      : (state.mudslide && typeof state.mudslide.x === 'number' ? state.mudslide.x : null);

    var speed = typeof state.speed === 'number'
      ? state.speed
      : (player && typeof player.vx === 'number' ? Math.abs(player.vx) : 340);

    var flame = isPlayerFlame(player, state);
    var tr = getBiomeBlendState(distanceM);
    var pal = buildBlendedPalette(tr);

    // 1) 屏幕空间：晴朗天空 + 2 层远景雾蒙蒙森林山峦视差
    this.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed);

    // 2) 世界空间（100% 水平不旋转，按需施加 Pony-Wings 高空缩放倍率）
    ctx.save();
    if (useInternalCamera && Math.abs(zoom - 1) > 0.002) {
      ctx.scale(zoom, zoom);
    }
    ctx.translate(-(cameraX - shakeX), -(cameraY - shakeY));

    var marginX = Math.max(240, Math.round(worldW * 0.18));
    var viewLeft = cameraX - marginX;
    var viewRight = cameraX + worldW + marginX;

    this.drawSlopeEdgeForest(ctx, terrain, pal, tr, viewLeft, viewRight);
    this.drawTerrain(ctx, worldW, worldH, cameraX, cameraY, terrain, pal, tr, time);
    this.drawWorldEntities(ctx, entities, pal, time, viewLeft, viewRight);
    this.drawPlayerAndStack(ctx, player, terrain, time, state);

    if (entities && entities.particles) {
      this.drawParticles(ctx, entities.particles, viewLeft, viewRight);
    } else if (state.particles) {
      this.drawParticles(ctx, state.particles, viewLeft, viewRight);
    }

    this.drawMudslideWave(ctx, mudslideX, terrain, cameraX, cameraY, worldW, worldH, time);
    ctx.restore();

    // 3) 前景低矮灌木视差
    this.drawForegroundForest(ctx, w, h, cameraX, pal);

    // 4) 屏幕空间：速度线 + 泥石流距离预警胶囊 + 偏离主角不遮挡的连击飘字
    this.drawSpeedLines(ctx, w, h, speed, flame, time);
    var alertState = {
      phase: state.phase,
      mode: state.mode,
      _internalZoomApplied: useInternalCamera
    };
    this.drawMudslideAlertMarker(ctx, w, h, player, mudslideX, cameraX, time, alertState);

    var textZoom = useInternalCamera ? zoom : 1;
    if (entities && entities.floatingTexts) {
      this.drawFloatingTexts(ctx, entities.floatingTexts, cameraX, cameraY, player, textZoom);
    }
    if (Array.isArray(state.floatingTexts)) {
      this.drawFloatingTexts(ctx, state.floatingTexts, cameraX, cameraY, player, textZoom);
    }
    if (Array.isArray(state.trickTexts)) {
      this.drawFloatingTexts(ctx, state.trickTexts, cameraX, cameraY, player, textZoom);
    }
  };

  // --------------------------------------------------------------------------
  // 7. 全局导出 window.NSRenderer（并同步挂载 window.SlopeRenderer 无缝兼容）
  // --------------------------------------------------------------------------
  var defaultInstance = new NSRenderer();

  var NSRendererExport = {
    DEFAULT_BIOMES: DEFAULT_BIOMES,
    MAX_CAM_TILT_RAD: MAX_CAM_TILT_RAD,
    CAM_MIN_ZOOM: CAM_MIN_ZOOM,
    CAM_MAX_ZOOM: CAM_MAX_ZOOM,
    Renderer: NSRenderer,
    createRenderer: function (opts) {
      return new NSRenderer(opts);
    },
    getCamera: function () {
      return defaultInstance.camera;
    },
    resetCamera: function (player, terrain, viewW, viewH) {
      return defaultInstance.resetCamera(player, terrain, viewW, viewH);
    },
    updateCamera: function (player, terrain, viewW, viewH, dt) {
      return defaultInstance.updateCamera(player, terrain, viewW, viewH, dt);
    },
    computeCameraTarget: function (player, terrain, viewW, viewH, currentCam, dt) {
      return defaultInstance.computeCameraTarget(player, terrain, viewW, viewH, currentCam, dt);
    },
    addShake: function (amp) {
      return defaultInstance.addShake(amp);
    },
    render: function (ctx, state) {
      return defaultInstance.render(ctx, state);
    },
    drawBackground: function (ctx, w, h, cameraX, cameraY, time, tr, pal, speed) {
      return defaultInstance.drawBackground(ctx, w, h, cameraX, cameraY, time, tr, pal, speed);
    },
    drawSlopeEdgeForest: function (ctx, terrain, pal, tr, viewLeft, viewRight) {
      return defaultInstance.drawSlopeEdgeForest(ctx, terrain, pal, tr, viewLeft, viewRight);
    },
    drawForegroundForest: function (ctx, w, h, cameraX, pal) {
      return defaultInstance.drawForegroundForest(ctx, w, h, cameraX, pal);
    },
    drawCliffSections: function () {
      return defaultInstance.drawCliffSections();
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
    drawFloatingTexts: function (ctx, texts, cameraX, cameraY, player, zoomScale) {
      return defaultInstance.drawFloatingTexts(ctx, texts, cameraX, cameraY, player, zoomScale);
    },
    getBiomeBlendState: getBiomeBlendState,
    buildBlendedPalette: buildBlendedPalette
  };

  global.NSRenderer = NSRendererExport;
  global.SlopeRenderer = NSRendererExport;
})(typeof window !== 'undefined' ? window : globalThis);
