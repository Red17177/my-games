(function (global) {
  'use strict';

  var ctx = null;
  var muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }

  function tone(freq, dur, type, vol, delay) {
    var c = ensureCtx();
    if (!c) return;
    var t = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function playUiClick() { tone(560, 0.06, 'sine', 0.07, 0); }
  function playMoveTick() { tone(240, 0.04, 'triangle', 0.04, 0); }
  function playDrop() {
    tone(420, 0.12, 'triangle', 0.09, 0);
    tone(290, 0.16, 'sine', 0.08, 0.06);
  }
  function playClamp() {
    tone(180, 0.09, 'square', 0.06, 0);
    tone(320, 0.08, 'triangle', 0.08, 0.05);
  }
  function playSlip() {
    tone(330, 0.12, 'sine', 0.09, 0);
    tone(210, 0.18, 'triangle', 0.09, 0.08);
  }
  function playCatch(isRare) {
    var notes = isRare ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
    notes.forEach(function (f, i) {
      tone(f, 0.28, 'triangle', 0.13, i * 0.065);
    });
  }
  function playFinish() {
    [523.25, 440, 392].forEach(function (f, i) { tone(f, 0.22, 'sine', 0.1, i * 0.1); });
  }

  global.ClawAudio = {
    playUiClick: playUiClick,
    playMoveTick: playMoveTick,
    playDrop: playDrop,
    playClamp: playClamp,
    playSlip: playSlip,
    playCatch: playCatch,
    playFinish: playFinish,
    setMuted: function (v) { muted = !!v; return muted; },
    isMuted: function () { return muted; }
  };
})(window);
