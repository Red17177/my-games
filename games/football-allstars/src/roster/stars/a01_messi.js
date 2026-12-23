(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // ============================================================================
  // 球星档案：里奥·梅西 (Lionel Messi) — 阿根廷 #10
  // 严格遵循 STYLE_BIBLE.md v3、a01_messi.md 与 9人.jpeg 1:1 手绘 Q 版 2.2 头身比例
  // ============================================================================

  var PALETTE = {
    outline: '#1E2430',
    skyBlue: '#5CC2F2',
    skyBlueShadow: '#2E9AD6',
    white: '#F8FAFC',
    whiteShadow: '#DCE6F0',
    navy: '#12325A',
    shorts: '#1E2430',
    shortsShadow: '#121620',
    gold: '#F5B82E',
    goldHighlight: '#FFE07D',
    goldShadow: '#C78A14',
    skin: '#F4C7A6',
    skinShadow: '#DCA27C',
    skinBlush: '#E99B84',
    hair: '#3E271C',
    hairHighlight: '#614030',
    beard: '#3A2318',
    beardDark: '#26150E',
    eyeDark: '#1A1C24'
  };

  var METRICS = {
    heightCm: 170,
    visualHeight: 43.8,
    widthScale: 0.95,
    radius: 16
  };

  // ============================================================================
  // 通用数学与安全辅助函数（纯矢量绘制）
  // ============================================================================

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function emitWorldEvent(world, evt) {
    if (FAS.Engine && typeof FAS.Engine.pushEvent === 'function') {
      FAS.Engine.pushEvent(evt);
      return;
    }
    if (world && Array.isArray(world.frameEvents)) {
      world.frameEvents.push(evt);
    }
  }

  function incTeamStat(world, team, key) {
    if (world && world.stats && world.stats[team] && typeof world.stats[team][key] === 'number') {
      world.stats[team][key] += 1;
    }
  }

  function kickBallSafe(ball, vx, vy, vz, spin, kickerId, cooldownSec) {
    if (!ball) return;
    if (FAS.Physics && typeof FAS.Physics.kickBall === 'function') {
      FAS.Physics.kickBall(ball, vx, vy, vz, spin);
    } else {
      ball.vx = vx;
      ball.vy = vy;
      ball.vz = vz;
      ball.spin = spin;
      ball.ownerId = null;
    }
    ball.ownerId = null;
    ball.lastKickerId = kickerId || null;
    ball.lastTouchPlayerId = kickerId || null;
    ball.pickupCooldown = typeof cooldownSec === 'number' ? cooldownSec : 0.24;
  }

  // ============================================================================
  // 键 2 专属技：贴地魔法弧线（冷却 7.5s）
  // - 持球：强内旋贴地弧线射门，低平掠草急转直挂远角，射程约 820
  // - 无球：低重心灵巧滑步，快速横向/前向切入抢位（全程 z = 0）
  // ============================================================================

  var SKILL2_COOLDOWN = 7.5;
  var SKILL2_RANGE = 820;

  function triggerMessiSkill2(world, player, cmd) {
    if (!world || !player) return false;

    var nowCd = typeof player._skill2Cooldown === 'number' ? player._skill2Cooldown : 0;
    if (nowCd > 0.001) return false;

    var ball = world.ball;
    var hasBall = Boolean(ball && ball.ownerId === player.id);

    var moveX = cmd && typeof cmd.moveX === 'number' && Number.isFinite(cmd.moveX) ? cmd.moveX : 0;
    var moveY = cmd && typeof cmd.moveY === 'number' && Number.isFinite(cmd.moveY) ? cmd.moveY : 0;
    var hasMove = moveX * moveX + moveY * moveY > 0.0004;
    var aimAngle = hasMove ? Math.atan2(moveY, moveX) : (typeof player.facing === 'number' ? player.facing : 0);

    player.facing = aimAngle;
    player.z = 0;

    if (hasBall && ball) {
      // 持球模式：强内旋贴地魔法弧线射门（射程约 820）
      var pitchW = (world.pitch && world.pitch.width) || 2600;
      var pitchH = (world.pitch && world.pitch.height) || 1600;
      var goalX = player.team === 'blue' ? pitchW : 0;
      var goalY = pitchH * 0.5;

      var toGoalX = goalX - player.x;
      var toGoalY = goalY - player.y;
      var dirX = Math.cos(aimAngle);
      var dirY = Math.sin(aimAngle);

      // 计算内旋方向：优先朝球门中心内弯，直瞄时采用左脚招牌兜射内旋
      var crossToGoal = dirX * toGoalY - dirY * toGoalX;
      var curlSign;
      if (Math.abs(crossToGoal) > 12) {
        curlSign = crossToGoal > 0 ? 1 : -1;
      } else {
        curlSign = player.y >= goalY ? -1 : 1;
        if (player.team === 'red') curlSign = -curlSign;
      }

      // 略微外偏出脚角度，让马格努斯内旋把球兜回远角
      var launchAngle = aimAngle - curlSign * 0.135;
      var launchCos = Math.cos(launchAngle);
      var launchSin = Math.sin(launchAngle);

      // 物理校准：v0 = 1320, vz = 92（离地最高仅 ~4.3px 贴地掠草）+ 强内旋 spin = 3.85 => 综合射程 ~820
      var shotSpeed = 1320;
      var shotVz = 92;
      var shotSpin = curlSign * 3.85;

      ball.x = player.x + launchCos * 18;
      ball.y = player.y + launchSin * 18;
      ball.z = 0;

      kickBallSafe(
        ball,
        launchCos * shotSpeed,
        launchSin * shotSpeed,
        shotVz,
        shotSpin,
        player.id,
        0.26
      );
      ball.lastTouchTeam = player.team;
      ball.skillEffect = {
        type: 'messi_finesse',
        primaryColor: PALETTE.skyBlue,
        accentColor: PALETTE.gold,
        curlSign: curlSign,
        elapsed: 0,
        duration: 1.45,
        playerId: player.id
      };

      incTeamStat(world, player.team, 'shots');
      emitWorldEvent(world, {
        type: 'shot',
        x: ball.x,
        y: ball.y,
        z: 0,
        power: 1.0,
        team: player.team,
        playerId: player.id,
        skillId: 'messi_magic_curl'
      });

      player._kickTimer = 0.34;
      player._skillActiveTimer = 0.36;
      player._skillState = 'messi_curl_shot';
      player.animState = 'kick';
      player.animTime = 0;
    } else {
      // 无球模式：低重心灵巧滑步（敏捷变向切入，全程贴地 z = 0）
      var glideCos = Math.cos(aimAngle);
      var glideSin = Math.sin(aimAngle);
      var glideSpeed = 525;

      player.vx = glideCos * glideSpeed;
      player.vy = glideSin * glideSpeed;
      player.z = 0;
      player._skillActiveTimer = 0.38;
      player._skillState = 'messi_glide';
      player._skillDirX = glideCos;
      player._skillDirY = glideSin;
      player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.38);

      emitWorldEvent(world, {
        type: 'pass',
        x: player.x,
        y: player.y,
        z: 0,
        power: 0.72,
        team: player.team,
        playerId: player.id,
        skillId: 'messi_agile_glide'
      });
    }

    player._skill2Cooldown = SKILL2_COOLDOWN;
    player.skillCooldown = SKILL2_COOLDOWN;
    player.skillCooldownMax = SKILL2_COOLDOWN;
    return true;
  }

  function updateMessiSkill2(world, player, dt) {
    if (!player || !dt) return;

    if (typeof player._skill2Cooldown === 'number' && player._skill2Cooldown > 0) {
      player._skill2Cooldown = Math.max(0, player._skill2Cooldown - dt);
      player.skillCooldown = player._skill2Cooldown;
    }

    if (typeof player._skillActiveTimer === 'number' && player._skillActiveTimer > 0) {
      player._skillActiveTimer = Math.max(0, player._skillActiveTimer - dt);
      if (player._skillState === 'messi_glide' && player._skillActiveTimer > 0) {
        // 维持低重心轻盈滑步惯性，不离地
        var dirX = player._skillDirX || Math.cos(player.facing || 0);
        var dirY = player._skillDirY || Math.sin(player.facing || 0);
        var boost = 420 * (player._skillActiveTimer / 0.38);
        player.vx = player.vx * 0.72 + dirX * boost * 0.28;
        player.vy = player.vy * 0.72 + dirY * boost * 0.28;
        player.z = 0;
      }
      if (player._skillActiveTimer <= 0) {
        player._skillState = null;
      }
    }

    var ball = world && world.ball;
    if (ball && ball.skillEffect && ball.skillEffect.type === 'messi_finesse') {
      ball.skillEffect.elapsed += dt;
      if (ball.skillEffect.elapsed >= ball.skillEffect.duration || ball.ownerId) {
        ball.skillEffect = null;
      }
    }
  }

  // ============================================================================
  // 手绘 Q 版 2.2 头身绘制工具（纯矢量描边与色块）
  // ============================================================================

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

  function drawFallbackGround(ctx, player, isControlled) {
    var team = player && player.team === 'red' ? 'red' : 'blue';
    var ringColor = team === 'red' ? '#EF4444' : '#3B82F6';
    var ringInner = team === 'red' ? '#FCA5A5' : '#93C5FD';

    // 脚底接地椭圆阴影（纯半透明填充）
    ctx.save();
    ctx.fillStyle = 'rgba(10, 24, 14, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 1.2, 13.5, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 蓝/红队伍识别脚环
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isControlled ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0.8, 15.2, 6.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (isControlled) {
      ctx.strokeStyle = ringInner;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0.8, 17.4, 7.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLegAndGoldBoot(ctx, hipX, hipY, strideX, liftY, isFrontFoot, facingDir) {
    ctx.save();
    var kneeX = hipX + strideX * 0.45;
    var kneeY = hipY + 3.2 - liftY * 0.45;
    var ankleX = hipX + strideX;
    var ankleY = Math.min(-2.1, -2.2 - liftY);

    // 皮肤小腿段（短裤下缘到白袜上缘）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY - 1.2);
    ctx.stroke();

    ctx.strokeStyle = isFrontFoot ? PALETTE.skin : PALETTE.skinShadow;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY - 1.2);
    ctx.stroke();

    // 白袜 + 天蓝双环条纹
    var sockTopX = hipX + strideX * 0.56;
    var sockTopY = hipY + (ankleY - hipY) * 0.42;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(sockTopX, sockTopY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    ctx.strokeStyle = isFrontFoot ? PALETTE.white : PALETTE.whiteShadow;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(sockTopX, sockTopY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    // 袜口天蓝环
    ctx.strokeStyle = PALETTE.skyBlue;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sockTopX - 1.3, sockTopY + 0.6);
    ctx.lineTo(sockTopX + 1.3, sockTopY + 0.6);
    ctx.stroke();

    // 标志性金靴
    var bootDir = facingDir || 1;
    var bootX = ankleX + bootDir * 1.1;
    var bootY = ankleY + 1.4;
    ctx.save();
    ctx.translate(bootX, bootY);
    ctx.fillStyle = isFrontFoot ? PALETTE.gold : PALETTE.goldShadow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(bootDir * 0.8, 0, 3.6, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 金靴高光条
    ctx.strokeStyle = PALETTE.goldHighlight;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-1.0 * bootDir, -0.7);
    ctx.lineTo(2.4 * bootDir, -0.4);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawArm(ctx, shoulderX, shoulderY, handX, handY, isFront) {
    ctx.save();
    var sleeveEndX = shoulderX + (handX - shoulderX) * 0.42;
    var sleeveEndY = shoulderY + (handY - shoulderY) * 0.42;

    // 手臂皮肤段
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(sleeveEndX, sleeveEndY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = isFront ? PALETTE.skin : PALETTE.skinShadow;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sleeveEndX, sleeveEndY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // 蓝白短袖
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(sleeveEndX, sleeveEndY);
    ctx.stroke();

    ctx.strokeStyle = isFront ? PALETTE.skyBlue : PALETTE.skyBlueShadow;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(sleeveEndX, sleeveEndY);
    ctx.stroke();

    // 深蓝袖口边
    ctx.fillStyle = PALETTE.navy;
    ctx.beginPath();
    ctx.arc(sleeveEndX, sleeveEndY, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Q 版圆润小手
    ctx.fillStyle = isFront ? PALETTE.skin : PALETTE.skinShadow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(handX, handY, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawJerseyAndShorts(ctx, wScale, viewMode, flipX, bobY) {
    var torsoW = 14.8 * wScale;
    var torsoH = 10.6;
    var torsoTop = -22.2 + bobY;
    var shortsTop = torsoTop + torsoH - 1.2;
    var shortsW = 14.4 * wScale;
    var shortsH = 5.4;

    // 1. 黑色短裤（严格按照 9人.jpeg 与任务规格：黑短裤 + 白/天蓝侧边条）
    ctx.save();
    drawRoundedRectPath(ctx, -shortsW * 0.5, shortsTop, shortsW, shortsH, 2.2);
    ctx.fillStyle = PALETTE.shorts;
    ctx.fill();

    // 右侧/下缘 cel 阴影
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.shortsShadow;
    ctx.fillRect(shortsW * 0.14, shortsTop, shortsW * 0.4, shortsH);
    // 两侧白蓝细条纹
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(-shortsW * 0.48, shortsTop + 0.5, 1.2, shortsH - 1.0);
    ctx.fillRect(shortsW * 0.48 - 1.2, shortsTop + 0.5, 1.2, shortsH - 1.0);
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(-shortsW * 0.48 + 1.2, shortsTop + 0.8, 0.8, shortsH - 1.6);
    ctx.restore();

    drawRoundedRectPath(ctx, -shortsW * 0.5, shortsTop, shortsW, shortsH, 2.2);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 2. 阿根廷天蓝白竖条球衣
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.44, torsoTop);
    ctx.lineTo(torsoW * 0.44, torsoTop);
    ctx.quadraticCurveTo(torsoW * 0.54, torsoTop + 2.0, torsoW * 0.50, torsoTop + torsoH);
    ctx.lineTo(-torsoW * 0.50, torsoTop + torsoH);
    ctx.quadraticCurveTo(-torsoW * 0.54, torsoTop + 2.0, -torsoW * 0.44, torsoTop);
    ctx.closePath();

    ctx.fillStyle = PALETTE.white;
    ctx.fill();

    // 裁切区域内画天蓝竖条 + cel 阴影
    ctx.save();
    ctx.clip();
    var stripeW = torsoW / 5;
    ctx.fillStyle = PALETTE.skyBlue;
    // 5 条等宽分布：中、左、右为天蓝，其间为白
    ctx.fillRect(-stripeW * 0.5, torsoTop, stripeW, torsoH);
    ctx.fillRect(-stripeW * 2.5, torsoTop, stripeW, torsoH);
    ctx.fillRect(stripeW * 1.5, torsoTop, stripeW, torsoH);

    // 侧面 cel 暖暗部层次
    ctx.fillStyle = 'rgba(18, 50, 90, 0.14)';
    ctx.fillRect(torsoW * 0.18, torsoTop, torsoW * 0.36, torsoH);
    ctx.fillRect(-torsoW * 0.52, torsoTop + torsoH - 2.0, torsoW * 1.04, 2.0);
    ctx.restore();

    // 球衣深色手绘描边
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 深蓝 V 领
    ctx.strokeStyle = PALETTE.navy;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.2, torsoTop + 0.3);
    ctx.lineTo(0, torsoTop + 2.6);
    ctx.lineTo(3.2, torsoTop + 0.3);
    ctx.stroke();

    // 胸口队徽 / 背号 #10（保持文字永不镜像翻转）
    ctx.save();
    if (flipX < 0) ctx.scale(-1, 1);
    if (viewMode === 'back') {
      ctx.font = '900 7.2px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = PALETTE.white;
      ctx.strokeText('10', 0, torsoTop + torsoH * 0.56);
      ctx.fillStyle = PALETTE.navy;
      ctx.fillText('10', 0, torsoTop + torsoH * 0.56);
    } else if (viewMode === 'front') {
      // 金色小队徽
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = PALETTE.navy;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(2.8, torsoTop + 3.8, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 胸前精致小 10 号
      ctx.font = '900 4.6px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.navy;
      ctx.fillText('10', 0, torsoTop + 6.9);
    } else {
      // 侧身 3/4 视角：微偏胸口队徽与侧号
      var sideSign = flipX >= 0 ? 1 : -1;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(sideSign * 2.2, torsoTop + 3.9, 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 4.2px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.navy;
      ctx.fillText('10', sideSign * 0.5, torsoTop + 7.2);
    }
    ctx.restore();

    ctx.restore();
  }

  function drawMessiHead(ctx, viewMode, bobY, isCelebrating, isSkillOrKick) {
    // 2.2 头身比例：总高 43.8，头心在 -32.4，头顶发丝精确落在 y = -43.8
    var headY = -32.4 + bobY;
    var rx = 9.7;
    var ry = 9.4;

    ctx.save();
    ctx.translate(0, headY);

    // 脖子
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.rect(-2.4, ry - 1.4, 4.8, 3.2);
    ctx.fill();
    ctx.stroke();

    // 耳朵（正面双耳，侧面后耳，背面双耳）
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    if (viewMode === 'side') {
      ctx.beginPath();
      ctx.ellipse(-rx + 0.8, 0.8, 2.0, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(-rx + 0.5, 0.8, 1.9, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rx - 0.5, 0.8, 1.9, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 头部脸型底色
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();

    // 脸颊 cel 暖色阴影
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.beginPath();
    ctx.ellipse(viewMode === 'side' ? -4.2 : 3.2, 2.5, rx * 0.85, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(viewMode === 'side' ? 1.2 : -1.0, -0.8, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (viewMode === 'back') {
      // 背面：完整棕褐色短发覆盖后脑勺
      ctx.beginPath();
      ctx.arc(0, -1.0, rx + 0.6, Math.PI * 0.92, Math.PI * 2.08);
      ctx.quadraticCurveTo(rx + 0.4, 5.2, 5.4, 6.2);
      ctx.quadraticCurveTo(0, 7.6, -5.4, 6.2);
      ctx.quadraticCurveTo(-rx - 0.4, 5.2, -(rx + 0.6), -1.0);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 后脑发丝高光弧
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -1.6, rx * 0.65, -Math.PI * 0.78, -Math.PI * 0.28);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // ======================================================================
    // 正面 / 侧 3/4 面：浓密络腮胡 + 精致五官 + 棕短发
    // ======================================================================
    var faceShiftX = viewMode === 'side' ? 2.1 : 0;

    // 浓密络腮胡（梅西最具辨识度视觉锚点：包覆下巴与两颊，饱满厚实）
    ctx.save();
    ctx.beginPath();
    if (viewMode === 'side') {
      ctx.moveTo(-4.8, 1.4);
      ctx.quadraticCurveTo(-4.5, 7.6, 1.6, ry + 1.2);
      ctx.quadraticCurveTo(7.4, ry + 0.6, rx - 0.3, 2.0);
      ctx.quadraticCurveTo(rx - 1.6, 0.2, 6.4, 3.0);
      ctx.quadraticCurveTo(2.4, 4.6, -1.8, 3.2);
      ctx.quadraticCurveTo(-3.4, 2.2, -4.8, 1.4);
    } else {
      ctx.moveTo(-rx + 0.4, 0.9);
      ctx.quadraticCurveTo(-rx + 0.2, 7.4, -4.2, ry + 0.7);
      ctx.quadraticCurveTo(0, ry + 1.6, 4.2, ry + 0.7);
      ctx.quadraticCurveTo(rx - 0.2, 7.4, rx - 0.4, 0.9);
      ctx.quadraticCurveTo(rx - 2.2, 1.2, 5.8, 3.6);
      ctx.quadraticCurveTo(0, 5.2, -5.8, 3.6);
      ctx.quadraticCurveTo(-rx + 2.2, 1.2, -rx + 0.4, 0.9);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.beard;
    ctx.fill();

    // 络腮胡深色下缘层次
    ctx.strokeStyle = PALETTE.beardDark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(faceShiftX * 0.5, 2.2, rx * 0.78, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    ctx.stroke();

    // 上唇胡须（小八字连接络腮胡）
    ctx.fillStyle = PALETTE.beard;
    ctx.beginPath();
    ctx.ellipse(faceShiftX, 4.0, viewMode === 'side' ? 3.2 : 3.8, 1.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 头部外轮廓描边
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 眉毛与手绘 Q 版大眼（含白色高光点）
    var leftEyeX = viewMode === 'side' ? -0.4 : -3.3;
    var rightEyeX = viewMode === 'side' ? 4.8 : 3.3;
    var eyeY = -0.3;

    // 眉毛
    ctx.strokeStyle = PALETTE.hair;
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    var browTilt = isSkillOrKick ? 0.8 : (isCelebrating ? -0.6 : 0.2);
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 1.9, eyeY - 2.8 - browTilt * 0.5);
    ctx.lineTo(leftEyeX + 1.8, eyeY - 2.5 + browTilt);
    ctx.moveTo(rightEyeX - 1.8, eyeY - 2.5 + browTilt);
    ctx.lineTo(rightEyeX + 1.9, eyeY - 2.8 - browTilt * 0.5);
    ctx.stroke();

    // 眼睛
    var eyePositions = [leftEyeX, rightEyeX];
    for (var ei = 0; ei < eyePositions.length; ei++) {
      var ex = eyePositions[ei];
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 1.55, 1.95, 0, 0, Math.PI * 2);
      ctx.fill();

      // 眼神高光
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 0.45, eyeY - 0.65, 0.62, 0, Math.PI * 2);
      ctx.fill();
    }

    // 腮红与小鼻尖
    ctx.fillStyle = 'rgba(233, 155, 132, 0.36)';
    ctx.beginPath();
    ctx.ellipse(leftEyeX - 1.4, 2.0, 1.6, 0.9, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX + 1.4, 2.0, 1.6, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.skinShadow;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(faceShiftX, 0.6);
    ctx.lineTo(faceShiftX + (viewMode === 'side' ? 1.1 : 0.3), 2.1);
    ctx.stroke();

    // 沉稳微笑 / 庆祝喜悦笑容
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = isCelebrating ? 1.7 : 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isCelebrating) {
      ctx.arc(faceShiftX, 4.9, 2.4, 0.15, Math.PI - 0.15);
    } else {
      ctx.moveTo(faceShiftX - 1.8, 5.1);
      ctx.quadraticCurveTo(faceShiftX, 6.2, faceShiftX + 2.0, 5.0);
    }
    ctx.stroke();

    // 棕褐色纹理短发（头顶精确落在 headY - 11.4 ≈ -43.8）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-rx - 0.4, -0.4);
    ctx.quadraticCurveTo(-rx - 1.0, -7.8, -4.8, -10.5);
    ctx.quadraticCurveTo(0.2, -11.9, 5.6, -10.4);
    ctx.quadraticCurveTo(rx + 0.9, -7.4, rx + 0.3, -0.5);
    // 前额刘海齿状纹理
    ctx.quadraticCurveTo(rx - 1.5, -4.4, 4.8, -4.8);
    ctx.lineTo(3.2, -3.4);
    ctx.lineTo(1.2, -5.0);
    ctx.lineTo(-1.0, -3.5);
    ctx.lineTo(-3.2, -5.2);
    ctx.quadraticCurveTo(-rx + 1.8, -4.2, -rx - 0.4, -0.4);
    ctx.closePath();

    ctx.fillStyle = PALETTE.hair;
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 头发暖棕高光笔触
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.8, -8.2);
    ctx.quadraticCurveTo(-0.4, -9.8, 4.2, -8.0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawMessiSkillAura(ctx, player, t) {
    if (!player || !player._skillActiveTimer || player._skillActiveTimer <= 0) return;
    var ratio = clamp(player._skillActiveTimer / 0.38, 0, 1);

    ctx.save();
    // 贴地天蓝+金色魔法弧线残影（纯矢量描边）
    ctx.globalAlpha = ratio * 0.85;
    ctx.strokeStyle = PALETTE.skyBlue;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -4, 15 + (1 - ratio) * 7, -Math.PI * 0.15 + t * 8, Math.PI * 0.72 + t * 8);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.goldHighlight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -6, 11 + (1 - ratio) * 5, Math.PI * 0.85 + t * 8, Math.PI * 1.65 + t * 8);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 统一绘制契约：customDraw(ctx, player, anim, helpers)
   * - ctx 原点 (0, 0) 在脚底地面，头顶在 y = -visualHeight (-43.8)
   * - 先调用 helpers.drawShadow 与 helpers.drawTeamRing
   * - 同时兼容旧签名 (ctx, player, time, isControlled)
   */
  function drawMessi(ctx, player, anim, helpers) {
    if (!ctx || !player) return;

    var isLegacyCall = !helpers || typeof helpers !== 'object';
    var animObj = anim && typeof anim === 'object' ? anim : null;
    var t = animObj
      ? (typeof animObj.time === 'number' ? animObj.time : (player.animTime || 0))
      : (typeof anim === 'number' ? anim : (player.animTime || 0));

    ctx.save();
    if (isLegacyCall) {
      ctx.translate(player.x || 0, player.y || 0);
      drawFallbackGround(ctx, player, Boolean(helpers));
    } else {
      if (typeof helpers.drawShadow === 'function') {
        helpers.drawShadow(ctx, player, animObj);
      } else {
        drawFallbackGround(ctx, player, false);
      }
      if (typeof helpers.drawTeamRing === 'function') {
        helpers.drawTeamRing(ctx, player, animObj);
      }
    }

    var state = (animObj && animObj.state) || player.animState || 'idle';
    var isCelebrating = state === 'celebrate' || state === 'celebration' || Boolean(animObj && animObj.isCelebrating);
    var isTackle = state === 'tackle' || (player._tackleTimer && player._tackleTimer > 0);
    var isKick = state === 'kick' || (player._kickTimer && player._kickTimer > 0);
    var speed = Math.hypot(player.vx || 0, player.vy || 0);
    var isRunning = state === 'run' || speed > 18;

    var facing = typeof player.facing === 'number' ? player.facing : 0;
    var fx = Math.cos(facing);
    var fy = Math.sin(facing);

    var viewMode = 'side';
    if (fy < -0.52) {
      viewMode = 'back';
    } else if (fy > 0.48) {
      viewMode = 'front';
    }
    var flipX = viewMode === 'side' ? (fx >= 0 ? 1 : -1) : 1;

    // 奔跑与动作节奏
    var runPhase = animObj && typeof animObj.phase === 'number' ? animObj.phase : t * 13.5;
    var stride = isRunning ? Math.sin(runPhase) * 4.8 : 0;
    var liftL = isRunning ? Math.max(0, Math.cos(runPhase)) * 2.8 : 0;
    var liftR = isRunning ? Math.max(0, -Math.cos(runPhase)) * 2.8 : 0;
    var bobY = isRunning
      ? -Math.abs(Math.sin(runPhase)) * 1.6
      : Math.sin(t * 3.4) * 0.45;

    // 技能低重心滑步微倾 / 铲球倾斜
    var bodyTilt = 0;
    if (isTackle) {
      bodyTilt = -0.34;
      bobY += 3.2;
    } else if (player._skillState === 'messi_glide' && player._skillActiveTimer > 0) {
      bodyTilt = 0.16;
      bobY += 1.5;
    } else if (isKick) {
      bodyTilt = 0.12;
    } else if (isRunning) {
      bodyTilt = 0.08;
    }

    // 技能弧线特效环
    drawMessiSkillAura(ctx, player, t);

    ctx.save();
    if (flipX < 0) ctx.scale(-1, 1);
    if (bodyTilt !== 0) ctx.rotate(bodyTilt);

    var wScale = METRICS.widthScale;
    var hipY = -7.6 + bobY;
    var shoulderY = -20.2 + bobY;

    // 1. 后侧腿与后侧手臂
    var backLegStride = isKick ? -3.4 : (isTackle ? -4.2 : -stride);
    var backLegLift = isKick ? 0.6 : liftR;
    drawLegAndGoldBoot(
      ctx,
      viewMode === 'side' ? -1.4 : -3.1 * wScale,
      hipY,
      backLegStride,
      backLegLift,
      false,
      viewMode === 'side' ? 1 : -0.4
    );

    if (isCelebrating) {
      // 梅西招牌庆祝：双手指天（Grounded z = 0）
      drawArm(ctx, -6.4 * wScale, shoulderY, -9.2 * wScale, shoulderY - 12.2, false);
    } else {
      var backHandX = viewMode === 'side' ? -5.8 - stride * 0.7 : -8.4 * wScale;
      var backHandY = shoulderY + 7.4 - Math.abs(stride) * 0.35;
      drawArm(ctx, -6.2 * wScale, shoulderY, backHandX, backHandY, false);
    }

    // 2. 前侧腿（踢球时左脚优雅兜射摆腿）
    var frontLegStride = isKick ? 6.4 : (isTackle ? 7.8 : stride);
    var frontLegLift = isKick ? 2.6 : (isTackle ? 1.4 : liftL);
    drawLegAndGoldBoot(
      ctx,
      viewMode === 'side' ? 1.6 : 3.1 * wScale,
      hipY,
      frontLegStride,
      frontLegLift,
      true,
      viewMode === 'side' ? 1 : 0.4
    );

    // 3. 阿根廷天蓝白竖条球衣 + 黑色短裤
    drawJerseyAndShorts(ctx, wScale, viewMode, flipX, bobY);

    // 4. 头部（2.2 头身大头 + 棕短发 + 浓密络腮胡）
    drawMessiHead(ctx, viewMode, bobY, isCelebrating, isKick || (player._skillActiveTimer > 0));

    // 5. 前侧手臂
    if (isCelebrating) {
      drawArm(ctx, 6.4 * wScale, shoulderY, 9.2 * wScale, shoulderY - 12.2, true);
    } else if (isKick) {
      drawArm(ctx, 6.2 * wScale, shoulderY, 9.6 * wScale, shoulderY + 3.2, true);
    } else {
      var frontHandX = viewMode === 'side' ? 5.8 + stride * 0.75 : 8.4 * wScale;
      var frontHandY = shoulderY + 7.2 - Math.abs(stride) * 0.35;
      drawArm(ctx, 6.2 * wScale, shoulderY, frontHandX, frontHandY, true);
    }

    ctx.restore();
    ctx.restore();
  }

  // ============================================================================
  // 球星规格注册：FAS.Roster.registerStar(spec)
  // ============================================================================

  var messiSkill2 = {
    id: 'messi_magic_curl',
    name: '贴地魔法弧线',
    description: '持球时踢出强内旋贴地弧线射门（射程约820）；无球时发动低重心灵巧滑步。',
    cooldown: SKILL2_COOLDOWN,
    range: SKILL2_RANGE,
    color: PALETTE.skyBlue,
    accentColor: PALETTE.gold,
    trigger: triggerMessiSkill2,
    execute: triggerMessiSkill2,
    onTrigger: triggerMessiSkill2,
    update: updateMessiSkill2,
    onUpdate: updateMessiSkill2
  };

  var spec = {
    id: 'messi',
    name: '梅西',
    enName: 'Lionel Messi',
    nation: '阿根廷',
    role: 'FW',
    number: 10,
    heightCm: METRICS.heightCm,
    visualHeight: METRICS.visualHeight,
    widthScale: METRICS.widthScale,
    radius: METRICS.radius,
    celebration: 'point_to_sky',
    stats: {
      speed: 80,
      shoot: 91,
      pass: 94,
      dribble: 98,
      defense: 65,
      stamina: 65
    },
    visual: {
      heightCm: METRICS.heightCm,
      visualHeight: METRICS.visualHeight,
      widthScale: METRICS.widthScale,
      skinColor: PALETTE.skin,
      hairStyle: 'messi_short_beard',
      hairColor: PALETTE.hair,
      jerseyPrimary: PALETTE.skyBlue,
      jerseySecondary: PALETTE.white,
      shortsColor: PALETTE.shorts,
      socksColor: PALETTE.white,
      socksTrim: PALETTE.skyBlue,
      bootsColor: PALETTE.gold,
      bootsAccent: PALETTE.goldHighlight,
      numberColor: PALETTE.navy,
      number: 10,
      accessories: ['full_beard', 'gold_boots'],
      customDraw: drawMessi
    },
    skills: {
      skill1: null,
      skill2: messiSkill2,
      ult: null
    }
  };

  if (typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
