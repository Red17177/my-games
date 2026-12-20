(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function createAudioSystem() {
    var ctx = null;
    var muted = false;
    var unlocked = false;
    var masterGain = null;
    var ambientGain = null;
    var windFilter = null;
    var currentZoneType = 'sheep';
    var nextAmbientEvent = 3.5;

    function ensureContext() {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
          masterGain = ctx.createGain();
          masterGain.gain.value = muted ? 0 : 0.72;
          masterGain.connect(ctx.destination);
          setupAmbientBed();
        } catch (e) {
          return null;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      unlocked = true;
      return ctx;
    }

    function setupAmbientBed() {
      if (!ctx || !masterGain) return;
      var bufLen = ctx.sampleRate * 2;
      var buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      var lastOut = 0;
      for (var i = 0; i < bufLen; i++) {
        var white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 1.6;
      }

      var noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 1.6;

      ambientGain = ctx.createGain();
      ambientGain.gain.value = 0.032;

      noise.connect(windFilter);
      windFilter.connect(ambientGain);
      ambientGain.connect(masterGain);
      noise.start();
    }

    function unlockOnce() {
      ensureContext();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    }
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);

    function setMuted(flag) {
      muted = !!flag;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.05);
      }
      return muted;
    }

    function toggleMute() {
      ensureContext();
      return setMuted(!muted);
    }

    function tone(freqStart, freqEnd, dur, type, vol, delay) {
      var c = ensureContext();
      if (!c || muted) return;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.14, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function playSfx(kind, extra) {
      if (muted) return;
      ensureContext();
      if (!ctx) return;

      switch (kind) {
        case 'gate':
          tone(extra ? 135 : 220, extra ? 230 : 120, 0.34, 'sawtooth', 0.11, 0);
          tone(extra ? 520 : 340, extra ? 680 : 240, 0.12, 'triangle', 0.09, 0.28);
          break;
        case 'bell':
          tone(988, 980, 0.45, 'sine', 0.16, 0);
          tone(1480, 1460, 0.38, 'triangle', 0.1, 0.02);
          tone(988, 980, 0.42, 'sine', 0.14, 0.22);
          break;
        case 'alarm':
          for (var a = 0; a < 3; a++) {
            tone(880, 910, 0.16, 'triangle', 0.16, a * 0.2);
            tone(1320, 1340, 0.14, 'sine', 0.11, a * 0.2 + 0.02);
          }
          break;
        case 'electric':
          for (var e = 0; e < 5; e++) {
            tone(220 + e * 90, 640 - e * 40, 0.07, 'sawtooth', 0.09, e * 0.075);
          }
          break;
        case 'fountain':
          tone(360, 740, 0.26, 'sine', 0.11, 0);
          tone(520, 980, 0.24, 'triangle', 0.09, 0.12);
          tone(680, 1180, 0.22, 'sine', 0.08, 0.24);
          break;
        case 'windmill':
          tone(160, 380, 0.45, 'sine', 0.12, 0);
          tone(240, 520, 0.38, 'triangle', 0.08, 0.16);
          break;
        case 'lab':
          tone(520, 880, 0.14, 'square', 0.07, 0);
          tone(760, 1120, 0.14, 'square', 0.07, 0.14);
          tone(980, 1480, 0.22, 'sine', 0.1, 0.28);
          break;
        case 'cake':
          tone(523, 523, 0.11, 'triangle', 0.14, 0);
          tone(659, 659, 0.11, 'triangle', 0.14, 0.11);
          tone(784, 784, 0.18, 'sine', 0.16, 0.22);
          break;
        case 'punch':
          tone(145, 48, 0.18, 'triangle', 0.24, 0);
          tone(92, 36, 0.22, 'sine', 0.2, 0.02);
          break;
        case 'basketball':
          tone(210, 95, 0.16, 'sine', 0.18, 0);
          tone(260, 120, 0.14, 'sine', 0.14, 0.36);
          tone(680, 920, 0.14, 'triangle', 0.1, 0.65);
          break;
        case 'swing':
          tone(280, 460, 0.32, 'sine', 0.11, 0);
          tone(460, 310, 0.36, 'sine', 0.09, 0.34);
          break;
        case 'fishing':
          tone(640, 240, 0.22, 'sine', 0.12, 0);
          tone(320, 620, 0.18, 'triangle', 0.12, 0.26);
          tone(880, 1046, 0.22, 'sine', 0.14, 0.45);
          break;
        case 'trap':
          tone(260, 720, 0.14, 'sawtooth', 0.11, 0);
          tone(720, 190, 0.24, 'triangle', 0.13, 0.14);
          break;
        case 'cauldron':
          for (var b = 0; b < 5; b++) {
            tone(180 + b * 45, 420 + b * 55, 0.11, 'sine', 0.12, b * 0.09);
          }
          tone(110, 72, 0.35, 'sawtooth', 0.07, 0.1);
          break;
        case 'clone':
          tone(220, 880, 0.35, 'sawtooth', 0.08, 0);
          tone(330, 1320, 0.32, 'square', 0.06, 0.14);
          tone(880, 440, 0.28, 'sine', 0.11, 0.38);
          break;
        case 'checkin':
          tone(523.25, 523.25, 0.14, 'triangle', 0.15, 0);
          tone(659.25, 659.25, 0.14, 'triangle', 0.15, 0.11);
          tone(783.99, 783.99, 0.16, 'triangle', 0.16, 0.22);
          tone(1046.5, 1046.5, 0.38, 'sine', 0.18, 0.34);
          break;
        case 'camera':
          tone(1200, 320, 0.06, 'square', 0.12, 0);
          tone(860, 1400, 0.08, 'triangle', 0.1, 0.07);
          break;
        case 'teleport':
          tone(340, 880, 0.24, 'sine', 0.1, 0);
          break;
        default:
          tone(580, 760, 0.14, 'sine', 0.1, 0);
      }
    }

    function update(dt, playerPos) {
      if (!ctx || !unlocked || muted || !playerPos) return;

      var zoneType = 'sheep';
      if (playerPos.x > 26) zoneType = 'wolf';
      else if (Math.abs(playerPos.x - QQG.Collision.getRiverCenterX(playerPos.z)) < 18) zoneType = 'river';

      if (zoneType !== currentZoneType) {
        currentZoneType = zoneType;
        var targetFreq = zoneType === 'wolf' ? 210 : (zoneType === 'river' ? 880 : 520);
        var targetVol = zoneType === 'wolf' ? 0.042 : (zoneType === 'river' ? 0.045 : 0.026);
        if (windFilter) windFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.8);
        if (ambientGain) ambientGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.8);
      }

      nextAmbientEvent -= dt;
      if (nextAmbientEvent <= 0) {
        nextAmbientEvent = 7.5 + Math.random() * 8.0;
        if (zoneType === 'sheep') {
          tone(2150, 2680, 0.08, 'sine', 0.032, 0);
          tone(2520, 1980, 0.09, 'sine', 0.028, 0.11);
        } else if (zoneType === 'wolf') {
          tone(260, 390, 0.55, 'sine', 0.028, 0);
          tone(390, 220, 0.65, 'sine', 0.024, 0.55);
        }
      }
    }

    return {
      playSfx: playSfx,
      toggleMute: toggleMute,
      isMuted: function () { return muted; },
      update: update
    };
  }

  QQG.Audio = {
    create: createAudioSystem
  };
})(window);
