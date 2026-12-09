(function (global) {
  'use strict';

  /**
   * 《闯关吧奶蛙》音频与真实大笑引擎（挂载 window.QuestAudio）
   * - 接入真实大笑奶蛙原声：../laughing-naiwa/assets/finale-laugh.mp3
   * - Web Audio 合成：4段舞步打击、6档甜品音阶和弦、砸箱、拾取叮咚、Rap鼓点、受击与通关礼花
   * - 支持静音切换与移动端首次手势解锁
   */

  var FINALE_LAUGH_URL = '../laughing-naiwa/assets/finale-laugh.mp3';

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var muted = false;
  var unlocked = false;

  // 真实大笑音频元素池（通关完整大笑 + Rap 觉醒大笑分开互不卡死，且均可复用）
  var victoryLaughEl = null;
  var rapLaughEl = null;
  var rapLaughStopTimer = null;

  function getAudioCtxClass() {
    return global.AudioContext || global.webkitAudioContext || null;
  }

  function createNoiseBuffer(audioCtx) {
    var len = Math.floor(audioCtx.sampleRate * 1.0);
    var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function createLaughElement() {
    if (typeof global.Audio !== 'function' && typeof document === 'undefined') return null;
    try {
      var el = typeof global.Audio === 'function' ? new global.Audio() : document.createElement('audio');
      el.src = FINALE_LAUGH_URL;
      el.preload = 'auto';
      el.loop = false;
      el.playsInline = true;
      if (el.setAttribute) {
        el.setAttribute('playsinline', 'true');
        el.setAttribute('webkit-playsinline', 'true');
      }
      el.volume = muted ? 0 : 0.95;
      el.muted = muted;
      return el;
    } catch (e) {
      return null;
    }
  }

  function ensureLaughElements() {
    if (!victoryLaughEl) victoryLaughEl = createLaughElement();
    if (!rapLaughEl) rapLaughEl = createLaughElement();
  }

  function ensure() {
    ensureLaughElements();
    if (muted) return null;
    if (!ctx) {
      var AC = getAudioCtxClass();
      if (!AC) return null;
      try {
        ctx = new AC();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.34;
        masterGain.connect(ctx.destination);
        noiseBuffer = createNoiseBuffer(ctx);
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended' && ctx.resume) {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  // 移动端首次交互解锁 AudioContext 与 HTMLAudioElement
  function unlock() {
    ensureLaughElements();
    var c = ensure();
    if (unlocked) return;
    unlocked = true;

    if (c && c.state === 'suspended' && c.resume) {
      c.resume().catch(function () {});
    }

    // 静音预触发一次 HTMLAudio，确保 iOS/Android 后续通关或 Rap 播放 MP3 零阻塞
    var els = [victoryLaughEl, rapLaughEl];
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        if (!el) return;
        try {
          var prevMuted = el.muted;
          var prevVol = el.volume;
          el.muted = true;
          el.volume = 0;
          var p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              try {
                el.pause();
                el.currentTime = 0;
                el.muted = muted ? true : prevMuted;
                el.volume = muted ? 0 : (prevVol || 0.95);
              } catch (e2) {}
            }).catch(function () {
              el.muted = muted;
              el.volume = muted ? 0 : 0.95;
            });
          } else {
            el.pause();
            el.currentTime = 0;
            el.muted = muted;
            el.volume = muted ? 0 : 0.95;
          }
        } catch (err) {}
      })(els[i]);
    }
  }

  function bindAutoUnlock() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    var once = function () {
      unlock();
      document.removeEventListener('pointerdown', once, true);
      document.removeEventListener('touchstart', once, true);
      document.removeEventListener('keydown', once, true);
    };
    document.addEventListener('pointerdown', once, true);
    document.addEventListener('touchstart', once, true);
    document.addEventListener('keydown', once, true);
  }
  bindAutoUnlock();

  function cleanupNode(src, nodes) {
    if (!src) return;
    src.onended = function () {
      try { src.disconnect(); } catch (e) {}
      if (nodes) {
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i] && nodes[i].disconnect) {
            try { nodes[i].disconnect(); } catch (e2) {}
          }
        }
      }
    };
  }

  function playTone(type, f1, f2, dur, vol, delay) {
    var c = ensure();
    if (!c || !masterGain) return;
    var t0 = c.currentTime + (delay || 0);
    var d = Math.max(0.02, dur || 0.1);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(28, f1), t0);
    if (f2 && f2 !== f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, f2), t0 + d);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.22, t0 + Math.min(0.012, d * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g);
    g.connect(masterGain);
    cleanupNode(osc, [g]);
    osc.start(t0);
    osc.stop(t0 + d + 0.025);
  }

  function playNoise(dur, vol, filterType, freq, q, delay) {
    var c = ensure();
    if (!c || !masterGain || !noiseBuffer) return;
    var t0 = c.currentTime + (delay || 0);
    var d = Math.max(0.02, dur || 0.08);
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = c.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(freq || 1200, t0);
    if (q) filter.Q.setValueAtTime(q, t0);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    cleanupNode(src, [filter, g]);
    src.start(t0);
    src.stop(t0 + d + 0.02);
  }

  // 合成兜底魔性笑声（仅在极少数浏览器阻止 MP3 播放时救场，确保永不静音）
  function playSynthLaughFallback(bursts) {
    var count = bursts || 6;
    for (var i = 0; i < count; i++) {
      var d = i * 0.13;
      var base = 260 + (i % 2 === 0 ? 45 : -15) - i * 8;
      playTone('sawtooth', base, base * 0.72, 0.095, 0.22, d);
      playTone('triangle', base * 2.1, base * 1.4, 0.085, 0.14, d + 0.01);
    }
  }

  // ==================== 真实大笑奶蛙音频接口 ====================

  /**
   * 通关摆完招牌招架姿势后必播：完整播放真人魔性大笑 MP3
   */
  function playVictoryLaugh() {
    if (muted) return false;
    ensureLaughElements();
    stopRapLaugh();

    if (victoryLaughEl) {
      try {
        victoryLaughEl.pause();
        victoryLaughEl.currentTime = 0;
        victoryLaughEl.muted = false;
        victoryLaughEl.volume = 0.98;
        victoryLaughEl.playbackRate = 1.0;
        var p = victoryLaughEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            playSynthLaughFallback(7);
          });
        }
        return true;
      } catch (e) {
        playSynthLaughFallback(7);
        return false;
      }
    }
    playSynthLaughFallback(7);
    return false;
  }

  /**
   * 开启 Rap 大笑觉醒模式时播放：动感节奏起手 + 真实大笑 MP3
   */
  function playRapLaugh() {
    if (muted) return false;
    ensureLaughElements();

    // 唤醒瞬间唱片刮擦 + 低音轰鸣
    playTone('sawtooth', 160, 520, 0.12, 0.22, 0);
    playTone('triangle', 95, 42, 0.28, 0.34, 0.04);
    playNoise(0.10, 0.18, 'highpass', 2400, 1.0, 0);

    if (rapLaughStopTimer) {
      clearTimeout(rapLaughStopTimer);
      rapLaughStopTimer = null;
    }

    if (rapLaughEl) {
      try {
        rapLaughEl.pause();
        rapLaughEl.currentTime = 0;
        rapLaughEl.muted = false;
        rapLaughEl.volume = 0.92;
        rapLaughEl.playbackRate = 1.08;
        var p = rapLaughEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            playSynthLaughFallback(5);
          });
        }
        // Rap 爆发笑声持续约 3.2 秒，避免掩盖后续节拍鼓点
        rapLaughStopTimer = setTimeout(function () {
          stopRapLaugh();
        }, 3200);
        return true;
      } catch (e) {
        playSynthLaughFallback(5);
        return false;
      }
    }
    playSynthLaughFallback(5);
    return false;
  }

  function stopRapLaugh() {
    if (rapLaughStopTimer) {
      clearTimeout(rapLaughStopTimer);
      rapLaughStopTimer = null;
    }
    if (rapLaughEl) {
      try {
        rapLaughEl.pause();
        rapLaughEl.currentTime = 0;
      } catch (e) {}
    }
  }

  function stopAllLaugh() {
    stopRapLaugh();
    if (victoryLaughEl) {
      try {
        victoryLaughEl.pause();
        victoryLaughEl.currentTime = 0;
      } catch (e) {}
    }
  }

  // ==================== 舞步打击 & 动作音效 ====================

  function playDanceSwing(stepIndex) {
    var step = Math.max(1, Math.min(4, stepIndex || 1));
    var baseFreq = 260 + step * 55;
    playNoise(0.065, 0.11, 'bandpass', 1100 + step * 280, 1.4, 0);
    playTone('triangle', baseFreq, baseFreq * 1.45, 0.07, 0.12, 0);
  }

  function playDanceHit(stepIndex, isCrit) {
    var step = Math.max(1, Math.min(4, stepIndex || 1));
    var pitchBoost = 1 + (step - 1) * 0.16;
    // 清脆舞步打击瞬态 + 低频打击肉感
    playNoise(0.055, isCrit ? 0.24 : 0.16, 'bandpass', 1800 * pitchBoost, 1.2, 0);
    playTone('triangle', 220 * pitchBoost, 72, 0.09, isCrit ? 0.30 : 0.22, 0);
    playTone('sine', 520 * pitchBoost, 860 * pitchBoost, 0.06, 0.14, 0.01);

    // 第 4 段终结技：重击铁山靠共振
    if (step >= 4 || isCrit) {
      playTone('sawtooth', 155, 48, 0.18, 0.26, 0.01);
      playTone('triangle', 660, 1046, 0.11, 0.18, 0.025);
    }
  }

  // ==================== 6 档甜品唱歌不同音阶和弦 ====================

  function playSingDessert(dessertId) {
    if (dessertId === 'ice_cream_cone') {
      // 白·脆筒冰淇淋：清亮晶莹高音冰晶三和弦 (C6-E6-G6)
      playTone('sine', 1046.5, 1174.7, 0.13, 0.18, 0);
      playTone('triangle', 1318.5, 1318.5, 0.16, 0.15, 0.045);
      playTone('sine', 1568.0, 1568.0, 0.18, 0.12, 0.09);
    } else if (dessertId === 'donut_ring') {
      // 绿·草莓甜甜圈：弹跳回旋三连音 (D5-F#5-A5)
      playTone('triangle', 587.3, 659.3, 0.11, 0.20, 0);
      playTone('triangle', 740.0, 880.0, 0.12, 0.19, 0.05);
      playTone('sine', 880.0, 740.0, 0.16, 0.17, 0.10);
    } else if (dessertId === 'croissant_wave') {
      // 蓝·法式牛角包：酥脆扇形扩张和弦 (E5-G#5-B5-E6)
      playNoise(0.08, 0.12, 'highpass', 2600, 1.0, 0);
      var cw = [659.3, 830.6, 987.8, 1318.5];
      for (var i = 0; i < cw.length; i++) {
        playTone('sawtooth', cw[i] * 0.5, cw[i], 0.12, 0.11, i * 0.028);
      }
    } else if (dessertId === 'burger_bass') {
      // 紫·巨无霸汉堡：浑厚芝士重低音炮 (G2 + G3 + D4 + G4)
      playTone('sawtooth', 146.8, 55.0, 0.30, 0.30, 0);
      playTone('square', 196.0, 98.0, 0.22, 0.18, 0.015);
      playTone('triangle', 392.0, 293.7, 0.18, 0.18, 0.03);
      playNoise(0.14, 0.20, 'lowpass', 720, 1.0, 0);
    } else if (dessertId === 'boba_chord') {
      // 金·黑糖珍珠奶茶：5 连金色五声音阶和弦 (C5-D5-E5-G5-A5)
      var boba = [523.3, 587.3, 659.3, 784.0, 880.0];
      for (var j = 0; j < boba.length; j++) {
        playTone('sine', boba[j], boba[j] * 1.08, 0.12, 0.16, j * 0.042);
        playTone('triangle', boba[j] * 2, boba[j] * 2, 0.07, 0.08, j * 0.042 + 0.01);
      }
    } else if (dessertId === 'popcorn_symphony') {
      // 彩·黄金爆米花桶：华丽交响大七和弦 + 噼啪爆裂
      var sym = [523.3, 659.3, 784.0, 987.8, 1174.7, 1568.0];
      for (var k = 0; k < sym.length; k++) {
        playTone('triangle', sym[k], sym[k] * 1.04, 0.18, 0.14, k * 0.032);
      }
      playNoise(0.07, 0.16, 'bandpass', 2200, 1.6, 0.02);
      playNoise(0.08, 0.16, 'bandpass', 3000, 1.8, 0.12);
    } else {
      // 空手兜底干唱：轻快短音符
      playTone('sine', 493.9, 587.3, 0.11, 0.18, 0);
      playTone('triangle', 587.3, 659.3, 0.09, 0.12, 0.05);
    }
  }

  // ==================== 砸箱 / 拾取 / 闪避 / Rap 鼓点 / 受击 / 礼花 ====================

  function playCrateBreak() {
    playNoise(0.12, 0.26, 'bandpass', 900, 0.9, 0);
    playTone('square', 210, 78, 0.11, 0.20, 0);
    playTone('triangle', 340, 140, 0.09, 0.16, 0.03);
    playNoise(0.08, 0.18, 'highpass', 1800, 1.1, 0.04);
  }

  function playPickup(rarity) {
    // 清脆甜品拾取叮咚声（高稀有度追加华丽高音尾韵）
    playTone('sine', 784.0, 784.0, 0.11, 0.22, 0);
    playTone('sine', 1046.5, 1046.5, 0.18, 0.24, 0.075);
    if (rarity === 'purple' || rarity === 'gold' || rarity === 'rainbow') {
      playTone('triangle', 1318.5, 1568.0, 0.20, 0.20, 0.14);
      if (rarity === 'gold' || rarity === 'rainbow') {
        playTone('sine', 1568.0, 2093.0, 0.24, 0.18, 0.20);
      }
    }
  }

  function playHeal() {
    var notes = [523.3, 659.3, 784.0, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone('sine', notes[i], notes[i] * 1.02, 0.15, 0.18, i * 0.055);
    }
  }

  function playLeap() {
    playTone('sine', 290, 620, 0.11, 0.18, 0);
    playNoise(0.07, 0.10, 'bandpass', 1500, 1.2, 0.01);
  }

  function playRapBeat(beatIndex) {
    var step = (beatIndex || 0) % 4;
    if (step === 0) {
      // Kick 底鼓
      playTone('sine', 135, 42, 0.14, 0.34, 0);
      playTone('triangle', 85, 38, 0.10, 0.20, 0);
    } else if (step === 2) {
      // Snare 军鼓 + 拍手脆响
      playNoise(0.11, 0.24, 'bandpass', 1900, 0.9, 0);
      playTone('triangle', 210, 115, 0.07, 0.18, 0);
    } else {
      // Hi-hat 节奏踩镲
      playNoise(0.045, 0.13, 'highpass', 5200, 1.2, 0);
    }
  }

  function playHurt() {
    playTone('sawtooth', 190, 68, 0.16, 0.26, 0);
    playNoise(0.09, 0.20, 'lowpass', 900, 1.0, 0);
  }

  function playBossWarning() {
    playTone('sawtooth', 330, 220, 0.22, 0.22, 0);
    playTone('sawtooth', 330, 220, 0.22, 0.22, 0.26);
    playTone('triangle', 440, 165, 0.34, 0.24, 0.52);
  }

  function playVictoryFanfare() {
    // 礼花绽放 + 胜利铜管短号
    var fanfare = [523.3, 659.3, 784.0, 1046.5];
    for (var i = 0; i < fanfare.length; i++) {
      playTone('triangle', fanfare[i], fanfare[i], i === 3 ? 0.38 : 0.13, 0.22, i * 0.095);
    }
    // 礼花爆裂噼啪
    playNoise(0.16, 0.20, 'bandpass', 2400, 0.8, 0.16);
    playNoise(0.18, 0.18, 'highpass', 3200, 1.0, 0.34);
    playTone('sine', 1318.5, 1760.0, 0.22, 0.14, 0.32);
  }

  function playUiClick() {
    playTone('sine', 640, 860, 0.055, 0.14, 0);
  }

  function playGoCue() {
    playTone('triangle', 587.3, 659.3, 0.09, 0.20, 0);
    playTone('triangle', 880.0, 1174.7, 0.14, 0.22, 0.07);
  }

  function playEnemyDefeat(isBoss) {
    if (isBoss) {
      playNoise(0.24, 0.28, 'lowpass', 640, 0.9, 0);
      playTone('sawtooth', 180, 44, 0.34, 0.30, 0);
      playTone('triangle', 523.3, 1046.5, 0.22, 0.22, 0.08);
    } else {
      playNoise(0.08, 0.18, 'bandpass', 1400, 1.1, 0);
      playTone('triangle', 320, 540, 0.10, 0.18, 0);
    }
  }

  function playDefeat() {
    var notes = [329.6, 293.7, 246.9, 174.6];
    for (var i = 0; i < notes.length; i++) {
      playTone('sawtooth', notes[i], notes[i] * 0.88, 0.18, 0.18, i * 0.13);
    }
  }

  function playBossSkill() {
    playTone('sawtooth', 240, 420, 0.14, 0.18, 0);
    playNoise(0.08, 0.14, 'bandpass', 1600, 1.0, 0.02);
  }

  function playShoot() {
    playTone('triangle', 480, 260, 0.07, 0.14, 0);
  }

  function setMuted(m) {
    muted = !!m;
    if (masterGain && ctx) {
      try {
        masterGain.gain.setValueAtTime(muted ? 0 : 0.34, ctx.currentTime);
      } catch (e) {}
    }
    if (victoryLaughEl) {
      victoryLaughEl.muted = muted;
      victoryLaughEl.volume = muted ? 0 : 0.98;
      if (muted) {
        try { victoryLaughEl.pause(); } catch (e2) {}
      }
    }
    if (rapLaughEl) {
      rapLaughEl.muted = muted;
      rapLaughEl.volume = muted ? 0 : 0.92;
      if (muted) {
        try { rapLaughEl.pause(); } catch (e3) {}
      }
    }
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function suspend() {
    if (ctx && ctx.state === 'running' && ctx.suspend) {
      ctx.suspend().catch(function () {});
    }
    if (victoryLaughEl && !victoryLaughEl.paused) {
      try { victoryLaughEl.pause(); } catch (e) {}
    }
    if (rapLaughEl && !rapLaughEl.paused) {
      try { rapLaughEl.pause(); } catch (e) {}
    }
  }

  function resume() {
    if (muted) return;
    if (ctx && ctx.state === 'suspended' && ctx.resume) {
      ctx.resume().catch(function () {});
    }
  }

  global.QuestAudio = {
    FINALE_LAUGH_URL: FINALE_LAUGH_URL,
    ensure: ensure,
    unlock: unlock,
    playVictoryLaugh: playVictoryLaugh,
    playRapLaugh: playRapLaugh,
    playRapActivate: playRapLaugh,
    stopRapLaugh: stopRapLaugh,
    stopAllLaugh: stopAllLaugh,
    stopLaugh: stopAllLaugh,
    playDanceSwing: playDanceSwing,
    playDanceStep: playDanceSwing,
    playDanceHit: playDanceHit,
    playHit: function (isFinisher) { playDanceHit(isFinisher ? 4 : 2, !!isFinisher); },
    playSingDessert: playSingDessert,
    playSing: playSingDessert,
    playCrateBreak: playCrateBreak,
    playCrateSmash: playCrateBreak,
    playPickup: playPickup,
    playHeal: playHeal,
    playLeap: playLeap,
    playJump: playLeap,
    playRapBeat: playRapBeat,
    playHurt: playHurt,
    playPlayerHurt: playHurt,
    playBossWarning: playBossWarning,
    playBossWarn: playBossWarning,
    playBossPhase: playRapLaugh,
    playBossSkill: playBossSkill,
    playBossDash: playBossSkill,
    playShoot: playShoot,
    playGoCue: playGoCue,
    playEnemyDefeat: playEnemyDefeat,
    playDefeat: playDefeat,
    playVictoryFanfare: playVictoryFanfare,
    playUiClick: playUiClick,
    setMuted: setMuted,
    toggleMuted: toggleMuted,
    toggleMute: toggleMuted,
    getMuted: function () { return muted; },
    suspend: suspend,
    resume: resume
  };
})(window);
