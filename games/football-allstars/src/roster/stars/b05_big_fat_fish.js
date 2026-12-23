(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  // 严格身高与体型参数（对齐 STYLE_BIBLE.md 与 b05_big_fat_fish.md）
  var HEIGHT_CM = 163;
  var VISUAL_HEIGHT = 42.5;
  var WIDTH_SCALE = 0.96;
  var COLLISION_RADIUS = 16;

  // 专属主动技「浪花摆尾」核心数值（键 2，严禁跳跃）
  var SKILL_NAME = '浪花摆尾';
  var SKILL_COOLDOWN = 7.5;
  var SKILL_RADIUS = 85;
  var SKILL_SLOW_SEC = 0.8;
  var SKILL_SLOW_FACTOR = 0.58;
  var SKILL_VFX_SEC = 0.68;

  // 1:1 还原 5人.jpeg（左起第 2 位大肥鱼）配色板
  var PALETTE = {
    outline: '#1E293B',
    skin: '#FFE6D5',
    skinShade: '#F6C8B0',
    blush: 'rgba(251, 113, 133, 0.52)',
    mouthInner: '#FB7185',
    mouthTongue: '#FDA4AF',

    hairTop: '#2E6BE6',
    hairMid: '#38BDF8',
    hairTip: '#2DD4BF',
    hairHighlight: '#60A5FA',
    hairShadow: '#1D4ED8',

    eyeTop: '#1D4ED8',
    eyeMid: '#2563EB',
    eyeBottom: '#2DD4BF',
    eyePupil: '#0F172A',

    dressNavy: '#23385D',
    dressShade: '#172542',
    dressBow: '#1E3A5F',
    goldTrim: '#EAB308',
    goldLight: '#FDE047',

    laceWhite: '#F8FAFC',
    laceShade: '#DBEAFE',
    whaleBlue: '#3B82F6',
    whaleOutline: '#1E3A5F',
    whaleSpout: '#38BDF8',

    bowSky: '#38BDF8',
    bowSkyShade: '#0284C7',
    finBlue: '#60A5FA',
    finCyan: '#2DD4BF',

    tailTop: '#2E6BE6',
    tailTip: '#2DD4BF',
    shoeNavy: '#1E3A5F',
    shoeDark: '#13233D',

    teamBlue: '#3B82F6',
    teamBlueLight: '#93C5FD',
    teamRed: '#EF4444',
    teamRedLight: '#FCA5A5'
  };

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function getPitchBounds(world) {
    var pitch = (world && world.pitch) || (FAS.Config && FAS.Config.PITCH) || null;
    return {
      width: (pitch && typeof pitch.width === 'number') ? pitch.width : 2600,
      height: (pitch && typeof pitch.height === 'number') ? pitch.height : 1600
    };
  }

  function clampToPitch(entity, world, margin) {
    var bounds = getPitchBounds(world);
    var m = typeof margin === 'number' ? margin : 20;
    entity.x = clamp(entity.x, m, bounds.width - m);
    entity.y = clamp(entity.y, m, bounds.height - m);
  }

  function resolveWorldTime(world) {
    if (!world) return 0;
    if (typeof world.elapsed === 'number' && isFinite(world.elapsed)) return world.elapsed;
    if (typeof world.time === 'number' && isFinite(world.time)) return world.time;
    if (typeof world.tick === 'number' && isFinite(world.tick)) return world.tick / 60;
    return 0;
  }

  /**
   * 构造大肥鱼唯一专属主动技：浪花摆尾（键 2，冷却 7.5s，严禁跳跃）
   * - 摆动鱼尾掀起半径 85 贴地水花环，轻轻震开贴身逼抢对手并减速 0.8s
   * - 若持球释放，顺势小步丝滑变向护球
   */
  function createWaveTailSkill() {
    var skill = {
      id: 'wave_tail_sweep',
      name: SKILL_NAME,
      key: 2,
      cooldown: 0,
      maxCooldown: SKILL_COOLDOWN,
      radius: SKILL_RADIUS,
      slowDuration: SKILL_SLOW_SEC,
      description: '摆动鱼尾掀起半径85贴地水花环，轻震开贴身对手并减速0.8s；持球时顺势小步丝滑变向护球。',
      _lastCastWorldTime: -999,
      _lastUpdateTick: -1,

      canTrigger: function (world, player) {
        if (!player) return false;
        if (player._stunTimer > 0) return false;
        var now = resolveWorldTime(world);
        if (this._lastCastWorldTime > -900 && now > this._lastCastWorldTime) {
          var elapsed = now - this._lastCastWorldTime;
          if (elapsed >= this.maxCooldown) {
            this.cooldown = 0;
          } else {
            this.cooldown = Math.min(this.cooldown, this.maxCooldown - elapsed);
          }
        }
        return this.cooldown <= 0.0001;
      },

      trigger: function (world, player, cmd, dt) {
        if (!world || !player) return false;
        if (!this.canTrigger(world, player)) return false;

        var now = resolveWorldTime(world);
        this.cooldown = this.maxCooldown;
        this._lastCastWorldTime = now;
        this._lastUpdateTick = typeof world.tick === 'number' ? world.tick : -1;

        // 严格地面技能，严禁跳跃
        player.z = 0;
        player._waveTailVfxTimer = SKILL_VFX_SEC;
        player._waveTailVfxDuration = SKILL_VFX_SEC;
        player._waveTailOriginX = player.x;
        player._waveTailOriginY = player.y;
        player._waveTailSwingTimer = 0.45;
        player._waveTailLastRenderTime = null;

        var players = Array.isArray(world.players) ? world.players : [];
        var nearestOpp = null;
        var nearestOppDist = Infinity;
        var hitCount = 0;

        // 1. 半径 85 贴地水花环：轻震开贴身逼抢对手并施加 0.8s 减速
        for (var i = 0; i < players.length; i++) {
          var opp = players[i];
          if (!opp || opp.id === player.id || opp.team === player.team) continue;

          var dx = opp.x - player.x;
          var dy = opp.y - player.y;
          var dist = Math.hypot(dx, dy);

          if (dist < nearestOppDist) {
            nearestOppDist = dist;
            nearestOpp = opp;
          }

          if (dist <= SKILL_RADIUS) {
            var nx = dist > 0.001 ? dx / dist : Math.cos(player.facing || 0);
            var ny = dist > 0.001 ? dy / dist : Math.sin(player.facing || 0);

            // 越贴身震退越明显，整体保持轻柔击退手感
            var proximity = 1 - clamp(dist / SKILL_RADIUS, 0, 1);
            var pushStep = 14 + proximity * 18;
            var knockSpeed = 145 + proximity * 85;

            opp.x += nx * pushStep;
            opp.y += ny * pushStep;
            opp.vx = (opp.vx || 0) * 0.25 + nx * knockSpeed;
            opp.vy = (opp.vy || 0) * 0.25 + ny * knockSpeed;
            opp.z = 0;
            clampToPitch(opp, world, 18);

            // 若对手正在铲球逼抢，轻柔打断贴身铲球
            if (opp._tackleTimer > 0) {
              opp._tackleTimer = Math.min(opp._tackleTimer, 0.06);
            }

            // 施加 0.8s 减速标记（兼容引擎慢速字段与技能内置减速维持）
            opp._waveTailSlowTimer = SKILL_SLOW_SEC;
            opp._waveTailSlowFactor = SKILL_SLOW_FACTOR;
            opp._slowTimer = Math.max(opp._slowTimer || 0, SKILL_SLOW_SEC);
            opp.slowTimer = Math.max(opp.slowTimer || 0, SKILL_SLOW_SEC);
            opp._slowFactor = SKILL_SLOW_FACTOR;
            opp.speedMultiplier = SKILL_SLOW_FACTOR;
            // 短促水花失衡，避免瞬间反向贴回
            opp._stunTimer = Math.max(opp._stunTimer || 0, 0.16);
            hitCount++;
          }
        }

        // 2. 持球释放：顺势小步丝滑变向护球
        var ball = world.ball;
        var hasBall = Boolean(ball && ball.ownerId === player.id);
        if (hasBall) {
          var moveX = cmd && typeof cmd.moveX === 'number' && isFinite(cmd.moveX) ? cmd.moveX : 0;
          var moveY = cmd && typeof cmd.moveY === 'number' && isFinite(cmd.moveY) ? cmd.moveY : 0;
          var hasInput = (moveX * moveX + moveY * moveY) > 0.04;
          var baseAngle = hasInput ? Math.atan2(moveY, moveX) : (typeof player.facing === 'number' ? player.facing : 0);

          // 计算向远离最近贴身对手一侧的丝滑小步变向角
          var cutSign = (player.id && player.id.charCodeAt(player.id.length - 1) % 2 === 0) ? 1 : -1;
          if (nearestOpp && nearestOppDist < SKILL_RADIUS * 1.45) {
            var toOppX = nearestOpp.x - player.x;
            var toOppY = nearestOpp.y - player.y;
            var cross = Math.cos(baseAngle) * toOppY - Math.sin(baseAngle) * toOppX;
            cutSign = cross >= 0 ? -1 : 1;
          }

          var cutAngle = baseAngle + cutSign * 0.56; // 约 32° 丝滑变向切入
          var cutDirX = Math.cos(cutAngle);
          var cutDirY = Math.sin(cutAngle);

          player.facing = cutAngle;
          player.x += cutDirX * 26;
          player.y += cutDirY * 26;
          player.vx = cutDirX * 248;
          player.vy = cutDirY * 248;
          player.z = 0;
          clampToPitch(player, world, 20);

          // 护球保护窗口 + 球贴脚顺滑跟随
          player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.65);
          player._waveTailCutTimer = 0.28;

          ball.x = player.x + cutDirX * 18;
          ball.y = player.y + cutDirY * 18;
          ball.z = 0;
          ball.vx = player.vx * 0.9;
          ball.vy = player.vy * 0.9;
          ball.vz = 0;
          clampToPitch(ball, world, 14);
        }

        // 3. 写入帧事件，供特效/音效层消费
        if (Array.isArray(world.frameEvents)) {
          world.frameEvents.push({
            type: 'skill',
            skillId: this.id,
            name: SKILL_NAME,
            x: player.x,
            y: player.y,
            z: 0,
            radius: SKILL_RADIUS,
            hitCount: hitCount,
            hasBall: hasBall,
            color: PALETTE.hairTip,
            text: SKILL_NAME + '!',
            team: player.team,
            playerId: player.id
          });
        }

        return true;
      },

      update: function (world, player, dt) {
        var safeDt = typeof dt === 'number' && isFinite(dt) && dt > 0 ? clamp(dt, 0.001, 0.05) : (1 / 60);
        if (world && typeof world.tick === 'number') {
          this._lastUpdateTick = world.tick;
        }

        if (this.cooldown > 0) {
          this.cooldown = Math.max(0, this.cooldown - safeDt);
        }

        if (player) {
          player.z = 0;
          if (player._waveTailVfxTimer > 0) {
            player._waveTailVfxTimer = Math.max(0, player._waveTailVfxTimer - safeDt);
          }
          if (player._waveTailSwingTimer > 0) {
            player._waveTailSwingTimer = Math.max(0, player._waveTailSwingTimer - safeDt);
          }
          if (player._waveTailCutTimer > 0) {
            player._waveTailCutTimer = Math.max(0, player._waveTailCutTimer - safeDt);
          }
        }

        // 维持被水花环命中的对手 0.8s 减速阻尼
        if (world && Array.isArray(world.players)) {
          for (var i = 0; i < world.players.length; i++) {
            var opp = world.players[i];
            if (!opp || !opp._waveTailSlowTimer || opp._waveTailSlowTimer <= 0) continue;

            opp._waveTailSlowTimer = Math.max(0, opp._waveTailSlowTimer - safeDt);
            if (opp._waveTailSlowTimer > 0) {
              var damp = Math.pow(SKILL_SLOW_FACTOR, safeDt * 7.5);
              opp.vx *= damp;
              opp.vy *= damp;
              opp._slowTimer = Math.max(opp._slowTimer || 0, opp._waveTailSlowTimer);
              opp.slowTimer = Math.max(opp.slowTimer || 0, opp._waveTailSlowTimer);
            } else {
              if (opp.speedMultiplier === SKILL_SLOW_FACTOR) {
                opp.speedMultiplier = 1;
              }
            }
          }
        }
      }
    };

    // 兼容常见调用别名
    skill.onCast = skill.trigger;
    skill.cast = skill.trigger;
    return skill;
  }

  /**
   * 解析 customDraw 参数：同时兼容
   * 1) 新框架签名 customDraw(ctx, player, anim, helpers)
   * 2) 现有签名   customDraw(ctx, player, time, isControlled)
   */
  function normalizeDrawArgs(player, anim, helpers) {
    var animObj = (anim && typeof anim === 'object') ? anim : null;
    var helperObj = (helpers && typeof helpers === 'object') ? helpers : null;

    var time = animObj && typeof animObj.time === 'number'
      ? animObj.time
      : (typeof anim === 'number' && isFinite(anim) ? anim : (player.animTime || 0));

    var animState = (animObj && animObj.animState) || player.animState || 'idle';
    var animTime = (animObj && typeof animObj.animTime === 'number')
      ? animObj.animTime
      : (typeof player.animTime === 'number' ? player.animTime : time);

    var isControlled = animObj && typeof animObj.isControlled === 'boolean'
      ? animObj.isControlled
      : (typeof helpers === 'boolean' ? helpers : Boolean(player._isControlled));

    var facing = (animObj && typeof animObj.facing === 'number')
      ? animObj.facing
      : (typeof player.facing === 'number' ? player.facing : 0);

    var speed = Math.hypot(player.vx || 0, player.vy || 0);
    var isCelebration = Boolean(
      (animObj && animObj.isCelebration) ||
      animState === 'celebrate' ||
      animState === 'goal_celebration'
    );

    return {
      time: time,
      animState: animState,
      animTime: animTime,
      isControlled: isControlled,
      facing: facing,
      speed: speed,
      isCelebration: isCelebration,
      helpers: helperObj
    };
  }

  /**
   * 若引擎未每帧调用 starSkill.update，渲染层平滑推进本地特效与冷却显示
   */
  function syncRenderTimers(player, nowTime) {
    var prev = player._waveTailLastRenderTime;
    player._waveTailLastRenderTime = nowTime;
    if (typeof prev !== 'number' || !isFinite(prev)) return;

    var dt = nowTime - prev;
    if (dt <= 0 || dt > 0.25) return;

    if (player._waveTailVfxTimer > 0) {
      player._waveTailVfxTimer = Math.max(0, player._waveTailVfxTimer - dt);
    }
    if (player._waveTailSwingTimer > 0) {
      player._waveTailSwingTimer = Math.max(0, player._waveTailSwingTimer - dt);
    }
    if (player.starSkill && typeof player.starSkill.cooldown === 'number' && player.starSkill.cooldown > 0) {
      // 仅在 update 未同步时兜底递减，防止 HUD 冷却条卡住
      if (player.starSkill._lastUpdateTick === -1) {
        player.starSkill.cooldown = Math.max(0, player.starSkill.cooldown - dt);
      }
    }
  }

  /**
   * 脚下队伍辨识圈（优先调用 helpers.drawTeamRing，缺省时用蓝/红队标准双环兜底）
   */
  function drawUnderfootTeamRing(ctx, player, isControlled, helpers) {
    // 接地椭圆投影（零模糊，纯半透明填充）
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 13.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, isControlled);
      return;
    }

    var isRed = player.team === 'red';
    var ringMain = isRed ? PALETTE.teamRed : PALETTE.teamBlue;
    var ringLight = isRed ? PALETTE.teamRedLight : PALETTE.teamBlueLight;

    ctx.save();

    // 主队伍光环
    ctx.strokeStyle = ringMain;
    ctx.lineWidth = isControlled ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 1, 15.2, 6.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 内圈柔和浅色高光环
    ctx.strokeStyle = ringLight;
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(0, 1, 12.2, 4.9, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 受控玩家脚下金白指示外圈
    if (isControlled) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = PALETTE.goldLight;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 1, 18.2, 7.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * 释放「浪花摆尾」时的贴地水花环（半径 85，2.5D 透视椭圆水波 + 飞溅水珠）
   */
  function drawWaveTailGroundVfx(ctx, player) {
    var timer = player._waveTailVfxTimer || 0;
    if (timer <= 0) return;

    var duration = player._waveTailVfxDuration || SKILL_VFX_SEC;
    var progress = clamp(1 - timer / duration, 0, 1);
    var easeOut = 1 - (1 - progress) * (1 - progress);
    var alpha = clamp(1 - progress * 0.92, 0, 1);

    var ox = typeof player._waveTailOriginX === 'number' ? player._waveTailOriginX : player.x;
    var oy = typeof player._waveTailOriginY === 'number' ? player._waveTailOriginY : player.y;

    var outerR = 16 + (SKILL_RADIUS - 16) * easeOut;
    var innerR = outerR * 0.72;

    ctx.save();
    ctx.translate(ox - (player.x || 0), oy - (player.y || 0));

    // 贴地半透明青蓝水波盘
    ctx.globalAlpha = alpha * 0.24;
    ctx.fillStyle = PALETTE.hairTip;
    ctx.beginPath();
    ctx.ellipse(0, 0, outerR, outerR * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // 外层青绿海浪主环
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = PALETTE.hairTip;
    ctx.lineWidth = 3.2 * (1 - progress * 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, outerR, outerR * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 内层深海蓝次级涟漪
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineWidth = 2.0 * (1 - progress * 0.35);
    ctx.beginPath();
    ctx.ellipse(0, 0, innerR, innerR * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4 段贴地白色浪花弧
    ctx.globalAlpha = alpha * 0.88;
    ctx.strokeStyle = PALETTE.laceWhite;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    for (var a = 0; a < 4; a++) {
      var startA = a * (Math.PI * 0.5) + progress * 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, outerR * 0.9, outerR * 0.5, 0, startA, startA + 0.65);
      ctx.stroke();
    }

    // 10 颗环绕飞溅水珠（无模糊纯色+白高光）
    var splashArcY = Math.sin(progress * Math.PI) * 14;
    for (var i = 0; i < 10; i++) {
      var ang = (i / 10) * Math.PI * 2 + progress * 0.7;
      var dr = outerR * (0.85 + (i % 3) * 0.08);
      var px = Math.cos(ang) * dr;
      var py = Math.sin(ang) * dr * 0.56 - splashArcY * (0.6 + (i % 2) * 0.4);
      var dropR = (2.4 - progress * 1.1) * (i % 2 === 0 ? 1.15 : 0.85);
      if (dropR > 0.4) {
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = i % 2 === 0 ? PALETTE.bowSky : PALETTE.laceWhite;
        ctx.beginPath();
        ctx.arc(px, py, dropR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * 围裙正中醒目的蓝色圆润小鲸鱼图案（5人.jpeg 标志性细节）
   */
  function drawApronLittleWhale(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);

    // 顶部小小水柱两滴
    ctx.strokeStyle = PALETTE.whaleSpout;
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -2.5);
    ctx.quadraticCurveTo(-1.1, -4.1, -1.9, -3.5);
    ctx.moveTo(0, -2.5);
    ctx.quadraticCurveTo(1.1, -4.1, 1.9, -3.5);
    ctx.stroke();

    // 圆润小鲸鱼尾巴（右侧翘起小尾鳍）
    ctx.fillStyle = PALETTE.whaleBlue;
    ctx.strokeStyle = PALETTE.whaleOutline;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(2.4, 0.2);
    ctx.quadraticCurveTo(4.2, -0.3, 4.8, -1.6);
    ctx.quadraticCurveTo(3.8, -1.4, 3.3, -0.4);
    ctx.quadraticCurveTo(4.4, 0.3, 4.7, 1.2);
    ctx.quadraticCurveTo(3.4, 1.3, 2.3, 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 圆润小鲸鱼身体
    ctx.fillStyle = PALETTE.whaleBlue;
    ctx.beginPath();
    ctx.ellipse(-0.2, 0.2, 3.1, 2.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // 奶白圆肚皮
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.beginPath();
    ctx.ellipse(-0.7, 1.2, 2.0, 1.0, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // 身体外描边
    ctx.strokeStyle = PALETTE.whaleOutline;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(-0.2, 0.2, 3.1, 2.35, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 小鲸鱼眼睛与微笑点
    ctx.fillStyle = PALETTE.eyePupil;
    ctx.beginPath();
    ctx.arc(-1.45, -0.1, 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.laceWhite;
    ctx.beginPath();
    ctx.arc(-1.6, -0.25, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 两侧天蓝蝴蝶结与蓝白小鱼鳍耳饰
   */
  function drawHeadSideOrnament(ctx, x, y, dir, sway) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir * (0.14 + sway * 0.12));

    // 1. 蓝白小鱼鳍耳饰（在蝴蝶结外下侧）
    var finGrad = ctx.createLinearGradient(0, 0, dir * 6.5, 2.5);
    finGrad.addColorStop(0, PALETTE.laceWhite);
    finGrad.addColorStop(0.45, PALETTE.finBlue);
    finGrad.addColorStop(1, PALETTE.finCyan);

    ctx.fillStyle = finGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0.8);
    ctx.quadraticCurveTo(dir * 5.6, -1.6, dir * 6.6, 1.4);
    ctx.quadraticCurveTo(dir * 5.2, 3.6, dir * 2.2, 3.8);
    ctx.quadraticCurveTo(dir * 0.6, 3.2, 0, 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 鳍脉白线
    ctx.strokeStyle = PALETTE.laceWhite;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(dir * 1.2, 1.4);
    ctx.lineTo(dir * 4.9, 1.2);
    ctx.moveTo(dir * 1.1, 2.2);
    ctx.lineTo(dir * 4.2, 2.6);
    ctx.stroke();

    // 2. 天蓝蝴蝶结（双耳+中结）
    ctx.fillStyle = PALETTE.bowSky;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.2;

    // 上翼
    ctx.beginPath();
    ctx.ellipse(dir * 1.3, -1.8, 2.7, 1.6, dir * -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 下翼
    ctx.beginPath();
    ctx.ellipse(dir * 2.1, 0.4, 2.5, 1.45, dir * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 中心结
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.beginPath();
    ctx.arc(dir * 0.6, -0.6, 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 超大闪亮海洋蓝二次元大眼
   */
  function drawAnimeEye(ctx, cx, cy, lookX, isHappy) {
    ctx.save();
    ctx.translate(cx, cy);

    if (isHappy) {
      // 进球庆祝开心弯眼
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 1.2, 3.2, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 眼白
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.35, 4.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 海洋蓝渐变虹膜
    var irisGrad = ctx.createLinearGradient(0, -3.5, 0, 3.6);
    irisGrad.addColorStop(0, PALETTE.eyeTop);
    irisGrad.addColorStop(0.52, PALETTE.eyeMid);
    irisGrad.addColorStop(1, PALETTE.eyeBottom);

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(lookX * 0.55, 0.25, 2.65, 3.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 深海瞳孔
    ctx.fillStyle = PALETTE.eyePupil;
    ctx.beginPath();
    ctx.ellipse(lookX * 0.65, 0.15, 1.25, 1.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // 底部青蓝反光月牙
    ctx.fillStyle = '#A5F3FC';
    ctx.beginPath();
    ctx.ellipse(lookX * 0.45, 2.1, 1.45, 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // 主大高光点 + 次星芒小高光
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-0.95 + lookX * 0.3, -1.45, 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(1.05 + lookX * 0.3, 1.2, 0.52, 0, Math.PI * 2);
    ctx.fill();

    // 精致上睫毛描边
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0.2, 3.55, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 庆祝 / 技能附带气泡装饰
   */
  function drawWaterBubbles(ctx, time, intensity) {
    if (intensity <= 0) return;
    ctx.save();
    for (var i = 0; i < 4; i++) {
      var phase = (time * 1.8 + i * 0.63) % 1;
      var bx = (i % 2 === 0 ? -1 : 1) * (10 + i * 2.4) + Math.sin(time * 4 + i) * 2.2;
      var by = -14 - phase * 28;
      var br = (1.6 + (i % 3) * 0.55) * (1 - phase * 0.3);
      ctx.globalAlpha = (1 - phase) * 0.85 * intensity;
      ctx.strokeStyle = PALETTE.bowSky;
      ctx.lineWidth = 1.0;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bx - br * 0.35, by - br * 0.35, br * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 精细程序化 Q 版绘制主入口（全程零模糊阴影，手绘 1.5px 深色描边）
   */
  function customDraw(ctx, player, anim, helpers) {
    if (!ctx || !player || !isFinite(player.x) || !isFinite(player.y)) return;

    var info = normalizeDrawArgs(player, anim, helpers);
    syncRenderTimers(player, info.time);

    // 1. 脚下队伍辨识圈（蓝/红队）与贴地水花环特效
    drawUnderfootTeamRing(ctx, player, info.isControlled, info.helpers);
    drawWaveTailGroundVfx(ctx, player);

    var cosF = Math.cos(info.facing);
    var sideSign = cosF >= 0 ? 1 : -1;
    var isRunning = info.animState === 'run' || info.speed > 20;
    var isKicking = info.animState === 'kick';
    var isTackling = info.animState === 'tackle';
    var isTailWhipping = (player._waveTailSwingTimer || 0) > 0;

    var runPhase = isRunning ? info.animTime * 11.5 : info.time * 2.6;
    var runAmp = isRunning ? clamp(info.speed / 230, 0.35, 1) : 0;
    var bobY = isRunning ? -Math.abs(Math.sin(runPhase)) * 1.9 * runAmp : Math.sin(info.time * 3.0) * 0.55;
    var stride = isRunning ? Math.sin(runPhase) * 4.4 * runAmp : 0;
    var hairSway = Math.sin(runPhase - 0.5) * (isRunning ? 1.8 * runAmp : 0.45);
    var tailSway = isTailWhipping
      ? Math.sin((player._waveTailSwingTimer || 0) * 28) * 0.72
      : Math.sin(runPhase * 0.9) * (isRunning ? 0.34 * runAmp : 0.14);

    ctx.save();
    ctx.translate(0, bobY);
    ctx.scale(sideSign * WIDTH_SCALE, 1);

    // 轻微跑动/铲球前倾
    if (isTackling) {
      ctx.rotate(0.24);
    } else if (isRunning) {
      ctx.rotate(0.05 * runAmp);
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ==================== 2. 身后蓝青色可爱小鱼尾 ====================
    ctx.save();
    ctx.translate(-5.5, -13.2);
    ctx.rotate(-0.18 + tailSway);

    var tailGrad = ctx.createLinearGradient(0, 0, -13, -3);
    tailGrad.addColorStop(0, PALETTE.tailTop);
    tailGrad.addColorStop(0.6, PALETTE.bowSky);
    tailGrad.addColorStop(1, PALETTE.tailTip);

    ctx.fillStyle = tailGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;

    // 鱼尾柄 + 可爱双叉圆润尾鳍
    ctx.beginPath();
    ctx.moveTo(1.2, -1.6);
    ctx.quadraticCurveTo(-4.8, -2.5, -8.2, -1.6);
    ctx.quadraticCurveTo(-11.4, -6.2, -14.2, -5.2);
    ctx.quadraticCurveTo(-13.8, -1.6, -10.8, 0.2);
    ctx.quadraticCurveTo(-13.8, 2.0, -13.6, 5.2);
    ctx.quadraticCurveTo(-10.6, 5.8, -8.0, 1.8);
    ctx.quadraticCurveTo(-4.4, 2.4, 1.2, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 尾鳍柔和青白高光线
    ctx.strokeStyle = PALETTE.laceWhite;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-8.8, -0.4);
    ctx.lineTo(-12.3, -3.3);
    ctx.moveTo(-8.8, 0.6);
    ctx.lineTo(-12.0, 3.2);
    ctx.stroke();
    ctx.restore();

    // ==================== 3. 蓬松深海蓝渐变至青绿长卷发（后层） ====================
    ctx.save();
    var backHairGrad = ctx.createLinearGradient(0, -40, 0, -11);
    backHairGrad.addColorStop(0, PALETTE.hairTop);
    backHairGrad.addColorStop(0.55, PALETTE.hairMid);
    backHairGrad.addColorStop(1, PALETTE.hairTip);

    ctx.fillStyle = backHairGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-9.5, -36);
    ctx.bezierCurveTo(-15.6, -32, -16.8 + hairSway * 0.6, -21, -14.2 + hairSway, -14.2);
    // 底部蓬松卷发波浪发尾
    ctx.quadraticCurveTo(-11.6 + hairSway, -11.5, -8.2 + hairSway * 0.7, -13.6);
    ctx.quadraticCurveTo(-4.2 + hairSway * 0.4, -11.2, 0 + hairSway * 0.3, -13.2);
    ctx.quadraticCurveTo(4.6 + hairSway * 0.4, -11.2, 8.6 + hairSway * 0.6, -13.5);
    ctx.quadraticCurveTo(12.2 + hairSway * 0.8, -11.6, 13.8 + hairSway * 0.7, -14.8);
    ctx.bezierCurveTo(15.8 + hairSway * 0.4, -22, 14.5, -32, 9.2, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 颈后暗蓝阴影层（增强立体层次）
    ctx.fillStyle = PALETTE.hairShadow;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0, -21.5, 9.2, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // ==================== 4. 双腿：纯白过膝袜 + 深蓝玛丽珍小皮鞋 ====================
    var leftLegX = -3.0 - stride * 0.55;
    var rightLegX = 3.0 + stride * 0.55 + (isKicking ? 3.2 : 0);
    var leftFootY = isRunning ? Math.min(0, Math.sin(runPhase) * 2.2 * runAmp) : 0;
    var rightFootY = isKicking ? -2.2 : (isRunning ? Math.min(0, -Math.sin(runPhase) * 2.2 * runAmp) : 0);

    function drawLegAndMaryJane(hipX, footX, footY) {
      ctx.save();
      // 纯白过膝袜腿部
      ctx.fillStyle = PALETTE.laceWhite;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hipX - 2.1, -9.5);
      ctx.lineTo(footX - 1.9, footY - 2.4);
      ctx.lineTo(footX + 2.0, footY - 2.4);
      ctx.lineTo(hipX + 2.1, -9.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 袜口淡蓝细线
      ctx.strokeStyle = PALETTE.laceShade;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(hipX - 1.7, -8.3);
      ctx.lineTo(hipX + 1.7, -8.3);
      ctx.stroke();

      // 深蓝玛丽珍小皮鞋
      ctx.fillStyle = PALETTE.shoeNavy;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(footX + 0.8, footY - 1.5, 3.2, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 玛丽珍脚背一字搭扣带 + 小金扣
      ctx.strokeStyle = PALETTE.shoeDark;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(footX - 1.1, footY - 2.4);
      ctx.lineTo(footX + 2.2, footY - 2.2);
      ctx.stroke();

      ctx.fillStyle = PALETTE.goldTrim;
      ctx.beginPath();
      ctx.arc(footX + 1.4, footY - 2.25, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawLegAndMaryJane(-2.8, leftLegX, leftFootY);
    drawLegAndMaryJane(2.8, rightLegX, rightFootY);

    // ==================== 5. 后侧手臂 ====================
    ctx.save();
    var armSwing = isRunning ? Math.sin(runPhase) * 0.45 * runAmp : Math.sin(info.time * 2.5) * 0.08;
    ctx.translate(-6.4, -19.2);
    ctx.rotate(info.isCelebration ? -2.25 : (0.32 - armSwing));
    // 深藏蓝泡泡袖 + 白蕾丝袖口
    ctx.fillStyle = PALETTE.dressNavy;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 2.4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 小手臂与圆润小手
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(0, 5.2, 1.65, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 庆祝比耶 ✌️
    if (info.isCelebration) {
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.5, 6.8);
      ctx.lineTo(-1.3, 9.0);
      ctx.moveTo(0.5, 6.8);
      ctx.lineTo(1.2, 9.0);
      ctx.stroke();
    }
    ctx.restore();

    // ==================== 6. 深藏蓝金边白蕾丝女仆连衣裙 ====================
    ctx.save();
    var skirtSway = hairSway * 0.45;

    // 底层纯白蕾丝荷叶裙边（露在深藏蓝裙摆下方）
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9.6 + skirtSway, -9.8);
    ctx.quadraticCurveTo(-7.2 + skirtSway, -6.4, -4.8 + skirtSway * 0.7, -8.5);
    ctx.quadraticCurveTo(-2.4 + skirtSway * 0.4, -6.2, 0 + skirtSway * 0.2, -8.4);
    ctx.quadraticCurveTo(2.4 + skirtSway * 0.2, -6.2, 4.8 + skirtSway * 0.4, -8.5);
    ctx.quadraticCurveTo(7.4 + skirtSway * 0.7, -6.4, 9.6 + skirtSway, -9.8);
    ctx.lineTo(7.6, -13.0);
    ctx.lineTo(-7.6, -13.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 主体深藏蓝女仆裙身（#23385D）
    ctx.fillStyle = PALETTE.dressNavy;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.8, -21.2);
    ctx.lineTo(5.8, -21.2);
    ctx.quadraticCurveTo(7.4, -15.5, 9.8 + skirtSway, -9.6);
    ctx.quadraticCurveTo(0 + skirtSway * 0.3, -8.0, -9.8 + skirtSway, -9.6);
    ctx.quadraticCurveTo(-7.4, -15.5, -5.8, -21.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 金色裙摆镶边（#EAB308）
    ctx.strokeStyle = PALETTE.goldTrim;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(-8.8 + skirtSway * 0.85, -10.8);
    ctx.quadraticCurveTo(0 + skirtSway * 0.3, -9.3, 8.8 + skirtSway * 0.85, -10.8);
    ctx.stroke();

    // 纯白蕾丝围裙（正中留出大面积清晰展示蓝色小鲸鱼）
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-4.3, -18.2);
    ctx.lineTo(4.3, -18.2);
    ctx.quadraticCurveTo(5.8, -14.2, 6.2 + skirtSway * 0.55, -10.0);
    // 围裙荷叶底边
    ctx.quadraticCurveTo(3.2 + skirtSway * 0.35, -8.6, 0 + skirtSway * 0.25, -9.7);
    ctx.quadraticCurveTo(-3.2 + skirtSway * 0.25, -8.6, -6.2 + skirtSway * 0.55, -10.0);
    ctx.quadraticCurveTo(-5.8, -14.2, -4.3, -18.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 围裙腰带金细边
    ctx.strokeStyle = PALETTE.goldTrim;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-4.5, -17.6);
    ctx.lineTo(4.5, -17.6);
    ctx.stroke();

    // 围裙正中醒目蓝色圆润小鲸鱼图案！
    drawApronLittleWhale(ctx, skirtSway * 0.3, -13.4);

    // 白色女仆小翻领
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-5.2, -21.2);
    ctx.quadraticCurveTo(-2.8, -18.4, 0, -20.2);
    ctx.quadraticCurveTo(2.8, -18.4, 5.2, -21.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 领口深蓝蝴蝶结 + 金色中心结
    ctx.fillStyle = PALETTE.dressBow;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-2.3, -19.5, 2.2, 1.3, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(2.3, -19.5, 2.2, 1.3, -0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.goldTrim;
    ctx.beginPath();
    ctx.arc(0, -19.5, 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // ==================== 7. 前侧手臂 ====================
    ctx.save();
    ctx.translate(6.4, -19.2);
    ctx.rotate(info.isCelebration ? 2.25 : (-0.32 + armSwing));
    ctx.fillStyle = PALETTE.dressNavy;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 2.4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 白蕾丝袖口
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.beginPath();
    ctx.ellipse(0, 3.6, 2.1, 1.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 小手臂与圆润小手
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 1.65, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 庆祝双比耶 ✌️
    if (info.isCelebration) {
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.5, 7.1);
      ctx.lineTo(-1.3, 9.2);
      ctx.moveTo(0.5, 7.1);
      ctx.lineTo(1.2, 9.2);
      ctx.stroke();
    }
    ctx.restore();

    // ==================== 8. Q 版大头（总高严格控制在 ~42.5px） ====================
    ctx.save();
    var headCenterY = -31.8;

    // 脸庞基础椭圆
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0.3, headCenterY, 10.6, 10.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 脸颊软萌粉嫩腮红
    ctx.fillStyle = PALETTE.blush;
    ctx.beginPath();
    ctx.ellipse(-5.3, headCenterY + 3.2, 2.35, 1.25, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6.1, headCenterY + 3.2, 2.35, 1.25, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // 超大闪亮海洋蓝二次元大眼
    var lookOffset = 0.65;
    drawAnimeEye(ctx, -3.7, headCenterY + 0.2, lookOffset, info.isCelebration);
    drawAnimeEye(ctx, 4.7, headCenterY + 0.2, lookOffset, info.isCelebration);

    // 开心元气笑脸（开口笑）
    ctx.save();
    ctx.translate(0.5, headCenterY + 4.4);
    ctx.fillStyle = PALETTE.mouthInner;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-2.4, -0.2);
    ctx.quadraticCurveTo(0, 0.4, 2.4, -0.2);
    ctx.quadraticCurveTo(2.1, 3.0, 0, 3.0);
    ctx.quadraticCurveTo(-2.1, 3.0, -2.4, -0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 小粉舌头点缀
    ctx.fillStyle = PALETTE.mouthTongue;
    ctx.beginPath();
    ctx.ellipse(0, 1.85, 1.25, 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // ==================== 9. 深海蓝渐变至青绿蓬松刘海与鬓角 ====================
    var frontHairGrad = ctx.createLinearGradient(0, -42.6, 0, -21.5);
    frontHairGrad.addColorStop(0, PALETTE.hairTop);
    frontHairGrad.addColorStop(0.58, PALETTE.hairHighlight);
    frontHairGrad.addColorStop(1, PALETTE.hairTip);

    ctx.fillStyle = frontHairGrad;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    // 顶部发冠（y ≈ -42.5）
    ctx.moveTo(-10.8, -33.2);
    ctx.bezierCurveTo(-11.4, -40.2, -5.8, -42.6, 0.2, -42.6);
    ctx.bezierCurveTo(6.2, -42.6, 11.4, -40.2, 11.2, -33.0);
    // 右侧青绿长鬓角
    ctx.quadraticCurveTo(12.6 + hairSway * 0.3, -27.2, 10.2 + hairSway * 0.45, -22.2);
    ctx.quadraticCurveTo(8.3, -25.2, 8.4, -30.8);
    // 蓬松层次感齐斜刘海
    ctx.lineTo(6.6, -34.6);
    ctx.quadraticCurveTo(5.2, -30.5, 3.4, -32.2);
    ctx.lineTo(1.8, -35.2);
    ctx.quadraticCurveTo(0.2, -30.2, -1.6, -32.4);
    ctx.lineTo(-3.2, -35.0);
    ctx.quadraticCurveTo(-5.2, -30.4, -7.0, -32.2);
    ctx.lineTo(-8.2, -30.5);
    // 左侧青绿长鬓角
    ctx.quadraticCurveTo(-8.4, -25.2, -10.4 + hairSway * 0.45, -22.4);
    ctx.quadraticCurveTo(-12.8 + hairSway * 0.3, -27.2, -10.8, -33.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 天使光环般的水润蓝发高光弧
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0.2, -34.8, 6.2, Math.PI * 1.18, Math.PI * 1.46);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.2, -34.8, 6.2, Math.PI * 1.56, Math.PI * 1.82);
    ctx.stroke();

    // ==================== 10. 白色蕾丝荷叶边女仆发带 ====================
    ctx.fillStyle = PALETTE.laceWhite;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    // 荷叶边蕾丝弧冠
    ctx.moveTo(-9.6, -36.8);
    ctx.quadraticCurveTo(-8.2, -41.4, -5.6, -40.8);
    ctx.quadraticCurveTo(-4.0, -44.2, -1.4, -42.4);
    ctx.quadraticCurveTo(0.2, -45.0, 2.0, -42.4);
    ctx.quadraticCurveTo(4.6, -44.0, 6.0, -40.8);
    ctx.quadraticCurveTo(8.5, -41.2, 9.8, -36.8);
    // 内弧贴合头顶
    ctx.quadraticCurveTo(0.2, -40.8, -9.6, -36.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 发带内部浅蓝蕾丝细纹
    ctx.strokeStyle = PALETTE.laceShade;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-7.2, -38.6);
    ctx.quadraticCurveTo(0.2, -42.0, 7.4, -38.6);
    ctx.stroke();

    // 两侧天蓝蝴蝶结 + 蓝白小鱼鳍耳饰
    drawHeadSideOrnament(ctx, -9.4, -36.2, -1, hairSway * 0.25);
    drawHeadSideOrnament(ctx, 9.6, -36.2, 1, hairSway * 0.25);

    // ==================== 11. 头顶蓝色弯曲呆毛 ====================
    var ahogeSway = Math.sin(runPhase * 1.1) * (isRunning ? 1.4 : 0.45);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0.2, -42.4);
    ctx.bezierCurveTo(-1.2 + ahogeSway * 0.4, -46.8, 3.8 + ahogeSway, -48.6, 5.2 + ahogeSway, -45.8);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.hairTop;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(0.2, -42.4);
    ctx.bezierCurveTo(-1.2 + ahogeSway * 0.4, -46.8, 3.8 + ahogeSway, -48.6, 5.2 + ahogeSway, -45.8);
    ctx.stroke();

    ctx.restore(); // end head

    // 庆祝或技能释放后的灵动气泡
    if (info.isCelebration || (player._waveTailVfxTimer || 0) > 0) {
      drawWaterBubbles(ctx, info.time, info.isCelebration ? 1 : 0.85);
    }

    ctx.restore(); // end player local transform
  }

  var waveTailSkill = createWaveTailSkill();

  var spec = {
    id: 'big_fat_fish',
    name: '大肥鱼',
    codeName: 'Big Fat Fish',
    faction: 'B',
    role: 'FW',
    heightCm: HEIGHT_CM,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: COLLISION_RADIUS,
    stats: {
      speed: 85,
      shoot: 80,
      pass: 86,
      dribble: 91,
      defense: 66,
      stamina: 78
    },
    visual: {
      skinColor: PALETTE.skin,
      hairStyle: 'long_wavy_gradient',
      hairColor: PALETTE.hairTop,
      hairTipColor: PALETTE.hairTip,
      jerseyPrimary: PALETTE.dressNavy,
      jerseySecondary: PALETTE.laceWhite,
      shortsColor: PALETTE.dressNavy,
      socksColor: PALETTE.laceWhite,
      socksTrim: PALETTE.laceShade,
      bootsColor: PALETTE.shoeNavy,
      bootsAccent: PALETTE.goldTrim,
      numberColor: PALETTE.laceWhite,
      number: 5,
      heightCm: HEIGHT_CM,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      radius: COLLISION_RADIUS,
      accessories: [
        'ahoge',
        'lace_maid_headband',
        'sky_blue_bows',
        'fish_fin_ear_ornaments',
        'whale_apron',
        'fish_tail'
      ],
      customDraw: customDraw
    },
    starSkill: waveTailSkill,
    createStarSkill: createWaveTailSkill,
    skills: {
      skill1: null,
      skill2: waveTailSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
