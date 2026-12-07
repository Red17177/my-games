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
    if (id === 'u') {
      // 唱：高歌三连音旋律
      tone('sine', 523, 659, 0.14, 0.22, 0);
      tone('sine', 659, 784, 0.14, 0.22, 0.08);
      tone('triangle', 784, 1046, 0.24, 0.24, 0.16);
    } else if (id === 'i') {
      // 跳砸：高跃回旋 + 重落地轰鸣
      tone('sine', 300, 720, 0.14, 0.20, 0);
      tone('sawtooth', 180, 58, 0.24, 0.25, 0.20);
    } else if (id === 'o') {
      // Rap：节奏鼓点连拍
      tone('square', 220, 140, 0.06, 0.16, 0);
      tone('triangle', 420, 290, 0.06, 0.18, 0.08);
      tone('square', 260, 160, 0.06, 0.16, 0.16);
    } else if (id === 'h') {
      tone('sawtooth', 240, 520, 0.25, 0.25, 0);
      tone('triangle', 520, 980, 0.28, 0.22, 0.08);
    } else {
      tone('triangle', 340, 740, 0.15, 0.2, 0);
    }
  }

  function playBarrelBoom() {
    tone('sawtooth', 165, 42, 0.34, 0.28, 0);
    tone('triangle', 320, 90, 0.22, 0.20, 0.03);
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
    playBarrelBoom: playBarrelBoom,
    playLoot: playLoot,
    setMuted: setMuted,
    getMuted: function () { return muted; },
    suspend: function () { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend().catch(function () {}); },
    resume: function () { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {}); }
  };
})(window);
