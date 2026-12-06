/* ==========================================================================
   《奶蛙的试炼》主循环、镜头跟随、震屏、HUD 与胜负结算控制器 (js/game.js)
   - 固定步长主循环（60Hz 物理逻辑 + 丝滑帧渲染，切后台自动限流防穿模）
   - 摄像机平滑跟随 + 打击震屏 + 屏幕边缘红标生肖/金标彩蛋方向指示器
   - 顶部计时器/经验条、终极奶蛙双阶段血条、活跃 Boss 芯片、公告横幅与暂停/结算弹窗
   严禁 ES Module，统一挂载于 window.NaiwaGame
   ========================================================================== */

(function (global) {
  'use strict';

  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.08;
  var RECORD_STORAGE_KEY = 'naiwa_trial_records_v1';

  var canvas = null;
  var ctx = null;
  var viewW = 960;
  var viewH = 540;
  var dpr = 1;

  // 游戏状态：'menu' | 'playing' | 'levelup' | 'paused' | 'gameover' | 'victory'
  var state = 'menu';
  var elapsedSec = 0;
  var visualTime = 0;
  var accumulator = 0;
  var lastFrameTs = 0;
  var rafId = 0;

  // 摄像机与震屏
  var cam = {
    x: 2520,
    y: 2730,
    shake: 0,
    shakeX: 0,
    shakeY: 0
  };

  // 公告横幅与控制提示计时
  var alertTimer = 0;
  var controlHintTimer = 0;
  var hudSyncTimer = 0;

  // 历史记录
  var records = {
    bestTime: 0,
    clears: 0,
    bestKills: 0
  };

  var dom = {};

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var mm = Math.floor(s / 60);
    var ss = s % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     1. 本地纪录读写与排行榜接入
     ======================================================================== */
  function loadRecords() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(RECORD_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          records.bestTime = Math.max(0, Number(parsed.bestTime) || 0);
          records.clears = Math.max(0, Math.floor(Number(parsed.clears) || 0));
          records.bestKills = Math.max(0, Math.floor(Number(parsed.bestKills) || 0));
        }
      }
    } catch (e) {}
  }

  function saveRecords() {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(RECORD_STORAGE_KEY, JSON.stringify(records));
      }
    } catch (e) {}
  }

  function refreshStartRecordsUI() {
    if (dom.startBestTime) dom.startBestTime.textContent = formatTime(records.bestTime);
    if (dom.startClears) dom.startClears.textContent = records.clears + ' 次';
    if (dom.startBestKills) dom.startBestKills.textContent = String(records.bestKills);
  }

  /* ========================================================================
     2. DOM 缓存、画布自适应与事件绑定
     ======================================================================== */
  function cacheDom() {
    var ids = [
      'gameCanvas', 'rageVignette',
      'hudExpFill', 'hudExpText',
      'hudKills', 'hudZodiacDefeated',
      'hudLevelBadge', 'hudHpText', 'hudHpDelayed', 'hudHpFill',
      'hudTimer', 'hudWaveLabel',
      'finalBossBar', 'finalBossPhaseBadge', 'finalBossName',
      'finalBossHpText', 'finalBossHpDelayed', 'finalBossHpFill',
      'activeBossChips',
      'btnMute', 'btnPause',
      'alertBanner', 'alertBadge', 'alertTitle', 'alertSub',
      'controlHint',
      'startModal', 'startBestTime', 'startClears', 'startBestKills', 'btnStartGame',
      'pauseModal', 'pauseTimeVal', 'pauseKillsVal', 'pauseBuildSummary', 'btnResume', 'btnPauseRestart',
      'resultModal', 'resultBadge', 'resultTitle', 'resultSub',
      'finalTimeVal', 'finalLevelVal', 'finalKillsVal', 'finalZodiacVal', 'finalEasterVal',
      'finalBestTimeVal', 'finalUidVal', 'finalRankVal', 'resultBuildTags',
      'btnRetry', 'btnResultMenu'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }
    canvas = dom.gameCanvas;
    if (canvas) {
      ctx = canvas.getContext('2d');
    }
  }

  function resizeCanvas() {
    if (!canvas) return;
    viewW = Math.max(320, global.innerWidth || document.documentElement.clientWidth || 960);
    viewH = Math.max(240, global.innerHeight || document.documentElement.clientHeight || 540);
    dpr = Math.min(2, global.devicePixelRatio || 1);

    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function syncMuteButton() {
    if (!dom.btnMute) return;
    var muted = global.NaiwaAudio && global.NaiwaAudio.isMuted ? global.NaiwaAudio.isMuted() : false;
    dom.btnMute.textContent = muted ? '🔇' : '🔊';
    dom.btnMute.title = muted ? '已静音（点击开启）' : '音效已开启（点击静音）';
  }

  function bindUIEvents() {
    global.addEventListener('resize', resizeCanvas);
    global.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 120);
    });

    if (dom.btnStartGame) {
      dom.btnStartGame.addEventListener('click', function () {
        if (global.NaiwaAudio) {
          global.NaiwaAudio.unlock();
          global.NaiwaAudio.playUiClick();
        }
        startNewRun();
      });
    }

    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function () {
        if (global.NaiwaAudio) {
          global.NaiwaAudio.toggleMute();
          if (!global.NaiwaAudio.isMuted()) global.NaiwaAudio.playUiClick();
        }
        syncMuteButton();
      });
    }

    if (dom.btnPause) {
      dom.btnPause.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        if (state === 'playing') pauseGame();
        else if (state === 'paused') resumeGame();
      });
    }

    if (dom.btnResume) {
      dom.btnResume.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        resumeGame();
      });
    }

    if (dom.btnPauseRestart) {
      dom.btnPauseRestart.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        startNewRun();
      });
    }

    if (dom.btnRetry) {
      dom.btnRetry.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        startNewRun();
      });
    }

    if (dom.btnResultMenu) {
      dom.btnResultMenu.addEventListener('click', function () {
        if (global.NaiwaAudio) global.NaiwaAudio.playUiClick();
        backToMenu();
      });
    }

    // 快捷键 P / Esc 暂停或恢复
    global.addEventListener('keydown', function (e) {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (state === 'playing') {
          e.preventDefault();
          pauseGame();
        } else if (state === 'paused') {
          e.preventDefault();
          resumeGame();
        }
      }
    });

    // 切后台自动暂停，避免回来暴毙
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state === 'playing') {
        pauseGame();
      }
    });
  }

  /* ========================================================================
     3. 震屏、顶部公告横幅与状态切换
     ======================================================================== */
  function addScreenShake(intensity) {
    cam.shake = Math.min(26, Math.max(cam.shake, intensity || 5));
  }

  function showAlert(badge, title, sub, styleType) {
    if (!dom.alertBanner) return;
    if (dom.alertBadge) dom.alertBadge.textContent = badge || 'WARNING';
    if (dom.alertTitle) dom.alertTitle.textContent = title || '';
    if (dom.alertSub) dom.alertSub.textContent = sub || '';

    dom.alertBanner.classList.remove('hidden', 'easter', 'rage');
    if (styleType === 'easter') dom.alertBanner.classList.add('easter');
    else if (styleType === 'rage' || styleType === 'final') dom.alertBanner.classList.add('rage');

    // 重新触发入场动画
    void dom.alertBanner.offsetWidth;
    alertTimer = (styleType === 'final' || styleType === 'rage') ? 5.2 : 3.8;
  }

  function hideAllModals() {
    if (dom.startModal) dom.startModal.classList.add('hidden');
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    if (dom.resultModal) dom.resultModal.classList.add('hidden');
  }

  function resetCameraToPlayer() {
    var p = global.NaiwaSkills && global.NaiwaSkills.getPlayer();
    var dims = global.NaiwaWorld ? global.NaiwaWorld.getDimensions() : { width: 6000, height: 6000 };
    if (!p) return;
    cam.x = clamp(p.x - viewW * 0.5, 0, Math.max(0, dims.width - viewW));
    cam.y = clamp(p.y - viewH * 0.5, 0, Math.max(0, dims.height - viewH));
    cam.shake = 0;
    cam.shakeX = 0;
    cam.shakeY = 0;
  }

  function startNewRun() {
    hideAllModals();
    elapsedSec = 0;
    accumulator = 0;
    alertTimer = 0;
    controlHintTimer = 7.5;
    hudSyncTimer = 0;

    if (dom.alertBanner) dom.alertBanner.classList.add('hidden');
    if (dom.finalBossBar) {
      dom.finalBossBar.classList.add('hidden');
      dom.finalBossBar.classList.remove('phase-2');
    }
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.remove('hidden');

    if (global.NaiwaWorld) global.NaiwaWorld.reset();

    if (global.NaiwaSkills) {
      global.NaiwaSkills.reset({
        onLevelUpOpen: function () {
          if (state === 'playing') {
            state = 'levelup';
          }
        },
        onLevelUpClose: function () {
          if (state === 'levelup') {
            state = 'playing';
            lastFrameTs = performance.now();
          }
        },
        onDamageShake: addScreenShake
      });
    }

    if (global.NaiwaEnemies) {
      global.NaiwaEnemies.reset({
        onAlert: showAlert,
        onScreenShake: addScreenShake,
        onWaveChange: function (waveCfg) {
          if (dom.hudWaveLabel && waveCfg && waveCfg.label) {
            dom.hudWaveLabel.textContent = waveCfg.label;
          }
        },
        onFinalBossSpawn: function () {
          if (dom.finalBossBar) {
            dom.finalBossBar.classList.remove('hidden', 'phase-2');
          }
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-1';
            dom.finalBossPhaseBadge.textContent = '一阶段 · 普通大笑';
          }
        },
        onFinalBossPhase2: function () {
          if (dom.finalBossBar) dom.finalBossBar.classList.add('phase-2');
          if (dom.finalBossPhaseBadge) {
            dom.finalBossPhaseBadge.className = 'boss-phase-badge phase-2';
            dom.finalBossPhaseBadge.textContent = '二阶段 · 狂暴大笑';
          }
          if (dom.rageVignette) dom.rageVignette.classList.add('active');
        },
        onFinalBossDefeated: function () {
          finishRun(true);
        }
      });
    }

    resetCameraToPlayer();
    state = 'playing';
    syncHud(true);
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    if (global.NaiwaSkills) global.NaiwaSkills.resetJoystick();

    var eStats = global.NaiwaEnemies ? global.NaiwaEnemies.getStats() : { kills: 0 };
    if (dom.pauseTimeVal) dom.pauseTimeVal.textContent = formatTime(elapsedSec);
    if (dom.pauseKillsVal) dom.pauseKillsVal.textContent = String(eStats.kills);

    if (dom.pauseBuildSummary && global.NaiwaSkills) {
      var p = global.NaiwaSkills.getPlayer();
      var tags = global.NaiwaSkills.getBuildTagsHtml();
      dom.pauseBuildSummary.innerHTML =
        '<div>当前等级：<strong>LV.' + (p ? p.level : 1) + '</strong> · 伤害倍率：<strong>' +
        Math.round((p ? p.damageMult : 1) * 100) + '%</strong> · 暴击率：<strong>' +
        Math.round((p ? p.critChance : 0.08) * 100) + '%</strong></div>' +
        '<div class="build-tags-wrap">' + (tags || '<span class="build-tag">暂无额外强化</span>') + '</div>';
    }

    if (dom.pauseModal) dom.pauseModal.classList.remove('hidden');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    if (dom.pauseModal) dom.pauseModal.classList.add('hidden');
    state = 'playing';
    lastFrameTs = performance.now();
  }

  function backToMenu() {
    hideAllModals();
    state = 'menu';
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.add('hidden');
    refreshStartRecordsUI();
    if (dom.startModal) dom.startModal.classList.remove('hidden');
  }

  function finishRun(isVictory) {
    if (state === 'gameover' || state === 'victory') return;
    state = isVictory ? 'victory' : 'gameover';
    if (global.NaiwaSkills) global.NaiwaSkills.resetJoystick();
    if (dom.rageVignette) dom.rageVignette.classList.remove('active');
    if (dom.controlHint) dom.controlHint.classList.add('hidden');

    var p = global.NaiwaSkills ? global.NaiwaSkills.getPlayer() : null;
    var eStats = global.NaiwaEnemies ? global.NaiwaEnemies.getStats() : {
      kills: 0, zodiacDefeated: 0, easterDefeated: 0
    };

    // 更新历史记录
    var secInt = Math.floor(elapsedSec);
    if (secInt > records.bestTime) records.bestTime = secInt;
    if (eStats.kills > records.bestKills) records.bestKills = eStats.kills;
    if (isVictory) records.clears += 1;
    saveRecords();
    refreshStartRecordsUI();

    if (global.NaiwaAudio && global.NaiwaAudio.playResult) {
      global.NaiwaAudio.playResult(isVictory);
    }

    // 对接全站排行榜存储（分数 = 生存秒数 + 击杀 + 生肖/彩蛋与通关奖励）
    var scoreVal = secInt * 10 + eStats.kills * 2 + eStats.zodiacDefeated * 300 + eStats.easterDefeated * 500 + (isVictory ? 5000 : 0);
    var uidText = '------------';
    var rankText = '未上榜';
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      try {
        var res = global.PlayroomStore.submitScore('naiwa-trial', scoreVal, {
          kills: eStats.kills,
          timeSec: secInt,
          victory: isVictory
        });
        if (res && res.uid) uidText = res.uid;
        if (res && res.rank > 0) rankText = '第 ' + res.rank + ' 名 (' + scoreVal + '分)';
        else rankText = scoreVal + ' 分';
      } catch (e) {}
    } else {
      rankText = scoreVal + ' 分';
    }

    if (dom.resultBadge) {
      dom.resultBadge.className = 'brand-badge ' + (isVictory ? 'win-badge' : 'over-badge');
      dom.resultBadge.textContent = isVictory ? 'TRIAL CLEARED · 试炼通关' : 'TRIAL FAILED · 试炼失败';
    }
    if (dom.resultTitle) {
      dom.resultTitle.textContent = isVictory ? '大笑奶蛙被你打服啦！' : '火柴人倒下了！';
    }
    if (dom.resultSub) {
      dom.resultSub.textContent = isVictory
        ? '你撑过了十二生肖奶黄围猎并击溃了双阶段狂暴大笑奶蛙，堪称草地传说！'
        : '大笑奶蛙正在屏幕外拍着肚皮狂笑，调整技能构筑与彩蛋路线再来复仇！';
    }

    if (dom.finalTimeVal) dom.finalTimeVal.textContent = formatTime(elapsedSec);
    if (dom.finalLevelVal) dom.finalLevelVal.textContent = 'LV.' + (p ? p.level : 1);
    if (dom.finalKillsVal) dom.finalKillsVal.textContent = String(eStats.kills);
    if (dom.finalZodiacVal) dom.finalZodiacVal.textContent = eStats.zodiacDefeated + ' / 12';
    if (dom.finalEasterVal) dom.finalEasterVal.textContent = eStats.easterDefeated + ' / 5';
    if (dom.finalBestTimeVal) dom.finalBestTimeVal.textContent = formatTime(records.bestTime);
    if (dom.finalUidVal) dom.finalUidVal.textContent = uidText;
    if (dom.finalRankVal) dom.finalRankVal.textContent = rankText;
    if (dom.resultBuildTags && global.NaiwaSkills) {
      dom.resultBuildTags.innerHTML = global.NaiwaSkills.getBuildTagsHtml();
    }

    if (dom.resultModal) dom.resultModal.classList.remove('hidden');
  }

  /* ========================================================================
     4. 固定步长逻辑更新（60Hz）
     ======================================================================== */
  function stepSimulation(dt) {
    elapsedSec += dt;
    visualTime += dt;

    var S = global.NaiwaSkills;
    var W = global.NaiwaWorld;
    var E = global.NaiwaEnemies;
    var player = S ? S.getPlayer() : null;
    if (!player) return;

    var viewRect = { x: cam.x, y: cam.y, w: viewW, h: viewH };
    var allEnemies = E ? E.getAllEnemies() : [];

    // 1) 更新主角移动 + 6 大自动技能（含自动割草与伤害触发）
    if (S) {
      S.update(dt, allEnemies, viewRect, elapsedSec, {
        onDamageEnemy: function (enemy, dmg, isCrit, kbX, kbY, slowRatio) {
          if (E) E.damageEnemy(enemy, dmg, isCrit, kbX, kbY, slowRatio, elapsedSec);
        }
      });
    }

    // 2) 更新敌人波次、12 生肖 Boss、5 和平彩蛋 Boss 与终极奶蛙 AI
    if (E) {
      E.update(dt, elapsedSec, player, viewRect);
    }

    // 3) 更新世界高草丛再生、掉落物拾取、粒子与飘字对象池
    if (W) {
      W.update(dt, player, elapsedSec, {
        onCollectExp: function (val) {
          if (S) S.gainExp(val);
        },
        onCollectHeart: function (heal) {
          if (S) S.healPlayer(heal);
        },
        onCollectBomb: function (bossDamage) {
          if (E) E.triggerClearBomb(bossDamage, player.x, player.y, elapsedSec);
        },
        onCollectRelic: function (relic) {
          if (S) {
            S.applyRelic(relic, function (bombDmg) {
              if (E) E.triggerClearBomb(bombDmg, player.x, player.y, elapsedSec);
            });
          }
          if (relic) {
            showAlert('神装激活', '装备【' + relic.name + '】！', relic.desc, 'easter');
          }
        }
      });
    }

    // 4) 摄像机平滑跟随 + 震屏衰减
    var dims = W ? W.getDimensions() : { width: 6000, height: 6000 };
    var targetCamX = clamp(player.x - viewW * 0.5, 0, Math.max(0, dims.width - viewW));
    var targetCamY = clamp(player.y - viewH * 0.5, 0, Math.max(0, dims.height - viewH));
    var followLerp = 1 - Math.exp(-10 * dt);
    cam.x += (targetCamX - cam.x) * followLerp;
    cam.y += (targetCamY - cam.y) * followLerp;

    if (cam.shake > 0.1) {
      cam.shakeX = (Math.random() * 2 - 1) * cam.shake;
      cam.shakeY = (Math.random() * 2 - 1) * cam.shake;
      cam.shake *= Math.pow(0.015, dt);
    } else {
      cam.shake = 0;
      cam.shakeX = 0;
      cam.shakeY = 0;
    }

    // 5) 公告与控制提示倒计时
    if (alertTimer > 0) {
      alertTimer -= dt;
      if (alertTimer <= 0 && dom.alertBanner) {
        dom.alertBanner.classList.add('hidden');
      }
    }
    if (controlHintTimer > 0) {
      controlHintTimer -= dt;
      if (controlHintTimer <= 0 && dom.controlHint) {
        dom.controlHint.classList.add('hidden');
      }
    }

    // 6) 检测主角阵亡
    if (player.dead) {
      finishRun(false);
    }

    // 7) 节流刷新 DOM HUD（每 0.08s 同步一次，流畅零卡顿）
    hudSyncTimer += dt;
    if (hudSyncTimer >= 0.08) {
      hudSyncTimer = 0;
      syncHud(false);
    }
  }

  /* ========================================================================
     5. HUD 状态实时同步
     ======================================================================== */
  function syncHud(forceWave) {
    var S = global.NaiwaSkills;
    var E = global.NaiwaEnemies;
    var player = S ? S.getPlayer() : null;
    if (!player) return;

    // 计时器与波次文案
    if (dom.hudTimer) dom.hudTimer.textContent = formatTime(elapsedSec);
    if (forceWave && dom.hudWaveLabel && E) {
      var w = E.getCurrentWave(elapsedSec);
      if (w && w.label) dom.hudWaveLabel.textContent = w.label;
    }

    // 经验条
    var expPct = clamp((player.exp / Math.max(1, player.expToNext)) * 100, 0, 100);
    if (dom.hudExpFill) dom.hudExpFill.style.width = expPct.toFixed(1) + '%';
    if (dom.hudExpText) {
      dom.hudExpText.textContent = 'LV.' + player.level + ' · ' + Math.floor(player.exp) + ' / ' + Math.ceil(player.expToNext);
    }
    if (dom.hudLevelBadge) dom.hudLevelBadge.textContent = 'LV.' + player.level;

    // 玩家血条
    var hpPct = clamp((player.hp / Math.max(1, player.maxHp)) * 100, 0, 100);
    if (dom.hudHpText) dom.hudHpText.textContent = Math.ceil(player.hp) + ' / ' + player.maxHp;
    if (dom.hudHpFill) {
      dom.hudHpFill.style.width = hpPct.toFixed(1) + '%';
      dom.hudHpFill.classList.toggle('warn', hpPct <= 50 && hpPct > 25);
      dom.hudHpFill.classList.toggle('danger', hpPct <= 25);
    }
    if (dom.hudHpDelayed) dom.hudHpDelayed.style.width = hpPct.toFixed(1) + '%';

    // 击杀与生肖击败统计
    var eStats = E ? E.getStats() : { kills: 0, zodiacDefeated: 0 };
    if (dom.hudKills) dom.hudKills.textContent = String(eStats.kills);
    if (dom.hudZodiacDefeated) dom.hudZodiacDefeated.textContent = eStats.zodiacDefeated + '/12';

    // 终极 Boss 双阶段大血条
    var fBoss = E ? E.getFinalBoss() : null;
    if (fBoss && dom.finalBossBar) {
      dom.finalBossBar.classList.remove('hidden');
      var fPct = clamp((fBoss.hp / Math.max(1, fBoss.maxHp)) * 100, 0, 100);
      if (dom.finalBossHpFill) dom.finalBossHpFill.style.width = fPct.toFixed(1) + '%';
      if (dom.finalBossHpDelayed) dom.finalBossHpDelayed.style.width = fPct.toFixed(1) + '%';
      if (dom.finalBossHpText) dom.finalBossHpText.textContent = Math.ceil(fPct) + '%';
    } else if (dom.finalBossBar && !fBoss) {
      dom.finalBossBar.classList.add('hidden');
    }

    // 活跃生肖与和平彩蛋 Boss 紧凑芯片栏
    if (dom.activeBossChips && E) {
      var bosses = E.getActiveBosses();
      var html = '';
      var chipCount = 0;
      for (var i = 0; i < bosses.length && chipCount < 5; i++) {
        var b = bosses[i];
        if (b.bossCategory === 'final') continue;
        chipCount++;
        var bp = clamp((b.hp / Math.max(1, b.maxHp)) * 100, 0, 100);
        var isEaster = b.bossCategory === 'easter';
        html += '<div class="boss-chip' + (isEaster ? ' easter' : '') + '">' +
          '<div class="boss-chip-head"><span>' + escapeHtml(b.shortName || 'Boss') + '</span><span>' + Math.ceil(bp) + '%</span></div>' +
          '<div class="boss-chip-track"><div class="boss-chip-fill" style="width:' + bp.toFixed(1) + '%"></div></div>' +
          '</div>';
      }
      dom.activeBossChips.innerHTML = html;
    }
  }

  /* ========================================================================
     6. 分层画面渲染（背景 → 草丛与掉落 → 地面危险 → 技能底层 → 实体 → 障碍物 → 特效 → 屏幕边缘指示器）
     ======================================================================== */
  function renderFrame() {
    if (!ctx) return;

    var W = global.NaiwaWorld;
    var E = global.NaiwaEnemies;
    var S = global.NaiwaSkills;
    var R = global.NaiwaRenderer;

    var renderCamX = cam.x + cam.shakeX;
    var renderCamY = cam.y + cam.shakeY;

    // 1) 草地背景与地图警戒线
    if (W) W.renderBackground(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 进入世界坐标系
    ctx.save();
    ctx.translate(-renderCamX, -renderCamY);

    // 2) 高草丛与掉落物
    if (W) W.renderGrassAndPickups(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 3) 地面危险层（酸液池、二阶段大吸力漩涡、红圈/红线预警）
    if (E) E.renderGroundHazards(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 4) 玩家技能底层（烈焰路径 & 声波反弹球）
    if (S) S.renderExtraEffects(ctx, visualTime);

    // 5) 玩家技能主层（炽焰光环、暴风雪、旋转飞剑、飞镖、战斧、天罚落雷）
    var player = S ? S.getPlayer() : null;
    if (R && S && player) {
      R.drawPlayerSkillEffects(ctx, player, S.getSkillVisualState(), visualTime);
    }

    // 6) 敌人（小兵、12 生肖 Boss、5 彩蛋 Boss、双阶段大笑奶蛙）
    if (E) E.renderEnemies(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 7) 极简火柴人主角
    if (R && player && !player.dead) {
      R.drawPlayer(ctx, player, visualTime);
    }

    // 8) 树木与青苔岩石（轻微覆盖脚底，立体感更自然）
    if (W) W.renderObstacles(ctx, renderCamX, renderCamY, viewW, viewH, visualTime);

    // 9) 空中危险物（敌方弹幕、大笑环形声波）
    if (E) E.renderAirHazards(ctx, renderCamX, renderCamY, viewW, viewH);

    // 10) 粒子与伤害飘字（草屑、火花、暴击大字）
    if (W) W.renderEffects(ctx, renderCamX, renderCamY, viewW, viewH);

    ctx.restore();

    // 11) 屏幕边缘方向指示器（红标指向未击杀生肖/终极 Boss、金标指向和平彩蛋 Boss）
    if (R && E && state !== 'menu') {
      R.drawOffscreenIndicators(ctx, E.getActiveBosses(), renderCamX, renderCamY, viewW, viewH, visualTime);
    }
  }

  /* ========================================================================
     7. 固定步长 RAF 主循环
     ======================================================================== */
  function mainLoop(ts) {
    rafId = global.requestAnimationFrame(mainLoop);
    if (!lastFrameTs) lastFrameTs = ts;
    var frameDt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > MAX_FRAME_DT) frameDt = MAX_FRAME_DT;

    if (state === 'playing') {
      accumulator += frameDt;
      var subSteps = 0;
      while (accumulator >= FIXED_DT && subSteps < 5 && state === 'playing') {
        stepSimulation(FIXED_DT);
        accumulator -= FIXED_DT;
        subSteps++;
      }
      if (subSteps >= 5) accumulator = 0;
    } else if (state === 'menu') {
      // 封面背景保持草丛微风摇曳
      visualTime += frameDt;
    }

    renderFrame();
  }

  /* ========================================================================
     8. 启动引导
     ======================================================================== */
  function init() {
    cacheDom();
    loadRecords();
    resizeCanvas();
    syncMuteButton();
    refreshStartRecordsUI();
    bindUIEvents();

    // 封面状态下先预生成一片生机勃勃的草地背景
    if (global.NaiwaWorld) {
      global.NaiwaWorld.reset();
      var dims = global.NaiwaWorld.getDimensions();
      cam.x = Math.max(0, dims.width * 0.5 - viewW * 0.5);
      cam.y = Math.max(0, dims.height * 0.5 - viewH * 0.5);
    }

    lastFrameTs = performance.now();
    rafId = global.requestAnimationFrame(mainLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.NaiwaGame = {
    startNewRun: startNewRun,
    pauseGame: pauseGame,
    resumeGame: resumeGame,
    backToMenu: backToMenu,
    getState: function () { return state; },
    getElapsedSec: function () { return elapsedSec; }
  };
})(window);
