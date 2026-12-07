(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  function SoundEngine() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  SoundEngine.prototype.ensure = function () {
    if (this.muted) return null;
    if (!this.ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.34;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._makeNoise(1.0);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    return this.ctx;
  };

  SoundEngine.prototype._makeNoise = function (sec) {
    var rate = this.ctx.sampleRate;
    var len = Math.floor(rate * sec);
    var buf = this.ctx.createBuffer(1, len, rate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  };

  SoundEngine.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime);
    }
    return this.muted;
  };

  SoundEngine.prototype.suspend = function () {
    if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      this.ctx.suspend().catch(function () {});
    }
  };

  SoundEngine.prototype.resume = function () {
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(function () {});
    }
  };

  SoundEngine.prototype._bindCleanup = function (srcNode, nodes) {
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
  };

  SoundEngine.prototype._tone = function (type, fStart, fEnd, startOffset, duration, vol) {
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = ctx.currentTime + (startOffset || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(fStart, t0);
    if (fEnd && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.25, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    this._bindCleanup(osc, [gain]);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  };

  // 普通跳跃（清脆上扬）
  SoundEngine.prototype.playJump = function () {
    this._tone('triangle', 260, 620, 0, 0.14, 0.28);
    this._tone('sine', 420, 760, 0.02, 0.1, 0.14);
  };

  // 气泡水空中二段跳（啵啵水泡弹起感）
  SoundEngine.prototype.playBubbleJump = function () {
    this._tone('sine', 380, 940, 0, 0.12, 0.28);
    this._tone('sine', 640, 1280, 0.045, 0.1, 0.2);
  };

  // 魔性“Duang”肚皮弹跳（踩弹簧 / 踩怪反弹 / 落地 Q 弹）
  SoundEngine.prototype.playDuang = function (pitchScale) {
    var ctx = this.ensure();
    if (!ctx) return;
    var scale = pitchScale || 1.0;
    var now = ctx.currentTime;

    // 主体低中频弹性滑音 + LFO 颤音模拟“Duang~”
    var osc = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    var gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * scale, now);
    osc.frequency.exponentialRampToValueAtTime(420 * scale, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(215 * scale, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(310 * scale, now + 0.34);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);
    lfoGain.gain.setValueAtTime(42 * scale, now);
    lfoGain.gain.exponentialRampToValueAtTime(4, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(this.master);

    this._bindCleanup(osc, [gain]);
    this._bindCleanup(lfo, [lfoGain]);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.4);
    lfo.stop(now + 0.4);

    // 叠一层亮泛音增强肉嘟嘟的肚皮回弹质感
    this._tone('triangle', 290 * scale, 560 * scale, 0.01, 0.16, 0.16);
  };

  // 大肚冲撞呼啸声
  SoundEngine.prototype.playDash = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var now = ctx.currentTime;

    this._tone('sawtooth', 180, 390, 0, 0.11, 0.22);
    this._tone('triangle', 240, 120, 0.08, 0.14, 0.2);

    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(720, now);
    filter.frequency.exponentialRampToValueAtTime(1850, now + 0.16);
    filter.Q.value = 1.4;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    this._bindCleanup(src, [filter, g]);
    src.start(now);
    src.stop(now + 0.2);
  };

  // 顶砖块（闷响）
  SoundEngine.prototype.playBump = function () {
    this._tone('square', 170, 88, 0, 0.09, 0.22);
  };

  // 撞碎砖块（脆裂 + 低音冲击）
  SoundEngine.prototype.playBreakBrick = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var now = ctx.currentTime;

    this._tone('square', 220, 62, 0, 0.14, 0.26);
    this._tone('triangle', 340, 110, 0.03, 0.12, 0.2);

    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    this._bindCleanup(src, [filter, g]);
    src.start(now);
    src.stop(now + 0.25);
  };

  // 肚皮千斤坠砸地震地（超重低频轰鸣 + 弹性余波）
  SoundEngine.prototype.playSlam = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    var now = ctx.currentTime;

    // 重低音震地
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.36);
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    gain.connect(this.master);
    this._bindCleanup(osc, [gain]);
    osc.start(now);
    osc.stop(now + 0.44);

    // 碎石冲击噪声
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(150, now + 0.34);
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.5, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.master);
    this._bindCleanup(src, [filter, ng]);
    src.start(now);
    src.stop(now + 0.38);

    // 附带一点肚皮回弹余韵
    this._tone('sine', 95, 195, 0.06, 0.2, 0.22);
  };

  // 吃金币（经典双音叮咚）
  SoundEngine.prototype.playCoin = function () {
    this._tone('square', 987.77, 987.77, 0, 0.075, 0.16);
    this._tone('square', 1318.51, 1318.51, 0.07, 0.2, 0.18);
  };

  // 吃道具（能量奶瓶 / 气泡水 / 问号箱冒出）
  SoundEngine.prototype.playPowerup = function () {
    var notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      this._tone('triangle', notes[i], notes[i] * 1.01, i * 0.055, 0.14, 0.22);
    }
  };

  // 道具箱弹出提示音
  SoundEngine.prototype.playSprout = function () {
    var notes = [330, 440, 587.33];
    for (var i = 0; i < notes.length; i++) {
      this._tone('sine', notes[i], notes[i] * 1.05, i * 0.05, 0.11, 0.18);
    }
  };

  // 踩扁或撞飞敌人
  SoundEngine.prototype.playStomp = function () {
    this.playDuang(1.18);
    this._tone('square', 320, 620, 0.02, 0.09, 0.14);
  };

  // 存档点激活
  SoundEngine.prototype.playCheckpoint = function () {
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      this._tone('sine', notes[i], notes[i], i * 0.07, 0.18, 0.22);
    }
  };

  // 护盾抵挡 / 受伤
  SoundEngine.prototype.playHurt = function (shieldBlocked) {
    if (shieldBlocked) {
      this._tone('triangle', 520, 190, 0, 0.18, 0.28);
      this._tone('sine', 780, 320, 0.05, 0.2, 0.2);
      return;
    }
    this._tone('sawtooth', 360, 95, 0, 0.26, 0.28);
    this._tone('square', 220, 72, 0.1, 0.28, 0.22);
  };

  // 过关欢快旋律（马里奥风格明快小号和弦）
  SoundEngine.prototype.playStageClear = function () {
    var melody = [
      { f: 523.25, t: 0.0, d: 0.11 },
      { f: 659.25, t: 0.11, d: 0.11 },
      { f: 783.99, t: 0.22, d: 0.11 },
      { f: 1046.5, t: 0.34, d: 0.18 },
      { f: 880.0, t: 0.54, d: 0.12 },
      { f: 1046.5, t: 0.68, d: 0.42 }
    ];
    for (var i = 0; i < melody.length; i++) {
      var n = melody[i];
      this._tone('triangle', n.f, n.f, n.t, n.d, 0.24);
      this._tone('sine', n.f * 0.5, n.f * 0.5, n.t, n.d, 0.14);
    }
  };

  // 游戏结束下行旋律
  SoundEngine.prototype.playGameOver = function () {
    var notes = [
      { f: 440.0, t: 0.0, d: 0.16 },
      { f: 392.0, t: 0.18, d: 0.16 },
      { f: 349.23, t: 0.36, d: 0.18 },
      { f: 261.63, t: 0.56, d: 0.45 }
    ];
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      this._tone('triangle', n.f, n.f * 0.98, n.t, n.d, 0.24);
    }
  };

  NM.Audio = new SoundEngine();
})(window);
