(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};
  var Cfg = NP.Config;
  var Art = NP.Art;
  var AudioMod = NP.Audio;
  var Engine = NP.Engine;

  function createDefaultRecords() {
    return {
      unlockedLevel: 1,
      levels: {},
      bestMaxCombo: 0,
      grandCleared: false,
      totalClears: 0
    };
  }

  function formatSec(sec) {
    var val = Math.max(0, Number(sec) || 0);
    return val.toFixed(1) + 's';
  }

  function renderStarString(stars) {
    var s = Math.max(0, Math.min(3, stars || 0));
    var out = '';
    for (var i = 0; i < 3; i++) {
      out += i < s ? '★' : '☆';
    }
    return out;
  }

  function getGrandTitle(totalStars, maxCombo) {
    if (totalStars >= 21) return '👑 满星狂风拼神';
    if (totalStars >= 18) return '⚡ 极速气流大师';
    if (maxCombo >= 12) return '🔥 无影连击圣手';
    return '🐸 奶蛙急急拼全通王';
  }

  function PuzzleApp() {
    this.dom = this._collectDom();
    this.records = this._loadRecords();
    this.selectedLevelId = this._pickInitialLevelId();
    this.activeState = 'menu'; // 'menu' | 'playing' | 'paused' | 'celebrating' | 'clear' | 'fail' | 'grand'
    this.lastClearStats = null;
    this.lastRankRes = null;

    this.engine = new Engine(this.dom.canvas, {
      onHudUpdate: this._onHudUpdate.bind(this),
      onClearStart: this._onClearStart.bind(this),
      onClearComplete: this._onClearComplete.bind(this),
      onTimeUp: this._onTimeUp.bind(this)
    });

    this.rafId = 0;
    this.lastRafTs = 0;
    this.frameAccum = 0;
    this.isHidden = false;
    this.spacePeeking = false;

    this._bindUI();
    this._bindLifecycle();
    this._syncMuteButtons();
    this._renderLevelSelector();
    this._syncMenuSummary();
    this._syncUidUI();
    this._resizeCanvas();

    // 全屏动态开局预览：加载当前选中关卡进行半拼 + 碎片实时飘移演示
    this._enterMenuDemo(this.selectedLevelId);
    this._startLoop();
  }

  PuzzleApp.prototype._collectDom = function () {
    var byId = function (id) { return document.getElementById(id); };
    return {
      app: byId('app'),
      stageWrap: byId('stageWrap'),
      canvas: byId('gameCanvas'),

      // 顶部 HUD
      btnBackMenu: byId('btnBackMenu'),
      hudLevelCode: byId('hudLevelCode'),
      hudLevelName: byId('hudLevelName'),
      hudDriftTag: byId('hudDriftTag'),
      hudProgress: byId('hudProgress'),
      hudTimerPill: byId('hudTimerPill'),
      hudTimerVal: byId('hudTimerVal'),
      hudTimerBar: byId('hudTimerBar'),
      hudSlowBadge: byId('hudSlowBadge'),
      hudComboPill: byId('hudComboPill'),
      hudComboVal: byId('hudComboVal'),
      btnPeek: byId('btnPeek'),
      hudPeekCount: byId('hudPeekCount'),
      btnRestart: byId('btnRestart'),
      btnMute: byId('btnMute'),
      btnPause: byId('btnPause'),

      // 开局封面 #startModal
      startModal: byId('startModal'),
      btnOpenBoard: byId('btnOpenBoard'),
      btnOpenGuide: byId('btnOpenGuide'),
      btnStartMute: byId('btnStartMute'),
      recClearedVal: byId('recClearedVal'),
      recStarsVal: byId('recStarsVal'),
      recScoreVal: byId('recScoreVal'),
      recComboVal: byId('recComboVal'),
      levelGrid: byId('levelGrid'),
      selectedLevelDesc: byId('selectedLevelDesc'),
      btnStartGame: byId('btnStartGame'),
      startBtnLabel: byId('startBtnLabel'),

      // 玩法说明
      guideModal: byId('guideModal'),
      btnCloseGuide: byId('btnCloseGuide'),

      // 暂停弹窗
      pauseModal: byId('pauseModal'),
      pauseLevelInfo: byId('pauseLevelInfo'),
      btnResume: byId('btnResume'),
      btnPauseRestart: byId('btnPauseRestart'),
      btnPauseMenu: byId('btnPauseMenu'),

      // 单关结算弹窗
      clearModal: byId('clearModal'),
      clearNewBadge: byId('clearNewBadge'),
      clearArtPreview: byId('clearArtPreview'),
      clearStarsRow: byId('clearStarsRow'),
      clearTitle: byId('clearTitle'),
      clearSub: byId('clearSub'),
      clearTimeVal: byId('clearTimeVal'),
      clearRemainVal: byId('clearRemainVal'),
      clearComboVal: byId('clearComboVal'),
      clearScoreVal: byId('clearScoreVal'),
      clearTotalScoreVal: byId('clearTotalScoreVal'),
      clearRankVal: byId('clearRankVal'),
      clearUidVal: byId('clearUidVal'),
      btnNextLevel: byId('btnNextLevel'),
      btnClearReplay: byId('btnClearReplay'),
      btnClearMenu: byId('btnClearMenu'),
      btnClearBoard: byId('btnClearBoard'),

      // 超时失败弹窗
      failModal: byId('failModal'),
      failTitle: byId('failTitle'),
      failSub: byId('failSub'),
      failProgressVal: byId('failProgressVal'),
      failComboVal: byId('failComboVal'),
      btnFailRetry: byId('btnFailRetry'),
      btnFailMenu: byId('btnFailMenu'),

      // 第 7 关全通炫耀战报弹窗
      grandModal: byId('grandModal'),
      grandTitleBadge: byId('grandTitleBadge'),
      grandLv7Stars: byId('grandLv7Stars'),
      grandLv7Sub: byId('grandLv7Sub'),
      grandTotalStars: byId('grandTotalStars'),
      grandTotalScore: byId('grandTotalScore'),
      grandTotalTime: byId('grandTotalTime'),
      grandBestCombo: byId('grandBestCombo'),
      grandRankVal: byId('grandRankVal'),
      grandUidVal: byId('grandUidVal'),
      grandLevelList: byId('grandLevelList'),
      btnCopyReport: byId('btnCopyReport'),
      btnGrandBoard: byId('btnGrandBoard'),
      btnGrandMenu: byId('btnGrandMenu')
    };
  };

  /* ==================== 本地独立存档 & 汇总统计 ==================== */
  PuzzleApp.prototype._loadRecords = function () {
    var def = createDefaultRecords();
    try {
      var raw = global.localStorage && global.localStorage.getItem(Cfg.STORAGE_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      def.unlockedLevel = Math.max(1, Math.min(Cfg.LEVELS.length, Number(parsed.unlockedLevel) || 1));
      def.levels = (parsed.levels && typeof parsed.levels === 'object') ? parsed.levels : {};
      def.bestMaxCombo = Math.max(0, Number(parsed.bestMaxCombo) || 0);
      def.grandCleared = !!parsed.grandCleared;
      def.totalClears = Math.max(0, Number(parsed.totalClears) || 0);
      return def;
    } catch (e) {
      return def;
    }
  };

  PuzzleApp.prototype._saveRecords = function () {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(Cfg.STORAGE_KEY, JSON.stringify(this.records));
      }
    } catch (e) {}
  };

  PuzzleApp.prototype._computeSummary = function () {
    var clearedCount = 0;
    var totalStars = 0;
    var totalScore = 0;
    var totalBestTime = 0;
    var bestMaxCombo = this.records.bestMaxCombo || 0;

    for (var i = 0; i < Cfg.LEVELS.length; i++) {
      var lv = Cfg.LEVELS[i];
      var rec = this.records.levels[String(lv.id)];
      if (rec && rec.cleared) {
        clearedCount++;
        totalStars += (rec.bestStars || 0);
        totalScore += (rec.bestScore || 0);
        totalBestTime += (rec.bestTimeSec || 0);
        if ((rec.bestCombo || 0) > bestMaxCombo) {
          bestMaxCombo = rec.bestCombo;
        }
      }
    }
    return {
      clearedCount: clearedCount,
      totalLevels: Cfg.LEVELS.length,
      totalStars: totalStars,
      maxStars: Cfg.LEVELS.length * 3,
      totalScore: totalScore,
      totalBestTime: totalBestTime,
      bestMaxCombo: bestMaxCombo
    };
  };

  PuzzleApp.prototype._pickInitialLevelId = function () {
    for (var i = 0; i < Cfg.LEVELS.length; i++) {
      var lv = Cfg.LEVELS[i];
      var rec = this.records.levels[String(lv.id)];
      if (!rec || !rec.cleared) return lv.id;
    }
    return 1;
  };

  PuzzleApp.prototype._syncUidUI = function () {
    var uid = '------------';
    if (global.PlayroomStore && typeof global.PlayroomStore.getUid === 'function') {
      uid = global.PlayroomStore.getUid() || uid;
    }
    if (this.dom.clearUidVal) this.dom.clearUidVal.textContent = uid;
    if (this.dom.grandUidVal) this.dom.grandUidVal.textContent = uid;
  };

  /* ==================== 响应式画布 & 60 FPS 限帧循环 ==================== */
  PuzzleApp.prototype._getCappedDpr = function () {
    var raw = global.devicePixelRatio || 1;
    var isMobile = (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
      global.innerWidth <= 900;
    var cap = isMobile ? 1.5 : 2;
    return Math.min(cap, Math.max(1, raw));
  };

  PuzzleApp.prototype._resizeCanvas = function () {
    if (!this.dom.stageWrap) return;
    var rect = this.dom.stageWrap.getBoundingClientRect();
    var w = Math.max(300, Math.round(rect.width || global.innerWidth));
    var h = Math.max(260, Math.round(rect.height || global.innerHeight));
    this.engine.resize(w, h, this._getCappedDpr());
  };

  PuzzleApp.prototype._startLoop = function () {
    var self = this;
    var MIN_STEP_MS = 1000 / 60 - 0.5;

    function tick(ts) {
      self.rafId = global.requestAnimationFrame(tick);
      if (self.isHidden) return;

      if (!self.lastRafTs) {
        self.lastRafTs = ts;
        self.engine.render();
        return;
      }

      var deltaMs = ts - self.lastRafTs;
      if (deltaMs < MIN_STEP_MS) return;

      self.lastRafTs = ts;
      var dt = Math.min(0.05, deltaMs / 1000);
      self.engine.update(dt);
      self.engine.render();
    }

    this.rafId = global.requestAnimationFrame(tick);
  };

  /* ==================== 界面切换与 7 关选关 ==================== */
  PuzzleApp.prototype._syncModals = function () {
    var st = this.activeState;
    var isMenu = (st === 'menu');

    this.dom.app.classList.toggle('is-menu', isMenu);
    this.dom.startModal.classList.toggle('hidden', !isMenu);
    this.dom.pauseModal.classList.toggle('hidden', st !== 'paused');
    this.dom.clearModal.classList.toggle('hidden', st !== 'clear');
    this.dom.failModal.classList.toggle('hidden', st !== 'fail');
    this.dom.grandModal.classList.toggle('hidden', st !== 'grand');

    if (this.dom.btnPause) {
      this.dom.btnPause.textContent = st === 'paused' ? '▶' : '⏸';
    }

    // 切换 menu 与 playing 时顶部 HUD 显示/隐藏会改变 stageWrap 高度，下一帧立即校准画布尺寸
    var self = this;
    global.requestAnimationFrame(function () {
      self._resizeCanvas();
    });
  };

  PuzzleApp.prototype._syncMenuSummary = function () {
    var sum = this._computeSummary();
    if (this.dom.recClearedVal) this.dom.recClearedVal.textContent = sum.clearedCount + '/' + sum.totalLevels;
    if (this.dom.recStarsVal) this.dom.recStarsVal.textContent = '★ ' + sum.totalStars + '/' + sum.maxStars;
    if (this.dom.recScoreVal) this.dom.recScoreVal.textContent = String(sum.totalScore);
    if (this.dom.recComboVal) this.dom.recComboVal.textContent = '×' + sum.bestMaxCombo;
  };

  PuzzleApp.prototype._renderLevelSelector = function () {
    var grid = this.dom.levelGrid;
    if (!grid) return;
    grid.innerHTML = '';

    var self = this;
    for (var i = 0; i < Cfg.LEVELS.length; i++) {
      (function (lv) {
        var rec = self.records.levels[String(lv.id)];
        var cleared = !!(rec && rec.cleared);
        var stars = cleared ? (rec.bestStars || 1) : 0;
        var isSelected = (lv.id === self.selectedLevelId);
        var isRecommended = (!cleared && lv.id === self.records.unlockedLevel);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'level-chip' +
          (isSelected ? ' is-selected' : '') +
          (cleared ? ' is-cleared' : '') +
          (isRecommended ? ' is-next' : '');
        btn.setAttribute('data-level', String(lv.id));
        btn.innerHTML =
          '<span class="chip-thumb-wrap">' +
            '<canvas class="chip-thumb" width="128" height="96" aria-hidden="true"></canvas>' +
            '<span class="chip-grid-badge">' + lv.cols + '×' + lv.rows + '</span>' +
          '</span>' +
          '<span class="chip-top">' +
            '<span class="chip-code">' + lv.code + '</span>' +
            '<span class="chip-name">' + lv.name + '</span>' +
          '</span>' +
          '<span class="chip-stars' + (cleared ? ' has-stars' : '') + '">' +
            (cleared ? renderStarString(stars) : (isRecommended ? '推荐挑战' : lv.timeLimit + 's')) +
          '</span>';

        var thumbCanvas = btn.querySelector('.chip-thumb');
        if (thumbCanvas && Art && typeof Art.loadLevelArt === 'function') {
          Art.loadLevelArt(lv, function (artInfo) {
            if (!artInfo || !artInfo.canvas || !thumbCanvas) return;
            var tctx = thumbCanvas.getContext('2d');
            if (!tctx) return;
            tctx.imageSmoothingEnabled = true;
            tctx.imageSmoothingQuality = 'high';
            tctx.clearRect(0, 0, thumbCanvas.width, thumbCanvas.height);
            tctx.drawImage(
              artInfo.canvas,
              0, 0, artInfo.canvas.width, artInfo.canvas.height,
              0, 0, thumbCanvas.width, thumbCanvas.height
            );
          });
        }

        btn.addEventListener('click', function () {
          AudioMod.unlock();
          AudioMod.playUiClick();
          self.selectedLevelId = lv.id;
          self._renderLevelSelector();
          self._updateSelectedLevelBanner();
          if (self.activeState === 'menu') {
            self._enterMenuDemo(lv.id);
          }
        });

        grid.appendChild(btn);
      })(Cfg.LEVELS[i]);
    }

    this._updateSelectedLevelBanner();
  };

  PuzzleApp.prototype._updateSelectedLevelBanner = function () {
    var lv = Cfg.getLevel(this.selectedLevelId, false);
    var rec = this.records.levels[String(lv.id)];
    if (this.dom.selectedLevelDesc) {
      var bestTxt = (rec && rec.cleared)
        ? (' · 最佳 ' + formatSec(rec.bestTimeSec) + ' (' + renderStarString(rec.bestStars) + ')')
        : '';
      this.dom.selectedLevelDesc.textContent =
        lv.code + ' ' + lv.name + ' · ' + lv.cols + '×' + lv.rows + ' (' + lv.pieces + '块) · ' +
        lv.driftLabel + ' ' + lv.driftSpeed + 'px/s · 限时 ' + lv.timeLimit + 's' + bestTxt;
    }
    if (this.dom.startBtnLabel) {
      this.dom.startBtnLabel.textContent = '开始 ' + lv.code + ' · ' + lv.name + '！';
    }
  };

  PuzzleApp.prototype._enterMenuDemo = function (levelId) {
    AudioMod.stopLaugh();
    this.activeState = 'menu';
    this._syncModals();
    var lv = Cfg.getLevel(levelId || this.selectedLevelId, false);
    this.engine.loadLevel(lv, 'demo');
  };

  PuzzleApp.prototype.startLevel = function (levelId) {
    AudioMod.unlock();
    AudioMod.stopLaugh();
    var lv = Cfg.getLevel(levelId, false);
    this.selectedLevelId = lv.id;
    this.activeState = 'playing';
    this.lastClearStats = null;
    this.lastRankRes = null;
    this._syncModals();

    var self = this;
    // 确保 HUD 展开后的真实画布尺寸已生效再装载关卡碎片
    global.requestAnimationFrame(function () {
      self._resizeCanvas();
      self.engine.loadLevel(lv, 'playing');
    });
  };

  /* ==================== Engine 回调处理 ==================== */
  PuzzleApp.prototype._onHudUpdate = function (info) {
    if (!info || !info.levelCfg) return;
    var lv = info.levelCfg;

    if (this.dom.hudLevelCode) this.dom.hudLevelCode.textContent = lv.code;
    if (this.dom.hudLevelName) this.dom.hudLevelName.textContent = lv.name;
    if (this.dom.hudDriftTag) this.dom.hudDriftTag.textContent = lv.driftLabel;
    if (this.dom.hudProgress) this.dom.hudProgress.textContent = info.placedCount + ' / ' + info.totalCount;

    if (this.dom.hudTimerVal) {
      this.dom.hudTimerVal.textContent = formatSec(info.timeLeft);
    }
    if (this.dom.hudTimerBar) {
      var pct = Math.max(0, Math.min(100, (info.timeLeft / Math.max(1, info.timeLimit)) * 100));
      this.dom.hudTimerBar.style.width = pct.toFixed(1) + '%';
    }
    if (this.dom.hudTimerPill) {
      this.dom.hudTimerPill.classList.toggle('is-urgent', info.timeLeft <= 10 && info.mode === 'playing');
      this.dom.hudTimerPill.classList.toggle('is-slow', info.slowMoTimer > 0);
    }
    if (this.dom.hudSlowBadge) {
      if (info.slowMoTimer > 0) {
        this.dom.hudSlowBadge.classList.remove('hidden');
        this.dom.hudSlowBadge.textContent = '🍃 缓速 ' + info.slowMoTimer.toFixed(1) + 's';
      } else {
        this.dom.hudSlowBadge.classList.add('hidden');
      }
    }

    if (this.dom.hudComboPill && this.dom.hudComboVal) {
      var showCombo = info.combo >= 2;
      this.dom.hudComboPill.classList.toggle('hidden', !showCombo);
      if (showCombo) {
        this.dom.hudComboVal.textContent = '×' + info.combo;
      }
    }

    if (this.dom.btnPeek && this.dom.hudPeekCount) {
      this.dom.hudPeekCount.textContent = String(info.peeksLeft);
      this.dom.btnPeek.disabled = (!info.peekActive && info.peeksLeft <= 0) || info.mode !== 'playing';
      this.dom.btnPeek.classList.toggle('is-peeking', !!info.peekActive);
    }
  };

  PuzzleApp.prototype._onClearStart = function (stats) {
    this.activeState = 'celebrating';
    this.lastClearStats = stats;

    // 实时写入本地纪录并上报排行榜
    var key = String(stats.levelCfg.id);
    var prev = this.records.levels[key];
    var isNewRecord = !prev || !prev.cleared || stats.score > (prev.bestScore || 0);

    var merged = {
      cleared: true,
      bestStars: Math.max(prev ? (prev.bestStars || 0) : 0, stats.stars),
      bestScore: Math.max(prev ? (prev.bestScore || 0) : 0, stats.score),
      bestTimeSec: prev && prev.bestTimeSec > 0
        ? Math.min(prev.bestTimeSec, stats.clearTimeSec)
        : stats.clearTimeSec,
      bestRemainSec: Math.max(prev ? (prev.bestRemainSec || 0) : 0, stats.remainingSec),
      bestCombo: Math.max(prev ? (prev.bestCombo || 0) : 0, stats.maxCombo)
    };
    this.records.levels[key] = merged;
    this.records.totalClears = (this.records.totalClears || 0) + 1;
    if (stats.maxCombo > (this.records.bestMaxCombo || 0)) {
      this.records.bestMaxCombo = stats.maxCombo;
    }
    if (stats.levelCfg.id >= this.records.unlockedLevel && stats.levelCfg.id < Cfg.LEVELS.length) {
      this.records.unlockedLevel = stats.levelCfg.id + 1;
    }
    if (stats.levelCfg.id === Cfg.LEVELS.length) {
      this.records.grandCleared = true;
    }

    this._saveRecords();
    var summary = this._computeSummary();
    this._syncMenuSummary();
    this._renderLevelSelector();

    // 实时写入 PlayroomStore 排行榜（以累计最高总分衡量全 7 关实力）
    var rankRes = null;
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      rankRes = global.PlayroomStore.submitScore(Cfg.GAME_ID, summary.totalScore, {
        level: stats.levelCfg.id,
        levelScore: Math.max(0, Number(stats.score) || 0),
        clearedLevels: summary.clearedCount,
        totalStars: summary.totalStars,
        totalTimeSec: Number((summary.totalBestTime || 0).toFixed(1)),
        clearTimeSec: Number((stats.clearTimeSec || 0).toFixed(1)),
        maxCombo: summary.bestMaxCombo,
        allCleared: summary.clearedCount >= Cfg.LEVELS.length || stats.levelCfg.id === Cfg.LEVELS.length
      });
    }
    this.lastRankRes = rankRes;
    this.lastClearStats.isNewRecord = isNewRecord;
    this.lastClearStats.summary = summary;
  };

  PuzzleApp.prototype._onClearComplete = function (stats) {
    var st = this.lastClearStats || stats;
    var sum = st.summary || this._computeSummary();
    this._syncUidUI();

    // 通关第 7 关直接弹出全通炫耀战报！
    if (st.levelCfg.id === Cfg.LEVELS.length) {
      this._populateGrandClearModal(st, sum);
      this.activeState = 'grand';
      this._syncModals();
      return;
    }

    this._populateSingleClearModal(st, sum);
    this.activeState = 'clear';
    this._syncModals();
  };

  PuzzleApp.prototype._populateSingleClearModal = function (st, sum) {
    var lv = st.levelCfg;
    var nextLv = Cfg.getLevel(lv.id + 1, false);

    if (this.dom.clearNewBadge) {
      this.dom.clearNewBadge.classList.toggle('hidden', !st.isNewRecord);
    }
    if (this.dom.clearArtPreview && Art) {
      var cachedArt = Art.getCached(lv.id);
      if (cachedArt && cachedArt.canvas) {
        var pctx = this.dom.clearArtPreview.getContext('2d');
        if (pctx) {
          pctx.imageSmoothingEnabled = true;
          pctx.imageSmoothingQuality = 'high';
          pctx.clearRect(0, 0, this.dom.clearArtPreview.width, this.dom.clearArtPreview.height);
          pctx.drawImage(
            cachedArt.canvas,
            0, 0, cachedArt.canvas.width, cachedArt.canvas.height,
            0, 0, this.dom.clearArtPreview.width, this.dom.clearArtPreview.height
          );
        }
      }
    }
    if (this.dom.clearStarsRow) {
      this.dom.clearStarsRow.innerHTML = '';
      for (var i = 0; i < 3; i++) {
        var sp = document.createElement('span');
        sp.className = 'result-star' + (i < st.stars ? ' is-lit' : '');
        sp.style.setProperty('--si', String(i));
        sp.textContent = '★';
        this.dom.clearStarsRow.appendChild(sp);
      }
    }
    if (this.dom.clearTitle) {
      this.dom.clearTitle.textContent = lv.code + ' ' + lv.name + ' 通关！';
    }
    if (this.dom.clearSub) {
      var praise = st.stars === 3
        ? '眼疾手快！大笑奶蛙为你鼓掌到肚皮疼！'
        : (st.stars === 2 ? '手速很稳！再快一点就能拿下满星 ★★★！' : '极限压哨拼成！心脏都要跟着奶蛙一起笑啦！');
      if (this.lastRankRes && this.lastRankRes.isTop10) {
        praise = '🏆 冲进排行榜第 ' + this.lastRankRes.rank + ' 名！' + praise;
      }
      this.dom.clearSub.textContent = praise;
    }
    if (this.dom.clearTimeVal) this.dom.clearTimeVal.textContent = formatSec(st.clearTimeSec);
    if (this.dom.clearRemainVal) this.dom.clearRemainVal.textContent = '+' + formatSec(st.remainingSec);
    if (this.dom.clearComboVal) this.dom.clearComboVal.textContent = '×' + st.maxCombo;
    if (this.dom.clearScoreVal) this.dom.clearScoreVal.textContent = String(st.score);
    if (this.dom.clearTotalScoreVal) this.dom.clearTotalScoreVal.textContent = String(sum.totalScore);
    if (this.dom.clearRankVal) {
      this.dom.clearRankVal.textContent = (this.lastRankRes && this.lastRankRes.isTop10)
        ? ('第 ' + this.lastRankRes.rank + ' 名')
        : '继续冲榜';
    }
    if (this.dom.btnNextLevel) {
      this.dom.btnNextLevel.textContent = '挑战下一关 (' + nextLv.code + ' ' + nextLv.cols + '×' + nextLv.rows + ') →';
    }
  };

  PuzzleApp.prototype._populateGrandClearModal = function (st, sum) {
    var titleText = getGrandTitle(sum.totalStars, sum.bestMaxCombo);
    if (this.dom.grandTitleBadge) this.dom.grandTitleBadge.textContent = titleText;
    if (this.dom.grandLv7Stars) this.dom.grandLv7Stars.textContent = renderStarString(st.stars);
    if (this.dom.grandLv7Sub) {
      this.dom.grandLv7Sub.textContent =
        '终极第 7 关（6×6 狂风急流）用时 ' + formatSec(st.clearTimeSec) +
        ' · 剩余 ' + formatSec(st.remainingSec) + ' · 最大连击 ×' + st.maxCombo;
    }
    if (this.dom.grandTotalStars) this.dom.grandTotalStars.textContent = sum.totalStars + ' / ' + sum.maxStars + ' ★';
    if (this.dom.grandTotalScore) this.dom.grandTotalScore.textContent = String(sum.totalScore);
    if (this.dom.grandTotalTime) this.dom.grandTotalTime.textContent = formatSec(sum.totalBestTime);
    if (this.dom.grandBestCombo) this.dom.grandBestCombo.textContent = '×' + sum.bestMaxCombo;
    if (this.dom.grandRankVal) {
      this.dom.grandRankVal.textContent = (this.lastRankRes && this.lastRankRes.isTop10)
        ? ('🏆 第 ' + this.lastRankRes.rank + ' 名')
        : '已写入本地榜';
    }

    if (this.dom.grandLevelList) {
      this.dom.grandLevelList.innerHTML = '';
      for (var i = 0; i < Cfg.LEVELS.length; i++) {
        var lv = Cfg.LEVELS[i];
        var rec = this.records.levels[String(lv.id)];
        var item = document.createElement('div');
        item.className = 'grand-lv-item' + (rec && rec.cleared ? ' is-done' : '');
        item.innerHTML =
          '<span class="gl-code">' + lv.code + '</span>' +
          '<span class="gl-stars">' + (rec && rec.cleared ? renderStarString(rec.bestStars) : '未通') + '</span>' +
          '<span class="gl-time">' + (rec && rec.cleared ? formatSec(rec.bestTimeSec) : '--') + '</span>';
        this.dom.grandLevelList.appendChild(item);
      }
    }
  };

  PuzzleApp.prototype._onTimeUp = function (info) {
    this.activeState = 'fail';
    if (this.dom.failTitle) {
      this.dom.failTitle.textContent = info.levelCfg.code + ' 时间到啦！';
    }
    if (this.dom.failSub) {
      var left = info.totalCount - info.placedCount;
      this.dom.failSub.textContent = left <= 3
        ? ('就差最后 ' + left + ' 块！趁热再冲一把稳过！')
        : ('碎片飘太快啦～连续拼对 3 块就能触发微风缓速并 +2.0s 哦！');
    }
    if (this.dom.failProgressVal) {
      this.dom.failProgressVal.textContent = info.placedCount + ' / ' + info.totalCount + ' 块';
    }
    if (this.dom.failComboVal) {
      this.dom.failComboVal.textContent = '×' + info.maxCombo;
    }
    this._syncModals();
  };

  /* ==================== 按钮、触控偷看与键盘交互绑定 ==================== */
  PuzzleApp.prototype._syncMuteButtons = function () {
    var icon = AudioMod.muted ? '🔇' : '🔊';
    if (this.dom.btnMute) this.dom.btnMute.textContent = icon;
    if (this.dom.btnStartMute) this.dom.btnStartMute.textContent = icon;
  };

  PuzzleApp.prototype._togglePause = function () {
    if (this.activeState === 'playing') {
      this.activeState = 'paused';
      this.engine.setPaused(true);
      if (this.dom.pauseLevelInfo) {
        var lv = this.engine.levelCfg;
        this.dom.pauseLevelInfo.textContent = lv.code + ' ' + lv.name + ' · ' + lv.cols + '×' + lv.rows + ' · ' + lv.driftLabel;
      }
      this._syncModals();
    } else if (this.activeState === 'paused') {
      this.activeState = 'playing';
      this.engine.setPaused(false);
      this._syncModals();
    }
  };

  PuzzleApp.prototype._openLeaderboard = function () {
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(Cfg.GAME_ID);
    } else {
      global.location.href = '../../index.html#leaderboard';
    }
  };

  PuzzleApp.prototype._copyGrandReport = function () {
    var sum = this._computeSummary();
    var lv7 = this.records.levels['7'];
    var titleText = getGrandTitle(sum.totalStars, sum.bestMaxCombo);
    var text =
      '【奶蛙急急拼 · 七关全通战报】\n' +
      '称号：' + titleText + '\n' +
      '总星级：' + sum.totalStars + '/' + sum.maxStars + ' ★ | 总积分：' + sum.totalScore + '\n' +
      '终极第7关(6×6狂风)：' + (lv7 ? (formatSec(lv7.bestTimeSec) + ' ' + renderStarString(lv7.bestStars)) : '已通关') +
      ' | 全关最高连击：×' + sum.bestMaxCombo + '\n' +
      '快来挑战飘飞的奶蛙拼图吧！';

    var btn = this.dom.btnCopyReport;
    function flashDone() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = '✅ 战报已复制！';
      global.setTimeout(function () {
        btn.textContent = old;
      }, 1800);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(flashDone).catch(flashDone);
    } else {
      flashDone();
    }
  };

  PuzzleApp.prototype._bindUI = function () {
    var self = this;

    // 开始界面按钮
    if (this.dom.btnStartGame) {
      this.dom.btnStartGame.addEventListener('click', function () {
        self.startLevel(self.selectedLevelId);
      });
    }
    if (this.dom.btnOpenGuide) {
      this.dom.btnOpenGuide.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.dom.guideModal.classList.remove('hidden');
      });
    }
    if (this.dom.btnCloseGuide) {
      this.dom.btnCloseGuide.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.dom.guideModal.classList.add('hidden');
      });
    }
    if (this.dom.guideModal) {
      this.dom.guideModal.addEventListener('click', function (e) {
        if (e.target === self.dom.guideModal) {
          self.dom.guideModal.classList.add('hidden');
        }
      });
    }

    var onMuteClick = function () {
      AudioMod.unlock();
      AudioMod.toggleMute();
      self._syncMuteButtons();
      if (!AudioMod.muted) AudioMod.playUiClick();
    };
    if (this.dom.btnMute) this.dom.btnMute.addEventListener('click', onMuteClick);
    if (this.dom.btnStartMute) this.dom.btnStartMute.addEventListener('click', onMuteClick);

    if (this.dom.btnOpenBoard) this.dom.btnOpenBoard.addEventListener('click', this._openLeaderboard.bind(this));
    if (this.dom.btnClearBoard) this.dom.btnClearBoard.addEventListener('click', this._openLeaderboard.bind(this));
    if (this.dom.btnGrandBoard) this.dom.btnGrandBoard.addEventListener('click', this._openLeaderboard.bind(this));

    // HUD 控制
    if (this.dom.btnBackMenu) {
      this.dom.btnBackMenu.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._enterMenuDemo(self.selectedLevelId);
      });
    }
    if (this.dom.btnRestart) {
      this.dom.btnRestart.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.startLevel(self.selectedLevelId);
      });
    }
    if (this.dom.btnPause) {
      this.dom.btnPause.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._togglePause();
      });
    }

    // 「偷看原图」按住预览 1.5s（Pointer Events 兼容鼠标与触屏）
    if (this.dom.btnPeek) {
      var startPeekHandler = function (e) {
        e.preventDefault();
        AudioMod.unlock();
        self.engine.startPeek();
      };
      var stopPeekHandler = function () {
        self.engine.stopPeek();
      };
      this.dom.btnPeek.addEventListener('pointerdown', startPeekHandler);
      this.dom.btnPeek.addEventListener('pointerup', stopPeekHandler);
      this.dom.btnPeek.addEventListener('pointercancel', stopPeekHandler);
      this.dom.btnPeek.addEventListener('pointerleave', stopPeekHandler);
    }

    // 暂停弹窗
    if (this.dom.btnResume) {
      this.dom.btnResume.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._togglePause();
      });
    }
    if (this.dom.btnPauseRestart) {
      this.dom.btnPauseRestart.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.startLevel(self.selectedLevelId);
      });
    }
    if (this.dom.btnPauseMenu) {
      this.dom.btnPauseMenu.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._enterMenuDemo(self.selectedLevelId);
      });
    }

    // 单关结算弹窗
    if (this.dom.btnNextLevel) {
      this.dom.btnNextLevel.addEventListener('click', function () {
        AudioMod.playUiClick();
        var nextId = Math.min(Cfg.LEVELS.length, self.selectedLevelId + 1);
        self.startLevel(nextId);
      });
    }
    if (this.dom.btnClearReplay) {
      this.dom.btnClearReplay.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.startLevel(self.selectedLevelId);
      });
    }
    if (this.dom.btnClearMenu) {
      this.dom.btnClearMenu.addEventListener('click', function () {
        AudioMod.playUiClick();
        var nextRecId = Math.min(Cfg.LEVELS.length, self.selectedLevelId + 1);
        self.selectedLevelId = nextRecId;
        self._renderLevelSelector();
        self._enterMenuDemo(self.selectedLevelId);
      });
    }

    // 超时失败弹窗
    if (this.dom.btnFailRetry) {
      this.dom.btnFailRetry.addEventListener('click', function () {
        AudioMod.playUiClick();
        self.startLevel(self.selectedLevelId);
      });
    }
    if (this.dom.btnFailMenu) {
      this.dom.btnFailMenu.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._enterMenuDemo(self.selectedLevelId);
      });
    }

    // 全通战报弹窗
    if (this.dom.btnCopyReport) {
      this.dom.btnCopyReport.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._copyGrandReport();
      });
    }
    if (this.dom.btnGrandMenu) {
      this.dom.btnGrandMenu.addEventListener('click', function () {
        AudioMod.playUiClick();
        self._enterMenuDemo(self.selectedLevelId);
      });
    }

    // 快捷键支持（Space 按住偷看、P/Esc 暂停、M 静音、R 重来）
    global.addEventListener('keydown', function (e) {
      if (e.repeat && e.code === 'Space') return;
      if (e.code === 'Space' && self.activeState === 'playing') {
        e.preventDefault();
        self.spacePeeking = true;
        self.engine.startPeek();
      } else if ((e.code === 'KeyP' || e.code === 'Escape') &&
        (self.activeState === 'playing' || self.activeState === 'paused')) {
        e.preventDefault();
        self._togglePause();
      } else if (e.code === 'KeyM') {
        onMuteClick();
      } else if (e.code === 'KeyR' && self.activeState === 'playing') {
        self.startLevel(self.selectedLevelId);
      }
    });

    global.addEventListener('keyup', function (e) {
      if (e.code === 'Space' && self.spacePeeking) {
        self.spacePeeking = false;
        self.engine.stopPeek();
      }
    });
  };

  PuzzleApp.prototype._bindLifecycle = function () {
    var self = this;
    var resizeTimer = 0;

    global.addEventListener('resize', function () {
      global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(function () {
        self._resizeCanvas();
      }, 60);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self.isHidden = true;
        self.lastRafTs = 0;
        AudioMod.stopLaugh();
        if (self.activeState === 'playing') {
          self._togglePause();
        }
      } else {
        self.isHidden = false;
        self.lastRafTs = 0;
      }
    });
  };

  document.addEventListener('DOMContentLoaded', function () {
    NP.app = new PuzzleApp();
  });
})(window);
