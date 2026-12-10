(function (global) {
  'use strict';

  /**
   * 奶蛙真实大笑音频控制器（复用全站 finale-laugh.mp3）
   * 挂载到全局 window.NaiwaLaughAudio，并同步暴露到 window.NaiwaMario.LaughAudio
   * - 纯原生 JS（无 ES Module）
   * - 支持移动端首次交互安全解锁
   * - 支持 currentTime = 0 安全重播，吞掉自动播放/静音报错
   * - 自动尊重游戏静音状态（NaiwaMario.Audio.muted）
   */

  var AUDIO_SRC = './assets/finale-laugh.mp3';
  var DEFAULT_VOLUME = 0.88;

  var audioEl = null;
  var unlocked = false;
  var isUnlocking = false;
  var localMuted = false;
  var playToken = 0;
  var stopTimer = null;
  var activeEndedHandler = null;
  var gestureBound = false;
  var muteHooksBound = false;

  function clamp(val, min, max) {
    if (typeof val !== 'number' || isNaN(val)) return min;
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function clearStopTimer() {
    if (stopTimer !== null) {
      global.clearTimeout(stopTimer);
      stopTimer = null;
    }
  }

  function isGameMuted() {
    if (localMuted) return true;
    var nm = global.NaiwaMario;
    if (nm && nm.Audio && nm.Audio.muted) return true;
    return false;
  }

  function ensureAudioElement() {
    if (audioEl) return audioEl;
    if (typeof global.Audio !== 'function' && typeof document === 'undefined') {
      return null;
    }
    try {
      var el = typeof global.Audio === 'function'
        ? new global.Audio()
        : document.createElement('audio');
      el.preload = 'auto';
      el.loop = false;
      el.playsInline = true;
      if (typeof el.setAttribute === 'function') {
        el.setAttribute('playsinline', 'true');
        el.setAttribute('webkit-playsinline', 'true');
      }
      el.src = AUDIO_SRC;
      el.addEventListener('ended', function () {
        clearStopTimer();
        var cb = activeEndedHandler;
        activeEndedHandler = null;
        if (typeof cb === 'function') {
          try { cb(); } catch (e) {}
        }
      });
      audioEl = el;
      return audioEl;
    } catch (err) {
      return null;
    }
  }

  function safeResetTime(el, targetSec) {
    if (!el) return;
    var sec = typeof targetSec === 'number' && !isNaN(targetSec) && targetSec >= 0 ? targetSec : 0;
    try {
      if (el.readyState > 0 || sec === 0) {
        el.currentTime = sec;
      }
    } catch (err) {
      // Safari / 未就绪媒体设置 currentTime 可能抛 InvalidStateError，安全忽略
    }
  }

  function isPlaying() {
    return !!(audioEl && !isUnlocking && !audioEl.paused && !audioEl.ended);
  }

  /**
   * 移动端首次点击安全解锁：静音触发一次 play -> 立即 pause + 归零
   * 若正在正式播放中，不打断当前大笑
   */
  function unlock() {
    var el = ensureAudioElement();
    if (!el) return false;
    if (unlocked) return true;
    if (!isUnlocking && !el.paused && !el.ended) {
      unlocked = true;
      return true;
    }

    var token = playToken;
    var prevMuted = el.muted;
    var prevVol = el.volume;
    isUnlocking = true;

    try {
      el.muted = true;
      el.volume = 0;
      var p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          isUnlocking = false;
          unlocked = true;
          if (playToken !== token) return;
          try { el.pause(); } catch (e1) {}
          safeResetTime(el, 0);
          el.muted = isGameMuted();
          el.volume = clamp(prevVol || DEFAULT_VOLUME, 0, 1);
        }).catch(function () {
          isUnlocking = false;
          if (playToken !== token) return;
          el.muted = prevMuted;
          el.volume = clamp(prevVol || DEFAULT_VOLUME, 0, 1);
        });
      } else {
        isUnlocking = false;
        unlocked = true;
        if (playToken === token) {
          try { el.pause(); } catch (e2) {}
          safeResetTime(el, 0);
          el.muted = isGameMuted();
          el.volume = clamp(prevVol || DEFAULT_VOLUME, 0, 1);
        }
      }
      return true;
    } catch (err) {
      isUnlocking = false;
      try {
        el.muted = prevMuted;
        el.volume = clamp(prevVol || DEFAULT_VOLUME, 0, 1);
      } catch (e3) {}
      return false;
    }
  }

  /**
   * 播放奶蛙真实大笑音频
   * @param {Object} [opts]
   * @param {number} [opts.volume=0.88] 音量 0~1
   * @param {boolean} [opts.loop=false] 是否循环
   * @param {number} [opts.rate=1.0] 播放倍速（兼容 opts.playbackRate）
   * @param {boolean} [opts.keepIfPlaying=false] 若正在播放是否保持不打断
   * @param {boolean} [opts.restart=true] 是否从头重播
   * @param {number} [opts.startAt=0] 起始秒数（兼容 opts.offset）
   * @param {number} [opts.duration] 最长播放秒数（兼容 opts.maxDuration）
   * @param {Function} [opts.onEnded] 自然结束回调
   */
  function play(opts) {
    opts = opts || {};

    if (isGameMuted()) {
      stop();
      return false;
    }

    var el = ensureAudioElement();
    if (!el) return false;

    var vol = opts.volume !== undefined ? clamp(opts.volume, 0, 1) : DEFAULT_VOLUME;
    var shouldLoop = !!opts.loop;
    var rateRaw = opts.rate !== undefined ? opts.rate : opts.playbackRate;
    var rate = rateRaw !== undefined ? clamp(rateRaw, 0.5, 2.0) : 1.0;
    var startSec = opts.startAt !== undefined
      ? opts.startAt
      : (opts.offset !== undefined ? opts.offset : 0);
    var maxDur = opts.duration !== undefined
      ? opts.duration
      : opts.maxDuration;

    if (opts.keepIfPlaying && isPlaying()) {
      el.muted = false;
      el.volume = vol;
      el.loop = shouldLoop;
      try { el.playbackRate = rate; } catch (e0) {}
      return true;
    }

    playToken += 1;
    var token = playToken;
    isUnlocking = false;
    clearStopTimer();
    activeEndedHandler = typeof opts.onEnded === 'function' ? opts.onEnded : null;

    var shouldRestart = opts.restart !== false;
    if (shouldRestart) {
      safeResetTime(el, startSec);
    }

    el.muted = false;
    el.volume = vol;
    el.loop = shouldLoop;
    try { el.playbackRate = rate; } catch (e1) {}

    if (typeof maxDur === 'number' && !isNaN(maxDur) && maxDur > 0) {
      stopTimer = global.setTimeout(function () {
        if (playToken === token) {
          stop();
        }
      }, Math.round(maxDur * 1000));
    }

    try {
      var p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          unlocked = true;
          if (playToken !== token || isGameMuted()) {
            if (isGameMuted()) stop();
          }
        }).catch(function () {
          // 吞掉浏览器自动播放策略拦截或重播中断导致的 AbortError/NotAllowedError
        });
      } else {
        unlocked = true;
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * 立即停止大笑并安全重置播放进度
   */
  function stop() {
    playToken += 1;
    isUnlocking = false;
    clearStopTimer();
    activeEndedHandler = null;
    if (!audioEl) return;
    try {
      audioEl.loop = false;
      audioEl.pause();
    } catch (err) {}
    safeResetTime(audioEl, 0);
  }

  function setMuted(muted) {
    localMuted = !!muted;
    if (isGameMuted()) {
      stop();
    }
    if (audioEl) {
      audioEl.muted = isGameMuted();
    }
    return isGameMuted();
  }

  function bindAutoUnlock() {
    if (gestureBound || typeof document === 'undefined') return;
    gestureBound = true;

    var onFirstGesture = function () {
      unlock();
      if (unlocked) {
        document.removeEventListener('pointerdown', onFirstGesture, true);
        document.removeEventListener('touchstart', onFirstGesture, true);
        document.removeEventListener('keydown', onFirstGesture, true);
      }
    };

    document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    document.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  }

  function bindMuteAndLifecycleSync() {
    if (muteHooksBound || typeof document === 'undefined') return;
    muteHooksBound = true;

    var syncMuteDeferred = function () {
      global.setTimeout(function () {
        if (isGameMuted()) {
          stop();
        }
      }, 0);
    };

    var bindMuteBtn = function () {
      var btn = document.getElementById('btnMute');
      if (btn) {
        btn.addEventListener('click', syncMuteDeferred, { passive: true });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindMuteBtn, { once: true });
    } else {
      bindMuteBtn();
    }

    global.addEventListener('keydown', function (e) {
      if (e && e.code === 'KeyM') {
        syncMuteDeferred();
      }
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && isPlaying()) {
        stop();
      }
    });

    global.addEventListener('pagehide', function () {
      stop();
    });
  }

  bindAutoUnlock();
  bindMuteAndLifecycleSync();

  var api = {
    src: AUDIO_SRC,
    unlock: unlock,
    play: play,
    stop: stop,
    isPlaying: isPlaying,
    isMuted: isGameMuted,
    setMuted: setMuted
  };

  global.NaiwaLaughAudio = api;
  global.NaiwaMario = global.NaiwaMario || {};
  global.NaiwaMario.LaughAudio = api;
})(window);
