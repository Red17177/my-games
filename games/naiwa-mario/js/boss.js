(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var TILE = 36;
  var DEFAULT_VIEW_W = 960;
  var DEFAULT_VIEW_H = 540;
  var DEFAULT_LEFT = 36;
  var DEFAULT_RIGHT = 924;
  var DEFAULT_FLOOR_Y = 13 * TILE; // 468
  var GRAVITY = 1480;

  var BOSS_MAX_HP = 12;
  var PHASE2_HP_THRESHOLD = 6;
  var PHASE2_COOLDOWN_SCALE = 0.8; // 二阶段出招间隔缩短 20%

  var RELIC_FIRST_DELAY = 2.5;
  var RELIC_RESPAWN_DELAY = 6.5;
  var RELIC_INVINCIBLE_DURATION = 6.5;

  var HURT_INVULN_DURATION = 0.35;
  var DEFEAT_ANIM_DURATION = 1.2;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rectsOverlap(a, b, pad) {
    var p = pad || 0;
    return (
      a.x - p < b.x + b.w &&
      a.x + a.w + p > b.x &&
      a.y - p < b.y + b.h &&
      a.y + a.h + p > b.y
    );
  }

  function resolveCamera(camera) {
    if (typeof camera === 'number' && !isNaN(camera)) {
      return { x: camera, y: 0, w: DEFAULT_VIEW_W, h: DEFAULT_VIEW_H };
    }
    if (camera && typeof camera === 'object') {
      var cx = typeof camera.x === 'number' ? camera.x : (typeof camera.camX === 'number' ? camera.camX : 0);
      var cy = typeof camera.y === 'number' ? camera.y : (typeof camera.camY === 'number' ? camera.camY : 0);
      var cw = typeof camera.w === 'number' ? camera.w : (typeof camera.width === 'number' ? camera.width : (typeof camera.viewW === 'number' ? camera.viewW : DEFAULT_VIEW_W));
      var ch = typeof camera.h === 'number' ? camera.h : (typeof camera.height === 'number' ? camera.height : (typeof camera.viewH === 'number' ? camera.viewH : DEFAULT_VIEW_H));
      return { x: cx, y: cy, w: cw, h: ch };
    }
    return { x: 0, y: 0, w: DEFAULT_VIEW_W, h: DEFAULT_VIEW_H };
  }

  function extractRect(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (typeof obj.x === 'number' && typeof obj.y === 'number') {
      return {
        x: obj.x,
        y: obj.y,
        w: typeof obj.w === 'number' ? obj.w : (typeof obj.width === 'number' ? obj.width : 28),
        h: typeof obj.h === 'number' ? obj.h : (typeof obj.height === 'number' ? obj.height : 42)
      };
    }
    return null;
  }

  function isPlayerLaughInvincible(playerState, internalInvincibleTimer) {
    if (internalInvincibleTimer > 0) return true;
    if (!playerState || typeof playerState !== 'object') return false;
    if (playerState.isInvincible === true) return true;
    if (playerState.laughInvincible === true) return true;
    if (playerState.starInvincible === true) return true;
    if (playerState.bossInvincible === true) return true;
    if (typeof playerState.laughInvincibleTimer === 'number' && playerState.laughInvincibleTimer > 0) return true;
    if (typeof playerState.starTimer === 'number' && playerState.starTimer > 0) return true;
    return false;
  }

  function traceRoundRect(ctx, x, y, w, h, r) {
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

  function buildDefaultPlatforms(left, right, floorY) {
    var centerX = (left + right) * 0.5;
    var sideW = 4 * TILE; // 144
    var midW = 5 * TILE;  // 180
    var sideMargin = 2 * TILE; // 72
    var lowY = floorY - Math.round(3.5 * TILE); // 342
    var highY = floorY - Math.round(6.3 * TILE); // 241

    return [
      {
        x: Math.round(left + sideMargin),
        y: lowY,
        w: sideW,
        h: 20,
        id: 'arena_plat_left'
      },
      {
        x: Math.round(right - sideMargin - sideW),
        y: lowY,
        w: sideW,
        h: 20,
        id: 'arena_plat_right'
      },
      {
        x: Math.round(centerX - midW * 0.5),
        y: highY,
        w: midW,
        h: 20,
        id: 'arena_plat_center'
      }
    ];
  }

  function playSfx(methodName, arg) {
    if (NM.Audio && typeof NM.Audio[methodName] === 'function') {
      try {
        NM.Audio[methodName](arg);
      } catch (e) {}
    }
  }

  function playLaugh(opts) {
    if (global.NaiwaLaughAudio && typeof global.NaiwaLaughAudio.play === 'function') {
      try {
        global.NaiwaLaughAudio.play(opts);
      } catch (e) {}
    }
  }

  // =========================================================================
  // 第 7 关终极 Boss：暗黑铁甲奶魔王
  // =========================================================================
  function BossEncounter(arenaConfig) {
    var cfg = arenaConfig || {};
    this.left = typeof cfg.left === 'number' ? cfg.left : DEFAULT_LEFT;
    this.right = typeof cfg.right === 'number' ? cfg.right : DEFAULT_RIGHT;
    if (this.right - this.left < 320) {
      this.right = this.left + 888;
    }
    this.floorY = typeof cfg.floorY === 'number' ? cfg.floorY : DEFAULT_FLOOR_Y;

    if (Array.isArray(cfg.platforms) && cfg.platforms.length > 0) {
      this.platforms = [];
      for (var i = 0; i < cfg.platforms.length; i++) {
        var p = cfg.platforms[i];
        if (!p) continue;
        this.platforms.push({
          x: p.x,
          y: p.y,
          w: p.w || 4 * TILE,
          h: p.h || 20,
          id: p.id || ('arena_plat_' + i)
        });
      }
      this.autoGeneratedPlatforms = false;
    } else {
      this.platforms = buildDefaultPlatforms(this.left, this.right, this.floorY);
      this.autoGeneratedPlatforms = true;
    }
    this.shouldDrawPlatforms = cfg.drawPlatforms !== undefined ? !!cfg.drawPlatforms : this.autoGeneratedPlatforms;

    // Boss 尺寸与初始站位
    this.w = 92;
    this.h = 104;
    var initCenterX = typeof cfg.bossX === 'number' ? cfg.bossX : (this.right - 150);
    this.x = clamp(initCenterX - this.w * 0.5, this.left + 12, this.right - this.w - 12);
    this.y = this.floorY - this.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1; // -1 = 左, 1 = 右
    this.onGround = true;

    // 生命值与双阶段状态
    this.name = '暗黑铁甲奶魔王';
    this.maxHp = BOSS_MAX_HP;
    this.hp = BOSS_MAX_HP;
    this.phase = 1;
    this.enraged = false;

    // 计时与受击反馈
    this.timeSec = 0;
    this.battleTimer = 0;
    this.hurtInvulnTimer = 0;
    this.hitFlashTimer = 0;
    this.armorSparkTimer = 0;
    this.blockedHintCooldown = 0;
    this.playerHitCooldown = 0;

    // 视觉果冻形变
    this.scaleX = 1;
    this.scaleY = 1;
    this.walkCycle = 0;

    // 状态机：'intro' | 'idle' | 'jump_windup' | 'jump_air' | 'jump_land' | 'charge_windup' | 'charge_rush' | 'charge_stun' | 'volley_windup' | 'volley_fire' | 'enrage_roar' | 'defeat_anim' | 'defeated'
    this.state = 'intro';
    this.stateTimer = 0.65;
    this.moveHistory = [];
    this.volleyCountToggle = 0;

    // 招式专属数据
    this.jumpTargetX = this.x + this.w * 0.5;
    this.jumpsRemaining = 0;
    this.chargeDir = -1;
    this.chargeAfterimages = [];
    this.lightningBolts = [];
    this.lightningTimer = 0;

    // 投射物与冲击波
    this.shockwaves = [];
    this.fireballs = [];

    // 狂笑圣物无敌道具系统
    this.relic = null;
    this.firstRelicSpawned = false;
    this.relicRespawnTimer = 0;
    this.invincibleRemaining = 0;
    this.invincibleMax = RELIC_INVINCIBLE_DURATION;
    this.wasPlayerInvincible = false;

    // 退场喜剧爆裂动画数据
    this.defeatTimer = 0;
    this.defeatExplosionTick = 0;
    this.defeatedCallbackFired = false;
    this.crownFly = null;
    this.armorShards = [];

    // 局部粒子与飘字
    this.particles = [];
    this.floatingTexts = [];
  }

  BossEncounter.prototype.getCooldownScale = function () {
    return this.phase >= 2 ? PHASE2_COOLDOWN_SCALE : 1.0;
  };

  BossEncounter.prototype.getCenterX = function () {
    return this.x + this.w * 0.5;
  };

  BossEncounter.prototype.getCenterY = function () {
    return this.y + this.h * 0.5;
  };

  BossEncounter.prototype.getHitbox = function () {
    return {
      x: this.x + 6,
      y: this.y + 8,
      w: this.w - 12,
      h: this.h - 8
    };
  };

  BossEncounter.prototype.getPlatforms = function () {
    return this.platforms;
  };

  BossEncounter.prototype.isDefeated = function () {
    return this.hp <= 0;
  };

  BossEncounter.prototype.getHudState = function () {
    var ratio = this.maxHp > 0 ? clamp(this.hp / this.maxHp, 0, 1) : 0;
    var invRatio = this.invincibleMax > 0 ? clamp(this.invincibleRemaining / this.invincibleMax, 0, 1) : 0;
    return {
      visible: this.state !== 'defeated',
      name: this.name,
      hp: this.hp,
      maxHp: this.maxHp,
      hpRatio: ratio,
      hpPercent: Math.round(ratio * 100),
      phase: this.phase,
      enraged: this.phase >= 2,
      phaseLabel: this.phase >= 2 ? '🔥 二阶段·狂暴' : '一阶段·铁甲',
      state: this.state,
      stunned: this.state === 'charge_stun',
      defeated: this.hp <= 0,
      isInvincible: this.invincibleRemaining > 0,
      invincibleRemaining: Math.max(0, this.invincibleRemaining),
      invincibleMax: this.invincibleMax,
      invincibleRatio: invRatio,
      relicActive: !!(this.relic && !this.relic.collected)
    };
  };

  BossEncounter.prototype._spawnParticles = function (x, y, count, colors, speedMin, speedMax, sizeMin, sizeMax, grav) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color: colors[i % colors.length],
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        gravity: grav != null ? grav : 620
      });
    }
  };

  BossEncounter.prototype._spawnText = function (x, y, text, color) {
    this.floatingTexts.push({
      x: x,
      y: y,
      vy: -56,
      text: text,
      color: color || '#ffd53d',
      life: 1.05,
      maxLife: 1.05
    });
  };

  BossEncounter.prototype._triggerShake = function (callbacks, amount) {
    if (callbacks && typeof callbacks.onScreenShake === 'function') {
      try {
        callbacks.onScreenShake(amount);
      } catch (e) {}
    }
  };

  // =========================================================================
  // 破防与受伤判定接口：tryDamageByPlayer(attackType, playerState)
  // =========================================================================
  BossEncounter.prototype.tryDamageByPlayer = function (attackType, playerState, callbacks) {
    if (this.hp <= 0 || this.state === 'defeat_anim' || this.state === 'defeated') {
      return { damaged: false, blocked: false, defeated: true };
    }

    var pRect = extractRect(playerState);
    if (pRect && !rectsOverlap(this.getHitbox(), pRect, 8)) {
      return { damaged: false, blocked: false };
    }

    var invincible = isPlayerLaughInvincible(playerState, this.invincibleRemaining);

    // 1. 未处于无敌态：暗黑铁甲完美格挡，冒火花与破防提示
    if (!invincible) {
      this.armorSparkTimer = 0.28;
      var sparkX = pRect ? (pRect.x + pRect.w * 0.5 + this.getCenterX()) * 0.5 : this.getCenterX();
      var sparkY = pRect ? pRect.y + pRect.h * 0.45 : this.getCenterY();
      this._spawnParticles(sparkX, sparkY, 10, ['#fbbf24', '#f97316', '#e2e8f0', '#a855f7'], 90, 260, 2.5, 5, 420);

      if (this.blockedHintCooldown <= 0) {
        this.blockedHintCooldown = 0.65;
        this._spawnText(this.getCenterX(), this.y - 16, '吃狂笑圣物破防！', '#fde047');
        playSfx('playBump');
      }
      return { damaged: false, blocked: true };
    }

    // 2. 处于无敌狂笑态：仅 'dash'（撞）或 'pound'（坠，兼容 'slam'）可造成破防伤害
    var normalizedType = attackType === 'slam' ? 'pound' : attackType;
    if (normalizedType !== 'dash' && normalizedType !== 'pound') {
      return { damaged: false, blocked: false };
    }

    // 3. Boss 受击后 0.35s 无敌帧保护
    if (this.hurtInvulnTimer > 0) {
      return { damaged: false, blocked: false, invuln: true };
    }

    var dmg = normalizedType === 'pound' ? 2 : 1;
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtInvulnTimer = HURT_INVULN_DURATION;
    this.hitFlashTimer = 0.22;

    var playerCenterX = pRect ? pRect.x + pRect.w * 0.5 : (this.getCenterX() + this.facing * 40);
    var knockDir = this.getCenterX() >= playerCenterX ? 1 : -1;

    // 击退与果冻受击形变（冲锋或空中时保留安全速度，不穿墙）
    if (this.state !== 'jump_air') {
      this.vx = knockDir * (dmg === 2 ? 280 : 210);
      if (this.onGround) {
        this.vy = -170;
        this.onGround = false;
      }
    }
    this.scaleX = dmg === 2 ? 1.36 : 1.24;
    this.scaleY = dmg === 2 ? 0.68 : 0.78;

    this._spawnParticles(
      this.getCenterX(),
      this.getCenterY(),
      dmg === 2 ? 22 : 14,
      ['#ffffff', '#fde047', '#c084fc', '#fb7185', '#38bdf8'],
      130,
      360,
      3,
      7,
      540
    );
    this._spawnText(
      this.getCenterX(),
      this.y - 22,
      dmg === 2 ? '重击破防 -2!' : '狂笑撞击 -1!',
      dmg === 2 ? '#fb7185' : '#fde047'
    );

    playSfx('playBreakBrick');
    playSfx('playDuang', dmg === 2 ? 0.85 : 1.15);
    this._triggerShake(callbacks, dmg === 2 ? 12 : 8);

    var defeated = this.hp <= 0;

    if (callbacks && typeof callbacks.onBossDamaged === 'function') {
      try {
        callbacks.onBossDamaged({
          dmg: dmg,
          attackType: normalizedType,
          hp: this.hp,
          maxHp: this.maxHp,
          phase: this.phase,
          defeated: defeated
        });
      } catch (e) {}
    }

    if (defeated) {
      this._enterDefeatAnimation(knockDir, callbacks);
    } else if (this.hp <= PHASE2_HP_THRESHOLD && this.phase === 1) {
      this._enterPhase2(callbacks);
    }

    return {
      damaged: true,
      dmg: dmg,
      defeated: defeated,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase
    };
  };

  BossEncounter.prototype._enterPhase2 = function (callbacks) {
    this.phase = 2;
    this.enraged = true;
    this.state = 'enrage_roar';
    this.stateTimer = 0.95;
    this.vx = 0;
    this.shockwaves = [];
    this.scaleX = 1.28;
    this.scaleY = 0.76;

    this._spawnParticles(
      this.getCenterX(),
      this.getCenterY(),
      28,
      ['#ef4444', '#f97316', '#facc15', '#7f1d1d'],
      140,
      380,
      3.5,
      7.5,
      360
    );
    this._spawnText(this.getCenterX(), this.y - 34, '🔥 二阶段·暗红狂暴！', '#ff4d6d');
    playSfx('playSlam');
    this._triggerShake(callbacks, 11);

    if (callbacks && typeof callbacks.onPhaseChange === 'function') {
      try {
        callbacks.onPhaseChange(2);
      } catch (e) {}
    }
  };

  BossEncounter.prototype._enterDefeatAnimation = function (knockDir, callbacks) {
    this.state = 'defeat_anim';
    this.defeatTimer = DEFEAT_ANIM_DURATION;
    this.defeatExplosionTick = 0;
    this.vx = (knockDir || 1) * 90;
    this.vy = -260;
    this.onGround = false;
    this.shockwaves = [];
    this.fireballs = [];

    var cx = this.getCenterX();
    var topY = this.y + 8;

    // 皇冠弹飞
    this.crownFly = {
      x: cx,
      y: topY,
      vx: (knockDir || 1) * 145,
      vy: -540,
      rot: 0,
      vRot: (knockDir || 1) * 9.5
    };

    // 暗黑铁甲四散飞出
    var shardSpecs = [
      { label: 'pauldronL', dx: -34, dy: 28, vx: -260, vy: -420, vRot: -8, w: 26, h: 22, color: '#312549' },
      { label: 'pauldronR', dx: 34, dy: 28, vx: 260, vy: -440, vRot: 8.5, w: 26, h: 22, color: '#312549' },
      { label: 'chestL', dx: -18, dy: 52, vx: -190, vy: -320, vRot: -6, w: 30, h: 34, color: '#1e192e' },
      { label: 'chestR', dx: 18, dy: 52, vx: 205, vy: -340, vRot: 6.5, w: 30, h: 34, color: '#1e192e' },
      { label: 'belt', dx: 0, dy: 76, vx: -95, vy: -270, vRot: 11, w: 46, h: 14, color: '#d97706' },
      { label: 'gauntlet', dx: 26, dy: 64, vx: 310, vy: -290, vRot: -10, w: 20, h: 20, color: '#4c1d95' }
    ];
    this.armorShards = [];
    for (var i = 0; i < shardSpecs.length; i++) {
      var s = shardSpecs[i];
      this.armorShards.push({
        x: cx + s.dx,
        y: this.y + s.dy,
        vx: s.vx,
        vy: s.vy,
        rot: 0,
        vRot: s.vRot,
        w: s.w,
        h: s.h,
        color: s.color
      });
    }

    this._spawnText(cx, this.y - 36, '铠甲碎裂！魔王崩盘！', '#fde047');
    playSfx('playBreakBrick');
    playLaugh({ volume: 0.92 });
    this._triggerShake(callbacks, 13);
  };

  // =========================================================================
  // 招式调度与状态机更新
  // =========================================================================
  BossEncounter.prototype._chooseNextAttack = function (playerState) {
    var pRect = extractRect(playerState);
    var px = pRect ? pRect.x + pRect.w * 0.5 : (this.left + this.right) * 0.5;
    var bx = this.getCenterX();
    var dist = Math.abs(px - bx);

    // 候选池：'jump'（泰山震地跳） | 'charge'（铁甲狂奔冲锋） | 'volley'（暗黑奶球齐射）
    var pool = ['jump', 'charge', 'volley'];
    var last1 = this.moveHistory.length >= 1 ? this.moveHistory[this.moveHistory.length - 1] : null;
    var last2 = this.moveHistory.length >= 2 ? this.moveHistory[this.moveHistory.length - 2] : null;

    var filtered = [];
    for (var i = 0; i < pool.length; i++) {
      var m = pool[i];
      // 禁止连续 3 次同招式；且尽量避免连续 2 次同招式
      if (m === last1 && m === last2) continue;
      if (m === last1 && pool.length > 1) continue;
      filtered.push(m);
    }
    if (filtered.length === 0) filtered = pool;

    // 距离权重微调：远距离偏爱冲锋/齐射，中近距离均衡
    var weighted = [];
    for (var j = 0; j < filtered.length; j++) {
      var cand = filtered[j];
      var weight = 2;
      if (cand === 'charge' && dist > 260) weight = 3;
      if (cand === 'volley' && dist > 220) weight = 3;
      if (cand === 'jump' && dist <= 320) weight = 3;
      for (var w = 0; w < weight; w++) weighted.push(cand);
    }

    var chosen = weighted[Math.floor(Math.random() * weighted.length)];
    this.moveHistory.push(chosen);
    if (this.moveHistory.length > 4) this.moveHistory.shift();

    this.facing = px >= bx ? 1 : -1;

    if (chosen === 'jump') {
      this.jumpsRemaining = this.phase >= 2 ? 2 : 1;
      this._startJumpWindup(px);
    } else if (chosen === 'charge') {
      this._startChargeWindup(px);
    } else {
      this._startVolleyWindup(px);
    }
  };

  BossEncounter.prototype._startJumpWindup = function (targetPlayerX) {
    var halfW = this.w * 0.5;
    this.jumpTargetX = clamp(targetPlayerX, this.left + halfW + 14, this.right - halfW - 14);
    this.facing = this.jumpTargetX >= this.getCenterX() ? 1 : -1;
    this.state = 'jump_windup';
    // 第一次跳严格 0.55s 红光预警；二阶段二连跳的第二跳稍快 0.42s
    var isSecondHop = this.phase >= 2 && this.jumpsRemaining === 1;
    this.stateTimer = isSecondHop ? 0.42 : 0.55;
    this.vx = 0;
    this.scaleX = 1.3;
    this.scaleY = 0.72;
    playSfx('playDuang', 0.72);
  };

  BossEncounter.prototype._launchJump = function () {
    this.state = 'jump_air';
    this.onGround = false;
    var jumpVy = this.phase >= 2 ? -820 : -770;
    var flightTime = (-2 * jumpVy) / GRAVITY;
    var dx = this.jumpTargetX - this.getCenterX();
    this.vx = clamp(dx / Math.max(0.25, flightTime), -540, 540);
    this.vy = jumpVy;
    this.scaleX = 0.78;
    this.scaleY = 1.28;
    this._spawnParticles(this.getCenterX(), this.floorY, 12, ['#94a3b8', '#f97316', '#a855f7'], 70, 220, 3, 6, 480);
    playSfx('playJump');
  };

  BossEncounter.prototype._onJumpLanded = function (callbacks) {
    this.y = this.floorY - this.h;
    this.vy = 0;
    this.vx = 0;
    this.onGround = true;
    this.jumpsRemaining = Math.max(0, this.jumpsRemaining - 1);
    this.scaleX = 1.38;
    this.scaleY = 0.66;

    var cx = this.getCenterX();
    var waveSpeed = this.phase >= 2 ? 360 : 305;

    // 向左右各发射一道低矮熔岩冲击波
    this.shockwaves.push({
      x: cx - 24,
      y: this.floorY - 26,
      w: 38,
      h: 26,
      vx: -waveSpeed,
      dir: -1,
      age: 0,
      alive: true
    });
    this.shockwaves.push({
      x: cx - 14,
      y: this.floorY - 26,
      w: 38,
      h: 26,
      vx: waveSpeed,
      dir: 1,
      age: 0,
      alive: true
    });

    this._spawnParticles(cx, this.floorY - 4, 18, ['#fb923c', '#ef4444', '#facc15', '#7e22ce'], 90, 290, 3, 6.5, 520);
    playSfx('playSlam');
    this._triggerShake(callbacks, 9);

    this.state = 'jump_land';
    this.stateTimer = this.jumpsRemaining > 0 ? 0.22 : 0.34 * this.getCooldownScale();
  };

  BossEncounter.prototype._startChargeWindup = function (targetPlayerX) {
    var bx = this.getCenterX();
    this.chargeDir = targetPlayerX >= bx ? 1 : -1;
    // 若过于贴近目标方向墙壁，则反向朝开阔侧冲锋
    if (this.chargeDir > 0 && this.right - (this.x + this.w) < 90) {
      this.chargeDir = -1;
    } else if (this.chargeDir < 0 && this.x - this.left < 90) {
      this.chargeDir = 1;
    }
    this.facing = this.chargeDir;
    this.state = 'charge_windup';
    this.stateTimer = 0.65; // 地面红色预警线 0.65s
    this.vx = 0;
    this.scaleX = 1.24;
    this.scaleY = 0.78;
    playSfx('playDash');
  };

  BossEncounter.prototype._startChargeRush = function () {
    this.state = 'charge_rush';
    var rushSpeed = this.phase >= 2 ? 730 : 640;
    this.vx = this.chargeDir * rushSpeed;
    this.scaleX = 1.28;
    this.scaleY = 0.76;
    this.chargeAfterimages = [];
    this._spawnParticles(this.getCenterX(), this.floorY - 12, 12, ['#ef4444', '#facc15', '#a855f7'], 80, 240, 3, 6, 360);
    playSfx('playDash');
  };

  BossEncounter.prototype._onChargeHitWall = function (callbacks) {
    this.state = 'charge_stun';
    this.stateTimer = 0.9; // 0.9s 眩晕破绽
    this.vx = -this.chargeDir * 120;
    this.vy = -190;
    this.onGround = false;
    this.scaleX = 0.72;
    this.scaleY = 1.32;

    var wallX = this.chargeDir > 0 ? this.right : this.left;
    this._spawnParticles(wallX, this.getCenterY(), 20, ['#fbbf24', '#ef4444', '#cbd5e1', '#a855f7'], 100, 320, 3, 7, 500);
    this._spawnText(this.getCenterX(), this.y - 20, '💫 撞墙眩晕破绽！', '#fde047');
    playSfx('playBreakBrick');
    this._triggerShake(callbacks, 11);
  };

  BossEncounter.prototype._startVolleyWindup = function (targetPlayerX) {
    this.facing = targetPlayerX >= this.getCenterX() ? 1 : -1;
    this.state = 'volley_windup';
    this.stateTimer = 0.5; // 仰头蓄力 0.5s
    this.vx = 0;
    this.scaleX = 0.88;
    this.scaleY = 1.15;
    playSfx('playSprout');
  };

  BossEncounter.prototype._fireDarkMilkVolley = function () {
    this.state = 'volley_fire';
    this.stateTimer = 0.34 * this.getCooldownScale();
    this.scaleX = 1.22;
    this.scaleY = 0.82;

    // 一阶段 3~4 颗，二阶段 5 颗
    var count;
    if (this.phase >= 2) {
      count = 5;
    } else {
      this.volleyCountToggle = (this.volleyCountToggle + 1) % 2;
      count = this.volleyCountToggle === 0 ? 4 : 3;
    }

    var mouthX = this.getCenterX() + this.facing * 32;
    var mouthY = this.y + 34;

    var minVx = 175;
    var maxVx = this.phase >= 2 ? 495 : 445;

    for (var i = 0; i < count; i++) {
      var t = count > 1 ? i / (count - 1) : 0.5;
      var spdX = lerp(minVx, maxVx, t) * this.facing;
      var spdY = -lerp(520, 340, t) - (i % 2 === 1 ? 35 : 0);
      this.fireballs.push({
        x: mouthX,
        y: mouthY,
        vx: spdX,
        vy: spdY,
        r: 14,
        age: 0,
        trail: [],
        alive: true
      });
    }

    this._spawnParticles(mouthX, mouthY, 14, ['#c084fc', '#e879f9', '#fb923c', '#3b0764'], 70, 210, 3, 6, 180);
    playSfx('playDash');
  };

  // =========================================================================
  // 狂笑圣物（无敌道具）生成、飘落与拾取
  // =========================================================================
  BossEncounter.prototype._chooseRelicLandingSpot = function () {
    var bossCx = this.getCenterX();
    var bestX = (this.left + this.right) * 0.5;
    var bestY = this.floorY;
    var bestDist = -1;

    // 优先挑选远离 Boss 的中层跳台
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      var pcx = p.x + p.w * 0.5;
      var d = Math.abs(pcx - bossCx);
      if (d > bestDist) {
        bestDist = d;
        bestX = pcx;
        bestY = p.y;
      }
    }

    // 同时比较远离 Boss 的安全地面区域，确保距离足够充裕
    var safeLeftX = this.left + 84;
    var safeRightX = this.right - 84;
    var groundCandidateX = Math.abs(safeLeftX - bossCx) >= Math.abs(safeRightX - bossCx) ? safeLeftX : safeRightX;
    var groundDist = Math.abs(groundCandidateX - bossCx);

    if (groundDist > bestDist + 90) {
      bestX = groundCandidateX;
      bestY = this.floorY;
    }

    return { x: bestX, y: bestY };
  };

  BossEncounter.prototype._spawnLaughRelic = function () {
    var spot = this._chooseRelicLandingSpot();
    this.relic = {
      anchorX: spot.x,
      x: spot.x,
      y: 26,
      targetY: spot.y - 22,
      w: 32,
      h: 34,
      fallSpeed: 118,
      landed: false,
      age: 0,
      collected: false
    };
    this._spawnParticles(spot.x, 38, 12, ['#fde047', '#facc15', '#ffffff'], 50, 150, 2.5, 5, 120);
    playSfx('playSprout');
  };

  BossEncounter.prototype._updateRelicSystem = function (dt, playerState, callbacks) {
    if (this.hp <= 0 || this.state === 'defeat_anim' || this.state === 'defeated') {
      return;
    }

    // 同步玩家无敌计时
    if (this.invincibleRemaining > 0) {
      this.invincibleRemaining = Math.max(0, this.invincibleRemaining - dt);
    }

    var currentlyInvincible = isPlayerLaughInvincible(playerState, this.invincibleRemaining);

    // 首次掉落：Boss 战开始 2.5s 后
    if (!this.firstRelicSpawned) {
      if (this.battleTimer >= RELIC_FIRST_DELAY && !this.relic) {
        this.firstRelicSpawned = true;
        this._spawnLaughRelic();
      }
    } else if (!this.relic && !currentlyInvincible) {
      // 无敌状态结束且场上无道具时，累计约 6.5s 后再次掉落
      this.relicRespawnTimer += dt;
      if (this.relicRespawnTimer >= RELIC_RESPAWN_DELAY) {
        this.relicRespawnTimer = 0;
        this._spawnLaughRelic();
      }
    } else {
      this.relicRespawnTimer = 0;
    }

    this.wasPlayerInvincible = currentlyInvincible;

    // 更新场上狂笑圣物位置与拾取
    if (this.relic && !this.relic.collected) {
      var r = this.relic;
      r.age += dt;

      if (!r.landed) {
        r.y += r.fallSpeed * dt;
        r.x = r.anchorX + Math.sin(r.age * 3.4) * 14;
        if (r.y >= r.targetY) {
          r.y = r.targetY;
          r.x = r.anchorX;
          r.landed = true;
          this._spawnParticles(r.x, r.y + 16, 8, ['#fde047', '#ffffff'], 40, 120, 2, 4.5, 180);
        }
      } else {
        r.x = r.anchorX;
      }

      var pRect = extractRect(playerState);
      if (pRect && !(playerState && playerState.dead)) {
        var relicBox = {
          x: r.x - r.w * 0.5,
          y: r.y - r.h * 0.5 + (r.landed ? Math.sin(r.age * 4.5) * 4 : 0),
          w: r.w,
          h: r.h
        };
        if (rectsOverlap(pRect, relicBox, 10)) {
          r.collected = true;
          this.relic = null;
          this.relicRespawnTimer = 0;
          this.invincibleRemaining = RELIC_INVINCIBLE_DURATION;
          this.invincibleMax = RELIC_INVINCIBLE_DURATION;

          this._spawnParticles(relicBox.x + 16, relicBox.y + 16, 20, ['#fde047', '#4ade80', '#ffffff', '#facc15'], 90, 260, 3, 6.5, 240);
          this._spawnText(relicBox.x + 16, relicBox.y - 16, '😂 狂笑无敌 6.5s！', '#fde047');
          playSfx('playPowerup');
          playLaugh({ volume: 0.9 });

          if (callbacks && typeof callbacks.onPickupInvincible === 'function') {
            try {
              callbacks.onPickupInvincible(RELIC_INVINCIBLE_DURATION);
            } catch (e) {}
          }
        }
      }
    }
  };

  // =========================================================================
  // 主模拟更新：update(dt, playerState, callbacks)
  // =========================================================================
  BossEncounter.prototype.update = function (dt, playerState, callbacks) {
    var stepDt = clamp(typeof dt === 'number' && !isNaN(dt) ? dt : 0, 0, 0.05);
    if (stepDt <= 0) return;

    this.timeSec += stepDt;

    // 弹性果冻形变回弹
    this.scaleX = lerp(this.scaleX, 1, Math.min(1, stepDt * 12));
    this.scaleY = lerp(this.scaleY, 1, Math.min(1, stepDt * 12));

    if (this.hurtInvulnTimer > 0) this.hurtInvulnTimer = Math.max(0, this.hurtInvulnTimer - stepDt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - stepDt);
    if (this.armorSparkTimer > 0) this.armorSparkTimer = Math.max(0, this.armorSparkTimer - stepDt);
    if (this.blockedHintCooldown > 0) this.blockedHintCooldown = Math.max(0, this.blockedHintCooldown - stepDt);
    if (this.playerHitCooldown > 0) this.playerHitCooldown = Math.max(0, this.playerHitCooldown - stepDt);

    // 粒子与飘字更新
    this._updateParticlesAndTexts(stepDt);

    // 二阶段周身暗红电纹更新
    if (this.phase >= 2 && this.hp > 0) {
      this.lightningTimer -= stepDt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 0.14;
        this._generatePhase2Lightning();
      }
    }

    // 退场喜剧爆裂动画
    if (this.state === 'defeat_anim') {
      this.defeatTimer -= stepDt;
      this.defeatExplosionTick -= stepDt;

      this.vy += GRAVITY * 0.7 * stepDt;
      this.x = clamp(this.x + this.vx * stepDt, this.left, this.right - this.w);
      this.y += this.vy * stepDt;
      if (this.y + this.h >= this.floorY) {
        this.y = this.floorY - this.h;
        this.vy = -140;
        this.vx *= 0.75;
      }

      if (this.crownFly) {
        this.crownFly.vy += GRAVITY * 0.68 * stepDt;
        this.crownFly.x += this.crownFly.vx * stepDt;
        this.crownFly.y += this.crownFly.vy * stepDt;
        this.crownFly.rot += this.crownFly.vRot * stepDt;
      }

      for (var s = 0; s < this.armorShards.length; s++) {
        var sh = this.armorShards[s];
        sh.vy += GRAVITY * 0.75 * stepDt;
        sh.x += sh.vx * stepDt;
        sh.y += sh.vy * stepDt;
        sh.rot += sh.vRot * stepDt;
      }

      if (this.defeatExplosionTick <= 0) {
        this.defeatExplosionTick = 0.16;
        var rx = this.x + 14 + Math.random() * (this.w - 28);
        var ry = this.y + 14 + Math.random() * (this.h - 28);
        this._spawnParticles(rx, ry, 10, ['#fde047', '#fb7185', '#c084fc', '#ffffff'], 80, 260, 3, 6.5, 320);
        playSfx('playDuang', 1.1 + Math.random() * 0.35);
      }

      if (this.defeatTimer <= 0) {
        this.state = 'defeated';
        if (!this.defeatedCallbackFired) {
          this.defeatedCallbackFired = true;
          playSfx('playStageClear');
          if (callbacks && typeof callbacks.onBossDefeated === 'function') {
            try {
              callbacks.onBossDefeated();
            } catch (e) {}
          }
        }
      }
      return;
    }

    if (this.state === 'defeated') {
      return;
    }

    this.battleTimer += stepDt;

    // 狂笑圣物掉落与拾取
    this._updateRelicSystem(stepDt, playerState, callbacks);

    // 冲锋残影衰减
    for (var ai = this.chargeAfterimages.length - 1; ai >= 0; ai--) {
      this.chargeAfterimages[ai].alpha -= stepDt * 4.5;
      if (this.chargeAfterimages[ai].alpha <= 0) {
        this.chargeAfterimages.splice(ai, 1);
      }
    }

    // Boss 主状态机推进
    this._stepBossStateMachine(stepDt, playerState, callbacks);

    // 冲击波与暗黑奶球更新
    this._updateShockwavesAndFireballs(stepDt, playerState, callbacks);

    // 检测玩家与 Boss 本体接触伤害（仅在玩家非无敌时）
    this._checkBossBodyHazard(playerState, callbacks);
  };

  BossEncounter.prototype._stepBossStateMachine = function (dt, playerState, callbacks) {
    var pRect = extractRect(playerState);
    var playerCx = pRect ? pRect.x + pRect.w * 0.5 : (this.left + this.right) * 0.5;

    if (this.state === 'intro') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.stateTimer = 0.45;
      }
      return;
    }

    if (this.state === 'enrage_roar') {
      this.stateTimer -= dt;
      this.facing = playerCx >= this.getCenterX() ? 1 : -1;
      if (!this.onGround) {
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y + this.h >= this.floorY) {
          this.y = this.floorY - this.h;
          this.vy = 0;
          this.onGround = true;
        }
      }
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.stateTimer = 0.35 * this.getCooldownScale();
      }
      return;
    }

    if (this.state === 'idle') {
      this.facing = playerCx >= this.getCenterX() ? 1 : -1;
      // 缓慢威压踱步朝向玩家
      var desiredGap = 210;
      var diff = playerCx - this.getCenterX();
      if (Math.abs(diff) > desiredGap) {
        var walkSpd = this.phase >= 2 ? 125 : 95;
        this.vx = (diff > 0 ? 1 : -1) * walkSpd;
        this.walkCycle += dt * 7;
      } else {
        this.vx *= Math.max(0, 1 - dt * 10);
      }

      this.x = clamp(this.x + this.vx * dt, this.left, this.right - this.w);
      if (!this.onGround) {
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y + this.h >= this.floorY) {
          this.y = this.floorY - this.h;
          this.vy = 0;
          this.onGround = true;
        }
      }

      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this._chooseNextAttack(playerState);
      }
      return;
    }

    // ---------- 招式 1：泰山震地跳 ----------
    if (this.state === 'jump_windup') {
      this.stateTimer -= dt;
      // 预警前 70% 时间持续微调锁定玩家 X，最后 30% 锁定落点便于玩家躲避
      if (this.stateTimer > 0.16) {
        var halfW = this.w * 0.5;
        this.jumpTargetX = clamp(playerCx, this.left + halfW + 14, this.right - halfW - 14);
        this.facing = this.jumpTargetX >= this.getCenterX() ? 1 : -1;
      }
      if (this.stateTimer <= 0) {
        this._launchJump();
      }
      return;
    }

    if (this.state === 'jump_air') {
      this.vy += GRAVITY * dt;
      this.x = clamp(this.x + this.vx * dt, this.left, this.right - this.w);
      this.y += this.vy * dt;

      if (this.y + this.h >= this.floorY && this.vy >= 0) {
        this._onJumpLanded(callbacks);
      }
      return;
    }

    if (this.state === 'jump_land') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.jumpsRemaining > 0) {
          // 二阶段升级二连跳！
          this._startJumpWindup(playerCx);
        } else {
          this.state = 'idle';
          this.stateTimer = 0.85 * this.getCooldownScale();
        }
      }
      return;
    }

    // ---------- 招式 2：铁甲狂奔冲锋 ----------
    if (this.state === 'charge_windup') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this._startChargeRush();
      }
      return;
    }

    if (this.state === 'charge_rush') {
      this.chargeAfterimages.push({
        x: this.x,
        y: this.y,
        facing: this.facing,
        alpha: 0.55
      });
      if (this.chargeAfterimages.length > 6) this.chargeAfterimages.shift();

      this.x += this.vx * dt;
      if (this.chargeDir > 0 && this.x + this.w >= this.right) {
        this.x = this.right - this.w;
        this._onChargeHitWall(callbacks);
      } else if (this.chargeDir < 0 && this.x <= this.left) {
        this.x = this.left;
        this._onChargeHitWall(callbacks);
      }
      return;
    }

    if (this.state === 'charge_stun') {
      this.stateTimer -= dt;
      if (!this.onGround) {
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y + this.h >= this.floorY) {
          this.y = this.floorY - this.h;
          this.vy = 0;
          this.onGround = true;
        }
      }
      this.x = clamp(this.x + this.vx * dt, this.left, this.right - this.w);
      this.vx *= Math.max(0, 1 - dt * 7);

      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.stateTimer = 0.65 * this.getCooldownScale();
      }
      return;
    }

    // ---------- 招式 3：暗黑奶球齐射 ----------
    if (this.state === 'volley_windup') {
      this.facing = playerCx >= this.getCenterX() ? 1 : -1;
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this._fireDarkMilkVolley();
      }
      return;
    }

    if (this.state === 'volley_fire') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.stateTimer = 0.9 * this.getCooldownScale();
      }
    }
  };

  BossEncounter.prototype._updateShockwavesAndFireballs = function (dt, playerState, callbacks) {
    var pRect = extractRect(playerState);
    var playerDead = !!(playerState && playerState.dead);
    var playerInv = isPlayerLaughInvincible(playerState, this.invincibleRemaining);

    // 1. 熔岩冲击波
    for (var i = this.shockwaves.length - 1; i >= 0; i--) {
      var sw = this.shockwaves[i];
      sw.age += dt;
      sw.x += sw.vx * dt;

      if (sw.x < this.left - 12 || sw.x + sw.w > this.right + 12) {
        this._spawnParticles(sw.x + sw.w * 0.5, sw.y + 12, 6, ['#fb923c', '#ef4444'], 50, 160, 2, 4.5, 360);
        this.shockwaves.splice(i, 1);
        continue;
      }

      if (pRect && !playerDead && rectsOverlap(sw, pRect, -2)) {
        if (playerInv) {
          // 无敌狂笑态直接踩碎冲击波
          this._spawnParticles(sw.x + sw.w * 0.5, sw.y + 10, 10, ['#fde047', '#fb923c'], 70, 210, 2.5, 5, 320);
          this.shockwaves.splice(i, 1);
          continue;
        }
        this._notifyPlayerHit(sw.dir, 'shockwave', callbacks);
      }
    }

    // 2. 暗黑火焰奶球
    var ballGrav = 780;
    for (var j = this.fireballs.length - 1; j >= 0; j--) {
      var fb = this.fireballs[j];
      fb.age += dt;
      fb.vy += ballGrav * dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;

      fb.trail.push({ x: fb.x, y: fb.y, alpha: 0.72 });
      if (fb.trail.length > 6) fb.trail.shift();
      for (var t = fb.trail.length - 1; t >= 0; t--) {
        fb.trail[t].alpha -= dt * 4.8;
        if (fb.trail[t].alpha <= 0) fb.trail.splice(t, 1);
      }

      // 落地或撞墙消散
      if (fb.y + fb.r >= this.floorY || fb.x - fb.r <= this.left || fb.x + fb.r >= this.right) {
        var burstY = Math.min(fb.y, this.floorY - 4);
        this._spawnParticles(fb.x, burstY, 9, ['#c084fc', '#f97316', '#facc15', '#581c87'], 60, 190, 2.5, 5, 340);
        this.fireballs.splice(j, 1);
        continue;
      }

      if (pRect && !playerDead) {
        var fbBox = { x: fb.x - fb.r * 0.78, y: fb.y - fb.r * 0.78, w: fb.r * 1.56, h: fb.r * 1.56 };
        if (rectsOverlap(fbBox, pRect, 0)) {
          var dir = fb.vx >= 0 ? 1 : -1;
          this._spawnParticles(fb.x, fb.y, 10, ['#fde047', '#c084fc', '#fb923c'], 70, 210, 2.5, 5, 320);
          this.fireballs.splice(j, 1);
          if (!playerInv) {
            this._notifyPlayerHit(dir, 'fireball', callbacks);
          }
        }
      }
    }
  };

  BossEncounter.prototype._checkBossBodyHazard = function (playerState, callbacks) {
    if (this.state === 'charge_stun' || this.state === 'intro' || this.state === 'enrage_roar') {
      return;
    }
    var pRect = extractRect(playerState);
    if (!pRect || (playerState && playerState.dead)) return;
    if (isPlayerLaughInvincible(playerState, this.invincibleRemaining)) return;

    // 稍微内缩本体伤害判定箱，避免擦边误伤
    var bodyBox = {
      x: this.x + 12,
      y: this.y + 14,
      w: this.w - 24,
      h: this.h - 14
    };
    if (rectsOverlap(bodyBox, pRect, 0)) {
      var knockDir = pRect.x + pRect.w * 0.5 >= this.getCenterX() ? 1 : -1;
      this._notifyPlayerHit(knockDir, 'boss_body', callbacks);
    }
  };

  BossEncounter.prototype._notifyPlayerHit = function (knockDir, source, callbacks) {
    if (this.playerHitCooldown > 0) return;
    this.playerHitCooldown = 0.6;
    if (callbacks && typeof callbacks.onPlayerHit === 'function') {
      try {
        callbacks.onPlayerHit({
          knockDir: knockDir || -1,
          source: source || 'boss',
          damage: 1
        });
      } catch (e) {}
    }
  };

  BossEncounter.prototype._generatePhase2Lightning = function () {
    this.lightningBolts = [];
    var cx = this.getCenterX();
    var cy = this.getCenterY();
    for (var b = 0; b < 3; b++) {
      var pts = [];
      var ang = (Math.PI * 2 * b) / 3 + Math.random() * 1.4;
      var sx = cx + Math.cos(ang) * 24;
      var sy = cy + Math.sin(ang) * 28;
      pts.push({ x: sx, y: sy });
      for (var s = 1; s <= 4; s++) {
        var r = 24 + s * 13;
        var jitter = (Math.random() - 0.5) * 0.55;
        pts.push({
          x: cx + Math.cos(ang + jitter) * r,
          y: Math.min(this.floorY - 2, cy + Math.sin(ang + jitter) * r)
        });
      }
      this.lightningBolts.push(pts);
    }
  };

  BossEncounter.prototype._updateParticlesAndTexts = function (dt) {
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    for (var j = this.floatingTexts.length - 1; j >= 0; j--) {
      var ft = this.floatingTexts[j];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(j, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - dt * 2.4);
    }
  };

  // =========================================================================
  // 纯 Canvas 2D 精致绘制（严禁任何 shadowBlur）
  // =========================================================================
  BossEncounter.prototype.draw = function (ctx, camera) {
    if (!ctx) return;
    var cam = resolveCamera(camera);
    var camX = Math.round(cam.x);
    var camY = Math.round(cam.y);

    ctx.save();
    if (camY !== 0) {
      ctx.translate(0, -camY);
    }

    // 1. 若由 Boss 模块自动生成中层跳台，绘制城堡黑金浮空石台
    if (this.shouldDrawPlatforms) {
      this._drawArenaPlatforms(ctx, camX);
    }

    // 2. 地面招式预警线（冲锋红色激光预警走廊 / 震地跳落点光圈）
    this._drawTelegraphWarnings(ctx, camX);

    // 3. 狂笑圣物及金色指引光柱
    if (this.relic && !this.relic.collected) {
      this._drawLaughRelic(ctx, camX, this.relic);
    }

    // 4. 冲锋残影
    for (var ai = 0; ai < this.chargeAfterimages.length; ai++) {
      var img = this.chargeAfterimages[ai];
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.38;
      this._drawBossBody(ctx, img.x + this.w * 0.5 - camX, img.y + this.h, img.facing, 1.24, 0.78, true);
      ctx.restore();
    }

    // 5. Boss 本体（含待机呼吸、蓄力红光、眩晕冒金星、受击闪白、二阶段暗红电纹、退场喜剧爆裂）
    if (this.state !== 'defeated') {
      var cx = this.getCenterX() - camX;
      var footY = this.y + this.h;

      // 落地接触阴影（无硬边）
      if (this.onGround && this.state !== 'defeat_anim') {
        var shGrad = ctx.createRadialGradient(cx, this.floorY, 4, cx, this.floorY, 54 * this.scaleX);
        shGrad.addColorStop(0, 'rgba(15, 8, 28, 0.48)');
        shGrad.addColorStop(0.65, 'rgba(15, 8, 28, 0.2)');
        shGrad.addColorStop(1, 'rgba(15, 8, 28, 0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(cx, this.floorY + 1, 54 * this.scaleX, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 蓄力红光光环（仅用径向渐变与描边弧线）
      if (this.state === 'jump_windup' || this.state === 'charge_windup' || this.state === 'volley_windup' || this.state === 'enrage_roar') {
        var pulse = 0.65 + 0.35 * Math.sin(this.timeSec * 22);
        var auraGrad = ctx.createRadialGradient(cx, footY - 52, 12, cx, footY - 52, 76 + pulse * 14);
        auraGrad.addColorStop(0, 'rgba(239, 68, 68, 0.42)');
        auraGrad.addColorStop(0.6, 'rgba(220, 38, 38, 0.18)');
        auraGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(cx, footY - 52, 76 + pulse * 14, 0, Math.PI * 2);
        ctx.fill();
      }

      this._drawBossBody(ctx, cx, footY, this.facing, this.scaleX, this.scaleY, false);

      // 二阶段周身暗红电纹
      if (this.phase >= 2 && this.hp > 0) {
        this._drawPhase2Lightning(ctx, camX);
      }

      // 撞墙眩晕冒金星
      if (this.state === 'charge_stun') {
        this._drawStunStars(ctx, cx, this.y - 12);
      }

      // 退场喜剧爆裂动画：弹飞的皇冠与四散盔甲碎片
      if (this.state === 'defeat_anim') {
        this._drawDefeatDebris(ctx, camX);
      }
    }

    // 6. 低矮熔岩冲击波
    for (var sIdx = 0; sIdx < this.shockwaves.length; sIdx++) {
      this._drawShockwave(ctx, camX, this.shockwaves[sIdx]);
    }

    // 7. 抛物线暗黑火焰奶球
    for (var fIdx = 0; fIdx < this.fireballs.length; fIdx++) {
      this._drawFireball(ctx, camX, this.fireballs[fIdx]);
    }

    // 8. 战斗粒子与飘字提示
    this._drawParticlesAndTexts(ctx, camX);

    ctx.restore();
  };

  BossEncounter.prototype._drawArenaPlatforms = function (ctx, camX) {
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      var px = p.x - camX;
      var py = p.y;

      ctx.save();
      var grad = ctx.createLinearGradient(px, py, px, py + p.h);
      grad.addColorStop(0, '#5b4b7a');
      grad.addColorStop(0.35, '#3b3054');
      grad.addColorStop(1, '#231b36');
      ctx.fillStyle = grad;
      traceRoundRect(ctx, px, py, p.w, p.h, 7);
      ctx.fill();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      traceRoundRect(ctx, px, py, p.w, p.h, 7);
      ctx.stroke();

      // 顶部金边高光
      ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.fillRect(px + 8, py + 2, p.w - 16, 3);
      ctx.restore();
    }
  };

  BossEncounter.prototype._drawTelegraphWarnings = function (ctx, camX) {
    // 1. 铁甲狂奔冲锋：地面红色预警线（0.65s）
    if (this.state === 'charge_windup') {
      var progress = clamp(1 - this.stateTimer / 0.65, 0, 1);
      var flash = 0.55 + 0.45 * Math.sin(this.timeSec * 28);
      var startX = this.getCenterX() - camX;
      var endX = (this.chargeDir > 0 ? this.right : this.left) - camX;
      var laneLeft = Math.min(startX, endX);
      var laneW = Math.abs(endX - startX);
      var laneY = this.floorY - 18;

      ctx.save();
      var laneGrad = ctx.createLinearGradient(startX, laneY, endX, laneY);
      laneGrad.addColorStop(0, 'rgba(239, 68, 68, ' + (0.45 * flash) + ')');
      laneGrad.addColorStop(0.7, 'rgba(220, 38, 38, ' + (0.32 * flash) + ')');
      laneGrad.addColorStop(1, 'rgba(251, 146, 60, ' + (0.5 * flash) + ')');
      ctx.fillStyle = laneGrad;
      ctx.fillRect(laneLeft, laneY, laneW, 18);

      // 地面醒目红色激光底线
      ctx.strokeStyle = 'rgba(254, 202, 202, ' + (0.65 + 0.35 * flash) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, this.floorY - 2);
      ctx.lineTo(endX, this.floorY - 2);
      ctx.stroke();

      // 滚动方向箭头 >>>
      var step = 34;
      var scroll = (this.timeSec * 190 * this.chargeDir) % step;
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.5 + 0.5 * progress) + ')';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (var ax = laneLeft + 18; ax < laneLeft + laneW - 14; ax += step) {
        var drawX = ax + scroll;
        if (drawX < laneLeft + 8 || drawX > laneLeft + laneW - 8) continue;
        ctx.beginPath();
        ctx.moveTo(drawX - 6 * this.chargeDir, laneY + 4);
        ctx.lineTo(drawX + 5 * this.chargeDir, laneY + 9);
        ctx.lineTo(drawX - 6 * this.chargeDir, laneY + 14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 泰山震地跳：落点红色预警标记
    if (this.state === 'jump_windup') {
      var tx = this.jumpTargetX - camX;
      var pulse = 0.6 + 0.4 * Math.sin(this.timeSec * 24);
      ctx.save();
      var zoneGrad = ctx.createRadialGradient(tx, this.floorY - 2, 4, tx, this.floorY - 2, 54);
      zoneGrad.addColorStop(0, 'rgba(239, 68, 68, ' + (0.55 * pulse) + ')');
      zoneGrad.addColorStop(0.75, 'rgba(249, 115, 22, ' + (0.28 * pulse) + ')');
      zoneGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = zoneGrad;
      ctx.beginPath();
      ctx.ellipse(tx, this.floorY - 2, 54, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(254, 202, 202, ' + (0.7 + 0.3 * pulse) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(tx, this.floorY - 2, 42, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  BossEncounter.prototype._drawBossBody = function (ctx, cx, footY, facing, sx, sy, isGhost) {
    var breath = Math.sin(this.timeSec * 3.8) * 2.4;
    var isStunned = this.state === 'charge_stun';
    var isDefeatAnim = this.state === 'defeat_anim';
    var isWindup = this.state === 'jump_windup' || this.state === 'charge_windup' || this.state === 'volley_windup';
    var isRoaring = this.state === 'enrage_roar' || this.state === 'volley_fire' || this.state === 'intro';
    var isCharging = this.state === 'charge_rush';

    var tilt = 0;
    if (isStunned) {
      tilt = Math.sin(this.timeSec * 14) * 0.16;
    } else if (isDefeatAnim) {
      tilt = Math.sin(this.timeSec * 22) * 0.24;
    } else if (isCharging) {
      tilt = 0.22;
    } else if (isWindup && this.state === 'volley_windup') {
      tilt = -0.16;
    } else if (Math.abs(this.vx) > 20 && this.onGround) {
      tilt = Math.sin(this.walkCycle) * 0.06;
    }

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(facing * sx, sy);
    ctx.rotate(tilt);

    if (isGhost) {
      ctx.fillStyle = this.phase >= 2 ? '#ef4444' : '#7e22ce';
      traceRoundRect(ctx, -40, -96, 80, 92, 34);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 1. 粗壮暗紫粘土后腿与重铁战靴
    var stride = this.onGround && Math.abs(this.vx) > 20 ? Math.sin(this.walkCycle) * 7 : 0;
    this._drawBossLeg(ctx, -18 - stride, -20, true);
    this._drawBossLeg(ctx, 18 + stride, -20, false);

    // 2. 庞大梨形粘土躯干（暗紫黑金反派大奶蛙）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -98 - breath * 0.5);
    ctx.bezierCurveTo(26, -98 - breath * 0.5, 38, -80, 42, -52);
    ctx.bezierCurveTo(46, -22, 34, -8, 0, -8);
    ctx.bezierCurveTo(-34, -8, -46, -22, -42, -52);
    ctx.bezierCurveTo(-38, -80, -26, -98 - breath * 0.5, 0, -98 - breath * 0.5);
    ctx.closePath();

    var skinGrad = ctx.createRadialGradient(-14, -76, 6, 0, -48, 66);
    if (this.phase >= 2) {
      skinGrad.addColorStop(0, '#9333ea');
      skinGrad.addColorStop(0.45, '#581c87');
      skinGrad.addColorStop(0.85, '#3b0764');
      skinGrad.addColorStop(1, '#1e0536');
    } else {
      skinGrad.addColorStop(0, '#7c3aed');
      skinGrad.addColorStop(0.48, '#4c1d95');
      skinGrad.addColorStop(0.88, '#2e1065');
      skinGrad.addColorStop(1, '#170836');
    }
    ctx.fillStyle = skinGrad;
    ctx.fill();
    ctx.clip();

    // 2a. 暗黑金边腹甲（退场盔甲崩飞后露出呆萌奶白大肚皮！）
    if (!isDefeatAnim) {
      var bellyGrad = ctx.createRadialGradient(-4, -44, 4, 4, -38, 34);
      bellyGrad.addColorStop(0, '#475569');
      bellyGrad.addColorStop(0.55, '#1e293b');
      bellyGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(6, -38 + breath * 0.3, 28, 25, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(6, -38 + breath * 0.3, 28, 25, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 胸甲金色骷髅/魔蛙徽记与铆钉
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(8, -50);
      ctx.lineTo(16, -40);
      ctx.lineTo(8, -30);
      ctx.lineTo(0, -40);
      ctx.closePath();
      ctx.fill();
    } else {
      // 盔甲炸飞后露出圆滚滚奶白大肚皮（喜剧反差）
      var bareBelly = ctx.createRadialGradient(-2, -42, 4, 4, -38, 32);
      bareBelly.addColorStop(0, '#fffdf7');
      bareBelly.addColorStop(0.7, '#f5e6cc');
      bareBelly.addColorStop(1, '#d6bc94');
      ctx.fillStyle = bareBelly;
      ctx.beginPath();
      ctx.ellipse(6, -38, 27, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2b. 蓄力红光内部叠加
    if (isWindup) {
      var redPulse = 0.28 + 0.22 * Math.sin(this.timeSec * 26);
      ctx.fillStyle = 'rgba(239, 68, 68, ' + redPulse + ')';
      ctx.fillRect(-50, -104, 100, 104);
    }

    // 2c. 受击闪白
    if (this.hitFlashTimer > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.fillRect(-50, -104, 100, 104);
    }
    ctx.restore();

    // 3. 暗黑黑金尖刺肩甲（退场前完整）
    if (!isDefeatAnim) {
      this._drawSpikePauldron(ctx, -32, -66 - breath * 0.3, -1);
      this._drawSpikePauldron(ctx, 30, -66 - breath * 0.3, 1);
    }

    // 4. 头部五官（凶狠琥珀红眼 / 眩晕蚊香眼 / 退场叉叉眼 + 獠牙大嘴）
    this._drawBossFace(ctx, breath, isStunned, isDefeatAnim, isRoaring, isWindup);

    // 5. 黑金尖角皇冠（退场时单独弹飞，平时戴在头顶）
    if (!isDefeatAnim) {
      this._drawSpikedCrown(ctx, 0, -96 - breath * 0.5);
    }

    // 6. 铁甲巨臂与利爪护手
    var armSwing = isCharging ? -0.9 : isRoaring ? -1.1 : Math.sin(this.walkCycle) * 0.25;
    this._drawBossArm(ctx, 26, -54, armSwing);

    ctx.restore();
  };

  BossEncounter.prototype._drawBossLeg = function (ctx, x, y, isBack) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = isBack ? '#2e1065' : '#4c1d95';
    traceRoundRect(ctx, -13, -4, 26, 16, 7);
    ctx.fill();

    // 重铁战靴
    var bootGrad = ctx.createLinearGradient(-15, 6, 17, 20);
    bootGrad.addColorStop(0, '#334155');
    bootGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bootGrad;
    traceRoundRect(ctx, -14, 6, 32, 14, 6);
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    traceRoundRect(ctx, -14, 6, 32, 14, 6);
    ctx.stroke();
    ctx.restore();
  };

  BossEncounter.prototype._drawSpikePauldron = function (ctx, x, y, side) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side, 1);

    // 尖刺
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(6, -10);
    ctx.lineTo(22, -22);
    ctx.lineTo(14, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 黑铁护肩圆弧
    var pGrad = ctx.createRadialGradient(-2, -4, 2, 0, 0, 18);
    pGrad.addColorStop(0, '#475569');
    pGrad.addColorStop(0.6, '#1e1b4b');
    pGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 15, Math.PI * 0.85, Math.PI * 2.15);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };

  BossEncounter.prototype._drawBossFace = function (ctx, breath, isStunned, isDefeatAnim, isRoaring, isWindup) {
    var headY = -78 - breath * 0.4;
    ctx.save();
    ctx.translate(6, headY);

    // 眼窝与凶狠眉骨
    var eyeOffsets = [
      { x: -8, y: -3, r: 8.5 },
      { x: 11, y: -3, r: 8.0 }
    ];

    for (var i = 0; i < eyeOffsets.length; i++) {
      var eo = eyeOffsets[i];
      ctx.save();
      ctx.translate(eo.x, eo.y);

      // 眼眶底色
      ctx.fillStyle = isDefeatAnim || isStunned ? '#fef08a' : (this.phase >= 2 || isWindup ? '#fecaca' : '#fde68a');
      ctx.beginPath();
      ctx.arc(0, 0, eo.r, 0, Math.PI * 2);
      ctx.fill();

      if (isDefeatAnim) {
        // 退场 X 眼
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(4, 4);
        ctx.moveTo(4, -4);
        ctx.lineTo(-4, 4);
        ctx.stroke();
      } else if (isStunned) {
        // 眩晕螺旋蚊香眼
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 3.5; a += 0.35) {
          var sr = (a / (Math.PI * 3.5)) * (eo.r - 1.5);
          var sx = Math.cos(a + this.timeSec * 12) * sr;
          var sy = Math.sin(a + this.timeSec * 12) * sr;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      } else {
        // 凶狠竖瞳
        ctx.fillStyle = this.phase >= 2 || isWindup ? '#dc2626' : '#991b1b';
        ctx.beginPath();
        ctx.ellipse(1.5, 0.5, 3.2, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0.5, -1.5, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // 怒眉
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (i === 0) {
          ctx.moveTo(-eo.r - 1, -eo.r + 1);
          ctx.lineTo(eo.r, -eo.r + 5);
        } else {
          ctx.moveTo(-eo.r, -eo.r + 5);
          ctx.lineTo(eo.r + 1, -eo.r + 1);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 霸气反派大嘴与白獠牙
    var mouthY = 11;
    if (isRoaring || this.state === 'volley_windup' || isDefeatAnim) {
      ctx.fillStyle = '#3b0712';
      ctx.beginPath();
      ctx.ellipse(3, mouthY + 2, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 蓄力奶球口内发光
      if (this.state === 'volley_windup') {
        var orbR = 6 + Math.sin(this.timeSec * 28) * 2.5;
        var orbGrad = ctx.createRadialGradient(3, mouthY + 2, 1, 3, mouthY + 2, orbR + 4);
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.5, '#e879f9');
        orbGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(3, mouthY + 2, orbR + 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 上下獠牙
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-8, mouthY - 5);
      ctx.lineTo(-4, mouthY + 1);
      ctx.lineTo(0, mouthY - 5);
      ctx.moveTo(6, mouthY - 5);
      ctx.lineTo(10, mouthY + 1);
      ctx.lineTo(14, mouthY - 5);
      ctx.fill();
    } else {
      // 撇嘴凶狠表情 + 两颗外露小獠牙
      ctx.strokeStyle = '#1e0536';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, mouthY + 3);
      ctx.quadraticCurveTo(3, mouthY - 2, 18, mouthY + 3);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-7, mouthY + 1);
      ctx.lineTo(-4, mouthY - 5);
      ctx.lineTo(-1, mouthY + 1);
      ctx.moveTo(9, mouthY + 1);
      ctx.lineTo(12, mouthY - 5);
      ctx.lineTo(15, mouthY + 1);
      ctx.fill();
    }

    ctx.restore();
  };

  BossEncounter.prototype._drawSpikedCrown = function (ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);

    var crownGrad = ctx.createLinearGradient(-18, -22, 18, 2);
    crownGrad.addColorStop(0, '#fde047');
    crownGrad.addColorStop(0.5, '#f59e0b');
    crownGrad.addColorStop(1, '#b45309');

    ctx.fillStyle = crownGrad;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.lineTo(-20, -16);
    ctx.lineTo(-9, -7);
    ctx.lineTo(0, -24);
    ctx.lineTo(9, -7);
    ctx.lineTo(20, -16);
    ctx.lineTo(18, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 皇冠中心暗红宝石
    ctx.fillStyle = this.phase >= 2 ? '#ff2a55' : '#a855f7';
    ctx.beginPath();
    ctx.arc(0, -5, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  BossEncounter.prototype._drawBossArm = function (ctx, x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    ctx.fillStyle = '#4c1d95';
    traceRoundRect(ctx, -7, -4, 14, 24, 7);
    ctx.fill();

    // 暗黑铁甲拳套
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 22, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  BossEncounter.prototype._drawPhase2Lightning = function (ctx, camX) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (var i = 0; i < this.lightningBolts.length; i++) {
      var pts = this.lightningBolts[i];
      if (!pts || pts.length < 2) continue;

      // 外层暗红电弧
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x - camX, pts[0].y);
      for (var k = 1; k < pts.length; k++) {
        ctx.lineTo(pts[k].x - camX, pts[k].y);
      }
      ctx.stroke();

      // 内芯亮粉白电丝
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();
  };

  BossEncounter.prototype._drawStunStars = function (ctx, cx, topY) {
    ctx.save();
    for (var i = 0; i < 3; i++) {
      var ang = this.timeSec * 5.2 + (i * Math.PI * 2) / 3;
      var sx = cx + Math.cos(ang) * 30;
      var sy = topY + Math.sin(ang) * 8;

      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (var p = 0; p < 10; p++) {
        var r = p % 2 === 0 ? 6.5 : 2.8;
        var pa = (p * Math.PI) / 5 - Math.PI * 0.5;
        var px = sx + Math.cos(pa) * r;
        var py = sy + Math.sin(pa) * r;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  BossEncounter.prototype._drawDefeatDebris = function (ctx, camX) {
    // 1. 弹飞旋转的皇冠
    if (this.crownFly) {
      ctx.save();
      ctx.translate(this.crownFly.x - camX, this.crownFly.y);
      ctx.rotate(this.crownFly.rot);
      this._drawSpikedCrown(ctx, 0, 0);
      ctx.restore();
    }

    // 2. 四散飞出的铁甲碎片
    for (var i = 0; i < this.armorShards.length; i++) {
      var sh = this.armorShards[i];
      ctx.save();
      ctx.translate(sh.x - camX, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.color;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      traceRoundRect(ctx, -sh.w * 0.5, -sh.h * 0.5, sh.w, sh.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  BossEncounter.prototype._drawShockwave = function (ctx, camX, sw) {
    var x = sw.x - camX;
    var y = sw.y;
    var w = sw.w;
    var h = sw.h;
    var pulse = 0.85 + 0.15 * Math.sin(this.timeSec * 28);

    ctx.save();
    // 柔和熔岩外晕
    var glow = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, 4, x + w * 0.5, y + h * 0.5, w * 0.85);
    glow.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.6, w * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // 弧形熔岩浪头
    var waveGrad = ctx.createLinearGradient(x, y, x, y + h);
    waveGrad.addColorStop(0, '#fef08a');
    waveGrad.addColorStop(0.35, '#f97316');
    waveGrad.addColorStop(0.8, '#dc2626');
    waveGrad.addColorStop(1, '#581c87');

    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    if (sw.dir > 0) {
      ctx.moveTo(x, y + h);
      ctx.quadraticCurveTo(x + w * 0.4, y + 4 * pulse, x + w, y + 2);
      ctx.quadraticCurveTo(x + w * 0.82, y + h * 0.65, x + w, y + h);
    } else {
      ctx.moveTo(x + w, y + h);
      ctx.quadraticCurveTo(x + w * 0.6, y + 4 * pulse, x, y + 2);
      ctx.quadraticCurveTo(x + w * 0.18, y + h * 0.65, x, y + h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  BossEncounter.prototype._drawFireball = function (ctx, camX, fb) {
    var cx = fb.x - camX;
    var cy = fb.y;

    ctx.save();
    // 尾迹
    for (var i = 0; i < fb.trail.length; i++) {
      var tr = fb.trail[i];
      var ratio = (i + 1) / (fb.trail.length + 1);
      ctx.fillStyle = 'rgba(192, 132, 252, ' + (tr.alpha * 0.45) + ')';
      ctx.beginPath();
      ctx.arc(tr.x - camX, tr.y, fb.r * 0.65 * ratio, 0, Math.PI * 2);
      ctx.fill();
    }

    // 外层紫焰光晕
    var halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, fb.r * 1.85);
    halo.addColorStop(0, 'rgba(245, 208, 254, 0.9)');
    halo.addColorStop(0.45, 'rgba(168, 85, 247, 0.55)');
    halo.addColorStop(1, 'rgba(88, 28, 135, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, fb.r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // 暗紫奶球核心
    var coreGrad = ctx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, fb.r);
    coreGrad.addColorStop(0, '#fdf4ff');
    coreGrad.addColorStop(0.4, '#c084fc');
    coreGrad.addColorStop(0.85, '#6b21a8');
    coreGrad.addColorStop(1, '#3b0764');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, fb.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  };

  BossEncounter.prototype._drawLaughRelic = function (ctx, camX, relic) {
    var rx = relic.x - camX;
    var bob = relic.landed ? Math.sin(relic.age * 4.5) * 4.5 : 0;
    var ry = relic.y + bob;
    var pulse = 0.78 + 0.22 * Math.sin(this.timeSec * 8);

    ctx.save();

    // 1. 顶部金色指引光柱（下降期间高亮指引，落地后保持柔和光柱方便辨识）
    var beamHalfW = relic.landed ? 18 : 26 * pulse;
    var beamAlpha = relic.landed ? 0.22 : 0.36;
    var beamGrad = ctx.createLinearGradient(rx, 0, rx, ry + 18);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.04)');
    beamGrad.addColorStop(0.65, 'rgba(250, 204, 21, ' + beamAlpha + ')');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.02)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(rx - beamHalfW, 0, beamHalfW * 2, ry + 18);

    // 2. 圣物周围金色星芒光晕
    var halo = ctx.createRadialGradient(rx, ry, 4, rx, ry, 34 + pulse * 6);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    halo.addColorStop(0.45, 'rgba(250, 204, 21, 0.55)');
    halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(rx, ry, 34 + pulse * 6, 0, Math.PI * 2);
    ctx.fill();

    // 3. 金色发光狂笑奶瓶星标本体
    ctx.translate(rx, ry);
    ctx.rotate(Math.sin(relic.age * 5) * 0.1);

    // 奶瓶瓶颈与奶嘴
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    traceRoundRect(ctx, -5, -18, 10, 7, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    traceRoundRect(ctx, -9, -13, 18, 5, 2);
    ctx.fill();
    ctx.stroke();

    // 瓶身（金黄发光大笑脸）
    var bottleGrad = ctx.createRadialGradient(-4, -3, 2, 0, 2, 16);
    bottleGrad.addColorStop(0, '#fef9c3');
    bottleGrad.addColorStop(0.55, '#facc15');
    bottleGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = bottleGrad;
    traceRoundRect(ctx, -13, -9, 26, 24, 8);
    ctx.fill();
    ctx.stroke();

    // 瓶身「狂笑」弯眼与大白牙笑嘴
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-5, -1, 2.6, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5, -1, 2.6, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(0, 4, 6, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4.5, 4, 9, 2.5);

    ctx.restore();
  };

  BossEncounter.prototype._drawParticlesAndTexts = function (ctx, camX) {
    ctx.save();
    for (var i = 0; i < this.particles.length; i++) {
      var pt = this.particles[i];
      var alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x - camX, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 15px "Microsoft YaHei", sans-serif';

    for (var j = 0; j < this.floatingTexts.length; j++) {
      var ft = this.floatingTexts[j];
      var tAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      var tx = ft.x - camX;
      var ty = ft.y;
      ctx.globalAlpha = tAlpha;
      ctx.strokeStyle = 'rgba(15, 10, 28, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, tx, ty);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, tx, ty);
    }
    ctx.restore();
  };

  // =========================================================================
  // 对外单例接口挂载：window.NaiwaBoss
  // =========================================================================
  var api = {
    _active: null,
    create: function (arenaConfig) {
      var boss = new BossEncounter(arenaConfig);
      api._active = boss;
      return boss;
    },
    update: function (dt, playerState, callbacks) {
      if (api._active) {
        api._active.update(dt, playerState, callbacks);
      }
    },
    tryDamageByPlayer: function (attackType, playerState, callbacks) {
      if (!api._active) return { damaged: false, blocked: false };
      return api._active.tryDamageByPlayer(attackType, playerState, callbacks);
    },
    draw: function (ctx, camera) {
      if (api._active) {
        api._active.draw(ctx, camera);
      }
    },
    getHudState: function () {
      if (!api._active) return null;
      return api._active.getHudState();
    },
    BossEncounter: BossEncounter
  };

  global.NaiwaBoss = api;
  NM.Boss = api;
})(window);
