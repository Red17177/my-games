(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 极简操控输入层（严禁跳跃）
   * 支持单人模式（1P_VS_AI）与本地双人对战（2P_VS_2P）：
   *
   * 单人模式（默认）：
   *   P1 (slot 0): WASD 或方向键移动 + J / Space 主动键 1 + K / Shift 主动键 2 + 移动端触屏
   *
   * 本地双人模式（mode === '2P_VS_2P'）：
   *   P1 (slot 0 蓝队): WASD 移动 + J / Space 主动键 1 + K / ShiftLeft 主动键 2
   *   P2 (slot 1 红队): 方向键移动 + Enter / NumpadEnter 主动键 1 + ShiftRight / Slash(/) / Numpad0 主动键 2
   */
  var TRACKED_CODES = {
    KeyW: true,
    KeyA: true,
    KeyS: true,
    KeyD: true,
    ArrowUp: true,
    ArrowDown: true,
    ArrowLeft: true,
    ArrowRight: true,
    KeyJ: true,
    Space: true,
    KeyK: true,
    ShiftLeft: true,
    ShiftRight: true,
    Enter: true,
    NumpadEnter: true,
    Numpad0: true,
    Slash: true
  };

  var P1_ACTION1_CODES = { KeyJ: true, Space: true };
  var P1_ACTION2_CODES = { KeyK: true, ShiftLeft: true, ShiftRight: true };
  var P2_ACTION1_CODES = { Enter: true, NumpadEnter: true };
  var P2_ACTION2_CODES = { ShiftRight: true, Slash: true, Numpad0: true };

  var JOYSTICK_MAX_RADIUS = 56;
  var JOYSTICK_DEADZONE = 8;

  function createSlotState(defaultAimX, defaultAimY) {
    return {
      lastAimX: defaultAimX,
      lastAimY: defaultAimY,
      action1HeldPrev: false,
      action1PressedEdge: false,
      action1ReleasedEdge: false,
      action2Held: false,
      action2HeldPrev: false,
      action2PressedEdge: false
    };
  }

  var slots = [createSlotState(1, 0), createSlotState(-1, 0)];
  var pressedKeys = new Set();
  var initialized = false;
  var inputTarget = null;
  var zoomListeners = [];
  var syncedButtonLayout = null;

  // Mobile touch state for slot 0
  var touchState = {
    isTouchActive: false,
    joyTouchId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyCurrX: 0,
    joyCurrY: 0,
    joyMoveX: 0,
    joyMoveY: 0,
    action1TouchId: null,
    action2TouchId: null
  };

  function isCurrentTwoPlayerMode(modeArg) {
    if (modeArg !== undefined) {
      return modeArg === '2P_VS_2P' || modeArg === '2p' || modeArg === '2P';
    }
    if (FAS.Engine && typeof FAS.Engine.getMode === 'function') {
      var m = FAS.Engine.getMode();
      if (m === '2P_VS_2P' || m === '2p' || m === '2P') return true;
    }
    if (FAS.Engine && typeof FAS.Engine.getWorld === 'function') {
      var w = FAS.Engine.getWorld();
      if (w && (w.mode === '2P_VS_2P' || w.mode === '2p' || w.mode === '2P' || w.twoPlayer === true)) {
        return true;
      }
    }
    return false;
  }

  function isFulltimePhase() {
    if (FAS.Engine && typeof FAS.Engine.getWorld === 'function') {
      var w = FAS.Engine.getWorld();
      if (w) {
        var phase = (w.match && w.match.phase) || w.phase;
        if (phase === 'FULLTIME') return true;
      }
    }
    return false;
  }

  function isP1Action1Down() {
    return pressedKeys.has('KeyJ') || pressedKeys.has('Space') || touchState.action1TouchId !== null;
  }

  function isP1Action2Down(isTwoPlayer) {
    var twoP = isTwoPlayer !== undefined ? Boolean(isTwoPlayer) : isCurrentTwoPlayerMode();
    return (
      pressedKeys.has('KeyK') ||
      pressedKeys.has('ShiftLeft') ||
      (!twoP && pressedKeys.has('ShiftRight')) ||
      touchState.action2TouchId !== null
    );
  }

  function isP2Action1Down() {
    return pressedKeys.has('Enter') || pressedKeys.has('NumpadEnter');
  }

  function isP2Action2Down() {
    return (
      pressedKeys.has('ShiftRight') ||
      pressedKeys.has('Slash') ||
      pressedKeys.has('Numpad0')
    );
  }

  function resetTouchState() {
    touchState.joyTouchId = null;
    touchState.joyMoveX = 0;
    touchState.joyMoveY = 0;
    touchState.action1TouchId = null;
    touchState.action2TouchId = null;
  }

  function clearState() {
    pressedKeys.clear();
    resetTouchState();
    for (var i = 0; i < slots.length; i++) {
      slots[i].action1HeldPrev = false;
      slots[i].action1PressedEdge = false;
      slots[i].action1ReleasedEdge = false;
      slots[i].action2Held = false;
      slots[i].action2HeldPrev = false;
      slots[i].action2PressedEdge = false;
    }
  }

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function normalizeSyncedButton(btn, defaultPad) {
    if (!btn || btn.visible === false) return null;
    var x = typeof btn.x === 'number' && isFinite(btn.x) ? btn.x : NaN;
    var y = typeof btn.y === 'number' && isFinite(btn.y) ? btn.y : NaN;
    var r = typeof btn.r === 'number' && isFinite(btn.r) && btn.r > 0
      ? btn.r
      : (typeof btn.radius === 'number' && isFinite(btn.radius) && btn.radius > 0 ? btn.radius : NaN);
    if (!isFinite(x) || !isFinite(y) || !isFinite(r)) return null;
    var hitR = typeof btn.hitRadius === 'number' && isFinite(btn.hitRadius) && btn.hitRadius >= r
      ? btn.hitRadius
      : (r + defaultPad);
    return {
      x: x,
      y: y,
      radius: r,
      hitRadius: hitR,
      visible: true
    };
  }

  /**
   * 由 indicatorRenderer 实时同步双主动键的实际绘制坐标与半径，
   * 保证视觉圆按钮与手指点击热区 100% 像素重合
   */
  function setTouchButtonLayout(layout) {
    if (!layout || typeof layout !== 'object') {
      syncedButtonLayout = null;
      return;
    }
    syncedButtonLayout = {
      action1: normalizeSyncedButton(layout.action1, 16),
      action2: normalizeSyncedButton(layout.action2, 14)
    };
  }

  function getTouchLayout() {
    var rect =
      inputTarget && typeof inputTarget.getBoundingClientRect === 'function'
        ? inputTarget.getBoundingClientRect()
        : {
            left: 0,
            top: 0,
            width: typeof window !== 'undefined' ? window.innerWidth : 1280,
            height: typeof window !== 'undefined' ? window.innerHeight : 720
          };

    var logical = (FAS.Viewport && typeof FAS.Viewport.getLogicalSize === 'function')
      ? FAS.Viewport.getLogicalSize()
      : null;
    var w = Math.max(1, (logical && logical.width) || rect.width || 1280);
    var h = Math.max(1, (logical && logical.height) || rect.height || 720);
    var compact = Math.min(w, h) < 520 || w < 820;
    var r1 = compact ? 38 : 46;
    var r2 = compact ? 30 : 34;

    var action1 = (syncedButtonLayout && syncedButtonLayout.action1)
      ? syncedButtonLayout.action1
      : {
          x: w - (compact ? 60 : 78),
          y: h - (compact ? 64 : 86),
          radius: r1,
          hitRadius: r1 + 16,
          visible: true
        };

    var action2 = syncedButtonLayout
      ? (syncedButtonLayout.action2 || { x: -9999, y: -9999, radius: 0, hitRadius: 0, visible: false })
      : {
          x: w - (compact ? 142 : 176),
          y: h - (compact ? 52 : 64),
          radius: r2,
          hitRadius: r2 + 14,
          visible: true
        };

    var minBtnLeft = action1.x - action1.hitRadius;
    if (action2.visible && action2.hitRadius > 0) {
      minBtnLeft = Math.min(minBtnLeft, action2.x - action2.hitRadius);
    }
    var joyMaxX = Math.max(w * 0.36, Math.min(w * 0.52, minBtnLeft - 8));

    return {
      rect: rect,
      width: w,
      height: h,
      viewW: w,
      viewH: h,
      joystickZoneMaxX: joyMaxX,
      action1: action1,
      action2: action2
    };
  }

  function onKeyDown(e) {
    if (isTypingTarget(e.target)) return;
    var code = e.code;
    if (!TRACKED_CODES[code]) return;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'Slash'
    ) {
      e.preventDefault();
    }

    var isTwoPlayer = isCurrentTwoPlayerMode();
    var wasP1A1 = isP1Action1Down();
    var wasP1A2 = isP1Action2Down(isTwoPlayer);
    var wasP2A1 = isP2Action1Down();
    var wasP2A2 = isP2Action2Down();
    var isRepeat = pressedKeys.has(code) || e.repeat;

    pressedKeys.add(code);

    var isP1A2Code = Boolean(P1_ACTION2_CODES[code]) && !(isTwoPlayer && code === 'ShiftRight');
    var isP2A2Code = isTwoPlayer && Boolean(P2_ACTION2_CODES[code]);

    slots[0].action2Held = isP1Action2Down(isTwoPlayer);
    slots[1].action2Held = isTwoPlayer ? isP2Action2Down() : false;

    if (!isRepeat) {
      if (P1_ACTION1_CODES[code] && !wasP1A1) {
        slots[0].action1PressedEdge = true;
      }
      if (isP1A2Code && !wasP1A2) {
        slots[0].action2PressedEdge = true;
      }
      if (P2_ACTION1_CODES[code] && !wasP2A1) {
        slots[1].action1PressedEdge = true;
      }
      if (isP2A2Code && !wasP2A2) {
        slots[1].action2PressedEdge = true;
      }
    }
  }

  function onKeyUp(e) {
    var code = e.code;
    if (!TRACKED_CODES[code]) return;

    var isTwoPlayer = isCurrentTwoPlayerMode();
    var wasP1A1 = isP1Action1Down();
    var wasP2A1 = isP2Action1Down();
    pressedKeys.delete(code);
    var nowP1A1 = isP1Action1Down();
    var nowP2A1 = isP2Action1Down();

    slots[0].action2Held = isP1Action2Down(isTwoPlayer);
    slots[1].action2Held = isTwoPlayer ? isP2Action2Down() : false;

    if (P1_ACTION1_CODES[code] && wasP1A1 && !nowP1A1) {
      slots[0].action1ReleasedEdge = true;
    }
    if (P2_ACTION1_CODES[code] && wasP2A1 && !nowP2A1) {
      slots[1].action1ReleasedEdge = true;
    }
  }

  function onTouchStart(e) {
    if (!e || !e.changedTouches) return;
    touchState.isTouchActive = true;

    // 终场结算态直接放行，不拦截终场「再来一局」按钮点击
    if (isFulltimePhase()) return;

    var layout = getTouchLayout();
    var rect = layout.rect;
    var viewW = layout.viewW || layout.width || 1280;
    var viewH = layout.viewH || layout.height || 720;
    var topGuardY = viewW < 620 ? 94 : 84;
    var joyMinY = Math.max(topGuardY, viewH * 0.28);
    var handled = false;

    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      var pt = (FAS.Viewport && typeof FAS.Viewport.toCanvasPoint === 'function')
        ? FAS.Viewport.toCanvasPoint(t.clientX, t.clientY, inputTarget)
        : { x: t.clientX - rect.left, y: t.clientY - rect.top };
      var lx = pt.x;
      var ly = pt.y;

      // 顶部 HUD 区域直接放行，不拦截顶部按钮点击
      if (ly < topGuardY) {
        continue;
      }

      var d1 = Math.hypot(lx - layout.action1.x, ly - layout.action1.y);
      var d2 = Math.hypot(lx - layout.action2.x, ly - layout.action2.y);

      if (d1 <= layout.action1.hitRadius && touchState.action1TouchId === null) {
        var wasA1 = isP1Action1Down();
        touchState.action1TouchId = t.identifier;
        if (!wasA1) slots[0].action1PressedEdge = true;
        handled = true;
      } else if (d2 <= layout.action2.hitRadius && touchState.action2TouchId === null) {
        var wasA2 = isP1Action2Down();
        touchState.action2TouchId = t.identifier;
        slots[0].action2Held = isP1Action2Down();
        if (!wasA2) slots[0].action2PressedEdge = true;
        handled = true;
      } else if (lx <= layout.joystickZoneMaxX && ly >= joyMinY && touchState.joyTouchId === null) {
        touchState.joyTouchId = t.identifier;
        touchState.joyOriginX = lx;
        touchState.joyOriginY = ly;
        touchState.joyCurrX = lx;
        touchState.joyCurrY = ly;
        touchState.joyMoveX = 0;
        touchState.joyMoveY = 0;
        handled = true;
      }
    }

    if (handled && e.cancelable) {
      e.preventDefault();
    }
  }

  function onTouchMove(e) {
    if (!e || !e.changedTouches || touchState.joyTouchId === null) return;

    var layout = getTouchLayout();
    var rect = layout.rect;

    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier !== touchState.joyTouchId) continue;

      var pt = (FAS.Viewport && typeof FAS.Viewport.toCanvasPoint === 'function')
        ? FAS.Viewport.toCanvasPoint(t.clientX, t.clientY, inputTarget)
        : { x: t.clientX - rect.left, y: t.clientY - rect.top };
      var lx = pt.x;
      var ly = pt.y;
      touchState.joyCurrX = lx;
      touchState.joyCurrY = ly;

      var dx = lx - touchState.joyOriginX;
      var dy = ly - touchState.joyOriginY;
      var dist = Math.hypot(dx, dy);

      if (dist < JOYSTICK_DEADZONE) {
        touchState.joyMoveX = 0;
        touchState.joyMoveY = 0;
      } else {
        var clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
        var scale = clamped / JOYSTICK_MAX_RADIUS / dist;
        touchState.joyMoveX = dx * scale;
        touchState.joyMoveY = dy * scale;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      break;
    }
  }

  function onTouchEndOrCancel(e) {
    if (!e || !e.changedTouches) return;

    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === touchState.joyTouchId) {
        touchState.joyTouchId = null;
        touchState.joyMoveX = 0;
        touchState.joyMoveY = 0;
      } else if (t.identifier === touchState.action1TouchId) {
        var wasA1 = isP1Action1Down();
        touchState.action1TouchId = null;
        if (wasA1 && !isP1Action1Down()) {
          slots[0].action1ReleasedEdge = true;
        }
      } else if (t.identifier === touchState.action2TouchId) {
        touchState.action2TouchId = null;
        slots[0].action2Held = isP1Action2Down();
      }
    }
  }

  function onWindowBlur() {
    clearState();
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      clearState();
    }
  }

  function onWheel(e) {
    if (!e) return;
    if (e.cancelable) {
      e.preventDefault();
    }
    var deltaY = typeof e.deltaY === 'number' ? e.deltaY : 0;
    if (deltaY === 0) return;

    var direction = deltaY > 0 ? -1 : 1; // scroll up -> zoom in (+1), scroll down -> zoom out (-1)
    var detail = {
      deltaY: deltaY,
      direction: direction,
      factor: direction > 0 ? 1.1 : 1 / 1.1,
      clientX: e.clientX,
      clientY: e.clientY
    };

    for (var i = 0; i < zoomListeners.length; i++) {
      try {
        zoomListeners[i](detail);
      } catch (_err) {
        // Keep other listeners running
      }
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('fas:zoom', { detail: detail }));
      } catch (_err2) {
        // Fallback silent in non-CustomEvent environments
      }
    }
  }

  function init(targetElement) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (initialized) return;

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    inputTarget = targetElement || window;
    inputTarget.addEventListener('wheel', onWheel, { passive: false });
    inputTarget.addEventListener('touchstart', onTouchStart, { passive: false });
    inputTarget.addEventListener('touchmove', onTouchMove, { passive: false });
    inputTarget.addEventListener('touchend', onTouchEndOrCancel, { passive: true });
    inputTarget.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true });

    initialized = true;
  }

  function destroy() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!initialized) return;

    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);

    if (inputTarget) {
      inputTarget.removeEventListener('wheel', onWheel);
      inputTarget.removeEventListener('touchstart', onTouchStart);
      inputTarget.removeEventListener('touchmove', onTouchMove);
      inputTarget.removeEventListener('touchend', onTouchEndOrCancel);
      inputTarget.removeEventListener('touchcancel', onTouchEndOrCancel);
      inputTarget = null;
    }

    clearState();
    zoomListeners.length = 0;
    initialized = false;
  }

  function onZoom(listener) {
    if (typeof listener !== 'function') return function () {};
    zoomListeners.push(listener);
    return function unsubscribe() {
      var idx = zoomListeners.indexOf(listener);
      if (idx !== -1) zoomListeners.splice(idx, 1);
    };
  }

  /**
   * 按槽位与模式采样标准化 InputCommand
   * @param {number} tick
   * @param {0|1} slot
   * @param {string|null} playerId
   * @param {string} [mode] '1P_VS_AI' | '2P_VS_2P'
   */
  function sampleForSlot(tick, slot, playerId, mode) {
    var slotIndex = slot === 1 ? 1 : 0;
    var isTwoPlayer = mode === '2P_VS_2P';
    var st = slots[slotIndex];

    var moveX = 0;
    var moveY = 0;
    var action1Held = false;
    var action1Pressed = false;
    var action1Released = false;
    var action2Held = false;
    var action2Pressed = false;

    if (slotIndex === 0) {
      var kbX = 0;
      var kbY = 0;
      if (pressedKeys.has('KeyA') || (!isTwoPlayer && pressedKeys.has('ArrowLeft'))) kbX -= 1;
      if (pressedKeys.has('KeyD') || (!isTwoPlayer && pressedKeys.has('ArrowRight'))) kbX += 1;
      if (pressedKeys.has('KeyW') || (!isTwoPlayer && pressedKeys.has('ArrowUp'))) kbY -= 1;
      if (pressedKeys.has('KeyS') || (!isTwoPlayer && pressedKeys.has('ArrowDown'))) kbY += 1;

      if (kbX !== 0 || kbY !== 0) {
        moveX = kbX;
        moveY = kbY;
      } else if (touchState.joyTouchId !== null) {
        moveX = touchState.joyMoveX;
        moveY = touchState.joyMoveY;
      }

      var lenSq = moveX * moveX + moveY * moveY;
      if (lenSq > 1) {
        var invLen = 1 / Math.sqrt(lenSq);
        moveX *= invLen;
        moveY *= invLen;
      }

      if (lenSq > 0.0001) {
        var invAim = 1 / Math.sqrt(lenSq);
        st.lastAimX = moveX * invAim;
        st.lastAimY = moveY * invAim;
      }

      action1Held = isP1Action1Down();
      action1Pressed = st.action1PressedEdge || (!st.action1HeldPrev && action1Held);
      action1Released = st.action1ReleasedEdge || (st.action1HeldPrev && !action1Held);
      action2Held = isP1Action2Down(isTwoPlayer);
      action2Pressed = st.action2PressedEdge || (!st.action2HeldPrev && action2Held);

      st.action1HeldPrev = action1Held;
      st.action1PressedEdge = false;
      st.action1ReleasedEdge = false;
      st.action2Held = action2Held;
      st.action2HeldPrev = action2Held;
      st.action2PressedEdge = false;
    } else if (slotIndex === 1) {
      if (isTwoPlayer) {
        var p2X = 0;
        var p2Y = 0;
        if (pressedKeys.has('ArrowLeft')) p2X -= 1;
        if (pressedKeys.has('ArrowRight')) p2X += 1;
        if (pressedKeys.has('ArrowUp')) p2Y -= 1;
        if (pressedKeys.has('ArrowDown')) p2Y += 1;

        moveX = p2X;
        moveY = p2Y;

        var p2LenSq = moveX * moveX + moveY * moveY;
        if (p2LenSq > 1) {
          var invP2 = 1 / Math.sqrt(p2LenSq);
          moveX *= invP2;
          moveY *= invP2;
        }
        if (p2LenSq > 0.0001) {
          var invP2Aim = 1 / Math.sqrt(p2LenSq);
          st.lastAimX = moveX * invP2Aim;
          st.lastAimY = moveY * invP2Aim;
        }

        action1Held = isP2Action1Down();
        action1Pressed = st.action1PressedEdge || (!st.action1HeldPrev && action1Held);
        action1Released = st.action1ReleasedEdge || (st.action1HeldPrev && !action1Held);
        action2Held = isP2Action2Down();
        action2Pressed = st.action2PressedEdge || (!st.action2HeldPrev && action2Held);

        st.action1HeldPrev = action1Held;
        st.action1PressedEdge = false;
        st.action1ReleasedEdge = false;
        st.action2Held = action2Held;
        st.action2HeldPrev = action2Held;
        st.action2PressedEdge = false;
      } else {
        // 单人模式下清空 slot 1 边缘状态，避免切模式后残留误触发
        st.action1HeldPrev = false;
        st.action1PressedEdge = false;
        st.action1ReleasedEdge = false;
        st.action2Held = false;
        st.action2HeldPrev = false;
        st.action2PressedEdge = false;
      }
    }

    return {
      tick: typeof tick === 'number' ? tick : 0,
      slot: slotIndex,
      playerId: playerId !== undefined ? playerId : null,
      moveX: moveX,
      moveY: moveY,
      aimX: st.lastAimX,
      aimY: st.lastAimY,
      action1Held: action1Held,
      action1Pressed: action1Pressed,
      action1Released: action1Released,
      action2Held: action2Held,
      action2Pressed: action2Pressed
    };
  }

  /**
   * 向后兼容单人/默认采样入口
   */
  function sample(tick, playerId, slot, mode) {
    return sampleForSlot(tick, slot === 1 ? 1 : 0, playerId, mode);
  }

  function getTouchState() {
    var layout = getTouchLayout();
    return {
      isTouchActive: touchState.isTouchActive,
      joystick: {
        active: touchState.joyTouchId !== null,
        originX: touchState.joyOriginX,
        originY: touchState.joyOriginY,
        currX: touchState.joyCurrX,
        currY: touchState.joyCurrY,
        moveX: touchState.joyMoveX,
        moveY: touchState.joyMoveY,
        maxRadius: JOYSTICK_MAX_RADIUS
      },
      action1: {
        x: layout.action1.x,
        y: layout.action1.y,
        radius: layout.action1.radius,
        active: touchState.action1TouchId !== null
      },
      action2: {
        x: layout.action2.x,
        y: layout.action2.y,
        radius: layout.action2.radius,
        active: touchState.action2TouchId !== null
      }
    };
  }

  /**
   * 供 indicatorRenderer 读取虚拟摇杆与触控按键的实时视觉状态（PC 键鼠未触摸时 isTouchActive === false）
   */
  function getTouchVisualState() {
    var active = touchState.joyTouchId !== null;
    var dx = touchState.joyCurrX - touchState.joyOriginX;
    var dy = touchState.joyCurrY - touchState.joyOriginY;
    var dist = Math.hypot(dx, dy);
    var clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
    var knobX = active && dist > 0.001 ? touchState.joyOriginX + (dx / dist) * clamped : touchState.joyOriginX;
    var knobY = active && dist > 0.001 ? touchState.joyOriginY + (dy / dist) * clamped : touchState.joyOriginY;

    return {
      isTouchActive: touchState.isTouchActive,
      joystickActive: active,
      originX: touchState.joyOriginX,
      originY: touchState.joyOriginY,
      currX: touchState.joyCurrX,
      currY: touchState.joyCurrY,
      knobX: knobX,
      knobY: knobY,
      moveX: touchState.joyMoveX,
      moveY: touchState.joyMoveY,
      maxRadius: JOYSTICK_MAX_RADIUS,
      action1Pressed: touchState.action1TouchId !== null,
      action2Pressed: touchState.action2TouchId !== null
    };
  }

  FAS.Input = {
    init: init,
    destroy: destroy,
    clearState: clearState,
    sample: sample,
    sampleForSlot: sampleForSlot,
    onZoom: onZoom,
    setTouchButtonLayout: setTouchButtonLayout,
    getTouchLayout: getTouchLayout,
    getTouchState: getTouchState,
    getTouchVisualState: getTouchVisualState
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
