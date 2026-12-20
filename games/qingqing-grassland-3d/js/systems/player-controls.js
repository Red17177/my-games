(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function createPlayerControls(camera, canvas) {
    var cfg = QQG.CONFIG;
    var col = QQG.Collision;

    var spawnY = col.getWalkableHeight(cfg.spawn.x, cfg.spawn.z);
    var state = {
      position: new THREE.Vector3(cfg.spawn.x, spawnY, cfg.spawn.z),
      velocityY: 0,
      yaw: cfg.spawn.yaw,
      pitch: cfg.spawn.pitch,
      isFlying: false,
      onGround: true,
      pointerLocked: false,
      bobPhase: 0,
      bobOffset: 0
    };

    var keys = {};
    var joy = { active: false, id: null, dx: 0, dy: 0 };
    var lookTouch = { active: false, id: null, lastX: 0, lastY: 0 };
    var mouseDrag = { active: false, lastX: 0, lastY: 0 };
    var touchHold = { up: false, down: false };

    var euler = new THREE.Euler(0, 0, 0, 'YXZ');
    var forward = new THREE.Vector3();
    var right = new THREE.Vector3();

    var btnFly = document.getElementById('btn-fly');
    var crosshair = document.getElementById('crosshair');
    var touchWrap = document.getElementById('touch-controls');
    var joyZone = document.getElementById('joystick-zone');
    var joyKnob = document.getElementById('joystick-knob');
    var touchJump = document.getElementById('touch-jump');
    var touchDown = document.getElementById('touch-down');

    if (cfg.isMobile && touchWrap) {
      touchWrap.classList.remove('hidden');
    }

    function resetInputs() {
      keys = {};
      mouseDrag.active = false;
      joy.active = false;
      joy.id = null;
      joy.dx = 0;
      joy.dy = 0;
      lookTouch.active = false;
      lookTouch.id = null;
      touchHold.up = false;
      touchHold.down = false;
      if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
    }

    function setFlying(flag) {
      state.isFlying = !!flag;
      state.velocityY = 0;
      if (state.isFlying) {
        state.position.y = Math.max(state.position.y + 1.2, col.getWalkableHeight(state.position.x, state.position.z, state.position.y) + 1.5);
        state.onGround = false;
      } else if (col.isInRiverWater(state.position.x, state.position.z)) {
        // 防止在河面上空退出飞翔后落入深水区卡住，自动移至最近安全河岸
        var rcx = col.getRiverCenterX(state.position.z);
        var rhw = col.getRiverHalfWidth(state.position.z) + 1.8;
        state.position.x = state.position.x < rcx ? (rcx - rhw) : (rcx + rhw);
      }
      if (btnFly) {
        btnFly.classList.toggle('active', state.isFlying);
        var lbl = btnFly.querySelector('.btn-label');
        if (lbl) lbl.textContent = state.isFlying ? '步行' : '飞翔';
      }
      if (touchJump) touchJump.textContent = state.isFlying ? '上升' : '跳跃';
      if (touchDown) touchDown.classList.toggle('hidden', !state.isFlying);
    }

    function teleportTo(tp) {
      var groundY = col.getWalkableHeight(tp.x, tp.z);
      state.position.set(tp.x, tp.y !== null && tp.y !== undefined ? tp.y : groundY, tp.z);
      state.yaw = tp.yaw !== undefined ? tp.yaw : 0;
      state.pitch = tp.pitch !== undefined ? tp.pitch : -0.05;
      state.velocityY = 0;
      state.bobOffset = 0;
      setFlying(!!tp.fly);
      syncCamera();
    }

    window.addEventListener('keydown', function (e) {
      var code = e.code;
      if (code === 'Space' && !state.isFlying && state.onGround) {
        state.velocityY = cfg.jumpSpeed;
        state.onGround = false;
      }
      if (code === 'KeyF' && !e.repeat) {
        setFlying(!state.isFlying);
      }
      keys[code] = true;
    });

    window.addEventListener('keyup', function (e) {
      keys[e.code] = false;
    });

    window.addEventListener('blur', resetInputs);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) resetInputs();
    });

    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0 && e.button !== 2) return;
      mouseDrag.active = true;
      mouseDrag.lastX = e.clientX;
      mouseDrag.lastY = e.clientY;
    });

    window.addEventListener('mouseup', function () {
      mouseDrag.active = false;
    });

    window.addEventListener('mousemove', function (e) {
      if (state.pointerLocked) {
        state.yaw -= e.movementX * 0.0024;
        state.pitch = col.clamp(state.pitch - e.movementY * 0.0022, -1.42, 1.42);
      } else if (mouseDrag.active) {
        var dx = e.clientX - mouseDrag.lastX;
        var dy = e.clientY - mouseDrag.lastY;
        mouseDrag.lastX = e.clientX;
        mouseDrag.lastY = e.clientY;
        state.yaw -= dx * 0.0042;
        state.pitch = col.clamp(state.pitch - dy * 0.0038, -1.42, 1.42);
      }
    });

    canvas.addEventListener('dblclick', function () {
      if (!cfg.isMobile && canvas.requestPointerLock) {
        try { canvas.requestPointerLock(); } catch (err) {}
      }
    });

    document.addEventListener('pointerlockchange', function () {
      state.pointerLocked = document.pointerLockElement === canvas;
      if (crosshair) crosshair.classList.toggle('hidden', !state.pointerLocked);
    });

    if (btnFly) {
      btnFly.addEventListener('click', function () {
        setFlying(!state.isFlying);
      });
    }

    var maxJoyR = 42;
    if (joyZone) {
      joyZone.addEventListener('touchstart', function (e) {
        if (joy.active) return;
        var t = e.changedTouches[0];
        joy.active = true;
        joy.id = t.identifier;
        updateJoystick(t);
      }, { passive: true });

      joyZone.addEventListener('touchmove', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier === joy.id) {
            updateJoystick(t);
            break;
          }
        }
      }, { passive: true });

      var endJoy = function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joy.id) {
            joy.active = false;
            joy.id = null;
            joy.dx = 0;
            joy.dy = 0;
            if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
            var jb = document.getElementById('joystick-base');
            if (jb) jb.classList.remove('sprinting');
            break;
          }
        }
      };
      joyZone.addEventListener('touchend', endJoy, { passive: true });
      joyZone.addEventListener('touchcancel', endJoy, { passive: true });
    }

    function updateJoystick(touch) {
      var rect = joyZone.getBoundingClientRect();
      var cx = rect.left + rect.width * 0.5;
      var cy = rect.top + rect.height * 0.5;
      var rx = touch.clientX - cx;
      var ry = touch.clientY - cy;
      var dist = Math.hypot(rx, ry);
      if (dist > maxJoyR) {
        rx = (rx / dist) * maxJoyR;
        ry = (ry / dist) * maxJoyR;
      }
      joy.dx = rx / maxJoyR;
      joy.dy = ry / maxJoyR;
      if (joyKnob) {
        joyKnob.style.transform = 'translate(' + rx.toFixed(1) + 'px, ' + ry.toFixed(1) + 'px)';
      }
      var joyBase = document.getElementById('joystick-base');
      if (joyBase) {
        joyBase.classList.toggle('sprinting', Math.hypot(joy.dx, joy.dy) > 0.85);
      }
    }

    canvas.addEventListener('touchstart', function (e) {
      if (e.target !== canvas) return;
      if (touchWrap) touchWrap.classList.remove('hidden');
      var joyRect = joyZone ? joyZone.getBoundingClientRect() : null;
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        // 避免手指在虚拟摇杆边缘微偏时误触发视角旋转
        if (joyRect &&
            t.clientX >= joyRect.left - 14 && t.clientX <= joyRect.right + 14 &&
            t.clientY >= joyRect.top - 14 && t.clientY <= joyRect.bottom + 14) {
          continue;
        }
        if (!lookTouch.active && t.identifier !== joy.id) {
          lookTouch.active = true;
          lookTouch.id = t.identifier;
          lookTouch.lastX = t.clientX;
          lookTouch.lastY = t.clientY;
          break;
        }
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (lookTouch.active && t.identifier === lookTouch.id) {
          var dx = t.clientX - lookTouch.lastX;
          var dy = t.clientY - lookTouch.lastY;
          lookTouch.lastX = t.clientX;
          lookTouch.lastY = t.clientY;
          state.yaw -= dx * 0.0052;
          state.pitch = col.clamp(state.pitch - dy * 0.0046, -1.42, 1.42);
          break;
        }
      }
    }, { passive: true });

    var endLook = function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouch.id) {
          lookTouch.active = false;
          lookTouch.id = null;
          break;
        }
      }
    };
    canvas.addEventListener('touchend', endLook, { passive: true });
    canvas.addEventListener('touchcancel', endLook, { passive: true });

    if (touchJump) {
      touchJump.addEventListener('touchstart', function () {
        if (state.isFlying) {
          touchHold.up = true;
        } else if (state.onGround) {
          state.velocityY = cfg.jumpSpeed;
          state.onGround = false;
        }
      }, { passive: true });
      touchJump.addEventListener('touchend', function () { touchHold.up = false; }, { passive: true });
      touchJump.addEventListener('touchcancel', function () { touchHold.up = false; }, { passive: true });
    }

    if (touchDown) {
      touchDown.addEventListener('touchstart', function () { touchHold.down = true; }, { passive: true });
      touchDown.addEventListener('touchend', function () { touchHold.down = false; }, { passive: true });
      touchDown.addEventListener('touchcancel', function () { touchHold.down = false; }, { passive: true });
    }

    function syncCamera() {
      camera.position.set(
        state.position.x,
        state.position.y + cfg.eyeHeight + state.bobOffset,
        state.position.z
      );
      euler.set(state.pitch, state.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
    }

    function update(dt) {
      var moveF = 0;
      var moveR = 0;
      if (keys.KeyW || keys.ArrowUp) moveF += 1;
      if (keys.KeyS || keys.ArrowDown) moveF -= 1;
      if (keys.KeyD || keys.ArrowRight) moveR += 1;
      if (keys.KeyA || keys.ArrowLeft) moveR -= 1;

      if (joy.active) {
        moveF -= joy.dy;
        moveR += joy.dx;
      }

      var mag = Math.hypot(moveF, moveR);
      if (mag > 1) {
        moveF /= mag;
        moveR /= mag;
      }

      var sprinting = !!(keys.ShiftLeft || keys.ShiftRight || (joy.active && Math.hypot(joy.dx, joy.dy) > 0.85));
      var speed = state.isFlying ? cfg.flySpeed : (sprinting ? cfg.sprintSpeed : cfg.walkSpeed);

      forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
      right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

      var prevX = state.position.x;
      var prevZ = state.position.z;
      var nextX = prevX + (forward.x * moveF + right.x * moveR) * speed * dt;
      var nextZ = prevZ + (forward.z * moveF + right.z * moveR) * speed * dt;

      var resolved = col.resolveHorizontal(
        prevX, prevZ, nextX, nextZ,
        state.position.y, cfg.playerRadius, state.isFlying
      );
      state.position.x = resolved.x;
      state.position.z = resolved.z;

      var movedDist = Math.hypot(state.position.x - prevX, state.position.z - prevZ);
      var groundY = col.getWalkableHeight(state.position.x, state.position.z, state.position.y);

      if (state.isFlying) {
        var flyV = 0;
        if (keys.Space || touchHold.up) flyV += 1;
        if (keys.KeyQ || keys.ControlLeft || touchHold.down) flyV -= 1;
        state.position.y += flyV * cfg.flySpeed * 0.72 * dt;
        state.position.y = col.clamp(state.position.y, groundY + 0.5, 95);
        state.bobOffset += (0 - state.bobOffset) * Math.min(1, dt * 8);
      } else {
        state.velocityY -= cfg.gravity * dt;
        state.position.y += state.velocityY * dt;
        if (state.position.y <= groundY) {
          state.position.y = groundY;
          state.velocityY = 0;
          state.onGround = true;
        } else {
          state.onGround = false;
        }

        // 自然轻柔的步行镜头律动
        if (state.onGround && movedDist > 0.01) {
          state.bobPhase += movedDist * (sprinting ? 1.55 : 1.9);
          var targetBob = Math.sin(state.bobPhase) * (sprinting ? 0.085 : 0.055);
          state.bobOffset += (targetBob - state.bobOffset) * Math.min(1, dt * 14);
        } else {
          state.bobOffset += (0 - state.bobOffset) * Math.min(1, dt * 10);
        }
      }

      syncCamera();
    }

    syncCamera();

    return {
      state: state,
      update: update,
      setFlying: setFlying,
      teleportTo: teleportTo
    };
  }

  QQG.PlayerControls = {
    create: createPlayerControls
  };
})(window);
