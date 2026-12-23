(function () {
  'use strict';

  const GAME_ID = 'naiwa-hillclimb';
  const SAVE_KEY = 'naiwa_hillclimb_save_v1';
  const MAX_PARTICLES = 160;
  const MAX_POPUPS = 28;

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r || 0, Math.min(w, h) / 2));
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

  const STAGES = {
    alpine: {
      label: '阿尔卑斯草原',
      gravity: 920,
      grip: 1.0,
      amp1: 68, amp2: 34, amp3: 18,
      skyTop: '#3e9ef0', skyMid: '#b5e6ff', skyBot: '#fef3d6',
      mtnFar: '#cfe6f7', mtnNear: '#a9cfe9',
      grassTop: '#7be053', grassMid: '#48a136', dirt: '#684428', dirtDeep: '#4a2f1a',
      coinMult: 1.0
    },
    glacier: {
      label: '极地冰川雪山',
      gravity: 900,
      grip: 0.78,
      amp1: 86, amp2: 44, amp3: 24,
      skyTop: '#245896', skyMid: '#8ad4f5', skyBot: '#e8f7ff',
      mtnFar: '#dceeff', mtnNear: '#b7d6f2',
      grassTop: '#ffffff', grassMid: '#bce4fb', dirt: '#5c83a6', dirtDeep: '#3b5c7a',
      coinMult: 1.25
    },
    moon: {
      label: '月球低重力',
      gravity: 390,
      grip: 0.88,
      amp1: 96, amp2: 52, amp3: 26,
      skyTop: '#060a18', skyMid: '#111b36', skyBot: '#1d2b4d',
      mtnFar: '#394666', mtnNear: '#2b3550',
      grassTop: '#cbd5e1', grassMid: '#94a3b8', dirt: '#64748b', dirtDeep: '#475569',
      coinMult: 1.35
    }
  };

  const UPGRADES = [
    { id: 'engine', name: '涡轮引擎', icon: '⚡', baseCost: 60, maxLv: 5 },
    { id: 'suspension', name: '液压避震', icon: '🌀', baseCost: 50, maxLv: 5 },
    { id: 'tires', name: '越野抓地', icon: '🛞', baseCost: 50, maxLv: 5 },
    { id: 'fuel', name: '扩容油箱', icon: '⛽', baseCost: 45, maxLv: 5 }
  ];

  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return {
        coins: Math.max(0, Number(raw.coins) || 0),
        levels: Object.assign({ engine: 1, suspension: 1, tires: 1, fuel: 1 }, raw.levels || {})
      };
    } catch (_) {
      return { coins: 0, levels: { engine: 1, suspension: 1, tires: 1, fuel: 1 } };
    }
  }

  function writeSave(s) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (_) {}
  }

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.engineOsc = null;
      this.engineGain = null;
    }
    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        if (!this.engineOsc && this.ctx) {
          this.engineOsc = this.ctx.createOscillator();
          this.engineGain = this.ctx.createGain();
          this.engineOsc.type = 'sawtooth';
          this.engineOsc.frequency.value = 55;
          this.engineGain.gain.value = 0.0001;
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 260;
          this.engineOsc.connect(filter);
          filter.connect(this.engineGain);
          this.engineGain.connect(this.ctx.destination);
          this.engineOsc.start();
        }
      } catch (_) {}
    }
    updateEngine(active, speedRatio, gasOn) {
      if (!this.ctx || !this.engineOsc || !this.engineGain) return;
      const now = this.ctx.currentTime;
      if (this.muted || !active) {
        this.engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
        return;
      }
      const freq = 48 + Math.min(1.5, speedRatio) * 85 + (gasOn ? 24 : 0);
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      this.engineGain.gain.setTargetAtTime(gasOn ? 0.045 : 0.018, now, 0.06);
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
        g.gain.setValueAtTime(vol || 0.12, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    coin() { this.tone(920, 0.11, 'triangle', 0.12, 1380); }
    fuel() { this.tone(420, 0.14, 'sine', 0.15, 760); setTimeout(() => this.tone(760, 0.16, 'sine', 0.14, 1080), 90); }
    stunt() { this.tone(540, 0.18, 'triangle', 0.15, 1140); }
    crash() { this.tone(160, 0.34, 'sawtooth', 0.2, 42); }
    upgrade() { this.tone(660, 0.14, 'triangle', 0.14, 990); }
  }

  class HillClimbGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();
      this.save = loadSave();

      this.stageId = 'alpine';
      this.state = 'menu'; // menu | playing | paused | over
      this.input = { gas: false, brake: false };
      this.rafId = null;

      this.viewW = 1280;
      this.viewH = 720;
      this.dpr = 1;

      this.camX = 0;
      this.camY = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;

      this.items = [];
      this.particles = [];
      this.popups = [];
      this.nextSpawnX = 320;
      this.nextFuelX = 950;
      this.stars = Array.from({ length: 60 }, () => ({
        x: Math.random(), y: Math.random() * 0.65, r: 1 + Math.random() * 2, tw: Math.random() * 6.28
      }));

      this.dom = {
        fuelFill: document.getElementById('fuelFill'),
        hudDist: document.getElementById('hudDist'),
        hudCoins: document.getElementById('hudCoins'),
        hudScore: document.getElementById('hudScore'),
        hudSpeed: document.getElementById('hudSpeed'),
        btnBrake: document.getElementById('btnBrake'),
        btnGas: document.getElementById('btnGas'),
        btnPause: document.getElementById('btnPause'),
        btnMute: document.getElementById('btnMute'),
        btnRestart: document.getElementById('btnRestart'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        startModal: document.getElementById('startModal'),
        stagePicker: document.getElementById('stagePicker'),
        garageCoins: document.getElementById('garageCoins'),
        upgradeGrid: document.getElementById('upgradeGrid'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        overModal: document.getElementById('overModal'),
        overReason: document.getElementById('overReason'),
        resScore: document.getElementById('resScore'),
        resDist: document.getElementById('resDist'),
        resFlips: document.getElementById('resFlips'),
        resCoins: document.getElementById('resCoins'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnBackGarage: document.getElementById('btnBackGarage'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.resetVehicle();
      this.bindUI();
      this.renderGarage();
      this.resize();

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      this.startLoop();
    }

    terrainY(x) {
      const st = STAGES[this.stageId];
      // 平缓起步区（前 320px）
      const ramp = Math.max(0, Math.min(1, (x - 160) / 520));
      const diffScale = 1 + Math.min(1.15, Math.max(0, x) / 14000);
      const h =
        Math.sin(x * 0.0031) * st.amp1 * diffScale +
        Math.sin(x * 0.0079 + 1.2) * st.amp2 * diffScale +
        Math.cos(x * 0.0155 + 0.4) * st.amp3;
      return 360 + h * ramp;
    }

    terrainSlope(x) {
      const dx = 6;
      return Math.atan2(this.terrainY(x + dx) - this.terrainY(x - dx), dx * 2);
    }

    resetVehicle() {
      const startX = 140;
      const groundY = this.terrainY(startX);
      this.car = {
        x: startX,
        y: groundY - 56,
        vx: 0,
        vy: 0,
        angle: 0,
        angVel: 0,
        wheelSpin: 0,
        rearComp: 0,
        frontComp: 0,
        rearGrounded: false,
        frontGrounded: false,
        headBobX: 0,
        headBobY: 0,
        airTime: 0,
        airRotAccum: 0,
        upsideDownTime: 0
      };
      this.maxX = startX;
      this.distMeters = 0;
      this.runCoins = 0;
      this.stuntScore = 0;
      this.flips = 0;
      this.fuel = 100;
      this.lowFuelTimer = 0;
      this.spawnGraceTimer = 0.4;
      this.items = [];
      this.particles = [];
      this.popups = [];
      this.nextSpawnX = 360;
      this.nextFuelX = 1150;
      this.camX = startX - this.viewW * 0.28;
      this.camY = groundY - this.viewH * 0.62;
      this.spawnAhead();
    }

    spawnAhead() {
      const st = STAGES[this.stageId];
      while (this.nextSpawnX < this.car.x + 1900) {
        // 排成弧线的金币群
        const count = 4 + Math.floor(Math.random() * 3);
        const startX = this.nextSpawnX;
        for (let i = 0; i < count; i++) {
          const cx = startX + i * 48;
          const cy = this.terrainY(cx) - 42 - Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 18;
          const val = (i === count - 1 && Math.random() < 0.35) ? 25 : 5;
          this.items.push({ type: 'coin', x: cx, y: cy, val, taken: false });
        }
        this.nextSpawnX += 380 + Math.random() * 240;
      }
      while (this.nextFuelX < this.car.x + 2100) {
        const fx = this.nextFuelX;
        const fy = this.terrainY(fx) - 34;
        this.items.push({ type: 'fuel', x: fx, y: fy, taken: false });
        const fuelBonus = (this.save.levels.fuel - 1) * 90;
        this.nextFuelX += 1180 + Math.min(360, this.distMeters * 0.35) + fuelBonus * 0.35;
      }
      // 清理身后物品
      const cutX = this.car.x - 700;
      if (this.items.length > 90) {
        this.items = this.items.filter((it) => !it.taken && it.x > cutX);
      }
      void st;
    }

    renderGarage() {
      this.dom.garageCoins.textContent = String(this.save.coins);
      this.dom.upgradeGrid.innerHTML = UPGRADES.map((u) => {
        const lv = this.save.levels[u.id] || 1;
        const isMax = lv >= u.maxLv;
        const cost = Math.round(u.baseCost * Math.pow(1.65, lv - 1));
        const canBuy = !isMax && this.save.coins >= cost;
        return (
          '<button type="button" class="upg-btn" data-upg="' + u.id + '" ' + (canBuy ? '' : 'disabled') + '>' +
          '<span>' + u.icon + ' ' + u.name + '</span>' +
          '<strong>Lv.' + lv + '/' + u.maxLv + '</strong>' +
          '<span class="upg-cost">' + (isMax ? '已满级' : '🪙 ' + cost) + '</span>' +
          '</button>'
        );
      }).join('');

      this.dom.upgradeGrid.querySelectorAll('.upg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-upg');
          const u = UPGRADES.find((x) => x.id === id);
          if (!u) return;
          const lv = this.save.levels[id] || 1;
          if (lv >= u.maxLv) return;
          const cost = Math.round(u.baseCost * Math.pow(1.65, lv - 1));
          if (this.save.coins < cost) return;
          this.save.coins -= cost;
          this.save.levels[id] = lv + 1;
          writeSave(this.save);
          this.sfx.unlock();
          this.sfx.upgrade();
          this.renderGarage();
        });
      });
    }

    resetInput() {
      this.input.gas = false;
      this.input.brake = false;
      this.dom.btnGas.classList.remove('active');
      this.dom.btnBrake.classList.remove('active');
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

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.resetInput();
      this.sfx.updateEngine(false, 0, false);
      this.stopLoop();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
      if (this.dom.btnPause) this.dom.btnPause.textContent = '▶';
      this.render();
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
      this.sfx.unlock();
      this.lastTime = performance.now();
      this.startLoop();
    }

    togglePause() {
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    }

    bindUI() {
      const bindPedal = (el, key) => {
        const on = (e) => {
          e.preventDefault();
          if (this.state !== 'playing') return;
          this.sfx.unlock();
          try { if (el.setPointerCapture && e.pointerId !== undefined) el.setPointerCapture(e.pointerId); } catch (_) {}
          this.input[key] = true;
          el.classList.add('active');
        };
        const off = (e) => {
          try {
            if (el.releasePointerCapture && e && e.pointerId !== undefined && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
              el.releasePointerCapture(e.pointerId);
            }
          } catch (_) {}
          this.input[key] = false;
          el.classList.remove('active');
        };
        el.addEventListener('pointerdown', on);
        el.addEventListener('pointerup', off);
        el.addEventListener('pointercancel', off);
        el.addEventListener('lostpointercapture', off);
      };
      bindPedal(this.dom.btnGas, 'gas');
      bindPedal(this.dom.btnBrake, 'brake');

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
          return;
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          if (this.state !== 'playing') return;
          e.preventDefault();
          this.sfx.unlock();
          this.input.gas = true;
          this.dom.btnGas.classList.add('active');
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          if (this.state !== 'playing') return;
          e.preventDefault();
          this.sfx.unlock();
          this.input.brake = true;
          this.dom.btnBrake.classList.add('active');
        } else if (e.code === 'KeyR' && this.state !== 'menu') {
          this.startRun();
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          this.input.gas = false;
          this.dom.btnGas.classList.remove('active');
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          this.input.brake = false;
          this.dom.btnBrake.classList.remove('active');
        }
      });
      window.addEventListener('blur', () => {
        this.resetInput();
        this.sfx.updateEngine(false, 0, false);
        if (this.state === 'playing') {
          this.pauseGame();
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.resetInput();
          this.sfx.updateEngine(false, 0, false);
          if (this.state === 'playing') {
            this.pauseGame();
          } else {
            this.stopLoop();
          }
        } else if (this.state !== 'paused') {
          this.startLoop();
        }
      });

      this.dom.stagePicker.querySelectorAll('.stage-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.stageId = btn.getAttribute('data-stage');
          this.dom.stagePicker.querySelectorAll('.stage-chip').forEach((b) => b.classList.toggle('active', b === btn));
          this.resetVehicle();
        });
      });

      const openLb = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      this.dom.btnLeaderboard.addEventListener('click', openLb);
      this.dom.btnStartBoard.addEventListener('click', openLb);
      this.dom.btnOverBoard.addEventListener('click', openLb);

      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => this.togglePause());
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      }
      if (this.dom.btnPauseRestart) {
        this.dom.btnPauseRestart.addEventListener('click', () => this.startRun());
      }

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
        if (this.sfx.muted) this.sfx.updateEngine(false, 0, false);
      });
      this.dom.btnRestart.addEventListener('click', () => this.startRun());
      this.dom.btnStart.addEventListener('click', () => this.startRun());
      this.dom.btnAgain.addEventListener('click', () => this.startRun());
      this.dom.btnBackGarage.addEventListener('click', () => {
        this.state = 'menu';
        this.resetInput();
        this.dom.overModal.classList.add('hidden');
        if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
        this.dom.startModal.classList.remove('hidden');
        this.renderGarage();
        this.startLoop();
      });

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

    startRun() {
      this.sfx.unlock();
      this.resetInput();
      this.resetVehicle();
      this.state = 'playing';
      this.dom.startModal.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
      this.lastTime = performance.now();
      this.startLoop();
    }

    spawnPopup(x, y, text, color) {
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.splice(0, this.popups.length - MAX_POPUPS + 1);
      }
      this.popups.push({ x, y, text, color: color || '#ffd43b', life: 1.05, maxLife: 1.05 });
    }

    spawnDust(x, y, vx, vy, color, count) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= MAX_PARTICLES) {
          this.particles.shift();
        }
        this.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 8,
          vx: vx + (Math.random() - 0.5) * 90,
          vy: vy - Math.random() * 80,
          r: 3 + Math.random() * 5,
          color: color || 'rgba(220,200,170,0.75)',
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8
        });
      }
    }

    endRun(reasonText) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.sfx.updateEngine(false, 0, false);
      this.sfx.crash();
      this.shakeTime = 0.35;
      this.shakeMag = 10;

      const totalScore = Math.round(this.distMeters * 18 + this.stuntScore + this.runCoins * 10);
      this.save.coins += this.runCoins;
      writeSave(this.save);

      this.dom.overReason.textContent = reasonText;
      this.dom.resScore.textContent = totalScore.toLocaleString();
      this.dom.resDist.textContent = this.distMeters + 'm';
      this.dom.resFlips.textContent = this.flips + ' 次';
      this.dom.resCoins.textContent = '+' + this.runCoins;

      this.dom.naigaiBanner.classList.add('hidden');
      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (submitFn) {
        try {
          const res = submitFn.call(store, GAME_ID, totalScore, {
            distance: this.distMeters,
            flips: this.flips,
            stageLabel: STAGES[this.stageId].label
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
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 320 * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 48 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') {
        this.sfx.updateEngine(false, 0, false);
        return;
      }

      if (this.spawnGraceTimer > 0) this.spawnGraceTimer = Math.max(0, this.spawnGraceTimer - dt);

      const st = STAGES[this.stageId];
      const lv = this.save.levels;
      const car = this.car;

      const enginePower = 620 + (lv.engine - 1) * 115;
      const maxSpeed = 620 + (lv.engine - 1) * 75;
      const springK = 195 + (lv.suspension - 1) * 28;
      const springDamp = 22 + (lv.suspension - 1) * 3.5;
      const tireGrip = st.grip * (1 + (lv.tires - 1) * 0.12);
      const fuelDrainRate = Math.max(2.1, 4.4 - (lv.fuel - 1) * 0.45);

      const subSteps = 3;
      const sdt = dt / subSteps;
      const wheelBaseHalf = 48;
      const wheelDrop = 34;
      const wheelRadius = 23;

      for (let s = 0; s < subSteps; s++) {
        const cos = Math.cos(car.angle);
        const sin = Math.sin(car.angle);

        // 重力
        car.vy += st.gravity * sdt;

        // 计算前后轮世界坐标
        const rx = car.x - cos * wheelBaseHalf - sin * wheelDrop;
        const ry = car.y - sin * wheelBaseHalf + cos * wheelDrop;
        const fx = car.x + cos * wheelBaseHalf - sin * wheelDrop;
        const fy = car.y + sin * wheelBaseHalf + cos * wheelDrop;

        const rGround = this.terrainY(rx);
        const fGround = this.terrainY(fx);
        const rPen = (ry + wheelRadius) - rGround;
        const fPen = (fy + wheelRadius) - fGround;

        car.rearGrounded = rPen > 0;
        car.frontGrounded = fPen > 0;
        car.rearComp = Math.max(0, Math.min(20, rPen));
        car.frontComp = Math.max(0, Math.min(20, fPen));

        let totalFy = 0;
        let totalTorque = 0;

        if (rPen > 0) {
          const rVelY = car.vy - car.angVel * wheelBaseHalf * cos;
          const force = Math.max(0, rPen * springK - rVelY * springDamp);
          totalFy -= force;
          totalTorque += force * 0.0082; // 后轮托起使车头下压
        }
        if (fPen > 0) {
          const fVelY = car.vy + car.angVel * wheelBaseHalf * cos;
          const force = Math.max(0, fPen * springK - fVelY * springDamp);
          totalFy -= force;
          totalTorque -= force * 0.0082; // 前轮托起使车头上扬
        }

        // 防止硬穿地
        const maxPen = Math.max(rPen, fPen);
        if (maxPen > 26) {
          car.y -= (maxPen - 26);
          if (car.vy > 0) car.vy *= 0.45;
        }

        car.vy += totalFy * sdt;
        car.angVel += totalTorque * sdt;

        const hasFuel = this.fuel > 0;
        const grounded = car.rearGrounded || car.frontGrounded;

        if (grounded) {
          const slope = this.terrainSlope(car.x);
          const tx = Math.cos(slope);
          const ty = Math.sin(slope);
          if (this.input.gas && hasFuel) {
            const accel = enginePower * tireGrip;
            car.vx += tx * accel * sdt;
            car.vy += ty * accel * 0.45 * sdt;
            car.angVel -= (2.8 + (lv.engine - 1) * 0.25) * sdt; // 猛踩油门翘头
          }
          if (this.input.brake && hasFuel) {
            const brk = enginePower * 0.8 * tireGrip;
            car.vx -= tx * brk * sdt;
            car.angVel += 2.6 * sdt; // 刹车点头
          }
          // 滚动阻力与角阻尼
          car.vx *= Math.pow(0.92, sdt * 60 / 12);
          car.angVel *= Math.pow(0.84, sdt * 60 / 10);
        } else {
          // 空中姿态微调（核心登山赛车空翻手感）
          const airTorque = this.stageId === 'moon' ? 6.8 : 8.2;
          if (this.input.gas) car.angVel -= airTorque * sdt;
          if (this.input.brake) car.angVel += airTorque * sdt;
          car.angVel *= Math.pow(0.96, sdt * 60 / 10);
        }

        car.vx = Math.max(-280, Math.min(maxSpeed, car.vx));
        car.angVel = Math.max(-6.2, Math.min(6.2, car.angVel));

        car.x += car.vx * sdt;
        car.y += car.vy * sdt;
        car.angle += car.angVel * sdt;
        car.wheelSpin += (car.vx / wheelRadius) * sdt;

        // 左边界保护
        if (car.x < 60) {
          car.x = 60;
          if (car.vx < 0) car.vx = 0;
        }
      }

      // 驾驶员脑袋随加速度晃动
      car.headBobX += ((-car.vx * 0.008) - car.headBobX) * Math.min(1, dt * 8);
      car.headBobY += ((car.vy * 0.006) - car.headBobY) * Math.min(1, dt * 8);

      // 车轮扬尘
      if ((car.rearGrounded || car.frontGrounded) && Math.abs(car.vx) > 90 && (this.input.gas || this.input.brake) && Math.random() < 0.45) {
        const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
        const rx = car.x - cos * 48 - sin * 52;
        const ry = car.y - sin * 48 + cos * 52;
        this.spawnDust(rx, ry, -car.vx * 0.25, -40, this.stageId === 'glacier' ? 'rgba(255,255,255,0.85)' : 'rgba(180,145,105,0.75)', 1);
      }

      // 空中时间与空翻统计
      if (!car.rearGrounded && !car.frontGrounded) {
        car.airTime += dt;
        car.airRotAccum += car.angVel * dt;
        if (Math.abs(car.airRotAccum) >= Math.PI * 1.85) {
          const isBack = car.airRotAccum < 0;
          car.airRotAccum = 0;
          this.flips += 1;
          this.stuntScore += 1000;
          this.runCoins += 20;
          this.sfx.stunt();
          this.spawnPopup(car.x, car.y - 80, (isBack ? '🔥 后空翻 +1000' : '⚡ 前空翻 +1000'), '#38bdf8');
        }
      } else {
        if (car.airTime >= 1.15) {
          const bonus = Math.round(car.airTime * 350);
          this.stuntScore += bonus;
          this.sfx.stunt();
          this.spawnPopup(car.x, car.y - 72, '🚀 飞跃滞空 +' + bonus, '#4ade80');
        }
        car.airTime = 0;
        car.airRotAccum = 0;
      }

      // 头部撞地（翻车）判定
      const headX = car.x - Math.sin(car.angle) * -42;
      const headY = car.y + Math.cos(car.angle) * -42;
      const headGround = this.terrainY(headX);
      const normAngle = Math.atan2(Math.sin(car.angle), Math.cos(car.angle));
      if (this.spawnGraceTimer <= 0 && headY > headGround - 12 && Math.abs(normAngle) > 1.72) {
        this.endRun('💥 奶蛙头着地翻车啦！');
        return;
      }
      if (Math.abs(normAngle) > 2.15 && Math.abs(car.vx) < 40) {
        car.upsideDownTime += dt;
        if (car.upsideDownTime > 1.4) {
          this.endRun('💥 底朝天卡住啦！');
          return;
        }
      } else {
        car.upsideDownTime = 0;
      }

      // 燃油消耗与耗尽判定
      const activeBurn = (this.input.gas || this.input.brake) ? 1.25 : 0.65;
      this.fuel = Math.max(0, this.fuel - fuelDrainRate * activeBurn * dt);
      if (this.fuel <= 0) {
        this.lowFuelTimer += dt;
        if (Math.abs(car.vx) < 28 || this.lowFuelTimer > 4.2) {
          this.endRun('⛽ 燃油耗尽熄火啦！');
          return;
        }
      } else {
        this.lowFuelTimer = 0;
      }

      // 里程与拾取物
      if (car.x > this.maxX) {
        this.maxX = car.x;
        this.distMeters = Math.floor((this.maxX - 140) / 14);
      }

      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.taken) continue;
        const d = Math.hypot(it.x - car.x, it.y - car.y);
        if (d < 66) {
          it.taken = true;
          if (it.type === 'coin') {
            const gain = Math.round(it.val * st.coinMult);
            this.runCoins += gain;
            this.sfx.coin();
            this.spawnPopup(it.x, it.y - 14, '+' + gain, '#ffd43b');
          } else if (it.type === 'fuel') {
            this.fuel = 100;
            this.sfx.fuel();
            this.spawnPopup(it.x, it.y - 24, '⛽ 满油复活！', '#4ade80');
          }
        }
      }

      this.spawnAhead();

      // 镜头平滑跟随
      const targetCamX = car.x - this.viewW * 0.30 + Math.max(0, car.vx) * 0.16;
      const targetCamY = car.y - this.viewH * 0.56;
      this.camX += (targetCamX - this.camX) * Math.min(1, dt * 7);
      this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5);

      // 引擎音效与 HUD 更新
      this.sfx.updateEngine(true, Math.abs(car.vx) / 480, this.input.gas && this.fuel > 0);
      this.dom.fuelFill.style.width = this.fuel.toFixed(1) + '%';
      this.dom.hudDist.textContent = this.distMeters + 'm';
      this.dom.hudCoins.textContent = String(this.runCoins);
      this.dom.hudScore.textContent = String(Math.round(this.distMeters * 18 + this.stuntScore + this.runCoins * 10));
      this.dom.hudSpeed.textContent = Math.round(Math.abs(car.vx) * 0.18) + ' km/h';
    }

    drawCar(ctx) {
      const car = this.car;
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);

      // 排气火焰
      if (this.state === 'playing' && this.input.gas && this.fuel > 0) {
        ctx.fillStyle = '#ff9800';
        ctx.beginPath();
        ctx.moveTo(-64, 10);
        ctx.lineTo(-92 - Math.random() * 18, 16);
        ctx.lineTo(-64, 20);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff176';
        ctx.beginPath();
        ctx.moveTo(-64, 12);
        ctx.lineTo(-78 - Math.random() * 10, 15);
        ctx.lineTo(-64, 18);
        ctx.closePath();
        ctx.fill();
      }

      // 经典奶蛙车手（戴红白赛车头盔+护目镜）
      ctx.save();
      ctx.translate(-8 + car.headBobX, -22 + car.headBobY);
      // 梨形暖黄身体
      ctx.fillStyle = '#ffd53d';
      ctx.strokeStyle = '#995b06';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 6, 18, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 奶白圆肚
      ctx.fillStyle = '#fff7dd';
      ctx.beginPath();
      ctx.ellipse(4, 12, 11, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // 赛车头盔
      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -10, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -27, 6, 16);
      // 护目镜
      ctx.fillStyle = '#90e0ef';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      roundRectPath(ctx, -2, -14, 18, 9, 4);
      ctx.fill();
      ctx.stroke();
      // 开心大笑嘴
      ctx.fillStyle = '#5c1a1b';
      ctx.beginPath();
      ctx.arc(8, -1, 5.5, 0, Math.PI);
      ctx.fill();
      ctx.restore();

      // 防滚架（增强越野机械质感）
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-44, -4);
      ctx.lineTo(-28, -32);
      ctx.lineTo(14, -32);
      ctx.lineTo(28, -6);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 越野吉普车身（软陶立体红渐变）
      const bodyGrad = ctx.createLinearGradient(0, -28, 0, 18);
      bodyGrad.addColorStop(0, '#f87171');
      bodyGrad.addColorStop(0.35, '#ef4444');
      bodyGrad.addColorStop(1, '#b91c1c');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-64, -4);
      ctx.lineTo(-28, -4);
      ctx.lineTo(-20, -28);
      ctx.lineTo(24, -28);
      ctx.lineTo(34, -4);
      ctx.lineTo(66, -1);
      ctx.lineTo(68, 18);
      ctx.lineTo(-66, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 顶部柔光高光带
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      roundRectPath(ctx, -18, -25, 38, 6, 3);
      ctx.fill();

      // 前车灯与保险杠
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, 59, 0, 10, 11, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, 63, 12, 9, 8, 2);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -72, 11, 9, 8, 2);
      ctx.fill();
      ctx.stroke();

      // 黄色火焰侧条纹与前挡风玻璃
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-54, 7);
      ctx.lineTo(54, 7);
      ctx.stroke();

      const glassGrad = ctx.createLinearGradient(-14, -23, 28, -6);
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      glassGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.72)');
      glassGrad.addColorStop(1, 'rgba(56, 189, 248, 0.45)');
      ctx.fillStyle = glassGrad;
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -23);
      ctx.lineTo(20, -23);
      ctx.lineTo(28, -6);
      ctx.lineTo(-14, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 双螺旋弹簧避震连杆
      const rWheelY = 34 - car.rearComp * 0.65;
      const fWheelY = 34 - car.frontComp * 0.65;
      const drawCoilSpring = (sx, yTop, yBot) => {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx, yTop);
        ctx.lineTo(sx, yBot);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const segs = 4;
        for (let k = 0; k <= segs; k++) {
          const yy = yTop + ((yBot - yTop) * k) / segs;
          const xx = sx + (k === 0 || k === segs ? 0 : (k % 2 === 0 ? -5.5 : 5.5));
          if (k === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      };
      drawCoilSpring(-48, 14, rWheelY);
      drawCoilSpring(48, 14, fWheelY);

      // 前后大越野轮胎
      const drawWheel = (wx, wy) => {
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(car.wheelSpin);
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 23, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 胎纹
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
          ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21);
          ctx.stroke();
        }
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawWheel(-48, rWheelY);
      drawWheel(48, fWheelY);

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const st = STAGES[this.stageId];
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. 天空渐变
      const sky = ctx.createLinearGradient(0, 0, 0, this.viewH);
      sky.addColorStop(0, st.skyTop);
      sky.addColorStop(0.65, st.skyMid);
      sky.addColorStop(1, st.skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // 月球星空或太阳
      if (this.stageId === 'moon') {
        ctx.fillStyle = '#ffffff';
        const t = performance.now() * 0.002;
        for (let i = 0; i < this.stars.length; i++) {
          const s = this.stars[i];
          ctx.globalAlpha = 0.4 + 0.55 * Math.sin(t + s.tw);
          ctx.beginPath();
          ctx.arc(s.x * this.viewW, s.y * this.viewH, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // 远处蓝地球
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(this.viewW * 0.82, this.viewH * 0.22, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(this.viewW * 0.82 - 8, this.viewH * 0.22 - 4, 14, 0, Math.PI * 2);
        ctx.fill();
        // 太阳柔光晕 + 云朵
        const sunX = this.viewW * 0.82;
        const sunY = this.viewH * 0.18;
        const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 96);
        sunHalo.addColorStop(0, 'rgba(255, 251, 214, 0.92)');
        sunHalo.addColorStop(0.45, 'rgba(255, 241, 168, 0.34)');
        sunHalo.addColorStop(1, 'rgba(255, 241, 168, 0)');
        ctx.fillStyle = sunHalo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 96, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
        ctx.fill();

        // 视差蓬松云朵
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        for (let ci = 0; ci < 5; ci++) {
          const span = this.viewW + 280;
          const cx = ((ci * 270 - this.camX * 0.08) % span + span) % span - 140;
          const cy = 66 + (ci % 3) * 44;
          const cs = 0.78 + (ci % 2) * 0.28;
          ctx.beginPath();
          ctx.arc(cx, cy, 24 * cs, 0, Math.PI * 2);
          ctx.arc(cx + 22 * cs, cy - 8 * cs, 28 * cs, 0, Math.PI * 2);
          ctx.arc(cx + 46 * cs, cy, 22 * cs, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 远景视差山脉
      const drawParallax = (factor, baseH, peakH, color, period) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, this.viewH);
        const offset = this.camX * factor;
        for (let sx = 0; sx <= this.viewW + 40; sx += 40) {
          const wx = sx + offset;
          const my = this.viewH * baseH - Math.abs(Math.sin(wx * period)) * peakH;
          ctx.lineTo(sx, my);
        }
        ctx.lineTo(this.viewW, this.viewH);
        ctx.closePath();
        ctx.fill();
      };
      drawParallax(0.12, 0.72, 130, st.mtnFar, 0.0022);
      drawParallax(0.24, 0.78, 95, st.mtnNear, 0.0036);

      // 镜头平移 + 抖动
      let sx = 0, sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
      }
      ctx.save();
      ctx.translate(-this.camX + sx, -this.camY + sy);

      // 2. 起伏地形填充
      const startWorldX = Math.floor(this.camX / 24) * 24 - 48;
      const endWorldX = this.camX + this.viewW + 72;
      const bottomY = this.camY + this.viewH + 140;

      ctx.beginPath();
      ctx.moveTo(startWorldX, bottomY);
      for (let wx = startWorldX; wx <= endWorldX; wx += 24) {
        ctx.lineTo(wx, this.terrainY(wx));
      }
      ctx.lineTo(endWorldX, bottomY);
      ctx.closePath();
      const groundGrad = ctx.createLinearGradient(0, this.camY + 200, 0, bottomY);
      groundGrad.addColorStop(0, st.dirt);
      groundGrad.addColorStop(1, st.dirtDeep);
      ctx.fillStyle = groundGrad;
      ctx.fill();

      // 草皮/冰面/月尘顶层描边
      ctx.beginPath();
      for (let wx = startWorldX; wx <= endWorldX; wx += 24) {
        const wy = this.terrainY(wx);
        if (wx === startWorldX) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.strokeStyle = st.grassMid;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.strokeStyle = st.grassTop;
      ctx.lineWidth = 8;
      ctx.stroke();

      // 地层阴影纹理与碎石点缀
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let wx = startWorldX; wx <= endWorldX; wx += 32) {
        const wy = this.terrainY(wx) + 34 + Math.sin(wx * 0.05) * 6;
        if (wx === startWorldX) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      const firstPeb = Math.floor(startWorldX / 110) * 110;
      for (let px = firstPeb; px <= endWorldX; px += 110) {
        const seed = Math.abs(Math.sin(px * 12.9898) * 43758.5453) % 1;
        const pwx = px + seed * 60;
        const pwy = this.terrainY(pwx) + 28 + (seed * 68);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.beginPath();
        ctx.ellipse(pwx, pwy, 7 + seed * 7, 4 + seed * 4, seed * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 每 100m 里程碑木牌
      const firstMark = Math.max(100, Math.floor((this.camX - 140) / 1400) * 100);
      for (let m = firstMark; m <= firstMark + 300; m += 100) {
        const mx = 140 + m * 14;
        if (mx < startWorldX || mx > endWorldX) continue;
        const my = this.terrainY(mx);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(mx - 3, my - 46, 6, 46);
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2;
        roundRectPath(ctx, mx - 28, my - 64, 56, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m + 'm', mx, my - 49);
      }

      // 3. 金币与红油桶
      const pulse = Math.sin(performance.now() * 0.007) * 3;
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.taken || it.x < startWorldX - 40 || it.x > endWorldX + 40) continue;
        if (it.type === 'coin') {
          ctx.save();
          ctx.translate(it.x, it.y + pulse);
          ctx.fillStyle = it.val >= 25 ? '#fb923c' : '#ffd43b';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, it.val >= 25 ? 16 : 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fffbeb';
          ctx.font = '900 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(it.val), 0, 1);
          ctx.restore();
        } else if (it.type === 'fuel') {
          ctx.save();
          ctx.translate(it.x, it.y + pulse);
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#7f1d1d';
          ctx.lineWidth = 2.5;
          roundRectPath(ctx, -16, -20, 32, 38, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fca5a5';
          ctx.fillRect(-8, -26, 16, 7);
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('FUEL', 0, 4);
          ctx.restore();
        }
      }

      // 4. 越野车与奶蛙
      this.drawCar(ctx);

      // 5. 尘土粒子与飘字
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
      if (this.state === 'paused') {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      if (this.state !== 'paused') {
        this.rafId = requestAnimationFrame(this.loop);
      } else {
        this.rafId = null;
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new HillClimbGame();
  });
})();
