(function () {
  'use strict';

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  const GAME_ID = 'slingshot-naiwa';
  const WORLD_W = 1680;
  const WORLD_H = 760;
  const GROUND_Y = 655;
  const SLING_X = 240;
  const SLING_Y = 518;
  const MAX_PULL = 132;
  const LAUNCH_MULT = 10.6;
  const GRAVITY = 940;
  const LEVEL_SHIFT_X = 330;
  const LEVEL_SHIFT_Y = 75;

  // 4 种炫酷战宠小怪弹药
  const AMMO_TYPES = {
    mochi: { name: '重锤角怪', color: '#f97316', stroke: '#7c2d12', r: 23, mass: 1.38, skill: '重甲破墙稳撞' },
    ice:   { name: '冰晶刺客', color: '#38bdf8', stroke: '#0c4a6e', r: 18, mass: 0.92, skill: '空中点击一分三' },
    bomb:  { name: '熔岩爆弹魔', color: '#dc2626', stroke: '#450a0a', r: 25, mass: 1.52, skill: '空中/撞击大爆破' },
    dash:  { name: '疾风影翼怪', color: '#10b981', stroke: '#064e3b', r: 20, mass: 1.12, skill: '空中点击高速冲刺' }
  };

  // 方块材质参数
  const MATS = {
    wood:  { hp: 62,  density: 1.0,  fill: '#d49b6a', stroke: '#784421', score: 120, colorDebris: '#c68b59' },
    ice:   { hp: 36,  density: 0.72, fill: '#a5f3fc', stroke: '#0284c7', score: 100, colorDebris: '#67e8f9' },
    stone: { hp: 115, density: 1.85, fill: '#94a3b8', stroke: '#334155', score: 180, colorDebris: '#64748b' },
    tnt:   { hp: 22,  density: 0.95, fill: '#ef4444', stroke: '#7f1d1d', score: 250, colorDebris: '#fde047' }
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

      this.state = 'menu'; // menu | playing | levelEnd | settled
      this.paused = false;
      this.rafId = 0;
      this.levelIdx = 0;
      this.clearedLevels = 0;
      this.levelScores = new Array(LEVELS.length).fill(0);
      this.levelStars = new Array(LEVELS.length).fill(0);
      this.lastSubmittedScore = 0;
      this.totalScore = 0;
      this.levelScore = 0;
      this.totalStars = 0;
      this.levelStartScore = 0;
      this.levelStartStars = 0;
      this.lastLevelWon = false;
      this.isManualSettle = false;
      this.prevStateBeforeSettle = 'playing';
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
      this.hitstopTimer = 0;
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
        btnSettle: document.getElementById('btnSettle'),
        btnPause: document.getElementById('btnPause'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRetryLv: document.getElementById('btnRetryLv'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseSettle: document.getElementById('btnPauseSettle'),
        btnPauseRetry: document.getElementById('btnPauseRetry'),
        resultModal: document.getElementById('resultModal'),
        resBadge: document.getElementById('resBadge'),
        resTitle: document.getElementById('resTitle'),
        resStars: document.getElementById('resStars'),
        resScore: document.getElementById('resScore'),
        resCleared: document.getElementById('resCleared'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnContinueLv: document.getElementById('btnContinueLv'),
        btnNext: document.getElementById('btnNext'),
        btnReplayAll: document.getElementById('btnReplayAll'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.bindUI();
      this.resize();
      this.loadLevel(0, false);

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      this.startLoop();
    }

    startLoop() {
      if (document.hidden || this.rafId) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    resetPull() {
      this.dragging = false;
      this.dragPtrId = null;
      this.pullX = SLING_X;
      this.pullY = SLING_Y;
    }

    resetRunState() {
      this.levelScores = new Array(LEVELS.length).fill(0);
      this.levelStars = new Array(LEVELS.length).fill(0);
      this.lastSubmittedScore = 0;
      this.totalScore = 0;
      this.levelScore = 0;
      this.clearedLevels = 0;
      this.totalStars = 0;
      this.paused = false;
      this.isManualSettle = false;
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
    }

    recalcTotalScore() {
      let scoreSum = 0;
      let starSum = 0;
      let cleared = 0;
      for (let i = 0; i < this.levelScores.length; i++) {
        scoreSum += this.levelScores[i];
        if (this.levelStars[i] > 0) {
          starSum += this.levelStars[i];
          cleared = Math.max(cleared, i + 1);
        }
      }
      this.totalScore = scoreSum;
      this.totalStars = starSum;
      this.clearedLevels = cleared;
    }

    submitScoreIfIncreased(score) {
      const cleanScore = Math.max(0, Math.round(score || 0));
      if (cleanScore <= 0 || cleanScore <= this.lastSubmittedScore) {
        return { submitted: false, earned: 0, res: null };
      }
      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (!submitFn) {
        return { submitted: false, earned: 0, res: null };
      }
      try {
        const res = submitFn.call(store, GAME_ID, cleanScore, {
          cleared: this.clearedLevels,
          stars: this.totalStars
        });
        this.lastSubmittedScore = cleanScore;
        const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
        return { submitted: true, earned, res };
      } catch (_) {
        return { submitted: false, earned: 0, res: null };
      }
    }

    formatCoinNotice(sub) {
      if (!sub) return '';
      const coins = sub.res && sub.res.coins ? sub.res.coins : null;
      if (sub.earned > 0) {
        return '🪙 本次获得 +' + sub.earned + ' 奶盖币';
      }
      if (coins && coins.reason === 'cooldown') {
        return '⏳ 结算冷却中，稍后再领奶盖币（成绩已同步）';
      }
      if (coins && coins.reason === 'daily_cap') {
        return '🎯 今日奶盖币已达总上限（成绩已同步）';
      }
      if (coins && coins.reason === 'game_daily_cap') {
        return '🎯 本游戏今日奶盖币已达上限（成绩已同步）';
      }
      if (coins && coins.reason === 'below_min_score') {
        return '💪 再多击飞几只奶蛙即可领取奶盖币';
      }
      if (sub.submitted) {
        return '已同步最新最高累计总分';
      }
      return '当前分数已上报（重玩不重复叠加）';
    }

    setPaused(flag) {
      if (this.state !== 'playing') return;
      const next = !!flag;
      if (this.paused === next) return;
      this.paused = next;
      if (next) {
        this.resetPull();
        if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '▶';
      } else {
        if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
        this.lastTime = performance.now();
        this.startLoop();
      }
    }

    openManualSettle() {
      if (this.state === 'menu') return;
      if (this.paused) {
        this.paused = false;
        if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
      }
      this.resetPull();
      this.recalcTotalScore();
      const projectedLevelBest = Math.max(this.levelScores[this.levelIdx] || 0, this.levelScore);
      const submitScore = (this.totalScore - (this.levelScores[this.levelIdx] || 0)) + projectedLevelBest;

      this.isManualSettle = true;
      this.prevStateBeforeSettle = this.state;
      this.state = 'settled';

      this.dom.resBadge.textContent = '主动结算';
      this.dom.resTitle.textContent = '第 ' + (this.levelIdx + 1) + ' 关 · 当前累计总分';
      const starDisplay = this.levelStars[this.levelIdx] > 0
        ? '⭐'.repeat(this.levelStars[this.levelIdx]) + '☆'.repeat(3 - this.levelStars[this.levelIdx])
        : '✨';
      this.dom.resStars.textContent = starDisplay;
      this.dom.resScore.textContent = submitScore.toLocaleString();
      this.dom.resCleared.textContent = this.clearedLevels + ' / ' + LEVELS.length;
      this.dom.naigaiBanner.classList.add('hidden');

      if (this.dom.btnContinueLv) this.dom.btnContinueLv.classList.remove('hidden');
      this.dom.btnNext.style.display = 'none';

      if (submitScore > 0) {
        const sub = this.submitScoreIfIncreased(submitScore);
        const notice = this.formatCoinNotice(sub);
        if (notice) {
          this.dom.naigaiBanner.textContent = notice;
          this.dom.naigaiBanner.classList.remove('hidden');
        }
      } else {
        this.dom.naigaiBanner.textContent = '当前暂无得分，先击飞几只奶蛙吧！';
        this.dom.naigaiBanner.classList.remove('hidden');
      }

      this.dom.resultModal.classList.remove('hidden');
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
      this.recalcTotalScore();
      this.levelScore = 0;
      this.levelStartScore = this.totalScore;
      this.levelStartStars = this.totalStars;
      this.paused = false;
      this.isManualSettle = false;
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
      if (this.dom.btnContinueLv) this.dom.btnContinueLv.classList.add('hidden');
      this.dom.btnNext.style.display = '';
      this.spawnGraceTimer = 0.55;
      this.queue = lv.ammo.slice();
      this.activeProj = [];
      this.particles = [];
      this.popups = [];
      this.trailDots = [];
      this.resetPull();
      this.settleTimer = 0;

      this.blocks = lv.blocks.map((b) => {
        const mSpec = MATS[b.mat];
        const mass = Math.max(0.75, (b.w * b.h / 2400) * mSpec.density);
        const inertia = Math.max(40, mass * (b.w * b.w + b.h * b.h) / 12);
        return {
          x: b.x + LEVEL_SHIFT_X, y: b.y + LEVEL_SHIFT_Y, w: b.w, h: b.h,
          vx: 0, vy: 0, angle: 0, omega: 0,
          mass, inertia,
          supported: false, supportMinX: Infinity, supportMaxX: -Infinity,
          mat: b.mat, hp: mSpec.hp, maxHp: mSpec.hp,
          dead: false
        };
      });

      this.targets = lv.targets.map((t, i) => ({
        x: t.x + LEVEL_SHIFT_X, y: t.y + LEVEL_SHIFT_Y, r: t.r,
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
      const prevLvScore = this.levelScores[this.levelIdx] || 0;
      const displayTotal = this.totalScore - prevLvScore + Math.max(prevLvScore, this.levelScore);
      this.dom.hudScore.textContent = String(displayTotal);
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

      if (this.dom.btnSettle) {
        this.dom.btnSettle.addEventListener('click', () => {
          this.sfx.unlock();
          this.openManualSettle();
        });
      }
      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => {
          this.setPaused(!this.paused);
        });
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', () => {
          this.setPaused(false);
        });
      }
      if (this.dom.btnPauseSettle) {
        this.dom.btnPauseSettle.addEventListener('click', () => {
          this.sfx.unlock();
          this.openManualSettle();
        });
      }
      if (this.dom.btnPauseRetry) {
        this.dom.btnPauseRetry.addEventListener('click', () => {
          this.dom.resultModal.classList.add('hidden');
          this.recalcTotalScore();
          this.loadLevel(this.levelIdx, true);
        });
      }
      if (this.dom.btnContinueLv) {
        this.dom.btnContinueLv.addEventListener('click', () => {
          this.dom.resultModal.classList.add('hidden');
          this.dom.btnContinueLv.classList.add('hidden');
          this.dom.btnNext.style.display = '';
          this.isManualSettle = false;
          this.state = this.prevStateBeforeSettle === 'levelEnd' ? 'levelEnd' : 'playing';
          this.lastTime = performance.now();
          this.startLoop();
        });
      }

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
      });
      this.dom.btnRetryLv.addEventListener('click', () => {
        if (this.state === 'menu') return;
        this.dom.resultModal.classList.add('hidden');
        this.recalcTotalScore();
        this.loadLevel(this.levelIdx, true);
      });
      this.dom.btnStart.addEventListener('click', () => {
        this.sfx.unlock();
        this.resetRunState();
        this.dom.startModal.classList.add('hidden');
        this.loadLevel(0, true);
      });
      this.dom.btnNext.addEventListener('click', () => {
        this.sfx.unlock();
        this.dom.resultModal.classList.add('hidden');
        if (!this.lastLevelWon) {
          this.recalcTotalScore();
          this.loadLevel(this.levelIdx, true);
        } else if (this.levelIdx + 1 < LEVELS.length) {
          this.loadLevel(this.levelIdx + 1, true);
        } else {
          this.resetRunState();
          this.loadLevel(0, true);
        }
      });
      this.dom.btnReplayAll.addEventListener('click', () => {
        this.sfx.unlock();
        this.dom.resultModal.classList.add('hidden');
        this.resetRunState();
        this.loadLevel(0, true);
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing' || this.paused) return;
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
      window.addEventListener('pointercancel', () => this.resetPull());
      window.addEventListener('resize', () => this.resize());

      window.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (this.state === 'playing') {
            e.preventDefault();
            this.setPaused(!this.paused);
          } else if (this.state === 'settled' && e.key === 'Escape' && this.dom.btnContinueLv) {
            e.preventDefault();
            this.dom.btnContinueLv.click();
          }
        }
      });

      window.addEventListener('blur', () => {
        this.resetPull();
        if (this.state === 'playing' && !this.paused) {
          this.setPaused(true);
        }
      });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.resetPull();
          if (this.state === 'playing' && !this.paused) {
            this.setPaused(true);
          }
          this.stopLoop();
        } else {
          this.lastTime = performance.now();
          this.startLoop();
        }
      });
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
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.042);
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
          const invM = Math.min(1.4, 1.15 / b.mass);
          const jx = nx * 520 * ratio * invM;
          const jy = (ny * 480 - 160) * ratio * invM;
          b.vx += jx;
          b.vy += jy;
          // 爆炸偏心冲击力矩：近地/偏侧爆炸让柱体与横梁自然掀翻
          const torqueDir = nx !== 0 ? Math.sign(nx) : (Math.random() < 0.5 ? -1 : 1);
          const spin = torqueDir * (2.6 + 4.4 * ratio) * invM;
          b.omega = Math.max(-10, Math.min(10, b.omega + spin));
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
          if (b.mat === 'stone' || dmg >= 48) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
          }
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
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.036);
        this.sfx.frogPop();
        this.spawnBurst(t.x, t.y, '#ffd43b', 18);
        this.spawnPopup(t.x, t.y - 24, '🐸 奶蛙击飞 +600', '#ffd43b');
        this.updateHud();
      }
    }

    spawnBurst(x, y, color, count) {
      const MAX_PARTICLES = 220;
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= MAX_PARTICLES) {
          this.particles.shift();
        }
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
      const MAX_POPUPS = 36;
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.shift();
      }
      this.popups.push({ x, y, text, color: color || '#fff', life: 1.0, maxLife: 1.0 });
    }

    finishLevel(won) {
      if (this.state !== 'playing') return;
      this.state = 'levelEnd';
      this.lastLevelWon = won;
      this.isManualSettle = false;
      this.resetPull();
      if (this.dom.btnContinueLv) this.dom.btnContinueLv.classList.add('hidden');

      if (won) {
        const spareBonus = this.queue.length * 800;
        this.levelScore += spareBonus;
        const stars = this.queue.length >= 2 ? 3 : (this.queue.length >= 1 ? 2 : 1);
        // 防刷分回滚：每关只记录最佳单关成绩，重玩绝不叠加旧分
        if (this.levelScore > (this.levelScores[this.levelIdx] || 0)) {
          this.levelScores[this.levelIdx] = this.levelScore;
        }
        if (stars > (this.levelStars[this.levelIdx] || 0)) {
          this.levelStars[this.levelIdx] = stars;
        }
        this.recalcTotalScore();
        this.sfx.win();

        this.dom.resBadge.textContent = this.levelIdx + 1 >= LEVELS.length ? '🏆 全部 8 关通关！' : '关卡通过！';
        this.dom.resTitle.textContent = '第 ' + (this.levelIdx + 1) + ' 关 · ' + LEVELS[this.levelIdx].name;
        this.dom.resStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
        this.dom.btnNext.textContent = this.levelIdx + 1 >= LEVELS.length ? '↻ 再刷一轮' : '▶ 下一关';
        this.dom.btnNext.style.display = '';
      } else {
        this.recalcTotalScore();
        this.dom.resBadge.textContent = '差一点点！';
        this.dom.resTitle.textContent = '小怪用完啦，还有奶蛙在偷笑';
        this.dom.resStars.textContent = '☆☆☆';
        this.dom.btnNext.textContent = '↻ 重试本关';
        this.dom.btnNext.style.display = '';
      }

      const prevLvScore = this.levelScores[this.levelIdx] || 0;
      const submitScore = won
        ? this.totalScore
        : (this.totalScore - prevLvScore + Math.max(prevLvScore, this.levelScore));
      this.dom.resScore.textContent = submitScore.toLocaleString();
      this.dom.resCleared.textContent = this.clearedLevels + ' / ' + LEVELS.length;
      this.dom.naigaiBanner.classList.add('hidden');

      // 严格单调递增上报：仅当分数高于 lastSubmittedScore 时调用 recordScore
      if (submitScore > 0 && (!won || this.levelIdx + 1 >= LEVELS.length)) {
        const sub = this.submitScoreIfIncreased(submitScore);
        const notice = this.formatCoinNotice(sub);
        if (notice) {
          this.dom.naigaiBanner.textContent = notice;
          this.dom.naigaiBanner.classList.remove('hidden');
        }
      }

      this.dom.resultModal.classList.remove('hidden');
    }

    update(dt) {
      if (this.paused) return;
      this.animTime += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        return;
      }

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

        // 与方块碰撞（旋转 OBB 精确碰撞 + 偏心倾覆力矩）
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.dead) continue;
          const halfW = b.w * 0.5;
          const halfH = b.h * 0.5;
          const cosA = Math.cos(-b.angle);
          const sinA = Math.sin(-b.angle);
          const relPx = p.x - b.x;
          const relPy = p.y - b.y;
          const localX = relPx * cosA - relPy * sinA;
          const localY = relPx * sinA + relPy * cosA;
          const clx = Math.max(-halfW, Math.min(localX, halfW));
          const cly = Math.max(-halfH, Math.min(localY, halfH));
          const ldx = localX - clx;
          const ldy = localY - cly;
          const d = Math.hypot(ldx, ldy);
          if (d < p.r) {
            const cosW = Math.cos(b.angle);
            const sinW = Math.sin(b.angle);
            const contactX = b.x + clx * cosW - cly * sinW;
            const contactY = b.y + clx * sinW + cly * cosW;
            const rx = contactX - b.x;
            const ry = contactY - b.y;
            const bVxAtPt = b.vx - b.omega * ry;
            const bVyAtPt = b.vy + b.omega * rx;
            const relSpd = Math.hypot(p.vx - bVxAtPt, p.vy - bVyAtPt);
            const matMult = (p.type === 'ice' && b.mat === 'ice') ? 2.4 : (p.type === 'dash' && b.mat === 'wood' ? 1.8 : 1.0);
            const dmg = relSpd * 0.14 * p.mass * matMult;
            let nx, ny;
            if (d > 0.01) {
              nx = (ldx * cosW - ldy * sinW) / d;
              ny = (ldx * sinW + ldy * cosW) / d;
            } else {
              nx = p.vx >= 0 ? -1 : 1;
              ny = -0.2;
            }
            const overlap = p.r - d;
            p.x += nx * overlap * 0.7;
            p.y += ny * overlap * 0.7;

            const massRatio = Math.min(1.55, p.mass / Math.max(0.65, b.mass));
            const impX = p.vx * 0.44 * massRatio;
            const impY = p.vy * 0.34 * massRatio;
            b.vx += impX;
            b.vy += impY;
            // 偏心叉积力矩 τ = r × J，决定顺/逆时针倾覆角速度
            const torque = rx * impY - ry * impX;
            const dOmega = Math.max(-8.5, Math.min(8.5, (torque / (b.inertia * 0.32 + 95))));
            b.omega = Math.max(-10, Math.min(10, b.omega + dOmega));

            const vn = p.vx * nx + p.vy * ny;
            p.vx = (p.vx - 1.2 * vn * nx) * 0.62;
            p.vy = (p.vy - 1.2 * vn * ny) * 0.62;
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

      // 2. 建筑方块倾覆与连锁倒塌物理
      const inGrace = this.spawnGraceTimer > 0;
      const HALF_PI = Math.PI * 0.5;
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.omega * dt;
        // 规范化角度至 [-PI, PI]
        if (b.angle > Math.PI) b.angle -= Math.PI * 2;
        else if (b.angle < -Math.PI) b.angle += Math.PI * 2;

        const linDamp = inGrace ? 0.45 : 0.94;
        const angDamp = inGrace ? 0.35 : 0.91;
        b.vx *= Math.pow(linDamp, dt * 60 / 10);
        b.omega *= Math.pow(angDamp, dt * 60 / 10);

        const absC = Math.abs(Math.cos(b.angle));
        const absS = Math.abs(Math.sin(b.angle));
        const effHW = (b.w * absC + b.h * absS) * 0.5;
        const effHH = (b.w * absS + b.h * absC) * 0.5;
        b.supported = false;
        b.supportMinX = Infinity;
        b.supportMaxX = -Infinity;
        b.onGround = false;

        if (b.y + effHH >= GROUND_Y) {
          if (!inGrace && b.vy > 190) {
            this.damageBlock(b, (b.vy - 165) * 0.16);
          }
          b.y = GROUND_Y - effHH;
          if (b.vy > 0) b.vy = 0;
          b.vx *= Math.pow(0.16, dt * 6);
          b.onGround = true;
          b.supported = true;
          b.supportMinX = b.x - effHW;
          b.supportMaxX = b.x + effHW;

          if (inGrace) {
            b.angle *= 0.5;
            b.omega *= 0.3;
          } else {
            // 几何自稳临界角：超过临界角后重力产生持续倾覆力矩直至平躺，未超过则回正阻尼
            const critUpright = Math.atan2(b.w, b.h);
            const absAng = Math.abs(b.angle);
            const signAng = b.angle >= 0 ? 1 : -1;
            if (absAng < critUpright * 0.9) {
              b.omega -= b.angle * 16 * dt;
              b.omega *= Math.pow(0.35, dt * 6);
              if (absAng < 0.025 && Math.abs(b.omega) < 0.15) { b.angle = 0; b.omega = 0; }
            } else if (absAng < HALF_PI) {
              const toppleRatio = Math.sin(absAng);
              b.omega += signAng * (7.5 + 9.0 * toppleRatio) * dt;
              b.vx += signAng * 85 * toppleRatio * dt;
              if (HALF_PI - absAng < 0.08 && Math.abs(b.omega) < 1.2) {
                b.angle = signAng * HALF_PI;
                b.omega *= 0.25;
              }
            } else if (absAng > HALF_PI) {
              const distToFlat = absAng - HALF_PI;
              const critSide = Math.atan2(b.h, b.w);
              if (distToFlat < critSide * 0.85) {
                b.omega -= signAng * distToFlat * 16 * dt;
                b.omega *= Math.pow(0.35, dt * 6);
                if (distToFlat < 0.03 && Math.abs(b.omega) < 0.15) { b.angle = signAng * HALF_PI; b.omega = 0; }
              } else {
                const distToPi = Math.PI - absAng;
                b.omega += signAng * (7.5 + 8.0 * Math.sin(distToPi)) * dt;
                if (distToPi < 0.05 && Math.abs(b.omega) < 1.0) { b.angle = signAng * Math.PI; b.omega = 0; }
              }
            }
          }
        }
      }

      // 方块间旋转包围盒支撑、多米诺冲量传导与碾压判定（2 轮迭代保证堆叠稳固与连锁传导）
      for (let iter = 0; iter < 2; iter++) {
        for (let i = 0; i < this.blocks.length; i++) {
          const a = this.blocks[i];
          if (a.dead) continue;
          const aC = Math.abs(Math.cos(a.angle)), aS = Math.abs(Math.sin(a.angle));
          const aHW = (a.w * aC + a.h * aS) * 0.5;
          const aHH = (a.w * aS + a.h * aC) * 0.5;
          for (let j = i + 1; j < this.blocks.length; j++) {
            const b = this.blocks[j];
            if (b.dead) continue;
            const bC = Math.abs(Math.cos(b.angle)), bS = Math.abs(Math.sin(b.angle));
            const bHW = (b.w * bC + b.h * bS) * 0.5;
            const bHH = (b.w * bS + b.h * bC) * 0.5;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const ox = (aHW + bHW) - Math.abs(dx);
            const oy = (aHH + bHH) - Math.abs(dy);
            if (ox <= 0 || oy <= 0) continue;

            // 同层共面横梁接缝防弹起（保障第 6/7/8 关相邻横梁开局静止不互相顶飞）
            if (Math.abs(dy) < 6 && a.w > a.h * 2 && b.w > b.h * 2 && Math.abs(a.angle) < 0.14 && Math.abs(b.angle) < 0.14 && Math.abs(a.vx - b.vx) < 22 && Math.abs(a.vy - b.vy) < 22) {
              continue;
            }

            if (oy < ox) {
              const top = a.y < b.y ? a : b;
              const bot = a.y < b.y ? b : a;
              const topHW = top === a ? aHW : bHW;
              const botHW = bot === a ? aHW : bHW;
              top.y -= oy;

              // 记录下方实际支撑区间，供后续偏心失衡倾覆力矩判定
              const ovL = Math.max(top.x - topHW, bot.x - botHW);
              const ovR = Math.min(top.x + topHW, bot.x + botHW);
              if (ovR > ovL) {
                top.supported = true;
                if (ovL < top.supportMinX) top.supportMinX = ovL;
                if (ovR > top.supportMaxX) top.supportMaxX = ovR;
              }

              const impact = (top.vy - bot.vy) + (Math.abs(top.omega) * topHW + Math.abs(bot.omega) * botHW) * 0.25;
              if (iter === 0 && !inGrace && impact > 165) {
                const totalM = top.mass + bot.mass;
                this.damageBlock(top, (impact - 140) * 0.13 * (0.65 + bot.mass / totalM));
                this.damageBlock(bot, (impact - 140) * 0.15 * (0.65 + top.mass / totalM));
              }
              if (top.vy > bot.vy) {
                if (!bot.onGround) {
                  const transfer = (top.vy - bot.vy) * (top.mass / (top.mass + bot.mass)) * 0.35;
                  bot.vy += transfer;
                }
                top.vy = bot.vy;
              }
              // 顶底摩擦耦合与斜坡滑落
              if (iter === 0) {
                const relVx = top.vx - bot.vx;
                top.vx -= relVx * (inGrace ? 0.55 : 0.24);
                bot.vx += relVx * (inGrace ? 0.05 : 0.09) * Math.min(1.6, top.mass / bot.mass);
                if (!inGrace && Math.abs(bot.angle) > 0.09) {
                  top.vx += Math.sin(bot.angle) * 280 * dt;
                  top.omega += Math.sin(bot.angle) * 2.4 * dt;
                }
              }
            } else {
              // 侧向碰撞与多米诺冲量/角动量连锁传导
              const dir = a.x < b.x ? -1 : 1;
              const totalM = a.mass + b.mass;
              const aShare = b.mass / totalM;
              const bShare = a.mass / totalM;
              a.x += dir * ox * aShare;
              b.x -= dir * ox * bShare;

              if (iter === 0 && !inGrace) {
                const contactY = (a.y + b.y) * 0.5;
                const rAy = Math.max(-aHH * 0.85, Math.min(aHH * 0.85, contactY - a.y));
                const rBy = Math.max(-bHH * 0.85, Math.min(bHH * 0.85, contactY - b.y));
                const vAx = a.vx - a.omega * rAy;
                const vBx = b.vx - b.omega * rBy;
                const relApproach = (vAx - vBx) * (-dir);
                if (relApproach > 2) {
                  const jImp = 1.24 * relApproach / (1 / a.mass + 1 / b.mass);
                  a.vx += dir * (jImp / a.mass);
                  b.vx -= dir * (jImp / b.mass);
                  // 偏心侧撞与高柱多米诺推倒力矩
                  const leverA = rAy - aHH * 0.22;
                  const leverB = rBy - bHH * 0.22;
                  const dOmA = Math.max(-5.5, Math.min(5.5, (-dir * jImp * leverA) / (a.inertia * 0.42 + 100)));
                  const dOmB = Math.max(-5.5, Math.min(5.5, (dir * jImp * leverB) / (b.inertia * 0.42 + 100)));
                  a.omega = Math.max(-10, Math.min(10, a.omega + dOmA));
                  b.omega = Math.max(-10, Math.min(10, b.omega + dOmB));
                  if (b.h > b.w * 1.5 && relApproach > 55) {
                    b.omega = Math.max(-10, Math.min(10, b.omega - dir * Math.min(3.4, relApproach * 0.013)));
                  }
                  if (a.h > a.w * 1.5 && relApproach > 55) {
                    a.omega = Math.max(-10, Math.min(10, a.omega + dir * Math.min(3.4, relApproach * 0.013)));
                  }
                  if (relApproach > 120) {
                    this.damageBlock(a, (relApproach - 98) * 0.13 * (0.55 + aShare));
                    this.damageBlock(b, (relApproach - 98) * 0.13 * (0.55 + bShare));
                  }
                } else {
                  const avgVx = (a.vx * a.mass + b.vx * b.mass) / totalM;
                  a.vx = avgVx * 0.85;
                  b.vx = avgVx * 0.85;
                }
              } else if (inGrace) {
                a.vx *= 0.4;
                b.vx *= 0.4;
              }
            }
          }
        }
      }

      // 悬空/偏心失衡倾覆力矩与侧向滑落（承重柱被击飞后上层积木自然倾倒滑落）
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        if (inGrace) {
          b.vx *= 0.5;
          b.omega *= 0.3;
          b.angle *= 0.5;
          continue;
        }
        if (b.supported && !b.onGround) {
          const margin = 4;
          if (b.x < b.supportMinX - margin) {
            const overhang = b.supportMinX - b.x;
            const leverRatio = Math.min(1.6, overhang / Math.max(18, b.w * 0.45));
            b.omega = Math.max(-10, b.omega - (5.2 + 7.2 * leverRatio) * dt);
            b.vx -= (115 + 195 * leverRatio) * dt;
          } else if (b.x > b.supportMaxX + margin) {
            const overhang = b.x - b.supportMaxX;
            const leverRatio = Math.min(1.6, overhang / Math.max(18, b.w * 0.45));
            b.omega = Math.min(10, b.omega + (5.2 + 7.2 * leverRatio) * dt);
            b.vx += (115 + 195 * leverRatio) * dt;
          } else {
            // 质心位于支撑区间内：小倾角回正，超出自稳临界角则继续倾覆
            const critAng = Math.atan2(b.w, b.h);
            const absAng = Math.abs(b.angle);
            if (absAng < critAng * 0.9) {
              b.omega -= b.angle * 14 * dt;
              b.omega *= Math.pow(0.4, dt * 6);
              if (absAng < 0.025 && Math.abs(b.omega) < 0.14) { b.angle = 0; b.omega = 0; }
            } else if (absAng < HALF_PI) {
              const signAng = b.angle >= 0 ? 1 : -1;
              b.omega += signAng * (6.8 + 8.0 * Math.sin(absAng)) * dt;
              b.vx += signAng * 95 * Math.sin(absAng) * dt;
            }
          }
        }
        if (b.x > WORLD_W + 180 || b.x < -180) {
          b.dead = true;
          continue;
        }
        if (Math.hypot(b.vx, b.vy) > 22 || Math.abs(b.omega) > 0.35) anyMoving = true;
      }

      // 3. 经典奶蛙目标物理与被砸判定
      for (let i = 0; i < this.targets.length; i++) {
        const t = this.targets[i];
        if (t.dead) continue;
        if (t.scared > 0) t.scared = Math.max(0, t.scared - dt);
        t.vy += GRAVITY * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.vx *= Math.pow(inGrace ? 0.45 : 0.90, dt * 60 / 10);

        if (t.y + t.r > GROUND_Y) {
          if (!inGrace && t.vy > 185) this.damageTarget(t, (t.vy - 155) * 0.22);
          t.y = GROUND_Y - t.r;
          t.vy = 0;
          t.vx *= 0.72;
        }
        if (t.x > WORLD_W + 60 || t.x < -60) {
          this.damageTarget(t, 999);
          continue;
        }

        // 旋转方块砸到/碾压/支撑奶蛙
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.dead) continue;
          const halfW = b.w * 0.5;
          const halfH = b.h * 0.5;
          const cosA = Math.cos(-b.angle);
          const sinA = Math.sin(-b.angle);
          const relTx = t.x - b.x;
          const relTy = t.y - b.y;
          const localX = relTx * cosA - relTy * sinA;
          const localY = relTx * sinA + relTy * cosA;
          const clx = Math.max(-halfW, Math.min(localX, halfW));
          const cly = Math.max(-halfH, Math.min(localY, halfH));
          const ldx = localX - clx;
          const ldy = localY - cly;
          const d = Math.hypot(ldx, ldy);
          if (d < t.r) {
            const cosW = Math.cos(b.angle);
            const sinW = Math.sin(b.angle);
            const cx = b.x + clx * cosW - cly * sinW;
            const cy = b.y + clx * sinW + cly * cosW;
            const rx = cx - b.x;
            const ry = cy - b.y;
            const bVxAtPt = b.vx - b.omega * ry;
            const bVyAtPt = b.vy + b.omega * rx;
            const rel = Math.hypot(bVxAtPt - t.vx, bVyAtPt - t.vy);
            if (!inGrace && rel > 78) {
              const massFactor = 0.72 + Math.min(1.15, b.mass * 0.45);
              this.damageTarget(t, rel * 0.24 * massFactor);
            }
            let nx, ny;
            if (d > 0.01) {
              nx = (ldx * cosW - ldy * sinW) / d;
              ny = (ldx * sinW + ldy * cosW) / d;
            } else {
              nx = t.x >= b.x ? 1 : -1;
              ny = t.y < b.y ? -1 : 1;
            }
            const overlap = t.r - d;
            if (ny < -0.55 && Math.abs(b.angle) < 0.22) {
              t.y -= overlap;
              if (t.vy > b.vy) t.vy = b.vy;
              t.vx += (b.vx - t.vx) * 0.18;
            } else {
              t.x += nx * overlap * 0.78;
              t.y += ny * overlap * 0.78;
              if (!inGrace && rel > 40) {
                t.vx += bVxAtPt * 0.42;
                t.vy += Math.min(180, bVyAtPt * 0.32);
              }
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
      const prevLvScore = this.levelScores[this.levelIdx] || 0;
      const displayTotal = this.totalScore - prevLvScore + Math.max(prevLvScore, this.levelScore);
      this.dom.hudScore.textContent = String(displayTotal);
    }

    // 精致呆萌软陶风 4 种小怪弹药（圆润Q弹轮廓、腮红、大眼高光、精致软陶质感与专属小配饰）
    drawMonster(ctx, type, x, y, r, angle, excited) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle || 0);

      // 发射/蓄力时的柔和光晕
      if (excited) {
        const auraColors = {
          mochi: 'rgba(251, 146, 60, 0.30)',
          ice: 'rgba(56, 189, 248, 0.32)',
          bomb: 'rgba(248, 113, 113, 0.32)',
          dash: 'rgba(52, 211, 153, 0.32)'
        };
        ctx.fillStyle = auraColors[type] || 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
        ctx.fill();
      }

      // 通用呆萌大眼绘制（圆润亮眸 + 双高光）
      const drawCuteEyes = (sepX, eyeY, eyeR, ringColor) => {
        [-1, 1].forEach((side) => {
          const ex = side * sepX;
          if (ringColor) {
            ctx.fillStyle = ringColor;
            ctx.beginPath();
            ctx.arc(ex, eyeY, eyeR * 1.24, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#1f2937';
          ctx.beginPath();
          ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fill();
          // 主高光
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - eyeR * 0.3, eyeY - eyeR * 0.32, eyeR * 0.38, 0, Math.PI * 2);
          ctx.fill();
          // 次高光
          ctx.beginPath();
          ctx.arc(ex + eyeR * 0.28, eyeY + eyeR * 0.28, eyeR * 0.16, 0, Math.PI * 2);
          ctx.fill();
        });
      };

      // 通用柔和腮红
      const drawBlush = (sepX, by, rx, ry, color) => {
        ctx.fillStyle = color || 'rgba(255, 130, 150, 0.52)';
        [-1, 1].forEach((side) => {
          ctx.beginPath();
          ctx.ellipse(side * sepX, by, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      };

      if (type === 'mochi') {
        // 1. 呆萌小橘角团子（圆润奶黄小角 + 软陶橘粉渐变身体 + 奶白小肚皮 + 猫猫嘴）
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.scale(side, 1);
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#9a3412';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(r * 0.34, -r * 0.72);
          ctx.quadraticCurveTo(r * 0.76, -r * 1.18, r * 0.56, -r * 1.24);
          ctx.quadraticCurveTo(r * 0.26, -r * 1.16, r * 0.14, -r * 0.84);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        });

        const g = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.1, 0, 0, r * 1.08);
        g.addColorStop(0, '#fed7aa');
        g.addColorStop(0.55, '#fb923c');
        g.addColorStop(1, '#ea580c');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.04, r * 1.02, r * 0.94, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 顶部Q弹高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, -r * 0.48, r * 0.28, r * 0.14, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // 奶白软肚皮
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.44, r * 0.56, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        drawBlush(r * 0.54, r * 0.12, r * 0.16, r * 0.09);
        drawCuteEyes(r * 0.34, -r * 0.08, r * 0.18, '#fff7ed');

        // 呆萌猫猫嘴 / 开心张嘴
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        if (excited) {
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(0, r * 0.18, r * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(-r * 0.09, r * 0.14, r * 0.09, 0.1, Math.PI - 0.1);
          ctx.arc(r * 0.09, r * 0.14, r * 0.09, 0.1, Math.PI - 0.1);
          ctx.stroke();
        }
      } else if (type === 'ice') {
        // 2. 呆萌冰晶雪团宝（水润天蓝小雪团 + 圆润冰晶皇冠 + 晶莹耳鳍）
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.scale(side, 1);
          ctx.fillStyle = '#bae6fd';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(r * 0.88, r * 0.08, r * 0.22, r * 0.32, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        });

        // 头顶呆萌三瓣小冰晶冠
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.8);
        ctx.quadraticCurveTo(-r * 0.24, -r * 1.24, -r * 0.08, -r * 0.92);
        ctx.quadraticCurveTo(0, -r * 1.38, r * 0.08, -r * 0.92);
        ctx.quadraticCurveTo(r * 0.24, -r * 1.24, r * 0.34, -r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const g = ctx.createRadialGradient(-r * 0.26, -r * 0.32, r * 0.1, 0, 0, r * 1.08);
        g.addColorStop(0, '#f0f9ff');
        g.addColorStop(0.5, '#7dd3fc');
        g.addColorStop(1, '#0284c7');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#075985';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 雪白小脸蛋罩
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.16, r * 0.72, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();

        // 顶部玻璃质感反光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.46, r * 0.24, r * 0.12, -0.45, 0, Math.PI * 2);
        ctx.fill();

        drawBlush(r * 0.46, r * 0.18, r * 0.14, r * 0.08, 'rgba(244, 114, 182, 0.42)');
        drawCuteEyes(r * 0.32, -r * 0.02, r * 0.17, '#ffffff');

        // 呆萌小黄嘴/微笑
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, r * 0.2, r * 0.15, excited ? r * 0.13 : r * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (type === 'bomb') {
        // 3. 呆萌小煤球炸弹宝（圆滚滚软陶深蓝灰 + 金色星星引信 + 暖粉腮红 + 无辜大眼）
        // 顶部金属小帽
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        roundRectPath(ctx, -r * 0.28, -r * 1.12, r * 0.56, r * 0.26, 6);
        ctx.fill();
        ctx.stroke();

        // Q弹弯弯引信
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.12);
        ctx.quadraticCurveTo(r * 0.28, -r * 1.52, r * 0.62, -r * 1.36);
        ctx.stroke();

        // 闪烁小星星火花
        const sparkR = (Math.floor(this.animTime * 14) % 2 === 0) ? 7.2 : 5.2;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(r * 0.64, -r * 1.35, sparkR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(r * 0.64, -r * 1.35, sparkR * 0.52, 0, Math.PI * 2);
        ctx.fill();

        // 两侧圆润小豆耳
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.arc(s * r * 0.88, -r * 0.14, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });

        const g = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.1, 0, 0, r * 1.06);
        g.addColorStop(0, '#64748b');
        g.addColorStop(0.55, '#334155');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 软陶圆高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.44, r * 0.26, r * 0.13, -0.45, 0, Math.PI * 2);
        ctx.fill();

        // 胸前暖红小爱心徽章
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(0, r * 0.54, r * 0.16, 0, Math.PI * 2);
        ctx.fill();

        drawBlush(r * 0.54, r * 0.14, r * 0.15, r * 0.085, 'rgba(251, 113, 133, 0.62)');
        drawCuteEyes(r * 0.34, -r * 0.06, r * 0.18, '#fef3c7');

        // 呆萌小惊讶嘴 / 憨笑
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        if (excited) {
          ctx.fillStyle = '#fda4af';
          ctx.beginPath();
          ctx.arc(0, r * 0.22, r * 0.13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, r * 0.14, r * 0.15, 0.2, Math.PI - 0.2);
          ctx.stroke();
        }
      } else {
        // 4. 呆萌薄荷小飞团（圆润薄荷绿团子 + 软萌扇动小翅膀 + 额头星星宝石 + 开心笑脸）
        const wingFlap = Math.sin(this.animTime * (excited ? 24 : 9)) * 0.24;
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.scale(side, 1);
          ctx.translate(-r * 0.72, -r * 0.08);
          ctx.rotate(-0.22 + wingFlap * side);
          ctx.fillStyle = '#d1fae5';
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(-r * 0.28, 0, r * 0.38, r * 0.22, -0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        });

        // 头顶呆萌小嫩叶呆毛
        ctx.fillStyle = '#a7f3d0';
        ctx.strokeStyle = '#047857';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, -r * 1.06, r * 0.16, r * 0.26, 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const g = ctx.createRadialGradient(-r * 0.24, -r * 0.3, r * 0.1, 0, 0, r * 1.08);
        g.addColorStop(0, '#a7f3d0');
        g.addColorStop(0.55, '#34d399');
        g.addColorStop(1, '#059669');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#065f46';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.04, r * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 奶白小肚子
        ctx.fillStyle = '#ecfdf5';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.42, r * 0.56, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 顶部柔光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, -r * 0.46, r * 0.26, r * 0.12, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // 额头金色小宝石
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, -r * 0.48, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        drawBlush(r * 0.54, r * 0.12, r * 0.15, r * 0.085, 'rgba(251, 146, 160, 0.55)');
        drawCuteEyes(r * 0.34, -r * 0.04, r * 0.17, '#ecfdf5');

        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, r * 0.12, r * 0.16, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 严格按正版三视图重绘目标「经典软陶奶蛙」
    drawClassicNaiwaTarget(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      const wobble = Math.sin(this.animTime * 4 + t.phase) * 0.035;
      ctx.rotate(wobble);
      const r = t.r;

      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.scale(side, 1);
        const legGrad = ctx.createLinearGradient(0, r * 0.68, 0, r * 1.15);
        legGrad.addColorStop(0, '#eeb530');
        legGrad.addColorStop(0.55, '#9d7939');
        legGrad.addColorStop(1, '#4e4337');
        ctx.fillStyle = legGrad;
        ctx.strokeStyle = '#5c4220';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(r * 0.26, r * 0.68);
        ctx.quadraticCurveTo(r * 0.44, r * 0.92, r * 0.5, r * 1.0);
        ctx.quadraticCurveTo(r * 0.78, r * 1.03, r * 0.8, r * 1.1);
        ctx.quadraticCurveTo(r * 0.52, r * 1.14, r * 0.28, r * 1.08);
        ctx.quadraticCurveTo(r * 0.18, r * 0.9, r * 0.16, r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.scale(side, 1);
        const armGrad = ctx.createLinearGradient(r * 0.6, -r * 0.1, r * 0.86, r * 0.78);
        armGrad.addColorStop(0, '#f7d04a');
        armGrad.addColorStop(0.68, '#e6ac2e');
        armGrad.addColorStop(0.86, '#6e5a3e');
        armGrad.addColorStop(1, '#3f352c');
        ctx.fillStyle = armGrad;
        ctx.strokeStyle = '#5c4220';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(r * 0.58, -r * 0.12);
        ctx.bezierCurveTo(r * 0.94, r * 0.08, r * 1.04, r * 0.44, r * 0.88, r * 0.78);
        ctx.quadraticCurveTo(r * 0.76, r * 0.86, r * 0.66, r * 0.72);
        ctx.bezierCurveTo(r * 0.62, r * 0.46, r * 0.58, r * 0.18, r * 0.52, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      const bodyGrad = ctx.createRadialGradient(-r * 0.24, -r * 0.66, 3, 0, r * 0.12, r * 1.38);
      bodyGrad.addColorStop(0, '#fff08a');
      bodyGrad.addColorStop(0.36, '#f8d452');
      bodyGrad.addColorStop(0.78, '#eeb431');
      bodyGrad.addColorStop(1, '#d4901c');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#6a4d22';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.18);
      ctx.bezierCurveTo(r * 0.38, -r * 1.18, r * 0.52, -r * 0.86, r * 0.58, -r * 0.48);
      ctx.bezierCurveTo(r * 0.68, -r * 0.12, r * 0.94, r * 0.16, r * 0.9, r * 0.56);
      ctx.bezierCurveTo(r * 0.86, r * 0.92, r * 0.46, r * 0.98, 0, r * 0.98);
      ctx.bezierCurveTo(-r * 0.46, r * 0.98, -r * 0.86, r * 0.92, -r * 0.9, r * 0.56);
      ctx.bezierCurveTo(-r * 0.94, r * 0.16, -r * 0.68, -r * 0.12, -r * 0.58, -r * 0.48);
      ctx.bezierCurveTo(-r * 0.52, -r * 0.86, -r * 0.38, -r * 1.18, 0, -r * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const bellyGrad = ctx.createRadialGradient(-r * 0.14, r * 0.14, 2, 0, r * 0.34, r * 0.72);
      bellyGrad.addColorStop(0, '#fffdf7');
      bellyGrad.addColorStop(0.68, '#fbf4e3');
      bellyGrad.addColorStop(1, '#e6d6b5');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.32, r * 0.68, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      const eyeY = -r * 0.82;
      [-r * 0.27, r * 0.27].forEach((ex) => {
        ctx.fillStyle = '#739448';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, r * 0.16, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#151915';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 0.3, r * 0.1, r * 0.115, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - r * 0.04, eyeY - r * 0.05, r * 0.045, 0, Math.PI * 2);
        ctx.fill();
      });

      if (t.scared > 0 || t.hp < t.maxHp * 0.65) {
        ctx.fillStyle = '#6b1d1d';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.56, r * 0.14, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#5d441b';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.19, -r * 0.59);
        ctx.quadraticCurveTo(0, -r * 0.53, r * 0.19, -r * 0.59);
        ctx.stroke();
      }

      if (t.hat === 'pot' || t.hat === 'helmet') {
        ctx.fillStyle = t.hat === 'pot' ? '#94a3b8' : '#4d7c0f';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 1.04, r * 0.48, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (t.hat === 'pot') {
          ctx.fillRect(r * 0.38, -r * 1.16, r * 0.36, 4.5);
        }
      } else if (t.hat === 'crown') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.36, -r * 1.08);
        ctx.lineTo(-r * 0.28, -r * 1.46);
        ctx.lineTo(-r * 0.08, -r * 1.22);
        ctx.lineTo(0, -r * 1.54);
        ctx.lineTo(r * 0.08, -r * 1.22);
        ctx.lineTo(r * 0.28, -r * 1.46);
        ctx.lineTo(r * 0.36, -r * 1.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (t.hat === 'acorn') {
        ctx.fillStyle = '#92400e';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 1.06, r * 0.42, Math.PI, 0);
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

      // 远景太阳柔光晕 + 云朵
      const sunHalo = ctx.createRadialGradient(1320, 118, 12, 1320, 118, 110);
      sunHalo.addColorStop(0, 'rgba(255, 252, 219, 0.92)');
      sunHalo.addColorStop(0.5, 'rgba(255, 244, 178, 0.3)');
      sunHalo.addColorStop(1, 'rgba(255, 244, 178, 0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(1320, 118, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      [[180, 120, 42], [220, 114, 34], [254, 122, 28], [560, 96, 48], [610, 98, 36], [520, 108, 30], [1020, 116, 52], [1072, 122, 36], [1420, 108, 46]].forEach(([x, y, r]) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 更远的青黛山脉层
      ctx.fillStyle = '#a7f3d0';
      ctx.beginPath();
      ctx.moveTo(-260, GROUND_Y);
      ctx.quadraticCurveTo(160, 400, 620, GROUND_Y);
      ctx.quadraticCurveTo(1060, 390, 1480, GROUND_Y);
      ctx.quadraticCurveTo(1760, 430, WORLD_W + 260, GROUND_Y);
      ctx.lineTo(WORLD_W + 260, WORLD_H + 100);
      ctx.lineTo(-260, WORLD_H + 100);
      ctx.closePath();
      ctx.fill();

      // 近景青翠山丘
      const hillGrad = ctx.createLinearGradient(0, 450, 0, GROUND_Y);
      hillGrad.addColorStop(0, '#86efac');
      hillGrad.addColorStop(1, '#4ade80');
      ctx.fillStyle = hillGrad;
      ctx.beginPath();
      ctx.moveTo(-200, GROUND_Y);
      ctx.quadraticCurveTo(280, 470, 760, GROUND_Y);
      ctx.quadraticCurveTo(1240, 460, WORLD_W + 200, GROUND_Y);
      ctx.lineTo(WORLD_W + 200, WORLD_H + 100);
      ctx.lineTo(-200, WORLD_H + 100);
      ctx.closePath();
      ctx.fill();

      // 草地主地面（多层草土渐变 + 小草簇 + 灌木）
      const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 260);
      groundGrad.addColorStop(0, '#65a30d');
      groundGrad.addColorStop(0.12, '#4d7c0f');
      groundGrad.addColorStop(0.55, '#3f6212');
      groundGrad.addColorStop(1, '#29420a');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(-300, GROUND_Y, WORLD_W + 600, 260);
      const turfGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 20);
      turfGrad.addColorStop(0, '#a3e635');
      turfGrad.addColorStop(1, '#65a30d');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(-300, GROUND_Y, WORLD_W + 600, 18);

      // 灌木与草芽点缀
      ctx.fillStyle = '#365314';
      for (let gx = -120; gx < WORLD_W + 180; gx += 130) {
        ctx.beginPath();
        ctx.arc(gx, GROUND_Y + 2, 16, Math.PI, 0);
        ctx.arc(gx + 16, GROUND_Y + 2, 11, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gx + 62, GROUND_Y + 2);
        ctx.lineTo(gx + 58, GROUND_Y - 8);
        ctx.moveTo(gx + 62, GROUND_Y + 2);
        ctx.lineTo(gx + 67, GROUND_Y - 7);
        ctx.stroke();
      }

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

      // 抛物线虚线预览（动态呼吸与蓄力张力反馈）
      if (this.dragging && hasReady) {
        const pullDx = SLING_X - this.pullX;
        const pullDy = SLING_Y - this.pullY;
        const pullRatio = Math.min(1, Math.hypot(pullDx, pullDy) / MAX_PULL);
        const vx = pullDx * LAUNCH_MULT;
        const vy = pullDy * LAUNCH_MULT;
        const phaseOffset = (this.animTime * 0.14) % 0.06;
        for (let k = 1; k <= 22; k++) {
          const t = k * 0.06 + phaseOffset;
          const px = this.pullX + vx * t;
          const py = this.pullY + vy * t + 0.5 * GRAVITY * t * t;
          if (py > GROUND_Y) break;
          const wave = Math.sin(this.animTime * 7.5 - k * 0.48);
          const dotAlpha = Math.max(0.28, Math.min(0.98, 0.72 + 0.22 * wave - k * 0.018));
          const baseR = Math.max(2.3, (6.0 + pullRatio * 1.1) - k * 0.16);
          const dotR = baseR * (0.9 + 0.14 * wave);
          ctx.fillStyle = pullRatio > 0.85
            ? 'rgba(254, 240, 138, ' + dotAlpha.toFixed(2) + ')'
            : 'rgba(255, 255, 255, ' + dotAlpha.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(px, py, dotR, 0, Math.PI * 2);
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

      // 建筑方块（软陶材质质感升级：木纹铆钉 / 冰面反光 / 石块倒角 / TNT 绑带）
      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.dead) continue;
        const m = MATS[b.mat];
        const hw = b.w * 0.5;
        const hh = b.h * 0.5;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);

        const matGrad = ctx.createLinearGradient(0, -hh, 0, hh);
        if (b.mat === 'wood') {
          matGrad.addColorStop(0, '#eab308');
          matGrad.addColorStop(0.18, '#c27b32');
          matGrad.addColorStop(1, '#854d0e');
        } else if (b.mat === 'ice') {
          matGrad.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
          matGrad.addColorStop(0.45, 'rgba(125, 211, 252, 0.84)');
          matGrad.addColorStop(1, 'rgba(56, 189, 248, 0.78)');
        } else if (b.mat === 'stone') {
          matGrad.addColorStop(0, '#cbd5e1');
          matGrad.addColorStop(0.4, '#94a3b8');
          matGrad.addColorStop(1, '#475569');
        } else if (b.mat === 'tnt') {
          matGrad.addColorStop(0, '#f87171');
          matGrad.addColorStop(0.45, '#dc2626');
          matGrad.addColorStop(1, '#991b1b');
        } else {
          matGrad.addColorStop(0, m.fill);
          matGrad.addColorStop(1, m.fill);
        }

        ctx.fillStyle = matGrad;
        ctx.strokeStyle = m.stroke;
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, -hw, -hh, b.w, b.h, 4);
        ctx.fill();
        ctx.stroke();

        // 顶部柔和内高光
        ctx.fillStyle = b.mat === 'ice' ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.2)';
        roundRectPath(ctx, -hw + 2.5, -hh + 2, b.w - 5, Math.min(5, b.h * 0.28), 2);
        ctx.fill();

        if (b.mat === 'wood') {
          // 木纹细线 + 铁铆钉
          ctx.strokeStyle = 'rgba(69, 26, 3, 0.28)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          if (b.w >= b.h) {
            ctx.moveTo(-hw + 8, -hh * 0.25); ctx.lineTo(hw - 8, -hh * 0.25);
            ctx.moveTo(-hw + 12, hh * 0.35); ctx.lineTo(hw - 10, hh * 0.35);
          } else {
            ctx.moveTo(-hw * 0.25, -hh + 8); ctx.lineTo(-hw * 0.25, hh - 8);
            ctx.moveTo(hw * 0.35, -hh + 12); ctx.lineTo(hw * 0.35, hh - 10);
          }
          ctx.stroke();
          ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
          const rx = Math.max(2, hw - 6), ry = Math.max(2, hh - 6);
          [[-rx, -ry], [rx, -ry], [-rx, ry], [rx, ry]].forEach(([nx, ny]) => {
            ctx.beginPath(); ctx.arc(nx, ny, 1.8, 0, Math.PI * 2); ctx.fill();
          });
        } else if (b.mat === 'ice') {
          // 冰块斜向反光带
          ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
          ctx.beginPath();
          ctx.moveTo(-hw + 4, hh - 4);
          ctx.lineTo(hw * 0.22, -hh + 4);
          ctx.lineTo(hw * 0.54, -hh + 4);
          ctx.lineTo(-hw + Math.min(b.w - 4, 18), hh - 4);
          ctx.closePath();
          ctx.fill();
        } else if (b.mat === 'tnt') {
          // TNT 木箍绑带
          ctx.fillStyle = 'rgba(69, 26, 3, 0.72)';
          ctx.fillRect(-hw + 1.5, -hh + 1.5, b.w - 3, 6);
          ctx.fillRect(-hw + 1.5, hh - 7.5, b.w - 3, 6);
        }

        if (b.mat === 'tnt') {
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TNT', 0, 1);
        } else {
          // 材质受损分级裂纹（轻伤 1 级 / 重伤 2 级交叉分叉）
          const hpRatio = b.hp / b.maxHp;
          if (hpRatio < 0.72) {
            ctx.strokeStyle = b.mat === 'ice' ? 'rgba(255,255,255,0.85)' : 'rgba(15,23,42,0.58)';
            ctx.lineCap = 'round';
            ctx.lineWidth = b.mat === 'stone' ? 2.2 : 1.7;
            ctx.beginPath();
            ctx.moveTo(-hw * 0.55, -hh * 0.42);
            ctx.lineTo(-hw * 0.08, -hh * 0.04);
            ctx.lineTo(hw * 0.42, hh * 0.36);
            ctx.stroke();

            if (hpRatio < 0.45) {
              ctx.strokeStyle = b.mat === 'ice' ? 'rgba(224,242,254,0.95)' : 'rgba(15,23,42,0.78)';
              ctx.lineWidth = b.mat === 'stone' ? 2.6 : 2.1;
              ctx.beginPath();
              ctx.moveTo(-hw * 0.08, -hh * 0.04);
              ctx.lineTo(hw * 0.52, -hh * 0.38);
              ctx.moveTo(-hw * 0.08, -hh * 0.04);
              ctx.lineTo(-hw * 0.46, hh * 0.48);
              ctx.moveTo(hw * 0.18, hh * 0.16);
              ctx.lineTo(hw * 0.04, hh * 0.62);
              ctx.stroke();
            }
          }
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
      if (document.hidden) {
        this.rafId = 0;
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
    new SlingshotGame();
  });
})();
