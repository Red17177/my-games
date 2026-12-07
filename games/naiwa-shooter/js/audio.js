(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var laughAudio = null;
  var laughUnlocked = false;
  var LAUGH_MP3_SRC = '../laughing-naiwa/assets/finale-laugh.mp3';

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

  function unlockLaughMp3() {
    if (laughUnlocked || typeof global.Audio !== 'function') return;
    try {
      if (!laughAudio) {
        laughAudio = new global.Audio(LAUGH_MP3_SRC);
        laughAudio.preload = 'auto';
        laughAudio.volume = 0.72;
      }
      var p = laughAudio.play();
      if (p && p.then) {
        p.then(function () {
          laughAudio.pause();
          laughAudio.currentTime = 0;
          laughUnlocked = true;
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function stopLaughMp3() {
    if (!laughAudio) return;
    try {
      laughAudio.pause();
      laughAudio.currentTime = 0;
    } catch (e) {}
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
    if (kind === 'laugh_laser') tone('triangle', 700, 960, 0.045, 0.075, 0);
    else if (kind === 'egg_homing') tone('sine', 430, 650, 0.06, 0.08, 0);
    else tone('sine', 560, 340, 0.04, 0.07, 0);
  }

  function playGraze() {
    tone('square', 1120, 1580, 0.032, 0.06, 0);
  }

  function playExplosion(big) {
    if (big) {
      tone('sawtooth', 180, 40, 0.36, 0.28, 0);
      tone('triangle', 320, 72, 0.28, 0.22, 0.04);
    } else {
      tone('triangle', 260, 82, 0.11, 0.14, 0);
    }
  }

  function playPowerup() {
    tone('triangle', 523, 784, 0.09, 0.19, 0);
    tone('triangle', 784, 1046, 0.13, 0.21, 0.055);
  }

  function playOverdrive() {
    var notes = [440, 554, 659, 880];
    for (var i = 0; i < notes.length; i++) {
      tone('triangle', notes[i], notes[i] * 1.1, 0.14, 0.2, i * 0.055);
    }
  }

  function playLaughBombFallback() {
    for (var i = 0; i < 6; i++) {
      tone('sawtooth', 520 - i * 32, 300 - i * 16, 0.085, 0.18, i * 0.07);
    }
    tone('triangle', 120, 42, 0.42, 0.26, 0);
  }

  function playLaughBomb() {
    if (muted) return;
    playExplosion(true);
    if (typeof global.Audio === 'function') {
      try {
        if (!laughAudio) {
          laughAudio = new global.Audio(LAUGH_MP3_SRC);
          laughAudio.volume = 0.72;
        }
        laughAudio.currentTime = 0;
        var p = laughAudio.play();
        if (p && p.catch) {
          p.catch(function () { playLaughBombFallback(); });
        }
        return;
      } catch (e) {}
    }
    playLaughBombFallback();
  }

  function playWarning() {
    for (var i = 0; i < 3; i++) {
      tone('sawtooth', 520, 320, 0.18, 0.18, i * 0.28);
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.28;
    if (muted) stopLaughMp3();
    return muted;
  }

  function suspend() {
    if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {});
    if (laughAudio && !laughAudio.paused) {
      try { laughAudio.pause(); } catch (e) {}
    }
  }

  function resume() {
    if (!muted && ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
  }

  global.NaiwaShooterAudio = {
    ensure: ensure,
    unlockLaughMp3: unlockLaughMp3,
    stopLaughMp3: stopLaughMp3,
    playShoot: playShoot,
    playGraze: playGraze,
    playExplosion: playExplosion,
    playPowerup: playPowerup,
    playOverdrive: playOverdrive,
    playLaughBomb: playLaughBomb,
    playWarning: playWarning,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: suspend,
    resume: resume
  };
})(window);
