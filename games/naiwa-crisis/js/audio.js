/* ==========================================================================
   《奶蛙危机》音频管理器与 Web Audio 合成音效引擎 (js/audio.js)
   - 挂载现有真实音频：
     1) 大笑奶蛙原声：../laughing-naiwa/assets/finale-laugh.mp3
     2) 袋鼠音波原声：../naiwa-trial/assets/kangaroo-wave.mp3（仅命中主角时播放）
   - 纯原生 Web Audio API 合成零食武器、爆破、布丁、激光与升级音效
   - 全局挂载于 window.CrisisAudio，严禁 ES Module
   ========================================================================== */

(function (global) {
  'use strict';

  var AudioCtx = global.AudioContext || global.webkitAudioContext;

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var noiseBuffer = null;
  var muted = false;
  var unlocked = false;

  // 高频音效节流时间戳（ms）
  var lastPlayMs = {};

  // 大笑奶蛙原声播放器（../laughing-naiwa/assets/finale-laugh.mp3）
  var laughAudio = null;
  var laughFailed = false;
  var laughUnlocked = false;
  var laughPlaying = false;
  var laughLoopDesired = false;
  var laughPausedByGame = false;
  var laughLastTriggerMs = 0;

  // 袋鼠音波原声播放器（../naiwa-trial/assets/kangaroo-wave.mp3）
  var kangarooAudio = null;
  var kangarooFailed = false;
  var kangarooUnlocked = false;
  var kangarooLastPlayMs = 0;

  function nowMs() {
    if (global.performance && typeof global.performance.now === 'function') {
      return global.performance.now();
    }
    return Date.now();
  }

  function canPlay(key, minGapMs) {
    var t = nowMs();
    var prev = lastPlayMs[key] || 0;
    if (t - prev < minGapMs) return false;
    lastPlayMs[key] = t;
    return true;
  }

  function getAudioPaths() {
    var cfg = global.CrisisConfig && global.CrisisConfig.AUDIO_PATHS;
    return {
      finaleLaugh: (cfg && cfg.finaleLaugh) || '../laughing-naiwa/assets/finale-laugh.mp3',
      kangarooWave: (cfg && cfg.kangarooWave) || '../naiwa-trial/assets/kangaroo-wave.mp3'
    };
  }

  function initContext() {
    if (ctx) return ctx;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : 0.78, ctx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
      buildNoiseBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx || noiseBuffer) return;
    try {
      var len = Math.floor(ctx.sampleRate * 1.2);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBuffer = buf;
    } catch (e) {
      noiseBuffer = null;
    }
  }

  function bindAutoDisconnect(sourceNode, extraNodes) {
    if (!sourceNode) return;
    sourceNode.onended = function () {
      try { sourceNode.disconnect(); } catch (e) {}
      if (extraNodes && extraNodes.length) {
        for (var i = 0; i < extraNodes.length; i++) {
          try { extraNodes[i].disconnect(); } catch (e2) {}
        }
      }
    };
  }

  function getOutNode() {
    return compressor || masterGain || (ctx && ctx.destination) || null;
  }

  /* ========================================================================
     真实 MP3 音频挂载（大笑奶蛙原声 & 袋鼠音波原声）
     ======================================================================== */

  function ensureLaughAudio() {
    var AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
    if (laughAudio || laughFailed || !AudioCtor) return laughAudio;
    try {
      var paths = getAudioPaths();
      var a = new AudioCtor(paths.finaleLaugh);
      a.preload = 'auto';
      a.loop = false;
      a.muted = muted;
      a.volume = 0.86;
      a.addEventListener('error', function () {
        laughFailed = true;
      });
      a.addEventListener('ended', function () {
        if (!laughLoopDesired) {
          laughPlaying = false;
        }
      });
      laughAudio = a;
    } catch (e) {
      laughFailed = true;
      laughAudio = null;
    }
    return laughAudio;
  }

  function ensureKangarooAudio() {
    var AudioCtor = global.Audio || (typeof Audio !== 'undefined' ? Audio : null);
    if (kangarooAudio || kangarooFailed || !AudioCtor) return kangarooAudio;
    try {
      var paths = getAudioPaths();
      var a = new AudioCtor(paths.kangarooWave);
      a.preload = 'auto';
      a.loop = false;
      a.muted = muted;
      a.volume = 0.94;
      a.addEventListener('error', function () {
        kangarooFailed = true;
      });
      kangarooAudio = a;
    } catch (e) {
      kangarooFailed = true;
      kangarooAudio = null;
    }
    return kangarooAudio;
  }

  function primeHtmlAudio(audioEl, flagSetter, targetVol) {
    if (!audioEl || typeof audioEl.play !== 'function') return;
    try {
      var prevVol = targetVol || audioEl.volume || 0.88;
      audioEl.volume = 0;
      var p = audioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          try {
            audioEl.pause();
            audioEl.currentTime = 0;
          } catch (e2) {}
          audioEl.volume = prevVol;
          flagSetter(true);
        }).catch(function () {
          audioEl.volume = prevVol;
        });
      }
    } catch (e) {}
  }

  function unlock() {
    var audioCtx = initContext();
    if (audioCtx && audioCtx.state === 'suspended') {
      try {
        audioCtx.resume();
      } catch (e) {}
    }
    if (!unlocked) {
      unlocked = true;
      var la = ensureLaughAudio();
      if (la && !laughUnlocked) {
        primeHtmlAudio(la, function (v) { laughUnlocked = v; }, 0.86);
      }
      var ka = ensureKangarooAudio();
      if (ka && !kangarooUnlocked) {
        primeHtmlAudio(ka, function (v) { kangarooUnlocked = v; }, 0.94);
      }
    }
    return !!audioCtx;
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, ctx.currentTime, 0.02);
      } catch (e) {
        masterGain.gain.value = muted ? 0 : 0.78;
      }
    }
    if (laughAudio) {
      try { laughAudio.muted = muted; } catch (e2) {}
    }
    if (kangarooAudio) {
      try { kangarooAudio.muted = muted; } catch (e3) {}
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // 合成笑声兜底（当真实音频不可用或被拦截时）
  function playLaughFallback(isFinale) {
    if (muted) return;
    var audioCtx = initContext();
    if (!audioCtx || audioCtx.state === 'suspended') return;
    var out = getOutNode();
    if (!out) return;
    var t = audioCtx.currentTime;
    var bursts = isFinale ? 5 : 4;
    for (var i = 0; i < bursts; i++) {
      var st = t + i * 0.13;
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'triangle';
      var baseFreq = (isFinale ? 380 : 330) + (i % 2) * 55;
      o.frequency.setValueAtTime(baseFreq, st);
      o.frequency.exponentialRampToValueAtTime(baseFreq * 1.42, st + 0.05);
      o.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, st + 0.11);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.22, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.12);
      o.connect(g);
      g.connect(out);
      bindAutoDisconnect(o, [g]);
      o.start(st);
      o.stop(st + 0.13);
    }
  }

  /**
   * 播放大笑奶蛙原声（初登场 / 前仰后合狂笑 / 终局回归）
   * @param {Object} opts - { loop?: boolean, rate?: number, volume?: number, restart?: boolean, isFinale?: boolean }
   */
  function playLaugh(opts) {
    var o = opts || {};
    var tMs = nowMs();
    if (!o.force && tMs - laughLastTriggerMs < 650 && laughPlaying && !o.restart) {
      return true;
    }
    laughLastTriggerMs = tMs;
    laughLoopDesired = !!o.loop;
    laughPausedByGame = false;

    if (muted) return false;
    unlock();

    var a = ensureLaughAudio();
    if (!a || laughFailed) {
      playLaughFallback(!!o.isFinale);
      return false;
    }
    try {
      a.muted = muted;
      a.loop = !!o.loop;
      a.volume = typeof o.volume === 'number' ? o.volume : (o.isFinale ? 0.90 : 0.84);
      a.playbackRate = typeof o.rate === 'number' ? o.rate : (o.isFinale ? 1.06 : 1.0);
      if (o.restart || a.paused || a.ended) {
        try { a.currentTime = 0; } catch (e0) {}
      }
      var p = a.play();
      laughPlaying = true;
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          laughPlaying = false;
          playLaughFallback(!!o.isFinale);
        });
      }
      return true;
    } catch (e) {
      laughPlaying = false;
      playLaughFallback(!!o.isFinale);
      return false;
    }
  }

  function stopLaugh() {
    laughLoopDesired = false;
    laughPlaying = false;
    laughPausedByGame = false;
    if (!laughAudio) return;
    try {
      laughAudio.pause();
      laughAudio.currentTime = 0;
    } catch (e) {}
  }

  function pauseLoopingAudio() {
    if (laughAudio && !laughAudio.paused) {
      laughPausedByGame = true;
      try { laughAudio.pause(); } catch (e) {}
    }
  }

  function resumeLoopingAudio() {
    if (laughPausedByGame && laughAudio && !muted && laughPlaying) {
      laughPausedByGame = false;
      try {
        var p = laughAudio.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
  }

  function playKangarooFallback() {
    if (muted) return;
    var audioCtx = initContext();
    if (!audioCtx || audioCtx.state === 'suspended') return;
    var out = getOutNode();
    if (!out) return;
    var t = audioCtx.currentTime;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(460, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.28);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    o.connect(g);
    g.connect(out);
    bindAutoDisconnect(o, [g]);
    o.start(t);
    o.stop(t + 0.32);
  }

  /**
   * 袋鼠音波原声 —— 仅在袋鼠音波有效命中主角时调用！
   */
  function playKangarooHit() {
    if (muted) return false;
    var tMs = nowMs();
    if (tMs - kangarooLastPlayMs < 750) return false;
    kangarooLastPlayMs = tMs;

    unlock();
    var a = ensureKangarooAudio();
    if (!a || kangarooFailed) {
      playKangarooFallback();
      return false;
    }
    try {
      a.muted = muted;
      a.volume = 0.94;
      a.currentTime = 0;
      var p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          playKangarooFallback();
        });
      }
      return true;
    } catch (e) {
      playKangarooFallback();
      return false;
    }
  }

  function stopKangaroo() {
    if (!kangarooAudio) return;
    try {
      kangarooAudio.pause();
      kangarooAudio.currentTime = 0;
    } catch (e) {}
  }

  /* ========================================================================
     Web Audio 合成基础乐器辅助函数
     ======================================================================== */

  function ready() {
    if (muted) return null;
    var c = initContext();
    if (!c) return null;
    if (c.state === 'suspended') {
      try { c.resume(); } catch (e) {}
      if (c.state === 'suspended') return null;
    }
    return c;
  }

  function playNoiseBurst(c, duration, filterType, freqStart, freqEnd, gainPeak, startOffset) {
    if (!noiseBuffer) buildNoiseBuffer();
    if (!noiseBuffer) return;
    var out = getOutNode();
    if (!out) return;
    var t = c.currentTime + (startOffset || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var flt = c.createBiquadFilter();
    flt.type = filterType || 'bandpass';
    flt.frequency.setValueAtTime(freqStart, t);
    if (freqEnd && freqEnd !== freqStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    }
    var g = c.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.014, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(flt);
    flt.connect(g);
    g.connect(out);
    bindAutoDisconnect(src, [flt, g]);
    src.start(t, Math.random() * 0.4, duration + 0.02);
  }

  function playTone(c, type, f0, f1, dur, gainPeak, startOffset) {
    var out = getOutNode();
    if (!out) return;
    var t = c.currentTime + (startOffset || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(25, f0), t);
    if (f1 && f1 !== f0) {
      o.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(out);
    bindAutoDisconnect(o, [g]);
    o.start(t);
    o.stop(t + dur + 0.015);
  }

  /* ========================================================================
     7 把零食武器 & 战斗专属合成音效
     ======================================================================== */

  // 1) 珍珠手枪：清脆的吸管啵啵击发
  function playPearlPistol() {
    if (!canPlay('pistol', 45)) return;
    var c = ready();
    if (!c) return;
    var jitter = 0.94 + Math.random() * 0.12;
    playTone(c, 'triangle', 680 * jitter, 175 * jitter, 0.085, 0.24, 0);
    playTone(c, 'sine', 1120 * jitter, 420 * jitter, 0.045, 0.14, 0);
    playNoiseBurst(c, 0.04, 'highpass', 2200, 1200, 0.11, 0);
  }

  // 2) 连射珍珠机枪：紧凑轻脆连珠
  function playPearlUzi() {
    if (!canPlay('uzi', 52)) return;
    var c = ready();
    if (!c) return;
    var jitter = 0.92 + Math.random() * 0.16;
    playTone(c, 'triangle', 840 * jitter, 240 * jitter, 0.06, 0.17, 0);
    playNoiseBurst(c, 0.032, 'bandpass', 2600, 1600, 0.09, 0);
  }

  // 3) 爆米花霰弹：砰砰焦糖重击 + 酥脆噼啪
  function playPopcornShotgun() {
    if (!canPlay('shotgun', 90)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 240, 58, 0.16, 0.34, 0);
    playTone(c, 'sawtooth', 420, 110, 0.09, 0.16, 0);
    playNoiseBurst(c, 0.15, 'bandpass', 1500, 460, 0.26, 0);
    // 爆米花二次脆响
    playTone(c, 'triangle', 980, 480, 0.04, 0.10, 0.045);
    playTone(c, 'triangle', 1240, 620, 0.035, 0.08, 0.085);
  }

  // 4a) 放置高压可乐罐：金属罐咚声 + 轻微嘶气
  function playColaPlace() {
    if (!canPlay('cola_place', 80)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 290, 145, 0.10, 0.22, 0);
    playTone(c, 'triangle', 720, 540, 0.07, 0.11, 0.01);
    playNoiseBurst(c, 0.08, 'highpass', 3800, 2600, 0.09, 0.03);
  }

  // 4b) 高压可乐罐开盖喷气轰爆（支持连锁递增音高与冲击感）
  function playColaExplode(chainDepth) {
    if (!canPlay('cola_boom', 55)) return;
    var c = ready();
    if (!c) return;
    var depth = Math.min(4, Math.max(0, chainDepth || 0));
    var pitchBoost = 1 + depth * 0.07;

    // 拉环喷气嘶声
    playNoiseBurst(c, 0.10, 'highpass', 3600 * pitchBoost, 1800, 0.20, 0);
    // 巨型低频气浪轰爆
    playTone(c, 'sine', 160 * pitchBoost, 34, 0.36, 0.44, 0.02);
    playTone(c, 'sawtooth', 120 * pitchBoost, 38, 0.24, 0.18, 0.02);
    playNoiseBurst(c, 0.32, 'lowpass', 1250, 220, 0.34, 0.02);
    // 汽水气泡飞溅声
    playNoiseBurst(c, 0.26, 'bandpass', 4200, 2200, 0.13, 0.08);
    playTone(c, 'sine', 960 * pitchBoost, 1520 * pitchBoost, 0.06, 0.09, 0.12);
  }

  // 5a) 投掷脆片手雷
  function playGrenadeThrow() {
    if (!canPlay('grenade_throw', 90)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 340, 720, 0.13, 0.16, 0);
    playNoiseBurst(c, 0.10, 'bandpass', 1800, 900, 0.08, 0.01);
  }

  // 5b) 脆片手雷落地酥脆炸裂
  function playChipExplode() {
    if (!canPlay('chip_boom', 60)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 210, 48, 0.24, 0.34, 0);
    playNoiseBurst(c, 0.22, 'bandpass', 2400, 520, 0.28, 0);
    playTone(c, 'square', 880, 320, 0.06, 0.11, 0.02);
    playNoiseBurst(c, 0.12, 'highpass', 3400, 1900, 0.16, 0.04);
  }

  // 6a) 放置焦糖布丁路障：Q 弹 duang-duang 声
  function playPuddingPlace() {
    if (!canPlay('pudding_place', 80)) return;
    var c = ready();
    if (!c) return;
    var out = getOutNode();
    if (!out) return;
    var t = c.currentTime;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(410, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.14);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.21);
    o.frequency.exponentialRampToValueAtTime(270, t + 0.28);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    o.connect(g);
    g.connect(out);
    bindAutoDisconnect(o, [g]);
    o.start(t);
    o.stop(t + 0.32);
  }

  // 6b) 布丁墙受击/弹怪 Q 弹声
  function playPuddingBounce() {
    if (!canPlay('pudding_hit', 75)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 240, 390, 0.07, 0.14, 0);
    playTone(c, 'sine', 390, 220, 0.09, 0.11, 0.06);
  }

  // 7) 奶昔激光炮：冰沙充能贯穿射线
  function playMilkshakeRail() {
    if (!canPlay('rail', 110)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sawtooth', 1480, 210, 0.26, 0.22, 0);
    playTone(c, 'sine', 920, 1760, 0.09, 0.18, 0);
    playTone(c, 'triangle', 260, 72, 0.24, 0.28, 0.01);
    playNoiseBurst(c, 0.22, 'bandpass', 3200, 900, 0.18, 0.01);
  }

  // Boss 炮弹发射
  function playBossShot() {
    if (!canPlay('boss_shot', 95)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sawtooth', 180, 56, 0.18, 0.24, 0);
    playNoiseBurst(c, 0.12, 'lowpass', 900, 260, 0.16, 0);
  }

  // Boss 降临警报
  function playBossWarning() {
    if (!canPlay('boss_warn', 400)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sawtooth', 320, 260, 0.18, 0.18, 0);
    playTone(c, 'sawtooth', 320, 260, 0.18, 0.18, 0.24);
    playTone(c, 'triangle', 140, 70, 0.36, 0.24, 0);
  }

  // 击败阶段 Boss 荣耀号角
  function playBossDefeat() {
    if (!canPlay('boss_defeat', 300)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sine', 140, 38, 0.34, 0.34, 0);
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone(c, 'triangle', notes[i], notes[i] * 1.01, 0.22, 0.20, 0.06 + i * 0.08);
    }
  }

  // 命中敌人 / 暴击
  function playHit(isCrit) {
    if (!canPlay(isCrit ? 'crit' : 'hit', 42)) return;
    var c = ready();
    if (!c) return;
    if (isCrit) {
      playTone(c, 'triangle', 1040, 1480, 0.07, 0.16, 0);
      playTone(c, 'sine', 640, 320, 0.06, 0.14, 0);
    } else {
      playTone(c, 'triangle', 460 + Math.random() * 80, 210, 0.045, 0.10, 0);
    }
  }

  // 主角受击
  function playPlayerHit() {
    if (!canPlay('player_hit', 140)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'sawtooth', 220, 72, 0.18, 0.28, 0);
    playNoiseBurst(c, 0.12, 'lowpass', 1100, 300, 0.20, 0);
  }

  // 主角翻滚
  function playRoll() {
    if (!canPlay('roll', 120)) return;
    var c = ready();
    if (!c) return;
    playNoiseBurst(c, 0.13, 'bandpass', 1200, 480, 0.14, 0);
    playTone(c, 'sine', 280, 520, 0.10, 0.10, 0);
  }

  // 拾取补给 / 经验核 / 解锁武器
  function playPickup(kind) {
    if (!canPlay('pickup_' + (kind || 'any'), 55)) return;
    var c = ready();
    if (!c) return;
    if (kind === 'weapon_crate' || kind === 'exp_core') {
      playTone(c, 'triangle', 587.3, 880, 0.12, 0.22, 0);
      playTone(c, 'triangle', 880, 1174.6, 0.18, 0.22, 0.09);
    } else if (kind === 'heal') {
      playTone(c, 'sine', 523.25, 783.99, 0.14, 0.18, 0);
      playTone(c, 'sine', 783.99, 1046.5, 0.16, 0.16, 0.08);
    } else {
      playTone(c, 'triangle', 660, 990, 0.09, 0.15, 0);
    }
  }

  // 升级提示音
  function playLevelUp() {
    if (!canPlay('levelup', 260)) return;
    var c = ready();
    if (!c) return;
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < notes.length; i++) {
      playTone(c, 'triangle', notes[i], notes[i], 0.18, 0.19, i * 0.065);
    }
  }

  // 切换武器
  function playWeaponSwitch() {
    if (!canPlay('switch', 45)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'triangle', 520, 740, 0.05, 0.12, 0);
  }

  // 空弹咔哒
  function playEmptyClick() {
    if (!canPlay('empty', 180)) return;
    var c = ready();
    if (!c) return;
    playTone(c, 'square', 220, 140, 0.035, 0.09, 0);
  }

  // 通关胜利 / 战败
  function playVictory() {
    var c = ready();
    if (!c) return;
    var chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    for (var i = 0; i < chord.length; i++) {
      playTone(c, 'triangle', chord[i], chord[i], 0.28, 0.18, i * 0.08);
    }
  }

  function playGameOver() {
    var c = ready();
    if (!c) return;
    var notes = [392.0, 349.23, 311.13, 261.63];
    for (var i = 0; i < notes.length; i++) {
      playTone(c, 'sawtooth', notes[i], notes[i] * 0.96, 0.24, 0.14, i * 0.13);
    }
  }

  global.CrisisAudio = {
    unlock: unlock,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted,

    // 真实语音接口
    playLaugh: playLaugh,
    stopLaugh: stopLaugh,
    isLaughPlaying: function () { return laughPlaying; },
    pauseLoopingAudio: pauseLoopingAudio,
    resumeLoopingAudio: resumeLoopingAudio,
    playKangarooHit: playKangarooHit,
    stopKangaroo: stopKangaroo,

    // 武器与战斗合成音效
    playPearlPistol: playPearlPistol,
    playPearlUzi: playPearlUzi,
    playPopcornShotgun: playPopcornShotgun,
    playColaPlace: playColaPlace,
    playColaExplode: playColaExplode,
    playGrenadeThrow: playGrenadeThrow,
    playChipExplode: playChipExplode,
    playPuddingPlace: playPuddingPlace,
    playPuddingBounce: playPuddingBounce,
    playMilkshakeRail: playMilkshakeRail,
    playBossShot: playBossShot,
    playBossWarning: playBossWarning,
    playBossDefeat: playBossDefeat,
    playHit: playHit,
    playPlayerHit: playPlayerHit,
    playRoll: playRoll,
    playPickup: playPickup,
    playLevelUp: playLevelUp,
    playWeaponSwitch: playWeaponSwitch,
    playEmptyClick: playEmptyClick,
    playVictory: playVictory,
    playGameOver: playGameOver
  };
})(window);
