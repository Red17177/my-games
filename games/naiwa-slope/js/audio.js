/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope v3) — 纯 Web Audio 程序化合成音效引擎 (js/audio.js)
 * ----------------------------------------------------------------------------
 * - 零外部音频依赖，100% 纯 Web Audio 合成
 * - 纯原生 ES5+ IIFE，严禁 ES Module，严禁使用画布阴影模糊
 * - 全局挂载: window.NSAudio
 * - 静音状态下绝对零发声；任意移动端/浏览器异常均 try/catch 兜底，绝不阻塞主循环
 * ============================================================================ */
(function (global) {
  'use strict';

  var MUTE_STORAGE_KEY = 'naiwa_slope_muted_v3';

  // 连吃金币递升清脆五声音阶（C5 -> C7）
  var COIN_SCALE_HZ = [
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98, 1760.00, 2093.00
  ];

  // 后空翻成圈爽脆主音基准（按连击递升）
  var FLIP_ROOT_HZ = [
    440.00, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880.00
  ];

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var muted = false;

  // 若调用方未显式传 streak，内部自动维护金币连吃计数
  var internalCoinStreak = 0;
  var lastCoinAtSec = -999;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function safeTimeNow() {
    try {
      if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
        return performance.now() * 0.001;
      }
      return Date.now() * 0.001;
    } catch (e) {
      return 0;
    }
  }

  function loadMutePref() {
    try {
      if (global.localStorage) {
        muted = global.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      }
    } catch (e) {
      muted = false;
    }
  }

  function saveMutePref() {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch (e) {
      // 忽略无痕/受限存储环境
    }
  }

  function buildNoiseBuffer(audioCtx) {
    try {
      var sr = audioCtx.sampleRate || 44100;
      var len = Math.floor(sr * 1.2);
      var buf = audioCtx.createBuffer(1, len, sr);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      return buf;
    } catch (e) {
      return null;
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    try {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.85;
      masterGain.connect(ctx.destination);
      noiseBuffer = buildNoiseBuffer(ctx);
      return ctx;
    } catch (e) {
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
      return null;
    }
  }

  // 静音时直接短路返回 null，彻底保证零节点创建、零发声
  function getPlayableCtx() {
    if (muted) return null;
    var c = ensureContext();
    if (!c || !masterGain) return null;
    try {
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        var p = c.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      }
    } catch (e) {
      // 忽略自动播放策略异常
    }
    return c;
  }

  // 通用安全音色合成原语
  function scheduleTone(c, opts) {
    var start = opts.start !== undefined ? opts.start : c.currentTime;
    var dur = Math.max(0.02, opts.duration || 0.12);
    var freqStart = Math.max(20, opts.freqStart || 440);
    var freqEnd = Math.max(20, opts.freqEnd !== undefined ? opts.freqEnd : freqStart);
    var peakGain = clamp(opts.gain || 0.2, 0.001, 0.9);
    var attack = clamp(opts.attack || 0.006, 0.001, dur * 0.4);

    var osc = c.createOscillator();
    var g = c.createGain();

    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      if (opts.linearFreq) {
        osc.frequency.linearRampToValueAtTime(freqEnd, start + dur);
      } else {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
      }
    }

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peakGain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(g);
    g.connect(masterGain);

    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function scheduleNoise(c, opts) {
    if (!noiseBuffer) return;
    var start = opts.start !== undefined ? opts.start : c.currentTime;
    var dur = Math.max(0.02, opts.duration || 0.16);
    var peakGain = clamp(opts.gain || 0.22, 0.001, 0.9);
    var attack = clamp(opts.attack || 0.005, 0.001, dur * 0.4);

    var src = c.createBufferSource();
    src.buffer = noiseBuffer;

    var filter = c.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    var fStart = Math.max(40, opts.freqStart || 1000);
    var fEnd = Math.max(40, opts.freqEnd !== undefined ? opts.freqEnd : fStart);
    filter.frequency.setValueAtTime(fStart, start);
    if (fEnd !== fStart) {
      filter.frequency.exponentialRampToValueAtTime(fEnd, start + dur);
    }
    if (typeof opts.q === 'number') {
      filter.Q.setValueAtTime(Math.max(0.1, opts.q), start);
    }

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peakGain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);

    src.start(start);
    src.stop(start + dur + 0.02);
  }

  // --------------------------------------------------------------------------
  // 公共控制接口：unlock / setMuted / isMuted
  // --------------------------------------------------------------------------
  function unlock() {
    try {
      var c = ensureContext();
      if (!c) return false;
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        var p = c.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      }
      // iOS Safari 解锁保险：播放 1 帧静默缓冲
      var silent = c.createBuffer(1, 1, c.sampleRate || 22050);
      var src = c.createBufferSource();
      src.buffer = silent;
      src.connect(c.destination);
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  function setMuted(b) {
    try {
      muted = Boolean(b);
      saveMutePref();
      if (masterGain && ctx) {
        var now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(muted ? 0 : 0.85, now);
      }
    } catch (e) {
      muted = Boolean(b);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  // --------------------------------------------------------------------------
  // 音效方法（全部 try/catch 兜底 + 静音零发声）
  // --------------------------------------------------------------------------

  /**
   * 清脆弹跳
   */
  function playJump() {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      scheduleTone(c, {
        type: 'triangle',
        start: t,
        duration: 0.13,
        freqStart: 270,
        freqEnd: 640,
        gain: 0.24,
        attack: 0.005
      });
      scheduleTone(c, {
        type: 'sine',
        start: t + 0.015,
        duration: 0.10,
        freqStart: 540,
        freqEnd: 960,
        gain: 0.11,
        attack: 0.005
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 后空翻成圈爽脆音阶（按 combo 递升大三和弦琶音）
   */
  function playFlipComplete(combo) {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;
      var lv = clamp(Math.floor(Number(combo) || 1), 1, FLIP_ROOT_HZ.length);
      var root = FLIP_ROOT_HZ[lv - 1];
      var ratios = [1.0, 1.25, 1.5, 2.0];

      for (var i = 0; i < ratios.length; i++) {
        var stepT = t + i * 0.045;
        scheduleTone(c, {
          type: i === ratios.length - 1 ? 'triangle' : 'sine',
          start: stepT,
          duration: i === ratios.length - 1 ? 0.22 : 0.12,
          freqStart: root * ratios[i],
          freqEnd: root * ratios[i] * 1.02,
          gain: i === ratios.length - 1 ? 0.22 : 0.16,
          attack: 0.004
        });
      }
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 落地喷火呼啸
   */
  function playBoost() {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      // 喷射气流噪声扫频
      scheduleNoise(c, {
        start: t,
        duration: 0.36,
        filterType: 'bandpass',
        freqStart: 420,
        freqEnd: 2600,
        q: 1.4,
        gain: 0.30,
        attack: 0.018
      });
      // 火焰点火推力低中频呼啸
      scheduleTone(c, {
        type: 'sawtooth',
        start: t,
        duration: 0.28,
        freqStart: 130,
        freqEnd: 390,
        gain: 0.14,
        attack: 0.015
      });
      // 高频火花闪光
      scheduleTone(c, {
        type: 'triangle',
        start: t + 0.03,
        duration: 0.20,
        freqStart: 660,
        freqEnd: 1320,
        gain: 0.12,
        attack: 0.01
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 连吃金币递升清脆叮当
   */
  function playCoin(streak) {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      var idx;
      if (typeof streak === 'number' && isFinite(streak) && streak > 0) {
        idx = clamp(Math.floor(streak) - 1, 0, COIN_SCALE_HZ.length - 1);
      } else {
        var nowS = safeTimeNow();
        if (nowS - lastCoinAtSec <= 0.9) {
          internalCoinStreak = Math.min(COIN_SCALE_HZ.length, internalCoinStreak + 1);
        } else {
          internalCoinStreak = 1;
        }
        lastCoinAtSec = nowS;
        idx = clamp(internalCoinStreak - 1, 0, COIN_SCALE_HZ.length - 1);
      }

      var baseHz = COIN_SCALE_HZ[idx];
      // 清脆叮当基音 + 八度闪光泛音
      scheduleTone(c, {
        type: 'sine',
        start: t,
        duration: 0.14,
        freqStart: baseHz,
        freqEnd: baseHz * 1.01,
        gain: 0.20,
        attack: 0.003
      });
      scheduleTone(c, {
        type: 'triangle',
        start: t + 0.018,
        duration: 0.11,
        freqStart: baseHz * 2.0,
        freqEnd: baseHz * 2.02,
        gain: 0.09,
        attack: 0.003
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 上坐骑欢快提示音（按 fish / longfrog / bird / jeep 区分个性音色）
   */
  function playMount(kind) {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;
      var k = kind ? String(kind).toLowerCase() : '';

      if (k === 'fish' || k === 'milk_fish') {
        // 奶鱼：欢快泡泡上扬双音
        scheduleTone(c, { type: 'sine', start: t, duration: 0.09, freqStart: 420, freqEnd: 780, gain: 0.20 });
        scheduleTone(c, { type: 'sine', start: t + 0.065, duration: 0.13, freqStart: 620, freqEnd: 1180, gain: 0.20 });
      } else if (k === 'longfrog' || k === 'long_naiwa') {
        // 长条奶蛙：弹润呱鸣 + 轻快三和弦
        scheduleTone(c, { type: 'triangle', start: t, duration: 0.11, freqStart: 190, freqEnd: 460, gain: 0.24 });
        scheduleTone(c, { type: 'triangle', start: t + 0.07, duration: 0.12, freqStart: 392, freqEnd: 587, gain: 0.18 });
        scheduleTone(c, { type: 'sine', start: t + 0.13, duration: 0.16, freqStart: 587, freqEnd: 784, gain: 0.16 });
      } else if (k === 'bird' || k === 'archaeopteryx') {
        // 始祖鸟：清亮高空鹰啸五度滑音 + 羽翼轻风
        scheduleTone(c, { type: 'sine', start: t, duration: 0.15, freqStart: 880, freqEnd: 1320, gain: 0.18 });
        scheduleTone(c, { type: 'triangle', start: t + 0.08, duration: 0.18, freqStart: 1175, freqEnd: 1568, gain: 0.16 });
        scheduleNoise(c, { start: t, duration: 0.14, filterType: 'highpass', freqStart: 1800, freqEnd: 3200, gain: 0.08 });
      } else if (k === 'jeep' || k === 'yellow_atv') {
        // 奶黄越野车：引擎轻轰 + 欢快双声喇叭嘀嘀
        scheduleTone(c, { type: 'sawtooth', start: t, duration: 0.16, freqStart: 95, freqEnd: 210, gain: 0.14 });
        scheduleTone(c, { type: 'square', start: t + 0.05, duration: 0.08, freqStart: 523.25, freqEnd: 523.25, gain: 0.10 });
        scheduleTone(c, { type: 'square', start: t + 0.15, duration: 0.11, freqStart: 659.25, freqEnd: 659.25, gain: 0.11 });
      } else {
        // 默认欢快三音提示
        scheduleTone(c, { type: 'triangle', start: t, duration: 0.10, freqStart: 523.25, freqEnd: 523.25, gain: 0.18 });
        scheduleTone(c, { type: 'triangle', start: t + 0.06, duration: 0.10, freqStart: 659.25, freqEnd: 659.25, gain: 0.18 });
        scheduleTone(c, { type: 'triangle', start: t + 0.12, duration: 0.15, freqStart: 783.99, freqEnd: 1046.5, gain: 0.18 });
      }
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 撞碎石头 / 撞穿木屋脆响
   */
  function playSmash() {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      // 脆裂木屑/碎石噪声冲击
      scheduleNoise(c, {
        start: t,
        duration: 0.19,
        filterType: 'bandpass',
        freqStart: 1650,
        freqEnd: 460,
        q: 1.1,
        gain: 0.34,
        attack: 0.002
      });
      // 清脆爆裂中频木板声
      scheduleTone(c, {
        type: 'square',
        start: t,
        duration: 0.07,
        freqStart: 360,
        freqEnd: 120,
        gain: 0.16,
        attack: 0.002
      });
      // 扎实低频撞击感
      scheduleTone(c, {
        type: 'sine',
        start: t,
        duration: 0.15,
        freqStart: 155,
        freqEnd: 46,
        gain: 0.30,
        attack: 0.003
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 摔倒滑稽闷响
   */
  function playCrash() {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      // 滑稽下落滑音
      scheduleTone(c, {
        type: 'triangle',
        start: t,
        duration: 0.22,
        freqStart: 390,
        freqEnd: 115,
        gain: 0.24,
        attack: 0.004
      });
      // 扑通闷响
      scheduleTone(c, {
        type: 'sine',
        start: t + 0.02,
        duration: 0.18,
        freqStart: 130,
        freqEnd: 44,
        gain: 0.28,
        attack: 0.004
      });
      // 轻微雪地/泥坡扑尘声
      scheduleNoise(c, {
        start: t + 0.01,
        duration: 0.16,
        filterType: 'lowpass',
        freqStart: 620,
        freqEnd: 180,
        gain: 0.18,
        attack: 0.005
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  /**
   * 结束音效
   */
  function playGameOver() {
    if (muted) return;
    try {
      var c = getPlayableCtx();
      if (!c) return;
      var t = c.currentTime;

      // 经典下行四音落幕旋律
      var notes = [
        { f0: 440.00, f1: 432.00, at: 0.00, dur: 0.16 },
        { f0: 392.00, f1: 385.00, at: 0.15, dur: 0.16 },
        { f0: 349.23, f1: 342.00, at: 0.30, dur: 0.16 },
        { f0: 293.66, f1: 230.00, at: 0.45, dur: 0.38 }
      ];

      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        scheduleTone(c, {
          type: 'triangle',
          start: t + n.at,
          duration: n.dur,
          freqStart: n.f0,
          freqEnd: n.f1,
          gain: 0.20,
          attack: 0.01
        });
      }

      // 低沉泥石流覆盖余韵
      scheduleNoise(c, {
        start: t + 0.05,
        duration: 0.55,
        filterType: 'lowpass',
        freqStart: 320,
        freqEnd: 90,
        gain: 0.16,
        attack: 0.04
      });
    } catch (e) {
      // 忽略移动端音频异常
    }
  }

  loadMutePref();

  var NSAudio = {
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    toggleMute: toggleMute,
    playJump: playJump,
    playFlipComplete: playFlipComplete,
    playBoost: playBoost,
    playCoin: playCoin,
    playMount: playMount,
    playSmash: playSmash,
    playCrash: playCrash,
    playGameOver: playGameOver
  };

  global.NSAudio = NSAudio;
})(typeof window !== 'undefined' ? window : globalThis);
