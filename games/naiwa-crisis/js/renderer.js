/* ==========================================================================
   《奶蛙危机》高性能 2D 零食广场渲染引擎 (js/renderer.js)
   - 全程零高斯模糊开销，径向/线性渐变塑造立体软粘土与金属可乐罐质感
   - 统一调用 window.CrisisSprites.drawCharacter / drawPlayer（内置奶黄软粘土兜底）
   - 视口裁剪优化 + 战术放置虚影 + 右上角实时小地图雷达
   - 全局挂载于 window.CrisisRenderer，严禁 ES Module
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, rad);
    } else {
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
  }

  /* ========================================================================
     1. 角色绘制兜底（若 sprites.js 尚未加载完成时提供柔和奶黄软粘土占位）
     ======================================================================== */

  function drawFallbackCharacter(ctx, x, y, radius, opts) {
    var r = Math.max(8, radius || 22);
    var o = opts || {};
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(20, 32, 22, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.82, r * 0.82, r * 0.28, 0, 0, TWO_PI);
    ctx.fill();

    var g = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.1, 0, 0, r);
    g.addColorStop(0, o.hitFlash > 0.1 ? '#ffffff' : '#fff7b8');
    g.addColorStop(0.55, o.hitFlash > 0.1 ? '#fffbeb' : '#ffd447');
    g.addColorStop(1, '#d98218');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    var dir = o.facing < 0 ? -1 : 1;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(dir * r * 0.28 - r * 0.14, -r * 0.15, r * 0.10, 0, TWO_PI);
    ctx.arc(dir * r * 0.28 + r * 0.18, -r * 0.15, r * 0.10, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawFallbackPlayer(ctx, x, y, aimAngle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(20, 32, 22, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, 17, 13, 5, 0, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 16);
    ctx.moveTo(0, 4);
    ctx.lineTo(7, 16);
    ctx.moveTo(0, -8);
    ctx.lineTo(Math.cos(aimAngle) * 16, -8 + Math.sin(aimAngle) * 16);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(0, -19, 7.5, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     2. 零食广场地面、野餐格纹、四向出怪口与饼干围栏
     ======================================================================== */

  function drawPlazaFloor(ctx, mapApi, view) {
    var W = mapApi ? mapApi.width : 2000;
    var H = mapApi ? mapApi.height : 1440;
    var B = mapApi ? mapApi.border : 40;
    var cell = 80;

    // 底层暖奶油野餐地砖
    ctx.fillStyle = '#e7ebd8';
    ctx.fillRect(0, 0, W, H);

    var c0 = Math.max(0, Math.floor(view.minX / cell));
    var c1 = Math.min(Math.ceil(W / cell), Math.ceil(view.maxX / cell));
    var r0 = Math.max(0, Math.floor(view.minY / cell));
    var r1 = Math.min(Math.ceil(H / cell), Math.ceil(view.maxY / cell));

    for (var r = r0; r < r1; r++) {
      for (var c = c0; c < c1; c++) {
        var isAlt = ((r + c) & 1) === 0;
        ctx.fillStyle = isAlt ? '#eef3df' : '#dfead1';
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
    }

    // 柔和地砖缝线
    ctx.strokeStyle = 'rgba(130, 152, 118, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gc = c0; gc <= c1; gc++) {
      ctx.moveTo(gc * cell, r0 * cell);
      ctx.lineTo(gc * cell, r1 * cell);
    }
    for (var gr = r0; gr <= r1; gr++) {
      ctx.moveTo(c0 * cell, gr * cell);
      ctx.lineTo(c1 * cell, gr * cell);
    }
    ctx.stroke();

    // 中央野餐主广场红白格纹垫区域
    var matX = 760;
    var matY = 520;
    var matW = 480;
    var matH = 400;
    if (view.maxX >= matX && view.minX <= matX + matW && view.maxY >= matY && view.minY <= matY + matH) {
      ctx.save();
      roundRectPath(ctx, matX, matY, matW, matH, 28);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.72)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.36)';
      ctx.stroke();

      // 野餐垫淡粉格子装饰
      ctx.clip();
      var pTile = 40;
      ctx.fillStyle = 'rgba(251, 146, 60, 0.11)';
      for (var py = matY; py < matY + matH; py += pTile) {
        for (var px = matX; px < matX + matW; px += pTile) {
          if ((((px - matX) / pTile + (py - matY) / pTile) & 1) === 0) {
            ctx.fillRect(px, py, pTile, pTile);
          }
        }
      }

      // 中央奶黄徽章圈
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, 92, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // 4 个边缘出怪口地标与警戒条纹
    var gates = mapApi ? mapApi.getSpawnGates() : [];
    for (var g = 0; g < gates.length; g++) {
      var gate = gates[g];
      ctx.save();
      ctx.translate(gate.x, gate.y);
      var gw = gate.gateW || 160;
      var gh = gate.gateH || 48;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      roundRectPath(ctx, -gw * 0.5, -gh * 0.5, gw, gh, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 入口箭头指向广场内部
      var ang = Math.atan2(gate.dirY, gate.dirX);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.48)';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-8, -11);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 四周威化饼干边界围栏（保留 4 个出怪口通道）
    drawBorderWalls(ctx, W, H, B);
  }

  function drawBorderWalls(ctx, W, H, B) {
    var segs = [
      // 上边左右两段
      { x: 0, y: 0, w: 880, h: B },
      { x: 1120, y: 0, w: W - 1120, h: B },
      // 下边左右两段
      { x: 0, y: H - B, w: 880, h: B },
      { x: 1120, y: H - B, w: W - 1120, h: B },
      // 左边上下两段
      { x: 0, y: B, w: B, h: 600 - B },
      { x: 0, y: 840, w: B, h: H - B - 840 },
      // 右边上下两段
      { x: W - B, y: B, w: B, h: 600 - B },
      { x: W - B, y: 840, w: B, h: H - B - 840 }
    ];

    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      ctx.fillStyle = '#c27838';
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = '#e5a35c';
      ctx.fillRect(s.x + 3, s.y + 3, Math.max(0, s.w - 6), Math.max(0, s.h - 10));
      ctx.strokeStyle = '#8c4d1d';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
    }
  }

  /* ========================================================================
     3. 可爱立体零食掩体（巨型红/蓝可乐罐、牛奶盒、夹心饼干墙）
     ======================================================================== */

  function drawSodaCanObstacle(ctx, obs) {
    var x = obs.x;
    var y = obs.y;
    var r = obs.r || 44;
    var isBlue = obs.variant === 'blue';

    ctx.save();
    ctx.translate(x, y);

    // 柔和接地投影
    ctx.fillStyle = 'rgba(24, 34, 24, 0.26)';
    ctx.beginPath();
    ctx.ellipse(4, 10, r * 1.04, r * 0.96, 0, 0, TWO_PI);
    ctx.fill();

    // 罐身立体径向渐变
    var bodyGrad = ctx.createRadialGradient(-r * 0.30, -r * 0.32, r * 0.12, 0, 0, r);
    if (isBlue) {
      bodyGrad.addColorStop(0, '#7dd3fc');
      bodyGrad.addColorStop(0.45, '#2563eb');
      bodyGrad.addColorStop(0.85, '#1d4ed8');
      bodyGrad.addColorStop(1, '#1e3a8a');
    } else {
      bodyGrad.addColorStop(0, '#fca5a5');
      bodyGrad.addColorStop(0.45, '#ef4444');
      bodyGrad.addColorStop(0.85, '#dc2626');
      bodyGrad.addColorStop(1, '#7f1d1d');
    }
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TWO_PI);
    ctx.fill();

    // 罐身白色波浪条纹
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, r * 0.25);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.22, r * 0.18, r * 0.18);
    ctx.quadraticCurveTo(r * 0.50, r * 0.45, r * 0.76, r * 0.05);
    ctx.stroke();

    // 银色金属顶盖
    var lidR = r * 0.78;
    var lidGrad = ctx.createLinearGradient(-lidR, -lidR, lidR, lidR);
    lidGrad.addColorStop(0, '#f8fafc');
    lidGrad.addColorStop(0.5, '#cbd5e1');
    lidGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.arc(0, -2, lidR, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -2, lidR * 0.86, 0, TWO_PI);
    ctx.stroke();

    // 易拉罐拉环与饮口
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(0, -lidR * 0.36, lidR * 0.22, lidR * 0.14, 0, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, lidR * 0.12, lidR * 0.20, lidR * 0.28, 0, 0, TWO_PI);
    ctx.stroke();

    ctx.restore();
  }

  function drawMilkCartonObstacle(ctx, obs) {
    var x = obs.x;
    var y = obs.y;
    var w = obs.w;
    var h = obs.h;
    var isStrawberry = obs.variant === 'strawberry';

    ctx.save();

    // 地面阴影
    ctx.fillStyle = 'rgba(24, 34, 24, 0.24)';
    roundRectPath(ctx, x + 5, y + 8, w, h, 14);
    ctx.fill();

    // 盒身主色
    var baseCol = isStrawberry ? '#fbcfe8' : '#fffdf5';
    var sideCol = isStrawberry ? '#f472b6' : '#60a5fa';
    var deepCol = isStrawberry ? '#db2777' : '#2563eb';

    ctx.fillStyle = baseCol;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.fill();

    // 底部彩色波浪腰带
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.clip();
    ctx.fillStyle = sideCol;
    ctx.fillRect(x, y + h * 0.62, w, h * 0.38);

    // 顶部屋脊折痕
    ctx.fillStyle = isStrawberry ? '#fdf2f8' : '#eff6ff';
    ctx.fillRect(x + 6, y + 6, w - 12, h * 0.26);
    ctx.strokeStyle = deepCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * 0.19);
    ctx.lineTo(x + w - 12, y + h * 0.19);
    ctx.stroke();

    // 中央可爱标签徽章
    ctx.fillStyle = deepCol;
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isStrawberry ? '🍓 草莓奶' : '🥛 纯牛奶', x + w * 0.5, y + h * 0.46);
    ctx.restore();

    // 柔和外框描边
    ctx.strokeStyle = deepCol;
    ctx.lineWidth = 2.4;
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 12);
    ctx.stroke();

    ctx.restore();
  }

  function drawBiscuitWallObstacle(ctx, obs) {
    var x = obs.x;
    var y = obs.y;
    var w = obs.w;
    var h = obs.h;
    var isChoco = obs.variant === 'choco';

    ctx.save();

    // 投影
    ctx.fillStyle = 'rgba(24, 34, 24, 0.24)';
    roundRectPath(ctx, x + 4, y + 6, w, h, 10);
    ctx.fill();

    // 底层饼干 + 奶油夹心边缘
    ctx.fillStyle = isChoco ? '#451a03' : '#b45309';
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();

    // 白色香草奶油夹心层
    ctx.fillStyle = '#fffbeb';
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 6, 8);
    ctx.fill();

    // 顶层饼干面
    ctx.fillStyle = isChoco ? '#6b3410' : '#eab308';
    roundRectPath(ctx, x + 3, y + 2, w - 6, h - 10, 7);
    ctx.fill();

    // 饼干气孔压花点
    ctx.fillStyle = isChoco ? '#3b1806' : '#b45309';
    var step = 22;
    for (var px = x + 16; px <= x + w - 16; px += step) {
      for (var py = y + 11; py <= y + h - 15; py += step) {
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawObstacles(ctx, mapApi, view) {
    if (!mapApi) return;
    var list = mapApi.getObstacles();
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.shape === 'circle') {
        if (o.x + o.r < view.minX || o.x - o.r > view.maxX || o.y + o.r < view.minY || o.y - o.r > view.maxY) continue;
        drawSodaCanObstacle(ctx, o);
      } else {
        if (o.x + o.w < view.minX || o.x > view.maxX || o.y + o.h < view.minY || o.y > view.maxY) continue;
        if (o.kind === 'milk_carton') drawMilkCartonObstacle(ctx, o);
        else drawBiscuitWallObstacle(ctx, o);
      }
    }
  }

  /* ========================================================================
     4. 动态可引爆高压红可乐罐、焦糖布丁墙 & 地面补给拾取物
     ======================================================================== */

  function drawDetonatableBarrels(ctx, mapApi, time) {
    if (!mapApi) return;
    var barrels = mapApi.getBarrels();
    for (var i = 0; i < barrels.length; i++) {
      var b = barrels[i];
      if (!b.alive) continue;
      var r = b.radius || 24;
      var wobble = Math.sin(b.wobblePhase || 0) * (b.detonating ? 0.22 : 0.08);

      ctx.save();
      ctx.translate(b.x, b.y);

      // 爆破警戒光圈（即将连锁引爆时闪烁）
      if (b.detonating) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 10 + Math.sin(time * 28) * 4, 0, TWO_PI);
        ctx.stroke();
      }

      // 接地阴影
      ctx.fillStyle = 'rgba(24, 34, 24, 0.26)';
      ctx.beginPath();
      ctx.ellipse(3, 7, r * 0.96, r * 0.85, 0, 0, TWO_PI);
      ctx.fill();

      ctx.rotate(wobble);

      // 高压红可乐罐身
      var cg = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.1, 0, 0, r);
      cg.addColorStop(0, b.hitFlash > 0.1 ? '#ffffff' : '#ff8585');
      cg.addColorStop(0.45, b.hitFlash > 0.1 ? '#fef08a' : '#ef4444');
      cg.addColorStop(1, '#991b1b');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();

      // 银色罐口环
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, TWO_PI);
      ctx.stroke();

      // 黄色高压爆炸感叹标
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45);
      ctx.lineTo(r * 0.42, r * 0.34);
      ctx.lineTo(-r * 0.42, r * 0.34);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#7f1d1d';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, r * 0.08);

      // 顶部引信火花
      var sparkR = 4 + Math.sin(time * 18 + b.id) * 1.8;
      var sg = ctx.createRadialGradient(r * 0.35, -r * 0.72, 0.5, r * 0.35, -r * 0.72, sparkR * 1.8);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.5, '#fde047');
      sg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(r * 0.35, -r * 0.72, sparkR * 1.8, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawPuddingWalls(ctx, mapApi, time) {
    if (!mapApi) return;
    var walls = mapApi.getPuddingWalls();
    for (var i = 0; i < walls.length; i++) {
      var pw = walls[i];
      if (pw.hp <= 0) continue;

      var wob = pw.wobble || 0;
      var sx = 1 + Math.sin(time * 18 + pw.id) * wob * 0.08;
      var sy = 1 - Math.sin(time * 18 + pw.id) * wob * 0.08;
      var cx = pw.x + pw.w * 0.5;
      var cy = pw.y + pw.h * 0.5;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.translate(-pw.w * 0.5, -pw.h * 0.5);

      // 阴影
      ctx.fillStyle = 'rgba(24, 34, 24, 0.24)';
      roundRectPath(ctx, 4, 6, pw.w, pw.h, 11);
      ctx.fill();

      // Q 弹金黄布丁主体
      var pg = ctx.createLinearGradient(0, 0, 0, pw.h);
      pg.addColorStop(0, pw.hitFlash > 0.1 ? '#ffffff' : '#fef08a');
      pg.addColorStop(0.55, '#facc15');
      pg.addColorStop(1, '#eab308');
      ctx.fillStyle = pg;
      roundRectPath(ctx, 0, 0, pw.w, pw.h, 11);
      ctx.fill();

      // 顶部深棕焦糖酱层
      ctx.fillStyle = '#78350f';
      roundRectPath(ctx, 3, 2, pw.w - 6, Math.min(13, pw.h * 0.32), 7);
      ctx.fill();

      // 奶油高光条
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      roundRectPath(ctx, 8, 5, Math.max(12, pw.w * 0.35), 4, 2);
      ctx.fill();

      // 耐久度细条
      var ratio = clamp(pw.hp / Math.max(1, pw.maxHp), 0, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(6, pw.h - 7, pw.w - 12, 4);
      ctx.fillStyle = ratio > 0.4 ? '#4ade80' : '#f87171';
      ctx.fillRect(6, pw.h - 7, (pw.w - 12) * ratio, 4);

      ctx.restore();
    }
  }

  function drawPickups(ctx, mapApi, time) {
    if (!mapApi) return;
    var list = mapApi.getPickups();
    for (var i = 0; i < list.length; i++) {
      var pk = list[i];
      if (pk.collected) continue;
      var bob = Math.sin(pk.bobPhase || time * 4) * 4;
      var r = pk.radius || 18;

      ctx.save();
      ctx.translate(pk.x, pk.y);

      // 地面光环
      ctx.fillStyle = 'rgba(20, 32, 22, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.85, r * 0.85, r * 0.32, 0, 0, TWO_PI);
      ctx.fill();

      ctx.translate(0, bob);

      if (pk.kind === 'exp_core') {
        // Boss 掉落超大金色升级经验核
        var pulseR = r * (1.28 + Math.sin(time * 7) * 0.14);
        var aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, pulseR);
        aura.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        aura.addColorStop(0.55, 'rgba(250, 204, 21, 0.55)');
        aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#78350f';
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('EXP核', 0, 0);
      } else if (pk.kind === 'heal') {
        // 草莓奶回血箱
        roundRectPath(ctx, -14, -14, 28, 28, 8);
        ctx.fillStyle = '#f472b6';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3, -8, 6, 16);
        ctx.fillRect(-8, -3, 16, 6);
      } else {
        // 零食弹药箱
        roundRectPath(ctx, -15, -13, 30, 26, 7);
        ctx.fillStyle = '#16a34a';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('弹药', 0, 0);
      }

      ctx.restore();
    }
  }

  /* ========================================================================
     5. 弹道、脆片手雷抛物线、奶昔激光、敌方炮弹与爆破特效
     ======================================================================== */

  function drawPlacementPreview(ctx, player, mapApi, aimPreview) {
    if (!player || player.hp <= 0 || !global.CrisisWeapons || !mapApi) return;
    var wid = global.CrisisWeapons.getCurrentWeaponId();
    var def = global.CrisisWeapons.getWeaponDef(wid);
    if (!def) return;

    var previewActive = !!(aimPreview && aimPreview.active);
    var previewAngle = previewActive ? aimPreview.angle : (player.aimAngle || 0);

    if (wid === 'cola_barrel') {
      var spot = mapApi.findPlacementSpot(player.x, player.y, previewAngle, def.placeRange || 120, def.barrelRadius || 24);
      if (!spot) return;
      ctx.save();
      if (previewActive) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(spot.x, spot.y);
        ctx.stroke();
      }
      ctx.strokeStyle = previewActive ? 'rgba(239, 68, 68, 0.92)' : 'rgba(239, 68, 68, 0.72)';
      ctx.fillStyle = previewActive ? 'rgba(239, 68, 68, 0.24)' : 'rgba(239, 68, 68, 0.16)';
      ctx.lineWidth = previewActive ? 2.6 : 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, def.barrelRadius || 24, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (wid === 'pudding_wall') {
      var wSpot = mapApi.findPlacementSpot(player.x, player.y, previewAngle, def.placeRange || 122, 30);
      if (!wSpot) return;
      var horiz = Math.abs(Math.sin(previewAngle)) >= Math.abs(Math.cos(previewAngle));
      var pw = horiz ? (def.wallLong || 92) : (def.wallShort || 38);
      var ph = horiz ? (def.wallShort || 38) : (def.wallLong || 92);
      ctx.save();
      if (previewActive) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(wSpot.x, wSpot.y);
        ctx.stroke();
      }
      ctx.strokeStyle = previewActive ? 'rgba(250, 204, 21, 0.96)' : 'rgba(250, 204, 21, 0.78)';
      ctx.fillStyle = previewActive ? 'rgba(250, 204, 21, 0.26)' : 'rgba(250, 204, 21, 0.18)';
      ctx.lineWidth = previewActive ? 2.6 : 2;
      ctx.setLineDash([5, 4]);
      roundRectPath(ctx, wSpot.x - pw * 0.5, wSpot.y - ph * 0.5, pw, ph, 9);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (wid === 'chip_grenade' && previewActive) {
      var throwDist = aimPreview.throwDist || Math.round(((def.minRange || 110) + (def.maxRange || 520)) * 0.52);
      var tx = clamp(
        player.x + Math.cos(previewAngle) * throwDist,
        mapApi.border + 20,
        mapApi.width - mapApi.border - 20
      );
      var ty = clamp(
        player.y + Math.sin(previewAngle) * throwDist,
        mapApi.border + 20,
        mapApi.height - mapApi.border - 20
      );
      var mods = global.CrisisWeapons.getModifiers ? global.CrisisWeapons.getModifiers() : { blastMult: 1 };
      var blastR = Math.round((def.explosionRadius || 160) * (mods.blastMult || 1));

      ctx.save();
      // 投掷方向引导虚线
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.78)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // 爆破范围预警外圈
      ctx.fillStyle = 'rgba(249, 115, 22, 0.12)';
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.58)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, blastR, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      // 落点准心内圈
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 14, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(tx, ty, 3.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    } else if (previewActive && aimPreview.hasDragged) {
      // 枪械 / 激光炮使用右摇杆拖拽瞄准时的简洁方向准线
      var lineLen = wid === 'milkshake_rail' ? 240 : 145;
      ctx.save();
      ctx.strokeStyle = wid === 'milkshake_rail' ? 'rgba(244, 114, 182, 0.62)' : 'rgba(255, 224, 102, 0.52)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(player.x + Math.cos(previewAngle) * 26, player.y + Math.sin(previewAngle) * 26);
      ctx.lineTo(player.x + Math.cos(previewAngle) * lineLen, player.y + Math.sin(previewAngle) * lineLen);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawWeaponsLayer(ctx) {
    var wApi = global.CrisisWeapons;
    if (!wApi) return;

    // 1) 奶昔激光炮贯穿光束
    var beams = wApi.getBeams();
    for (var bi = 0; bi < beams.length; bi++) {
      var bm = beams[bi];
      var alpha = clamp(bm.life / Math.max(0.01, bm.maxLife), 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + (0.45 * alpha).toFixed(2) + ')';
      ctx.lineWidth = bm.width * 1.45 * alpha;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(244, 114, 182, ' + (0.88 * alpha).toFixed(2) + ')';
      ctx.lineWidth = bm.width * 0.85 * alpha;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(2) + ')';
      ctx.lineWidth = bm.width * 0.34 * alpha;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) 玩家直线弹丸（珍珠弹 / 焦糖爆米花）
    var projs = wApi.getProjectiles();
    for (var pi = 0; pi < projs.length; pi++) {
      var p = projs[pi];
      ctx.save();
      // 短尾迹
      ctx.strokeStyle = p.weaponId === 'popcorn_shotgun' ? 'rgba(251, 191, 36, 0.45)' : 'rgba(255, 212, 71, 0.38)';
      ctx.lineWidth = p.radius * 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      if (p.weaponId === 'popcorn_shotgun') {
        // 蓬松金黄爆米花
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(p.x + 2, p.y + 1, p.radius * 0.55, 0, TWO_PI);
        ctx.fill();
      } else {
        // 黑糖珍珠弹丸 + 奶油高光点
        ctx.fillStyle = '#29150c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.3, p.y - p.radius * 0.3, p.radius * 0.34, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3) 抛物线脆片手雷
    var grens = wApi.getGrenades();
    for (var gi = 0; gi < grens.length; gi++) {
      var g = grens[gi];
      // 落点预警虚线圆
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(g.targetX, g.targetY, g.explosionRadius * 0.35, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      // 地面影子
      ctx.fillStyle = 'rgba(20, 30, 20, 0.25)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + 6, 9, 4, 0, 0, TWO_PI);
      ctx.fill();

      // 空中旋转金黄脆片三角
      ctx.translate(g.x, g.y - (g.z || 0));
      ctx.rotate(g.spin || 0);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(10, 8);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemyProjectiles(ctx, enemyApi, time) {
    if (!enemyApi) return;
    var list = enemyApi.getEnemyProjectiles();
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      ctx.save();

      if (p.hasTargetPoint) {
        // 小橘子爆裂炮弹目标预警圈
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.52)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(p.targetX, p.targetY, (p.explodeRadius || 115) * 0.65, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (p.kind === 'sonic_wave') {
        // 袋鼠追踪音波弧环
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle || 0);
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 3, -0.9, 0.9);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-5, 0, p.radius * 0.7, -0.8, 0.8);
        ctx.stroke();
      } else {
        // 高对比度恶魔火球风格炮弹（外光晕 + 亮白/金黄核心）
        var og = ctx.createRadialGradient(p.x, p.y, p.radius * 0.15, p.x, p.y, p.radius * 1.45);
        og.addColorStop(0, p.coreColor || '#fffbeb');
        og.addColorStop(0.55, p.color || '#ef4444');
        og.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 1.45, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = p.coreColor || '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.2, p.y - p.radius * 0.2, p.radius * 0.45, 0, TWO_PI);
        ctx.fill();

        // 小橘子炮弹顶部小绿叶
        if (p.kind === 'orange_bomb') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(p.x + 2, p.y - p.radius * 0.9, 5, 2.5, -0.4 + Math.sin(time * 12) * 0.2, 0, TWO_PI);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  function drawExplosionsAndParticles(ctx) {
    var wApi = global.CrisisWeapons;
    if (!wApi) return;

    var exps = wApi.getExplosions();
    for (var i = 0; i < exps.length; i++) {
      var ex = exps[i];
      var t = 1 - clamp(ex.life / Math.max(0.01, ex.maxLife), 0, 1);
      var alpha = 1 - t;
      var curR = ex.radius * (0.28 + t * 0.76);

      ctx.save();
      var grad = ctx.createRadialGradient(ex.x, ex.y, curR * 0.1, ex.x, ex.y, curR);
      if (ex.kind === 'cola') {
        grad.addColorStop(0, 'rgba(255, 255, 255, ' + (0.85 * alpha).toFixed(2) + ')');
        grad.addColorStop(0.45, 'rgba(251, 146, 60, ' + (0.62 * alpha).toFixed(2) + ')');
        grad.addColorStop(0.82, 'rgba(239, 68, 68, ' + (0.38 * alpha).toFixed(2) + ')');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else {
        grad.addColorStop(0, 'rgba(254, 240, 138, ' + (0.85 * alpha).toFixed(2) + ')');
        grad.addColorStop(0.6, 'rgba(245, 158, 11, ' + (0.50 * alpha).toFixed(2) + ')');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, curR, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.75 * alpha).toFixed(2) + ')';
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, curR * 0.94, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    var pts = wApi.getParticles();
    for (var pi = 0; pi < pts.length; pi++) {
      var pt = pts[pi];
      var a = clamp(pt.life / Math.max(0.01, pt.maxLife), 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (0.5 + a * 0.5), 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawDamageTexts(ctx) {
    var wApi = global.CrisisWeapons;
    if (!wApi) return;
    var texts = wApi.getDamageTexts();
    for (var i = 0; i < texts.length; i++) {
      var item = texts[i];
      var a = clamp(item.life / Math.max(0.01, item.maxLife), 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '900 ' + Math.round(14 * (item.scale || 1)) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.strokeText(item.text, item.x, item.y);
      ctx.fillStyle = item.color || '#ffffff';
      ctx.fillText(item.text, item.x, item.y);
      ctx.restore();
    }
  }

  /* ========================================================================
     6. 实体层绘制（按 Y 轴排序，保证前后遮挡自然立体）
     ======================================================================== */

  function drawEntities(ctx, player, enemyApi, view, time) {
    var sprites = global.CrisisSprites;
    var renderables = [];

    if (player && player.hp > 0) {
      renderables.push({ sortY: player.y, isPlayer: true, ref: player });
    }

    var enemies = enemyApi ? enemyApi.getEnemies() : [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      var pad = (e.radius || 24) + 60;
      if (e.x + pad < view.minX || e.x - pad > view.maxX || e.y + pad < view.minY || e.y - pad > view.maxY) continue;
      renderables.push({ sortY: e.y, isPlayer: false, ref: e });
    }

    renderables.sort(function (a, b) { return a.sortY - b.sortY; });

    for (var k = 0; k < renderables.length; k++) {
      var item = renderables[k];
      if (item.isPlayer) {
        drawPlayerEntity(ctx, item.ref, sprites, time);
      } else {
        drawEnemyEntity(ctx, item.ref, sprites, time);
      }
    }
  }

  function drawPlayerEntity(ctx, p, sprites, time) {
    var wApi = global.CrisisWeapons;
    var weaponId = wApi ? wApi.getCurrentWeaponId() : 'pearl_pistol';
    var recoil = wApi ? wApi.getRecoil() : 0;
    var flash = wApi ? wApi.getMuzzleFlash() : 0;

    // 翻滚无敌拖尾光环
    if (p.rollTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.radius || 20) + 6, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    var blinkHide = p.invulnTimer > 0 && p.rollTimer <= 0 && (Math.floor(time * 24) % 2 === 0);
    if (!blinkHide) {
      if (sprites && typeof sprites.drawPlayer === 'function') {
        sprites.drawPlayer(ctx, p.x, p.y, p.aimAngle || 0, weaponId, {
          movePhase: p.movePhase || 0,
          isMoving: !!p.isMoving,
          isRolling: p.rollTimer > 0,
          recoil: recoil,
          muzzleFlash: flash,
          hitFlash: p.hitFlash || 0
        });
      } else {
        drawFallbackPlayer(ctx, p.x, p.y, p.aimAngle || 0);
      }
    }

    // 袋鼠音波命中后的晕眩星星提示
    if (p.invertTimer > 0) {
      ctx.save();
      ctx.fillStyle = '#f472b6';
      ctx.font = '900 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫 音波晕眩', p.x, p.y - 36 + Math.sin(time * 10) * 2);
      ctx.restore();
    }
  }

  function drawEnemyEntity(ctx, e, sprites, time) {
    var tele = 0;
    if (e.aiState === 'telegraph' || e.aiState === 'windup') {
      tele = 0.85;
    }

    if (sprites && typeof sprites.drawCharacter === 'function') {
      sprites.drawCharacter(ctx, e.spriteId, e.x, e.y, e.radius, {
        facing: e.facing || 1,
        movePhase: e.movePhase || 0,
        hitFlash: e.hitFlash || 0,
        attackTelegraph: tele,
        isBoss: !!e.isBoss,
        isLaughing: !!e.isLaughing,
        laughPhase: e.laughPhase || 0,
        laughBurst: e.laughBurst || 0
      });
    } else {
      drawFallbackCharacter(ctx, e.x, e.y, e.radius, {
        facing: e.facing || 1,
        hitFlash: e.hitFlash || 0
      });
    }

    // 甲龙缩壳护盾特效环
    if (e.shellShieldTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 8 + Math.sin(time * 16) * 2, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // 精英怪 / 受伤小怪紧凑血条
    if (!e.isBoss && (e.hp < e.maxHp || e.isElite)) {
      var bw = e.isElite ? 44 : 32;
      var bh = e.isElite ? 5 : 4;
      var bx = e.x - bw * 0.5;
      var by = e.y - e.radius - 12;
      var ratio = clamp(e.hp / Math.max(1, e.maxHp), 0, 1);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = e.isElite ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, by, bw * ratio, bh);
    }

    // Boss 头顶名称徽标
    if (e.isBoss) {
      ctx.save();
      ctx.font = '900 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(e.name, e.x, e.y - e.radius - 10);
      ctx.fillStyle = '#fde047';
      ctx.fillText(e.name, e.x, e.y - e.radius - 10);
      ctx.restore();
    }
  }

  /* ========================================================================
     7. 主画布与右上角小地图渲染入口
     ======================================================================== */

  function renderWorld(ctx, viewW, viewH, state) {
    if (!ctx) return;
    var mapApi = global.CrisisMap;
    var enemyApi = global.CrisisEnemies;
    var player = state.player;
    var cam = state.camera || { x: 0, y: 0 };
    var time = state.time || 0;

    ctx.save();
    ctx.clearRect(0, 0, viewW, viewH);

    // 屏幕震动偏移
    var shakeX = state.shakeX || 0;
    var shakeY = state.shakeY || 0;
    ctx.translate(-cam.x + shakeX, -cam.y + shakeY);

    var view = {
      minX: cam.x - 80,
      maxX: cam.x + viewW + 80,
      minY: cam.y - 80,
      maxY: cam.y + viewH + 80
    };

    drawPlazaFloor(ctx, mapApi, view);
    drawPickups(ctx, mapApi, time);
    drawPlacementPreview(ctx, player, mapApi, state.aimPreview || null);
    drawObstacles(ctx, mapApi, view);
    drawPuddingWalls(ctx, mapApi, time);
    drawDetonatableBarrels(ctx, mapApi, time);
    drawEntities(ctx, player, enemyApi, view, time);
    drawWeaponsLayer(ctx);
    drawEnemyProjectiles(ctx, enemyApi, time);
    drawExplosionsAndParticles(ctx);
    drawDamageTexts(ctx);

    ctx.restore();
  }

  function renderMinimap(mctx, mw, mh, player) {
    if (!mctx) return;
    var mapApi = global.CrisisMap;
    var enemyApi = global.CrisisEnemies;
    var W = mapApi ? mapApi.width : 2000;
    var H = mapApi ? mapApi.height : 1440;
    var sx = mw / W;
    var sy = mh / H;

    mctx.clearRect(0, 0, mw, mh);

    // 背景
    mctx.fillStyle = 'rgba(18, 34, 24, 0.86)';
    mctx.fillRect(0, 0, mw, mh);

    // 静态掩体
    if (mapApi) {
      var obs = mapApi.getObstacles();
      mctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      for (var i = 0; i < obs.length; i++) {
        var o = obs[i];
        if (o.shape === 'circle') {
          mctx.beginPath();
          mctx.arc(o.x * sx, o.y * sy, Math.max(2, o.r * sx), 0, TWO_PI);
          mctx.fill();
        } else {
          mctx.fillRect(o.x * sx, o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy));
        }
      }

      // 焦糖布丁路障
      var walls = mapApi.getPuddingWalls();
      mctx.fillStyle = '#facc15';
      for (var w = 0; w < walls.length; w++) {
        var pw = walls[w];
        mctx.fillRect(pw.x * sx, pw.y * sy, Math.max(2, pw.w * sx), Math.max(2, pw.h * sy));
      }

      // 可引爆红可乐罐
      var barrels = mapApi.getBarrels();
      mctx.fillStyle = '#fb923c';
      for (var b = 0; b < barrels.length; b++) {
        var br = barrels[b];
        if (!br.alive) continue;
        mctx.beginPath();
        mctx.arc(br.x * sx, br.y * sy, 2.2, 0, TWO_PI);
        mctx.fill();
      }

      // 补给箱与经验核
      var pks = mapApi.getPickups();
      for (var p = 0; p < pks.length; p++) {
        var pk = pks[p];
        if (pk.collected) continue;
        mctx.fillStyle = pk.kind === 'exp_core' ? '#fde047' : '#4ade80';
        mctx.beginPath();
        mctx.arc(pk.x * sx, pk.y * sy, pk.kind === 'exp_core' ? 3.2 : 2.2, 0, TWO_PI);
        mctx.fill();
      }
    }

    // 敌人与 Boss 红点
    if (enemyApi) {
      var enemies = enemyApi.getEnemies();
      for (var eIdx = 0; eIdx < enemies.length; eIdx++) {
        var e = enemies[eIdx];
        if (!e || e.dead || e.hp <= 0) continue;
        mctx.fillStyle = e.isBoss ? '#ff3b3b' : '#f87171';
        mctx.beginPath();
        mctx.arc(e.x * sx, e.y * sy, e.isBoss ? 4.2 : 1.9, 0, TWO_PI);
        mctx.fill();
      }
    }

    // 主角白金光点
    if (player && player.hp > 0) {
      mctx.fillStyle = '#ffffff';
      mctx.beginPath();
      mctx.arc(player.x * sx, player.y * sy, 3.2, 0, TWO_PI);
      mctx.fill();
    }
  }

  global.CrisisRenderer = {
    renderWorld: renderWorld,
    renderMinimap: renderMinimap
  };
})(window);
