(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》Web Audio 魔性笑声合成器、道具音效与声控模块
   * 挂载到全局 window.LaughAudio
   */

  var Cfg = global.LaughConfig || {};

  var FINALE_VOICE_ID = 'finale';
  var FINALE_MP3_URL = './assets/finale-laugh.mp3';

  // 将「终极压轴狂笑」真人 MP3 置顶注册到笑声库，并设为默认已解锁方便随时点播
  (function registerFinaleVoice() {
    if (!Cfg) return;
    if (Array.isArray(Cfg.VOICES)) {
      var exists = false;
      for (var i = 0; i < Cfg.VOICES.length; i++) {
        if (Cfg.VOICES[i] && Cfg.VOICES[i].id === FINALE_VOICE_ID) {
          exists = true;
          break;
        }
      }
      if (!exists) {
        Cfg.VOICES.unshift({
          id: FINALE_VOICE_ID,
          name: '终极压轴狂笑',
          icon: '🔥',
          desc: '真人压轴魔性大笑原声！Lv.4 捧腹狂笑必播，也可随时点播',
          price: 0,
          unlockedByDefault: true,
          isFinaleMp3: true,
          src: FINALE_MP3_URL,
          synth: {
            baseFreq: 210,
            pitchJitter: 26,
            syllableRate: 6.2,
            syllableCount: [5, 8],
            wave: 'sawtooth',
            formantFreq: 840,
            formantQ: 2.8,
            breathMix: 0.24,
            pitchContour: 'fall_bounce',
            reverbMix: 0.14,
            mouthGain: 1.25
          }
        });
      }
    }
    if (Cfg.DEFAULT_SAVE && Array.isArray(Cfg.DEFAULT_SAVE.unlockedVoices)) {
      if (Cfg.DEFAULT_SAVE.unlockedVoices.indexOf(FINALE_VOICE_ID) === -1) {
        Cfg.DEFAULT_SAVE.unlockedVoices.unshift(FINALE_VOICE_ID);
      }
    }
  })();

  var ctx = null;
  var masterGain = null;
  var voiceBus = null;
  var voiceWarmFilter = null;
  var sfxBus = null;
  var dryGain = null;
  var wetGain = null;
  var convolver = null;
  var fanTremoloGain = null;
  var fanLfoOsc = null;
  var fanLfoDepth = null;
  var fanNoiseGain = null;
  var fanNoiseSource = null;
  var outputAnalyser = null;
  var analyserData = null;
  var recordDest = null;
  var noiseBuffer = null;

  // 真人压轴大笑 MP3 节点（HTMLAudioElement + createMediaElementSource + 独立 AnalyserNode）
  var finaleAudioEl = null;
  var finaleMediaSource = null;
  var finaleGain = null;
  var finaleAnalyser = null;
  var finaleAnalyserData = null;
  var finaleDirectFallback = false;
  var finaleLastManualPlayAt = 0;

  var isMuted = false;
  var sceneReverb = 0.08;
  var micPropReverbBoost = 0;
  var fanStrength = 0;
  var smoothedAmp = 0;
  var laughEndTimestamp = 0;
  var activeVoiceTimers = [];
  var activeAudioNodes = [];
  var externalBuffers = {};

  // 麦克风声控状态
  var micStream = null;
  var micSource = null;
  var micAnalyser = null;
  var micData = null;
  var micEnabled = false;
  var micRequestPromise = null;
  var voiceCompanionEnabled = true;
  var micLevelSmoothed = 0;
  var micPeakHold = 0;
  var micLastTriggerAt = 0;
  var micPendingTimer = null;
  var onVoiceCompanionCallback = null;

  // ==================== 1. AudioContext 初始化与路由搭建 ====================

  function getAudioContextClass() {
    return global.AudioContext || global.webkitAudioContext || null;
  }

  function createNoiseBuffer(audioCtx) {
    var length = audioCtx.sampleRate * 2;
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function createImpulseResponse(audioCtx, duration, decay) {
    var rate = audioCtx.sampleRate;
    var length = Math.floor(rate * duration);
    var impulse = audioCtx.createBuffer(2, length, rate);
    for (var ch = 0; ch < 2; ch++) {
      var channelData = impulse.getChannelData(ch);
      for (var i = 0; i < length; i++) {
        var env = Math.pow(1 - i / length, decay);
        channelData[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return true;
    }

    var AudioCtx = getAudioContextClass();
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
    } catch (e) {
      return false;
    }

    noiseBuffer = createNoiseBuffer(ctx);

    // 总输出母线 -> 分析器 -> 扬声器 + 录屏流
    masterGain = ctx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.92;

    outputAnalyser = ctx.createAnalyser();
    outputAnalyser.fftSize = 512;
    outputAnalyser.smoothingTimeConstant = 0.65;
    analyserData = new Uint8Array(outputAnalyser.fftSize);

    // 柔和防爆音压缩器
    var compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    // 声音主干（经过电风扇颤音节点 -> 干湿混响 -> 压缩器）
    voiceBus = ctx.createGain();
    voiceBus.gain.value = 1.0;

    // 合成笑声专用暖声柔化滤波（平滑滚降 3.4kHz 以上电子尖刺，不影响原声 MP3）
    voiceWarmFilter = ctx.createBiquadFilter();
    voiceWarmFilter.type = 'lowpass';
    voiceWarmFilter.frequency.value = 3400;
    voiceWarmFilter.Q.value = 0.55;
    voiceWarmFilter.connect(voiceBus);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.95;

    // 电风扇颤音调制（对着电风扇笑时的“阿巴阿巴”切割音效）
    fanTremoloGain = ctx.createGain();
    fanTremoloGain.gain.value = 1.0;

    fanLfoOsc = ctx.createOscillator();
    fanLfoOsc.type = 'sine';
    fanLfoOsc.frequency.value = 16;

    fanLfoDepth = ctx.createGain();
    fanLfoDepth.gain.value = 0;
    fanLfoOsc.connect(fanLfoDepth);
    fanLfoDepth.connect(fanTremoloGain.gain);
    fanLfoOsc.start();

    // 干声 & 混响湿声
    dryGain = ctx.createGain();
    dryGain.gain.value = 0.88;

    wetGain = ctx.createGain();
    wetGain.gain.value = sceneReverb;

    convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 1.55, 2.7);

    voiceBus.connect(fanTremoloGain);
    fanTremoloGain.connect(dryGain);
    fanTremoloGain.connect(convolver);
    convolver.connect(wetGain);

    dryGain.connect(compressor);
    wetGain.connect(compressor);
    sfxBus.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(outputAnalyser);
    outputAnalyser.connect(ctx.destination);

    // 为一键录屏预留音频流节点
    if (typeof ctx.createMediaStreamDestination === 'function') {
      try {
        recordDest = ctx.createMediaStreamDestination();
        masterGain.connect(recordDest);
      } catch (err) {
        recordDest = null;
      }
    }

    // 持续电风扇风噪底音（默认静音，风扇靠近时拉起）
    setupFanNoise();
    // 预搭建真人压轴大笑 MP3 的 MediaElementSource + AnalyserNode 路由
    setupFinaleAudioGraph();
    updateReverbMix();

    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }

    return true;
  }

  function ensureFinaleAudioElement() {
    if (finaleAudioEl) return finaleAudioEl;
    if (typeof global.Audio !== 'function' && typeof document === 'undefined') return null;

    try {
      var el = typeof global.Audio === 'function' ? new global.Audio() : document.createElement('audio');
      el.src = FINALE_MP3_URL;
      el.preload = 'auto';
      el.loop = false;
      el.playsInline = true;
      el.setAttribute && el.setAttribute('playsinline', 'true');
      finaleAudioEl = el;
      return finaleAudioEl;
    } catch (e) {
      return null;
    }
  }

  function setupFinaleAudioGraph() {
    var el = ensureFinaleAudioElement();
    if (!ctx || !el || finaleMediaSource || finaleDirectFallback) return;

    try {
      finaleMediaSource = ctx.createMediaElementSource(el);
      finaleGain = ctx.createGain();
      finaleGain.gain.value = 1.06;

      finaleAnalyser = ctx.createAnalyser();
      finaleAnalyser.fftSize = 512;
      finaleAnalyser.smoothingTimeConstant = 0.52;
      finaleAnalyserData = new Uint8Array(finaleAnalyser.fftSize);

      // 原汁原味直连 voiceBus（旁路合成器低通，保留 MP3 真实细节，同时接入电风扇/混响/静音/录屏）
      finaleMediaSource.connect(finaleGain);
      finaleGain.connect(voiceBus);
      finaleGain.connect(finaleAnalyser);
      el.muted = false;
      el.volume = 1.0;
    } catch (err) {
      // 极端环境回退到原生 HTMLAudioElement 直接播放，保证不静音、不报错
      finaleDirectFallback = true;
      el.muted = isMuted;
      el.volume = 0.96;
    }
  }

  function isFinalePlaying() {
    return !!(finaleAudioEl && !finaleAudioEl.paused && !finaleAudioEl.ended);
  }

  function stopFinaleAudio() {
    if (!finaleAudioEl) return;
    try {
      finaleAudioEl.pause();
      finaleAudioEl.currentTime = 0;
    } catch (e) {}
  }

  function setupFanNoise() {
    if (!ctx || !noiseBuffer) return;
    fanNoiseSource = ctx.createBufferSource();
    fanNoiseSource.buffer = noiseBuffer;
    fanNoiseSource.loop = true;

    var band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 340;
    band.Q.value = 0.9;

    var low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 950;

    fanNoiseGain = ctx.createGain();
    fanNoiseGain.gain.value = 0;

    fanNoiseSource.connect(band);
    band.connect(low);
    low.connect(fanNoiseGain);
    fanNoiseGain.connect(sfxBus);
    fanNoiseSource.start();
  }

  function ensureRunning() {
    if (!ctx) return init();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return true;
  }

  function suspend() {
    stopCurrentLaugh();
    if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
      ctx.suspend().catch(function () {});
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(function () {});
    }
  }

  function bindAutoDisconnect(srcNode, nodes) {
    if (!srcNode) return;
    srcNode.onended = function () {
      try { srcNode.disconnect(); } catch (e) {}
      if (Array.isArray(nodes)) {
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i] && typeof nodes[i].disconnect === 'function') {
            try { nodes[i].disconnect(); } catch (e2) {}
          }
        }
      }
    };
  }

  function updateReverbMix(extraReverb) {
    if (!ctx || !wetGain || !dryGain) return;
    var extra = typeof extraReverb === 'number' ? extraReverb : 0;
    var totalWet = Math.min(0.88, Math.max(0.04, sceneReverb + micPropReverbBoost + extra));
    var now = ctx.currentTime;
    wetGain.gain.setTargetAtTime(totalWet, now, 0.05);
    dryGain.gain.setTargetAtTime(Math.max(0.45, 1.0 - totalWet * 0.4), now, 0.05);
  }

  function setSceneReverb(amount) {
    sceneReverb = Math.max(0, Math.min(0.8, Number(amount) || 0.05));
    updateReverbMix();
  }

  function setStudioMicBoost(strength) {
    micPropReverbBoost = Math.max(0, Math.min(0.75, Number(strength) || 0));
    updateReverbMix();
  }

  function setFanFlutter(strength) {
    fanStrength = Math.max(0, Math.min(1, Number(strength) || 0));
    if (!ctx || !fanLfoDepth || !fanTremoloGain || !fanNoiseGain) return;
    var now = ctx.currentTime;
    // 颤音深度与频率随风力变化，形成“电风扇前面大笑”的经典切割音色
    fanLfoOsc.frequency.setTargetAtTime(13 + fanStrength * 11, now, 0.04);
    fanLfoDepth.gain.setTargetAtTime(fanStrength * 0.42, now, 0.04);
    fanTremoloGain.gain.setTargetAtTime(1.0 - fanStrength * 0.22, now, 0.04);
    fanNoiseGain.gain.setTargetAtTime(fanStrength * 0.14, now, 0.06);
  }

  function setMuted(muted) {
    isMuted = !!muted;
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(isMuted ? 0 : 0.92, ctx.currentTime, 0.03);
    }
    if (finaleAudioEl && finaleDirectFallback) {
      finaleAudioEl.muted = isMuted;
    }
    return isMuted;
  }

  function getMuted() {
    return isMuted;
  }

  // ==================== 2. 真人压轴大笑 MP3 与柔和拟人笑声合成 ====================

  function resolveVoiceConfig(voiceId) {
    var list = Cfg.VOICES || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === voiceId) return list[i];
    }
    return list[0] || {
      id: 'signature',
      synth: {
        baseFreq: 215,
        pitchJitter: 28,
        syllableRate: 6.2,
        syllableCount: [4, 7],
        wave: 'sawtooth',
        formantFreq: 860,
        formantQ: 3.2,
        breathMix: 0.22,
        pitchContour: 'fall_bounce',
        reverbMix: 0.14
      }
    };
  }

  function pickRandomVoiceId() {
    var list = Cfg.VOICES || [];
    var pool = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id !== FINALE_VOICE_ID) {
        pool.push(list[i].id);
      }
    }
    if (!pool.length) return 'signature';
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function trackNode(node, stopAt) {
    activeAudioNodes.push({ node: node, stopAt: stopAt });
    if (activeAudioNodes.length > 120) {
      var now = ctx ? ctx.currentTime : 0;
      activeAudioNodes = activeAudioNodes.filter(function (entry) {
        return entry.stopAt > now;
      });
    }
  }

  function stopCurrentLaugh() {
    for (var i = 0; i < activeVoiceTimers.length; i++) {
      clearTimeout(activeVoiceTimers[i]);
    }
    activeVoiceTimers = [];
    stopFinaleAudio();
    laughEndTimestamp = 0;
  }

  function playFinaleMp3(opts) {
    opts = opts || {};
    ensureRunning();
    setupFinaleAudioGraph();

    var el = ensureFinaleAudioElement();
    if (!el) return null;

    var nowSec = ctx ? ctx.currentTime : 0;
    var knownDur = (typeof el.duration === 'number' && isFinite(el.duration) && el.duration > 0.25)
      ? el.duration
      : 6.2;

    // Lv.4 缺氧狂暴期间 physics 每 ~0.88s 会轮询触发一次，已在播放时不打断重头来
    if (opts.keepIfPlaying && isFinalePlaying()) {
      var remain = Math.max(0.4, knownDur - (el.currentTime || 0));
      laughEndTimestamp = Math.max(laughEndTimestamp, nowSec + remain);
      return {
        voiceId: FINALE_VOICE_ID,
        duration: remain,
        isFinaleMp3: true
      };
    }

    // 手动点播防极短连点抖动
    var nowMs = Date.now();
    if (!opts.keepIfPlaying && isFinalePlaying() && nowMs - finaleLastManualPlayAt < 140) {
      return {
        voiceId: FINALE_VOICE_ID,
        duration: Math.max(0.5, knownDur - (el.currentTime || 0)),
        isFinaleMp3: true
      };
    }
    finaleLastManualPlayAt = nowMs;

    updateReverbMix(0.06);

    try {
      el.pause();
      el.currentTime = 0;
      el.playbackRate = 1.0;
      if (finaleDirectFallback) {
        el.muted = isMuted;
        el.volume = 0.96;
      } else {
        el.muted = false;
        el.volume = 1.0;
      }
      var playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {
          // 浏览器策略或离线异常时静默回退到柔和合成大笑
          if (!opts.noFallback) {
            playLaugh('signature', opts.fallbackLevel || 3, {
              forceImmediate: true,
              skipFinaleMp3: true
            });
          }
        });
      }
    } catch (e) {
      return null;
    }

    laughEndTimestamp = Math.max(laughEndTimestamp, nowSec + knownDur);
    return {
      voiceId: FINALE_VOICE_ID,
      duration: knownDur,
      isFinaleMp3: true
    };
  }

  function tryPlayExternalVoice(voiceId, intensity) {
    var assets = Cfg.ASSETS_CONFIG;
    if (!assets || !assets.enabled || !assets.voices || !assets.voices[voiceId]) {
      return false;
    }
    var url = assets.basePath + assets.voices[voiceId];
    if (externalBuffers[voiceId]) {
      var src = ctx.createBufferSource();
      src.buffer = externalBuffers[voiceId];
      src.playbackRate.value = 0.92 + intensity * 0.22;
      var g = ctx.createGain();
      g.gain.value = 0.7 + intensity * 0.35;
      src.connect(g);
      g.connect(voiceBus);
      src.start();
      laughEndTimestamp = Math.max(laughEndTimestamp, ctx.currentTime + src.buffer.duration);
      return true;
    }
    // 异步预加载，首次仍无缝回退到合成器
    fetch(url)
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (ab) { return ctx.decodeAudioData(ab); })
      .then(function (buf) { externalBuffers[voiceId] = buf; })
      .catch(function () {});
    return false;
  }

  /**
   * 自然换气吸气声（让笑声分句停顿更真实滑稽）
   */
  function scheduleBreathInhale(start, dur, gainLevel) {
    if (!noiseBuffer) return;
    var d = Math.max(0.055, dur || 0.085);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, start);
    bp.frequency.exponentialRampToValueAtTime(1650, start + d);
    bp.Q.value = 1.6;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainLevel || 0.065, start + d * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, start + d);

    src.connect(bp);
    bp.connect(g);
    g.connect(voiceWarmFilter || voiceBus);
    bindAutoDisconnect(src, [bp, g]);
    src.start(start, Math.random() * 0.9, d + 0.02);
    trackNode(src, start + d + 0.03);
  }

  /**
   * 合成单个柔和拟人笑声音节（声门低通柔化 + 双并联共振峰腔体 + 自然气息）
   */
  function scheduleLaughSyllable(opts) {
    var start = opts.start;
    var dur = Math.max(0.055, opts.dur);
    var freq = Math.max(68, opts.freq);
    var endFreq = Math.max(62, opts.endFreq || freq * 0.86);
    var peakGain = opts.gain;
    var synth = opts.synth || {};
    var voiceId = opts.voiceId;
    var dest = voiceWarmFilter || voiceBus;

    // 柔和圆润的音节包络（避免电子方波硬起音）
    var envGain = ctx.createGain();
    var attack = Math.min(0.032, dur * 0.30);
    envGain.gain.setValueAtTime(0.0001, start);
    envGain.gain.linearRampToValueAtTime(peakGain, start + attack);
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain * 0.62), start + dur * 0.66);
    envGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    // 声门暖声预滤波：提前削掉生硬高频谐波，彻底去掉电子蜂鸣感
    var glottalLp = ctx.createBiquadFilter();
    glottalLp.type = 'lowpass';
    var glottalCut = voiceId === 'leak' ? 2400
      : (voiceId === 'kettle' ? 2150
      : (voiceId === 'villain' ? 1180
      : (voiceId === 'robot' ? 1750 : 1650)));
    glottalLp.frequency.setValueAtTime(glottalCut, start);
    glottalLp.frequency.exponentialRampToValueAtTime(Math.max(620, glottalCut * 0.72), start + dur);
    glottalLp.Q.value = 0.7;

    // 并联双共振峰口腔腔体（F1 胸腔/元音厚重感 + F2 口腔辨识度，温和 Q 值不刺耳）
    var f1Base = Math.max(320, Math.min(2200, opts.formant1 || synth.formantFreq || 760));
    var f1End = opts.formant1End ? Math.max(280, Math.min(2400, opts.formant1End)) : (f1Base * 0.90);
    var f1Q = Math.min(3.4, Math.max(1.5, (opts.formantQ || synth.formantQ || 2.6) * 0.62));

    var f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(f1Base, start);
    f1.frequency.exponentialRampToValueAtTime(f1End, start + dur);
    f1.Q.value = f1Q;

    var f1Gain = ctx.createGain();
    f1Gain.gain.value = 0.88;

    var f2Base = Math.min(2650, Math.max(920, opts.formant2 || f1Base * 1.78));
    var f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(f2Base, start);
    f2.frequency.exponentialRampToValueAtTime(f2Base * 0.88, start + dur);
    f2.Q.value = voiceId === 'kettle' ? 3.0 : 2.1;

    var f2Gain = ctx.createGain();
    f2Gain.gain.value = voiceId === 'kettle' ? 0.56 : 0.42;

    // 声带主振荡器（温润三角/柔化锯齿组合，避免尖锐脉冲）
    var osc = ctx.createOscillator();
    var rawWave = opts.wave || synth.wave || 'sawtooth';
    osc.type = (rawWave === 'square' && voiceId !== 'robot' && voiceId !== 'autotune') ? 'triangle' : rawWave;
    osc.frequency.setValueAtTime(freq, start);
    if (opts.midFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(62, opts.midFreq), start + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    } else {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    }

    var oscGain = ctx.createGain();
    oscGain.gain.value = osc.type === 'sawtooth' ? 0.52 : (osc.type === 'square' ? 0.42 : 0.72);

    // 温润胸腔基频振荡器（正弦/三角补厚，让人声感圆润饱满）
    var subOsc = ctx.createOscillator();
    subOsc.type = voiceId === 'villain' ? 'triangle' : 'sine';
    var subRatio = voiceId === 'villain' ? 0.5 : 0.996;
    subOsc.frequency.setValueAtTime(freq * subRatio, start);
    subOsc.frequency.exponentialRampToValueAtTime(endFreq * subRatio, start + dur);

    var subGain = ctx.createGain();
    subGain.gain.value = voiceId === 'villain' ? 0.52 : 0.44;

    // 轻微自然人声颤音（或晕笑强颤音）
    var vibRate = synth.vibratoRate || (5.2 + Math.random() * 1.8);
    var vibDepth = synth.vibratoDepth ? Math.min(34, synth.vibratoDepth * 0.75) : (freq * 0.016);
    if (voiceId !== 'robot' && voiceId !== 'autotune') {
      var vib = ctx.createOscillator();
      var vibGain = ctx.createGain();
      vib.frequency.value = vibRate;
      vibGain.gain.value = vibDepth;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);
      vibGain.connect(subOsc.frequency);
      bindAutoDisconnect(vib, [vibGain]);
      vib.start(start);
      vib.stop(start + dur + 0.03);
      trackNode(vib, start + dur + 0.03);
    }

    // 机械假笑：温和环形调制
    var voiceOutNode = envGain;
    if (synth.ringModFreq) {
      var ringCarrier = ctx.createOscillator();
      ringCarrier.type = 'sine';
      ringCarrier.frequency.value = synth.ringModFreq;
      var ringGain = ctx.createGain();
      ringGain.gain.value = 0.28;
      var ringAmp = ctx.createGain();
      ringAmp.gain.value = 0.72;
      ringCarrier.connect(ringGain);
      ringGain.connect(ringAmp.gain);
      envGain.connect(ringAmp);
      voiceOutNode = ringAmp;
      bindAutoDisconnect(ringCarrier, [ringGain, ringAmp]);
      ringCarrier.start(start);
      ringCarrier.stop(start + dur + 0.03);
      trackNode(ringCarrier, start + dur + 0.03);
    }

    osc.connect(oscGain);
    oscGain.connect(glottalLp);
    subOsc.connect(subGain);
    subGain.connect(glottalLp);

    glottalLp.connect(f1);
    glottalLp.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(envGain);
    f2Gain.connect(envGain);

    // 气息 / 噗嗤呼气噪声层（起音前先有一丝“h-”吐气感，更像真人在笑）
    var breathMix = typeof opts.breathMix === 'number' ? opts.breathMix : (synth.breathMix || 0.24);
    if (breathMix > 0.02 && noiseBuffer) {
      var nSrc = ctx.createBufferSource();
      nSrc.buffer = noiseBuffer;
      var nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = voiceId === 'leak' ? 2350 : (opts.isSnort ? 860 : 1450);
      nFilter.Q.value = voiceId === 'leak' ? 1.9 : 1.5;

      var nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, start);
      nGain.gain.linearRampToValueAtTime(peakGain * breathMix * 0.72, start + Math.min(0.022, dur * 0.26));
      nGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.92);

      nSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(dest);
      bindAutoDisconnect(nSrc, [nFilter, nGain]);
      nSrc.start(start, Math.random() * 1.1, dur + 0.02);
      trackNode(nSrc, start + dur + 0.03);
    }

    voiceOutNode.connect(dest);

    bindAutoDisconnect(osc, [oscGain, glottalLp, f1, f2, f1Gain, f2Gain, envGain]);
    bindAutoDisconnect(subOsc, [subGain]);
    osc.start(start);
    subOsc.start(start);
    osc.stop(start + dur + 0.03);
    subOsc.stop(start + dur + 0.03);
    trackNode(osc, start + dur + 0.035);
    trackNode(subOsc, start + dur + 0.035);
  }

  /**
   * 猪叫抽气吸音“哼哧！”（柔和鼻腔共振，不刺耳）
   */
  function schedulePigSnort(start, intensity) {
    var dur = 0.15 + Math.random() * 0.06;
    var dest = voiceWarmFilter || voiceBus;

    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, start);
    osc.frequency.exponentialRampToValueAtTime(178 + intensity * 48, start + dur * 0.72);
    osc.frequency.exponentialRampToValueAtTime(122, start + dur);

    var rasp = ctx.createOscillator();
    rasp.type = 'sawtooth';
    rasp.frequency.setValueAtTime(95, start);
    rasp.frequency.exponentialRampToValueAtTime(178 + intensity * 48, start + dur * 0.72);
    var raspGain = ctx.createGain();
    raspGain.gain.value = 0.28;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(380, start);
    bp.frequency.exponentialRampToValueAtTime(960, start + dur);
    bp.Q.value = 3.2;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.28 + intensity * 0.16, start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(bp);
    rasp.connect(raspGain);
    raspGain.connect(bp);
    bp.connect(g);
    g.connect(dest);
    bindAutoDisconnect(osc, [bp, g]);
    bindAutoDisconnect(rasp, [raspGain]);
    osc.start(start);
    rasp.start(start);
    osc.stop(start + dur + 0.02);
    rasp.stop(start + dur + 0.02);
    trackNode(osc, start + dur + 0.03);
    trackNode(rasp, start + dur + 0.03);

    if (noiseBuffer) {
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      var nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 720;
      nf.Q.value = 2.6;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, start);
      ng.gain.linearRampToValueAtTime(0.16 + intensity * 0.1, start + 0.035);
      ng.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      ns.connect(nf);
      nf.connect(ng);
      ng.connect(dest);
      bindAutoDisconnect(ns, [nf, ng]);
      ns.start(start, Math.random(), dur + 0.02);
      trackNode(ns, start + dur + 0.03);
    }
  }

  /**
   * 柔和鹅叫/水壶气声尾音（去掉尖锐正弦蜂鸣，改为带气声颤动的滑稽鹅鸣）
   */
  function scheduleKettleWhistle(start, dur, intensity) {
    var d = Math.max(0.14, dur || 0.22);
    var dest = voiceWarmFilter || voiceBus;

    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    var fStart = 520 + intensity * 165;
    osc.frequency.setValueAtTime(fStart, start);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.38, start + d * 0.62);
    osc.frequency.exponentialRampToValueAtTime(fStart * 0.94, start + d);

    var vib = ctx.createOscillator();
    var vibG = ctx.createGain();
    vib.frequency.value = 11.5;
    vibG.gain.value = 18;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1180, start);
    bp.frequency.exponentialRampToValueAtTime(1620, start + d * 0.65);
    bp.Q.value = 2.4;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.18 + intensity * 0.10, start + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, start + d);

    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    bindAutoDisconnect(osc, [bp, g]);
    bindAutoDisconnect(vib, [vibG]);
    osc.start(start);
    vib.start(start);
    osc.stop(start + d + 0.025);
    vib.stop(start + d + 0.025);
    trackNode(osc, start + d + 0.03);
    trackNode(vib, start + d + 0.03);

    // 叠一层柔和漏气蒸汽感
    scheduleBreathInhale(start + 0.01, d * 0.9, 0.075 + intensity * 0.04);
  }

  /**
   * 播放指定类型的魔性笑声
   * - Lv.4 缺氧狂暴：必播真人压轴大笑 MP3 (./assets/finale-laugh.mp3)
   * - 点播 'finale'：随时播放真人压轴大笑 MP3
   * - Lv.1~Lv.3：柔和共振峰滤波 + 自然分句停顿的拟人搞笑合成笑声
   * @param {string} voiceId - 笑声 ID 或 'random'
   * @param {number} level - 情绪等级 1~4
   * @param {object} [options] - { forceImmediate, burstScale, short, skipFinaleMp3 }
   * @returns {object} { voiceId, duration }
   */
  function playLaugh(voiceId, level, options) {
    if (!ensureRunning()) return { voiceId: voiceId || 'signature', duration: 0 };

    options = options || {};
    var lvl = Math.max(1, Math.min(4, level || 2));
    var resolvedId = (!voiceId || voiceId === 'random') ? pickRandomVoiceId() : voiceId;

    // 1) Lv.4 终极狂暴/缺氧失控专属必播真人压轴 MP3（播放中不被 0.88s 轮询打断）
    if (lvl >= 4 && !options.skipFinaleMp3) {
      var lv4Res = playFinaleMp3({
        keepIfPlaying: true,
        fallbackLevel: 3
      });
      if (lv4Res) return lv4Res;
    }

    // 2) 在笑声库随时点播「终极压轴狂笑」真人 MP3
    if (resolvedId === FINALE_VOICE_ID && !options.skipFinaleMp3) {
      var manualRes = playFinaleMp3({
        keepIfPlaying: false,
        fallbackLevel: lvl
      });
      if (manualRes) return manualRes;
    }

    var cfg = resolveVoiceConfig(resolvedId);
    var synth = cfg.synth || {};
    var intensity = Math.min(1.18, (lvl - 0.35) / 2.9 * (options.burstScale || 1));

    // 优先检查外部音频占位口
    if (tryPlayExternalVoice(resolvedId, intensity)) {
      return { voiceId: resolvedId, duration: 1.0 };
    }

    // 调整本次笑声混响强度
    updateReverbMix(synth.reverbMix || 0.12);

    var startDelay = (!options.forceImmediate && synth.delayBeforeLaugh) ? synth.delayBeforeLaugh : 0.012;
    var now = ctx.currentTime;
    var cursor = now + startDelay;

    // 延迟反射弧笑：先发出一声轻微“呆滞眨眼/咽口水”提示音
    if (resolvedId === 'delayed' && startDelay > 0.2) {
      playSubtleGulp(now + 0.05);
    }

    var minC = synth.syllableCount ? synth.syllableCount[0] : 4;
    var maxC = synth.syllableCount ? synth.syllableCount[1] : 7;
    var count = Math.round(minC + (maxC - minC) * Math.min(1, (lvl - 1) / 2.5));
    if (lvl === 1) count = Math.min(count, 4); // Lv.1 憋笑更短促克制
    if (options.short) count = Math.max(2, Math.floor(count * 0.58));

    // 随情绪等级微调语速与音高（更温和自然，不发尖）
    var speedBoost = lvl === 1 ? 0.88 : (1 + (lvl - 1) * 0.10);
    var pitchBoost = lvl === 1 ? 0.94 : (1 + (lvl - 1) * 0.065);
    var baseStep = 1 / ((synth.syllableRate || 5.8) * speedBoost);

    // 自然喜剧节奏断句点（例如“哈哈 — 哈哈哈”或憋笑“噗…嗤—噗”）
    var phraseBreakIdx = count >= 5 ? (lvl === 1 ? 1 : (Math.random() < 0.55 ? 2 : 3)) : -1;

    for (var i = 0; i < count; i++) {
      var progress = count > 1 ? i / (count - 1) : 0;
      var step = baseStep;
      var dur = step * (lvl === 1 ? 0.52 : 0.66);
      var freq = (synth.baseFreq || 210) * pitchBoost;
      var midFreq = null;
      var endFreq = freq * 0.84;
      var f1 = synth.formantFreq || 760;
      var f1End = null;
      var f2 = null;
      var waveOverride = null;
      var breathOverride = null;
      var gain = (lvl === 1 ? 0.22 : (0.27 + intensity * 0.21)) * (1 - progress * 0.14);
      var jitter = (Math.random() - 0.5) * 2 * Math.min(38, synth.pitchJitter || 16);

      // Lv.1 憋笑破防：整体更气声、口型微闭、音节短促像“噗嗤…哧”
      if (lvl === 1 && resolvedId !== 'robot' && resolvedId !== 'autotune') {
        waveOverride = 'triangle';
        breathOverride = Math.min(0.85, (synth.breathMix || 0.25) + 0.34);
        f1 = Math.min(1150, f1 * 0.82);
        dur = step * 0.48;
      }

      switch (resolvedId) {
        case 'signature':
          // 招牌憨笑：圆润温暖的“哈·哈—哈哈哈哈”，带憨厚落尾
          freq = (synth.baseFreq * pitchBoost) * (1.10 - progress * 0.22) + jitter * 0.7;
          midFreq = freq * 1.06;
          endFreq = freq * 0.78;
          f1 = (lvl === 1 ? 620 : 720) + (1 - progress) * 190;
          f2 = 1320 + (1 - progress) * 240;
          if (i === 0 || i === phraseBreakIdx + 1) gain *= 1.12;
          break;

        case 'kettle':
          // 烧水壶鹅叫：柔和腔体模拟滑稽大鹅“嘎—嘎—嘎”+ 气声水壶尾音
          freq = Math.min(520, (310 * pitchBoost) * (0.90 + progress * 0.38) + jitter * 0.65);
          midFreq = freq * 1.15;
          endFreq = freq * 0.88;
          dur = step * 0.70;
          f1 = 1020 + progress * 380;
          f1End = f1 * 1.14;
          f2 = 1860 + progress * 320;
          waveOverride = 'triangle';
          breathOverride = 0.42;
          if (i === count - 1 || (lvl >= 3 && i === phraseBreakIdx)) {
            scheduleKettleWhistle(cursor + 0.03, step * 1.35, intensity);
          }
          break;

        case 'piggy':
          // 猪叫抽气：偶数拍憨笑，穿插真实感哼哧抽气
          if (i > 0 && (i % 2 === 1 || Math.random() < (synth.snortChance || 0.5))) {
            schedulePigSnort(cursor, intensity);
            cursor += step * 1.24;
            continue;
          }
          freq = (synth.baseFreq * pitchBoost) * (1.04 - progress * 0.14) + jitter * 0.7;
          endFreq = freq * 0.74;
          f1 = 580 + Math.random() * 130;
          f2 = 1180 + Math.random() * 180;
          break;

        case 'leak':
          // 漏气憋笑：柔和呲呲漏气 + 短促憋不住的噗哧
          dur = step * 0.48;
          freq = (240 * pitchBoost) * (1.0 + progress * 0.16) + jitter * 0.6;
          endFreq = freq * 1.08;
          f1 = 1550 + Math.random() * 360;
          waveOverride = 'sine';
          breathOverride = 0.76;
          gain *= 0.84;
          break;

        case 'delayed':
          // 延迟反射弧：憋住后第一声憨厚爆笑最响，后半段松弛停顿
          freq = (synth.baseFreq * pitchBoost) * (1.22 - progress * 0.28) + jitter * 0.7;
          midFreq = freq * 1.10;
          endFreq = freq * 0.76;
          f1 = 760 + (1 - progress) * 220;
          gain *= (i === 0 ? 1.28 : 0.96);
          break;

        case 'autotune': {
          // 电音混响笑：柔化方波+三角混合，清晰五声音阶不刺耳
          var scale = synth.scaleSteps || [0, 2, 4, 7, 9, 12];
          var semi = scale[(i + lvl) % scale.length];
          freq = (synth.baseFreq || 246.9) * Math.pow(2, semi / 12);
          endFreq = freq * 1.003;
          dur = step * 0.74;
          f1 = 920 + (semi / 12) * 480;
          break;
        }

        case 'glitch': {
          // 鬼畜变速笑：幽默变速切片，控制频率上限避免尖锐
          var warp = (i % 3 === 2) ? 0.62 : (1.18 + progress * 0.68);
          step = baseStep / warp;
          dur = step * 0.64;
          freq = Math.min(460, (240 * pitchBoost) * (i % 2 === 0 ? 1.24 : 0.82) + jitter * 0.65);
          endFreq = freq * (i % 2 === 0 ? 0.78 : 1.16);
          f1 = 760 + (i % 4) * 210;
          break;
        }

        case 'villain':
          // 反派桀桀笑：浑厚胸腔低笑带诡异上挑
          freq = (synth.baseFreq * (0.94 + lvl * 0.04)) * (0.92 + progress * 0.22) + jitter * 0.45;
          midFreq = freq * 1.12;
          endFreq = freq * 0.84;
          dur = step * 0.74;
          f1 = 460 + progress * 150;
          f2 = 1040 + progress * 180;
          gain *= 1.1;
          break;

        case 'robot':
          // 机械假笑：礼貌呆板但温和不刺耳的“哈·哈·哈”
          freq = (synth.baseFreq || 190) * (i === count - 1 ? 0.88 : 1.0);
          endFreq = freq;
          dur = step * 0.46;
          f1 = 980;
          break;

        case 'dizzy':
          // 晕笑：摇晃迷糊软糯拉长音
          step = baseStep * (0.98 + Math.sin(i * 1.6) * 0.2);
          dur = step * 0.80;
          freq = (synth.baseFreq * pitchBoost) * (1.0 + Math.sin(i * 1.3) * 0.20);
          endFreq = freq * 0.86;
          f1 = 700 + Math.sin(i * 2.0) * 140;
          break;

        default:
          freq = (synth.baseFreq || 210) * pitchBoost + jitter * 0.7;
          endFreq = freq * 0.82;
          break;
      }

      scheduleLaughSyllable({
        voiceId: resolvedId,
        synth: synth,
        wave: waveOverride,
        breathMix: breathOverride,
        start: cursor,
        dur: dur,
        freq: freq,
        midFreq: midFreq,
        endFreq: endFreq,
        formant1: f1,
        formant1End: f1End,
        formant2: f2,
        gain: Math.min(0.54, gain)
      });

      // 自然节奏停顿 + 喜剧换气空拍（去掉机械等距感）
      var gapFactor = 0.90 + Math.random() * 0.20;
      if (lvl === 1) {
        gapFactor += 0.22; // 憋笑时每声之间留出更明显的停顿
      }
      if (i === phraseBreakIdx && resolvedId !== 'robot' && resolvedId !== 'autotune') {
        var breathAt = cursor + dur + 0.025;
        var pauseAdd = step * (lvl === 1 ? 0.72 : 0.62);
        scheduleBreathInhale(breathAt, Math.min(0.11, pauseAdd * 0.75), lvl === 1 ? 0.055 : 0.075);
        cursor += step * gapFactor + pauseAdd;
      } else {
        cursor += step * gapFactor;
      }
    }

    var totalDur = Math.max(0.24, cursor - now);
    laughEndTimestamp = Math.max(laughEndTimestamp, cursor);

    return {
      voiceId: resolvedId,
      duration: totalDur,
      delayedSec: startDelay
    };
  }

  function playSubtleGulp(start) {
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, start);
    osc.frequency.exponentialRampToValueAtTime(110, start + 0.08);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.14, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
    osc.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(osc, [g]);
    osc.start(start);
    osc.stop(start + 0.1);
  }

  // ==================== 3. 身体拍打与道具专属音效 ====================

  /**
   * 拍肚皮“咚咚”闷响 / 轻拍不同身体部位
   */
  function playBellySlap(intensity, pitchScale) {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;
    var power = Math.max(0.25, Math.min(1.4, intensity || 0.8));
    var p = pitchScale || 0.78;

    // 弹性肚皮低频共鸣（咚！）
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155 * p, now);
    osc.frequency.exponentialRampToValueAtTime(52 * p, now + 0.16);

    var bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.5 * power, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    osc.connect(bodyGain);
    bodyGain.connect(sfxBus);
    bindAutoDisconnect(osc, [bodyGain]);
    osc.start(now);
    osc.stop(now + 0.22);

    // 皮肤清脆拍击瞬态
    if (noiseBuffer) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuffer;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 950 * p;
      f.Q.value = 1.4;

      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.24 * power, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      n.connect(f);
      f.connect(ng);
      ng.connect(sfxBus);
      bindAutoDisconnect(n, [f, ng]);
      n.start(now, Math.random(), 0.06);
    }
  }

  /**
   * 放屁 / 漏气音效
   */
  function playFartOrLeak(isLeak) {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;

    if (isLeak) {
      // 呲——憋笑漏气
      if (!noiseBuffer) return;
      var dur = 0.28 + Math.random() * 0.16;
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3400, now);
      hp.frequency.exponentialRampToValueAtTime(2100, now + dur);
      hp.Q.value = 3.5;

      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.22, now + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      ns.connect(hp);
      hp.connect(ng);
      ng.connect(sfxBus);
      bindAutoDisconnect(ns, [hp, ng]);
      ns.start(now, Math.random(), dur + 0.02);
      return;
    }

    // 噗噜噜放屁声
    var fDur = 0.24 + Math.random() * 0.15;
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + fDur);

    var flutter = ctx.createOscillator();
    flutter.type = 'square';
    flutter.frequency.value = 28 + Math.random() * 12;
    var flGain = ctx.createGain();
    flGain.gain.value = 22;
    flutter.connect(flGain);
    flGain.connect(osc.frequency);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(190, now + fDur);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + fDur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(osc, [lp, g]);
    bindAutoDisconnect(flutter, [flGain]);
    osc.start(now);
    flutter.start(now);
    osc.stop(now + fDur + 0.02);
    flutter.stop(now + fDur + 0.02);
  }

  /**
   * 尖叫鸡魔性惨叫（吸气上扬 + 撕裂长嚎下坠）
   */
  function playRubberChicken(intensity) {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;
    var dur = 0.52 + (intensity || 0.7) * 0.22;

    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    osc.frequency.linearRampToValueAtTime(860, now + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(340, now + dur);

    // 尖叫鸡鼻音共振峰
    var nasal = ctx.createBiquadFilter();
    nasal.type = 'bandpass';
    nasal.frequency.setValueAtTime(1450, now);
    nasal.frequency.exponentialRampToValueAtTime(820, now + dur);
    nasal.Q.value = 4.2;

    var vib = ctx.createOscillator();
    vib.frequency.value = 22;
    var vibG = ctx.createGain();
    vibG.gain.value = 28;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.04);
    g.gain.setValueAtTime(0.38, now + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(nasal);
    nasal.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(osc, [nasal, g]);
    bindAutoDisconnect(vib, [vibG]);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.02);
    vib.stop(now + dur + 0.02);
  }

  /**
   * 鸡毛掸子轻刷挠痒声
   */
  function playTickle() {
    if (!ensureRunning() || !noiseBuffer) return;
    var now = ctx.currentTime;
    var ns = ctx.createBufferSource();
    ns.buffer = noiseBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 + Math.random() * 1400, now);
    bp.Q.value = 2.8;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    ns.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(ns, [bp, g]);
    ns.start(now, Math.random(), 0.085);
  }

  /**
   * 录音棚电容麦轻敲“咚—嗡”
   */
  function playMicTap() {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.18);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(g);
    g.connect(voiceBus); // 走 voiceBus 以享受混响
    bindAutoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  /**
   * 红辣椒 / 柠檬酸辣刺激声
   */
  function playSourSpicy() {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;

    // 酸到吸气滑音
    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.16);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.19);

    // 辣到呲啦喷火
    if (noiseBuffer) {
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.12);
      ng.gain.linearRampToValueAtTime(0.22, now + 0.16);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      ns.connect(hp);
      hp.connect(ng);
      ng.connect(sfxBus);
      bindAutoDisconnect(ns, [hp, ng]);
      ns.start(now + 0.12, Math.random(), 0.26);
    }
  }

  /**
   * 假发飞出 / 西装纽扣崩飞“啵！”
   */
  function playPop(highPitch) {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    var base = highPitch ? 420 : 210;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.6, now + 0.075);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(sfxBus);
    bindAutoDisconnect(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * 奖励发币 / 图鉴彩蛋解锁和弦
   */
  function playRewardChime(isEgg) {
    if (!ensureRunning()) return;
    var now = ctx.currentTime;
    var notes = isEgg ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880];
    for (var i = 0; i < notes.length; i++) {
      var t = now + i * 0.075;
      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(sfxBus);
      bindAutoDisconnect(osc, [g]);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  }

  /**
   * 统一道具音效分发
   */
  function playPropSfx(effectName, intensity) {
    switch (effectName) {
      case 'tickle': playTickle(); break;
      case 'mic_tap': playMicTap(); break;
      case 'sour_spicy': playSourSpicy(); break;
      case 'chicken_scream': playRubberChicken(intensity); break;
      case 'leak': playFartOrLeak(true); break;
      case 'fart': playFartOrLeak(false); break;
      case 'pop': playPop(true); break;
      default: playBellySlap(intensity || 0.7, 1.0); break;
    }
  }

  // ==================== 4. 实时音频音量包络（驱动音画同步） ====================

  function computeAnalyserRms(analyser, buf) {
    if (!analyser || !buf) return 0;
    analyser.getByteTimeDomainData(buf);
    var sumSq = 0;
    for (var i = 0; i < buf.length; i++) {
      var centered = (buf[i] - 128) / 128;
      sumSq += centered * centered;
    }
    return Math.sqrt(sumSq / buf.length);
  }

  function getAmplitude() {
    if (isMuted) {
      smoothedAmp *= 0.82;
      return smoothedAmp < 0.005 ? 0 : smoothedAmp;
    }

    var normalized = 0;

    if (ctx && outputAnalyser && analyserData) {
      var outRms = computeAnalyserRms(outputAnalyser, analyserData);
      normalized = Math.min(1, outRms * 4.4);
    }

    // 真人压轴大笑 MP3 独立 AnalyserNode 实时提取包络，精准驱动张大嘴与肚皮高频颤动
    if (isFinalePlaying()) {
      if (finaleAnalyser && finaleAnalyserData && !finaleDirectFallback) {
        var mp3Rms = computeAnalyserRms(finaleAnalyser, finaleAnalyserData);
        var mp3Norm = Math.min(1, mp3Rms * 5.2);
        if (mp3Norm > normalized) normalized = mp3Norm;
      } else if (finaleDirectFallback) {
        var t = (finaleAudioEl && finaleAudioEl.currentTime) || (Date.now() * 0.001);
        var fallbackEnv = 0.42 + 0.48 * Math.abs(Math.sin(t * 9.6) * Math.cos(t * 3.4));
        if (fallbackEnv > normalized) normalized = fallbackEnv;
      }
    }

    if (normalized <= 0.002 && (!ctx || !outputAnalyser)) {
      smoothedAmp *= 0.82;
      return smoothedAmp < 0.005 ? 0 : smoothedAmp;
    }

    var alpha = normalized > smoothedAmp ? 0.48 : 0.22;
    smoothedAmp = smoothedAmp + (normalized - smoothedAmp) * alpha;
    return smoothedAmp < 0.004 ? 0 : smoothedAmp;
  }

  function isLaughing() {
    return isFinalePlaying() || !!(ctx && ctx.currentTime < laughEndTimestamp);
  }

  function getRecordingStream() {
    if (!recordDest) return null;
    return recordDest.stream;
  }

  // ==================== 5. 麦克风分贝检测与“声控陪笑” ====================

  function vibrateSafe(pattern) {
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(pattern);
      }
    } catch (e) {
      // 忽略不支持震动的桌面/iOS环境
    }
  }

  function startMic() {
    ensureRunning();

    if (micEnabled && micStream) {
      return Promise.resolve({ ok: true, message: '声控麦克风已开启' });
    }

    if (micRequestPromise) {
      return micRequestPromise;
    }

    if (!global.navigator || !global.navigator.mediaDevices || !global.navigator.mediaDevices.getUserMedia) {
      return Promise.resolve({
        ok: false,
        reason: 'unsupported',
        message: '当前浏览器不支持麦克风声控，可直接点按或搓动屏幕逗笑奶蛙'
      });
    }

    micRequestPromise = global.navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false
      }
    }).then(function (stream) {
      micRequestPromise = null;
      if (!ensureRunning()) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        return { ok: false, reason: 'audio_ctx', message: '音频引擎初始化失败' };
      }
      micStream = stream;
      micSource = ctx.createMediaStreamSource(stream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 512;
      micAnalyser.smoothingTimeConstant = 0.55;
      micData = new Uint8Array(micAnalyser.fftSize);
      // 仅接入分析器，不回放至扬声器，彻底避免啸叫
      micSource.connect(micAnalyser);
      micEnabled = true;
      micLevelSmoothed = 0;
      micPeakHold = 0;
      return { ok: true, message: '🎙️ 声控已开启：对着麦克风笑或喊，奶蛙会陪你大笑！' };
    }).catch(function (err) {
      micRequestPromise = null;
      micEnabled = false;
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      return {
        ok: false,
        reason: denied ? 'denied' : 'error',
        message: denied
          ? '未授予麦克风权限，已保持纯触控模式（可随时重新开启）'
          : '麦克风启动失败，请检查设备录音权限或切换至 HTTPS/本地环境'
      };
    });

    return micRequestPromise;
  }

  function stopMic() {
    micEnabled = false;
    micLevelSmoothed = 0;
    micPeakHold = 0;
    if (micPendingTimer) {
      clearTimeout(micPendingTimer);
      micPendingTimer = null;
    }
    if (micSource) {
      try { micSource.disconnect(); } catch (e) {}
      micSource = null;
    }
    if (micAnalyser) {
      try { micAnalyser.disconnect(); } catch (e) {}
      micAnalyser = null;
    }
    if (micStream) {
      micStream.getTracks().forEach(function (track) {
        try { track.stop(); } catch (e) {}
      });
      micStream = null;
    }
  }

  function toggleMic() {
    if (micEnabled) {
      stopMic();
      return Promise.resolve({ ok: true, active: false, message: '已关闭麦克风声控' });
    }
    return startMic().then(function (res) {
      return { ok: res.ok, active: res.ok, reason: res.reason, message: res.message };
    });
  }

  function isMicActive() {
    return micEnabled;
  }

  function setVoiceCompanionEnabled(enabled) {
    voiceCompanionEnabled = !!enabled;
    if (!voiceCompanionEnabled && micPendingTimer) {
      clearTimeout(micPendingTimer);
      micPendingTimer = null;
    }
  }

  function setVoiceCompanionHandler(fn) {
    onVoiceCompanionCallback = typeof fn === 'function' ? fn : null;
  }

  /**
   * 每帧更新麦克风音量，并自动处理“声控陪笑”（延迟 0.3 秒触发对应等级嘲笑 + 手机震动）
   * @returns {object} { level: 0~1, db: 0~100 }
   */
  function updateMicMonitor() {
    if (!micEnabled || !micAnalyser || !micData) {
      micLevelSmoothed *= 0.8;
      return { level: micLevelSmoothed, db: Math.round(micLevelSmoothed * 95) };
    }

    micAnalyser.getByteTimeDomainData(micData);
    var sumSq = 0;
    for (var i = 0; i < micData.length; i++) {
      var v = (micData[i] - 128) / 128;
      sumSq += v * v;
    }
    var rms = Math.sqrt(sumSq / micData.length);
    var normalized = Math.min(1, rms * 5.2);
    micLevelSmoothed = micLevelSmoothed * 0.65 + normalized * 0.35;

    var threshold = (Cfg.STATE_MACHINE && Cfg.STATE_MACHINE.voiceCompanionThreshold) || 0.14;
    var nowMs = Date.now();

    // 声控陪笑逻辑：检测到玩家说话/大笑 -> 收集 0.3s 峰值 -> 爆发对应等级嘲笑 + 手机震动
    if (voiceCompanionEnabled && !isLaughing() && micLevelSmoothed > threshold) {
      micPeakHold = Math.max(micPeakHold, micLevelSmoothed);

      if (!micPendingTimer && nowMs - micLastTriggerAt > 1150) {
        micPendingTimer = setTimeout(function () {
          micPendingTimer = null;
          if (!micEnabled || !voiceCompanionEnabled) return;

          var peak = micPeakHold;
          micPeakHold = 0;
          micLastTriggerAt = Date.now();

          var targetLevel = peak > 0.62 ? 4 : (peak > 0.42 ? 3 : (peak > 0.25 ? 2 : 1));
          var heatBoost = Math.round(14 + peak * 42);

          // 手机触觉震动反馈
          if (targetLevel >= 3) {
            vibrateSafe([45, 35, 65, 35, 85]);
          } else {
            vibrateSafe([35, 30, 45]);
          }

          if (onVoiceCompanionCallback) {
            onVoiceCompanionCallback({
              peak: peak,
              targetLevel: targetLevel,
              heatBoost: heatBoost
            });
          }
        }, 300);
      }
    }

    return {
      level: micLevelSmoothed,
      db: Math.round(micLevelSmoothed * 95)
    };
  }

  function getMicLevel() {
    return micLevelSmoothed;
  }

  // ==================== 暴露全局接口 ====================

  global.LaughAudio = {
    init: init,
    ensureRunning: ensureRunning,
    suspend: suspend,
    resume: resume,
    playLaugh: playLaugh,
    stopCurrentLaugh: stopCurrentLaugh,
    playBellySlap: playBellySlap,
    playFartOrLeak: playFartOrLeak,
    playRubberChicken: playRubberChicken,
    playTickle: playTickle,
    playMicTap: playMicTap,
    playSourSpicy: playSourSpicy,
    playPop: playPop,
    playRewardChime: playRewardChime,
    playPropSfx: playPropSfx,
    setSceneReverb: setSceneReverb,
    setStudioMicBoost: setStudioMicBoost,
    setFanFlutter: setFanFlutter,
    setMuted: setMuted,
    getMuted: getMuted,
    getAmplitude: getAmplitude,
    isLaughing: isLaughing,
    getRecordingStream: getRecordingStream,
    startMic: startMic,
    stopMic: stopMic,
    toggleMic: toggleMic,
    isMicActive: isMicActive,
    setVoiceCompanionEnabled: setVoiceCompanionEnabled,
    setVoiceCompanionHandler: setVoiceCompanionHandler,
    updateMicMonitor: updateMicMonitor,
    getMicLevel: getMicLevel,
    vibrateSafe: vibrateSafe
  };
})(window);
