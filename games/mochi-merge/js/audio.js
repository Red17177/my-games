(function (global) {
  'use strict';

  var ctx = null;
  var muted = false;

  // 五声音阶频率（温暖治愈马林巴/风铃音色）
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.5];

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, gainPeak, delay) {
    var c = ensureCtx();
    if (!c) return;
    var now = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playDrop() {
    var c = ensureCtx();
    if (!c) return;
    var now = c.currentTime;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  function playMerge(newTier, combo) {
    var idx = Math.min(SCALE.length - 1, Math.max(0, newTier + Math.min(3, (combo || 1) - 1)));
    var base = SCALE[idx];
    playTone(base, 0.22, 'sine', 0.16, 0);
    playTone(base * 1.5, 0.18, 'triangle', 0.08, 0.035);
    if (newTier >= 7) {
      playTone(base * 2, 0.32, 'sine', 0.12, 0.07);
    }
  }

  function playCrownFanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      playTone(f, 0.38, 'triangle', 0.14, i * 0.075);
    });
  }

  function playShake() {
    playTone(180, 0.14, 'sine', 0.11, 0);
    playTone(260, 0.16, 'triangle', 0.11, 0.06);
  }

  function playGameOver() {
    [392, 329.63, 261.63].forEach(function (f, i) {
      playTone(f, 0.26, 'sine', 0.11, i * 0.11);
    });
  }

  function playUiClick() {
    playTone(540, 0.06, 'sine', 0.07, 0);
  }

  function setMuted(val) {
    muted = !!val;
    return muted;
  }

  function isMuted() { return muted; }

  global.MochiAudio = {
    playDrop: playDrop,
    playMerge: playMerge,
    playCrownFanfare: playCrownFanfare,
    playShake: playShake,
    playGameOver: playGameOver,
    playUiClick: playUiClick,
    setMuted: setMuted,
    isMuted: isMuted
  };
})(window);
