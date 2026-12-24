(function (global) {
  'use strict';

  var FAS = (global.FAS = global.FAS || {});

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /**
   * 右下角《王者荣耀》风格半透明战术小地图雷达
   * 全程零 ctx.shadowBlur
   */
  function MinimapRenderer(options) {
    var opts = options || {};
    this.baseWidth = opts.width || 228;
    this.padding = opts.padding || 18;
    this.innerPad = opts.innerPad || 10;
  }

  MinimapRenderer.prototype.draw = function (ctx, world, camera, viewWidth, viewHeight) {
    if (!ctx || !viewWidth || !viewHeight) return;

    var cfgPitch = (FAS.Config && FAS.Config.PITCH) || {};
    var pitch = (world && world.pitch) || cfgPitch;
    var pitchW = pitch.WIDTH || pitch.width || 2600;
    var pitchH = pitch.HEIGHT || pitch.height || 1600;
    var goalW = pitch.GOAL_WIDTH || pitch.goalWidth || 260;

    var isTouch = Boolean(
      (FAS.Viewport && typeof FAS.Viewport.isTouchDevice === 'function' && FAS.Viewport.isTouchDevice()) ||
      (FAS.Input && typeof FAS.Input.getTouchVisualState === 'function' && FAS.Input.getTouchVisualState().isTouchActive)
    );
    var isPortrait = viewHeight > viewWidth;

    var innerPad = isTouch ? 6 : this.innerPad;
    var mapPitchW, scale, mapPitchH, boxW, boxH, boxX, boxY;

    if (isTouch && isPortrait) {
      // 触屏竖屏：紧凑小地图置于顶部功能胶囊栏下方右侧，彻底避开左下摇杆和右下双按钮
      mapPitchW = Math.min(116, Math.max(96, Math.round(viewWidth * 0.28)));
      scale = mapPitchW / pitchW;
      mapPitchH = pitchH * scale;
      boxW = mapPitchW + innerPad * 2;
      boxH = mapPitchH + innerPad * 2;
      boxX = viewWidth - boxW - 10;
      boxY = 92;
    } else if (isTouch) {
      // 触屏横屏 / CSS 90° 虚拟横屏：缩小并放在底部正中安全空档（左摇杆与右双按钮之间）
      mapPitchW = Math.min(148, Math.max(112, Math.round(viewWidth * 0.19)));
      scale = mapPitchW / pitchW;
      mapPitchH = pitchH * scale;
      boxW = mapPitchW + innerPad * 2;
      boxH = mapPitchH + innerPad * 2;
      var safeBottom = (FAS.Viewport && typeof FAS.Viewport.getSafeAreaBottom === 'function')
        ? FAS.Viewport.getSafeAreaBottom()
        : 0;
      boxX = Math.round((viewWidth - boxW) * 0.5);
      boxY = viewHeight - boxH - Math.max(10, safeBottom + 6);
    } else {
      // PC 键鼠模式：保留右下角经典位置
      mapPitchW = Math.min(this.baseWidth, Math.max(148, viewWidth * 0.22));
      scale = mapPitchW / pitchW;
      mapPitchH = pitchH * scale;
      boxW = mapPitchW + innerPad * 2;
      boxH = mapPitchH + innerPad * 2;
      boxX = viewWidth - boxW - this.padding;
      boxY = viewHeight - boxH - this.padding;
    }

    var pitchX = boxX + innerPad;
    var pitchY = boxY + innerPad;

    ctx.save();

    // 1. 雷达外框底座（半透明深色玻璃感）
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
    ctx.fill();

    // 外框高光描边
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. 草坪底色与交替条纹
    ctx.fillStyle = 'rgba(34, 118, 55, 0.62)';
    ctx.fillRect(pitchX, pitchY, mapPitchW, mapPitchH);

    var stripes = 8;
    var sw = mapPitchW / stripes;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (var s = 0; s < stripes; s += 2) {
      ctx.fillRect(pitchX + s * sw, pitchY, sw, mapPitchH);
    }

    // 3. 按比例绘制球场标线
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.70)';
    ctx.lineWidth = 1;

    // 外边线
    ctx.strokeRect(pitchX, pitchY, mapPitchW, mapPitchH);

    // 中线与中圈
    var midX = pitchX + mapPitchW * 0.5;
    var midY = pitchY + mapPitchH * 0.5;
    ctx.beginPath();
    ctx.moveTo(midX, pitchY);
    ctx.lineTo(midX, pitchY + mapPitchH);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, 200 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // 左右大禁区
    var penW = 390 * scale;
    var penH = 860 * scale;
    var penTop = midY - penH * 0.5;
    ctx.strokeRect(pitchX, penTop, penW, penH);
    ctx.strokeRect(pitchX + mapPitchW - penW, penTop, penW, penH);

    // 左右球门（左蓝右红）
    var gH = goalW * scale;
    var gW = Math.max(4, 90 * scale);
    var gTop = midY - gH * 0.5;

    ctx.fillStyle = 'rgba(59, 130, 246, 0.85)';
    ctx.fillRect(pitchX - gW, gTop, gW, gH);

    ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.fillRect(pitchX + mapPitchW, gTop, gW, gH);

    // 4. 相机当前可视区域白框（裁剪在雷达框内）
    if (camera && typeof camera.getViewBounds === 'function') {
      var vb = camera.getViewBounds();
      var vx = pitchX + vb.left * scale;
      var vy = pitchY + vb.top * scale;
      var vw = vb.width * scale;
      var vh = vb.height * scale;

      ctx.save();
      drawRoundedRect(ctx, boxX + 2, boxY + 2, boxW - 4, boxH - 4, 8);
      ctx.clip();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(vx, vy, vw, vh);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(vx, vy, vw, vh);
      ctx.restore();
    }

    // 5. 球员圆点（蓝队/红队，为后续 R3+ 预留）
    var players = world && Array.isArray(world.players) ? world.players : null;
    if (players && players.length > 0) {
      var ctrlId = world.controlledPlayerId;
      for (var i = 0; i < players.length; i++) {
        var pl = players[i];
        if (!pl || !isFinite(pl.x) || !isFinite(pl.y)) continue;

        var px = pitchX + clamp(pl.x, -120, pitchW + 120) * scale;
        var py = pitchY + clamp(pl.y, -120, pitchH + 120) * scale;
        var isBlue = (pl.team === 'blue' || pl.team === 0 || pl.side === 'left');
        var isCtrl = (ctrlId && pl.id === ctrlId);

        if (isCtrl) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = isBlue ? '#38bdf8' : '#f87171';
        ctx.beginPath();
        ctx.arc(px, py, isCtrl ? 3.8 : 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // 6. focusPoint 光点（无 shadowBlur，用同心半透明光环）
    if (world && world.focusPoint && isFinite(world.focusPoint.x) && isFinite(world.focusPoint.y)) {
      var fx = pitchX + clamp(world.focusPoint.x, -120, pitchW + 120) * scale;
      var fy = pitchY + clamp(world.focusPoint.y, -120, pitchH + 120) * scale;

      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. 足球白点（最顶层高亮）
    var ball = world && world.ball;
    if (ball && isFinite(ball.x) && isFinite(ball.y)) {
      var bx = pitchX + clamp(ball.x, -120, pitchW + 120) * scale;
      var by = pitchY + clamp(ball.y, -120, pitchH + 120) * scale;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 顶部角标文字
    ctx.font = '600 9px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RADAR', boxX + 8, boxY + 2);

    ctx.restore();
  };

  FAS.MinimapRenderer = MinimapRenderer;
})(window);
