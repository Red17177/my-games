(function (global) {
  'use strict';

  var GAME_ID = 'claw-machine';
  var BEST_KEY = 'claw_machine_best_v1';
  var SHELF_KEY = 'claw_machine_shelf_v1';
  var TOKENS_PER_RUN = 6;
  var CHUTE_X = -1.06;
  var CHUTE_Z = 0.76;
  var FLOOR_Y = 2.30;
  var CLAW_TOP_Y = 5.05;
  var CLAW_PRONG_LEN = 0.84;
  var CLAW_MAX_DEPTH = 1.92;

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
    btnPause: document.getElementById('btnPause'),
    btnDropClaw: document.getElementById('btnDropClaw'),
    toast: document.getElementById('gameToast'),
    toastIcon: document.getElementById('gameToastIcon'),
    toastText: document.getElementById('gameToastText'),
    shelfModal: document.getElementById('shelfModal'),
    shelfGrid: document.getElementById('shelfGrid'),
    btnCloseShelf: document.getElementById('btnCloseShelf'),
    pauseModal: document.getElementById('pauseModal'),
    btnResume: document.getElementById('btnResume'),
    btnPauseRestart: document.getElementById('btnPauseRestart'),
    startOverlay: document.getElementById('startOverlay'),
    startBestVal: document.getElementById('startBestVal'),
    btnStart: document.getElementById('btnStart'),
    btnStartLeaderboard: document.getElementById('btnStartLeaderboard'),
    gameOverModal: document.getElementById('gameOverModal'),
    newRecordBadge: document.getElementById('newRecordBadge'),
    finalScore: document.getElementById('finalScore'),
    coinRewardBanner: document.getElementById('coinRewardBanner'),
    coinRewardIcon: document.getElementById('coinRewardIcon'),
    coinRewardText: document.getElementById('coinRewardText'),
    finalRarest: document.getElementById('finalRarest'),
    finalCatchStreak: document.getElementById('finalCatchStreak'),
    finalBest: document.getElementById('finalBest'),
    btnPlayAgain: document.getElementById('btnPlayAgain'),
    btnOverLeaderboard: document.getElementById('btnOverLeaderboard')
  };

  // 移动端 WebGL 降载判定（关闭 antialias、阴影降为 512x512、DPR 封顶 1.5）
  var isMobile = (
    (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (global.innerWidth || 0) <= 768
  );

  // Three.js 场景 + 电影级 ACES 色调映射（彻底消除过曝发白）
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  var renderer = new THREE.WebGLRenderer({
    antialias: !isMobile,
    alpha: true,
    powerPreference: isMobile ? 'low-power' : 'high-performance'
  });
  renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  if (THREE.ACESFilmicToneMapping !== undefined) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  dom.host.appendChild(renderer.domElement);

  // 三点光 + 舱内顶部展柜聚光，层次分明不刺眼
  scene.add(new THREE.HemisphereLight(0xcddaff, 0x261e35, 0.48));

  var keyLight = new THREE.DirectionalLight(0xfff1da, 0.92);
  keyLight.position.set(4.5, 10.5, 6.2);
  keyLight.castShadow = true;
  var shadowMapDim = isMobile ? 512 : 1024;
  keyLight.shadow.mapSize.set(shadowMapDim, shadowMapDim);
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.camera.left = -3.2;
  keyLight.shadow.camera.right = 3.2;
  keyLight.shadow.camera.top = 3.2;
  keyLight.shadow.camera.bottom = -3.2;
  scene.add(keyLight);

  var rimLight = new THREE.DirectionalLight(0x8fc0ff, 0.46);
  rimLight.position.set(-4.8, 6.2, -4.5);
  scene.add(rimLight);

  var cabinetSpot = new THREE.PointLight(0xffe8c2, 0.95, 7.5, 1.4);
  cabinetSpot.position.set(0.1, 4.82, 0.18);
  scene.add(cabinetSpot);

  var cabinet = MODELS.createClawCabinet();
  var claw = MODELS.createClawAssembly();
  scene.add(cabinet);
  scene.add(claw);

  // 状态机：idle | aiming | dropping | clamping | lifting | carrying | releasing | gameover
  var state = 'idle';
  var phaseTime = 0;
  var camSideView = false;
  var camYaw = 0.0;
  var camTargetYaw = 0.0;

  var clawX = 0.25;
  var clawZ = 0.0;
  var clawPrevX = 0.25;
  var clawPrevZ = 0.0;
  var clawDepth = 0.65;
  var clawOpen = 0.65;
  var clawTargetOpen = 0.08;
  var clawSwayX = 0;
  var clawSwayZ = 0;
  var clawSwayVelX = 0;
  var clawSwayVelZ = 0;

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
  var grabOffsetX = 0;
  var grabOffsetZ = 0;
  var grabHangDrop = 0.86;
  var willSlip = false;
  var slipPhase = 'lift';
  var slipCarryThreshold = 0.7;
  var slipTriggered = false;
  var inputDir = { up: false, down: false, left: false, right: false };
  var toastTimer = null;
  var paused = false;
  var rafId = 0;
  var disposed = false;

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

  function isOverChute(x, z) {
    return x < -0.64 && z > 0.34;
  }

  function populateToys() {
    clearToys();
    // 舱内疏密有致排布（避开左前角出奖口，保证每个玩偶之间有充足安全间距、绝不穿模）
    var slots = [
      { def: MODELS.DOLL_DEFS[5], x: 0.32,  z: -0.10 }, // 虹彩星云鲸
      { def: MODELS.DOLL_DEFS[4], x: -0.26, z: -0.66 }, // 珠光果冻海豹
      { def: MODELS.DOLL_DEFS[3], x: 0.94,  z: 0.52 },  // 极光小企鹅
      { def: MODELS.DOLL_DEFS[2], x: 0.14,  z: 0.68 },  // 弯月小狐狸
      { def: MODELS.DOLL_DEFS[1], x: 0.96,  z: -0.58 }, // 星光美西螈
      { def: MODELS.DOLL_DEFS[0], x: -0.44, z: -0.02 }, // 瞌睡云朵羊
      { def: MODELS.DOLL_DEFS[0], x: 0.42,  z: -0.78 }, // 瞌睡云朵羊
      { def: MODELS.CAPSULE_DEF,  x: -0.96, z: -0.64 },
      { def: MODELS.CAPSULE_DEF,  x: -0.98, z: -0.06 },
      { def: MODELS.CAPSULE_DEF,  x: 1.04,  z: -0.02 }
    ];

    slots.forEach(function (s, idx) {
      var mesh = MODELS.createDollMesh(s.def);
      var jx = s.x + (Math.random() - 0.5) * 0.05;
      var jz = s.z + (Math.random() - 0.5) * 0.05;
      var rad = (mesh.userData && mesh.userData.radius) || s.def.radius || 0.26;
      var hgt = (mesh.userData && mesh.userData.height) || s.def.height || 0.65;
      var rotY = (idx * 1.15) % (Math.PI * 2);
      mesh.position.set(jx, FLOOR_Y, jz);
      mesh.rotation.set(0, rotY, 0);
      scene.add(mesh);
      toys.push({
        def: s.def,
        mesh: mesh,
        x: jx,
        y: FLOOR_Y,
        z: jz,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: rad,
        height: hgt,
        mass: s.def.mass || 1.0,
        rotY: rotY,
        tiltX: 0,
        tiltZ: 0,
        vTiltX: 0,
        vTiltZ: 0,
        inChute: false,
        collected: false
      });
    });

    // 初始多轮静态分离，确保开局零重叠
    for (var pass = 0; pass < 14; pass++) {
      resolveToyCollisions(0.016, true);
    }
    toys.forEach(function (u) {
      u.mesh.position.set(u.x, u.y, u.z);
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
    dom.btnDropClaw.disabled = paused || state !== 'aiming' || tokensLeft <= 0;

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
    clawPrevX = clawX;
    clawPrevZ = clawZ;
    clawDepth = 0.65;
    clawOpen = 0.65;
    clawTargetOpen = 0.08;
    clawSwayX = 0;
    clawSwayZ = 0;
    clawSwayVelX = 0;
    clawSwayVelZ = 0;
    state = 'aiming';
    paused = false;
    resetAllInputDirs();

    populateToys();
    MODELS.setClawPosition(claw, clawX, clawZ, clawDepth, 0, 0);
    MODELS.setClawOpen(claw, clawOpen);
    dom.startOverlay.classList.add('hidden');
    dom.pauseModal.classList.add('hidden');
    dom.gameOverModal.classList.add('hidden');
    if (dom.coinRewardBanner) dom.coinRewardBanner.classList.add('hidden');
    if (dom.btnPause) {
      dom.btnPause.textContent = '⏸';
      dom.btnPause.setAttribute('aria-pressed', 'false');
      dom.btnPause.title = '暂停游戏 (P / Esc)';
    }
    updateHud();
    startRenderLoop();
  }

  function startDrop() {
    if (paused || state !== 'aiming' || tokensLeft <= 0) return;
    tokensLeft--;
    state = 'dropping';
    phaseTime = 0;
    grabbedToy = null;
    willSlip = false;
    slipTriggered = false;
    AUDIO.playDrop();
    updateHud();
  }

  function renderCoinBanner(coins) {
    if (!dom.coinRewardBanner || !dom.coinRewardIcon || !dom.coinRewardText) return;
    dom.coinRewardBanner.classList.remove('is-earned', 'is-notice');
    if (!coins) {
      dom.coinRewardBanner.classList.add('hidden');
      return;
    }
    var earned = Math.max(0, Math.floor(Number(coins.earned) || 0));
    var balText = (typeof coins.balance === 'number') ? (' · 余额 ' + coins.balance) : '';
    if (earned > 0) {
      var pbText = (coins.pbBonus && coins.pbBonus > 0) ? ('（含新纪录 +' + coins.pbBonus + '）') : '';
      dom.coinRewardIcon.textContent = '🧋';
      dom.coinRewardText.textContent = '本局到账 +' + earned + ' 奶盖币' + pbText + balText;
      dom.coinRewardBanner.classList.add('is-earned');
      dom.coinRewardBanner.classList.remove('hidden');
      return;
    }
    var reason = coins.reason || '';
    var msg = '本局未触发奶盖币发放';
    var icon = 'ℹ️';
    if (reason === 'cooldown') {
      icon = '⏳';
      msg = '冷却中：短时间重复结算暂不重复发放奶盖币';
    } else if (reason === 'daily_cap') {
      msg = '今日全站奶盖币已达每日上限，明天再来赚取';
    } else if (reason === 'game_daily_cap') {
      msg = '本游戏今日奶盖币已达上限，换个游戏可继续赚取';
    } else if (reason === 'below_min_score') {
      msg = '本局分数未达奶盖币发放门槛，再多抓几只吧';
    }
    dom.coinRewardIcon.textContent = icon;
    dom.coinRewardText.textContent = msg + balText;
    dom.coinRewardBanner.classList.add('is-notice');
    dom.coinRewardBanner.classList.remove('hidden');
  }

  function finishRun() {
    state = 'gameover';
    paused = false;
    resetAllInputDirs();
    dom.pauseModal.classList.add('hidden');
    if (dom.btnPause) {
      dom.btnPause.textContent = '⏸';
      dom.btnPause.setAttribute('aria-pressed', 'false');
    }
    AUDIO.playFinish();
    dom.finalScore.textContent = String(score);
    dom.finalRarest.textContent = rarestCaught ? (rarestCaught.rarity + ' · ' + rarestCaught.name) : '差一点就抓到啦';
    dom.finalCatchStreak.textContent = caughtCount + ' 只 · ' + bestStreak + ' 连';
    dom.finalBest.textContent = String(bestScore);
    dom.newRecordBadge.classList.toggle('hidden', !isNewRecord || score <= 0);
    dom.gameOverModal.classList.remove('hidden');

    var submitRes = null;
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function' && score > 0) {
      try {
        submitRes = global.PlayroomStore.submitScore(GAME_ID, score, {
          caught: caughtCount,
          caughtCount: caughtCount,
          rarestName: rarestCaught ? rarestCaught.shortName : '扭蛋',
          bestStreak: bestStreak
        });
      } catch (e) {}
    }
    renderCoinBanner(submitRes && submitRes.coins ? submitRes.coins : null);
  }

  function awardToy(toy) {
    if (toy.collected) return;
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

  // 抓取判定 + 非穿模合爪张角计算（更贴近真实街机抓娃娃机难度）
  function attemptGrab() {
    var best = null;
    var bestDist = 0.28;
    var bestReach = 0.26;
    var grazed = null;
    var grazedDist = 0.44;
    var clawTipY = CLAW_TOP_Y - clawDepth - CLAW_PRONG_LEN;

    for (var i = 0; i < toys.length; i++) {
      var t = toys[i];
      if (t.collected || t.inChute) continue;
      var d = Math.hypot(t.x - clawX, t.z - clawZ);
      var reach = Math.min(0.28, t.radius * 0.88);
      if (d < Math.min(bestDist, reach) && clawTipY <= t.y + t.height + 0.08) {
        bestDist = d;
        bestReach = reach;
        best = t;
      } else if (d < Math.min(grazedDist, t.radius + 0.20) && clawTipY <= t.y + t.height + 0.05) {
        grazedDist = d;
        grazed = t;
      }
    }

    if (best) {
      grabbedToy = best;
      grabbedToy.vx = 0;
      grabbedToy.vy = 0;
      grabbedToy.vz = 0;
      // 保留轻微偏心位移，合爪时收拢到中心，避免穿入爪臂
      grabOffsetX = (best.x - clawX) * 0.45;
      grabOffsetZ = (best.z - clawZ) * 0.45;
      // 爪尖托住玩偶下半身、头顶严格低于黄铜罩底(-0.13)，彻底杜绝头顶/躯干穿模
      clawTargetOpen = Math.max(0.18, Math.min(0.46, -0.02 + best.radius * 1.15));
      grabHangDrop = Math.max(0.66, Math.min(0.96, best.height + 0.16));

      var accuracy = Math.max(0, 1 - (bestDist / Math.max(0.08, bestReach)));
      var holdChance = Math.min(0.86, best.def.grip * (0.28 + Math.pow(accuracy, 1.55) * 0.98));
      willSlip = Math.random() > holdChance;
      // 约 55% 在起吊阶段脱手，45% 在运往出奖口半途滑落，增加街机悬念感
      slipPhase = Math.random() < 0.55 ? 'lift' : 'carry';
      slipCarryThreshold = 0.45 + Math.random() * 0.45;
    } else {
      grabbedToy = null;
      clawTargetOpen = 0.04;
      streak = 0;
      if (grazed) {
        // 偏心擦边抓空：真实拨动玩偶，而不是强行吸上来
        var gx = (grazed.x - clawX) / Math.max(0.01, grazedDist);
        var gz = (grazed.z - clawZ) / Math.max(0.01, grazedDist);
        grazed.vx += gx * 0.85;
        grazed.vz += gz * 0.85;
        grazed.vTiltZ -= gx * 3.2;
        grazed.vTiltX += gz * 3.2;
        showToast('🤏', '差一点点偏心啦，只蹭动了玩偶！');
      } else {
        showToast('💨', '空抓啦！切侧面视角校准一下前后位置～');
      }
      updateHud();
    }
  }

  // 玩偶之间 + 舱壁 + 出奖口护栏 3D 物理碰撞解算（带外观余量防止肢体穿模）
  function resolveToyCollisions(dt, staticOnly) {
    var minX = -1.42, maxX = 1.42, minZ = -1.12, maxZ = 1.12;

    // 1. 玩偶两两弹性分离与推挤倾倒
    for (var i = 0; i < toys.length; i++) {
      var a = toys[i];
      if (a.collected || a === grabbedToy) continue;
      for (var j = i + 1; j < toys.length; j++) {
        var b = toys[j];
        if (b.collected || b === grabbedToy) continue;
        if (Math.abs((a.y + a.height * 0.5) - (b.y + b.height * 0.5)) > (a.height + b.height) * 0.48) continue;
        var dx = b.x - a.x;
        var dz = b.z - a.z;
        var dist = Math.hypot(dx, dz);
        var minDist = (a.radius + b.radius) * 1.18 + 0.06;
        if (dist < minDist) {
          var nx = dist > 0.0001 ? dx / dist : 1;
          var nz = dist > 0.0001 ? dz / dist : 0;
          var overlap = minDist - dist;
          var totalM = a.mass + b.mass;
          var ratioA = b.mass / totalM;
          var ratioB = a.mass / totalM;
          a.x -= nx * overlap * ratioA;
          a.z -= nz * overlap * ratioA;
          b.x += nx * overlap * ratioB;
          b.z += nz * overlap * ratioB;

          if (!staticOnly) {
            var rvx = b.vx - a.vx;
            var rvz = b.vz - a.vz;
            var velAlong = rvx * nx + rvz * nz;
            if (velAlong < 0) {
              var imp = -(1.20) * velAlong / (1 / a.mass + 1 / b.mass);
              a.vx -= (imp / a.mass) * nx;
              a.vz -= (imp / a.mass) * nz;
              b.vx += (imp / b.mass) * nx;
              b.vz += (imp / b.mass) * nz;
              a.vTiltZ += nx * imp * 1.5;
              a.vTiltX -= nz * imp * 1.5;
              b.vTiltZ -= nx * imp * 1.5;
              b.vTiltX += nz * imp * 1.5;
            }
          }
        }
      }
    }

    // 2. 机台内壁与出奖口护栏碰撞
    for (var k = 0; k < toys.length; k++) {
      var t = toys[k];
      if (t.collected || t === grabbedToy) continue;
      var padR = t.radius * 1.12 + 0.02;
      if (t.x < minX + padR) { t.x = minX + padR; if (t.vx < 0) t.vx *= -0.35; }
      if (t.x > maxX - padR) { t.x = maxX - padR; if (t.vx > 0) t.vx *= -0.35; }
      if (t.z < minZ + padR) { t.z = minZ + padR; if (t.vz < 0) t.vz *= -0.35; }
      if (t.z > maxZ - padR) { t.z = maxZ - padR; if (t.vz > 0) t.vz *= -0.35; }

      // 出奖口挡板（高度 2.86 以下时阻挡舱内玩偶误滑入，高空掉落或翻过护栏才会进洞）
      if (!t.inChute && t.y < 2.80) {
        if (t.z > 0.31 - padR && t.x < -0.62 + padR) {
          var penX = (-0.62 + padR) - t.x;
          var penZ = t.z - (0.31 - padR);
          if (penX < penZ) {
            t.x = -0.62 + padR;
            if (t.vx < 0) t.vx *= -0.32;
          } else {
            t.z = 0.31 - padR;
            if (t.vz > 0) t.vz *= -0.32;
          }
        }
      }
    }
  }

  function stepToyPhysics(dt) {
    for (var i = 0; i < toys.length; i++) {
      var t = toys[i];
      if (t.collected || t === grabbedToy) continue;

      // 水平移动与地面阻尼
      t.x += t.vx * dt;
      t.z += t.vz * dt;
      var drag = (t.y <= FLOOR_Y + 0.02 && !t.inChute) ? Math.exp(-7.5 * dt) : Math.exp(-1.2 * dt);
      t.vx *= drag;
      t.vz *= drag;
      if (Math.abs(t.vx) < 0.004) t.vx = 0;
      if (Math.abs(t.vz) < 0.004) t.vz = 0;

      // 判断是否进入出奖口落井
      if (!t.inChute && isOverChute(t.x, t.z) && t.y >= 2.74) {
        t.inChute = true;
      }

      // 重力与落地回弹
      if (t.inChute) {
        t.vy -= 16.5 * dt;
        t.y += t.vy * dt;
        t.tiltZ += 2.2 * dt;
        // 保持在井口内壁范围
        t.x = Math.max(-1.42 + t.radius * 0.6, Math.min(-0.70 - t.radius * 0.5, t.x));
        t.z = Math.max(0.40 + t.radius * 0.5, Math.min(1.12 - t.radius * 0.6, t.z));
        if (t.y <= 1.55) {
          awardToy(t);
          continue;
        }
      } else if (t.y > FLOOR_Y || t.vy !== 0) {
        t.vy -= 15.5 * dt;
        t.y += t.vy * dt;
        if (t.y <= FLOOR_Y) {
          t.y = FLOOR_Y;
          if (t.vy < -1.6) {
            t.vy = -t.vy * 0.24;
            t.vTiltZ += (Math.random() - 0.5) * 2.4;
          } else {
            t.vy = 0;
          }
        }
      }

      // 不倒翁阻尼弹性恢复（撞击后自然摇晃回正）
      t.vTiltX += (-26 * t.tiltX - 5.5 * t.vTiltX) * dt;
      t.vTiltZ += (-26 * t.tiltZ - 5.5 * t.vTiltZ) * dt;
      t.tiltX = Math.max(-0.65, Math.min(0.65, t.tiltX + t.vTiltX * dt));
      t.tiltZ = Math.max(-0.65, Math.min(0.65, t.tiltZ + t.vTiltZ * dt));
    }

    resolveToyCollisions(dt, false);
    resolveToyCollisions(dt, true);
    resolveToyCollisions(dt, true);

    // 同步网格位置与姿态
    for (var j = 0; j < toys.length; j++) {
      var u = toys[j];
      if (u.collected || u === grabbedToy) continue;
      u.mesh.position.set(u.x, u.y, u.z);
      u.mesh.rotation.set(u.tiltX, u.rotY, u.tiltZ);
    }
  }

  function resetAllInputDirs() {
    inputDir.left = false;
    inputDir.right = false;
    inputDir.up = false;
    inputDir.down = false;
    document.querySelectorAll('.dpad-btn.pressed').forEach(function (b) {
      b.classList.remove('pressed');
    });
    if (dom.btnDropClaw) {
      dom.btnDropClaw.classList.remove('pressed');
      if (document.activeElement === dom.btnDropClaw) {
        try { dom.btnDropClaw.blur(); } catch (_) {}
      }
    }
  }

  function canPauseState() {
    return state !== 'idle' && state !== 'gameover';
  }

  function pauseGame(silent) {
    resetAllInputDirs();
    if (!canPauseState() || paused) return;
    paused = true;
    if (dom.btnPause) {
      dom.btnPause.textContent = '▶';
      dom.btnPause.setAttribute('aria-pressed', 'true');
      dom.btnPause.title = '继续游戏 (P / Esc)';
    }
    if (dom.pauseModal) dom.pauseModal.classList.remove('hidden');
    dom.btnDropClaw.disabled = true;
    if (!silent) AUDIO.playUiClick();
  }

  function resumeGame(silent) {
    if (!paused) return;
    paused = false;
    if (dom.btnPause) {
      dom.btnPause.textContent = '⏸';
      dom.btnPause.setAttribute('aria-pressed', 'false');
      dom.btnPause.title = '暂停游戏 (P / Esc)';
    }
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    last = performance.now();
    updateHud();
    startRenderLoop();
    if (!silent) AUDIO.playUiClick();
  }

  function togglePause() {
    if (paused) {
      resumeGame(false);
    } else if (canPauseState()) {
      pauseGame(false);
    }
  }

  function stopRenderLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startRenderLoop() {
    if (disposed || document.hidden || rafId) return;
    last = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function disposeWebGLResources() {
    if (disposed) return;
    disposed = true;
    stopRenderLoop();
    try {
      scene.traverse(function (obj) {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (var i = 0; i < mats.length; i++) {
            var mat = mats[i];
            if (!mat) continue;
            for (var key in mat) {
              if (mat[key] && mat[key].isTexture && typeof mat[key].dispose === 'function') {
                mat[key].dispose();
              }
            }
            if (typeof mat.dispose === 'function') mat.dispose();
          }
        }
      });
      renderer.dispose();
    } catch (e) {}
  }

  // 绑定方向按钮 & 键盘
  document.querySelectorAll('.dpad-btn').forEach(function (btn) {
    var dir = btn.getAttribute('data-dir');
    var on = function (e) {
      e.preventDefault();
      if (paused) return;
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
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.code === 'Escape' && dom.shelfModal && !dom.shelfModal.classList.contains('hidden')) {
        e.preventDefault();
        dom.shelfModal.classList.add('hidden');
        return;
      }
      if (canPauseState()) {
        e.preventDefault();
        togglePause();
        return;
      }
    }
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (paused) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputDir.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputDir.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputDir.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputDir.down = true;
    if (e.code === 'Space' && state === 'aiming') { e.preventDefault(); startDrop(); }
    if (e.code === 'KeyC') toggleCam();
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputDir.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputDir.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputDir.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputDir.down = false;
  });
  window.addEventListener('blur', function () {
    resetAllInputDirs();
    if (canPauseState() && !paused) pauseGame(true);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      resetAllInputDirs();
      if (canPauseState() && !paused) pauseGame(true);
      stopRenderLoop();
    } else if (!disposed) {
      startRenderLoop();
    }
  });
  window.addEventListener('pagehide', disposeWebGLResources);

  function toggleCam() {
    AUDIO.playUiClick();
    camSideView = !camSideView;
    camTargetYaw = camSideView ? 1.42 : 0.0;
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
  if (dom.btnPause) dom.btnPause.onclick = togglePause;
  if (dom.btnResume) dom.btnResume.onclick = function () { resumeGame(false); };
  if (dom.btnPauseRestart) dom.btnPauseRestart.onclick = function () { AUDIO.playUiClick(); startNewRun(); };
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
        t.radius = upgraded.userData.radius || t.radius;
        t.height = upgraded.userData.height || t.height;
        scene.remove(t.mesh);
        scene.add(upgraded);
        t.mesh = upgraded;
      }
    });
    for (var pass = 0; pass < 10; pass++) {
      resolveToyCollisions(0.016, true);
    }
  });

  var last = performance.now();
  function tick(now) {
    rafId = 0;
    if (disposed || document.hidden) return;
    rafId = requestAnimationFrame(tick);
    var dt = Math.min(0.035, Math.max(0, (now - last) / 1000));
    last = now;
    if (paused) {
      renderer.render(scene, camera);
      return;
    }

    clawPrevX = clawX;
    clawPrevZ = clawZ;

    // 摇杆倾斜反馈
    var joyX = (inputDir.right ? 1 : 0) - (inputDir.left ? 1 : 0);
    var joyZ = (inputDir.down ? 1 : 0) - (inputDir.up ? 1 : 0);
    cabinet.userData.joystick.rotation.z = -joyX * 0.28;
    cabinet.userData.joystick.rotation.x = joyZ * 0.28;

    if (state === 'aiming') {
      var spd = 1.48;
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
      clawOpen = Math.min(0.95, clawOpen + dt * 1.7);
      clawDepth = Math.min(CLAW_MAX_DEPTH, clawDepth + dt * 1.62);
      var headY = CLAW_TOP_Y - clawDepth;
      var tipY = headY - CLAW_PRONG_LEN;
      var hitSolidToy = false;

      // 物理下爪检测：爪头罩底距离玩偶头顶留 0.16 安全隙即停爪合拢（绝不插进头顶）；偏心擦碰推开旁侧玩偶
      for (var i = 0; i < toys.length; i++) {
        var t = toys[i];
        if (t.collected || t.inChute) continue;
        var hd = Math.hypot(t.x - clawX, t.z - clawZ);
        var toyTop = t.y + t.height;
        if (hd < t.radius * 0.90 && headY - 0.16 <= toyTop) {
          clawDepth = Math.min(CLAW_MAX_DEPTH, Math.max(0.65, CLAW_TOP_Y - (toyTop + 0.16)));
          hitSolidToy = true;
          t.vTiltZ += (t.x - clawX) * 2.2;
          t.vTiltX -= (t.z - clawZ) * 2.2;
          break;
        } else if (hd >= t.radius * 0.90 && hd < t.radius + 0.28 && tipY <= toyTop - 0.04) {
          var nx = (t.x - clawX) / Math.max(0.01, hd);
          var nz = (t.z - clawZ) / Math.max(0.01, hd);
          t.vx += nx * 2.2 * dt;
          t.vz += nz * 2.2 * dt;
          t.vTiltZ -= nx * 3.5 * dt;
          t.vTiltX += nz * 3.5 * dt;
        }
      }

      if (hitSolidToy || clawDepth >= CLAW_MAX_DEPTH) {
        state = 'clamping';
        phaseTime = 0;
        AUDIO.playClamp();
        attemptGrab();
      }
    } else if (state === 'clamping') {
      phaseTime += dt;
      // 平滑收爪到贴合玩偶半径的目标张角，绝不穿模
      if (clawOpen > clawTargetOpen) {
        clawOpen = Math.max(clawTargetOpen, clawOpen - dt * 1.9);
      } else {
        clawOpen = Math.min(clawTargetOpen, clawOpen + dt * 1.2);
      }
      if (grabbedToy) {
        // 合爪时三根爪臂将玩偶向中心扶正并托稳
        grabOffsetX *= Math.exp(-6.5 * dt);
        grabOffsetZ *= Math.exp(-6.5 * dt);
        grabbedToy.x = clawX + grabOffsetX;
        grabbedToy.z = clawZ + grabOffsetZ;
        grabbedToy.mesh.position.set(grabbedToy.x, grabbedToy.y, grabbedToy.z);
      }
      if (phaseTime >= 0.56) {
        state = 'lifting';
        phaseTime = 0;
      }
    } else if (state === 'lifting') {
      phaseTime += dt;
      clawDepth = Math.max(0.65, clawDepth - dt * 1.26);
      if (grabbedToy) {
        var swayShiftX = Math.sin(clawSwayX) * 0.42;
        var swayShiftZ = Math.sin(clawSwayZ) * 0.42;
        grabOffsetX *= Math.exp(-4.0 * dt);
        grabOffsetZ *= Math.exp(-4.0 * dt);
        grabbedToy.x = clawX + grabOffsetX + swayShiftX;
        grabbedToy.z = clawZ + grabOffsetZ + swayShiftZ;
        grabbedToy.y = Math.max(FLOOR_Y, CLAW_TOP_Y - clawDepth - grabHangDrop);
        var wobble = Math.sin(phaseTime * 12) * (willSlip ? 0.22 : 0.07);
        grabbedToy.mesh.position.set(grabbedToy.x, grabbedToy.y, grabbedToy.z);
        grabbedToy.mesh.rotation.set(clawSwayZ * 0.75, grabbedToy.rotY, clawSwayX * 0.75 + wobble);

        if (willSlip && slipPhase === 'lift' && !slipTriggered && clawDepth < 1.24) {
          slipTriggered = true;
          clawOpen = Math.min(0.74, clawOpen + 0.24);
          grabbedToy.vx = (grabOffsetX * 3.8) + (Math.random() - 0.5) * 0.7;
          grabbedToy.vz = (grabOffsetZ * 3.8) + (Math.random() - 0.5) * 0.7;
          grabbedToy.vy = -0.35;
          grabbedToy.vTiltZ = (Math.random() - 0.5) * 4.5;
          grabbedToy.vTiltX = (Math.random() - 0.5) * 4.5;
          grabbedToy = null;
          streak = 0;
          AUDIO.playSlip();
          showToast('😅', '起吊滑手啦！重心没对准，再微调一下！');
          updateHud();
        }
      }
      if (clawDepth <= 0.65) {
        state = grabbedToy ? 'carrying' : 'releasing';
        phaseTime = 0;
      }
    } else if (state === 'carrying') {
      phaseTime += dt;
      var tx = CHUTE_X - clawX;
      var tz = CHUTE_Z - clawZ;
      var d = Math.hypot(tx, tz);
      if (d > 0.04) {
        var step = Math.min(d, 1.50 * dt);
        clawX += (tx / d) * step;
        clawZ += (tz / d) * step;
        if (grabbedToy) {
          var cWobble = Math.sin(phaseTime * 13) * (willSlip ? 0.24 : 0.06);
          grabbedToy.x = clawX + grabOffsetX + Math.sin(clawSwayX) * 0.42;
          grabbedToy.z = clawZ + grabOffsetZ + Math.sin(clawSwayZ) * 0.42;
          grabbedToy.y = CLAW_TOP_Y - clawDepth - grabHangDrop;
          grabbedToy.mesh.position.set(grabbedToy.x, grabbedToy.y, grabbedToy.z);
          grabbedToy.mesh.rotation.set(clawSwayZ * 0.8, grabbedToy.rotY, clawSwayX * 0.8 + cWobble);

          // 运送半途滑落（离出奖口还有距离时触发，防止白白掉进洞）
          if (willSlip && slipPhase === 'carry' && !slipTriggered && !isOverChute(grabbedToy.x, grabbedToy.z) && d < slipCarryThreshold + 0.55) {
            slipTriggered = true;
            clawOpen = Math.min(0.76, clawOpen + 0.26);
            grabbedToy.vx = (tx / Math.max(0.01, d)) * 0.35 + (Math.random() - 0.5) * 0.5;
            grabbedToy.vz = (tz / Math.max(0.01, d)) * 0.35 + (Math.random() - 0.5) * 0.5;
            grabbedToy.vy = -0.45;
            grabbedToy.vTiltZ = (Math.random() - 0.5) * 5.0;
            grabbedToy.vTiltX = (Math.random() - 0.5) * 5.0;
            grabbedToy = null;
            streak = 0;
            AUDIO.playSlip();
            showToast('😱', '半路晃掉啦！稀有玩偶更沉，要正中头顶才稳！');
            updateHud();
          }
        }
      } else {
        state = 'releasing';
        phaseTime = 0;
      }
    } else if (state === 'releasing') {
      phaseTime += dt;
      clawOpen = Math.min(0.88, clawOpen + dt * 2.4);
      // 真实松爪物理落入出奖口（而非凭空消失）
      if (grabbedToy && phaseTime > 0.14) {
        var dropToy = grabbedToy;
        grabbedToy = null;
        dropToy.inChute = true;
        dropToy.vx = 0;
        dropToy.vz = 0;
        dropToy.vy = -0.6;
      }
      if (phaseTime >= 0.72) {
        if (tokensLeft <= 0) {
          // 等待出奖口中的玩偶结算完成再弹结束窗
          var anyFallingInChute = toys.some(function (t) { return !t.collected && t.inChute; });
          if (!anyFallingInChute) finishRun();
        } else {
          state = 'aiming';
          updateHud();
        }
      }
    }

    // 爪头真实钟摆惯性物理（随小车加减速自然晃动）
    var moveVx = (clawX - clawPrevX) / Math.max(0.004, dt);
    var moveVz = (clawZ - clawPrevZ) / Math.max(0.004, dt);
    var targetSwayX = Math.max(-0.26, Math.min(0.26, -moveVx * 0.11));
    var targetSwayZ = Math.max(-0.26, Math.min(0.26, moveVz * 0.11));
    clawSwayVelX += ((targetSwayX - clawSwayX) * 28 - clawSwayVelX * 5.2) * dt;
    clawSwayVelZ += ((targetSwayZ - clawSwayZ) * 28 - clawSwayVelZ * 5.2) * dt;
    clawSwayX += clawSwayVelX * dt;
    clawSwayZ += clawSwayVelZ * dt;

    // 执行全体玩偶 3D 物理更新
    stepToyPhysics(dt);

    MODELS.setClawPosition(claw, clawX, clawZ, clawDepth, clawSwayX, clawSwayZ);
    MODELS.setClawOpen(claw, clawOpen);

    // 相机平滑过渡（正视图完全摆正，无歪斜透视）
    camYaw += (camTargetYaw - camYaw) * Math.min(1, dt * 6.5);
    var dist = (dom.host.clientWidth < 560) ? 9.6 : 8.1;
    camera.position.set(Math.sin(camYaw) * dist, 3.95, Math.cos(camYaw) * dist);
    camera.lookAt(0, 3.30, 0);

    renderer.render(scene, camera);
  }
  startRenderLoop();
})(window);
