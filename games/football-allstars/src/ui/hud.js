(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var _boundCanvas = null;
  var _listenersBound = false;
  var _hitBoxes = [];

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function formatClock(seconds) {
    var s = Math.max(0, Math.ceil(typeof seconds === 'number' && isFinite(seconds) ? seconds : 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function findPlayerById(players, id) {
    if (!id || !Array.isArray(players)) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function getPlayerSkillObject(player) {
    if (!player) return null;
    if (player.starSkill && typeof player.starSkill === 'object') return player.starSkill;
    if (player.skills && player.skills.skill2 && typeof player.skills.skill2 === 'object') {
      return player.skills.skill2;
    }
    return null;
  }

  function isGenericSprintSkill(player, hud) {
    var sk = getPlayerSkillObject(player);
    if (sk) {
      var sid = (typeof sk.id === 'string' && sk.id) ||
        (typeof sk.skillId === 'string' && sk.skillId) ||
        (typeof sk.starId === 'string' && sk.starId) ||
        '';
      if (sid.trim().toLowerCase() === 'generic_sprint') return true;
    }
    if (hud) {
      var hid = (typeof hud.starSkillId === 'string' && hud.starSkillId) ||
        (typeof hud.skillId === 'string' && hud.skillId) ||
        '';
      if (hid.trim().toLowerCase() === 'generic_sprint') return true;
      var hname = (typeof hud.starSkillName === 'string' && hud.starSkillName) ||
        (typeof hud.starSkillLabel === 'string' && hud.starSkillLabel) ||
        '';
      if (player && (!player.starId || player.starId === 'generic') && (hname === '冲刺加速' || hname === '加速')) {
        return true;
      }
    }
    return false;
  }

  function isLobbyOpen() {
    return Boolean(FAS.StarSelect && typeof FAS.StarSelect.isOpen === 'function' && FAS.StarSelect.isOpen());
  }

  function isTwoPlayerMode(world) {
    if (world && (world.mode === '2P_VS_2P' || world.mode === '2p' || world.mode === '2P' || world.twoPlayer === true)) {
      return true;
    }
    if (FAS.Engine && typeof FAS.Engine.getMode === 'function') {
      var m = FAS.Engine.getMode();
      if (m === '2P_VS_2P' || m === '2p' || m === '2P') return true;
    }
    return false;
  }

  function isSoundMuted() {
    if (!FAS.Sound) return false;
    if (typeof FAS.Sound.isMuted === 'function') return Boolean(FAS.Sound.isMuted());
    return Boolean(FAS.Sound.muted);
  }

  function isTouchModeActive() {
    var touchVis = (FAS.Input && typeof FAS.Input.getTouchVisualState === 'function')
      ? FAS.Input.getTouchVisualState()
      : null;
    return Boolean(
      (FAS.Viewport && typeof FAS.Viewport.isTouchDevice === 'function' && FAS.Viewport.isTouchDevice()) ||
      (touchVis && touchVis.isTouchActive)
    );
  }

  function handleKeyDown(e) {
    if (!e || e.repeat) return;
    if (isLobbyOpen()) return;
    var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    var key = e.key;
    if (key === 'r' || key === 'R') {
      if (FAS.Engine && typeof FAS.Engine.restartMatch === 'function') {
        FAS.Engine.restartMatch();
      }
    } else if (key === 'p' || key === 'P') {
      if (FAS.Engine && typeof FAS.Engine.toggleMode === 'function') {
        FAS.Engine.toggleMode();
      }
    } else if (key === 'm' || key === 'M') {
      if (FAS.Sound && typeof FAS.Sound.toggleMute === 'function') {
        FAS.Sound.toggleMute();
      }
    }
  }

  function handleCanvasClick(e) {
    if (isLobbyOpen()) return;
    if (!_boundCanvas || _hitBoxes.length === 0) return;
    var pt;
    if (FAS.Viewport && typeof FAS.Viewport.toCanvasPoint === 'function') {
      pt = FAS.Viewport.toCanvasPoint(e.clientX, e.clientY, _boundCanvas);
    } else {
      var rect = _boundCanvas.getBoundingClientRect();
      pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    var x = pt.x;
    var y = pt.y;

    for (var i = 0; i < _hitBoxes.length; i++) {
      var box = _hitBoxes[i];
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        if (box.action === 'openLobby' && FAS.StarSelect && typeof FAS.StarSelect.toggle === 'function') {
          FAS.StarSelect.toggle();
        } else if (box.action === 'restart' && FAS.Engine && typeof FAS.Engine.restartMatch === 'function') {
          FAS.Engine.restartMatch();
        } else if (box.action === 'toggleMode' && FAS.Engine && typeof FAS.Engine.toggleMode === 'function') {
          FAS.Engine.toggleMode();
        } else if (box.action === 'toggleMute' && FAS.Sound && typeof FAS.Sound.toggleMute === 'function') {
          FAS.Sound.toggleMute();
        }
        return;
      }
    }
  }

  function ensureBindings(canvas) {
    if (typeof root.addEventListener !== 'function') return;
    if (!_listenersBound) {
      root.addEventListener('keydown', handleKeyDown);
      _listenersBound = true;
    }
    if (canvas && canvas !== _boundCanvas && typeof canvas.addEventListener === 'function') {
      if (_boundCanvas) {
        _boundCanvas.removeEventListener('click', handleCanvasClick);
      }
      _boundCanvas = canvas;
      _boundCanvas.addEventListener('click', handleCanvasClick);
    }
  }

  var _portraitHintStartMs = 0;
  var _wasPortraitHint = false;

  /**
   * 顶部居中竞技比分牌 + 精简 4 键快捷条（阵容/AI · 1PvsAI/2P · 音效 · 重开）
   * 全程零模糊阴影 API，电脑与手机端均清爽不拥挤
   */
  function drawScoreboard(ctx, world, viewW, viewH) {
    var score = (world && world.score) || { blue: 0, red: 0 };
    var match = (world && world.match) || {};
    var phase = match.phase || (world && world.phase) || 'PLAYING';
    var isOvertime = Boolean(match.isOvertime || (world && world.isOvertime) || phase === 'OVERTIME');

    var timeRemain = (typeof match.timeLeftSec === 'number' && isFinite(match.timeLeftSec))
      ? match.timeLeftSec
      : ((typeof match.timeRemaining === 'number' && isFinite(match.timeRemaining))
        ? match.timeRemaining
        : ((world && typeof world.timeLeftSec === 'number' && isFinite(world.timeLeftSec))
          ? world.timeLeftSec
          : ((world && typeof world.timeRemaining === 'number' && isFinite(world.timeRemaining))
            ? world.timeRemaining
            : 180)));

    var isNarrow = viewW < 620;
    var boardW = isNarrow
      ? Math.min(236, Math.max(176, viewW - 140))
      : Math.min(340, Math.max(264, viewW * 0.34));
    var boardH = isNarrow ? 38 : 44;
    var bx = Math.round((viewW - boardW) * 0.5);
    var by = isNarrow ? 8 : 12;

    var twoP = isTwoPlayerMode(world);
    var muted = isSoundMuted();
    var isTouch = isTouchModeActive();

    ctx.save();

    // 主比分牌深色胶囊底座
    drawRoundedRect(ctx, bx, by, boardW, boardH, isNarrow ? 8 : 10);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.84)';
    ctx.fill();
    ctx.strokeStyle = isOvertime ? 'rgba(250, 204, 21, 0.82)' : 'rgba(148, 163, 184, 0.40)';
    ctx.lineWidth = isOvertime ? 1.8 : 1.2;
    ctx.stroke();

    // 左侧蓝队色条与比分
    drawRoundedRect(ctx, bx + 4, by + 5, 4, boardH - 10, 2);
    ctx.fillStyle = '#3b82f6';
    ctx.fill();

    ctx.font = isNarrow ? '700 10.5px "Segoe UI", "Microsoft YaHei", sans-serif' : '700 12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#93c5fd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(isNarrow ? '蓝' : '蓝队', bx + (isNarrow ? 12 : 16), by + boardH * 0.5);

    ctx.font = isNarrow ? '800 18px "Consolas", "Segoe UI", monospace' : '800 22px "Consolas", "Segoe UI", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(score.blue || 0), bx + boardW * (isNarrow ? 0.34 : 0.36), by + boardH * 0.52);

    // 右侧红队色条与比分
    drawRoundedRect(ctx, bx + boardW - 8, by + 5, 4, boardH - 10, 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();

    ctx.font = isNarrow ? '700 10.5px "Segoe UI", "Microsoft YaHei", sans-serif' : '700 12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'right';
    ctx.fillText(isNarrow ? '红' : '红队', bx + boardW - (isNarrow ? 12 : 16), by + boardH * 0.5);

    ctx.font = isNarrow ? '800 18px "Consolas", "Segoe UI", monospace' : '800 22px "Consolas", "Segoe UI", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(String(score.red || 0), bx + boardW * (isNarrow ? 0.66 : 0.64), by + boardH * 0.52);

    // 中央时间区
    var midX = bx + boardW * 0.5;
    var clockW = isNarrow ? 56 : 76;
    drawRoundedRect(ctx, midX - clockW * 0.5, by + 5, clockW, boardH - 10, 6);
    ctx.fillStyle = isOvertime ? 'rgba(120, 53, 15, 0.70)' : 'rgba(30, 41, 59, 0.85)';
    ctx.fill();

    ctx.textAlign = 'center';
    if (isOvertime) {
      ctx.font = isNarrow ? '800 10.5px "Segoe UI", "Microsoft YaHei", sans-serif' : '800 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(isNarrow ? '加时' : '金球加时', midX, by + boardH * 0.52);
    } else {
      ctx.font = isNarrow ? '700 12.5px "Consolas", "Segoe UI", monospace' : '700 15px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = timeRemain <= 15 ? '#f87171' : '#f8fafc';
      ctx.fillText(formatClock(timeRemain), midX, by + boardH * 0.52);
    }

    // 顶部精简 4 键功能条：阵容/AI · 1PvsAI / 2P · 音效 · 重开
    var pillH = isNarrow ? 25 : 23;
    var pillY = by + boardH + (isNarrow ? 7 : 6);
    var gap = isNarrow ? 6 : 7;

    var items = isNarrow
      ? [
          { w: 66, action: 'openLobby', label: '阵容/AI', fill: 'rgba(11, 18, 32, 0.90)', stroke: 'rgba(250, 204, 21, 0.82)', lw: 1.3, color: '#fde047', bold: true },
          { w: 64, action: 'toggleMode', label: twoP ? '2P' : '1PvsAI', fill: twoP ? 'rgba(88, 28, 135, 0.78)' : 'rgba(11, 18, 32, 0.72)', stroke: twoP ? '#c084fc' : 'rgba(56, 189, 248, 0.45)', lw: 1.1, color: twoP ? '#f3e8ff' : '#bae6fd', bold: false },
          { w: 50, action: 'toggleMute', label: muted ? '静音' : '音效', fill: muted ? 'rgba(127, 29, 29, 0.68)' : 'rgba(11, 18, 32, 0.72)', stroke: muted ? '#f87171' : 'rgba(74, 222, 128, 0.45)', lw: 1.0, color: muted ? '#fecaca' : '#bbf7d0', bold: false },
          { w: 50, action: 'restart', label: '重开', fill: 'rgba(11, 18, 32, 0.72)', stroke: 'rgba(148, 163, 184, 0.38)', lw: 1.0, color: '#e2e8f0', bold: false }
        ]
      : [
          { w: isTouch ? 74 : 96, action: 'openLobby', label: isTouch ? '阵容/AI' : '阵容/AI [Tab]', fill: 'rgba(11, 18, 32, 0.90)', stroke: 'rgba(250, 204, 21, 0.82)', lw: 1.4, color: '#fde047', bold: true },
          { w: isTouch ? 68 : 78, action: 'toggleMode', label: isTouch ? (twoP ? '2P' : '1PvsAI') : (twoP ? 'P 2P' : 'P 1PvsAI'), fill: twoP ? 'rgba(88, 28, 135, 0.78)' : 'rgba(11, 18, 32, 0.72)', stroke: twoP ? '#c084fc' : 'rgba(56, 189, 248, 0.45)', lw: twoP ? 1.4 : 1.0, color: twoP ? '#f3e8ff' : '#bae6fd', bold: false },
          { w: isTouch ? 56 : 64, action: 'toggleMute', label: isTouch ? (muted ? '静音' : '音效') : (muted ? 'M 静音' : 'M 音效'), fill: muted ? 'rgba(127, 29, 29, 0.68)' : 'rgba(11, 18, 32, 0.72)', stroke: muted ? '#f87171' : 'rgba(74, 222, 128, 0.45)', lw: 1.0, color: muted ? '#fecaca' : '#bbf7d0', bold: false },
          { w: isTouch ? 56 : 60, action: 'restart', label: isTouch ? '重开' : 'R 重开', fill: 'rgba(11, 18, 32, 0.72)', stroke: 'rgba(148, 163, 184, 0.38)', lw: 1.0, color: '#e2e8f0', bold: false }
        ];

    var rawTotalW = 0;
    for (var n = 0; n < items.length; n++) rawTotalW += items[n].w;
    rawTotalW += (items.length - 1) * gap;
    var maxAllowedW = Math.max(180, viewW - 16);
    var fitScale = rawTotalW > maxAllowedW ? (maxAllowedW / rawTotalW) : 1;
    var curGap = gap * fitScale;
    var totalW = rawTotalW * fitScale;
    var curX = Math.round((viewW - totalW) * 0.5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      var iw = Math.floor(it.w * fitScale);
      drawRoundedRect(ctx, curX, pillY, iw, pillH, 6);
      ctx.fillStyle = it.fill;
      ctx.fill();
      ctx.strokeStyle = it.stroke;
      ctx.lineWidth = it.lw;
      ctx.stroke();

      ctx.font = (it.bold ? '800 ' : '600 ') + (isNarrow ? '10.5px' : '11px') + ' "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = it.color;
      ctx.fillText(it.label, curX + iw * 0.5, pillY + pillH * 0.52);

      _hitBoxes.push({ x: curX, y: pillY, w: iw, h: pillH, action: it.action });
      curX += iw + curGap;
    }

    ctx.restore();
  }

  /**
   * 底部/技能状态提示条（兼容普通球员的 generic_sprint「冲刺加速」与全明星专属技）
   * 显示当前受控球员技能名称、冷却进度条与可用/生效高亮
   */
  function drawSkillBar(ctx, world, viewW, viewH) {
    if (!world) return;
    var hud = world.hudState || {};
    var ctrlPlayer = findPlayerById(world.players, world.controlledPlayerId);
    if (!ctrlPlayer) return;

    var sk = getPlayerSkillObject(ctrlPlayer);
    var isGenericSprint = isGenericSprintSkill(ctrlPlayer, hud);
    var hasSkill = hud.hasStarSkill === true || isGenericSprint || Boolean(sk);
    if (!hasSkill) return;

    var skillName = isGenericSprint
      ? '冲刺加速'
      : (hud.starSkillName || hud.starSkillLabel || (sk && (sk.name || sk.label)) || '专属技');
    var skillActive = Boolean(
      hud.starSkillActive !== undefined
        ? hud.starSkillActive
        : (hud.action2Active !== undefined ? hud.action2Active : ctrlPlayer._starSkillActive)
    );
    var skillCd = Math.max(
      0,
      hud.starSkillCooldown !== undefined
        ? hud.starSkillCooldown
        : (hud.action2Cooldown !== undefined ? hud.action2Cooldown : (ctrlPlayer._starSkillCooldown || 0))
    );
    var skillMaxCd = Math.max(
      0.01,
      hud.starSkillMaxCooldown !== undefined
        ? hud.starSkillMaxCooldown
        : (hud.action2MaxCooldown !== undefined
          ? hud.action2MaxCooldown
          : (ctrlPlayer._starSkillMaxCooldown || (isGenericSprint ? 5.5 : 6.0)))
    );

    var onCd = !skillActive && skillCd > 0.05;
    var readyRatio = onCd ? Math.max(0, Math.min(1, 1 - skillCd / skillMaxCd)) : 1;

    var isTouch = isTouchModeActive();
    var isNarrowPortrait = viewW < 520;
    var safeBottom = (FAS.Viewport && typeof FAS.Viewport.getSafeAreaBottom === 'function')
      ? FAS.Viewport.getSafeAreaBottom()
      : 0;

    var accentColor = skillActive
      ? '#fde047'
      : (isGenericSprint ? '#38bdf8' : '#c084fc');
    var readyBorder = skillActive
      ? 'rgba(250, 204, 21, 0.92)'
      : (onCd ? 'rgba(100, 116, 139, 0.45)' : (isGenericSprint ? 'rgba(56, 189, 248, 0.82)' : 'rgba(192, 132, 252, 0.82)'));
    var statusText = skillActive
      ? '生效中'
      : (onCd ? (skillCd.toFixed(1) + 's') : '就绪');
    var statusColor = skillActive
      ? '#fde047'
      : (onCd ? '#94a3b8' : '#4ade80');

    var barW, barH, bx, by;
    if (isNarrowPortrait) {
      // 手机窄竖屏：紧凑显示在顶部按钮栏正下方，彻底避开底部摇杆与技能圆钮
      barW = Math.min(184, viewW - 24);
      barH = 26;
      bx = Math.round((viewW - barW) * 0.5);
      by = 84;
    } else if (isTouch || viewW < 620) {
      // 触屏横屏：底部正中（位于左摇杆与右圆钮之间的安全区）
      barW = 186;
      barH = 34;
      bx = Math.round((viewW - barW) * 0.5);
      by = Math.round(viewH - Math.max(16, 12 + safeBottom) - barH);
    } else {
      // PC 宽屏：左下角清晰状态条（右侧避让小地图与主动圆钮）
      barW = 220;
      barH = 42;
      bx = 18;
      by = viewH - 18 - barH;
    }

    ctx.save();

    // 底座胶囊
    drawRoundedRect(ctx, bx, by, barW, barH, 9);
    ctx.fillStyle = skillActive
      ? 'rgba(30, 41, 59, 0.92)'
      : (onCd ? 'rgba(11, 18, 32, 0.78)' : 'rgba(15, 28, 48, 0.88)');
    ctx.fill();
    ctx.strokeStyle = readyBorder;
    ctx.lineWidth = onCd ? 1.1 : 1.6;
    ctx.stroke();

    // 左侧可用高亮竖条
    drawRoundedRect(ctx, bx + 4, by + 5, 3.5, barH - 10, 2);
    ctx.fillStyle = onCd ? 'rgba(100, 116, 139, 0.55)' : accentColor;
    ctx.fill();

    var innerX = bx + 13;
    var innerW = barW - 22;

    if (isNarrowPortrait) {
      // 紧凑单行 + 底部细进度条
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '800 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = onCd ? '#cbd5e1' : '#f8fafc';
      ctx.fillText(skillName, innerX, by + 10.5);

      ctx.textAlign = 'right';
      ctx.font = '700 10px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = statusColor;
      ctx.fillText(statusText, bx + barW - 9, by + 10.5);

      var pTrackY = by + barH - 6.5;
      drawRoundedRect(ctx, innerX, pTrackY, innerW, 3.5, 2);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fill();
      if (readyRatio > 0.01) {
        drawRoundedRect(ctx, innerX, pTrackY, Math.max(4, innerW * readyRatio), 3.5, 2);
        ctx.fillStyle = onCd ? '#64748b' : accentColor;
        ctx.fill();
      }
    } else {
      // 双行布局：上行（技能名 + 键位提示/状态） + 下行（CD 进度条）
      var topTextY = by + (barH >= 40 ? 14 : 12);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '800 ' + (barH >= 40 ? '12px' : '11px') + ' "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = onCd ? '#cbd5e1' : '#f8fafc';
      var titlePrefix = (!isTouch && barH >= 40) ? '[K] ' : '';
      ctx.fillText(titlePrefix + skillName, innerX, topTextY);

      ctx.textAlign = 'right';
      ctx.font = '700 ' + (barH >= 40 ? '11px' : '10.5px') + ' "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = statusColor;
      ctx.fillText(statusText, bx + barW - 9, topTextY);

      var trackH = barH >= 40 ? 6 : 5;
      var trackY = by + barH - trackH - (barH >= 40 ? 8 : 6);
      drawRoundedRect(ctx, innerX, trackY, innerW, trackH, 3);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.88)';
      ctx.fill();

      if (readyRatio > 0.01) {
        drawRoundedRect(ctx, innerX, trackY, Math.max(6, innerW * readyRatio), trackH, 3);
        ctx.fillStyle = onCd ? '#64748b' : accentColor;
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function readStatPair(stats, keys) {
    if (!stats || typeof stats !== 'object') return { blue: 0, red: 0 };
    var b = stats.blue || {};
    var r = stats.red || {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (typeof b[k] === 'number' || typeof r[k] === 'number') {
        return {
          blue: typeof b[k] === 'number' ? b[k] : 0,
          red: typeof r[k] === 'number' ? r[k] : 0
        };
      }
    }
    return { blue: 0, red: 0 };
  }

  /**
   * 中央赛事横幅（仅在 KICKOFF / GOAL_CELEBRATION / SET_PIECE / FULLTIME 弹出）
   */
  function drawCenterBanner(ctx, world, viewW, viewH, time) {
    if (!world) return;
    var match = world.match || {};
    var phase = match.phase || world.phase;
    var isOtBanner = phase === 'PLAYING' && match.isOvertime && Boolean(match.bannerText);

    if (
      phase !== 'KICKOFF' &&
      phase !== 'GOAL_CELEBRATION' &&
      phase !== 'SET_PIECE' &&
      phase !== 'FULLTIME' &&
      !isOtBanner
    ) {
      return;
    }

    var score = world.score || { blue: 0, red: 0 };
    var cx = viewW * 0.5;
    var cy = viewH * 0.38;

    ctx.save();

    if (isOtBanner) {
      var ow = 240;
      var oh = 64;
      drawRoundedRect(ctx, cx - ow * 0.5, cy - oh * 0.5, ow, oh, 12);
      ctx.fillStyle = 'rgba(120, 53, 15, 0.86)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 22px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(match.bannerText, cx, cy - 10);

      if (match.bannerSubtext) {
        ctx.font = '600 12px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(match.bannerSubtext, cx, cy + 16);
      }
    } else if (phase === 'KICKOFF') {
      var timer = typeof match.phaseTimer === 'number'
        ? match.phaseTimer
        : (typeof world.phaseTimer === 'number' ? world.phaseTimer : 1.4);
      var countNum = Math.ceil(timer);
      var text = match.bannerText || (countNum > 0 ? String(countNum) : '开球!');
      var subText = match.bannerSubtext || '4v4 开球准备';

      var bw = 220;
      var bh = 74;
      drawRoundedRect(ctx, cx - bw * 0.5, cy - bh * 0.5, bw, bh, 14);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 30px "Consolas", "Segoe UI", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(text, cx, cy - 8);

      ctx.font = '600 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(subText, cx, cy + 20);
    } else if (phase === 'GOAL_CELEBRATION') {
      var goalTeam = match.lastScorerTeam || match.lastGoalTeam || (world.lastGoal && world.lastGoal.team) || 'blue';
      var scorer = match.lastScorerName || (world.lastGoal && world.lastGoal.scorerName) || (goalTeam === 'blue' ? '蓝队球员' : '红队球员');
      var isBlue = goalTeam === 'blue';
      var pulse = 1 + Math.sin((time || 0) * 10) * 0.03;

      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);

      var gw = 340;
      var gh = 104;
      var grad = ctx.createLinearGradient(-gw * 0.5, 0, gw * 0.5, 0);
      if (isBlue) {
        grad.addColorStop(0, 'rgba(30, 58, 138, 0.90)');
        grad.addColorStop(0.5, 'rgba(37, 99, 235, 0.94)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.90)');
      } else {
        grad.addColorStop(0, 'rgba(127, 29, 29, 0.90)');
        grad.addColorStop(0.5, 'rgba(220, 38, 38, 0.94)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.90)');
      }

      drawRoundedRect(ctx, -gw * 0.5, -gh * 0.5, gw, gh, 16);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 34px "Segoe UI", Impact, Arial, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(match.bannerText || 'GOAL!', 0, -18);

      ctx.font = '700 14px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffffff';
      var subLine = match.bannerSubtext
        ? (match.bannerSubtext + '  |  ' + (score.blue || 0) + ' : ' + (score.red || 0))
        : (scorer + '  破门得分  |  ' + (score.blue || 0) + ' : ' + (score.red || 0));
      ctx.fillText(subLine, 0, 22);
    } else if (phase === 'SET_PIECE') {
      var spText = match.bannerText
        ? (match.bannerSubtext ? match.bannerSubtext + ' · ' + match.bannerText : match.bannerText)
        : null;
      if (!spText) {
        var spType = match.setPieceType || (world.setPiece && world.setPiece.type) || 'THROW_IN';
        var spTeam = match.setPieceTeam || (world.setPiece && world.setPiece.team) || 'blue';
        var typeMap = {
          THROW_IN: '界外球',
          CORNER: '角球',
          GOAL_KICK: '球门球',
          FREE_KICK: '任意球'
        };
        spText = (spTeam === 'red' ? '红队' : '蓝队') + ' · ' + (typeMap[spType] || '定位球');
      }
      var accent = (match.bannerSubtext && match.bannerSubtext.indexOf('红') >= 0) ? '#f87171' : '#38bdf8';

      var sw = 216;
      var sh = 42;
      var sy = 122;
      drawRoundedRect(ctx, cx - sw * 0.5, sy - sh * 0.5, sw, sh, 10);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.80)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 14px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(spText, cx, sy + 1);
    } else if (phase === 'FULLTIME') {
      var blueS = score.blue || 0;
      var redS = score.red || 0;
      var winner = match.winner || (blueS > redS ? 'blue' : (redS > blueS ? 'red' : 'draw'));
      var title = winner === 'blue' ? '蓝队获胜!' : (winner === 'red' ? '红队获胜!' : '平局收场');
      var titleColor = winner === 'blue' ? '#60a5fa' : (winner === 'red' ? '#f87171' : '#fde047');
      var hasStats = Boolean(world.stats && typeof world.stats === 'object');

      var fw = 340;
      var fh = hasStats ? 236 : 162;
      var fcy = viewH * 0.46;
      var topY = fcy - fh * 0.5;

      drawRoundedRect(ctx, cx - fw * 0.5, topY, fw, fh, 16);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(match.bannerText || 'FULL TIME · 终场哨响', cx, topY + 24);

      ctx.font = '800 28px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = titleColor;
      ctx.fillText(title, cx, topY + 56);

      ctx.font = '800 26px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(blueS + '  :  ' + redS, cx, topY + 90);

      if (hasStats) {
        var shots = readStatPair(world.stats, ['shots', 'shot']);
        var passes = readStatPair(world.stats, ['passes', 'pass']);
        var steals = readStatPair(world.stats, ['steals', 'tackles', 'steal', 'tackle']);

        var rows = [
          { label: '射门', blue: shots.blue, red: shots.red },
          { label: '传球', blue: passes.blue, red: passes.red },
          { label: '抢断', blue: steals.blue, red: steals.red }
        ];

        var statsTop = topY + 116;
        drawRoundedRect(ctx, cx - 128, statsTop, 256, 66, 8);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();

        for (var r = 0; r < rows.length; r++) {
          var ry = statsTop + 14 + r * 19;
          ctx.font = '700 12px "Consolas", "Segoe UI", monospace';
          ctx.fillStyle = '#93c5fd';
          ctx.textAlign = 'left';
          ctx.fillText(String(rows[r].blue), cx - 102, ry);

          ctx.font = '600 11px "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx.fillStyle = '#cbd5e1';
          ctx.textAlign = 'center';
          ctx.fillText(rows[r].label, cx, ry);

          ctx.font = '700 12px "Consolas", "Segoe UI", monospace';
          ctx.fillStyle = '#fca5a5';
          ctx.textAlign = 'right';
          ctx.fillText(String(rows[r].red), cx + 102, ry);
        }
      }

      var btnW = 166;
      var btnH = 30;
      var btnX = cx - btnW * 0.5;
      var btnY = topY + fh - 44;
      drawRoundedRect(ctx, btnX, btnY, btnW, btnH, 8);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '800 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('按 R 再来一局', cx, btnY + btnH * 0.52);

      _hitBoxes.push({ x: btnX, y: btnY, w: btnW, h: btnH, action: 'restart' });
    }

    ctx.restore();
  }

  function drawPortraitHint(ctx, viewW, viewH) {
    var isVirt = Boolean(FAS.Viewport && typeof FAS.Viewport.isVirtualLandscape === 'function' && FAS.Viewport.isVirtualLandscape());
    var isPortrait = viewH > viewW && !isVirt;

    if (!isPortrait) {
      _wasPortraitHint = false;
      _portraitHintStartMs = 0;
      return;
    }

    var now = Date.now();
    if (!_wasPortraitHint) {
      _wasPortraitHint = true;
      _portraitHintStartMs = now;
    }

    var elapsed = (now - _portraitHintStartMs) * 0.001;
    if (elapsed >= 5.0) return;

    var alpha = elapsed > 4.0 ? Math.max(0, 1 - (elapsed - 4.0)) : 1;
    var text = '建议点右上角「横屏」游玩，视野更爽';

    ctx.save();
    ctx.globalAlpha = alpha * 0.88;
    ctx.font = '600 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    var tw = ctx.measureText(text).width;
    var pw = tw + 20;
    var ph = 22;
    var px = Math.round((viewW - pw) * 0.5);
    var py = viewW < 620 ? 186 : 94;

    drawRoundedRect(ctx, px, py, pw, ph, 11);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(text, px + pw * 0.5, py + ph * 0.52);
    ctx.restore();
  }

  function init(canvas) {
    ensureBindings(canvas);
  }

  function draw(ctx, world, viewW, viewH, time) {
    if (!ctx || !viewW || !viewH) return;
    if (ctx.canvas) {
      ensureBindings(ctx.canvas);
    }

    _hitBoxes.length = 0;
    drawScoreboard(ctx, world, viewW, viewH);
    drawSkillBar(ctx, world, viewW, viewH);
    drawPortraitHint(ctx, viewW, viewH);
    drawCenterBanner(ctx, world, viewW, viewH, time);
  }

  FAS.HUD = {
    init: init,
    draw: draw
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
