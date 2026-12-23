(() => {
  'use strict';

  const GAME_ID = 'save-naiwa';
  const LOGICAL_W = 1280;
  const LOGICAL_H = 720;
  const DEFEND_SECONDS = 6.0;
  const GRAVITY = 860;
  const SUBSTEPS = 6;
  const LINE_RADIUS = 7.5;
  const DOG_RADIUS = 30;
  const BEE_RADIUS = 15;
  const SAMPLE_DIST = 16;

  // -------------------- 几何与向量工具 --------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function distSq(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby;
    if (len2 < 1e-8) return { x: ax, y: ay, t: 0 };
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t, t };
  }

  // 构建水平/旋转矩形为逆时针凸多边形（以屏幕坐标系顺时针顶点）
  function makeRectPoly(x, y, w, h) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h }
    ];
  }

  // 根据两点和厚度构建斜坡多边形（从 A 到 B 为顶面，向下延展 thickness）
  function makeSlopePoly(ax, ay, bx, by, thickness) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    // 屏幕坐标系 y 向下，向右的向量 (dx, dy) 的向下法线为 (-dy/len, dx/len)
    let nx = -dy / len;
    let ny = dx / len;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const pts = [
      { x: ax, y: ay },
      { x: bx, y: by },
      { x: bx + nx * thickness, y: by + ny * thickness },
      { x: ax + nx * thickness, y: ay + ny * thickness }
    ];
    // 保证顺时针绕序（屏幕坐标下 signedArea > 0）
    if (polySignedArea(pts) < 0) pts.reverse();
    return pts;
  }

  function polySignedArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      a += p1.x * p2.y - p2.x * p1.y;
    }
    return a * 0.5;
  }

  function pointInConvexPoly(px, py, pts) {
    // pts 为屏幕坐标顺时针绕序，内部满足 (p2 - p1) x (p - p1) >= 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
      if (cross < -0.001) return false;
    }
    return true;
  }

  // 圆 (cx, cy, r) 与凸多边形 pts 的碰撞检测，返回法线指向圆外的 { nx, ny, pen, qx, qy }
  function circleVsConvexPoly(cx, cy, r, pts) {
    let minD2 = Infinity;
    let bestQx = 0;
    let bestQy = 0;
    let bestEdgeNx = 0;
    let bestEdgeNy = 0;

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const q = closestPointOnSegment(cx, cy, a.x, a.y, b.x, b.y);
      const d2 = distSq(cx, cy, q.x, q.y);
      if (d2 < minD2) {
        minD2 = d2;
        bestQx = q.x;
        bestQy = q.y;
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const elen = Math.hypot(ex, ey) || 1;
        // 顺时针多边形的外法线为 (ey, -ex)
        bestEdgeNx = ey / elen;
        bestEdgeNy = -ex / elen;
      }
    }

    const inside = pointInConvexPoly(cx, cy, pts);
    const dist = Math.sqrt(minD2);
    if (inside) {
      return {
        nx: bestEdgeNx,
        ny: bestEdgeNy,
        pen: r + dist,
        qx: bestQx,
        qy: bestQy
      };
    }
    if (dist >= r) return null;
    let nx = bestEdgeNx;
    let ny = bestEdgeNy;
    if (dist > 1e-5) {
      nx = (cx - bestQx) / dist;
      ny = (cy - bestQy) / dist;
    }
    return {
      nx,
      ny,
      pen: r - dist,
      qx: bestQx,
      qy: bestQy
    };
  }

  // -------------------- 10 个循序渐进的地形关卡 --------------------
  const LEVELS = [
    {
      name: '初遇蜂巢',
      tip: '🖌️ 画一个结实的拱门罩住奶蛙，挡住上方虎头蜂死守 6 秒！',
      maxInk: 520,
      dog: { x: 640, y: 506 },
      hives: [{ x: 640, y: 152, count: 12, speed: 325 }],
      lavaY: 642,
      platforms: [
        { pts: makeRectPoly(350, 540, 580, 120), style: 'grass' },
        { pts: makeRectPoly(0, 420, 125, 250), style: 'cliff' },
        { pts: makeRectPoly(1155, 420, 125, 250), style: 'cliff' }
      ],
      anchors: [],
      spikes: []
    },
    {
      name: '岩浆孤岛',
      tip: '🌋 孤岛很窄！画个卡住岛边缘的低重心罩子，别被蜜蜂连罩带蛙推进岩浆！',
      maxInk: 510,
      dog: { x: 640, y: 496 },
      hives: [{ x: 640, y: 148, count: 15, speed: 345 }],
      lavaY: 640,
      platforms: [
        { pts: makeRectPoly(500, 530, 280, 130), style: 'grass' },
        { pts: makeRectPoly(0, 450, 110, 220), style: 'cliff' },
        { pts: makeRectPoly(1170, 450, 110, 220), style: 'cliff' }
      ],
      anchors: [],
      spikes: []
    },
    {
      name: '悬崖斜坡',
      tip: '⛰️ 奶蛙在斜坡上会往下滚！一笔既要挡住蜜蜂，又要兜住奶蛙别滑进岩浆！',
      maxInk: 590,
      dog: { x: 455, y: 392 },
      hives: [{ x: 760, y: 152, count: 15, speed: 345 }],
      lavaY: 640,
      platforms: [
        { pts: makeRectPoly(120, 355, 165, 310), style: 'grass' },
        { pts: makeSlopePoly(275, 360, 740, 535, 65), style: 'wood' },
        { pts: makeRectPoly(1120, 430, 160, 240), style: 'cliff' }
      ],
      anchors: [{ x: 325, y: 318, r: 12 }],
      spikes: []
    },
    {
      name: '尖刺夹击',
      tip: '⚠️ 平台两侧都是寒光尖刺！精巧画弧罩住奶蛙，千万别把奶蛙挤向尖刺！',
      maxInk: 510,
      dog: { x: 640, y: 514 },
      hives: [{ x: 790, y: 155, count: 16, speed: 355 }],
      lavaY: 655,
      platforms: [
        { pts: makeRectPoly(300, 548, 680, 120), style: 'grass' }
      ],
      anchors: [],
      spikes: [
        { x: 320, y: 548, w: 155, h: 30, dir: 'up' },
        { x: 805, y: 548, w: 155, h: 30, dir: 'up' }
      ]
    },
    {
      name: '双蜂夹攻',
      tip: '🐝 左右双蜂巢同时俯冲夹击！画一个完整对称的厚实护盾牢牢封死两侧！',
      maxInk: 580,
      dog: { x: 640, y: 510 },
      hives: [
        { x: 310, y: 185, count: 10, speed: 350 },
        { x: 970, y: 185, count: 10, speed: 350 }
      ],
      lavaY: 642,
      platforms: [
        { pts: makeRectPoly(390, 544, 500, 120), style: 'grass' },
        { pts: makeRectPoly(0, 440, 110, 220), style: 'cliff' },
        { pts: makeRectPoly(1170, 440, 110, 220), style: 'cliff' }
      ],
      anchors: [],
      spikes: []
    },
    {
      name: '独木悬桥',
      tip: '🪵 下方全是大片岩浆！借助上方木桩锚点勾住护盾，或者稳稳扣在悬空石墩上！',
      maxInk: 660,
      dog: { x: 640, y: 486 },
      hives: [{ x: 640, y: 148, count: 17, speed: 360 }],
      lavaY: 635,
      platforms: [
        { pts: makeRectPoly(540, 520, 200, 46), style: 'stone' }
      ],
      anchors: [
        { x: 465, y: 372, r: 13 },
        { x: 815, y: 372, r: 13 }
      ],
      spikes: []
    },
    {
      name: '滚石V谷',
      tip: '🔥 双斜坡中间是岩浆深渊！一笔勾住木桩挡住滑落并护住头顶，化解双重危机！',
      maxInk: 690,
      dog: { x: 390, y: 404 },
      hives: [
        { x: 430, y: 152, count: 10, speed: 355 },
        { x: 860, y: 165, count: 9, speed: 355 }
      ],
      lavaY: 640,
      platforms: [
        { pts: makeSlopePoly(180, 345, 535, 525, 62), style: 'wood' },
        { pts: makeSlopePoly(745, 525, 1100, 345, 62), style: 'wood' }
      ],
      anchors: [
        { x: 260, y: 335, r: 13 },
        { x: 545, y: 470, r: 13 }
      ],
      spikes: []
    },
    {
      name: '天坑突袭',
      tip: '⚡ 顶部有尖刺障碍，左右低位双蜂巢横向突袭！贴地画一座密不透风的碉堡！',
      maxInk: 630,
      dog: { x: 640, y: 546 },
      hives: [
        { x: 205, y: 425, count: 10, speed: 365 },
        { x: 1075, y: 425, count: 10, speed: 365 }
      ],
      lavaY: 660,
      platforms: [
        { pts: makeRectPoly(390, 580, 500, 95), style: 'grass' },
        { pts: makeRectPoly(460, 255, 360, 38), style: 'stone' }
      ],
      anchors: [],
      spikes: [
        { x: 485, y: 293, w: 310, h: 28, dir: 'down' }
      ]
    },
    {
      name: '危机高塔',
      tip: '🏰 高耸窄塔极易被蜂群掀翻！利用下方两侧锚点做“锁扣穹顶”牢牢锁死！',
      maxInk: 700,
      dog: { x: 640, y: 376 },
      hives: [
        { x: 290, y: 162, count: 11, speed: 375 },
        { x: 990, y: 162, count: 11, speed: 375 }
      ],
      lavaY: 638,
      platforms: [
        { pts: makeRectPoly(555, 410, 170, 240), style: 'stone' },
        { pts: makeSlopePoly(140, 540, 360, 625, 48), style: 'cliff' },
        { pts: makeSlopePoly(920, 625, 1140, 540, 48), style: 'cliff' }
      ],
      anchors: [
        { x: 515, y: 468, r: 13 },
        { x: 765, y: 468, r: 13 }
      ],
      spikes: []
    },
    {
      name: '终极蜂王殿',
      tip: '👑 终极三蜂巢合围！善用双锚点与悬岛构建坚不可摧的超级堡垒，死守 6 秒夺冠！',
      maxInk: 780,
      dog: { x: 640, y: 494 },
      hives: [
        { x: 640, y: 138, count: 9, speed: 385 },
        { x: 255, y: 215, count: 8, speed: 380 },
        { x: 1025, y: 215, count: 8, speed: 380 }
      ],
      lavaY: 636,
      platforms: [
        { pts: makeRectPoly(440, 528, 400, 120), style: 'grass' },
        { pts: makeRectPoly(230, 565, 110, 95), style: 'stone' },
        { pts: makeRectPoly(940, 565, 110, 95), style: 'stone' }
      ],
      anchors: [
        { x: 460, y: 385, r: 13 },
        { x: 820, y: 385, r: 13 }
      ],
      spikes: [
        { x: 240, y: 565, w: 90, h: 28, dir: 'up' },
        { x: 950, y: 565, w: 90, h: 28, dir: 'up' }
      ]
    }
  ];

  // -------------------- Web Audio 合成音效引擎 --------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastDrawSfx = 0;
      this.lastBounceSfx = 0;
      this.lastBuzzSfx = 0;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playDraw(speed) {
      const now = performance.now();
      if (now - this.lastDrawSfx < 55) return;
      this.lastDrawSfx = now;
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = 360 + Math.min(260, speed * 0.4);
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.18, t + 0.045);
      gain.gain.setValueAtTime(0.035, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    playRelease() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.14);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    playBounce(intensity) {
      const now = performance.now();
      if (now - this.lastBounceSfx < 48) return;
      this.lastBounceSfx = now;
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const pitch = 210 + Math.random() * 140;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, t + 0.08);
      const vol = clamp(0.06 + intensity * 0.08, 0.05, 0.16);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }

    playBuzzPulse() {
      const now = performance.now();
      if (now - this.lastBuzzSfx < 260) return;
      this.lastBuzzSfx = now;
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145 + Math.random() * 25, t);
      gain.gain.setValueAtTime(0.014, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    }

    playTick(urgent) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(urgent ? 880 : 620, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    }

    playStung() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      // 搞笑“嗷呜~噗”肿胀音效
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(560, t);
      osc.frequency.exponentialRampToValueAtTime(220, t + 0.16);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.28);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.45);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    }

    playHazard() {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(310, t);
      osc.frequency.exponentialRampToValueAtTime(85, t + 0.35);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    }

    playWin() {
      const ctx = this.ensure();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t = ctx.currentTime + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
  }

  // -------------------- 刚体折线护盾 --------------------
  class InkShield {
    constructor(worldPts) {
      let totalLen = 0;
      let sumX = 0;
      let sumY = 0;
      const segs = [];

      for (let i = 0; i < worldPts.length - 1; i++) {
        const a = worldPts[i];
        const b = worldPts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 1e-3) continue;
        segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, len });
        totalLen += len;
        sumX += ((a.x + b.x) * 0.5) * len;
        sumY += ((a.y + b.y) * 0.5) * len;
      }

      if (totalLen < 1) {
        this.cx = worldPts[0].x;
        this.cy = worldPts[0].y;
        totalLen = 1;
      } else {
        this.cx = sumX / totalLen;
        this.cy = sumY / totalLen;
      }

      this.localPts = worldPts.map((p) => ({ x: p.x - this.cx, y: p.y - this.cy }));
      this.totalLen = totalLen;
      this.mass = clamp(totalLen * 0.016, 1.85, 12.5);
      this.invMass = 1 / this.mass;

      // 转动惯量
      let I = 0;
      for (const s of segs) {
        const segM = this.mass * (s.len / totalLen);
        const mx = (s.ax + s.bx) * 0.5 - this.cx;
        const my = (s.ay + s.by) * 0.5 - this.cy;
        I += segM * (mx * mx + my * my + (s.len * s.len) / 12);
      }
      this.inertia = Math.max(2600, I);
      this.invInertia = 1 / this.inertia;

      this.angle = 0;
      this.vx = 0;
      this.vy = 0;
      this.omega = 0;
      this.worldPts = worldPts.map((p) => ({ x: p.x, y: p.y }));
      this.hitFlash = 0;
    }

    syncWorldPts() {
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      for (let i = 0; i < this.localPts.length; i++) {
        const lp = this.localPts[i];
        this.worldPts[i].x = this.cx + lp.x * c - lp.y * s;
        this.worldPts[i].y = this.cy + lp.x * s + lp.y * c;
      }
    }

    applyImpulse(jx, jy, px, py) {
      this.vx += jx * this.invMass;
      this.vy += jy * this.invMass;
      const rx = px - this.cx;
      const ry = py - this.cy;
      this.omega += (rx * jy - ry * jx) * this.invInertia;
    }

    velocityAt(px, py) {
      const rx = px - this.cx;
      const ry = py - this.cy;
      return {
        vx: this.vx - this.omega * ry,
        vy: this.vy + this.omega * rx
      };
    }
  }

  // -------------------- 主游戏类 --------------------
  class SaveNaiwaGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundEngine();

      this.dom = {
        hudLevel: document.getElementById('hudLevel'),
        hudScore: document.getElementById('hudScore'),
        hudStars: document.getElementById('hudStars'),
        inkWrap: document.getElementById('inkWrap'),
        inkBarFill: document.getElementById('inkBarFill'),
        inkStarsPreview: document.getElementById('inkStarsPreview'),
        timerPill: document.getElementById('timerPill'),
        hudTimer: document.getElementById('hudTimer'),
        tipBar: document.getElementById('tipBar'),
        btnLevelSelect: document.getElementById('btnLevelSelect'),
        btnRetryLv: document.getElementById('btnRetryLv'),
        btnSettle: document.getElementById('btnSettle'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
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
        resLvScore: document.getElementById('resLvScore'),
        resScore: document.getElementById('resScore'),
        resCleared: document.getElementById('resCleared'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnNext: document.getElementById('btnNext'),
        btnResRetry: document.getElementById('btnResRetry'),
        btnReplayAll: document.getElementById('btnReplayAll'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      // 进度与严格防刷分状态：每关独立存分，重玩立即回滚该关分数
      this.levelIdx = 0;
      this.unlockedLevel = 0;
      this.levelScores = new Array(LEVELS.length).fill(0);
      this.levelStars = new Array(LEVELS.length).fill(0);
      this.lastSubmittedScore = 0;

      // 视口变换参数
      this.viewScale = 1;
      this.viewOffsetX = 0;
      this.viewOffsetY = 0;
      this.dpr = 1;

      // 局内状态：'idle' | 'drawing' | 'defending' | 'won' | 'lost'
      this.phase = 'idle';
      this.animTime = 0;
      this.defendTimer = DEFEND_SECONDS;
      this.lastTickSec = 6;
      this.endDelay = 0;
      this.loseReason = '';
      this.shakeTime = 0;
      this.shakeAmp = 0;

      // 实体
      this.dog = null;
      this.drawingPts = [];
      this.inkUsed = 0;
      this.inkBlockedFlash = 0;
      this.pointerId = null;
      this.shield = null;
      this.bees = [];
      this.spawnQueue = [];
      this.particles = [];
      this.popups = [];
      this.lavaBubbles = [];

      for (let i = 0; i < 16; i++) {
        this.lavaBubbles.push({
          x: Math.random() * LOGICAL_W,
          phase: Math.random() * Math.PI * 2,
          r: 6 + Math.random() * 12,
          speed: 1.2 + Math.random() * 1.4
        });
      }

      this.bindEvents();
      this.resize();
      this.loadLevel(0, false);

      this.lastTime = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    getTotalScore() {
      return this.levelScores.reduce((acc, s) => acc + s, 0);
    }

    getTotalStars() {
      return this.levelStars.reduce((acc, s) => acc + s, 0);
    }

    getClearedCount() {
      return this.levelScores.filter((s) => s > 0).length;
    }

    getCurrentLevel() {
      return LEVELS[this.levelIdx];
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      window.addEventListener('pointermove', (e) => this.onPointerMove(e));
      window.addEventListener('pointerup', (e) => this.onPointerUp(e));
      window.addEventListener('pointercancel', (e) => this.onPointerUp(e));

      window.addEventListener('keydown', (e) => {
        if (e.key === 'r' || e.key === 'R') {
          if (this.dom.startModal.classList.contains('hidden')) {
            this.retryCurrentLevel();
          }
        } else if (e.key === 'm' || e.key === 'M') {
          this.toggleMute();
        } else if (e.key === 'Enter' || e.key === ' ') {
          if (!this.dom.resultModal.classList.contains('hidden')) {
            e.preventDefault();
            this.dom.btnNext.click();
          }
        }
      });

      this.dom.btnStart.addEventListener('click', () => {
        this.sfx.ensure();
        this.dom.startModal.classList.add('hidden');
        this.loadLevel(0, false);
      });

      const openBoard = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      this.dom.btnLeaderboard.addEventListener('click', openBoard);
      this.dom.btnStartBoard.addEventListener('click', openBoard);
      this.dom.btnOverBoard.addEventListener('click', openBoard);

      this.dom.btnMute.addEventListener('click', () => this.toggleMute());
      this.dom.btnRetryLv.addEventListener('click', () => this.retryCurrentLevel());
      this.dom.btnSettle.addEventListener('click', () => this.manualSettle());

      this.dom.btnLevelSelect.addEventListener('click', () => this.openLevelSelect());
      this.dom.btnCloseLevels.addEventListener('click', () => {
        this.dom.levelModal.classList.add('hidden');
      });

      this.dom.btnResRetry.addEventListener('click', () => {
        this.dom.resultModal.classList.add('hidden');
        this.retryCurrentLevel();
      });

      this.dom.btnReplayAll.addEventListener('click', () => {
        this.dom.resultModal.classList.add('hidden');
        this.resetCampaign();
      });

      this.dom.btnNext.addEventListener('click', () => {
        this.dom.resultModal.classList.add('hidden');
        if (this.resultModalMode === 'settle') {
          return;
        }
        if (this.phase === 'won' && this.levelIdx + 1 < LEVELS.length) {
          this.loadLevel(this.levelIdx + 1, false);
        } else if (this.phase === 'won') {
          this.resetCampaign();
        } else {
          this.retryCurrentLevel();
        }
      });
    }

    toggleMute() {
      const m = this.sfx.toggleMute();
      this.dom.btnMute.textContent = m ? '🔇' : '🔊';
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
      this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));

      const scaleX = rect.width / LOGICAL_W;
      const scaleY = rect.height / LOGICAL_H;
      this.viewScale = Math.min(scaleX, scaleY);
      this.viewOffsetX = (rect.width - LOGICAL_W * this.viewScale) * 0.5;
      this.viewOffsetY = (rect.height - LOGICAL_H * this.viewScale) * 0.5;
    }

    screenToLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - this.viewOffsetX) / this.viewScale,
        y: (sy - this.viewOffsetY) / this.viewScale
      };
    }

    resetCampaign() {
      this.levelScores.fill(0);
      this.levelStars.fill(0);
      this.unlockedLevel = 0;
      this.lastSubmittedScore = 0;
      this.loadLevel(0, false);
    }

    // 重试本关：严格回滚本关分数，防止重复刷分
    retryCurrentLevel() {
      this.dom.resultModal.classList.add('hidden');
      this.dom.levelModal.classList.add('hidden');
      const hadScore = this.levelScores[this.levelIdx] > 0;
      this.levelScores[this.levelIdx] = 0;
      this.levelStars[this.levelIdx] = 0;
      this.loadLevel(this.levelIdx, hadScore);
    }

    loadLevel(idx, showRollbackNotice) {
      this.levelIdx = clamp(idx, 0, LEVELS.length - 1);
      const lv = this.getCurrentLevel();

      this.phase = 'idle';
      this.defendTimer = DEFEND_SECONDS;
      this.lastTickSec = 6;
      this.endDelay = 0;
      this.loseReason = '';
      this.shakeTime = 0;

      this.dog = {
        x: lv.dog.x,
        y: lv.dog.y,
        vx: 0,
        vy: 0,
        r: DOG_RADIUS,
        roll: 0,
        state: 'normal', // 'normal' | 'scared' | 'stung' | 'burned' | 'happy'
        swell: 0,
        blinkTimer: 2 + Math.random() * 2,
        isBlinking: false
      };

      this.drawingPts = [];
      this.inkUsed = 0;
      this.inkBlockedFlash = 0;
      this.pointerId = null;
      this.shield = null;
      this.bees = [];
      this.spawnQueue = [];
      this.particles = [];
      this.popups = [];

      if (showRollbackNotice) {
        this.addPopup(LOGICAL_W * 0.5, 220, '↻ 已回滚本关旧分，防刷分重新挑战！', '#fde047');
      }

      this.updateHUD();
      this.dom.tipBar.textContent = `第 ${this.levelIdx + 1} 关【${lv.name}】 · ${lv.tip}`;
    }

    openLevelSelect() {
      this.dom.levelGrid.innerHTML = '';
      LEVELS.forEach((lv, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-tile';
        const cleared = this.levelScores[i] > 0;
        const locked = i > this.unlockedLevel && !cleared;
        if (i === this.levelIdx) btn.classList.add('active');
        if (cleared) btn.classList.add('cleared');
        btn.disabled = locked;
        const st = this.levelStars[i];
        const starStr = cleared ? ('★'.repeat(st) + '☆'.repeat(3 - st)) : (locked ? '🔒' : '未通关');
        btn.innerHTML = `<span class="lv-num">${i + 1}</span><span class="lv-name">${lv.name}</span><span class="lv-stars">${starStr}</span>`;
        btn.addEventListener('click', () => {
          this.dom.levelModal.classList.add('hidden');
          const rollback = this.levelScores[i] > 0;
          if (rollback) {
            this.levelScores[i] = 0;
            this.levelStars[i] = 0;
          }
          this.loadLevel(i, rollback);
        });
        this.dom.levelGrid.appendChild(btn);
      });
      this.dom.levelModal.classList.remove('hidden');
    }

    updateHUD() {
      const lv = this.getCurrentLevel();
      this.dom.hudLevel.textContent = `${this.levelIdx + 1} / ${LEVELS.length}`;
      this.dom.hudScore.textContent = this.getTotalScore().toLocaleString();
      this.dom.hudStars.textContent = `${this.getTotalStars()} ★`;

      const inkRatio = clamp(1 - this.inkUsed / lv.maxInk, 0, 1);
      this.dom.inkBarFill.style.width = `${(inkRatio * 100).toFixed(1)}%`;
      this.dom.inkBarFill.classList.toggle('low', inkRatio < 0.20);

      const starPreview = inkRatio >= 0.42 ? '★★★' : (inkRatio >= 0.20 ? '★★☆' : '★☆☆');
      this.dom.inkStarsPreview.textContent = starPreview;

      const isDefending = this.phase === 'defending';
      this.dom.inkWrap.classList.toggle('hidden', isDefending);
      this.dom.timerPill.classList.toggle('hidden', !isDefending);
      if (isDefending) {
        this.dom.hudTimer.textContent = `${Math.max(0, this.defendTimer).toFixed(1)}s`;
        this.dom.timerPill.classList.toggle('urgent', this.defendTimer <= 2.0);
      }
    }

    // -------------------- 一笔画线逻辑 --------------------
    isPointBlocked(x, y) {
      if (x < 12 || x > LOGICAL_W - 12 || y < 80 || y > LOGICAL_H - 12) return true;
      const lv = this.getCurrentLevel();
      // 不能画在奶蛙身体内
      if (distSq(x, y, this.dog.x, this.dog.y) < (this.dog.r + LINE_RADIUS + 4) ** 2) return true;
      // 不能画在蜂巢内
      for (const h of lv.hives) {
        if (distSq(x, y, h.x, h.y) < (38 + LINE_RADIUS) ** 2) return true;
      }
      // 不能画在实心平台内
      for (const p of lv.platforms) {
        if (circleVsConvexPoly(x, y, LINE_RADIUS + 1, p.pts)) return true;
      }
      // 不能画在木桩锚点内部
      for (const a of lv.anchors) {
        if (distSq(x, y, a.x, a.y) < (a.r + LINE_RADIUS + 1) ** 2) return true;
      }
      // 不能画在尖刺内
      for (const sp of lv.spikes) {
        const sy = sp.dir === 'up' ? sp.y - sp.h : sp.y;
        if (x >= sp.x - LINE_RADIUS && x <= sp.x + sp.w + LINE_RADIUS && y >= sy - LINE_RADIUS && y <= sy + sp.h + LINE_RADIUS) {
          return true;
        }
      }
      return false;
    }

    isSegmentBlocked(ax, ay, bx, by) {
      const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 7));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (this.isPointBlocked(ax + (bx - ax) * t, ay + (by - ay) * t)) return true;
      }
      return false;
    }

    onPointerDown(e) {
      if (this.phase !== 'idle') return;
      if (!this.dom.startModal.classList.contains('hidden')) return;
      if (!this.dom.levelModal.classList.contains('hidden')) return;
      if (!this.dom.resultModal.classList.contains('hidden')) return;

      this.sfx.ensure();
      const p = this.screenToLogical(e.clientX, e.clientY);
      if (this.isPointBlocked(p.x, p.y)) {
        this.inkBlockedFlash = 0.28;
        this.addPopup(p.x, p.y - 18, '不能画在障碍物里哦', '#fca5a5');
        return;
      }

      this.pointerId = e.pointerId;
      this.phase = 'drawing';
      this.drawingPts = [{ x: p.x, y: p.y }];
      this.inkUsed = 0;
      this.updateHUD();
    }

    onPointerMove(e) {
      if (this.phase !== 'drawing' || e.pointerId !== this.pointerId) return;
      const lv = this.getCurrentLevel();
      if (this.inkUsed >= lv.maxInk) return;

      const p = this.screenToLogical(e.clientX, e.clientY);
      const last = this.drawingPts[this.drawingPts.length - 1];
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const dist = Math.hypot(dx, dy);
      if (dist < SAMPLE_DIST) return;

      // 分步推进，避免快速滑动穿透物体
      const chunks = Math.ceil(dist / SAMPLE_DIST);
      let curX = last.x;
      let curY = last.y;
      const stepX = dx / chunks;
      const stepY = dy / chunks;

      for (let i = 0; i < chunks; i++) {
        const nx = curX + stepX;
        const ny = curY + stepY;
        const segLen = Math.hypot(nx - curX, ny - curY);
        if (this.inkUsed + segLen > lv.maxInk) {
          const remain = lv.maxInk - this.inkUsed;
          if (remain > 4) {
            const ratio = remain / segLen;
            const ex = curX + (nx - curX) * ratio;
            const ey = curY + (ny - curY) * ratio;
            if (!this.isSegmentBlocked(curX, curY, ex, ey)) {
              this.drawingPts.push({ x: ex, y: ey });
              this.inkUsed = lv.maxInk;
            }
          }
          this.updateHUD();
          this.finishDrawing();
          return;
        }
        if (this.isSegmentBlocked(curX, curY, nx, ny)) {
          this.inkBlockedFlash = 0.2;
          break;
        }
        this.drawingPts.push({ x: nx, y: ny });
        this.inkUsed += segLen;
        curX = nx;
        curY = ny;
        this.sfx.playDraw(dist * 10);
      }
      this.updateHUD();
    }

    onPointerUp(e) {
      if (this.phase !== 'drawing') return;
      if (e && this.pointerId !== null && e.pointerId !== this.pointerId) return;
      this.finishDrawing();
    }

    finishDrawing() {
      this.pointerId = null;
      if (this.drawingPts.length < 2 || this.inkUsed < 22) {
        this.phase = 'idle';
        this.drawingPts = [];
        this.inkUsed = 0;
        this.updateHUD();
        return;
      }

      this.shield = new InkShield(this.drawingPts);
      this.drawingPts = [];
      this.phase = 'defending';
      this.defendTimer = DEFEND_SECONDS;
      this.lastTickSec = 6;
      this.sfx.playRelease();

      // 生成蜂群出动队列
      const lv = this.getCurrentLevel();
      this.spawnQueue = [];
      lv.hives.forEach((hive, hIdx) => {
        for (let i = 0; i < hive.count; i++) {
          this.spawnQueue.push({
            delay: 0.14 + i * 0.085 + hIdx * 0.04,
            x: hive.x + (Math.random() - 0.5) * 18,
            y: hive.y + 18 + (Math.random() - 0.5) * 12,
            speed: hive.speed + (Math.random() - 0.5) * 35
          });
        }
      });
      this.spawnQueue.sort((a, b) => a.delay - b.delay);
      this.spawnElapsed = 0;
      this.updateHUD();
    }

    // -------------------- 物理模拟 --------------------
    updatePhysics(dt) {
      const lv = this.getCurrentLevel();
      const sdt = dt / SUBSTEPS;

      for (let step = 0; step < SUBSTEPS; step++) {
        // 1. 奶蛙受力与积分
        this.dog.vy += GRAVITY * sdt;
        this.dog.x += this.dog.vx * sdt;
        this.dog.y += this.dog.vy * sdt;
        this.dog.vx *= 0.998;
        this.dog.vy *= 0.999;

        // 2. 护盾受力与积分
        if (this.shield) {
          this.shield.vy += GRAVITY * sdt;
          this.shield.cx += this.shield.vx * sdt;
          this.shield.cy += this.shield.vy * sdt;
          this.shield.angle += this.shield.omega * sdt;
          this.shield.vx *= 0.996;
          this.shield.vy *= 0.997;
          this.shield.omega *= 0.992;
          this.shield.syncWorldPts();
        }

        // 3. 护盾 vs 静态地形（平台/斜坡/墙）与锚点
        if (this.shield) {
          this.solveShieldVsStatic(lv);
          this.shield.syncWorldPts();
        }

        // 4. 奶蛙 vs 静态地形与锚点
        this.solveDogVsStatic(lv);

        // 5. 奶蛙 vs 护盾（双向刚体碰撞）
        if (this.shield) {
          this.solveDogVsShield();
          this.shield.syncWorldPts();
        }

        // 6. 蜜蜂 vs 护盾与地形
        this.solveBeesPhysics(lv, sdt);
      }

      // 视觉滚转
      this.dog.roll += (this.dog.vx * dt) / Math.max(20, this.dog.r);
      this.dog.roll = clamp(this.dog.roll, -Math.PI * 4, Math.PI * 4);
    }

    solveShieldVsStatic(lv) {
      const sh = this.shield;
      const pts = sh.worldPts;
      const restitution = 0.05;
      const friction = 0.68;

      // 顶点 vs 静态凸多边形
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        // 左右墙边界
        if (p.x < LINE_RADIUS) {
          this.resolveShieldStaticContact(sh, LINE_RADIUS - p.x, 1, 0, p.x, p.y, restitution, friction);
        } else if (p.x > LOGICAL_W - LINE_RADIUS) {
          this.resolveShieldStaticContact(sh, p.x - (LOGICAL_W - LINE_RADIUS), -1, 0, p.x, p.y, restitution, friction);
        }

        for (const plat of lv.platforms) {
          const hit = circleVsConvexPoly(p.x, p.y, LINE_RADIUS, plat.pts);
          if (hit) {
            this.resolveShieldStaticContact(sh, hit.pen, hit.nx, hit.ny, hit.qx, hit.qy, restitution, friction);
          }
        }
      }

      // 静态多边形顶点 vs 护盾线段（防止尖角穿过护盾线段中间）
      for (const plat of lv.platforms) {
        for (const v of plat.pts) {
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            const q = closestPointOnSegment(v.x, v.y, a.x, a.y, b.x, b.y);
            const dx = q.x - v.x;
            const dy = q.y - v.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < LINE_RADIUS * LINE_RADIUS && d2 > 1e-6) {
              const d = Math.sqrt(d2);
              this.resolveShieldStaticContact(sh, LINE_RADIUS - d, dx / d, dy / d, q.x, q.y, restitution, friction);
            }
          }
        }
      }

      // 静态圆锚点 vs 护盾线段
      for (const anc of lv.anchors) {
        const minR = anc.r + LINE_RADIUS;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const q = closestPointOnSegment(anc.x, anc.y, a.x, a.y, b.x, b.y);
          const dx = q.x - anc.x;
          const dy = q.y - anc.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < minR * minR && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            this.resolveShieldStaticContact(sh, minR - d, dx / d, dy / d, q.x, q.y, 0.04, 0.72);
          }
        }
      }
    }

    resolveShieldStaticContact(sh, pen, nx, ny, px, py, restitution, friction) {
      // 位置修正
      const corr = Math.max(0, pen - 0.15) * 0.42;
      sh.cx += nx * corr;
      sh.cy += ny * corr;

      const rx = px - sh.cx;
      const ry = py - sh.cy;
      const vp = sh.velocityAt(px, py);
      const vn = vp.vx * nx + vp.vy * ny;
      if (vn >= 0) return;

      const rCrossN = rx * ny - ry * nx;
      const denom = sh.invMass + rCrossN * rCrossN * sh.invInertia;
      const j = -(1 + restitution) * vn / denom;
      sh.applyImpulse(j * nx, j * ny, px, py);

      // 切向摩擦
      const vp2 = sh.velocityAt(px, py);
      const tx = -ny;
      const ty = nx;
      const vt = vp2.vx * tx + vp2.vy * ty;
      const rCrossT = rx * ty - ry * tx;
      const denomT = sh.invMass + rCrossT * rCrossT * sh.invInertia;
      let jt = -vt / denomT;
      const maxJt = j * friction;
      jt = clamp(jt, -maxJt, maxJt);
      sh.applyImpulse(jt * tx, jt * ty, px, py);
    }

    solveDogVsStatic(lv) {
      const d = this.dog;
      if (d.x < d.r) {
        d.x = d.r;
        if (d.vx < 0) d.vx *= -0.2;
      } else if (d.x > LOGICAL_W - d.r) {
        d.x = LOGICAL_W - d.r;
        if (d.vx > 0) d.vx *= -0.2;
      }

      for (const plat of lv.platforms) {
        const hit = circleVsConvexPoly(d.x, d.y, d.r, plat.pts);
        if (!hit) continue;
        d.x += hit.nx * hit.pen;
        d.y += hit.ny * hit.pen;
        const vn = d.vx * hit.nx + d.vy * hit.ny;
        if (vn < 0) {
          d.vx -= (1 + 0.12) * vn * hit.nx;
          d.vy -= (1 + 0.12) * vn * hit.ny;
          // 地面切向摩擦：平地高阻尼稳住，斜坡允许顺坡滚落
          const tx = -hit.ny;
          const ty = hit.nx;
          const vt = d.vx * tx + d.vy * ty;
          const isFlat = Math.abs(hit.ny) > 0.96;
          const drag = isFlat ? 0.25 : 0.015;
          d.vx -= vt * drag * tx;
          d.vy -= vt * drag * ty;
        }
      }

      for (const anc of lv.anchors) {
        const dx = d.x - anc.x;
        const dy = d.y - anc.y;
        const minR = d.r + anc.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minR * minR && d2 > 1e-6) {
          const dist = Math.sqrt(d2);
          const nx = dx / dist;
          const ny = dy / dist;
          d.x += nx * (minR - dist);
          d.y += ny * (minR - dist);
          const vn = d.vx * nx + d.vy * ny;
          if (vn < 0) {
            d.vx -= 1.15 * vn * nx;
            d.vy -= 1.15 * vn * ny;
          }
        }
      }
    }

    solveDogVsShield() {
      const d = this.dog;
      const sh = this.shield;
      const pts = sh.worldPts;
      const minR = d.r + LINE_RADIUS;
      const dogInvMass = 1 / 2.2;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const q = closestPointOnSegment(d.x, d.y, a.x, a.y, b.x, b.y);
        const dx = d.x - q.x;
        const dy = d.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minR * minR || d2 < 1e-6) continue;

        const dist = Math.sqrt(d2);
        const nx = dx / dist; // 指向奶蛙
        const ny = dy / dist;
        const pen = minR - dist;

        const totalInvM = dogInvMass + sh.invMass;
        const corr = Math.max(0, pen - 0.1) * 0.5;
        d.x += nx * corr * (dogInvMass / totalInvM);
        d.y += ny * corr * (dogInvMass / totalInvM);
        sh.cx -= nx * corr * (sh.invMass / totalInvM);
        sh.cy -= ny * corr * (sh.invMass / totalInvM);

        const vs = sh.velocityAt(q.x, q.y);
        const rvx = d.vx - vs.vx;
        const rvy = d.vy - vs.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn >= 0) continue;

        const rx = q.x - sh.cx;
        const ry = q.y - sh.cy;
        const rCrossN = rx * ny - ry * nx;
        const denom = dogInvMass + sh.invMass + rCrossN * rCrossN * sh.invInertia;
        const j = -(1 + 0.1) * vn / denom;
        d.vx += j * nx * dogInvMass;
        d.vy += j * ny * dogInvMass;
        sh.applyImpulse(-j * nx, -j * ny, q.x, q.y);

        // 切向摩擦，让护盾能卡住滚动的奶蛙
        const tx = -ny;
        const ty = nx;
        const vt = rvx * tx + rvy * ty;
        const jt = clamp(-vt * 0.35 / denom, -j * 0.45, j * 0.45);
        d.vx += jt * tx * dogInvMass;
        d.vy += jt * ty * dogInvMass;
        sh.applyImpulse(-jt * tx, -jt * ty, q.x, q.y);
      }
    }

    solveBeesPhysics(lv, sdt) {
      const sh = this.shield;
      const d = this.dog;

      for (let i = 0; i < this.bees.length; i++) {
        const b = this.bees[i];
        b.wingPhase += sdt * 42;
        if (b.stunTimer > 0) {
          b.stunTimer = Math.max(0, b.stunTimer - sdt);
          b.vx *= 0.985;
          b.vy *= 0.985;
        } else {
          // 瞄准奶蛙俯冲，附带轻微寻缝摆动
          const dx = d.x - b.x;
          const dy = d.y - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          const wobble = Math.sin(this.animTime * 5 + b.seed) * 0.24;
          const dirX = (dx / dist) * Math.cos(wobble) - (dy / dist) * Math.sin(wobble);
          const dirY = (dx / dist) * Math.sin(wobble) + (dy / dist) * Math.cos(wobble);
          const accel = 980;
          b.vx += dirX * accel * sdt;
          b.vy += dirY * accel * sdt;

          const spd = Math.hypot(b.vx, b.vy);
          if (spd > b.maxSpeed) {
            b.vx = (b.vx / spd) * b.maxSpeed;
            b.vy = (b.vy / spd) * b.maxSpeed;
          }
        }

        // 蜂群分离力
        for (let j = i + 1; j < this.bees.length; j++) {
          const o = this.bees[j];
          const sx = b.x - o.x;
          const sy = b.y - o.y;
          const sd2 = sx * sx + sy * sy;
          const sepDist = BEE_RADIUS * 2.15;
          if (sd2 < sepDist * sepDist && sd2 > 1e-4) {
            const sd = Math.sqrt(sd2);
            const push = (sepDist - sd) * 14 * sdt;
            const nx = sx / sd;
            const ny = sy / sd;
            b.vx += nx * push * 26;
            b.vy += ny * push * 26;
            o.vx -= nx * push * 26;
            o.vy -= ny * push * 26;
          }
        }

        const postSpd = Math.hypot(b.vx, b.vy);
        const hardCap = b.maxSpeed * 1.25;
        if (postSpd > hardCap) {
          b.vx = (b.vx / postSpd) * hardCap;
          b.vy = (b.vy / postSpd) * hardCap;
        }
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        // 屏幕边界
        if (b.x < BEE_RADIUS) { b.x = BEE_RADIUS; b.vx = Math.abs(b.vx) * 0.7; }
        if (b.x > LOGICAL_W - BEE_RADIUS) { b.x = LOGICAL_W - BEE_RADIUS; b.vx = -Math.abs(b.vx) * 0.7; }
        if (b.y < 76) { b.y = 76; b.vy = Math.abs(b.vy) * 0.7; }
        if (b.y > lv.lavaY - BEE_RADIUS) { b.y = lv.lavaY - BEE_RADIUS; b.vy = -Math.abs(b.vy) * 0.8; }

        // 蜜蜂 vs 静态平台
        for (const plat of lv.platforms) {
          const hit = circleVsConvexPoly(b.x, b.y, BEE_RADIUS, plat.pts);
          if (hit) {
            b.x += hit.nx * hit.pen;
            b.y += hit.ny * hit.pen;
            const vn = b.vx * hit.nx + b.vy * hit.ny;
            if (vn < 0) {
              b.vx -= 1.65 * vn * hit.nx;
              b.vy -= 1.65 * vn * hit.ny;
            }
          }
        }

        // 蜜蜂 vs 锚点
        for (const anc of lv.anchors) {
          const dx = b.x - anc.x;
          const dy = b.y - anc.y;
          const minR = BEE_RADIUS + anc.r;
          const d2 = dx * dx + dy * dy;
          if (d2 < minR * minR && d2 > 1e-5) {
            const dist = Math.sqrt(d2);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x += nx * (minR - dist);
            b.y += ny * (minR - dist);
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= 1.6 * vn * nx;
              b.vy -= 1.6 * vn * ny;
            }
          }
        }

        // 蜜蜂 vs 护盾（反弹 + 给护盾施加真实冲击力与力矩）
        if (sh) {
          const pts = sh.worldPts;
          const minR = BEE_RADIUS + LINE_RADIUS;
          for (let k = 0; k < pts.length - 1; k++) {
            const a = pts[k];
            const c = pts[k + 1];
            const q = closestPointOnSegment(b.x, b.y, a.x, a.y, c.x, c.y);
            const dx = b.x - q.x;
            const dy = b.y - q.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < minR * minR && d2 > 1e-5) {
              const dist = Math.sqrt(d2);
              const nx = dx / dist;
              const ny = dy / dist;
              b.x += nx * (minR - dist);
              b.y += ny * (minR - dist);

              const vs = sh.velocityAt(q.x, q.y);
              const rvx = b.vx - vs.vx;
              const rvy = b.vy - vs.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const impactSpd = -vn;
                b.vx -= 1.78 * vn * nx;
                b.vy -= 1.78 * vn * ny;
                // 给护盾施加真实撞击冲量（结构合理可稳守6秒，随手乱画会被顶翻）
                const beePush = clamp(impactSpd * 0.19, 19, 68);
                sh.applyImpulse(-nx * beePush, -ny * beePush, q.x, q.y);
                sh.hitFlash = 0.14;

                if (b.stunTimer <= 0.02 && impactSpd > 90) {
                  b.stunTimer = 0.22;
                  this.spawnImpactSparks(q.x, q.y, nx, ny);
                  this.sfx.playBounce(impactSpd / 350);
                }
              }
              break;
            }
          }
        }

        // 判定是否蛰到奶蛙！
        if (this.phase === 'defending') {
          const hitR = d.r + BEE_RADIUS - 5;
          if (distSq(b.x, b.y, d.x, d.y) < hitR * hitR) {
            this.triggerLose('stung', b.x, b.y);
            return;
          }
        }
      }
    }

    checkHazards() {
      const lv = this.getCurrentLevel();
      const d = this.dog;

      // 掉入岩浆或坠出底边
      if (d.y + d.r * 0.72 >= lv.lavaY || d.y > LOGICAL_H + 40) {
        this.triggerLose('lava', d.x, lv.lavaY);
        return;
      }

      // 触碰尖刺陷阱
      for (const sp of lv.spikes) {
        const sx1 = sp.x + 6;
        const sx2 = sp.x + sp.w - 6;
        const sy1 = sp.dir === 'up' ? sp.y - sp.h + 4 : sp.y;
        const sy2 = sp.dir === 'up' ? sp.y : sp.y + sp.h - 4;
        const cx = clamp(d.x, sx1, sx2);
        const cy = clamp(d.y, sy1, sy2);
        if (distSq(d.x, d.y, cx, cy) < (d.r - 4) ** 2) {
          this.triggerLose('spike', cx, cy);
          return;
        }
      }
    }

    // -------------------- 胜负与结算 --------------------
    triggerLose(reason, hx, hy) {
      if (this.phase !== 'defending') return;
      this.phase = 'lost';
      this.loseReason = reason;
      this.endDelay = 1.15;
      this.shakeTime = 0.35;
      this.shakeAmp = 11;

      if (reason === 'stung') {
        this.dog.state = 'stung';
        this.dog.swell = 1;
        this.sfx.playStung();
        this.addPopup(this.dog.x, this.dog.y - 54, '呜呜~被蛰成猪头啦！', '#fb7185');
        this.spawnBurst(hx, hy, '#fef08a', 18);
      } else if (reason === 'lava') {
        this.dog.state = 'burned';
        this.sfx.playHazard();
        this.addPopup(this.dog.x, Math.min(this.dog.y - 45, 570), '烫烫烫！掉进岩浆啦！', '#fb923c');
        this.spawnBurst(hx, hy, '#fb923c', 26);
      } else {
        this.dog.state = 'burned';
        this.sfx.playHazard();
        this.addPopup(this.dog.x, this.dog.y - 50, '哎哟！撞到尖刺啦！', '#fca5a5');
        this.spawnBurst(hx, hy, '#f87171', 20);
      }
      this.updateHUD();
    }

    triggerWin() {
      if (this.phase !== 'defending') return;
      this.phase = 'won';
      this.dog.state = 'happy';
      this.endDelay = 0.85;
      this.sfx.playWin();

      const lv = this.getCurrentLevel();
      const inkRatio = clamp(1 - this.inkUsed / lv.maxInk, 0, 1);
      const stars = inkRatio >= 0.42 ? 3 : (inkRatio >= 0.20 ? 2 : 1);
      let lvScore = 1000;
      if (stars === 3) {
        lvScore = clamp(Math.round(1700 + inkRatio * 500), 1950, 2200);
      } else if (stars === 2) {
        lvScore = clamp(Math.round(1350 + inkRatio * 500), 1475, 1650);
      } else {
        lvScore = clamp(Math.round(1000 + inkRatio * 400), 1000, 1150);
      }

      this.levelScores[this.levelIdx] = lvScore;
      this.levelStars[this.levelIdx] = stars;
      if (this.levelIdx + 1 > this.unlockedLevel && this.levelIdx + 1 < LEVELS.length) {
        this.unlockedLevel = this.levelIdx + 1;
      }

      this.addPopup(this.dog.x, this.dog.y - 58, `守卫成功！+${lvScore} 分`, '#4ade80');
      this.spawnBurst(this.dog.x, this.dog.y - 10, '#ffd43b', 28);
      this.spawnBurst(this.dog.x, this.dog.y - 10, '#4ade80', 18);
      this.updateHUD();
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
          stars: this.getTotalStars()
        });
        this.lastSubmittedScore = totalScore;
        return res && res.coins && res.coins.earned ? res.coins.earned : 0;
      } catch (_) {
        return 0;
      }
    }

    manualSettle() {
      if (this.phase === 'defending') {
        this.addPopup(LOGICAL_W * 0.5, 210, '等本轮 6 秒守卫结束后再结算哦！', '#fde047');
        return;
      }
      const totalScore = this.getTotalScore();
      if (totalScore <= 0) {
        this.addPopup(LOGICAL_W * 0.5, 210, '先通关至少 1 关再来结算哦！', '#fde047');
        return;
      }
      const earned = totalScore > this.lastSubmittedScore ? this.submitScoreToStore() : 0;
      this.showResultModal('settle', earned);
    }

    showResultModal(mode, forcedEarned) {
      this.resultModalMode = mode;
      const totalScore = this.getTotalScore();
      const cleared = this.getClearedCount();
      const lv = this.getCurrentLevel();
      const lvScore = this.levelScores[this.levelIdx];
      const lvStars = this.levelStars[this.levelIdx];

      let earned = forcedEarned || 0;
      if (mode === 'won') {
        const isAllClear = this.levelIdx + 1 >= LEVELS.length;
        this.dom.resBadge.textContent = isAllClear ? '👑 10 关全部通关！' : `第 ${this.levelIdx + 1} 关守卫成功！`;
        this.dom.resTitle.textContent = isAllClear
          ? '奶蛙大获全胜！'
          : `【${lv.name}】完美防住啦！`;
        this.dom.resStars.textContent = '⭐'.repeat(lvStars) + '☆'.repeat(3 - lvStars);
        const inkPct = Math.round(clamp(1 - this.inkUsed / lv.maxInk, 0, 1) * 100);
        this.dom.resSub.textContent = `剩余护盾墨水 ${inkPct}%，虎头蜂奶蛙群拿你毫无办法！`;
        this.dom.btnNext.textContent = isAllClear ? '🏁 再来一轮' : '▶ 下一关';
        this.dom.btnNext.style.display = '';
        this.dom.btnResRetry.style.display = '';

        // 全通关时上报排行榜并结算奶盖币
        if (isAllClear) {
          earned = this.submitScoreToStore();
        }
      } else if (mode === 'lost') {
        this.dom.resBadge.textContent = '营救失败';
        if (this.loseReason === 'stung') {
          this.dom.resTitle.textContent = '奶蛙被蛰成委屈猪头啦！';
          this.dom.resSub.textContent = '虎头蜂钻进了缝隙或把护盾顶翻了，调整弧度卡稳重心再试一次！';
        } else if (this.loseReason === 'lava') {
          this.dom.resTitle.textContent = '奶蛙掉进滚烫岩浆啦！';
          this.dom.resSub.textContent = '注意斜坡滚落或护盾推挤，先兜住奶蛙再防蜂群！';
        } else {
          this.dom.resTitle.textContent = '奶蛙碰到了尖刺陷阱！';
          this.dom.resSub.textContent = '留出安全间距，避免护盾把奶蛙挤向尖刺！';
        }
        this.dom.resStars.textContent = '☆☆☆';
        this.dom.btnNext.textContent = '↻ 重试本关';
        this.dom.btnNext.style.display = '';
        this.dom.btnResRetry.style.display = 'none';

        // 失败且已有累计得分时自动上报排行榜并领奶盖币
        if (totalScore > 0) {
          earned = this.submitScoreToStore();
        }
      } else {
        // 主动结算
        this.dom.resBadge.textContent = '🪙 主动结算完成';
        this.dom.resTitle.textContent = `已上报 ${cleared} 关营救战绩`;
        this.dom.resStars.textContent = `⭐ × ${this.getTotalStars()}`;
        this.dom.resSub.textContent = '成绩已记入排行榜，你可以继续挑战剩余关卡或重开冲刺更高分！';
        this.dom.btnNext.textContent = '▶ 继续当前关卡';
        this.dom.btnNext.style.display = '';
        this.dom.btnResRetry.style.display = 'none';
      }

      this.dom.resLvScore.textContent = lvScore.toLocaleString();
      this.dom.resScore.textContent = totalScore.toLocaleString();
      this.dom.resCleared.textContent = `${cleared} / ${LEVELS.length}`;

      if (earned > 0) {
        this.dom.naigaiBanner.textContent = `🪙 本轮获得 +${earned} 奶盖币`;
        this.dom.naigaiBanner.classList.remove('hidden');
      } else {
        this.dom.naigaiBanner.classList.add('hidden');
      }

      this.dom.resultModal.classList.remove('hidden');
    }

    // -------------------- 粒子与浮字 --------------------
    spawnImpactSparks(x, y, nx, ny) {
      for (let i = 0; i < 6; i++) {
        const ang = Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.8;
        const spd = 80 + Math.random() * 170;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 3 + Math.random() * 4,
          color: i % 2 === 0 ? '#fef08a' : '#38bdf8',
          life: 0.25 + Math.random() * 0.2,
          maxLife: 0.45,
          star: i === 0
        });
      }
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 240;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          r: 3.5 + Math.random() * 4.5,
          color,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          star: i % 4 === 0
        });
      }
    }

    addPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fff6dc', life: 1.35, maxLife: 1.35 });
    }

    // -------------------- 主循环 Update --------------------
    update(dt) {
      this.animTime += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.inkBlockedFlash > 0) this.inkBlockedFlash = Math.max(0, this.inkBlockedFlash - dt);
      if (this.shield && this.shield.hitFlash > 0) this.shield.hitFlash = Math.max(0, this.shield.hitFlash - dt);

      // 眨眼动画
      if (this.dog) {
        this.dog.blinkTimer -= dt;
        if (this.dog.blinkTimer <= 0) {
          this.dog.isBlinking = !this.dog.isBlinking;
          this.dog.blinkTimer = this.dog.isBlinking ? 0.13 : (2.2 + Math.random() * 2.4);
        }
      }

      if (this.phase === 'defending') {
        this.spawnElapsed += dt;
        while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= this.spawnElapsed) {
          const item = this.spawnQueue.shift();
          this.bees.push({
            x: item.x,
            y: item.y,
            vx: (Math.random() - 0.5) * 140,
            vy: 110 + Math.random() * 70,
            maxSpeed: item.speed,
            wingPhase: Math.random() * Math.PI * 2,
            seed: Math.random() * 100,
            stunTimer: 0
          });
        }

        if (this.bees.length > 0) {
          this.sfx.playBuzzPulse();
          // 蜂群逼近时奶蛙紧张
          if (this.dog.state === 'normal') this.dog.state = 'scared';
        }

        this.updatePhysics(dt);
        if (this.phase === 'defending') {
          this.checkHazards();
        }

        if (this.phase === 'defending') {
          this.defendTimer -= dt;
          const ceilSec = Math.ceil(this.defendTimer);
          if (ceilSec < this.lastTickSec && ceilSec > 0 && ceilSec <= 3) {
            this.lastTickSec = ceilSec;
            this.sfx.playTick(ceilSec === 1);
          }
          if (this.defendTimer <= 0) {
            this.defendTimer = 0;
            this.triggerWin();
          }
          this.updateHUD();
        }
      } else if (this.phase === 'won' || this.phase === 'lost') {
        // 结束后让物理缓慢收尾并弹出结果窗
        if (this.phase === 'lost' && this.loseReason === 'stung') {
          this.dog.swell = Math.min(1, this.dog.swell + dt * 4);
        }
        if (this.endDelay > 0) {
          this.endDelay -= dt;
          if (this.endDelay <= 0) {
            this.showResultModal(this.phase);
          }
        }
      }

      // 更新粒子与浮字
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
        pp.y -= 36 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }
    }

    // -------------------- 渲染系统 --------------------
    render() {
      const ctx = this.ctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, cw, ch);

      // 应用逻辑坐标系缩放与屏幕震动
      let sx = 0;
      let sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * this.shakeAmp * 2;
        sy = (Math.random() - 0.5) * this.shakeAmp * 2;
      }

      ctx.scale(this.dpr, this.dpr);
      ctx.translate(this.viewOffsetX + sx, this.viewOffsetY + sy);
      ctx.scale(this.viewScale, this.viewScale);

      // 裁切逻辑画布
      ctx.beginPath();
      ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.clip();

      const lv = this.getCurrentLevel();
      this.drawBackground(ctx);
      this.drawPlatforms(ctx, lv);
      this.drawSpikes(ctx, lv);
      this.drawAnchors(ctx, lv);
      this.drawLava(ctx, lv.lavaY);
      this.drawHives(ctx, lv);
      this.drawClassicNaiwa(ctx, this.dog);
      this.drawShield(ctx);
      this.drawDrawingPreview(ctx);
      this.drawBees(ctx);
      this.drawParticlesAndPopups(ctx);

      // 空闲待画时在奶蛙上方绘制淡虚线引导弧（仅第 1 关）
      if (this.phase === 'idle' && this.levelIdx === 0) {
        this.drawFirstLevelHint(ctx);
      }

      ctx.restore();
    }

    drawBackground(ctx) {
      const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      sky.addColorStop(0, '#38bdf8');
      sky.addColorStop(0.58, '#bae6fd');
      sky.addColorStop(0.9, '#fef3c7');
      sky.addColorStop(1, '#fed7aa');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 柔和白云
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      const clouds = [
        { x: 170, y: 145, s: 1.0 },
        { x: 1090, y: 135, s: 1.1 },
        { x: 470, y: 190, s: 0.72 },
        { x: 840, y: 185, s: 0.78 }
      ];
      clouds.forEach((c, idx) => {
        const ox = Math.sin(this.animTime * 0.25 + idx) * 14;
        ctx.save();
        ctx.translate(c.x + ox, c.y);
        ctx.scale(c.s, c.s);
        ctx.beginPath();
        ctx.ellipse(0, 0, 56, 24, 0, 0, Math.PI * 2);
        ctx.ellipse(-34, 8, 34, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(36, 6, 38, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 远山剪影
      ctx.fillStyle = 'rgba(125, 179, 219, 0.38)';
      ctx.beginPath();
      ctx.moveTo(0, 530);
      ctx.quadraticCurveTo(210, 380, 420, 495);
      ctx.quadraticCurveTo(640, 390, 880, 490);
      ctx.quadraticCurveTo(1080, 370, 1280, 480);
      ctx.lineTo(1280, LOGICAL_H);
      ctx.lineTo(0, LOGICAL_H);
      ctx.closePath();
      ctx.fill();
    }

    drawPlatforms(ctx, lv) {
      for (const plat of lv.platforms) {
        const pts = plat.pts;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();

        if (plat.style === 'grass') {
          let minY = pts[0].y, maxY = pts[0].y, minX = pts[0].x, maxX = pts[0].x;
          for (let i = 1; i < pts.length; i++) {
            if (pts[i].y < minY) minY = pts[i].y;
            if (pts[i].y > maxY) maxY = pts[i].y;
            if (pts[i].x < minX) minX = pts[i].x;
            if (pts[i].x > maxX) maxX = pts[i].x;
          }
          const eg = ctx.createLinearGradient(0, minY, 0, maxY);
          eg.addColorStop(0, '#b57e50');
          eg.addColorStop(0.55, '#8f5d38');
          eg.addColorStop(1, '#5e391f');
          ctx.fillStyle = eg;
          ctx.fill();

          // 泥土卵石肌理（裁剪在平台内）
          ctx.save();
          ctx.clip();
          for (let px = minX + 34; px < maxX - 24; px += 76) {
            const py = minY + 34 + ((Math.round(px) * 13) % Math.max(18, Math.floor((maxY - minY) * 0.45)));
            ctx.fillStyle = 'rgba(255, 224, 185, 0.14)';
            ctx.beginPath();
            ctx.ellipse(px, py, 12, 7, 0.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(42, 22, 10, 0.22)';
            ctx.beginPath();
            ctx.ellipse(px + 28, py + 12, 8, 5, -0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          ctx.lineWidth = 4;
          ctx.strokeStyle = '#4e2e16';
          ctx.lineJoin = 'round';
          ctx.stroke();

          // 顶部鲜翠草皮条（带柔软高光）
          const topA = pts[0];
          const topB = pts[1];
          ctx.beginPath();
          ctx.moveTo(topA.x - 4, topA.y);
          ctx.lineTo(topB.x + 4, topB.y);
          ctx.lineTo(topB.x + 2, topB.y + 18);
          ctx.lineTo(topA.x - 2, topA.y + 18);
          ctx.closePath();
          const gg = ctx.createLinearGradient(0, topA.y, 0, topA.y + 18);
          gg.addColorStop(0, '#a3e635');
          gg.addColorStop(0.6, '#65a30d');
          gg.addColorStop(1, '#4d7c0f');
          ctx.fillStyle = gg;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#365314';
          ctx.stroke();

          // 草叶与小白花装饰
          const width = topB.x - topA.x;
          for (let gx = topA.x + 28; gx < topB.x - 24; gx += 68) {
            ctx.strokeStyle = '#4d7c0f';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(gx, topA.y + 2);
            ctx.lineTo(gx - 4, topA.y - 8);
            ctx.moveTo(gx, topA.y + 2);
            ctx.lineTo(gx + 5, topA.y - 7);
            ctx.stroke();
          }
          if (width > 240) {
            this.drawSmallFlower(ctx, topA.x + 46, topA.y + 7);
            this.drawSmallFlower(ctx, topB.x - 48, topB.y + 8);
          }
        } else if (plat.style === 'wood') {
          ctx.fillStyle = '#b4743b';
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#5c3415';
          ctx.stroke();
          // 木板顶边高亮
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#d99b52';
          ctx.stroke();
        } else if (plat.style === 'stone') {
          ctx.fillStyle = '#64748b';
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#334155';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y + 3);
          ctx.lineTo(pts[1].x, pts[1].y + 3);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#94a3b8';
          ctx.stroke();
        } else {
          // cliff（岩壁分层渐变 + 岩石纹路 + 顶部柔光苔边）
          let cMinY = pts[0].y, cMaxY = pts[0].y, cMinX = pts[0].x, cMaxX = pts[0].x;
          for (let i = 1; i < pts.length; i++) {
            if (pts[i].y < cMinY) cMinY = pts[i].y;
            if (pts[i].y > cMaxY) cMaxY = pts[i].y;
            if (pts[i].x < cMinX) cMinX = pts[i].x;
            if (pts[i].x > cMaxX) cMaxX = pts[i].x;
          }
          const cg = ctx.createLinearGradient(cMinX, cMinY, cMaxX, cMaxY);
          cg.addColorStop(0, '#9d7250');
          cg.addColorStop(0.5, '#7a5234');
          cg.addColorStop(1, '#4f331f');
          ctx.fillStyle = cg;
          ctx.fill();

          ctx.save();
          ctx.clip();
          // 横向岩层带
          for (let ly = cMinY + 38; ly < cMaxY - 12; ly += 46) {
            ctx.fillStyle = 'rgba(255, 224, 185, 0.1)';
            ctx.fillRect(cMinX - 8, ly, cMaxX - cMinX + 16, 12);
            ctx.fillStyle = 'rgba(30, 16, 8, 0.18)';
            ctx.fillRect(cMinX - 8, ly + 12, cMaxX - cMinX + 16, 6);
          }
          // 边缘圆石点缀
          for (let px = cMinX + 26; px < cMaxX - 18; px += 62) {
            ctx.fillStyle = 'rgba(42, 24, 12, 0.2)';
            ctx.beginPath();
            ctx.ellipse(px, cMinY + 26 + ((Math.round(px) * 7) % 34), 10, 6, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          ctx.lineWidth = 4;
          ctx.strokeStyle = '#3f2513';
          ctx.lineJoin = 'round';
          ctx.stroke();

          // 顶部受光石沿 / 苔藓薄边
          ctx.beginPath();
          ctx.moveTo(pts[0].x + 2, pts[0].y + 2);
          ctx.lineTo(pts[1].x - 2, pts[1].y + 2);
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(132, 204, 22, 0.65)';
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawSmallFlower(ctx, x, y) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawSpikes(ctx, lv) {
      for (const sp of lv.spikes) {
        const toothW = 22;
        const count = Math.max(2, Math.floor(sp.w / toothW));
        const actualW = sp.w / count;
        ctx.save();
        for (let i = 0; i < count; i++) {
          const x1 = sp.x + i * actualW;
          const xm = x1 + actualW * 0.5;
          const x2 = x1 + actualW;
          const baseY = sp.y;
          const tipY = sp.dir === 'up' ? sp.y - sp.h : sp.y + sp.h;

          ctx.beginPath();
          ctx.moveTo(x1, baseY);
          ctx.lineTo(xm, tipY);
          ctx.lineTo(x2, baseY);
          ctx.closePath();

          const g = ctx.createLinearGradient(x1, baseY, x2, tipY);
          g.addColorStop(0, '#94a3b8');
          g.addColorStop(0.5, '#f1f5f9');
          g.addColorStop(1, '#475569');
          ctx.fillStyle = g;
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#1e293b';
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawAnchors(ctx, lv) {
      for (const a of lv.anchors) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = '#a16207';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#451a03';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 0.48, 0, Math.PI * 2);
        ctx.fillStyle = '#fde68a';
        ctx.fill();
        ctx.restore();
      }
    }

    drawLava(ctx, lavaY) {
      ctx.save();
      // 岩浆上方暖红热浪微光
      const heat = ctx.createLinearGradient(0, lavaY - 46, 0, lavaY + 8);
      heat.addColorStop(0, 'rgba(251, 146, 60, 0)');
      heat.addColorStop(1, 'rgba(251, 146, 60, 0.28)');
      ctx.fillStyle = heat;
      ctx.fillRect(0, lavaY - 46, LOGICAL_W, 54);

      const g = ctx.createLinearGradient(0, lavaY, 0, LOGICAL_H);
      g.addColorStop(0, '#fde047');
      g.addColorStop(0.22, '#fb923c');
      g.addColorStop(0.65, '#ea580c');
      g.addColorStop(1, '#9a3412');
      ctx.fillStyle = g;

      ctx.beginPath();
      ctx.moveTo(0, LOGICAL_H);
      ctx.lineTo(0, lavaY);
      for (let x = 0; x <= LOGICAL_W; x += 32) {
        const wave = Math.sin(x * 0.025 + this.animTime * 3.8) * 5;
        ctx.lineTo(x, lavaY + wave);
      }
      ctx.lineTo(LOGICAL_W, LOGICAL_H);
      ctx.closePath();
      ctx.fill();

      // 岩浆亮边
      ctx.beginPath();
      for (let x = 0; x <= LOGICAL_W; x += 32) {
        const wave = Math.sin(x * 0.025 + this.animTime * 3.8) * 5;
        if (x === 0) ctx.moveTo(x, lavaY + wave);
        else ctx.lineTo(x, lavaY + wave);
      }
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = '#fef9c3';
      ctx.stroke();

      // 上升火星微粒
      for (let ei = 0; ei < 8; ei++) {
        const ex = (ei * 165 + Math.sin(this.animTime * 1.4 + ei) * 28) % LOGICAL_W;
        const p = (this.animTime * 0.55 + ei * 0.37) % 1;
        const ey = lavaY - p * 44;
        ctx.globalAlpha = (1 - p) * 0.72;
        ctx.fillStyle = p < 0.5 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 + (1 - p) * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 岩浆冒泡
      for (const b of this.lavaBubbles) {
        const cycle = (this.animTime * b.speed + b.phase) % (Math.PI * 2);
        const s = Math.max(0, Math.sin(cycle));
        if (s > 0.1) {
          ctx.beginPath();
          ctx.arc(b.x, lavaY + 24 - s * 10, b.r * s, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ea580c';
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawHives(ctx, lv) {
      for (const h of lv.hives) {
        const sway = this.phase === 'defending' ? Math.sin(this.animTime * 18 + h.x) * 0.08 : Math.sin(this.animTime * 2 + h.x) * 0.03;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(sway);

        // 顶部树枝挂绳（高处蜂巢画树枝，低处画支架）
        ctx.strokeStyle = '#6b4226';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(0, -Math.min(h.y, 85));
        ctx.stroke();

        // 树叶点缀（仅顶部蜂巢）
        if (h.y < 230) {
          ctx.fillStyle = '#65a30d';
          ctx.strokeStyle = '#2f4f1c';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(-28, -50, 26, 12, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(28, -50, 26, 12, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // 分层蜂巢
        const rings = [
          { y: -22, rx: 20, ry: 9 },
          { y: -9, rx: 29, ry: 12 },
          { y: 5, rx: 32, ry: 13 },
          { y: 19, rx: 25, ry: 11 },
          { y: 30, rx: 16, ry: 7 }
        ];
        rings.forEach((rg) => {
          const grad = ctx.createLinearGradient(-rg.rx, rg.y - rg.ry, rg.rx, rg.y + rg.ry);
          grad.addColorStop(0, '#fde047');
          grad.addColorStop(0.55, '#f59e0b');
          grad.addColorStop(1, '#b45309');
          ctx.fillStyle = grad;
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.ellipse(0, rg.y, rg.rx, rg.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });

        // 蜂巢洞口
        ctx.fillStyle = '#3e1f0d';
        ctx.beginPath();
        ctx.ellipse(10, 6, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // 动态滴蜜
        const drip = (this.animTime * 22 + h.x) % 28;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(9, 20 + drip, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }

    // 严格按正版三视图重绘主角「经典软陶奶蛙」
    drawClassicNaiwa(ctx, d) {
      if (!d) return;
      ctx.save();
      ctx.translate(d.x, d.y);

      const breathe = Math.sin(this.animTime * 4.5) * 0.025;
      const bounceY = d.state === 'happy' ? -Math.abs(Math.sin(this.animTime * 11)) * 12 : 0;
      ctx.translate(0, bounceY);
      ctx.rotate(clamp(d.roll * 0.25, -0.45, 0.45));
      ctx.scale(1 + breathe, 1 - breathe);

      // 1. 短腿与深褐炭色蹼足（还原三视图外八短腿 + 渐变深褐脚掌）
      const drawLeg = (side) => {
        ctx.save();
        ctx.scale(side, 1);
        const legGrad = ctx.createLinearGradient(11, 20, 14, 34);
        legGrad.addColorStop(0, '#F0BA38');
        legGrad.addColorStop(0.55, '#B5893D');
        legGrad.addColorStop(1, '#4E4337');
        ctx.fillStyle = legGrad;
        ctx.strokeStyle = '#5B4220';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(8, 20);
        ctx.quadraticCurveTo(13, 27, 15, 30);
        ctx.quadraticCurveTo(23, 31, 24, 33.5);
        ctx.quadraticCurveTo(16, 35, 9, 33.2);
        ctx.quadraticCurveTo(6, 28, 5, 21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawLeg(-1);
      drawLeg(1);

      // 2. 下垂手臂（暖黄过渡到深褐指尖）
      const armWave = d.state === 'happy' ? Math.sin(this.animTime * 15) * 0.22 : (d.state === 'scared' ? Math.sin(this.animTime * 22) * 0.14 : 0);
      const drawArm = (side) => {
        ctx.save();
        ctx.scale(side, 1);
        ctx.translate(18, -4);
        ctx.rotate(-0.18 + armWave);
        const armGrad = ctx.createLinearGradient(0, -2, 6, 24);
        armGrad.addColorStop(0, '#F7D04A');
        armGrad.addColorStop(0.68, '#E6AC2E');
        armGrad.addColorStop(0.86, '#6E5A3E');
        armGrad.addColorStop(1, '#3F352C');
        ctx.fillStyle = armGrad;
        ctx.strokeStyle = '#5B4220';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-2, -3);
        ctx.bezierCurveTo(8, 2, 11, 13, 7, 23);
        ctx.quadraticCurveTo(4, 26, 1, 22);
        ctx.bezierCurveTo(-1, 14, -2, 6, -4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawArm(-1);
      drawArm(1);

      // 3. 正版保龄球梨形软陶躯干（头肩一体平滑过渡，上窄圆头下宽圆腹）
      const bodyGrad = ctx.createRadialGradient(-7, -22, 4, 0, 4, 40);
      bodyGrad.addColorStop(0, '#FFF08A');
      bodyGrad.addColorStop(0.35, '#F8D452');
      bodyGrad.addColorStop(0.78, '#EEB431');
      bodyGrad.addColorStop(1, '#D6941E');

      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.bezierCurveTo(10, -35, 14, -27, 16, -16);
      ctx.bezierCurveTo(19, -5, 27, 4, 26, 17);
      ctx.bezierCurveTo(25, 28, 13, 30, 0, 30);
      ctx.bezierCurveTo(-13, 30, -25, 28, -26, 17);
      ctx.bezierCurveTo(-27, 4, -19, -5, -16, -16);
      ctx.bezierCurveTo(-14, -27, -10, -35, 0, -35);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#6A4D22';
      ctx.stroke();

      // 4. 标志性饱满微凸奶白大圆肚 (#FBF6EA)
      const bellyGrad = ctx.createRadialGradient(-4, 4, 2, 0, 10, 21);
      bellyGrad.addColorStop(0, '#FFFDF7');
      bellyGrad.addColorStop(0.68, '#FBF4E3');
      bellyGrad.addColorStop(1, '#E6D6B5');
      ctx.fillStyle = bellyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 9.5, 19.5, 16.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 顶部柔和软陶高光
      ctx.fillStyle = 'rgba(255, 252, 224, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-4, -28, 5, 3, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // 5. 面部表情（正常 / 紧张 / 胜利 / 被蛰肿成委屈猪头 / 烫伤）
      if (d.state === 'stung') {
        const sw = 0.5 + d.swell * 0.5;
        ctx.fillStyle = '#FB7185';
        ctx.strokeStyle = '#9F1239';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.ellipse(-6, -34 * sw, 8 * sw, 6.5 * sw, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDA4AF';
        ctx.beginPath();
        ctx.ellipse(-16, -16, 11 * sw, 9.5 * sw, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(16, -16, 11 * sw, 9.5 * sw, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#3B2314';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-12, -25);
        ctx.lineTo(-5, -22);
        ctx.moveTo(12, -25);
        ctx.lineTo(5, -22);
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(-9.5, -18, 2.8, 0, Math.PI * 2);
        ctx.arc(9.5, -18, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F472B6';
        ctx.strokeStyle = '#831843';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.ellipse(0, -16, 8 * sw, 5.8 * sw, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#831843';
        ctx.beginPath();
        ctx.arc(-2.6, -16, 1.6, 0, Math.PI * 2);
        ctx.arc(2.6, -16, 1.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#3B2314';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6.5, -8);
        ctx.quadraticCurveTo(0, -12, 6.5, -8);
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
          const ang = this.animTime * 5 + (i * Math.PI * 2) / 3;
          const sx = Math.cos(ang) * 18;
          const sy = -45 + Math.sin(ang) * 4.5;
          this.drawMiniStar(ctx, sx, sy, 4.8, '#FDE047');
        }
      } else {
        // 正版宽距橄榄绿眼圈 + 大黑瞳孔（还原三视图）
        const drawNaiwaEye = (ex, ey) => {
          if (d.state === 'happy') {
            ctx.strokeStyle = '#3B2A14';
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(ex, ey + 1.5, 4.4, Math.PI * 1.15, Math.PI * 1.85);
            ctx.stroke();
            return;
          }
          if (d.state === 'burned') {
            ctx.strokeStyle = '#3B2A14';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(ex - 3.6, ey - 3.6);
            ctx.lineTo(ex + 3.6, ey + 3.6);
            ctx.moveTo(ex + 3.6, ey - 3.6);
            ctx.lineTo(ex - 3.6, ey + 3.6);
            ctx.stroke();
            return;
          }
          if (d.isBlinking && d.state === 'normal') {
            ctx.strokeStyle = '#3B2A14';
            ctx.lineWidth = 2.3;
            ctx.beginPath();
            ctx.moveTo(ex - 4.2, ey);
            ctx.lineTo(ex + 4.2, ey);
            ctx.stroke();
            return;
          }
          ctx.fillStyle = '#739448';
          ctx.beginPath();
          ctx.ellipse(ex, ey, 4.5, 5.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#151915';
          ctx.beginPath();
          ctx.ellipse(ex, ey + 0.2, 2.9, 3.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - 1.1, ey - 1.4, 1.2, 0, Math.PI * 2);
          ctx.fill();
        };

        drawNaiwaEye(-7.5, -24.5);
        drawNaiwaEye(7.5, -24.5);

        // 标志性呆萌小平嘴（无狗鼻）
        ctx.strokeStyle = '#5D441B';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        if (d.state === 'scared') {
          ctx.fillStyle = '#991B1B';
          ctx.beginPath();
          ctx.ellipse(0, -16.5, 3.8, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.ellipse(15, -29 + Math.sin(this.animTime * 10) * 2, 2.3, 3.8, 0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (d.state === 'burned') {
          ctx.fillStyle = '#991B1B';
          ctx.beginPath();
          ctx.arc(0, -16.5, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (d.state === 'happy') {
          ctx.beginPath();
          ctx.moveTo(-5.5, -18);
          ctx.quadraticCurveTo(0, -13.5, 5.5, -18);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-5.2, -17.8);
          ctx.quadraticCurveTo(0, -16.2, 5.2, -17.8);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    // 绘制敌人「虎头蜂奶蛙群」（黑黄条纹蜜蜂身 + 凶萌奶蛙脸 + 透明振翅）
    drawBees(ctx) {
      for (const b of this.bees) {
        ctx.save();
        ctx.translate(b.x, b.y);
        const facingLeft = b.vx < -10;
        if (facingLeft) ctx.scale(-1, 1);

        const tilt = clamp(b.vy * 0.0012, -0.35, 0.35);
        ctx.rotate(tilt);

        // 快速振动的透明双翅
        const wingFlap = Math.sin(b.wingPhase) * 0.45;
        ctx.save();
        ctx.translate(-3, -12);
        ctx.rotate(-0.4 + wingFlap);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(-4, -5, 11, 5.8, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(2, -12);
        ctx.rotate(0.25 - wingFlap);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(3, -5, 9.5, 5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // 尾部毒针
        ctx.fillStyle = '#1E1B18';
        ctx.beginPath();
        ctx.moveTo(-15, 0);
        ctx.lineTo(-24, 2);
        ctx.lineTo(-15, 5);
        ctx.closePath();
        ctx.fill();

        // 圆胖暖黄蜜蜂身 (#FFD43B)
        ctx.fillStyle = '#FFD43B';
        ctx.strokeStyle = '#2D1B10';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16.5, 13.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 黑色条纹
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, 15.5, 12.5, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#261C15';
        ctx.fillRect(-13, -14, 5, 28);
        ctx.fillRect(-4, -14, 5, 28);
        ctx.restore();

        // 触角
        ctx.strokeStyle = '#2D1B10';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(8, -11);
        ctx.quadraticCurveTo(12, -19, 16, -18);
        ctx.moveTo(4, -12);
        ctx.quadraticCurveTo(6, -19, 10, -19);
        ctx.stroke();

        // 凶萌奶蛙脸
        if (b.stunTimer > 0) {
          // 撞到护盾变成挤扁 >< 脸
          ctx.strokeStyle = '#2D1B10';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(6, -5); ctx.lineTo(10, -2); ctx.lineTo(6, 1);
          ctx.moveTo(15, -5); ctx.lineTo(11, -2); ctx.lineTo(15, 1);
          ctx.stroke();
        } else {
          // 怒瞪圆绿眼
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#2D1B10';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(8.5, -2.5, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#2E7D32';
          ctx.beginPath();
          ctx.arc(9.4, -2.5, 1.9, 0, Math.PI * 2);
          ctx.fill();

          // 愤怒八字眉
          ctx.strokeStyle = '#2D1B10';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(5, -7.5);
          ctx.lineTo(13, -4.5);
          ctx.stroke();

          // 怒吼小嘴
          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.ellipse(10.5, 4.5, 3.5, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    drawStrokePolyline(ctx, pts, glowColor, flash) {
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 青蓝灵光外描边（呼应附图黑墨青蓝护盾）
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.lineWidth = LINE_RADIUS * 2 + 8;
      ctx.strokeStyle = flash > 0 ? 'rgba(253, 224, 71, 0.72)' : glowColor;
      ctx.stroke();

      // 浓黑墨水本体
      ctx.lineWidth = LINE_RADIUS * 2;
      ctx.strokeStyle = '#111827';
      ctx.stroke();

      // 内侧晶亮高光细线
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
      ctx.stroke();

      ctx.restore();
    }

    drawShield(ctx) {
      if (!this.shield) return;
      this.drawStrokePolyline(ctx, this.shield.worldPts, 'rgba(56, 189, 248, 0.58)', this.shield.hitFlash);
    }

    drawDrawingPreview(ctx) {
      if (this.drawingPts.length < 2) return;
      const glow = this.inkBlockedFlash > 0 ? 'rgba(248, 113, 113, 0.7)' : 'rgba(56, 189, 248, 0.55)';
      this.drawStrokePolyline(ctx, this.drawingPts, glow, 0);
    }

    drawFirstLevelHint(ctx) {
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -this.animTime * 45;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255, 246, 220, 0.72)';
      ctx.beginPath();
      ctx.arc(640, 535, 92, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 16px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#1e1b18';
      ctx.textAlign = 'center';
      ctx.fillText('按住拖拽一笔画弧保护它！', 640, 422);
      ctx.restore();
    }

    drawMiniStar(ctx, x, y, r, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        if (i === 0) ctx.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
        else ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * r * 0.45, Math.sin(a2) * r * 0.45);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawParticlesAndPopups(ctx) {
      for (const pt of this.particles) {
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.star) {
          this.drawMiniStar(ctx, pt.x, pt.y, pt.r * 2.2, pt.color);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const pp of this.popups) {
        const alpha = clamp(pp.life / pp.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 22px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(20, 18, 16, 0.85)';
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }
    }

    loop(now) {
      const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__saveNaiwaGame = new SaveNaiwaGame();
  });
})();
