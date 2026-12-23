(function () {
  'use strict';

  const W = 480;
  const H = 760;
  const PLAY_RIGHT = 424; // 右侧 424..468 为发射轨道
  const BALL_R = 9;
  const GRAVITY = 860;
  const MAX_SPEED = 1480;
  const PLAY_MAX_SPEED = 1120;
  const SUBSTEPS = 6;
  const FIXED_DT = 1 / 60;
  const MAX_PARTICLES = 220;
  const MAX_FLOAT_TEXTS = 36;

  // -------------------- 肉鸽遗物库 --------------------
  const RELIC_POOL = [
    {
      id: 'split_ball',
      icon: '⚡',
      name: '双子分裂核心',
      desc: '每撞击 4 次弹柱，主球自动分裂出 1 颗青紫子球（上限 4 球同屏）',
      color: '#00f0ff',
      glow: 'rgba(0,240,255,0.45)'
    },
    {
      id: 'laser_pierce',
      icon: '✦',
      name: '激光穿透弹珠',
      desc: '撞碎砖块时沿弹道发射穿透激光，额外横扫同列砖块',
      color: '#39ff7a',
      glow: 'rgba(57,255,122,0.45)'
    },
    {
      id: 'black_hole',
      icon: '◎',
      name: '黑洞引力奇点',
      desc: '弹珠自带微弱引力场，自动吸附弹向邻近砖块并额外加分 +35%',
      color: '#b469ff',
      glow: 'rgba(180,105,255,0.45)'
    },
    {
      id: 'fire_bomb',
      icon: '🔥',
      name: '烈焰爆破弹珠',
      desc: '击中任意砖块触发范围烈焰冲击波，灼烧周围砖块',
      color: '#ff7a2f',
      glow: 'rgba(255,122,47,0.45)'
    },
    {
      id: 'rebound_shield',
      icon: '🛡️',
      name: '底洞反弹护盾',
      desc: '每撞击 3 次弹柱，在底洞中央激活 1 次能量护盾防掉落',
      color: '#38bdf8',
      glow: 'rgba(56,189,248,0.45)'
    },
    {
      id: 'overcharge_coils',
      icon: '⚙️',
      name: '超频弹力线圈',
      desc: '挡板击球爆发力 +22%，弹柱回弹得分翻倍',
      color: '#ff2e93',
      glow: 'rgba(255,46,147,0.45)'
    },
    {
      id: 'chrono_mult',
      icon: '⏳',
      name: '时间倍率增幅',
      desc: '×3 传送门持续时间翻倍，并立刻补充 1 颗备用弹珠',
      color: '#ffd43b',
      glow: 'rgba(255,212,59,0.45)'
    }
  ];

  // -------------------- Web Audio 合成音效 --------------------
  class SynthAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    }

    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
      } catch (_) {}
    }

    tone(freq, duration, type, gainVal, slideFreq) {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (slideFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideFreq), now + duration);
        }
        gain.gain.setValueAtTime(gainVal || 0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (_) {}
    }

    playBumper(combo) {
      const f = this.scale[Math.min(this.scale.length - 1, combo % this.scale.length)];
      this.tone(f, 0.14, 'triangle', 0.14, f * 1.18);
    }

    playBrick(destroyed, combo) {
      const f = this.scale[Math.min(this.scale.length - 1, (combo + 2) % this.scale.length)];
      this.tone(destroyed ? f * 1.5 : f, destroyed ? 0.16 : 0.09, destroyed ? 'sine' : 'triangle', 0.12);
    }

    playFlip() {
      this.tone(170, 0.07, 'square', 0.06, 310);
    }

    playLaunch() {
      this.tone(160, 0.18, 'sawtooth', 0.09, 520);
    }

    playPortal() {
      this.tone(523, 0.24, 'sine', 0.12, 1046);
    }

    playDrain() {
      this.tone(240, 0.28, 'sawtooth', 0.1, 80);
    }

    playWaveClear() {
      [523, 659, 784, 1046].forEach((f, idx) => {
        setTimeout(() => this.tone(f, 0.2, 'triangle', 0.12), idx * 75);
      });
    }
  }

  // -------------------- 几何辅助 --------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return { x: ax, y: ay, t: 0 };
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
    return { x: ax + dx * t, y: ay + dy * t, t: t };
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function createGlowSprite(color, size) {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const gctx = off.getContext('2d');
    const half = size * 0.5;
    const grad = gctx.createRadialGradient(half, half, size * 0.08, half, half, half);
    grad.addColorStop(0, hexToRgba(color, 0.72));
    grad.addColorStop(0.38, hexToRgba(color, 0.32));
    grad.addColorStop(0.72, hexToRgba(color, 0.1));
    grad.addColorStop(1, hexToRgba(color, 0));
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return off;
  }

  // -------------------- 主游戏引擎 --------------------
  class NeonPinballGame {
    constructor() {
      this.canvas = document.getElementById('pinballCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new SynthAudio();

      this.dpr = 1;
      this._setupCanvasDpr();

      // 预烘焙离屏径向发光贴图（零高斯模糊开销）
      this.glowSprites = {};
      ['#00f0ff', '#ffd43b', '#ff2e93', '#ff7a2f', '#b469ff', '#39ff7a', '#ff6ec7'].forEach((c) => {
        this.glowSprites[c] = createGlowSprite(c, 128);
      });

      this.dom = {
        hudScore: document.getElementById('hudScore'),
        hudWave: document.getElementById('hudWave'),
        hudBalls: document.getElementById('hudBalls'),
        hudCombo: document.getElementById('hudCombo'),
        relicBar: document.getElementById('relicBar'),
        btnPause: document.getElementById('btnPause'),
        btnAudio: document.getElementById('btnAudio'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnRestart: document.getElementById('btnRestart'),
        btnLeftFlip: document.getElementById('btnLeftFlip'),
        btnRightFlip: document.getElementById('btnRightFlip'),
        btnLaunch: document.getElementById('btnLaunch'),
        startOverlay: document.getElementById('startOverlay'),
        btnStartGame: document.getElementById('btnStartGame'),
        btnStartLeaderboard: document.getElementById('btnStartLeaderboard'),
        pauseModal: document.getElementById('pauseModal'),
        btnResumeGame: document.getElementById('btnResumeGame'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        btnPauseLeaderboard: document.getElementById('btnPauseLeaderboard'),
        relicOverlay: document.getElementById('relicOverlay'),
        relicModalTitle: document.getElementById('relicModalTitle'),
        relicChoices: document.getElementById('relicChoices'),
        gameOverOverlay: document.getElementById('gameOverOverlay'),
        finalScore: document.getElementById('finalScore'),
        finalWave: document.getElementById('finalWave'),
        finalCombo: document.getElementById('finalCombo'),
        finalCoinsBanner: document.getElementById('finalCoinsBanner'),
        finalSummary: document.getElementById('finalSummary'),
        btnPlayAgain: document.getElementById('btnPlayAgain'),
        btnOverLeaderboard: document.getElementById('btnOverLeaderboard')
      };

      this.state = 'start'; // start | playing | paused | relicPick | gameover
      this.input = { left: false, right: false, launch: false };
      this.activeCanvasPointers = new Map();
      this.rafId = null;

      // 静态墙体与斜坡线段
      this.walls = this._buildTableWalls();

      // 弹柱与传送门
      this.bumpers = [
        { x: 146, y: 392, r: 24, pts: 100, color: '#00f0ff', pulse: 0 },
        { x: 222, y: 332, r: 26, pts: 150, color: '#ffd43b', pulse: 0 },
        { x: 298, y: 392, r: 24, pts: 100, color: '#ff2e93', pulse: 0 }
      ];

      this.portal = { x: 356, y: 306, r: 27, cooldown: 0, spin: 0 };

      this.slingshots = [
        { ax: 62, ay: 548, bx: 118, by: 624, pulse: 0, color: '#00f0ff' },
        { ax: 382, ay: 548, bx: 326, by: 624, pulse: 0, color: '#ff2e93' }
      ];

      this.flippers = {
        left: { px: 132, py: 678, len: 76, rest: 0.42, active: -0.52, angle: 0.42, angVel: 0, color: '#00f0ff' },
        right: { px: 312, py: 678, len: 76, rest: Math.PI - 0.42, active: Math.PI + 0.52, angle: Math.PI - 0.42, angVel: 0, color: '#ff2e93' }
      };

      this.resetRunState();
      this._bindEvents();

      this.lastTime = performance.now();
      this.acc = 0;
      this._loop = this._loop.bind(this);
      if (!document.hidden) {
        this._startLoop();
      }
    }

    _setupCanvasDpr() {
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(W * nextDpr);
      const targetH = Math.round(H * nextDpr);
      if (this.dpr !== nextDpr || this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.dpr = nextDpr;
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    _getGlowSprite(color) {
      if (!this.glowSprites[color]) {
        this.glowSprites[color] = createGlowSprite(color, 128);
      }
      return this.glowSprites[color];
    }

    _startLoop() {
      if (document.hidden || this.rafId !== null) return;
      this.lastTime = performance.now();
      this.acc = 0;
      this.rafId = requestAnimationFrame(this._loop);
    }

    _stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _releaseAllInputs() {
      this.input.left = false;
      this.input.right = false;
      this.input.launch = false;
      this.charge = 0;
      this.wasCharging = false;
      if (this.activeCanvasPointers) this.activeCanvasPointers.clear();
      if (this.dom.btnLeftFlip) this.dom.btnLeftFlip.classList.remove('active');
      if (this.dom.btnRightFlip) this.dom.btnRightFlip.classList.remove('active');
      if (this.dom.btnLaunch) this.dom.btnLaunch.classList.remove('active');
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this._releaseAllInputs();
      this.acc = 0;
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.state = 'playing';
      this.lastTime = performance.now();
      this.acc = 0;
      if (!document.hidden) this._startLoop();
    }

    togglePause() {
      if (this.state === 'playing') {
        this.pauseGame();
      } else if (this.state === 'paused') {
        this.resumeGame();
      }
    }

    _buildTableWalls() {
      const segs = [];
      // 顶部圆弧（把发射道顺滑导入主台面）
      const archSteps = 16;
      const cx = W * 0.5;
      const cy = 112;
      const rx = 224;
      const ry = 98;
      for (let i = 0; i < archSteps; i++) {
        const a1 = Math.PI + (i / archSteps) * Math.PI;
        const a2 = Math.PI + ((i + 1) / archSteps) * Math.PI;
        segs.push({
          ax: cx + Math.cos(a1) * rx,
          ay: cy + Math.sin(a1) * ry,
          bx: cx + Math.cos(a2) * rx,
          by: cy + Math.sin(a2) * ry,
          restitution: 0.86
        });
      }
      // 左侧外墙
      segs.push({ ax: 16, ay: 112, bx: 16, by: 616, restitution: 0.85 });
      // 右侧外墙（含发射道）
      segs.push({ ax: 464, ay: 112, bx: 464, by: 734, restitution: 0.85 });
      // 发射道底部
      segs.push({ ax: 424, ay: 734, bx: 464, by: 734, restitution: 0.5 });
      // 发射道内隔墙（顶部留出入口给弹珠飞入主台面）
      segs.push({ ax: 424, ay: 174, bx: 424, by: 734, restitution: 0.85 });

      // 左右下漏斗导轨 -> 导向挡板转轴
      segs.push({ ax: 16, ay: 616, bx: 132, by: 678, restitution: 0.8 });
      segs.push({ ax: 424, ay: 616, bx: 312, by: 678, restitution: 0.8 });

      // 左右中段弹性导向护墙
      segs.push({ ax: 16, ay: 455, bx: 44, by: 486, restitution: 0.95 });
      segs.push({ ax: 44, ay: 486, bx: 16, by: 520, restitution: 0.95 });
      segs.push({ ax: 424, ay: 455, bx: 396, by: 486, restitution: 0.95 });
      segs.push({ ax: 396, ay: 486, bx: 424, by: 520, restitution: 0.95 });

      return segs;
    }

    resetRunState() {
      this.score = 0;
      this.wave = 1;
      this.lives = 3;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.multTimer = 0;
      this.bumperHitsForRelic = 0;
      this.shieldCharges = 0;
      this.shake = 0;
      this.charge = 0;
      this.wasCharging = false;
      this.relics = {};
      this.balls = [];
      this.bricks = [];
      this.particles = [];
      this.floatTexts = [];
      this.lasers = [];
      this.elapsed = 0;

      this._spawnWaveBricks(1);
      this._spawnBallInLane();
      this._renderRelicBar();
      this._syncHud();
    }

    _spawnWaveBricks(wave) {
      this.bricks = [];
      const cols = 6;
      const rows = Math.min(4, 2 + Math.floor((wave - 1) / 2));
      const bw = 54;
      const bh = 26;
      const gapX = 6;
      const gapY = 7;
      const totalW = cols * bw + (cols - 1) * gapX;
      const startX = (PLAY_RIGHT - totalW) * 0.5 + 8;
      const startY = 108;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // 留出一点自然空隙让弹珠可以钻到砖块上方疯狂连撞
          if (r === 0 && (c === 0 || c === cols - 1)) continue;
          const isTNT = (r + c + wave) % 4 === 0;
          const baseHp = isTNT ? 1 : Math.min(4, 1 + Math.floor((wave + r) / 2));
          this.bricks.push({
            x: startX + c * (bw + gapX),
            y: startY + r * (bh + gapY),
            w: bw,
            h: bh,
            hp: baseHp,
            maxHp: baseHp,
            isTNT: isTNT,
            hitFlash: 0
          });
        }
      }
    }

    _spawnBallInLane() {
      this.balls.push({
        x: 444,
        y: 694,
        vx: 0,
        vy: 0,
        inLane: true,
        isSub: false,
        kind: this._getPrimaryBallKind(),
        trail: [],
        stuckTimer: 0
      });
    }

    _getPrimaryBallKind() {
      if (this.relics.fire_bomb) return 'fire';
      if (this.relics.black_hole) return 'blackhole';
      if (this.relics.laser_pierce) return 'laser';
      if (this.relics.split_ball) return 'split';
      return 'normal';
    }

    _bindEvents() {
      const openBoard = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal('neon-pinball');
        }
      };

      this.dom.btnStartGame.addEventListener('click', () => {
        this.audio.unlock();
        this.startNewRun();
      });
      this.dom.btnPlayAgain.addEventListener('click', () => {
        this.audio.unlock();
        this.startNewRun();
      });
      this.dom.btnRestart.addEventListener('click', () => {
        this.audio.unlock();
        this.startNewRun();
      });
      this.dom.btnLeaderboard.addEventListener('click', openBoard);
      this.dom.btnStartLeaderboard.addEventListener('click', openBoard);
      this.dom.btnOverLeaderboard.addEventListener('click', openBoard);
      if (this.dom.btnPause) {
        this.dom.btnPause.addEventListener('click', () => {
          this.togglePause();
        });
      }
      if (this.dom.btnResumeGame) {
        this.dom.btnResumeGame.addEventListener('click', () => {
          this.audio.unlock();
          this.resumeGame();
        });
      }
      if (this.dom.btnPauseRestart) {
        this.dom.btnPauseRestart.addEventListener('click', () => {
          this.audio.unlock();
          this.startNewRun();
        });
      }
      if (this.dom.btnPauseLeaderboard) {
        this.dom.btnPauseLeaderboard.addEventListener('click', openBoard);
      }

      this.dom.btnAudio.addEventListener('click', () => {
        this.audio.muted = !this.audio.muted;
        this.dom.btnAudio.textContent = this.audio.muted ? '🔇' : '🔊';
        if (!this.audio.muted) this.audio.unlock();
      });

      // 键盘控制
      window.addEventListener('keydown', (e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
          return;
        }
        if (e.code === 'KeyM') {
          this.dom.btnAudio.click();
          return;
        }
        if (e.code === 'KeyR' && this.state !== 'start') {
          this.audio.unlock();
          this.startNewRun();
          return;
        }
        if (this.state !== 'playing') return;
        this.audio.unlock();
        if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyZ') {
          if (!this.input.left) this.audio.playFlip();
          this.input.left = true;
          this.dom.btnLeftFlip.classList.add('active');
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Slash') {
          if (!this.input.right) this.audio.playFlip();
          this.input.right = true;
          this.dom.btnRightFlip.classList.add('active');
        } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
          this.input.launch = true;
          this.dom.btnLaunch.classList.add('active');
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyZ') {
          this.input.left = false;
          this.dom.btnLeftFlip.classList.remove('active');
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Slash') {
          this.input.right = false;
          this.dom.btnRightFlip.classList.remove('active');
        } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
          this.input.launch = false;
          this.dom.btnLaunch.classList.remove('active');
        }
      });

      window.addEventListener('blur', () => {
        this._releaseAllInputs();
        if (this.state === 'playing') {
          this.pauseGame();
        }
      });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this._releaseAllInputs();
          if (this.state === 'playing') {
            this.pauseGame();
          }
          this._stopLoop();
        } else {
          this.lastTime = performance.now();
          this.acc = 0;
          this._startLoop();
        }
      });

      window.addEventListener('resize', () => {
        this._setupCanvasDpr();
      });

      // 底部按钮触控/鼠标支持
      const bindHold = (el, key, onDownSound) => {
        const down = (ev) => {
          ev.preventDefault();
          if (this.state !== 'playing') return;
          try { if (el.setPointerCapture && ev.pointerId !== undefined) el.setPointerCapture(ev.pointerId); } catch (_) {}
          this.audio.unlock();
          if (!this.input[key] && onDownSound) this.audio.playFlip();
          this.input[key] = true;
          el.classList.add('active');
        };
        const up = (ev) => {
          if (ev && ev.cancelable) ev.preventDefault();
          try {
            if (el.releasePointerCapture && ev && ev.pointerId !== undefined && el.hasPointerCapture && el.hasPointerCapture(ev.pointerId)) {
              el.releasePointerCapture(ev.pointerId);
            }
          } catch (_) {}
          this.input[key] = false;
          el.classList.remove('active');
        };
        el.addEventListener('pointerdown', down);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('lostpointercapture', up);
      };
      bindHold(this.dom.btnLeftFlip, 'left', true);
      bindHold(this.dom.btnRightFlip, 'right', true);
      bindHold(this.dom.btnLaunch, 'launch', false);

      // 画布左右半区快捷触控
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        this.audio.unlock();
        const rect = this.canvas.getBoundingClientRect();
        const rx = (e.clientX - rect.left) / rect.width;
        const laneBall = this.balls.some((b) => b.inLane);
        if (laneBall && rx > 0.82) {
          this.activeCanvasPointers.set(e.pointerId, 'launch');
          this.input.launch = true;
        } else if (rx < 0.5) {
          this.activeCanvasPointers.set(e.pointerId, 'left');
          if (!this.input.left) this.audio.playFlip();
          this.input.left = true;
        } else {
          this.activeCanvasPointers.set(e.pointerId, 'right');
          if (!this.input.right) this.audio.playFlip();
          this.input.right = true;
        }
      });

      const releaseCanvasPtr = (e) => {
        const k = this.activeCanvasPointers.get(e.pointerId);
        if (!k) return;
        this.activeCanvasPointers.delete(e.pointerId);
        let stillHeld = false;
        this.activeCanvasPointers.forEach((v) => {
          if (v === k) stillHeld = true;
        });
        if (!stillHeld) this.input[k] = false;
      };
      window.addEventListener('pointerup', releaseCanvasPtr);
      window.addEventListener('pointercancel', releaseCanvasPtr);
    }

    startNewRun() {
      this._releaseAllInputs();
      this.resetRunState();
      this.state = 'playing';
      this.dom.startOverlay.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.dom.relicOverlay.classList.add('hidden');
      this.dom.gameOverOverlay.classList.add('hidden');
      if (this.dom.finalCoinsBanner) {
        this.dom.finalCoinsBanner.classList.add('hidden');
        this.dom.finalCoinsBanner.classList.remove('muted');
        this.dom.finalCoinsBanner.textContent = '';
      }
      this.lastTime = performance.now();
      this.acc = 0;
      if (!document.hidden) this._startLoop();
    }

    _openRelicPicker() {
      this.state = 'relicPick';
      this._releaseAllInputs();
      this.audio.playWaveClear();
      this.dom.relicModalTitle.textContent = '第 ' + this.wave + ' 波清空！挑选 1 项肉鸽遗物';

      // 随机抽 3 个不重复的遗物（优先未拥有的）
      const unowned = RELIC_POOL.filter((r) => !this.relics[r.id]);
      const pool = unowned.length >= 3 ? unowned.slice() : RELIC_POOL.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      const picks = pool.slice(0, 3);

      this.dom.relicChoices.innerHTML = picks
        .map(
          (r) =>
            '<button type="button" class="relic-card" data-id="' +
            r.id +
            '" style="--rc-color:' +
            r.color +
            ';--rc-glow:' +
            r.glow +
            '">' +
            '<div class="relic-icon">' +
            r.icon +
            '</div>' +
            '<div class="relic-name">' +
            r.name +
            '</div>' +
            '<div class="relic-desc">' +
            r.desc +
            '</div>' +
            '</button>'
        )
        .join('');

      this.dom.relicChoices.querySelectorAll('.relic-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          this._applyRelic(id);
          this.dom.relicOverlay.classList.add('hidden');
          this.wave += 1;
          this._spawnWaveBricks(this.wave);
          this.balls.forEach((b) => {
            b.kind = this._getPrimaryBallKind();
          });
          this.state = 'playing';
          this._syncHud();
        });
      });

      this.dom.relicOverlay.classList.remove('hidden');
    }

    _applyRelic(id) {
      this.relics[id] = (this.relics[id] || 0) + 1;
      if (id === 'chrono_mult') {
        this.lives = Math.min(5, this.lives + 1);
      }
      if (id === 'rebound_shield') {
        this.shieldCharges = Math.min(2, this.shieldCharges + 1);
      }
      this._renderRelicBar();
    }

    _renderRelicBar() {
      const owned = RELIC_POOL.filter((r) => this.relics[r.id]);
      this.dom.relicBar.innerHTML = owned
        .map((r) => '<span class="relic-tag">' + r.icon + ' ' + r.name + (this.relics[r.id] > 1 ? ' ×' + this.relics[r.id] : '') + '</span>')
        .join('');
    }

    _addScore(basePts, x, y, color) {
      const mult = (this.multTimer > 0 ? 3 : 1) * (this.relics.black_hole ? 1.35 : 1);
      const comboBonus = 1 + Math.min(2.5, this.combo * 0.08);
      const pts = Math.round(basePts * mult * comboBonus);
      this.score += pts;
      this.combo += 1;
      this.comboTimer = 2.6;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      if (this.floatTexts.length >= MAX_FLOAT_TEXTS) {
        this.floatTexts.shift();
      }
      this.floatTexts.push({
        x: x,
        y: y,
        text: '+' + pts,
        color: color || '#00f0ff',
        life: 0.72,
        maxLife: 0.72
      });
    }

    _spawnSparks(x, y, color, count) {
      if (this.particles.length >= MAX_PARTICLES) {
        const evict = Math.min(count, this.particles.length);
        this.particles.splice(0, evict);
      }
      const allowed = Math.min(count, MAX_PARTICLES - this.particles.length);
      for (let i = 0; i < allowed; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 210;
        this.particles.push({
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 2 + Math.random() * 2.8,
          color: color,
          life: 0.35 + Math.random() * 0.28,
          maxLife: 0.63
        });
      }
    }

    _triggerBrickHit(brick, ball, fromExplosion) {
      if (!brick || brick.hp <= 0) return;
      brick.hp -= 1;
      brick.hitFlash = 1;
      const cx = brick.x + brick.w * 0.5;
      const cy = brick.y + brick.h * 0.5;

      if (brick.hp <= 0) {
        const pts = brick.isTNT ? 180 : 120;
        this._addScore(pts, cx, cy, brick.isTNT ? '#ff7a2f' : '#ffd43b');
        this._spawnSparks(cx, cy, brick.isTNT ? '#ff7a2f' : '#00f0ff', brick.isTNT ? 18 : 11);
        this.audio.playBrick(true, this.combo);
        this.shake = Math.min(10, this.shake + (brick.isTNT ? 5.5 : 2.5));

        // TNT 连锁爆炸
        if (brick.isTNT && !fromExplosion) {
          this.bricks.forEach((other) => {
            if (other !== brick && other.hp > 0) {
              const d = Math.hypot(other.x + other.w * 0.5 - cx, other.y + other.h * 0.5 - cy);
              if (d < 84) {
                this._triggerBrickHit(other, ball, true);
              }
            }
          });
        }

        // 激光穿透遗物
        if (this.relics.laser_pierce && !fromExplosion) {
          this.lasers.push({ x1: cx, y1: 60, x2: cx, y2: cy + 40, color: '#39ff7a', life: 0.22 });
          this.bricks.forEach((other) => {
            if (other !== brick && other.hp > 0 && Math.abs(other.x + other.w * 0.5 - cx) < 26) {
              this._triggerBrickHit(other, ball, true);
            }
          });
        }

        // 烈焰爆破遗物
        if (this.relics.fire_bomb && !fromExplosion) {
          this._spawnSparks(cx, cy, '#ff7a2f', 14);
          this.bricks.forEach((other) => {
            if (other !== brick && other.hp > 0) {
              const d = Math.hypot(other.x + other.w * 0.5 - cx, other.y + other.h * 0.5 - cy);
              if (d < 74) {
                this._triggerBrickHit(other, ball, true);
              }
            }
          });
        }
      } else {
        this._addScore(45, cx, cy, '#a5f3fc');
        this._spawnSparks(cx, cy, '#a5f3fc', 5);
        this.audio.playBrick(false, this.combo);
      }
    }

    _stepPhysics(dt) {
      this.elapsed += dt;
      this.portal.spin += dt * 2.8;
      if (this.portal.cooldown > 0) this.portal.cooldown = Math.max(0, this.portal.cooldown - dt);
      if (this.multTimer > 0) this.multTimer = Math.max(0, this.multTimer - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);

      // 发射器蓄力与松手发射（仅当弹珠确实接触底部弹簧板时才允许蓄力/弹出）
      const isOnPlunger = (b) => b.inLane && b.x >= PLAY_RIGHT + BALL_R - 2 && b.y >= 672;
      const hasPlungerBall = this.balls.some(isOnPlunger);
      if (hasPlungerBall) {
        if (this.input.launch) {
          this.charge = Math.min(1, this.charge + dt * 1.45);
          this.wasCharging = true;
        } else if (this.wasCharging) {
          const power = 1140 + Math.max(0.25, this.charge) * 320;
          let launched = false;
          this.balls.forEach((b) => {
            if (isOnPlunger(b)) {
              b.vy = -power;
              b.vx = 0;
              launched = true;
            }
          });
          if (launched) this.audio.playLaunch();
          this.charge = 0;
          this.wasCharging = false;
        }
      } else {
        this.charge = 0;
        this.wasCharging = false;
      }

      // 物理子步推进（防穿墙）
      const subDt = dt / SUBSTEPS;
      const flipSpeed = this.relics.overcharge_coils ? 21 : 17.5;
      const flipBoost = this.relics.overcharge_coils ? 1.22 : 1.0;

      for (let s = 0; s < SUBSTEPS; s++) {
        // 更新挡板角度
        ['left', 'right'].forEach((side) => {
          const f = this.flippers[side];
          const pressed = side === 'left' ? this.input.left : this.input.right;
          const target = pressed ? f.active : f.rest;
          const prev = f.angle;
          const diff = target - f.angle;
          const maxStep = flipSpeed * subDt;
          if (Math.abs(diff) <= maxStep) {
            f.angle = target;
          } else {
            f.angle += Math.sign(diff) * maxStep;
          }
          f.angVel = (f.angle - prev) / subDt;
        });

        // 更新每颗弹珠
        for (let i = 0; i < this.balls.length; i++) {
          const b = this.balls[i];
          b.vy += GRAVITY * subDt;

          // 黑洞引力遗物：轻微牵引靠近砖块
          if (this.relics.black_hole && !b.inLane && b.y < 320 && this.bricks.length > 0) {
            let best = null;
            let bestD = 110;
            for (let k = 0; k < this.bricks.length; k++) {
              const br = this.bricks[k];
              if (br.hp <= 0) continue;
              const d = Math.hypot(br.x + br.w * 0.5 - b.x, br.y + br.h * 0.5 - b.y);
              if (d < bestD) {
                bestD = d;
                best = br;
              }
            }
            if (best) {
              const dx = best.x + best.w * 0.5 - b.x;
              const dy = best.y + best.h * 0.5 - b.y;
              const inv = 1 / Math.max(12, bestD);
              b.vx += dx * inv * 190 * subDt;
              b.vy += dy * inv * 190 * subDt;
            }
          }

          b.x += b.vx * subDt;
          b.y += b.vy * subDt;

          // 离开右侧发射道后锁闭单向门
          if (b.inLane && b.x < PLAY_RIGHT - BALL_R - 2) {
            b.inLane = false;
          }

          // 单向门阻挡（已进入主台面的球不会倒退进发射道）
          if (!b.inLane && b.y < 176 && b.x + BALL_R > PLAY_RIGHT) {
            b.x = PLAY_RIGHT - BALL_R;
            if (b.vx > 0) b.vx = -b.vx * 0.85;
          }

          // 静态墙体碰撞
          for (let w = 0; w < this.walls.length; w++) {
            const seg = this.walls[w];
            const cp = closestPointOnSegment(b.x, b.y, seg.ax, seg.ay, seg.bx, seg.by);
            const dx = b.x - cp.x;
            const dy = b.y - cp.y;
            const dist = Math.hypot(dx, dy);
            if (dist < BALL_R && dist > 1e-5) {
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = cp.x + nx * BALL_R;
              b.y = cp.y + ny * BALL_R;
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= (1 + seg.restitution) * vn * nx;
                b.vy -= (1 + seg.restitution) * vn * ny;
              }
            }
          }

          // Slingshots（左右下弹力三角斜边）
          for (let sl = 0; sl < this.slingshots.length; sl++) {
            const seg = this.slingshots[sl];
            const cp = closestPointOnSegment(b.x, b.y, seg.ax, seg.ay, seg.bx, seg.by);
            const dx = b.x - cp.x;
            const dy = b.y - cp.y;
            const dist = Math.hypot(dx, dy);
            if (dist < BALL_R + 3 && dist > 1e-5) {
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = cp.x + nx * (BALL_R + 3);
              b.y = cp.y + ny * (BALL_R + 3);
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                const kick = Math.max(360, -vn * 1.35);
                b.vx += nx * kick;
                b.vy += ny * kick;
                seg.pulse = 1;
                this._addScore(40, cp.x, cp.y, seg.color);
                this._spawnSparks(cp.x, cp.y, seg.color, 6);
                this.audio.playBumper(this.combo);
              }
            }
          }

          // 挡板胶囊碰撞
          ['left', 'right'].forEach((side) => {
            const f = this.flippers[side];
            const tx = f.px + Math.cos(f.angle) * f.len;
            const ty = f.py + Math.sin(f.angle) * f.len;
            const cp = closestPointOnSegment(b.x, b.y, f.px, f.py, tx, ty);
            const dx = b.x - cp.x;
            const dy = b.y - cp.y;
            const dist = Math.hypot(dx, dy);
            const minR = BALL_R + 7;
            if (dist < minR && dist > 1e-5) {
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = cp.x + nx * minR;
              b.y = cp.y + ny * minR;

              // 计算接触点因挡板旋转产生的切向线速度
              const rx = cp.x - f.px;
              const ry = cp.y - f.py;
              const surfVx = -f.angVel * ry * flipBoost;
              const surfVy = f.angVel * rx * flipBoost;
              const relVx = b.vx - surfVx;
              const relVy = b.vy - surfVy;
              const vn = relVx * nx + relVy * ny;
              if (vn < 0) {
                const rest = Math.abs(f.angVel) > 1 ? 0.92 : 0.62;
                b.vx -= (1 + rest) * vn * nx;
                b.vy -= (1 + rest) * vn * ny;
                if (Math.abs(f.angVel) > 1) {
                  b.vx += surfVx * 0.42;
                  b.vy += surfVy * 0.42;
                  this._spawnSparks(cp.x, cp.y, f.color, 5);
                }
              }
            }
          });

          // 圆形发光弹柱碰撞
          for (let bp = 0; bp < this.bumpers.length; bp++) {
            const bmp = this.bumpers[bp];
            const dx = b.x - bmp.x;
            const dy = b.y - bmp.y;
            const dist = Math.hypot(dx, dy);
            const minD = BALL_R + bmp.r;
            if (dist < minD && dist > 1e-5) {
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = bmp.x + nx * minD;
              b.y = bmp.y + ny * minD;
              const kick = (this.relics.overcharge_coils ? 560 : 490) + Math.min(140, this.combo * 8);
              b.vx = nx * kick;
              b.vy = ny * kick;
              bmp.pulse = 1;
              this.shake = Math.min(8, this.shake + 2.2);
              const pts = this.relics.overcharge_coils ? bmp.pts * 2 : bmp.pts;
              this._addScore(pts, bmp.x, bmp.y - bmp.r, bmp.color);
              this._spawnSparks(bmp.x + nx * bmp.r, bmp.y + ny * bmp.r, bmp.color, 10);
              this.audio.playBumper(this.combo);

              // 遗物触发计数
              this.bumperHitsForRelic += 1;
              if (this.relics.rebound_shield && this.bumperHitsForRelic % 3 === 0) {
                this.shieldCharges = Math.min(2, this.shieldCharges + 1);
              }
              if (this.relics.split_ball && this.bumperHitsForRelic % 4 === 0 && this.balls.length < 4) {
                this.balls.push({
                  x: b.x,
                  y: b.y,
                  vx: -b.vx * 0.85 + (Math.random() - 0.5) * 140,
                  vy: b.vy,
                  inLane: false,
                  isSub: true,
                  kind: 'split',
                  trail: [],
                  stuckTimer: 0
                });
                this._spawnSparks(b.x, b.y, '#00f0ff', 12);
              }
            }
          }

          // 旋转 ×3 倍率传送门
          if (!b.inLane && this.portal.cooldown <= 0) {
            const pd = Math.hypot(b.x - this.portal.x, b.y - this.portal.y);
            if (pd < this.portal.r) {
              this.portal.cooldown = 1.2;
              this.multTimer = this.relics.chrono_mult ? 16 : 9;
              this._addScore(250, this.portal.x, this.portal.y - 20, '#b469ff');
              this._spawnSparks(this.portal.x, this.portal.y, '#b469ff', 16);
              this.audio.playPortal();
              b.vx = -220 - Math.random() * 140;
              b.vy = -340 - Math.random() * 100;
            }
          }

          // 顶部砖块 AABB 碰撞
          for (let k = 0; k < this.bricks.length; k++) {
            const br = this.bricks[k];
            if (br.hp <= 0) continue;
            const cx = clamp(b.x, br.x, br.x + br.w);
            const cy = clamp(b.y, br.y, br.y + br.h);
            const dx = b.x - cx;
            const dy = b.y - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq < BALL_R * BALL_R) {
              const dist = Math.sqrt(distSq) || 0.001;
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = cx + nx * BALL_R;
              b.y = cy + ny * BALL_R;
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= 1.92 * vn * nx;
                b.vy -= 1.92 * vn * ny;
              }
              this._triggerBrickHit(br, b, false);
            }
          }

          // 底洞护盾反弹
          if (!b.inLane && this.shieldCharges > 0 && b.y + BALL_R >= 716 && b.x > 140 && b.x < 306 && b.vy > 0) {
            b.y = 716 - BALL_R;
            b.vy = -Math.max(540, Math.abs(b.vy) * 1.15);
            b.vx += (Math.random() - 0.5) * 120;
            this.shieldCharges -= 1;
            this._spawnSparks(b.x, 716, '#38bdf8', 14);
            this.audio.playPortal();
          }

          // 限速（发射道允许更高初速冲过顶拱，主台面维持可控速度）
          const speedLimit = b.inLane ? MAX_SPEED : PLAY_MAX_SPEED;
          const spd = Math.hypot(b.vx, b.vy);
          if (spd > speedLimit) {
            const ratio = speedLimit / spd;
            b.vx *= ratio;
            b.vy *= ratio;
          }
        }
      }

      // 清理已击碎砖块
      this.bricks = this.bricks.filter((br) => br.hp > 0);
      this.bricks.forEach((br) => {
        if (br.hitFlash > 0) br.hitFlash = Math.max(0, br.hitFlash - dt * 5);
      });

      // 更新弹柱/斜边脉冲、拖尾、防卡死检测、掉落结算
      this.bumpers.forEach((bmp) => {
        if (bmp.pulse > 0) bmp.pulse = Math.max(0, bmp.pulse - dt * 4.5);
      });
      this.slingshots.forEach((sl) => {
        if (sl.pulse > 0) sl.pulse = Math.max(0, sl.pulse - dt * 5);
      });

      for (let i = this.balls.length - 1; i >= 0; i--) {
        const b = this.balls[i];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 11) b.trail.shift();

        // 防卡死保护
        if (!b.inLane) {
          if (Math.hypot(b.vx, b.vy) < 22) {
            b.stuckTimer += dt;
            if (b.stuckTimer > 1.1) {
              b.vx = (Math.random() < 0.5 ? -1 : 1) * 180;
              b.vy = -260;
              b.stuckTimer = 0;
            }
          } else {
            b.stuckTimer = 0;
          }
        }

        // 掉入底洞
        if (b.y - BALL_R > H + 12) {
          this.balls.splice(i, 1);
          if (this.balls.length === 0) {
            this.audio.playDrain();
            this.lives -= 1;
            this.combo = 0;
            if (this.lives <= 0) {
              this._finishRun();
              return;
            }
            this._spawnBallInLane();
          }
        }
      }

      // 粒子与飘字更新
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.y -= 36 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }
      for (let i = this.lasers.length - 1; i >= 0; i--) {
        this.lasers[i].life -= dt;
        if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
      }

      // 检测波次清空 -> 弹肉鸽三选一
      if (this.bricks.length === 0 && this.state === 'playing') {
        this._addScore(500 * this.wave, PLAY_RIGHT * 0.5, 210, '#ffd43b');
        this._openRelicPicker();
      }

      this._syncHud();
    }

    _finishRun() {
      this.state = 'gameover';
      this._releaseAllInputs();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.dom.finalScore.textContent = this.score.toLocaleString();
      this.dom.finalWave.textContent = String(this.wave);
      this.dom.finalCombo.textContent = String(this.maxCombo);
      const relicCount = Object.keys(this.relics).length;
      this.dom.finalSummary.textContent =
        '本次共解锁 ' + relicCount + ' 种肉鸽强化，最高连击 x' + this.maxCombo + '！';

      let submitRes = null;
      if (window.PlayroomStore) {
        const submitFn = typeof window.PlayroomStore.submitScore === 'function'
          ? window.PlayroomStore.submitScore
          : (typeof window.PlayroomStore.recordScore === 'function' ? window.PlayroomStore.recordScore : null);
        if (submitFn) {
          submitRes = submitFn.call(window.PlayroomStore, 'neon-pinball', this.score, {
            wave: this.wave,
            maxCombo: this.maxCombo,
            relics: relicCount
          });
        }
      }
      this._renderCoinsBanner(submitRes && submitRes.coins ? submitRes.coins : null);
      this.dom.gameOverOverlay.classList.remove('hidden');
    }

    _renderCoinsBanner(coins) {
      const el = this.dom.finalCoinsBanner;
      if (!el) return;
      if (!coins) {
        el.classList.add('hidden');
        el.classList.remove('muted');
        el.textContent = '';
        return;
      }
      const earned = Math.max(0, Math.floor(Number(coins.earned) || 0));
      if (earned > 0) {
        let msg = '🪙 本局获得 +' + earned + ' 奶盖币';
        if (coins.pbBonus && coins.pbBonus > 0) {
          msg += '（含新纪录奖励 +' + coins.pbBonus + '）';
        }
        if (coins.reason === 'capped_ok') {
          msg += ' · 已达今日上限';
        }
        el.textContent = msg;
        el.classList.remove('muted');
        el.classList.remove('hidden');
      } else {
        let hint = '';
        if (coins.reason === 'daily_cap') {
          hint = '🪙 今日全站奶盖币已达上限';
        } else if (coins.reason === 'game_daily_cap') {
          hint = '🪙 本游戏今日奶盖币已达上限';
        } else if (coins.reason === 'cooldown') {
          hint = '🪙 奶盖币发放冷却中，稍后再试';
        } else if (coins.reason === 'below_min_score') {
          hint = '🪙 得分达标后即可获得奶盖币奖励';
        }
        if (hint) {
          el.textContent = hint;
          el.classList.add('muted');
          el.classList.remove('hidden');
        } else {
          el.classList.add('hidden');
          el.classList.remove('muted');
          el.textContent = '';
        }
      }
    }

    _syncHud() {
      this.dom.hudScore.textContent = this.score.toLocaleString();
      this.dom.hudWave.textContent = String(this.wave);
      this.dom.hudBalls.textContent = '♥'.repeat(Math.max(0, this.lives)) || '—';
      if (this.combo >= 2 || this.multTimer > 0) {
        this.dom.hudCombo.classList.remove('hidden');
        this.dom.hudCombo.textContent =
          (this.multTimer > 0 ? '×3 倍率 · ' : '') + 'x' + Math.max(1, this.combo) + ' COMBO';
      } else {
        this.dom.hudCombo.classList.add('hidden');
      }
    }

    _render() {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, W, H);

      // 震屏偏移
      if (this.shake > 0.1) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      // 1. 深午夜网格底图
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0d092b');
      bg.addColorStop(0.55, '#09061e');
      bg.addColorStop(1, '#120829');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 24; x < W; x += 32) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = 24; y < H; y += 32) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      // 2. 霓虹台面墙体（双层霓虹管绘法，零阴影开销）
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.walls.length; i++) {
        const s = this.walls[i];
        ctx.moveTo(s.ax, s.ay);
        ctx.lineTo(s.bx, s.by);
      }
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.18)';
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = '#6c5ce7';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#b4f0ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 3. 发射道弹簧可视化
      const springTop = 708 + this.charge * 18;
      ctx.save();
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(431, springTop, 26, 6);
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const sy = springTop + 6 + k * ((734 - springTop - 6) / 5);
        ctx.moveTo(434, sy);
        ctx.lineTo(454, sy + 2);
      }
      ctx.stroke();
      if (this.balls.some((b) => b.inLane && b.y >= 672)) {
        ctx.font = '700 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 212, 59, 0.85)';
        ctx.fillText('按住发射', 444, 650);
      }
      ctx.restore();

      // 4. 顶部 TNT / 霓虹砖阵（深色玻璃内核 + 高饱和亮边框 + 顶部高光条 + TNT 脉冲内框）
      const tntPulse = 0.45 + 0.45 * Math.sin(this.elapsed * 7.5);
      for (let i = 0; i < this.bricks.length; i++) {
        const br = this.bricks[i];
        ctx.save();
        const stroke = br.isTNT ? '#ff7a2f' : (br.hp >= 3 ? '#ff2e93' : br.hp === 2 ? '#b469ff' : '#00f0ff');
        const fill = br.hitFlash > 0.2 ? '#ffffff' : (br.isTNT ? '#3a1210' : '#141033');

        // 深色玻璃内核 + 亮边框
        drawRoundedRect(ctx, br.x, br.y, br.w, br.h, 5);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 顶部玻璃高光条
        if (br.hitFlash <= 0.2) {
          drawRoundedRect(ctx, br.x + 3, br.y + 2.5, br.w - 6, 4.5, 2);
          ctx.fillStyle = br.isTNT ? 'rgba(255, 214, 102, 0.28)' : 'rgba(255, 255, 255, 0.22)';
          ctx.fill();
        }

        // TNT 脉冲橙红内框
        if (br.isTNT && br.hitFlash <= 0.2) {
          drawRoundedRect(ctx, br.x + 3.5, br.y + 3.5, br.w - 7, br.h - 7, 3);
          ctx.strokeStyle = 'rgba(255, 92, 36, ' + tntPulse.toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.font = '800 11px Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = br.isTNT ? '#ffd166' : '#eef4ff';
        ctx.fillText(br.isTNT ? 'TNT' : String(br.hp), br.x + br.w * 0.5, br.y + br.h * 0.5 + 0.5);
        ctx.restore();
      }

      // 5. 旋转 ×3 倍率传送门
      ctx.save();
      ctx.translate(this.portal.x, this.portal.y);
      ctx.rotate(this.portal.spin);
      const pGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, this.portal.r);
      pGrad.addColorStop(0, '#00f0ff');
      pGrad.addColorStop(0.6, '#8b5cf6');
      pGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(0, 0, this.portal.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, this.portal.r - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '800 12px Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.multTimer > 0 ? '×3 ON' : '×3', this.portal.x, this.portal.y);
      ctx.restore();

      // 6. 圆形发光弹柱（离屏径向发光贴图 + 脉冲缩放）
      for (let i = 0; i < this.bumpers.length; i++) {
        const bmp = this.bumpers[i];
        const r = bmp.r + bmp.pulse * 5;
        const haloR = r * (1.75 + bmp.pulse * 0.45);
        const sprite = this._getGlowSprite(bmp.color);
        ctx.save();
        ctx.globalAlpha = 0.72 + bmp.pulse * 0.28;
        ctx.drawImage(sprite, bmp.x - haloR, bmp.y - haloR, haloR * 2, haloR * 2);

        ctx.globalAlpha = 1;
        ctx.fillStyle = '#181438';
        ctx.strokeStyle = bmp.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = bmp.color;
        ctx.globalAlpha = 0.25 + bmp.pulse * 0.45;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, r - 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.font = '800 11px Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('+' + (this.relics.overcharge_coils ? bmp.pts * 2 : bmp.pts), bmp.x, bmp.y);
        ctx.restore();
      }

      // 7. 左右弹力斜边（双层霓虹管绘法）
      for (let i = 0; i < this.slingshots.length; i++) {
        const sl = this.slingshots[i];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sl.ax, sl.ay);
        ctx.lineTo(sl.bx, sl.by);
        ctx.strokeStyle = hexToRgba(sl.color, 0.24 + sl.pulse * 0.22);
        ctx.lineWidth = 12 + sl.pulse * 6;
        ctx.stroke();
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = 5 + sl.pulse * 2;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6 + sl.pulse * 0.8;
        ctx.stroke();
        ctx.restore();
      }

      // 8. 底洞护盾能量条（双层霓虹管绘法）
      if (this.shieldCharges > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(148, 716);
        ctx.lineTo(296, 716);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#e0f7ff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      }

      // 9. 左右霓虹弹簧挡板（双层霓虹管绘法）
      ['left', 'right'].forEach((side) => {
        const f = this.flippers[side];
        const tx = f.px + Math.cos(f.angle) * f.len;
        const ty = f.py + Math.sin(f.angle) * f.len;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(f.px, f.py);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = hexToRgba(f.color, 0.24);
        ctx.lineWidth = 22;
        ctx.stroke();
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.fillStyle = '#09061e';
        ctx.beginPath();
        ctx.arc(f.px, f.py, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 10. 激光光束（双层霓虹管绘法）
      for (let i = 0; i < this.lasers.length; i++) {
        const ls = this.lasers[i];
        const ratio = Math.max(0.1, ls.life / 0.22);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ls.x1, ls.y1);
        ctx.lineTo(ls.x2, ls.y2);
        ctx.strokeStyle = hexToRgba(ls.color, 0.28);
        ctx.lineWidth = 12 * ratio;
        ctx.stroke();
        ctx.strokeStyle = ls.color;
        ctx.lineWidth = 4.5 * ratio;
        ctx.stroke();
        ctx.strokeStyle = '#eafff0';
        ctx.lineWidth = 1.6 * ratio;
        ctx.stroke();
        ctx.restore();
      }

      // 11. 弹珠与彗星拖尾（离屏径向发光贴图 + 高光内核）
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        const bColor =
          b.kind === 'fire' ? '#ff7a2f' :
          b.kind === 'blackhole' ? '#b469ff' :
          b.kind === 'laser' ? '#39ff7a' :
          b.isSub ? '#ff6ec7' : '#00f0ff';

        // 拖尾
        for (let t = 0; t < b.trail.length; t++) {
          const pt = b.trail[t];
          const ratio = (t + 1) / b.trail.length;
          ctx.fillStyle = bColor;
          ctx.globalAlpha = ratio * 0.34;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, BALL_R * ratio * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.save();
        const ballHaloR = BALL_R * 2.4;
        const sprite = this._getGlowSprite(bColor);
        ctx.drawImage(sprite, b.x - ballHaloR, b.y - ballHaloR, ballHaloR * 2, ballHaloR * 2);

        const grad = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, BALL_R);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, bColor);
        grad.addColorStop(1, '#1a103d');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 12. 粒子与飘字
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = 0; i < this.floatTexts.length; i++) {
        const ft = this.floatTexts[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '800 14px Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();
    }

    _loop(now) {
      if (document.hidden) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (this.state === 'playing') {
        this.acc += dt;
        let steps = 0;
        while (this.acc >= FIXED_DT && steps < 6) {
          this._stepPhysics(FIXED_DT);
          this.acc -= FIXED_DT;
          steps++;
          if (this.state !== 'playing') {
            this.acc = 0;
            break;
          }
        }
      }
      this._render();
      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new NeonPinballGame();
  });
})();
