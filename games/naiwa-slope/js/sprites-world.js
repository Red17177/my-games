/* ==========================================================================
   《滑坡大冒险 / Naiwa Slope》黄色森林建筑、道具、泥石流与林木建模库
   文件：games/naiwa-slope/js/sprites-world.js
   规范：
   - 纯原生 Canvas 2D，挂载 window.SlopeWorldSprites，严禁 ES Module
   - 全程零阴影模糊滤镜，以多层渐变、柔光高光与局部 AO 营造卡通软粘土立体感
   - 配色准则：除绿色森林环境（松/枫/古树、青石苔藓、棕泥石流）外，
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
     三、2. drawProp(ctx, type, x, y, angle, opts)
     支持 'rock' | 'stump' | 'yellow_ramp' | 'yellow_sign' | 'yellow_crate' | 'coin'
     ======================================================================== */

  // 2A. 森林青灰圆石 + 苔藓 ('rock')
  function drawPropRock(ctx, opts) {
    var variant = (opts && opts.variant) || 0;
    ctx.save();
    drawSoftShadow(ctx, 1, 2, 30, 7.5, 0, 0.30, '24, 42, 22');

    // 主圆石躯体（青灰软粘土多面体积感）
    ctx.fillStyle = makeRadial(ctx, -4, -14, 32, PAL.stone, -10, -12);
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.bezierCurveTo(-29, -12, -21, -26, -7, -28);
    ctx.bezierCurveTo(6, -30, 19, -24, 25, -13);
    ctx.bezierCurveTo(29, -5, 26, 1, 18, 1.5);
    ctx.lineTo(-18, 1.5);
    ctx.quadraticCurveTo(-25, 1.5, -26, 0);
    ctx.closePath();
    ctx.fill();

    // 侧方附属小青石
    ctx.fillStyle = makeRadial(ctx, 18, -6, 14, PAL.stone, -3, -4);
    ctx.beginPath();
    ctx.ellipse(19, -5, 10.5, 7.2, 0.14, 0, TWO_PI);
    ctx.fill();

    // 石面温润凹纹裂隙
    ctx.strokeStyle = 'rgba(42, 54, 60, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.quadraticCurveTo(-2, -10, 4, -13);
    ctx.moveTo(4, -13);
    ctx.lineTo(9, -6);
    ctx.stroke();

    // 顶部与肩部丰厚翠绿丝绒苔藓层
    ctx.fillStyle = makeRadial(ctx, -4, -24, 22, PAL.moss, -6, -6);
    ctx.beginPath();
    ctx.moveTo(-21, -14);
    ctx.bezierCurveTo(-19, -26, -7, -30, 6, -28.5);
    ctx.bezierCurveTo(15, -27, 20, -20, 16, -15.5);
    ctx.bezierCurveTo(11, -13, 8, -18, 3, -15.5);
    ctx.bezierCurveTo(-2, -13, -6, -18.5, -11, -15);
    ctx.bezierCurveTo(-15, -12.5, -19, -12, -21, -14);
    ctx.closePath();
    ctx.fill();

    // 苔藓表面嫩绿高光与小草芽
    drawGloss(ctx, -5, -23.5, 8.5, 3.2, -0.15, 0.36);
    if (variant % 2 === 0) {
      ctx.strokeStyle = '#65B83B';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -27); ctx.quadraticCurveTo(-9, -33, -12, -32);
      ctx.moveTo(-5, -27); ctx.quadraticCurveTo(-2, -34, 1, -33);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 2B. 树桩 / 倒木 ('stump')
  function drawPropStump(ctx, opts) {
    var isLog = opts && opts.variant === 'log';
    ctx.save();

    if (isLog) {
      // 森林横卧倒木
      drawSoftShadow(ctx, 0, 2, 36, 7, 0, 0.30, '24, 42, 18');

      var logG = ctx.createLinearGradient(0, -20, 0, 2);
      logG.addColorStop(0, '#B07D4F');
      logG.addColorStop(0.45, '#7E5330');
      logG.addColorStop(1, '#442814');
      ctx.fillStyle = logG;
      ctx.beginPath();
      ctx.moveTo(-30, -17);
      ctx.lineTo(24, -18);
      ctx.quadraticCurveTo(32, -9, 24, 0);
      ctx.lineTo(-30, 0);
      ctx.quadraticCurveTo(-36, -8.5, -30, -17);
      ctx.closePath();
      ctx.fill();

      // 树皮横条纹
      ctx.strokeStyle = 'rgba(48, 26, 12, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-20, -12); ctx.lineTo(8, -12.5);
      ctx.moveTo(-12, -6); ctx.lineTo(14, -6.5);
      ctx.stroke();

      // 右侧年轮截面
      ctx.fillStyle = '#F7E0B0';
      ctx.beginPath();
      ctx.ellipse(24, -9, 5.8, 9.2, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#B87C3C';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(24, -9, 3.6, 5.8, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(24, -9, 1.4, 2.4, 0, 0, TWO_PI);
      ctx.stroke();

      // 倒木上方嫩绿苔藓斑块
      ctx.fillStyle = makeRadial(ctx, -6, -16, 12, PAL.moss);
      ctx.beginPath();
      ctx.ellipse(-6, -16.5, 11, 3.8, -0.05, 0, TWO_PI);
      ctx.fill();
    } else {
      // 粗壮盘根老树桩
      drawSoftShadow(ctx, 0, 2, 26, 6.8, 0, 0.30, '24, 42, 18');

      var barkG = ctx.createLinearGradient(-20, -14, 20, -10);
      barkG.addColorStop(0, '#AE7C4E');
      barkG.addColorStop(0.45, '#7C512E');
      barkG.addColorStop(0.85, '#54331A');
      barkG.addColorStop(1, '#3A210F');
      ctx.fillStyle = barkG;
      ctx.beginPath();
      ctx.moveTo(-24, 1);
      ctx.bezierCurveTo(-18, -4, -16, -15, -15, -24);
      ctx.lineTo(15, -24);
      ctx.bezierCurveTo(16, -15, 18, -4, 24, 1);
      ctx.quadraticCurveTo(10, 3.5, 0, 1.5);
      ctx.quadraticCurveTo(-10, 3.5, -24, 1);
      ctx.closePath();
      ctx.fill();

      // 树皮竖向裂纹
      ctx.strokeStyle = 'rgba(42, 22, 10, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, -18); ctx.quadraticCurveTo(-10, -9, -13, -1);
      ctx.moveTo(0, -19); ctx.lineTo(1, -2);
      ctx.moveTo(9, -18); ctx.quadraticCurveTo(10, -9, 13, -1);
      ctx.stroke();

      // 顶面年轮切面
      ctx.fillStyle = '#FBE6B8';
      ctx.beginPath();
      ctx.ellipse(0, -24, 15.2, 5.4, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#6E4524';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = '#C48A45';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, -24, 10.5, 3.6, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -24, 5.4, 1.9, 0, 0, TWO_PI);
      ctx.stroke();

      // 侧边嫩绿小芽 + 奶黄小蘑菇
      ctx.strokeStyle = '#5BB636';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(14, -12);
      ctx.quadraticCurveTo(20, -18, 22, -23);
      ctx.stroke();
      ctx.fillStyle = '#8BE055';
      ctx.beginPath();
      ctx.ellipse(23.5, -24, 4.8, 2.6, -0.5, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#FFF3CC';
      ctx.fillRect(-19, -7, 3.4, 6.5);
      ctx.fillStyle = makeRadial(ctx, -17.3, -8.5, 6.2, PAL.cabinWall);
      ctx.beginPath();
      ctx.arc(-17.3, -7, 5.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // 2C. 奶黄木质越野跳台 + 箭头标志 ('yellow_ramp')
  function drawPropYellowRamp(ctx) {
    ctx.save();
    drawSoftShadow(ctx, 2, 2, 54, 8.5, 0, 0.28, '28, 48, 20');

    // 后方暖黄木支撑三角架（底横梁 + 竖支柱 + 斜撑）
    ctx.fillStyle = '#B56B0E';
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(44, -36);
    ctx.lineTo(44, 0);
    ctx.closePath();
    ctx.fill();

    // 桁架中空透风窗口（增加木质结构精致感）
    ctx.fillStyle = 'rgba(72, 42, 10, 0.42)';
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.lineTo(14, -16);
    ctx.lineTo(14, -3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, -3);
    ctx.lineTo(38, -26);
    ctx.lineTo(38, -3);
    ctx.closePath();
    ctx.fill();

    // 奶黄粗木立柱与斜撑
    ctx.fillStyle = '#E8A222';
    drawRoundRectPath(ctx, 37, -36, 8, 36, 2.5);
    ctx.fill();
    drawRoundRectPath(ctx, 12, -23, 7, 23, 2);
    ctx.fill();
    drawRoundRectPath(ctx, -48, -4.5, 94, 5.5, 2.5);
    ctx.fill();

    // 宽厚斜坡起跳面板（明亮奶黄渐变）
    var deckG = ctx.createLinearGradient(-50, -4, 48, -42);
    deckG.addColorStop(0, '#F5B828');
    deckG.addColorStop(0.45, '#FFE46E');
    deckG.addColorStop(1, '#FFF8BE');
    ctx.fillStyle = deckG;
    ctx.beginPath();
    ctx.moveTo(-50, -2);
    ctx.lineTo(44, -42);
    ctx.quadraticCurveTo(49, -43, 49, -37);
    ctx.lineTo(46, -32);
    ctx.lineTo(-44, 1);
    ctx.quadraticCurveTo(-51, 2, -50, -2);
    ctx.closePath();
    ctx.fill();

    // 面板亮边缘高光与钉帽
    ctx.strokeStyle = 'rgba(255, 255, 240, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-46, -3);
    ctx.lineTo(44, -40);
    ctx.stroke();

    // 醒目冲坡双箭头涂装（位于跳台侧面暖黄看板）
    ctx.save();
    ctx.translate(4, -16);
    ctx.rotate(-0.40);
    ctx.fillStyle = '#FFF5BA';
    drawRoundRectPath(ctx, -20, -6.5, 42, 13, 5);
    ctx.fill();
    ctx.strokeStyle = '#C97B10';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 3 枚醒目橙金加速箭头 >>>
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ai = -1; ai <= 1; ai++) {
      var ax = ai * 10;
      ctx.beginPath();
      ctx.moveTo(ax - 3.5, -3.5);
      ctx.lineTo(ax + 2.5, 0);
      ctx.lineTo(ax - 3.5, 3.5);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  // 2D. 奶黄木质滑坡警示牌 ('yellow_sign')
  function drawPropYellowSign(ctx, opts) {
    var tilt = opts && opts.tilt ? opts.tilt : 0.05;
    ctx.save();
    drawSoftShadow(ctx, 0, 2, 16, 4.5, 0, 0.28, '24, 44, 18');

    ctx.rotate(tilt);

    // 暖黄木立柱 + 底部固定木楔
    var postG = ctx.createLinearGradient(-4, -48, 5, 0);
    postG.addColorStop(0, '#FFE47A');
    postG.addColorStop(0.55, '#DF981E');
    postG.addColorStop(1, '#A35E0B');
    ctx.fillStyle = postG;
    drawRoundRectPath(ctx, -4, -48, 8, 49, 3);
    ctx.fill();

    // 底部小土墩稳定底座
    ctx.fillStyle = '#6C4A2B';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 3.4, 0, Math.PI, 0);
    ctx.fill();

    // 菱形圆角奶黄木质警示牌板
    ctx.save();
    ctx.translate(0, -44);
    ctx.rotate(Math.PI * 0.25);

    // 牌板外厚边
    ctx.fillStyle = '#B86E0E';
    drawRoundRectPath(ctx, -18, -18, 37, 37, 6);
    ctx.fill();

    // 奶黄亮面木板
    ctx.fillStyle = makeRadial(ctx, -2, -2, 28, PAL.signWood, -6, -6);
    drawRoundRectPath(ctx, -17, -17, 34, 34, 5.5);
    ctx.fill();

    // 内框焦糖警示边线
    ctx.strokeStyle = '#C2670A';
    ctx.lineWidth = 2.4;
    drawRoundRectPath(ctx, -13.2, -13.2, 26.4, 26.4, 3.5);
    ctx.stroke();
    ctx.restore();

    // 牌面图标：斜坡落石警示符号（斜坡 + 滚石 + 感叹号）
    ctx.save();
    ctx.translate(0, -44);
    ctx.fillStyle = '#5C3008';
    // 斜坡三角
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(-11, -3);
    ctx.lineTo(10, 8);
    ctx.closePath();
    ctx.fill();
    // 滚落小泥石圆点
    ctx.beginPath();
    ctx.arc(0, -3.5, 2.8, 0, TWO_PI);
    ctx.arc(6.5, 0.5, 2.2, 0, TWO_PI);
    ctx.fill();
    // 右上醒目感叹号
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6.5, -12.5);
    ctx.lineTo(6.5, -6.5);
    ctx.stroke();
    ctx.fillStyle = '#B91C1C';
    ctx.beginPath();
    ctx.arc(6.5, -3.2, 1.45, 0, TWO_PI);
    ctx.fill();

    // 牌板顶部柔光
    drawGloss(ctx, -4, -12, 7.5, 2.8, -0.6, 0.44);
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
    if (!ctx) return;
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
      case 'yellow_ramp':
        drawPropYellowRamp(ctx, o);
        break;
      case 'yellow_sign':
        drawPropYellowSign(ctx, o);
        break;
      case 'yellow_crate':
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
     3 种卡通层次林木：'pine'（松树）、'maple'（红枫树）、'ancient'（古巨树）
     锚点：(x, y) 为树干底部触地中心，零阴影模糊滤镜
     ======================================================================== */

  // 4A. 多层森林松树 ('pine')
  function drawTreePine(ctx) {
    drawSoftShadow(ctx, 2, 2, 34, 7.5, 0, 0.26, '18, 42, 18');

    // 粗壮微锥树干
    var trG = ctx.createLinearGradient(-8, -32, 9, 0);
    trG.addColorStop(0, '#9E6E44');
    trG.addColorStop(0.55, '#6C4526');
    trG.addColorStop(1, '#3E2411');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-10, 1);
    ctx.quadraticCurveTo(-7, -14, -6, -34);
    ctx.lineTo(6, -34);
    ctx.quadraticCurveTo(7, -14, 10, 1);
    ctx.closePath();
    ctx.fill();

    // 4 层叠加松针伞盖（自下而上由深翠到 sunlit 嫩绿）
    var tiers = [
      { y: -26, w: 42, h: 36, c0: '#49983B', c1: '#2A6A28', c2: '#1A451C' },
      { y: -48, w: 35, h: 34, c0: '#5BB043', c1: '#357D30', c2: '#1F5222' },
      { y: -68, w: 27, h: 30, c0: '#72C64C', c1: '#429137', c2: '#276328' },
      { y: -86, w: 18, h: 25, c0: '#93DC5C', c1: '#55A83F', c2: '#32752E' }
    ];

    for (var i = 0; i < tiers.length; i++) {
      var tr = tiers[i];
      // 层下柔和暗影
      if (i > 0) {
        drawSoftShadow(ctx, 0, tr.y + 4, tr.w * 0.72, 6, 0, 0.24, '16, 44, 18');
      }

      var tg = ctx.createRadialGradient(-tr.w * 0.28, tr.y - tr.h * 0.55, 3, 0, tr.y - tr.h * 0.2, tr.w * 1.15);
      tg.addColorStop(0, tr.c0);
      tg.addColorStop(0.55, tr.c1);
      tg.addColorStop(1, tr.c2);
      ctx.fillStyle = tg;

      ctx.beginPath();
      ctx.moveTo(0, tr.y - tr.h);
      ctx.bezierCurveTo(tr.w * 0.45, tr.y - tr.h * 0.52, tr.w * 0.92, tr.y - tr.h * 0.16, tr.w, tr.y);
      // 柔和扇贝底边
      ctx.quadraticCurveTo(tr.w * 0.52, tr.y + 6.5, tr.w * 0.28, tr.y + 1.5);
      ctx.quadraticCurveTo(0, tr.y + 7.5, -tr.w * 0.28, tr.y + 1.5);
      ctx.quadraticCurveTo(-tr.w * 0.52, tr.y + 6.5, -tr.w, tr.y);
      ctx.bezierCurveTo(-tr.w * 0.92, tr.y - tr.h * 0.16, -tr.w * 0.45, tr.y - tr.h * 0.52, 0, tr.y - tr.h);
      ctx.closePath();
      ctx.fill();

      // 左上受光松针簇高光
      drawGloss(ctx, -tr.w * 0.26, tr.y - tr.h * 0.46, tr.w * 0.26, tr.h * 0.14, -0.45, 0.26);
    }

    // 点缀两颗可爱小棕松果
    ctx.fillStyle = '#7C4A22';
    ctx.beginPath();
    ctx.ellipse(-14, -30, 2.8, 4.2, 0.2, 0, TWO_PI);
    ctx.ellipse(12, -52, 2.5, 3.8, -0.2, 0, TWO_PI);
    ctx.fill();
  }

  // 4B. 层次红枫树 ('maple')
  function drawTreeMaple(ctx) {
    drawSoftShadow(ctx, 2, 2, 36, 7.5, 0, 0.26, '44, 24, 16');

    // 优雅微弯分叉树干
    var trG = ctx.createLinearGradient(-10, -48, 10, 0);
    trG.addColorStop(0, '#A56D46');
    trG.addColorStop(0.55, '#724628');
    trG.addColorStop(1, '#442614');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-11, 1);
    ctx.bezierCurveTo(-8, -16, -5, -30, -7, -48);
    ctx.lineTo(-22, -62);
    ctx.lineTo(-16, -66);
    ctx.lineTo(-3, -54);
    ctx.lineTo(14, -66);
    ctx.lineTo(19, -61);
    ctx.lineTo(6, -47);
    ctx.bezierCurveTo(6, -30, 8, -16, 11, 1);
    ctx.closePath();
    ctx.fill();

    // 蓬松多层红枫树冠（背层暗绛红 -> 中层绯红 -> 顶层金橙高光）
    var clusters = [
      { x: -24, y: -64, rx: 24, ry: 20, hi: '#EE5D34', mid: '#C82B24', deep: '#7F151A' },
      { x: 24,  y: -62, rx: 24, ry: 19, hi: '#F26B36', mid: '#CC2F26', deep: '#82171B' },
      { x: 0,   y: -58, rx: 28, ry: 21, hi: '#F46A32', mid: '#D63224', deep: '#8B191B' },
      { x: -14, y: -82, rx: 23, ry: 20, hi: '#FF983F', mid: '#EA4926', deep: '#A1221B' },
      { x: 16,  y: -80, rx: 22, ry: 19, hi: '#FFA646', mid: '#EE5228', deep: '#A6251C' },
      { x: 0,   y: -92, rx: 22, ry: 18, hi: '#FFCA52', mid: '#F96B28', deep: '#BC321E' }
    ];

    for (var ci = 0; ci < clusters.length; ci++) {
      var cl = clusters[ci];
      var cg = ctx.createRadialGradient(
        cl.x - cl.rx * 0.28, cl.y - cl.ry * 0.34, cl.rx * 0.08,
        cl.x, cl.y, Math.max(cl.rx, cl.ry) * 1.05
      );
      cg.addColorStop(0, cl.hi);
      cg.addColorStop(0.55, cl.mid);
      cg.addColorStop(1, cl.deep);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, TWO_PI);
      ctx.fill();
    }

    // 顶层暖金阳光斑点与 3 片飘落小红枫叶
    drawGloss(ctx, -6, -96, 12, 5.5, -0.22, 0.36);
    drawGloss(ctx, -20, -82, 8.5, 4.2, -0.35, 0.26);

    var leaves = [
      { x: -34, y: -38, rot: -0.4, c: '#F97316' },
      { x: 32,  y: -34, rot: 0.5,  c: '#EF4444' },
      { x: 20,  y: -18, rot: -0.2, c: '#FBBF24' }
    ];
    for (var li = 0; li < leaves.length; li++) {
      var lv = leaves[li];
      ctx.save();
      ctx.translate(lv.x, lv.y);
      ctx.rotate(lv.rot);
      ctx.fillStyle = lv.c;
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 4C. 苍劲古巨树 ('ancient')
  function drawTreeAncient(ctx) {
    drawSoftShadow(ctx, 2, 3, 56, 11, 0, 0.30, '16, 38, 16');

    // 巨型盘根错节树干（宽大板根 + 树洞）
    var trG = ctx.createLinearGradient(-28, -55, 28, 0);
    trG.addColorStop(0, '#9E744C');
    trG.addColorStop(0.42, '#6E4A2C');
    trG.addColorStop(0.82, '#4A2F1B');
    trG.addColorStop(1, '#2D1B0E');
    ctx.fillStyle = trG;
    ctx.beginPath();
    ctx.moveTo(-36, 2);
    ctx.bezierCurveTo(-24, -8, -21, -28, -20, -64);
    ctx.lineTo(-36, -80);
    ctx.lineTo(-26, -86);
    ctx.lineTo(-10, -72);
    ctx.lineTo(0, -86);
    ctx.lineTo(12, -72);
    ctx.lineTo(30, -86);
    ctx.lineTo(38, -78);
    ctx.lineTo(20, -62);
    ctx.bezierCurveTo(21, -28, 25, -8, 36, 2);
    ctx.quadraticCurveTo(16, 5, 0, 1.5);
    ctx.quadraticCurveTo(-16, 5, -36, 2);
    ctx.closePath();
    ctx.fill();

    // 粗犷古树皮沟壑
    ctx.strokeStyle = 'rgba(34, 18, 8, 0.45)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -56); ctx.quadraticCurveTo(-12, -28, -22, -2);
    ctx.moveTo(12, -54); ctx.quadraticCurveTo(10, -26, 20, -2);
    ctx.stroke();

    // 温馨暗褐小树洞
    ctx.fillStyle = '#24140A';
    ctx.beginPath();
    ctx.ellipse(-2, -32, 6.2, 8.8, 0.06, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#996D44';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 垂落柔绿森林藤蔓（挂在巨冠下方）
    ctx.strokeStyle = '#53A639';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    var vines = [
      { x: -38, y0: -78, len: 26 },
      { x: -28, y0: -74, len: 18 },
      { x: 34,  y0: -76, len: 24 }
    ];
    for (var vi = 0; vi < vines.length; vi++) {
      var vn = vines[vi];
      ctx.beginPath();
      ctx.moveTo(vn.x, vn.y0);
      ctx.quadraticCurveTo(vn.x + 3, vn.y0 + vn.len * 0.5, vn.x - 1, vn.y0 + vn.len);
      ctx.stroke();
      ctx.fillStyle = '#7ED34C';
      ctx.beginPath();
      ctx.ellipse(vn.x - 1, vn.y0 + vn.len, 3.2, 4.6, 0.2, 0, TWO_PI);
      ctx.fill();
    }

    // 宏伟层叠穹顶巨冠（翡翠深绿到阳光黄绿的丰盈体积云团）
    var domes = [
      { x: -38, y: -86, rx: 30, ry: 24, hi: '#64B844', mid: '#347A31', deep: '#1B4920' },
      { x: 38,  y: -84, rx: 30, ry: 23, hi: '#69BD46', mid: '#378033', deep: '#1D4D22' },
      { x: 0,   y: -82, rx: 38, ry: 26, hi: '#6EC248', mid: '#3A8535', deep: '#1F5224' },
      { x: -22, y: -106, rx: 30, ry: 24, hi: '#8FD655', mid: '#4CA03B', deep: '#27652A' },
      { x: 22,  y: -104, rx: 29, ry: 23, hi: '#94DB58', mid: '#50A63D', deep: '#296A2B' },
      { x: 0,   y: -116, rx: 30, ry: 22, hi: '#B7EA6B', mid: '#64B944', deep: '#327B30' }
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
    }

    // 树冠阳光斑驳高光
    drawGloss(ctx, -8, -122, 16, 6.5, -0.18, 0.34);
    drawGloss(ctx, -28, -104, 11, 5.0, -0.32, 0.26);
    drawGloss(ctx, 20, -108, 10, 4.5, 0.22, 0.22);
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
    drawProp: drawProp,
    drawLandslide: drawLandslide,
    drawForestTree: drawForestTree,
    PROPS: ['rock', 'stump', 'yellow_ramp', 'yellow_sign', 'yellow_crate', 'coin'],
    TREE_STYLES: ['pine', 'maple', 'ancient']
  };

  global.SlopeWorldSprites = SlopeWorldSprites;
})(typeof window !== 'undefined' ? window : globalThis);
