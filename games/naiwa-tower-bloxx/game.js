(function (global) {
  'use strict';

  const GAME_ID = 'naiwa-tower-bloxx';
  const LOCAL_BEST_KEY = 'naiwa_tower_bloxx_best_v1';

  // ==================== 物理与数值常量 ====================
  const VIEW_H = 760;
  const BLOCK_W = 114;
  const BLOCK_H = 68;
  const BASE_W = 152;
  const BASE_H = 56;
  const ROPE_LEN = 126;
  const CRANE_PIVOT_OFFSET_Y = 470;
  const GRAVITY = 1850;
  const PERFECT_THRESHOLD = 0.08;   // ≤ 8% 宽触发 PERFECT
  const SAFE_THRESHOLD = 0.42;      // ≤ 42% 宽站稳，> 42% 滑落倾覆
  const MAX_HEARTS = 3;
  const MAX_DT = 0.05;
  const MAX_PARTICLES = 200;
  const MAX_FLOATING_TEXTS = 32;
  const MAX_SHOOTING_STARS = 12;

  // 4 大高度区域定义（每 10 层切换）
  const ZONES = [
    { id: 0, name: '阳光玩具城', icon: '🏙️', skyTop: [70, 174, 250], skyMid: [158, 224, 255], skyBot: [255, 245, 218], themeColor: '#46aefa', windowGlow: 0.08 },
    { id: 1, name: '软绵云端', icon: '☁️', skyTop: [46, 132, 236], skyMid: [122, 200, 255], skyBot: [232, 247, 255], themeColor: '#2e84ec', windowGlow: 0.22 },
    { id: 2, name: '蜜桃夕阳', icon: '🌅', skyTop: [68, 48, 122], skyMid: [224, 114, 96], skyBot: [255, 212, 134], themeColor: '#44307a', windowGlow: 0.78 },
    { id: 3, name: '璀璨星空', icon: '🌌', skyTop: [10, 15, 44], skyMid: [22, 36, 86], skyBot: [46, 62, 126], themeColor: '#0a0f2c', windowGlow: 1.0 }
  ];

  const EXPRESSIONS = ['smile', 'happy', 'curious', 'wink', 'cheerful', 'blush'];
  const BALCONY_TYPES = ['none', 'flower_left', 'awning_right', 'rail_left', 'flower_right', 'awning_left'];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpColor(c1, c2, t) {
    return 'rgb(' + Math.round(lerp(c1[0], c2[0], t)) + ',' + Math.round(lerp(c1[1], c2[1], t)) + ',' + Math.round(lerp(c1[2], c2[2], t)) + ')';
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ==================== Web Audio 合成音效 ====================
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (AC) {
          try { this.ctx = new AC(); } catch (_) { return null; }
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playRelease() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    playLand(isPerfect, combo) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(isPerfect ? 175 : 145, now);
      thud.frequency.exponentialRampToValueAtTime(64, now + 0.13);
      thudGain.gain.setValueAtTime(0.22, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      thud.connect(thudGain).connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.15);

      if (!isPerfect) {
        const pop = ctx.createOscillator();
        const popGain = ctx.createGain();
        pop.type = 'triangle';
        pop.frequency.setValueAtTime(392, now + 0.01);
        pop.frequency.exponentialRampToValueAtTime(440, now + 0.09);
        popGain.gain.setValueAtTime(0.1, now + 0.01);
        popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        pop.connect(popGain).connect(ctx.destination);
        pop.start(now + 0.01);
        pop.stop(now + 0.13);
        return;
      }

      // PERFECT 完美对齐：五声音阶递增和弦 + 奶蛙欢呼音
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const root = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
      [root, root * 1.25, root * 1.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        const t0 = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.13 - i * 0.02, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      });

      const cheer = ctx.createOscillator();
      const cheerGain = ctx.createGain();
      cheer.type = 'sine';
      cheer.frequency.setValueAtTime(root * 0.9, now + 0.07);
      cheer.frequency.exponentialRampToValueAtTime(root * 1.65, now + 0.2);
      cheerGain.gain.setValueAtTime(0.075, now + 0.07);
      cheerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      cheer.connect(cheerGain).connect(ctx.destination);
      cheer.start(now + 0.07);
      cheer.stop(now + 0.25);
    }

    playTopple() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.36);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }

    playZoneUp() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.075;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }

    playGameOver() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 493.88, 440, 392].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.11;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
  }

  // ==================== 游戏主类 ====================
  class NaiwaTowerBloxx {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundEngine();

      this.dom = {
        hudScore: document.getElementById('hudScore'),
        hudFloorBadge: document.getElementById('hudFloorBadge'),
        hudZoneIcon: document.getElementById('hudZoneIcon'),
        hudZoneName: document.getElementById('hudZoneName'),
        hudHearts: document.getElementById('hudHearts'),
        hudComboBadge: document.getElementById('hudComboBadge'),
        hudComboText: document.getElementById('hudComboText'),
        windIndicator: document.getElementById('windIndicator'),
        windArrow: document.getElementById('windArrow'),
        windText: document.getElementById('windText'),
        gameToast: document.getElementById('gameToast'),
        gameToastIcon: document.getElementById('gameToastIcon'),
        gameToastText: document.getElementById('gameToastText'),
        startOverlay: document.getElementById('startOverlay'),
        startBestVal: document.getElementById('startBestVal'),
        pauseOverlay: document.getElementById('pauseOverlay'),
        gameOverModal: document.getElementById('gameOverModal'),
        overZoneBadge: document.getElementById('overZoneBadge'),
        newRecordBadge: document.getElementById('newRecordBadge'),
        overTitle: document.getElementById('overTitle'),
        overSummary: document.getElementById('overSummary'),
        finalScore: document.getElementById('finalScore'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        finalFloors: document.getElementById('finalFloors'),
        finalPerfects: document.getElementById('finalPerfects'),
        finalMaxCombo: document.getElementById('finalMaxCombo'),
        finalBest: document.getElementById('finalBest'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        btnPlayAgain: document.getElementById('btnPlayAgain'),
        btnOverBoard: document.getElementById('btnOverBoard'),
        btnHudBoard: document.getElementById('btnHudBoard'),
        btnMute: document.getElementById('btnMute'),
        btnRestart: document.getElementById('btnRestart'),
        btnResume: document.getElementById('btnResume')
      };

      this.dpr = 1;
      this.viewW = 480;
      this.viewH = 800;
      this.scale = 1;
      this.centerX = 240;
      this.groundScreenY = 670;

      this.state = 'title';
      this.bestScore = this.loadBestScore();
      this.lastTime = 0;
      this.inputGuardUntil = 0;
      this.time = 0;

      this.stars = this.createStars(75);
      this.shootingStars = [];
      this.clouds = this.createClouds(11);
      this.skyVisitors = [];
      this.visitorCooldown = 2.0;

      this.resetRunState();
      this.syncBestUI();
      this.resize();
      this.bindEvents();

      this.rafId = 0;
      this.startLoop();
    }

    loadBestScore() {
      let best = 0;
      try {
        const saved = Number(localStorage.getItem(LOCAL_BEST_KEY) || '0');
        if (Number.isFinite(saved) && saved > 0) best = Math.floor(saved);
      } catch (_) {}
      try {
        if (global.PlayroomStore && typeof global.PlayroomStore.getPlayerBest === 'function') {
          const pb = global.PlayroomStore.getPlayerBest(GAME_ID);
          if (pb && Number.isFinite(pb.score) && pb.score > best) best = Math.floor(pb.score);
        }
      } catch (_) {}
      return best;
    }

    saveBestScore(score) {
      if (score > this.bestScore) {
        this.bestScore = score;
        try { localStorage.setItem(LOCAL_BEST_KEY, String(this.bestScore)); } catch (_) {}
        return true;
      }
      return false;
    }

    syncBestUI() {
      this.dom.startBestVal.textContent = this.bestScore.toLocaleString();
      this.dom.finalBest.textContent = this.bestScore.toLocaleString();
    }

    createStars(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({ nx: Math.random(), ny: Math.random(), r: 0.9 + Math.random() * 1.9, phase: Math.random() * Math.PI * 2, speed: 1.2 + Math.random() * 2.4 });
      }
      return list;
    }

    createClouds(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: (Math.random() - 0.5) * 900,
          y: 160 + i * 195 + Math.random() * 90,
          scale: 0.72 + Math.random() * 0.65,
          speed: (Math.random() < 0.5 ? 1 : -1) * (8 + Math.random() * 14),
          isNaiwaCloud: i % 3 === 1
        });
      }
      return list;
    }

    resetRunState() {
      this.score = 0;
      this.floors = 0;
      this.perfects = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.hearts = MAX_HEARTS;
      this.currentZone = 0;

      this.tower = [];
      this.comOffset = 0;
      this.swayPhase = 0;
      this.swayPx = 0;
      this.cheerTimer = 0;

      this.cameraY = 0;
      this.targetCameraY = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.perfectFlash = 0;

      this.swingPhase = 0;
      this.swingSpeed = 1.65;
      this.swingAmp = 0.44;
      this.hookBlock = this.createNextBlockSpec(1);
      this.falling = null;
      this.toppling = [];
      this.respawnTimer = 0;
      this.gameOverDelay = 0;

      this.wind = { phase: 'calm', dir: 1, strength: 0, targetStrength: 0, timer: 0, nextWindFloor: 12 };
      this.windStreaks = [];
      this.particles = [];
      this.floatingTexts = [];
      this.toastTimer = 0;

      this.updateHUD();
      this.updateWindHUD();
      this.dom.gameToast.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
    }

    createNextBlockSpec(floorNum) {
      return {
        floor: floorNum,
        expression: EXPRESSIONS[(floorNum * 7 + Math.floor(Math.random() * 3)) % EXPRESSIONS.length],
        balcony: floorNum === 1 ? 'none' : BALCONY_TYPES[(floorNum * 3 + Math.floor(Math.random() * 2)) % BALCONY_TYPES.length],
        blinkTimer: 1.5 + Math.random() * 3.0,
        squash: 0,
        goldenGlow: 0,
        offsetX: 0,
        worldY: 0,
        renderX: 0,
        renderTilt: 0,
        hasRoofSign: floorNum % 10 === 0
      };
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.viewW = Math.max(300, Math.floor(rect.width));
      this.viewH = Math.max(400, Math.floor(rect.height));
      this.dpr = Math.min(2, global.devicePixelRatio || 1);

      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.scale = Math.min(this.viewH / VIEW_H, this.viewW / 410);
      this.centerX = this.viewW * 0.5;
      this.groundScreenY = this.viewH * 0.85;
    }

    worldToScreenX(wx) { return this.centerX + wx * this.scale; }
    worldToScreenY(wy) { return this.groundScreenY - (wy - this.cameraY) * this.scale; }

    // ==================== 事件绑定与切屏保护 ====================
    bindEvents() {
      global.addEventListener('resize', () => this.resize());

      const triggerPauseGuard = () => {
        this.lastTime = 0;
        this.inputGuardUntil = performance.now() + 280;
        if (this.state === 'playing') {
          this.state = 'paused';
          this.dom.pauseOverlay.classList.remove('hidden');
        }
      };

      global.addEventListener('blur', triggerPauseGuard);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          triggerPauseGuard();
          this.stopLoop();
        } else {
          this.lastTime = 0;
          this.inputGuardUntil = performance.now() + 280;
          this.startLoop();
        }
      });

      this.dom.btnStart.addEventListener('click', () => this.startGame());
      this.dom.btnPlayAgain.addEventListener('click', () => this.startGame());
      this.dom.btnRestart.addEventListener('click', (e) => { e.stopPropagation(); this.startGame(); });
      this.dom.btnResume.addEventListener('click', (e) => { e.stopPropagation(); this.resumeGame(); });

      const openBoard = (e) => { if (e) e.stopPropagation(); this.openLeaderboard(); };
      this.dom.btnStartBoard.addEventListener('click', openBoard);
      this.dom.btnOverBoard.addEventListener('click', openBoard);
      this.dom.btnHudBoard.addEventListener('click', openBoard);
      this.dom.btnMute.addEventListener('click', (e) => { e.stopPropagation(); this.toggleMute(); });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        this.handleDropInput();
      });

      global.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (e.code === 'Space' || e.code === 'ArrowDown') {
          e.preventDefault();
          if (this.state === 'title') this.startGame();
          else if (this.state === 'paused') this.resumeGame();
          else if (this.state === 'playing') this.handleDropInput();
        } else if (e.code === 'KeyM') {
          this.toggleMute();
        } else if (e.code === 'KeyR' && (this.state === 'playing' || this.state === 'gameover')) {
          this.startGame();
        }
      });
    }

    toggleMute() {
      this.sfx.muted = !this.sfx.muted;
      this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
      this.dom.btnMute.setAttribute('aria-pressed', String(this.sfx.muted));
    }

    openLeaderboard() {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        try { global.PlayroomStore.openModal(GAME_ID); return; } catch (_) {}
      }
      this.showToast('🏆', '当前历史最高分：' + this.bestScore.toLocaleString());
    }

    startGame() {
      this.sfx.ensure();
      this.resetRunState();
      this.state = 'playing';
      this.lastTime = 0;
      this.inputGuardUntil = performance.now() + 180;
      this.dom.startOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.gameOverModal.classList.add('hidden');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.lastTime = 0;
      this.inputGuardUntil = performance.now() + 260;
      this.dom.pauseOverlay.classList.add('hidden');
    }

    // ==================== 核心落楼与物理计算 ====================
    getCraneState() {
      const pivotX = 0;
      const pivotY = this.cameraY + CRANE_PIVOT_OFFSET_Y;
      const angle = this.swingAmp * Math.sin(this.swingPhase);
      const omega = this.swingAmp * this.swingSpeed * Math.cos(this.swingPhase);
      const hookX = pivotX + Math.sin(angle) * ROPE_LEN;
      const hookY = pivotY - Math.cos(angle) * ROPE_LEN;
      const blockCenterX = hookX;
      const blockBottomY = hookY - BLOCK_H - 8;
      const vx = Math.cos(angle) * ROPE_LEN * omega;
      return { pivotX, pivotY, angle, hookX, hookY, blockCenterX, blockBottomY, vx };
    }

    handleDropInput() {
      if (this.state !== 'playing') return;
      if (performance.now() < this.inputGuardUntil) return;
      if (!this.hookBlock || this.falling || this.respawnTimer > 0 || this.gameOverDelay > 0) return;

      const crane = this.getCraneState();
      this.falling = {
        spec: this.hookBlock,
        x: crane.blockCenterX,
        y: crane.blockBottomY,
        vx: crane.vx * 0.16,
        vy: -30,
        tilt: crane.angle * 0.35
      };
      this.hookBlock = null;
      this.sfx.playRelease();
    }

    getMinSway(floors) { return floors < 4 ? 0 : Math.min(18, (floors - 3) * 0.45); }
    getMaxSway(floors) { return floors < 3 ? 4 : Math.min(54, 10 + floors * 1.15); }

    getTopSupportInfo() {
      if (this.tower.length === 0) return { topY: 0, centerX: 0, offsetX: 0 };
      const top = this.tower[this.tower.length - 1];
      return { topY: top.worldY + BLOCK_H, centerX: top.renderX, offsetX: top.offsetX };
    }

    resolveLanding() {
      const f = this.falling;
      const support = this.getTopSupportInfo();
      const dx = f.x - support.centerX;
      const errRatio = Math.abs(dx) / BLOCK_W;
      this.falling = null;

      if (errRatio <= SAFE_THRESHOLD) {
        const isPerfect = errRatio <= PERFECT_THRESHOLD;
        const nextFloor = this.floors + 1;
        this.floors = nextFloor;

        let newOffsetX;
        if (isPerfect) {
          newOffsetX = support.offsetX + dx * 0.12;
          this.comOffset *= 0.45;
          this.combo += 1;
          this.perfects += 1;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
          this.swayPx = Math.max(this.getMinSway(nextFloor), this.swayPx * 0.62);
          this.cheerTimer = 1.0;
          this.perfectFlash = 1.0;
        } else {
          newOffsetX = clamp(support.offsetX + dx, -110, 110);
          this.comOffset = clamp(this.comOffset + dx * 0.55, -90, 90);
          this.combo = 0;
          this.swayPx = Math.min(this.getMaxSway(nextFloor), this.swayPx + Math.abs(dx) * 0.26 + 3.2);
        }

        const baseScore = 120 + Math.min(80, Math.floor(nextFloor / 5) * 10);
        const gained = isPerfect
          ? Math.round(baseScore * Math.min(3.5, 1.5 + (this.combo - 1) * 0.25))
          : Math.round(baseScore * (1.0 - (errRatio - PERFECT_THRESHOLD) * 0.5));

        const placed = f.spec;
        placed.floor = nextFloor;
        placed.offsetX = newOffsetX;
        placed.worldY = support.topY;
        placed.renderX = support.centerX + (isPerfect ? dx * 0.12 : dx);
        placed.squash = 1.0;
        placed.goldenGlow = isPerfect ? 1.0 : 0;
        this.tower.push(placed);

        this.score += gained;
        this.sfx.playLand(isPerfect, this.combo);

        this.targetCameraY = Math.max(0, nextFloor * BLOCK_H - 205);
        const zoneIdx = Math.min(ZONES.length - 1, Math.floor(nextFloor / 10));
        this.swingSpeed = 1.65 + Math.min(1.10, nextFloor * 0.019 + zoneIdx * 0.08);
        this.swingAmp = 0.44 + Math.min(0.18, nextFloor * 0.0034);

        if (isPerfect) {
          this.spawnPerfectBurst(placed.renderX, placed.worldY + BLOCK_H * 0.35, this.combo);
          this.spawnFloatingText(placed.renderX, placed.worldY + BLOCK_H + 26, this.combo > 1 ? 'PERFECT ×' + this.combo + ' +' + gained : 'PERFECT! +' + gained, '#FFE666', true);
          this.shakeTime = 0.12;
          this.shakeMag = 3.5;
        } else {
          this.spawnDustBurst(placed.renderX, placed.worldY);
          this.spawnFloatingText(placed.renderX, placed.worldY + BLOCK_H + 20, '+' + gained, '#FFF9E6', false);
        }

        if (nextFloor % 10 === 0) {
          const bonus = 300;
          this.score += bonus;
          const newZone = Math.min(ZONES.length - 1, Math.floor(nextFloor / 10));
          if (newZone !== this.currentZone) {
            this.currentZone = newZone;
            const z = ZONES[newZone];
            this.showToast(z.icon, '抵达 ' + z.name + '！+' + bonus);
            this.sfx.playZoneUp();
            this.updateThemeColor(z.themeColor);
          } else {
            this.showToast('🌟', '突破第 ' + nextFloor + ' 层！+' + bonus);
            this.sfx.playZoneUp();
          }
        }

        this.checkWindSchedule();
        this.hookBlock = this.createNextBlockSpec(this.floors + 1);
        this.updateHUD();
      } else {
        const side = dx >= 0 ? 1 : -1;
        this.toppling.push({
          spec: f.spec,
          x: f.x,
          y: support.topY,
          vx: side * (120 + Math.min(180, Math.abs(dx) * 1.4)),
          vy: 140,
          angle: f.tilt,
          omega: side * (3.6 + Math.random() * 1.8)
        });
        this.combo = 0;
        this.hearts = Math.max(0, this.hearts - 1);
        this.shakeTime = 0.24;
        this.shakeMag = 7.5;
        this.sfx.playTopple();
        this.spawnFloatingText(f.x, support.topY + 34, this.hearts > 0 ? '歪掉啦！-1 ❤️' : '塔块滑落！', '#FF7664', true);
        this.updateHUD();

        if (this.hearts <= 0) this.gameOverDelay = 0.9;
        else this.respawnTimer = 0.45;
      }
    }

    // ==================== 高空阵风（提前预告，绝不突袭） ====================
    checkWindSchedule() {
      if (this.floors < this.wind.nextWindFloor || this.wind.phase !== 'calm') return;
      this.wind.phase = 'warning';
      this.wind.dir = Math.random() < 0.5 ? -1 : 1;
      const extra = Math.min(75, Math.max(0, (this.floors - 12) * 2.2));
      this.wind.targetStrength = 95 + extra;
      this.wind.strength = 0;
      this.wind.timer = 2.2;
      this.updateWindHUD();
    }

    updateWind(dt) {
      if (this.wind.phase === 'warning') {
        this.wind.timer -= dt;
        if (this.wind.timer <= 0) {
          this.wind.phase = 'active';
          this.wind.strength = this.wind.targetStrength;
          this.wind.timer = 7.5;
          this.updateWindHUD();
        }
      } else if (this.wind.phase === 'active') {
        this.wind.timer -= dt;
        if (Math.random() < dt * 8) {
          this.windStreaks.push({
            x: this.wind.dir > 0 ? -320 : 320,
            y: this.cameraY + 140 + Math.random() * 440,
            len: 46 + Math.random() * 55,
            speed: this.wind.dir * (260 + Math.random() * 140),
            alpha: 0.45 + Math.random() * 0.35
          });
        }
        if (this.wind.timer <= 0) {
          this.wind.phase = 'calm';
          this.wind.strength = 0;
          this.wind.nextWindFloor = this.floors + 3 + Math.floor(Math.random() * 3);
          this.updateWindHUD();
        }
      }

      for (let i = this.windStreaks.length - 1; i >= 0; i--) {
        const s = this.windStreaks[i];
        s.x += s.speed * dt;
        s.alpha -= dt * 0.35;
        if (s.alpha <= 0 || Math.abs(s.x) > 460) this.windStreaks.splice(i, 1);
      }
    }

    updateWindHUD() {
      const el = this.dom.windIndicator;
      if (this.wind.phase === 'calm') { el.classList.add('hidden'); return; }
      el.classList.remove('hidden');
      el.classList.toggle('left', this.wind.dir < 0);
      if (this.wind.phase === 'warning') {
        el.classList.add('warning');
        this.dom.windText.textContent = (this.wind.dir > 0 ? '右向' : '左向') + '阵风即将吹来';
      } else {
        el.classList.remove('warning');
        this.dom.windText.textContent = (this.wind.dir > 0 ? '高空微风 →' : '← 高空微风');
      }
    }

    // ==================== 粒子与高空访客 ====================
    spawnPerfectBurst(wx, wy, combo) {
      const count = Math.min(44, 24 + combo * 4);
      const overflow = this.particles.length + count - MAX_PARTICLES;
      if (overflow > 0) this.particles.splice(0, overflow);
      const colors = ['#FFF9C4', '#FFE066', '#FFD43B', '#FFA94D', '#FFFFFF'];
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const spd = 90 + Math.random() * 210;
        this.particles.push({
          x: wx + (Math.random() - 0.5) * BLOCK_W * 0.7,
          y: wy + (Math.random() - 0.5) * 14,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd + 75,
          size: 3.5 + Math.random() * 4.5,
          color: colors[i % colors.length],
          life: 0.55 + Math.random() * 0.45,
          maxLife: 1.0,
          star: i % 2 === 0
        });
      }
    }

    spawnDustBurst(wx, wy) {
      const count = 12;
      const overflow = this.particles.length + count - MAX_PARTICLES;
      if (overflow > 0) this.particles.splice(0, overflow);
      for (let i = 0; i < count; i++) {
        const side = i < 6 ? -1 : 1;
        this.particles.push({
          x: wx + side * (25 + Math.random() * 26),
          y: wy + 2,
          vx: side * (35 + Math.random() * 65),
          vy: 25 + Math.random() * 55,
          size: 4 + Math.random() * 4,
          color: '#FFF6DC',
          life: 0.38 + Math.random() * 0.2,
          maxLife: 0.58,
          star: false
        });
      }
    }

    spawnFloatingText(wx, wy, text, color, big) {
      if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
        this.floatingTexts.splice(0, this.floatingTexts.length - MAX_FLOATING_TEXTS + 1);
      }
      this.floatingTexts.push({ x: wx, y: wy, text, color, big, life: 1.05, maxLife: 1.05 });
    }

    showToast(icon, text) {
      this.dom.gameToastIcon.textContent = icon;
      this.dom.gameToastText.textContent = text;
      this.dom.gameToast.classList.remove('hidden');
      this.toastTimer = 2.4;
    }

    updateThemeColor(hex) {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', hex);
    }

    spawnSkyVisitor() {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const halfSpan = (this.viewW / this.scale) * 0.5 + 90;
      this.skyVisitors.push({
        type: Math.random() < 0.65 ? 'balloon' : 'cloud',
        x: -dir * halfSpan,
        y: this.cameraY + 180 + Math.random() * 300,
        vx: dir * (24 + Math.random() * 20),
        bobPhase: Math.random() * Math.PI * 2,
        balloonColor: Math.random() < 0.5 ? '#FF6F91' : '#4FD1C5',
        balloonColor2: Math.random() < 0.5 ? '#FFE066' : '#74C0FC',
        scale: 0.8 + Math.random() * 0.32
      });
    }

    // ==================== 结算与 PlayroomStore 对接 ====================
    finishGame() {
      this.state = 'gameover';
      this.sfx.playGameOver();

      const isNewRecord = this.saveBestScore(this.score);
      const zone = ZONES[this.currentZone];

      this.dom.overZoneBadge.textContent = zone.icon + ' ' + zone.name;
      this.dom.newRecordBadge.classList.toggle('hidden', !isNewRecord);
      this.dom.finalScore.textContent = this.score.toLocaleString();
      this.dom.finalFloors.textContent = this.floors + ' 层';
      this.dom.finalPerfects.textContent = this.perfects + ' 次';
      this.dom.finalMaxCombo.textContent = this.maxCombo + ' 连';
      this.dom.finalBest.textContent = this.bestScore.toLocaleString();

      if (this.floors >= 50) {
        this.dom.overTitle.textContent = '星空摩天大师！';
        this.dom.overSummary.textContent = '整座奶蛙公寓直冲银河，连星云奶蛙都在为你鼓掌！';
      } else if (this.floors >= 25) {
        this.dom.overTitle.textContent = '直冲夕阳的摩天塔！';
        this.dom.overSummary.textContent = '稳扎稳打的建筑大师，再来几波 PERFECT 连击就能冲进星空！';
      } else if (this.floors >= 10) {
        this.dom.overTitle.textContent = '冲上云端啦！';
        this.dom.overSummary.textContent = '抓住钟摆过中线的节奏，PERFECT 对齐还能自动稳住塔身哦～';
      } else {
        this.dom.overTitle.textContent = '摩天塔竣工啦！';
        this.dom.overSummary.textContent = '偏差 ≤ 8% 就能触发完美连击并减小晃动，再来一局试试手感！';
      }

      this.dom.naigaiBanner.classList.add('hidden');
      if (global.PlayroomStore) {
        try {
          const meta = { floors: this.floors, perfects: this.perfects, maxCombo: this.maxCombo };
          let res = null;
          if (typeof global.PlayroomStore.recordScore === 'function') {
            res = global.PlayroomStore.recordScore(GAME_ID, this.score, meta);
          } else if (typeof global.PlayroomStore.submitScore === 'function') {
            res = global.PlayroomStore.submitScore(GAME_ID, this.score, meta);
          }
          const earned = res && res.coins && typeof res.coins.earned === 'number'
            ? res.coins.earned
            : (res && typeof res.coinsEarned === 'number' ? res.coinsEarned : 0);
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.syncBestUI();
      this.dom.gameOverModal.classList.remove('hidden');
    }

    updateHUD() {
      this.dom.hudScore.textContent = this.score.toLocaleString();
      this.dom.hudFloorBadge.textContent = this.floors + ' 层';
      const z = ZONES[this.currentZone];
      this.dom.hudZoneIcon.textContent = z.icon;
      this.dom.hudZoneName.textContent = z.name;

      const hearts = this.dom.hudHearts.querySelectorAll('.heart');
      hearts.forEach((el, idx) => el.classList.toggle('lost', idx >= this.hearts));

      if (this.combo >= 2) {
        this.dom.hudComboText.textContent = 'PERFECT ×' + this.combo;
        this.dom.hudComboBadge.classList.remove('hidden');
      } else {
        this.dom.hudComboBadge.classList.add('hidden');
      }
    }

    // ==================== 主循环（严格 dt <= 0.05，后台停帧） ====================
    startLoop() {
      if (this.rafId || document.hidden) return;
      this.lastTime = 0;
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.lastTime = 0;
    }

    loop(ts) {
      this.rafId = 0;
      if (document.hidden) {
        this.lastTime = 0;
        return;
      }
      if (!this.lastTime) this.lastTime = ts;
      const dt = Math.min(MAX_DT, Math.max(0, (ts - this.lastTime) / 1000));
      this.lastTime = ts;

      this.update(dt);
      this.render();
      if (!document.hidden) {
        this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
      }
    }

    update(dt) {
      if (this.state === 'paused') return;
      this.time += dt;
      this.cameraY = lerp(this.cameraY, this.targetCameraY, 1 - Math.exp(-5.5 * dt));

      if (this.state === 'title' || this.state === 'playing') {
        this.swingPhase += this.swingSpeed * dt;
      }

      const swayFreq = 1.35 + Math.min(0.65, this.floors * 0.012);
      this.swayPhase += swayFreq * dt;
      const towerCount = this.tower.length;
      for (let i = 0; i < towerCount; i++) {
        const b = this.tower[i];
        const ratio = (i + 1) / Math.max(5, towerCount);
        const swayOffset = Math.sin(this.swayPhase) * this.swayPx * Math.pow(ratio, 1.35);
        b.renderX = b.offsetX + swayOffset;
        b.renderTilt = Math.sin(this.swayPhase) * (this.swayPx / 240) * ratio;
        if (b.squash > 0) b.squash = Math.max(0, b.squash - dt * 4.5);
        if (b.goldenGlow > 0) b.goldenGlow = Math.max(0, b.goldenGlow - dt * 1.4);
        b.blinkTimer -= dt;
        if (b.blinkTimer < -0.14) b.blinkTimer = 2.0 + Math.random() * 3.8;
      }

      if (this.cheerTimer > 0) this.cheerTimer = Math.max(0, this.cheerTimer - dt);
      if (this.perfectFlash > 0) this.perfectFlash = Math.max(0, this.perfectFlash - dt * 2.2);
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.dom.gameToast.classList.add('hidden');
      }

      const halfSpan = (this.viewW / this.scale) * 0.5 + 140;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.x += c.speed * dt;
        if (c.x > halfSpan) c.x = -halfSpan;
        if (c.x < -halfSpan) c.x = halfSpan;
      }

      if (this.floors >= 5 || this.state === 'title') {
        this.visitorCooldown -= dt;
        if (this.visitorCooldown <= 0 && this.skyVisitors.length < 3) {
          this.spawnSkyVisitor();
          this.visitorCooldown = 4.2 + Math.random() * 3.8;
        }
      }
      for (let i = this.skyVisitors.length - 1; i >= 0; i--) {
        const v = this.skyVisitors[i];
        v.x += v.vx * dt;
        v.bobPhase += dt * 2.1;
        if (Math.abs(v.x) > halfSpan + 60) this.skyVisitors.splice(i, 1);
      }

      if (this.cameraY > 1700 && this.shootingStars.length < MAX_SHOOTING_STARS && Math.random() < dt * 0.45) {
        this.shootingStars.push({ x: Math.random() * this.viewW, y: Math.random() * this.viewH * 0.42, vx: -280 - Math.random() * 180, vy: 120 + Math.random() * 90, life: 0.65 });
      }
      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const st = this.shootingStars[i];
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.life -= dt;
        if (st.life <= 0) this.shootingStars.splice(i, 1);
      }

      if (this.state === 'playing') {
        this.updateWind(dt);
        if (this.falling) {
          const f = this.falling;
          const windAx = this.wind.phase === 'active' ? this.wind.dir * this.wind.strength : 0;
          f.vx += windAx * dt;
          f.vy -= GRAVITY * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.tilt = lerp(f.tilt, clamp(f.vx * 0.0005, -0.18, 0.18), dt * 6);
          if (f.y <= this.getTopSupportInfo().topY) this.resolveLanding();
        }
        if (this.respawnTimer > 0) {
          this.respawnTimer -= dt;
          if (this.respawnTimer <= 0 && !this.hookBlock && this.hearts > 0) {
            this.hookBlock = this.createNextBlockSpec(this.floors + 1);
          }
        }
        if (this.gameOverDelay > 0) {
          this.gameOverDelay -= dt;
          if (this.gameOverDelay <= 0) this.finishGame();
        }
      }

      for (let i = this.toppling.length - 1; i >= 0; i--) {
        const tb = this.toppling[i];
        tb.vy -= GRAVITY * 0.9 * dt;
        tb.x += tb.vx * dt;
        tb.y += tb.vy * dt;
        tb.angle += tb.omega * dt;
        if (tb.y < this.cameraY - 400) this.toppling.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vy -= 360 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += 58 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }
    }

    // ==================== 渲染管线 ====================
    getAtmosphereBlend() {
      const zoneFloat = clamp(this.cameraY / (BLOCK_H * 10), 0, ZONES.length - 1);
      const idx0 = Math.floor(zoneFloat);
      const idx1 = Math.min(ZONES.length - 1, idx0 + 1);
      const t = zoneFloat - idx0;
      const z0 = ZONES[idx0];
      const z1 = ZONES[idx1];
      return {
        zoneFloat,
        top: lerpColor(z0.skyTop, z1.skyTop, t),
        mid: lerpColor(z0.skyMid, z1.skyMid, t),
        bot: lerpColor(z0.skyBot, z1.skyBot, t),
        windowGlow: lerp(z0.windowGlow, z1.windowGlow, t)
      };
    }

    render() {
      const ctx = this.ctx;
      const W = this.viewW;
      const H = this.viewH;
      const atmo = this.getAtmosphereBlend();

      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, atmo.top);
      skyGrad.addColorStop(0.55, atmo.mid);
      skyGrad.addColorStop(1, atmo.bot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      this.renderCelestials(ctx, W, H, atmo.zoneFloat);

      ctx.save();
      if (this.shakeTime > 0) {
        ctx.translate((Math.random() - 0.5) * this.shakeMag * 2, (Math.random() - 0.5) * this.shakeMag * 2);
      }

      this.renderCloudsAndVisitors(ctx, atmo.zoneFloat);
      this.renderToyCity(ctx, W, H);
      this.renderWindStreaks(ctx);
      this.renderFoundation(ctx);
      this.renderTower(ctx, atmo.windowGlow);

      for (let i = 0; i < this.toppling.length; i++) {
        const tb = this.toppling[i];
        this.drawNaiwaBlock(ctx, this.worldToScreenX(tb.x), this.worldToScreenY(tb.y), BLOCK_W * this.scale, BLOCK_H * this.scale, tb.spec, tb.angle, atmo.windowGlow, false, true);
      }
      if (this.falling) {
        const f = this.falling;
        this.drawNaiwaBlock(ctx, this.worldToScreenX(f.x), this.worldToScreenY(f.y), BLOCK_W * this.scale, BLOCK_H * this.scale, f.spec, f.tilt, atmo.windowGlow, false, false);
      }

      this.renderCrane(ctx, atmo.windowGlow);
      this.renderParticles(ctx);
      this.renderFloatingTexts(ctx);

      if (this.perfectFlash > 0) {
        const glowGrad = ctx.createRadialGradient(this.centerX, H * 0.5, W * 0.1, this.centerX, H * 0.5, Math.max(W, H) * 0.72);
        glowGrad.addColorStop(0, 'rgba(255, 240, 150, 0)');
        glowGrad.addColorStop(1, 'rgba(255, 212, 59, ' + (this.perfectFlash * 0.24).toFixed(3) + ')');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    renderCelestials(ctx, W, H, zoneFloat) {
      if (zoneFloat < 2.6) {
        const sunAlpha = clamp(1 - Math.max(0, zoneFloat - 1.9) * 1.4, 0, 1);
        const sunX = W * 0.82;
        const sunY = lerp(H * 0.18, H * 0.52, clamp(zoneFloat / 2.2, 0, 1));
        const sunR = 34 * this.scale;
        const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
        const isSunset = zoneFloat > 1.3;
        glow.addColorStop(0, (isSunset ? 'rgba(255,214,120,' : 'rgba(255,252,220,') + (0.92 * sunAlpha) + ')');
        glow.addColorStop(0.45, (isSunset ? 'rgba(255,138,88,' : 'rgba(255,230,128,') + (0.35 * sunAlpha) + ')');
        glow.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = (isSunset ? 'rgba(255,224,156,' : 'rgba(255,250,206,') + sunAlpha + ')';
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();
      }

      const starAlpha = clamp((zoneFloat - 1.75) * 0.95, 0, 1);
      if (starAlpha > 0.01) {
        for (let i = 0; i < this.stars.length; i++) {
          const s = this.stars[i];
          const tw = 0.55 + 0.45 * Math.sin(this.time * s.speed + s.phase);
          ctx.fillStyle = 'rgba(255, 250, 224, ' + (starAlpha * tw).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(s.nx * W, s.ny * H * 0.78, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255, 248, 198, ' + (starAlpha * 0.85) + ')';
        ctx.lineWidth = 2;
        for (let i = 0; i < this.shootingStars.length; i++) {
          const st = this.shootingStars[i];
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(st.x - st.vx * 0.14, st.y - st.vy * 0.14);
          ctx.stroke();
        }
        const moonX = W * 0.18;
        const moonY = H * 0.22;
        const moonR = 24 * this.scale;
        ctx.save();
        ctx.globalAlpha = starAlpha;
        ctx.fillStyle = '#FFF5C2';
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#131d4a';
        ctx.beginPath();
        ctx.arc(moonX + moonR * 0.36, moonY - moonR * 0.18, moonR * 0.86, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    renderCloudsAndVisitors(ctx, zoneFloat) {
      const cloudAlpha = clamp(0.92 - Math.max(0, zoneFloat - 2.3) * 0.7, 0.22, 0.92);
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const sy = this.worldToScreenY(c.y * 0.65);
        if (sy < -100 || sy > this.viewH + 100) continue;
        const sx = this.worldToScreenX(c.x);
        const r = 24 * c.scale * this.scale;
        ctx.save();
        ctx.globalAlpha = cloudAlpha;
        ctx.fillStyle = zoneFloat > 1.7 && zoneFloat < 2.6 ? '#FFDCC8' : (zoneFloat >= 2.6 ? '#5C6EA8' : '#FFFFFF');
        ctx.beginPath();
        ctx.ellipse(sx, sy, r * 1.9, r * 0.78, 0, 0, Math.PI * 2);
        ctx.arc(sx - r * 0.75, sy - r * 0.35, r * 0.72, 0, Math.PI * 2);
        ctx.arc(sx + r * 0.25, sy - r * 0.55, r * 0.92, 0, Math.PI * 2);
        ctx.arc(sx + r * 1.05, sy - r * 0.22, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        if (c.isNaiwaCloud) this.drawMiniNaiwaFace(ctx, sx + r * 0.2, sy - r * 0.3, r * 0.26);
        ctx.restore();
      }

      for (let i = 0; i < this.skyVisitors.length; i++) {
        const v = this.skyVisitors[i];
        const sx = this.worldToScreenX(v.x);
        const sy = this.worldToScreenY(v.y + Math.sin(v.bobPhase) * 8);
        if (sy < -120 || sy > this.viewH + 120) continue;
        if (v.type === 'balloon') this.drawBalloonNaiwa(ctx, sx, sy, v.scale * this.scale, v.balloonColor, v.balloonColor2);
        else this.drawCloudNaiwa(ctx, sx, sy, v.scale * this.scale);
      }
    }

    drawMiniNaiwaFace(ctx, cx, cy, unit) {
      ctx.fillStyle = '#89BC68';
      ctx.beginPath();
      ctx.arc(cx - unit * 1.35, cy, unit * 0.78, 0, Math.PI * 2);
      ctx.arc(cx + unit * 1.35, cy, unit * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181E17';
      ctx.beginPath();
      ctx.arc(cx - unit * 1.35, cy, unit * 0.44, 0, Math.PI * 2);
      ctx.arc(cx + unit * 1.35, cy, unit * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6B481A';
      ctx.lineWidth = Math.max(1.2, unit * 0.28);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + unit * 0.45, unit * 0.7, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    drawBalloonNaiwa(ctx, x, y, s, color1, color2) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -14); ctx.quadraticCurveTo(-12, -34, -14, -50);
      ctx.moveTo(4, -14); ctx.quadraticCurveTo(12, -32, 14, -46);
      ctx.stroke();

      ctx.fillStyle = color1;
      ctx.beginPath(); ctx.ellipse(-15, -62, 13, 16, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color2;
      ctx.beginPath(); ctx.ellipse(14, -58, 11.5, 14.5, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-19, -68, 3, 5.5, -0.25, 0, Math.PI * 2); ctx.ellipse(10, -63, 2.5, 4.5, -0.25, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#FFD43B';
      ctx.strokeStyle = '#C9830F';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 2, 18, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath(); ctx.ellipse(0, 7, 11.5, 8.8, 0, 0, Math.PI * 2); ctx.fill();
      this.drawMiniNaiwaFace(ctx, 0, -4, 5.2);
      ctx.fillStyle = '#705638';
      ctx.beginPath(); ctx.ellipse(-8, 19, 5, 3, 0.2, 0, Math.PI * 2); ctx.ellipse(8, 19, 5, 3, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawCloudNaiwa(ctx, x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(255, 253, 245, 0.94)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 30, 14, 0, 0, Math.PI * 2);
      ctx.arc(-14, -2, 13, 0, Math.PI * 2);
      ctx.arc(14, -2, 12, 0, Math.PI * 2);
      ctx.arc(0, -8, 16, 0, Math.PI * 2);
      ctx.fill();
      this.drawMiniNaiwaFace(ctx, 0, -6, 5.4);
      ctx.restore();
    }

    renderToyCity(ctx, W, H) {
      const groundY = this.worldToScreenY(-BASE_H);
      if (groundY > H + 260) return;

      const cityBaseY = this.groundScreenY + this.cameraY * this.scale * 0.48 + BASE_H * this.scale;
      if (cityBaseY < H + 240) {
        const buildings = [
          { dx: -260, w: 66, h: 155, color: '#8DC4EE' },
          { dx: -200, w: 72, h: 190, color: '#9BD0F5' },
          { dx: -135, w: 60, h: 120, color: '#A8D8F8' },
          { dx: 82, w: 64, h: 132, color: '#A8D8F8' },
          { dx: 138, w: 74, h: 196, color: '#8DC4EE' },
          { dx: 205, w: 68, h: 148, color: '#9BD0F5' }
        ];
        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          const bx = this.centerX + b.dx * this.scale;
          const bw = b.w * this.scale;
          const bh = b.h * this.scale;
          const by = cityBaseY - bh;
          ctx.fillStyle = b.color;
          drawRoundedRect(ctx, bx, by, bw, bh + 40, 8 * this.scale);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
          const rows = Math.floor(b.h / 34);
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < 2; c++) {
              ctx.fillRect(bx + (14 + c * 24) * this.scale, by + (16 + r * 28) * this.scale, 12 * this.scale, 14 * this.scale);
            }
          }
        }
      }

      ctx.fillStyle = '#7ED175';
      ctx.fillRect(0, groundY, W, H - groundY + 40);
      ctx.fillStyle = '#9CE08E';
      ctx.fillRect(0, groundY, W, 14 * this.scale);
      ctx.fillStyle = '#F7E7C6';
      ctx.fillRect(this.centerX - 180 * this.scale, groundY, 360 * this.scale, 18 * this.scale);
    }

    renderFoundation(ctx) {
      const sy = this.worldToScreenY(0);
      if (sy > this.viewH + 100) return;
      const bw = BASE_W * this.scale;
      const bh = BASE_H * this.scale;
      const bx = this.centerX - bw * 0.5;

      const grad = ctx.createLinearGradient(bx, sy, bx, sy + bh);
      grad.addColorStop(0, '#F5C96B');
      grad.addColorStop(1, '#D18F2C');
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, bx, sy, bw, bh, 10 * this.scale);
      ctx.fill();
      ctx.strokeStyle = '#9E6212';
      ctx.lineWidth = 2 * this.scale;
      ctx.stroke();

      ctx.fillStyle = '#FFF3C4';
      drawRoundedRect(ctx, bx - 4 * this.scale, sy - 3 * this.scale, bw + 8 * this.scale, 10 * this.scale, 5 * this.scale);
      ctx.fill();

      ctx.fillStyle = '#5C3A12';
      ctx.font = '800 ' + Math.max(10, Math.round(13 * this.scale)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('奶蛙摩天公寓', this.centerX, sy + bh * 0.56);
    }

    renderTower(ctx, windowGlow) {
      const isCheering = this.cheerTimer > 0;
      for (let i = 0; i < this.tower.length; i++) {
        const b = this.tower[i];
        const sy = this.worldToScreenY(b.worldY);
        if (sy < -120 || sy > this.viewH + 140) continue;
        const cheerBounce = isCheering ? Math.sin(this.cheerTimer * Math.PI * 3 + i * 0.45) * 4.5 * this.scale * this.cheerTimer : 0;
        this.drawNaiwaBlock(ctx, this.worldToScreenX(b.renderX), sy - Math.abs(cheerBounce), BLOCK_W * this.scale, BLOCK_H * this.scale, b, b.renderTilt, windowGlow, isCheering, false);
      }
    }

    drawNaiwaBlock(ctx, bottomCenterX, bottomY, w, h, spec, tilt, windowGlow, isCheering, isPanicking) {
      ctx.save();
      ctx.translate(bottomCenterX, bottomY);
      if (tilt) ctx.rotate(tilt);

      const sq = spec.squash || 0;
      ctx.scale(1 + sq * 0.08, 1 - sq * 0.09);

      const x = -w * 0.5;
      const y = -h;
      const r = h * 0.19;

      if (spec.goldenGlow > 0 || isCheering) {
        const ga = clamp(Math.max(spec.goldenGlow || 0, isCheering ? this.cheerTimer * 0.75 : 0), 0, 1);
        const padOuter = 7 * this.scale;
        const padInner = 3.5 * this.scale;
        ctx.fillStyle = 'rgba(255, 224, 72, ' + (ga * 0.18).toFixed(2) + ')';
        drawRoundedRect(ctx, x - padOuter, y - padOuter, w + padOuter * 2, h + padOuter * 2, r + padOuter * 0.55);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 236, 128, ' + (ga * 0.36).toFixed(2) + ')';
        drawRoundedRect(ctx, x - padInner, y - padInner, w + padInner * 2, h + padInner * 2, r + padInner * 0.5);
        ctx.fill();
      }

      this.drawBalcony(ctx, x, y, w, h, spec.balcony);

      // 暖黄 #FFD43B 机身（绝非绿皮青蛙）
      const bodyGrad = ctx.createLinearGradient(x, y, x + w, y + h);
      bodyGrad.addColorStop(0, '#FFE775');
      bodyGrad.addColorStop(0.5, '#FFD43B');
      bodyGrad.addColorStop(1, '#E6A418');
      ctx.fillStyle = bodyGrad;
      drawRoundedRect(ctx, x, y, w, h, r);
      ctx.fill();
      ctx.strokeStyle = isCheering || spec.goldenGlow > 0.2 ? '#FFF6B3' : '#C6820D';
      ctx.lineWidth = Math.max(1.4, 2 * this.scale);
      ctx.stroke();

      ctx.fillStyle = '#FFF1AE';
      drawRoundedRect(ctx, x - w * 0.025, y - h * 0.04, w * 1.05, h * 0.14, h * 0.07);
      ctx.fill();

      // 奶白圆肚化作拱形大窗户 #FFF6DC
      const winW = w * 0.48;
      const winH = h * 0.62;
      const winX = -winW * 0.5;
      const winBotY = -h * 0.06;
      const winTopY = winBotY - winH;
      const archR = winW * 0.5;

      ctx.beginPath();
      ctx.moveTo(winX, winBotY);
      ctx.lineTo(winX, winTopY + archR * 0.68);
      ctx.arc(0, winTopY + archR * 0.68, archR, Math.PI, 0, false);
      ctx.lineTo(winX + winW, winBotY);
      ctx.closePath();

      const winGrad = ctx.createLinearGradient(0, winTopY, 0, winBotY);
      if (windowGlow > 0.45) {
        winGrad.addColorStop(0, '#FFFBEB');
        winGrad.addColorStop(0.5, '#FFE894');
        winGrad.addColorStop(1, '#FFD15C');
      } else {
        winGrad.addColorStop(0, '#FFFDF5');
        winGrad.addColorStop(0.75, '#FFF6DC');
        winGrad.addColorStop(1, '#F2DFB4');
      }
      ctx.fillStyle = winGrad;
      ctx.fill();
      ctx.strokeStyle = '#D99926';
      ctx.lineWidth = Math.max(1.2, 1.8 * this.scale);
      ctx.stroke();

      ctx.strokeStyle = '#E0AF54';
      ctx.lineWidth = Math.max(1, 1.5 * this.scale);
      ctx.beginPath();
      ctx.moveTo(0, winTopY + archR * 0.25); ctx.lineTo(0, winBotY);
      ctx.moveTo(winX + 2, winBotY - winH * 0.42); ctx.lineTo(winX + winW - 2, winBotY - winH * 0.42);
      ctx.stroke();

      // 圆绿眼与多样表情
      const eyeY = y + h * 0.27;
      const eyeOffX = w * 0.2;
      const eyeR = h * 0.125;
      const isBlinking = spec.blinkTimer < 0;

      const drawEye = (ex, isLeft) => {
        ctx.fillStyle = '#89BC68';
        ctx.beginPath(); ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2); ctx.fill();

        if (isCheering || spec.expression === 'happy') {
          ctx.strokeStyle = '#171C16';
          ctx.lineWidth = Math.max(1.6, 2.2 * this.scale);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(ex, eyeY + eyeR * 0.18, eyeR * 0.56, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
        } else if (isPanicking) {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(ex, eyeY, eyeR * 0.68, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#171C16';
          ctx.beginPath(); ctx.arc(ex, eyeY, eyeR * 0.34, 0, Math.PI * 2); ctx.fill();
        } else if (isBlinking || (spec.expression === 'wink' && !isLeft)) {
          ctx.strokeStyle = '#171C16';
          ctx.lineWidth = Math.max(1.5, 2.1 * this.scale);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(ex - eyeR * 0.5, eyeY); ctx.lineTo(ex + eyeR * 0.5, eyeY); ctx.stroke();
        } else {
          ctx.fillStyle = '#171C16';
          ctx.beginPath(); ctx.arc(ex, eyeY, eyeR * 0.58, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(ex - eyeR * 0.22, eyeY - eyeR * 0.22, eyeR * 0.22, 0, Math.PI * 2); ctx.fill();
        }
      };

      drawEye(-eyeOffX, true);
      drawEye(eyeOffX, false);

      if (isCheering || spec.expression === 'blush' || spec.expression === 'cheerful') {
        ctx.fillStyle = 'rgba(255, 134, 102, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-eyeOffX - eyeR * 0.9, eyeY + eyeR * 0.72, eyeR * 0.52, eyeR * 0.3, 0, 0, Math.PI * 2);
        ctx.ellipse(eyeOffX + eyeR * 0.9, eyeY + eyeR * 0.72, eyeR * 0.52, eyeR * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const mouthY = eyeY + eyeR * 0.42;
      ctx.strokeStyle = '#6B4412';
      ctx.lineWidth = Math.max(1.4, 2 * this.scale);
      ctx.lineCap = 'round';
      if (isPanicking) {
        ctx.fillStyle = '#8C3B2B';
        ctx.beginPath(); ctx.ellipse(0, mouthY + 2 * this.scale, eyeR * 0.45, eyeR * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      } else if (isCheering) {
        ctx.fillStyle = '#D95D48';
        ctx.beginPath(); ctx.arc(0, mouthY, eyeR * 0.65, 0, Math.PI); ctx.fill(); ctx.stroke();
      } else if (spec.expression === 'curious') {
        ctx.beginPath(); ctx.arc(0, mouthY + 2 * this.scale, eyeR * 0.28, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, mouthY - eyeR * 0.1, eyeR * 0.65, 0.2, Math.PI - 0.2); ctx.stroke();
      }

      // 棕褐小脚
      ctx.fillStyle = '#705638';
      ctx.beginPath();
      ctx.ellipse(-w * 0.33, -h * 0.02, w * 0.095, h * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.33, -h * 0.02, w * 0.095, h * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();

      if (spec.hasRoofSign) {
        ctx.fillStyle = '#1E1410';
        drawRoundedRect(ctx, -w * 0.16, y - h * 0.22, w * 0.32, h * 0.2, 5 * this.scale);
        ctx.fill();
        ctx.fillStyle = '#FFE680';
        ctx.font = '900 ' + Math.max(9, Math.round(10 * this.scale)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(spec.floor + 'F', 0, y - h * 0.12);
      }
      ctx.restore();
    }

    drawBalcony(ctx, x, y, w, h, type) {
      if (!type || type === 'none') return;
      const bw = w * 0.15;
      const bh = h * 0.28;
      if (type === 'flower_left' || type === 'rail_left') {
        const bx = x - bw + 2, by = y + h * 0.56;
        ctx.fillStyle = '#FFF5DF'; ctx.strokeStyle = '#B87A2A'; ctx.lineWidth = Math.max(1.2, 1.5 * this.scale);
        drawRoundedRect(ctx, bx, by, bw, bh, 3 * this.scale); ctx.fill(); ctx.stroke();
        if (type === 'flower_left') {
          ctx.fillStyle = '#63B85A'; ctx.beginPath(); ctx.arc(bx + bw * 0.32, by, bw * 0.26, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FF7C6B'; ctx.beginPath(); ctx.arc(bx + bw * 0.65, by - 1, bw * 0.22, 0, Math.PI * 2); ctx.fill();
        }
      } else if (type === 'flower_right') {
        const bx = x + w - 2, by = y + h * 0.56;
        ctx.fillStyle = '#FFF5DF'; ctx.strokeStyle = '#B87A2A'; ctx.lineWidth = Math.max(1.2, 1.5 * this.scale);
        drawRoundedRect(ctx, bx, by, bw, bh, 3 * this.scale); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#63B85A'; ctx.beginPath(); ctx.arc(bx + bw * 0.65, by, bw * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFD43B'; ctx.beginPath(); ctx.arc(bx + bw * 0.35, by - 1, bw * 0.2, 0, Math.PI * 2); ctx.fill();
      } else if (type === 'awning_right') {
        ctx.fillStyle = '#FF6B57';
        ctx.beginPath(); ctx.moveTo(x + w - 2, y + h * 0.38); ctx.lineTo(x + w + bw * 0.95, y + h * 0.52); ctx.lineTo(x + w + bw * 0.78, y + h * 0.64); ctx.lineTo(x + w - 2, y + h * 0.56); ctx.closePath(); ctx.fill();
      } else if (type === 'awning_left') {
        ctx.fillStyle = '#4DABF7';
        ctx.beginPath(); ctx.moveTo(x + 2, y + h * 0.38); ctx.lineTo(x - bw * 0.95, y + h * 0.52); ctx.lineTo(x - bw * 0.78, y + h * 0.64); ctx.lineTo(x + 2, y + h * 0.56); ctx.closePath(); ctx.fill();
      }
    }

    renderCrane(ctx, windowGlow) {
      const crane = this.getCraneState();
      const pivotSX = this.worldToScreenX(crane.pivotX);
      const pivotSY = this.worldToScreenY(crane.pivotY);
      const hookSX = this.worldToScreenX(crane.hookX);
      const hookSY = this.worldToScreenY(crane.hookY);

      ctx.strokeStyle = '#3B4859';
      ctx.lineWidth = Math.max(2, 3.2 * this.scale);
      ctx.beginPath();
      ctx.moveTo(pivotSX, Math.min(-10, pivotSY));
      ctx.lineTo(pivotSX, pivotSY);
      ctx.lineTo(hookSX, hookSY);
      ctx.stroke();

      ctx.save();
      ctx.translate(hookSX, hookSY);
      ctx.rotate(-crane.angle * 0.5);
      const pw = 28 * this.scale, ph = 18 * this.scale;
      const hookGrad = ctx.createLinearGradient(-pw * 0.5, -ph, pw * 0.5, 0);
      hookGrad.addColorStop(0, '#FF7B6B');
      hookGrad.addColorStop(0.55, '#E63B2E');
      hookGrad.addColorStop(1, '#A61E15');
      ctx.fillStyle = hookGrad;
      drawRoundedRect(ctx, -pw * 0.5, -ph * 0.85, pw, ph, 6 * this.scale);
      ctx.fill();
      ctx.strokeStyle = '#7D140E';
      ctx.lineWidth = 1.6 * this.scale;
      ctx.stroke();

      ctx.fillStyle = '#FFE680';
      ctx.beginPath(); ctx.arc(0, -ph * 0.35, 4 * this.scale, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = '#E63B2E';
      ctx.lineWidth = Math.max(3, 4.5 * this.scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, ph * 0.15);
      ctx.lineTo(0, ph * 0.55);
      ctx.arc(5 * this.scale, ph * 0.55, 5 * this.scale, Math.PI, 0.15, true);
      ctx.stroke();
      ctx.restore();

      if (this.hookBlock) {
        this.drawNaiwaBlock(ctx, hookSX, this.worldToScreenY(crane.blockBottomY), BLOCK_W * this.scale, BLOCK_H * this.scale, this.hookBlock, -crane.angle * 0.35, windowGlow, false, false);
      }
    }

    renderWindStreaks(ctx) {
      if (!this.windStreaks.length) return;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < this.windStreaks.length; i++) {
        const s = this.windStreaks[i];
        const sx = this.worldToScreenX(s.x), sy = this.worldToScreenY(s.y);
        ctx.strokeStyle = 'rgba(225, 246, 255, ' + s.alpha.toFixed(2) + ')';
        ctx.lineWidth = 2.2 * this.scale;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - Math.sign(s.speed) * s.len * this.scale, sy); ctx.stroke();
      }
      ctx.restore();
    }

    renderParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        const sx = this.worldToScreenX(p.x), sy = this.worldToScreenY(p.y);
        const r = p.size * this.scale * alpha;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.star) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - r * 1.4); ctx.lineTo(sx + r * 0.42, sy - r * 0.42);
          ctx.lineTo(sx + r * 1.4, sy); ctx.lineTo(sx + r * 0.42, sy + r * 0.42);
          ctx.lineTo(sx, sy + r * 1.4); ctx.lineTo(sx - r * 0.42, sy + r * 0.42);
          ctx.lineTo(sx - r * 1.4, sy); ctx.lineTo(sx - r * 0.42, sy - r * 0.42);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    renderFloatingTexts(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        const alpha = clamp(ft.life / ft.maxLife, 0, 1);
        const sx = this.worldToScreenX(ft.x), sy = this.worldToScreenY(ft.y);
        ctx.globalAlpha = alpha;
        ctx.font = '900 ' + Math.round((ft.big ? 21 : 16) * this.scale) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 4 * this.scale;
        ctx.strokeStyle = 'rgba(42, 24, 8, 0.78)';
        ctx.strokeText(ft.text, sx, sy);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, sx, sy);
      }
      ctx.restore();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { global.__naiwaTowerBloxx = new NaiwaTowerBloxx(); });
  } else {
    global.__naiwaTowerBloxx = new NaiwaTowerBloxx();
  }
})(window);
