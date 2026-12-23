(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var VISUAL_HEIGHT = 50.0;
  var WIDTH_SCALE = 1.04;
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

  function findPlayerById(world, id) {
    if (!world || !Array.isArray(world.players) || !id) return null;
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i] && world.players[i].id === id) {
        return world.players[i];
      }
    }
    return null;
  }

  function triggerPostStealSurge(world, player, api) {
    var pitch = getPitchSize();
    var attackRight = player.team !== 'red';
    var goalX = attackRight ? pitch.width - 120 : 120;
    var goalY = pitch.height * 0.5;
    var dx = goalX - player.x;
    var dy = goalY - player.y;
    var dist = Math.hypot(dx, dy) || 1;
    dx /= dist;
    dy /= dist;

    player._bellinghamWonBall = true;
    player._bellinghamSurgeTimer = 0.92;
    player.facing = Math.atan2(dy, dx);
    player.vx = dx * 435;
    player.vy = dy * 435;
    player._skillSpeedMult = 1.48;
    player._burstTimer = 0.92;
    player._stealProtectTimer = 0.85;
    player._tackleTimer = 0;
    player.animState = 'sprint';
    player.actionTimer = 0.55;
    player.z = 0;

    if (api && typeof api.pushEvent === 'function') {
      api.pushEvent({
        type: 'steal',
        x: player.x,
        y: player.y,
        z: 0,
        power: 1.0,
        team: player.team,
        playerId: player.id,
        dirX: dx,
        dirY: dy
      });
    }
  }

  function attemptDominanceIntercept(world, player, api) {
    var ball = world && world.ball ? world.ball : null;
    if (!ball) return false;

    if (ball.ownerId === player.id) {
      return false;
    }

    var owner = ball.ownerId ? findPlayerById(world, ball.ownerId) : null;
    // 不抢队友脚下球
    if (owner && owner.team === player.team) {
      return false;
    }

    var reach = owner ? 88 : 94;
    var distBall = Math.hypot((ball.x || 0) - player.x, (ball.y || 0) - player.y);
    var distOwner = owner ? Math.hypot((owner.x || 0) - player.x, (owner.y || 0) - player.y) : Infinity;

    if (owner) {
      if (distOwner <= reach || distBall <= reach) {
        // 霸气断球并让对手短暂踉跄
        owner._stunTimer = Math.max(owner._stunTimer || 0, 0.48);
        owner.vx = (owner.vx || 0) * 0.25;
        owner.vy = (owner.vy || 0) * 0.25;

        ball.ownerId = player.id;
        ball.x = player.x + Math.cos(player.facing || 0) * 20;
        ball.y = player.y + Math.sin(player.facing || 0) * 20;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.lastTouchPlayerId = player.id;
        ball.lastTouchTeam = player.team;
        ball.pickupCooldown = 0;

        triggerPostStealSurge(world, player, api);
        return true;
      }
    } else if (distBall <= reach && (ball.z || 0) <= 60) {
      ball.ownerId = player.id;
      ball.x = player.x + Math.cos(player.facing || 0) * 20;
      ball.y = player.y + Math.sin(player.facing || 0) * 20;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.lastTouchPlayerId = player.id;
      ball.lastTouchTeam = player.team;
      ball.pickupCooldown = 0;

      triggerPostStealSurge(world, player, api);
      return true;
    }

    return false;
  }

  /**
   * 贝林厄姆专属技（键 2）：中场统治拦截
   * 冷却 8.0s，大范围霸气滑步断球并在得球后瞬间提速推进
   */
  var bellinghamSkill = {
    id: 'bellingham_midfield_dominance',
    name: '中场统治拦截',
    label: '中场统治拦截',
    cooldown: 8.0,
    maxCooldown: 8.0,
    duration: 1.25,
    range: 155,
    description: '大范围霸气滑步断球，得球瞬间触发强力提速推进并护球碾压中场。',

    trigger: function (world, player, api) {
      if (!world || !player) return false;
      player.z = 0;

      var ball = world.ball || null;
      player._bellinghamElapsed = 0;
      player._bellinghamWonBall = false;
      player._bellinghamSurgeTimer = 0;

      // 若已持球，则直接发动霸气中场推进（震退近身逼抢对手）
      if (ball && ball.ownerId === player.id) {
        if (Array.isArray(world.players)) {
          for (var i = 0; i < world.players.length; i++) {
            var opp = world.players[i];
            if (!opp || opp.team === player.team) continue;
            var odx = opp.x - player.x;
            var ody = opp.y - player.y;
            var od = Math.hypot(odx, ody);
            if (od > 0 && od <= 86) {
              opp.vx = (odx / od) * 260;
              opp.vy = (ody / od) * 260;
              opp._stunTimer = Math.max(opp._stunTimer || 0, 0.35);
            }
          }
        }
        triggerPostStealSurge(world, player, api);
        return true;
      }

      // 朝向皮球（280px 内自动微锁）或当前朝向发动大范围滑步断球
      var dirX = Math.cos(player.facing || 0);
      var dirY = Math.sin(player.facing || 0);
      if (ball) {
        var bdx = (ball.x || 0) - player.x;
        var bdy = (ball.y || 0) - player.y;
        var bdist = Math.hypot(bdx, bdy);
        if (bdist > 4 && bdist <= 300) {
          dirX = bdx / bdist;
          dirY = bdy / bdist;
        }
      }

      player._bellinghamSlideDirX = dirX;
      player._bellinghamSlideDirY = dirY;
      player.facing = Math.atan2(dirY, dirX);
      player.vx = dirX * 590;
      player.vy = dirY * 590;
      player._tackleTimer = 0.28;
      player._skillSpeedMult = 1.28;
      player.animState = 'tackle';
      player.actionTimer = 0.32;

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'tackle',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.95,
          team: player.team,
          playerId: player.id,
          dirX: dirX,
          dirY: dirY
        });
      }

      // 起手瞬间即判定一次大范围断球
      attemptDominanceIntercept(world, player, api);
      return true;
    },

    onTick: function (world, player, dt, api) {
      if (!world || !player) return;
      player.z = 0;
      var safeDt = dt || 0;
      player._bellinghamElapsed = (player._bellinghamElapsed || 0) + safeDt;

      if (!player._bellinghamWonBall) {
        if (player._bellinghamElapsed <= 0.30) {
          // 霸气滑步扫荡判定窗口
          var sdx = player._bellinghamSlideDirX || Math.cos(player.facing || 0);
          var sdy = player._bellinghamSlideDirY || Math.sin(player.facing || 0);
          var decay = clamp(1 - player._bellinghamElapsed * 1.4, 0.55, 1.0);
          player.vx = sdx * 560 * decay;
          player.vy = sdy * 560 * decay;
          player.animState = 'tackle';
          attemptDominanceIntercept(world, player, api);
        } else {
          // 未断到球时平滑收招，保留小幅机动
          player._skillSpeedMult = 1.08;
        }
      } else {
        // 得球后提速推进阶段：球稳贴脚下
        player._bellinghamSurgeTimer = Math.max(0, (player._bellinghamSurgeTimer || 0) - safeDt);
        var ball = world.ball || null;
        if (ball && ball.ownerId === player.id) {
          var fx = Math.cos(player.facing || 0);
          var fy = Math.sin(player.facing || 0);
          ball.x = player.x + fx * 22;
          ball.y = player.y + fy * 22;
          ball.z = 0;
        }
        if (player._bellinghamSurgeTimer <= 0) {
          player._skillSpeedMult = 1.0;
        }
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._bellinghamWonBall = false;
      player._bellinghamSurgeTimer = 0;
      player._bellinghamElapsed = 0;
    }
  };

  /**
   * 贝林厄姆手绘 Q 版 2.2 头身渲染（原点 (0,0) 在脚底，头顶 y = -50.0）
   */
  function drawBellinghamBody(ctx, player, anim, helpers, alphaScale) {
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
      ? Math.abs(stride) * 2.3
      : (isCelebrate ? Math.abs(Math.sin(time * 5.2)) * 1.6 : Math.sin(time * 2.8) * 0.65);

    var lean = isTackle
      ? faceSide * 0.38
      : (state === 'sprint' ? faceSide * 0.11 : faceSide * 0.04);

    ctx.save();
    if (alphaScale !== undefined && alphaScale < 1) {
      ctx.globalAlpha = alphaScale;
    }
    ctx.scale(wScale, 1);
    ctx.translate(0, -bob);
    ctx.rotate(lean);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // === 1. 修长双腿、白袜、黑金战靴 ===
    var legSwing = (state === 'run' || state === 'sprint') ? stride * 5.6 : 0;
    var kickLift = isKick ? 5.6 : 0;
    var slideStretch = isTackle ? faceSide * 4.5 : 0;
    var leftFootX = -4.6 + legSwing * faceSide + slideStretch;
    var leftFootY = -2.0 - Math.max(0, legSwing) * 0.35 - (faceSide < 0 ? kickLift : 0);
    var rightFootX = 4.6 - legSwing * faceSide - slideStretch * 0.3;
    var rightFootY = -2.0 - Math.max(0, -legSwing) * 0.35 - (faceSide > 0 ? kickLift : 0);

    var legs = [
      { hipX: -3.8, fx: leftFootX, fy: leftFootY },
      { hipX: 3.8, fx: rightFootX, fy: rightFootY }
    ];
    for (var i = 0; i < legs.length; i++) {
      var leg = legs[i];
      // 小腿肌肤（#A9714B）
      ctx.strokeStyle = '#A9714B';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(leg.hipX, -14.8);
      ctx.lineTo(leg.fx, leg.fy - 3.0);
      ctx.stroke();

      // 皇马白袜（#F8FAFC）+ 描边
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.36, -10.8);
      ctx.lineTo(leg.fx, leg.fy - 1.8);
      ctx.stroke();

      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + (leg.fx - leg.hipX) * 0.36, -10.8);
      ctx.lineTo(leg.fx, leg.fy - 1.8);
      ctx.stroke();

      // 袜口金色与深蓝双条纹
      var cuffX = leg.hipX + (leg.fx - leg.hipX) * 0.38;
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cuffX - 2.1, -10.4);
      ctx.lineTo(cuffX + 2.1, -10.4);
      ctx.stroke();
      ctx.strokeStyle = '#0F2557';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cuffX - 2.0, -9.1);
      ctx.lineTo(cuffX + 2.0, -9.1);
      ctx.stroke();

      // 黑金战靴
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(leg.fx + faceSide * 1.5, leg.fy, 4.9, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(leg.fx - 1.4, leg.fy - 0.5);
      ctx.lineTo(leg.fx + faceSide * 3.8, leg.fy - 0.2);
      ctx.stroke();
    }

    // === 2. 深蓝短裤（#0F2557）+ 金色侧边 ===
    ctx.fillStyle = '#0F2557';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, -8.8, -18.4, 17.6, 8.2, 3.2);
    ctx.fill();
    ctx.fillStyle = '#091738';
    ctx.fillRect(1.8, -17.6, 6.4, 6.8);
    // 金色侧饰条
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(-8.2, -17.1, 1.8, 5.8);
    ctx.fillRect(6.4, -17.1, 1.8, 5.8);
    roundedRectPath(ctx, -8.8, -18.4, 17.6, 8.2, 3.2);
    ctx.stroke();

    // === 3. 皇马白衣金边（#F8FAFC + #D4AF37） ===
    ctx.save();
    roundedRectPath(ctx, -9.8, -30.8, 19.6, 13.8, 4.8);
    ctx.clip();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-11, -32, 22, 16);

    // 赛璐璐冷灰阴影（右侧与下摆）
    ctx.fillStyle = '#DCE4F0';
    ctx.fillRect(3.4, -32, 7.5, 16);
    ctx.fillRect(-11, -19.2, 22, 3.0);

    // 肩部经典金色三条纹
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-9.2, -29.6);
    ctx.lineTo(-4.4, -30.4);
    ctx.moveTo(4.4, -30.4);
    ctx.lineTo(9.2, -29.6);
    ctx.stroke();

    // 深蓝 + 金色双层 V 领
    ctx.strokeStyle = '#0F2557';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-4.0, -30.8);
    ctx.lineTo(0, -27.2);
    ctx.lineTo(4.0, -30.8);
    ctx.stroke();

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-3.2, -30.8);
    ctx.lineTo(0, -28.0);
    ctx.lineTo(3.2, -30.8);
    ctx.stroke();
    ctx.restore();

    // 球衣外描边
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.55;
    roundedRectPath(ctx, -9.8, -30.8, 19.6, 13.8, 4.8);
    ctx.stroke();

    // 胸口皇马金色队徽与 #5 号码
    if (!isBack) {
      ctx.fillStyle = '#D4AF37';
      ctx.beginPath();
      ctx.arc(-5.0, -26.2, 1.7, 0, Math.PI * 2);
      ctx.fill();
      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, 2.2, -22.8, 5, '#0F2557', 8.2);
      }
    } else if (helpers && typeof helpers.drawJerseyNumber === 'function') {
      helpers.drawJerseyNumber(ctx, 0, -23.0, 5, '#0F2557', 9.8);
    }

    // === 4. 双臂（含标志性“张开双臂 Belligol”庆祝姿势） ===
    var armSwing = (state === 'run' || state === 'sprint') ? stride * 4.4 : 0;
    var leftHandX = isCelebrate ? -16.8 : (-11.6 - armSwing * 0.4);
    var leftHandY = isCelebrate ? -28.2 : (-20.4 + armSwing * 0.5);
    var rightHandX = isCelebrate ? 16.8 : (11.6 + armSwing * 0.4);
    var rightHandY = isCelebrate ? -28.2 : (-20.4 - armSwing * 0.5);

    var arms = [
      { sx: -9.2, sy: -27.6, hx: leftHandX, hy: leftHandY },
      { sx: 9.2, sy: -27.6, hx: rightHandX, hy: rightHandY }
    ];
    for (var a = 0; a < arms.length; a++) {
      var arm = arms[a];
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6.0;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      ctx.strokeStyle = '#A9714B';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(arm.sx, arm.sy);
      ctx.lineTo(arm.hx, arm.hy);
      ctx.stroke();

      // 白色短袖 + 金色袖口
      var slvX = arm.sx + (arm.hx - arm.sx) * 0.28;
      var slvY = arm.sy + (arm.hy - arm.sy) * 0.28;
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.ellipse(slvX, slvY, 3.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(slvX, slvY, 2.7, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();

      // 手掌
      ctx.fillStyle = '#A9714B';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(arm.hx, arm.hy, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // === 5. Q版大头（2.2 头身比例，头顶严格在 y = -50.0） ===
    var headCY = -39.4;
    var headRX = 10.6;
    var headRY = 9.8;

    // 耳朵
    ctx.fillStyle = '#A9714B';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-headRX + 0.6, headCY + 1.4, 2.5, 0, Math.PI * 2);
    ctx.arc(headRX - 0.6, headCY + 1.4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 脸部轮廓
    ctx.fillStyle = '#A9714B';
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.2, headRY - 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 脸部赛璐璐光影
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.3, headRY - 0.6, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#825335';
    ctx.beginPath();
    ctx.ellipse(faceSide * -4.4, headCY + 4.4, 9.4, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(218, 165, 126, 0.34)';
    ctx.beginPath();
    ctx.ellipse(faceSide * 3.0, headCY - 2.0, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.ellipse(0, headCY + 0.8, headRX - 0.2, headRY - 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // === 6. 沉稳霸气五官 ===
    if (!isBack) {
      var eyeShift = faceSide * 1.5;
      var eyeY = headCY + 1.2;

      var eyeXs = [-3.6 + eyeShift, 3.6 + eyeShift];
      for (var e = 0; e < eyeXs.length; e++) {
        var ex = eyeXs[e];
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 2.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#181412';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.45, eyeY + 0.1, 1.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex + faceSide * 0.8, eyeY - 0.55, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // 坚毅英气剑眉
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(-5.8 + eyeShift, eyeY - 3.3);
      ctx.lineTo(-1.6 + eyeShift, eyeY - 2.9);
      ctx.moveTo(1.6 + eyeShift, eyeY - 2.9);
      ctx.lineTo(5.8 + eyeShift, eyeY - 3.3);
      ctx.stroke();

      // 自信嘴角 / Belligol 霸气大笑
      ctx.strokeStyle = '#23140E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (isCelebrate) {
        ctx.fillStyle = '#FFFFFF';
        ctx.arc(eyeShift, eyeY + 4.1, 2.9, 0.05 * Math.PI, 0.95 * Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.moveTo(-2.4 + eyeShift, eyeY + 4.5);
        ctx.quadraticCurveTo(eyeShift, eyeY + 5.5, 2.6 + eyeShift, eyeY + 4.2);
        ctx.stroke();
      }
    }

    // === 7. 黑短卷发（#1C1917，紧致利落，头顶抵达 y = -50.0） ===
    if (isBack) {
      ctx.fillStyle = '#1C1917';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, headCY - 1.2, headRX + 0.7, headRY - 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    var shortCurls = [
      { x: -7.2, y: headCY - 4.4, r: 3.1 },
      { x: -4.2, y: headCY - 6.8, r: 3.5 },
      { x: -0.6, y: headCY - 7.3, r: 3.6 },
      { x: 3.2, y: headCY - 7.0, r: 3.5 },
      { x: 6.7, y: headCY - 4.8, r: 3.1 }
    ];
    ctx.fillStyle = '#1C1917';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.45;
    for (var c = 0; c < shortCurls.length; c++) {
      ctx.beginPath();
      ctx.arc(shortCurls[c].x, shortCurls[c].y, shortCurls[c].r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 融合内部圆，保持短卷发干净边界
    ctx.fillStyle = '#1C1917';
    for (var c2 = 0; c2 < shortCurls.length; c2++) {
      ctx.beginPath();
      ctx.arc(shortCurls[c2].x, shortCurls[c2].y, shortCurls[c2].r - 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 细微卷发高光点
    ctx.strokeStyle = '#3F3A36';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(-3.4, headCY - 6.8, 1.5, 1.2 * Math.PI, 1.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1.2, headCY - 7.3, 1.6, 1.2 * Math.PI, 1.9 * Math.PI);
    ctx.stroke();

    // === 8. 技能激活期：中场统治金蓝冲击波与推进气流（无模糊阴影） ===
    if (isSkill && (alphaScale === undefined || alphaScale >= 0.99)) {
      var won = Boolean(player && player._bellinghamWonBall);
      var wave = (time * 3.8) % 1;
      if (!won) {
        // 大范围滑步拦截扩张金环
        var ringR = 16 + wave * 18;
        ctx.strokeStyle = 'rgba(212, 175, 55, ' + (0.85 * (1 - wave)).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -4, ringR, ringR * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 得球后瞬间提速推进的金色速度箭纹
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 2.0;
        var backX = -faceSide * 13;
        ctx.beginPath();
        ctx.moveTo(backX, -28);
        ctx.lineTo(backX + faceSide * 5, -22);
        ctx.lineTo(backX, -16);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(backX - faceSide * 4, -26);
        ctx.lineTo(backX + faceSide * 1, -22);
        ctx.lineTo(backX - faceSide * 4, -18);
        ctx.stroke();
      }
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
      helpers.drawShadow(ctx, 15.2, 7.2);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 15.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, animObj);
    }

    // 2. 技能滑步/推进残影
    if (player._starSkillActive) {
      var ghostShift = (animObj.dirX >= 0 ? -1 : 1) * 8.0;
      ctx.save();
      ctx.translate(ghostShift, 1.0);
      drawBellinghamBody(ctx, player, animObj, helpers, 0.30);
      ctx.restore();
    }

    // 3. 主体绘制
    drawBellinghamBody(ctx, player, animObj, helpers, 1.0);

    ctx.restore();
  }

  var spec = {
    id: 'bellingham',
    name: '贝林厄姆',
    role: 'MF',
    number: 5,
    heightCm: 186,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16,
    camp: 'allstar',
    tagline: '全能中场霸主，滑步抢断后瞬间提速统治攻防。',
    stats: {
      speed: 82,
      shoot: 84,
      pass: 83,
      dribble: 84,
      defense: 78,
      stamina: 83
    },
    visual: {
      heightCm: 186,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      skinColor: '#A9714B',
      hairStyle: 'short_curly',
      hairColor: '#1C1917',
      jerseyPrimary: '#F8FAFC',
      jerseySecondary: '#D4AF37',
      shortsColor: '#0F2557',
      socksColor: '#F8FAFC',
      socksTrim: '#D4AF37',
      bootsColor: '#1E293B',
      bootsAccent: '#D4AF37',
      numberColor: '#0F2557',
      number: 5,
      accessories: ['madrid_gold_trim', 'belligol_celebration'],
      customDraw: customDraw
    },
    starSkill: bellinghamSkill,
    skills: {
      skill1: null,
      skill2: bellinghamSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
