(function () {
  'use strict';

  const GAME_ID = 'naiwa-brick';
  const ARENA_W = 960;
  const ARENA_H = 540;
  const COLS = 10;
  const PAD_X = 24;
  const TOP_Y = 24;
  const CELL_W = (ARENA_W - PAD_X * 2) / COLS;
  const CELL_H = 44;
  const DANGER_Y = ARENA_H - 76;
  const LAUNCH_Y = ARENA_H - 36;
  const BALL_R = 7.5;
  const BALL_SPEED = 760;

  const NEON_COLORS = [
    { stroke: '#38bdf8', fill: 'rgba(14,165,233,0.24)', text: '#e0f2fe' },
    { stroke: '#f472b6', fill: 'rgba(236,72,153,0.24)', text: '#fce7f3' },
    { stroke: '#facc15', fill: 'rgba(234,179,8,0.24)',  text: '#fef9c3' },
    { stroke: '#c084fc', fill: 'rgba(168,85,247,0.24)', text: '#f3e8ff' },
    { stroke: '#4ade80', fill: 'rgba(34,197,94,0.24)',  text: '#dcfce7' }
  ];

  const PERK_POOL = [
    { id: 'balls4',    ico: '🟡', name: '弹球 +4',   desc: '立即增加 4 颗常驻奶蛙能量球' },
    { id: 'lightning', ico: '⚡', name: '连锁闪电',  desc: '命中砖块 22% 概率电击相邻 2 块砖' },
    { id: 'fire',      ico: '🔥', name: '烈焰溅射',  desc: '命中砖块 20% 概率触发范围爆炸伤害' },
    { id: 'crit',      ico: '💥', name: '暴击核心',  desc: '弹球有 28% 概率造成双倍暴击伤害' },
    { id: 'damage',    ico: '💎', name: '能量增幅',  desc: '所有弹球基础伤害永久 +1' },
    { id: 'frost',     ico: '❄️', name: '冰霜护盾',  desc: '立即冻结所有砖块本回合不下移且扣 25% 血' }
  ];

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastHitMs = 0;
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
        g.gain.setValueAtTime(vol || 0.08, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    hit(combo) {
      const now = performance.now();
      if (now - this.lastHitMs < 24) return;
      this.lastHitMs = now;
      const f = Math.min(1400, 340 + (combo % 28) * 32);
      this.tone(f, 0.06, 'triangle', 0.075, f * 1.15);
    }
    breakBrick() { this.tone(680, 0.09, 'sine', 0.09, 1080); }
    pickup() { this.tone(860, 0.11, 'triangle', 0.11, 1340); }
    boom() { this.tone(150, 0.25, 'sawtooth', 0.14, 42); }
    perk() { this.tone(520, 0.14, 'triangle', 0.13, 1040); }
    over() { this.tone(240, 0.34, 'sawtooth', 0.15, 65); }
  }

  class BrickGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.state = 'menu'; // menu | aiming | firing | perk | over
      this.wave = 1;
      this.score = 0;
      this.ballCount = 5;
      this.ballDamage = 1;
      this.speedMult = 1;
      this.turnCombo = 0;
      this.maxCombo = 0;
      this.skipNextDrop = false;

      this.perks = { lightning: 0, fire: 0, crit: 0 };

      this.launchX = ARENA_W * 0.5;
      this.nextLaunchX = null;
      this.aiming = false;
      this.aimValid = false;
      this.aimAngle = -Math.PI * 0.5;
      this.aimPtrId = null;

      this.ballsToFire = 0;
      this.fireCooldown = 0;
      this.fireAngle = -Math.PI * 0.5;

      this.balls = [];
      this.bricks = [];
      this.pickups = [];
      this.particles = [];
      this.bolts = [];
      this.popups = [];

      this.dpr = 1;

      this.dom = {
        hudWave: document.getElementById('hudWave'),
        hudScore: document.getElementById('hudScore'),
        hudBalls: document.getElementById('hudBalls'),
        btnSpeed: document.getElementById('btnSpeed'),
        btnRecall: document.getElementById('btnRecall'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        perkStrip: document.getElementById('perkStrip'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        perkModal: document.getElementById('perkModal'),
        perkTitle: document.getElementById('perkTitle'),
        perkChoices: document.getElementById('perkChoices'),
        overModal: document.getElementById('overModal'),
        resScore: document.getElementById('resScore'),
        resWave: document.getElementById('resWave'),
        resBalls: document.getElementById('resBalls'),
        resCombo: document.getElementById('resCombo'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.bindUI();
      this.resize();
      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    resize() {
      const parent = this.canvas.parentElement;
      const rect = parent.getBoundingClientRect();
      const scale = Math.min((rect.width - 4) / ARENA_W, (rect.height - 4) / ARENA_H);
      const cssW = Math.max(240, Math.floor(ARENA_W * scale));
      const cssH = Math.max(160, Math.floor(ARENA_H * scale));
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(cssW * this.dpr);
      this.canvas.height = Math.round(cssH * this.dpr);
    }

    clientToArena(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / Math.max(1, rect.width)) * ARENA_W,
        y: ((clientY - rect.top) / Math.max(1, rect.height)) * ARENA_H
      };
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
      this.dom.btnSpeed.addEventListener('click', () => {
        this.speedMult = this.speedMult === 1 ? 2 : 1;
        this.dom.btnSpeed.textContent = this.speedMult === 2 ? '⏩ 2x' : '⏩ 1x';
        this.dom.btnSpeed.classList.toggle('active', this.speedMult === 2);
      });
      this.dom.btnRecall.addEventListener('click', () => {
        if (this.state !== 'firing') return;
        this.ballsToFire = 0;
        this.balls.forEach((b) => { b.returning = true; });
      });

      this.dom.btnStart.addEventListener('click', () => this.startNewRun());
      this.dom.btnAgain.addEventListener('click', () => this.startNewRun());

      const updateAimFromClient = (cx, cy) => {
        const pt = this.clientToArena(cx, cy);
        const dx = pt.x - this.launchX;
        const dy = pt.y - LAUNCH_Y;
        const dist = Math.hypot(dx, dy);
        // 拖回发射台附近或向下拖拉时视为取消瞄准
        if (dist < 16 || dy > 16) {
          this.aimValid = false;
          return;
        }
        this.aimValid = true;
        // 限制仰角在 -168° ~ -12°，防止纯水平无限弹墙
        let ang = Math.atan2(dy, dx);
        if (dy > -18) {
          ang = dx >= 0 ? -0.22 : -(Math.PI - 0.22);
        }
        ang = Math.max(-(Math.PI - 0.18), Math.min(-0.18, ang));
        this.aimAngle = ang;
      };
      const cancelAim = () => {
        this.aiming = false;
        this.aimValid = false;
        this.aimPtrId = null;
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'aiming') return;
        e.preventDefault();
        this.sfx.unlock();
        this.aiming = true;
        this.aimValid = false;
        this.aimPtrId = e.pointerId;
        try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        updateAimFromClient(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.aiming || e.pointerId !== this.aimPtrId) return;
        updateAimFromClient(e.clientX, e.clientY);
      });
      const finishAim = (e) => {
        if (!this.aiming || (e && e.pointerId !== this.aimPtrId)) return;
        const canFire = this.aimValid;
        cancelAim();
        if (canFire) this.fireVolley();
      };
      this.canvas.addEventListener('pointerup', finishAim);
      this.canvas.addEventListener('pointercancel', cancelAim);
      window.addEventListener('blur', cancelAim);
      document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAim(); });
      window.addEventListener('resize', () => this.resize());
    }

    startNewRun() {
      this.sfx.unlock();
      this.wave = 1;
      this.score = 0;
      this.ballCount = 5;
      this.ballDamage = 1;
      this.turnCombo = 0;
      this.maxCombo = 0;
      this.skipNextDrop = false;
      this.perks = { lightning: 0, fire: 0, crit: 0 };
      this.launchX = ARENA_W * 0.5;
      this.nextLaunchX = null;
      this.balls = [];
      this.bricks = [];
      this.pickups = [];
      this.particles = [];
      this.bolts = [];
      this.popups = [];

      this.spawnWaveRow(1);
      this.state = 'aiming';
      this.dom.startModal.classList.add('hidden');
      this.dom.perkModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
      this.updateHud();
    }

    spawnWaveRow(waveNum) {
      // 现有砖块下移一行（若触发了冰霜护盾则本回合跳过下移）
      if (!this.skipNextDrop) {
        for (let i = 0; i < this.bricks.length; i++) {
          this.bricks[i].row += 1;
          this.bricks[i].y = TOP_Y + this.bricks[i].row * CELL_H;
        }
        for (let i = 0; i < this.pickups.length; i++) {
          this.pickups[i].row += 1;
          this.pickups[i].y = TOP_Y + this.pickups[i].row * CELL_H + CELL_H * 0.5;
        }
      } else {
        this.skipNextDrop = false;
      }

      // 清理越界球道具
      this.pickups = this.pickups.filter((pk) => pk.y < DANGER_Y);

      // 检查是否压底失败
      for (let i = 0; i < this.bricks.length; i++) {
        if (this.bricks[i].y + this.bricks[i].h >= DANGER_Y) {
          this.endRun();
          return;
        }
      }

      // 在第 0 行生成新砖块与 +1 球
      const ballCol = Math.floor(Math.random() * COLS);
      const baseHp = Math.max(3, Math.round(waveNum * (2.6 + waveNum * 0.14)));

      for (let c = 0; c < COLS; c++) {
        const cx = PAD_X + c * CELL_W;
        if (c === ballCol) {
          this.pickups.push({
            row: 0,
            x: cx + CELL_W * 0.5,
            y: TOP_Y + CELL_H * 0.5,
            r: 12,
            taken: false
          });
          continue;
        }
        const chance = Math.min(0.76, 0.48 + waveNum * 0.015);
        if (Math.random() < chance) {
          const isBomb = Math.random() < 0.09;
          const isHeavy = !isBomb && Math.random() < 0.22;
          const hp = isBomb ? Math.max(2, Math.round(baseHp * 0.65)) : (isHeavy ? Math.round(baseHp * 1.7) : baseHp);
          const colorIdx = (waveNum + c) % NEON_COLORS.length;
          this.bricks.push({
            row: 0,
            x: cx + 4,
            y: TOP_Y,
            w: CELL_W - 8,
            h: CELL_H - 8,
            hp,
            maxHp: hp,
            isBomb,
            colorIdx,
            hitFlash: 0
          });
        }
      }
    }

    fireVolley() {
      this.state = 'firing';
      this.ballsToFire = this.ballCount;
      this.fireCooldown = 0;
      this.fireAngle = this.aimAngle;
      this.nextLaunchX = null;
      this.turnCombo = 0;
    }

    openPerkModal() {
      this.state = 'perk';
      this.dom.perkTitle.textContent = '第 ' + this.wave + ' 波达成！选择一项肉鸽强化';
      const pool = PERK_POOL.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      const picks = pool.slice(0, 3);
      this.dom.perkChoices.innerHTML = picks.map((p) => (
        '<button type="button" class="perk-card" data-perk="' + p.id + '">' +
        '<div class="perk-ico">' + p.ico + '</div>' +
        '<div class="perk-name">' + p.name + '</div>' +
        '<div class="perk-desc">' + p.desc + '</div>' +
        '</button>'
      )).join('');

      this.dom.perkChoices.querySelectorAll('.perk-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-perk');
          this.applyPerk(id);
          this.dom.perkModal.classList.add('hidden');
          this.state = 'aiming';
          this.updateHud();
        });
      });
      this.dom.perkModal.classList.remove('hidden');
    }

    applyPerk(id) {
      this.sfx.perk();
      if (id === 'balls4') this.ballCount += 4;
      else if (id === 'damage') this.ballDamage += 1;
      else if (id === 'lightning') this.perks.lightning += 1;
      else if (id === 'fire') this.perks.fire += 1;
      else if (id === 'crit') this.perks.crit += 1;
      else if (id === 'frost') {
        this.skipNextDrop = true;
        for (let i = this.bricks.length - 1; i >= 0; i--) {
          const b = this.bricks[i];
          const dmg = Math.max(1, Math.ceil(b.hp * 0.25));
          this.damageBrick(b, dmg, false);
        }
        this.spawnPopup(ARENA_W * 0.5, ARENA_H * 0.45, '❄️ 全场冰霜削血！', '#67e8f9');
      }
      this.updateHud();
    }

    updateHud() {
      this.dom.hudWave.textContent = String(this.wave);
      this.dom.hudScore.textContent = String(this.score);
      this.dom.hudBalls.textContent = String(this.ballCount);
      const tags = [];
      if (this.ballDamage > 1) tags.push('💎 伤害' + this.ballDamage);
      if (this.perks.lightning) tags.push('⚡闪电Lv' + this.perks.lightning);
      if (this.perks.fire) tags.push('🔥烈焰Lv' + this.perks.fire);
      if (this.perks.crit) tags.push('💥暴击Lv' + this.perks.crit);
      this.dom.perkStrip.textContent = tags.length ? ('当前构筑：' + tags.join(' · ')) : '✨ 拖拽瞄准松手发射弹球 · 每 3 波三选一肉鸽强化！';
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 210;
        this.particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          r: 2 + Math.random() * 3.5, color, life: 0.35 + Math.random() * 0.25, maxLife: 0.6
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fde047', life: 0.85, maxLife: 0.85 });
    }

    damageBrick(brick, dmg, allowProcs) {
      if (brick.hp <= 0) return;
      brick.hp -= dmg;
      brick.hitFlash = 1;
      this.score += Math.min(dmg, brick.maxHp) * 5;
      this.turnCombo += 1;
      if (this.turnCombo > this.maxCombo) this.maxCombo = this.turnCombo;

      const bcx = brick.x + brick.w * 0.5;
      const bcy = brick.y + brick.h * 0.5;

      if (allowProcs) {
        if (this.perks.lightning > 0 && Math.random() < 0.22) {
          const chainDmg = this.ballDamage + this.perks.lightning;
          let hits = 0;
          for (let i = 0; i < this.bricks.length && hits < 2; i++) {
            const ob = this.bricks[i];
            if (ob === brick || ob.hp <= 0) continue;
            const ox = ob.x + ob.w * 0.5, oy = ob.y + ob.h * 0.5;
            if (Math.hypot(ox - bcx, oy - bcy) < 165) {
              this.bolts.push({ x1: bcx, y1: bcy, x2: ox, y2: oy, life: 0.16 });
              this.damageBrick(ob, chainDmg, false);
              hits++;
            }
          }
        }
        if (this.perks.fire > 0 && Math.random() < 0.20) {
          const splashDmg = this.ballDamage + this.perks.fire;
          this.spawnBurst(bcx, bcy, '#ff7a2f', 10);
          for (let i = 0; i < this.bricks.length; i++) {
            const ob = this.bricks[i];
            if (ob === brick || ob.hp <= 0) continue;
            const ox = ob.x + ob.w * 0.5, oy = ob.y + ob.h * 0.5;
            if (Math.hypot(ox - bcx, oy - bcy) < 115) {
              this.damageBrick(ob, splashDmg, false);
            }
          }
        }
      }

      if (brick.hp <= 0) {
        const col = brick.isBomb ? '#ff7a2f' : NEON_COLORS[brick.colorIdx].stroke;
        this.spawnBurst(bcx, bcy, col, 12);
        this.score += 35;
        if (brick.isBomb) {
          this.sfx.boom();
          this.spawnPopup(bcx, bcy, '💥 爆破清场!', '#fde047');
          for (let i = 0; i < this.bricks.length; i++) {
            const ob = this.bricks[i];
            if (ob === brick || ob.hp <= 0) continue;
            const ox = ob.x + ob.w * 0.5, oy = ob.y + ob.h * 0.5;
            if (Math.hypot(ox - bcx, oy - bcy) < 155) {
              this.damageBrick(ob, Math.max(4, Math.ceil(this.wave * 2.5)), false);
            }
          }
        } else {
          this.sfx.breakBrick();
        }
      }
    }

    endRun() {
      if (this.state === 'over') return;
      this.state = 'over';
      this.sfx.over();

      this.dom.resScore.textContent = this.score.toLocaleString();
      this.dom.resWave.textContent = String(this.wave);
      this.dom.resBalls.textContent = String(this.ballCount);
      this.dom.resCombo.textContent = String(this.maxCombo);
      this.dom.naigaiBanner.classList.add('hidden');

      if (window.PlayroomStore && typeof window.PlayroomStore.recordScore === 'function') {
        try {
          const res = window.PlayroomStore.recordScore(GAME_ID, this.score, {
            wave: this.wave,
            balls: this.ballCount,
            maxCombo: this.maxCombo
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
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life -= dt;
        if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].y -= 36 * dt;
        this.popups[i].life -= dt;
        if (this.popups[i].life <= 0) this.popups.splice(i, 1);
      }
      for (let i = 0; i < this.bricks.length; i++) {
        if (this.bricks[i].hitFlash > 0) this.bricks[i].hitFlash = Math.max(0, this.bricks[i].hitFlash - dt * 8);
      }

      if (this.state !== 'firing') return;

      const simDt = dt * this.speedMult;

      // 逐颗发射能量球
      if (this.ballsToFire > 0) {
        this.fireCooldown -= simDt;
        while (this.fireCooldown <= 0 && this.ballsToFire > 0) {
          this.balls.push({
            x: this.launchX,
            y: LAUNCH_Y,
            vx: Math.cos(this.fireAngle) * BALL_SPEED,
            vy: Math.sin(this.fireAngle) * BALL_SPEED,
            returning: false
          });
          this.ballsToFire -= 1;
          this.fireCooldown += 0.055;
        }
      }

      // 子步进防高速穿砖
      const steps = this.speedMult === 2 ? 4 : 2;
      const sdt = simDt / steps;

      for (let s = 0; s < steps; s++) {
        for (let i = this.balls.length - 1; i >= 0; i--) {
          const b = this.balls[i];
          if (b.returning) {
            const tx = this.nextLaunchX !== null ? this.nextLaunchX : this.launchX;
            const dx = tx - b.x;
            const dy = LAUNCH_Y - b.y;
            const d = Math.hypot(dx, dy);
            if (d < 22) {
              this.balls.splice(i, 1);
            } else {
              b.x += (dx / d) * 1400 * sdt;
              b.y += (dy / d) * 1400 * sdt;
            }
            continue;
          }

          b.x += b.vx * sdt;
          b.y += b.vy * sdt;

          // 左右顶墙反弹
          if (b.x - BALL_R < 0) { b.x = BALL_R; b.vx = Math.abs(b.vx); }
          if (b.x + BALL_R > ARENA_W) { b.x = ARENA_W - BALL_R; b.vx = -Math.abs(b.vx); }
          if (b.y - BALL_R < 0) { b.y = BALL_R; b.vy = Math.abs(b.vy); }

          // 防止几乎水平卡死，给微小向下偏移
          if (Math.abs(b.vy) < 42) {
            b.vy = b.vy >= 0 ? 48 : -48;
          }

          // 落地收球
          if (b.y + BALL_R >= LAUNCH_Y + 6 && b.vy > 0) {
            if (this.nextLaunchX === null) {
              this.nextLaunchX = Math.max(44, Math.min(ARENA_W - 44, b.x));
            }
            b.returning = true;
            continue;
          }

          // 吃 +1 球
          for (let j = 0; j < this.pickups.length; j++) {
            const pk = this.pickups[j];
            if (pk.taken) continue;
            if (Math.hypot(b.x - pk.x, b.y - pk.y) < BALL_R + pk.r) {
              pk.taken = true;
              this.ballCount += 1;
              this.sfx.pickup();
              this.spawnBurst(pk.x, pk.y, '#4ade80', 8);
              this.spawnPopup(pk.x, pk.y - 10, '+1 球', '#4ade80');
            }
          }

          // 与砖块碰撞
          for (let j = 0; j < this.bricks.length; j++) {
            const br = this.bricks[j];
            if (br.hp <= 0) continue;
            const cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
            const cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
            const dx = b.x - cx;
            const dy = b.y - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq <= BALL_R * BALL_R) {
              if (distSq < 0.0001) {
                const penLeft = Math.abs(b.x - br.x);
                const penRight = Math.abs((br.x + br.w) - b.x);
                const penTop = Math.abs(b.y - br.y);
                const penBot = Math.abs((br.y + br.h) - b.y);
                const minPen = Math.min(penLeft, penRight, penTop, penBot);
                if (minPen === penLeft) { b.x = br.x - BALL_R - 0.5; b.vx = -Math.abs(b.vx); }
                else if (minPen === penRight) { b.x = br.x + br.w + BALL_R + 0.5; b.vx = Math.abs(b.vx); }
                else if (minPen === penTop) { b.y = br.y - BALL_R - 0.5; b.vy = -Math.abs(b.vy); }
                else { b.y = br.y + br.h + BALL_R + 0.5; b.vy = Math.abs(b.vy); }
              } else if (Math.abs(dx) > Math.abs(dy)) {
                b.x = dx > 0 ? br.x + br.w + BALL_R + 0.5 : br.x - BALL_R - 0.5;
                b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
              } else {
                b.y = dy > 0 ? br.y + br.h + BALL_R + 0.5 : br.y - BALL_R - 0.5;
                b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
              }
              const isCrit = this.perks.crit > 0 && Math.random() < (0.28 + (this.perks.crit - 1) * 0.12);
              const dmg = this.ballDamage * (isCrit ? 2 : 1);
              this.sfx.hit(this.turnCombo);
              this.damageBrick(br, dmg, true);
              break;
            }
          }
        }
      }

      // 清理已碎砖块与已吃道具
      const hadBricks = this.bricks.length > 0;
      this.bricks = this.bricks.filter((br) => br.hp > 0);
      this.pickups = this.pickups.filter((pk) => !pk.taken);
      if (hadBricks && this.bricks.length === 0) {
        this.score += 500;
        this.spawnPopup(ARENA_W * 0.5, ARENA_H * 0.42, '✨ 全清奖励 +500!', '#fde047');
      }

      // 回合结束进入下一波
      if (this.ballsToFire === 0 && this.balls.length === 0) {
        if (this.nextLaunchX !== null) this.launchX = this.nextLaunchX;
        this.wave += 1;
        this.spawnWaveRow(this.wave);
        if (this.state !== 'over') {
          if (this.wave % 3 === 1 && this.wave > 1) {
            this.openPerkModal();
          } else {
            this.state = 'aiming';
          }
        }
      }
      this.updateHud();
    }

    drawNaiwaShooter(ctx) {
      ctx.save();
      ctx.translate(this.launchX, LAUNCH_Y);
      // 发光底盘
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 30, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 经典奶蛙本体
      ctx.fillStyle = '#ffd53d';
      ctx.strokeStyle = '#995b06';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(0, 6, 11, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      [-5.5, 5.5].forEach((ex) => {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ex, -7, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e9d5b';
        ctx.beginPath();
        ctx.arc(ex, -7, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(ex, -7, 1.1, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const sx = this.canvas.width / ARENA_W;
      const sy = this.canvas.height / ARENA_H;
      ctx.save();
      ctx.scale(sx, sy);

      // 深靛蓝网格竞技场背景
      const bg = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      bg.addColorStop(0, '#0e1230');
      bg.addColorStop(1, '#181842');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // 危险警戒线
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(16, DANGER_Y);
      ctx.lineTo(ARENA_W - 16, DANGER_Y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 瞄准激光虚线（带一次撞墙反射预览）
      if (this.state === 'aiming' && this.aiming && this.aimValid) {
        let rx = this.launchX, ry = LAUNCH_Y;
        let dx = Math.cos(this.aimAngle), dy = Math.sin(this.aimAngle);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        let bounces = 0;
        for (let step = 0; step < 36; step++) {
          rx += dx * 16;
          ry += dy * 16;
          if (rx < BALL_R) { rx = BALL_R; dx = -dx; bounces++; }
          else if (rx > ARENA_W - BALL_R) { rx = ARENA_W - BALL_R; dx = -dx; bounces++; }
          if (ry < BALL_R) { ry = BALL_R; dy = -dy; bounces++; }
          ctx.lineTo(rx, ry);
          if (bounces > 1 || ry > LAUNCH_Y) break;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 霓虹数字砖块
      for (let i = 0; i < this.bricks.length; i++) {
        const br = this.bricks[i];
        const pal = br.isBomb
          ? { stroke: '#ff6b2b', fill: 'rgba(239,68,68,0.35)', text: '#fde047' }
          : NEON_COLORS[br.colorIdx];
        ctx.fillStyle = br.hitFlash > 0 ? 'rgba(255,255,255,0.45)' : pal.fill;
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pal.text;
        ctx.font = '900 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(br.isBomb ? ('💣' + br.hp) : String(br.hp), br.x + br.w * 0.5, br.y + br.h * 0.5 + 1);
      }

      // +1 球道具
      const pulse = Math.sin(performance.now() * 0.008) * 2.5;
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, pk.r + pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 连锁闪电
      for (let i = 0; i < this.bolts.length; i++) {
        const bt = this.bolts[i];
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bt.x1, bt.y1);
        ctx.lineTo((bt.x1 + bt.x2) * 0.5 + (Math.random() - 0.5) * 18, (bt.y1 + bt.y2) * 0.5 + (Math.random() - 0.5) * 18);
        ctx.lineTo(bt.x2, bt.y2);
        ctx.stroke();
      }

      // 能量弹球
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
      }

      // 底部奶蛙发射台
      this.drawNaiwaShooter(ctx);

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
        ctx.font = '900 16px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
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

  window.addEventListener('DOMContentLoaded', () => {
    new BrickGame();
  });
})();
