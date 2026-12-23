/* 奶蛙快跑 · 音频系统（真实 finale-laugh 大笑 + WebAudio 冬日踩雪拟音与探险 BGM）
 * - 使用 assets/finale-laugh.js (base64 MP3) + ./assets/finale-laugh.mp3 双重兜底，兼容 file:// 与各端浏览器
 * - 支持移动端首次交互安全解锁 AudioContext 与 HTMLAudioElement
 * - 深雪/常规雪/冰面/木栈道四种差异化踩雪声效 + 滑铲犁雪持续沙沙声 + 轻快雪林马林巴 BGM
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};

  var ctx = null;
  var masterGain = null;
  var musicGain = null;
  var sfxGain = null;
  var noiseBuf = null;
  var laughBuf = null;
  var decodingLaugh = false;

  var muted = false;
  var musicVol = 0.6;
  var sfxVol = 0.9;
  var unlocked = false;

  // 真实笑声控制
  var activeLaughSrc = null;
  var activeLaughGain = null;
  var laughFallbackEl = null;
  var laughStopTimer = null;

  // 滑铲持续犁雪声与高空滑索钢缆声
  var slideLoop = null;
  var ziplineLoop = null;

  // BGM 调度器
  var bgmPlaying = false;
  var bgmTimer = null;
  var bgmStep = 0;
  var bgmRageMode = false;

  // 雪怪贴背喘息计时
  var breathTimer = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      applyVolumes();
      buildNoiseBuffer();
      decodeLaughBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function applyVolumes() {
    if (!ctx || !masterGain) return;
    var now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
    musicGain.gain.setTargetAtTime(musicVol * 0.42, now, 0.03);
    sfxGain.gain.setTargetAtTime(sfxVol, now, 0.02);
    if (laughFallbackEl) {
      laughFallbackEl.muted = muted;
      laughFallbackEl.volume = clamp(sfxVol * 0.9, 0, 1);
    }
  }

  function buildNoiseBuffer() {
    if (!ctx || noiseBuf) return;
    var sr = ctx.sampleRate;
    var len = sr * 2;
    noiseBuf = ctx.createBuffer(1, len, sr);
    var d = noiseBuf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      last = last * 0.35 + w * 0.65;
      d[i] = last;
    }
  }

  function b64ToUint8(b64) {
    var bin = global.atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function decodeLaughBuffer() {
    if (!ctx || laughBuf || decodingLaugh) return;
    decodingLaugh = true;
    var finish = function (buf) {
      decodingLaugh = false;
      if (!buf) return;
      try {
        var res = ctx.decodeAudioData(buf, function (decoded) {
          laughBuf = decoded;
        }, function () {});
        if (res && typeof res.catch === 'function') res.catch(function () {});
      } catch (e) {}
    };

    if (global.NAIWA_LAUGH_B64) {
      try {
        var bytes = b64ToUint8(global.NAIWA_LAUGH_B64);
        finish(bytes.buffer);
        return;
      } catch (e) {}
    }

    if (typeof global.fetch === 'function') {
      global.fetch('./assets/finale-laugh.mp3').then(function (r) {
        if (!r.ok) throw new Error('http');
        return r.arrayBuffer();
      }).then(finish).catch(function () { decodingLaugh = false; });
    } else {
      decodingLaugh = false;
    }
  }

  function getFallbackLaughEl() {
    if (laughFallbackEl) return laughFallbackEl;
    if (typeof global.Audio !== 'function') return null;
    try {
      var src = global.NAIWA_LAUGH_B64
        ? ('data:audio/mpeg;base64,' + global.NAIWA_LAUGH_B64)
        : './assets/finale-laugh.mp3';
      var el = new global.Audio(src);
      el.preload = 'auto';
      el.muted = muted;
      el.volume = clamp(sfxVol * 0.9, 0, 1);
      laughFallbackEl = el;
    } catch (e) {}
    return laughFallbackEl;
  }

  function unlock() {
    var c = ensureContext();
    if (c && c.state === 'suspended') {
      try { c.resume().catch(function () {}); } catch (e) {}
    }
    if (!laughBuf) decodeLaughBuffer();
    if (!unlocked) {
      unlocked = true;
      var el = getFallbackLaughEl();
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
            }).catch(function () { el.muted = prevMuted; });
          }
        } catch (e) {}
      }
    }
  }

  // ---------------- 真实笑声控制 ----------------
  function stopRageLaugh() {
    if (laughStopTimer) {
      global.clearTimeout(laughStopTimer);
      laughStopTimer = null;
    }
    if (activeLaughSrc && ctx && activeLaughGain) {
      try {
        var now = ctx.currentTime;
        activeLaughGain.gain.cancelScheduledValues(now);
        activeLaughGain.gain.setValueAtTime(activeLaughGain.gain.value, now);
        activeLaughGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
        var srcToStop = activeLaughSrc;
        global.setTimeout(function () {
          try { srcToStop.stop(); } catch (e) {}
        }, 220);
      } catch (e) {}
    }
    activeLaughSrc = null;
    activeLaughGain = null;
    if (laughFallbackEl) {
      try { laughFallbackEl.pause(); laughFallbackEl.loop = false; } catch (e) {}
    }
  }

  function startRageLaugh(rate) {
    if (muted) return;
    unlock();
    stopRageLaugh();
    var r = clamp(rate || 1.0, 0.72, 1.3);
    if (ctx && laughBuf) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = laughBuf;
        src.loop = true;
        src.playbackRate.value = r;
        var g = ctx.createGain();
        var now = ctx.currentTime;
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.95, now + 0.08);
        src.connect(g);
        g.connect(sfxGain);
        src.start(now, 0);
        activeLaughSrc = src;
        activeLaughGain = g;
        return;
      } catch (e) {}
    }
    var el = getFallbackLaughEl();
    if (el) {
      try {
        el.loop = true;
        el.playbackRate = r;
        el.currentTime = 0;
        el.muted = muted;
        el.volume = clamp(sfxVol * 0.9, 0, 1);
        var p = el.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
  }

  function playChuckle(rate, dur) {
    if (muted) return;
    unlock();
    stopRageLaugh();
    var r = clamp(rate || 1.0, 0.72, 1.3);
    var d = clamp(dur || 1.5, 0.4, 5.0);
    if (ctx && laughBuf) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = laughBuf;
        src.playbackRate.value = r;
        var g = ctx.createGain();
        var now = ctx.currentTime;
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.9, now + 0.05);
        g.gain.setValueAtTime(0.9, now + Math.max(0.1, d - 0.18));
        g.gain.linearRampToValueAtTime(0.0001, now + d);
        src.connect(g);
        g.connect(sfxGain);
        src.start(now, 0);
        src.stop(now + d + 0.04);
        activeLaughSrc = src;
        activeLaughGain = g;
        return;
      } catch (e) {}
    }
    var el = getFallbackLaughEl();
    if (el) {
      try {
        el.loop = false;
        el.playbackRate = r;
        el.currentTime = 0;
        el.muted = muted;
        el.volume = clamp(sfxVol * 0.9, 0, 1);
        var p = el.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        laughStopTimer = global.setTimeout(function () {
          try { el.pause(); el.currentTime = 0; } catch (e) {}
        }, d * 1000);
      } catch (e) {}
    }
  }

  // ---------------- 拟音工具 ----------------
  function playNoiseBurst(dur, filterType, freq, q, gainAmt, panVal, pitchDrop) {
    if (muted || !ctx || !noiseBuf) return;
    var now = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    var flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    if (pitchDrop) flt.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.45), now + dur);
    flt.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainAmt, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(flt);
    flt.connect(g);
    if (ctx.createStereoPanner && typeof panVal === 'number') {
      var pan = ctx.createStereoPanner();
      pan.pan.value = clamp(panVal, -0.8, 0.8);
      g.connect(pan);
      pan.connect(sfxGain);
    } else {
      g.connect(sfxGain);
    }
    src.start(now, Math.random() * 1.1);
    src.stop(now + dur + 0.03);
  }

  function playTone(type, f0, f1, dur, gainAmt, delay) {
    if (muted || !ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainAmt, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // 踩雪脚步声（深雪：厚实双层嘎吱 / 常规雪：清脆踏雪 / 冰面：冰刀呲滑 / 木栈道：咚哒木板）
  function playStep(terrain, side) {
    if (muted || !ensureContext()) return;
    var pan = (side || 0) * 0.28;
    if (terrain === 'deep') {
      // 深雪踩实“嘎—吱”双段压缩感
      playNoiseBurst(0.11, 'bandpass', 620 + Math.random() * 140, 1.3, 0.34, pan, true);
      playNoiseBurst(0.09, 'highpass', 2300 + Math.random() * 400, 0.9, 0.16, pan, false);
      playTone('sine', 120, 68, 0.08, 0.12, 0);
    } else if (terrain === 'ice') {
      // 冰刀刮冰“嘶~”
      playNoiseBurst(0.12, 'bandpass', 3600 + Math.random() * 900, 3.2, 0.15, pan, false);
    } else if (terrain === 'plank') {
      // 松木栈道空心木板声
      playTone('triangle', 175 + Math.random() * 25, 85, 0.075, 0.24, 0);
      playNoiseBurst(0.04, 'bandpass', 950, 2.0, 0.12, pan, true);
    } else {
      // 普通压实雪“沙咔”
      playNoiseBurst(0.075, 'bandpass', 1450 + Math.random() * 300, 1.4, 0.2, pan, true);
    }
  }

  function playSlideLoop(active, terrain) {
    if (!ctx || !noiseBuf || muted || !active) {
      if (slideLoop) {
        try {
          var now = ctx ? ctx.currentTime : 0;
          slideLoop.gain.gain.setTargetAtTime(0.0001, now, 0.04);
          var src = slideLoop.src;
          global.setTimeout(function () { try { src.stop(); } catch (e) {} }, 120);
        } catch (e) {}
        slideLoop = null;
      }
      return;
    }
    var freq = terrain === 'ice' ? 4200 : (terrain === 'deep' ? 1100 : 1850);
    if (!slideLoop) {
      try {
        var now2 = ctx.currentTime;
        var src2 = ctx.createBufferSource();
        src2.buffer = noiseBuf;
        src2.loop = true;
        var flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(freq, now2);
        flt.Q.value = terrain === 'ice' ? 2.4 : 0.9;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now2);
        g.gain.linearRampToValueAtTime(0.24, now2 + 0.05);
        src2.connect(flt);
        flt.connect(g);
        g.connect(sfxGain);
        src2.start(now2);
        slideLoop = { src: src2, flt: flt, gain: g };
      } catch (e) {}
    } else {
      slideLoop.flt.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
    }
  }

  // 高空滑索：金属滑轮高速刮钢缆循环声（bandpass 3200Hz 噪声 + 柔和高频三角波泛音起伏）
  function playZiplineLoop(active) {
    if (!active || muted) {
      if (ziplineLoop) {
        try {
          var now = ctx ? ctx.currentTime : 0;
          ziplineLoop.gain.gain.setTargetAtTime(0.0001, now, 0.04);
          var ref = ziplineLoop;
          global.setTimeout(function () {
            try { ref.src.stop(); } catch (e) {}
            try { ref.osc.stop(); } catch (e) {}
            try { ref.lfo.stop(); } catch (e) {}
          }, 120);
        } catch (e) {}
        ziplineLoop = null;
      }
      return;
    }
    if (!ensureContext() || !noiseBuf) return;
    if (!ziplineLoop) {
      try {
        var now2 = ctx.currentTime;
        var src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        var flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(3200, now2);
        flt.Q.value = 3.0;
        var noiseG = ctx.createGain();
        noiseG.gain.setValueAtTime(0.18, now2);

        var osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1480, now2);
        var lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(6.5, now2);
        var lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(55, now2);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        var oscG = ctx.createGain();
        oscG.gain.setValueAtTime(0.055, now2);

        var g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now2);
        g.gain.linearRampToValueAtTime(1.0, now2 + 0.06);

        src.connect(flt);
        flt.connect(noiseG);
        noiseG.connect(g);
        osc.connect(oscG);
        oscG.connect(g);
        g.connect(sfxGain);

        src.start(now2);
        osc.start(now2);
        lfo.start(now2);
        ziplineLoop = { src: src, flt: flt, osc: osc, lfo: lfo, gain: g };
      } catch (e) {}
    }
  }

  // 走钢丝脚步声：金属弦微震颤清脆短音（triangle 520→460Hz + 极短高通金属擦音，支持立体声 pan）
  function playTightropeStep(side) {
    if (muted || !ensureContext()) return;
    var pan = clamp((side || 0) * 0.28, -0.8, 0.8);
    var now = ctx.currentTime;
    try {
      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      var f0 = 520 + (Math.random() - 0.5) * 20;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.075);

      var shimmer = ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(f0 * 2.0, now);
      shimmer.frequency.exponentialRampToValueAtTime(920, now + 0.055);
      var shG = ctx.createGain();
      shG.gain.setValueAtTime(0.05, now);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      osc.connect(g);
      shimmer.connect(shG);
      shG.connect(g);
      if (ctx.createStereoPanner) {
        var pNode = ctx.createStereoPanner();
        pNode.pan.value = pan;
        g.connect(pNode);
        pNode.connect(sfxGain);
      } else {
        g.connect(sfxGain);
      }
      osc.start(now);
      shimmer.start(now);
      osc.stop(now + 0.095);
      shimmer.stop(now + 0.075);
    } catch (e) {}
    playNoiseBurst(0.032, 'highpass', 4200 + Math.random() * 500, 1.8, 0.11, pan, false);
  }

  // 东北老式林场运木蒸汽雪车鸣笛预警（双音和弦 240Hz+300Hz 低通滤波，约 0.45s 带微微下滑）
  function playTrainHorn() {
    if (muted || !ensureContext()) return;
    var now = ctx.currentTime;
    var dur = 0.45;
    try {
      var osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(240, now);
      osc1.frequency.exponentialRampToValueAtTime(226, now + dur);

      var osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(300, now);
      osc2.frequency.exponentialRampToValueAtTime(284, now + dur);

      var g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.55, now);
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.7, now);

      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(760, now);
      flt.Q.value = 1.1;

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.04);
      g.gain.setValueAtTime(0.26, now + 0.31);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(flt);
      g2.connect(flt);
      flt.connect(g);
      g.connect(sfxGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.03);
      osc2.stop(now + dur + 0.03);
    } catch (e) {}
  }

  // 踩空坠谷风声（bandpass 噪声 1200Hz→260Hz 快速滑落 + 低频 sine 下滑，约 0.38s）
  function playChasmFall() {
    if (muted || !ensureContext()) return;
    var now = ctx.currentTime;
    var dur = 0.38;
    if (noiseBuf) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        var flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.Q.value = 1.6;
        flt.frequency.setValueAtTime(1200, now);
        flt.frequency.exponentialRampToValueAtTime(260, now + dur);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.3, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(sfxGain);
        src.start(now, Math.random() * 0.8);
        src.stop(now + dur + 0.03);
      } catch (e) {}
    }
    playTone('sine', 240, 68, dur, 0.22, 0);
  }

  function playJump(boots) {
    if (muted || !ensureContext()) return;
    playTone('sine', boots ? 260 : 220, boots ? 740 : 520, 0.16, 0.22, 0);
    if (boots) playTone('triangle', 420, 960, 0.14, 0.16, 0.03);
    playNoiseBurst(0.07, 'bandpass', 1100, 1.0, 0.14, 0, false);
  }

  function playLand(terrain, heavy) {
    if (muted || !ensureContext()) return;
    var vol = heavy ? 0.38 : 0.24;
    if (terrain === 'plank') {
      playTone('triangle', 150, 58, 0.12, vol, 0);
    } else if (terrain === 'ice') {
      playTone('sine', 240, 110, 0.1, vol * 0.7, 0);
      playNoiseBurst(0.12, 'bandpass', 3200, 2.5, 0.18, 0, false);
    } else {
      // 深雪落地砸出雪窝：沉闷低频+松雪飞溅声
      playTone('sine', 135, 42, heavy ? 0.18 : 0.12, vol, 0);
      playNoiseBurst(heavy ? 0.2 : 0.14, 'bandpass', terrain === 'deep' ? 760 : 1200, 0.9, vol, 0, true);
    }
  }

  function playCoin(combo) {
    if (muted || !ensureContext()) return;
    var c = Math.min(combo || 0, 10);
    var base = 740 * Math.pow(1.045, c);
    playTone('sine', base, base * 1.45, 0.11, 0.18, 0);
    playTone('triangle', base * 1.5, base * 2.0, 0.12, 0.1, 0.035);
  }

  function playPowerup(type) {
    if (muted || !ensureContext()) return;
    var notes = type === 'warmer' ? [523, 659, 784, 1046] : [440, 554, 659, 880];
    notes.forEach(function (f, i) {
      playTone('triangle', f, f * 1.02, 0.14, 0.18, i * 0.045);
    });
  }

  function playSmash() {
    if (muted || !ensureContext()) return;
    playTone('sawtooth', 210, 55, 0.18, 0.24, 0);
    playNoiseBurst(0.22, 'bandpass', 950, 0.8, 0.35, 0, true);
  }

  function playStumble() {
    if (muted || !ensureContext()) return;
    playTone('sawtooth', 190, 72, 0.22, 0.26, 0);
    playNoiseBurst(0.18, 'lowpass', 720, 1.0, 0.28, 0, true);
  }

  function playCrash() {
    if (muted || !ensureContext()) return;
    playSlideLoop(false);
    playZiplineLoop(false);
    stopRageLaugh();
    playTone('sawtooth', 165, 38, 0.42, 0.35, 0);
    playNoiseBurst(0.45, 'lowpass', 600, 0.7, 0.4, 0, true);
  }

  function playYetiRoar() {
    if (muted || !ensureContext()) return;
    playTone('sawtooth', 145, 62, 0.45, 0.28, 0);
    playTone('square', 96, 52, 0.42, 0.15, 0.05);
    playNoiseBurst(0.38, 'bandpass', 420, 1.5, 0.25, 0, true);
  }

  function updateDangerBreath(active, dt) {
    if (!active || muted || !ensureContext()) {
      breathTimer = 0;
      return;
    }
    breathTimer -= dt;
    if (breathTimer <= 0) {
      breathTimer = 0.62;
      playNoiseBurst(0.24, 'bandpass', 360, 1.8, 0.22, (Math.random() - 0.5) * 0.3, true);
      playTone('sine', 85, 58, 0.2, 0.1, 0);
    }
  }

  // ---------------- 轻快冬日松林探险 BGM ----------------
  // 大调五声音阶循环旋律：C5 D5 E5 G5 A5 C6
  var MELODY = [
    523.25, 659.25, 783.99, 659.25, 880.00, 783.99, 659.25, 587.33,
    523.25, 587.33, 659.25, 783.99, 880.00, 1046.5, 880.00, 783.99,
    659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 523.25, 587.33,
    659.25, 783.99, 659.25, 587.33, 523.25, 392.00, 523.25, 0
  ];
  var BASS = [
    130.81, 0, 196.00, 0, 164.81, 0, 196.00, 0,
    174.61, 0, 196.00, 0, 130.81, 0, 196.00, 0
  ];

  function bgmTick() {
    if (!bgmPlaying || !ctx || muted) return;
    if (ctx.state === 'suspended') return;
    var now = ctx.currentTime;
    var mFreq = MELODY[bgmStep % MELODY.length];
    var bFreq = BASS[bgmStep % BASS.length];

    if (mFreq > 0) {
      var o = ctx.createOscillator();
      o.type = bgmRageMode ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(bgmRageMode ? mFreq * 1.122 : mFreq, now);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(g); g.connect(musicGain);
      o.start(now); o.stop(now + 0.24);
    }
    if (bFreq > 0) {
      var ob = ctx.createOscillator();
      ob.type = 'triangle';
      ob.frequency.setValueAtTime(bgmRageMode ? bFreq * 1.122 : bFreq, now);
      var gb = ctx.createGain();
      gb.gain.setValueAtTime(0.0001, now);
      gb.gain.linearRampToValueAtTime(0.18, now + 0.015);
      gb.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      ob.connect(gb); gb.connect(musicGain);
      ob.start(now); ob.stop(now + 0.32);
    }
    // 偶发雪橇铃清脆点缀
    if ((bgmStep % 4 === 2) && noiseBuf) {
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      var flt = ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 5800;
      var gn = ctx.createGain();
      gn.gain.setValueAtTime(0.0001, now);
      gn.gain.linearRampToValueAtTime(0.07, now + 0.006);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      ns.connect(flt); flt.connect(gn); gn.connect(musicGain);
      ns.start(now, Math.random()); ns.stop(now + 0.1);
    }
    bgmStep++;
    bgmTimer = global.setTimeout(bgmTick, bgmRageMode ? 165 : 205);
  }

  function startBgm() {
    ensureContext();
    if (bgmPlaying) return;
    bgmPlaying = true;
    bgmTick();
  }

  function stopBgm() {
    bgmPlaying = false;
    if (bgmTimer) { global.clearTimeout(bgmTimer); bgmTimer = null; }
  }

  function setRageBgm(on) { bgmRageMode = !!on; }

  SR.Audio = {
    unlock: unlock,
    setMuted: function (m) {
      muted = !!m;
      if (muted) { stopRageLaugh(); playSlideLoop(false); playZiplineLoop(false); }
      applyVolumes();
    },
    isMuted: function () { return muted; },
    setVolumes: function (m, s) {
      if (typeof m === 'number') musicVol = clamp(m, 0, 1);
      if (typeof s === 'number') sfxVol = clamp(s, 0, 1);
      applyVolumes();
    },
    startRageLaugh: startRageLaugh,
    stopRageLaugh: stopRageLaugh,
    playChuckle: playChuckle,
    playStep: playStep,
    playSlideLoop: playSlideLoop,
    playZiplineLoop: playZiplineLoop,
    playTightropeStep: playTightropeStep,
    playTrainHorn: playTrainHorn,
    playChasmFall: playChasmFall,
    playJump: playJump,
    playLand: playLand,
    playCoin: playCoin,
    playPowerup: playPowerup,
    playSmash: playSmash,
    playStumble: playStumble,
    playCrash: playCrash,
    playYetiRoar: playYetiRoar,
    updateDangerBreath: updateDangerBreath,
    startBgm: startBgm,
    stopBgm: stopBgm,
    setRageBgm: setRageBgm
  };
})(window);
