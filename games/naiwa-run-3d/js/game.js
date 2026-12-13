/* 奶蛙快跑 · 主循环、角色物理、狂笑暴走、追兵判定与全端 UI 控制 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;
  var C = SR.CONFIG;

  var dom = {};
  var renderer = null;
  var scene = null;
  var camera = null;
  var dirLight = null;
  var hemiLight = null;
  var previewSpot = null;

  var lowQuality = false;
  var state = 'menu'; // menu | wardrobe | intro | play | pause | revive | over
  var introTimer = 0;

  var activeChar = null;
  var hatMesh = null; // 戴在头上的 3D 雷锋帽护盾
  var loadingSkinId = null;

  // 跑酷状态
  var player = {
    lane: 1,
    targetLane: 1,
    x: 0,
    y: 0,
    z: 0,
    vy: 0,
    grounded: true,
    slideTimer: 0,
    fastFall: false,
    phase: 0,
    lastStepSide: -1,
    invuln: 0,
    prevX: 0,
    prevZ: 0,
    terrain: 'snow',
    flipJump: false,
    jumpStartY: 0,
    jumpPeakVy: 0,
    laneVel: 0,
    earlyJumpTimer: 0,
    vineSwinging: false,
    vineSwingAngle: 0,
    vineSwingVel: 0,
    vinePrevAngle: 0,
    vineCameraBlend: 0,
    lastFallSafePos: null,
    lastCrashReason: ''
  };

  var run = {
    speed: C.SPEED_START,
    distance: 0,
    score: 0,
    coins: 0,
    coinCombo: 0,
    potatoes: 0,
    deepDist: 0,
    iceDist: 0,
    footprints: 0,
    rages: 0,
    smashed: 0,
    slides: 0,
    near: 0,
    time: 0,
    biomeIdx: 0,
    nextMilestoneIdx: 0,
    rageTimer: 0,
    rageWaveTimer: 0,
    magnetTimer: 0,
    bootsTimer: 0,
    hasHat: false,
    revivesUsed: 0,
    chaserDist: C.CHASER_FAR,
    dangerTimer: 0
  };

  // 相机与震屏
  var camPos = new THREE.Vector3(2.0, 1.85, 3.6);
  var camLook = new THREE.Vector3(0.35, 0.72, -0.8);
  var shakeAmt = 0;
  var previewYaw = 0.25;
  var draggingWardrobe = false;
  var dragLastX = 0;

  // 界面状态
  var wardrobeTab = 'skins'; // skins | prints
  var wardrobeIdx = 0;
  var reviveCountdown = 5.0;
  var currentSkinObj = C.SKINS[0];
  var globalTime = 0;
  var lastFrameMs = 0;
  var fpsFrames = 0;
  var fpsAccum = 0;
  var currentFps = 60;
  var toastTimer = null;
  var bannerTimer = null;
  var footLVec = new THREE.Vector3();
  var footRVec = new THREE.Vector3();
  var vfxPosScratch = { x: 0, y: 0, z: 0 };
  var vfxStateScratch = { pos: vfxPosScratch, laneVel: 0, speed: 12, isLaughing: false, isVineSwinging: false };
  var spPlayerScratch = {
    x: 0, y: 0, z: 0, vy: 0,
    grounded: true, sliding: false, slideTimer: 0,
    targetLane: 1, jumpPressed: false
  };
  var actionHintLastText = '';
  var actionHintLastMode = '';
  var runSubmitted = false;

  // ------------------------------------------------------------------
  // 工具与 DOM 缓存
  // ------------------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------------- 全站统一【奶盖】钱包工具 ----------------
  function getWalletBalance() {
    if (global.PlayroomStore && typeof global.PlayroomStore.getBalance === 'function') {
      return Math.max(0, Math.floor(Number(global.PlayroomStore.getBalance()) || 0));
    }
    return 0;
  }

  function fmtCoins(n) {
    if (global.PlayroomStore && typeof global.PlayroomStore.formatCoins === 'function') {
      return global.PlayroomStore.formatCoins(n);
    }
    return String(Math.max(0, Math.floor(Number(n) || 0)));
  }

  function fmtExact(n) {
    return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString();
  }

  function naigaiSvg(size) {
    if (global.PlayroomStore && typeof global.PlayroomStore.getNaigaiIconSvg === 'function') {
      return global.PlayroomStore.getNaigaiIconSvg(size || 18);
    }
    return '🧋';
  }

  function hydrateNaigaiIcons() {
    var slots = document.querySelectorAll('.naigai-icon-slot');
    for (var i = 0; i < slots.length; i++) {
      var sz = Number(slots[i].getAttribute('data-size')) || 18;
      slots[i].innerHTML = naigaiSvg(sz);
    }
  }

  function detectQuality() {
    var q = SR.Save.data.settings.quality || 'auto';
    if (q === 'low') return true;
    if (q === 'high') return false;
    var cores = navigator.hardwareConcurrency || 4;
    var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    return isMobile && cores <= 4;
  }

  function buildPlayerHat() {
    var g = new THREE.Group();
    var green = new THREE.MeshStandardMaterial({ color: 0x3b6344, roughness: 0.85 });
    var fur = new THREE.MeshStandardMaterial({ color: 0x8c735a, roughness: 0.95 });
    var red = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.65 });
    var crown = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), green);
    crown.scale.set(1, 0.78, 1); g.add(crown);
    var flapL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), fur);
    flapL.position.set(0.22, -0.05, 0); g.add(flapL);
    var flapR = flapL.clone(); flapR.position.x = -0.22; g.add(flapR);
    var front = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.1), fur);
    front.position.set(0, 0.04, 0.2); g.add(front);
    var star = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), red);
    star.position.set(0, 0.06, 0.26); g.add(star);
    g.visible = false;
    return g;
  }

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    dom.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('show');
      dom.toast.classList.add('hidden');
    }, 2000);
  }

  function showCenterBanner(title, sub, kind) {
    if (!dom.centerBanner) return;
    dom.bannerTitle.textContent = title;
    dom.bannerSub.textContent = sub || '';
    dom.centerBanner.className = 'center-banner ' + (kind || '');
    dom.centerBanner.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      dom.centerBanner.classList.add('hidden');
    }, 1900);
  }

  function spawnFloatText(text, colorClass) {
    if (!dom.floatLayer) return;
    var el = document.createElement('div');
    el.className = 'float-tip ' + (colorClass || '');
    el.textContent = text;
    el.style.left = (42 + Math.random() * 16) + '%';
    el.style.top = (36 + Math.random() * 10) + '%';
    dom.floatLayer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 950);
  }

  function setActionHint(text, mode) {
    if (!dom.actionHintPill) return;
    var nextText = text || '';
    var nextMode = mode || '';
    if (nextText === actionHintLastText && nextMode === actionHintLastMode) return;
    actionHintLastText = nextText;
    actionHintLastMode = nextMode;
    if (!nextText) {
      dom.actionHintPill.classList.add('hidden');
      return;
    }
    dom.actionHintPill.textContent = nextText;
    dom.actionHintPill.className = 'action-hint-pill' + (nextMode ? (' ' + nextMode) : '');
  }

  // ------------------------------------------------------------------
  // 场景初始化与皮肤切换
  // ------------------------------------------------------------------
  function initThree() {
    lowQuality = detectQuality();
    var canvas = dom.canvas;
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !lowQuality,
      powerPreference: 'high-performance'
    });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = !lowQuality;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(C.BIOMES[0].fog);
    scene.fog = new THREE.FogExp2(C.BIOMES[0].fog, 0.0115);

    camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.2, 240);

    hemiLight = new THREE.HemisphereLight(0xdceeff, 0x6c87a6, 0.52);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xfff6e3, 0.66);
    dirLight.position.set(14, 24, 12);
    if (!lowQuality) {
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.set(1024, 1024);
      dirLight.shadow.camera.near = 2;
      dirLight.shadow.camera.far = 75;
      dirLight.shadow.camera.left = -14;
      dirLight.shadow.camera.right = 14;
      dirLight.shadow.camera.top = 24;
      dirLight.shadow.camera.bottom = -14;
    }
    scene.add(dirLight);
    scene.add(dirLight.target);

    previewSpot = new THREE.PointLight(0xffe5b8, 0, 12);
    scene.add(previewSpot);

    SR.Effects.init(scene, { lowQuality: lowQuality });
    if (SR.LaughTrailVFX && typeof SR.LaughTrailVFX.init === 'function') {
      SR.LaughTrailVFX.init(scene, { lowQuality: lowQuality });
    }
    if (SR.Setpieces && typeof SR.Setpieces.init === 'function') {
      SR.Setpieces.init(scene, { lowQuality: lowQuality });
    }
    SR.World.init(scene, { lowQuality: lowQuality });

    hatMesh = buildPlayerHat();
    resize();
  }

  function resize() {
    if (!renderer || !camera) return;
    var w = global.innerWidth || 960;
    var h = global.innerHeight || 540;
    var maxDpr = lowQuality ? 1.25 : 2.0;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, maxDpr));
    renderer.setSize(w, h, false);
    var aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    // 竖屏窄屏自动加宽垂直视角，保证三道与脚印清晰入镜
    camera.fov = aspect < 0.85 ? 62 : (aspect < 1.15 ? 57 : 50);
    camera.updateProjectionMatrix();
  }

  function loadSkinModel(skinId) {
    if (loadingSkinId === skinId && activeChar && activeChar.id === skinId) {
      return Promise.resolve(activeChar);
    }
    loadingSkinId = skinId;
    currentSkinObj = C.SKINS.find(function (s) { return s.id === skinId; }) || C.SKINS[0];
    if (dom.wardrobeLoading) dom.wardrobeLoading.classList.remove('hidden');

    return SR.Models.create(skinId, { lowQuality: lowQuality }).then(function (ch) {
      if (loadingSkinId !== skinId) return ch;
      if (activeChar) scene.remove(activeChar.group);
      activeChar = ch;
      scene.add(activeChar.group);
      if (hatMesh) {
        if (hatMesh.parent) hatMesh.parent.remove(hatMesh);
        activeChar.body.add(hatMesh);
        hatMesh.position.set(0, 1.12, 0.03);
        hatMesh.visible = (state === 'play' || state === 'pause' || state === 'revive') && run.hasHat;
      }
      syncCharTransformForState();
      if (dom.wardrobeLoading) dom.wardrobeLoading.classList.add('hidden');
      return activeChar;
    });
  }

  function syncCharTransformForState() {
    if (!activeChar) return;
    if (state === 'menu') {
      activeChar.group.position.set(0, 0, -0.5);
      activeChar.group.rotation.y = 0.35;
    } else if (state === 'wardrobe') {
      activeChar.group.position.set(0, 0, -0.5);
      activeChar.group.rotation.y = previewYaw;
    } else if (state === 'play' || state === 'pause' || state === 'revive' || state === 'over') {
      activeChar.group.position.set(player.x, player.y, player.z);
      activeChar.group.rotation.y = Math.PI;
    }
  }

  // ------------------------------------------------------------------
  // 跑酷开始与状态重置
  // ------------------------------------------------------------------
  function resetRunState() {
    player.lane = 1;
    player.targetLane = 1;
    player.x = 0;
    player.y = 0;
    player.z = 0;
    player.vy = 0;
    player.grounded = true;
    player.slideTimer = 0;
    player.fastFall = false;
    player.phase = 0;
    player.lastStepSide = -1;
    player.invuln = 0;
    player.prevX = 0;
    player.prevZ = 0;
    player.terrain = 'plank';
    player.flipJump = false;
    player.laneVel = 0;
    player.earlyJumpTimer = 0;
    player.vineSwinging = false;
    player.vineSwingAngle = 0;
    player.vineSwingVel = 0;
    player.vinePrevAngle = 0;
    player.vineCameraBlend = 0;
    player.lastFallSafePos = null;
    player.lastCrashReason = '';

    run.speed = C.SPEED_START;
    run.distance = 0;
    run.score = 0;
    run.coins = 0;
    run.coinCombo = 0;
    run.potatoes = 0;
    run.deepDist = 0;
    run.iceDist = 0;
    run.footprints = 0;
    run.rages = 0;
    run.smashed = 0;
    run.slides = 0;
    run.near = 0;
    run.time = 0;
    run.biomeIdx = 0;
    run.nextMilestoneIdx = 0;
    run.rageTimer = 0;
    run.rageWaveTimer = 0;
    run.magnetTimer = 0;
    run.bootsTimer = 0;
    run.hasHat = false;
    run.revivesUsed = 0;
    run.chaserDist = C.CHASER_FAR;
    run.dangerTimer = 0;
    runSubmitted = false;

    setActionHint('', '');
    if (hatMesh) hatMesh.visible = false;
    SR.Effects.clearRunEffects();
    if (SR.LaughTrailVFX && typeof SR.LaughTrailVFX.reset === 'function') {
      SR.LaughTrailVFX.reset();
    }
    if (SR.Setpieces && typeof SR.Setpieces.clearAll === 'function') {
      SR.Setpieces.clearAll();
    }
    SR.World.reset();
    SR.Audio.stopRageLaugh();
    SR.Audio.playSlideLoop(false);
    SR.Audio.setRageBgm(false);

    var b0 = C.BIOMES[0];
    scene.background.setHex(b0.fog);
    scene.fog.color.setHex(b0.fog);
  }

  function startPlay(skipIntro) {
    SR.Audio.unlock();
    SR.Audio.startBgm();
    hideAllModals();
    resetRunState();
    if (skipIntro) {
      state = 'play';
      syncCharTransformForState();
      camPos.set(0, 3.25, 6.4);
      camLook.set(0, 0.9, -9);
      SR.Input.setActive(true);
      dom.hud.classList.remove('hidden');
      if (SR.Save.data.settings.tutorial) {
        showCenterBanner('踩雪冲刺开始！', '左右划/AD变道 · 上跳 · 下滑犁雪沟', 'info');
        SR.Save.data.settings.tutorial = false;
        SR.Save.saveSoon();
      }
    } else {
      state = 'intro';
      introTimer = 0;
      SR.Input.setActive(false);
      SR.Audio.playYetiRoar();
      showCenterBanner('偷吃红薯被发现啦！', '暴走大雪怪和巨型雪球追来啦！', 'warn');
    }
    updateHud();
  }

  // ------------------------------------------------------------------
  // 动作指令（变道 / 跳跃 / 滑铲）
  // ------------------------------------------------------------------
  function handleInputAction(act) {
    if (state !== 'play') return;
    if (act === 'left') {
      if (player.targetLane > 0) {
        player.targetLane--;
        if (!player.vineSwinging) SR.Audio.playStep(player.terrain, -1);
      }
    } else if (act === 'right') {
      if (player.targetLane < 2) {
        player.targetLane++;
        if (!player.vineSwinging) SR.Audio.playStep(player.terrain, 1);
      }
    } else if (act === 'jump') {
      // 提前 0.3s 宽容跳跃缓冲：靠近冰窟起跳或藤蔓后半段花式腾空均可顺手触发
      var earlyBuf = (C.SETPIECES && C.SETPIECES.VINE_EARLY_JUMP_BUFFER) || 0.32;
      player.earlyJumpTimer = earlyBuf;
      if (SR.Setpieces && typeof SR.Setpieces.triggerVineAction === 'function') {
        SR.Setpieces.triggerVineAction();
      }
      if (!player.vineSwinging && player.grounded) {
        var boots = run.bootsTimer > 0;
        player.vy = boots ? C.JUMP_V * 1.32 : C.JUMP_V;
        player.grounded = false;
        player.slideTimer = 0;
        player.fastFall = false;
        player.flipJump = boots;
        player.jumpStartY = player.y;
        player.jumpPeakVy = player.vy;
        SR.Audio.playSlideLoop(false);
        SR.Audio.playJump(boots);
        var inChasm = SR.Setpieces && typeof SR.Setpieces.isInsideChasm === 'function' && SR.Setpieces.isInsideChasm(player.z, 0.5);
        if (!inChasm && (player.terrain === 'deep' || player.terrain === 'snow' || run.rageTimer > 0)) {
          SR.SnowCanvas.stampCrater(player.x, player.z, 0.48, player.terrain === 'deep', run.rageTimer > 0);
          SR.Effects.burstSnow(player.x, 0.08, player.z, 10, 2.8, 3.6, run.rageTimer > 0 ? 'fire' : 'snow');
        }
      }
    } else if (act === 'slide') {
      if (player.vineSwinging) return;
      if (!player.grounded) {
        player.vy = Math.min(player.vy, -24);
        player.fastFall = true;
        player.slideTimer = C.SLIDE_TIME;
        run.slides++;
      } else if (player.slideTimer <= 0.15) {
        player.slideTimer = C.SLIDE_TIME;
        run.slides++;
        SR.Audio.playSlideLoop(true, player.terrain);
      }
    }
  }

  // ------------------------------------------------------------------
  // 狂笑暴走触发（暖宝宝 / 积分里程碑）
  // ------------------------------------------------------------------
  function triggerRage(reason) {
    var wasRage = run.rageTimer > 0;
    run.rageTimer = C.RAGE_TIME;
    run.rageWaveTimer = 0.05;
    run.rages++;
    // 震飞身后追兵到安全距离，解除贴背危险
    run.chaserDist = Math.max(run.chaserDist, C.CHASER_RAGE_KNOCK);
    run.dangerTimer = 0;
    setDangerUi(false);

    SR.Effects.spawnShockwave(player.x, player.z, 8.5);
    if (wasRage && SR.LaughTrailVFX && typeof SR.LaughTrailVFX.triggerBurst === 'function') {
      vfxPosScratch.x = player.x;
      vfxPosScratch.y = player.y;
      vfxPosScratch.z = player.z;
      SR.LaughTrailVFX.triggerBurst(vfxPosScratch, {
        laneVel: player.laneVel,
        speed: run.speed * C.RAGE_FACTOR,
        isVineSwinging: player.vineSwinging
      });
    }
    if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.32);

    if (!wasRage) {
      SR.Audio.startRageLaugh(currentSkinObj.laughRate || 1.0);
      SR.Audio.setRageBgm(true);
    }
    showCenterBanner('🔥 暖炉狂笑暴走！', (reason ? reason + ' · ' : '') + '脚底融雪飞驰 · 魔性大笑震碎雪人圆木！', 'rage');
  }

  function setDangerUi(on) {
    if (!dom.dangerOverlay) return;
    if (on) dom.dangerOverlay.classList.remove('hidden');
    else dom.dangerOverlay.classList.add('hidden');
  }

  function nearestLaneIndex(x) {
    var best = 1;
    var bestDist = 999;
    for (var i = 0; i < C.LANES.length; i++) {
      var d = Math.abs(x - C.LANES[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  function handleSetpieceObstacleHit(spRes, isRage) {
    var hp = spRes.hitPos || { x: player.x, y: 0, z: player.z };
    var debrisKind = spRes.kind === 'rolling_snowball' ? 'snowman' : 'low_log';

    if (isRage) {
      if (SR.Setpieces && typeof SR.Setpieces.smashObstacle === 'function') {
        SR.Setpieces.smashObstacle(spRes.setpieceId);
      }
      run.smashed++;
      run.score += C.SMASH_SCORE;
      SR.Audio.playSmash();
      SR.Effects.spawnSmashDebris(hp.x, 0, hp.z, debrisKind);
      if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.22);
      spawnFloatText('💥 狂笑震碎 +' + C.SMASH_SCORE, 'gold');
      return false;
    }

    if (player.invuln > 0) {
      if (SR.Setpieces && typeof SR.Setpieces.smashObstacle === 'function') {
        SR.Setpieces.smashObstacle(spRes.setpieceId);
      }
      SR.Effects.spawnSmashDebris(hp.x, 0, hp.z, debrisKind);
      return false;
    }

    if (run.hasHat) {
      run.hasHat = false;
      if (hatMesh) hatMesh.visible = false;
      player.invuln = 1.4;
      if (SR.Setpieces && typeof SR.Setpieces.smashObstacle === 'function') {
        SR.Setpieces.smashObstacle(spRes.setpieceId);
      }
      SR.Audio.playSmash();
      SR.Effects.spawnSmashDebris(hp.x, 0, hp.z, debrisKind);
      if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.25);
      showCenterBanner('🧢 雷锋帽挡下一劫！', '护盾碎裂，继续稳住向前冲！', 'info');
      return false;
    }

    if (spRes.isSideGraze && run.dangerTimer <= 0) {
      if (SR.Setpieces && typeof SR.Setpieces.smashObstacle === 'function') {
        SR.Setpieces.smashObstacle(spRes.setpieceId);
      }
      player.invuln = 0.85;
      run.speed = Math.max(C.SPEED_START * 0.88, run.speed * 0.82);
      run.dangerTimer = C.CHASER_DANGER_TIME;
      run.chaserDist = C.CHASER_NEAR;
      setDangerUi(true);
      SR.Audio.playStumble();
      SR.Audio.playYetiRoar();
      SR.Effects.spawnSmashDebris(hp.x, 0, hp.z, debrisKind);
      if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.35);
      showCenterBanner('⚠️ 擦撞雪障！', '雪怪带着巨型雪球贴到背后喘气啦！', 'warn');
      return false;
    }

    triggerCrash(spRes.kind === 'cracked_ice' ? 'ice' : 'obstacle');
    return true;
  }

  // ------------------------------------------------------------------
  // 物理与玩法主更新
  // ------------------------------------------------------------------
  function updatePlay(dt) {
    run.time += dt;
    var act;
    while ((act = SR.Input.pop()) !== null) handleInputAction(act);

    // 速度推进与地形倍率
    var targetBase = Math.min(C.SPEED_MAX, C.SPEED_START + run.time * C.SPEED_RAMP);
    run.speed = lerp(run.speed, targetBase, Math.min(1, dt * 3));

    var isRage = run.rageTimer > 0;
    if (isRage) {
      run.rageTimer -= dt;
      run.rageWaveTimer -= dt;
      if (run.rageWaveTimer <= 0) {
        run.rageWaveTimer = 0.85;
        SR.Effects.spawnShockwave(player.x, player.z, 6.2);
      }
      if (run.rageTimer <= 0) {
        run.rageTimer = 0;
        SR.Audio.stopRageLaugh();
        SR.Audio.setRageBgm(false);
      }
    }
    if (run.magnetTimer > 0) run.magnetTimer = Math.max(0, run.magnetTimer - dt);
    if (run.bootsTimer > 0) run.bootsTimer = Math.max(0, run.bootsTimer - dt);
    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.earlyJumpTimer > 0) player.earlyJumpTimer = Math.max(0, player.earlyJumpTimer - dt);

    player.terrain = SR.World.getTerrainAt(player.x, player.z);
    var terrainMult = 1.0;
    if (isRage) {
      terrainMult = C.RAGE_FACTOR;
    } else if (player.grounded && !player.vineSwinging) {
      if (player.terrain === 'deep') terrainMult = C.DEEP_SNOW_FACTOR;
      else if (player.terrain === 'ice') terrainMult = C.ICE_FACTOR;
    }

    var effSpeed = run.speed * terrainMult;
    player.prevX = player.x;
    player.prevZ = player.z;
    var prevPhase = player.phase;
    var groundY = 0;
    var lean = 0;

    if (!player.vineSwinging) {
      player.z -= effSpeed * dt;

      // 变道（冰面滑冰带惯性飘逸）
      var targetX = C.LANES[player.targetLane];
      var laneLerp = (player.grounded && player.terrain === 'ice' && !isRage)
        ? (1 - Math.exp(-C.LANE_SWITCH_SPEED * C.ICE_LANE_DRIFT * dt))
        : (1 - Math.exp(-C.LANE_SWITCH_SPEED * dt));
      var dxMove = (targetX - player.x) * laneLerp;
      player.x += dxMove;
      lean = clamp(-dxMove * 1.35, -0.32, 0.32);

      // 垂直物理与斜坡高台支撑
      groundY = SR.World.getSurfaceHeight(player.x, player.z);
      var overChasmNow = SR.Setpieces && typeof SR.Setpieces.isInsideChasm === 'function' && SR.Setpieces.isInsideChasm(player.z, -0.4);
      if (!player.grounded) {
        var prevVy = player.vy;
        player.vy -= C.GRAVITY * dt;
        player.y += player.vy * dt;
        if (player.y <= groundY) {
          player.y = groundY;
          player.grounded = true;
          var heavy = player.fastFall || Math.abs(prevVy) > 15;
          player.vy = 0;
          player.fastFall = false;
          player.flipJump = false;
          if (!overChasmNow) {
            SR.Audio.playLand(player.terrain, heavy);
            if (groundY < 0.1 && (player.terrain === 'deep' || player.terrain === 'snow' || isRage)) {
              var rad = heavy ? 0.92 : (player.terrain === 'deep' ? 0.72 : 0.56);
              SR.SnowCanvas.stampCrater(player.x, player.z, rad, player.terrain === 'deep', isRage);
              SR.Effects.emitLand(player.x, player.z, player.terrain, heavy, isRage);
              if (player.terrain === 'deep') run.footprints += 2;
            }
            if (heavy && SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.16);
            if (player.slideTimer > 0) SR.Audio.playSlideLoop(true, player.terrain);
          }
        }
      } else {
        if (player.y > groundY + 0.12) {
          player.grounded = false;
        } else {
          player.y = groundY;
        }
      }

      // 滑铲计时与雪痕犁沟
      if (player.slideTimer > 0) {
        player.slideTimer -= dt;
        if (player.grounded && groundY < 0.1 && !overChasmNow) {
          if (player.terrain === 'deep' || player.terrain === 'snow' || isRage) {
            SR.SnowCanvas.stampFurrow(player.prevX, player.prevZ, player.x, player.z, player.terrain === 'deep' ? 0.82 : 0.68, player.terrain === 'deep', isRage);
            run.footprints++;
          }
          SR.Effects.emitSlide(player.x, player.z, player.terrain, isRage);
        }
        if (player.slideTimer <= 0) {
          player.slideTimer = 0;
          SR.Audio.playSlideLoop(false);
        }
      } else {
        SR.Audio.playSlideLoop(false);
      }

      // 跑步相位推进
      player.phase += effSpeed * dt * (isRage ? 2.6 : 2.35);
    } else {
      player.grounded = false;
      player.slideTimer = 0;
      SR.Audio.playSlideLoop(false);
    }

    // 奇观场景「抓藤蔓跳冰窟」与 4 种全新立体障碍更新及交互状态机
    var spRes = null;
    if (SR.Setpieces && typeof SR.Setpieces.update === 'function') {
      spPlayerScratch.x = player.x;
      spPlayerScratch.y = player.y;
      spPlayerScratch.z = player.z;
      spPlayerScratch.vy = player.vy;
      spPlayerScratch.grounded = player.grounded;
      spPlayerScratch.sliding = player.slideTimer > 0;
      spPlayerScratch.slideTimer = player.slideTimer;
      spPlayerScratch.targetLane = player.targetLane;
      spPlayerScratch.jumpPressed = player.earlyJumpTimer > 0;

      SR.Setpieces.update(dt, spPlayerScratch);
      spRes = SR.Setpieces.checkInteraction(spPlayerScratch);

      if (spRes && spRes.type === 'vine_grab') {
        player.vineSwinging = true;
        player.earlyJumpTimer = 0;
        player.grounded = false;
        player.slideTimer = 0;
        player.vy = 0;
        player.fastFall = false;
        player.flipJump = false;
        SR.Audio.playSlideLoop(false);
        SR.Audio.playJump(true);
        if (spRes.playerPos) {
          player.x = spRes.playerPos.x;
          player.y = spRes.playerPos.y;
          player.z = spRes.playerPos.z;
        }
        player.vineSwingAngle = spRes.swingAngle || 0;
        player.vinePrevAngle = player.vineSwingAngle;
        player.vineSwingVel = 0;
        run.score += (spRes.score || 300);
        spawnFloatText(spRes.label || '🌿 飞跃冰窟 +300', 'gold');
        if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.14);
        setActionHint('🌿 藤蔓摆荡中 · 后半段再按 ↑ 花式腾空！', '');
      } else if (spRes && spRes.type === 'vine_swinging') {
        player.vineSwinging = true;
        if (spRes.playerPos) {
          player.x = spRes.playerPos.x;
          player.y = spRes.playerPos.y;
          player.z = spRes.playerPos.z;
        }
        var nextSwingAng = spRes.swingAngle || 0;
        player.vineSwingVel = clamp((nextSwingAng - player.vinePrevAngle) / Math.max(0.001, dt), -6.5, 6.5);
        player.vinePrevAngle = nextSwingAng;
        player.vineSwingAngle = nextSwingAng;
        if (spRes.fancyArmed) {
          setActionHint('✨ 花式腾空已蓄力！', 'fancy');
        } else if (spRes.canFancyJump) {
          setActionHint('✨ 再按 ↑ 触发花式腾空 +200！', 'fancy');
        } else {
          setActionHint('🌿 抓紧藤蔓飞跃冰窟！', '');
        }
      } else if (spRes && spRes.type === 'vine_land') {
        player.vineSwinging = false;
        player.earlyJumpTimer = 0;
        if (spRes.playerPos) {
          player.x = spRes.playerPos.x;
          player.y = spRes.playerPos.y;
          player.z = spRes.playerPos.z;
        }
        player.grounded = false;
        player.vy = spRes.releaseVy || 8.0;
        player.flipJump = !!spRes.flip;
        player.fastFall = false;
        player.targetLane = nearestLaneIndex(player.x);
        player.lane = player.targetLane;
        player.invuln = Math.max(player.invuln, 0.7);
        if (spRes.bonusScore > 0) run.score += spRes.bonusScore;
        SR.Audio.playJump(!!spRes.fancy);
        spawnFloatText(spRes.label || '🌿 飞跃冰窟落地！', spRes.fancy ? 'gold' : 'sky');
        setActionHint('', '');
      } else if (spRes && spRes.type === 'vine_prompt') {
        setActionHint(spRes.inGrabWindow ? '↑ 立即跳跃抓藤蔓！' : '↑ 跳跃抓藤蔓！', spRes.inGrabWindow ? 'urgent' : '');
      } else if (spRes && spRes.type === 'chasm_fall') {
        player.vineSwinging = false;
        player.earlyJumpTimer = 0;
        player.lastFallSafePos = spRes.safeLandPos
          ? { x: spRes.safeLandPos.x, y: spRes.safeLandPos.y, z: spRes.safeLandPos.z }
          : null;
        setActionHint('', '');
        triggerCrash('chasm');
        return;
      } else if (spRes && spRes.type === 'obstacle_hit') {
        setActionHint('', '');
        if (handleSetpieceObstacleHit(spRes, isRage)) return;
      } else {
        setActionHint('', '');
      }
    }

    // 相机冰窟纵深感过渡（靠近预警微拉远，抓藤蔓摆荡时充分拉远展示冰窟裂谷）
    var vineCamTarget = player.vineSwinging ? 1.0 : ((spRes && spRes.type === 'vine_prompt') ? 0.42 : 0.0);
    player.vineCameraBlend = lerp(player.vineCameraBlend, vineCamTarget, 1 - Math.exp(-5.0 * dt));

    var dz = Math.max(0, player.prevZ - player.z);
    player.laneVel = (player.x - player.prevX) / Math.max(0.001, dt);

    run.distance += dz;
    if (player.grounded && !player.vineSwinging && player.terrain === 'deep' && !isRage) run.deepDist += dz;
    if (player.grounded && !player.vineSwinging && player.terrain === 'ice') run.iceDist += dz;

    // 积分与里程碑检测
    var scoreMult = (player.terrain === 'deep' && player.grounded && !player.vineSwinging && !isRage)
      ? C.DEEP_SNOW_SCORE_MULT
      : (isRage ? 1.8 : 1.0);
    run.score += dz * C.SCORE_PER_M * scoreMult;
    var ms = C.RAGE_MILESTONES;
    if (run.nextMilestoneIdx < ms.length && run.score >= ms[run.nextMilestoneIdx]) {
      var hitMs = ms[run.nextMilestoneIdx];
      run.nextMilestoneIdx++;
      triggerRage('突破 ' + hitMs + ' 分');
      isRage = true;
    }

    // 生态切换检测
    var bIdx = SR.World.biomeIndexAtDist(run.distance);
    if (bIdx !== run.biomeIdx) {
      run.biomeIdx = bIdx;
      var bio = C.BIOMES[bIdx];
      showCenterBanner('进入 · ' + bio.name, bIdx === 1 ? '小心反光冰面滑冰飘逸！' : (bIdx === 2 ? '注意木材垛与厚雪坑！' : '松林木栈道风光正好！'), 'info');
    }
    var targetBio = C.BIOMES[run.biomeIdx];
    scene.background.lerp(new THREE.Color(targetBio.fog), Math.min(1, dt * 1.4));
    scene.fog.color.copy(scene.background);

    // 角色动画姿态（常态 run 前后摆臂 / 狂笑暴走 laughRun 弯腰捧腹 / 抓藤蔓 vineSwing 摆荡）
    if (activeChar) {
      syncCharTransformForState();
      var poseMode = 'run';
      var airProg = 0;
      if (player.vineSwinging) {
        poseMode = 'vineSwing';
      } else if (!player.grounded) {
        poseMode = 'jump';
        airProg = clamp(1 - (player.vy + 14) / 28, 0, 1);
      } else if (player.slideTimer > 0) {
        poseMode = 'slide';
      } else if (isRage) {
        poseMode = 'laughRun';
      } else if (player.terrain === 'ice') {
        poseMode = 'skate';
      }
      activeChar.applyPose({
        mode: poseMode,
        phase: player.phase,
        t: run.time,
        dt: dt,
        air: airProg,
        flip: player.flipJump,
        lean: player.vineSwinging ? 0 : lean,
        swingAngle: player.vineSwingAngle,
        swingVel: player.vineSwingVel,
        handMode: 'both'
      });
      if (player.invuln > 0) {
        activeChar.model.visible = Math.floor(player.invuln * 16) % 2 === 0;
      } else {
        activeChar.model.visible = true;
      }

      // 检测左/右脚踩地时机并盖印记（摆荡与冰窟内不盖雪印）
      activeChar.group.updateMatrixWorld(true);
      activeChar.footWorld(-1, footLVec);
      activeChar.footWorld(1, footRVec);

      var inChasmStep = SR.Setpieces && typeof SR.Setpieces.isInsideChasm === 'function' && SR.Setpieces.isInsideChasm(player.z, 0.5);
      if (player.grounded && !player.vineSwinging && !inChasmStep && player.slideTimer <= 0 && groundY < 0.1) {
        var stepCurr = Math.floor(player.phase / Math.PI);
        var stepPrev = Math.floor(prevPhase / Math.PI);
        if (stepCurr !== stepPrev) {
          var side = (stepCurr % 2 === 0) ? -1 : 1;
          var fp = side < 0 ? footLVec : footRVec;
          var fx = clamp(fp.x, player.x - 0.45, player.x + 0.45);
          var fz = fp.z;
          SR.Audio.playStep(player.terrain, side);
          if (player.terrain === 'deep' || player.terrain === 'snow' || isRage) {
            SR.SnowCanvas.stampFootprint(fx, fz, side, SR.Save.data.print, player.terrain === 'deep', isRage);
            if (player.terrain === 'deep') run.footprints++;
          }
          SR.Effects.emitStep(fx, fz, player.terrain, isRage);
        }
      }
    }

    // 接入新版 4 层狂笑流光拖尾（已卸载旧版 SR.Effects.updateTrails）
    if (SR.LaughTrailVFX && typeof SR.LaughTrailVFX.update === 'function') {
      vfxPosScratch.x = player.x;
      vfxPosScratch.y = player.y;
      vfxPosScratch.z = player.z;
      vfxStateScratch.laneVel = player.laneVel;
      vfxStateScratch.speed = effSpeed;
      vfxStateScratch.isLaughing = isRage;
      vfxStateScratch.isVineSwinging = player.vineSwinging;
      SR.LaughTrailVFX.update(dt, vfxStateScratch);
    }

    // 更新世界、刷出前方段与更新雪怪雪球追兵
    SR.World.update(player.z, dt);

    if (run.dangerTimer > 0) {
      run.dangerTimer -= dt;
      run.chaserDist = lerp(run.chaserDist, C.CHASER_NEAR, dt * 6);
      SR.Audio.updateDangerBreath(true, dt);
      if (run.dangerTimer <= 0) {
        run.dangerTimer = 0;
        setDangerUi(false);
        SR.Audio.updateDangerBreath(false, dt);
      }
    } else {
      var targetChaser = isRage ? C.CHASER_RAGE_KNOCK : C.CHASER_FAR;
      run.chaserDist = lerp(run.chaserDist, targetChaser, 1 - Math.exp(-(isRage ? 4.0 : 0.9) * dt));
      SR.Audio.updateDangerBreath(false, dt);
    }
    SR.World.updateChaser(player.x, player.z, run.chaserDist, run.distance, effSpeed, run.time, run.dangerTimer > 0);

    // 碰撞与收集判定
    checkCollisions(dt, isRage);

    SR.SnowCanvas.flush();
    SR.Effects.update(dt, player.x, player.z, effSpeed);
    updateHud();
  }

  function checkCollisions(dt, isRage) {
    var items = SR.World.items;
    var pHalfH = player.slideTimer > 0 ? C.PLAYER_SLIDE_H : C.PLAYER_H;
    var py0 = player.y;
    var py1 = player.y + pHalfH;

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.type === 'coin' && !it.collected) {
        it.magnetized = false;
        if (run.magnetTimer > 0) {
          var dxm = player.x - it.x;
          var dym = (player.y + 0.55) - it.y;
          var dzm = player.z - it.z;
          var distSq = dxm * dxm + dym * dym + dzm * dzm;
          if (distSq < 64) {
            it.magnetized = true;
            var pull = Math.min(1, dt * 15);
            it.x += dxm * pull;
            it.y += dym * pull;
            it.z += dzm * pull;
            it.mesh.position.set(it.x, it.y, it.z);
            it.mesh.rotation.y += dt * 11;
            it.mesh.scale.setScalar(0.84);
          }
        }
        if (Math.abs(player.x - it.x) < 0.72 && Math.abs(player.z - it.z) < 0.75 && Math.abs((player.y + 0.5) - it.y) < 0.95) {
          it.collected = true;
          it.mesh.visible = false;
          run.coins++;
          run.coinCombo++;
          run.score += C.COIN_SCORE;
          SR.Audio.playCoin(run.coinCombo);
          SR.Effects.burstSnow(it.x, it.y, it.z, 6, 1.9, 2.6, 'fire');
          if (run.coinCombo % 5 === 0) {
            spawnFloatText('🧋 奶盖豆 +' + C.COIN_SCORE + '分', 'gold');
          }
        }
      } else if (it.type === 'power' && !it.collected) {
        if (Math.abs(player.x - it.x) < 0.85 && Math.abs(player.z - it.z) < 0.85 && Math.abs((player.y + 0.55) - it.y) < 1.1) {
          it.collected = true;
          it.mesh.visible = false;
          applyPowerup(it.ptype);
        }
      } else if (it.type === 'obs' && !it.hit && !player.vineSwinging) {
        var dz = Math.abs(player.z - it.z);
        var def = it.def;
        // 擦身而过判定（同排不同道快速通过）
        if (!it.nearMissed && dz < 0.55 && Math.abs(player.x - it.x) > def.halfW + C.PLAYER_HALF_W && Math.abs(player.x - it.x) < 2.35) {
          it.nearMissed = true;
          run.near++;
          run.score += C.NEAR_MISS_SCORE;
          spawnFloatText('擦身而过 +' + C.NEAR_MISS_SCORE, 'sky');
        }

        if (dz > def.halfD + C.PLAYER_HALF_D) continue;
        var dx = Math.abs(player.x - it.x);
        if (dx > def.halfW + C.PLAYER_HALF_W) continue;
        if (py1 <= def.yMin + 0.06 || py0 >= def.yMax - 0.08) continue;

        // 真正撞上障碍
        it.hit = true;
        if (isRage) {
          // 狂笑暴走：魔性大笑震碎沿途雪人/圆木/一切障碍！
          it.mesh.visible = false;
          run.smashed++;
          run.score += C.SMASH_SCORE;
          SR.Audio.playSmash();
          SR.Effects.spawnSmashDebris(it.x, 0, it.z, it.kind);
          if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.22);
          spawnFloatText('💥 狂笑震碎 +' + C.SMASH_SCORE, 'gold');
          continue;
        }

        if (player.invuln > 0) {
          it.mesh.visible = false;
          SR.Effects.spawnSmashDebris(it.x, 0, it.z, it.kind);
          continue;
        }

        if (run.hasHat) {
          run.hasHat = false;
          if (hatMesh) hatMesh.visible = false;
          player.invuln = 1.4;
          it.mesh.visible = false;
          SR.Audio.playSmash();
          SR.Effects.spawnSmashDebris(it.x, 0, it.z, it.kind);
          if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.25);
          showCenterBanner('🧢 雷锋帽挡下一劫！', '护盾碎裂，继续稳住向前冲！', 'info');
          continue;
        }

        // 区分“擦撞/绊倒”（侧面剐蹭或低矮可震碎雪堆）与“正面硬撞”
        var isSideGraze = dx > def.halfW * 0.56 || it.kind === 'snow_mound';
        if (isSideGraze && run.dangerTimer <= 0) {
          // 擦撞一次：不死，但暴走大雪怪与巨型雪球立刻贴到背后喘气
          it.mesh.visible = false;
          player.invuln = 0.85;
          run.speed = Math.max(C.SPEED_START * 0.88, run.speed * 0.82);
          run.dangerTimer = C.CHASER_DANGER_TIME;
          run.chaserDist = C.CHASER_NEAR;
          setDangerUi(true);
          SR.Audio.playStumble();
          SR.Audio.playYetiRoar();
          SR.Effects.spawnSmashDebris(it.x, 0, it.z, it.kind);
          if (SR.Save.data.settings.shake) shakeAmt = Math.max(shakeAmt, 0.35);
          showCenterBanner('⚠️ 擦撞雪障！', '雪怪带着巨型雪球贴到背后喘气啦！', 'warn');
        } else {
          // 贴背状态再擦撞 或 正面硬撞：翻车被雪球吞没
          triggerCrash();
          return;
        }
      }
    }
  }

  function applyPowerup(ptype) {
    SR.Audio.playPowerup(ptype);
    if (ptype === 'warmer') {
      triggerRage('大笑暖宝宝');
    } else if (ptype === 'magnet') {
      run.magnetTimer = C.POWER.magnet.time;
      spawnFloatText('🍡 冰糖葫芦吸金!', 'gold');
    } else if (ptype === 'hat') {
      run.hasHat = true;
      if (hatMesh) hatMesh.visible = true;
      spawnFloatText('🧢 获得雷锋帽护盾!', 'sky');
    } else if (ptype === 'boots') {
      run.bootsTimer = C.POWER.boots.time;
      spawnFloatText('👢 弹簧棉靴高跳!', 'sky');
    } else if (ptype === 'potato') {
      run.potatoes++;
      spawnFloatText('🍠 捡到雪地烤红薯 +1', 'gold');
    }
  }

  function triggerCrash(reason) {
    player.lastCrashReason = reason || 'obstacle';
    player.vineSwinging = false;
    player.earlyJumpTimer = 0;
    setActionHint('', '');
    SR.Audio.playCrash();
    SR.Audio.stopBgm();
    SR.Input.setActive(false);
    setDangerUi(false);
    if (SR.Save.data.settings.shake) shakeAmt = 0.55;
    if (activeChar) {
      activeChar.model.visible = true;
      activeChar.applyPose({ mode: 'crash', k: 1, t: run.time });
    }
    var need = C.REVIVE_COST[Math.min(run.revivesUsed, C.REVIVE_COST.length - 1)];
    var totalPot = SR.Save.data.potatoes + run.potatoes;
    if (totalPot >= need) {
      state = 'revive';
      reviveCountdown = 5.0;
      openReviveModal(need, totalPot);
    } else {
      finishRun();
    }
  }

  function doRevive() {
    var need = C.REVIVE_COST[Math.min(run.revivesUsed, C.REVIVE_COST.length - 1)];
    // 优先扣除本局捡到的红薯，不够再扣存档红薯
    var fromRun = Math.min(run.potatoes, need);
    run.potatoes -= fromRun;
    var fromSave = need - fromRun;
    if (fromSave > 0 && !SR.Save.usePotatoes(fromSave)) {
      finishRun();
      return;
    }
    run.revivesUsed++;
    hideAllModals();
    setActionHint('', '');
    state = 'play';

    // 若跌落冰窟或正位于冰窟区内，强制安全传送至冰窟对岸并给足无敌保护
    var safeChasmPos = player.lastFallSafePos ||
      (SR.Setpieces && typeof SR.Setpieces.getSafeRevivePos === 'function' ? SR.Setpieces.getSafeRevivePos(player.z) : null);
    var rescuedAcrossChasm = false;
    if (safeChasmPos) {
      rescuedAcrossChasm = true;
      run.distance += Math.max(0, player.z - safeChasmPos.z);
      player.x = safeChasmPos.x;
      player.z = safeChasmPos.z;
      player.prevX = safeChasmPos.x;
      player.prevZ = safeChasmPos.z;
      player.lane = 1;
      player.targetLane = 1;
      player.invuln = 2.6;
      SR.World.update(player.z, 0.016);
    } else {
      player.invuln = 2.2;
    }

    player.lastFallSafePos = null;
    player.lastCrashReason = '';
    player.vineSwinging = false;
    player.vineCameraBlend = 0;
    player.earlyJumpTimer = 0;
    player.y = 0;
    player.vy = 0;
    player.grounded = true;
    player.slideTimer = 0;
    player.fastFall = false;
    player.flipJump = false;
    run.dangerTimer = 0;
    run.chaserDist = C.CHASER_FAR;
    syncCharTransformForState();

    // 震飞附近常规障碍与新立体障碍保证复活落地安全
    SR.World.items.forEach(function (it) {
      if (it.type === 'obs' && Math.abs(it.z - player.z) < 22) {
        it.hit = true;
        it.mesh.visible = false;
      }
    });
    if (SR.Setpieces && typeof SR.Setpieces.dismissNear === 'function') {
      SR.Setpieces.dismissNear(player.z, 22);
    }
    SR.Effects.spawnShockwave(player.x, player.z, 9);
    SR.Audio.startBgm();
    SR.Input.setActive(true);
    if (rescuedAcrossChasm) {
      showCenterBanner('🍠 烤红薯传送冰窟对岸！', '安全落地并获得短暂无敌保护！', 'rage');
    } else {
      showCenterBanner('🍠 啃口烤红薯满血复活！', '冲鸭！把雪怪甩开！', 'rage');
    }
  }

  function finishRun() {
    hideAllModals();
    setActionHint('', '');
    state = 'over';
    player.vineSwinging = false;
    SR.Input.setActive(false);
    SR.Audio.stopBgm();
    SR.Audio.stopRageLaugh();
    SR.Audio.playSlideLoop(false);

    var finalScore = Math.floor(run.score);
    var finalDist = Math.floor(run.distance);
    var durationSec = Math.floor(run.time);
    var res = SR.Save.applyRun({
      score: finalScore,
      distance: finalDist,
      coins: run.coins,
      potatoes: run.potatoes,
      deep: Math.floor(run.deepDist),
      ice: Math.floor(run.iceDist),
      footprints: run.footprints,
      rages: run.rages,
      smashed: run.smashed,
      slides: run.slides,
      near: run.near,
      time: durationSec
    });

    var naigaiEarned = 0;
    var naigaiReason = '';
    if (!runSubmitted && global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      runSubmitted = true;
      var badge = finalDist + 'm·' + currentSkinObj.name + '|' + run.rages + '暴·' + run.footprints + '印';
      var subRes = global.PlayroomStore.submitScore(C.GAME_ID, finalScore, {
        gameTitle: C.GAME_TITLE,
        distance: finalDist,
        durationSec: durationSec,
        skin: currentSkinObj.name,
        rages: run.rages,
        footprints: run.footprints,
        badge: badge
      });
      if (subRes && subRes.coins) {
        naigaiEarned = Math.max(0, Math.floor(Number(subRes.coins.earned) || 0));
        naigaiReason = subRes.coins.reason || '';
      }
    }

    if (res.newBest && finalScore > 300) {
      SR.Audio.playChuckle(currentSkinObj.laughRate || 1.0, 1.6);
    }

    renderOverModal(finalScore, finalDist, naigaiEarned, naigaiReason, res);
    refreshTopCurrency();
  }

  // ------------------------------------------------------------------
  // 相机更新与主动画帧循环
  // ------------------------------------------------------------------
  function updateCamera(dt) {
    if (state === 'menu') {
      camPos.lerp(new THREE.Vector3(2.15, 1.72, 3.65), Math.min(1, dt * 4));
      camLook.lerp(new THREE.Vector3(0.38, 0.68, -0.8), Math.min(1, dt * 4));
      previewSpot.intensity = 0;
    } else if (state === 'wardrobe') {
      camPos.lerp(new THREE.Vector3(0, 1.05, 2.35), Math.min(1, dt * 8));
      camLook.lerp(new THREE.Vector3(0, 0.62, -0.5), Math.min(1, dt * 8));
      previewSpot.position.set(0.9, 1.8, 1.4);
      previewSpot.intensity = 0.38;
    } else {
      previewSpot.intensity = 0;
      var isRage = run.rageTimer > 0;
      var aspect = camera.aspect || 1.77;
      var vineBlend = clamp(player.vineCameraBlend || 0, 0, 1);
      var back = aspect < 0.85 ? 7.3 : (isRage ? 6.6 : 6.1);
      var height = aspect < 0.85 ? 3.85 : (isRage ? 3.35 : 3.15);
      if (run.dangerTimer > 0) {
        back += 1.9;
        height += 1.55;
      }
      // 靠近冰窟/抓藤蔓摆荡时相机略微拉远抬升，展示冰窟裂谷纵深感
      back += vineBlend * 2.4;
      height += vineBlend * 1.15;

      var tx = player.x * 0.65;
      var ty = height + player.y * (0.65 - vineBlend * 0.12);
      var tz = player.z + back;
      var sm = 1 - Math.exp(-8.5 * dt);
      camPos.x = lerp(camPos.x, tx, sm);
      camPos.y = lerp(camPos.y, ty, sm);
      camPos.z = tz;

      camLook.x = lerp(camLook.x, player.x * 0.82, sm);
      camLook.y = lerp(camLook.y, player.y * 0.62 + 0.85 - vineBlend * 0.45, sm);
      camLook.z = player.z - (8.5 + vineBlend * 5.0);

      // 狂笑拖尾 FOV 推背感平滑叠加 + 抓藤蔓略微增广视角
      var baseFov = aspect < 0.85 ? 62 : (aspect < 1.15 ? 57 : 50);
      var vfxFovBoost = (SR.LaughTrailVFX && typeof SR.LaughTrailVFX.getCameraFovBoost === 'function')
        ? SR.LaughTrailVFX.getCameraFovBoost()
        : (isRage ? 8 : 0);
      var targetFov = baseFov + vfxFovBoost + vineBlend * 4.5;
      if (Math.abs(camera.fov - targetFov) > 0.04) {
        camera.fov = lerp(camera.fov, targetFov, 1 - Math.exp(-8.0 * dt));
        camera.updateProjectionMatrix();
      }
    }

    var sx = 0, sy = 0;
    if (shakeAmt > 0.002) {
      sx = (Math.random() - 0.5) * shakeAmt;
      sy = (Math.random() - 0.5) * shakeAmt;
      shakeAmt *= Math.exp(-9 * dt);
    }
    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    camera.lookAt(camLook);

    if (dirLight) {
      dirLight.position.set(player.x + 14, 24, player.z + 12);
      dirLight.target.position.set(player.x, 0, player.z - 8);
      dirLight.target.updateMatrixWorld();
    }
  }

  function frame(nowMs) {
    global.requestAnimationFrame(frame);
    if (!lastFrameMs) lastFrameMs = nowMs;
    var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    globalTime += dt;

    // FPS 统计
    if (SR.Save.data.settings.fps) {
      fpsFrames++;
      fpsAccum += dt;
      if (fpsAccum >= 0.4) {
        currentFps = Math.round(fpsFrames / fpsAccum);
        fpsFrames = 0; fpsAccum = 0;
        if (dom.fpsBadge) dom.fpsBadge.textContent = currentFps + ' FPS';
      }
    }

    if (state === 'menu') {
      if (activeChar) {
        syncCharTransformForState();
        activeChar.applyPose({ mode: 'eat', t: globalTime });
      }
      SR.World.updateChaser(0, 0, 10.5, 0, 0, globalTime, false);
      SR.World.update(0, dt);
      SR.Effects.update(dt, 0, 0, 3.5);
    } else if (state === 'wardrobe') {
      if (activeChar) {
        syncCharTransformForState();
        activeChar.applyPose({ mode: 'cheer', t: globalTime });
      }
      SR.Effects.update(dt, 0, 0, 1.5);
    } else if (state === 'intro') {
      introTimer += dt;
      var k = clamp(introTimer / 1.5, 0, 1);
      if (activeChar) {
        if (k < 0.42) {
          activeChar.group.position.set(0, 0, -0.5);
          activeChar.group.rotation.y = 0.35;
          activeChar.applyPose({ mode: 'scared', k: clamp(k / 0.35, 0, 1), t: globalTime });
        } else {
          var turn = clamp((k - 0.42) / 0.58, 0, 1);
          activeChar.group.position.set(0, Math.sin(turn * Math.PI) * 0.75, lerp(-0.5, 0, turn));
          activeChar.group.rotation.y = lerp(0.35, Math.PI, turn);
          activeChar.applyPose({ mode: 'jump', air: turn, t: globalTime });
        }
      }
      SR.World.updateChaser(0, 0, lerp(10.5, C.CHASER_FAR - 4, k), 0, 8, globalTime, true);
      SR.Effects.update(dt, 0, 0, 5);
      // 镜头平滑切到跑酷后面
      var p = clamp((k - 0.35) / 0.65, 0, 1);
      camPos.set(lerp(2.15, 0, p), lerp(1.72, 3.15, p), lerp(3.65, 6.1, p));
      camLook.set(lerp(0.38, 0, p), lerp(0.68, 0.85, p), lerp(-0.8, -8.5, p));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (k >= 1) {
        state = 'play';
        SR.Input.setActive(true);
        dom.hud.classList.remove('hidden');
        if (SR.Save.data.settings.tutorial) {
          showCenterBanner('踩雪冲刺开始！', '左右划/AD变道 · 上跳 · 下滑犁雪沟', 'info');
          SR.Save.data.settings.tutorial = false;
          SR.Save.saveSoon();
        }
      }
      renderer.render(scene, camera);
      return;
    } else if (state === 'play') {
      updatePlay(dt);
    } else if (state === 'revive') {
      reviveCountdown -= dt;
      if (dom.reviveBar) dom.reviveBar.style.width = Math.max(0, (reviveCountdown / 5.0) * 100) + '%';
      if (dom.reviveSec) dom.reviveSec.textContent = Math.max(1, Math.ceil(reviveCountdown)) + 's';
      if (reviveCountdown <= 0) finishRun();
    }

    if (state !== 'intro') updateCamera(dt);
    renderer.render(scene, camera);
  }

  // ------------------------------------------------------------------
  // HUD 与各弹窗渲染控制
  // ------------------------------------------------------------------
  function updateHud() {
    if (!dom.hud) return;
    dom.hudScore.textContent = Math.floor(run.score).toLocaleString();
    dom.hudDist.textContent = Math.floor(run.distance) + 'm';
    dom.hudCoins.textContent = run.coins;

    // 脚下地形标签
    var tName = '普通雪道', tCls = 'snow';
    if (player.vineSwinging) { tName = '🌿 藤蔓飞跃冰窟'; tCls = 'ice'; }
    else if (run.rageTimer > 0) { tName = '🔥 灼热融雪免疫'; tCls = 'rage'; }
    else if (player.terrain === 'deep') { tName = '❄️ 深雪 -12% · 积分x1.5'; tCls = 'deep'; }
    else if (player.terrain === 'ice') { tName = '🧊 冰面微加速 · 飘逸'; tCls = 'ice'; }
    else if (player.terrain === 'plank') { tName = '🪵 松林木栈道'; tCls = 'plank'; }
    dom.hudTerrain.textContent = tName;
    dom.hudTerrain.className = 'hud-terrain ' + tCls;

    // 狂笑暴走进度条 / 7s 倒计时条
    if (run.rageTimer > 0) {
      dom.rageBox.classList.add('active');
      dom.rageLabel.textContent = '🔥 暖炉狂笑暴走 ' + run.rageTimer.toFixed(1) + 's';
      dom.rageFill.style.width = ((run.rageTimer / C.RAGE_TIME) * 100).toFixed(1) + '%';
    } else {
      dom.rageBox.classList.remove('active');
      var prevMs = run.nextMilestoneIdx > 0 ? C.RAGE_MILESTONES[run.nextMilestoneIdx - 1] : 0;
      var nextMs = C.RAGE_MILESTONES[run.nextMilestoneIdx] || (prevMs + 15000);
      var pct = clamp((run.score - prevMs) / Math.max(1, nextMs - prevMs), 0, 1) * 100;
      dom.rageLabel.textContent = '狂笑暴走 ' + Math.floor(run.score) + ' / ' + nextMs;
      dom.rageFill.style.width = pct.toFixed(1) + '%';
    }

    // 道具胶囊
    var chips = [];
    if (run.magnetTimer > 0) chips.push('🍡 ' + Math.ceil(run.magnetTimer) + 's');
    if (run.bootsTimer > 0) chips.push('👢 ' + Math.ceil(run.bootsTimer) + 's');
    if (run.hasHat) chips.push('🧢 护盾');
    if (run.potatoes > 0) chips.push('🍠 +' + run.potatoes);
    dom.hudPowers.innerHTML = chips.map(function (c) { return '<span class="power-chip">' + c + '</span>'; }).join('');
  }

  function refreshTopCurrency() {
    var d = SR.Save.data;
    var bal = getWalletBalance();
    if (dom.menuCoins) {
      dom.menuCoins.textContent = fmtCoins(bal);
    }
    if (dom.menuNaigaiPill) {
      dom.menuNaigaiPill.title = '全站奶盖余额：' + fmtExact(bal) + ' 奶盖';
    }
    if (dom.menuPotatoes) dom.menuPotatoes.textContent = d.potatoes;
    if (dom.menuBest) dom.menuBest.textContent = '最高 ' + d.best.toLocaleString() + ' 分';
    var sk = C.SKINS.find(function (s) { return s.id === d.skin; }) || C.SKINS[0];
    if (dom.menuSkinTag) dom.menuSkinTag.textContent = '当前：' + sk.name + '（' + sk.rarity + '）';
    // 红点：今天未签到 或 有已完成未领任务
    var hasRed = !SR.Save.loginStatus().claimedToday || d.daily.missions.some(function (m) { return m.done && !m.claimed; });
    if (dom.missionDot) dom.missionDot.classList.toggle('hidden', !hasRed);
  }

  function hideAllModals() {
    [dom.menuOverlay, dom.wardrobeModal, dom.missionModal, dom.settingsModal, dom.pauseModal, dom.reviveModal, dom.overModal, dom.lbModal]
      .forEach(function (el) { if (el) el.classList.add('hidden'); });
  }

  function backToMenu() {
    hideAllModals();
    setActionHint('', '');
    SR.Input.setActive(false);
    SR.Audio.stopRageLaugh();
    SR.Audio.playSlideLoop(false);
    SR.Audio.setRageBgm(false);
    setDangerUi(false);
    dom.hud.classList.add('hidden');
    state = 'menu';
    player.vineSwinging = false;
    player.vineCameraBlend = 0;
    SR.Effects.clearRunEffects();
    if (SR.LaughTrailVFX && typeof SR.LaughTrailVFX.reset === 'function') {
      SR.LaughTrailVFX.reset();
    }
    if (SR.Setpieces && typeof SR.Setpieces.clearAll === 'function') {
      SR.Setpieces.clearAll();
    }
    SR.World.reset();
    loadSkinModel(SR.Save.data.skin);
    refreshTopCurrency();
    dom.menuOverlay.classList.remove('hidden');
  }

  // ---------------- 3D 换装衣橱 ----------------
  function openWardrobe() {
    hideAllModals();
    SR.Audio.unlock();
    state = 'wardrobe';
    wardrobeTab = 'skins';
    wardrobeIdx = Math.max(0, C.SKINS.findIndex(function (s) { return s.id === SR.Save.data.skin; }));
    previewYaw = 0.22;
    dom.wardrobeModal.classList.remove('hidden');
    renderWardrobe();
  }

  function renderWardrobe() {
    var d = SR.Save.data;
    var bal = getWalletBalance();
    if (dom.wardrobeCoins) dom.wardrobeCoins.textContent = fmtCoins(bal);
    if (dom.wardrobeNaigaiPill) dom.wardrobeNaigaiPill.title = '全站奶盖余额：' + fmtExact(bal) + ' 奶盖';
    dom.tabSkins.classList.toggle('active', wardrobeTab === 'skins');
    dom.tabPrints.classList.toggle('active', wardrobeTab === 'prints');

    if (wardrobeTab === 'skins') {
      dom.skinPanel.classList.remove('hidden');
      dom.printPanel.classList.add('hidden');
      var sk = C.SKINS[wardrobeIdx];
      loadSkinModel(sk.id);
      dom.skinName.textContent = sk.name;
      dom.skinRarity.textContent = sk.rarity;
      dom.skinRarity.style.background = sk.color;
      dom.skinDesc.textContent = sk.desc;
      dom.skinIndex.textContent = (wardrobeIdx + 1) + ' / ' + C.SKINS.length;

      var owned = !!d.owned[sk.id];
      var equipped = d.skin === sk.id;
      if (owned) {
        dom.skinProgressWrap.classList.add('hidden');
        dom.btnSkinAction.disabled = equipped;
        dom.btnSkinAction.className = 'btn-primary ' + (equipped ? 'is-equipped' : '');
        dom.btnSkinAction.textContent = equipped ? '✓ 已穿戴出战' : '穿戴上场';
      } else {
        dom.skinProgressWrap.classList.remove('hidden');
        var pct = sk.price > 0 ? Math.min(100, Math.floor((bal / sk.price) * 100)) : 100;
        dom.skinProgressFill.style.width = pct + '%';
        dom.skinProgressText.innerHTML = naigaiSvg(14) +
          '<span>奶盖进度：' + fmtCoins(bal) + ' / ' + fmtCoins(sk.price) + ' (' + pct + '%)</span>' +
          '<span class="over-naigai-sub">[' + fmtExact(bal) + ' / ' + fmtExact(sk.price) + ']</span>';
        var canBuy = bal >= sk.price;
        dom.btnSkinAction.disabled = !canBuy;
        dom.btnSkinAction.className = canBuy ? 'btn-primary btn-with-icon' : 'btn-locked';
        if (canBuy) {
          dom.btnSkinAction.innerHTML = naigaiSvg(16) + '<span>' + fmtCoins(sk.price) + ' 奶盖解锁</span>';
        } else {
          var lack = Math.max(0, sk.price - bal);
          dom.btnSkinAction.textContent = '还差 ' + fmtCoins(lack) + ' 奶盖（精确 ' + fmtExact(lack) + '）';
        }
      }

      // 底部缩略切换胶囊
      dom.skinStrip.innerHTML = C.SKINS.map(function (s, idx) {
        var o = !!d.owned[s.id];
        var eq = d.skin === s.id;
        return '<button type="button" class="skin-pill ' + (idx === wardrobeIdx ? 'selected ' : '') + (eq ? 'equipped' : '') + '" data-idx="' + idx + '">' +
          '<span class="dot" style="background:' + s.color + '"></span>' +
          '<span>' + s.name + '</span>' +
          (eq ? '<em class="tag">穿</em>' : (!o ? '<em class="lock">🔒</em>' : '')) +
          '</button>';
      }).join('');
    } else {
      dom.skinPanel.classList.add('hidden');
      dom.printPanel.classList.remove('hidden');
      loadSkinModel(d.skin);
      dom.printList.innerHTML = C.PRINTS.map(function (p) {
        var unlocked = !!d.prints[p.id];
        var eq = d.print === p.id;
        var pr = SR.Save.printProgress(p);
        var progText = unlocked ? (eq ? '✓ 已装备' : '可装备') : (pr.have + ' / ' + pr.need);
        return '<div class="print-item ' + (eq ? 'equipped ' : '') + (unlocked ? '' : 'locked') + '" data-pid="' + p.id + '">' +
          '<div class="print-info"><strong>' + p.name + '</strong><small>' + p.desc + '</small></div>' +
          '<button type="button" class="print-btn" data-pid="' + p.id + '" ' + (!unlocked || eq ? 'disabled' : '') + '>' + progText + '</button>' +
          '</div>';
      }).join('');
    }
  }

  // ---------------- 每日签到 & 每日任务 ----------------
  function openMissionModal() {
    SR.Save.ensureDaily();
    renderMissionModal();
    dom.missionModal.classList.remove('hidden');
  }

  function renderMissionModal() {
    var st = SR.Save.loginStatus();
    var streak = st.streak;
    dom.loginStrip.innerHTML = C.DAILY_LOGIN.map(function (rawRew, idx) {
      var rew = (typeof rawRew === 'number')
        ? { coins: Math.min(35, Math.max(10, rawRew)), potatoes: idx === 6 ? 2 : 1 }
        : rawRew;
      var claimed = st.claimedToday ? (idx <= (streak - 1) % 7) : (idx < streak % 7);
      var isToday = !st.claimedToday && idx === (streak % 7);
      return '<div class="login-day ' + (claimed ? 'claimed ' : '') + (isToday ? 'today' : '') + '">' +
        '<span>第' + (idx + 1) + '天</span>' +
        '<span class="login-pot">🍠×' + (rew.potatoes || 1) + '</span>' +
        '<strong>' + naigaiSvg(12) + '+' + (rew.coins || 0) + '</strong>' +
        '</div>';
    }).join('');
    dom.btnClaimLogin.disabled = st.claimedToday;
    if (st.claimedToday) {
      dom.btnClaimLogin.textContent = '✓ 今日已签到';
    } else {
      dom.btnClaimLogin.innerHTML = '<span>领取 🍠×' + (st.potatoes || 1) + ' + </span>' + naigaiSvg(15) + '<span>+' + (st.reward || 0) + ' 奶盖</span>';
    }

    var missions = SR.Save.data.daily.missions;
    dom.missionList.innerHTML = missions.map(function (m, i) {
      var pct = Math.min(100, Math.round((m.progress / Math.max(1, m.n)) * 100));
      var potN = m.potatoes || 1;
      var btnTxt = m.claimed
        ? '已领'
        : (m.done ? ('领 🍠×' + potN + ' +' + m.reward + '奶盖') : (m.progress + '/' + m.n));
      return '<div class="mission-row">' +
        '<div class="m-main"><div class="m-title">' + m.text + '</div>' +
        '<div class="m-bar"><div class="m-fill" style="width:' + pct + '%"></div></div></div>' +
        '<button type="button" class="m-claim ' + (m.done && !m.claimed ? 'ready' : '') + '" data-mi="' + i + '" ' + (!m.done || m.claimed ? 'disabled' : '') + '>' + btnTxt + '</button>' +
        '</div>';
    }).join('');
  }

  // ---------------- 设置面板 ----------------
  function openSettings() {
    var s = SR.Save.data.settings;
    dom.rngMusic.value = Math.round((s.music || 0.6) * 100);
    dom.rngSfx.value = Math.round((s.sfx || 0.9) * 100);
    dom.selQuality.value = s.quality || 'auto';
    dom.chkShake.checked = s.shake !== false;
    dom.chkFps.checked = !!s.fps;
    dom.settingsModal.classList.remove('hidden');
  }

  // ---------------- 复活 & 结算面板 ----------------
  function openReviveModal(need, totalPot) {
    dom.reviveCostText.textContent = '消耗 ' + need + ' 个烤红薯（共有 ' + totalPot + ' 个）';
    dom.btnReviveUse.textContent = player.lastCrashReason === 'chasm'
      ? ('🍠 吃 ' + need + ' 个烤红薯传送冰窟对岸复活')
      : ('🍠 吃 ' + need + ' 个烤红薯原地复活');
    dom.reviveModal.classList.remove('hidden');
  }

  function renderOverModal(score, dist, naigaiEarned, naigaiReason, res) {
    var d = SR.Save.data;
    var bal = getWalletBalance();
    dom.overNewBest.classList.toggle('hidden', !res.newBest);
    dom.overScore.textContent = score.toLocaleString();
    dom.overDist.textContent = dist + 'm';
    dom.overDeep.textContent = Math.floor(run.deepDist) + 'm / ' + run.footprints + '印';
    dom.overRage.textContent = run.rages + '次 / 碎' + run.smashed + '障';
    var subTag = naigaiReason === 'cooldown'
      ? '<span class="over-naigai-sub">（冷却中）</span>'
      : ((naigaiReason === 'daily_cap' || naigaiReason === 'game_daily_cap')
        ? '<span class="over-naigai-sub">（达上限）</span>'
        : '<span class="over-naigai-sub">（结算发放）</span>');
    dom.overCoins.innerHTML = naigaiSvg(15) + '<span>+' + naigaiEarned + ' 奶盖</span>' + subTag;
    dom.overBest.textContent = d.best.toLocaleString() + ' 分';

    // 下一件未解锁皮肤奶盖进度条提示
    var nextSkin = C.SKINS.find(function (s) { return !d.owned[s.id]; });
    if (nextSkin) {
      var pct = nextSkin.price > 0 ? Math.min(100, Math.floor((bal / nextSkin.price) * 100)) : 100;
      var lack = Math.max(0, nextSkin.price - bal);
      dom.overGoalText.textContent = '距离「' + nextSkin.name + '」还差 ' + fmtCoins(lack) + ' 奶盖（精确 ' + fmtExact(lack) + ' · 当前 ' + fmtCoins(bal) + '）';
      dom.overGoalFill.style.width = pct + '%';
      dom.overGoalBox.classList.remove('hidden');
    } else {
      dom.overGoalBox.classList.add('hidden');
    }

    var notes = [];
    if (res.completed.length) notes.push('📋 完成 ' + res.completed.length + ' 项每日任务，记得去领取烤红薯与奶盖！');
    if (res.unlockedPrints.length) notes.push('👣 解锁新雪痕脚印：' + res.unlockedPrints.map(function (p) { return p.name; }).join('、'));
    dom.overNotice.textContent = notes.join(' ');
    dom.overNotice.classList.toggle('hidden', !notes.length);

    dom.overModal.classList.remove('hidden');
  }

  // ---------------- 排行榜弹窗（优先使用全站统一 PlayroomStore.openModal，离线降级本地弹窗） ----------------
  function openLeaderboard() {
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(C.GAME_ID);
      return;
    }
    dom.lbModal.classList.remove('hidden');
    renderLeaderboard();
    if (global.PlayroomStore && typeof global.PlayroomStore.syncLeaderboard === 'function') {
      global.PlayroomStore.syncLeaderboard(C.GAME_ID).then(renderLeaderboard);
    }
  }

  function renderLeaderboard() {
    var Store = global.PlayroomStore;
    var nick = Store ? Store.getNickname() : '奶蛙玩家';
    dom.lbNickInput.value = nick;
    var board = Store ? Store.getLeaderboard(C.GAME_ID) : [];
    var myUid = Store ? Store.getUid() : '';
    var st = Store && Store.getCloudStatus ? Store.getCloudStatus() : { online: false };
    dom.lbCloudTag.textContent = st.online ? '🌐 全服实时榜' : '📴 本地缓存榜';

    if (!board.length) {
      dom.lbRows.innerHTML = '<tr><td colspan="4" class="lb-empty">暂无上榜记录，快去跑出一局雪地新纪录！</td></tr>';
      return;
    }
    dom.lbRows.innerHTML = board.map(function (e, i) {
      var isMe = e.isMe || (myUid && e.uid === myUid);
      var detail = e.badge || ((e.meta && (e.meta.badge || ((e.meta.distance || 0) + 'm · ' + (e.meta.skin || '奶蛙')))) || '--');
      return '<tr class="' + (isMe ? 'is-me' : '') + '">' +
        '<td>#' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(e.nickname || '奶蛙玩家') + (isMe ? ' <span class="me-tag">我</span>' : '') + '</td>' +
        '<td>' + escapeHtml(String(detail).replace('|', '·')) + '</td>' +
        '<td><strong>' + Number(e.score || 0).toLocaleString() + '</strong></td>' +
        '</tr>';
    }).join('');
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function toggleMute() {
    var next = !SR.Audio.isMuted();
    SR.Audio.setMuted(next);
    SR.Save.setMuted(next);
    var icon = next ? '🔇' : '🔊';
    if (dom.btnMenuMute) dom.btnMenuMute.textContent = icon;
    if (dom.btnHudMute) dom.btnHudMute.textContent = icon;
  }

  // ------------------------------------------------------------------
  // 绑定 DOM 与启动
  // ------------------------------------------------------------------
  function bindEvents() {
    dom.btnStart.addEventListener('click', function () { startPlay(false); });
    dom.btnWardrobe.addEventListener('click', openWardrobe);
    dom.btnMissions.addEventListener('click', openMissionModal);
    dom.btnMenuLb.addEventListener('click', openLeaderboard);
    dom.btnMenuSettings.addEventListener('click', openSettings);
    dom.btnMenuMute.addEventListener('click', toggleMute);

    // 局内顶部按钮
    dom.btnHudMute.addEventListener('click', toggleMute);
    dom.btnHudRestart.addEventListener('click', function () { startPlay(true); });
    dom.btnHudPause.addEventListener('click', function () {
      if (state === 'play') {
        state = 'pause';
        SR.Input.setActive(false);
        SR.Audio.playSlideLoop(false);
        SR.Audio.stopRageLaugh();
        dom.pauseModal.classList.remove('hidden');
      }
    });

    // 暂停弹窗
    dom.btnResume.addEventListener('click', function () {
      dom.pauseModal.classList.add('hidden');
      state = 'play';
      SR.Input.setActive(true);
      if (run.rageTimer > 0) SR.Audio.startRageLaugh(currentSkinObj.laughRate || 1.0);
    });
    dom.btnPauseRestart.addEventListener('click', function () { startPlay(true); });
    dom.btnPauseMenu.addEventListener('click', backToMenu);

    // 衣橱互动与旋转预览
    dom.btnWardrobeClose.addEventListener('click', backToMenu);
    dom.tabSkins.addEventListener('click', function () { wardrobeTab = 'skins'; renderWardrobe(); });
    dom.tabPrints.addEventListener('click', function () { wardrobeTab = 'prints'; renderWardrobe(); });
    dom.btnSkinPrev.addEventListener('click', function () {
      wardrobeIdx = (wardrobeIdx - 1 + C.SKINS.length) % C.SKINS.length;
      renderWardrobe();
    });
    dom.btnSkinNext.addEventListener('click', function () {
      wardrobeIdx = (wardrobeIdx + 1) % C.SKINS.length;
      renderWardrobe();
    });
    dom.btnLaughTest.addEventListener('click', function () {
      var sk = C.SKINS[wardrobeIdx];
      SR.Audio.playChuckle(sk.laughRate || 1.0, 1.8);
    });
    dom.btnSkinAction.addEventListener('click', function () {
      var sk = C.SKINS[wardrobeIdx];
      if (SR.Save.data.owned[sk.id]) {
        SR.Save.equipSkin(sk.id);
        showToast('已换上「' + sk.name + '」！');
      } else if (SR.Save.buySkin(sk.id)) {
        SR.Audio.playPowerup('warmer');
        SR.Audio.playChuckle(sk.laughRate || 1.0, 1.5);
        showToast('🎉 恭喜解锁并穿戴「' + sk.name + '」！');
      } else {
        showToast('奶盖不足，再去雪地里多跑几局攒点吧！');
      }
      renderWardrobe();
      refreshTopCurrency();
    });
    dom.skinStrip.addEventListener('click', function (e) {
      var btn = e.target.closest('.skin-pill');
      if (!btn) return;
      wardrobeIdx = Number(btn.getAttribute('data-idx')) || 0;
      renderWardrobe();
    });
    dom.printList.addEventListener('click', function (e) {
      var btn = e.target.closest('.print-btn');
      if (!btn) return;
      var pid = btn.getAttribute('data-pid');
      if (SR.Save.equipPrint(pid)) {
        showToast('雪痕印记已切换！');
        renderWardrobe();
      }
    });

    // 衣橱旋转拖拽（鼠标 & 触屏）
    var dragTarget = dom.wardrobeDragZone;
    if (dragTarget) {
      dragTarget.addEventListener('pointerdown', function (e) {
        draggingWardrobe = true; dragLastX = e.clientX;
      });
      global.addEventListener('pointermove', function (e) {
        if (!draggingWardrobe || state !== 'wardrobe') return;
        var dx = e.clientX - dragLastX;
        dragLastX = e.clientX;
        previewYaw += dx * 0.012;
      });
      global.addEventListener('pointerup', function () { draggingWardrobe = false; });
    }

    // 任务 & 签到
    dom.btnMissionClose.addEventListener('click', function () { dom.missionModal.classList.add('hidden'); refreshTopCurrency(); });
    dom.btnClaimLogin.addEventListener('click', function () {
      var rew = SR.Save.claimLogin();
      if (rew) {
        SR.Audio.playCoin(3);
        var msg = '🎁 签到成功，获得 🍠×' + (rew.potatoes || 1);
        if (rew.coinsGranted > 0) {
          msg += ' + ' + rew.coinsGranted + ' 奶盖';
          if (rew.capped) msg += '（已达今日福利上限）';
        } else if (rew.coinsRequested > 0 && rew.capped) {
          msg += '（今日奶盖福利已达上限）';
        }
        showToast(msg + '！');
        renderMissionModal();
        refreshTopCurrency();
      }
    });
    dom.missionList.addEventListener('click', function (e) {
      var btn = e.target.closest('.m-claim');
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-mi'));
      var rew = SR.Save.claimMission(idx);
      if (rew) {
        SR.Audio.playCoin(5);
        var msg = '🎉 任务奖励 🍠×' + (rew.potatoes || 1);
        if (rew.allDoneBonus > 0) msg += ' + 全清加赠 🍠×' + rew.allDoneBonus;
        if (rew.coinsGranted > 0) {
          msg += ' + ' + rew.coinsGranted + ' 奶盖';
          if (rew.capped) msg += '（已达今日福利上限）';
        } else if (rew.coinsRequested > 0 && rew.capped) {
          msg += '（今日奶盖福利已达上限）';
        }
        showToast(msg + '！');
        renderMissionModal();
        refreshTopCurrency();
      }
    });

    // 设置
    dom.btnSettingsClose.addEventListener('click', function () { dom.settingsModal.classList.add('hidden'); });
    dom.rngMusic.addEventListener('input', function () {
      var v = Number(dom.rngMusic.value) / 100;
      SR.Save.data.settings.music = v;
      SR.Audio.setVolumes(v, SR.Save.data.settings.sfx);
      SR.Save.saveSoon();
    });
    dom.rngSfx.addEventListener('input', function () {
      var v = Number(dom.rngSfx.value) / 100;
      SR.Save.data.settings.sfx = v;
      SR.Audio.setVolumes(SR.Save.data.settings.music, v);
      SR.Save.saveSoon();
    });
    dom.selQuality.addEventListener('change', function () {
      SR.Save.data.settings.quality = dom.selQuality.value;
      SR.Save.save();
      lowQuality = detectQuality();
      renderer.shadowMap.enabled = !lowQuality;
      resize();
      showToast('画质已切换为：' + dom.selQuality.options[dom.selQuality.selectedIndex].text);
    });
    dom.chkShake.addEventListener('change', function () {
      SR.Save.data.settings.shake = dom.chkShake.checked;
      SR.Save.saveSoon();
    });
    dom.chkFps.addEventListener('change', function () {
      SR.Save.data.settings.fps = dom.chkFps.checked;
      dom.fpsBadge.classList.toggle('hidden', !dom.chkFps.checked);
      SR.Save.saveSoon();
    });

    // 复活 & 结算
    dom.btnReviveUse.addEventListener('click', doRevive);
    dom.btnReviveSkip.addEventListener('click', finishRun);
    dom.btnOverRestart.addEventListener('click', function () { startPlay(true); });
    dom.btnOverMenu.addEventListener('click', backToMenu);
    dom.btnOverLb.addEventListener('click', openLeaderboard);

    // 排行榜
    dom.btnLbClose.addEventListener('click', function () { dom.lbModal.classList.add('hidden'); });
    dom.btnLbNickSave.addEventListener('click', function () {
      if (global.PlayroomStore && dom.lbNickInput.value.trim()) {
        global.PlayroomStore.setNickname(dom.lbNickInput.value.trim());
        showToast('昵称已更新！');
        renderLeaderboard();
      }
    });

    // 全局输入与窗口
    SR.Input.attach(dom.canvas, {
      onPause: function () {
        if (state === 'play') {
          state = 'pause';
          SR.Input.setActive(false);
          SR.Audio.playSlideLoop(false);
          SR.Audio.stopRageLaugh();
          dom.pauseModal.classList.remove('hidden');
        } else if (state === 'pause') {
          dom.pauseModal.classList.add('hidden');
          state = 'play';
          SR.Input.setActive(true);
          if (run.rageTimer > 0) SR.Audio.startRageLaugh(currentSkinObj.laughRate || 1.0);
        }
      },
      onMute: toggleMute,
      onRestart: function () {
        if (state === 'play' || state === 'pause' || state === 'over') startPlay(true);
      },
      onAnyInput: function () { SR.Audio.unlock(); }
    });

    global.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state === 'play') {
        state = 'pause';
        SR.Input.setActive(false);
        SR.Audio.playSlideLoop(false);
        SR.Audio.stopRageLaugh();
        dom.pauseModal.classList.remove('hidden');
      }
    });
  }

  function cacheDom() {
    var ids = [
      'canvas', 'hud', 'hudScore', 'hudDist', 'hudCoins', 'hudTerrain', 'rageBox', 'rageLabel', 'rageFill', 'hudPowers',
      'btnHudMute', 'btnHudRestart', 'btnHudPause', 'dangerOverlay', 'centerBanner', 'bannerTitle', 'bannerSub', 'actionHintPill',
      'floatLayer', 'toast', 'fpsBadge',
      'menuOverlay', 'menuNaigaiPill', 'menuCoins', 'menuPotatoes', 'menuBest', 'menuSkinTag', 'missionDot',
      'btnStart', 'btnWardrobe', 'btnMissions', 'btnMenuLb', 'btnMenuSettings', 'btnMenuMute',
      'wardrobeModal', 'wardrobeNaigaiPill', 'wardrobeCoins', 'wardrobeDragZone', 'wardrobeLoading', 'btnWardrobeClose',
      'tabSkins', 'tabPrints', 'skinPanel', 'printPanel', 'skinName', 'skinRarity', 'skinDesc', 'skinIndex',
      'skinProgressWrap', 'skinProgressFill', 'skinProgressText', 'btnSkinPrev', 'btnSkinNext', 'btnLaughTest',
      'btnSkinAction', 'skinStrip', 'printList',
      'missionModal', 'btnMissionClose', 'loginStrip', 'btnClaimLogin', 'missionList',
      'settingsModal', 'btnSettingsClose', 'rngMusic', 'rngSfx', 'selQuality', 'chkShake', 'chkFps',
      'pauseModal', 'btnResume', 'btnPauseRestart', 'btnPauseMenu',
      'reviveModal', 'reviveCostText', 'reviveBar', 'reviveSec', 'btnReviveUse', 'btnReviveSkip',
      'overModal', 'overNewBest', 'overScore', 'overDist', 'overDeep', 'overRage', 'overCoins', 'overBest',
      'overGoalBox', 'overGoalText', 'overGoalFill', 'overNotice', 'btnOverRestart', 'btnOverMenu', 'btnOverLb',
      'lbModal', 'btnLbClose', 'lbCloudTag', 'lbNickInput', 'btnLbNickSave', 'lbRows'
    ];
    ids.forEach(function (id) { dom[id] = $(id); });
  }

  function init() {
    SR.Save.load();
    cacheDom();
    hydrateNaigaiIcons();

    if (global.PlayroomStore && typeof global.PlayroomStore.onWalletUpdate === 'function') {
      global.PlayroomStore.onWalletUpdate(function () {
        refreshTopCurrency();
        if (state === 'wardrobe' && dom.wardrobeModal && !dom.wardrobeModal.classList.contains('hidden')) {
          renderWardrobe();
        }
        if (state === 'over' && dom.overModal && !dom.overModal.classList.contains('hidden')) {
          var d = SR.Save.data;
          var bal = getWalletBalance();
          var nextSkin = C.SKINS.find(function (s) { return !d.owned[s.id]; });
          if (nextSkin) {
            var pct = nextSkin.price > 0 ? Math.min(100, Math.floor((bal / nextSkin.price) * 100)) : 100;
            var lack = Math.max(0, nextSkin.price - bal);
            dom.overGoalText.textContent = '距离「' + nextSkin.name + '」还差 ' + fmtCoins(lack) + ' 奶盖（精确 ' + fmtExact(lack) + ' · 当前 ' + fmtCoins(bal) + '）';
            dom.overGoalFill.style.width = pct + '%';
          }
        }
      });
    }

    var s = SR.Save.data.settings;
    SR.Audio.setVolumes(s.music, s.sfx);
    SR.Audio.setMuted(!!s.muted);
    var mIcon = s.muted ? '🔇' : '🔊';
    if (dom.btnMenuMute) dom.btnMenuMute.textContent = mIcon;
    if (dom.btnHudMute) dom.btnHudMute.textContent = mIcon;
    if (dom.fpsBadge) dom.fpsBadge.classList.toggle('hidden', !s.fps);

    initThree();
    bindEvents();
    refreshTopCurrency();

    var migNotice = SR.Save.getMigrationNotice();
    if (migNotice && migNotice.migrated && migNotice.legacy > 0) {
      showToast('🧋 旧雪地金币 ' + migNotice.legacy + ' 已按 2.5:1 折算为 +' + migNotice.added + ' 奶盖！');
    }

    loadSkinModel(SR.Save.data.skin).then(function () {
      SR.ready = true;
    });

    global.requestAnimationFrame(frame);
  }

  // 对外暴露测试/调试只读视图与快速调测接口
  SR.Game = {
    init: init,
    startPlay: startPlay,
    openWardrobe: openWardrobe,
    openLeaderboard: openLeaderboard,
    triggerRage: triggerRage,
    finishRun: finishRun,
    setDangerUi: setDangerUi,
    get state() { return state; },
    get player() { return player; },
    get run() { return run; },
    get activeChar() { return activeChar; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
