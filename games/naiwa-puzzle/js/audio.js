(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};
  var Cfg = NP.Config;

  var AudioMod = {
    ctx: null,
    muted: false,
    laughAudio: null,
    unlocked: false
  };

  try {
    AudioMod.muted = global.localStorage && global.localStorage.getItem(Cfg.MUTE_KEY) === '1';
  } catch (e) {
    AudioMod.muted = false;
  }

  function ensureCtx() {
    if (!AudioMod.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (AC) {
        try {
          AudioMod.ctx = new AC();
        } catch (e) {
          AudioMod.ctx = null;
        }
      }
    }
    if (AudioMod.ctx && AudioMod.ctx.state === 'suspended') {
      try {
        AudioMod.ctx.resume();
      } catch (e) {}
    }
    return AudioMod.ctx;
  }

  function ensureLaughAudio() {
    if (!AudioMod.laughAudio && typeof global.Audio === 'function') {
      try {
        var a = new global.Audio(Cfg.FINALE_LAUGH_URL);
        a.preload = 'auto';
        a.volume = 0.92;
        AudioMod.laughAudio = a;
      } catch (e) {
        AudioMod.laughAudio = null;
      }
    }
    return AudioMod.laughAudio;
  }

  AudioMod.unlock = function () {
    ensureCtx();
    var la = ensureLaughAudio();
    if (!this.unlocked && la) {
      this.unlocked = true;
      try {
        // 静音预载一次以通过移动端音频自动播放策略
        var prevMuted = la.muted;
        la.muted = true;
        var p = la.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            la.pause();
            la.currentTime = 0;
            la.muted = prevMuted;
          }).catch(function () {
            la.muted = prevMuted;
          });
        } else {
          la.pause();
          la.currentTime = 0;
          la.muted = prevMuted;
        }
      } catch (e) {}
    }
  };

  AudioMod.setMuted = function (val) {
    this.muted = !!val;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(Cfg.MUTE_KEY, this.muted ? '1' : '0');
      }
    } catch (e) {}
    if (this.muted && this.laughAudio) {
      try {
        this.laughAudio.pause();
        this.laughAudio.currentTime = 0;
      } catch (e) {}
    }
  };

  AudioMod.toggleMute = function () {
    this.setMuted(!this.muted);
    return this.muted;
  };

  AudioMod.stopLaugh = function () {
    if (this.laughAudio) {
      try {
        this.laughAudio.pause();
        this.laughAudio.currentTime = 0;
      } catch (e) {}
    }
  };

  function playTone(freq, endFreq, duration, type, volume, delay) {
    if (AudioMod.muted) return;
    var ctx = ensureCtx();
    if (!ctx) return;

    var now = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.14, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  AudioMod.playGrab = function () {
    playTone(340, 520, 0.075, 'triangle', 0.13, 0);
  };

  AudioMod.playSnap = function (combo) {
    var step = Math.min(12, Math.max(0, (combo || 1) - 1));
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    var base = scale[step % scale.length];
    // 清脆咔哒 + 明亮双音
    playTone(210, 110, 0.045, 'square', 0.08, 0);
    playTone(base, base * 1.03, 0.14, 'triangle', 0.18, 0.01);
    playTone(base * 1.5, base * 1.52, 0.16, 'sine', 0.11, 0.04);
  };

  AudioMod.playComboBonus = function () {
    // 3 连击触发「微风缓速 +2.0s」清风三连和弦
    playTone(659.25, 659.25, 0.16, 'sine', 0.14, 0);
    playTone(880.0, 880.0, 0.18, 'sine', 0.15, 0.07);
    playTone(1318.51, 1396.91, 0.28, 'triangle', 0.16, 0.14);
  };

  AudioMod.playBounce = function () {
    playTone(250, 155, 0.12, 'sine', 0.13, 0);
    playTone(160, 210, 0.09, 'triangle', 0.07, 0.06);
  };

  AudioMod.playPeek = function () {
    playTone(740, 1080, 0.11, 'sine', 0.09, 0);
  };

  AudioMod.playTick = function (urgent) {
    playTone(urgent ? 920 : 680, urgent ? 760 : 620, 0.055, 'triangle', urgent ? 0.11 : 0.06, 0);
  };

  AudioMod.playUiClick = function () {
    playTone(460, 620, 0.06, 'sine', 0.09, 0);
  };

  AudioMod.playLevelClear = function () {
    if (this.muted) return;
    // 立即播放大笑奶蛙原声 ../laughing-naiwa/assets/finale-laugh.mp3
    var la = ensureLaughAudio();
    if (la) {
      try {
        la.muted = false;
        la.volume = 0.94;
        la.currentTime = 0;
        var p = la.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      } catch (e) {}
    }

    // 叠一层轻盈的胜利金光琶音衬托
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone(notes[i], notes[i] * 1.01, 0.24, 'triangle', 0.11, i * 0.075);
    }
  };

  AudioMod.playTimeUp = function () {
    playTone(392, 349.23, 0.18, 'sawtooth', 0.09, 0);
    playTone(349.23, 293.66, 0.20, 'sawtooth', 0.09, 0.18);
    playTone(293.66, 196.0, 0.36, 'triangle', 0.12, 0.36);
  };

  NP.Audio = AudioMod;
})(window);
