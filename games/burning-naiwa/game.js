(function () {
  'use strict';

  const GAME_ID = 'burning-naiwa';
  const WORLD_W = 1280;
  const WORLD_H = 680;
  const GROUND_Y = 562;
  const WALL_X = 235;
  const SLING_X = 148;
  const SLING_Y = 418;
  const MAX_PULL = 124;
  const LAUNCH_MULT = 9.8;
  const GRAVITY = 940;
  const BURN_CHARGE_SEC = 0.72;

  const VEGGIES = {
    tomato: {
      id: 'tomato', name: '番茄奶蛙', cd: 0, dmg: 26, burnDmg: 72, r: 23,
      color: '#ef4444', stroke: '#991b1b', desc: '蓄满烈焰贯通'
    },
    chili: {
      id: 'chili', name: '辣椒奶蛙', cd: 3.6, dmg: 44, burnDmg: 86, r: 24,
      color: '#dc2626', stroke: '#7f1d1d', desc: '爆裂火海灼烧'
    },
    onion: {
      id: 'onion', name: '洋葱奶蛙', cd: 4.0, dmg: 28, burnDmg: 52, r: 23,
      color: '#a855f7', stroke: '#581c87', desc: '紫雾催泪减速'
    },
    potato: {
      id: 'potato', name: '土豆奶蛙', cd: 4.4, dmg: 52, burnDmg: 92, r: 26,
      color: '#ca8a04', stroke: '#713f12', desc: '千斤坠击退晕眩'
    },
    pea: {
      id: 'pea', name: '豌豆三胞胎', cd: 3.0, dmg: 24, burnDmg: 42, r: 19,
      color: '#22c55e', stroke: '#166534', desc: '多发扇形齐射'
    }
  };

  const ENEMY_SPECS = {
    worm:   { name: '拳击毛毛虫', hp: 42,  spd: 58, dmg: 6,  r: 22, score: 90,  flying: false, yOff: 0 },
    snail:  { name: '刺壳蜗牛',   hp: 96,  spd: 34, dmg: 9,  r: 26, score: 140, flying: false, yOff: 0 },
    beetle: { name: '独角甲虫',   hp: 68,  spd: 74, dmg: 8,  r: 24, score: 130, flying: false, yOff: 0 },
    locust: { name: '飞天蝗虫',   hp: 48,  spd: 82, dmg: 7,  r: 21, score: 150, flying: true,  yOff: -135 },
    hornet: { name: '偷菜毒蜂',   hp: 58,  spd: 68, dmg: 9,  r: 21, score: 165, flying: true,  yOff: -185 },
    pigBoss:{ name: '铁头猪 Boss',hp: 420, spd: 32, dmg: 18, r: 44, score: 1200,flying: false, yOff: 0, isBoss: true }
  };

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
        g.gain.setValueAtTime(vol || 0.12, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    stretch() { this.tone(240, 0.07, 'triangle', 0.07, 340); }
    burnReady() { this.tone(540, 0.14, 'triangle', 0.14, 1080); }
    launch(burn) { this.tone(burn ? 340 : 250, 0.22, burn ? 'sawtooth' : 'triangle', 0.15, burn ? 880 : 580); }
    hit() { this.tone(210, 0.08, 'square', 0.08, 110); }
    boom() { this.tone(140, 0.3, 'sawtooth', 0.18, 36); }
    gas() { this.tone(360, 0.22, 'sine', 0.1, 180); }
    quake() { this.tone(95, 0.34, 'triangle', 0.2, 34); }
    wallHit() { this.tone(120, 0.14, 'square', 0.12, 60); }
    kill() { this.tone(520, 0.1, 'triangle', 0.12, 860); }
    waveClear() {
      this.tone(523, 0.12, 'triangle', 0.14);
      setTimeout(() => this.tone(659, 0.12, 'triangle', 0.14), 100);
      setTimeout(() => this.tone(784, 0.22, 'triangle', 0.15), 200);
    }
    over() { this.tone(260, 0.36, 'sawtooth', 0.16, 65); }
  }

  class BurningNaiwaGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.state = 'menu'; // menu | playing | over
      this.wave = 1;
      this.score = 0;
      this.kills = 0;
      this.burningShots = 0;
      this.bossesKilled = 0;
      this.wallHp = 100;
      this.wallMaxHp = 100;
      this.wallFlash = 0;
      this.fever = 0;

      this.selectedVeg = 'tomato';
      this.cooldowns = { tomato: 0, chili: 0, onion: 0, potato: 0, pea: 0 };

      this.dragging = false;
      this.dragPtrId = null;
      this.pullX = SLING_X;
      this.pullY = SLING_Y;
      this.chargeTime = 0;
      this.burnSoundPlayed = false;

      this.projectiles = [];
      this.enemies = [];
      this.zones = []; // fire / onion gas zones
      this.particles = [];
      this.popups = [];

      this.waveSpawnQueue = [];
      this.spawnTimer = 0;
      this.waveBreakTimer = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.animTime = 0;

      this.viewScale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = 1;

      this.dom = {
        hudWave: document.getElementById('hudWave'),
        hudHp: document.getElementById('hudHp'),
        hpFill: document.getElementById('hpFill'),
        hudScore: document.getElementById('hudScore'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRestart: document.getElementById('btnRestart'),
        veggieBar: document.getElementById('veggieBar'),
        btnFever: document.getElementById('btnFever'),
        feverFill: document.getElementById('feverFill'),
        feverLabel: document.getElementById('feverLabel'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        overModal: document.getElementById('overModal'),
        overBadge: document.getElementById('overBadge'),
        overTitle: document.getElementById('overTitle'),
        resScore: document.getElementById('resScore'),
        resWave: document.getElementById('resWave'),
        resKills: document.getElementById('resKills'),
        resBurn: document.getElementById('resBurn'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.vegButtons = Array.from(this.dom.veggieBar.querySelectorAll('.veg-slot'));
      this.bindUI();
      this.resize();

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(rect.width * this.dpr);
      this.canvas.height = Math.round(rect.height * this.dpr);
      this.viewScale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
      this.offsetX = (rect.width - WORLD_W * this.viewScale) * 0.5;
      this.offsetY = (rect.height - WORLD_H * this.viewScale) * 0.5;
    }

    clientToWorld(cx, cy) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (cx - rect.left - this.offsetX) / this.viewScale,
        y: (cy - rect.top - this.offsetY) / this.viewScale
      };
    }

    selectVeggie(id) {
      if (!VEGGIES[id]) return;
      if (this.cooldowns[id] > 0) return;
      this.selectedVeg = id;
      this.refreshHotbar();
    }

    refreshHotbar() {
      this.vegButtons.forEach((btn) => {
        const id = btn.getAttribute('data-veg');
        const spec = VEGGIES[id];
        const rem = this.cooldowns[id] || 0;
        btn.classList.toggle('active', id === this.selectedVeg);
        btn.classList.toggle('cooling', rem > 0);
        const mask = btn.querySelector('.cd-mask');
        if (mask) {
          const pct = spec.cd > 0 ? Math.min(100, (rem / spec.cd) * 100) : 0;
          mask.style.height = pct.toFixed(1) + '%';
        }
      });
    }

    updateHud() {
      this.dom.hudWave.textContent = '第 ' + this.wave + ' 波';
      this.dom.hudHp.textContent = String(Math.max(0, Math.ceil(this.wallHp)));
      this.dom.hpFill.style.width = Math.max(0, (this.wallHp / this.wallMaxHp) * 100).toFixed(1) + '%';
      this.dom.hudScore.textContent = String(this.score);

      const fPct = Math.min(100, Math.floor(this.fever));
      this.dom.feverFill.style.width = fPct + '%';
      const ready = fPct >= 100;
      this.dom.btnFever.disabled = !ready;
      this.dom.btnFever.classList.toggle('ready', ready);
      this.dom.feverLabel.textContent = ready ? '🔥 烈焰狂潮！' : ('🔥 怒火 ' + fPct + '%');
    }

    bindUI() {
      const openLb = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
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

      this.vegButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sfx.unlock();
          this.selectVeggie(btn.getAttribute('data-veg'));
        });
      });

      this.dom.btnFever.addEventListener('click', () => this.triggerFeverBarrage());

      const cancelDrag = () => {
        this.dragging = false;
        this.dragPtrId = null;
        this.pullX = SLING_X;
        this.pullY = SLING_Y;
        this.chargeTime = 0;
        this.burnSoundPlayed = false;
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        this.sfx.unlock();
        const pt = this.clientToWorld(e.clientX, e.clientY);
        // 左侧半屏或弹弓附近均可顺手拉弓（照顾手机横屏手感）
        if (pt.x < WORLD_W * 0.56) {
          this.dragging = true;
          this.dragPtrId = e.pointerId;
          this.chargeTime = 0;
          this.burnSoundPlayed = false;
          try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
          this.updatePull(pt.x, pt.y);
          this.sfx.stretch();
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.dragging || e.pointerId !== this.dragPtrId) return;
        const pt = this.clientToWorld(e.clientX, e.clientY);
        this.updatePull(pt.x, pt.y);
      });

      const releasePull = (e) => {
        if (!this.dragging || (e && e.pointerId !== this.dragPtrId)) return;
        const dx = SLING_X - this.pullX;
        const dy = SLING_Y - this.pullY;
        const dist = Math.hypot(dx, dy);
        const isBurning = this.chargeTime >= BURN_CHARGE_SEC;
        cancelDrag();
        if (dist > 14) {
          this.fireVeggie(dx * LAUNCH_MULT, dy * LAUNCH_MULT, isBurning);
        }
      };

      window.addEventListener('pointerup', releasePull);
      window.addEventListener('pointercancel', cancelDrag);
      window.addEventListener('blur', cancelDrag);
      document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDrag(); });

      window.addEventListener('keydown', (e) => {
        if (this.state !== 'playing') return;
        const keyMap = { Digit1: 'tomato', Digit2: 'chili', Digit3: 'onion', Digit4: 'potato', Digit5: 'pea' };
        if (keyMap[e.code]) {
          this.selectVeggie(keyMap[e.code]);
        } else if (e.code === 'Space') {
          e.preventDefault();
          this.triggerFeverBarrage();
        }
      });
      window.addEventListener('resize', () => this.resize());
    }

    updatePull(wx, wy) {
      let dx = wx - SLING_X;
      let dy = wy - SLING_Y;
      // 允许往左后下方拉弓，若误拉到右侧则限制为微向右后拉
      if (dx > -10) dx = -10;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_PULL) {
        dx = (dx / dist) * MAX_PULL;
        dy = (dy / dist) * MAX_PULL;
      }
      this.pullX = SLING_X + dx;
      this.pullY = Math.max(165, Math.min(GROUND_Y - 28, SLING_Y + dy));
    }

    startNewRun() {
      this.sfx.unlock();
      this.state = 'playing';
      this.wave = 1;
      this.score = 0;
      this.kills = 0;
      this.burningShots = 0;
      this.bossesKilled = 0;
      this.wallHp = this.wallMaxHp;
      this.wallFlash = 0;
      this.fever = 0;
      this.selectedVeg = 'tomato';
      this.cooldowns = { tomato: 0, chili: 0, onion: 0, potato: 0, pea: 0 };

      this.projectiles = [];
      this.enemies = [];
      this.zones = [];
      this.particles = [];
      this.popups = [];
      this.dragging = false;
      this.pullX = SLING_X;
      this.pullY = SLING_Y;
      this.chargeTime = 0;

      this.dom.startModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');

      this.setupWave(1);
      this.refreshHotbar();
      this.updateHud();
    }

    setupWave(waveNum) {
      this.wave = waveNum;
      this.waveSpawnQueue = [];
      this.waveBreakTimer = 0;
      const total = 7 + waveNum * 3;
      const hpScale = 1 + (waveNum - 1) * 0.22;

      for (let i = 0; i < total; i++) {
        let type = 'worm';
        const r = Math.random();
        if (waveNum >= 4 && r < 0.16) type = 'hornet';
        else if (waveNum >= 3 && r < 0.34) type = 'locust';
        else if (waveNum >= 2 && r < 0.56) type = 'beetle';
        else if (r < 0.78) type = 'snail';
        const delay = i === 0 ? 0.4 : Math.max(0.55, 1.55 - waveNum * 0.08) + Math.random() * 0.5;
        this.waveSpawnQueue.push({ type, delay, hpScale });
      }
      // 每 3 波压轴登场铁头猪 Boss
      if (waveNum % 3 === 0) {
        this.waveSpawnQueue.push({ type: 'pigBoss', delay: 1.6, hpScale: 1 + (waveNum / 3 - 1) * 0.45 });
      }
      this.spawnTimer = 0.5;
      this.spawnPopup(WORLD_W * 0.55, 210, waveNum % 3 === 0 ? ('⚠️ 第 ' + waveNum + ' 波 · 铁头猪 Boss 来袭！') : ('🌾 第 ' + waveNum + ' 波开始！'), '#fde047');
    }

    spawnEnemy(type, hpScale) {
      const spec = ENEMY_SPECS[type];
      const maxHp = Math.round(spec.hp * hpScale);
      const spdScale = 1 + Math.min(0.42, (this.wave - 1) * 0.055);
      const yBase = spec.flying
        ? GROUND_Y + spec.yOff + (Math.random() - 0.5) * 65
        : GROUND_Y - spec.r;
      this.enemies.push({
        type,
        x: WORLD_W + spec.r + 18,
        y: yBase,
        baseY: yBase,
        vx: -spec.spd * spdScale * (0.94 + Math.random() * 0.12),
        hp: maxHp,
        maxHp,
        r: spec.r,
        dmg: spec.dmg,
        score: spec.score,
        flying: spec.flying,
        isBoss: !!spec.isBoss,
        slowTimer: 0,
        burnTimer: 0,
        stunTimer: 0,
        atkCd: 0.6,
        phase: Math.random() * 6.28,
        hitFlash: 0,
        dead: false
      });
    }

    fireVeggie(vx, vy, isBurning) {
      const vegId = this.selectedVeg;
      const spec = VEGGIES[vegId];
      if (!spec) return;

      if (spec.cd > 0) {
        this.cooldowns[vegId] = spec.cd;
        // 切回 0 CD 的番茄奶蛙保证不卡手
        this.selectedVeg = 'tomato';
        this.refreshHotbar();
      }
      if (isBurning) {
        this.burningShots += 1;
        this.shakeTime = 0.16;
        this.shakeMag = 6;
        this.spawnPopup(SLING_X + 35, SLING_Y - 56, '🔥 燃烧发射！', '#fde047');
      }
      this.sfx.launch(isBurning);

      const waveDmgMult = Math.min(1.38, 1 + (this.wave - 1) * 0.045);
      const finalDmg = Math.round((isBurning ? spec.burnDmg : spec.dmg) * waveDmgMult);
      if (vegId === 'pea') {
        const angles = isBurning ? [-0.22, -0.11, 0, 0.11, 0.22] : [-0.14, 0, 0.14];
        const baseSpd = Math.hypot(vx, vy);
        const baseAng = Math.atan2(vy, vx);
        angles.forEach((off) => {
          this.projectiles.push({
            vegId,
            x: SLING_X,
            y: SLING_Y,
            vx: Math.cos(baseAng + off) * baseSpd,
            vy: Math.sin(baseAng + off) * baseSpd,
            r: 17,
            burning: isBurning,
            dmg: finalDmg,
            pierce: isBurning ? 1 : 0,
            hitSet: new Set(),
            comboHits: 0,
            angle: 0,
            dead: false
          });
        });
      } else {
        this.projectiles.push({
          vegId,
          x: SLING_X,
          y: SLING_Y,
          vx,
          vy,
          r: spec.r,
          burning: isBurning,
          dmg: finalDmg,
          pierce: (vegId === 'tomato' && isBurning) ? 4 : 0,
          hitSet: new Set(),
          comboHits: 0,
          angle: 0,
          dead: false
        });
      }
    }

    triggerFeverBarrage() {
      if (this.state !== 'playing' || this.fever < 100) return;
      this.fever = 0;
      this.wallHp = Math.min(this.wallMaxHp, this.wallHp + 10);
      this.shakeTime = 0.35;
      this.shakeMag = 10;
      this.sfx.boom();
      this.spawnPopup(WORLD_W * 0.5, 190, '🔥 烈焰狂潮！城墙 +10 HP', '#fde047');

      for (let i = 0; i < 7; i++) {
        const tx = 360 + i * 125;
        this.projectiles.push({
          vegId: 'chili',
          x: tx - 140,
          y: -40 - i * 45,
          vx: 160,
          vy: 560,
          r: 25,
          burning: true,
          dmg: 96,
          pierce: 0,
          hitSet: new Set(),
          comboHits: 0,
          angle: 0,
          dead: false
        });
      }
      this.updateHud();
    }

    damageEnemy(e, dmg, opts) {
      if (e.dead) return;
      const o = opts || {};
      e.hp -= dmg;
      e.hitFlash = 1;
      if (o.burn) e.burnTimer = Math.max(e.burnTimer, o.burn);
      if (o.slow) e.slowTimer = Math.max(e.slowTimer, o.slow);
      if (o.stun) e.stunTimer = Math.max(e.stunTimer, o.stun);
      if (o.knockback) {
        e.x = Math.min(WORLD_W - 20, e.x + o.knockback * (e.isBoss ? 0.35 : 1));
      }

      if (e.hp <= 0) {
        e.dead = true;
        this.kills += 1;
        if (e.isBoss) {
          this.bossesKilled += 1;
          this.wallHp = Math.min(this.wallMaxHp, this.wallHp + 12);
          this.spawnPopup(e.x, e.y - 44, '👑 Boss 击破！+' + e.score + ' · 城墙+12', '#fde047');
        }
        const mult = o.combo && o.combo >= 2 ? Math.min(2.5, 1 + (o.combo - 1) * 0.35) : 1;
        const pts = Math.round((e.score + (o.isBurning ? 50 : 0)) * mult);
        this.score += pts;
        this.fever = Math.min(100, this.fever + (e.isBoss ? 28 : 7));
        this.sfx.kill();
        this.spawnBurst(e.x, e.y, e.isBoss ? '#facc15' : '#fb923c', e.isBoss ? 28 : 12);
        if (!e.isBoss) {
          this.spawnPopup(e.x, e.y - 26, (mult > 1 ? ('连击 +' + pts) : ('+' + pts)), o.isBurning ? '#fde047' : '#ffffff');
        }
      }
    }

    detonateProjectile(p) {
      const cx = p.x;
      const cy = Math.min(GROUND_Y - 10, p.y);

      if (p.vegId === 'chili') {
        const rad = p.burning ? 175 : 115;
        this.sfx.boom();
        this.shakeTime = p.burning ? 0.28 : 0.16;
        this.shakeMag = p.burning ? 10 : 6;
        this.spawnBurst(cx, cy, '#f97316', p.burning ? 26 : 16);
        this.spawnBurst(cx, cy, '#fde047', 12);
        this.zones.push({ type: 'fire', x: cx, y: GROUND_Y - 8, r: rad * 0.72, life: p.burning ? 3.2 : 1.8, maxLife: p.burning ? 3.2 : 1.8, tick: 0 });
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.dead) continue;
          if (Math.hypot(e.x - cx, e.y - cy) <= rad + e.r) {
            p.comboHits += 1;
            this.damageEnemy(e, p.dmg, { burn: p.burning ? 3.5 : 2.0, isBurning: p.burning, combo: p.comboHits });
          }
        }
      } else if (p.vegId === 'onion') {
        const rad = p.burning ? 190 : 130;
        this.sfx.gas();
        this.spawnBurst(cx, cy, '#c084fc', 18);
        this.zones.push({ type: 'onion', x: cx, y: GROUND_Y - 18, r: rad, life: p.burning ? 4.5 : 3.0, maxLife: p.burning ? 4.5 : 3.0, tick: 0 });
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.dead) continue;
          if (Math.hypot(e.x - cx, e.y - cy) <= rad + e.r) {
            p.comboHits += 1;
            this.damageEnemy(e, p.dmg, { slow: p.burning ? 4.5 : 3.0, isBurning: p.burning, combo: p.comboHits });
          }
        }
      } else if (p.vegId === 'potato') {
        const rad = p.burning ? 185 : 120;
        this.sfx.quake();
        this.shakeTime = 0.25;
        this.shakeMag = p.burning ? 11 : 7;
        this.spawnBurst(cx, GROUND_Y - 6, '#d97706', 20);
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.dead) continue;
          if (Math.hypot(e.x - cx, e.y - cy) <= rad + e.r) {
            p.comboHits += 1;
            this.damageEnemy(e, p.dmg, { knockback: p.burning ? 135 : 80, stun: p.burning ? 1.6 : 0.7, isBurning: p.burning, combo: p.comboHits });
          }
        }
      }
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 240;
        this.particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 70,
          r: 3 + Math.random() * 4.5, color, life: 0.35 + Math.random() * 0.35, maxLife: 0.7
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fde047', life: 1.05, maxLife: 1.05 });
    }

    endRun() {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.sfx.over();

      this.dom.resScore.textContent = this.score.toLocaleString();
      this.dom.resWave.textContent = '第 ' + this.wave + ' 波';
      this.dom.resKills.textContent = String(this.kills);
      this.dom.resBurn.textContent = this.burningShots + ' 次';
      this.dom.naigaiBanner.classList.add('hidden');

      if (window.PlayroomStore && typeof window.PlayroomStore.recordScore === 'function') {
        try {
          const res = window.PlayroomStore.recordScore(GAME_ID, this.score, {
            wave: this.wave,
            kills: this.kills,
            burningShots: this.burningShots,
            bosses: this.bossesKilled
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
      this.animTime += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.wallFlash > 0) this.wallFlash = Math.max(0, this.wallFlash - dt * 4);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 420 * dt; pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 42 * dt; pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') return;

      // 1. 冷却 & 蓄力燃烧计时
      let cdChanged = false;
      Object.keys(this.cooldowns).forEach((k) => {
        if (this.cooldowns[k] > 0) {
          this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
          cdChanged = true;
        }
      });
      if (cdChanged) this.refreshHotbar();

      if (this.dragging) {
        const dist = Math.hypot(SLING_X - this.pullX, SLING_Y - this.pullY);
        if (dist > 14) {
          this.chargeTime += dt;
          if (this.chargeTime >= BURN_CHARGE_SEC && !this.burnSoundPlayed) {
            this.burnSoundPlayed = true;
            this.sfx.burnReady();
            this.spawnBurst(this.pullX, this.pullY, '#f97316', 10);
          }
        }
      }

      // 2. 波次刷怪
      if (this.waveSpawnQueue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const next = this.waveSpawnQueue.shift();
          this.spawnEnemy(next.type, next.hpScale);
          this.spawnTimer = this.waveSpawnQueue.length > 0 ? this.waveSpawnQueue[0].delay : 0;
        }
      } else if (this.enemies.length === 0) {
        this.waveBreakTimer += dt;
        if (this.waveBreakTimer > 1.45) {
          const bonus = 300 + this.wave * 120;
          this.score += bonus;
          this.wallHp = Math.min(this.wallMaxHp, this.wallHp + 10);
          this.sfx.waveClear();
          this.spawnPopup(WORLD_W * 0.55, 255, '🎉 守住第 ' + this.wave + ' 波 +' + bonus, '#4ade80');
          this.setupWave(this.wave + 1);
        }
      }

      // 3. 持续区域（火海/洋葱紫雾）
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        z.life -= dt;
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = 0.4;
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.dead) continue;
            if (Math.abs(e.x - z.x) <= z.r + e.r && (!e.flying || z.type === 'onion')) {
              if (z.type === 'fire') this.damageEnemy(e, 14, { burn: 1.5, isBurning: true });
              else this.damageEnemy(e, 8, { slow: 1.8 });
            }
          }
        }
        if (z.life <= 0) this.zones.splice(i, 1);
      }

      // 4. 蔬菜奶蛙弹道更新
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        if (p.dead) { this.projectiles.splice(i, 1); continue; }
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += 7.5 * dt;

        if (p.burning && Math.random() < 0.65) {
          this.particles.push({
            x: p.x - p.vx * 0.015, y: p.y - p.vy * 0.015,
            vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 50,
            r: 4 + Math.random() * 4, color: Math.random() < 0.5 ? '#f97316' : '#fde047',
            life: 0.24, maxLife: 0.24
          });
        }

        // 命中敌人
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.dead || p.hitSet.has(e)) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r) {
            p.hitSet.add(e);
            if (p.vegId === 'chili' || p.vegId === 'onion' || p.vegId === 'potato') {
              this.detonateProjectile(p);
              p.dead = true;
              break;
            } else {
              p.comboHits += 1;
              this.sfx.hit();
              this.damageEnemy(e, p.dmg, {
                burn: p.burning ? 2.5 : 0,
                knockback: p.burning ? 32 : 14,
                isBurning: p.burning,
                combo: p.comboHits
              });
              if (p.pierce > 0) {
                p.pierce -= 1;
              } else {
                p.dead = true;
                break;
              }
            }
          }
        }
        if (p.dead) { this.projectiles.splice(i, 1); continue; }

        // 落地触发范围效果或消失
        if (p.y + p.r >= GROUND_Y) {
          p.y = GROUND_Y - p.r;
          if (p.vegId === 'chili' || p.vegId === 'onion' || p.vegId === 'potato') {
            this.detonateProjectile(p);
          } else {
            this.spawnBurst(p.x, GROUND_Y - 4, '#d4a373', 6);
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.x > WORLD_W + 100 || p.x < -100) {
          this.projectiles.splice(i, 1);
        }
      }

      // 5. 敌人前进与攻城
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) { this.enemies.splice(i, 1); continue; }
        e.phase += dt * 7;
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 7);
        if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
        if (e.burnTimer > 0) {
          e.burnTimer = Math.max(0, e.burnTimer - dt);
          e.hp -= 12 * dt;
          if (Math.random() < 0.2) this.spawnBurst(e.x, e.y - 10, '#f97316', 1);
          if (e.hp <= 0) {
            this.damageEnemy(e, 1, { isBurning: true });
            continue;
          }
        }

        if (e.stunTimer <= 0) {
          const spdMult = e.slowTimer > 0 ? 0.45 : 1;
          if (e.x - e.r > WALL_X + 6) {
            e.x += e.vx * spdMult * dt;
          } else {
            e.atkCd -= dt;
            if (e.atkCd <= 0) {
              e.atkCd = 1.05;
              this.wallHp -= e.dmg;
              this.wallFlash = 1;
              this.shakeTime = 0.14;
              this.shakeMag = 6;
              this.sfx.wallHit();
              this.spawnBurst(WALL_X + 4, e.y, '#ef4444', 7);
              if (this.wallHp <= 0) {
                this.wallHp = 0;
                this.updateHud();
                this.endRun();
                return;
              }
            }
          }
        }

        if (e.flying) {
          e.y = e.baseY + Math.sin(e.phase * 0.8) * 18;
        }
      }

      this.updateHud();
    }

    // 绘制正版暖黄梨形奶蛙本体（严格对齐用户三视图：无脖梨形暖黄身 + 奶白大圆肚 + 圆绿眼 + 棕褐手脚）
    drawBaseNaiwa(ctx, r, opts) {
      const o = opts || {};
      // 棕褐色小手与蹼脚
      ctx.fillStyle = '#4a3c2c';
      ctx.beginPath();
      ctx.ellipse(-r * 0.82, r * 0.2, r * 0.26, r * 0.14, -0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.82, r * 0.2, r * 0.26, r * 0.14, 0.35, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.45, r * 0.92, r * 0.28, r * 0.13, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.45, r * 0.92, r * 0.28, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      // 暖黄梨形无脖身体
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, '#ffe761');
      grad.addColorStop(0.55, '#ffd43b');
      grad.addColorStop(1, '#e89a14');
      ctx.fillStyle = o.bodyFill || grad;
      ctx.strokeStyle = o.bodyStroke || '#8c5406';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.bezierCurveTo(r * 0.56, -r * 0.95, r * 0.72, -r * 0.28, r * 0.88, r * 0.24);
      ctx.bezierCurveTo(r * 0.96, r * 0.76, r * 0.52, r * 0.98, 0, r * 0.98);
      ctx.bezierCurveTo(-r * 0.52, r * 0.98, -r * 0.96, r * 0.76, -r * 0.88, r * 0.24);
      ctx.bezierCurveTo(-r * 0.72, -r * 0.28, -r * 0.56, -r * 0.95, 0, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白圆肚皮
      if (!o.hideBelly) {
        ctx.fillStyle = '#fff6dc';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.36, r * 0.56, r * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 两颗小圆绿眼 + 黑瞳
      [-r * 0.28, r * 0.28].forEach((ex) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, -r * 0.44, r * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e9d5b';
        ctx.beginPath();
        ctx.arc(ex, -r * 0.44, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + 0.6, -r * 0.44, r * 0.065, 0, Math.PI * 2);
        ctx.fill();
      });

      // 嘴巴
      if (o.laughing) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.arc(0, -r * 0.18, r * 0.24, 0, Math.PI);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#5c1a1b';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -r * 0.24, r * 0.18, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }

    drawVeggieNaiwa(ctx, vegId, x, y, r, angle, isBurning) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle || 0);

      // 蓄满燃烧烈焰光环
      if (isBurning) {
        const pulse = 1 + Math.sin(this.animTime * 28) * 0.1;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.68)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.48 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.22 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      if (vegId === 'tomato') {
        this.drawBaseNaiwa(ctx, r, { laughing: isBurning });
        // 红番茄帽 + 绿蒂叶
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 0.62, r * 0.64, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.24);
        ctx.lineTo(-r * 0.28, -r * 1.44);
        ctx.lineTo(0, -r * 1.32);
        ctx.lineTo(r * 0.28, -r * 1.44);
        ctx.closePath();
        ctx.fill();
      } else if (vegId === 'chili') {
        this.drawBaseNaiwa(ctx, r, { laughing: true });
        // 辣椒红外套壳
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 2, r * 0.92, -0.35, Math.PI + 0.35);
        ctx.stroke();
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.94);
        ctx.quadraticCurveTo(r * 0.25, -r * 1.38, r * 0.5, -r * 1.24);
        ctx.stroke();
      } else if (vegId === 'onion') {
        this.drawBaseNaiwa(ctx, r, { laughing: isBurning });
        // 紫皮洋葱围裙 + 绿葱苗
        ctx.fillStyle = 'rgba(168, 85, 247, 0.85)';
        ctx.strokeStyle = '#581c87';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, r * 0.25, r * 0.86, 0.08, Math.PI - 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.9); ctx.lineTo(-6, -r * 1.36);
        ctx.moveTo(0, -r * 0.9); ctx.lineTo(0, -r * 1.44);
        ctx.moveTo(0, -r * 0.9); ctx.lineTo(6, -r * 1.36);
        ctx.stroke();
      } else if (vegId === 'potato') {
        this.drawBaseNaiwa(ctx, r, { bodyFill: '#d9a441', bodyStroke: '#713f12', laughing: false });
        // 土豆斑点 + 小芽
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.arc(-r * 0.44, r * 0.08, 2.6, 0, Math.PI * 2);
        ctx.arc(r * 0.48, -r * 0.05, 2.4, 0, Math.PI * 2);
        ctx.arc(r * 0.3, r * 0.56, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 豌豆三胞胎奶蛙（绿豆荚托着暖黄奶蛙）
        this.drawBaseNaiwa(ctx, r, { laughing: true });
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#166534';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, r * 0.35, r * 0.95, 0.15, Math.PI - 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    drawEnemy(ctx, e) {
      ctx.save();
      ctx.translate(e.x, e.y);
      const bob = Math.sin(e.phase) * 3;
      ctx.translate(0, bob);

      // 状态光圈（减速紫 / 灼烧橙）
      if (e.slowTimer > 0) {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 7, 0, Math.PI * 2);
        ctx.fill();
      }

      const flash = e.hitFlash > 0.25;
      if (e.type === 'worm') {
        ctx.fillStyle = flash ? '#ffffff' : '#84cc16';
        ctx.strokeStyle = '#365314';
        ctx.lineWidth = 2.5;
        for (let k = 2; k >= 0; k--) {
          ctx.beginPath();
          ctx.arc(k * 12 - 6, Math.sin(e.phase + k) * 3, e.r * (0.78 - k * 0.08), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // 红拳套
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(-e.r * 0.8, 4, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(-10, -5, 3, 0, Math.PI * 2);
        ctx.arc(-2, -5, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'snail') {
        ctx.fillStyle = flash ? '#fff' : '#d8b4fe';
        ctx.beginPath();
        ctx.ellipse(-4, 10, e.r * 0.95, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flash ? '#fff' : '#b45309';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(4, -2, e.r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(-18, -4, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'beetle') {
        ctx.fillStyle = flash ? '#fff' : '#78350f';
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 2, e.r, e.r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 独角
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-e.r * 0.7, -4);
        ctx.lineTo(-e.r * 1.35, -14);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(-10, -4, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'locust' || e.type === 'hornet') {
        const wingFlap = Math.sin(e.phase * 4) * 10;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.75)';
        ctx.beginPath();
        ctx.ellipse(2, -16 + wingFlap * 0.4, 15, 7, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flash ? '#fff' : (e.type === 'hornet' ? '#facc15' : '#4ade80');
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, e.r, e.r * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (e.type === 'hornet') {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(-4, -12, 5, 24);
          ctx.fillRect(6, -11, 5, 22);
        }
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(-9, -3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'pigBoss') {
        // 铁头猪 Boss
        ctx.fillStyle = flash ? '#fff' : '#f9a8d4';
        ctx.strokeStyle = '#831843';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 4, e.r * 0.88, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 铁头盔
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -10, e.r * 0.76, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 猪鼻子
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.ellipse(-10, 4, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(-14, 4, 2.4, 0, Math.PI * 2);
        ctx.arc(-6, 4, 2.4, 0, Math.PI * 2);
        ctx.arc(-16, -8, 3.6, 0, Math.PI * 2);
        ctx.arc(2, -8, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 血条
      const bw = e.isBoss ? 78 : 38;
      const bh = e.isBoss ? 8 : 5;
      const by = -e.r - 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(-bw * 0.5, by, bw, bh);
      ctx.fillStyle = e.isBoss ? '#facc15' : '#ef4444';
      ctx.fillRect(-bw * 0.5, by, bw * Math.max(0, e.hp / e.maxHp), bh);

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const cw = this.canvas.width / this.dpr;
      const ch = this.canvas.height / this.dpr;
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, cw, ch);

      ctx.translate(this.offsetX, this.offsetY);
      ctx.scale(this.viewScale, this.viewScale);

      if (this.shakeTime > 0) {
        const mag = this.shakeMag * (this.shakeTime / 0.3);
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 阳光菜园背景
      const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      sky.addColorStop(0, '#38bdf8');
      sky.addColorStop(0.55, '#bae6fd');
      sky.addColorStop(1, '#fef3c7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // 远山与红谷仓
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.moveTo(0, 450);
      ctx.quadraticCurveTo(340, 340, 720, 430);
      ctx.quadraticCurveTo(1040, 350, WORLD_W, 420);
      ctx.lineTo(WORLD_W, WORLD_H);
      ctx.lineTo(0, WORLD_H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#dc2626';
      ctx.fillRect(1080, 326, 94, 72);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(1068, 328); ctx.lineTo(1127, 282); ctx.lineTo(1186, 328); ctx.closePath(); ctx.fill();

      // 草地与泥土跑道
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, GROUND_Y - 36, WORLD_W, WORLD_H - GROUND_Y + 36);
      ctx.fillStyle = '#e6c28b';
      ctx.fillRect(WALL_X, GROUND_Y - 12, WORLD_W - WALL_X, 58);

      // 持续火焰/洋葱毒雾区域
      for (let i = 0; i < this.zones.length; i++) {
        const z = this.zones[i];
        const alpha = Math.min(0.65, (z.life / z.maxLife) * 0.75);
        ctx.fillStyle = z.type === 'fire'
          ? ('rgba(249, 115, 22, ' + alpha + ')')
          : ('rgba(168, 85, 247, ' + alpha + ')');
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.r, z.type === 'fire' ? 20 : 34, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 木头城墙防线
      ctx.fillStyle = this.wallFlash > 0.1 ? '#fca5a5' : '#9a5b2c';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(WALL_X - 42 + k * 16, GROUND_Y - 118, 16, 122);
        ctx.strokeRect(WALL_X - 42 + k * 16, GROUND_Y - 118, 16, 122);
      }
      ctx.fillStyle = '#78350f';
      ctx.fillRect(WALL_X - 46, GROUND_Y - 92, 56, 14);
      ctx.fillRect(WALL_X - 46, GROUND_Y - 46, 56, 14);

      // 弹弓后叉
      ctx.strokeStyle = '#6b3e1b';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(SLING_X, GROUND_Y);
      ctx.lineTo(SLING_X, SLING_Y + 52);
      ctx.lineTo(SLING_X + 24, SLING_Y - 8);
      ctx.stroke();

      // 蓄力与瞄准抛物线预览
      const isBurningReady = this.dragging && this.chargeTime >= BURN_CHARGE_SEC;
      if (this.dragging) {
        const dx = SLING_X - this.pullX;
        const dy = SLING_Y - this.pullY;
        const dist = Math.hypot(dx, dy);
        if (dist > 20) {
          const vx = dx * LAUNCH_MULT;
          const vy = dy * LAUNCH_MULT;
          ctx.fillStyle = isBurningReady ? 'rgba(250, 204, 21, 0.92)' : 'rgba(255, 255, 255, 0.78)';
          for (let step = 1; step <= 14; step++) {
            const t = step * 0.065;
            const px = SLING_X + vx * t;
            const py = SLING_Y + vy * t + 0.5 * GRAVITY * t * t;
            if (py > GROUND_Y) break;
            ctx.beginPath();
            ctx.arc(px, py, isBurningReady ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // 蓄力燃烧弧形进度条
        const pct = Math.min(1, this.chargeTime / BURN_CHARGE_SEC);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(this.pullX, this.pullY, 34, -Math.PI * 0.5, Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = isBurningReady ? '#fde047' : '#f97316';
        ctx.beginPath();
        ctx.arc(this.pullX, this.pullY, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
        ctx.stroke();
      }

      // 皮筋后线 + 待发蔬菜奶蛙 + 皮筋前线
      const vegSpec = VEGGIES[this.selectedVeg];
      const loadedX = this.dragging ? this.pullX : SLING_X;
      const loadedY = this.dragging ? this.pullY : SLING_Y;

      ctx.strokeStyle = isBurningReady ? '#fde047' : '#5c2d16';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(SLING_X + 20, SLING_Y - 4);
      ctx.lineTo(loadedX, loadedY);
      ctx.stroke();

      if (vegSpec) {
        this.drawVeggieNaiwa(ctx, this.selectedVeg, loadedX, loadedY, vegSpec.r, 0, isBurningReady);
      }

      ctx.strokeStyle = isBurningReady ? '#fde047' : '#7c3f1d';
      ctx.beginPath();
      ctx.moveTo(SLING_X - 22, SLING_Y - 4);
      ctx.lineTo(loadedX, loadedY);
      ctx.stroke();

      // 弹弓前叉
      ctx.strokeStyle = '#8c5223';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(SLING_X, SLING_Y + 52);
      ctx.lineTo(SLING_X - 24, SLING_Y - 8);
      ctx.stroke();

      // 敌人
      for (let i = 0; i < this.enemies.length; i++) {
        this.drawEnemy(ctx, this.enemies[i]);
      }

      // 飞行中的蔬菜奶蛙
      for (let i = 0; i < this.projectiles.length; i++) {
        const p = this.projectiles[i];
        this.drawVeggieNaiwa(ctx, p.vegId, p.x, p.y, p.r, p.angle, p.burning);
      }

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
        ctx.font = '900 18px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(20, 12, 8, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    loop(now) {
      const dt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame(this.loop);
    }
  }

  new BurningNaiwaGame();
})();
