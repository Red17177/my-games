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
  const MAX_PARTICLES = 180;
  const MAX_POPUPS = 32;
  const MAX_BOLTS = 24;
  const MAX_LASERS = 12;
  const MAX_RINGS = 16;

  const NEON_COLORS = [
    { stroke: '#38bdf8', fill: 'rgba(14,165,233,0.24)', text: '#e0f2fe' },
    { stroke: '#f472b6', fill: 'rgba(236,72,153,0.24)', text: '#fce7f3' },
    { stroke: '#facc15', fill: 'rgba(234,179,8,0.24)',  text: '#fef9c3' },
    { stroke: '#c084fc', fill: 'rgba(168,85,247,0.24)', text: '#f3e8ff' },
    { stroke: '#4ade80', fill: 'rgba(34,197,94,0.24)',  text: '#dcfce7' }
  ];

  const SPECIAL_PALETTES = {
    bomb:    { stroke: '#ff6b2b', fill: 'rgba(239,68,68,0.34)',  text: '#fde047', tag: '💣' },
    laser_h: { stroke: '#22d3ee', fill: 'rgba(6,182,212,0.28)',  text: '#cffafe', tag: '↔' },
    laser_v: { stroke: '#22d3ee', fill: 'rgba(6,182,212,0.28)',  text: '#cffafe', tag: '↕' },
    laser_x: { stroke: '#f472b6', fill: 'rgba(236,72,153,0.30)', text: '#fce7f3', tag: '✚' },
    armor:   { stroke: '#cbd5e1', fill: 'rgba(100,116,139,0.36)',text: '#f8fafc', tag: '🛡' },
    prism:   { stroke: '#e879f9', fill: 'rgba(168,85,247,0.30)', text: '#fae8ff', tag: '◆' },
    ice:     { stroke: '#7dd3fc', fill: 'rgba(56,189,248,0.30)', text: '#e0f2fe', tag: '❄' },
    gold:    { stroke: '#facc15', fill: 'rgba(250,204,21,0.34)', text: '#fef08a', tag: '★' }
  };

  const PERK_POOL = [
    { id: 'balls4',    ico: '🟡', name: '弹球 +4',   desc: '立即增加 4 颗常驻奶蛙能量球' },
    { id: 'lightning', ico: '⚡', name: '连锁闪电',  desc: '命中砖块 22% 概率电击相邻 2 块砖' },
    { id: 'fire',      ico: '🔥', name: '烈焰溅射',  desc: '命中砖块 20% 概率触发范围爆炸伤害' },
    { id: 'crit',      ico: '💥', name: '暴击核心',  desc: '弹球有 28% 概率造成双倍暴击伤害' },
    { id: 'damage',    ico: '💎', name: '能量增幅',  desc: '所有弹球基础伤害永久 +1' },
    { id: 'frost',     ico: '❄️', name: '冰霜护盾',  desc: '立即冻结所有砖块本回合不下移且扣 25% 血' }
  ];

  // -------------------- 兼容辅助：圆角矩形路径 --------------------
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // -------------------- 几何辅助：圆与直角三角形碰撞 --------------------
  function getTriangleVerts(br) {
    const x1 = br.x, y1 = br.y, x2 = br.x + br.w, y2 = br.y + br.h;
    if (br.kind === 'tri_bl') return [[x1, y1], [x1, y2], [x2, y2]];
    if (br.kind === 'tri_br') return [[x2, y1], [x1, y2], [x2, y2]];
    if (br.kind === 'tri_tl') return [[x1, y1], [x2, y1], [x1, y2]];
    return [[x1, y1], [x2, y1], [x2, y2]]; // tri_tr
  }

  function closestPointOnSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const lenSq = vx * vx + vy * vy || 1;
    let t = ((px - ax) * vx + (py - ay) * vy) / lenSq;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return [ax + vx * t, ay + vy * t];
  }

  function pointInTriangle(px, py, a, b, c) {
    const d1 = (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (py - b[1]);
    const d2 = (px - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (py - c[1]);
    const d3 = (px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1]);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  }

  function collideCircleTriangle(ball, br, r) {
    const verts = getTriangleVerts(br);
    let bestDistSq = Infinity;
    let bestCx = 0, bestCy = 0;
    for (let i = 0; i < 3; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % 3];
      const cp = closestPointOnSeg(ball.x, ball.y, a[0], a[1], b[0], b[1]);
      const dx = ball.x - cp[0];
      const dy = ball.y - cp[1];
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestCx = cp[0];
        bestCy = cp[1];
      }
    }
    const inside = pointInTriangle(ball.x, ball.y, verts[0], verts[1], verts[2]);
    if (!inside && bestDistSq > r * r) return false;

    const dist = Math.sqrt(bestDistSq) || 0.0001;
    let nx = (ball.x - bestCx) / dist;
    let ny = (ball.y - bestCy) / dist;
    if (inside) { nx = -nx; ny = -ny; }

    ball.x = bestCx + nx * (r + 0.6);
    ball.y = bestCy + ny * (r + 0.6);
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= 2 * vn * nx;
      ball.vy -= 2 * vn * ny;
    }
    return true;
  }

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
    laser() { this.tone(920, 0.16, 'sawtooth', 0.09, 260); }
    prism() { this.tone(740, 0.09, 'sine', 0.08, 1280); }
    ice() { this.tone(1180, 0.18, 'triangle', 0.1, 640); }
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
      this.elapsed = 0;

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
      this.laserBeams = [];
      this.rings = [];
      this.popups = [];

      this.dpr = 1;
      this.paused = false;
      this.rafId = null;

      this.dom = {
        hudWave: document.getElementById('hudWave'),
        hudScore: document.getElementById('hudScore'),
        hudBalls: document.getElementById('hudBalls'),
        btnSpeed: document.getElementById('btnSpeed'),
        btnRecall: document.getElementById('btnRecall'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnPause: document.getElementById('btnPause'),
        btnMute: document.getElementById('btnMute'),
        perkStrip: document.getElementById('perkStrip'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        perkModal: document.getElementById('perkModal'),
        perkTitle: document.getElementById('perkTitle'),
        perkChoices: document.getElementById('perkChoices'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        overModal: document.getElementById('overModal'),
        resScore: document.getElementById('resScore'),
        resWave: document.getElementById('resWave'),
        resBalls: document.getElementById('resBalls'),
        resCombo: document.getElementById('resCombo'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.loop = this.loop.bind(this);
      this.bindUI();
      this.resize();
      this.lastTime = performance.now();
      this.startLoop();
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    startLoop() {
      if (this.rafId !== null || this.paused || document.hidden) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    canPause() {
      return this.state === 'aiming' || this.state === 'firing';
    }

    cancelAim() {
      this.aiming = false;
      this.aimValid = false;
      this.aimPtrId = null;
    }

    updatePauseBtn() {
      if (!this.dom.btnPause) return;
      this.dom.btnPause.textContent = this.paused ? '▶ 继续' : '⏸ 暂停';
      this.dom.btnPause.classList.toggle('active', this.paused);
    }

    pauseGame() {
      this.cancelAim();
      if (!this.canPause() || this.paused) return;
      this.paused = true;
      this.stopLoop();
      this.updatePauseBtn();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
    }

    resumeGame() {
      if (!this.paused) return;
      this.paused = false;
      this.updatePauseBtn();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.startLoop();
    }

    togglePause() {
      if (this.paused) this.resumeGame();
      else if (this.canPause()) this.pauseGame();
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

      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => this.togglePause());
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      }
      if (this.dom.btnPauseRestart) {
        this.dom.btnPauseRestart.addEventListener('click', () => this.startNewRun());
      }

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
        if (this.paused || this.state !== 'firing') return;
        this.ballsToFire = 0;
        for (let i = this.balls.length - 1; i >= 0; i--) {
          if (this.balls[i].isTemp) this.balls.splice(i, 1);
          else this.balls[i].returning = true;
        }
      });

      this.dom.btnStart.addEventListener('click', () => this.startNewRun());
      this.dom.btnAgain.addEventListener('click', () => this.startNewRun());

      const updateAimFromClient = (cx, cy) => {
        const pt = this.clientToArena(cx, cy);
        const dx = pt.x - this.launchX;
        const dy = pt.y - LAUNCH_Y;
        const dist = Math.hypot(dx, dy);
        if (dist < 16 || dy > 16) {
          this.aimValid = false;
          return;
        }
        this.aimValid = true;
        let ang = Math.atan2(dy, dx);
        if (dy > -18) {
          ang = dx >= 0 ? -0.22 : -(Math.PI - 0.22);
        }
        ang = Math.max(-(Math.PI - 0.18), Math.min(-0.18, ang));
        this.aimAngle = ang;
      };
      const cancelAim = () => this.cancelAim();

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.paused || this.state !== 'aiming') return;
        e.preventDefault();
        this.sfx.unlock();
        this.aiming = true;
        this.aimValid = false;
        this.aimPtrId = e.pointerId;
        try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        updateAimFromClient(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (this.paused || !this.aiming || e.pointerId !== this.aimPtrId) return;
        updateAimFromClient(e.clientX, e.clientY);
      });
      const finishAim = (e) => {
        if (!this.aiming || (e && e.pointerId !== this.aimPtrId)) return;
        const canFire = !this.paused && this.aimValid;
        cancelAim();
        if (canFire) this.fireVolley();
      };
      this.canvas.addEventListener('pointerup', finishAim);
      this.canvas.addEventListener('pointercancel', cancelAim);

      const handleBackground = () => {
        cancelAim();
        if (this.canPause()) this.pauseGame();
        else this.stopLoop();
      };
      window.addEventListener('blur', handleBackground);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          handleBackground();
        } else if (!this.paused) {
          this.startLoop();
        }
      });
      window.addEventListener('focus', () => {
        if (!document.hidden && !this.paused) this.startLoop();
      });
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (this.paused || this.canPause()) {
            e.preventDefault();
            this.togglePause();
          }
        }
      });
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
      this.laserBeams = [];
      this.rings = [];
      this.popups = [];

      this.cancelAim();
      this.paused = false;
      this.updatePauseBtn();
      this.spawnWaveRow(1);
      this.state = 'aiming';
      this.dom.startModal.classList.add('hidden');
      this.dom.perkModal.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
      this.updateHud();
      this.startLoop();
    }

    getWaveBaseHp(waveNum) {
      // 平滑可控的血量成长曲线，避免中后期血量爆炸
      return Math.max(2, Math.round(waveNum * (2.0 + Math.min(waveNum, 28) * 0.085)));
    }

    spawnWaveRow(waveNum) {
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
        this.spawnPopup(ARENA_W * 0.5, TOP_Y + 26, '❄ 冰霜冻结：本波未下移！', '#7dd3fc');
      }

      this.pickups = this.pickups.filter((pk) => pk.y < DANGER_Y);

      let maxRow = 0;
      for (let i = 0; i < this.bricks.length; i++) {
        if (this.bricks[i].row > maxRow) maxRow = this.bricks[i].row;
        if (this.bricks[i].y + this.bricks[i].h >= DANGER_Y) {
          this.endRun();
          return;
        }
      }

      const baseHp = this.getWaveBaseHp(waveNum);
      const inDanger = maxRow >= 6;

      // 每波保证 1 格 +1 球道具，以及至少 1 格空位方便反弹借道
      const ballCol = Math.floor(Math.random() * COLS);
      let openCol = Math.floor(Math.random() * COLS);
      if (openCol === ballCol) openCol = (ballCol + 1 + Math.floor(Math.random() * (COLS - 2))) % COLS;

      let armorCount = 0;
      let specialCount = 0;
      const maxSpecials = waveNum <= 2 ? 2 : 3;
      const fillChance = Math.min(0.74, 0.50 + waveNum * 0.012);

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
        if (c === openCol) continue;
        if (Math.random() >= fillChance) continue;

        let kind = 'normal';
        const r = Math.random();

        // 渐进式解锁多样特殊砖块，同时严格限制护甲砖数量以控制难度
        if (specialCount < maxSpecials) {
          if (r < (inDanger ? 0.14 : 0.09)) {
            kind = 'bomb';
            specialCount++;
          } else if (waveNum >= 3 && r < 0.17) {
            kind = waveNum >= 6 && Math.random() < 0.35 ? 'laser_x' : (Math.random() < 0.5 ? 'laser_h' : 'laser_v');
            specialCount++;
          } else if (waveNum >= 4 && r < (inDanger ? 0.27 : 0.22)) {
            kind = 'ice';
            specialCount++;
          } else if (waveNum >= 5 && r < 0.28) {
            kind = 'prism';
            specialCount++;
          } else if (waveNum >= 3 && r < 0.33) {
            kind = 'gold';
            specialCount++;
          } else if (waveNum >= 5 && armorCount < 1 && r < 0.39) {
            kind = 'armor';
            armorCount++;
            specialCount++;
          }
        }

        // 斜角 45° 三角砖（任何波次都可出现，增加弹射策略感）
        if (kind === 'normal' && Math.random() < 0.22) {
          const tris = ['tri_tl', 'tri_tr', 'tri_bl', 'tri_br'];
          kind = tris[Math.floor(Math.random() * tris.length)];
        }

        let hp = baseHp;
        if (kind === 'bomb') hp = Math.max(2, Math.round(baseHp * 0.65));
        else if (kind === 'laser_h' || kind === 'laser_v' || kind === 'laser_x') hp = Math.max(2, Math.round(baseHp * 0.75));
        else if (kind === 'ice') hp = Math.max(2, Math.round(baseHp * 0.72));
        else if (kind === 'prism') hp = Math.max(3, Math.round(baseHp * 0.85));
        else if (kind === 'gold') hp = Math.max(2, Math.round(baseHp * 0.7));
        else if (kind === 'armor') hp = Math.max(4, Math.round(baseHp * 1.45));
        else if (kind.startsWith('tri_')) hp = Math.max(2, Math.round(baseHp * 0.85));
        else if (Math.random() < 0.18) hp = Math.round(baseHp * 1.35);

        const colorIdx = (waveNum + c) % NEON_COLORS.length;
        this.bricks.push({
          row: 0,
          col: c,
          x: cx + 4,
          y: TOP_Y,
          w: CELL_W - 8,
          h: CELL_H - 8,
          hp,
          maxHp: hp,
          kind,
          isBomb: kind === 'bomb',
          colorIdx,
          hitFlash: 0,
          prismCd: 0
        });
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
      this.dom.perkStrip.textContent = tags.length
        ? ('当前构筑：' + tags.join(' · '))
        : '✨ 斜角三角 / 💣爆破 / ↔激光 / ◆棱镜分球 / ❄冰冻缓降 · 每3波强化！';
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= MAX_PARTICLES) {
          this.particles.shift();
        }
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 210;
        this.particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          r: 2 + Math.random() * 3.5, color, life: 0.35 + Math.random() * 0.25, maxLife: 0.6
        });
      }
    }

    spawnRing(x, y, maxR, color) {
      if (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({ x, y, r: 10, maxR, color, life: 0.28, maxLife: 0.28 });
    }

    spawnPopup(x, y, text, color) {
      if (this.popups.length >= MAX_POPUPS) this.popups.shift();
      this.popups.push({ x, y, text, color: color || '#fde047', life: 0.85, maxLife: 0.85 });
    }

    fireLaserClear(brick, dir) {
      this.sfx.laser();
      const bcx = brick.x + brick.w * 0.5;
      const bcy = brick.y + brick.h * 0.5;
      const beamDmg = Math.max(3, Math.ceil(this.getWaveBaseHp(this.wave) * 0.85));

      const fireH = dir === 'h' || dir === 'x';
      const fireV = dir === 'v' || dir === 'x';

      if (fireH) {
        if (this.laserBeams.length >= MAX_LASERS) this.laserBeams.shift();
        this.laserBeams.push({ x1: PAD_X, y1: bcy, x2: ARENA_W - PAD_X, y2: bcy, color: dir === 'x' ? '#f472b6' : '#22d3ee', life: 0.22, maxLife: 0.22 });
      }
      if (fireV) {
        if (this.laserBeams.length >= MAX_LASERS) this.laserBeams.shift();
        this.laserBeams.push({ x1: bcx, y1: TOP_Y, x2: bcx, y2: DANGER_Y, color: dir === 'x' ? '#f472b6' : '#22d3ee', life: 0.22, maxLife: 0.22 });
      }

      for (let i = 0; i < this.bricks.length; i++) {
        const ob = this.bricks[i];
        if (ob === brick || ob.hp <= 0) continue;
        const ox = ob.x + ob.w * 0.5;
        const oy = ob.y + ob.h * 0.5;
        const hitH = fireH && Math.abs(oy - bcy) < CELL_H * 0.45;
        const hitV = fireV && Math.abs(ox - bcx) < CELL_W * 0.45;
        if (hitH || hitV) {
          this.damageBrick(ob, beamDmg, false);
        }
      }
    }

    damageBrick(brick, dmg, allowProcs, hitBall) {
      if (brick.hp <= 0) return;

      // 护甲砖半血前减伤 1 点（最低造成 1 点伤害）
      let finalDmg = dmg;
      if (brick.kind === 'armor' && brick.hp > brick.maxHp * 0.5 && allowProcs) {
        finalDmg = Math.max(1, dmg - 1);
      }

      brick.hp -= finalDmg;
      brick.hitFlash = 1;
      this.score += Math.min(finalDmg, brick.maxHp) * 5;
      this.turnCombo += 1;
      if (this.turnCombo > this.maxCombo) this.maxCombo = this.turnCombo;

      const bcx = brick.x + brick.w * 0.5;
      const bcy = brick.y + brick.h * 0.5;

      // 棱镜分球砖：每次受击（冷却 0.14s）分裂 1 颗青色幻影临时球
      if (brick.kind === 'prism' && allowProcs && brick.prismCd <= 0 && hitBall && !hitBall.isTemp) {
        const tempCount = this.balls.filter((bb) => bb.isTemp).length;
        if (tempCount < 42) {
          brick.prismCd = 0.14;
          const ang = -Math.PI * 0.18 - Math.random() * (Math.PI * 0.64);
          this.balls.push({
            x: bcx,
            y: bcy,
            vx: Math.cos(ang) * BALL_SPEED,
            vy: Math.sin(ang) * BALL_SPEED,
            returning: false,
            isTemp: true
          });
          this.sfx.prism();
          this.spawnBurst(bcx, bcy, '#e879f9', 6);
        }
      }

      if (allowProcs) {
        if (this.perks.lightning > 0 && Math.random() < 0.22) {
          const chainDmg = this.ballDamage + this.perks.lightning;
          let hits = 0;
          for (let i = 0; i < this.bricks.length && hits < 2; i++) {
            const ob = this.bricks[i];
            if (ob === brick || ob.hp <= 0) continue;
            const ox = ob.x + ob.w * 0.5, oy = ob.y + ob.h * 0.5;
            if (Math.hypot(ox - bcx, oy - bcy) < 165) {
              if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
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
        const pal = SPECIAL_PALETTES[brick.kind] || NEON_COLORS[brick.colorIdx];
        this.spawnBurst(bcx, bcy, pal.stroke, 12);
        this.score += brick.kind === 'gold' ? 120 : 35;

        if (brick.kind === 'bomb') {
          this.sfx.boom();
          this.spawnRing(bcx, bcy, 165, '#ff7a2f');
          this.spawnPopup(bcx, bcy, '💥 爆破清场!', '#fde047');
          const blastDmg = Math.max(5, Math.ceil(this.getWaveBaseHp(this.wave) * 1.15));
          for (let i = 0; i < this.bricks.length; i++) {
            const ob = this.bricks[i];
            if (ob === brick || ob.hp <= 0) continue;
            const ox = ob.x + ob.w * 0.5, oy = ob.y + ob.h * 0.5;
            if (Math.hypot(ox - bcx, oy - bcy) < 165) {
              this.damageBrick(ob, blastDmg, false);
            }
          }
        } else if (brick.kind === 'laser_h') {
          this.fireLaserClear(brick, 'h');
          this.spawnPopup(bcx, bcy, '⚡ 横向激光!', '#22d3ee');
        } else if (brick.kind === 'laser_v') {
          this.fireLaserClear(brick, 'v');
          this.spawnPopup(bcx, bcy, '⚡ 纵向激光!', '#22d3ee');
        } else if (brick.kind === 'laser_x') {
          this.fireLaserClear(brick, 'x');
          this.spawnPopup(bcx, bcy, '⚡ 十字清屏!', '#f472b6');
        } else if (brick.kind === 'ice') {
          this.sfx.ice();
          this.skipNextDrop = true;
          this.spawnRing(bcx, bcy, 130, '#7dd3fc');
          this.spawnPopup(bcx, bcy, '❄ 下波冻结!', '#7dd3fc');
        } else if (brick.kind === 'gold') {
          this.sfx.pickup();
          this.pickups.push({ row: brick.row, x: bcx, y: bcy, r: 12, taken: false });
          this.spawnPopup(bcx, bcy, '★ +120 & 掉球!', '#fef08a');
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

      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (submitFn) {
        try {
          const res = submitFn.call(store, GAME_ID, this.score, {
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
      this.elapsed += dt;

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life -= dt;
        if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
      }
      for (let i = this.laserBeams.length - 1; i >= 0; i--) {
        this.laserBeams[i].life -= dt;
        if (this.laserBeams[i].life <= 0) this.laserBeams.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.life -= dt;
        rg.r = rg.maxR * (1 - Math.max(0, rg.life / rg.maxLife));
        if (rg.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].y -= 36 * dt;
        this.popups[i].life -= dt;
        if (this.popups[i].life <= 0) this.popups.splice(i, 1);
      }
      for (let i = 0; i < this.bricks.length; i++) {
        if (this.bricks[i].hitFlash > 0) this.bricks[i].hitFlash = Math.max(0, this.bricks[i].hitFlash - dt * 8);
        if (this.bricks[i].prismCd > 0) this.bricks[i].prismCd = Math.max(0, this.bricks[i].prismCd - dt);
      }

      if (this.state !== 'firing') return;

      const simDt = dt * this.speedMult;

      if (this.ballsToFire > 0) {
        this.fireCooldown -= simDt;
        while (this.fireCooldown <= 0 && this.ballsToFire > 0) {
          this.balls.push({
            x: this.launchX,
            y: LAUNCH_Y,
            vx: Math.cos(this.fireAngle) * BALL_SPEED,
            vy: Math.sin(this.fireAngle) * BALL_SPEED,
            returning: false,
            isTemp: false
          });
          this.ballsToFire -= 1;
          this.fireCooldown += 0.055;
        }
      }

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

          if (b.x - BALL_R < 0) { b.x = BALL_R; b.vx = Math.abs(b.vx); }
          if (b.x + BALL_R > ARENA_W) { b.x = ARENA_W - BALL_R; b.vx = -Math.abs(b.vx); }
          if (b.y - BALL_R < 0) { b.y = BALL_R; b.vy = Math.abs(b.vy); }

          // 归一化速率并防止水平死循环
          const spd = Math.hypot(b.vx, b.vy) || BALL_SPEED;
          if (Math.abs(spd - BALL_SPEED) > 20) {
            b.vx = (b.vx / spd) * BALL_SPEED;
            b.vy = (b.vy / spd) * BALL_SPEED;
          }
          if (Math.abs(b.vy) < 48) {
            b.vy = b.vy >= 0 ? 56 : -56;
          }

          if (b.y + BALL_R >= LAUNCH_Y + 6 && b.vy > 0) {
            if (b.isTemp) {
              this.balls.splice(i, 1);
              continue;
            }
            if (this.nextLaunchX === null) {
              this.nextLaunchX = Math.max(44, Math.min(ARENA_W - 44, b.x));
            }
            b.returning = true;
            continue;
          }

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

          for (let j = 0; j < this.bricks.length; j++) {
            const br = this.bricks[j];
            if (br.hp <= 0) continue;

            let hit = false;
            if (br.kind.startsWith('tri_')) {
              hit = collideCircleTriangle(b, br, BALL_R);
            } else {
              const cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
              const cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
              const dx = b.x - cx;
              const dy = b.y - cy;
              const distSq = dx * dx + dy * dy;
              if (distSq <= BALL_R * BALL_R) {
                hit = true;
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
              }
            }

            if (hit) {
              const isCrit = this.perks.crit > 0 && Math.random() < (0.28 + (this.perks.crit - 1) * 0.12);
              const dmg = this.ballDamage * (isCrit ? 2 : 1);
              this.sfx.hit(this.turnCombo);
              this.damageBrick(br, dmg, true, b);
              break;
            }
          }
        }
      }

      const hadBricks = this.bricks.length > 0;
      this.bricks = this.bricks.filter((br) => br.hp > 0);
      this.pickups = this.pickups.filter((pk) => !pk.taken);
      if (hadBricks && this.bricks.length === 0) {
        this.score += 500;
        this.spawnPopup(ARENA_W * 0.5, ARENA_H * 0.42, '✨ 全清奖励 +500!', '#fde047');
      }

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
      const bob = Math.sin(this.elapsed * 3.4) * 1.4;
      const tilt = (this.state === 'aiming' && this.aiming && this.aimValid)
        ? Math.max(-0.2, Math.min(0.2, (this.aimAngle + Math.PI * 0.5) * 0.22))
        : 0;

      ctx.save();
      ctx.translate(this.launchX, LAUNCH_Y + 4);

      // 能量发射底盘
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 18, 34, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 原版标准梨形奶蛙（按参考三视图：上窄下宽无脖梨形、超大奶白肚皮、宽距绿圈圆眼、下垂深棕小手与扁脚）
      ctx.translate(0, -10 + bob);
      ctx.rotate(tilt);
      ctx.scale(0.68, 0.68);

      const limbGrad = ctx.createLinearGradient(0, -6, 0, 48);
      limbGrad.addColorStop(0, '#F6B926');
      limbGrad.addColorStop(0.65, '#C88218');
      limbGrad.addColorStop(1, '#4A3620');

      // 双腿与深棕扁脚
      ctx.fillStyle = limbGrad;
      ctx.strokeStyle = '#7A490A';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(-15, 26); ctx.lineTo(-19, 43); ctx.lineTo(-28, 45);
      ctx.quadraticCurveTo(-30, 48, -23, 48); ctx.lineTo(-11, 47); ctx.lineTo(-8, 28);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(15, 26); ctx.lineTo(19, 43); ctx.lineTo(28, 45);
      ctx.quadraticCurveTo(30, 48, 23, 48); ctx.lineTo(11, 47); ctx.lineTo(8, 28);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // 两侧下垂手臂与深棕手指尖
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.bezierCurveTo(-31, 2, -33, 18, -28, 27);
      ctx.bezierCurveTo(-26, 31, -22, 30, -21, 26);
      ctx.bezierCurveTo(-20, 19, -19, 10, -17, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(20, -4);
      ctx.bezierCurveTo(31, 2, 33, 18, 28, 27);
      ctx.bezierCurveTo(26, 31, 22, 30, 21, 26);
      ctx.bezierCurveTo(20, 19, 19, 10, 17, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // 梨形无脖暖黄躯干
      const bodyGrad = ctx.createLinearGradient(-16, -38, 18, 36);
      bodyGrad.addColorStop(0, '#FFE666');
      bodyGrad.addColorStop(0.55, '#FFC72C');
      bodyGrad.addColorStop(1, '#E59816');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#8A530B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.bezierCurveTo(11, -38, 14, -26, 17, -15);
      ctx.bezierCurveTo(22, -4, 29, 6, 28, 20);
      ctx.bezierCurveTo(27, 32, 16, 38, 0, 38);
      ctx.bezierCurveTo(-16, 38, -27, 32, -28, 20);
      ctx.bezierCurveTo(-29, 6, -22, -4, -17, -15);
      ctx.bezierCurveTo(-14, -26, -11, -38, 0, -38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 超大奶白色圆润肚皮
      const bellyGrad = ctx.createLinearGradient(0, -6, 0, 29);
      bellyGrad.addColorStop(0, '#FFFDF2');
      bellyGrad.addColorStop(1, '#F2DFBA');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 11, 20.5, 17.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 宽距绿圈圆眼 + 黑瞳 + 白色高光
      [-8.5, 8.5].forEach((ex) => {
        ctx.fillStyle = '#5CB85C';
        ctx.strokeStyle = '#2E6F2E';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(ex, -26, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#141814';
        ctx.beginPath();
        ctx.arc(ex, -26, 2.7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.2, -27.2, 1.1, 0, Math.PI * 2);
        ctx.fill();
      });

      // 淡定微弧笑嘴
      ctx.strokeStyle = '#7A4A10';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5.5, -19.5);
      ctx.quadraticCurveTo(0, -17, 5.5, -19.5);
      ctx.stroke();

      ctx.restore();
    }

    drawBrick(ctx, br) {
      const isTri = br.kind.startsWith('tri_');
      const pal = SPECIAL_PALETTES[br.kind] || NEON_COLORS[br.colorIdx];
      const fillCol = br.hitFlash > 0 ? 'rgba(255,255,255,0.48)' : pal.fill;

      ctx.save();
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = br.kind === 'armor' ? 3.2 : 2.5;

      if (isTri) {
        const verts = getTriangleVerts(br);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(verts[0][0], verts[0][1]);
        ctx.lineTo(verts[1][0], verts[1][1]);
        ctx.lineTo(verts[2][0], verts[2][1]);
        ctx.closePath();
        const tGrad = ctx.createLinearGradient(br.x, br.y, br.x + br.w, br.y + br.h);
        tGrad.addColorStop(0, br.hitFlash > 0 ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.16)');
        tGrad.addColorStop(0.45, fillCol);
        tGrad.addColorStop(1, 'rgba(15,23,42,0.28)');
        ctx.fill();
        ctx.fillStyle = tGrad;
        ctx.fill();
        ctx.stroke();

        // 三角形内描边高光
        const cxT = (verts[0][0] + verts[1][0] + verts[2][0]) / 3;
        const cyT = (verts[0][1] + verts[1][1] + verts[2][1]) / 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cxT + (verts[0][0] - cxT) * 0.8, cyT + (verts[0][1] - cyT) * 0.8);
        ctx.lineTo(cxT + (verts[1][0] - cxT) * 0.8, cyT + (verts[1][1] - cyT) * 0.8);
        ctx.lineTo(cxT + (verts[2][0] - cxT) * 0.8, cyT + (verts[2][1] - cyT) * 0.8);
        ctx.closePath();
        ctx.stroke();

        // 文字放在三角形重心偏直角处
        ctx.fillStyle = pal.text;
        ctx.font = '900 13px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(br.hp), cxT, cyT + 1);
      } else {
        // 底部柔和投影层（增强立体悬浮感）
        ctx.fillStyle = 'rgba(5, 8, 22, 0.42)';
        roundRectPath(ctx, br.x + 1, br.y + 3, br.w, br.h, 8);
        ctx.fill();

        // 主体底色 + 霓虹渐变光泽
        ctx.fillStyle = fillCol;
        roundRectPath(ctx, br.x, br.y, br.w, br.h, 8);
        ctx.fill();
        const bGrad = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
        bGrad.addColorStop(0, br.hitFlash > 0 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.22)');
        bGrad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
        bGrad.addColorStop(1, 'rgba(10,14,32,0.34)');
        ctx.fillStyle = bGrad;
        ctx.fill();
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = br.kind === 'armor' ? 3.2 : 2.3;
        ctx.stroke();

        // 顶部细高光条
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        roundRectPath(ctx, br.x + 5, br.y + 3, br.w - 10, 4, 2);
        ctx.fill();

        // 护甲砖未破盾时绘制内层铆钉虚线框
        if (br.kind === 'armor' && br.hp > br.maxHp * 0.5) {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 3]);
          roundRectPath(ctx, br.x + 4, br.y + 4, br.w - 8, br.h - 8, 5);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 激光砖内部微光指示线
        if (br.kind === 'laser_h' || br.kind === 'laser_x') {
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(br.x + 5, br.y + br.h * 0.5);
          ctx.lineTo(br.x + br.w - 5, br.y + br.h * 0.5);
          ctx.stroke();
        }
        if (br.kind === 'laser_v' || br.kind === 'laser_x') {
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(br.x + br.w * 0.5, br.y + 4);
          ctx.lineTo(br.x + br.w * 0.5, br.y + br.h - 4);
          ctx.stroke();
        }

        const label = pal.tag ? (pal.tag + ' ' + br.hp) : String(br.hp);
        ctx.fillStyle = pal.text;
        ctx.font = '900 14px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, br.x + br.w * 0.5, br.y + br.h * 0.5 + 1);
      }
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const sx = this.canvas.width / ARENA_W;
      const sy = this.canvas.height / ARENA_H;
      ctx.save();
      ctx.scale(sx, sy);

      const bg = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      bg.addColorStop(0, '#0a0f29');
      bg.addColorStop(0.55, '#13163b');
      bg.addColorStop(1, '#1b1644');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // 柔和霓虹星云光晕
      const neb1 = ctx.createRadialGradient(ARENA_W * 0.22, ARENA_H * 0.24, 10, ARENA_W * 0.22, ARENA_H * 0.24, 220);
      neb1.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
      neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      const neb2 = ctx.createRadialGradient(ARENA_W * 0.8, ARENA_H * 0.56, 10, ARENA_W * 0.8, ARENA_H * 0.56, 210);
      neb2.addColorStop(0, 'rgba(192, 132, 252, 0.14)');
      neb2.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // 轻微棋盘网格底纹
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= COLS; c++) {
        const gx = PAD_X + c * CELL_W;
        ctx.moveTo(gx, TOP_Y); ctx.lineTo(gx, DANGER_Y);
      }
      for (let ry = TOP_Y; ry <= DANGER_Y; ry += 54) {
        ctx.moveTo(PAD_X, ry); ctx.lineTo(ARENA_W - PAD_X, ry);
      }
      ctx.stroke();

      // 底部发射台光带
      const floorGrad = ctx.createLinearGradient(0, DANGER_Y, 0, ARENA_H);
      floorGrad.addColorStop(0, 'rgba(30, 41, 82, 0.28)');
      floorGrad.addColorStop(1, 'rgba(15, 23, 52, 0.72)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, DANGER_Y, ARENA_W, ARENA_H - DANGER_Y);

      // 危险警戒线（若冻结生效则变冰蓝）
      ctx.strokeStyle = this.skipNextDrop ? 'rgba(125, 211, 252, 0.7)' : 'rgba(239, 68, 68, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(16, DANGER_Y);
      ctx.lineTo(ARENA_W - 16, DANGER_Y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 瞄准激光虚线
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

      // 多样化霓虹砖块
      for (let i = 0; i < this.bricks.length; i++) {
        this.drawBrick(ctx, this.bricks[i]);
      }

      // +1 球道具（双重呼吸光环 + 立体高光球）
      const pulse = Math.sin(this.elapsed * 8) * 2.5;
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, pk.r + pulse + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, pk.r + pulse * 0.65, 0, Math.PI * 2);
        ctx.stroke();
        const pg = ctx.createRadialGradient(pk.x - 3, pk.y - 3, 1, pk.x, pk.y, 10);
        pg.addColorStop(0, '#dcfce7');
        pg.addColorStop(0.55, '#4ade80');
        pg.addColorStop(1, '#15803d');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = '900 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+1', pk.x, pk.y + 0.5);
      }

      // 激光清屏光束
      for (let i = 0; i < this.laserBeams.length; i++) {
        const lb = this.laserBeams[i];
        const a = Math.max(0, lb.life / lb.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = lb.color;
        ctx.lineWidth = 14 * a;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lb.x1, lb.y1);
        ctx.lineTo(lb.x2, lb.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 * a;
        ctx.stroke();
        ctx.restore();
      }

      // 冲击波光环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife) * 0.8;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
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

      // 能量弹球（主球金黄，棱镜分裂临时球霓虹青）
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        ctx.fillStyle = b.isTemp ? '#67e8f9' : '#fde047';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.isTemp ? BALL_R * 0.86 : BALL_R, 0, Math.PI * 2);
        ctx.fill();
      }

      // 底部原版奶蛙发射台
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
      if (this.paused || document.hidden) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new BrickGame();
  });
})();
