(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  const CTRL_AND_BIDI_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
  const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-zA-Z]{3,20})$/;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizePlayerName(raw, fallback, maxLen) {
    const limit = maxLen || 16;
    const cleaned = String(raw == null ? '' : raw)
      .replace(CTRL_AND_BIDI_RE, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, limit);
    return cleaned || fallback || 'COMMANDER-01';
  }

  function sanitizeRoomCode(raw, maxLen) {
    const limit = maxLen || 12;
    return String(raw == null ? '' : raw)
      .replace(CTRL_AND_BIDI_RE, '')
      .replace(/[^A-Za-z0-9_-]/g, '')
      .toUpperCase()
      .slice(0, limit);
  }

  function sanitizeCssColor(color, fallback) {
    const val = String(color == null ? '' : color).trim();
    return SAFE_COLOR_RE.test(val) ? val : (fallback || '#00f2ff');
  }

  function setHintSegments(el, segments) {
    if (!el) return;
    el.textContent = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (typeof seg === 'string') {
        frag.appendChild(document.createTextNode(seg));
      } else if (seg && seg.tag) {
        const node = document.createElement(seg.tag);
        node.textContent = String(seg.text == null ? '' : seg.text);
        frag.appendChild(node);
      }
    }
    el.appendChild(frag);
  }

  TT.escapeHtml = escapeHtml;
  TT.sanitizePlayerName = sanitizePlayerName;
  TT.sanitizeRoomCode = sanitizeRoomCode;

  /**
   * 核心战场模拟世界（GameWorld）
   * 与输入源（本地键盘 / AI / 远端网络）完全解耦，仅依赖统一的 { throttle, turn, fire } 指令。
   */
  class GameWorld {
    constructor(options) {
      this.options = options || {};
      this.maze = null;
      this.tanks = [];
      this.projectiles = [];
      this.pickups = [];
      this.effects = new TT.EffectsManager();
      this.inputSources = Object.create(null);

      this.tick = 0;
      this.elapsed = 0;
      this.roundNumber = 1;
      this.mode = 'solo';
      this.coopDifficulty = 'normal';
      this.camera = { active: false, x: 0, y: 0, width: 0, height: 0 };
      this.pickupTimer = TT.Config.ROUND.pickupInitialDelay;

      // 回合结束缓冲状态（实现经典残局同归于尽判定）
      this.roundEnding = false;
      this.roundEndTimer = 0;
      this.roundResolved = false;

      // 回调钩子
      this.onTankDestroyed = options.onTankDestroyed || null;
      this.onRoundResolved = options.onRoundResolved || null;
      this.onCoopEnded = options.onCoopEnded || null;
      this.boss = null;
      this.coopStats = null;
      this.coopResult = null;
      this.coopEndTimer = 0;
    }

    clearTransientState() {
      if (this.boss && typeof this.boss.resetTransientState === 'function') {
        this.boss.resetTransientState();
      }
      this.projectiles = [];
      this.pickups = [];
      if (this.effects && typeof this.effects.reset === 'function') {
        this.effects.reset();
      }
      this.roundEnding = false;
      this.roundEndTimer = 0;
      this.roundResolved = false;
      this.coopResult = null;
      this.coopEndTimer = 0;
    }

    initRound(roster, mazeSizeKey, roundNumber, seed, roundOpts) {
      const opts = roundOpts || {};
      this.mode = opts.mode || 'solo';
      this.coopDifficulty = opts.difficulty || 'normal';

      this.clearTransientState();
      this.boss = null;
      this.coopStats = null;

      if (this.mode === 'coopBoss' && TT.BossArenaMap) {
        const mapPreset = Object.assign(
          {},
          (TT.Config.COOP_BOSS && TT.Config.COOP_BOSS.MAP) || {},
          { difficulty: this.coopDifficulty }
        );
        if (seed != null) mapPreset.seed = seed;
        this.maze = new TT.BossArenaMap(mapPreset);
      } else {
        const presetBase = TT.Config.MAZE_SIZES[mazeSizeKey] || TT.Config.MAZE_SIZES.standard;
        const preset = Object.assign({}, presetBase);
        if (seed != null) preset.seed = seed;
        this.maze = new TT.Maze(preset);
      }

      this.inputSources = Object.create(null);

      this.tick = 0;
      this.elapsed = 0;
      this.roundNumber = roundNumber || 1;
      this.pickupTimer = TT.Config.ROUND.pickupInitialDelay;

      const isCoop = this.mode === 'coopBoss';
      const coopCfg = (TT.Config && TT.Config.COOP_BOSS) || {};
      const spawns = this.maze.getSpawnPoints(roster.length);
      this.tanks = roster.map((entry, idx) => {
        const sp = spawns[idx];
        const maxHp = isCoop ? (entry.isAI ? (coopCfg.ALLY_HP || 3) : (coopCfg.PLAYER_HP || 4)) : 1;
        const tank = {
          id: entry.id,
          name: entry.name,
          isAI: !!entry.isAI,
          aiTier: entry.aiTier || null,
          isRemote: !!entry.isRemote,
          team: entry.team || null,
          palette: entry.palette,
          score: entry.score || 0,
          hp: maxHp,
          maxHp: maxHp,
          invulnTimer: 0,
          x: sp.x,
          y: sp.y,
          vx: 0,
          vy: 0,
          angle: sp.angle,
          alive: true,
          weapon: 'normal',
          ammo: Infinity,
          fireCooldown: 0.35, // 开局极短保护，防止误触空格瞬间走火
          recoil: 0,
          trackAccum: 0
        };
        this.inputSources[tank.id] = entry.createInputSource();
        return tank;
      });

      if (isCoop && TT.BossCoop) {
        this.coopStats = Object.create(null);
        for (let i = 0; i < roster.length; i++) {
          const r = roster[i];
          this.coopStats[r.id] = {
            id: r.id,
            name: r.name,
            isAI: !!r.isAI,
            palette: r.palette,
            damage: 0,
            kills: 0
          };
        }
        this.boss = TT.BossCoop.createBoss(this, this.coopDifficulty);
      }

      // 合作打 Boss 大地图启用摄像机跟随；经典模式保持关闭
      if (this.maze.isBossArena && this.maze.viewportWidth && this.maze.viewportHeight) {
        this.camera.active = true;
        this.camera.width = this.maze.viewportWidth;
        this.camera.height = this.maze.viewportHeight;
        this._updateCamera(1, true);
      } else {
        this.camera.active = false;
        this.camera.x = 0;
        this.camera.y = 0;
        this.camera.width = this.maze.width;
        this.camera.height = this.maze.height;
      }
    }

    _updateCamera(dt, snap) {
      if (!this.camera || !this.camera.active || !this.maze) return;
      const P = TT.Physics;
      const camCfg = (TT.Config.COOP_BOSS && TT.Config.COOP_BOSS.CAMERA) || { lerpSpeed: 7.5, lookAhead: 56 };

      // 优先跟随存活的人类玩家（双人合作时平滑取中点）
      let targets = this.tanks.filter(function (t) {
        return t.alive && !t.isAI;
      });
      if (targets.length === 0) {
        targets = this.getAliveTanks();
      }
      if (targets.length === 0) return;

      let focusX = 0;
      let focusY = 0;
      for (let i = 0; i < targets.length; i++) {
        const tk = targets[i];
        const ahead = targets.length === 1 ? camCfg.lookAhead : camCfg.lookAhead * 0.45;
        focusX += tk.x + Math.cos(tk.angle) * ahead;
        focusY += tk.y + Math.sin(tk.angle) * ahead;
      }
      focusX /= targets.length;
      focusY /= targets.length;

      const maxCamX = Math.max(0, this.maze.width - this.camera.width);
      const maxCamY = Math.max(0, this.maze.height - this.camera.height);
      const targetX = P.clamp(focusX - this.camera.width * 0.5, 0, maxCamX);
      const targetY = P.clamp(focusY - this.camera.height * 0.5, 0, maxCamY);

      if (snap) {
        this.camera.x = targetX;
        this.camera.y = targetY;
      } else {
        const factor = 1 - Math.exp(-camCfg.lerpSpeed * dt);
        this.camera.x = P.lerp(this.camera.x, targetX, factor);
        this.camera.y = P.lerp(this.camera.y, targetY, factor);
      }
    }

    getAliveTanks() {
      return this.tanks.filter(function (t) {
        return t.alive;
      });
    }

    damageTank(tank, amount, killerId, weaponId) {
      if (!tank || !tank.alive) return;

      // 经典模式保持 1 击必杀原样，仅合作打 Boss 模式走多点扣血与短暂无敌帧
      if (this.mode !== 'coopBoss') {
        this.destroyTank(tank, killerId, weaponId);
        return;
      }

      if (tank.invulnTimer > 0) return;

      const dmg = Math.max(1, Math.round(Number.isFinite(amount) ? amount : 1));
      const curHp = tank.hp != null ? tank.hp : 1;
      const nextHp = curHp - dmg;

      if (nextHp > 0) {
        const coopCfg = (TT.Config && TT.Config.COOP_BOSS) || {};
        tank.hp = nextHp;
        tank.invulnTimer = coopCfg.INVULN_DURATION || 0.9;
        if (this.effects) {
          this.effects.spawnWallSpark(tank.x, tank.y, 0, -1, '#ff4d6d');
          this.effects.spawnPickupEffect(tank.x, tank.y - 16, '#ff4d6d', '-' + dmg + ' HP');
          this.effects.addShake(dmg >= 2 ? 7 : 4.5);
        }
        if (TT.Audio) TT.Audio.playBounce();
        return;
      }

      // 伤害致命：直接归零并走阵亡爆炸流程
      tank.hp = 0;
      this.destroyTank(tank, killerId, weaponId);
    }

    destroyTank(tank, killerId, weaponId) {
      if (!tank || !tank.alive) return;

      // 合作打 Boss 模式：联军拥有多格装甲与短暂受击无敌帧；经典模式保持 1 击必杀原汁原味
      if (this.mode === 'coopBoss') {
        if (tank.invulnTimer > 0) return;
        if (tank.hp != null && tank.hp > 1) {
          const coopCfg = (TT.Config && TT.Config.COOP_BOSS) || {};
          tank.hp -= 1;
          tank.invulnTimer = coopCfg.INVULN_DURATION || 0.9;
          if (this.effects) {
            this.effects.spawnWallSpark(tank.x, tank.y, 0, -1, '#ff4d6d');
            this.effects.spawnPickupEffect(tank.x, tank.y - 16, '#ff4d6d', '-1 HP');
            this.effects.addShake(4.5);
          }
          if (TT.Audio) TT.Audio.playBounce();
          return;
        }
        tank.hp = 0;
      }

      tank.alive = false;
      tank.vx = 0;
      tank.vy = 0;

      this.effects.spawnTankExplosion(tank.x, tank.y, tank.palette);
      TT.Audio.playExplosion();

      if (this.mode === 'coopBoss' && tank.isMinion && killerId && this.coopStats && this.coopStats[killerId]) {
        this.coopStats[killerId].kills += 1;
      }

      if (this.onTankDestroyed) {
        this.onTankDestroyed(tank, killerId, weaponId);
      }

      if (this.mode === 'coopBoss') {
        // 合作模式胜负统一由 TT.BossCoop.updateWorld 判定（击败 Boss 胜利 / 人类玩家全灭失败）
        return;
      }

      const aliveCount = this.getAliveTanks().length;
      if (aliveCount <= 1 && !this.roundEnding && !this.roundResolved) {
        this.roundEnding = true;
        this.roundEndTimer = aliveCount === 0 ? 1.15 : TT.Config.ROUND.endGraceSeconds;
      }
    }

    step(dt, commandOverrides) {
      if (!this.maze) return;
      this.tick++;
      this.elapsed += dt;

      const P = TT.Physics;
      const cfg = TT.Config.TANK;
      const overrides = commandOverrides || null;

      // 1. 采样各坦克输入并更新运动与开火
      for (let i = 0; i < this.tanks.length; i++) {
        const tank = this.tanks[i];
        if (!tank.alive) continue;

        tank.fireCooldown = Math.max(0, tank.fireCooldown - dt);
        tank.recoil = Math.max(0, tank.recoil - dt * 24);
        if (tank.invulnTimer > 0) tank.invulnTimer = Math.max(0, tank.invulnTimer - dt);

        let cmd = overrides && overrides[tank.id] ? overrides[tank.id] : null;
        if (!cmd) {
          const src = this.inputSources[tank.id];
          cmd = src ? src.sample(tank, this, dt) : TT.Input.emptyCommand();
        }

        const aiProf = tank.aiTier && TT.Config.AI_PROFILES ? TT.Config.AI_PROFILES[tank.aiTier] : null;
        const turnMult = (aiProf && aiProf.turnSpeedMult) || 1;
        const fwdMult = (aiProf && aiProf.forwardSpeedMult) || 1;
        const revMult = (aiProf && aiProf.backwardSpeedMult) || 1;

        // 平滑转向
        const turn = P.clamp(cmd.turn || 0, -1, 1);
        tank.angle = P.normalizeAngle(tank.angle + turn * cfg.turnSpeed * turnMult * dt);

        // 前进与后退
        const throttle = P.clamp(cmd.throttle || 0, -1, 1);
        const moveSpeed = throttle >= 0 ? throttle * cfg.forwardSpeed * fwdMult : throttle * cfg.backwardSpeed * revMult;
        const oldX = tank.x;
        const oldY = tank.y;

        tank.x += Math.cos(tank.angle) * moveSpeed * dt;
        tank.y += Math.sin(tank.angle) * moveSpeed * dt;

        // 墙壁平滑防卡碰撞
        P.resolveCircleWalls(tank, cfg.radius, this.maze.walls);

        // 记录瞬时速度（供 AI 预判提前量与履带痕迹计算）
        const movedDist = P.dist(oldX, oldY, tank.x, tank.y);
        tank.vx = (tank.x - oldX) / dt;
        tank.vy = (tank.y - oldY) / dt;

        // 履带印记生成
        tank.trackAccum += movedDist;
        if (tank.trackAccum >= cfg.trackSpacing) {
          tank.trackAccum = 0;
          this.effects.addTrack(tank.x, tank.y, tank.angle, 'rgba(130, 174, 232, 0.25)');
        }

        // 开火
        if (cmd.fire) {
          TT.Weapons.fire(tank, this);
          if (aiProf && aiProf.cooldownMult && tank.fireCooldown > 0) {
            tank.fireCooldown *= aiProf.cooldownMult;
          }
        }
      }

      // 2. 坦克间弹性分离 + 二次墙体约束
      for (let i = 0; i < this.tanks.length; i++) {
        if (!this.tanks[i].alive) continue;
        for (let j = i + 1; j < this.tanks.length; j++) {
          if (!this.tanks[j].alive) continue;
          if (P.resolveTankPair(this.tanks[i], this.tanks[j], cfg.radius)) {
            P.resolveCircleWalls(this.tanks[i], cfg.radius, this.maze.walls);
            P.resolveCircleWalls(this.tanks[j], cfg.radius, this.maze.walls);
          }
        }
      }

      // 3. 更新所有子弹、镜面反弹、追踪导弹与命中判定
      TT.Weapons.updateProjectiles(this, dt);

      // 4. 更新道具箱刷新与拾取
      TT.Weapons.updatePickups(this, dt);

      // 4.5 合作打 Boss 模式：更新终极 Boss 技能循环、护卫小兵召唤与胜负判定
      if (this.mode === 'coopBoss' && TT.BossCoop) {
        TT.BossCoop.updateWorld(this, dt);
      }

      // 5. 更新特效与震屏
      this.effects.update(dt);

      // 5.5 大地图模式平滑更新摄像机跟随（经典模式未激活，零开销）
      if (this.camera && this.camera.active) {
        this._updateCamera(dt, false);
      }

      // 6. 回合结算倒计时
      if (this.roundEnding && !this.roundResolved) {
        this.roundEndTimer -= dt;
        if (this.roundEndTimer <= 0) {
          this.roundResolved = true;
          this.roundEnding = false;
          const survivors = this.getAliveTanks();
          const winner = survivors.length === 1 ? survivors[0] : null;
          if (this.onRoundResolved) {
            this.onRoundResolved(winner);
          }
        }
      }
    }

    // 导出权威状态快照（供 NetworkAdapter.broadcastState 联机同步）
    exportSnapshot() {
      return {
        tick: this.tick,
        roundNumber: this.roundNumber,
        seed: this.maze ? this.maze.seed : 0,
        tanks: this.tanks.map(function (t) {
          return {
            id: t.id,
            x: Math.round(t.x * 10) / 10,
            y: Math.round(t.y * 10) / 10,
            a: Math.round(t.angle * 1000) / 1000,
            alive: t.alive,
            w: t.weapon,
            ammo: Number.isFinite(t.ammo) ? t.ammo : -1,
            score: t.score
          };
        }),
        projectiles: this.projectiles.map(function (p) {
          return {
            id: p.id,
            k: p.kind,
            x: Math.round(p.x * 10) / 10,
            y: Math.round(p.y * 10) / 10,
            vx: Math.round(p.vx),
            vy: Math.round(p.vy)
          };
        }),
        pickups: this.pickups.map(function (pk) {
          return { id: pk.id, w: pk.weaponId, x: Math.round(pk.x), y: Math.round(pk.y) };
        })
      };
    }

    // 远端客户端应用权威状态快照（轻量插值同步入口）
    applySnapshot(snapshot) {
      if (!snapshot || !snapshot.tanks) return;
      for (let i = 0; i < snapshot.tanks.length; i++) {
        const st = snapshot.tanks[i];
        const local = this.tanks.find(function (t) {
          return t.id === st.id;
        });
        if (!local) continue;
        local.x = TT.Physics.lerp(local.x, st.x, 0.55);
        local.y = TT.Physics.lerp(local.y, st.y, 0.55);
        local.angle = st.a;
        local.alive = st.alive;
        local.weapon = st.w;
        local.ammo = st.ammo < 0 ? Infinity : st.ammo;
        local.score = st.score;
      }
    }
  }

  /**
   * 主应用控制器（TankTroubleApp）
   * 负责大厅 UI、模式切换、固定步长主循环、回合流转、计分板与联机适配调度。
   */
  class TankTroubleApp {
    constructor() {
      this._cacheDom();

      this.renderer = new TT.Renderer(this.dom.gameCanvas, this.dom.minimapCanvas);
      this.world = new GameWorld({
        onTankDestroyed: this._handleTankDestroyed.bind(this),
        onRoundResolved: this._handleRoundResolved.bind(this),
        onCoopEnded: this._handleCoopEnded.bind(this)
      });

      // 大厅默认配置
      this.settings = {
        mode: 'duel',         // duel | solo | versus | coopBoss | online
        duelAiId: 'doubao',
        duelMazeSize: 'standard',
        soloAiCount: 2,
        soloDifficulty: 'tactical',
        soloTargetScore: 5,
        soloMazeSize: 'standard',
        versusAiCount: 0,
        versusTargetScore: 5,
        coopPlayers: 1,
        coopDifficulty: 'normal'
      };

      this.duelClears = this._loadDuelClears();

      // 对局运行态
      this.state = 'lobby'; // lobby | playing | paused | betweenRounds | matchOver
      this.roster = [];
      this.targetScore = 5;
      this.mazeSizeKey = 'standard';
      this.roundNumber = 1;
      this.betweenRoundsTimer = 0;
      this.matchElapsed = 0;
      this.matchKills = Object.create(null);
      this.matchScoreSubmitted = false;

      // 联机适配器与沙盒回环桥接
      this.netAdapter = null;
      this.onlineLocalTankId = 'p1';
      this.onlineInputSender = null;
      this.onlineRemoteInput = null;
      this.snapshotTickCounter = 0;

      // 主循环时钟与后台切屏保护
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this.hudRefreshAccum = 0;
      this.rafId = null;
      this.isPageHidden = typeof document !== 'undefined' ? !!document.hidden : false;
      this.autoPausedByBackground = false;
      this._boundLoop = this._loop.bind(this);

      this._initTouchControls();
      this._bindLobbyUI();
      this._bindHudControls();
      this._bindGlobalHotkeys();
      this._bindBackgroundGuards();

      // 在背景绘制一张待机演示迷宫，让大厅更有沉浸感
      this._renderPreviewBackdrop();
      this._restartLoop();
    }

    _cacheDom() {
      const $ = (id) => document.getElementById(id);
      this.dom = {
        scoreboard: $('scoreboard'),
        roundBadge: $('roundBadge'),
        netStatusBadge: $('netStatusBadge'),
        btnAudio: $('btnAudio'),
        btnPause: $('btnPause'),
        btnQuickRestart: $('btnQuickRestart'),
        btnBackLobby: $('btnBackLobby'),

        gameCanvas: $('gameCanvas'),
        minimapCanvas: $('minimapCanvas'),
        touchControls: $('touchControls'),
        aliveCountLabel: $('aliveCountLabel'),
        p1ControlHint: $('p1ControlHint'),
        p2ControlHint: $('p2ControlHint'),
        globalControlHint: $('globalControlHint'),
        btnLobbyLeaderboard: $('btnLobbyLeaderboard'),

        bossHudBar: $('bossHudBar'),
        bossPhaseBadge: $('bossPhaseBadge'),
        bossHudName: $('bossHudName'),
        bossSkillTag: $('bossSkillTag'),
        bossHpDelayed: $('bossHpDelayed'),
        bossHpFill: $('bossHpFill'),
        bossHpText: $('bossHpText'),

        roundBanner: $('roundBanner'),
        roundBannerTitle: $('roundBannerTitle'),
        roundBannerSub: $('roundBannerSub'),

        pauseOverlay: $('pauseOverlay'),
        btnResume: $('btnResume'),
        btnPauseRestart: $('btnPauseRestart'),
        btnPauseLobby: $('btnPauseLobby'),

        matchOverOverlay: $('matchOverOverlay'),
        winnerTitle: $('winnerTitle'),
        winnerSub: $('winnerSub'),
        finalScoreList: $('finalScoreList'),
        matchCoinBanner: $('matchCoinBanner'),
        btnNextDuelAi: $('btnNextDuelAi'),
        btnRematch: $('btnRematch'),
        btnTankLeaderboard: $('btnTankLeaderboard'),
        btnMatchLobby: $('btnMatchLobby'),

        lobbyOverlay: $('lobbyOverlay'),
        duelAiGrid: $('duelAiGrid'),
        duelSelectedSummary: $('duelSelectedSummary'),
        btnStartDuel: $('btnStartDuel'),
        btnStartSolo: $('btnStartSolo'),
        btnStartVersus: $('btnStartVersus'),
        btnStartCoopBoss: $('btnStartCoopBoss'),

        netTransportSelect: $('netTransportSelect'),
        netEndpointInput: $('netEndpointInput'),
        netPlayerNameInput: $('netPlayerNameInput'),
        netRoomCodeInput: $('netRoomCodeInput'),
        btnGenRoomCode: $('btnGenRoomCode'),
        onlineStateLabel: $('onlineStateLabel'),
        onlinePingLabel: $('onlinePingLabel'),
        onlineLogBox: $('onlineLogBox'),
        btnHostRoom: $('btnHostRoom'),
        btnJoinRoom: $('btnJoinRoom'),
        btnStartOnlineMatch: $('btnStartOnlineMatch')
      };
    }

    _bindSegmented(groupId, onChange) {
      const group = document.getElementById(groupId);
      if (!group) return;
      const buttons = group.querySelectorAll('.seg-btn');
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          buttons.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          onChange(btn.getAttribute('data-value'));
        });
      });
    }

    _bindLobbyUI() {
      // 模式 Tab 切换
      const tabs = document.querySelectorAll('.tab-btn');
      const panels = document.querySelectorAll('.tab-panel');
      tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
          const key = tab.getAttribute('data-tab');
          tabs.forEach((t) => t.classList.toggle('active', t === tab));
          panels.forEach((p) => p.classList.toggle('active', p.id === 'tab-' + key));
        });
      });

      // 1v1 AI 单挑 6 档选择与迷宫规模
      this._renderDuelAiCards();
      this._bindSegmented('duelMazeSizeGroup', (v) => {
        this.settings.duelMazeSize = v || 'standard';
      });

      if (this.dom.btnStartDuel) {
        this.dom.btnStartDuel.addEventListener('click', () => {
          TT.Audio.ensureContext();
          this.startMatch('duel');
        });
      }

      // 单人配置分段按钮
      this._bindSegmented('soloAiCountGroup', (v) => {
        this.settings.soloAiCount = parseInt(v, 10) || 2;
      });
      this._bindSegmented('soloDifficultyGroup', (v) => {
        this.settings.soloDifficulty = v || 'tactical';
      });
      this._bindSegmented('soloTargetScoreGroup', (v) => {
        this.settings.soloTargetScore = parseInt(v, 10) || 5;
      });
      this._bindSegmented('soloMazeSizeGroup', (v) => {
        this.settings.soloMazeSize = v || 'standard';
      });

      // 双人配置分段按钮
      this._bindSegmented('versusAiCountGroup', (v) => {
        this.settings.versusAiCount = parseInt(v, 10) || 0;
      });
      this._bindSegmented('versusTargetScoreGroup', (v) => {
        this.settings.versusTargetScore = parseInt(v, 10) || 5;
      });

      // 合作打 Boss 配置分段按钮
      this._bindSegmented('coopPlayersGroup', (v) => {
        this.settings.coopPlayers = parseInt(v, 10) || 1;
      });
      this._bindSegmented('coopDifficultyGroup', (v) => {
        this.settings.coopDifficulty = v || 'normal';
      });

      // 启动按钮
      this.dom.btnStartSolo.addEventListener('click', () => {
        TT.Audio.ensureContext();
        this.startMatch('solo');
      });

      this.dom.btnStartVersus.addEventListener('click', () => {
        TT.Audio.ensureContext();
        this.startMatch('versus');
      });

      if (this.dom.btnStartCoopBoss) {
        this.dom.btnStartCoopBoss.addEventListener('click', () => {
          TT.Audio.ensureContext();
          this.startMatch('coopBoss');
        });
      }

      if (this.dom.btnLobbyLeaderboard) {
        this.dom.btnLobbyLeaderboard.addEventListener('click', () => {
          if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
            global.PlayroomStore.openModal('tank-trouble');
          }
        });
      }

      // 联机大厅按钮与输入清洗
      if (this.dom.netPlayerNameInput) {
        this.dom.netPlayerNameInput.addEventListener('blur', () => {
          this.dom.netPlayerNameInput.value = sanitizePlayerName(this.dom.netPlayerNameInput.value, 'COMMANDER-01', 16);
        });
      }
      if (this.dom.netRoomCodeInput) {
        this.dom.netRoomCodeInput.addEventListener('blur', () => {
          const code = sanitizeRoomCode(this.dom.netRoomCodeInput.value, 12);
          this.dom.netRoomCodeInput.value = code || TT.Network.generateRoomCode();
        });
      }
      this.dom.btnGenRoomCode.addEventListener('click', () => {
        this.dom.netRoomCodeInput.value = TT.Network.generateRoomCode();
      });

      this.dom.btnHostRoom.addEventListener('click', () => {
        this._connectOnlineRoom('host');
      });

      this.dom.btnJoinRoom.addEventListener('click', () => {
        this._connectOnlineRoom('join');
      });

      this.dom.btnStartOnlineMatch.addEventListener('click', async () => {
        TT.Audio.ensureContext();
        if (!this.netAdapter || this.netAdapter.state !== 'connected') {
          await this._connectOnlineRoom('host');
        }
        this.startMatch('online');
      });
    }

    _initTouchControls() {
      const touch = TT.Input && TT.Input.touch;
      if (!touch) return;

      if (this.dom.touchControls) {
        touch.bindDom(this.dom.touchControls);
      }

      // 在顶栏插入一个轻量的触控开关按钮，方便平板外接键盘或电脑端测试时手动切换
      if (this.dom.btnAudio && this.dom.btnAudio.parentNode) {
        const btn = document.createElement('button');
        btn.id = 'btnTouchToggle';
        btn.type = 'button';
        btn.className = 'hud-btn';
        btn.title = '显示/隐藏虚拟触控摇杆';
        btn.textContent = '🕹 触控';
        this.dom.btnAudio.parentNode.insertBefore(btn, this.dom.btnAudio);
        this.dom.btnTouchToggle = btn;

        btn.addEventListener('click', () => {
          touch.setEnabled(!touch.enabled);
          this._syncTouchUI();
        });
      }

      // 自动识别手机 / 平板设备并开启虚拟触控
      touch.setEnabled(touch.detectTouchDevice());
      this._syncTouchUI();

      // 混合设备（如触控屏笔记本 / 外接鼠标平板）首次触摸时自动激活触控层并解锁移动端音频
      global.addEventListener(
        'touchstart',
        () => {
          if (TT.Audio) TT.Audio.ensureContext();
          if (!touch.enabled) {
            touch.setEnabled(true);
            this._syncTouchUI();
          }
        },
        { once: true, passive: true }
      );
    }

    _isDualLocalMode() {
      return (
        this.settings.mode === 'versus' ||
        (this.settings.mode === 'coopBoss' && this.settings.coopPlayers === 2)
      );
    }

    _syncTouchUI() {
      const touch = TT.Input && TT.Input.touch;
      if (!touch) return;

      const layout = this._isDualLocalMode() ? 'dual' : 'single';
      touch.setLayout(layout);
      touch.setVisible(this.state === 'playing');

      if (this.dom.btnTouchToggle) {
        this.dom.btnTouchToggle.classList.toggle('active', touch.enabled);
      }
    }

    _bindHudControls() {
      this.dom.btnAudio.addEventListener('click', () => {
        this._toggleAudio();
      });

      this.dom.btnPause.addEventListener('click', () => {
        this.togglePause();
      });

      this.dom.btnQuickRestart.addEventListener('click', () => {
        if (this.state === 'lobby') return;
        this._quickRestart();
      });

      this.dom.btnBackLobby.addEventListener('click', () => {
        this.returnToLobby();
      });

      this.dom.btnResume.addEventListener('click', () => {
        this.togglePause(false);
      });

      this.dom.btnPauseRestart.addEventListener('click', () => {
        this.togglePause(false);
        this.startRound();
      });

      this.dom.btnPauseLobby.addEventListener('click', () => {
        this.returnToLobby();
      });

      if (this.dom.btnNextDuelAi) {
        this.dom.btnNextDuelAi.addEventListener('click', () => {
          const tiers = TT.Config.DUEL_TIERS || [];
          const idx = tiers.findIndex((t) => t.id === this.settings.duelAiId);
          if (idx >= 0 && idx + 1 < tiers.length) {
            this.settings.duelAiId = tiers[idx + 1].id;
            this._renderDuelAiCards();
            this.startMatch('duel');
          }
        });
      }

      this.dom.btnRematch.addEventListener('click', () => {
        this.startMatch(this.settings.mode);
      });

      this.dom.btnMatchLobby.addEventListener('click', () => {
        this.returnToLobby();
      });

      if (this.dom.btnTankLeaderboard) {
        this.dom.btnTankLeaderboard.addEventListener('click', () => {
          if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
            global.PlayroomStore.openModal('tank-trouble');
          }
        });
      }
    }

    _bindGlobalHotkeys() {
      global.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'KeyP' && (this.state === 'playing' || this.state === 'paused')) {
          e.preventDefault();
          this.togglePause();
        } else if (e.code === 'KeyR' && this.state !== 'lobby') {
          e.preventDefault();
          this._quickRestart();
        } else if (e.code === 'KeyM' && !this._isDualLocalMode()) {
          // 本地双人模式中 M 键被 P2 用作开火键，避免冲突
          e.preventDefault();
          this._toggleAudio();
        } else if (e.code === 'Escape' && this.state !== 'lobby') {
          e.preventDefault();
          this.returnToLobby();
        }
      });
    }

    _toggleAudio() {
      const muted = TT.Audio.toggleMute();
      this.dom.btnAudio.textContent = muted ? '🔇 静音' : '🔊 音效';
      this.dom.btnAudio.classList.toggle('muted', muted);
    }

    _quickRestart() {
      if (this.state === 'matchOver') {
        this.startMatch(this.settings.mode);
      } else {
        this.togglePause(false);
        this.startRound();
      }
    }

    // ==================== 联机房间大厅桥接 ====================
    _appendOnlineLog(msg) {
      const box = this.dom.onlineLogBox;
      if (!box) return;
      const now = new Date();
      const stamp =
        String(now.getHours()).padStart(2, '0') +
        ':' +
        String(now.getMinutes()).padStart(2, '0') +
        ':' +
        String(now.getSeconds()).padStart(2, '0');
      const safeMsg = String(msg == null ? '' : msg).replace(CTRL_AND_BIDI_RE, '');
      const line = '[' + stamp + '] ' + safeMsg;
      box.textContent = box.textContent ? box.textContent + '\n' + line : line;
      box.scrollTop = box.scrollHeight;
    }

    async _connectOnlineRoom(action) {
      if (this.netAdapter) {
        this.netAdapter.disconnect();
        this.netAdapter = null;
      }

      const transport = this.dom.netTransportSelect.value || 'loopback';
      const endpoint = this.dom.netEndpointInput.value.replace(CTRL_AND_BIDI_RE, '').trim();
      const playerName = sanitizePlayerName(this.dom.netPlayerNameInput.value, 'COMMANDER-01', 16);
      this.dom.netPlayerNameInput.value = playerName;
      const roomCode = sanitizeRoomCode(this.dom.netRoomCodeInput.value, 12) || TT.Network.generateRoomCode();
      this.dom.netRoomCodeInput.value = roomCode;

      const adapter = TT.Network.createAdapter(transport, {
        endpoint: endpoint,
        playerName: playerName,
        playerId: 'p1'
      });

      this.netAdapter = adapter;

      adapter.on('log', (evt) => {
        this._appendOnlineLog(evt.message);
      });

      adapter.on('status', (st) => {
        this.dom.onlineStateLabel.textContent = st.detail || st.state;
        this._updateNetBadge();
      });

      adapter.on('ping', (evt) => {
        this.dom.onlinePingLabel.textContent = 'RTT: ' + evt.rttMs + ' ms';
        this._updateNetBadge();
      });

      adapter.on('remote_input', (evt) => {
        if (this.onlineRemoteInput && evt.playerId === this.onlineLocalTankId) {
          this.onlineRemoteInput.pushRemoteInput(evt.command, evt.tick);
        }
      });

      adapter.on('remote_state', (snapshot) => {
        if (this.netAdapter && this.netAdapter.role === 'client') {
          this.world.applySnapshot(snapshot);
        }
      });

      try {
        if (action === 'host') {
          await adapter.hostRoom(roomCode);
        } else {
          await adapter.joinRoom(roomCode);
        }
      } catch (err) {
        this._appendOnlineLog('操作未能完成：' + (err && err.message ? err.message : '连接失败'));
      }
    }

    _loadDuelClears() {
      try {
        const raw = global.localStorage && global.localStorage.getItem('tank_trouble_duel_clears_v1');
        return raw ? JSON.parse(raw) : {};
      } catch (_) {
        return {};
      }
    }

    _saveDuelClear(aiId, p1Score, aiScore, elapsedSec) {
      if (!aiId) return;
      const prev = this.duelClears[aiId];
      const margin = p1Score - aiScore;
      if (!prev || margin > prev.margin || (margin === prev.margin && elapsedSec < prev.sec)) {
        this.duelClears[aiId] = {
          scoreText: p1Score + ':' + aiScore,
          margin: margin,
          sec: elapsedSec
        };
        try {
          if (global.localStorage) {
            global.localStorage.setItem('tank_trouble_duel_clears_v1', JSON.stringify(this.duelClears));
          }
        } catch (_) {}
      }
    }

    _getDuelTier(id) {
      const tiers = TT.Config.DUEL_TIERS || [];
      return tiers.find((t) => t.id === id) || tiers[0] || null;
    }

    _renderDuelAiCards() {
      const grid = this.dom.duelAiGrid;
      if (!grid) return;
      const tiers = TT.Config.DUEL_TIERS || [];
      grid.textContent = '';
      const frag = document.createDocumentFragment();

      tiers.forEach((t) => {
        const active = t.id === this.settings.duelAiId;
        const rec = this.duelClears && this.duelClears[t.id];
        const accent = sanitizeCssColor(t.palette.rim || t.palette.primary, '#00f2ff');
        const glow = sanitizeCssColor(t.palette.glow, accent);
        const dotBg = t.palette.isBlackBoss ? '#0b0e14' : sanitizeCssColor(t.palette.primary, '#00f2ff');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'duel-ai-card' + (active ? ' active' : '') + (t.palette.isBlackBoss ? ' is-god' : '');
        btn.setAttribute('data-ai-id', String(t.id || 'doubao'));
        btn.style.setProperty('--ai-accent', accent);
        btn.style.setProperty('--ai-glow', glow);
        btn.addEventListener('click', () => {
          this.settings.duelAiId = t.id || 'doubao';
          this._renderDuelAiCards();
        });

        const top = document.createElement('div');
        top.className = 'duel-card-top';

        const nameWrap = document.createElement('span');
        nameWrap.className = 'duel-card-name-wrap';

        const dot = document.createElement('span');
        dot.className = 'duel-color-dot';
        dot.style.background = dotBg;
        dot.style.boxShadow = '0 0 8px ' + glow;

        const nameEl = document.createElement('span');
        nameEl.className = 'duel-card-name';
        nameEl.style.color = accent;
        nameEl.textContent = String(t.name || '');

        nameWrap.appendChild(dot);
        nameWrap.appendChild(nameEl);

        const colorTag = document.createElement('span');
        colorTag.className = 'duel-color-tag';
        colorTag.textContent = String(t.colorLabel || '');

        top.appendChild(nameWrap);
        top.appendChild(colorTag);

        const meta = document.createElement('div');
        meta.className = 'duel-card-meta';

        const titleSpan = document.createElement('span');
        titleSpan.textContent = String(t.title || '');

        const clearBadge = document.createElement('span');
        clearBadge.className = 'duel-clear-badge' + (rec ? ' cleared' : '');
        clearBadge.textContent = rec ? '✓ ' + String(rec.scoreText || '') : '未通关';

        meta.appendChild(titleSpan);
        meta.appendChild(clearBadge);

        btn.appendChild(top);
        btn.appendChild(meta);
        frag.appendChild(btn);
      });

      grid.appendChild(frag);

      const selected = this._getDuelTier(this.settings.duelAiId);
      if (this.dom.duelSelectedSummary && selected) {
        const accent = sanitizeCssColor(selected.palette.rim || selected.palette.primary, '#00f2ff');
        const summaryEl = this.dom.duelSelectedSummary;
        summaryEl.textContent = '';
        const strong = document.createElement('strong');
        strong.style.color = accent;
        strong.textContent =
          String(selected.name || '') +
          '（' +
          String(selected.colorLabel || '') +
          '色 · ' +
          String(selected.title || '') +
          '）';
        summaryEl.appendChild(strong);
        summaryEl.appendChild(document.createElement('br'));
        summaryEl.appendChild(document.createTextNode(String(selected.desc || '')));
      }
    }

    _updateNetBadge() {
      const badge = this.dom.netStatusBadge;
      if (this.settings.mode === 'duel') {
        badge.textContent = '1v1 · BO9';
      } else if (this.settings.mode === 'online' && this.netAdapter) {
        const tag = this.netAdapter.transport.toUpperCase();
        const ping = this.netAdapter.rttMs != null ? ' ' + this.netAdapter.rttMs + 'ms' : '';
        badge.textContent = tag + ping;
      } else if (this.settings.mode === 'coopBoss') {
        badge.textContent = 'CO-OP BOSS ' + (this.settings.coopPlayers === 2 ? '2P' : '1P');
      } else if (this.settings.mode === 'versus') {
        badge.textContent = 'LOCAL 2P';
      } else {
        badge.textContent = 'LOCAL';
      }
    }

    // ==================== 对局与回合控制 ====================
    _renderPreviewBackdrop() {
      const previewMaze = new TT.Maze(TT.Config.MAZE_SIZES.standard);
      this.renderer.resizeForMaze(previewMaze);
      this.world.maze = previewMaze;
      this.world.camera.active = false;
      this.world.tanks = [];
      this.world.projectiles = [];
      this.world.pickups = [];
      this.renderer.render(this.world, 0);
    }

    _syncControlHints() {
      const isDual = this._isDualLocalMode();
      if (this.dom.p1ControlHint) {
        setHintSegments(
          this.dom.p1ControlHint,
          isDual
            ? [{ tag: 'b', text: 'P1:' }, ' WASD 移动 · ', { tag: 'kbd', text: 'Space' }, ' 开火']
            : [
                { tag: 'b', text: 'P1:' },
                ' WASD / 方向键移动 · ',
                { tag: 'kbd', text: 'Space' },
                ' / ',
                { tag: 'kbd', text: 'J' },
                ' 开火'
              ]
        );
      }
      if (this.dom.p2ControlHint) {
        this.dom.p2ControlHint.classList.toggle('hidden', !isDual);
      }
      if (this.dom.globalControlHint) {
        setHintSegments(
          this.dom.globalControlHint,
          isDual
            ? [{ tag: 'kbd', text: 'R' }, ' 快速重开 · ', { tag: 'kbd', text: 'P' }, ' 暂停']
            : [
                { tag: 'kbd', text: 'R' },
                ' 快速重开 · ',
                { tag: 'kbd', text: 'P' },
                ' 暂停 · ',
                { tag: 'kbd', text: 'M' },
                ' 静音'
              ]
        );
      }
    }

    startMatch(mode) {
      this.settings.mode = mode;
      this.roundNumber = 1;
      this.matchElapsed = 0;
      this.matchKills = Object.create(null);
      this.matchScoreSubmitted = false;
      this.autoPausedByBackground = false;
      this.onlineInputSender = null;
      this.onlineRemoteInput = null;
      this._clearAllControls();
      if (this.dom.matchCoinBanner) {
        this.dom.matchCoinBanner.classList.add('hidden');
        this.dom.matchCoinBanner.textContent = '';
      }

      const palettes = TT.Config.PALETTES;
      const roster = [];

      if (mode === 'duel') {
        const tier = this._getDuelTier(this.settings.duelAiId);
        this.targetScore = (tier && tier.targetScore) || 5;
        this.mazeSizeKey = this.settings.duelMazeSize || 'standard';
        this.dom.p2ControlHint.classList.add('hidden');

        roster.push({
          id: 'p1',
          name: 'PLAYER 1',
          isAI: false,
          palette: palettes[0],
          score: 0,
          createInputSource: () => TT.Input.createKeyboardSource('solo')
        });

        roster.push({
          id: 'ai_duel',
          name: tier ? tier.name : 'Doubao',
          isAI: true,
          aiTier: tier ? tier.id : 'doubao',
          palette: tier ? tier.palette : palettes[1],
          score: 0,
          createInputSource: () => TT.AI.createSource(tier ? tier.id : 'doubao')
        });
      } else if (mode === 'solo') {
        this.targetScore = this.settings.soloTargetScore;
        this.mazeSizeKey = this.settings.soloMazeSize;
        this.dom.p2ControlHint.classList.add('hidden');

        roster.push({
          id: 'p1',
          name: 'PLAYER 1',
          isAI: false,
          palette: palettes[0],
          score: 0,
          createInputSource: () => TT.Input.createKeyboardSource('solo')
        });

        const aiNames = ['AI-VIPER', 'AI-PHANTOM', 'AI-SPECTRE'];
        for (let i = 0; i < this.settings.soloAiCount; i++) {
          const pal = palettes[i + 1] || palettes[3];
          roster.push({
            id: 'ai' + (i + 1),
            name: aiNames[i] || 'AI-' + (i + 1),
            isAI: true,
            palette: pal,
            score: 0,
            createInputSource: () => TT.AI.createSource(this.settings.soloDifficulty)
          });
        }
      } else if (mode === 'versus') {
        this.targetScore = this.settings.versusTargetScore;
        this.mazeSizeKey = 'standard';
        this.dom.p2ControlHint.classList.remove('hidden');

        roster.push({
          id: 'p1',
          name: 'PLAYER 1',
          isAI: false,
          palette: palettes[0],
          score: 0,
          createInputSource: () => TT.Input.createKeyboardSource('p1')
        });
        roster.push({
          id: 'p2',
          name: 'PLAYER 2',
          isAI: false,
          palette: palettes[1],
          score: 0,
          createInputSource: () => TT.Input.createKeyboardSource('p2')
        });

        for (let i = 0; i < this.settings.versusAiCount; i++) {
          const pal = palettes[i + 2] || palettes[3];
          roster.push({
            id: 'ai' + (i + 1),
            name: i === 0 ? 'AI-VIPER' : 'AI-PHANTOM',
            isAI: true,
            palette: pal,
            score: 0,
            createInputSource: () => TT.AI.createSource('tactical')
          });
        }
      } else if (mode === 'coopBoss') {
        this.targetScore = 1;
        this.mazeSizeKey = 'bossArena';
        const isTwoPlayers = this.settings.coopPlayers === 2;
        this.dom.p2ControlHint.classList.toggle('hidden', !isTwoPlayers);

        if (isTwoPlayers) {
          roster.push({
            id: 'p1',
            name: 'PLAYER 1',
            isAI: false,
            team: 'allies',
            palette: palettes[0],
            score: 0,
            createInputSource: () => TT.Input.createKeyboardSource('p1')
          });
          roster.push({
            id: 'p2',
            name: 'PLAYER 2',
            isAI: false,
            team: 'allies',
            palette: palettes[1],
            score: 0,
            createInputSource: () => TT.Input.createKeyboardSource('p2')
          });
        } else {
          roster.push({
            id: 'p1',
            name: 'PLAYER 1',
            isAI: false,
            team: 'allies',
            palette: palettes[0],
            score: 0,
            createInputSource: () => TT.Input.createKeyboardSource('solo')
          });
        }

        // 自动编入 2~3 辆友方 AI 坦克（1P 配 3 友军，2P 配 2 友军，统一 team: 'allies' 不误伤玩家）
        const allyPalettes =
          (TT.Config.COOP_BOSS && TT.Config.COOP_BOSS.ALLY_PALETTES) || palettes;
        const allyCount = isTwoPlayers ? 2 : 3;
        for (let aiIdx = 0; aiIdx < allyCount; aiIdx++) {
          const pal = allyPalettes[aiIdx % allyPalettes.length];
          const roleIndex = aiIdx;
          roster.push({
            id: 'ally' + (aiIdx + 1),
            name: 'ALLY-' + (aiIdx + 1),
            isAI: true,
            team: 'allies',
            palette: pal,
            score: 0,
            createInputSource: () =>
              TT.BossCoop ? TT.BossCoop.createAllyAI(roleIndex) : TT.AI.createSource('tactical')
          });
        }
      } else {
        // online 联机沙盒模式：玩家输入经由 NetworkAdapter 序列化发送，再由 RemoteInputSource 消费
        this.targetScore = 5;
        this.mazeSizeKey = 'standard';
        this.dom.p2ControlHint.classList.add('hidden');
        const customName = sanitizePlayerName(this.dom.netPlayerNameInput.value, 'COMMANDER-01', 12);
        this.dom.netPlayerNameInput.value = customName;

        this.onlineLocalTankId = 'p1';
        this.onlineInputSender = TT.Input.createKeyboardSource('solo');

        roster.push({
          id: 'p1',
          name: customName,
          isAI: false,
          isRemote: true,
          palette: palettes[0],
          score: 0,
          createInputSource: () => {
            const remote = TT.Input.createRemoteSource('p1');
            this.onlineRemoteInput = remote;
            return remote;
          }
        });

        roster.push({
          id: 'ai1',
          name: 'NET-BOT-1',
          isAI: true,
          palette: palettes[1],
          score: 0,
          createInputSource: () => TT.AI.createSource('tactical')
        });
        roster.push({
          id: 'ai2',
          name: 'NET-BOT-2',
          isAI: true,
          palette: palettes[2],
          score: 0,
          createInputSource: () => TT.AI.createSource('tactical')
        });
      }

      this.roster = roster;
      this._syncControlHints();
      this.dom.lobbyOverlay.classList.add('hidden');
      this.dom.matchOverOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this._updateNetBadge();

      this.startRound();
    }

    _stopLoop() {
      if (this.rafId != null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _ensureLoopRunning() {
      if (this.isPageHidden && this.settings.mode !== 'online') return;
      if (this.rafId == null) {
        this.lastFrameTime = performance.now();
        this.accumulator = 0;
        this.rafId = requestAnimationFrame(this._boundLoop);
      }
    }

    _restartLoop() {
      this._stopLoop();
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this.hudRefreshAccum = 0;
      if (this.isPageHidden && this.settings.mode !== 'online') return;
      this.rafId = requestAnimationFrame(this._boundLoop);
    }

    _clearAllControls() {
      if (TT.Input && typeof TT.Input.clearAll === 'function') {
        TT.Input.clearAll();
      }
      if (this.settings.mode === 'online') {
        const emptyCmd = TT.Input && typeof TT.Input.emptyCommand === 'function'
          ? TT.Input.emptyCommand()
          : { throttle: 0, turn: 0, fire: false };
        if (this.onlineRemoteInput && typeof this.onlineRemoteInput.reset === 'function') {
          this.onlineRemoteInput.reset();
        }
        if (this.netAdapter && this.netAdapter.state === 'connected' && this.state === 'playing') {
          this.netAdapter.sendInput(this.world.tick, this.onlineLocalTankId, emptyCmd);
        }
      }
    }

    _bindBackgroundGuards() {
      const handleLostFocus = () => {
        this._clearAllControls();
        if (this.settings.mode !== 'online' && this.state === 'playing') { 
          this.autoPausedByBackground = true;
          this.togglePause(true);
        }
      };

      global.addEventListener('blur', handleLostFocus);

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            this.isPageHidden = true;
            this._clearAllControls();
            if (this.settings.mode !== 'online') {
              if (this.state === 'playing') {
                this.autoPausedByBackground = true;
                this.togglePause(true);
              }
              this._stopLoop();
            }
          } else {
            this.isPageHidden = false;
            this.lastFrameTime = performance.now();
            this.accumulator = 0;
            this._ensureLoopRunning();
          }
        });
      }
    }

    startRound() {
      this._hideBanner();
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.matchOverOverlay.classList.add('hidden');
      this.dom.btnPause.textContent = '⏸ 暂停';
      this.betweenRoundsTimer = 0;
      this.accumulator = 0;
      this.hudRefreshAccum = 0;

      this.world.initRound(this.roster, this.mazeSizeKey, this.roundNumber, null, {
        mode: this.settings.mode,
        difficulty: this.settings.coopDifficulty
      });
      this.renderer.resizeForMaze(this.world.maze);

      this.state = 'playing';
      if (this.settings.mode === 'duel') {
        const tier = this._getDuelTier(this.settings.duelAiId);
        this.dom.roundBadge.textContent = '1v1 ' + (tier ? tier.name : 'AI') + ' · R' + this.roundNumber;
      } else if (this.settings.mode === 'coopBoss') {
        const diffCfg =
          TT.Config.COOP_BOSS &&
          TT.Config.COOP_BOSS.DIFFICULTIES &&
          TT.Config.COOP_BOSS.DIFFICULTIES[this.settings.coopDifficulty];
        this.dom.roundBadge.textContent = 'BOSS ARENA · ' + (diffCfg ? diffCfg.label : '常规要塞');
      } else {
        this.dom.roundBadge.textContent = 'ROUND ' + this.roundNumber;
      }
      this._renderScoreboard();
      this._updateBossHud();
      this._syncTouchUI();
      this._restartLoop();

      if (this.settings.mode === 'online' && this.netAdapter) {
        this.netAdapter.sendEvent('round_start', {
          round: this.roundNumber,
          seed: this.world.maze.seed
        });
      }
    }

    togglePause(forceState) {
      if (this.state !== 'playing' && this.state !== 'paused') return;
      const shouldPause = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
      this.state = shouldPause ? 'paused' : 'playing';
      if (shouldPause) {
        this._clearAllControls();
      } else {
        this.autoPausedByBackground = false;
        this.lastFrameTime = performance.now();
        this.accumulator = 0;
        this._ensureLoopRunning();
      }
      this.dom.pauseOverlay.classList.toggle('hidden', !shouldPause);
      this.dom.btnPause.textContent = shouldPause ? '▶ 继续' : '⏸ 暂停';
      this._syncTouchUI();
    }

    returnToLobby() {
      this.state = 'lobby';
      this.betweenRoundsTimer = 0;
      this.accumulator = 0;
      this.autoPausedByBackground = false;
      this._clearAllControls();
      this.world.clearTransientState();
      this.world.boss = null;
      this._hideBanner();
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.matchOverOverlay.classList.add('hidden');
      this.dom.lobbyOverlay.classList.remove('hidden');
      this.dom.btnPause.textContent = '⏸ 暂停';
      if (this.dom.bossHudBar) this.dom.bossHudBar.classList.add('hidden');
      if (this.dom.matchCoinBanner) {
        this.dom.matchCoinBanner.classList.add('hidden');
        this.dom.matchCoinBanner.textContent = '';
      }
      this._renderDuelAiCards();
      this._syncTouchUI();
      this._restartLoop();
    }

    _updateBossHud() {
      const bar = this.dom.bossHudBar;
      if (!bar) return;
      const show =
        this.settings.mode === 'coopBoss' &&
        (this.state === 'playing' || this.state === 'paused') &&
        this.world &&
        this.world.boss;

      if (!show) {
        bar.classList.add('hidden');
        return;
      }

      const boss = this.world.boss;
      bar.classList.remove('hidden');
      bar.classList.toggle('phase-2', boss.phase === 2);

      if (this.dom.bossHudName) {
        this.dom.bossHudName.textContent = boss.name || 'OMEGA DREADNOUGHT // 终极重装要塞';
      }
      if (this.dom.bossPhaseBadge) {
        this.dom.bossPhaseBadge.textContent = boss.phase === 2 ? 'PHASE 2 · 狂暴' : 'PHASE 1';
      }

      const maxHp = Math.max(1, boss.maxHp || 1);
      const hpPct = Math.max(0, Math.min(100, (boss.hp / maxHp) * 100));
      const delayPct = Math.max(hpPct, Math.min(100, ((boss.displayHp != null ? boss.displayHp : boss.hp) / maxHp) * 100));

      if (this.dom.bossHpFill) this.dom.bossHpFill.style.width = hpPct.toFixed(1) + '%';
      if (this.dom.bossHpDelayed) this.dom.bossHpDelayed.style.width = delayPct.toFixed(1) + '%';
      if (this.dom.bossHpText) {
        this.dom.bossHpText.textContent = Math.max(0, Math.ceil(boss.hp)) + ' / ' + maxHp;
      }

      if (this.dom.bossSkillTag) {
        if (boss.skillBanner && boss.skillBanner.text) {
          this.dom.bossSkillTag.textContent = boss.skillBanner.text;
          this.dom.bossSkillTag.classList.remove('hidden');
        } else {
          this.dom.bossSkillTag.classList.add('hidden');
        }
      }
    }

    _handleCoopEnded(result, summary) {
      if (this.state !== 'playing') return;
      this.state = 'matchOver';
      this._hideBanner();
      this._updateBossHud();
      this._syncTouchUI();

      const isWin = result === 'victory';
      const crownEl = this.dom.matchOverOverlay
        ? this.dom.matchOverOverlay.querySelector('.victory-crown')
        : null;
      if (crownEl) {
        crownEl.textContent = isWin ? '★ BOSS DEFEATED · 联军大捷 ★' : '✖ SQUAD WIPED · 突击受挫 ✖';
      }

      this.dom.winnerTitle.textContent = isWin ? '终极重装 Boss 已歼灭！' : '联军全员阵亡';
      this.dom.winnerTitle.style.color = isWin ? '#39ff7a' : '#ff3b5c';

      const diffMap = (TT.Config.COOP_BOSS && TT.Config.COOP_BOSS.DIFFICULTIES) || {};
      const diffLabel = (diffMap[summary && summary.difficulty] && diffMap[summary.difficulty].label) || '常规要塞';
      const sec = Math.max(1, Math.round((summary && summary.elapsed) || 0));
      const mm = Math.floor(sec / 60);
      const ss = String(sec % 60).padStart(2, '0');

      this.dom.winnerSub.textContent = isWin
        ? '难度【' + diffLabel + '】 · 耗时 ' + mm + ':' + ss + ' · 联军协同击溃 OMEGA 重装要塞！'
        : '难度【' + diffLabel + '】 · 耗时 ' + mm + ':' + ss + ' · Boss 剩余血量 ' +
          Math.max(0, Math.ceil((summary && summary.bossHp) || 0)) + ' / ' + ((summary && summary.bossMaxHp) || 0);

      const statsMap = (summary && summary.stats) || {};
      const entries = Object.keys(statsMap)
        .map(function (k) { return statsMap[k]; })
        .sort(function (a, b) { return (b.damage || 0) - (a.damage || 0); });

      this.dom.finalScoreList.textContent = '';
      const coopFrag = document.createDocumentFragment();
      entries.forEach(function (item, idx) {
        const roleTag = item.isAI ? ' [友军AI]' : ' [玩家]';
        const primaryColor = sanitizeCssColor(item.palette && item.palette.primary, '#00f2ff');

        const row = document.createElement('div');
        row.className = 'final-score-row' + (idx === 0 ? ' winner' : '');

        const rankEl = document.createElement('span');
        rankEl.className = 'final-rank';
        rankEl.textContent = '#' + (idx + 1);

        const dotEl = document.createElement('span');
        dotEl.className = 'final-dot';
        dotEl.style.background = primaryColor;
        dotEl.style.boxShadow = '0 0 8px ' + primaryColor;

        const nameEl = document.createElement('span');
        nameEl.className = 'final-name';
        nameEl.textContent = String(item.name || '') + roleTag;

        const ptsEl = document.createElement('span');
        ptsEl.className = 'final-pts';
        ptsEl.textContent = (item.damage || 0) + ' DMG · ' + (item.kills || 0) + ' 击杀';

        row.appendChild(rankEl);
        row.appendChild(dotEl);
        row.appendChild(nameEl);
        row.appendChild(ptsEl);
        coopFrag.appendChild(row);
      });
      this.dom.finalScoreList.appendChild(coopFrag);

      if (this.dom.btnNextDuelAi) this.dom.btnNextDuelAi.classList.add('hidden');
      this.dom.matchOverOverlay.classList.remove('hidden');

      // 合作打 Boss 模式结算上报与奶盖币横幅
      let humanDmg = 0;
      let humanKills = 0;
      entries.forEach(function (item) {
        if (!item.isAI) {
          humanDmg += Math.max(0, Math.round(item.damage || 0));
          humanKills += Math.max(0, Math.round(item.kills || 0));
        }
      });
      const diffKey = (summary && summary.difficulty) || this.settings.coopDifficulty || 'normal';
      const diffMult = diffKey === 'nightmare' ? 1.5 : diffKey === 'furious' ? 1.25 : 1.0;
      const rawCoopScore = isWin
        ? Math.round((1800 + Math.min(2000, humanDmg * 4) + humanKills * 80) * diffMult + Math.max(0, 240 - sec))
        : Math.round((Math.min(1400, humanDmg * 3) + humanKills * 60) * diffMult);
      const coopScore = Math.max(0, Math.min(5600, rawCoopScore));
      const hasValidEngagement = sec >= 3 || humanDmg > 0 || humanKills > 0;
      this._submitMatchScoreAndRenderBanner(
        hasValidEngagement ? coopScore : 0,
        {
          mode: 'coopBoss',
          difficulty: diffKey,
          coopWin: isWin,
          damage: humanDmg,
          kills: humanKills,
          clearTime: sec,
          modeLabel: (isWin ? '破要塞 · ' : '战要塞 · ') + diffLabel
        },
        '合作打 Boss'
      );
    }

    _handleTankDestroyed(victim, killerId, weaponId) {
      // 在残局中可快速提示自伤或击杀
      const isSuicide = killerId === victim.id;
      if (!isSuicide && killerId) {
        this.matchKills[killerId] = (this.matchKills[killerId] || 0) + 1;
      }
      if (isSuicide) {
        this.world.effects.spawnPickupEffect(victim.x, victim.y - 14, '#ff3b5c', 'SELF-KILL!');
      } else if (weaponId === 'laser') {
        this.world.effects.spawnPickupEffect(victim.x, victim.y - 14, '#ff2e63', 'LASERED!');
      }
      this._renderScoreboard();
    }

    _handleRoundResolved(winner) {
      if (this.state !== 'playing') return;

      if (this.settings.mode === 'coopBoss') {
        this._showBanner('联军阵亡', '正在重新部署至要塞联军阵地...');
        this.state = 'betweenRounds';
        this.betweenRoundsTimer = TT.Config.ROUND.bannerDuration;
        this.roundNumber += 1;
        this._syncTouchUI();
        return;
      }

      if (winner) {
        winner.score += 1;
        // 同步分数回 roster
        const entry = this.roster.find(function (r) {
          return r.id === winner.id;
        });
        if (entry) entry.score = winner.score;

        TT.Audio.playRoundWin();
        this._renderScoreboard();

        // 判断是否已达到整场获胜积分
        if (winner.score >= this.targetScore) {
          this._showMatchOver(winner);
          return;
        }

        this._showBanner(winner.name + ' 赢得回合', '当前积分 ' + winner.score + ' / ' + this.targetScore);
      } else {
        this._showBanner('回合平局', '所有坦克同归于尽，本回合不计分');
      }

      this.state = 'betweenRounds';
      this.betweenRoundsTimer = TT.Config.ROUND.bannerDuration;
      this.roundNumber += 1;
      this._syncTouchUI();
    }

    _showBanner(title, sub) {
      this.dom.roundBannerTitle.textContent = title;
      this.dom.roundBannerSub.textContent = sub || '';
      this.dom.roundBanner.classList.remove('hidden');
    }

    _hideBanner() {
      this.dom.roundBanner.classList.add('hidden');
    }

    _showMatchOver(winner) {
      this.state = 'matchOver';
      this._hideBanner();
      this._updateBossHud();
      this._syncTouchUI();

      const isDuel = this.settings.mode === 'duel';
      const duelTier = isDuel ? this._getDuelTier(this.settings.duelAiId) : null;
      const humanWin = !winner.isAI;
      const crownEl = this.dom.matchOverOverlay
        ? this.dom.matchOverOverlay.querySelector('.victory-crown')
        : null;
      if (crownEl) {
        crownEl.textContent = isDuel
          ? (humanWin ? '★ 1v1 AI 单挑胜利 ★' : '✖ 1v1 AI 单挑落败 ✖')
          : '★ VICTORY ★';
      }

      this.dom.winnerTitle.textContent = isDuel
        ? (humanWin ? '击败 ' + (duelTier ? duelTier.name : 'AI') + '！' : (duelTier ? duelTier.name : 'AI') + ' 赢下九局五胜')
        : winner.name + ' 夺得冠军';
      this.dom.winnerTitle.style.color = winner.palette.labelColor || winner.palette.rim || winner.palette.primary;
      this.dom.winnerSub.textContent = isDuel
        ? '九局五胜制 · 历经 ' + this.roundNumber + ' 回合分出胜负，战绩已计入单挑天梯榜'
        : '历经 ' + this.roundNumber + ' 个回合，率先斩获 ' + this.targetScore + ' 分！';

      const sorted = this.roster.slice().sort(function (a, b) {
        return b.score - a.score;
      });

      this.dom.finalScoreList.textContent = '';
      const scoreFrag = document.createDocumentFragment();
      sorted.forEach(function (item, idx) {
        const isTop = item.id === winner.id;
        const dotColor = item.palette && item.palette.isBlackBoss
          ? '#0b0e14'
          : sanitizeCssColor(item.palette && item.palette.primary, '#00f2ff');
        const dotGlow = sanitizeCssColor(item.palette && (item.palette.rim || item.palette.primary), '#00f2ff');

        const row = document.createElement('div');
        row.className = 'final-score-row' + (isTop ? ' winner' : '');

        const rankEl = document.createElement('span');
        rankEl.className = 'final-rank';
        rankEl.textContent = '#' + (idx + 1);

        const dotEl = document.createElement('span');
        dotEl.className = 'final-dot';
        dotEl.style.background = dotColor;
        dotEl.style.border = '1.5px solid ' + dotGlow;
        dotEl.style.boxShadow = '0 0 8px ' + dotGlow;

        const nameEl = document.createElement('span');
        nameEl.className = 'final-name';
        nameEl.textContent = String(item.name || '');

        const ptsEl = document.createElement('span');
        ptsEl.className = 'final-pts';
        ptsEl.textContent = String(item.score || 0) + ' 胜';

        row.appendChild(rankEl);
        row.appendChild(dotEl);
        row.appendChild(nameEl);
        row.appendChild(ptsEl);
        scoreFrag.appendChild(row);
      });
      this.dom.finalScoreList.appendChild(scoreFrag);

      if (this.dom.btnNextDuelAi) {
        const tiers = TT.Config.DUEL_TIERS || [];
        const curIdx = duelTier ? tiers.findIndex(function (t) { return t.id === duelTier.id; }) : -1;
        const hasNext = isDuel && humanWin && curIdx >= 0 && curIdx + 1 < tiers.length;
        this.dom.btnNextDuelAi.classList.toggle('hidden', !hasNext);
        if (hasNext) {
          this.dom.btnNextDuelAi.textContent = '挑战下一位：' + tiers[curIdx + 1].name;
        }
      }

      this.dom.matchOverOverlay.classList.remove('hidden');

      const elapsedSec = Math.max(1, Math.round(this.matchElapsed || (this.world && this.world.elapsed) || 0));
      const mode = this.settings.mode;
      const humanEntries = this.roster.filter(function (r) { return !r.isAI; });
      const killsMap = this.matchKills || {};
      let totalHumanKills = 0;
      let totalHumanWins = 0;
      let bestHumanWins = 0;
      humanEntries.forEach(function (entry) {
        const w = Math.max(0, Math.round(entry.score || 0));
        const k = Math.max(0, Math.round(killsMap[entry.id] || 0));
        totalHumanWins += w;
        totalHumanKills += k;
        if (w > bestHumanWins) bestHumanWins = w;
      });

      if (isDuel && duelTier) {
        const p1Entry = humanEntries[0] || null;
        const aiEntry = this.roster.find(function (r) { return r.isAI; });
        const p1Pts = p1Entry ? p1Entry.score : 0;
        const aiPts = aiEntry ? aiEntry.score : 0;

        if (humanWin) {
          this._saveDuelClear(duelTier.id, p1Pts, aiPts, elapsedSec);
        }

        const duelScore = humanWin
          ? Math.round(duelTier.tier * 1000 + (5 - aiPts) * 120 + Math.max(0, 300 - elapsedSec))
          : Math.round(p1Pts * 110 + (p1Pts >= 2 ? duelTier.tier * 60 : 0));
        this._submitMatchScoreAndRenderBanner(
          Math.max(0, Math.min(7200, duelScore)),
          {
            mode: 'duel',
            aiId: duelTier.id,
            aiName: duelTier.name,
            aiTier: duelTier.tier,
            duelWin: humanWin,
            scoreText: p1Pts + ':' + aiPts,
            wins: p1Pts,
            kills: totalHumanKills,
            clearTime: elapsedSec,
            modeLabel: (humanWin ? '胜 ' : '战 ') + duelTier.name
          },
          '1v1 AI 单挑'
        );
      } else if (mode === 'solo') {
        const aiCount = Math.max(1, this.settings.soloAiCount || 1);
        const diff = this.settings.soloDifficulty || 'tactical';
        const diffMult = diff === 'ace' ? 1.3 : diff === 'chill' ? 0.85 : 1.0;
        const rawScore = humanWin
          ? Math.round((1200 + bestHumanWins * 240 + totalHumanKills * 110 + aiCount * 160) * diffMult + Math.max(0, 180 - elapsedSec))
          : Math.round((bestHumanWins * 180 + totalHumanKills * 85) * diffMult);
        const hasEngagement = elapsedSec >= 3 || bestHumanWins > 0 || totalHumanKills > 0;
        this._submitMatchScoreAndRenderBanner(
          hasEngagement ? Math.max(0, Math.min(5400, rawScore)) : 0,
          {
            mode: 'solo',
            aiCount: aiCount,
            difficulty: diff,
            wins: bestHumanWins,
            kills: totalHumanKills,
            clearTime: elapsedSec,
            modeLabel: (humanWin ? '混战夺冠 · ' : 'AI 混战 · ') + aiCount + 'AI'
          },
          '单人 AI 混战'
        );
      } else if (mode === 'versus') {
        const aiCount = Math.max(0, this.settings.versusAiCount || 0);
        const rawScore = humanWin
          ? Math.round(900 + bestHumanWins * 220 + totalHumanWins * 70 + totalHumanKills * 95 + aiCount * 150)
          : Math.round(totalHumanWins * 140 + totalHumanKills * 75);
        const hasEngagement = elapsedSec >= 3 || totalHumanWins > 0 || totalHumanKills > 0;
        this._submitMatchScoreAndRenderBanner(
          hasEngagement ? Math.max(0, Math.min(4800, rawScore)) : 0,
          {
            mode: 'versus',
            aiCount: aiCount,
            wins: bestHumanWins,
            kills: totalHumanKills,
            clearTime: elapsedSec,
            modeLabel: '本地双人' + (aiCount > 0 ? ' +' + aiCount + 'AI' : '')
          },
          '本地双人同屏'
        );
      } else if (mode === 'online') {
        const rawScore = humanWin
          ? Math.round(1300 + bestHumanWins * 250 + totalHumanKills * 110 + Math.max(0, 180 - elapsedSec))
          : Math.round(bestHumanWins * 190 + totalHumanKills * 85);
        const hasEngagement = elapsedSec >= 3 || bestHumanWins > 0 || totalHumanKills > 0;
        this._submitMatchScoreAndRenderBanner(
          hasEngagement ? Math.max(0, Math.min(5200, rawScore)) : 0,
          {
            mode: 'online',
            wins: bestHumanWins,
            kills: totalHumanKills,
            clearTime: elapsedSec,
            modeLabel: humanWin ? '联机夺冠' : '联机对战'
          },
          '联机对战'
        );
      }
    }

    _submitMatchScoreAndRenderBanner(score, meta, modeTitle) {
      if (this.matchScoreSubmitted) return;
      this.matchScoreSubmitted = true;

      const safeScore = Math.max(0, Math.floor(Number(score) || 0));
      const store = global.PlayroomStore;
      const recordFn = store
        ? (typeof store.recordScore === 'function'
            ? store.recordScore
            : (typeof store.submitScore === 'function' ? store.submitScore : null))
        : null;

      let result = null;
      if (recordFn) {
        try {
          result = recordFn.call(store, 'tank-trouble', safeScore, meta || {});
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[TankTrouble] PlayroomStore score submit failed:', err);
          }
        }
      }
      this._renderCoinRewardBanner(result, safeScore, modeTitle);
    }

    _renderCoinRewardBanner(submitRes, submittedScore, modeTitle) {
      const banner = this.dom.matchCoinBanner;
      if (!banner) return;
      banner.textContent = '';
      banner.classList.remove('hidden', 'is-earned', 'is-capped', 'is-info');

      const coins = submitRes && submitRes.coins ? submitRes.coins : null;
      const mainSpan = document.createElement('span');
      mainSpan.className = 'match-coin-main';
      const subSpan = document.createElement('span');
      subSpan.className = 'match-coin-sub';

      if (!coins) {
        banner.classList.add('is-info');
        mainSpan.textContent = '📊 ' + String(modeTitle || '本局') + '结算积分：' + submittedScore;
        subSpan.textContent = '本地离线模式';
      } else if (coins.earned > 0) {
        const isCapped = coins.reason === 'capped_ok';
        banner.classList.add(isCapped ? 'is-capped' : 'is-earned');
        let text = '🪙 奶盖币 +' + coins.earned;
        if (coins.pbBonus > 0) text += '（含破纪录 +' + coins.pbBonus + '）';
        if (isCapped) text += ' · 已触达今日上限截断';
        mainSpan.textContent = text;
        subSpan.textContent = '积分 ' + submittedScore + ' · 余额 ' + coins.balance;
      } else {
        const reason = coins.reason || '';
        if (reason === 'cooldown') {
          banner.classList.add('is-capped');
          mainSpan.textContent = '⏱ 奶盖币冷却中（30秒防刷间隔）';
          subSpan.textContent = '积分 ' + submittedScore + ' · 余额 ' + coins.balance;
        } else if (reason === 'daily_cap') {
          banner.classList.add('is-capped');
          mainSpan.textContent = '🛡️ 今日全站奶盖币已达上限';
          subSpan.textContent = '积分 ' + submittedScore + ' · 余额 ' + coins.balance;
        } else if (reason === 'game_daily_cap') {
          banner.classList.add('is-capped');
          mainSpan.textContent = '🛡️ 本游戏今日奶盖币已达上限';
          subSpan.textContent = '积分 ' + submittedScore + ' · 余额 ' + coins.balance;
        } else if (reason === 'below_min_score') {
          banner.classList.add('is-info');
          mainSpan.textContent = '🎯 本局积分 ' + submittedScore + ' 未达发放门槛（需 ≥ 350）';
          subSpan.textContent = '余额 ' + coins.balance;
        } else {
          banner.classList.add('is-info');
          mainSpan.textContent = '📊 ' + String(modeTitle || '本局') + '结算积分：' + submittedScore;
          subSpan.textContent = '余额 ' + coins.balance;
        }
      }

      banner.appendChild(mainSpan);
      banner.appendChild(subSpan);
    }

    _renderScoreboard() {
      const allTanks = this.world.tanks;
      if (!allTanks || allTanks.length === 0) {
        this.dom.scoreboard.textContent = '';
        this.dom.aliveCountLabel.textContent = 'ALIVE 0/0';
        return;
      }

      const isCoop = this.settings.mode === 'coopBoss';
      const tanks = isCoop
        ? allTanks.filter(function (t) { return !t.isMinion; })
        : allTanks;

      let aliveCount = 0;
      const frag = document.createDocumentFragment();

      tanks.forEach((t) => {
        if (t.alive) aliveCount++;
        const wp = TT.Config.WEAPONS[t.weapon] || TT.Config.WEAPONS.normal;
        const wpText = t.weapon === 'normal' ? 'STD · ∞' : wp.shortName + ' · ' + t.ammo;
        const rightVal = isCoop
          ? '♥' + Math.max(0, t.hp != null ? t.hp : 0)
          : t.score;
        const uiColor = sanitizeCssColor(t.palette.labelColor || t.palette.rim || t.palette.primary, '#00f2ff');
        const swatchBg = t.palette.isBlackBoss ? '#0b0e14' : sanitizeCssColor(t.palette.primary, '#00f2ff');
        const swatchGlow = sanitizeCssColor(t.palette.glow, uiColor);

        const pill = document.createElement('div');
        pill.className = 'score-pill' + (t.alive ? '' : ' dead');
        pill.style.borderColor = t.alive ? uiColor + '66' : 'rgba(140,160,194,0.16)';

        const swatch = document.createElement('span');
        swatch.className = 'score-swatch';
        swatch.style.background = swatchBg;
        if (t.palette.isBlackBoss) {
          swatch.style.border = '1px solid #f1f5f9';
        }
        swatch.style.boxShadow = '0 0 8px ' + swatchGlow;

        const meta = document.createElement('div');
        meta.className = 'score-meta';

        const nameEl = document.createElement('span');
        nameEl.className = 'score-name';
        nameEl.textContent = String(t.name || '');

        const weaponEl = document.createElement('span');
        weaponEl.className = 'score-weapon';
        weaponEl.style.color = t.weapon === 'normal' ? '#8ca0c2' : sanitizeCssColor(wp.color, '#8ca0c2');
        weaponEl.textContent = wpText;

        meta.appendChild(nameEl);
        meta.appendChild(weaponEl);

        const valEl = document.createElement('span');
        valEl.className = 'score-val';
        valEl.style.color = uiColor;
        valEl.textContent = String(rightVal);

        pill.appendChild(swatch);
        pill.appendChild(meta);
        pill.appendChild(valEl);
        frag.appendChild(pill);
      });

      this.dom.scoreboard.textContent = '';
      this.dom.scoreboard.appendChild(frag);
      this.dom.aliveCountLabel.textContent = 'ALIVE ' + aliveCount + '/' + tanks.length;
    }

    // ==================== 固定步长主循环 ====================
    _stepSimulation(dt) {
      this.matchElapsed += dt;
      // 联机沙盒模式：先将本地键盘指令通过 NetworkAdapter 发送
      if (this.settings.mode === 'online' && this.netAdapter && this.onlineInputSender) {
        const localTank = this.world.tanks.find((t) => t.id === this.onlineLocalTankId);
        const cmd = this.onlineInputSender.sample(localTank, this.world, dt);
        if (this.netAdapter.state === 'connected') {
          this.netAdapter.sendInput(this.world.tick, this.onlineLocalTankId, cmd);
        } else if (this.onlineRemoteInput) {
          // 未连接外部服务器时自动回退本地直通，保证测试可玩
          this.onlineRemoteInput.pushRemoteInput(cmd, this.world.tick);
        }
      }

      this.world.step(dt);

      // 联机 Host 定期广播权威快照（20Hz）
      if (this.settings.mode === 'online' && this.netAdapter && this.netAdapter.role === 'host') {
        this.snapshotTickCounter++;
        if (this.snapshotTickCounter >= 3) {
          this.snapshotTickCounter = 0;
          this.netAdapter.broadcastState(this.world.exportSnapshot());
        }
      }
    }

    _loop(now) {
      this.rafId = null;
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const frameDt = Math.min(TT.Config.MAX_FRAME_DT, Math.max(0, rawDt));

      try {
        if (this.state === 'playing') {
          this.accumulator += frameDt;
          const fixedDt = TT.Config.FIXED_DT;
          let steps = 0;
          while (this.accumulator >= fixedDt && steps < 8) {
            steps++;
            this._stepSimulation(fixedDt);
            this.accumulator -= fixedDt;
            if (this.state !== 'playing') {
              this.accumulator = 0;
              break;
            }
          }
          if (steps >= 8) {
            this.accumulator = 0;
          }

          // 定期刷新顶部武器弹药状态与合作 Boss 血条
          this.hudRefreshAccum += frameDt;
          if (this.hudRefreshAccum >= 0.1) {
            this.hudRefreshAccum = 0;
            this._renderScoreboard();
            this._updateBossHud();
          }
        } else if (this.state === 'betweenRounds') {
          // 残局公告展示期间仍继续更新粒子爆炸余韵
          this.world.effects.update(frameDt);
          this.betweenRoundsTimer -= frameDt;
          if (this.betweenRoundsTimer <= 0) {
            this.startRound();
          }
        } else if (this.state === 'matchOver') {
          this.world.effects.update(frameDt);
        }

        this.renderer.render(this.world, now / 1000);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[TankTrouble] main loop error:', err);
        }
        this.accumulator = 0;
      }

      if (this.rafId == null && !(this.isPageHidden && this.settings.mode !== 'online')) {
        this.rafId = requestAnimationFrame(this._boundLoop);
      }
    }
  }

  global.addEventListener('DOMContentLoaded', function () {
    TT.app = new TankTroubleApp();
  });
})(window);
