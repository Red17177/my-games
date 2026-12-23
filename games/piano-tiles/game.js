(() => {
  'use strict';

  const LOGICAL_W = 420;
  const LOGICAL_H = 720;
  const LANES = 4;
  const LANE_W = LOGICAL_W / LANES; // 105
  const TILE_H = 156;
  const BASE_Y = LOGICAL_H - 36;
  const BEST_KEY = 'starlight_piano_tiles_best_v1';
  const MAX_PARTICLES = 160;
  const MAX_POPUPS = 28;

  const THEMES = {
    classic: {
      id: 'classic',
      name: '经典钢琴黑',
      short: '经典',
      bgTop: '#FAF9F5',
      bgBottom: '#F1EFE7',
      gridLine: '#DFDDD3',
      laneFlash: 'rgba(245, 196, 81, 0.16)',
      normalTop: '#1E2538',
      normalBottom: '#0E121E',
      normalBorder: '#35405F',
      normalHit: '#C8CEDE',
      accent: '#F5C451',
      startText: '#F8D568',
      hitGlow: '#F5C451',
      dangerLine: '#E63956'
    },
    sakura: {
      id: 'sakura',
      name: '粉樱马卡龙',
      short: '粉樱',
      bgTop: '#FFF9FB',
      bgBottom: '#FBEFF4',
      gridLine: '#F0D5E0',
      laneFlash: 'rgba(255, 122, 168, 0.18)',
      normalTop: '#C94272',
      normalBottom: '#93264E',
      normalBorder: '#E5749C',
      normalHit: '#F4C6D6',
      accent: '#FF8FB8',
      startText: '#FFF3F7',
      hitGlow: '#FF6B9E',
      dangerLine: '#E63956'
    },
    neon: {
      id: 'neon',
      name: '赛博霓虹',
      short: '霓虹',
      bgTop: '#F4F8FF',
      bgBottom: '#E8F0FF',
      gridLine: '#CDDCF5',
      laneFlash: 'rgba(0, 229, 255, 0.18)',
      normalTop: '#1B1859',
      normalBottom: '#0D0B36',
      normalBorder: '#00E5FF',
      normalHit: '#C6D4F8',
      accent: '#00E5FF',
      startText: '#6BF7FF',
      hitGlow: '#00E5FF',
      dangerLine: '#FF2E63'
    }
  };

  const THEME_ORDER = ['classic', 'sakura', 'neon'];

  const MODES = {
    arcade: { id: 'arcade', label: '街机无尽', metricLabel: '速度' },
    classic: { id: 'classic', label: '经典 50 块', metricLabel: '剩余', targetTiles: 50 },
    zen: { id: 'zen', label: '禅意 30 秒', metricLabel: '倒计时', durationSec: 30 }
  };

  // MIDI note numbers for crisp piano playback
  const SONGS = {
    canon: {
      id: 'canon',
      name: '卡农',
      notes: [
        78, 76, 74, 73, 71, 69, 71, 73,
        74, 73, 71, 69, 67, 66, 67, 64,
        62, 66, 69, 67, 66, 62, 66, 64,
        62, 59, 62, 69, 67, 71, 69, 67,
        74, 73, 74, 78, 76, 74, 76, 73,
        74, 71, 74, 69, 67, 66, 64, 62
      ]
    },
    elise: {
      id: 'elise',
      name: '致爱丽丝',
      notes: [
        76, 75, 76, 75, 76, 71, 74, 72, 69,
        60, 64, 69, 71, 64, 68, 71, 72,
        64, 76, 75, 76, 75, 76, 71, 74, 72, 69,
        60, 64, 69, 71, 64, 72, 71, 69,
        71, 72, 74, 76, 67, 77, 76, 74,
        65, 76, 74, 72, 64, 74, 72, 71
      ]
    },
    turkish: {
      id: 'turkish',
      name: '土耳其进行曲',
      notes: [
        71, 69, 68, 69, 72, 74, 72, 71, 72, 76,
        77, 76, 75, 76, 83, 81, 80, 81, 83, 81, 80, 81, 84,
        81, 84, 79, 81, 83, 81, 79, 81, 83, 81, 79, 81, 83, 81, 79, 78, 76,
        71, 69, 68, 69, 72, 74, 72, 71, 72, 76
      ]
    },
    ode: {
      id: 'ode',
      name: '欢乐颂',
      notes: [
        64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62,
        64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60,
        62, 62, 64, 60, 62, 64, 65, 64, 60, 62, 64, 65, 64, 62, 60, 62, 55,
        64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60
      ]
    },
    twinkle: {
      id: 'twinkle',
      name: '小星星',
      notes: [
        60, 60, 67, 67, 69, 69, 67,
        65, 65, 64, 64, 62, 62, 60,
        67, 67, 65, 65, 64, 64, 62,
        67, 67, 65, 65, 64, 64, 62,
        60, 60, 67, 67, 69, 69, 67,
        65, 65, 64, 64, 62, 62, 60
      ]
    }
  };

  // --- Polyphonic Web Audio Piano Synthesizer ---
  class PianoAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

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
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    playPianoNote(midi, opts = {}) {
      const ctx = this.ensure();
      if (!ctx) return;

      const now = ctx.currentTime;
      const duration = opts.duration || 0.55;
      const gainPeak = opts.volume || 0.22;
      const freq = this.midiToFreq(midi);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
      master.gain.exponentialRampToValueAtTime(gainPeak * 0.42, now + 0.14);
      master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      master.connect(ctx.destination);

      // Fundamental warm triangle
      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc1.connect(master);

      // 2nd harmonic soft sine for piano brilliance
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, now);
      g2.gain.setValueAtTime(0.32, now);
      g2.gain.exponentialRampToValueAtTime(0.02, now + duration * 0.65);
      osc2.connect(g2);
      g2.connect(master);

      // Subtle hammer attack
      const osc3 = ctx.createOscillator();
      const g3 = ctx.createGain();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, now);
      g3.gain.setValueAtTime(0.14, now);
      g3.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc3.connect(g3);
      g3.connect(master);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      osc1.stop(now + duration + 0.02);
      osc2.stop(now + duration + 0.02);
      osc3.stop(now + 0.08);
    }

    playCrownChime(midi) {
      this.playPianoNote(midi, { duration: 0.7, volume: 0.24 });
      setTimeout(() => this.playPianoNote(midi + 4, { duration: 0.6, volume: 0.15 }), 45);
      setTimeout(() => this.playPianoNote(midi + 7, { duration: 0.7, volume: 0.14 }), 90);
    }

    playFeverChord(midi) {
      this.playPianoNote(midi, { duration: 0.75, volume: 0.22 });
      setTimeout(() => this.playPianoNote(midi + 7, { duration: 0.75, volume: 0.16 }), 35);
      setTimeout(() => this.playPianoNote(midi + 12, { duration: 0.85, volume: 0.16 }), 75);
    }

    playError() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      g.connect(ctx.destination);

      [148, 156].forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.linearRampToValueAtTime(f * 0.86, now + 0.4);
        osc.connect(g);
        osc.start(now);
        osc.stop(now + 0.44);
      });
    }

    playVictory() {
      const chord = [60, 64, 67, 72, 76];
      chord.forEach((n, idx) => {
        setTimeout(() => this.playPianoNote(n, { duration: 0.85, volume: 0.18 }), idx * 70);
      });
    }
  }

  // --- Main Game Controller ---
  class StarlightPianoGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new PianoAudio();

      // DOM refs
      this.shell = document.querySelector('.app-shell');
      this.hudScore = document.getElementById('hudScore');
      this.hudCombo = document.getElementById('hudCombo');
      this.hudMetricLabel = document.getElementById('hudMetricLabel');
      this.hudMetric = document.getElementById('hudMetric');
      this.btnThemeCycle = document.getElementById('btnThemeCycle');
      this.btnMute = document.getElementById('btnMute');
      this.btnBoard = document.getElementById('btnBoard');
      this.btnPause = document.getElementById('btnPause');
      this.btnRestart = document.getElementById('btnRestart');
      this.feverBanner = document.getElementById('feverBanner');
      this.feverTimerEl = document.getElementById('feverTimer');
      this.stageModeChip = document.getElementById('stageModeChip');
      this.stageSongChip = document.getElementById('stageSongChip');
      this.stageProgressChip = document.getElementById('stageProgressChip');
      this.startModal = document.getElementById('startModal');
      this.resultModal = document.getElementById('resultModal');
      this.pauseModal = document.getElementById('pauseModal');
      this.keyCaps = Array.from(document.querySelectorAll('.key-cap'));

      // Preferences
      this.modeId = 'arcade';
      this.themeId = 'classic';
      this.songId = 'canon';
      this.bestScore = Number(localStorage.getItem(BEST_KEY) || 0);

      // Runtime state
      this.phase = 'lobby'; // lobby | ready | playing | failing | ended
      this.tiles = [];
      this.particles = [];
      this.popups = [];
      this.laneFlash = [0, 0, 0, 0];
      this.pressedLanes = new Set();
      this.activePointers = new Map(); // pointerId -> { lane, tileId }
      this.activeKeyHolds = new Map(); // lane -> tileId

      this.scrollPx = 0;
      this.targetScrollPx = 0;
      this.nextBottomUnit = 0;
      this.nextTileId = 1;
      this.lastSpawnLane = -1;
      this.noteCursor = 0;

      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.hitCount = 0;
      this.elapsedSec = 0;
      this.speedUnits = 3.1;
      this.feverLeft = 0;

      this.failTimer = 0;
      this.failReason = '';
      this.failType = ''; // 'white' | 'missed' | 'victory'
      this.mistakeMarker = null; // { lane, y }
      this.missedTileId = null;

      this.paused = false;
      this.rafId = null;
      this.lastTs = 0;
      this.dpr = 1;

      this.bindUI();
      this.resizeCanvas();
      this.applyTheme(this.themeId);
      this.prepareRound(true);

      if (!document.hidden) {
        this.startLoop();
      }
    }

    bindUI() {
      window.addEventListener('resize', () => this.resizeCanvas());

      // Lobby pickers
      document.getElementById('modePicker').addEventListener('click', (e) => {
        const btn = e.target.closest('.opt-btn');
        if (!btn) return;
        this.modeId = btn.dataset.mode;
        document.querySelectorAll('#modePicker .opt-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.prepareRound(true);
      });

      document.getElementById('themePicker').addEventListener('click', (e) => {
        const btn = e.target.closest('.opt-btn');
        if (!btn) return;
        this.applyTheme(btn.dataset.theme);
      });

      document.getElementById('songPicker').addEventListener('click', (e) => {
        const btn = e.target.closest('.song-pill');
        if (!btn) return;
        this.songId = btn.dataset.song;
        document.querySelectorAll('#songPicker .song-pill').forEach((b) => b.classList.toggle('active', b === btn));
        this.updateSubbar();
      });

      document.getElementById('btnStartGame').addEventListener('click', () => {
        this.audio.ensure();
        this.startModal.classList.add('hidden');
        this.prepareRound(false);
      });

      document.getElementById('btnPlayAgain').addEventListener('click', () => {
        this.audio.ensure();
        this.resultModal.classList.add('hidden');
        this.prepareRound(false);
      });

      document.getElementById('btnBackLobby').addEventListener('click', () => {
        this.resultModal.classList.add('hidden');
        this.startModal.classList.remove('hidden');
        this.prepareRound(true);
      });

      this.btnThemeCycle.addEventListener('click', () => {
        const idx = (THEME_ORDER.indexOf(this.themeId) + 1) % THEME_ORDER.length;
        this.applyTheme(THEME_ORDER[idx]);
      });

      this.btnMute.addEventListener('click', () => {
        this.audio.muted = !this.audio.muted;
        this.btnMute.textContent = this.audio.muted ? '🔇' : '🔊';
      });

      this.btnBoard.addEventListener('click', () => {
        if (this.phase === 'playing' && !this.paused) {
          this.pauseGame();
        }
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal('piano-tiles');
        }
      });

      if (this.btnPause) {
        this.btnPause.addEventListener('click', () => {
          if (this.paused) {
            this.resumeGame();
          } else if (this.phase === 'playing' || this.phase === 'ready') {
            this.pauseGame();
          }
        });
      }

      const btnResume = document.getElementById('btnResume');
      if (btnResume) {
        btnResume.addEventListener('click', () => this.resumeGame());
      }

      const btnPauseRestart = document.getElementById('btnPauseRestart');
      if (btnPauseRestart) {
        btnPauseRestart.addEventListener('click', () => {
          this.audio.ensure();
          this.startModal.classList.add('hidden');
          this.resultModal.classList.add('hidden');
          this.prepareRound(false);
        });
      }

      this.btnRestart.addEventListener('click', () => {
        this.audio.ensure();
        this.startModal.classList.add('hidden');
        this.resultModal.classList.add('hidden');
        this.prepareRound(false);
      });

      // Canvas multi-touch / mouse pointer input
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.paused || (this.phase !== 'ready' && this.phase !== 'playing')) return;
        e.preventDefault();
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        const pos = this.eventToLogical(e);
        const lane = Math.max(0, Math.min(LANES - 1, Math.floor(pos.x / LANE_W)));
        this.handleLaneDown(lane, pos.y, `p_${e.pointerId}`);
      });

      const handlePointerEnd = (e) => {
        this.handleLaneUp(`p_${e.pointerId}`);
      };
      this.canvas.addEventListener('pointerup', handlePointerEnd);
      this.canvas.addEventListener('pointercancel', handlePointerEnd);

      // Bottom key-cap bar also clickable/touchable
      this.keyCaps.forEach((cap) => {
        const lane = Number(cap.dataset.lane);
        cap.addEventListener('pointerdown', (e) => {
          if (this.paused || (this.phase !== 'ready' && this.phase !== 'playing')) return;
          e.preventDefault();
          this.handleLaneDown(lane, null, `cap_${e.pointerId}`);
        });
        const endCap = (e) => this.handleLaneUp(`cap_${e.pointerId}`);
        cap.addEventListener('pointerup', endCap);
        cap.addEventListener('pointercancel', endCap);
        cap.addEventListener('pointerleave', endCap);
      });

      // Keyboard D F J K, Esc / P pause, R restart
      const KEY_TO_LANE = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.paused) {
            e.preventDefault();
            this.resumeGame();
          } else if (this.phase === 'playing' || this.phase === 'ready') {
            e.preventDefault();
            this.pauseGame();
          }
          return;
        }
        if (e.code === 'KeyR' && (this.paused || this.phase === 'playing' || this.phase === 'ready' || this.phase === 'ended')) {
          this.resultModal.classList.add('hidden');
          this.startModal.classList.add('hidden');
          this.prepareRound(false);
          return;
        }
        if (this.paused) return;
        const lane = KEY_TO_LANE[e.code];
        if (lane === undefined) return;
        if (this.phase !== 'ready' && this.phase !== 'playing') return;
        e.preventDefault();
        this.handleLaneDown(lane, null, `k_${lane}`);
      });

      window.addEventListener('keyup', (e) => {
        const lane = KEY_TO_LANE[e.code];
        if (lane === undefined) return;
        this.handleLaneUp(`k_${lane}`);
      });

      // Auto-pause & stop RAF when tab hidden or window blurred
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.phase === 'playing' && !this.paused) {
            this.pauseGame();
          } else {
            this.clearActiveInputs();
            this.stopLoop();
          }
        } else if (!this.paused) {
          this.startLoop();
        }
      });

      window.addEventListener('blur', () => {
        if (this.phase === 'playing' && !this.paused) {
          this.pauseGame();
        } else {
          this.clearActiveInputs();
        }
      });
    }

    resizeCanvas() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const fitScale = Math.min(rect.width / LOGICAL_W, rect.height / LOGICAL_H);
      const cssW = Math.max(1, Math.floor(LOGICAL_W * fitScale));
      const cssH = Math.max(1, Math.floor(LOGICAL_H * fitScale));
      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(cssW * this.dpr));
      this.canvas.height = Math.max(1, Math.round(cssH * this.dpr));
      if (this.paused) {
        this.render();
      }
    }

    clearActiveInputs() {
      for (let i = 0; i < this.tiles.length; i++) {
        if (this.tiles[i].state === 'holding') {
          this.finishHoldTile(this.tiles[i]);
        }
      }
      this.activePointers.clear();
      this.activeKeyHolds.clear();
      this.pressedLanes.clear();
      this.keyCaps.forEach((c) => c.classList.remove('pressed'));
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTs = 0;
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastTs = 0;
    }

    pauseGame() {
      if (this.paused || (this.phase !== 'playing' && this.phase !== 'ready')) return;
      this.paused = true;
      this.clearActiveInputs();
      this.stopLoop();
      this.render();
      if (this.pauseModal) this.pauseModal.classList.remove('hidden');
      if (this.btnPause) {
        this.btnPause.textContent = '▶';
        this.btnPause.classList.add('active-pause');
      }
    }

    resumeGame() {
      if (!this.paused) return;
      this.paused = false;
      if (this.pauseModal) this.pauseModal.classList.add('hidden');
      if (this.btnPause) {
        this.btnPause.textContent = '⏸';
        this.btnPause.classList.remove('active-pause');
      }
      this.lastTs = 0;
      if (!document.hidden) {
        this.startLoop();
      }
    }

    eventToLogical(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      return { x, y };
    }

    applyTheme(themeId) {
      if (!THEMES[themeId]) return;
      this.themeId = themeId;
      this.shell.setAttribute('data-theme', themeId);
      this.btnThemeCycle.textContent = `🎨 ${THEMES[themeId].short}`;
      document.querySelectorAll('#themePicker .opt-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.theme === themeId);
      });
    }

    updateSubbar() {
      const mode = MODES[this.modeId];
      const song = SONGS[this.songId];
      this.stageModeChip.textContent = mode.label;
      this.stageSongChip.textContent = `♪ ${song.name}`;
      this.hudMetricLabel.textContent = mode.metricLabel;
    }

    prepareRound(stayInLobby) {
      this.paused = false;
      if (this.pauseModal) this.pauseModal.classList.add('hidden');
      if (this.btnPause) {
        this.btnPause.textContent = '⏸';
        this.btnPause.classList.remove('active-pause');
      }
      this.phase = stayInLobby ? 'lobby' : 'ready';
      this.tiles = [];
      this.particles = [];
      this.popups = [];
      this.laneFlash = [0, 0, 0, 0];
      this.activePointers.clear();
      this.activeKeyHolds.clear();
      this.pressedLanes.clear();
      this.keyCaps.forEach((c) => c.classList.remove('pressed'));

      this.scrollPx = 0;
      this.targetScrollPx = 0;
      this.nextBottomUnit = 0;
      this.nextTileId = 1;
      this.lastSpawnLane = -1;
      this.noteCursor = 0;

      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.hitCount = 0;
      this.elapsedSec = 0;
      this.speedUnits = 3.15;
      this.feverLeft = 0;
      this.failTimer = 0;
      this.mistakeMarker = null;
      this.missedTileId = null;

      this.feverBanner.classList.remove('active');
      this.updateSubbar();

      // Generate initial queue
      const initialCount = this.modeId === 'classic' ? MODES.classic.targetTiles : 14;
      for (let i = 0; i < initialCount; i++) {
        this.spawnTile(i === 0);
      }

      this.updateHud();
      this.stageProgressChip.textContent = '点击底部「开始」键启动';
      this.render();
      if (!document.hidden) {
        this.startLoop();
      }
    }

    spawnTile(isStartTile = false) {
      // Pick lane avoiding 3-in-a-row monotony and immediate duplicates for snappy feel
      let lane = Math.floor(Math.random() * LANES);
      if (this.lastSpawnLane >= 0 && Math.random() < 0.78) {
        while (lane === this.lastSpawnLane) {
          lane = Math.floor(Math.random() * LANES);
        }
      }
      this.lastSpawnLane = lane;

      let type = 'normal';
      let heightUnits = 1;

      if (!isStartTile) {
        const r = Math.random();
        if (this.modeId === 'arcade') {
          if (this.nextTileId > 4 && r < 0.14) {
            type = 'hold';
            heightUnits = 1.85;
          } else if (this.nextTileId > 6 && r < 0.20) {
            type = 'fever';
          } else if (this.nextTileId > 5 && r < 0.26) {
            type = 'crown';
          }
        } else {
          // Classic & Zen: keep pure rapid-tap rhythm with Fever & Crown bonuses
          if (this.nextTileId > 5 && r < 0.07) {
            type = 'fever';
          } else if (this.nextTileId > 4 && r < 0.14) {
            type = 'crown';
          }
        }
      }

      const tile = {
        id: this.nextTileId++,
        lane,
        type,
        isStart: isStartTile,
        bottomUnits: this.nextBottomUnit,
        heightUnits,
        state: 'active', // active | holding | hit | missed
        hitAnim: 0,
        holdProgress: 0,
        holdPointsGiven: 0
      };

      this.nextBottomUnit += heightUnits;
      this.tiles.push(tile);
    }

    ensureTilesAhead() {
      if (this.modeId === 'classic') return; // Fixed 50 tiles
      const topVisibleUnit = (this.scrollPx + LOGICAL_H) / TILE_H + 5;
      while (this.nextBottomUnit < topVisibleUnit) {
        this.spawnTile(false);
      }
      // Trim far-off-screen hit tiles
      while (this.tiles.length > 26 && this.tiles[0].state === 'hit') {
        const bY = this.tileBottomY(this.tiles[0]);
        if (bY - this.tiles[0].heightUnits * TILE_H > LOGICAL_H + 140) {
          this.tiles.shift();
        } else {
          break;
        }
      }
    }

    tileBottomY(tile) {
      return BASE_Y + this.scrollPx - tile.bottomUnits * TILE_H;
    }

    tileTopY(tile) {
      return this.tileBottomY(tile) - tile.heightUnits * TILE_H;
    }

    getNextActiveTile() {
      for (let i = 0; i < this.tiles.length; i++) {
        if (this.tiles[i].state === 'active') return this.tiles[i];
      }
      return null;
    }

    handleLaneDown(lane, pointerY, inputKey) {
      this.audio.ensure();
      this.laneFlash[lane] = 1;
      if (this.keyCaps[lane]) this.keyCaps[lane].classList.add('pressed');

      const nextTile = this.getNextActiveTile();
      if (!nextTile) {
        this.activePointers.set(inputKey, { lane, tileId: null });
        return;
      }

      // Start the round on the first tap of the START tile
      if (this.phase === 'ready') {
        if (lane !== nextTile.lane) {
          // Gentle reminder before the run starts instead of punishing before game begins
          this.spawnPopup(lane * LANE_W + LANE_W / 2, BASE_Y - TILE_H * 0.5, '点黑块开始!', '#FF6B81');
          this.activePointers.set(inputKey, { lane, tileId: null });
          return;
        }
        this.phase = 'playing';
      }

      // Validate ordered hit
      const bottomY = this.tileBottomY(nextTile);
      const isVisible = bottomY > -24;

      if (lane === nextTile.lane && isVisible) {
        this.hitTile(nextTile, inputKey);
      } else {
        // 经典/禅模式步进缓动期，85ms 内同列刚消退块防连点误判
        if (
          (this.modeId === 'classic' || this.modeId === 'zen') &&
          this.lastHitLane === lane &&
          performance.now() - (this.lastHitTime || 0) < 85
        ) {
          this.activePointers.set(inputKey, { lane, tileId: null });
          return;
        }
        // White tile mistake!
        const markerY = pointerY !== null ? pointerY : Math.max(80, Math.min(LOGICAL_H - 80, bottomY - TILE_H * 0.5));
        this.triggerFailure('white', '踩到白块啦！', { lane, y: markerY });
      }
    }

    handleLaneUp(inputKey) {
      const info = this.activePointers.get(inputKey);
      if (!info) return;
      this.activePointers.delete(inputKey);

      // Check if any other pointer is still pressing that lane
      let stillPressed = false;
      for (const v of this.activePointers.values()) {
        if (v.lane === info.lane) {
          stillPressed = true;
          break;
        }
      }
      if (!stillPressed && this.keyCaps[info.lane]) {
        this.keyCaps[info.lane].classList.remove('pressed');
      }

      // Release hold tile cleanly
      if (info.tileId) {
        const tile = this.tiles.find((t) => t.id === info.tileId);
        if (tile && tile.state === 'holding') {
          this.finishHoldTile(tile);
        }
      }
    }

    hitTile(tile, inputKey) {
      this.lastHitLane = tile.lane;
      this.lastHitTime = performance.now();
      const song = SONGS[this.songId];
      const midi = song.notes[this.noteCursor % song.notes.length];
      this.noteCursor += 1;

      this.hitCount += 1;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const mult = this.feverLeft > 0 ? 2 : 1;
      const cx = tile.lane * LANE_W + LANE_W / 2;
      const cy = Math.max(80, Math.min(LOGICAL_H - 80, this.tileBottomY(tile) - TILE_H * 0.5));

      if (tile.type === 'hold') {
        tile.state = 'holding';
        tile.holdProgress = 0.12;
        const basePts = 80 * mult;
        this.score += basePts;
        this.audio.playPianoNote(midi, { duration: 1.05, volume: 0.24 });
        this.spawnBurst(cx, cy, '#00E5FF', 10);
        this.spawnPopup(cx, cy - 16, `+${basePts}`, '#00E5FF');
        this.activePointers.set(inputKey, { lane: tile.lane, tileId: tile.id });
      } else {
        tile.state = 'hit';
        tile.hitAnim = 1;
        this.activePointers.set(inputKey, { lane: tile.lane, tileId: null });

        if (tile.type === 'crown') {
          const pts = 500 * mult;
          this.score += pts;
          this.audio.playCrownChime(midi);
          this.spawnBurst(cx, cy, '#FFD84D', 20);
          this.spawnPopup(cx, cy - 16, `👑 +${pts}`, '#FFD84D');
        } else if (tile.type === 'fever') {
          const pts = 200 * mult;
          this.score += pts;
          this.feverLeft = 5.5;
          this.audio.playFeverChord(midi);
          this.spawnBurst(cx, cy, '#FF4D8D', 22);
          this.spawnPopup(cx, cy - 16, '✨ FEVER ×2!', '#FF6B9E');
        } else {
          const pts = 100 * mult;
          this.score += pts;
          this.audio.playPianoNote(midi, { duration: 0.52, volume: 0.22 });
          this.spawnBurst(cx, cy, THEMES[this.themeId].hitGlow, 10);
          if (this.combo > 0 && this.combo % 15 === 0) {
            this.spawnPopup(cx, cy - 16, `${this.combo} COMBO!`, '#F5C451');
          } else {
            this.spawnPopup(cx, cy - 14, `+${pts}`, mult > 1 ? '#FF6B9E' : '#F5C451');
          }
        }
      }

      // Advance step modes immediately
      if (this.modeId === 'classic' || this.modeId === 'zen') {
        this.targetScrollPx = (tile.bottomUnits + tile.heightUnits) * TILE_H;
      }

      // Check Classic 50 victory
      if (this.modeId === 'classic' && this.hitCount >= MODES.classic.targetTiles) {
        const timeBonus = Math.round(Math.max(0, 45 - this.elapsedSec) * 140);
        this.score += timeBonus;
        this.audio.playVictory();
        this.spawnBurst(LOGICAL_W / 2, LOGICAL_H * 0.42, '#FFD84D', 36);
        this.phase = 'ended';
        this.failType = 'victory';
        this.showResult(true, `50 块通关！速度奖励 +${timeBonus}`);
        return;
      }

      this.ensureTilesAhead();
      this.updateHud();
    }

    finishHoldTile(tile) {
      tile.state = 'hit';
      tile.hitAnim = 1;
      const mult = this.feverLeft > 0 ? 2 : 1;
      if (tile.holdProgress >= 0.72) {
        const bonus = 160 * mult;
        this.score += bonus;
        const cx = tile.lane * LANE_W + LANE_W / 2;
        const cy = Math.max(80, Math.min(LOGICAL_H - 80, this.tileTopY(tile) + 40));
        this.spawnBurst(cx, cy, '#FFD84D', 14);
        this.spawnPopup(cx, cy, `PERFECT +${bonus}`, '#FFD84D');
      }
      this.updateHud();
    }

    triggerFailure(type, reason, marker = null, missedId = null) {
      if (this.phase !== 'playing') return;
      this.phase = 'failing';
      this.failType = type;
      this.failReason = reason;
      this.failTimer = 0.68;
      this.mistakeMarker = marker;
      this.missedTileId = missedId;
      this.audio.playError();
      this.feverBanner.classList.remove('active');
    }

    spawnBurst(x, y, color, count) {
      const spawnCount = Math.min(count, MAX_PARTICLES);
      const overflow = this.particles.length + spawnCount - MAX_PARTICLES;
      if (overflow > 0) {
        this.particles.splice(0, overflow);
      }
      for (let i = 0; i < spawnCount; i++) {
        const angle = (Math.PI * 2 * i) / spawnCount + (Math.random() - 0.5) * 0.4;
        const speed = 70 + Math.random() * 170;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 3 + Math.random() * 4.5,
          alpha: 1,
          color
        });
      }
    }

    spawnPopup(x, y, text, color) {
      if (this.popups.length >= MAX_POPUPS) {
        this.popups.splice(0, this.popups.length - MAX_POPUPS + 1);
      }
      this.popups.push({
        x: Math.max(58, Math.min(LOGICAL_W - 58, x)),
        y,
        text,
        color,
        life: 0.72,
        maxLife: 0.72
      });
    }

    update(dt) {
      // Decay lane flashes
      for (let i = 0; i < LANES; i++) {
        if (this.laneFlash[i] > 0) {
          this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 5.2);
        }
      }

      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 340 * dt;
        p.alpha -= dt * 1.9;
        if (p.alpha <= 0) this.particles.splice(i, 1);
      }

      // Popups
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 48 * dt;
        pop.life -= dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }

      // Tile hit fade animations
      for (let i = 0; i < this.tiles.length; i++) {
        const t = this.tiles[i];
        if (t.hitAnim > 0) t.hitAnim = Math.max(0, t.hitAnim - dt * 3.4);
      }

      if (this.phase === 'failing') {
        this.failTimer -= dt;
        if (this.failType === 'missed') {
          // Gently pull back so player clearly sees the missed tile
          this.scrollPx -= 120 * dt;
        }
        if (this.failTimer <= 0) {
          this.phase = 'ended';
          this.showResult(false, this.failReason);
        }
        return;
      }

      if (this.phase !== 'playing') return;

      this.elapsedSec += dt;

      // Fever countdown
      if (this.feverLeft > 0) {
        this.feverLeft = Math.max(0, this.feverLeft - dt);
        this.feverBanner.classList.add('active');
        this.feverTimerEl.textContent = `${this.feverLeft.toFixed(1)}s`;
      } else {
        this.feverBanner.classList.remove('active');
      }

      if (this.modeId === 'arcade') {
        // Smooth progressive speed ramp from 3.15 -> 8.6 tiles/sec
        const targetSpeed = Math.min(8.6, 3.15 + this.hitCount * 0.048 + Math.min(1.6, this.elapsedSec * 0.025));
        this.speedUnits += (targetSpeed - this.speedUnits) * Math.min(1, dt * 4);
        this.scrollPx += this.speedUnits * TILE_H * dt;

        // Update holding tiles
        for (let i = 0; i < this.tiles.length; i++) {
          const tile = this.tiles[i];
          if (tile.state === 'holding') {
            const add = (this.speedUnits / tile.heightUnits) * dt * 1.15;
            tile.holdProgress = Math.min(1, tile.holdProgress + add);
            const targetTicks = Math.floor(tile.holdProgress * 6);
            if (targetTicks > tile.holdPointsGiven) {
              const delta = targetTicks - tile.holdPointsGiven;
              tile.holdPointsGiven = targetTicks;
              this.score += delta * 25 * (this.feverLeft > 0 ? 2 : 1);
            }
            if (tile.holdProgress >= 1) {
              this.finishHoldTile(tile);
            }
          }
        }

        // Check if lowest active tile completely passed the bottom edge
        const nextTile = this.getNextActiveTile();
        if (nextTile && this.tileTopY(nextTile) > LOGICAL_H + 4) {
          nextTile.state = 'missed';
          this.triggerFailure('missed', '漏掉了一个琴键！', null, nextTile.id);
          return;
        }
      } else {
        // Step-advance smooth easing for Classic 50 & Zen 30s
        this.scrollPx += (this.targetScrollPx - this.scrollPx) * Math.min(1, dt * 24);

        if (this.modeId === 'zen') {
          const left = MODES.zen.durationSec - this.elapsedSec;
          if (left <= 0) {
            this.elapsedSec = MODES.zen.durationSec;
            this.audio.playVictory();
            this.spawnBurst(LOGICAL_W / 2, LOGICAL_H * 0.42, '#FFD84D', 36);
            this.phase = 'ended';
            this.failType = 'victory';
            this.showResult(true, '30 秒禅意挑战圆满完成！');
            return;
          }
        }
      }

      this.ensureTilesAhead();
      this.updateHud();
    }

    updateHud() {
      this.hudScore.textContent = String(this.score);
      this.hudCombo.textContent = String(this.combo);

      if (this.modeId === 'arcade') {
        this.hudMetric.textContent = `${this.speedUnits.toFixed(1)}/s`;
        if (this.phase === 'playing') {
          this.stageProgressChip.textContent = `已踩 ${this.hitCount} 键`;
        }
      } else if (this.modeId === 'classic') {
        const rem = Math.max(0, MODES.classic.targetTiles - this.hitCount);
        this.hudMetric.textContent = `${rem} 块`;
        if (this.phase === 'playing') {
          this.stageProgressChip.textContent = `用时 ${this.elapsedSec.toFixed(1)}s`;
        }
      } else {
        const left = Math.max(0, MODES.zen.durationSec - this.elapsedSec);
        this.hudMetric.textContent = `${left.toFixed(1)}s`;
        if (this.phase === 'playing') {
          this.stageProgressChip.textContent = `已踩 ${this.hitCount} 键`;
        }
      }
    }

    showResult(isWin, subtitle) {
      const tps = this.elapsedSec > 0.1 ? (this.hitCount / this.elapsedSec) : 0;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        localStorage.setItem(BEST_KEY, String(this.bestScore));
      }

      const badge = document.getElementById('resultBadge');
      badge.textContent = isWin ? '挑战成功' : '演奏结束';
      badge.classList.toggle('win', isWin);

      document.getElementById('resultTitle').textContent = isWin ? '完美收官！' : (this.failType === 'missed' ? '漏掉琴键啦！' : '踩到白块啦！');
      document.getElementById('resultReason').textContent = subtitle;
      document.getElementById('resScore').textContent = String(this.score);
      document.getElementById('resBest').textContent = `历史最高：${this.bestScore}`;
      document.getElementById('resHits').textContent = String(this.hitCount);
      document.getElementById('resMaxCombo').textContent = String(this.maxCombo);
      document.getElementById('resTps').textContent = `${tps.toFixed(2)}/s`;
      document.getElementById('resTime').textContent = `${this.elapsedSec.toFixed(1)}s`;

      const coinBanner = document.getElementById('resCoinBanner');
      coinBanner.classList.add('hidden');

      if (this.score > 0 && window.PlayroomStore && typeof window.PlayroomStore.submitScore === 'function') {
        try {
          const res = window.PlayroomStore.submitScore('piano-tiles', this.score, {
            modeLabel: MODES[this.modeId].label,
            maxCombo: this.maxCombo,
            tps: Number(tps.toFixed(2))
          });
          const earned = res && res.coins ? res.coins.earned : 0;
          if (earned > 0) {
            coinBanner.textContent = `🪙 本局获得 +${earned} 奶盖币`;
            coinBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.resultModal.classList.remove('hidden');
    }

    // --- Canvas Rendering ---
    render() {
      const ctx = this.ctx;
      const theme = THEMES[this.themeId];
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const scaleX = cw / LOGICAL_W;
      const scaleY = ch / LOGICAL_H;

      ctx.save();
      ctx.scale(scaleX, scaleY);

      // 1. Clean high-contrast ivory/light white-tile background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, theme.bgTop);
      bgGrad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle Fever edge glow
      if (this.feverLeft > 0) {
        const pulse = 0.12 + Math.sin(performance.now() * 0.012) * 0.05;
        const fGrad = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
        fGrad.addColorStop(0, `rgba(255, 77, 141, ${pulse})`);
        fGrad.addColorStop(0.5, `rgba(255, 216, 77, ${pulse})`);
        fGrad.addColorStop(1, `rgba(0, 229, 255, ${pulse})`);
        ctx.fillStyle = fGrad;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // 2. Lane press flashes
      for (let i = 0; i < LANES; i++) {
        if (this.laneFlash[i] > 0) {
          ctx.fillStyle = theme.laneFlash;
          ctx.globalAlpha = this.laneFlash[i];
          ctx.fillRect(i * LANE_W, 0, LANE_W, LOGICAL_H);
          ctx.globalAlpha = 1;
        }
      }

      // 3. Vertical 4-lane dividers
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1.5;
      for (let i = 1; i < LANES; i++) {
        ctx.beginPath();
        ctx.moveTo(i * LANE_W, 0);
        ctx.lineTo(i * LANE_W, LOGICAL_H);
        ctx.stroke();
      }

      // Subtle horizontal guide line at BASE_Y
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, BASE_Y);
      ctx.lineTo(LOGICAL_W, BASE_Y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4. Draw Tiles
      for (let i = 0; i < this.tiles.length; i++) {
        const tile = this.tiles[i];
        const bY = this.tileBottomY(tile);
        const h = tile.heightUnits * TILE_H;
        const tY = bY - h;
        if (tY > LOGICAL_H + 20 || bY < -20) continue;
        this.drawTile(ctx, tile, tile.lane * LANE_W + 3, tY + 2, LANE_W - 6, h - 4, theme);
      }

      // 5. Mistake White-Tile Flash Marker
      if (this.mistakeMarker && this.phase === 'failing') {
        const blink = Math.sin(performance.now() * 0.035) > -0.25;
        if (blink) {
          const mx = this.mistakeMarker.lane * LANE_W + 3;
          const my = Math.max(8, Math.min(LOGICAL_H - TILE_H - 8, this.mistakeMarker.y - TILE_H * 0.5));
          this.roundRectPath(ctx, mx, my, LANE_W - 6, TILE_H - 4, 10);
          ctx.fillStyle = 'rgba(230, 57, 86, 0.88)';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✕', mx + (LANE_W - 6) / 2, my + (TILE_H - 4) / 2);
        }
      }

      // 6. Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Floating Score Popups
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        const alpha = Math.min(1, pop.life / (pop.maxLife * 0.5));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 18, 34, 0.72)';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // 8. Bottom Fever / Danger accent strip
      if (this.phase === 'failing' && this.failType === 'missed') {
        ctx.fillStyle = 'rgba(230, 57, 86, 0.75)';
        ctx.fillRect(0, LOGICAL_H - 10, LOGICAL_W, 10);
      }

      ctx.restore();
    }

    drawTile(ctx, tile, x, y, w, h, theme) {
      const r = 10;

      // Hit state (softly faded confirmed tile)
      if (tile.state === 'hit') {
        ctx.save();
        ctx.globalAlpha = 0.28 + tile.hitAnim * 0.35;
        this.roundRectPath(ctx, x, y, w, h, r);
        ctx.fillStyle = theme.normalHit;
        ctx.fill();
        if (tile.hitAnim > 0.05) {
          ctx.strokeStyle = theme.hitGlow;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
        return;
      }

      // Missed blinking tile
      if (tile.state === 'missed') {
        const blink = Math.sin(performance.now() * 0.035) > -0.2;
        this.roundRectPath(ctx, x, y, w, h, r);
        ctx.fillStyle = blink ? '#E63956' : '#8F1D32';
        ctx.fill();
        return;
      }

      ctx.save();
      this.roundRectPath(ctx, x, y, w, h, r);

      if (tile.type === 'hold') {
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, '#00C2FF');
        grad.addColorStop(1, '#1A4B8C');
        ctx.fillStyle = grad;
        ctx.fill();

        // Progress fill from bottom upward
        if (tile.holdProgress > 0) {
          const fillH = h * tile.holdProgress;
          ctx.save();
          ctx.clip();
          const pGrad = ctx.createLinearGradient(x, y + h - fillH, x, y + h);
          pGrad.addColorStop(0, '#FFE066');
          pGrad.addColorStop(1, '#FF9F1C');
          ctx.fillStyle = pGrad;
          ctx.fillRect(x, y + h - fillH, w, fillH);
          ctx.restore();
        }

        // Center guide rail & circle head
        const cx = x + w / 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, y + 26);
        ctx.lineTo(cx, y + h - 30);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx, y + h - 30, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0D2240';
        ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('按', cx, y + h - 29.5);

        ctx.strokeStyle = '#7CE8FF';
        ctx.lineWidth = 2;
        this.roundRectPath(ctx, x, y, w, h, r);
        ctx.stroke();
      } else if (tile.type === 'fever') {
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, '#FF4D8D');
        grad.addColorStop(0.5, '#FFB800');
        grad.addColorStop(1, '#00E5FF');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#111528';
        ctx.font = '900 14px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('FEVER', x + w / 2, y + h / 2 - 10);
        ctx.font = '900 18px sans-serif';
        ctx.fillText('×2', x + w / 2, y + h / 2 + 12);
      } else if (tile.type === 'crown') {
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, '#FFE066');
        grad.addColorStop(1, '#F08C00');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = '#FFF3BF';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Simple vector crown
        const cx = x + w / 2;
        const cy = y + h / 2 - 10;
        ctx.fillStyle = '#3B2300';
        ctx.beginPath();
        ctx.moveTo(cx - 18, cy + 10);
        ctx.lineTo(cx - 21, cy - 8);
        ctx.lineTo(cx - 8, cy);
        ctx.lineTo(cx, cy - 14);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx + 21, cy - 8);
        ctx.lineTo(cx + 18, cy + 10);
        ctx.closePath();
        ctx.fill();

        ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+500', cx, cy + 26);
      } else {
        // Classic / Themed glossy piano key
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, theme.normalTop);
        grad.addColorStop(1, theme.normalBottom);
        ctx.fillStyle = grad;
        ctx.fill();

        // Top gloss bar
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        this.roundRectPath(ctx, x + 5, y + 5, w - 10, 14, 5);
        ctx.fill();

        // Subtle rim border
        ctx.strokeStyle = theme.normalBorder;
        ctx.lineWidth = 1.5;
        this.roundRectPath(ctx, x, y, w, h, r);
        ctx.stroke();

        if (tile.isStart && this.phase === 'ready') {
          ctx.fillStyle = theme.startText;
          ctx.font = '900 17px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('开始', x + w / 2, y + h / 2 - 8);
          ctx.font = '700 11px sans-serif';
          ctx.globalAlpha = 0.85;
          ctx.fillText('START', x + w / 2, y + h / 2 + 14);
        }
      }

      ctx.restore();
    }

    roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    loop(ts) {
      this.rafId = null;
      if (this.paused || document.hidden) {
        this.lastTs = 0;
        return;
      }
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      this.update(dt);
      this.render();
      if (!this.paused && !document.hidden) {
        this.rafId = requestAnimationFrame((next) => this.loop(next));
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__starlightPiano = new StarlightPianoGame();
  });
})();
