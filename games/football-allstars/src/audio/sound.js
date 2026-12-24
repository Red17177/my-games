(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 纯 Web Audio 球场程序化音效系统（零外部音频文件）
   * - 首次用户交互自动创建并 resume AudioContext
   * - 支持 playEvents(events, tick) 带 tick 去重与高频防抖
   * - 支持 toggleMute() / setMuted(bool) / isMuted() / suspend() / resume()
   */
  var audioCtx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var isMutedState = false;
  var unlockBound = false;
  var lastPlayedTick = -1;
  var lastBounceMs = 0;

  var MASTER_VOLUME = 0.72;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getAudioContextCtor() {
    if (typeof root === 'undefined') return null;
    return root.AudioContext || root.webkitAudioContext || null;
  }

  function createNoiseBuffer(ctx) {
    var sampleRate = ctx.sampleRate || 44100;
    var length = Math.floor(sampleRate * 2.0);
    var buffer = ctx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try { var p = audioCtx.resume(); if (p && p.catch) p.catch(function () {}); } catch (_) {}
      }
      return audioCtx;
    }

    var Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      audioCtx = new Ctor();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(isMutedState ? 0 : MASTER_VOLUME, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);
      noiseBuffer = createNoiseBuffer(audioCtx);
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try { var p = audioCtx.resume(); if (p && p.catch) p.catch(function () {}); } catch (_) {}
      }
      return audioCtx;
    } catch (_err2) {
      audioCtx = null;
      masterGain = null;
      return null;
    }
  }

  function onUserGesture() {
    ensureContext();
  }

  function bindAutoUnlock() {
    if (unlockBound || typeof root === 'undefined' || typeof root.addEventListener !== 'function') return;
    unlockBound = true;
    root.addEventListener('pointerdown', onUserGesture, { passive: true });
    root.addEventListener('keydown', onUserGesture, { passive: true });
    root.addEventListener('touchstart', onUserGesture, { passive: true });
  }

  function setMuted(muted) {
    isMutedState = Boolean(muted);
    if (audioCtx && masterGain) {
      try {
        var now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(isMutedState ? 0 : MASTER_VOLUME, now, 0.02);
      } catch (_err) {
        // Ignore audio scheduling failure
      }
    }
    return isMutedState;
  }

  function toggleMute() {
    return setMuted(!isMutedState);
  }

  function isMuted() {
    return isMutedState;
  }

  function suspend() {
    if (audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
      try {
        audioCtx.suspend();
      } catch (_err) {
        // Ignore
      }
    }
  }

  function resume() {
    if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      try { var p = audioCtx.resume(); if (p && p.catch) p.catch(function () {}); } catch (_) {}
    }
  }

  /**
   * 辅助：合成哨声段（双频微差 + 滚珠颤音 + 轻气息噪声）
   */
  function scheduleWhistleBurst(ctx, startTime, duration, baseFreq, gainPeak) {
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    var env = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq, startTime);
    osc2.frequency.setValueAtTime(baseFreq * 1.024, startTime);

    // 哨内滚珠 34Hz 颤音
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(34, startTime);
    lfoGain.gain.setValueAtTime(42, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.02);
    env.gain.setValueAtTime(gainPeak * 0.9, startTime + Math.max(0.03, duration - 0.05));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    var mix2 = ctx.createGain();
    mix2.gain.setValueAtTime(0.28, startTime);

    osc1.connect(env);
    osc2.connect(mix2);
    mix2.connect(env);
    env.connect(masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    lfo.start(startTime);

    var stopTime = startTime + duration + 0.02;
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    lfo.stop(stopTime);
  }

  function playWhistleStart(ctx, now) {
    scheduleWhistleBurst(ctx, now, 0.24, 2860, 0.24);
  }

  function playWhistleGoal(ctx, now) {
    scheduleWhistleBurst(ctx, now, 0.64, 2980, 0.28);
  }

  function playWhistleEnd(ctx, now) {
    scheduleWhistleBurst(ctx, now, 0.16, 2840, 0.24);
    scheduleWhistleBurst(ctx, now + 0.22, 0.16, 2880, 0.24);
    scheduleWhistleBurst(ctx, now + 0.45, 0.56, 2940, 0.28);
  }

  function playPass(ctx, now) {
    // 利落闷脆触球声
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.095);

    if (noiseBuffer) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuffer;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.Q.setValueAtTime(1.4, now);
      var nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.14, now);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      n.connect(filter);
      filter.connect(nEnv);
      nEnv.connect(masterGain);
      n.start(now);
      n.stop(now + 0.055);
    }
  }

  function playShot(ctx, now, power) {
    var p = clamp(typeof power === 'number' && isFinite(power) ? power : 0.7, 0.15, 1.0);

    // 随 power 变化的厚重低频重炮冲击
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160 + p * 55, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.15 + p * 0.05);

    var peak = 0.34 + p * 0.32;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + p * 0.06);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.26);

    // 皮革爆裂中频冲击噪声
    if (noiseBuffer) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(700 + p * 700, now);
      bp.Q.setValueAtTime(1.1, now);

      var nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.16 + p * 0.22, now);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.09 + p * 0.04);

      n.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(masterGain);
      n.start(now);
      n.stop(now + 0.15);
    }
  }

  function playBounce(ctx, now, intensity) {
    var nowMs = Date.now();
    if (nowMs - lastBounceMs < 65) return;
    lastBounceMs = nowMs;

    var amt = clamp(typeof intensity === 'number' && isFinite(intensity) ? intensity : 0.5, 0.15, 1.0);
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11 * amt, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  function playTackle(ctx, now) {
    if (!noiseBuffer) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1050, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.22);
    bp.Q.setValueAtTime(1.6, now);

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    n.connect(bp);
    bp.connect(env);
    env.connect(masterGain);
    n.start(now);
    n.stop(now + 0.26);
  }

  function playStealOrSave(ctx, now, isSave) {
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isSave ? 260 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    if (noiseBuffer) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(isSave ? 1850 : 1450, now);
      hp.Q.setValueAtTime(2.0, now);

      var nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.18, now);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      n.connect(hp);
      hp.connect(nEnv);
      nEnv.connect(masterGain);
      n.start(now);
      n.stop(now + 0.07);
    }
  }

  function playPost(ctx, now) {
    // 高 Q 值金属门柱当啷回响
    var freqs = [660, 1085, 1840];
    var gains = [0.26, 0.18, 0.11];
    var decays = [0.52, 0.42, 0.30];

    for (var i = 0; i < freqs.length; i++) {
      var osc = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var env = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], now);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freqs[i], now);
      bp.Q.setValueAtTime(22, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gains[i], now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + decays[i]);

      osc.connect(bp);
      bp.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + decays[i] + 0.03);
    }
  }

  function playNet(ctx, now) {
    if (!noiseBuffer) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(1250, now + 0.22);
    bp.Q.setValueAtTime(1.3, now);

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    n.connect(bp);
    bp.connect(env);
    env.connect(masterGain);
    n.start(now);
    n.stop(now + 0.26);
  }

  function playGoalCrowd(ctx, now) {
    if (!noiseBuffer) return;

    // 球场观众欢呼浪潮：低中频人声底浪 + 高亮欢呼层
    var layers = [
      { freqStart: 420, freqPeak: 680, q: 0.9, gain: 0.28, dur: 1.9 },
      { freqStart: 1050, freqPeak: 1650, q: 1.4, gain: 0.16, dur: 1.6 }
    ];

    for (var i = 0; i < layers.length; i++) {
      var cfg = layers[i];
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(cfg.freqStart, now);
      bp.frequency.linearRampToValueAtTime(cfg.freqPeak, now + 0.45);
      bp.frequency.linearRampToValueAtTime(cfg.freqStart * 0.9, now + cfg.dur);
      bp.Q.setValueAtTime(cfg.q, now);

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(cfg.gain, now + 0.28);
      env.gain.setValueAtTime(cfg.gain * 0.88, now + 0.95);
      env.gain.exponentialRampToValueAtTime(0.0001, now + cfg.dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(masterGain);

      src.start(now);
      src.stop(now + cfg.dur + 0.05);
    }
  }

  function scheduleTone(ctx, startTime, dur, type, fStart, fEnd, peak) {
    var osc = ctx.createOscillator();
    var env = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(fStart, startTime);
    if (typeof fEnd === 'number' && fEnd > 0 && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur);
    }
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + Math.min(0.015, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(env);
    env.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  function scheduleNoiseSweep(ctx, startTime, dur, fStart, fEnd, q, peak) {
    if (!noiseBuffer) return;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fStart, startTime);
    if (typeof fEnd === 'number' && fEnd > 0 && fEnd !== fStart) {
      bp.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur);
    }
    bp.Q.setValueAtTime(q || 1.4, startTime);
    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + Math.min(0.02, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(bp);
    bp.connect(env);
    env.connect(masterGain);
    src.start(startTime);
    src.stop(startTime + dur + 0.03);
  }

  /**
   * 门将大脚吊射开球音效：厚实饱满的“嘭——呼”（低频击球声 + 轻微升空风声）
   */
  function playGkPunt(ctx, now) {
    // 1. 厚实低频击球主冲击（嘭）
    scheduleTone(ctx, now, 0.24, 'triangle', 175, 34, 0.36);
    scheduleTone(ctx, now, 0.16, 'sine', 120, 42, 0.24);
    scheduleNoiseSweep(ctx, now, 0.09, 920, 360, 1.1, 0.22);

    // 2. 轻微升空风声尾韵（——呼）
    scheduleNoiseSweep(ctx, now + 0.04, 0.34, 420, 1550, 1.5, 0.15);
    scheduleTone(ctx, now + 0.05, 0.26, 'sine', 240, 520, 0.05);
  }

  /**
   * 14 位全明星专属技能 & 普通球员疾风冲刺差异化 Web Audio 合成音效（音量克制不刺耳）
   */
  function playStarSkill(ctx, now, ev) {
    // 普通球员「冲刺加速」：短促轻快的疾风冲刺音
    if (ev && (ev.mode === 'generic_sprint' || ev.skillId === 'generic_sprint')) {
      scheduleNoiseSweep(ctx, now, 0.16, 720, 2150, 1.8, 0.14);
      scheduleTone(ctx, now, 0.11, 'sine', 420, 680, 0.08);
      return;
    }

    var starId = (ev && ev.starId) || '';

    switch (starId) {
      case 'ronaldo':
        // 红金重炮低频轰鸣 + 火焰爆裂
        scheduleTone(ctx, now, 0.26, 'triangle', 150, 38, 0.28);
        scheduleNoiseSweep(ctx, now, 0.16, 1200, 420, 1.2, 0.18);
        scheduleTone(ctx, now + 0.03, 0.18, 'sine', 523, 784, 0.11);
        break;
      case 'haaland':
        // 冰蓝霸体低频震荡 + 电弧爆响
        scheduleTone(ctx, now, 0.28, 'triangle', 128, 34, 0.28);
        scheduleNoiseSweep(ctx, now, 0.18, 2200, 650, 2.2, 0.16);
        scheduleTone(ctx, now + 0.02, 0.12, 'sawtooth', 880, 320, 0.07);
        break;
      case 'kane':
        // 精准准星双锁音 + 扎实射门冲击
        scheduleTone(ctx, now, 0.07, 'sine', 1320, 1320, 0.12);
        scheduleTone(ctx, now + 0.06, 0.09, 'sine', 1760, 1760, 0.13);
        scheduleTone(ctx, now + 0.04, 0.19, 'triangle', 155, 48, 0.22);
        break;
      case 'mbappe':
        // 超音速音爆冲刺疾风
        scheduleNoiseSweep(ctx, now, 0.22, 480, 2400, 1.5, 0.20);
        scheduleTone(ctx, now, 0.14, 'triangle', 190, 62, 0.18);
        break;
      case 'messi':
        // 天蓝星辰清澈琶音 + 丝滑风声
        scheduleTone(ctx, now, 0.13, 'sine', 659, 659, 0.11);
        scheduleTone(ctx, now + 0.055, 0.14, 'sine', 880, 880, 0.11);
        scheduleTone(ctx, now + 0.11, 0.20, 'triangle', 1318, 1318, 0.12);
        scheduleNoiseSweep(ctx, now, 0.16, 1500, 2600, 1.8, 0.08);
        break;
      case 'neymar':
      case 'vinicius':
        // 巴西桑巴灵动双闪步疾风 + 轻快三连音
        scheduleNoiseSweep(ctx, now, 0.15, 950, 2100, 1.6, 0.15);
        scheduleTone(ctx, now, 0.08, 'triangle', 587, 659, 0.11);
        scheduleTone(ctx, now + 0.055, 0.09, 'triangle', 740, 880, 0.11);
        scheduleTone(ctx, now + 0.11, 0.12, 'sine', 880, 1046, 0.11);
        break;
      case 'yamal':
        // 巴萨弯月弧光切风声 + 清亮上扬泛音
        scheduleNoiseSweep(ctx, now, 0.20, 1750, 680, 1.8, 0.16);
        scheduleTone(ctx, now + 0.02, 0.16, 'sine', 784, 1175, 0.12);
        break;
      case 'bellingham':
        // 皇马白金大范围统治和弦 + 沉稳低频脉动
        scheduleTone(ctx, now, 0.24, 'triangle', 146, 73, 0.18);
        scheduleTone(ctx, now, 0.30, 'sine', 293.7, 293.7, 0.10);
        scheduleTone(ctx, now + 0.03, 0.28, 'sine', 440, 440, 0.10);
        scheduleTone(ctx, now + 0.06, 0.26, 'triangle', 587.3, 587.3, 0.11);
        break;
      case 'exam_king':
        // 做题王清脆粉笔划痕 + 满分打勾双叮音
        scheduleNoiseSweep(ctx, now, 0.075, 2500, 3100, 3.2, 0.11);
        scheduleTone(ctx, now + 0.05, 0.10, 'triangle', 1046.5, 1046.5, 0.13);
        scheduleTone(ctx, now + 0.12, 0.18, 'sine', 1568, 1568, 0.14);
        break;
      case 'big_fat_fish':
        // 海蓝水花浪涌 + 三连清脆水泡音
        scheduleNoiseSweep(ctx, now, 0.24, 850, 2100, 1.3, 0.15);
        scheduleTone(ctx, now + 0.01, 0.09, 'sine', 380, 760, 0.12);
        scheduleTone(ctx, now + 0.07, 0.09, 'sine', 490, 960, 0.12);
        scheduleTone(ctx, now + 0.13, 0.10, 'sine', 620, 1180, 0.11);
        break;
      case 'naiwa':
        // 奶蛙 Q 弹果冻回弹音 + 奶白冒泡音
        scheduleTone(ctx, now, 0.17, 'sine', 210, 470, 0.20);
        scheduleTone(ctx, now + 0.07, 0.14, 'sine', 430, 280, 0.13);
        scheduleTone(ctx, now + 0.11, 0.08, 'sine', 560, 980, 0.11);
        break;
      case 'stinky_penguin':
        // 冰面滑行清冽风声 + 冰晶微响
        scheduleNoiseSweep(ctx, now, 0.26, 2600, 1150, 2.0, 0.15);
        scheduleTone(ctx, now + 0.03, 0.14, 'sine', 1760, 1660, 0.08);
        scheduleTone(ctx, now + 0.09, 0.15, 'sine', 2349, 2217, 0.07);
        break;
      case 'hajimi_cat':
        // 三连轻快猫爪疾风 + 俏皮小猫扬调
        scheduleNoiseSweep(ctx, now, 0.08, 1600, 2600, 1.8, 0.13);
        scheduleNoiseSweep(ctx, now + 0.055, 0.08, 1800, 2800, 1.8, 0.13);
        scheduleNoiseSweep(ctx, now + 0.11, 0.09, 2000, 3000, 1.8, 0.14);
        scheduleTone(ctx, now + 0.03, 0.12, 'sine', 880, 1340, 0.09);
        break;
      default:
        scheduleNoiseSweep(ctx, now, 0.16, 900, 1900, 1.5, 0.14);
        scheduleTone(ctx, now, 0.16, 'triangle', 440, 660, 0.13);
        break;
    }
  }

  function playSingleEvent(ctx, ev) {
    var type = typeof ev === 'string' ? ev : (ev && ev.type);
    if (!type) return;

    var now = ctx.currentTime;
    switch (type) {
      case 'whistle_start':
        playWhistleStart(ctx, now);
        break;
      case 'whistle_goal':
        playWhistleGoal(ctx, now);
        break;
      case 'whistle_end':
        playWhistleEnd(ctx, now);
        break;
      case 'pass':
        playPass(ctx, now);
        break;
      case 'shot':
        playShot(ctx, now, ev && ev.power);
        break;
      case 'bounce':
        playBounce(ctx, now, ev && (ev.intensity !== undefined ? ev.intensity : ev.power));
        break;
      case 'tackle':
        playTackle(ctx, now);
        break;
      case 'steal':
        playStealOrSave(ctx, now, false);
        break;
      case 'save':
        playStealOrSave(ctx, now, true);
        break;
      case 'post':
        playPost(ctx, now);
        break;
      case 'net':
        playNet(ctx, now);
        break;
      case 'goal':
        playGoalCrowd(ctx, now);
        break;
      case 'gk_punt':
        playGkPunt(ctx, now);
        break;
      case 'star_skill':
        playStarSkill(ctx, now, ev);
        break;
      default:
        break;
    }
  }

  /**
   * 播放本帧仿真事件列表（带 tick 去重，防重复发声）
   */
  function playEvents(events, tick) {
    if (!Array.isArray(events) || events.length === 0) return;

    if (typeof tick === 'number' && Number.isFinite(tick)) {
      if (tick === lastPlayedTick) return;
      lastPlayedTick = tick;
    }

    if (isMutedState) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    var playedTypesThisTick = Object.create(null);
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var t = typeof ev === 'string' ? ev : (ev && ev.type);
      var dedupeKey = t === 'star_skill' ? ('star_skill:' + ((ev && (ev.playerId || ev.starId || ev.mode)) || '')) : t;
      if (!t || playedTypesThisTick[dedupeKey]) continue;
      playedTypesThisTick[dedupeKey] = true;
      try {
        playSingleEvent(ctx, ev);
      } catch (_err) {
        // Never break game loop on audio errors
      }
    }
  }

  function init() {
    bindAutoUnlock();
  }

  bindAutoUnlock();

  FAS.Sound = {
    init: init,
    unlock: ensureContext,
    playEvents: playEvents,
    toggleMute: toggleMute,
    setMuted: setMuted,
    isMuted: isMuted,
    suspend: suspend,
    resume: resume
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
