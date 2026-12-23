(function (global) {
  'use strict';

  var GAME_ID = 'mochi-merge';
  var STORAGE_KEY = 'mochi_merge_best_v1';
  var JAR_HALF_W = 3.15;
  var FLOOR_Y = -3.75;
  var TOP_Y = 3.25;
  var DANGER_Y = 2.45;
  var DROP_Y = 3.45;
  var GRAVITY = -22.5;
  var SUBSTEPS = 6;
  var DROP_COOLDOWN = 0.42;
  var SHAKE_COST = 8;

  var TIERS = global.MochiModels.TIER_DEFS;
  var AUDIO = global.MochiAudio;

  var dom = {
    host: document.getElementById('canvasHost'),
    hudScore: document.getElementById('hudScore'),
    hudBest: document.getElementById('hudBest'),
    hudCombo: document.getElementById('hudCombo'),
    hudComboText: document.getElementById('hudComboText'),
    nextDot: document.getElementById('nextDot'),
    nextName: document.getElementById('nextName'),
    btnMute: document.getElementById('btnMute'),
    btnPause: document.getElementById('btnPause'),
    btnRestart: document.getElementById('btnRestart'),
    btnLeaderboardHud: document.getElementById('btnLeaderboardHud'),
    dangerBanner: document.getElementById('dangerBanner'),
    dangerCountdown: document.getElementById('dangerCountdown'),
    toast: document.getElementById('gameToast'),
    toastIcon: document.getElementById('gameToastIcon'),
    toastText: document.getElementById('gameToastText'),
    btnShake: document.getElementById('btnShake'),
    shakeCharge: document.getElementById('shakeCharge'),
    evoStrip: document.getElementById('evoStrip'),
    startOverlay: document.getElementById('startOverlay'),
    startBestVal: document.getElementById('startBestVal'),
    btnStart: document.getElementById('btnStart'),
    btnStartLeaderboard: document.getElementById('btnStartLeaderboard'),
    gameOverModal: document.getElementById('gameOverModal'),
    newRecordBadge: document.getElementById('newRecordBadge'),
    finalScore: document.getElementById('finalScore'),
    coinRewardBanner: document.getElementById('coinRewardBanner'),
    finalMaxTier: document.getElementById('finalMaxTier'),
    finalMergesCombo: document.getElementById('finalMergesCombo'),
    finalBest: document.getElementById('finalBest'),
    btnPlayAgain: document.getElementById('btnPlayAgain'),
    btnOverLeaderboard: document.getElementById('btnOverLeaderboard'),
    pauseModal: document.getElementById('pauseModal'),
    btnResume: document.getElementById('btnResume'),
    btnPauseRestart: document.getElementById('btnPauseRestart'),
    btnPauseLeaderboard: document.getElementById('btnPauseLeaderboard'),
    confirmRestartModal: document.getElementById('confirmRestartModal'),
    btnConfirmRestartYes: document.getElementById('btnConfirmRestartYes'),
    btnConfirmRestartNo: document.getElementById('btnConfirmRestartNo')
  };

  // 移动端检测与渲染降载参数
  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
    (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
    (global.innerWidth || 0) <= 768;
  var MAX_DPR = isMobile ? 1.5 : 2;
  var SHADOW_MAP_SIZE = isMobile ? 512 : 1024;

  // Three.js 场景初始化
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.55, 14.6);
  camera.lookAt(0, -0.3, 0);

  var renderer = new THREE.WebGLRenderer({ antialias: !isMobile, alpha: true });
  renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, MAX_DPR));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  dom.host.appendChild(renderer.domElement);

  // 柔和暖瓷棚拍光
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xe2d6c6, 0.95));
  var sun = new THREE.DirectionalLight(0xfff6e8, 0.96);
  sun.position.set(4.5, 9.5, 8.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 6;
  sun.shadow.camera.bottom = -6;
  scene.add(sun);
  var fill = new THREE.DirectionalLight(0xf6f0ff, 0.36);
  fill.position.set(-5, 3, 6);
  scene.add(fill);

  var worldGroup = new THREE.Group();
  scene.add(worldGroup);

  var jar = global.MochiModels.createBakeryJar(JAR_HALF_W, FLOOR_Y, TOP_Y, DANGER_Y);
  worldGroup.add(jar);

  // 落点引导虚线
  var guideGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, DROP_Y, 0),
    new THREE.Vector3(0, FLOOR_Y, 0)
  ]);
  var guideMat = new THREE.LineDashedMaterial({
    color: 0xc97a3e,
    dashSize: 0.16,
    gapSize: 0.14,
    transparent: true,
    opacity: 0.55
  });
  var guideLine = new THREE.Line(guideGeo, guideMat);
  guideLine.computeLineDistances();
  worldGroup.add(guideLine);

  // 粒子碎屑组（共享几何体 + 静态材质缓存池 + 数量硬上限）
  var MAX_PARTICLES = 120;
  var particles = [];
  var particleGeo = new THREE.SphereGeometry(0.08, 6, 6);
  var particleMatCache = {};

  function getParticleMaterial(colorHex) {
    var key = String(colorHex);
    if (!particleMatCache[key]) {
      particleMatCache[key] = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
    }
    return particleMatCache[key];
  }

  // 游戏状态
  var bodies = [];
  var nextBodyId = 1;
  var state = 'idle'; // idle | playing | paused | gameover
  var confirmRestartOpen = false;
  var restartPrevState = 'playing';
  var rafId = null;
  var score = 0;
  var bestScore = readBestScore();
  var isNewRecord = false;
  var maxTierReached = 0;
  var totalMerges = 0;
  var combo = 0;
  var maxCombo = 0;
  var comboTimer = 0;
  var shakeCharge = 0;
  var shakeVisual = 0;
  var dropX = 0;
  var dropCooldown = 0;
  var currentTier = 0;
  var nextTier = 1;
  var previewMesh = null;
  var dangerTimer = 0;
  var unlockedTiers = {};
  var toastTimer = null;
  var keys = { left: false, right: false };

  function readBestScore() {
    var val = 0;
    try {
      val = Math.max(0, Math.floor(Number(global.localStorage.getItem(STORAGE_KEY)) || 0));
    } catch (e) {}
    try {
      if (global.PlayroomStore && typeof global.PlayroomStore.getPlayerBest === 'function') {
        var pb = global.PlayroomStore.getPlayerBest(GAME_ID);
        var s = pb && pb.entry && pb.entry.score ? Math.floor(Number(pb.entry.score)) : 0;
        if (s > val) val = s;
      }
    } catch (e) {}
    return val;
  }

  function saveBestScore(v) {
    try { global.localStorage.setItem(STORAGE_KEY, String(Math.floor(v))); } catch (e) {}
  }

  function buildEvoStrip() {
    dom.evoStrip.innerHTML = '';
    TIERS.forEach(function (t, i) {
      var node = document.createElement('div');
      node.className = 'evo-node' + (unlockedTiers[i] ? ' unlocked' : '');
      node.title = (i + 1) + '. ' + t.name;
      var sz = 10 + Math.round(i * 1.4);
      node.innerHTML =
        '<span class="evo-dot" style="width:' + sz + 'px;height:' + sz + 'px;background:' + t.css + '"></span>' +
        '<span class="evo-idx">' + (i + 1) + '</span>';
      dom.evoStrip.appendChild(node);
    });
  }

  function unlockTier(idx, silent) {
    if (!unlockedTiers[idx]) {
      unlockedTiers[idx] = true;
      buildEvoStrip();
      if (!silent && idx >= 4) {
        showToast(idx === 8 ? '👑' : '✨', '解锁新甜点：' + TIERS[idx].name + '！');
      }
    }
    if (idx > maxTierReached) maxTierReached = idx;
  }

  function showToast(icon, text) {
    dom.toastIcon.textContent = icon;
    dom.toastText.textContent = text;
    dom.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.add('hidden');
    }, 2200);
  }

  function pickDropTier() {
    // 只掉落前 4 阶（随最高合成阶平滑放开，避免开局太难）
    var maxDrop = maxTierReached >= 4 ? 3 : 2;
    var r = Math.random();
    if (maxDrop === 2) return r < 0.5 ? 0 : (r < 0.85 ? 1 : 2);
    if (r < 0.36) return 0;
    if (r < 0.68) return 1;
    if (r < 0.88) return 2;
    return 3;
  }

  function refreshPreviewMesh() {
    if (previewMesh) {
      worldGroup.remove(previewMesh);
      previewMesh = null;
    }
    if (state !== 'playing') return;
    previewMesh = global.MochiModels.createTierMesh(currentTier);
    var r = TIERS[currentTier].radius;
    dropX = Math.max(-JAR_HALF_W + r + 0.05, Math.min(JAR_HALF_W - r - 0.05, dropX));
    previewMesh.position.set(dropX, DROP_Y, 0);
    worldGroup.add(previewMesh);

    var nd = TIERS[nextTier];
    dom.nextDot.style.background = nd.css;
    dom.nextName.textContent = nd.shortName;
  }

  function spawnParticles(x, y, colorHex, count) {
    var mat = getParticleMaterial(colorHex);
    var spawnCount = Math.min(count, MAX_PARTICLES);
    while (particles.length + spawnCount > MAX_PARTICLES && particles.length > 0) {
      var oldest = particles.shift();
      worldGroup.remove(oldest.mesh);
    }
    for (var i = 0; i < spawnCount; i++) {
      var m = new THREE.Mesh(particleGeo, mat);
      var ang = (i / spawnCount) * Math.PI * 2 + Math.random() * 0.4;
      var spd = 2.2 + Math.random() * 3.4;
      m.position.set(x, y, (Math.random() - 0.5) * 0.5);
      worldGroup.add(m);
      particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 1.5,
        vz: (Math.random() - 0.5) * 2.5,
        life: 0.45 + Math.random() * 0.25
      });
    }
  }

  function updateScoreUI(pop) {
    dom.hudScore.textContent = String(score);
    if (pop) {
      dom.hudScore.classList.remove('pop');
      void dom.hudScore.offsetWidth;
      dom.hudScore.classList.add('pop');
      setTimeout(function () { dom.hudScore.classList.remove('pop'); }, 150);
    }
    if (score > bestScore) {
      bestScore = score;
      isNewRecord = true;
      saveBestScore(bestScore);
    }
    dom.hudBest.textContent = String(bestScore);
    dom.startBestVal.textContent = String(bestScore);
  }

  function updateShakeUI() {
    var ready = shakeCharge >= SHAKE_COST;
    dom.btnShake.disabled = !ready || state !== 'playing';
    dom.btnShake.classList.toggle('ready', ready && state === 'playing');
    dom.shakeCharge.textContent = Math.min(shakeCharge, SHAKE_COST) + '/' + SHAKE_COST;
  }

  function clearInputState() {
    keys.left = false;
    keys.right = false;
    pointerActive = false;
  }

  function syncPauseButton() {
    if (!dom.btnPause) return;
    var isPaused = state === 'paused';
    dom.btnPause.textContent = isPaused ? '▶' : '⏸';
    dom.btnPause.setAttribute('aria-pressed', String(isPaused));
    dom.btnPause.disabled = state === 'idle' || state === 'gameover';
  }

  function pauseGame(silent) {
    if (state !== 'playing') return;
    state = 'paused';
    clearInputState();
    if (dom.pauseModal) dom.pauseModal.classList.remove('hidden');
    updateShakeUI();
    syncPauseButton();
    if (!silent) AUDIO.playUiClick();
  }

  function resumeGame() {
    if (state !== 'paused') return;
    closeRestartConfirm();
    state = 'playing';
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    lastTime = performance.now();
    updateShakeUI();
    syncPauseButton();
    AUDIO.playUiClick();
    startLoop();
  }

  function togglePause() {
    if (confirmRestartOpen) {
      cancelRestartConfirm();
      return;
    }
    if (state === 'playing') pauseGame(false);
    else if (state === 'paused') resumeGame();
  }

  function hasActiveProgress() {
    return (state === 'playing' || state === 'paused') && (score > 0 || bodies.length > 0 || totalMerges > 0);
  }

  function closeRestartConfirm() {
    confirmRestartOpen = false;
    if (dom.confirmRestartModal) dom.confirmRestartModal.classList.add('hidden');
  }

  function cancelRestartConfirm() {
    if (!confirmRestartOpen) return;
    closeRestartConfirm();
    if (restartPrevState === 'playing' && state === 'paused') {
      state = 'playing';
      lastTime = performance.now();
      updateShakeUI();
      syncPauseButton();
      startLoop();
    }
  }

  function requestRestart() {
    AUDIO.playUiClick();
    if (hasActiveProgress()) {
      restartPrevState = state;
      if (state === 'playing') {
        state = 'paused';
        clearInputState();
        updateShakeUI();
        syncPauseButton();
      }
      confirmRestartOpen = true;
      if (dom.confirmRestartModal) dom.confirmRestartModal.classList.remove('hidden');
      return;
    }
    resetGame();
  }

  function resetGame() {
    bodies.forEach(function (b) { worldGroup.remove(b.mesh); });
    bodies = [];
    particles.forEach(function (p) { worldGroup.remove(p.mesh); });
    particles = [];

    score = 0;
    isNewRecord = false;
    maxTierReached = 0;
    totalMerges = 0;
    combo = 0;
    maxCombo = 0;
    comboTimer = 0;
    shakeCharge = 0;
    dangerTimer = 0;
    dropCooldown = 0;
    dropX = 0;
    unlockedTiers = { 0: true };
    currentTier = 0;
    nextTier = 1;
    state = 'playing';
    clearInputState();
    closeRestartConfirm();

    dom.startOverlay.classList.add('hidden');
    dom.gameOverModal.classList.add('hidden');
    if (dom.coinRewardBanner) dom.coinRewardBanner.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    dom.dangerBanner.classList.add('hidden');
    dom.hudCombo.classList.add('hidden');

    buildEvoStrip();
    updateScoreUI(false);
    updateShakeUI();
    syncPauseButton();
    refreshPreviewMesh();
    lastTime = performance.now();
    startLoop();
  }

  function dropCurrent() {
    if (state !== 'playing' || dropCooldown > 0) return;
    var tier = currentTier;
    var def = TIERS[tier];
    var r = def.radius;
    var x = Math.max(-JAR_HALF_W + r + 0.04, Math.min(JAR_HALF_W - r - 0.04, dropX));
    var mesh = global.MochiModels.createTierMesh(tier);
    mesh.position.set(x, DROP_Y, 0);
    worldGroup.add(mesh);
    global.MochiModels.triggerSquash(mesh);

    bodies.push({
      id: nextBodyId++,
      tier: tier,
      r: r,
      x: x,
      y: DROP_Y,
      vx: (Math.random() - 0.5) * 0.12,
      vy: -1.5,
      angle: 0,
      omega: 0,
      age: 0,
      merged: false,
      mesh: mesh
    });

    unlockTier(tier, true);
    AUDIO.playDrop();
    dropCooldown = DROP_COOLDOWN;
    currentTier = nextTier;
    nextTier = pickDropTier();
    refreshPreviewMesh();
  }

  function triggerShakeJar() {
    if (state !== 'playing' || shakeCharge < SHAKE_COST) return;
    shakeCharge = 0;
    shakeVisual = 0.5;
    AUDIO.playShake();
    showToast('🫙', '轻晃玻璃罐！团子重新排排坐～');
    bodies.forEach(function (b) {
      b.vx += (Math.random() - 0.5) * 5.2;
      b.vy += 3.2 + Math.random() * 2.2;
      b.omega += (Math.random() - 0.5) * 6;
      global.MochiModels.triggerSquash(b.mesh);
    });
    updateShakeUI();
  }

  function handleMerge(a, b) {
    a.merged = true;
    b.merged = true;
    worldGroup.remove(a.mesh);
    worldGroup.remove(b.mesh);

    var mx = (a.x + b.x) * 0.5;
    var my = (a.y + b.y) * 0.5;
    var nextT = a.tier + 1;

    totalMerges++;
    shakeCharge = Math.min(SHAKE_COST, shakeCharge + 1);
    updateShakeUI();

    if (comboTimer > 0) combo++;
    else combo = 1;
    comboTimer = 1.9;
    if (combo > maxCombo) maxCombo = combo;

    var mult = Math.min(2.0, 1 + (combo - 1) * 0.25);

    if (nextT < TIERS.length) {
      var def = TIERS[nextT];
      var mesh = global.MochiModels.createTierMesh(nextT);
      mesh.position.set(mx, my, 0);
      worldGroup.add(mesh);
      global.MochiModels.triggerSquash(mesh);

      bodies.push({
        id: nextBodyId++,
        tier: nextT,
        r: def.radius,
        x: Math.max(-JAR_HALF_W + def.radius, Math.min(JAR_HALF_W - def.radius, mx)),
        y: Math.max(FLOOR_Y + def.radius, my),
        vx: (a.vx + b.vx) * 0.35,
        vy: Math.max(1.8, (a.vy + b.vy) * 0.35 + 1.4),
        angle: 0,
        omega: (Math.random() - 0.5) * 2.2,
        age: 0.25,
        merged: false,
        mesh: mesh
      });

      var gained = Math.round(def.score * mult);
      score += gained;
      unlockTier(nextT, false);
      spawnParticles(mx, my, def.color, nextT >= 6 ? 16 : 10);

      if (nextT === TIERS.length - 1) {
        AUDIO.playCrownFanfare();
        showToast('👑', '终极合成！皇冠舒芙蕾猫 +' + gained);
      } else {
        AUDIO.playMerge(nextT, combo);
      }
    } else {
      // 两只终极皇冠猫再次合成：超级烟花大赏！
      var bonus = Math.round(640 * mult);
      score += bonus;
      AUDIO.playCrownFanfare();
      spawnParticles(mx, my, 0xffd25a, 24);
      showToast('🎉', '双皇冠超级烘焙大赏！+' + bonus);
    }

    if (combo >= 2) {
      dom.hudComboText.textContent = combo + ' 连合成 ×' + mult.toFixed(2);
      dom.hudCombo.classList.remove('hidden');
    }
    updateScoreUI(true);
  }

  function triggerGameOver() {
    if (state === 'gameover') return;
    state = 'gameover';
    clearInputState();
    closeRestartConfirm();
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (previewMesh) {
      worldGroup.remove(previewMesh);
      previewMesh = null;
    }
    AUDIO.playGameOver();
    dom.dangerBanner.classList.add('hidden');
    updateShakeUI();
    syncPauseButton();

    var topDef = TIERS[maxTierReached] || TIERS[0];
    dom.finalScore.textContent = String(score);
    dom.finalMaxTier.textContent = (maxTierReached === 8 ? '👑 ' : '') + topDef.name;
    dom.finalMergesCombo.textContent = totalMerges + ' 合 · ' + maxCombo + ' 连';
    dom.finalBest.textContent = String(bestScore);
    dom.newRecordBadge.classList.toggle('hidden', !isNewRecord || score <= 0);
    if (dom.coinRewardBanner) dom.coinRewardBanner.classList.add('hidden');
    dom.gameOverModal.classList.remove('hidden');

    // 上报全服排行榜并自动触发统一奶盖货币结算
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function' && score > 0) {
      try {
        var submitRes = global.PlayroomStore.submitScore(GAME_ID, score, {
          maxTier: maxTierReached + 1,
          maxTierName: topDef.shortName,
          merges: totalMerges,
          maxCombo: maxCombo
        });
        renderCoinBanner(submitRes && submitRes.coins);
      } catch (e) {}
    }
  }

  function renderCoinBanner(coins) {
    if (!dom.coinRewardBanner || !coins) return;
    var earned = Number(coins.earned) || 0;
    var msg = '';
    var earnedStyle = false;
    if (earned > 0) {
      earnedStyle = true;
      msg = '🪙 本局获得 +' + earned + ' 奶盖币';
      if (Number(coins.pbBonus) > 0) msg += '（含新纪录 +' + Number(coins.pbBonus) + '）';
      if (typeof coins.balance === 'number') msg += ' · 余额 ' + coins.balance;
    } else if (coins.reason === 'cooldown') {
      msg = '⏳ 奶盖币结算冷却中，稍后再来一局即可领取';
    } else if (coins.reason === 'daily_cap') {
      msg = '🌙 今日全站奶盖币已达上限，明天再来赚币吧';
    } else if (coins.reason === 'game_daily_cap') {
      msg = '🧁 本游戏今日奶盖币已领满，去大厅换款游戏继续赚币吧';
    } else if (coins.reason === 'below_min_score') {
      msg = '💡 暂未达到奶盖币起领门槛，再多合成几阶试试！';
    } else {
      return;
    }
    dom.coinRewardBanner.textContent = msg;
    dom.coinRewardBanner.className = 'coin-banner ' + (earnedStyle ? 'is-earned' : 'is-muted');
  }

  function stepPhysics(dt) {
    var subDt = dt / SUBSTEPS;
    var pendingMerges = [];

    for (var s = 0; s < SUBSTEPS; s++) {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (b.merged) continue;
        b.vy += GRAVITY * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.angle += b.omega * subDt;
        b.vx *= 0.996;
        b.omega *= 0.985;

        // 地面与左右玻璃壁约束
        if (b.y - b.r < FLOOR_Y) {
          b.y = FLOOR_Y + b.r;
          if (b.vy < -1.5) global.MochiModels.triggerSquash(b.mesh);
          b.vy = -b.vy * 0.24;
          b.vx *= 0.91;
          b.omega = -b.vx / Math.max(0.25, b.r);
        }
        if (b.x - b.r < -JAR_HALF_W) {
          b.x = -JAR_HALF_W + b.r;
          b.vx = Math.abs(b.vx) * 0.3;
        } else if (b.x + b.r > JAR_HALF_W) {
          b.x = JAR_HALF_W - b.r;
          b.vx = -Math.abs(b.vx) * 0.3;
        }
      }

      // 球体间弹性碰撞 + 同阶合成检测
      for (var i = 0; i < bodies.length; i++) {
        var a = bodies[i];
        if (a.merged) continue;
        for (var j = i + 1; j < bodies.length; j++) {
          var c = bodies[j];
          if (c.merged) continue;
          var dx = c.x - a.x;
          var dy = c.y - a.y;
          var distSq = dx * dx + dy * dy;
          var minD = a.r + c.r;
          if (distSq < minD * minD) {
            if (a.tier === c.tier && s === SUBSTEPS - 1) {
              pendingMerges.push([a, c]);
              a.merged = true;
              c.merged = true;
              continue;
            }
            var dist = Math.sqrt(distSq) || 0.0001;
            var nx = dx / dist;
            var ny = dy / dist;
            var overlap = minD - dist;
            var totalMass = a.r * a.r + c.r * c.r;
            var wa = (c.r * c.r) / totalMass;
            var wc = (a.r * a.r) / totalMass;

            a.x -= nx * overlap * wa;
            a.y -= ny * overlap * wa;
            c.x += nx * overlap * wc;
            c.y += ny * overlap * wc;

            var rvx = c.vx - a.vx;
            var rvy = c.vy - a.vy;
            var vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              var imp = -(1 + 0.22) * vn;
              a.vx -= imp * nx * wa;
              a.vy -= imp * ny * wa;
              c.vx += imp * nx * wc;
              c.vy += imp * ny * wc;

              // 切向微滚转，让 3D 团子自然翻滚
              var tx = -ny, ty = nx;
              var vt = rvx * tx + rvy * ty;
              a.omega += vt * 0.14;
              c.omega -= vt * 0.14;
            }
          }
        }
      }
    }

    if (pendingMerges.length) {
      pendingMerges.forEach(function (pair) { handleMerge(pair[0], pair[1]); });
      bodies = bodies.filter(function (b) { return !b.merged; });
    }

    // 检查是否超出警戒线
    var inDanger = false;
    for (var k = 0; k < bodies.length; k++) {
      var bk = bodies[k];
      bk.age += dt;
      if (bk.age > 1.15 && bk.y + bk.r > DANGER_Y) {
        inDanger = true;
      }
      bk.mesh.position.set(bk.x, bk.y, 0);
      bk.mesh.rotation.z = bk.angle;
      bk.mesh.rotation.y = Math.sin(bk.age * 1.4 + bk.id) * 0.12;
      global.MochiModels.updateSquash(bk.mesh, dt);
    }

    if (inDanger) {
      dangerTimer += dt;
      var left = Math.max(0, 2.8 - dangerTimer);
      dom.dangerCountdown.textContent = left.toFixed(1) + 's';
      dom.dangerBanner.classList.remove('hidden');
      jar.userData.dangerMat.opacity = 0.55 + Math.sin(dangerTimer * 14) * 0.4;
      if (dangerTimer >= 2.8) triggerGameOver();
    } else {
      dangerTimer = Math.max(0, dangerTimer - dt * 2.5);
      if (dangerTimer <= 0.05) {
        dom.dangerBanner.classList.add('hidden');
        jar.userData.dangerMat.opacity = 0.35;
      }
    }
  }

  // 坐标映射：屏幕 X -> 罐内世界 X
  function clientXToWorldX(clientX) {
    var rect = renderer.domElement.getBoundingClientRect();
    var ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, 0), camera);
    var t = -ray.ray.origin.z / ray.ray.direction.z;
    return ray.ray.origin.x + ray.ray.direction.x * t;
  }

  var pointerActive = false;
  renderer.domElement.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    pointerActive = true;
    dropX = clientXToWorldX(e.clientX);
  });
  window.addEventListener('pointermove', function (e) {
    if (state !== 'playing') return;
    if (pointerActive || e.pointerType === 'mouse') {
      dropX = clientXToWorldX(e.clientX);
    }
  });
  window.addEventListener('pointerup', function (e) {
    if (!pointerActive) return;
    pointerActive = false;
    if (state !== 'playing') return;
    dropX = clientXToWorldX(e.clientX);
    dropCurrent();
  });
  window.addEventListener('pointercancel', function () {
    pointerActive = false;
  });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (confirmRestartOpen || state === 'playing' || state === 'paused') {
        e.preventDefault();
        togglePause();
      }
      return;
    }
    if (confirmRestartOpen) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
    if (state === 'playing') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        dropCurrent();
      }
    }
    if (e.code === 'KeyM') toggleMute();
    if (e.code === 'KeyR' && state !== 'idle') {
      if (state === 'gameover') {
        AUDIO.playUiClick();
        resetGame();
      } else {
        requestRestart();
      }
    }
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });
  window.addEventListener('blur', function () {
    clearInputState();
    if (state === 'playing') pauseGame(true);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearInputState();
      if (state === 'playing') pauseGame(true);
      stopLoop();
    } else {
      lastTime = performance.now();
      startLoop();
    }
  });

  function toggleMute() {
    var m = AUDIO.setMuted(!AUDIO.isMuted());
    dom.btnMute.textContent = m ? '🔇' : '🔊';
    dom.btnMute.setAttribute('aria-pressed', String(m));
  }

  function openLeaderboard() {
    AUDIO.playUiClick();
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(GAME_ID);
    } else {
      showToast('🏆', '排行榜加载中');
    }
  }

  dom.btnStart.onclick = function () { AUDIO.playUiClick(); resetGame(); };
  dom.btnPlayAgain.onclick = function () { AUDIO.playUiClick(); resetGame(); };
  dom.btnRestart.onclick = requestRestart;
  if (dom.btnPause) dom.btnPause.onclick = togglePause;
  if (dom.btnResume) dom.btnResume.onclick = resumeGame;
  if (dom.btnPauseRestart) dom.btnPauseRestart.onclick = requestRestart;
  if (dom.btnPauseLeaderboard) dom.btnPauseLeaderboard.onclick = openLeaderboard;
  if (dom.btnConfirmRestartYes) dom.btnConfirmRestartYes.onclick = function () { AUDIO.playUiClick(); closeRestartConfirm(); resetGame(); };
  if (dom.btnConfirmRestartNo) dom.btnConfirmRestartNo.onclick = function () { AUDIO.playUiClick(); cancelRestartConfirm(); };
  dom.btnShake.onclick = triggerShakeJar;
  dom.btnMute.onclick = toggleMute;
  dom.btnLeaderboardHud.onclick = openLeaderboard;
  dom.btnStartLeaderboard.onclick = openLeaderboard;
  dom.btnOverLeaderboard.onclick = openLeaderboard;

  function resize() {
    var w = dom.host.clientWidth || window.innerWidth;
    var h = dom.host.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    // 竖屏手机自动拉远相机保证整罐完整居中
    var aspectFactor = w / h < 0.72 ? (0.72 / (w / h)) : 1.0;
    camera.position.z = 14.4 * Math.min(1.55, aspectFactor);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  // 初始化 UI 与后台尝试加载可选混元 3D .glb
  dom.hudBest.textContent = String(bestScore);
  dom.startBestVal.textContent = String(bestScore);
  unlockedTiers = { 0: true };
  buildEvoStrip();
  global.MochiModels.preloadCustomGlbs(function () {
    if (state === 'playing') {
      refreshPreviewMesh();
      bodies.forEach(function (b) {
        if (b.mesh && b.mesh.userData && b.mesh.userData.isCustomGlb) return;
        var upgraded = global.MochiModels.createTierMesh(b.tier);
        if (upgraded.userData && upgraded.userData.isCustomGlb) {
          upgraded.position.copy(b.mesh.position);
          upgraded.rotation.copy(b.mesh.rotation);
          worldGroup.remove(b.mesh);
          worldGroup.add(upgraded);
          b.mesh = upgraded;
        }
      });
    }
  });

  var lastTime = performance.now();
  function startLoop() {
    if (rafId !== null || document.hidden || webglDisposed) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }
  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function loop(now) {
    rafId = null;
    if (document.hidden || webglDisposed) return;
    rafId = requestAnimationFrame(loop);
    var dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;

    if (state === 'playing') {
      if (keys.left) dropX -= 5.2 * dt;
      if (keys.right) dropX += 5.2 * dt;
      if (dropCooldown > 0) dropCooldown = Math.max(0, dropCooldown - dt);
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          combo = 0;
          dom.hudCombo.classList.add('hidden');
        }
      }

      if (previewMesh) {
        var pr = TIERS[currentTier].radius;
        dropX = Math.max(-JAR_HALF_W + pr + 0.04, Math.min(JAR_HALF_W - pr - 0.04, dropX));
        previewMesh.position.set(dropX, DROP_Y + Math.sin(now * 0.005) * 0.05, 0);
        previewMesh.visible = dropCooldown <= 0;
        guideLine.position.x = dropX;
        guideLine.visible = dropCooldown <= 0;
      }

      stepPhysics(dt);
    } else if (state !== 'paused') {
      guideLine.visible = false;
    }

    if (state !== 'paused') {
      // 摇罐画面微震反馈
      if (shakeVisual > 0) {
        shakeVisual = Math.max(0, shakeVisual - dt);
        worldGroup.position.x = Math.sin(shakeVisual * 46) * shakeVisual * 0.35;
        worldGroup.rotation.z = Math.sin(shakeVisual * 38) * shakeVisual * 0.04;
      } else {
        worldGroup.position.x = 0;
        worldGroup.rotation.z = 0;
      }

      // 更新合成碎屑粒子
      for (var p = particles.length - 1; p >= 0; p--) {
        var pt = particles[p];
        pt.life -= dt;
        pt.vy += GRAVITY * 0.45 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.8));
        if (pt.life <= 0) {
          worldGroup.remove(pt.mesh);
          particles.splice(p, 1);
        }
      }
    }

    renderer.render(scene, camera);
  }

  // 页面卸载时完整释放 Three.js 几何体、材质与渲染器显存
  var webglDisposed = false;
  syncPauseButton();
  startLoop();
  function disposeWebGLResources() {
    if (webglDisposed) return;
    webglDisposed = true;
    stopLoop();

    var disposedGeos = [];
    var disposedMats = [];
    function disposeGeo(geo) {
      if (!geo || typeof geo.dispose !== 'function') return;
      if (disposedGeos.indexOf(geo) !== -1) return;
      disposedGeos.push(geo);
      geo.dispose();
    }
    function disposeMat(mat) {
      if (!mat) return;
      if (Array.isArray(mat)) {
        for (var i = 0; i < mat.length; i++) disposeMat(mat[i]);
        return;
      }
      if (disposedMats.indexOf(mat) !== -1) return;
      disposedMats.push(mat);
      var texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap'];
      for (var t = 0; t < texKeys.length; t++) {
        var tex = mat[texKeys[t]];
        if (tex && typeof tex.dispose === 'function') tex.dispose();
      }
      if (typeof mat.dispose === 'function') mat.dispose();
    }

    scene.traverse(function (obj) {
      if (obj.geometry) disposeGeo(obj.geometry);
      if (obj.material) disposeMat(obj.material);
    });
    disposeGeo(particleGeo);
    disposeGeo(guideGeo);
    disposeMat(guideMat);
    for (var key in particleMatCache) {
      if (Object.prototype.hasOwnProperty.call(particleMatCache, key)) {
        disposeMat(particleMatCache[key]);
      }
    }
    if (global.MochiModels && typeof global.MochiModels.disposeCaches === 'function') {
      global.MochiModels.disposeCaches();
    }
    renderer.dispose();
  }
  window.addEventListener('pagehide', disposeWebGLResources);
})(window);
