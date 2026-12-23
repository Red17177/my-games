(function () {
  'use strict';

  const GAME_ID = 'naiwa-hook';
  const GRAVITY = 1080;
  const WORLD_FLOOR_Y = 760;
  const PX_PER_METER = 14;
  const MILESTONE_STEP_M = 250;
  const MAX_PARTICLES = 160;
  const MAX_FLOATING_TEXTS = 28;
  const MAX_TRAIL = 24;

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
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

  // 5 大无尽天穹秘境配色（每 300m 平滑切换）
  const BIOMES = [
    { name: '黄昏浮空岛', top: '#31266e', mid: '#9d4d88', bot: '#ffb585', cloud: 'rgba(255, 220, 200, 0.22)', grass: '#4ade80' },
    { name: '翠风浮云谷', top: '#0f3d5e', mid: '#1f7a8c', bot: '#a8e6cf', cloud: 'rgba(220, 255, 245, 0.22)', grass: '#34d399' },
    { name: '绯红夕照原', top: '#4a154b', mid: '#c83e4d', bot: '#ffbe76', cloud: 'rgba(255, 210, 170, 0.22)', grass: '#fbbf24' },
    { name: '星穹暗夜域', top: '#0b1026', mid: '#2b2d7a', bot: '#7c5dfa', cloud: 'rgba(196, 181, 253, 0.20)', grass: '#38bdf8' },
    { name: '极光深空带', top: '#041c2c', mid: '#0f5c6e', bot: '#5eead4', cloud: 'rgba(153, 246, 228, 0.20)', grass: '#a78bfa' }
  ];

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }
    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      } catch (_) {}
    }
    tone(freq, dur, type, vol, endFreq) {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
        g.gain.setValueAtTime(vol || 0.13, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    hook() { this.tone(480, 0.09, 'triangle', 0.13, 860); }
    release() { this.tone(360, 0.12, 'sine', 0.11, 580); }
    bounce() { this.tone(240, 0.16, 'triangle', 0.16, 740); }
    boost() { this.tone(520, 0.22, 'sawtooth', 0.12, 1280); }
    coin() { this.tone(920, 0.1, 'triangle', 0.11, 1360); }
    milestone() {
      this.tone(523, 0.12, 'triangle', 0.15);
      setTimeout(() => this.tone(659, 0.12, 'triangle', 0.15), 90);
      setTimeout(() => this.tone(880, 0.22, 'triangle', 0.17), 180);
    }
    hit() { this.tone(190, 0.26, 'sawtooth', 0.18, 55); }
    fall() { this.tone(280, 0.3, 'sawtooth', 0.15, 70); }
  }

  class HookGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.state = 'menu'; // menu | playing | paused | over
      this.rafId = null;
      this.elapsedTime = 0;
      this.distance = 0;
      this.bestDistance = 0;
      this.distScore = 0;
      this.bonusScore = 0;
      this.score = 0;
      this.coins = 0;
      this.combo = 1;
      this.bestCombo = 1;
      this.biomeIdx = 0;
      this.nextMilestoneM = MILESTONE_STEP_M;

      this.viewW = 1280;
      this.viewH = 720;
      this.dpr = 1;
      this.camX = 0;
      this.camY = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;

      this.holding = false;
      this.nextAnchorId = 0;
      this.nextChunkX = 280;
      this.chunkIndex = 0;

      this.anchors = [];
      this.trampolines = [];
      this.rings = [];
      this.stars = [];
      this.islands = [];
      this.hazards = [];
      this.milestones = [];
      this.particles = [];
      this.popups = [];
      this.trail = [];

      this.player = {
        x: 150, y: 260, vx: 380, vy: -120, r: 24,
        angle: 0, angVel: 0,
        hookedAnchor: null, ropeLen: 0,
        lastAnchorId: -1,
        scarfWave: 0,
        invulnTimer: 0
      };

      this.bgStars = Array.from({ length: 58 }, () => ({
        x: Math.random(), y: Math.random() * 0.62, r: 1 + Math.random() * 2.2, tw: Math.random() * 6.28
      }));

      this.dom = {
        hudStage: document.getElementById('hudStage'),
        hudScore: document.getElementById('hudScore'),
        hudCombo: document.getElementById('hudCombo'),
        progressFill: document.getElementById('progressFill'),
        tipBar: document.getElementById('tipBar'),
        btnPause: document.getElementById('btnPause'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRestart: document.getElementById('btnRestart'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        overModal: document.getElementById('overModal'),
        overBadge: document.getElementById('overBadge'),
        resScore: document.getElementById('resScore'),
        resStage: document.getElementById('resStage'),
        resCombo: document.getElementById('resCombo'),
        resCoins: document.getElementById('resCoins'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.resetWorld();
      this.bindUI();
      this.resize();
      this.updatePauseBtn();

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      if (!document.hidden) {
        this.startLoop();
      }
    }

    resetWorld() {
      this.elapsedTime = 0;
      this.distance = 0;
      this.distScore = 0;
      this.bonusScore = 0;
      this.score = 0;
      this.coins = 0;
      this.combo = 1;
      this.bestCombo = 1;
      this.biomeIdx = 0;
      this.nextMilestoneM = MILESTONE_STEP_M;
      this.nextAnchorId = 0;
      this.nextChunkX = 280;
      this.chunkIndex = 0;

      this.anchors = [];
      this.trampolines = [];
      this.rings = [];
      this.stars = [];
      this.islands = [];
      this.hazards = [];
      this.milestones = [];
      this.particles = [];
      this.popups = [];
      this.trail = [];

      // 起点浮空岛
      this.islands.push({ x: 140, y: 420, w: 170, h: 44, isStart: true });

      this.player.x = 150;
      this.player.y = 260;
      this.player.vx = 380;
      this.player.vy = -120;
      this.player.angle = 0;
      this.player.angVel = 0;
      this.player.hookedAnchor = null;
      this.player.lastAnchorId = -1;
      this.player.invulnTimer = 0;
      this.holding = false;

      this.camX = 0;
      this.camY = 0;

      this.ensureWorldAhead();
      this.updateHud();
    }

    // 无限程序化流式生成前方浮空锚环、弹簧床、加速环、星币、里程碑门与障碍
    ensureWorldAhead() {
      const targetX = this.player.x + Math.max(1600, this.viewW + 1200);
      while (this.nextChunkX < targetX) {
        this.spawnNextChunk();
      }
      // 清理镜头后方过期实体，保证无限奔跑零内存泄漏
      const cullX = this.camX - 520;
      if (this.anchors.length > 40) {
        this.anchors = this.anchors.filter((a) => a.x > cullX || a === this.player.hookedAnchor);
      }
      if (this.trampolines.length > 25) {
        this.trampolines = this.trampolines.filter((t) => t.x > cullX);
      }
      if (this.rings.length > 25) {
        this.rings = this.rings.filter((r) => r.x > cullX);
      }
      if (this.stars.length > 90) {
        this.stars = this.stars.filter((s) => !s.taken && s.x > cullX);
      }
      if (this.islands.length > 25) {
        this.islands = this.islands.filter((isl) => isl.x + isl.w > cullX);
      }
      if (this.hazards.length > 25) {
        this.hazards = this.hazards.filter((h) => h.x > cullX);
      }
      if (this.milestones.length > 8) {
        this.milestones = this.milestones.filter((m) => m.x > cullX);
      }
    }

    spawnNextChunk() {
      const i = this.chunkIndex++;
      const distM = Math.max(0, (this.nextChunkX - 150) / PX_PER_METER);
      // 随距离平滑递增难度（神庙逃亡节奏感）
      const diff = Math.min(1, distM / 1800);
      const baseGap = 248 + diff * 86;
      const x = this.nextChunkX;
      const ay = 108 + Math.sin(i * 1.38) * (54 + diff * 22) + (Math.random() - 0.5) * 32;

      this.anchors.push({
        id: this.nextAnchorId++,
        x,
        y: Math.max(62, Math.min(245, ay)),
        used: false
      });

      // 沿摆荡弧线放置星星金币
      const midX = x + baseGap * 0.48;
      const starArcY = ay + 148;
      for (let k = -1; k <= 1; k++) {
        this.stars.push({
          x: midX + k * 34,
          y: starArcY + Math.abs(k) * 14,
          taken: false
        });
      }

      // 交替生成弹簧床浮空岛 / 霓虹加速环
      if (i % 4 === 1) {
        const tx = x + baseGap * 0.42;
        const ty = 492 + (Math.random() - 0.5) * 44;
        this.trampolines.push({ x: tx, y: ty, w: 92, squash: 0 });
        this.islands.push({ x: tx, y: ty + 18, w: 128, h: 38 });
      } else if (i % 4 === 2 || (diff > 0.35 && i % 5 === 0)) {
        this.rings.push({
          x: x + baseGap * 0.52,
          y: Math.min(410, ay + 145),
          r: 44,
          used: false
        });
      }

      // 110m 之后开始出现漂浮棘刺水晶障碍（位置避开锚环正下方黄金摆荡区，保证可公平闪避）
      if (distM > 110 && i % 3 === 0) {
        const highVariant = (i % 6 === 0);
        const hx = x + baseGap * 0.52;
        const hy = highVariant ? Math.max(92, ay + 45) : Math.min(540, ay + 275);
        this.hazards.push({
          x: hx,
          baseY: hy,
          y: hy,
          r: 20 + diff * 5,
          amp: diff > 0.25 ? 24 + diff * 26 : 0,
          spd: 2.2 + diff * 1.4,
          phase: i * 1.7,
          rot: 0
        });
      }

      // 每 250m 生成一座霓虹里程碑加速门（冲过不中断节奏，直接暴冲加分）
      const nextMileX = 150 + this.nextMilestoneM * PX_PER_METER;
      if (x <= nextMileX && x + baseGap + 60 > nextMileX) {
        this.milestones.push({
          x: nextMileX,
          meters: this.nextMilestoneM,
          passed: false
        });
        this.nextMilestoneM += MILESTONE_STEP_M;
      }

      this.nextChunkX += baseGap + (Math.random() - 0.5) * 34;
    }

    updateHud() {
      const biome = BIOMES[this.biomeIdx % BIOMES.length];
      this.dom.hudStage.textContent = this.distance + ' m';
      this.dom.hudScore.textContent = String(this.score);
      this.dom.hudCombo.textContent = 'x' + this.combo;
      const segPct = ((this.distance % MILESTONE_STEP_M) / MILESTONE_STEP_M) * 100;
      this.dom.progressFill.style.width = segPct.toFixed(1) + '%';
      if (this.dom.tipBar && this.state === 'playing') {
        this.dom.tipBar.textContent = '🌌 当前秘境：' + biome.name + ' · 距离 ' + this.distance + 'm · 按住挂钩摆荡，松手飞跃！';
      }
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    updatePauseBtn() {
      if (!this.dom.btnPause) return;
      this.dom.btnPause.textContent = this.state === 'paused' ? '▶' : '⏸';
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.holding = false;
      this.stopLoop();
      this.render();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
      this.updatePauseBtn();
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.sfx.unlock();
      this.state = 'playing';
      this.holding = false;
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.updatePauseBtn();
      this.startLoop();
    }

    bindUI() {
      const startHold = () => {
        if (this.state !== 'playing') return;
        this.sfx.unlock();
        if (!this.holding) {
          this.holding = true;
          if (!this.player.hookedAnchor) {
            this.tryAttachHook();
          }
        }
      };
      const endHold = () => {
        if (!this.holding) return;
        this.holding = false;
        if (this.state !== 'playing') return;
        this.releaseHook();
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        startHold();
      });
      this.canvas.addEventListener('pointerup', endHold);
      this.canvas.addEventListener('pointercancel', endHold);
      this.canvas.addEventListener('lostpointercapture', endHold);

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.state === 'playing') {
            e.preventDefault();
            this.pauseGame();
          } else if (this.state === 'paused') {
            e.preventDefault();
            this.resumeGame();
          }
          return;
        }
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          if (this.state === 'playing') {
            e.preventDefault();
            startHold();
          }
        } else if (e.code === 'KeyR' && this.state !== 'menu') {
          this.startNewRun();
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          endHold();
        }
      });
      window.addEventListener('blur', () => {
        if (this.state === 'playing') {
          this.pauseGame();
        } else {
          this.holding = false;
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.state === 'playing') {
            this.pauseGame();
          } else {
            this.holding = false;
            this.stopLoop();
          }
        } else if (this.state === 'menu' || this.state === 'over') {
          this.startLoop();
        }
      });

      const openLb = () => {
        if (this.state === 'playing') this.pauseGame();
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        });
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      }
      if (this.dom.btnPauseRestart) {
        this.dom.btnPauseRestart.addEventListener('click', () => this.startNewRun());
      }
      this.dom.btnLeaderboard.addEventListener('click', openLb);
      this.dom.btnStartBoard.addEventListener('click', openLb);
      this.dom.btnOverBoard.addEventListener('click', openLb);

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
      });
      this.dom.btnRestart.addEventListener('click', () => this.startNewRun());
      this.dom.btnStart.addEventListener('click', () => this.startNewRun());
      this.dom.btnAgain.addEventListener('click', () => this.startNewRun());
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = Math.max(320, rect.width);
      this.viewH = Math.max(240, rect.height);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      if (this.state === 'paused') this.render();
    }

    startNewRun() {
      this.sfx.unlock();
      this.resetWorld();
      this.state = 'playing';
      this.dom.startModal.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
      this.updatePauseBtn();
      this.startLoop();
    }

    tryAttachHook() {
      const p = this.player;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dx > -75 && dx < 430 && dist < 480) {
          const metric = dist + (dx < 0 ? 130 : 0);
          if (metric < bestScore) {
            bestScore = metric;
            best = a;
          }
        }
      }
      if (best) {
        p.hookedAnchor = best;
        p.ropeLen = Math.max(85, Math.min(285, Math.hypot(p.x - best.x, p.y - best.y)));
        if (best.id !== p.lastAnchorId) {
          p.lastAnchorId = best.id;
          best.used = true;
          this.combo += 1;
          if (this.combo > this.bestCombo) this.bestCombo = this.combo;
          const pts = 50 * Math.min(12, this.combo);
          this.bonusScore += pts;
          this.spawnPopup(best.x, best.y - 26, '连荡 x' + this.combo + ' +' + pts, '#67e8f9');
        }
        this.sfx.hook();
        this.spawnBurst(best.x, best.y, '#fde047', 10);
      }
    }

    releaseHook() {
      const p = this.player;
      if (!p.hookedAnchor) return;
      p.hookedAnchor = null;
      if (p.vx > 80) {
        p.vx *= 1.13;
        p.vy = Math.min(p.vy - 68, -95);
      }
      p.angVel = p.vx > 0 ? 8.5 : -6.5;
      this.sfx.release();
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 230;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 2.5 + Math.random() * 4.5,
          color,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75
        });
      }
      if (this.particles.length > MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length - MAX_PARTICLES);
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fde047', life: 1.0, maxLife: 1.0 });
      if (this.popups.length > MAX_FLOATING_TEXTS) {
        this.popups.splice(0, this.popups.length - MAX_FLOATING_TEXTS);
      }
    }

    endRun(reason) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.holding = false;
      this.player.hookedAnchor = null;
      if (reason === 'hazard') {
        this.sfx.hit();
        this.dom.overBadge.textContent = '💥 撞上空中棘刺水晶啦！';
      } else {
        this.sfx.fall();
        this.dom.overBadge.textContent = '☁️ 掉下浮空云海啦！';
      }

      if (this.distance > this.bestDistance) this.bestDistance = this.distance;
      this.dom.resScore.textContent = this.score.toLocaleString();
      this.dom.resStage.textContent = this.distance + ' m';
      this.dom.resCombo.textContent = 'x' + this.bestCombo;
      this.dom.resCoins.textContent = String(this.coins);
      this.dom.naigaiBanner.classList.add('hidden');

      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (submitFn) {
        try {
          const res = submitFn.call(store, GAME_ID, this.score, {
            distance: this.distance,
            bestCombo: this.bestCombo,
            coins: this.coins
          });
          const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }
      this.dom.overModal.classList.remove('hidden');
    }

    update(dt) {
      this.elapsedTime += dt;
      const p = this.player;
      p.scarfWave += dt * 11;
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 44 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') return;

      if (this.holding && !p.hookedAnchor) {
        this.tryAttachHook();
      }

      // 随距离略微提升前向巡航动能上限，越跑越爽
      const speedCap = 1080 + Math.min(360, this.distance * 0.25);

      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.hookedAnchor) {
        const a = p.hookedAnchor;
        const dx = p.x - a.x;
        const dy = p.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > p.ropeLen) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.x = a.x + nx * p.ropeLen;
          p.y = a.y + ny * p.ropeLen;
          const radialVel = p.vx * nx + p.vy * ny;
          if (radialVel > 0) {
            p.vx -= radialVel * nx;
            p.vy -= radialVel * ny;
          }
          const tx = -ny;
          const ty = nx;
          const tangSpeed = p.vx * tx + p.vy * ty;
          const dir = Math.abs(tangSpeed) > 15 ? (tangSpeed >= 0 ? 1 : -1) : (tx >= 0 ? 1 : -1);
          const pump = 225 + Math.min(95, this.distance * 0.06);
          p.vx += tx * dir * pump * dt;
          p.vy += ty * dir * pump * dt;
        }
        if (p.ropeLen > 142) p.ropeLen -= 46 * dt;
        p.angle = Math.atan2(p.vy, Math.max(120, p.vx)) * 0.55;
        p.angVel = 0;
      } else {
        p.angle += p.angVel * dt;
      }

      const spd = Math.hypot(p.vx, p.vy);
      if (spd > speedCap) {
        p.vx = (p.vx / spd) * speedCap;
        p.vy = (p.vy / spd) * speedCap;
      }

      // 距离与秘境推进
      const newDist = Math.max(this.distance, Math.floor((p.x - 150) / PX_PER_METER));
      if (newDist > this.distance) {
        this.distance = newDist;
        this.distScore = this.distance * 4;
      }
      this.score = this.distScore + this.bonusScore;

      const newBiome = Math.floor(this.distance / 300) % BIOMES.length;
      if (newBiome !== this.biomeIdx) {
        this.biomeIdx = newBiome;
        this.spawnPopup(p.x + 80, p.y - 52, '✨ 进入「' + BIOMES[this.biomeIdx].name + '」', '#fde047');
      }

      this.trail.push({ x: p.x, y: p.y });
      if (this.trail.length > MAX_TRAIL) {
        this.trail.splice(0, this.trail.length - MAX_TRAIL);
      }

      // 起点浮空岛安全弹射垫
      const startIsl = this.islands[0];
      if (startIsl && startIsl.isStart && p.vy > 0 && Math.abs(p.x - startIsl.x) < startIsl.w * 0.55 && Math.abs((p.y + p.r) - startIsl.y) < 22) {
        p.y = startIsl.y - p.r;
        p.vy = -540;
        p.vx = Math.max(p.vx, 360);
        p.angVel = 5;
        this.sfx.bounce();
        this.spawnBurst(p.x, startIsl.y, '#4ade80', 8);
      }

      // 弹簧床反弹
      for (let i = 0; i < this.trampolines.length; i++) {
        const tr = this.trampolines[i];
        if (tr.squash > 0) tr.squash = Math.max(0, tr.squash - dt * 5);
        if (p.vy > 0 && Math.abs(p.x - tr.x) < tr.w * 0.55 && Math.abs((p.y + p.r) - tr.y) < 22) {
          p.y = tr.y - p.r;
          p.vy = -790;
          p.vx = Math.max(p.vx, 450);
          p.hookedAnchor = null;
          p.angVel = 10;
          tr.squash = 1;
          this.bonusScore += 180;
          this.sfx.bounce();
          this.spawnBurst(tr.x, tr.y, '#ff6b6b', 14);
          this.spawnPopup(tr.x, tr.y - 36, '🍄 超级弹射 +180', '#ff8787');
        }
      }

      // 霓虹加速环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        if (rg.used) continue;
        if (Math.hypot(p.x - rg.x, p.y - rg.y) < rg.r + p.r) {
          rg.used = true;
          p.vx = Math.max(p.vx + 250, 720);
          p.vy = Math.min(p.vy, -240);
          p.invulnTimer = Math.max(p.invulnTimer, 0.9);
          this.bonusScore += 250;
          this.sfx.boost();
          this.spawnBurst(rg.x, rg.y, '#38bdf8', 18);
          this.spawnPopup(rg.x, rg.y - 30, '⚡ 穿环暴冲 +250', '#38bdf8');
        }
      }

      // 星星金币
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        if (st.taken) continue;
        if (Math.hypot(p.x - st.x, p.y - st.y) < p.r + 20) {
          st.taken = true;
          this.coins += 1;
          this.bonusScore += 50;
          this.sfx.coin();
          this.spawnBurst(st.x, st.y, '#fde047', 6);
        }
      }

      // 漂浮棘刺障碍更新与碰撞
      const nowSec = this.elapsedTime;
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        h.rot += dt * 1.9;
        h.y = h.baseY + Math.sin(nowSec * h.spd + h.phase) * h.amp;
        if (p.invulnTimer <= 0 && Math.hypot(p.x - h.x, p.y - h.y) < p.r + h.r - 6) {
          this.shakeTime = 0.25;
          this.shakeMag = 10;
          this.spawnBurst(p.x, p.y, '#fb7185', 22);
          this.endRun('hazard');
          return;
        }
      }

      // 冲过 250m 里程碑加速门（无缝持续奔跑，不切关不停顿！）
      for (let i = 0; i < this.milestones.length; i++) {
        const ms = this.milestones[i];
        if (!ms.passed && p.x >= ms.x) {
          ms.passed = true;
          const bonus = 300 + Math.floor(ms.meters / MILESTONE_STEP_M) * 100;
          this.bonusScore += bonus;
          p.vx = Math.max(p.vx + 160, 680);
          p.invulnTimer = Math.max(p.invulnTimer, 1.2);
          this.sfx.milestone();
          this.spawnBurst(ms.x, p.y, '#4ade80', 26);
          this.spawnPopup(ms.x, p.y - 44, '🏁 突破 ' + ms.meters + 'm +' + bonus + '！', '#4ade80');
        }
      }

      // 掉落深渊
      if (p.y > WORLD_FLOOR_Y) {
        this.endRun('fall');
        return;
      }

      // 动态流式生成前方世界
      this.ensureWorldAhead();

      // 平滑镜头
      const targetCamX = p.x - this.viewW * 0.28;
      const targetCamY = Math.max(-140, Math.min(140, p.y - this.viewH * 0.48));
      this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8.5);
      this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5);

      this.updateHud();
    }

    // 还原正版三视图梨形奶蛙 + 飘动青色围巾
    drawNaiwa(ctx) {
      const p = this.player;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const r = p.r;

      // 暴冲无敌残影光环
      if (p.invulnTimer > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 飘动青色围巾尾巴
      const wv = Math.sin(p.scarfWave) * 8;
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -5);
      ctx.quadraticCurveTo(-r * 1.85, -15 + wv, -r * 2.55, -4 - wv * 0.6);
      ctx.quadraticCurveTo(-r * 1.65, 8 + wv * 0.5, -r * 0.55, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 短腿与深褐蹼足
      ctx.fillStyle = '#534538';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, r * 1.05, r * 0.24, r * 0.13, -0.25, 0, Math.PI * 2);
      ctx.ellipse(r * 0.42, r * 1.05, r * 0.24, r * 0.13, 0.25, 0, Math.PI * 2);
      ctx.fill();

      // 正版保龄球梨形暖黄软陶躯干
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.6, 3, 0, 2, r * 1.35);
      grad.addColorStop(0, '#fff08a');
      grad.addColorStop(0.42, '#f8d452');
      grad.addColorStop(0.85, '#e8a825');
      grad.addColorStop(1, '#cf8915');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#6b4d22';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.18);
      ctx.bezierCurveTo(r * 0.45, -r * 1.18, r * 0.64, -r * 0.68, r * 0.72, -r * 0.22);
      ctx.bezierCurveTo(r * 1.04, r * 0.18, r * 1.02, r * 0.78, r * 0.56, r * 0.96);
      ctx.bezierCurveTo(r * 0.25, r * 1.06, -r * 0.25, r * 1.06, -r * 0.56, r * 0.96);
      ctx.bezierCurveTo(-r * 1.02, r * 0.78, -r * 1.04, r * 0.18, -r * 0.72, -r * 0.22);
      ctx.bezierCurveTo(-r * 0.64, -r * 0.68, -r * 0.45, -r * 1.18, 0, -r * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 饱满奶白大圆肚
      ctx.fillStyle = '#fbf5e6';
      ctx.beginPath();
      ctx.ellipse(2, r * 0.36, r * 0.66, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // 两侧深褐指尖小手
      ctx.fillStyle = '#4e4337';
      ctx.beginPath();
      ctx.ellipse(-r * 0.82, r * 0.38, r * 0.16, r * 0.22, 0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.82, r * 0.38, r * 0.16, r * 0.22, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // 青色围巾领口
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 1.8;
      drawRoundedRectPath(ctx, -r * 0.66, -r * 0.28, r * 1.32, 7.5, 4);
      ctx.fill();
      ctx.stroke();

      // 正版宽距橄榄绿眼圈大眼
      [-5.8, 7.2].forEach((ex) => {
        ctx.fillStyle = '#739448';
        ctx.beginPath();
        ctx.ellipse(ex, -r * 0.72, 4.2, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#151915';
        ctx.beginPath();
        ctx.ellipse(ex + 0.5, -r * 0.72, 2.6, 2.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 0.6, -r * 0.78, 1.1, 0, Math.PI * 2);
        ctx.fill();
      });

      // 呆萌小平笑嘴
      ctx.strokeStyle = '#5d441b';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -r * 0.45);
      ctx.quadraticCurveTo(1, -r * 0.38, 6, -r * 0.45);
      ctx.stroke();

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const biome = BIOMES[this.biomeIdx % BIOMES.length];
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 动态秘境天空渐变
      const sky = ctx.createLinearGradient(0, 0, 0, this.viewH);
      sky.addColorStop(0, biome.top);
      sky.addColorStop(0.52, biome.mid);
      sky.addColorStop(1, biome.bot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // 闪烁星点
      const now = this.elapsedTime * 2;
      ctx.fillStyle = '#fff9db';
      for (let i = 0; i < this.bgStars.length; i++) {
        const s = this.bgStars[i];
        ctx.globalAlpha = 0.35 + 0.55 * Math.sin(now + s.tw);
        ctx.beginPath();
        ctx.arc(s.x * this.viewW, s.y * this.viewH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 底部双层柔和视差云海
      for (let layer = 0; layer < 2; layer++) {
        ctx.globalAlpha = layer === 0 ? 0.55 : 0.9;
        ctx.fillStyle = biome.cloud;
        const speed = layer === 0 ? 0.11 : 0.2;
        const baseOff = layer === 0 ? 44 : 10;
        const step = layer === 0 ? 250 : 210;
        for (let i = 0; i < 9; i++) {
          const cx = ((i * step - this.camX * speed) % (this.viewW + 340) + (this.viewW + 340)) % (this.viewW + 340) - 170;
          const r = (layer === 0 ? 94 : 84) + (i % 3) * 16;
          ctx.beginPath();
          ctx.arc(cx, this.viewH - baseOff, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      let sx = 0, sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
      }

      ctx.save();
      ctx.translate(-this.camX + sx, -this.camY + sy);

      // 浮空岛（分层软陶岩体 + 苔藓草皮 + 垂藤 + 底部阴影）
      for (let i = 0; i < this.islands.length; i++) {
        const isl = this.islands[i];
        const hw = isl.w * 0.5;
        const depth = isl.h * 1.48;
        ctx.save();
        // 岩体主体渐变
        const rockGrad = ctx.createLinearGradient(isl.x, isl.y, isl.x, isl.y + depth);
        rockGrad.addColorStop(0, '#9c715e');
        rockGrad.addColorStop(0.55, '#765245');
        rockGrad.addColorStop(1, '#4b312a');
        ctx.fillStyle = rockGrad;
        ctx.strokeStyle = '#3b241e';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(isl.x - hw, isl.y + 4);
        ctx.lineTo(isl.x + hw, isl.y + 4);
        ctx.lineTo(isl.x + hw * 0.72, isl.y + depth * 0.62);
        ctx.lineTo(isl.x + hw * 0.24, isl.y + depth);
        ctx.lineTo(isl.x - hw * 0.08, isl.y + depth * 0.86);
        ctx.lineTo(isl.x - hw * 0.42, isl.y + depth * 0.96);
        ctx.lineTo(isl.x - hw * 0.78, isl.y + depth * 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 右侧亮面岩块折面
        ctx.fillStyle = 'rgba(255, 224, 194, 0.14)';
        ctx.beginPath();
        ctx.moveTo(isl.x, isl.y + 8);
        ctx.lineTo(isl.x + hw * 0.9, isl.y + 8);
        ctx.lineTo(isl.x + hw * 0.64, isl.y + depth * 0.58);
        ctx.lineTo(isl.x + hw * 0.2, isl.y + depth * 0.88);
        ctx.closePath();
        ctx.fill();

        // 垂挂小藤蔓
        ctx.strokeStyle = biome.grass;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(isl.x - hw * 0.62, isl.y + 8);
        ctx.quadraticCurveTo(isl.x - hw * 0.66, isl.y + 24, isl.x - hw * 0.58, isl.y + 36);
        ctx.moveTo(isl.x + hw * 0.55, isl.y + 8);
        ctx.quadraticCurveTo(isl.x + hw * 0.59, isl.y + 20, isl.x + hw * 0.51, isl.y + 31);
        ctx.stroke();

        // 顶部厚实草皮垫层与高光
        ctx.fillStyle = biome.grass;
        ctx.strokeStyle = 'rgba(20, 40, 26, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(isl.x, isl.y + 1, hw * 1.04, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.ellipse(isl.x - hw * 0.14, isl.y - 4, hw * 0.64, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 草坪上的小圆石头
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(isl.x + hw * 0.42, isl.y - 2, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 无尽里程碑加速门（250m / 500m / 750m...）
      for (let i = 0; i < this.milestones.length; i++) {
        const ms = this.milestones[i];
        ctx.save();
        ctx.strokeStyle = ms.passed ? 'rgba(74, 222, 128, 0.35)' : 'rgba(74, 222, 128, 0.85)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(ms.x, -40);
        ctx.lineTo(ms.x, WORLD_FLOOR_Y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = ms.passed ? 'rgba(15, 23, 42, 0.5)' : 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.5;
        drawRoundedRectPath(ctx, ms.x - 46, 52, 92, 32, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.font = '900 15px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ms.meters + ' m', ms.x, 68);
        ctx.restore();
      }

      // 弹簧床
      for (let i = 0; i < this.trampolines.length; i++) {
        const tr = this.trampolines[i];
        const sq = tr.squash * 7;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tr.x - 16, tr.y + sq);
        ctx.lineTo(tr.x + 16, tr.y + 10);
        ctx.lineTo(tr.x - 16, tr.y + 18);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        drawRoundedRectPath(ctx, tr.x - tr.w * 0.5, tr.y - 7 + sq, tr.w, 14, 7);
        ctx.fill();
        ctx.stroke();
      }

      // 霓虹加速环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        ctx.save();
        ctx.translate(rg.x, rg.y);
        ctx.strokeStyle = rg.used ? 'rgba(148,163,184,0.45)' : '#38bdf8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, rg.r, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (!rg.used) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(0, 0, 10, rg.r - 8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 漂浮棘刺水晶障碍
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, h.r + 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f43f5e';
        ctx.strokeStyle = '#ffe4e6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const spikes = 8;
        for (let k = 0; k < spikes * 2; k++) {
          const rad = k % 2 === 0 ? h.r : h.r * 0.52;
          const ang = (k * Math.PI) / spikes;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#881337';
        ctx.beginPath();
        ctx.arc(0, 0, h.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 星星金币
      const bob = Math.sin(now * 3) * 4;
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        if (st.taken) continue;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(st.x, st.y + bob, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 金色锚环（发光晕 + 金属倒角圈 + 中心星核）
      const ringPulse = Math.sin(now * 3.5) * 3;
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        const isHooked = this.player.hookedAnchor === a;
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.fillStyle = isHooked ? 'rgba(253, 224, 71, 0.34)' : (a.used ? 'rgba(103, 232, 249, 0.16)' : 'rgba(253, 224, 71, 0.16)');
        ctx.beginPath();
        ctx.arc(0, 0, (isHooked ? 30 : 21) + ringPulse * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isHooked ? '#ffffff' : (a.used ? '#22d3ee' : '#f59e0b');
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = isHooked ? '#fef08a' : (a.used ? '#a5f3fc' : '#fef08a');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14, -Math.PI * 0.85, Math.PI * 0.15);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isHooked ? '#fef08a' : (a.used ? '#67e8f9' : '#fde047');
        ctx.beginPath();
        ctx.arc(-1.5, -1.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 飞行星光拖尾
      if (this.trail.length > 2) {
        ctx.beginPath();
        for (let i = 0; i < this.trail.length; i++) {
          const pt = this.trail[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = 'rgba(255, 248, 214, 0.55)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 飞索绳线
      if (this.player.hookedAnchor) {
        const a = this.player.hookedAnchor;
        ctx.strokeStyle = '#fff8d6';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(this.player.x, this.player.y);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
      }

      // 主角奶蛙
      this.drawNaiwa(ctx);

      // 粒子与飘字
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = 0; i < this.popups.length; i++) {
        const pp = this.popups[i];
        ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
        ctx.font = '900 17px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(15,23,42,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      ctx.restore();
    }

    loop(now) {
      this.rafId = null;
      if (this.state === 'paused' || document.hidden) return;
      const dt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      if (this.state !== 'paused' && !document.hidden) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new HookGame();
  });
})();
