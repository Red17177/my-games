(function () {
  'use strict';

  const GAME_ID = 'slingshot-naiwa';
  const WORLD_W = 1280;
  const WORLD_H = 680;
  const GROUND_Y = 580;
  const SLING_X = 225;
  const SLING_Y = 448;
  const MAX_PULL = 118;
  const LAUNCH_MULT = 9.4;
  const GRAVITY = 960;

  // 4 种呆萌有生命的小怪弹药
  const AMMO_TYPES = {
    mochi: { name: '团子怪', color: '#fb923c', stroke: '#9a3412', r: 22, mass: 1.35, skill: '重击稳撞' },
    ice:   { name: '冰蓝三胞胎', color: '#38bdf8', stroke: '#0369a1', r: 17, mass: 0.9, skill: '空中点击一分三' },
    bomb:  { name: '爆脾气圆怪', color: '#ef4444', stroke: '#7f1d1d', r: 24, mass: 1.5, skill: '空中/撞击大爆破' },
    dash:  { name: '疾风小翼怪', color: '#22c55e', stroke: '#14532d', r: 19, mass: 1.1, skill: '空中点击高速冲刺' }
  };

  // 方块材质参数
  const MATS = {
    wood:  { hp: 62,  fill: '#d49b6a', stroke: '#784421', score: 120, colorDebris: '#c68b59' },
    ice:   { hp: 36,  fill: '#a5f3fc', stroke: '#0284c7', score: 100, colorDebris: '#67e8f9' },
    stone: { hp: 115, fill: '#94a3b8', stroke: '#334155', score: 180, colorDebris: '#64748b' },
    tnt:   { hp: 22,  fill: '#ef4444', stroke: '#7f1d1d', score: 250, colorDebris: '#fde047' }
  };

  // 8 个精选循序渐进关卡
  const LEVELS = [
    {
      name: '阳光木屋',
      ammo: ['mochi', 'mochi', 'dash', 'bomb'],
      blocks: [
        { x: 820, y: 520, w: 22, h: 120, mat: 'wood' },
        { x: 960, y: 520, w: 22, h: 120, mat: 'wood' },
        { x: 890, y: 449, w: 174, h: 22, mat: 'wood' },
        { x: 840, y: 400, w: 20, h: 76, mat: 'ice' },
        { x: 940, y: 400, w: 20, h: 76, mat: 'ice' },
        { x: 890, y: 352, w: 132, h: 20, mat: 'wood' }
      ],
      targets: [
        { x: 890, y: 548, r: 28, hp: 36, hat: 'pot' },
        { x: 890, y: 414, r: 25, hp: 32, hat: 'acorn' }
      ]
    },
    {
      name: '冰晶双塔',
      ammo: ['ice', 'dash', 'mochi', 'bomb'],
      blocks: [
        { x: 740, y: 520, w: 20, h: 120, mat: 'ice' },
        { x: 840, y: 520, w: 20, h: 120, mat: 'ice' },
        { x: 790, y: 449, w: 130, h: 20, mat: 'ice' },
        { x: 940, y: 520, w: 22, h: 120, mat: 'wood' },
        { x: 1050, y: 520, w: 22, h: 120, mat: 'wood' },
        { x: 995, y: 449, w: 140, h: 20, mat: 'wood' },
        { x: 892, y: 556, w: 46, h: 46, mat: 'tnt' }
      ],
      targets: [
        { x: 790, y: 548, r: 26, hp: 34, hat: 'helmet' },
        { x: 995, y: 548, r: 28, hp: 38, hat: 'pot' },
        { x: 995, y: 414, r: 24, hp: 30, hat: 'none' }
      ]
    },
    {
      name: '石柱地堡',
      ammo: ['bomb', 'dash', 'mochi', 'ice'],
      blocks: [
        { x: 780, y: 515, w: 26, h: 130, mat: 'stone' },
        { x: 980, y: 515, w: 26, h: 130, mat: 'stone' },
        { x: 880, y: 438, w: 238, h: 24, mat: 'stone' },
        { x: 815, y: 382, w: 22, h: 88, mat: 'wood' },
        { x: 945, y: 382, w: 22, h: 88, mat: 'wood' },
        { x: 880, y: 328, w: 164, h: 20, mat: 'wood' },
        { x: 880, y: 556, w: 46, h: 46, mat: 'tnt' }
      ],
      targets: [
        { x: 830, y: 552, r: 25, hp: 36, hat: 'helmet' },
        { x: 930, y: 552, r: 25, hp: 36, hat: 'helmet' },
        { x: 880, y: 398, r: 29, hp: 44, hat: 'crown' }
      ]
    },
    {
      name: '炸药连环阵',
      ammo: ['ice', 'dash', 'bomb', 'mochi'],
      blocks: [
        { x: 720, y: 525, w: 20, h: 110, mat: 'wood' },
        { x: 820, y: 525, w: 20, h: 110, mat: 'wood' },
        { x: 770, y: 460, w: 130, h: 20, mat: 'wood' },
        { x: 770, y: 556, w: 44, h: 44, mat: 'tnt' },
        { x: 890, y: 525, w: 20, h: 110, mat: 'ice' },
        { x: 990, y: 525, w: 20, h: 110, mat: 'ice' },
        { x: 940, y: 460, w: 130, h: 20, mat: 'ice' },
        { x: 940, y: 556, w: 44, h: 44, mat: 'tnt' },
        { x: 1055, y: 525, w: 24, h: 110, mat: 'stone' },
        { x: 1150, y: 525, w: 24, h: 110, mat: 'stone' },
        { x: 1102, y: 460, w: 130, h: 22, mat: 'stone' }
      ],
      targets: [
        { x: 770, y: 425, r: 24, hp: 32, hat: 'acorn' },
        { x: 940, y: 425, r: 25, hp: 32, hat: 'pot' },
        { x: 1102, y: 548, r: 28, hp: 44, hat: 'crown' }
      ]
    },
    {
      name: '三层奶蛙高塔',
      ammo: ['dash', 'ice', 'bomb', 'mochi', 'bomb'],
      blocks: [
        { x: 830, y: 520, w: 24, h: 120, mat: 'stone' },
        { x: 990, y: 520, w: 24, h: 120, mat: 'stone' },
        { x: 910, y: 449, w: 196, h: 22, mat: 'wood' },
        { x: 848, y: 392, w: 20, h: 92, mat: 'wood' },
        { x: 972, y: 392, w: 20, h: 92, mat: 'wood' },
        { x: 910, y: 336, w: 158, h: 20, mat: 'ice' },
        { x: 866, y: 286, w: 18, h: 80, mat: 'ice' },
        { x: 954, y: 286, w: 18, h: 80, mat: 'ice' },
        { x: 910, y: 236, w: 120, h: 20, mat: 'wood' },
        { x: 910, y: 556, w: 46, h: 46, mat: 'tnt' }
      ],
      targets: [
        { x: 874, y: 550, r: 24, hp: 36, hat: 'helmet' },
        { x: 910, y: 412, r: 26, hp: 38, hat: 'pot' },
        { x: 910, y: 300, r: 25, hp: 34, hat: 'acorn' },
        { x: 910, y: 200, r: 28, hp: 42, hat: 'crown' }
      ]
    },
    {
      name: '玻璃温室迷阵',
      ammo: ['ice', 'ice', 'dash', 'bomb', 'mochi'],
      blocks: [
        { x: 740, y: 515, w: 20, h: 130, mat: 'ice' },
        { x: 850, y: 515, w: 20, h: 130, mat: 'ice' },
        { x: 960, y: 515, w: 20, h: 130, mat: 'ice' },
        { x: 1070, y: 515, w: 20, h: 130, mat: 'ice' },
        { x: 795, y: 440, w: 135, h: 20, mat: 'ice' },
        { x: 905, y: 440, w: 135, h: 20, mat: 'ice' },
        { x: 1015, y: 440, w: 135, h: 20, mat: 'ice' },
        { x: 850, y: 380, w: 20, h: 100, mat: 'wood' },
        { x: 960, y: 380, w: 20, h: 100, mat: 'wood' },
        { x: 905, y: 320, w: 145, h: 20, mat: 'wood' },
        { x: 905, y: 556, w: 44, h: 44, mat: 'tnt' }
      ],
      targets: [
        { x: 795, y: 548, r: 25, hp: 34, hat: 'none' },
        { x: 1015, y: 548, r: 25, hp: 34, hat: 'pot' },
        { x: 905, y: 405, r: 27, hp: 40, hat: 'helmet' },
        { x: 905, y: 284, r: 28, hp: 42, hat: 'crown' }
      ]
    },
    {
      name: '重装要塞',
      ammo: ['bomb', 'dash', 'bomb', 'ice', 'mochi'],
      blocks: [
        { x: 740, y: 510, w: 28, h: 140, mat: 'stone' },
        { x: 860, y: 510, w: 24, h: 140, mat: 'stone' },
        { x: 980, y: 510, w: 24, h: 140, mat: 'stone' },
        { x: 1100, y: 510, w: 28, h: 140, mat: 'stone' },
        { x: 800, y: 428, w: 152, h: 24, mat: 'stone' },
        { x: 920, y: 428, w: 148, h: 24, mat: 'wood' },
        { x: 1040, y: 428, w: 152, h: 24, mat: 'stone' },
        { x: 860, y: 364, w: 22, h: 104, mat: 'wood' },
        { x: 980, y: 364, w: 22, h: 104, mat: 'wood' },
        { x: 920, y: 302, w: 156, h: 22, mat: 'stone' },
        { x: 800, y: 556, w: 46, h: 46, mat: 'tnt' },
        { x: 1040, y: 556, w: 46, h: 46, mat: 'tnt' }
      ],
      targets: [
        { x: 920, y: 548, r: 28, hp: 46, hat: 'helmet' },
        { x: 800, y: 392, r: 24, hp: 36, hat: 'pot' },
        { x: 1040, y: 392, r: 24, hp: 36, hat: 'acorn' },
        { x: 920, y: 264, r: 30, hp: 50, hat: 'crown' }
      ]
    },
    {
      name: '终极奶蛙皇城',
      ammo: ['bomb', 'ice', 'dash', 'bomb', 'mochi', 'bomb'],
      blocks: [
        { x: 720, y: 515, w: 26, h: 130, mat: 'stone' },
        { x: 830, y: 515, w: 24, h: 130, mat: 'wood' },
        { x: 950, y: 515, w: 24, h: 130, mat: 'wood' },
        { x: 1070, y: 515, w: 24, h: 130, mat: 'wood' },
        { x: 1170, y: 515, w: 26, h: 130, mat: 'stone' },
        { x: 775, y: 438, w: 140, h: 22, mat: 'stone' },
        { x: 890, y: 438, w: 148, h: 22, mat: 'wood' },
        { x: 1010, y: 438, w: 148, h: 22, mat: 'wood' },
        { x: 1120, y: 438, w: 132, h: 22, mat: 'stone' },
        { x: 855, y: 376, w: 22, h: 100, mat: 'ice' },
        { x: 1035, y: 376, w: 22, h: 100, mat: 'ice' },
        { x: 945, y: 316, w: 214, h: 22, mat: 'wood' },
        { x: 895, y: 260, w: 20, h: 88, mat: 'stone' },
        { x: 995, y: 260, w: 20, h: 88, mat: 'stone' },
        { x: 945, y: 206, w: 134, h: 20, mat: 'stone' },
        { x: 890, y: 556, w: 46, h: 46, mat: 'tnt' },
        { x: 1010, y: 556, w: 46, h: 46, mat: 'tnt' },
        { x: 945, y: 404, w: 44, h: 44, mat: 'tnt' }
      ],
      targets: [
        { x: 775, y: 548, r: 25, hp: 40, hat: 'helmet' },
        { x: 1120, y: 548, r: 25, hp: 40, hat: 'helmet' },
        { x: 775, y: 402, r: 24, hp: 36, hat: 'pot' },
        { x: 1120, y: 402, r: 24, hp: 36, hat: 'acorn' },
        { x: 945, y: 280, r: 32, hp: 56, hat: 'crown' }
      ]
    }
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
        g.gain.setValueAtTime(vol || 0.14, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    stretch() { this.tone(240, 0.07, 'triangle', 0.07, 320); }
    launch() { this.tone(260, 0.2, 'triangle', 0.16, 620); }
    hitWood() { this.tone(180, 0.08, 'square', 0.09, 95); }
    hitIce() { this.tone(1100, 0.1, 'sine', 0.1, 1700); }
    boom() { this.tone(130, 0.34, 'sawtooth', 0.22, 34); }
    frogPop() { this.tone(440, 0.12, 'triangle', 0.16, 880); setTimeout(() => this.tone(720, 0.12, 'sine', 0.12, 1180), 65); }
    skill() { this.tone(520, 0.15, 'triangle', 0.15, 1080); }
    win() { this.tone(523, 0.15, 'triangle', 0.15); setTimeout(() => this.tone(659, 0.15, 'triangle', 0.15), 110); setTimeout(() => this.tone(784, 0.25, 'triangle', 0.16), 220); }
  }

  class SlingshotGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.state = 'menu'; // menu | playing | levelEnd
      this.levelIdx = 0;
      this.clearedLevels = 0;
      this.totalScore = 0;
      this.levelScore = 0;
      this.totalStars = 0;
      this.levelStartScore = 0;
      this.levelStartStars = 0;
      this.lastLevelWon = false;
      this.spawnGraceTimer = 0;

      this.queue = [];
      this.activeProj = [];
      this.blocks = [];
      this.targets = [];
      this.particles = [];
      this.popups = [];
      this.trailDots = [];

      this.dragging = false;
      this.dragPtrId = null;
      this.pullX = SLING_X;
      this.pullY = SLING_Y;
      this.settleTimer = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.animTime = 0;

      this.viewScale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = 1;

      this.dom = {
        hudLevel: document.getElementById('hudLevel'),
        hudScore: document.getElementById('hudScore'),
        hudTargets: document.getElementById('hudTargets'),
        tipBar: document.getElementById('tipBar'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRetryLv: document.getElementById('btnRetryLv'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        resultModal: document.getElementById('resultModal'),
        resBadge: document.getElementById('resBadge'),
        resTitle: document.getElementById('resTitle'),
        resStars: document.getElementById('resStars'),
        resScore: document.getElementById('resScore'),
        resCleared: document.getElementById('resCleared'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnNext: document.getElementById('btnNext'),
        btnReplayAll: document.getElementById('btnReplayAll'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.bindUI();
      this.resize();
      this.loadLevel(0, false);

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    clientToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (clientX - rect.left - this.offsetX) / this.viewScale;
      const y = (clientY - rect.top - this.offsetY) / this.viewScale;
      return { x, y };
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

    loadLevel(idx, keepStatePlaying) {
      this.levelIdx = idx;
      const lv = LEVELS[idx];
      this.levelScore = 0;
      this.levelStartScore = this.totalScore;
      this.levelStartStars = this.totalStars;
      this.spawnGraceTimer = 0.45;
      this.queue = lv.ammo.slice();
      this.activeProj = [];
      this.particles = [];
      this.popups = [];
      this.trailDots = [];
      this.dragging = false;
      this.pullX = SLING_X;
      this.pullY = SLING_Y;
      this.settleTimer = 0;

      this.blocks = lv.blocks.map((b) => ({
        x: b.x, y: b.y, w: b.w, h: b.h,
        vx: 0, vy: 0, angle: 0, angVel: 0,
        mat: b.mat, hp: MATS[b.mat].hp, maxHp: MATS[b.mat].hp,
        dead: false
      }));

      this.targets = lv.targets.map((t, i) => ({
        x: t.x, y: t.y, r: t.r,
        vx: 0, vy: 0, angle: 0,
        hp: t.hp, maxHp: t.hp,
        hat: t.hat || 'none',
        phase: i * 1.3,
        scared: 0,
        dead: false
      }));

      if (keepStatePlaying) this.state = 'playing';
      this.updateHud();
    }

    updateHud() {
      this.dom.hudLevel.textContent = (this.levelIdx + 1) + ' / ' + LEVELS.length;
      this.dom.hudScore.textContent = String(this.totalScore + this.levelScore);
      const alive = this.targets.filter((t) => !t.dead).length;
      this.dom.hudTargets.textContent = String(alive);
      const curType = this.queue[0];
      if (curType && AMMO_TYPES[curType]) {
        const info = AMMO_TYPES[curType];
        this.dom.tipBar.textContent = '当前上膛：' + info.name + '（' + info.skill + '） · 拖拽弹弓松手发射，飞行中点击触发技能';
      } else {
        this.dom.tipBar.textContent = '🎯 等待建筑倒塌结算中…';
      }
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
      this.dom.btnRetryLv.addEventListener('click', () => {
        if (this.state === 'menu') return;
        this.dom.resultModal.classList.add('hidden');
        this.totalScore = this.levelStartScore;
        this.totalStars = this.levelStartStars;
        this.loadLevel(this.levelIdx, true);
      });
      this.dom.btnStart.addEventListener('click', () => {
        this.sfx.unlock();
        this.totalScore = 0;
        this.clearedLevels = 0;
        this.totalStars = 0;
        this.dom.startModal.classList.add('hidden');
        this.loadLevel(0, true);
      });
      this.dom.btnNext.addEventListener('click', () => {
        this.sfx.unlock();
        this.dom.resultModal.classList.add('hidden');
        if (!this.lastLevelWon) {
          this.totalScore = this.levelStartScore;
          this.totalStars = this.levelStartStars;
          this.loadLevel(this.levelIdx, true);
        } else if (this.levelIdx + 1 < LEVELS.length) {
          this.loadLevel(this.levelIdx + 1, true);
        } else {
          this.totalScore = 0;
          this.clearedLevels = 0;
          this.totalStars = 0;
          this.loadLevel(0, true);
        }
      });
      this.dom.btnReplayAll.addEventListener('click', () => {
        this.sfx.unlock();
        this.dom.resultModal.classList.add('hidden');
        this.totalScore = 0;
        this.clearedLevels = 0;
        this.totalStars = 0;
        this.loadLevel(0, true);
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        this.sfx.unlock();
        const pt = this.clientToWorld(e.clientX, e.clientY);

        // 若已有小怪在飞行中，点击屏幕触发其专属技能！
        const flying = this.activeProj.find((p) => !p.dead && !p.skillUsed && p.age > 0.08 && !p.landed);
        if (flying) {
          this.triggerMonsterSkill(flying);
          return;
        }

        // 检查是否拉弹弓
        if (this.queue.length > 0 && this.activeProj.length === 0) {
          const dist = Math.hypot(pt.x - SLING_X, pt.y - SLING_Y);
          if (dist < 135) {
            this.dragging = true;
            this.dragPtrId = e.pointerId;
            try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
            this.updatePull(pt.x, pt.y);
            this.sfx.stretch();
          }
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.dragging || e.pointerId !== this.dragPtrId) return;
        const pt = this.clientToWorld(e.clientX, e.clientY);
        this.updatePull(pt.x, pt.y);
      });

      const releasePull = (e) => {
        if (!this.dragging || (e && e.pointerId !== this.dragPtrId)) return;
        this.dragging = false;
        this.dragPtrId = null;
        const dx = SLING_X - this.pullX;
        const dy = SLING_Y - this.pullY;
        const dist = Math.hypot(dx, dy);
        if (dist > 22 && this.queue.length > 0) {
          const type = this.queue.shift();
          const spec = AMMO_TYPES[type];
          this.activeProj.push({
            type,
            x: this.pullX,
            y: this.pullY,
            vx: dx * LAUNCH_MULT,
            vy: dy * LAUNCH_MULT,
            r: spec.r,
            mass: spec.mass,
            angle: 0,
            age: 0,
            landed: false,
            skillUsed: false,
            dead: false
          });
          this.trailDots = [];
          this.settleTimer = 0;
          this.sfx.launch();
          this.updateHud();
        }
        this.pullX = SLING_X;
        this.pullY = SLING_Y;
      };
      window.addEventListener('pointerup', releasePull);
      window.addEventListener('pointercancel', () => {
        this.dragging = false;
        this.dragPtrId = null;
        this.pullX = SLING_X;
        this.pullY = SLING_Y;
      });
      window.addEventListener('resize', () => this.resize());
    }

    updatePull(wx, wy) {
      let dx = wx - SLING_X;
      let dy = wy - SLING_Y;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_PULL) {
        dx = (dx / dist) * MAX_PULL;
        dy = (dy / dist) * MAX_PULL;
      }
      this.pullX = SLING_X + dx;
      this.pullY = Math.min(GROUND_Y - 26, SLING_Y + dy);
    }

    triggerMonsterSkill(p) {
      p.skillUsed = true;
      if (p.type === 'ice') {
        this.sfx.skill();
        this.spawnPopup(p.x, p.y - 24, '❄️ 三胞胎分裂！', '#38bdf8');
        [-0.22, 0.22].forEach((angOffset) => {
          const spd = Math.hypot(p.vx, p.vy) * 1.05;
          const baseAng = Math.atan2(p.vy, p.vx) + angOffset;
          this.activeProj.push({
            type: 'ice',
            x: p.x, y: p.y,
            vx: Math.cos(baseAng) * spd,
            vy: Math.sin(baseAng) * spd,
            r: 15, mass: 0.85, angle: 0, age: 0.2, landed: false, skillUsed: true, dead: false
          });
        });
      } else if (p.type === 'dash') {
        this.sfx.skill();
        p.vx *= 1.85;
        p.vy *= 0.45;
        p.mass = 2.0;
        this.spawnPopup(p.x, p.y - 24, '⚡ 疾风冲刺！', '#4ade80');
        this.spawnBurst(p.x, p.y, '#4ade80', 14);
      } else if (p.type === 'bomb') {
        this.explodeAt(p.x, p.y, 175, 125);
        p.dead = true;
      }
    }

    explodeAt(cx, cy, radius, power) {
      this.sfx.boom();
      this.shakeTime = 0.34;
      this.shakeMag = 12;
      this.spawnBurst(cx, cy, '#ff7a2f', 26);
      this.spawnBurst(cx, cy, '#fde047', 16);
      this.spawnPopup(cx, cy - 30, '💥 BOOM!', '#fde047');

      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < radius) {
          const ratio = 1 - d / radius;
          const nx = d > 1 ? dx / d : 0;
          const ny = d > 1 ? dy / d : -1;
          b.vx += nx * 520 * ratio;
          b.vy += (ny * 480 - 160) * ratio;
          b.angVel += (Math.random() - 0.5) * 8 * ratio;
          this.damageBlock(b, power * (0.45 + 0.85 * ratio));
        }
      }
      for (let i = 0; i < this.targets.length; i++) {
        const t = this.targets[i];
        if (t.dead) continue;
        const dx = t.x - cx;
        const dy = t.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < radius + t.r) {
          const ratio = 1 - Math.min(1, d / (radius + t.r));
          t.vx += (dx / Math.max(1, d)) * 460 * ratio;
          t.vy -= 260 * ratio;
          this.damageTarget(t, power * (0.5 + 0.9 * ratio));
        }
      }
    }

    damageBlock(b, dmg) {
      if (b.dead || dmg < 6) return;
      b.hp -= dmg;
      if (b.hp <= 0) {
        b.dead = true;
        const m = MATS[b.mat];
        this.levelScore += m.score;
        this.spawnBurst(b.x, b.y, m.colorDebris, 12);
        if (b.mat === 'tnt') {
          this.explodeAt(b.x, b.y, 185, 130);
        } else if (b.mat === 'ice') {
          this.sfx.hitIce();
        } else {
          this.sfx.hitWood();
        }
      }
    }

    damageTarget(t, dmg) {
      if (t.dead || dmg < 5) return;
      t.hp -= dmg;
      t.scared = 1.2;
      if (t.hp <= 0) {
        t.dead = true;
        this.levelScore += 600;
        this.sfx.frogPop();
        this.spawnBurst(t.x, t.y, '#ffd43b', 18);
        this.spawnPopup(t.x, t.y - 24, '🐸 奶蛙击飞 +600', '#ffd43b');
        this.updateHud();
      }
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 280;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 60,
          r: 3 + Math.random() * 5,
          color,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fff', life: 1.0, maxLife: 1.0 });
    }

    finishLevel(won) {
      if (this.state !== 'playing') return;
      this.state = 'levelEnd';
      this.lastLevelWon = won;

      if (won) {
        const spareBonus = this.queue.length * 800;
        this.levelScore += spareBonus;
        this.totalScore += this.levelScore;
        this.clearedLevels = Math.max(this.clearedLevels, this.levelIdx + 1);
        const stars = this.queue.length >= 2 ? 3 : (this.queue.length >= 1 ? 2 : 1);
        this.totalStars += stars;
        this.sfx.win();

        this.dom.resBadge.textContent = this.levelIdx + 1 >= LEVELS.length ? '🏆 全部 8 关通关！' : '关卡通过！';
        this.dom.resTitle.textContent = '第 ' + (this.levelIdx + 1) + ' 关 · ' + LEVELS[this.levelIdx].name;
        this.dom.resStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
        this.dom.btnNext.textContent = this.levelIdx + 1 >= LEVELS.length ? '↻ 再刷一轮' : '▶ 下一关';
        this.dom.btnNext.style.display = '';
      } else {
        this.dom.resBadge.textContent = '差一点点！';
        this.dom.resTitle.textContent = '小怪用完啦，还有奶蛙在偷笑';
        this.dom.resStars.textContent = '☆☆☆';
        this.dom.btnNext.textContent = '↻ 重试本关';
        this.dom.btnNext.style.display = '';
      }

      const submitScore = this.totalScore + (won ? 0 : this.levelScore);
      this.dom.resScore.textContent = submitScore.toLocaleString();
      this.dom.resCleared.textContent = this.clearedLevels + ' / ' + LEVELS.length;
      this.dom.naigaiBanner.classList.add('hidden');

      // 每次通关或失败且有得分时上报成绩并结算奶盖币（仅在终局或通关全部/失败时结算，避免每关重复弹窗刷屏，或每关累计上报）
      if (submitScore > 0 && (!won || this.levelIdx + 1 >= LEVELS.length) && window.PlayroomStore && typeof window.PlayroomStore.recordScore === 'function') {
        try {
          const res = window.PlayroomStore.recordScore(GAME_ID, submitScore, {
            cleared: this.clearedLevels,
            stars: this.totalStars
          });
          const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本轮获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.dom.resultModal.classList.remove('hidden');
    }

    update(dt) {
      this.animTime += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 560 * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 42 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') return;
      if (this.spawnGraceTimer > 0) this.spawnGraceTimer = Math.max(0, this.spawnGraceTimer - dt);

      // 1. 弹药小怪物理
      let anyMoving = false;
      const hadActiveProj = this.activeProj.length > 0;
      for (let i = this.activeProj.length - 1; i >= 0; i--) {
        const p = this.activeProj[i];
        if (p.dead) { this.activeProj.splice(i, 1); continue; }
        p.age += dt;
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.vx * 0.008 * dt;

        if (!p.landed && Math.floor(p.age * 24) !== Math.floor((p.age - dt) * 24)) {
          this.trailDots.push({ x: p.x, y: p.y, r: 3.5 });
          if (this.trailDots.length > 45) this.trailDots.shift();
        }

        // 地面碰撞
        if (p.y + p.r > GROUND_Y) {
          p.y = GROUND_Y - p.r;
          if (Math.abs(p.vy) > 90) {
            p.vy = -p.vy * 0.36;
            p.vx *= 0.72;
          } else {
            p.vy = 0;
            p.vx *= 0.85;
          }
          p.landed = true;
          if (p.type === 'bomb' && !p.skillUsed) {
            p.skillUsed = true;
            this.explodeAt(p.x, p.y, 175, 125);
            p.dead = true;
            continue;
          }
        }

        // 与方块碰撞
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.dead) continue;
          const halfW = b.w * 0.5;
          const halfH = b.h * 0.5;
          const closestX = Math.max(b.x - halfW, Math.min(p.x, b.x + halfW));
          const closestY = Math.max(b.y - halfH, Math.min(p.y, b.y + halfH));
          const dx = p.x - closestX;
          const dy = p.y - closestY;
          const d = Math.hypot(dx, dy);
          if (d < p.r) {
            const relSpd = Math.hypot(p.vx - b.vx, p.vy - b.vy);
            const matMult = (p.type === 'ice' && b.mat === 'ice') ? 2.4 : (p.type === 'dash' && b.mat === 'wood' ? 1.8 : 1.0);
            const dmg = relSpd * 0.14 * p.mass * matMult;
            const nx = d > 0.01 ? dx / d : 0;
            const ny = d > 0.01 ? dy / d : -1;
            const overlap = p.r - d;
            p.x += nx * overlap * 0.7;
            p.y += ny * overlap * 0.7;

            b.vx += p.vx * 0.42 * p.mass;
            b.vy += p.vy * 0.32 * p.mass;
            b.angVel += (Math.random() - 0.5) * 4;

            p.vx = (p.vx - 1.2 * (p.vx * nx + p.vy * ny) * nx) * 0.62;
            p.vy = (p.vy - 1.2 * (p.vx * nx + p.vy * ny) * ny) * 0.62;
            p.landed = true;

            this.damageBlock(b, dmg);
            if (p.type === 'bomb' && !p.skillUsed) {
              p.skillUsed = true;
              this.explodeAt(p.x, p.y, 175, 125);
              p.dead = true;
              break;
            }
          }
        }
        if (p.dead) continue;

        // 与奶蛙目标直接碰撞
        for (let j = 0; j < this.targets.length; j++) {
          const t = this.targets[j];
          if (t.dead) continue;
          const dx = t.x - p.x;
          const dy = t.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < p.r + t.r) {
            const relSpd = Math.hypot(p.vx - t.vx, p.vy - t.vy);
            t.vx += p.vx * 0.65;
            t.vy += p.vy * 0.5 - 80;
            p.vx *= 0.55;
            p.vy *= 0.55;
            this.damageTarget(t, Math.max(24, relSpd * 0.16 * p.mass));
          }
        }

        const speed = Math.hypot(p.vx, p.vy);
        if (p.x > WORLD_W + 120 || p.x < -120 || p.age > 6.5 || (p.landed && speed < 18 && p.age > 1.2)) {
          p.dead = true;
        } else {
          anyMoving = true;
        }
      }
      if (hadActiveProj && this.activeProj.length === 0) {
        this.updateHud();
      }

      // 2. 建筑方块物理与重力堆叠
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.angVel * dt;
        b.vx *= Math.pow(0.92, dt * 60 / 10);
        b.angVel *= Math.pow(0.88, dt * 60 / 10);

        const halfH = b.h * 0.5;
        if (b.y + halfH > GROUND_Y) {
          if (this.spawnGraceTimer <= 0 && b.vy > 210) this.damageBlock(b, (b.vy - 180) * 0.16);
          b.y = GROUND_Y - halfH;
          b.vy = 0;
          b.vx *= 0.72;
          b.angle *= 0.82;
        }
        if (Math.hypot(b.vx, b.vy) > 22) anyMoving = true;
      }

      // 方块间简易 AABB 支撑与撞击传递
      for (let i = 0; i < this.blocks.length; i++) {
        const a = this.blocks[i];
        if (a.dead) continue;
        for (let j = i + 1; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.dead) continue;
          const ox = (a.w + b.w) * 0.5 - Math.abs(a.x - b.x);
          const oy = (a.h + b.h) * 0.5 - Math.abs(a.y - b.y);
          if (ox > 0 && oy > 0) {
            if (oy < ox) {
              const top = a.y < b.y ? a : b;
              const bot = a.y < b.y ? b : a;
              top.y -= oy;
              const impact = top.vy - bot.vy;
              if (this.spawnGraceTimer <= 0 && impact > 210) {
                this.damageBlock(top, (impact - 180) * 0.12);
                this.damageBlock(bot, (impact - 180) * 0.12);
              }
              if (top.vy > bot.vy) top.vy = bot.vy;
              top.vx *= 0.86;
            } else {
              const dir = a.x < b.x ? -1 : 1;
              a.x += dir * ox * 0.5;
              b.x -= dir * ox * 0.5;
              const avgVx = (a.vx + b.vx) * 0.5;
              a.vx = avgVx * 0.8;
              b.vx = avgVx * 0.8;
            }
          }
        }
      }

      // 3. 经典奶蛙目标物理与被砸判定
      for (let i = 0; i < this.targets.length; i++) {
        const t = this.targets[i];
        if (t.dead) continue;
        if (t.scared > 0) t.scared = Math.max(0, t.scared - dt);
        t.vy += GRAVITY * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.vx *= Math.pow(0.90, dt * 60 / 10);

        if (t.y + t.r > GROUND_Y) {
          if (this.spawnGraceTimer <= 0 && t.vy > 190) this.damageTarget(t, (t.vy - 160) * 0.22);
          t.y = GROUND_Y - t.r;
          t.vy = 0;
          t.vx *= 0.72;
        }
        if (t.x > WORLD_W + 60 || t.x < -60) {
          this.damageTarget(t, 999);
          continue;
        }

        // 方块砸到/支撑奶蛙
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.dead) continue;
          const halfW = b.w * 0.5;
          const halfH = b.h * 0.5;
          const cx = Math.max(b.x - halfW, Math.min(t.x, b.x + halfW));
          const cy = Math.max(b.y - halfH, Math.min(t.y, b.y + halfH));
          const dx = t.x - cx;
          const dy = t.y - cy;
          const d = Math.hypot(dx, dy);
          if (d < t.r) {
            const rel = Math.hypot(b.vx - t.vx, b.vy - t.vy);
            if (this.spawnGraceTimer <= 0 && rel > 95) {
              this.damageTarget(t, rel * 0.22);
            }
            if (t.y < b.y) {
              t.y = b.y - halfH - t.r;
              if (t.vy > b.vy) t.vy = b.vy;
            } else {
              const nx = d > 0.01 ? dx / d : 0;
              const ny = d > 0.01 ? dy / d : 1;
              t.x += nx * (t.r - d) * 0.7;
              t.y += ny * (t.r - d) * 0.7;
            }
          }
        }
        if (Math.hypot(t.vx, t.vy) > 22) anyMoving = true;
      }

      // 4. 胜负判定
      const aliveTargets = this.targets.filter((t) => !t.dead).length;
      if (aliveTargets === 0) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.9) this.finishLevel(true);
      } else if (this.queue.length === 0 && this.activeProj.length === 0) {
        if (!anyMoving) {
          this.settleTimer += dt;
          if (this.settleTimer > 1.35) this.finishLevel(false);
        } else {
          this.settleTimer = 0;
        }
      }
      this.dom.hudScore.textContent = String(this.totalScore + this.levelScore);
    }

    drawMonster(ctx, type, x, y, r, angle, excited) {
      const spec = AMMO_TYPES[type];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle || 0);

      // 小怪专属小配件
      if (type === 'dash') {
        // 萌萌小翅膀
        ctx.fillStyle = '#bbf7d0';
        ctx.strokeStyle = spec.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-r * 0.85, -3, 9, 5, -0.4, 0, Math.PI * 2);
        ctx.ellipse(r * 0.85, -3, 9, 5, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (type === 'bomb') {
        // 头顶冒火星引信
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(6, -r - 12, 13, -r - 9);
        ctx.stroke();
        ctx.fillStyle = (Math.floor(this.animTime * 16) % 2 === 0) ? '#fde047' : '#ff7a2f';
        ctx.beginPath();
        ctx.arc(14, -r - 9, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'ice') {
        // 头顶小冰晶呆毛
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(-4, -r + 2);
        ctx.lineTo(0, -r - 9);
        ctx.lineTo(5, -r + 2);
        ctx.closePath();
        ctx.fill();
      } else {
        // 橘团子怪两只呆萌小角
        ctx.fillStyle = '#fed7aa';
        ctx.strokeStyle = spec.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-r * 0.55, -r * 0.72, 5.5, 0, Math.PI * 2);
        ctx.arc(r * 0.55, -r * 0.72, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 圆滚滚小怪身体
      ctx.fillStyle = spec.color;
      ctx.strokeStyle = spec.stroke;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 高光与腮红
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.32, r * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,100,120,0.35)';
      ctx.beginPath();
      ctx.arc(-r * 0.5, 4, 4, 0, Math.PI * 2);
      ctx.arc(r * 0.5, 4, 4, 0, Math.PI * 2);
      ctx.fill();

      // 呆萌大眼睛
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -3, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.3, -3, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-r * 0.26, -3, r * 0.12, 0, Math.PI * 2);
      ctx.arc(r * 0.34, -3, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -5, 1.8, 0, Math.PI * 2);
      ctx.arc(r * 0.3, -5, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // 表情嘴巴（发射/飞行时张大嘴呐喊，平时呆萌微笑）
      ctx.fillStyle = '#5c1a1b';
      if (excited) {
        ctx.beginPath();
        ctx.ellipse(0, r * 0.34, r * 0.22, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = spec.stroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, r * 0.18, r * 0.22, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawClassicNaiwaTarget(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      const wobble = Math.sin(this.animTime * 4 + t.phase) * 0.04;
      ctx.rotate(wobble);
      const r = t.r;

      // 经典奶蛙梨形胖身体（暖黄渐变 + 奶白圆肚 + 深褐小蹼手）
      const bodyGrad = ctx.createLinearGradient(-r, -r, r, r);
      bodyGrad.addColorStop(0, '#fff078');
      bodyGrad.addColorStop(0.55, '#ffd43b');
      bodyGrad.addColorStop(1, '#e89a14');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#995b06';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.04);
      ctx.bezierCurveTo(r * 0.68, -r * 1.04, r * 1.06, -r * 0.2, r * 1.0, r * 0.45);
      ctx.bezierCurveTo(r * 0.94, r * 0.95, r * 0.55, r * 1.02, 0, r * 1.02);
      ctx.bezierCurveTo(-r * 0.55, r * 1.02, -r * 0.94, r * 0.95, -r * 1.0, r * 0.45);
      ctx.bezierCurveTo(-r * 1.06, -r * 0.2, -r * 0.68, -r * 1.04, 0, -r * 1.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白圆肚皮
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.34, r * 0.64, r * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();

      // 两侧深褐小蹼手
      ctx.fillStyle = '#4a4035';
      ctx.beginPath();
      ctx.arc(-r * 0.88, r * 0.32, r * 0.19, 0, Math.PI * 2);
      ctx.arc(r * 0.88, r * 0.32, r * 0.19, 0, Math.PI * 2);
      ctx.fill();

      // 经典圆绿眼
      const eyeY = -r * 0.44;
      [-r * 0.32, r * 0.32].forEach((ex) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#8a5208';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ex, eyeY, r * 0.23, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2e9d5b';
        ctx.beginPath();
        ctx.arc(ex, eyeY, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex, eyeY, r * 0.075, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.5, eyeY - 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // 贱笑大嘴 / 惊慌 O 型嘴 / 受伤创可贴
      if (t.scared > 0 || t.hp < t.maxHp * 0.65) {
        ctx.fillStyle = '#5c1a1b';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.08, r * 0.22, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#5c1a1b';
        ctx.beginPath();
        ctx.arc(0, -r * 0.16, r * 0.28, 0.1, Math.PI - 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff7875';
        ctx.beginPath();
        ctx.arc(0, -r * 0.02, r * 0.14, 0, Math.PI);
        ctx.fill();
      }

      // 滑稽头饰（锅盖/钢盔/橡果/皇冠）
      if (t.hat === 'pot' || t.hat === 'helmet') {
        ctx.fillStyle = t.hat === 'pot' ? '#94a3b8' : '#4d7c0f';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 0.72, r * 0.68, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (t.hat === 'pot') {
          ctx.fillRect(r * 0.56, -r * 0.88, r * 0.42, 5);
        }
      } else if (t.hat === 'crown') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, -r * 0.82);
        ctx.lineTo(-r * 0.36, -r * 1.28);
        ctx.lineTo(-r * 0.1, -r * 0.98);
        ctx.lineTo(0, -r * 1.36);
        ctx.lineTo(r * 0.1, -r * 0.98);
        ctx.lineTo(r * 0.36, -r * 1.28);
        ctx.lineTo(r * 0.48, -r * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (t.hat === 'acorn') {
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 0.76, r * 0.58, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const cw = this.canvas.width / this.dpr;
      const ch = this.canvas.height / this.dpr;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 晴空背景铺满全屏
      const sky = ctx.createLinearGradient(0, 0, 0, ch);
      sky.addColorStop(0, '#3ca2f5');
      sky.addColorStop(0.68, '#b5e7ff');
      sky.addColorStop(1, '#dcfce7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, cw, ch);

      let sx = 0, sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
      }

      ctx.translate(this.offsetX + sx, this.offsetY + sy);
      ctx.scale(this.viewScale, this.viewScale);

      // 远景云朵与青翠山丘
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      [[180, 120, 42], [220, 114, 34], [520, 96, 46], [566, 98, 34], [980, 118, 50]].forEach(([x, y, r]) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.moveTo(-200, GROUND_Y);
      ctx.quadraticCurveTo(220, 430, 620, GROUND_Y);
      ctx.quadraticCurveTo(960, 440, WORLD_W + 200, GROUND_Y);
      ctx.lineTo(WORLD_W + 200, WORLD_H + 100);
      ctx.lineTo(-200, WORLD_H + 100);
      ctx.closePath();
      ctx.fill();

      // 草地主地面
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(-300, GROUND_Y, WORLD_W + 600, 260);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(-300, GROUND_Y, WORLD_W + 600, 18);

      // 弹弓后叉
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(SLING_X, GROUND_Y);
      ctx.lineTo(SLING_X, SLING_Y + 46);
      ctx.lineTo(SLING_X + 18, SLING_Y - 12);
      ctx.stroke();

      // 后皮筋
      const curType = this.queue[0];
      const hasReady = curType && this.activeProj.length === 0;
      if (hasReady) {
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(SLING_X + 16, SLING_Y - 8);
        ctx.lineTo(this.pullX, this.pullY);
        ctx.stroke();
      }

      // 抛物线虚线预览
      if (this.dragging && hasReady) {
        const vx = (SLING_X - this.pullX) * LAUNCH_MULT;
        const vy = (SLING_Y - this.pullY) * LAUNCH_MULT;
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        for (let k = 1; k <= 16; k++) {
          const t = k * 0.065;
          const px = this.pullX + vx * t;
          const py = this.pullY + vy * t + 0.5 * GRAVITY * t * t;
          if (py > GROUND_Y) break;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2.5, 6 - k * 0.22), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 飞行轨迹白点
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < this.trailDots.length; i++) {
        const td = this.trailDots[i];
        ctx.beginPath();
        ctx.arc(td.x, td.y, td.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 排队待发射的呆萌小怪
      const queueStart = hasReady ? 1 : 0;
      for (let i = queueStart; i < this.queue.length; i++) {
        const qType = this.queue[i];
        const spec = AMMO_TYPES[qType];
        const hop = Math.abs(Math.sin(this.animTime * 3.8 + i * 1.1)) * 6;
        const qx = SLING_X - 64 - (i - queueStart) * 52;
        const qy = GROUND_Y - spec.r - hop;
        this.drawMonster(ctx, qType, qx, qy, spec.r, 0, false);
      }

      // 弹弓上待发射小怪
      if (hasReady) {
        const spec = AMMO_TYPES[curType];
        this.drawMonster(ctx, curType, this.pullX, this.pullY, spec.r, 0, this.dragging);
      }

      // 前皮筋与弹弓前叉
      if (hasReady) {
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(SLING_X - 18, SLING_Y - 8);
        ctx.lineTo(this.pullX, this.pullY);
        ctx.stroke();
      }
      ctx.strokeStyle = '#795548';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(SLING_X, SLING_Y + 46);
      ctx.lineTo(SLING_X - 20, SLING_Y - 12);
      ctx.stroke();

      // 建筑方块
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        const m = MATS[b.mat];
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillStyle = m.fill;
        ctx.strokeStyle = m.stroke;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h, 4);
        ctx.fill();
        ctx.stroke();

        if (b.mat === 'tnt') {
          ctx.fillStyle = '#fde047';
          ctx.font = '900 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TNT', 0, 1);
        } else if (b.hp < b.maxHp * 0.65) {
          // 裂纹提示
          ctx.strokeStyle = 'rgba(15,23,42,0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-b.w * 0.25, -b.h * 0.2);
          ctx.lineTo(0, 0);
          ctx.lineTo(b.w * 0.2, b.h * 0.25);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 堡垒里的经典奶蛙目标
      for (let i = 0; i < this.targets.length; i++) {
        if (!this.targets[i].dead) this.drawClassicNaiwaTarget(ctx, this.targets[i]);
      }

      // 飞行中的呆萌小怪
      for (let i = 0; i < this.activeProj.length; i++) {
        const p = this.activeProj[i];
        if (!p.dead) this.drawMonster(ctx, p.type, p.x, p.y, p.r, p.angle, true);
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
        ctx.strokeStyle = 'rgba(15,23,42,0.85)';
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

  window.addEventListener('DOMContentLoaded', () => {
    new SlingshotGame();
  });
})();
