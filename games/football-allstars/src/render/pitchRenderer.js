(function (global) {
  'use strict';

  var FAS = (global.FAS = global.FAS || {});

  var Z_PROJ = 0.85;

  function resolvePitchSpec(pitch) {
    var cfg = (FAS.Config && FAS.Config.PITCH) || {};
    var p = pitch || cfg;

    var width = p.WIDTH || p.width || cfg.WIDTH || cfg.width || 2600;
    var height = p.HEIGHT || p.height || cfg.HEIGHT || cfg.height || 1600;
    var margin = (p.MARGIN !== undefined ? p.MARGIN : (p.margin !== undefined ? p.margin : (cfg.MARGIN !== undefined ? cfg.MARGIN : 320)));

    var goalWidth = p.GOAL_WIDTH || p.goalWidth || cfg.GOAL_WIDTH || 260;
    var goalDepth = p.GOAL_DEPTH || p.goalDepth || cfg.GOAL_DEPTH || 90;
    var goalHeight = p.GOAL_HEIGHT || p.goalHeight || cfg.GOAL_HEIGHT || 95;

    var centerX = width * 0.5;
    var centerY = height * 0.5;

    return {
      width: width,
      height: height,
      margin: margin,
      centerX: centerX,
      centerY: centerY,
      centerCircleRadius: p.CENTER_CIRCLE_RADIUS || p.centerCircleRadius || 200,
      penaltyWidth: p.PENALTY_AREA_WIDTH || p.penaltyAreaWidth || 390,
      penaltyHeight: p.PENALTY_AREA_HEIGHT || p.penaltyAreaHeight || 860,
      goalAreaWidth: p.GOAL_AREA_WIDTH || p.goalAreaWidth || 140,
      goalAreaHeight: p.GOAL_AREA_HEIGHT || p.goalAreaHeight || 440,
      penaltySpotDist: p.PENALTY_SPOT_DIST || p.penaltySpotDist || 270,
      cornerArcRadius: p.CORNER_ARC_RADIUS || p.cornerArcRadius || 42,
      goalWidth: goalWidth,
      goalDepth: goalDepth,
      goalHeight: goalHeight,
      goalTopY: centerY - goalWidth * 0.5,
      goalBottomY: centerY + goalWidth * 0.5
    };
  }

  /**
   * 2.5D 大球场渲染器
   * - 静态草皮条纹、标线、缓冲草皮、广告牌、看台、替补席、泛光灯基础光晕离线缓存至离屏 Canvas
   * - 拆分 drawBase 与 drawGoalForeground，确保 2.5D 立体球门遮挡关系正确
   * - 全程零 ctx.shadowBlur
   */
  function PitchRenderer() {
    this._cacheCanvas = null;
    this._cacheKey = '';
    this._spec = resolvePitchSpec(null);
  }

  PitchRenderer.prototype._buildCache = function (spec) {
    var totalW = Math.ceil(spec.width + spec.margin * 2);
    var totalH = Math.ceil(spec.height + spec.margin * 2);
    var key = totalW + 'x' + totalH + ':' + spec.width + 'x' + spec.height;
    if (this._cacheCanvas && this._cacheKey === key) return;

    var canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    var ctx = canvas.getContext('2d');

    ctx.save();
    ctx.translate(spec.margin, spec.margin);

    this._drawOuterStadium(ctx, spec);
    this._drawTurfStripes(ctx, spec);
    this._drawPitchMarkings(ctx, spec);
    this._drawAdvertisingBoards(ctx, spec);
    this._drawTeamBenches(ctx, spec);
    this._drawCornerFloodlights(ctx, spec);

    ctx.restore();

    this._cacheCanvas = canvas;
    this._cacheKey = key;
  };

  /**
   * 外围缓冲区深色草皮、跑道边与南北看台层次
   */
  PitchRenderer.prototype._drawOuterStadium = function (ctx, s) {
    var m = s.margin;
    var w = s.width;
    var h = s.height;

    // 1. 最外层暗夜球场基底
    ctx.fillStyle = '#0e1726';
    ctx.fillRect(-m, -m, w + m * 2, h + m * 2);

    // 2. 缓冲区深色草皮（围绕球场 130px）
    var apronPad = 135;
    ctx.fillStyle = '#1b4d2b';
    ctx.fillRect(-apronPad, -apronPad, w + apronPad * 2, h + apronPad * 2);

    // 缓冲区微妙暗角渐变
    var apronGrad = ctx.createLinearGradient(0, -apronPad, 0, h + apronPad);
    apronGrad.addColorStop(0, 'rgba(8, 24, 14, 0.35)');
    apronGrad.addColorStop(0.15, 'rgba(8, 24, 14, 0.0)');
    apronGrad.addColorStop(0.85, 'rgba(8, 24, 14, 0.0)');
    apronGrad.addColorStop(1, 'rgba(8, 24, 14, 0.42)');
    ctx.fillStyle = apronGrad;
    ctx.fillRect(-apronPad, -apronPad, w + apronPad * 2, h + apronPad * 2);

    // 缓冲区外圈水泥通道
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.strokeRect(-apronPad - 7, -apronPad - 7, w + (apronPad + 7) * 2, h + (apronPad + 7) * 2);

    // 3. 南北两侧简洁观众看台层次
    this._drawGrandstand(ctx, s, -m, -apronPad - 14, true);   // 北看台
    this._drawGrandstand(ctx, s, h + apronPad + 14, h + m, false); // 南看台

    // 4. 东西两侧低矮看台与球员通道提示
    this._drawSideStand(ctx, -m, -apronPad - 14, s);
    this._drawSideStand(ctx, w + apronPad + 14, w + m, s);
  };

  PitchRenderer.prototype._drawGrandstand = function (ctx, s, yStart, yEnd, isNorth) {
    var m = s.margin;
    var left = -m + 20;
    var right = s.width + m - 20;
    var standW = right - left;
    var standH = yEnd - yStart;
    if (standH <= 8) return;

    // 看台底色
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(left, yStart, standW, standH);

    // 多排阶梯座位层次
    var tiers = 6;
    var tierH = standH / tiers;
    for (var i = 0; i < tiers; i++) {
      var ty = yStart + i * tierH;
      var depthIdx = isNorth ? (tiers - 1 - i) : i;
      var shade = 28 + depthIdx * 7;
      ctx.fillStyle = 'rgb(' + shade + ',' + (shade + 10) + ',' + (shade + 24) + ')';
      ctx.fillRect(left, ty, standW, tierH - 2);

      // 阶梯高亮边
      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.fillRect(left, isNorth ? (ty + tierH - 3) : ty, standW, 2);

      // 抽象彩色观众席点阵（离线绘制，零运行时开销）
      var seatStep = 26;
      for (var sx = left + 36; sx < right - 36; sx += seatStep) {
        // 留出过道楼梯
        var rel = (sx - left) % 360;
        if (rel < 24) continue;

        // 主客队色块分布：左侧偏蓝，右侧偏红，中间点缀金色/白色
        var ratio = (sx - left) / standW;
        var hash = Math.abs(Math.sin(sx * 0.17 + i * 3.13));
        if (hash < 0.22) continue; // 少量空位

        if (ratio < 0.45) {
          ctx.fillStyle = hash > 0.78 ? '#93c5fd' : '#2563eb';
        } else if (ratio > 0.55) {
          ctx.fillStyle = hash > 0.78 ? '#fca5a5' : '#dc2626';
        } else {
          ctx.fillStyle = hash > 0.75 ? '#facc15' : '#cbd5e1';
        }
        ctx.fillRect(sx, ty + tierH * 0.3, 12, Math.max(4, tierH * 0.42));
      }
    }

    // 看台过道楼梯
    ctx.fillStyle = '#475569';
    for (var ax = left + 36; ax < right - 36; ax += 360) {
      ctx.fillRect(ax, yStart, 18, standH);
    }

    // 看台前排护栏阴影（无 shadowBlur）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(left, isNorth ? (yEnd - 6) : yStart, standW, 6);
  };

  PitchRenderer.prototype._drawSideStand = function (ctx, xStart, xEnd, s) {
    var standW = xEnd - xStart;
    if (standW <= 8) return;
    var top = -135;
    var bottom = s.height + 135;
    var standH = bottom - top;

    ctx.fillStyle = '#172033';
    ctx.fillRect(xStart, top, standW, standH);

    var cols = 4;
    var colW = standW / cols;
    for (var c = 0; c < cols; c++) {
      ctx.fillStyle = c % 2 === 0 ? 'rgba(51, 65, 85, 0.55)' : 'rgba(30, 41, 59, 0.75)';
      ctx.fillRect(xStart + c * colW, top + 12, colW - 2, standH - 24);
    }
  };

  /**
   * 2600 x 1600 高质感交替深浅草皮条纹
   */
  PitchRenderer.prototype._drawTurfStripes = function (ctx, s) {
    var w = s.width;
    var h = s.height;

    // 有效球场外侧柔和暗影边框（模拟草坪修剪边缘）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(-6, -6, w + 12, h + 12);

    var stripeCount = 20;
    var stripeW = w / stripeCount;

    for (var i = 0; i < stripeCount; i++) {
      ctx.fillStyle = (i % 2 === 0) ? '#2b8a3e' : '#257a36';
      ctx.fillRect(i * stripeW, 0, stripeW + 0.5, h);
    }

    // 横向微弱修剪格纹，增强大球场质感
    var rowCount = 10;
    var rowH = h / rowCount;
    for (var r = 0; r < rowCount; r++) {
      if (r % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.fillRect(0, r * rowH, w, rowH);
      }
    }

    // 中央微亮灯光聚光渐变（无 shadowBlur）
    var centerGlow = ctx.createRadialGradient(
      s.centerX, s.centerY, 120,
      s.centerX, s.centerY, w * 0.62
    );
    centerGlow.addColorStop(0, 'rgba(180, 255, 190, 0.09)');
    centerGlow.addColorStop(0.65, 'rgba(255, 255, 255, 0.0)');
    centerGlow.addColorStop(1, 'rgba(5, 25, 12, 0.20)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);
  };

  /**
   * 高对比度球场标线
   */
  PitchRenderer.prototype._drawPitchMarkings = function (ctx, s) {
    var w = s.width;
    var h = s.height;
    var cx = s.centerX;
    var cy = s.centerY;

    // 先绘制微弱深色底边提升草坪对比度
    var passes = [
      { color: 'rgba(10, 42, 18, 0.35)', width: 8 },
      { color: 'rgba(248, 252, 255, 0.94)', width: 4.5 }
    ];

    for (var p = 0; p < passes.length; p++) {
      ctx.strokeStyle = passes[p].color;
      ctx.lineWidth = passes[p].width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 1. 边线与底线
      ctx.strokeRect(0, 0, w, h);

      // 2. 中线
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();

      // 3. 中圈
      ctx.beginPath();
      ctx.arc(cx, cy, s.centerCircleRadius, 0, Math.PI * 2);
      ctx.stroke();

      // 4. 左右大禁区
      var penTop = cy - s.penaltyHeight * 0.5;
      ctx.strokeRect(0, penTop, s.penaltyWidth, s.penaltyHeight);
      ctx.strokeRect(w - s.penaltyWidth, penTop, s.penaltyWidth, s.penaltyHeight);

      // 5. 左右小禁区
      var gaTop = cy - s.goalAreaHeight * 0.5;
      ctx.strokeRect(0, gaTop, s.goalAreaWidth, s.goalAreaHeight);
      ctx.strokeRect(w - s.goalAreaWidth, gaTop, s.goalAreaWidth, s.goalAreaHeight);

      // 6. 左右罚球弧（位于大禁区外侧）
      var arcR = s.centerCircleRadius;
      var dx = s.penaltyWidth - s.penaltySpotDist;
      if (arcR > dx) {
        var angle = Math.acos(dx / arcR);
        // 左侧罚球弧（向右凸出）
        ctx.beginPath();
        ctx.arc(s.penaltySpotDist, cy, arcR, -angle, angle);
        ctx.stroke();

        // 右侧罚球弧（向左凸出）
        ctx.beginPath();
        ctx.arc(w - s.penaltySpotDist, cy, arcR, Math.PI - angle, Math.PI + angle);
        ctx.stroke();
      }

      // 7. 四个角球弧
      var cr = s.cornerArcRadius;
      ctx.beginPath();
      ctx.arc(0, 0, cr, 0, Math.PI * 0.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w, 0, cr, Math.PI * 0.5, Math.PI);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w, h, cr, Math.PI, Math.PI * 1.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, h, cr, Math.PI * 1.5, Math.PI * 2);
      ctx.stroke();
    }

    // 8. 中圈开球点与左右点球点
    ctx.fillStyle = 'rgba(248, 252, 255, 0.96)';
    var spots = [
      { x: cx, y: cy, r: 9 },
      { x: s.penaltySpotDist, y: cy, r: 7 },
      { x: w - s.penaltySpotDist, y: cy, r: 7 }
    ];
    for (var i = 0; i < spots.length; i++) {
      ctx.beginPath();
      ctx.arc(spots[i].x, spots[i].y, spots[i].r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /**
   * 环形场边广告牌（LED 风格色块）
   */
  PitchRenderer.prototype._drawAdvertisingBoards = function (ctx, s) {
    var w = s.width;
    var h = s.height;
    var boardOffset = 108;
    var boardThick = 20;

    var palette = [
      { bg: '#0f172a', accent: '#38bdf8', text: 'FOOTBALL ALL-STARS' },
      { bg: '#1d4ed8', accent: '#facc15', text: 'FAS SUPER CUP' },
      { bg: '#b91c1c', accent: '#ffffff', text: '2.5D ARENA' },
      { bg: '#047857', accent: '#a7f3d0', text: 'FAIR PLAY' }
    ];

    // 北侧广告牌（留出替补席位置）
    this._drawBoardStripH(ctx, -60, w + 60, -boardOffset - boardThick, boardThick, palette, true);
    // 南侧广告牌
    this._drawBoardStripH(ctx, -60, w + 60, h + boardOffset, boardThick, palette, false);

    // 东西两侧广告牌（球门后方外侧）
    var sideOffset = 114;
    this._drawBoardStripV(ctx, -sideOffset - boardThick, -40, h + 40, boardThick, palette);
    this._drawBoardStripV(ctx, w + sideOffset, -40, h + 40, boardThick, palette);
  };

  PitchRenderer.prototype._drawBoardStripH = function (ctx, xStart, xEnd, y, thick, palette, isTop) {
    var segW = 240;
    var idx = 0;
    ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 地面投影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(xStart, isTop ? y + thick : y - 5, xEnd - xStart, 6);

    for (var x = xStart; x < xEnd; x += segW) {
      var sw = Math.min(segW - 4, xEnd - x);
      var item = palette[idx % palette.length];
      idx++;

      ctx.fillStyle = item.bg;
      ctx.fillRect(x, y, sw, thick);

      // LED 亮边
      ctx.fillStyle = item.accent;
      ctx.fillRect(x, y, sw, 3);
      ctx.fillRect(x, y + thick - 2, sw, 2);

      if (sw >= 120) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(item.text, x + sw * 0.5, y + thick * 0.54);
      }
    }
  };

  PitchRenderer.prototype._drawBoardStripV = function (ctx, x, yStart, yEnd, thick, palette) {
    var segH = 210;
    var idx = 0;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.fillRect(x + 3, yStart + 3, thick, yEnd - yStart);

    for (var y = yStart; y < yEnd; y += segH) {
      var sh = Math.min(segH - 4, yEnd - y);
      var item = palette[idx % palette.length];
      idx++;

      ctx.fillStyle = item.bg;
      ctx.fillRect(x, y, thick, sh);

      ctx.fillStyle = item.accent;
      ctx.fillRect(x, y, 3, sh);
      ctx.fillRect(x + thick - 3, y, 3, sh);
    }
  };

  /**
   * 北侧替补席（主蓝客红）
   */
  PitchRenderer.prototype._drawTeamBenches = function (ctx, s) {
    var benches = [
      { x: s.centerX - 380, color: '#2563eb', trim: '#93c5fd', label: 'BLUE BENCH' },
      { x: s.centerX + 140, color: '#dc2626', trim: '#fca5a5', label: 'RED BENCH' }
    ];
    var bw = 240;
    var bh = 46;
    var by = -94;

    for (var i = 0; i < benches.length; i++) {
      var b = benches[i];
      // 地面阴影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(b.x + 6, by + 10, bw, bh);

      // 棚顶
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(b.x, by, bw, bh);

      // 队色条纹
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, by, bw, 10);
      ctx.fillStyle = b.trim;
      ctx.fillRect(b.x, by + 10, bw, 3);

      // 座椅示意
      for (var sIdx = 0; sIdx < 6; sIdx++) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(b.x + 14 + sIdx * 36, by + 20, 26, 16);
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x + 16 + sIdx * 36, by + 22, 22, 6);
      }

      // 透明遮雨棚高光
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, by, bw, bh);
    }
  };

  /**
   * 四角泛光灯光晕氛围（预建径向渐变，严禁 shadowBlur）
   */
  PitchRenderer.prototype._drawCornerFloodlights = function (ctx, s) {
    var m = s.margin;
    var corners = [
      { tx: -m + 36, ty: -m + 36, lx: 180, ly: 140 },
      { tx: s.width + m - 36, ty: -m + 36, lx: s.width - 180, ly: 140 },
      { tx: -m + 36, ty: s.height + m - 36, lx: 180, ly: s.height - 140 },
      { tx: s.width + m - 36, ty: s.height + m - 36, lx: s.width - 180, ly: s.height - 140 }
    ];

    for (var i = 0; i < corners.length; i++) {
      var c = corners[i];

      // 投射到球场角的柔和光锥泛光
      var beamGrad = ctx.createRadialGradient(c.lx, c.ly, 20, c.lx, c.ly, 620);
      beamGrad.addColorStop(0, 'rgba(255, 250, 220, 0.14)');
      beamGrad.addColorStop(0.45, 'rgba(224, 242, 254, 0.06)');
      beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0.0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.arc(c.lx, c.ly, 620, 0, Math.PI * 2);
      ctx.fill();

      // 灯塔灯盘光晕
      var towerGlow = ctx.createRadialGradient(c.tx, c.ty, 6, c.tx, c.ty, 130);
      towerGlow.addColorStop(0, 'rgba(255, 252, 235, 0.85)');
      towerGlow.addColorStop(0.25, 'rgba(254, 249, 195, 0.35)');
      towerGlow.addColorStop(1, 'rgba(254, 249, 195, 0.0)');
      ctx.fillStyle = towerGlow;
      ctx.beginPath();
      ctx.arc(c.tx, c.ty, 130, 0, Math.PI * 2);
      ctx.fill();

      // 灯塔基座
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(c.tx, c.ty, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.arc(c.tx, c.ty, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /**
   * 实时微摆角旗（4 角）
   */
  PitchRenderer.prototype._drawCornerFlags = function (ctx, s, time) {
    var t = time || 0;
    var poleH = 44 * Z_PROJ;
    var corners = [
      { x: 0, y: 0, dir: 1 },
      { x: s.width, y: 0, dir: -1 },
      { x: 0, y: s.height, dir: 1 },
      { x: s.width, y: s.height, dir: -1 }
    ];

    for (var i = 0; i < corners.length; i++) {
      var c = corners[i];
      var wave = Math.sin(t * 4.2 + i * 1.4) * 5;
      var wave2 = Math.cos(t * 5.6 + i * 1.1) * 3;

      // 地面影子
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + 16, c.y + 8);
      ctx.stroke();

      // 旗杆（2.5D 竖直向上投影）
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y - poleH);
      ctx.stroke();

      // 飘动三角旗面
      var fx = c.x;
      var fy = c.y - poleH;
      var tipX = fx + c.dir * (20 + wave2);
      var tipY = fy + 6 + wave;

      ctx.fillStyle = (c.x === 0) ? '#38bdf8' : '#f87171';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(fx, fy + 14);
      ctx.closePath();
      ctx.fill();

      // 旗杆顶球
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /**
   * 绘制单个球门底层（地面阴影、球门内草坪、后底杆、后网）
   * 在实体（球员/足球）之前绘制
   */
  PitchRenderer.prototype._drawGoalBack = function (ctx, s, isLeft) {
    var gx = isLeft ? 0 : s.width;
    var backX = isLeft ? -s.goalDepth : (s.width + s.goalDepth);
    var topY = s.goalTopY;
    var botY = s.goalBottomY;
    var zLift = s.goalHeight * Z_PROJ;

    var minX = Math.min(gx, backX);
    var depth = Math.abs(backX - gx);

    // 1. 球门内部地面深色阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(minX, topY, depth, botY - topY);

    // 2. 后底固定杆（地面）
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, topY);
    ctx.lineTo(backX, topY);
    ctx.lineTo(backX, botY);
    ctx.lineTo(gx, botY);
    ctx.stroke();

    // 3. 后网背板（x = backX，高度从 z=0 到 z=goalHeight）
    ctx.fillStyle = 'rgba(241, 245, 249, 0.10)';
    ctx.fillRect(backX - (isLeft ? 2 : 0), topY - zLift, 2, (botY - topY) + zLift);

    // 后网网格线
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    var vSteps = 12;
    var stepY = (botY - topY) / vSteps;
    for (var i = 0; i <= vSteps; i++) {
      var ny = topY + i * stepY;
      ctx.moveTo(backX, ny);
      ctx.lineTo(backX, ny - zLift);
    }
    var hSteps = 5;
    var stepZ = zLift / hSteps;
    for (var j = 0; j <= hSteps; j++) {
      var nz = j * stepZ;
      ctx.moveTo(backX, topY - nz);
      ctx.lineTo(backX, botY - nz);
    }
    ctx.stroke();

    // 4. 北侧（上方）侧网 —— 位于球门内部较远侧，实体在门内时位于其前
    ctx.fillStyle = 'rgba(226, 232, 240, 0.10)';
    ctx.beginPath();
    ctx.moveTo(gx, topY);
    ctx.lineTo(backX, topY);
    ctx.lineTo(backX, topY - zLift);
    ctx.lineTo(gx, topY - zLift);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    var dSteps = 5;
    for (var d = 1; d < dSteps; d++) {
      var tx = gx + (backX - gx) * (d / dSteps);
      ctx.moveTo(tx, topY);
      ctx.lineTo(tx, topY - zLift);
    }
    for (var hz = 1; hz < hSteps; hz++) {
      var zz = hz * stepZ;
      ctx.moveTo(gx, topY - zz);
      ctx.lineTo(backX, topY - zz);
    }
    ctx.stroke();

    // 后立柱支撑杆
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(backX, topY);
    ctx.lineTo(backX, topY - zLift);
    ctx.moveTo(backX, botY);
    ctx.lineTo(backX, botY - zLift);
    ctx.stroke();
  };

  /**
   * 绘制单个球门前景层（顶网、南侧侧网、门柱、横梁）
   * 在实体（球员/足球）之后绘制，确保立体遮挡正确
   */
  PitchRenderer.prototype._drawGoalFront = function (ctx, s, isLeft) {
    var gx = isLeft ? 0 : s.width;
    var backX = isLeft ? -s.goalDepth : (s.width + s.goalDepth);
    var topY = s.goalTopY;
    var botY = s.goalBottomY;
    var zLift = s.goalHeight * Z_PROJ;

    var topBarTopY = topY - zLift;
    var topBarBotY = botY - zLift;

    // 1. 顶网面（z = goalHeight）
    ctx.fillStyle = 'rgba(248, 250, 252, 0.14)';
    ctx.beginPath();
    ctx.moveTo(gx, topBarTopY);
    ctx.lineTo(backX, topBarTopY);
    ctx.lineTo(backX, topBarBotY);
    ctx.lineTo(gx, topBarBotY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    var dSteps = 5;
    for (var d = 1; d <= dSteps; d++) {
      var tx = gx + (backX - gx) * (d / dSteps);
      ctx.moveTo(tx, topBarTopY);
      ctx.lineTo(tx, topBarBotY);
    }
    var ySteps = 12;
    var stepY = (botY - topY) / ySteps;
    for (var i = 0; i <= ySteps; i++) {
      var ny = topBarTopY + i * stepY;
      ctx.moveTo(gx, ny);
      ctx.lineTo(backX, ny);
    }
    ctx.stroke();

    // 2. 南侧（下方）侧网 —— 面向观众，位于门内实体前方
    ctx.fillStyle = 'rgba(226, 232, 240, 0.13)';
    ctx.beginPath();
    ctx.moveTo(gx, botY);
    ctx.lineTo(backX, botY);
    ctx.lineTo(backX, topBarBotY);
    ctx.lineTo(gx, topBarBotY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var sd = 1; sd < dSteps; sd++) {
      var sx = gx + (backX - gx) * (sd / dSteps);
      ctx.moveTo(sx, botY);
      ctx.lineTo(sx, topBarBotY);
    }
    var hSteps = 5;
    var stepZ = zLift / hSteps;
    for (var hz = 1; hz < hSteps; hz++) {
      var zz = hz * stepZ;
      ctx.moveTo(gx, botY - zz);
      ctx.lineTo(backX, botY - zz);
    }
    ctx.stroke();

    // 3. 顶部后框架与侧顶杆
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, topBarTopY);
    ctx.lineTo(backX, topBarTopY);
    ctx.lineTo(backX, topBarBotY);
    ctx.lineTo(gx, topBarBotY);
    ctx.stroke();

    // 4. 门柱与横梁（高亮纯白 + 队色底座点缀）
    // 门柱底部底座色环
    var teamAccent = isLeft ? '#3b82f6' : '#ef4444';
    ctx.fillStyle = teamAccent;
    ctx.beginPath();
    ctx.ellipse(gx, topY, 7, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(gx, botY, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 门柱外描边（增强立体感）
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, topY);
    ctx.lineTo(gx, topBarTopY);
    ctx.lineTo(gx, topBarBotY);
    ctx.lineTo(gx, botY);
    ctx.stroke();

    // 门柱主体白漆
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(gx, topY);
    ctx.lineTo(gx, topBarTopY);
    ctx.lineTo(gx, topBarBotY);
    ctx.lineTo(gx, botY);
    ctx.stroke();

    // 门柱高光细线
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx - 1.5, topBarTopY);
    ctx.lineTo(gx - 1.5, topBarBotY);
    ctx.stroke();
  };

  /**
   * 绘制球场底层（草皮/标线/看台/广告牌/替补席/泛光灯 + 球门后网）
   */
  PitchRenderer.prototype.drawBase = function (ctx, pitch, time) {
    var spec = resolvePitchSpec(pitch);
    this._spec = spec;
    this._buildCache(spec);

    // 一次性贴上离屏缓存的大球场与看台
    ctx.drawImage(this._cacheCanvas, -spec.margin, -spec.margin);

    // 绘制左右球门后层（后网与地面框架）
    this._drawGoalBack(ctx, spec, true);
    this._drawGoalBack(ctx, spec, false);

    // 绘制微摆角旗
    this._drawCornerFlags(ctx, spec, time);
  };

  /**
   * 绘制球门前景层（顶网、南侧网、门柱、横梁），在实体之后调用以实现正确遮挡
   */
  PitchRenderer.prototype.drawGoalForeground = function (ctx, pitch) {
    var spec = pitch ? resolvePitchSpec(pitch) : this._spec;
    this._drawGoalFront(ctx, spec, true);
    this._drawGoalFront(ctx, spec, false);
  };

  FAS.PitchRenderer = PitchRenderer;
})(window);
