(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var VISUAL_HEIGHT = 46.0;
  var WIDTH_SCALE = 0.97;
  var OUTLINE = '#1E1B2E';

  function roundedRectPath(ctx, x, y, w, h, r) {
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

  function staggerNearbyDefenders(world, player, lateralDirX, lateralDirY, radius, stunSec) {
    if (!world || !Array.isArray(world.players)) return;
    for (var i = 0; i < world.players.length; i++) {
      var opp = world.players[i];
      if (!opp || opp.team === player.team) continue;
      var dist = Math.hypot((opp.x || 0) - player.x, (opp.y || 0) - player.y);
      if (dist <= radius) {
        opp._stunTimer = Math.max(opp._stunTimer || 0, stunSec);
        // 让防守者重心被假动作带偏，拉扯防线
        opp.vx = lateralDirX * 165;
        opp.vy = lateralDirY * 165;
      }
    }
  }

  function pickInitialFeintSide(world, player, baseDirX, baseDirY) {
    var perpX = -baseDirY;
    var perpY = baseDirX;
    if (world && Array.isArray(world.players)) {
      var closestDist = 200;
      var chosenSide = 0;
      for (var i = 0; i < world.players.length; i++) {
        var opp = world.players[i];
        if (!opp || opp.team === player.team) continue;
        var dx = opp.x - player.x;
        var dy = opp.y - player.y;
        var d = Math.hypot(dx, dy);
        if (d < closestDist) {
          closestDist = d;
          var sideDot = dx * perpX + dy * perpY;
          // 第一次假动作先朝防守者一侧虚晃，第二次反切彻底过人
          chosenSide = sideDot >= 0 ? 1 : -1;
        }
      }
      if (chosenSide !== 0) return chosenSide;
    }
    return ((player.animTime || 0) % 2) > 1 ? 1 : -1;
  }

  /**
   * 维尼修斯专属技（键 2）：桑巴踩单车
   * 冷却 7.0s，连续两次极速变向过人拉扯防线
   */
  var viniciusSkill = {
    id: 'vinicius_samba_stepover',
    name: '桑巴踩单车',
    label: '桑巴踩单车',
    cooldown: 7.0,
    maxCooldown: 7.0,
    duration: 0.84,
    range: 260,
    description: '连续两次极速踩单车变向过人，晃开防守重心并爆发甩开防线。',

    trigger: function (world, player, api) {
      if (!world || !player) return false;
      player.z = 0;

      // 若身边有自由球则顺势带起
      var ball = world.ball || null;
      if (ball && !ball.ownerId) {
        var bdist = Math.hypot((ball.x || 0) - player.x, (ball.y || 0) - player.y);
        if (bdist <= 58 && (ball.z || 0) <= 38) {
          ball.ownerId = player.id;
          ball.z = 0;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.lastTouchPlayerId = player.id;
          ball.lastTouchTeam = player.team;
        }
      }

      var speed = Math.hypot(player.vx || 0, player.vy || 0);
      var baseDirX = speed > 25 ? (player.vx / speed) : Math.cos(player.facing || 0);
      var baseDirY = speed > 25 ? (player.vy / speed) : Math.sin(player.facing || 0);
      var side = pickInitialFeintSide(world, player, baseDirX, baseDirY);

      player._viniBaseX = baseDirX;
      player._viniBaseY = baseDirY;
      player._viniSide = side;
      player._viniElapsed = 0;
      player._viniPhase = 1;

      var perpX = -baseDirY;
      var perpY = baseDirX;
      // 第一次极速变向（45度斜向踩单车拉扯）
      var cut1X = baseDirX * 0.68 + perpX * side * 0.73;
      var cut1Y = baseDirY * 0.68 + perpY * side * 0.73;
      var len1 = Math.hypot(cut1X, cut1Y) || 1;
      cut1X /= len1;
      cut1Y /= len1;

      player.facing = Math.atan2(cut1Y, cut1X);
      player.vx = cut1X * 505;
      player.vy = cut1Y * 505;
      player._skillSpeedMult = 1.46;
      player._burstTimer = 0.84;
      player._stealProtectTimer = 0.90;
      player.animState = 'skill';
      player.actionTimer = 0.84;

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'skill',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.92,
          team: player.team,
          playerId: player.id,
          dirX: cut1X,
          dirY: cut1Y
        });
      }

      return true;
    },

    onTick: function (world, player, dt, api) {
      if (!world || !player) return;
      player.z = 0;
      var safeDt = dt || 0;
      player._viniElapsed = (player._viniElapsed || 0) + safeDt;

      var baseDirX = player._viniBaseX || Math.cos(player.facing || 0);
      var baseDirY = player._viniBaseY || Math.sin(player.facing || 0);
      var perpX = -baseDirY;
      var perpY = baseDirX;
      var side = player._viniSide || 1;

      var moveX = baseDirX;
      var moveY = baseDirY;
      var moveSpeed = 480;

      if (player._viniElapsed < 0.25) {
        // 第一次极速变向
        moveX = baseDirX * 0.68 + perpX * side * 0.73;
        moveY = baseDirY * 0.68 + perpY * side * 0.73;
        moveSpeed = 505;
      } else if (player._viniElapsed < 0.56) {
        // 第二次反向极速变向过人
        moveX = baseDirX * 0.64 - perpX * side * 0.77;
        moveY = baseDirY * 0.64 - perpY * side * 0.77;
        moveSpeed = 560;

        if (player._viniPhase < 2) {
          player._viniPhase = 2;
          // 第二次变向瞬间晃倒/踉跄被拉扯的防守者
          staggerNearbyDefenders(world, player, perpX * side, perpY * side, 110, 0.46);
          if (api && typeof api.pushEvent === 'function') {
            api.pushEvent({
              type: 'skill',
              x: player.x,
              y: player.y,
              z: 0,
              power: 1.0,
              team: player.team,
              playerId: player.id,
              dirX: moveX,
              dirY: moveY
            });
          }
        }
      } else {
        // 过人后顺势加速甩开防线
        moveX = baseDirX * 0.92 - perpX * side * 0.22;
        moveY = baseDirY * 0.92 - perpY * side * 0.22;
        moveSpeed = 465;
        if (player._viniPhase < 3) {
          player._viniPhase = 3;
          player.animState = 'sprint';
        }
      }

      var len = Math.hypot(moveX, moveY) || 1;
      moveX /= len;
      moveY /= len;

      player.vx = moveX * moveSpeed;
      player.vy = moveY * moveSpeed;
      player.facing = Math.atan2(moveY, moveX);

      // 保持皮球在踩单车期间吸附脚下
      var ball = world.ball || null;
      if (ball && ball.ownerId === player.id) {
        var wiggle = Math.sin(player._viniElapsed * 32) * 3.5;
        ball.x = player.x + moveX * 22 + (-moveY) * wiggle;
        ball.y = player.y + moveY * 22 + moveX * wiggle;
        ball.z = 0;
        ball.vx = player.vx;
        ball.vy = player.vy;
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._viniPhase = 0;
      player._viniElapsed = 0;
    }
  };

  /**
   * 维尼修斯手绘 Q 版 2.2 头身渲染（原点 (0,0) 在脚底，头顶 y = -46.0）
   */
  function drawViniciusBody(ctx, player, anim, helpers, alphaScale) {
    var wScale = (player && typeof player.widthScale === 'number') ? player.widthScale : WIDTH_SCALE;
    var state = anim.state || 'idle';
    var time = anim.time || 0;
    var stride = anim.stride || 0;
    var dirX = anim.dirX !== undefined ? anim.dirX : 1;
    var isBack = Boolean(anim.isBack);
    var isSkill = Boolean(player && player._starSkillActive) || state === 'skill';
    var isCelebrate = state === 'celebrate';
    var isKick = state === 'kick';
    var isTackle = state === 'tackle';

    var faceSide = dirX >= -0.05 ? 1 : -1;
    var sambaSway = isCelebrate ? Math.sin(time * 10.5) * 2.2 : 0;
    var stepoverSway = isSkill ? Math.sin(time * 28.0) * 2.6 : 0;
    var bob = (state === 'run' || state === 'sprint')
      ? Math.abs(stride) * 2.4
      : (isCelebrate ? Math.abs(Math.sin(time * 10.5)) * 2.5 : Math.sin(time * 3.4) * 0.7);

    var lean = isTackle
      ? faceSide * 0.34
      : (isSkill ? stepoverSway * 0.06 : (state === 'sprint' ? faceSide * 0.12 : faceSide * 0.04));

    ctx.save();
    if (alphaScale !== undefined && alphaScale < 1) {
      ctx.globalAlpha = alphaScale;
    }
    ctx.scale(wScale, 1);
    ctx.translate(sambaSway + stepoverSway * 0.4, -bob);
    ctx.rotate(lean);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // === 1. 灵巧双腿、红袜（#DC2626）、桑巴疾速战靴 ===
    var legSwing = isSkill
      ? Math.sin(time * 30.0) * 6.0
      : ((state === 'run' || state === 'sprint') ? stride * 5.4 : 0);
    var kickLift = isKick ? 5.0 : 0;
    var leftFootX = -4.0 + legSwing * faceSide;
    var leftFootY = -2.0 - Math.max(0, legSwing) * 0.35 - (faceSide < 0 ? kickLift : 0);
    var rightFootX = 4.0 - legSwing * faceSide;
    var rightFootY = -2.0 - Math.max(0, -legSwing) * 0.35 - (faceSide > 0 ? kickLift : 0);

    var legs = [
      { hipX: -3.4, fx: leftFootX, fy: leftFootY },
      { hipX: 3.4, fx: rightFootX, fy: rightFootY }
    ];
    for (var i = 0; i < legs.length; i++) {
      var leg = legs[i];
      // 小腿肌肤（#7D4E34）
      ctx.strokeStyle = '#7D4E34';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(leg.hipX, -13.2);
      ctx.lineTo(leg.fx, leg.fy - 2.8);
      ctx.stroke();

      // 醒目红袜（#DC2626）+ 描边
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5.8;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.34, -9.8);
      ctx.lineTo(leg.fx, leg.fy - 1.6);
      ctx.stroke();

      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.34, -9.8);
      ctx.lineTo(leg.fx, leg.fy - 1.6);
      ctx.stroke();

      // 红袜白色顶边
      var cuffX = leg.hipX + (leg.fx - leg.hipX) * 0.36;
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cuffX - 1.9, -9.5);
      ctx.lineTo(cuffX + 1.9, -9.5);
      ctx.stroke();

      // 荧光黄/黑桑巴战靴
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.ellipse(leg.fx + faceSide * 1.4, leg.fy, 4.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(leg.fx - 1.1, leg.fy - 0.5);
      ctx.lineTo(leg.fx + faceSide * 3.3, leg.fy - 0.1);
      ctx.stroke();
    }

    // === 2. 皇马白短裤（#F8FAFC） ===
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, -8.2, -16.2, 16.4, 7.4, 3.0);
    ctx.fill();
    ctx.fillStyle = '#DCE4F0';
    ctx.fillRect(1.6, -15.6, 6.0, 6.2);
    // 裤边金色细条
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(-7.6, -15.0, 1.5, 5.2);
    ctx.fillRect(6.1, -15.0, 1.5, 5.2);
    roundedRectPath(ctx, -8.2, -16.2, 16.4, 7.4, 3.0);
    ctx.stroke();

    // === 3. 皇马白衣 #7（#F8FAFC + 金/蓝饰边） ===
    ctx.save();
    roundedRectPath(ctx, -9.0, -27.6, 18.0, 12.6, 4.5);
    ctx.clip();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-10, -29, 20, 15);
    ctx.fillStyle = '#DCE4F0';
    ctx.fillRect(3.0, -29, 7.0, 15);
    ctx.fillRect(-10, -17.2, 20, 2.8);

    // 肩部金边与深蓝领口
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-8.4, -26.6);
    ctx.lineTo(-4.0, -27.2);
    ctx.moveTo(4.0, -27.2);
    ctx.lineTo(8.4, -26.6);
    ctx.stroke();

    ctx.strokeStyle = '#0F2557';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -27.8, 3.7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, -9.0, -27.6, 18.0, 12.6, 4.5);
    ctx.stroke();

    // 胸口队徽与 #7 号码
    if (!isBack) {
      ctx.fillStyle = '#D4AF37';
      ctx.beginPath();
      ctx.arc(-4.6, -23.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, 2.1, -20.6, 7, '#0F2557', 7.8);
      }
    } else if (helpers && typeof helpers.drawJerseyNumber === 'function') {
      helpers.drawJerseyNumber(ctx, 0, -20.8, 7, '#0F2557', 9.2);
    }

    // === 4. 双臂（含桑巴舞庆祝姿势） ===
    var armSwing = (state === 'run' || state === 'sprint') ? stride * 4.5 : 0;
    var leftHandX = isCelebrate ? (-11.8 + sambaSway * 0.6) : (-10.6 - armSwing * 0.4);
    var leftHandY = isCelebrate ? -28.6 : (-18.0 + armSwing * 0.5);
    var rightHandX = isCelebrate ? (10.5 - sambaSway * 0.6) : (10.6 + armSwing * 0.4);
    var rightHandY = isCelebrate ? -19.8 : (-18.0 - armSwing * 0.5);

    var arms = [
      { sx: -8.4, sy: -24.8, hx: leftHandX, hy: leftHandY },
      { sx: 8.4, sy: -24.8, hx: rightHandX, hy: rightHandY }
    ];
    for (var a = 0; a < arms.length; a++) {
      var arm = arms[a];
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      ctx.strokeStyle = '#7D4E34';
      ctx.lineWidth = 3.1;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      // 白色短袖
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(arm.sx + (arm.hx - arm.sx) * 0.26, arm.sy + 1.1, 3.1, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 手掌
      ctx.fillStyle = '#7D4E34';
      ctx.beginPath();
      ctx.arc(arm.hx, arm.hy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // === 5. Q版大头（2.2 头身比例，头顶严格在 y = -46.0） ===
    var headCY = -35.8;
    var headRX = 10.1;
    var headRY = 9.2;

    // 耳朵
    ctx.fillStyle = '#7D4E34';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(-headRX + 0.5, headCY + 1.2, 2.4, 0, Math.PI * 2);
    ctx.arc(headRX - 0.5, headCY + 1.2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 脸部主轮廓（#7D4E34）
    ctx.fillStyle = '#7D4E34';
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.2, headRY - 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 赛璐璐光影 + 两侧剃短渐变青茬（Taper Fade）
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.3, headRY - 0.6, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#5C3621';
    ctx.beginPath();
    ctx.ellipse(faceSide * -4.2, headCY + 4.0, 9.0, 6.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // 两侧剃短的淡黑短茬过渡
    ctx.fillStyle = 'rgba(24, 20, 18, 0.32)';
    ctx.fillRect(-headRX, headCY - 6.0, 3.0, 5.2);
    ctx.fillRect(headRX - 3.0, headCY - 6.0, 3.0, 5.2);

    ctx.fillStyle = 'rgba(176, 122, 88, 0.34)';
    ctx.beginPath();
    ctx.ellipse(faceSide * 2.8, headCY - 1.8, 4.0, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.2, headRY - 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // === 6. 阳光桑巴五官 ===
    if (!isBack) {
      var eyeShift = faceSide * 1.6;
      var eyeY = headCY + 1.0;

      var eyeXs = [-3.4 + eyeShift, 3.4 + eyeShift];
      for (var e = 0; e < eyeXs.length; e++) {
        var ex = eyeXs[e];
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 2.15, 2.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16110F';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.45, eyeY + 0.1, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.8, eyeY - 0.55, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // 俏皮眉毛
      ctx.strokeStyle = '#181412';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(-5.3 + eyeShift, eyeY - 3.0);
      ctx.lineTo(-1.6 + eyeShift, eyeY - 3.3);
      ctx.moveTo(1.6 + eyeShift, eyeY - 3.3);
      ctx.lineTo(5.3 + eyeShift, eyeY - 3.0);
      ctx.stroke();

      // 灿烂露齿笑
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1E1410';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(eyeShift, eyeY + 3.6, isCelebrate || isSkill ? 3.1 : 2.5, 0.05 * Math.PI, 0.95 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // === 7. 两侧剃短、顶部黑短卷发（#181412，头顶抵达 y = -46.0） ===
    if (isBack) {
      // 后脑勺下方剃短渐变 + 顶部厚实卷发
      ctx.fillStyle = 'rgba(24, 20, 18, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, headCY + 0.2, headRX - 0.8, headRY - 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 仅顶部集中一簇利落黑短卷发（两侧干净利落）
    var topCurls = [
      { x: -4.4, y: headCY - 6.6, r: 3.1 },
      { x: -1.4, y: headCY - 7.1, r: 3.3 },
      { x: 1.8, y: headCY - 7.1, r: 3.3 },
      { x: 4.5, y: headCY - 6.5, r: 3.0 },
      { x: 0.2, y: headCY - 5.4, r: 3.0 }
    ];
    ctx.fillStyle = '#181412';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.45;
    for (var c = 0; c < topCurls.length; c++) {
      ctx.beginPath();
      ctx.arc(topCurls[c].x, topCurls[c].y, topCurls[c].r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#181412';
    for (var c2 = 0; c2 < topCurls.length; c2++) {
      ctx.beginPath();
      ctx.arc(topCurls[c2].x, topCurls[c2].y, topCurls[c2].r - 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 顶部黑卷发细高光
    ctx.strokeStyle = '#3A322E';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-1.8, headCY - 7.2, 1.4, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.2, headCY - 7.1, 1.4, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();

    // === 8. 技能激活期：桑巴黄绿脚下踩单车双环（无模糊阴影） ===
    if (isSkill && (alphaScale === undefined || alphaScale >= 0.99)) {
      var spinAngle = time * 14.0;
      ctx.save();
      ctx.translate(0, -3.5);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15.5, 6.2, 0, spinAngle, spinAngle + Math.PI * 1.15);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(34, 197, 94, 0.90)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.2, 4.8, 0, -spinAngle, -spinAngle + Math.PI * 1.15);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function customDraw(ctx, player, anim, helpers) {
    if (!ctx || !player) return;

    var isLegacy = !helpers || typeof anim === 'number';
    var animObj = isLegacy
      ? {
          time: typeof anim === 'number' ? anim : (player.animTime || 0),
          stride: (player.animState === 'run' || player.animState === 'sprint')
            ? Math.sin((player.animTime || 0) * 12)
            : 0,
          facing: typeof player.facing === 'number' ? player.facing : 0,
          dirX: Math.cos(typeof player.facing === 'number' ? player.facing : 0),
          dirY: Math.sin(typeof player.facing === 'number' ? player.facing : 0),
          isBack: Math.sin(typeof player.facing === 'number' ? player.facing : 0) < -0.42,
          state: player.animState || 'idle',
          isControlled: Boolean(helpers)
        }
      : anim;

    ctx.save();
    if (isLegacy) {
      ctx.translate(player.x || 0, player.y || 0);
    }

    // 1. 脚底阴影与阵营光环
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, 13.8, 6.6);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13.8, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, animObj);
    }

    // 2. 桑巴踩单车双残影（左右交替晃动视觉）
    if (player._starSkillActive) {
      ctx.save();
      ctx.translate(-7.0, 0.5);
      drawViniciusBody(ctx, player, animObj, helpers, 0.26);
      ctx.restore();

      ctx.save();
      ctx.translate(7.0, 0.5);
      drawViniciusBody(ctx, player, animObj, helpers, 0.26);
      ctx.restore();
    }

    // 3. 主体绘制
    drawViniciusBody(ctx, player, animObj, helpers, 1.0);

    ctx.restore();
  }

  var spec = {
    id: 'vinicius',
    name: '维尼修斯',
    role: 'FW',
    number: 7,
    heightCm: 176,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16,
    camp: 'allstar',
    tagline: '巴西桑巴飞翼，连续极速踩单车撕裂整条防线。',
    stats: {
      speed: 96,
      shoot: 82,
      pass: 78,
      dribble: 94,
      defense: 65,
      stamina: 76
    },
    visual: {
      heightCm: 176,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      skinColor: '#7D4E34',
      hairStyle: 'taper_fade_curly_top',
      hairColor: '#181412',
      jerseyPrimary: '#F8FAFC',
      jerseySecondary: '#D4AF37',
      shortsColor: '#F8FAFC',
      socksColor: '#DC2626',
      socksTrim: '#F8FAFC',
      bootsColor: '#FACC15',
      bootsAccent: '#16A34A',
      numberColor: '#0F2557',
      number: 7,
      accessories: ['madrid_white_red_socks', 'samba_dance'],
      customDraw: customDraw
    },
    starSkill: viniciusSkill,
    skills: {
      skill1: null,
      skill2: viniciusSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
