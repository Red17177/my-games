(function () {
  'use strict';

  const GAME_ID = 'naiwa-gate-rush';

  // ==================== DOM 引用 ====================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const dom = {
    hud: document.getElementById('hud'),
    hudScore: document.getElementById('hudScore'),
    hudStage: document.getElementById('hudStage'),
    hudSquad: document.getElementById('hudSquad'),
    hudWeapon: document.getElementById('hudWeapon'),
    hudWeaponPill: document.getElementById('hudWeaponPill'),
    progressWrap: document.getElementById('progressWrap'),
    progressFill: document.getElementById('progressFill'),
    progressMarker: document.getElementById('progressMarker'),
    bossBarWrap: document.getElementById('bossBarWrap'),
    bossName: document.getElementById('bossName'),
    bossHpText: document.getElementById('bossHpText'),
    bossHpFill: document.getElementById('bossHpFill'),
    centerBanner: document.getElementById('centerBanner'),
    bannerTitle: document.getElementById('bannerTitle'),
    bannerSub: document.getElementById('bannerSub'),
    startOverlay: document.getElementById('startOverlay'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    gameOverOverlay: document.getElementById('gameOverOverlay'),
    btnStartGame: document.getElementById('btnStartGame'),
    btnStartBoard: document.getElementById('btnStartBoard'),
    btnStartMute: document.getElementById('btnStartMute'),
    btnHudBoard: document.getElementById('btnHudBoard'),
    btnHudMute: document.getElementById('btnHudMute'),
    btnHudPause: document.getElementById('btnHudPause'),
    btnResume: document.getElementById('btnResume'),
    btnPauseRestart: document.getElementById('btnPauseRestart'),
    btnPauseBoard: document.getElementById('btnPauseBoard'),
    btnRestart: document.getElementById('btnRestart'),
    btnOverBoard: document.getElementById('btnOverBoard'),
    resultBadge: document.getElementById('resultBadge'),
    finalScore: document.getElementById('finalScore'),
    finalStage: document.getElementById('finalStage'),
    finalMaxSquad: document.getElementById('finalMaxSquad'),
    finalBosses: document.getElementById('finalBosses'),
    coinIconSlot: document.getElementById('coinIconSlot'),
    coinEarned: document.getElementById('coinEarned'),
    coinBalanceNote: document.getElementById('coinBalanceNote')
  };

  // ==================== Web Audio 音效合成器 ====================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastShotAt = 0;
      this.lastHitAt = 0;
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
      const icon = this.muted ? '🔇' : '🔊';
      if (dom.btnStartMute) dom.btnStartMute.textContent = icon;
      if (dom.btnHudMute) dom.btnHudMute.textContent = icon;
      return this.muted;
    }

    playTone(freq, endFreq, dur, type, vol, delay = 0) {
      const c = this.ensure();
      if (!c) return;
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playNoise(dur, vol, filterFreq = 900, delay = 0) {
      const c = this.ensure();
      if (!c) return;
      const t = c.currentTime + delay;
      const bufSize = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, t);
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(t);
    }

    shoot(weapon) {
      const now = performance.now();
      const minGap = weapon === 'gatling' ? 72 : weapon === 'laser' ? 105 : 130;
      if (now - this.lastShotAt < minGap) return;
      this.lastShotAt = now;
      if (weapon === 'laser') {
        this.playTone(980, 420, 0.09, 'sawtooth', 0.045);
      } else if (weapon === 'shotgun') {
        this.playNoise(0.09, 0.08, 1200);
        this.playTone(220, 90, 0.08, 'square', 0.04);
      } else if (weapon === 'rocket') {
        this.playTone(300, 140, 0.14, 'sawtooth', 0.05);
        this.playNoise(0.11, 0.05, 800);
      } else {
        this.playTone(340 + Math.random() * 50, 130, 0.045, 'square', 0.032);
      }
    }

    hitBarrel() {
      const now = performance.now();
      if (now - this.lastHitAt < 45) return;
      this.lastHitAt = now;
      this.playTone(190 + Math.random() * 40, 110, 0.04, 'triangle', 0.045);
    }

    breakBarrel() {
      this.playNoise(0.16, 0.12, 1100);
      this.playTone(260, 520, 0.1, 'triangle', 0.07);
    }

    blueGate() {
      this.playTone(523.25, 659.25, 0.11, 'triangle', 0.09, 0);
      this.playTone(659.25, 783.99, 0.12, 'triangle', 0.09, 0.06);
      this.playTone(783.99, 1046.5, 0.16, 'sine', 0.1, 0.12);
    }

    redGate() {
      this.playTone(230, 115, 0.22, 'sawtooth', 0.09, 0);
      this.playTone(170, 90, 0.22, 'square', 0.06, 0.05);
    }

    gateFlipBlue() {
      this.playTone(440, 880, 0.14, 'sine', 0.09);
    }

    weaponUpgrade() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => this.playTone(n, n * 1.04, 0.13, 'triangle', 0.085, i * 0.055));
    }

    evolution() {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => this.playTone(n, n * 1.02, 0.18, 'sawtooth', 0.06, i * 0.06));
    }

    bossAppear() {
      this.playTone(120, 62, 0.55, 'sawtooth', 0.12, 0);
      this.playNoise(0.45, 0.1, 420, 0.08);
    }

    explosion() {
      this.playNoise(0.32, 0.16, 650);
      this.playTone(140, 42, 0.28, 'sawtooth', 0.1);
    }

    bossDefeat() {
      this.playNoise(0.55, 0.18, 900, 0);
      this.playTone(160, 45, 0.45, 'sawtooth', 0.12, 0);
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        this.playTone(n, n, 0.22, 'triangle', 0.095, 0.18 + i * 0.08);
      });
    }

    gameOver() {
      [392, 349.23, 311.13, 261.63].forEach((n, i) => {
        this.playTone(n, n * 0.94, 0.22, 'triangle', 0.09, i * 0.13);
      });
    }
  }

  const sfx = new SoundFX();

  // ==================== 武器配置 ====================
  const WEAPONS = {
    gatling: {
      id: 'gatling',
      name: '加特林',
      short: '加特林',
      color: '#ffd43b',
      fireRate: 0.13,
      damage: 1.0,
      speed: 145
    },
    shotgun: {
      id: 'shotgun',
      name: '爆裂散弹',
      short: '散弹',
      color: '#ff922b',
      fireRate: 0.26,
      damage: 0.95,
      speed: 128
    },
    laser: {
      id: 'laser',
      name: '双管激光',
      short: '激光',
      color: '#00e5ff',
      fireRate: 0.17,
      damage: 1.65,
      speed: 210
    },
    rocket: {
      id: 'rocket',
      name: '追踪火箭',
      short: '火箭',
      color: '#ff5252',
      fireRate: 0.34,
      damage: 3.4,
      speed: 112
    }
  };

  // ==================== 透视与视口状态 ====================
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // 透视投影：wx ∈ [-1, 1] 桥面左右，wz ∈ [0, 105] 深度，wy 高度
  function project(wx, wz, wy = 0) {
    const camDist = 28;
    const dz = Math.max(4, wz + camDist);
    const scale = camDist / dz;
    const horizonY = viewH * 0.33;
    const playerY = viewH * 0.81;
    const halfBridgeW = Math.min(viewW * 0.42, viewH * 0.72);
    const sx = viewW * 0.5 + wx * halfBridgeW * scale;
    const sy = horizonY + (playerY - horizonY) * scale - wy * scale * (viewH * 0.42);
    return { sx, sy, scale, halfBridgeW };
  }

  // ==================== 游戏主状态 ====================
  const state = {
    mode: 'start', // 'start' | 'playing' | 'paused' | 'gameover'
    phase: 'bridge', // 'bridge' | 'boss' | 'stageClear'
    score: 0,
    stage: 1,
    bossesDefeated: 0,
    squadCount: 8,
    maxSquad: 8,
    mechaUnlocked: false,
    squadX: 0,
    targetX: 0,
    walkTime: 0,
    bridgeScroll: 0,
    stageDist: 0,
    stageLength: 1000,
    speed: 32,
    weaponId: 'gatling',
    weaponLevel: 1,
    weaponTimer: 0,
    rapidTimer: 0,
    fireCooldown: 0,
    mechaFireCooldown: 0,
    nextWaveZ: 0,
    waveIndex: 0,
    stageClearTimer: 0,
    shakeTime: 0,
    shakeMag: 0,
    hitFlash: 0,
    bannerTimer: 0,
    gates: [],
    barrels: [],
    bullets: [],
    particles: [],
    floatTexts: [],
    hazards: [],
    boss: null,
    clouds: [],
    islands: []
  };

  // 初始化装饰云朵与浮空岛
  function initScenery() {
    state.clouds = [];
    for (let i = 0; i < 8; i++) {
      state.clouds.push({
        x: Math.random() * 1.4 - 0.2,
        y: 0.06 + Math.random() * 0.22,
        r: 42 + Math.random() * 54,
        speed: 0.004 + Math.random() * 0.008
      });
    }
    state.islands = [
      { side: -1, z: 25, offset: 1.55, size: 1.0, bob: 0.4 },
      { side: 1, z: 48, offset: 1.62, size: 1.15, bob: 1.9 },
      { side: -1, z: 76, offset: 1.78, size: 0.88, bob: 3.1 },
      { side: 1, z: 92, offset: 1.72, size: 0.92, bob: 4.5 }
    ];
  }
  initScenery();

  // ==================== 输入控制（防卡键） ====================
  const keys = { left: false, right: false };
  const drag = { active: false, pointerId: null, lastClientX: 0 };

  function clearInputs() {
    keys.left = false;
    keys.right = false;
    drag.active = false;
    drag.pointerId = null;
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      keys.left = true;
      e.preventDefault();
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      keys.right = true;
      e.preventDefault();
    } else if (code === 'KeyP' || code === 'Escape') {
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    } else if (code === 'KeyM') {
      sfx.toggleMute();
    } else if ((code === 'Space' || code === 'Enter') && (state.mode === 'start' || state.mode === 'gameover')) {
      e.preventDefault();
      startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    sfx.ensure();
    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.lastClientX = e.clientX;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag.active || state.mode !== 'playing') return;
    if (drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.lastClientX;
    drag.lastClientX = e.clientX;
    const halfBridgeW = Math.min(viewW * 0.42, viewH * 0.72);
    const sensitivity = 1.25 / Math.max(120, halfBridgeW);
    state.targetX = clamp(state.targetX + dx * sensitivity, -0.78, 0.78);
  });

  function endPointerDrag(e) {
    if (drag.pointerId !== null && e && e.pointerId !== drag.pointerId) return;
    drag.active = false;
    drag.pointerId = null;
  }

  canvas.addEventListener('pointerup', endPointerDrag);
  canvas.addEventListener('pointercancel', endPointerDrag);

  window.addEventListener('blur', () => {
    clearInputs();
    if (state.mode === 'playing') pauseGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInputs();
      if (state.mode === 'playing') pauseGame();
    }
  });

  // ==================== 辅助函数 ====================
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }

  function randInt(a, b) {
    return Math.floor(randRange(a, b + 1));
  }

  function addShake(mag, time = 0.16) {
    state.shakeMag = Math.max(state.shakeMag, mag);
    state.shakeTime = Math.max(state.shakeTime, time);
  }

  function showBanner(title, sub, isBoss = false, dur = 2.0) {
    dom.bannerTitle.textContent = title;
    dom.bannerSub.textContent = sub || '';
    dom.centerBanner.classList.remove('hidden', 'boss-alert');
    if (isBoss) dom.centerBanner.classList.add('boss-alert');
    state.bannerTimer = dur;
  }

  function spawnFloatText(wx, wz, wy, text, color = '#ffffff', size = 20) {
    state.floatTexts.push({
      wx, wz, wy,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95
    });
  }

  function spawnParticles(wx, wz, wy, count, color, speed = 1.6, size = 5) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.95) * speed;
      state.particles.push({
        wx,
        wz: wz + (Math.random() - 0.5) * 2,
        wy: wy + Math.random() * 0.08,
        vx: Math.cos(ang) * spd * 0.45,
        vy: 0.35 + Math.random() * 0.85,
        vz: Math.sin(ang) * spd * 5,
        color,
        size: size * (0.65 + Math.random() * 0.7),
        life: 0.38 + Math.random() * 0.35,
        maxLife: 0.73
      });
    }
  }

  function getMechaCount(squadCount) {
    if (squadCount < 25) return 0;
    if (squadCount < 45) return 1;
    if (squadCount < 65) return 2;
    if (squadCount < 90) return 3;
    if (squadCount < 120) return 4;
    return 5;
  }

  function updateSquadCount(newCount, wx, wz, labelOverride) {
    const prev = state.squadCount;
    const clamped = Math.max(0, Math.min(260, Math.round(newCount)));
    state.squadCount = clamped;
    if (clamped > state.maxSquad) state.maxSquad = clamped;

    const delta = clamped - prev;
    if (labelOverride) {
      spawnFloatText(wx, wz, 0.24, labelOverride, delta >= 0 ? '#7ef9ff' : '#ff6b6b', 24);
    } else if (delta !== 0) {
      spawnFloatText(
        wx, wz, 0.24,
        delta > 0 ? `+${delta} 奶蛙!` : `${delta} 奶蛙`,
        delta > 0 ? '#7ef9ff' : '#ff6b6b',
        23
      );
    }

    // 首次满编进化演出
    if (prev < 25 && clamped >= 25) {
      state.mechaUnlocked = true;
      sfx.evolution();
      showBanner('🤖 满编进化！', '双管激光机甲奶蛙加入先头部队！', false, 2.2);
      spawnParticles(state.squadX, 2, 0.15, 24, '#00e5ff', 2.4, 7);
    }

    if (clamped <= 0 && state.mode === 'playing') {
      triggerGameOver();
    }
  }

  // ==================== 关卡与波次生成 ====================
  function setupStage(stageNum) {
    state.stage = stageNum;
    state.phase = 'bridge';
    state.stageDist = 0;
    state.stageLength = 960 + (stageNum - 1) * 140;
    state.speed = 31 + Math.min(18, (stageNum - 1) * 2.2);
    state.gates = [];
    state.barrels = [];
    state.hazards = [];
    state.boss = null;
    state.waveIndex = 0;
    state.nextWaveZ = 95;

    dom.progressWrap.classList.remove('hidden');
    dom.bossBarWrap.classList.add('hidden');

    // 预生成前方 2 波
    spawnWave(58);
    spawnWave(94);

    if (stageNum > 1) {
      showBanner(`🔥 第 ${stageNum} 关 · 冲锋！`, '敌方木桶与熔岩 Boss 全面强化！', false, 1.9);
    }
  }

  function makeGateOption(isPositive, stage, allowShootable, forceShootable) {
    if (isPositive) {
      const r = Math.random();
      if (r < 0.24 && state.squadCount < 110) {
        return { kind: 'mul', val: 2, positive: true, shootable: false, hits: 0, hitsPerStep: 5 };
      }
      if (r < 0.40) {
        return { kind: 'rapid', val: 4 + stage, positive: true, shootable: false, hits: 0, hitsPerStep: 5 };
      }
      const addVal = randInt(4 + stage, 9 + stage * 2);
      return { kind: 'add', val: addVal, positive: true, shootable: true, hits: 0, hitsPerStep: 6 };
    } else {
      const r = Math.random();
      if (!forceShootable && r < 0.28 && stage >= 2) {
        return { kind: 'div', val: 2, positive: false, shootable: false, hits: 0, hitsPerStep: 6 };
      }
      const subVal = forceShootable
        ? -randInt(4 + stage, 8 + stage * 2)
        : -randInt(5 + stage * 2, 11 + stage * 3);
      return {
        kind: 'add',
        val: subVal,
        positive: false,
        shootable: forceShootable ? true : allowShootable,
        hits: 0,
        hitsPerStep: Math.max(3, 5 - Math.floor(stage / 3))
      };
    }
  }

  function spawnWave(zPos) {
    state.waveIndex += 1;
    const s = state.stage;

    // 1. 生成一对蓝红数学门
    const pairId = 'g_' + Date.now() + '_' + Math.random();
    const leftPos = Math.random() < 0.5;
    // 偶尔双红门（严格保证两扇都可射击翻蓝，杜绝无解双 ÷2）或双蓝门（策略抉择 +N vs ×2）
    const roll = Math.random();
    let leftGateOpt, rightGateOpt;
    if (roll < 0.14 && s >= 2) {
      leftGateOpt = makeGateOption(false, s, true, true);
      rightGateOpt = makeGateOption(false, s, true, true);
    } else if (roll < 0.28) {
      leftGateOpt = makeGateOption(true, s, true, false);
      rightGateOpt = makeGateOption(true, s, true, false);
    } else {
      leftGateOpt = makeGateOption(leftPos, s, true, false);
      rightGateOpt = makeGateOption(!leftPos, s, true, false);
    }

    state.gates.push({
      pairId,
      triggered: false,
      side: 'left',
      xMin: -0.94,
      xMax: -0.04,
      cx: -0.49,
      z: zPos,
      flash: 0,
      ...leftGateOpt
    });

    state.gates.push({
      pairId,
      triggered: false,
      side: 'right',
      xMin: 0.04,
      xMax: 0.94,
      cx: 0.49,
      z: zPos,
      flash: 0,
      ...rightGateOpt
    });

    // 2. 在门前后生成数字木桶怪（含武器升级木桶）
    const barrelZ = zPos - 17;
    if (barrelZ > 30) {
      const count = randInt(2, 3);
      const lanes = [-0.62, 0, 0.62];
      // 打乱车道
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }
      const weaponTypes = ['shotgun', 'laser', 'rocket'];
      const hasWeaponBarrel = state.waveIndex % 2 === 1 || Math.random() < 0.48;

      for (let i = 0; i < count; i++) {
        const isWeapon = hasWeaponBarrel && i === 0;
        const squadAdj = Math.floor(state.squadCount * 0.45);
        const baseHp = Math.round((16 + s * 12 + state.waveIndex * 5 + squadAdj) * (isWeapon ? 1.3 : 0.92));
        const hp = Math.max(12, Math.round(baseHp * randRange(0.88, 1.22)));
        state.barrels.push({
          wx: lanes[i] + randRange(-0.06, 0.06),
          z: barrelZ + randRange(-3, 3),
          hp,
          maxHp: hp,
          radius: 0.21,
          hitFlash: 0,
          recoil: 0,
          rewardWeapon: isWeapon ? weaponTypes[Math.floor(Math.random() * weaponTypes.length)] : null
        });
      }
    }
  }

  function spawnBoss() {
    state.phase = 'boss';
    state.gates = [];
    state.barrels = [];
    state.hazards = [];

    const s = state.stage;
    const bossHp = Math.round(960 * Math.pow(1.52, s - 1) + (s - 1) * 320);
    state.boss = {
      wx: 0,
      z: 84,
      hp: bossHp,
      maxHp: bossHp,
      hitFlash: 0,
      attackTimer: 1.8,
      slamAnim: 0,
      walkPhase: 0,
      enrageTick: 0
    };

    dom.progressWrap.classList.add('hidden');
    dom.bossBarWrap.classList.remove('hidden');
    dom.bossName.textContent = `Lv.${s} 巨型熔岩奶蛙 BOSS`;
    updateBossBar();

    sfx.bossAppear();
    addShake(8, 0.4);
    showBanner(`🌋 第 ${s} 关 BOSS 降临！`, '全军集火扫射 · 左右走位躲避熔岩攻击！', true, 2.3);
  }

  function updateBossBar() {
    if (!state.boss) return;
    const pct = clamp((state.boss.hp / state.boss.maxHp) * 100, 0, 100);
    dom.bossHpFill.style.width = pct.toFixed(1) + '%';
    dom.bossHpText.textContent = `${Math.max(0, Math.ceil(state.boss.hp)).toLocaleString()} / ${state.boss.maxHp.toLocaleString()}`;
  }

  // ==================== 武器与射击系统 ====================
  function grantWeapon(weaponId) {
    if (state.weaponId === weaponId) {
      state.weaponLevel = Math.min(3, state.weaponLevel + 1);
    } else {
      state.weaponId = weaponId;
      state.weaponLevel = Math.max(1, state.weaponLevel);
    }
    state.weaponTimer = 14.5;
    sfx.weaponUpgrade();
    const w = WEAPONS[weaponId];
    spawnFloatText(state.squadX, 4, 0.34, `🔫 ${w.name} Lv.${state.weaponLevel}!`, w.color, 24);
  }

  function fireSquadVolley() {
    const w = WEAPONS[state.weaponId] || WEAPONS.gatling;
    const count = state.squadCount;
    // 有效火力随兵力非线性平滑增长（保证小队爽感且不崩数值）
    const activeShooters = Math.min(12, Math.max(2, Math.ceil(Math.sqrt(count) * 1.35)));
    const dmgScale = (1 + (state.weaponLevel - 1) * 0.30) * (1 + Math.min(0.45, Math.max(0, count - 30) * 0.005));
    const dmgPerBullet = w.damage * dmgScale * (count / activeShooters) * 0.46;

    const spreadW = Math.min(0.46, 0.1 + Math.sqrt(count) * 0.045);

    if (w.id === 'shotgun') {
      const pellets = 3 + state.weaponLevel;
      const emitters = Math.min(4, Math.max(1, Math.floor(activeShooters / 2)));
      for (let e = 0; e < emitters; e++) {
        const ox = state.squadX + (emitters === 1 ? 0 : ((e / (emitters - 1)) - 0.5) * spreadW);
        for (let p = 0; p < pellets; p++) {
          const frac = (p / (pellets - 1)) - 0.5;
          state.bullets.push({
            wx: ox,
            wz: 2.5,
            vx: frac * 0.72,
            vz: w.speed,
            dmg: dmgPerBullet * 0.65,
            type: 'shotgun',
            color: '#ffae33',
            radius: 0.075,
            pierce: 0,
            hitIds: null
          });
        }
      }
    } else if (w.id === 'laser') {
      const beams = Math.min(6, Math.max(2, Math.floor(activeShooters * 0.65)));
      for (let i = 0; i < beams; i++) {
        const ox = state.squadX + ((i / (beams - 1)) - 0.5) * spreadW;
        state.bullets.push({
          wx: ox,
          wz: 3,
          vx: 0,
          vz: w.speed,
          dmg: dmgPerBullet * 1.15,
          type: 'laser',
          color: '#00e5ff',
          radius: 0.09,
          pierce: 2,
          hitIds: new Set()
        });
      }
    } else if (w.id === 'rocket') {
      const rockets = Math.min(3, Math.max(1, Math.floor(activeShooters / 3)));
      for (let i = 0; i < rockets; i++) {
        const ox = state.squadX + (rockets === 1 ? 0 : ((i / (rockets - 1)) - 0.5) * spreadW);
        state.bullets.push({
          wx: ox,
          wz: 3,
          vx: 0,
          vz: w.speed,
          dmg: dmgPerBullet * 2.25,
          type: 'rocket',
          color: '#ff5252',
          radius: 0.12,
          pierce: 0,
          aoe: 0.42
        });
      }
    } else {
      // 加特林
      for (let i = 0; i < activeShooters; i++) {
        const frac = activeShooters === 1 ? 0 : (i / (activeShooters - 1)) - 0.5;
        const ox = state.squadX + frac * spreadW + (Math.random() - 0.5) * 0.04;
        state.bullets.push({
          wx: ox,
          wz: 2 + Math.random() * 2.5,
          vx: (Math.random() - 0.5) * 0.06,
          vz: w.speed,
          dmg: dmgPerBullet,
          type: 'gatling',
          color: '#ffe066',
          radius: 0.065,
          pierce: 0
        });
      }
    }

    sfx.shoot(w.id);
  }

  function fireMechaLasers() {
    const mechas = getMechaCount(state.squadCount);
    if (mechas <= 0) return;
    const spacing = 0.19;
    const baseDmg = 3.2 + state.stage * 0.8 + state.squadCount * 0.045;
    for (let i = 0; i < mechas; i++) {
      const mx = state.squadX + (i - (mechas - 1) * 0.5) * spacing;
      // 双管齐发
      [-0.045, 0.045].forEach((offset) => {
        state.bullets.push({
          wx: mx + offset,
          wz: 4.5,
          vx: 0,
          vz: 225,
          dmg: baseDmg,
          type: 'mechaLaser',
          color: '#5cf2ff',
          radius: 0.08,
          pierce: 2,
          hitIds: new Set()
        });
      });
    }
  }

  // ==================== 游戏流程控制 ====================
  function startGame() {
    sfx.ensure();
    clearInputs();
    state.mode = 'playing';
    state.score = 0;
    state.stage = 1;
    state.bossesDefeated = 0;
    state.squadCount = 8;
    state.maxSquad = 8;
    state.mechaUnlocked = false;
    state.squadX = 0;
    state.targetX = 0;
    state.walkTime = 0;
    state.bridgeScroll = 0;
    state.weaponId = 'gatling';
    state.weaponLevel = 1;
    state.weaponTimer = 0;
    state.rapidTimer = 0;
    state.fireCooldown = 0.1;
    state.mechaFireCooldown = 0.3;
    state.bullets = [];
    state.particles = [];
    state.floatTexts = [];
    state.hazards = [];
    state.shakeTime = 0;
    state.hitFlash = 0;
    state.bannerTimer = 0;

    setupStage(1);
    dom.startOverlay.classList.add('hidden');
    dom.pauseOverlay.classList.add('hidden');
    dom.gameOverOverlay.classList.add('hidden');
    dom.centerBanner.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    updateHud();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    clearInputs();
    dom.pauseOverlay.classList.remove('hidden');
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    dom.pauseOverlay.classList.add('hidden');
  }

  function openLeaderboard() {
    if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
      window.PlayroomStore.openModal(GAME_ID);
    }
  }

  function triggerGameOver() {
    state.mode = 'gameover';
    clearInputs();
    sfx.gameOver();
    dom.hud.classList.add('hidden');
    dom.centerBanner.classList.add('hidden');

    const finalScore = Math.max(0, Math.round(state.score));
    const meta = {
      stage: state.stage,
      maxSquad: state.maxSquad,
      bosses: state.bossesDefeated
    };

    let res = null;
    if (window.PlayroomStore) {
      if (typeof window.PlayroomStore.recordScore === 'function') {
        res = window.PlayroomStore.recordScore(GAME_ID, finalScore, meta);
      } else if (typeof window.PlayroomStore.submitScore === 'function') {
        res = window.PlayroomStore.submitScore(GAME_ID, finalScore, meta);
      }
    }

    let earned = 0;
    let balance = window.PlayroomStore && typeof window.PlayroomStore.getBalance === 'function'
      ? Math.max(0, Math.floor(window.PlayroomStore.getBalance() || 0))
      : 0;
    let reason = '';

    if (res && res.coins) {
      earned = Math.max(0, Math.floor(res.coins.earned || 0));
      if (typeof res.coins.balance === 'number') {
        balance = Math.max(0, Math.floor(res.coins.balance));
      }
      reason = res.coins.reason || '';
    }

    // 填充结算面板与奶盖币横幅
    dom.finalScore.textContent = finalScore.toLocaleString();
    dom.finalStage.textContent = `第 ${state.stage} 关`;
    dom.finalMaxSquad.textContent = `${state.maxSquad} 只`;
    dom.finalBosses.textContent = `${state.bossesDefeated} 只`;

    if (finalScore >= 25000) {
      dom.resultBadge.textContent = '👑 传说奶蛙指挥官 · 大桥战神';
    } else if (finalScore >= 8000) {
      dom.resultBadge.textContent = '🔥 精英奶蛙小队 · 战果辉煌';
    } else {
      dom.resultBadge.textContent = '全军覆没 · 再接再厉';
    }

    if (window.PlayroomStore && typeof window.PlayroomStore.getNaigaiIconSvg === 'function') {
      dom.coinIconSlot.innerHTML = window.PlayroomStore.getNaigaiIconSvg(20);
    } else {
      dom.coinIconSlot.textContent = '🪙';
    }

    const fmtCoins = (n) => (window.PlayroomStore && typeof window.PlayroomStore.formatCoins === 'function')
      ? window.PlayroomStore.formatCoins(n)
      : n.toLocaleString();

    dom.coinEarned.textContent = `+${fmtCoins(earned)}`;
    let balText = `当前余额 ${fmtCoins(balance)} 奶盖`;
    if (earned === 0) {
      if (reason === 'cooldown') balText += '（结算冷却中）';
      else if (reason === 'daily_cap' || reason === 'game_daily_cap') balText += '（今日已达上限）';
      else if (reason === 'below_min_score') balText += '（未达起算分）';
    }
    dom.coinBalanceNote.textContent = balText;

    dom.gameOverOverlay.classList.remove('hidden');
  }

  function updateHud() {
    dom.hudScore.textContent = Math.floor(state.score).toLocaleString();
    dom.hudStage.textContent = `第 ${state.stage} 关`;
    dom.hudSquad.textContent = String(state.squadCount);

    const w = WEAPONS[state.weaponId] || WEAPONS.gatling;
    let wLabel = w.short;
    if (state.weaponId !== 'gatling') {
      wLabel += ` Lv.${state.weaponLevel} (${Math.ceil(state.weaponTimer)}s)`;
    } else if (state.rapidTimer > 0) {
      wLabel += ` ⚡(${Math.ceil(state.rapidTimer)}s)`;
    }
    dom.hudWeapon.textContent = wLabel;
    dom.hudWeaponPill.style.borderColor = w.color;

    if (state.phase === 'bridge') {
      const pct = clamp((state.stageDist / state.stageLength) * 100, 0, 100);
      dom.progressFill.style.width = pct.toFixed(1) + '%';
      dom.progressMarker.style.left = pct.toFixed(1) + '%';
    }
  }

  // ==================== 核心更新逻辑 ====================
  function update(dt) {
    // 装饰云朵始终缓慢飘动
    for (const c of state.clouds) {
      c.x += c.speed * dt;
      if (c.x > 1.25) c.x = -0.25;
    }

    if (state.mode !== 'playing') {
      // 首页背景缓慢展示滚动大桥
      if (state.mode === 'start') {
        state.walkTime += dt * 4.5;
        state.bridgeScroll = (state.bridgeScroll + dt * 22) % 1000;
      }
      return;
    }

    state.walkTime += dt * 9.5;

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shakeMag = 0;
    }
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt * 3.5);
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) dom.centerBanner.classList.add('hidden');
    }

    // 武器与射速计时
    if (state.weaponTimer > 0) {
      state.weaponTimer -= dt;
      if (state.weaponTimer <= 0) {
        state.weaponId = 'gatling';
        state.weaponLevel = 1;
      }
    }
    if (state.rapidTimer > 0) {
      state.rapidTimer = Math.max(0, state.rapidTimer - dt);
    }

    // 玩家左右移动（键盘 + 拖拽平滑跟随）
    const keyMoveSpeed = 1.65;
    if (keys.left) state.targetX -= keyMoveSpeed * dt;
    if (keys.right) state.targetX += keyMoveSpeed * dt;
    state.targetX = clamp(state.targetX, -0.78, 0.78);
    state.squadX += (state.targetX - state.squadX) * Math.min(1, dt * 16);

    // 过关过渡阶段
    if (state.phase === 'stageClear') {
      state.bridgeScroll = (state.bridgeScroll + state.speed * 1.45 * dt) % 1000;
      state.stageClearTimer -= dt;
      updateParticlesAndTexts(dt);
      if (state.stageClearTimer <= 0) {
        setupStage(state.stage + 1);
      }
      updateHud();
      return;
    }

    // 自动扫射
    const w = WEAPONS[state.weaponId] || WEAPONS.gatling;
    const rapidMul = state.rapidTimer > 0 ? 0.68 : 1.0;
    state.fireCooldown -= dt;
    if (state.fireCooldown <= 0) {
      fireSquadVolley();
      state.fireCooldown = w.fireRate * rapidMul;
    }

    // 双管激光机甲奶蛙独立齐射
    if (getMechaCount(state.squadCount) > 0) {
      state.mechaFireCooldown -= dt;
      if (state.mechaFireCooldown <= 0) {
        fireMechaLasers();
        state.mechaFireCooldown = 0.42 * rapidMul;
      }
    }

    // 大桥推进阶段
    if (state.phase === 'bridge') {
      const moveZ = state.speed * dt;
      state.bridgeScroll = (state.bridgeScroll + moveZ) % 1000;
      state.stageDist += moveZ;
      state.score += dt * 12;

      // 波次生成
      state.nextWaveZ -= moveZ;
      if (state.nextWaveZ <= 0 && state.stageDist < state.stageLength - 135) {
        spawnWave(98);
        state.nextWaveZ = Math.max(28, 36 - state.stage * 0.9);
      }

      // 更新数学门
      updateGates(dt, moveZ);

      // 更新数字木桶
      updateBarrels(dt, moveZ);

      // 到达关底 -> Boss 战！
      if (state.stageDist >= state.stageLength && state.gates.length === 0 && state.barrels.length === 0) {
        spawnBoss();
      }
    } else if (state.phase === 'boss') {
      // Boss 战期间桥面慢速微动增强张力
      state.bridgeScroll = (state.bridgeScroll + 7 * dt) % 1000;
      updateBoss(dt);
      updateHazards(dt);
    }

    // 更新子弹与碰撞
    updateBullets(dt);

    // 更新粒子与飘字
    updateParticlesAndTexts(dt);

    updateHud();
  }

  function updateGates(dt, moveZ) {
    const triggeredPairs = new Set();

    for (let i = state.gates.length - 1; i >= 0; i--) {
      const g = state.gates[i];
      g.z -= moveZ;
      if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 5);

      if (!g.triggered && !triggeredPairs.has(g.pairId) && g.z <= 2.5 && g.z >= -4) {
        // 左右门内侧以 x=0 为严格分界，杜绝正中穿行时同帧双触发
        const hitMin = g.side === 'right' ? 0 : g.xMin - 0.06;
        const hitMax = g.side === 'left' ? 0 : g.xMax + 0.06;
        if (state.squadX >= hitMin && state.squadX <= hitMax) {
          triggeredPairs.add(g.pairId);
          applyGateEffect(g);
        }
      }

      if (g.z < -8) {
        state.gates.splice(i, 1);
      }
    }

    if (triggeredPairs.size > 0) {
      for (const g of state.gates) {
        if (triggeredPairs.has(g.pairId)) {
          g.triggered = true;
        }
      }
    }
  }

  function applyGateEffect(g) {
    const prev = state.squadCount;
    let next = prev;
    let label = '';

    if (g.kind === 'mul') {
      next = prev * g.val;
      label = `×${g.val} 奶蛙暴增!`;
      state.score += 220 + Math.min(260, (next - prev) * 6);
      sfx.blueGate();
      spawnParticles(g.cx, 3, 0.25, 20, '#48c6ff', 2.2, 6);
    } else if (g.kind === 'div') {
      next = Math.floor(prev / g.val);
      label = `÷${g.val} 损失惨重!`;
      sfx.redGate();
      addShake(6, 0.2);
      state.hitFlash = 0.7;
      spawnParticles(g.cx, 3, 0.25, 16, '#ff5252', 2.0, 6);
    } else if (g.kind === 'rapid') {
      next = prev + g.val;
      state.rapidTimer = Math.max(state.rapidTimer, 9.0);
      label = `⚡ 射速飙升 +${g.val}!`;
      state.score += 180;
      sfx.blueGate();
      spawnParticles(g.cx, 3, 0.25, 18, '#ffd43b', 2.0, 6);
    } else {
      // add (+N or -N)
      next = prev + g.val;
      if (g.val >= 0) {
        label = `+${g.val} 奶蛙!`;
        state.score += 150 + Math.min(180, g.val * 7);
        sfx.blueGate();
        spawnParticles(g.cx, 3, 0.25, 16, '#48c6ff', 1.8, 5.5);
      } else {
        label = `${g.val} 奶蛙!`;
        sfx.redGate();
        addShake(5, 0.16);
        state.hitFlash = 0.55;
        spawnParticles(g.cx, 3, 0.25, 14, '#ff5252', 1.8, 5.5);
      }
    }

    updateSquadCount(next, state.squadX, 3, label);
  }

  function updateBarrels(dt, moveZ) {
    for (let i = state.barrels.length - 1; i >= 0; i--) {
      const b = state.barrels[i];
      b.z -= moveZ;
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 8);
      if (b.recoil > 0) b.recoil = Math.max(0, b.recoil - dt * 6);

      // 撞击玩家奶蛙小队
      if (b.z <= 3.5 && b.z >= -3) {
        const squadHalfW = Math.min(0.42, 0.12 + Math.sqrt(state.squadCount) * 0.035);
        if (Math.abs(b.wx - state.squadX) < b.radius + squadHalfW) {
          const loss = Math.max(2, Math.min(Math.ceil(state.squadCount * 0.45), Math.ceil(b.hp * 0.18)));
          sfx.redGate();
          addShake(6, 0.2);
          state.hitFlash = 0.6;
          spawnParticles(b.wx, 3, 0.14, 16, '#b5743f', 2.0, 6);
          state.barrels.splice(i, 1);
          updateSquadCount(state.squadCount - loss, b.wx, 3, `💥 撞桶 -${loss}`);
          continue;
        }
      }

      if (b.z < -8) {
        state.barrels.splice(i, 1);
      }
    }
  }

  function destroyBarrel(index) {
    const b = state.barrels[index];
    if (!b) return;
    state.barrels.splice(index, 1);
    sfx.breakBarrel();
    addShake(3.2, 0.1);

    const pts = Math.round(55 + state.stage * 15 + b.maxHp * 0.25 + (b.rewardWeapon ? 110 : 0));
    state.score += pts;

    spawnParticles(b.wx, b.z, 0.12, 16, '#b8763e', 2.2, 6);
    spawnParticles(b.wx, b.z, 0.14, 8, '#ffd43b', 1.8, 4.5);
    spawnFloatText(b.wx, b.z, 0.22, `+${pts}`, '#ffe066', 20);

    if (b.rewardWeapon) {
      grantWeapon(b.rewardWeapon);
    }
  }

  function updateBoss(dt) {
    const boss = state.boss;
    if (!boss) return;

    boss.walkPhase += dt * 4.2;
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 8);
    if (boss.slamAnim > 0) boss.slamAnim = Math.max(0, boss.slamAnim - dt * 2.5);

    // Boss 缓慢压境并微幅左右移动
    const advanceSpeed = 2.0 + state.stage * 0.28;
    if (boss.z > 18) {
      boss.z = Math.max(18, boss.z - advanceSpeed * dt);
    } else {
      // 贴脸震击惩罚
      boss.enrageTick += dt;
      if (boss.enrageTick >= 1.15) {
        boss.enrageTick = 0;
        boss.slamAnim = 1;
        const loss = Math.max(4, Math.ceil(state.squadCount * 0.24));
        sfx.explosion();
        addShake(9, 0.28);
        state.hitFlash = 0.8;
        updateSquadCount(state.squadCount - loss, state.squadX, 4, `🌋 熔岩踩踏 -${loss}`);
      }
    }

    boss.wx = Math.sin(boss.walkPhase * 0.45) * 0.28;

    // Boss 周期攻击
    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0 && boss.z > 20) {
      boss.slamAnim = 1;
      const interval = Math.max(1.35, 2.45 - state.stage * 0.14);
      boss.attackTimer = interval;

      if (Math.random() < 0.58) {
        // 攻击 1：熔岩巨石砸落（严格按车道分布，双落石时永远保证至少 1 条完整安全车道）
        const rockCount = state.stage >= 3 ? 2 : 1;
        const rockLanes = [-0.60, 0, 0.60];
        for (let i = rockLanes.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [rockLanes[i], rockLanes[j]] = [rockLanes[j], rockLanes[i]];
        }
        for (let i = 0; i < rockCount; i++) {
          const targetX = rockCount === 1
            ? clamp(state.squadX + randRange(-0.16, 0.16), -0.68, 0.68)
            : clamp(rockLanes[i] + randRange(-0.05, 0.05), -0.68, 0.68);
          state.hazards.push({
            kind: 'boulder',
            wx: targetX,
            wz: 2,
            radius: 0.23,
            timer: 1.25,
            maxTimer: 1.25,
            damage: 3 + state.stage * 2
          });
        }
      } else {
        // 攻击 2：熔岩冲锋波（封锁一条车道）
        const lanes = [-0.62, 0, 0.62];
        // 倾向瞄准玩家所在车道
        let laneX = lanes[Math.floor(Math.random() * lanes.length)];
        if (Math.random() < 0.65) {
          if (state.squadX < -0.25) laneX = -0.62;
          else if (state.squadX > 0.25) laneX = 0.62;
          else laneX = 0;
        }
        state.hazards.push({
          kind: 'wave',
          wx: laneX,
          wz: boss.z - 6,
          halfW: 0.30,
          warnTimer: 0.95,
          speed: 62 + state.stage * 4,
          hit: false,
          damage: 4 + state.stage * 2
        });
      }
    }

    // 肩部持续冒火星
    if (Math.random() < dt * 14) {
      const side = Math.random() < 0.5 ? -0.28 : 0.28;
      spawnParticles(boss.wx + side, boss.z, 0.42, 1, Math.random() < 0.5 ? '#ff6d1f' : '#ffd43b', 0.9, 5);
    }
  }

  function updateHazards(dt) {
    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      if (h.kind === 'boulder') {
        h.timer -= dt;
        if (h.timer <= 0) {
          sfx.explosion();
          addShake(7, 0.22);
          spawnParticles(h.wx, h.wz, 0.1, 22, '#ff5a1f', 2.4, 7);
          spawnParticles(h.wx, h.wz, 0.14, 12, '#ffd43b', 1.8, 5);
          if (Math.abs(state.squadX - h.wx) < h.radius + 0.10) {
            state.hitFlash = 0.65;
            updateSquadCount(state.squadCount - h.damage, state.squadX, 3, `☄️ 熔岩砸中 -${h.damage}`);
          }
          state.hazards.splice(i, 1);
        }
      } else if (h.kind === 'wave') {
        if (h.warnTimer > 0) {
          h.warnTimer -= dt;
        } else {
          h.wz -= h.speed * dt;
          if (!h.hit && h.wz <= 4 && h.wz >= -4) {
            if (Math.abs(state.squadX - h.wx) < h.halfW + 0.12) {
              h.hit = true;
              sfx.redGate();
              addShake(7, 0.2);
              state.hitFlash = 0.65;
              spawnParticles(state.squadX, 2, 0.12, 18, '#ff5a1f', 2.2, 6);
              updateSquadCount(state.squadCount - h.damage, state.squadX, 3, `🔥 火焰波 -${h.damage}`);
            }
          }
          if (h.wz < -10) {
            state.hazards.splice(i, 1);
          }
        }
      }
    }
  }

  function defeatBoss() {
    const boss = state.boss;
    if (!boss) return;

    state.bossesDefeated += 1;
    const bossBonus = 1200 + state.stage * 450 + Math.min(800, state.squadCount * 8);
    state.score += bossBonus;

    sfx.bossDefeat();
    addShake(12, 0.55);
    spawnParticles(boss.wx, boss.z, 0.3, 45, '#ff5a1f', 3.4, 9);
    spawnParticles(boss.wx, boss.z, 0.35, 32, '#ffd43b', 3.0, 8);
    spawnFloatText(boss.wx, boss.z, 0.55, `💥 BOSS 击破 +${bossBonus}!`, '#ffe066', 28);

    state.boss = null;
    state.hazards = [];
    dom.bossBarWrap.classList.add('hidden');

    // 过关奖励兵力并进入下一关
    updateSquadCount(state.squadCount + 6, state.squadX, 4, '🎉 胜利增援 +6');
    state.phase = 'stageClear';
    state.stageClearTimer = 2.1;
    showBanner(`🏆 第 ${state.stage} 关通关！`, `击破熔岩奶蛙 Boss · 奖励 +${bossBonus} 分！`, false, 2.0);
  }

  function updateBullets(dt) {
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.wx += b.vx * dt;
      b.wz += b.vz * dt;

      if (b.wz > 106 || Math.abs(b.wx) > 1.25) {
        state.bullets.splice(i, 1);
        continue;
      }

      let consumed = false;

      // 1. 射击数字木桶
      for (let j = state.barrels.length - 1; j >= 0; j--) {
        const bar = state.barrels[j];
        if (b.hitIds && b.hitIds.has(bar)) continue;
        if (Math.abs(b.wz - bar.z) < 4.8 && Math.abs(b.wx - bar.wx) < bar.radius + b.radius) {
          bar.hp -= b.dmg;
          bar.hitFlash = 1;
          bar.recoil = 1;
          sfx.hitBarrel();
          spawnParticles(b.wx, bar.z, 0.14, 3, b.color, 1.1, 3.5);

          // 火箭范围爆炸
          if (b.aoe) {
            sfx.explosion();
            addShake(4, 0.12);
            spawnParticles(b.wx, bar.z, 0.16, 14, '#ff6d1f', 2.2, 6);
            for (let k = state.barrels.length - 1; k >= 0; k--) {
              if (k === j) continue;
              const other = state.barrels[k];
              if (Math.abs(other.z - bar.z) < 12 && Math.abs(other.wx - bar.wx) < b.aoe) {
                other.hp -= b.dmg * 0.65;
                other.hitFlash = 1;
              }
            }
          }

          if (b.pierce > 0) {
            b.pierce -= 1;
            if (b.hitIds) b.hitIds.add(bar);
          } else {
            consumed = true;
          }
          break;
        }
      }

      // 清理血量归零的木桶
      for (let j = state.barrels.length - 1; j >= 0; j--) {
        if (state.barrels[j].hp <= 0) {
          destroyBarrel(j);
        }
      }

      if (consumed) {
        state.bullets.splice(i, 1);
        continue;
      }

      // 2. 射击可充能数学门（把红门打成蓝门！）
      for (let gIdx = 0; gIdx < state.gates.length; gIdx++) {
        const g = state.gates[gIdx];
        if (!g.shootable || g.triggered) continue;
        if (Math.abs(b.wz - g.z) < 3.4 && b.wx >= g.xMin && b.wx <= g.xMax) {
          g.hits += 1;
          g.flash = 0.85;
          if (g.hits >= g.hitsPerStep) {
            g.hits = 0;
            const wasNeg = g.val < 0;
            g.val += 1;
            if (g.val === 0) g.val = 1;
            if (wasNeg && g.val > 0) {
              g.positive = true;
              sfx.gateFlipBlue();
              spawnFloatText(g.cx, g.z, 0.35, '⚡ 翻蓝成功!', '#7ef9ff', 22);
              spawnParticles(g.cx, g.z, 0.25, 14, '#48c6ff', 1.8, 5);
            }
          }
          consumed = true;
          break;
        }
      }

      if (consumed) {
        state.bullets.splice(i, 1);
        continue;
      }

      // 3. 射击 Boss
      if (state.phase === 'boss' && state.boss) {
        const boss = state.boss;
        if (Math.abs(b.wz - boss.z) < 6.5 && Math.abs(b.wx - boss.wx) < 0.48 + b.radius) {
          boss.hp -= b.dmg;
          boss.hitFlash = 1;
          updateBossBar();
          spawnParticles(b.wx, boss.z - 2, 0.24 + Math.random() * 0.2, 3, b.color, 1.3, 4);
          if (b.aoe) {
            spawnParticles(b.wx, boss.z - 2, 0.26, 10, '#ff6d1f', 2.0, 6);
          }
          state.bullets.splice(i, 1);
          if (boss.hp <= 0) {
            defeatBoss();
            break;
          }
        }
      }
    }
  }

  function updateParticlesAndTexts(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.wx += p.vx * dt;
      p.wz += p.vz * dt;
      p.wy += p.vy * dt;
      p.vy -= 2.4 * dt;
      if (p.wy < 0) {
        p.wy = 0;
        p.vy *= -0.3;
      }
    }

    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.life -= dt;
      ft.wy += dt * 0.32;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }
  }

  // ==================== 绘制系统 ====================
  function render() {
    ctx.save();

    // 震屏偏移
    if (state.shakeTime > 0 && state.shakeMag > 0) {
      const sx = (Math.random() - 0.5) * state.shakeMag * 2;
      const sy = (Math.random() - 0.5) * state.shakeMag * 2;
      ctx.translate(sx, sy);
    }

    drawSkyAndIslands();
    drawBridge();
    drawHazards();

    // 深度排序绘制所有 3D 实体（从远到近）
    const drawList = [];

    if (state.boss) {
      drawList.push({ z: state.boss.z, fn: () => drawLavaBoss(state.boss) });
    } else if (state.phase === 'bridge' && state.stageDist > state.stageLength * 0.65) {
      // 远景提前隐约显现熔岩 Boss 剪影，增强终点迫近感
      const alpha = clamp((state.stageDist / state.stageLength - 0.65) / 0.35, 0, 0.9);
      drawList.push({
        z: 100,
        fn: () => {
          ctx.save();
          ctx.globalAlpha = alpha;
          drawLavaBoss({ wx: 0, z: 98, hitFlash: 0, walkPhase: state.walkTime * 0.5, slamAnim: 0 });
          ctx.restore();
        }
      });
    }

    for (const g of state.gates) {
      if (!g.triggered) {
        drawList.push({ z: g.z, fn: () => drawMathGate(g) });
      }
    }

    for (const b of state.barrels) {
      drawList.push({ z: b.z, fn: () => drawBarrel(b) });
    }

    for (const bul of state.bullets) {
      drawList.push({ z: bul.wz, fn: () => drawBullet(bul) });
    }

    // 奶蛙小队（带有机编队排布）
    const squadUnits = buildSquadVisualList();
    for (const u of squadUnits) {
      drawList.push({
        z: u.wz,
        fn: () => {
          if (u.isMecha) drawMechaNaiwa(u.wx, u.wz, u.phase);
          else drawNaiwaTrooper(u.wx, u.wz, u.phase);
        }
      });
    }

    for (const p of state.particles) {
      drawList.push({ z: p.wz, fn: () => drawParticle(p) });
    }

    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) item.fn();

    // 奶蛙小队头顶总兵力徽标
    if (state.squadCount > 0 && state.mode !== 'gameover') {
      drawSquadBadge();
    }

    // 飘字
    drawFloatTexts();

    // 受击红边闪烁
    if (state.hitFlash > 0) {
      const grad = ctx.createRadialGradient(
        viewW * 0.5, viewH * 0.5, viewH * 0.25,
        viewW * 0.5, viewH * 0.5, viewW * 0.72
      );
      grad.addColorStop(0, 'rgba(255, 50, 50, 0)');
      grad.addColorStop(1, `rgba(255, 45, 45, ${(state.hitFlash * 0.42).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    ctx.restore();
  }

  function drawSkyAndIslands() {
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#1c72db');
    sky.addColorStop(0.32, '#62c3ff');
    sky.addColorStop(0.55, '#d5f1ff');
    sky.addColorStop(1, '#fff3d6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // 暖阳辉光
    const sunGrad = ctx.createRadialGradient(viewW * 0.5, viewH * 0.30, 12, viewW * 0.5, viewH * 0.30, viewH * 0.45);
    sunGrad.addColorStop(0, 'rgba(255, 253, 232, 0.92)');
    sunGrad.addColorStop(0.42, 'rgba(255, 224, 138, 0.34)');
    sunGrad.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, viewW, viewH * 0.65);

    // 蓬松云朵
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    for (const c of state.clouds) {
      const cx = c.x * viewW;
      const cy = c.y * viewH;
      ctx.beginPath();
      ctx.ellipse(cx, cy, c.r, c.r * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - c.r * 0.48, cy + 4, c.r * 0.62, c.r * 0.32, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.r * 0.52, cy + 5, c.r * 0.68, c.r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 两侧浮空绿岛
    for (const isl of state.islands) {
      const p = project(isl.side * isl.offset, isl.z, 0.08 + Math.sin(state.walkTime * 0.2 + isl.bob) * 0.03);
      const r = 68 * p.scale * isl.size;
      ctx.save();
      ctx.translate(p.sx, p.sy);
      // 岩石底座
      ctx.fillStyle = '#8b7765';
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.55, r * 0.85);
      ctx.lineTo(-r * 0.15, r * 1.15);
      ctx.lineTo(-r * 0.78, r * 0.52);
      ctx.closePath();
      ctx.fill();
      // 阴影面
      ctx.fillStyle = '#6c5a4a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.55, r * 0.85);
      ctx.lineTo(0, r * 0.65);
      ctx.closePath();
      ctx.fill();
      // 绿草顶
      ctx.fillStyle = '#63b846';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.04, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      // 迷你松树
      ctx.fillStyle = '#2d7a40';
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, -r * 0.08);
      ctx.lineTo(-r * 0.18, -r * 0.72);
      ctx.lineTo(-r * 0.01, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBridge() {
    const farL = project(-1.04, 102);
    const farR = project(1.04, 102);
    const nearL = project(-1.04, -12);
    const nearR = project(1.04, -12);

    // 桥面主体
    const deckGrad = ctx.createLinearGradient(0, farL.sy, 0, nearL.sy);
    deckGrad.addColorStop(0, '#edf3fa');
    deckGrad.addColorStop(0.5, '#d5e0ec');
    deckGrad.addColorStop(1, '#b6c6d8');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(farL.sx, farL.sy);
    ctx.lineTo(farR.sx, farR.sy);
    ctx.lineTo(nearR.sx, nearR.sy);
    ctx.lineTo(nearL.sx, nearL.sy);
    ctx.closePath();
    ctx.fill();

    // 桥面横向接缝（随速度滚向镜头）
    const spacing = 12;
    const offset = state.bridgeScroll % spacing;
    ctx.strokeStyle = 'rgba(130, 152, 176, 0.32)';
    for (let z = 100 - offset; z >= -8; z -= spacing) {
      const l = project(-1, z);
      const r = project(1, z);
      ctx.lineWidth = Math.max(1, 2.2 * l.scale);
      ctx.beginPath();
      ctx.moveTo(l.sx, l.sy);
      ctx.lineTo(r.sx, r.sy);
      ctx.stroke();
    }

    // 桥面中央白色虚线
    const dashStep = 14;
    const dashOff = state.bridgeScroll % dashStep;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let z = 98 - dashOff; z >= -6; z -= dashStep) {
      const z2 = Math.max(-8, z - 6.5);
      const p1 = project(0, z);
      const p2 = project(0, z2);
      const w1 = 4.5 * p1.scale;
      const w2 = 4.5 * p2.scale;
      ctx.beginPath();
      ctx.moveTo(p1.sx - w1, p1.sy);
      ctx.lineTo(p1.sx + w1, p1.sy);
      ctx.lineTo(p2.sx + w2, p2.sy);
      ctx.lineTo(p2.sx - w2, p2.sy);
      ctx.closePath();
      ctx.fill();
    }

    // 左右立体护栏
    [-1, 1].forEach((side) => {
      const innerFar = project(side * 1.0, 102, 0);
      const outerFar = project(side * 1.08, 102, 0);
      const innerNear = project(side * 1.0, -12, 0);
      const outerNear = project(side * 1.08, -12, 0);

      // 护栏底座
      ctx.fillStyle = '#8da2b8';
      ctx.beginPath();
      ctx.moveTo(innerFar.sx, innerFar.sy);
      ctx.lineTo(outerFar.sx, outerFar.sy);
      ctx.lineTo(outerNear.sx, outerNear.sy);
      ctx.lineTo(innerNear.sx, innerNear.sy);
      ctx.closePath();
      ctx.fill();

      // 护栏立柱
      const postStep = 12;
      const postOff = state.bridgeScroll % postStep;
      ctx.strokeStyle = '#607791';
      for (let z = 98 - postOff; z >= -6; z -= postStep) {
        const base = project(side * 1.04, z, 0);
        const top = project(side * 1.04, z, 0.14);
        ctx.lineWidth = Math.max(1.5, 5.5 * base.scale);
        ctx.beginPath();
        ctx.moveTo(base.sx, base.sy);
        ctx.lineTo(top.sx, top.sy);
        ctx.stroke();
      }

      // 护栏顶杆
      const railFar = project(side * 1.04, 102, 0.14);
      const railNear = project(side * 1.04, -12, 0.14);
      ctx.strokeStyle = '#dce6f2';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(railFar.sx, railFar.sy);
      ctx.lineTo(railNear.sx, railNear.sy);
      ctx.stroke();
      ctx.strokeStyle = '#5a718a';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function drawMathGate(g) {
    const bl = project(g.xMin, g.z, 0);
    const br = project(g.xMax, g.z, 0);
    const tl = project(g.xMin, g.z, 0.34);
    const tr = project(g.xMax, g.z, 0.34);

    const w = br.sx - bl.sx;
    const h = bl.sy - tl.sy;
    if (w < 6 || h < 6) return;

    const isBlue = g.positive;
    const x = bl.sx;
    const y = tl.sy;

    ctx.save();
    // 能量光幕
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (isBlue) {
      grad.addColorStop(0, 'rgba(82, 212, 255, 0.72)');
      grad.addColorStop(1, 'rgba(20, 114, 245, 0.48)');
    } else {
      grad.addColorStop(0, 'rgba(255, 107, 107, 0.72)');
      grad.addColorStop(1, 'rgba(212, 34, 34, 0.48)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // 命中闪白
    if (g.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(g.flash * 0.45).toFixed(2)})`;
      ctx.fillRect(x, y, w, h);
    }

    // 能量外框
    ctx.strokeStyle = isBlue ? '#99f0ff' : '#ffadad';
    ctx.lineWidth = Math.max(1.5, 4 * bl.scale);
    ctx.strokeRect(x, y, w, h);

    // 左右金属门柱
    const postW = Math.max(3, 10 * bl.scale);
    ctx.fillStyle = isBlue ? '#1962c7' : '#b71c1c';
    ctx.fillRect(x - postW * 0.4, y - postW * 0.3, postW, h + postW * 0.3);
    ctx.fillRect(x + w - postW * 0.6, y - postW * 0.3, postW, h + postW * 0.3);

    // 门面文字
    let label = '';
    if (g.kind === 'mul') label = `×${g.val}`;
    else if (g.kind === 'div') label = `÷${g.val}`;
    else if (g.kind === 'rapid') label = `⚡射速+`;
    else label = g.val > 0 ? `+${g.val}` : `${g.val}`;

    const fontSize = Math.max(12, Math.round(44 * bl.scale));
    ctx.font = `900 ${fontSize}px 'Segoe UI', 'PingFang SC', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, 5.5 * bl.scale);
    ctx.strokeStyle = isBlue ? '#0d3e8a' : '#7f1d1d';
    ctx.strokeText(label, x + w * 0.5, y + h * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5);

    // 可射击充能提示条
    if (g.shootable && bl.scale > 0.32) {
      const barW = w * 0.58;
      const barH = Math.max(3, 5 * bl.scale);
      const bx = x + (w - barW) * 0.5;
      const by = y + h * 0.80;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = isBlue ? '#9ef0ff' : '#ffd43b';
      ctx.fillRect(bx, by, barW * (g.hits / g.hitsPerStep), barH);
    }

    ctx.restore();
  }

  function drawBarrel(b) {
    const p = project(b.wx, b.z, 0);
    const s = p.scale;
    const bw = 54 * s;
    const bh = 62 * s;
    if (bw < 4) return;

    const recoilScale = 1 + b.recoil * 0.1;

    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.scale(recoilScale, 2 - recoilScale);

    // 地面阴影
    ctx.fillStyle = 'rgba(35, 50, 70, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, bw * 0.58, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 武器木桶光环
    if (b.rewardWeapon) {
      const wInfo = WEAPONS[b.rewardWeapon];
      ctx.strokeStyle = wInfo.color;
      ctx.lineWidth = Math.max(1.5, 3.5 * s);
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, bw * 0.72, 14 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 橡木桶身
    const woodGrad = ctx.createLinearGradient(-bw * 0.5, 0, bw * 0.5, 0);
    woodGrad.addColorStop(0, '#7c4b22');
    woodGrad.addColorStop(0.35, '#c4864b');
    woodGrad.addColorStop(0.7, '#9e6231');
    woodGrad.addColorStop(1, '#6b3e19');
    ctx.fillStyle = b.hitFlash > 0.3 ? '#fff3d6' : woodGrad;
    roundRect(ctx, -bw * 0.5, -bh, bw, bh, 11 * s);
    ctx.fill();
    ctx.strokeStyle = '#522e12';
    ctx.lineWidth = Math.max(1, 2.2 * s);
    ctx.stroke();

    // 桶顶椭圆
    ctx.fillStyle = '#d49a60';
    ctx.beginPath();
    ctx.ellipse(0, -bh + 4 * s, bw * 0.45, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 铁箍
    ctx.fillStyle = '#485666';
    ctx.fillRect(-bw * 0.5, -bh * 0.78, bw, 7 * s);
    ctx.fillRect(-bw * 0.5, -bh * 0.26, bw, 7 * s);

    // 血量数字
    const hpNum = Math.max(1, Math.ceil(b.hp));
    const fs = Math.max(10, Math.round(24 * s));
    ctx.font = `900 ${fs}px 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1.5, 3.5 * s);
    ctx.strokeStyle = '#331b08';
    ctx.strokeText(String(hpNum), 0, -bh * 0.48);
    ctx.fillStyle = '#fff9e6';
    ctx.fillText(String(hpNum), 0, -bh * 0.48);

    // 武器奖励浮标
    if (b.rewardWeapon && s > 0.28) {
      const wInfo = WEAPONS[b.rewardWeapon];
      const bob = Math.sin(state.walkTime * 0.7 + b.wx * 4) * 4 * s;
      const badgeY = -bh - 18 * s + bob;
      const bFont = Math.max(9, Math.round(14 * s));
      ctx.font = `900 ${bFont}px 'Segoe UI', 'PingFang SC', sans-serif`;
      const tag = `🎁 ${wInfo.short}`;
      const tw = ctx.measureText(tag).width + 12 * s;
      ctx.fillStyle = 'rgba(15, 32, 56, 0.86)';
      roundRect(ctx, -tw * 0.5, badgeY - 10 * s, tw, 20 * s, 8 * s);
      ctx.fill();
      ctx.strokeStyle = wInfo.color;
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.stroke();
      ctx.fillStyle = wInfo.color;
      ctx.fillText(tag, 0, badgeY + 0.5 * s);
    }

    ctx.restore();
  }

  // 构建可视奶蛙编队（最多渲染 48 只，采用黄金角螺旋排列避免重叠）
  function buildSquadVisualList() {
    const total = state.squadCount;
    if (total <= 0) return [];
    const visible = Math.min(48, total);
    const mechaCount = getMechaCount(total);
    const list = [];

    // 先头部队：双管激光机甲奶蛙排在最前面
    for (let m = 0; m < mechaCount; m++) {
      const mx = state.squadX + (m - (mechaCount - 1) * 0.5) * 0.18;
      list.push({
        wx: clamp(mx, -0.92, 0.92),
        wz: 2.8 - Math.abs(m - (mechaCount - 1) * 0.5) * 0.7,
        isMecha: true,
        phase: state.walkTime + m * 1.1
      });
    }

    // 其余蓝钢盔加特林奶蛙小兵
    const troopers = Math.max(0, visible - mechaCount);
    const goldenAngle = 2.3999632;
    const radiusScale = 0.068;

    for (let i = 0; i < troopers; i++) {
      const r = Math.sqrt(i + 0.6) * radiusScale;
      const theta = i * goldenAngle;
      const ox = Math.cos(theta) * r * 1.15;
      const oz = Math.sin(theta) * r * 14.5 - 1.4;
      list.push({
        wx: clamp(state.squadX + ox, -0.94, 0.94),
        wz: oz,
        isMecha: false,
        phase: state.walkTime + i * 0.75
      });
    }
    return list;
  }

  // 绘制正版蓝钢盔加特林奶蛙小兵（暖黄梨形无脖胖身 #FFD43B + 奶白大圆肚 #FFF6DC + 圆绿眼 + 棕褐手脚）
  function drawNaiwaTrooper(wx, wz, phase) {
    const p = project(wx, wz, 0);
    const s = p.scale;
    const bounce = Math.abs(Math.sin(phase)) * 5.5 * s;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // 阴影
    ctx.fillStyle = 'rgba(28, 44, 66, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 18 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bounce);

    // 棕褐小短脚
    const footLift = Math.sin(phase) * 2.5 * s;
    ctx.fillStyle = '#9c6233';
    ctx.beginPath();
    ctx.ellipse(-8 * s, -2 * s + footLift, 6 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(8 * s, -2 * s - footLift, 6 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 暖黄梨形无脖胖身 (#FFD43B)
    const bodyGrad = ctx.createRadialGradient(-4 * s, -30 * s, 3 * s, 0, -20 * s, 26 * s);
    bodyGrad.addColorStop(0, '#fff27a');
    bodyGrad.addColorStop(0.45, '#ffd43b');
    bodyGrad.addColorStop(1, '#e59912');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -44 * s);
    ctx.bezierCurveTo(14 * s, -44 * s, 22 * s, -24 * s, 21 * s, -12 * s);
    ctx.bezierCurveTo(20 * s, -1 * s, 11 * s, 1 * s, 0, 1 * s);
    ctx.bezierCurveTo(-11 * s, 1 * s, -20 * s, -1 * s, -21 * s, -12 * s);
    ctx.bezierCurveTo(-22 * s, -24 * s, -14 * s, -44 * s, 0, -44 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c47b08';
    ctx.lineWidth = Math.max(0.8, 1.4 * s);
    ctx.stroke();

    // 奶白大圆肚 (#FFF6DC)
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.ellipse(0, -14 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆绿眼 + 萌笑
    [-5.5, 5.5].forEach((ex) => {
      ctx.fillStyle = '#228b3e';
      ctx.beginPath();
      ctx.arc(ex * s, -29 * s, 2.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc((ex - 0.8) * s, -30 * s, 1.0 * s, 0, Math.PI * 2);
      ctx.fill();
    });

    // 蓝钢盔
    const helmGrad = ctx.createLinearGradient(-14 * s, -46 * s, 14 * s, -32 * s);
    helmGrad.addColorStop(0, '#7ab8f7');
    helmGrad.addColorStop(0.5, '#3b74c2');
    helmGrad.addColorStop(1, '#1d4278');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0, -34 * s, 14.5 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#255291';
    ctx.beginPath();
    ctx.ellipse(0, -34 * s, 16.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 棕褐小手 + 右侧加特林机枪
    ctx.fillStyle = '#9c6233';
    ctx.beginPath();
    ctx.arc(14 * s, -17 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2f3f52';
    ctx.fillRect(11 * s, -22 * s, 14 * s, 6.5 * s);
    ctx.fillStyle = '#536b85';
    ctx.fillRect(18 * s, -24 * s, 9 * s, 2.2 * s);
    ctx.fillRect(18 * s, -20.5 * s, 9 * s, 2.2 * s);

    // 枪口火光
    if (state.mode === 'playing' && Math.sin(phase * 3.1) > 0.35) {
      ctx.fillStyle = '#fff078';
      ctx.beginPath();
      ctx.arc(27 * s, -21 * s, 4.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // 绘制双管激光机甲奶蛙（满编进化）
  function drawMechaNaiwa(wx, wz, phase) {
    const p = project(wx, wz, 0);
    const s = p.scale * 1.36;
    const bounce = Math.abs(Math.sin(phase * 0.85)) * 4.5 * s;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // 青色能量光环
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
    ctx.lineWidth = Math.max(1.2, 2.4 * s);
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 22 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(0, -bounce);

    // 棕褐机甲靴脚
    ctx.fillStyle = '#8a5328';
    ctx.beginPath();
    ctx.ellipse(-9 * s, -2 * s, 7 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(9 * s, -2 * s, 7 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 双管肩部激光炮
    [-21, 13].forEach((gx) => {
      ctx.fillStyle = '#234469';
      roundRect(ctx, gx * s, -38 * s, 8.5 * s, 18 * s, 3 * s);
      ctx.fill();
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.stroke();
      ctx.fillStyle = '#9ef8ff';
      ctx.beginPath();
      ctx.arc((gx + 4.25) * s, -38 * s, 3.2 * s, 0, Math.PI * 2);
      ctx.fill();
    });

    // 正版暖黄梨形无脖胖身 (#FFD43B)
    const bodyGrad = ctx.createRadialGradient(-4 * s, -30 * s, 3 * s, 0, -20 * s, 28 * s);
    bodyGrad.addColorStop(0, '#fff380');
    bodyGrad.addColorStop(0.45, '#ffd43b');
    bodyGrad.addColorStop(1, '#e59810');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -46 * s);
    ctx.bezierCurveTo(16 * s, -46 * s, 23 * s, -24 * s, 22 * s, -12 * s);
    ctx.bezierCurveTo(21 * s, 0, 12 * s, 2 * s, 0, 2 * s);
    ctx.bezierCurveTo(-12 * s, 2 * s, -21 * s, 0, -22 * s, -12 * s);
    ctx.bezierCurveTo(-23 * s, -24 * s, -16 * s, -46 * s, 0, -46 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c47b08';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.stroke();

    // 奶白大圆肚 (#FFF6DC)
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.ellipse(0, -14 * s, 14 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 机甲蓝金头盔 + 发光青色护目镜
    ctx.fillStyle = '#2c63b0';
    ctx.beginPath();
    ctx.arc(0, -35 * s, 15.5 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.stroke();

    ctx.fillStyle = '#00e5ff';
    roundRect(ctx, -11 * s, -34 * s, 22 * s, 6.5 * s, 3 * s);
    ctx.fill();

    // 护目镜内的圆绿眼
    [-5, 5].forEach((ex) => {
      ctx.fillStyle = '#156b2e';
      ctx.beginPath();
      ctx.arc(ex * s, -30.8 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  // 绘制终点巨型熔岩奶蛙 Boss
  function drawLavaBoss(boss) {
    const p = project(boss.wx, boss.z, 0);
    const s = p.scale * 3.1;
    const stomp = Math.abs(Math.sin(boss.walkPhase)) * 5 * s;
    const slamLift = boss.slamAnim * 12 * s;

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // 巨型阴影
    ctx.fillStyle = 'rgba(30, 15, 10, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 4 * s, 44 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -stomp - slamLift);

    // 肩部熊熊熔岩火焰
    const flicker = Math.sin(state.walkTime * 2.2) * 5 * s;
    [-34, 34].forEach((fx) => {
      const fGrad = ctx.createLinearGradient(fx * s, -20 * s, fx * s, -72 * s);
      fGrad.addColorStop(0, '#ff3d00');
      fGrad.addColorStop(0.55, '#ff9e00');
      fGrad.addColorStop(1, 'rgba(255, 240, 120, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.ellipse(fx * s, -48 * s + flicker * 0.4, 15 * s, 24 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 熔岩岩石双腿
    ctx.fillStyle = '#38231e';
    ctx.strokeStyle = '#ff6a1a';
    ctx.lineWidth = Math.max(1.2, 2 * s);
    roundRect(ctx, -28 * s, -16 * s, 18 * s, 20 * s, 7 * s);
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, 10 * s, -16 * s, 18 * s, 20 * s, 7 * s);
    ctx.fill();
    ctx.stroke();

    // 熔岩岩石巨臂
    [-44, 44].forEach((ax) => {
      ctx.save();
      ctx.translate(ax * s, -32 * s);
      ctx.rotate((ax < 0 ? 0.28 : -0.28) - boss.slamAnim * (ax < 0 ? 0.6 : -0.6));
      ctx.fillStyle = '#38231e';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13 * s, 22 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff6d1f';
      ctx.lineWidth = Math.max(1.2, 2.2 * s);
      ctx.stroke();
      // 熔岩裂纹
      ctx.strokeStyle = '#ffb703';
      ctx.lineWidth = Math.max(1, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(-4 * s, -10 * s);
      ctx.lineTo(3 * s, 0);
      ctx.lineTo(-3 * s, 11 * s);
      ctx.stroke();
      ctx.restore();
    });

    // 暖黄梨形无脖胖身 (#FFD43B)
    const bodyGrad = ctx.createRadialGradient(-8 * s, -54 * s, 6 * s, 0, -34 * s, 46 * s);
    if (boss.hitFlash > 0.3) {
      bodyGrad.addColorStop(0, '#ffffff');
      bodyGrad.addColorStop(1, '#ffe082');
    } else {
      bodyGrad.addColorStop(0, '#fff27a');
      bodyGrad.addColorStop(0.45, '#ffd43b');
      bodyGrad.addColorStop(1, '#e68a00');
    }
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -76 * s);
    ctx.bezierCurveTo(25 * s, -76 * s, 38 * s, -48 * s, 38 * s, -24 * s);
    ctx.bezierCurveTo(38 * s, -4 * s, 22 * s, 2 * s, 0, 2 * s);
    ctx.bezierCurveTo(-22 * s, 2 * s, -38 * s, -4 * s, -38 * s, -24 * s);
    ctx.bezierCurveTo(-38 * s, -48 * s, -25 * s, -76 * s, 0, -76 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c25900';
    ctx.lineWidth = Math.max(1.2, 2 * s);
    ctx.stroke();

    // 奶白大圆肚 (#FFF6DC) + 底部熔岩纹
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.ellipse(0, -24 * s, 24 * s, 19 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆绿眼 + 威武笑
    [-11, 11].forEach((ex) => {
      ctx.fillStyle = '#1e7f3a';
      ctx.beginPath();
      ctx.arc(ex * s, -56 * s, 4.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c2414';
      ctx.beginPath();
      ctx.arc(ex * s, -56 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc((ex - 1.3) * s, -57.3 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = '#7c3f0e';
    ctx.lineWidth = Math.max(1.2, 2.4 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9 * s, -46 * s);
    ctx.quadraticCurveTo(0, -41 * s, 9 * s, -46 * s);
    ctx.stroke();

    ctx.restore();
  }

  function drawHazards() {
    for (const h of state.hazards) {
      if (h.kind === 'boulder') {
        const p = project(h.wx, h.wz, 0);
        const rx = h.radius * p.halfBridgeW * p.scale;
        const ry = rx * 0.36;
        const progress = 1 - h.timer / h.maxTimer;

        // 地面红圈预警
        ctx.save();
        ctx.fillStyle = `rgba(255, 58, 32, ${(0.22 + progress * 0.35).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff5252';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 收缩内圈
        ctx.fillStyle = 'rgba(255, 196, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, rx * progress, ry * progress, 0, 0, Math.PI * 2);
        ctx.fill();

        // 从天而降的熔岩巨石
        if (progress > 0.35) {
          const dropY = (1 - progress) * 1.4;
          const rockP = project(h.wx, h.wz, dropY);
          const rr = 22 * rockP.scale;
          ctx.fillStyle = '#3c241d';
          ctx.beginPath();
          ctx.arc(rockP.sx, rockP.sy, rr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6d1f';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.restore();
      } else if (h.kind === 'wave') {
        if (h.warnTimer > 0) {
          // 预警车道高亮
          const fl = project(h.wx - h.halfW, 84, 0);
          const fr = project(h.wx + h.halfW, 84, 0);
          const nl = project(h.wx - h.halfW, -2, 0);
          const nr = project(h.wx + h.halfW, -2, 0);
          const blink = 0.2 + Math.abs(Math.sin(state.walkTime * 2.5)) * 0.25;
          ctx.fillStyle = `rgba(255, 68, 28, ${blink.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(fl.sx, fl.sy);
          ctx.lineTo(fr.sx, fr.sy);
          ctx.lineTo(nr.sx, nr.sy);
          ctx.lineTo(nl.sx, nl.sy);
          ctx.closePath();
          ctx.fill();
        } else {
          // 滚滚熔岩波
          const l = project(h.wx - h.halfW, h.wz, 0);
          const r = project(h.wx + h.halfW, h.wz, 0);
          const top = project(h.wx, h.wz, 0.22);
          const w = r.sx - l.sx;
          const grad = ctx.createLinearGradient(0, top.sy, 0, l.sy);
          grad.addColorStop(0, '#fff078');
          grad.addColorStop(0.4, '#ff7b1c');
          grad.addColorStop(1, '#d62828');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse((l.sx + r.sx) * 0.5, (l.sy + top.sy) * 0.5, w * 0.55, Math.max(8, (l.sy - top.sy) * 0.7), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawBullet(b) {
    const p = project(b.wx, b.wz, 0.08);
    const tail = project(b.wx - b.vx * 0.025, Math.max(0, b.wz - 4.5), 0.08);
    const s = p.scale;

    ctx.save();
    if (b.type === 'laser' || b.type === 'mechaLaser') {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = Math.max(2, (b.type === 'mechaLaser' ? 6.5 : 5.5) * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tail.sx, tail.sy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.stroke();
    } else if (b.type === 'rocket') {
      ctx.strokeStyle = 'rgba(255, 190, 90, 0.65)';
      ctx.lineWidth = Math.max(2, 5 * s);
      ctx.beginPath();
      ctx.moveTo(tail.sx, tail.sy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();

      ctx.fillStyle = '#ff4444';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(3, 7 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, Math.max(1.5, 3.2 * s), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = Math.max(1.8, (b.type === 'shotgun' ? 4.8 : 3.8) * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tail.sx, tail.sy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticle(p) {
    const pr = project(p.wx, p.wz, p.wy);
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(pr.sx, pr.sy, Math.max(1.5, p.size * pr.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSquadBadge() {
    const p = project(state.squadX, 0, 0.25);
    const text = `×${state.squadCount}`;
    ctx.save();
    ctx.font = `900 18px 'Segoe UI', sans-serif`;
    const tw = ctx.measureText(text).width + 22;
    const x = p.sx - tw * 0.5;
    const y = p.sy - 14;
    ctx.fillStyle = getMechaCount(state.squadCount) > 0 ? 'rgba(10, 44, 78, 0.88)' : 'rgba(18, 38, 66, 0.82)';
    roundRect(ctx, x, y, tw, 26, 13);
    ctx.fill();
    ctx.strokeStyle = getMechaCount(state.squadCount) > 0 ? '#00e5ff' : '#ffd43b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, p.sx, y + 13.5);
    ctx.restore();
  }

  function drawFloatTexts() {
    for (const ft of state.floatTexts) {
      const p = project(ft.wx, ft.wz, ft.wy);
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${ft.size}px 'Segoe UI', 'PingFang SC', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(14, 28, 48, 0.88)';
      ctx.strokeText(ft.text, p.sx, p.sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, p.sx, p.sy);
      ctx.restore();
    }
  }

  function roundRect(c, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  // ==================== 按钮事件绑定 ====================
  dom.btnStartGame.addEventListener('click', startGame);
  dom.btnRestart.addEventListener('click', startGame);
  dom.btnPauseRestart.addEventListener('click', startGame);
  dom.btnResume.addEventListener('click', resumeGame);
  dom.btnHudPause.addEventListener('click', () => {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  });

  dom.btnStartMute.addEventListener('click', () => sfx.toggleMute());
  dom.btnHudMute.addEventListener('click', () => sfx.toggleMute());

  dom.btnStartBoard.addEventListener('click', openLeaderboard);
  dom.btnHudBoard.addEventListener('click', () => {
    if (state.mode === 'playing') pauseGame();
    openLeaderboard();
  });
  dom.btnPauseBoard.addEventListener('click', openLeaderboard);
  dom.btnOverBoard.addEventListener('click', openLeaderboard);

  // ==================== 主循环 ====================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
