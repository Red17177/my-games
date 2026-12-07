(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var muted = false;
  var suspended = false;

  var LAUGH_SRC = '../laughing-naiwa/assets/finale-laugh.mp3';
  var laughAudio = null;
  var laughUnlocked = false;
  var laughFailed = false;
  var boostLaughWanted = false;
  var fallbackLaughTimer = 0;

  function ensureLaughAudio() {
    if (laughAudio || laughFailed || typeof global.Audio !== 'function') return laughAudio;
    try {
      var el = new global.Audio(LAUGH_SRC);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.65;
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('error', function () { laughFailed = true; });
      }
      laughAudio = el;
    } catch (e) {
      laughFailed = true;
    }
    return laughAudio;
  }

  function unlockLaugh() {
    var el = ensureLaughAudio();
    if (!el || laughUnlocked) return;
    laughUnlocked = true;
    try {
      var p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          if (!boostLaughWanted || muted || suspended) {
            el.pause();
            try { el.currentTime = 0; } catch (e) {}
          }
        }).catch(function () {});
      } else if (!boostLaughWanted || muted || suspended) {
        el.pause();
        try { el.currentTime = 0; } catch (e2) {}
      }
    } catch (e3) {}
  }

  function stopLaughAudio() {
    if (fallbackLaughTimer) {
      clearInterval(fallbackLaughTimer);
      fallbackLaughTimer = 0;
    }
    if (!laughAudio) return;
    try {
      laughAudio.pause();
      laughAudio.currentTime = 0;
    } catch (e) {}
  }

  function startFallbackLaughLoop() {
    if (fallbackLaughTimer || muted || suspended) return;
    var beat = function () {
      if (!boostLaughWanted || muted || suspended) return;
      tone('triangle', 380, 560, 0.09, 0.16, 0);
      tone('sine', 420, 620, 0.09, 0.14, 0.13);
    };
    beat();
    fallbackLaughTimer = setInterval(beat, 320);
  }

  function setBoostLaugh(active) {
    var next = !!active;
    if (next === boostLaughWanted && (next ? (laughAudio && !laughAudio.paused) || fallbackLaughTimer : (!laughAudio || laughAudio.paused))) {
      return;
    }
    boostLaughWanted = next;
    if (!boostLaughWanted || muted || suspended) {
      stopLaughAudio();
      return;
    }
    var el = ensureLaughAudio();
    if (el && !laughFailed) {
      try {
        el.volume = 0.65;
        if (el.paused) {
          var p = el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(function () { startFallbackLaughLoop(); });
          }
        }
      } catch (e) {
        startFallbackLaughLoop();
      }
    } else {
      startFallbackLaughLoop();
    }
  }

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.32;
        master.connect(ctx.destination);
        var len = Math.floor(ctx.sampleRate * 0.5);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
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
    g.gain.linearRampToValueAtTime(vol || 0.22, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    cleanup(osc, [g]);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playEat(big) {
    if (big) {
      tone('triangle', 420, 880, 0.14, 0.26, 0);
      tone('sine', 660, 1180, 0.12, 0.18, 0.04);
    } else {
      tone('sine', 520 + Math.random() * 140, 860, 0.08, 0.16, 0);
    }
  }

  function playPowerup(kind) {
    if (kind === 'naishi') {
      tone('sawtooth', 160, 68, 0.22, 0.28, 0);
      tone('triangle', 480, 760, 0.12, 0.22, 0.08);
      tone('triangle', 540, 840, 0.12, 0.22, 0.20);
    } else {
      tone('triangle', 440, 660, 0.10, 0.22, 0);
      tone('triangle', 660, 990, 0.14, 0.24, 0.07);
    }
  }

  function playKill() {
    tone('triangle', 360, 720, 0.12, 0.26, 0);
    tone('triangle', 540, 1080, 0.16, 0.26, 0.06);
  }

  function playShieldBlock() {
    tone('sine', 780, 320, 0.18, 0.28, 0);
    tone('triangle', 520, 920, 0.12, 0.22, 0.05);
  }

  function playGameOver() {
    tone('sawtooth', 320, 120, 0.28, 0.24, 0);
    tone('triangle', 220, 88, 0.32, 0.22, 0.14);
  }

  function setMuted(flag) {
    muted = !!flag;
    if (master && ctx) master.gain.setValueAtTime(muted ? 0 : 0.32, ctx.currentTime);
    if (muted) stopLaughAudio();
    else if (boostLaughWanted && !suspended) setBoostLaugh(true);
    return muted;
  }

  function suspend() {
    suspended = true;
    stopLaughAudio();
    if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {});
  }

  function resume() {
    suspended = false;
    if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
    if (boostLaughWanted && !muted) setBoostLaugh(true);
  }

  global.NaiwaSnakeAudio = {
    ensure: ensure,
    unlockLaugh: unlockLaugh,
    setBoostLaugh: setBoostLaugh,
    isBoostLaughActive: function () {
      if (!boostLaughWanted || muted || suspended) return false;
      return !!(fallbackLaughTimer || (laughAudio && !laughAudio.paused));
    },
    playEat: playEat,
    playPowerup: playPowerup,
    playKill: playKill,
    playShieldBlock: playShieldBlock,
    playGameOver: playGameOver,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: suspend,
    resume: resume
  };
})(window);
