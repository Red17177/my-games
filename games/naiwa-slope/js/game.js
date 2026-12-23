(() => {
  'use strict';

  const BEST_KEY = 'naiwa_ski_safari_best_v2';
  const MAX_PARTICLES = 180;
  const MAX_POPUPS = 32;
  const MAX_SNOWFLAKES = 55;

  // --- Web Audio Synthesizer (Zero external sound files) ---
  class SkiAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuf = null;
      this.slideGain = null;
      this.slideFilter = null;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this._initNoise();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    _initNoise() {
      const ctx = this.ctx;
      const len = ctx.sampleRate * 1.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.8;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.slideFilter = filter;
      this.slideGain = gain;
    }

    updateSlide(onGround, speed, active) {
      if (!this.ctx || !this.slideGain) return;
      const now = this.ctx.currentTime;
      const target = (!this.muted && active && onGround)
        ? Math.min(0.065, Math.max(0.01, (speed - 220) / 9000))
        : 0.0001;
      this.slideGain.gain.setTargetAtTime(target, now, 0.05);
      this.slideFilter.frequency.setTargetAtTime(750 + Math.min(1800, speed * 1.5), now, 0.06);
    }

    tone(freq, dur, type = 'triangle', vol = 0.18, endFreq = null) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    jump() { this.tone(240, 0.16, 'sine', 0.16, 520); }
    coin(streak) {
      const scale = [587, 659, 740, 880, 988, 1175, 1318];
      const f = scale[Math.min(scale.length - 1, streak % scale.length)];
      this.tone(f, 0.14, 'sine', 0.14, f * 1.25);
    }
    flipLand(mult) {
      const base = 440 + Math.min(6, mult) * 65;
      this.tone(base, 0.22, 'triangle', 0.2, base * 1.5);
      setTimeout(() => this.tone(base * 1.5, 0.28, 'sine', 0.15, base * 2), 55);
    }
    mount() {
      this.tone(360, 0.12, 'triangle', 0.18, 540);
      setTimeout(() => this.tone(540, 0.2, 'triangle', 0.18, 760), 65);
    }
    smash() { this.tone(130, 0.2, 'sawtooth', 0.2, 48); }
    wipeout() { this.tone(180, 0.26, 'sawtooth', 0.2, 62); }
    cabinBreak() {
      this.tone(160, 0.28, 'square', 0.18, 55);
      setTimeout(() => this.tone(320, 0.22, 'triangle', 0.18, 620), 70);
    }
    recoverTap() { this.tone(420, 0.08, 'sine', 0.12, 560); }
    gameOver() {
      [330, 277, 220, 165].forEach((f, i) => {
        setTimeout(() => this.tone(f, 0.28, 'triangle', 0.16), i * 110);
      });
    }
  }

  // --- Terrain Generator (Exact Ski Safari Rolling Downhill Slope) ---
  function getTerrainY(x) {
    const base = 320 + x * 0.245;
    const bigWave = Math.sin(x * 0.00145) * 95 + Math.cos(x * 0.00062) * 115;
    const medWave = Math.sin(x * 0.0042 + 0.8) * 34;
    const rampWave = Math.max(0, Math.sin(x * 0.0023 - 1.1)) * -42;
    return base + bigWave + medWave + rampWave;
  }

  function getTerrainSlope(x) {
    const dx = 4;
    return Math.atan2(getTerrainY(x + dx) - getTerrainY(x - dx), dx * 2);
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function lerpColor(c1, c2, t) {
    const a = parseInt(c1.slice(1), 16);
    const b = parseInt(c2.slice(1), 16);
    const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
    const bl = Math.round(lerp(a & 255, b & 255, t));
    return `rgb(${r},${g},${bl})`;
  }

  // --- Main Game Engine ---
  class NaiwaSkiSafari {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new SkiAudio();

      this.hudScore = document.getElementById('hudScore');
      this.hudDist = document.getElementById('hudDist');
      this.hudCoins = document.getElementById('hudCoins');
      this.hudMult = document.getElementById('hudMult');
      this.hudMount = document.getElementById('hudMount');
      this.avalancheAlert = document.getElementById('avalancheAlert');
      this.avalancheDist = document.getElementById('avalancheDist');
      this.recoverBanner = document.getElementById('recoverBanner');
      this.recoverFill = document.getElementById('recoverFill');
      this.startOverlay = document.getElementById('startOverlay');
      this.pauseModal = document.getElementById('pauseModal');
      this.overOverlay = document.getElementById('overOverlay');
      this.btnBoard = document.getElementById('btnBoard');
      this.btnMute = document.getElementById('btnMute');
      this.btnPause = document.getElementById('btnPause');
      this.btnRestart = document.getElementById('btnRestart');

      this.bestScore = 0;
      try { this.bestScore = Number(localStorage.getItem(BEST_KEY) || 0); } catch (_) {}

      this.viewW = 960;
      this.viewH = 540;
      this.dpr = 1;

      this.phase = 'title'; // title | playing | paused | gameover
      this.isHolding = false;
      this.lastTs = 0;
      this.rafId = null;

      this.resetWorld();
      this.bindEvents();
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const isMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
        || window.innerWidth <= 820
        || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
      const maxDpr = isMobile ? 1.5 : 2;
      this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      this.viewW = Math.max(320, rect.width);
      this.viewH = Math.max(240, rect.height);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      this.render();
    }

    resetWorld() {
      this.time = 0;
      this.score = 0;
      this.bonusScore = 0;
      this.coins = 0;
      this.coinStreak = 0;
      this.coinStreakTimer = 0;
      this.flipsTotal = 0;
      this.multiplier = 1;
      this.maxMultiplier = 1;
      this.boostTimer = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;

      this.player = {
        x: 0,
        y: getTerrainY(0) - 24,
        vx: 0,
        vy: 0,
        angle: getTerrainSlope(0),
        onGround: true,
        airTime: 0,
        flipAccum: 0,
        flipsThisJump: 0,
        squashX: 1,
        squashY: 1,
        mount: 'none', // none | penguin | yeti_stand | yeti_slide | eagle | snowmobile
        passengers: [],
        wipedOut: false,
        recoverProgress: 0,
        invulnTimer: 0,
        animPhase: 0,
        scarf: Array.from({ length: 6 }, () => ({ x: 0, y: getTerrainY(0) - 36 }))
      };

      this.startCabinBroken = false;
      this.startCabinX = 0;
      this.avalancheX = -460;
      this.avalancheRoll = 0;

      this.camX = -160;
      this.camY = getTerrainY(0) - this.viewH * 0.56;
      this.camZoom = 1;

      this.entities = [];
      this.particles = [];
      this.popups = [];
      this.snowflakes = Array.from({ length: MAX_SNOWFLAKES }, () => ({
        x: Math.random() * 1400,
        y: Math.random() * 800,
        r: 1.5 + Math.random() * 2.8,
        vx: -40 - Math.random() * 70,
        vy: 35 + Math.random() * 65
      }));

      this.spawnCursorX = 520;
      this.nextSignDist = 250;
      this.populateAhead();

      this.recoverBanner.classList.remove('show');
      this.avalancheAlert.classList.remove('show');
      this.updateHud();
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      const openBoard = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal('naiwa-slope');
        }
      };

      const pressDown = () => {
        this.audio.unlock();
        if (this.phase === 'title') {
          this.startGame();
          return;
        }
        if (this.phase !== 'playing') return;

        this.isHolding = true;
        const p = this.player;

        if (p.wipedOut) {
          p.recoverProgress += 0.36;
          this.audio.recoverTap();
          this.spawnSnowBurst(p.x, p.y + 12, 8, '#ffffff');
          if (p.recoverProgress >= 1) this.finishRecover();
          return;
        }

        if (p.onGround) {
          const slope = getTerrainSlope(p.x);
          const jumpForce = p.mount === 'snowmobile' ? 565 : (p.mount === 'yeti_stand' ? 555 : 535);
          p.vy = Math.min(p.vy, 0) - jumpForce;
          p.vx += 24;
          p.onGround = false;
          p.airTime = 0;
          p.flipAccum = 0;
          p.flipsThisJump = 0;
          p.angle = slope - 0.14;
          p.squashX = 0.84;
          p.squashY = 1.2;
          this.audio.jump();
          this.spawnSnowBurst(p.x, p.y + 18, 12, '#eef8ff');
        } else if (p.mount === 'eagle') {
          p.vy = Math.min(p.vy - 210, -240);
          this.audio.jump();
        }
      };

      const pressUp = () => { this.isHolding = false; };

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        pressDown();
      });
      window.addEventListener('pointerup', pressUp);
      window.addEventListener('pointercancel', pressUp);

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          if (!e.repeat) pressDown();
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
          if (this.phase === 'playing' || this.phase === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
        } else if (e.code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover')) {
          this.startGame();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          pressUp();
        }
      });

      document.getElementById('btnStart').addEventListener('click', () => {
        this.audio.unlock();
        this.startGame();
      });
      document.getElementById('btnAgain').addEventListener('click', () => {
        this.audio.unlock();
        this.startGame();
      });
      const btnResume = document.getElementById('btnResume');
      if (btnResume) {
        btnResume.addEventListener('click', () => {
          this.audio.unlock();
          this.resumeGame();
        });
      }
      const btnPauseRestart = document.getElementById('btnPauseRestart');
      if (btnPauseRestart) {
        btnPauseRestart.addEventListener('click', () => {
          this.audio.unlock();
          this.startGame();
        });
      }
      this.btnRestart.addEventListener('click', () => {
        this.audio.unlock();
        this.startGame();
      });
      this.btnBoard.addEventListener('click', openBoard);
      document.getElementById('btnStartBoard').addEventListener('click', openBoard);
      document.getElementById('btnOverBoard').addEventListener('click', openBoard);

      this.btnPause.addEventListener('click', () => this.togglePause());
      this.btnMute.addEventListener('click', () => {
        this.audio.muted = !this.audio.muted;
        this.btnMute.textContent = this.audio.muted ? '🔇' : '🔊';
        if (this.audio.muted) this.audio.updateSlide(false, 0, false);
      });

      const handleBackgroundPause = () => {
        this.clearInput();
        if (this.phase === 'playing') {
          this.pauseGame();
        } else {
          this.audio.updateSlide(false, 0, false);
        }
      };

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) handleBackgroundPause();
      });
      window.addEventListener('blur', handleBackgroundPause);
    }

    clearInput() {
      this.isHolding = false;
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    startGame() {
      this.clearInput();
      this.resetWorld();
      this.startOverlay.classList.add('hidden');
      if (this.pauseModal) this.pauseModal.classList.add('hidden');
      this.overOverlay.classList.add('hidden');
      this.phase = 'playing';
      this.btnPause.textContent = '⏸';

      this.startCabinBroken = true;
      this.player.vx = 440;
      this.player.vy = -210;
      this.player.onGround = false;
      this.shake(0.32, 9);
      this.audio.cabinBreak();
      this.spawnWoodBurst(this.startCabinX, getTerrainY(this.startCabinX) - 42, 18);
      this.spawnPopup(this.player.x + 30, this.player.y - 55, '冲出木屋！', '#ffd43b');
      if (this.rafId === null) this.startLoop();
    }

    pauseGame() {
      if (this.phase !== 'playing') return;
      this.phase = 'paused';
      this.clearInput();
      this.btnPause.textContent = '▶';
      this.audio.updateSlide(false, 0, false);
      if (this.pauseModal) this.pauseModal.classList.remove('hidden');
      this.stopLoop();
      this.render();
    }

    resumeGame() {
      if (this.phase !== 'paused') return;
      this.phase = 'playing';
      this.clearInput();
      this.btnPause.textContent = '⏸';
      if (this.pauseModal) this.pauseModal.classList.add('hidden');
      this.startLoop();
    }

    togglePause() {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
    }

    shake(dur, mag) {
      this.shakeTime = Math.max(this.shakeTime, dur);
      this.shakeMag = Math.max(this.shakeMag, mag);
    }

    getBiomeName(distM) {
      const cycle = distM % 2800;
      if (cycle < 900) return '晨光雪峰';
      if (cycle < 1800) return '落日雪坡';
      return '极光冰原';
    }

    populateAhead() {
      const horizonX = this.player.x + 2600;
      while (this.spawnCursorX < horizonX) {
        const distM = Math.max(0, Math.floor(this.spawnCursorX / 28));

        if (distM >= this.nextSignDist) {
          this.entities.push({
            type: 'sign',
            x: this.nextSignDist * 28,
            y: getTerrainY(this.nextSignDist * 28),
            label: `${this.nextSignDist}m`
          });
          this.nextSignDist += 250;
        }

        const r = Math.random();
        const x = this.spawnCursorX;
        const y = getTerrainY(x);

        if (r < 0.28) {
          const big = Math.random() < 0.35;
          this.entities.push({ type: 'rock', x, y, r: big ? 28 : 20, broken: false });
          if (Math.random() < 0.65) this.spawnCoinArc(x - 85, 5, 42, 72);
          this.spawnCursorX += 270 + Math.random() * 190;
        } else if (r < 0.44) {
          const count = 5 + Math.floor(Math.random() * 4);
          for (let i = 0; i < count; i++) {
            const cx = x + i * 44;
            this.entities.push({ type: 'coin', x: cx, y: getTerrainY(cx) - 24, collected: false });
          }
          this.spawnCursorX += count * 44 + 170;
        } else if (r < 0.56) {
          this.entities.push({ type: 'cabin', x, y, w: 118, h: 72, smashed: false });
          this.spawnCoinArc(x + 115, 5, 44, 115);
          this.spawnCursorX += 420 + Math.random() * 200;
        } else if (r < 0.72) {
          this.entities.push({ type: 'penguin', x, y: y - 16, vx: 150 + Math.random() * 50, picked: false, anim: Math.random() * 6 });
          this.spawnCursorX += 310 + Math.random() * 180;
        } else if (r < 0.83 && distM > 80) {
          this.entities.push({ type: 'yeti', x, y: y - 34, vx: 140, picked: false, anim: Math.random() * 6 });
          this.spawnCursorX += 380 + Math.random() * 210;
        } else if (r < 0.92 && distM > 140) {
          this.entities.push({ type: 'eagle', x, y: y - 155 - Math.random() * 85, vx: 165, picked: false, anim: Math.random() * 6 });
          this.spawnCoinArc(x - 60, 4, 48, 160);
          this.spawnCursorX += 360 + Math.random() * 200;
        } else if (distM > 220) {
          this.entities.push({ type: 'snowmobile', x, y: y - 22, vx: 130, picked: false });
          this.spawnCursorX += 460 + Math.random() * 220;
        } else {
          this.entities.push({ type: 'ice', x, y, w: 160 });
          this.spawnCursorX += 280 + Math.random() * 140;
        }
      }

      const cutoff = this.avalancheX - 500;
      if (this.entities.length > 140) {
        this.entities = this.entities.filter((e) => e.x > cutoff);
      }
    }

    spawnCoinArc(startX, count, stepX, peakH) {
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const cx = startX + i * stepX;
        const arc = Math.sin(t * Math.PI) * peakH;
        this.entities.push({ type: 'coin', x: cx, y: getTerrainY(cx) - 26 - arc, collected: false });
      }
    }

    pushParticle(pt) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length - MAX_PARTICLES + 1);
      }
      this.particles.push(pt);
    }

    spawnSnowBurst(x, y, count, color = '#ffffff') {
      for (let i = 0; i < count; i++) {
        const a = -Math.PI * Math.random();
        const sp = 60 + Math.random() * 200;
        this.pushParticle({
          x, y,
          vx: Math.cos(a) * sp - 40,
          vy: Math.sin(a) * sp - 30,
          size: 3 + Math.random() * 4.5,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          color,
          gravity: 480
        });
      }
    }

    spawnWoodBurst(x, y, count) {
      const colors = ['#a86832', '#7c481f', '#d49a5a', '#ffffff'];
      for (let i = 0; i < count; i++) {
        this.pushParticle({
          x: x + (Math.random() - 0.5) * 60,
          y: y + (Math.random() - 0.5) * 30,
          vx: 110 + Math.random() * 280,
          vy: -140 - Math.random() * 260,
          size: 5 + Math.random() * 7,
          life: 0.7 + Math.random() * 0.45,
          maxLife: 1.15,
          color: colors[i % colors.length],
          gravity: 640,
          rect: true
        });
      }
    }

    spawnFlameTrail(x, y) {
      const m = this.multiplier;
      const color = m >= 7 ? '#66f7ff' : (m >= 4 ? '#00c6ff' : '#ff9f1c');
      const core = m >= 4 ? '#ffffff' : '#ffe066';
      this.pushParticle({
        x: x - 12 + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: -90 - Math.random() * 110,
        vy: (Math.random() - 0.5) * 55,
        size: 5 + Math.random() * 7,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
        color: Math.random() < 0.35 ? core : color,
        gravity: -60
      });
    }

    spawnPopup(x, y, text, color = '#ffd43b') {
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.splice(0, this.popups.length - MAX_POPUPS + 1);
      }
      this.popups.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
    }

    getSpeedProfile() {
      const p = this.player;
      let base = 400;
      let max = 565;
      if (p.mount === 'penguin') { base = 520; max = 690; }
      else if (p.mount === 'yeti_stand') { base = 565; max = 735; }
      else if (p.mount === 'yeti_slide') { base = 635; max = 795; }
      else if (p.mount === 'eagle') { base = 585; max = 765; }
      else if (p.mount === 'snowmobile') { base = 690; max = 885; }

      if (this.boostTimer > 0) {
        const boostBonus = 155 + Math.min(6, this.multiplier) * 20;
        base += boostBonus;
        max += boostBonus;
      }
      return { base, max };
    }

    finishRecover() {
      const p = this.player;
      p.wipedOut = false;
      p.recoverProgress = 0;
      p.vx = Math.max(p.vx, 420);
      p.vy = -210;
      p.onGround = false;
      p.angle = getTerrainSlope(p.x);
      p.invulnTimer = 1.0;
      p.flipGuardTimer = 0.2;
      this.recoverBanner.classList.remove('show');
      this.audio.jump();
      this.spawnSnowBurst(p.x, p.y, 14, '#ffffff');
      this.spawnPopup(p.x, p.y - 46, '迅速起身！', '#63e6be');
    }

    triggerWipeout() {
      const p = this.player;
      p.wipedOut = true;
      p.recoverProgress = 0;
      p.vx = Math.max(125, p.vx * 0.36);
      p.vy = 0;
      p.onGround = true;
      this.multiplier = 1;
      this.boostTimer = 0;
      this.shake(0.28, 8);
      this.audio.wipeout();
      this.spawnSnowBurst(p.x, p.y + 10, 22, '#ffffff');
      this.recoverBanner.classList.add('show');
      this.recoverFill.style.width = '0%';
    }

    handleObstacleHit(obs) {
      const p = this.player;
      if (p.invulnTimer > 0) return;

      if (this.boostTimer > 0 && this.multiplier >= 4) {
        obs.broken = true;
        const pts = 500 * this.multiplier;
        this.bonusScore += pts;
        this.shake(0.16, 6);
        this.audio.smash();
        this.spawnSnowBurst(obs.x, obs.y - 12, 16, '#8ce9ff');
        this.spawnPopup(obs.x, obs.y - 45, `烈焰碎石 +${pts}`, '#38d9ff');
        return;
      }

      if (p.mount === 'snowmobile') {
        obs.broken = true;
        this.shake(0.2, 7);
        this.audio.smash();
        this.spawnSnowBurst(obs.x, obs.y - 14, 16, '#dfe6f2');
        if (p.passengers.length > 0) {
          const lost = p.passengers.pop();
          p.invulnTimer = 0.7;
          this.spawnPopup(p.x, p.y - 54, `${this.mountLabel(lost)}挡下了撞击！`, '#ffd43b');
        } else {
          p.mount = 'none';
          p.vy = -310;
          p.onGround = false;
          p.invulnTimer = 0.9;
          this.spawnPopup(p.x, p.y - 54, '摩托报废 · 安全弹射！', '#ff9f1c');
        }
        return;
      }

      if (p.mount === 'yeti_stand') {
        obs.broken = true;
        this.shake(0.2, 7);
        this.audio.smash();
        if (p.passengers.length > 0) {
          p.passengers.pop();
          p.invulnTimer = 0.7;
          this.spawnPopup(p.x, p.y - 58, '企鹅替你挡了一击！', '#ffd43b');
        } else {
          p.mount = 'yeti_slide';
          p.vx += 75;
          p.invulnTimer = 0.75;
          this.spawnPopup(p.x, p.y - 58, '雪怪肚皮暴走！', '#38d9ff');
        }
        return;
      }

      if (p.mount === 'yeti_slide' || p.mount === 'penguin' || p.mount === 'eagle') {
        obs.broken = true;
        const old = p.mount;
        p.mount = 'none';
        p.passengers = [];
        p.vy = -270;
        p.onGround = false;
        p.invulnTimer = 0.85;
        this.shake(0.18, 6);
        this.audio.smash();
        this.spawnSnowBurst(obs.x, obs.y - 12, 16, '#ffffff');
        this.spawnPopup(p.x, p.y - 52, `${this.mountLabel(old)}护盾抵消！`, '#63e6be');
        return;
      }

      obs.broken = true;
      this.triggerWipeout();
    }

    mountLabel(id) {
      const map = {
        none: '奶蛙双板',
        penguin: '企鹅',
        yeti: '雪怪',
        yeti_stand: '雪怪',
        yeti_slide: '肚皮雪怪',
        eagle: '老鹰',
        snowmobile: '雪地摩托'
      };
      return map[id] || id;
    }

    pickMount(type) {
      const p = this.player;
      this.audio.mount();
      this.bonusScore += 450 * this.multiplier;

      if (type === 'snowmobile') {
        const carry = [];
        if (p.mount === 'penguin') carry.push('penguin');
        if (p.mount === 'yeti_stand' || p.mount === 'yeti_slide') {
          carry.push('yeti');
          if (p.passengers.includes('penguin')) carry.push('penguin');
        }
        if (p.mount === 'eagle') carry.push('eagle');
        p.mount = 'snowmobile';
        p.passengers = carry.slice(0, 3);
        p.vx = Math.max(p.vx, 720);
        this.spawnPopup(p.x, p.y - 56, '🏍 雪地摩托全速冲刺！', '#ffd43b');
        return;
      }

      if (p.mount === 'snowmobile') {
        if (p.passengers.length < 3 && !p.passengers.includes(type)) {
          p.passengers.push(type);
          p.vx += 55;
          this.spawnPopup(p.x, p.y - 58, `叠乘 +1 ${this.mountLabel(type)}！`, '#63e6be');
        } else {
          const pts = 600 * this.multiplier;
          this.bonusScore += pts;
          this.spawnPopup(p.x, p.y - 58, `满员加速 +${pts}`, '#38d9ff');
        }
        return;
      }

      if (type === 'yeti') {
        const hadPenguin = p.mount === 'penguin';
        p.mount = 'yeti_stand';
        p.passengers = hadPenguin ? ['penguin'] : [];
        p.vx = Math.max(p.vx, 580);
        this.spawnPopup(p.x, p.y - 58, hadPenguin ? '🦍 雪怪 + 企鹅双叠乘！' : '🦍 骑上暴走雪怪！', '#38d9ff');
        return;
      }

      if (type === 'penguin') {
        if (p.mount === 'yeti_stand' || p.mount === 'yeti_slide') {
          if (!p.passengers.includes('penguin')) {
            p.passengers.push('penguin');
            p.vx += 55;
            this.spawnPopup(p.x, p.y - 58, '🐧 企鹅跳上雪怪肩头！', '#63e6be');
          }
        } else if (p.mount === 'none') {
          p.mount = 'penguin';
          p.vx = Math.max(p.vx, 530);
          this.spawnPopup(p.x, p.y - 52, '🐧 企鹅滑行加速！', '#38d9ff');
        }
        return;
      }

      if (type === 'eagle') {
        p.mount = 'eagle';
        p.passengers = [];
        p.onGround = false;
        p.vy = -260;
        p.vx = Math.max(p.vx, 600);
        this.spawnPopup(p.x, p.y - 58, '🦅 抓住老鹰起飞！长按爬升', '#ffd43b');
      }
    }

    update(dt) {
      this.time += dt;

      for (let i = 0; i < this.snowflakes.length; i++) {
        const s = this.snowflakes[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.x < -10) s.x = this.viewW + 10;
        if (s.y > this.viewH + 10) { s.y = -10; s.x = Math.random() * this.viewW; }
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += pt.gravity * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 42 * dt;
        pop.life -= dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }

      if (this.phase !== 'playing') {
        this.audio.updateSlide(false, 0, false);
        return;
      }

      const p = this.player;
      p.animPhase += dt * (p.vx * 0.025 + 4);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.flipGuardTimer > 0) p.flipGuardTimer = Math.max(0, p.flipGuardTimer - dt);
      if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
      if (this.coinStreakTimer > 0) {
        this.coinStreakTimer -= dt;
        if (this.coinStreakTimer <= 0) this.coinStreak = 0;
      }

      p.squashX += (1 - p.squashX) * Math.min(1, dt * 12);
      p.squashY += (1 - p.squashY) * Math.min(1, dt * 12);

      const speedProf = this.getSpeedProfile();
      const slope = getTerrainSlope(p.x);

      if (p.wipedOut) {
        p.vx += (115 - p.vx) * Math.min(1, dt * 3.5);
        p.x += p.vx * dt;
        p.y = getTerrainY(p.x) - 18;
        p.angle = slope + Math.sin(this.time * 18) * 0.12;
        p.recoverProgress += dt * 0.22;
        this.recoverFill.style.width = `${Math.min(100, p.recoverProgress * 100)}%`;
        if (p.recoverProgress >= 1) this.finishRecover();
      } else {
        const slopeAccel = Math.sin(slope) * 460;
        if (p.onGround) {
          p.vx += slopeAccel * dt;
          if (p.vx < speedProf.base) {
            p.vx += (speedProf.base - p.vx) * Math.min(1, dt * 2.8);
          } else if (p.vx > speedProf.max) {
            p.vx += (speedProf.max - p.vx) * Math.min(1, dt * 1.4);
          }
        } else {
          p.vx += (speedProf.base - p.vx) * Math.min(1, dt * 0.35);
        }

        if (p.mount === 'eagle' && !p.onGround) {
          const grav = this.isHolding ? 260 : 880;
          p.vy += grav * dt;
          if (this.isHolding) p.vy -= 420 * dt;
          p.vy = clamp(p.vy, -380, 560);
          if (p.vy > 180) p.vx = Math.min(speedProf.max + 150, p.vx + 220 * dt);
          const targetAng = clamp(Math.atan2(p.vy, p.vx), -0.55, 0.65);
          p.angle += (targetAng - p.angle) * Math.min(1, dt * 9);
        } else if (!p.onGround) {
          p.airTime += dt;
          p.vy += 1260 * dt;
          if (this.isHolding && p.airTime > 0.05 && !(p.flipGuardTimer > 0)) {
            const spinRate = p.mount === 'snowmobile'
              ? -4.9
              : (p.mount === 'yeti_stand' || p.mount === 'yeti_slide' ? -5.3 : -6.1);
            p.angle += spinRate * dt;
            p.flipAccum += Math.abs(spinRate * dt);
            if (p.flipAccum >= Math.PI * 1.82) {
              p.flipAccum -= Math.PI * 2;
              p.flipsThisJump += 1;
              this.flipsTotal += 1;
              this.spawnPopup(p.x, p.y - 54, p.flipsThisJump > 1 ? `${p.flipsThisJump}周后空翻！` : '后空翻！', '#ffd43b');
            }
          } else {
            let diff = slope - p.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < 1.15) {
              p.angle += diff * Math.min(1, dt * 5.2);
            }
          }
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const groundY = getTerrainY(p.x) - this.getMountHeightOffset();
        if (p.y >= groundY) {
          if (!p.onGround) {
            let rel = p.angle - slope;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;

            if (p.mount !== 'eagle' && Math.abs(rel) > 0.96 && p.airTime > 0.22) {
              p.y = groundY;
              if (p.mount !== 'none') {
                const old = p.mount;
                p.mount = 'none';
                p.passengers = [];
                p.vy = -220;
                p.angle = slope;
                this.shake(0.2, 6);
                this.audio.smash();
                this.spawnPopup(p.x, p.y - 52, `${this.mountLabel(old)}替你缓冲落地！`, '#ffd43b');
              } else {
                this.triggerWipeout();
              }
            } else {
              p.y = groundY;
              p.vy = 0;
              p.onGround = true;
              p.angle = slope;
              p.squashX = 1.2;
              p.squashY = 0.82;
              this.spawnSnowBurst(p.x, p.y + 16, 10, '#ffffff');

              if (p.flipsThisJump > 0) {
                this.multiplier = Math.min(8, this.multiplier + p.flipsThisJump);
                if (this.multiplier > this.maxMultiplier) this.maxMultiplier = this.multiplier;
                this.boostTimer = Math.max(this.boostTimer, 2.8 + p.flipsThisJump * 0.9);
                const pts = 500 * p.flipsThisJump * this.multiplier;
                this.bonusScore += pts;
                p.vx += 130 + p.flipsThisJump * 45;
                this.audio.flipLand(this.multiplier);
                this.shake(0.14, 4);
                const flameName = this.multiplier >= 7 ? '极光狂飙' : (this.multiplier >= 4 ? '蓝焰冲刺' : '烈焰加速');
                this.spawnPopup(p.x, p.y - 58, `🔥 ${flameName} ×${this.multiplier} (+${pts})`, this.multiplier >= 4 ? '#38d9ff' : '#ffd43b');
              } else if (p.mount === 'eagle' && p.airTime > 0.7) {
                this.boostTimer = Math.max(this.boostTimer, 1.4);
              }
              p.flipsThisJump = 0;
              p.flipAccum = 0;
            }
          } else {
            const nextSlope = getTerrainSlope(p.x + 18);
            if (nextSlope - slope > 0.13 && p.vx > 520) {
              p.onGround = false;
              p.vy = Math.sin(slope) * p.vx - 85;
            } else {
              p.y = groundY;
              p.vy = 0;
              p.angle = slope;
            }
          }
        } else {
          p.onGround = false;
        }

        if (p.onGround && Math.random() < 0.65) {
          this.pushParticle({
            x: p.x - 18,
            y: p.y + 18,
            vx: -p.vx * 0.28 - Math.random() * 60,
            vy: -45 - Math.random() * 80,
            size: 2.5 + Math.random() * 3.5,
            life: 0.35,
            maxLife: 0.35,
            color: '#f0f8ff',
            gravity: 340
          });
        }
        if (this.boostTimer > 0) this.spawnFlameTrail(p.x, p.y + 4);
      }

      // Scarf physics
      const neckX = p.x - Math.cos(p.angle) * 6 + Math.sin(p.angle) * 14;
      const neckY = p.y - Math.sin(p.angle) * 6 - Math.cos(p.angle) * 14;
      p.scarf[0].x = neckX;
      p.scarf[0].y = neckY;
      for (let i = 1; i < p.scarf.length; i++) {
        const prev = p.scarf[i - 1];
        const cur = p.scarf[i];
        cur.x -= p.vx * dt * 0.45;
        cur.y += Math.sin(this.time * 16 + i * 1.1) * 45 * dt;
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const d = Math.hypot(dx, dy) || 1;
        cur.x = prev.x + (dx / d) * 8;
        cur.y = prev.y + (dy / d) * 8;
      }

      this.updateEntities(dt);

      const distM = Math.max(0, Math.floor(p.x / 28));
      const avSpeed = 365 + Math.min(255, distM * 0.14);
      this.avalancheX += avSpeed * dt;
      if (p.x - this.avalancheX > 760) this.avalancheX = p.x - 760;
      this.avalancheRoll += dt * 7.5;

      const gapM = Math.max(0, Math.round((p.x - this.avalancheX - 75) / 16));
      if (gapM < 42) {
        this.avalancheAlert.classList.add('show');
        this.avalancheDist.textContent = `${gapM}m`;
      } else {
        this.avalancheAlert.classList.remove('show');
      }

      if (this.avalancheX + 70 >= p.x) {
        this.triggerGameOver();
        return;
      }

      const targetZoom = clamp(1.04 - (p.vx - 400) / 2100 - (p.onGround ? 0 : 0.05), 0.76, 1.04);
      this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 3.5);
      const lookAhead = this.viewW * 0.27 / this.camZoom;
      const targetCamX = p.x - lookAhead;
      const targetCamY = p.y - (this.viewH * 0.56) / this.camZoom;
      this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8.5);
      this.camY += (targetCamY - this.camY) * Math.min(1, dt * 6.5);

      // Authentic Ski Safari score scale (aligns seamlessly with player-store COIN_PROFILES)
      this.score = Math.floor(distM * 10 + this.bonusScore);
      this.populateAhead();
      this.audio.updateSlide(p.onGround && !p.wipedOut, p.vx, true);
      this.updateHud();
    }

    getMountHeightOffset() {
      const m = this.player.mount;
      if (m === 'yeti_stand') return 36;
      if (m === 'snowmobile') return 26;
      if (m === 'penguin' || m === 'yeti_slide') return 22;
      return 24;
    }

    updateEntities(dt) {
      const p = this.player;
      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        if (e.x < this.avalancheX - 300 || e.x > p.x + 1800) continue;

        if (e.type === 'penguin' && !e.picked) {
          e.x += e.vx * dt;
          e.y = getTerrainY(e.x) - 16;
          e.anim += dt * 8;
          if (!p.wipedOut && Math.hypot(p.x - e.x, p.y - e.y) < 42) {
            e.picked = true;
            this.pickMount('penguin');
          }
        } else if (e.type === 'yeti' && !e.picked) {
          e.x += e.vx * dt;
          e.y = getTerrainY(e.x) - 34;
          e.anim += dt * 6.5;
          if (!p.wipedOut && Math.hypot(p.x - e.x, p.y - e.y) < 52) {
            e.picked = true;
            this.pickMount('yeti');
          }
        } else if (e.type === 'eagle' && !e.picked) {
          e.x += e.vx * dt;
          e.anim += dt * 7;
          e.y += Math.sin(e.anim) * 28 * dt;
          if (!p.wipedOut && Math.hypot(p.x - e.x, p.y - e.y) < 50) {
            e.picked = true;
            this.pickMount('eagle');
          }
        } else if (e.type === 'snowmobile' && !e.picked) {
          e.x += e.vx * dt;
          e.y = getTerrainY(e.x) - 22;
          if (!p.wipedOut && Math.hypot(p.x - e.x, p.y - e.y) < 52) {
            e.picked = true;
            this.pickMount('snowmobile');
          }
        } else if (e.type === 'coin' && !e.collected) {
          if (Math.hypot(p.x - e.x, p.y - e.y) < 38) {
            e.collected = true;
            this.coins += 1;
            this.coinStreak += 1;
            this.coinStreakTimer = 1.2;
            this.bonusScore += 50 * this.multiplier;
            this.audio.coin(this.coinStreak);
            this.spawnSnowBurst(e.x, e.y, 5, '#ffe066');
          }
        } else if (e.type === 'rock' && !e.broken) {
          if (Math.hypot(p.x - e.x, p.y - (e.y - e.r * 0.5)) < e.r + 16) {
            this.handleObstacleHit(e);
          }
        } else if (e.type === 'cabin' && !e.smashed) {
          const dx = p.x - e.x;
          const roofY = e.y - e.h;
          if (Math.abs(dx) < e.w * 0.52 && p.y > roofY - 18 && p.y < e.y + 10) {
            e.smashed = true;
            p.vy = -340;
            p.vx += 95;
            p.onGround = false;
            const pts = 800 * this.multiplier;
            this.bonusScore += pts;
            this.shake(0.22, 7);
            this.audio.cabinBreak();
            this.spawnWoodBurst(e.x, roofY + 12, 16);
            this.spawnPopup(e.x, roofY - 24, `冲破木屋！+${pts}`, '#ffd43b');
          }
        } else if (e.type === 'ice') {
          if (p.onGround && !p.wipedOut && Math.abs(p.x - e.x) < e.w * 0.5) {
            p.vx += 240 * dt;
          }
        }
      }
    }

    triggerGameOver() {
      this.phase = 'gameover';
      this.audio.updateSlide(false, 0, false);
      this.audio.gameOver();
      this.recoverBanner.classList.remove('show');
      this.avalancheAlert.classList.remove('show');

      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try { localStorage.setItem(BEST_KEY, String(this.bestScore)); } catch (_) {}
      }

      const distM = Math.max(0, Math.floor(this.player.x / 28));
      const biome = this.getBiomeName(distM);
      document.getElementById('resScore').textContent = String(this.score);
      document.getElementById('resBest').textContent = `历史最高：${this.bestScore}`;
      document.getElementById('resDist').textContent = `${distM}m`;
      document.getElementById('resFlips').textContent = String(this.flipsTotal);
      document.getElementById('resCoins').textContent = String(this.coins);
      document.getElementById('resMaxMult').textContent = `×${this.maxMultiplier}`;

      const quote = distM >= 1500
        ? '奶蛙已经化身雪山传说！极光都被你甩在身后！'
        : (distM >= 600 ? '后空翻与叠乘越来越丝滑了，冲击 1500m 极光段吧！' : '多用空中长按后空翻叠加蓝焰，撞石也能直接碎掉！');
      document.getElementById('overQuote').textContent = quote;

      const coinBanner = document.getElementById('resCoinBanner');
      coinBanner.classList.add('hidden');

      if (this.score > 0 && window.PlayroomStore && typeof window.PlayroomStore.submitScore === 'function') {
        try {
          const res = window.PlayroomStore.submitScore('naiwa-slope', this.score, {
            distanceM: distM,
            maxMultiplier: this.maxMultiplier,
            biome,
            flips: this.flipsTotal
          });
          const earned = res && res.coins ? res.coins.earned : 0;
          if (earned > 0) {
            coinBanner.textContent = `🪙 本局获得 +${earned} 奶盖币`;
            coinBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.overOverlay.classList.remove('hidden');
    }

    updateHud() {
      const distM = Math.max(0, Math.floor(this.player.x / 28));
      this.hudScore.textContent = String(this.score);
      this.hudDist.textContent = `${distM}m`;
      this.hudCoins.textContent = String(this.coins);
      this.hudMult.textContent = `×${this.multiplier}`;
      this.hudMult.className = 'mult-badge' + (this.multiplier >= 7 ? ' super' : (this.multiplier >= 4 ? ' blue' : ''));

      const p = this.player;
      const mText = {
        none: '🎿 奶蛙双板滑行',
        penguin: '🐧 骑乘企鹅（1次护盾）',
        yeti_stand: '🦍 暴走雪怪（站立形态）',
        yeti_slide: '🦍 暴走雪怪（肚皮速滑）',
        eagle: '🦅 老鹰翱翔（长按爬升）',
        snowmobile: '🏍 雪地摩托全速模式'
      }[p.mount] || '🎿 奶蛙滑行';
      const extra = p.passengers.length > 0 ? ` + ${p.passengers.map((id) => this.mountLabel(id)).join('+')}` : '';
      this.hudMount.textContent = mText + extra;
    }

    // --- Rendering ---
    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const distM = Math.max(0, this.player.x / 28);
      this.drawSkyAndMountains(ctx, distM);

      ctx.save();
      let sx = 0, sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * this.shakeMag * 2;
        sy = (Math.random() - 0.5) * this.shakeMag * 2;
      }
      ctx.translate(sx, sy);
      ctx.scale(this.camZoom, this.camZoom);
      ctx.translate(-this.camX, -this.camY);

      this.drawTerrain(ctx);
      this.drawStartCabin(ctx);
      this.drawEntities(ctx);
      this.drawPlayerRig(ctx);
      this.drawAvalanche(ctx);
      this.drawParticles(ctx);
      this.drawPopups(ctx);

      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (let i = 0; i < this.snowflakes.length; i++) {
        const s = this.snowflakes[i];
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    drawSkyAndMountains(ctx, distM) {
      const cycle = distM % 2800;
      let topCol, botCol, mtnFar, mtnNear, nightAmt = 0;
      if (cycle < 900) {
        const t = cycle / 900;
        topCol = lerpColor('#2b6cb0', '#4a7cc7', t);
        botCol = lerpColor('#bfe6ff', '#ffe2b8', Math.max(0, (t - 0.65) / 0.35));
        mtnFar = '#7ba8d9';
        mtnNear = '#5680b3';
      } else if (cycle < 1800) {
        const t = (cycle - 900) / 900;
        topCol = lerpColor('#4a7cc7', '#1a1b4b', t);
        botCol = lerpColor('#ff9a62', '#4a2b6b', t);
        mtnFar = lerpColor('#8c6d9c', '#2d2d63', t);
        mtnNear = lerpColor('#5a4673', '#1c224a', t);
        nightAmt = Math.max(0, (t - 0.55) / 0.45);
      } else {
        const t = (cycle - 1800) / 1000;
        topCol = lerpColor('#1a1b4b', '#2b6cb0', Math.max(0, (t - 0.72) / 0.28));
        botCol = lerpColor('#283c73', '#bfe6ff', Math.max(0, (t - 0.72) / 0.28));
        mtnFar = '#2d3b6e';
        mtnNear = '#1b2852';
        nightAmt = 1 - Math.max(0, (t - 0.7) / 0.3);
      }

      const skyGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      skyGrad.addColorStop(0, topCol);
      skyGrad.addColorStop(1, botCol);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      if (nightAmt > 0.05) {
        ctx.save();
        ctx.globalAlpha = nightAmt * 0.7;
        const aurGrad = ctx.createLinearGradient(0, 20, this.viewW, 180);
        aurGrad.addColorStop(0, 'rgba(0, 245, 160, 0)');
        aurGrad.addColorStop(0.35, 'rgba(0, 245, 160, 0.36)');
        aurGrad.addColorStop(0.65, 'rgba(0, 217, 245, 0.34)');
        aurGrad.addColorStop(1, 'rgba(130, 80, 255, 0)');
        ctx.fillStyle = aurGrad;
        ctx.beginPath();
        ctx.moveTo(0, 120);
        for (let x = 0; x <= this.viewW; x += 40) {
          ctx.lineTo(x, 78 + Math.sin(x * 0.008 + this.time * 1.2) * 28);
        }
        ctx.lineTo(this.viewW, 185);
        ctx.lineTo(0, 185);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 244, 196, 0.9)';
        ctx.beginPath();
        ctx.arc(this.viewW * 0.78, 86, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 244, 196, 0.22)';
        ctx.beginPath();
        ctx.arc(this.viewW * 0.78, 86, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      this.drawMountainLayer(ctx, this.camX * 0.12, this.viewH * 0.62, 190, 280, mtnFar, true);
      this.drawMountainLayer(ctx, this.camX * 0.26, this.viewH * 0.74, 130, 210, mtnNear, false);
    }

    drawMountainLayer(ctx, offset, baseY, amp, span, color, snowCaps) {
      const startIdx = Math.floor(offset / span) - 1;
      const count = Math.ceil(this.viewW / span) + 3;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-40, this.viewH + 20);
      for (let i = 0; i <= count; i++) {
        const idx = startIdx + i;
        const px = idx * span - offset;
        const h = amp * (0.65 + 0.35 * Math.sin(idx * 2.13));
        ctx.lineTo(px, baseY - h);
        ctx.lineTo(px + span * 0.5, baseY - h * 0.28);
      }
      ctx.lineTo(this.viewW + 40, this.viewH + 20);
      ctx.closePath();
      ctx.fill();

      if (snowCaps) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        for (let i = 0; i <= count; i++) {
          const idx = startIdx + i;
          const px = idx * span - offset;
          const h = amp * (0.65 + 0.35 * Math.sin(idx * 2.13));
          ctx.beginPath();
          ctx.moveTo(px, baseY - h);
          ctx.lineTo(px - span * 0.14, baseY - h * 0.72);
          ctx.lineTo(px, baseY - h * 0.78);
          ctx.lineTo(px + span * 0.14, baseY - h * 0.71);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    drawTerrain(ctx) {
      const leftX = this.camX - 120;
      const rightX = this.camX + this.viewW / this.camZoom + 180;
      const step = 20;

      const firstTree = Math.floor(leftX / 150) * 150;
      for (let tx = firstTree; tx <= rightX; tx += 150) {
        const seed = Math.sin(tx * 0.037);
        if (seed < -0.25) continue;
        const ty = getTerrainY(tx);
        const scale = 0.75 + (seed + 1) * 0.32;
        this.drawPineTree(ctx, tx, ty + 4, scale);
      }

      ctx.beginPath();
      ctx.moveTo(leftX, getTerrainY(leftX));
      for (let x = leftX; x <= rightX; x += step) {
        ctx.lineTo(x, getTerrainY(x));
      }
      ctx.lineTo(rightX, this.camY + this.viewH / this.camZoom + 480);
      ctx.lineTo(leftX, this.camY + this.viewH / this.camZoom + 480);
      ctx.closePath();

      const snowGrad = ctx.createLinearGradient(0, this.camY, 0, this.camY + this.viewH / this.camZoom + 260);
      snowGrad.addColorStop(0, '#ffffff');
      snowGrad.addColorStop(0.45, '#e7f4ff');
      snowGrad.addColorStop(1, '#bdd9f5');
      ctx.fillStyle = snowGrad;
      ctx.fill();

      ctx.beginPath();
      for (let x = leftX; x <= rightX; x += step) {
        const y = getTerrainY(x);
        if (x === leftX) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#cde6ff';
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    drawPineTree(ctx, x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = '#5c4033';
      ctx.fillRect(-5, -24, 10, 26);

      const layers = [
        { y: -22, w: 32, h: 34, c: '#1f5446' },
        { y: -44, w: 26, h: 30, c: '#276857' },
        { y: -64, w: 19, h: 24, c: '#307d69' }
      ];
      layers.forEach((l) => {
        ctx.fillStyle = l.c;
        ctx.beginPath();
        ctx.moveTo(0, l.y - l.h);
        ctx.lineTo(-l.w, l.y);
        ctx.lineTo(l.w, l.y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#f1f8ff';
        ctx.beginPath();
        ctx.moveTo(0, l.y - l.h);
        ctx.lineTo(-l.w * 0.45, l.y - l.h * 0.48);
        ctx.lineTo(l.w * 0.45, l.y - l.h * 0.48);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }

    drawStartCabin(ctx) {
      const cx = this.startCabinX;
      if (cx < this.camX - 240) return;
      const cy = getTerrainY(cx);
      const slope = getTerrainSlope(cx);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(slope);

      ctx.fillStyle = '#8b5229';
      roundRect(ctx, -64, -74, 128, 76, 6);
      ctx.fill();
      ctx.strokeStyle = '#573116';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffe58f';
      roundRect(ctx, -20, -52, 34, 28, 4);
      ctx.fill();
      ctx.strokeStyle = '#573116';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (!this.startCabinBroken) {
        ctx.fillStyle = '#c0392b';
        ctx.beginPath();
        ctx.moveTo(-78, -70);
        ctx.lineTo(0, -116);
        ctx.lineTo(78, -70);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-78, -70);
        ctx.lineTo(0, -116);
        ctx.lineTo(78, -70);
        ctx.lineTo(66, -63);
        ctx.lineTo(0, -101);
        ctx.lineTo(-66, -63);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawEntities(ctx) {
      const leftX = this.camX - 160;
      const rightX = this.camX + this.viewW / this.camZoom + 200;

      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        if (e.x < leftX || e.x > rightX) continue;

        if (e.type === 'ice') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(getTerrainSlope(e.x));
          ctx.fillStyle = 'rgba(90, 210, 255, 0.55)';
          roundRect(ctx, -e.w / 2, -5, e.w, 10, 5);
          ctx.fill();
          ctx.restore();
        } else if (e.type === 'sign') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.fillStyle = '#6e4727';
          ctx.fillRect(-3, -52, 6, 54);
          ctx.fillStyle = '#ffd43b';
          roundRect(ctx, -28, -68, 56, 24, 6);
          ctx.fill();
          ctx.strokeStyle = '#6e4727';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#1d273b';
          ctx.font = '900 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(e.label, 0, -56);
          ctx.restore();
        } else if (e.type === 'rock' && !e.broken) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.fillStyle = '#6c7a89';
          ctx.beginPath();
          ctx.moveTo(-e.r, 6);
          ctx.lineTo(-e.r * 0.72, -e.r * 0.85);
          ctx.lineTo(e.r * 0.15, -e.r * 1.05);
          ctx.lineTo(e.r * 0.88, -e.r * 0.52);
          ctx.lineTo(e.r, 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#434f5c';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-e.r * 0.65, -e.r * 0.68);
          ctx.lineTo(e.r * 0.15, -e.r * 1.05);
          ctx.lineTo(e.r * 0.68, -e.r * 0.58);
          ctx.lineTo(e.r * 0.1, -e.r * 0.42);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (e.type === 'cabin' && !e.smashed) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(getTerrainSlope(e.x));
          ctx.fillStyle = '#9b5c2e';
          roundRect(ctx, -e.w / 2, -e.h, e.w, e.h + 4, 6);
          ctx.fill();
          ctx.strokeStyle = '#5c3416';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#ffe58f';
          ctx.fillRect(-16, -48, 32, 24);
          ctx.fillStyle = '#d64541';
          ctx.beginPath();
          ctx.moveTo(-e.w * 0.6, -e.h + 4);
          ctx.lineTo(0, -e.h - 32);
          ctx.lineTo(e.w * 0.6, -e.h + 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (e.type === 'coin' && !e.collected) {
          const bob = Math.sin(this.time * 6 + e.x * 0.04) * 3;
          ctx.save();
          ctx.translate(e.x, e.y + bob);
          ctx.fillStyle = '#ffd43b';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d98200';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = '#fff5b8';
          ctx.beginPath();
          ctx.arc(-3, -3, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (e.type === 'penguin' && !e.picked) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(getTerrainSlope(e.x));
          this.drawPenguinSprite(ctx, 1, e.anim);
          ctx.restore();
        } else if (e.type === 'yeti' && !e.picked) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(getTerrainSlope(e.x));
          this.drawYetiSprite(ctx, false, e.anim);
          ctx.restore();
        } else if (e.type === 'eagle' && !e.picked) {
          ctx.save();
          ctx.translate(e.x, e.y);
          this.drawEagleSprite(ctx, e.anim);
          ctx.restore();
        } else if (e.type === 'snowmobile' && !e.picked) {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(getTerrainSlope(e.x));
          this.drawSnowmobileSprite(ctx);
          ctx.restore();
        }
      }
    }

    // --- Fine 2D Naiwa Character Rig (faithful to 3-view reference) ---
    drawNaiwaCharacter(ctx, opts = {}) {
      const {
        mood = 'happy',
        onSkis = true,
        anim = 0,
        inAir = false,
        wipedOut = false,
        scale = 1
      } = opts;

      ctx.save();
      ctx.scale(scale, scale);

      if (wipedOut) {
        ctx.rotate(1.45);
        ctx.translate(0, 8);
      }

      if (onSkis) {
        ctx.save();
        ctx.fillStyle = '#e63946';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-26, 22);
        ctx.lineTo(24, 22);
        ctx.quadraticCurveTo(34, 21, 37, 13);
        ctx.lineTo(33, 12);
        ctx.quadraticCurveTo(29, 18, 22, 18);
        ctx.lineTo(-26, 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-14, 19, 26, 2);
        ctx.restore();
      }

      const armSwing = inAir ? -0.95 : Math.sin(anim) * 0.25 - 0.25;
      ctx.save();
      ctx.translate(4, -8);
      ctx.rotate(armSwing - 0.35);
      this.drawNaiwaLimb(ctx, 0, 0, 12, 16, 5.5, true);
      ctx.restore();

      const legBend = inAir ? 0.25 : Math.sin(anim) * 0.14;
      ctx.save();
      ctx.translate(-5, 9);
      ctx.rotate(-legBend);
      this.drawNaiwaLeg(ctx, true);
      ctx.restore();

      ctx.save();
      ctx.translate(5, 9);
      ctx.rotate(legBend);
      this.drawNaiwaLeg(ctx, false);
      ctx.restore();

      const bodyGrad = ctx.createRadialGradient(-4, -22, 4, 0, -4, 34);
      bodyGrad.addColorStop(0, '#fff27a');
      bodyGrad.addColorStop(0.55, '#ffd43b');
      bodyGrad.addColorStop(1, '#e89b14');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#996515';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.bezierCurveTo(12, -34, 15, -24, 17, -15);
      ctx.bezierCurveTo(23, -4, 24, 11, 12, 15);
      ctx.bezierCurveTo(5, 17, -7, 17, -13, 14);
      ctx.bezierCurveTo(-23, 9, -20, -6, -14, -17);
      ctx.bezierCurveTo(-11, -26, -10, -34, 0, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const bellyGrad = ctx.createRadialGradient(4, -3, 2, 4, 1, 16);
      bellyGrad.addColorStop(0, '#fffdf5');
      bellyGrad.addColorStop(0.75, '#fbf0d4');
      bellyGrad.addColorStop(1, '#ecd6a7');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(5, 1, 13.5, 11.2, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.ellipse(-3, -27, 6, 3.2, -0.25, 0, Math.PI * 2);
      ctx.fill();

      const drawEye = (ex, ey, r) => {
        if (mood === 'dizzy') {
          ctx.strokeStyle = '#2d3748';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(ex, ey, r * 0.9, 0, Math.PI * 1.6);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ex, ey, r * 0.45, 0.5, Math.PI * 2.1);
          ctx.stroke();
          return;
        }
        if (mood === 'sleep') {
          ctx.strokeStyle = '#4a3b1c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ex, ey + 1, r * 0.8, 0.15, Math.PI - 0.15);
          ctx.stroke();
          return;
        }
        ctx.fillStyle = '#75b847';
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#141923';
        ctx.beginPath();
        ctx.arc(ex + 0.9, ey, r * 0.66, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + 1.8, ey - 1.3, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      };

      drawEye(2.5, -22, 4.1);
      drawEye(12.2, -21.8, 3.8);

      ctx.strokeStyle = '#6b4714';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      if (mood === 'excited') {
        ctx.fillStyle = '#d9534f';
        ctx.beginPath();
        ctx.arc(8.5, -15.5, 4.2, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (mood === 'panic') {
        ctx.fillStyle = '#8b2635';
        ctx.beginPath();
        ctx.ellipse(8.5, -14.5, 3.2, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(8.2, -17, 4.4, 0.22 * Math.PI, 0.78 * Math.PI);
        ctx.stroke();
      }

      if (mood === 'excited') {
        ctx.fillStyle = 'rgba(255, 118, 117, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, -17, 3.2, 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(-9, -8);
      ctx.rotate(inAir ? -1.45 : (-armSwing - 0.15));
      this.drawNaiwaLimb(ctx, 0, 0, -4, 17, 5.8, false);
      ctx.restore();

      ctx.restore();
    }

    drawNaiwaLimb(ctx, x1, y1, x2, y2, w, isBack) {
      const g = ctx.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, isBack ? '#e8a81c' : '#ffd84d');
      g.addColorStop(0.62, isBack ? '#d49014' : '#f2b624');
      g.addColorStop(1, '#4b4333');
      ctx.strokeStyle = g;
      ctx.lineWidth = w * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    drawNaiwaLeg(ctx, isBack) {
      const g = ctx.createLinearGradient(0, 0, 0, 12);
      g.addColorStop(0, isBack ? '#df9f18' : '#f7bf26');
      g.addColorStop(0.75, '#7a6337');
      g.addColorStop(1, '#4b4333');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.lineTo(4.5, 10);
      ctx.lineTo(11, 12.5);
      ctx.lineTo(-4.5, 12.5);
      ctx.closePath();
      ctx.fill();
    }

    drawPenguinSprite(ctx, scale = 1, anim = 0) {
      ctx.save();
      ctx.scale(scale, scale);
      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.ellipse(0, 2, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(2, 6, 17, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.arc(17, -4, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(25, -5);
      ctx.lineTo(35, -1);
      ctx.lineTo(25, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(20, -6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(21, -6, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f3640';
      ctx.save();
      ctx.translate(2, 0);
      ctx.rotate(Math.sin(anim) * 0.35);
      ctx.beginPath();
      ctx.ellipse(-4, 4, 9, 4, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }

    drawYetiSprite(ctx, isBellySlide = false, anim = 0) {
      ctx.save();
      if (isBellySlide) {
        ctx.fillStyle = '#edf6ff';
        ctx.strokeStyle = '#9bb8d8';
        ctx.lineWidth = 2;
        roundRect(ctx, -34, -14, 66, 30, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7ea6cc';
        roundRect(ctx, 14, -10, 18, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#d4a373';
        ctx.beginPath(); ctx.moveTo(20, -12); ctx.lineTo(16, -24); ctx.lineTo(25, -13); ctx.fill();
        ctx.fillStyle = '#1e272e';
        ctx.beginPath(); ctx.arc(25, -4, 2.6, 0, Math.PI * 2); ctx.fill();
      } else {
        const bob = Math.sin(anim) * 3;
        ctx.translate(0, bob);
        ctx.fillStyle = '#3b82f6';
        roundRect(ctx, -32, 28, 72, 6, 3);
        ctx.fill();
        ctx.fillStyle = '#eef7ff';
        ctx.strokeStyle = '#99b8d9';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, -2, 26, 32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7ba7d1';
        roundRect(ctx, 4, -24, 20, 18, 7);
        ctx.fill();
        ctx.fillStyle = '#d4a373';
        ctx.beginPath(); ctx.moveTo(2, -26); ctx.lineTo(-8, -40); ctx.lineTo(10, -29); ctx.fill();
        ctx.beginPath(); ctx.moveTo(14, -27); ctx.lineTo(20, -40); ctx.lineTo(21, -26); ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath(); ctx.arc(17, -17, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11, -11, 10, 3);
      }
      ctx.restore();
    }

    drawEagleSprite(ctx, anim = 0) {
      ctx.save();
      const wingY = Math.sin(anim * 1.4) * 18;
      ctx.fillStyle = '#5c3a21';
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.quadraticCurveTo(-24, -24 - wingY * 0.7, -36, -6 - wingY);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7c4d2b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(18, -3, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb800';
      ctx.beginPath();
      ctx.moveTo(26, -5);
      ctx.lineTo(36, 0);
      ctx.lineTo(25, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(21, -5, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d5a34';
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.quadraticCurveTo(-12, -26 + wingY, -28, -4 + wingY);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawSnowmobileSprite(ctx) {
      ctx.save();
      ctx.fillStyle = '#1e293b';
      roundRect(ctx, -38, 8, 48, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      [-28, -14, 0].forEach((wx) => {
        ctx.beginPath(); ctx.arc(wx, 15, 4.5, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(14, 21); ctx.lineTo(44, 21); ctx.lineTo(52, 13); ctx.lineTo(47, 11); ctx.lineTo(41, 17); ctx.lineTo(14, 17);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.moveTo(-36, 10);
      ctx.lineTo(-26, -8);
      ctx.lineTo(14, -10);
      ctx.lineTo(38, 2);
      ctx.lineTo(34, 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 230, 255, 0.78)';
      ctx.beginPath();
      ctx.moveTo(10, -10); ctx.lineTo(24, -24); ctx.lineTo(28, -22); ctx.lineTo(20, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath(); ctx.arc(36, 3, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawPlayerRig(ctx) {
      const p = this.player;

      if (!p.wipedOut) {
        ctx.save();
        ctx.strokeStyle = this.boostTimer > 0 && this.multiplier >= 4 ? '#38d9ff' : '#e63946';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < p.scarf.length; i++) {
          const pt = p.scarf[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(p.squashX, p.squashY);

      const gapM = (p.x - this.avalancheX) / 16;
      let mood = 'happy';
      if (this.phase === 'title') mood = 'sleep';
      else if (p.wipedOut) mood = 'dizzy';
      else if (gapM < 28) mood = 'panic';
      else if (this.boostTimer > 0 || !p.onGround || p.mount !== 'none') mood = 'excited';

      if (p.mount === 'none') {
        this.drawNaiwaCharacter(ctx, { mood, onSkis: true, anim: p.animPhase, inAir: !p.onGround, wipedOut: p.wipedOut });
      } else if (p.mount === 'penguin') {
        this.drawPenguinSprite(ctx, 1.12, p.animPhase);
        ctx.save();
        ctx.translate(-2, -16);
        this.drawNaiwaCharacter(ctx, { mood, onSkis: false, anim: p.animPhase, inAir: !p.onGround, scale: 0.88 });
        ctx.restore();
      } else if (p.mount === 'yeti_stand') {
        this.drawYetiSprite(ctx, false, p.animPhase);
        ctx.save();
        ctx.translate(-6, -34);
        this.drawNaiwaCharacter(ctx, { mood, onSkis: false, anim: p.animPhase, inAir: !p.onGround, scale: 0.86 });
        ctx.restore();
        if (p.passengers.includes('penguin')) {
          ctx.save();
          ctx.translate(16, -24);
          this.drawPenguinSprite(ctx, 0.72, p.animPhase);
          ctx.restore();
        }
      } else if (p.mount === 'yeti_slide') {
        this.drawYetiSprite(ctx, true, p.animPhase);
        ctx.save();
        ctx.translate(-4, -22);
        this.drawNaiwaCharacter(ctx, { mood, onSkis: false, anim: p.animPhase, inAir: !p.onGround, scale: 0.86 });
        ctx.restore();
      } else if (p.mount === 'eagle') {
        ctx.save();
        ctx.translate(0, -34);
        this.drawEagleSprite(ctx, p.animPhase);
        ctx.restore();
        this.drawNaiwaCharacter(ctx, { mood, onSkis: true, anim: p.animPhase, inAir: true, scale: 0.92 });
      } else if (p.mount === 'snowmobile') {
        this.drawSnowmobileSprite(ctx);
        ctx.save();
        ctx.translate(4, -18);
        this.drawNaiwaCharacter(ctx, { mood, onSkis: false, anim: p.animPhase, inAir: !p.onGround, scale: 0.86 });
        ctx.restore();
        p.passengers.forEach((ps, idx) => {
          ctx.save();
          ctx.translate(-22 - idx * 14, -18 - idx * 4);
          if (ps === 'penguin') this.drawPenguinSprite(ctx, 0.76, p.animPhase);
          else if (ps === 'yeti') this.drawYetiSprite(ctx, true, p.animPhase);
          else if (ps === 'eagle') this.drawEagleSprite(ctx, p.animPhase);
          ctx.restore();
        });
      }

      if (this.boostTimer > 0 && !p.wipedOut) {
        ctx.save();
        ctx.globalAlpha = 0.42 + Math.sin(this.time * 26) * 0.16;
        ctx.strokeStyle = this.multiplier >= 7 ? '#72f9ff' : (this.multiplier >= 4 ? '#00c6ff' : '#ff9f1c');
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -4, 38, -0.7, 0.7);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    drawAvalanche(ctx) {
      const ax = this.avalancheX;
      const ay = getTerrainY(ax);
      ctx.save();

      const grad = ctx.createLinearGradient(ax - 380, ay - 260, ax + 90, ay + 120);
      grad.addColorStop(0, '#c7dff5');
      grad.addColorStop(0.6, '#eef7ff');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(ax - 460, ay - 420);
      ctx.lineTo(ax - 10, ay - 240);
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const bx = ax + 10 + Math.sin(t * Math.PI) * 72 + Math.sin(this.avalancheRoll + i * 1.4) * 16;
        const by = ay - 220 + t * 280;
        ctx.lineTo(bx, by);
      }
      ctx.lineTo(ax - 460, ay + 280);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 6; i++) {
        const bx = ax + 24 + Math.sin(this.avalancheRoll * 1.3 + i) * 20;
        const by = ay - 165 + i * 42;
        const r = 34 + (i % 3) * 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(218,236,255,0.88)';
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.save();
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        if (pt.rect) {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.life * 8);
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawPopups(ctx) {
      ctx.save();
      ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        ctx.globalAlpha = clamp(pop.life / (pop.maxLife * 0.5), 0, 1);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(13, 22, 40, 0.78)';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    }

    loop(ts) {
      this.rafId = null;
      if (this.phase === 'paused') return;
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      this.update(dt);
      this.render();
      if (this.phase !== 'paused') {
        this.rafId = requestAnimationFrame((n) => this.loop(n));
      }
    }

    startLoop() {
      this.stopLoop();
      this.lastTs = 0;
      this.rafId = requestAnimationFrame((n) => this.loop(n));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const game = new NaiwaSkiSafari();
    game.startLoop();
  });
})();
