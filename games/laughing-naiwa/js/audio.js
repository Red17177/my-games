/* 会大笑的奶蛙 3D · 音频与汤姆猫变声学舌引擎
 * - 终极大笑沿用 assets/finale-laugh.mp3（同时支持 ../naiwa-run-3d/assets/finale-laugh.js 内嵌 base64 兼容 file://）
 * - 支持麦克风录音 + 变声花栗鼠学舌回放，无麦克风环境自动兜底程序化抑扬顿挫学舌音
 * - AnalyserNode 实时包络驱动 3D 奶蛙仰头张嘴、拍肚晃动与实时分贝表
 */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};

  var ctx = null;
  var masterGain = null;
  var sfxGain = null;
  var analyser = null;
  var timeDomainBuf = null;
  var noiseBuf = null;
  var laughBuf = null;
  var decodingLaugh = false;

  var muted = false;
  var unlocked = false;

  // 笑声控制
  var activeLaughSrc = null;
  var activeLaughGain = null;
  var laughFallbackEl = null;
  var laughStopTimer = null;
  var activeMode = 'none'; // none | finale | mimic

  // 麦克风录音与声控监测
  var micStream = null;
  var micSource = null;
  var micAnalyser = null;
  var micTimeBuf = null;
  var micProcessor = null;
  var isRecording = false;
  var recChunks = [];
  var recSampleRate = 44100;
  var heardSpeech = false;
  var silenceTimer = 0;
  var maxRecTimer = 0;
  var onAutoStopCb = null;

  var activeMimicSrc = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      timeDomainBuf = new Uint8Array(analyser.fftSize);

      sfxGain.connect(analyser);
      analyser.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterGain.gain.value = muted ? 0 : 1;

      buildNoiseBuffer();
      decodeLaughBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx || noiseBuf) return;
    var sr = ctx.sampleRate;
    var len = sr * 1.5;
    noiseBuf = ctx.createBuffer(1, len, sr);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function b64ToUint8(b64) {
    var bin = global.atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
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
        finish(b64ToUint8(global.NAIWA_LAUGH_B64).buffer);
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

  function getFallbackEl() {
    if (laughFallbackEl) return laughFallbackEl;
    if (typeof global.Audio !== 'function') return null;
    try {
      var src = global.NAIWA_LAUGH_B64
        ? ('data:audio/mpeg;base64,' + global.NAIWA_LAUGH_B64)
        : './assets/finale-laugh.mp3';
      var el = new global.Audio(src);
      el.preload = 'auto';
      el.muted = muted;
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
      var el = getFallbackEl();
      if (el && el.paused) {
        try {
          var prev = el.muted;
          el.muted = true;
          var p = el.play();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              el.pause(); el.currentTime = 0; el.muted = prev;
            }).catch(function () { el.muted = prev; });
          }
        } catch (e) {}
      }
    }
  }

  function stopLaugh() {
    if (laughStopTimer) { global.clearTimeout(laughStopTimer); laughStopTimer = null; }
    if (activeLaughSrc && ctx && activeLaughGain) {
      try {
        var now = ctx.currentTime;
        activeLaughGain.gain.cancelScheduledValues(now);
        activeLaughGain.gain.setValueAtTime(activeLaughGain.gain.value, now);
        activeLaughGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
        var src = activeLaughSrc;
        global.setTimeout(function () { try { src.stop(); } catch (e) {} }, 200);
      } catch (e) {}
    }
    activeLaughSrc = null;
    activeLaughGain = null;
    if (laughFallbackEl) {
      try { laughFallbackEl.pause(); laughFallbackEl.loop = false; } catch (e) {}
    }
    if (activeMode === 'finale') activeMode = 'none';
  }

  function playFinaleLaugh(rate, durationSec) {
    unlock();
    stopLaugh();
    stopMimic();
    var r = clamp(rate || 1.0, 0.72, 1.3);
    var dur = clamp(durationSec || 6.5, 1.0, 12.0);
    activeMode = 'finale';
    if (muted) return;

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
        g.gain.setValueAtTime(0.95, now + Math.max(0.2, dur - 0.35));
        g.gain.linearRampToValueAtTime(0.0001, now + dur);
        src.connect(g);
        g.connect(sfxGain);
        src.start(now, 0);
        src.stop(now + dur + 0.05);
        activeLaughSrc = src;
        activeLaughGain = g;
        src.onended = function () { if (activeMode === 'finale') activeMode = 'none'; };
        return;
      } catch (e) {}
    }
    var el = getFallbackEl();
    if (el) {
      try {
        el.loop = true;
        el.playbackRate = r;
        el.currentTime = 0;
        el.muted = muted;
        var p = el.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        laughStopTimer = global.setTimeout(function () {
          stopLaugh();
        }, dur * 1000);
      } catch (e) {}
    }
  }

  function previewSkinLaugh(rate) {
    unlock();
    stopLaugh();
    stopMimic();
    if (muted) return;
    var r = clamp(rate || 1.0, 0.72, 1.3);
    if (ctx && laughBuf) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = laughBuf;
        src.playbackRate.value = r;
        var g = ctx.createGain();
        var now = ctx.currentTime;
        g.gain.setValueAtTime(0.01, now);
        g.gain.linearRampToValueAtTime(0.85, now + 0.05);
        g.gain.setValueAtTime(0.85, now + 1.35);
        g.gain.linearRampToValueAtTime(0.0001, now + 1.65);
        src.connect(g); g.connect(sfxGain);
        src.start(now, 0); src.stop(now + 1.7);
        activeLaughSrc = src; activeLaughGain = g;
        return;
      } catch (e) {}
    }
    var el = getFallbackEl();
    if (el) {
      try {
        el.loop = false; el.playbackRate = r; el.currentTime = 0; el.muted = muted;
        var p = el.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        laughStopTimer = global.setTimeout(stopLaugh, 1650);
      } catch (e) {}
    }
  }

  // 读取当前音频包络（0..1）用于实时同步嘴/肚子抖动与分贝计
  function getEnvelope() {
    if (!analyser || !timeDomainBuf || activeMode === 'none') return 0;
    analyser.getByteTimeDomainData(timeDomainBuf);
    var sum = 0;
    for (var i = 0; i < timeDomainBuf.length; i++) {
      var v = (timeDomainBuf[i] - 128) / 128;
      sum += v * v;
    }
    var rms = Math.sqrt(sum / timeDomainBuf.length);
    return clamp(rms * 3.4, 0, 1);
  }

  // ---------------- 汤姆猫麦克风录音 & 变声学舌 ----------------
  function stopMimic() {
    if (activeMimicSrc) {
      try { activeMimicSrc.stop(); } catch (e) {}
      activeMimicSrc = null;
    }
    if (activeMode === 'mimic') activeMode = 'none';
  }

  function ensureMicStream() {
    if (micStream) return Promise.resolve(micStream);
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return Promise.reject(new Error('no_mic'));
    }
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      micStream = stream;
      var c = ensureContext();
      if (c) {
        micSource = c.createMediaStreamSource(stream);
        micAnalyser = c.createAnalyser();
        micAnalyser.fftSize = 256;
        micTimeBuf = new Uint8Array(micAnalyser.fftSize);
        micSource.connect(micAnalyser);
      }
      return stream;
    });
  }

  function getMicLevel() {
    if (!micAnalyser || !micTimeBuf) return 0;
    micAnalyser.getByteTimeDomainData(micTimeBuf);
    var sum = 0;
    for (var i = 0; i < micTimeBuf.length; i++) {
      var v = (micTimeBuf[i] - 128) / 128;
      sum += v * v;
    }
    return clamp(Math.sqrt(sum / micTimeBuf.length) * 4.5, 0, 1);
  }

  function startListening(onAutoStop, onError) {
    unlock();
    stopLaugh();
    stopMimic();
    ensureMicStream().then(function () {
      if (!ctx || !micSource) {
        if (onError) onError();
        return;
      }
      recChunks = [];
      recSampleRate = ctx.sampleRate || 44100;
      heardSpeech = false;
      silenceTimer = 0;
      maxRecTimer = 0;
      onAutoStopCb = onAutoStop;
      isRecording = true;

      if (!micProcessor && ctx.createScriptProcessor) {
        micProcessor = ctx.createScriptProcessor(4096, 1, 1);
        var zeroGain = ctx.createGain();
        zeroGain.gain.value = 0;
        micSource.connect(micProcessor);
        micProcessor.connect(zeroGain);
        zeroGain.connect(ctx.destination);
        micProcessor.onaudioprocess = function (ev) {
          if (!isRecording) return;
          var input = ev.inputBuffer.getChannelData(0);
          var copy = new Float32Array(input.length);
          copy.set(input);
          recChunks.push(copy);

          var peak = 0;
          for (var i = 0; i < input.length; i++) {
            var a = Math.abs(input[i]);
            if (a > peak) peak = a;
          }
          var dt = input.length / recSampleRate;
          maxRecTimer += dt;
          if (peak > 0.035) {
            heardSpeech = true;
            silenceTimer = 0;
          } else if (heardSpeech) {
            silenceTimer += dt;
          }
          if ((heardSpeech && silenceTimer >= 0.78) || maxRecTimer >= 4.5) {
            stopListening(true);
          }
        };
      }
    }).catch(function () {
      isRecording = false;
      if (onError) onError();
    });
  }

  function stopListening(triggerCallback) {
    if (!isRecording) return false;
    isRecording = false;
    var hasAudio = heardSpeech && recChunks.length > 0;
    if (triggerCallback && onAutoStopCb) {
      var cb = onAutoStopCb;
      onAutoStopCb = null;
      cb(hasAudio);
    }
    return hasAudio;
  }

  function playMimic(pitchRate, onEnd) {
    unlock();
    stopLaugh();
    stopMimic();
    if (!ctx || !recChunks.length) {
      if (onEnd) onEnd();
      return false;
    }
    var totalLen = 0;
    for (var i = 0; i < recChunks.length; i++) totalLen += recChunks[i].length;
    if (totalLen < 2000) {
      if (onEnd) onEnd();
      return false;
    }
    var buf = ctx.createBuffer(1, totalLen, recSampleRate);
    var ch = buf.getChannelData(0);
    var off = 0;
    for (var j = 0; j < recChunks.length; j++) {
      ch.set(recChunks[j], off);
      off += recChunks[j].length;
    }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = clamp(pitchRate || 1.35, 1.05, 1.65);

    var flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1450;
    flt.Q.value = 0.65;

    var g = ctx.createGain();
    g.gain.value = 1.4;

    src.connect(flt);
    flt.connect(g);
    g.connect(sfxGain);

    activeMode = 'mimic';
    activeMimicSrc = src;
    src.onended = function () {
      if (activeMimicSrc === src) activeMimicSrc = null;
      if (activeMode === 'mimic') activeMode = 'none';
      if (onEnd) onEnd();
    };
    src.start(0);
    return true;
  }

  // 无麦克风或点击快捷台词时的花栗鼠搞笑拟声语调回放
  function playPhraseMimic(text, pitchRate, onEnd) {
    unlock();
    stopLaugh();
    stopMimic();
    if (!ctx || muted) {
      activeMode = 'mimic';
      var waitMs = Math.min(2400, Math.max(900, (text ? text.length : 8) * 110));
      global.setTimeout(function () {
        if (activeMode === 'mimic') activeMode = 'none';
        if (onEnd) onEnd();
      }, waitMs);
      return;
    }
    var len = clamp((text ? text.length : 8), 5, 18);
    var step = 0.115 / clamp((pitchRate || 1.3) * 0.85, 0.9, 1.4);
    var now = ctx.currentTime;
    var baseF = 340 * (pitchRate || 1.32);
    activeMode = 'mimic';
    for (var i = 0; i < len; i++) {
      var osc = ctx.createOscillator();
      osc.type = i % 3 === 0 ? 'triangle' : 'sine';
      var f = baseF * (0.88 + ((i * 7) % 5) * 0.11);
      var t0 = now + i * step;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * (i % 2 === 0 ? 1.24 : 0.82), t0 + step * 0.85);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.24, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + step * 0.9);
      osc.connect(g); g.connect(sfxGain);
      osc.start(t0); osc.stop(t0 + step);
    }
    global.setTimeout(function () {
      if (activeMode === 'mimic') activeMode = 'none';
      if (onEnd) onEnd();
    }, len * step * 1000 + 80);
  }

  // ---------------- 汤姆猫拟音 SFX ----------------
  function tone(type, f0, f1, dur, gainAmt, delay) {
    if (muted || !ensureContext()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(35, f1), t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainAmt, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, ftype, freq, q, gainAmt) {
    if (muted || !ensureContext() || !noiseBuf) return;
    var now = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var flt = ctx.createBiquadFilter();
    flt.type = ftype; flt.frequency.value = freq; flt.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainAmt, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt); flt.connect(g); g.connect(sfxGain);
    src.start(now); src.stop(now + dur + 0.02);
  }

  function playZoneSfx(zone, lv, pitchRate) {
    var p = pitchRate || 1.0;
    if (zone === 'head') {
      tone('sine', 390 * p, 140 * p, 0.14, 0.3, 0);
      tone('triangle', 680 * p, 820 * p, 0.08, 0.14, 0.03);
    } else if (zone === 'belly') {
      tone('sine', 165 * p, 95 * p, 0.16, 0.35, 0);
      tone('sine', 110 * p, 220 * p, 0.12, 0.2, 0.04);
    } else {
      // 咯吱窝/脚心挠痒气泡音 + 憋笑闷哼
      var base = 360 + lv * 95;
      tone('sine', base * p, base * 1.35 * p, 0.09, 0.2, 0);
      tone('triangle', base * 1.15 * p, base * 1.5 * p, 0.09, 0.15, 0.05);
      noise(0.06, 'bandpass', 2400, 1.8, 0.08);
    }
    if (lv >= 2) {
      // 憋笑偷哼声
      tone('triangle', (440 + lv * 70) * p, (560 + lv * 80) * p, 0.11, 0.16, 0.07);
    }
  }

  function playPropSfx(propId) {
    if (propId === 'chili') {
      noise(0.38, 'bandpass', 1400, 0.8, 0.32);
      tone('sawtooth', 260, 720, 0.25, 0.18, 0.02);
    } else if (propId === 'ice') {
      [1200, 1560, 1880].forEach(function (f, i) { tone('sine', f, f * 1.12, 0.09, 0.16, i * 0.05); });
    } else if (propId === 'chicken') {
      tone('sawtooth', 580, 920, 0.18, 0.24, 0);
      tone('sawtooth', 880, 320, 0.26, 0.22, 0.18);
    } else if (propId === 'cushion') {
      tone('sawtooth', 135, 58, 0.36, 0.28, 0);
      noise(0.28, 'lowpass', 420, 1.5, 0.22);
    } else if (propId === 'feather') {
      noise(0.09, 'highpass', 3200, 1.2, 0.12);
    }
  }

  function playUiSfx(kind) {
    if (kind === 'coin') {
      tone('sine', 880, 1320, 0.11, 0.18, 0);
    } else if (kind === 'win') {
      [523, 659, 784, 1046].forEach(function (f, i) { tone('triangle', f, f * 1.02, 0.16, 0.2, i * 0.06); });
    } else if (kind === 'fail') {
      tone('sawtooth', 260, 110, 0.32, 0.2, 0);
    } else if (kind === 'dizzy') {
      [620, 740, 880, 740].forEach(function (f, i) { tone('sine', f, f * 0.9, 0.1, 0.14, i * 0.07); });
    }
  }

  LN.Audio = {
    unlock: unlock,
    setMuted: function (m) {
      muted = !!m;
      if (masterGain && ctx) masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
      if (laughFallbackEl) laughFallbackEl.muted = muted;
      if (muted) { stopLaugh(); stopMimic(); }
    },
    isMuted: function () { return muted; },
    playFinaleLaugh: playFinaleLaugh,
    stopLaugh: stopLaugh,
    previewSkinLaugh: previewSkinLaugh,
    startListening: startListening,
    stopListening: stopListening,
    playMimic: playMimic,
    playPhraseMimic: playPhraseMimic,
    stopMimic: stopMimic,
    getMicLevel: getMicLevel,
    getEnvelope: getEnvelope,
    get mode() { return activeMode; },
    get recording() { return isRecording; },
    playZoneSfx: playZoneSfx,
    playPropSfx: playPropSfx,
    playUiSfx: playUiSfx
  };
})(window);
