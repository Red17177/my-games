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
      canCrushVehicles: true,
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
      { id: 'laughFrog', assetKey: 'member_laughFrog', name: '大笑奶蛙', w: 40, h: 44, weight: 1.4, isDefault: true },
      { id: 'eggFrog', assetKey: 'member_eggFrog', name: '蛋蛋奶蛙', w: 36, h: 40, weight: 1.0 },
      { id: 'swirlFrog', assetKey: 'member_swirlFrog', name: '螺旋奶蛙', w: 38, h: 42, weight: 1.0 },
      { id: 'crawlFrog', assetKey: 'member_crawlFrog', name: '趴地奶蛙', w: 44, h: 30, weight: 1.0 },
      { id: 'heartFrog', assetKey: 'member_heartFrog', name: '比心奶蛙', w: 38, h: 42, weight: 1.0 },
      { id: 'miniFrog', assetKey: 'member_miniFrog', name: '小奶蛙', w: 30, h: 32, weight: 1.0 },
      { id: 'milkBunny', assetKey: 'member_milkBunny', name: '奶兔', w: 34, h: 44, weight: 1.0 },
      { id: 'milkChick', assetKey: 'member_milkChick', name: '奶鸡', w: 36, h: 38, weight: 1.0 }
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
    this.roleId = this.isLeader && !this.isEasterEgg ? 'laughFrog' : (cfg.roleId || 'laughFrog');
    this.assetKey = this.isLeader && !this.isEasterEgg ? 'leader_naigua' : (cfg.assetKey || 'member_laughFrog');
    this.name = this.isLeader && !this.isEasterEgg ? '大笑奶蛙' : (cfg.name || '大笑奶蛙');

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
      roleId: 'laughFrog',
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

  Swarm.prototype.hasEasterRunner = function () {
    return this.getRunnerCount() > 0;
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
          m.roleId = 'laughFrog';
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

      // 铁头奶蛙高速冲刺残影 / 忍者奶蛙挥砍与空翻残影
      if (isIronhead && this.frameTick % 3 === 0 && i < 6) {
        this.afterimages.push({
          kind: 'ironhead',
          x: m.x,
          y: m.y,
          w: m.w,
          h: m.h,
          roleId: m.roleId,
          assetKey: m.assetKey,
          isEasterEgg: !!m.isEasterEgg,
          alpha: 0.44
        });
      } else if (isNinja && (m.slashFlash > 0 || m.flipSpin !== 0) && this.frameTick % 2 === 0 && i < 4) {
        this.afterimages.push({
          kind: 'ninja',
          x: m.x,
          y: m.y,
          w: m.w,
          h: m.h,
          roleId: m.roleId,
          assetKey: m.assetKey,
          isEasterEgg: !!m.isEasterEgg,
          alpha: 0.48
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
            var vx = veh.x + veh.w * 0.5;
            var vy = veh.y + veh.h * 0.5;
            if (cb.onTransformDestroyVehicle) {
              cb.onTransformDestroyVehicle(veh, 'giant', vx, vy);
            } else {
              veh.flipped = true;
              veh.destroyed = true;
              if (worldApi.spawnPearlsAt) worldApi.spawnPearlsAt(vx, vy, 5);
              if (NR.Audio && NR.Audio.playFlipVehicle) NR.Audio.playFlipVehicle(veh.tier || 1);
              if (cb.onLaserConvert) cb.onLaserConvert(veh, vx, vy);
            }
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

  // 【忍者奶蛙】接近障碍或载具时自动挥出荷叶斩击劈碎陷阱/劈开载具
  Swarm.prototype._updateNinjaAutoSlash = function (dt, worldApi, cb) {
    if (this.ninjaSlashTimer > 0) {
      this.ninjaSlashTimer = Math.max(0, this.ninjaSlashTimer - dt);
    }
    if (!worldApi || this.ninjaSlashTimer > 0) return;

    var slashBox = this.getNinjaSlashRect();
    if (!slashBox) return;

    if (worldApi.traps) {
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
          return;
        }
      }
    }

    if (worldApi.vehicles) {
      for (var v = 0; v < worldApi.vehicles.length; v++) {
        var veh = worldApi.vehicles[v];
        if (!veh || veh.flipped || veh.destroyed) continue;
        if (boxesOverlap(slashBox, veh)) {
          this.ninjaSlashTimer = SWARM_TRANSFORMS.ninja.slashCooldown;
          var vx = veh.x + veh.w * 0.5;
          var vy = veh.y + veh.h * 0.5;
          if (cb.onTransformDestroyVehicle) {
            cb.onTransformDestroyVehicle(veh, 'ninja', vx, vy);
          } else {
            veh.flipped = true;
            veh.destroyed = true;
            this.triggerNinjaSlashEffect(vx, vy);
            if (worldApi.spawnPearlsAt) worldApi.spawnPearlsAt(vx, vy, 4);
            if (NR.Audio && NR.Audio.playFlipVehicle) NR.Audio.playFlipVehicle(veh.tier || 1);
            if (cb.onNinjaSlash) cb.onNinjaSlash(veh, vx, vy);
          }
          return;
        }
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
  // 4. 拟 3D 哑光粘土 Canvas 渲染引擎（保留贴图优先与奔跑奶蛙原样绘制）
  // =========================================================================
  var ROLE_ALIAS_MAP = {
    leader_naigua: 'laughFrog',
    member_laughFrog: 'laughFrog',
    naidan: 'eggFrog',
    member_naidan: 'eggFrog',
    member_eggFrog: 'eggFrog',
    member_swirlFrog: 'swirlFrog',
    member_crawlFrog: 'crawlFrog',
    member_heartFrog: 'heartFrog',
    xiaonaigua: 'miniFrog',
    member_xiaonaigua: 'miniFrog',
    member_miniFrog: 'miniFrog',
    naitu: 'milkBunny',
    member_naitu: 'milkBunny',
    member_milkBunny: 'milkBunny',
    naiji: 'milkChick',
    member_naiji: 'milkChick',
    member_milkChick: 'milkChick'
  };

  function isRunnerEasterEgg(m) {
    return !!(m && (m.isEasterEgg || m.roleId === 'runner_naigua' || m.assetKey === 'member_runner_naigua'));
  }

  function resolveClayRoleId(m) {
    if (!m) return 'laughFrog';
    var raw = m.roleId || m.assetKey || 'laughFrog';
    return ROLE_ALIAS_MAP[raw] || raw;
  }

  function getLoadedCustomImage(assetKey, isLeader) {
    if (!NR.Assets || typeof NR.Assets.getImage !== 'function') return null;
    var img = NR.Assets.getImage(assetKey);
    if (img) return img;
    if (isLeader && assetKey === 'leader_naigua') {
      return NR.Assets.getImage('member_laughFrog');
    }
    return null;
  }

  // 哑光奶黄粘土核心径向渐变（亮黄 #FFE869 → 明黄 #FFD238 → 背光暖橘 #DE941C）
  function makeClayGrad(ctx, hiX, hiY, cx, cy, r) {
    var g = ctx.createRadialGradient(hiX, hiY, Math.max(1, r * 0.08), cx, cy, Math.max(2, r));
    g.addColorStop(0, '#FFF29C');
    g.addColorStop(0.24, '#FFE869');
    g.addColorStop(0.62, '#FFD238');
    g.addColorStop(0.88, '#EBA524');
    g.addColorStop(1, '#DE941C');
    return g;
  }

  // 远侧/暗部柔和暖黄粘土渐变
  function makeFarClayGrad(ctx, hiX, hiY, cx, cy, r) {
    var g = ctx.createRadialGradient(hiX, hiY, Math.max(1, r * 0.1), cx, cy, Math.max(2, r));
    g.addColorStop(0, '#F8DC64');
    g.addColorStop(0.55, '#EAB92C');
    g.addColorStop(1, '#CE8418');
    return g;
  }

  // 柔和无边地面接触椭圆阴影
  function drawSoftGroundShadow(ctx, cx, cy, rx, ry, alpha) {
    var r = Math.max(rx, 4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, Math.max(0.15, ry / r));
    var g = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
    g.addColorStop(0, 'rgba(72, 44, 16, ' + (alpha != null ? alpha : 0.28) + ')');
    g.addColorStop(0.62, 'rgba(72, 44, 16, ' + ((alpha != null ? alpha : 0.28) * 0.45) + ')');
    g.addColorStop(1, 'rgba(72, 44, 16, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 哑光柔光斑（营造 3D 粘土漫反射，不刺眼）
  function drawMatteSheen(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    var r = Math.max(rx, ry, 2);
    ctx.scale(rx / r, ry / r);
    var g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, r);
    g.addColorStop(0, 'rgba(255, 253, 232, ' + (alpha != null ? alpha : 0.52) + ')');
    g.addColorStop(1, 'rgba(255, 253, 232, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 统一标志性薄荷绿眼圈（#89CCA0）+ 大黑眼珠 + 亮白高光（无生硬黑边）
  function drawMintClayEye(ctx, x, y, r, lookX, lookY, squint) {
    var lx = lookX || 0;
    var ly = lookY || 0;
    var sy = squint ? 0.72 : 1.0;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, sy);

    // 眼窝微凹柔和阴影
    ctx.fillStyle = 'rgba(176, 118, 22, 0.24)';
    ctx.beginPath();
    ctx.arc(0.4, 0.8, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // 薄荷绿立体粘土眼圈
    var ringGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.1, 0, 0, r * 1.06);
    ringGrad.addColorStop(0, '#BCEECA');
    ringGrad.addColorStop(0.54, '#89CCA0');
    ringGrad.addColorStop(1, '#5E9E75');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 深黑大眼珠
    var pr = r * 0.62;
    var px = lx * r * 0.2;
    var py = ly * r * 0.16;
    var pupilGrad = ctx.createRadialGradient(px - pr * 0.25, py - pr * 0.25, pr * 0.1, px, py, pr);
    pupilGrad.addColorStop(0, '#2D2926');
    pupilGrad.addColorStop(0.45, '#151311');
    pupilGrad.addColorStop(1, '#0A0908');
    ctx.fillStyle = pupilGrad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    // 主高光点 + 副反光微点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.arc(px - pr * 0.32, py - pr * 0.34, Math.max(0.85, pr * 0.34), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(px + pr * 0.26, py + pr * 0.28, Math.max(0.45, pr * 0.14), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 柔和腮红
  function drawSoftBlush(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.translate(x, y);
    var r = Math.max(rx, ry, 2);
    ctx.scale(rx / r, ry / r);
    var g = ctx.createRadialGradient(0, 0, 0.4, 0, 0, r);
    g.addColorStop(0, 'rgba(255, 128, 146, ' + (alpha != null ? alpha : 0.44) + ')');
    g.addColorStop(1, 'rgba(255, 128, 146, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 手脚渐变肢体（奶黄平滑过渡至 #5A5036 深灰棕末端，无黑边）
  function drawClayLimb(ctx, x1, y1, cx, cy, x2, y2, width, pawRx, pawRy, pawRot, darkTip, isFar) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var g = ctx.createLinearGradient(x1, y1, x2, y2);
    if (isFar) {
      g.addColorStop(0, '#E8B528');
      g.addColorStop(0.58, '#D7951B');
      if (darkTip) {
        g.addColorStop(0.84, '#6E6142');
        g.addColorStop(1, '#4C432D');
      } else {
        g.addColorStop(1, '#CC8616');
      }
    } else {
      g.addColorStop(0, '#FFE869');
      g.addColorStop(0.46, '#FFD238');
      if (darkTip) {
        g.addColorStop(0.8, '#7A6C4B');
        g.addColorStop(1, '#5A5036');
      } else {
        g.addColorStop(1, '#E29A1E');
      }
    }

    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();

    if (pawRx > 0 && pawRy > 0) {
      ctx.save();
      ctx.translate(x2, y2);
      ctx.rotate(pawRot || 0);
      var pr = Math.max(pawRx, pawRy);
      var pg = ctx.createRadialGradient(-pawRx * 0.25, -pawRy * 0.3, 0.6, 0, 0, pr * 1.15);
      if (darkTip) {
        pg.addColorStop(0, isFar ? '#6D6043' : '#7E704F');
        pg.addColorStop(0.6, isFar ? '#504630' : '#5A5036');
        pg.addColorStop(1, '#3B3423');
      } else {
        pg.addColorStop(0, isFar ? '#F3CE56' : '#FFE869');
        pg.addColorStop(0.65, isFar ? '#DF9E20' : '#FFD238');
        pg.addColorStop(1, '#CF8718');
      }
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(0, 0, pawRx, pawRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // 领头 / 巨无霸专用 3D 哑光金冠（无黑边）
  function drawClayCrown(ctx, x, y, scale) {
    var sc = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    var g = ctx.createLinearGradient(-10, -14, 10, 4);
    g.addColorStop(0, '#FFF5A8');
    g.addColorStop(0.45, '#FFC738');
    g.addColorStop(1, '#D97B12');
    ctx.fillStyle = g;

    ctx.beginPath();
    ctx.moveTo(-9.5, 2);
    ctx.quadraticCurveTo(-11.5, -5, -10.5, -9.5);
    ctx.quadraticCurveTo(-6.5, -5.5, -4, -6);
    ctx.quadraticCurveTo(-1.8, -11.5, 0, -13);
    ctx.quadraticCurveTo(1.8, -11.5, 4, -6);
    ctx.quadraticCurveTo(6.5, -5.5, 10.5, -9.5);
    ctx.quadraticCurveTo(11.5, -5, 9.5, 2);
    ctx.quadraticCurveTo(0, 4.5, -9.5, 2);
    ctx.closePath();
    ctx.fill();

    // 冠尖小圆珠与高光
    var tips = [
      [-10.2, -9.8, 1.8],
      [0, -13.2, 2.2],
      [10.2, -9.8, 1.8]
    ];
    for (var i = 0; i < tips.length; i++) {
      var bg = ctx.createRadialGradient(tips[i][0] - 0.6, tips[i][1] - 0.6, 0.3, tips[i][0], tips[i][1], tips[i][2]);
      bg.addColorStop(0, '#FFFDF0');
      bg.addColorStop(0.5, '#FFE066');
      bg.addColorStop(1, '#D98216');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(tips[i][0], tips[i][1], tips[i][2], 0, Math.PI * 2);
      ctx.fill();
    }

    // 中央暖红宝石光泽
    var gem = ctx.createRadialGradient(-0.6, -2.6, 0.3, 0, -2, 2.5);
    gem.addColorStop(0, '#FFC2D1');
    gem.addColorStop(0.5, '#FF5C8A');
    gem.addColorStop(1, '#BE185D');
    ctx.fillStyle = gem;
    ctx.beginPath();
    ctx.arc(0, -2, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 普通长按滑翔：柔和拟 3D 荷叶伞（无黑边）
  function drawClayLotusUmbrella(ctx, yTop, w) {
    ctx.save();
    ctx.translate(0, yTop);

    // 嫩绿叶柄
    var stemG = ctx.createLinearGradient(-2, 0, 2, 12);
    stemG.addColorStop(0, '#86EFAC');
    stemG.addColorStop(1, '#2D8A4E');
    ctx.strokeStyle = stemG;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.quadraticCurveTo(-2, 7, 0, 12);
    ctx.stroke();

    // 柔和渐变荷叶穹顶
    var rx = w * 0.62;
    var ry = 9;
    var leafG = ctx.createRadialGradient(-rx * 0.28, -ry * 0.5, 2, 0, 0, rx * 1.1);
    leafG.addColorStop(0, '#A7F3B8');
    leafG.addColorStop(0.5, '#58C778');
    leafG.addColorStop(1, '#2D8A4E');
    ctx.fillStyle = leafG;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, -0.05, 0, Math.PI * 2);
    ctx.fill();

    drawMatteSheen(ctx, -rx * 0.26, -ry * 0.25, rx * 0.36, ry * 0.36, -0.15, 0.42);
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 8 种奶黄家族角色拟 3D 哑光粘土精细绘制（锚点均在脚底正中 (0, 0)）
  // -------------------------------------------------------------------------

  // 1. 大笑奶蛙（laughFrog）：头肩一体梨形 + #F7E6C4 圆肚皮 + #5A5036 灰棕渐变手脚 + 双手抱腹 + 呆萌扁嘴 / 仰头大笑切换
  function drawLaughFrogClay(ctx, w, h, phase, timeSec, opts) {
    var o = opts || {};
    var stride = Math.sin(phase);
    var inAir = !!o.inAir;
    var uid = o.uid || 1;
    var isLaughing = o.forceLaugh || inAir || Math.sin(timeSec * 2.5 + uid * 1.9) > 0.18;
    var headPitch = isLaughing ? -0.14 - Math.max(0, Math.sin(timeSec * 9 + uid)) * 0.05 : 0.02;

    var s = Math.min(w / 54, h / 62);
    ctx.save();
    ctx.scale(s, s);

    // 远侧小脚（向后/前交替蹬步）
    var farLeg = -stride;
    drawClayLimb(
      ctx,
      -5,
      -13,
      -6 + farLeg * 5,
      -6.5,
      -5 + farLeg * 10,
      -2.2 - Math.max(0, farLeg) * 3.5,
      7.4,
      6.4,
      3.1,
      farLeg * 0.22,
      true,
      true
    );

    // 远侧小臂（自然环抱于圆肚皮前侧）
    var hugBob = Math.sin(phase * 2) * 1.1;
    drawClayLimb(
      ctx,
      11,
      -34,
      19,
      -28 + hugBob,
      16.5,
      -21.5 + hugBob,
      6.8,
      4.4,
      3.7,
      0.25,
      true,
      true
    );

    // 主体：头肩一体经典梨形哑光粘土躯干
    ctx.save();
    ctx.rotate(headPitch * 0.35);
    ctx.beginPath();
    ctx.moveTo(-1, -60);
    ctx.bezierCurveTo(9.5, -60, 12.5, -52, 13.5, -43);
    ctx.bezierCurveTo(17.5, -36, 23.5, -28.5, 23.2, -18.5);
    ctx.bezierCurveTo(22.8, -8.2, 13.5, -4.8, 0.5, -5.2);
    ctx.bezierCurveTo(-13.5, -5.6, -21.5, -10.8, -20.5, -21.5);
    ctx.bezierCurveTo(-19.5, -32, -14, -39, -11.5, -46);
    ctx.bezierCurveTo(-10, -54, -8.5, -60, -1, -60);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -9, -50, 1, -26, 44);
    ctx.fill();

    // 内部柔和立体光影 + 浅米色圆肚皮 (#F7E6C4)
    ctx.save();
    ctx.clip();

    var bellyG = ctx.createRadialGradient(5, -25, 2, 7.5, -20.5, 17.5);
    bellyG.addColorStop(0, '#FFFDF4');
    bellyG.addColorStop(0.55, '#F7E6C4');
    bellyG.addColorStop(0.88, '#EBD3A6');
    bellyG.addColorStop(1, 'rgba(235, 211, 166, 0)');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(8.2, -20.5, 16, 13.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 背光下腹暖橘环绕阴影
    var rimG = ctx.createLinearGradient(-14, -22, 6, -3);
    rimG.addColorStop(0, 'rgba(222, 148, 28, 0)');
    rimG.addColorStop(1, 'rgba(186, 108, 12, 0.32)');
    ctx.fillStyle = rimG;
    ctx.fillRect(-24, -18, 52, 18);

    drawMatteSheen(ctx, -6, -51, 9.5, 7.5, -0.3, 0.52);
    ctx.restore();

    // 面部五官（随仰头大笑轻微上抬）
    ctx.save();
    ctx.translate(1, -51);
    ctx.rotate(headPitch);

    // 远侧眼 + 近侧眼（薄荷绿眼圈 #89CCA0 + 大黑眼珠）
    drawMintClayEye(ctx, 10.2, -1.6, 3.8, 0.45, isLaughing ? -0.35 : 0, isLaughing);
    drawMintClayEye(ctx, -0.8, -1.0, 4.9, 0.4, isLaughing ? -0.35 : 0, isLaughing);

    if (isLaughing) {
      // 仰头张大嘴哈哈大笑 + 粉色小舌头 + 腮红
      drawSoftBlush(ctx, -6.5, 3.6, 3.6, 2.3, 0.45);
      drawSoftBlush(ctx, 11.2, 3.2, 2.8, 2.0, 0.38);

      var mouthG = ctx.createLinearGradient(2, 2, 7, 11.5);
      mouthG.addColorStop(0, '#6B281B');
      mouthG.addColorStop(0.55, '#963D2B');
      mouthG.addColorStop(1, '#B34C38');
      ctx.fillStyle = mouthG;
      ctx.beginPath();
      ctx.moveTo(1.2, 3.2);
      ctx.quadraticCurveTo(7.2, 1.8, 12.6, 2.4);
      ctx.quadraticCurveTo(13.2, 10.4, 6.8, 10.6);
      ctx.quadraticCurveTo(1.4, 10.4, 1.2, 3.2);
      ctx.closePath();
      ctx.fill();

      // 柔软小舌头
      var tongueG = ctx.createRadialGradient(7.2, 8.2, 0.5, 7.5, 8.8, 4.5);
      tongueG.addColorStop(0, '#FFB3C1');
      tongueG.addColorStop(1, '#F26B83');
      ctx.fillStyle = tongueG;
      ctx.beginPath();
      ctx.ellipse(7.4, 8.8, 3.6, 2.0, -0.08, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 呆萌小扁嘴微笑
      ctx.strokeStyle = 'rgba(90, 66, 28, 0.84)';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2.4, 4.8);
      ctx.quadraticCurveTo(7.0, 5.8, 11.4, 4.2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // 近侧小脚（与远侧交替奔跑）
    drawClayLimb(
      ctx,
      4.5,
      -12.5,
      5.5 + stride * 5,
      -6,
      6.5 + stride * 10,
      -2.0 - Math.max(0, stride) * 3.5,
      7.8,
      6.8,
      3.3,
      stride * 0.24,
      true,
      false
    );

    // 近侧小臂：标志性双手抱腹（自然搭在圆肚皮上，奔跑轻微起伏）
    var armLift = isLaughing ? -2.2 : 0;
    drawClayLimb(
      ctx,
      -9.5,
      -34,
      -10.5,
      -23 + hugBob,
      2.8,
      -20.5 + hugBob + armLift,
      7.4,
      5.0,
      4.1,
      0.14,
      true,
      false
    );

    ctx.restore();
  }

  // 2. 蛋蛋奶蛙（eggFrog）：光滑圆润椭圆不倒翁，无手脚，Q弹蹦跳
  function drawEggFrogClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 48, h / 54);
    var wobble = Math.sin(phase) * 0.08;
    ctx.save();
    ctx.scale(s, s);
    ctx.rotate(wobble);

    // 光滑圆润蛋形不倒翁主体
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.bezierCurveTo(13.5, -52, 22, -37, 22.5, -21);
    ctx.bezierCurveTo(23, -6.5, 14.5, -1, 0, -1);
    ctx.bezierCurveTo(-14.5, -1, -23, -6.5, -22.5, -21);
    ctx.bezierCurveTo(-22, -37, -13.5, -52, 0, -52);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -8, -40, 0, -24, 36);
    ctx.fill();

    // 不倒翁底部柔和立体阴暗与温润米黄反光
    ctx.save();
    ctx.clip();
    var lowerG = ctx.createRadialGradient(4, -18, 2, 5, -15, 16);
    lowerG.addColorStop(0, 'rgba(255, 250, 226, 0.72)');
    lowerG.addColorStop(0.7, 'rgba(247, 230, 196, 0.4)');
    lowerG.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = lowerG;
    ctx.beginPath();
    ctx.ellipse(5, -15, 15, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    var bottomShade = ctx.createLinearGradient(0, -13, 0, 0);
    bottomShade.addColorStop(0, 'rgba(222, 148, 28, 0)');
    bottomShade.addColorStop(1, 'rgba(180, 106, 12, 0.34)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(-25, -14, 50, 15);

    drawMatteSheen(ctx, -7, -39, 9.5, 7, -0.35, 0.56);
    ctx.restore();

    // 呆萌宽距薄荷绿眼圈 + 小微笑（参考图“奶蛋”神韵）
    drawMintClayEye(ctx, -4.8, -36.5, 4.7, 0.38, 0, false);
    drawMintClayEye(ctx, 10.6, -36.8, 4.3, 0.42, 0, false);

    drawSoftBlush(ctx, -10.2, -31.8, 3.0, 1.9, 0.36);
    drawSoftBlush(ctx, 14.5, -32.2, 2.7, 1.8, 0.34);

    ctx.strokeStyle = 'rgba(92, 67, 28, 0.82)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.8, -31.8);
    ctx.quadraticCurveTo(3.8, -30.5, 6.8, -32.0);
    ctx.stroke();

    ctx.restore();
  }

  // 3. 螺旋奶蛙（swirlFrog）：三层叠起圆润螺旋造型，顶部长出呆萌五官
  function drawSwirlFrogClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 52, h / 58);
    var jiggle1 = Math.sin(phase) * 1.4;
    var jiggle2 = Math.sin(phase - 0.7) * 2.1;
    var jiggle3 = Math.sin(phase - 1.4) * 2.8;

    ctx.save();
    ctx.scale(s, s);

    // 底层：最宽圆润粘土螺旋环
    ctx.fillStyle = makeClayGrad(ctx, -10, -17, 0, -10, 28);
    ctx.beginPath();
    ctx.ellipse(jiggle1 * 0.4, -10.5, 24.5, 10.2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -10, -14.5, 9, 3.2, -0.1, 0.44);

    // 底层与中层交界柔和投影
    ctx.fillStyle = 'rgba(182, 108, 14, 0.25)';
    ctx.beginPath();
    ctx.ellipse(jiggle2 * 0.5, -17.5, 19.2, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 中层：饱满圆润螺旋环
    ctx.fillStyle = makeClayGrad(ctx, -8 + jiggle2 * 0.5, -31, jiggle2 * 0.5, -24, 24);
    ctx.beginPath();
    ctx.ellipse(jiggle2 * 0.5, -24.8, 19.2, 9.8, 0, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -7 + jiggle2 * 0.5, -28.8, 7.2, 3.0, -0.1, 0.48);

    // 中层与顶层交界柔和投影
    ctx.fillStyle = 'rgba(182, 108, 14, 0.24)';
    ctx.beginPath();
    ctx.ellipse(jiggle3 * 0.6, -31.8, 13.5, 4.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // 顶层：软萌尖顶圆润螺旋头（含可爱小翘尖）
    ctx.save();
    ctx.translate(jiggle3 * 0.6, 0);
    ctx.fillStyle = makeClayGrad(ctx, -5, -49, 0, -40, 20);
    ctx.beginPath();
    ctx.moveTo(-13.8, -36);
    ctx.bezierCurveTo(-14.5, -45, -7.5, -51, -1.5, -54.5);
    ctx.bezierCurveTo(2.5, -57.2, 4.5, -58.5, 1.2, -55.8);
    ctx.bezierCurveTo(6.5, -53.5, 14.5, -46, 13.8, -36);
    ctx.bezierCurveTo(13.2, -30.5, 7.5, -28.5, 0, -28.5);
    ctx.bezierCurveTo(-7.5, -28.5, -13.2, -30.5, -13.8, -36);
    ctx.closePath();
    ctx.fill();

    drawMatteSheen(ctx, -4.5, -45, 5.2, 3.6, -0.35, 0.52);

    // 顶层呆萌五官
    drawMintClayEye(ctx, -2.5, -39.5, 3.9, 0.4, 0, false);
    drawMintClayEye(ctx, 8.2, -39.5, 3.5, 0.45, 0, false);

    ctx.strokeStyle = 'rgba(92, 67, 28, 0.84)';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1.2, -35.2);
    ctx.quadraticCurveTo(3.8, -34.2, 6.2, -35.3);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  // 4. 趴地奶蛙（crawlFrog）：四足着地低矮圆胖造型，小短腿高频倒腾
  function drawCrawlFrogClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 62, h / 42);
    // 高频倒腾步态
    var fastA = Math.sin(phase * 1.9);
    var fastB = Math.cos(phase * 1.9);

    ctx.save();
    ctx.scale(s, s);

    // 远侧后腿 + 远侧前腿（高频快速倒腾）
    drawClayLimb(ctx, -14, -10, -16 - fastA * 4, -5, -15 - fastA * 7.5, -2 - Math.max(0, fastA) * 2.5, 6.2, 5.0, 2.7, -fastA * 0.25, true, true);
    drawClayLimb(ctx, 11, -10, 12 + fastB * 4, -5, 13 + fastB * 7.5, -2 - Math.max(0, fastB) * 2.5, 6.2, 5.0, 2.7, fastB * 0.25, true, true);

    // 低矮圆胖水平团子躯干
    ctx.beginPath();
    ctx.moveTo(-25, -15);
    ctx.bezierCurveTo(-26, -26, -15, -31, 0, -30.5);
    ctx.bezierCurveTo(10, -30.5, 15.5, -37.5, 22.5, -36.5);
    ctx.bezierCurveTo(29.5, -35.5, 31, -26.5, 29.5, -19.5);
    ctx.bezierCurveTo(28, -11.5, 19, -7.5, 2, -7.5);
    ctx.bezierCurveTo(-15, -7.5, -24.2, -9.5, -25, -15);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -4, -30, 3, -18, 36);
    ctx.fill();

    // 浅米色肚皮下沿与哑光反光
    ctx.save();
    ctx.clip();
    var underG = ctx.createRadialGradient(4, -10, 2, 4, -8, 22);
    underG.addColorStop(0, '#FFFDF5');
    underG.addColorStop(0.6, '#F7E6C4');
    underG.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = underG;
    ctx.beginPath();
    ctx.ellipse(4, -8.5, 22, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    drawMatteSheen(ctx, -6, -25, 12, 4.5, -0.08, 0.5);
    ctx.restore();

    // 微微抬起的前脸五官
    drawMintClayEye(ctx, 25.2, -29.8, 3.6, 0.45, 0, false);
    drawMintClayEye(ctx, 16.5, -29.4, 4.5, 0.45, 0, false);
    drawSoftBlush(ctx, 14.2, -24.2, 2.8, 1.7, 0.36);

    ctx.strokeStyle = 'rgba(90, 66, 28, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20.5, -24.4);
    ctx.quadraticCurveTo(24.5, -23.3, 28.0, -24.8);
    ctx.stroke();

    // 近侧后腿 + 近侧前腿（反相高频倒腾）
    drawClayLimb(ctx, -10, -10, -11 + fastA * 4.2, -5, -10 + fastA * 8.2, -2 - Math.max(0, -fastA) * 2.8, 6.8, 5.4, 2.9, fastA * 0.28, true, false);
    drawClayLimb(ctx, 14, -10, 15 - fastB * 4.2, -5, 16 - fastB * 8.2, -2 - Math.max(0, -fastB) * 2.8, 6.8, 5.4, 2.9, -fastB * 0.28, true, false);

    ctx.restore();
  }

  // 5. 比心奶蛙（heartFrog）：直立梨形身材，双手在胸前比出立体小爱心
  function drawHeartFrogClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 54, h / 60);
    var stride = Math.sin(phase);
    var heartPulse = 1 + Math.sin(timeSec * 6.5 + ((opts && opts.uid) || 1)) * 0.1;

    ctx.save();
    ctx.scale(s, s);

    // 远侧小脚
    drawClayLimb(ctx, -4.5, -12, -5 - stride * 4.5, -6, -4.5 - stride * 8.5, -2, 7.0, 5.8, 2.9, -stride * 0.2, true, true);

    // 直立圆润梨形躯干
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.bezierCurveTo(9.5, -58, 12.5, -50, 13.5, -42);
    ctx.bezierCurveTo(17.5, -35, 22, -27, 21.5, -17.5);
    ctx.bezierCurveTo(21, -8, 12.5, -5, 0, -5.2);
    ctx.bezierCurveTo(-12.5, -5.4, -20.5, -9.5, -19.8, -19.5);
    ctx.bezierCurveTo(-19, -29.5, -13.5, -37, -11, -44);
    ctx.bezierCurveTo(-9.5, -52, -8, -58, 0, -58);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -8, -48, 1, -26, 42);
    ctx.fill();

    ctx.save();
    ctx.clip();
    var bellyG = ctx.createRadialGradient(4, -24, 2, 6, -20, 15.5);
    bellyG.addColorStop(0, '#FFFDF4');
    bellyG.addColorStop(0.58, '#F7E6C4');
    bellyG.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(6.5, -20, 14.5, 12.5, -0.06, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -6, -49, 8.5, 6.8, -0.3, 0.54);
    ctx.restore();

    // 甜甜的薄荷绿大眼 + 暖粉腮红 + 微笑
    drawMintClayEye(ctx, 10.2, -50.2, 3.8, 0.36, 0, false);
    drawMintClayEye(ctx, -0.8, -49.8, 4.7, 0.36, 0, false);
    drawSoftBlush(ctx, -6.2, -45.2, 3.6, 2.2, 0.48);
    drawSoftBlush(ctx, 12.5, -45.4, 2.8, 2.0, 0.42);

    ctx.strokeStyle = 'rgba(92, 66, 28, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2.4, -44.6);
    ctx.quadraticCurveTo(5.8, -42.5, 9.2, -44.8);
    ctx.stroke();

    // 近侧小脚
    drawClayLimb(ctx, 4.5, -12, 5 + stride * 4.5, -6, 6 + stride * 8.5, -2, 7.4, 6.2, 3.1, stride * 0.2, true, false);

    // 远侧手臂向前弯向胸前比心
    drawClayLimb(ctx, 12, -33, 19.5, -30, 14.2, -26.5, 6.2, 3.8, 3.3, -0.35, true, true);

    // 胸前立体 Q弹小爱心
    ctx.save();
    ctx.translate(10.5, -27.5);
    ctx.scale(heartPulse, heartPulse);
    // 爱心柔光晕
    var glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
    glow.addColorStop(0, 'rgba(255, 110, 145, 0.42)');
    glow.addColorStop(1, 'rgba(255, 110, 145, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    var hGrad = ctx.createRadialGradient(-2.5, -3.5, 1, 0, 0, 9.5);
    hGrad.addColorStop(0, '#FFB3C6');
    hGrad.addColorStop(0.45, '#FF5C82');
    hGrad.addColorStop(1, '#D62856');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.moveTo(0, 6.2);
    ctx.bezierCurveTo(-1.2, 4.8, -8.2, 0.8, -8.2, -3.4);
    ctx.bezierCurveTo(-8.2, -7.2, -3.8, -8.4, 0, -4.4);
    ctx.bezierCurveTo(3.8, -8.4, 8.2, -7.2, 8.2, -3.4);
    ctx.bezierCurveTo(8.2, 0.8, 1.2, 4.8, 0, 6.2);
    ctx.closePath();
    ctx.fill();

    drawMatteSheen(ctx, -3.2, -3.8, 2.6, 1.8, -0.5, 0.65);
    ctx.restore();

    // 近侧手臂伸至胸前轻托爱心
    drawClayLimb(ctx, -9, -33, -7, -25.5, 4.6, -26.2, 6.8, 4.2, 3.5, 0.35, true, false);

    ctx.restore();
  }

  // 6. 小奶蛙（miniFrog）：缩小版圆滚滚奶蛙，大眼睛占比更大，更显娇小萌感
  function drawMiniFrogClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 44, h / 46);
    var stride = Math.sin(phase * 1.2);
    var armWave = Math.sin(phase * 1.2 + 0.5) * 3.5;

    ctx.save();
    ctx.scale(s, s);

    // 远侧迷你小短腿与小短手
    drawClayLimb(ctx, -4, -9, -5 - stride * 3.5, -4.5, -5 - stride * 6, -1.8, 5.6, 4.4, 2.3, 0, false, true);
    drawClayLimb(ctx, 11, -23, 16, -24 + armWave * 0.5, 19, -27 - armWave * 0.4, 5.4, 3.2, 2.8, 0, false, true);

    // 圆滚滚迷你身躯（参考图“小奶蛙”软萌小团子造型）
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.bezierCurveTo(11, -42, 16.5, -34, 17, -23);
    ctx.bezierCurveTo(17.5, -11, 11.5, -5.5, 0, -5.5);
    ctx.bezierCurveTo(-11.5, -5.5, -17.5, -11, -17, -23);
    ctx.bezierCurveTo(-16.5, -34, -11, -42, 0, -42);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -6, -34, 0, -22, 28);
    ctx.fill();

    ctx.save();
    ctx.clip();
    var bellyG = ctx.createRadialGradient(3, -17, 1, 4, -15, 11);
    bellyG.addColorStop(0, '#FFFDF5');
    bellyG.addColorStop(0.6, '#F7E6C4');
    bellyG.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(4, -15, 10.5, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -5, -35, 7, 5, -0.3, 0.55);
    ctx.restore();

    // 占比更大的圆溜溜薄荷绿大眼睛！
    drawMintClayEye(ctx, -3.2, -29.5, 5.4, 0.36, 0, false);
    drawMintClayEye(ctx, 10.2, -29.8, 4.9, 0.4, 0, false);
    drawSoftBlush(ctx, -8.5, -24.2, 3.0, 1.9, 0.44);
    drawSoftBlush(ctx, 13.8, -24.4, 2.6, 1.7, 0.4);

    // 娇小甜美小弯嘴
    ctx.strokeStyle = 'rgba(90, 65, 28, 0.86)';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1.5, -24.2);
    ctx.quadraticCurveTo(4.6, -22.2, 7.6, -24.4);
    ctx.stroke();

    // 近侧迷你小短腿与扑腾小短手
    drawClayLimb(ctx, 4, -9, 5 + stride * 3.5, -4.5, 5.5 + stride * 6, -1.8, 6.0, 4.6, 2.4, 0, false, false);
    drawClayLimb(ctx, -11, -22, -16, -23 - armWave * 0.4, -18.5, -26 + armWave * 0.5, 5.8, 3.4, 3.0, 0, false, false);

    ctx.restore();
  }

  // 7. 奶兔（milkBunny）：同款奶黄粘土质感 + 随跑动甩动的软萌长耳/垂耳 + 粉色小鼻头
  function drawMilkBunnyClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 48, h / 66);
    var stride = Math.sin(phase);
    var inAir = !!(opts && opts.inAir);
    var earSway = Math.sin(phase - 0.8) * 0.22 + (inAir ? -0.25 : 0);

    ctx.save();
    ctx.scale(s, s);

    // 蓬松圆润小兔尾巴
    ctx.fillStyle = makeClayGrad(ctx, -16, -18, -14, -15, 7);
    ctx.beginPath();
    ctx.arc(-14.5, -14.5, 5.4, 0, Math.PI * 2);
    ctx.fill();

    // 远侧小兔脚
    drawClayLimb(ctx, -3, -10, -4 - stride * 4.5, -5, -4 - stride * 8, -2, 6.4, 5.2, 2.8, -stride * 0.2, false, true);

    // 远侧长兔耳（随跑动向后轻甩，内侧柔和淡粉）
    ctx.save();
    ctx.translate(4.5, -45);
    ctx.rotate(-0.14 + earSway * 0.85);
    ctx.fillStyle = makeFarClayGrad(ctx, -2, -16, 0, -10, 18);
    ctx.beginPath();
    ctx.ellipse(0, -11.5, 4.6, 12.2, 0.08, 0, Math.PI * 2);
    ctx.fill();
    var innerEarFar = ctx.createLinearGradient(0, -19, 0, -4);
    innerEarFar.addColorStop(0, '#FFD6E0');
    innerEarFar.addColorStop(1, '#F5A6B8');
    ctx.fillStyle = innerEarFar;
    ctx.beginPath();
    ctx.ellipse(0.6, -11.2, 2.2, 8.2, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 圆胖奶黄粘土兔身
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.bezierCurveTo(11, -47, 14.5, -40, 14.8, -32);
    ctx.bezierCurveTo(17.5, -26, 19.2, -18.5, 17.8, -11.5);
    ctx.bezierCurveTo(16.2, -5.5, 9.5, -4.5, 0, -4.8);
    ctx.bezierCurveTo(-10.5, -5, -16.8, -7.8, -16.8, -16.5);
    ctx.bezierCurveTo(-16.8, -25.5, -13.5, -31, -12.5, -37);
    ctx.bezierCurveTo(-11.5, -43.5, -8, -47, 0, -47);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -6, -39, 0, -23, 34);
    ctx.fill();

    ctx.save();
    ctx.clip();
    var bellyG = ctx.createRadialGradient(4, -20, 1, 5, -17, 12.5);
    bellyG.addColorStop(0, '#FFFDF5');
    bellyG.addColorStop(0.62, '#F7E6C4');
    bellyG.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(5, -17, 11.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -5, -40, 7, 5, -0.25, 0.54);
    ctx.restore();

    // 近侧软萌长兔耳（略微活泼微垂甩动）
    ctx.save();
    ctx.translate(-3.5, -45);
    ctx.rotate(-0.34 + earSway * 1.15);
    ctx.fillStyle = makeClayGrad(ctx, -2, -16, 0, -10, 19);
    ctx.beginPath();
    ctx.ellipse(0, -12, 4.9, 12.8, -0.05, 0, Math.PI * 2);
    ctx.fill();
    var innerEarNear = ctx.createLinearGradient(0, -20, 0, -4);
    innerEarNear.addColorStop(0, '#FFE0E8');
    innerEarNear.addColorStop(1, '#F7A8BA');
    ctx.fillStyle = innerEarNear;
    ctx.beginPath();
    ctx.ellipse(0.4, -11.6, 2.4, 8.6, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 奶兔五官：薄荷绿眼圈 + 粉色小鼻头 + 兔唇小笑
    drawMintClayEye(ctx, 10.2, -37.2, 3.6, 0.4, 0, false);
    drawMintClayEye(ctx, 0.2, -37.0, 4.4, 0.4, 0, false);
    drawSoftBlush(ctx, -4.8, -32.6, 3.0, 1.8, 0.4);

    // 粉色立体小鼻头
    var noseG = ctx.createRadialGradient(6.2, -34.2, 0.3, 6.8, -33.6, 2.8);
    noseG.addColorStop(0, '#FFD0DC');
    noseG.addColorStop(0.55, '#FF85A1');
    noseG.addColorStop(1, '#E05779');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.ellipse(6.8, -33.6, 2.3, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 萌萌兔小嘴
    ctx.strokeStyle = 'rgba(92, 65, 30, 0.82)';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4.4, -31.2);
    ctx.quadraticCurveTo(5.6, -30.0, 6.8, -31.2);
    ctx.quadraticCurveTo(8.0, -30.0, 9.2, -31.2);
    ctx.stroke();

    // 近侧小兔脚 + 软萌小前爪
    drawClayLimb(ctx, 4, -10, 5 + stride * 4.5, -5, 5.5 + stride * 8, -2, 6.8, 5.5, 2.9, stride * 0.22, false, false);
    drawClayLimb(ctx, -6, -26, -3, -21, 5, -20 + Math.sin(phase * 2) * 1.2, 5.6, 3.6, 3.0, 0.2, false, false);

    ctx.restore();
  }

  // 8. 奶鸡（milkChick）：圆球奶黄身体 + 橘红色小鸡冠 + 扁扁小黄嘴 + 扑棱小翅膀
  function drawMilkChickClay(ctx, w, h, phase, timeSec, opts) {
    var s = Math.min(w / 54, h / 56);
    var stride = Math.sin(phase);
    var flap = Math.sin(phase * 1.55) * 0.42;

    ctx.save();
    ctx.scale(s, s);

    // 身后柔和扇形小尾羽（参考图奶鸡饱满翘尾）
    ctx.save();
    ctx.translate(-15, -20);
    ctx.rotate(-0.2 + Math.sin(phase) * 0.08);
    var feathers = [
      [-5, -9, 9.5, 4.6, -0.55],
      [-7, -3, 10.0, 4.8, -0.18],
      [-5, 3, 8.8, 4.4, 0.22]
    ];
    for (var f = 0; f < feathers.length; f++) {
      ctx.fillStyle = makeFarClayGrad(ctx, feathers[f][0] - 2, feathers[f][1] - 2, feathers[f][0], feathers[f][1], 11);
      ctx.beginPath();
      ctx.ellipse(feathers[f][0], feathers[f][1], feathers[f][2], feathers[f][3], feathers[f][4], 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 远侧小鸡脚
    drawClayLimb(ctx, -3.5, -10, -4.5 - stride * 4, -5, -4 - stride * 7.5, -2, 5.8, 5.2, 2.4, -stride * 0.2, false, true);

    // 头顶三瓣立体橘红小鸡冠（无黑边）
    ctx.save();
    ctx.translate(4, -46.5);
    ctx.rotate(Math.sin(phase) * 0.07);
    var combG = ctx.createRadialGradient(-2, -6, 1, 0, -2, 12);
    combG.addColorStop(0, '#FF8A65');
    combG.addColorStop(0.55, '#E84532');
    combG.addColorStop(1, '#B32419');
    ctx.fillStyle = combG;
    ctx.beginPath();
    ctx.arc(-4.5, -1.5, 4.4, 0, Math.PI * 2);
    ctx.arc(0.5, -4.5, 5.0, 0, Math.PI * 2);
    ctx.arc(5.5, -1.2, 4.0, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -0.8, -5.5, 2.5, 1.5, -0.3, 0.42);
    ctx.restore();

    // 圆滚滚奶黄球形小鸡身体 + 圆头
    ctx.beginPath();
    ctx.moveTo(4, -47.5);
    ctx.bezierCurveTo(14.5, -47.5, 17.5, -39, 17.8, -31.5);
    ctx.bezierCurveTo(22, -25.5, 22.5, -14.5, 16, -8.5);
    ctx.bezierCurveTo(9.5, -4.2, -6, -4.2, -13.5, -8.8);
    ctx.bezierCurveTo(-20.5, -13.2, -20.5, -24.5, -14, -30.5);
    ctx.bezierCurveTo(-10, -34.5, -7.5, -47.5, 4, -47.5);
    ctx.closePath();

    ctx.fillStyle = makeClayGrad(ctx, -4, -38, 2, -22, 34);
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawMatteSheen(ctx, -3, -38, 8.5, 6, -0.25, 0.54);
    var underShade = ctx.createLinearGradient(0, -14, 0, -3);
    underShade.addColorStop(0, 'rgba(222, 148, 28, 0)');
    underShade.addColorStop(1, 'rgba(182, 108, 14, 0.3)');
    ctx.fillStyle = underShade;
    ctx.fillRect(-24, -14, 48, 12);
    ctx.restore();

    // 扁扁小黄嘴
    var beakG = ctx.createLinearGradient(15, -38, 25, -33);
    beakG.addColorStop(0, '#FFD75E');
    beakG.addColorStop(0.55, '#F5A623');
    beakG.addColorStop(1, '#D97706');
    ctx.fillStyle = beakG;
    ctx.beginPath();
    ctx.moveTo(15.2, -37.2);
    ctx.quadraticCurveTo(23.8, -36.5, 24.4, -34.4);
    ctx.quadraticCurveTo(23.2, -32.2, 15.0, -32.8);
    ctx.closePath();
    ctx.fill();

    // 嘴中淡淡闭合线
    ctx.strokeStyle = 'rgba(138, 72, 12, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(16.2, -34.6);
    ctx.lineTo(22.6, -34.4);
    ctx.stroke();

    // 薄荷绿大眼圈 + 腮红
    drawMintClayEye(ctx, 13.8, -39.2, 3.5, 0.42, 0, false);
    drawMintClayEye(ctx, 4.8, -39.0, 4.4, 0.42, 0, false);
    drawSoftBlush(ctx, 2.2, -33.8, 2.8, 1.8, 0.36);

    // 近侧小鸡脚
    drawClayLimb(ctx, 4.5, -10, 5.5 + stride * 4, -5, 6.2 + stride * 7.5, -2, 6.2, 5.6, 2.6, stride * 0.22, false, false);

    // 扑棱圆润小翅膀
    ctx.save();
    ctx.translate(-3.5, -22.5);
    ctx.rotate(-0.3 + flap);
    ctx.fillStyle = makeClayGrad(ctx, -3, -4, 0, 1, 13);
    ctx.beginPath();
    ctx.ellipse(0, 3.5, 9.2, 5.6, 0.28, 0, Math.PI * 2);
    ctx.fill();
    drawMatteSheen(ctx, -2.5, 1.5, 4.2, 2.0, 0.1, 0.44);
    ctx.restore();

    ctx.restore();
  }

  // 统一分发 8 种角色粘土绘制
  function drawFamilyClayRole(ctx, roleId, w, h, phase, timeSec, opts) {
    switch (roleId) {
      case 'eggFrog':
        drawEggFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'swirlFrog':
        drawSwirlFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'crawlFrog':
        drawCrawlFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'heartFrog':
        drawHeartFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'miniFrog':
        drawMiniFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'milkBunny':
        drawMilkBunnyClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'milkChick':
        drawMilkChickClay(ctx, w, h, phase, timeSec, opts);
        break;
      case 'laughFrog':
      default:
        drawLaughFrogClay(ctx, w, h, phase, timeSec, opts);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 5 种变身视觉升级组件（全部无生硬黑边）
  // -------------------------------------------------------------------------

  // 【气球奶蛙】鼓腮膨胀成圆球飘浮 + 表面反光高光（保留各角色耳/冠/心等轻辨识特征）
  function drawBalloonInflatedClay(ctx, roleId, w, h, phase, timeSec, uid) {
    var r = Math.max(w, h) * 0.56;
    var cy = -h * 0.56 + Math.sin(timeSec * 5.2 + uid) * 2.2;
    var breathe = 1 + Math.sin(timeSec * 6.5 + uid) * 0.045;

    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(breathe, 2 - breathe);

    // 底部柔和彩虹飘浮气韵
    var aura = ctx.createRadialGradient(0, 2, r * 0.4, 0, 2, r * 1.45);
    aura.addColorStop(0, 'rgba(255, 232, 105, 0.28)');
    aura.addColorStop(0.65, 'rgba(255, 138, 178, 0.14)');
    aura.addColorStop(1, 'rgba(96, 165, 250, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 2, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // 悬空晃动的小短脚（蛋蛋/螺旋除外）
    if (roleId !== 'eggFrog' && roleId !== 'swirlFrog') {
      var kick = Math.sin(timeSec * 10 + uid) * 3.5;
      var darkTip = roleId === 'laughFrog' || roleId === 'crawlFrog' || roleId === 'heartFrog';
      drawClayLimb(ctx, -r * 0.28, r * 0.72, -r * 0.34, r * 0.96, -r * 0.38 + kick, r * 1.06, 5.2, 4.2, 2.4, 0.2, darkTip, true);
      drawClayLimb(ctx, r * 0.24, r * 0.74, r * 0.28, r * 0.98, r * 0.32 - kick, r * 1.08, 5.4, 4.4, 2.5, -0.2, darkTip, false);
    }

    // 角色特征小顶饰（兔耳 / 鸡冠 / 螺旋尖）
    if (roleId === 'milkBunny') {
      ctx.save();
      ctx.translate(-r * 0.22, -r * 0.82);
      ctx.rotate(-0.35 + Math.sin(timeSec * 5 + uid) * 0.12);
      ctx.fillStyle = makeClayGrad(ctx, -2, -10, 0, -6, 14);
      ctx.beginPath();
      ctx.ellipse(0, -8, 4.2, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(r * 0.22, -r * 0.82);
      ctx.rotate(0.25 + Math.sin(timeSec * 5 + uid) * 0.12);
      ctx.fillStyle = makeFarClayGrad(ctx, -2, -10, 0, -6, 14);
      ctx.beginPath();
      ctx.ellipse(0, -8, 4.0, 10.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (roleId === 'milkChick') {
      var cg = ctx.createRadialGradient(-1, -r - 4, 1, 0, -r - 1, 9);
      cg.addColorStop(0, '#FF8A65');
      cg.addColorStop(1, '#C92A1E');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(-4, -r * 0.95, 3.8, 0, Math.PI * 2);
      ctx.arc(0.5, -r * 1.08, 4.4, 0, Math.PI * 2);
      ctx.arc(4.8, -r * 0.94, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 膨胀圆球主体（高光更饱满通透的气球粘土感）
    var ballGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, 0, 0, r * 1.06);
    ballGrad.addColorStop(0, '#FFF8BA');
    ballGrad.addColorStop(0.25, '#FFE869');
    ballGrad.addColorStop(0.65, '#FFD238');
    ballGrad.addColorStop(0.9, '#E9A220');
    ballGrad.addColorStop(1, '#DE941C');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.04, r * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();

    // 底部柔和浅米肚皮光晕
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.04, r * 0.98, 0, 0, Math.PI * 2);
    ctx.clip();
    var belly = ctx.createRadialGradient(r * 0.16, r * 0.22, 1, r * 0.2, r * 0.28, r * 0.65);
    belly.addColorStop(0, 'rgba(255, 252, 236, 0.72)');
    belly.addColorStop(0.65, 'rgba(247, 230, 196, 0.4)');
    belly.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.arc(r * 0.18, r * 0.26, r * 0.65, 0, Math.PI * 2);
    ctx.fill();

    // 气球表面强反光高光（大月牙高光 + 小反光点 + 边缘天光反射）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.38, r * 0.28, r * 0.14, -0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(-r * 0.56, -r * 0.14, r * 0.085, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 252, 224, 0.42)';
    ctx.lineWidth = Math.max(1.8, r * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0.35, 1.35);
    ctx.stroke();
    ctx.restore();

    // 鼓腮帮子（左右鼓鼓的胖脸颊 + 粉红憋气腮红）
    var puffL = ctx.createRadialGradient(-r * 0.12, r * 0.1, 1, -r * 0.1, r * 0.14, r * 0.26);
    puffL.addColorStop(0, '#FFF1A0');
    puffL.addColorStop(0.65, '#FFD238');
    puffL.addColorStop(1, 'rgba(222, 148, 28, 0)');
    ctx.fillStyle = puffL;
    ctx.beginPath();
    ctx.arc(-r * 0.12, r * 0.12, r * 0.25, 0, Math.PI * 2);
    ctx.fill();

    drawSoftBlush(ctx, -r * 0.14, r * 0.13, r * 0.24, r * 0.18, 0.54);
    drawSoftBlush(ctx, r * 0.54, r * 0.11, r * 0.2, r * 0.16, 0.48);

    // 薄荷绿圆眼睛 + 憋气小嘟嘴
    drawMintClayEye(ctx, r * 0.06, -r * 0.14, r * 0.22, 0.35, -0.1, false);
    drawMintClayEye(ctx, r * 0.52, -r * 0.16, r * 0.19, 0.4, -0.1, false);

    // 憋气小嘟嘴 "ω" / "o"
    ctx.fillStyle = 'rgba(138, 66, 36, 0.78)';
    ctx.beginPath();
    ctx.ellipse(r * 0.32, r * 0.11, r * 0.085, r * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 【忍者奶蛙】飘动红护额 + 翠绿竹剑（无黑边）
  function drawNinjaGear(ctx, m, timeSec) {
    var headY = -m.h * 0.78;
    var bandW = m.w * 0.72;
    var tailWave1 = Math.sin(timeSec * 19 + m.uid) * 5.2;
    var tailWave2 = Math.cos(timeSec * 17 + m.uid) * 4.4;

    ctx.save();

    // 1. 两条飘动红护额长飘带（位于头后飞舞）
    var tailG = ctx.createLinearGradient(-bandW * 0.45, headY, -bandW * 0.5 - 24, headY + 8);
    tailG.addColorStop(0, '#EF4444');
    tailG.addColorStop(0.6, '#DC2626');
    tailG.addColorStop(1, 'rgba(185, 28, 28, 0.78)');
    ctx.strokeStyle = tailG;
    ctx.lineCap = 'round';

    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-bandW * 0.35, headY + 1);
    ctx.quadraticCurveTo(-bandW * 0.45 - 10, headY - 3 + tailWave1, -bandW * 0.5 - 22, headY + 2 - tailWave1 * 0.7);
    ctx.stroke();

    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-bandW * 0.32, headY + 2.5);
    ctx.quadraticCurveTo(-bandW * 0.42 - 9, headY + 7 + tailWave2, -bandW * 0.48 - 18, headY + 10 - tailWave2 * 0.6);
    ctx.stroke();

    // 2. 红色渐变护额主体
    var bandG = ctx.createLinearGradient(-bandW * 0.5, headY - 4, bandW * 0.5, headY + 4);
    bandG.addColorStop(0, '#B91C1C');
    bandG.addColorStop(0.35, '#EF4444');
    bandG.addColorStop(0.75, '#F87171');
    bandG.addColorStop(1, '#DC2626');
    ctx.fillStyle = bandG;
    ctx.beginPath();
    ctx.ellipse(1, headY, bandW * 0.52, 3.8, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // 金属护额铭牌（柔和拉丝银光泽）
    var plateG = ctx.createLinearGradient(-2, headY - 3, 10, headY + 3);
    plateG.addColorStop(0, '#FFFFFF');
    plateG.addColorStop(0.5, '#CBD5E1');
    plateG.addColorStop(1, '#64748B');
    ctx.fillStyle = plateG;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(1, headY - 2.8, 9.5, 5.4, 2) : ctx.rect(1, headY - 2.8, 9.5, 5.4);
    ctx.fill();

    // 3. 翠绿竹剑（斜持身侧，触发斩击时猛烈前劈并带剑光！）
    var slashSwing = m.slashFlash > 0 ? (m.slashFlash / 0.2) * 1.45 : Math.sin(m.runPhase) * 0.1;
    ctx.save();
    ctx.translate(m.w * 0.22, -m.h * 0.42);
    ctx.rotate(-0.62 + slashSwing);

    // 挥砍瞬间竹剑残影扇面
    if (m.slashFlash > 0) {
      var a = clamp(m.slashFlash / 0.2, 0, 1);
      var trailG = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
      trailG.addColorStop(0, 'rgba(110, 231, 183, 0)');
      trailG.addColorStop(0.65, 'rgba(52, 211, 153, ' + (a * 0.48) + ')');
      trailG.addColorStop(1, 'rgba(209, 250, 229, ' + (a * 0.8) + ')');
      ctx.fillStyle = trailG;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 34, -1.2, 0.15);
      ctx.closePath();
      ctx.fill();
    }

    // 剑柄与金护手
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-8, -2.0, 8, 4.0, 1.5) : ctx.rect(-8, -2.0, 8, 4.0);
    ctx.fill();

    var guardG = ctx.createLinearGradient(-1, -5, 2, 5);
    guardG.addColorStop(0, '#FEF08A');
    guardG.addColorStop(1, '#D97706');
    ctx.fillStyle = guardG;
    ctx.beginPath();
    ctx.ellipse(0.5, 0, 2.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 翠绿竹剑剑身（带竹节高光）
    var bladeG = ctx.createLinearGradient(2, -3, 28, 3);
    bladeG.addColorStop(0, '#059669');
    bladeG.addColorStop(0.42, '#34D399');
    bladeG.addColorStop(0.85, '#A7F3D0');
    bladeG.addColorStop(1, '#ECFDF5');
    ctx.fillStyle = bladeG;
    ctx.beginPath();
    ctx.moveTo(2, -2.6);
    ctx.lineTo(24, -2.0);
    ctx.quadraticCurveTo(30, -0.8, 31.5, 0.6);
    ctx.quadraticCurveTo(27.5, 2.4, 2, 2.4);
    ctx.closePath();
    ctx.fill();

    // 竹节环纹
    ctx.fillStyle = 'rgba(6, 95, 70, 0.45)';
    ctx.fillRect(9.5, -2.4, 1.4, 4.7);
    ctx.fillRect(17.5, -2.2, 1.4, 4.4);

    // 剑脊柔光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillRect(3.5, -1.6, 22, 1.0);

    ctx.restore();
    ctx.restore();
  }

  // 【铁头奶蛙】反光金属奶锅头盔 + 前方半透明冲锋气浪（无黑边）
  function drawIronheadGear(ctx, m, timeSec) {
    var r = m.w * 0.56;
    var potY = -m.h + 11;

    ctx.save();

    // 1. 奶锅后侧木纹/胶木锅柄（倒扣奶锅核心辨识度！）
    var handleG = ctx.createLinearGradient(-r * 0.7, potY - 12, -r * 1.55, potY - 18);
    handleG.addColorStop(0, '#94A3B8');
    handleG.addColorStop(0.3, '#B45309');
    handleG.addColorStop(0.75, '#78350F');
    handleG.addColorStop(1, '#451A03');
    ctx.strokeStyle = handleG;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, potY - 8);
    ctx.lineTo(-r * 1.48, potY - 15);
    ctx.stroke();

    // 2. 反光不锈钢金属奶锅主体（倒扣穹顶）
    var potGrad = ctx.createLinearGradient(-r, potY - r * 0.9, r, potY + 2);
    potGrad.addColorStop(0, '#94A3B8');
    potGrad.addColorStop(0.22, '#F8FAFC');
    potGrad.addColorStop(0.45, '#CBD5E1');
    potGrad.addColorStop(0.72, '#64748B');
    potGrad.addColorStop(0.9, '#E2E8F0');
    potGrad.addColorStop(1, '#475569');
    ctx.fillStyle = potGrad;

    ctx.beginPath();
    ctx.moveTo(-r, potY);
    ctx.bezierCurveTo(-r, potY - r * 0.95, -r * 0.75, potY - r * 1.05, 0, potY - r * 1.05);
    ctx.bezierCurveTo(r * 0.75, potY - r * 1.05, r, potY - r * 0.95, r, potY);
    ctx.closePath();
    ctx.fill();

    // 金属奶锅亮白镜面反光带
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, potY - r * 0.56, r * 0.16, r * 0.48, 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(r * 0.46, potY - r * 0.42, r * 0.1, r * 0.35, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 锅口卷边金属反光环
    var rimG = ctx.createLinearGradient(-r * 1.08, potY, r * 1.08, potY);
    rimG.addColorStop(0, '#64748B');
    rimG.addColorStop(0.3, '#F8FAFC');
    rimG.addColorStop(0.65, '#94A3B8');
    rimG.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.ellipse(0, potY + 0.5, r * 1.08, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 前方半透明高速冲锋气浪（空气动力学冲击波罩 + 流动气痕）
    var wavePulse = Math.sin(timeSec * 24 + m.uid) * 2.5;
    var coneX = m.w * 0.62 + wavePulse;
    var coneY = -m.h * 0.52;

    // 外层暖金白冲锋气浪罩
    var waveG = ctx.createRadialGradient(coneX - 6, coneY, 4, coneX - 10, coneY, m.h * 0.82);
    waveG.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
    waveG.addColorStop(0.48, 'rgba(254, 215, 170, 0.36)');
    waveG.addColorStop(0.8, 'rgba(251, 146, 60, 0.16)');
    waveG.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = waveG;
    ctx.beginPath();
    ctx.moveTo(coneX + 12, coneY);
    ctx.quadraticCurveTo(coneX + 2, coneY - m.h * 0.58, coneX - m.w * 0.85, coneY - m.h * 0.68);
    ctx.quadraticCurveTo(coneX - m.w * 0.18, coneY, coneX - m.w * 0.85, coneY + m.h * 0.64);
    ctx.quadraticCurveTo(coneX + 2, coneY + m.h * 0.56, coneX + 12, coneY);
    ctx.closePath();
    ctx.fill();

    // 高亮气浪锋面弧线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(coneX - m.w * 0.35, coneY - m.h * 0.46);
    ctx.quadraticCurveTo(coneX + 12, coneY, coneX - m.w * 0.35, coneY + m.h * 0.44);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 186, 116, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(coneX - m.w * 0.6, coneY - m.h * 0.55);
    ctx.quadraticCurveTo(coneX + 4, coneY, coneX - m.w * 0.6, coneY + m.h * 0.52);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 5. Swarm 渲染主流程
  // =========================================================================
  Swarm.prototype.draw = function (ctx, timeSec) {
    if (this.members.length === 0) return;
    var t = timeSec || 0;

    // 1. 铁头冲刺残影 / 忍者挥砍残影（柔和无黑边剪影）
    for (var a = 0; a < this.afterimages.length; a++) {
      var img = this.afterimages[a];
      var isNinjaImg = img.kind === 'ninja';
      ctx.save();
      ctx.globalAlpha = Math.max(0, img.alpha * (isNinjaImg ? 0.48 : 0.44));
      var acx = img.x + img.w * 0.5;
      var acy = img.y + img.h * 0.54;
      var ag = ctx.createRadialGradient(acx, acy, 2, acx, acy, Math.max(img.w, img.h) * 0.62);
      if (isNinjaImg) {
        ag.addColorStop(0, 'rgba(110, 231, 183, 0.92)');
        ag.addColorStop(0.6, 'rgba(16, 185, 129, 0.5)');
        ag.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else {
        ag.addColorStop(0, 'rgba(254, 215, 170, 0.92)');
        ag.addColorStop(0.6, 'rgba(249, 115, 22, 0.48)');
        ag.addColorStop(1, 'rgba(249, 115, 22, 0)');
      }
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.ellipse(acx, acy, img.w * 0.54, img.h * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 巨无霸合体模式渲染（超巨大精致大笑奶蛙 + 双眸高亮能量激光）
    if (this.transformId === 'giant') {
      this._drawGiant(ctx, t);
      return;
    }

    // 3. 飞碟持续牵引柔光束与克隆光柱（位于队员后层，营造包裹感）
    if (this.transformId === 'ufo') {
      this._drawUfoAmbientBeam(ctx, t);
    }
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

    // 5. 飞碟奶蛙顶部护航发光奶瓶 UFO
    if (this.transformId === 'ufo') {
      this._drawUfoCraft(ctx, t);
    }

    // 6. 忍者奶蛙自动斩击竹剑刀光与残影
    this._drawSlashEffects(ctx);
  };

  Swarm.prototype._drawMember = function (ctx, m, timeSec, isBalloon, isNinja, isIronhead) {
    // 无敌保护期柔和闪烁
    ctx.save();
    if (m.spawnInvuln > 0 && Math.floor(timeSec * 16) % 2 === 0) {
      ctx.globalAlpha = 0.58;
    }

    var isEggRunner = isRunnerEasterEgg(m);
    var roleId = resolveClayRoleId(m);

    var footX = m.x + m.w * 0.5;
    var footY = m.y + m.h;

    // 按角色微调 Q弹 Squash & Stretch 与蹦跳振幅
    var bounceMult = roleId === 'eggFrog' ? 1.38 : roleId === 'swirlFrog' ? 1.2 : roleId === 'crawlFrog' ? 0.65 : 1.0;
    var hopAmp = roleId === 'eggFrog' ? 7.2 : roleId === 'crawlFrog' ? 2.4 : 5.0;
    var runPulse = m.onGround ? Math.sin(m.runPhase * 2) * 0.085 * bounceMult : 0;
    var sx = m.scaleX + runPulse;
    var sy = m.scaleY - runPulse;
    var hopY = m.onGround && !isBalloon ? -Math.abs(Math.sin(m.runPhase)) * hopAmp : 0;

    // 脚底半透明椭圆地面阴影
    if (m.onGround) {
      var shadowRx = m.w * (roleId === 'crawlFrog' ? 0.52 : 0.46) * sx;
      drawSoftGroundShadow(ctx, footX, footY + 1.5, shadowRx, 4.8, 0.27);
    }

    ctx.translate(footX, footY + hopY);

    // 普通滑翔状态：头顶撑起柔和拟 3D 荷叶伞
    if (!isBalloon && m.isGliding) {
      drawClayLotusUmbrella(ctx, -m.h * sy - 10, m.w);
    }

    // 空中二段跳空翻或奔跑微倾
    ctx.rotate(m.tilt + m.flipAngle);
    ctx.scale(sx, sy);

    // 1. 严格保护现有「奔跑奶蛙」原样绘制（绝不改动其绘制代码）
    if (isEggRunner) {
      if (NR.Assets && NR.Assets.draw) {
        NR.Assets.draw(ctx, m.assetKey, -m.w * 0.5, -m.h, m.w, m.h, {
          fontSize: m.isLeader ? 11 : 10,
          animPhase: m.runPhase,
          inAir: !m.onGround,
          drawShadow: false,
          showAura: !!m.isEasterEgg
        });
      }
      // 气球态下为奔跑奶蛙套上柔和透明反光气球罩，不篡改其本体绘制
      if (isBalloon) {
        var br = Math.max(m.w, m.h) * 0.62;
        var bubG = ctx.createRadialGradient(-br * 0.3, -m.h * 0.5 - br * 0.3, 2, 0, -m.h * 0.5, br);
        bubG.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
        bubG.addColorStop(0.65, 'rgba(255, 232, 105, 0.12)');
        bubG.addColorStop(1, 'rgba(255, 138, 178, 0.28)');
        ctx.fillStyle = bubG;
        ctx.beginPath();
        ctx.arc(0, -m.h * 0.52, br, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 2. 其余 8 种奶黄家族角色：贴图优先，无贴图时走拟 3D 哑光粘土 Canvas 绘制
      var customImg = getLoadedCustomImage(m.assetKey, m.isLeader);
      if (customImg) {
        ctx.drawImage(customImg, -m.w * 0.5, -m.h, m.w, m.h);
      } else if (isBalloon) {
        drawBalloonInflatedClay(ctx, roleId, m.w, m.h, m.runPhase, timeSec, m.uid);
      } else {
        drawFamilyClayRole(ctx, roleId, m.w, m.h, m.runPhase, timeSec, {
          inAir: !m.onGround,
          uid: m.uid,
          isLeader: m.isLeader
        });
      }
    }

    // 稀有彩蛋「奔跑奶蛙」头顶金色小星标 + 欢快「哈哈哈」气泡
    if (isEggRunner && !m.isLeader && !isIronhead) {
      var starG = ctx.createRadialGradient(-1, -m.h - 7, 0.5, 0, -m.h - 6, 5);
      starG.addColorStop(0, '#FFF8B8');
      starG.addColorStop(0.55, '#FBBF24');
      starG.addColorStop(1, '#D97706');
      ctx.fillStyle = starG;
      ctx.beginPath();
      ctx.arc(0, -m.h - 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isEggRunner) {
      var bubY = -m.h - 24 + Math.sin(timeSec * 8 + m.uid) * 3;
      ctx.save();
      ctx.rotate(-(m.tilt + m.flipAngle));
      ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, bubY, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B45309';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('哈哈哈!', 0, bubY + 0.5);
      ctx.restore();
    }

    // 领头大笑奶蛙头顶 3D 哑光小金冠
    if (m.isLeader && !isIronhead) {
      var crownY = isBalloon ? -m.h * 1.12 : -m.h - 1;
      drawClayCrown(ctx, 0, crownY, 0.85);
    }

    // 【忍者奶蛙】飘动红护额 + 翠绿竹剑
    if (isNinja) {
      drawNinjaGear(ctx, m, timeSec);
    }

    // 【铁头奶蛙】反光金属奶锅头盔 + 前方半透明冲锋气浪
    if (isIronhead) {
      drawIronheadGear(ctx, m, timeSec);
    }

    ctx.restore();
  };

  Swarm.prototype._drawGiant = function (ctx, timeSec) {
    var g = this.giantState;
    var footX = g.x + g.w * 0.5;
    var footY = g.y + g.h;
    var stompBob = g.onGround ? -Math.abs(Math.sin(g.runPhase)) * 10 : 0;

    ctx.save();

    // 1. 巨无霸超大柔和接地阴影与重踏光环
    drawSoftGroundShadow(ctx, footX, footY + 4, g.w * 0.56 * g.scaleX, 13, 0.34);
    if (this.giantStepFlash > 0) {
      var stepA = clamp(this.giantStepFlash / 0.25, 0, 1);
      var shockG = ctx.createRadialGradient(footX, footY, 12, footX, footY, g.w * 0.85);
      shockG.addColorStop(0, 'rgba(255, 232, 105, 0)');
      shockG.addColorStop(0.7, 'rgba(255, 210, 56, ' + (stepA * 0.32) + ')');
      shockG.addColorStop(1, 'rgba(255, 210, 56, 0)');
      ctx.fillStyle = shockG;
      ctx.beginPath();
      ctx.ellipse(footX, footY + 2, g.w * 0.85, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 合体巨无霸主体：贴图优先，否则绘制超巨大精致哑光粘土大笑奶蛙
    ctx.save();
    ctx.translate(footX, footY + stompBob);
    ctx.scale(g.scaleX, g.scaleY);

    // 周身金色气场柔光
    var giantAura = ctx.createRadialGradient(0, -g.h * 0.5, g.w * 0.15, 0, -g.h * 0.5, g.h * 0.72);
    giantAura.addColorStop(0, 'rgba(255, 240, 140, 0.32)');
    giantAura.addColorStop(0.6, 'rgba(255, 183, 3, 0.14)');
    giantAura.addColorStop(1, 'rgba(255, 183, 3, 0)');
    ctx.fillStyle = giantAura;
    ctx.beginPath();
    ctx.arc(0, -g.h * 0.5, g.h * 0.72, 0, Math.PI * 2);
    ctx.fill();

    var giantImg = getLoadedCustomImage('leader_naigua', true);
    if (giantImg) {
      ctx.drawImage(giantImg, -g.w * 0.5, -g.h, g.w, g.h);
    } else {
      drawLaughFrogClay(ctx, g.w, g.h, g.runPhase, timeSec, {
        inAir: !g.onGround,
        uid: 0,
        isLeader: true,
        forceLaugh: true
      });
    }

    // 超大 3D 哑光金色王冠
    drawClayCrown(ctx, 2, -g.h * 0.96, 2.75);
    ctx.restore();

    // 3. 双眸高亮能量激光（双光点汇聚 + 炽白核心 + 金橙能量护套 + 飞溅电光粒子）
    var sGiant = Math.min(g.w / 54, g.h / 62);
    var eyeFarX = footX + 12.2 * sGiant * g.scaleX;
    var eyeFarY = footY + stompBob - 53.2 * sGiant * g.scaleY;
    var eyeNearX = footX + 1.8 * sGiant * g.scaleX;
    var eyeNearY = footY + stompBob - 52.4 * sGiant * g.scaleY;
    var beamOriginX = (eyeFarX + eyeNearX) * 0.5 + 8;
    var beamOriginY = (eyeFarY + eyeNearY) * 0.5;
    var beamLen = SWARM_TRANSFORMS.giant.laserRange;
    var pulseW = 18 + Math.sin(timeSec * 32) * 5;
    var endX = beamOriginX + beamLen;
    var endY = beamOriginY + 128;

    // 外层宽幅金橙能量光晕
    var outerLaser = ctx.createLinearGradient(beamOriginX, beamOriginY, endX, endY);
    outerLaser.addColorStop(0, 'rgba(255, 245, 157, 0.85)');
    outerLaser.addColorStop(0.35, 'rgba(255, 183, 3, 0.58)');
    outerLaser.addColorStop(0.8, 'rgba(255, 107, 147, 0.24)');
    outerLaser.addColorStop(1, 'rgba(255, 107, 147, 0)');
    ctx.fillStyle = outerLaser;
    ctx.beginPath();
    ctx.moveTo(beamOriginX - 4, beamOriginY - pulseW * 0.85);
    ctx.lineTo(endX, endY - 58);
    ctx.lineTo(endX, endY + 62);
    ctx.lineTo(beamOriginX - 4, beamOriginY + pulseW * 0.85);
    ctx.closePath();
    ctx.fill();

    // 中层高能光束
    var midLaser = ctx.createLinearGradient(beamOriginX, beamOriginY, endX, endY);
    midLaser.addColorStop(0, 'rgba(255, 255, 240, 0.96)');
    midLaser.addColorStop(0.45, 'rgba(255, 224, 102, 0.86)');
    midLaser.addColorStop(1, 'rgba(255, 165, 30, 0.1)');
    ctx.fillStyle = midLaser;
    ctx.beginPath();
    ctx.moveTo(eyeNearX, eyeNearY - 6);
    ctx.lineTo(eyeFarX, eyeFarY - 8);
    ctx.lineTo(endX, endY - 24);
    ctx.lineTo(endX, endY + 28);
    ctx.lineTo(eyeNearX, eyeNearY + 8);
    ctx.closePath();
    ctx.fill();

    // 炽白激光双芯线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 5.5 + Math.sin(timeSec * 36) * 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(eyeNearX, eyeNearY);
    ctx.lineTo(endX * 0.96, endY + 4);
    ctx.stroke();

    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(eyeFarX, eyeFarY);
    ctx.lineTo(endX * 0.98, endY - 8);
    ctx.stroke();

    // 双眼能量蓄力十字星芒
    var eyes = [
      [eyeNearX, eyeNearY, 15],
      [eyeFarX, eyeFarY, 13]
    ];
    for (var e = 0; e < eyes.length; e++) {
      var ex = eyes[e][0];
      var ey = eyes[e][1];
      var er = eyes[e][2] + Math.sin(timeSec * 28 + e) * 2.5;
      var eg = ctx.createRadialGradient(ex, ey, 1.5, ex, ey, er);
      eg.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      eg.addColorStop(0.42, 'rgba(255, 232, 105, 0.82)');
      eg.addColorStop(1, 'rgba(255, 165, 30, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }

    // 沿激光束飞驰的高亮能量粒子
    for (var sp = 0; sp < 5; sp++) {
      var frac = ((timeSec * 2.8 + sp * 0.21) % 1);
      var sxp = lerp(beamOriginX + 18, endX - 24, frac);
      var syp = lerp(beamOriginY, endY, frac) + Math.sin(timeSec * 22 + sp * 2.4) * (10 + frac * 18);
      ctx.fillStyle = 'rgba(255, 255, 235, ' + ((1 - frac) * 0.85) + ')';
      ctx.beginPath();
      ctx.arc(sxp, syp, 2.4 + (1 - frac) * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // 【飞碟奶蛙】奶瓶 UFO 持续向下投射的半透明牵引光束
  Swarm.prototype._drawUfoAmbientBeam = function (ctx, timeSec) {
    var x = this.ufoHoverX;
    var y = this.ufoHoverY + Math.sin(timeSec * 4.5) * 6;
    var topY = y + 15;
    var botY = P.GROUND_Y + 6;
    var pulse = 1 + Math.sin(timeSec * 6.5) * 0.08 + this.ufoBeamFlash * 0.45;

    ctx.save();
    var beamG = ctx.createLinearGradient(x, topY, x, botY);
    beamG.addColorStop(0, 'rgba(255, 252, 224, ' + (0.44 + this.ufoBeamFlash * 0.25) + ')');
    beamG.addColorStop(0.35, 'rgba(137, 204, 160, ' + (0.28 + this.ufoBeamFlash * 0.18) + ')');
    beamG.addColorStop(0.75, 'rgba(167, 139, 250, 0.12)');
    beamG.addColorStop(1, 'rgba(167, 139, 250, 0)');
    ctx.fillStyle = beamG;

    ctx.beginPath();
    ctx.moveTo(x - 16 * pulse, topY);
    ctx.lineTo(x + 16 * pulse, topY);
    ctx.lineTo(x + 68 * pulse, botY);
    ctx.lineTo(x - 68 * pulse, botY);
    ctx.closePath();
    ctx.fill();

    // 光束中柔和漂浮的奶泡微粒
    for (var i = 0; i < 6; i++) {
      var p = ((timeSec * 0.55 + i * 0.17) % 1);
      var py = lerp(botY - 24, topY + 12, p);
      var spread = lerp(42, 10, p);
      var px = x + Math.sin(timeSec * 3.5 + i * 1.9) * spread;
      ctx.fillStyle = 'rgba(255, 253, 240, ' + (Math.sin(p * Math.PI) * 0.55) + ')';
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  Swarm.prototype._drawCloneBeams = function (ctx) {
    for (var i = 0; i < this.cloneBeams.length; i++) {
      var b = this.cloneBeams[i];
      var a = clamp(b.life / b.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.62;
      var grad = ctx.createLinearGradient(b.x, b.topY, b.x, b.botY);
      grad.addColorStop(0, 'rgba(255, 253, 232, 0.95)');
      grad.addColorStop(0.35, 'rgba(110, 231, 183, 0.72)');
      grad.addColorStop(1, 'rgba(167, 139, 250, 0.04)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.x - 15, b.topY);
      ctx.lineTo(b.x + 15, b.topY);
      ctx.lineTo(b.x + 48, b.botY);
      ctx.lineTo(b.x - 48, b.botY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };

  // 【飞碟奶蛙】头顶悬浮发光奶瓶 UFO（无生硬黑边）
  Swarm.prototype._drawUfoCraft = function (ctx, timeSec) {
    var x = this.ufoHoverX;
    var y = this.ufoHoverY + Math.sin(timeSec * 4.5) * 6;
    var tilt = Math.sin(timeSec * 3.2) * 0.06;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // 1. 整体柔和发光光环
    var outerGlow = ctx.createRadialGradient(0, -4, 8, 0, -4, 48);
    outerGlow.addColorStop(0, 'rgba(255, 248, 196, ' + (0.42 + this.ufoBeamFlash * 0.3) + ')');
    outerGlow.addColorStop(0.55, 'rgba(137, 204, 160, 0.22)');
    outerGlow.addColorStop(1, 'rgba(167, 139, 250, 0)');
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.arc(0, -4, 48, 0, Math.PI * 2);
    ctx.fill();

    // 2. 底部发射器亮光圆灯
    var emitG = ctx.createRadialGradient(0, 12, 2, 0, 12, 18);
    emitG.addColorStop(0, '#FFFFFF');
    emitG.addColorStop(0.45, '#A7F3D0');
    emitG.addColorStop(1, 'rgba(167, 243, 208, 0)');
    ctx.fillStyle = emitG;
    ctx.beginPath();
    ctx.ellipse(0, 12, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. 飞碟金黄金属碟环（环绕奶瓶底座）
    var rimG = ctx.createLinearGradient(-38, 2, 38, 12);
    rimG.addColorStop(0, '#D98E1B');
    rimG.addColorStop(0.28, '#FFF099');
    rimG.addColorStop(0.55, '#FFD238');
    rimG.addColorStop(0.82, '#FFE869');
    rimG.addColorStop(1, '#C97B12');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 38, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 碟身上缘柔光高光
    ctx.fillStyle = 'rgba(255, 254, 236, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-6, 2.5, 24, 4.2, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // 4. 发光奶瓶舱体（磨砂半透明奶瓶 + 晃动温热牛奶 + 刻度线）
    var bottleG = ctx.createLinearGradient(-15, -26, 15, 2);
    bottleG.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    bottleG.addColorStop(0.5, 'rgba(241, 245, 255, 0.78)');
    bottleG.addColorStop(1, 'rgba(219, 234, 254, 0.85)');
    ctx.fillStyle = bottleG;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-14.5, -24, 29, 27, 9) : ctx.rect(-14.5, -24, 29, 27);
    ctx.fill();

    // 瓶内发光香浓牛奶液面
    ctx.save();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-13, -22.5, 26, 24, 7.5) : ctx.rect(-13, -22.5, 26, 24);
    ctx.clip();
    var milkWave = Math.sin(timeSec * 7) * 2.2;
    var milkG = ctx.createLinearGradient(0, -14, 0, 3);
    milkG.addColorStop(0, '#FFFDF5');
    milkG.addColorStop(0.6, '#FEF3C7');
    milkG.addColorStop(1, '#FDE68A');
    ctx.fillStyle = milkG;
    ctx.beginPath();
    ctx.moveTo(-16, -12 + milkWave);
    ctx.quadraticCurveTo(0, -15 - milkWave, 16, -12 + milkWave);
    ctx.lineTo(16, 6);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 奶瓶刻度小横线与玻璃高光条
    ctx.strokeStyle = 'rgba(137, 204, 160, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -17);
    ctx.lineTo(10, -17);
    ctx.moveTo(5.5, -12);
    ctx.lineTo(10, -12);
    ctx.moveTo(4, -7);
    ctx.lineTo(10, -7);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.ellipse(-8.5, -11, 2.5, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. 奶瓶紫粉螺旋盖圈
    var collarG = ctx.createLinearGradient(-15, -28, 15, -22);
    collarG.addColorStop(0, '#8B5CF6');
    collarG.addColorStop(0.45, '#DDD6FE');
    collarG.addColorStop(1, '#6D28D9');
    ctx.fillStyle = collarG;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-15.5, -28.5, 31, 6.2, 3.2) : ctx.rect(-15.5, -28.5, 31, 6.2);
    ctx.fill();

    // 6. 顶部发光硅胶奶嘴穹顶
    var nipG = ctx.createRadialGradient(-2, -36, 1, 0, -33, 10);
    nipG.addColorStop(0, '#FFFBEB');
    nipG.addColorStop(0.5, '#FDE68A');
    nipG.addColorStop(1, '#F59E0B');
    ctx.fillStyle = nipG;
    ctx.beginPath();
    ctx.moveTo(-7.5, -28.2);
    ctx.quadraticCurveTo(-7.5, -34, -3.6, -36.5);
    ctx.quadraticCurveTo(0, -40.5, 3.6, -36.5);
    ctx.quadraticCurveTo(7.5, -34, 7.5, -28.2);
    ctx.closePath();
    ctx.fill();

    // 7. 碟身环绕发光彩灯
    var lights = [-26, -13, 0, 13, 26];
    for (var i = 0; i < lights.length; i++) {
      var phaseOn = (Math.floor(timeSec * 9) + i) % 3;
      var lc = phaseOn === 0 ? '#6EE7B7' : phaseOn === 1 ? '#F9A8D4' : '#FEF08A';
      var lg = ctx.createRadialGradient(lights[i], 6.5, 0.5, lights[i], 6.5, 5.2);
      lg.addColorStop(0, '#FFFFFF');
      lg.addColorStop(0.45, lc);
      lg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lights[i], 6.5, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // 【忍者奶蛙】翠绿竹剑挥砍月牙刀光 + 剑影残影 + 竹叶微光
  Swarm.prototype._drawSlashEffects = function (ctx) {
    for (var i = 0; i < this.slashEffects.length; i++) {
      var s = this.slashEffects[i];
      var a = clamp(s.life / s.maxLife, 0, 1);
      var expand = 1 + (1 - a) * 0.25;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.scale(expand, expand);

      // 外层翡翠刀气扩散残影
      ctx.globalAlpha = a * 0.42;
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 18 * a + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-18, 0, 44, -1.02, 1.02);
      ctx.stroke();

      // 滞后一拍的双重挥砍残影弧
      ctx.globalAlpha = a * 0.72;
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 9.5 * a + 2;
      ctx.beginPath();
      ctx.arc(-14, 0, 41, -0.92, 0.92);
      ctx.stroke();

      ctx.globalAlpha = a * 0.48;
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = 5 * a + 1.5;
      ctx.beginPath();
      ctx.arc(-25, 0, 38, -0.82, 0.82);
      ctx.stroke();

      // 炽亮竹刃白芯
      ctx.globalAlpha = a * 0.95;
      ctx.strokeStyle = '#ECFDF5';
      ctx.lineWidth = 3.6 * a + 1;
      ctx.beginPath();
      ctx.arc(-13, 0, 41, -0.76, 0.76);
      ctx.stroke();

      // 飞散翠绿竹叶残影
      ctx.fillStyle = '#34D399';
      ctx.globalAlpha = a * 0.85;
      var drift = (1 - a) * 18;
      ctx.beginPath();
      ctx.ellipse(22 + drift, -14 - drift * 0.4, 5.5, 2.2, 0.5, 0, Math.PI * 2);
      ctx.ellipse(18 + drift * 0.8, 16 + drift * 0.35, 5.0, 2.0, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  };

  NR.Swarm = Swarm;
  NR.SwarmMember = SwarmMember;
  NR.SWARM_TRANSFORMS = SWARM_TRANSFORMS;
  NR.SWARM_TRANSFORM_ORDER = SWARM_TRANSFORM_ORDER;
})(window);
