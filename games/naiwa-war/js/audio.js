(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.28;
        master.connect(ctx.destination);
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
    return ctx;
  }

  function cleanup(src, nodes) {
    if (!src) return;
    src.onended = function () {
      try { src.disconnect(); } catch (e) {}
      if (Array.isArray(nodes)) {
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i] && nodes[i].disconnect) {
            try { nodes[i].disconnect(); } catch (e2) {}
          }
        }
      }
    };
  }

  function tone(type, f1, f2, dur, vol, delay) {
    var c = ensure();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(f1, t0);
    if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    cleanup(osc, [g]);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playWaveHorn() {
    tone('sawtooth', 260, 390, 0.22, 0.18, 0);
    tone('triangle', 390, 520, 0.28, 0.22, 0.12);
  }

  function playMarshalRoar() {
    tone('sawtooth', 220, 480, 0.28, 0.28, 0);
    tone('triangle', 520, 880, 0.32, 0.24, 0.08);
    tone('sine', 660, 990, 0.26, 0.2, 0.18);
  }

  function playHit(heavy) {
    tone('triangle', heavy ? 160 : 280, 75, 0.07, heavy ? 0.16 : 0.09, 0);
  }

  function playResult(win) {
    var notes = win ? [440, 554, 659, 880] : [340, 290, 220];
    for (var i = 0; i < notes.length; i++) {
      tone('triangle', notes[i], notes[i], 0.18, 0.22, i * 0.1);
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
    return muted;
  }

  global.NaiwaWarAudio = {
    ensure: ensure,
    playWaveHorn: playWaveHorn,
    playMarshalRoar: playMarshalRoar,
    playHit: playHit,
    playResult: playResult,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: function () { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {}); },
    resume: function () { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {}); }
  };
})(window);
