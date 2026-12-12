/* 奶蛙跳一跳 · 音频引擎（window.NaiwaJumpAudio）
 * - 复用 ../laughing-naiwa/assets/finale-laugh.mp3 真实奶蛙笑声（带防重叠冷却、HTMLAudio 兼容与 WebAudio 合成兜底）
 * - 全套 WebAudio 质感音效：蓄力平滑升调嗡鸣、起跳“啵”、落地“咚”、中心命中递升清脆音阶、彩蛋叮咚、掉落滑音
 */
(function (global) {
  'use strict';

  var LAUGH_MP3_PATH = '../laughing-naiwa/assets/finale-laugh.mp3';
  var LAUGH_COOLDOWN_MS = 420;

  // 中心连击清脆升调音阶（C5 大调五声 + 八度延展）
  var CENTER_SCALE_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  var ctx = null;
  var masterGain = null;
  var sfxGain = null;
  var noiseBuf = null;

  var muted = false;
  var unlocked = false;

  // 蓄力持续嗡鸣节点
  var chargeOscMain = null;
  var chargeOscHarm = null;
  var chargeFilter = null;
  var chargeGain = null;
  var chargingActive = false;

  // 复用奶蛙笑声状态
  var laughBuf = null;
  var laughDecoding = false;
  var laughFetchFailed = false;
  var laughFallbackEl = null;
  var activeLaughSrc = null;
  var activeLaughGain = null;
  var laughStopTimer = null;
  var lastLaughMs = 0;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterGain.gain.value = muted ? 0 : 1;
      buildNoiseBuffer();
      preloadLaughBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx || noiseBuf) return;
    var sr = ctx.sampleRate || 44100;
    var len = Math.floor(sr * 1.2);
    noiseBuf = ctx.createBuffer(1, len, sr);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  function preloadLaughBuffer() {
    if (!ctx || laughBuf || laughDecoding || laughFetchFailed) return;
    if (typeof global.fetch !== 'function') {
      laughFetchFailed = true;
      return;
    }
    laughDecoding = true;
    global.fetch(LAUGH_MP3_PATH)
      .then(function (resp) {
        if (!resp.ok) throw new Error('http_' + resp.status);
        return resp.arrayBuffer();
      })
      .then(function (arrBuf) {
        if (!ctx) {
          laughDecoding = false;
          return;
        }
        var done = function (decoded) {
          laughBuf = decoded;
          laughDecoding = false;
        };
        var fail = function () {
          laughDecoding = false;
          laughFetchFailed = true;
        };
        var p = ctx.decodeAudioData(arrBuf, done, fail);
        if (p && typeof p.catch === 'function') p.catch(fail);
      })
      .catch(function () {
        laughDecoding = false;
        laughFetchFailed = true;
      });
  }

  function getLaughFallbackEl() {
    if (laughFallbackEl) return laughFallbackEl;
    if (typeof global.Audio !== 'function') return null;
    try {
      var el = new global.Audio(LAUGH_MP3_PATH);
      el.preload = 'auto';
      el.muted = muted;
      laughFallbackEl = el;
    } catch (e) {
      laughFallbackEl = null;
    }
    return laughFallbackEl;
  }

  function unlock() {
    var c = ensureContext();
    if (c && c.state === 'suspended') {
      try {
        var r = c.resume();
        if (r && typeof r.catch === 'function') r.catch(function () {});
      } catch (e) {}
    }
    if (!laughBuf && !laughFetchFailed) preloadLaughBuffer();
    if (!unlocked) {
      unlocked = true;
      // 移动端静默预热 HTMLAudio 兜底元素
      var el = getLaughFallbackEl();
      if (el && el.paused) {
        try {
          var prevMuted = el.muted;
          el.muted = true;
          var p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              el.pause();
              el.currentTime = 0;
              el.muted = prevMuted;
            }).catch(function () {
              el.muted = prevMuted;
            });
          }
        } catch (e) {}
      }
    }
  }

  // ==================== 基础合成工具 ====================
  function playTone(type, f0, f1, dur, gainPeak, delaySec) {
    if (muted) return;
    var c = ensureContext();
    if (!c || !sfxGain) return;
    var t0 = c.currentTime + (delaySec || 0);
    var osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, f0), t0);
    if (f1 && f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + dur);
    }
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function playNoiseBurst(dur, filterType, freq0, freq1, q, gainPeak, delaySec) {
    if (muted) return;
    var c = ensureContext();
    if (!c || !sfxGain || !noiseBuf) return;
    var t0 = c.currentTime + (delaySec || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuf;

    var flt = c.createBiquadFilter();
    flt.type = filterType || 'bandpass';
    flt.frequency.setValueAtTime(freq0, t0);
    if (freq1 && freq1 !== freq0) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t0 + dur);
    }
    flt.Q.value = q || 1.2;

    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // ==================== 1. 蓄力平滑升调嗡鸣 ====================
  function startCharge() {
    unlock();
    if (muted) return;
    stopCharge();
    var c = ensureContext();
    if (!c || !sfxGain) return;

    try {
      var now = c.currentTime;
      chargeOscMain = c.createOscillator();
      chargeOscHarm = c.createOscillator();
      chargeFilter = c.createBiquadFilter();
      chargeGain = c.createGain();

      chargeOscMain.type = 'triangle';
      chargeOscHarm.type = 'sine';
      chargeOscMain.frequency.setValueAtTime(175, now);
      chargeOscHarm.frequency.setValueAtTime(350, now);

      chargeFilter.type = 'lowpass';
      chargeFilter.frequency.setValueAtTime(520, now);
      chargeFilter.Q.value = 1.6;

      chargeGain.gain.setValueAtTime(0.0001, now);
      chargeGain.gain.linearRampToValueAtTime(0.095, now + 0.06);

      chargeOscMain.connect(chargeFilter);
      chargeOscHarm.connect(chargeFilter);
      chargeFilter.connect(chargeGain);
      chargeGain.connect(sfxGain);

      chargeOscMain.start(now);
      chargeOscHarm.start(now);
      chargingActive = true;
    } catch (e) {
      stopCharge();
    }
  }

  function updateCharge(ratio) {
    if (!chargingActive || muted || !ctx || !chargeOscMain || !chargeOscHarm || !chargeFilter || !chargeGain) {
      return;
    }
    var r = clamp(ratio || 0, 0, 1);
    var now = ctx.currentTime;
    // 平滑升调：175Hz -> 560Hz，带温暖泛音
    var baseFreq = 175 * Math.pow(3.2, r);
    chargeOscMain.frequency.setTargetAtTime(baseFreq, now, 0.025);
    chargeOscHarm.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.025);
    chargeFilter.frequency.setTargetAtTime(520 + r * 1450, now, 0.03);
    chargeGain.gain.setTargetAtTime(0.085 + r * 0.07, now, 0.03);
  }

  function stopCharge() {
    chargingActive = false;
    if (!chargeOscMain && !chargeOscHarm) return;
    var oscA = chargeOscMain;
    var oscB = chargeOscHarm;
    var g = chargeGain;
    chargeOscMain = null;
    chargeOscHarm = null;
    chargeFilter = null;
    chargeGain = null;

    if (ctx && g) {
      try {
        var now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        if (oscA) oscA.stop(now + 0.035);
        if (oscB) oscB.stop(now + 0.035);
        return;
      } catch (e) {}
    }
    try { if (oscA) oscA.stop(); } catch (e) {}
    try { if (oscB) oscB.stop(); } catch (e) {}
  }

  // ==================== 2. 起跳“啵” ====================
  function playJump(chargeRatio) {
    stopCharge();
    unlock();
    if (muted) return;
    var r = clamp(chargeRatio || 0.35, 0, 1);
    // 饱满弹性“啵”声：快速向上滑频气泡 pop
    var startHz = 230 + r * 65;
    var peakHz = 540 + r * 220;
    playTone('sine', startHz, peakHz, 0.11, 0.26, 0);
    playTone('triangle', startHz * 1.45, peakHz * 1.25, 0.075, 0.11, 0.012);
    playNoiseBurst(0.045, 'bandpass', 1800, 3200, 1.8, 0.045, 0);
  }

  // ==================== 3. 普通落地“咚” ====================
  function playLand(material) {
    unlock();
    if (muted) return;
    var mat = material || 'porcelain';
    if (mat === 'wood' || mat === 'crate' || mat === 'music_box') {
      // 木质空腔清脆“咚”
      playTone('triangle', 220, 96, 0.13, 0.28, 0);
      playTone('sine', 420, 260, 0.055, 0.10, 0.005);
      playNoiseBurst(0.04, 'bandpass', 900, 480, 1.4, 0.07, 0);
    } else if (mat === 'plush' || mat === 'cushion' || mat === 'donut') {
      // 软垫/甜甜圈蓬松闷“咚”
      playTone('sine', 165, 68, 0.15, 0.30, 0);
      playTone('sine', 110, 145, 0.09, 0.09, 0.03);
    } else if (mat === 'metal' || mat === 'manhole') {
      // 铁质井盖微金属“铛咚”
      playTone('triangle', 210, 88, 0.13, 0.26, 0);
      playTone('sine', 780, 740, 0.12, 0.08, 0);
      playTone('sine', 1160, 1080, 0.09, 0.05, 0.008);
    } else {
      // 默认暖瓷厚实“咚”
      playTone('sine', 195, 82, 0.14, 0.30, 0);
      playTone('triangle', 360, 180, 0.06, 0.10, 0);
      playNoiseBurst(0.03, 'lowpass', 1200, 500, 1.0, 0.04, 0);
    }
  }

  // ==================== 4. 中心命中递升清脆音阶 ====================
  function playCenterHit(combo) {
    unlock();
    if (muted) return;
    var idx = clamp(Math.floor(combo || 1) - 1, 0, CENTER_SCALE_HZ.length - 1);
    var rootHz = CENTER_SCALE_HZ[idx];
    // 软陶马林巴主音 + 五度泛音 + 高八度星芒微颤
    playTone('sine', rootHz, rootHz * 1.006, 0.24, 0.24, 0);
    playTone('triangle', rootHz * 2, rootHz * 2.01, 0.14, 0.10, 0.01);
    playTone('sine', rootHz * 1.5, rootHz * 1.505, 0.22, 0.11, 0.045);
    if (combo >= 3) {
      playTone('sine', rootHz * 2.5, rootHz * 2.52, 0.18, 0.075, 0.08);
    }
  }

  // ==================== 5. 彩蛋方块触发叮咚 ====================
  function playEasterBonus(blockId) {
    unlock();
    if (muted) return;
    if (blockId === 'music_box') {
      // 音乐盒八音盒清亮琶音
      var mbNotes = [659.25, 783.99, 1046.5, 1318.51, 1567.98];
      for (var i = 0; i < mbNotes.length; i++) {
        playTone('sine', mbNotes[i], mbNotes[i] * 1.003, 0.28, 0.15, i * 0.07);
        playTone('triangle', mbNotes[i] * 2, mbNotes[i] * 2, 0.12, 0.05, i * 0.07);
      }
    } else if (blockId === 'convenience_store') {
      // 经典便利店进门“叮咚～”欢迎铃
      playTone('sine', 783.99, 783.99, 0.22, 0.20, 0);
      playTone('sine', 622.25, 622.25, 0.22, 0.18, 0.14);
      playTone('sine', 523.25, 523.25, 0.22, 0.18, 0.28);
      playTone('sine', 622.25, 622.25, 0.24, 0.19, 0.42);
      playTone('triangle', 1046.5, 1046.5, 0.30, 0.16, 0.56);
    } else if (blockId === 'manhole') {
      // 蒸汽井盖“嘶——叮咚！”
      playNoiseBurst(0.32, 'highpass', 2400, 4200, 0.9, 0.10, 0);
      playTone('sine', 783.99, 788, 0.18, 0.18, 0.08);
      playTone('sine', 1046.5, 1052, 0.26, 0.20, 0.19);
    } else if (blockId === 'rubik') {
      // 旋转魔方咔哒复位 + 叮咚和弦
      playNoiseBurst(0.035, 'bandpass', 2200, 1400, 2.2, 0.11, 0);
      playNoiseBurst(0.035, 'bandpass', 2800, 1800, 2.2, 0.11, 0.08);
      playTone('triangle', 659.25, 662, 0.16, 0.16, 0.14);
      playTone('sine', 987.77, 992, 0.20, 0.16, 0.22);
      playTone('sine', 1318.51, 1322, 0.28, 0.18, 0.30);
    } else {
      playTone('sine', 783.99, 786, 0.18, 0.20, 0);
      playTone('sine', 1046.5, 1050, 0.28, 0.22, 0.11);
    }
  }

  // ==================== 6. 边缘掉落滑音 ====================
  function playFall() {
    stopCharge();
    stopLaugh();
    unlock();
    if (muted) return;
    // 卡通滑稽下坠滑音 + 轻微落地闷响
    playTone('sine', 490, 115, 0.44, 0.22, 0);
    playTone('triangle', 370, 88, 0.42, 0.10, 0.03);
    playTone('sine', 130, 52, 0.14, 0.18, 0.40);
  }

  // ==================== 7. UI 暖瓷轻击 ====================
  function playUiClick() {
    unlock();
    if (muted) return;
    playTone('sine', 660, 880, 0.055, 0.12, 0);
  }

  // ==================== 8. 复用真实奶蛙笑声（含冷却与 WebAudio 兜底） ====================
  function stopLaugh() {
    if (laughStopTimer) {
      global.clearTimeout(laughStopTimer);
      laughStopTimer = null;
    }
    if (activeLaughSrc && ctx && activeLaughGain) {
      try {
        var now = ctx.currentTime;
        activeLaughGain.gain.cancelScheduledValues(now);
        activeLaughGain.gain.setValueAtTime(Math.max(0.0001, activeLaughGain.gain.value), now);
        activeLaughGain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
        var srcRef = activeLaughSrc;
        global.setTimeout(function () {
          try { srcRef.stop(); } catch (e) {}
        }, 145);
      } catch (e) {}
    }
    activeLaughSrc = null;
    activeLaughGain = null;

    if (laughFallbackEl) {
      try {
        laughFallbackEl.pause();
        laughFallbackEl.currentTime = 0;
      } catch (e) {}
    }
  }

  // 兜底合成：魔性连珠“哈哈哈哈”捧腹笑声（仅当 mp3 无法加载或播放失败时启用）
  function playSynthLaughFallback(combo) {
    var c = ensureContext();
    if (!c || !sfxGain || muted) return;
    var pitchScale = clamp(1.0 + Math.max(0, (combo || 2) - 2) * 0.045, 0.95, 1.24);
    var bursts = [0, 0.17, 0.34, 0.51, 0.70, 0.89];
    for (var i = 0; i < bursts.length; i++) {
      var t = bursts[i];
      var f = (320 - i * 16 + (i % 2) * 32) * pitchScale;
      playTone('sawtooth', f * 1.12, f * 0.78, 0.13, 0.11, t);
      playTone('triangle', f * 2.05, f * 1.55, 0.12, 0.09, t);
      playNoiseBurst(0.09, 'bandpass', 1450 * pitchScale, 900, 2.2, 0.045, t);
    }
  }

  function playLaugh(combo, durationSec) {
    unlock();
    if (muted) return false;

    var nowMs = Date.now();
    if (nowMs - lastLaughMs < LAUGH_COOLDOWN_MS) {
      return false;
    }
    lastLaughMs = nowMs;
    stopLaugh();

    var dur = clamp(durationSec || 2.15, 0.9, 4.5);
    var rate = clamp(1.0 + Math.max(0, (combo || 2) - 2) * 0.035, 0.95, 1.18);

    // 优先使用 WebAudio 解码后的真实 finale-laugh.mp3（低延迟 + 无缝淡出）
    if (ctx && laughBuf && sfxGain) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = laughBuf;
        src.playbackRate.value = rate;
        var g = ctx.createGain();
        var now = ctx.currentTime;
        var playDur = Math.min(dur, laughBuf.duration / rate);
        g.gain.setValueAtTime(0.005, now);
        g.gain.linearRampToValueAtTime(0.88, now + 0.05);
        g.gain.setValueAtTime(0.88, now + Math.max(0.15, playDur - 0.28));
        g.gain.linearRampToValueAtTime(0.0001, now + playDur);

        src.connect(g);
        g.connect(sfxGain);
        src.start(now, 0);
        src.stop(now + playDur + 0.04);

        activeLaughSrc = src;
        activeLaughGain = g;
        src.onended = function () {
          if (activeLaughSrc === src) {
            activeLaughSrc = null;
            activeLaughGain = null;
          }
        };
        return true;
      } catch (e) {}
    }

    // 其次尝试 HTMLAudioElement 播放相对路径 mp3（兼容 file:// 本地直开）
    var el = getLaughFallbackEl();
    if (el) {
      try {
        el.loop = false;
        el.playbackRate = rate;
        el.currentTime = 0;
        el.muted = muted;
        el.volume = 0.88;
        var p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            playSynthLaughFallback(combo);
          });
        }
        laughStopTimer = global.setTimeout(function () {
          stopLaugh();
        }, Math.floor(dur * 1000));
        return true;
      } catch (e) {}
    }

    // 最终 WebAudio 合成笑声兜底
    playSynthLaughFallback(combo);
    return true;
  }

  function setMuted(flag) {
    muted = !!flag;
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
      } catch (e) {}
    }
    if (laughFallbackEl) {
      laughFallbackEl.muted = muted;
    }
    if (muted) {
      stopCharge();
      stopLaugh();
    }
  }

  function toggleMute() {
    setMuted(!muted);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function stopAll() {
    stopCharge();
    stopLaugh();
  }

  global.NaiwaJumpAudio = {
    LAUGH_MP3_PATH: LAUGH_MP3_PATH,
    unlock: unlock,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted,
    startCharge: startCharge,
    updateCharge: updateCharge,
    stopCharge: stopCharge,
    playJump: playJump,
    playLand: playLand,
    playCenterHit: playCenterHit,
    playEasterBonus: playEasterBonus,
    playLaugh: playLaugh,
    stopLaugh: stopLaugh,
    playFall: playFall,
    playUiClick: playUiClick,
    stopAll: stopAll
  };
})(window);
