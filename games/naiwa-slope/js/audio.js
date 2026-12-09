(function (global) {
  'use strict';

  var LAUGH_COOLDOWN = 15.0;
  var LAUGH_AUDIO_SRC = '../laughing-naiwa/assets/finale-laugh.mp3';
  var MUTE_STORAGE_KEY = 'naiwa_slope_muted_v1';

  // 清脆吃奶豆递增音阶（C5 -> C7 欢快五声音阶）
  var BEAN_SCALE_HZ = [
    523.25, 587.33, 659.25, 783.99, 880.0,
    1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0
  ];

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var brownNoiseBuffer = null;

  var laughEl = null;
  var lastLaughSec = -999;

  var muted = false;
  var loopsPaused = false;

  // 吃奶豆连击音阶追踪
  var beanStreak = 0;
  var lastBeanSec = -999;

  // 持续循环音：越野车引擎
  var atvState = {
    active: false,
    speedRatio: 0.5,
    oscMain: null,
    oscSub: null,
    filter: null,
    gain: null
  };

  // 持续循环音：泥石流低频隆隆声
  var mudState = {
    intensity: 0,
    noiseSrc: null,
    subOsc: null,
    lfoOsc: null,
    lfoGain: null,
    filter: null,
    gain: null
  };

  function nowSec() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now() * 0.001;
    }
    return Date.now() * 0.001;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function loadMutePref() {
    try {
      if (global.localStorage) {
        var key = (global.SlopeConfig && global.SlopeConfig.STORAGE && global.SlopeConfig.STORAGE.muteKey) || MUTE_STORAGE_KEY;
        muted = global.localStorage.getItem(key) === '1';
      }
    } catch (e) {
      muted = false;
    }
  }

  function saveMutePref() {
    try {
      if (global.localStorage) {
        var key = (global.SlopeConfig && global.SlopeConfig.STORAGE && global.SlopeConfig.STORAGE.muteKey) || MUTE_STORAGE_KEY;
        global.localStorage.setItem(key, muted ? '1' : '0');
      }
    } catch (e) {
      // 忽略存储限制
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.85;
      masterGain.connect(ctx.destination);
      buildNoiseBuffers();
    } catch (e) {
      ctx = null;
      masterGain = null;
    }
    return ctx;
  }

  function buildNoiseBuffers() {
    if (!ctx) return;
    var sr = ctx.sampleRate;
    var len = Math.floor(sr * 2.0);

    // 白噪声（木屑、风声、冲击）
    noiseBuffer = ctx.createBuffer(1, len, sr);
    var whiteData = noiseBuffer.getChannelData(0);
    for (var i = 0; i < len; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    // 棕噪声（泥石流低频隆隆声）
    brownNoiseBuffer = ctx.createBuffer(1, len, sr);
    var brownData = brownNoiseBuffer.getChannelData(0);
    var lastOut = 0;
    for (var j = 0; j < len; j++) {
      var white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.028 * white) / 1.028;
      brownData[j] = clamp(lastOut * 3.4, -1, 1);
    }
  }

  function ensureLaughElement() {
    if (laughEl || typeof Audio === 'undefined') return laughEl;
    try {
      laughEl = new Audio(LAUGH_AUDIO_SRC);
      laughEl.preload = 'auto';
      laughEl.volume = 0.88;
    } catch (e) {
      laughEl = null;
    }
    return laughEl;
  }

  function unlock() {
    var c = ensureContext();
    if (c && c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        // 忽略恢复异常
      }
    }
    ensureLaughElement();
    return Boolean(c);
  }

  function isReadyForSfx() {
    if (muted) return false;
    var c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        return false;
      }
    }
    return true;
  }

  // ==================== 真实笑声（15秒严格防刷屏冷却） ====================
  function getLaughCooldownRemaining() {
    var elapsed = nowSec() - lastLaughSec;
    if (elapsed >= LAUGH_COOLDOWN) return 0;
    return Math.max(0, LAUGH_COOLDOWN - elapsed);
  }

  function canPlaySpecialLaugh() {
    return !muted && getLaughCooldownRemaining() <= 0;
  }

  /**
   * 播放真实奶蛙魔性大笑：../laughing-naiwa/assets/finale-laugh.mp3
   * 严格执行 LAUGH_COOLDOWN = 15.0 秒冷却；仅结算死亡时传入 force = true 可豁免冷却。
   */
  function playSpecialLaugh(force) {
    if (muted) return false;
    var now = nowSec();
    var bypass = Boolean(force);
    if (!bypass && (now - lastLaughSec) < LAUGH_COOLDOWN) {
      return false;
    }

    var el = ensureLaughElement();
    if (!el) return false;

    lastLaughSec = now;
    try {
      el.pause();
      el.currentTime = 0;
      el.volume = bypass ? 0.92 : 0.82;
      var p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          // 浏览器自动播放策略拦截时静默降级
        });
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopSpecialLaugh() {
    if (!laughEl) return;
    try {
      laughEl.pause();
      laughEl.currentTime = 0;
    } catch (e) {
      // 忽略
    }
  }

  // ==================== 1. 清脆吃奶豆音（连续吃音阶递增） ====================
  function playBean(streak) {
    if (!isReadyForSfx()) return;
    var now = nowSec();
    var idx;
    if (typeof streak === 'number' && isFinite(streak)) {
      idx = Math.max(0, Math.floor(streak));
    } else {
      if (now - lastBeanSec <= 0.65) {
        beanStreak = Math.min(BEAN_SCALE_HZ.length - 1, beanStreak + 1);
      } else {
        beanStreak = 0;
      }
      idx = beanStreak;
    }
    lastBeanSec = now;

    var noteHz = BEAN_SCALE_HZ[Math.min(BEAN_SCALE_HZ.length - 1, idx)];
    var t = ctx.currentTime;

    // 主清脆拨弦音
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(noteHz, t);
    osc.frequency.exponentialRampToValueAtTime(noteHz * 1.045, t + 0.055);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.15);

    // 高频糖豆泛音点缀
    var bell = ctx.createOscillator();
    var bellGain = ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(noteHz * 2, t + 0.012);
    bellGain.gain.setValueAtTime(0.0001, t + 0.012);
    bellGain.gain.linearRampToValueAtTime(0.11, t + 0.022);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    bell.connect(bellGain);
    bellGain.connect(masterGain);
    bell.start(t + 0.012);
    bell.stop(t + 0.13);
  }

  // ==================== 2. 跳跃与起身点按 ====================
  function playJump(isMount) {
    if (!isReadyForSfx()) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = isMount ? 'triangle' : 'sine';
    var startHz = isMount ? 210 : 260;
    var endHz = isMount ? 470 : 560;
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.13);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.2, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  function playRecoverTap(progress) {
    if (!isReadyForSfx()) return;
    var p = clamp(Number(progress) || 0, 0, 1);
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'square';
    var baseHz = 280 + p * 340;
    osc.frequency.setValueAtTime(baseHz, t);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.25, t + 0.05);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  // ==================== 3. 后空翻落地加速轰鸣 ====================
  function playBackflipBoost(multiplier) {
    if (!isReadyForSfx()) return;
    var mult = clamp(Number(multiplier) || 1, 1, 8);
    var t = ctx.currentTime;
    var pitchScale = 1 + (mult - 1) * 0.07;

    // 低频推背轰鸣
    var sub = ctx.createOscillator();
    var subGain = ctx.createGain();
    sub.type = 'sawtooth';
    var subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(220, t);
    subFilter.frequency.exponentialRampToValueAtTime(980 * pitchScale, t + 0.24);
    subFilter.frequency.exponentialRampToValueAtTime(260, t + 0.52);

    sub.frequency.setValueAtTime(95 * pitchScale, t);
    sub.frequency.exponentialRampToValueAtTime(190 * pitchScale, t + 0.26);
    sub.frequency.exponentialRampToValueAtTime(130 * pitchScale, t + 0.5);

    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.linearRampToValueAtTime(0.28, t + 0.03);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.54);

    sub.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(masterGain);
    sub.start(t);
    sub.stop(t + 0.56);

    // 疾风扫频呼啸
    if (noiseBuffer) {
      var whoosh = ctx.createBufferSource();
      whoosh.buffer = noiseBuffer;
      var wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.Q.value = 2.2;
      wFilter.frequency.setValueAtTime(420, t);
      wFilter.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
      wFilter.frequency.exponentialRampToValueAtTime(700, t + 0.46);

      var wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, t);
      wGain.gain.linearRampToValueAtTime(0.22, t + 0.04);
      wGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

      whoosh.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(masterGain);
      whoosh.start(t);
      whoosh.stop(t + 0.5);
    }

    // 提振和弦尾音
    var chordNotes = [392.0 * pitchScale, 523.25 * pitchScale];
    for (var i = 0; i < chordNotes.length; i++) {
      var chime = ctx.createOscillator();
      var cGain = ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(chordNotes[i], t + 0.02);
      chime.frequency.exponentialRampToValueAtTime(chordNotes[i] * 1.12, t + 0.24);
      cGain.gain.setValueAtTime(0.0001, t + 0.02);
      cGain.gain.linearRampToValueAtTime(0.11, t + 0.05);
      cGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      chime.connect(cGain);
      cGain.connect(masterGain);
      chime.start(t + 0.02);
      chime.stop(t + 0.36);
    }
  }

  // ==================== 4. 火焰狂飙点火音效 ====================
  function playFlameRush() {
    if (!isReadyForSfx()) return;
    var t = ctx.currentTime;

    if (noiseBuffer) {
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(300, t);
      filter.frequency.exponentialRampToValueAtTime(2800, t + 0.28);
      filter.frequency.exponentialRampToValueAtTime(900, t + 0.65);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);

      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(t);
      src.stop(t + 0.7);
    }

    var notes = [329.63, 440, 659.25];
    for (var i = 0; i < notes.length; i++) {
      var osc = ctx.createOscillator();
      var og = ctx.createGain();
      osc.type = 'sawtooth';
      var startAt = t + i * 0.045;
      osc.frequency.setValueAtTime(notes[i], startAt);
      osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.5, startAt + 0.3);
      og.gain.setValueAtTime(0.0001, startAt);
      og.gain.linearRampToValueAtTime(0.1, startAt + 0.03);
      og.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.36);
      osc.connect(og);
      og.connect(masterGain);
      osc.start(startAt);
      osc.stop(startAt + 0.38);
    }
  }

  // ==================== 5. 撞碎木屋木屑声 ====================
  function playCabinSmash() {
    if (!isReadyForSfx()) return;
    var t = ctx.currentTime;

    // 主体木墙撞击重音
    var thump = ctx.createOscillator();
    var thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    thumpGain.gain.setValueAtTime(0.0001, t);
    thumpGain.gain.linearRampToValueAtTime(0.36, t + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    thump.connect(thumpGain);
    thumpGain.connect(masterGain);
    thump.start(t);
    thump.stop(t + 0.22);

    // 多段错落木板断裂 & 木屑飞溅声
    if (noiseBuffer) {
      var crackOffsets = [0, 0.035, 0.075, 0.125, 0.19, 0.26];
      var crackFreqs = [920, 1480, 680, 1850, 1120, 1620];
      for (var i = 0; i < crackOffsets.length; i++) {
        var st = t + crackOffsets[i];
        var dur = 0.065 + (i % 2) * 0.035;
        var src = ctx.createBufferSource();
        src.buffer = noiseBuffer;

        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(crackFreqs[i], st);
        bp.Q.value = 3.2;

        var cg = ctx.createGain();
        var peak = 0.28 * (1 - i * 0.11);
        cg.gain.setValueAtTime(0.0001, st);
        cg.gain.linearRampToValueAtTime(Math.max(0.06, peak), st + 0.006);
        cg.gain.exponentialRampToValueAtTime(0.0001, st + dur);

        src.connect(bp);
        bp.connect(cg);
        cg.connect(masterGain);
        src.start(st, Math.random() * 0.6, dur + 0.02);
      }
    }
  }

  // ==================== 6. 撞石闷响 ====================
  function playRockHit(absorbedByShield) {
    if (!isReadyForSfx()) return;
    var t = ctx.currentTime;

    // 沉闷低频石块撞击
    var body = ctx.createOscillator();
    var bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(140, t);
    body.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.linearRampToValueAtTime(0.42, t + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    body.connect(bodyGain);
    bodyGain.connect(masterGain);
    body.start(t);
    body.stop(t + 0.24);

    // 闷哑碎石擦碰噪点
    if (noiseBuffer) {
      var grit = ctx.createBufferSource();
      grit.buffer = noiseBuffer;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + 0.16);

      var gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(0.28, t + 0.01);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      grit.connect(lp);
      lp.connect(gg);
      gg.connect(masterGain);
      grit.start(t, Math.random() * 0.5, 0.21);
    }

    // 若由坐骑护盾抵挡，叠加一声清脆护盾弹开音
    if (absorbedByShield) {
      var ping = ctx.createOscillator();
      var pg = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(620, t + 0.015);
      ping.frequency.exponentialRampToValueAtTime(340, t + 0.16);
      pg.gain.setValueAtTime(0.0001, t + 0.015);
      pg.gain.linearRampToValueAtTime(0.18, t + 0.025);
      pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      ping.connect(pg);
      pg.connect(masterGain);
      ping.start(t + 0.015);
      ping.stop(t + 0.19);
    }
  }

  // ==================== 7. 坐骑上车提示音 ====================
  function playMountPickup(mountId) {
    if (!isReadyForSfx()) return;
    var t = ctx.currentTime;
    var arpeggio = [392, 523.25, 659.25];
    if (mountId === 'yellow_atv') {
      arpeggio = [220, 329.63, 440, 587.33];
    } else if (mountId === 'archaeopteryx') {
      arpeggio = [523.25, 659.25, 880, 1046.5];
    } else if (mountId === 'long_naiwa') {
      arpeggio = [293.66, 392, 587.33];
    }

    for (var i = 0; i < arpeggio.length; i++) {
      var st = t + i * 0.05;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(arpeggio[i], st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.16, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.15);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(st);
      osc.stop(st + 0.16);
    }
  }

  // ==================== 8. 持续循环音：黄色越野车引擎嗡鸣 ====================
  function startAtvNodes() {
    if (!ctx || atvState.oscMain) return;
    var t = ctx.currentTime;

    var oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(64, t);

    var oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(32, t);

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, t);
    filter.Q.value = 3.0;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);

    oscMain.connect(filter);
    oscSub.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    oscMain.start(t);
    oscSub.start(t);

    atvState.oscMain = oscMain;
    atvState.oscSub = oscSub;
    atvState.filter = filter;
    atvState.gain = gain;
  }

  function applyAtvParams() {
    if (!ctx || !atvState.gain) return;
    var t = ctx.currentTime;
    var shouldSound = atvState.active && !muted && !loopsPaused;
    if (!shouldSound) {
      atvState.gain.gain.setTargetAtTime(0.0001, t, 0.06);
      return;
    }
    var ratio = clamp(atvState.speedRatio, 0, 1.6);
    var mainHz = 54 + ratio * 66;
    atvState.oscMain.frequency.setTargetAtTime(mainHz, t, 0.05);
    atvState.oscSub.frequency.setTargetAtTime(mainHz * 0.5, t, 0.05);
    atvState.filter.frequency.setTargetAtTime(180 + ratio * 320, t, 0.06);
    atvState.gain.gain.setTargetAtTime(0.11 + Math.min(0.06, ratio * 0.04), t, 0.06);
  }

  /**
   * 控制越野车引擎持续嗡鸣
   * @param {boolean} active 是否正在驾驶黄色越野车
   * @param {number} [speedRatio=0.6] 当前速度比例 (0~1.5)
   */
  function setAtvEngine(active, speedRatio) {
    atvState.active = Boolean(active);
    if (typeof speedRatio === 'number' && isFinite(speedRatio)) {
      atvState.speedRatio = speedRatio;
    }
    if (atvState.active && !muted && !loopsPaused) {
      if (ensureContext()) {
        startAtvNodes();
      }
    }
    applyAtvParams();
  }

  // ==================== 9. 持续循环音：泥石流低频隆隆声 ====================
  function startMudNodes() {
    if (!ctx || !brownNoiseBuffer || mudState.noiseSrc) return;
    var t = ctx.currentTime;

    var src = ctx.createBufferSource();
    src.buffer = brownNoiseBuffer;
    src.loop = true;

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(110, t);
    filter.Q.value = 1.2;

    var subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(42, t);

    var subMix = ctx.createGain();
    subMix.gain.value = 0.26;

    // 缓慢不规则低频脉动（模拟土石翻滚）
    var lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(2.6, t);
    var lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(24, t);
    lfoOsc.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);

    src.connect(filter);
    subOsc.connect(subMix);
    subMix.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    src.start(t);
    subOsc.start(t);
    lfoOsc.start(t);

    mudState.noiseSrc = src;
    mudState.subOsc = subOsc;
    mudState.lfoOsc = lfoOsc;
    mudState.lfoGain = lfoGain;
    mudState.filter = filter;
    mudState.gain = gain;
  }

  function applyMudParams() {
    if (!ctx || !mudState.gain) return;
    var t = ctx.currentTime;
    var level = (!muted && !loopsPaused) ? clamp(mudState.intensity, 0, 1) : 0;
    if (level <= 0.01) {
      mudState.gain.gain.setTargetAtTime(0.0001, t, 0.08);
      return;
    }
    mudState.filter.frequency.setTargetAtTime(78 + level * 145, t, 0.08);
    mudState.gain.gain.setTargetAtTime(0.04 + level * 0.32, t, 0.08);
  }

  /**
   * 控制泥石流低频隆隆声强度
   * @param {number} intensity 接近危险度 0.0（远离/静音）~ 1.0（贴脸危急）
   */
  function setMudslideRumble(intensity) {
    mudState.intensity = clamp(Number(intensity) || 0, 0, 1);
    if (mudState.intensity > 0.01 && !muted && !loopsPaused) {
      if (ensureContext()) {
        startMudNodes();
      }
    }
    applyMudParams();
  }

  // ==================== 静音与生命周期控制 ====================
  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    saveMutePref();
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.03);
    }
    if (muted) {
      stopSpecialLaugh();
    }
    applyAtvParams();
    applyMudParams();
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function pauseAllLoops() {
    loopsPaused = true;
    applyAtvParams();
    applyMudParams();
  }

  function resumeAllLoops() {
    loopsPaused = false;
    applyAtvParams();
    applyMudParams();
  }

  function stopAll() {
    atvState.active = false;
    mudState.intensity = 0;
    applyAtvParams();
    applyMudParams();
    stopSpecialLaugh();
  }

  // 切后台自动静音持续循环音，防止移动端发热/鬼畜
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        pauseAllLoops();
      } else {
        resumeAllLoops();
      }
    });
  }

  loadMutePref();

  var SlopeAudio = {
    LAUGH_COOLDOWN: LAUGH_COOLDOWN,
    LAUGH_AUDIO_SRC: LAUGH_AUDIO_SRC,

    init: unlock,
    unlock: unlock,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,

    playSpecialLaugh: playSpecialLaugh,
    stopSpecialLaugh: stopSpecialLaugh,
    canPlaySpecialLaugh: canPlaySpecialLaugh,
    getLaughCooldownRemaining: getLaughCooldownRemaining,

    playBean: playBean,
    playJump: playJump,
    playRecoverTap: playRecoverTap,
    playBackflipBoost: playBackflipBoost,
    playFlameRush: playFlameRush,
    playCabinSmash: playCabinSmash,
    playRockHit: playRockHit,
    playMountPickup: playMountPickup,

    setAtvEngine: setAtvEngine,
    setMudslideRumble: setMudslideRumble,

    pauseAllLoops: pauseAllLoops,
    resumeAllLoops: resumeAllLoops,
    stopAll: stopAll
  };

  global.SlopeAudio = SlopeAudio;
})(window);
