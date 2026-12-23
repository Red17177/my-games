(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var VISUAL_HEIGHT = 47.5;
  var WIDTH_SCALE = 0.96;
  var OUTLINE = '#1E1B2E';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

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

  function getPitchSize() {
    var pitch = FAS.Config && FAS.Config.PITCH ? FAS.Config.PITCH : null;
    return {
      width: pitch && typeof pitch.width === 'number' ? pitch.width : 2600,
      height: pitch && typeof pitch.height === 'number' ? pitch.height : 1600
    };
  }

  function releaseFinesseShot(world, player, api) {
    var ball = world && world.ball ? world.ball : null;
    if (!ball) return false;

    var distToBall = Math.hypot((ball.x || 0) - (player.x || 0), (ball.y || 0) - (player.y || 0));
    var hasBall = ball.ownerId === player.id || (!ball.ownerId && distToBall <= 62 && (ball.z || 0) <= 44);
    if (!hasBall) return false;

    var pitch = getPitchSize();
    var attackRight = player.team !== 'red';
    var goalX = attackRight ? pitch.width - 14 : 14;
    var midY = pitch.height * 0.5;
    // 瞄准远角：若身处上半区则兜向远端下角，反之兜向远端上角
    var farCornerSign = (player.y || midY) < midY ? 1 : -1;
    var targetY = midY + farCornerSign * 94;

    var dx = goalX - player.x;
    var dy = targetY - player.y;
    var dist = Math.hypot(dx, dy);
    if (dist < 1) {
      dx = attackRight ? 1 : -1;
      dy = 0;
      dist = 1;
    }

    var baseAngle = Math.atan2(dy, dx);
    // 先向外侧偏移一点出球角，再配合强马格努斯内旋形成大弧度远角兜射
    var curveSign = attackRight ? (farCornerSign > 0 ? 1 : -1) : (farCornerSign > 0 ? -1 : 1);
    var launchAngle = baseAngle - curveSign * 0.16;

    // 射程约 840：根据距离动态调节初速度与抛物线高度
    var rangeFactor = clamp(dist / 840, 0.72, 1.15);
    var shotSpeed = 795 + 115 * rangeFactor;
    var vx = Math.cos(launchAngle) * shotSpeed;
    var vy = Math.sin(launchAngle) * shotSpeed;
    var vz = 148 + 38 * rangeFactor;
    var spin = curveSign * 13.5;

    ball.x = player.x + Math.cos(baseAngle) * 20;
    ball.y = player.y + Math.sin(baseAngle) * 20;
    ball.z = Math.max(4, ball.z || 0);
    ball.heading = baseAngle;
    ball.lastKickerId = player.id;
    ball.lastTouchPlayerId = player.id;
    ball.lastTouchTeam = player.team;
    ball.pickupCooldown = 0.22;

    if (api && typeof api.kickBall === 'function') {
      api.kickBall(ball, vx, vy, vz, spin);
    } else if (FAS.Physics && typeof FAS.Physics.kickBall === 'function') {
      FAS.Physics.kickBall(ball, vx, vy, vz, spin);
    } else {
      ball.vx = vx;
      ball.vy = vy;
      ball.vz = vz;
      ball.spin = spin;
      ball.ownerId = null;
    }

    player.facing = baseAngle;
    player._kickTimer = 0.34;
    player.animState = 'kick';
    player.actionTimer = 0.34;
    player.z = 0;

    if (api && typeof api.pushEvent === 'function') {
      api.pushEvent({
        type: 'shot',
        x: ball.x,
        y: ball.y,
        z: ball.z,
        power: 1.0,
        team: player.team,
        playerId: player.id,
        angle: baseAngle,
        dirX: Math.cos(baseAngle),
        dirY: Math.sin(baseAngle)
      });
    }
    return true;
  }

  /**
   * 亚马尔专属技（键 2）：魔翼内切兜射
   * 冷却 7.5s，高速内切并轰出大弧度远角兜射，射程约 840
   */
  var yamalSkill = {
    id: 'yamal_cut_inside_finesse',
    name: '魔翼内切兜射',
    label: '魔翼内切兜射',
    cooldown: 7.5,
    maxCooldown: 7.5,
    duration: 0.62,
    range: 840,
    description: '高速内切晃开角度，随后左脚轰出大弧度远角兜射（射程约 840）。',

    trigger: function (world, player, api) {
      if (!world || !player) return false;
      player.z = 0;

      var pitch = getPitchSize();
      var attackRight = player.team !== 'red';
      var midY = pitch.height * 0.5;
      var goalX = attackRight ? pitch.width - 20 : 20;

      // 判定是否持球或可瞬间吸球内切
      var ball = world.ball || null;
      var canClaim = false;
      if (ball) {
        if (ball.ownerId === player.id) {
          canClaim = true;
        } else if (!ball.ownerId) {
          var d = Math.hypot((ball.x || 0) - player.x, (ball.y || 0) - player.y);
          if (d <= 64 && (ball.z || 0) <= 40) {
            ball.ownerId = player.id;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.z = 0;
            ball.lastTouchPlayerId = player.id;
            ball.lastTouchTeam = player.team;
            canClaim = true;
          }
        }
      }

      // 计算高速内切方向：朝中路与对方球门斜向内切
      var inwardY = (player.y || midY) < midY ? 1 : -1;
      var cutDx = attackRight ? 0.62 : -0.62;
      var cutDy = inwardY * 0.78;
      var len = Math.hypot(cutDx, cutDy) || 1;
      cutDx /= len;
      cutDy /= len;

      var distToGoal = Math.hypot(goalX - player.x, midY - player.y);
      var shouldShoot = canClaim && distToGoal <= 960;

      player._yamalCutDirX = cutDx;
      player._yamalCutDirY = cutDy;
      player._yamalElapsed = 0;
      player._yamalPendingShot = shouldShoot;
      player._yamalShotFired = false;

      player.facing = Math.atan2(cutDy, cutDx);
      player.vx = cutDx * 510;
      player.vy = cutDy * 510;
      player._skillSpeedMult = 1.42;
      player._burstTimer = 0.55;
      player._stealProtectTimer = 0.48;
      player.animState = 'skill';
      player.actionTimer = 0.62;

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'skill',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.9,
          team: player.team,
          playerId: player.id,
          dirX: cutDx,
          dirY: cutDy
        });
      }

      return true;
    },

    onTick: function (world, player, dt, api) {
      if (!world || !player) return;
      player.z = 0;
      player._yamalElapsed = (player._yamalElapsed || 0) + (dt || 0);

      var cutPhase = 0.22;
      var ball = world.ball || null;

      if (player._yamalElapsed < cutPhase) {
        // 第一阶段：魔翼高速内切，球紧贴脚下
        var dx = player._yamalCutDirX || Math.cos(player.facing || 0);
        var dy = player._yamalCutDirY || Math.sin(player.facing || 0);
        player.vx = dx * 500;
        player.vy = dy * 500;
        player.facing = Math.atan2(dy, dx);
        player.animState = 'skill';

        if (ball && ball.ownerId === player.id) {
          ball.x = player.x + dx * 21;
          ball.y = player.y + dy * 21;
          ball.z = 0;
          ball.vx = player.vx;
          ball.vy = player.vy;
        }
      } else if (player._yamalPendingShot && !player._yamalShotFired) {
        // 第二阶段：内切到位瞬间轰出大弧度远角兜射
        player._yamalShotFired = true;
        releaseFinesseShot(world, player, api);
        player._skillSpeedMult = 1.12;
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._yamalPendingShot = false;
      player._yamalShotFired = false;
      player._yamalElapsed = 0;
    }
  };

  /**
   * 亚马尔手绘 Q 版 2.2 头身渲染（原点 (0,0) 在脚底，头顶 y = -47.5）
   */
  function drawYamalBody(ctx, player, anim, helpers, alphaScale) {
    var h = VISUAL_HEIGHT;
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
    var bob = (state === 'run' || state === 'sprint')
      ? Math.abs(stride) * 2.2
      : (isCelebrate ? Math.abs(Math.sin(time * 7.5)) * 2.8 : Math.sin(time * 3.1) * 0.7);

    var lean = isTackle
      ? faceSide * 0.34
      : (isSkill ? faceSide * 0.14 : (state === 'sprint' ? faceSide * 0.1 : faceSide * 0.04));

    ctx.save();
    if (alphaScale !== undefined && alphaScale < 1) {
      ctx.globalAlpha = alphaScale;
    }
    ctx.scale(wScale, 1);
    ctx.translate(0, -bob);
    ctx.rotate(lean);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // === 1. 双腿、红袜、战靴 ===
    var legSwing = (state === 'run' || state === 'sprint') ? stride * 5.2 : 0;
    var kickLift = isKick ? 5.2 : 0;
    var leftFootX = -4.2 + legSwing * faceSide;
    var leftFootY = -2.0 - Math.max(0, legSwing) * 0.35 - (faceSide < 0 ? kickLift : 0);
    var rightFootX = 4.2 - legSwing * faceSide;
    var rightFootY = -2.0 - Math.max(0, -legSwing) * 0.35 - (faceSide > 0 ? kickLift : 0);

    var legs = [
      { hipX: -3.5, fx: leftFootX, fy: leftFootY },
      { hipX: 3.5, fx: rightFootX, fy: rightFootY }
    ];
    for (var i = 0; i < legs.length; i++) {
      var leg = legs[i];
      // 小腿肌肤（膝盖露出一小截）
      ctx.strokeStyle = '#B87D56';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(leg.hipX, -13.5);
      ctx.lineTo(leg.fx, leg.fy - 3.2);
      ctx.stroke();

      // 巴萨红袜（#A50044）+ 蓝金袜口
      ctx.strokeStyle = '#A50044';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.35, -10.0);
      ctx.lineTo(leg.fx, leg.fy - 2.0);
      ctx.stroke();

      ctx.strokeStyle = '#154284';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.33, -10.3);
      ctx.lineTo(leg.hipX + (leg.fx - leg.hipX) * 0.45, -9.2);
      ctx.stroke();

      // 小腿与袜子描边
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.45;
      roundedRectPath(ctx, leg.fx - 2.4, -12.6, 4.8, 10.6, 2.2);
      // 改为贴合脚踝的战靴造型
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(leg.fx + faceSide * 1.4, leg.fy, 4.6, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 亮粉/金疾速鞋面条纹
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(leg.fx - 1.2, leg.fy - 0.5);
      ctx.lineTo(leg.fx + faceSide * 3.5, leg.fy - 0.2);
      ctx.stroke();
    }

    // === 2. 深蓝短裤（#0F2557） ===
    ctx.fillStyle = '#0F2557';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, -8.2, -16.8, 16.4, 7.6, 3.0);
    ctx.fill();
    // 短裤右侧阴影面
    ctx.fillStyle = '#0A193C';
    ctx.beginPath();
    ctx.rect(1.5, -16.2, 6.2, 6.4);
    ctx.fill();
    // 短裤侧边红金细条
    ctx.fillStyle = '#A50044';
    ctx.fillRect(-7.7, -15.6, 1.8, 5.4);
    ctx.fillRect(5.9, -15.6, 1.8, 5.4);
    // 重描外框确保 1.5px 干净描边
    roundedRectPath(ctx, -8.2, -16.8, 16.4, 7.6, 3.0);
    ctx.stroke();

    // === 3. 巴萨红蓝间条球衣（#154284 / #A50044） ===
    ctx.save();
    roundedRectPath(ctx, -9.2, -28.4, 18.4, 13.0, 4.6);
    ctx.clip();

    // 蓝底 + 红竖条
    ctx.fillStyle = '#154284';
    ctx.fillRect(-10, -29, 20, 14);
    ctx.fillStyle = '#A50044';
    ctx.fillRect(-6.8, -29, 3.4, 14);
    ctx.fillRect(-1.7, -29, 3.4, 14);
    ctx.fillRect(3.4, -29, 3.4, 14);

    // 柔和赛璐璐阴影（右侧与下摆）
    ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
    ctx.fillRect(3.2, -29, 7, 14);
    ctx.fillRect(-10, -17.6, 20, 3.0);

    // 金色领口饰边
    ctx.strokeStyle = '#EDBB00';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -28.6, 4.1, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();

    // 球衣外轮廓 1.5px 描边
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, -9.2, -28.4, 18.4, 13.0, 4.6);
    ctx.stroke();

    // 球衣队徽与金色 #19 号码
    if (!isBack) {
      // 胸口小队徽
      ctx.fillStyle = '#EDBB00';
      ctx.beginPath();
      ctx.arc(-4.6, -24.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, 2.2, -21.2, 19, '#EDBB00', 7.6);
      }
    } else if (helpers && typeof helpers.drawJerseyNumber === 'function') {
      helpers.drawJerseyNumber(ctx, 0, -21.4, 19, '#EDBB00', 9.2);
    }

    // === 4. 双臂与手势（含“304”庆祝动作） ===
    var armSwing = (state === 'run' || state === 'sprint') ? stride * 4.2 : 0;
    var leftHandX = isCelebrate ? -6.2 : (-10.8 - armSwing * 0.4);
    var leftHandY = isCelebrate ? -25.2 : (-18.6 + armSwing * 0.5);
    var rightHandX = isCelebrate ? 6.2 : (10.8 + armSwing * 0.4);
    var rightHandY = isCelebrate ? -25.2 : (-18.6 - armSwing * 0.5);

    var arms = [
      { sx: -8.6, sy: -25.6, hx: leftHandX, hy: leftHandY, sleeve: '#154284' },
      { sx: 8.6, sy: -25.6, hx: rightHandX, hy: rightHandY, sleeve: '#A50044' }
    ];
    for (var a = 0; a < arms.length; a++) {
      var arm = arms[a];
      // 前臂肤色 + 描边
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      ctx.strokeStyle = '#B87D56';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      // 短袖
      ctx.fillStyle = arm.sleeve;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.ellipse(arm.sx + (arm.hx - arm.sx) * 0.25, arm.sy + 1.2, 3.2, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 小圆手
      ctx.fillStyle = '#B87D56';
      ctx.beginPath();
      ctx.arc(arm.hx, arm.hy, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // === 5. Q版大头（2.2 头身比例，头顶严格在 y = -47.5） ===
    var headCY = -36.8;
    var headRX = 10.6;
    var headRY = 9.6;

    // 后层蓬松卷发底轮廓
    ctx.fillStyle = '#321E11';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, headCY - 1.2, headRX + 2.4, headRY + 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 两侧小耳朵
    ctx.fillStyle = '#B87D56';
    ctx.beginPath();
    ctx.arc(-headRX + 0.6, headCY + 1.2, 2.5, 0, Math.PI * 2);
    ctx.arc(headRX - 0.6, headCY + 1.2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 脸部主轮廓
    ctx.fillStyle = '#B87D56';
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.3, headRY - 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 脸颊赛璐璐阴影与暖色高光
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.4, headRY - 0.7, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#915E3C';
    ctx.beginPath();
    ctx.ellipse(faceSide * -4.2, headCY + 4.4, 9.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(230, 178, 138, 0.36)';
    ctx.beginPath();
    ctx.ellipse(faceSide * 3.0, headCY - 2.0, 4.4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 脸部 1.5px 描边
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.3, headRY - 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // === 6. 少年感五官（背面时不绘五官） ===
    if (!isBack) {
      var eyeShift = faceSide * 1.6;
      var eyeY = headCY + 1.0;

      // 青春红晕
      ctx.fillStyle = 'rgba(239, 108, 108, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-4.6 + eyeShift, eyeY + 2.8, 2.1, 1.1, 0, 0, Math.PI * 2);
      ctx.ellipse(4.6 + eyeShift, eyeY + 2.8, 2.1, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // 明亮大眼 + 白色高光点
      var eyeXs = [-3.6 + eyeShift, 3.6 + eyeShift];
      for (var e = 0; e < eyeXs.length; e++) {
        var ex = eyeXs[e];
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 2.25, 2.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E1612';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.45, eyeY + 0.15, 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.85, eyeY - 0.65, 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      // 灵动浓眉
      ctx.strokeStyle = '#2B1B10';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(-5.6 + eyeShift, eyeY - 3.3);
      ctx.lineTo(-1.8 + eyeShift, eyeY - 3.7);
      ctx.moveTo(1.8 + eyeShift, eyeY - 3.7);
      ctx.lineTo(5.6 + eyeShift, eyeY - 3.3);
      ctx.stroke();

      // 自信少年笑容
      ctx.strokeStyle = '#2B1610';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      if (isCelebrate || isSkill) {
        ctx.fillStyle = '#FFFFFF';
        ctx.arc(eyeShift, eyeY + 4.0, 2.8, 0.05 * Math.PI, 0.95 * Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.arc(eyeShift, eyeY + 3.4, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }

    // === 7. 蓬松棕卷发（#4A2E1B / 高光 #70482C，头顶抵达 y = -47.5） ===
    var curls = [
      { x: -7.8, y: headCY - 4.2, r: 4.1 },
      { x: -4.2, y: headCY - 6.8, r: 4.5 },
      { x: 0.2, y: headCY - 7.3, r: 4.6 },
      { x: 4.6, y: headCY - 6.5, r: 4.4 },
      { x: 7.9, y: headCY - 3.9, r: 4.0 },
      { x: -2.2, y: headCY - 4.5, r: 3.6 },
      { x: 2.5, y: headCY - 4.4, r: 3.5 }
    ];

    if (isBack) {
      // 背面时蓬松卷发覆盖后脑勺
      ctx.fillStyle = '#4A2E1B';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, headCY - 0.8, headRX + 1.6, headRY + 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 外层描边卷发云团
    ctx.fillStyle = '#4A2E1B';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    for (var c = 0; c < curls.length; c++) {
      ctx.beginPath();
      ctx.arc(curls[c].x, curls[c].y, curls[c].r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 内层无描边融合填充，去掉杂乱交叉线
    ctx.fillStyle = '#4A2E1B';
    for (var c2 = 0; c2 < curls.length; c2++) {
      ctx.beginPath();
      ctx.arc(curls[c2].x, curls[c2].y, curls[c2].r - 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 暖棕色卷发高光弧
    ctx.strokeStyle = '#754B2E';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-3.6, headCY - 7.0, 2.3, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1.2, headCY - 7.6, 2.4, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.2, headCY - 6.4, 1.9, 1.2 * Math.PI, 1.9 * Math.PI);
    ctx.stroke();

    // === 8. 技能激活期：魔翼红蓝金弧光特效（严禁使用模糊阴影属性） ===
    if (isSkill && (alphaScale === undefined || alphaScale >= 0.99)) {
      var pulse = 0.65 + 0.35 * Math.sin(time * 18);
      var footGlow = ctx.createRadialGradient(faceSide * 5, -4, 1, faceSide * 5, -4, 13);
      footGlow.addColorStop(0, 'rgba(237, 187, 0, 0.72)');
      footGlow.addColorStop(0.55, 'rgba(165, 0, 68, 0.34)');
      footGlow.addColorStop(1, 'rgba(21, 66, 132, 0.0)');
      ctx.fillStyle = footGlow;
      ctx.beginPath();
      ctx.arc(faceSide * 5, -4, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(237, 187, 0, ' + (0.75 * pulse).toFixed(2) + ')';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, -18, 16.5, -0.45 * Math.PI, 0.35 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(165, 0, 68, ' + (0.65 * pulse).toFixed(2) + ')';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(0, -18, 19.5, 0.65 * Math.PI, 1.35 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function customDraw(ctx, player, anim, helpers) {
    if (!ctx || !player) return;

    // 兼容旧版 (ctx, player, time, isControlled) 调用方式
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

    // 1. 脚底阴影与阵营区分光环
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, 14.0, 6.8);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 14.0, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, animObj);
    }

    // 2. 技能高速内切残影
    if (player._starSkillActive) {
      var ghostShift = (animObj.dirX >= 0 ? -1 : 1) * 7.5;
      ctx.save();
      ctx.translate(ghostShift, 1.5);
      drawYamalBody(ctx, player, animObj, helpers, 0.32);
      ctx.restore();
    }

    // 3. 主体角色绘制
    drawYamalBody(ctx, player, animObj, helpers, 1.0);

    ctx.restore();
  }

  var spec = {
    id: 'yamal',
    name: '亚马尔',
    role: 'FW',
    number: 19,
    heightCm: 180,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16,
    camp: 'allstar',
    tagline: '17岁天才魔翼，左脚内切弧线直挂远角。',
    stats: {
      speed: 88,
      shoot: 81,
      pass: 87,
      dribble: 95,
      defense: 66,
      stamina: 75
    },
    visual: {
      heightCm: 180,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      skinColor: '#B87D56',
      hairStyle: 'fluffy_curly',
      hairColor: '#4A2E1B',
      jerseyPrimary: '#154284',
      jerseySecondary: '#A50044',
      shortsColor: '#0F2557',
      socksColor: '#A50044',
      socksTrim: '#EDBB00',
      bootsColor: '#1E293B',
      bootsAccent: '#EC4899',
      numberColor: '#EDBB00',
      number: 19,
      accessories: ['barca_stripes', '304_celebration'],
      customDraw: customDraw
    },
    starSkill: yamalSkill,
    skills: {
      skill1: null,
      skill2: yamalSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
