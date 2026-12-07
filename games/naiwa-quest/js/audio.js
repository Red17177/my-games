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
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    cleanup(osc, [g]);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playHit(crit) {
    tone(crit ? 'sawtooth' : 'triangle', crit ? 420 : 280, 90, 0.09, crit ? 0.24 : 0.16, 0);
  }

  function playJump() {
    tone('sine', 280, 560, 0.11, 0.18, 0);
  }

  function playSkill(id) {
    if (id === 'l' || id === 'h') {
      tone('sawtooth', 240, 520, 0.25, 0.25, 0);
      tone('triangle', 520, 980, 0.28, 0.22, 0.08);
    } else {
      tone('triangle', 340, 740, 0.15, 0.2, 0);
    }
  }

  function playLoot() {
    var ns = [523, 659, 784, 1046];
    for (var i = 0; i < ns.length; i++) tone('triangle', ns[i], ns[i], 0.12, 0.2, i * 0.06);
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
    return muted;
  }

  global.NaiwaQuestAudio = {
    ensure: ensure,
    playHit: playHit,
    playJump: playJump,
    playSkill: playSkill,
    playLoot: playLoot,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: function () { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {}); },
    resume: function () { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {}); }
  };
})(window);
