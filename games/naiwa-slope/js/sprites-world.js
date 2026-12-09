/* ==========================================================================
   《奶蛙大滑坡 / Naiwa Big Slope》黄色森林建筑、悬崖峭壁、道具、泥石流与林木建模库
   文件：games/naiwa-slope/js/sprites-world.js
   规范：
   - 纯原生 Canvas 2D，挂载 window.SlopeWorldSprites，严禁 ES Module
   - 全程零阴影模糊滤镜，以多层渐变、柔光高光与局部 AO 营造卡通软粘土立体感
   - 配色准则：除绿色森林环境（松/枫/古树、悬崖岩层、青石苔藓、棕泥石流）外，
     木屋、跳台、路标、木箱与金币全部采用温暖的奶黄/暖金色系
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  /* ========================================================================
     一、通用色板与辅助绘制原语
     ======================================================================== */

  var PAL = {
    cabinWall: { hi: '#FFF5B8', mid: '#FAD45A', warm: '#E5A226', deep: '#B16D10' },
    cabinRoof: { hi: '#FFE98A', mid: '#F4B62A', warm: '#D88212', deep: '#9A4E08' },
    rampWood:  { hi: '#FFF4AE', mid: '#F9C938', warm: '#DF9418', deep: '#A05B0A' },
    crateWood: { hi: '#FFF3B0', mid: '#F7C948', warm: '#DD951F', deep: '#9E5C0C' },
    signWood:  { hi: '#FFF8C4', mid: '#FCD95B', warm: '#E4A322', deep: '#A9690E' },
    goldCoin:  { hi: '#FFFDF0', mid: '#FFE45E', warm: '#F4A918', deep: '#B86906' },
    stone:     { hi: '#B7C4C9', mid: '#7E8F96', warm: '#56666D', deep: '#354248' },
    moss:      { hi: '#B8EC70', mid: '#6EC243', warm: '#3F8E2A', deep: '#245B1A' },
    bark:      { hi: '#A8794E', mid: '#7B5130', warm: '#56351D', deep: '#351F10' },
    mud:       { hi: '#B28454', mid: '#845934', warm: '#5D3B20', deep: '#3A2311' }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function drawRoundRectPath(ctx, x, y, w, h, r) {
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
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

  function makeRadial(ctx, cx, cy, r, pal, lx, ly) {
    var p = pal || PAL.cabinWall;
    var ox = lx != null ? lx : -r * 0.28;
    var oy = ly != null ? ly : -r * 0.32;
    var g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.06, cx, cy, Math.max(1, r));
    g.addColorStop(0, p.hi);
    g.addColorStop(0.45, p.mid);
    g.addColorStop(0.80, p.warm);
    g.addColorStop(1, p.deep);
    return g;
  }

  function drawSoftShadow(ctx, x, y, rx, ry, rot, alpha, rgb) {
    var a = alpha == null ? 0.28 : alpha;
    var c = rgb || '28, 48, 20';
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(0.001, rx));
    var g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, 'rgba(' + c + ', ' + a.toFixed(3) + ')');
    g.addColorStop(0.60, 'rgba(' + c + ', ' + (a * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + c + ', 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawGloss(ctx, x, y, rx, ry, rot, alpha) {
    var a = alpha == null ? 0.42 : alpha;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(0.001, rx));
    var g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    g.addColorStop(0, 'rgba(255, 255, 240, ' + a.toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(255, 252, 224, ' + (a * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 250, 215, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 绘制单根飞溅奶黄木条（供碎裂木屋/木箱复用）
  function drawYellowPlankPiece(ctx, x, y, w, h, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (alpha != null && alpha < 1) ctx.globalAlpha = clamp(alpha, 0, 1);

    var g = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    g.addColorStop(0, '#FFF4AD');
    g.addColorStop(0.52, '#F7C63C');
    g.addColorStop(1, '#C57B14');
    ctx.fillStyle = g;
    drawRoundRectPath(ctx, -w * 0.5, -h * 0.5, w, h, Math.min(2.5, h * 0.35));
    ctx.fill();

    // 锯齿断口亮边 + 木纹细线
    ctx.strokeStyle = 'rgba(138, 76, 12, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 252, 226, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.35, -h * 0.12);
    ctx.lineTo(w * 0.32, -h * 0.12);
    ctx.stroke();

    ctx.restore();
  }

  /* ========================================================================
     二、1. drawYellowCabin(ctx, x, y, angle, broken, opts)
     可爱的奶黄色森林木屋（斜坡黄木屋顶可当跳台、暖黄墙板、小窗户与烟囱）
     锚点：(x, y) 为木屋底部接地中心
     ======================================================================== */

  function drawYellowCabin(ctx, x, y, angle, broken, opts) {
    if (!ctx) return;
    var o = opts || {};
    var scale = o.scale == null ? 1 : o.scale;
    var t = typeof o.time === 'number' ? o.time : 0;
    var isBroken = !!broken;
    var burst = typeof broken === 'number' ? clamp(broken, 0, 1.5) : (isBroken ? 1 : 0);

    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (scale !== 1) ctx.scale(scale, scale);

    // 接地大柔影
    drawSoftShadow(ctx, 2, 2, 82, 13, 0, isBroken ? 0.22 : 0.32, '24, 46, 18');

    // 1) 烟囱（位于屋顶右侧高坡处，暖黄砖块 + 奶油烟圈）
    ctx.save();
    if (isBroken) {
      ctx.translate(42 + burst * 18, -76 - burst * 10);
      ctx.rotate(0.45 + burst * 0.35);
    } else {
      ctx.translate(38, -72);
    }
    var chimG = ctx.createLinearGradient(-10, -24, 12, 6);
    chimG.addColorStop(0, '#FFE88A');
    chimG.addColorStop(0.55, '#E49E24');
    chimG.addColorStop(1, '#A55E0C');
    ctx.fillStyle = chimG;
    drawRoundRectPath(ctx, -10, -24, 20, 32, 3);
    ctx.fill();
    // 烟囱暖黄砌块纹理
    ctx.strokeStyle = 'rgba(130, 72, 10, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.lineTo(10, -14);
    ctx.moveTo(-10, -5); ctx.lineTo(10, -5);
    ctx.moveTo(0, -24); ctx.lineTo(0, -14);
    ctx.moveTo(-4, -14); ctx.lineTo(-4, -5);
    ctx.moveTo(4, -5); ctx.lineTo(4, 4);
    ctx.stroke();
    // 烟囱厚沿盖帽
    ctx.fillStyle = '#FFF3B0';
    drawRoundRectPath(ctx, -12.5, -28, 25, 6.5, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(162, 96, 14, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 完好态袅袅奶油小烟团
    if (!isBroken) {
      for (var si = 0; si < 3; si++) {
        var sp = (t * 0.45 + si * 0.33) % 1;
        var sx = 2 + Math.sin(t * 2.2 + si * 1.8) * 5 + sp * 10;
        var sy = -34 - sp * 26;
        var sr = 4.5 + sp * 6.5;
        var sa = Math.sin(sp * Math.PI) * 0.62;
        ctx.fillStyle = 'rgba(255, 251, 232, ' + sa.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();

    // 2) 木屋主体暖黄木板墙面（左矮右高，与可起跳斜坡屋顶严密衔接）
    ctx.save();
    if (isBroken) {
      // 撞碎态：墙体后半截残存，前半截裂开倾倒
      ctx.fillStyle = makeRadial(ctx, -20, -26, 65, PAL.cabinWall);
      ctx.beginPath();
      ctx.moveTo(-62, 0);
      ctx.lineTo(-62, -40);
      ctx.lineTo(8, -60);
      ctx.lineTo(14, -44);
      ctx.lineTo(4, -30);
      ctx.lineTo(18, -16);
      ctx.lineTo(10, 0);
      ctx.closePath();
      ctx.fill();

      // 残壁水平木板拼缝
      ctx.strokeStyle = 'rgba(146, 86, 14, 0.34)';
      ctx.lineWidth = 1.4;
      for (var bp = 1; bp <= 3; bp++) {
        var by = -bp * 12;
        ctx.beginPath();
        ctx.moveTo(-61, by);
        ctx.lineTo(Math.min(12, 8 + bp * 2), by);
        ctx.stroke();
      }

      // 倾斜飞裂的右侧残墙
      ctx.save();
      ctx.translate(44 + burst * 8, -16 - burst * 4);
      ctx.rotate(0.28 + burst * 0.14);
      ctx.fillStyle = makeRadial(ctx, 0, 0, 38, PAL.cabinWall);
      ctx.beginPath();
      ctx.moveTo(-18, 18);
      ctx.lineTo(-22, -26);
      ctx.lineTo(18, -36);
      ctx.lineTo(22, 18);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(146, 86, 14, 0.40)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    } else {
      // 完好态：饱满圆润暖黄墙面
      var wallG = ctx.createLinearGradient(-64, -76, 64, 0);
      wallG.addColorStop(0, '#FFF5B8');
      wallG.addColorStop(0.45, '#FAD252');
      wallG.addColorStop(0.85, '#E49D24');
      wallG.addColorStop(1, '#BC7312');
      ctx.fillStyle = wallG;
      ctx.beginPath();
      ctx.moveTo(-62, 0);
      ctx.lineTo(-62, -40);
      ctx.lineTo(62, -74);
      ctx.lineTo(62, 0);
      ctx.closePath();
      ctx.fill();

      // 水平拼接原木墙板纹路与柔光边
      for (var py = -12; py >= -64; py -= 12) {
        var leftX = -62;
        var rightX = 62;
        if (py < -40) {
          // 与斜坡屋顶线交点：y = -40 + (x + 62) * (-34 / 124)
          leftX = -62 + ((-40 - py) / 34) * 124;
        }
        ctx.strokeStyle = 'rgba(148, 84, 12, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(leftX + 1, py);
        ctx.lineTo(rightX - 1, py);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 252, 224, 0.34)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(leftX + 1, py + 1.6);
        ctx.lineTo(rightX - 1, py + 1.6);
        ctx.stroke();
      }

      // 左右暖黄包角立柱 + 厚实木地基
      ctx.fillStyle = '#E0971E';
      drawRoundRectPath(ctx, -65, -42, 7.5, 42, 3);
      ctx.fill();
      drawRoundRectPath(ctx, 57.5, -75, 7.5, 75, 3);
      ctx.fill();

      ctx.fillStyle = '#C47B14';
      drawRoundRectPath(ctx, -67, -6.5, 134, 7.5, 3.5);
      ctx.fill();
      drawGloss(ctx, -18, -4.5, 36, 1.5, 0, 0.35);

      // 3) 拱顶暖黄小木门（左侧偏中）
      ctx.save();
      ctx.translate(-26, 0);
      drawSoftShadow(ctx, 0, -2, 16, 4, 0, 0.20, '112, 62, 10');
      // 门框
      ctx.fillStyle = '#C47A14';
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-14, -22);
      ctx.arc(0, -22, 14, Math.PI, 0);
      ctx.lineTo(14, 0);
      ctx.closePath();
      ctx.fill();
      // 门板
      var doorG = ctx.createLinearGradient(-11, -34, 11, 0);
      doorG.addColorStop(0, '#F7C948');
      doorG.addColorStop(0.5, '#DC921A');
      doorG.addColorStop(1, '#A6610C');
      ctx.fillStyle = doorG;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-11, -21);
      ctx.arc(0, -21, 11, Math.PI, 0);
      ctx.lineTo(11, 0);
      ctx.closePath();
      ctx.fill();
      // 门板竖缝与亮金门把手
      ctx.strokeStyle = 'rgba(122, 66, 8, 0.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, -31); ctx.lineTo(-4, -1);
      ctx.moveTo(4, -31); ctx.lineTo(4, -1);
      ctx.stroke();
      ctx.fillStyle = '#FFF5B2';
      ctx.beginPath();
      ctx.arc(6.8, -14, 2.3, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // 4) 温馨亮窗（右侧，透出暖金室内灯光 + 十字奶黄窗棂 + 花台）
      ctx.save();
      ctx.translate(22, -32);
      // 窗框外阴影
      drawSoftShadow(ctx, 0, 12, 19, 4.5, 0, 0.22, '124, 70, 10');
      // 暖光玻璃
      var winG = ctx.createRadialGradient(-3, -4, 2, 0, 0, 20);
      winG.addColorStop(0, '#FFFFFF');
      winG.addColorStop(0.42, '#FFF3A8');
      winG.addColorStop(0.85, '#FBBF24');
      winG.addColorStop(1, '#D97706');
      ctx.fillStyle = winG;
      drawRoundRectPath(ctx, -14, -13, 28, 25, 5);
      ctx.fill();

      // 奶白小窗帘弧角
      ctx.fillStyle = 'rgba(255, 250, 232, 0.72)';
      ctx.beginPath();
      ctx.moveTo(-13, -12);
      ctx.quadraticCurveTo(-5, -8, -13, 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, -12);
      ctx.quadraticCurveTo(5, -8, 13, 1);
      ctx.closePath();
      ctx.fill();

      // 十字窗棂与圆角窗框
      ctx.strokeStyle = '#C97F14';
      ctx.lineWidth = 3.2;
      drawRoundRectPath(ctx, -14, -13, 28, 25, 5);
      ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -13); ctx.lineTo(0, 12);
      ctx.moveTo(-14, -1); ctx.lineTo(14, -1);
      ctx.stroke();

      // 窗台厚奶黄托板
      ctx.fillStyle = '#FFE47A';
      drawRoundRectPath(ctx, -17, 10.5, 34, 5.2, 2.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(156, 90, 12, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // 屋檐下方贴墙柔和投影
      ctx.fillStyle = 'rgba(128, 70, 10, 0.22)';
      ctx.beginPath();
      ctx.moveTo(-62, -40);
      ctx.lineTo(62, -74);
      ctx.lineTo(62, -65);
      ctx.lineTo(-62, -31);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 5) 标志性斜坡黄木屋顶（左低右高，天然越野起跳坡道！）
    if (!isBroken) {
      ctx.save();
      // 屋顶厚实下缘暗层
      ctx.fillStyle = '#A85E0B';
      ctx.beginPath();
      ctx.moveTo(-76, -34);
      ctx.lineTo(74, -77);
      ctx.lineTo(76, -68);
      ctx.lineTo(-73, -27);
      ctx.closePath();
      ctx.fill();

      // 屋顶暖黄木瓦主坡面
      var roofG = ctx.createLinearGradient(-74, -44, 72, -88);
      roofG.addColorStop(0, '#F7BE2C');
      roofG.addColorStop(0.5, '#FFE474');
      roofG.addColorStop(1, '#FFF6B8');
      ctx.fillStyle = roofG;
      ctx.beginPath();
      ctx.moveTo(-78, -39);
      ctx.lineTo(73, -83);
      ctx.quadraticCurveTo(78, -84, 77, -77);
      ctx.lineTo(74, -73);
      ctx.lineTo(-74, -31);
      ctx.quadraticCurveTo(-79, -31, -78, -39);
      ctx.closePath();
      ctx.fill();

      // 屋顶木瓦分段刻线与光滑反光
      ctx.strokeStyle = 'rgba(166, 98, 14, 0.35)';
      ctx.lineWidth = 1.4;
      for (var ri = 0; ri < 6; ri++) {
        var rf = (ri + 0.5) / 6;
        var rx1 = lerp(-70, 68, rf);
        var ry1 = lerp(-37, -77, rf);
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx1 + 3, ry1 + 7);
        ctx.stroke();
      }
      drawGloss(ctx, 2, -60, 56, 3.2, -0.28, 0.50);

      // 屋顶右端起跳方向小装饰箭头（暗示玩家可踩屋顶冲飞！）
      ctx.save();
      ctx.translate(46, -71);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(255, 253, 240, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -3); ctx.lineTo(-2, 0); ctx.lineTo(-8, 3);
      ctx.moveTo(0, -3); ctx.lineTo(6, 0); ctx.lineTo(0, 3);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    } else {
      // 撞碎态：飞溅崩碎的奶黄屋顶木板、碎木屑与烟尘团
      var pieces = [
        { x: -46, y: -48, w: 48, h: 10, rot: -0.35, dx: -14, dy: -10, dr: -0.18 },
        { x: -2,  y: -68, w: 44, h: 10, rot: -0.10, dx: 6,   dy: -24, dr: 0.25 },
        { x: 44,  y: -80, w: 42, h: 9.5, rot: 0.32, dx: 24,  dy: -18, dr: 0.42 },
        { x: 18,  y: -44, w: 28, h: 7.5, rot: 0.65, dx: 18,  dy: -6,  dr: 0.55 },
        { x: -16, y: -26, w: 24, h: 7,   rot: -0.58, dx: -10, dy: -4, dr: -0.45 },
        { x: 58,  y: -36, w: 22, h: 6.5, rot: 0.92, dx: 28,  dy: -2,  dr: 0.60 },
        { x: -6,  y: -86, w: 16, h: 5.5, rot: 0.48, dx: 8,   dy: -28, dr: 0.72 }
      ];
      for (var pi = 0; pi < pieces.length; pi++) {
        var pc = pieces[pi];
        drawYellowPlankPiece(
          ctx,
          pc.x + pc.dx * burst,
          pc.y + pc.dy * burst,
          pc.w,
          pc.h,
          pc.rot + pc.dr * burst,
          1 - Math.max(0, burst - 1) * 0.6
        );
      }

      // 撞击崩裂暖黄尘雾团
      var puffs = [
        { x: -12, y: -38, r: 18 },
        { x: 16,  y: -52, r: 22 },
        { x: 34,  y: -28, r: 16 },
        { x: -34, y: -22, r: 14 }
      ];
      for (var di = 0; di < puffs.length; di++) {
        var pf = puffs[di];
        var dg = ctx.createRadialGradient(pf.x, pf.y, 2, pf.x, pf.y, pf.r * (0.8 + burst * 0.35));
        dg.addColorStop(0, 'rgba(255, 246, 206, 0.55)');
        dg.addColorStop(0.65, 'rgba(244, 202, 112, 0.25)');
        dg.addColorStop(1, 'rgba(244, 202, 112, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(pf.x, pf.y, pf.r * (0.8 + burst * 0.35), 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     二-B、drawCliffEdge(ctx, x, y, depth, opts)
     带分层岩石剖面、悬垂草皮苔藓、垂挂藤蔓与碎石掉落的悬崖峭壁断崖
     锚点：(x, y) 为断崖顶部边缘唇口（默认左侧为崖体、右侧为万丈深渊；opts.side === 'right' 时水平镜像）
     ======================================================================== */

  function drawCliffEdge(ctx, x, y, depth, opts) {
    if (!ctx) return;
    var o = opts || {};
    var d = Math.max(48, typeof depth === 'number' && isFinite(depth) ? depth : 220);
    var w = Math.max(64, typeof o.width === 'number' && isFinite(o.width) ? o.width : clamp(d * 0.52, 86, 138));
    var t = typeof o.time === 'number' ? o.time : 0;
    var sideSign = o.side === 'right' ? -1 : 1;

    ctx.save();
    ctx.translate(x, y);
    if (sideSign < 0) ctx.scale(-1, 1);

    // 悬崖峭壁轮廓采样点（从顶部 y=0 向下至 y=d，呈阶梯状岩石断崖外凸造型）
    var y1 = d * 0.17;
    var y2 = d * 0.36;
    var y3 = d * 0.56;
    var y4 = d * 0.78;

    // 1) 主体岩石剖面底色（多层地质垂直渐变）
    var cliffGrad = ctx.createLinearGradient(-w * 0.35, 0, w * 0.25, d);
    cliffGrad.addColorStop(0, '#6F7B80');
    cliffGrad.addColorStop(0.24, '#5E6E76');
    cliffGrad.addColorStop(0.55, '#47555D');
    cliffGrad.addColorStop(0.84, '#323D44');
    cliffGrad.addColorStop(1, '#1E262B');

    ctx.fillStyle = cliffGrad;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(6, 0);
    // 顶部风化岩肩
    ctx.lineTo(10, y1 * 0.65);
    ctx.lineTo(3, y1);
    // 第二阶中层花岗岩岩台
    ctx.lineTo(14, y1 + (y2 - y1) * 0.38);
    ctx.lineTo(11, y2);
    ctx.lineTo(0, y2 + (y3 - y2) * 0.22);
    // 第三阶突出岩脊
    ctx.lineTo(16, y3 * 0.92);
    ctx.lineTo(12, y3 + (y4 - y3) * 0.35);
    ctx.lineTo(2, y4);
    // 底部深渊基岩
    ctx.lineTo(8, d * 0.92);
    ctx.lineTo(2, d);
    ctx.lineTo(-w, d);
    ctx.closePath();
    ctx.fill();

    // 2) 分层地质岩层带（4 层斜向沉积岩纹理 + 亮面削切高光 + 暗部岩缝）
    var strata = [
      {
        yTop: 4, yBot: y1 + 4, xRightTop: 7, xRightBot: 4,
        c0: '#84745C', c1: '#5E513F', rim: 'rgba(244, 224, 186, 0.22)'
      },
      {
        yTop: y1 + 2, yBot: y2 + 3, xRightTop: 12, xRightBot: 10,
        c0: '#8697A0', c1: '#55656E', rim: 'rgba(222, 240, 248, 0.26)'
      },
      {
        yTop: y2 + 1, yBot: y3 + 6, xRightTop: 11, xRightBot: 13,
        c0: '#687983', c1: '#414F57', rim: 'rgba(205, 228, 240, 0.22)'
      },
      {
        yTop: y3 + 4, yBot: y4 + 4, xRightTop: 12, xRightBot: 3,
        c0: '#4F5E66', c1: '#2D373E', rim: 'rgba(182, 208, 222, 0.16)'
      }
    ];

    for (var si = 0; si < strata.length; si++) {
      var st = strata[si];
      var sg = ctx.createLinearGradient(-w * 0.6, st.yTop, st.xRightTop, st.yBot);
      sg.addColorStop(0, st.c0);
      sg.addColorStop(1, st.c1);
      ctx.fillStyle = sg;

      ctx.beginPath();
      ctx.moveTo(-w + 2, st.yTop + 8);
      ctx.quadraticCurveTo(-w * 0.45, st.yTop - 3, st.xRightTop, st.yTop);
      ctx.lineTo(st.xRightBot, st.yBot);
      ctx.quadraticCurveTo(-w * 0.42, st.yBot - 5, -w + 2, st.yBot + 6);
      ctx.closePath();
      ctx.fill();

      // 岩层顶棱受光高光线
      ctx.strokeStyle = st.rim;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-w * 0.82, st.yTop + 3);
      ctx.quadraticCurveTo(-w * 0.36, st.yTop - 2, st.xRightTop - 2, st.yTop + 1);
      ctx.stroke();

      // 岩层底部深色地质接缝
      ctx.strokeStyle = 'rgba(20, 28, 32, 0.48)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-w * 0.88, st.yBot + 4);
      ctx.quadraticCurveTo(-w * 0.38, st.yBot - 4, st.xRightBot - 1, st.yBot);
      ctx.stroke();
    }

    // 3) 峭壁表面立体岩块切面与纵向节理裂隙
    var facets = [
      { x: -w * 0.24, y: y1 * 0.85, rx: 16, ry: 11, rot: -0.18, hi: '#94A4AD', lo: '#4B5A62' },
      { x: -w * 0.56, y: y2 * 0.82, rx: 20, ry: 13, rot: 0.14,  hi: '#7E8F98', lo: '#3F4D54' },
      { x: -w * 0.18, y: y3 * 0.88, rx: 15, ry: 12, rot: -0.22, hi: '#748690', lo: '#36434A' },
      { x: -w * 0.48, y: y4 * 0.90, rx: 18, ry: 12, rot: 0.10,  hi: '#5B6B73', lo: '#273137' }
    ];
    for (var fi = 0; fi < facets.length; fi++) {
      var fc = facets[fi];
      if (fc.y + fc.ry > d - 6) continue;
      ctx.save();
      ctx.translate(fc.x, fc.y);
      ctx.rotate(fc.rot);
      var fg = ctx.createLinearGradient(-fc.rx, -fc.ry, fc.rx, fc.ry);
      fg.addColorStop(0, fc.hi);
      fg.addColorStop(1, fc.lo);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-fc.rx, -fc.ry * 0.25);
      ctx.lineTo(-fc.rx * 0.35, -fc.ry);
      ctx.lineTo(fc.rx * 0.75, -fc.ry * 0.72);
      ctx.lineTo(fc.rx, fc.ry * 0.45);
      ctx.lineTo(fc.rx * 0.15, fc.ry);
      ctx.lineTo(-fc.rx * 0.82, fc.ry * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 30, 35, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 纵向岩壁裂纹
    ctx.strokeStyle = 'rgba(18, 25, 30, 0.52)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, y1 * 0.4);
    ctx.lineTo(-18, y1 * 1.15);
    ctx.lineTo(-11, y2 * 0.95);
    ctx.moveTo(-w * 0.38, y2 * 0.45);
    ctx.lineTo(-w * 0.44, y3 * 0.85);
    ctx.lineTo(-w * 0.36, y4 * 0.75);
    ctx.stroke();

    // 悬崖外缘硬朗暗青轮廓线（一眼可辨的断崖边界）
    ctx.strokeStyle = '#1E282D';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(10, y1 * 0.65);
    ctx.lineTo(3, y1);
    ctx.lineTo(14, y1 + (y2 - y1) * 0.38);
    ctx.lineTo(11, y2);
    ctx.lineTo(0, y2 + (y3 - y2) * 0.22);
    ctx.lineTo(16, y3 * 0.92);
    ctx.lineTo(12, y3 + (y4 - y3) * 0.35);
    ctx.lineTo(2, y4);
    ctx.lineTo(8, d * 0.92);
    ctx.lineTo(2, d);
    ctx.stroke();

    // 4) 垂挂藤蔓（从崖顶草檐与中层岩台垂落，带嫩绿心形叶片与微风摆动）
    var vines = [
      { vx: 11,  vy: 8,         len: Math.min(d * 0.62, 118), amp: 4.2, ph: 0.3, leaves: 6 },
      { vx: 4,   vy: 10,        len: Math.min(d * 0.46, 86),  amp: 3.4, ph: 1.7, leaves: 5 },
      { vx: -10, vy: 11,        len: Math.min(d * 0.36, 68),  amp: 2.6, ph: 2.9, leaves: 4 },
      { vx: 12,  vy: y2 - 2,    len: Math.min(d * 0.38, 74),  amp: 3.8, ph: 4.1, leaves: 4 },
      { vx: -26, vy: 12,        len: Math.min(d * 0.28, 52),  amp: 2.0, ph: 5.0, leaves: 3 }
    ];
    for (var vi = 0; vi < vines.length; vi++) {
      var vn = vines[vi];
      if (vn.vy + 18 > d) continue;
      var vLen = Math.min(vn.len, d - vn.vy - 6);
      var sway1 = Math.sin(t * 2.4 + vn.ph) * vn.amp;
      var sway2 = Math.cos(t * 2.0 + vn.ph * 1.3) * (vn.amp * 1.25);

      ctx.strokeStyle = '#3B7D25';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(vn.vx, vn.vy);
      ctx.bezierCurveTo(
        vn.vx + sway1, vn.vy + vLen * 0.36,
        vn.vx - sway1 * 0.7 + sway2 * 0.4, vn.vy + vLen * 0.72,
        vn.vx + sway2, vn.vy + vLen
      );
      ctx.stroke();

      // 藤蔓两侧成对嫩绿叶片
      for (var li = 1; li <= vn.leaves; li++) {
        var lf = li / (vn.leaves + 0.5);
        var lx = vn.vx + lerp(sway1 * 0.5, sway2, lf);
        var ly = vn.vy + vLen * lf;
        var lDir = (li % 2 === 0) ? 1 : -1;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(lDir * 0.58 + sway2 * 0.03);
        ctx.fillStyle = li % 2 === 0 ? '#78D246' : '#58B434';
        ctx.beginPath();
        ctx.ellipse(lDir * 4.2, 0, 4.8, 2.5, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }

    // 5) 顶部外挑草皮与厚苔藓唇边（悬垂在断崖最上方，形成强烈明暗对比）
    // 草檐下方投影 AO
    ctx.fillStyle = 'rgba(16, 32, 16, 0.44)';
    ctx.beginPath();
    ctx.moveTo(-w, 12);
    ctx.lineTo(13, 12);
    ctx.quadraticCurveTo(9, 20, 2, 18);
    ctx.quadraticCurveTo(-8, 24, -18, 17);
    ctx.quadraticCurveTo(-30, 23, -42, 16);
    ctx.lineTo(-w, 18);
    ctx.closePath();
    ctx.fill();

    // 丰厚翠绿悬垂草皮垫
    var turfG = ctx.createLinearGradient(0, -6, 0, 16);
    turfG.addColorStop(0, '#A6E864');
    turfG.addColorStop(0.55, '#62BC3C');
    turfG.addColorStop(1, '#367C24');
    ctx.fillStyle = turfG;
    ctx.beginPath();
    ctx.moveTo(-w, -4);
    ctx.lineTo(12, -4);
    ctx.quadraticCurveTo(18, 2, 14, 10);
    ctx.quadraticCurveTo(8, 15, 2, 11);
    ctx.quadraticCurveTo(-5, 17, -14, 11);
    ctx.quadraticCurveTo(-22, 16, -32, 10);
    ctx.quadraticCurveTo(-44, 15, -56, 10);
    ctx.lineTo(-w, 12);
    ctx.closePath();
    ctx.fill();

    // 悬垂草皮高光边与崖边小蕨草簇
    ctx.strokeStyle = 'rgba(232, 255, 186, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w + 4, -2);
    ctx.lineTo(11, -2);
    ctx.stroke();

    ctx.strokeStyle = '#4A9C2E';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -3); ctx.quadraticCurveTo(8, -11, 13, -12);
    ctx.moveTo(1, -3); ctx.quadraticCurveTo(2, -13, 5, -15);
    ctx.moveTo(-16, -3); ctx.quadraticCurveTo(-19, -11, -23, -12);
    ctx.stroke();

    // 6) 断崖外侧碎石掉落与细尘（增强悬崖险峻动感）
    var fallingRocks = [
      { ox: 18, yFrac: 0.14, r: 4.6, spd: 0.42, ph: 0.12, rotSpd: 3.4 },
      { ox: 25, yFrac: 0.32, r: 3.4, spd: 0.50, ph: 0.48, rotSpd: -4.2 },
      { ox: 15, yFrac: 0.50, r: 5.4, spd: 0.38, ph: 0.76, rotSpd: 2.8 },
      { ox: 29, yFrac: 0.66, r: 3.0, spd: 0.56, ph: 0.25, rotSpd: 5.0 },
      { ox: 20, yFrac: 0.80, r: 4.2, spd: 0.46, ph: 0.61, rotSpd: -3.5 },
      { ox: 12, yFrac: 0.24, r: 2.4, spd: 0.62, ph: 0.88, rotSpd: 4.5 }
    ];
    for (var ri = 0; ri < fallingRocks.length; ri++) {
      var fr = fallingRocks[ri];
      var cycle = (t * fr.spd + fr.ph) % 1;
      var ry = 14 + cycle * Math.max(36, d - 22);
      var rx = fr.ox + cycle * 9 + Math.sin(cycle * 6.28 + ri) * 2.5;
      var alpha = Math.sin(cycle * Math.PI);
      if (alpha <= 0.04) continue;

      ctx.save();
      ctx.globalAlpha = clamp(alpha * 1.15, 0, 0.95);
      // 碎石坠落速度尾迹线
      ctx.strokeStyle = 'rgba(216, 228, 232, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx - 1, ry - 4);
      ctx.lineTo(rx - 3, ry - 14 - fr.r * 1.5);
      ctx.stroke();

      // 棱角小碎石块
      ctx.translate(rx, ry);
      ctx.rotate(t * fr.rotSpd + ri * 1.1);
      ctx.fillStyle = ri % 2 === 0 ? '#7D8E96' : '#5B6B73';
      ctx.beginPath();
      ctx.moveTo(-fr.r, -fr.r * 0.3);
      ctx.lineTo(-fr.r * 0.2, -fr.r);
      ctx.lineTo(fr.r * 0.9, -fr.r * 0.4);
      ctx.lineTo(fr.r * 0.6, fr.r * 0.85);
      ctx.lineTo(-fr.r * 0.7, fr.r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#263238';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ========================================================================
     三、2. drawProp(ctx, type, x, y, angle, opts)
     支持 'rock' | 'stump' | 'yellow_ramp' | 'yellow_sign' | 'yellow_crate' | 'coin'
     轮廓更大更清晰，一眼可辨
     ======================================================================== */

  // 2A. 森林青灰苔藓巨石 ('rock') — 放大加厚、多棱岩面 + 浓密苔藓冠 + 清晰暗青轮廓
  function drawPropRock(ctx, opts) {
    var variant = (opts && opts.variant) || 0;
    ctx.save();
    drawSoftShadow(ctx, 2, 3, 44, 10.5, 0, 0.34, '20, 38, 18');

    // 主巨石躯体（宽 76px × 高 44px，棱角分明的软粘土岩石轮廓）
    ctx.fillStyle = makeRadial(ctx, -6, -22, 46, PAL.stone, -14, -16);
    ctx.beginPath();
    ctx.moveTo(-36, 1);
    ctx.lineTo(-38, -14);
    ctx.quadraticCurveTo(-34, -32, -14, -41);
    ctx.quadraticCurveTo(4, -46, 22, -36);
    ctx.quadraticCurveTo(37, -25, 38, -9);
    ctx.lineTo(34, 2);
    ctx.lineTo(-30, 2);
    ctx.quadraticCurveTo(-35, 2, -36, 1);
    ctx.closePath();
    ctx.fill();

    // 岩体右下背光斜面与左侧受光切面（增强立体体块感）
    ctx.fillStyle = 'rgba(34, 46, 52, 0.34)';
    ctx.beginPath();
    ctx.moveTo(8, -32);
    ctx.quadraticCurveTo(28, -26, 36, -9);
    ctx.lineTo(33, 2);
    ctx.lineTo(4, 2);
    ctx.quadraticCurveTo(10, -16, 8, -32);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(218, 232, 238, 0.24)';
    ctx.beginPath();
    ctx.moveTo(-32, -12);
    ctx.quadraticCurveTo(-28, -28, -12, -36);
    ctx.lineTo(-4, -22);
    ctx.lineTo(-22, -8);
    ctx.closePath();
    ctx.fill();

    // 巨石清晰外轮廓线
    ctx.strokeStyle = '#2B373D';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, 1);
    ctx.lineTo(-38, -14);
    ctx.quadraticCurveTo(-34, -32, -14, -41);
    ctx.quadraticCurveTo(4, -46, 22, -36);
    ctx.quadraticCurveTo(37, -25, 38, -9);
    ctx.lineTo(34, 2);
    ctx.closePath();
    ctx.stroke();

    // 右侧附属青灰岩块
    ctx.fillStyle = makeRadial(ctx, 28, -9, 19, PAL.stone, -4, -6);
    ctx.beginPath();
    ctx.ellipse(29, -8, 14.5, 10.2, 0.16, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#2B373D';
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // 左侧小碎石点缀
    ctx.fillStyle = '#6D7E85';
    ctx.beginPath();
    ctx.ellipse(-34, -3, 7.5, 5.2, -0.2, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#2B373D';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 石面深邃裂隙纹路
    ctx.strokeStyle = 'rgba(32, 44, 50, 0.52)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, -20);
    ctx.lineTo(-4, -15);
    ctx.lineTo(6, -19);
    ctx.moveTo(-4, -15);
    ctx.lineTo(2, -5);
    ctx.stroke();

    // 顶部与肩部丰厚翠绿丝绒苔藓层
    ctx.fillStyle = makeRadial(ctx, -4, -36, 30, PAL.moss, -8, -8);
    ctx.beginPath();
    ctx.moveTo(-30, -21);
    ctx.bezierCurveTo(-27, -38, -10, -45, 8, -42);
    ctx.bezierCurveTo(21, -39, 28, -29, 23, -22);
    ctx.bezierCurveTo(16, -18, 11, -26, 4, -22);
    ctx.bezierCurveTo(-3, -18, -9, -26, -16, -21);
    ctx.bezierCurveTo(-22, -17, -27, -17, -30, -21);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#235418';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 苔藓表面嫩绿高光与小草芽
    drawGloss(ctx, -6, -35, 12, 4.4, -0.15, 0.42);
    if (variant % 2 === 0) {
      ctx.strokeStyle = '#5CB436';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -40); ctx.quadraticCurveTo(-12, -49, -16, -47);
      ctx.moveTo(-6, -40); ctx.quadraticCurveTo(-2, -50, 2, -48);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 2B. 树桩 / 横向倒木 ('stump') — 更大更粗壮，树皮纹与亮金年轮切面一眼可辨
  function drawPropStump(ctx, opts) {
    var isLog = opts && (opts.variant === 'log' || opts.variant === 'fallen');
    ctx.save();

    if (isLog) {
      // 森林粗壮横向倒木（宽 88px × 高 28px）
      drawSoftShadow(ctx, 0, 3, 48, 9, 0, 0.34, '22, 40, 16');

      var logG = ctx.createLinearGradient(0, -27, 0, 2);
      logG.addColorStop(0, '#B88454');
      logG.addColorStop(0.45, '#825632');
      logG.addColorStop(1, '#442814');
      ctx.fillStyle = logG;
      ctx.beginPath();
      ctx.moveTo(-40, -25);
      ctx.lineTo(32, -26);
      ctx.quadraticCurveTo(44, -13, 32, 0);
      ctx.lineTo(-40, 0);
      ctx.quadraticCurveTo(-48, -12.5, -40, -25);
      ctx.closePath();
      ctx.fill();

      // 截断小侧枝桩（增强倒木辨识度）
      ctx.fillStyle = '#754B2A';
      ctx.beginPath();
      ctx.moveTo(-14, -24);
      ctx.lineTo(-20, -34);
      ctx.lineTo(-11, -35);
      ctx.lineTo(-5, -24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F7E0B0';
      ctx.beginPath();
      ctx.ellipse(-15.5, -34.5, 4.5, 1.8, -0.1, 0, TWO_PI);
      ctx.fill();

      // 清晰暗褐外轮廓
      ctx.strokeStyle = '#331C0D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-40, -25);
      ctx.lineTo(32, -26);
      ctx.quadraticCurveTo(44, -13, 32, 0);
      ctx.lineTo(-40, 0);
      ctx.quadraticCurveTo(-48, -12.5, -40, -25);
      ctx.closePath();
      ctx.stroke();

      // 树皮横条纹
      ctx.strokeStyle = 'rgba(44, 24, 10, 0.48)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-28, -18); ctx.lineTo(12, -18.5);
      ctx.moveTo(-18, -10); ctx.lineTo(18, -10.5);
      ctx.moveTo(-32, -5);  ctx.lineTo(-4, -5.5);
      ctx.stroke();

      // 右侧大尺寸奶油金年轮截面
      ctx.fillStyle = '#FCE6B4';
      ctx.beginPath();
      ctx.ellipse(32, -13, 8.2, 12.8, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#5B3719';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.strokeStyle = '#BA7D3A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(32, -13, 5.2, 8.2, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(32, -13, 2.2, 3.6, 0, 0, TWO_PI);
      ctx.stroke();

      // 倒木上方嫩绿苔藓垫
      ctx.fillStyle = makeRadial(ctx, -4, -24, 16, PAL.moss);
      ctx.beginPath();
      ctx.ellipse(-4, -24.5, 15, 5.0, -0.04, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#275A1B';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      // 粗壮盘根老树桩（宽 68px × 高 38px）
      drawSoftShadow(ctx, 0, 3, 36, 9, 0, 0.34, '22, 40, 16');

      var barkG = ctx.createLinearGradient(-28, -22, 28, -14);
      barkG.addColorStop(0, '#B58252');
      barkG.addColorStop(0.45, '#825530');
      barkG.addColorStop(0.85, '#56341A');
      barkG.addColorStop(1, '#3A210F');
      ctx.fillStyle = barkG;
      ctx.beginPath();
      ctx.moveTo(-34, 2);
      ctx.bezierCurveTo(-25, -6, -22, -22, -21, -35);
      ctx.lineTo(21, -35);
      ctx.bezierCurveTo(22, -22, 25, -6, 34, 2);
      ctx.quadraticCurveTo(14, 5, 0, 2);
      ctx.quadraticCurveTo(-14, 5, -34, 2);
      ctx.closePath();
      ctx.fill();

      // 树桩清晰暗褐外轮廓
      ctx.strokeStyle = '#331C0D';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 树皮竖向裂纹
      ctx.strokeStyle = 'rgba(38, 19, 8, 0.50)';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-13, -27); ctx.quadraticCurveTo(-14, -14, -19, -1);
      ctx.moveTo(0, -28);   ctx.lineTo(1, -2);
      ctx.moveTo(13, -27);  ctx.quadraticCurveTo(14, -14, 19, -1);
      ctx.stroke();

      // 顶面宽大奶油金年轮切面
      ctx.fillStyle = '#FCE8BA';
      ctx.beginPath();
      ctx.ellipse(0, -35, 21.2, 7.6, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#5E381A';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = '#C48A45';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, -35, 14.5, 5.1, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -35, 7.6, 2.7, 0, 0, TWO_PI);
      ctx.stroke();

      // 侧边嫩绿小枝芽 + 奶黄小蘑菇
      ctx.strokeStyle = '#55B032';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(20, -18);
      ctx.quadraticCurveTo(28, -26, 31, -33);
      ctx.stroke();
      ctx.fillStyle = '#8BE055';
      ctx.beginPath();
      ctx.ellipse(33, -34, 6.4, 3.4, -0.5, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#FFF3CC';
      ctx.fillRect(-26, -10, 4.4, 9);
      ctx.fillStyle = makeRadial(ctx, -23.8, -12, 8, PAL.cabinWall);
      ctx.beginPath();
      ctx.arc(-23.8, -10, 7.4, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8C520C';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.restore();
  }

  // 2C. 偏黄木质越野跳台 + 箭头标志 ('yellow_ramp') — 加宽加高，轮廓醒目
  function drawPropYellowRamp(ctx) {
    ctx.save();
    drawSoftShadow(ctx, 2, 3, 68, 11, 0, 0.32, '24, 44, 18');

    // 后方暖黄木支撑三角架（宽 120px × 高 52px）
    ctx.fillStyle = '#B56B0E';
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.lineTo(56, -48);
    ctx.lineTo(56, 0);
    ctx.closePath();
    ctx.fill();

    // 桁架中空透风窗口（增强木质结构精致感）
    ctx.fillStyle = 'rgba(64, 36, 8, 0.46)';
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.lineTo(18, -22);
    ctx.lineTo(18, -4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26, -4);
    ctx.lineTo(48, -35);
    ctx.lineTo(48, -4);
    ctx.closePath();
    ctx.fill();

    // 奶黄粗木立柱与底梁
    ctx.fillStyle = '#E8A222';
    drawRoundRectPath(ctx, 47, -48, 10, 48, 3);
    ctx.fill();
    drawRoundRectPath(ctx, 16, -31, 9, 31, 2.5);
    ctx.fill();
    drawRoundRectPath(ctx, -60, -6, 118, 7, 3);
    ctx.fill();

    // 宽厚斜坡起跳面板（明亮奶黄渐变）
    var deckG = ctx.createLinearGradient(-62, -5, 60, -54);
    deckG.addColorStop(0, '#F5B828');
    deckG.addColorStop(0.45, '#FFE46E');
    deckG.addColorStop(1, '#FFF8BE');
    ctx.fillStyle = deckG;
    ctx.beginPath();
    ctx.moveTo(-63, -2);
    ctx.lineTo(56, -54);
    ctx.quadraticCurveTo(62, -55, 62, -48);
    ctx.lineTo(58, -41);
    ctx.lineTo(-56, 1.5);
    ctx.quadraticCurveTo(-64, 3, -63, -2);
    ctx.closePath();
    ctx.fill();

    // 跳台整体深焦糖轮廓描边（远距离一眼看清起跳坡）
    ctx.strokeStyle = '#7A4208';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 面板亮边缘高光
    ctx.strokeStyle = 'rgba(255, 255, 244, 0.82)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-58, -4);
    ctx.lineTo(56, -52);
    ctx.stroke();

    // 醒目冲坡三箭头涂装看板（位于跳台侧面）
    ctx.save();
    ctx.translate(6, -21);
    ctx.rotate(-0.40);
    ctx.fillStyle = '#FFF6BE';
    drawRoundRectPath(ctx, -26, -8.5, 54, 17, 6);
    ctx.fill();
    ctx.strokeStyle = '#A85E0B';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 3 枚醒目橙红加速箭头 >>>
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ai = -1; ai <= 1; ai++) {
      var ax = ai * 13;
      ctx.beginPath();
      ctx.moveTo(ax - 4.5, -4.5);
      ctx.lineTo(ax + 3.5, 0);
      ctx.lineTo(ax - 4.5, 4.5);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  // 2D. 悬崖 / 落石偏黄木质警示牌 ('yellow_sign') — 加大菱形牌面 + 清晰断崖落石与感叹号
  function drawPropYellowSign(ctx, opts) {
    var tilt = opts && opts.tilt ? opts.tilt : 0.04;
    ctx.save();
    drawSoftShadow(ctx, 0, 3, 22, 6, 0, 0.32, '22, 42, 16');

    ctx.rotate(tilt);

    // 暖黄木立柱 + 底部稳固基石
    var postG = ctx.createLinearGradient(-5, -64, 6, 0);
    postG.addColorStop(0, '#FFE47A');
    postG.addColorStop(0.55, '#DF981E');
    postG.addColorStop(1, '#9E580A');
    ctx.fillStyle = postG;
    drawRoundRectPath(ctx, -5.5, -64, 11, 65, 3.5);
    ctx.fill();
    ctx.strokeStyle = '#6E3C08';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 底部小土墩与护柱青石
    ctx.fillStyle = '#687880';
    ctx.beginPath();
    ctx.ellipse(-7, -1, 6.5, 4.2, -0.15, 0, TWO_PI);
    ctx.ellipse(7, -1, 6.0, 3.8, 0.15, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#2B373D';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 加大菱形圆角偏黄木质警示牌板（44×44，对角跨度 ~62px）
    ctx.save();
    ctx.translate(0, -56);
    ctx.rotate(Math.PI * 0.25);

    // 牌板外厚边
    ctx.fillStyle = '#B86E0E';
    drawRoundRectPath(ctx, -23, -23, 47, 47, 7);
    ctx.fill();

    // 偏黄亮面木板
    ctx.fillStyle = makeRadial(ctx, -3, -3, 36, PAL.signWood, -8, -8);
    drawRoundRectPath(ctx, -22, -22, 44, 44, 6.5);
    ctx.fill();

    // 外轮廓深焦糖描边
    ctx.strokeStyle = '#6E3C08';
    ctx.lineWidth = 2.4;
    drawRoundRectPath(ctx, -22.5, -22.5, 45, 45, 7);
    ctx.stroke();

    // 内框焦糖警示边线
    ctx.strokeStyle = '#C2670A';
    ctx.lineWidth = 2.8;
    drawRoundRectPath(ctx, -17.2, -17.2, 34.4, 34.4, 4.2);
    ctx.stroke();
    ctx.restore();

    // 牌面图标：悬崖断崖 + 坠落碎石 + 醒目红色感叹号（一眼看懂前方有悬崖/落石）
    ctx.save();
    ctx.translate(0, -56);
    ctx.fillStyle = '#4A2506';
    // 左侧陡峭悬崖断崖剪影
    ctx.beginPath();
    ctx.moveTo(-14, 11);
    ctx.lineTo(-14, -5);
    ctx.lineTo(-3, -5);
    ctx.lineTo(-1, 2);
    ctx.lineTo(-4, 11);
    ctx.closePath();
    ctx.fill();

    // 断崖边缘掉落的两颗落石
    ctx.beginPath();
    ctx.arc(3.5, -1.5, 3.3, 0, TWO_PI);
    ctx.arc(8.5, 5.5, 2.7, 0, TWO_PI);
    ctx.fill();

    // 右上方醒目红色感叹号 !
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8.5, -16);
    ctx.lineTo(8.5, -8.5);
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(8.5, -4.2, 1.9, 0, TWO_PI);
    ctx.fill();

    // 牌板顶部柔光
    drawGloss(ctx, -5, -15, 10, 3.6, -0.6, 0.46);
    ctx.restore();

    ctx.restore();
  }

  // 2E. 可撞碎奶黄零食木箱 ('yellow_crate')
  function drawPropYellowCrate(ctx, opts) {
    var broken = !!(opts && opts.broken);
    ctx.save();
    drawSoftShadow(ctx, 0, 2, 24, 6, 0, broken ? 0.18 : 0.30, '24, 44, 18');

    if (broken) {
      // 撞碎飞散的奶黄箱板 + 飞溅奶黄零食脆片
      drawYellowPlankPiece(ctx, -18, -14, 26, 7.5, -0.62, 0.95);
      drawYellowPlankPiece(ctx, 18, -20, 24, 7.5, 0.55, 0.95);
      drawYellowPlankPiece(ctx, 2, -32, 22, 6.8, 0.18, 0.92);
      drawYellowPlankPiece(ctx, -8, -5, 20, 6.5, -0.14, 0.96);
      // 飞溅金黄零食小饼干/薯片
      var snacks = [
        { x: -12, y: -26, r: 3.4 },
        { x: 10,  y: -28, r: 3.0 },
        { x: 24,  y: -10, r: 2.8 },
        { x: -24, y: -6,  r: 2.6 }
      ];
      for (var si = 0; si < snacks.length; si++) {
        ctx.fillStyle = si % 2 === 0 ? '#FDE047' : '#FDBA74';
        ctx.beginPath();
        ctx.ellipse(snacks[si].x, snacks[si].y, snacks[si].r, snacks[si].r * 0.68, si, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // 完好奶黄木箱主体（36×36 圆角立体箱）
    var s = 36;
    var hs = s * 0.5;
    ctx.fillStyle = makeRadial(ctx, -3, -hs, 30, PAL.crateWood, -10, -10);
    drawRoundRectPath(ctx, -hs, -s, s, s, 5);
    ctx.fill();

    // 内部拼板竖纹
    ctx.strokeStyle = 'rgba(154, 88, 12, 0.32)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-6, -s + 4); ctx.lineTo(-6, -4);
    ctx.moveTo(6, -s + 4); ctx.lineTo(6, -4);
    ctx.stroke();

    // 斜向加强木条
    ctx.strokeStyle = '#E8A524';
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(-hs + 5, -s + 5);
    ctx.lineTo(hs - 5, -5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(146, 82, 10, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 厚实暖黄四周外框
    ctx.strokeStyle = '#D98F16';
    ctx.lineWidth = 5.2;
    drawRoundRectPath(ctx, -hs + 2.6, -s + 2.6, s - 5.2, s - 5.2, 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 72, 10, 0.42)';
    ctx.lineWidth = 1.2;
    drawRoundRectPath(ctx, -hs, -s, s, s, 5);
    ctx.stroke();

    // 四角圆润金属铆钉
    var rivets = [
      [-hs + 5.5, -s + 5.5], [hs - 5.5, -s + 5.5],
      [-hs + 5.5, -5.5],     [hs - 5.5, -5.5]
    ];
    ctx.fillStyle = '#8C520C';
    for (var ri = 0; ri < rivets.length; ri++) {
      ctx.beginPath();
      ctx.arc(rivets[ri][0], rivets[ri][1], 1.7, 0, TWO_PI);
      ctx.fill();
    }

    // 中央可爱零食奶豆印章徽标
    ctx.fillStyle = '#FFF9D6';
    ctx.beginPath();
    ctx.arc(0, -hs, 7.6, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#C97B10';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 印章里的小笑脸奶豆
    ctx.fillStyle = '#5B370C';
    ctx.beginPath();
    ctx.arc(-2.4, -hs - 1.0, 1.1, 0, TWO_PI);
    ctx.arc(2.4, -hs - 1.0, 1.1, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#5B370C';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.4, -hs + 1.8);
    ctx.quadraticCurveTo(0, -hs + 3.8, 2.4, -hs + 1.8);
    ctx.stroke();

    drawGloss(ctx, -6, -s + 6, 9, 3, -0.15, 0.45);
    ctx.restore();
  }

  // 2F. 发光金色奶豆 / 小奶瓶金币 ('coin')
  function drawPropCoin(ctx, opts) {
    var t = opts && typeof opts.time === 'number' ? opts.time : 0;
    var isBottle = opts && opts.variant === 'bottle';
    var bob = Math.sin(t * 5.4) * 2.4;
    var pulse = 0.5 + 0.5 * Math.sin(t * 7.2);
    var spinScaleX = 0.84 + 0.16 * Math.abs(Math.cos(t * 3.4));

    ctx.save();
    ctx.translate(0, bob);

    // 外层金色柔光晕（纯径向渐变）
    var auraR = 19 + pulse * 3.5;
    var ag = ctx.createRadialGradient(0, 0, 3, 0, 0, auraR);
    ag.addColorStop(0, 'rgba(255, 248, 175, ' + (0.48 + pulse * 0.18).toFixed(2) + ')');
    ag.addColorStop(0.55, 'rgba(251, 191, 36, 0.24)');
    ag.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.scale(spinScaleX, 1);

    if (isBottle) {
      // 小金奶瓶造型
      ctx.fillStyle = makeRadial(ctx, 0, 2, 13, PAL.goldCoin, -3, -4);
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.bezierCurveTo(-8.5, 0, -8.5, 11, 0, 11.5);
      ctx.bezierCurveTo(8.5, 11, 8.5, 0, 6, -6);
      ctx.closePath();
      ctx.fill();

      // 奶瓶亮白瓶颈与金盖
      ctx.fillStyle = '#FFFDF2';
      drawRoundRectPath(ctx, -4.8, -10, 9.6, 4.5, 2);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -11.5, 3.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // 瓶身小笑脸
      ctx.fillStyle = '#5A3408';
      ctx.beginPath();
      ctx.arc(-2.5, 1.8, 1.15, 0, TWO_PI);
      ctx.arc(2.5, 1.8, 1.15, 0, TWO_PI);
      ctx.fill();
      drawGloss(ctx, -3.2, 0.5, 2.2, 5.2, -0.1, 0.58);
    } else {
      // 发光金色圆润奶豆金币
      // 外圈厚度金边
      ctx.fillStyle = '#C97A0A';
      ctx.beginPath();
      ctx.arc(1.2, 0.8, 11.4, 0, TWO_PI);
      ctx.fill();

      // 饱满软粘土金奶豆本体
      ctx.fillStyle = makeRadial(ctx, -1, -1, 12.2, PAL.goldCoin, -4, -4);
      ctx.beginPath();
      ctx.arc(0, 0, 11.2, 0, TWO_PI);
      ctx.fill();

      // 精致内浮雕金环
      ctx.strokeStyle = 'rgba(186, 108, 8, 0.42)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, TWO_PI);
      ctx.stroke();

      // 可爱呆萌奶豆黑豆眼与小微笑
      ctx.fillStyle = '#2B1B08';
      ctx.beginPath();
      ctx.arc(-3.6, -1.2, 1.55, 0, TWO_PI);
      ctx.arc(3.6, -1.2, 1.55, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-4.1, -1.7, 0.55, 0, TWO_PI);
      ctx.arc(3.1, -1.7, 0.55, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#5C370B';
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2.2, 2.4);
      ctx.quadraticCurveTo(0, 4.2, 2.2, 2.4);
      ctx.stroke();

      drawGloss(ctx, -3.8, -5.2, 4.2, 2.2, -0.45, 0.65);
    }

    ctx.restore();

    // 右上闪耀四芒星高光点
    var starS = 2.6 + pulse * 1.4;
    ctx.save();
    ctx.translate(9.5, -9.5);
    ctx.fillStyle = '#FFFDF2';
    ctx.beginPath();
    ctx.moveTo(0, -starS);
    ctx.quadraticCurveTo(0.4, -0.4, starS, 0);
    ctx.quadraticCurveTo(0.4, 0.4, 0, starS);
    ctx.quadraticCurveTo(-0.4, 0.4, -starS, 0);
    ctx.quadraticCurveTo(-0.4, -0.4, 0, -starS);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawProp(ctx, type, x, y, angle, opts) {
    if (!ctx || typeof type !== 'string') return false;
    var o = opts || {};
    var scale = o.scale == null ? 1 : o.scale;
    var facing = o.facing == null ? 1 : (o.facing < 0 ? -1 : 1);

    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (facing < 0 || scale !== 1) ctx.scale(facing * scale, scale);

    switch (type) {
      case 'rock':
        drawPropRock(ctx, o);
        break;
      case 'stump':
        drawPropStump(ctx, o);
        break;
      case 'log':
        drawPropStump(ctx, { variant: 'log' });
        break;
      case 'yellow_ramp':
      case 'ramp':
        drawPropYellowRamp(ctx, o);
        break;
      case 'yellow_sign':
      case 'sign':
        drawPropYellowSign(ctx, o);
        break;
      case 'yellow_crate':
      case 'crate':
        drawPropYellowCrate(ctx, o);
        break;
      case 'coin':
        drawPropCoin(ctx, o);
        break;
      default:
        drawPropRock(ctx, o);
        break;
    }

    ctx.restore();
  }

  /* ========================================================================
     四、3. drawLandslide(ctx, x, groundY, h, time)
     左侧追击的森林泥石流巨浪（翻滚棕泥尘烟 + 滚动原木、青石与断枝）
     参数：x 为泥石流前锋位置，groundY 为前锋处地面 Y，h 为浪高
     ======================================================================== */

  function drawLandslide(ctx, x, groundY, h, time) {
    if (!ctx) return;
    var height = h && h > 40 ? h : 240;
    var t = typeof time === 'number' ? time : 0;
    var bodyW = Math.max(260, height * 1.45);

    ctx.save();
    ctx.translate(x, groundY);

    // 1) 后层漫天滚滚土黄尘烟云团（营造压迫感与速度气浪）
    for (var di = 0; di < 7; di++) {
      var frac = di / 6;
      var cx = -bodyW * 0.92 + frac * (bodyW * 0.96) + Math.sin(t * 2.6 + di * 1.3) * 10;
      var cy = -height * (0.62 + Math.sin(frac * Math.PI) * 0.44) + Math.cos(t * 3.1 + di * 1.7) * 8;
      var cr = height * (0.24 + (di % 3) * 0.055);
      var dg = ctx.createRadialGradient(cx - cr * 0.2, cy - cr * 0.2, cr * 0.1, cx, cy, cr);
      dg.addColorStop(0, 'rgba(222, 192, 146, 0.56)');
      dg.addColorStop(0.55, 'rgba(176, 134, 88, 0.36)');
      dg.addColorStop(1, 'rgba(130, 92, 54, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, TWO_PI);
      ctx.fill();
    }

    // 2) 中层深棕泥石流主体厚浪（向右前方卷涌倾泻）
    var waveG = ctx.createLinearGradient(-bodyW * 0.8, -height, 36, 40);
    waveG.addColorStop(0, '#492E18');
    waveG.addColorStop(0.42, '#6E4828');
    waveG.addColorStop(0.78, '#8E623A');
    waveG.addColorStop(1, '#58371C');
    ctx.fillStyle = waveG;
    ctx.beginPath();
    ctx.moveTo(-bodyW, 80);
    ctx.lineTo(-bodyW, -height * 0.88);
    // 顶部翻涌泥浪峰线
    ctx.bezierCurveTo(
      -bodyW * 0.62, -height * 1.05 + Math.sin(t * 4.5) * 8,
      -bodyW * 0.24, -height * 0.98 + Math.cos(t * 5.2) * 10,
      -8, -height * 0.78 + Math.sin(t * 6.0) * 7
    );
    // 前锋卷浪下扑弧线（张牙舞爪的泥浪前唇）
    ctx.bezierCurveTo(
      34 + Math.sin(t * 7.5) * 6, -height * 0.62,
      36 + Math.cos(t * 6.4) * 5, -height * 0.26,
      14, 0
    );
    ctx.lineTo(10, 80);
    ctx.closePath();
    ctx.fill();

    // 3) 表面多层翻滚泥泡球团（顺着浪锋向前滚动）
    var lobes = 8;
    for (var li = 0; li < lobes; li++) {
      var lf = li / (lobes - 1);
      var roll = (t * 2.2 + lf * 3.1) % 1;
      var lx = lerp(-bodyW * 0.65, 6, lf) + Math.sin(t * 5 + li * 1.9) * 6;
      var ly = lerp(-height * 0.68, -height * 0.08, lf * lf) + Math.cos(t * 4.2 + li) * 6;
      var lr = height * (0.14 + (li % 3) * 0.035);
      ctx.fillStyle = makeRadial(ctx, lx, ly, lr, PAL.mud, -lr * 0.28, -lr * 0.30);
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, TWO_PI);
      ctx.fill();

      // 滚动泥浪高光弧线
      ctx.strokeStyle = 'rgba(232, 198, 148, 0.32)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(lx, ly, lr * 0.68, -2.3 + roll * 0.5, -0.8 + roll * 0.5);
      ctx.stroke();
    }

    // 4) 夹杂翻滚的粗原木（2 根随时间自转翻腾）
    var logs = [
      { ox: -height * 0.30, oy: -height * 0.44, len: 54, rad: 8.5, spd: 3.6, ph: 0.4 },
      { ox: -height * 0.14, oy: -height * 0.18, len: 46, rad: 7.5, spd: 4.8, ph: 2.1 }
    ];
    for (var k = 0; k < logs.length; k++) {
      var lg = logs[k];
      ctx.save();
      ctx.translate(
        lg.ox + Math.sin(t * 3.2 + lg.ph) * 8,
        lg.oy + Math.cos(t * 3.8 + lg.ph) * 7
      );
      ctx.rotate(t * lg.spd + lg.ph);
      ctx.fillStyle = makeRadial(ctx, 0, 0, lg.len * 0.55, PAL.bark);
      drawRoundRectPath(ctx, -lg.len * 0.5, -lg.rad, lg.len, lg.rad * 2, lg.rad * 0.6);
      ctx.fill();
      ctx.fillStyle = '#F3D8A4';
      ctx.beginPath();
      ctx.ellipse(lg.len * 0.46, 0, lg.rad * 0.42, lg.rad * 0.85, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 5) 翻滚青灰巨石（3 块嵌入前锋浪体）
    var boulders = [
      { ox: -height * 0.10, oy: -height * 0.58, r: 16, spd: 4.2, ph: 0.2 },
      { ox: -height * 0.24, oy: -height * 0.25, r: 19, spd: 3.4, ph: 1.7 },
      { ox: -height * 0.03, oy: -height * 0.11, r: 14, spd: 5.5, ph: 3.1 }
    ];
    for (var bi = 0; bi < boulders.length; bi++) {
      var br = boulders[bi];
      ctx.save();
      ctx.translate(
        br.ox + Math.cos(t * 4.0 + br.ph) * 6,
        br.oy + Math.sin(t * 4.5 + br.ph) * 5
      );
      ctx.rotate(t * br.spd + br.ph);
      ctx.fillStyle = makeRadial(ctx, 0, 0, br.r * 1.1, PAL.stone);
      ctx.beginPath();
      ctx.moveTo(-br.r, -br.r * 0.2);
      ctx.quadraticCurveTo(-br.r * 0.6, -br.r, br.r * 0.3, -br.r * 0.85);
      ctx.quadraticCurveTo(br.r * 1.05, -br.r * 0.3, br.r * 0.8, br.r * 0.65);
      ctx.quadraticCurveTo(0, br.r * 1.05, -br.r * 0.8, br.r * 0.6);
      ctx.closePath();
      ctx.fill();
      // 石面绿苔斑点
      ctx.fillStyle = '#62B43E';
      ctx.beginPath();
      ctx.ellipse(-br.r * 0.25, -br.r * 0.45, br.r * 0.38, br.r * 0.20, -0.3, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 6) 翻飞断枝与残绿松叶（前锋浪尖处）
    for (var ti = 0; ti < 4; ti++) {
      var phase = t * 5.2 + ti * 1.65;
      var bx = -height * 0.08 + Math.sin(phase) * 26 + ti * 4;
      var by = -height * (0.22 + ti * 0.16) + Math.cos(phase * 1.1) * 14;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(phase * 0.9);
      ctx.strokeStyle = '#5B371B';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, -2);
      ctx.moveTo(1, -1);
      ctx.lineTo(8, -8);
      ctx.stroke();
      ctx.fillStyle = ti % 2 === 0 ? '#57A93B' : '#DC4C2A';
      ctx.beginPath();
      ctx.ellipse(9, -9, 5.2, 2.6, -0.5, 0, TWO_PI);
      ctx.ellipse(13, -1, 4.8, 2.4, 0.2, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 7) 浪脚飞溅泥浆与细碎尘星（贴地冲击雾）
    for (var fi = 0; fi < 7; fi++) {
      var fp = (t * 2.4 + fi * 0.143) % 1;
      var fx = 6 + fp * 44 - (fi % 3) * 8;
      var fy = -Math.sin(fp * Math.PI) * (24 + (fi % 3) * 12) - 2;
      var fr = (4.5 - fp * 2.5) * (1 + (fi % 2) * 0.35);
      ctx.fillStyle = fi % 2 === 0
        ? 'rgba(136, 92, 52, ' + (0.85 * (1 - fp * 0.7)).toFixed(2) + ')'
        : 'rgba(224, 194, 146, ' + (0.72 * (1 - fp * 0.8)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(1.2, fr), 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ========================================================================
     五、4. drawForestTree(ctx, style, x, y, scale)
     3 种精细森林林木：'pine'（松树）、'maple'（红枫树）、'ancient'（粗壮古树）
     带多层立体树冠、树皮纵向纹理、根基与光影层次，用于铺满背景与近景森林
     锚点：(x, y) 为树干底部触地中心，零阴影模糊滤镜
     ======================================================================== */

  // 4A. 精细多层松树 ('pine')
  function drawTreePine(ctx) {
    drawSoftShadow(ctx, 2, 2, 42, 9, 0, 0.28, '16, 40, 16');

    // 抓地根基 + 粗壮微锥树干
    var trG = ctx.createLinearGradient(-11, -44, 12, 0);
    trG.addColorStop(0, '#A8764A');
    trG.addColorStop(0.50, '#724928');
    trG.addColorStop(1, '#3D2210');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.quadraticCurveTo(-10, -8, -8, -46);
    ctx.lineTo(8, -46);
    ctx.quadraticCurveTo(10, -8, 16, 2);
    ctx.quadraticCurveTo(6, 3.5, 0, 1.5);
    ctx.quadraticCurveTo(-6, 3.5, -16, 2);
    ctx.closePath();
    ctx.fill();

    // 树皮竖向裂纹、树节与受光亮边
    ctx.strokeStyle = 'rgba(38, 20, 9, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -36); ctx.quadraticCurveTo(-5, -18, -8, -1);
    ctx.moveTo(2, -38);  ctx.lineTo(3, -2);
    ctx.moveTo(6, -24);  ctx.quadraticCurveTo(7, -12, 10, -1);
    ctx.stroke();

    // 树皮小木节
    ctx.strokeStyle = 'rgba(42, 22, 10, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-2, -17, 1.8, 3.2, 0.1, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(222, 178, 128, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7, -38);
    ctx.quadraticCurveTo(-8, -18, -11, -2);
    ctx.stroke();

    // 5 层叠加松针伞盖（自下而上由深翠到 sunlit 嫩绿，带侧枝锯齿羽簇）
    var tiers = [
      { y: -30,  w: 50, h: 40, c0: '#49983B', c1: '#286626', c2: '#163D18' },
      { y: -54,  w: 43, h: 38, c0: '#59AE42', c1: '#32782E', c2: '#1C4B1F' },
      { y: -76,  w: 35, h: 35, c0: '#6EC24A', c1: '#3E8C35', c2: '#235B24' },
      { y: -96,  w: 26, h: 31, c0: '#88D656', c1: '#4FA03C', c2: '#2B6C29' },
      { y: -114, w: 17, h: 25, c0: '#A5E668', c1: '#62B445', c2: '#357D30' }
    ];

    for (var i = 0; i < tiers.length; i++) {
      var tr = tiers[i];
      if (i > 0) {
        drawSoftShadow(ctx, 0, tr.y + 5, tr.w * 0.76, 6.8, 0, 0.28, '14, 38, 16');
      }

      var tg = ctx.createRadialGradient(-tr.w * 0.30, tr.y - tr.h * 0.56, 3, 0, tr.y - tr.h * 0.18, tr.w * 1.18);
      tg.addColorStop(0, tr.c0);
      tg.addColorStop(0.55, tr.c1);
      tg.addColorStop(1, tr.c2);
      ctx.fillStyle = tg;

      ctx.beginPath();
      ctx.moveTo(0, tr.y - tr.h);
      // 右侧带分叉松枝锯齿轮廓
      ctx.lineTo(tr.w * 0.44, tr.y - tr.h * 0.52);
      ctx.lineTo(tr.w * 0.32, tr.y - tr.h * 0.48);
      ctx.lineTo(tr.w * 0.82, tr.y - tr.h * 0.16);
      ctx.lineTo(tr.w * 0.68, tr.y - tr.h * 0.12);
      ctx.lineTo(tr.w, tr.y);
      // 柔和扇贝下缘
      ctx.quadraticCurveTo(tr.w * 0.55, tr.y + 7.5, tr.w * 0.28, tr.y + 2.0);
      ctx.quadraticCurveTo(0, tr.y + 8.5, -tr.w * 0.28, tr.y + 2.0);
      ctx.quadraticCurveTo(-tr.w * 0.55, tr.y + 7.5, -tr.w, tr.y);
      // 左侧带分叉松枝锯齿轮廓
      ctx.lineTo(-tr.w * 0.68, tr.y - tr.h * 0.12);
      ctx.lineTo(-tr.w * 0.82, tr.y - tr.h * 0.16);
      ctx.lineTo(-tr.w * 0.32, tr.y - tr.h * 0.48);
      ctx.lineTo(-tr.w * 0.44, tr.y - tr.h * 0.52);
      ctx.closePath();
      ctx.fill();

      // 针叶层暗翠底边线与受光面高光
      ctx.strokeStyle = 'rgba(18, 46, 20, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawGloss(ctx, -tr.w * 0.24, tr.y - tr.h * 0.46, tr.w * 0.26, tr.h * 0.15, -0.45, 0.30);
    }

    // 点缀三颗小棕松果
    ctx.fillStyle = '#7C4A22';
    ctx.beginPath();
    ctx.ellipse(-18, -33, 3.0, 4.5, 0.22, 0, TWO_PI);
    ctx.ellipse(16, -57, 2.8, 4.2, -0.22, 0, TWO_PI);
    ctx.ellipse(-11, -78, 2.4, 3.6, 0.18, 0, TWO_PI);
    ctx.fill();
  }

  // 4B. 精细红枫树 ('maple')
  function drawTreeMaple(ctx) {
    drawSoftShadow(ctx, 2, 2, 44, 9, 0, 0.28, '44, 22, 14');

    // 优雅盘根与分叉树干
    var trG = ctx.createLinearGradient(-13, -58, 13, 0);
    trG.addColorStop(0, '#AE744B');
    trG.addColorStop(0.52, '#754829');
    trG.addColorStop(1, '#422413');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-17, 2);
    ctx.bezierCurveTo(-10, -14, -7, -34, -9, -56);
    ctx.lineTo(-27, -72);
    ctx.lineTo(-20, -77);
    ctx.lineTo(-4, -62);
    ctx.lineTo(0, -76);
    ctx.lineTo(5, -62);
    ctx.lineTo(22, -76);
    ctx.lineTo(28, -70);
    ctx.lineTo(8, -55);
    ctx.bezierCurveTo(8, -34, 11, -14, 17, 2);
    ctx.quadraticCurveTo(6, 4, 0, 1.5);
    ctx.quadraticCurveTo(-6, 4, -17, 2);
    ctx.closePath();
    ctx.fill();

    // 枫树皮细腻纵向纹理与分叉木纹
    ctx.strokeStyle = 'rgba(40, 20, 10, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -48); ctx.quadraticCurveTo(-5, -24, -9, -1);
    ctx.moveTo(3, -46);  ctx.quadraticCurveTo(4, -22, 8, -1);
    ctx.moveTo(-6, -54); ctx.lineTo(-18, -68);
    ctx.moveTo(5, -53);  ctx.lineTo(18, -67);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 184, 142, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7, -48);
    ctx.quadraticCurveTo(-8, -22, -12, -2);
    ctx.stroke();

    // 7 团蓬松多层红枫树冠（背层暗绛红 -> 中层绯红 -> 顶层金橙阳光高光）
    var clusters = [
      { x: -30, y: -70,  rx: 26, ry: 21, hi: '#E64B2C', mid: '#BD2420', deep: '#741216' },
      { x: 30,  y: -68,  rx: 26, ry: 20, hi: '#EB582E', mid: '#C22822', deep: '#781418' },
      { x: 0,   y: -64,  rx: 32, ry: 23, hi: '#F2622E', mid: '#CE2B22', deep: '#821619' },
      { x: -20, y: -88,  rx: 26, ry: 21, hi: '#FF8C38', mid: '#E54224', deep: '#981E1A' },
      { x: 21,  y: -86,  rx: 25, ry: 20, hi: '#FF9A3E', mid: '#EA4A26', deep: '#9E211B' },
      { x: -4,  y: -100, rx: 26, ry: 20, hi: '#FFBE4A', mid: '#F45E26', deep: '#B02A1C' },
      { x: 6,   y: -110, rx: 19, ry: 15, hi: '#FFD662', mid: '#FA782B', deep: '#BF351E' }
    ];

    for (var ci = 0; ci < clusters.length; ci++) {
      var cl = clusters[ci];
      var cg = ctx.createRadialGradient(
        cl.x - cl.rx * 0.30, cl.y - cl.ry * 0.35, cl.rx * 0.08,
        cl.x, cl.y, Math.max(cl.rx, cl.ry) * 1.06
      );
      cg.addColorStop(0, cl.hi);
      cg.addColorStop(0.55, cl.mid);
      cg.addColorStop(1, cl.deep);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, TWO_PI);
      ctx.fill();

      // 树冠层缘微暗描边增强层次感
      ctx.strokeStyle = 'rgba(104, 18, 18, 0.28)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // 顶层暖金阳光斑点与 4 片飘落小红枫叶
    drawGloss(ctx, -6, -108, 14, 6.0, -0.22, 0.40);
    drawGloss(ctx, -24, -88, 10, 4.8, -0.35, 0.28);
    drawGloss(ctx, 18, -86, 9, 4.2, 0.25, 0.24);

    var leaves = [
      { x: -40, y: -42, rot: -0.4, c: '#F97316' },
      { x: 38,  y: -38, rot: 0.5,  c: '#EF4444' },
      { x: 24,  y: -20, rot: -0.2, c: '#FBBF24' },
      { x: -24, y: -24, rot: 0.35, c: '#FB923C' }
    ];
    for (var li = 0; li < leaves.length; li++) {
      var lv = leaves[li];
      ctx.save();
      ctx.translate(lv.x, lv.y);
      ctx.rotate(lv.rot);
      ctx.fillStyle = lv.c;
      ctx.beginPath();
      ctx.moveTo(0, -5.0);
      ctx.lineTo(4.0, 0);
      ctx.lineTo(0, 4.0);
      ctx.lineTo(-4.0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 4C. 苍劲粗壮古树 ('ancient')
  function drawTreeAncient(ctx) {
    drawSoftShadow(ctx, 2, 3, 66, 13, 0, 0.32, '14, 34, 14');

    // 巨型盘根错节树干（宽大板根 + 粗壮分叉主干）
    var trG = ctx.createLinearGradient(-34, -68, 34, 0);
    trG.addColorStop(0, '#A67A50');
    trG.addColorStop(0.42, '#724C2D');
    trG.addColorStop(0.82, '#4B301B');
    trG.addColorStop(1, '#2C1A0D');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-44, 3);
    ctx.bezierCurveTo(-29, -9, -25, -34, -24, -74);
    ctx.lineTo(-44, -92);
    ctx.lineTo(-33, -99);
    ctx.lineTo(-13, -82);
    ctx.lineTo(0, -98);
    ctx.lineTo(14, -82);
    ctx.lineTo(35, -99);
    ctx.lineTo(45, -90);
    ctx.lineTo(24, -72);
    ctx.bezierCurveTo(25, -34, 30, -9, 44, 3);
    ctx.quadraticCurveTo(20, 6, 0, 2);
    ctx.quadraticCurveTo(-20, 6, -44, 3);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2B190C';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 粗犷古树皮沟壑、板根肌理与受光棱线
    ctx.strokeStyle = 'rgba(32, 16, 7, 0.52)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-17, -66); ctx.quadraticCurveTo(-15, -34, -27, -2);
    ctx.moveTo(-7, -62);  ctx.quadraticCurveTo(-8, -28, -11, 0);
    ctx.moveTo(11, -60);  ctx.quadraticCurveTo(10, -28, 14, 0);
    ctx.moveTo(17, -64);  ctx.quadraticCurveTo(16, -32, 26, -2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 180, 132, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-20, -68); ctx.quadraticCurveTo(-20, -34, -33, -2);
    ctx.moveTo(-10, -64); ctx.quadraticCurveTo(-11, -30, -14, -1);
    ctx.stroke();

    // 树干板根与树皮上的鲜绿苔藓斑块
    ctx.fillStyle = makeRadial(ctx, -18, -14, 12, PAL.moss);
    ctx.beginPath();
    ctx.ellipse(-18, -14, 7.5, 11, -0.18, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = makeRadial(ctx, 18, -48, 10, PAL.moss);
    ctx.beginPath();
    ctx.ellipse(18, -48, 6.2, 8.5, 0.2, 0, TWO_PI);
    ctx.fill();

    // 温馨暗褐小树洞（带厚木缘亮边）
    ctx.fillStyle = '#201108';
    ctx.beginPath();
    ctx.ellipse(-1, -36, 7.4, 10.5, 0.05, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#9E7147';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 垂落柔绿森林藤蔓（挂在巨冠下方）
    ctx.strokeStyle = '#4FA336';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    var vines = [
      { x: -46, y0: -90, len: 32 },
      { x: -34, y0: -86, len: 22 },
      { x: 32,  y0: -86, len: 24 },
      { x: 43,  y0: -88, len: 30 }
    ];
    for (var vi = 0; vi < vines.length; vi++) {
      var vn = vines[vi];
      ctx.beginPath();
      ctx.moveTo(vn.x, vn.y0);
      ctx.quadraticCurveTo(vn.x + 3.5, vn.y0 + vn.len * 0.5, vn.x - 1.5, vn.y0 + vn.len);
      ctx.stroke();
      ctx.fillStyle = '#7ED34C';
      ctx.beginPath();
      ctx.ellipse(vn.x - 1.5, vn.y0 + vn.len, 3.6, 5.2, 0.2, 0, TWO_PI);
      ctx.fill();
    }

    // 8 团宏伟层叠穹顶巨冠（翡翠深绿底座 -> 苍翠中层 -> 阳光黄绿顶冠）
    var domes = [
      { x: -46, y: -96,  rx: 33, ry: 26, hi: '#5CB040', mid: '#30732D', deep: '#18421D' },
      { x: 46,  y: -94,  rx: 33, ry: 25, hi: '#61B542', mid: '#33782F', deep: '#1A461F' },
      { x: 0,   y: -92,  rx: 42, ry: 28, hi: '#68BC45', mid: '#367D32', deep: '#1C4B21' },
      { x: -28, y: -116, rx: 33, ry: 26, hi: '#85CE50', mid: '#479838', deep: '#245E27' },
      { x: 28,  y: -114, rx: 32, ry: 25, hi: '#8AD353', mid: '#4A9E3A', deep: '#266228' },
      { x: 0,   y: -124, rx: 36, ry: 25, hi: '#A6E262', mid: '#58AE3F', deep: '#2D722D' },
      { x: -14, y: -136, rx: 24, ry: 18, hi: '#C2F074', mid: '#6CC048', deep: '#357F32' },
      { x: 16,  y: -134, rx: 22, ry: 17, hi: '#BCEB70', mid: '#66BA46', deep: '#327A30' }
    ];

    for (var di = 0; di < domes.length; di++) {
      var dm = domes[di];
      var dg = ctx.createRadialGradient(
        dm.x - dm.rx * 0.28, dm.y - dm.ry * 0.34, dm.rx * 0.08,
        dm.x, dm.y, Math.max(dm.rx, dm.ry) * 1.08
      );
      dg.addColorStop(0, dm.hi);
      dg.addColorStop(0.55, dm.mid);
      dg.addColorStop(1, dm.deep);
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(dm.x, dm.y, dm.rx, dm.ry, 0, 0, TWO_PI);
      ctx.fill();

      // 穹顶叶簇暗翠边线增强层叠立体感
      ctx.strokeStyle = 'rgba(20, 54, 24, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 树冠阳光斑驳高光
    drawGloss(ctx, -10, -138, 18, 7.2, -0.18, 0.38);
    drawGloss(ctx, -32, -114, 13, 5.6, -0.32, 0.28);
    drawGloss(ctx, 24, -116, 12, 5.2, 0.22, 0.24);
  }

  function drawForestTree(ctx, style, x, y, scale) {
    if (!ctx) return;
    var s = scale == null ? 1 : scale;
    ctx.save();
    ctx.translate(x, y);
    if (s !== 1) ctx.scale(s, s);

    switch (style) {
      case 'maple':
        drawTreeMaple(ctx);
        break;
      case 'ancient':
        drawTreeAncient(ctx);
        break;
      case 'pine':
      default:
        drawTreePine(ctx);
        break;
    }

    ctx.restore();
  }

  /* ========================================================================
     六、统一导出挂载 window.SlopeWorldSprites
     ======================================================================== */

  var SlopeWorldSprites = {
    drawYellowCabin: drawYellowCabin,
    drawCliffEdge: drawCliffEdge,
    drawProp: drawProp,
    drawLandslide: drawLandslide,
    drawForestTree: drawForestTree,
    PROPS: ['rock', 'stump', 'yellow_ramp', 'yellow_sign', 'yellow_crate', 'coin'],
    TREE_STYLES: ['pine', 'maple', 'ancient']
  };

  global.SlopeWorldSprites = SlopeWorldSprites;
})(typeof window !== 'undefined' ? window : globalThis);
