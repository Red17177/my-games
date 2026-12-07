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
    osc.type = type || 'sine';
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

  function playShoot(kind) {
    if (kind === 'laugh_laser') tone('triangle', 680, 920, 0.05, 0.09, 0);
    else if (kind === 'egg_homing') tone('sine', 420, 620, 0.07, 0.1, 0);
    else tone('sine', 540, 320, 0.045, 0.08, 0);
  }

  function playExplosion(big) {
    if (big) {
      tone('sawtooth', 180, 42, 0.35, 0.28, 0);
      tone('triangle', 320, 75, 0.28, 0.22, 0.04);
    } else {
      tone('triangle', 260, 80, 0.12, 0.16, 0);
    }
  }

  function playPowerup() {
    tone('triangle', 523, 784, 0.1, 0.2, 0);
    tone('triangle', 784, 1046, 0.14, 0.22, 0.06);
  }

  function playOverdrive() {
    var notes = [440, 554, 659, 880];
    for (var i = 0; i < notes.length; i++) {
      tone('triangle', notes[i], notes[i] * 1.15, 0.12, 0.22, i * 0.055);
    }
  }

  function playBomb() {
    tone('sawtooth', 260, 55, 0.55, 0.3, 0);
    tone('sine', 660, 1320, 0.25, 0.24, 0.06);
  }

  function playHurt() {
    tone('sawtooth', 240, 90, 0.22, 0.24, 0);
  }

  function playWarning() {
    tone('square', 440, 330, 0.16, 0.2, 0);
    tone('square', 440, 330, 0.16, 0.2, 0.24);
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.28, ctx.currentTime);
    return muted;
  }

  global.NaiwaShooterAudio = {
    ensure: ensure,
    playShoot: playShoot,
    playExplosion: playExplosion,
    playPowerup: playPowerup,
    playOverdrive: playOverdrive,
    playBomb: playBomb,
    playHurt: playHurt,
    playWarning: playWarning,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: function () { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {}); },
    resume: function () { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {}); }
  };
})(window);
