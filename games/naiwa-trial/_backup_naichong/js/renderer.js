/* ==========================================================================
   《奶蛙的试炼》独立 Canvas 绘制引擎 (js/renderer.js)
   美术规范：
   - 主角：极简黑色线条火柴人（奔跑动画 + 受击闪白 + 手持光刃）
   - 十二生肖 Boss / 5 彩蛋 Boss / 双阶段大笑奶蛙：无生硬黑边的柔和拟 3D 奶黄粘土质感
   严禁 ES Module，统一挂载于 window.NaiwaRenderer
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var trueBattleVignetteCanvas = null;
  var smallPoopCanvas = null;
  var candyCanvas = null;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    var inv = 1 - x;
    return 1 - inv * inv * inv;
  }

  function easeInOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function drawFrenzyOverlay(ctx, entity, time) {
    if (!entity || (entity.frenzyTimer || 0) <= 0) return;
    var r = entity.radius || 22;
    var pulse = 1 + Math.sin(time * 16 + (entity.uid || 0)) * 0.08;
    ctx.save();
    // 沸腾金红狂暴光环（无 shadowBlur）
    ctx.strokeStyle = 'rgba(255, 68, 40, 0.85)';
    ctx.lineWidth = entity.isBoss ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72, r * 1.15 * pulse, r * 0.42 * pulse, 0, 0, TWO_PI);
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    for (var fi = 0; fi < 3; fi++) {
      var ang = time * 4.5 + fi * (TWO_PI / 3);
      var fx = Math.cos(ang) * r * 0.96;
      var fy = -r * 0.1 + Math.sin(ang * 2) * r * 0.45 - ((time * 24 + fi * 11) % 14);
      ctx.beginPath();
      ctx.arc(fx, fy, entity.isBoss ? 3.5 : 2.2, 0, TWO_PI);
      ctx.fill();
    }

    // 头顶小巧「⚡狂暴」标识
    var tagY = -r * 1.24 - (entity.jumpHeight || 0);
    ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(24, 12, 14, 0.74)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-24, tagY - 8, 48, 16, 8);
    else ctx.rect(-24, tagY - 8, 48, 16);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.fillText('⚡狂暴', 0, tagY);
    ctx.restore();
  }

  /* ========================================================================
     通用粘土渐变与基础形状工具（绝不画生硬黑边）
     ======================================================================== */

  function clayGrad(ctx, cx, cy, r, palette) {
    var p = palette || {
      hi: '#FFF8C9',
      mid: '#FFE169',
      warm: '#F2B232',
      deep: '#CE8116'
    };
    var g = ctx.createRadialGradient(
      cx - r * 0.3, cy - r * 0.32, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, p.hi);
    g.addColorStop(0.45, p.mid);
    g.addColorStop(0.82, p.warm);
    g.addColorStop(1, p.deep);
    return g;
  }

  function bellyGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.2, cy - r * 0.25, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, '#FFFDF5');
    g.addColorStop(0.62, '#FFF1C8');
    g.addColorStop(1, '#EED192');
    return g;
  }

  function redClayGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.25, cy - r * 0.25, r * 0.1,
      cx, cy, r
    );
    g.addColorStop(0, '#FF8080');
    g.addColorStop(0.45, '#E53935');
    g.addColorStop(1, '#9A1B1B');
    return g;
  }

  function rageClayGrad(ctx, cx, cy, r) {
    var g = ctx.createRadialGradient(
      cx - r * 0.28, cy - r * 0.3, r * 0.08,
      cx, cy, r
    );
    g.addColorStop(0, '#FFF2A6');
    g.addColorStop(0.42, '#FFC845');
    g.addColorStop(0.76, '#F26B2E');
    g.addColorStop(1, '#B81D38');
    return g;
  }

  function drawGroundShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 36, 14, ' + (alpha == null ? 0.28 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawClayGloss(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.fillStyle = 'rgba(255, 255, 240, ' + (alpha == null ? 0.36 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 奶家族标志性大眼（柔和豆绿眼圈 + 亮黑瞳孔 + 小高光）
  function drawNaiEye(ctx, x, y, r, lookX, lookY) {
    var lx = (lookX || 0) * r * 0.18;
    var ly = (lookY || 0) * r * 0.18;

    ctx.fillStyle = '#89B07E';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.18, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#181A18';
    ctx.beginPath();
    ctx.arc(x + lx, y + ly, r * 0.78, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.beginPath();
    ctx.arc(x + lx - r * 0.24, y + ly - r * 0.26, r * 0.26, 0, TWO_PI);
    ctx.fill();
  }

  function drawGentleSmile(ctx, x, y, width, depth, lw) {
    ctx.save();
    ctx.strokeStyle = '#7A5226';
    ctx.lineWidth = lw || 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - width * 0.5, y);
    ctx.quadraticCurveTo(x, y + (depth || width * 0.32), x + width * 0.5, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawRoundedCapsule(ctx, x1, y1, x2, y2, radius, fill) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 0.001;
    var angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(len, 0, radius, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function applyHitFlashOverlay(ctx, radius, alpha) {
    if (!alpha || alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.85, alpha) + ')';
    ctx.fillRect(-radius * 2, -radius * 2, radius * 4, radius * 4);
    ctx.restore();
  }

  /* ========================================================================
     1. 草地世界背景与边界栅栏
     ======================================================================== */
  function drawBackground(ctx, camX, camY, viewW, viewH, worldW, worldH, time, scorchedMode) {
    ctx.fillStyle = scorchedMode ? '#4A2C1D' : '#538C3D';
    ctx.fillRect(0, 0, viewW, viewH);

    var tile = 160;
    var startCol = Math.floor(camX / tile) - 1;
    var endCol = Math.ceil((camX + viewW) / tile) + 1;
    var startRow = Math.floor(camY / tile) - 1;
    var endRow = Math.ceil((camY + viewH) / tile) + 1;

    for (var row = startRow; row <= endRow; row++) {
      for (var col = startCol; col <= endCol; col++) {
        var wx = col * tile;
        var wy = row * tile;
        var sx = wx - camX;
        var sy = wy - camY;

        var h = Math.abs((col * 73856093) ^ (row * 19349663)) % 1000;

        if ((row + col) % 2 === 0) {
          ctx.fillStyle = scorchedMode ? 'rgba(92, 52, 26, 0.28)' : 'rgba(98, 162, 68, 0.24)';
          ctx.fillRect(sx, sy, tile, tile);
        }

        if (scorchedMode) {
          // 三阶段焦土裂纹终极擂台（跳过全部细碎草叶与花朵绘制，拉满气场并大幅省帧）
          if (h < 420) {
            ctx.strokeStyle = h % 3 === 0 ? 'rgba(250, 204, 21, 0.20)' : 'rgba(28, 14, 10, 0.42)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            var cx0 = sx + (h % 95) + 25;
            var cy0 = sy + ((h * 7) % 95) + 25;
            ctx.moveTo(cx0, cy0);
            ctx.lineTo(cx0 + 26, cy0 + ((h % 2 === 0) ? 14 : -14));
            ctx.lineTo(cx0 + 48, cy0 + 4);
            ctx.stroke();
          }
        } else {
          if (h < 360) {
            ctx.fillStyle = 'rgba(62, 114, 44, 0.25)';
            ctx.beginPath();
            ctx.ellipse(
              sx + (h % 90) + 35,
              sy + ((h * 7) % 90) + 35,
              26 + (h % 18),
              16 + (h % 12),
              (h % 6) * 0.4,
              0,
              TWO_PI
            );
            ctx.fill();
          }

          // 细碎贴地小草叶
          var gx = sx + ((h * 13) % 120) + 20;
          var gy = sy + ((h * 29) % 120) + 20;
          var sway = Math.sin(time * 2.1 + col * 0.7 + row * 0.5) * 2.2;
          ctx.strokeStyle = 'rgba(34, 72, 26, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 4 + sway, gy - 7);
          ctx.moveTo(gx + 3, gy);
          ctx.lineTo(gx + 6 + sway, gy - 8);
          ctx.stroke();

          // 偶尔点缀一朵迷你奶黄小花
          if (h % 19 === 0) {
            var fx = sx + ((h * 37) % 110) + 25;
            var fy = sy + ((h * 43) % 110) + 25;
            ctx.fillStyle = h % 38 === 0 ? '#FFF3A1' : '#FFFFFF';
            ctx.beginPath();
            ctx.arc(fx, fy, 2.6, 0, TWO_PI);
            ctx.fill();
          }
        }
      }
    }

    // 地图外围深色森林禁区遮罩与警戒边界线
    ctx.save();
    ctx.fillStyle = 'rgba(18, 36, 16, 0.62)';
    if (camX < 0) ctx.fillRect(0, 0, -camX, viewH);
    if (camY < 0) ctx.fillRect(0, 0, viewW, -camY);
    if (camX + viewW > worldW) ctx.fillRect(worldW - camX, 0, camX + viewW - worldW, viewH);
    if (camY + viewH > worldH) ctx.fillRect(0, worldH - camY, viewW, camY + viewH - worldH);

    ctx.strokeStyle = 'rgba(255, 224, 102, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-camX, -camY, worldW, worldH);
    ctx.restore();
  }

  /* ========================================================================
     1.5 终极 Boss 专属领地：「大笑奶蛙领地」（暗金警示地面 + 符文法阵 + 禁地文字）
     ======================================================================== */
  function drawBossTerritory(ctx, territory, camX, camY, viewW, viewH, time, isSleeping) {
    if (!territory) return;
    var tx = territory.x;
    var ty = territory.y;
    var r = territory.radius || 560;
    var outerPad = 140;

    // 视口裁剪：完全不可见时直接跳过
    if (tx + r + outerPad < camX || tx - r - outerPad > camX + viewW ||
        ty + r + outerPad < camY || ty - r - outerPad > camY + viewH) {
      return;
    }

    var sx = tx - camX;
    var sy = ty - camY;
    var pulse = 0.5 + 0.5 * Math.sin(time * 2.6);

    ctx.save();
    ctx.translate(sx, sy);

    // 1) 外围枯黄过渡阴影光环（与四周翠绿草地形成鲜明地貌反差）
    var outerG = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, r + 96);
    outerG.addColorStop(0, 'rgba(52, 34, 18, 0.92)');
    outerG.addColorStop(0.76, 'rgba(66, 46, 22, 0.72)');
    outerG.addColorStop(0.92, 'rgba(84, 62, 24, 0.30)');
    outerG.addColorStop(1, 'rgba(84, 62, 24, 0)');
    ctx.fillStyle = outerG;
    ctx.beginPath();
    ctx.arc(0, 0, r + 96, 0, TWO_PI);
    ctx.fill();

    // 2) 领地主体：暗金黑曜石祭坛地面
    var floorG = ctx.createRadialGradient(0, -30, r * 0.08, 0, 0, r);
    floorG.addColorStop(0, '#4A3519');
    floorG.addColorStop(0.45, '#382714');
    floorG.addColorStop(0.82, '#281C11');
    floorG.addColorStop(1, '#1E140D');
    ctx.fillStyle = floorG;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 3) 放射状裂纹与暗金符文同心圆
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 165, 42, 0.16)';
    ctx.lineWidth = 2;
    for (var ray = 0; ray < 12; ray++) {
      var ra = (TWO_PI / 12) * ray;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ra) * (r * 0.28), Math.sin(ra) * (r * 0.28));
      ctx.lineTo(Math.cos(ra) * (r * 0.88), Math.sin(ra) * (r * 0.88));
      ctx.stroke();
    }

    // 中圈慢速旋转暗金符文环
    ctx.save();
    ctx.rotate(time * 0.08);
    ctx.strokeStyle = isSleeping
      ? 'rgba(234, 179, 8, ' + (0.24 + pulse * 0.12) + ')'
      : 'rgba(239, 68, 68, ' + (0.34 + pulse * 0.22) + ')';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 14, 6, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 中心石台（奶蛙王座底座）
    var throneX = territory.bossSpawnOffsetX || 0;
    var throneY = territory.bossSpawnOffsetY != null ? territory.bossSpawnOffsetY : -60;
    var trigR = territory.triggerRadius || 165;
    var throneG = ctx.createRadialGradient(throneX, throneY, 14, throneX, throneY, Math.max(155, trigR));
    throneG.addColorStop(0, 'rgba(250, 204, 21, 0.28)');
    throneG.addColorStop(0.55, 'rgba(180, 120, 20, 0.18)');
    throneG.addColorStop(1, 'rgba(40, 24, 10, 0)');
    ctx.fillStyle = throneG;
    ctx.beginPath();
    ctx.arc(throneX, throneY, Math.max(155, trigR), 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(throneX, throneY, 126, 0, TWO_PI);
    ctx.stroke();

    // 沉睡时在王座四周画出精确的近身唤醒警戒圈（对应 triggerRadius ≈ 165px）
    if (isSleeping) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, ' + (0.45 + pulse * 0.35) + ')';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -time * 24;
      ctx.beginPath();
      ctx.arc(throneX, throneY, trigR, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4) 领地外沿：醒目的暗金/黑红警示斜纹环带
    var bandR = r - 12;
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 16, 10, 0.82)';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(0, 0, bandR, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = isSleeping
      ? 'rgba(234, 179, 8, 0.72)'
      : 'rgba(239, 68, 68, 0.82)';
    ctx.lineWidth = 12;
    ctx.setLineDash([24, 22]);
    ctx.lineDashOffset = -time * 18;
    ctx.beginPath();
    ctx.arc(0, 0, bandR, 0, TWO_PI);
    ctx.stroke();

    // 外警戒暗红脉冲边框
    ctx.setLineDash([]);
    ctx.strokeStyle = isSleeping
      ? 'rgba(220, 38, 38, ' + (0.48 + pulse * 0.34) + ')'
      : 'rgba(255, 42, 95, ' + (0.68 + pulse * 0.3) + ')';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 5) 领地边缘地面警示文字（西南面向出生点主门 + 正南缘双处清晰可见）
    var labelText = isSleeping ? '⚠️ 奶蛙禁地 · 勿扰' : '☠️ 奶蛙领地 · 终极决战';
    var subText = isSleeping ? '贴近或惊扰沉睡奶蛙将提前开战' : '退无可退 · 唯有死战';
    var signs = [
      { ang: Math.PI * 0.75, dist: r - 56, rot: -Math.PI * 0.25 }, // 西南正门（朝向出生点）
      { ang: Math.PI * 0.50, dist: r - 52, rot: 0 }                // 正南边缘
    ];

    for (var si = 0; si < signs.length; si++) {
      var sg = signs[si];
      ctx.save();
      ctx.translate(Math.cos(sg.ang) * sg.dist, Math.sin(sg.ang) * sg.dist);
      ctx.rotate(sg.rot);

      // 地面警示标牌底板
      ctx.fillStyle = 'rgba(22, 12, 10, 0.74)';
      ctx.strokeStyle = isSleeping
        ? 'rgba(250, 204, 21, ' + (0.65 + pulse * 0.3) + ')'
        : 'rgba(248, 113, 113, ' + (0.75 + pulse * 0.25) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-142, -26, 284, 52, 12);
      else ctx.rect(-142, -26, 284, 52);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(labelText, 1.5, -5.5);
      ctx.fillStyle = isSleeping ? '#FDE047' : '#FF6B81';
      ctx.fillText(labelText, 0, -7);

      ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(254, 226, 226, 0.88)';
      ctx.fillText(subText, 0, 14);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ========================================================================
     2. 场景物体：高草丛 / 树木 / 岩石
     ======================================================================== */
  function drawTallGrass(ctx, g, time) {
    if (g.cut) return;
    var x = g.x;
    var y = g.y;
    var r = g.radius || 22;
    var sway = Math.sin(time * 2.8 + g.phase) * 3.5;

    ctx.save();
    ctx.translate(x, y);

    // 底部草根阴影
    ctx.fillStyle = 'rgba(22, 52, 18, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.25, r * 0.95, r * 0.45, 0, 0, TWO_PI);
    ctx.fill();

    // 多簇摇曳高草叶片
    var blades = [
      { ox: -r * 0.55, h: r * 1.15, tilt: -0.45, c: '#2E6B27' },
      { ox: -r * 0.22, h: r * 1.42, tilt: -0.18, c: '#3C8530' },
      { ox:  r * 0.08, h: r * 1.50, tilt:  0.12, c: '#4DA13B' },
      { ox:  r * 0.38, h: r * 1.28, tilt:  0.34, c: '#35792B' },
      { ox:  r * 0.60, h: r * 1.02, tilt:  0.52, c: '#2C6525' }
    ];

    for (var i = 0; i < blades.length; i++) {
      var b = blades[i];
      var tipX = b.ox + b.tilt * r * 0.55 + sway;
      var tipY = -b.h;
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.moveTo(b.ox - 4.5, 4);
      ctx.quadraticCurveTo(b.ox + sway * 0.4 - 2, -b.h * 0.55, tipX, tipY);
      ctx.quadraticCurveTo(b.ox + sway * 0.4 + 4, -b.h * 0.5, b.ox + 4.5, 4);
      ctx.closePath();
      ctx.fill();
    }

    // 嫩绿草尖高光
    ctx.fillStyle = 'rgba(176, 240, 120, 0.42)';
    ctx.beginPath();
    ctx.arc(sway * 0.6, -r * 0.88, 3.2, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawTree(ctx, tree, time) {
    var x = tree.x;
    var y = tree.y;
    var r = tree.radius || 32;
    var sway = Math.sin(time * 1.4 + tree.phase) * 1.8;

    ctx.save();
    ctx.translate(x, y);

    // 树冠地面投射阴影
    drawGroundShadow(ctx, 6, r * 0.42, r * 1.15, r * 0.56, 0.34);

    // 树干
    ctx.fillStyle = '#5C3D24';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r * 0.24, -r * 0.15, r * 0.48, r * 0.72, 5)
      : ctx.rect(-r * 0.24, -r * 0.15, r * 0.48, r * 0.72);
    ctx.fill();

    // 三层冷杉/松树冠（呼应玩法概念图四周苍翠树林）
    var layers = [
      { dy: -r * 0.12, w: r * 1.18, h: r * 0.92, c1: '#235927', c2: '#317532' },
      { dy: -r * 0.62, w: r * 0.95, h: r * 0.85, c1: '#2A6B2D', c2: '#3F8E3D' },
      { dy: -r * 1.12, w: r * 0.68, h: r * 0.76, c1: '#358035', c2: '#55AB4C' }
    ];

    for (var i = 0; i < layers.length; i++) {
      var l = layers[i];
      var g = ctx.createLinearGradient(-l.w * 0.5, l.dy - l.h, l.w * 0.5, l.dy);
      g.addColorStop(0, l.c2);
      g.addColorStop(1, l.c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sway * (i + 1) * 0.35, l.dy - l.h);
      ctx.quadraticCurveTo(l.w * 0.52, l.dy - l.h * 0.22, l.w, l.dy);
      ctx.quadraticCurveTo(0, l.dy + l.h * 0.22, -l.w, l.dy);
      ctx.quadraticCurveTo(-l.w * 0.52, l.dy - l.h * 0.22, sway * (i + 1) * 0.35, l.dy - l.h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawRock(ctx, rock) {
    var x = rock.x;
    var y = rock.y;
    var r = rock.radius || 26;

    ctx.save();
    ctx.translate(x, y);

    drawGroundShadow(ctx, 4, r * 0.36, r * 1.05, r * 0.5, 0.32);

    var g = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#B5BCC2');
    g.addColorStop(0.55, '#7D8790');
    g.addColorStop(1, '#4C545C');

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, r * 0.25);
    ctx.lineTo(-r * 0.72, -r * 0.42);
    ctx.lineTo(-r * 0.12, -r * 0.74);
    ctx.lineTo(r * 0.62, -r * 0.52);
    ctx.lineTo(r * 0.96, r * 0.12);
    ctx.lineTo(r * 0.55, r * 0.52);
    ctx.lineTo(-r * 0.58, r * 0.54);
    ctx.closePath();
    ctx.fill();

    // 顶部受光切面
    ctx.fillStyle = 'rgba(235, 244, 250, 0.26)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.3);
    ctx.lineTo(-r * 0.1, -r * 0.66);
    ctx.lineTo(r * 0.44, -r * 0.42);
    ctx.lineTo(0, -r * 0.12);
    ctx.closePath();
    ctx.fill();

    // 青苔小斑点
    if (rock.moss) {
      ctx.fillStyle = 'rgba(104, 168, 72, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.35, r * 0.26, r * 0.13, -0.3, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // 奶蛙禁地外围古老巨石阵（深玄武岩高耸石柱 + 呼吸暗金/红符文）
  function drawMonolith(ctx, rock, time) {
    var x = rock.x;
    var y = rock.y;
    var r = rock.radius || 36;
    var hs = rock.heightScale || 1.15;
    var h = r * 1.85 * hs;
    var glow = 0.45 + 0.45 * Math.sin((time || 0) * 2.4 + (rock.runePhase || 0));

    ctx.save();
    ctx.translate(x, y);

    // 底部厚重投射阴影
    drawGroundShadow(ctx, 8, r * 0.34, r * 1.12, r * 0.52, 0.42);

    // 底座碎石环
    ctx.fillStyle = '#332C28';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.26, r * 0.92, r * 0.44, 0, 0, TWO_PI);
    ctx.fill();

    // 巨石主柱体（微倾斜古朴玄武岩方碑）
    var g = ctx.createLinearGradient(-r * 0.7, -h, r * 0.7, r * 0.3);
    g.addColorStop(0, '#6B6660');
    g.addColorStop(0.35, '#47423E');
    g.addColorStop(0.8, '#2C2826');
    g.addColorStop(1, '#1E1A18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, r * 0.28);
    ctx.lineTo(-r * 0.54, -h * 0.78);
    ctx.lineTo(-r * 0.14, -h);
    ctx.lineTo(r * 0.36, -h * 0.88);
    ctx.lineTo(r * 0.66, r * 0.24);
    ctx.lineTo(r * 0.22, r * 0.44);
    ctx.lineTo(-r * 0.38, r * 0.42);
    ctx.closePath();
    ctx.fill();

    // 左侧受光棱面
    ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.22);
    ctx.lineTo(-r * 0.50, -h * 0.74);
    ctx.lineTo(-r * 0.12, -h * 0.96);
    ctx.lineTo(-r * 0.04, r * 0.34);
    ctx.closePath();
    ctx.fill();

    // 雕刻发光符文（正门两侧石柱泛警示红金双光）
    var runeCol = rock.isGatePillar
      ? 'rgba(248, 113, 113, ' + (0.52 + glow * 0.42) + ')'
      : 'rgba(250, 204, 21, ' + (0.38 + glow * 0.36) + ')';
    ctx.strokeStyle = runeCol;
    ctx.lineWidth = rock.isGatePillar ? 2.6 : 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.68);
    ctx.lineTo(0, -h * 0.12);
    ctx.moveTo(-r * 0.22, -h * 0.52);
    ctx.lineTo(0, -h * 0.68);
    ctx.lineTo(r * 0.22, -h * 0.52);
    ctx.moveTo(-r * 0.18, -h * 0.30);
    ctx.lineTo(r * 0.18, -h * 0.30);
    ctx.stroke();

    // 门柱顶端火焰/暗金警示晶核
    if (rock.isGatePillar) {
      var orbG = ctx.createRadialGradient(0, -h * 0.94, 1, 0, -h * 0.94, r * 0.38);
      orbG.addColorStop(0, 'rgba(254, 240, 138, ' + (0.75 + glow * 0.25) + ')');
      orbG.addColorStop(0.5, 'rgba(239, 68, 68, ' + (0.45 + glow * 0.3) + ')');
      orbG.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(0, -h * 0.94, r * 0.38, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ========================================================================
     2.5 固定探索宝箱（青铜 / 白银 / 黄金三种光泽区分 + 受击晃动 + 血条）
     ======================================================================== */
  var CHEST_PALETTES = {
    bronze: {
      name: '青铜宝箱',
      woodTop: '#A16207',
      woodMid: '#78350F',
      woodDark: '#451A03',
      metalHi: '#FDBA74',
      metalMid: '#CD7F32',
      metalDark: '#7C2D12',
      aura: 'rgba(205, 127, 50, 0.32)',
      sparkle: '#FDE68A',
      barFill: '#F59E0B'
    },
    silver: {
      name: '白银宝箱',
      woodTop: '#64748B',
      woodMid: '#475569',
      woodDark: '#1E293B',
      metalHi: '#F8FAFC',
      metalMid: '#CBD5E1',
      metalDark: '#64748B',
      aura: 'rgba(186, 230, 253, 0.38)',
      sparkle: '#E0F2FE',
      barFill: '#38BDF8'
    },
    gold: {
      name: '黄金宝箱',
      woodTop: '#D97706',
      woodMid: '#B45309',
      woodDark: '#713F12',
      metalHi: '#FEF9C3',
      metalMid: '#FACC15',
      metalDark: '#CA8A04',
      aura: 'rgba(250, 204, 21, 0.46)',
      sparkle: '#FEF08A',
      barFill: '#FACC15'
    }
  };

  function drawChest(ctx, chest, time) {
    if (!chest || chest.opened || chest.dead || chest.active === false) return;
    var tierKey = chest.tierId || (typeof chest.tier === 'string' ? chest.tier : (chest.tier && chest.tier.id)) || 'bronze';
    var pal = CHEST_PALETTES[tierKey] || CHEST_PALETTES.bronze;
    var r = chest.radius || 22;
    var halfW = r * 1.05;
    var boxH = r * 1.18;

    // 受击高频左右晃动与微幅弹跳
    var hitShake = chest.shakeTimer > 0 ? chest.shakeTimer : (chest.hitFlash > 0 ? chest.hitFlash : 0);
    var shakeAmt = Math.min(1, hitShake / 0.16);
    var shakeX = shakeAmt > 0 ? Math.sin(time * 72 + (chest.id || 0)) * 5.2 * shakeAmt : 0;
    var shakeRot = shakeAmt > 0 ? Math.sin(time * 68 + (chest.id || 0)) * 0.14 * shakeAmt : 0;
    var breath = Math.sin(time * 3.0 + (chest.phase || chest.x * 0.01));

    ctx.save();
    ctx.translate(chest.x + shakeX, chest.y);

    // 柔和底层品级光晕
    var auraR = r * (1.58 + breath * 0.10);
    var ag = ctx.createRadialGradient(0, 2, r * 0.25, 0, 2, auraR);
    ag.addColorStop(0, pal.aura);
    ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 2, auraR, 0, TWO_PI);
    ctx.fill();

    // 地面柔和投影
    drawGroundShadow(ctx, 0, r * 0.56, halfW * 1.12, r * 0.48, 0.38);

    ctx.save();
    ctx.rotate(shakeRot);
    var squash = 1 + shakeAmt * 0.08;
    ctx.scale(squash, 1 / squash);

    // 1) 箱体底座（带立体垂直渐变，无黑描边）
    var bodyTop = -boxH * 0.18;
    var bodyH = boxH * 0.72;
    var bodyG = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + bodyH);
    bodyG.addColorStop(0, pal.woodTop);
    bodyG.addColorStop(0.55, pal.woodMid);
    bodyG.addColorStop(1, pal.woodDark);
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-halfW, bodyTop, halfW * 2, bodyH, [3, 3, 7, 7]);
    else ctx.rect(-halfW, bodyTop, halfW * 2, bodyH);
    ctx.fill();

    // 2) 圆拱箱盖（上沿高光饱满）
    var lidTop = -boxH * 0.68;
    var lidH = boxH * 0.56;
    var lidG = ctx.createLinearGradient(0, lidTop, 0, lidTop + lidH);
    lidG.addColorStop(0, pal.metalHi);
    lidG.addColorStop(0.24, pal.woodTop);
    lidG.addColorStop(0.82, pal.woodMid);
    lidG.addColorStop(1, pal.woodDark);
    ctx.fillStyle = lidG;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-halfW * 1.04, lidTop, halfW * 2.08, lidH, [10, 10, 4, 4]);
    else ctx.rect(-halfW * 1.04, lidTop, halfW * 2.08, lidH);
    ctx.fill();

    // 3) 金属纵横包边条（区分铜/银/金质感核心）
    var metalG = ctx.createLinearGradient(-halfW, lidTop, halfW, bodyTop + bodyH);
    metalG.addColorStop(0, pal.metalHi);
    metalG.addColorStop(0.48, pal.metalMid);
    metalG.addColorStop(1, pal.metalDark);
    ctx.fillStyle = metalG;

    // 两侧竖向金属束带
    var bandW = Math.max(4.5, r * 0.22);
    ctx.fillRect(-halfW * 0.72, lidTop + 1, bandW, boxH * 1.18);
    ctx.fillRect(halfW * 0.72 - bandW, lidTop + 1, bandW, boxH * 1.18);

    // 中缝横向金属压条
    ctx.fillRect(-halfW * 1.04, bodyTop - 3, halfW * 2.08, 5.5);

    // 4) 中心金属锁扣与钥匙孔
    ctx.fillStyle = pal.metalHi;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-5.8, bodyTop - 6.5, 11.6, 14.5, 3.5);
    else ctx.rect(-5.8, bodyTop - 6.5, 11.6, 14.5);
    ctx.fill();

    ctx.fillStyle = pal.metalDark;
    ctx.beginPath();
    ctx.arc(0, bodyTop - 0.5, 2.3, 0, TWO_PI);
    ctx.fill();
    ctx.fillRect(-1.1, bodyTop + 0.5, 2.2, 4.2);

    // 5) 顶部柔和哑光光泽 + 银/金宝箱动态流光星芒
    drawClayGloss(ctx, -halfW * 0.28, lidTop + lidH * 0.28, halfW * 0.42, lidH * 0.16, -0.06, tierKey === 'gold' ? 0.55 : 0.36);

    if (tierKey === 'gold' || tierKey === 'silver') {
      var spAlpha = Math.max(0, Math.sin(time * (tierKey === 'gold' ? 5.2 : 3.6) + chest.x * 0.03));
      if (spAlpha > 0.15) {
        var sx = halfW * 0.52;
        var sy = lidTop + 2;
        var spR = (tierKey === 'gold' ? 7.5 : 5.5) * spAlpha;
        ctx.save();
        ctx.globalAlpha = spAlpha * 0.92;
        ctx.fillStyle = pal.sparkle;
        ctx.beginPath();
        ctx.moveTo(sx, sy - spR);
        ctx.lineTo(sx + spR * 0.28, sy - spR * 0.28);
        ctx.lineTo(sx + spR, sy);
        ctx.lineTo(sx + spR * 0.28, sy + spR * 0.28);
        ctx.lineTo(sx, sy + spR);
        ctx.lineTo(sx - spR * 0.28, sy + spR * 0.28);
        ctx.lineTo(sx - spR, sy);
        ctx.lineTo(sx - spR * 0.28, sy - spR * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 受击纯白高光闪烁
    if (chest.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.68, chest.hitFlash * 4.5) + ')';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-halfW * 1.04, lidTop, halfW * 2.08, boxH * 1.24, 8);
      else ctx.rect(-halfW * 1.04, lidTop, halfW * 2.08, boxH * 1.24);
      ctx.fill();
    }
    ctx.restore();

    // 6) 头顶品级标签与血条
    var maxHp = Math.max(1, chest.maxHp || 100);
    var curHp = Math.max(0, chest.hp != null ? chest.hp : maxHp);
    var hpRatio = Math.min(1, curHp / maxHp);
    var barW = Math.max(42, r * 2.1);
    var barH = 5.5;
    var barY = -boxH * 0.98;

    // 标签（金/银始终微显，或受击/掉血时高亮）
    ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 10, 0.82)';
    ctx.fillText(chest.name || pal.name, 1, barY - 4);
    ctx.fillStyle = pal.metalHi;
    ctx.fillText(chest.name || pal.name, 0, barY - 5);

    // 血条底框与进度
    ctx.fillStyle = 'rgba(10, 14, 12, 0.82)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = hpRatio > 0.35 ? pal.barFill : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    ctx.restore();
  }

  /* ========================================================================
     3. 极简黑色线条火柴人主角（缩小约 28% 更利落 + attackAnim 技能动作联动）
        支持 player.attackAnim = { type: 'slash'|'throw'|'cast'|'spin', timer, duration, angle, color, sweepDir }
     ======================================================================== */
  function drawPlayer(ctx, player, time) {
    var x = player.x;
    var y = player.y;
    var moving = !!player.isMoving;
    var facing = player.facing || 1;
    var invuln = player.invulnTimer || 0;
    var hitFlash = player.hitFlash || 0;
    var walk = moving ? (player.walkPhase || time * 13) : 0;

    // 攻击联动动画状态解析
    var atk = player.attackAnim;
    var atkActive = !!(atk && atk.timer > 0);
    var atkType = atkActive ? (atk.type || 'slash') : '';
    var atkDur = atkActive ? Math.max(0.05, atk.duration || 0.24) : 0.24;
    var atkProgress = atkActive ? Math.max(0, Math.min(1, 1 - atk.timer / atkDur)) : 0;
    var atkIntensity = atkActive ? Math.sin(atkProgress * Math.PI) : 0; // 0 -> 1 -> 0 柔和包络
    var atkColor = (atkActive && atk.color) ? atk.color
      : (atkType === 'throw' ? '#F87171' : atkType === 'cast' ? '#FACC15' : '#38BDF8');

    // 若攻击带明确方向角，微调动作朝向
    var actionFacing = facing;
    if (atkActive && typeof atk.angle === 'number' && (atkType === 'throw' || atkType === 'slash')) {
      actionFacing = Math.cos(atk.angle) < -0.05 ? -1 : (Math.cos(atk.angle) > 0.05 ? 1 : facing);
    }

    ctx.save();
    ctx.translate(x, y);

    // 奶鸽专属「圣羽庇护」每 7 秒柔和金白圣羽治疗光环
    if ((player.holyFeatherWaveTimer || 0) > 0) {
      var hfMax = player.holyFeatherWaveMax || 0.72;
      var hfProg = 1 - Math.max(0, Math.min(1, player.holyFeatherWaveTimer / hfMax));
      var hfRad = 18 + ((player.holyFeatherRadius || 90) - 18) * hfProg;
      ctx.save();
      ctx.globalAlpha = (1 - hfProg) * 0.78;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, hfRad, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      for (var hfi = 0; hfi < 6; hfi++) {
        var hfa = time * 2.4 + (TWO_PI / 6) * hfi;
        ctx.beginPath();
        ctx.ellipse(Math.cos(hfa) * hfRad * 0.85, Math.sin(hfa) * hfRad * 0.85, 5, 2.4, hfa, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 彩蛋 / 奶鸽祝福小徽记环绕微光点（绝不挡视野）
    if (player.candyTimer > 0) {
      ctx.save();
      ctx.fillStyle = '#FFF0B0';
      var direction = Math.atan2(player.vy || 0, player.vx || 0);
      for (var sparkle = 0; sparkle < 5; sparkle++) {
        var trail = (time * 4 + sparkle / 5) % 1;
        var tx = -Math.cos(direction) * trail * 38 + Math.sin(sparkle * 2) * 9;
        var ty = -Math.sin(direction) * trail * 38 - 10 + Math.cos(sparkle * 3) * 7;
        ctx.globalAlpha = 1 - trail;
        ctx.fillRect(tx - 4, ty - 1, 8, 2);
        ctx.fillRect(tx - 1, ty - 4, 2, 8);
      }
      ctx.restore();
    }
    if (player.relics && player.relics.length > 0) {
      ctx.save();
      var rDots = Math.min(6, player.relics.length);
      for (var rdi = 0; rdi < rDots; rdi++) {
        var rda = time * 2.2 + (TWO_PI / rDots) * rdi;
        ctx.fillStyle = rdi % 2 === 0 ? 'rgba(250, 204, 21, 0.82)' : 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(Math.cos(rda) * 20, 12 + Math.sin(rda) * 7, 2.4, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 无敌帧半透明微闪
    if (invuln > 0 && Math.floor(time * 20) % 2 === 0 && hitFlash <= 0 && !player.victoryLaugh) {
      ctx.globalAlpha = 0.55;
    }

    // 通关胜利专用：主角火柴人丢下武器、原地捧腹仰天/弯腰狂笑动画
    if (player.victoryLaugh) {
      var A = global.NaiwaAudio;
      var amp = (A && A.getFinaleLaughAmplitude) ? A.getFinaleLaughAmplitude() : 0;
      var beat = Math.sin(time * 15);
      var leanBack = Math.sin(time * 5.2); // 正为仰天大笑，负为弯腰捧腹
      var shakeX = Math.sin(time * 28) * (1.8 + amp * 2.4);

      ctx.save();
      ctx.translate(shakeX, 0);
      drawGroundShadow(ctx, 0, 14, 15, 6, 0.36);

      // 脚下欢庆金光环
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 12, 20 + Math.sin(time * 8) * 3, 8, 0, 0, TWO_PI);
      ctx.stroke();

      ctx.save();
      ctx.scale(0.88, 0.88);
      var stomp = Math.abs(beat) * 3.2;
      ctx.strokeStyle = '#111115';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 外八跺脚双腿
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(-6, 8);
      ctx.lineTo(-9, 14 - stomp * 0.5);
      ctx.moveTo(0, 1);
      ctx.lineTo(6, 8);
      ctx.lineTo(9, 14 - (3.2 - stomp) * 0.5);
      ctx.stroke();

      // 躯干随捧腹节奏大幅前俯后仰
      var spineTopX = leanBack < 0 ? facing * 5 : -facing * 4;
      var spineTopY = leanBack < 0 ? -10 : -14;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(facing * 2.5, -5, spineTopX, spineTopY);
      ctx.stroke();

      // 双手死死抱住肚子高频揉拍
      var bellyX = spineTopX * 0.45 + facing * 3.5;
      var bellyY = -4 + beat * 1.6;
      ctx.beginPath();
      ctx.moveTo(spineTopX, spineTopY + 3);
      ctx.lineTo(spineTopX - facing * 5, -7);
      ctx.lineTo(bellyX - 2, bellyY);
      ctx.moveTo(spineTopX, spineTopY + 3);
      ctx.lineTo(spineTopX + facing * 6, -6);
      ctx.lineTo(bellyX + 3, bellyY + 1);
      ctx.stroke();

      // 笑到颤抖的头 + 月牙笑眼 + 大张哈哈笑嘴
      var headX = spineTopX + (leanBack < 0 ? facing * 2.5 : -facing * 1.5);
      var headY = spineTopY - 7.5;
      ctx.fillStyle = '#111115';
      ctx.beginPath();
      ctx.arc(headX, headY, 7.6, 0, TWO_PI);
      ctx.fill();

      // 弯弯月牙笑眼 & 暗红张开大嘴
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headX - 4.2, headY - 2.2);
      ctx.quadraticCurveTo(headX - 2.5, headY - 4.0, headX - 1.0, headY - 2.2);
      ctx.moveTo(headX + 1.0, headY - 2.2);
      ctx.quadraticCurveTo(headX + 2.5, headY - 4.0, headX + 4.2, headY - 2.2);
      ctx.stroke();

      var mOpen = 2.6 + amp * 1.5 + Math.abs(beat) * 0.9;
      ctx.fillStyle = '#9E2A2B';
      ctx.beginPath();
      ctx.ellipse(headX + facing * 0.8, headY + 2.2, 4.0, mOpen, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(headX + facing * 0.8 - 2.8, headY + 0.3, 5.6, 1.3);

      ctx.restore();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 整体缩放 0.72（缩小约 28%，手机竖屏观感更利落敏捷）
    ctx.save();
    ctx.scale(0.72, 0.72);

    // 施法 / 释放技能瞬间的脚下微光脉冲环
    if (atkActive) {
      ctx.save();
      var footR = (atkType === 'cast' ? 24 : 17) * (0.55 + atkProgress * 0.65);
      ctx.globalAlpha = Math.max(0, (1 - atkProgress) * 0.65);
      ctx.strokeStyle = atkColor;
      ctx.lineWidth = atkType === 'cast' ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 14, footR, footR * 0.45, 0, 0, TWO_PI);
      ctx.stroke();

      if (atkType === 'cast') {
        var fg = ctx.createRadialGradient(0, 14, 2, 0, 14, footR);
        fg.addColorStop(0, atkColor);
        fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(0, 14, footR, footR * 0.45, 0, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 奶蛋神装 / 重力护盾光环
    if (player.hasShield) {
      ctx.save();
      var pulse = 1 + Math.sin(time * 5) * 0.05;
      var sg = ctx.createRadialGradient(0, -7, 10, 0, -7, 30 * pulse);
      sg.addColorStop(0, 'rgba(255, 248, 196, 0.06)');
      sg.addColorStop(0.75, 'rgba(255, 224, 102, 0.22)');
      sg.addColorStop(1, 'rgba(255, 240, 140, 0.68)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, -7, 30 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    drawGroundShadow(ctx, 0, 14, 12.5, 5.2, 0.34);

    var bob = moving ? Math.abs(Math.sin(walk)) * -3.4 : Math.sin(time * 3.5) * 1.0;
    if (atkActive && atkType === 'cast') bob -= atkIntensity * 2.5;
    var lean = moving ? facing * 0.14 : 0;
    if (atkActive && (atkType === 'throw' || atkType === 'slash')) {
      lean += actionFacing * atkIntensity * 0.16;
    }

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    var strokeColor = hitFlash > 0 ? '#FFFFFF' : '#111115';
    var headFill = hitFlash > 0 ? '#FFFFFF' : '#111115';

    // 奔跑四肢摆动角度
    var legSwing = moving ? Math.sin(walk) * 9.5 : 3.4;
    var armSwing = moving ? Math.sin(walk + Math.PI) * 7.2 : 2.2;

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 双腿
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(-legSwing * 0.65, 8);
    ctx.lineTo(-legSwing, 14);
    ctx.moveTo(0, 1);
    ctx.lineTo(legSwing * 0.65, 8);
    ctx.lineTo(legSwing, 14);
    ctx.stroke();

    // 躯干
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 2);
    ctx.stroke();

    // 手臂姿态：根据 attackAnim 切换【常规 / 挥砍 / 投掷 / 举手施法】
    var shoulderY = -11;
    var backHandX = -facing * (8 + armSwing * 0.45);
    var backHandY = -4 + Math.abs(armSwing) * 0.25;
    var frontHandX = facing * (10 - armSwing * 0.4);
    var frontHandY = -6 + armSwing * 0.2;
    var swordTipX = frontHandX + facing * 11;
    var swordTipY = frontHandY - 9;

    if (atkActive) {
      if (atkType === 'throw') {
        // 投掷飞镖/镰刀：前臂沿发射角猛然甩出，后臂后拉保持平衡
        var aimA = (typeof atk.angle === 'number') ? atk.angle : (actionFacing < 0 ? Math.PI : 0);
        var thrust = 12 + atkIntensity * 5;
        frontHandX = Math.cos(aimA) * thrust;
        frontHandY = shoulderY + Math.sin(aimA) * thrust;
        backHandX = -Math.cos(aimA) * 9.5;
        backHandY = shoulderY - Math.sin(aimA) * 4 + 4;
        swordTipX = frontHandX + Math.cos(aimA - actionFacing * 0.45) * 11;
        swordTipY = frontHandY + Math.sin(aimA - actionFacing * 0.45) * 11;
      } else if (atkType === 'cast') {
        // 雷霆/暴风雪/烈焰施法：双手高举蓄能，头顶汇聚微光
        var lift = atkIntensity;
        frontHandX = actionFacing * (7 + (1 - lift) * 3);
        frontHandY = shoulderY - 9 - lift * 6;
        backHandX = -actionFacing * (7 + (1 - lift) * 3);
        backHandY = shoulderY - 7 - lift * 6;
        swordTipX = frontHandX + actionFacing * 4;
        swordTipY = frontHandY - 12;
      } else {
        // slash / spin：挥剑斩击（支持正反手大弧度连斩动作联动）
        var sweepDir = (atk && atk.sweepDir === -1) ? -1 : 1;
        var swingArc = sweepDir > 0
          ? (-1.45 + atkProgress * 2.95)   // 正手：高举斜劈
          : (1.45 - atkProgress * 2.95);   // 反手：低位上撩横扫
        var worldAng = actionFacing > 0 ? swingArc : (Math.PI - swingArc);
        frontHandX = Math.cos(worldAng) * 13;
        frontHandY = shoulderY + Math.sin(worldAng) * 11.5;
        backHandX = -actionFacing * 9.5;
        backHandY = shoulderY + (sweepDir > 0 ? 5 : 2);
        swordTipX = frontHandX + Math.cos(worldAng) * 15.5;
        swordTipY = frontHandY + Math.sin(worldAng) * 15.5;
      }
    }

    // 绘制双臂
    ctx.beginPath();
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(backHandX, backHandY);
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(frontHandX, frontHandY);
    ctx.stroke();

    // 极简青光手剑（挥砍时带瞬时斩击弧光）
    ctx.save();
    ctx.strokeStyle = hitFlash > 0 ? '#FFFFFF' : (atkActive && atkType !== 'throw' ? atkColor : '#38BDF8');
    ctx.lineWidth = atkActive ? 3.2 : 2.6;
    ctx.beginPath();
    ctx.moveTo(frontHandX, frontHandY);
    ctx.lineTo(swordTipX, swordTipY);
    ctx.stroke();

    ctx.strokeStyle = '#F0F9FF';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(frontHandX + (swordTipX - frontHandX) * 0.18, frontHandY + (swordTipY - frontHandY) * 0.18);
    ctx.lineTo(swordTipX, swordTipY);
    ctx.stroke();

    // 动作联动瞬时微光特效（斩击弧 / 投掷星芒 / 施法光球）
    if (atkActive) {
      ctx.globalAlpha = Math.max(0, (1 - atkProgress * 0.85) * 0.9);
      if (atkType === 'slash' || atkType === 'spin') {
        var sDir = (atk && atk.sweepDir === -1) ? -1 : 1;
        ctx.strokeStyle = atkColor;
        ctx.lineWidth = 4.5 * (1 - atkProgress * 0.45);
        ctx.beginPath();
        if (actionFacing > 0) {
          if (sDir > 0) {
            ctx.arc(0, shoulderY, 26, -1.5 + atkProgress * 1.15, -0.35 + atkProgress * 2.25);
          } else {
            ctx.arc(0, shoulderY, 26, 0.35 - atkProgress * 2.25, 1.5 - atkProgress * 1.15);
          }
        } else {
          if (sDir > 0) {
            ctx.arc(0, shoulderY, 26, Math.PI + 0.35 - atkProgress * 2.25, Math.PI + 1.5 - atkProgress * 1.15);
          } else {
            ctx.arc(0, shoulderY, 26, Math.PI - 1.5 + atkProgress * 1.15, Math.PI - 0.35 + atkProgress * 2.25);
          }
        }
        ctx.stroke();
      } else if (atkType === 'throw') {
        var sparkR = 5.5 + atkIntensity * 5;
        var tg = ctx.createRadialGradient(frontHandX, frontHandY, 1, frontHandX, frontHandY, sparkR);
        tg.addColorStop(0, '#FFFFFF');
        tg.addColorStop(0.5, atkColor);
        tg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(frontHandX, frontHandY, sparkR, 0, TWO_PI);
        ctx.fill();
      } else if (atkType === 'cast') {
        var orbY = shoulderY - 17;
        var orbR = 6 + atkIntensity * 6.5;
        var cg = ctx.createRadialGradient(0, orbY, 1, 0, orbY, orbR);
        cg.addColorStop(0, '#FFFFFF');
        cg.addColorStop(0.45, atkColor);
        cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, orbY, orbR, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();

    // 极简圆形头部
    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(0, -19.5, 6.4, 0, TWO_PI);
    ctx.fill();

    // 诈死彩蛋前 8 秒：主角自由走动同时头顶冒开心笑脸与「哈哈哈赢啦！」气泡
    if ((player.fakeCelebrateTimer || 0) > 0) {
      ctx.save();
      var celBob = -Math.abs(Math.sin(time * 12)) * 5;
      ctx.translate(0, celBob);
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -34, 9.5, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-3.5, -35.5, 1.8, Math.PI, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.5, -35.5, 1.8, Math.PI, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#B91C1C';
      ctx.beginPath();
      ctx.arc(0, -32.2, 4.2, 0, Math.PI);
      ctx.fill();

      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 15, 25, 0.78)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-42, -62, 84, 18, 9);
      else ctx.rect(-42, -62, 84, 18);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillText('哈哈哈赢啦！', 0, -52.5);
      ctx.restore();
    }

    // 受击闪白外光晕
    if (hitFlash > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -8, 19, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    // 角色上方迷你绿色生命条（随缩小后的火柴人等比紧凑排版）
    var hpRatio = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp)));
    var barW = 30;
    var barH = 4;
    var barY = -27;
    ctx.fillStyle = 'rgba(12, 18, 14, 0.72)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = hpRatio > 0.5 ? '#4ADE80' : hpRatio > 0.25 ? '#FACC15' : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    ctx.restore();
  }

  /* ========================================================================
     3.5 胜利结算弹窗专属特写：火柴人捧腹仰天/弯腰狂笑舞台
     ======================================================================== */
  function drawVictoryLaughingStickman(ctx, w, h, time, amp) {
    if (!ctx || w <= 0 || h <= 0) return;
    ctx.clearRect(0, 0, w, h);

    var a = Math.max(0, Math.min(1, amp || 0));
    var laughCycle = Math.sin(time * 4.8); // +1 仰头后仰狂笑，-1 弯腰捂肚笑到直不起腰
    var shakeFreq = Math.sin(time * 22);
    var pat = Math.sin(time * 18) * (3.5 + a * 3.5);
    var cx = w * 0.5 + shakeFreq * (2.0 + a * 2.5);
    var baseY = h * 0.80;

    // 背景欢庆暖金聚光圆晕
    var bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, h * 0.58);
    bg.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
    bg.addColorStop(0.6, 'rgba(245, 158, 11, 0.14)');
    bg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 地面投影
    drawGroundShadow(ctx, cx, baseY + 4, 34, 9, 0.38);

    ctx.save();
    ctx.translate(cx, baseY);

    // 双脚外八高频剁地
    var stompL = Math.max(0, Math.sin(time * 19)) * 7;
    var stompR = Math.max(0, Math.sin(time * 19 + Math.PI)) * 7;
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 先画一层微暖白外衬保证深色弹窗背景内极高辨识度，再画实黑火柴人本体
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? 'rgba(255, 243, 176, 0.42)' : '#141418';
      ctx.lineWidth = pass === 0 ? 9.5 : 5.4;

      var hipX = 0;
      var hipY = -28;
      // 弯腰驼背(-1) vs 仰头后仰(+1)
      var shoulderX = laughCycle < 0 ? 15 + (-laughCycle) * 10 : -10 - laughCycle * 7;
      var shoulderY = laughCycle < 0 ? -52 + (-laughCycle) * 6 : -64;
      var bellyX = (hipX + shoulderX) * 0.5 + 10;
      var bellyY = (hipY + shoulderY) * 0.5 + 6;

      // 双腿外八微蹲蹬地
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(-14, -14);
      ctx.lineTo(-21, -stompL);
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(15, -14);
      ctx.lineTo(22, -stompR);
      ctx.stroke();

      // 弯曲躯干
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.quadraticCurveTo(bellyX - 6, bellyY - 2, shoulderX, shoulderY);
      ctx.stroke();

      // 双手紧紧捂在肚皮上高频拍打
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY + 4);
      ctx.lineTo(shoulderX - 16, bellyY - 4);
      ctx.lineTo(bellyX - 3, bellyY + pat * 0.65);
      ctx.moveTo(shoulderX, shoulderY + 4);
      ctx.lineTo(shoulderX + 20, bellyY - 2);
      ctx.lineTo(bellyX + 5, bellyY - pat * 0.65);
      ctx.stroke();
    }

    // 捧腹时的头部坐标与角度
    var shX = laughCycle < 0 ? 15 + (-laughCycle) * 10 : -10 - laughCycle * 7;
    var shY = laughCycle < 0 ? -52 + (-laughCycle) * 6 : -64;
    var headX = shX + (laughCycle < 0 ? 8 : -6);
    var headY = shY - 19;
    var headTilt = laughCycle < 0 ? 0.38 : -0.45;

    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headTilt);

    // 柔和金光头廓 + 纯黑圆头
    ctx.fillStyle = 'rgba(255, 243, 176, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 19.5, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#141418';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TWO_PI);
    ctx.fill();

    // 眯成向上弯的月牙笑眼
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9.5, -5);
    ctx.quadraticCurveTo(-5.5, -10, -1.5, -5.5);
    ctx.moveTo(2.5, -5.5);
    ctx.quadraticCurveTo(6.5, -10, 10.5, -5);
    ctx.stroke();

    // 极致张开的大笑嘴巴 + 暗红口腔 + 洁白大牙 + 小舌头
    var mouthH = 7.8 + a * 3.8 + Math.abs(Math.sin(time * 20)) * 2.2;
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(2, 5.2, 8.8, mouthH * 0.72, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(-5.2, 0.4, 14.4, 3.0);
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(2, 7.2 + mouthH * 0.18, 4.6, 2.3, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 飞溅的欢呼“哈！”弧纹与喜极而泣小星点
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (var hi = 0; hi < 3; hi++) {
      var hp = ((time * 1.4 + hi * 0.33) % 1);
      var hx = cx - cx + (hi === 0 ? -48 : (hi === 1 ? 52 : 34)) + Math.sin(time * 5 + hi) * 6;
      var hy = -76 - hp * 32;
      ctx.globalAlpha = (1 - hp) * 0.92;
      ctx.fillStyle = hi === 1 ? '#FDE047' : '#FFFBEB';
      ctx.fillText(hi === 2 ? 'HAHA!' : '哈!', hx, hy);
    }

    ctx.restore();
  }

  /* ========================================================================
     4. 5 种小兵（黏液怪 / 多足虫 / 投掷怪 / 飞行甲虫 / 自爆蜂）
        统一奶黄家族色系（淡奶黄 / 焦糖黄 / 柠檬明黄 / 鹅黄琥珀金 / 香蕉黄），
        靠体型轮廓、不同深浅黄色与少量深色眼睛/翅膀/自爆红圈做区分
        同时完整映射 config.js 的 id：slime, ant, mantis, beetle, fly
     ======================================================================== */
  var minionSpriteCache = {};
  var naigeSpriteCache = {};
  var phase2VignetteCanvas = null;
  var mochiSpriteCanvas = null;
  var tangyuanSpriteCanvas = null;
  var cloudSpriteCanvas = null;
  var basketballSpriteCanvas = null;

  function getCachedOffscreen(cacheObj, key, half, drawFn) {
    if (cacheObj[key]) return cacheObj[key];
    if (typeof document === 'undefined') return null;
    var scale = 2;
    var size = half * 2;
    var c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.scale(scale, scale);
    gctx.translate(half, half);
    drawFn(gctx);
    cacheObj[key] = { canvas: c, half: half };
    return cacheObj[key];
  }

  function getMinionCacheSize() {
    return Object.keys(minionSpriteCache).length;
  }

  function renderMinionToOffscreen(gctx, type, r, slowed) {
    // 1) 前期：奶黄果冻史莱姆 (slime) —— 统一纳入奶蛙家族粉糯奶黄系
    if (type === 'slime') {
      var sg = gctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.1);
      sg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF2');
      sg.addColorStop(0.55, slowed ? '#7DD3FC' : '#FFE045');
      sg.addColorStop(1, slowed ? '#0284C7' : '#D98515');
      gctx.fillStyle = sg;
      gctx.beginPath();
      gctx.moveTo(-r, r * 0.45);
      gctx.quadraticCurveTo(-r * 1.05, -r * 0.82, 0, -r * 0.88);
      gctx.quadraticCurveTo(r * 1.05, -r * 0.82, r, r * 0.45);
      gctx.quadraticCurveTo(0, r * 0.72, -r, r * 0.45);
      gctx.closePath();
      gctx.fill();
      drawClayGloss(gctx, -r * 0.3, -r * 0.38, r * 0.32, r * 0.16, -0.4, 0.65);
      gctx.fillStyle = '#4A2B0A';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 2) 前期：圆滚滚小奶豆 (milk_bean / ant)
    if (type === 'milk_bean' || type === 'ant' || type === 'centipede') {
      var bg = gctx.createRadialGradient(-r * 0.26, -r * 0.32, r * 0.1, 0, 0, r * 1.1);
      bg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      bg.addColorStop(0.52, slowed ? '#7DD3FC' : '#FFE45E');
      bg.addColorStop(1, slowed ? '#0284C7' : '#E59A1A');
      gctx.fillStyle = bg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.98, r * 0.88, 0, 0, TWO_PI);
      gctx.fill();
      // 小短脚
      gctx.fillStyle = '#5A5036';
      gctx.beginPath();
      gctx.ellipse(-r * 0.36, r * 0.76, r * 0.22, r * 0.14, 0, 0, TWO_PI);
      gctx.ellipse(r * 0.36, r * 0.76, r * 0.22, r * 0.14, 0, 0, TWO_PI);
      gctx.fill();
      drawClayGloss(gctx, -r * 0.28, -r * 0.35, r * 0.30, r * 0.15, -0.4, 0.6);
      // 豆豆眼与害羞腮红
      gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
      gctx.beginPath();
      gctx.ellipse(-r * 0.44, r * 0.08, r * 0.16, r * 0.10, 0, 0, TWO_PI);
      gctx.ellipse(r * 0.44, r * 0.08, r * 0.16, r * 0.10, 0, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.06, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 3) 中期：戴小钢盔举饼干盾的护卫奶兵 (biscuit_guard / beetle)
    if (type === 'biscuit_guard' || type === 'beetle') {
      var cg = gctx.createRadialGradient(-r * 0.22, -r * 0.28, r * 0.1, 0, 0, r * 1.1);
      cg.addColorStop(0, slowed ? '#E0F2FE' : '#FFF7C2');
      cg.addColorStop(0.55, slowed ? '#7DD3FC' : '#F6C945');
      cg.addColorStop(1, slowed ? '#0284C7' : '#C67D14');
      gctx.fillStyle = cg;
      gctx.beginPath();
      gctx.arc(0, r * 0.08, r * 0.88, 0, TWO_PI);
      gctx.fill();
      // 小钢盔
      var hg = gctx.createLinearGradient(0, -r, 0, -r * 0.1);
      hg.addColorStop(0, '#CBD5E1');
      hg.addColorStop(1, '#475569');
      gctx.fillStyle = hg;
      gctx.beginPath();
      gctx.arc(0, -r * 0.15, r * 0.84, Math.PI, 0);
      gctx.closePath();
      gctx.fill();
      // 饼干盾牌
      gctx.fillStyle = '#D97706';
      gctx.beginPath();
      gctx.roundRect ? gctx.roundRect(r * 0.28, -r * 0.36, r * 0.72, r * 0.86, 4) : gctx.rect(r * 0.28, -r * 0.36, r * 0.72, r * 0.86);
      gctx.fill();
      gctx.fillStyle = '#FDE68A';
      gctx.fillRect(r * 0.42, -r * 0.18, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.68, -r * 0.18, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.42, r * 0.10, r * 0.12, r * 0.12);
      gctx.fillRect(r * 0.68, r * 0.10, r * 0.12, r * 0.12);
      // 眼睛
      gctx.fillStyle = '#1E293B';
      gctx.beginPath();
      gctx.arc(-r * 0.22, r * 0.04, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.16, r * 0.04, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 4) 中期：大耳高速冲刺小奶鼠 (milk_rat / fly)
    if (type === 'milk_rat' || type === 'fly') {
      var rg = gctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.1);
      rg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      rg.addColorStop(0.6, slowed ? '#7DD3FC' : '#FDE067');
      rg.addColorStop(1, slowed ? '#0284C7' : '#D98E1B');
      // 两只大大圆耳朵
      gctx.fillStyle = rg;
      gctx.beginPath();
      gctx.arc(-r * 0.54, -r * 0.68, r * 0.42, 0, TWO_PI);
      gctx.arc(r * 0.54, -r * 0.68, r * 0.42, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FCA5A5';
      gctx.beginPath();
      gctx.arc(-r * 0.54, -r * 0.68, r * 0.22, 0, TWO_PI);
      gctx.arc(r * 0.54, -r * 0.68, r * 0.22, 0, TWO_PI);
      gctx.fill();
      // 小鼠身躯
      gctx.fillStyle = rg;
      gctx.beginPath();
      gctx.ellipse(0, r * 0.06, r * 0.85, r * 0.78, 0, 0, TWO_PI);
      gctx.fill();
      // 细长尾巴
      gctx.strokeStyle = '#C98A1A';
      gctx.lineWidth = 2;
      gctx.beginPath();
      gctx.moveTo(-r * 0.7, r * 0.35);
      gctx.quadraticCurveTo(-r * 1.25, r * 0.1, -r * 1.15, -r * 0.32);
      gctx.stroke();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(-r * 0.25, -r * 0.05, 2.2, 0, TWO_PI);
      gctx.arc(r * 0.34, -r * 0.05, 2.2, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 5) 中期：奶黄泡泡小奶鱼 (bubble_fish)
    if (type === 'bubble_fish') {
      var fg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      fg.addColorStop(0, slowed ? '#E0F2FE' : '#FFFDF0');
      fg.addColorStop(0.52, slowed ? '#7DD3FC' : '#FFE045');
      fg.addColorStop(1, slowed ? '#0284C7' : '#D98515');
      // 尾鳍
      gctx.fillStyle = '#F2AE2E';
      gctx.beginPath();
      gctx.moveTo(-r * 0.6, 0);
      gctx.lineTo(-r * 1.25, -r * 0.45);
      gctx.lineTo(-r * 1.25, r * 0.45);
      gctx.closePath();
      gctx.fill();
      // 鱼身
      gctx.fillStyle = fg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.95, r * 0.76, 0, 0, TWO_PI);
      gctx.fill();
      // 嘴边奶油小水泡
      gctx.strokeStyle = '#FEF08A';
      gctx.lineWidth = 1.6;
      gctx.beginPath();
      gctx.arc(r * 1.04, -r * 0.12, 3.2, 0, TWO_PI);
      gctx.stroke();
      gctx.fillStyle = '#2B1806';
      gctx.beginPath();
      gctx.arc(r * 0.42, -r * 0.18, 2.4, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 6) 后期：重装角盔粘土兽 (horned_clay)
    if (type === 'horned_clay') {
      var hcg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      hcg.addColorStop(0, slowed ? '#BAE6FD' : '#FDE68A');
      hcg.addColorStop(0.55, slowed ? '#38BDF8' : '#EAB308');
      hcg.addColorStop(1, slowed ? '#0369A1' : '#854D0E');
      gctx.fillStyle = hcg;
      gctx.beginPath();
      gctx.ellipse(0, r * 0.08, r * 0.96, r * 0.88, 0, 0, TWO_PI);
      gctx.fill();
      // 重甲铁盔 + 双尖角
      gctx.fillStyle = '#334155';
      gctx.beginPath();
      gctx.arc(0, -r * 0.18, r * 0.9, Math.PI, 0);
      gctx.closePath();
      gctx.fill();
      gctx.fillStyle = '#F8FAFC';
      gctx.beginPath();
      gctx.moveTo(-r * 0.65, -r * 0.55);
      gctx.lineTo(-r * 1.1, -r * 1.05);
      gctx.lineTo(-r * 0.35, -r * 0.72);
      gctx.closePath();
      gctx.fill();
      gctx.beginPath();
      gctx.moveTo(r * 0.65, -r * 0.55);
      gctx.lineTo(r * 1.1, -r * 1.05);
      gctx.lineTo(r * 0.35, -r * 0.72);
      gctx.closePath();
      gctx.fill();
      // 发光红眼
      gctx.fillStyle = '#EF4444';
      gctx.beginPath();
      gctx.arc(-r * 0.28, -r * 0.02, 2.6, 0, TWO_PI);
      gctx.arc(r * 0.28, -r * 0.02, 2.6, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 7) 后期：披红披风的狂暴小奶将 (cape_general / mantis)
    if (type === 'cape_general' || type === 'mantis') {
      // 飘扬红披风
      gctx.fillStyle = '#DC2626';
      gctx.beginPath();
      gctx.moveTo(-r * 0.2, -r * 0.45);
      gctx.lineTo(-r * 1.25, r * 0.48);
      gctx.lineTo(-r * 0.35, r * 0.78);
      gctx.closePath();
      gctx.fill();
      var cgg = gctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
      cgg.addColorStop(0, slowed ? '#E0F2FE' : '#FFF7C2');
      cgg.addColorStop(0.55, slowed ? '#7DD3FC' : '#FACC15');
      cgg.addColorStop(1, slowed ? '#0284C7' : '#B45309');
      gctx.fillStyle = cgg;
      gctx.beginPath();
      gctx.ellipse(0, 0, r * 0.88, r * 0.84, 0, 0, TWO_PI);
      gctx.fill();
      // 金色头带
      gctx.fillStyle = '#EF4444';
      gctx.fillRect(-r * 0.82, -r * 0.44, r * 1.64, r * 0.22);
      gctx.fillStyle = '#FACC15';
      gctx.beginPath();
      gctx.arc(0, -r * 0.33, 3.2, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#1E1B4B';
      gctx.beginPath();
      gctx.arc(-r * 0.24, -r * 0.06, 2.4, 0, TWO_PI);
      gctx.arc(r * 0.3, -r * 0.06, 2.4, 0, TWO_PI);
      gctx.fill();
      return;
    }

    // 8) 后期：戴尖帽的焦糖奶巫师 (shadow_mage) —— 奶黄本体 + 深棕法帽
    var smg = gctx.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.1, 0, 0, r * 1.1);
    smg.addColorStop(0, slowed ? '#BAE6FD' : '#FFF7C2');
    smg.addColorStop(0.6, slowed ? '#38BDF8' : '#F6C945');
    smg.addColorStop(1, slowed ? '#0369A1' : '#B45309');
    gctx.fillStyle = smg;
    gctx.beginPath();
    gctx.ellipse(0, r * 0.18, r * 0.84, r * 0.78, 0, 0, TWO_PI);
    gctx.fill();
    // 焦糖尖顶巫师帽
    gctx.fillStyle = '#78350F';
    gctx.beginPath();
    gctx.ellipse(0, -r * 0.25, r * 1.12, r * 0.26, 0, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#92400E';
    gctx.beginPath();
    gctx.moveTo(-r * 0.62, -r * 0.28);
    gctx.lineTo(0, -r * 1.38);
    gctx.lineTo(r * 0.62, -r * 0.28);
    gctx.closePath();
    gctx.fill();
    // 发光金眼
    gctx.fillStyle = '#FEF08A';
    gctx.beginPath();
    gctx.arc(-r * 0.24, r * 0.08, 2.6, 0, TWO_PI);
    gctx.arc(r * 0.24, r * 0.08, 2.6, 0, TWO_PI);
    gctx.fill();
  }

  function getMinionSprite(type, radius, slowed) {
    var r = Math.max(10, Math.round(radius || 13));
    var key = type + '_' + r + '_' + (slowed ? 1 : 0);
    if (minionSpriteCache[key]) return minionSpriteCache[key];
    if (typeof document === 'undefined') return null;

    var scale = 2;
    var half = Math.ceil(r * 1.8);
    var size = half * 2;
    var c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    var gctx = c.getContext('2d');
    if (!gctx) return null;

    gctx.scale(scale, scale);
    gctx.translate(half, half);
    renderMinionToOffscreen(gctx, type, r, slowed);

    minionSpriteCache[key] = { canvas: c, half: half };
    return minionSpriteCache[key];
  }

  function renderNaigeEggToCtx(gctx, r) {
    var eg = gctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.25);
    eg.addColorStop(0, '#FFFDF6');
    eg.addColorStop(0.45, '#FFEFA1');
    eg.addColorStop(0.85, '#F2C14E');
    eg.addColorStop(1, '#C98A1A');
    gctx.fillStyle = eg;
    gctx.beginPath();
    gctx.moveTo(0, -r * 1.15);
    gctx.bezierCurveTo(r * 0.72, -r * 1.12, r * 1.02, -r * 0.10, r * 0.88, r * 0.56);
    gctx.bezierCurveTo(r * 0.74, r * 1.04, -r * 0.74, r * 1.04, -r * 0.88, r * 0.56);
    gctx.bezierCurveTo(-r * 1.02, -r * 0.10, -r * 0.72, -r * 1.12, 0, -r * 1.15);
    gctx.closePath();
    gctx.fill();

    // 粉糯蛋壳柔光斑点
    drawClayGloss(gctx, -r * 0.28, -r * 0.45, r * 0.26, r * 0.14, -0.45, 0.72);
    gctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    gctx.beginPath();
    gctx.arc(r * 0.32, r * 0.18, r * 0.12, 0, TWO_PI);
    gctx.arc(-r * 0.36, r * 0.35, r * 0.09, 0, TWO_PI);
    gctx.fill();
  }

  function renderBasketballToCtx(gctx, br) {
    var bg = gctx.createRadialGradient(-br * 0.28, -br * 0.28, br * 0.1, 0, 0, br * 1.05);
    bg.addColorStop(0, '#FB923C');
    bg.addColorStop(0.6, '#EA580C');
    bg.addColorStop(1, '#9A3412');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.arc(0, 0, br, 0, TWO_PI);
    gctx.fill();

    gctx.strokeStyle = '#1C1917';
    gctx.lineWidth = Math.max(1.5, br * 0.14);
    gctx.beginPath();
    gctx.arc(0, 0, br - gctx.lineWidth * 0.4, 0, TWO_PI);
    gctx.stroke();

    // 经典篮球横纵黑线与左右弧线
    gctx.beginPath();
    gctx.moveTo(-br * 0.92, 0);
    gctx.lineTo(br * 0.92, 0);
    gctx.moveTo(0, -br * 0.92);
    gctx.lineTo(0, br * 0.92);
    gctx.stroke();

    gctx.beginPath();
    gctx.arc(-br * 0.85, 0, br * 0.68, -0.88, 0.88);
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(br * 0.85, 0, br * 0.68, Math.PI - 0.88, Math.PI + 0.88);
    gctx.stroke();
  }

  function getBasketballProjSprite(r) {
    var br = Math.max(8, Math.round(r || 10));
    var key = 'bball_proj_' + br;
    return getCachedOffscreen(naigeSpriteCache, key, Math.ceil(br * 1.4), function (gctx) {
      renderBasketballToCtx(gctx, br);
    });
  }

  function renderBasketballChickToCtx(gctx, r) {
    // 1) 右侧橙色黑纹经典篮球（严格还原图 1 右肩旁露出部分）
    gctx.save();
    gctx.translate(r * 0.78, r * 0.44);
    renderBasketballToCtx(gctx, r * 0.48);
    gctx.restore();

    // 2) 圆润明黄 Q 版小鸡仔头身
    var cg = gctx.createRadialGradient(-r * 0.22, -r * 0.25, r * 0.1, 0, -r * 0.05, r * 1.15);
    cg.addColorStop(0, '#FFF7A8');
    cg.addColorStop(0.55, '#FACC15');
    cg.addColorStop(1, '#CA8A04');
    gctx.fillStyle = cg;
    gctx.strokeStyle = '#3B2314';
    gctx.lineWidth = Math.max(1.5, r * 0.09);
    gctx.beginPath();
    gctx.ellipse(0, -r * 0.08, r * 0.94, r * 0.88, 0, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();

    // 3) 黑色背带裤 + 白色背带与领口白边（图 1 经典款）
    gctx.fillStyle = '#18181B';
    gctx.beginPath();
    gctx.moveTo(-r * 0.82, r * 0.38);
    gctx.quadraticCurveTo(-r * 0.72, r * 0.30, 0, r * 0.44);
    gctx.quadraticCurveTo(r * 0.72, r * 0.30, r * 0.82, r * 0.38);
    gctx.lineTo(r * 0.88, r * 0.96);
    gctx.quadraticCurveTo(0, r * 1.06, -r * 0.88, r * 0.96);
    gctx.closePath();
    gctx.fill();

    // 两条清晰白色背带 + V 形白领边
    gctx.strokeStyle = '#F8FAFC';
    gctx.lineWidth = Math.max(2, r * 0.14);
    gctx.lineCap = 'round';
    gctx.beginPath();
    gctx.moveTo(-r * 0.48, r * 0.38);
    gctx.lineTo(-r * 0.38, r * 0.96);
    gctx.moveTo(r * 0.48, r * 0.38);
    gctx.lineTo(r * 0.38, r * 0.96);
    gctx.stroke();
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.moveTo(-r * 0.28, r * 0.48);
    gctx.lineTo(0, r * 0.68);
    gctx.lineTo(r * 0.28, r * 0.48);
    gctx.stroke();

    // 4) 对称大圆橘红腮红
    gctx.fillStyle = '#EA580C';
    gctx.beginPath();
    gctx.arc(-r * 0.56, r * 0.14, r * 0.24, 0, TWO_PI);
    gctx.arc(r * 0.56, r * 0.14, r * 0.24, 0, TWO_PI);
    gctx.fill();

    // 5) 紧靠在一起的大白圆眼 + 黑亮眼珠
    gctx.fillStyle = '#FFFFFF';
    gctx.strokeStyle = '#18181B';
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.arc(-r * 0.24, -r * 0.12, r * 0.27, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(r * 0.24, -r * 0.12, r * 0.27, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();

    gctx.fillStyle = '#111827';
    gctx.beginPath();
    gctx.arc(-r * 0.18, -r * 0.11, r * 0.10, 0, TWO_PI);
    gctx.arc(r * 0.20, -r * 0.11, r * 0.10, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#FFFFFF';
    gctx.beginPath();
    gctx.arc(-r * 0.21, -r * 0.15, r * 0.035, 0, TWO_PI);
    gctx.arc(r * 0.17, -r * 0.15, r * 0.035, 0, TWO_PI);
    gctx.fill();

    // 6) 正中扁圆橙色微笑小鸡嘴
    gctx.fillStyle = '#FB923C';
    gctx.strokeStyle = '#431407';
    gctx.lineWidth = Math.max(1.4, r * 0.08);
    gctx.beginPath();
    gctx.ellipse(0, r * 0.15, r * 0.28, r * 0.17, 0, 0, TWO_PI);
    gctx.fill();
    gctx.stroke();
    gctx.beginPath();
    gctx.arc(0, r * 0.12, r * 0.18, 0.15, Math.PI - 0.15);
    gctx.stroke();

    // 7) 标志性深灰棕色蓬松中分头（对称向左右额头垂落）
    var hg = gctx.createLinearGradient(0, -r * 1.15, 0, -r * 0.25);
    hg.addColorStop(0, '#6B5E5B');
    hg.addColorStop(0.55, '#473E3C');
    hg.addColorStop(1, '#2D2726');
    gctx.fillStyle = hg;
    // 左分刘海
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.72);
    gctx.bezierCurveTo(-r * 0.18, -r * 1.18, -r * 1.08, -r * 1.04, -r * 1.08, -r * 0.26);
    gctx.quadraticCurveTo(-r * 0.85, -r * 0.06, -r * 0.68, -r * 0.22);
    gctx.quadraticCurveTo(-r * 0.42, -r * 0.48, 0, -r * 0.72);
    gctx.closePath();
    gctx.fill();
    // 右分刘海
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.72);
    gctx.bezierCurveTo(r * 0.18, -r * 1.18, r * 1.08, -r * 1.04, r * 1.08, -r * 0.26);
    gctx.quadraticCurveTo(r * 0.85, -r * 0.06, r * 0.68, -r * 0.22);
    gctx.quadraticCurveTo(r * 0.42, -r * 0.48, 0, -r * 0.72);
    gctx.closePath();
    gctx.fill();
  }

  function drawMinion(ctx, e, time) {
    var x = e.x;
    var y = e.y;
    var r = e.radius || 13;
    var phase = (e.animPhase || 0) + time * 8;
    var facing = (e.facing != null && e.isBasketballChick) ? e.facing : ((e.vx || 0) < -2 ? -1 : 1);
    var flash = e.hitFlash || 0;
    var slowed = (e.slowTimer || 0) > 0;
    var type = e.kind || e.typeId || 'slime';

    // 特例 1：奶鸽的高血量粘土大奶蛋（裂纹 + 二阶段倒计时进度环 + 摇晃）
    if (e.isNaigeEgg) {
      var wobble = 0;
      if (e.hatchTimer > 0 && e.hatchTimer <= 2.2) {
        wobble = Math.sin(time * 28 + e.uid) * 0.22 * (1 - e.hatchTimer / 2.2);
      } else {
        wobble = Math.sin(time * 5 + e.uid) * 0.04;
      }
      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.88, r * 0.92, r * 0.38, 0.30);
      ctx.save();
      ctx.rotate(wobble);
      var eggSp = getCachedOffscreen(naigeSpriteCache, 'egg_' + Math.round(r), Math.ceil(r * 1.5), function (gctx) {
        renderNaigeEggToCtx(gctx, r);
      });
      if (eggSp && eggSp.canvas) {
        ctx.drawImage(eggSp.canvas, -eggSp.half, -eggSp.half, eggSp.half * 2, eggSp.half * 2);
      }
      var hpRatio = Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.maxHp || 1)));
      if (hpRatio < 0.72) {
        ctx.strokeStyle = '#5C3A14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.28, -r * 0.25);
        ctx.lineTo(0, -r * 0.02);
        ctx.lineTo(-r * 0.16, r * 0.25);
        if (hpRatio < 0.38) {
          ctx.moveTo(0, -r * 0.02);
          ctx.lineTo(r * 0.34, r * 0.16);
        }
        ctx.stroke();
      }
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      // 二阶段孵化环形进度条
      if (e.hatchTimer > 0 && e.hatchMax > 0) {
        var hProg = Math.max(0, Math.min(1, 1 - e.hatchTimer / e.hatchMax));
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = hProg > 0.72 ? '#FB7185' : '#FACC15';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * hProg);
        ctx.stroke();
      }

      // 奶蛋独立小血条
      var bw = r * 1.6;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(-bw * 0.5, -r * 1.48, bw, 4.5);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-bw * 0.5, -r * 1.48, bw * hpRatio, 4.5);
      ctx.restore();
      return;
    }

    // 特例 2：Q 版篮球鸡仔（严格还原中分头、大眼腮红、黑白背带裤与侧身篮球）
    if (e.isBasketballChick) {
      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.92, r * 0.95, r * 0.38, 0.30);
      var hop = -Math.abs(Math.sin(phase * 0.8)) * 5.2;
      var throwTilt = e.throwAnimTimer > 0 ? facing * 0.16 : 0;
      ctx.save();
      ctx.translate(0, hop);
      ctx.rotate(throwTilt);
      ctx.scale(facing, 1);
      var chkSp = getCachedOffscreen(naigeSpriteCache, 'chick_' + Math.round(r), Math.ceil(r * 1.65), function (gctx) {
        renderBasketballChickToCtx(gctx, r);
      });
      if (chkSp && chkSp.canvas) {
        ctx.drawImage(chkSp.canvas, -chkSp.half, -chkSp.half, chkSp.half * 2, chkSp.half * 2);
      }
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      var cRatio = Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.maxHp || 1)));
      var cbw = r * 1.75;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(-cbw * 0.5, -r * 1.45, cbw, 4.5);
      ctx.fillStyle = '#FB923C';
      ctx.fillRect(-cbw * 0.5, -r * 1.45, cbw * cRatio, 4.5);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    var frenzyScale = (e.frenzyTimer || 0) > 0 ? 1.12 : 1.0;
    if (frenzyScale > 1) ctx.scale(frenzyScale, frenzyScale);

    drawGroundShadow(ctx, 0, r * 0.72, r * 0.9, r * 0.42, 0.28);

    // 轻量化弹跳形变（直接叠合离屏缓存贴图，零每帧渐变分配 & 零模糊阴影特效）
    var bobY = -Math.abs(Math.sin(phase)) * (e.isLaughFrogling ? 4.5 : 2.6);
    var sqX = 1 + Math.sin(phase) * 0.08;
    var sqY = 1 - Math.sin(phase) * 0.08;
    ctx.translate(0, bobY);
    ctx.scale(facing * sqX, sqY);

    var cached = getMinionSprite(type, r, slowed);
    if (cached && cached.canvas) {
      var h = cached.half;
      ctx.drawImage(cached.canvas, -h, -h, h * 2, h * 2);
    } else {
      ctx.fillStyle = slowed ? '#7DD3FC' : '#FFE45E';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.75, flash * 5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
    if ((e.frenzyTimer || 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      drawFrenzyOverlay(ctx, e, time);
      ctx.restore();
    }
  }

  // 奶龙/奶猴专用薄荷绿眼圈大黑瞳（严格还原图 1/图 2 哑光粘土质感）
  function drawMintClayEye(ctx, x, y, r, rxScale) {
    var sx = rxScale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, 1);

    // 外层柔和淡薄荷绿凸起眼眶
    var rimG = ctx.createRadialGradient(-r * 0.22, -r * 0.28, r * 0.12, 0, 0, r * 1.28);
    rimG.addColorStop(0, '#D4E8BE');
    rimG.addColorStop(0.65, '#A9C88E');
    rimG.addColorStop(1, '#7D9E66');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.26, 0, TWO_PI);
    ctx.fill();

    // 亮黑圆瞳
    ctx.fillStyle = '#141514';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.80, 0, TWO_PI);
    ctx.fill();

    // 细腻小高光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.26, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     5. 十二生肖奶黄 Boss 专属绘制（无生硬黑边，严格还原粘土十二生肖图）
     ======================================================================== */
  function drawZodiacShape(ctx, id, r, time, facing) {
    var bob = Math.sin(time * 5.2) * (r * 0.06);
    var bodyFill = clayGrad(ctx, 0, -r * 0.1, r * 1.15);

    ctx.save();
    ctx.translate(0, bob);
    if (facing < 0) ctx.scale(-1, 1);

    switch (id) {
      case 'cow': {
        // 奶牛：圆润直立奶黄身 + 醒目弯曲米白牛角 + 宽展牛耳 + 淡奶白鼻吻 + 胸前曲起小手
        ctx.fillStyle = bodyFill;
        // 双脚
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, r * 0.82, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.32, r * 0.82, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.fill();
        // 左右宽展牛耳
        ctx.beginPath();
        ctx.ellipse(-r * 0.72, -r * 0.56, r * 0.32, r * 0.14, -0.22, 0, TWO_PI);
        ctx.ellipse(r * 0.72, -r * 0.56, r * 0.32, r * 0.14, 0.22, 0, TWO_PI);
        ctx.fill();
        // 醒目大弯角（米白到灰褐渐变，一眼认出奶牛）
        var hornG = ctx.createLinearGradient(0, -r * 1.28, 0, -r * 0.62);
        hornG.addColorStop(0, '#FFFDF5');
        hornG.addColorStop(0.55, '#DDD5C5');
        hornG.addColorStop(1, '#8F8575');
        ctx.fillStyle = hornG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.64);
        ctx.quadraticCurveTo(-r * 0.74, -r * 1.06, -r * 0.38, -r * 1.28);
        ctx.quadraticCurveTo(-r * 0.34, -r * 0.96, -r * 0.22, -r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.5, -r * 0.64);
        ctx.quadraticCurveTo(r * 0.74, -r * 1.06, r * 0.38, -r * 1.28);
        ctx.quadraticCurveTo(r * 0.34, -r * 0.96, r * 0.22, -r * 0.7);
        ctx.closePath();
        ctx.fill();
        // 圆滚梨形主身
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.64, -r * 0.88, r * 0.9, -r * 0.04, r * 0.8, r * 0.54);
        ctx.bezierCurveTo(r * 0.68, r * 0.9, -r * 0.68, r * 0.9, -r * 0.8, r * 0.54);
        ctx.bezierCurveTo(-r * 0.9, -r * 0.04, -r * 0.64, -r * 0.88, 0, -r * 0.88);
        ctx.fill();
        // 柔和奶油口鼻区与淡鼻孔
        ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.26, r * 0.34, r * 0.2, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(122, 82, 38, 0.55)';
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.31, r * 0.04, 0, TWO_PI);
        ctx.arc(r * 0.12, -r * 0.31, r * 0.04, 0, TWO_PI);
        ctx.fill();
        // 左侧曲起小手臂 & 右侧垂臂
        drawRoundedCapsule(ctx, -r * 0.64, r * 0.04, -r * 0.22, -r * 0.06, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.64, r * 0.02, r * 0.82, r * 0.34, r * 0.14, bodyFill);
        drawClayGloss(ctx, -r * 0.24, -r * 0.54, r * 0.24, r * 0.12, -0.35, 0.32);
        drawNaiEye(ctx, -r * 0.28, -r * 0.5, r * 0.12);
        drawNaiEye(ctx, r * 0.28, -r * 0.5, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.2, r * 0.3, r * 0.09, 2);
        break;
      }

      case 'snake': {
        // 奶蛇：双圈清晰盘身 + 优雅 S 形高耸蛇颈 + 标志焦糖焦尾尖 + 圆扁萌头
        var sway = Math.sin(time * 6) * r * 0.08;
        // 焦糖色翘尾尖（参考图最标志特征）
        var tailG = ctx.createLinearGradient(r * 0.42, r * 0.64, r * 0.94, -r * 0.02);
        tailG.addColorStop(0, '#F3B732');
        tailG.addColorStop(0.5, '#99582A');
        tailG.addColorStop(1, '#3B1B0A');
        ctx.fillStyle = tailG;
        ctx.beginPath();
        ctx.moveTo(r * 0.46, r * 0.64);
        ctx.quadraticCurveTo(r * 0.84, r * 0.52, r * 0.92, -r * 0.04);
        ctx.quadraticCurveTo(r * 0.68, r * 0.34, r * 0.34, r * 0.48);
        ctx.closePath();
        ctx.fill();
        // 底部宽大双层盘卷圆圈（带立体暗缝）
        ctx.strokeStyle = '#CE8A1D';
        ctx.lineWidth = r * 0.33;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.6, r * 0.66, r * 0.26, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#FFD95A';
        ctx.lineWidth = r * 0.24;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.56, r * 0.64, r * 0.22, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#FFF3B0';
        ctx.lineWidth = r * 0.09;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.52, r * 0.62, r * 0.19, 0, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        // S 形高耸蛇颈（明显弯曲弧度）
        ctx.strokeStyle = '#DC9B24';
        ctx.lineWidth = r * 0.3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.22, r * 0.48);
        ctx.bezierCurveTo(-r * 0.52, r * 0.08, r * 0.46 + sway, -r * 0.24, sway * 0.5, -r * 0.72);
        ctx.stroke();
        ctx.strokeStyle = '#FFDF6B';
        ctx.lineWidth = r * 0.22;
        ctx.beginPath();
        ctx.moveTo(-r * 0.22, r * 0.46);
        ctx.bezierCurveTo(-r * 0.5, r * 0.08, r * 0.44 + sway, -r * 0.24, sway * 0.5, -r * 0.72);
        ctx.stroke();
        ctx.strokeStyle = '#FFF5B8';
        ctx.lineWidth = r * 0.09;
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, r * 0.4);
        ctx.bezierCurveTo(-r * 0.5, r * 0.08, r * 0.38 + sway, -r * 0.24, sway * 0.5 - r * 0.04, -r * 0.72);
        ctx.stroke();
        // 圆萌蛇头 + 偶尔吐出极细小粉信子
        var hx = sway * 0.5;
        var hy = -r * 0.84;
        if (Math.sin(time * 4.5) > 0.55) {
          ctx.strokeStyle = '#F87171';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(hx, hy + r * 0.16);
          ctx.lineTo(hx, hy + r * 0.38);
          ctx.moveTo(hx, hy + r * 0.38);
          ctx.lineTo(hx - r * 0.07, hy + r * 0.46);
          ctx.moveTo(hx, hy + r * 0.38);
          ctx.lineTo(hx + r * 0.07, hy + r * 0.46);
          ctx.stroke();
        }
        ctx.fillStyle = clayGrad(ctx, hx, hy, r * 0.48);
        ctx.beginPath();
        ctx.ellipse(hx, hy, r * 0.42, r * 0.32, 0, 0, TWO_PI);
        ctx.fill();
        drawNaiEye(ctx, hx - r * 0.24, hy - r * 0.04, r * 0.115);
        drawNaiEye(ctx, hx + r * 0.24, hy - r * 0.04, r * 0.115);
        drawGentleSmile(ctx, hx, hy + r * 0.12, r * 0.28, r * 0.08, 1.7);
        break;
      }

      case 'tiger': {
        // 奶虎：高举双爪单脚微踢 + 醒目深褐“王”字 + 颊纹/腰纹/腿纹
        var wave = Math.sin(time * 7) * 0.12;
        ctx.fillStyle = bodyFill;
        drawRoundedCapsule(ctx, -r * 0.54, -r * 0.08, -r * 0.94, -r * 0.48 + wave * r, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.54, -r * 0.08, r * 0.96, -r * 0.4 - wave * r, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.78, r * 0.34, r * 0.18, bodyFill);
        drawRoundedCapsule(ctx, r * 0.12, r * 0.52, r * 0.12, r * 0.88, r * 0.19, bodyFill);
        // 圆耳 + 棕耳背
        ctx.fillStyle = '#523414';
        ctx.beginPath();
        ctx.arc(-r * 0.46, -r * 0.78, r * 0.17, 0, TWO_PI);
        ctx.arc(r * 0.46, -r * 0.78, r * 0.17, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.44, -r * 0.75, r * 0.12, 0, TWO_PI);
        ctx.arc(r * 0.44, -r * 0.75, r * 0.12, 0, TWO_PI);
        ctx.fill();
        // 胖身体
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.66, r * 0.78, 0, 0, TWO_PI);
        ctx.fill();
        // 粗深褐色“王”字与多处虎纹
        ctx.strokeStyle = '#432A0F';
        ctx.lineWidth = Math.max(2.3, r * 0.072);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.19, -r * 0.7); ctx.lineTo(r * 0.19, -r * 0.7);
        ctx.moveTo(-r * 0.15, -r * 0.59); ctx.lineTo(r * 0.15, -r * 0.59);
        ctx.moveTo(-r * 0.2, -r * 0.48); ctx.lineTo(r * 0.2, -r * 0.48);
        ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, -r * 0.48);
        // 脸颊与身侧虎纹
        ctx.moveTo(-r * 0.6, -r * 0.36); ctx.lineTo(-r * 0.42, -r * 0.32);
        ctx.moveTo(-r * 0.62, -r * 0.22); ctx.lineTo(-r * 0.44, -r * 0.2);
        ctx.moveTo(r * 0.6, -r * 0.36); ctx.lineTo(r * 0.42, -r * 0.32);
        ctx.moveTo(r * 0.62, -r * 0.22); ctx.lineTo(r * 0.44, -r * 0.2);
        ctx.moveTo(-r * 0.58, r * 0.14); ctx.lineTo(-r * 0.36, r * 0.18);
        ctx.moveTo(r * 0.58, r * 0.14); ctx.lineTo(r * 0.36, r * 0.18);
        ctx.moveTo(-r * 0.04, r * 0.72); ctx.lineTo(r * 0.26, r * 0.72);
        ctx.stroke();
        drawNaiEye(ctx, -r * 0.25, -r * 0.34, r * 0.115);
        drawNaiEye(ctx, r * 0.25, -r * 0.34, r * 0.115);
        drawGentleSmile(ctx, 0, -r * 0.16, r * 0.28, r * 0.1, 1.9);
        break;
      }

      case 'rabbit': {
        // 奶兔：两只超高长竖耳（柔和淡粉耳窝）+ 双手捂颊 + 圆毛球尾
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.58, r * 0.56, r * 0.18, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 两只明显修长的兔耳
        ctx.save();
        ctx.translate(-r * 0.25, -r * 0.84);
        ctx.rotate(-0.22);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.19, r * 0.56, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 174, 144, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.09, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(r * 0.22, -r * 0.86);
        ctx.rotate(0.14);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.19, r * 0.56, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 174, 144, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.32, r * 0.09, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.62, r * 0.76, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.08, -r * 0.48, -r * 0.44, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.56, r * 0.08, r * 0.46, -r * 0.44, r * 0.15, bodyFill);
        drawNaiEye(ctx, -r * 0.18, -r * 0.24, r * 0.11);
        drawNaiEye(ctx, r * 0.26, -r * 0.24, r * 0.11);
        drawGentleSmile(ctx, r * 0.04, -r * 0.06, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'monkey': {
        // 奶猴：圆耳、一只手挠头、长卷尾拖地
        ctx.strokeStyle = '#E8A829';
        ctx.lineWidth = r * 0.16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, r * 0.68);
        ctx.bezierCurveTo(-r * 1.18, r * 0.78, -r * 1.14, r * 1.0, -r * 0.72, r * 0.94);
        ctx.stroke();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.54, -r * 0.56, r * 0.19, 0, TWO_PI);
        ctx.arc(r * 0.54, -r * 0.56, r * 0.19, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.38, r * 0.88, r * 0.17, bodyFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.52, r * 0.38, r * 0.88, r * 0.17, bodyFill);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.16, r * 0.66, r * 0.64, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -r * 0.52, r * 0.45, 0, TWO_PI);
        ctx.fill();
        // 抬手挠头标志姿态
        drawRoundedCapsule(ctx, r * 0.52, -r * 0.18, r * 0.88, -r * 0.6, r * 0.14, bodyFill);
        drawRoundedCapsule(ctx, r * 0.88, -r * 0.6, r * 0.22, -r * 0.92, r * 0.13, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.56, -r * 0.1, -r * 0.78, r * 0.4, r * 0.14, bodyFill);
        drawNaiEye(ctx, -r * 0.2, -r * 0.58, r * 0.11);
        drawNaiEye(ctx, r * 0.2, -r * 0.58, r * 0.11);
        drawGentleSmile(ctx, 0, -r * 0.38, r * 0.32, r * 0.08, 1.8);
        break;
      }

      case 'dog': {
        // 奶狗：一对醒目大垂耳（略深阴影立体感）、胖坐姿、摇晃小卷尾
        var wag = Math.sin(time * 12) * r * 0.08;
        ctx.strokeStyle = '#E8A829';
        ctx.lineWidth = r * 0.17;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.58, r * 0.55);
        ctx.quadraticCurveTo(r * 0.98, r * 0.42 + wag, r * 0.84, r * 0.16 + wag);
        ctx.stroke();

        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.82);
        ctx.bezierCurveTo(r * 0.55, -r * 0.82, r * 0.74, -r * 0.1, r * 0.68, r * 0.56);
        ctx.bezierCurveTo(r * 0.56, r * 0.92, -r * 0.62, r * 0.92, -r * 0.72, r * 0.56);
        ctx.bezierCurveTo(-r * 0.72, -r * 0.1, -r * 0.55, -r * 0.82, 0, -r * 0.82);
        ctx.fill();
        // 垂耳稍深一点的暖黄阴影，清晰突出狗耳轮廓
        ctx.fillStyle = clayGrad(ctx, -r * 0.54, -r * 0.42, r * 0.42, {
          hi: '#FFE588', mid: '#F0BC42', warm: '#D18F1C', deep: '#A3660E'
        });
        ctx.beginPath();
        ctx.ellipse(-r * 0.56, -r * 0.42, r * 0.2, r * 0.38, 0.36, 0, TWO_PI);
        ctx.ellipse(r * 0.56, -r * 0.42, r * 0.2, r * 0.38, -0.36, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.42, r * 0.18, -r * 0.18, r * 0.66, r * 0.17, bodyFill);
        drawRoundedCapsule(ctx, r * 0.32, r * 0.18, r * 0.14, r * 0.66, r * 0.17, bodyFill);
        drawNaiEye(ctx, -r * 0.24, -r * 0.48, r * 0.12);
        drawNaiEye(ctx, r * 0.22, -r * 0.46, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.28, r * 0.32, r * 0.09, 1.9);
        break;
      }

      case 'rooster': {
        // 奶鸡：大红波浪鸡冠 + 盛开五羽扇形尾羽 + 圆滚鸡肚 + 小巧橙黄尖喙
        ctx.fillStyle = clayGrad(ctx, -r * 0.72, -r * 0.1, r * 0.82);
        for (var fi = 0; fi < 5; fi++) {
          ctx.save();
          ctx.translate(-r * 0.42, r * 0.06);
          ctx.rotate(-0.92 + fi * 0.36);
          ctx.beginPath();
          ctx.ellipse(-r * 0.4, 0, r * 0.46, r * 0.17, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
        // 大红三瓣鸡冠
        ctx.fillStyle = redClayGrad(ctx, r * 0.05, -r * 0.96, r * 0.44);
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.88, r * 0.16, 0, TWO_PI);
        ctx.arc(r * 0.02, -r * 1.0, r * 0.2, 0, TWO_PI);
        ctx.arc(r * 0.22, -r * 0.9, r * 0.16, 0, TWO_PI);
        ctx.fill();
        // 双脚
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.18, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.26, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 圆滚鸡身 + 头
        ctx.beginPath();
        ctx.ellipse(r * 0.05, r * 0.2, r * 0.72, r * 0.62, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.12, -r * 0.46, r * 0.42, 0, TWO_PI);
        ctx.fill();
        // 翅膀
        ctx.fillStyle = clayGrad(ctx, -r * 0.1, r * 0.12, r * 0.44);
        ctx.beginPath();
        ctx.ellipse(-r * 0.12, r * 0.22, r * 0.36, r * 0.25, 0.3, 0, TWO_PI);
        ctx.fill();
        // 微微翘起的小喙
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(r * 0.48, -r * 0.44);
        ctx.lineTo(r * 0.66, -r * 0.38);
        ctx.lineTo(r * 0.46, -r * 0.3);
        ctx.closePath();
        ctx.fill();
        drawNaiEye(ctx, r * 0.04, -r * 0.54, r * 0.11);
        drawNaiEye(ctx, r * 0.38, -r * 0.54, r * 0.1);
        drawGentleSmile(ctx, r * 0.26, -r * 0.34, r * 0.22, r * 0.06, 1.8);
        break;
      }

      case 'sheep': {
        // 奶羊：温顺卧姿四足圆身 + 小尖角 + 灰棕四蹄
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(r * 0.14, r * 0.18, r * 0.8, r * 0.52, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.38, r * 0.38, -r * 0.88, r * 0.68, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.02, r * 0.46, -r * 0.2, r * 0.84, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.56, r * 0.38, r * 0.82, r * 0.62, r * 0.15, bodyFill);
        ctx.fillStyle = '#6E634E';
        ctx.beginPath();
        ctx.ellipse(-r * 0.92, r * 0.7, r * 0.16, r * 0.12, -0.3, 0, TWO_PI);
        ctx.ellipse(-r * 0.22, r * 0.87, r * 0.16, r * 0.12, 0.1, 0, TWO_PI);
        ctx.ellipse(r * 0.85, r * 0.64, r * 0.14, r * 0.11, 0.25, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.45, r * 0.42, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.82, -r * 0.5, r * 0.24, r * 0.11, 0.25, 0, TWO_PI);
        ctx.ellipse(r * 0.18, -r * 0.5, r * 0.24, r * 0.11, -0.25, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.48, -r * 0.68, -r * 0.58, -r * 0.96, r * 0.09, '#E6D6A8');
        drawRoundedCapsule(ctx, -r * 0.16, -r * 0.68, -r * 0.06, -r * 0.96, r * 0.09, '#E6D6A8');
        drawNaiEye(ctx, -r * 0.5, -r * 0.36, r * 0.11);
        drawNaiEye(ctx, -r * 0.14, -r * 0.36, r * 0.11);
        drawGentleSmile(ctx, -r * 0.32, -r * 0.16, r * 0.28, r * 0.09, 1.8);
        break;
      }

      case 'rat': {
        // 奶鼠：超大标志性圆鼠耳（粉耳窝）+ 梨形胖身 + 细长翘鼠尾
        ctx.strokeStyle = '#C99B62';
        ctx.lineWidth = Math.max(2.2, r * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.64);
        ctx.quadraticCurveTo(r * 1.18, r * 0.8, r * 1.24, r * 0.4);
        ctx.stroke();

        var earPos = [[-r * 0.62, -r * 0.68], [r * 0.62, -r * 0.68]];
        for (var ei = 0; ei < 2; ei++) {
          ctx.fillStyle = clayGrad(ctx, earPos[ei][0], earPos[ei][1], r * 0.42);
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1], r * 0.39, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(236, 166, 134, 0.56)';
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1] + r * 0.03, r * 0.23, 0, TWO_PI);
          ctx.fill();
        }
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.28, r * 0.82, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.78);
        ctx.bezierCurveTo(r * 0.54, -r * 0.74, r * 0.82, 0, r * 0.72, r * 0.55);
        ctx.bezierCurveTo(r * 0.58, r * 0.88, -r * 0.58, r * 0.88, -r * 0.72, r * 0.55);
        ctx.bezierCurveTo(-r * 0.82, 0, -r * 0.54, -r * 0.74, 0, -r * 0.78);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.58, 0, -r * 0.9, -r * 0.3, r * 0.14, bodyFill);
        drawRoundedCapsule(ctx, r * 0.58, r * 0.12, r * 0.84, r * 0.36, r * 0.12, bodyFill);
        drawNaiEye(ctx, -r * 0.22, -r * 0.36, r * 0.12);
        drawNaiEye(ctx, r * 0.24, -r * 0.36, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.18, r * 0.3, r * 0.09, 1.8);
        break;
      }

      case 'pig': {
        // 奶猪：憨态侧躺胖身 + 折耳 + 醒目凸起双孔猪鼻
        var pigFill = clayGrad(ctx, 0, 0, r * 1.15, {
          hi: '#FFF5C4', mid: '#FFDA6B', warm: '#F2AE30', deep: '#CC7D18'
        });
        ctx.fillStyle = pigFill;
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.24, r * 0.86, r * 0.58, -0.08, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.32, r * 0.48, r * 0.74, r * 0.68, r * 0.2, pigFill);
        ctx.beginPath();
        ctx.arc(-r * 0.32, -r * 0.22, r * 0.52, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.78, -r * 0.36, r * 0.17, r * 0.26, 0.55, 0, TWO_PI);
        ctx.ellipse(-r * 0.04, -r * 0.68, r * 0.26, r * 0.15, 0.3, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.66, r * 0.44, -r * 0.56, r * 0.06, r * 0.16, pigFill);
        // 立体凸起猪鼻与清晰双鼻孔
        ctx.fillStyle = clayGrad(ctx, -r * 0.26, -r * 0.14, r * 0.26, {
          hi: '#FFE5B4', mid: '#F4B956', warm: '#DA952E', deep: '#B06E18'
        });
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, -r * 0.14, r * 0.22, r * 0.16, -0.18, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#4A2C0E';
        ctx.beginPath();
        ctx.ellipse(-r * 0.33, -r * 0.13, r * 0.045, r * 0.06, -0.2, 0, TWO_PI);
        ctx.ellipse(-r * 0.19, -r * 0.15, r * 0.045, r * 0.06, -0.2, 0, TWO_PI);
        ctx.fill();
        drawNaiEye(ctx, -r * 0.54, -r * 0.28, r * 0.1);
        drawNaiEye(ctx, -r * 0.14, -r * 0.42, r * 0.1);
        drawGentleSmile(ctx, -r * 0.2, r * 0.07, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'horse': {
        // 奶马：丝滑圆筒长颈无缝衔接圆头 + 四腿奔腾姿势 + 飘逸奶黄马尾
        var gallop = Math.sin(time * 9) * r * 0.12;
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, 0);
        ctx.quadraticCurveTo(-r * 1.1, r * 0.24, -r * 0.98, r * 0.68);
        ctx.quadraticCurveTo(-r * 0.74, r * 0.56, -r * 0.62, r * 0.16);
        ctx.closePath();
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.28, -r * 0.66 - gallop * 0.4, r * 0.88, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.26, r * 0.28, -r * 0.18 + gallop * 0.3, r * 0.84, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.28, r * 0.36 - gallop * 0.3, r * 0.88, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.48, r * 0.18, r * 0.88, r * 0.44 + gallop * 0.35, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.88, r * 0.44 + gallop * 0.35, r * 0.74, r * 0.78, r * 0.14, bodyFill);
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.14, r * 0.76, r * 0.39, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.34, r * 0.08, r * 0.52, -r * 0.8, r * 0.32, bodyFill);
        drawClayGloss(ctx, r * 0.42, -r * 0.86, r * 0.18, r * 0.1, -0.3, 0.35);
        drawNaiEye(ctx, r * 0.38, -r * 0.78, r * 0.1);
        drawNaiEye(ctx, r * 0.7, -r * 0.78, r * 0.1);
        drawGentleSmile(ctx, r * 0.54, -r * 0.6, r * 0.26, r * 0.07, 1.8);
        break;
      }

      case 'dragon':
      default: {
        // 奶龙：双足肥龙身 + 分叉鹿角龙角 + 明显背部锯齿龙脊 + 粗壮翘尾
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, r * 0.42);
        ctx.quadraticCurveTo(-r * 1.06, r * 0.36, -r * 1.1, -r * 0.26);
        ctx.quadraticCurveTo(-r * 0.82, -r * 0.2, -r * 0.68, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 更明显的背部锯齿龙脊
        ctx.fillStyle = '#E8A420';
        for (var si = 0; si < 5; si++) {
          var sx = -r * 0.52 - si * r * 0.04;
          var sy = -r * 0.34 + si * r * 0.17;
          ctx.beginPath();
          ctx.moveTo(sx, sy - r * 0.11);
          ctx.lineTo(sx - r * 0.23, sy);
          ctx.lineTo(sx, sy + r * 0.11);
          ctx.closePath();
          ctx.fill();
        }
        // 分叉龙角
        drawRoundedCapsule(ctx, -r * 0.24, -r * 0.78, -r * 0.38, -r * 1.12, r * 0.085, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.32, -r * 0.96, -r * 0.48, -r * 1.02, r * 0.06, bodyFill);
        drawRoundedCapsule(ctx, r * 0.22, -r * 0.78, r * 0.38, -r * 1.12, r * 0.085, bodyFill);
        drawRoundedCapsule(ctx, r * 0.3, -r * 0.96, r * 0.46, -r * 1.02, r * 0.06, bodyFill);
        // 粗短双腿
        ctx.fillStyle = bodyFill;
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.42, r * 0.88, r * 0.22, bodyFill);
        drawRoundedCapsule(ctx, r * 0.24, r * 0.52, r * 0.36, r * 0.88, r * 0.22, bodyFill);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.68, r * 0.66, 0.12, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.08, -r * 0.52, r * 0.48, r * 0.4, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.38, -r * 0.05, r * 0.78, -r * 0.12, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.12, 0, r * 0.26, -r * 0.06, r * 0.14, bodyFill);
        drawClayGloss(ctx, -r * 0.06, -r * 0.66, r * 0.22, r * 0.11, -0.25, 0.32);
        drawNaiEye(ctx, -r * 0.12, -r * 0.54, r * 0.11);
        drawNaiEye(ctx, r * 0.3, -r * 0.54, r * 0.11);
        drawGentleSmile(ctx, r * 0.1, -r * 0.34, r * 0.32, r * 0.09, 1.9);
        break;
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     6. 5 位奶家族谱和平彩蛋 Boss（严格还原参考图：豆奶 / 奶蛋 / 奶茶 / 西格玛奶 / 奶屎）
     ======================================================================== */
  function drawEasterShape(ctx, id, r, time, facing) {
    var bob = Math.sin(time * 6.5) * (r * 0.07);

    ctx.save();
    ctx.translate(0, bob);

    // 脚下梦幻金色和平彩蛋光环
    ctx.save();
    var auraPulse = 1 + Math.sin(time * 4) * 0.08;
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.82, r * 1.15 * auraPulse, r * 0.46 * auraPulse, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    if (facing < 0) ctx.scale(-1, 1);

    switch (id) {
      case 'dounai': {
        // 豆奶（严格参考《奶家族谱》重做）：
        // 标志性深褐/黑色中分头发（包裹头顶与双颊两侧）+ 圆润奶白浅米色小人脸 + 呆萌黑豆眼 + 短手短脚小身板
        var skinFill = clayGrad(ctx, 0, r * 0.12, r * 0.92, {
          hi: '#FFFDF6', mid: '#F7E7C6', warm: '#DFC191', deep: '#B89262'
        });
        var faceFill = clayGrad(ctx, 0, -r * 0.42, r * 0.48, {
          hi: '#FFFDF8', mid: '#FAF0D7', warm: '#E5CFA6', deep: '#C5A477'
        });
        var hairGrad = ctx.createRadialGradient(-r * 0.16, -r * 0.78, r * 0.08, 0, -r * 0.46, r * 0.66);
        hairGrad.addColorStop(0, '#46382E');
        hairGrad.addColorStop(0.45, '#292019');
        hairGrad.addColorStop(1, '#14100D');

        // 1) 短腿与深褐小鞋脚（站在最底层）
        drawRoundedCapsule(ctx, -r * 0.19, r * 0.56, -r * 0.21, r * 0.82, r * 0.12, skinFill);
        drawRoundedCapsule(ctx, r * 0.19, r * 0.56, r * 0.21, r * 0.82, r * 0.12, skinFill);
        ctx.fillStyle = '#382B20';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, r * 0.86, r * 0.13, r * 0.075, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.22, r * 0.86, r * 0.13, r * 0.075, 0, 0, TWO_PI);
        ctx.fill();

        // 2) 短短外撇的小手臂
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.06, -r * 0.56, r * 0.36, r * 0.105, skinFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.06, r * 0.56, r * 0.36, r * 0.105, skinFill);

        // 3) 可爱短胖梨形小身板 + 奶白圆肚皮
        ctx.fillStyle = skinFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.08);
        ctx.bezierCurveTo(r * 0.34, -r * 0.06, r * 0.5, r * 0.26, r * 0.44, r * 0.56);
        ctx.bezierCurveTo(r * 0.36, r * 0.72, -r * 0.36, r * 0.72, -r * 0.44, r * 0.56);
        ctx.bezierCurveTo(-r * 0.5, r * 0.26, -r * 0.34, -r * 0.06, 0, -r * 0.08);
        ctx.fill();

        ctx.fillStyle = bellyGrad(ctx, 0, r * 0.36, r * 0.34);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.36, r * 0.29, r * 0.27, 0, 0, TWO_PI);
        ctx.fill();

        // 4) 深褐/黑色饱满后脑与双侧包裹发壳（绝不是普通黄球）
        ctx.fillStyle = hairGrad;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.98);
        ctx.bezierCurveTo(r * 0.58, -r * 0.98, r * 0.62, -r * 0.36, r * 0.48, -r * 0.08);
        ctx.quadraticCurveTo(r * 0.34, -r * 0.04, r * 0.22, -r * 0.1);
        ctx.lineTo(-r * 0.22, -r * 0.1);
        ctx.quadraticCurveTo(-r * 0.34, -r * 0.04, -r * 0.48, -r * 0.08);
        ctx.bezierCurveTo(-r * 0.62, -r * 0.36, -r * 0.58, -r * 0.98, 0, -r * 0.98);
        ctx.closePath();
        ctx.fill();

        // 5) 圆润奶白/浅米色小人脸（嵌在深色中分黑发中）
        ctx.fillStyle = faceFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.39, r * 0.39, r * 0.35, 0, 0, TWO_PI);
        ctx.fill();

        // 6) 标志性中分刘海（左右对称从头顶正中分开，顺着脸颊两侧弧形包覆）
        ctx.fillStyle = hairGrad;
        // 左片中分刘海
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.quadraticCurveTo(-r * 0.08, -r * 0.62, -r * 0.36, -r * 0.44);
        ctx.quadraticCurveTo(-r * 0.46, -r * 0.26, -r * 0.38, -r * 0.12);
        ctx.quadraticCurveTo(-r * 0.58, -r * 0.28, -r * 0.52, -r * 0.64);
        ctx.quadraticCurveTo(-r * 0.44, -r * 0.94, 0, -r * 0.94);
        ctx.closePath();
        ctx.fill();
        // 右片中分刘海
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.quadraticCurveTo(r * 0.08, -r * 0.62, r * 0.36, -r * 0.44);
        ctx.quadraticCurveTo(r * 0.46, -r * 0.26, r * 0.38, -r * 0.12);
        ctx.quadraticCurveTo(r * 0.58, -r * 0.28, r * 0.52, -r * 0.64);
        ctx.quadraticCurveTo(r * 0.44, -r * 0.94, 0, -r * 0.94);
        ctx.closePath();
        ctx.fill();

        // 头发柔和丝滑高光弧
        ctx.strokeStyle = 'rgba(255, 245, 225, 0.22)';
        ctx.lineWidth = Math.max(1.5, r * 0.06);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.64, r * 0.22, Math.PI * 1.15, Math.PI * 1.55);
        ctx.stroke();

        // 7) 呆萌黑眼豆豆 + 小弯眉 + 淡粉腮红 + 乖巧微笑
        ctx.strokeStyle = '#3B2B1E';
        ctx.lineWidth = Math.max(1.4, r * 0.05);
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.5);
        ctx.quadraticCurveTo(-r * 0.16, -r * 0.55, -r * 0.08, -r * 0.51);
        ctx.moveTo(r * 0.08, -r * 0.51);
        ctx.quadraticCurveTo(r * 0.16, -r * 0.55, r * 0.24, -r * 0.5);
        ctx.stroke();

        ctx.fillStyle = '#181412';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.4, r * 0.075, 0, TWO_PI);
        ctx.arc(r * 0.16, -r * 0.4, r * 0.075, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 0.42, r * 0.025, 0, TWO_PI);
        ctx.arc(r * 0.14, -r * 0.42, r * 0.025, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = 'rgba(244, 154, 134, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.25, -r * 0.3, r * 0.07, r * 0.045, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.25, -r * 0.3, r * 0.07, r * 0.045, 0, 0, TWO_PI);
        ctx.fill();

        drawGentleSmile(ctx, 0, -r * 0.24, r * 0.2, r * 0.07, 1.7);
        break;
      }

      case 'naidan': {
        // 奶蛋：极简圆滚滚平底奶油蛋体 + 高位宽距呆萌黑豆眼 + 柔和蛋壳高光
        var eggG = clayGrad(ctx, 0, r * 0.05, r * 1.1, {
          hi: '#FFFDE4', mid: '#F6E195', warm: '#DFBC5A', deep: '#B38C34'
        });
        ctx.fillStyle = eggG;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.6, -r * 0.88, r * 0.92, r * 0.1, r * 0.82, r * 0.66);
        ctx.bezierCurveTo(r * 0.72, r * 0.9, -r * 0.72, r * 0.9, -r * 0.82, r * 0.66);
        ctx.bezierCurveTo(-r * 0.92, r * 0.1, -r * 0.6, -r * 0.88, 0, -r * 0.88);
        ctx.fill();
        drawClayGloss(ctx, -r * 0.26, -r * 0.44, r * 0.26, r * 0.14, -0.45, 0.44);
        // 呆萌黑豆眼
        ctx.fillStyle = '#1C1B18';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.4, r * 0.088, 0, TWO_PI);
        ctx.arc(r * 0.24, -r * 0.4, r * 0.088, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.42, r * 0.028, 0, TWO_PI);
        ctx.arc(r * 0.22, -r * 0.42, r * 0.028, 0, TWO_PI);
        ctx.fill();
        drawGentleSmile(ctx, 0, -r * 0.24, r * 0.16, r * 0.05, 1.6);
        break;
      }

      case 'naicha': {
        // 奶茶：马克杯身 + 醒目右侧大 C 形杯柄 + 顶部茶汤 + 斜插珍珠奶茶吸管 + 笑眯眯眼与捧杯灰爪
        var cupG = clayGrad(ctx, 0, 0, r * 1.08, {
          hi: '#FFF7D6', mid: '#F2D68E', warm: '#D6AE5E', deep: '#A77D36'
        });
        // 小短脚
        ctx.fillStyle = '#5B5040';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.fill();

        // 醒目右侧厚实 C 形杯柄（外深内暖立体感）
        ctx.strokeStyle = '#BA8F42';
        ctx.lineWidth = r * 0.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.66, -r * 0.04, r * 0.36, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = '#F2D48A';
        ctx.lineWidth = r * 0.15;
        ctx.beginPath();
        ctx.arc(r * 0.66, -r * 0.04, r * 0.36, -Math.PI * 0.46, Math.PI * 0.46);
        ctx.stroke();

        // 马克杯身
        ctx.fillStyle = cupG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.54);
        ctx.lineTo(r * 0.68, -r * 0.54);
        ctx.quadraticCurveTo(r * 0.72, r * 0.74, r * 0.42, r * 0.78);
        ctx.lineTo(-r * 0.42, r * 0.78);
        ctx.quadraticCurveTo(-r * 0.72, r * 0.74, -r * 0.68, -r * 0.54);
        ctx.closePath();
        ctx.fill();

        // 杯口乳白杯沿与浓郁焦糖茶汤
        ctx.fillStyle = '#FAE7B8';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.54, r * 0.69, r * 0.21, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#4B311B';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.54, r * 0.56, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();

        // 标志性斜插奶茶粗吸管（露在杯口外，一眼识别是奶茶！）
        ctx.save();
        ctx.translate(r * 0.18, -r * 0.56);
        ctx.rotate(0.28);
        var strawG = ctx.createLinearGradient(-r * 0.09, 0, r * 0.09, 0);
        strawG.addColorStop(0, '#FFF8E8');
        strawG.addColorStop(0.5, '#E2B466');
        strawG.addColorStop(1, '#7D5422');
        ctx.fillStyle = strawG;
        ctx.fillRect(-r * 0.085, -r * 0.62, r * 0.17, r * 0.64);
        // 吸管斜纹与管口
        ctx.fillStyle = '#5A3A18';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.62, r * 0.085, r * 0.032, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // 开心弯弯笑眼与大笑小嘴
        ctx.strokeStyle = '#2B1F14';
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.14, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.26, -r * 0.14, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.fillStyle = '#381B18';
        ctx.beginPath();
        ctx.arc(0, r * 0.02, r * 0.18, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        // 胸前两只小灰爪
        ctx.fillStyle = '#5E5343';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.4, r * 0.18, r * 0.12, 0.2, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.4, r * 0.18, r * 0.12, -0.2, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'sigmanai': {
        // 西格玛奶：宽阔健硕猛男倒三角肩胸 + 方下巴高冷小头 + 粗壮肌肉臂
        var sigG = clayGrad(ctx, 0, 0, r * 1.18, {
          hi: '#FFF4C2', mid: '#E8C574', warm: '#C99A49', deep: '#916524'
        });
        drawRoundedCapsule(ctx, -r * 0.74, -r * 0.08, -r * 0.9, r * 0.64, r * 0.26, sigG);
        drawRoundedCapsule(ctx, r * 0.74, -r * 0.08, r * 0.9, r * 0.64, r * 0.26, sigG);
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.78, -r * 0.18);
        ctx.quadraticCurveTo(0, -r * 0.44, r * 0.78, -r * 0.18);
        ctx.lineTo(r * 0.56, r * 0.8);
        ctx.lineTo(-r * 0.56, r * 0.8);
        ctx.closePath();
        ctx.fill();
        // 雕琢感胸肌线
        ctx.strokeStyle = 'rgba(104, 68, 18, 0.46)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, r * 0.22);
        ctx.quadraticCurveTo(-r * 0.18, r * 0.36, 0, r * 0.2);
        ctx.quadraticCurveTo(r * 0.18, r * 0.36, r * 0.44, r * 0.22);
        ctx.stroke();
        // 西格玛刚毅方下巴头
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.33, -r * 0.78);
        ctx.quadraticCurveTo(0, -r * 0.96, r * 0.33, -r * 0.78);
        ctx.lineTo(r * 0.36, -r * 0.36);
        ctx.lineTo(r * 0.2, -r * 0.2);
        ctx.lineTo(-r * 0.2, -r * 0.2);
        ctx.lineTo(-r * 0.36, -r * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#261B10';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.58); ctx.lineTo(-r * 0.06, -r * 0.54);
        ctx.moveTo(r * 0.24, -r * 0.58); ctx.lineTo(r * 0.06, -r * 0.54);
        ctx.moveTo(-r * 0.14, -r * 0.34); ctx.quadraticCurveTo(r * 0.06, -r * 0.32, r * 0.18, -r * 0.4);
        ctx.stroke();
        break;
      }

      case 'naishi':
      default: {
        // 奶屎：三层清晰饱满螺旋叠盘 + 层间焦糖暗缝 + 尖尖奶油漩涡顶 + 顶层呆萌宽距黑豆眼
        var pooPalette = {
          hi: '#FAF0B8', mid: '#DBC072', warm: '#B79245', deep: '#836224'
        };
        var tiers = [
          { y: r * 0.56, rx: r * 0.94, ry: r * 0.27 },
          { y: r * 0.2,  rx: r * 0.78, ry: r * 0.25 },
          { y: -r * 0.14, rx: r * 0.58, ry: r * 0.23 }
        ];
        for (var ti = 0; ti < tiers.length; ti++) {
          var t = tiers[ti];
          // 每一层底部柔和暗影槽，让螺旋层叠层次一目了然
          ctx.fillStyle = 'rgba(92, 66, 22, 0.45)';
          ctx.beginPath();
          ctx.ellipse(0, t.y + r * 0.06, t.rx * 0.96, t.ry * 0.9, 0, 0, TWO_PI);
          ctx.fill();

          ctx.fillStyle = clayGrad(ctx, 0, t.y - r * 0.04, t.rx * 1.1, pooPalette);
          ctx.beginPath();
          ctx.ellipse(0, t.y, t.rx, t.ry, 0, 0, TWO_PI);
          ctx.fill();

          // 每圈左上方一点奶油高光弧
          drawClayGloss(ctx, -t.rx * 0.34, t.y - t.ry * 0.32, t.rx * 0.26, t.ry * 0.24, -0.15, 0.28);
        }
        // 顶部柔和微弯漩涡尖峰
        ctx.fillStyle = clayGrad(ctx, 0, -r * 0.5, r * 0.52, pooPalette);
        ctx.beginPath();
        ctx.moveTo(-r * 0.38, -r * 0.2);
        ctx.bezierCurveTo(-r * 0.32, -r * 0.58, -r * 0.08, -r * 0.78, r * 0.06, -r * 0.92);
        ctx.bezierCurveTo(r * 0.14, -r * 0.72, r * 0.34, -r * 0.52, r * 0.38, -r * 0.2);
        ctx.closePath();
        ctx.fill();
        // 呆萌宽距黑豆眼（还原《奶家族谱》）
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.44, r * 0.068, 0, TWO_PI);
        ctx.arc(r * 0.14, -r * 0.44, r * 0.068, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.arc(-r * 0.155, -r * 0.455, r * 0.022, 0, TWO_PI);
        ctx.arc(r * 0.125, -r * 0.455, r * 0.022, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     7. 终极 Boss：双阶段 + 真结局彩蛋形态「大笑奶蛙」（层级骨骼动画：图1招架 / 图2前倾 / 图3后仰）
     ======================================================================== */
  function drawTrueFormLaughSkeleton(ctx, r, time, mp3Amp, flash, pose) {
    // 连续顺滑前仰后合曲线：bend < 0 为图2（前倾弯腰捂肚），bend > 0 为图3（后仰仰天捧腹）
    var bend = pose.bend;
    var fwd = Math.max(0, -bend);
    var back = Math.max(0, bend);

    var jiggle = Math.sin(time * 24) * (0.04 + mp3Amp * 0.045) * pose.laugh;
    var bodyFill = rageClayGrad(ctx, 0, -r * 0.06, r * 1.2);

    // 1) 骨盆锚点与外八稳扎蹬地双脚
    var splay = r * (0.38 + back * 0.10);
    var stompL = Math.max(0, Math.sin(time * 18)) * r * 0.07 * pose.laugh;
    var stompR = Math.max(0, Math.sin(time * 18 + Math.PI)) * r * 0.07 * pose.laugh;
    ctx.fillStyle = '#564E3D';
    ctx.beginPath();
    ctx.ellipse(-splay * 1.15, r * 0.94 - stompL, r * 0.25, r * 0.10, -0.18 - back * 0.12, 0, TWO_PI);
    ctx.ellipse(splay * 1.15, r * 0.94 - stompR, r * 0.25, r * 0.10, 0.18 + back * 0.12, 0, TWO_PI);
    ctx.fill();

    drawRoundedCapsule(ctx, -r * 0.30, r * 0.48, -splay, r * 0.90 - stompL, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.30, r * 0.48, splay, r * 0.90 - stompR, r * 0.18, bodyFill);

    // 2) 脊柱根部随前倾弯腰 / 后仰挺腹联动变换
    ctx.save();
    ctx.translate(0, r * (0.28 + fwd * 0.08));
    var spineTilt = fwd * 0.24 - back * 0.22;
    ctx.rotate(spineTilt);
    ctx.scale(1 + fwd * 0.08 + jiggle, 1 - fwd * 0.06 - jiggle * 0.5);
    ctx.translate(0, -r * (0.28 + fwd * 0.08));

    var torsoShiftX = -fwd * r * 0.08 + back * r * 0.10;
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(torsoShiftX, -r * 0.96);
    ctx.bezierCurveTo(torsoShiftX + r * 0.38, -r * 0.96, r * 0.50, -r * 0.56, r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(r * 1.00, -r * 0.04, r * 1.02, r * 0.58, r * 0.66, r * 0.80);
    ctx.bezierCurveTo(r * 0.32, r * 0.94, -r * 0.32, r * 0.94, -r * 0.66, r * 0.80);
    ctx.bezierCurveTo(-r * 1.02, r * 0.58, -r * 1.00, -r * 0.04, -r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(-r * 0.50, -r * 0.56, torsoShiftX - r * 0.38, -r * 0.96, torsoShiftX, -r * 0.96);
    ctx.closePath();
    ctx.fill();

    // 3) 奶白大肚皮
    var bellyOffY = r * (0.18 + fwd * 0.06 - back * 0.05);
    var bellyRx = r * (0.56 + back * 0.05);
    var bellyRy = r * (0.48 - fwd * 0.04);
    ctx.fillStyle = bellyGrad(ctx, r * 0.04, bellyOffY, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(r * 0.04, bellyOffY, bellyRx, bellyRy, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 头部关节联动
    var headTilt = fwd * 0.16 - back * 0.34;
    ctx.save();
    ctx.translate(torsoShiftX, -r * 0.62);
    ctx.rotate(headTilt);

    ctx.strokeStyle = '#3F140A';
    ctx.lineWidth = Math.max(2.8, r * 0.050);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.12);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.24, -r * 0.06, -r * 0.12);
    ctx.moveTo(r * 0.08, -r * 0.12);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.24, r * 0.34, -r * 0.12);
    ctx.stroke();

    var mouthOpen = lerp(0.08, 1.15 + mp3Amp * 0.35 + Math.abs(Math.sin(time * 22)) * 0.12, pose.laugh);
    var mouthW = r * 0.34;
    var mouthH = r * 0.28 * mouthOpen;
    var mY = r * 0.06;

    var mg = ctx.createRadialGradient(0, mY + mouthH * 0.1, mouthW * 0.1, 0, mY, mouthW * 1.2);
    mg.addColorStop(0, '#9E2A2B');
    mg.addColorStop(0.65, '#4A0F14');
    mg.addColorStop(1, '#1A0406');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-mouthW, mY - mouthH * 0.36);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.85, mouthW, mY - mouthH * 0.36);
    ctx.bezierCurveTo(mouthW * 1.02, mY + mouthH * 0.85, -mouthW * 1.02, mY + mouthH * 0.85, -mouthW, mY - mouthH * 0.36);
    ctx.closePath();
    ctx.fill();

    // 上排白牙
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.82, mY - mouthH * 0.33);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.65, mouthW * 0.82, mY - mouthH * 0.33);
    ctx.lineTo(mouthW * 0.72, mY - mouthH * 0.06);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.22, -mouthW * 0.72, mY - mouthH * 0.06);
    ctx.closePath();
    ctx.fill();

    // 下排白牙
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.66, mY + mouthH * 0.42);
    ctx.quadraticCurveTo(0, mY + mouthH * 0.72, mouthW * 0.66, mY + mouthH * 0.42);
    ctx.lineTo(mouthW * 0.56, mY + mouthH * 0.24);
    ctx.quadraticCurveTo(0, mY + mouthH * 0.38, -mouthW * 0.56, mY + mouthH * 0.24);
    ctx.closePath();
    ctx.fill();

    drawClayGloss(ctx, -r * 0.14, -r * 0.28, r * 0.16, r * 0.07, -0.25, 0.34);
    ctx.restore();

    // 5) 双臂锚定肩关节紧贴肚皮
    var handTargetX = lerp(r * 0.14, r * 0.38, back);
    var handTargetY = bellyOffY + r * lerp(0.12, -0.02, back);
    var leftParry = Math.max(0, -pose.parry);
    var rightParry = Math.max(0, pose.parry);
    var leftX = -lerp(handTargetX, r * 1.22, leftParry);
    var rightX = lerp(handTargetX, r * 1.22, rightParry);
    var leftY = lerp(handTargetY, -r * 0.50, leftParry);
    var rightY = lerp(handTargetY, -r * 0.50, rightParry);
    var elbowX = r * lerp(0.84, 0.90, back);
    var elbowY = r * lerp(0.16, 0.06, back);

    drawRoundedCapsule(ctx, -r * 0.64, -r * 0.18, -elbowX, elbowY, r * 0.19, bodyFill);
    drawRoundedCapsule(ctx, -elbowX, elbowY, leftX, leftY, r * 0.17, bodyFill);
    drawRoundedCapsule(ctx, r * 0.64, -r * 0.18, elbowX, elbowY, r * 0.19, bodyFill);
    drawRoundedCapsule(ctx, elbowX, elbowY, rightX, rightY, r * 0.17, bodyFill);

    ctx.fillStyle = '#5F5642';
    ctx.beginPath();
    ctx.ellipse(leftX, leftY, r * lerp(0.16, 0.12, leftParry), r * lerp(0.12, 0.22, leftParry), 0.22, 0, TWO_PI);
    ctx.ellipse(rightX, rightY, r * lerp(0.16, 0.12, rightParry), r * lerp(0.12, 0.22, rightParry), -0.22, 0, TWO_PI);
    ctx.fill();

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.98, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFinalBoss(ctx, boss, time) {
    var x = boss.x;
    var y = boss.y;
    var r = Number.isFinite(boss.radius) && boss.radius > 0 ? boss.radius : 62;
    var phase = boss.phase || 1;
    var isPhase2 = (phase === 2);
    var isPhase3 = (phase >= 3);
    var laughing = (boss.laughTimer || 0) > 0;
    var flash = boss.hitFlash || 0;
    var facing = (boss.facing || 1);

    var A = global.NaiwaAudio;
    var audioValue = A && A.getFinaleLaughAmplitude ? A.getFinaleLaughAmplitude() : 0;
    var mp3Amp = Number.isFinite(audioValue) ? Math.max(0, Math.min(1, audioValue)) : 0;

    if (isPhase2 || isPhase3 || boss.state === 'fake_death') {
      var tf = boss.cfg.trueForm;
      var pose = { bend: boss.poseBend || 0, parry: 0, laugh: 1 };
      var tilt = 0;
      var squashY = 1;
      var lift = Number.isFinite(boss.jumpHeight) ? Math.max(0, boss.jumpHeight) : 0;
      var crack = 0;
      if (boss.state === 'fake_death') {
        var down = boss.fakeDeathTime || 0;
        var fall = easeInOutCubic(down / 0.55);
        crack = easeInOutCubic((down - tf.glitchStartSec) / 1.5);
        var jitter = crack * easeInOutCubic((tf.fakeDeathDuration - down) / 0.25);
        var priorMove = boss.fallMovePose || 0;
        tilt = lerp(-(boss.fallDirection || 0) * priorMove * 0.11, 1.43, fall) + Math.sin(down * 42) * 0.026 * jitter;
        squashY = lerp(1, 0.74, fall);
        lift = Math.max(0, Number.isFinite(boss.fallHeight) ? boss.fallHeight : 0) * (1 - fall);
        pose.bend = lerp(lerp(boss.fallBend || 0, -0.50, priorMove), 0, fall);
        pose.laugh = (1 - priorMove * 0.45) * (1 - fall);
      } else if (boss.state === 'revive_stance') {
        var stanceTime = boss.stanceTime || 0;
        var rise = easeInOutCubic(stanceTime / tf.stanceLeftStart);
        tilt = lerp(1.43, 0, rise);
        squashY = lerp(0.74, 1, rise);
        var left = easeInOutCubic((stanceTime - tf.stanceLeftStart) / 0.29) * easeInOutCubic((tf.stanceRightStart - stanceTime) / 0.30);
        var right = easeInOutCubic((stanceTime - tf.stanceRightStart) / 0.27) * easeInOutCubic((2 - stanceTime) / 0.30);
        pose.parry = right - left;
        pose.laugh = easeInOutCubic((stanceTime - 2) / (tf.stanceDuration - 2));
        pose.bend = 0;
        crack = 1 - rise;
      } else {
        var poseWeight = boss.movePose || 0;
        var facingDir = boss.poseDirection || 0;
        pose.bend = lerp(pose.bend, -0.50, poseWeight);
        pose.parry = (boss.parryPose || 0) * facingDir;
        pose.laugh = 1 - poseWeight * 0.45;
        tilt = -facingDir * poseWeight * 0.11;
      }

      ctx.save();
      ctx.translate(x, y);
      drawGroundShadow(ctx, 0, r * 0.86, r * 1.02, r * 0.42, 0.39);
      var aura = 1 - Math.min(1, Math.abs(tilt) / 1.43);
      var auraRadius = r * (1.56 + Math.sin(time * 8) * 0.09 + mp3Amp * 0.12);
      var wash = ctx.createRadialGradient(0, 0, r * 0.30, 0, 0, auraRadius);
      wash.addColorStop(0, 'rgba(250, 204, 21, ' + (0.31 * aura) + ')');
      wash.addColorStop(0.58, 'rgba(255, 42, 95, ' + (0.23 * aura) + ')');
      wash.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.arc(0, 0, auraRadius, 0, TWO_PI);
      ctx.fill();
      if (crack > 0) {
        ctx.strokeStyle = 'rgba(255, 64, 108, ' + (0.78 * crack) + ')';
        ctx.lineWidth = 3;
        for (var c = 0; c < 6; c++) {
          var angle = c * TWO_PI / 6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.48);
          ctx.lineTo(Math.cos(angle + 0.18) * r * 1.52, Math.sin(angle + 0.18) * r * 0.68);
          ctx.stroke();
        }
      }
      if (boss.trueStaffTimer > 0) drawMonkeyStaff(ctx, boss);
      if (boss.trueRush > 0) {
        ctx.strokeStyle = 'rgba(255, 90, 121, 0.74)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.4, r * 1.13, r * 0.6, 0, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.translate(0, -lift);
      ctx.rotate(tilt);
      ctx.scale(1, squashY);
      drawTrueFormLaughSkeleton(ctx, r, time, mp3Amp, flash, pose);
      ctx.restore();
      return;
    }

    // 第一阶段的原始粘土模型。
    var laughFreq = laughing ? 14 : 7;
    var shakeAmp = laughing ? 3.2 : 1.4;
    var shakeX = Math.sin(time * laughFreq * 1.3) * shakeAmp;
    var squash = 1 + Math.sin(time * laughFreq) * 0.055;
    var stretch = 1 / Math.sqrt(squash);

    ctx.save();
    ctx.translate(x + shakeX, y);

    // 地面厚重阴影
    drawGroundShadow(ctx, 0, r * 0.92, r * 0.92, r * 0.38, 0.38);
    if (boss.trueStaffTimer > 0) drawMonkeyStaff(ctx, boss);

    // 跳压腾空高度偏移
    var jumpZ = boss.jumpHeight || 0;
    ctx.translate(0, -jumpZ);
    ctx.scale(facing * squash, stretch);

    var bodyFill = clayGrad(ctx, 0, -r * 0.08, r * 1.18, {
      hi: '#FFF18A', mid: '#FFD444', warm: '#F2A318', deep: '#CE760E'
    });

    // 1) 双腿与深橄榄灰鸭蹼脚（二阶段剧烈双脚蹬地）
    var stompL = Math.sin(time * 6) * r * 0.04;
    var stompR = -Math.sin(time * 6) * r * 0.04;

    drawRoundedCapsule(ctx, -r * 0.34, r * 0.54, -r * 0.42, r * 0.92 - stompL, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.34, r * 0.54, r * 0.42, r * 0.92 - stompR, r * 0.18, bodyFill);

    ctx.fillStyle = '#564E3D';
    ctx.beginPath();
    ctx.ellipse(-r * 0.48, r * 0.96 - stompL, r * 0.24, r * 0.1, -0.1, 0, TWO_PI);
    ctx.ellipse(r * 0.48, r * 0.96 - stompR, r * 0.24, r * 0.1, 0.1, 0, TWO_PI);
    ctx.fill();

    // 2) 标志性大葫芦/圆梨形奶蛙主躯干
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96);
    ctx.bezierCurveTo(r * 0.38, -r * 0.96, r * 0.48, -r * 0.56, r * 0.58, -r * 0.32);
    ctx.bezierCurveTo(r * 0.98, -r * 0.06, r * 1.02, r * 0.58, r * 0.68, r * 0.8);
    ctx.bezierCurveTo(r * 0.34, r * 0.96, -r * 0.34, r * 0.96, -r * 0.68, r * 0.8);
    ctx.bezierCurveTo(-r * 1.02, r * 0.58, -r * 0.98, -r * 0.06, -r * 0.58, -r * 0.32);
    ctx.bezierCurveTo(-r * 0.48, -r * 0.56, -r * 0.38, -r * 0.96, 0, -r * 0.96);
    ctx.closePath();
    ctx.fill();

    // 3) 奶油大肚皮（捂肚狂笑时随 MP3 振幅剧烈震颤）
    var bellyJiggle = Math.sin(time * laughFreq * 1.5) * r * 0.025;
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.14 + bellyJiggle, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16 + bellyJiggle, r * 0.56, r * 0.5, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 肥嘟嘟双臂环抱捂肚 + 标志性深灰手掌
    var pat = Math.sin(time * laughFreq) * r * 0.035;
    drawRoundedCapsule(ctx, -r * 0.66, -r * 0.16, -r * 0.84, r * 0.18 + pat, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, -r * 0.84, r * 0.18 + pat, -r * 0.34, r * 0.24 + pat, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.66, -r * 0.16, r * 0.84, r * 0.18 - pat, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, r * 0.84, r * 0.18 - pat, r * 0.34, r * 0.24 - pat, r * 0.18, bodyFill);

    // 深橄榄灰小手掌按在肚皮上
    ctx.fillStyle = '#5F5642';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, r * 0.24 + pat, r * 0.16, r * 0.11, 0.18, 0, TWO_PI);
    ctx.ellipse(r * 0.3, r * 0.24 - pat, r * 0.16, r * 0.11, -0.18, 0, TWO_PI);
    ctx.fill();

    // 5) 仰天狂笑表情（弯弯笑眼 + 巨张深红大嘴 + 白牙 + 颤动红舌）
    var mouthOpen = laughing ? 1.12 + Math.sin(time * 14) * 0.1 : 0.92 + Math.sin(time * 7) * 0.08;

    // 笑眯眯弯弯眼眉
    ctx.strokeStyle = '#4A2B0A';
    ctx.lineWidth = Math.max(2.6, r * 0.052);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.74);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.86, -r * 0.1, -r * 0.76);
    ctx.moveTo(r * 0.1, -r * 0.76);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.86, r * 0.36, -r * 0.74);
    ctx.stroke();

    // 大张魔性口腔
    var mouthW = r * 0.33;
    var mouthH = r * 0.28 * mouthOpen;
    var mouthY = -r * 0.56;
    var mg = ctx.createRadialGradient(0, mouthY + mouthH * 0.2, mouthW * 0.1, 0, mouthY, mouthW * 1.2);
    mg.addColorStop(0, '#9E2A2B');
    mg.addColorStop(0.6, '#481014');
    mg.addColorStop(1, '#1E0507');

    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-mouthW, mouthY - mouthH * 0.35);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.82, mouthW, mouthY - mouthH * 0.35);
    ctx.bezierCurveTo(mouthW * 1.04, mouthY + mouthH * 0.82, -mouthW * 1.04, mouthY + mouthH * 0.82, -mouthW, mouthY - mouthH * 0.35);
    ctx.closePath();
    ctx.fill();

    // 上排洁白牙齿
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.82, mouthY - mouthH * 0.32);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.65, mouthW * 0.82, mouthY - mouthH * 0.32);
    ctx.lineTo(mouthW * 0.72, mouthY - mouthH * 0.04);
    ctx.quadraticCurveTo(0, mouthY - mouthH * 0.22, -mouthW * 0.72, mouthY - mouthH * 0.04);
    ctx.closePath();
    ctx.fill();

    // 颤动粉红舌头
    ctx.fillStyle = '#DF5656';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + mouthH * 0.44, mouthW * 0.56, mouthH * 0.26, 0, 0, TWO_PI);
    ctx.fill();

    // 头部柔和粘土高光
    drawClayGloss(ctx, -r * 0.18, -r * 0.86, r * 0.18, r * 0.08, -0.3, 0.36);

    // 受击闪白
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ========================================================================
     7.4 终极兄弟 Boss 高精度建模：「牛来」（图 4 & 5）与「袋鼠」（图 6 & 7）
     ======================================================================== */
  function drawBrotherNiulai(ctx, boss, time) {
    var r = boss.radius || 62;
    var facing = boss.facing || 1;
    var flash = boss.hitFlash || 0;
    var frenzy = (boss.frenzyTimer || 0) > 0;
    var isChargeWindup = boss.state === 'charge_windup';
    var isCharging = boss.state === 'charge';
    var isSlamWindup = boss.state === 'slam_windup';
    var isSlamRecover = boss.state === 'slam_recover';

    var stride = isCharging ? time * 24 : time * 8;
    var breath = Math.sin(time * 4.5) * r * 0.025;
    var sqX = isSlamWindup ? 0.92 : (isSlamRecover ? 1.16 : 1.0);
    var sqY = isSlamWindup ? 1.12 : (isSlamRecover ? 0.86 : 1.0);
    var bodyTilt = isCharging ? 0.24 : (isChargeWindup ? -0.14 : Math.sin(stride) * 0.04);

    ctx.save();
    ctx.translate(boss.x, boss.y);

    if (frenzy) {
      ctx.scale(1.12, 1.12);
    }

    drawGroundShadow(ctx, 0, r * 0.94, r * 1.04, r * 0.40, 0.36);

    ctx.save();
    ctx.scale(facing * sqX, sqY);
    ctx.rotate(bodyTilt);

    var furGrad = clayGrad(ctx, 0, -r * 0.08, r * 1.25, {
      hi: '#FDE047', mid: '#F5B727', warm: '#D98916', deep: '#9A540A'
    });
    var armFurGrad = clayGrad(ctx, 0, 0, r * 0.9, {
      hi: '#FCD34D', mid: '#E8A51E', warm: '#C97A10', deep: '#8B4908'
    });

    // 1) 厚实踩地双腿 + 深灰硬蹄
    var legL = Math.sin(stride) * r * 0.14;
    var legR = -legL;
    drawRoundedCapsule(ctx, -r * 0.32, r * 0.44, -r * 0.36 + legL, r * 0.88, r * 0.20, armFurGrad);
    drawRoundedCapsule(ctx, r * 0.32, r * 0.44, r * 0.36 + legR, r * 0.88, r * 0.20, armFurGrad);
    ctx.fillStyle = '#3F3F46';
    ctx.beginPath();
    ctx.ellipse(-r * 0.36 + legL, r * 0.92, r * 0.19, r * 0.10, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.36 + legR, r * 0.92, r * 0.19, r * 0.10, 0, 0, TWO_PI);
    ctx.fill();

    // 2) 壮硕公牛身躯 + 蓬松金毛肩背绒毛锯齿
    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.22);
    ctx.quadraticCurveTo(0, -r * 0.46, r * 0.72, -r * 0.22);
    ctx.bezierCurveTo(r * 0.84, r * 0.22, r * 0.68, r * 0.68, r * 0.48, r * 0.74);
    ctx.lineTo(-r * 0.48, r * 0.74);
    ctx.bezierCurveTo(-r * 0.68, r * 0.68, -r * 0.84, r * 0.22, -r * 0.72, -r * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F5B727';
    for (var fi = -3; fi <= 3; fi++) {
      var fx = fi * r * 0.20;
      var fy = -r * 0.32 + Math.abs(fi) * r * 0.04;
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.10, fy + r * 0.06);
      ctx.lineTo(fx, fy - r * 0.10);
      ctx.lineTo(fx + r * 0.10, fy + r * 0.06);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(139, 73, 8, 0.42)';
    ctx.lineWidth = Math.max(2, r * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.12 + breath);
    ctx.quadraticCurveTo(-r * 0.18, r * 0.24 + breath, 0, r * 0.08 + breath);
    ctx.quadraticCurveTo(r * 0.18, r * 0.24 + breath, r * 0.46, r * 0.12 + breath);
    ctx.stroke();

    // 3) 强壮双臂 + 灰白色五指握拳手掌（图 5）
    var armLift = isSlamWindup ? -r * 0.85 : (isSlamRecover ? r * 0.25 : Math.sin(stride + Math.PI) * r * 0.10);
    drawRoundedCapsule(ctx, -r * 0.68, -r * 0.16, -r * 0.86, r * 0.32 + armLift, r * 0.21, armFurGrad);
    drawRoundedCapsule(ctx, r * 0.68, -r * 0.16, r * 0.86, r * 0.32 + armLift, r * 0.21, armFurGrad);

    var fistGrad = clayGrad(ctx, 0, 0, r * 0.28, {
      hi: '#E5E7EB', mid: '#D1D5DB', warm: '#9CA3AF', deep: '#6B7280'
    });
    ctx.fillStyle = fistGrad;
    ctx.beginPath();
    ctx.ellipse(-r * 0.88, r * 0.42 + armLift, r * 0.20, r * 0.18, 0.15, 0, TWO_PI);
    ctx.ellipse(r * 0.88, r * 0.42 + armLift, r * 0.20, r * 0.18, -0.15, 0, TWO_PI);
    ctx.fill();

    // 4) 霸气公牛头颅（图 4 & 5）
    var headY = -r * 0.66;
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#E8A51E';
      ctx.beginPath();
      ctx.ellipse(s * r * 0.54, headY - r * 0.08, r * 0.24, r * 0.11, s * -0.35, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#E5B4AE';
      ctx.beginPath();
      ctx.ellipse(s * r * 0.54, headY - r * 0.06, r * 0.14, r * 0.06, s * -0.35, 0, TWO_PI);
      ctx.fill();
    }

    for (var hs = -1; hs <= 1; hs += 2) {
      ctx.fillStyle = '#27272A';
      ctx.beginPath();
      ctx.moveTo(hs * r * 0.28, headY - r * 0.26);
      ctx.quadraticCurveTo(hs * r * 0.66, headY - r * 0.36, hs * r * 0.56, headY - r * 0.74);
      ctx.quadraticCurveTo(hs * r * 0.46, headY - r * 0.44, hs * r * 0.16, headY - r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(228, 228, 231, 0.45)';
      ctx.lineWidth = Math.max(1.5, r * 0.03);
      ctx.beginPath();
      ctx.moveTo(hs * r * 0.24, headY - r * 0.32);
      ctx.quadraticCurveTo(hs * r * 0.54, headY - r * 0.42, hs * r * 0.52, headY - r * 0.66);
      ctx.stroke();
    }

    ctx.fillStyle = furGrad;
    ctx.beginPath();
    ctx.ellipse(0, headY, r * 0.46, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#F5B727';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, headY - r * 0.38);
    ctx.lineTo(-r * 0.06, headY - r * 0.48);
    ctx.lineTo(r * 0.06, headY - r * 0.46);
    ctx.lineTo(r * 0.18, headY - r * 0.38);
    ctx.closePath();
    ctx.fill();

    for (var es = -1; es <= 1; es += 2) {
      var ex = es * r * 0.19;
      var ey = headY - r * 0.06;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.10, r * 0.065, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#3B1E08';
      ctx.beginPath();
      ctx.arc(ex + r * 0.02, ey, r * 0.055, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, ey - r * 0.02, r * 0.018, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = Math.max(2.6, r * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(es * r * 0.05, ey - r * 0.08);
      ctx.quadraticCurveTo(es * r * 0.20, ey - r * 0.15, es * r * 0.34, ey - r * 0.18);
      ctx.stroke();
    }

    var snoutGrad = clayGrad(ctx, 0, headY + r * 0.18, r * 0.34, {
      hi: '#E7CFD4', mid: '#C8A8AE', warm: '#A8868E', deep: '#7D5E65'
    });
    ctx.fillStyle = snoutGrad;
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.19, r * 0.32, r * 0.21, 0, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#3F272B';
    ctx.beginPath();
    ctx.ellipse(-r * 0.11, headY + r * 0.12, r * 0.055, r * 0.036, 0.25, 0, TWO_PI);
    ctx.ellipse(r * 0.11, headY + r * 0.12, r * 0.055, r * 0.036, -0.25, 0, TWO_PI);
    ctx.fill();

    if (isChargeWindup) {
      var stOff = (time * 6) % 1;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.85 * (1 - stOff)).toFixed(2) + ')';
      for (var ns = -1; ns <= 1; ns += 2) {
        ctx.beginPath();
        ctx.arc(ns * (r * 0.14 + stOff * r * 0.32), headY + r * 0.14 + stOff * r * 0.18, r * (0.07 + stOff * 0.09), 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.strokeStyle = '#3F272B';
    ctx.lineWidth = Math.max(2, r * 0.038);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.20, headY + r * 0.25);
    ctx.quadraticCurveTo(0, headY + r * 0.32, r * 0.22, headY + r * 0.23);
    ctx.stroke();

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  function drawGoldenRock(ctx, radius) {
    ctx.fillStyle = clayGrad(ctx, 0, 0, radius * 1.2, { hi: '#FFDF82', mid: '#EDBB52', warm: '#CA8A30', deep: '#805329' });
    ctx.beginPath();
    for (var i = 0; i < 7; i++) {
      var angle = i * TWO_PI / 7;
      var r = radius * (i % 2 ? 0.86 : 1.02);
      if (!i) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -radius * 0.24, -radius * 0.40, radius * 0.40, radius * 0.10, -0.22, 0.43);
  }

  function drawBrotherSoul(ctx, soul) {
    ctx.save();
    ctx.translate(soul.x, soul.y);
    var target = soul.target;
    ctx.rotate(Math.atan2(target.y - soul.y, target.x - soul.x));
    var trail = ctx.createLinearGradient(-110, 0, 10, 0);
    trail.addColorStop(0, 'rgba(255, 61, 55, 0)');
    trail.addColorStop(0.62, 'rgba(255, 128, 56, 0.72)');
    trail.addColorStop(1, '#FFF2A5');
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(-110, 0);
    ctx.quadraticCurveTo(-20, -22, 12, -8);
    ctx.quadraticCurveTo(25, 0, 12, 8);
    ctx.quadraticCurveTo(-20, 22, -110, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawExplosiveWarning(ctx, guard, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(248, 50, 37, ' + (0.3 + Math.sin(time * 32) * 0.22) + ')';
    ctx.beginPath();
    ctx.ellipse(guard.x, guard.y, guard.radius * 1.1, guard.radius * 1.14, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawBrotherDaishu(ctx, boss, time) {
    var r = boss.radius || 56;
    var facing = boss.facing || 1;
    var flash = boss.hitFlash || 0;
    var frenzy = (boss.frenzyTimer || 0) > 0;
    var jumpZ = boss.jumpHeight || 0;
    var isHopWindup = boss.state === 'hop_windup';
    var isHopping = boss.state === 'hop';
    var isTailSpin = boss.state === 'tail_spin';
    var isSlide = boss.state === 'slide' || boss.state === 'slide_wobble';

    var sqX = 1.0;
    var sqY = 1.0;
    if (isHopWindup) {
      sqX = 1.24;
      sqY = 0.74;
    } else if (isHopping && jumpZ > 15) {
      sqX = 0.86;
      sqY = 1.18;
    } else if ((boss.landingSquashTimer || 0) > 0) {
      var lOsc = Math.sin((boss.landingSquashTimer / 0.24) * Math.PI * 2) * (boss.landingSquashTimer / 0.24) * 0.22;
      sqX = 1 + lOsc;
      sqY = 1 - lOsc * 0.75;
    } else if (boss.state === 'slide_wobble') {
      var wob = Math.sin(time * 32) * 0.14;
      sqX = 1 + wob;
      sqY = 1 - wob * 0.7;
    }

    ctx.save();
    ctx.translate(boss.x, boss.y);
    if (frenzy) ctx.scale(1.12, 1.12);

    var shScale = Math.max(0.45, 1 - jumpZ / 260);
    drawGroundShadow(ctx, 0, r * 0.88, r * 0.96 * shScale, r * 0.36 * shScale, 0.32 * shScale);

    ctx.save();
    ctx.translate(0, -jumpZ);
    ctx.scale(facing * sqX, sqY);
    if (isTailSpin) ctx.rotate(time * 18);
    else if (isSlide) ctx.rotate(-0.22);

    var clayBody = clayGrad(ctx, 0, -r * 0.1, r * 1.18, {
      hi: '#FFF5A8', mid: '#FFE045', warm: '#F0AE24', deep: '#CA8412'
    });

    // 1) 身后粗壮上翘黄色袋鼠尾
    var tailCurl = isHopWindup ? 0.35 : Math.sin(time * 7) * 0.10;
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.42);
    ctx.quadraticCurveTo(-r * 1.10, r * (0.46 + tailCurl), -r * 1.16, -r * (0.18 - tailCurl));
    ctx.quadraticCurveTo(-r * 0.92, -r * (0.14 - tailCurl), -r * 0.86, r * 0.18);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.28, -r * 0.48, r * 0.20);
    ctx.closePath();
    ctx.fill();

    if (isTailSpin) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 1.35);
      ctx.stroke();
    }

    // 2) 圆润小黄短脚
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.ellipse(-r * 0.30, r * 0.82, r * 0.21, r * 0.13, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.30, r * 0.82, r * 0.21, r * 0.13, 0, 0, TWO_PI);
    ctx.fill();

    // 3) 肥嘟嘟明黄色哑光粘土梨形身躯
    ctx.fillStyle = clayBody;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.bezierCurveTo(r * 0.42, -r * 0.82, r * 0.56, -r * 0.38, r * 0.72, -r * 0.04);
    ctx.bezierCurveTo(r * 0.98, r * 0.34, r * 0.84, r * 0.84, 0, r * 0.86);
    ctx.bezierCurveTo(-r * 0.84, r * 0.84, -r * 0.98, r * 0.34, -r * 0.72, -r * 0.04);
    ctx.bezierCurveTo(-r * 0.56, -r * 0.38, -r * 0.42, -r * 0.82, 0, -r * 0.82);
    ctx.closePath();
    ctx.fill();

    // 4) 大片柔和淡奶白椭圆肥肚皮
    ctx.fillStyle = bellyGrad(ctx, r * 0.04, r * 0.24, r * 0.62);
    ctx.beginPath();
    ctx.ellipse(r * 0.04, r * 0.28, r * 0.58, r * 0.48, 0, 0, TWO_PI);
    ctx.fill();

    // 育儿袋和投掷前的双手动作共用躯干坐标。
    ctx.fillStyle = '#D69429';
    ctx.beginPath();
    ctx.ellipse(r * 0.07, r * 0.43, r * 0.38, r * 0.22, -0.06, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#9A581D';
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    ctx.ellipse(r * 0.07, r * 0.43, r * 0.37, r * 0.08, -0.06, 0, TWO_PI);
    ctx.stroke();
    var rockLift = boss.state === 'rock_windup' ? easeInOutCubic(1 - boss.stateTimer / boss.cfg.rockWindup) : 0;
    var handY = lerp(r * 0.34, -r * 1.20, rockLift);
    var gripX = lerp(0.52, 0.27, rockLift) * r;
    drawRoundedCapsule(ctx, -r * 0.60, r * 0.02, -gripX, handY, r * 0.14, clayBody);
    drawRoundedCapsule(ctx, r * 0.60, r * 0.02, gripX, handY, r * 0.14, clayBody);
    if (boss.state === 'rock_windup' && rockLift > 0.12) {
      ctx.save();
      ctx.translate(0, handY - 8);
      drawGoldenRock(ctx, boss.cfg.rockRadius * lerp(0.4, 1, rockLift));
      ctx.restore();
    }

    // 6) 一对高高竖起微向外撇的圆润黄袋鼠耳
    drawRoundedCapsule(ctx, -r * 0.22, -r * 0.66, -r * 0.34, -r * 1.18, r * 0.14, clayBody);
    drawRoundedCapsule(ctx, r * 0.22, -r * 0.66, r * 0.38, -r * 1.16, r * 0.14, clayBody);

    // 7) 靠得较近的呆萌圆眼（白眼仁 + 深棕圆瞳）
    var dEyeXs = [-r * 0.12, r * 0.22];
    for (var di = 0; di < 2; di++) {
      var dex = dEyeXs[di];
      var dey = -r * 0.54;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dex, dey, r * 0.11, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#27170C';
      ctx.beginPath();
      ctx.arc(dex + r * 0.02, dey, r * 0.068, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dex - r * 0.015, dey - r * 0.03, r * 0.024, 0, TWO_PI);
      ctx.fill();
    }

    // 8) 超大号深红棕色光滑椭圆大鼻子（图 6 & 图 7）
    var noseG = ctx.createRadialGradient(-r * 0.02, -r * 0.36, r * 0.03, r * 0.06, -r * 0.30, r * 0.24);
    noseG.addColorStop(0, '#A63A24');
    noseG.addColorStop(0.55, '#7E2414');
    noseG.addColorStop(1, '#4A120A');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.30, r * 0.22, r * 0.15, 0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.01, -r * 0.36, r * 0.08, r * 0.038, -0.15, 0.32);

    drawClayGloss(ctx, -r * 0.16, -r * 0.72, r * 0.14, r * 0.07, -0.2, 0.30);

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.65, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  /* ========================================================================
     7.5 05:00 之前领地中央坐镇的「沉睡 / 死鱼眼大笑奶蛙」
     ======================================================================== */
  function drawSleepingFinalBoss(ctx, territory, time) {
    if (!territory) return;
    var x = territory.bossX != null ? territory.bossX : territory.x;
    var y = territory.bossY != null ? territory.bossY : (territory.y - 60);
    var r = territory.bossRadius || 96;

    // 缓慢深呼吸节奏（沉稳压迫感）
    var breath = Math.sin(time * 1.65);
    var squash = 1 + breath * 0.032;
    var stretch = 1 - breath * 0.028;

    // 每隔 ~6.5 秒短暂半睁一次冷漠死鱼眼，极具挑衅与压迫感
    var peekCycle = time % 6.5;
    var isPeeking = peekCycle > 5.0 && peekCycle < 6.1;

    ctx.save();
    ctx.translate(x, y);

    // 沉睡王座暗金压迫气场
    var auraR = r * (1.36 + breath * 0.06);
    var auraG = ctx.createRadialGradient(0, r * 0.1, r * 0.35, 0, r * 0.1, auraR);
    auraG.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
    auraG.addColorStop(0.65, 'rgba(180, 83, 9, 0.12)');
    auraG.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.arc(0, r * 0.1, auraR, 0, TWO_PI);
    ctx.fill();

    // 地面厚重阴影
    drawGroundShadow(ctx, 0, r * 0.88, r * 1.02, r * 0.44, 0.44);

    ctx.save();
    ctx.scale(squash, stretch);

    var bodyFill = clayGrad(ctx, 0, -r * 0.08, r * 1.2, {
      hi: '#FFF29C', mid: '#F4C942', warm: '#DC951C', deep: '#AC6510'
    });

    // 1) 盘坐/放松展开的双腿与深橄榄灰鸭蹼脚
    drawRoundedCapsule(ctx, -r * 0.46, r * 0.54, -r * 0.72, r * 0.84, r * 0.2, bodyFill);
    drawRoundedCapsule(ctx, r * 0.46, r * 0.54, r * 0.72, r * 0.84, r * 0.2, bodyFill);
    ctx.fillStyle = '#564E3D';
    ctx.beginPath();
    ctx.ellipse(-r * 0.82, r * 0.86, r * 0.24, r * 0.12, 0.25, 0, TWO_PI);
    ctx.ellipse(r * 0.82, r * 0.86, r * 0.24, r * 0.12, -0.25, 0, TWO_PI);
    ctx.fill();

    // 2) 庞大圆梨形奶蛙躯干
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.bezierCurveTo(r * 0.39, -r * 0.94, r * 0.50, -r * 0.54, r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(r * 1.02, -r * 0.04, r * 1.05, r * 0.60, r * 0.70, r * 0.82);
    ctx.bezierCurveTo(r * 0.36, r * 0.96, -r * 0.36, r * 0.96, -r * 0.70, r * 0.82);
    ctx.bezierCurveTo(-r * 1.05, r * 0.60, -r * 1.02, -r * 0.04, -r * 0.60, -r * 0.30);
    ctx.bezierCurveTo(-r * 0.50, -r * 0.54, -r * 0.39, -r * 0.94, 0, -r * 0.94);
    ctx.closePath();
    ctx.fill();

    // 3) 随呼吸起伏的奶油大肚皮
    var bellyRise = breath * r * 0.025;
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.18 + bellyRise, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.20 + bellyRise, r * 0.58, r * 0.50, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 慵懒交叠在肚皮上的肥嘟嘟双臂与深灰手掌
    drawRoundedCapsule(ctx, -r * 0.68, -r * 0.12, -r * 0.82, r * 0.22 + bellyRise, r * 0.20, bodyFill);
    drawRoundedCapsule(ctx, -r * 0.82, r * 0.22 + bellyRise, -r * 0.28, r * 0.30 + bellyRise, r * 0.18, bodyFill);
    drawRoundedCapsule(ctx, r * 0.68, -r * 0.12, r * 0.82, r * 0.22 + bellyRise, r * 0.20, bodyFill);
    drawRoundedCapsule(ctx, r * 0.82, r * 0.22 + bellyRise, r * 0.28, r * 0.30 + bellyRise, r * 0.18, bodyFill);

    ctx.fillStyle = '#5F5642';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, r * 0.30 + bellyRise, r * 0.16, r * 0.11, 0.14, 0, TWO_PI);
    ctx.ellipse(r * 0.24, r * 0.30 + bellyRise, r * 0.16, r * 0.11, -0.14, 0, TWO_PI);
    ctx.fill();

    // 5) 表情：闭目养神 / 偶尔半睁死鱼眼坐镇
    if (isPeeking) {
      // 半睁冷漠死鱼眼（上眼睑压住大半瞳孔）
      var eyeY = -r * 0.68;
      var eyeR = r * 0.135;
      var eyeXs = [-r * 0.24, r * 0.24];
      for (var ei = 0; ei < 2; ei++) {
        var ex = eyeXs[ei];
        ctx.fillStyle = '#E5E7EB';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeR, eyeR * 0.62, 0, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeR * 0.12, eyeR * 0.42, 0, TWO_PI);
        ctx.fill();

        // 厚重死鱼眼上眼皮
        ctx.fillStyle = '#E6B232';
        ctx.fillRect(ex - eyeR * 1.15, eyeY - eyeR * 0.9, eyeR * 2.3, eyeR * 0.82);
        ctx.strokeStyle = '#4A2B0A';
        ctx.lineWidth = Math.max(2.4, r * 0.032);
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 1.05, eyeY - eyeR * 0.08);
        ctx.lineTo(ex + eyeR * 1.05, eyeY - eyeR * 0.08);
        ctx.stroke();
      }
    } else {
      // 安详闭目养神弧线眼
      ctx.strokeStyle = '#4A2B0A';
      ctx.lineWidth = Math.max(2.8, r * 0.044);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.68);
      ctx.quadraticCurveTo(-r * 0.22, -r * 0.58, -r * 0.09, -r * 0.68);
      ctx.moveTo(r * 0.09, -r * 0.68);
      ctx.quadraticCurveTo(r * 0.22, -r * 0.58, r * 0.36, -r * 0.68);
      ctx.stroke();
    }

    // 淡定微咧的闭口/呼噜嘴
    ctx.strokeStyle = '#5C3310';
    ctx.lineWidth = Math.max(2.6, r * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.46);
    ctx.quadraticCurveTo(0, -r * 0.40 + breath * 2.5, r * 0.22, -r * 0.46);
    ctx.stroke();

    // 呼噜鼻涕泡（仅在闭目沉睡时缓缓胀缩）
    if (!isPeeking) {
      var bubR = r * (0.09 + (breath * 0.5 + 0.5) * 0.055);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.58)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.52, bubR, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 顶部柔和粘土高光
    drawClayGloss(ctx, -r * 0.18, -r * 0.84, r * 0.20, r * 0.085, -0.3, 0.34);

    ctx.restore();

    // 缓缓向上飘散的 Zzz 沉睡气泡（半透明气泡壳 + 醒目 Zzz 字样）
    if (!isPeeking) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var zLabels = ['z', 'Z', 'Zzz'];
      for (var zi = 0; zi < 3; zi++) {
        var zt = (time * 0.40 + zi * 0.33) % 1;
        var zx = r * 0.46 + zt * 44 + Math.sin(zt * 5.2 + zi) * 7;
        var zy = -r * 0.84 - zt * 68;
        var za = Math.sin(zt * Math.PI) * 0.92;
        var bubRad = 11 + zt * 10;
        ctx.globalAlpha = za;

        // 柔和气泡底
        ctx.fillStyle = 'rgba(20, 18, 12, 0.52)';
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(zx, zy, bubRad, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        ctx.font = '900 ' + Math.round(11 + zt * 7) + 'px "PingFang SC", sans-serif';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(zLabels[zi], zx, zy + 0.5);
      }
      ctx.restore();
    }

    // 头顶醒目警示标签（带半透明暗底牌，在大地图一眼可见）
    var tagY = -r * 1.18;
    var tagText = isPeeking ? '大笑奶蛙正在冷冷盯着你...' : '沉睡的大笑奶蛙 · 贴近或攻击将唤醒';
    ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var tw = Math.max(180, ctx.measureText(tagText).width + 22);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.72)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-tw * 0.5, tagY - 12, tw, 24, 12);
    else ctx.rect(-tw * 0.5, tagY - 12, tw, 24);
    ctx.fill();
    ctx.fillStyle = isPeeking ? '#FCA5A5' : '#FDE047';
    ctx.fillText(tagText, 0, tagY);

    ctx.restore();
  }

  /* ========================================================================
     7.8 中期大 Boss「奶鸽」双阶段拟 3D 哑光粘土绘制（严格参考图 3 一阶段胖鸽 & 图 2 二阶段天使圣翼）
     ======================================================================== */
  function renderNaigePhase1ToCtx(gctx, r) {
    // 1) 尾部淡黄扇形尾羽（左后方翘起）
    var tfg = gctx.createLinearGradient(-r * 1.15, -r * 0.85, -r * 0.35, -r * 0.05);
    tfg.addColorStop(0, '#FFF5B8');
    tfg.addColorStop(1, '#E6B22A');
    gctx.fillStyle = tfg;
    for (var ti = 0; ti < 4; ti++) {
      gctx.save();
      gctx.translate(-r * 0.45, -r * 0.05);
      gctx.rotate(-0.88 + ti * 0.24);
      gctx.beginPath();
      gctx.ellipse(0, -r * 0.65, r * 0.16, r * 0.46, 0, 0, TWO_PI);
      gctx.fill();
      gctx.restore();
    }

    // 2) 两只三趾明黄小脚爪
    gctx.fillStyle = '#EAB308';
    for (var side = -1; side <= 1; side += 2) {
      var fx = side * r * 0.30;
      var fy = r * 0.82;
      gctx.beginPath();
      gctx.ellipse(fx, fy - r * 0.10, r * 0.11, r * 0.16, 0, 0, TWO_PI);
      gctx.fill();
      for (var t = -1; t <= 1; t++) {
        gctx.beginPath();
        gctx.ellipse(fx + t * r * 0.12, fy + r * 0.04, r * 0.07, r * 0.12, t * 0.35, 0, TWO_PI);
        gctx.fill();
      }
    }

    // 3) 圆滚滚明黄粘土肥嘟嘟鸽子身形（头胸一体，无硬黑线）
    var bg = gctx.createRadialGradient(-r * 0.24, -r * 0.36, r * 0.12, 0, r * 0.05, r * 1.18);
    bg.addColorStop(0, '#FFF7AC');
    bg.addColorStop(0.45, '#FFE045');
    bg.addColorStop(0.85, '#F2AE2E');
    bg.addColorStop(1, '#CC7E12');
    gctx.fillStyle = bg;
    gctx.beginPath();
    gctx.ellipse(r * 0.04, r * 0.14, r * 0.78, r * 0.68, -0.1, 0, TWO_PI);
    gctx.fill();
    gctx.beginPath();
    gctx.ellipse(r * 0.24, -r * 0.44, r * 0.46, r * 0.45, 0, 0, TWO_PI);
    gctx.fill();

    // 4) 胸腹处柔和奶白色大椭圆肚皮
    var bl = gctx.createRadialGradient(r * 0.16, r * 0.16, r * 0.05, r * 0.20, r * 0.24, r * 0.56);
    bl.addColorStop(0, '#FFFDF7');
    bl.addColorStop(0.7, '#F7EEDB');
    bl.addColorStop(1, '#E7D4B3');
    gctx.fillStyle = bl;
    gctx.beginPath();
    gctx.ellipse(r * 0.22, r * 0.24, r * 0.48, r * 0.42, 0.12, 0, TWO_PI);
    gctx.fill();

    // 5) 身侧贴身短圆小肉翅
    var wg = gctx.createRadialGradient(-r * 0.15, -r * 0.02, r * 0.05, -r * 0.22, r * 0.12, r * 0.52);
    wg.addColorStop(0, '#FFF49E');
    wg.addColorStop(0.7, '#F5C438');
    wg.addColorStop(1, '#CE8916');
    gctx.fillStyle = wg;
    gctx.beginPath();
    gctx.ellipse(-r * 0.24, r * 0.16, r * 0.34, r * 0.46, 0.28, 0, TWO_PI);
    gctx.fill();

    // 6) 微凸薄荷绿眼圈配圆亮黑瞳 + 正中娇小尖黄鸟嘴
    var eyeSpecs = [
      { ex: r * 0.04, ey: -r * 0.52, er: r * 0.14 },
      { ex: r * 0.50, ey: -r * 0.52, er: r * 0.135 }
    ];
    for (var ei = 0; ei < eyeSpecs.length; ei++) {
      var es = eyeSpecs[ei];
      gctx.fillStyle = '#9CD3A4';
      gctx.beginPath();
      gctx.arc(es.ex, es.ey, es.er, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#18181B';
      gctx.beginPath();
      gctx.arc(es.ex + r * 0.02, es.ey, es.er * 0.56, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FFFFFF';
      gctx.beginPath();
      gctx.arc(es.ex - r * 0.01, es.ey - es.er * 0.22, es.er * 0.22, 0, TWO_PI);
      gctx.fill();
    }

    // 娇小尖黄立体鸟嘴
    gctx.fillStyle = '#FCD34D';
    gctx.beginPath();
    gctx.moveTo(r * 0.18, -r * 0.41);
    gctx.quadraticCurveTo(r * 0.30, -r * 0.47, r * 0.40, -r * 0.40);
    gctx.lineTo(r * 0.30, -r * 0.26);
    gctx.closePath();
    gctx.fill();
  }

  function renderNaigePhase2ToCtx(gctx, r) {
    // 1) 背后一对硕大、洁白、层次分明的多层羽毛天使翅膀（严格还原图 2）
    for (var wSide = -1; wSide <= 1; wSide += 2) {
      gctx.save();
      gctx.scale(wSide, 1);
      var wingG = gctx.createLinearGradient(0, -r * 0.9, r * 1.45, r * 0.1);
      wingG.addColorStop(0, '#FFFFFF');
      wingG.addColorStop(0.65, '#F1F5F9');
      wingG.addColorStop(1, '#CBD5E1');
      gctx.fillStyle = wingG;
      for (var f = 0; f < 5; f++) {
        gctx.save();
        gctx.translate(r * 0.26, -r * 0.24);
        gctx.rotate(-0.42 + f * 0.23);
        gctx.beginPath();
        gctx.ellipse(r * 0.66, 0, r * 0.64 - f * r * 0.07, r * 0.22, 0, 0, TWO_PI);
        gctx.fill();
        gctx.restore();
      }
      gctx.restore();
    }

    // 2) 左下伸出黄色尾羽
    gctx.fillStyle = '#F4C63D';
    gctx.beginPath();
    gctx.ellipse(-r * 0.54, r * 0.62, r * 0.36, r * 0.14, -0.52, 0, TWO_PI);
    gctx.fill();

    // 3) 深灰棕蹼脚
    gctx.fillStyle = '#5A5036';
    for (var fs = -1; fs <= 1; fs += 2) {
      gctx.beginPath();
      gctx.ellipse(fs * r * 0.24, r * 0.94, r * 0.16, r * 0.11, fs * 0.18, 0, TWO_PI);
      gctx.fill();
    }

    // 4) 经典梨形大奶蛙粘土体 + 右手高举施法 + 左臂斜展
    var armGradL = gctx.createLinearGradient(-r * 0.45, -r * 0.05, -r * 0.96, r * 0.35);
    armGradL.addColorStop(0, '#F5C438');
    armGradL.addColorStop(0.62, '#C8982A');
    armGradL.addColorStop(1, '#5A5036');
    gctx.fillStyle = armGradL;
    gctx.beginPath();
    gctx.ellipse(-r * 0.68, r * 0.14, r * 0.34, r * 0.14, -0.56, 0, TWO_PI);
    gctx.fill();

    var armGradR = gctx.createLinearGradient(r * 0.35, -r * 0.15, r * 0.85, -r * 1.12);
    armGradR.addColorStop(0, '#FFE045');
    armGradR.addColorStop(0.68, '#BA8E26');
    armGradR.addColorStop(1, '#5A5036');
    gctx.fillStyle = armGradR;
    gctx.beginPath();
    gctx.ellipse(r * 0.64, -r * 0.62, r * 0.16, r * 0.46, 0.36, 0, TWO_PI);
    gctx.fill();
    // 高举张开的深灰棕手掌
    gctx.fillStyle = '#5A5036';
    gctx.beginPath();
    gctx.ellipse(r * 0.82, -r * 1.04, r * 0.13, r * 0.16, 0.1, 0, TWO_PI);
    gctx.fill();

    // 梨形亮黄粘土身体
    var bodyG = gctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, r * 0.1, r * 1.25);
    bodyG.addColorStop(0, '#FFF6A3');
    bodyG.addColorStop(0.42, '#FFE045');
    bodyG.addColorStop(0.84, '#F2AE2E');
    bodyG.addColorStop(1, '#CC7E12');
    gctx.fillStyle = bodyG;
    gctx.beginPath();
    gctx.moveTo(0, -r * 0.96);
    gctx.bezierCurveTo(r * 0.32, -r * 0.96, r * 0.40, -r * 0.56, r * 0.52, -r * 0.30);
    gctx.bezierCurveTo(r * 0.80, r * 0.04, r * 0.78, r * 0.82, 0, r * 0.86);
    gctx.bezierCurveTo(-r * 0.78, r * 0.82, -r * 0.80, r * 0.04, -r * 0.52, -r * 0.30);
    gctx.bezierCurveTo(-r * 0.40, -r * 0.56, -r * 0.32, -r * 0.96, 0, -r * 0.96);
    gctx.closePath();
    gctx.fill();

    // 柔和奶白圆润大肚皮
    var bl2 = gctx.createRadialGradient(r * 0.04, r * 0.22, r * 0.05, r * 0.06, r * 0.28, r * 0.58);
    bl2.addColorStop(0, '#FFFDF8');
    bl2.addColorStop(0.7, '#F5EBDA');
    bl2.addColorStop(1, '#E2CDA9');
    gctx.fillStyle = bl2;
    gctx.beginPath();
    gctx.ellipse(r * 0.08, r * 0.30, r * 0.48, r * 0.44, 0, 0, TWO_PI);
    gctx.fill();

    // 薄荷绿微凸眼圈 + 平嘴表情
    var ePos = [-r * 0.20, r * 0.22];
    for (var k = 0; k < 2; k++) {
      var ex = ePos[k];
      gctx.fillStyle = '#9CD3A4';
      gctx.beginPath();
      gctx.arc(ex, -r * 0.68, r * 0.13, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#18181B';
      gctx.beginPath();
      gctx.arc(ex, -r * 0.68, r * 0.075, 0, TWO_PI);
      gctx.fill();
      gctx.fillStyle = '#FFFFFF';
      gctx.beginPath();
      gctx.arc(ex - r * 0.02, -r * 0.71, r * 0.025, 0, TWO_PI);
      gctx.fill();
    }
    gctx.strokeStyle = '#3E2712';
    gctx.lineWidth = Math.max(2, r * 0.045);
    gctx.lineCap = 'round';
    gctx.beginPath();
    gctx.moveTo(-r * 0.14, -r * 0.54);
    gctx.lineTo(r * 0.16, -r * 0.56);
    gctx.stroke();
  }

  function drawMidBossNaige(ctx, boss, time) {
    var r = boss.radius || 54;
    var isPhase2 = (boss.phase || 1) >= 2;
    var flash = boss.hitFlash || 0;
    var facing = boss.facing || 1;
    var bob = Math.sin(time * (isPhase2 ? 7 : 9)) * (r * 0.06);
    var waddle = Math.sin(time * (isPhase2 ? 5 : 9)) * (isPhase2 ? 0.04 : 0.08);

    ctx.save();
    ctx.translate(boss.x, boss.y);

    // 圣翼二阶段飘飞金白光环与转场冲击波
    if (isPhase2) {
      var auraR = r * (1.42 + Math.sin(time * 5) * 0.08);
      var ag = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
      ag.addColorStop(0, 'rgba(255, 251, 235, 0.35)');
      ag.addColorStop(0.65, 'rgba(253, 224, 71, 0.18)');
      ag.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TWO_PI);
      ctx.fill();
    }

    drawGroundShadow(ctx, 0, r * 0.90, r * 0.95, r * 0.36, 0.32);

    var dropZ = boss.jumpHeight || 0;
    ctx.save();
    ctx.translate(0, bob - dropZ);
    ctx.rotate(waddle);
    ctx.scale(facing, 1);

    var key = (isPhase2 ? 'naige_p2_' : 'naige_p1_') + Math.round(r);
    var sp = getCachedOffscreen(naigeSpriteCache, key, Math.ceil(r * 1.9), function (gctx) {
      if (isPhase2) renderNaigePhase2ToCtx(gctx, r);
      else renderNaigePhase1ToCtx(gctx, r);
    });
    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.half, -sp.half, sp.half * 2, sp.half * 2);
    }

    // 二阶段施法白羽漂浮点缀
    if (isPhase2 && (boss.castPoseTimer > 0 || boss.state === 'ult_windup')) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      for (var pf = 0; pf < 4; pf++) {
        var ang = time * 2.4 + pf * 1.57;
        ctx.beginPath();
        ctx.ellipse(Math.cos(ang) * r * 1.15, Math.sin(ang) * r * 0.7 - r * 0.2, 6, 2.5, ang, 0, TWO_PI);
        ctx.fill();
      }
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.6, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.0, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    drawFrenzyOverlay(ctx, boss, time);
    ctx.restore();
  }

  /* ========================================================================
     统一 Boss 绘制入口（生肖 Boss / 彩蛋 Boss / 奶鸽 / 终极奶蛙 + 头顶名字与血条）
     ======================================================================== */
  function drawCandy(ctx, candy, time) {
    if (!candyCanvas) {
      candyCanvas = global.document.createElement('canvas');
      candyCanvas.width = 98;
      candyCanvas.height = 62;
      var sprite = candyCanvas.getContext('2d');
      sprite.translate(49, 31);
      for (var side = -1; side <= 1; side += 2) {
        sprite.save();
        sprite.scale(side, 1);
        var wrapper = sprite.createLinearGradient(22, -14, 44, 13);
        wrapper.addColorStop(0, '#FFD69ACC');
        wrapper.addColorStop(0.46, '#F9A5B9ED');
        wrapper.addColorStop(1, '#FFF7D6A0');
        sprite.fillStyle = wrapper;
        sprite.beginPath();
        sprite.moveTo(19, -5);
        sprite.bezierCurveTo(30, -6, 34, -17, 45, -15);
        sprite.quadraticCurveTo(40, 1, 45, 13);
        sprite.quadraticCurveTo(32, 16, 19, 6);
        sprite.closePath();
        sprite.fill();
        sprite.strokeStyle = '#FFF1DBAE';
        sprite.lineWidth = 1.8;
        for (var crease = -1; crease <= 1; crease++) {
          sprite.beginPath();
          sprite.moveTo(22, crease * 2);
          sprite.quadraticCurveTo(32, crease * 4 - 1, 41, crease * 10);
          sprite.stroke();
        }
        sprite.restore();
      }
      sprite.save();
      sprite.beginPath();
      sprite.ellipse(0, 0, 26, 16, 0, 0, TWO_PI);
      sprite.clip();
      sprite.fillStyle = clayGrad(sprite, 0, 0, 31, { hi: '#FFFDF3', mid: '#FFF3BF', warm: '#EBC274', deep: '#C98942' });
      sprite.fillRect(-27, -17, 54, 34);
      sprite.strokeStyle = '#D48B4F';
      sprite.lineWidth = 5;
      for (var stripe = -1; stripe <= 1; stripe++) {
        sprite.beginPath();
        sprite.moveTo(stripe * 16 - 8, 17);
        sprite.quadraticCurveTo(stripe * 16 + 6, 0, stripe * 16 + 11, -17);
        sprite.stroke();
      }
      drawClayGloss(sprite, -6, -8, 14, 3, -0.12, 0.60);
      sprite.restore();
    }
    var pulse = 1 + Math.sin(time * 4 + candy.phase) * 0.12;
    ctx.save();
    ctx.translate(candy.x, candy.y);
    ctx.fillStyle = 'rgba(255, 232, 162, 0.17)';
    ctx.strokeStyle = 'rgba(255, 239, 194, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 4, 25 * pulse, 15 * pulse, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.translate(0, -7 + Math.sin(time * 4 + candy.phase) * 2);
    ctx.rotate(-0.22);
    ctx.drawImage(candyCanvas, -32, -20, 64, 40);
    ctx.restore();
  }

  function drawStinkCloud(ctx, x, y, radius, time, alpha, isAura) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = isAura ? 'rgba(203, 162, 82, 0.20)' : 'rgba(245, 228, 120, 0.23)';
    ctx.strokeStyle = isAura ? 'rgba(235, 198, 111, 0.65)' : 'rgba(245, 228, 120, 0.40)';
    ctx.lineWidth = isAura ? 2.5 : 1.5;
    ctx.beginPath();
    for (var i = 0; i <= 28; i++) {
      var angle = i / 28 * TWO_PI;
      var edge = radius * (0.97 + Math.sin(angle * 7 + time * 3) * 0.03);
      if (i === 0) ctx.moveTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
      else ctx.lineTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 243, 166, 0.51)';
    for (var b = 0; b < 4; b++) {
      var phase = (time * 0.6 + b * 0.39) % 1;
      ctx.beginPath();
      ctx.arc(Math.cos(b * 2.4 + time) * radius * 0.61, Math.sin(b * 2.4) * radius * 0.56 - phase * 9, 2 + phase * 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSmallPoop(ctx, x, y) {
    if (!smallPoopCanvas) {
      smallPoopCanvas = global.document.createElement('canvas');
      smallPoopCanvas.width = smallPoopCanvas.height = 48;
      var sprite = smallPoopCanvas.getContext('2d');
      sprite.translate(24, 23);
      drawGroundShadow(sprite, 0, 15, 18, 6, 0.55);
      sprite.fillStyle = clayGrad(sprite, 0, 0, 21, { hi: '#F5D793', mid: '#C68947', warm: '#9B5729', deep: '#592D20' });
      for (var i = 0; i < 3; i++) {
        sprite.beginPath();
        sprite.ellipse(0, 8 - i * 8, 17 - i * 4.5, 6.8 - i, 0, 0, TWO_PI);
        sprite.fill();
      }
      sprite.fillStyle = '#432820';
      sprite.beginPath();
      sprite.arc(-5, 3, 1.6, 0, TWO_PI);
      sprite.arc(5, 3, 1.6, 0, TWO_PI);
      sprite.fill();
    }
    ctx.drawImage(smallPoopCanvas, x - 18, y - 19, 36, 36);
  }

  function drawMonkeyStaff(ctx, boss) {
    var angle = boss.staffAngle || 0;
    var reach = boss.radius * 2.35;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 225, 113, 0.60)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, reach - 2, angle - 1.35, angle);
    ctx.stroke();
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#AF3725';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(boss.radius * 0.4, 0);
    ctx.lineTo(reach, 0);
    ctx.stroke();
    ctx.strokeStyle = '#FFE267';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(boss.radius * 0.58, 0);
    ctx.lineTo(reach - 7, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawBoss(ctx, boss, time) {
    if (boss.isSleepingFinal || boss.bossCategory === 'sleeping_final') {
      drawSleepingFinalBoss(ctx, {
        bossX: boss.x,
        bossY: boss.y,
        bossRadius: boss.radius || 96
      }, time);
      return;
    }
    if (boss.bossCategory === 'final' || boss.typeId === 'naiwa') {
      drawFinalBoss(ctx, boss, time);
      return;
    }
    if (boss.bossCategory === 'brother') {
      if (boss.brotherId === 'niulai' || boss.typeId === 'niulai') drawBrotherNiulai(ctx, boss, time);
      else drawBrotherDaishu(ctx, boss, time);
      return;
    }
    if (boss.bossCategory === 'mid_naige' || boss.typeId === 'naige') {
      drawMidBossNaige(ctx, boss, time);
      return;
    }

    var x = boss.x;
    var y = boss.y;
    var r = boss.radius || 32;
    var facing = boss.facing || 1;
    var isEaster = (boss.bossCategory === 'easter');
    var flash = boss.hitFlash || 0;

    ctx.save();
    ctx.translate(x, y);

    // 生肖冲锋/飞扑蓄力红光圈
    if (boss.state === 'windup') {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    drawGroundShadow(ctx, 0, r * 0.82, r * 0.92, r * 0.4, 0.34);
    if (boss.typeId === 'monkey') drawMonkeyStaff(ctx, boss);
    if (boss.panicTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 56, 78, ' + (0.60 + Math.sin(time * 23) * 0.29) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.22, r * 1.24, r * 0.69, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.beginPath();
      for (var streak = 0; streak < 3; streak++) {
        var sy = (streak - 1) * r * 0.55;
        ctx.moveTo(-facing * r * 0.70, sy);
        ctx.lineTo(-facing * r * 1.78, sy + 3);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 腾空偏移（例如奶虎飞扑 / 奶兔连跳）
    var jumpZ = boss.jumpHeight || 0;
    ctx.save();
    ctx.translate(0, -jumpZ);

    if (isEaster) {
      drawEasterShape(ctx, boss.typeId, r, time, facing);
    } else {
      drawZodiacShape(ctx, boss.typeId, r, time, facing);
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.6, flash * 4.5) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    drawFrenzyOverlay(ctx, boss, time);

    // 精简头顶细血条（不挂大标签与厚框，保持战斗视野干净）
    var barW = Math.max(46, r * 1.55);
    var barH = 4;
    var barY = -r * 1.12 - jumpZ;
    var hpRatio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));

    ctx.fillStyle = 'rgba(12, 16, 14, 0.56)';
    ctx.fillRect(-barW * 0.5, barY, barW, barH);
    ctx.fillStyle = isEaster ? '#FACC15' : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    ctx.restore();
  }

  /* ========================================================================
     8. 掉落物（绿/蓝/紫/金经验球、红心、磁铁、清屏炸弹、彩蛋神装球）
     ======================================================================== */
  function drawPickup(ctx, item, time) {
    var x = item.x;
    var y = item.y + Math.sin(time * 5 + (item.phase || 0)) * 2.5;
    var kind = item.kind;

    ctx.save();
    ctx.translate(x, y);

    if (kind === 'exp') {
      var cfg = (global.NaiwaConfig && global.NaiwaConfig.EXP.orbs[item.tier]) || {
        radius: 7, color: '#4ade80', glow: '#86efac'
      };
      var r = cfg.radius;
      var g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.35);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.35, cfg.glow);
      g.addColorStop(0.75, cfg.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.35, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 道具底部光晕
    var glowCol = kind === 'heart' ? 'rgba(248, 113, 113, 0.4)'
      : kind === 'medkit' ? 'rgba(74, 222, 128, 0.46)'
      : kind === 'magnet' ? 'rgba(56, 189, 248, 0.42)'
      : kind === 'bomb' ? 'rgba(251, 146, 60, 0.45)'
      : 'rgba(255, 224, 102, 0.55)';
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(0, 0, (kind === 'medkit' ? 22 : 17) + Math.sin(time * 6) * 2, 0, TWO_PI);
    ctx.fill();

    if (kind === 'medkit') {
      // 醒目红十字急救血包：外圈浅绿呼吸环 + 立体白色急救箱 + 鲜红饱满十字
      var medPulse = 0.55 + 0.45 * Math.sin(time * 5.2 + (item.phase || 0));
      ctx.strokeStyle = 'rgba(134, 239, 172, ' + (0.55 + medPulse * 0.4) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 1, 20 + medPulse * 3.5, 0, TWO_PI);
      ctx.stroke();

      // 顶部金属提手
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-5.5, -13.5, 11, 6, 2.5);
      else ctx.rect(-5.5, -13.5, 11, 6);
      ctx.stroke();

      // 白色圆角急救箱主体
      var boxG = ctx.createLinearGradient(-13, -10, 13, 12);
      boxG.addColorStop(0, '#FFFFFF');
      boxG.addColorStop(0.65, '#F1F5F9');
      boxG.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = boxG;
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-13.5, -9.5, 27, 21, 5);
      else ctx.rect(-13.5, -9.5, 27, 21);
      ctx.fill();
      ctx.stroke();

      // 鲜红饱满急救红十字
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-3.2, -5.8, 6.4, 13.6);
      ctx.fillRect(-6.8, -2.2, 13.6, 6.4);

      // 盒面高光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(-10.5, -7.2, 7.5, 2.2);
    } else if (kind === 'heart') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-13, 0, -12, -11, -5, -10);
      ctx.bezierCurveTo(-1, -10, 0, -6, 0, -5);
      ctx.bezierCurveTo(0, -6, 1, -10, 5, -10);
      ctx.bezierCurveTo(12, -11, 13, 0, 0, 9);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(-4.5, -5.5, 2.2, 0, TWO_PI);
      ctx.fill();
    } else if (kind === 'magnet') {
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, -1, 8, Math.PI, 0, false);
      ctx.lineTo(8, 7);
      ctx.moveTo(-8, -1);
      ctx.lineTo(-8, 7);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-10.5, 5, 5, 4);
      ctx.fillRect(5.5, 5, 5, 4);
    } else if (kind === 'bomb') {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, 2, 10, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FDBA74';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(3, -7);
      ctx.quadraticCurveTo(9, -13, 12, -9);
      ctx.stroke();
      ctx.fillStyle = Math.sin(time * 24) > 0 ? '#FEF08A' : '#EF4444';
      ctx.beginPath();
      ctx.arc(12, -9, 3.6, 0, TWO_PI);
      ctx.fill();
    } else if (kind === 'relic') {
      // 彩蛋专属神装黄金光球
      var rg = ctx.createRadialGradient(-3, -3, 2, 0, 0, 15);
      rg.addColorStop(0, '#FFFDF0');
      rg.addColorStop(0.55, '#FFD447');
      rg.addColorStop(1, '#D97706');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, TWO_PI);
      ctx.fill();
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon || '✨', 0, 1);
    }

    ctx.restore();
  }

  /* ========================================================================
     9. Boss 专属特效：环形声波 / 红圈预警(落石&酸液&跳压) / 酸液池 / 敌方弹幕
     ======================================================================== */
  function drawSonicWave(ctx, wave) {
    var progress = Math.max(0, Math.min(1, wave.radius / Math.max(1, wave.maxRadius)));
    var isFrenzy = !!wave.isFrenzyWave;
    var alpha = (1 - progress) * (isFrenzy ? 0.95 : (wave.isPhase2 ? 0.9 : 0.78));
    var mainCol = isFrenzy ? '255, 72, 32' : (wave.isPhase2 ? '255, 56, 96' : '255, 206, 72');
    var innerCol = isFrenzy ? '253, 224, 71' : (wave.isPhase2 ? '255, 212, 71' : '255, 248, 196');

    ctx.save();
    // 主冲击环（三层同心柔和声波，狂暴音波边缘更金红锐利）
    ctx.strokeStyle = 'rgba(' + mainCol + ', ' + alpha + ')';
    ctx.lineWidth = wave.thickness || (wave.isPhase2 ? 12 : 9);
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(' + innerCol + ', ' + (alpha * 0.92) + ')';
    ctx.lineWidth = isFrenzy ? 4 : 3;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, Math.max(2, wave.radius - 7), 0, TWO_PI);
    ctx.stroke();

    if (wave.radius > 24) {
      ctx.strokeStyle = 'rgba(' + mainCol + ', ' + (alpha * 0.40) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius - 18, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTelegraph(ctx, t) {
    var progress = Math.max(0, Math.min(1, 1 - t.timer / Math.max(0.01, t.duration)));
    ctx.save();

    if (t.shape === 'holy_pillar') {
      var hr = t.radius || 75;
      var colG = ctx.createLinearGradient(t.x - hr * 0.7, 0, t.x + hr * 0.7, 0);
      colG.addColorStop(0, 'rgba(254, 240, 138, 0)');
      colG.addColorStop(0.5, 'rgba(255, 253, 232, ' + (0.28 + progress * 0.35).toFixed(2) + ')');
      colG.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = colG;
      ctx.fillRect(t.x - hr * 0.7, t.y - 680, hr * 1.4, 680);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, hr, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(t.x, t.y, hr * (1 - progress * 0.35), 0, TWO_PI);
      ctx.stroke();
    } else if (t.shape === 'line') {
      // 生肖冲锋红色矩形路径预警
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle || 0);
      var len = t.length || 260;
      var w = (t.width || 44);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(0, -w * 0.5, len, w);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.fillRect(0, -w * 0.5, len * progress, w);
      ctx.strokeStyle = t.goldTrim ? '#FFD268' : 'rgba(255, 110, 110, 0.88)';
      ctx.lineWidth = t.goldTrim ? 3 : 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(0, -w * 0.5, len, w);
    } else {
      // 红圈落石 / 酸液雨 / 跳压预警（外虚线警戒圈 + 由中心向外填满的倒计时内圈）
      var r = t.radius || 60;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, r * progress, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 90, 90, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, TWO_PI);
      ctx.stroke();

      // 中心准星
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 224, 160, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(t.x - 6, t.y); ctx.lineTo(t.x + 6, t.y);
      ctx.moveTo(t.x, t.y - 6); ctx.lineTo(t.x, t.y + 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAcidPool(ctx, pool, time) {
    var alpha = Math.min(1, pool.timer / 0.8);
    var r = pool.radius || 54;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pool.x, pool.y);

    var g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    g.addColorStop(0, pool.venomMist ? 'rgba(202, 246, 142, 0.44)' : 'rgba(190, 242, 100, 0.72)');
    g.addColorStop(0.68, pool.venomMist ? 'rgba(128, 200, 81, 0.39)' : 'rgba(101, 163, 13, 0.56)');
    g.addColorStop(1, 'rgba(63, 98, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 沸腾毒泡动画
    for (var i = 0; i < 4; i++) {
      var bt = (time * 1.4 + i * 0.75 + (pool.seed || 0)) % 1;
      var ang = i * 1.6 + (pool.seed || 0);
      var dist = r * (0.22 + (i % 3) * 0.2);
      ctx.strokeStyle = 'rgba(236, 252, 203, ' + (1 - bt) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 3 + bt * 7, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHealZone(ctx, hz, time) {
    var r = hz.radius || 280;
    var fade = Math.max(0, Math.min(1, (hz.timer || 0) / 0.5));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(hz.x, hz.y);

    var hg = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    hg.addColorStop(0, 'rgba(74, 222, 128, 0.14)');
    hg.addColorStop(0.72, 'rgba(250, 204, 21, 0.20)');
    hg.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 旋转圣洁符文外圈
    ctx.save();
    ctx.rotate(time * 1.1);
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.82)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 上升 + 治疗十字粒子
    ctx.fillStyle = '#86EFAC';
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'center';
    for (var i = 0; i < 6; i++) {
      var ang = time * 0.8 + i * (TWO_PI / 6);
      var rad = r * (0.42 + (i % 2) * 0.28);
      var lift = ((time * 28 + i * 19) % 30);
      ctx.fillText('+', Math.cos(ang) * rad, Math.sin(ang) * rad - lift);
    }
    ctx.restore();
  }

  function drawEnemyProjectile(ctx, proj) {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    var r = proj.radius || 7;
    if (proj.arcDuration) {
      drawGroundShadow(ctx, 0, 0, r, r * 0.45, 0.42 - Math.min(0.27, proj.height * 0.003));
      ctx.translate(0, -proj.height);
    }
    if (proj.projKind === 'daishu_rock') {
      ctx.rotate((proj.arcDuration - proj.life) * 8);
      drawGoldenRock(ctx, r);
      ctx.restore();
      return;
    }
    if (proj.projKind === 'basketball') {
      var bSp = getBasketballProjSprite(r);
      var spin = ((proj.x + proj.y) * 0.04) % TWO_PI;
      ctx.rotate(spin);
      if (bSp && bSp.canvas) {
        ctx.drawImage(bSp.canvas, -bSp.half, -bSp.half, bSp.half * 2, bSp.half * 2);
      } else {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (proj.projKind === 'feather') {
      var ang = Math.atan2(proj.vy || 0, proj.vx || 1);
      ctx.rotate(ang);
      ctx.fillStyle = '#FFFDF0';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.45, r * 0.48, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 1.2, 0);
      ctx.lineTo(r * 1.2, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'rock_wave') {
      ctx.rotate(((proj.x + proj.y) * 0.03) % TWO_PI);
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(-r * 0.25, -r * 0.25, r * 0.45, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'tail_blade') {
      var tAng = Math.atan2(proj.vy || 0, proj.vx || 1);
      ctx.rotate(tAng);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-r * 0.3, 0, r * 1.15, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (proj.projKind === 'air_puff') {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.35, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    var col = proj.color || '#A3E635';
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 1, 0, 0, r * 1.4);
    g.addColorStop(0, '#FFFDF0');
    g.addColorStop(0.45, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.4, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     10. 玩家技能与战斗粒子 / 飘字 / 屏幕边缘指示器
     ======================================================================== */
  function getTangyuanSprite() {
    if (tangyuanSpriteCanvas) return tangyuanSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(32, 32);
    var tg = gctx.createRadialGradient(-7, -8, 3, 0, 0, 22);
    tg.addColorStop(0, '#FFFFFF');
    tg.addColorStop(0.65, '#FFFBEB');
    tg.addColorStop(1, '#FDE68A');
    gctx.fillStyle = tg;
    gctx.beginPath();
    gctx.arc(0, 0, 21, 0, TWO_PI);
    gctx.fill();
    // 软萌腮红与弯眼
    gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    gctx.beginPath();
    gctx.ellipse(-10, 4, 4.2, 2.4, 0, 0, TWO_PI);
    gctx.ellipse(10, 4, 4.2, 2.4, 0, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = '#3A240B';
    gctx.beginPath();
    gctx.arc(-6, -2, 2.4, 0, TWO_PI);
    gctx.arc(6, -2, 2.4, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = 'rgba(255,255,255,0.9)';
    gctx.beginPath();
    gctx.arc(-7, -3, 0.9, 0, TWO_PI);
    gctx.arc(5, -3, 0.9, 0, TWO_PI);
    gctx.fill();
    tangyuanSpriteCanvas = c;
    return c;
  }

  function getMochiSprite() {
    if (mochiSpriteCanvas) return mochiSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(32, 32);
    var mg = gctx.createRadialGradient(-6, -8, 4, 0, 0, 26);
    mg.addColorStop(0, '#FFFFFF');
    mg.addColorStop(0.68, '#FEF9C3');
    mg.addColorStop(1, '#FDE047');
    gctx.fillStyle = mg;
    gctx.beginPath();
    if (gctx.roundRect) {
      gctx.roundRect(-22, -16, 44, 32, 11);
    } else {
      gctx.rect(-22, -16, 44, 32);
    }
    gctx.fill();
    // 两条微焦烤痕
    gctx.fillStyle = 'rgba(180, 83, 9, 0.55)';
    gctx.fillRect(-12, -14, 5, 28);
    gctx.fillRect(7, -14, 5, 28);
    // 可爱高光点
    gctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    gctx.beginPath();
    gctx.ellipse(-10, -8, 5, 2.6, -0.3, 0, TWO_PI);
    gctx.fill();
    mochiSpriteCanvas = c;
    return c;
  }

  function getCloudSprite() {
    if (cloudSpriteCanvas) return cloudSpriteCanvas;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = 80;
    c.height = 52;
    var gctx = c.getContext('2d');
    if (!gctx) return null;
    gctx.translate(40, 28);
    var cg = gctx.createLinearGradient(0, -18, 0, 14);
    cg.addColorStop(0, '#E0F2FE');
    cg.addColorStop(1, '#64748B');
    gctx.fillStyle = cg;
    gctx.beginPath();
    gctx.arc(-16, 2, 12, 0, TWO_PI);
    gctx.arc(0, -4, 15, 0, TWO_PI);
    gctx.arc(16, 2, 12, 0, TWO_PI);
    gctx.fill();
    // 软萌鼓脸表情
    gctx.fillStyle = '#0F172A';
    gctx.beginPath();
    gctx.arc(-6, 1, 2.1, 0, TWO_PI);
    gctx.arc(6, 1, 2.1, 0, TWO_PI);
    gctx.fill();
    gctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    gctx.beginPath();
    gctx.arc(-11, 5, 2.8, 0, TWO_PI);
    gctx.arc(11, 5, 2.8, 0, TWO_PI);
    gctx.fill();
    cloudSpriteCanvas = c;
    return c;
  }

  function drawTrueBattleVignette(ctx, viewW, viewH, time) {
    if (!trueBattleVignetteCanvas && typeof document !== 'undefined') {
      var tc = document.createElement('canvas');
      tc.width = 256;
      tc.height = 256;
      var tctx = tc.getContext('2d');
      if (tctx) {
        var tg = tctx.createRadialGradient(128, 128, 78, 128, 128, 148);
        tg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        tg.addColorStop(0.72, 'rgba(180, 35, 24, 0.24)');
        tg.addColorStop(0.90, 'rgba(217, 119, 6, 0.42)');
        tg.addColorStop(1, 'rgba(153, 27, 27, 0.62)');
        tctx.fillStyle = tg;
        tctx.fillRect(0, 0, 256, 256);
        trueBattleVignetteCanvas = tc;
      }
    }
    if (!trueBattleVignetteCanvas) return;
    var pulse = 0.55 + Math.sin(time * 5.2) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.drawImage(trueBattleVignetteCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  function drawPhase2Vignette(ctx, viewW, viewH, time, intensity) {
    if (!phase2VignetteCanvas && typeof document !== 'undefined') {
      var vc = document.createElement('canvas');
      vc.width = 256;
      vc.height = 256;
      var vctx = vc.getContext('2d');
      if (vctx) {
        var vg = vctx.createRadialGradient(128, 128, 56, 128, 128, 146);
        vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vg.addColorStop(0.58, 'rgba(136, 19, 55, 0.36)');
        vg.addColorStop(0.84, 'rgba(88, 28, 135, 0.72)');
        vg.addColorStop(1, 'rgba(69, 10, 10, 0.92)');
        vctx.fillStyle = vg;
        vctx.fillRect(0, 0, 256, 256);
        phase2VignetteCanvas = vc;
      }
    }
    if (!phase2VignetteCanvas) return;
    var pulse = 0.62 + Math.sin(time * 4.5) * 0.22;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, Math.min(0.95, (intensity || 1) * pulse));
    ctx.drawImage(phase2VignetteCanvas, 0, 0, viewW, viewH);
    ctx.restore();
  }

  function drawPlayerSkillEffects(ctx, player, skillState, time) {
    if (!skillState) return;

    // 1) 滚烫芝士泡 (flame_ring)：拉丝暖橘芝士熔岩环 + 起伏 Q 弹芝士泡泡
    if (skillState.flameRing && skillState.flameRing.active) {
      var fr = skillState.flameRing;
      ctx.save();
      ctx.translate(player.x, player.y);
      var fg = ctx.createRadialGradient(0, 0, fr.radius * 0.42, 0, 0, fr.radius);
      fg.addColorStop(0, 'rgba(253, 224, 71, 0)');
      fg.addColorStop(0.68, 'rgba(251, 146, 60, 0.22)');
      fg.addColorStop(0.92, 'rgba(245, 158, 11, 0.52)');
      fg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.82)';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([12, 10]);
      ctx.rotate(time * 2.1);
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius - 3, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      // 环绕冒泡芝士点
      ctx.fillStyle = '#FEF08A';
      for (var fb = 0; fb < 6; fb++) {
        var bAng = (TWO_PI / 6) * fb + time * 1.4;
        var br = 4.2 + Math.sin(time * 8 + fb) * 1.8;
        ctx.beginPath();
        ctx.arc(Math.cos(bAng) * (fr.radius - 6), Math.sin(bAng) * (fr.radius - 6), Math.max(2, br), 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2) QQ 弹力珍珠 · 冰沙奶茶减速涡流 (blizzard)
    var blizzards = skillState.blizzards || [];
    for (var bi = 0; bi < blizzards.length; bi++) {
      var bz = blizzards[bi];
      var ba = Math.min(1, bz.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = ba;
      ctx.translate(bz.x, bz.y);
      var bg = ctx.createRadialGradient(0, 0, 8, 0, 0, bz.radius);
      bg.addColorStop(0, 'rgba(254, 243, 199, 0.48)');
      bg.addColorStop(0.65, 'rgba(217, 119, 6, 0.25)');
      bg.addColorStop(1, 'rgba(180, 83, 9, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, TWO_PI);
      ctx.fill();

      ctx.rotate(time * 3.8 + bi);
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.78)';
      ctx.lineWidth = 2.4;
      for (var arm = 0; arm < 3; arm++) {
        ctx.rotate(TWO_PI / 3);
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.54, 0, Math.PI * 0.72);
        ctx.stroke();
      }
      // 奶茶冰沙内浮游黑糖珍珠与小冰块
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(bz.radius * 0.35, 0, 4.5, 0, TWO_PI);
      ctx.arc(-bz.radius * 0.25, bz.radius * 0.28, 4, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 3) 护体小汤圆 (orbit_blade) — 软萌圆糯米球 + 奶油拖尾弧
    var blades = skillState.orbitBlades || [];
    var tySpr = getTangyuanSprite();
    for (var oi = 0; oi < blades.length; oi++) {
      var bl = blades[oi];
      ctx.save();
      // 奶油拖尾弧
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.42)';
      ctx.lineWidth = bl.size * 0.46;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(player.x, player.y, bl.orbitRadius, bl.angle - 0.58, bl.angle);
      ctx.stroke();

      ctx.translate(bl.x, bl.y);
      var sz = bl.size || 24;
      if (tySpr) {
        ctx.drawImage(tySpr, -sz * 0.78, -sz * 0.78, sz * 1.56, sz * 1.56);
      } else {
        ctx.fillStyle = '#FFFBEB';
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.55, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3.5) 巨无霸棒棒糖挥拍 (gale_slash) — 糖果色圆润扇面 + 星星碎屑
    var slashArcs = skillState.slashArcs || [];
    for (var si = 0; si < slashArcs.length; si++) {
      var sa = slashArcs[si];
      var maxT = Math.max(0.05, sa.maxTimer || 0.24);
      var prog = Math.max(0, Math.min(1, 1 - (sa.timer / maxT)));
      var fade = Math.pow(1 - prog, 1.35);
      var range = sa.range || 120;
      var arcRad = sa.arcRad || (Math.PI * 0.78);
      var halfArc = arcRad * 0.5;
      var sweepDir = sa.sweepDir === -1 ? -1 : 1;

      var leadFrac = Math.min(1, prog * 2.15);
      var trailFrac = Math.max(0, prog * 1.15 - 0.15);
      var aStart, aEnd;
      if (sweepDir > 0) {
        aStart = sa.angle - halfArc + trailFrac * arcRad;
        aEnd = sa.angle - halfArc + leadFrac * arcRad;
      } else {
        aEnd = sa.angle + halfArc - trailFrac * arcRad;
        aStart = sa.angle + halfArc - leadFrac * arcRad;
      }
      if (aEnd <= aStart + 0.02) continue;

      var innerR = range * (0.34 + prog * 0.18);
      var outerR = range * (0.94 + prog * 0.10);
      var midR = (innerR + outerR) * 0.52;

      ctx.save();
      ctx.translate(sa.x, sa.y);

      // (a) 糖果色圆润大扇面（草莓粉→柠檬黄→薄荷白）
      ctx.globalAlpha = fade * 0.48;
      var sg = ctx.createRadialGradient(0, 0, innerR * 0.82, 0, 0, outerR * 1.04);
      sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sg.addColorStop(0.50, '#F472B6');
      sg.addColorStop(0.82, '#FDE047');
      sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, aStart, aEnd, false);
      ctx.arc(0, 0, innerR, aEnd, aStart, true);
      ctx.closePath();
      ctx.fill();

      // (b) 饱满圆角糖果挥拍弧刃
      var bladeSteps = 12;
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = sa.isFinisher ? '#FDE047' : '#F9A8D4';
      ctx.beginPath();
      for (var bs = 0; bs <= bladeSteps; bs++) {
        var f = bs / bladeSteps;
        var ang = aStart + (aEnd - aStart) * f;
        var taper = Math.sin(f * Math.PI);
        var radOut = outerR - (1 - taper) * (outerR - innerR) * 0.22;
        var ox = Math.cos(ang) * radOut;
        var oy = Math.sin(ang) * radOut;
        if (bs === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      for (var bs2 = bladeSteps; bs2 >= 0; bs2--) {
        var f2 = bs2 / bladeSteps;
        var ang2 = aStart + (aEnd - aStart) * f2;
        var taper2 = Math.sin(f2 * Math.PI);
        var thick = (outerR - innerR) * (sa.isFinisher ? 0.50 : 0.42) * Math.pow(taper2, 0.72);
        var radIn = Math.max(innerR * 0.7, outerR - thick);
        ctx.lineTo(Math.cos(ang2) * radIn, Math.sin(ang2) * radIn);
      }
      ctx.closePath();
      ctx.fill();

      // (c) 奶白高光糖霜弧线 + 前缘棒棒糖旋涡头
      ctx.globalAlpha = fade * 0.96;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = (sa.isFinisher ? 5.2 : 3.8) * (1 - prog * 0.42);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.92, aStart + (aEnd - aStart) * 0.08, aEnd - (aEnd - aStart) * 0.04);
      ctx.stroke();

      var tipAng = sweepDir > 0 ? aEnd : aStart;
      var tipX = Math.cos(tipAng) * (midR * 1.15);
      var tipY = Math.sin(tipAng) * (midR * 1.15);
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.arc(tipX, tipY, (sa.isFinisher ? 11 : 8.5) * (1 - prog * 0.3), 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tipX, tipY, (sa.isFinisher ? 6 : 4.5) * (1 - prog * 0.3), 0, Math.PI * 1.4);
      ctx.stroke();

      ctx.restore();
    }

    // 4) Q 弹爆打年糕 (boomerang) — 胖乎乎微焦烤年糕 + 弹性压扁形变
    var projs = skillState.projectiles || [];
    var mochiSpr = getMochiSprite();
    for (var pi = 0; pi < projs.length; pi++) {
      var p = projs[pi];
      if (p.kind !== 'boomerang') continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 13 + pi);
      if (p.squashTimer > 0) {
        var sqM = Math.sin((p.squashTimer / 0.22) * Math.PI) * 0.32;
        ctx.scale(1 + sqM, 1 - sqM * 0.65);
      }
      var s = p.size || 22;
      if (mochiSpr) {
        ctx.drawImage(mochiSpr, -s * 0.95, -s * 0.95, s * 1.9, s * 1.9);
      } else {
        ctx.fillStyle = '#FEF9C3';
        ctx.fillRect(-s * 0.6, -s * 0.4, s * 1.2, s * 0.8);
      }
      ctx.restore();
    }

    // 5) 奶云小闪电 (thunder_strike) — Q 版小乌云 + 明黄可爱闪电
    var bolts = skillState.thunderBolts || [];
    var cloudSpr = getCloudSprite();
    for (var ti = 0; ti < bolts.length; ti++) {
      var bolt = bolts[ti];
      var bMax = bolt.maxTimer || 0.42;
      var alpha = Math.max(0, Math.min(1, bolt.timer / Math.max(0.1, bMax * 0.65)));
      ctx.save();
      ctx.globalAlpha = alpha;
      // 地面电流爆炸圈
      var tg = ctx.createRadialGradient(bolt.x, bolt.y, 4, bolt.x, bolt.y, bolt.radius);
      tg.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      tg.addColorStop(0.55, 'rgba(250, 204, 21, 0.46)');
      tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, bolt.radius, 0, TWO_PI);
      ctx.fill();

      // 明黄卡通闪电柱（从 Q 版奶云劈下）
      var cloudY = bolt.y - 110;
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bolt.x + 4, cloudY + 12);
      ctx.lineTo(bolt.x - 12, cloudY + 42);
      ctx.lineTo(bolt.x + 10, cloudY + 62);
      ctx.lineTo(bolt.x - 8, cloudY + 86);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 悬浮 Q 版小乌云
      if (cloudSpr) {
        ctx.drawImage(cloudSpr, bolt.x - 38, cloudY - 24, 76, 50);
      }
      ctx.restore();
    }
  }

  function drawParticle(ctx, p) {
    var alpha = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    if (p.kind === 'leaf') {
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color || '#65C449';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size || 5, (p.size || 5) * 0.45, 0, 0, TWO_PI);
      ctx.fill();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color || '#FFD447';
      ctx.lineWidth = p.lineWidth || 4;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius || 20, 0, TWO_PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color || '#FFF3B0';
      ctx.beginPath();
      ctx.arc(0, 0, p.size || 3.5, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingText(ctx, ft) {
    var alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife * 0.45)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = (ft.crit ? '900 18px ' : '800 14px ') + '"PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12, 16, 12, 0.85)';
    ctx.fillText(ft.text, ft.x + 1.2, ft.y + 1.2);
    ctx.fillStyle = ft.color || '#FFFFFF';
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  /* ========================================================================
     11. 屏幕边缘方向指示器 & 右上角小地图专属标记叠加（奶蛙领地 + 急救血包）
     ======================================================================== */
  var minimapOverlayQueued = false;
  var minimapOverlayTime = 0;

  function drawMinimapSkull(mCtx, x, y) {
    mCtx.save();
    mCtx.translate(x, y);
    // 迷你骷髅颅骨与下颌
    mCtx.fillStyle = '#F5D0FE';
    mCtx.beginPath();
    mCtx.arc(0, -1.1, 3.3, 0, TWO_PI);
    mCtx.fill();
    mCtx.fillRect(-1.9, 1.3, 3.8, 2.2);

    // 暗红/紫黑描边
    mCtx.strokeStyle = '#581C87';
    mCtx.lineWidth = 0.8;
    mCtx.beginPath();
    mCtx.arc(0, -1.1, 3.3, 0, TWO_PI);
    mCtx.stroke();

    // 双黑眼窝与鼻孔
    mCtx.fillStyle = '#3B0764';
    mCtx.beginPath();
    mCtx.arc(-1.25, -1.1, 0.95, 0, TWO_PI);
    mCtx.arc(1.25, -1.1, 0.95, 0, TWO_PI);
    mCtx.fill();
    mCtx.fillRect(-0.4, 0.3, 0.8, 0.9);
    mCtx.restore();
  }

  function drawMinimapExtras(mCtx, mw, mh, worldW, worldH, time) {
    if (!mCtx || mw <= 0 || mh <= 0) return;
    var W = global.NaiwaWorld;
    if (!W) return;

    var pulse = 0.5 + 0.5 * Math.sin((time || 0) * 4.2);

    // 1) 标出「大笑奶蛙领地」：醒目紫红/暗红大圆环 + 中心迷你骷髅头
    var terr = W.getBossTerritory ? W.getBossTerritory() : null;
    if (terr) {
      var tx = Math.max(8, Math.min(mw - 8, (terr.x / worldW) * mw));
      var ty = Math.max(8, Math.min(mh - 8, (terr.y / worldH) * mh));
      var tr = Math.max(9.5, (terr.radius / worldW) * mw);

      mCtx.save();
      // 领地紫红暗域底色
      mCtx.fillStyle = 'rgba(147, 51, 234, ' + (0.24 + pulse * 0.14) + ')';
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr, 0, TWO_PI);
      mCtx.fill();

      // 外圈暗红/紫红双层警戒大圆环
      mCtx.strokeStyle = 'rgba(192, 38, 211, ' + (0.78 + pulse * 0.22) + ')';
      mCtx.lineWidth = 2.0;
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr, 0, TWO_PI);
      mCtx.stroke();

      mCtx.strokeStyle = 'rgba(220, 38, 38, ' + (0.55 + pulse * 0.35) + ')';
      mCtx.lineWidth = 1.2;
      mCtx.beginPath();
      mCtx.arc(tx, ty, tr + 2.2 + pulse * 1.4, 0, TWO_PI);
      mCtx.stroke();

      // 领地中心迷你骷髅图标
      drawMinimapSkull(mCtx, tx, ty);
      mCtx.restore();
    }

    // 2) 标出地图上随机刷新的急救血包：醒目浅绿十字
    var medkits = W.getActiveMedkits ? W.getActiveMedkits() : [];
    for (var mi = 0; mi < medkits.length; mi++) {
      var mk = medkits[mi];
      if (!mk || !mk.active) continue;
      var mx = Math.max(4, Math.min(mw - 4, (mk.x / worldW) * mw));
      var my = Math.max(4, Math.min(mh - 4, (mk.y / worldH) * mh));

      mCtx.save();
      // 柔和浅绿底晕
      mCtx.fillStyle = 'rgba(74, 222, 128, ' + (0.28 + pulse * 0.22) + ')';
      mCtx.beginPath();
      mCtx.arc(mx, my, 4.8, 0, TWO_PI);
      mCtx.fill();

      // 深绿底衬提升辨识度
      mCtx.fillStyle = '#064E3B';
      mCtx.fillRect(mx - 1.6, my - 3.9, 3.2, 7.8);
      mCtx.fillRect(mx - 3.9, my - 1.6, 7.8, 3.2);

      // 浅绿急救十字
      mCtx.fillStyle = '#86EFAC';
      mCtx.fillRect(mx - 1.0, my - 3.2, 2.0, 6.4);
      mCtx.fillRect(mx - 3.2, my - 1.0, 6.4, 2.0);
      mCtx.restore();
    }

    // 3) 标出未开启的铜/银/金宝箱：醒目带框宝箱小方块图标
    var chests = W.getActiveChests ? W.getActiveChests() : (W.getChests ? W.getChests() : []);
    for (var ci = 0; ci < chests.length; ci++) {
      var ch = chests[ci];
      if (!ch || ch.opened || ch.dead || ch.active === false) continue;
      var cx = Math.max(5, Math.min(mw - 5, (ch.x / worldW) * mw));
      var cy = Math.max(5, Math.min(mh - 5, (ch.y / worldH) * mh));
      var cTier = ch.tierId || (typeof ch.tier === 'string' ? ch.tier : (ch.tier && ch.tier.id)) || 'bronze';
      var fillC = cTier === 'gold' ? '#FACC15' : (cTier === 'silver' ? '#E2E8F0' : '#D97706');
      var strokeC = cTier === 'gold' ? '#713F12' : (cTier === 'silver' ? '#1E293B' : '#451A03');
      var haloC = cTier === 'gold'
        ? 'rgba(250, 204, 21, ' + (0.28 + pulse * 0.24) + ')'
        : (cTier === 'silver'
          ? 'rgba(226, 232, 240, ' + (0.24 + pulse * 0.20) + ')'
          : 'rgba(217, 119, 6, ' + (0.24 + pulse * 0.18) + ')');

      mCtx.save();
      // 底层微光晕便于扫图发现
      mCtx.fillStyle = haloC;
      mCtx.beginPath();
      mCtx.arc(cx, cy, 5.2, 0, TWO_PI);
      mCtx.fill();

      // 宝箱小方块本体
      mCtx.fillStyle = fillC;
      mCtx.strokeStyle = strokeC;
      mCtx.lineWidth = 1.15;
      mCtx.fillRect(cx - 3.3, cy - 2.6, 6.6, 5.2);
      mCtx.strokeRect(cx - 3.3, cy - 2.6, 6.6, 5.2);

      // 宝箱盖中缝线与中心亮扣
      mCtx.fillStyle = strokeC;
      mCtx.fillRect(cx - 3.0, cy - 0.5, 6.0, 1.0);
      mCtx.fillStyle = '#FFFFFF';
      mCtx.fillRect(cx - 0.9, cy - 1.1, 1.8, 2.2);
      mCtx.restore();
    }
  }

  function scheduleMinimapOverlay(time) {
    minimapOverlayTime = time || 0;
    if (minimapOverlayQueued) return;
    minimapOverlayQueued = true;
    var flush = function () {
      minimapOverlayQueued = false;
      if (!global.document) return;
      var mc = global.document.getElementById('minimapCanvas');
      if (!mc || !mc.getContext) return;
      var mCtx = mc.getContext('2d');
      if (!mCtx) return;

      var dpr = Math.min(2, global.devicePixelRatio || 1);
      var mw = mc.width / dpr;
      var mh = mc.height / dpr;
      if (mw <= 0 || mh <= 0) return;

      var W = global.NaiwaWorld;
      var dims = W && W.getDimensions ? W.getDimensions() : { width: 6000, height: 6000 };
      mCtx.save();
      mCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMinimapExtras(mCtx, mw, mh, dims.width || 6000, dims.height || 6000, minimapOverlayTime);
      mCtx.restore();
    };
    if (typeof global.queueMicrotask === 'function') {
      global.queueMicrotask(flush);
    } else if (typeof Promise === 'function') {
      Promise.resolve().then(flush);
    }
  }

  function drawOffscreenIndicators(ctx, bosses, camX, camY, viewW, viewH, time) {
    // 同帧同步叠画小地图上的「奶蛙领地」与「急救血包」标记（在 game.js renderMinimap 后立即执行）
    scheduleMinimapOverlay(time);

    if (!bosses || !bosses.length) return;
    var padX = 42;
    var padY = 86;
    var cx = viewW * 0.5;
    var cy = viewH * 0.5;

    for (var i = 0; i < bosses.length; i++) {
      var b = bosses[i];
      if (!b || b.dead) continue;
      var sx = b.x - camX;
      var sy = b.y - camY;
      if (sx >= 24 && sx <= viewW - 24 && sy >= 24 && sy <= viewH - 24) continue;

      var dx = sx - cx;
      var dy = sy - cy;
      var angle = Math.atan2(dy, dx);
      var maxHalfW = cx - padX;
      var maxHalfH = cy - padY;
      var scale = Math.min(
        Math.abs(maxHalfW / (dx || 0.001)),
        Math.abs(maxHalfH / (dy || 0.001))
      );
      var ix = cx + dx * scale;
      var iy = cy + dy * scale;

      var isEaster = (b.bossCategory === 'easter');
      var isFinal = (b.bossCategory === 'final');
      var isBrother = (b.bossCategory === 'brother');
      var isCandy = (b.bossCategory === 'candy');
      var pulse = 1 + Math.sin(time * (isFinal || isBrother ? 10 : 6)) * 0.08;
      var distM = Math.round(Math.hypot(dx, dy) / 28);

      ctx.save();
      ctx.translate(ix, iy);

      // 小巧半透明脉冲方向胶囊提示（绝不遮挡主视野）
      var labelPrefix = isCandy ? '🍬奶糖' : (isBrother ? ((b.brotherId === 'niulai' ? '🐂' : '🦘') + b.shortName + '来袭') : (b.shortName || 'Boss').slice(0, 4));
      var pillW = isBrother ? 72 : (isCandy ? 56 : 52);
      var pillH = 22;

      ctx.fillStyle = isCandy ? 'rgba(66, 32, 6, 0.82)' : (isEaster ? 'rgba(42, 30, 8, 0.72)' : (isBrother ? 'rgba(45, 20, 8, 0.78)' : 'rgba(24, 14, 18, 0.72)'));
      ctx.strokeStyle = isCandy ? '#FDE047' : (isEaster ? '#FACC15' : (isBrother ? '#FB923C' : (isFinal ? '#FF2A5F' : '#F87171')));
      ctx.lineWidth = isFinal || isBrother || isCandy ? 2 : 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH, 11);
      else ctx.rect(-pillW * 0.5, -pillH * 0.5, pillW, pillH);
      ctx.fill();
      ctx.stroke();

      // 外侧指向箭头
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = isCandy ? '#FDE047' : (isEaster ? '#FDE047' : (isBrother ? '#FACC15' : (isFinal ? '#FF2A5F' : '#F87171')));
      ctx.beginPath();
      ctx.moveTo((pillW * 0.5 + 9) * pulse, 0);
      ctx.lineTo((pillW * 0.5 + 1) * pulse, -5.5);
      ctx.lineTo((pillW * 0.5 + 1) * pulse, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isCandy || isEaster || isBrother ? '#FEF08A' : '#FEE2E2';
      ctx.fillText(labelPrefix + ' ' + distM + 'm', 0, 0.5);

      ctx.restore();
    }
  }

  global.NaiwaRenderer = {
    drawBackground: drawBackground,
    drawBossTerritory: drawBossTerritory,
    drawTallGrass: drawTallGrass,
    drawTree: drawTree,
    drawRock: drawRock,
    drawMonolith: drawMonolith,
    drawChest: drawChest,
    drawPlayer: drawPlayer,
    drawVictoryLaughingStickman: drawVictoryLaughingStickman,
    drawMinion: drawMinion,
    drawBoss: drawBoss,
    drawBrotherNiulai: drawBrotherNiulai,
    drawBrotherDaishu: drawBrotherDaishu,
    drawFinalBoss: drawFinalBoss,
    drawSleepingFinalBoss: drawSleepingFinalBoss,
    drawPickup: drawPickup,
    drawSonicWave: drawSonicWave,
    drawTelegraph: drawTelegraph,
    drawAcidPool: drawAcidPool,
    drawHealZone: drawHealZone,
    drawEnemyProjectile: drawEnemyProjectile,
    drawStinkCloud: drawStinkCloud,
    drawSmallPoop: drawSmallPoop,
    drawBrotherSoul: drawBrotherSoul,
    drawExplosiveWarning: drawExplosiveWarning,
    drawCandy: drawCandy,
    drawPlayerSkillEffects: drawPlayerSkillEffects,
    drawPhase2Vignette: drawPhase2Vignette,
    drawTrueBattleVignette: drawTrueBattleVignette,
    getMinionCacheSize: getMinionCacheSize,
    drawParticle: drawParticle,
    drawFloatingText: drawFloatingText,
    drawOffscreenIndicators: drawOffscreenIndicators
  };
})(window);
