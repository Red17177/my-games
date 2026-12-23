(function (global) {
  'use strict';

  const GAME_ID = 'naiwa-black-hole';
  const MATCH_DURATION = 90;
  const WORLD_SIZE = 3200;
  const BLOCK_STEP = 560;
  const ROAD_W = 136;
  const MAX_PARTICLES = 180;
  const MAX_POPUPS = 32;

  // 8 级黑洞进化曲线（Lv.1 → Lv.8）
  const LEVELS = [
    { lv: 1, name: '萌芽涡', mass: 0,    radius: 34,  zoom: 1.16 },
    { lv: 2, name: '街角涡', mass: 26,   radius: 46,  zoom: 1.04 },
    { lv: 3, name: '巷口涡', mass: 78,   radius: 62,  zoom: 0.93 },
    { lv: 4, name: '广场涡', mass: 168,  radius: 82,  zoom: 0.83 },
    { lv: 5, name: '街区涡', mass: 315,  radius: 108, zoom: 0.74 },
    { lv: 6, name: '城区涡', mass: 550,  radius: 138, zoom: 0.66 },
    { lv: 7, name: '摩天涡', mass: 780,  radius: 176, zoom: 0.59 },
    { lv: 8, name: '大嘴王', mass: 1220, radius: 220, zoom: 0.53 }
  ];

  // 满街可吞噬的奶蛙融合玩具城物体
  const OBJ_DEFS = {
    mini_naiwa:      { label: '小奶蛙',     tier: 1, reqR: 22, size: 13, height: 18, mass: 2.8,  score: 16,   movable: true },
    cone_naiwa:      { label: '路障锥奶蛙', tier: 1, reqR: 22, size: 13, height: 22, mass: 3.0,  score: 18,   movable: false },
    mailbox_naiwa:   { label: '邮筒奶蛙',   tier: 1, reqR: 26, size: 14, height: 24, mass: 3.4,  score: 22,   movable: false },
    burger_naiwa:    { label: '汉堡奶蛙',   tier: 2, reqR: 38, size: 20, height: 22, mass: 6.5,  score: 45,   movable: false },
    hydrant_naiwa:   { label: '消防栓奶蛙', tier: 2, reqR: 40, size: 18, height: 26, mass: 7.2,  score: 52,   movable: false },
    car_naiwa:       { label: '小汽车奶蛙', tier: 3, reqR: 54, size: 27, height: 24, mass: 15.0, score: 115,  movable: true },
    tree_naiwa:      { label: '大树奶蛙',   tier: 4, reqR: 72, size: 33, height: 48, mass: 26.0, score: 195,  movable: false },
    bus_naiwa:       { label: '巴士奶蛙',   tier: 4, reqR: 75, size: 35, height: 30, mass: 30.0, score: 225,  movable: true },
    shop_naiwa:      { label: '奶蛙甜品楼', tier: 5, reqR: 96, size: 46, height: 64, mass: 48.0, score: 380,  movable: false },
    apt_naiwa:       { label: '玩具公寓楼', tier: 6, reqR: 124, size: 58, height: 94, mass: 82.0, score: 680,  movable: false },
    skyscraper_naiwa:{ label: '摩天大楼奶蛙', tier: 7, reqR: 158, size: 68, height: 152, mass: 145, score: 1280, movable: false }
  };

  const AI_PRESETS = [
    { name: '蜜桃漩涡蛙', ring: '#f472b6', swirl: '#ec4899', glow: '#fbcfe8', hat: '#f43f5e' },
    { name: '薄荷星云蛙', ring: '#2dd4bf', swirl: '#0d9488', glow: '#99f6e4', hat: '#14b8a6' },
    { name: '烈焰芝士蛙', ring: '#fb923c', swirl: '#ea580c', glow: '#fed7aa', hat: '#f97316' },
    { name: '极光冰蓝蛙', ring: '#38bdf8', swirl: '#2563eb', glow: '#bae6fd', hat: '#3b82f6' }
  ];

  const CAR_COLORS = ['#ffd43b', '#f87171', '#60a5fa', '#4ade80', '#fb923c'];
  const SHOP_COLORS = ['#f6b68b', '#93c5fd', '#fca5a5', '#c4b5fd', '#86efac'];
  const APT_COLORS = ['#e9a87c', '#7dd3fc', '#fda4af', '#a5b4fc'];

  // ---------------- Web Audio 轻量程序化音效 ----------------
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    swallow(tier, combo) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq = Math.max(150, 390 - tier * 26) + Math.min(260, combo * 14);
      osc.type = tier >= 5 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.085);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, now + 0.14);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(tier >= 5 ? 0.19 : 0.12, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (tier >= 5 ? 0.22 : 0.14));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);

      // 大建筑低音震动
      if (tier >= 5) {
        const sub = ctx.createOscillator();
        const sg = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(115, now);
        sub.frequency.exponentialRampToValueAtTime(42, now + 0.24);
        sg.gain.setValueAtTime(0.22, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        sub.connect(sg);
        sg.connect(ctx.destination);
        sub.start(now);
        sub.stop(now + 0.27);
      }
    }

    levelUp() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.065;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    eatAI() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [392, 523.25, 659.25, 987.77].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + idx * 0.055;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      });
    }

    tick() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.06);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    gameOver(isTop) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const seq = isTop ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 392, 349.23, 329.63];
      seq.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.09;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.15, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }
  }

  // ---------------- 辅助工具 ----------------
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
  function randInt(lo, hi) { return Math.floor(rand(lo, hi + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function getLevelForMass(mass) {
    let idx = 0;
    for (let i = LEVELS.length - 1; i >= 0; i--) {
      if (mass >= LEVELS[i].mass) {
        idx = i;
        break;
      }
    }
    return idx;
  }

  function makeCraterOffsets(seed) {
    const pts = [];
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 1.07 + Math.sin(i * 3.7 + seed) * 0.06 + Math.cos(i * 5.3 + seed * 2) * 0.04;
      pts.push({ a, r });
    }
    return pts;
  }

  // ---------------- 核心游戏类 ----------------
  class NaiwaBlackHoleGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.dom = {
        hudLevelBadge: document.getElementById('hudLevelBadge'),
        hudScore: document.getElementById('hudScore'),
        hudLvBar: document.getElementById('hudLvBar'),
        hudTimerBox: document.getElementById('hudTimerBox'),
        hudTimer: document.getElementById('hudTimer'),
        hudComboPill: document.getElementById('hudComboPill'),
        hudComboText: document.getElementById('hudComboText'),
        rankList: document.getElementById('rankList'),
        eventToast: document.getElementById('eventToast'),
        eventToastText: document.getElementById('eventToastText'),
        startOverlay: document.getElementById('startOverlay'),
        startBestScore: document.getElementById('startBestScore'),
        overOverlay: document.getElementById('overOverlay'),
        overRankBadge: document.getElementById('overRankBadge'),
        overNewRecord: document.getElementById('overNewRecord'),
        overTitle: document.getElementById('overTitle'),
        overSubtitle: document.getElementById('overSubtitle'),
        overScore: document.getElementById('overScore'),
        overLevel: document.getElementById('overLevel'),
        overSwallowed: document.getElementById('overSwallowed'),
        overRank: document.getElementById('overRank'),
        overMaxCombo: document.getElementById('overMaxCombo'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnStart: document.getElementById('btnStart'),
        btnRestart: document.getElementById('btnRestart'),
        btnPause: document.getElementById('btnPause'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        btnMute: document.getElementById('btnMute'),
        btnHudBoard: document.getElementById('btnHudBoard'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.state = 'menu'; // menu | playing | paused | over
      this.timeLeft = MATCH_DURATION;
      this.lastTickSec = 11;
      this.elapsed = 0;
      this.bestScore = this.loadBestScore();
      this.dom.startBestScore.textContent = this.bestScore.toLocaleString();

      this.dpr = 1;
      this.vw = 960;
      this.vh = 640;

      // 相机
      this.cam = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, zoom: 1.0, shake: 0 };

      // 输入状态
      this.keys = {};
      this.pointer = { active: false, screenX: 0, screenY: 0, movedAt: 0 };
      this.joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0, mag: 0 };
      this.controlMode = 'mouse'; // mouse | key | touch

      // 世界实体
      this.blocks = [];
      this.objects = [];
      this.holes = [];
      this.player = null;
      this.particles = [];
      this.popups = [];
      this.toastTimer = 0;
      this.rankRefreshTimer = 0;
      this.respawnTimer = 0;
      this.nextObjId = 1;

      this.buildCityLayout();
      this.resetWorld(true);
      this.bindEvents();
      this.resize();

      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame((ts) => this.loop(ts));
    }

    loadBestScore() {
      let best = 0;
      try {
        const local = Number(localStorage.getItem('naiwa_black_hole_best_v1') || 0);
        if (isFinite(local) && local > best) best = Math.floor(local);
      } catch (_) {}
      try {
        if (global.PlayroomStore && typeof global.PlayroomStore.getPlayerBest === 'function') {
          const pb = global.PlayroomStore.getPlayerBest(GAME_ID);
          if (pb && pb.entry && pb.entry.score > best) best = Math.floor(pb.entry.score);
        }
      } catch (_) {}
      return best;
    }

    saveBestScore(sc) {
      if (sc > this.bestScore) {
        this.bestScore = sc;
        try { localStorage.setItem('naiwa_black_hole_best_v1', String(sc)); } catch (_) {}
      }
      this.dom.startBestScore.textContent = this.bestScore.toLocaleString();
    }

    openLeaderboard() {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        try { global.PlayroomStore.openModal(GAME_ID); } catch (_) {}
      }
    }

    // 构建 5×5 俯视玩具城街区布局
    buildCityLayout() {
      this.blocks = [];
      const cols = 5;
      const margin = (WORLD_SIZE - cols * BLOCK_STEP + ROAD_W) / 2;
      this.gridOrigin = margin;
      for (let r = 0; r < cols; r++) {
        for (let c = 0; c < cols; c++) {
          const x = margin + c * BLOCK_STEP;
          const y = margin + r * BLOCK_STEP;
          const w = BLOCK_STEP - ROAD_W;
          const h = BLOCK_STEP - ROAD_W;
          const isCenter = (r === 2 && c === 2);
          const isPark = ((r === 1 && c === 1) || (r === 3 && c === 3) || (r === 1 && c === 3) || (r === 3 && c === 1));
          const isDowntown = (Math.abs(r - 2) <= 1 && Math.abs(c - 2) <= 1 && !isPark);
          this.blocks.push({
            r, c, x, y, w, h,
            kind: isCenter ? 'plaza' : (isPark ? 'park' : (isDowntown ? 'downtown' : 'town'))
          });
        }
      }
    }

    resetWorld(isDemo) {
      this.timeLeft = MATCH_DURATION;
      this.lastTickSec = 11;
      this.elapsed = 0;
      this.particles = [];
      this.popups = [];
      this.objects = [];
      this.toastTimer = 0;
      this.dom.eventToast.classList.add('hidden');
      this.dom.hudComboPill.classList.add('hidden');
      this.dom.hudTimerBox.classList.remove('urgent');

      // 创建玩家与 4 个 AI 黑洞奶蛙
      this.holes = [];
      const playerName = (global.PlayroomStore && typeof global.PlayroomStore.getNickname === 'function')
        ? (global.PlayroomStore.getNickname() || '你')
        : '你';

      this.player = this.createHole({
        id: 'player',
        name: playerName,
        isPlayer: true,
        x: WORLD_SIZE / 2,
        y: WORLD_SIZE / 2 + 120,
        ring: '#fde047',
        swirl: '#9333ea',
        glow: '#d8b4fe',
        hat: null
      });
      this.holes.push(this.player);

      const aiSpawns = [
        [WORLD_SIZE * 0.26, WORLD_SIZE * 0.28],
        [WORLD_SIZE * 0.74, WORLD_SIZE * 0.28],
        [WORLD_SIZE * 0.26, WORLD_SIZE * 0.74],
        [WORLD_SIZE * 0.74, WORLD_SIZE * 0.74]
      ];
      AI_PRESETS.forEach((p, idx) => {
        const ai = this.createHole({
          id: 'ai_' + idx,
          name: p.name,
          isPlayer: false,
          x: aiSpawns[idx][0] + rand(-80, 80),
          y: aiSpawns[idx][1] + rand(-80, 80),
          ring: p.ring,
          swirl: p.swirl,
          glow: p.glow,
          hat: p.hat
        });
        ai.aiSkill = 0.78 + idx * 0.06;
        this.holes.push(ai);
      });

      this.populateCity();
      this.cam.x = this.player.x;
      this.cam.y = this.player.y;
      this.cam.zoom = isDemo ? 0.92 : LEVELS[0].zoom;
      this.cam.shake = 0;

      this.updateHUD();
      this.updateRankUI();
    }

    createHole(cfg) {
      return {
        id: cfg.id,
        name: cfg.name,
        isPlayer: cfg.isPlayer,
        x: cfg.x,
        y: cfg.y,
        vx: 0,
        vy: 0,
        facingAngle: 0,
        mass: 0,
        levelIdx: 0,
        radius: LEVELS[0].radius,
        targetRadius: LEVELS[0].radius,
        score: 0,
        swallowed: 0,
        combo: 0,
        maxCombo: 0,
        comboTimer: 0,
        gulpAnim: 0,
        spin: rand(0, Math.PI * 2),
        ring: cfg.ring,
        swirl: cfg.swirl,
        glow: cfg.glow,
        hat: cfg.hat,
        crater: makeCraterOffsets(Math.random() * 50),
        respawnTimer: 0,
        invulnTimer: 2.0,
        aiTarget: null,
        aiWanderAngle: rand(0, Math.PI * 2),
        aiDecisionTimer: 0,
        aiSkill: 0.85
      };
    }

    spawnObject(type, x, y, extra) {
      const def = OBJ_DEFS[type];
      const obj = Object.assign({
        id: this.nextObjId++,
        type,
        x: clamp(x, 80, WORLD_SIZE - 80),
        y: clamp(y, 80, WORLD_SIZE - 80),
        vx: 0,
        vy: 0,
        angle: rand(0, Math.PI * 2),
        size: def.size,
        height: def.height,
        reqR: def.reqR,
        tier: def.tier,
        mass: def.mass,
        score: def.score,
        color: type === 'car_naiwa' ? pick(CAR_COLORS) : (type === 'shop_naiwa' ? pick(SHOP_COLORS) : pick(APT_COLORS)),
        state: 'idle',
        suckBy: null,
        suckProgress: 0,
        tiltAngle: 0,
        tiltAmount: 0,
        wobble: rand(0, Math.PI * 2),
        walkDir: rand(0, Math.PI * 2),
        walkTimer: rand(1.0, 3.5),
        roadAxis: Math.random() < 0.5 ? 'x' : 'y',
        roadSign: Math.random() < 0.5 ? 1 : -1
      }, extra || {});
      this.objects.push(obj);
      return obj;
    }

    populateCity() {
      // 1. 按街区摆放建筑、大树、街边奶蛙物体
      for (const b of this.blocks) {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;

        if (b.kind === 'plaza') {
          // 中央广场：4 栋标志性摩天大楼奶蛙 + 周围一圈可爱小物件供开局速吃
          const offsets = [[-132, -132], [132, -132], [-132, 132], [132, 132]];
          offsets.forEach(([ox, oy]) => this.spawnObject('skyscraper_naiwa', cx + ox, cy + oy));
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            const d = rand(52, 118);
            this.spawnObject(i % 2 === 0 ? 'cone_naiwa' : 'mini_naiwa', cx + Math.cos(a) * d, cy + Math.sin(a) * d);
          }
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.2;
            this.spawnObject(i % 2 === 0 ? 'burger_naiwa' : 'hydrant_naiwa', cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
          }
        } else if (b.kind === 'park') {
          // 公园街区：大树奶蛙 + 汉堡奶蛙 + 迷你小奶蛙
          const treePos = [[-110, -110], [110, -110], [-110, 110], [110, 110], [0, -70], [0, 85]];
          treePos.forEach(([ox, oy]) => this.spawnObject('tree_naiwa', cx + ox + rand(-18, 18), cy + oy + rand(-18, 18)));
          for (let i = 0; i < 7; i++) {
            this.spawnObject('burger_naiwa', b.x + rand(36, b.w - 36), b.y + rand(36, b.h - 36));
          }
          for (let i = 0; i < 9; i++) {
            this.spawnObject('mini_naiwa', b.x + rand(28, b.w - 28), b.y + rand(28, b.h - 28));
          }
        } else if (b.kind === 'downtown') {
          // 中心商务区：摩天大楼奶蛙 + 公寓楼 + 甜品店
          this.spawnObject('skyscraper_naiwa', cx - 88, cy - 88);
          this.spawnObject('skyscraper_naiwa', cx + 90, cy + 88);
          this.spawnObject('apt_naiwa', cx + 92, cy - 86);
          this.spawnObject('apt_naiwa', cx - 88, cy + 92);
          this.spawnObject('shop_naiwa', cx, cy);
        } else {
          // 温馨玩具城街区：公寓 + 甜品小楼 + 大树
          this.spawnObject('apt_naiwa', cx - 95, cy - 88);
          this.spawnObject('shop_naiwa', cx + 95, cy - 86);
          this.spawnObject('shop_naiwa', cx - 92, cy + 92);
          this.spawnObject('tree_naiwa', cx + 98, cy + 96);
          if (Math.random() < 0.45) {
            this.spawnObject('skyscraper_naiwa', cx + rand(-24, 24), cy + rand(-24, 24));
          }
        }

        // 每个街区人行道边缘分布路障锥、消防栓、邮筒、汉堡与小奶蛙
        const edgeTypes = ['cone_naiwa', 'hydrant_naiwa', 'mailbox_naiwa', 'burger_naiwa', 'mini_naiwa'];
        for (let i = 0; i < 9; i++) {
          const side = i % 4;
          let ex, ey;
          if (side === 0) { ex = b.x + rand(18, b.w - 18); ey = b.y - 10; }
          else if (side === 1) { ex = b.x + b.w + 10; ey = b.y + rand(18, b.h - 18); }
          else if (side === 2) { ex = b.x + rand(18, b.w - 18); ey = b.y + b.h + 10; }
          else { ex = b.x - 10; ey = b.y + rand(18, b.h - 18); }
          this.spawnObject(edgeTypes[i % edgeTypes.length], ex, ey);
        }
      }

      // 2. 在宽敞的玩具城马路上放置行驶中的小汽车奶蛙与巴士奶蛙
      for (let i = 0; i < 42; i++) {
        const horiz = i % 2 === 0;
        const laneIdx = randInt(0, 5);
        const roadCenter = this.gridOrigin - ROAD_W / 2 + laneIdx * BLOCK_STEP;
        const laneOff = (Math.random() < 0.5 ? -26 : 26);
        const type = (i % 5 === 0) ? 'bus_naiwa' : 'car_naiwa';
        if (horiz) {
          this.spawnObject(type, rand(140, WORLD_SIZE - 140), clamp(roadCenter + laneOff, 100, WORLD_SIZE - 100), {
            roadAxis: 'x',
            roadSign: laneOff > 0 ? 1 : -1,
            angle: laneOff > 0 ? 0 : Math.PI
          });
        } else {
          this.spawnObject(type, clamp(roadCenter + laneOff, 100, WORLD_SIZE - 100), rand(140, WORLD_SIZE - 140), {
            roadAxis: 'y',
            roadSign: laneOff > 0 ? 1 : -1,
            angle: laneOff > 0 ? Math.PI / 2 : -Math.PI / 2
          });
        }
      }

      // 3. 额外补充散落小物件，确保开局 10 秒吞噬爽感拉满
      for (let i = 0; i < 48; i++) {
        const t = pick(['mini_naiwa', 'cone_naiwa', 'burger_naiwa', 'mailbox_naiwa', 'hydrant_naiwa']);
        this.spawnObject(t, rand(140, WORLD_SIZE - 140), rand(140, WORLD_SIZE - 140));
      }
    }

    // 远离玩家动态补货，避免后半程空城
    replenishObjects() {
      if (this.objects.length >= 340) return;
      const need = Math.min(8, 340 - this.objects.length);
      const lv = this.player ? this.player.levelIdx + 1 : 1;
      const pool = lv <= 2
        ? ['mini_naiwa', 'cone_naiwa', 'burger_naiwa', 'hydrant_naiwa', 'car_naiwa']
        : (lv <= 5
          ? ['burger_naiwa', 'car_naiwa', 'tree_naiwa', 'bus_naiwa', 'shop_naiwa', 'cone_naiwa']
          : ['car_naiwa', 'tree_naiwa', 'shop_naiwa', 'apt_naiwa', 'skyscraper_naiwa', 'bus_naiwa']);

      for (let i = 0; i < need; i++) {
        let rx = rand(150, WORLD_SIZE - 150);
        let ry = rand(150, WORLD_SIZE - 150);
        if (this.player && Math.hypot(rx - this.player.x, ry - this.player.y) < 520) {
          rx = clamp(rx + (rx > this.player.x ? 560 : -560), 150, WORLD_SIZE - 150);
        }
        const type = pick(pool);
        if (type === 'car_naiwa' || type === 'bus_naiwa') {
          const horiz = Math.random() < 0.5;
          const sign = Math.random() < 0.5 ? 1 : -1;
          this.spawnObject(type, rx, ry, {
            roadAxis: horiz ? 'x' : 'y',
            roadSign: sign,
            angle: horiz ? (sign > 0 ? 0 : Math.PI) : (sign > 0 ? Math.PI / 2 : -Math.PI / 2)
          });
        } else {
          this.spawnObject(type, rx, ry);
        }
      }
    }

    startGame() {
      this.sfx.ensure();
      this.dom.startOverlay.classList.add('hidden');
      this.dom.overOverlay.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.classList.remove('hidden');
        this.dom.btnPause.textContent = '⏸️';
        this.dom.btnPause.setAttribute('aria-pressed', 'false');
      }
      this.clearInputs();
      this.resetWorld(false);
      this.state = 'playing';
      this.startLoop();
      this.showToast('🌀 90秒大吞噬开始！先吃小奶蛙和路障锥！');
    }

    clearInputs() {
      this.keys = {};
      this.pointer.active = false;
      this.joy.active = false;
      this.joy.id = null;
      this.joy.mag = 0;
    }

    startLoop() {
      if (this.raf != null) return;
      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame((t) => this.loop(t));
    }

    stopLoop() {
      if (this.raf != null) {
        cancelAnimationFrame(this.raf);
        this.raf = null;
      }
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.clearInputs();
      this.state = 'paused';
      this.stopLoop();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '▶️';
        this.dom.btnPause.setAttribute('aria-pressed', 'true');
      }
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.clearInputs();
      this.state = 'playing';
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '⏸️';
        this.dom.btnPause.setAttribute('aria-pressed', 'false');
      }
      this.startLoop();
    }

    togglePause() {
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    }

    pushParticle(p) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      this.particles.push(p);
    }

    pushPopup(pp) {
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.shift();
      }
      this.popups.push(pp);
    }

    finishGame() {
      if (this.state === 'over') return;
      this.state = 'over';
      this.clearInputs();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) this.dom.btnPause.classList.add('hidden');
      this.startLoop();

      const sorted = this.getRankedHoles();
      const rank = sorted.findIndex((h) => h.isPlayer) + 1;
      const finalScore = Math.floor(this.player.score);
      const finalLevel = this.player.levelIdx + 1;
      const swallowed = this.player.swallowed;
      const isNewRecord = finalScore > this.bestScore && finalScore > 0;

      this.saveBestScore(finalScore);
      this.sfx.gameOver(rank <= 2);

      this.dom.overScore.textContent = finalScore.toLocaleString();
      this.dom.overLevel.textContent = 'Lv.' + finalLevel;
      this.dom.overSwallowed.textContent = swallowed + ' 个';
      this.dom.overRank.textContent = '#' + rank;
      this.dom.overMaxCombo.textContent = 'x' + this.player.maxCombo;

      const rankTitles = ['', '城市吞噬霸主', '超级大嘴亚军', '玩具城先锋', '潜力黑洞蛙', '萌芽小旋涡'];
      this.dom.overRankBadge.textContent = (rank === 1 ? '👑 ' : '🏆 ') + '第 ' + rank + ' 名 · ' + (rankTitles[rank] || '');
      this.dom.overNewRecord.classList.toggle('hidden', !isNewRecord);
      this.dom.overTitle.textContent = rank === 1 ? '冠军！玩具城被你吸空啦！' : '时间到！吞噬盛宴结束';
      this.dom.overSubtitle.textContent = finalLevel >= 7
        ? '连摩天大楼奶蛙都挡不住你的宇宙大嘴！'
        : (finalLevel >= 5 ? '街区小楼一口闷，再冲一冲就能吞摩天大楼啦！' : '保持连吞 Combo 加速，进化到 Lv.7 就能吞摩天大楼哦～');

      this.dom.naigaiBanner.classList.add('hidden');
      if (global.PlayroomStore) {
        try {
          const meta = { level: finalLevel, swallowed: swallowed, rank: rank };
          let res = null;
          if (typeof global.PlayroomStore.recordScore === 'function') {
            res = global.PlayroomStore.recordScore(GAME_ID, finalScore, meta);
          } else if (typeof global.PlayroomStore.submitScore === 'function') {
            res = global.PlayroomStore.submitScore(GAME_ID, finalScore, meta);
          }
          const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.dom.overOverlay.classList.remove('hidden');
    }

    showToast(text) {
      this.dom.eventToastText.textContent = text;
      this.dom.eventToast.classList.remove('hidden');
      this.toastTimer = 2.1;
    }

    getRankedHoles() {
      return this.holes.slice().sort((a, b) => b.score - a.score || b.mass - a.mass);
    }

    bindEvents() {
      global.addEventListener('resize', () => this.resize());

      this.dom.btnStart.addEventListener('click', () => this.startGame());
      this.dom.btnRestart.addEventListener('click', () => this.startGame());
      if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', () => this.togglePause());
      if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', () => this.startGame());
      this.dom.btnHudBoard.addEventListener('click', () => this.openLeaderboard());
      this.dom.btnStartBoard.addEventListener('click', () => this.openLeaderboard());
      this.dom.btnOverBoard.addEventListener('click', () => this.openLeaderboard());

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
        this.dom.btnMute.setAttribute('aria-pressed', String(this.sfx.muted));
      });

      // 键盘控制（WASD / 方向键 / Esc & P 暂停）
      global.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (k === 'escape' || k === 'p') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
          return;
        }
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
          if (this.state === 'paused') return;
          this.keys[k] = true;
          this.controlMode = 'key';
        } else if (k === 'm') {
          this.dom.btnMute.click();
        } else if ((k === 'enter' || k === ' ') && this.state !== 'playing' && this.state !== 'paused') {
          if (!this.dom.startOverlay.classList.contains('hidden') || !this.dom.overOverlay.classList.contains('hidden')) {
            e.preventDefault();
            this.startGame();
          }
        }
      });

      global.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });

      const handleInactive = () => {
        this.clearInputs();
        if (this.state === 'playing') {
          this.pauseGame();
        }
      };
      global.addEventListener('blur', handleInactive);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) handleInactive();
      });

      // 鼠标指针控制
      this.canvas.addEventListener('mousemove', (e) => {
        if (this.joy.active) return;
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.screenX = e.clientX - rect.left;
        this.pointer.screenY = e.clientY - rect.top;
        this.pointer.active = true;
        this.pointer.movedAt = performance.now();
        this.controlMode = 'mouse';
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.pointer.active = false;
      });

      // 手机端触屏虚拟摇杆
      this.canvas.addEventListener('touchstart', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        const t = e.changedTouches[0];
        const rect = this.canvas.getBoundingClientRect();
        const tx = t.clientX - rect.left;
        const ty = t.clientY - rect.top;
        this.joy.active = true;
        this.joy.id = t.identifier;
        this.joy.ox = tx;
        this.joy.oy = ty;
        this.joy.x = tx;
        this.joy.y = ty;
        this.joy.dx = 0;
        this.joy.dy = 0;
        this.joy.mag = 0;
        this.controlMode = 'touch';
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (!this.joy.active) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joy.id) {
            const rect = this.canvas.getBoundingClientRect();
            const tx = t.clientX - rect.left;
            const ty = t.clientY - rect.top;
            const maxR = 54;
            const vx = tx - this.joy.ox;
            const vy = ty - this.joy.oy;
            const dist = Math.hypot(vx, vy);
            if (dist > 2) {
              const clamped = Math.min(dist, maxR);
              this.joy.x = this.joy.ox + (vx / dist) * clamped;
              this.joy.y = this.joy.oy + (vy / dist) * clamped;
              this.joy.dx = vx / dist;
              this.joy.dy = vy / dist;
              this.joy.mag = clamp(dist / maxR, 0, 1);
            } else {
              this.joy.mag = 0;
            }
          }
        }
      }, { passive: false });

      const endTouch = (e) => {
        if (!this.joy.active) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.joy.id) {
            this.joy.active = false;
            this.joy.id = null;
            this.joy.mag = 0;
          }
        }
      };
      this.canvas.addEventListener('touchend', endTouch);
      this.canvas.addEventListener('touchcancel', endTouch);
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.vw = Math.max(320, rect.width);
      this.vh = Math.max(240, rect.height);
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.vw * this.dpr);
      this.canvas.height = Math.round(this.vh * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // ---------------- 主循环 ----------------
    loop(ts) {
      this.raf = null;
      if (this.state === 'paused') return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrame) / 1000));
      this.lastFrame = ts;

      this.update(dt);
      this.render();

      if (this.state !== 'paused') {
        this.raf = requestAnimationFrame((t) => this.loop(t));
      }
    }

    update(dt) {
      this.elapsed += dt;

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.dom.eventToast.classList.add('hidden');
      }

      // 菜单背景演示：镜头缓慢围绕广场巡游
      if (this.state === 'menu') {
        const a = this.elapsed * 0.22;
        this.cam.x = WORLD_SIZE / 2 + Math.cos(a) * 180;
        this.cam.y = WORLD_SIZE / 2 + Math.sin(a) * 120;
        this.holes.forEach((h) => { h.spin += dt * 2.2; });
        return;
      }

      if (this.state !== 'playing') {
        this.updateParticles(dt);
        return;
      }

      // 90 秒倒计时
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      const secCeil = Math.ceil(this.timeLeft);
      if (secCeil <= 10 && secCeil > 0 && secCeil < this.lastTickSec) {
        this.lastTickSec = secCeil;
        this.sfx.tick();
        this.dom.hudTimerBox.classList.add('urgent');
      }
      if (this.timeLeft <= 0) {
        this.finishGame();
        return;
      }

      // 补货检查
      this.respawnTimer += dt;
      if (this.respawnTimer >= 2.2) {
        this.respawnTimer = 0;
        this.replenishObjects();
      }

      // 更新所有黑洞移动
      for (const h of this.holes) {
        this.updateHole(h, dt);
      }

      // 黑洞之间互相吞噬检测
      this.checkHoleVsHole(dt);

      // 更新街道物体与吸力倾斜动画
      this.updateObjects(dt);

      // 更新粒子与漂浮分数
      this.updateParticles(dt);

      // 相机平滑跟随与缩放
      const lvInfo = LEVELS[this.player.levelIdx];
      const aspectScale = Math.min(this.vw, this.vh) < 520 ? 0.84 : 1.0;
      const targetZoom = lvInfo.zoom * aspectScale;
      this.cam.x = lerp(this.cam.x, this.player.x, 1 - Math.exp(-8 * dt));
      this.cam.y = lerp(this.cam.y, this.player.y, 1 - Math.exp(-8 * dt));
      this.cam.zoom = lerp(this.cam.zoom, targetZoom, 1 - Math.exp(-3.2 * dt));
      if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 28);

      // 刷新 HUD 与实时排名条
      this.updateHUD();
      this.rankRefreshTimer += dt;
      if (this.rankRefreshTimer >= 0.28) {
        this.rankRefreshTimer = 0;
        this.updateRankUI();
      }
    }

    updateHole(h, dt) {
      h.spin += dt * (2.4 + (h.combo >= 3 ? 1.4 : 0));
      if (h.gulpAnim > 0) h.gulpAnim = Math.max(0, h.gulpAnim - dt * 4.5);
      if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);

      if (h.respawnTimer > 0) {
        h.respawnTimer -= dt;
        if (h.respawnTimer <= 0) {
          h.invulnTimer = 2.5;
          let bestX = rand(260, WORLD_SIZE - 260);
          let bestY = rand(260, WORLD_SIZE - 260);
          let bestScore = -1;
          for (let tries = 0; tries < 8; tries++) {
            const cx = rand(260, WORLD_SIZE - 260);
            const cy = rand(260, WORLD_SIZE - 260);
            let minThreatDist = Infinity;
            for (let i = 0; i < this.holes.length; i++) {
              const other = this.holes[i];
              if (other === h || other.respawnTimer > 0) continue;
              if (other.radius >= h.radius * 1.05) {
                minThreatDist = Math.min(minThreatDist, Math.hypot(cx - other.x, cy - other.y));
              }
            }
            if (minThreatDist > bestScore) {
              bestScore = minThreatDist;
              bestX = cx;
              bestY = cy;
            }
          }
          h.x = bestX;
          h.y = bestY;
        }
        return;
      }

      if (h.comboTimer > 0) {
        h.comboTimer -= dt;
        if (h.comboTimer <= 0) h.combo = 0;
      }

      // 平滑半径成长
      const lvInfo = LEVELS[h.levelIdx];
      const nextInfo = LEVELS[Math.min(LEVELS.length - 1, h.levelIdx + 1)];
      let frac = 0;
      if (nextInfo.mass > lvInfo.mass) {
        frac = clamp((h.mass - lvInfo.mass) / (nextInfo.mass - lvInfo.mass), 0, 1);
      }
      h.targetRadius = lvInfo.radius + (nextInfo.radius - lvInfo.radius) * frac * 0.42;
      h.radius = lerp(h.radius, h.targetRadius, 1 - Math.exp(-7 * dt));

      // 基础速度 + Combo 连吞加速
      const baseSpeed = Math.max(152, 238 - h.levelIdx * 9);
      const comboBoost = h.combo >= 3 ? (1 + Math.min(0.28, (h.combo - 2) * 0.025)) : 1;
      const moveSpeed = baseSpeed * comboBoost * (h.isPlayer ? 1.04 : h.aiSkill);

      let dirX = 0;
      let dirY = 0;
      let speedRatio = 0;

      if (h.isPlayer) {
        if (this.joy.active && this.joy.mag > 0.06) {
          dirX = this.joy.dx;
          dirY = this.joy.dy;
          speedRatio = this.joy.mag;
        } else {
          let kx = 0, ky = 0;
          if (this.keys['w'] || this.keys['arrowup']) ky -= 1;
          if (this.keys['s'] || this.keys['arrowdown']) ky += 1;
          if (this.keys['a'] || this.keys['arrowleft']) kx -= 1;
          if (this.keys['d'] || this.keys['arrowright']) kx += 1;

          if (kx !== 0 || ky !== 0) {
            const len = Math.hypot(kx, ky);
            dirX = kx / len;
            dirY = ky / len;
            speedRatio = 1;
          } else if (this.controlMode === 'mouse' && this.pointer.active) {
            const wx = (this.pointer.screenX - this.vw / 2) / this.cam.zoom + this.cam.x;
            const wy = (this.pointer.screenY - this.vh / 2) / this.cam.zoom + this.cam.y;
            const dx = wx - h.x;
            const dy = wy - h.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 14) {
              dirX = dx / dist;
              dirY = dy / dist;
              speedRatio = clamp((dist - 12) / 90, 0.25, 1);
            }
          }
        }
      } else {
        // AI 智能觅食、逃避大黑洞、追击小黑洞
        const steer = this.computeAISteer(h, dt);
        dirX = steer.x;
        dirY = steer.y;
        speedRatio = steer.mag;
      }

      const targetVx = dirX * moveSpeed * speedRatio;
      const targetVy = dirY * moveSpeed * speedRatio;
      h.vx = lerp(h.vx, targetVx, 1 - Math.exp(-10 * dt));
      h.vy = lerp(h.vy, targetVy, 1 - Math.exp(-10 * dt));

      h.x = clamp(h.x + h.vx * dt, h.radius + 20, WORLD_SIZE - h.radius - 20);
      h.y = clamp(h.y + h.vy * dt, h.radius + 20, WORLD_SIZE - h.radius - 20);

      if (Math.hypot(h.vx, h.vy) > 12) {
        h.facingAngle = Math.atan2(h.vy, h.vx);
      }

      // Combo 加速尾迹粒子
      if (h.isPlayer && h.combo >= 3 && Math.random() < 0.45) {
        const a = Math.random() * Math.PI * 2;
        this.pushParticle({
          x: h.x + Math.cos(a) * h.radius * 0.9,
          y: h.y + Math.sin(a) * h.radius * 0.55,
          vx: -h.vx * 0.25 + rand(-20, 20),
          vy: -h.vy * 0.25 + rand(-20, 20),
          r: rand(2.5, 5),
          color: Math.random() < 0.5 ? '#fde047' : '#c084fc',
          life: rand(0.25, 0.48),
          maxLife: 0.48
        });
      }
    }

    computeAISteer(ai, dt) {
      // 1. 优先远离更大的黑洞
      for (const other of this.holes) {
        if (other === ai || other.respawnTimer > 0) continue;
        const d = Math.hypot(other.x - ai.x, other.y - ai.y);
        if (other.radius >= ai.radius * 1.14 && d < other.radius * 3.1) {
          return { x: (ai.x - other.x) / (d || 1), y: (ai.y - other.y) / (d || 1), mag: 1 };
        }
      }

      // 2. 偶尔追击附近可吞噬的小黑洞
      for (const other of this.holes) {
        if (other === ai || other.respawnTimer > 0 || other.invulnTimer > 0) continue;
        const d = Math.hypot(other.x - ai.x, other.y - ai.y);
        if (ai.radius >= other.radius * 1.18 && d < ai.radius * 3.8) {
          return { x: (other.x - ai.x) / (d || 1), y: (other.y - ai.y) / (d || 1), mag: 0.98 };
        }
      }

      // 3. 寻找性价比最高的可吞物体
      ai.aiDecisionTimer -= dt;
      if (ai.aiDecisionTimer <= 0 || !ai.aiTarget || ai.aiTarget.state === 'sucking') {
        ai.aiDecisionTimer = rand(0.45, 0.95);
        let bestObj = null;
        let bestScore = -1;
        for (let i = 0; i < this.objects.length; i++) {
          const o = this.objects[i];
          if (o.state !== 'idle' || ai.radius < o.reqR) continue;
          const d = Math.hypot(o.x - ai.x, o.y - ai.y);
          if (d > 780) continue;
          const val = (o.mass * 22) / (d + 70);
          if (val > bestScore) {
            bestScore = val;
            bestObj = o;
          }
        }
        ai.aiTarget = bestObj;
      }

      if (ai.aiTarget) {
        const dx = ai.aiTarget.x - ai.x;
        const dy = ai.aiTarget.y - ai.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) return { x: dx / d, y: dy / d, mag: 0.92 };
      }

      // 4. 巡游
      ai.aiWanderAngle += rand(-0.9, 0.9) * dt;
      if (ai.x < 300 || ai.x > WORLD_SIZE - 300 || ai.y < 300 || ai.y > WORLD_SIZE - 300) {
        ai.aiWanderAngle = Math.atan2(WORLD_SIZE / 2 - ai.y, WORLD_SIZE / 2 - ai.x);
      }
      return { x: Math.cos(ai.aiWanderAngle), y: Math.sin(ai.aiWanderAngle), mag: 0.78 };
    }

    checkHoleVsHole() {
      for (let i = 0; i < this.holes.length; i++) {
        const a = this.holes[i];
        if (a.respawnTimer > 0) continue;
        for (let j = i + 1; j < this.holes.length; j++) {
          const b = this.holes[j];
          if (b.respawnTimer > 0) continue;

          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (a.radius >= b.radius * 1.15 && b.invulnTimer <= 0 && d < a.radius * 0.76) {
            this.swallowRivalHole(a, b);
          } else if (b.radius >= a.radius * 1.15 && a.invulnTimer <= 0 && d < b.radius * 0.76) {
            this.swallowRivalHole(b, a);
          }
        }
      }
    }

    swallowRivalHole(eater, victim) {
      const gainMass = 30 + (victim.levelIdx + 1) * 18;
      const basePts = 520 + (victim.levelIdx + 1) * 240;
      this.grantSwallowReward(eater, gainMass, basePts, 7, victim.x, victim.y, '吞掉 ' + victim.name + '!');

      victim.respawnTimer = victim.isPlayer ? 1.8 : 4.0;
      victim.combo = 0;
      // 被吞后小幅回落质量（保留当前分数与最低 65% 质量），不破坏 90 秒完整体验
      victim.mass = Math.max(0, victim.mass * 0.72);
      victim.levelIdx = getLevelForMass(victim.mass);

      if (eater.isPlayer) {
        this.sfx.eatAI();
        this.cam.shake = 12;
        this.showToast('💥 一口吞掉 ' + victim.name + '！+' + Math.floor(basePts * this.getComboMult(eater)) + ' 分');
      } else if (victim.isPlayer) {
        this.cam.shake = 10;
        this.showToast('😱 被 ' + eater.name + ' 吞掉啦！1.8 秒后满血复活！');
      }
    }

    getComboMult(h) {
      return 1 + Math.min(1.5, Math.floor(h.combo / 4) * 0.15);
    }

    grantSwallowReward(hole, massGain, basePts, tier, fx, fy, customLabel) {
      hole.swallowed += 1;
      hole.gulpAnim = 1.0;
      hole.combo = hole.comboTimer > 0 ? hole.combo + 1 : 1;
      hole.comboTimer = 2.4;
      if (hole.combo > hole.maxCombo) hole.maxCombo = hole.combo;

      const mult = this.getComboMult(hole);
      const pts = Math.round(basePts * mult);
      hole.score += pts;
      hole.mass += massGain;

      const newLv = getLevelForMass(hole.mass);
      const leveledUp = newLv > hole.levelIdx;
      hole.levelIdx = newLv;

      if (hole.isPlayer) {
        this.sfx.swallow(tier, hole.combo);
        if (tier >= 5) this.cam.shake = Math.min(12, 4 + tier);
        this.pushPopup({
          x: fx,
          y: fy - 14,
          text: customLabel ? customLabel : ('+' + pts),
          color: tier >= 6 ? '#fde047' : (hole.combo >= 8 ? '#f472b6' : '#fff8d6'),
          scale: tier >= 6 ? 1.3 : 1.0,
          life: 0.95,
          maxLife: 0.95
        });
        if (leveledUp) {
          this.sfx.levelUp();
          this.cam.shake = 9;
          const lvData = LEVELS[newLv];
          const unlockHint = newLv === 1 ? '可吞汉堡/消防栓奶蛙！'
            : newLv === 2 ? '可吞小汽车奶蛙！'
            : newLv === 3 ? '可吞大树/巴士奶蛙！'
            : newLv === 4 ? '可吞奶蛙甜品小楼！'
            : newLv === 5 ? '可吞玩具公寓楼！'
            : newLv === 6 ? '可一口吞掉摩天大楼奶蛙！'
            : '终极宇宙大嘴王，全城横扫！';
          this.showToast('✨ 进化 Lv.' + lvData.lv + ' ' + lvData.name + ' · ' + unlockHint);
        }
      }

      // 吞噬星尘粒子爆发
      const count = tier >= 5 ? 14 : 6;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = rand(40, tier >= 5 ? 190 : 110);
        this.pushParticle({
          x: fx,
          y: fy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: rand(2.5, tier >= 5 ? 6.5 : 4.2),
          color: i % 2 === 0 ? '#ffd43b' : '#c084fc',
          life: rand(0.3, 0.6),
          maxLife: 0.6
        });
      }
    }

    updateObjects(dt) {
      for (let i = this.objects.length - 1; i >= 0; i--) {
        const o = this.objects[i];
        o.wobble += dt * 4.5;

        if (o.state === 'sucking') {
          const h = o.suckBy;
          if (!h || h.respawnTimer > 0) {
            o.state = 'idle';
            o.suckProgress = 0;
            o.tiltAmount = 0;
            continue;
          }
          const suckSpeed = o.tier >= 6 ? 1.75 : (o.tier >= 4 ? 2.25 : 3.0);
          o.suckProgress += dt * suckSpeed;
          const dx = h.x - o.x;
          const dy = h.y - o.y;
          const dist = Math.hypot(dx, dy) || 1;
          const pull = Math.min(dist, (280 + h.radius * 2.4) * dt);
          // 轻微螺旋旋入轨迹
          const perpX = -dy / dist;
          const perpY = dx / dist;
          o.x += (dx / dist) * pull + perpX * pull * 0.24 * (1 - o.suckProgress);
          o.y += (dy / dist) * pull + perpY * pull * 0.24 * (1 - o.suckProgress);
          o.tiltAngle = Math.atan2(dy, dx);
          o.tiltAmount = clamp(o.suckProgress * 1.45, 0, 1);

          if (o.suckProgress >= 1 || dist < Math.max(10, h.radius * 0.16)) {
            this.grantSwallowReward(h, o.mass, o.score, o.tier, h.x, h.y);
            this.objects.splice(i, 1);
          }
          continue;
        }

        // 空闲态动态移动：小奶蛙漫步逃跑、小汽车与巴士巡航
        if (o.type === 'mini_naiwa') {
          o.walkTimer -= dt;
          if (o.walkTimer <= 0) {
            o.walkTimer = rand(1.2, 3.0);
            o.walkDir = rand(0, Math.PI * 2);
          }
          o.x = clamp(o.x + Math.cos(o.walkDir) * 28 * dt, 70, WORLD_SIZE - 70);
          o.y = clamp(o.y + Math.sin(o.walkDir) * 28 * dt, 70, WORLD_SIZE - 70);
        } else if (o.type === 'car_naiwa' || o.type === 'bus_naiwa') {
          const spd = o.type === 'car_naiwa' ? 68 : 48;
          const sign = o.roadSign || 1;
          if (o.roadAxis === 'x') {
            o.x += sign * spd * dt;
            if (o.x > WORLD_SIZE - 90) { o.x = WORLD_SIZE - 90; o.roadSign = -1; o.angle = Math.PI; }
            if (o.x < 90) { o.x = 90; o.roadSign = 1; o.angle = 0; }
          } else {
            o.y += sign * spd * dt;
            if (o.y > WORLD_SIZE - 90) { o.y = WORLD_SIZE - 90; o.roadSign = -1; o.angle = -Math.PI / 2; }
            if (o.y < 90) { o.y = 90; o.roadSign = 1; o.angle = Math.PI / 2; }
          }
        }

        // 检测所有活跃黑洞的引力与吞噬
        let maxTilt = 0;
        let tiltTo = 0;
        for (let k = 0; k < this.holes.length; k++) {
          const h = this.holes[k];
          if (h.respawnTimer > 0 || h.radius < o.reqR) continue;
          const dx = h.x - o.x;
          const dy = h.y - o.y;
          const dist = Math.hypot(dx, dy);
          const pullR = h.radius * 1.46;
          if (dist < pullR) {
            const ratio = 1 - dist / pullR;
            if (ratio > maxTilt) {
              maxTilt = ratio * 0.62;
              tiltTo = Math.atan2(dy, dx);
            }
            // 引力微拉
            const tug = (55 + h.radius * 0.9) * ratio * dt;
            o.x += (dx / (dist || 1)) * tug;
            o.y += (dy / (dist || 1)) * tug;

            // 进入黑洞边缘开始倾斜吸入！
            if (dist < h.radius * 0.96) {
              o.state = 'sucking';
              o.suckBy = h;
              o.suckProgress = 0.06;
              o.tiltAngle = Math.atan2(dy, dx);
              break;
            }
          }
        }
        if (o.state === 'idle') {
          o.tiltAmount = lerp(o.tiltAmount, maxTilt, 1 - Math.exp(-12 * dt));
          if (maxTilt > 0.02) o.tiltAngle = tiltTo;
        }
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 42 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }
    }

    updateHUD() {
      const p = this.player;
      const lv = LEVELS[p.levelIdx];
      const next = LEVELS[Math.min(LEVELS.length - 1, p.levelIdx + 1)];
      const pct = next.mass > lv.mass
        ? clamp(((p.mass - lv.mass) / (next.mass - lv.mass)) * 100, 0, 100)
        : 100;

      this.dom.hudLevelBadge.textContent = 'Lv.' + lv.lv;
      this.dom.hudScore.textContent = Math.floor(p.score).toLocaleString();
      this.dom.hudLvBar.style.width = pct.toFixed(1) + '%';

      const totalSec = Math.ceil(this.timeLeft);
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      this.dom.hudTimer.textContent = '0' + m + ':' + (s < 10 ? '0' : '') + s;

      if (p.combo >= 3) {
        const mult = this.getComboMult(p).toFixed(2);
        this.dom.hudComboText.textContent = '🔥 ' + p.combo + ' 连吞 · ' + mult + 'x 加速';
        this.dom.hudComboPill.classList.remove('hidden');
      } else {
        this.dom.hudComboPill.classList.add('hidden');
      }
    }

    updateRankUI() {
      const ranked = this.getRankedHoles();
      let html = '';
      ranked.forEach((h, i) => {
        const crown = i === 0 ? '👑' : (i + 1);
        html += '<li class="rank-item' + (h.isPlayer ? ' is-me' : '') + '">'
          + '<span class="rank-name"><span class="rank-dot" style="background:' + h.ring + '"></span>'
          + crown + ' ' + h.name + '</span>'
          + '<span class="rank-sc">' + Math.floor(h.score).toLocaleString() + '</span>'
          + '</li>';
      });
      this.dom.rankList.innerHTML = html;
    }

    // ---------------- Canvas 2D 俯视微立体渲染 ----------------
    render() {
      const ctx = this.ctx;
      ctx.save();

      // 城市底色（柏油马路）
      ctx.fillStyle = '#5c6372';
      ctx.fillRect(0, 0, this.vw, this.vh);

      // 相机变换 + 震屏
      const sx = this.cam.shake > 0 ? rand(-this.cam.shake, this.cam.shake) : 0;
      const sy = this.cam.shake > 0 ? rand(-this.cam.shake, this.cam.shake) : 0;
      ctx.translate(this.vw / 2 + sx, this.vh / 2 + sy);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      const viewHalfW = (this.vw / 2) / this.cam.zoom + 240;
      const viewHalfH = (this.vh / 2) / this.cam.zoom + 240;

      // 1. 玩具城街道、斑马线、公园与街区地面
      this.drawCityGround(ctx, viewHalfW, viewHalfH);

      // 2. 绘制所有活跃黑洞（地面紫金漩涡本体，先画坑洞再画被吸入物体，再画探出大嘴奶蛙头！）
      const activeHoles = this.holes.filter((h) => h.respawnTimer <= 0).sort((a, b) => a.radius - b.radius);
      for (const h of activeHoles) {
        this.drawHoleVortex(ctx, h);
      }

      // 3. 按 Y 深度排序绘制可见物体（俯视微立体 + 吸力倾斜下沉）
      const visObjs = [];
      for (let i = 0; i < this.objects.length; i++) {
        const o = this.objects[i];
        if (Math.abs(o.x - this.cam.x) < viewHalfW && Math.abs(o.y - this.cam.y) < viewHalfH) {
          visObjs.push(o);
        }
      }
      visObjs.sort((a, b) => (a.y + (a.state === 'sucking' ? -800 : 0)) - (b.y + (b.state === 'sucking' ? -800 : 0)));

      for (let i = 0; i < visObjs.length; i++) {
        this.drawCityObject(ctx, visObjs[i]);
      }

      // 4. 绘制每个黑洞边缘探出的「正版暖黄大嘴奶蛙」头与标签（压在漩涡后缘上方，立体层次极强）
      for (const h of activeHoles) {
        this.drawHoleNaiwaHead(ctx, h);
      }

      // 5. 粒子与飘字
      this.drawParticlesAndPopups(ctx);

      ctx.restore();

      // 6. 屏幕空间：触屏虚拟摇杆 & 玩家复活提示
      if (this.joy.active) {
        this.drawVirtualJoystick(ctx);
      }
      if (this.state === 'playing' && this.player.respawnTimer > 0) {
        this.drawRespawnOverlay(ctx);
      }
    }

    drawCityGround(ctx, viewHalfW, viewHalfH) {
      // 地图边界暖黄护栏框
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);
      ctx.fillStyle = '#606878';
      ctx.fillRect(24, 24, WORLD_SIZE - 48, WORLD_SIZE - 48);

      // 道路虚线
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 4;
      ctx.setLineDash([24, 22]);
      for (let i = 0; i <= 5; i++) {
        const pos = this.gridOrigin - ROAD_W / 2 + i * BLOCK_STEP;
        ctx.beginPath();
        ctx.moveTo(40, pos);
        ctx.lineTo(WORLD_SIZE - 40, pos);
        ctx.moveTo(pos, 40);
        ctx.lineTo(pos, WORLD_SIZE - 40);
        ctx.stroke();
      }
      ctx.restore();

      // 各个街区（人行道 + 内部地面 + 公园草坪/中央广场地砖）
      for (const b of this.blocks) {
        if (Math.abs(b.x + b.w / 2 - this.cam.x) > viewHalfW + b.w) continue;
        if (Math.abs(b.y + b.h / 2 - this.cam.y) > viewHalfH + b.h) continue;

        // 人行道外框（带微立体路沿阴影）
        ctx.fillStyle = '#474f5e';
        this.drawRoundRect(ctx, b.x - 16, b.y - 12, b.w + 32, b.h + 32, 22);
        ctx.fill();

        ctx.fillStyle = '#dfd8c8';
        this.drawRoundRect(ctx, b.x - 16, b.y - 16, b.w + 32, b.h + 32, 20);
        ctx.fill();

        // 街区内部地面
        if (b.kind === 'park') {
          ctx.fillStyle = '#8ad173';
          this.drawRoundRect(ctx, b.x + 8, b.y + 8, b.w - 16, b.h - 16, 16);
          ctx.fill();
          // 公园十字小径与中心小喷泉
          ctx.fillStyle = '#efe5cf';
          ctx.fillRect(b.x + b.w / 2 - 22, b.y + 10, 44, b.h - 20);
          ctx.fillRect(b.x + 10, b.y + b.h / 2 - 22, b.w - 20, 44);
          ctx.beginPath();
          ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 34, 0, Math.PI * 2);
          ctx.fillStyle = '#7dd3fc';
          ctx.fill();
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#cbd5e1';
          ctx.stroke();
        } else if (b.kind === 'plaza') {
          ctx.fillStyle = '#efe6d2';
          this.drawRoundRect(ctx, b.x + 4, b.y + 4, b.w - 8, b.h - 8, 16);
          ctx.fill();
          // 中央奶蛙广场金色圆环地标
          ctx.beginPath();
          ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 92, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 212, 59, 0.22)';
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
          ctx.stroke();
        } else {
          ctx.fillStyle = b.kind === 'downtown' ? '#d4d0c5' : '#d7e2c8';
          this.drawRoundRect(ctx, b.x + 6, b.y + 6, b.w - 12, b.h - 12, 14);
          ctx.fill();
        }

        // 路口斑马线
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        for (let s = 0; s < 4; s++) {
          ctx.fillRect(b.x + 26 + s * 18, b.y - 46, 10, 22);
          ctx.fillRect(b.x - 46, b.y + 26 + s * 18, 22, 10);
        }
      }

      // 外围黄黑警示边界
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 8;
      ctx.strokeRect(24, 24, WORLD_SIZE - 48, WORLD_SIZE - 48);
    }

    // 1) 黑洞地面碎石边缘 + 紫金宇宙漩涡
    drawHoleVortex(ctx, h) {
      const r = h.radius;
      const ry = r * 0.66; // 俯视微立体椭圆比例

      ctx.save();
      ctx.translate(h.x, h.y);
      if (h.invulnTimer > 0 && Math.floor(this.elapsed * 12) % 2 === 0) {
        ctx.globalAlpha = 0.68;
      }

      // 碎裂石缘外圈
      ctx.beginPath();
      h.crater.forEach((pt, idx) => {
        const px = Math.cos(pt.a) * r * pt.r;
        const py = Math.sin(pt.a) * ry * pt.r;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = '#9ca3af';
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, r * 0.04);
      ctx.strokeStyle = '#374151';
      ctx.stroke();

      // 主体宇宙漩涡填充
      const grad = ctx.createRadialGradient(0, ry * 0.08, r * 0.08, 0, 0, r);
      grad.addColorStop(0, '#090212');
      grad.addColorStop(0.34, '#240b44');
      grad.addColorStop(0.7, h.swirl);
      grad.addColorStop(0.92, h.glow);
      grad.addColorStop(1, h.ring);

      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, r * 0.05);
      ctx.strokeStyle = h.ring;
      ctx.stroke();

      // 内部旋转星云旋臂
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.scale(1, 0.68);
      for (let arm = 0; arm < 4; arm++) {
        const baseA = h.spin + (arm * Math.PI) / 2;
        ctx.beginPath();
        for (let step = 0; step <= 12; step++) {
          const t = step / 12;
          const a = baseA + t * 2.5;
          const rad = r * (0.16 + t * 0.78);
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = arm % 2 === 0 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(216, 180, 254, 0.72)';
        ctx.lineWidth = Math.max(2.2, r * 0.065);
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 中心黑渊
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#07010f';
      ctx.fill();

      // 旋转星尘亮点
      ctx.fillStyle = '#fef08a';
      for (let s = 0; s < 6; s++) {
        const sa = h.spin * 1.4 + s * 1.05;
        const sr = r * (0.44 + (s % 3) * 0.16);
        ctx.beginPath();
        ctx.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, Math.max(1.5, r * 0.03), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    }

    // 2) 黑洞后缘探出的「正版暖黄大嘴奶蛙」（#FFD43B 梨形胖身 + #FFF6DC 奶白肚 + 圆绿眼 + 棕褐手）
    drawHoleNaiwaHead(ctx, h) {
      const r = h.radius;
      const ry = r * 0.66;
      const bob = Math.sin(this.elapsed * 5.2 + h.spin * 0.2) * (r * 0.035);
      const scale = r * 0.56;
      const mouthOpen = 0.72 + h.gulpAnim * 0.52;

      ctx.save();
      ctx.translate(h.x, h.y - ry * 0.68 + bob);

      // 暖黄梨形无脖胖身（半身探出黑洞边缘）
      ctx.beginPath();
      ctx.moveTo(-scale * 0.88, scale * 0.42);
      ctx.bezierCurveTo(-scale * 0.94, -scale * 0.35, -scale * 0.58, -scale * 1.08, 0, -scale * 1.08);
      ctx.bezierCurveTo(scale * 0.58, -scale * 1.08, scale * 0.94, -scale * 0.35, scale * 0.88, scale * 0.42);
      ctx.quadraticCurveTo(0, scale * 0.64, -scale * 0.88, scale * 0.42);
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(0, -scale * 1.05, 0, scale * 0.55);
      bodyGrad.addColorStop(0, '#ffe161');
      bodyGrad.addColorStop(0.65, '#ffd43b');
      bodyGrad.addColorStop(1, '#f0ad16');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = Math.max(2, scale * 0.075);
      ctx.strokeStyle = '#7a4608';
      ctx.stroke();

      // 奶白大圆肚 (#FFF6DC)
      ctx.beginPath();
      ctx.ellipse(0, scale * 0.26, scale * 0.56, scale * 0.32, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fff6dc';
      ctx.fill();

      // 棕褐小手撑在黑洞边缘
      const pawY = scale * 0.32;
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(side * scale * 0.86, pawY);
        ctx.rotate(side * -0.25);
        ctx.beginPath();
        ctx.ellipse(0, 0, scale * 0.24, scale * 0.16, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd43b';
        ctx.fill();
        ctx.strokeStyle = '#7a4608';
        ctx.lineWidth = Math.max(1.6, scale * 0.055);
        ctx.stroke();
        // 棕褐手掌
        ctx.beginPath();
        ctx.ellipse(side * scale * 0.14, scale * 0.04, scale * 0.13, scale * 0.1, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#8d5a36';
        ctx.fill();
        ctx.restore();
      });

      // AI 小头带区分（保持奶蛙暖黄正版形象）
      if (!h.isPlayer && h.hat) {
        ctx.beginPath();
        ctx.moveTo(-scale * 0.54, -scale * 0.76);
        ctx.quadraticCurveTo(0, -scale * 0.94, scale * 0.54, -scale * 0.76);
        ctx.lineWidth = Math.max(3, scale * 0.13);
        ctx.strokeStyle = h.hat;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 圆绿眼（跟随移动方向微动）
      const lookX = Math.cos(h.facingAngle) * scale * 0.05;
      const lookY = Math.sin(h.facingAngle) * scale * 0.035;
      [-1, 1].forEach((side) => {
        const ex = side * scale * 0.32;
        const ey = -scale * 0.44;
        ctx.beginPath();
        ctx.arc(ex, ey, scale * 0.19, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, scale * 0.04);
        ctx.strokeStyle = '#7a4608';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ex + lookX, ey + lookY, scale * 0.125, 0, Math.PI * 2);
        ctx.fillStyle = '#2da44e';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ex + lookX * 1.2, ey + lookY * 1.2, scale * 0.062, 0, Math.PI * 2);
        ctx.fillStyle = '#111827';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ex - scale * 0.05, ey - scale * 0.06, scale * 0.045, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });

      // 张开的大笑吞噬嘴
      ctx.beginPath();
      ctx.moveTo(-scale * 0.36, -scale * 0.12);
      ctx.quadraticCurveTo(0, -scale * 0.24, scale * 0.36, -scale * 0.12);
      ctx.bezierCurveTo(scale * 0.4, scale * 0.24 * mouthOpen, scale * 0.2, scale * 0.38 * mouthOpen, 0, scale * 0.38 * mouthOpen);
      ctx.bezierCurveTo(-scale * 0.2, scale * 0.38 * mouthOpen, -scale * 0.4, scale * 0.24 * mouthOpen, -scale * 0.36, -scale * 0.12);
      ctx.closePath();
      ctx.fillStyle = '#5c1d24';
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, scale * 0.045);
      ctx.strokeStyle = '#7a4608';
      ctx.stroke();

      // 粉嫩小舌头
      ctx.beginPath();
      ctx.ellipse(0, scale * 0.21 * mouthOpen, scale * 0.19, scale * 0.095 * mouthOpen, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#eb6b7b';
      ctx.fill();

      // 头顶玩家/AI 名称与等级胶囊
      const tagY = -scale * 1.28;
      const fontSize = Math.max(11, Math.min(20, r * 0.22));
      ctx.font = '900 ' + fontSize + 'px "Microsoft YaHei", sans-serif';
      const label = h.name + ' Lv.' + (h.levelIdx + 1);
      const tw = ctx.measureText(label).width;
      const padX = fontSize * 0.55;
      const pillH = fontSize * 1.42;

      ctx.fillStyle = h.isPlayer ? 'rgba(58, 22, 108, 0.88)' : 'rgba(20, 14, 34, 0.72)';
      this.drawRoundRect(ctx, -tw / 2 - padX, tagY - pillH / 2, tw + padX * 2, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = h.ring;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = h.isPlayer ? '#fde047' : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, tagY + 1);

      ctx.restore();
    }

    // 绘制单个玩具城奶蛙融合对象（含俯视微立体 + 吸力倾斜下沉）
    drawCityObject(ctx, o) {
      ctx.save();
      ctx.translate(o.x, o.y);

      const sink = o.state === 'sucking' ? o.suckProgress : 0;
      const sc = Math.max(0.18, 1 - sink * 0.76);
      if (sink > 0.72) ctx.globalAlpha = clamp(1 - (sink - 0.72) / 0.28, 0, 1);

      // 吸力倾斜动画：朝向黑洞中心倾倒并微旋下沉！
      if (o.tiltAmount > 0.01) {
        const lean = o.tiltAmount * 0.58;
        const dirSign = Math.cos(o.tiltAngle) >= 0 ? 1 : -1;
        ctx.rotate(dirSign * lean + sink * 0.45 * dirSign);
        ctx.translate(Math.cos(o.tiltAngle) * o.tiltAmount * 8, Math.sin(o.tiltAngle) * o.tiltAmount * 8 + sink * 14);
      }
      ctx.scale(sc, sc);

      // 地面接触阴影
      if (sink < 0.35) {
        ctx.beginPath();
        ctx.ellipse(4, 6, o.size * 0.92, o.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.fill();
      }

      // 2.5D 俯视微立体视差偏移（相对相机中心）
      const px = clamp((o.x - this.cam.x) * 0.04, -18, 18);
      const py = clamp((o.y - this.cam.y) * 0.03, -12, 12) - o.height * 0.42;

      switch (o.type) {
        case 'mini_naiwa': this.drawMiniNaiwa(ctx, o); break;
        case 'cone_naiwa': this.drawConeNaiwa(ctx, o); break;
        case 'mailbox_naiwa': this.drawMailboxNaiwa(ctx, o); break;
        case 'burger_naiwa': this.drawBurgerNaiwa(ctx, o); break;
        case 'hydrant_naiwa': this.drawHydrantNaiwa(ctx, o); break;
        case 'car_naiwa': this.drawCarNaiwa(ctx, o); break;
        case 'tree_naiwa': this.drawTreeNaiwa(ctx, o, px * 0.4, py * 0.5); break;
        case 'bus_naiwa': this.drawBusNaiwa(ctx, o); break;
        case 'shop_naiwa': this.drawBuildingNaiwa(ctx, o, px, py, 'shop'); break;
        case 'apt_naiwa': this.drawBuildingNaiwa(ctx, o, px, py, 'apt'); break;
        case 'skyscraper_naiwa': this.drawSkyscraperNaiwa(ctx, o, px, py); break;
      }

      ctx.restore();
    }

    drawMiniFace(ctx, x, y, s) {
      // 圆绿眼 + 微笑
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x - s * 0.36, y - s * 0.1, s * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + s * 0.36, y - s * 0.1, s * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2da44e';
      ctx.beginPath(); ctx.arc(x - s * 0.36, y - s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + s * 0.36, y - s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(x - s * 0.36, y - s * 0.1, s * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + s * 0.36, y - s * 0.1, s * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5c1d24';
      ctx.lineWidth = Math.max(1.2, s * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y + s * 0.12, s * 0.2, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    drawMiniNaiwa(ctx, o) {
      const hop = Math.abs(Math.sin(o.wobble * 1.4)) * 3.5;
      ctx.translate(0, -hop);
      // 棕褐小脚
      ctx.fillStyle = '#8d5a36';
      ctx.beginPath(); ctx.ellipse(-5, 7, 3.8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(5, 7, 3.8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      // 暖黄梨形胖身
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.bezierCurveTo(9, -14, 12, -3, 11, 5);
      ctx.bezierCurveTo(10, 10, -10, 10, -11, 5);
      ctx.bezierCurveTo(-12, -3, -9, -14, 0, -14);
      ctx.fillStyle = '#ffd43b';
      ctx.fill();
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 奶白肚
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath(); ctx.ellipse(0, 2.5, 6.8, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      this.drawMiniFace(ctx, 0, -5, 10);
    }

    drawConeNaiwa(ctx) {
      // 底座
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.8;
      this.drawRoundRect(ctx, -12, 3, 24, 7, 3);
      ctx.fill(); ctx.stroke();
      // 圆锥体
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.lineTo(-10, 5);
      ctx.lineTo(10, 5);
      ctx.closePath();
      ctx.fillStyle = '#f97316';
      ctx.fill(); ctx.stroke();
      // 白色反光条
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.moveTo(-5.5, -5); ctx.lineTo(5.5, -5); ctx.lineTo(7.5, 0); ctx.lineTo(-7.5, 0);
      ctx.closePath();
      ctx.fill();
      this.drawMiniFace(ctx, 0, -8.5, 8.5);
    }

    drawMailboxNaiwa(ctx) {
      ctx.fillStyle = '#3b82f6';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.8;
      this.drawRoundRect(ctx, -10, -14, 20, 22, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      this.drawRoundRect(ctx, -7, -9, 14, 11, 4);
      ctx.fill();
      this.drawMiniFace(ctx, 0, -3.5, 9);
    }

    drawBurgerNaiwa(ctx) {
      // 棕褐小手脚
      ctx.fillStyle = '#8d5a36';
      ctx.beginPath(); ctx.arc(-9, 11, 3.6, 0, Math.PI * 2); ctx.arc(9, 11, 3.6, 0, Math.PI * 2); ctx.fill();
      // 下层面包
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      this.drawRoundRect(ctx, -18, 2, 36, 9, 4); ctx.fill(); ctx.stroke();
      // 肉饼与芝士生菜
      ctx.fillStyle = '#7c2d12';
      this.drawRoundRect(ctx, -19, -4, 38, 7, 3); ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-7, 3); ctx.lineTo(0, -4); ctx.lineTo(9, 3); ctx.lineTo(18, -4); ctx.fill();
      ctx.fillStyle = '#4ade80';
      this.drawRoundRect(ctx, -20, -8, 40, 5, 2.5); ctx.fill();
      // 上层芝麻面包（奶蛙表情）
      ctx.beginPath();
      ctx.arc(0, -7, 19, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#f59e0b';
      ctx.fill(); ctx.stroke();
      this.drawMiniFace(ctx, 0, -13, 13);
    }

    drawHydrantNaiwa(ctx) {
      // 侧喷嘴
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      this.drawRoundRect(ctx, -17, -8, 34, 8, 3); ctx.fill(); ctx.stroke();
      // 主柱体
      ctx.fillStyle = '#ef4444';
      this.drawRoundRect(ctx, -11, -14, 22, 26, 6); ctx.fill(); ctx.stroke();
      // 圆顶帽
      ctx.beginPath(); ctx.arc(0, -14, 12, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#dc2626'; ctx.fill(); ctx.stroke();
      // 暖黄奶蛙脸牌
      ctx.fillStyle = '#ffd43b';
      this.drawRoundRect(ctx, -8.5, -9, 17, 15, 5); ctx.fill();
      this.drawMiniFace(ctx, 0, -2, 11);
    }

    drawCarNaiwa(ctx, o) {
      ctx.save();
      ctx.rotate(o.angle);
      // 车轮
      ctx.fillStyle = '#1e293b';
      this.drawRoundRect(ctx, -20, -16, 12, 6, 2); ctx.fill();
      this.drawRoundRect(ctx, 8, -16, 12, 6, 2); ctx.fill();
      this.drawRoundRect(ctx, -20, 10, 12, 6, 2); ctx.fill();
      this.drawRoundRect(ctx, 8, 10, 12, 6, 2); ctx.fill();
      // 车身
      ctx.fillStyle = o.color;
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2.2;
      this.drawRoundRect(ctx, -26, -14, 52, 28, 10); ctx.fill(); ctx.stroke();
      // 车顶与前挡风奶蛙脸
      ctx.fillStyle = '#fff6dc';
      this.drawRoundRect(ctx, -14, -10, 26, 20, 7); ctx.fill();
      ctx.fillStyle = '#bae6fd';
      this.drawRoundRect(ctx, 6, -9, 10, 18, 3); ctx.fill();
      // 车头奶蛙眼
      ctx.save();
      ctx.translate(18, 0);
      ctx.rotate(Math.PI / 2);
      this.drawMiniFace(ctx, 0, 0, 11);
      ctx.restore();
      ctx.restore();
    }

    drawBusNaiwa(ctx, o) {
      ctx.save();
      ctx.rotate(o.angle);
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2.4;
      this.drawRoundRect(ctx, -36, -16, 72, 32, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6dc';
      this.drawRoundRect(ctx, -28, -11, 48, 22, 5); ctx.fill();
      ctx.fillStyle = '#7dd3fc';
      for (let w = -22; w <= 12; w += 14) {
        this.drawRoundRect(ctx, w, -14, 10, 4, 1.5); ctx.fill();
        this.drawRoundRect(ctx, w, 10, 10, 4, 1.5); ctx.fill();
      }
      ctx.save();
      ctx.translate(26, 0);
      ctx.rotate(Math.PI / 2);
      this.drawMiniFace(ctx, 0, 0, 13);
      ctx.restore();
      ctx.restore();
    }

    drawTreeNaiwa(ctx, o, ox, oy) {
      // 树干
      ctx.fillStyle = '#8d5a36';
      ctx.strokeStyle = '#5c371d';
      ctx.lineWidth = 2;
      this.drawRoundRect(ctx, -7, -6, 14, 18, 4); ctx.fill(); ctx.stroke();
      // 蓬松绿树冠（微立体偏移）
      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, -8, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#86efac';
      ctx.beginPath(); ctx.arc(-6, -14, 14, 0, Math.PI * 2); ctx.fill();
      // 树冠中探出的暖黄奶蛙脸
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, -6, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      this.drawMiniFace(ctx, 0, -6, 15);
      ctx.restore();
    }

    drawBuildingNaiwa(ctx, o, px, py, kind) {
      const w = o.size * 1.45;
      const d = o.size * 1.15;
      const hw = w / 2;
      const hd = d / 2;

      // 底层底座
      ctx.fillStyle = '#64748b';
      this.drawRoundRect(ctx, -hw, -hd, w, d, 8);
      ctx.fill();

      // 微立体外墙（正面 + 顶面）
      const topX = px;
      const topY = py;
      ctx.fillStyle = o.color;
      ctx.strokeStyle = '#5c371d';
      ctx.lineWidth = 2.4;

      // 墙体连接面
      ctx.beginPath();
      ctx.moveTo(-hw, hd);
      ctx.lineTo(hw, hd);
      ctx.lineTo(topX + hw, topY + hd);
      ctx.lineTo(topX - hw, topY + hd);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 正面窗户
      ctx.fillStyle = '#fef3c7';
      const rows = kind === 'apt' ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const wy = lerp(topY + hd - 6, hd - 6, (r + 0.5) / rows);
        for (let c = -1; c <= 1; c++) {
          ctx.fillRect(lerp(topX, 0, (r + 0.5) / rows) + c * (w * 0.25) - 6, wy - 4, 12, 8);
        }
      }

      // 屋顶面
      ctx.fillStyle = '#fff6dc';
      this.drawRoundRect(ctx, topX - hw, topY - hd, w, d, 8);
      ctx.fill(); ctx.stroke();

      // 屋顶奶蛙招牌徽章
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(topX, topY, o.size * 0.34, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      this.drawMiniFace(ctx, topX, topY, o.size * 0.42);
    }

    // 标志性「摩天大楼奶蛙」：高耸金窗塔楼 + 顶部巨型暖黄梨形奶蛙圆头！
    drawSkyscraperNaiwa(ctx, o, px, py) {
      const w = 78;
      const d = 64;
      const hw = w / 2;
      const hd = d / 2;
      const tx = px * 1.15;
      const ty = py * 1.25;

      // 塔楼基座
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.4;
      this.drawRoundRect(ctx, -hw - 4, -hd - 4, w + 8, d + 8, 8);
      ctx.fill(); ctx.stroke();

      // 高耸金色塔身墙面
      const towerGrad = ctx.createLinearGradient(-hw, ty, hw, hd);
      towerGrad.addColorStop(0, '#fde68a');
      towerGrad.addColorStop(0.6, '#f5c451');
      towerGrad.addColorStop(1, '#d99a26');

      ctx.fillStyle = towerGrad;
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw, hd);
      ctx.lineTo(hw, hd);
      ctx.lineTo(tx + hw, ty + hd);
      ctx.lineTo(tx - hw, ty + hd);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 密集摩天楼窗户网格
      ctx.fillStyle = '#bae6fd';
      for (let r = 0; r < 5; r++) {
        const f = (r + 0.5) / 5;
        const wy = lerp(ty + hd, hd, f);
        const wxBase = lerp(tx, 0, f);
        for (let c = -2; c <= 2; c++) {
          ctx.fillRect(wxBase + c * 13 - 4, wy - 4, 8, 8);
        }
      }

      // 塔顶平台
      ctx.fillStyle = '#fff6dc';
      this.drawRoundRect(ctx, tx - hw, ty - hd, w, d, 10);
      ctx.fill(); ctx.stroke();

      // 标志性摩天楼顶巨型暖黄梨形奶蛙圆顶头！
      ctx.save();
      ctx.translate(tx, ty - 10);
      ctx.beginPath();
      ctx.moveTo(-28, 16);
      ctx.bezierCurveTo(-28, -22, -16, -42, 0, -42);
      ctx.bezierCurveTo(16, -42, 28, -22, 28, 16);
      ctx.closePath();
      ctx.fillStyle = '#ffd43b';
      ctx.fill();
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      this.drawMiniFace(ctx, 0, -10, 26);
      ctx.restore();
    }

    drawParticlesAndPopups(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.save();
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < this.popups.length; i++) {
        const pp = this.popups[i];
        const a = clamp(pp.life / pp.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '900 ' + Math.round(18 * pp.scale) + 'px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(30, 10, 56, 0.85)';
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }
    }

    drawVirtualJoystick(ctx) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.joy.ox, this.joy.oy, 54, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(38, 16, 66, 0.36)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(this.joy.x, this.joy.y, 24, 0, Math.PI * 2);
      const kg = ctx.createRadialGradient(this.joy.x - 5, this.joy.y - 5, 4, this.joy.x, this.joy.y, 24);
      kg.addColorStop(0, '#fff6dc');
      kg.addColorStop(1, '#ffd43b');
      ctx.fillStyle = kg;
      ctx.fill();
      ctx.strokeStyle = '#7a4608';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    drawRespawnOverlay(ctx) {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 6, 36, 0.52)';
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.font = '900 28px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('🌀 正在重新凝聚黑洞... ' + this.player.respawnTimer.toFixed(1) + 's', this.vw / 2, this.vh / 2);
      ctx.restore();
    }

    drawRoundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    global.__naiwaBlackHole = new NaiwaBlackHoleGame();
  });
})(window);
