(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // ============================================================================
  // 球星档案：克里斯蒂亚诺·罗纳尔多 (Cristiano Ronaldo) — 葡萄牙 #7
  // 严格遵循 STYLE_BIBLE.md v3、a02_ronaldo.md 与 9人.jpeg 1:1 手绘 Q 版 2.2 头身比例
  // ============================================================================

  var PALETTE = {
    outline: '#1C1821',
    red: '#C81E2B',
    redShadow: '#92121D',
    redHighlight: '#E63B48',
    green: '#135E3D',
    greenShadow: '#0B3D27',
    gold: '#F2C14E',
    goldHighlight: '#FFE699',
    white: '#F8FAFC',
    armband: '#14161D',
    boots: '#1C1821',
    skin: '#D89B72',
    skinShadow: '#B67850',
    hair: '#1C1B20',
    hairHighlight: '#474552',
    hairSheen: '#C9A45C',
    eyeDark: '#16151C'
  };

  var METRICS = {
    heightCm: 187,
    visualHeight: 50.5,
    widthScale: 1.06,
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
    ball.pickupCooldown = typeof cooldownSec === 'number' ? cooldownSec : 0.26;
  }

  // ============================================================================
  // 键 2 专属技：电梯落叶重炮（冷却 8.5s）
  // - 持球：高初速远射，飞过中段急坠下沉并带轻微电梯飘忽，射程约 950
  // - 无球：大步前插爆发突进（全程 z = 0）
  // ============================================================================

  var SKILL2_COOLDOWN = 8.5;
  var SKILL2_RANGE = 950;

  function triggerRonaldoSkill2(world, player, cmd) {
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
      // 持球模式：电梯落叶重炮（高初速远射，中段后急坠下沉，射程约 950）
      var dirX = Math.cos(aimAngle);
      var dirY = Math.sin(aimAngle);

      // 物理校准：高初速 1220 + 初始仰角 vz = 255，飞过中段（0.21s后）叠加急坠加速度，综合射程约 950
      var shotSpeed = 1220;
      var shotVz = 255;
      var knuckleSpin = (player.team === 'blue' ? 0.18 : -0.18);

      ball.x = player.x + dirX * 20;
      ball.y = player.y + dirY * 20;
      ball.z = 2;

      kickBallSafe(
        ball,
        dirX * shotSpeed,
        dirY * shotSpeed,
        shotVz,
        knuckleSpin,
        player.id,
        0.28
      );
      ball.lastTouchTeam = player.team;
      ball.skillEffect = {
        type: 'ronaldo_knuckle',
        primaryColor: PALETTE.red,
        accentColor: PALETTE.gold,
        elapsed: 0,
        dipStart: 0.21,
        dipAccel: 1480,
        duration: 1.65,
        dirX: dirX,
        dirY: dirY,
        playerId: player.id
      };

      incTeamStat(world, player.team, 'shots');
      emitWorldEvent(world, {
        type: 'shot',
        x: ball.x,
        y: ball.y,
        z: 2,
        power: 1.0,
        team: player.team,
        playerId: player.id,
        skillId: 'ronaldo_knuckle_cannon'
      });

      player._kickTimer = 0.36;
      player._skillActiveTimer = 0.40;
      player._skillState = 'ronaldo_cannon';
      player.animState = 'kick';
      player.animTime = 0;
    } else {
      // 无球模式：大步前插爆发突进（全程贴地 z = 0）
      var surgeCos = Math.cos(aimAngle);
      var surgeSin = Math.sin(aimAngle);
      var surgeSpeed = 585;

      player.vx = surgeCos * surgeSpeed;
      player.vy = surgeSin * surgeSpeed;
      player.z = 0;
      player._skillActiveTimer = 0.44;
      player._skillState = 'ronaldo_surge';
      player._skillDirX = surgeCos;
      player._skillDirY = surgeSin;

      emitWorldEvent(world, {
        type: 'pass',
        x: player.x,
        y: player.y,
        z: 0,
        power: 0.85,
        team: player.team,
        playerId: player.id,
        skillId: 'ronaldo_stride_surge'
      });
    }

    player._skill2Cooldown = SKILL2_COOLDOWN;
    player.skillCooldown = SKILL2_COOLDOWN;
    player.skillCooldownMax = SKILL2_COOLDOWN;
    return true;
  }

  function updateRonaldoSkill2(world, player, dt) {
    if (!player || !dt) return;

    if (typeof player._skill2Cooldown === 'number' && player._skill2Cooldown > 0) {
      player._skill2Cooldown = Math.max(0, player._skill2Cooldown - dt);
      player.skillCooldown = player._skill2Cooldown;
    }

    if (typeof player._skillActiveTimer === 'number' && player._skillActiveTimer > 0) {
      player._skillActiveTimer = Math.max(0, player._skillActiveTimer - dt);
      if (player._skillState === 'ronaldo_surge' && player._skillActiveTimer > 0) {
        var dirX = player._skillDirX || Math.cos(player.facing || 0);
        var dirY = player._skillDirY || Math.sin(player.facing || 0);
        var burst = 465 * (player._skillActiveTimer / 0.44);
        player.vx = player.vx * 0.70 + dirX * burst * 0.30;
        player.vy = player.vy * 0.70 + dirY * burst * 0.30;
        player.z = 0;
      }
      if (player._skillActiveTimer <= 0) {
        player._skillState = null;
      }
    }

    // 电梯球中段急坠下沉 + 轻微飘忽物理钩子
    var ball = world && world.ball;
    if (ball && ball.skillEffect && ball.skillEffect.type === 'ronaldo_knuckle') {
      var fx = ball.skillEffect;
      fx.elapsed += dt;
      if (ball.ownerId || fx.elapsed >= fx.duration) {
        ball.skillEffect = null;
      } else if (fx.elapsed >= fx.dipStart && (ball.z || 0) > 1.5) {
        // 飞过中段后急坠下沉
        ball.vz = (ball.vz || 0) - fx.dipAccel * dt;
        // 细微左右电梯飘忽
        var perpX = -(fx.dirY || 0);
        var perpY = fx.dirX || 1;
        var flutter = Math.sin(fx.elapsed * 24) * 155 * dt;
        ball.vx += perpX * flutter;
        ball.vy += perpY * flutter;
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

    // 接地椭圆阴影（纯半透明填充）
    ctx.save();
    ctx.fillStyle = 'rgba(10, 24, 14, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 1.3, 15.0, 5.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 蓝/红队伍脚环
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isControlled ? 2.5 : 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0.9, 16.4, 6.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (isControlled) {
      ctx.strokeStyle = ringInner;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0.9, 18.8, 7.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLegAndRedSock(ctx, hipX, hipY, strideX, liftY, isFrontFoot, facingDir) {
    ctx.save();
    var kneeX = hipX + strideX * 0.46;
    var kneeY = hipY + 3.6 - liftY * 0.45;
    var ankleX = hipX + strideX;
    var ankleY = Math.min(-2.1, -2.3 - liftY);

    // 强健古铜色小腿段
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 5.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY - 1.2);
    ctx.stroke();

    ctx.strokeStyle = isFrontFoot ? PALETTE.skin : PALETTE.skinShadow;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, ankleX, ankleY - 1.2);
    ctx.stroke();

    // 葡萄牙红袜 + 绿金袜口边
    var sockTopX = hipX + strideX * 0.54;
    var sockTopY = hipY + (ankleY - hipY) * 0.40;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(sockTopX, sockTopY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    ctx.strokeStyle = isFrontFoot ? PALETTE.red : PALETTE.redShadow;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(sockTopX, sockTopY);
    ctx.lineTo(ankleX, ankleY);
    ctx.stroke();

    // 袜口墨绿与金色饰条
    ctx.strokeStyle = PALETTE.green;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sockTopX - 1.5, sockTopY + 0.5);
    ctx.lineTo(sockTopX + 1.5, sockTopY + 0.5);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(sockTopX - 1.4, sockTopY + 1.5);
    ctx.lineTo(sockTopX + 1.4, sockTopY + 1.5);
    ctx.stroke();

    // 战靴（黑红底 + 金色速度纹）
    var bootDir = facingDir || 1;
    var bootX = ankleX + bootDir * 1.2;
    var bootY = ankleY + 1.4;
    ctx.save();
    ctx.translate(bootX, bootY);
    ctx.fillStyle = PALETTE.boots;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(bootDir * 0.9, 0, 4.0, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 金红鞋身亮纹
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1.3 * bootDir, -0.5);
    ctx.lineTo(2.7 * bootDir, -0.2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawArm(ctx, shoulderX, shoulderY, handX, handY, isFront, hasCaptainArmband, flipX) {
    ctx.save();
    var sleeveEndX = shoulderX + (handX - shoulderX) * 0.42;
    var sleeveEndY = shoulderY + (handY - shoulderY) * 0.42;

    // 手臂皮肤段
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(sleeveEndX, sleeveEndY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = isFront ? PALETTE.skin : PALETTE.skinShadow;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(sleeveEndX, sleeveEndY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // 葡萄牙红短袖
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 5.9;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(sleeveEndX, sleeveEndY);
    ctx.stroke();

    ctx.strokeStyle = isFront ? PALETTE.red : PALETTE.redShadow;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(sleeveEndX, sleeveEndY);
    ctx.stroke();

    // 墨绿袖口饰边
    ctx.fillStyle = PALETTE.green;
    ctx.beginPath();
    ctx.arc(sleeveEndX, sleeveEndY, 1.65, 0, Math.PI * 2);
    ctx.fill();

    // 左臂黑色队长袖标 C（C罗标志性细节，永不镜像）
    if (hasCaptainArmband) {
      var bandX = shoulderX + (handX - shoulderX) * 0.50;
      var bandY = shoulderY + (handY - shoulderY) * 0.50;
      ctx.save();
      ctx.translate(bandX, bandY);
      ctx.fillStyle = PALETTE.armband;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 0.85;
      drawRoundedRectPath(ctx, -2.5, -2.1, 5.0, 4.2, 1.1);
      ctx.fill();
      ctx.stroke();

      if (flipX < 0) ctx.scale(-1, 1);
      ctx.font = '900 3.6px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText('C', 0, 0.25);
      ctx.restore();
    }

    // 握拳/自然手掌
    ctx.fillStyle = isFront ? PALETTE.skin : PALETTE.skinShadow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(handX, handY, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawPortugalKit(ctx, wScale, viewMode, flipX, bobY) {
    var torsoW = 16.6 * wScale;
    var torsoH = 12.6;
    var torsoTop = -26.4 + bobY;
    var shortsTop = torsoTop + torsoH - 1.2;
    var shortsW = 15.8 * wScale;
    var shortsH = 6.2;

    // 1. 葡萄牙深绿色短裤 + 红金侧边
    ctx.save();
    drawRoundedRectPath(ctx, -shortsW * 0.5, shortsTop, shortsW, shortsH, 2.4);
    ctx.fillStyle = PALETTE.green;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.greenShadow;
    ctx.fillRect(shortsW * 0.14, shortsTop, shortsW * 0.4, shortsH);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(-shortsW * 0.48, shortsTop + 0.6, 1.3, shortsH - 1.2);
    ctx.fillRect(shortsW * 0.48 - 1.3, shortsTop + 0.6, 1.3, shortsH - 1.2);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-shortsW * 0.48 + 1.3, shortsTop + 0.9, 0.75, shortsH - 1.8);
    ctx.restore();

    drawRoundedRectPath(ctx, -shortsW * 0.5, shortsTop, shortsW, shortsH, 2.4);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.stroke();
    ctx.restore();

    // 2. 葡萄牙深红球衣（宽肩倒梯形运动轮廓）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.48, torsoTop);
    ctx.lineTo(torsoW * 0.48, torsoTop);
    ctx.quadraticCurveTo(torsoW * 0.55, torsoTop + 2.5, torsoW * 0.46, torsoTop + torsoH);
    ctx.lineTo(-torsoW * 0.46, torsoTop + torsoH);
    ctx.quadraticCurveTo(-torsoW * 0.55, torsoTop + 2.5, -torsoW * 0.48, torsoTop);
    ctx.closePath();

    ctx.fillStyle = PALETTE.red;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // 高光肩胸区
    ctx.fillStyle = PALETTE.redHighlight;
    ctx.fillRect(-torsoW * 0.46, torsoTop, torsoW * 0.36, torsoH * 0.7);
    // 右下 cel 暗面与绿金下摆斜切饰块
    ctx.fillStyle = PALETTE.redShadow;
    ctx.fillRect(torsoW * 0.16, torsoTop, torsoW * 0.38, torsoH);
    ctx.fillStyle = PALETTE.green;
    ctx.fillRect(-torsoW * 0.52, torsoTop + torsoH - 2.3, torsoW * 1.04, 2.3);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-torsoW * 0.52, torsoTop + torsoH - 2.7, torsoW * 1.04, 0.65);
    ctx.restore();

    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 绿金圆领 / V领边
    ctx.strokeStyle = PALETTE.green;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3.6, torsoTop + 0.3);
    ctx.quadraticCurveTo(0, torsoTop + 3.0, 3.6, torsoTop + 0.3);
    ctx.stroke();

    // 号码 #7 与葡萄牙队徽（永不镜像）
    ctx.save();
    if (flipX < 0) ctx.scale(-1, 1);
    if (viewMode === 'back') {
      ctx.font = '900 8.2px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = PALETTE.outline;
      ctx.strokeText('7', 0, torsoTop + torsoH * 0.52);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('7', 0, torsoTop + torsoH * 0.52);
    } else if (viewMode === 'front') {
      // 左侧胸口葡萄牙盾形队徽
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = PALETTE.green;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(3.4, torsoTop + 4.0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 胸前金色 #7
      ctx.font = '900 5.4px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.goldHighlight;
      ctx.fillText('7', -0.4, torsoTop + 7.2);
    } else {
      var sideSign = flipX >= 0 ? 1 : -1;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(sideSign * 2.6, torsoTop + 4.1, 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 4.8px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.goldHighlight;
      ctx.fillText('7', sideSign * 0.4, torsoTop + 7.4);
    }
    ctx.restore();

    ctx.restore();
  }

  function drawRonaldoHead(ctx, viewMode, bobY, isCelebrating, isSkillOrKick) {
    // 2.2 头身比例：总高 50.5，头心在 -36.8，立体黑背头顶峰精确落在 y = -50.5
    var headY = -36.8 + bobY;
    var rx = 10.1;
    var ry = 9.9;

    ctx.save();
    ctx.translate(0, headY);

    // 强健脖颈
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(-2.7, ry - 1.4, 5.4, 3.6);
    ctx.fill();
    ctx.stroke();

    // 耳朵
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    if (viewMode === 'side') {
      ctx.beginPath();
      ctx.ellipse(-rx + 0.9, 0.9, 2.0, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(-rx + 0.5, 0.9, 1.9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rx - 0.5, 0.9, 1.9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 立体俊朗脸型（略带锐利下颌线）
    ctx.beginPath();
    ctx.moveTo(-rx, -0.8);
    ctx.bezierCurveTo(-rx, -ry * 1.02, rx, -ry * 1.02, rx, -0.8);
    ctx.bezierCurveTo(rx, 5.6, 5.8, ry + 0.4, 0, ry + 0.7);
    ctx.bezierCurveTo(-5.8, ry + 0.4, -rx, 5.6, -rx, -0.8);
    ctx.closePath();
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();

    // 脸颊古铜 cel 暗面
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.beginPath();
    ctx.ellipse(viewMode === 'side' ? -4.5 : 3.6, 2.6, rx * 0.88, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(viewMode === 'side' ? 1.4 : -1.2, -0.8, rx * 0.85, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (viewMode === 'back') {
      // 背面：利落高挺黑背头 + 两侧渐变修剪
      ctx.beginPath();
      ctx.moveTo(-rx - 0.5, 0.5);
      ctx.quadraticCurveTo(-rx - 1.0, -9.0, -4.6, -12.6);
      ctx.quadraticCurveTo(0, -14.1, 4.8, -12.6);
      ctx.quadraticCurveTo(rx + 1.0, -9.0, rx + 0.5, 0.5);
      ctx.quadraticCurveTo(rx - 1.2, 5.8, 5.0, 6.2);
      ctx.quadraticCurveTo(0, 7.2, -5.0, 6.2);
      ctx.quadraticCurveTo(-rx + 1.2, 5.8, -rx - 0.5, 0.5);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.55;
      ctx.stroke();

      // 后梳发丝亮纹
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4.4, -9.8);
      ctx.quadraticCurveTo(0, -11.4, 4.4, -9.6);
      ctx.moveTo(-3.2, -6.4);
      ctx.quadraticCurveTo(0, -7.6, 3.4, -6.2);
      ctx.stroke();

      ctx.restore();
      return;
    }

    // 头部轮廓描边
    ctx.beginPath();
    ctx.moveTo(-rx, -0.8);
    ctx.bezierCurveTo(-rx, -ry * 1.02, rx, -ry * 1.02, rx, -0.8);
    ctx.bezierCurveTo(rx, 5.6, 5.8, ry + 0.4, 0, ry + 0.7);
    ctx.bezierCurveTo(-5.8, ry + 0.4, -rx, 5.6, -rx, -0.8);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    // ======================================================================
    // 正面 / 侧 3/4 面：英气剑眉 + 锐利大眼 + 招牌霸气笑容 + 立体黑背头
    // ======================================================================
    var faceShiftX = viewMode === 'side' ? 2.2 : 0;
    var leftEyeX = viewMode === 'side' ? -0.3 : -3.5;
    var rightEyeX = viewMode === 'side' ? 5.1 : 3.5;
    var eyeY = -0.2;

    // 浓密英气剑眉（略微上扬，霸气十足）
    ctx.strokeStyle = PALETTE.hair;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    var fierce = isSkillOrKick ? 1.0 : 0.45;
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 2.1, eyeY - 2.9 - fierce * 0.4);
    ctx.lineTo(leftEyeX + 2.0, eyeY - 2.3 + fierce * 0.7);
    ctx.moveTo(rightEyeX - 2.0, eyeY - 2.3 + fierce * 0.7);
    ctx.lineTo(rightEyeX + 2.1, eyeY - 2.9 - fierce * 0.4);
    ctx.stroke();

    // 锐利有神的漫画眼
    var eyeXs = [leftEyeX, rightEyeX];
    for (var i = 0; i < eyeXs.length; i++) {
      var ex = eyeXs[i];
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 1.55, 1.95, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 0.45, eyeY - 0.65, 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // 挺拔鼻梁线条
    ctx.strokeStyle = PALETTE.skinShadow;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(faceShiftX, 0.3);
    ctx.lineTo(faceShiftX + (viewMode === 'side' ? 1.4 : 0.4), 2.3);
    ctx.lineTo(faceShiftX - 0.2, 2.6);
    ctx.stroke();

    // 标志性霸气露齿笑容（亮白牙弓 + 自信嘴角）
    ctx.save();
    var smileW = isCelebrating ? 4.3 : 3.6;
    var smileH = isCelebrating ? 2.4 : 1.75;
    var smileY = 4.6;
    ctx.beginPath();
    ctx.moveTo(faceShiftX - smileW, smileY);
    ctx.quadraticCurveTo(faceShiftX, smileY + 0.5, faceShiftX + smileW, smileY - 0.35);
    ctx.quadraticCurveTo(faceShiftX + smileW * 0.45, smileY + smileH + 0.7, faceShiftX, smileY + smileH + 0.6);
    ctx.quadraticCurveTo(faceShiftX - smileW * 0.55, smileY + smileH + 0.6, faceShiftX - smileW, smileY);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    // 立体高挺黑背头（头顶峰精确落在 headY - 13.7 = -50.5）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-rx - 0.3, -1.2);
    ctx.quadraticCurveTo(-rx - 1.2, -8.5, -5.8, -11.6);
    // 标志性高耸后梳发峰
    ctx.quadraticCurveTo(-1.2, -14.2, 4.6, -13.1);
    ctx.quadraticCurveTo(rx + 1.4, -10.8, rx + 0.6, -2.2);
    // 利落露出光洁额头
    ctx.quadraticCurveTo(rx - 1.4, -5.8, 4.6, -6.3);
    ctx.quadraticCurveTo(0.2, -7.2, -4.4, -6.0);
    ctx.quadraticCurveTo(-rx + 1.4, -5.2, -rx - 0.3, -1.2);
    ctx.closePath();

    ctx.fillStyle = PALETTE.hair;
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 立体背头层次高光纹（灰蓝 + 微金光泽）
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.8, -9.2);
    ctx.quadraticCurveTo(0.4, -11.6, 5.4, -9.4);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.hairSheen;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-2.4, -11.0);
    ctx.quadraticCurveTo(1.2, -12.3, 4.6, -11.0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawRonaldoSkillAura(ctx, player, t) {
    if (!player || !player._skillActiveTimer || player._skillActiveTimer <= 0) return;
    var ratio = clamp(player._skillActiveTimer / 0.44, 0, 1);

    ctx.save();
    // 红金电梯重炮气浪弧（纯矢量描边）
    ctx.globalAlpha = ratio * 0.88;
    ctx.strokeStyle = PALETTE.redHighlight;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -8, 17 + (1 - ratio) * 8, -Math.PI * 0.3 + t * 9, Math.PI * 0.55 + t * 9);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.goldHighlight;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -10, 13 + (1 - ratio) * 6, Math.PI * 0.75 + t * 9, Math.PI * 1.5 + t * 9);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 统一绘制契约：customDraw(ctx, player, anim, helpers)
   * - ctx 原点 (0, 0) 在脚底地面，头顶在 y = -visualHeight (-50.5)
   * - 先调用 helpers.drawShadow 与 helpers.drawTeamRing
   * - 同时兼容旧签名 (ctx, player, time, isControlled)
   */
  function drawRonaldo(ctx, player, anim, helpers) {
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

    // C罗大步流星跑动与蓄力节奏
    var runPhase = animObj && typeof animObj.phase === 'number' ? animObj.phase : t * 12.8;
    var stride = isRunning ? Math.sin(runPhase) * 5.8 : 0;
    var liftL = isRunning ? Math.max(0, Math.cos(runPhase)) * 3.2 : 0;
    var liftR = isRunning ? Math.max(0, -Math.cos(runPhase)) * 3.2 : 0;
    var bobY = isRunning
      ? -Math.abs(Math.sin(runPhase)) * 1.9
      : Math.sin(t * 3.1) * 0.5;

    var bodyTilt = 0;
    if (isTackle) {
      bodyTilt = -0.35;
      bobY += 3.6;
    } else if (player._skillState === 'ronaldo_surge' && player._skillActiveTimer > 0) {
      bodyTilt = 0.18;
      bobY += 1.2;
    } else if (isKick) {
      bodyTilt = 0.14;
    } else if (isRunning) {
      bodyTilt = 0.10;
    }

    drawRonaldoSkillAura(ctx, player, t);

    ctx.save();
    if (flipX < 0) ctx.scale(-1, 1);
    if (bodyTilt !== 0) ctx.rotate(bodyTilt);

    var wScale = METRICS.widthScale;
    var hipY = -8.6 + bobY;
    var shoulderY = -23.8 + bobY;

    // 决定哪一侧是左臂（用于准确佩戴黑色队长袖标 C）
    // - 正面（朝向观众）：角色左臂在画面右侧（+x）
    // - 背面（背对观众）：角色左臂在画面左侧（-x）
    // - 侧面朝右（flipX > 0）：左臂为远侧/后侧手臂，为保证高度可见性同时在侧身可见臂上清晰展示
    // - 侧面朝左（flipX < 0）：经过 scale(-1,1) 后前侧臂正好是角色真实左臂
    var backArmIsCaptain = viewMode === 'back' || (viewMode === 'side' && flipX > 0);
    var frontArmIsCaptain = viewMode === 'front' || (viewMode === 'side' && flipX < 0);

    // 1. 后侧腿与后侧手臂
    var backLegStride = isCelebrating ? -4.2 : (isKick ? -4.2 : (isTackle ? -4.6 : -stride));
    var backLegLift = isCelebrating ? 0 : (isKick ? 0.5 : liftR);
    drawLegAndRedSock(
      ctx,
      viewMode === 'side' ? -1.6 : -3.5 * wScale,
      hipY,
      backLegStride,
      backLegLift,
      false,
      viewMode === 'side' ? 1 : -0.45
    );

    if (isCelebrating) {
      // C罗招牌 Siuuu 庆祝：双脚宽距扎地、双臂斜下展开握拳（Grounded z = 0）
      drawArm(ctx, -7.4 * wScale, shoulderY, -13.2 * wScale, shoulderY + 8.6, false, backArmIsCaptain, flipX);
    } else {
      var backHandX = viewMode === 'side' ? -6.6 - stride * 0.78 : -9.4 * wScale;
      var backHandY = shoulderY + 8.6 - Math.abs(stride) * 0.4;
      drawArm(ctx, -7.2 * wScale, shoulderY, backHandX, backHandY, false, backArmIsCaptain, flipX);
    }

    // 2. 前侧腿（重炮抽射大幅度摆腿）
    var frontLegStride = isCelebrating ? 4.2 : (isKick ? 7.6 : (isTackle ? 8.4 : stride));
    var frontLegLift = isCelebrating ? 0 : (isKick ? 3.2 : (isTackle ? 1.5 : liftL));
    drawLegAndRedSock(
      ctx,
      viewMode === 'side' ? 1.8 : 3.5 * wScale,
      hipY,
      frontLegStride,
      frontLegLift,
      true,
      viewMode === 'side' ? 1 : 0.45
    );

    // 3. 葡萄牙红衣绿裤 #7
    drawPortugalKit(ctx, wScale, viewMode, flipX, bobY);

    // 4. 头部（2.2 头身 + 立体黑背头 + 霸气笑容）
    drawRonaldoHead(ctx, viewMode, bobY, isCelebrating, isKick || (player._skillActiveTimer > 0));

    // 5. 前侧手臂（正面/朝左时佩戴黑色队长袖标 C）
    if (isCelebrating) {
      drawArm(ctx, 7.4 * wScale, shoulderY, 13.2 * wScale, shoulderY + 8.6, true, frontArmIsCaptain, flipX);
    } else if (isKick) {
      drawArm(ctx, 7.2 * wScale, shoulderY, 10.8 * wScale, shoulderY + 2.8, true, frontArmIsCaptain, flipX);
    } else {
      var frontHandX = viewMode === 'side' ? 6.8 + stride * 0.8 : 9.4 * wScale;
      var frontHandY = shoulderY + 8.4 - Math.abs(stride) * 0.4;
      drawArm(ctx, 7.2 * wScale, shoulderY, frontHandX, frontHandY, true, frontArmIsCaptain, flipX);
    }

    ctx.restore();
    ctx.restore();
  }

  // ============================================================================
  // 球星规格注册：FAS.Roster.registerStar(spec)
  // ============================================================================

  var ronaldoSkill2 = {
    id: 'ronaldo_knuckle_cannon',
    name: '电梯落叶重炮',
    description: '持球时轰出高初速远射，飞过中段急坠下沉（射程约950）；无球时大步前插突进。',
    cooldown: SKILL2_COOLDOWN,
    range: SKILL2_RANGE,
    color: PALETTE.red,
    accentColor: PALETTE.gold,
    trigger: triggerRonaldoSkill2,
    execute: triggerRonaldoSkill2,
    onTrigger: triggerRonaldoSkill2,
    update: updateRonaldoSkill2,
    onUpdate: updateRonaldoSkill2
  };

  var spec = {
    id: 'ronaldo',
    name: 'C罗',
    enName: 'Cristiano Ronaldo',
    nation: '葡萄牙',
    role: 'FW',
    number: 7,
    heightCm: METRICS.heightCm,
    visualHeight: METRICS.visualHeight,
    widthScale: METRICS.widthScale,
    radius: METRICS.radius,
    celebration: 'siuuu',
    stats: {
      speed: 88,
      shoot: 98,
      pass: 78,
      dribble: 83,
      defense: 66,
      stamina: 80
    },
    visual: {
      heightCm: METRICS.heightCm,
      visualHeight: METRICS.visualHeight,
      widthScale: METRICS.widthScale,
      skinColor: PALETTE.skin,
      hairStyle: 'ronaldo_slick_back',
      hairColor: PALETTE.hair,
      jerseyPrimary: PALETTE.red,
      jerseySecondary: PALETTE.gold,
      shortsColor: PALETTE.green,
      socksColor: PALETTE.red,
      socksTrim: PALETTE.green,
      bootsColor: PALETTE.boots,
      bootsAccent: PALETTE.gold,
      numberColor: PALETTE.gold,
      number: 7,
      accessories: ['captain_armband_c', 'slick_back_hair'],
      customDraw: drawRonaldo
    },
    skills: {
      skill1: null,
      skill2: ronaldoSkill2,
      ult: null
    }
  };

  if (typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
