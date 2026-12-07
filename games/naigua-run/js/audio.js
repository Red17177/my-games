(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});

  // 轻快甜点风 Web Audio API 合成音效引擎（零外部音频文件依赖）
  function AudioEngine() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;
    this.suspended = false;

    this.easterLaughAudio = null;
    this.easterLaughUnlocked = false;
    this.easterLaughFailed = false;
    this.easterLaughWanted = false;
    this._fallbackLaughTimer = 0;

    // 连击音阶与节流时间戳（防止高频事件炸耳）
    this._lastGlideAt = 0;
    this._lastPearlAt = 0;
    this._pearlCombo = 0;
    this._lastWarningAt = 0;
    this._lastJoinAt = 0;

    this._bindAutoUnlock();
  }

  // 绑定首次点击 / 触屏 / 按键自动解锁 AudioContext（兼容 iOS / Android / 桌面浏览器）
  AudioEngine.prototype._bindAutoUnlock = function () {
    if (!global.addEventListener) return;
    var self = this;
    var events = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];

    var onFirstGesture = function () {
      self.unlock();
      if (self.unlocked) {
        for (var i = 0; i < events.length; i++) {
          global.removeEventListener(events[i], onFirstGesture, true);
        }
      }
    };

    for (var i = 0; i < events.length; i++) {
      global.addEventListener(events[i], onFirstGesture, true);
    }
  };

  AudioEngine.prototype._createNoiseBuffer = function (ctx, seconds) {
    var rate = ctx.sampleRate || 44100;
    var len = Math.max(1, Math.floor(rate * seconds));
    var buf = ctx.createBuffer(1, len, rate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  };

  // 确保并解锁音频上下文（建议在开始按钮、任意触屏/点击时顺手调用）
  AudioEngine.prototype.unlock = function () {
    this.unlockEasterLaugh();
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.36;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this._createNoiseBuffer(this.ctx, 0.8);
      } catch (e) {
        return null;
      }
    }

    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        this.ctx.resume().catch(function () {});
      } catch (e2) {
        // 忽略旧浏览器同步异常
      }
    }

    // 播放极短静音缓冲，确保 iOS Safari 首次交互彻底唤醒音频管线
    if (!this.unlocked && this.ctx) {
      try {
        var silentBuf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
        var src = this.ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(this.master);
        src.start(0);
        this.unlocked = true;
      } catch (e3) {
        this.unlocked = this.ctx.state === 'running';
      }
    }

    this.unlockEasterLaugh();
    return this.ctx;
  };

  AudioEngine.prototype._ensureEasterLaughAudio = function () {
    if (this.easterLaughAudio || this.easterLaughFailed || typeof global.Audio !== 'function') {
      return this.easterLaughAudio;
    }
    var self = this;
    try {
      var el = new global.Audio('../laughing-naiwa/assets/finale-laugh.mp3');
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.62;
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('error', function () { self.easterLaughFailed = true; });
      }
      this.easterLaughAudio = el;
    } catch (e) {
      this.easterLaughFailed = true;
    }
    return this.easterLaughAudio;
  };

  AudioEngine.prototype.unlockEasterLaugh = function () {
    var el = this._ensureEasterLaughAudio();
    if (!el || this.easterLaughUnlocked) return;
    this.easterLaughUnlocked = true;
    var self = this;
    try {
      var p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          if (!self.easterLaughWanted || self.muted || self.suspended) {
            el.pause();
            try { el.currentTime = 0; } catch (e) {}
          }
        }).catch(function () {});
      } else if (!this.easterLaughWanted || this.muted || this.suspended) {
        el.pause();
        try { el.currentTime = 0; } catch (e2) {}
      }
    } catch (e3) {}
  };

  AudioEngine.prototype._stopEasterLaughAudio = function () {
    if (this._fallbackLaughTimer) {
      clearInterval(this._fallbackLaughTimer);
      this._fallbackLaughTimer = 0;
    }
    if (!this.easterLaughAudio) return;
    try {
      this.easterLaughAudio.pause();
      this.easterLaughAudio.currentTime = 0;
    } catch (e) {}
  };

  AudioEngine.prototype._startFallbackLaughLoop = function () {
    if (this._fallbackLaughTimer || this.muted || this.suspended) return;
    var self = this;
    var beat = function () {
      if (!self.easterLaughWanted || self.muted || self.suspended) return;
      self._tone('triangle', 390, 580, 0, 0.09, 0.16);
      self._tone('sine', 430, 640, 0.13, 0.09, 0.14);
    };
    beat();
    this._fallbackLaughTimer = setInterval(beat, 320);
  };

  AudioEngine.prototype.setEasterRunnerLaugh = function (active) {
    var next = !!active;
    var alreadyPlaying = next
      ? ((this.easterLaughAudio && !this.easterLaughAudio.paused) || !!this._fallbackLaughTimer)
      : (!this.easterLaughAudio || this.easterLaughAudio.paused) && !this._fallbackLaughTimer;
    if (next === this.easterLaughWanted && alreadyPlaying) return;

    this.easterLaughWanted = next;
    if (!this.easterLaughWanted || this.muted || this.suspended) {
      this._stopEasterLaughAudio();
      return;
    }

    var self = this;
    var el = this._ensureEasterLaughAudio();
    if (el && !this.easterLaughFailed) {
      try {
        el.volume = 0.62;
        if (el.paused) {
          var p = el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(function () { self._startFallbackLaughLoop(); });
          }
        }
      } catch (e) {
        this._startFallbackLaughLoop();
      }
    } else {
      this._startFallbackLaughLoop();
    }
  };

  AudioEngine.prototype.isEasterLaughActive = function () {
    if (!this.easterLaughWanted || this.muted || this.suspended) return false;
    return !!(this._fallbackLaughTimer || (this.easterLaughAudio && !this.easterLaughAudio.paused));
  };

  AudioEngine.prototype.suspend = function () {
    this.suspended = true;
    this._stopEasterLaughAudio();
    if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      this.ctx.suspend().catch(function () {});
    }
  };

  AudioEngine.prototype.resume = function () {
    this.suspended = false;
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(function () {});
    }
    if (this.easterLaughWanted && !this.muted) {
      this.setEasterRunnerLaugh(true);
    }
  };

  AudioEngine.prototype.ensure = function () {
    if (this.muted) return null;
    return this.unlock();
  };

  AudioEngine.prototype.isMuted = function () {
    return this.muted;
  };

  AudioEngine.prototype.setMuted = function (flag) {
    this.muted = !!flag;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime);
    }
    if (this.muted) {
      this._stopEasterLaughAudio();
    } else if (this.easterLaughWanted && !this.suspended) {
      this.setEasterRunnerLaugh(true);
    }
    return this.muted;
  };

  AudioEngine.prototype.toggleMute = function () {
    return this.setMuted(!this.muted);
  };

  // 基础单音合成器（带柔和起音与指数衰减，消除爆音）
  AudioEngine.prototype._tone = function (type, fStart, fEnd, delaySec, durationSec, volume) {
    var ctx = this.ensure();
    if (!ctx) return;

    var t0 = ctx.currentTime + (delaySec || 0);
    var dur = Math.max(0.03, durationSec || 0.12);
    var vol = Math.max(0.001, volume || 0.22);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(24, fStart), t0);
    if (fEnd && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t0 + dur);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.014, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  // 带滤波噪声合成器（用于气流滑翔、推翻载具碰撞、牛奶瀑布）
  AudioEngine.prototype._noise = function (filterType, freqStart, freqEnd, delaySec, durationSec, volume, qVal) {
    var ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;

    var t0 = ctx.currentTime + (delaySec || 0);
    var dur = Math.max(0.04, durationSec || 0.16);
    var vol = Math.max(0.001, volume || 0.18);

    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    var filter = ctx.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(Math.max(40, freqStart || 800), t0);
    if (freqEnd && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    if (qVal != null) filter.Q.value = qVal;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  };

  // 1. 跳跃音效：轻快 Q 弹“啵咻~”
  AudioEngine.prototype.playJump = function (pitchScale) {
    var s = pitchScale || 1.0;
    this._tone('triangle', 270 * s, 640 * s, 0, 0.13, 0.26);
    this._tone('sine', 420 * s, 820 * s, 0.015, 0.1, 0.16);
  };

  // 1b. 荷叶忍者空中二段跳：更清脆的翻腾音
  AudioEngine.prototype.playDoubleJump = function () {
    this._tone('sine', 460, 960, 0, 0.11, 0.24);
    this._tone('triangle', 680, 1240, 0.035, 0.11, 0.18);
  };

  // 2. 长按滑翔 / 气球上升音效：轻柔上扬风声与泡泡颤音（内置 160ms 节流）
  AudioEngine.prototype.playGlide = function (mode) {
    var ctx = this.ensure();
    if (!ctx) return;
    var nowMs = Date.now();
    if (nowMs - this._lastGlideAt < 160) return;
    this._lastGlideAt = nowMs;

    if (mode === 'balloon') {
      // 气球充气上升轻飘感
      this._tone('sine', 420, 620, 0, 0.13, 0.11);
      this._noise('bandpass', 900, 1500, 0, 0.14, 0.06, 2.0);
    } else if (mode === 'dragon') {
      // 奶龙滑翔呼呼风声
      this._tone('triangle', 320, 480, 0, 0.15, 0.1);
      this._noise('bandpass', 620, 1280, 0, 0.17, 0.08, 1.5);
    } else {
      // 普通长按大跳微滑翔延展音
      this._tone('sine', 380, 560, 0, 0.12, 0.09);
      this._noise('highpass', 1200, 2200, 0, 0.11, 0.045, 0.8);
    }
  };

  // 3. 同化入队音效：欢快气泡连跳“啵咚叮！”，人数越多音色越喜庆
  AudioEngine.prototype.playJoin = function (swarmCount) {
    var nowMs = Date.now();
    if (nowMs - this._lastJoinAt < 55) return;
    this._lastJoinAt = nowMs;

    var boost = 1 + Math.min(14, Math.max(0, (swarmCount || 1) - 1)) * 0.018;
    this._tone('sine', 360 * boost, 540 * boost, 0, 0.085, 0.22);
    this._tone('triangle', 540 * boost, 810 * boost, 0.055, 0.11, 0.22);
    this._tone('sine', 810 * boost, 1080 * boost, 0.11, 0.12, 0.16);
  };

  // 4. 吃珍珠 / 奶糖音效：清脆糖果叮咚，连续收集自动五声音阶微升
  AudioEngine.prototype.playPearl = function (customCombo) {
    var nowMs = Date.now();
    if (customCombo != null) {
      this._pearlCombo = customCombo;
    } else if (nowMs - this._lastPearlAt < 420) {
      this._pearlCombo = Math.min(10, this._pearlCombo + 1);
    } else {
      this._pearlCombo = 0;
    }
    this._lastPearlAt = nowMs;

    // 欢快大调五声音阶倍率
    var pentatonic = [1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.245, 2.52, 2.997, 3.364, 3.56];
    var mult = pentatonic[this._pearlCombo % pentatonic.length];
    var base = 660 * mult;

    this._tone('sine', base, base * 1.12, 0, 0.075, 0.17);
    this._tone('triangle', base * 1.5, base * 1.55, 0.045, 0.11, 0.13);
  };

  // 5. 推翻载具音效：厚实 Q 弹撞击 + 胜利爽快和弦（随载具等级更有气势）
  AudioEngine.prototype.playFlipVehicle = function (tier) {
    var lv = Math.max(1, Math.min(5, tier || 1));
    var pitch = 1 + (lv - 1) * 0.06;

    // 碰撞弹飞低频重击
    this._tone('sawtooth', 175 * pitch, 68, 0, 0.18, 0.26);
    this._noise('bandpass', 950, 260, 0, 0.22, 0.28, 1.1);

    // 爽快解救小号式上行和弦
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      this._tone('triangle', notes[i] * pitch, notes[i] * pitch * 1.02, 0.04 + i * 0.045, 0.15, 0.18);
    }
  };

  // 6. 吃到魔法奶茶变身箱音效：彩虹魔力闪亮琶音
  AudioEngine.prototype.playTransform = function (transformId) {
    var melody = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    if (transformId === 'giant') {
      // 巨无霸额外叠一层浑厚低音宣告
      this._tone('sawtooth', 130.81, 261.63, 0, 0.32, 0.24);
    } else if (transformId === 'tsunami') {
      // 牛奶海啸叠一层清甜浪花声
      this._noise('bandpass', 420, 1800, 0.02, 0.36, 0.2, 1.2);
    }

    for (var i = 0; i < melody.length; i++) {
      var f = melody[i];
      this._tone('triangle', f, f * 1.015, i * 0.045, 0.16, 0.2);
      this._tone('sine', f * 2, f * 2, i * 0.045 + 0.01, 0.1, 0.08);
    }
  };

  // 7. 俯冲大白鹅预警警报：清脆急促双“滴滴！”提示
  AudioEngine.prototype.playWarning = function () {
    var nowMs = Date.now();
    if (nowMs - this._lastWarningAt < 260) return;
    this._lastWarningAt = nowMs;

    this._tone('square', 1046.5, 1174.66, 0, 0.075, 0.14);
    this._tone('square', 1046.5, 1318.51, 0.11, 0.09, 0.16);
  };

  // 8. 队员撞到陷阱 / 掉坑：短促卡通“啵噗”掉队音
  AudioEngine.prototype.playLoseMember = function () {
    this._tone('triangle', 340, 150, 0, 0.13, 0.22);
    this._tone('sine', 220, 110, 0.03, 0.11, 0.14);
  };

  // 9. 变身状态碾碎/斩碎陷阱：爽快脆裂音
  AudioEngine.prototype.playCrushTrap = function () {
    this._tone('triangle', 260, 520, 0, 0.09, 0.2);
    this._noise('bandpass', 1400, 480, 0, 0.12, 0.2, 1.3);
  };

  // 10. 800m 牛奶瀑布切换主题转场音
  AudioEngine.prototype.playWaterfall = function () {
    this._noise('lowpass', 520, 2200, 0, 0.52, 0.22, 0.9);
    var chord = [392.0, 523.25, 659.25, 783.99];
    for (var i = 0; i < chord.length; i++) {
      this._tone('sine', chord[i], chord[i] * 1.03, 0.06 + i * 0.05, 0.28, 0.13);
    }
  };

  // 11. 游戏结束音效：轻快搞怪“哇哦~累趴啦”下行小调
  AudioEngine.prototype.playGameOver = function () {
    var notes = [
      { f: 523.25, end: 493.88, t: 0.0, d: 0.14 },
      { f: 440.0, end: 415.3, t: 0.15, d: 0.14 },
      { f: 392.0, end: 349.23, t: 0.30, d: 0.16 },
      { f: 329.63, end: 246.94, t: 0.48, d: 0.36 }
    ];
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      this._tone('triangle', n.f, n.end, n.t, n.d, 0.24);
      this._tone('sine', n.f * 0.5, n.end * 0.5, n.t, n.d, 0.12);
    }
  };

  NR.Audio = new AudioEngine();
})(window);
