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
  function drawBackground(ctx, camX, camY, viewW, viewH, worldW, worldH, time) {
    ctx.fillStyle = '#538C3D';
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

        // 确定性哈希，制造自然草坪色块与小草细节
        var h = Math.abs((col * 73856093) ^ (row * 19349663)) % 1000;

        if ((row + col) % 2 === 0) {
          ctx.fillStyle = 'rgba(98, 162, 68, 0.24)';
          ctx.fillRect(sx, sy, tile, tile);
        }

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

  /* ========================================================================
     3. 极简黑色线条火柴人主角（带奔跑动画、受击闪白、蛋壳护盾与头顶血条）
     ======================================================================== */
  function drawPlayer(ctx, player, time) {
    var x = player.x;
    var y = player.y;
    var moving = !!player.isMoving;
    var facing = player.facing || 1;
    var invuln = player.invulnTimer || 0;
    var hitFlash = player.hitFlash || 0;
    var walk = moving ? (player.walkPhase || time * 13) : 0;

    ctx.save();
    ctx.translate(x, y);

    // 无敌帧半透明微闪
    if (invuln > 0 && Math.floor(time * 20) % 2 === 0 && hitFlash <= 0) {
      ctx.globalAlpha = 0.55;
    }

    // 奶蛋神装免伤护盾光环
    if (player.hasShield) {
      ctx.save();
      var pulse = 1 + Math.sin(time * 5) * 0.05;
      var sg = ctx.createRadialGradient(0, -8, 12, 0, -8, 32 * pulse);
      sg.addColorStop(0, 'rgba(255, 248, 196, 0.06)');
      sg.addColorStop(0.75, 'rgba(255, 224, 102, 0.22)');
      sg.addColorStop(1, 'rgba(255, 240, 140, 0.68)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, -8, 32 * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    drawGroundShadow(ctx, 0, 14, 13, 5.5, 0.34);

    var bob = moving ? Math.abs(Math.sin(walk)) * -3.5 : Math.sin(time * 3.5) * 1.1;
    var lean = moving ? facing * 0.14 : 0;

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    var strokeColor = hitFlash > 0 ? '#FFFFFF' : '#111115';
    var headFill = hitFlash > 0 ? '#FFFFFF' : '#111115';

    // 奔跑四肢摆动角度
    var legSwing = moving ? Math.sin(walk) * 9.5 : 3.5;
    var armSwing = moving ? Math.sin(walk + Math.PI) * 7.5 : 2.5;

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3.2;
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

    // 后手（持副手短刃）
    var backHandX = -facing * (8 + armSwing * 0.45);
    var backHandY = -4 + Math.abs(armSwing) * 0.25;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(backHandX, backHandY);
    ctx.stroke();

    // 前手（持青光长剑）
    var frontHandX = facing * (10 - armSwing * 0.4);
    var frontHandY = -6 + armSwing * 0.2;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(frontHandX, frontHandY);
    ctx.stroke();

    // 极简青光手剑（呼应概念图中的火柴人持剑）
    ctx.save();
    ctx.strokeStyle = hitFlash > 0 ? '#FFFFFF' : '#38BDF8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(frontHandX, frontHandY);
    ctx.lineTo(frontHandX + facing * 11, frontHandY - 9);
    ctx.stroke();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(frontHandX + facing * 2, frontHandY - 1.5);
    ctx.lineTo(frontHandX + facing * 10, frontHandY - 8.2);
    ctx.stroke();
    ctx.restore();

    // 极简圆形头部
    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(0, -19.5, 6.4, 0, TWO_PI);
    ctx.fill();

    // 受击闪白外光晕
    if (hitFlash > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -8, 19, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();

    // 角色上方迷你绿色生命条（与概念图一致）
    var hpRatio = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp)));
    var barW = 38;
    var barH = 5;
    var barY = -36;
    ctx.fillStyle = 'rgba(12, 18, 14, 0.72)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = hpRatio > 0.5 ? '#4ADE80' : hpRatio > 0.25 ? '#FACC15' : '#EF4444';
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

    ctx.restore();
  }

  /* ========================================================================
     4. 5 种小兵（黏液怪 / 多足虫 / 投掷怪 / 飞行甲虫 / 自爆蜂）
        同时完整映射 config.js 的 id：slime, ant, mantis, beetle, fly
     ======================================================================== */
  function drawMinion(ctx, e, time) {
    var x = e.x;
    var y = e.y;
    var r = e.radius || 13;
    var phase = (e.animPhase || 0) + time * 8;
    var facing = (e.vx || 0) < -2 ? -1 : 1;
    var flash = e.hitFlash || 0;
    var slowed = (e.slowTimer || 0) > 0;
    var type = e.kind || e.typeId || 'slime';

    ctx.save();
    ctx.translate(x, y);

    drawGroundShadow(ctx, 0, r * 0.65, r * 0.9, r * 0.42, 0.28);

    if (type === 'slime') {
      // 1) 黏液怪：果冻感半透明翠绿软泥
      var sqX = 1 + Math.sin(phase) * 0.12;
      var sqY = 1 - Math.sin(phase) * 0.12;
      ctx.scale(sqX, sqY);
      var sg = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.1);
      sg.addColorStop(0, flash > 0 ? '#FFFFFF' : (slowed ? '#BAE6FD' : '#B7F88D'));
      sg.addColorStop(0.55, flash > 0 ? '#FFFFFF' : (slowed ? '#38BDF8' : '#4ADE80'));
      sg.addColorStop(1, flash > 0 ? '#E2E8F0' : (slowed ? '#0369A1' : '#15803D'));
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-r, r * 0.45);
      ctx.quadraticCurveTo(-r * 1.05, -r * 0.78, 0, -r * 0.86);
      ctx.quadraticCurveTo(r * 1.05, -r * 0.78, r, r * 0.45);
      ctx.quadraticCurveTo(0, r * 0.72, -r, r * 0.45);
      ctx.closePath();
      ctx.fill();
      drawClayGloss(ctx, -r * 0.3, -r * 0.38, r * 0.28, r * 0.14, -0.4, 0.5);
      ctx.fillStyle = '#142616';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.08, 2.2, 0, TWO_PI);
      ctx.arc(r * 0.28, -r * 0.08, 2.2, 0, TWO_PI);
      ctx.fill();

    } else if (type === 'ant' || type === 'centipede') {
      // 2) 多足虫（黑工蚁/多节爬虫）
      ctx.scale(facing, 1);
      var wiggle = Math.sin(phase * 1.3) * 2.5;
      // 6 条快速摆动的细足
      ctx.strokeStyle = flash > 0 ? '#FFFFFF' : '#26262C';
      ctx.lineWidth = 1.6;
      for (var li = -1; li <= 1; li++) {
        var legOff = Math.sin(phase * 1.6 + li * 1.8) * 3.2;
        ctx.beginPath();
        ctx.moveTo(li * 4.5, 0);
        ctx.lineTo(li * 4.5 + legOff, r * 0.82);
        ctx.moveTo(li * 4.5, 0);
        ctx.lineTo(li * 4.5 - legOff, -r * 0.75);
        ctx.stroke();
      }
      var segCol = flash > 0 ? '#FFFFFF' : (slowed ? '#38BDF8' : '#312E38');
      ctx.fillStyle = segCol;
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, wiggle * 0.3, r * 0.48, r * 0.38, 0, 0, TWO_PI);
      ctx.ellipse(0, 0, r * 0.42, r * 0.34, 0, 0, TWO_PI);
      ctx.ellipse(r * 0.52, -wiggle * 0.2, r * 0.38, r * 0.34, 0, 0, TWO_PI);
      ctx.fill();
      // 小触角与红眼
      ctx.strokeStyle = segCol;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, -2);
      ctx.lineTo(r * 1.15, -6);
      ctx.moveTo(r * 0.78, 2);
      ctx.lineTo(r * 1.15, 6);
      ctx.stroke();
      ctx.fillStyle = '#F87171';
      ctx.beginPath();
      ctx.arc(r * 0.64, -2, 1.6, 0, TWO_PI);
      ctx.arc(r * 0.64, 2, 1.6, 0, TWO_PI);
      ctx.fill();

    } else if (type === 'fly' || type === 'bee' || type === 'bomber') {
      // 3) 自爆蜂 / 嗡嗡小蝇：高速振翅 + 闪烁警示黄黑腹囊
      var hoverY = Math.sin(phase * 1.5) * 4 - 5;
      ctx.translate(0, hoverY);
      ctx.scale(facing, 1);
      var wingAngle = Math.sin(phase * 4.2) * 0.55;

      // 半透明双翅
      ctx.fillStyle = 'rgba(232, 246, 255, 0.72)';
      ctx.save();
      ctx.rotate(-0.4 + wingAngle);
      ctx.beginPath();
      ctx.ellipse(-2, -r * 0.65, r * 0.55, r * 0.28, -0.3, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.rotate(0.25 - wingAngle);
      ctx.beginPath();
      ctx.ellipse(-5, -r * 0.48, r * 0.48, r * 0.22, 0.2, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // 黄黑条纹蜂腹（带微弱闪烁自爆感）
      var pulseCol = Math.sin(phase * 2.2) > 0.35 ? '#FF6B4A' : '#FACC15';
      ctx.fillStyle = flash > 0 ? '#FFFFFF' : (slowed ? '#7DD3FC' : pulseCol);
      ctx.beginPath();
      ctx.ellipse(-1, 0, r * 0.82, r * 0.56, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#1E1B18';
      ctx.fillRect(-r * 0.42, -r * 0.5, 3.2, r);
      ctx.fillRect(0, -r * 0.54, 3.2, r * 1.08);
      // 头部复眼
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(r * 0.58, -2, 2.4, 0, TWO_PI);
      ctx.fill();

    } else if (type === 'beetle' || type === 'flying_beetle') {
      // 4) 飞行甲虫：金属紫褐硬壳 + 展开鞘翅与独角
      ctx.scale(facing, 1);
      var wingFlutter = Math.sin(phase * 3.0) * 0.25;
      ctx.fillStyle = 'rgba(220, 236, 255, 0.52)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, -r * 0.72 + wingFlutter * 6, r * 0.62, r * 0.26, -0.35, 0, TWO_PI);
      ctx.fill();

      var bg = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
      bg.addColorStop(0, flash > 0 ? '#FFFFFF' : (slowed ? '#93C5FD' : '#64748B'));
      bg.addColorStop(0.5, flash > 0 ? '#FFFFFF' : (slowed ? '#2563EB' : '#334155'));
      bg.addColorStop(1, flash > 0 ? '#E2E8F0' : '#0F172A');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, r * 0.74, 0, 0, TWO_PI);
      ctx.fill();

      // 独角仙犄角
      ctx.strokeStyle = flash > 0 ? '#FFFFFF' : '#CBD5E1';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.72, -1);
      ctx.quadraticCurveTo(r * 1.12, -2, r * 1.24, -7);
      ctx.stroke();

      drawClayGloss(ctx, -r * 0.2, -r * 0.28, r * 0.42, r * 0.18, -0.2, 0.35);

    } else {
      // 5) 投掷怪 / 疾风螳螂（mantis / thrower）：尖镰臂 + 毒绿能量囊
      ctx.scale(facing, 1);
      var hop = Math.abs(Math.sin(phase)) * -3;
      ctx.translate(0, hop);

      var mg = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
      mg.addColorStop(0, flash > 0 ? '#FFFFFF' : (slowed ? '#BAE6FD' : '#D9F99D'));
      mg.addColorStop(0.55, flash > 0 ? '#FFFFFF' : (slowed ? '#0EA5E9' : '#65A30D'));
      mg.addColorStop(1, flash > 0 ? '#E2E8F0' : '#365314');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(-2, 1, r * 0.84, r * 0.62, -0.2, 0, TWO_PI);
      ctx.fill();

      // 投掷/镰刀前臂
      ctx.strokeStyle = flash > 0 ? '#FFFFFF' : '#A3E635';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -2);
      ctx.lineTo(r * 0.92, -r * 0.52);
      ctx.lineTo(r * 1.08, 1);
      ctx.stroke();

      // 发光毒囊与凶眼
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(-r * 0.45, -r * 0.18, r * 0.24, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.2, 2.2, 0, TWO_PI);
      ctx.fill();
    }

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
        // 奶牛：圆润直立奶黄身 + 两侧小耳 + 一对米灰小弯角 + 胸前曲起的小手
        ctx.fillStyle = bodyFill;
        // 双脚
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, r * 0.8, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.32, r * 0.8, r * 0.22, r * 0.16, 0, 0, TWO_PI);
        ctx.fill();
        // 左右耳朵
        ctx.beginPath();
        ctx.ellipse(-r * 0.66, -r * 0.56, r * 0.26, r * 0.13, -0.25, 0, TWO_PI);
        ctx.ellipse(r * 0.66, -r * 0.56, r * 0.26, r * 0.13, 0.25, 0, TWO_PI);
        ctx.fill();
        // 淡灰米白弯曲牛角
        var hornG = ctx.createLinearGradient(0, -r * 1.15, 0, -r * 0.65);
        hornG.addColorStop(0, '#F5F2E8');
        hornG.addColorStop(1, '#A9A192');
        ctx.fillStyle = hornG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, -r * 0.64);
        ctx.quadraticCurveTo(-r * 0.56, -r * 1.05, -r * 0.34, -r * 1.14);
        ctx.quadraticCurveTo(-r * 0.28, -r * 0.92, -r * 0.24, -r * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.44, -r * 0.64);
        ctx.quadraticCurveTo(r * 0.56, -r * 1.05, r * 0.34, -r * 1.14);
        ctx.quadraticCurveTo(r * 0.28, -r * 0.92, r * 0.24, -r * 0.68);
        ctx.closePath();
        ctx.fill();
        // 圆滚梨形主身
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.86);
        ctx.bezierCurveTo(r * 0.62, -r * 0.86, r * 0.88, -r * 0.05, r * 0.78, r * 0.52);
        ctx.bezierCurveTo(r * 0.66, r * 0.88, -r * 0.66, r * 0.88, -r * 0.78, r * 0.52);
        ctx.bezierCurveTo(-r * 0.88, -r * 0.05, -r * 0.62, -r * 0.86, 0, -r * 0.86);
        ctx.fill();
        // 左侧曲起小手臂 & 右侧垂臂
        drawRoundedCapsule(ctx, -r * 0.64, r * 0.02, -r * 0.22, -r * 0.08, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.64, 0, r * 0.82, r * 0.32, r * 0.14, bodyFill);
        drawClayGloss(ctx, -r * 0.24, -r * 0.48, r * 0.26, r * 0.14, -0.35, 0.32);
        drawNaiEye(ctx, -r * 0.26, -r * 0.46, r * 0.12);
        drawNaiEye(ctx, r * 0.26, -r * 0.46, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.27, r * 0.34, r * 0.11, 2);
        break;
      }

      case 'snake': {
        // 奶蛇：底部盘卷圆圈 + S形纤细立身 + 焦糖棕渐变尖尾 + 圆扁萌头
        var sway = Math.sin(time * 6) * r * 0.08;
        // 焦糖色尾巴尖端（严格还原参考图）
        var tailG = ctx.createLinearGradient(r * 0.45, r * 0.62, r * 0.85, r * 0.08);
        tailG.addColorStop(0, '#F3B732');
        tailG.addColorStop(0.55, '#99582A');
        tailG.addColorStop(1, '#3E1F0D');
        ctx.fillStyle = tailG;
        ctx.beginPath();
        ctx.moveTo(r * 0.44, r * 0.62);
        ctx.quadraticCurveTo(r * 0.74, r * 0.5, r * 0.84, r * 0.08);
        ctx.quadraticCurveTo(r * 0.62, r * 0.38, r * 0.32, r * 0.5);
        ctx.closePath();
        ctx.fill();
        // 底部盘卷身躯
        ctx.strokeStyle = '#EAB02F';
        ctx.lineWidth = r * 0.28;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.58, r * 0.58, r * 0.22, 0, 0, TWO_PI);
        ctx.stroke();
        ctx.strokeStyle = '#FFE478';
        ctx.lineWidth = r * 0.18;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.54, r * 0.56, r * 0.19, 0, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        // S 形竖立蛇颈
        ctx.strokeStyle = '#F2BC3C';
        ctx.lineWidth = r * 0.26;
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, r * 0.46);
        ctx.bezierCurveTo(-r * 0.42, r * 0.08, r * 0.38 + sway, -r * 0.22, sway * 0.5, -r * 0.68);
        ctx.stroke();
        ctx.strokeStyle = '#FFF0A0';
        ctx.lineWidth = r * 0.11;
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, r * 0.4);
        ctx.bezierCurveTo(-r * 0.42, r * 0.08, r * 0.32 + sway, -r * 0.22, sway * 0.5 - r * 0.04, -r * 0.68);
        ctx.stroke();
        // 圆萌蛇头
        var hx = sway * 0.5;
        var hy = -r * 0.78;
        ctx.fillStyle = clayGrad(ctx, hx, hy, r * 0.44);
        ctx.beginPath();
        ctx.ellipse(hx, hy, r * 0.38, r * 0.31, 0, 0, TWO_PI);
        ctx.fill();
        drawNaiEye(ctx, hx - r * 0.22, hy - r * 0.03, r * 0.11);
        drawNaiEye(ctx, hx + r * 0.22, hy - r * 0.03, r * 0.11);
        drawGentleSmile(ctx, hx, hy + r * 0.12, r * 0.26, r * 0.08, 1.7);
        break;
      }

      case 'tiger': {
        // 奶虎：高举双爪单脚微踢 + 额头“王”字 + 深褐虎纹
        var wave = Math.sin(time * 7) * 0.12;
        ctx.fillStyle = bodyFill;
        // 左右举起手臂
        drawRoundedCapsule(ctx, -r * 0.54, -r * 0.08, -r * 0.92, -r * 0.46 + wave * r, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.54, -r * 0.08, r * 0.94, -r * 0.38 - wave * r, r * 0.16, bodyFill);
        // 一只脚站立，一只脚翘起踢腾
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.74, r * 0.34, r * 0.18, bodyFill);
        drawRoundedCapsule(ctx, r * 0.12, r * 0.52, r * 0.12, r * 0.88, r * 0.19, bodyFill);
        // 圆耳朵
        ctx.beginPath();
        ctx.arc(-r * 0.44, -r * 0.76, r * 0.16, 0, TWO_PI);
        ctx.arc(r * 0.44, -r * 0.76, r * 0.16, 0, TWO_PI);
        ctx.fill();
        // 胖身体
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.66, r * 0.78, 0, 0, TWO_PI);
        ctx.fill();
        // 深褐色虎纹 + 额头“王”字
        ctx.strokeStyle = '#4A3114';
        ctx.lineWidth = Math.max(2, r * 0.065);
        ctx.lineCap = 'round';
        // 王字
        ctx.beginPath();
        ctx.moveTo(-r * 0.16, -r * 0.7); ctx.lineTo(r * 0.16, -r * 0.7);
        ctx.moveTo(-r * 0.13, -r * 0.6); ctx.lineTo(r * 0.13, -r * 0.6);
        ctx.moveTo(-r * 0.17, -r * 0.5); ctx.lineTo(r * 0.17, -r * 0.5);
        ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, -r * 0.5);
        // 脸颊与耳际虎纹
        ctx.moveTo(-r * 0.56, -r * 0.38); ctx.lineTo(-r * 0.4, -r * 0.34);
        ctx.moveTo(-r * 0.58, -r * 0.26); ctx.lineTo(-r * 0.42, -r * 0.24);
        ctx.moveTo(r * 0.56, -r * 0.38); ctx.lineTo(r * 0.4, -r * 0.34);
        ctx.moveTo(r * 0.58, -r * 0.26); ctx.lineTo(r * 0.42, -r * 0.24);
        // 腿部虎纹
        ctx.moveTo(-r * 0.04, r * 0.72); ctx.lineTo(r * 0.26, r * 0.72);
        ctx.stroke();
        drawNaiEye(ctx, -r * 0.24, -r * 0.36, r * 0.11);
        drawNaiEye(ctx, r * 0.24, -r * 0.36, r * 0.11);
        drawGentleSmile(ctx, 0, -r * 0.18, r * 0.28, r * 0.1, 1.8);
        break;
      }

      case 'rabbit': {
        // 奶兔：两只长竖耳 + 双手抱头/捂耳动作 + 小圆球尾
        ctx.fillStyle = bodyFill;
        // 身后小圆尾
        ctx.beginPath();
        ctx.arc(-r * 0.56, r * 0.56, r * 0.16, 0, TWO_PI);
        ctx.fill();
        // 双脚
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.84, r * 0.18, r * 0.14, 0, 0, TWO_PI);
        ctx.fill();
        // 两只长长兔耳
        ctx.save();
        ctx.translate(-r * 0.26, -r * 0.84);
        ctx.rotate(-0.24);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.25, r * 0.18, r * 0.48, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 180, 146, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.25, r * 0.08, r * 0.32, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(r * 0.22, -r * 0.86);
        ctx.rotate(0.14);
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.25, r * 0.18, r * 0.48, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(244, 180, 146, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.25, r * 0.08, r * 0.32, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // 圆润身躯
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.62, r * 0.76, 0, 0, TWO_PI);
        ctx.fill();
        // 双手举起捂住脸颊两侧
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.08, -r * 0.48, -r * 0.44, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.56, r * 0.08, r * 0.46, -r * 0.44, r * 0.15, bodyFill);
        drawNaiEye(ctx, -r * 0.18, -r * 0.24, r * 0.11);
        drawNaiEye(ctx, r * 0.26, -r * 0.24, r * 0.11);
        drawGentleSmile(ctx, r * 0.04, -r * 0.06, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'monkey': {
        // 奶猴：圆耳、一只手挠头、长卷尾拖地
        // 拖地长尾
        ctx.strokeStyle = '#E8A829';
        ctx.lineWidth = r * 0.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, r * 0.68);
        ctx.bezierCurveTo(-r * 1.15, r * 0.78, -r * 1.12, r * 0.98, -r * 0.72, r * 0.94);
        ctx.stroke();
        // 左右圆耳
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.arc(-r * 0.52, -r * 0.58, r * 0.17, 0, TWO_PI);
        ctx.arc(r * 0.52, -r * 0.58, r * 0.17, 0, TWO_PI);
        ctx.fill();
        // 双腿
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.38, r * 0.88, r * 0.17, bodyFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.52, r * 0.38, r * 0.88, r * 0.17, bodyFill);
        // 圆肚子 + 头部
        ctx.beginPath();
        ctx.ellipse(0, r * 0.16, r * 0.66, r * 0.64, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -r * 0.52, r * 0.44, 0, TWO_PI);
        ctx.fill();
        // 右手抬起挠头 + 左手自然下垂
        drawRoundedCapsule(ctx, r * 0.52, -r * 0.18, r * 0.84, -r * 0.58, r * 0.14, bodyFill);
        drawRoundedCapsule(ctx, r * 0.84, -r * 0.58, r * 0.24, -r * 0.9, r * 0.13, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.56, -r * 0.1, -r * 0.78, r * 0.4, r * 0.14, bodyFill);
        drawNaiEye(ctx, -r * 0.2, -r * 0.58, r * 0.11);
        drawNaiEye(ctx, r * 0.2, -r * 0.58, r * 0.11);
        drawGentleSmile(ctx, 0, -r * 0.38, r * 0.32, r * 0.08, 1.8);
        break;
      }

      case 'dog': {
        // 奶狗：一对软垂耳、胖坐姿、小卷尾
        ctx.strokeStyle = '#E8A829';
        ctx.lineWidth = r * 0.16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.58, r * 0.55);
        ctx.quadraticCurveTo(r * 0.96, r * 0.42, r * 0.82, r * 0.18);
        ctx.stroke();

        ctx.fillStyle = bodyFill;
        // 胖墩坐姿身体
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.82);
        ctx.bezierCurveTo(r * 0.55, -r * 0.82, r * 0.74, -r * 0.1, r * 0.68, r * 0.56);
        ctx.bezierCurveTo(r * 0.56, r * 0.92, -r * 0.62, r * 0.92, -r * 0.72, r * 0.56);
        ctx.bezierCurveTo(-r * 0.72, -r * 0.1, -r * 0.55, -r * 0.82, 0, -r * 0.82);
        ctx.fill();
        // 软垂双耳
        ctx.beginPath();
        ctx.ellipse(-r * 0.52, -r * 0.46, r * 0.17, r * 0.34, 0.35, 0, TWO_PI);
        ctx.ellipse(r * 0.52, -r * 0.46, r * 0.17, r * 0.34, -0.35, 0, TWO_PI);
        ctx.fill();
        // 前爪
        drawRoundedCapsule(ctx, -r * 0.42, r * 0.18, -r * 0.18, r * 0.66, r * 0.17, bodyFill);
        drawRoundedCapsule(ctx, r * 0.32, r * 0.18, r * 0.14, r * 0.66, r * 0.17, bodyFill);
        drawNaiEye(ctx, -r * 0.24, -r * 0.48, r * 0.12);
        drawNaiEye(ctx, r * 0.22, -r * 0.46, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.28, r * 0.3, r * 0.08, 1.8);
        break;
      }

      case 'rooster': {
        // 奶鸡：亮红鸡冠 + 左侧扇形尾羽 + 圆滚鸡肚 + 小巧鸡喙
        // 扇形尾羽
        ctx.fillStyle = clayGrad(ctx, -r * 0.68, -r * 0.1, r * 0.75);
        for (var fi = 0; fi < 5; fi++) {
          ctx.save();
          ctx.translate(-r * 0.42, r * 0.08);
          ctx.rotate(-0.85 + fi * 0.34);
          ctx.beginPath();
          ctx.ellipse(-r * 0.36, 0, r * 0.42, r * 0.16, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
        // 鲜红波浪鸡冠
        ctx.fillStyle = redClayGrad(ctx, r * 0.05, -r * 0.92, r * 0.36);
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.86, r * 0.14, 0, TWO_PI);
        ctx.arc(r * 0.02, -r * 0.96, r * 0.17, 0, TWO_PI);
        ctx.arc(r * 0.2, -r * 0.88, r * 0.14, 0, TWO_PI);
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
        // 小翅膀
        ctx.fillStyle = clayGrad(ctx, -r * 0.1, r * 0.12, r * 0.42);
        ctx.beginPath();
        ctx.ellipse(-r * 0.12, r * 0.22, r * 0.34, r * 0.24, 0.3, 0, TWO_PI);
        ctx.fill();
        // 眼与微尖小嘴
        drawNaiEye(ctx, r * 0.04, -r * 0.54, r * 0.11);
        drawNaiEye(ctx, r * 0.38, -r * 0.54, r * 0.1);
        drawGentleSmile(ctx, r * 0.26, -r * 0.36, r * 0.22, r * 0.06, 1.8);
        break;
      }

      case 'sheep': {
        // 奶羊：温顺卧姿/四足圆身 + 小尖角 + 灰棕小蹄
        ctx.fillStyle = bodyFill;
        // 横向身躯
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.18, r * 0.78, r * 0.52, 0, 0, TWO_PI);
        ctx.fill();
        // 向前伸出的两只前腿 + 深灰蹄子
        drawRoundedCapsule(ctx, -r * 0.38, r * 0.38, -r * 0.86, r * 0.68, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.02, r * 0.46, -r * 0.2, r * 0.82, r * 0.16, bodyFill);
        ctx.fillStyle = '#7A6F5A';
        ctx.beginPath();
        ctx.ellipse(-r * 0.9, r * 0.7, r * 0.15, r * 0.12, -0.3, 0, TWO_PI);
        ctx.ellipse(-r * 0.22, r * 0.85, r * 0.15, r * 0.12, 0.1, 0, TWO_PI);
        ctx.fill();
        // 头部 + 小羊角 + 横耳
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.44, r * 0.42, 0, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-r * 0.78, -r * 0.5, r * 0.22, r * 0.1, 0.25, 0, TWO_PI);
        ctx.ellipse(r * 0.16, -r * 0.5, r * 0.22, r * 0.1, -0.25, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, -r * 0.48, -r * 0.68, -r * 0.54, -r * 0.9, r * 0.08, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.16, -r * 0.68, -r * 0.1, -r * 0.9, r * 0.08, bodyFill);
        drawNaiEye(ctx, -r * 0.5, -r * 0.36, r * 0.11);
        drawNaiEye(ctx, -r * 0.14, -r * 0.36, r * 0.11);
        drawGentleSmile(ctx, -r * 0.32, -r * 0.16, r * 0.28, r * 0.09, 1.8);
        break;
      }

      case 'rat': {
        // 奶鼠：一对超大圆耳朵（淡粉耳窝）+ 梨形圆身 + 细长弯曲鼠尾
        ctx.strokeStyle = '#C99B62';
        ctx.lineWidth = Math.max(2, r * 0.08);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.56, r * 0.64);
        ctx.quadraticCurveTo(r * 1.15, r * 0.78, r * 1.18, r * 0.42);
        ctx.stroke();

        // 超大圆耳
        var earPos = [[-r * 0.58, -r * 0.66], [r * 0.58, -r * 0.66]];
        for (var ei = 0; ei < 2; ei++) {
          ctx.fillStyle = clayGrad(ctx, earPos[ei][0], earPos[ei][1], r * 0.38);
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1], r * 0.35, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(232, 168, 134, 0.52)';
          ctx.beginPath();
          ctx.arc(earPos[ei][0], earPos[ei][1] + r * 0.03, r * 0.21, 0, TWO_PI);
          ctx.fill();
        }
        // 梨形身躯 + 小短腿 + 挥手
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
        drawRoundedCapsule(ctx, -r * 0.58, 0, -r * 0.88, -r * 0.28, r * 0.14, bodyFill);
        drawRoundedCapsule(ctx, r * 0.58, r * 0.12, r * 0.84, r * 0.36, r * 0.12, bodyFill);
        drawNaiEye(ctx, -r * 0.22, -r * 0.36, r * 0.12);
        drawNaiEye(ctx, r * 0.24, -r * 0.36, r * 0.12);
        drawGentleSmile(ctx, 0, -r * 0.18, r * 0.3, r * 0.09, 1.8);
        break;
      }

      case 'pig': {
        // 奶猪：憨态侧躺/圆胖身躯 + 折耳 + 扁平双孔猪鼻
        var pigFill = clayGrad(ctx, 0, 0, r * 1.15, {
          hi: '#FFF5C4', mid: '#FFDA6B', warm: '#F2AE30', deep: '#CC7D18'
        });
        ctx.fillStyle = pigFill;
        // 圆滚横向猪身
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.24, r * 0.84, r * 0.56, -0.08, 0, TWO_PI);
        ctx.fill();
        // 翘起圆腿
        drawRoundedCapsule(ctx, r * 0.32, r * 0.48, r * 0.72, r * 0.68, r * 0.2, pigFill);
        // 大圆猪头
        ctx.beginPath();
        ctx.arc(-r * 0.32, -r * 0.22, r * 0.5, 0, TWO_PI);
        ctx.fill();
        // 折耳
        ctx.beginPath();
        ctx.ellipse(-r * 0.76, -r * 0.36, r * 0.15, r * 0.24, 0.55, 0, TWO_PI);
        ctx.ellipse(-r * 0.06, -r * 0.66, r * 0.24, r * 0.14, 0.3, 0, TWO_PI);
        ctx.fill();
        // 托腮小手
        drawRoundedCapsule(ctx, -r * 0.66, r * 0.44, -r * 0.56, r * 0.06, r * 0.16, pigFill);
        // 猪鼻子与双鼻孔
        ctx.fillStyle = '#F7C154';
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, -r * 0.15, r * 0.18, r * 0.13, -0.2, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#5C3A16';
        ctx.beginPath();
        ctx.arc(-r * 0.32, -r * 0.14, r * 0.045, 0, TWO_PI);
        ctx.arc(-r * 0.2, -r * 0.16, r * 0.045, 0, TWO_PI);
        ctx.fill();
        drawNaiEye(ctx, -r * 0.52, -r * 0.28, r * 0.1);
        drawNaiEye(ctx, -r * 0.14, -r * 0.4, r * 0.1);
        drawGentleSmile(ctx, -r * 0.2, r * 0.04, r * 0.26, r * 0.08, 1.8);
        break;
      }

      case 'horse': {
        // 奶马：丝滑圆筒长颈无缝衔接圆头 + 四腿奔腾姿势 + 飘逸奶黄马尾（完美还原图3右下角）
        var gallop = Math.sin(time * 9) * r * 0.12;
        ctx.fillStyle = bodyFill;
        // 飘动马尾
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, 0);
        ctx.quadraticCurveTo(-r * 1.05, r * 0.22, -r * 0.96, r * 0.64);
        ctx.quadraticCurveTo(-r * 0.74, r * 0.54, -r * 0.62, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 四条奔跑马腿
        drawRoundedCapsule(ctx, -r * 0.56, r * 0.28, -r * 0.66 - gallop * 0.4, r * 0.88, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, -r * 0.26, r * 0.28, -r * 0.18 + gallop * 0.3, r * 0.84, r * 0.15, bodyFill);
        drawRoundedCapsule(ctx, r * 0.34, r * 0.28, r * 0.36 - gallop * 0.3, r * 0.88, r * 0.16, bodyFill);
        // 抬起弯蹄的前腿
        drawRoundedCapsule(ctx, r * 0.48, r * 0.18, r * 0.86, r * 0.44 + gallop * 0.35, r * 0.16, bodyFill);
        drawRoundedCapsule(ctx, r * 0.86, r * 0.44 + gallop * 0.35, r * 0.72, r * 0.76, r * 0.14, bodyFill);
        // 流畅马身 + 光滑长脖圆头
        ctx.beginPath();
        ctx.ellipse(-r * 0.04, r * 0.14, r * 0.74, r * 0.38, 0, 0, TWO_PI);
        ctx.fill();
        drawRoundedCapsule(ctx, r * 0.36, r * 0.08, r * 0.52, -r * 0.76, r * 0.32, bodyFill);
        drawClayGloss(ctx, r * 0.42, -r * 0.82, r * 0.18, r * 0.1, -0.3, 0.35);
        drawNaiEye(ctx, r * 0.38, -r * 0.76, r * 0.1);
        drawNaiEye(ctx, r * 0.7, -r * 0.76, r * 0.1);
        drawGentleSmile(ctx, r * 0.54, -r * 0.58, r * 0.26, r * 0.07, 1.8);
        break;
      }

      case 'dragon':
      default: {
        // 奶龙：双足肥龙身 + 分叉鹿角状龙角 + 背部一排锯齿小背鳍 + 翘尾
        ctx.fillStyle = bodyFill;
        // 粗壮翘尾
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, r * 0.42);
        ctx.quadraticCurveTo(-r * 1.02, r * 0.35, -r * 1.06, -r * 0.22);
        ctx.quadraticCurveTo(-r * 0.8, -r * 0.18, -r * 0.68, r * 0.16);
        ctx.closePath();
        ctx.fill();
        // 背部锯齿小龙脊
        for (var si = 0; si < 5; si++) {
          var sx = -r * 0.54 - si * r * 0.04;
          var sy = -r * 0.32 + si * r * 0.17;
          ctx.beginPath();
          ctx.moveTo(sx, sy - r * 0.09);
          ctx.lineTo(sx - r * 0.18, sy);
          ctx.lineTo(sx, sy + r * 0.09);
          ctx.closePath();
          ctx.fill();
        }
        // 头顶小龙角
        drawRoundedCapsule(ctx, -r * 0.24, -r * 0.78, -r * 0.36, -r * 1.06, r * 0.08, bodyFill);
        drawRoundedCapsule(ctx, r * 0.22, -r * 0.78, r * 0.36, -r * 1.06, r * 0.08, bodyFill);
        // 粗短双腿
        drawRoundedCapsule(ctx, -r * 0.34, r * 0.52, -r * 0.42, r * 0.88, r * 0.22, bodyFill);
        drawRoundedCapsule(ctx, r * 0.24, r * 0.52, r * 0.36, r * 0.88, r * 0.22, bodyFill);
        // 肥龙身 + 头
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.68, r * 0.66, 0.12, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.08, -r * 0.52, r * 0.48, r * 0.4, 0, 0, TWO_PI);
        ctx.fill();
        // 向前伸出的短萌龙爪
        drawRoundedCapsule(ctx, r * 0.38, -r * 0.05, r * 0.76, -r * 0.12, r * 0.15, bodyFill);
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
     6. 5 位奶家族谱和平彩蛋 Boss（豆奶 / 奶蛋 / 奶茶 / 西格玛奶 / 奶屎）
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
    ctx.ellipse(0, r * 0.78, r * 1.15 * auraPulse, r * 0.48 * auraPulse, 0, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    if (facing < 0) ctx.scale(-1, 1);

    switch (id) {
      case 'dounai': {
        // 豆奶（混血品种）：深棕中分短发 + 软萌奶黄小人躯干 + 奶油小肚皮
        var bodyFill = clayGrad(ctx, 0, r * 0.1, r * 0.95, {
          hi: '#FFFBF0', mid: '#F6E2B3', warm: '#DFBD7F', deep: '#B89154'
        });
        // 小手与小脚
        drawRoundedCapsule(ctx, -r * 0.44, r * 0.1, -r * 0.64, r * 0.44, r * 0.13, bodyFill);
        drawRoundedCapsule(ctx, r * 0.44, r * 0.1, r * 0.64, r * 0.44, r * 0.13, bodyFill);
        ctx.fillStyle = '#4B3E31';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, r * 0.84, r * 0.16, r * 0.1, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.22, r * 0.84, r * 0.16, r * 0.1, 0, 0, TWO_PI);
        ctx.fill();
        // 胖肚子躯干
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.32, r * 0.48, r * 0.52, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = bellyGrad(ctx, 0, r * 0.36, r * 0.36);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.38, r * 0.32, r * 0.34, 0, 0, TWO_PI);
        ctx.fill();
        // 后脑深棕波波头短发
        ctx.fillStyle = '#33281E';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.44, r * 0.48, r * 0.48, 0, 0, TWO_PI);
        ctx.fill();
        // 脸庞
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.4, r * 0.35, r * 0.34, 0, 0, TWO_PI);
        ctx.fill();
        // 刘海
        ctx.fillStyle = '#33281E';
        ctx.beginPath();
        ctx.moveTo(-r * 0.36, -r * 0.56);
        ctx.quadraticCurveTo(-r * 0.08, -r * 0.82, r * 0.04, -r * 0.56);
        ctx.quadraticCurveTo(r * 0.24, -r * 0.8, r * 0.38, -r * 0.54);
        ctx.quadraticCurveTo(0, -r * 0.94, -r * 0.36, -r * 0.56);
        ctx.fill();
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.4, r * 0.08, 0, TWO_PI);
        ctx.arc(r * 0.14, -r * 0.4, r * 0.08, 0, TWO_PI);
        ctx.fill();
        drawGentleSmile(ctx, 0, -r * 0.23, r * 0.2, r * 0.07, 1.6);
        break;
      }

      case 'naidan': {
        // 奶蛋：极简圆滚滚奶油鸡蛋体（平底圆顶）+ 一对呆萌豆豆眼与小嘴
        var eggG = clayGrad(ctx, 0, 0, r * 1.08, {
          hi: '#FFFBE0', mid: '#F6E08E', warm: '#E0BE5D', deep: '#B89138'
        });
        ctx.fillStyle = eggG;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.62, -r * 0.88, r * 0.88, r * 0.06, r * 0.78, r * 0.62);
        ctx.bezierCurveTo(r * 0.68, r * 0.88, -r * 0.68, r * 0.88, -r * 0.78, r * 0.62);
        ctx.bezierCurveTo(-r * 0.88, r * 0.06, -r * 0.62, -r * 0.88, 0, -r * 0.88);
        ctx.fill();
        drawClayGloss(ctx, -r * 0.25, -r * 0.42, r * 0.24, r * 0.14, -0.45, 0.4);
        ctx.fillStyle = '#1C1B18';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.34, r * 0.09, 0, TWO_PI);
        ctx.arc(r * 0.22, -r * 0.34, r * 0.09, 0, TWO_PI);
        ctx.fill();
        drawGentleSmile(ctx, -r * 0.01, -r * 0.2, r * 0.18, r * 0.06, 1.7);
        break;
      }

      case 'naicha': {
        // 奶茶：马克杯形奶黄杯身 + 右侧杯柄 + 顶部深棕茶汤 + 笑眯眯眉眼与捧杯小灰爪
        var cupG = clayGrad(ctx, 0, 0, r * 1.05, {
          hi: '#FFF6D0', mid: '#F3D792', warm: '#D8B162', deep: '#AC833B'
        });
        // 小脚
        ctx.fillStyle = '#5D5242';
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.ellipse(r * 0.28, r * 0.84, r * 0.17, r * 0.11, 0, 0, TWO_PI);
        ctx.fill();
        // 右侧 C 形杯柄
        ctx.strokeStyle = '#DFBA6E';
        ctx.lineWidth = r * 0.2;
        ctx.beginPath();
        ctx.arc(r * 0.68, -r * 0.06, r * 0.32, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        // 马克杯身
        ctx.fillStyle = cupG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.58);
        ctx.lineTo(r * 0.68, -r * 0.58);
        ctx.quadraticCurveTo(r * 0.72, r * 0.74, r * 0.42, r * 0.76);
        ctx.lineTo(-r * 0.42, r * 0.76);
        ctx.quadraticCurveTo(-r * 0.72, r * 0.74, -r * 0.68, -r * 0.58);
        ctx.closePath();
        ctx.fill();
        // 杯口顶部浓郁茶汤椭圆
        ctx.fillStyle = '#F7E3B0';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.58, r * 0.68, r * 0.2, 0, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#4A311D';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.58, r * 0.54, r * 0.13, 0, 0, TWO_PI);
        ctx.fill();
        // 开心弯弯眼与张口笑
        ctx.strokeStyle = '#2B1F14';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.26, -r * 0.18, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.26, -r * 0.18, r * 0.11, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.fillStyle = '#381B18';
        ctx.beginPath();
        ctx.arc(0, -r * 0.02, r * 0.18, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        // 胸前两只小灰爪
        ctx.fillStyle = '#5E5343';
        ctx.beginPath();
        ctx.ellipse(-r * 0.24, r * 0.38, r * 0.18, r * 0.12, 0.2, 0, TWO_PI);
        ctx.ellipse(r * 0.24, r * 0.38, r * 0.18, r * 0.12, -0.2, 0, TWO_PI);
        ctx.fill();
        break;
      }

      case 'sigmanai': {
        // 西格玛奶：宽阔健硕猛男倒三角肩胸 + 方下巴高冷小头 + 粗壮肌肉臂
        var sigG = clayGrad(ctx, 0, 0, r * 1.15, {
          hi: '#FFF2B8', mid: '#E8C574', warm: '#C99A49', deep: '#966A28'
        });
        // 宽大肌肉肩臂
        drawRoundedCapsule(ctx, -r * 0.72, -r * 0.08, -r * 0.88, r * 0.62, r * 0.26, sigG);
        drawRoundedCapsule(ctx, r * 0.72, -r * 0.08, r * 0.88, r * 0.62, r * 0.26, sigG);
        // 倒三角胸肌躯干
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.76, -r * 0.18);
        ctx.quadraticCurveTo(0, -r * 0.42, r * 0.76, -r * 0.18);
        ctx.lineTo(r * 0.56, r * 0.78);
        ctx.lineTo(-r * 0.56, r * 0.78);
        ctx.closePath();
        ctx.fill();
        // 胸肌阴影线
        ctx.strokeStyle = 'rgba(112, 74, 22, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, r * 0.22);
        ctx.quadraticCurveTo(-r * 0.18, r * 0.34, 0, r * 0.2);
        ctx.quadraticCurveTo(r * 0.18, r * 0.34, r * 0.42, r * 0.22);
        ctx.stroke();
        // 西格玛方下巴冷峻头
        ctx.fillStyle = sigG;
        ctx.beginPath();
        ctx.moveTo(-r * 0.32, -r * 0.76);
        ctx.quadraticCurveTo(0, -r * 0.94, r * 0.32, -r * 0.76);
        ctx.lineTo(r * 0.34, -r * 0.36);
        ctx.lineTo(r * 0.18, -r * 0.22);
        ctx.lineTo(-r * 0.18, -r * 0.22);
        ctx.lineTo(-r * 0.34, -r * 0.36);
        ctx.closePath();
        ctx.fill();
        // 高冷眯眼与歪嘴冷笑
        ctx.strokeStyle = '#2B1F14';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-r * 0.22, -r * 0.58); ctx.lineTo(-r * 0.06, -r * 0.54);
        ctx.moveTo(r * 0.22, -r * 0.58); ctx.lineTo(r * 0.06, -r * 0.54);
        ctx.moveTo(-r * 0.12, -r * 0.35); ctx.quadraticCurveTo(r * 0.06, -r * 0.33, r * 0.16, -r * 0.4);
        ctx.stroke();
        break;
      }

      case 'naishi':
      default: {
        // 奶屎：三层圆润软冰淇淋螺旋叠层 + 尖尖顶峰 + 顶层呆萌黑豆眼
        var pooPalette = {
          hi: '#F6E29F', mid: '#D6B767', warm: '#B59044', deep: '#876628'
        };
        var tiers = [
          { y: r * 0.52, rx: r * 0.88, ry: r * 0.28 },
          { y: r * 0.16, rx: r * 0.72, ry: r * 0.26 },
          { y: -r * 0.18, rx: r * 0.52, ry: r * 0.24 }
        ];
        for (var ti = 0; ti < tiers.length; ti++) {
          var t = tiers[ti];
          ctx.fillStyle = clayGrad(ctx, 0, t.y, t.rx * 1.15, pooPalette);
          ctx.beginPath();
          ctx.ellipse(0, t.y, t.rx, t.ry, 0, 0, TWO_PI);
          ctx.fill();
        }
        // 顶部漩涡小尖角
        ctx.fillStyle = clayGrad(ctx, 0, -r * 0.5, r * 0.48, pooPalette);
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.24);
        ctx.quadraticCurveTo(-r * 0.18, -r * 0.68, 0, -r * 0.86);
        ctx.quadraticCurveTo(r * 0.26, -r * 0.64, r * 0.34, -r * 0.24);
        ctx.closePath();
        ctx.fill();
        // 呆萌豆豆眼
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(-r * 0.12, -r * 0.42, r * 0.065, 0, TWO_PI);
        ctx.arc(r * 0.12, -r * 0.42, r * 0.065, 0, TWO_PI);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     7. 终极 Boss：双阶段「大笑奶蛙」（严格参考大笑奶蛙图 + 玩法概念图）
     ======================================================================== */
  function drawFinalBoss(ctx, boss, time) {
    var x = boss.x;
    var y = boss.y;
    var r = boss.radius || 62;
    var phase = boss.phase || 1;
    var isPhase2 = (phase === 2);
    var laughing = (boss.laughTimer || 0) > 0;
    var flash = boss.hitFlash || 0;
    var facing = (boss.facing || 1);

    // 捂肚颤动节奏：二阶段频率翻倍且剧烈颤肚蹬腿
    var laughFreq = isPhase2 ? 22 : (laughing ? 14 : 7);
    var shakeAmp = isPhase2 ? 5.5 : (laughing ? 3.2 : 1.4);
    var shakeX = Math.sin(time * laughFreq * 1.3) * shakeAmp;
    var squash = 1 + Math.sin(time * laughFreq) * (isPhase2 ? 0.095 : 0.055);
    var stretch = 1 / Math.sqrt(squash);

    ctx.save();
    ctx.translate(x + shakeX, y);

    // 二阶段狂暴赤红气场光晕
    if (isPhase2) {
      var auraR = r * (1.52 + Math.sin(time * 9) * 0.12);
      var ag = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, auraR);
      ag.addColorStop(0, 'rgba(255, 42, 95, 0.36)');
      ag.addColorStop(0.62, 'rgba(255, 68, 51, 0.22)');
      ag.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TWO_PI);
      ctx.fill();
    }

    // 地面厚重阴影
    drawGroundShadow(ctx, 0, r * 0.92, r * 0.92, r * 0.38, 0.38);

    // 跳压腾空高度偏移
    var jumpZ = boss.jumpHeight || 0;
    ctx.translate(0, -jumpZ);
    ctx.scale(facing * squash, stretch);

    var bodyFill = isPhase2
      ? rageClayGrad(ctx, 0, -r * 0.08, r * 1.18)
      : clayGrad(ctx, 0, -r * 0.08, r * 1.18, {
          hi: '#FFF18A', mid: '#FFD444', warm: '#F2A318', deep: '#CE760E'
        });

    // 1) 双腿与深橄榄灰鸭蹼脚（二阶段剧烈双脚蹬地）
    var stompL = isPhase2 ? Math.max(0, Math.sin(time * 18)) * r * 0.16 : Math.sin(time * 6) * r * 0.04;
    var stompR = isPhase2 ? Math.max(0, Math.sin(time * 18 + Math.PI)) * r * 0.16 : -Math.sin(time * 6) * r * 0.04;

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

    // 3) 奶油大肚皮（捂肚狂笑时颤动幅度更大）
    var bellyJiggle = Math.sin(time * laughFreq * 1.5) * (isPhase2 ? r * 0.05 : r * 0.025);
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.14 + bellyJiggle, r * 0.64);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16 + bellyJiggle, r * 0.56, r * 0.5, 0, 0, TWO_PI);
    ctx.fill();

    // 4) 肥嘟嘟双臂环抱捂肚 + 标志性深灰手掌
    var pat = Math.sin(time * laughFreq) * (isPhase2 ? r * 0.07 : r * 0.035);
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
    var mouthOpen = isPhase2
      ? (1.28 + Math.sin(time * 24) * 0.14)
      : (laughing ? 1.12 + Math.sin(time * 14) * 0.1 : 0.92 + Math.sin(time * 7) * 0.08);

    // 笑眯眯弯弯眼眉
    ctx.strokeStyle = isPhase2 ? '#590D22' : '#4A2B0A';
    ctx.lineWidth = Math.max(2.6, r * 0.052);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.74);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.86, -r * 0.1, -r * 0.76);
    ctx.moveTo(r * 0.1, -r * 0.76);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.86, r * 0.36, -r * 0.74);
    ctx.stroke();

    // 大张魔性口腔
    var mouthW = r * 0.33 * (isPhase2 ? 1.14 : 1.0);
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

    // 二阶段额头狂暴红光脉冲环
    if (isPhase2) {
      ctx.strokeStyle = 'rgba(255, 68, 102, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * (1.06 + Math.sin(time * 16) * 0.05), 0, TWO_PI);
      ctx.stroke();
    }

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
     统一 Boss 绘制入口（生肖 Boss / 彩蛋 Boss / 终极奶蛙 + 头顶名字与血条）
     ======================================================================== */
  function drawBoss(ctx, boss, time) {
    if (boss.bossCategory === 'final' || boss.typeId === 'naiwa') {
      drawFinalBoss(ctx, boss, time);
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

    // Boss 头顶名称标签与血条
    var barW = Math.max(58, r * 1.9);
    var barH = 6;
    var barY = -r * 1.24 - jumpZ;
    var hpRatio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));

    ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(14, 20, 14, 0.78)';
    ctx.fillText(boss.name || boss.shortName || 'Boss', 1, barY - 4);
    ctx.fillStyle = isEaster ? '#FFE875' : '#FFF4D6';
    ctx.fillText(boss.name || boss.shortName || 'Boss', 0, barY - 5);

    ctx.fillStyle = 'rgba(12, 16, 14, 0.78)';
    ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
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
      : kind === 'magnet' ? 'rgba(56, 189, 248, 0.42)'
      : kind === 'bomb' ? 'rgba(251, 146, 60, 0.45)'
      : 'rgba(255, 224, 102, 0.55)';
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(0, 0, 17 + Math.sin(time * 6) * 2, 0, TWO_PI);
    ctx.fill();

    if (kind === 'heart') {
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
    var alpha = (1 - progress) * (wave.isPhase2 ? 0.9 : 0.78);
    var mainCol = wave.isPhase2 ? '255, 56, 96' : '255, 206, 72';
    var innerCol = wave.isPhase2 ? '255, 212, 71' : '255, 248, 196';

    ctx.save();
    // 主冲击环（三层同心柔和声波，高度还原概念图大笑声波）
    ctx.strokeStyle = 'rgba(' + mainCol + ', ' + alpha + ')';
    ctx.lineWidth = wave.thickness || (wave.isPhase2 ? 12 : 9);
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(' + innerCol + ', ' + (alpha * 0.85) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, Math.max(2, wave.radius - 7), 0, TWO_PI);
    ctx.stroke();

    if (wave.radius > 24) {
      ctx.strokeStyle = 'rgba(' + mainCol + ', ' + (alpha * 0.35) + ')';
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

    if (t.shape === 'line') {
      // 生肖冲锋红色矩形路径预警
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle || 0);
      var len = t.length || 260;
      var w = (t.width || 44);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(0, -w * 0.5, len, w);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.fillRect(0, -w * 0.5, len * progress, w);
      ctx.strokeStyle = 'rgba(255, 110, 110, 0.88)';
      ctx.lineWidth = 2;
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
    g.addColorStop(0, 'rgba(190, 242, 100, 0.72)');
    g.addColorStop(0.68, 'rgba(101, 163, 13, 0.56)');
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

  function drawEnemyProjectile(ctx, proj) {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    var r = proj.radius || 7;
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
  function drawPlayerSkillEffects(ctx, player, skillState, time) {
    if (!skillState) return;

    // 1) 炽焰光环
    if (skillState.flameRing && skillState.flameRing.active) {
      var fr = skillState.flameRing;
      ctx.save();
      ctx.translate(player.x, player.y);
      var fg = ctx.createRadialGradient(0, 0, fr.radius * 0.45, 0, 0, fr.radius);
      fg.addColorStop(0, 'rgba(251, 146, 60, 0)');
      fg.addColorStop(0.72, 'rgba(249, 115, 22, 0.20)');
      fg.addColorStop(0.92, 'rgba(239, 68, 68, 0.48)');
      fg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius, 0, TWO_PI);
      ctx.fill();

      // 旋转火舌圆环
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.rotate(time * 2.2);
      ctx.beginPath();
      ctx.arc(0, 0, fr.radius - 3, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // 2) 极寒暴风雪漩涡
    var blizzards = skillState.blizzards || [];
    for (var bi = 0; bi < blizzards.length; bi++) {
      var bz = blizzards[bi];
      var ba = Math.min(1, bz.timer / 0.5);
      ctx.save();
      ctx.globalAlpha = ba;
      ctx.translate(bz.x, bz.y);
      var bg = ctx.createRadialGradient(0, 0, 8, 0, 0, bz.radius);
      bg.addColorStop(0, 'rgba(224, 242, 254, 0.42)');
      bg.addColorStop(0.65, 'rgba(56, 189, 248, 0.26)');
      bg.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, TWO_PI);
      ctx.fill();

      ctx.rotate(time * 4.5 + bi);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 2.2;
      for (var arm = 0; arm < 3; arm++) {
        ctx.rotate(TWO_PI / 3);
        ctx.beginPath();
        ctx.arc(0, 0, bz.radius * 0.55, 0, Math.PI * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3) 旋转飞剑（青光剑刃 + 弧形残影）
    var blades = skillState.orbitBlades || [];
    for (var oi = 0; oi < blades.length; oi++) {
      var bl = blades[oi];
      ctx.save();
      // 剑气残影弧
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = bl.size * 0.42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(player.x, player.y, bl.orbitRadius, bl.angle - 0.55, bl.angle);
      ctx.stroke();

      ctx.translate(bl.x, bl.y);
      ctx.rotate(bl.angle + Math.PI * 0.5);
      var sz = bl.size || 24;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(sz * 0.7, 0);
      ctx.lineTo(-sz * 0.35, -sz * 0.22);
      ctx.lineTo(-sz * 0.55, 0);
      ctx.lineTo(-sz * 0.35, sz * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F0F9FF';
      ctx.beginPath();
      ctx.moveTo(sz * 0.62, 0);
      ctx.lineTo(-sz * 0.25, -sz * 0.08);
      ctx.lineTo(-sz * 0.25, sz * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4) 追踪飞镖 & 回旋战斧
    var projs = skillState.projectiles || [];
    for (var pi = 0; pi < projs.length; pi++) {
      var p = projs[pi];
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'boomerang') {
        ctx.rotate(time * 16 + pi);
        var s = p.size || 22;
        ctx.strokeStyle = '#65A30D';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-s * 0.55, 0);
        ctx.lineTo(s * 0.55, 0);
        ctx.stroke();
        ctx.fillStyle = '#D9F99D';
        ctx.beginPath();
        ctx.arc(s * 0.42, 0, s * 0.38, -Math.PI * 0.55, Math.PI * 0.55);
        ctx.arc(-s * 0.42, 0, s * 0.38, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
      } else {
        // 绯红追踪飞镖（呼应概念图红色飞镖）
        ctx.rotate(p.angle || Math.atan2(p.vy, p.vx));
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.48)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-4, 0);
        ctx.stroke();

        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -5.5);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-7, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEE2E2';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-2, -2);
        ctx.lineTo(-2, 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5) 天罚雷霆落雷柱
    var bolts = skillState.thunderBolts || [];
    for (var ti = 0; ti < bolts.length; ti++) {
      var bolt = bolts[ti];
      var alpha = Math.max(0, Math.min(1, bolt.timer / 0.28));
      ctx.save();
      ctx.globalAlpha = alpha;
      // 地面雷爆圈
      var tg = ctx.createRadialGradient(bolt.x, bolt.y, 4, bolt.x, bolt.y, bolt.radius);
      tg.addColorStop(0, 'rgba(254, 249, 195, 0.9)');
      tg.addColorStop(0.55, 'rgba(250, 204, 21, 0.45)');
      tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, bolt.radius, 0, TWO_PI);
      ctx.fill();

      // 折线闪电柱
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bolt.x + 8, bolt.y - 360);
      ctx.lineTo(bolt.x - 14, bolt.y - 240);
      ctx.lineTo(bolt.x + 12, bolt.y - 130);
      ctx.lineTo(bolt.x - 8, bolt.y - 50);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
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
     11. 屏幕边缘方向指示器（红标生肖/终极 Boss、金标彩蛋 Boss）
     ======================================================================== */
  function drawOffscreenIndicators(ctx, bosses, camX, camY, viewW, viewH, time) {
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
      var pulse = 1 + Math.sin(time * (isFinal ? 10 : 6)) * 0.1;
      var distM = Math.round(Math.hypot(dx, dy) / 28);

      ctx.save();
      ctx.translate(ix, iy);

      // 圆形底牌
      ctx.fillStyle = isEaster ? 'rgba(54, 40, 8, 0.9)' : 'rgba(52, 12, 16, 0.9)';
      ctx.strokeStyle = isEaster ? '#FFD447' : (isFinal ? '#FF2A5F' : '#EF4444');
      ctx.lineWidth = isFinal ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, (isFinal ? 22 : 18) * pulse, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      // 外侧指向箭头
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = isEaster ? '#FFE066' : (isFinal ? '#FF2A5F' : '#F87171');
      ctx.beginPath();
      ctx.moveTo((isFinal ? 30 : 25) * pulse, 0);
      ctx.lineTo((isFinal ? 20 : 16) * pulse, -7);
      ctx.lineTo((isFinal ? 20 : 16) * pulse, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 简称与距离
      ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isEaster ? '#FEF08A' : '#FEE2E2';
      ctx.fillText((b.shortName || 'Boss').slice(0, 3), 0, -4);
      ctx.font = '700 9px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(distM + 'm', 0, 7);

      ctx.restore();
    }
  }

  global.NaiwaRenderer = {
    drawBackground: drawBackground,
    drawTallGrass: drawTallGrass,
    drawTree: drawTree,
    drawRock: drawRock,
    drawPlayer: drawPlayer,
    drawMinion: drawMinion,
    drawBoss: drawBoss,
    drawFinalBoss: drawFinalBoss,
    drawPickup: drawPickup,
    drawSonicWave: drawSonicWave,
    drawTelegraph: drawTelegraph,
    drawAcidPool: drawAcidPool,
    drawEnemyProjectile: drawEnemyProjectile,
    drawPlayerSkillEffects: drawPlayerSkillEffects,
    drawParticle: drawParticle,
    drawFloatingText: drawFloatingText,
    drawOffscreenIndicators: drawOffscreenIndicators
  };
})(window);
