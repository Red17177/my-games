/* 奶蛙快跑 · 全端操控（键盘 + 手机触屏滑动 + 鼠标滑动 + 落地预输入缓冲） */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};

  var SWIPE_DIST = 24;
  var BUFFER_TTL = 0.75;

  var queue = [];
  var active = false;
  var callbacks = {
    onPause: null,
    onMute: null,
    onRestart: null,
    onAnyInput: null
  };

  var pointer = {
    down: false,
    id: null,
    x0: 0,
    y0: 0,
    fired: false
  };

  function push(act) {
    queue.push({ act: act, expire: performance.now() * 0.001 + BUFFER_TTL, fresh: true });
    if (queue.length > 4) queue.shift();
    if (callbacks.onAnyInput) callbacks.onAnyInput();
  }

  function pop() {
    var now = performance.now() * 0.001;
    while (queue.length) {
      var item = queue.shift();
      // 刚入队的指令至少在下一个逻辑帧有一次被读取机会，避免单帧卡顿吞操作
      if (item.fresh || item.expire >= now) {
        item.fresh = false;
        return item.act;
      }
    }
    return null;
  }

  function clear() {
    queue.length = 0;
  }

  function onKeyDown(e) {
    if (callbacks.onAnyInput) callbacks.onAnyInput();
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    var k = e.key || '';
    var kl = k.toLowerCase();
    if (kl === 'm') {
      if (callbacks.onMute) callbacks.onMute();
      return;
    }
    if (kl === 'r' && !e.ctrlKey && !e.metaKey) {
      if (callbacks.onRestart) callbacks.onRestart();
      return;
    }
    if (k === 'Escape' || kl === 'p') {
      if (callbacks.onPause) callbacks.onPause();
      return;
    }
    if (!active) return;

    if (k === 'ArrowLeft' || kl === 'a') { e.preventDefault(); push('left'); }
    else if (k === 'ArrowRight' || kl === 'd') { e.preventDefault(); push('right'); }
    else if (k === 'ArrowUp' || kl === 'w' || k === ' ') { e.preventDefault(); push('jump'); }
    else if (k === 'ArrowDown' || kl === 's') { e.preventDefault(); push('slide'); }
  }

  function isUiTarget(el) {
    while (el && el !== document.body) {
      if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'INPUT') return true;
      if (el.classList && el.classList.contains('modal-card')) return true;
      el = el.parentNode;
    }
    return false;
  }

  function startSwipe(x, y, id, target) {
    if (callbacks.onAnyInput) callbacks.onAnyInput();
    if (!active || isUiTarget(target)) return;
    pointer.down = true;
    pointer.id = id;
    pointer.x0 = x;
    pointer.y0 = y;
    pointer.fired = false;
  }

  function moveSwipe(x, y, id) {
    if (!pointer.down || pointer.id !== id || !active) return;
    var dx = x - pointer.x0;
    var dy = y - pointer.y0;
    if (Math.abs(dx) < SWIPE_DIST && Math.abs(dy) < SWIPE_DIST) return;
    if (Math.abs(dx) >= Math.abs(dy)) {
      push(dx < 0 ? 'left' : 'right');
    } else {
      push(dy < 0 ? 'jump' : 'slide');
    }
    // 允许连续单手滑动不抬手
    pointer.x0 = x;
    pointer.y0 = y;
    pointer.fired = true;
  }

  function endSwipe(id) {
    if (pointer.id === id) {
      pointer.down = false;
      pointer.id = null;
    }
  }

  function attach(canvas, opts) {
    callbacks = Object.assign(callbacks, opts || {});
    global.addEventListener('keydown', onKeyDown, { passive: false });

    var el = canvas || document;
    if (global.PointerEvent) {
      el.addEventListener('pointerdown', function (e) {
        if (e.button && e.button !== 0) return;
        startSwipe(e.clientX, e.clientY, e.pointerId, e.target);
      });
      global.addEventListener('pointermove', function (e) {
        moveSwipe(e.clientX, e.clientY, e.pointerId);
      });
      global.addEventListener('pointerup', function (e) { endSwipe(e.pointerId); });
      global.addEventListener('pointercancel', function (e) { endSwipe(e.pointerId); });
    } else {
      el.addEventListener('touchstart', function (e) {
        var t = e.changedTouches[0];
        if (t) startSwipe(t.clientX, t.clientY, t.identifier, e.target);
      }, { passive: true });
      el.addEventListener('touchmove', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          moveSwipe(t.clientX, t.clientY, t.identifier);
        }
      }, { passive: true });
      el.addEventListener('touchend', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) endSwipe(e.changedTouches[i].identifier);
      });
    }
  }

  SR.Input = {
    attach: attach,
    setActive: function (v) { active = !!v; if (!active) clear(); },
    push: push,
    pop: pop,
    clear: clear
  };
})(window);
