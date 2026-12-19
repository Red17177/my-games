/* ==========================================================================
   《奶蛙危机》游戏主循环、全端输入、升级三选一与战绩系统 (js/game.js)
   - 60 FPS 帧率钳制 + dt <= 0.05s 防切屏瞬移 + visibilitychange 自动休眠
   - 移动端 DPR 上限 1.5 / 桌面端上限 2.0，零高斯模糊开销
   - 开局全屏实时演示场景 + WASD/左摇杆移动 + 右摇杆360°瞄准开火 + 战术翻滚 + 一键横屏
   - 独立本地档案键 'naiwa_crisis_records_v1' + PlayroomStore.submitScore('naiwa-crisis', ...)
   - 全局挂载于 window.CrisisGame，严禁 ES Module
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.CrisisConfig || {};
  var PLAYER_CFG = CFG.PLAYER || {
    radius: 20,
    maxHp: 130,
    speed: 255,
    rollSpeed: 640,
    rollDuration: 0.24,
    rollCooldown: 1.35,
    rollInvuln: 0.28,
    hitInvuln: 0.55,
    pickupRadius: 72,
    magnetRadius: 155
  };

  var LOCAL_RECORD_KEY = 'naiwa_crisis_records_v1';
  var isCoarsePointer = false;
  try {
    isCoarsePointer = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
  } catch (e) {}

  // DOM 缓存
  var dom = {};
  var canvas = null;
  var ctx = null;
  var minimapCanvas = null;
  var minimapCtx = null;
  var viewW = 1280;
  var viewH = 720;

  // 游戏状态：'TITLE' | 'PLAYING' | 'LEVELUP' | 'PAUSED' | 'GAMEOVER' | 'VICTORY'
  var gameState = 'TITLE';
  var worldTime = 0;
  var lastFrameMs = 0;
  var rafId = 0;

  // 相机与屏幕震动
  var camera = { x: 360, y: 360 };
  var shakeMag = 0;
  var shakeX = 0;
  var shakeY = 0;

  // 公告横幅计时
  var bannerTimer = 0;
  var hintTimer = 0;

  // 主角与战局统计
  var player = createFreshPlayer();
  var stats = {
    score: 0,
    kills: 0,
    maxCombo: 0,
    combo: 0,
    comboTimer: 0,
    comboHealCounter: 0,
    rerollsLeft: 2,
    pendingLevelUps: 0,
    upgradeStacks: {}
  };

  // 移动端横屏状态（支持原生 orientation.lock + CSS 90° 虚拟横屏双保险）
  var virtualLandscape = false;
  var nativeLandscapeLocked = false;
  var resizeTimer1 = 0;
  var resizeTimer2 = 0;

  // 输入状态（纯手动瞄准：桌面鼠标 / 触屏右手 360° 瞄准开火摇杆）
  var keys = {};
  var mouse = {
    screenX: 640,
    screenY: 360,
    worldX: (CFG.WORLD ? CFG.WORLD.width * 0.5 : 1400),
    worldY: (CFG.WORLD ? CFG.WORLD.height * 0.5 : 1000),
    down: false,
    hasMoved: false
  };
  var lastTouchInputMs = 0;
  var aimSource = isCoarsePointer ? 'stick' : 'mouse';
  var joystick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0
  };
  var FIRE_STICK_MAX_R = 34;
  var FIRE_STICK_DEADZONE = 0.22;
  var fireStick = {
    active: false,
    pointerId: null,
    downX: 0,
    downY: 0,
    dx: 0,
    dy: 0,
    mag: 0,
    lastValidMag: 0,
    angle: 0,
    hasDragged: false,
    isAiming: false,
    weaponIdOnDown: null,
    pendingRelease: false,
    firedWhileHeld: false,
    downMs: 0
  };

  // 开局实时演示状态
  var demoState = {
    angle: 0,
    fireTimer: 0,
    spawnTimer: 0
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function createFreshPlayer() {
    var startLv = 1;
    var nextExp = CFG.getExpForLevel ? CFG.getExpForLevel(startLv) : 60;
    var cx = global.CrisisMap ? global.CrisisMap.width * 0.5 : (CFG.WORLD ? CFG.WORLD.width * 0.5 : 1400);
    var cy = global.CrisisMap ? global.CrisisMap.height * 0.5 : (CFG.WORLD ? CFG.WORLD.height * 0.5 : 1000);
    return {
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      radius: PLAYER_CFG.radius || 20,
      hp: PLAYER_CFG.maxHp || 130,
      maxHp: PLAYER_CFG.maxHp || 130,
      speed: PLAYER_CFG.speed || 255,
      aimAngle: 0,
      movePhase: 0,
      isMoving: false,

      level: startLv,
      exp: 0,
      nextExp: nextExp,

      rollTimer: 0,
      rollCdTimer: 0,
      rollDirX: 1,
      rollDirY: 0,
      invulnTimer: 0,
      hitFlash: 0,
      invertTimer: 0
    };
  }

  /* ========================================================================
     1. 本地独立战绩读写 + PlayroomStore 对接
     ======================================================================== */

  function readLocalRecords() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(LOCAL_RECORD_KEY);
      if (!raw) return { bestScore: 0, bestWave: 0, clears: 0, runs: [] };
      var parsed = JSON.parse(raw);
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestWave: Number(parsed.bestWave) || 0,
        clears: Number(parsed.clears) || 0,
        runs: Array.isArray(parsed.runs) ? parsed.runs : []
      };
    } catch (e) {
      return { bestScore: 0, bestWave: 0, clears: 0, runs: [] };
    }
  }

  function writeLocalRecord(entry) {
    var rec = readLocalRecords();
    if (entry.score > rec.bestScore) rec.bestScore = entry.score;
    if (entry.wave > rec.bestWave) rec.bestWave = entry.wave;
    if (entry.cleared) rec.clears += 1;
    rec.runs.unshift(entry);
    rec.runs.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    rec.runs = rec.runs.slice(0, 10);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(LOCAL_RECORD_KEY, JSON.stringify(rec));
      }
    } catch (e) {}
    return rec;
  }

  function refreshStartScreenRecords() {
    var rec = readLocalRecords();
    if (dom.startBestScore) dom.startBestScore.textContent = String(rec.bestScore);
    if (dom.startBestWave) dom.startBestWave.textContent = rec.bestWave + ' / 10';
    if (dom.startClears) dom.startClears.textContent = rec.clears + ' 次';
  }

  function openCrisisLeaderboardModal() {
    var store = global.PlayroomStore;
    if (store && typeof store.openModal === 'function') {
      store.openModal(CFG.GAME_ID || 'naiwa-crisis');
      return;
    }

    var existing = document.getElementById('crisisLbOverlay');
    if (existing) existing.remove();

    var board = (store && typeof store.getLeaderboard === 'function')
      ? store.getLeaderboard(CFG.GAME_ID || 'naiwa-crisis')
      : [];
    var localRec = readLocalRecords();
    var uid = (store && typeof store.getUid === 'function') ? store.getUid() : 'LOCAL';
    var nick = (store && typeof store.getNickname === 'function') ? store.getNickname() : '奶蛙特工';

    // 合并展示记录
    var rows = board.length ? board : localRec.runs.map(function (r, idx) {
      return {
        uid: uid,
        nickname: nick,
        score: r.score || 0,
        meta: { wave: r.wave || 1, cleared: !!r.cleared, kills: r.kills || 0 },
        updatedAt: r.ts || (Date.now() - idx * 1000)
      };
    });

    var overlay = document.createElement('div');
    overlay.id = 'crisisLbOverlay';
    overlay.className = 'modal-backdrop';
    overlay.style.zIndex = '60';
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) overlay.remove();
    });

    var card = document.createElement('div');
    card.className = 'modal-card';
    card.style.maxWidth = '560px';

    var html = '';
    html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">';
    html += '<div><div class="brand-badge">TOP 10 · 零食广场英雄榜</div>';
    html += '<h2 class="modal-title" style="margin:6px 0 2px;font-size:22px;">🏆 奶蛙危机排行榜</h2></div>';
    html += '<button type="button" id="btnCloseCrisisLb" class="hud-icon-btn" aria-label="关闭">✕</button>';
    html += '</div>';
    html += '<p class="modal-desc" style="margin-bottom:10px;">当前玩家：<strong>' + nick + '</strong> · 历史最高：<strong>' + localRec.bestScore + ' 分</strong> · 通关 <strong>' + localRec.clears + ' 次</strong></p>';
    html += '<div class="result-metrics" style="max-height:52dvh;overflow-y:auto;">';

    var medals = ['🥇', '🥈', '🥉'];
    var escapeCrisisHtml = function (str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };
    var formatCrisisSubInfo = function (row) {
      var m = (row && row.meta) || {};
      if (row && row.isCloud) {
        var rawBadge = String(row.badge || m.badge || '').trim();
        if (!rawBadge || rawBadge === '--') return '';
        var pipeIdx = rawBadge.indexOf('|');
        if (pipeIdx !== -1) {
          var left = rawBadge.slice(0, pipeIdx).trim();
          var right = rawBadge.slice(pipeIdx + 1).trim();
          if (left === '10/10全通') left = '👑10/10全通';
          if (left && left !== '--' && right && right !== '--') {
            return '[' + left + ' · ' + right + ']';
          }
          var single = (left && left !== '--') ? left : ((right && right !== '--') ? right : '');
          return single ? ('[' + single + ']') : '';
        }
        return '[' + rawBadge + ']';
      }
      var tag = m.cleared ? '👑全通关' : ('第 ' + (m.wave || 1) + ' 轮');
      var kills = m.kills || 0;
      return '[' + tag + ' · ' + kills + '杀]';
    };
    for (var i = 0; i < 10; i++) {
      var item = rows[i];
      var rankLabel = i < 3 ? (medals[i] + ' #' + (i + 1)) : ('#' + (i + 1));
      if (item) {
        var subInfo = formatCrisisSubInfo(item);
        var subHtml = subInfo
          ? (' <em style="color:#ffd447;font-style:normal;font-size:11px;">' + escapeCrisisHtml(subInfo) + '</em>')
          : '';
        html += '<div class="metric-row" style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06);">';
        html += '<span><strong>' + rankLabel + '</strong> ' + escapeCrisisHtml(item.nickname || nick) + subHtml + '</span>';
        html += '<strong style="color:#4ade80;">' + item.score + ' 分</strong>';
        html += '</div>';
      } else {
        html += '<div class="metric-row" style="opacity:0.45;padding:3px 0;"><span>' + rankLabel + ' 虚位以待</span><span>--</span></div>';
      }
    }
    html += '</div>';
    html += '<div class="modal-actions" style="margin-top:12px;">';
    html += '<button type="button" id="btnCloseCrisisLbBottom" class="btn-primary">返回</button>';
    html += '<a class="btn-ghost" href="../../index.html#leaderboard">全站总榜 ↗</a>';
    html += '</div>';

    card.innerHTML = html;
    overlay.appendChild(card);
    (dom.app || document.body).appendChild(overlay);

    var closeFn = function () { overlay.remove(); };
    var b1 = document.getElementById('btnCloseCrisisLb');
    var b2 = document.getElementById('btnCloseCrisisLbBottom');
    if (b1) b1.addEventListener('click', closeFn);
    if (b2) b2.addEventListener('click', closeFn);
  }

  /* ========================================================================
     2. 画布自适应、DPR 限制与一键横屏切换（原生 orientation.lock + CSS 90° 兜底）
     ======================================================================== */

  function isPhysicalPortrait() {
    var vw = global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960;
    var vh = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540;
    return vh > vw;
  }

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function getStageCssSize() {
    var vw = Math.max(1, Math.round(global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1280));
    var vh = Math.max(1, Math.round(global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 720));

    // 优先读取未受 transform 旋转影响的真实布局宽高 clientWidth / clientHeight
    var host = dom.app || canvas;
    var cw = host && host.clientWidth ? Math.round(host.clientWidth) : 0;
    var ch = host && host.clientHeight ? Math.round(host.clientHeight) : 0;

    if (cw >= 120 && ch >= 120) {
      return { width: cw, height: ch };
    }
    if (virtualLandscape) {
      return { width: Math.max(vw, vh), height: Math.min(vw, vh) };
    }
    return { width: vw, height: vh };
  }

  function clientToStagePoint(clientX, clientY) {
    var host = dom.app || canvas;
    if (!host) {
      return { x: clientX, y: clientY };
    }
    var rect = host.getBoundingClientRect();
    var rw = Math.max(1, rect.width);
    var rh = Math.max(1, rect.height);
    if (virtualLandscape) {
      // CSS 顺时针旋转 90° 后的屏幕坐标逆映射回舞台逻辑坐标系
      return {
        x: ((clientY - rect.top) / rh) * viewW,
        y: (1 - (clientX - rect.left) / rw) * viewH
      };
    }
    return {
      x: ((clientX - rect.left) / rw) * viewW,
      y: ((clientY - rect.top) / rh) * viewH
    };
  }

  function resizeCanvas() {
    if (!canvas) return;
    var size = getStageCssSize();
    viewW = Math.max(320, size.width);
    viewH = Math.max(240, size.height);
    var rawDpr = global.devicePixelRatio || 1;
    var maxDpr = isCoarsePointer ? 1.5 : 2.0;
    var dpr = Math.min(maxDpr, Math.max(1, rawDpr));

    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    updateCamera(0.016, true);
  }

  function updateOrientationUI() {
    var portrait = isPhysicalPortrait();

    // 若设备已真实旋转为横屏，自动退出 CSS 90° 虚拟横屏避免双重旋转
    if (!portrait && virtualLandscape) {
      virtualLandscape = false;
      if (dom.app) dom.app.classList.remove('is-virtual-landscape');
    }

    var active = Boolean(virtualLandscape || nativeLandscapeLocked || isFullscreenActive());
    if (dom.btnLandscape) {
      dom.btnLandscape.classList.toggle('is-active', active);
      dom.btnLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnLandscape.title = active ? '退出横屏 / 全屏' : '切换横屏';
    }
  }

  function scheduleResizePass() {
    resizeCanvas();
    updateOrientationUI();
    if (resizeTimer1) {
      global.clearTimeout(resizeTimer1);
      resizeTimer1 = 0;
    }
    if (resizeTimer2) {
      global.clearTimeout(resizeTimer2);
      resizeTimer2 = 0;
    }
    resizeTimer1 = global.setTimeout(function () {
      resizeTimer1 = 0;
      resizeCanvas();
      updateOrientationUI();
    }, 120);
    resizeTimer2 = global.setTimeout(function () {
      resizeTimer2 = 0;
      resizeCanvas();
      updateOrientationUI();
    }, 350);
  }

  function applyVirtualLandscape(enable) {
    virtualLandscape = Boolean(enable);
    if (dom.app) {
      dom.app.classList.toggle('is-virtual-landscape', virtualLandscape);
    }
    updateOrientationUI();
    scheduleResizePass();
  }

  function tryExitNativeLandscape() {
    try {
      if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
        global.screen.orientation.unlock();
      }
    } catch (_err1) {}
    try {
      if (isFullscreenActive()) {
        var exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exitFn === 'function') {
          var p = exitFn.call(document);
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      }
    } catch (_err2) {}
  }

  function toggleLandscapeMode() {
    clearAllTouchInputs();
    if (global.CrisisAudio) global.CrisisAudio.unlock();

    if (virtualLandscape) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      applyVirtualLandscape(false);
      return;
    }

    if (nativeLandscapeLocked || isFullscreenActive()) {
      nativeLandscapeLocked = false;
      tryExitNativeLandscape();
      updateOrientationUI();
      scheduleResizePass();
      return;
    }

    // 已处于真实横屏时仅尝试进入全屏，绝不再次旋转 90° 变成竖屏
    if (!isPhysicalPortrait()) {
      try {
        var docEl0 = document.documentElement;
        var reqFs0 = docEl0 && (docEl0.requestFullscreen || docEl0.webkitRequestFullscreen);
        if (typeof reqFs0 === 'function') {
          var p0 = reqFs0.call(docEl0);
          if (p0 && typeof p0.then === 'function') {
            p0.then(function () {
              updateOrientationUI();
              scheduleResizePass();
            }).catch(function () {
              updateOrientationUI();
            });
          }
        }
      } catch (_errFs0) {}
      updateOrientationUI();
      scheduleResizePass();
      return;
    }

    // 竖屏状态：优先尝试全屏 + orientation.lock('landscape')，不支持或被拒时自动降级为 CSS 90° 虚拟横屏
    var settledFallback = false;
    function fallbackToVirtual() {
      if (settledFallback) return;
      settledFallback = true;
      if (!isPhysicalPortrait()) {
        nativeLandscapeLocked = true;
        applyVirtualLandscape(false);
      } else {
        nativeLandscapeLocked = false;
        applyVirtualLandscape(true);
      }
    }

    var canLock = Boolean(
      global.screen &&
      global.screen.orientation &&
      typeof global.screen.orientation.lock === 'function'
    );

    if (!canLock) {
      fallbackToVirtual();
      return;
    }

    function attemptOrientationLock() {
      try {
        var lockPromise = global.screen.orientation.lock('landscape');
        if (lockPromise && typeof lockPromise.then === 'function') {
          lockPromise.then(function () {
            global.setTimeout(function () {
              if (!isPhysicalPortrait()) {
                settledFallback = true;
                nativeLandscapeLocked = true;
                updateOrientationUI();
                scheduleResizePass();
              } else {
                fallbackToVirtual();
              }
            }, 160);
          }).catch(function () {
            fallbackToVirtual();
          });
        } else {
          global.setTimeout(fallbackToVirtual, 160);
        }
      } catch (_errLock) {
        fallbackToVirtual();
      }
    }

    try {
      var docEl = document.documentElement;
      var reqFs = docEl && (docEl.requestFullscreen || docEl.webkitRequestFullscreen);
      if (typeof reqFs === 'function') {
        var fsRes = reqFs.call(docEl);
        if (fsRes && typeof fsRes.then === 'function') {
          fsRes.then(attemptOrientationLock).catch(attemptOrientationLock);
        } else {
          attemptOrientationLock();
        }
      } else {
        attemptOrientationLock();
      }
    } catch (_errFs) {
      attemptOrientationLock();
    }
  }

  function updateCamera(dt, instant) {
    var mapW = global.CrisisMap ? global.CrisisMap.width : 2000;
    var mapH = global.CrisisMap ? global.CrisisMap.height : 1440;
    var targetX = clamp(player.x - viewW * 0.5, 0, Math.max(0, mapW - viewW));
    var targetY = clamp(player.y - viewH * 0.5, 0, Math.max(0, mapH - viewH));

    if (instant) {
      camera.x = targetX;
      camera.y = targetY;
    } else {
      var blend = Math.min(1, dt * 8.5);
      camera.x += (targetX - camera.x) * blend;
      camera.y += (targetY - camera.y) * blend;
    }

    if (shakeMag > 0.1) {
      shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      shakeY = (Math.random() - 0.5) * 2 * shakeMag;
      shakeMag *= Math.max(0, 1 - dt * 11);
    } else {
      shakeMag = 0;
      shakeX = 0;
      shakeY = 0;
    }
  }

  function addShake(amount) {
    shakeMag = Math.min(20, Math.max(shakeMag, amount || 0));
  }

  /* ========================================================================
     3. 公告横幅与受击/经验/伤害交互桥接
     ======================================================================== */

  function showBanner(badge, title, sub, theme) {
    if (!dom.alertBanner) return;
    dom.alertBanner.className = 'alert-banner' + (theme ? (' ' + theme) : '');
    if (dom.alertBadge) dom.alertBadge.textContent = badge || 'NOTICE';
    if (dom.alertTitle) dom.alertTitle.textContent = title || '';
    if (dom.alertSub) dom.alertSub.textContent = sub || '';
    dom.alertBanner.classList.remove('hidden');
    bannerTimer = 3.8;
  }

  function addScore(pts) {
    var tier = global.CrisisWeapons ? global.CrisisWeapons.getComboTier(stats.combo) : { mult: 1.0 };
    var gained = Math.round((pts || 0) * (tier.mult || 1.0));
    stats.score += gained;
    return gained;
  }

  function registerComboHit() {
    var decaySec = (CFG.COMBO && CFG.COMBO.decaySec) || 4.2;
    var extraDecay = (stats.upgradeStacks.sweet_recovery || 0) * 0.65;
    stats.combo += 1;
    stats.comboTimer = decaySec + extraDecay;
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo;

    // 「连击回甘」词条：每 15 连击回血
    var healStacks = stats.upgradeStacks.sweet_recovery || 0;
    if (healStacks > 0) {
      stats.comboHealCounter += 1;
      if (stats.comboHealCounter >= 15) {
        stats.comboHealCounter = 0;
        healPlayer(8 * healStacks);
      }
    }
  }

  function healPlayer(amount) {
    if (player.hp <= 0) return;
    var before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + Math.round(amount || 0));
    var healed = player.hp - before;
    if (healed > 0 && global.CrisisWeapons) {
      global.CrisisWeapons.pushDamageText(player.x, player.y - 26, '+' + healed + ' HP', '#4ade80', 1.05);
    }
  }

  function grantExp(amount) {
    if (player.hp <= 0) return;
    player.exp += Math.max(1, Math.round(amount || 0));
    while (player.exp >= player.nextExp) {
      player.exp -= player.nextExp;
      player.level += 1;
      player.nextExp = CFG.getExpForLevel ? CFG.getExpForLevel(player.level) : Math.round(player.nextExp * 1.55);
      stats.pendingLevelUps += 1;
    }
    if (stats.pendingLevelUps > 0 && gameState === 'PLAYING') {
      openNextLevelUpModal();
    }
  }

  function damagePlayer(amount, meta) {
    if (gameState !== 'PLAYING' || player.hp <= 0) return false;
    var m = meta || {};

    // 战术翻滚无敌帧完全躲避炮弹与撞击
    if (player.rollTimer > 0) return false;

    // 常规无敌帧保护（可乐罐自身 15% 温和提醒伤无视常规无敌但受翻滚保护）
    if (!m.isSelfBlast && player.invulnTimer > 0) return false;

    var dmg = Math.max(1, Math.round(amount || 10));
    // 可乐罐自身温和提醒伤：绝不直接秒杀尚有余血的玩家
    if (m.isSelfBlast && player.hp > 24) {
      dmg = Math.min(dmg, player.hp - 12);
    }

    player.hp = Math.max(0, player.hp - dmg);
    player.hitFlash = 1.0;
    if (!m.isSelfBlast) {
      player.invulnTimer = PLAYER_CFG.hitInvuln || 0.55;
    }

    if (m.invertsControl) {
      player.invertTimer = Math.max(player.invertTimer, 1.3);
    }

    if (global.CrisisAudio) global.CrisisAudio.playPlayerHit();
    if (global.CrisisWeapons) {
      global.CrisisWeapons.pushDamageText(player.x, player.y - 28, '-' + dmg, '#f87171', 1.15);
    }
    addShake(m.isSelfBlast ? 5 : 9);

    if (dom.damageVignette) {
      dom.damageVignette.classList.add('active');
      setTimeout(function () {
        if (dom.damageVignette) dom.damageVignette.classList.remove('active');
      }, 220);
    }

    if (player.hp <= 0) {
      finishGame(false);
    }
    return true;
  }

  function buildCombatContext() {
    return {
      player: player,
      enemies: global.CrisisEnemies ? global.CrisisEnemies.getEnemies() : [],
      combo: stats.combo,
      addShake: addShake,
      addScore: addScore,
      damagePlayer: damagePlayer,
      onBanner: showBanner,
      damageEnemy: function (enemy, dmg, opts) {
        if (global.CrisisEnemies) {
          global.CrisisEnemies.damageEnemy(enemy, dmg, opts, player, buildCombatContext());
        }
      },
      onEnemyDamaged: function () {
        registerComboHit();
      },
      onMobKilled: function (mob) {
        stats.kills += 1;
        addScore(mob.score || 35);
        grantExp(mob.exp || 5);
      },
      onVictory: function () {
        finishGame(true);
      }
    };
  }

  /* ========================================================================
     4. 升级三选一词条系统
     ======================================================================== */

  function recalcUpgradeModifiers() {
    var st = stats.upgradeStacks;
    var dmgMult = 1 + (st.sugar_overdrive || 0) * 0.18;
    var fireRateMult = 1 + (st.rapid_straw || 0) * 0.15;
    var blastMult = 1 + (st.soda_pressure || 0) * 0.20;
    var ammoCapMult = 1 + (st.snack_pouch || 0) * 0.30;
    var critChance = 0.06 + (st.caramel_crit || 0) * 0.14;
    var extraPierce = st.pearl_pierce || 0;
    var puddingHpMult = 1 + (st.elastic_pudding || 0) * 0.45;
    var knockbackMult = 1 + (st.elastic_pudding || 0) * 0.22;

    player.speed = (PLAYER_CFG.speed || 255) * (1 + (st.agile_roll || 0) * 0.12);

    if (global.CrisisWeapons) {
      global.CrisisWeapons.setModifiers({
        damageMult: dmgMult,
        fireRateMult: fireRateMult,
        blastMult: blastMult,
        ammoCapMult: ammoCapMult,
        critChance: critChance,
        critMult: 1.75,
        extraPierce: extraPierce,
        puddingHpMult: puddingHpMult,
        knockbackMult: knockbackMult
      });
    }
  }

  function rollUpgradeChoices() {
    var pool = CFG.UPGRADES || [];
    var available = [];
    for (var i = 0; i < pool.length; i++) {
      var u = pool[i];
      var curStack = stats.upgradeStacks[u.id] || 0;
      if (curStack < (u.maxStacks || 5)) {
        available.push(u);
      }
    }
    if (!available.length) available = pool.slice();

    // 洗牌抽取 3 张
    var copy = available.slice();
    for (var j = copy.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = copy[j];
      copy[j] = copy[k];
      copy[k] = tmp;
    }
    return copy.slice(0, 3);
  }

  var currentUpgradeChoices = [];

  function renderUpgradeCards() {
    if (!dom.upgradeCardsContainer) return;
    currentUpgradeChoices = rollUpgradeChoices();
    dom.upgradeCardsContainer.innerHTML = '';

    for (var i = 0; i < currentUpgradeChoices.length; i++) {
      (function (idx, item) {
        var curStack = stats.upgradeStacks[item.id] || 0;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'upgrade-card';
        btn.innerHTML =
          '<span class="upgrade-card-key">' + (idx + 1) + '</span>' +
          '<span class="upgrade-card-ico">' + item.icon + '</span>' +
          '<div class="upgrade-card-name">' + item.name + '</div>' +
          '<span class="upgrade-card-tag">' + item.tag + '</span>' +
          '<div class="upgrade-card-desc">' + item.desc + '</div>' +
          '<div class="upgrade-card-stack">层数：' + curStack + ' / ' + (item.maxStacks || 5) + '</div>';
        btn.addEventListener('click', function () {
          selectUpgradeChoice(idx);
        });
        dom.upgradeCardsContainer.appendChild(btn);
      })(i, currentUpgradeChoices[i]);
    }

    if (dom.rerollCountText) {
      dom.rerollCountText.textContent = String(stats.rerollsLeft);
    }
    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.disabled = stats.rerollsLeft <= 0;
    }
  }

  function openNextLevelUpModal() {
    if (stats.pendingLevelUps <= 0) return;
    stats.pendingLevelUps -= 1;
    gameState = 'LEVELUP';
    clearAllInputs();

    if (global.CrisisAudio) {
      global.CrisisAudio.playLevelUp();
      global.CrisisAudio.pauseLoopingAudio();
    }
    if (dom.levelUpBadge) {
      dom.levelUpBadge.textContent = 'LEVEL UP · LV.' + player.level;
    }
    renderUpgradeCards();
    if (dom.levelUpModal) dom.levelUpModal.classList.remove('hidden');
  }

  function selectUpgradeChoice(idx) {
    var item = currentUpgradeChoices[idx];
    if (!item) return;

    stats.upgradeStacks[item.id] = (stats.upgradeStacks[item.id] || 0) + 1;
    recalcUpgradeModifiers();

    if (item.id === 'cream_armor') {
      player.maxHp += 35;
      healPlayer(50);
    } else if (item.id === 'snack_pouch' && global.CrisisWeapons) {
      global.CrisisWeapons.addCrateAmmo(0.45);
    }

    if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');

    if (stats.pendingLevelUps > 0) {
      openNextLevelUpModal();
    } else {
      gameState = 'PLAYING';
      if (global.CrisisAudio) global.CrisisAudio.resumeLoopingAudio();
    }
  }

  /* ========================================================================
     5. 开局全屏实时演示场景（TITLE 状态在 #gameCanvas 实时上演激烈交火）
     ======================================================================== */

  function setupTitleDemo() {
    player = createFreshPlayer();
    var cx = global.CrisisMap ? global.CrisisMap.width * 0.5 : (CFG.WORLD ? CFG.WORLD.width * 0.5 : 1400);
    var cy = global.CrisisMap ? global.CrisisMap.height * 0.5 : (CFG.WORLD ? CFG.WORLD.height * 0.5 : 1000);
    player.x = cx;
    player.y = cy;
    if (global.CrisisMap) global.CrisisMap.reset(player);
    if (global.CrisisWeapons) {
      global.CrisisWeapons.reset();
      global.CrisisWeapons.unlockWeapon('popcorn_shotgun', true);
    }
    if (global.CrisisEnemies) {
      global.CrisisEnemies.reset(null, null);
      var wCfg = (CFG.WAVES && CFG.WAVES[1]) || { hpMult: 1, dmgMult: 1 };
      for (var i = 0; i < 6; i++) {
        global.CrisisEnemies.spawnMob(i % 3 === 0 ? 'milk_elephant' : 'daidai_frog', wCfg, player, false);
      }
    }
    updateCamera(0.016, true);
  }

  function updateTitleDemo(dt) {
    demoState.angle += dt * 0.72;
    var cx = global.CrisisMap ? global.CrisisMap.width * 0.5 : (CFG.WORLD ? CFG.WORLD.width * 0.5 : 1400);
    var cy = global.CrisisMap ? global.CrisisMap.height * 0.5 : (CFG.WORLD ? CFG.WORLD.height * 0.5 : 1000);
    var targetX = cx + Math.cos(demoState.angle) * 240;
    var targetY = cy + Math.sin(demoState.angle * 1.4) * 160;
    var dx = targetX - player.x;
    var dy = targetY - player.y;
    var dist = Math.hypot(dx, dy);
    if (dist > 4) {
      player.x += (dx / dist) * 175 * dt;
      player.y += (dy / dist) * 175 * dt;
      player.isMoving = true;
      player.movePhase += dt * 11;
    }
    if (global.CrisisMap) {
      global.CrisisMap.resolveCircleObstacleCollision(player);
      global.CrisisMap.update(dt, player);
    }

    var enemies = global.CrisisEnemies ? global.CrisisEnemies.getEnemies() : [];
    var nearest = null;
    var bestD = 9999;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      var d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }

    var demoCtx = {
      player: player,
      enemies: enemies,
      combo: 8,
      addShake: function () {},
      damagePlayer: function () { return false; },
      damageEnemy: function (enemy, dmg, opts) {
        if (global.CrisisEnemies) {
          global.CrisisEnemies.damageEnemy(enemy, dmg, opts, player, demoCtx);
        }
      },
      onMobKilled: function () {}
    };

    if (nearest) {
      player.aimAngle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
      demoState.fireTimer -= dt;
      if (demoState.fireTimer <= 0 && global.CrisisWeapons) {
        global.CrisisWeapons.addCrateAmmo(1.0);
        global.CrisisWeapons.tryFire(player, nearest.x, nearest.y, demoCtx);
        demoState.fireTimer = 0.42;
      }
    }

    demoState.spawnTimer -= dt;
    if (demoState.spawnTimer <= 0 && enemies.length < 7 && global.CrisisEnemies) {
      var wCfg = (CFG.WAVES && CFG.WAVES[1]) || { hpMult: 1, dmgMult: 1 };
      global.CrisisEnemies.spawnMob(Math.random() < 0.3 ? 'milk_elephant' : 'daidai_frog', wCfg, player, false);
      demoState.spawnTimer = 1.6;
    }

    if (global.CrisisWeapons) global.CrisisWeapons.update(dt, demoCtx);
    if (global.CrisisEnemies) global.CrisisEnemies.update(dt, player, demoCtx);
    updateCamera(dt, false);
  }

  /* ========================================================================
     6. 正式开局、暂停、结算与玩家操作更新
     ======================================================================== */

  function startNewGame() {
    if (global.CrisisAudio) {
      global.CrisisAudio.unlock();
      global.CrisisAudio.stopLaugh();
      global.CrisisAudio.stopKangaroo();
    }

    player = createFreshPlayer();
    stats = {
      score: 0,
      kills: 0,
      maxCombo: 0,
      combo: 0,
      comboTimer: 0,
      comboHealCounter: 0,
      rerollsLeft: 2,
      pendingLevelUps: 0,
      upgradeStacks: {}
    };

    if (global.CrisisMap) global.CrisisMap.reset(player);
    if (global.CrisisWeapons) global.CrisisWeapons.reset();
    recalcUpgradeModifiers();

    var ctxObj = buildCombatContext();
    if (global.CrisisEnemies) global.CrisisEnemies.reset(player, ctxObj);

    gameState = 'PLAYING';
    clearAllInputs();

    if (dom.startModal) dom.startModal.classList.add('hidden');
    if (dom.levelUpModal) dom.levelUpModal.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.resultModal) dom.resultModal.classList.add('hidden');

    if (dom.controlHint) {
      dom.controlHint.classList.remove('hidden');
      hintTimer = 6.5;
    }

    updateCamera(0.016, true);
    updateHud();
  }

  function triggerRoll() {
    if (gameState !== 'PLAYING' || player.hp <= 0) return false;
    if (player.rollTimer > 0 || player.rollCdTimer > 0) return false;

    var mv = getMoveVector();
    var rx = mv.x;
    var ry = mv.y;
    if (Math.hypot(rx, ry) < 0.1) {
      rx = Math.cos(player.aimAngle || 0);
      ry = Math.sin(player.aimAngle || 0);
    } else {
      var len = Math.hypot(rx, ry);
      rx /= len;
      ry /= len;
    }

    var rollCdMult = Math.max(0.45, 1 - (stats.upgradeStacks.agile_roll || 0) * 0.18);
    player.rollDirX = rx;
    player.rollDirY = ry;
    player.rollTimer = PLAYER_CFG.rollDuration || 0.24;
    player.rollCdTimer = (PLAYER_CFG.rollCooldown || 1.35) * rollCdMult;
    player.invulnTimer = Math.max(player.invulnTimer, PLAYER_CFG.rollInvuln || 0.28);

    if (global.CrisisAudio) global.CrisisAudio.playRoll();
    if (global.CrisisWeapons) {
      global.CrisisWeapons.spawnBurstParticles(player.x, player.y + 8, 8, ['#bae6fd', '#ffffff', '#fde047'], 50, 160, 2.5, 5, 0.26);
    }
    return true;
  }

  function getMoveVector() {
    var mx = 0;
    var my = 0;
    if (keys.KeyW || keys.ArrowUp) my -= 1;
    if (keys.KeyS || keys.ArrowDown) my += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;

    if (joystick.active) {
      mx += joystick.dx;
      my += joystick.dy;
    }

    var len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    // 袋鼠音波命中后的 1.3s 轻度操作颠倒
    if (player.invertTimer > 0) {
      mx = -mx;
      my = -my;
    }

    return { x: mx, y: my };
  }

  function isReleaseTriggerWeapon(def) {
    if (!def) return false;
    return def.type === 'grenade' || def.type === 'place_barrel' || def.type === 'place_wall' || def.autoFire === false;
  }

  function getMoveJoystickMaxRadius() {
    if (dom.joystickBase && dom.joystickBase.clientWidth > 0) {
      return Math.max(28, Math.round(dom.joystickBase.clientWidth * 0.41));
    }
    return 46;
  }

  function getFireStickMaxRadius() {
    if (dom.btnTouchFire && dom.btnTouchFire.clientWidth > 0) {
      return Math.max(20, Math.round(dom.btnTouchFire.clientWidth * 0.32));
    }
    return FIRE_STICK_MAX_R;
  }

  function computeFireStickThrowDist(def, mag) {
    var minR = (def && def.minRange) || 110;
    var maxR = (def && def.maxRange) || 520;
    if (mag <= FIRE_STICK_DEADZONE) {
      return Math.round(minR + (maxR - minR) * 0.52);
    }
    var norm = clamp((mag - FIRE_STICK_DEADZONE) / Math.max(0.01, 1 - FIRE_STICK_DEADZONE), 0, 1);
    return Math.round(minR + (maxR - minR) * (0.25 + norm * 0.75));
  }

  function getFireTargetPointForAngle(def, angle, mag) {
    var dist = 260;
    if (def && def.type === 'grenade') {
      dist = computeFireStickThrowDist(def, mag || 0);
    } else if (def && (def.type === 'place_barrel' || def.type === 'place_wall')) {
      dist = (def.placeRange || 120) + 20;
    }
    return {
      x: player.x + Math.cos(angle) * dist,
      y: player.y + Math.sin(angle) * dist
    };
  }

  function resetFireStickVisuals() {
    if (dom.btnTouchFire) {
      dom.btnTouchFire.classList.remove('pressed', 'is-dragging', 'is-aiming', 'is-primed');
    }
    if (dom.fireStickKnob) {
      dom.fireStickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }

  function cancelFireStick() {
    fireStick.active = false;
    fireStick.pointerId = null;
    fireStick.dx = 0;
    fireStick.dy = 0;
    fireStick.mag = 0;
    fireStick.lastValidMag = 0;
    fireStick.hasDragged = false;
    fireStick.isAiming = false;
    fireStick.weaponIdOnDown = null;
    fireStick.pendingRelease = false;
    fireStick.firedWhileHeld = false;
    fireStick.downMs = 0;
    resetFireStickVisuals();
  }

  function cancelMoveJoystick() {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    if (dom.touchJoystick) dom.touchJoystick.classList.add('hidden');
    if (dom.joystickKnob) {
      dom.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }

  function clearAllTouchInputs() {
    cancelMoveJoystick();
    cancelFireStick();
  }

  function clearAllInputs() {
    keys = {};
    mouse.down = false;
    clearAllTouchInputs();
  }

  function getAimPreviewState() {
    if (gameState !== 'PLAYING' || !fireStick.active || player.hp <= 0) {
      return null;
    }
    var def = global.CrisisWeapons ? global.CrisisWeapons.getCurrentWeapon() : null;
    if (!def) return null;
    var previewAngle = fireStick.hasDragged ? fireStick.angle : (player.aimAngle || 0);
    var previewMag = fireStick.hasDragged ? fireStick.lastValidMag : 0;
    return {
      active: true,
      angle: previewAngle,
      hasDragged: fireStick.hasDragged,
      pendingRelease: fireStick.pendingRelease,
      throwDist: def.type === 'grenade' ? computeFireStickThrowDist(def, previewMag) : 0
    };
  }

  function updatePlayer(dt) {
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt * 5);
    if (player.invertTimer > 0) player.invertTimer = Math.max(0, player.invertTimer - dt);
    if (player.rollCdTimer > 0) player.rollCdTimer = Math.max(0, player.rollCdTimer - dt);

    // 若按住开火摇杆期间武器发生变化（如击败Boss解锁自动切换或弹药耗尽回切），安全取消待发射态
    if (fireStick.active && global.CrisisWeapons) {
      var activeWid = global.CrisisWeapons.getCurrentWeaponId();
      if (fireStick.weaponIdOnDown && activeWid !== fireStick.weaponIdOnDown) {
        cancelFireStick();
      }
    }

    if (player.rollTimer > 0) {
      player.rollTimer = Math.max(0, player.rollTimer - dt);
      var rSpd = PLAYER_CFG.rollSpeed || 640;
      player.vx = player.rollDirX * rSpd;
      player.vy = player.rollDirY * rSpd;
      player.isMoving = true;
    } else {
      var mv = getMoveVector();
      player.vx = mv.x * player.speed;
      player.vy = mv.y * player.speed;
      player.isMoving = Math.hypot(mv.x, mv.y) > 0.05;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (player.isMoving) {
      player.movePhase += dt * (player.rollTimer > 0 ? 18 : 11.5);
    }

    if (global.CrisisMap) {
      global.CrisisMap.resolveCircleObstacleCollision(player);
    }

    // 纯手动瞄准：右手开火摇杆优先级最高 > 桌面鼠标自由瞄准 > 移动端未触右摇杆时朝移动方向
    mouse.worldX = mouse.screenX + camera.x;
    mouse.worldY = mouse.screenY + camera.y;

    var curWeapon = global.CrisisWeapons ? global.CrisisWeapons.getCurrentWeapon() : null;
    var aimTargetX = player.x + Math.cos(player.aimAngle || 0) * 260;
    var aimTargetY = player.y + Math.sin(player.aimAngle || 0) * 260;

    if (fireStick.active) {
      if (fireStick.hasDragged) {
        player.aimAngle = fireStick.angle;
      }
      var stickPt = getFireTargetPointForAngle(
        curWeapon,
        fireStick.hasDragged ? fireStick.angle : (player.aimAngle || 0),
        fireStick.hasDragged ? fireStick.lastValidMag : 0
      );
      aimTargetX = stickPt.x;
      aimTargetY = stickPt.y;
    } else if (aimSource === 'mouse' && mouse.hasMoved) {
      aimTargetX = mouse.worldX;
      aimTargetY = mouse.worldY;
      var adx = aimTargetX - player.x;
      var ady = aimTargetY - player.y;
      if (Math.hypot(adx, ady) > 2) {
        player.aimAngle = Math.atan2(ady, adx);
      }
    } else if (player.isMoving) {
      player.aimAngle = Math.atan2(player.vy, player.vx);
      var movePt = getFireTargetPointForAngle(curWeapon, player.aimAngle, 0);
      aimTargetX = movePt.x;
      aimTargetY = movePt.y;
    }

    // 分武器开火逻辑：
    // 1) 触屏右摇杆：手雷/可乐罐/布丁墙（pendingRelease=true）拖动期间绝不连发，仅在 pointerup 瞬间投掷/放置 1 次；
    //    枪械/激光炮拖动超过死区立即持续瞄准连射，或在原地长按 >180ms 沿当前朝向连射（原地轻点则在 pointerup 触发 1 发）。
    // 2) 桌面鼠标左键 / 键盘 J 键保持原生自由瞄准开火。
    if (global.CrisisWeapons) {
      var wantDesktopFire = mouse.down || !!keys.KeyJ;
      var wantStickAutoFire = false;
      if (fireStick.active && !fireStick.pendingRelease && !isReleaseTriggerWeapon(curWeapon)) {
        var heldMs = performance.now() - (fireStick.downMs || 0);
        if (fireStick.mag > FIRE_STICK_DEADZONE || heldMs >= 180) {
          wantStickAutoFire = true;
        }
      }

      if (wantStickAutoFire) {
        var firedStick = global.CrisisWeapons.tryFire(player, aimTargetX, aimTargetY, buildCombatContext());
        if (firedStick) {
          fireStick.firedWhileHeld = true;
        }
      } else if (wantDesktopFire) {
        global.CrisisWeapons.tryFire(player, aimTargetX, aimTargetY, buildCombatContext());
      }
    }
  }

  function updatePickups(dt) {
    if (!global.CrisisMap) return;
    var list = global.CrisisMap.getPickups();
    var baseMag = PLAYER_CFG.magnetRadius || 155;
    var pickR = PLAYER_CFG.pickupRadius || 72;

    for (var i = 0; i < list.length; i++) {
      var pk = list[i];
      if (pk.collected) continue;

      var dx = player.x - pk.x;
      var dy = player.y - pk.y;
      var dist = Math.hypot(dx, dy);

      // Boss 掉落的超大升级经验核拥有超大磁吸范围（420px），保证玩家必吃到
      var magR = pk.kind === 'exp_core' ? 420 : baseMag;
      if (dist < magR && dist > 1) {
        var pullSpd = pk.kind === 'exp_core' ? 480 : 340;
        pk.x += (dx / dist) * pullSpd * dt;
        pk.y += (dy / dist) * pullSpd * dt;
      }

      if (dist <= pickR * 0.58 + (pk.radius || 18)) {
        pk.collected = true;
        if (global.CrisisAudio) global.CrisisAudio.playPickup(pk.kind);

        if (pk.kind === 'exp_core') {
          var expVal = pk.value || 100;
          if (global.CrisisWeapons) {
            global.CrisisWeapons.pushDamageText(player.x, player.y - 34, '+' + expVal + ' EXP!', '#fde047', 1.25);
          }
          grantExp(expVal);
        } else if (pk.kind === 'heal') {
          healPlayer(pk.value || 38);
        } else if (pk.kind === 'ammo') {
          if (global.CrisisWeapons) {
            global.CrisisWeapons.addCrateAmmo();
            global.CrisisWeapons.pushDamageText(player.x, player.y - 28, '全武器弹药 +补给', '#4ade80', 1.0);
          }
        }
      }
    }
  }

  function togglePause() {
    if (gameState === 'PLAYING') {
      gameState = 'PAUSED';
      clearAllInputs();
      if (global.CrisisAudio) global.CrisisAudio.pauseLoopingAudio();
      if (dom.pauseWaveVal && global.CrisisEnemies) {
        dom.pauseWaveVal.textContent = '第 ' + global.CrisisEnemies.getWaveNumber() + ' / 10 轮';
      }
      if (dom.pauseScoreVal) dom.pauseScoreVal.textContent = String(stats.score);
      renderBuildTags(dom.pauseBuildSummary);
      if (dom.pauseModal) dom.pauseModal.classList.remove('hidden');
    } else if (gameState === 'PAUSED') {
      gameState = 'PLAYING';
      if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
      if (global.CrisisAudio) global.CrisisAudio.resumeLoopingAudio();
    }
  }

  function renderBuildTags(container) {
    if (!container) return;
    container.innerHTML = '';
    var pool = CFG.UPGRADES || [];
    var hasAny = false;
    for (var i = 0; i < pool.length; i++) {
      var u = pool[i];
      var cnt = stats.upgradeStacks[u.id] || 0;
      if (cnt > 0) {
        hasAny = true;
        var span = document.createElement('span');
        span.className = 'build-tag';
        span.textContent = u.icon + ' ' + u.name + ' ×' + cnt;
        container.appendChild(span);
      }
    }
    if (!hasAny) {
      var emptySpan = document.createElement('span');
      emptySpan.className = 'build-tag';
      emptySpan.textContent = '🧋 初始零食装备（击败阶段 Boss 获取升级经验核）';
      container.appendChild(emptySpan);
    }
  }

  function finishGame(isVictory) {
    if (gameState === 'GAMEOVER' || gameState === 'VICTORY') return;
    gameState = isVictory ? 'VICTORY' : 'GAMEOVER';
    clearAllInputs();

    if (global.CrisisAudio) {
      global.CrisisAudio.stopLaugh();
      global.CrisisAudio.stopKangaroo();
      if (isVictory) global.CrisisAudio.playVictory();
      else global.CrisisAudio.playGameOver();
    }

    var waveNum = global.CrisisEnemies ? global.CrisisEnemies.getWaveNumber() : 1;
    var meta = {
      wave: waveNum,
      level: player.level,
      kills: stats.kills,
      maxCombo: stats.maxCombo,
      cleared: !!isVictory
    };

    var localRec = writeLocalRecord({
      score: stats.score,
      wave: waveNum,
      level: player.level,
      kills: stats.kills,
      cleared: !!isVictory,
      ts: Date.now()
    });
    refreshStartScreenRecords();

    var rankText = '已记录';
    var uidText = '------------';
    if (global.PlayroomStore) {
      if (typeof global.PlayroomStore.getUid === 'function') {
        uidText = global.PlayroomStore.getUid();
      }
      if (typeof global.PlayroomStore.submitScore === 'function') {
        var subRes = global.PlayroomStore.submitScore(CFG.GAME_ID || 'naiwa-crisis', stats.score, meta);
        if (subRes && subRes.rank > 0) {
          rankText = '第 ' + subRes.rank + ' 名' + (subRes.isPersonalBest ? ' (新纪录!)' : '');
        } else {
          rankText = '未进前 10';
        }
      }
    }

    if (dom.resultBadge) {
      dom.resultBadge.className = 'brand-badge ' + (isVictory ? 'win-badge' : 'over-badge');
      dom.resultBadge.textContent = isVictory ? 'PLAZA SAVED · 大胜利！' : 'CRISIS ENDED';
    }
    if (dom.resultTitle) {
      dom.resultTitle.textContent = isVictory ? '零食广场守卫大胜利！' : '零食广场失守了！';
    }
    if (dom.resultSub) {
      dom.resultSub.textContent = isVictory
        ? '你连破 10 轮奶蛙恐龙军团，彻底击败大笑奶蛙、橘子河马与袋鼠三巨头！'
        : '大笑奶蛙正在捧腹狂笑，下次巧用高压可乐罐连锁爆破与焦糖布丁墙反击！';
    }
    if (dom.finalScoreVal) dom.finalScoreVal.textContent = String(stats.score);
    if (dom.finalWaveVal) dom.finalWaveVal.textContent = isVictory ? '10 / 10 (全通关)' : ('第 ' + waveNum + ' / 10 轮');
    if (dom.finalLevelVal) dom.finalLevelVal.textContent = 'LV.' + player.level;
    if (dom.finalComboVal) dom.finalComboVal.textContent = stats.maxCombo + ' 连击';
    if (dom.finalKillsVal) dom.finalKillsVal.textContent = String(stats.kills);
    if (dom.finalBestScoreVal) dom.finalBestScoreVal.textContent = String(localRec.bestScore);
    if (dom.finalUidVal) dom.finalUidVal.textContent = uidText;
    if (dom.finalRankVal) dom.finalRankVal.textContent = rankText;

    renderBuildTags(dom.resultBuildTags);
    if (dom.resultModal) dom.resultModal.classList.remove('hidden');
  }

  /* ========================================================================
     7. HUD 同步更新
     ======================================================================== */

  function updateHud() {
    // 顶部经验条
    var expPct = clamp((player.exp / Math.max(1, player.nextExp)) * 100, 0, 100);
    if (dom.hudExpFill) dom.hudExpFill.style.width = expPct.toFixed(1) + '%';
    if (dom.hudExpText) dom.hudExpText.textContent = 'LV.' + player.level + ' · ' + player.exp + ' / ' + player.nextExp;

    // 左上状态
    if (dom.hudKills) dom.hudKills.textContent = String(stats.kills);
    if (dom.hudScore) dom.hudScore.textContent = String(stats.score);
    if (dom.hudLevelBadge) dom.hudLevelBadge.textContent = 'LV.' + player.level;

    var hpPct = clamp((player.hp / Math.max(1, player.maxHp)) * 100, 0, 100);
    if (dom.hudHpText) dom.hudHpText.textContent = Math.max(0, Math.ceil(player.hp)) + ' / ' + player.maxHp;
    if (dom.hudHpFill) {
      dom.hudHpFill.style.width = hpPct.toFixed(1) + '%';
      dom.hudHpFill.className = 'hp-fill' + (hpPct <= 28 ? ' danger' : (hpPct <= 55 ? ' warn' : ''));
    }
    if (dom.hudHpDelayed) dom.hudHpDelayed.style.width = hpPct.toFixed(1) + '%';

    // 连击卡片
    var tier = global.CrisisWeapons ? global.CrisisWeapons.getComboTier(stats.combo) : { label: '×1.0' };
    var decayMax = ((CFG.COMBO && CFG.COMBO.decaySec) || 4.2) + (stats.upgradeStacks.sweet_recovery || 0) * 0.65;
    if (dom.hudComboCount) dom.hudComboCount.textContent = String(stats.combo);
    if (dom.hudComboMult) dom.hudComboMult.textContent = tier.label || '×1.0';
    if (dom.hudComboBar) {
      var cPct = stats.combo > 0 ? clamp((stats.comboTimer / Math.max(0.1, decayMax)) * 100, 0, 100) : 0;
      dom.hudComboBar.style.width = cPct.toFixed(1) + '%';
    }
    if (dom.hudComboBox) {
      var nextComboCls = 'combo-card' +
        (stats.combo <= 0 ? ' inactive' : (stats.combo >= 45 ? ' fever' : (stats.combo >= 15 ? ' hot' : '')));
      if (dom.hudComboBox.className !== nextComboCls) {
        dom.hudComboBox.className = nextComboCls;
      }
    }

    // 顶部波次胶囊
    if (global.CrisisEnemies) {
      var wHud = global.CrisisEnemies.getWaveHud();
      if (dom.hudWaveNum) dom.hudWaveNum.textContent = '第 ' + wHud.wave + ' / ' + wHud.totalWaves + ' 轮';
      if (dom.hudWaveRemain) {
        if (wHud.state === 'WAVE_CLEAR_DELAY') {
          dom.hudWaveRemain.textContent = '补给 ' + wHud.stateTimer.toFixed(1) + 's';
        } else {
          dom.hudWaveRemain.textContent = '剩余 ' + wHud.remaining;
        }
      }
      if (dom.hudWaveTitle) dom.hudWaveTitle.textContent = wHud.title + ' · ' + wHud.subtitle;

      // 阶段 Boss 顶置大血条
      var bHud = global.CrisisEnemies.getActiveBossHud();
      if (bHud && bHud.primary && dom.bossBar) {
        dom.bossBar.classList.remove('hidden');
        if (dom.bossVignette) dom.bossVignette.classList.add('active');
        var pb = bHud.primary;
        var bPct = clamp((pb.hp / Math.max(1, pb.maxHp)) * 100, 0, 100);
        if (dom.bossPhaseBadge) dom.bossPhaseBadge.textContent = wHud.wave === 10 ? '终局 BOSS' : ('第 ' + wHud.wave + ' 轮 BOSS');
        if (dom.bossName) dom.bossName.textContent = pb.name;
        if (dom.bossHpText) dom.bossHpText.textContent = Math.ceil(bPct) + '%';
        if (dom.bossHpFill) dom.bossHpFill.style.width = bPct.toFixed(1) + '%';
        if (dom.bossHpDelayed) dom.bossHpDelayed.style.width = bPct.toFixed(1) + '%';
        if (dom.bossMetaLine) dom.bossMetaLine.textContent = pb.desc || '击败掉落巨额经验核 + 解锁新零食武器！';

        // 第 10 轮三兄弟并排副血条（大笑奶蛙回归 + 橘子河马 + 袋鼠）
        if (dom.finalTrioRow) {
          if (bHud.isTrio && (bHud.hippo || bHud.kangaroo)) {
            dom.finalTrioRow.classList.remove('hidden');
            if (dom.subBossHippo) {
              var hPct = bHud.hippo ? clamp((bHud.hippo.hp / Math.max(1, bHud.hippo.maxHp)) * 100, 0, 100) : 0;
              if (dom.subBossHippoHp) dom.subBossHippoHp.textContent = bHud.hippo ? (Math.ceil(hPct) + '%') : '已击败';
              if (dom.subBossHippoFill) dom.subBossHippoFill.style.width = hPct.toFixed(1) + '%';
            }
            if (dom.subBossDaishu) {
              var kPct = bHud.kangaroo ? clamp((bHud.kangaroo.hp / Math.max(1, bHud.kangaroo.maxHp)) * 100, 0, 100) : 0;
              if (dom.subBossDaishuHp) dom.subBossDaishuHp.textContent = bHud.kangaroo ? (Math.ceil(kPct) + '%') : '已击败';
              if (dom.subBossDaishuFill) dom.subBossDaishuFill.style.width = kPct.toFixed(1) + '%';
            }
          } else {
            dom.finalTrioRow.classList.add('hidden');
          }
        }
      } else {
        if (dom.bossBar) dom.bossBar.classList.add('hidden');
        if (dom.bossVignette) dom.bossVignette.classList.remove('active');
      }
    }

    // 底部 7 槽零食武器快捷栏
    if (global.CrisisWeapons && dom.weaponSlots) {
      var snap = global.CrisisWeapons.getHudSnapshot();
      for (var i = 0; i < snap.length; i++) {
        var s = snap[i];
        var btn = dom.weaponSlots[s.id];
        if (!btn) continue;
        btn.classList.toggle('active', !!s.active);
        btn.classList.toggle('locked', !s.unlocked);
        btn.classList.toggle('empty', s.unlocked && !s.infiniteAmmo && s.ammo <= 0);
        if (btn._ammoEl) {
          btn._ammoEl.textContent = !s.unlocked ? '🔒' : (s.infiniteAmmo ? '∞' : String(s.ammo));
        }
        if (btn._cdEl) {
          btn._cdEl.style.height = Math.round((s.cdRatio || 0) * 100) + '%';
        }
      }
    }

    // 移动端翻滚冷却显示
    if (dom.touchRollCd) {
      if (player.rollCdTimer > 0.05) {
        dom.touchRollCd.classList.remove('hidden');
        dom.touchRollCd.textContent = player.rollCdTimer.toFixed(1);
      } else {
        dom.touchRollCd.classList.add('hidden');
      }
    }

    syncFireStickWeaponUI();
  }

  function syncFireStickWeaponUI() {
    if (!dom.fireStickIcon && !dom.fireStickLabel) return;
    var def = global.CrisisWeapons ? global.CrisisWeapons.getCurrentWeapon() : null;
    var nextIcon = (def && def.icon) ? def.icon : '🧋';
    var nextLabel = '开火';
    if (def && isReleaseTriggerWeapon(def)) {
      if (fireStick.active && fireStick.pendingRelease) {
        nextLabel = def.type === 'grenade' ? '松手扔' : '松手放';
      } else {
        nextLabel = def.type === 'grenade' ? '投掷' : '放置';
      }
    }
    if (dom.fireStickIcon && dom.fireStickIcon.textContent !== nextIcon) {
      dom.fireStickIcon.textContent = nextIcon;
    }
    if (dom.fireStickLabel && dom.fireStickLabel.textContent !== nextLabel) {
      dom.fireStickLabel.textContent = nextLabel;
    }
  }

  /* ========================================================================
     8. 事件绑定与 60 FPS 主循环
     ======================================================================== */

  function bindEvents() {
    global.addEventListener('resize', scheduleResizePass);
    global.addEventListener('orientationchange', scheduleResizePass);
    document.addEventListener('fullscreenchange', function () {
      updateOrientationUI();
      scheduleResizePass();
    });
    document.addEventListener('webkitfullscreenchange', function () {
      updateOrientationUI();
      scheduleResizePass();
    });

    global.addEventListener('blur', function () {
      clearAllInputs();
      syncFireStickWeaponUI();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        clearAllInputs();
        syncFireStickWeaponUI();
        if (global.CrisisAudio) global.CrisisAudio.pauseLoopingAudio();
      } else {
        lastFrameMs = performance.now();
        if (gameState === 'PLAYING' && global.CrisisAudio) {
          global.CrisisAudio.resumeLoopingAudio();
        }
      }
    });

    // 键盘事件
    global.addEventListener('keydown', function (e) {
      var code = e.code;
      keys[code] = true;

      if (global.CrisisAudio) global.CrisisAudio.unlock();

      if (gameState === 'LEVELUP') {
        if (code === 'Digit1' || code === 'Numpad1') selectUpgradeChoice(0);
        else if (code === 'Digit2' || code === 'Numpad2') selectUpgradeChoice(1);
        else if (code === 'Digit3' || code === 'Numpad3') selectUpgradeChoice(2);
        return;
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (code === 'KeyM') {
        if (global.CrisisAudio && dom.btnMute) {
          var mutedNow = global.CrisisAudio.toggleMute();
          dom.btnMute.textContent = mutedNow ? '🔇' : '🔊';
        }
        return;
      }

      if (gameState !== 'PLAYING') return;

      if (code === 'Space') {
        e.preventDefault();
        triggerRoll();
      } else if (code >= 'Digit1' && code <= 'Digit7') {
        var slotNum = Number(code.replace('Digit', ''));
        if (global.CrisisWeapons) {
          if (fireStick.active) cancelFireStick();
          global.CrisisWeapons.switchBySlot(slotNum);
          syncFireStickWeaponUI();
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      keys[e.code] = false;
    });

    // 鼠标瞄准、开火、右键翻滚、滚轮切武器
    canvas.addEventListener('mousemove', function (e) {
      if (Date.now() - lastTouchInputMs < 600) return;
      var pt = clientToStagePoint(e.clientX, e.clientY);
      mouse.screenX = pt.x;
      mouse.screenY = pt.y;
      mouse.hasMoved = true;
      aimSource = 'mouse';
    });

    canvas.addEventListener('mousedown', function (e) {
      if (Date.now() - lastTouchInputMs < 600) return;
      if (global.CrisisAudio) global.CrisisAudio.unlock();
      if (gameState !== 'PLAYING') return;
      if (e.button === 0) {
        var pt = clientToStagePoint(e.clientX, e.clientY);
        mouse.screenX = pt.x;
        mouse.screenY = pt.y;
        mouse.hasMoved = true;
        aimSource = 'mouse';
        mouse.down = true;
      } else if (e.button === 2) {
        triggerRoll();
      }
    });

    global.addEventListener('mouseup', function (e) {
      if (e.button === 0) mouse.down = false;
    });

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    global.addEventListener('wheel', function (e) {
      if (gameState !== 'PLAYING' || !global.CrisisWeapons) return;
      if (fireStick.active) cancelFireStick();
      global.CrisisWeapons.cycleWeapon(e.deltaY > 0 ? 1 : -1);
      syncFireStickWeaponUI();
    }, { passive: true });

    // 底部 7 槽零食武器快捷栏点击/触控切换
    if (dom.weaponBar) {
      var btns = dom.weaponBar.querySelectorAll('.weapon-slot');
      dom.weaponSlots = {};
      for (var i = 0; i < btns.length; i++) {
        (function (btn) {
          var wid = btn.getAttribute('data-weapon');
          btn._ammoEl = btn.querySelector('.weapon-ammo');
          btn._cdEl = btn.querySelector('.weapon-cd-mask');
          dom.weaponSlots[wid] = btn;
          btn.addEventListener('click', function () {
            if (global.CrisisAudio) global.CrisisAudio.unlock();
            if (gameState === 'PLAYING' && global.CrisisWeapons) {
              if (fireStick.active) cancelFireStick();
              global.CrisisWeapons.switchWeapon(wid);
              syncFireStickWeaponUI();
            }
          });
        })(btns[i]);
      }
    }

    // 移动端左下动态虚拟摇杆（独立 joystick.pointerId，左半屏下半区触控激活）
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      lastTouchInputMs = Date.now();
      if (global.CrisisAudio) global.CrisisAudio.unlock();
      if (dom.app) dom.app.classList.add('touch-enabled');
      if (gameState !== 'PLAYING') return;
      if (e.pointerId === fireStick.pointerId) return;

      var pt = clientToStagePoint(e.clientX, e.clientY);
      if (!joystick.active && pt.x < viewW * 0.54 && pt.y > viewH * 0.22) {
        joystick.active = true;
        joystick.pointerId = e.pointerId;
        joystick.originX = pt.x;
        joystick.originY = pt.y;
        joystick.dx = 0;
        joystick.dy = 0;
        aimSource = 'stick';

        if (dom.touchJoystick && dom.joystickBase && dom.joystickKnob) {
          dom.touchJoystick.classList.remove('hidden');
          dom.joystickBase.style.left = pt.x.toFixed(1) + 'px';
          dom.joystickBase.style.top = pt.y.toFixed(1) + 'px';
          dom.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
        }
      }
    });

    // 移动端右下 360° 瞄准开火摇杆（独立 fireStick.pointerId，多指互不抢占）
    if (dom.btnTouchFire) {
      dom.btnTouchFire.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        lastTouchInputMs = Date.now();
        if (dom.app) dom.app.classList.add('touch-enabled');
        if (global.CrisisAudio) global.CrisisAudio.unlock();
        if (gameState !== 'PLAYING' || player.hp <= 0) return;
        if (fireStick.active || e.pointerId === joystick.pointerId) return;

        var pt = clientToStagePoint(e.clientX, e.clientY);
        var curDef = global.CrisisWeapons ? global.CrisisWeapons.getCurrentWeapon() : null;
        var releaseMode = isReleaseTriggerWeapon(curDef);

        fireStick.active = true;
        fireStick.pointerId = e.pointerId;
        fireStick.downX = pt.x;
        fireStick.downY = pt.y;
        fireStick.dx = 0;
        fireStick.dy = 0;
        fireStick.mag = 0;
        fireStick.lastValidMag = 0;
        fireStick.angle = player.aimAngle || 0;
        fireStick.hasDragged = false;
        fireStick.isAiming = false;
        fireStick.weaponIdOnDown = curDef ? curDef.id : null;
        fireStick.pendingRelease = releaseMode;
        fireStick.firedWhileHeld = false;
        fireStick.downMs = performance.now();
        aimSource = 'stick';

        dom.btnTouchFire.classList.add('pressed', 'is-dragging');
        if (releaseMode) {
          dom.btnTouchFire.classList.add('is-primed');
        }
        if (dom.fireStickKnob) {
          dom.fireStickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
        }
        syncFireStickWeaponUI();
      });
    }

    global.addEventListener('pointermove', function (e) {
      if (joystick.active && e.pointerId === joystick.pointerId) {
        lastTouchInputMs = Date.now();
        var jPt = clientToStagePoint(e.clientX, e.clientY);
        var maxR = getMoveJoystickMaxRadius();
        var rawDx = jPt.x - joystick.originX;
        var rawDy = jPt.y - joystick.originY;
        var dist = Math.hypot(rawDx, rawDy);
        var clamped = Math.min(maxR, dist);
        var ang = Math.atan2(rawDy, rawDx);
        var kx = dist > 0.1 ? Math.cos(ang) * clamped : 0;
        var ky = dist > 0.1 ? Math.sin(ang) * clamped : 0;

        joystick.dx = kx / maxR;
        joystick.dy = ky / maxR;
        if (dom.joystickKnob) {
          dom.joystickKnob.style.transform = 'translate3d(' + kx.toFixed(1) + 'px, ' + ky.toFixed(1) + 'px, 0px)';
        }
      }

      if (fireStick.active && e.pointerId === fireStick.pointerId) {
        lastTouchInputMs = Date.now();
        if (gameState !== 'PLAYING' || player.hp <= 0) {
          cancelFireStick();
          syncFireStickWeaponUI();
          return;
        }
        var fPt = clientToStagePoint(e.clientX, e.clientY);
        var fMaxR = getFireStickMaxRadius();
        var fRawDx = fPt.x - fireStick.downX;
        var fRawDy = fPt.y - fireStick.downY;
        var fDist = Math.hypot(fRawDx, fRawDy);
        var fClamped = Math.min(fMaxR, fDist);
        var fAng = fDist > 0.1 ? Math.atan2(fRawDy, fRawDx) : fireStick.angle;
        var fKx = fDist > 0.1 ? Math.cos(fAng) * fClamped : 0;
        var fKy = fDist > 0.1 ? Math.sin(fAng) * fClamped : 0;
        var fMag = fClamped / fMaxR;

        fireStick.dx = fKx / fMaxR;
        fireStick.dy = fKy / fMaxR;
        fireStick.mag = fMag;

        if (dom.fireStickKnob) {
          dom.fireStickKnob.style.transform = 'translate3d(' + fKx.toFixed(1) + 'px, ' + fKy.toFixed(1) + 'px, 0px)';
        }

        if (fMag > FIRE_STICK_DEADZONE) {
          fireStick.hasDragged = true;
          fireStick.isAiming = true;
          fireStick.angle = fAng;
          fireStick.lastValidMag = fMag;
          player.aimAngle = fAng;
          aimSource = 'stick';
          if (dom.btnTouchFire) dom.btnTouchFire.classList.add('is-aiming');
          if (dom.fireStickDir) {
            dom.fireStickDir.style.transform = 'rotate(' + fAng.toFixed(4) + 'rad)';
          }
        } else {
          fireStick.isAiming = false;
          if (dom.btnTouchFire && !(fireStick.pendingRelease && fireStick.hasDragged)) {
            dom.btnTouchFire.classList.remove('is-aiming');
          }
        }
      }
    });

    global.addEventListener('pointerup', function (e) {
      if (joystick.active && e.pointerId === joystick.pointerId) {
        cancelMoveJoystick();
      }

      if (fireStick.active && e.pointerId === fireStick.pointerId) {
        lastTouchInputMs = Date.now();
        // 关键：在复位回中清零之前，先锁定松手前最后一次有效摇杆方向与力度！
        var wasPendingRelease = fireStick.pendingRelease;
        var downWeaponId = fireStick.weaponIdOnDown;
        var hadDragged = fireStick.hasDragged;
        var hadFiredWhileHeld = fireStick.firedWhileHeld;
        var releaseAngle = hadDragged ? fireStick.angle : (player.aimAngle || 0);
        var releaseMag = hadDragged ? fireStick.lastValidMag : 0;

        cancelFireStick();

        if (gameState === 'PLAYING' && player.hp > 0 && global.CrisisWeapons) {
          var curWid = global.CrisisWeapons.getCurrentWeaponId();
          if (!downWeaponId || curWid === downWeaponId) {
            var curDef = global.CrisisWeapons.getCurrentWeapon();
            if (wasPendingRelease) {
              // 手雷 / 可乐罐 / 布丁墙：松手瞬间精准投掷或放置 1 次
              player.aimAngle = releaseAngle;
              var relPt = getFireTargetPointForAngle(curDef, releaseAngle, releaseMag);
              global.CrisisWeapons.tryFire(player, relPt.x, relPt.y, buildCombatContext());
            } else if (!hadFiredWhileHeld && !hadDragged) {
              // 枪械 / 激光炮：原地轻点未拖过死区，按角色当前朝向开火 1 次
              var tapPt = getFireTargetPointForAngle(curDef, player.aimAngle || 0, 0);
              global.CrisisWeapons.tryFire(player, tapPt.x, tapPt.y, buildCombatContext());
            }
          }
        }

        syncFireStickWeaponUI();
      }
    });

    global.addEventListener('pointercancel', function (e) {
      if (joystick.active && e.pointerId === joystick.pointerId) {
        cancelMoveJoystick();
      }
      if (fireStick.active && e.pointerId === fireStick.pointerId) {
        // pointercancel 安全取消本次待发射状态，绝不吞弹药或卡死连发
        cancelFireStick();
        syncFireStickWeaponUI();
      }
    });

    // 移动端右下翻滚按键（与左右双摇杆完全独立）
    if (dom.btnTouchRoll) {
      dom.btnTouchRoll.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        lastTouchInputMs = Date.now();
        if (dom.app) dom.app.classList.add('touch-enabled');
        if (global.CrisisAudio) global.CrisisAudio.unlock();
        dom.btnTouchRoll.classList.add('pressed');
        triggerRoll();
      });
      var clearRollPressed = function () {
        if (dom.btnTouchRoll) dom.btnTouchRoll.classList.remove('pressed');
      };
      dom.btnTouchRoll.addEventListener('pointerup', clearRollPressed);
      dom.btnTouchRoll.addEventListener('pointercancel', clearRollPressed);
      dom.btnTouchRoll.addEventListener('pointerleave', clearRollPressed);
    }

    // 顶部功能按钮 & 弹窗按钮
    if (dom.btnLandscape) {
      dom.btnLandscape.addEventListener('click', function () {
        toggleLandscapeMode();
      });
    }

    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function () {
        if (!global.CrisisAudio) return;
        global.CrisisAudio.unlock();
        var mutedNow = global.CrisisAudio.toggleMute();
        dom.btnMute.textContent = mutedNow ? '🔇' : '🔊';
      });
    }

    if (dom.btnPause) dom.btnPause.addEventListener('click', togglePause);
    if (dom.btnStartGame) dom.btnStartGame.addEventListener('click', startNewGame);
    if (dom.btnRetry) dom.btnRetry.addEventListener('click', startNewGame);
    if (dom.btnPauseRestart) dom.btnPauseRestart.addEventListener('click', startNewGame);
    if (dom.btnResume) dom.btnResume.addEventListener('click', togglePause);

    if (dom.btnStartBoard) dom.btnStartBoard.addEventListener('click', openCrisisLeaderboardModal);
    if (dom.btnLocalBoard) dom.btnLocalBoard.addEventListener('click', openCrisisLeaderboardModal);

    if (dom.btnResultMenu) {
      dom.btnResultMenu.addEventListener('click', function () {
        clearAllInputs();
        if (dom.resultModal) dom.resultModal.classList.add('hidden');
        if (dom.startModal) dom.startModal.classList.remove('hidden');
        gameState = 'TITLE';
        setupTitleDemo();
      });
    }

    if (dom.btnRerollUpgrade) {
      dom.btnRerollUpgrade.addEventListener('click', function () {
        if (stats.rerollsLeft <= 0) return;
        stats.rerollsLeft -= 1;
        renderUpgradeCards();
      });
    }
  }

  function stepSimulation(dt) {
    worldTime += dt;

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0 && dom.alertBanner) {
        dom.alertBanner.classList.add('hidden');
      }
    }

    if (hintTimer > 0) {
      hintTimer -= dt;
      if (hintTimer <= 0 && dom.controlHint) {
        dom.controlHint.classList.add('hidden');
      }
    }

    if (gameState === 'TITLE') {
      updateTitleDemo(dt);
      return;
    }

    if (gameState !== 'PLAYING') return;

    // 连击时间衰减
    if (stats.combo > 0) {
      stats.comboTimer -= dt;
      if (stats.comboTimer <= 0) {
        stats.combo = 0;
        stats.comboTimer = 0;
        stats.comboHealCounter = 0;
      }
    }

    updatePlayer(dt);
    if (global.CrisisMap) global.CrisisMap.update(dt, player);
    if (global.CrisisWeapons) global.CrisisWeapons.update(dt, buildCombatContext());
    if (global.CrisisEnemies) global.CrisisEnemies.update(dt, player, buildCombatContext());
    updatePickups(dt);
    updateCamera(dt, false);
    updateHud();
  }

  function mainLoop(nowMs) {
    rafId = global.requestAnimationFrame(mainLoop);
    if (document.hidden) return;

    if (!lastFrameMs) lastFrameMs = nowMs;
    var elapsedMs = nowMs - lastFrameMs;
    // 60 FPS 上限钳制
    if (elapsedMs < 15.5) return;
    lastFrameMs = nowMs;

    var dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
    stepSimulation(dt);

    if (global.CrisisRenderer && ctx) {
      global.CrisisRenderer.renderWorld(ctx, viewW, viewH, {
        player: player,
        camera: camera,
        time: worldTime,
        shakeX: shakeX,
        shakeY: shakeY,
        aimPreview: getAimPreviewState()
      });
      if (minimapCtx && minimapCanvas) {
        global.CrisisRenderer.renderMinimap(minimapCtx, minimapCanvas.width, minimapCanvas.height, player);
      }
    }
  }

  function init() {
    var ids = [
      'app', 'gameCanvas', 'damageVignette', 'bossVignette',
      'joystickZone', 'touchJoystick', 'joystickBase', 'joystickKnob',
      'touchActions', 'btnTouchRoll', 'touchRollCd',
      'btnTouchFire', 'fireStickDir', 'fireStickKnob', 'fireStickIcon', 'fireStickLabel',
      'hudExpFill', 'hudExpText', 'hudKills', 'hudScore', 'hudLevelBadge',
      'hudHpText', 'hudHpDelayed', 'hudHpFill',
      'hudComboBox', 'hudComboCount', 'hudComboMult', 'hudComboBar',
      'hudWaveNum', 'hudWaveRemain', 'hudWaveTitle',
      'bossBar', 'bossPhaseBadge', 'bossName', 'bossHpText', 'bossHpDelayed', 'bossHpFill', 'bossMetaLine',
      'finalTrioRow', 'subBossHippo', 'subBossHippoHp', 'subBossHippoFill',
      'subBossDaishu', 'subBossDaishuHp', 'subBossDaishuFill',
      'btnLandscape', 'btnMute', 'btnPause', 'minimapWrap', 'minimapCanvas',
      'alertBanner', 'alertBadge', 'alertTitle', 'alertSub',
      'weaponBar', 'controlHint',
      'startModal', 'startBestScore', 'startBestWave', 'startClears', 'btnStartGame', 'btnStartBoard',
      'levelUpModal', 'levelUpBadge', 'upgradeCardsContainer', 'btnRerollUpgrade', 'rerollCountText',
      'pauseModal', 'pauseWaveVal', 'pauseScoreVal', 'pauseBuildSummary', 'btnResume', 'btnPauseRestart',
      'resultModal', 'resultBadge', 'resultTitle', 'resultSub',
      'finalScoreVal', 'finalWaveVal', 'finalLevelVal', 'finalComboVal', 'finalKillsVal',
      'finalBestScoreVal', 'finalUidVal', 'finalRankVal', 'resultBuildTags',
      'btnRetry', 'btnResultMenu', 'btnLocalBoard'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }

    canvas = dom.gameCanvas;
    minimapCanvas = dom.minimapCanvas;
    if (minimapCanvas) minimapCtx = minimapCanvas.getContext('2d');

    resizeCanvas();
    bindEvents();
    updateOrientationUI();
    refreshStartScreenRecords();
    setupTitleDemo();
    updateHud();

    lastFrameMs = performance.now();
    rafId = global.requestAnimationFrame(mainLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.CrisisGame = {
    startNewGame: startNewGame,
    togglePause: togglePause,
    toggleLandscape: toggleLandscapeMode,
    getState: function () { return gameState; },
    getPlayer: function () { return player; },
    getStats: function () { return stats; }
  };
})(window);
