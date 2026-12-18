(function (global) {
  'use strict';

  var GAME_ID = 'claw-machine';
  var BEST_KEY = 'claw_machine_best_v1';
  var SHELF_KEY = 'claw_machine_shelf_v1';
  var TOKENS_PER_RUN = 6;
  var CHUTE_X = -1.06;
  var CHUTE_Z = 0.76;

  var MODELS = global.ClawModels;
  var AUDIO = global.ClawAudio;

  var dom = {
    host: document.getElementById('canvasHost'),
    hudTokens: document.getElementById('hudTokens'),
    hudScore: document.getElementById('hudScore'),
    hudStreak: document.getElementById('hudStreak'),
    hudStreakText: document.getElementById('hudStreakText'),
    btnCamToggle: document.getElementById('btnCamToggle'),
    btnShelf: document.getElementById('btnShelf'),
    shelfCount: document.getElementById('shelfCount'),
    btnLeaderboardHud: document.getElementById('btnLeaderboardHud'),
    btnMute: document.getElementById('btnMute'),
    btnDropClaw: document.getElementById('btnDropClaw'),
    toast: document.getElementById('gameToast'),
    toastIcon: document.getElementById('gameToastIcon'),
    toastText: document.getElementById('gameToastText'),
    shelfModal: document.getElementById('shelfModal'),
    shelfGrid: document.getElementById('shelfGrid'),
    btnCloseShelf: document.getElementById('btnCloseShelf'),
    startOverlay: document.getElementById('startOverlay'),
    startBestVal: document.getElementById('startBestVal'),
    btnStart: document.getElementById('btnStart'),
    btnStartLeaderboard: document.getElementById('btnStartLeaderboard'),
    gameOverModal: document.getElementById('gameOverModal'),
    newRecordBadge: document.getElementById('newRecordBadge'),
    finalScore: document.getElementById('finalScore'),
    finalRarest: document.getElementById('finalRarest'),
    finalCatchStreak: document.getElementById('finalCatchStreak'),
    finalBest: document.getElementById('finalBest'),
    btnPlayAgain: document.getElementById('btnPlayAgain'),
    btnOverLeaderboard: document.getElementById('btnOverLeaderboard')
  };

  // Three.js 场景
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  dom.host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xdcd6cc, 0.98));
  var keyLight = new THREE.DirectionalLight(0xfff6e6, 0.96);
  keyLight.position.set(5, 11, 7);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);
  var fillLight = new THREE.DirectionalLight(0xeef5ff, 0.38);
  fillLight.position.set(-4, 5, 6);
  scene.add(fillLight);

  var cabinet = MODELS.createClawCabinet();
  var claw = MODELS.createClawAssembly();
  scene.add(cabinet);
  scene.add(claw);

  // 状态机：idle | aiming | dropping | clamping | lifting | carrying | releasing | gameover
  var state = 'idle';
  var phaseTime = 0;
  var camSideView = false;
  var camYaw = 0.28;
  var camTargetYaw = 0.28;

  var clawX = 0.25;
  var clawZ = 0.0;
  var clawDepth = 0.65;
  var clawOpen = 0.65;

  var tokensLeft = TOKENS_PER_RUN;
  var score = 0;
  var bestScore = readBest();
  var isNewRecord = false;
  var caughtCount = 0;
  var streak = 0;
  var bestStreak = 0;
  var rarestCaught = null;
  var shelf = readShelf();
  var toys = [];
  var grabbedToy = null;
  var willSlip = false;
  var slipTriggered = false;
  var inputDir = { up: false, down: false, left: false, right: false };
  var toastTimer = null;

  function readBest() {
    var v = 0;
    try { v = Math.max(0, Math.floor(Number(global.localStorage.getItem(BEST_KEY)) || 0)); } catch (e) {}
    try {
      if (global.PlayroomStore && typeof global.PlayroomStore.getPlayerBest === 'function') {
        var pb = global.PlayroomStore.getPlayerBest(GAME_ID);
        var s = pb && pb.entry && pb.entry.score ? Math.floor(Number(pb.entry.score)) : 0;
        if (s > v) v = s;
      }
    } catch (e) {}
    return v;
  }

  function saveBest(v) {
    try { global.localStorage.setItem(BEST_KEY, String(Math.floor(v))); } catch (e) {}
  }

  function readShelf() {
    try {
      var raw = global.localStorage.getItem(SHELF_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function saveShelf() {
    try { global.localStorage.setItem(SHELF_KEY, JSON.stringify(shelf)); } catch (e) {}
    renderShelfUI();
  }

  function renderShelfUI() {
    var ownedKinds = 0;
    dom.shelfGrid.innerHTML = '';
    MODELS.DOLL_DEFS.forEach(function (d) {
      var cnt = shelf[d.id] || 0;
      if (cnt > 0) ownedKinds++;
      var el = document.createElement('div');
      el.className = 'shelf-item' + (cnt > 0 ? ' owned' : '');
      el.innerHTML =
        '<strong>' + (cnt > 0 ? '✨ ' : '🔒 ') + d.name + '</strong>' +
        '<small>' + d.rarity + ' · +' + d.points + '分 · 已抓 ' + cnt + ' 只</small>';
      dom.shelfGrid.appendChild(el);
    });
    dom.shelfCount.textContent = ownedKinds + '/' + MODELS.DOLL_DEFS.length;
  }

  function showToast(icon, text) {
    dom.toastIcon.textContent = icon;
    dom.toastText.textContent = text;
    dom.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.classList.add('hidden'); }, 2200);
  }

  function clearToys() {
    toys.forEach(function (t) { scene.remove(t.mesh); });
    toys = [];
  }

  function populateToys() {
    clearToys();
    // 舱内合理分布（避开左前角出奖口 x < -0.58 && z > 0.25）
    var slots = [
      { def: MODELS.DOLL_DEFS[5], x: 0.42,  z: 0.05 },  // 虹彩星云鲸（中位诱惑）
      { def: MODELS.DOLL_DEFS[4], x: -0.1,  z: -0.42 }, // 珠光果冻海豹
      { def: MODELS.DOLL_DEFS[3], x: 0.82,  z: 0.46 },  // 极光小企鹅
      { def: MODELS.DOLL_DEFS[3], x: -0.78, z: -0.48 }, // 极光小企鹅
      { def: MODELS.DOLL_DEFS[2], x: 0.08,  z: 0.52 },  // 弯月小狐狸
      { def: MODELS.DOLL_DEFS[1], x: 0.88,  z: -0.45 }, // 星光美西螈
      { def: MODELS.DOLL_DEFS[0], x: -0.28, z: 0.02 },  // 瞌睡云朵羊
      { def: MODELS.DOLL_DEFS[0], x: 0.48,  z: -0.68 }, // 瞌睡云朵羊
      { def: MODELS.CAPSULE_DEF,  x: -0.18, z: 0.68 },
      { def: MODELS.CAPSULE_DEF,  x: 0.56,  z: 0.68 },
      { def: MODELS.CAPSULE_DEF,  x: 1.02,  z: 0.02 },
      { def: MODELS.CAPSULE_DEF,  x: -0.82, z: -0.05 }
    ];

    slots.forEach(function (s, idx) {
      var mesh = MODELS.createDollMesh(s.def);
      var jx = s.x + (Math.random() - 0.5) * 0.12;
      var jz = s.z + (Math.random() - 0.5) * 0.12;
      mesh.position.set(jx, 2.31, jz);
      mesh.rotation.y = (idx * 1.1) % (Math.PI * 2);
      scene.add(mesh);
      toys.push({
        def: s.def,
        mesh: mesh,
        x: jx,
        y: 2.31,
        z: jz,
        vy: 0,
        falling: false,
        collected: false
      });
    });
  }

  function updateHud() {
    dom.hudTokens.textContent = tokensLeft + ' / ' + TOKENS_PER_RUN;
    dom.hudScore.textContent = String(score);
    if (score > bestScore) {
      bestScore = score;
      isNewRecord = true;
      saveBest(bestScore);
    }
    dom.startBestVal.textContent = bestScore + ' 分';
    dom.btnDropClaw.disabled = state !== 'aiming' || tokensLeft <= 0;

    if (streak >= 2) {
      var mult = Math.min(2.0, 1 + (streak - 1) * 0.25);
      dom.hudStreakText.textContent = streak + ' 连抓 ×' + mult.toFixed(2);
      dom.hudStreak.classList.remove('hidden');
    } else {
      dom.hudStreak.classList.add('hidden');
    }
  }

  function startNewRun() {
    tokensLeft = TOKENS_PER_RUN;
    score = 0;
    isNewRecord = false;
    caughtCount = 0;
    streak = 0;
    bestStreak = 0;
    rarestCaught = null;
    grabbedToy = null;
    clawX = 0.25;
    clawZ = 0.0;
    clawDepth = 0.65;
    clawOpen = 0.65;
    state = 'aiming';

    populateToys();
    MODELS.setClawPosition(claw, clawX, clawZ, clawDepth);
    MODELS.setClawOpen(claw, clawOpen);
    dom.startOverlay.classList.add('hidden');
    dom.gameOverModal.classList.add('hidden');
    updateHud();
  }

  function startDrop() {
    if (state !== 'aiming' || tokensLeft <= 0) return;
    tokensLeft--;
    state = 'dropping';
    phaseTime = 0;
    grabbedToy = null;
    willSlip = false;
    slipTriggered = false;
    AUDIO.playDrop();
    updateHud();
  }

  function finishRun() {
    state = 'gameover';
    AUDIO.playFinish();
    dom.finalScore.textContent = String(score);
    dom.finalRarest.textContent = rarestCaught ? (rarestCaught.rarity + ' · ' + rarestCaught.name) : '差一点就抓到啦';
    dom.finalCatchStreak.textContent = caughtCount + ' 只 · ' + bestStreak + ' 连';
    dom.finalBest.textContent = String(bestScore);
    dom.newRecordBadge.classList.toggle('hidden', !isNewRecord || score <= 0);
    dom.gameOverModal.classList.remove('hidden');

    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function' && score > 0) {
      try {
        global.PlayroomStore.submitScore(GAME_ID, score, {
          caught: caughtCount,
          caughtCount: caughtCount,
          rarestName: rarestCaught ? rarestCaught.shortName : '扭蛋',
          bestStreak: bestStreak
        });
      } catch (e) {}
    }
  }

  function attemptGrab() {
    var best = null;
    var bestDist = 0.42; // 精准落位半径
    for (var i = 0; i < toys.length; i++) {
      var t = toys[i];
      if (t.collected) continue;
      var d = Math.hypot(t.x - clawX, t.z - clawZ);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    if (best) {
      grabbedToy = best;
      // 越精准越稳；稀有大玩偶略沉，略偏心时有真实「晃两下滑落」喜剧张力
      var accuracy = 1 - (bestDist / 0.42);
      var holdChance = Math.min(0.96, best.def.grip * (0.68 + accuracy * 0.48));
      willSlip = Math.random() > holdChance;
    } else {
      grabbedToy = null;
      streak = 0;
      showToast('💨', '空抓啦！切一下侧面视角校准深度～');
      updateHud();
    }
  }

  function awardToy(toy) {
    toy.collected = true;
    scene.remove(toy.mesh);
    caughtCount++;
    streak++;
    if (streak > bestStreak) bestStreak = streak;
    if (!rarestCaught || toy.def.rank > rarestCaught.rank) {
      rarestCaught = toy.def;
    }
    if (toy.def.id !== 'capsule') {
      shelf[toy.def.id] = (shelf[toy.def.id] || 0) + 1;
      saveShelf();
    }
    var mult = Math.min(2.0, 1 + (streak - 1) * 0.25);
    var gained = Math.round(toy.def.points * mult);
    score += gained;
    AUDIO.playCatch(toy.def.rank >= 4);
    showToast(toy.def.rank >= 4 ? '🌟' : '🧸', '抓到 ' + toy.def.name + '！+' + gained + ' 分');
    updateHud();
  }

  function resetAllInputDirs() {
    inputDir.left = false;
    inputDir.right = false;
    inputDir.up = false;
    inputDir.down = false;
    document.querySelectorAll('.dpad-btn.pressed').forEach(function (b) {
      b.classList.remove('pressed');
    });
  }

  // 绑定方向按钮 & 键盘
  document.querySelectorAll('.dpad-btn').forEach(function (btn) {
    var dir = btn.getAttribute('data-dir');
    var on = function (e) {
      e.preventDefault();
      try { if (btn.setPointerCapture && e.pointerId !== undefined) btn.setPointerCapture(e.pointerId); } catch (_) {}
      inputDir[dir] = true;
      btn.classList.add('pressed');
    };
    var off = function (e) {
      try { if (btn.releasePointerCapture && e && e.pointerId !== undefined && btn.hasPointerCapture && btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId); } catch (_) {}
      inputDir[dir] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('lostpointercapture', off);
  });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputDir.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputDir.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputDir.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputDir.down = true;
    if (e.code === 'Space' && state === 'aiming') { e.preventDefault(); startDrop(); }
    if (e.code === 'KeyC') toggleCam();
    if (e.code === 'KeyM') toggleMute();
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputDir.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputDir.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputDir.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputDir.down = false;
  });
  window.addEventListener('blur', resetAllInputDirs);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) resetAllInputDirs();
  });

  function toggleCam() {
    AUDIO.playUiClick();
    camSideView = !camSideView;
    camTargetYaw = camSideView ? 1.28 : 0.28;
    dom.btnCamToggle.textContent = camSideView ? '🎥 侧面' : '🎥 正面';
  }

  function toggleMute() {
    var m = AUDIO.setMuted(!AUDIO.isMuted());
    dom.btnMute.textContent = m ? '🔇' : '🔊';
    dom.btnMute.setAttribute('aria-pressed', String(m));
  }

  function openLeaderboard() {
    AUDIO.playUiClick();
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(GAME_ID);
    }
  }

  dom.btnStart.onclick = function () { AUDIO.playUiClick(); startNewRun(); };
  dom.btnPlayAgain.onclick = function () { AUDIO.playUiClick(); startNewRun(); };
  dom.btnDropClaw.onclick = startDrop;
  dom.btnCamToggle.onclick = toggleCam;
  dom.btnMute.onclick = toggleMute;
  dom.btnLeaderboardHud.onclick = openLeaderboard;
  dom.btnStartLeaderboard.onclick = openLeaderboard;
  dom.btnOverLeaderboard.onclick = openLeaderboard;
  dom.btnShelf.onclick = function () { AUDIO.playUiClick(); renderShelfUI(); dom.shelfModal.classList.remove('hidden'); };
  dom.btnCloseShelf.onclick = function () { AUDIO.playUiClick(); dom.shelfModal.classList.add('hidden'); };

  function resize() {
    var w = dom.host.clientWidth || window.innerWidth;
    var h = dom.host.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  dom.startBestVal.textContent = bestScore + ' 分';
  renderShelfUI();
  populateToys();
  MODELS.preloadCustomGlbs(function () {
    toys.forEach(function (t) {
      if (t.collected || t === grabbedToy) return;
      if (t.mesh && t.mesh.userData && t.mesh.userData.isCustomGlb) return;
      var upgraded = MODELS.createDollMesh(t.def);
      if (upgraded.userData && upgraded.userData.isCustomGlb) {
        upgraded.position.copy(t.mesh.position);
        upgraded.rotation.copy(t.mesh.rotation);
        scene.remove(t.mesh);
        scene.add(upgraded);
        t.mesh = upgraded;
      }
    });
  });

  var last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(0.035, (now - last) / 1000);
    last = now;

    // 摇杆倾斜反馈
    var joyX = (inputDir.right ? 1 : 0) - (inputDir.left ? 1 : 0);
    var joyZ = (inputDir.down ? 1 : 0) - (inputDir.up ? 1 : 0);
    cabinet.userData.joystick.rotation.z = -joyX * 0.28;
    cabinet.userData.joystick.rotation.x = joyZ * 0.28;

    if (state === 'aiming') {
      var spd = 1.45;
      // 侧面视角下自动把方向键映射到视觉方向，操作不反手
      var dx = camSideView ? -joyZ : joyX;
      var dz = camSideView ? joyX : joyZ;
      clawX = Math.max(-1.08, Math.min(1.08, clawX + dx * spd * dt));
      clawZ = Math.max(-0.82, Math.min(0.82, clawZ + dz * spd * dt));
      claw.userData.aimRing.visible = true;
    } else {
      claw.userData.aimRing.visible = false;
    }

    if (state === 'dropping') {
      phaseTime += dt;
      clawOpen = Math.min(0.95, clawOpen + dt * 1.4);
      clawDepth = Math.min(2.12, clawDepth + dt * 1.65);
      if (clawDepth >= 2.12) {
        state = 'clamping';
        phaseTime = 0;
        AUDIO.playClamp();
        attemptGrab();
      }
    } else if (state === 'clamping') {
      phaseTime += dt;
      clawOpen = Math.max(0.08, clawOpen - dt * 1.8);
      if (phaseTime >= 0.55) {
        state = 'lifting';
        phaseTime = 0;
      }
    } else if (state === 'lifting') {
      phaseTime += dt;
      clawDepth = Math.max(0.65, clawDepth - dt * 1.35);
      if (grabbedToy) {
        grabbedToy.x = clawX;
        grabbedToy.z = clawZ;
        grabbedToy.y = 5.05 - clawDepth - 0.58;
        grabbedToy.mesh.position.set(grabbedToy.x, grabbedToy.y, grabbedToy.z);
        grabbedToy.mesh.rotation.z = Math.sin(phaseTime * 11) * (willSlip ? 0.28 : 0.1);
        if (willSlip && !slipTriggered && clawDepth < 1.25) {
          slipTriggered = true;
          grabbedToy.falling = true;
          grabbedToy.vy = 0;
          grabbedToy = null;
          streak = 0;
          AUDIO.playSlip();
          showToast('😅', '哎呀滑掉啦！就差一点点！');
          updateHud();
        }
      }
      if (clawDepth <= 0.65) {
        state = grabbedToy ? 'carrying' : 'releasing';
        phaseTime = 0;
      }
    } else if (state === 'carrying') {
      var tx = CHUTE_X - clawX;
      var tz = CHUTE_Z - clawZ;
      var d = Math.hypot(tx, tz);
      if (d > 0.04) {
        var step = Math.min(d, 1.55 * dt);
        clawX += (tx / d) * step;
        clawZ += (tz / d) * step;
        if (grabbedToy) {
          grabbedToy.x = clawX;
          grabbedToy.z = clawZ;
          grabbedToy.y = 5.05 - clawDepth - 0.58;
          grabbedToy.mesh.position.set(grabbedToy.x, grabbedToy.y, grabbedToy.z);
        }
      } else {
        state = 'releasing';
        phaseTime = 0;
      }
    } else if (state === 'releasing') {
      phaseTime += dt;
      clawOpen = Math.min(0.85, clawOpen + dt * 2.2);
      if (grabbedToy && phaseTime > 0.15) {
        awardToy(grabbedToy);
        grabbedToy = null;
      }
      if (phaseTime >= 0.55) {
        if (tokensLeft <= 0) {
          finishRun();
        } else {
          state = 'aiming';
          updateHud();
        }
      }
    }

    // 滑落玩偶自由落体回舱底
    toys.forEach(function (t) {
      if (!t.falling || t.collected) return;
      t.vy -= 14 * dt;
      t.y += t.vy * dt;
      t.mesh.rotation.z *= 0.92;
      if (t.y <= 2.31) {
        t.y = 2.31;
        t.vy = 0;
        t.falling = false;
        t.mesh.rotation.z = 0;
      }
      t.mesh.position.set(t.x, t.y, t.z);
    });

    MODELS.setClawPosition(claw, clawX, clawZ, clawDepth);
    MODELS.setClawOpen(claw, clawOpen);

    // 相机平滑过渡
    camYaw += (camTargetYaw - camYaw) * Math.min(1, dt * 6.5);
    var dist = (dom.host.clientWidth < 560) ? 9.8 : 8.2;
    camera.position.set(Math.sin(camYaw) * dist, 4.35, Math.cos(camYaw) * dist);
    camera.lookAt(0, 3.25, 0);

    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
})(window);
