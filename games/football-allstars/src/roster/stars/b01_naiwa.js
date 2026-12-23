(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // =========================================================================
  // 奶蛙（Naiwa）配色与核心参数
  // 严格 1:1 还原 5人.jpeg 最右侧（第 5 位）与 b01_naiwa.md：
  // 暖黄 -> 暖橘无缝梨形无颈身 + 前腹奶油米白椭圆肚皮（背面不画）+
  // 对称圆绿虹膜黑瞳大眼 + 淡定细线微笑 + 深棕橄榄三指小手与三趾蛙蹼
  // 全程零模糊阴影 API，纯矢量塞璐璐明暗层次
  // =========================================================================
  var PALETTE = {
    outline: '#4E3310',
    outlineSoft: 'rgba(78, 51, 16, 0.45)',
    bodyTop: '#FFE135',
    bodyMid: '#FFC21C',
    bodyBottom: '#F39614',
    bodyHighlight: 'rgba(255, 248, 186, 0.56)',
    bodyShade: 'rgba(217, 118, 12, 0.34)',
    bellyBase: '#F7E9C8',
    bellyShade: '#EAD4A6',
    bellyRim: 'rgba(196, 146, 78, 0.42)',
    cheekBlush: 'rgba(243, 150, 20, 0.28)',
    sclera: '#FFFFFF',
    irisGreen: '#56B959',
    irisLight: '#7CE07F',
    irisDark: '#3B8F41',
    pupilBlack: '#121712',
    limbMid: '#A57528',
    limbDark: '#6E522C',
    limbTip: '#453118',
    webFill: '#5B4221',
    fxCream: '#FFF7E0',
    fxCreamRing: '#F7E9C8',
    fxGold: '#FFE135',
    fxAmber: '#F39614'
  };

  var HEIGHT_CM = 158;
  var VISUAL_HEIGHT = 41.5;
  var WIDTH_SCALE = 1.12;
  var COLLISION_RADIUS = 16;

  // 键 2 专属技：奶盖弹弹肚皮
  var SKILL_COOLDOWN = 7.5;
  var SKILL_DURATION = 0.45;
  var BOUNCE_RADIUS = 75;
  var DASH_SPEED_START = 395;
  var DASH_SPEED_END = 315;
  var KNOCKBACK_SPEED = 335;
  var KNOCKBACK_STUN = 0.42;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function ensureNaiwaFx(player) {
    if (!player._naiwaFx) {
      player._naiwaFx = {
        dashDirX: 1,
        dashDirY: 0,
        ringTimer: 0,
        ringDuration: 0.52,
        reboundTimer: 0,
        reboundDuration: 0.22,
        hitIds: Object.create(null),
        lastRenderTime: 0
      };
    }
    return player._naiwaFx;
  }

  function pushSkillEvent(world, api, evt) {
    if (api && typeof api.pushEvent === 'function') {
      api.pushEvent(evt);
      return;
    }
    if (FAS.Engine && typeof FAS.Engine.pushEvent === 'function') {
      FAS.Engine.pushEvent(evt);
      return;
    }
    if (world && Array.isArray(world.frameEvents)) {
      world.frameEvents.push(evt);
    }
  }

  function clampToPitch(world, player) {
    var pitch = (world && world.pitch) || (FAS.Config && FAS.Config.PITCH) || { width: 2600, height: 1600 };
    var margin = (player && player.radius) || COLLISION_RADIUS;
    player.x = clamp(player.x, margin, pitch.width - margin);
    player.y = clamp(player.y, margin, pitch.height - margin);
  }

  /**
   * 弹开周围 75 内的逼抢对手，并保护持球 / 弹走近身活球
   */
  function applyBellyBouncePulse(world, player, fx, api, isInitialBurst) {
    if (!world) return;
    var players = world.players;
    var ball = world.ball;
    var bouncedAny = false;

    if (Array.isArray(players)) {
      for (var i = 0; i < players.length; i++) {
        var opp = players[i];
        if (!opp || opp.id === player.id || opp.team === player.team) continue;

        var dx = opp.x - player.x;
        var dy = opp.y - player.y;
        var dist = Math.hypot(dx, dy);
        if (dist > BOUNCE_RADIUS) continue;

        var nx = dist > 0.001 ? dx / dist : fx.dashDirX;
        var ny = dist > 0.001 ? dy / dist : fx.dashDirY;

        if (!fx.hitIds[opp.id]) {
          fx.hitIds[opp.id] = true;
          bouncedAny = true;

          // 弹性击退 + 短暂硬直
          var pushFactor = 0.82 + 0.35 * (1 - dist / BOUNCE_RADIUS);
          opp.vx = nx * KNOCKBACK_SPEED * pushFactor;
          opp.vy = ny * KNOCKBACK_SPEED * pushFactor;
          opp.x += nx * Math.max(6, (BOUNCE_RADIUS - dist) * 0.22);
          opp.y += ny * Math.max(6, (BOUNCE_RADIUS - dist) * 0.22);
          opp.z = 0;
          clampToPitch(world, opp);

          if (typeof opp._stunTimer === 'number') {
            opp._stunTimer = Math.max(opp._stunTimer, KNOCKBACK_STUN);
          } else {
            opp._stunTimer = KNOCKBACK_STUN;
          }

          // 若被弹开的对手正在持球，将其震脱手并沿冲刺方向轻弹（保护门将、霸体与持球保护）
          if (ball && ball.ownerId === opp.id) {
            if (opp.role !== 'GK' && (opp._superArmorTimer || 0) <= 0 && (opp._stealProtectTimer || 0) <= 0) {
              ball.ownerId = null;
              var kickVx = fx.dashDirX * 360 + nx * 90;
              var kickVy = fx.dashDirY * 360 + ny * 90;
              if (api && typeof api.kickBall === 'function') {
                api.kickBall(ball, kickVx, kickVy, 42, 0);
              } else {
                ball.vx = kickVx;
                ball.vy = kickVy;
                ball.vz = 42;
                ball.spin = 0;
              }
            }
          }

          pushSkillEvent(world, api, {
            type: 'tackle',
            x: (player.x + opp.x) * 0.5,
            y: (player.y + opp.y) * 0.5,
            z: 0,
            power: 0.85,
            team: player.team,
            playerId: player.id
          });
        } else if (dist < 48) {
          // 冲刺期间持续隔离贴身对手，避免穿模卡位
          opp.vx += nx * 90;
          opp.vy += ny * 90;
          opp.z = 0;
        }
      }
    }

    // 活球在 75 范围内且位于前方时，用弹弹肚皮顺势向前推弹
    if (ball && !ball.ownerId && (ball.z || 0) <= 36) {
      var bx = ball.x - player.x;
      var by = ball.y - player.y;
      var bDist = Math.hypot(bx, by);
      if (bDist <= BOUNCE_RADIUS && (isInitialBurst || bDist <= 42)) {
        var forwardDot = bDist > 0.001 ? (bx * fx.dashDirX + by * fx.dashDirY) / bDist : 1;
        if (forwardDot >= -0.25) {
          var bSpeed = isInitialBurst ? 450 : 390;
          var bvx = fx.dashDirX * bSpeed;
          var bvy = fx.dashDirY * bSpeed;
          if (api && typeof api.kickBall === 'function') {
            api.kickBall(ball, bvx, bvy, 32, 0);
          } else {
            ball.vx = bvx;
            ball.vy = bvy;
            ball.vz = 32;
            ball.spin = 0;
          }
          ball.lastTouchTeam = player.team;
          ball.lastTouchPlayerId = player.id;
        }
      }
    }

    if (bouncedAny) {
      fx.reboundTimer = fx.reboundDuration;
    }
  }

  // =========================================================================
  // 键 2 专属技：奶盖弹弹肚皮
  // 冷却 7.5s，鼓肚前冲 0.45s 免疫硬直并弹开周围 75 内逼抢对手（严禁跳跃 z=0）
  // =========================================================================
  function createStarSkill() {
    return {
      id: 'naiwa_milk_belly_bounce',
      name: '奶盖弹弹肚皮',
      label: '奶盖弹弹肚皮',
      description: '鼓起奶盖肚皮向前弹冲 0.45s，期间免疫硬直并弹开周围 75 内的逼抢对手。',
      cooldown: SKILL_COOLDOWN,
      maxCooldown: SKILL_COOLDOWN,
      duration: SKILL_DURATION,

      trigger: function (world, player, api) {
        if (!world || !player) return false;

        // 铁律：严禁跳跃
        player.z = 0;

        var fx = ensureNaiwaFx(player);
        var facing = typeof player.facing === 'number' && Number.isFinite(player.facing)
          ? player.facing
          : (player.team === 'red' ? Math.PI : 0);

        var moveSpd = Math.hypot(player.vx || 0, player.vy || 0);
        if (moveSpd > 35) {
          fx.dashDirX = (player.vx || 0) / moveSpd;
          fx.dashDirY = (player.vy || 0) / moveSpd;
          player.facing = Math.atan2(fx.dashDirY, fx.dashDirX);
        } else {
          fx.dashDirX = Math.cos(facing);
          fx.dashDirY = Math.sin(facing);
        }

        fx.hitIds = Object.create(null);
        fx.ringTimer = fx.ringDuration;
        fx.reboundTimer = fx.reboundDuration;

        // 免疫硬直 + 持球保护 + 前冲初速度
        player._stunTimer = 0;
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, SKILL_DURATION + 0.14);
        player._skillSpeedMult = 1.48;
        player.vx = fx.dashDirX * DASH_SPEED_START;
        player.vy = fx.dashDirY * DASH_SPEED_START;
        player.animState = 'sprint';

        applyBellyBouncePulse(world, player, fx, api, true);
        return true;
      },

      onTick: function (world, player, dt, api) {
        if (!world || !player) return;

        player.z = 0;
        player._stunTimer = 0;
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.18);

        var fx = ensureNaiwaFx(player);
        var remain = typeof player._starSkillActiveTimer === 'number' ? player._starSkillActiveTimer : 0;
        var progress = clamp(1 - remain / SKILL_DURATION, 0, 1);

        // 平滑衰减前冲速度，并允许微调朝向
        var speed = DASH_SPEED_START + (DASH_SPEED_END - DASH_SPEED_START) * progress;
        var curVx = fx.dashDirX * speed;
        var curVy = fx.dashDirY * speed;
        player.vx = curVx;
        player.vy = curVy;
        player.facing = Math.atan2(fx.dashDirY, fx.dashDirX);
        player.animState = 'sprint';

        applyBellyBouncePulse(world, player, fx, api, false);
      },

      onEnd: function (world, player) {
        if (!player) return;
        player.z = 0;
        player._skillSpeedMult = 1;
        player.vx = (player.vx || 0) * 0.65;
        player.vy = (player.vy || 0) * 0.65;

        var fx = ensureNaiwaFx(player);
        fx.reboundTimer = fx.reboundDuration;
      }
    };
  }

  // =========================================================================
  // 奶蛙精细 2D 矢量渲染模块（局部坐标：原点 (0, 0) 脚底，头顶 y = -41.5）
  // 严禁使用模糊阴影，全手绘塞璐璐描边与层次渐变
  // =========================================================================

  /**
   * 绘制技能激活时的奶盖气泡弹波环（地面半径 75 可视化）
   */
  function drawSkillBubbleWave(ctx, fx, isActive, time) {
    if (fx.ringTimer <= 0 && !isActive) return;

    var ratio = fx.ringDuration > 0 ? clamp(1 - fx.ringTimer / fx.ringDuration, 0, 1) : 1;
    var alpha = isActive ? Math.max(0.32, 1 - ratio * 0.72) : (1 - ratio);
    var curR = 18 + (BOUNCE_RADIUS - 18) * (1 - Math.pow(1 - ratio, 2.2));
    var curRy = curR * 0.56;

    ctx.save();

    // 1. 奶盖米白径向缓冲波纹
    var grad = ctx.createRadialGradient(0, 0, curR * 0.25, 0, 0, curR);
    grad.addColorStop(0, 'rgba(255, 247, 224, 0.0)');
    grad.addColorStop(0.68, 'rgba(247, 233, 200, ' + (alpha * 0.26).toFixed(3) + ')');
    grad.addColorStop(0.92, 'rgba(255, 225, 53, ' + (alpha * 0.34).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(243, 150, 20, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, curR, curRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 清晰外扩奶盖弹波描边圈
    ctx.strokeStyle = 'rgba(255, 247, 224, ' + (alpha * 0.88).toFixed(3) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, curR, curRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. 内圈暖黄虚线弹性环
    ctx.strokeStyle = 'rgba(255, 225, 53, ' + (alpha * 0.78).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(0, 0, curR * 0.74, curRy * 0.74, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. 环绕奶盖小气泡（纯几何圆 + 高光点）
    var bubbleCount = 6;
    for (var i = 0; i < bubbleCount; i++) {
      var ang = (i / bubbleCount) * Math.PI * 2 + time * 5.4;
      var bx = Math.cos(ang) * (curR * 0.62);
      var by = -14 - Math.sin(time * 9 + i * 1.4) * 5 + Math.sin(ang) * 9;
      var br = (2.1 + (i % 3) * 0.8) * Math.max(0.45, alpha);

      ctx.fillStyle = 'rgba(255, 247, 224, ' + (alpha * 0.85).toFixed(3) + ')';
      ctx.strokeStyle = 'rgba(78, 51, 16, ' + (alpha * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * 绘制底部深棕橄榄三趾蛙蹼（脚底紧贴 y = 0）
   */
  function drawWebbedFoot(ctx, x, y, sideSign, stepOffset, angle, isFront) {
    ctx.save();
    ctx.translate(x, y + stepOffset);
    ctx.rotate(angle);
    if (sideSign < 0) {
      ctx.scale(-1, 1);
    }

    // 深棕橄榄渐变压扁蛙蹼（含 3 趾外扩与趾间蹼弧）
    var footGrad = ctx.createLinearGradient(0, -4.5, 0, 1.5);
    footGrad.addColorStop(0, PALETTE.limbDark);
    footGrad.addColorStop(1, PALETTE.limbTip);

    ctx.fillStyle = footGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    // 脚踝根部
    ctx.moveTo(-4.0, -3.6);
    ctx.lineTo(3.4, -3.6);
    // 外侧第 3 趾
    ctx.quadraticCurveTo(6.4, -2.8, 7.6, -1.2);
    ctx.quadraticCurveTo(8.0, 0.2, 6.2, 0.4);
    // 趾间蹼弧 1
    ctx.quadraticCurveTo(4.6, -0.5, 3.6, 0.3);
    // 中间第 2 趾（最长）
    ctx.quadraticCurveTo(2.4, 1.2, 0.7, 0.9);
    // 趾间蹼弧 2
    ctx.quadraticCurveTo(-0.9, -0.3, -2.0, 0.5);
    // 内侧第 1 趾
    ctx.quadraticCurveTo(-4.4, 0.8, -5.2, -0.6);
    ctx.quadraticCurveTo(-5.5, -2.2, -4.0, -3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2 条细趾骨棱线，增强三趾蛙蹼辨识度
    ctx.strokeStyle = isFront ? 'rgba(255, 225, 53, 0.20)' : 'rgba(78, 51, 16, 0.50)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(0.8, -2.8);
    ctx.lineTo(2.0, 0.0);
    ctx.moveTo(-1.4, -2.7);
    ctx.lineTo(-2.8, -0.2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 绘制奶蛙短圆手臂（肩部暖黄橘 -> 末端渐变深棕橄榄三指小手）
   */
  function drawNaiwaArm(ctx, shoulderX, shoulderY, angle, sideSign, puffBonus) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);
    if (sideSign < 0) {
      ctx.scale(-1, 1);
    }

    var armLen = 10.2 + (puffBonus || 0) * 1.1;

    // 渐变：从躯干暖黄橘无缝过渡到末端深棕橄榄
    var armGrad = ctx.createLinearGradient(0, -1.5, armLen * 0.78, armLen * 0.88);
    armGrad.addColorStop(0.0, PALETTE.bodyMid);
    armGrad.addColorStop(0.36, PALETTE.bodyBottom);
    armGrad.addColorStop(0.68, PALETTE.limbDark);
    armGrad.addColorStop(1.0, PALETTE.limbTip);

    ctx.fillStyle = armGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 短圆手臂 + 三指小手一体化轮廓
    ctx.beginPath();
    ctx.moveTo(-1.8, -2.4);
    ctx.quadraticCurveTo(3.6, -1.2, 6.2, 3.0);
    // 上方小指/拇指
    ctx.quadraticCurveTo(8.3, 3.4, 8.6, 5.0);
    ctx.quadraticCurveTo(8.0, 6.0, 6.5, 5.8);
    // 中指（最前端）
    ctx.quadraticCurveTo(7.8, 7.6, 6.6, 8.8);
    ctx.quadraticCurveTo(5.3, 9.1, 4.4, 7.5);
    // 下方第 3 指
    ctx.quadraticCurveTo(4.3, 9.2, 2.8, 9.2);
    ctx.quadraticCurveTo(1.6, 8.5, 1.8, 6.6);
    // 回到腋下
    ctx.quadraticCurveTo(-0.4, 4.4, -2.2, 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 手腕处一抹柔和暗棕过渡，强化三指层次
    ctx.fillStyle = 'rgba(69, 49, 24, 0.25)';
    ctx.beginPath();
    ctx.arc(4.8, 5.6, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 绘制奶蛙标志性暖黄->暖橘无缝梨形无颈身（y = -2.2 到头顶 y = -41.5）
   */
  function drawPearBody(ctx, puffAmt) {
    // 梨形宽度随 widthScale (1.12) 与技能鼓肚弹性放大
    var bellyW = (15.4 + puffAmt * 3.1) * (WIDTH_SCALE / 1.12);
    var headW = 10.6 + puffAmt * 0.7;
    var topY = -VISUAL_HEIGHT; // -41.5 严格对齐头顶高度
    var bottomY = -2.4;

    // 垂直暖黄 -> 暖橘无缝渐变
    var bodyGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
    bodyGrad.addColorStop(0.0, PALETTE.bodyTop);
    bodyGrad.addColorStop(0.44, PALETTE.bodyMid);
    bodyGrad.addColorStop(0.84, PALETTE.bodyBottom);
    bodyGrad.addColorStop(1.0, '#E3840E');

    ctx.save();
    ctx.beginPath();
    // 从头顶正中顺时针勾勒圆润无缝梨形（无颈收缩）
    ctx.moveTo(0, topY);
    ctx.bezierCurveTo(headW * 0.72, topY, headW * 1.06, topY + 5.8, headW * 1.02, topY + 13.4);
    ctx.bezierCurveTo(headW * 1.04, topY + 19.6, bellyW * 1.06, -18.5, bellyW * 0.98, -11.0);
    ctx.bezierCurveTo(bellyW * 0.90, -4.4, bellyW * 0.48, bottomY, 0, bottomY);
    ctx.bezierCurveTo(-bellyW * 0.48, bottomY, -bellyW * 0.90, -4.4, -bellyW * 0.98, -11.0);
    ctx.bezierCurveTo(-bellyW * 1.06, -18.5, -headW * 1.04, topY + 19.6, -headW * 1.02, topY + 13.4);
    ctx.bezierCurveTo(-headW * 1.06, topY + 5.8, -headW * 0.72, topY, 0, topY);
    ctx.closePath();

    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 在梨形轮廓内做塞璐璐高光与暖橘暗面
    ctx.save();
    ctx.clip();

    // 左上头顶暖黄高光新月
    ctx.fillStyle = PALETTE.bodyHighlight;
    ctx.beginPath();
    ctx.ellipse(-3.6, topY + 7.2, 6.2, 3.8, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 右下侧暖橘立体暗面
    ctx.fillStyle = PALETTE.bodyShade;
    ctx.beginPath();
    ctx.ellipse(bellyW * 0.62, -11.5, bellyW * 0.68, 16.5, 0.22, 0, Math.PI * 2);
    ctx.fill();

    // 底部贴近脚底的一小层暖橘压暗
    ctx.fillStyle = 'rgba(180, 92, 8, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, bottomY + 1.5, bellyW * 0.85, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 暖棕轮廓描边 #4E3310
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 绘制前腹奶油米白椭圆肚皮（#F7E9C8 + 底部阴影 #EAD4A6，背面严禁绘制）
   */
  function drawCreamBelly(ctx, faceShiftX, puffAmt) {
    var rx = 9.4 + puffAmt * 2.4;
    var ry = 8.4 + puffAmt * 1.2;
    var cx = faceShiftX * 0.72;
    var cy = -12.6;

    ctx.save();
    ctx.translate(cx, cy);

    // 主奶白肚皮
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.bellyBase;
    ctx.fill();

    // 肚皮下半弧柔和暖米阴影 #EAD4A6
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.bellyShade;
    ctx.beginPath();
    ctx.ellipse(1.2, ry * 0.56, rx * 0.96, ry * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // 技能鼓肚时肚皮中央多一道奶油高光弧
    if (puffAmt > 0.08) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.42 * clamp(puffAmt, 0, 1)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.28, rx * 0.44, ry * 0.26, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 柔和内轮廓线
    ctx.strokeStyle = PALETTE.bellyRim;
    ctx.lineWidth = 0.95;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 绘制对称圆绿虹膜黑瞳大眼 + 淡定细线微笑（仅正面/侧正面绘制）
   */
  function drawNaiwaFace(ctx, dirX, dirY, time, isSkillActive) {
    var faceShiftX = dirX * 3.1;
    var faceShiftY = clamp(dirY, -0.35, 0.85) * 1.4;
    var eyeSep = 4.65 * (1 - Math.abs(dirX) * 0.20);
    var eyeY = -30.2 + faceShiftY;
    var eyeR = 3.55;

    // 自然眨眼节律（每 3.6 秒轻轻眨眼 0.11 秒，技能释放时保持圆睁）
    var blinkCycle = (time || 0) % 3.6;
    var isBlinking = !isSkillActive && blinkCycle > 3.47 && blinkCycle < 3.58;

    ctx.save();

    // 1. 对称圆大眼（左眼 + 右眼）
    var eyeXs = [faceShiftX - eyeSep, faceShiftX + eyeSep];
    for (var i = 0; i < 2; i++) {
      var ex = eyeXs[i];
      // 侧脸透视：远离镜头一侧的眼睛略收窄
      var sidePerspective = i === 0
        ? (dirX > 0.3 ? 0.88 : 1.0)
        : (dirX < -0.3 ? 0.88 : 1.0);

      ctx.save();
      ctx.translate(ex, eyeY);
      ctx.scale(sidePerspective, 1);

      if (isBlinking) {
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-eyeR * 0.85, 0.2);
        ctx.quadraticCurveTo(0, -0.9, eyeR * 0.85, 0.2);
        ctx.stroke();
      } else {
        // 眼白底层 + 暖棕细框
        ctx.fillStyle = PALETTE.sclera;
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 绿色大虹膜 #56B959（略微随视线方向偏移）
        var lookX = dirX * 0.55;
        var lookY = clamp(dirY, -0.35, 0.65) * 0.35;
        var irisR = eyeR * 0.78;

        ctx.fillStyle = PALETTE.irisGreen;
        ctx.beginPath();
        ctx.arc(lookX, lookY, irisR, 0, Math.PI * 2);
        ctx.fill();

        // 虹膜下半部嫩绿通透反光弧
        ctx.fillStyle = PALETTE.irisLight;
        ctx.beginPath();
        ctx.arc(lookX, lookY + 0.55, irisR * 0.68, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.fill();

        // 虹膜外圈深绿微边
        ctx.strokeStyle = PALETTE.irisDark;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.arc(lookX, lookY, irisR, 0, Math.PI * 2);
        ctx.stroke();

        // 大黑瞳 #121712
        var pupilR = isSkillActive ? irisR * 0.64 : irisR * 0.58;
        ctx.fillStyle = PALETTE.pupilBlack;
        ctx.beginPath();
        ctx.arc(lookX, lookY, pupilR, 0, Math.PI * 2);
        ctx.fill();

        // 干净白高光点（主高光 + 微副高光）
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(lookX - 0.95, lookY - 1.0, 0.92, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(lookX + 0.85, lookY + 0.85, 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 2. 轻微暖橘腮晕（贴合原画淡定呆萌气质）
    ctx.fillStyle = PALETTE.cheekBlush;
    ctx.beginPath();
    ctx.ellipse(faceShiftX - eyeSep - 1.6, eyeY + 4.3, 1.85, 1.1, 0, 0, Math.PI * 2);
    ctx.ellipse(faceShiftX + eyeSep + 1.6, eyeY + 4.3, 1.85, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 淡定细线微笑（位于双眼与奶白肚皮之间）
    var mouthY = -23.6 + faceShiftY * 0.7;
    var mouthW = isSkillActive ? 4.2 : 3.4;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isSkillActive) {
      // 技能鼓肚前冲时露出更得意的弹性弧笑
      ctx.moveTo(faceShiftX - mouthW, mouthY - 0.4);
      ctx.quadraticCurveTo(faceShiftX, mouthY + 2.4, faceShiftX + mouthW, mouthY - 0.4);
    } else {
      // 原画标志性淡定细线微笑
      ctx.moveTo(faceShiftX - mouthW, mouthY);
      ctx.quadraticCurveTo(faceShiftX, mouthY + 1.55, faceShiftX + mouthW, mouthY);
    }
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 奶蛙主 customDraw 入口
   * 坐标系：playerRenderer 已 translate 到 (player.x, player.y)
   * 原点 (0, 0) 为脚底地面，头顶 y = -41.5
   */
  function customDraw(ctx, player, anim, helpers) {
    if (!ctx || !player) return;

    var time = (anim && typeof anim.time === 'number') ? anim.time : 0;
    var stride = (anim && typeof anim.stride === 'number') ? anim.stride : 0;
    var dirX = (anim && typeof anim.dirX === 'number') ? anim.dirX : 1;
    var dirY = (anim && typeof anim.dirY === 'number') ? anim.dirY : 0;
    var isBack = Boolean(anim && anim.isBack);
    var state = (anim && anim.state) || 'idle';
    var actionTimer = (anim && typeof anim.actionTimer === 'number') ? anim.actionTimer : 0;
    var sideSign = dirX >= 0 ? 1 : -1;

    var fx = ensureNaiwaFx(player);
    var renderDt = fx.lastRenderTime > 0 ? clamp(time - fx.lastRenderTime, 0, 0.1) : 1 / 60;
    fx.lastRenderTime = time;

    if (fx.ringTimer > 0) {
      fx.ringTimer = Math.max(0, fx.ringTimer - renderDt);
    }
    if (fx.reboundTimer > 0) {
      fx.reboundTimer = Math.max(0, fx.reboundTimer - renderDt);
    }

    var isSkillActive = Boolean(player._starSkillActive);
    var puffAmt = 0;
    if (isSkillActive) {
      puffAmt = 0.88 + Math.sin(time * 28) * 0.14;
    } else if (fx.reboundTimer > 0 && fx.reboundDuration > 0) {
      var rb = fx.reboundTimer / fx.reboundDuration;
      puffAmt = Math.sin(rb * Math.PI * 2) * 0.25 * rb;
    }

    // 1. 阵营队色脚底光环与受控青金光环
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, anim);
    }

    // 2. 技能奶盖弹波地面环（位于阴影下方）
    drawSkillBubbleWave(ctx, fx, isSkillActive, time);

    // 3. 脚底地面阴影（随鼓肚略微放大）
    var shadowRx = 15.6 * (1 + Math.max(0, puffAmt) * 0.16);
    var shadowRy = 7.2 * (1 + Math.max(0, puffAmt) * 0.12);
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, shadowRx, shadowRy);
    }

    // 4. 计算各动作姿态（Q弹挤压拉伸，全程贴地无跳跃）
    var scaleX = 1 + puffAmt * 0.14;
    var scaleY = 1 - puffAmt * 0.06;
    var bobY = 0;
    var bodyTilt = 0;
    var leftFootStep = 0;
    var rightFootStep = 0;
    var leftFootAng = 0;
    var rightFootAng = 0;
    var leftArmAng = 0.26;
    var rightArmAng = -0.26;

    if (state === 'run' || state === 'sprint') {
      var runAmp = state === 'sprint' ? 1.0 : 0.72;
      bobY = Math.abs(stride) * 2.2 * runAmp;
      bodyTilt = sideSign * 0.08 * runAmp + stride * 0.065 * runAmp;
      scaleX *= 1 + (1 - Math.abs(stride)) * 0.04;
      scaleY *= 1 - (1 - Math.abs(stride)) * 0.035;
      leftFootStep = Math.max(0, stride) * -2.6 * runAmp;
      rightFootStep = Math.max(0, -stride) * -2.6 * runAmp;
      leftFootAng = stride * 0.28 * runAmp;
      rightFootAng = -stride * 0.28 * runAmp;
      leftArmAng = 0.24 - stride * 0.52 * runAmp;
      rightArmAng = -0.24 + stride * 0.52 * runAmp;
    } else if (state === 'kick') {
      var kSwing = Math.sin(clamp(actionTimer > 0 ? actionTimer * 10 : time * 14, 0, Math.PI));
      bodyTilt = -sideSign * 0.13;
      scaleX *= 1.04;
      scaleY *= 0.97;
      if (sideSign > 0) {
        rightFootStep = -2.2 * kSwing;
        rightFootAng = -0.58 * kSwing;
      } else {
        leftFootStep = -2.2 * kSwing;
        leftFootAng = 0.58 * kSwing;
      }
      leftArmAng = 0.65;
      rightArmAng = -0.65;
    } else if (state === 'tackle') {
      // 滑铲时贴地低重心前扑
      bodyTilt = sideSign * 0.42;
      scaleX *= 1.12;
      scaleY *= 0.88;
      leftArmAng = -0.55;
      rightArmAng = 0.55;
    } else {
      // 待机：Q弹软糯呼吸感
      var breath = Math.sin(time * 3.1);
      scaleX *= 1 + breath * 0.022;
      scaleY *= 1 - breath * 0.020;
      bodyTilt = sideSign * 0.015;
      leftArmAng = 0.24 + breath * 0.04;
      rightArmAng = -0.24 - breath * 0.04;
    }

    if (isSkillActive) {
      // 鼓肚前冲姿态：双臂微张，挺出奶盖肚皮
      bodyTilt = sideSign * 0.11;
      leftArmAng = 0.68;
      rightArmAng = -0.68;
    }

    // 5. 绘制奶蛙本体（锚点在脚底 (0, 0)）
    ctx.save();
    ctx.translate(0, -bobY);
    ctx.rotate(bodyTilt);
    ctx.scale(scaleX, scaleY);

    // 5.1 底部深棕三趾蛙蹼（紧贴 y = 0）
    if (sideSign > 0) {
      drawWebbedFoot(ctx, -6.2, -0.5, -1, leftFootStep, leftFootAng, false);
      drawWebbedFoot(ctx, 6.2, -0.2, 1, rightFootStep, rightFootAng, true);
    } else {
      drawWebbedFoot(ctx, 6.2, -0.5, 1, rightFootStep, rightFootAng, false);
      drawWebbedFoot(ctx, -6.2, -0.2, -1, leftFootStep, leftFootAng, true);
    }

    // 5.2 后侧手臂（位于梨形躯干后方）
    var armAttachX = 11.4 + Math.max(0, puffAmt) * 1.8;
    var armAttachY = -20.8;
    if (sideSign > 0) {
      drawNaiwaArm(ctx, -armAttachX, armAttachY, -leftArmAng, -1, puffAmt);
    } else {
      drawNaiwaArm(ctx, armAttachX, armAttachY, rightArmAng, 1, puffAmt);
    }

    // 5.3 暖黄 -> 暖橘无缝梨形无颈身（头顶 y = -41.5）
    drawPearBody(ctx, puffAmt);

    // 5.4 正面/侧正面：奶油米白椭圆肚皮 + 对称绿虹膜黑瞳大眼 + 淡定微笑（背面不画）
    if (!isBack) {
      drawCreamBelly(ctx, dirX * 3.1, puffAmt);
      drawNaiwaFace(ctx, dirX, dirY, time, isSkillActive);
    }

    // 5.5 前侧手臂（位于躯干前方）
    if (sideSign > 0) {
      drawNaiwaArm(ctx, armAttachX, armAttachY, rightArmAng, 1, puffAmt);
    } else {
      drawNaiwaArm(ctx, -armAttachX, armAttachY, -leftArmAng, -1, puffAmt);
    }

    ctx.restore();
  }

  // =========================================================================
  // 奶蛙全明星规格定义与注册
  // =========================================================================
  var starSkillInstance = createStarSkill();

  var spec = {
    id: 'naiwa',
    name: '奶蛙',
    enName: 'Naiwa',
    camp: 'B',
    faction: 'B',
    role: 'FW',
    position: 'FW / MF',
    number: 17,
    tagline: '暖黄软糯无颈梨形蛙，奶盖弹弹肚皮冲散逼抢！',

    // 严格身高与体型参数
    heightCm: HEIGHT_CM,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: COLLISION_RADIUS,

    // 六维能力（总和 486，对齐 b01_naiwa.md）
    stats: {
      speed: 82,
      shoot: 81,
      pass: 83,
      dribble: 88,
      defense: 70,
      stamina: 82
    },

    visual: {
      heightCm: HEIGHT_CM,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      camp: 'B',
      faction: 'B',
      position: 'FW / MF',
      number: 17,
      palette: PALETTE,
      customDraw: customDraw
    },

    // 键 2 唯一专属主动技
    starSkill: starSkillInstance,

    // 兼容旧技能槽位引用
    skills: {
      skill2: starSkillInstance
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
