(() => {
  'use strict';

  const GAME_ID = 'naiwa-parking-jam';
  const MAX_HEARTS = 3;
  const MAX_PARTICLES = 180;
  const MAX_POPUPS = 32;

  // =========================================================
  // 10 个经 A* 数学验证 100% 可解的关卡配置
  // 1~5 关：6x6 网格；6~10 关：7x7 网格
  // 第 4 关起启用：外圈巡逻交警老奶奶奶蛙 + 步数限制
  // =========================================================
  const LEVELS = [
    {
      name: '阳光初体验',
      size: 6,
      optimalMoves: 5,
      star3Moves: 6,
      star2Moves: 9,
      maxMoves: 99,
      enforceMoveLimit: false,
      grandmas: [],
      exits: [
        { side: 'right', index: 1 },
        { side: 'right', index: 3 },
        { side: 'top', index: 3 },
        { side: 'bottom', index: 1 },
        { side: 'left', index: 5 }
      ],
      blocks: [],
      cars: [
        { id: 'c1', type: 'sports',   x: 1, y: 1, dir: 'H', len: 2, facing: 1 },
        { id: 'c2', type: 'police',   x: 3, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c3', type: 'bus',      x: 2, y: 3, dir: 'H', len: 3, facing: 1 },
        { id: 'c4', type: 'taxi',     x: 1, y: 2, dir: 'V', len: 2, facing: 1 },
        { id: 'c5', type: 'icecream', x: 2, y: 5, dir: 'H', len: 3, facing: -1 }
      ]
    },
    {
      name: '校车要出门',
      size: 6,
      optimalMoves: 6,
      star3Moves: 7,
      star2Moves: 10,
      maxMoves: 99,
      enforceMoveLimit: false,
      grandmas: [],
      exits: [
        { side: 'right', index: 1 },
        { side: 'right', index: 4 },
        { side: 'top', index: 4 },
        { side: 'bottom', index: 1 },
        { side: 'left', index: 2 },
        { side: 'bottom', index: 5 }
      ],
      blocks: [{ x: 0, y: 5, kind: 'cone' }],
      cars: [
        { id: 'c1', type: 'bus',      x: 1, y: 1, dir: 'H', len: 3, facing: 1 },
        { id: 'c2', type: 'police',   x: 4, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c3', type: 'sports',   x: 2, y: 2, dir: 'H', len: 2, facing: -1 },
        { id: 'c4', type: 'taxi',     x: 1, y: 2, dir: 'V', len: 2, facing: 1 },
        { id: 'c5', type: 'icecream', x: 1, y: 4, dir: 'H', len: 3, facing: 1 },
        { id: 'c6', type: 'sports',   x: 5, y: 3, dir: 'V', len: 2, facing: 1 }
      ]
    },
    {
      name: '冰淇淋快融化',
      size: 6,
      optimalMoves: 8,
      star3Moves: 9,
      star2Moves: 13,
      maxMoves: 99,
      enforceMoveLimit: false,
      grandmas: [],
      exits: [
        { side: 'left', index: 2 },
        { side: 'right', index: 0 },
        { side: 'right', index: 4 },
        { side: 'top', index: 1 },
        { side: 'top', index: 5 },
        { side: 'bottom', index: 3 },
        { side: 'bottom', index: 4 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'planter' },
        { x: 5, y: 5, kind: 'cone' }
      ],
      cars: [
        { id: 'c1', type: 'icecream', x: 2, y: 2, dir: 'H', len: 3, facing: -1 },
        { id: 'c2', type: 'police',   x: 1, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c3', type: 'sports',   x: 1, y: 0, dir: 'H', len: 2, facing: 1 },
        { id: 'c4', type: 'taxi',     x: 3, y: 0, dir: 'V', len: 2, facing: 1 },
        { id: 'c5', type: 'bus',      x: 1, y: 4, dir: 'H', len: 3, facing: 1 },
        { id: 'c6', type: 'sports',   x: 4, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c7', type: 'police',   x: 5, y: 1, dir: 'V', len: 2, facing: -1 }
      ]
    },
    {
      name: '交警奶奶巡逻',
      size: 6,
      optimalMoves: 8,
      star3Moves: 9,
      star2Moves: 12,
      maxMoves: 15,
      enforceMoveLimit: true,
      grandmas: [{ speed: 0.085, offset: 0.12 }],
      exits: [
        { side: 'right', index: 1 },
        { side: 'right', index: 3 },
        { side: 'left', index: 5 },
        { side: 'top', index: 3 },
        { side: 'top', index: 4 },
        { side: 'bottom', index: 0 },
        { side: 'top', index: 5 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'cone' },
        { x: 5, y: 5, kind: 'planter' }
      ],
      cars: [
        { id: 'c1', type: 'sports',   x: 1, y: 1, dir: 'H', len: 2, facing: 1 },
        { id: 'c2', type: 'police',   x: 4, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c3', type: 'bus',      x: 1, y: 3, dir: 'H', len: 3, facing: 1 },
        { id: 'c4', type: 'taxi',     x: 3, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c5', type: 'icecream', x: 0, y: 2, dir: 'V', len: 3, facing: 1 },
        { id: 'c6', type: 'sports',   x: 4, y: 2, dir: 'V', len: 2, facing: -1 },
        { id: 'c7', type: 'police',   x: 5, y: 2, dir: 'V', len: 2, facing: -1 },
        { id: 'c8', type: 'taxi',     x: 2, y: 5, dir: 'H', len: 2, facing: -1 }
      ]
    },
    {
      name: '早高峰大堵车',
      size: 6,
      optimalMoves: 9,
      star3Moves: 10,
      star2Moves: 13,
      maxMoves: 16,
      enforceMoveLimit: true,
      grandmas: [{ speed: 0.095, offset: 0.42 }],
      exits: [
        { side: 'top', index: 0 },
        { side: 'top', index: 1 },
        { side: 'top', index: 4 },
        { side: 'left', index: 0 },
        { side: 'right', index: 2 },
        { side: 'left', index: 3 },
        { side: 'left', index: 4 },
        { side: 'bottom', index: 2 },
        { side: 'bottom', index: 5 }
      ],
      blocks: [
        { x: 5, y: 0, kind: 'planter' },
        { x: 0, y: 5, kind: 'cone' }
      ],
      cars: [
        { id: 'c1', type: 'bus',      x: 1, y: 2, dir: 'H', len: 3, facing: 1 },
        { id: 'c2', type: 'police',   x: 4, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c3', type: 'icecream', x: 2, y: 3, dir: 'H', len: 3, facing: -1 },
        { id: 'c4', type: 'taxi',     x: 1, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c5', type: 'sports',   x: 2, y: 0, dir: 'H', len: 2, facing: -1 },
        { id: 'c6', type: 'sports',   x: 0, y: 2, dir: 'V', len: 2, facing: -1 },
        { id: 'c7', type: 'police',   x: 2, y: 4, dir: 'V', len: 2, facing: 1 },
        { id: 'c8', type: 'taxi',     x: 3, y: 4, dir: 'H', len: 2, facing: -1 },
        { id: 'c9', type: 'sports',   x: 5, y: 3, dir: 'V', len: 2, facing: 1 }
      ]
    },
    {
      name: '假日商场车库',
      size: 7,
      optimalMoves: 9,
      star3Moves: 10,
      star2Moves: 13,
      maxMoves: 16,
      enforceMoveLimit: true,
      grandmas: [{ speed: 0.10, offset: 0.18 }],
      exits: [
        { side: 'top', index: 3 },
        { side: 'top', index: 5 },
        { side: 'right', index: 2 },
        { side: 'right', index: 5 },
        { side: 'bottom', index: 2 },
        { side: 'bottom', index: 4 },
        { side: 'left', index: 4 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'planter' },
        { x: 6, y: 0, kind: 'cone' },
        { x: 3, y: 3, kind: 'cone' }
      ],
      cars: [
        { id: 'c1', type: 'bus',      x: 1, y: 2, dir: 'H', len: 3, facing: 1 },
        { id: 'c2', type: 'police',   x: 4, y: 1, dir: 'V', len: 2, facing: 1 },
        { id: 'c3', type: 'icecream', x: 3, y: 4, dir: 'H', len: 3, facing: -1 },
        { id: 'c4', type: 'taxi',     x: 2, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c5', type: 'sports',   x: 3, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c6', type: 'sports',   x: 0, y: 4, dir: 'H', len: 2, facing: -1 },
        { id: 'c7', type: 'bus',      x: 1, y: 5, dir: 'H', len: 3, facing: 1 },
        { id: 'c8', type: 'police',   x: 5, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c9', type: 'taxi',     x: 4, y: 5, dir: 'H', len: 2, facing: 1 }
      ]
    },
    {
      name: '双校车夹击',
      size: 7,
      optimalMoves: 10,
      star3Moves: 11,
      star2Moves: 14,
      maxMoves: 17,
      enforceMoveLimit: true,
      grandmas: [{ speed: 0.11, offset: 0.65 }],
      exits: [
        { side: 'top', index: 0 },
        { side: 'top', index: 1 },
        { side: 'top', index: 5 },
        { side: 'right', index: 1 },
        { side: 'right', index: 3 },
        { side: 'right', index: 5 },
        { side: 'bottom', index: 4 },
        { side: 'bottom', index: 6 },
        { side: 'left', index: 0 },
        { side: 'left', index: 4 }
      ],
      blocks: [
        { x: 6, y: 0, kind: 'planter' },
        { x: 0, y: 6, kind: 'planter' },
        { x: 3, y: 2, kind: 'cone' }
      ],
      cars: [
        { id: 'c1',  type: 'bus',      x: 2, y: 1, dir: 'H', len: 3, facing: 1 },
        { id: 'c2',  type: 'bus',      x: 1, y: 3, dir: 'H', len: 3, facing: 1 },
        { id: 'c3',  type: 'icecream', x: 3, y: 5, dir: 'H', len: 3, facing: 1 },
        { id: 'c4',  type: 'police',   x: 5, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c5',  type: 'taxi',     x: 4, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c6',  type: 'sports',   x: 1, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c7',  type: 'sports',   x: 0, y: 2, dir: 'V', len: 2, facing: -1 },
        { id: 'c8',  type: 'taxi',     x: 2, y: 0, dir: 'H', len: 2, facing: -1 },
        { id: 'c9',  type: 'sports',   x: 1, y: 4, dir: 'H', len: 2, facing: -1 },
        { id: 'c10', type: 'police',   x: 6, y: 3, dir: 'V', len: 2, facing: 1 }
      ]
    },
    {
      name: '双奶奶严查',
      size: 7,
      optimalMoves: 10,
      star3Moves: 11,
      star2Moves: 14,
      maxMoves: 17,
      enforceMoveLimit: true,
      grandmas: [
        { speed: 0.095, offset: 0.08 },
        { speed: -0.085, offset: 0.58 }
      ],
      exits: [
        { side: 'top', index: 2 },
        { side: 'top', index: 4 },
        { side: 'right', index: 0 },
        { side: 'right', index: 2 },
        { side: 'right', index: 6 },
        { side: 'bottom', index: 1 },
        { side: 'bottom', index: 5 },
        { side: 'left', index: 3 },
        { side: 'left', index: 5 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'cone' },
        { x: 3, y: 3, kind: 'planter' },
        { x: 6, y: 4, kind: 'cone' }
      ],
      cars: [
        { id: 'c1',  type: 'sports',   x: 2, y: 0, dir: 'H', len: 2, facing: 1 },
        { id: 'c2',  type: 'police',   x: 4, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c3',  type: 'bus',      x: 1, y: 2, dir: 'H', len: 3, facing: 1 },
        { id: 'c4',  type: 'taxi',     x: 2, y: 3, dir: 'V', len: 2, facing: -1 },
        { id: 'c5',  type: 'icecream', x: 4, y: 2, dir: 'H', len: 3, facing: 1 },
        { id: 'c6',  type: 'sports',   x: 0, y: 3, dir: 'H', len: 2, facing: -1 },
        { id: 'c7',  type: 'police',   x: 1, y: 4, dir: 'V', len: 2, facing: 1 },
        { id: 'c8',  type: 'taxi',     x: 5, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c9',  type: 'bus',      x: 2, y: 5, dir: 'H', len: 3, facing: -1 },
        { id: 'c10', type: 'icecream', x: 3, y: 6, dir: 'H', len: 3, facing: 1 }
      ]
    },
    {
      name: '立交迷阵',
      size: 7,
      optimalMoves: 11,
      star3Moves: 12,
      star2Moves: 15,
      maxMoves: 18,
      enforceMoveLimit: true,
      grandmas: [
        { speed: 0.105, offset: 0.22 },
        { speed: -0.095, offset: 0.72 }
      ],
      exits: [
        { side: 'top', index: 1 },
        { side: 'top', index: 5 },
        { side: 'top', index: 6 },
        { side: 'right', index: 1 },
        { side: 'right', index: 4 },
        { side: 'bottom', index: 2 },
        { side: 'bottom', index: 4 },
        { side: 'left', index: 2 },
        { side: 'left', index: 5 },
        { side: 'left', index: 6 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'planter' },
        { x: 4, y: 0, kind: 'cone' },
        { x: 3, y: 3, kind: 'cone' },
        { x: 6, y: 6, kind: 'planter' }
      ],
      cars: [
        { id: 'c1',  type: 'sports',   x: 1, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c2',  type: 'bus',      x: 2, y: 1, dir: 'H', len: 3, facing: 1 },
        { id: 'c3',  type: 'police',   x: 6, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c4',  type: 'icecream', x: 0, y: 2, dir: 'H', len: 3, facing: -1 },
        { id: 'c5',  type: 'taxi',     x: 5, y: 1, dir: 'V', len: 2, facing: -1 },
        { id: 'c6',  type: 'sports',   x: 2, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c7',  type: 'police',   x: 4, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c8',  type: 'sports',   x: 5, y: 4, dir: 'H', len: 2, facing: 1 },
        { id: 'c9',  type: 'bus',      x: 0, y: 5, dir: 'H', len: 3, facing: -1 },
        { id: 'c10', type: 'taxi',     x: 4, y: 5, dir: 'H', len: 2, facing: -1 },
        { id: 'c11', type: 'icecream', x: 1, y: 6, dir: 'H', len: 3, facing: -1 }
      ]
    },
    {
      name: '车王终极出库',
      size: 7,
      optimalMoves: 12,
      star3Moves: 13,
      star2Moves: 16,
      maxMoves: 19,
      enforceMoveLimit: true,
      grandmas: [
        { speed: 0.115, offset: 0.05 },
        { speed: -0.105, offset: 0.55 }
      ],
      exits: [
        { side: 'top', index: 1 },
        { side: 'top', index: 3 },
        { side: 'top', index: 5 },
        { side: 'right', index: 0 },
        { side: 'right', index: 2 },
        { side: 'right', index: 4 },
        { side: 'bottom', index: 2 },
        { side: 'bottom', index: 4 },
        { side: 'bottom', index: 6 },
        { side: 'left', index: 1 },
        { side: 'left', index: 3 },
        { side: 'left', index: 6 }
      ],
      blocks: [
        { x: 0, y: 0, kind: 'planter' },
        { x: 6, y: 1, kind: 'cone' },
        { x: 3, y: 3, kind: 'cone' },
        { x: 0, y: 5, kind: 'planter' }
      ],
      cars: [
        { id: 'c1',  type: 'sports',   x: 1, y: 0, dir: 'H', len: 2, facing: 1 },
        { id: 'c2',  type: 'police',   x: 3, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c3',  type: 'taxi',     x: 5, y: 0, dir: 'V', len: 2, facing: -1 },
        { id: 'c4',  type: 'bus',      x: 0, y: 1, dir: 'H', len: 3, facing: -1 },
        { id: 'c5',  type: 'icecream', x: 2, y: 2, dir: 'H', len: 3, facing: 1 },
        { id: 'c6',  type: 'sports',   x: 1, y: 2, dir: 'V', len: 2, facing: -1 },
        { id: 'c7',  type: 'police',   x: 6, y: 2, dir: 'V', len: 2, facing: 1 },
        { id: 'c8',  type: 'taxi',     x: 4, y: 3, dir: 'V', len: 2, facing: 1 },
        { id: 'c9',  type: 'bus',      x: 1, y: 4, dir: 'H', len: 3, facing: 1 },
        { id: 'c10', type: 'sports',   x: 5, y: 4, dir: 'H', len: 2, facing: 1 },
        { id: 'c11', type: 'taxi',     x: 2, y: 5, dir: 'V', len: 2, facing: 1 },
        { id: 'c12', type: 'icecream', x: 3, y: 6, dir: 'H', len: 3, facing: -1 }
      ]
    }
  ];

  // =========================================================
  // HUD 预览与实际评星共用的唯一星级判定函数
  // =========================================================
  function calcStarsForMoves(lv, moves) {
    if (moves <= lv.star3Moves) return 3;
    if (moves <= lv.star2Moves) return 2;
    return 1;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrap01(t) {
    let r = t % 1;
    if (r < 0) r += 1;
    return r;
  }

  function circDist01(a, b) {
    const d = Math.abs(wrap01(a) - wrap01(b));
    return Math.min(d, 1 - d);
  }

  // =========================================================
  // Web Audio 合成音效器（零外部音频依赖）
  // =========================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playSlide() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }

    playHorn(carType) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Q弹撞击闷响
      const thud = ctx.createOscillator();
      const thudG = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(155, now);
      thud.frequency.exponentialRampToValueAtTime(58, now + 0.14);
      thudG.gain.setValueAtTime(0.22, now);
      thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      thud.connect(thudG);
      thudG.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.16);

      // 不同奶蛙车型专属喇叭声
      const map = {
        sports:   [560, 660, 'sawtooth'],
        police:   [680, 520, 'square'],
        taxi:     [440, 440, 'sawtooth'],
        bus:      [240, 220, 'sawtooth'],
        icecream: [740, 880, 'triangle']
      };
      const [f1, f2, wave] = map[carType] || [420, 420, 'sawtooth'];

      [0.02, 0.13].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(idx === 0 ? f1 : f2, now + delay);
        gain.gain.setValueAtTime(0.085, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.095);
      });
    }

    playGrandmaWhistle() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2450, now);
      osc.frequency.linearRampToValueAtTime(2150, now + 0.34);
      lfo.frequency.setValueAtTime(28, now);
      lfoGain.gain.setValueAtTime(120, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 0.36);
      osc.stop(now + 0.37);
    }

    playExit() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        gain.gain.setValueAtTime(0.11, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.19);
      });
    }

    playWin() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        gain.gain.setValueAtTime(0.14, now + i * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.34);
      });
    }

    playFail() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392, 349.23, 311.13, 261.63];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.075, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.24);
      });
    }
  }

  // =========================================================
  // 主游戏引擎
  // =========================================================
  class ParkingJamGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.dom = {
        hudLevel: document.getElementById('hudLevel'),
        hudScore: document.getElementById('hudScore'),
        hudStars: document.getElementById('hudStars'),
        hudMovesLabel: document.getElementById('hudMovesLabel'),
        hudMoves: document.getElementById('hudMoves'),
        hudStarPreview: document.getElementById('hudStarPreview'),
        hudThresholds: document.getElementById('hudThresholds'),
        heartsPill: document.getElementById('heartsPill'),
        hudHearts: document.getElementById('hudHearts'),
        tipBar: document.getElementById('tipBar'),

        btnLevelSelect: document.getElementById('btnLevelSelect'),
        btnRetryLv: document.getElementById('btnRetryLv'),
        btnSettle: document.getElementById('btnSettle'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnPause: document.getElementById('btnPause'),
        btnMute: document.getElementById('btnMute'),

        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRetry: document.getElementById('btnPauseRetry'),

        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),

        levelModal: document.getElementById('levelModal'),
        levelGrid: document.getElementById('levelGrid'),
        btnCloseLevels: document.getElementById('btnCloseLevels'),

        resultModal: document.getElementById('resultModal'),
        resBadge: document.getElementById('resBadge'),
        resTitle: document.getElementById('resTitle'),
        resStars: document.getElementById('resStars'),
        resSub: document.getElementById('resSub'),
        resCell1Label: document.getElementById('resCell1Label'),
        resLvScore: document.getElementById('resLvScore'),
        resScore: document.getElementById('resScore'),
        resCleared: document.getElementById('resCleared'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnNext: document.getElementById('btnNext'),
        btnResRetry: document.getElementById('btnResRetry'),
        btnReplayAll: document.getElementById('btnReplayAll'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      // 进度与计分（每关独立存档，重玩严格回滚防刷分）
      this.levelIdx = 0;
      this.unlockedLevel = 0;
      this.levelScores = new Array(LEVELS.length).fill(0);
      this.levelStars = new Array(LEVELS.length).fill(0);
      this.levelCarsOut = new Array(LEVELS.length).fill(0);
      this.currentLevelTempScore = 0;
      this.currentLevelCarsOut = 0;
      this.lastSubmittedScore = 0;

      // 当前关卡运行时状态
      this.phase = 'start'; // 'start' | 'playing' | 'won' | 'lost'
      this.resultModalMode = null; // 'won' | 'lost' | 'settle'
      this.loseReason = '';
      this.moves = 0;
      this.hearts = MAX_HEARTS;
      this.cars = [];
      this.exitingCars = [];
      this.grandmas = [];
      this.particles = [];
      this.popups = [];
      this.time = 0;
      this.paused = false;
      this.rafId = null;

      // 拖拽与触控状态
      this.drag = null;

      // 布局几何（随窗口自适应）
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.layout = {
        cell: 64,
        boardX: 100,
        boardY: 100,
        boardSize: 384,
        roadPad: 56
      };

      this.loop = this.loop.bind(this);
      this.bindEvents();
      this.resize();
      this.loadLevel(0, false);
      this.lastFrame = performance.now();
      this.startLoop();
    }

    startLoop() {
      if (this.rafId !== null || document.hidden || this.paused) return;
      this.lastFrame = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    canPause() {
      return (
        this.phase === 'playing' &&
        this.dom.startModal.classList.contains('hidden') &&
        this.dom.resultModal.classList.contains('hidden') &&
        this.dom.levelModal.classList.contains('hidden')
      );
    }

    setPaused(flag) {
      const next = !!flag;
      if (next && !this.canPause()) return;
      if (this.paused === next) {
        if (next) this.stopLoop();
        return;
      }
      this.paused = next;
      if (this.paused) {
        this.clearDragState();
        this.stopLoop();
        if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '▶';
        this.render();
      } else {
        if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
        if (this.dom.btnPause) this.dom.btnPause.textContent = '⏸';
        this.lastFrame = performance.now();
        this.startLoop();
      }
    }

    togglePause() {
      this.setPaused(!this.paused);
    }

    getCurrentLevel() {
      return LEVELS[this.levelIdx];
    }

    getTotalScore() {
      let sum = this.currentLevelTempScore;
      for (let i = 0; i < this.levelScores.length; i++) sum += this.levelScores[i];
      return sum;
    }

    getTotalStars() {
      let sum = 0;
      for (let i = 0; i < this.levelStars.length; i++) sum += this.levelStars[i];
      return sum;
    }

    getClearedCount() {
      let cnt = 0;
      for (let i = 0; i < this.levelStars.length; i++) {
        if (this.levelStars[i] > 0) cnt++;
      }
      return cnt;
    }

    getTotalCarsOut() {
      let sum = this.currentLevelCarsOut;
      for (let i = 0; i < this.levelCarsOut.length; i++) sum += this.levelCarsOut[i];
      return sum;
    }

    // =========================================================
    // 关卡加载与严格防刷分回滚
    // =========================================================
    loadLevel(idx, rollbackCurrent = false) {
      this.levelIdx = clamp(idx, 0, LEVELS.length - 1);
      if (rollbackCurrent) {
        // 严格回滚本关已记录分数、星数与出库车辆数，彻底防止刷分
        this.levelScores[this.levelIdx] = 0;
        this.levelStars[this.levelIdx] = 0;
        this.levelCarsOut[this.levelIdx] = 0;
      }
      this.currentLevelTempScore = 0;
      this.currentLevelCarsOut = 0;

      const lv = this.getCurrentLevel();
      this.moves = 0;
      this.hearts = MAX_HEARTS;
      this.loseReason = '';
      this.exitingCars = [];
      this.particles = [];
      this.popups = [];
      this.clearDragState();

      this.cars = lv.cars.map(c => ({
        id: c.id,
        type: c.type,
        x: c.x,
        y: c.y,
        renderX: c.x,
        renderY: c.y,
        dir: c.dir,
        len: c.len,
        facing: c.facing || 1,
        exited: false,
        bumpTimer: 0,
        bumpAxisX: 0,
        bumpAxisY: 0,
        sadTimer: 0,
        happyTimer: 0
      }));

      this.grandmas = (lv.grandmas || []).map((g, i) => ({
        t: wrap01(g.offset || 0),
        speed: g.speed,
        scoldTimer: 0,
        scoldText: '',
        idx: i
      }));

      if (this.phase !== 'start') {
        this.phase = 'playing';
      }

      this.computeLayout();
      this.updateHUD();
      this.updateTipBar();
    }

    retryCurrentLevel() {
      this.setPaused(false);
      this.closeResultModal();
      this.dom.levelModal.classList.add('hidden');
      this.phase = 'playing';
      this.loadLevel(this.levelIdx, true);
      this.addPopup(this.viewW * 0.5, this.layout.boardY - 22, '本关已重置（旧分已回滚）', '#FDE68A');
      this.startLoop();
    }

    restartAllLevels() {
      this.setPaused(false);
      this.levelScores.fill(0);
      this.levelStars.fill(0);
      this.levelCarsOut.fill(0);
      this.currentLevelTempScore = 0;
      this.currentLevelCarsOut = 0;
      this.unlockedLevel = 0;
      this.closeResultModal();
      this.phase = 'playing';
      this.loadLevel(0, true);
      this.startLoop();
    }

    // =========================================================
    // 窗口自适应与布局计算
    // =========================================================
    resize() {
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
      this.computeLayout();
      if (this.paused || this.rafId === null) {
        this.render();
      }
    }

    computeLayout() {
      const lv = this.getCurrentLevel();
      const S = lv.size;
      const topSafe = this.viewW <= 820 ? 94 : 74;
      const botSafe = 58;
      const sideSafe = this.viewW <= 600 ? 14 : 28;
      const availW = Math.max(240, this.viewW - sideSafe * 2);
      const availH = Math.max(240, this.viewH - topSafe - botSafe);
      // 预留外圈马路空间（约 1.85 格宽度，两侧各 0.925 格）
      const cell = Math.floor(Math.min(availW, availH) / (S + 2.05));
      const boardSize = cell * S;
      const roadPad = Math.max(36, Math.round(cell * 0.88));
      const boardX = Math.round((this.viewW - boardSize) * 0.5);
      const boardY = Math.round(topSafe + (availH - boardSize) * 0.5);

      this.layout = { cell, boardX, boardY, boardSize, roadPad };
    }

    // =========================================================
    // 外圈环路参数化（t ∈ [0, 1) 顺时针环绕停车场）
    // 0.00~0.25 顶边左->右；0.25~0.50 右边上->下；
    // 0.50~0.75 底边右->左；0.75~1.00 左边下->上
    // =========================================================
    getPerimeterPoint(t) {
      const { boardX, boardY, boardSize, roadPad } = this.layout;
      const rPad = roadPad * 0.54;
      const x0 = boardX - rPad;
      const y0 = boardY - rPad;
      const x1 = boardX + boardSize + rPad;
      const y1 = boardY + boardSize + rPad;
      const w = x1 - x0;
      const h = y1 - y0;
      const u = wrap01(t) * 4;
      if (u < 1) {
        return { x: x0 + u * w, y: y0, angle: 0 };
      } else if (u < 2) {
        return { x: x1, y: y0 + (u - 1) * h, angle: Math.PI * 0.5 };
      } else if (u < 3) {
        return { x: x1 - (u - 2) * w, y: y1, angle: Math.PI };
      } else {
        return { x: x0, y: y1 - (u - 3) * h, angle: -Math.PI * 0.5 };
      }
    }

    getExitPerimeterT(side, index) {
      const lv = this.getCurrentLevel();
      const S = lv.size;
      const { boardSize, roadPad } = this.layout;
      const rPad = roadPad * 0.54;
      const totalSpan = boardSize + rPad * 2;
      const offsetFromStart = rPad + (index + 0.5) * (boardSize / S);
      const frac = offsetFromStart / totalSpan;
      if (side === 'top') return 0.0 + frac * 0.25;
      if (side === 'right') return 0.25 + frac * 0.25;
      if (side === 'bottom') return 0.50 + (1 - frac) * 0.25;
      return 0.75 + (1 - frac) * 0.25;
    }

    // =========================================================
    // 碰撞与滑动范围查询
    // =========================================================
    hasExit(side, index) {
      const lv = this.getCurrentLevel();
      return lv.exits.some(e => e.side === side && e.index === index);
    }

    buildOccupancyGrid(ignoreCarId) {
      const lv = this.getCurrentLevel();
      const S = lv.size;
      const grid = Array.from({ length: S }, () => new Array(S).fill(null));
      for (const b of lv.blocks) {
        grid[b.y][b.x] = { kind: 'block', obj: b };
      }
      for (const c of this.cars) {
        if (c.exited || c.id === ignoreCarId) continue;
        for (let k = 0; k < c.len; k++) {
          const cx = c.x + (c.dir === 'H' ? k : 0);
          const cy = c.y + (c.dir === 'V' ? k : 0);
          if (cx >= 0 && cx < S && cy >= 0 && cy < S) {
            grid[cy][cx] = { kind: 'car', obj: c };
          }
        }
      }
      return grid;
    }

    getSlideBounds(car) {
      const lv = this.getCurrentLevel();
      const S = lv.size;
      const grid = this.buildOccupancyGrid(car.id);
      const pos = car.dir === 'H' ? car.x : car.y;

      let minPos = pos;
      let negBlocker = null;
      let canExitNeg = false;
      for (let p = pos - 1; p >= 0; p--) {
        const cellObj = car.dir === 'H' ? grid[car.y][p] : grid[p][car.x];
        if (cellObj) {
          negBlocker = cellObj;
          break;
        }
        minPos = p;
      }
      if (!negBlocker && minPos === 0) {
        const side = car.dir === 'H' ? 'left' : 'top';
        const idx = car.dir === 'H' ? car.y : car.x;
        if (this.hasExit(side, idx)) canExitNeg = true;
      }

      let maxPos = pos;
      let posBlocker = null;
      let canExitPos = false;
      for (let p = pos + 1; p + car.len - 1 < S; p++) {
        const tail = p + car.len - 1;
        const cellObj = car.dir === 'H' ? grid[car.y][tail] : grid[tail][car.x];
        if (cellObj) {
          posBlocker = cellObj;
          break;
        }
        maxPos = p;
      }
      if (!posBlocker && maxPos + car.len === S) {
        const side = car.dir === 'H' ? 'right' : 'bottom';
        const idx = car.dir === 'H' ? car.y : car.x;
        if (this.hasExit(side, idx)) canExitPos = true;
      }

      return { minPos, maxPos, canExitNeg, canExitPos, negBlocker, posBlocker };
    }

    // =========================================================
    // 撞车 Q 弹反馈 & 交警奶奶检测
    // =========================================================
    triggerBump(car, axisDir, blocker) {
      car.bumpTimer = 0.32;
      car.sadTimer = 0.9;
      car.bumpAxisX = car.dir === 'H' ? axisDir : 0;
      car.bumpAxisY = car.dir === 'V' ? axisDir : 0;
      this.sfx.playHorn(car.type);

      if (blocker && blocker.kind === 'car' && blocker.obj) {
        const other = blocker.obj;
        other.bumpTimer = 0.28;
        other.sadTimer = 0.85;
        other.bumpAxisX = car.dir === 'H' ? axisDir * 0.65 : 0;
        other.bumpAxisY = car.dir === 'V' ? axisDir * 0.65 : 0;
      }

      // 撞击星花粒子
      const { boardX, boardY, cell } = this.layout;
      const hx = boardX + (car.renderX + (car.dir === 'H' ? (axisDir > 0 ? car.len : 0) : 0.5)) * cell;
      const hy = boardY + (car.renderY + (car.dir === 'V' ? (axisDir > 0 ? car.len : 0) : 0.5)) * cell;
      this.spawnBurst(hx, hy, '#FDE047', 8);
      this.addPopup(hx, hy - 14, '嘀嘀！堵住啦', '#FCA5A5');
    }

    checkGrandmaCollision(side, index) {
      if (this.grandmas.length === 0) return null;
      const exitT = this.getExitPerimeterT(side, index);
      // 约半格到 0.9 格范围的碰撞窗口
      const dangerArc = 0.042;
      for (const g of this.grandmas) {
        if (circDist01(g.t, exitT) < dangerArc) {
          return g;
        }
      }
      return null;
    }

    attemptExitCar(car, exitSide) {
      const index = car.dir === 'H' ? car.y : car.x;
      const hitGrandma = this.checkGrandmaCollision(exitSide, index);

      // 本次操作计为 1 步
      this.moves += 1;

      if (hitGrandma) {
        // 撞到巡逻交警奶奶！扣心、弹回、吹哨挨骂
        this.hearts = Math.max(0, this.hearts - 1);
        hitGrandma.scoldTimer = 1.45;
        const phrases = ['慢点开呀！', '注意看路！', '差点撞到奶奶啦！'];
        hitGrandma.scoldText = phrases[Math.floor(Math.random() * phrases.length)];
        this.sfx.playGrandmaWhistle();
        this.sfx.playHorn(car.type);

        const axisDir = (exitSide === 'right' || exitSide === 'bottom') ? 1 : -1;
        car.bumpTimer = 0.42;
        car.sadTimer = 1.35;
        car.bumpAxisX = car.dir === 'H' ? axisDir : 0;
        car.bumpAxisY = car.dir === 'V' ? axisDir : 0;
        car.renderX = car.x;
        car.renderY = car.y;

        const pt = this.getPerimeterPoint(hitGrandma.t);
        this.spawnBurst(pt.x, pt.y, '#F87171', 14);
        this.addPopup(pt.x, pt.y - 28, '👵 ' + hitGrandma.scoldText + ' -1❤️', '#FCA5A5');

        this.updateHUD();
        if (this.hearts <= 0) {
          this.failLevel('grandma');
        } else {
          this.checkMoveLimitFail();
        }
        return;
      }

      // 安全出库！
      car.exited = true;
      car.happyTimer = 1.2;
      this.currentLevelCarsOut += 1;
      this.currentLevelTempScore += 80;
      this.sfx.playExit();

      // 计算沿出口滑入外圈马路并顺时针驶离的路径
      const { boardX, boardY, cell } = this.layout;
      const startX = boardX + (car.renderX + (car.dir === 'H' ? car.len * 0.5 : 0.5)) * cell;
      const startY = boardY + (car.renderY + (car.dir === 'V' ? car.len * 0.5 : 0.5)) * cell;
      const exitT = this.getExitPerimeterT(exitSide, index);
      const mergePt = this.getPerimeterPoint(exitT);

      const exitAngle =
        exitSide === 'right' ? 0 :
        exitSide === 'bottom' ? Math.PI * 0.5 :
        exitSide === 'left' ? Math.PI : -Math.PI * 0.5;

      this.exitingCars.push({
        car,
        stage: 'merge', // 'merge' -> 'cruise'
        x: startX,
        y: startY,
        targetX: mergePt.x,
        targetY: mergePt.y,
        angle: exitAngle,
        t: exitT,
        cruiseDist: 0,
        alpha: 1
      });

      this.spawnBurst(mergePt.x, mergePt.y, '#4ADE80', 14);
      this.addPopup(mergePt.x, mergePt.y - 16, '出库 +80', '#4ADE80');

      this.updateHUD();

      // 检查是否清空全部车辆
      const remaining = this.cars.filter(c => !c.exited).length;
      if (remaining === 0) {
        this.completeLevel();
      } else {
        this.checkMoveLimitFail();
      }
    }

    commitSlide(car, newPos) {
      const oldPos = car.dir === 'H' ? car.x : car.y;
      if (newPos === oldPos) {
        car.renderX = car.x;
        car.renderY = car.y;
        return false;
      }
      if (car.dir === 'H') {
        car.x = newPos;
        car.renderX = newPos;
      } else {
        car.y = newPos;
        car.renderY = newPos;
      }
      this.moves += 1;
      this.sfx.playSlide();
      this.updateHUD();
      this.checkMoveLimitFail();
      return true;
    }

    checkMoveLimitFail() {
      const lv = this.getCurrentLevel();
      if (!lv.enforceMoveLimit) return;
      const remaining = this.cars.filter(c => !c.exited).length;
      if (remaining > 0 && this.moves >= lv.maxMoves) {
        this.failLevel('moves');
      }
    }

    // =========================================================
    // 过关 / 失败 / 结算
    // =========================================================
    completeLevel() {
      this.phase = 'won';
      this.clearDragState();
      const lv = this.getCurrentLevel();
      const stars = calcStarsForMoves(lv, this.moves);

      const baseScore = 1300 + this.levelIdx * 120;
      const carsScore = lv.cars.length * 80;
      const starBonus = stars === 3 ? 600 : (stars === 2 ? 300 : 100);
      const effBonus = Math.min(240, Math.max(0, lv.star2Moves - this.moves) * 30);
      const heartBonus = lv.enforceMoveLimit ? this.hearts * 40 : 0;
      const lvTotal = baseScore + carsScore + starBonus + effBonus + heartBonus;

      this.currentLevelTempScore = 0;
      this.currentLevelCarsOut = 0;
      this.levelScores[this.levelIdx] = lvTotal;
      this.levelStars[this.levelIdx] = stars;
      this.levelCarsOut[this.levelIdx] = lv.cars.length;

      if (this.levelIdx + 1 > this.unlockedLevel && this.levelIdx + 1 < LEVELS.length) {
        this.unlockedLevel = this.levelIdx + 1;
      }

      this.sfx.playWin();
      this.spawnBurst(this.viewW * 0.5, this.viewH * 0.45, '#FFD43B', 28);
      this.spawnBurst(this.viewW * 0.5, this.viewH * 0.45, '#4ADE80', 22);
      this.updateHUD();

      setTimeout(() => {
        if (this.phase === 'won') {
          this.showResultModal('won', 0);
        }
      }, 520);
    }

    failLevel(reason) {
      this.phase = 'lost';
      this.loseReason = reason;
      this.clearDragState();
      this.sfx.playFail();
      this.updateHUD();
      setTimeout(() => {
        if (this.phase === 'lost') {
          this.showResultModal('lost', 0);
        }
      }, 360);
    }

    submitScoreToStore() {
      const totalScore = this.getTotalScore();
      if (totalScore <= 0) return 0;
      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (!submitFn) return 0;
      try {
        const res = submitFn.call(store, GAME_ID, totalScore, {
          cleared: this.getClearedCount(),
          stars: this.getTotalStars(),
          carsOut: this.getTotalCarsOut()
        });
        this.lastSubmittedScore = totalScore;
        return res && res.coins && res.coins.earned ? res.coins.earned : 0;
      } catch (_) {
        return 0;
      }
    }

    manualSettle() {
      if (this.phase === 'start') return;
      const totalScore = this.getTotalScore();
      if (totalScore <= 0) {
        this.addPopup(this.viewW * 0.5, this.layout.boardY - 18, '先送出几台车蛙或通关后再结算哦！', '#FDE047');
        return;
      }
      this.clearDragState();
      const earned = totalScore > this.lastSubmittedScore ? this.submitScoreToStore() : 0;
      this.showResultModal('settle', earned);
    }

    showResultModal(mode, forcedEarned) {
      this.resultModalMode = mode;
      const lv = this.getCurrentLevel();
      const totalScore = this.getTotalScore();
      const cleared = this.getClearedCount();
      const carsOut = this.getTotalCarsOut();
      const lvScore = this.levelScores[this.levelIdx];
      const lvStars = this.levelStars[this.levelIdx];

      let earned = forcedEarned || 0;
      this.dom.resCell1Label.textContent = '本关得分';

      if (mode === 'won') {
        const isAllClear = this.levelIdx + 1 >= LEVELS.length;
        this.dom.resBadge.textContent = isAllClear ? '👑 10 关全部清空！' : `第 ${this.levelIdx + 1} 关出库成功！`;
        this.dom.resTitle.textContent = isAllClear
          ? '奶蛙车神大满贯！'
          : `【${lv.name}】丝滑清空！`;
        this.dom.resStars.textContent = '⭐'.repeat(lvStars) + '☆'.repeat(3 - lvStars);
        this.dom.resSub.textContent = `共用 ${this.moves} 步清空全部 ${lv.cars.length} 台奶蛙车！` +
          (lvStars === 3 ? '完美解套，三星到手！' : `（3★ 需 ≤${lv.star3Moves} 步）`);
        this.dom.resLvScore.textContent = String(lvScore);
        this.dom.btnNext.textContent = isAllClear ? '🏁 再来一轮' : '▶ 下一关';
        this.dom.btnNext.style.display = '';
        this.dom.btnResRetry.style.display = '';
        this.dom.btnReplayAll.style.display = isAllClear ? 'none' : '';

        if (isAllClear) {
          earned = this.submitScoreToStore();
        }
      } else if (mode === 'lost') {
        this.dom.resBadge.textContent = '挪车失败';
        this.dom.resStars.textContent = '☆☆☆';
        this.dom.resLvScore.textContent = String(this.currentLevelTempScore);
        if (this.loseReason === 'grandma') {
          this.dom.resTitle.textContent = '交警老奶奶生气啦！';
          this.dom.resSub.textContent = '外圈巡逻的交警奶奶被吓到 3 次啦，等她走过出口再开出去吧！';
        } else {
          this.dom.resTitle.textContent = '步数耗尽啦！';
          this.dom.resSub.textContent = `本关限步 ${lv.maxMoves} 步，先观察被卡住的长车，规划好顺序再试一次！`;
        }
        this.dom.btnNext.style.display = 'none';
        this.dom.btnResRetry.style.display = '';
        this.dom.btnReplayAll.style.display = '';
      } else {
        // 主动结算：点击“继续当前关卡”只关闭弹窗，绝不重置当前关！
        this.dom.resBadge.textContent = '🪙 主动结算完成';
        this.dom.resTitle.textContent = '当前战绩已计入排行榜！';
        this.dom.resStars.textContent = `总星数 ${this.getTotalStars()} ★`;
        this.dom.resSub.textContent = '你可以继续当前关卡冲刺更高分，或随时查看排行榜。';
        this.dom.resCell1Label.textContent = '累计出库';
        this.dom.resLvScore.textContent = `${carsOut} 辆`;
        this.dom.btnNext.textContent = '▶ 继续当前关卡';
        this.dom.btnNext.style.display = '';
        this.dom.btnResRetry.style.display = 'none';
        this.dom.btnReplayAll.style.display = '';
      }

      this.dom.resScore.textContent = String(totalScore);
      this.dom.resCleared.textContent = `${cleared} / ${LEVELS.length}`;

      if (earned > 0) {
        this.dom.naigaiBanner.textContent = `🪙 本局获得 +${earned} 奶盖币`;
        this.dom.naigaiBanner.classList.remove('hidden');
      } else if (mode === 'settle') {
        this.dom.naigaiBanner.textContent = '🪙 本局当前分数已同步，继续通关可赢更多奶盖币！';
        this.dom.naigaiBanner.classList.remove('hidden');
      } else {
        this.dom.naigaiBanner.classList.add('hidden');
      }

      this.dom.resultModal.classList.remove('hidden');
    }

    closeResultModal() {
      this.dom.resultModal.classList.add('hidden');
      this.resultModalMode = null;
    }

    // =========================================================
    // HUD & 提示条更新（绝不剧透挪车顺序）
    // =========================================================
    updateHUD() {
      const lv = this.getCurrentLevel();
      this.dom.hudLevel.textContent = `${this.levelIdx + 1} / ${LEVELS.length}`;
      this.dom.hudScore.textContent = String(this.getTotalScore());
      this.dom.hudStars.textContent = `${this.getTotalStars()} ★`;

      // 与评星完全共用的步数阈值函数
      const previewStars = calcStarsForMoves(lv, this.moves);
      this.dom.hudStarPreview.textContent = '★'.repeat(previewStars) + '☆'.repeat(3 - previewStars);

      if (lv.enforceMoveLimit) {
        const left = Math.max(0, lv.maxMoves - this.moves);
        this.dom.hudMovesLabel.textContent = '🚗 剩余步数';
        this.dom.hudMoves.textContent = `${left} / ${lv.maxMoves}`;
        this.dom.hudMoves.classList.toggle('danger', left <= 3);
        this.dom.hudThresholds.textContent = `已走 ${this.moves} 步 · 3★ ≤${lv.star3Moves} · 2★ ≤${lv.star2Moves}`;
      } else {
        this.dom.hudMovesLabel.textContent = '🚗 已走步数';
        this.dom.hudMoves.textContent = String(this.moves);
        this.dom.hudMoves.classList.remove('danger');
        this.dom.hudThresholds.textContent = `不限步 · 3★ ≤${lv.star3Moves} · 2★ ≤${lv.star2Moves}`;
      }

      if (lv.grandmas && lv.grandmas.length > 0) {
        this.dom.heartsPill.classList.remove('hidden');
        this.dom.hudHearts.textContent = '❤️'.repeat(this.hearts) + '🖤'.repeat(MAX_HEARTS - this.hearts);
      } else {
        this.dom.heartsPill.classList.add('hidden');
      }
    }

    updateTipBar() {
      const lv = this.getCurrentLevel();
      if (this.levelIdx < 3) {
        this.dom.tipBar.textContent =
          `🚗 第 ${this.levelIdx + 1} 关【${lv.name}】：拖动奶蛙车沿车头/车尾方向滑行，轻点车头或车尾可单格微调，送出全部车蛙过关！`;
      } else if (lv.grandmas.length === 1) {
        this.dom.tipBar.textContent =
          `👵 第 ${this.levelIdx + 1} 关【${lv.name}】：外圈有交警老奶奶奶蛙巡逻！看准出口空档再滑出，留意剩余步数冲三星！`;
      } else {
        this.dom.tipBar.textContent =
          `👵👵 第 ${this.levelIdx + 1} 关【${lv.name}】：两位交警奶奶双向巡逻！沉着规划解套路线，避开撞人与步数耗尽！`;
      }
    }

    openLevelSelect() {
      this.setPaused(false);
      this.clearDragState();
      this.dom.levelGrid.innerHTML = '';
      LEVELS.forEach((lv, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const unlocked = i <= this.unlockedLevel;
        btn.className = 'lv-item' + (i === this.levelIdx ? ' current' : '') + (unlocked ? '' : ' locked');
        btn.disabled = !unlocked;
        const st = this.levelStars[i];
        const starStr = st > 0 ? ('★'.repeat(st) + '☆'.repeat(3 - st)) : (unlocked ? '未通关' : '🔒');
        btn.innerHTML = `
          <span class="lv-num">${i + 1}</span>
          <span class="lv-name">${lv.name}</span>
          <span class="lv-stars">${starStr}</span>
        `;
        btn.addEventListener('click', () => {
          this.dom.levelModal.classList.add('hidden');
          this.phase = 'playing';
          this.loadLevel(i, true);
        });
        this.dom.levelGrid.appendChild(btn);
      });
      this.dom.levelModal.classList.remove('hidden');
    }

    // =========================================================
    // 输入处理：鼠标 / 触屏拖拽滑行 + 轻点单格微调 + blur 清空状态
    // =========================================================
    clearDragState() {
      if (this.drag && this.drag.car && !this.drag.car.exited) {
        this.drag.car.renderX = this.drag.car.x;
        this.drag.car.renderY = this.drag.car.y;
      }
      this.drag = null;
      this.canvas.classList.remove('dragging');
    }

    getPointerCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    hitTestCar(px, py) {
      const { boardX, boardY, cell } = this.layout;
      const gx = (px - boardX) / cell;
      const gy = (py - boardY) / cell;
      for (let i = this.cars.length - 1; i >= 0; i--) {
        const c = this.cars[i];
        if (c.exited) continue;
        const w = c.dir === 'H' ? c.len : 1;
        const h = c.dir === 'V' ? c.len : 1;
        if (gx >= c.x - 0.06 && gx <= c.x + w + 0.06 && gy >= c.y - 0.06 && gy <= c.y + h + 0.06) {
          return { car: c, gx, gy };
        }
      }
      return null;
    }

    onPointerDown(e) {
      if (this.phase !== 'playing' || this.paused) return;
      if (!this.dom.resultModal.classList.contains('hidden')) return;
      if (!this.dom.levelModal.classList.contains('hidden')) return;

      this.sfx.ensure();
      const pt = this.getPointerCoords(e);
      const hit = this.hitTestCar(pt.x, pt.y);
      if (!hit) return;

      const bounds = this.getSlideBounds(hit.car);
      this.drag = {
        pointerId: e.pointerId,
        car: hit.car,
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        startTime: performance.now(),
        origPos: hit.car.dir === 'H' ? hit.car.x : hit.car.y,
        hitLocal: hit.car.dir === 'H' ? (hit.gx - hit.car.x) : (hit.gy - hit.car.y),
        bounds,
        bumpedNeg: false,
        bumpedPos: false
      };

      this.canvas.classList.add('dragging');
      if (this.canvas.setPointerCapture) {
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    }

    onPointerMove(e) {
      if (!this.drag || e.pointerId !== this.drag.pointerId) return;
      if (this.phase !== 'playing') {
        this.clearDragState();
        return;
      }

      const pt = this.getPointerCoords(e);
      const { car, bounds, origPos } = this.drag;
      const { cell } = this.layout;
      const deltaPx = car.dir === 'H' ? (pt.x - this.drag.startX) : (pt.y - this.drag.startY);
      const deltaCells = deltaPx / cell;
      let targetPos = origPos + deltaCells;

      const minAllow = bounds.canExitNeg ? bounds.minPos - 0.85 : bounds.minPos;
      const maxAllow = bounds.canExitPos ? bounds.maxPos + 0.85 : bounds.maxPos;

      if (targetPos < minAllow) {
        if (!bounds.canExitNeg && !this.drag.bumpedNeg && deltaCells < -0.18) {
          this.drag.bumpedNeg = true;
          this.triggerBump(car, -1, bounds.negBlocker);
        }
        targetPos = minAllow;
      } else if (targetPos > maxAllow) {
        if (!bounds.canExitPos && !this.drag.bumpedPos && deltaCells > 0.18) {
          this.drag.bumpedPos = true;
          this.triggerBump(car, 1, bounds.posBlocker);
        }
        targetPos = maxAllow;
      }

      if (car.dir === 'H') {
        car.renderX = targetPos;
      } else {
        car.renderY = targetPos;
      }

      this.drag.lastX = pt.x;
      this.drag.lastY = pt.y;
    }

    onPointerUp(e) {
      if (!this.drag || e.pointerId !== this.drag.pointerId) return;
      const d = this.drag;
      this.drag = null;
      this.canvas.classList.remove('dragging');

      if (this.phase !== 'playing' || d.car.exited) return;

      const pt = this.getPointerCoords(e);
      const { car, bounds, origPos } = d;
      const { cell } = this.layout;
      const deltaPx = car.dir === 'H' ? (pt.x - d.startX) : (pt.y - d.startY);
      const distPx = Math.hypot(pt.x - d.startX, pt.y - d.startY);
      const elapsed = Math.max(16, performance.now() - d.startTime);
      const velocity = deltaPx / elapsed; // px per ms

      // 情况 1：轻点微调（移动距离小于 10px）
      if (distPx < 10) {
        const dirSign = d.hitLocal >= car.len * 0.5 ? 1 : -1;
        if (dirSign < 0) {
          if (origPos === bounds.minPos) {
            if (bounds.canExitNeg) {
              this.attemptExitCar(car, car.dir === 'H' ? 'left' : 'top');
            } else {
              this.triggerBump(car, -1, bounds.negBlocker);
              car.renderX = car.x;
              car.renderY = car.y;
            }
          } else {
            this.commitSlide(car, origPos - 1);
          }
        } else {
          if (origPos === bounds.maxPos) {
            if (bounds.canExitPos) {
              this.attemptExitCar(car, car.dir === 'H' ? 'right' : 'bottom');
            } else {
              this.triggerBump(car, 1, bounds.posBlocker);
              car.renderX = car.x;
              car.renderY = car.y;
            }
          } else {
            this.commitSlide(car, origPos + 1);
          }
        }
        return;
      }

      // 情况 2：快速滑动（Flick）直接冲向出口或尽头
      const isQuickFlick = Math.abs(velocity) > 0.45 && Math.abs(deltaPx) > 22;
      if (isQuickFlick) {
        if (deltaPx < 0) {
          if (bounds.canExitNeg) {
            this.attemptExitCar(car, car.dir === 'H' ? 'left' : 'top');
          } else if (bounds.minPos < origPos) {
            this.commitSlide(car, bounds.minPos);
          } else {
            if (!d.bumpedNeg) this.triggerBump(car, -1, bounds.negBlocker);
            car.renderX = car.x;
            car.renderY = car.y;
          }
        } else {
          if (bounds.canExitPos) {
            this.attemptExitCar(car, car.dir === 'H' ? 'right' : 'bottom');
          } else if (bounds.maxPos > origPos) {
            this.commitSlide(car, bounds.maxPos);
          } else {
            if (!d.bumpedPos) this.triggerBump(car, 1, bounds.posBlocker);
            car.renderX = car.x;
            car.renderY = car.y;
          }
        }
        return;
      }

      // 情况 3：精准拖拽松手判定
      const curRender = car.dir === 'H' ? car.renderX : car.renderY;
      if (bounds.canExitNeg && curRender < bounds.minPos - 0.34) {
        this.attemptExitCar(car, car.dir === 'H' ? 'left' : 'top');
        return;
      }
      if (bounds.canExitPos && curRender > bounds.maxPos + 0.34) {
        this.attemptExitCar(car, car.dir === 'H' ? 'right' : 'bottom');
        return;
      }

      const snapped = clamp(Math.round(curRender), bounds.minPos, bounds.maxPos);
      if (snapped === origPos && Math.abs(deltaPx) > cell * 0.22) {
        if (deltaPx < 0 && !bounds.canExitNeg && !d.bumpedNeg) {
          this.triggerBump(car, -1, bounds.negBlocker);
        } else if (deltaPx > 0 && !bounds.canExitPos && !d.bumpedPos) {
          this.triggerBump(car, 1, bounds.posBlocker);
        }
      }
      this.commitSlide(car, snapped);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      // 窗口失焦或切后台时：清空拖拽、冻结外圈交警奶奶并停止后台 rAF 空转
      window.addEventListener('blur', () => {
        this.clearDragState();
        if (this.canPause()) this.setPaused(true);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.clearDragState();
          if (this.canPause()) this.setPaused(true);
          this.stopLoop();
        } else {
          this.lastFrame = performance.now();
          if (!this.paused) {
            this.startLoop();
          } else {
            this.render();
          }
        }
      });

      this.canvas.addEventListener('pointerdown', e => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', e => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', e => this.onPointerUp(e));
      this.canvas.addEventListener('pointercancel', () => this.clearDragState());

      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (e.key === 'Escape' && !this.dom.levelModal.classList.contains('hidden')) {
            this.dom.levelModal.classList.add('hidden');
            return;
          }
          if (this.paused || this.canPause()) {
            e.preventDefault();
            this.togglePause();
          }
        } else if (e.key === 'r' || e.key === 'R') {
          if (this.phase !== 'start') this.retryCurrentLevel();
        } else if (e.key === 'm' || e.key === 'M') {
          const muted = this.sfx.toggleMute();
          this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
        }
      });

      this.dom.btnStart.addEventListener('click', () => {
        this.sfx.ensure();
        this.dom.startModal.classList.add('hidden');
        this.phase = 'playing';
        this.setPaused(false);
        this.startLoop();
      });

      const openBoard = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      this.dom.btnStartBoard.addEventListener('click', openBoard);
      this.dom.btnLeaderboard.addEventListener('click', openBoard);
      this.dom.btnOverBoard.addEventListener('click', openBoard);

      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => {
          if (this.paused || this.canPause()) this.togglePause();
        });
      }
      if (this.dom.btnResume) {
        this.dom.btnResume.addEventListener('click', () => this.setPaused(false));
      }
      if (this.dom.btnPauseRetry) {
        this.dom.btnPauseRetry.addEventListener('click', () => this.retryCurrentLevel());
      }

      this.dom.btnMute.addEventListener('click', () => {
        const muted = this.sfx.toggleMute();
        this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
      });

      this.dom.btnLevelSelect.addEventListener('click', () => {
        if (this.phase === 'start') return;
        this.openLevelSelect();
      });
      this.dom.btnCloseLevels.addEventListener('click', () => {
        this.dom.levelModal.classList.add('hidden');
      });

      this.dom.btnRetryLv.addEventListener('click', () => {
        if (this.phase === 'start') return;
        this.retryCurrentLevel();
      });

      this.dom.btnSettle.addEventListener('click', () => this.manualSettle());

      this.dom.btnNext.addEventListener('click', () => {
        if (this.resultModalMode === 'settle') {
          // 关键避坑：主动结算弹窗点击“继续当前关卡”只关闭弹窗，绝不重置当前关！
          this.closeResultModal();
          return;
        }
        const isAllClear = this.levelIdx + 1 >= LEVELS.length;
        if (isAllClear) {
          this.restartAllLevels();
        } else {
          this.closeResultModal();
          this.phase = 'playing';
          this.loadLevel(this.levelIdx + 1, false);
        }
      });

      this.dom.btnResRetry.addEventListener('click', () => this.retryCurrentLevel());
      this.dom.btnReplayAll.addEventListener('click', () => this.restartAllLevels());
    }

    // =========================================================
    // 特效粒子 & 飘字
    // =========================================================
    spawnBurst(x, y, color, count) {
      const n = Math.min(count, MAX_PARTICLES);
      const overflow = this.particles.length + n - MAX_PARTICLES;
      if (overflow > 0) {
        this.particles.splice(0, Math.min(overflow, this.particles.length));
      }
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
        const spd = 65 + Math.random() * 140;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 3 + Math.random() * 4.5,
          color,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8
        });
      }
    }

    addPopup(x, y, text, color) {
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.splice(0, this.popups.length - MAX_POPUPS + 1);
      }
      this.popups.push({
        x, y, text,
        color: color || '#FFE680',
        life: 1.25,
        maxLife: 1.25
      });
    }

    // =========================================================
    // 帧更新
    // =========================================================
    update(dt) {
      if (this.paused) return;
      this.time += dt;

      // 更新交警老奶奶奶蛙外圈巡逻
      if (this.phase === 'playing') {
        for (const g of this.grandmas) {
          if (g.scoldTimer > 0) {
            g.scoldTimer = Math.max(0, g.scoldTimer - dt);
          } else {
            g.t = wrap01(g.t + g.speed * dt);
          }
        }
      }

      // 更新场内奶蛙车动画
      for (const c of this.cars) {
        if (c.bumpTimer > 0) c.bumpTimer = Math.max(0, c.bumpTimer - dt);
        if (c.sadTimer > 0) c.sadTimer = Math.max(0, c.sadTimer - dt);
        if (c.happyTimer > 0) c.happyTimer = Math.max(0, c.happyTimer - dt);
        if (!this.drag || this.drag.car !== c) {
          c.renderX += (c.x - c.renderX) * Math.min(1, dt * 20);
          c.renderY += (c.y - c.renderY) * Math.min(1, dt * 20);
        }
      }

      // 更新出库驶离外圈马路的车辆动画
      for (let i = this.exitingCars.length - 1; i >= 0; i--) {
        const ec = this.exitingCars[i];
        if (ec.stage === 'merge') {
          const dx = ec.targetX - ec.x;
          const dy = ec.targetY - ec.y;
          const dist = Math.hypot(dx, dy);
          const step = this.layout.cell * 8.5 * dt;
          if (dist <= step) {
            ec.x = ec.targetX;
            ec.y = ec.targetY;
            ec.stage = 'cruise';
          } else {
            ec.x += (dx / dist) * step;
            ec.y += (dy / dist) * step;
          }
        } else {
          const speedT = 0.48 * dt;
          ec.t = wrap01(ec.t + speedT);
          ec.cruiseDist += speedT;
          const pt = this.getPerimeterPoint(ec.t);
          ec.x = pt.x;
          ec.y = pt.y;
          ec.angle = pt.angle;
          if (ec.cruiseDist > 0.28) {
            ec.alpha = Math.max(0, 1 - (ec.cruiseDist - 0.28) / 0.16);
          }
          if (ec.alpha <= 0) {
            this.exitingCars.splice(i, 1);
          }
        }
      }

      // 粒子与飘字
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.93;
        p.vy *= 0.93;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 36 * dt;
        pop.life -= dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    // =========================================================
    // 2.5D 阳光玩具停车场绘制
    // =========================================================
    roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const { viewW, viewH } = this;
      const { boardX, boardY, boardSize, cell, roadPad } = this.layout;
      const lv = this.getCurrentLevel();
      const S = lv.size;

      // 1. 阳光草坪背景
      const bg = ctx.createRadialGradient(viewW * 0.5, viewH * 0.2, 40, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.78);
      bg.addColorStop(0, '#A3EC74');
      bg.addColorStop(0.55, '#68C44D');
      bg.addColorStop(1, '#3E9239');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, viewW, viewH);

      // 装饰玩具灌木丛
      this.drawToyBushes(ctx);

      // 2. 外圈环形马路
      const outerX = boardX - roadPad;
      const outerY = boardY - roadPad;
      const outerS = boardSize + roadPad * 2;

      // 马路外缘投影与路肩
      ctx.save();
      ctx.fillStyle = 'rgba(20, 48, 22, 0.25)';
      this.roundRectPath(ctx, outerX - 4, outerY + 6, outerS + 8, outerS + 8, 34);
      ctx.fill();

      ctx.fillStyle = '#94A3B8';
      this.roundRectPath(ctx, outerX - 5, outerY - 5, outerS + 10, outerS + 10, 34);
      ctx.fill();

      const roadGrad = ctx.createLinearGradient(outerX, outerY, outerX, outerY + outerS);
      roadGrad.addColorStop(0, '#5E6E82');
      roadGrad.addColorStop(1, '#475569');
      ctx.fillStyle = roadGrad;
      this.roundRectPath(ctx, outerX, outerY, outerS, outerS, 30);
      ctx.fill();

      // 马路中间黄色虚线
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = Math.max(2.5, cell * 0.055);
      ctx.setLineDash([cell * 0.3, cell * 0.24]);
      this.roundRectPath(ctx, boardX - roadPad * 0.54, boardY - roadPad * 0.54, boardSize + roadPad * 1.08, boardSize + roadPad * 1.08, 22);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 3. 2.5D 阳光玩具停车场主盘面
      ctx.save();
      // 底座厚度阴影
      ctx.fillStyle = '#94A3B8';
      this.roundRectPath(ctx, boardX - 4, boardY + 6, boardSize + 8, boardSize + 6, 18);
      ctx.fill();

      // 停车场地面
      const lotGrad = ctx.createLinearGradient(boardX, boardY, boardX + boardSize, boardY + boardSize);
      lotGrad.addColorStop(0, '#E8EEF5');
      lotGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = lotGrad;
      this.roundRectPath(ctx, boardX - 4, boardY - 4, boardSize + 8, boardSize + 8, 18);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();

      // 4. 网格停车位标线
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      for (let i = 1; i < S; i++) {
        const gx = boardX + i * cell;
        const gy = boardY + i * cell;
        ctx.beginPath();
        ctx.moveTo(gx, boardY + 6);
        ctx.lineTo(gx, boardY + boardSize - 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(boardX + 6, gy);
        ctx.lineTo(boardX + boardSize - 6, gy);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 地面淡雅 "P" 标志
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.font = `900 ${Math.round(boardSize * 0.26)}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', boardX + boardSize * 0.5, boardY + boardSize * 0.52);
      ctx.restore();

      // 5. 四周护栏 & 发光动态出口箭头
      this.drawPerimeterAndExits(ctx, lv);

      // 6. 固定路障（雪糕筒 / 玩具花坛）
      for (const b of lv.blocks) {
        this.drawRoadblock(ctx, b);
      }

      // 7. 停车场内奶蛙车（按 Y 排序增强 2.5D 遮挡层次）
      const activeCars = this.cars.filter(c => !c.exited).sort((a, b) => a.renderY - b.renderY);
      for (const c of activeCars) {
        const isDragged = this.drag && this.drag.car === c;
        this.drawGridCar(ctx, c, isDragged);
      }

      // 8. 外圈马路驶离的奶蛙车
      for (const ec of this.exitingCars) {
        this.drawExitingCar(ctx, ec);
      }

      // 9. 外圈巡逻交警老奶奶奶蛙（第 1~3 关在角落微笑围观加油）
      if (this.grandmas.length > 0) {
        for (const g of this.grandmas) {
          const pt = this.getPerimeterPoint(g.t);
          this.drawGrandmaNaiwa(ctx, pt.x, pt.y, g.scoldTimer > 0, g.scoldText, g.speed >= 0 ? 1 : -1);
        }
      } else {
        // 第 1~3 关安全待在右下角草坪边加油
        const gx = Math.min(viewW - 44, boardX + boardSize + roadPad + 28);
        const gy = Math.min(viewH - 72, boardY + boardSize + roadPad - 10);
        this.drawGrandmaNaiwa(ctx, gx, gy, false, '', 1);
      }

      // 10. 粒子与飘字
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pop of this.popups) {
        ctx.save();
        ctx.globalAlpha = clamp(pop.life / pop.maxLife, 0, 1);
        ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(30, 20, 16, 0.85)';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
    }

    drawToyBushes(ctx) {
      const { boardX, boardY, boardSize, roadPad } = this.layout;
      const spots = [
        [boardX - roadPad - 34, boardY - 12, 24],
        [boardX - roadPad - 26, boardY + boardSize + 18, 22],
        [boardX + boardSize + roadPad + 34, boardY + 14, 26],
        [boardX + boardSize + roadPad + 28, boardY + boardSize - 24, 22]
      ];
      for (const [bx, by, r] of spots) {
        if (bx < -40 || bx > this.viewW + 40) continue;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 62, 22, 0.22)';
        ctx.beginPath();
        ctx.ellipse(bx, by + r * 0.72, r * 1.15, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2E8B3C';
        ctx.beginPath();
        ctx.arc(bx - r * 0.45, by + 3, r * 0.72, 0, Math.PI * 2);
        ctx.arc(bx + r * 0.45, by + 3, r * 0.72, 0, Math.PI * 2);
        ctx.arc(bx, by - r * 0.2, r * 0.86, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#5CD85A';
        ctx.beginPath();
        ctx.arc(bx - r * 0.25, by - r * 0.28, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawPerimeterAndExits(ctx, lv) {
      const { boardX, boardY, boardSize, cell } = this.layout;
      const S = lv.size;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.2);
      const sides = ['top', 'right', 'bottom', 'left'];

      for (const side of sides) {
        for (let idx = 0; idx < S; idx++) {
          const isExit = this.hasExit(side, idx);
          const x = side === 'left' ? boardX - 7
                  : side === 'right' ? boardX + boardSize - 1
                  : boardX + idx * cell + 3;
          const y = side === 'top' ? boardY - 7
                  : side === 'bottom' ? boardY + boardSize - 1
                  : boardY + idx * cell + 3;
          const w = (side === 'top' || side === 'bottom') ? cell - 6 : 8;
          const h = (side === 'left' || side === 'right') ? cell - 6 : 8;

          if (!isExit) {
            // 玩具黄黑护栏
            ctx.save();
            ctx.fillStyle = '#F59E0B';
            ctx.strokeStyle = '#1E293B';
            ctx.lineWidth = 1.6;
            this.roundRectPath(ctx, x, y, w, h, 4);
            ctx.fill();
            ctx.stroke();

            // 护栏黑斜杠点缀
            ctx.fillStyle = '#1E293B';
            if (w > h) {
              ctx.fillRect(x + w * 0.28, y + 1, 6, h - 2);
              ctx.fillRect(x + w * 0.62, y + 1, 6, h - 2);
            } else {
              ctx.fillRect(x + 1, y + h * 0.28, w - 2, 6);
              ctx.fillRect(x + 1, y + h * 0.62, w - 2, 6);
            }
            ctx.restore();
          } else {
            // 出口绿色跑道缺口 + 呼吸箭头
            const cx = side === 'left' ? boardX - cell * 0.22
                     : side === 'right' ? boardX + boardSize + cell * 0.22
                     : boardX + (idx + 0.5) * cell;
            const cy = side === 'top' ? boardY - cell * 0.22
                     : side === 'bottom' ? boardY + boardSize + cell * 0.22
                     : boardY + (idx + 0.5) * cell;
            const rot = side === 'right' ? 0
                      : side === 'bottom' ? Math.PI * 0.5
                      : side === 'left' ? Math.PI : -Math.PI * 0.5;
            const shift = (pulse - 0.5) * 5;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(rot);
            ctx.translate(shift, 0);
            const baseW = Math.max(3.5, cell * 0.08);
            const sz = cell * 0.16;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(-sz, -sz);
            ctx.lineTo(sz * 0.6, 0);
            ctx.lineTo(-sz, sz);
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.36)';
            ctx.lineWidth = baseW * 2.2;
            ctx.stroke();
            ctx.strokeStyle = '#4ADE80';
            ctx.lineWidth = baseW;
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    drawRoadblock(ctx, b) {
      const { boardX, boardY, cell } = this.layout;
      const cx = boardX + (b.x + 0.5) * cell;
      const cy = boardY + (b.y + 0.5) * cell;
      const r = cell * 0.34;

      ctx.save();
      // 阴影
      ctx.fillStyle = 'rgba(30, 41, 59, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.55, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      if (b.kind === 'cone') {
        // 橙白反光雪糕筒路障
        ctx.fillStyle = '#EA580C';
        this.roundRectPath(ctx, cx - r * 0.85, cy + r * 0.08, r * 1.7, r * 0.62, 6);
        ctx.fill();

        ctx.fillStyle = '#FB923C';
        ctx.strokeStyle = '#9A3412';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 0.95);
        ctx.lineTo(cx - r * 0.68, cy + r * 0.45);
        ctx.lineTo(cx + r * 0.68, cy + r * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 白色反光环
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(3, r * 0.22);
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.28, cy - r * 0.22);
        ctx.lineTo(cx + r * 0.28, cy - r * 0.22);
        ctx.moveTo(cx - r * 0.46, cy + r * 0.14);
        ctx.lineTo(cx + r * 0.46, cy + r * 0.14);
        ctx.stroke();
      } else {
        // 玩具木框花坛路障
        ctx.fillStyle = '#92400E';
        this.roundRectPath(ctx, cx - r * 0.95, cy - r * 0.68, r * 1.9, r * 1.42, 8);
        ctx.fill();
        ctx.fillStyle = '#D97706';
        this.roundRectPath(ctx, cx - r * 0.95, cy - r * 0.82, r * 1.9, r * 1.32, 8);
        ctx.fill();
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(cx - r * 0.35, cy - r * 0.18, r * 0.42, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.35, cy - r * 0.15, r * 0.44, 0, Math.PI * 2);
        ctx.arc(cx, cy - r * 0.38, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        // 小花朵
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(cx - r * 0.26, cy - r * 0.32, r * 0.14, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.3, cy - r * 0.22, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawGridCar(ctx, c, isDragged) {
      const { boardX, boardY, cell } = this.layout;
      const wCells = c.dir === 'H' ? c.len : 1;
      const hCells = c.dir === 'V' ? c.len : 1;
      const cx = boardX + (c.renderX + wCells * 0.5) * cell;
      const cy = boardY + (c.renderY + hCells * 0.5) * cell;

      // Q 弹撞击震动与挤压
      let shakeX = 0;
      let shakeY = 0;
      let scaleX = isDragged ? 1.035 : 1;
      let scaleY = isDragged ? 1.035 : 1;
      if (c.bumpTimer > 0) {
        const p = c.bumpTimer / 0.32;
        const osc = Math.sin(p * Math.PI * 4) * p;
        shakeX = c.bumpAxisX * osc * 8;
        shakeY = c.bumpAxisY * osc * 8;
        const sq = Math.sin(p * Math.PI * 2) * 0.09 * p;
        if (c.dir === 'H') {
          scaleX -= sq;
          scaleY += sq;
        } else {
          scaleX += sq;
          scaleY -= sq;
        }
      }

      const angle = c.dir === 'H'
        ? (c.facing >= 0 ? 0 : Math.PI)
        : (c.facing >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      ctx.save();
      ctx.translate(cx + shakeX, cy + shakeY);
      ctx.scale(scaleX, scaleY);
      this.drawNaiwaVehicle(ctx, c.type, c.len, angle, c.sadTimer > 0, c.happyTimer > 0, isDragged);
      ctx.restore();
    }

    drawExitingCar(ctx, ec) {
      ctx.save();
      ctx.globalAlpha = ec.alpha;
      ctx.translate(ec.x, ec.y);
      this.drawNaiwaVehicle(ctx, ec.car.type, ec.car.len, ec.angle, false, true, false);
      ctx.restore();
    }

    // =========================================================
    // 核心美术：5 种正版暖黄梨形奶蛙载具融合体（绝非绿皮青蛙！）
    // 统一在局部坐标系下绘制：车头朝 +X，宽 = len*cell - pad，高 = cell - pad
    // =========================================================
    drawNaiwaVehicle(ctx, type, len, angle, isSad, isHappy, isDragged) {
      const cell = this.layout.cell;
      const L = len * cell - cell * 0.14;
      const W = cell - cell * 0.16;
      const halfL = L * 0.5;
      const halfW = W * 0.5;

      ctx.save();
      ctx.rotate(angle);

      // 1. 地面 2.5D 阴影
      ctx.fillStyle = isDragged ? 'rgba(15, 23, 42, 0.36)' : 'rgba(15, 23, 42, 0.25)';
      this.roundRectPath(ctx, -halfL + 2, -halfW + (isDragged ? 7 : 4.5), L, W, W * 0.28);
      ctx.fill();

      // 2. 四只萌萌黑轮胎
      ctx.fillStyle = '#1E293B';
      const wheelW = Math.max(8, cell * 0.2);
      const wheelH = Math.max(4, cell * 0.1);
      const wx1 = -halfL + cell * 0.26;
      const wx2 = halfL - cell * 0.26 - wheelW;
      ctx.fillRect(wx1, -halfW - wheelH * 0.45, wheelW, wheelH);
      ctx.fillRect(wx1, halfW - wheelH * 0.55, wheelW, wheelH);
      ctx.fillRect(wx2, -halfW - wheelH * 0.45, wheelW, wheelH);
      ctx.fillRect(wx2, halfW - wheelH * 0.55, wheelW, wheelH);

      // 3. 车身底座 + 2.5D 立体涂装
      const pal = {
        sports:   { top: '#FF6B6B', bot: '#DC2626', rim: '#7F1D1D', depth: '#991B1B' },
        police:   { top: '#F8FAFC', bot: '#E2E8F0', rim: '#1E3A8A', depth: '#1E3A8A' },
        taxi:     { top: '#FDE047', bot: '#F59E0B', rim: '#92400E', depth: '#B45309' },
        bus:      { top: '#FACC15', bot: '#EA9B0A', rim: '#78350F', depth: '#9A5B06' },
        icecream: { top: '#FFE4F0', bot: '#F9A8D4', rim: '#9D174D', depth: '#BE185D' }
      }[type] || { top: '#FFD43B', bot: '#F59E0B', rim: '#78350F', depth: '#92400E' };

      const radius = type === 'sports' ? W * 0.36 : W * 0.24;

      // 车身侧厚
      ctx.fillStyle = pal.depth;
      this.roundRectPath(ctx, -halfL, -halfW + 3, L, W, radius);
      ctx.fill();

      // 车体主面
      const bodyGrad = ctx.createLinearGradient(0, -halfW, 0, halfW);
      bodyGrad.addColorStop(0, pal.top);
      bodyGrad.addColorStop(1, pal.bot);
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = isDragged ? '#FFE680' : pal.rim;
      ctx.lineWidth = isDragged ? 3 : 2;
      this.roundRectPath(ctx, -halfL, -halfW, L, W, radius);
      ctx.fill();
      ctx.stroke();

      // 4. 各车型特色部件
      if (type === 'sports') {
        // 跑车尾翼 + 赛车双白条
        ctx.fillStyle = '#991B1B';
        this.roundRectPath(ctx, -halfL - 3, -halfW + 4, 8, W - 8, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 251, 235, 0.88)';
        ctx.fillRect(-halfL + 10, -W * 0.14, L - 18, W * 0.09);
        ctx.fillRect(-halfL + 10, W * 0.05, L - 18, W * 0.09);
      } else if (type === 'police') {
        // 警车蓝腰带 + 闪烁红蓝警灯
        ctx.fillStyle = '#1D4ED8';
        this.roundRectPath(ctx, -halfL + L * 0.22, -halfW + 3, L * 0.34, W - 6, 5);
        ctx.fill();
        const flash = Math.floor(this.time * 7) % 2 === 0;
        ctx.fillStyle = flash ? '#EF4444' : '#991B1B';
        this.roundRectPath(ctx, -halfL + L * 0.32, -W * 0.34, 9, W * 0.3, 3);
        ctx.fill();
        ctx.fillStyle = flash ? '#1E3A8A' : '#38BDF8';
        this.roundRectPath(ctx, -halfL + L * 0.32, W * 0.04, 9, W * 0.3, 3);
        ctx.fill();
      } else if (type === 'taxi') {
        // 出租车黑白格条 + TAXI 顶灯
        const sq = 6;
        for (let k = 0; k < Math.floor((L - 20) / sq); k++) {
          ctx.fillStyle = k % 2 === 0 ? '#1E293B' : '#FFFFFF';
          ctx.fillRect(-halfL + 10 + k * sq, -halfW + 3, sq, 4);
          ctx.fillRect(-halfL + 10 + k * sq, halfW - 7, sq, 4);
        }
        ctx.fillStyle = '#FEF9C3';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.5;
        this.roundRectPath(ctx, -halfL + L * 0.2, -W * 0.22, L * 0.22, W * 0.44, 4);
        ctx.fill();
        ctx.stroke();
      } else if (type === 'bus') {
        // 校车黑边条 + 天蓝车窗
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(-halfL + 8, -halfW + 3, L * 0.56, 4);
        ctx.fillRect(-halfL + 8, halfW - 7, L * 0.56, 4);
        ctx.fillStyle = '#BAE6FD';
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          this.roundRectPath(ctx, -halfL + 10 + k * (L * 0.18), -W * 0.33, L * 0.14, W * 0.66, 4);
          ctx.fill();
          ctx.stroke();
        }
      } else if (type === 'icecream') {
        // 冰淇淋车薄荷粉条纹棚 + 车顶大甜筒
        ctx.fillStyle = '#FFFFFF';
        this.roundRectPath(ctx, -halfL + 8, -halfW + 4, L * 0.52, W - 8, 6);
        ctx.fill();
        ctx.fillStyle = '#67E8F9';
        for (let k = 0; k < 4; k++) {
          ctx.fillRect(-halfL + 12 + k * (L * 0.12), -halfW + 4, L * 0.06, W - 8);
        }
        // 车顶旋风冰淇淋甜筒
        const icX = -halfL + L * 0.33;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(icX - 11, 0);
        ctx.lineTo(icX - 1, -7);
        ctx.lineTo(icX - 1, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = '#F472B6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(icX + 4, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.arc(icX + 6, -2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. 前大灯 & 尾灯
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.ellipse(halfL - 2, -W * 0.26, 3, 4.2, 0, 0, Math.PI * 2);
      ctx.ellipse(halfL - 2, W * 0.26, 3, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-halfL + 1, -W * 0.3, 3, 6);
      ctx.fillRect(-halfL + 1, W * 0.3 - 6, 3, 6);

      // 6. 正版暖黄梨形无脖奶蛙角色融合体（#FFD43B + #FFF6DC 圆肚 + 圆绿眼！）
      const frogX = len === 3 ? halfL - cell * 0.56 : halfL - cell * 0.54;
      const frogR = Math.min(W * 0.42, cell * 0.36);

      // 让奶蛙脸部始终保持直立或朝向自然可爱，轻微反向旋转防止完全倒立难看
      ctx.save();
      ctx.translate(frogX, 0);
      ctx.rotate(-angle);

      // 梨形暖黄身体（严禁绿皮！）
      const fGrad = ctx.createRadialGradient(-frogR * 0.25, -frogR * 0.3, frogR * 0.1, 0, 0, frogR * 1.15);
      fGrad.addColorStop(0, '#FFF5A8');
      fGrad.addColorStop(0.45, '#FFD43B');
      fGrad.addColorStop(1, '#E59A1A');
      ctx.fillStyle = fGrad;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -frogR * 0.98);
      ctx.bezierCurveTo(frogR * 0.65, -frogR * 0.98, frogR * 0.98, -frogR * 0.35, frogR * 1.05, frogR * 0.28);
      ctx.bezierCurveTo(frogR * 1.08, frogR * 0.85, frogR * 0.55, frogR * 0.98, 0, frogR * 0.98);
      ctx.bezierCurveTo(-frogR * 0.55, frogR * 0.98, -frogR * 1.08, frogR * 0.85, -frogR * 1.05, frogR * 0.28);
      ctx.bezierCurveTo(-frogR * 0.98, -frogR * 0.35, -frogR * 0.65, -frogR * 0.98, 0, -frogR * 0.98);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白圆肚皮 #FFF6DC
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath();
      ctx.ellipse(0, frogR * 0.38, frogR * 0.66, frogR * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // 警车小警帽 / 跑车护目镜框
      if (type === 'police') {
        ctx.fillStyle = '#1E3A8A';
        ctx.beginPath();
        ctx.ellipse(0, -frogR * 0.88, frogR * 0.62, frogR * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(0, -frogR * 0.9, frogR * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }

      // 眼睛与表情
      const eyeY = -frogR * 0.24;
      const eyeOff = frogR * 0.38;
      const eyeR = frogR * 0.28;

      if (isSad) {
        // 撞车委屈表情（> < 眼 + 委屈波浪嘴 + 蓝汗滴）
        ctx.strokeStyle = '#5A3A10';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-eyeOff - eyeR * 0.6, eyeY - eyeR * 0.5);
        ctx.lineTo(-eyeOff + eyeR * 0.5, eyeY);
        ctx.lineTo(-eyeOff - eyeR * 0.6, eyeY + eyeR * 0.5);
        ctx.moveTo(eyeOff + eyeR * 0.6, eyeY - eyeR * 0.5);
        ctx.lineTo(eyeOff - eyeR * 0.5, eyeY);
        ctx.lineTo(eyeOff + eyeR * 0.6, eyeY + eyeR * 0.5);
        ctx.stroke();

        // 委屈撇嘴
        ctx.beginPath();
        ctx.arc(0, frogR * 0.22, frogR * 0.22, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // 紧张蓝汗滴
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(frogR * 0.72, -frogR * 0.52, frogR * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 正版圆绿眼！
        [-eyeOff, eyeOff].forEach(ex => {
          ctx.fillStyle = '#84CC16';
          ctx.strokeStyle = type === 'sports' ? '#1E293B' : '#3F6212';
          ctx.lineWidth = type === 'sports' ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#141814';
          ctx.beginPath();
          ctx.arc(ex, eyeY, eyeR * 0.54, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - eyeR * 0.24, eyeY - eyeR * 0.24, eyeR * 0.24, 0, Math.PI * 2);
          ctx.fill();
        });

        // 腮红与微笑
        ctx.fillStyle = 'rgba(251, 113, 133, 0.5)';
        ctx.beginPath();
        ctx.arc(-eyeOff - eyeR * 0.45, eyeY + eyeR * 1.05, frogR * 0.14, 0, Math.PI * 2);
        ctx.arc(eyeOff + eyeR * 0.45, eyeY + eyeR * 1.05, frogR * 0.14, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (isHappy) {
          ctx.arc(0, frogR * 0.06, frogR * 0.26, 0.15, Math.PI - 0.15);
        } else {
          ctx.arc(0, frogR * 0.04, frogR * 0.2, 0.25, Math.PI - 0.25);
        }
        ctx.stroke();
      }

      ctx.restore();
      ctx.restore();
    }

    // =========================================================
    // 外圈巡逻【交警老奶奶奶蛙】（正版暖黄梨形奶蛙 + 银丸子头 + 荧光背心 + 停字牌）
    // =========================================================
    drawGrandmaNaiwa(ctx, x, y, isScolding, scoldText, dirSign) {
      const r = Math.max(14, this.layout.cell * 0.3);
      const bob = Math.sin(this.time * (isScolding ? 18 : 8)) * (isScolding ? 3.5 : 2);

      ctx.save();
      ctx.translate(x, y + bob);

      // 影子
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.95 - bob, r * 0.95, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // 暖黄梨形奶蛙身
      const gGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.2);
      gGrad.addColorStop(0, '#FFF5A8');
      gGrad.addColorStop(0.5, '#FFD43B');
      gGrad.addColorStop(1, '#D98E14');
      ctx.fillStyle = gGrad;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.bezierCurveTo(r * 0.65, -r * 0.95, r * 0.92, -r * 0.2, r * 1.0, r * 0.38);
      ctx.bezierCurveTo(r * 1.0, r * 0.88, r * 0.5, r * 0.98, 0, r * 0.98);
      ctx.bezierCurveTo(-r * 0.5, r * 0.98, -r * 1.0, r * 0.88, -r * 1.0, r * 0.38);
      ctx.bezierCurveTo(-r * 0.92, -r * 0.2, -r * 0.65, -r * 0.95, 0, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白肚皮 + 荧光交警反光背心
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.38, r * 0.62, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#A3E635';
      ctx.strokeStyle = '#4D7C0F';
      ctx.lineWidth = 1.2;
      this.roundRectPath(ctx, -r * 0.72, r * 0.08, r * 1.44, r * 0.76, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-r * 0.7, r * 0.3, r * 1.4, 2.5);
      ctx.fillRect(-r * 0.7, r * 0.56, r * 1.4, 2.5);

      // 银白发髻丸子头
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -r * 1.08, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 圆绿眼 + 老花镜
      const ey = -r * 0.32;
      const ex = r * 0.34;
      [-ex, ex].forEach(ox => {
        ctx.fillStyle = '#84CC16';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ox, ey, r * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#141814';
        ctx.beginPath();
        ctx.arc(ox, ey, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-ex + r * 0.24, ey);
      ctx.lineTo(ex - r * 0.24, ey);
      ctx.stroke();

      // 手持红白「停」字指挥牌
      const signSide = dirSign >= 0 ? -1 : 1;
      ctx.save();
      ctx.translate(signSide * r * 1.18, -r * 0.12);
      ctx.rotate(signSide * (isScolding ? 0.38 : 0.14));
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-2, 0, 4, r * 0.9);
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -r * 0.26, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(r * 0.56)}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('停', 0, -r * 0.24);
      ctx.restore();

      // 挨骂气泡
      if (isScolding && scoldText) {
        ctx.save();
        ctx.font = '800 12px "PingFang SC", sans-serif';
        const tw = ctx.measureText(scoldText).width + 16;
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2;
        this.roundRectPath(ctx, -tw * 0.5, -r * 2.45, tw, 24, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#B91C1C';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(scoldText, 0, -r * 2.45 + 12);
        ctx.restore();
      }

      ctx.restore();
    }

    loop(now) {
      this.rafId = null;
      if (document.hidden || this.paused) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.update(dt);
      this.render();
      if (!document.hidden && !this.paused) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__naiwaParkingJam = new ParkingJamGame();
  });
})();
