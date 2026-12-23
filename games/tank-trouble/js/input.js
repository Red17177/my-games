(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  // 统一控制帧格式：{ throttle: -1..1, turn: -1..1, fire: boolean }
  function emptyCommand() {
    return { throttle: 0, turn: 0, fire: false };
  }

  class KeyboardTracker {
    constructor() {
      this.down = Object.create(null);
      this._boundDown = this._onKeyDown.bind(this);
      this._boundUp = this._onKeyUp.bind(this);
      this._boundBlur = this._onBlur.bind(this);
      this._boundVisibility = this._onVisibilityChange.bind(this);

      global.addEventListener('keydown', this._boundDown);
      global.addEventListener('keyup', this._boundUp);
      global.addEventListener('blur', this._boundBlur);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this._boundVisibility);
      }
    }

    _isTypingTarget(target) {
      if (!target) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    _onKeyDown(e) {
      if (this._isTypingTarget(e.target)) return;
      const code = e.code;
      // 阻止方向键与空格滚动页面或误触发聚焦按钮
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      this.down[code] = true;
    }

    _onKeyUp(e) {
      this.down[e.code] = false;
    }

    reset() {
      this.down = Object.create(null);
    }

    _onBlur() {
      this.reset();
    }

    _onVisibilityChange() {
      if (typeof document !== 'undefined' && document.hidden) {
        this.reset();
      }
    }

    isDown(code) {
      return !!this.down[code];
    }

    isAnyDown(codes) {
      for (let i = 0; i < codes.length; i++) {
        if (this.down[codes[i]]) return true;
      }
      return false;
    }
  }

  /**
   * 手机 / 平板多点触控管理器（支持单人左摇杆+右按钮，及平板双人左右独立双控）
   * 基于 Pointer Events 实现独立 pointerId 追踪，支持四指同屏操作互不干扰。
   */
  class TouchTracker {
    constructor() {
      this.rootEl = null;
      this.bound = false;
      this.enabled = false;
      this.visible = false;
      this.layout = 'single'; // single | dual

      this.slots = {
        p1: this._createSlotState(),
        p2: this._createSlotState()
      };

      this._joyElements = Object.create(null);
      this._btnElements = [];

      global.addEventListener('blur', () => this.resetAll());
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) this.resetAll();
        });
      }
    }

    _createSlotState() {
      return {
        joyPointerId: null,
        joyX: 0, // -1..1
        joyY: 0, // -1..1
        joyMag: 0, // 0..1
        joyAngle: 0,
        firePointers: new Set(),
        reversePointers: new Set()
      };
    }

    detectTouchDevice() {
      const hasTouch =
        'ontouchstart' in global ||
        (global.navigator && global.navigator.maxTouchPoints > 0) ||
        (global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
      return !!hasTouch;
    }

    bindDom(rootEl) {
      if (!rootEl || this.bound) return;
      this.rootEl = rootEl;
      this.bound = true;

      // 绑定虚拟摇杆（P1 / P2）
      const sticks = rootEl.querySelectorAll('.vjoy-base[data-slot]');
      sticks.forEach((baseEl) => {
        const slotName = baseEl.getAttribute('data-slot');
        const knobEl = baseEl.querySelector('.vjoy-knob');
        this._joyElements[slotName] = { baseEl: baseEl, knobEl: knobEl };
        this._bindJoystick(baseEl, knobEl, slotName);
      });

      // 绑定触控按键（开火 / 倒车）
      const buttons = rootEl.querySelectorAll('.touch-btn[data-slot][data-action]');
      buttons.forEach((btnEl) => {
        const slotName = btnEl.getAttribute('data-slot');
        const action = btnEl.getAttribute('data-action');
        this._btnElements.push({ el: btnEl, slotName: slotName, action: action });
        this._bindButton(btnEl, slotName, action);
      });

      // 阻止触控区长按弹出右键菜单
      rootEl.addEventListener('contextmenu', function (e) {
        e.preventDefault();
      });
    }

    _bindJoystick(baseEl, knobEl, slotName) {
      const updateFromPointer = (e) => {
        const slot = this.slots[slotName];
        if (!slot || slot.joyPointerId !== e.pointerId) return;

        const rect = baseEl.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxRadius = Math.max(24, rect.width * 0.36);

        const rawDx = e.clientX - cx;
        const rawDy = e.clientY - cy;
        const dist = Math.hypot(rawDx, rawDy);
        const clamped = Math.min(dist, maxRadius);
        const angle = dist > 1e-4 ? Math.atan2(rawDy, rawDx) : 0;

        const kx = Math.cos(angle) * clamped;
        const ky = Math.sin(angle) * clamped;

        slot.joyX = kx / maxRadius;
        slot.joyY = ky / maxRadius;
        slot.joyMag = clamped / maxRadius;
        slot.joyAngle = angle;

        if (knobEl) {
          knobEl.style.transform = 'translate3d(' + kx.toFixed(1) + 'px, ' + ky.toFixed(1) + 'px, 0)';
        }
      };

      const releasePointer = (e) => {
        const slot = this.slots[slotName];
        if (!slot || slot.joyPointerId !== e.pointerId) return;
        this._resetJoystickSlot(slotName);
      };

      baseEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (TT.Audio) TT.Audio.ensureContext();
        const slot = this.slots[slotName];
        if (!slot || slot.joyPointerId !== null) return;

        slot.joyPointerId = e.pointerId;
        baseEl.classList.add('active');
        try {
          baseEl.setPointerCapture(e.pointerId);
        } catch (err) {}
        updateFromPointer(e);
      });

      baseEl.addEventListener('pointermove', (e) => {
        if (this.slots[slotName].joyPointerId === e.pointerId) {
          e.preventDefault();
          updateFromPointer(e);
        }
      });

      baseEl.addEventListener('pointerup', releasePointer);
      baseEl.addEventListener('pointercancel', releasePointer);
      baseEl.addEventListener('lostpointercapture', releasePointer);
    }

    _bindButton(btnEl, slotName, action) {
      const getSet = (slot) => (action === 'reverse' ? slot.reversePointers : slot.firePointers);

      const release = (e) => {
        const slot = this.slots[slotName];
        if (!slot) return;
        const set = getSet(slot);
        if (set.has(e.pointerId)) {
          set.delete(e.pointerId);
          if (set.size === 0) btnEl.classList.remove('active');
        }
      };

      btnEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (TT.Audio) TT.Audio.ensureContext();
        const slot = this.slots[slotName];
        if (!slot) return;
        getSet(slot).add(e.pointerId);
        btnEl.classList.add('active');
        try {
          btnEl.setPointerCapture(e.pointerId);
        } catch (err) {}
      });

      btnEl.addEventListener('pointerup', release);
      btnEl.addEventListener('pointercancel', release);
      btnEl.addEventListener('lostpointercapture', release);
    }

    _resetJoystickSlot(slotName) {
      const slot = this.slots[slotName];
      if (!slot) return;
      slot.joyPointerId = null;
      slot.joyX = 0;
      slot.joyY = 0;
      slot.joyMag = 0;
      const els = this._joyElements[slotName];
      if (els) {
        els.baseEl.classList.remove('active');
        if (els.knobEl) els.knobEl.style.transform = 'translate3d(0px, 0px, 0)';
      }
    }

    resetAll() {
      ['p1', 'p2'].forEach((name) => {
        this._resetJoystickSlot(name);
        const slot = this.slots[name];
        slot.firePointers.clear();
        slot.reversePointers.clear();
      });
      for (let i = 0; i < this._btnElements.length; i++) {
        this._btnElements[i].el.classList.remove('active');
      }
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('touch-enabled', this.enabled);
      }
      this._syncVisibility();
    }

    setLayout(layout) {
      this.layout = layout === 'dual' ? 'dual' : 'single';
      if (this.rootEl) {
        this.rootEl.classList.toggle('layout-single', this.layout === 'single');
        this.rootEl.classList.toggle('layout-dual', this.layout === 'dual');
      }
      this.resetAll();
    }

    setVisible(flag) {
      this.visible = !!flag;
      this._syncVisibility();
      if (!this.visible) this.resetAll();
    }

    _syncVisibility() {
      if (!this.rootEl) return;
      const show = this.enabled && this.visible;
      this.rootEl.classList.toggle('hidden', !show);
    }

    /**
     * 将虚拟摇杆的 360° 指向转为坦克的平滑转向 + 油门：
     * - 轻推（0.16 ~ 0.42）：原地精准转向瞄准（激光/反弹弹微调极顺手）
     * - 深推（> 0.42）：边转向边按推杆深度前进
     * - 按住倒车键：立即全速倒车规避来袭弹道
     */
    sampleSlot(slotName, tank) {
      const slot = this.slots[slotName];
      if (!slot) return null;

      const fire = slot.firePointers.size > 0;
      const reversing = slot.reversePointers.size > 0;
      const hasStick = slot.joyMag > 0.16;

      if (!fire && !reversing && !hasStick) {
        return null;
      }

      let throttle = 0;
      let turn = 0;

      if (hasStick && tank) {
        const P = TT.Physics;
        const diff = P.angleDiff(tank.angle, slot.joyAngle);
        turn = Math.abs(diff) < 0.04 ? 0 : P.clamp(diff * 2.7, -1, 1);

        if (!reversing) {
          if (slot.joyMag > 0.42 && Math.abs(diff) < 1.2) {
            const alignFactor = Math.cos(Math.min(Math.abs(diff), 1.1) * 0.8);
            const depthFactor = P.clamp((slot.joyMag - 0.36) / 0.56, 0.25, 1);
            throttle = P.clamp(depthFactor * alignFactor, 0, 1);
          }
        }
      }

      if (reversing) {
        throttle = -1;
      }

      return {
        throttle: throttle,
        turn: turn,
        fire: fire
      };
    }
  }

  const KEY_SCHEMES = {
    // 单人模式：WASD 与方向键均可控制，空格开火
    solo: {
      forward: ['KeyW', 'ArrowUp'],
      backward: ['KeyS', 'ArrowDown'],
      left: ['KeyA', 'ArrowLeft'],
      right: ['KeyD', 'ArrowRight'],
      fire: ['Space', 'KeyJ'],
      touchSlot: 'p1'
    },
    // 本地双人模式 P1：WASD + 空格（平板同屏同时支持左侧虚拟控区）
    p1: {
      forward: ['KeyW'],
      backward: ['KeyS'],
      left: ['KeyA'],
      right: ['KeyD'],
      fire: ['Space'],
      touchSlot: 'p1'
    },
    // 本地双人模式 P2：方向键 + Enter / M / Numpad0（平板同屏同时支持右侧虚拟控区）
    p2: {
      forward: ['ArrowUp'],
      backward: ['ArrowDown'],
      left: ['ArrowLeft'],
      right: ['ArrowRight'],
      fire: ['Enter', 'KeyM', 'Numpad0', 'Slash'],
      touchSlot: 'p2'
    }
  };

  class KeyboardInputSource {
    constructor(tracker, touchTracker, schemeName) {
      this.type = 'local';
      this.tracker = tracker;
      this.touchTracker = touchTracker;
      this.scheme = KEY_SCHEMES[schemeName] || KEY_SCHEMES.solo;
    }

    sample(tank) {
      const t = this.tracker;
      const s = this.scheme;

      let throttle = 0;
      if (t.isAnyDown(s.forward)) throttle += 1;
      if (t.isAnyDown(s.backward)) throttle -= 1;

      let turn = 0;
      if (t.isAnyDown(s.right)) turn += 1;
      if (t.isAnyDown(s.left)) turn -= 1;

      let fire = t.isAnyDown(s.fire);

      // 无缝叠加触屏虚拟摇杆与按钮输入（桌面端不触屏时零开销）
      if (this.touchTracker && this.touchTracker.enabled && s.touchSlot) {
        const touchCmd = this.touchTracker.sampleSlot(s.touchSlot, tank);
        if (touchCmd) {
          if (throttle === 0 && touchCmd.throttle !== 0) throttle = touchCmd.throttle;
          if (turn === 0 && touchCmd.turn !== 0) turn = touchCmd.turn;
          if (touchCmd.fire) fire = true;
        }
      }

      return {
        throttle: throttle,
        turn: turn,
        fire: fire
      };
    }
  }

  // 联机远端输入源：由 NetworkAdapter 注入远端玩家的最新输入帧
  class RemoteInputSource {
    constructor(playerId) {
      this.type = 'remote';
      this.playerId = playerId;
      this.latest = emptyCommand();
      this.lastTick = -1;
    }

    pushRemoteInput(cmd, tick) {
      if (!cmd) return;
      this.latest = {
        throttle: TT.Physics.clamp(Number(cmd.throttle) || 0, -1, 1),
        turn: TT.Physics.clamp(Number(cmd.turn) || 0, -1, 1),
        fire: !!cmd.fire
      };
      if (tick != null) this.lastTick = tick;
    }

    reset() {
      this.latest = emptyCommand();
    }

    sample() {
      return {
        throttle: this.latest.throttle,
        turn: this.latest.turn,
        fire: this.latest.fire
      };
    }
  }

  const sharedTracker = new KeyboardTracker();
  const sharedTouch = new TouchTracker();

  TT.Input = {
    emptyCommand: emptyCommand,
    tracker: sharedTracker,
    touch: sharedTouch,
    clearAll: function () {
      sharedTracker.reset();
      sharedTouch.resetAll();
    },
    createKeyboardSource: function (schemeName) {
      return new KeyboardInputSource(sharedTracker, sharedTouch, schemeName);
    },
    createRemoteSource: function (playerId) {
      return new RemoteInputSource(playerId);
    }
  };
})(window);
