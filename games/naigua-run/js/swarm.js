(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});
  var Config = NR.Config || {};
  var P = Config.PHYSICS || {
    VIEW_W: 960,
    VIEW_H: 540,
    GROUND_Y: 432,
    FIXED_DT: 1 / 60,
    GRAVITY: 1760,
    MAX_FALL_SPEED: 860,
    JUMP_INITIAL_VY: -610,
    JUMP_HOLD_ACCEL: -1020,
    JUMP_MAX_HOLD_TIME: 0.24,
    JUMP_CUT_MULTIPLIER: 0.56,
    COYOTE_TIME: 0.11,
    JUMP_BUFFER_TIME: 0.12,
    LEADER_ANCHOR_X: 235,
    MEMBER_SPACING_X: 28,
    MIN_SPACING_X: 11,
    MAX_SWARM_SIZE: 36,
    WAVE_DELAY_MIN_FRAMES: 3,
    WAVE_DELAY_MAX_FRAMES: 5,
    WAVE_DELAY_DEFAULT_FRAMES: 4
  };

  // =========================================================================
  // 1. 5 种经典限时（8~10 秒）变身规格定义，并同步注册到 NR.Config
  // =========================================================================
  var SWARM_TRANSFORM_ORDER = ['ninja', 'giant', 'balloon', 'ironhead', 'ufo'];

  var SWARM_TRANSFORMS = {
    ninja: {
      id: 'ninja',
      name: '忍者奶蛙',
      shortName: '忍者',
      icon: '🥷',
      duration: 9.0,
      color: '#34D399',
      accent: '#059669',
      desc: '解锁空中二段跳，接近障碍自动挥出荷叶斩击劈碎陷阱！',
      speedMult: 1.12,
      extraAirJumps: 1,
      doubleJumpVy: -575,
      autoSlashRange: 108,
      slashCooldown: 0.24,
      canDestroyTraps: true,
      canCrushVehicles: false,
      invincible: false
    },
    giant: {
      id: 'giant',
      name: '巨无霸奶蛙',
      shortName: '巨无霸',
      icon: '👑',
      duration: 9.0,
      color: '#FFB703',
      accent: '#FB8500',
      desc: '全队合体占半屏踩碎一切，双眸发射金色激光把障碍变成珍珠！',
      speedMult: 1.08,
      giantWidth: 186,
      giantHeight: 248,
      laserRange: 440,
      laserHalfHeight: 56,
      canDestroyTraps: true,
      canCrushVehicles: true,
      invincible: true
    },
    balloon: {
      id: 'balloon',
      name: '气球奶蛙',
      shortName: '气球',
      icon: '🎈',
      duration: 9.5,
      color: '#FF6B93',
      accent: '#60A5FA',
      desc: '头顶彩虹气球！按住持续上升、松开柔和下降，轻松飞越深坑与陷阱！',
      speedMult: 1.05,
      riseAccel: -1480,
      maxRiseSpeed: -305,
      fallAccel: 660,
      maxFloatFallSpeed: 195,
      minAirY: 82,
      canDestroyTraps: false,
      canCrushVehicles: false,
      invincible: false
    },
    ironhead: {
      id: 'ironhead',
      name: '铁头奶蛙',
      shortName: '铁头',
      icon: '⛑️',
      duration: 8.5,
      color: '#F97316',
      accent: '#94A3B8',
      desc: '戴上闪亮铁头盔！无敌极速狂飙，直接撞飞一切载具与陷阱！',
      speedMult: 1.48,
      canDestroyTraps: true,
      canCrushVehicles: true,
      invincible: true
    },
    ufo: {
      id: 'ufo',
      name: '飞碟奶蛙',
      shortName: '飞碟',
      icon: '🛸',
      duration: 9.5,
      color: '#A78BFA',
      accent: '#34D399',
      desc: '神秘奶黄飞碟护航！每 1.5 秒牵引克隆 1 名新队员加入奶黄大军！',
      speedMult: 1.08,
      cloneInterval: 1.5,
      canDestroyTraps: false,
      canCrushVehicles: false,
      invincible: false
    }
  };

  // 兼容别名映射，确保外部即便传入旧代号也能正确落入 5 种核心变身
  var TRANSFORM_ALIASES = {
    dragon: 'ironhead',
    tsunami: 'ufo'
  };

  if (NR.Config) {
    NR.Config.TRANSFORMS = SWARM_TRANSFORMS;
    NR.Config.TRANSFORM_ORDER = SWARM_TRANSFORM_ORDER.slice();
  }

  function normalizeTransformId(id) {
    if (!id) return null;
    if (SWARM_TRANSFORMS[id]) return id;
    if (TRANSFORM_ALIASES[id]) return TRANSFORM_ALIASES[id];
    return null;
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pickMemberTemplate(preferredId) {
    if (NR.Config && typeof NR.Config.pickWeightedMember === 'function') {
      return NR.Config.pickWeightedMember(preferredId);
    }
    var pool = (NR.Config && NR.Config.MEMBER_POOL) || [
      { id: 'naidan', assetKey: 'member_naidan', name: '奶蛋', w: 34, h: 38, weight: 1.0 },
      { id: 'xiaonaigua', assetKey: 'member_xiaonaigua', name: '小奶蛙', w: 34, h: 36, weight: 1.0 },
      { id: 'naishu', assetKey: 'member_naishu', name: '奶鼠', w: 34, h: 36, weight: 1.0 },
      { id: 'naigou', assetKey: 'member_naigou', name: '奶狗', w: 36, h: 36, weight: 1.0 },
      { id: 'naitu', assetKey: 'member_naitu', name: '奶兔', w: 34, h: 42, weight: 1.0 },
      { id: 'naiji', assetKey: 'member_naiji', name: '奶鸡', w: 36, h: 38, weight: 1.0 }
    ];

    if (preferredId) {
      for (var i = 0; i < pool.length; i++) {
        if (pool[i].id === preferredId || pool[i].assetKey === preferredId) {
          return pool[i];
        }
      }
    }
    var total = 0;
    for (var j = 0; j < pool.length; j++) total += pool[j].weight != null ? pool[j].weight : 1.0;
    var r = Math.random() * total;
    for (var k = 0; k < pool.length; k++) {
      r -= pool[k].weight != null ? pool[k].weight : 1.0;
      if (r <= 0) return pool[k];
    }
    return pool[0];
  }

  // =========================================================================
  // 2. 单个奶黄家族成员（含独立 Squash & Stretch 弹簧与波浪延迟指令执行）
  // =========================================================================
  var nextMemberUid = 1;

  function SwarmMember(opts) {
    var cfg = opts || {};
    this.uid = nextMemberUid++;
    this.isLeader = !!cfg.isLeader;
    this.isEasterEgg = !!cfg.isEasterEgg;
    this.roleId = this.isLeader && !this.isEasterEgg ? 'leader_naigua' : (cfg.roleId || 'naidan');
    this.assetKey = this.isLeader && !this.isEasterEgg ? 'leader_naigua' : (cfg.assetKey || 'member_naidan');
    this.name = this.isLeader && !this.isEasterEgg ? '大笑奶蛙' : (cfg.name || '奶蛋');

    this.w = cfg.w || (this.isLeader ? 44 : 35);
    this.h = cfg.h || (this.isLeader ? 48 : 38);

    this.x = cfg.x != null ? cfg.x : P.LEADER_ANCHOR_X;
    this.y = cfg.y != null ? cfg.y : P.GROUND_Y - this.h;
    this.targetX = this.x;
    this.vy = cfg.vy || 0;

    this.onGround = cfg.onGround !== undefined ? !!cfg.onGround : true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpHoldTimer = 0;
    this.isJumpHolding = false;
    this.isGliding = false;
    this.airJumpsUsed = 0;

    // 队列顺序与波浪延迟帧数（相邻队员错开 3~5 帧）
    this.slotIndex = cfg.slotIndex || 0;
    this.waveStepFrames =
      cfg.waveStepFrames ||
      (P.WAVE_DELAY_MIN_FRAMES + Math.floor(Math.random() * (P.WAVE_DELAY_MAX_FRAMES - P.WAVE_DELAY_MIN_FRAMES + 1)));
    this.cumulativeDelayFrames = 0;
    this.lastAppliedCommandId = 0;

    // Squash & Stretch 二阶阻尼弹簧参数
    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleVelX = 0;
    this.scaleVelY = 0;
    this.runPhase = Math.random() * Math.PI * 2;
    this.tilt = 0;
    this.flipAngle = 0;
    this.flipSpin = 0;

    // 视觉辅助状态
    this.spawnInvuln = cfg.spawnInvuln || 0; // 新入队短暂防瞬间吃坑/陷阱闪烁
    this.slashFlash = 0;
    this.balloonColor = ['#FF6B93', '#60A5FA', '#FFD94A', '#34D399', '#A78BFA'][this.uid % 5];
    this.alive = true;
  }

  SwarmMember.prototype.kickSquash = function (sx, sy) {
    this.scaleX = sx;
    this.scaleY = sy;
    this.scaleVelX = 0;
    this.scaleVelY = 0;
  };

  SwarmMember.prototype.updateSpring = function (dt, speedRatio) {
    // 阻尼弹簧回归 (1, 1)
    var k = 210;
    var damp = 14.5;

    var ax = -k * (this.scaleX - 1) - damp * this.scaleVelX;
    var ay = -k * (this.scaleY - 1) - damp * this.scaleVelY;
    this.scaleVelX += ax * dt;
    this.scaleVelY += ay * dt;
    this.scaleX = clamp(this.scaleX + this.scaleVelX * dt, 0.56, 1.56);
    this.scaleY = clamp(this.scaleY + this.scaleVelY * dt, 0.56, 1.56);

    if (this.onGround) {
      this.runPhase += dt * (12.5 + 4.5 * (speedRatio || 1));
      this.flipAngle = lerp(this.flipAngle, 0, Math.min(1, dt * 18));
      this.flipSpin = 0;
      this.tilt = Math.sin(this.runPhase) * 0.085;
    } else {
      if (this.flipSpin !== 0) {
        this.flipAngle += this.flipSpin * dt;
        if (Math.abs(this.flipAngle) >= Math.PI * 2) {
          this.flipAngle = 0;
          this.flipSpin = 0;
        }
      }
      var targetTilt = this.isGliding ? -0.14 : clamp(this.vy * 0.00042, -0.26, 0.24);
      this.tilt = lerp(this.tilt, targetTilt, Math.min(1, dt * 11));
    }

    if (this.spawnInvuln > 0) this.spawnInvuln = Math.max(0, this.spawnInvuln - dt);
    if (this.slashFlash > 0) this.slashFlash = Math.max(0, this.slashFlash - dt);
  };

  // =========================================================================
  // 3. 核心队列系统（Swarm）
  // =========================================================================
  function Swarm() {
    this.members = [];
    this.maxSwarmReached = 1;
    this.frameTick = 0;

    // 领头动作时间线队列：记录每一帧领头的按键与动作，供后续队员按 3~5 帧延迟波浪回放
    this.commandLog = [];
    this.nextCommandId = 1;
    this.inputHeld = false;

    // 变身状态机
    this.transformId = null;
    this.transformTimer = 0;
    this.transformDuration = 0;
    this.lastTransformId = null;

    // 巨无霸合体专属物理状态
    this.giantState = {
      x: P.LEADER_ANCHOR_X - 40,
      y: P.GROUND_Y - 248,
      w: 186,
      h: 248,
      vy: 0,
      onGround: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpHoldTimer: 0,
      isJumpHolding: false,
      scaleX: 1,
      scaleY: 1,
      runPhase: 0,
      stepParity: 0,
      laserPulse: 0,
      laserActive: true
    };

    // 5 种变身专属运行时特效/计时器
    this.ufoTimer = 0;
    this.ufoBeamFlash = 0;
    this.ufoHoverX = P.LEADER_ANCHOR_X - 40;
    this.ufoHoverY = 128;

    this.ninjaSlashTimer = 0;
    this.slashEffects = [];
    this.afterimages = [];
    this.cloneBeams = [];
    this.giantStepFlash = 0;

    this.reset();
  }

  Swarm.prototype.reset = function () {
    this.members = [];
    this.maxSwarmReached = 1;
    this.frameTick = 0;
    this.commandLog = [];
    this.nextCommandId = 1;
    this.inputHeld = false;

    this.transformId = null;
    this.transformTimer = 0;
    this.transformDuration = 0;
    this.lastTransformId = null;

    this.ufoTimer = 0;
    this.ufoBeamFlash = 0;
    this.ninjaSlashTimer = 0;
    this.slashEffects = [];
    this.afterimages = [];
    this.cloneBeams = [];
    this.giantStepFlash = 0;

    // 初始 1 只主力领头：大笑奶蛙
    var leader = new SwarmMember({
      isLeader: true,
      roleId: 'leader_naigua',
      assetKey: 'leader_naigua',
      name: '大笑奶蛙',
      w: 44,
      h: 48,
      x: P.LEADER_ANCHOR_X,
      y: P.GROUND_Y - 48,
      onGround: true,
      slotIndex: 0
    });
    this.members.push(leader);
    this._recomputeFormation();
  };

  Swarm.prototype.getCount = function () {
    return this.members.length;
  };

  Swarm.prototype.getMaxCount = function () {
    return this.maxSwarmReached;
  };

  Swarm.prototype.getLeader = function () {
    return this.members.length > 0 ? this.members[0] : null;
  };

  Swarm.prototype.getTransformSpec = function () {
    return this.transformId ? SWARM_TRANSFORMS[this.transformId] : null;
  };

  Swarm.prototype.getTransformState = function () {
    var spec = this.getTransformSpec();
    if (!spec || this.transformTimer <= 0) {
      return {
        active: false,
        id: null,
        name: '',
        icon: '',
        remaining: 0,
        duration: 0,
        ratio: 0,
        spec: null
      };
    }
    return {
      active: true,
      id: spec.id,
      name: spec.name,
      shortName: spec.shortName,
      icon: spec.icon,
      remaining: this.transformTimer,
      duration: this.transformDuration,
      ratio: clamp(this.transformTimer / Math.max(0.01, this.transformDuration), 0, 1),
      spec: spec
    };
  };

  Swarm.prototype.getRunnerCount = function () {
    var count = 0;
    for (var i = 0; i < this.members.length; i++) {
      if (this.members[i].alive && (this.members[i].isEasterEgg || this.members[i].roleId === 'runner_naigua')) {
        count++;
      }
    }
    return count;
  };

  // 每只彩蛋「奔跑奶蛙」顶撞载具等效 2 只普通奶蛙
  Swarm.prototype.getEffectiveVehiclePower = function () {
    var eggCfg = (NR.Config && NR.Config.RUNNER_EASTER_EGG) || { vehiclePower: 2 };
    var extra = Math.max(0, (eggCfg.vehiclePower || 2) - 1);
    return this.members.length + this.getRunnerCount() * extra;
  };

  // 每只彩蛋「奔跑奶蛙」提供吃珍珠双倍概率加成（默认 35%/只，最高 100%）
  Swarm.prototype.getDoublePearlChance = function () {
    var eggCfg = (NR.Config && NR.Config.RUNNER_EASTER_EGG) || { doublePearlChancePerUnit: 0.35 };
    return clamp(this.getRunnerCount() * (eggCfg.doublePearlChancePerUnit || 0.35), 0, 1);
  };

  Swarm.prototype.getSpeedMultiplier = function () {
    var spec = this.getTransformSpec();
    var base = spec && spec.speedMult ? spec.speedMult : 1.0;
    var runners = this.getRunnerCount();
    if (runners <= 0) return base;
    var eggCfg = (NR.Config && NR.Config.RUNNER_EASTER_EGG) || { speedBonusPerUnit: 0.06, maxSpeedBonus: 0.24 };
    var bonus = Math.min(eggCfg.maxSpeedBonus || 0.24, runners * (eggCfg.speedBonusPerUnit || 0.06));
    return base * (1 + bonus);
  };

  Swarm.prototype.isInvincible = function () {
    var spec = this.getTransformSpec();
    return !!(spec && spec.invincible);
  };

  Swarm.prototype.canCrushVehicles = function () {
    var spec = this.getTransformSpec();
    return !!(spec && spec.canCrushVehicles);
  };

  Swarm.prototype.canDestroyTraps = function () {
    var spec = this.getTransformSpec();
    return !!(spec && spec.canDestroyTraps);
  };

  // 重算每个队员的目标横坐标与波浪累计延迟帧数（每名队员相对前一名严格错开 3~5 帧）
  Swarm.prototype._recomputeFormation = function () {
    var count = this.members.length;
    if (count === 0) return;

    // 随人数增多自动紧凑队列，确保全队优雅排布在画面左侧视野内
    var maxSpan = 205;
    var spacing = count > 1 ? Math.min(P.MEMBER_SPACING_X, Math.max(P.MIN_SPACING_X, maxSpan / (count - 1))) : P.MEMBER_SPACING_X;

    // 领头位置略向右推进，让大部队有宽敞展示空间
    var leaderX = P.LEADER_ANCHOR_X + Math.min(52, (count - 1) * 3.2);
    var accDelay = 0;

    for (var i = 0; i < count; i++) {
      var m = this.members[i];
      m.slotIndex = i;
      if (i === 0) {
        m.isLeader = true;
        if (!m.isEasterEgg) {
          m.assetKey = 'leader_naigua';
          m.name = '大笑奶蛙';
          m.w = 44;
          m.h = 48;
        }
        m.targetX = leaderX;
        m.cumulativeDelayFrames = 0;
      } else {
        m.isLeader = false;
        // 轻微交错偏移让队伍像《僵尸尖叫》一样饱满生动
        var jitter = ((m.uid % 3) - 1) * 2.5;
        m.targetX = Math.max(24, leaderX - i * spacing + jitter);
        var step = clamp(
          m.waveStepFrames || P.WAVE_DELAY_DEFAULT_FRAMES,
          P.WAVE_DELAY_MIN_FRAMES,
          P.WAVE_DELAY_MAX_FRAMES
        );
        accDelay += step;
        m.cumulativeDelayFrames = accDelay;
      }
    }
  };

  // 同化路人 / 推翻载具解救 / 飞碟克隆入队
  Swarm.prototype.addMember = function (spawnX, spawnY, preferredId, callbacks) {
    var cb = callbacks || {};
    if (this.members.length >= (P.MAX_SWARM_SIZE || 36)) {
      if (cb.onSwarmFullBonus) cb.onSwarmFullBonus(spawnX, spawnY);
      return null;
    }

    var tpl = pickMemberTemplate(preferredId);
    var leader = this.getLeader();
    var refX = spawnX != null ? spawnX : leader ? leader.x - 24 : P.LEADER_ANCHOR_X - 24;
    var refY = spawnY != null ? spawnY : leader ? leader.y : P.GROUND_Y - tpl.h;

    var stepFrames =
      P.WAVE_DELAY_MIN_FRAMES + (this.members.length % (P.WAVE_DELAY_MAX_FRAMES - P.WAVE_DELAY_MIN_FRAMES + 1));

    var m = new SwarmMember({
      isLeader: this.members.length === 0,
      isEasterEgg: !!tpl.isEasterEgg,
      roleId: tpl.id,
      assetKey: tpl.assetKey,
      name: tpl.name,
      w: tpl.w,
      h: tpl.h,
      x: refX,
      y: Math.min(refY, P.GROUND_Y - tpl.h),
      vy: -240,
      onGround: false,
      slotIndex: this.members.length,
      waveStepFrames: stepFrames,
      spawnInvuln: tpl.isEasterEgg ? 1.1 : 0.75
    });
    m.kickSquash(1.38, 0.68);
    m.lastAppliedCommandId = this.nextCommandId - 1;

    this.members.push(m);
    if (this.members.length > this.maxSwarmReached) {
      this.maxSwarmReached = this.members.length;
    }
    this._recomputeFormation();

    if (NR.Audio && NR.Audio.playJoin) {
      NR.Audio.playJoin(this.members.length);
    }
    if (cb.onMemberAdded) {
      cb.onMemberAdded(m, this.members.length);
    }
    return m;
  };

  // 队员掉坑或撞陷阱退场；若领头退场则由下一位平滑递补
  Swarm.prototype.removeMember = function (memberOrIndex, reason, callbacks) {
    var cb = callbacks || {};
    var idx = -1;
    if (typeof memberOrIndex === 'number') {
      idx = memberOrIndex;
    } else if (memberOrIndex) {
      idx = this.members.indexOf(memberOrIndex);
    }
    if (idx < 0 || idx >= this.members.length) return this.members.length;

    var removed = this.members.splice(idx, 1)[0];
    removed.alive = false;

    if (this.members.length > 0) {
      this._recomputeFormation();
      if (idx === 0) {
        // 新领头继承紧凑弹性反应
        this.members[0].kickSquash(1.22, 0.82);
        this.members[0].lastAppliedCommandId = this.nextCommandId - 1;
      }
    }

    if (NR.Audio && NR.Audio.playLoseMember) {
      NR.Audio.playLoseMember();
    }
    if (cb.onMemberLost) {
      cb.onMemberLost(removed, reason || 'trap', this.members.length);
    }
    return this.members.length;
  };

  // 开启 5 种限时变身之一（不传参数时随机抽取且避免连续两次重复）
  Swarm.prototype.activateTransform = function (requestedId, callbacks) {
    var cb = callbacks || {};
    var id = normalizeTransformId(requestedId);

    if (!id) {
      var candidates = [];
      for (var i = 0; i < SWARM_TRANSFORM_ORDER.length; i++) {
        if (SWARM_TRANSFORM_ORDER[i] !== this.lastTransformId) {
          candidates.push(SWARM_TRANSFORM_ORDER[i]);
        }
      }
      id = candidates[Math.floor(Math.random() * candidates.length)] || 'ninja';
    }

    var spec = SWARM_TRANSFORMS[id];
    var prevId = this.transformId;
    if (prevId === 'giant' && id !== 'giant') {
      this._releaseFromGiant();
    }

    this.transformId = id;
    this.lastTransformId = id;
    this.transformDuration = spec.duration;
    this.transformTimer = spec.duration;
    this.ufoTimer = 0.6; // 飞碟开场更快吸引第一只，随后严格每 1.5s 克隆 1 只
    this.ufoBeamFlash = 0;
    this.ninjaSlashTimer = 0;

    if (id === 'giant') {
      var leader = this.getLeader();
      var baseFootY = leader ? Math.min(P.GROUND_Y, leader.y + leader.h) : P.GROUND_Y;
      this.giantState.w = spec.giantWidth;
      this.giantState.h = spec.giantHeight;
      this.giantState.x = P.LEADER_ANCHOR_X - 42;
      this.giantState.y = baseFootY - this.giantState.h;
      this.giantState.vy = 0;
      this.giantState.onGround = true;
      this.giantState.coyoteTimer = P.COYOTE_TIME;
      this.giantState.jumpBufferTimer = 0;
      this.giantState.jumpHoldTimer = 0;
      this.giantState.isJumpHolding = false;
      this.giantState.scaleX = 1.28;
      this.giantState.scaleY = 0.74;
      this.giantState.laserPulse = 0;
    } else {
      for (var m = 0; m < this.members.length; m++) {
        this.members[m].kickSquash(1.3, 0.76);
        this.members[m].airJumpsUsed = 0;
        if (id === 'balloon') {
          this.members[m].vy = Math.min(this.members[m].vy, -190);
          this.members[m].onGround = false;
        }
      }
    }

    if (NR.Audio && NR.Audio.playTransform) {
      NR.Audio.playTransform(id);
    }
    if (cb.onTransformStart) {
      cb.onTransformStart(spec);
    }
    return spec;
  };

  Swarm.prototype._releaseFromGiant = function () {
    var g = this.giantState;
    var footY = Math.min(P.GROUND_Y, g.y + g.h);
    this._recomputeFormation();
    for (var i = 0; i < this.members.length; i++) {
      var m = this.members[i];
      m.x = m.targetX;
      m.y = footY - m.h;
      m.vy = -180 - (i % 4) * 32;
      m.onGround = false;
      m.spawnInvuln = 1.1; // 合体解除后短暂无敌保护，防止瞬间撞障碍
      m.kickSquash(1.26, 0.78);
    }
  };

  Swarm.prototype._endTransform = function (callbacks) {
    var endedSpec = this.getTransformSpec();
    var wasGiant = this.transformId === 'giant';
    this.transformId = null;
    this.transformTimer = 0;
    this.transformDuration = 0;

    if (wasGiant) {
      this._releaseFromGiant();
    } else {
      // 变身结束给全员短暂保护闪烁，避免落地刚好踩进障碍
      for (var i = 0; i < this.members.length; i++) {
        this.members[i].spawnInvuln = Math.max(this.members[i].spawnInvuln, 0.85);
        this.members[i].isGliding = false;
      }
    }

    if (callbacks && callbacks.onTransformEnd && endedSpec) {
      callbacks.onTransformEnd(endedSpec);
    }
  };

  // 记录领头指令，供后续队员按累计帧延迟依次回放
  Swarm.prototype._pushCommand = function (type, extra) {
    var cmd = {
      id: this.nextCommandId++,
      frame: this.frameTick,
      type: type, // 'press' | 'release' | 'jump' | 'doubleJump'
      extra: extra || null
    };
    this.commandLog.push(cmd);
    return cmd;
  };

  Swarm.prototype._pruneCommandLog = function () {
    var maxDelay = 0;
    if (this.members.length > 0) {
      maxDelay = this.members[this.members.length - 1].cumulativeDelayFrames;
    }
    var minKeepFrame = this.frameTick - maxDelay - 24;
    while (this.commandLog.length > 0 && this.commandLog[0].frame < minKeepFrame) {
      this.commandLog.shift();
    }
  };

  // 单个队员尝试起跳或忍者二段跳
  Swarm.prototype._tryMemberJump = function (m, isNinja, isLeaderCall, callbacks) {
    var cb = callbacks || {};
    if (m.onGround || m.coyoteTimer > 0) {
      m.vy = P.JUMP_INITIAL_VY;
      m.onGround = false;
      m.coyoteTimer = 0;
      m.jumpBufferTimer = 0;
      m.jumpHoldTimer = P.JUMP_MAX_HOLD_TIME;
      m.isJumpHolding = true;
      m.isGliding = false;
      m.airJumpsUsed = 0;
      m.kickSquash(0.74, 1.34);

      if (isLeaderCall) {
        if (NR.Audio && NR.Audio.playJump) NR.Audio.playJump(1.0);
        if (cb.onJump) cb.onJump(m);
      }
      return 'jump';
    }

    if (isNinja && m.airJumpsUsed < SWARM_TRANSFORMS.ninja.extraAirJumps) {
      m.vy = SWARM_TRANSFORMS.ninja.doubleJumpVy;
      m.airJumpsUsed += 1;
      m.jumpBufferTimer = 0;
      m.jumpHoldTimer = P.JUMP_MAX_HOLD_TIME * 0.72;
      m.isJumpHolding = true;
      m.isGliding = false;
      m.flipSpin = 16.5;
      m.flipAngle = 0;
      m.kickSquash(0.76, 1.3);

      if (isLeaderCall) {
        if (NR.Audio && NR.Audio.playDoubleJump) NR.Audio.playDoubleJump();
        if (cb.onDoubleJump) cb.onDoubleJump(m);
      }
      return 'doubleJump';
    }

    return null;
  };

  // 获取巨无霸激光判定矩形（供 game.js 与内部技能共用）
  Swarm.prototype.getLaserBeamRect = function () {
    if (this.transformId !== 'giant') return null;
    var g = this.giantState;
    var spec = SWARM_TRANSFORMS.giant;
    var eyeX = g.x + g.w * 0.78;
    var eyeY = g.y + g.h * 0.25;
    return {
      x: eyeX,
      y: eyeY - 12,
      w: spec.laserRange,
      h: Math.max(spec.laserHalfHeight * 2, g.y + g.h - eyeY + 12)
    };
  };

  // 获取忍者自动劈障碍的前方刀光范围
  Swarm.prototype.getNinjaSlashRect = function () {
    if (this.transformId !== 'ninja') return null;
    var leader = this.getLeader();
    if (!leader) return null;
    var range = SWARM_TRANSFORMS.ninja.autoSlashRange;
    return {
      x: leader.x + leader.w * 0.4,
      y: leader.y - 24,
      w: range,
      h: leader.h + 44
    };
  };

  // 触发一次忍者刀光特效（可在自动劈障碍命中时调用）
  Swarm.prototype.triggerNinjaSlashEffect = function (x, y) {
    this.slashEffects.push({
      x: x,
      y: y,
      life: 0.22,
      maxLife: 0.22,
      angle: -0.35 + (Math.random() - 0.5) * 0.4
    });
    for (var i = 0; i < Math.min(3, this.members.length); i++) {
      this.members[i].slashFlash = 0.2;
      this.members[i].kickSquash(1.26, 0.8);
    }
  };

  // 提供统一的碰撞实体盒列表给 game.js（普通队列返回每个存活成员；巨无霸返回单个合体大盒）
  Swarm.prototype.getCollisionUnits = function () {
    if (this.members.length === 0) return [];

    if (this.transformId === 'giant') {
      var g = this.giantState;
      return [
        {
          isGiant: true,
          member: this.members[0],
          x: g.x + 12,
          y: g.y + 10,
          w: g.w - 20,
          h: g.h - 10,
          invulnerable: true
        }
      ];
    }

    var invAll = this.isInvincible();
    var list = [];
    for (var i = 0; i < this.members.length; i++) {
      var m = this.members[i];
      if (!m.alive) continue;
      list.push({
        isGiant: false,
        member: m,
        x: m.x,
        y: m.y,
        w: m.w,
        h: m.h,
        invulnerable: invAll || m.spawnInvuln > 0
      });
    }
    return list;
  };

  // 辅助矩形重叠
  function boxesOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // 主更新循环
  Swarm.prototype.update = function (dt, input, groundResolver, callbacks, worldApi) {
    if (this.members.length === 0) return;

    var inp = input || { held: false, pressed: false, released: false };
    var cb = callbacks || {};
    var resolveGround =
      typeof groundResolver === 'function'
        ? groundResolver
        : function () {
            return P.GROUND_Y;
          };

    this.frameTick += 1;
    this.inputHeld = !!inp.held;

    // 1. 限时变身倒计时
    if (this.transformId) {
      this.transformTimer -= dt;
      if (this.transformTimer <= 0) {
        this._endTransform(cb);
      }
    }

    // 2. 更新视觉粒子（刀光、残影、飞碟克隆光柱）
    this._updateEffects(dt);

    // 3. 分支 A：巨无霸合体形态物理 + 眼部激光变珍珠
    if (this.transformId === 'giant') {
      this._updateGiant(dt, inp, resolveGround, cb, worldApi);
      return;
    }

    // 4. 分支 B：队列形态（普通 / 忍者 / 气球 / 铁头 / 飞碟）
    var isBalloon = this.transformId === 'balloon';
    var isNinja = this.transformId === 'ninja';
    var isIronhead = this.transformId === 'ironhead';
    var isUfo = this.transformId === 'ufo';
    var speedRatio = this.getSpeedMultiplier();

    // 记录领头原始按键事件供队列波浪回放
    if (inp.pressed) {
      this._pushCommand('press');
    }
    if (inp.released) {
      this._pushCommand('release');
    }

    // 领头先行处理输入，后续队员按 cumulativeDelayFrames（每名错开 3~5 帧）波浪跟进
    var leader = this.members[0];
    if (leader) {
      if (inp.pressed) {
        leader.jumpBufferTimer = P.JUMP_BUFFER_TIME;
      }
      if (inp.released) {
        leader.isJumpHolding = false;
        if (!isBalloon && leader.vy < -170) {
          leader.vy *= P.JUMP_CUT_MULTIPLIER;
        }
      }
    }

    for (var i = 0; i < this.members.length; i++) {
      var m = this.members[i];
      if (!m.alive) continue;

      // 水平位置平滑聚拢到队形锚点
      m.x = lerp(m.x, m.targetX, Math.min(1, dt * (i === 0 ? 11 : 7.8)));

      // 计算当前队员经波浪延迟后的按键按住状态
      var memberHeld = this.inputHeld;

      if (i > 0) {
        var delayedFrame = this.frameTick - m.cumulativeDelayFrames;
        for (var c = 0; c < this.commandLog.length; c++) {
          var cmd = this.commandLog[c];
          if (cmd.id <= m.lastAppliedCommandId) continue;
          if (cmd.frame > delayedFrame) break;

          m.lastAppliedCommandId = cmd.id;
          if (cmd.type === 'press') {
            m.jumpBufferTimer = P.JUMP_BUFFER_TIME;
          } else if (cmd.type === 'release') {
            m.isJumpHolding = false;
            if (!isBalloon && m.vy < -170) {
              m.vy *= P.JUMP_CUT_MULTIPLIER;
            }
          }
        }
        // 对于滑翔/气球持续按住，也给后排轻微延迟跟随感
        memberHeld = this.inputHeld || m.isJumpHolding;
      }

      var prevFootY = m.y + m.h;

      if (isBalloon) {
        // 【气球奶蛙】按住持续上升，松开柔和下降，波浪错峰轻飘（松手快速卸去上升惯性保证跟手）
        var specB = SWARM_TRANSFORMS.balloon;
        var waveHold = i === 0 ? this.inputHeld : this._wasHeldAtFrame(this.frameTick - Math.min(m.cumulativeDelayFrames, 14));
        if (waveHold) {
          var lift = m.vy > 0 ? specB.riseAccel * 1.45 : specB.riseAccel;
          m.vy = Math.max(specB.maxRiseSpeed, m.vy + lift * dt);
          m.onGround = false;
          if (i === 0 && NR.Audio && NR.Audio.playGlide) {
            NR.Audio.playGlide('balloon');
          }
        } else {
          var dropAcc = m.vy < 0 ? specB.fallAccel * 2.6 : specB.fallAccel;
          m.vy = Math.min(specB.maxFloatFallSpeed, m.vy + dropAcc * dt);
        }

        m.y += m.vy * dt;
        var minTop = specB.minAirY + (i % 3) * 6;
        if (m.y < minTop) {
          m.y = minTop;
          if (m.vy < 0) m.vy = 0;
        }

        // 气球落地探测（落到地面上稳稳贴地，深坑上方则会缓缓下落）
        var bGroundY = resolveGround(m.x + m.w * 0.5, prevFootY, m.w);
        if (bGroundY != null && isFinite(bGroundY) && m.vy >= 0 && prevFootY <= bGroundY + 14 && m.y + m.h >= bGroundY) {
          m.y = bGroundY - m.h;
          m.vy = 0;
          if (!m.onGround) m.kickSquash(1.22, 0.82);
          m.onGround = true;
        } else {
          m.onGround = false;
        }
        m.isGliding = true;
      } else {
        // 标准 / 忍者 / 铁头 / 飞碟队列跳跃 + 短按小跳 + 长按大跳与滑翔物理
        if (m.onGround) {
          m.coyoteTimer = P.COYOTE_TIME;
          m.airJumpsUsed = 0;
        } else {
          m.coyoteTimer = Math.max(0, m.coyoteTimer - dt);
        }

        if (m.jumpBufferTimer > 0) {
          var jumped = this._tryMemberJump(m, isNinja, i === 0, cb);
          if (!jumped) {
            m.jumpBufferTimer = Math.max(0, m.jumpBufferTimer - dt);
          }
        }

        // 长按大跳抬升阶段
        if (m.isJumpHolding && memberHeld && m.jumpHoldTimer > 0 && m.vy < 0) {
          m.vy += P.JUMP_HOLD_ACCEL * dt;
          m.jumpHoldTimer = Math.max(0, m.jumpHoldTimer - dt);
        } else {
          m.isJumpHolding = false;
        }

        // 空中下落时持续按住：触发轻柔滑翔（短按小跳 / 长按大跳+滑翔）
        var canGlide = !m.onGround && memberHeld && m.vy > 35;
        m.isGliding = canGlide;

        if (canGlide) {
          m.vy = Math.min(168, m.vy + P.GRAVITY * 0.24 * dt);
          if (i === 0) {
            if (NR.Audio && NR.Audio.playGlide) NR.Audio.playGlide('normal');
            if (cb.onGlide) cb.onGlide(m);
          }
        } else {
          m.vy = Math.min(P.MAX_FALL_SPEED, m.vy + P.GRAVITY * dt);
        }

        m.y += m.vy * dt;

        // 地面 / 平台落脚碰撞（支持深坑掉队）
        var gY = resolveGround(m.x + m.w * 0.5, prevFootY, m.w);
        if (gY != null && isFinite(gY) && m.vy >= 0 && prevFootY <= gY + 18 && m.y + m.h >= gY) {
          var wasAir = !m.onGround;
          var impactVy = m.vy;
          m.y = gY - m.h;
          m.vy = 0;
          m.onGround = true;
          m.isGliding = false;
          m.airJumpsUsed = 0;

          if (wasAir && impactVy > 160) {
            var squeeze = clamp(impactVy / 700, 0.35, 1.0);
            m.kickSquash(1 + 0.34 * squeeze, 1 - 0.28 * squeeze);
            if (i === 0 && cb.onLand) cb.onLand(m, impactVy);
          }
        } else {
          m.onGround = false;
        }
      }

      // 铁头奶蛙高速冲刺残影
      if (isIronhead && this.frameTick % 3 === 0 && i < 6) {
        this.afterimages.push({
          x: m.x,
          y: m.y,
          w: m.w,
          h: m.h,
          assetKey: m.assetKey,
          alpha: 0.42
        });
      }

      m.updateSpring(dt, speedRatio);
    }

    // 5. 检测坠入深坑淘汰出队的成员（倒序安全删除）
    for (var k = this.members.length - 1; k >= 0; k--) {
      var mem = this.members[k];
      if (mem.y > P.VIEW_H + 55) {
        this.removeMember(k, 'pit', cb);
      }
    }

    // 6. 形态专属被动技能更新
    if (isUfo && this.members.length > 0) {
      this._updateUfoSkill(dt, cb);
    }
    if (isNinja && this.members.length > 0) {
      this._updateNinjaAutoSlash(dt, worldApi, cb);
    }

    this._pruneCommandLog();
  };

  // 查询历史帧领头是否处于按住状态（供气球奶蛙波浪漂浮使用）
  Swarm.prototype._wasHeldAtFrame = function (targetFrame) {
    var held = this.inputHeld;
    for (var i = this.commandLog.length - 1; i >= 0; i--) {
      var cmd = this.commandLog[i];
      if (cmd.frame <= targetFrame) {
        return cmd.type === 'press';
      }
    }
    return held;
  };

  // 巨无霸合体物理 + 激光变珍珠技能
  Swarm.prototype._updateGiant = function (dt, inp, resolveGround, cb, worldApi) {
    var g = this.giantState;
    g.laserPulse += dt * 10;
    if (this.giantStepFlash > 0) this.giantStepFlash = Math.max(0, this.giantStepFlash - dt);

    if (inp.pressed) g.jumpBufferTimer = P.JUMP_BUFFER_TIME;
    if (inp.released) {
      g.isJumpHolding = false;
      if (g.vy < -180) g.vy *= 0.62;
    }

    if (g.onGround) {
      g.coyoteTimer = P.COYOTE_TIME;
    } else {
      g.coyoteTimer = Math.max(0, g.coyoteTimer - dt);
    }

    if (g.jumpBufferTimer > 0) {
      if (g.onGround || g.coyoteTimer > 0) {
        g.vy = -590;
        g.onGround = false;
        g.coyoteTimer = 0;
        g.jumpBufferTimer = 0;
        g.jumpHoldTimer = 0.2;
        g.isJumpHolding = true;
        g.scaleX = 0.84;
        g.scaleY = 1.2;
        if (NR.Audio && NR.Audio.playJump) NR.Audio.playJump(0.68);
        if (cb.onJump) cb.onJump(g);
      } else {
        g.jumpBufferTimer = Math.max(0, g.jumpBufferTimer - dt);
      }
    }

    if (g.isJumpHolding && inp.held && g.jumpHoldTimer > 0 && g.vy < 0) {
      g.vy += -860 * dt;
      g.jumpHoldTimer = Math.max(0, g.jumpHoldTimer - dt);
    } else {
      g.isJumpHolding = false;
    }

    var prevFootY = g.y + g.h;
    g.vy = Math.min(P.MAX_FALL_SPEED, g.vy + P.GRAVITY * 1.05 * dt);
    g.y += g.vy * dt;

    // 巨无霸体格庞大，跨跃普通深坑不坠落（除非主动掉入超宽深渊也会稳踏最低基线）
    var gY = resolveGround(g.x + g.w * 0.5, prevFootY, g.w);
    var safeFloorY = gY != null && isFinite(gY) ? gY : P.GROUND_Y;
    if (g.vy >= 0 && g.y + g.h >= safeFloorY) {
      var landedHard = !g.onGround && g.vy > 180;
      g.y = safeFloorY - g.h;
      g.vy = 0;
      g.onGround = true;
      if (landedHard) {
        g.scaleX = 1.24;
        g.scaleY = 0.78;
        this.giantStepFlash = 0.25;
        if (cb.onGiantStep) cb.onGiantStep(g.x + g.w * 0.5, safeFloorY, 1.0);
      }
    } else {
      g.onGround = false;
    }

    // 巨无霸重踏脚步节奏
    if (g.onGround) {
      g.runPhase += dt * 7.5;
      var parity = Math.floor(g.runPhase / Math.PI);
      if (parity !== g.stepParity) {
        g.stepParity = parity;
        g.scaleX = 1.1;
        g.scaleY = 0.91;
        if (cb.onGiantStep) cb.onGiantStep(g.x + g.w * 0.5, g.y + g.h, 0.45);
      }
    }

    g.scaleX = lerp(g.scaleX, 1, Math.min(1, dt * 10));
    g.scaleY = lerp(g.scaleY, 1, Math.min(1, dt * 10));

    // 同步隐藏队员坐标，保证变身结束时原地无缝还原
    for (var i = 0; i < this.members.length; i++) {
      this.members[i].x = this.members[i].targetX;
      this.members[i].y = g.y + g.h - this.members[i].h;
    }

    // 巨无霸眼部激光自动将前方视野陷阱与载具转化为珍珠
    if (worldApi) {
      var beam = this.getLaserBeamRect();
      if (beam && worldApi.traps) {
        for (var t = worldApi.traps.length - 1; t >= 0; t--) {
          var tr = worldApi.traps[t];
          if (!tr || tr.removed || tr.destroyed) continue;
          if (boxesOverlap(beam, tr)) {
            tr.destroyed = true;
            tr.removed = true;
            var px = tr.x + tr.w * 0.5;
            var py = tr.y + tr.h * 0.5;
            if (worldApi.spawnPearlsAt) worldApi.spawnPearlsAt(px, py, 3);
            if (NR.Audio && NR.Audio.playCrushTrap) NR.Audio.playCrushTrap();
            if (cb.onLaserConvert) cb.onLaserConvert(tr, px, py);
          }
        }
      }
      if (beam && worldApi.vehicles) {
        for (var v = 0; v < worldApi.vehicles.length; v++) {
          var veh = worldApi.vehicles[v];
          if (!veh || veh.flipped || veh.destroyed) continue;
          if (boxesOverlap(beam, veh)) {
            veh.flipped = true;
            veh.destroyed = true;
            var vx = veh.x + veh.w * 0.5;
            var vy = veh.y + veh.h * 0.5;
            if (worldApi.spawnPearlsAt) worldApi.spawnPearlsAt(vx, vy, 5);
            if (NR.Audio && NR.Audio.playFlipVehicle) NR.Audio.playFlipVehicle(veh.tier || 1);
            if (cb.onLaserConvert) cb.onLaserConvert(veh, vx, vy);
          }
        }
      }
    }
  };

  // 【飞碟奶蛙】每 1.5 秒牵引克隆 1 名新队员
  Swarm.prototype._updateUfoSkill = function (dt, cb) {
    var leader = this.getLeader();
    var targetX = leader ? leader.x - 16 : P.LEADER_ANCHOR_X - 16;
    var targetY = leader ? Math.max(72, leader.y - 118) : 130;

    this.ufoHoverX = lerp(this.ufoHoverX, targetX, Math.min(1, dt * 6));
    this.ufoHoverY = lerp(this.ufoHoverY, targetY, Math.min(1, dt * 5));
    if (this.ufoBeamFlash > 0) this.ufoBeamFlash = Math.max(0, this.ufoBeamFlash - dt);

    this.ufoTimer -= dt;
    if (this.ufoTimer <= 0) {
      this.ufoTimer = SWARM_TRANSFORMS.ufo.cloneInterval; // 严格每 1.5 秒
      this.ufoBeamFlash = 0.55;
      var dropX = this.ufoHoverX + (Math.random() - 0.5) * 26;
      var dropY = this.ufoHoverY + 34;

      this.cloneBeams.push({
        x: dropX,
        topY: this.ufoHoverY + 18,
        botY: Math.min(P.GROUND_Y, leader ? leader.y + leader.h : P.GROUND_Y),
        life: 0.45,
        maxLife: 0.45
      });

      this.addMember(dropX, dropY, null, cb);
    }
  };

  // 【忍者奶蛙】接近障碍时自动挥出荷叶斩击劈碎陷阱
  Swarm.prototype._updateNinjaAutoSlash = function (dt, worldApi, cb) {
    if (this.ninjaSlashTimer > 0) {
      this.ninjaSlashTimer = Math.max(0, this.ninjaSlashTimer - dt);
    }
    if (!worldApi || !worldApi.traps || this.ninjaSlashTimer > 0) return;

    var slashBox = this.getNinjaSlashRect();
    if (!slashBox) return;

    for (var i = 0; i < worldApi.traps.length; i++) {
      var tr = worldApi.traps[i];
      if (!tr || tr.removed || tr.destroyed) continue;
      if (boxesOverlap(slashBox, tr)) {
        tr.destroyed = true;
        tr.removed = true;
        this.ninjaSlashTimer = SWARM_TRANSFORMS.ninja.slashCooldown;
        var sx = tr.x + tr.w * 0.5;
        var sy = tr.y + tr.h * 0.5;
        this.triggerNinjaSlashEffect(sx, sy);
        if (worldApi.spawnPearlsAt) worldApi.spawnPearlsAt(sx, sy, 2);
        if (NR.Audio && NR.Audio.playCrushTrap) NR.Audio.playCrushTrap();
        if (cb.onNinjaSlash) cb.onNinjaSlash(tr, sx, sy);
        break;
      }
    }
  };

  Swarm.prototype._updateEffects = function (dt) {
    for (var i = this.slashEffects.length - 1; i >= 0; i--) {
      this.slashEffects[i].life -= dt;
      if (this.slashEffects[i].life <= 0) this.slashEffects.splice(i, 1);
    }
    for (var j = this.afterimages.length - 1; j >= 0; j--) {
      this.afterimages[j].alpha -= dt * 2.4;
      this.afterimages[j].x -= 130 * dt;
      if (this.afterimages[j].alpha <= 0) this.afterimages.splice(j, 1);
    }
    for (var k = this.cloneBeams.length - 1; k >= 0; k--) {
      this.cloneBeams[k].life -= dt;
      if (this.cloneBeams[k].life <= 0) this.cloneBeams.splice(k, 1);
    }
  };

  // =========================================================================
  // 4. 渲染系统（全自动支持 ASSETS_CONFIG 贴图 + 占位图形 + 弹性形变 + 变身特效）
  // =========================================================================
  Swarm.prototype.draw = function (ctx, timeSec) {
    if (this.members.length === 0) return;
    var t = timeSec || 0;

    // 1. 铁头奶蛙高速冲刺残影
    for (var a = 0; a < this.afterimages.length; a++) {
      var img = this.afterimages[a];
      ctx.save();
      ctx.globalAlpha = Math.max(0, img.alpha * 0.55);
      if (NR.Assets && NR.Assets.draw) {
        NR.Assets.draw(ctx, img.assetKey, img.x, img.y, img.w, img.h, {
          color: '#FB923C',
          stroke: '#C2410C',
          hideLabel: true
        });
      }
      ctx.restore();
    }

    // 2. 巨无霸合体模式渲染（占半屏 + 双眸激光束）
    if (this.transformId === 'giant') {
      this._drawGiant(ctx, t);
      return;
    }

    // 3. 飞碟克隆牵引光柱（位于队员后层）
    this._drawCloneBeams(ctx);

    // 4. 从队尾到领头依次绘制奶黄大军（确保领头大笑奶蛙始终在最前面醒目显示）
    var isBalloon = this.transformId === 'balloon';
    var isNinja = this.transformId === 'ninja';
    var isIronhead = this.transformId === 'ironhead';

    for (var i = this.members.length - 1; i >= 0; i--) {
      var m = this.members[i];
      if (!m.alive) continue;
      this._drawMember(ctx, m, t, isBalloon, isNinja, isIronhead);
    }

    // 5. 飞碟奶蛙顶部护航 UFO
    if (this.transformId === 'ufo') {
      this._drawUfoCraft(ctx, t);
    }

    // 6. 忍者奶蛙自动斩击刀光
    this._drawSlashEffects(ctx);
  };

  Swarm.prototype._drawMember = function (ctx, m, timeSec, isBalloon, isNinja, isIronhead) {
    // 无敌保护期柔和闪烁
    if (m.spawnInvuln > 0 && Math.floor(timeSec * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.58;
    } else {
      ctx.save();
    }

    var footX = m.x + m.w * 0.5;
    var footY = m.y + m.h;

    // 奔跑节奏附加弹性形变（代码驱动 Squash & Stretch）
    var runPulse = m.onGround ? Math.sin(m.runPhase * 2) * 0.08 : 0;
    var sx = m.scaleX + runPulse;
    var sy = m.scaleY - runPulse;
    var hopY = m.onGround ? -Math.abs(Math.sin(m.runPhase)) * 5 : 0;

    // 接地椭圆投影
    if (m.onGround) {
      ctx.fillStyle = 'rgba(67, 39, 17, 0.22)';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 1, m.w * 0.44 * sx, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(footX, footY + hopY);

    // 气球奶蛙：头顶系彩色气球与细绳
    if (isBalloon) {
      var sway = Math.sin(timeSec * 5.2 + m.uid) * 4;
      ctx.strokeStyle = 'rgba(110, 71, 37, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -m.h * sy + 4);
      ctx.quadraticCurveTo(sway * 0.5, -m.h * sy - 14, sway, -m.h * sy - 28);
      ctx.stroke();

      ctx.fillStyle = m.balloonColor;
      ctx.strokeStyle = '#6E4725';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sway, -m.h * sy - 38, 12, 14.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(sway - 4, -m.h * sy - 43, 3.2, 5.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 普通滑翔状态：头顶撑起小荷叶伞（还原长按滑翔视觉提示）
    if (!isBalloon && m.isGliding) {
      ctx.fillStyle = '#5FD07A';
      ctx.strokeStyle = '#256F3C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -m.h * sy - 8, m.w * 0.56, 7.5, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 空中二段跳空翻或奔跑微倾
    ctx.rotate(m.tilt + m.flipAngle);
    ctx.scale(sx, sy);

    // 核心角色绘制：统一经 NR.Assets.draw，自动兼容贴图与清晰中文代号占位图形
    if (NR.Assets && NR.Assets.draw) {
      NR.Assets.draw(ctx, m.assetKey, -m.w * 0.5, -m.h, m.w, m.h, {
        fontSize: m.isLeader ? 11 : 10,
        animPhase: m.runPhase,
        inAir: !m.onGround,
        drawShadow: false,
        showAura: !!m.isEasterEgg
      });
    } else {
      ctx.fillStyle = '#FFD84D';
      ctx.fillRect(-m.w * 0.5, -m.h, m.w, m.h);
    }

    // 稀有彩蛋「奔跑奶蛙」头顶金色小星标（非领头且非铁头时显示，方便队列中一眼认出）
    if (m.isEasterEgg && !m.isLeader && !isIronhead) {
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -m.h - 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 领头大笑奶蛙头顶小皇冠标识，一眼锁定领头
    if (m.isLeader && !isIronhead) {
      ctx.fillStyle = '#FF8C2B';
      ctx.strokeStyle = '#6E4725';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-8, -m.h + 1);
      ctx.lineTo(-10, -m.h - 8);
      ctx.lineTo(-3, -m.h - 4);
      ctx.lineTo(0, -m.h - 10);
      ctx.lineTo(3, -m.h - 4);
      ctx.lineTo(10, -m.h - 8);
      ctx.lineTo(8, -m.h + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 【忍者奶蛙】红色/翡翠忍者额带 + 飘带
    if (isNinja) {
      ctx.fillStyle = '#10B981';
      ctx.fillRect(-m.w * 0.5, -m.h + 6, m.w, 6);
      ctx.strokeStyle = '#065F46';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-m.w * 0.5, -m.h + 6, m.w, 6);

      var tailWave = Math.sin(timeSec * 18 + m.uid) * 4;
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-m.w * 0.5, -m.h + 9);
      ctx.quadraticCurveTo(-m.w * 0.5 - 8, -m.h + 7 + tailWave, -m.w * 0.5 - 15, -m.h + 12 - tailWave);
      ctx.stroke();
    }

    // 【铁头奶蛙】亮银铁头盔 + 前冲金焰光环
    if (isIronhead) {
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -m.h + 10, m.w * 0.56, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 头盔反光条 + 警示撞角
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-5, -m.h + 2, 6, 2.5, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(m.w * 0.44, -m.h + 6);
      ctx.lineTo(m.w * 0.72, -m.h + 1);
      ctx.lineTo(m.w * 0.52, -m.h + 13);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  };

  Swarm.prototype._drawGiant = function (ctx, timeSec) {
    var g = this.giantState;
    var footX = g.x + g.w * 0.5;
    var footY = g.y + g.h;
    var stompBob = g.onGround ? -Math.abs(Math.sin(g.runPhase)) * 10 : 0;

    ctx.save();

    // 1. 巨无霸眼部金色彩虹激光束（扫射前方将障碍变珍珠）
    var eyeX = g.x + g.w * 0.76;
    var eyeY = g.y + g.h * 0.25 + stompBob;
    var beamLen = SWARM_TRANSFORMS.giant.laserRange;
    var pulseW = 14 + Math.sin(timeSec * 28) * 4;

    var laserGrad = ctx.createLinearGradient(eyeX, eyeY, eyeX + beamLen, eyeY + 135);
    laserGrad.addColorStop(0, 'rgba(255, 250, 180, 0.95)');
    laserGrad.addColorStop(0.45, 'rgba(255, 183, 3, 0.78)');
    laserGrad.addColorStop(1, 'rgba(255, 107, 147, 0.08)');

    ctx.fillStyle = laserGrad;
    ctx.beginPath();
    ctx.moveTo(eyeX, eyeY - pulseW * 0.45);
    ctx.lineTo(eyeX + beamLen, eyeY + 86);
    ctx.lineTo(eyeX + beamLen, eyeY + 168);
    ctx.lineTo(eyeX, eyeY + pulseW * 0.45);
    ctx.closePath();
    ctx.fill();

    // 激光中心亮白芯线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(eyeX, eyeY);
    ctx.lineTo(eyeX + beamLen * 0.85, eyeY + 112);
    ctx.stroke();

    // 2. 巨大落地阴影
    ctx.fillStyle = 'rgba(67, 39, 17, 0.28)';
    ctx.beginPath();
    ctx.ellipse(footX, footY + 3, g.w * 0.55 * g.scaleX, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 合体巨无霸主体（占画布近半屏高度）
    ctx.translate(footX, footY + stompBob);
    ctx.scale(g.scaleX, g.scaleY);

    if (NR.Assets && NR.Assets.draw) {
      NR.Assets.draw(ctx, 'leader_naigua', -g.w * 0.5, -g.h, g.w, g.h, {
        label: '巨无霸奶蛙 ×' + this.members.length,
        fontSize: 18,
        color: '#FFD23F',
        stroke: '#7C2D12'
      });
    }

    // 巨无霸金色王冠与发光眼
    ctx.fillStyle = '#FFB703';
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, -g.h + 4);
    ctx.lineTo(-42, -g.h - 26);
    ctx.lineTo(-14, -g.h - 12);
    ctx.lineTo(0, -g.h - 34);
    ctx.lineTo(14, -g.h - 12);
    ctx.lineTo(42, -g.h - 26);
    ctx.lineTo(34, -g.h + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(g.w * 0.24, -g.h * 0.75, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  Swarm.prototype._drawCloneBeams = function (ctx) {
    for (var i = 0; i < this.cloneBeams.length; i++) {
      var b = this.cloneBeams[i];
      var a = clamp(b.life / b.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.52;
      var grad = ctx.createLinearGradient(b.x, b.topY, b.x, b.botY);
      grad.addColorStop(0, '#6EE7B7');
      grad.addColorStop(1, 'rgba(167, 139, 250, 0.05)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.x - 14, b.topY);
      ctx.lineTo(b.x + 14, b.topY);
      ctx.lineTo(b.x + 42, b.botY);
      ctx.lineTo(b.x - 42, b.botY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };

  Swarm.prototype._drawUfoCraft = function (ctx, timeSec) {
    var x = this.ufoHoverX;
    var y = this.ufoHoverY + Math.sin(timeSec * 4.5) * 6;

    ctx.save();
    ctx.translate(x, y);

    // 克隆充能光环
    if (this.ufoBeamFlash > 0) {
      ctx.fillStyle = 'rgba(52, 211, 153, ' + (this.ufoBeamFlash * 0.6) + ')';
      ctx.beginPath();
      ctx.arc(0, 14, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // 透明玻璃穹顶
    ctx.fillStyle = 'rgba(196, 181, 253, 0.85)';
    ctx.strokeStyle = '#4C1D95';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -4, 18, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 碟身
    ctx.fillStyle = '#FFD94A';
    ctx.strokeStyle = '#6E4725';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 跑马彩灯
    var lights = [-20, -7, 7, 20];
    for (var i = 0; i < lights.length; i++) {
      var on = Math.floor(timeSec * 8 + i) % 2 === 0;
      ctx.fillStyle = on ? '#34D399' : '#FF6B93';
      ctx.beginPath();
      ctx.arc(lights[i], 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 清晰中文代号
    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#432711';
    ctx.fillText('飞碟', 0, -10);

    ctx.restore();
  };

  Swarm.prototype._drawSlashEffects = function (ctx) {
    for (var i = 0; i < this.slashEffects.length; i++) {
      var s = this.slashEffects[i];
      var a = clamp(s.life / s.maxLife, 0, 1);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 9 * a + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-16, 0, 40, -0.9, 0.9);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5 * a + 1;
      ctx.beginPath();
      ctx.arc(-16, 0, 40, -0.75, 0.75);
      ctx.stroke();
      ctx.restore();
    }
  };

  NR.Swarm = Swarm;
  NR.SwarmMember = SwarmMember;
  NR.SWARM_TRANSFORMS = SWARM_TRANSFORMS;
  NR.SWARM_TRANSFORM_ORDER = SWARM_TRANSFORM_ORDER;
})(window);
