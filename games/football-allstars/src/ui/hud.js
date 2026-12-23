(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var DIFF_ITEMS = [
    { key: 'easy',   label: '1 简单', shortLabel: '简单', color: '#4ade80' },
    { key: 'normal', label: '2 标准', shortLabel: '标准', color: '#38bdf8' },
    { key: 'legend', label: '3 传奇', shortLabel: '传奇', color: '#f97316' }
  ];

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

  function resolveDifficultyInfo(diffKey) {
    for (var i = 0; i < DIFF_ITEMS.length; i++) {
      if (DIFF_ITEMS[i].key === diffKey) return DIFF_ITEMS[i];
    }
    return DIFF_ITEMS[1];
  }

  function isSoundMuted() {
    if (!FAS.Sound) return false;
    if (typeof FAS.Sound.isMuted === 'function') return Boolean(FAS.Sound.isMuted());
    return Boolean(FAS.Sound.muted);
  }

  function handleKeyDown(e) {
    if (!e || e.repeat) return;
    if (isLobbyOpen()) return;
    var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    var key = e.key;
    if (key === '1') {
      if (FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
        FAS.Engine.setDifficulty('easy');
      }
    } else if (key === '2') {
      if (FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
        FAS.Engine.setDifficulty('normal');
      }
    } else if (key === '3') {
      if (FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
        FAS.Engine.setDifficulty('legend');
      }
    } else if (key === 'r' || key === 'R') {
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
    var rect = _boundCanvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;

    for (var i = 0; i < _hitBoxes.length; i++) {
      var box = _hitBoxes[i];
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        if (box.action === 'openLobby' && FAS.StarSelect && typeof FAS.StarSelect.toggle === 'function') {
          FAS.StarSelect.toggle();
        } else if (box.action === 'difficulty' && FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
          FAS.Engine.setDifficulty(box.value);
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

  /**
   * 顶部居中竞技比分牌 + 右侧“阵容/玩法 [Tab]”可点击入口 + 难度/模式/静音/重开快捷条
   * 全程零模糊阴影 API
   */
  function drawScoreboard(ctx, world, viewW) {
    var score = (world && world.score) || { blue: 0, red: 0 };
    var match = (world && world.match) || {};
    var phase = match.phase || (world && world.phase) || 'PLAYING';
    var isOvertime = Boolean(match.isOvertime || (world && world.isOvertime) || phase === 'OVERTIME');

    // 优先读取 match.timeLeftSec，兼容 match.timeRemaining
    var timeRemain = (typeof match.timeLeftSec === 'number' && isFinite(match.timeLeftSec))
      ? match.timeLeftSec
      : ((typeof match.timeRemaining === 'number' && isFinite(match.timeRemaining))
        ? match.timeRemaining
        : ((world && typeof world.timeLeftSec === 'number' && isFinite(world.timeLeftSec))
          ? world.timeLeftSec
          : ((world && typeof world.timeRemaining === 'number' && isFinite(world.timeRemaining))
            ? world.timeRemaining
            : 180)));

    var boardW = Math.min(340, Math.max(256, viewW * 0.34));
    var boardH = 46;
    var bx = Math.round((viewW - boardW) * 0.5);
    var by = 12;

    var currentDiff = (world && world.aiDifficulty) || 'normal';
    var diffInfo = resolveDifficultyInfo(currentDiff);
    var twoP = isTwoPlayerMode(world);
    var muted = isSoundMuted();

    ctx.save();

    // 主比分牌深色胶囊底座
    drawRoundedRect(ctx, bx, by, boardW, boardH, 10);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.84)';
    ctx.fill();
    ctx.strokeStyle = isOvertime ? 'rgba(250, 204, 21, 0.82)' : 'rgba(148, 163, 184, 0.40)';
    ctx.lineWidth = isOvertime ? 1.8 : 1.2;
    ctx.stroke();

    // 左侧蓝队色条与比分
    drawRoundedRect(ctx, bx + 4, by + 6, 5, boardH - 12, 2.5);
    ctx.fillStyle = '#3b82f6';
    ctx.fill();

    ctx.font = '700 12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#93c5fd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('蓝队', bx + 16, by + boardH * 0.5);

    ctx.font = '800 22px "Consolas", "Segoe UI", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(score.blue || 0), bx + boardW * 0.36, by + boardH * 0.52);

    // 右侧红队色条与比分
    drawRoundedRect(ctx, bx + boardW - 9, by + 6, 5, boardH - 12, 2.5);
    ctx.fillStyle = '#ef4444';
    ctx.fill();

    ctx.font = '700 12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'right';
    ctx.fillText('红队', bx + boardW - 16, by + boardH * 0.5);

    ctx.font = '800 22px "Consolas", "Segoe UI", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(String(score.red || 0), bx + boardW * 0.64, by + boardH * 0.52);

    // 中央时间区
    var midX = bx + boardW * 0.5;
    var clockW = 76;
    drawRoundedRect(ctx, midX - clockW * 0.5, by + 6, clockW, boardH - 12, 6);
    ctx.fillStyle = isOvertime ? 'rgba(120, 53, 15, 0.70)' : 'rgba(30, 41, 59, 0.85)';
    ctx.fill();

    ctx.textAlign = 'center';
    if (isOvertime) {
      ctx.font = '800 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('金球加时', midX, by + boardH * 0.52);
    } else {
      ctx.font = '700 15px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = timeRemain <= 15 ? '#f87171' : '#f8fafc';
      ctx.fillText(formatClock(timeRemain), midX, by + boardH * 0.52);
    }

    var isNarrow = viewW < 600;

    if (!isNarrow) {
      // 比分牌右侧：“阵容/玩法 [Tab]”可点击入口（实时同步当前模式与难度状态）
      var lobbyW = 132;
      var lobbyH = boardH;
      var lobbyX = bx + boardW + 10;
      var lobbyY = by;
      if (lobbyX + lobbyW > viewW - 8) {
        lobbyX = Math.max(8, bx - lobbyW - 10);
      }

      var presetTag = twoP
        ? '2P对打'
        : ((world && world.matchPreset === 'dream_vs') ? '梦幻对决' : '1PvsAI');

      drawRoundedRect(ctx, lobbyX, lobbyY, lobbyW, lobbyH, 10);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 左侧金点装饰
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(lobbyX + 12, lobbyY + 15, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('阵容/玩法 [Tab]', lobbyX + 20, lobbyY + 15);

      // 第二行：实时同步模式与难度标签
      ctx.font = '600 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = twoP ? '#e9d5ff' : '#bae6fd';
      ctx.fillText(presetTag + ' · ', lobbyX + 12, lobbyY + 32);

      var prefixW = ctx.measureText(presetTag + ' · ').width;
      ctx.fillStyle = diffInfo.color;
      ctx.fillText(diffInfo.shortLabel, lobbyX + 12 + prefixW, lobbyY + 32);

      _hitBoxes.push({ x: lobbyX, y: lobbyY, w: lobbyW, h: lobbyH, action: 'openLobby' });
    }

    // 底部紧凑胶囊条：窄屏时将“阵容”按钮并入第二行居中，避免与比分牌重叠
    var pillH = isNarrow ? 22 : 21;
    var pillY = by + boardH + 6;
    var lobbyPillW = isNarrow ? 46 : 0;
    var pillW = isNarrow ? 38 : 50;
    var modeW = isNarrow ? 58 : 74;
    var muteW = isNarrow ? 42 : 60;
    var restartW = isNarrow ? 42 : 50;
    var gap = isNarrow ? 4 : 5;
    var pillCount = DIFF_ITEMS.length + 3 + (isNarrow ? 1 : 0);
    var totalStripW =
      lobbyPillW + DIFF_ITEMS.length * pillW + modeW + muteW + restartW + (pillCount - 1) * gap;
    var curX = Math.round((viewW - totalStripW) * 0.5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isNarrow) {
      drawRoundedRect(ctx, curX, pillY, lobbyPillW, pillH, 5);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.90)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.82)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.font = '800 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText('阵容', curX + lobbyPillW * 0.5, pillY + pillH * 0.52);

      _hitBoxes.push({ x: curX, y: pillY, w: lobbyPillW, h: pillH, action: 'openLobby' });
      curX += lobbyPillW + gap;
    }

    ctx.font = '600 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    for (var i = 0; i < DIFF_ITEMS.length; i++) {
      var item = DIFF_ITEMS[i];
      var active = currentDiff === item.key;

      drawRoundedRect(ctx, curX, pillY, pillW, pillH, 5);
      ctx.fillStyle = active ? 'rgba(30, 41, 59, 0.92)' : 'rgba(11, 18, 32, 0.62)';
      ctx.fill();
      ctx.strokeStyle = active ? item.color : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = active ? 1.4 : 1;
      ctx.stroke();

      ctx.fillStyle = active ? item.color : '#94a3b8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isNarrow ? item.shortLabel : item.label, curX + pillW * 0.5, pillY + pillH * 0.52);

      _hitBoxes.push({ x: curX, y: pillY, w: pillW, h: pillH, action: 'difficulty', value: item.key });
      curX += pillW + gap;
    }

    // 模式切换开关（P 键或点击）
    drawRoundedRect(ctx, curX, pillY, modeW, pillH, 5);
    ctx.fillStyle = twoP ? 'rgba(88, 28, 135, 0.78)' : 'rgba(11, 18, 32, 0.68)';
    ctx.fill();
    ctx.strokeStyle = twoP ? '#c084fc' : 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = twoP ? 1.4 : 1;
    ctx.stroke();
    ctx.fillStyle = twoP ? '#f3e8ff' : '#bae6fd';
    ctx.fillText(
      isNarrow ? (twoP ? '2P对打' : '1PvsAI') : (twoP ? 'P 2P对打' : 'P 1PvsAI'),
      curX + modeW * 0.5,
      pillY + pillH * 0.52
    );
    _hitBoxes.push({ x: curX, y: pillY, w: modeW, h: pillH, action: 'toggleMode' });
    curX += modeW + gap;

    // 音效静音开关（M 键或点击）
    drawRoundedRect(ctx, curX, pillY, muteW, pillH, 5);
    ctx.fillStyle = muted ? 'rgba(127, 29, 29, 0.68)' : 'rgba(11, 18, 32, 0.68)';
    ctx.fill();
    ctx.strokeStyle = muted ? '#f87171' : 'rgba(74, 222, 128, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = muted ? '#fecaca' : '#bbf7d0';
    ctx.fillText(
      isNarrow ? (muted ? '静音' : '音效') : (muted ? 'M 静音' : 'M 音效'),
      curX + muteW * 0.5,
      pillY + pillH * 0.52
    );
    _hitBoxes.push({ x: curX, y: pillY, w: muteW, h: pillH, action: 'toggleMute' });
    curX += muteW + gap;

    // 重开快捷按钮
    drawRoundedRect(ctx, curX, pillY, restartW, pillH, 5);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(isNarrow ? '重开' : 'R 重开', curX + restartW * 0.5, pillY + pillH * 0.52);
    _hitBoxes.push({ x: curX, y: pillY, w: restartW, h: pillH, action: 'restart' });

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
      var subText = match.bannerSubtext || '4v4 全明星开球准备';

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
      var sy = 108;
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

      // 简洁赛后数据对比（存在 world.stats 时显示）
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

      // 高亮“按 R 再来一局”按钮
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

  function init(canvas) {
    ensureBindings(canvas);
  }

  function draw(ctx, world, viewW, viewH, time) {
    if (!ctx || !viewW || !viewH) return;
    if (ctx.canvas) {
      ensureBindings(ctx.canvas);
    }

    _hitBoxes.length = 0;
    drawScoreboard(ctx, world, viewW);
    drawCenterBanner(ctx, world, viewW, viewH, time);
  }

  FAS.HUD = {
    init: init,
    draw: draw
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
