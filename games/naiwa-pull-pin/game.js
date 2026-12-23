(() => {
  'use strict';

  const GAME_ID = 'naiwa-pull-pin';
  const LOGICAL_W = 1280;
  const LOGICAL_H = 720;
  const FIXED_DT_MAX = 0.05;
  const SUBSTEPS = 4;
  const GRAVITY = 560;
  const PIN_HALF_T = 10;
  const MAX_EFFECT_PARTICLES = 180;
  const MAX_EFFECT_TEXTS = 30;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hudLevel = document.getElementById('hudLevel');
  const hudMaxLevel = document.getElementById('hudMaxLevel');
  const hudGold = document.getElementById('hudGold');
  const hudScore = document.getElementById('hudScore');
  const hudStars = document.getElementById('hudStars');
  const hudTip = document.getElementById('hudTip');

  const startOverlay = document.getElementById('startOverlay');
  const levelOverlay = document.getElementById('levelOverlay');
  const pauseModal = document.getElementById('pauseModal');
  const resultOverlay = document.getElementById('resultOverlay');
  const levelGrid = document.getElementById('levelGrid');

  const btnPause = document.getElementById('btnPause');
  const pauseResumeBtn = document.getElementById('pauseResumeBtn');
  const pauseRetryBtn = document.getElementById('pauseRetryBtn');
  const pauseLevelBtn = document.getElementById('pauseLevelBtn');
  const pauseSettleBtn = document.getElementById('pauseSettleBtn');

  const resultIcon = document.getElementById('resultIcon');
  const resultTitle = document.getElementById('resultTitle');
  const resultSub = document.getElementById('resultSub');
  const resultStars = document.getElementById('resultStars');
  const resultMetrics = document.getElementById('resultMetrics');
  const coinBanner = document.getElementById('coinBanner');
  const resultPrimaryBtn = document.getElementById('resultPrimaryBtn');
  const resultSecondaryBtn = document.getElementById('resultSecondaryBtn');

  const muteBtn = document.getElementById('muteBtn');

  // ---------- Audio ----------
  const Sound = {
    ctx: null,
    muted: false,
    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freqStart, freqEnd, dur, type = 'sine', gain = 0.08) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now);
      osc.stop(now + dur);
    },
    pinPull() {
      this.tone(520, 960, 0.14, 'triangle', 0.09);
      setTimeout(() => this.tone(820, 1280, 0.1, 'sine', 0.05), 40);
    },
    coin() {
      this.tone(920, 1480, 0.09, 'sine', 0.055);
    },
    sizzle() {
      this.tone(240, 110, 0.16, 'sawtooth', 0.035);
    },
    crush() {
      this.tone(150, 55, 0.24, 'square', 0.09);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => this.tone(f, f * 1.02, 0.22, 'triangle', 0.08), i * 85);
      });
    },
    lose() {
      [340, 260, 180].forEach((f, i) => {
        setTimeout(() => this.tone(f, f * 0.85, 0.24, 'sawtooth', 0.06), i * 110);
      });
    }
  };

  // ---------- Helper geometry & offscreen sprites ----------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function drawRoundedRect(c, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function createLavaGlowSprite() {
    const size = 64;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Outer semi-transparent fiery aura (replaces expensive blur)
    const aura = octx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.5);
    aura.addColorStop(0, 'rgba(255, 130, 32, 0.72)');
    aura.addColorStop(0.55, 'rgba(255, 92, 18, 0.34)');
    aura.addColorStop(1, 'rgba(255, 68, 12, 0)');
    octx.fillStyle = aura;
    octx.beginPath();
    octx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
    octx.fill();

    // Inner bright molten core
    const coreR = size * 0.29;
    const core = octx.createRadialGradient(cx - 3.5, cy - 3.5, 1.5, cx, cy, coreR);
    core.addColorStop(0, '#fff59d');
    core.addColorStop(0.45, '#ff7a1f');
    core.addColorStop(0.85, '#dc2626');
    core.addColorStop(1, '#991b1b');
    octx.fillStyle = core;
    octx.beginPath();
    octx.arc(cx, cy, coreR, 0, Math.PI * 2);
    octx.fill();

    return off;
  }

  const lavaGlowSprite = createLavaGlowSprite();

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 1e-6) {
      t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
    }
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    const ex = px - cx;
    const ey = py - cy;
    return { d: Math.hypot(ex, ey), cx, cy, t, nx: ex, ny: ey };
  }

  function makeGrid(type, x, y, cols, rows, gap, r) {
    const arr = [];
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const jx = ((ry % 2) * 0.35 - 0.17) * gap;
        arr.push({ type, x: x + cx * gap + jx, y: y + ry * gap, r });
      }
    }
    return arr;
  }

  // ---------- 10 Handcrafted Verified-Solvable Levels ----------
  // Logical playfield: stone border frames centered around x=640, y=360.
  const LEVELS = [
    // Level 1: Direct intro — gold above hero, single pin.
    {
      name: '黄金初遇',
      tip: '点击或向右拖动金色圆环，拔出插销让金币落到奶蛙身边。',
      parPulls: 1,
      targetRatio: 0.78,
      hero: { x: 640, y: 586, r: 28 },
      chest: { x: 742, y: 602 },
      walls: [
        // Outer shaft
        { x: 420, y: 90, w: 32, h: 550 },
        { x: 828, y: 90, w: 32, h: 550 },
        { x: 420, y: 90, w: 440, h: 32 },
        { x: 420, y: 620, w: 440, h: 32 },
        // Upper chamber funnel ledges
        { x1: 452, y1: 270, x2: 560, y2: 315, t: 20 },
        { x1: 828, y1: 270, x2: 720, y2: 315, t: 20 }
      ],
      pins: [
        { id: 'p1', x1: 552, y1: 320, x2: 832, y2: 320, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('gold', 590, 200, 6, 4, 21, 9.5)
      ],
      sharks: []
    },

    // Level 2: Lava vs Water classic — quench lava before touching gold/hero.
    {
      name: '水火相济',
      tip: '熔岩会烧毁金币并灼伤奶蛙，清水与熔岩接触会凝结成无害的石块。',
      parPulls: 3,
      targetRatio: 0.75,
      hero: { x: 640, y: 590, r: 28 },
      chest: { x: 760, y: 602 },
      walls: [
        { x: 300, y: 80, w: 30, h: 570 },
        { x: 950, y: 80, w: 30, h: 570 },
        { x: 300, y: 80, w: 680, h: 30 },
        { x: 300, y: 622, w: 680, h: 30 },
        // Upper divider separating water (left) and lava (right)
        { x: 625, y: 110, w: 30, h: 165 },
        // Upper floor wings
        { x1: 330, y1: 280, x2: 520, y2: 280, t: 22 },
        { x1: 950, y1: 280, x2: 760, y2: 280, t: 22 },
        // Middle basin that collects water + lava together
        { x1: 330, y1: 345, x2: 560, y2: 430, t: 22 },
        { x1: 950, y1: 345, x2: 720, y2: 430, t: 22 }
      ],
      pins: [
        { id: 'p_water', x1: 325, y1: 280, x2: 632, y2: 280, ringEnd: 1 },
        { id: 'p_lava', x1: 648, y1: 280, x2: 955, y2: 280, ringEnd: 2 },
        { id: 'p_mid', x1: 552, y1: 434, x2: 955, y2: 434, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('water', 410, 155, 8, 5, 22, 9.5),
        ...makeGrid('lava', 705, 165, 7, 4, 22, 9.5),
        ...makeGrid('gold', 595, 345, 5, 3, 22, 9.5)
      ],
      sharks: []
    },

    // Level 3: Gold below, lava above-left, water above-right — quench lava BEFORE releasing gold!
    {
      name: '先冷后取',
      tip: '注意中间漏斗上方同时存在熔岩与清水，思考哪一步会让金币受损。',
      parPulls: 3,
      targetRatio: 0.78,
      hero: { x: 640, y: 588, r: 28 },
      chest: { x: 520, y: 602 },
      walls: [
        { x: 280, y: 76, w: 30, h: 576 },
        { x: 970, y: 76, w: 30, h: 576 },
        { x: 280, y: 76, w: 720, h: 30 },
        { x: 280, y: 622, w: 720, h: 30 },
        // Upper short headers so vertical pins seal completely down to the chute floors
        { x: 520, y: 106, w: 26, h: 112 },
        { x: 734, y: 106, w: 26, h: 112 },
        // Chute walls from left and right into middle
        { x1: 310, y1: 320, x2: 525, y2: 392, t: 22 },
        { x1: 970, y1: 320, x2: 755, y2: 392, t: 22 },
        // Mid shelf floor holding gold above hero
        { x1: 525, y1: 392, x2: 575, y2: 432, t: 20 },
        { x1: 755, y1: 392, x2: 705, y2: 432, t: 20 }
      ],
      pins: [
        { id: 'p_left', x1: 533, y1: 205, x2: 533, y2: 400, ringEnd: 1 },
        { id: 'p_right', x1: 747, y1: 205, x2: 747, y2: 400, ringEnd: 1 },
        { id: 'p_gold', x1: 568, y1: 436, x2: 975, y2: 436, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('lava', 355, 225, 6, 3, 22, 9.5),
        ...makeGrid('water', 790, 200, 7, 4, 22, 9.5),
        ...makeGrid('gold', 588, 300, 5, 4, 22, 9.5)
      ],
      sharks: []
    },

    // Level 4: Meet Shark Naiwa! Use lava to eliminate the shark, send gold to hero safely.
    {
      name: '岩浆伏鲨',
      tip: '鲨鱼奶蛙会袭击探险奶蛙，但熔岩和巨石都能制服它。',
      parPulls: 2,
      targetRatio: 0.78,
      requireKillSharks: true,
      hero: { x: 420, y: 588, r: 28 },
      chest: { x: 345, y: 602 },
      walls: [
        { x: 260, y: 78, w: 30, h: 572 },
        { x: 990, y: 78, w: 30, h: 572 },
        { x: 260, y: 78, w: 760, h: 30 },
        { x: 260, y: 622, w: 760, h: 30 },
        // Upper divider separating gold (left) and lava (right)
        { x: 600, y: 108, w: 28, h: 206 },
        // Small side bumper guiding gold down
        { x1: 290, y1: 260, x2: 350, y2: 295, t: 20 },
        // Middle divider keeping hero safe from shark
        { x: 600, y: 314, w: 28, h: 308 }
      ],
      pins: [
        { id: 'p_gold', x1: 285, y1: 314, x2: 608, y2: 314, ringEnd: 1 },
        { id: 'p_lava', x1: 622, y1: 314, x2: 995, y2: 314, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('gold', 385, 190, 7, 4, 22, 9.5),
        ...makeGrid('lava', 710, 175, 8, 4, 22, 9.5)
      ],
      sharks: [
        { x: 800, y: 586, r: 30, minX: 670, maxX: 940, speed: 68 }
      ]
    },

    // Level 5: Boulder crushes Shark!
    {
      name: '巨石镇鲨',
      tip: '重型巨石不会被熔岩销毁，沿斜坡滚落能击倒鲨鱼奶蛙。',
      parPulls: 3,
      targetRatio: 0.68,
      requireKillSharks: true,
      hero: { x: 400, y: 588, r: 28 },
      chest: { x: 326, y: 602 },
      walls: [
        { x: 250, y: 78, w: 30, h: 572 },
        { x: 1000, y: 78, w: 30, h: 572 },
        { x: 250, y: 78, w: 780, h: 30 },
        { x: 250, y: 622, w: 780, h: 30 },
        // Top-left gold chamber divider
        { x: 540, y: 108, w: 28, h: 210 },
        // Lower short divider header above the shark gate pin
        { x: 560, y: 318, w: 28, h: 112 }
      ],
      pins: [
        { id: 'p_boulder', x1: 560, y1: 318, x2: 1005, y2: 318, ringEnd: 2 },
        { id: 'p_gold_l', x1: 275, y1: 318, x2: 552, y2: 318, ringEnd: 1 },
        { id: 'p_mid', x1: 574, y1: 428, x2: 574, y2: 624, ringEnd: 1 }
      ],
      items: [
        { type: 'boulder', x: 760, y: 215, r: 24 },
        ...makeGrid('gold', 350, 200, 6, 4, 22, 9.5),
        ...makeGrid('gold', 690, 520, 4, 2, 22, 9.5)
      ],
      sharks: [
        { x: 780, y: 586, r: 30, minX: 635, maxX: 950, speed: 78 }
      ]
    },

    // Level 6: Triple chamber timing — lava on top, water right, gold center, hero bottom.
    {
      name: '熔岩泄洪',
      tip: '利用斜坡先把危险液体处理掉，再让金币通过安全的通道下落。',
      parPulls: 4,
      targetRatio: 0.78,
      hero: { x: 640, y: 590, r: 28 },
      chest: { x: 748, y: 602 },
      walls: [
        { x: 250, y: 74, w: 30, h: 578 },
        { x: 1000, y: 74, w: 30, h: 578 },
        { x: 250, y: 74, w: 780, h: 30 },
        { x: 250, y: 622, w: 780, h: 30 },
        // Upper walls
        { x: 525, y: 104, w: 26, h: 170 },
        { x: 729, y: 104, w: 26, h: 170 },
        // Middle funnels
        { x1: 280, y1: 315, x2: 520, y2: 390, t: 22 },
        { x1: 1000, y1: 315, x2: 760, y2: 390, t: 22 },
        // Catch basin shelf above hero
        { x1: 480, y1: 425, x2: 575, y2: 455, t: 22 },
        { x1: 800, y1: 425, x2: 705, y2: 455, t: 22 }
      ],
      pins: [
        { id: 'p_lava', x1: 275, y1: 274, x2: 535, y2: 274, ringEnd: 1 },
        { id: 'p_gold', x1: 545, y1: 274, x2: 735, y2: 274, ringEnd: 2 },
        { id: 'p_water', x1: 745, y1: 274, x2: 1005, y2: 274, ringEnd: 2 },
        { id: 'p_bottom', x1: 568, y1: 458, x2: 1005, y2: 458, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('lava', 340, 155, 6, 4, 22, 9.5),
        ...makeGrid('gold', 580, 155, 6, 4, 22, 9.5),
        ...makeGrid('water', 790, 138, 8, 5, 22, 9.5)
      ],
      sharks: []
    },

    // Level 7: Dual hazard dump — lava on left drops straight onto shark, gold in mid, water on right quenches if needed.
    {
      name: '双闸分流',
      tip: '左右两边的液体会流向不同的地方，看清斜坡坡度再决定拔针顺序。',
      parPulls: 4,
      targetRatio: 0.78,
      requireKillSharks: true,
      hero: { x: 820, y: 588, r: 28 },
      chest: { x: 912, y: 602 },
      walls: [
        { x: 240, y: 74, w: 30, h: 578 },
        { x: 1010, y: 74, w: 30, h: 578 },
        { x: 240, y: 74, w: 800, h: 30 },
        { x: 240, y: 622, w: 800, h: 30 },
        // Center shaft wall separating left shark pit from hero chamber
        { x: 560, y: 380, w: 28, h: 242 },
        // Left upper lava chamber walls
        { x: 465, y: 104, w: 26, h: 170 },
        // Middle upper gold chamber walls
        { x: 750, y: 104, w: 26, h: 170 },
        // Chutes guiding gold (mid) & water (right) into the middle holding shelf above hero
        { x1: 588, y1: 350, x2: 710, y2: 408, t: 20 },
        { x1: 1010, y1: 315, x2: 830, y2: 408, t: 20 }
      ],
      pins: [
        { id: 'p_lava_out', x1: 265, y1: 274, x2: 475, y2: 274, ringEnd: 1 },
        { id: 'p_gold_drop', x1: 485, y1: 274, x2: 760, y2: 274, ringEnd: 2 },
        { id: 'p_water', x1: 770, y1: 274, x2: 1015, y2: 274, ringEnd: 2 },
        { id: 'p_mid_gate', x1: 702, y1: 412, x2: 1015, y2: 412, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('lava', 310, 155, 6, 4, 22, 9.5),
        ...makeGrid('gold', 540, 155, 7, 4, 22, 9.5),
        ...makeGrid('water', 820, 145, 7, 5, 22, 9.5)
      ],
      sharks: [
        { x: 400, y: 586, r: 30, minX: 305, maxX: 520, speed: 64 }
      ]
    },

    // Level 8: Two-stage Shark & Lava gauntlet.
    {
      name: '暗礁伏击',
      tip: '鲨鱼奶蛙就在下方巡逻，先把上层的威胁转化为优势。',
      parPulls: 4,
      targetRatio: 0.78,
      hero: { x: 640, y: 590, r: 28 },
      chest: { x: 745, y: 602 },
      walls: [
        { x: 240, y: 74, w: 30, h: 578 },
        { x: 1010, y: 74, w: 30, h: 578 },
        { x: 240, y: 74, w: 800, h: 30 },
        { x: 240, y: 622, w: 800, h: 30 },
        // Upper three compartments: Gold | Lava | Water
        { x: 495, y: 104, w: 26, h: 170 },
        { x: 755, y: 104, w: 26, h: 170 },
        // Funnels into central ledge above shark
        { x1: 270, y1: 308, x2: 510, y2: 372, t: 22 },
        { x1: 1010, y1: 308, x2: 770, y2: 372, t: 22 },
        // Lower walls protecting hero slightly while shark patrols right
        { x: 500, y: 472, w: 26, h: 150 },
        { x1: 526, y1: 420, x2: 605, y2: 452, t: 20 }
      ],
      pins: [
        { id: 'p_gold', x1: 265, y1: 274, x2: 505, y2: 274, ringEnd: 1 },
        { id: 'p_lava', x1: 515, y1: 274, x2: 765, y2: 274, ringEnd: 2 },
        { id: 'p_water', x1: 775, y1: 274, x2: 1015, y2: 274, ringEnd: 2 },
        { id: 'p_drop', x1: 598, y1: 456, x2: 1015, y2: 456, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('gold', 315, 160, 7, 4, 22, 9.5),
        ...makeGrid('lava', 560, 155, 7, 4, 22, 9.5),
        ...makeGrid('water', 815, 145, 7, 5, 22, 9.5)
      ],
      sharks: [
        { x: 860, y: 586, r: 30, minX: 740, maxX: 965, speed: 70 }
      ]
    },

    // Level 9: Hero perched on a pin! Drop boulder/lava safely to eliminate shark, then drop hero to gold.
    {
      name: '高台涉险',
      tip: '探险奶蛙也受重力影响，拔出脚下插销前务必确认下方已安全。',
      parPulls: 4,
      targetRatio: 0.78,
      requireKillSharks: true,
      hero: { x: 400, y: 262, r: 28 },
      chest: { x: 525, y: 602 },
      walls: [
        { x: 240, y: 74, w: 30, h: 578 },
        { x: 1010, y: 74, w: 30, h: 578 },
        { x: 240, y: 74, w: 800, h: 30 },
        { x: 240, y: 622, w: 800, h: 30 },
        // Hero upper room right wall
        { x: 530, y: 104, w: 26, h: 196 },
        // Right upper room divider (boulder | lava)
        { x: 775, y: 104, w: 26, h: 196 },
        // Funnels in middle with crisp clearance below upper pins
        { x1: 556, y1: 332, x2: 710, y2: 392, t: 22 },
        { x1: 1010, y1: 332, x2: 830, y2: 392, t: 22 }
      ],
      pins: [
        { id: 'p_hero', x1: 265, y1: 300, x2: 540, y2: 300, ringEnd: 1 },
        { id: 'p_boulder', x1: 550, y1: 300, x2: 785, y2: 300, ringEnd: 2 },
        { id: 'p_lava', x1: 795, y1: 300, x2: 1015, y2: 300, ringEnd: 2 },
        { id: 'p_mid', x1: 702, y1: 396, x2: 1015, y2: 396, ringEnd: 2 }
      ],
      items: [
        { type: 'boulder', x: 655, y: 235, r: 24 },
        ...makeGrid('lava', 840, 175, 6, 4, 22, 9.5),
        ...makeGrid('gold', 345, 535, 7, 3, 22, 9.5)
      ],
      sharks: [
        { x: 820, y: 586, r: 30, minX: 660, maxX: 960, speed: 76 }
      ]
    },

    // Level 10: Finale — Lava, Water, Boulder, Shark, and Treasure pile!
    {
      name: '地牢终章',
      tip: '终极地牢机关：用好清水、熔岩与巨石的配合，护送奶蛙抱回全部宝藏。',
      parPulls: 5,
      targetRatio: 0.78,
      hero: { x: 640, y: 590, r: 28 },
      chest: { x: 745, y: 602 },
      walls: [
        { x: 210, y: 70, w: 30, h: 582 },
        { x: 1040, y: 70, w: 30, h: 582 },
        { x: 210, y: 70, w: 860, h: 30 },
        { x: 210, y: 622, w: 860, h: 30 },
        // Top 4-bay walls: Water | Lava | Gold | Boulder
        { x: 425, y: 100, w: 24, h: 170 },
        { x: 628, y: 100, w: 24, h: 170 },
        { x: 832, y: 100, w: 24, h: 170 },
        // Middle funnels
        { x1: 240, y1: 315, x2: 470, y2: 392, t: 22 },
        { x1: 1040, y1: 315, x2: 810, y2: 392, t: 22 },
        // Center shelf above hero
        { x1: 470, y1: 392, x2: 560, y2: 440, t: 22 },
        { x1: 810, y1: 392, x2: 720, y2: 440, t: 22 },
        // Lower divider separating hero from patrolling shark
        { x: 465, y: 495, w: 24, h: 127 }
      ],
      pins: [
        { id: 'p_water', x1: 235, y1: 270, x2: 435, y2: 270, ringEnd: 1 },
        { id: 'p_lava', x1: 445, y1: 270, x2: 638, y2: 270, ringEnd: 1 },
        { id: 'p_gold', x1: 648, y1: 270, x2: 842, y2: 270, ringEnd: 2 },
        { id: 'p_boulder', x1: 852, y1: 270, x2: 1045, y2: 270, ringEnd: 2 },
        { id: 'p_bottom', x1: 552, y1: 445, x2: 1045, y2: 445, ringEnd: 2 }
      ],
      items: [
        ...makeGrid('water', 270, 140, 7, 5, 21, 9.5),
        ...makeGrid('lava', 475, 155, 6, 4, 21, 9.5),
        ...makeGrid('gold', 675, 145, 7, 4, 21, 9.5),
        { type: 'boulder', x: 935, y: 205, r: 24 }
      ],
      sharks: [
        { x: 350, y: 586, r: 30, minX: 275, maxX: 435, speed: 75 }
      ]
    }
  ];

  // ---------- Game State ----------
  const game = {
    started: false,
    paused: false,
    levelIdx: 0,
    phase: 'playing', // 'playing' | 'won' | 'lost'
    resultModalMode: 'won', // 'won' | 'lost' | 'settle'
    uiTime: 0,
    levelScores: new Array(LEVELS.length).fill(0),
    levelStars: new Array(LEVELS.length).fill(0),
    lastSubmittedScore: -1,

    walls: [],
    pins: [],
    particles: [],
    effects: [],
    sharks: [],
    hero: null,
    chest: null,

    pullsUsed: 0,
    totalGold: 0,
    targetGold: 0,
    collectedGold: 0,
    ruinedGold: 0,
    sharksKilled: 0,
    loseReason: '',
    elapsed: 0,
    winDelay: 0,

    // pointer / drag state
    activePin: null,
    dragStart: null,
    hoverPin: null
  };

  hudMaxLevel.textContent = String(LEVELS.length);

  // ---------- Helpers for score ----------
  function getTotalScore() {
    return game.levelScores.reduce((a, b) => a + b, 0);
  }
  function getTotalStars() {
    return game.levelStars.reduce((a, b) => a + b, 0);
  }
  function getClearedCount() {
    return game.levelStars.filter((s) => s > 0).length;
  }

  function updateHUD() {
    hudLevel.textContent = String(game.levelIdx + 1);
    hudGold.textContent = `${game.collectedGold} / ${game.targetGold}`;
    hudScore.textContent = String(getTotalScore());
    hudStars.textContent = `${getTotalStars()} / ${LEVELS.length * 3}`;
  }

  // ---------- Level Loading ----------
  function loadLevel(idx, rollbackPrevious = false) {
    game.levelIdx = clamp(idx, 0, LEVELS.length - 1);
    const def = LEVELS[game.levelIdx];

    if (rollbackPrevious) {
      game.levelScores[game.levelIdx] = 0;
      game.levelStars[game.levelIdx] = 0;
    }

    game.phase = 'playing';
    game.paused = false;
    game.pullsUsed = 0;
    game.collectedGold = 0;
    game.ruinedGold = 0;
    game.sharksKilled = 0;
    game.loseReason = '';
    game.elapsed = 0;
    game.winDelay = 0;
    game.activePin = null;
    game.dragStart = null;
    game.hoverPin = null;
    game.effects = [];
    updatePauseButton();

    // Clone walls (convert rect to rect, angled to seg)
    game.walls = def.walls.map((w) => ({ ...w }));

    // Clone pins
    game.pins = def.pins.map((p) => {
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      // pull vector points from non-ring end toward ringEnd
      const dir = p.ringEnd === 1 ? -1 : 1;
      return {
        ...p,
        len,
        ux,
        uy,
        pullX: ux * dir,
        pullY: uy * dir,
        offset: 0,
        targetOffset: 0,
        pulled: false,
        removing: false,
        alpha: 1
      };
    });

    // Clone particles explicitly (zero NaN risk)
    game.particles = def.items.map((it) => ({
      type: it.type,
      x: it.x,
      y: it.y,
      vx: 0,
      vy: 0,
      r: it.r,
      alive: true,
      mass: it.type === 'boulder' ? 8 : it.type === 'gold' ? 2.2 : it.type === 'lava' ? 1.5 : 1.0,
      steamCooldown: 0
    }));

    game.totalGold = game.particles.filter((p) => p.type === 'gold').length;
    game.targetGold = Math.max(1, Math.floor(game.totalGold * def.targetRatio));

    game.hero = {
      x: def.hero.x,
      y: def.hero.y,
      vx: 0,
      vy: 0,
      r: def.hero.r,
      alive: true,
      mood: 'happy', // 'happy' | 'celebrate' | 'hurt'
      bobPhase: 0
    };

    game.chest = def.chest ? { ...def.chest } : null;

    game.sharks = (def.sharks || []).map((s) => ({
      x: s.x,
      y: s.y,
      vx: s.speed || 70,
      vy: 0,
      r: s.r || 30,
      minX: s.minX,
      maxX: s.maxX,
      speed: s.speed || 70,
      alive: true,
      facing: 1
    }));

    hudTip.textContent = def.tip;
    updateHUD();
  }

  function retryCurrentLevel() {
    hideOverlays();
    loadLevel(game.levelIdx, true);
  }

  // ---------- Overlays, Pause & Leaderboard ----------
  function updatePauseButton() {
    if (!btnPause) return;
    btnPause.textContent = game.paused ? '▶' : '⏸';
    btnPause.title = game.paused ? '继续解谜 (P / Esc)' : '暂停游戏 (P / Esc)';
  }

  function hideOverlays() {
    startOverlay.classList.add('hidden');
    levelOverlay.classList.add('hidden');
    pauseModal.classList.add('hidden');
    resultOverlay.classList.add('hidden');
  }

  function canPause() {
    return game.started && game.phase === 'playing';
  }

  function pauseGame(showModal = true) {
    if (!canPause()) return;
    game.paused = true;
    clearPointer();
    game.hoverPin = null;
    updatePauseButton();
    if (
      showModal &&
      startOverlay.classList.contains('hidden') &&
      levelOverlay.classList.contains('hidden') &&
      resultOverlay.classList.contains('hidden')
    ) {
      pauseModal.classList.remove('hidden');
    }
  }

  function resumeGame() {
    game.paused = false;
    pauseModal.classList.add('hidden');
    updatePauseButton();
    lastTime = performance.now();
    startLoop();
  }

  function togglePause() {
    if (!canPause()) return;
    if (game.paused || !pauseModal.classList.contains('hidden')) {
      resumeGame();
    } else if (
      startOverlay.classList.contains('hidden') &&
      levelOverlay.classList.contains('hidden') &&
      resultOverlay.classList.contains('hidden')
    ) {
      pauseGame(true);
    }
  }

  function openLevelSelect() {
    clearPointer();
    game.hoverPin = null;
    levelGrid.innerHTML = '';
    LEVELS.forEach((lvl, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lvl-cell';
      if (i === game.levelIdx) btn.classList.add('active');
      if (game.levelStars[i] > 0) btn.classList.add('cleared');
      const st = game.levelStars[i];
      const starsStr = '★'.repeat(st) + '☆'.repeat(3 - st);
      btn.innerHTML = `
        <span class="lvl-num">${i + 1}</span>
        <span class="lvl-name">${lvl.name}</span>
        <span class="lvl-stars">${starsStr}</span>
      `;
      btn.addEventListener('click', () => {
        game.started = true;
        hideOverlays();
        loadLevel(i, game.levelStars[i] > 0);
      });
      levelGrid.appendChild(btn);
    });
    startOverlay.classList.add('hidden');
    pauseModal.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    levelOverlay.classList.remove('hidden');
  }

  function submitScoreIfNeeded() {
    const total = getTotalScore();
    if (total <= 0 || total <= game.lastSubmittedScore) return null;
    const store = window.PlayroomStore;
    const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
    if (!submitFn) return null;
    game.lastSubmittedScore = total;
    return submitFn.call(store, GAME_ID, total, {
      cleared: getClearedCount(),
      stars: getTotalStars(),
      goldSaved: game.collectedGold
    });
  }

  function showCoinBanner(res) {
    if (res && res.coins && res.coins.earned > 0) {
      coinBanner.textContent = `🪙 本轮获得 +${res.coins.earned} 奶盖币`;
      coinBanner.classList.remove('hidden');
    } else {
      coinBanner.classList.add('hidden');
    }
  }

  function showWinModal(scoreEarned, stars) {
    game.resultModalMode = 'won';
    resultIcon.textContent = '🎉';
    resultTitle.textContent = `第 ${game.levelIdx + 1} 关通关！`;
    resultSub.textContent = `${LEVELS[game.levelIdx].name} — 探险奶蛙安全带回了宝藏！`;
    resultStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    resultMetrics.innerHTML = `
      <div class="metric-box"><span>获得金币</span><strong>${game.collectedGold} / ${game.totalGold}</strong></div>
      <div class="metric-box"><span>拔针步数</span><strong>${game.pullsUsed}</strong></div>
      <div class="metric-box"><span>本关得分</span><strong>+${scoreEarned}</strong></div>
    `;
    const isLast = game.levelIdx >= LEVELS.length - 1;
    resultPrimaryBtn.textContent = isLast ? '重新挑战第 1 关' : '下一关';
    resultSecondaryBtn.textContent = '重试本关';
    const res = submitScoreIfNeeded();
    showCoinBanner(res);
    resultOverlay.classList.remove('hidden');
  }

  function showLoseModal(reason) {
    game.resultModalMode = 'lost';
    resultIcon.textContent = '💥';
    resultTitle.textContent = '挑战失败';
    resultSub.textContent = reason;
    resultStars.textContent = '☆☆☆';
    resultMetrics.innerHTML = `
      <div class="metric-box"><span>已收金币</span><strong>${game.collectedGold} / ${game.targetGold}</strong></div>
      <div class="metric-box"><span>损毁金币</span><strong>${game.ruinedGold}</strong></div>
      <div class="metric-box"><span>总分</span><strong>${getTotalScore()}</strong></div>
    `;
    resultPrimaryBtn.textContent = '再试一次';
    resultSecondaryBtn.textContent = '选择关卡';
    coinBanner.classList.add('hidden');
    resultOverlay.classList.remove('hidden');
  }

  function showSettleModal() {
    if (game.phase === 'playing' && game.pins.some((p) => p.removing)) {
      return; // wait until active pin pull finishes cleanly
    }
    clearPointer();
    game.hoverPin = null;
    pauseModal.classList.add('hidden');
    game.resultModalMode = 'settle';
    const res = submitScoreIfNeeded();
    resultIcon.textContent = '🪙';
    resultTitle.textContent = '当前进度结算';
    resultSub.textContent = `已通关 ${getClearedCount()} / ${LEVELS.length} 关，随时可以继续冒险。`;
    resultStars.textContent = `★ ${getTotalStars()} / ${LEVELS.length * 3}`;
    resultMetrics.innerHTML = `
      <div class="metric-box"><span>已通关数</span><strong>${getClearedCount()}</strong></div>
      <div class="metric-box"><span>总星级</span><strong>${getTotalStars()}</strong></div>
      <div class="metric-box"><span>总分</span><strong>${getTotalScore()}</strong></div>
    `;
    resultPrimaryBtn.textContent = '继续当前关卡';
    resultSecondaryBtn.textContent = '选择关卡';
    showCoinBanner(res);
    resultOverlay.classList.remove('hidden');
  }

  // ---------- Effects (Capped to prevent unbounded array growth) ----------
  function enforceEffectCap(kind, maxCount) {
    let count = 0;
    for (let i = 0; i < game.effects.length; i++) {
      if ((game.effects[i].kind || 'particle') === kind) count++;
    }
    let excess = count - maxCount;
    if (excess <= 0) return;
    for (let i = 0; i < game.effects.length && excess > 0; ) {
      if ((game.effects[i].kind || 'particle') === kind) {
        game.effects.splice(i, 1);
        excess--;
      } else {
        i++;
      }
    }
  }

  function spawnBurst(x, y, color, count, speed = 120, size = 5) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      game.effects.push({
        kind: 'particle',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: size * (0.6 + Math.random() * 0.7),
        color
      });
    }
    enforceEffectCap('particle', MAX_EFFECT_PARTICLES);
  }

  function spawnFloatText(x, y, text, color = '#ffe88a') {
    game.effects.push({
      kind: 'text',
      x,
      y,
      vx: 0,
      vy: -42,
      life: 0.85,
      maxLife: 0.85,
      size: 16,
      color,
      text
    });
    enforceEffectCap('text', MAX_EFFECT_TEXTS);
  }

  // ---------- Physics ----------
  function resolveCircleRect(obj, rect, bounce = 0.25) {
    const cx = clamp(obj.x, rect.x, rect.x + rect.w);
    const cy = clamp(obj.y, rect.y, rect.y + rect.h);
    const dx = obj.x - cx;
    const dy = obj.y - cy;
    const dist2 = dx * dx + dy * dy;
    const r = obj.r;
    if (dist2 < r * r) {
      let dist = Math.sqrt(dist2);
      let nx = 0;
      let ny = -1;
      if (dist > 1e-5) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        // Inside rect fallback
        const dl = Math.abs(obj.x - rect.x);
        const dr = Math.abs(rect.x + rect.w - obj.x);
        const dt = Math.abs(obj.y - rect.y);
        const db = Math.abs(rect.y + rect.h - obj.y);
        const m = Math.min(dl, dr, dt, db);
        if (m === dt) { nx = 0; ny = -1; }
        else if (m === db) { nx = 0; ny = 1; }
        else if (m === dl) { nx = -1; ny = 0; }
        else { nx = 1; ny = 0; }
        dist = 0;
      }
      const pen = r - dist;
      obj.x += nx * pen;
      obj.y += ny * pen;
      const vn = obj.vx * nx + obj.vy * ny;
      if (vn < 0) {
        obj.vx -= (1 + bounce) * vn * nx;
        obj.vy -= (1 + bounce) * vn * ny;
        // slight friction along tangent
        obj.vx *= 0.96;
      }
      return true;
    }
    return false;
  }

  function resolveCircleSeg(obj, x1, y1, x2, y2, halfT, bounce = 0.22) {
    const res = distToSegment(obj.x, obj.y, x1, y1, x2, y2);
    const minD = obj.r + halfT;
    if (res.d < minD) {
      let nx = res.nx;
      let ny = res.ny;
      let d = res.d;
      if (d < 1e-5) {
        const sx = x2 - x1;
        const sy = y2 - y1;
        const l = Math.hypot(sx, sy) || 1;
        nx = -sy / l;
        ny = sx / l;
        d = 1;
      } else {
        nx /= d;
        ny /= d;
      }
      const pen = minD - res.d;
      obj.x += nx * pen;
      obj.y += ny * pen;
      const vn = obj.vx * nx + obj.vy * ny;
      if (vn < 0) {
        obj.vx -= (1 + bounce) * vn * nx;
        obj.vy -= (1 + bounce) * vn * ny;
        // slight surface slide
        const tx = -ny;
        const ty = nx;
        const vt = obj.vx * tx + obj.vy * ty;
        const damp = obj.type === 'water' ? 0.996 : obj.type === 'lava' ? 0.985 : 0.97;
        obj.vx -= vt * (1 - damp) * tx;
        obj.vy -= vt * (1 - damp) * ty;
      }
      return true;
    }
    return false;
  }

  function stepPhysics(dt) {
    const subDt = dt / SUBSTEPS;

    // Update pin pull animations
    for (const pin of game.pins) {
      if (pin.removing) {
        pin.offset += (pin.len + 260) * dt * 2.2;
        if (pin.offset > pin.len + 80) {
          pin.pulled = true;
          pin.alpha = Math.max(0, pin.alpha - dt * 6);
        }
      }
    }

    for (let s = 0; s < SUBSTEPS; s++) {
      // Hero gravity & walls
      const hero = game.hero;
      if (hero.alive) {
        hero.vy += GRAVITY * subDt;
        hero.x += hero.vx * subDt;
        hero.y += hero.vy * subDt;
        for (const w of game.walls) {
          if (w.w !== undefined) resolveCircleRect(hero, w, 0.05);
          else resolveCircleSeg(hero, w.x1, w.y1, w.x2, w.y2, w.t * 0.5, 0.05);
        }
        for (const p of game.pins) {
          if (p.pulled) continue;
          const x1 = p.x1 + p.pullX * p.offset;
          const y1 = p.y1 + p.pullY * p.offset;
          const x2 = p.x2 + p.pullX * p.offset;
          const y2 = p.y2 + p.pullY * p.offset;
          resolveCircleSeg(hero, x1, y1, x2, y2, PIN_HALF_T, 0.05);
        }
        hero.vx *= 0.94;
        if (hero.y > LOGICAL_H + 80) {
          triggerLose('探险奶蛙掉进深渊了！');
          return;
        }
      }

      // Sharks patrol & gravity
      for (const sh of game.sharks) {
        if (!sh.alive) continue;
        sh.vy += GRAVITY * subDt;
        sh.x += sh.vx * subDt;
        sh.y += sh.vy * subDt;
        if (sh.x <= sh.minX) {
          sh.x = sh.minX;
          sh.vx = Math.abs(sh.speed);
          sh.facing = 1;
        } else if (sh.x >= sh.maxX) {
          sh.x = sh.maxX;
          sh.vx = -Math.abs(sh.speed);
          sh.facing = -1;
        }
        for (const w of game.walls) {
          if (w.w !== undefined) resolveCircleRect(sh, w, 0.05);
          else resolveCircleSeg(sh, w.x1, w.y1, w.x2, w.y2, w.t * 0.5, 0.05);
        }
        for (const p of game.pins) {
          if (p.pulled) continue;
          const x1 = p.x1 + p.pullX * p.offset;
          const y1 = p.y1 + p.pullY * p.offset;
          const x2 = p.x2 + p.pullX * p.offset;
          const y2 = p.y2 + p.pullY * p.offset;
          const hit = resolveCircleSeg(sh, x1, y1, x2, y2, PIN_HALF_T, 0.05);
          if (hit) {
            sh.vx = -sh.vx;
            sh.facing = sh.vx >= 0 ? 1 : -1;
          }
        }
      }

      // Particles integrate & collide with walls/pins
      const parts = game.particles;
      for (let i = 0; i < parts.length; i++) {
        const pt = parts[i];
        if (!pt.alive) continue;
        pt.vy += GRAVITY * (pt.type === 'lava' ? 0.88 : 1) * subDt;
        pt.vx *= pt.type === 'water' ? 0.996 : 0.994;
        pt.x += pt.vx * subDt;
        pt.y += pt.vy * subDt;

        // Clamp max speed to prevent tunneling
        const sp = Math.hypot(pt.vx, pt.vy);
        if (sp > 680) {
          pt.vx = (pt.vx / sp) * 680;
          pt.vy = (pt.vy / sp) * 680;
        }

        const bounce = pt.type === 'gold' ? 0.25 : pt.type === 'boulder' ? 0.12 : 0.08;
        for (const w of game.walls) {
          if (w.w !== undefined) resolveCircleRect(pt, w, bounce);
          else resolveCircleSeg(pt, w.x1, w.y1, w.x2, w.y2, w.t * 0.5, bounce);
        }
        for (const p of game.pins) {
          if (p.pulled) continue;
          const x1 = p.x1 + p.pullX * p.offset;
          const y1 = p.y1 + p.pullY * p.offset;
          const x2 = p.x2 + p.pullX * p.offset;
          const y2 = p.y2 + p.pullY * p.offset;
          resolveCircleSeg(pt, x1, y1, x2, y2, PIN_HALF_T, bounce);
        }
      }

      // Particle-particle collisions & element reactions
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j];
          if (!b.alive) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minD = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD || d2 < 1e-8) continue;

          // Reactions
          const ta = a.type;
          const tb = b.type;
          if ((ta === 'water' && tb === 'lava') || (ta === 'lava' && tb === 'water')) {
            a.type = 'stone';
            b.type = 'stone';
            a.mass = 3.2;
            b.mass = 3.2;
            a.vx *= 0.25;
            a.vy *= 0.25;
            b.vx *= 0.25;
            b.vy *= 0.25;
            if (Math.random() < 0.35) {
              spawnBurst((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, '#e2e8f0', 3, 75, 6);
              Sound.sizzle();
            }
            continue;
          }
          if ((ta === 'lava' && tb === 'gold') || (ta === 'gold' && tb === 'lava')) {
            const gold = ta === 'gold' ? a : b;
            gold.type = 'ash';
            gold.vx *= 0.3;
            gold.vy *= 0.3;
            game.ruinedGold++;
            spawnBurst(gold.x, gold.y, '#ff7828', 6, 95, 5);
            Sound.sizzle();
            continue;
          }

          // Elastic separation weighted by mass
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const pen = minD - d;
          const invMa = 1 / a.mass;
          const invMb = 1 / b.mass;
          const sumInv = invMa + invMb;
          a.x -= nx * pen * (invMa / sumInv);
          a.y -= ny * pen * (invMa / sumInv);
          b.x += nx * pen * (invMb / sumInv);
          b.y += ny * pen * (invMb / sumInv);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const e = (ta === 'water' || tb === 'water') ? 0.08 : 0.16;
            const imp = (-(1 + e) * vn) / sumInv;
            a.vx -= imp * invMa * nx;
            a.vy -= imp * invMa * ny;
            b.vx += imp * invMb * nx;
            b.vy += imp * invMb * ny;
          }
        }
      }

      // Check interactions with Hero and Sharks
      for (let i = 0; i < parts.length; i++) {
        const pt = parts[i];
        if (!pt.alive) continue;

        // Hero interactions
        if (hero.alive) {
          const dHero = Math.hypot(pt.x - hero.x, pt.y - hero.y);
          if (pt.type === 'gold' && dHero < hero.r + pt.r + 14) {
            pt.alive = false;
            game.collectedGold++;
            spawnBurst(pt.x, pt.y, '#ffe066', 6, 110, 4.5);
            Sound.coin();
            updateHUD();
            continue;
          }
          if (pt.type === 'lava' && dHero < hero.r + pt.r - 2) {
            hero.alive = false;
            hero.mood = 'hurt';
            spawnBurst(hero.x, hero.y, '#ff6418', 18, 170, 7);
            triggerLose('熔岩灼伤了探险奶蛙！');
            return;
          }
          if (pt.type === 'boulder' && dHero < hero.r + pt.r - 4) {
            // Gentle nudge unless boulder drops hard from above
            const nx = (hero.x - pt.x) / (dHero || 1);
            const ny = (hero.y - pt.y) / (dHero || 1);
            hero.x += nx * (hero.r + pt.r - 4 - dHero);
            hero.y += ny * (hero.r + pt.r - 4 - dHero);
          }
        }

        // Shark interactions
        for (const sh of game.sharks) {
          if (!sh.alive) continue;
          const dSh = Math.hypot(pt.x - sh.x, pt.y - sh.y);
          if (pt.type === 'lava' && dSh < sh.r + pt.r) {
            sh.alive = false;
            game.sharksKilled++;
            spawnBurst(sh.x, sh.y, '#ff6b24', 22, 180, 7);
            Sound.crush();
          } else if (pt.type === 'boulder' && dSh < sh.r + pt.r + 2) {
            sh.alive = false;
            game.sharksKilled++;
            spawnBurst(sh.x, sh.y, '#cbd5e1', 22, 190, 7);
            Sound.crush();
          }
        }
      }

      // Hero vs alive Shark
      if (hero.alive) {
        for (const sh of game.sharks) {
          if (!sh.alive) continue;
          const d = Math.hypot(sh.x - hero.x, sh.y - hero.y);
          if (d < sh.r + hero.r - 4) {
            hero.alive = false;
            hero.mood = 'hurt';
            spawnBurst(hero.x, hero.y, '#f87171', 16, 150, 6);
            triggerLose('探险奶蛙被鲨鱼奶蛙抓住了！');
            return;
          }
        }
      }
    }

    // Update burst & floating text effects
    for (let i = game.effects.length - 1; i >= 0; i--) {
      const e = game.effects[i];
      e.life -= dt;
      if (e.kind !== 'text') {
        e.vy += 180 * dt;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.life <= 0) game.effects.splice(i, 1);
    }

    // Check gold loss condition
    const remainingGold = game.particles.reduce(
      (acc, p) => acc + (p.alive && p.type === 'gold' ? 1 : 0),
      0
    );
    if (game.collectedGold + remainingGold < game.targetGold) {
      triggerLose('金币被熔岩烧毁太多，无法通关！');
      return;
    }

    // Check win condition (brief delay so player enjoys collection animation)
    if (game.hero.alive && game.collectedGold >= game.targetGold) {
      const def = LEVELS[game.levelIdx];
      const aliveSharks = game.sharks.some((s) => s.alive);
      if (def.requireKillSharks && aliveSharks) {
        game.winDelay = 0;
        hudTip.textContent = '金币已收齐！别忘了用熔岩或巨石制服鲨鱼奶蛙才能过关。';
      } else {
        game.hero.mood = 'celebrate';
        game.winDelay += dt;
        if (game.winDelay >= 0.65) {
          triggerWin();
        }
      }
    }
  }

  function triggerLose(reason) {
    if (game.phase !== 'playing') return;
    game.phase = 'lost';
    game.loseReason = reason;
    Sound.lose();
    setTimeout(() => {
      if (game.phase === 'lost') showLoseModal(reason);
    }, 360);
  }

  function triggerWin() {
    if (game.phase !== 'playing') return;
    game.phase = 'won';
    const def = LEVELS[game.levelIdx];
    const goldRatio = game.collectedGold / Math.max(1, game.totalGold);
    let stars = 1;
    if (goldRatio >= 0.8) stars = 2;
    if (goldRatio >= 0.92 && game.pullsUsed <= def.parPulls + 1) stars = 3;
    if (game.ruinedGold === 0 && game.pullsUsed <= def.parPulls) stars = 3;

    const score =
      game.collectedGold * 25 +
      stars * 120 +
      game.sharksKilled * 200 +
      Math.max(0, 150 - Math.floor(game.elapsed * 3));

    if (score > game.levelScores[game.levelIdx]) {
      game.levelScores[game.levelIdx] = score;
    }
    if (stars > game.levelStars[game.levelIdx]) {
      game.levelStars[game.levelIdx] = stars;
    }
    updateHUD();
    Sound.win();
    showWinModal(score, stars);
  }

  // ---------- Input (Click OR Drag golden ring pin) ----------
  function toLogicalPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / LOGICAL_W, rect.height / LOGICAL_H);
    const drawW = LOGICAL_W * scale;
    const drawH = LOGICAL_H * scale;
    const ox = rect.left + (rect.width - drawW) * 0.5;
    const oy = rect.top + (rect.height - drawH) * 0.5;
    return {
      x: (e.clientX - ox) / scale,
      y: (e.clientY - oy) / scale
    };
  }

  function findPinAt(pt) {
    let best = null;
    let bestD = 34;
    for (const p of game.pins) {
      if (p.pulled || p.removing) continue;
      const x1 = p.x1 + p.pullX * p.offset;
      const y1 = p.y1 + p.pullY * p.offset;
      const x2 = p.x2 + p.pullX * p.offset;
      const y2 = p.y2 + p.pullY * p.offset;
      const rx = p.ringEnd === 1 ? x1 : x2;
      const ry = p.ringEnd === 1 ? y1 : y2;
      const dRing = Math.hypot(pt.x - rx, pt.y - ry);
      if (dRing < 40 && dRing < bestD + 8) {
        best = p;
        bestD = dRing;
        continue;
      }
      const seg = distToSegment(pt.x, pt.y, x1, y1, x2, y2);
      if (seg.d < 22 && seg.d < bestD) {
        best = p;
        bestD = seg.d;
      }
    }
    return best;
  }

  function pullPin(pin) {
    if (!pin || pin.pulled || pin.removing || game.phase !== 'playing') return;
    pin.removing = true;
    game.pullsUsed++;
    Sound.pinPull();
    const rx = pin.ringEnd === 1 ? pin.x1 : pin.x2;
    const ry = pin.ringEnd === 1 ? pin.y1 : pin.y2;
    spawnBurst(rx, ry, '#ffe680', 10, 120, 4);
  }

  function clearPointer() {
    game.activePin = null;
    game.dragStart = null;
  }

  function hasBlockingOverlay() {
    return (
      !startOverlay.classList.contains('hidden') ||
      !levelOverlay.classList.contains('hidden') ||
      !pauseModal.classList.contains('hidden') ||
      !resultOverlay.classList.contains('hidden')
    );
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!game.started || game.phase !== 'playing' || game.paused) return;
    if (hasBlockingOverlay()) return;
    const pt = toLogicalPos(e);
    const pin = findPinAt(pt);
    if (pin) {
      game.activePin = pin;
      game.dragStart = pt;
      canvas.setPointerCapture?.(e.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!game.started || game.phase !== 'playing' || game.paused || hasBlockingOverlay()) {
      game.hoverPin = null;
      return;
    }
    const pt = toLogicalPos(e);
    game.hoverPin = findPinAt(pt);
    if (game.activePin && game.dragStart) {
      const dx = pt.x - game.dragStart.x;
      const dy = pt.y - game.dragStart.y;
      const proj = dx * game.activePin.pullX + dy * game.activePin.pullY;
      if (proj > 22) {
        pullPin(game.activePin);
        clearPointer();
      }
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (game.activePin && !game.paused && !hasBlockingOverlay()) {
      // Single click/tap also pulls the pin cleanly!
      pullPin(game.activePin);
    }
    clearPointer();
  });

  canvas.addEventListener('pointercancel', clearPointer);
  window.addEventListener('blur', () => {
    clearPointer();
    game.hoverPin = null;
    if (canPause()) {
      pauseGame(true);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearPointer();
      game.hoverPin = null;
      if (canPause()) {
        pauseGame(true);
      }
      stopLoop();
    } else {
      lastTime = performance.now();
      startLoop();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (e.key === 'Escape' && !levelOverlay.classList.contains('hidden')) {
        levelOverlay.classList.add('hidden');
        if (!game.started) {
          startOverlay.classList.remove('hidden');
        } else if (game.paused) {
          resumeGame();
        }
        return;
      }
      if (e.key === 'Escape' && !resultOverlay.classList.contains('hidden') && game.resultModalMode === 'settle') {
        resultOverlay.classList.add('hidden');
        if (game.paused) resumeGame();
        return;
      }
      if (canPause()) {
        e.preventDefault();
        togglePause();
      }
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      if (game.started && levelOverlay.classList.contains('hidden') && pauseModal.classList.contains('hidden')) {
        retryCurrentLevel();
      }
    }
  });

  // Button listeners
  document.getElementById('startBtn').addEventListener('click', () => {
    game.started = true;
    Sound.ensure();
    hideOverlays();
    loadLevel(game.levelIdx, false);
  });
  document.getElementById('startLevelBtn').addEventListener('click', openLevelSelect);
  document.getElementById('levelSelectBtn').addEventListener('click', openLevelSelect);
  document.getElementById('closeLevelBtn').addEventListener('click', () => {
    levelOverlay.classList.add('hidden');
    if (!game.started) {
      startOverlay.classList.remove('hidden');
    } else if (game.paused) {
      resumeGame();
    }
  });
  btnPause.addEventListener('click', () => {
    if (!canPause()) return;
    togglePause();
  });
  pauseResumeBtn.addEventListener('click', resumeGame);
  pauseRetryBtn.addEventListener('click', retryCurrentLevel);
  pauseLevelBtn.addEventListener('click', openLevelSelect);
  pauseSettleBtn.addEventListener('click', showSettleModal);
  document.getElementById('retryBtn').addEventListener('click', () => {
    if (!game.started) return;
    retryCurrentLevel();
  });
  document.getElementById('settleBtn').addEventListener('click', () => {
    if (!game.started) return;
    showSettleModal();
  });
  document.getElementById('rankBtn').addEventListener('click', () => {
    window.PlayroomStore?.openModal?.(GAME_ID);
  });
  document.getElementById('resultRankBtn').addEventListener('click', () => {
    window.PlayroomStore?.openModal?.(GAME_ID);
  });
  muteBtn.addEventListener('click', () => {
    Sound.muted = !Sound.muted;
    muteBtn.textContent = Sound.muted ? '🔇' : '🔊';
  });

  resultPrimaryBtn.addEventListener('click', () => {
    if (game.resultModalMode === 'settle') {
      resultOverlay.classList.add('hidden');
      if (game.paused) resumeGame();
      return;
    }
    if (game.resultModalMode === 'lost') {
      retryCurrentLevel();
      return;
    }
    // won
    hideOverlays();
    const next = game.levelIdx >= LEVELS.length - 1 ? 0 : game.levelIdx + 1;
    loadLevel(next, next === 0 && game.levelIdx === LEVELS.length - 1);
  });

  resultSecondaryBtn.addEventListener('click', () => {
    if (game.resultModalMode === 'won') {
      retryCurrentLevel();
    } else {
      openLevelSelect();
    }
  });

  // ---------- Rendering ----------
  function drawBackground() {
    const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    bg.addColorStop(0, '#2e2118');
    bg.addColorStop(0.55, '#201610');
    bg.addColorStop(1, '#120c08');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle stone bricks
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 30; y < LOGICAL_H; y += 72) {
      const off = (y / 72) % 2 === 0 ? 0 : 64;
      for (let x = -32 + off; x < LOGICAL_W; x += 132) {
        drawRoundedRect(ctx, x, y, 118, 56, 8);
        ctx.fill();
      }
    }

    // Soft warm top spotlight
    const spot = ctx.createRadialGradient(LOGICAL_W * 0.5, 160, 40, LOGICAL_W * 0.5, 240, 560);
    spot.addColorStop(0, 'rgba(255, 206, 112, 0.10)');
    spot.addColorStop(1, 'rgba(255, 180, 70, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  }

  function drawWalls() {
    for (const w of game.walls) {
      if (w.w !== undefined) {
        const g = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
        g.addColorStop(0, '#725c49');
        g.addColorStop(0.5, '#544234');
        g.addColorStop(1, '#392c22');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#1b130d';
        ctx.lineWidth = 3;
        drawRoundedRect(ctx, w.x, w.y, w.w, w.h, 6);
        ctx.fill();
        ctx.stroke();

        // Top highlight bevel
        ctx.fillStyle = 'rgba(255, 232, 195, 0.12)';
        ctx.fillRect(w.x + 4, w.y + 3, Math.max(0, w.w - 8), Math.min(5, w.h - 4));
      } else {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#1b130d';
        ctx.lineWidth = w.t + 5;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        ctx.strokeStyle = '#624e3d';
        ctx.lineWidth = w.t;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 232, 195, 0.16)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1 - w.t * 0.25);
        ctx.lineTo(w.x2, w.y2 - w.t * 0.25);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawChest(chest) {
    if (!chest) return;
    ctx.save();
    ctx.translate(chest.x, chest.y);
    ctx.fillStyle = '#7c471c';
    ctx.strokeStyle = '#2d1607';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -26, -12, 52, 32, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9e5c24';
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.quadraticCurveTo(0, -30, 26, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.fillRect(-25, -13, 50, 5);
    drawRoundedRect(ctx, -6, -10, 12, 12, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawCanonicalNaiwa(x, y, r, mode, bobPhase = 0, facing = 1) {
    const bob = mode === 'celebrate' ? Math.sin(bobPhase * 10) * 6 : Math.sin(bobPhase * 2.8) * 1.5;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(facing, 1);

    const sc = r / 28;
    ctx.scale(sc, sc);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 30 - bob * 0.4, 24, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shark dorsal fin
    if (mode === 'shark') {
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -26);
      ctx.quadraticCurveTo(4, -46, 15, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Brown webbed feet
    ctx.fillStyle = '#6b5840';
    ctx.strokeStyle = '#382c1d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-11, 27, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(11, 27, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Arms with brownish-taupe hands
    ctx.strokeStyle = '#e5a624';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mode === 'celebrate') {
      ctx.moveTo(-16, -2);
      ctx.lineTo(-27, -18);
      ctx.moveTo(16, -2);
      ctx.lineTo(27, -18);
    } else {
      ctx.moveTo(-16, -2);
      ctx.lineTo(-25, 13);
      ctx.moveTo(16, -2);
      ctx.lineTo(25, 13);
    }
    ctx.stroke();

    ctx.fillStyle = '#6f5b42';
    ctx.beginPath();
    if (mode === 'celebrate') {
      ctx.arc(-27, -19, 5, 0, Math.PI * 2);
      ctx.arc(27, -19, 5, 0, Math.PI * 2);
    } else {
      ctx.arc(-25, 14, 5, 0, Math.PI * 2);
      ctx.arc(25, 14, 5, 0, Math.PI * 2);
    }
    ctx.fill();

    // Canonical pear-shaped neckless warm-yellow body
    const bg = ctx.createLinearGradient(-16, -30, 18, 28);
    bg.addColorStop(0, '#fff9bc');
    bg.addColorStop(0.28, '#fde058');
    bg.addColorStop(0.75, '#eca926');
    bg.addColorStop(1, '#c77c14');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#754909';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.bezierCurveTo(16, -30, 23, -10, 25, 8);
    ctx.bezierCurveTo(26, 22, 16, 28, 0, 28);
    ctx.bezierCurveTo(-16, 28, -26, 22, -25, 8);
    ctx.bezierCurveTo(-23, -10, -16, -30, 0, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Large cream-white belly
    const bl = ctx.createLinearGradient(0, -4, 0, 24);
    bl.addColorStop(0, '#fff9e8');
    bl.addColorStop(1, '#f3e4be');
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.ellipse(0, 9, 16.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Explorer red scarf
    if (mode !== 'shark') {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.quadraticCurveTo(0, -1, 14, -6);
      ctx.lineTo(15, 0);
      ctx.quadraticCurveTo(0, 5, -15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(8, -1);
      ctx.lineTo(14, 11);
      ctx.lineTo(6, 13);
      ctx.lineTo(3, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Round green-ringed eyes
    ctx.fillStyle = '#9bc37a';
    ctx.strokeStyle = '#4e6c39';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-7.5, -16, 5.6, 0, Math.PI * 2);
    ctx.arc(7.5, -16, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils
    ctx.fillStyle = '#171717';
    ctx.beginPath();
    ctx.arc(-7, -15.5, 2.7, 0, Math.PI * 2);
    ctx.arc(8, -15.5, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Catchlights
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-6, -16.8, 1.1, 0, Math.PI * 2);
    ctx.arc(9, -16.8, 1.1, 0, Math.PI * 2);
    ctx.fill();

    if (mode === 'shark') {
      // Fierce brows & teeth
      ctx.strokeStyle = '#3b240b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-13, -21);
      ctx.lineTo(-2, -18);
      ctx.moveTo(13, -21);
      ctx.lineTo(2, -18);
      ctx.stroke();

      ctx.strokeStyle = '#3b1d0a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-9, -6);
      ctx.quadraticCurveTo(0, -2, 9, -6);
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-5, -5.5); ctx.lineTo(-3, -1.5); ctx.lineTo(-1, -5.5);
      ctx.moveTo(1, -5.5); ctx.lineTo(3, -1.5); ctx.lineTo(5, -5.5);
      ctx.fill();
    } else if (mode === 'hurt') {
      ctx.strokeStyle = '#5c260a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -6, 4.5, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#6d4309';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-5, -9);
      ctx.quadraticCurveTo(0, -6, 5, -9);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawParticles() {
    for (const pt of game.particles) {
      if (!pt.alive) continue;
      ctx.save();
      if (pt.type === 'water') {
        const g = ctx.createRadialGradient(pt.x - 3, pt.y - 3, 1, pt.x, pt.y, pt.r);
        g.addColorStop(0, '#c7f2ff');
        g.addColorStop(0.55, '#29b6f6');
        g.addColorStop(1, '#0277bd');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r + 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'lava') {
        // Pre-baked offscreen radial lava glow sprite
        const drawHalf = (pt.r + 1.2) / 0.58;
        ctx.drawImage(lavaGlowSprite, pt.x - drawHalf, pt.y - drawHalf, drawHalf * 2, drawHalf * 2);
      } else if (pt.type === 'gold') {
        const g = ctx.createRadialGradient(pt.x - 3, pt.y - 3, 1, pt.x, pt.y, pt.r);
        g.addColorStop(0, '#fff9c4');
        g.addColorStop(0.55, '#ffca28');
        g.addColorStop(1, '#a16207');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pt.type === 'stone' || pt.type === 'ash') {
        ctx.fillStyle = pt.type === 'stone' ? '#64748b' : '#334155';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pt.type === 'boulder') {
        const g = ctx.createRadialGradient(pt.x - 7, pt.y - 7, 3, pt.x, pt.y, pt.r);
        g.addColorStop(0, '#cbd5e1');
        g.addColorStop(0.65, '#64748b');
        g.addColorStop(1, '#334155');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPins() {
    for (const p of game.pins) {
      if (p.alpha <= 0.02) continue;
      const x1 = p.x1 + p.pullX * p.offset;
      const y1 = p.y1 + p.pullY * p.offset;
      const x2 = p.x2 + p.pullX * p.offset;
      const y2 = p.y2 + p.pullY * p.offset;
      const rx = p.ringEnd === 1 ? x1 : x2;
      const ry = p.ringEnd === 1 ? y1 : y2;
      const isHover = game.hoverPin === p || game.activePin === p;
      const pulse = isHover && !p.removing ? 1 + Math.sin(game.uiTime * 8) * 0.05 : 1;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.lineCap = 'round';

      // Dual-layer outer semi-transparent highlight frame on hover/drag
      if (isHover && !p.removing) {
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.22)';
        ctx.lineWidth = (PIN_HALF_T * 2 + 16) * pulse;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 240, 150, 0.38)';
        ctx.lineWidth = (PIN_HALF_T * 2 + 10) * pulse;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Pin shaft outline
      ctx.strokeStyle = '#6b4104';
      ctx.lineWidth = PIN_HALF_T * 2 + 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Golden shaft body
      const pg = ctx.createLinearGradient(x1, y1 - 8, x1, y1 + 8);
      pg.addColorStop(0, '#fff5b0');
      pg.addColorStop(0.5, '#ffd03b');
      pg.addColorStop(1, '#c98010');
      ctx.strokeStyle = isHover ? '#fff08a' : pg;
      ctx.lineWidth = PIN_HALF_T * 1.85;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Dual-layer outer highlight rings on hover/drag
      if (isHover && !p.removing) {
        ctx.beginPath();
        ctx.arc(rx, ry, 29 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.24)';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(rx, ry, 25 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 242, 160, 0.48)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Pull ring (subtle pulse scale on hover)
      const ringR = 20 * pulse;
      ctx.beginPath();
      ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = '#6b4104';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = isHover ? '#fff2a0' : '#ffd245';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Small pull direction arrow hint inside ring on hover
      if (isHover && !p.removing) {
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(rx + p.pullX * 5, ry + p.pullY * 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const e of game.effects) {
      const a = clamp(e.life / e.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      if (e.kind === 'text') {
        ctx.font = `800 ${e.size || 16}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20, 12, 6, 0.85)';
        ctx.strokeText(e.text || '', e.x, e.y);
        ctx.fillStyle = e.color;
        ctx.fillText(e.text || '', e.x, e.y);
      } else {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function render() {
    drawBackground();
    drawChest(game.chest);
    drawWalls();
    drawParticles();
    for (const sh of game.sharks) {
      if (sh.alive) {
        drawCanonicalNaiwa(sh.x, sh.y, sh.r, 'shark', game.elapsed, sh.facing);
      }
    }
    if (game.hero && game.hero.alive) {
      drawCanonicalNaiwa(game.hero.x, game.hero.y, game.hero.r, game.hero.mood, game.hero.bobPhase, 1);
    }
    drawPins();
    drawEffects();
  }

  // ---------- Main Loop (RAF freezes when hidden) ----------
  let lastTime = performance.now();
  let rafId = null;

  function startLoop() {
    if (rafId !== null || document.hidden) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function loop(now) {
    rafId = null;
    if (document.hidden) return;
    const dt = clamp((now - lastTime) / 1000, 0, FIXED_DT_MAX);
    lastTime = now;

    const physicsActive =
      game.started &&
      game.phase === 'playing' &&
      !game.paused &&
      levelOverlay.classList.contains('hidden') &&
      resultOverlay.classList.contains('hidden');

    if (physicsActive) {
      game.elapsed += dt;
      game.uiTime += dt;
      game.hero.bobPhase += dt;
      stepPhysics(dt);
    } else if (!game.paused && game.hero) {
      game.uiTime += dt;
      game.hero.bobPhase += dt;
    }

    render();
    if (!document.hidden) {
      rafId = requestAnimationFrame(loop);
    }
  }

  // Initial preview load
  loadLevel(0, false);
  startLoop();
})();
