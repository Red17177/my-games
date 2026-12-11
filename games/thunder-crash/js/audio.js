/* =========================================================
   雷霆摔车王 (Thunder Crash) — 工业风纯 Web Audio 合成音效
   挂载：window.TCAudio
   特性：2秒黄金蓄力递升音阶（每 ~0.105s 递升，1.50~2.00s 明亮清脆，>2.00s 高频急促预警）
   零外部音频资源，内置防爆音限流、动态压缩与切后台静音保护
   ========================================================= */
(function (global) {
  'use strict';

  var MUTE_STORAGE_KEY = 'tc_audio_muted_v1';

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var noiseBuffer = null;
  var muted = false;
  var unlocked = false;

  // 持续型引擎节点
  var engineNodes = null;

  // 递升蓄力音阶状态追踪（按 chargeTime 步进，支持每帧连续调用）
  var chargeState = {
    lastNormalStep: -1,
    lastPerfectStep: -1,
    lastWarnStep: -1,
    lastChargeTime: -1
  };

  // 各类碰撞音效冷却节流（毫秒）
  var lastPlayMs = {};

  try {
    muted = global.localStorage && global.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch (e) {
    muted = false;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getChargeThresholds() {
    var cfg = global.TCConfig;
    var perfectMin = cfg && typeof cfg.CHARGE_PERFECT_MIN === 'number' ? cfg.CHARGE_PERFECT_MIN : 1.50;
    var perfectMax = cfg && typeof cfg.CHARGE_PERFECT_MAX === 'number' ? cfg.CHARGE_PERFECT_MAX : 2.00;
    var warnStart = cfg && typeof cfg.CHARGE_WARN_START === 'number' ? cfg.CHARGE_WARN_START : 2.00;
    var overloadTime = cfg && typeof cfg.OVERLOAD_EJECT_TIME === 'number' ? cfg.OVERLOAD_EJECT_TIME : 2.50;
    var tickInterval = cfg && typeof cfg.CHARGE_TICK_INTERVAL === 'number' ? cfg.CHARGE_TICK_INTERVAL : 0.105;
    return {
      perfectMin: perfectMin,
      perfectMax: perfectMax,
      warnStart: warnStart,
      overloadTime: overloadTime,
      tickInterval: tickInterval
    };
  }

  function canPlay(tag, cooldownMs) {
    if (muted) return false;
    var now = Date.now();
    var prev = lastPlayMs[tag] || 0;
    if (now - prev < cooldownMs) return false;
    lastPlayMs[tag] = now;
    return true;
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      ctx = new AudioCtx();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.78;

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
      noiseBuffer = createNoiseBuffer(ctx, 1.8);
      return ctx;
    } catch (e) {
      ctx = null;
      return null;
    }
  }

  function createNoiseBuffer(audioCtx, durationSec) {
    var length = Math.floor(audioCtx.sampleRate * durationSec);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function makeDistortionCurve(amount) {
    var samples = 256;
    var curve = new Float32Array(samples);
    var k = typeof amount === 'number' ? amount : 24;
    for (var i = 0; i < samples; i++) {
      var x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  function getOutputNode() {
    var c = ensureContext();
    if (!c) return null;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        // 忽略未手势解锁前的恢复异常
      }
    }
    return compressor;
  }

  function unlock() {
    var c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        // noop
      }
    }
    if (!unlocked) {
      try {
        var g = c.createGain();
        g.gain.value = 0.0001;
        var o = c.createOscillator();
        o.frequency.value = 100;
        o.connect(g);
        g.connect(masterGain);
        o.start(c.currentTime);
        o.stop(c.currentTime + 0.02);
        unlocked = true;
      } catch (e) {
        // noop
      }
    }
    return true;
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch (e) {
      // noop
    }
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, ctx.currentTime, 0.02);
    }
    if (muted) {
      stopCharge();
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // ---------- 1. 摩托引擎低频轰鸣（随转速动态调频） ----------
  function startEngine() {
    var out = getOutputNode();
    if (!out || engineNodes) return;

    var now = ctx.currentTime;
    var oscMain = ctx.createOscillator();
    var oscSub = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    var shaper = ctx.createWaveShaper();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(46, now);

    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(23, now);

    // 单缸突突脉冲调制
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(11, now);
    lfoGain.gain.setValueAtTime(0.048, now);

    shaper.curve = makeDistortionCurve(22);
    shaper.oversample = '2x';

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(210, now);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.14);

    oscMain.connect(shaper);
    oscSub.connect(filter);
    shaper.connect(filter);
    filter.connect(gain);
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    gain.connect(out);

    oscMain.start(now);
    oscSub.start(now);
    lfo.start(now);

    engineNodes = {
      oscMain: oscMain,
      oscSub: oscSub,
      lfo: lfo,
      lfoGain: lfoGain,
      filter: filter,
      gain: gain
    };
  }

  function updateEngine(rpm, throttle, speedRatio) {
    if (muted) return;
    if (!engineNodes) startEngine();
    if (!engineNodes || !ctx) return;

    var now = ctx.currentTime;
    var r = clamp(Number(rpm) || 0, 0, 1.35);
    var th = throttle ? 1 : 0;
    var spd = clamp(Number(speedRatio) || 0, 0, 1.2);
    var drive = clamp(r * 0.72 + spd * 0.28, 0, 1.3);

    var mainFreq = 42 + drive * 96 + th * 14;
    var subFreq = mainFreq * 0.5;
    var lfoFreq = 10 + drive * 26;
    var cutoff = 180 + drive * 460 + th * 160;
    var targetGain = 0.11 + drive * 0.075 + th * 0.055;

    engineNodes.oscMain.frequency.setTargetAtTime(mainFreq, now, 0.045);
    engineNodes.oscSub.frequency.setTargetAtTime(subFreq, now, 0.045);
    engineNodes.lfo.frequency.setTargetAtTime(lfoFreq, now, 0.05);
    engineNodes.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
    engineNodes.gain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  function stopEngine() {
    if (!engineNodes || !ctx) return;
    var nodes = engineNodes;
    engineNodes = null;
    var now = ctx.currentTime;
    try {
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setTargetAtTime(0.0001, now, 0.04);
      nodes.oscMain.stop(now + 0.16);
      nodes.oscSub.stop(now + 0.16);
      nodes.lfo.stop(now + 0.16);
    } catch (e) {
      // noop
    }
  }

  // ---------- 2. 2秒黄金蓄力递升音阶系统（每 ~0.105s 触发） ----------
  function resetChargeTick() {
    chargeState.lastNormalStep = -1;
    chargeState.lastPerfectStep = -1;
    chargeState.lastWarnStep = -1;
    chargeState.lastChargeTime = -1;
  }

  function startCharge() {
    resetChargeTick();
  }

  function stopCharge() {
    resetChargeTick();
  }

  // 普通蓄力期（0 ~ 1.50s）：跳一跳风格短促清脆递升音阶
  function synthChargeStepTone(stepIndex, totalSteps) {
    var out = getOutputNode();
    if (!out || muted) return;

    var now = ctx.currentTime;
    var progress = clamp(stepIndex / Math.max(1, totalSteps), 0, 1);
    // 14~15 级半音递升：从 F4(349Hz) 平滑爬升至 G#5(830Hz)
    var semitone = stepIndex * 1.0;
    var baseFreq = 349.23 * Math.pow(2, semitone / 12);

    var osc = ctx.createOscillator();
    var overtone = ctx.createOscillator();
    var g = ctx.createGain();
    var og = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.035, now + 0.048);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(baseFreq * 2.0, now);

    var vol = 0.14 + progress * 0.07;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.064);

    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(vol * 0.34, now + 0.003);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.044);

    osc.connect(g);
    overtone.connect(og);
    g.connect(out);
    og.connect(out);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.072);
    overtone.stop(now + 0.052);
  }

  // 黄金完美区（1.50 ~ 2.00s）：明亮清脆的高音双声部叮铃音
  function synthPerfectStepTone(perfectStep) {
    var out = getOutputNode();
    if (!out || muted) return;

    var now = ctx.currentTime;
    // 黄金区 5 格清亮大调高亮爬升（A5 -> B5 -> C#6 -> D6 -> E6）
    var goldenFreqs = [880.0, 987.77, 1108.73, 1174.66, 1318.51, 1479.98];
    var idx = clamp(perfectStep, 0, goldenFreqs.length - 1);
    var freq = goldenFreqs[idx];

    var oscMain = ctx.createOscillator();
    var oscSpark = ctx.createOscillator();
    var gMain = ctx.createGain();
    var gSpark = ctx.createGain();

    oscMain.type = 'sine';
    oscMain.frequency.setValueAtTime(freq, now);

    oscSpark.type = 'triangle';
    oscSpark.frequency.setValueAtTime(freq * 1.5, now); // 五度明亮泛音

    gMain.gain.setValueAtTime(0.001, now);
    gMain.gain.linearRampToValueAtTime(0.22, now + 0.003);
    gMain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);

    gSpark.gain.setValueAtTime(0.001, now);
    gSpark.gain.linearRampToValueAtTime(0.11, now + 0.002);
    gSpark.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

    oscMain.connect(gMain);
    oscSpark.connect(gSpark);
    gMain.connect(out);
    gSpark.connect(out);

    oscMain.start(now);
    oscSpark.start(now);
    oscMain.stop(now + 0.095);
    oscSpark.stop(now + 0.068);
  }

  // 过载预警期（> 2.00s）：高频急促警告滴声
  function playOverloadBeep(intensity, toggleAlt) {
    if (!canPlay('overloadBeep', 55)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var amp = 0.16 * clamp(Number(intensity) || 0.95, 0.45, 1.0);
    var hi = toggleAlt ? 1960 : 1620;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(hi, now);
    osc.frequency.setValueAtTime(hi * 1.16, now + 0.022);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.058);
  }

  /**
   * 递升音阶蓄力音效入口：
   * - 可在每帧蓄力更新时直接传入当前 chargeTime（秒），自动按 ~0.105s 步进触发；
   * - 若外部已做 0.105s 节拍，也直接精准触发当前档位音阶；
   * - 返回值：本次调用是否触发了音阶（true/false）。
   */
  function playChargeTick(chargeTime) {
    if (muted) return false;
    var t = Number(chargeTime);
    if (!isFinite(t) || t < 0) return false;

    // 检测到新一轮蓄力（时间回零或倒退）时自动重置步进计数
    if (chargeState.lastChargeTime >= 0 && t < chargeState.lastChargeTime - 0.05) {
      resetChargeTick();
    }
    chargeState.lastChargeTime = t;

    var th = getChargeThresholds();
    var tickSec = th.tickInterval; // 默认 0.105s

    // 区间 3：超过 2.00s 过载预警 -> 高频急促警告滴声（约 0.072s 一次）
    if (t > th.warnStart) {
      var warnInterval = 0.072;
      var warnStep = Math.floor((t - th.warnStart) / warnInterval);
      if (warnStep !== chargeState.lastWarnStep) {
        chargeState.lastWarnStep = warnStep;
        var urgency = clamp((t - th.warnStart) / Math.max(0.05, th.overloadTime - th.warnStart), 0, 1);
        playOverloadBeep(0.78 + urgency * 0.22, warnStep % 2 === 1);
        return true;
      }
      return false;
    }

    // 区间 2：1.50s ~ 2.00s 黄金完美区 -> 明亮清脆高音阶（每 0.105s）
    if (t >= th.perfectMin) {
      var perfectStep = Math.floor((t - th.perfectMin) / tickSec);
      if (perfectStep !== chargeState.lastPerfectStep) {
        chargeState.lastPerfectStep = perfectStep;
        synthPerfectStepTone(perfectStep);
        return true;
      }
      return false;
    }

    // 区间 1：0 ~ 1.50s 普通蓄力区 -> 短促清脆递增音阶（每 0.105s）
    var normalStep = Math.floor(t / tickSec);
    if (normalStep !== chargeState.lastNormalStep) {
      chargeState.lastNormalStep = normalStep;
      var totalSteps = Math.max(1, Math.floor(th.perfectMin / tickSec));
      synthChargeStepTone(normalStep, totalSteps);
      return true;
    }

    return false;
  }

  // 兼容旧调用：updateCharge(chargeTimeOrRatio, isOverloadWarn)
  function updateCharge(chargeTimeOrRatio, isOverloadWarn) {
    var val = Number(chargeTimeOrRatio) || 0;
    var th = getChargeThresholds();
    // 若外部传的是 0~1 归一化进度且标记了 isOverloadWarn，自动映射回秒数
    var t = val;
    if (isOverloadWarn && val <= 1.0) {
      t = th.warnStart + clamp(val, 0.05, 1) * (th.overloadTime - th.warnStart);
    }
    return playChargeTick(t);
  }

  // ---------- 3. 弹射弹簧“嘣” ----------
  function playEject(isPerfect, isOverload) {
    stopCharge();
    if (!canPlay('eject', 80)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var springOsc = ctx.createOscillator();
    var springGain = ctx.createGain();
    var vibrato = ctx.createOscillator();
    var vibGain = ctx.createGain();

    springOsc.type = isOverload ? 'sawtooth' : 'triangle';
    if (isOverload) {
      // 过载失控笨拙弹射：歪斜回落弹簧音
      springOsc.frequency.setValueAtTime(165, now);
      springOsc.frequency.exponentialRampToValueAtTime(410, now + 0.08);
      springOsc.frequency.exponentialRampToValueAtTime(140, now + 0.35);
    } else if (isPerfect) {
      // 黄金区完美弹射：更饱满干脆的金属弹簧“嘣！”+高音闪光
      springOsc.frequency.setValueAtTime(150, now);
      springOsc.frequency.exponentialRampToValueAtTime(680, now + 0.12);
      springOsc.frequency.exponentialRampToValueAtTime(360, now + 0.32);
    } else {
      springOsc.frequency.setValueAtTime(135, now);
      springOsc.frequency.exponentialRampToValueAtTime(490, now + 0.11);
      springOsc.frequency.exponentialRampToValueAtTime(260, now + 0.25);
    }

    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(isOverload ? 22 : 30, now);
    vibGain.gain.setValueAtTime(isOverload ? 44 : 28, now);
    vibrato.connect(vibGain);
    vibGain.connect(springOsc.frequency);

    springGain.gain.setValueAtTime(0.001, now);
    springGain.gain.linearRampToValueAtTime(isPerfect ? 0.35 : 0.28, now + 0.01);
    springGain.gain.exponentialRampToValueAtTime(0.001, now + (isOverload ? 0.38 : 0.33));

    springOsc.connect(springGain);
    springGain.connect(out);
    springOsc.start(now);
    vibrato.start(now);
    springOsc.stop(now + 0.4);
    vibrato.stop(now + 0.4);

    // 黄金区额外叠加一道清脆释放和弦叮声
    if (isPerfect && !isOverload) {
      var chime = ctx.createOscillator();
      var cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(1318.5, now);
      chime.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.16, now + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chime.connect(cg);
      cg.connect(out);
      chime.start(now);
      chime.stop(now + 0.19);
    }

    // 金属卡扣释放脆响
    if (noiseBuffer) {
      var snap = ctx.createBufferSource();
      snap.buffer = noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(isPerfect ? 2300 : 1450, now);
      hp.Q.setValueAtTime(2.0, now);
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.24, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      snap.connect(hp);
      hp.connect(sg);
      sg.connect(out);
      snap.start(now);
      snap.stop(now + 0.06);
    }
  }

  // ---------- 4. 钝器撞击 & 骨骼清脆“咔嚓” ----------
  function playImpact(intensity, withBoneCrack) {
    if (!canPlay('impact', 45)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.6, 0.15, 1.2);

    var bodyOsc = ctx.createOscillator();
    var bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(110 + power * 55, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(34, now + 0.11);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.32 * power, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.15);

    if (noiseBuffer) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuffer;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520 + power * 680, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.2 * power, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(out);
      n.start(now);
      n.stop(now + 0.08);
    }

    if (withBoneCrack) {
      playBoneCrack(power);
    }
  }

  function playBoneCrack(intensity) {
    if (!canPlay('boneCrack', 70)) return;
    var out = getOutputNode();
    if (!out || !noiseBuffer) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.75, 0.2, 1.15);

    var snaps = [
      { delay: 0, freq: 1850, dur: 0.026, vol: 0.34 * power },
      { delay: 0.022, freq: 3350, dur: 0.032, vol: 0.3 * power }
    ];

    for (var i = 0; i < snaps.length; i++) {
      var s = snaps[i];
      var t0 = now + s.delay;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(s.freq, t0);
      bp.Q.setValueAtTime(3.2, t0);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(s.vol, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + s.dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t0, Math.random() * 0.4, s.dur + 0.01);
    }
  }

  // ---------- 5. 金属哐当 ----------
  function playMetalClang(intensity) {
    if (!canPlay('metal', 55)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.7, 0.15, 1.2);
    var baseFreq = 260 + Math.random() * 90;
    var ratios = [1, 1.41, 2.13, 2.89];

    for (var i = 0; i < ratios.length; i++) {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq * ratios[i], now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratios[i] * 0.94, now + 0.36);

      var decay = 0.22 + (3 - i) * 0.07;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime((0.11 / (i + 1)) * power, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, now + decay);

      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + decay + 0.02);
    }

    if (noiseBuffer) {
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.Q.setValueAtTime(2.5, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18 * power, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  // ---------- 6. 玻璃脆裂 ----------
  function playGlassShatter(intensity) {
    // 缩短冷却防止高速连穿多块玻璃时吞音
    if (!canPlay('glass', 35)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.9, 0.25, 1.35);

    if (noiseBuffer) {
      // 1) 瞬态高频爆裂尖峰：第一时间穿透低频撞击闷响
      var crackSrc = ctx.createBufferSource();
      crackSrc.buffer = noiseBuffer;
      var crackBp = ctx.createBiquadFilter();
      crackBp.type = 'bandpass';
      crackBp.frequency.setValueAtTime(5200 + Math.random() * 900, now);
      crackBp.Q.setValueAtTime(1.4, now);
      var crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.001, now);
      crackGain.gain.linearRampToValueAtTime(0.42 * power, now + 0.002);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
      crackSrc.connect(crackBp);
      crackBp.connect(crackGain);
      crackGain.connect(out);
      crackSrc.start(now, Math.random() * 1.1, 0.085);

      // 2) 高频“哗啦”碎裂噪浪：高通+高频提亮，保证清脆透亮
      var washSrc = ctx.createBufferSource();
      washSrc.buffer = noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3400, now);
      var shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.setValueAtTime(5800, now);
      shelf.gain.setValueAtTime(5.5, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.38 * power, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.095 * power, now + 0.095);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
      washSrc.connect(hp);
      hp.connect(shelf);
      shelf.connect(ng);
      ng.connect(out);
      washSrc.start(now, Math.random() * 1.1, 0.33);
    }

    // 3) 密集清脆玻璃碎粒泛音（14 颗错落高频叮铃，前密后疏形成“哗啦”散落感）
    var shardCount = 14;
    for (var i = 0; i < shardCount; i++) {
      var isBurst = i < 6;
      var delay = isBurst
        ? i * 0.009 + Math.random() * 0.008
        : 0.052 + (i - 6) * 0.022 + Math.random() * 0.018;
      var t0 = now + delay;
      var baseFreq = isBurst
        ? (3400 + Math.random() * 4800)
        : (2900 + Math.random() * 5800);
      var dur = isBurst
        ? (0.068 + Math.random() * 0.048)
        : (0.082 + Math.random() * 0.072);
      var peak = (isBurst ? (0.145 + Math.random() * 0.075) : (0.095 + Math.random() * 0.055)) * power;

      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = (i % 3 === 0) ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (0.97 + Math.random() * 0.05), t0 + dur);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.015);

      // 前 5 颗主碎粒叠加非谐玻璃泛音，强化晶莹脆响
      if (i < 5) {
        var ot = ctx.createOscillator();
        var og = ctx.createGain();
        var otFreq = clamp(baseFreq * (1.58 + Math.random() * 0.42), 4500, 12500);
        var otDur = dur * 0.62;
        ot.type = 'sine';
        ot.frequency.setValueAtTime(otFreq, t0);
        og.gain.setValueAtTime(0.001, t0);
        og.gain.linearRampToValueAtTime(peak * 0.55, t0 + 0.0015);
        og.gain.exponentialRampToValueAtTime(0.001, t0 + otDur);
        ot.connect(og);
        og.connect(out);
        ot.start(t0);
        ot.stop(t0 + otDur + 0.012);
      }
    }
  }

  // ---------- 6.5 木板折断“咔嚓”（干脆中低频木质共振 + 干裂噪声） ----------
  function playWoodBreak(intensity) {
    if (!canPlay('wood', 40)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.9, 0.25, 1.3);

    // 1) 短促木质腔体共振（中低频实木“咚/梆”基频 + 空心木板二阶模态）
    var bodyBase = 175 + Math.random() * 48;
    var bodyOsc = ctx.createOscillator();
    var bodyFilter = ctx.createBiquadFilter();
    var bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(bodyBase * 1.25, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(bodyBase * 0.58, now + 0.068);
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(340, now);
    bodyFilter.Q.setValueAtTime(2.1, now);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.46 * power, now + 0.0025);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.082);
    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.09);

    var knockOsc = ctx.createOscillator();
    var knockGain = ctx.createGain();
    var knockFreq = 450 + Math.random() * 130;
    knockOsc.type = 'triangle';
    knockOsc.frequency.setValueAtTime(knockFreq, now);
    knockOsc.frequency.exponentialRampToValueAtTime(knockFreq * 0.62, now + 0.044);
    knockGain.gain.setValueAtTime(0.001, now);
    knockGain.gain.linearRampToValueAtTime(0.24 * power, now + 0.002);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    knockOsc.connect(knockGain);
    knockGain.connect(out);
    knockOsc.start(now);
    knockOsc.stop(now + 0.056);

    // 2) 两段式干裂折断噪声（“咔-嚓”纤维撕裂感，聚焦 700~1900Hz 避开玻璃高频段）
    if (noiseBuffer) {
      var cracks = [
        { delay: 0, freq: 880 + Math.random() * 200, q: 1.7, dur: 0.046, vol: 0.44 * power },
        { delay: 0.018 + Math.random() * 0.012, freq: 1380 + Math.random() * 340, q: 2.1, dur: 0.056, vol: 0.36 * power },
        { delay: 0.044 + Math.random() * 0.016, freq: 1020 + Math.random() * 280, q: 2.6, dur: 0.036, vol: 0.22 * power }
      ];

      for (var i = 0; i < cracks.length; i++) {
        var c = cracks[i];
        var t0 = now + c.delay;
        var src = ctx.createBufferSource();
        src.buffer = noiseBuffer;

        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(c.freq, t0);
        bp.Q.setValueAtTime(c.q, t0);

        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2400, t0);

        var g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(c.vol, t0 + 0.0018);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + c.dur);

        src.connect(bp);
        bp.connect(lp);
        lp.connect(g);
        g.connect(out);
        src.start(t0, Math.random() * 1.1, c.dur + 0.015);
      }
    }

    // 3) 零星木块弹跳短促闷敲（低中频，与玻璃高音叮铃形成鲜明对比）
    var chipCount = 3;
    for (var j = 0; j < chipCount; j++) {
      var chipT = now + 0.048 + j * 0.028 + Math.random() * 0.015;
      var chipOsc = ctx.createOscillator();
      var chipGain = ctx.createGain();
      var chipFreq = 310 + Math.random() * 240;
      chipOsc.type = 'sine';
      chipOsc.frequency.setValueAtTime(chipFreq, chipT);
      chipOsc.frequency.exponentialRampToValueAtTime(chipFreq * 0.72, chipT + 0.026);
      chipGain.gain.setValueAtTime(0.001, chipT);
      chipGain.gain.linearRampToValueAtTime((0.12 - j * 0.025) * power, chipT + 0.0015);
      chipGain.gain.exponentialRampToValueAtTime(0.001, chipT + 0.03);
      chipOsc.connect(chipGain);
      chipGain.connect(out);
      chipOsc.start(chipT);
      chipOsc.stop(chipT + 0.036);
    }
  }

  // ---------- 7. 油桶滚落闷响 ----------
  function playBarrelRoll(intensity) {
    if (!canPlay('barrelRoll', 95)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.6, 0.15, 1.1);

    var osc = ctx.createOscillator();
    var filter = ctx.createBiquadFilter();
    var g = ctx.createGain();

    osc.type = 'triangle';
    var base = 92 + Math.random() * 34;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.17);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(160, now);
    filter.Q.setValueAtTime(3.6, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26 * power, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.22);

    if (noiseBuffer) {
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(220, now);
      bp.Q.setValueAtTime(2.2, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14 * power, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(now);
      src.stop(now + 0.16);
    }
  }

  // ---------- 8. 摩托/气罐大爆炸轰鸣 ----------
  function playExplosion(intensity) {
    if (!canPlay('explosion', 120)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 1.0, 0.35, 1.3);

    var sub = ctx.createOscillator();
    var subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.65);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.56 * power, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.82);

    if (noiseBuffer) {
      var boom = ctx.createBufferSource();
      boom.buffer = noiseBuffer;

      var shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(36);

      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);
      lp.frequency.exponentialRampToValueAtTime(115, now + 1.05);
      lp.Q.setValueAtTime(1.4, now);

      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.46 * power, now + 0.018);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

      boom.connect(shaper);
      shaper.connect(lp);
      lp.connect(ng);
      ng.connect(out);
      boom.start(now);
      boom.stop(now + 1.2);
    }

    playMetalClang(0.65 * power);
  }

  // ---------- 蹦床弹性反馈（轻快上滑正弦波 + 轻微金属弹簧余震） ----------
  function playTrampolineBounce(intensity) {
    if (!canPlay('trampolineBounce', 75)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.75, 0.25, 1.2);

    // 1. 轻快有弹性的频率上滑正弦波
    var mainOsc = ctx.createOscillator();
    var mainGain = ctx.createGain();
    mainOsc.type = 'sine';
    var startFreq = 142 + power * 36;
    var peakFreq = 350 + power * 175;
    var tailFreq = 255 + power * 90;
    mainOsc.frequency.setValueAtTime(startFreq, now);
    mainOsc.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.085);
    mainOsc.frequency.exponentialRampToValueAtTime(tailFreq, now + 0.25);

    mainGain.gain.setValueAtTime(0.001, now);
    mainGain.gain.linearRampToValueAtTime(0.24 * power, now + 0.008);
    mainGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    mainOsc.connect(mainGain);
    mainGain.connect(out);
    mainOsc.start(now);
    mainOsc.stop(now + 0.29);

    // 2. 轻微金属弹簧余震（高频三角波 + 快速颤音 LFO）
    var springOsc = ctx.createOscillator();
    var springLfo = ctx.createOscillator();
    var springLfoGain = ctx.createGain();
    var springFilter = ctx.createBiquadFilter();
    var springGain = ctx.createGain();

    springOsc.type = 'triangle';
    springOsc.frequency.setValueAtTime(520 + power * 135, now);
    springOsc.frequency.exponentialRampToValueAtTime(640 + power * 170, now + 0.16);
    springOsc.frequency.exponentialRampToValueAtTime(480 + power * 110, now + 0.30);

    springLfo.type = 'sine';
    springLfo.frequency.setValueAtTime(26, now);
    springLfoGain.gain.setValueAtTime(24 + power * 14, now);

    springFilter.type = 'highpass';
    springFilter.frequency.setValueAtTime(580, now);
    springFilter.Q.setValueAtTime(1.6, now);

    springGain.gain.setValueAtTime(0.001, now);
    springGain.gain.linearRampToValueAtTime(0.075 * power, now + 0.012);
    springGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    springLfo.connect(springLfoGain);
    springLfoGain.connect(springOsc.frequency);
    springOsc.connect(springFilter);
    springFilter.connect(springGain);
    springGain.connect(out);

    springOsc.start(now);
    springLfo.start(now);
    springOsc.stop(now + 0.32);
    springLfo.stop(now + 0.32);
  }

  // ---------- 辅助反馈：尖锐物暴击 / 连击提示 / 拍立得快门 / 按钮 ----------
  function playSharpCrit(intensity) {
    if (!canPlay('sharpCrit', 75)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var power = clamp(Number(intensity) || 0.9, 0.3, 1.1);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22 * power, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);

    playBoneCrack(power);
  }

  function playComboTick(comboLevel) {
    if (!canPlay('comboTick', 60)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var lv = clamp(Number(comboLevel) || 2, 1, 8);
    var freq = 380 + lv * 82;

    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.065);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playCameraShutter() {
    if (!canPlay('shutter', 180)) return;
    var out = getOutputNode();
    if (!out || !noiseBuffer) return;

    var now = ctx.currentTime;
    var clicks = [0, 0.048];
    for (var i = 0; i < clicks.length; i++) {
      var t0 = now + clicks[i];
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 2800 : 1900, t0);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.024);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t0, 0.1, 0.03);
    }
  }

  function playClick() {
    if (!canPlay('click', 45)) return;
    var out = getOutputNode();
    if (!out) return;

    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.03);

    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  function stopAllLoops() {
    stopEngine();
    stopCharge();
  }

  // 页面切到后台时自动挂起音频
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.visibilityState === 'hidden') {
        stopAllLoops();
        if (ctx.state === 'running') {
          try {
            ctx.suspend();
          } catch (e) {
            // noop
          }
        }
      } else if (!muted && ctx.state === 'suspended') {
        try {
          ctx.resume();
        } catch (e) {
          // noop
        }
      }
    });
  }

  global.TCAudio = {
    unlock: unlock,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted,

    startEngine: startEngine,
    updateEngine: updateEngine,
    stopEngine: stopEngine,

    startCharge: startCharge,
    updateCharge: updateCharge,
    stopCharge: stopCharge,
    resetChargeTick: resetChargeTick,
    playChargeTick: playChargeTick,
    playOverloadBeep: playOverloadBeep,

    playEject: playEject,
    playImpact: playImpact,
    playBoneCrack: playBoneCrack,
    playMetalClang: playMetalClang,
    playGlassShatter: playGlassShatter,
    playWoodBreak: playWoodBreak,
    playBarrelRoll: playBarrelRoll,
    playExplosion: playExplosion,
    playTrampolineBounce: playTrampolineBounce,

    playSharpCrit: playSharpCrit,
    playComboTick: playComboTick,
    playCameraShutter: playCameraShutter,
    playClick: playClick,
    stopAllLoops: stopAllLoops
  };
})(window);
