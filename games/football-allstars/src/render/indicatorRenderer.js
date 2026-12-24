(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRGB(c1, c2, t) {
    var k = clamp(t, 0, 1);
    var r = Math.round(lerp(c1[0], c2[0], k));
    var g = Math.round(lerp(c1[1], c2[1], k));
    var b = Math.round(lerp(c1[2], c2[2], k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function lerpRGBA(c1, c2, t, alpha) {
    var k = clamp(t, 0, 1);
    var r = Math.round(lerp(c1[0], c2[0], k));
    var g = Math.round(lerp(c1[1], c2[1], k));
    var b = Math.round(lerp(c1[2], c2[2], k));
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  // 蓄力三段色：亮绿 #4ade80 -> 金黄 #facc15 -> 炽红金 #f97316
  var COL_GREEN = [74, 222, 128];
  var COL_GOLD = [250, 204, 21];
  var COL_ORANGE = [249, 115, 22];

  function getChargeColor(ratio, alpha) {
    var r = clamp(ratio, 0, 1);
    if (r <= 0.5) {
      var t1 = r * 2;
      return alpha !== undefined ? lerpRGBA(COL_GREEN, COL_GOLD, t1, alpha) : lerpRGB(COL_GREEN, COL_GOLD, t1);
    }
    var t2 = (r - 0.5) * 2;
    return alpha !== undefined ? lerpRGBA(COL_GOLD, COL_ORANGE, t2, alpha) : lerpRGB(COL_GOLD, COL_ORANGE, t2);
  }

  function findPlayerById(players, id) {
    if (!id || !Array.isArray(players)) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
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

  /**
   * 1. 大师短传锁定指示：流动青白虚线箭头 + 目标队友脉冲接球光环
   */
  function drawPassLockIndicator(ctx, fromPlayer, targetPlayer, time) {
    var x1 = fromPlayer.x;
    var y1 = fromPlayer.y;
    var x2 = targetPlayer.x;
    var y2 = targetPlayer.y;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var dist = Math.hypot(dx, dy);
    if (dist < 28) return;

    var ux = dx / dist;
    var uy = dy / dist;
    var angle = Math.atan2(dy, dx);

    var startX = x1 + ux * 24;
    var startY = y1 + uy * 24;
    var endX = x2 - ux * 26;
    var endY = y2 - uy * 26;

    ctx.save();

    // 底层柔和青色光晕线（替代 shadowBlur）
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // 中层青白色流动虚线
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -(time || 0) * 64;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 末端指向箭头
    ctx.save();
    ctx.translate(endX, endY);
    ctx.rotate(angle);
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 目标队友脚下脉冲接球光环
    var pulse = 1 + Math.sin((time || 0) * 7.0) * 0.10;
    var rx = 25 * pulse;
    var ry = 15.5 * pulse;

    var glow = ctx.createRadialGradient(x2, y2, 4, x2, y2, rx * 1.4);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    glow.addColorStop(0.6, 'rgba(125, 211, 252, 0.14)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(x2, y2, rx * 1.4, ry * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(x2, y2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x2, y2, rx * 0.65, ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 2. 蓄力射门指示器（匹配校准后的普通球员真实射程：约 260 ~ 380 逻辑单位）
   */
  function drawChargeShotIndicator(ctx, player, aimAngle, chargeRatio, time) {
    var ratio = clamp(chargeRatio || 0, 0, 1);
    var minLen = 96;
    var maxLen = 320;
    var fillLen = minLen + (maxLen - minLen) * ratio;
    var trackHalfW = 14.5;
    var startOffset = 22;

    var mainColor = getChargeColor(ratio);
    var softFill = getChargeColor(ratio, 0.36);
    var rimColor = getChargeColor(ratio, 0.90);

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(aimAngle);

    // 轨道外框背景（最大射程参考轨道）
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.moveTo(startOffset, -trackHalfW);
    ctx.lineTo(maxLen, -trackHalfW * 0.72);
    ctx.lineTo(maxLen, trackHalfW * 0.72);
    ctx.lineTo(startOffset, trackHalfW);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 实时蓄力填充条
    var grad = ctx.createLinearGradient(startOffset, 0, fillLen, 0);
    grad.addColorStop(0, getChargeColor(ratio, 0.16));
    grad.addColorStop(0.6, softFill);
    grad.addColorStop(1, getChargeColor(ratio, 0.72));

    var tipHalfW = lerp(trackHalfW, trackHalfW * 0.72, (fillLen - startOffset) / (maxLen - startOffset));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(startOffset, -trackHalfW * 0.88);
    ctx.lineTo(fillLen, -tipHalfW * 0.88);
    ctx.lineTo(fillLen, tipHalfW * 0.88);
    ctx.lineTo(startOffset, trackHalfW * 0.88);
    ctx.closePath();
    ctx.fill();

    // 蓄力条亮色边线
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(startOffset, -trackHalfW * 0.88);
    ctx.lineTo(fillLen, -tipHalfW * 0.88);
    ctx.moveTo(startOffset, trackHalfW * 0.88);
    ctx.lineTo(fillLen, tipHalfW * 0.88);
    ctx.stroke();

    // 中心流动能量箭头
    var chevCount = 3;
    var flowOffset = ((time || 0) * 140) % 44;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2.0;
    for (var i = 0; i < chevCount; i++) {
      var cx = startOffset + 22 + i * 44 + flowOffset;
      if (cx > fillLen - 12) continue;
      ctx.beginPath();
      ctx.moveTo(cx - 7, -6);
      ctx.lineTo(cx + 3, 0);
      ctx.lineTo(cx - 7, 6);
      ctx.stroke();
    }

    ctx.restore();

    // 末端落点瞄准圈（世界坐标系中画 2.5D 透视椭圆）
    var targetX = player.x + Math.cos(aimAngle) * fillLen;
    var targetY = player.y + Math.sin(aimAngle) * fillLen;
    var pulse = 1 + Math.sin((time || 0) * 12) * 0.06;
    var ringR = (14 + ratio * 14) * pulse;

    ctx.save();
    ctx.translate(targetX, targetY);

    // 落点径向光晕
    var spotGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, ringR * 1.4);
    spotGlow.addColorStop(0, getChargeColor(ratio, 0.42));
    spotGlow.addColorStop(0.6, getChargeColor(ratio, 0.16));
    spotGlow.addColorStop(1, getChargeColor(ratio, 0.0));
    ctx.fillStyle = spotGlow;
    ctx.beginPath();
    ctx.ellipse(0, 0, ringR * 1.4, ringR * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // 落点外环与准星
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, ringR, ringR * 0.66, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 4);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 3. 无球滑铲方向提示与脚下冷却进度弧
   */
  function drawTackleHint(ctx, player, aimAngle, tackleCd, tackleMaxCd) {
    var onCooldown = tackleCd > 0.01;
    var coneLen = 68;
    var spread = 0.28;

    ctx.save();
    ctx.translate(player.x, player.y);

    ctx.save();
    ctx.rotate(aimAngle);

    var coneGrad = ctx.createLinearGradient(18, 0, coneLen, 0);
    if (onCooldown) {
      coneGrad.addColorStop(0, 'rgba(148, 163, 184, 0.20)');
      coneGrad.addColorStop(1, 'rgba(148, 163, 184, 0.02)');
    } else {
      coneGrad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
      coneGrad.addColorStop(1, 'rgba(251, 191, 36, 0.02)');
    }

    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.arc(0, 0, coneLen, -spread, spread);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = onCooldown ? 'rgba(148, 163, 184, 0.32)' : 'rgba(253, 224, 71, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, coneLen, -spread, spread);
    ctx.stroke();
    ctx.restore();

    if (onCooldown) {
      var maxCd = tackleMaxCd > 0 ? tackleMaxCd : 1.8;
      var remainRatio = clamp(tackleCd / maxCd, 0, 1);

      ctx.save();
      ctx.scale(1, 0.64);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, 27, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 27, -Math.PI * 0.5, -Math.PI * 0.5 + remainRatio * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 4. 屏幕边缘足球出屏方位指示器
   */
  function drawOffscreenBallIndicator(ctx, world, camera, viewW, viewH, time) {
    var ball = world && world.ball;
    if (!ball || !isFinite(ball.x) || !isFinite(ball.y)) return;
    if (!camera || typeof camera.worldToScreen !== 'function') return;

    var sp = camera.worldToScreen(ball.x, ball.y, ball.z || 0);
    var marginCheck = 16;
    if (
      sp.x >= marginCheck &&
      sp.x <= viewW - marginCheck &&
      sp.y >= marginCheck &&
      sp.y <= viewH - marginCheck
    ) {
      return;
    }

    var cx = viewW * 0.5;
    var cy = viewH * 0.5;
    var dx = sp.x - cx;
    var dy = sp.y - cy;
    var angle = Math.atan2(dy, dx);

    var edgePad = 38;
    var halfW = Math.max(40, cx - edgePad);
    var halfH = Math.max(40, cy - edgePad);

    var cosA = Math.cos(angle);
    var sinA = Math.sin(angle);
    var tx = Math.abs(cosA) > 0.0001 ? halfW / Math.abs(cosA) : 1e9;
    var ty = Math.abs(sinA) > 0.0001 ? halfH / Math.abs(sinA) : 1e9;
    var distToEdge = Math.min(tx, ty);

    var ix = clamp(cx + cosA * distToEdge, edgePad, viewW - edgePad);
    var iy = clamp(cy + sinA * distToEdge, edgePad, viewH - edgePad);
    var pulse = 1 + Math.sin((time || 0) * 6.5) * 0.06;

    ctx.save();
    ctx.translate(ix, iy);

    // 指向箭头
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(25 * pulse, 0);
    ctx.lineTo(15, -7);
    ctx.lineTo(17.5, 0);
    ctx.lineTo(15, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 紧凑圆形底座
    ctx.fillStyle = 'rgba(11, 18, 32, 0.82)';
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 迷你足球图标
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var a = (i * Math.PI * 2) / 5 - Math.PI * 0.5;
      var px = Math.cos(a) * 4.2;
      var py = Math.sin(a) * 4.2;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function getPlayerSkillObject(player) {
    if (!player) return null;
    if (player.starSkill && typeof player.starSkill === 'object') return player.starSkill;
    if (player.skills && player.skills.skill2 && typeof player.skills.skill2 === 'object') {
      return player.skills.skill2;
    }
    return null;
  }

  function isGenericSprintSkill(player, hud) {
    var sk = getPlayerSkillObject(player);
    if (sk) {
      var sid = (typeof sk.id === 'string' && sk.id) ||
        (typeof sk.skillId === 'string' && sk.skillId) ||
        (typeof sk.starId === 'string' && sk.starId) ||
        '';
      if (sid.trim().toLowerCase() === 'generic_sprint') return true;
    }
    if (hud) {
      var hid = (typeof hud.starSkillId === 'string' && hud.starSkillId) ||
        (typeof hud.skillId === 'string' && hud.skillId) ||
        '';
      if (hid.trim().toLowerCase() === 'generic_sprint') return true;
      var hname = (typeof hud.starSkillName === 'string' && hud.starSkillName) ||
        (typeof hud.starSkillLabel === 'string' && hud.starSkillLabel) ||
        '';
      if (player && (!player.starId || player.starId === 'generic') && (hname === '冲刺加速' || hname === '加速')) {
        return true;
      }
    }
    return false;
  }

  /**
   * 5. 底部王者风核心主动键 HUD
   * - 核心主动键 1（短传/长按射门 或 滑铲抢断）
   * - 第 2 颗主动技能圆钮：普通球员拥有 generic_sprint 时显示「加速」，全明星显示专属技名
   * - 触屏模式下不残留 PC 键盘标，冷却时显示扇形/数字倒计时
   * - 精确避让右下角 MinimapRenderer，零重叠
   */
  function drawActionHud(ctx, world, viewW, viewH, time) {
    var hud = (world && world.hudState) || {};
    var ctrlPlayer = world ? findPlayerById(world.players, world.controlledPlayerId) : null;
    var hasBall = (typeof hud.hasBall === 'boolean')
      ? hud.hasBall
      : Boolean(ctrlPlayer && world && world.ball && world.ball.ownerId === ctrlPlayer.id);

    var isCharging = Boolean(hasBall && hud.isCharging);
    var chargeRatio = clamp(hud.chargeRatio || 0, 0, 1);

    var tackleCd = Math.max(0, hud.tackleCooldown !== undefined ? hud.tackleCooldown : (hud.action1Cooldown || 0));
    var tackleMaxCd = Math.max(0.01, hud.tackleMaxCooldown !== undefined ? hud.tackleMaxCooldown : (hud.action1MaxCooldown || 1.8));

    var isGenericSprint = isGenericSprintSkill(ctrlPlayer, hud);
    var hasSkill2 = hud.hasStarSkill === true || isGenericSprint || Boolean(getPlayerSkillObject(ctrlPlayer));
    var touchVis = (FAS.Input && typeof FAS.Input.getTouchVisualState === 'function')
      ? FAS.Input.getTouchVisualState()
      : null;

    var isTouchMode = Boolean(
      (FAS.Viewport && typeof FAS.Viewport.isTouchDevice === 'function' && FAS.Viewport.isTouchDevice()) ||
      (touchVis && touchVis.isTouchActive)
    );
    var isPortrait = viewH > viewW;
    var safeBottom = (FAS.Viewport && typeof FAS.Viewport.getSafeAreaBottom === 'function')
      ? FAS.Viewport.getSafeAreaBottom()
      : 0;
    var compact = viewW < 820;
    var r1, r2, btn1X, btn1Y, btn2X, btn2Y;

    if (isPortrait && compact) {
      // 手机窄竖屏：略微缩小按钮半径并上移 24~28px + 安全底边距，防止被浏览器底部工具栏切边
      r1 = Math.min(36, Math.max(30, Math.round(viewW * 0.088)));
      r2 = Math.min(28, Math.max(24, Math.round(r1 * 0.78)));
      var bottomPadP = Math.max(52, 28 + safeBottom + 24);
      btn1X = viewW - 18 - r1;
      btn1Y = viewH - bottomPadP - r1;
      btn2X = btn1X - (r1 + r2 + 12);
      btn2Y = btn1Y - 12;
    } else if (compact || isTouchMode) {
      // 触屏横屏 / CSS 90° 虚拟横屏：双大圆按钮舒适放置在右下角拇指区（王者荣耀弧形布局）
      r1 = Math.min(42, Math.max(34, Math.round(viewW * 0.075)));
      r2 = Math.min(33, Math.max(27, Math.round(r1 * 0.78)));
      var bottomPadL = Math.max(26, 22 + safeBottom);
      btn1X = viewW - 24 - r1;
      btn1Y = viewH - bottomPadL - r1;
      btn2X = btn1X - (r1 + r2 + 16);
      btn2Y = btn1Y - 14;
    } else {
      // PC 宽屏：精确避让右下角 MinimapRenderer（与 minimapRenderer.js 保持一致的宽度公式）
      var mapPitchW = Math.min(228, Math.max(148, viewW * 0.22));
      var minimapBoxW = mapPitchW + 20;
      var minimapLeft = viewW - minimapBoxW - 18;
      r1 = 46; // 核心主动键 1 大圆按钮
      r2 = 34; // 主动技能键 2 中圆按钮
      var safeGap = 24;
      btn1X = minimapLeft - safeGap - r1;
      btn1Y = viewH - 22 - r1;
      btn2X = btn1X - (r1 + r2 + 20);
      btn2Y = btn1Y - 14;
    }

    if (hasSkill2 && btn2X - r2 < 14) {
      btn2X = 18 + r2;
      btn1X = btn2X + r2 + r1 + 16;
    } else if (!hasSkill2 && btn1X - r1 < 14) {
      btn1X = 18 + r1;
    }

    // 实时同步实际绘制坐标与半径给 input.js，保证视觉圆按钮与触控热区 100% 像素重合
    if (FAS.Input && typeof FAS.Input.setTouchButtonLayout === 'function') {
      FAS.Input.setTouchButtonLayout({
        action1: { x: btn1X, y: btn1Y, r: r1, visible: true },
        action2: hasSkill2 ? { x: btn2X, y: btn2Y, r: r2, visible: true } : null
      });
    }

    ctx.save();

    // ---------- 核心主动键 1（J / Space） ----------
    drawActionButton(ctx, {
      x: btn1X,
      y: btn1Y,
      r: r1,
      keyLabel: isTouchMode ? '' : 'J / SPACE',
      titleLine1: hasBall ? '短传' : '滑铲',
      titleLine2: hasBall ? '长按射门' : '抢断',
      primaryColor: hasBall
        ? (isCharging ? getChargeColor(chargeRatio) : '#38bdf8')
        : '#f59e0b',
      bgTop: hasBall ? 'rgba(15, 38, 66, 0.88)' : 'rgba(54, 30, 15, 0.88)',
      bgBot: 'rgba(11, 18, 32, 0.92)',
      activeGlow: isCharging || Boolean(touchVis && touchVis.action1Pressed),
      progressRatio: isCharging ? chargeRatio : 0,
      progressColor: isCharging ? getChargeColor(chargeRatio) : null,
      cooldown: (!hasBall) ? tackleCd : 0,
      maxCooldown: tackleMaxCd,
      time: time
    });

    // ---------- 第 2 颗主动技能按钮（普通球员显示「加速」，全明星显示专属技名） ----------
    if (hasSkill2) {
      var skillActive = Boolean(
        hud.starSkillActive !== undefined
          ? hud.starSkillActive
          : (hud.action2Active !== undefined ? hud.action2Active : (ctrlPlayer && ctrlPlayer._starSkillActive))
      );
      var skillCd = Math.max(
        0,
        hud.starSkillCooldown !== undefined
          ? hud.starSkillCooldown
          : (hud.action2Cooldown !== undefined ? hud.action2Cooldown : (ctrlPlayer && ctrlPlayer._starSkillCooldown ? ctrlPlayer._starSkillCooldown : 0))
      );
      var skillMaxCd = Math.max(
        0.01,
        hud.starSkillMaxCooldown !== undefined
          ? hud.starSkillMaxCooldown
          : (hud.action2MaxCooldown !== undefined
            ? hud.action2MaxCooldown
            : (ctrlPlayer && ctrlPlayer._starSkillMaxCooldown ? ctrlPlayer._starSkillMaxCooldown : (isGenericSprint ? 5.5 : 6.0)))
      );
      var skillName = isGenericSprint
        ? '加速'
        : (hud.starSkillName || hud.starSkillLabel || '专属技');

      drawActionButton(ctx, {
        x: btn2X,
        y: btn2Y,
        r: r2,
        keyLabel: isTouchMode ? '' : 'K',
        titleLine1: skillName,
        titleLine2: isGenericSprint
          ? (skillActive ? '冲刺中' : '冲刺')
          : (skillActive ? '生效中' : '专属技'),
        primaryColor: skillActive
          ? '#fde047'
          : (isGenericSprint ? '#38bdf8' : '#a855f7'),
        bgTop: skillActive
          ? (isGenericSprint ? 'rgba(14, 116, 144, 0.92)' : 'rgba(88, 28, 135, 0.92)')
          : (isGenericSprint ? 'rgba(15, 42, 68, 0.88)' : 'rgba(38, 20, 62, 0.88)'),
        bgBot: 'rgba(11, 18, 32, 0.92)',
        activeGlow: skillActive || Boolean(touchVis && touchVis.action2Pressed),
        progressRatio: 0,
        progressColor: null,
        cooldown: skillActive ? 0 : skillCd,
        maxCooldown: skillMaxCd,
        time: time
      });
    }

    ctx.restore();
  }

  function drawActionButton(ctx, cfg) {
    var x = cfg.x;
    var y = cfg.y;
    var r = cfg.r;
    var onCd = cfg.cooldown > 0.05;

    ctx.save();
    ctx.translate(x, y);

    // 激活或蓄力时的柔和外光晕（径向渐变替代 shadowBlur）
    if (cfg.activeGlow) {
      var pulse = 1 + Math.sin((cfg.time || 0) * 10) * 0.07;
      var glow = ctx.createRadialGradient(0, 0, r * 0.75, 0, 0, r * 1.42 * pulse);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
      glow.addColorStop(0.6, 'rgba(56, 189, 248, 0.14)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.42 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // 圆形按钮渐变底色
    var bg = ctx.createLinearGradient(0, -r, 0, r);
    bg.addColorStop(0, cfg.bgTop);
    bg.addColorStop(1, cfg.bgBot);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 顶部玻璃质感高光弧
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.36, r * 0.68, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 按钮外圈描边
    ctx.strokeStyle = onCd
      ? 'rgba(100, 116, 139, 0.65)'
      : (cfg.activeGlow ? '#67e8f9' : cfg.primaryColor);
    ctx.lineWidth = cfg.activeGlow ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // 内装饰细环
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
    ctx.stroke();

    // 蓄力外圈实时进度环
    if (cfg.progressRatio > 0.005 && cfg.progressColor) {
      ctx.strokeStyle = cfg.progressColor;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, -Math.PI * 0.5, -Math.PI * 0.5 + cfg.progressRatio * Math.PI * 2);
      ctx.stroke();
    }

    // 技能名称文字
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var fontMain = r >= 40 ? 13.5 : 11;
    var fontSub = r >= 40 ? 10.5 : 9.5;

    ctx.fillStyle = onCd ? 'rgba(148, 163, 184, 0.72)' : '#f8fafc';
    ctx.font = '700 ' + fontMain + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(cfg.titleLine1, 0, -6);

    ctx.fillStyle = onCd ? 'rgba(148, 163, 184, 0.60)' : cfg.primaryColor;
    ctx.font = '600 ' + fontSub + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(cfg.titleLine2, 0, 9);

    // 冷却扇形暗色遮罩与秒数
    if (onCd) {
      var cdRatio = clamp(cfg.cooldown / cfg.maxCooldown, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r + 2, -Math.PI * 0.5, -Math.PI * 0.5 + cdRatio * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 ' + (r >= 40 ? 16 : 14) + 'px "Consolas", "Segoe UI", monospace';
      ctx.fillText(cfg.cooldown.toFixed(1), 0, 1);
    }

    // 底部按键胶囊标签（触屏模式下隐藏 J/SPACE、K 键盘标签）
    if (cfg.keyLabel) {
      var pillW = r >= 40 ? 64 : 44;
      var pillH = 16;
      drawRoundedRect(ctx, -pillW * 0.5, r - 7, pillW, pillH, 6);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 9px "Consolas", "Segoe UI", monospace';
      ctx.fillText(cfg.keyLabel, 0, r + 1.5);
    }

    ctx.restore();
  }

  /**
   * 脚下地面指示器入口（世界坐标系、实体之前绘制）
   */
  function drawGround(ctx, world, time) {
    if (!ctx || !world) return;
    var ctrlPlayer = findPlayerById(world.players, world.controlledPlayerId);
    if (!ctrlPlayer || !isFinite(ctrlPlayer.x) || !isFinite(ctrlPlayer.y)) return;

    var hud = world.hudState || {};
    var hasBall = (typeof hud.hasBall === 'boolean')
      ? hud.hasBall
      : Boolean(world.ball && world.ball.ownerId === ctrlPlayer.id);
    var aimAngle = (typeof hud.aimAngle === 'number' && isFinite(hud.aimAngle))
      ? hud.aimAngle
      : (typeof ctrlPlayer.facing === 'number' ? ctrlPlayer.facing : 0);

    // 有球态：蓄力射门指示器 或 大师短传锁定指示
    if (hasBall) {
      if (hud.isCharging) {
        drawChargeShotIndicator(ctx, ctrlPlayer, aimAngle, hud.chargeRatio || 0, time);
      } else if (hud.passTargetId) {
        var target = findPlayerById(world.players, hud.passTargetId);
        if (target && target.id !== ctrlPlayer.id) {
          drawPassLockIndicator(ctx, ctrlPlayer, target, time);
        }
      }
    } else {
      // 无球态：滑铲方向提示与脚下冷却弧
      var tackleCd = Math.max(0, hud.tackleCooldown !== undefined ? hud.tackleCooldown : (hud.action1Cooldown || 0));
      var tackleMaxCd = Math.max(0.01, hud.tackleMaxCooldown !== undefined ? hud.tackleMaxCooldown : (hud.action1MaxCooldown || 1.8));
      drawTackleHint(ctx, ctrlPlayer, aimAngle, tackleCd, tackleMaxCd);
    }
  }

  /**
   * 6. 移动端《王者荣耀》风格清爽半透明虚拟摇杆（仅触摸激活时显示，PC 键鼠隐藏，零 shadowBlur）
   */
  function drawTouchJoystick(ctx, viewW, viewH) {
    if (!FAS.Input || typeof FAS.Input.getTouchVisualState !== 'function') return;
    var vis = FAS.Input.getTouchVisualState();
    if (!vis || !vis.isTouchActive) return;

    var active = Boolean(vis.joystickActive);
    var isPortrait = viewH > viewW;
    var safeBottom = (FAS.Viewport && typeof FAS.Viewport.getSafeAreaBottom === 'function')
      ? FAS.Viewport.getSafeAreaBottom()
      : 0;
    var maxR = isPortrait ? 48 : (vis.maxRadius || 56);
    var restBottomPad = isPortrait ? Math.max(52, 28 + safeBottom + 24) : Math.max(26, 22 + safeBottom);
    var baseX = active ? vis.originX : (isPortrait ? (18 + maxR) : Math.max(76, Math.min(116, viewW * 0.14)));
    var baseY = active ? vis.originY : (viewH - restBottomPad - maxR);
    var knobX = active ? vis.knobX : baseX;
    var knobY = active ? vis.knobY : baseY;
    var knobR = 22;
    var moveMag = Math.hypot(vis.moveX || 0, vis.moveY || 0);

    ctx.save();
    ctx.globalAlpha = active ? 0.92 : 0.42;

    // 1. 摇杆半透明底盘（径向渐变替代 shadowBlur）
    var baseGrad = ctx.createRadialGradient(baseX, baseY, 8, baseX, baseY, maxR);
    baseGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
    baseGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.46)');
    baseGrad.addColorStop(1, 'rgba(56, 189, 248, 0.18)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(baseX, baseY, maxR, 0, Math.PI * 2);
    ctx.fill();

    // 外环与内装饰圈
    ctx.strokeStyle = active ? 'rgba(125, 211, 252, 0.72)' : 'rgba(203, 213, 225, 0.48)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(baseX, baseY, maxR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(baseX, baseY, maxR * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    // 2. 四向微弱刻度箭头
    ctx.fillStyle = 'rgba(224, 242, 254, 0.48)';
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI * 0.5;
      ctx.save();
      ctx.translate(baseX + Math.cos(a) * (maxR - 9), baseY + Math.sin(a) * (maxR - 9));
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(-2.5, -3.2);
      ctx.lineTo(-2.5, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. 推动方向高亮扇区弧
    if (active && moveMag > 0.12) {
      var dirAngle = Math.atan2(vis.moveY, vis.moveX);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.92)';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(baseX, baseY, maxR - 1, dirAngle - 0.55, dirAngle + 0.55);
      ctx.stroke();
    }

    // 4. 摇杆头（清爽青白玻璃球）
    var knobGrad = ctx.createRadialGradient(knobX - 5, knobY - 5, 2, knobX, knobY, knobR);
    knobGrad.addColorStop(0, 'rgba(240, 249, 255, 0.92)');
    knobGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.72)');
    knobGrad.addColorStop(1, 'rgba(14, 116, 144, 0.85)');
    ctx.fillStyle = knobGrad;
    ctx.beginPath();
    ctx.arc(knobX, knobY, knobR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(knobX, knobY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 屏幕空间叠加 HUD 入口（出屏球方位指示 + 王者风核心主动键 + 移动端虚拟摇杆）
   */
  function drawOverlay(ctx, world, camera, viewW, viewH, time) {
    if (!ctx || !viewW || !viewH) return;
    drawOffscreenBallIndicator(ctx, world, camera, viewW, viewH, time);
    drawActionHud(ctx, world, viewW, viewH, time);
    drawTouchJoystick(ctx, viewW, viewH);
  }

  function IndicatorRenderer() {}
  IndicatorRenderer.drawGround = drawGround;
  IndicatorRenderer.drawOverlay = drawOverlay;
  IndicatorRenderer.prototype.drawGround = drawGround;
  IndicatorRenderer.prototype.drawOverlay = drawOverlay;

  FAS.IndicatorRenderer = IndicatorRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
