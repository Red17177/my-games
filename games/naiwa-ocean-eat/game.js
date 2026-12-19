(function (global) {
  'use strict';

  const GAME_ID = 'naiwa-ocean-eat';

  // ==================== 世界与核心数值常量 ====================
  const WORLD_W = 3200;
  const WORLD_H = 1800;
  const SURFACE_Y = 90;
  const SEABED_Y = WORLD_H - 110;

  const MAX_LIVES = 3;
  const INVULN_DURATION = 2.2; // 受伤复活无敌 2.2 秒
  const FRENZY_COMBO_NEED = 5;
  const FRENZY_BASE_DURATION = 7.5;
  const FRENZY_MAX_DURATION = 8.5;
  const COMBO_WINDOW = 2.6;

  // 6 级海洋奶蛙配置（均采用正版暖黄 #FFD43B 梨形无脖身 + 奶白 #FFF6DC 圆肚 + 圆绿眼）
  const TIERS = [
    null,
    {
      tier: 1,
      name: '小鱼苗奶蛙',
      shortName: '小鱼苗',
      radius: 17,
      playerSpeed: 245,
      aiSpeed: 132,
      score: 45,
      xp: 12,
      xpToNext: 100
    },
    {
      tier: 2,
      name: '小丑鱼奶蛙',
      shortName: '小丑鱼',
      radius: 26,
      playerSpeed: 260,
      aiSpeed: 152,
      score: 95,
      xp: 24,
      xpToNext: 280
    },
    {
      tier: 3,
      name: '刺豚奶蛙',
      shortName: '刺豚',
      radius: 36,
      inflatedRadius: 50,
      playerSpeed: 270,
      aiSpeed: 126,
      score: 180,
      xp: 42,
      xpToNext: 620
    },
    {
      tier: 4,
      name: '章鱼奶蛙',
      shortName: '章鱼',
      radius: 48,
      playerSpeed: 282,
      aiSpeed: 156,
      score: 320,
      xp: 70,
      xpToNext: 1150
    },
    {
      tier: 5,
      name: '锤头鲨奶蛙',
      shortName: '锤头鲨',
      radius: 64,
      playerSpeed: 298,
      aiSpeed: 210,
      chaseSpeed: 276,
      score: 550,
      xp: 115,
      xpToNext: 1950
    },
    {
      tier: 6,
      name: '霸王虎鲸奶蛙',
      shortName: '霸王虎鲸',
      radius: 82,
      playerSpeed: 312,
      aiSpeed: 195,
      chaseSpeed: 256,
      score: 900,
      xp: 160,
      xpToNext: Infinity
    }
  ];

  // ==================== 数学与安全辅助函数 ====================
  function safeNum(val, fallback) {
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  }

  function clamp(val, min, max) {
    const v = safeNum(val, min);
    return v < min ? min : (v > max ? max : v);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function distSq(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ==================== Web Audio 纯合成音效引擎 ====================
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
        } catch (_) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playChomp(tier, combo) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = 260 + clamp(tier, 1, 6) * 32 + Math.min(combo, 12) * 24;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    playLevelUp() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.075;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }

    playFrenzy() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [440, 554.37, 659.25, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.05;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    playPearl() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [880, 1174.66, 1567.98].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.15, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }

    playInk() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.22);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playHurt() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.28);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    playGameOver() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [349.23, 311.13, 261.63, 196.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.13;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }
  }

  // ==================== 主游戏引擎 ====================
  class NaiwaOceanGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundEngine();

      this.dom = {
        hudLevelBadge: document.getElementById('hudLevelBadge'),
        hudScore: document.getElementById('hudScore'),
        hudLvBar: document.getElementById('hudLvBar'),
        hudHearts: document.getElementById('hudHearts'),
        hudStaminaFill: document.getElementById('hudStaminaFill'),
        hudFrenzyPill: document.getElementById('hudFrenzyPill'),
        hudFrenzyText: document.getElementById('hudFrenzyText'),
        hudComboPill: document.getElementById('hudComboPill'),
        hudComboText: document.getElementById('hudComboText'),
        eventToast: document.getElementById('eventToast'),
        eventToastText: document.getElementById('eventToastText'),
        touchControls: document.getElementById('touchControls'),
        joystickZone: document.getElementById('joystickZone'),
        joystickBase: document.getElementById('joystickBase'),
        joystickKnob: document.getElementById('joystickKnob'),
        btnTouchSprint: document.getElementById('btnTouchSprint'),
        startOverlay: document.getElementById('startOverlay'),
        startBestScore: document.getElementById('startBestScore'),
        overOverlay: document.getElementById('overOverlay'),
        overTierBadge: document.getElementById('overTierBadge'),
        overNewRecord: document.getElementById('overNewRecord'),
        overTitle: document.getElementById('overTitle'),
        overSubtitle: document.getElementById('overSubtitle'),
        overScore: document.getElementById('overScore'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        overLevel: document.getElementById('overLevel'),
        overEaten: document.getElementById('overEaten'),
        overMaxCombo: document.getElementById('overMaxCombo'),
        btnStart: document.getElementById('btnStart'),
        btnRestart: document.getElementById('btnRestart'),
        btnHudBoard: document.getElementById('btnHudBoard'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        btnOverBoard: document.getElementById('btnOverBoard'),
        btnMute: document.getElementById('btnMute')
      };

      this.viewW = global.innerWidth || 1280;
      this.viewH = global.innerHeight || 720;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.state = 'menu'; // 'menu' | 'playing' | 'gameover'
      this.time = 0;
      this.lastFrame = 0;
      this.rafId = 0;

      // 相机
      this.cam = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, shake: 0 };

      // 玩家对象
      this.player = this.createInitialPlayer();

      // 局内数据
      this.score = 0;
      this.eaten = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.frenzyTimer = 0;
      this.lives = MAX_LIVES;
      this.endlessAnnounced = false;
      this.endlessTime = 0;
      this.hitFlash = 0;
      this.toastTimer = 0;
      this.bestScore = this.loadBestScore();

      // 实体数组
      this.fishes = [];
      this.clams = [];
      this.inkClouds = [];
      this.particles = [];
      this.floatingTexts = [];
      this.bubbles = [];
      this.corals = [];
      this.kelps = [];
      this.sunRays = [];

      // 输入状态（所有输入均在 blur / visibilitychange 时彻底清空）
      this.keys = Object.create(null);
      this.mouse = {
        active: false,
        screenX: this.viewW * 0.5,
        screenY: this.viewH * 0.5,
        down: false
      };
      this.touch = {
        enabled: false,
        joyId: null,
        joyCenterX: 0,
        joyCenterY: 0,
        joyDx: 0,
        joyDy: 0,
        sprintId: null,
        sprintDown: false
      };

      this.initScenery();
      this.populateInitialSea();
      this.resize();
      this.bindEvents();
      this.updateBestDisplay();
      this.syncHud();

      this.lastFrame = performance.now();
      this.loop = this.loop.bind(this);
      this.rafId = requestAnimationFrame(this.loop);
    }

    createInitialPlayer() {
      const cfg = TIERS[1];
      return {
        x: WORLD_W * 0.5,
        y: WORLD_H * 0.52,
        vx: 0,
        vy: 0,
        dir: 1,
        tilt: 0,
        tier: 1,
        radius: cfg.radius,
        xp: 0,
        stamina: 100,
        staminaRegenDelay: 0,
        staminaExhausted: false,
        sprinting: false,
        invulnTimer: 1.5,
        chompTimer: 0,
        wigglePhase: 0,
        sprintBubbleTimer: 0
      };
    }

    loadBestScore() {
      let best = 0;
      try {
        if (global.PlayroomStore && typeof global.PlayroomStore.getPlayerBest === 'function') {
          const pb = global.PlayroomStore.getPlayerBest(GAME_ID);
          if (pb && typeof pb.score === 'number') best = Math.max(best, pb.score);
          else if (typeof pb === 'number') best = Math.max(best, pb);
        }
      } catch (_) {}
      try {
        const localBest = Number(global.localStorage.getItem('naiwa_ocean_eat_best') || 0);
        if (Number.isFinite(localBest)) best = Math.max(best, localBest);
      } catch (_) {}
      return best;
    }

    saveLocalBest(score) {
      try {
        if (score > this.bestScore) {
          this.bestScore = score;
          global.localStorage.setItem('naiwa_ocean_eat_best', String(score));
        }
      } catch (_) {}
    }

    updateBestDisplay() {
      this.dom.startBestScore.textContent = String(this.bestScore);
    }

    // ==================== 场景装饰初始化 ====================
    initScenery() {
      this.sunRays = [];
      for (let i = 0; i < 12; i++) {
        this.sunRays.push({
          x: 160 + i * 270 + randRange(-50, 50),
          width: randRange(90, 175),
          phase: randRange(0, Math.PI * 2),
          speed: randRange(0.4, 0.85),
          alpha: randRange(0.08, 0.16)
        });
      }

      this.corals = [];
      const coralColors = ['#FF758F', '#FF9F43', '#C084FC', '#F472B6', '#FB7185', '#38BDF8'];
      for (let i = 0; i < 38; i++) {
        this.corals.push({
          x: randRange(60, WORLD_W - 60),
          y: SEABED_Y + randRange(-8, 28),
          scale: randRange(0.75, 1.55),
          type: i % 3, // 0: 鹿角珊瑚, 1: 脑珊瑚, 2: 海葵
          color: coralColors[i % coralColors.length],
          phase: randRange(0, Math.PI * 2)
        });
      }

      this.kelps = [];
      for (let i = 0; i < 32; i++) {
        this.kelps.push({
          x: randRange(40, WORLD_W - 40),
          baseY: SEABED_Y + randRange(5, 36),
          height: randRange(120, 260),
          segments: 6,
          color: i % 2 === 0 ? '#18B87E' : '#129A6D',
          phase: randRange(0, Math.PI * 2)
        });
      }

      this.bubbles = [];
      for (let i = 0; i < 95; i++) {
        this.bubbles.push({
          x: randRange(0, WORLD_W),
          y: randRange(SURFACE_Y, SEABED_Y),
          r: randRange(2.2, 8.5),
          vy: randRange(22, 62),
          wobble: randRange(0, Math.PI * 2),
          wobbleAmp: randRange(8, 22),
          alpha: randRange(0.18, 0.5)
        });
      }
    }

    // ==================== 严防 NaN 的完整鱼类工厂 ====================
    createFish(tierInput, xInput, yInput, dirInput) {
      const tier = clamp(Math.round(safeNum(tierInput, 1)), 1, 6);
      const cfg = TIERS[tier];
      const dir = dirInput === -1 ? -1 : (dirInput === 1 ? 1 : (Math.random() < 0.5 ? -1 : 1));
      const x = clamp(safeNum(xInput, randRange(120, WORLD_W - 120)), 80, WORLD_W - 80);
      const y = clamp(safeNum(yInput, randRange(SURFACE_Y + 60, SEABED_Y - 70)), SURFACE_Y + 45, SEABED_Y - 55);
      const baseSpeed = safeNum(cfg.aiSpeed, 140) * randRange(0.88, 1.14);
      const vx = dir * baseSpeed;
      const vy = randRange(-26, 26);

      return {
        id: Math.random().toString(36).slice(2),
        tier: tier,
        x: x,
        y: y,
        vx: safeNum(vx, dir * 130),
        vy: safeNum(vy, 0),
        dir: dir,
        tilt: 0,
        radius: safeNum(cfg.radius, 20),
        baseRadius: safeNum(cfg.radius, 20),
        baseSpeed: baseSpeed,
        speed: baseSpeed,
        phase: randRange(0, Math.PI * 2),
        wigglePhase: randRange(0, Math.PI * 2),
        aiTimer: randRange(1.2, 3.2),
        targetAngle: dir > 0 ? randRange(-0.25, 0.25) : Math.PI + randRange(-0.25, 0.25),
        // Lv.3 刺豚周期鼓胀状态
        pufferState: 'normal', // 'normal' | 'warning' | 'inflated'
        pufferTimer: randRange(2.4, 5.2),
        // Lv.4 章鱼喷墨冷却
        inkCooldown: randRange(0, 2.0),
        fleeTimer: 0,
        // Lv.5/6 追猎状态
        chasing: false,
        chaseTimer: 0,
        chompTimer: 0,
        alive: true
      };
    }

    createClam(xInput) {
      const x = clamp(safeNum(xInput, randRange(260, WORLD_W - 260)), 220, WORLD_W - 220);
      return {
        x: x,
        y: SEABED_Y - 8,
        radius: 44,
        state: 'closed', // 'closed' | 'open' | 'closing' | 'snap'
        timer: randRange(1.8, 4.2),
        hasPearl: true,
        openRatio: 0,
        phase: randRange(0, Math.PI * 2)
      };
    }

    populateInitialSea() {
      this.fishes = [];
      const counts = this.getDesiredPopulation(1);
      for (let t = 1; t <= 6; t++) {
        for (let i = 0; i < counts[t]; i++) {
          const pos = this.sampleSpawnPosition(t, true);
          this.fishes.push(this.createFish(t, pos.x, pos.y, pos.dir));
        }
      }

      this.clams = [
        this.createClam(WORLD_W * 0.24),
        this.createClam(WORLD_W * 0.52),
        this.createClam(WORLD_W * 0.80)
      ];
      this.clams[1].state = 'open';
      this.clams[1].timer = 4.6;
      this.clams[1].openRatio = 1;
    }

    // 根据玩家等级与无尽时长动态配比，杜绝空海与过度拥挤
    getDesiredPopulation(playerTier) {
      const endlessBonus = playerTier >= 6 ? Math.min(4, Math.floor(this.endlessTime / 25)) : 0;
      if (playerTier === 1) return [0, 24, 10, 5, 3, 2, 1];
      if (playerTier === 2) return [0, 20, 14, 7, 4, 3, 1];
      if (playerTier === 3) return [0, 15, 13, 9, 6, 4, 2];
      if (playerTier === 4) return [0, 12, 11, 9, 9, 5, 2];
      if (playerTier === 5) return [0, 10, 10, 8, 9, 7, 3];
      // Lv.6 霸王虎鲸无尽冲分模式
      return [0, 9, 9, 8 + Math.min(3, endlessBonus), 8, 7 + Math.min(2, endlessBonus), 4 + Math.min(2, endlessBonus)];
    }

    sampleSpawnPosition(tier, initialSpread) {
      const px = safeNum(this.player.x, WORLD_W * 0.5);
      const py = safeNum(this.player.y, WORLD_H * 0.5);
      const isPredator = tier > this.player.tier;
      const minDist = isPredator ? 520 : (initialSpread ? 220 : 320);

      for (let attempt = 0; attempt < 20; attempt++) {
        let x, y, dir;
        if (initialSpread) {
          x = randRange(120, WORLD_W - 120);
          y = randRange(SURFACE_Y + 70, SEABED_Y - 80);
          dir = Math.random() < 0.5 ? 1 : -1;
        } else {
          // 优先在视野外围补鱼，避免凭空刷在屏幕正中
          const side = Math.random() < 0.5 ? -1 : 1;
          const offset = (this.viewW * 0.55) + randRange(80, 420);
          x = clamp(px + side * offset, 100, WORLD_W - 100);
          if (Math.abs(x - px) < this.viewW * 0.48) {
            x = side < 0 ? clamp(px + offset, 100, WORLD_W - 100) : clamp(px - offset, 100, WORLD_W - 100);
          }
          y = randRange(SURFACE_Y + 65, SEABED_Y - 75);
          dir = x < px ? 1 : -1;
        }
        if (distSq(x, y, px, py) >= minDist * minDist) {
          return { x, y, dir };
        }
      }
      const fallbackX = px < WORLD_W * 0.5 ? WORLD_W - 160 : 160;
      return {
        x: fallbackX,
        y: randRange(SURFACE_Y + 90, SEABED_Y - 90),
        dir: fallbackX < px ? 1 : -1
      };
    }

    replenishSea() {
      const desired = this.getDesiredPopulation(this.player.tier);
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < this.fishes.length; i++) {
        const f = this.fishes[i];
        if (f && f.alive && f.tier >= 1 && f.tier <= 6) {
          counts[f.tier]++;
        }
      }
      for (let t = 1; t <= 6; t++) {
        let deficit = desired[t] - counts[t];
        // 每帧最多补 2 条同级鱼，平滑入场
        deficit = Math.min(deficit, 2);
        for (let k = 0; k < deficit; k++) {
          const pos = this.sampleSpawnPosition(t, false);
          this.fishes.push(this.createFish(t, pos.x, pos.y, pos.dir));
        }
      }
    }

    // ==================== 复活安全点采样（严防落地贴脸秒杀） ====================
    findSafeRespawnPoint() {
      let bestX = WORLD_W * 0.5;
      let bestY = WORLD_H * 0.48;
      let bestMinDistSq = -1;

      for (let i = 0; i < 28; i++) {
        const cx = randRange(220, WORLD_W - 220);
        const cy = randRange(SURFACE_Y + 110, SEABED_Y - 170);
        let minDangerSq = Infinity;

        for (let j = 0; j < this.fishes.length; j++) {
          const f = this.fishes[j];
          if (!f || !f.alive) continue;
          const isDanger = f.tier > this.player.tier || (f.tier === 3 && f.pufferState !== 'normal');
          if (!isDanger) continue;
          const d2 = distSq(cx, cy, f.x, f.y);
          if (d2 < minDangerSq) minDangerSq = d2;
        }

        for (let k = 0; k < this.clams.length; k++) {
          const c = this.clams[k];
          const d2 = distSq(cx, cy, c.x, c.y);
          if (d2 < minDangerSq) minDangerSq = d2;
        }

        if (minDangerSq > bestMinDistSq) {
          bestMinDistSq = minDangerSq;
          bestX = cx;
          bestY = cy;
        }
      }

      return { x: bestX, y: bestY };
    }

    // ==================== 开局与结算流程 ====================
    startGame() {
      this.sfx.ensure();
      this.resetAllInputs();
      this.state = 'playing';
      this.score = 0;
      this.eaten = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.frenzyTimer = 0;
      this.lives = MAX_LIVES;
      this.endlessAnnounced = false;
      this.endlessTime = 0;
      this.hitFlash = 0;
      this.toastTimer = 0;

      this.player = this.createInitialPlayer();
      this.cam.x = this.player.x;
      this.cam.y = this.player.y;
      this.cam.shake = 0;

      this.inkClouds = [];
      this.particles = [];
      this.floatingTexts = [];
      this.populateInitialSea();

      this.dom.startOverlay.classList.add('hidden');
      this.dom.overOverlay.classList.add('hidden');
      this.dom.eventToast.classList.add('hidden');
      this.syncHud();
      this.showToast('🌊 潜入深海！先吃小鱼苗奶蛙进化吧');
    }

    triggerGameOver() {
      this.state = 'gameover';
      this.resetAllInputs();
      this.sfx.playGameOver();

      const finalScore = Math.floor(this.score);
      const isNewRecord = finalScore > this.bestScore && finalScore > 0;
      this.saveLocalBest(finalScore);
      this.updateBestDisplay();

      const tierCfg = TIERS[this.player.tier];
      this.dom.overTierBadge.textContent = '🐳 Lv.' + this.player.tier + ' ' + tierCfg.name;
      this.dom.overNewRecord.classList.toggle('hidden', !isNewRecord);
      this.dom.overTitle.textContent = this.player.tier >= 6 ? '深海霸主凯旋！' : '深海冒险结束';
      this.dom.overSubtitle.textContent = this.player.tier >= 6
        ? '你已化身 Lv.6 霸王虎鲸奶蛙称霸珊瑚礁！'
        : (this.player.tier >= 4
          ? '距离霸王虎鲸只有一步之遥，多用冲刺躲鲨抢金珍珠！'
          : '连吃 5 条触发 Frenzy ×2，注意避开鼓胀刺豚与大鲨鱼哦～');

      this.dom.overScore.textContent = String(finalScore);
      this.dom.overLevel.textContent = 'Lv.' + this.player.tier;
      this.dom.overEaten.textContent = this.eaten + ' 条';
      this.dom.overMaxCombo.textContent = this.maxCombo + ' 连';

      // 调用全站 PlayroomStore.recordScore 并展示奶盖币横幅
      this.dom.naigaiBanner.classList.add('hidden');
      if (global.PlayroomStore) {
        try {
          const meta = {
            level: this.player.tier,
            eaten: this.eaten,
            maxCombo: this.maxCombo
          };
          let res = null;
          if (typeof global.PlayroomStore.recordScore === 'function') {
            res = global.PlayroomStore.recordScore(GAME_ID, finalScore, meta);
          } else if (typeof global.PlayroomStore.submitScore === 'function') {
            res = global.PlayroomStore.submitScore(GAME_ID, finalScore, meta);
          }
          const earned = (res && res.coins && typeof res.coins.earned === 'number')
            ? res.coins.earned
            : (res && typeof res.coinsEarned === 'number' ? res.coinsEarned : 0);
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.dom.overOverlay.classList.remove('hidden');
    }

    openLeaderboard() {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        try {
          global.PlayroomStore.openModal(GAME_ID);
          return;
        } catch (_) {}
      }
      this.showToast('🏆 历史最高分：' + this.bestScore);
    }

    showToast(text) {
      this.dom.eventToastText.textContent = text;
      this.dom.eventToast.classList.remove('hidden');
      this.toastTimer = 2.4;
    }

    addFloatingText(x, y, text, color, scale) {
      this.floatingTexts.push({
        x: safeNum(x, this.player.x),
        y: safeNum(y, this.player.y),
        text: text,
        color: color || '#FFE680',
        scale: scale || 1,
        life: 1.05,
        maxLife: 1.05,
        vy: -52
      });
    }

    spawnParticles(x, y, color, count, speedScale) {
      const spd = speedScale || 1;
      for (let i = 0; i < count; i++) {
        const ang = randRange(0, Math.PI * 2);
        const mag = randRange(45, 175) * spd;
        this.particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag,
          r: randRange(2.5, 6.5),
          color: color,
          life: randRange(0.35, 0.72),
          maxLife: 0.72
        });
      }
    }

    // ==================== 彻底重置所有输入（防切屏卡键） ====================
    resetAllInputs() {
      for (const k in this.keys) {
        if (Object.prototype.hasOwnProperty.call(this.keys, k)) {
          this.keys[k] = false;
        }
      }
      this.mouse.down = false;
      this.mouse.active = false;
      this.touch.joyId = null;
      this.touch.joyDx = 0;
      this.touch.joyDy = 0;
      this.touch.sprintId = null;
      this.touch.sprintDown = false;
      if (this.dom.joystickKnob) {
        this.dom.joystickKnob.style.transform = 'translate(0px, 0px)';
      }
      if (this.dom.btnTouchSprint) {
        this.dom.btnTouchSprint.classList.remove('active');
      }
    }

    enableTouchUi() {
      if (!this.touch.enabled) {
        this.touch.enabled = true;
        this.dom.touchControls.classList.remove('hidden');
        this.dom.touchControls.setAttribute('aria-hidden', 'false');
      }
    }

    // ==================== 窗口与输入事件绑定 ====================
    resize() {
      this.viewW = Math.max(320, global.innerWidth || 1280);
      this.viewH = Math.max(320, global.innerHeight || 720);
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.canvas.style.width = this.viewW + 'px';
      this.canvas.style.height = this.viewH + 'px';

      if ('ontouchstart' in global || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0)) {
        if (this.viewW <= 1024) {
          this.enableTouchUi();
        }
      }
    }

    bindEvents() {
      global.addEventListener('resize', () => this.resize());

      // 切屏 / 失焦立即清空键盘、鼠标与触屏摇杆状态，杜绝卡键
      global.addEventListener('blur', () => this.resetAllInputs());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.resetAllInputs();
        } else {
          this.lastFrame = performance.now();
        }
      });

      this.dom.btnStart.addEventListener('click', () => this.startGame());
      this.dom.btnRestart.addEventListener('click', () => this.startGame());
      this.dom.btnHudBoard.addEventListener('click', () => this.openLeaderboard());
      this.dom.btnStartBoard.addEventListener('click', () => this.openLeaderboard());
      this.dom.btnOverBoard.addEventListener('click', () => this.openLeaderboard());

      const toggleMute = () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
        this.dom.btnMute.setAttribute('aria-pressed', String(this.sfx.muted));
      };
      this.dom.btnMute.addEventListener('click', toggleMute);

      // 键盘控制（WASD / 方向键 + 空格/Shift 冲刺 + M 静音）
      global.addEventListener('keydown', (e) => {
        const code = e.code;
        if (code === 'KeyM' && !e.repeat) {
          toggleMute();
          return;
        }
        if (
          code === 'ArrowUp' || code === 'ArrowDown' ||
          code === 'ArrowLeft' || code === 'ArrowRight' ||
          code === 'Space'
        ) {
          if (this.state === 'playing') e.preventDefault();
        }
        this.keys[code] = true;
      });

      global.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      // 鼠标跟随与按住左键冲刺
      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.screenX = e.clientX - rect.left;
        this.mouse.screenY = e.clientY - rect.top;
        this.mouse.active = true;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.screenX = e.clientX - rect.left;
        this.mouse.screenY = e.clientY - rect.top;
        this.mouse.active = true;
        this.mouse.down = true;
        this.sfx.ensure();
      });

      global.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouse.down = false;
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.mouse.down = false;
      });

      // 手机虚拟摇杆（多点触控独立跟踪 identifier）
      const maxJoyRadius = 42;
      const updateJoyFromPoint = (clientX, clientY) => {
        const dx = clientX - this.touch.joyCenterX;
        const dy = clientY - this.touch.joyCenterY;
        const len = Math.hypot(dx, dy);
        if (len > 0.001) {
          const clamped = Math.min(len, maxJoyRadius);
          const nx = (dx / len) * (clamped / maxJoyRadius);
          const ny = (dy / len) * (clamped / maxJoyRadius);
          this.touch.joyDx = nx;
          this.touch.joyDy = ny;
          this.dom.joystickKnob.style.transform =
            'translate(' + (nx * maxJoyRadius).toFixed(1) + 'px, ' + (ny * maxJoyRadius).toFixed(1) + 'px)';
        } else {
          this.touch.joyDx = 0;
          this.touch.joyDy = 0;
          this.dom.joystickKnob.style.transform = 'translate(0px, 0px)';
        }
      };

      this.dom.joystickZone.addEventListener('touchstart', (e) => {
        this.enableTouchUi();
        this.sfx.ensure();
        if (this.touch.joyId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        const rect = this.dom.joystickBase.getBoundingClientRect();
        this.touch.joyId = t.identifier;
        this.touch.joyCenterX = rect.left + rect.width * 0.5;
        this.touch.joyCenterY = rect.top + rect.height * 0.5;
        this.mouse.active = false;
        updateJoyFromPoint(t.clientX, t.clientY);
      }, { passive: false });

      this.dom.joystickZone.addEventListener('touchmove', (e) => {
        if (this.touch.joyId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.touch.joyId) {
            e.preventDefault();
            updateJoyFromPoint(t.clientX, t.clientY);
            break;
          }
        }
      }, { passive: false });

      const endJoyTouch = (e) => {
        if (this.touch.joyId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.touch.joyId) {
            this.touch.joyId = null;
            this.touch.joyDx = 0;
            this.touch.joyDy = 0;
            this.dom.joystickKnob.style.transform = 'translate(0px, 0px)';
            break;
          }
        }
      };
      this.dom.joystickZone.addEventListener('touchend', endJoyTouch, { passive: true });
      this.dom.joystickZone.addEventListener('touchcancel', endJoyTouch, { passive: true });

      // 触屏按住冲刺键
      this.dom.btnTouchSprint.addEventListener('touchstart', (e) => {
        this.enableTouchUi();
        this.sfx.ensure();
        const t = e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        this.touch.sprintId = t.identifier;
        this.touch.sprintDown = true;
        this.dom.btnTouchSprint.classList.add('active');
      }, { passive: false });

      const endSprintTouch = (e) => {
        if (this.touch.sprintId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.touch.sprintId) {
            this.touch.sprintId = null;
            this.touch.sprintDown = false;
            this.dom.btnTouchSprint.classList.remove('active');
            break;
          }
        }
      };
      this.dom.btnTouchSprint.addEventListener('touchend', endSprintTouch, { passive: true });
      this.dom.btnTouchSprint.addEventListener('touchcancel', endSprintTouch, { passive: true });

      // 画布直接触摸自动唤起手机触控面板
      this.canvas.addEventListener('touchstart', () => {
        this.enableTouchUi();
      }, { passive: true });
    }

    // ==================== 核心游戏逻辑更新 ====================
    update(dt) {
      this.time += dt;

      // 气泡与背景始终流动（菜单画面也生动）
      this.updateBubbles(dt);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          this.dom.eventToast.classList.add('hidden');
        }
      }

      if (this.state !== 'playing') {
        this.updateFishAI(dt, true);
        this.updateClams(dt);
        this.cam.x = WORLD_W * 0.5 + Math.cos(this.time * 0.14) * 260;
        this.cam.y = WORLD_H * 0.52 + Math.sin(this.time * 0.11) * 90;
        return;
      }

      if (this.player.tier >= 6) {
        this.endlessTime += dt;
      }

      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
      if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 28);

      // 连吃计时与 Frenzy ×2
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
        }
      }
      if (this.frenzyTimer > 0) {
        this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
      }

      this.updatePlayer(dt);
      this.updateFishAI(dt, false);
      this.updateClams(dt);
      this.updateInkClouds(dt);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.handleCollisions();
      this.replenishSea();

      // 相机平滑跟随 + 轻微前瞻
      const lookX = this.player.x + this.player.vx * 0.22;
      const lookY = this.player.y + this.player.vy * 0.18;
      const halfW = this.viewW * 0.5;
      const halfH = this.viewH * 0.5;
      const targetCamX = WORLD_W <= this.viewW ? WORLD_W * 0.5 : clamp(lookX, halfW, WORLD_W - halfW);
      const targetCamY = WORLD_H <= this.viewH ? WORLD_H * 0.5 : clamp(lookY, halfH, WORLD_H - halfH);
      const followRate = 1 - Math.exp(-7.5 * dt);
      this.cam.x = lerp(this.cam.x, targetCamX, followRate);
      this.cam.y = lerp(this.cam.y, targetCamY, followRate);

      this.syncHud();
    }

    updatePlayer(dt) {
      const p = this.player;
      const cfg = TIERS[p.tier];

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.chompTimer > 0) p.chompTimer = Math.max(0, p.chompTimer - dt);

      // 读取方向向量：键盘 > 虚拟摇杆 > 鼠标跟随
      let ix = 0;
      let iy = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) iy -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) iy += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;

      const usingKeyboard = ix !== 0 || iy !== 0;
      const usingJoy = !usingKeyboard && (Math.hypot(this.touch.joyDx, this.touch.joyDy) > 0.08);

      if (usingKeyboard) {
        const len = Math.hypot(ix, iy) || 1;
        ix /= len;
        iy /= len;
      } else if (usingJoy) {
        ix = this.touch.joyDx;
        iy = this.touch.joyDy;
      } else if (this.mouse.active) {
        const worldMouseX = this.cam.x - this.viewW * 0.5 + this.mouse.screenX;
        const worldMouseY = this.cam.y - this.viewH * 0.5 + this.mouse.screenY;
        const dx = worldMouseX - p.x;
        const dy = worldMouseY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          const factor = clamp((dist - 14) / 70, 0.2, 1);
          ix = (dx / dist) * factor;
          iy = (dy / dist) * factor;
        }
      }

      // 冲刺与耐力系统
      const wantSprint = Boolean(
        this.keys.Space || this.keys.ShiftLeft || this.keys.ShiftRight ||
        this.mouse.down || this.touch.sprintDown
      );
      const isMoving = Math.hypot(ix, iy) > 0.06;

      if (p.staminaExhausted && p.stamina >= 20) {
        p.staminaExhausted = false;
      }

      if (wantSprint && isMoving && !p.staminaExhausted && p.stamina > 0.5) {
        p.sprinting = true;
        p.stamina = Math.max(0, p.stamina - 36 * dt);
        p.staminaRegenDelay = 0.35;
        if (p.stamina <= 0.5) {
          p.stamina = 0;
          p.staminaExhausted = true;
          p.sprinting = false;
        }
      } else {
        p.sprinting = false;
        if (p.staminaRegenDelay > 0) {
          p.staminaRegenDelay -= dt;
        } else {
          const regenRate = this.frenzyTimer > 0 ? 32 : 22;
          p.stamina = Math.min(100, p.stamina + regenRate * dt);
        }
      }

      const frenzyMul = this.frenzyTimer > 0 ? 1.16 : 1.0;
      const sprintMul = p.sprinting ? 1.62 : 1.0;
      const maxSpeed = cfg.playerSpeed * frenzyMul * sprintMul;

      const targetVx = ix * maxSpeed;
      const targetVy = iy * maxSpeed;
      const accel = 1 - Math.exp(-(p.sprinting ? 11.5 : 8.5) * dt);

      p.vx = safeNum(lerp(p.vx, targetVx, accel), 0);
      p.vy = safeNum(lerp(p.vy, targetVy, accel), 0);

      p.x = clamp(p.x + p.vx * dt, p.radius + 16, WORLD_W - p.radius - 16);
      p.y = clamp(p.y + p.vy * dt, SURFACE_Y + p.radius + 8, SEABED_Y - p.radius + 10);

      if (Math.abs(p.vx) > 12) {
        p.dir = p.vx >= 0 ? 1 : -1;
      }
      const speedMag = Math.hypot(p.vx, p.vy);
      p.tilt = lerp(p.tilt, clamp((p.vy / Math.max(120, maxSpeed)) * 0.32 * p.dir, -0.35, 0.35), 1 - Math.exp(-10 * dt));
      p.wigglePhase += dt * (5.5 + (speedMag / 75));

      // 冲刺尾流气泡
      if (p.sprinting) {
        p.sprintBubbleTimer -= dt;
        if (p.sprintBubbleTimer <= 0) {
          p.sprintBubbleTimer = 0.045;
          this.particles.push({
            x: p.x - p.dir * p.radius * 0.9,
            y: p.y + randRange(-p.radius * 0.35, p.radius * 0.35),
            vx: -p.dir * randRange(30, 80),
            vy: randRange(-30, -10),
            r: randRange(3, 6),
            color: '#BAE6FD',
            life: 0.45,
            maxLife: 0.45
          });
        }
      }
    }

    updateFishAI(dt, menuMode) {
      const p = this.player;
      for (let i = this.fishes.length - 1; i >= 0; i--) {
        const f = this.fishes[i];
        if (!f || !f.alive) {
          this.fishes.splice(i, 1);
          continue;
        }

        // Lv.3 刺豚奶蛙：周期鼓胀逻辑（normal -> warning -> inflated -> normal）
        if (f.tier === 3) {
          f.pufferTimer -= dt;
          if (f.pufferState === 'normal' && f.pufferTimer <= 0) {
            f.pufferState = 'warning';
            f.pufferTimer = 0.9;
          } else if (f.pufferState === 'warning' && f.pufferTimer <= 0) {
            f.pufferState = 'inflated';
            f.pufferTimer = 3.2;
          } else if (f.pufferState === 'inflated' && f.pufferTimer <= 0) {
            f.pufferState = 'normal';
            f.pufferTimer = randRange(3.4, 5.4);
          }
          const targetR = f.pufferState === 'inflated' ? TIERS[3].inflatedRadius : TIERS[3].radius;
          f.radius = lerp(f.radius, targetR, 1 - Math.exp(-12 * dt));
        }

        if (f.inkCooldown > 0) f.inkCooldown = Math.max(0, f.inkCooldown - dt);
        if (f.fleeTimer > 0) f.fleeTimer = Math.max(0, f.fleeTimer - dt);
        if (f.chompTimer > 0) f.chompTimer = Math.max(0, f.chompTimer - dt);

        f.chasing = false;
        let desiredVx = Math.cos(f.targetAngle) * f.baseSpeed;
        let desiredVy = Math.sin(f.targetAngle) * f.baseSpeed * 0.48;

        if (!menuMode) {
          const dx = p.x - f.x;
          const dy = p.y - f.y;
          const dist = Math.hypot(dx, dy) || 1;

          // Lv.4 章鱼奶蛙：受惊喷墨 + 喷射逃离
          if (f.tier === 4 && p.tier >= 4 && dist < 240 && f.inkCooldown <= 0) {
            f.inkCooldown = 6.2;
            f.fleeTimer = 1.6;
            f.targetAngle = Math.atan2(-dy, -dx);
            this.spawnInkCloud(f.x - (dx / dist) * 18, f.y - (dy / dist) * 18);
            this.sfx.playInk();
          }

          // Lv.5 锤头鲨 & Lv.6 霸王虎鲸：主动嗅探追击比自己小的玩家（防挂机躺赢）
          const canHuntPlayer = (f.tier === 5 || f.tier === 6) && f.tier > p.tier && p.invulnTimer <= 0;
          const detectRange = f.tier === 5 ? 490 : 440;
          if (canHuntPlayer && dist < detectRange) {
            f.chasing = true;
            const chaseSpd = safeNum(TIERS[f.tier].chaseSpeed, f.baseSpeed * 1.28);
            desiredVx = (dx / dist) * chaseSpd;
            desiredVy = (dy / dist) * chaseSpd;
          } else if (f.tier < p.tier && dist < 210 && !(f.tier === 3 && f.pufferState === 'inflated')) {
            // 小鱼看到大玩家会微微受惊闪避，增加追吃趣味
            const fleeSpd = f.baseSpeed * (f.fleeTimer > 0 ? 1.65 : 1.28);
            desiredVx = (-dx / dist) * fleeSpd;
            desiredVy = (-dy / dist) * fleeSpd;
          }
        }

        // 常规巡游转向计时
        f.aiTimer -= dt;
        if (f.aiTimer <= 0 && !f.chasing) {
          f.aiTimer = randRange(1.6, 3.8);
          if (Math.random() < 0.22) {
            f.targetAngle = Math.PI - f.targetAngle + randRange(-0.35, 0.35);
          } else {
            f.targetAngle += randRange(-0.45, 0.45);
          }
        }

        // 边界柔和反弹
        if (f.x < 120) {
          f.targetAngle = randRange(-0.35, 0.35);
          desiredVx = Math.abs(desiredVx);
        } else if (f.x > WORLD_W - 120) {
          f.targetAngle = Math.PI + randRange(-0.35, 0.35);
          desiredVx = -Math.abs(desiredVx);
        }
        if (f.y < SURFACE_Y + 75) {
          desiredVy = Math.abs(desiredVy) + 35;
        } else if (f.y > SEABED_Y - 85) {
          desiredVy = -Math.abs(desiredVy) - 35;
        }

        const turnLerp = 1 - Math.exp(-(f.chasing ? 5.2 : 3.2) * dt);
        f.vx = safeNum(lerp(f.vx, desiredVx, turnLerp), f.dir * f.baseSpeed);
        f.vy = safeNum(lerp(f.vy, desiredVy, turnLerp), 0);

        f.x = clamp(f.x + f.vx * dt, 60, WORLD_W - 60);
        f.y = clamp(f.y + f.vy * dt, SURFACE_Y + 42, SEABED_Y - 52);

        if (Math.abs(f.vx) > 8) {
          f.dir = f.vx >= 0 ? 1 : -1;
        }
        const spd = Math.hypot(f.vx, f.vy);
        f.tilt = clamp((f.vy / Math.max(100, spd)) * 0.28 * f.dir, -0.32, 0.32);
        f.wigglePhase += dt * (4.5 + spd / 65);
      }
    }

    spawnInkCloud(x, y) {
      this.inkClouds.push({
        x: safeNum(x, this.player.x),
        y: safeNum(y, this.player.y),
        r: 42,
        maxR: 175,
        life: 3.5,
        maxLife: 3.5
      });
    }

    updateInkClouds(dt) {
      for (let i = this.inkClouds.length - 1; i >= 0; i--) {
        const c = this.inkClouds[i];
        c.life -= dt;
        c.r = lerp(c.r, c.maxR, 1 - Math.exp(-3.4 * dt));
        if (c.life <= 0) {
          this.inkClouds.splice(i, 1);
        }
      }
    }

    updateClams(dt) {
      for (let i = 0; i < this.clams.length; i++) {
        const c = this.clams[i];
        c.phase += dt * 2.2;
        c.timer -= dt;

        if (c.state === 'closed') {
          c.openRatio = lerp(c.openRatio, 0, 1 - Math.exp(-8 * dt));
          if (c.timer <= 0) {
            c.state = 'open';
            c.hasPearl = true;
            c.timer = 4.8;
          }
        } else if (c.state === 'open') {
          c.openRatio = lerp(c.openRatio, 1, 1 - Math.exp(-6 * dt));
          if (c.timer <= 0) {
            c.state = 'closing';
            c.timer = 0.85;
          }
        } else if (c.state === 'closing') {
          c.openRatio = lerp(c.openRatio, 0.65, 1 - Math.exp(-5 * dt));
          if (c.timer <= 0) {
            c.state = 'snap';
            c.timer = 0.45;
          }
        } else if (c.state === 'snap') {
          c.openRatio = lerp(c.openRatio, 0, 1 - Math.exp(-20 * dt));
          if (c.timer <= 0) {
            c.state = 'closed';
            c.timer = randRange(3.6, 5.2);
          }
        }
      }
    }

    updateBubbles(dt) {
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        b.y -= b.vy * dt;
        b.wobble += dt * 2.1;
        if (b.y < SURFACE_Y - 12) {
          b.y = SEABED_Y + randRange(0, 25);
          b.x = randRange(0, WORLD_W);
        }
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life -= dt;
        ft.y += ft.vy * dt;
        ft.vy *= 0.95;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }
    }

    // ==================== 吞噬、珍珠贝壳与受伤判定 ====================
    handleCollisions() {
      const p = this.player;

      // 1. 鱼类碰撞检测
      for (let i = this.fishes.length - 1; i >= 0; i--) {
        const f = this.fishes[i];
        if (!f || !f.alive) continue;

        const isInflatedPuffer = f.tier === 3 && f.pufferState === 'inflated';
        const hitDist = (p.radius + f.radius) * 0.82;
        if (distSq(p.x, p.y, f.x, f.y) > hitDist * hitDist) continue;

        // 鼓胀刺豚不可吃且扎伤玩家！
        if (isInflatedPuffer) {
          if (p.invulnTimer <= 0) {
            this.damagePlayer('被鼓胀刺豚奶蛙扎到啦！');
            return;
          }
          continue;
        }

        // 吃掉同级或更小鱼（满 6 级时可吃所有非鼓胀鱼）
        if (f.tier <= p.tier) {
          this.eatFish(f);
        } else if (p.invulnTimer <= 0) {
          f.chompTimer = 0.35;
          this.damagePlayer('被 Lv.' + f.tier + ' ' + TIERS[f.tier].name + '咬到啦！');
          return;
        }
      }

      // 2. 珍珠贝壳奶蛙碰撞检测
      for (let i = 0; i < this.clams.length; i++) {
        const c = this.clams[i];
        const hitR = p.radius + c.radius * 0.78;
        if (distSq(p.x, p.y, c.x, c.y - 8) > hitR * hitR) continue;

        if ((c.state === 'open' || c.state === 'closing') && c.hasPearl) {
          c.hasPearl = false;
          const mult = this.frenzyTimer > 0 ? 2 : 1;
          const pts = 500 * mult;
          this.score += pts;
          p.stamina = 100;
          p.staminaExhausted = false;
          this.gainXp(65);
          this.sfx.playPearl();
          this.spawnParticles(c.x, c.y - 12, '#FFE680', 18, 1.3);
          this.addFloatingText(c.x, c.y - 36, '🦪 金珍珠 +' + pts, '#FFE680', 1.25);
        } else if (c.state === 'snap' && p.invulnTimer <= 0) {
          this.damagePlayer('被珍珠贝壳奶蛙夹住啦！');
          return;
        }
      }
    }

    eatFish(f) {
      f.alive = false;
      const p = this.player;
      p.chompTimer = 0.24;
      this.eaten += 1;

      // 连吃 Combo 与 Frenzy ×2
      this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
      this.comboTimer = COMBO_WINDOW;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      if (this.combo >= FRENZY_COMBO_NEED) {
        const wasFrenzy = this.frenzyTimer > 0;
        this.frenzyTimer = Math.min(
          FRENZY_MAX_DURATION,
          wasFrenzy ? this.frenzyTimer + 0.55 : FRENZY_BASE_DURATION
        );
        if (!wasFrenzy) {
          this.sfx.playFrenzy();
          this.showToast('🔥 狂吃 FRENZY ×2 开启！得分翻倍！');
        }
      }

      const cfg = TIERS[f.tier];
      const frenzyMult = this.frenzyTimer > 0 ? 2 : 1;
      const comboBonus = Math.min(0.5, Math.max(0, (this.combo - 1) * 0.05));
      const pts = Math.round(cfg.score * (1 + comboBonus) * frenzyMult);
      this.score += pts;

      this.sfx.playChomp(f.tier, this.combo);
      this.spawnParticles(f.x, f.y, '#FFD43B', 8 + f.tier * 2, 0.9);
      this.addFloatingText(
        f.x,
        f.y - 16,
        '+' + pts + (frenzyMult > 1 ? ' ×2' : ''),
        frenzyMult > 1 ? '#FFAE42' : '#FFE680',
        frenzyMult > 1 ? 1.15 : 1.0
      );

      this.gainXp(cfg.xp);
    }

    gainXp(amount) {
      const p = this.player;
      if (p.tier >= 6) return;
      p.xp += amount;

      while (p.tier < 6 && p.xp >= TIERS[p.tier].xpToNext) {
        p.tier += 1;
        const nextCfg = TIERS[p.tier];
        p.radius = nextCfg.radius;
        p.invulnTimer = Math.max(p.invulnTimer, 1.1);
        const evoBonus = 250 * p.tier;
        this.score += evoBonus;

        this.sfx.playLevelUp();
        this.cam.shake = 10;
        this.spawnParticles(p.x, p.y, '#FFE680', 26, 1.45);
        this.addFloatingText(p.x, p.y - p.radius - 16, '✨ 进化 Lv.' + p.tier + ' +' + evoBonus, '#56E39F', 1.3);

        if (p.tier === 6 && !this.endlessAnnounced) {
          this.endlessAnnounced = true;
          this.showToast('👑 满级进化！进入无尽深海霸主冲分模式！');
        } else {
          this.showToast('✨ 进化至 Lv.' + p.tier + ' ' + nextCfg.name + '！');
        }
      }
    }

    damagePlayer(reasonText) {
      this.lives -= 1;
      this.combo = 0;
      this.comboTimer = 0;
      this.hitFlash = 1.0;
      this.cam.shake = 14;
      this.sfx.playHurt();
      this.spawnParticles(this.player.x, this.player.y, '#FB7185', 20, 1.25);

      if (this.lives <= 0) {
        this.syncHud();
        this.triggerGameOver();
        return;
      }

      // 扣 1 命并自动采样远离大鱼的安全复活点 + 2.2 秒无敌保护
      const safePos = this.findSafeRespawnPoint();
      this.player.x = safePos.x;
      this.player.y = safePos.y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.invulnTimer = INVULN_DURATION;
      this.player.stamina = Math.max(this.player.stamina, 55);
      this.player.staminaExhausted = false;

      this.showToast('🛡️ ' + reasonText + ' 安全复活（2.2秒无敌）');
      this.syncHud();
    }

    // ==================== HUD 同步 ====================
    syncHud() {
      const p = this.player;
      const cfg = TIERS[p.tier];

      this.dom.hudLevelBadge.textContent = p.tier >= 6
        ? 'Lv.6 霸王虎鲸 · 无尽'
        : ('Lv.' + p.tier + ' ' + cfg.shortName);
      this.dom.hudScore.textContent = String(Math.floor(this.score));

      if (p.tier >= 6) {
        this.dom.hudLvBar.style.width = '100%';
      } else {
        const prevNeed = p.tier > 1 ? TIERS[p.tier - 1].xpToNext : 0;
        const currNeed = cfg.xpToNext;
        const ratio = clamp((p.xp - prevNeed) / Math.max(1, currNeed - prevNeed), 0, 1);
        this.dom.hudLvBar.style.width = (ratio * 100).toFixed(1) + '%';
      }

      let heartsStr = '';
      for (let i = 0; i < MAX_LIVES; i++) {
        heartsStr += i < this.lives ? '❤️' : '🖤';
      }
      this.dom.hudHearts.textContent = heartsStr;

      this.dom.hudStaminaFill.style.width = clamp(p.stamina, 0, 100).toFixed(1) + '%';
      this.dom.hudStaminaFill.classList.toggle('exhausted', p.staminaExhausted);

      if (this.frenzyTimer > 0) {
        this.dom.hudFrenzyPill.classList.remove('hidden');
        this.dom.hudFrenzyText.textContent = '🔥 狂吃 FRENZY ×2 · ' + this.frenzyTimer.toFixed(1) + 's';
      } else {
        this.dom.hudFrenzyPill.classList.add('hidden');
      }

      if (this.combo >= 2 && this.frenzyTimer <= 0) {
        this.dom.hudComboPill.classList.remove('hidden');
        this.dom.hudComboText.textContent = '连吃 ×' + this.combo;
      } else {
        this.dom.hudComboPill.classList.add('hidden');
      }
    }

    // ==================== Canvas 2D 渲染 ====================
    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const shakeX = this.cam.shake > 0 ? randRange(-this.cam.shake, this.cam.shake) : 0;
      const shakeY = this.cam.shake > 0 ? randRange(-this.cam.shake, this.cam.shake) : 0;
      const offsetX = Math.round(this.viewW * 0.5 - this.cam.x + shakeX);
      const offsetY = Math.round(this.viewH * 0.5 - this.cam.y + shakeY);

      // 1. 深海背景渐变（随垂直相机位置微微变化）
      const bgGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      bgGrad.addColorStop(0, '#18A8CC');
      bgGrad.addColorStop(0.35, '#0D75A6');
      bgGrad.addColorStop(0.75, '#08416E');
      bgGrad.addColorStop(1, '#052240');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.save();
      ctx.translate(offsetX, offsetY);

      // 2. 阳光水面与柔和丁达尔光线
      this.drawSunRays(ctx);
      this.drawWaterSurface(ctx);

      // 3. 远景礁石、海草、海底沙地与珊瑚
      this.drawReefBackground(ctx);
      this.drawKelpAndCorals(ctx);

      // 4. 珍珠贝壳奶蛙
      for (let i = 0; i < this.clams.length; i++) {
        this.drawPearlClam(ctx, this.clams[i]);
      }

      // 5. 上升气泡
      this.drawBubbles(ctx);

      // 6. 所有海洋奶蛙（按体型从小到大排序，大鱼视觉层级更清晰）
      const visibleLeft = this.cam.x - this.viewW * 0.65;
      const visibleRight = this.cam.x + this.viewW * 0.65;
      const visibleTop = this.cam.y - this.viewH * 0.65;
      const visibleBottom = this.cam.y + this.viewH * 0.65;

      for (let i = 0; i < this.fishes.length; i++) {
        const f = this.fishes[i];
        if (!f || !f.alive) continue;
        if (f.x < visibleLeft || f.x > visibleRight || f.y < visibleTop || f.y > visibleBottom) continue;
        this.drawMarineNaiwa(ctx, f, false);
      }

      // 7. 玩家奶蛙
      if (this.state === 'playing') {
        this.drawMarineNaiwa(ctx, this.player, true);
      }

      // 8. 粒子与飘字
      this.drawParticles(ctx);
      this.drawInkClouds(ctx);
      this.drawFloatingTexts(ctx);

      ctx.restore();

      // 9. 受伤红闪 / Frenzy 金边滤镜
      if (this.hitFlash > 0) {
        ctx.fillStyle = 'rgba(244, 63, 94, ' + (this.hitFlash * 0.34).toFixed(3) + ')';
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      } else if (this.frenzyTimer > 0 && this.state === 'playing') {
        ctx.strokeStyle = 'rgba(255, 212, 59, ' + (0.35 + Math.sin(this.time * 10) * 0.18).toFixed(3) + ')';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, this.viewW - 10, this.viewH - 10);
      }

      ctx.restore();
    }

    drawSunRays(ctx) {
      ctx.save();
      for (let i = 0; i < this.sunRays.length; i++) {
        const ray = this.sunRays[i];
        const sway = Math.sin(this.time * ray.speed + ray.phase) * 38;
        const alpha = ray.alpha * (0.75 + 0.25 * Math.sin(this.time * 0.9 + ray.phase));
        const grad = ctx.createLinearGradient(ray.x, SURFACE_Y, ray.x + 220, SEABED_Y);
        grad.addColorStop(0, 'rgba(255, 248, 200, ' + alpha.toFixed(3) + ')');
        grad.addColorStop(0.55, 'rgba(135, 232, 255, ' + (alpha * 0.4).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(135, 232, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ray.x + sway, SURFACE_Y - 40);
        ctx.lineTo(ray.x + ray.width + sway, SURFACE_Y - 40);
        ctx.lineTo(ray.x + ray.width + 320 + sway * 1.4, SEABED_Y + 60);
        ctx.lineTo(ray.x + 160 + sway * 1.4, SEABED_Y + 60);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawWaterSurface(ctx) {
      ctx.save();
      ctx.fillStyle = 'rgba(186, 246, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= WORLD_W; x += 80) {
        const y = SURFACE_Y + Math.sin(x * 0.012 + this.time * 2.2) * 8;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WORLD_W, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawReefBackground(ctx) {
      // 远景礁石剪影
      ctx.save();
      ctx.fillStyle = 'rgba(6, 46, 82, 0.62)';
      ctx.beginPath();
      ctx.moveTo(0, WORLD_H);
      for (let x = 0; x <= WORLD_W; x += 180) {
        const ridge = SEABED_Y - 70 - Math.sin(x * 0.0042) * 52 - Math.cos(x * 0.011) * 26;
        ctx.lineTo(x, ridge);
      }
      ctx.lineTo(WORLD_W, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // 海底沙地
      const sandGrad = ctx.createLinearGradient(0, SEABED_Y - 20, 0, WORLD_H);
      sandGrad.addColorStop(0, '#E6C27A');
      sandGrad.addColorStop(1, '#A67A3D');
      ctx.fillStyle = sandGrad;
      ctx.beginPath();
      ctx.moveTo(0, WORLD_H);
      for (let x = 0; x <= WORLD_W; x += 120) {
        const sy = SEABED_Y + Math.sin(x * 0.005) * 18;
        ctx.lineTo(x, sy);
      }
      ctx.lineTo(WORLD_W, WORLD_H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawKelpAndCorals(ctx) {
      ctx.save();
      // 摇曳海草
      for (let i = 0; i < this.kelps.length; i++) {
        const k = this.kelps[i];
        ctx.strokeStyle = k.color;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(k.x, k.baseY);
        const segH = k.height / k.segments;
        for (let s = 1; s <= k.segments; s++) {
          const sway = Math.sin(this.time * 1.8 + k.phase + s * 0.6) * (s * 4.5);
          ctx.lineTo(k.x + sway, k.baseY - s * segH);
        }
        ctx.stroke();
      }

      // 珊瑚礁
      for (let i = 0; i < this.corals.length; i++) {
        const c = this.corals[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.fillStyle = c.color;
        if (c.type === 0) {
          // 鹿角珊瑚
          ctx.beginPath();
          ctx.moveTo(-10, 12);
          ctx.quadraticCurveTo(-22, -16, -28, -34);
          ctx.quadraticCurveTo(-14, -22, -6, -8);
          ctx.quadraticCurveTo(-4, -28, 4, -44);
          ctx.quadraticCurveTo(10, -24, 8, -6);
          ctx.quadraticCurveTo(18, -22, 26, -28);
          ctx.quadraticCurveTo(18, -6, 10, 12);
          ctx.closePath();
          ctx.fill();
        } else if (c.type === 1) {
          // 脑珊瑚
          ctx.beginPath();
          ctx.ellipse(0, 0, 26, 16, 0, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(-8, -4, 5, 0, Math.PI);
          ctx.arc(8, -5, 5, 0, Math.PI);
          ctx.stroke();
        } else {
          // 海葵
          const wave = Math.sin(this.time * 2.5 + c.phase) * 4;
          for (let t = -2; t <= 2; t++) {
            ctx.strokeStyle = c.color;
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(t * 6, 8);
            ctx.quadraticCurveTo(t * 10 + wave, -10, t * 12 + wave * 1.4, -22);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }

    drawBubbles(ctx) {
      ctx.save();
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        const bx = b.x + Math.sin(b.wobble) * b.wobbleAmp;
        ctx.fillStyle = 'rgba(224, 247, 255, ' + (b.alpha * 0.45).toFixed(3) + ')';
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + b.alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== 珍珠贝壳奶蛙绘制 ====================
    drawPearlClam(ctx, c) {
      ctx.save();
      ctx.translate(c.x, c.y);

      // 即将夹嘴的红色警戒圈
      if (c.state === 'closing' || c.state === 'snap') {
        const pulse = 0.55 + Math.sin(this.time * 24) * 0.35;
        ctx.strokeStyle = 'rgba(248, 113, 113, ' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -10, c.radius + 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      const jitter = c.state === 'closing' ? Math.sin(this.time * 48) * 3 : 0;
      ctx.translate(jitter, 0);

      // 下壳
      ctx.fillStyle = '#C06C84';
      ctx.strokeStyle = '#5B2337';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 4, 44, 18, 0, 0, Math.PI);
      ctx.lineTo(-44, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 壳内暖黄小奶蛙探头 + 发光金珍珠
      if (c.openRatio > 0.12) {
        ctx.save();
        ctx.globalAlpha = clamp(c.openRatio * 1.2, 0, 1);
        // 壳内迷你奶蛙脸（暖黄 #FFD43B + 圆绿眼）
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath();
        ctx.ellipse(-14, -4, 14, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF6DC';
        ctx.beginPath();
        ctx.ellipse(-14, 0, 9, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawNaiwaEye(ctx, -19, -7, 3.6);
        this.drawNaiwaEye(ctx, -9, -7, 3.6);

        // 金珍珠
        if (c.hasPearl) {
          const glow = ctx.createRadialGradient(12, -8, 2, 12, -8, 22);
          glow.addColorStop(0, 'rgba(255, 245, 165, 0.95)');
          glow.addColorStop(0.55, 'rgba(255, 212, 59, 0.45)');
          glow.addColorStop(1, 'rgba(255, 212, 59, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(12, -8, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFE680';
          ctx.strokeStyle = '#B7791F';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(12, -8, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(9, -11, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 上壳（随 openRatio 掀开）
      ctx.save();
      ctx.translate(-34, 2);
      ctx.rotate(-c.openRatio * 0.82);
      ctx.fillStyle = '#E08DAC';
      ctx.strokeStyle = '#5B2337';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(34, -4, 44, 19, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 贝壳扇纹
      ctx.strokeStyle = 'rgba(255, 235, 242, 0.45)';
      ctx.lineWidth = 1.8;
      for (let r = -2; r <= 2; r++) {
        ctx.beginPath();
        ctx.moveTo(34, -2);
        ctx.lineTo(34 + r * 14, -20);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }

    // ==================== 正版软陶暖黄梨形 × 海底生物融合绘制 ====================
    drawNaiwaEye(ctx, x, y, r) {
      // 严格还原正版三视图：橄榄绿外圈 + 深黑亮眸 + 双高光
      const ringGrad = ctx.createRadialGradient(x - r * 0.15, y - r * 0.15, r * 0.2, x, y, r * 1.08);
      ringGrad.addColorStop(0, '#96BA62');
      ringGrad.addColorStop(0.75, '#739448');
      ringGrad.addColorStop(1, '#4C642D');
      ctx.fillStyle = ringGrad;
      ctx.strokeStyle = '#3B280E';
      ctx.lineWidth = Math.max(1.1, r * 0.16);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 深黑圆润瞳孔
      ctx.fillStyle = '#151915';
      ctx.beginPath();
      ctx.arc(x + r * 0.1, y, r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // 主高光点
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x - r * 0.16, y - r * 0.24, r * 0.26, 0, Math.PI * 2);
      ctx.fill();

      // 次高光反光点
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(x + r * 0.26, y + r * 0.24, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    drawMarineNaiwa(ctx, ent, isPlayer) {
      const r = safeNum(ent.radius, 20);
      const wag = Math.sin(ent.wigglePhase || 0);
      const tier = ent.tier;

      ctx.save();
      ctx.translate(ent.x, ent.y);

      // 玩家无敌保护罩（2.2秒清晰可见）
      if (isPlayer && ent.invulnTimer > 0) {
        if (Math.floor(this.time * 16) % 2 === 0) {
          ctx.globalAlpha = 0.72;
        }
        ctx.save();
        ctx.strokeStyle = 'rgba(186, 246, 255, 0.9)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 14 + Math.sin(this.time * 12) * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 玩家 Frenzy ×2 金色光环
      if (isPlayer && this.frenzyTimer > 0) {
        ctx.save();
        const fGlow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r + 24);
        fGlow.addColorStop(0, 'rgba(255, 212, 59, 0.42)');
        fGlow.addColorStop(1, 'rgba(255, 122, 47, 0)');
        ctx.fillStyle = fGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 虎鲸王者海洋光环（Tier 6）
      if (tier === 6) {
        ctx.save();
        const royalGlow = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.38);
        royalGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
        royalGlow.addColorStop(0.65, 'rgba(250, 204, 21, 0.10)');
        royalGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = royalGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 刺豚奶蛙警戒 / 鼓胀光圈
      if (!isPlayer && tier === 3 && ent.pufferState !== 'normal') {
        const warnColor = ent.pufferState === 'inflated'
          ? 'rgba(255, 107, 53, 0.34)'
          : 'rgba(251, 191, 36, 0.36)';
        ctx.fillStyle = warnColor;
        ctx.beginPath();
        ctx.arc(0, 0, r + 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // 朝向与倾斜翻转
      ctx.scale(ent.dir < 0 ? -1 : 1, 1);
      ctx.rotate(safeNum(ent.tilt, 0));

      // 刺豚即将鼓胀时抖动
      if (!isPlayer && tier === 3 && ent.pufferState === 'warning') {
        ctx.translate(Math.sin(this.time * 55) * 2.6, 0);
      }

      // ========== 1. 尾鳍、背鳍与触手（位于身体后方） ==========
      if (tier === 1) {
        // Lv.1 荧光水母小鱼苗奶蛙：半透明水蓝发光尾鳍 + 漂浮荧光丝带
        const tailGrad = ctx.createLinearGradient(-r * 0.8, 0, -r * 1.75, 0);
        tailGrad.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
        tailGrad.addColorStop(1, 'rgba(56, 189, 248, 0.45)');
        ctx.fillStyle = tailGrad;
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.82, 0);
        ctx.quadraticCurveTo(-r * 1.28, -r * 0.68 + wag * r * 0.24, -r * 1.68, -r * 0.46 + wag * r * 0.28);
        ctx.quadraticCurveTo(-r * 1.32, 0, -r * 1.68, r * 0.46 + wag * r * 0.28);
        ctx.quadraticCurveTo(-r * 1.28, r * 0.68 + wag * r * 0.24, -r * 0.82, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 晶莹小背鳍
        ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-r * 0.35, -r * 0.72);
        ctx.quadraticCurveTo(0, -r * 1.22, r * 0.3, -r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tier === 2) {
        // Lv.2 小丑鱼奶蛙：圆润波浪珊瑚橙尾鳍（带黑边）+ 扇形橙白背鳍
        const clownFinGrad = ctx.createLinearGradient(-r * 0.8, -r * 0.5, -r * 1.65, r * 0.5);
        clownFinGrad.addColorStop(0, '#FF8C42');
        clownFinGrad.addColorStop(0.75, '#F9571F');
        clownFinGrad.addColorStop(1, '#2B140A');
        ctx.fillStyle = clownFinGrad;
        ctx.strokeStyle = '#2B140A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.84, 0);
        ctx.bezierCurveTo(-r * 1.25, -r * 0.78 + wag * r * 0.2, -r * 1.72, -r * 0.62 + wag * r * 0.24, -r * 1.56, wag * r * 0.14);
        ctx.bezierCurveTo(-r * 1.72, r * 0.62 + wag * r * 0.24, -r * 1.25, r * 0.78 + wag * r * 0.2, -r * 0.84, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 圆润双瓣小丑鱼背鳍
        ctx.fillStyle = '#FF7034';
        ctx.beginPath();
        ctx.moveTo(-r * 0.54, -r * 0.68);
        ctx.quadraticCurveTo(-r * 0.24, -r * 1.28, r * 0.04, -r * 0.82);
        ctx.quadraticCurveTo(r * 0.28, -r * 1.24, r * 0.5, -r * 0.64);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tier === 3) {
        // Lv.3 刺豚奶蛙：小巧扇形琥珀尾鳍 + 鼓胀模式 14 根立体奶白尖刺
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#6B3E0B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.82, 0);
        ctx.quadraticCurveTo(-r * 1.24, -r * 0.44 + wag * r * 0.18, -r * 1.38, -r * 0.28 + wag * r * 0.2);
        ctx.quadraticCurveTo(-r * 1.24, 0, -r * 1.38, r * 0.28 + wag * r * 0.2);
        ctx.quadraticCurveTo(-r * 1.24, r * 0.44 + wag * r * 0.18, -r * 0.82, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const isInflated = !isPlayer && ent.pufferState === 'inflated';
        const spikeCount = isInflated ? 14 : 8;
        const spikeLen = isInflated ? r * 1.34 : r * 1.1;
        ctx.fillStyle = isInflated ? '#FFF7DF' : '#FDE68A';
        ctx.strokeStyle = '#7A3410';
        ctx.lineWidth = isInflated ? 2 : 1.4;
        for (let s = 0; s < spikeCount; s++) {
          const ang = (s / spikeCount) * Math.PI * 2;
          // 正常状态下只保留背部和腹部几个可爱小短刺，鼓胀时全身爆刺
          if (!isInflated && Math.abs(Math.cos(ang)) > 0.75) continue;
          const bx = Math.cos(ang) * (r * 0.86);
          const by = Math.sin(ang) * (r * 0.86);
          const tx = Math.cos(ang) * spikeLen;
          const ty = Math.sin(ang) * spikeLen;
          const px = -Math.sin(ang) * (r * (isInflated ? 0.14 : 0.09));
          const py = Math.cos(ang) * (r * (isInflated ? 0.14 : 0.09));
          ctx.beginPath();
          ctx.moveTo(bx + px, by + py);
          ctx.lineTo(tx, ty);
          ctx.lineTo(bx - px, by - py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (tier === 4) {
        // Lv.4 珊瑚皇冠章鱼克拉肯奶蛙（还原概念图：6 条卷曲紫粉荧光触手 + 奶油吸盘）
        const tentacleDefs = [
          { y0: -r * 0.42, amp: 0.22, len: 1.56, phase: 0.0 },
          { y0: -r * 0.18, amp: 0.25, len: 1.72, phase: 0.8 },
          { y0: r * 0.08, amp: 0.26, len: 1.76, phase: 1.6 },
          { y0: r * 0.34, amp: 0.24, len: 1.66, phase: 2.4 },
          { y0: r * 0.56, amp: 0.2, len: 1.46, phase: 3.2 }
        ];
        for (let ti = 0; ti < tentacleDefs.length; ti++) {
          const td = tentacleDefs[ti];
          const wave = Math.sin(ent.wigglePhase + td.phase) * r * td.amp;
          const midX = -r * (td.len * 0.68);
          const midY = td.y0 + wave;
          const tipX = -r * td.len;
          const tipY = td.y0 - wave * 0.72;

          // 深紫描边外轮廓
          ctx.strokeStyle = '#581C87';
          ctx.lineWidth = Math.max(7, r * 0.22);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-r * 0.52, td.y0);
          ctx.quadraticCurveTo(midX, midY, tipX, tipY);
          ctx.stroke();

          // 亮紫粉软陶主体
          const tGrad = ctx.createLinearGradient(-r * 0.52, td.y0, tipX, tipY);
          tGrad.addColorStop(0, '#A855F7');
          tGrad.addColorStop(0.6, '#D946EF');
          tGrad.addColorStop(1, '#F472B6');
          ctx.strokeStyle = tGrad;
          ctx.lineWidth = Math.max(4.5, r * 0.15);
          ctx.beginPath();
          ctx.moveTo(-r * 0.52, td.y0);
          ctx.quadraticCurveTo(midX, midY, tipX, tipY);
          ctx.stroke();

          // 奶油色圆点吸盘
          ctx.fillStyle = '#FEF3C7';
          for (let k = 0.32; k <= 0.82; k += 0.25) {
            const inv = 1 - k;
            const sx = inv * inv * (-r * 0.52) + 2 * inv * k * midX + k * k * tipX;
            const sy = inv * inv * td.y0 + 2 * inv * k * midY + k * k * tipY + r * 0.06;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(1.8, r * 0.042), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (tier === 5) {
        // Lv.5 锤头鲨奶蛙（还原概念图：钢蓝渐层新月大尾鳍 + 高耸鲨鱼背鳍）
        const sharkGrad = ctx.createLinearGradient(-r, -r, -r * 1.8, r);
        sharkGrad.addColorStop(0, '#60A5FA');
        sharkGrad.addColorStop(0.5, '#3B729F');
        sharkGrad.addColorStop(1, '#1E3A5F');
        ctx.fillStyle = sharkGrad;
        ctx.strokeStyle = '#142942';
        ctx.lineWidth = 2.6;
        // 非对称鲨鱼新月尾鳍（上叶更长）
        ctx.beginPath();
        ctx.moveTo(-r * 0.84, 0);
        ctx.quadraticCurveTo(-r * 1.35, -r * 0.36, -r * 1.92, -r * 0.84 + wag * r * 0.18);
        ctx.quadraticCurveTo(-r * 1.48, -r * 0.08, -r * 1.32, 0);
        ctx.quadraticCurveTo(-r * 1.48, r * 0.28, -r * 1.72, r * 0.62 + wag * r * 0.18);
        ctx.quadraticCurveTo(-r * 1.24, r * 0.36, -r * 0.84, r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 高耸鲨鱼背鳍
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.72);
        ctx.quadraticCurveTo(-r * 0.12, -r * 1.56, r * 0.14, -r * 1.48);
        ctx.quadraticCurveTo(r * 0.22, -r * 1.0, r * 0.42, -r * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tier === 6) {
        // Lv.6 霸王虎鲸奶蛙（还原概念图：黑曜石光泽双叶巨尾 + 霸主高背鳍）
        const orcaGrad = ctx.createLinearGradient(0, -r * 1.5, 0, r * 0.8);
        orcaGrad.addColorStop(0, '#334155');
        orcaGrad.addColorStop(0.45, '#111827');
        orcaGrad.addColorStop(1, '#030712');
        ctx.fillStyle = orcaGrad;
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 2.8;

        // 巨型水平双叶尾鳍
        ctx.beginPath();
        ctx.moveTo(-r * 0.84, 0);
        ctx.bezierCurveTo(-r * 1.28, -r * 0.28, -r * 1.64, -r * 0.86 + wag * r * 0.16, -r * 1.88, -r * 0.72 + wag * r * 0.18);
        ctx.quadraticCurveTo(-r * 1.48, -r * 0.08, -r * 1.38, 0);
        ctx.quadraticCurveTo(-r * 1.48, r * 0.08, -r * 1.88, r * 0.72 + wag * r * 0.18);
        ctx.bezierCurveTo(-r * 1.64, r * 0.86 + wag * r * 0.16, -r * 1.28, r * 0.28, -r * 0.84, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 霸主高耸虎鲸背鳍
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.72);
        ctx.quadraticCurveTo(-r * 0.22, -r * 1.68, r * 0.04, -r * 1.62);
        ctx.quadraticCurveTo(r * 0.12, -r * 1.05, r * 0.36, -r * 0.68);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // ========== 2. 正版软陶暖黄梨形无脖奶蛙主体 ==========
      const bodyGrad = ctx.createRadialGradient(r * 0.15, -r * 0.35, r * 0.12, 0, 0, r * 1.15);
      bodyGrad.addColorStop(0, '#FFF08A');
      bodyGrad.addColorStop(0.55, '#F8D452');
      bodyGrad.addColorStop(1, '#E6A626');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#5D441B';
      ctx.lineWidth = Math.max(1.8, r * 0.055);

      ctx.beginPath();
      if (tier === 3 && !isPlayer && ent.pufferState === 'inflated') {
        ctx.arc(0, 0, r, 0, Math.PI * 2);
      } else {
        // 正版软陶梨形无脖轮廓（头圆略收、肚腹饱满）
        ctx.moveTo(-r * 0.94, -r * 0.16);
        ctx.bezierCurveTo(-r * 0.98, -r * 0.94, r * 0.46, -r * 1.02, r * 0.94, -r * 0.26);
        ctx.bezierCurveTo(r * 1.16, r * 0.3, r * 0.74, r * 0.98, -r * 0.06, r * 0.98);
        ctx.bezierCurveTo(-r * 0.78, r * 0.98, -r * 1.04, r * 0.44, -r * 0.94, -r * 0.16);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // ========== 3. 各等级海洋生物融合装甲 / 花纹 / 头冠 ==========
      if (tier === 1) {
        // 小鱼苗顶部软陶水润高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.1, -r * 0.56, r * 0.38, r * 0.16, -0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (tier === 2) {
        // 小丑鱼：生动珊瑚橙 + 纯白双条纹（带深棕细边，贴合梨形轮廓）
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, -r * 0.16);
        ctx.bezierCurveTo(-r * 0.98, -r * 0.94, r * 0.46, -r * 1.02, r * 0.94, -r * 0.26);
        ctx.bezierCurveTo(r * 1.16, r * 0.3, r * 0.74, r * 0.98, -r * 0.06, r * 0.98);
        ctx.bezierCurveTo(-r * 0.78, r * 0.98, -r * 1.04, r * 0.44, -r * 0.94, -r * 0.16);
        ctx.closePath();
        ctx.clip();

        ctx.fillStyle = '#FF6B2B';
        ctx.fillRect(-r * 1.1, -r * 1.1, r * 0.62, r * 2.2);

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#2B140A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-r * 0.42, 0, r * 0.18, r * 1.05, 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FF7E3D';
        ctx.beginPath();
        ctx.ellipse(-r * 0.12, -r * 0.48, r * 0.34, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (tier === 3) {
        // 刺豚奶蛙：背部琥珀斑点装饰
        ctx.fillStyle = 'rgba(180, 83, 9, 0.38)';
        const spots = [
          [-0.48, -0.42, 0.14],
          [-0.12, -0.58, 0.16],
          [0.24, -0.52, 0.11],
          [-0.62, -0.06, 0.12]
        ];
        for (let sp = 0; sp < spots.length; sp++) {
          ctx.beginPath();
          ctx.arc(spots[sp][0] * r, spots[sp][1] * r, spots[sp][2] * r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (tier === 4) {
        // 珊瑚皇冠章鱼克拉肯奶蛙：光泽紫粉软陶帽兜 + 珊瑚金冠
        const hoodGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.68, r * 0.1, -r * 0.1, -r * 0.52, r * 0.92);
        hoodGrad.addColorStop(0, '#E879F9');
        hoodGrad.addColorStop(0.55, '#A855F7');
        hoodGrad.addColorStop(1, '#6B21A8');
        ctx.fillStyle = hoodGrad;
        ctx.strokeStyle = '#4C1D95';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, -r * 0.12);
        ctx.bezierCurveTo(-r * 0.98, -r * 1.08, r * 0.32, -r * 1.08, r * 0.72, -r * 0.46);
        ctx.quadraticCurveTo(-r * 0.08, -r * 0.22, -r * 0.92, -r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 头顶珊瑚金冠
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.9);
        ctx.lineTo(-r * 0.18, -r * 1.22);
        ctx.lineTo(-r * 0.04, -r * 1.02);
        ctx.lineTo(r * 0.08, -r * 1.28);
        ctx.lineTo(r * 0.2, -r * 1.0);
        ctx.lineTo(r * 0.32, -r * 1.18);
        ctx.lineTo(r * 0.28, -r * 0.86);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tier === 5) {
        // 锤头鲨奶蛙：钢蓝背甲 + 标志性前突锤头冠
        const backGrad = ctx.createLinearGradient(0, -r, 0, 0);
        backGrad.addColorStop(0, '#7DD3FC');
        backGrad.addColorStop(0.45, '#3B729F');
        backGrad.addColorStop(1, '#1E3A5F');
        ctx.fillStyle = backGrad;
        ctx.strokeStyle = '#142942';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, -r * 0.12);
        ctx.bezierCurveTo(-r * 0.88, -r * 0.98, r * 0.46, -r * 1.04, r * 0.96, -r * 0.24);
        ctx.quadraticCurveTo(0, -r * 0.34, -r * 0.94, -r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 三道酷炫鲨鱼鳃裂
        ctx.strokeStyle = '#142942';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (let g = 0; g < 3; g++) {
          const gx = -r * 0.18 + g * r * 0.11;
          ctx.beginPath();
          ctx.moveTo(gx, -r * 0.14);
          ctx.lineTo(gx - r * 0.04, r * 0.08);
          ctx.stroke();
        }

        // 前突横向锤头冠（软陶钢蓝圆角立体感）
        const hx = r * 0.44;
        const hy = -r * 0.66;
        const hw = r * 0.68;
        const hh = r * 0.34;
        const hr = hh * 0.5;
        ctx.fillStyle = backGrad;
        ctx.beginPath();
        ctx.moveTo(hx + hr, hy);
        ctx.lineTo(hx + hw - hr, hy);
        ctx.arc(hx + hw - hr, hy + hr, hr, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.lineTo(hx + hr, hy + hh);
        ctx.arc(hx + hr, hy + hr, hr, Math.PI * 0.5, Math.PI * 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tier === 6) {
        // 霸王虎鲸奶蛙：黑曜石虎鲸背纹 + 经典纯白眼斑与侧鞍斑 + 海洋霸主宝石金冠
        const orcaBack = ctx.createLinearGradient(0, -r, 0, r * 0.2);
        orcaBack.addColorStop(0, '#334155');
        orcaBack.addColorStop(0.45, '#111827');
        orcaBack.addColorStop(1, '#030712');
        ctx.fillStyle = orcaBack;
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, -r * 0.08);
        ctx.bezierCurveTo(-r * 0.9, -r * 1.02, r * 0.48, -r * 1.04, r * 0.98, -r * 0.22);
        ctx.quadraticCurveTo(r * 0.16, -r * 0.26, -r * 0.22, -r * 0.08);
        ctx.quadraticCurveTo(-r * 0.62, r * 0.08, -r * 0.94, -r * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 虎鲸经典纯白眼后斑
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(r * 0.12, -r * 0.56, r * 0.25, r * 0.11, -0.22, 0, Math.PI * 2);
        ctx.fill();

        // 虎鲸背侧浅灰白流线鞍斑
        ctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.44, -r * 0.48, r * 0.22, r * 0.09, 0.35, 0, Math.PI * 2);
        ctx.fill();

        // 海洋霸主三尖金冠 + 蓝宝石镶嵌
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.92);
        ctx.lineTo(-r * 0.16, -r * 1.28);
        ctx.lineTo(-r * 0.02, -r * 1.02);
        ctx.lineTo(r * 0.12, -r * 1.36);
        ctx.lineTo(r * 0.24, -r * 1.02);
        ctx.lineTo(r * 0.36, -r * 1.24);
        ctx.lineTo(r * 0.34, -r * 0.88);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(r * 0.1, -r * 1.04, r * 0.075, 0, Math.PI * 2);
        ctx.fill();
      }

      // ========== 4. 正版奶白大圆肚 + 可爱侧胸鳍/小手 ==========
      const bellyGrad = ctx.createRadialGradient(r * 0.18, r * 0.36, r * 0.08, r * 0.14, r * 0.44, r * 0.65);
      bellyGrad.addColorStop(0, '#FFFDF7');
      bellyGrad.addColorStop(0.7, '#FBF4E3');
      bellyGrad.addColorStop(1, '#E6D6B5');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(r * 0.16, r * 0.44, r * 0.6, r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      // 软萌侧鳍（按海洋生物配色融合，模拟奶蛙垂手）
      ctx.save();
      ctx.translate(-r * 0.16, r * 0.24);
      ctx.rotate(0.28 + wag * 0.16);
      const finColor = tier === 6 ? '#1E293B' : (tier === 5 ? '#3B729F' : (tier === 4 ? '#C084FC' : (tier === 2 ? '#FF7034' : '#F8D452')));
      ctx.fillStyle = finColor;
      ctx.strokeStyle = tier >= 5 ? '#0F172A' : '#5D441B';
      ctx.lineWidth = Math.max(1.4, r * 0.045);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.14, r * 0.18, r * 0.3, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 柔和腮红
      ctx.fillStyle = 'rgba(255, 130, 145, 0.45)';
      ctx.beginPath();
      ctx.ellipse(r * 0.46, r * 0.14, r * 0.15, r * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();

      // ========== 5. 正版橄榄绿圈大眼 & 嘴巴 ==========
      const eyeR = clamp(r * 0.23, 4.4, 14.5);
      const eyeX = tier === 5 ? r * 0.82 : r * 0.5;
      const eyeY = tier === 5 ? -r * 0.48 : -r * 0.22;
      this.drawNaiwaEye(ctx, eyeX, eyeY, eyeR);

      // 锤头鲨/虎鲸神气眉弓
      if (tier >= 5) {
        ctx.strokeStyle = tier === 6 ? '#0F172A' : '#142942';
        ctx.lineWidth = Math.max(2.4, r * 0.055);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eyeX - eyeR * 0.9, eyeY - eyeR * 0.95);
        ctx.lineTo(eyeX + eyeR * 0.75, eyeY - eyeR * 0.55);
        ctx.stroke();
      }

      // 张嘴吞噬动画（锤头鲨/虎鲸露出可爱小白牙）
      if (ent.chompTimer > 0) {
        ctx.fillStyle = '#E11D48';
        ctx.strokeStyle = '#4D210B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(r * 0.78, r * 0.18, r * 0.24, r * 0.19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (tier >= 5) {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.moveTo(r * 0.64, r * 0.04); ctx.lineTo(r * 0.7, r * 0.15); ctx.lineTo(r * 0.76, r * 0.04);
          ctx.moveTo(r * 0.78, r * 0.04); ctx.lineTo(r * 0.84, r * 0.15); ctx.lineTo(r * 0.9, r * 0.04);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = '#5D441B';
        ctx.lineWidth = Math.max(1.6, r * 0.045);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.66, r * 0.12, r * 0.17, 0.22, Math.PI * 0.84);
        ctx.stroke();
      }

      ctx.restore();

      // ========== 6. 玩家头顶小光标 & 危险捕食者/刺豚头顶提示 ==========
      if (isPlayer) {
        ctx.save();
        ctx.fillStyle = '#FFE680';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ent.x, ent.y - r - 12);
        ctx.lineTo(ent.x - 6.5, ent.y - r - 22);
        ctx.lineTo(ent.x + 6.5, ent.y - r - 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (ent.chasing) {
        ctx.save();
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FB7185';
        ctx.fillText('⚠️ 锁定追击!', ent.x, ent.y - r - 16);
        ctx.restore();
      } else if (tier === 3 && ent.pufferState === 'warning') {
        ctx.save();
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FBBF24';
        ctx.fillText('⚠️ 即将鼓胀!', ent.x, ent.y - r - 14);
        ctx.restore();
      }
    }

    drawInkClouds(ctx) {
      for (let i = 0; i < this.inkClouds.length; i++) {
        const c = this.inkClouds[i];
        const alpha = clamp(c.life / c.maxLife, 0, 1) * 0.88;
        const grad = ctx.createRadialGradient(c.x, c.y, c.r * 0.15, c.x, c.y, c.r);
        grad.addColorStop(0, 'rgba(18, 10, 38, ' + alpha.toFixed(3) + ')');
        grad.addColorStop(0.62, 'rgba(34, 18, 66, ' + (alpha * 0.78).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(34, 18, 66, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.save();
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawFloatingTexts(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        const alpha = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.font = '900 ' + Math.round(18 * ft.scale) + 'px sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    // ==================== 主循环 ====================
    loop(now) {
      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      // 限制最大步长，切屏回来绝不瞬移或穿模
      const dt = clamp(rawDt, 0.001, 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  // 启动游戏
  global.addEventListener('DOMContentLoaded', () => {
    global.__naiwaOceanGame = new NaiwaOceanGame();
  });
})(window);
