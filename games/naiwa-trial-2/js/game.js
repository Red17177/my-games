/* ==========================================================================
   《奶蛙的试炼 修仙版》主控引擎 (js/game.js)
   - 主循环、WASD/方向键/虚拟摇杆 + 空格/右键「万剑归宗」
   - 联动独立粒子引擎 Trial2VFX、5 大秘境中立灵兽与上古仙宝、3 档宝箱与隐藏「鸿蒙奶道祖」真结局
   - 寒玉冰湖微滑物理 + 5 大秘境战术小地图（含中立灵兽与仙箱标点）+ WebAudio 仙侠合成音效
   - 接入全站 PlayroomStore 排行榜与奶盖奖励
   ========================================================================== */

(function () {
  'use strict';

  var CFG = window.Trial2Config;
  var VFX = window.Trial2VFX;
  var Sprites = window.Trial2Sprites;
  var World = window.Trial2World;
  var Skills = window.Trial2Skills;
  var Enemies = window.Trial2Enemies;

  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d');
  var minimapCanvas = document.getElementById('minimapCanvas');
  var mmCtx = minimapCanvas.getContext('2d');

  var dom = {
    app: document.getElementById('app'),
    damageVignette: document.getElementById('damageVignette'),
    tribulationFlash: document.getElementById('tribulationFlash'),
    hud: document.getElementById('hud'),
    hudRealm: document.getElementById('hudRealm'),
    hudLevel: document.getElementById('hudLevel'),
    hudKills: document.getElementById('hudKills'),
    hudBossCount: document.getElementById('hudBossCount'),
    hudHpFill: document.getElementById('hudHpFill'),
    hudHpText: document.getElementById('hudHpText'),
    hudExpFill: document.getElementById('hudExpFill'),
    hudExpText: document.getElementById('hudExpText'),
    hudIntentFill: document.getElementById('hudIntentFill'),
    hudIntentText: document.getElementById('hudIntentText'),
    hudWeapons: document.getElementById('hudWeapons'),
    hudRelics: document.getElementById('hudRelics'),
    hudTimer: document.getElementById('hudTimer'),
    hudNextEvent: document.getElementById('hudNextEvent'),
    bossBar: document.getElementById('bossBar'),
    bossPhaseTag: document.getElementById('bossPhaseTag'),
    bossName: document.getElementById('bossName'),
    bossHpPct: document.getElementById('bossHpPct'),
    bossHpFill: document.getElementById('bossHpFill'),
    bossPhaseMark: document.getElementById('bossPhaseMark'),
    btnLandscape: document.getElementById('btnLandscape'),
    btnMute: document.getElementById('btnMute'),
    btnPause: document.getElementById('btnPause'),
    minimapZoneTag: document.getElementById('minimapZoneTag'),
    alertBanner: document.getElementById('alertBanner'),
    alertBadge: document.getElementById('alertBadge'),
    alertTitle: document.getElementById('alertTitle'),
    alertSub: document.getElementById('alertSub'),
    btnLevelUp: document.getElementById('btnLevelUp'),
    lvUpCount: document.getElementById('lvUpCount'),
    btnWanJian: document.getElementById('btnWanJian'),
    wjIcon: document.getElementById('wjIcon'),
    wjText: document.getElementById('wjText'),
    wjPct: document.getElementById('wjPct'),
    joystickZone: document.getElementById('joystickZone'),
    touchJoystick: document.getElementById('touchJoystick'),
    joystickBase: document.getElementById('joystickBase'),
    joyKnob: document.getElementById('joyKnob'),
    startModal: document.getElementById('startModal'),
    startBestScore: document.getElementById('startBestScore'),
    startBestTime: document.getElementById('startBestTime'),
    startBestKills: document.getElementById('startBestKills'),
    starterPicker: document.getElementById('starterPicker'),
    btnStart: document.getElementById('btnStart'),
    btnStartBoard: document.getElementById('btnStartBoard'),
    levelUpModal: document.getElementById('levelUpModal'),
    levelUpBadge: document.getElementById('levelUpBadge'),
    levelUpTitle: document.getElementById('levelUpTitle'),
    upgradeCards: document.getElementById('upgradeCards'),
    btnReroll: document.getElementById('btnReroll'),
    rerollLeft: document.getElementById('rerollLeft'),
    pauseModal: document.getElementById('pauseModal'),
    btnResume: document.getElementById('btnResume'),
    btnPauseRestart: document.getElementById('btnPauseRestart'),
    resultModal: document.getElementById('resultModal'),
    resBadge: document.getElementById('resBadge'),
    resTitle: document.getElementById('resTitle'),
    resSub: document.getElementById('resSub'),
    resScore: document.getElementById('resScore'),
    resRealm: document.getElementById('resRealm'),
    resTime: document.getElementById('resTime'),
    resKills: document.getElementById('resKills'),
    naigaiBanner: document.getElementById('naigaiBanner'),
    btnRetry: document.getElementById('btnRetry'),
    btnResBoard: document.getElementById('btnResBoard')
  };

  // -------------------- 仙侠 WebAudio 合成音效 --------------------
  var audioCtx = null;
  var muted = false;
  var lastSwordSfx = 0;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTone(freq, endFreq, dur, type, vol) {
    var ac = ensureAudio();
    if (!ac) return;
    try {
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), ac.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.08, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch (e) {}
  }

  function sfxSwordHit() {
    var now = performance.now();
    if (now - lastSwordSfx < 90) return;
    lastSwordSfx = now;
    playTone(920 + Math.random() * 240, 420, 0.07, 'triangle', 0.045);
  }

  function sfxWanJian() {
    playTone(520, 1480, 0.34, 'sawtooth', 0.08);
    setTimeout(function () { playTone(780, 1760, 0.32, 'triangle', 0.07); }, 70);
  }

  function sfxLevelUp() {
    var notes = [523, 659, 784, 1046];
    for (var i = 0; i < notes.length; i++) {
      (function (n, idx) {
        setTimeout(function () { playTone(n, n * 1.02, 0.24, 'triangle', 0.08); }, idx * 75);
      })(notes[i], i);
    }
  }

  function sfxHurt() {
    playTone(190, 72, 0.16, 'sawtooth', 0.09);
  }

  function sfxBossRoar() {
    playTone(140, 56, 0.52, 'sawtooth', 0.11);
  }

  // -------------------- 游戏核心状态 --------------------
  var state = 'menu';
  var time = 0;
  var elapsed = 0;
  var lastFrame = 0;
  var viewW = window.innerWidth;
  var viewH = window.innerHeight;
  var camX = CFG.WORLD.centerX - viewW / 2;
  var camY = CFG.WORLD.centerY - viewH / 2;
  var shakeTime = 0;
  var shakeMag = 0;
  var bannerTimer = 0;
  var pendingLevelUps = 0;
  var hudWeaponKey = '';
  var hudRelicKey = '';

  var player = {};

  function resetPlayer() {
    player = {
      x: CFG.WORLD.centerX,
      y: CFG.WORLD.centerY,
      vx: 0,
      vy: 0,
      radius: CFG.PLAYER.radius,
      hp: CFG.PLAYER.maxHp,
      maxHp: CFG.PLAYER.maxHp,
      level: 1,
      exp: 0,
      expToNext: CFG.getExpToNextLevel(1),
      intent: 35,
      intentMax: CFG.PLAYER.intentMax,
      facing: 0,
      isMoving: false,
      movePhase: 0,
      invuln: 0,
      wanJianTimer: 0,
      inLanternZone: false,
      onIce: false,
      fireSwordTimer: 0
    };
  }

  // -------------------- 视口尺寸与一键横屏适配 --------------------
  var virtualLandscape = false;
  var nativeLandscapeLocked = false;

  function isPhysicalPortrait() {
    return window.innerHeight > window.innerWidth;
  }

  function updateOrientationUI() {
    var portrait = isPhysicalPortrait();
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!portrait && virtualLandscape) {
      virtualLandscape = false;
      if (dom.app) dom.app.classList.remove('is-virtual-landscape');
    }
    if (!fsEl && nativeLandscapeLocked && portrait) {
      nativeLandscapeLocked = false;
    }
    var active = Boolean(virtualLandscape || nativeLandscapeLocked || (fsEl && !portrait));
    if (dom.btnLandscape) {
      var label = active ? '退出横屏' : '一键横屏';
      dom.btnLandscape.classList.toggle('is-active', active);
      dom.btnLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnLandscape.title = label;
      dom.btnLandscape.setAttribute('aria-label', label);
    }
  }

  function resize() {
    updateOrientationUI();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = (dom.app && dom.app.clientWidth) ? dom.app.clientWidth : window.innerWidth;
    var h = (dom.app && dom.app.clientHeight) ? dom.app.clientHeight : window.innerHeight;
    viewW = Math.max(240, Math.round(w));
    viewH = Math.max(240, Math.round(h));
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state === 'menu') {
      camX = Math.max(0, CFG.WORLD.centerX - viewW / 2);
      camY = Math.max(0, CFG.WORLD.centerY - viewH / 2);
    }
  }

  function scheduleResizePass() {
    resize();
    setTimeout(resize, 120);
    setTimeout(resize, 340);
  }

  function toggleLandscapeMode() {
    resetJoystick();
    ensureAudio();
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (virtualLandscape) {
      virtualLandscape = false;
      nativeLandscapeLocked = false;
      if (dom.app) dom.app.classList.remove('is-virtual-landscape');
      scheduleResizePass();
      return;
    }
    if (nativeLandscapeLocked || fsEl) {
      nativeLandscapeLocked = false;
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
      try { if (fsEl && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) {}
      scheduleResizePass();
      return;
    }
    if (!isPhysicalPortrait()) {
      try {
        var req = (dom.app && (dom.app.requestFullscreen || dom.app.webkitRequestFullscreen));
        if (req) req.call(dom.app).catch(function () {});
      } catch (e) {}
      scheduleResizePass();
      return;
    }
    // 手机竖屏：优先尝试原生全屏横屏，不支持则立即切换 90° 虚拟横屏
    var fallbackToVirtual = function () {
      if (isPhysicalPortrait()) {
        virtualLandscape = true;
        if (dom.app) dom.app.classList.add('is-virtual-landscape');
        scheduleResizePass();
      }
    };
    try {
      var reqFs = dom.app && (dom.app.requestFullscreen || dom.app.webkitRequestFullscreen);
      if (reqFs && screen.orientation && typeof screen.orientation.lock === 'function') {
        Promise.resolve(reqFs.call(dom.app)).then(function () {
          return screen.orientation.lock('landscape');
        }).then(function () {
          nativeLandscapeLocked = true;
          scheduleResizePass();
        }).catch(fallbackToVirtual);
      } else {
        fallbackToVirtual();
      }
    } catch (e) {
      fallbackToVirtual();
    }
  }

  window.addEventListener('resize', scheduleResizePass);
  window.addEventListener('orientationchange', function () { resetJoystick(); scheduleResizePass(); });
  document.addEventListener('fullscreenchange', scheduleResizePass);
  document.addEventListener('webkitfullscreenchange', scheduleResizePass);
  resize();

  // -------------------- 输入系统（键盘 + 全屏动态触屏摇杆） --------------------
  var keys = {};
  var joyActive = false;
  var joyPointerId = null;
  var joyOriginX = 0;
  var joyOriginY = 0;
  var joyX = 0;
  var joyY = 0;
  var JOY_MAX_R = 44;

  function toStageCoords(clientX, clientY) {
    if (dom.app && dom.app.classList.contains('is-virtual-landscape')) {
      var rect = dom.app.getBoundingClientRect();
      var rw = Math.max(1, rect.width);
      var rh = Math.max(1, rect.height);
      var lw = dom.app.clientWidth || rh;
      var lh = dom.app.clientHeight || rw;
      return {
        x: ((clientY - rect.top) / rh) * lw,
        y: (1 - (clientX - rect.left) / rw) * lh
      };
    }
    return { x: clientX, y: clientY };
  }

  function isInteractiveTarget(el) {
    if (!el || !el.closest) return false;
    return !!el.closest('button, a, .modal-backdrop, .icon-btn, .wanjian-btn, .back-hall-pill');
  }

  function resetJoystick() {
    joyActive = false;
    joyPointerId = null;
    joyX = 0;
    joyY = 0;
    if (dom.touchJoystick) dom.touchJoystick.classList.add('hidden');
    if (dom.joyKnob) dom.joyKnob.style.transform = 'translate3d(0px, 0px, 0)';
  }

  function updateJoyVisual(dx, dy) {
    if (!dom.touchJoystick || !dom.joystickBase || !dom.joyKnob) return;
    dom.touchJoystick.classList.remove('hidden');
    dom.joystickBase.style.left = joyOriginX + 'px';
    dom.joystickBase.style.top = joyOriginY + 'px';
    dom.joyKnob.style.transform = 'translate3d(' + dx + 'px, ' + dy + 'px, 0)';
  }

  function updateJoyFromPoint(clientX, clientY) {
    var pt = toStageCoords(clientX, clientY);
    var dx = pt.x - joyOriginX;
    var dy = pt.y - joyOriginY;
    var d = Math.hypot(dx, dy);
    if (d > JOY_MAX_R) {
      dx = (dx / d) * JOY_MAX_R;
      dy = (dy / d) * JOY_MAX_R;
    }
    joyX = dx / JOY_MAX_R;
    joyY = dy / JOY_MAX_R;
    updateJoyVisual(dx, dy);
  }

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    keys[k] = true;
    if (e.code === 'Space' && state === 'playing') {
      e.preventDefault();
      tryWanJian();
    } else if ((k === 'e' || e.code === 'Tab') && state === 'playing' && pendingLevelUps > 0) {
      e.preventDefault();
      openLevelUpModal();
    } else if ((k === 'escape' || k === 'p') && (state === 'playing' || state === 'paused')) {
      togglePause();
    } else if (k === 'm') {
      muted = !muted;
      dom.btnMute.textContent = muted ? '🔇' : '🔊';
    }
  });
  window.addEventListener('keyup', function (e) {
    keys[e.key.toLowerCase()] = false;
  });

  function clearAllInputs(autoPause) {
    keys = {};
    resetJoystick();
    if (autoPause && state === 'playing') togglePause();
  }
  window.addEventListener('blur', function () { clearAllInputs(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearAllInputs(true);
  });

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    if (state === 'playing') tryWanJian();
  });

  // 触屏全屏任意位置按住浮现动态摇杆（Pointer Events 主通道，自动兼容虚拟横屏）
  canvas.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    if (e.pointerType !== 'mouse') e.preventDefault();
    ensureAudio();
    if (joyActive) return;
    var pt = toStageCoords(e.clientX, e.clientY);
    joyActive = true;
    joyPointerId = e.pointerId;
    joyOriginX = pt.x;
    joyOriginY = pt.y;
    joyX = 0;
    joyY = 0;
    updateJoyVisual(0, 0);
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
  }, { passive: false });

  window.addEventListener('pointermove', function (e) {
    if (!joyActive || e.pointerId !== joyPointerId) return;
    updateJoyFromPoint(e.clientX, e.clientY);
  });

  function onPointerRelease(e) {
    if (!joyActive || e.pointerId !== joyPointerId) return;
    resetJoystick();
  }
  window.addEventListener('pointerup', onPointerRelease);
  window.addEventListener('pointercancel', onPointerRelease);

  // -------------------- 初始法宝选择 / 随机 --------------------
  var STARTER_KEY = 'naiwa_trial_2_starter_v1';
  var selectedStarter = 'random';
  try {
    var savedStarter = localStorage.getItem(STARTER_KEY);
    if (savedStarter === 'random' || (savedStarter && CFG.WEAPONS[savedStarter])) {
      selectedStarter = savedStarter;
    }
  } catch (e) {}

  function renderStarterPicker() {
    if (!dom.starterPicker) return;
    var items = [{ id: 'random', icon: '🎲', label: '随机法宝' }];
    var wKeys = Object.keys(CFG.WEAPONS);
    for (var i = 0; i < wKeys.length; i++) {
      var w = CFG.WEAPONS[wKeys[i]];
      items.push({ id: w.id, icon: w.icon, label: w.name.slice(0, 4) });
    }
    dom.starterPicker.innerHTML = '';
    for (var j = 0; j < items.length; j++) {
      (function (it) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'starter-chip' + (selectedStarter === it.id ? ' is-selected' : '');
        btn.innerHTML = '<span>' + it.icon + '</span><span>' + it.label + '</span>';
        btn.addEventListener('click', function () {
          selectedStarter = it.id;
          try { localStorage.setItem(STARTER_KEY, selectedStarter); } catch (e) {}
          renderStarterPicker();
        });
        dom.starterPicker.appendChild(btn);
      })(items[j]);
    }
  }

  // -------------------- 本地最佳记录 --------------------
  var BEST_KEY = 'naiwa_trial_2_best_v1';
  function loadBestRecord() {
    try {
      var raw = localStorage.getItem(BEST_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { score: 0, time: 0, kills: 0 };
  }
  function saveBestRecord(score, sec, kills) {
    var prev = loadBestRecord();
    var next = {
      score: Math.max(prev.score || 0, Math.round(score || 0)),
      time: Math.max(prev.time || 0, Math.round(sec || 0)),
      kills: Math.max(prev.kills || 0, Math.round(kills || 0))
    };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch (e) {}
    syncStartBestRecord();
  }
  function syncStartBestRecord() {
    var rec = loadBestRecord();
    if (dom.startBestScore) dom.startBestScore.textContent = rec.score || 0;
    if (dom.startBestTime) dom.startBestTime.textContent = formatTime(rec.time || 0);
    if (dom.startBestKills) dom.startBestKills.textContent = rec.kills || 0;
  }

  // -------------------- 横幅与震屏反馈 --------------------
  function showBanner(badge, title, sub) {
    dom.alertBadge.textContent = badge || '秘境异象';
    dom.alertTitle.textContent = title || '';
    dom.alertSub.textContent = sub || '';
    dom.alertBanner.classList.remove('hidden');
    bannerTimer = 3.4;
  }

  function triggerShake(dur, mag) {
    shakeTime = Math.max(shakeTime, dur);
    shakeMag = Math.max(shakeMag, mag);
  }

  function flashTribulation() {
    dom.tribulationFlash.classList.add('active');
    setTimeout(function () { dom.tribulationFlash.classList.remove('active'); }, 260);
  }

  function damagePlayer(amount) {
    if (state !== 'playing' || player.invuln > 0) return;
    player.hp = Math.max(0, player.hp - Math.round(amount));
    player.invuln = CFG.PLAYER.hitInvuln;
    sfxHurt();
    triggerShake(0.2, 7);
    dom.damageVignette.classList.add('active');
    setTimeout(function () { dom.damageVignette.classList.remove('active'); }, 180);

    if (player.hp <= 0) {
      finishRun(false, false);
    }
  }

  function tryWanJian() {
    return Skills.triggerWanJian(player, Enemies, {
      onWanJian: function (tierInfo) {
        sfxWanJian();
        triggerShake(0.32, (tierInfo && tierInfo.shake) || 8);
        showBanner((tierInfo && tierInfo.badge) || '剑意爆发', ((tierInfo && tierInfo.name) || '万剑归宗') + '！', (tierInfo && tierInfo.sub) || '青锋化雨，荡平群魔');
      }
    });
  }

  // -------------------- 非打断式境界突破弹窗 --------------------
  function openLevelUpModal() {
    if (pendingLevelUps <= 0) return;
    state = 'levelup';
    resetJoystick();
    var remTxt = pendingLevelUps > 1 ? (' · 待领悟 ' + pendingLevelUps + ' 次') : '';
    dom.levelUpBadge.textContent = '境界精进 · ' + CFG.getRealmName(player.level) + ' (Lv.' + player.level + ')' + remTxt;
    dom.levelUpTitle.textContent = '择一道法宝 / 心法精修';
    renderUpgradeCards();
    dom.levelUpModal.classList.remove('hidden');
  }

  function renderUpgradeCards() {
    var opts = Skills.getUpgradeOptions(3);
    dom.upgradeCards.innerHTML = '';
    for (var i = 0; i < opts.length; i++) {
      (function (opt) {
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'up-card' + (opt.type === 'evolve' ? ' evolve' : '');
        card.innerHTML =
          '<div class="up-head">' +
            '<span class="up-ico">' + opt.icon + '</span>' +
            '<span class="up-lv">' + opt.badge + '</span>' +
          '</div>' +
          '<div class="up-name">' + opt.name + '</div>' +
          '<div class="up-desc">' + opt.desc + '</div>';
        card.addEventListener('click', function () {
          Skills.applyUpgrade(opt, player);
          pendingLevelUps = Math.max(0, pendingLevelUps - 1);
          if (pendingLevelUps > 0) {
            openLevelUpModal();
          } else {
            dom.levelUpModal.classList.add('hidden');
            state = 'playing';
            lastFrame = performance.now();
          }
        });
        dom.upgradeCards.appendChild(card);
      })(opts[i]);
    }
    dom.rerollLeft.textContent = Skills.getRerollsLeft();
    dom.btnReroll.disabled = Skills.getRerollsLeft() <= 0;
  }

  // -------------------- 局内开始 / 暂停 / 结算 --------------------
  function startGame() {
    ensureAudio();
    resetJoystick();
    resetPlayer();
    if (VFX) VFX.reset();
    World.reset();
    var actualStarter = Skills.reset(selectedStarter);
    Enemies.reset();
    time = 0;
    elapsed = 0;
    shakeTime = 0;
    bannerTimer = 0;
    pendingLevelUps = 0;
    hudWeaponKey = '';
    hudRelicKey = '';
    camX = player.x - viewW / 2;
    camY = player.y - viewH / 2;

    dom.startModal.classList.add('hidden');
    dom.pauseModal.classList.add('hidden');
    dom.resultModal.classList.add('hidden');
    dom.levelUpModal.classList.add('hidden');
    dom.hud.classList.remove('hidden');
    if (dom.joystickZone) dom.joystickZone.classList.remove('hidden');
    state = 'playing';
    lastFrame = performance.now();
    var stObj = CFG.WEAPONS[actualStarter] || CFG.WEAPONS.flying_sword;
    var stTag = selectedStarter === 'random' ? '随机初始法宝' : '初始本命法宝';
    showBanner(stTag, stObj.icon + ' ' + stObj.name, '击破秘境灵兽夺上古仙宝，集齐 2 件可解锁隐藏「鸿蒙奶道祖」真结局！');
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      resetJoystick();
      dom.pauseModal.classList.remove('hidden');
    } else if (state === 'paused') {
      state = 'playing';
      dom.pauseModal.classList.add('hidden');
      lastFrame = performance.now();
    }
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function finishRun(isVictory, isTrueEnding) {
    state = isVictory ? 'victory' : 'gameover';
    resetJoystick();
    if (dom.joystickZone) dom.joystickZone.classList.add('hidden');
    var finalScore = Enemies.getScore() + Math.floor(elapsed * 5) + (isVictory ? (isTrueEnding ? 5000 : 2500) : 0);
    var realm = CFG.getRealmName(player.level);
    saveBestRecord(finalScore, elapsed, Enemies.getKills());

    if (isVictory && isTrueEnding) {
      dom.resBadge.textContent = '🌌 鸿蒙弑神 · 真结局通关';
      dom.resTitle.textContent = '斩破鸿蒙奶道祖，证道无上剑仙！';
      dom.resSub.textContent = '你集齐上古仙宝并击碎星辰混沌真身，已登临《奶蛙的试炼 修仙版》最高荣耀！';
    } else if (isVictory) {
      dom.resBadge.textContent = '✨ 渡劫飞升 · 试炼通关';
      dom.resTitle.textContent = '斩落雷劫金身奶帝，御剑飞升！';
      dom.resSub.textContent = '提示：击破 2 只以上秘境中立灵兽再斩奶帝，即可开启隐藏真结局「鸿蒙奶道祖」！';
    } else {
      dom.resBadge.textContent = '⚔️ 道途暂歇 · 卷土重来';
      dom.resTitle.textContent = '身陨秘境，剑意未绝';
      dom.resSub.textContent = '小贴士：顺路砍爆小地图上的青铜/碧玉仙箱拿还魂丹与天雷符，续航飙升！';
    }

    dom.resScore.textContent = finalScore;
    dom.resRealm.textContent = realm;
    dom.resTime.textContent = formatTime(elapsed);
    dom.resKills.textContent = Enemies.getKills();

    dom.naigaiBanner.classList.add('hidden');
    if (window.PlayroomStore && typeof window.PlayroomStore.recordScore === 'function') {
      try {
        var res = window.PlayroomStore.recordScore('naiwa-trial-2', finalScore, {
          realm: realm,
          kills: Enemies.getKills(),
          bossKills: Enemies.getBossKills(),
          durationSec: Math.round(elapsed),
          victory: isVictory,
          trueEnding: !!isTrueEnding,
          badge: (isTrueEnding ? '🌌弑神' : (isVictory ? ('✨' + realm) : realm)) + ' | ' + Enemies.getKills() + '斩'
        });
        var earned = (res && res.coins && res.coins.earned) ? res.coins.earned : 0;
        if (earned > 0) {
          var pbTxt = (res.coins.pbBonus > 0) ? ('（含破纪录 +' + res.coins.pbBonus + '）') : '';
          dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖' + pbTxt;
          dom.naigaiBanner.classList.remove('hidden');
        }
      } catch (e) {}
    }

    dom.resultModal.classList.remove('hidden');
  }

  // -------------------- 5 大区域战术小地图（含中立灵兽与宝箱标点） --------------------
  function renderMinimap() {
    var mw = minimapCanvas.width;
    var mh = minimapCanvas.height;
    var sx = mw / CFG.WORLD.width;
    var sy = mh / CFG.WORLD.height;

    mmCtx.clearRect(0, 0, mw, mh);
    mmCtx.fillStyle = 'rgba(30, 41, 59, 0.85)'; mmCtx.fillRect(0, 0, mw / 2, mh / 2);
    mmCtx.fillStyle = 'rgba(49, 46, 129, 0.82)'; mmCtx.fillRect(mw / 2, 0, mw / 2, mh / 2);
    mmCtx.fillStyle = 'rgba(14, 116, 144, 0.8)'; mmCtx.fillRect(0, mh / 2, mw / 2, mh / 2);
    mmCtx.fillStyle = 'rgba(124, 45, 18, 0.82)'; mmCtx.fillRect(mw / 2, mh / 2, mw / 2, mh / 2);
    mmCtx.fillStyle = 'rgba(20, 83, 45, 0.85)';
    mmCtx.beginPath();
    mmCtx.arc(mw / 2, mh / 2, Math.max(14, 1120 * sx), 0, Math.PI * 2);
    mmCtx.fill();

    // 东南飞升青莲祭坛标圈
    if (CFG.FINAL_BOSS) {
      mmCtx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
      mmCtx.lineWidth = 1.2;
      mmCtx.beginPath();
      mmCtx.arc(CFG.FINAL_BOSS.sanctumX * sx, CFG.FINAL_BOSS.sanctumY * sy, Math.max(6, CFG.FINAL_BOSS.sanctumRadius * sx), 0, Math.PI * 2);
      mmCtx.stroke();
    }

    // 传送阵
    var portals = World.getPortals();
    for (var p = 0; p < portals.length; p++) {
      mmCtx.fillStyle = '#38bdf8';
      mmCtx.beginPath();
      mmCtx.arc(portals[p].x * sx, portals[p].y * sy, 3.0, 0, Math.PI * 2);
      mmCtx.fill();
    }

    // 仙侠宝箱（绿/紫小方块）
    var chests = Enemies.getChests ? Enemies.getChests() : [];
    for (var ci = 0; ci < chests.length; ci++) {
      mmCtx.fillStyle = chests[ci].color;
      mmCtx.fillRect(chests[ci].x * sx - 2, chests[ci].y * sy - 2, 4, 4);
    }

    // 灵气泉眼
    var spring = World.getSpiritSpring();
    if (spring) {
      mmCtx.fillStyle = '#34d399';
      mmCtx.beginPath();
      mmCtx.arc(spring.x * sx, spring.y * sy, 3.6, 0, Math.PI * 2);
      mmCtx.fill();
    }

    // Boss 与中立灵兽标记
    var enemies = Enemies.getEnemies();
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e.isBoss || e.hp <= 0) continue;
      if (e.isNeutral) {
        mmCtx.fillStyle = '#fef08a';
        mmCtx.beginPath();
        mmCtx.arc(e.x * sx, e.y * sy, 3.4, 0, Math.PI * 2);
        mmCtx.fill();
      } else {
        mmCtx.fillStyle = e.isFinalBoss ? '#fbbf24' : '#f43f5e';
        mmCtx.beginPath();
        mmCtx.arc(e.x * sx, e.y * sy, e.isFinalBoss ? 4.8 : 3.8, 0, Math.PI * 2);
        mmCtx.fill();
      }
    }

    // 玩家标记
    mmCtx.fillStyle = '#ffffff';
    mmCtx.beginPath();
    mmCtx.arc(player.x * sx, player.y * sy, 3.6, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // -------------------- HUD 刷新 --------------------
  function updateHud() {
    dom.hudRealm.textContent = CFG.getRealmName(player.level);
    dom.hudLevel.textContent = 'Lv.' + player.level;
    dom.hudKills.textContent = '⚔️ ' + Enemies.getKills();
    dom.hudBossCount.textContent = '👹 ' + Enemies.getBossKills();

    var hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    dom.hudHpFill.style.width = hpPct + '%';
    dom.hudHpText.textContent = Math.ceil(player.hp) + ' / ' + player.maxHp;

    var expPct = Math.max(0, Math.min(100, (player.exp / player.expToNext) * 100));
    dom.hudExpFill.style.width = expPct + '%';
    dom.hudExpText.textContent = '修为 ' + Math.floor(player.exp) + ' / ' + player.expToNext;

    var wjTierInfo = Skills.getWanJianTierInfo ? Skills.getWanJianTierInfo(player) : { tier: 1, name: '万剑归宗', icon: '⚔️' };
    var intPct = Math.max(0, Math.min(100, Math.floor((player.intent / player.intentMax) * 100)));
    dom.hudIntentFill.style.width = intPct + '%';
    dom.hudIntentText.textContent = intPct >= 100 ? ('已满！释放「' + wjTierInfo.name + '」') : ('剑意 ' + intPct + '% · ' + wjTierInfo.name);
    if (dom.wjIcon) dom.wjIcon.textContent = wjTierInfo.icon;
    if (dom.wjText) dom.wjText.textContent = wjTierInfo.name;
    dom.wjPct.textContent = intPct >= 100 ? '就绪！' : (intPct + '%');
    dom.btnWanJian.classList.toggle('locked', intPct < 100);
    dom.btnWanJian.classList.remove('tier-1', 'tier-2', 'tier-3', 'tier-4');
    dom.btnWanJian.classList.add('tier-' + wjTierInfo.tier);
    if (dom.btnLevelUp) {
      dom.btnLevelUp.classList.toggle('hidden', pendingLevelUps <= 0);
      if (dom.lvUpCount) dom.lvUpCount.textContent = '+' + pendingLevelUps;
    }

    dom.hudTimer.textContent = formatTime(elapsed);
    var nextTxt = Enemies.getNextEventText(elapsed);
    dom.hudNextEvent.textContent = nextTxt;
    dom.hudNextEvent.classList.toggle('hidden', !nextTxt);

    var zone = World.getZoneAt(player.x, player.y);
    dom.minimapZoneTag.textContent = zone ? zone.name : '五行秘境';

    var boss = Enemies.getActiveBoss();
    if (boss) {
      dom.bossBar.classList.remove('hidden');
      dom.bossPhaseTag.textContent = boss.tag || '妖王';
      dom.bossName.textContent = boss.name;
      var bp = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
      dom.bossHpFill.style.width = bp + '%';
      dom.bossHpPct.textContent = Math.ceil(bp) + '%';
      var isDualBoss = boss.kind === 'boss_naiwa_immortal';
      dom.bossPhaseMark.classList.toggle('hidden', !isDualBoss);
      dom.bossPhaseMark.style.display = isDualBoss ? 'block' : 'none';
    } else {
      dom.bossBar.classList.add('hidden');
    }

    var wList = Skills.getHudWeapons();
    var key = wList.map(function (w) { return w.id + ':' + w.lv + ':' + (w.evolved ? 1 : 0); }).join('|');
    if (key !== hudWeaponKey) {
      hudWeaponKey = key;
      dom.hudWeapons.innerHTML = wList.map(function (w) {
        return '<div class="w-chip' + (w.evolved ? ' evolved' : '') + '">' +
          '<span>' + w.icon + '</span>' +
          '<span>' + (w.evolved ? '超' : ('Lv.' + w.lv)) + '</span>' +
        '</div>';
      }).join('');
    }

    if (dom.hudRelics) {
      var rList = Skills.getRelicsList();
      var rKey = rList.map(function (r) { return r.id; }).join('|');
      if (rKey !== hudRelicKey) {
        hudRelicKey = rKey;
        dom.hudRelics.innerHTML = rList.map(function (r) {
          return '<div class="r-chip" title="' + r.name + '：' + r.desc + '"><span>' + r.icon + '</span><span>' + r.name.slice(0, 2) + '</span></div>';
        }).join('');
      }
    }
  }

  // -------------------- 主循环 --------------------
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - (lastFrame || now)) / 1000));
    lastFrame = now;

    if (state === 'playing') {
      time += dt;
      elapsed += dt;
      if (player.invuln > 0) player.invuln -= dt;
      if (player.wanJianTimer > 0) player.wanJianTimer -= dt;
      if (player.fireSwordTimer > 0) player.fireSwordTimer = Math.max(0, player.fireSwordTimer - dt);
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) dom.alertBanner.classList.add('hidden');
      }
      if (shakeTime > 0) shakeTime -= dt;

      var ix = 0;
      var iy = 0;
      if (keys['w'] || keys['arrowup']) iy -= 1;
      if (keys['s'] || keys['arrowdown']) iy += 1;
      if (keys['a'] || keys['arrowleft']) ix -= 1;
      if (keys['d'] || keys['arrowright']) ix += 1;
      if (joyActive) { ix += joyX; iy += joyY; }
      var len = Math.hypot(ix, iy);
      if (len > 1) { ix /= len; iy /= len; }

      var stats = Skills.getStats();
      var baseSpd = CFG.PLAYER.speed * stats.speedMult * (player.onIce ? 1.18 : 1.0);
      var accel = player.onIce ? 4.2 : 16.0;
      player.vx += (ix * baseSpd - player.vx) * Math.min(1, dt * accel);
      player.vy += (iy * baseSpd - player.vy) * Math.min(1, dt * accel);

      player.x += player.vx * dt;
      player.y += player.vy * dt;
      World.resolveCollision(player);

      var speedNow = Math.hypot(player.vx, player.vy);
      player.isMoving = speedNow > 16;
      if (player.isMoving) {
        player.facing = Math.atan2(player.vy, player.vx);
        player.movePhase += dt * (speedNow * 0.048);
      }

      World.update(dt, player, Enemies, {
        onBanner: showBanner,
        onPlayerDamage: damagePlayer,
        onSpawnGem: Enemies.spawnGem,
        onSpringCaptured: function (sx, sy) {
          Enemies.addScore(180);
          player.hp = Math.min(player.maxHp, player.hp + 30);
          player.intent = Math.min(player.intentMax, player.intent + 35);
          if (VFX) VFX.spawnRealmBurst(sx, sy, '#34d399');
          for (var k = 0; k < 4; k++) {
            Enemies.spawnGem(sx + (Math.random() - 0.5) * 40, sy + (Math.random() - 0.5) * 40, 35, '#34d399');
          }
          showBanner('泉眼占领', '灵气灌体！', '回复 30 生命、+35% 剑意并掉落丰厚灵珠');
        }
      });

      Skills.update(dt, time, player, Enemies, World, {
        onSwordHit: sfxSwordHit,
        onSealSlam: function () { triggerShake(0.14, 4); }
      });

      Enemies.update(dt, time, elapsed, player, World, Skills, {
        onBanner: showBanner,
        onBossRoar: sfxBossRoar,
        onPlayerDamage: damagePlayer,
        onThunderClear: function () {
          flashTribulation();
          triggerShake(0.35, 9);
          sfxWanJian();
        },
        onRelicDropped: function (relicId, enemy) {
          Skills.grantRelic(relicId, player);
          var r = CFG.RELICS[relicId];
          sfxLevelUp();
          triggerShake(0.3, 8);
          if (VFX) VFX.spawnRealmBurst(enemy.x, enemy.y, '#fde047');
          showBanner('上古仙宝入手！', '获得「' + (r ? r.name : '神秘仙宝') + '」', (r ? r.desc : '') + '（已集齐 ' + Skills.getRelicCount() + '/5）');
        },
        onBossKilled: function (b) {
          sfxLevelUp();
          triggerShake(0.28, 7);
          showBanner('斩妖除魔', '已击败 ' + b.name + '！', '秘境灵气大振，拾取金色灵珠精进修为');
        },
        onPhase2: function () {
          sfxBossRoar();
          flashTribulation();
          triggerShake(0.45, 11);
          showBanner('渡劫二阶段', '九霄雷劫金身奶帝 觉醒！', '紫金天雷降临，小心躲避雷柱与金剑风暴！');
        },
        onHiddenBoss: function () {
          sfxBossRoar();
          flashTribulation();
          triggerShake(0.6, 14);
          showBanner('🌌 隐藏真结局开启！', '鸿蒙奶道祖 · 混沌真身 降临！', '斩破星辰太极与八方八卦碑，证道无上剑仙！');
        },
        onVictory: function (isTrueEnding) {
          sfxLevelUp();
          flashTribulation();
          finishRun(true, isTrueEnding);
        },
        onExpGain: function (gain) {
          player.exp += gain;
          var leveled = false;
          while (player.exp >= player.expToNext) {
            player.exp -= player.expToNext;
            player.level++;
            player.expToNext = CFG.getExpToNextLevel(player.level);
            player.hp = Math.min(player.maxHp, player.hp + 16);
            pendingLevelUps++;
            leveled = true;
          }
          if (leveled) {
            sfxLevelUp();
            if (VFX) VFX.spawnRealmBurst(player.x, player.y, '#38bdf8');
            Enemies.spawnFloatingText(player.x, player.y - 30, '境界突破！', '#38bdf8', 1.12);
          }
        }
      });

      if (VFX) VFX.update(dt);

      var targetCamX = player.x - viewW / 2;
      var targetCamY = player.y - viewH / 2;
      camX += (targetCamX - camX) * Math.min(1, dt * 8.5);
      camY += (targetCamY - camY) * Math.min(1, dt * 8.5);
      camX = Math.max(0, Math.min(CFG.WORLD.width - viewW, camX));
      camY = Math.max(0, Math.min(CFG.WORLD.height - viewH, camY));

      updateHud();
      renderMinimap();
    }

    if (state === 'menu') {
      time += dt;
      camX = Math.max(0, CFG.WORLD.centerX - viewW / 2 + Math.sin(time * 0.25) * 32);
      camY = Math.max(0, CFG.WORLD.centerY - viewH / 2 + Math.cos(time * 0.2) * 20);
    }

    ctx.save();
    ctx.clearRect(0, 0, viewW, viewH);
    var ox = 0;
    var oy = 0;
    if (shakeTime > 0) {
      ox = (Math.random() - 0.5) * shakeMag * 2;
      oy = (Math.random() - 0.5) * shakeMag * 2;
    }
    ctx.translate(-camX + ox, -camY + oy);

    World.render(ctx, time, camX, camY, viewW, viewH);
    if (state === 'menu') {
      // 开始界面全屏实景动态海报：御剑火柴人 + 环绕大宝剑 vs 青莲奶蛙剑尊
      var sep = Math.min(135, Math.max(76, viewW * 0.21));
      var demoHero = {
        x: CFG.WORLD.centerX - sep,
        y: CFG.WORLD.centerY + 8,
        facing: 0,
        isMoving: true,
        movePhase: time * 4.2,
        invuln: 0,
        wanJianTimer: 0
      };
      var demoBoss = {
        id: 999,
        kind: 'boss_naiwa_immortal',
        x: CFG.WORLD.centerX + sep,
        y: CFG.WORLD.centerY - 4 + Math.sin(time * 2.2) * 8,
        radius: 56,
        hp: 100,
        maxHp: 100,
        phase: 1,
        hitFlash: 0
      };
      ctx.save();
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(demoHero.x, demoHero.y, 72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      if (Sprites.drawFlyingSword) {
        for (var si = 0; si < 4; si++) {
          var ang = time * 2.4 + si * (Math.PI / 2);
          var sx = demoHero.x + Math.cos(ang) * 72;
          var sy = demoHero.y + Math.sin(ang) * 72;
          Sprites.drawFlyingSword(ctx, sx, sy, ang + Math.PI / 2, 1.05, { evolved: false });
        }
      }
      Sprites.drawDaoistStickman(ctx, demoHero, time);
      if (Sprites.drawEnemy) {
        Sprites.drawEnemy(ctx, demoBoss, time);
      }
    } else {
      Skills.render(ctx, time, player, World);
      Enemies.render(ctx, time, camX, camY, viewW, viewH);
      Sprites.drawDaoistStickman(ctx, player, time);
      if (VFX) VFX.render(ctx);
    }
    ctx.restore();
  }

  dom.btnStart.addEventListener('click', startGame);
  dom.btnRetry.addEventListener('click', startGame);
  dom.btnPause.addEventListener('click', togglePause);
  dom.btnResume.addEventListener('click', togglePause);
  dom.btnPauseRestart.addEventListener('click', startGame);
  if (dom.btnLandscape) {
    dom.btnLandscape.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      toggleLandscapeMode();
    });
  }
  var lastWanJianPointerTime = 0;
  dom.btnWanJian.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (state === 'playing') {
      ensureAudio();
      lastWanJianPointerTime = performance.now();
      tryWanJian();
    }
  }, { passive: false });
  dom.btnWanJian.addEventListener('click', function (e) {
    if (performance.now() - lastWanJianPointerTime < 350) return;
    if (state === 'playing') tryWanJian();
  });
  if (dom.btnLevelUp) {
    var lastLvUpPointerTime = 0;
    dom.btnLevelUp.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (state === 'playing' && pendingLevelUps > 0) {
        ensureAudio();
        lastLvUpPointerTime = performance.now();
        openLevelUpModal();
      }
    }, { passive: false });
    dom.btnLevelUp.addEventListener('click', function () {
      if (performance.now() - lastLvUpPointerTime < 350) return;
      if (state === 'playing' && pendingLevelUps > 0) openLevelUpModal();
    });
  }
  dom.btnReroll.addEventListener('click', function () {
    if (state === 'levelup' && Skills.consumeReroll()) renderUpgradeCards();
  });
  dom.btnMute.addEventListener('click', function () {
    muted = !muted;
    dom.btnMute.textContent = muted ? '🔇' : '🔊';
  });

  function openBoard() {
    if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
      window.PlayroomStore.openModal('naiwa-trial-2');
    }
  }
  dom.btnStartBoard.addEventListener('click', openBoard);
  dom.btnResBoard.addEventListener('click', openBoard);

  resetPlayer();
  World.reset();
  renderStarterPicker();
  syncStartBestRecord();
  requestAnimationFrame(loop);
})();
