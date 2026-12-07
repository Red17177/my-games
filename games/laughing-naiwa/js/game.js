(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》主控入口：固定步长主循环、高清 DPR 画布、全局事件与模块串联
   * 挂载到全局 window.LaughGame
   */

  var Cfg = global.LaughConfig;
  var Audio = global.LaughAudio;
  var Physics = global.LaughPhysics;
  var Renderer = global.LaughRenderer;
  var Features = global.LaughFeatures;

  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.1;
  var MAX_STEPS_PER_FRAME = 5;
  var MIN_RENDER_INTERVAL_MS = 15.5;

  var canvas = null;
  var ctx = null;
  var dpr = 1;
  var rafId = null;
  var lastTimeMs = 0;
  var lastRenderMs = 0;
  var accumulator = 0;
  var isPagePaused = false;
  var activePointerId = null;
  var hasInteracted = false;
  var isStartScreen = true;
  var startScreenLeaving = false;
  var startScreenTime = 0;
  var coinHeatBucket = 0;
  var lastHudLevel = -1;
  var lastHudPercent = -1;
  var sessionPeakDb = 0;
  var sessionLaughSec = 0;
  var maxSessionLaughSec = 0;

  var dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  // ==================== 1. 高清 DPR 画布自适应 ====================

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    var w = Math.max(320, global.innerWidth || document.documentElement.clientWidth || 800);
    var h = Math.max(320, global.innerHeight || document.documentElement.clientHeight || 600);
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (Physics) {
      Physics.setLayout(w, h);
    }
  }

  // ==================== 2. 顶部 HUD 实时刷新 ====================

  function updateHud(st, micInfo) {
    var pct = Math.round(Math.max(0, Math.min(100, st.heat)));
    var lvl = st.level;

    if (lvl !== lastHudLevel) {
      lastHudLevel = lvl;
      var lvlCfg = (Cfg && Cfg.EMOTION_LEVELS && Cfg.EMOTION_LEVELS[lvl]) || { shortName: 'Lv.' + lvl };
      if (dom.laughLevelBadge) {
        dom.laughLevelBadge.textContent = st.exhaustedTimer > 0 ? '喘气恢复中' : lvlCfg.shortName;
        dom.laughLevelBadge.setAttribute('data-level', String(lvl));
      }
      if (dom.laughMeterFill) {
        dom.laughMeterFill.classList.toggle('overdrive', lvl >= 4);
      }
    } else if (st.exhaustedTimer > 0 && dom.laughLevelBadge && dom.laughLevelBadge.textContent !== '喘气恢复中') {
      dom.laughLevelBadge.textContent = '喘气恢复中';
    } else if (st.exhaustedTimer <= 0 && lvl === 0 && dom.laughLevelBadge && dom.laughLevelBadge.textContent === '喘气恢复中') {
      var lv0 = (Cfg && Cfg.EMOTION_LEVELS && Cfg.EMOTION_LEVELS[0]) || { shortName: 'Lv.0 死鱼眼' };
      dom.laughLevelBadge.textContent = lv0.shortName;
    }

    if (pct !== lastHudPercent) {
      lastHudPercent = pct;
      if (dom.laughMeterVal) {
        dom.laughMeterVal.textContent = pct + '%';
      }
      if (dom.laughMeterFill) {
        dom.laughMeterFill.style.width = pct + '%';
      }
    }

    // 麦克风声控按钮底部的实时电平条
    if (dom.micLevelBar && Audio && Audio.isMicActive()) {
      var scale = Math.max(0.05, Math.min(1, (micInfo ? micInfo.level : 0) * 1.35));
      dom.micLevelBar.style.transform = 'scaleX(' + scale.toFixed(3) + ')';
    }
  }

  function dismissGestureHint() {
    if (hasInteracted) return;
    hasInteracted = true;
    if (dom.gestureHint) {
      dom.gestureHint.classList.add('fade-out');
      setTimeout(function () {
        if (dom.gestureHint) dom.gestureHint.classList.add('hidden');
      }, 500);
    }
  }

  // ==================== 3. 物理 / 音频 / 图鉴 回调串联 ====================

  function bindModuleCallbacks() {
    Physics.setCallbacks({
      onInteract: function (info) {
        dismissGestureHint();
        if (Features) {
          Features.recordInteractionStat(false);
          // 每累计 24 点笑点互动热度自动发放 1~2 枚笑点币（静默无打扰）
          coinHeatBucket += Math.max(0, info.heatDelta || 0);
          if (coinHeatBucket >= 24) {
            var earn = Math.floor(coinHeatBucket / 24);
            coinHeatBucket -= earn * 24;
            var lvlCfg = Cfg.EMOTION_LEVELS && Cfg.EMOTION_LEVELS[info.level];
            var mult = (lvlCfg && lvlCfg.coinMultiplier) || 1;
            Features.addCoins(Math.max(1, Math.round(earn * mult)), true);
          }
          Features.checkEasterEggs({
            zone: info.zone,
            gesture: info.gesture,
            prop: info.prop,
            level: info.level
          });
        }
      },

      onLaughTrigger: function (info) {
        if (!Audio) return;
        var activeVoice = Features ? Features.getActiveVoiceId() : 'signature';
        var chosenVoice = info.voiceOverride || activeVoice;
        var res = Audio.playLaugh(chosenVoice, info.level, {
          short: info.short,
          forceImmediate: info.forceImmediate
        });

        if (Features) {
          Features.checkEasterEggs({
            zone: info.zone,
            gesture: info.gesture,
            level: info.level,
            voice: res && res.voiceId ? res.voiceId : chosenVoice
          });
        }
      },

      onLevelChange: function (newLevel, oldLevel) {
        if (newLevel > oldLevel) {
          if (Audio) {
            if (newLevel === 3) Audio.vibrateSafe([30, 25, 45]);
            if (newLevel === 4) Audio.vibrateSafe([55, 30, 75, 30, 95]);
          }
          if (Features) {
            if (newLevel === 2) Features.addCoins(2, true);
            if (newLevel === 3) Features.addCoins(5, true);
            Features.checkEasterEggs({ level: newLevel });
          }
        }
      },

      onEvent: function (name, payload) {
        payload = payload || {};
        if (name === 'slap') {
          if (Audio) Audio.playBellySlap(payload.power, payload.pitch);
        } else if (name === 'prop_sfx') {
          if (Audio) Audio.playPropSfx(payload.effect, payload.intensity);
        } else if (name === 'pop') {
          if (Audio) Audio.playPop(payload.high);
        } else if (name === 'wig_flew_off') {
          if (Audio) Audio.playPop(true);
          if (Features) {
            Features.showToast('💨 哎呀！防脱发假发直接起飞了！');
            Features.checkEasterEggs({ event: 'wig_flew_off' });
          }
        } else if (name === 'buttons_popped') {
          if (Audio) Audio.playPop(false);
          if (Features) {
            Features.showToast('💥 笑到紧绷西装扣子全部崩飞！');
            Features.checkEasterEggs({ event: 'buttons_popped' });
          }
        } else if (name === 'shake') {
          if (Audio) Audio.vibrateSafe([40, 30, 60]);
          if (Features) {
            Features.checkEasterEggs({ event: 'shake' });
          }
        } else if (name === 'hypoxia_start') {
          if (Features) {
            Features.recordInteractionStat(true);
            Features.addCoins(12, false);
            Features.showToast('😂 奶蛙进入 Lv.4 捧腹狂笑失控！+12 笑点币');
            Features.checkEasterEggs({ level: 4, event: 'hypoxia_start' });
          }
        } else if (name === 'hypoxia_end') {
          submitLaughLeaderboard();
          if (Features) {
            Features.showToast('😮‍💨 笑脱力了，大口喘气回死鱼眼……');
          }
        }
      }
    });

    // 声控陪笑回调：玩家对着麦克风说话/大笑 -> 延迟 0.3s 爆发对应等级嘲笑
    if (Audio) {
      Audio.setVoiceCompanionHandler(function (info) {
        if (!Physics || (Features && Features.isChallengeActive())) return;
        dismissGestureHint();
        Physics.addHeat(info.heatBoost, {
          zone: 'mouth',
          gesture: 'voice',
          ignoreCombo: true
        });
        Physics.spawnParticle('ha', (Math.random() - 0.5) * 0.32, -0.95, {
          text: info.targetLevel >= 3 ? '哈哈你也笑啦!!' : '陪你一起笑!',
          color: '#2ECC71',
          maxLife: 1.05
        });
        Physics.requestLaugh(info.targetLevel, {
          force: true,
          forceImmediate: true
        });
      });
    }
  }

  // ==================== 4. 统一指针 / 触屏 / 顶部按钮事件 ====================

  function getCanvasCoords(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  function unlockAudioAndSensors() {
    if (Audio) Audio.init();
    if (Physics) Physics.requestMotionPermissionIfNeeded();
  }

  function bindCanvasEvents() {
    if (!canvas) return;

    // 禁止长按菜单与拖选
    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    if (global.PointerEvent) {
      canvas.addEventListener('pointerdown', function (e) {
        if (isStartScreen) {
          e.preventDefault();
          enterGame();
          return;
        }
        if (activePointerId !== null && activePointerId !== e.pointerId) return;
        e.preventDefault();
        unlockAudioAndSensors();
        dismissGestureHint();
        activePointerId = e.pointerId;
        if (typeof canvas.setPointerCapture === 'function') {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        }
        var pos = getCanvasCoords(e.clientX, e.clientY);
        Physics.handlePointerDown(pos.x, pos.y);
      });

      canvas.addEventListener('pointermove', function (e) {
        if (isStartScreen) return;
        if (activePointerId !== null && activePointerId !== e.pointerId) return;
        var pos = getCanvasCoords(e.clientX, e.clientY);
        Physics.handlePointerMove(pos.x, pos.y);
      });

      var endPointer = function (e) {
        if (activePointerId !== null && e && e.pointerId !== undefined && activePointerId !== e.pointerId) return;
        if (activePointerId === null) return;
        if (typeof canvas.releasePointerCapture === 'function' && e && e.pointerId !== undefined) {
          try {
            if (typeof canvas.hasPointerCapture !== 'function' || canvas.hasPointerCapture(e.pointerId)) {
              canvas.releasePointerCapture(e.pointerId);
            }
          } catch (err) {}
        }
        var pos = (e && typeof e.clientX === 'number' && typeof e.clientY === 'number')
          ? getCanvasCoords(e.clientX, e.clientY)
          : { x: 0, y: 0 };
        Physics.handlePointerUp(pos.x, pos.y);
        activePointerId = null;
      };

      canvas.addEventListener('pointerup', endPointer);
      canvas.addEventListener('pointercancel', endPointer);
      canvas.addEventListener('lostpointercapture', endPointer);
      global.addEventListener('blur', function () {
        if (activePointerId !== null) {
          Physics.handlePointerUp(0, 0);
          activePointerId = null;
        }
      });
    } else {
      // 兼容旧版不支持 PointerEvent 的移动端/桌面浏览器
      canvas.addEventListener('touchstart', function (e) {
        if (!e.touches.length) return;
        e.preventDefault();
        if (isStartScreen) {
          enterGame();
          return;
        }
        unlockAudioAndSensors();
        dismissGestureHint();
        var t = e.touches[0];
        var pos = getCanvasCoords(t.clientX, t.clientY);
        Physics.handlePointerDown(pos.x, pos.y);
      }, { passive: false });

      canvas.addEventListener('touchmove', function (e) {
        if (isStartScreen || !e.touches.length) return;
        e.preventDefault();
        var t = e.touches[0];
        var pos = getCanvasCoords(t.clientX, t.clientY);
        Physics.handlePointerMove(pos.x, pos.y);
      }, { passive: false });

      canvas.addEventListener('touchend', function (e) {
        if (isStartScreen) return;
        var t = (e.changedTouches && e.changedTouches[0]) || null;
        var pos = t ? getCanvasCoords(t.clientX, t.clientY) : { x: 0, y: 0 };
        Physics.handlePointerUp(pos.x, pos.y);
      });

      canvas.addEventListener('mousedown', function (e) {
        if (isStartScreen) {
          enterGame();
          return;
        }
        unlockAudioAndSensors();
        dismissGestureHint();
        var pos = getCanvasCoords(e.clientX, e.clientY);
        Physics.handlePointerDown(pos.x, pos.y);
      });

      global.addEventListener('mousemove', function (e) {
        if (isStartScreen) return;
        var pos = getCanvasCoords(e.clientX, e.clientY);
        Physics.handlePointerMove(pos.x, pos.y);
      });

      global.addEventListener('mouseup', function (e) {
        if (isStartScreen) return;
        var pos = getCanvasCoords(e.clientX, e.clientY);
        Physics.handlePointerUp(pos.x, pos.y);
      });
    }
  }

  function buildStartScreenState(t) {
    var bounce = Math.sin(t * 11.5);
    var slow = Math.sin(t * 5.75);
    var amp = 0.58 + 0.34 * (0.5 + 0.5 * bounce);
    return {
      time: t,
      heat: 82,
      level: 3,
      prevLevel: 3,
      audioAmp: amp,
      hypoxiaActive: false,
      hypoxiaTimer: 0,
      exhaustedTimer: 0,
      dizzyTimer: 0,
      sourSpicyTimer: 0,
      headQuestionTimer: 0,
      footSitTimer: 0,
      mouthForcedTimer: 0,
      cameraShake: 0,
      blinkProgress: 0,
      lookX: 0,
      lookY: 0,
      buttonsPopped: false,
      flyingButtons: [],
      wig: { detached: false, x: 0, y: -1.06, angle: 0 },
      bellyRipples: [],
      particles: [],
      pointer: { isDown: false },
      propState: { active: false, x: 0, y: 0, lx: 0, ly: 0, squeeze: 0, windPower: 0, micProximity: 0, fanSpin: 0 },
      springs: {
        bellyX: { value: slow * 0.08 },
        bellyY: { value: bounce * 0.15 },
        bellyScaleX: { value: 1.03 + bounce * 0.048 },
        bellyScaleY: { value: 0.98 - bounce * 0.042 },
        bellyDent: { value: 0 },
        cheekLX: { value: 0 },
        cheekLY: { value: 0 },
        cheekRX: { value: 0 },
        cheekRY: { value: 0 },
        mouthPull: { value: 0 },
        headTilt: { value: 0.10 + slow * 0.045 },
        headPitch: { value: 0.98 + bounce * 0.055 },
        bodyBend: { value: 0.06 },
        leanBack: { value: 0.36 },
        bodySquash: { value: bounce * 0.055 },
        bodyBounceY: { value: -Math.abs(slow) * 0.065 },
        bodyOffsetX: { value: Math.sin(t * 2.8) * 0.028 },
        footDodgeL: { value: 0 },
        footDodgeR: { value: 0 },
        sitProgress: { value: 0.16 + Math.abs(bounce) * 0.03 },
        collapseProgress: { value: 0 },
        sunglassesSlip: { value: 0 },
        faceSquash: { value: 0 },
        fanFlutter: { value: 0 }
      }
    };
  }

  function getStartScreenLayout() {
    var base = Physics.getLayout();
    var w = base.width;
    var h = base.height;
    var isPortrait = h > w;
    var unit = isPortrait
      ? Math.min(w * 0.45, h * 0.285)
      : Math.min(w * 0.26, h * 0.29);
    var cx = w * 0.5;
    var cy = h * (isPortrait ? 0.54 : 0.535);
    return {
      width: w,
      height: h,
      cx: cx,
      cy: cy,
      unit: unit,
      floorY: cy + unit * 1.02
    };
  }

  function enterGame() {
    if (!isStartScreen || startScreenLeaving) return;
    startScreenLeaving = true;
    isStartScreen = false;

    unlockAudioAndSensors();
    if (Audio) {
      Audio.stopCurrentLaugh();
      Audio.playPop(false);
    }

    sessionPeakDb = 0;
    sessionLaughSec = 0;
    maxSessionLaughSec = 0;

    // 瞬间切回 Lv.0 死鱼眼冷漠待机（清空仰头/捂肚弹簧，拉满反差感）
    if (Physics) {
      Physics.setHeatImmediate(0);
      var st = Physics.getState();
      if (st) {
        st.audioAmp = 0;
        st.dizzyTimer = 0;
        st.sourSpicyTimer = 0;
        st.exhaustedTimer = 0;
        st.blinkProgress = 0;
        st.cameraShake = 0;
        if (st.springs) {
          var zeroSprings = [
            'bellyX', 'bellyY', 'bellyDent',
            'cheekLX', 'cheekLY', 'cheekRX', 'cheekRY',
            'mouthPull', 'headTilt', 'headPitch', 'bodyBend', 'leanBack',
            'bodyBounceY', 'bodyOffsetX', 'footDodgeL', 'footDodgeR',
            'sitProgress', 'collapseProgress', 'sunglassesSlip', 'faceSquash', 'fanFlutter'
          ];
          for (var i = 0; i < zeroSprings.length; i++) {
            var sp = st.springs[zeroSprings[i]];
            if (sp) {
              sp.value = 0;
              sp.velocity = 0;
            }
          }
          if (st.springs.bellyScaleX) { st.springs.bellyScaleX.value = 1; st.springs.bellyScaleX.velocity = 0.65; }
          if (st.springs.bellyScaleY) { st.springs.bellyScaleY.value = 1; st.springs.bellyScaleY.velocity = -0.65; }
          if (st.springs.bodySquash) { st.springs.bodySquash.value = 0; st.springs.bodySquash.velocity = -0.75; }
        }
        updateHud(st, { level: 0, db: 0 });
      }
    }

    if (dom.appShell) {
      dom.appShell.classList.remove('is-start-screen');
    }
    if (dom.startWhiteBg) {
      dom.startWhiteBg.classList.add('is-leaving');
    }
    if (dom.startScreen) {
      dom.startScreen.classList.add('is-leaving');
      setTimeout(function () {
        if (dom.startScreen) dom.startScreen.classList.add('hidden');
        if (dom.startWhiteBg) dom.startWhiteBg.classList.add('hidden');
      }, 380);
    }
  }

  function bindGlobalButtons() {
    // 开局按钮
    if (dom.btnStartGame) {
      dom.btnStartGame.addEventListener('click', function () {
        enterGame();
      });
    }

    // 麦克风声控按钮
    if (dom.btnMic) {
      dom.btnMic.addEventListener('click', function () {
        unlockAudioAndSensors();
        if (!Audio) return;
        Audio.toggleMic().then(function (res) {
          if (Features) {
            Features.syncMicButtonUi();
            if (res && res.message) Features.showToast(res.message);
          }
        });
      });
    }

    // 摇晃屏幕按钮（电脑端对应手机摇一摇）
    if (dom.btnShake) {
      dom.btnShake.addEventListener('click', function () {
        unlockAudioAndSensors();
        dismissGestureHint();
        if (Physics) {
          var ok = Physics.triggerShake(1.15);
          if (ok && Features) {
            Features.showToast('💫 剧烈摇晃！奶蛙进入眼冒金星晕笑模式！');
          }
        }
      });
    }

    // 静音开关
    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function () {
        unlockAudioAndSensors();
        if (!Audio) return;
        var nextMuted = Audio.setMuted(!Audio.getMuted());
        dom.btnMute.setAttribute('aria-pressed', nextMuted ? 'true' : 'false');
        dom.btnMute.classList.toggle('is-active', nextMuted);
        if (dom.muteIcon) {
          dom.muteIcon.textContent = nextMuted ? '🔇' : '🔊';
        }
        if (Features) {
          Features.showToast(nextMuted ? '🔇 已静音' : '🔊 已开启奶蛙魔性音效');
        }
      });
    }

    if (dom.btnLeaderboard) {
      dom.btnLeaderboard.addEventListener('click', function () {
        submitLaughLeaderboard();
        if (global.PlayroomStore && global.PlayroomStore.openModal) {
          global.PlayroomStore.openModal('laughing-naiwa');
        }
      });
    }

    // 电脑端快捷键盘操作（空格拍肚皮 / S 摇晃 / Esc 关闭弹窗抽屉）
    global.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      if (isStartScreen) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          enterGame();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        unlockAudioAndSensors();
        dismissGestureHint();
        var lay = Physics.getLayout();
        Physics.handlePointerDown(lay.cx, lay.cy + lay.unit * 0.1);
        Physics.handlePointerUp(lay.cx, lay.cy + lay.unit * 0.1);
      } else if (e.key === 's' || e.key === 'S') {
        unlockAudioAndSensors();
        dismissGestureHint();
        Physics.triggerShake(1.1);
      } else if (e.key === 'Escape' && Features) {
        Features.closeDrawer();
        Features.closeMemeModal();
      }
    });

    // 窗口缩放与横竖屏旋转自适应
    global.addEventListener('resize', resizeCanvas);
    global.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 120);
    });

    // 页面切后台时自动暂停渲染与音频并清理指针状态，防止发烫与粘连
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        isPagePaused = true;
        if (rafId !== null) {
          global.cancelAnimationFrame(rafId);
          rafId = null;
        }
        lastTimeMs = 0;
        lastRenderMs = 0;
        accumulator = 0;
        if (activePointerId !== null) {
          Physics.handlePointerUp(0, 0);
          activePointerId = null;
        }
        if (Audio && Audio.suspend) Audio.suspend();
      } else {
        isPagePaused = false;
        lastTimeMs = 0;
        lastRenderMs = 0;
        accumulator = 0;
        if (Audio && Audio.resume) Audio.resume();
        if (rafId === null) {
          rafId = global.requestAnimationFrame(tick);
        }
      }
    });
  }

  // ==================== 5. 固定步长主循环（锁帧 60 FPS 防发烫） ====================

  function tick(nowMs) {
    if (isPagePaused || document.hidden) {
      rafId = null;
      return;
    }
    rafId = global.requestAnimationFrame(tick);

    if (lastRenderMs && (nowMs - lastRenderMs) < MIN_RENDER_INTERVAL_MS) {
      return;
    }
    lastRenderMs = nowMs;

    if (!lastTimeMs) lastTimeMs = nowMs;
    var frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (nowMs - lastTimeMs) / 1000));
    lastTimeMs = nowMs;

    if (isStartScreen) {
      startScreenTime += frameDt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Renderer.render(ctx, buildStartScreenState(startScreenTime), getStartScreenLayout(), {
        startScreen: true,
        sceneId: 'start_white',
        wardrobe: { head: 'none', belly: 'none', doodle: 'none', held: 'none' },
        activePropId: null
      });
      return;
    }

    accumulator += frameDt;

    var amp = Audio ? Audio.getAmplitude() : 0;
    var micInfo = Audio ? Audio.updateMicMonitor() : { level: 0, db: 0 };

    var steps = 0;
    while (accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
      Physics.update(FIXED_DT, amp);
      if (Features) Features.update(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME) {
      accumulator = 0;
    }

    var st = Physics.getState();
    var curDb = Math.round(Math.max(micInfo ? (micInfo.db || 0) : 0, 42 + amp * 76 + st.level * 5));
    if (curDb > sessionPeakDb) sessionPeakDb = curDb;
    if (st.level >= 2) {
      sessionLaughSec += steps * FIXED_DT;
      if (sessionLaughSec > maxSessionLaughSec) maxSessionLaughSec = sessionLaughSec;
    } else {
      sessionLaughSec = 0;
    }

    // 实时同步电风扇颤音过滤 & 电容麦靠近嘴边混响增强
    if (Audio) {
      Audio.setFanFlutter(st.springs.fanFlutter.value);
      Audio.setStudioMicBoost(st.propState.micProximity * 0.72);
    }

    // 刷新顶部笑点温度计与麦克风音量条
    updateHud(st, micInfo);

    // 高清渲染当前帧
    var saveData = Features ? Features.getSave() : null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Renderer.render(ctx, st, Physics.getLayout(), {
      sceneId: (saveData && saveData.selectedScene) || 'white_studio',
      wardrobe: (saveData && saveData.wardrobe) || { head: 'none', belly: 'none', doodle: 'none', held: 'none' },
      activePropId: Physics.getActiveProp()
    });
  }

  // ==================== 6. 启动入口 ====================

  function start() {
    canvas = $('gameCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;

    dom = {
      appShell: $('app'),
      startWhiteBg: $('startWhiteBg'),
      startScreen: $('startScreen'),
      btnStartGame: $('btnStartGame'),
      laughLevelBadge: $('laughLevelBadge'),
      laughMeterVal: $('laughMeterVal'),
      laughMeterFill: $('laughMeterFill'),
      btnMic: $('btnMic'),
      micLevelBar: $('micLevelBar'),
      btnShake: $('btnShake'),
      btnMute: $('btnMute'),
      btnLeaderboard: $('btnLeaderboard'),
      muteIcon: $('muteIcon'),
      gestureHint: $('gestureHint')
    };

    resizeCanvas();

    if (Features) {
      Features.init({ canvas: canvas });
    }

    bindModuleCallbacks();
    bindCanvasEvents();
    bindGlobalButtons();

    if (Physics) {
      Physics.initShakeSensor();
    }

    lastTimeMs = 0;
    accumulator = 0;
    rafId = global.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }

  function submitLaughLeaderboard() {
    if (!global.PlayroomStore || typeof global.PlayroomStore.submitScore !== 'function') return;
    if (sessionPeakDb <= 0 && maxSessionLaughSec <= 0) return;
    var saveData = Features ? Features.getSave() : null;
    var eggBonus = saveData && Array.isArray(saveData.unlockedEggs) ? saveData.unlockedEggs.length * 40 : 0;
    var score = Math.round(sessionPeakDb * 8 + maxSessionLaughSec * 45 + eggBonus);
    global.PlayroomStore.submitScore('laughing-naiwa', score, {
      maxDb: Math.round(sessionPeakDb),
      laughSec: Math.round(maxSessionLaughSec * 10) / 10
    });
  }

  global.LaughGame = {
    resizeCanvas: resizeCanvas,
    start: start,
    submitLaughLeaderboard: submitLaughLeaderboard
  };
})(window);
