(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》Web Audio 魔性笑声合成器、道具音效与声控模块
   * 挂载到全局 window.LaughAudio
   */

  var Cfg = global.LaughConfig || {};

  var ctx = null;
  var masterGain = null;
  var voiceBus = null;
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
    updateReverbMix();

    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }

    return true;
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
    return isMuted;
  }

  function getMuted() {
    return isMuted;
  }

  // ==================== 2. 10 种魔性笑声程序化合成 ====================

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
    if (!list.length) return 'signature';
    var idx = Math.floor(Math.random() * list.length);
    return list[idx].id;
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
    laughEndTimestamp = 0;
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
   * 合成单个笑声音节（双共振峰人声腔体 + 呼吸噪声 + 风格化包络）
   */
  function scheduleLaughSyllable(opts) {
    var start = opts.start;
    var dur = Math.max(0.045, opts.dur);
    var freq = Math.max(65, opts.freq);
    var endFreq = Math.max(60, opts.endFreq || freq * 0.88);
    var peakGain = opts.gain;
    var synth = opts.synth;
    var voiceId = opts.voiceId;

    var envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, start);
    envGain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.024, dur * 0.28));
    envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain * 0.55), start + dur * 0.68);
    envGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    // 主共振峰滤波器（模拟“哈/鹅/桀”口腔形状）
    var f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(opts.formant1 || synth.formantFreq || 860, start);
    if (opts.formant1End) {
      f1.frequency.exponentialRampToValueAtTime(opts.formant1End, start + dur);
    }
    f1.Q.value = opts.formantQ || synth.formantQ || 3.2;

    // 第二共振峰（提升拟人辨识度与清晰度）
    var f2 = ctx.createBiquadFilter();
    f2.type = 'peaking';
    f2.frequency.value = Math.min(3600, (opts.formant1 || synth.formantFreq || 860) * 1.95);
    f2.Q.value = 2.6;
    f2.gain.value = voiceId === 'kettle' ? 11 : 6.5;

    // 主声带振荡器 + 副谐波振荡器
    var osc = ctx.createOscillator();
    osc.type = opts.wave || synth.wave || 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    if (opts.midFreq) {
      osc.frequency.exponentialRampToValueAtTime(opts.midFreq, start + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    } else {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    }

    var subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(freq * (voiceId === 'villain' ? 0.5 : 1.007), start);
    subOsc.frequency.exponentialRampToValueAtTime(endFreq * (voiceId === 'villain' ? 0.5 : 1.007), start + dur);

    var subGain = ctx.createGain();
    subGain.gain.value = voiceId === 'villain' ? 0.55 : 0.28;

    // 晕笑：强颤音 LFO
    if (synth.vibratoRate && synth.vibratoDepth) {
      var vib = ctx.createOscillator();
      var vibGain = ctx.createGain();
      vib.frequency.value = synth.vibratoRate;
      vibGain.gain.value = synth.vibratoDepth;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);
      vibGain.connect(subOsc.frequency);
      vib.start(start);
      vib.stop(start + dur + 0.03);
      trackNode(vib, start + dur + 0.03);
    }

    // 机械假笑：环形调制金属声
    var voiceOutNode = envGain;
    if (synth.ringModFreq) {
      var ringCarrier = ctx.createOscillator();
      ringCarrier.type = 'sine';
      ringCarrier.frequency.value = synth.ringModFreq;
      var ringGain = ctx.createGain();
      ringGain.gain.value = 0.45;
      var ringAmp = ctx.createGain();
      ringAmp.gain.value = 0.65;
      ringCarrier.connect(ringGain);
      ringGain.connect(ringAmp.gain);
      envGain.connect(ringAmp);
      voiceOutNode = ringAmp;
      ringCarrier.start(start);
      ringCarrier.stop(start + dur + 0.03);
      trackNode(ringCarrier, start + dur + 0.03);
    }

    osc.connect(f1);
    subOsc.connect(subGain);
    subGain.connect(f1);

    // 气息 / 漏气 / 猪叫抽气噪声层
    var breathMix = typeof opts.breathMix === 'number' ? opts.breathMix : (synth.breathMix || 0.2);
    if (breathMix > 0.02 && noiseBuffer) {
      var nSrc = ctx.createBufferSource();
      nSrc.buffer = noiseBuffer;
      var nFilter = ctx.createBiquadFilter();
      nFilter.type = voiceId === 'leak' ? 'highpass' : 'bandpass';
      nFilter.frequency.value = voiceId === 'leak' ? 2800 : (opts.isSnort ? 950 : 1750);
      nFilter.Q.value = voiceId === 'leak' ? 1.8 : 2.2;

      var nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, start);
      nGain.gain.linearRampToValueAtTime(peakGain * breathMix, start + Math.min(0.018, dur * 0.25));
      nGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      nSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(voiceBus);
      nSrc.start(start, Math.random() * 1.1, dur + 0.02);
      trackNode(nSrc, start + dur + 0.03);
    }

    f1.connect(f2);
    f2.connect(envGain);
    voiceOutNode.connect(voiceBus);

    osc.start(start);
    subOsc.start(start);
    osc.stop(start + dur + 0.025);
    subOsc.stop(start + dur + 0.025);
    trackNode(osc, start + dur + 0.03);
    trackNode(subOsc, start + dur + 0.03);
  }

  /**
   * 猪叫抽气吸音“哼哧！”
   */
  function schedulePigSnort(start, intensity) {
    var dur = 0.14 + Math.random() * 0.06;
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, start);
    osc.frequency.exponentialRampToValueAtTime(195 + intensity * 65, start + dur * 0.72);
    osc.frequency.exponentialRampToValueAtTime(130, start + dur);

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, start);
    bp.frequency.exponentialRampToValueAtTime(1150, start + dur);
    bp.Q.value = 5.5;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.32 + intensity * 0.22, start + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(voiceBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);

    if (noiseBuffer) {
      var ns = ctx.createBufferSource();
      ns.buffer = noiseBuffer;
      var nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 780;
      nf.Q.value = 4.2;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, start);
      ng.gain.linearRampToValueAtTime(0.18 + intensity * 0.12, start + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      ns.connect(nf);
      nf.connect(ng);
      ng.connect(voiceBus);
      ns.start(start, Math.random(), dur + 0.02);
    }
  }

  /**
   * 烧水壶高音啸叫尾音
   */
  function scheduleKettleWhistle(start, dur, intensity) {
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    var fStart = 1150 + intensity * 450;
    osc.frequency.setValueAtTime(fStart, start);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.48, start + dur * 0.78);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.12, start + dur);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.16 + intensity * 0.14, start + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(g);
    g.connect(voiceBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /**
   * 播放指定类型的魔性笑声
   * @param {string} voiceId - 10 种笑声 ID 或 'random'
   * @param {number} level - 情绪等级 1~4
   * @param {object} [options] - { forceImmediate, burstScale }
   * @returns {object} { voiceId, duration }
   */
  function playLaugh(voiceId, level, options) {
    if (!ensureRunning()) return { voiceId: voiceId || 'signature', duration: 0 };

    options = options || {};
    var resolvedId = (!voiceId || voiceId === 'random') ? pickRandomVoiceId() : voiceId;
    var cfg = resolveVoiceConfig(resolvedId);
    var synth = cfg.synth;
    var lvl = Math.max(1, Math.min(4, level || 2));
    var intensity = Math.min(1.25, (lvl - 0.35) / 3.1 * (options.burstScale || 1));

    // 优先检查外部音频占位口
    if (tryPlayExternalVoice(resolvedId, intensity)) {
      return { voiceId: resolvedId, duration: 1.0 };
    }

    // 调整本次笑声混响强度
    updateReverbMix(synth.reverbMix || 0.12);

    var startDelay = (!options.forceImmediate && synth.delayBeforeLaugh) ? synth.delayBeforeLaugh : 0.01;
    var now = ctx.currentTime;
    var cursor = now + startDelay;

    // 延迟反射弧笑：先发出一声轻微“呆滞眨眼/咽口水”提示音
    if (resolvedId === 'delayed' && startDelay > 0.2) {
      playSubtleGulp(now + 0.05);
    }

    var minC = synth.syllableCount ? synth.syllableCount[0] : 4;
    var maxC = synth.syllableCount ? synth.syllableCount[1] : 7;
    var count = Math.round(minC + (maxC - minC) * Math.min(1, (lvl - 1) / 3));
    if (lvl === 4) count += 2;
    if (options.short) count = Math.max(2, Math.floor(count * 0.55));

    // 随情绪等级提升语速与音高
    var speedBoost = 1 + (lvl - 1) * 0.14;
    var pitchBoost = 1 + (lvl - 1) * 0.085;
    var baseStep = 1 / ((synth.syllableRate || 6.0) * speedBoost);

    for (var i = 0; i < count; i++) {
      var progress = count > 1 ? i / (count - 1) : 0;
      var step = baseStep;
      var dur = step * 0.64;
      var freq = synth.baseFreq * pitchBoost;
      var midFreq = null;
      var endFreq = freq * 0.85;
      var f1 = synth.formantFreq || 860;
      var f1End = null;
      var gain = (0.28 + intensity * 0.24) * (1 - progress * 0.16);
      var jitter = (Math.random() - 0.5) * 2 * (synth.pitchJitter || 0);

      switch (resolvedId) {
        case 'signature':
          // 招牌奶蛙大笑：前高后坠+魔性弹性
          freq = (synth.baseFreq * pitchBoost) * (1.14 - progress * 0.26) + jitter;
          midFreq = freq * 1.07;
          endFreq = freq * 0.78;
          f1 = 820 + (1 - progress) * 260;
          break;

        case 'kettle':
          // 烧水壶鹅叫：越笑越高，穿插大鹅嘎嘎与水壶啸叫
          freq = (synth.baseFreq * pitchBoost) * (0.85 + progress * 0.52) + jitter;
          midFreq = freq * 1.18;
          endFreq = freq * 0.94;
          f1 = 1600 + progress * 750;
          f1End = f1 * 1.2;
          if (i === count - 1 || (lvl >= 3 && i === Math.floor(count / 2))) {
            scheduleKettleWhistle(cursor + 0.02, step * 1.45, intensity);
          }
          break;

        case 'piggy':
          // 猪叫抽气：偶数拍大笑，随机穿插猛吸猪叫
          if (i > 0 && (i % 2 === 1 || Math.random() < (synth.snortChance || 0.5))) {
            schedulePigSnort(cursor, intensity);
            cursor += step * 1.12;
            continue;
          }
          freq = (synth.baseFreq * pitchBoost) * (1.05 - progress * 0.15) + jitter;
          endFreq = freq * 0.72;
          f1 = 620 + Math.random() * 140;
          break;

        case 'leak':
          // 漏气憋笑：高频呲呲漏气 + 短促憋不住的噗哧
          dur = step * 0.52;
          freq = (synth.baseFreq * pitchBoost) * (1.0 + progress * 0.22) + jitter;
          endFreq = freq * 1.12;
          f1 = 2200 + Math.random() * 600;
          gain *= 0.85;
          break;

        case 'delayed':
          // 延迟反射弧：前面憋住，爆笑第一声最响
          freq = (synth.baseFreq * pitchBoost) * (1.28 - progress * 0.34) + jitter;
          midFreq = freq * 1.12;
          endFreq = freq * 0.74;
          gain *= (i === 0 ? 1.35 : 1.0);
          break;

        case 'autotune': {
          // 电音混响笑：严格量化在五声音阶上，带清晰电子阶梯滑音
          var scale = synth.scaleSteps || [0, 2, 4, 7, 9, 12];
          var semi = scale[(i + lvl) % scale.length];
          freq = synth.baseFreq * Math.pow(2, semi / 12);
          endFreq = freq * 1.002;
          dur = step * 0.78;
          f1 = 1100 + (semi / 12) * 700;
          break;
        }

        case 'glitch': {
          // 鬼畜变速笑：倍速递增 + 突然切片降速
          var warp = (i % 3 === 2) ? 0.55 : (1.25 + progress * 0.85);
          step = baseStep / warp;
          dur = step * 0.68;
          freq = (synth.baseFreq * pitchBoost) * (i % 2 === 0 ? 1.35 : 0.78) + jitter;
          endFreq = freq * (i % 2 === 0 ? 0.72 : 1.25);
          f1 = 900 + (i % 4) * 320;
          break;
        }

        case 'villain':
          // 反派桀桀笑：低沉诡异上挑
          freq = (synth.baseFreq * (0.94 + lvl * 0.04)) * (0.9 + progress * 0.26) + jitter * 0.5;
          midFreq = freq * 1.14;
          endFreq = freq * 0.84;
          dur = step * 0.74;
          f1 = 480 + progress * 180;
          gain *= 1.15;
          break;

        case 'robot':
          // 机械假笑：极度平直呆板的“哈·哈·哈”
          freq = synth.baseFreq * (i === count - 1 ? 0.88 : 1.0);
          endFreq = freq;
          dur = step * 0.48;
          f1 = 1150;
          break;

        case 'dizzy':
          // 晕笑：摇晃迷糊拉长音
          step = baseStep * (0.95 + Math.sin(i * 1.6) * 0.22);
          dur = step * 0.82;
          freq = (synth.baseFreq * pitchBoost) * (1.0 + Math.sin(i * 1.3) * 0.24);
          endFreq = freq * 0.86;
          f1 = 760 + Math.sin(i * 2.0) * 180;
          break;

        default:
          freq = synth.baseFreq * pitchBoost + jitter;
          endFreq = freq * 0.82;
          break;
      }

      scheduleLaughSyllable({
        voiceId: resolvedId,
        synth: synth,
        start: cursor,
        dur: dur,
        freq: freq,
        midFreq: midFreq,
        endFreq: endFreq,
        formant1: f1,
        formant1End: f1End,
        gain: Math.min(0.62, gain)
      });

      cursor += step * (0.92 + Math.random() * 0.16);
    }

    var totalDur = Math.max(0.2, cursor - now);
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

  function getAmplitude() {
    if (!ctx || !outputAnalyser || !analyserData || isMuted) {
      smoothedAmp *= 0.82;
      return smoothedAmp < 0.005 ? 0 : smoothedAmp;
    }

    outputAnalyser.getByteTimeDomainData(analyserData);
    var sumSq = 0;
    for (var i = 0; i < analyserData.length; i++) {
      var centered = (analyserData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    var rms = Math.sqrt(sumSq / analyserData.length);
    // 放大到适合下巴开合与肚皮高频震颤的 0~1 区间
    var normalized = Math.min(1, rms * 4.4);
    var alpha = normalized > smoothedAmp ? 0.45 : 0.2;
    smoothedAmp = smoothedAmp + (normalized - smoothedAmp) * alpha;
    return smoothedAmp;
  }

  function isLaughing() {
    return !!(ctx && ctx.currentTime < laughEndTimestamp);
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
