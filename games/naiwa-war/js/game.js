(function (global) {
  'use strict';

  var Cfg = global.NaiwaWarConfig;
  var Audio = global.NaiwaWarAudio;
  var BattleSim = global.NaiwaWarBattle;

  var FIXED_DT = 1 / 60;
  var MIN_RENDER_INTERVAL_MS = 15.5;

  function NaiwaWarGame() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.miniCanvas = document.getElementById('minimapCanvas');
    this.miniCtx = this.miniCanvas ? this.miniCanvas.getContext('2d') : null;

    this.state = 'menu'; // menu | playing | paused | ended
    this.selectedStageIdx = 0;
    this.freeStreak = 0;
    this.battle = new BattleSim(0);
    this.battle.setupDemoPreview();
    this.camX = Cfg.WORLD_W * 0.5;
    this.camZoom = 1.0;
    this.followFrontline = true;
    this.dpr = 1;
    this.viewW = 960;
    this.viewH = 540;
    this.timeSec = 0;
    this.hudTimer = 0;

    this.draggingCam = false;
    this.dragLastX = 0;
    this.pinching = false;
    this.pinchDist = 0;
    this.pinchLastMidX = 0;

    this.rafId = 0;
    this.lastFrameMs = 0;
    this.lastRenderMs = 0;
    this.accumulator = 0;
    this.pagePaused = false;
    this._boundLoop = this.loop.bind(this);

    this.cacheDom();
    this.buildPickers();
    this.bindEvents();
    this.resize();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaWarGame.prototype.cacheDom = function () {
    var $ = function (id) { return document.getElementById(id); };
    this.dom = {
      hudStage: $('hudStage'),
      hudGold: $('hudGold'),
      hudIncome: $('hudIncome'),
      hudWaveCd: $('hudWaveCd'),
      hudMyHp: $('hudMyHp'),
      hudMyHpBar: $('hudMyHpBar'),
      hudEnemyHp: $('hudEnemyHp'),
      hudEnemyHpBar: $('hudEnemyHpBar'),
      btnZoomOut: $('btnZoomOut'),
      btnZoomIn: $('btnZoomIn'),
      btnOverviewCam: $('btnOverviewCam'),
      btnFollowCam: $('btnFollowCam'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      btnMarshalShout: $('btnMarshalShout'),
      hudMorale: $('hudMorale'),
      unitDock: $('unitDock'),
      stagePicker: $('stagePicker'),
      startModal: $('startModal'),
      btnStart: $('btnStart'),
      btnBoardStart: $('btnBoardStart'),
      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnPauseRestart: $('btnPauseRestart'),
      btnPauseMenu: $('btnPauseMenu'),
      endModal: $('endModal'),
      endBadge: $('endBadge'),
      endTitle: $('endTitle'),
      endSub: $('endSub'),
      endScore: $('endScore'),
      endTime: $('endTime'),
      endKills: $('endKills'),
      endStars: $('endStars'),
      btnNextOrRetry: $('btnNextOrRetry'),
      btnBoardEnd: $('btnBoardEnd'),
      btnEndMenu: $('btnEndMenu')
    };
  };

  NaiwaWarGame.prototype.buildPickers = function () {
    var self = this;
    if (this.dom.stagePicker) {
      var sHtml = '';
      for (var i = 0; i < Cfg.STAGES.length; i++) {
        var st = Cfg.STAGES[i];
        sHtml += '<button type="button" class="stage-btn' + (i === 0 ? ' active' : '') + '" data-stage="' + i + '">' +
          '<strong>' + st.name + '</strong><span>' + st.desc + '</span></button>';
      }
      this.dom.stagePicker.innerHTML = sHtml;
      var sBtns = this.dom.stagePicker.querySelectorAll('.stage-btn');
      for (var j = 0; j < sBtns.length; j++) {
        sBtns[j].addEventListener('click', function () {
          for (var k = 0; k < sBtns.length; k++) sBtns[k].classList.remove('active');
          this.classList.add('active');
          self.selectedStageIdx = parseInt(this.getAttribute('data-stage'), 10) || 0;
        });
      }
      this._bindStagePickerDragScroll();
    }

    if (this.dom.unitDock) {
      var uHtml = '';
      for (var u = 0; u < Cfg.UNITS.length; u++) {
        var def = Cfg.UNITS[u];
        uHtml += '<button type="button" class="unit-card' + (u === 0 ? ' active' : '') + '" data-uid="' + def.id + '">' +
          '<span class="u-name">' + def.name + '</span>' +
          '<span class="u-cost">🪙 ' + def.cost + '</span>' +
          '<span class="u-tag">' + def.tag + '</span></button>';
      }
      this.dom.unitDock.innerHTML = uHtml;
      var cards = this.dom.unitDock.querySelectorAll('.unit-card');
      for (var c = 0; c < cards.length; c++) {
        cards[c].addEventListener('click', function () {
          for (var k = 0; k < cards.length; k++) cards[k].classList.remove('active');
          this.classList.add('active');
          self.battle.selectedUnitId = this.getAttribute('data-uid') || 'mini_naiwa';
        });
      }
    }
  };

  // PC 端选关条：鼠标按住左右拖拽滚动（>6px 阈值防误触切关）+ 滚轮转横向滚动
  NaiwaWarGame.prototype._bindStagePickerDragScroll = function () {
    var picker = this.dom.stagePicker;
    if (!picker || picker.dataset.dragScrollBound === '1') return;
    picker.dataset.dragScrollBound = '1';

    var DRAG_THRESHOLD = 6;
    var isDown = false;
    var moved = false;
    var startX = 0;
    var startScrollLeft = 0;
    var suppressClickUntil = 0;

    picker.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (picker.scrollWidth <= picker.clientWidth + 1) return;
      isDown = true;
      moved = false;
      startX = e.clientX;
      startScrollLeft = picker.scrollLeft;
    });

    global.addEventListener('mousemove', function (e) {
      if (!isDown) return;
      var dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > DRAG_THRESHOLD) {
        moved = true;
        picker.classList.add('is-dragging');
      }
      if (moved) {
        e.preventDefault();
        picker.scrollLeft = startScrollLeft - dx;
      }
    });

    var finishDrag = function () {
      if (!isDown) return;
      isDown = false;
      picker.classList.remove('is-dragging');
      if (moved) {
        suppressClickUntil = Date.now() + 120;
        moved = false;
      }
    };

    global.addEventListener('mouseup', finishDrag);
    global.addEventListener('blur', finishDrag);

    picker.addEventListener(
      'click',
      function (e) {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    picker.addEventListener(
      'wheel',
      function (e) {
        if (picker.scrollWidth <= picker.clientWidth + 1) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          picker.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );
  };

  NaiwaWarGame.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var w = Math.max(320, global.innerWidth || 960);
    var h = Math.max(320, global.innerHeight || 540);
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    this.dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.clampCam();
  };

  NaiwaWarGame.prototype.clampCam = function () {
    var minZ = Cfg.MIN_ZOOM || 0.55;
    var maxZ = Cfg.MAX_ZOOM || 1.45;
    this.camZoom = Math.max(minZ, Math.min(maxZ, this.camZoom));
    var visW = this.viewW / this.camZoom;
    if (visW >= Cfg.WORLD_W) {
      this.camX = Cfg.WORLD_W * 0.5;
    } else {
      var half = visW * 0.5;
      this.camX = Math.max(half, Math.min(Cfg.WORLD_W - half, this.camX));
    }
  };

  NaiwaWarGame.prototype.setZoom = function (nextZoom, anchorScreenX) {
    var minZ = Cfg.MIN_ZOOM || 0.55;
    var maxZ = Cfg.MAX_ZOOM || 1.45;
    var oldZoom = this.camZoom;
    var clamped = Math.max(minZ, Math.min(maxZ, nextZoom));
    if (Math.abs(clamped - oldZoom) < 0.001) return;
    var ax = typeof anchorScreenX === 'number' ? anchorScreenX : (this.viewW * 0.5);
    var worldAtAnchor = this.camX + (ax - this.viewW * 0.5) / oldZoom;
    this.camZoom = clamped;
    this.camX = worldAtAnchor - (ax - this.viewW * 0.5) / clamped;
    this.clampCam();
  };

  NaiwaWarGame.prototype.setOverview = function () {
    this.followFrontline = false;
    if (this.dom.btnFollowCam) this.dom.btnFollowCam.classList.remove('active');
    var fitZoom = this.viewW / (Cfg.WORLD_W + 80);
    this.camZoom = Math.max(Cfg.MIN_ZOOM || 0.55, Math.min(1.0, fitZoom));
    this.camX = Cfg.WORLD_W * 0.5;
    this.clampCam();
  };

  NaiwaWarGame.prototype.startStage = function (stageIdx) {
    this.selectedStageIdx = typeof stageIdx === 'number' ? stageIdx : this.selectedStageIdx;
    var prevUnit = this.battle ? this.battle.selectedUnitId : 'mini_naiwa';
    this.battle = new BattleSim(this.selectedStageIdx);
    this.battle.selectedUnitId = prevUnit;
    this.followFrontline = true;
    if (this.dom.btnFollowCam) this.dom.btnFollowCam.classList.add('active');
    this.camZoom = this.viewW < 640 ? 0.72 : 0.96;
    this.camX = this.battle.leftCastleX + 260;
    this.clampCam();
    this.state = 'playing';
    this.syncModals();
    this.updateHud();
    if (Audio) Audio.ensure();
  };

  NaiwaWarGame.prototype.bindEvents = function () {
    var self = this;
    if (this.dom.btnStart) this.dom.btnStart.addEventListener('click', function () { self.startStage(self.selectedStageIdx); });
    if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', function () { self.startStage(self.selectedStageIdx); });
    if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', function () { self.togglePause(false); });
    if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', function () { self.togglePause(); });

    var goMenu = function () {
      self.state = 'menu';
      self.battle = new BattleSim(self.selectedStageIdx);
      self.battle.setupDemoPreview();
      self.camX = Cfg.WORLD_W * 0.5;
      self.syncModals();
    };
    if (this.dom.btnPauseMenu) this.dom.btnPauseMenu.addEventListener('click', goMenu);
    if (this.dom.btnEndMenu) this.dom.btnEndMenu.addEventListener('click', goMenu);

    if (this.dom.btnNextOrRetry) {
      this.dom.btnNextOrRetry.addEventListener('click', function () {
        if (self.battle.outcome === 'victory' && self.selectedStageIdx < 4) {
          self.startStage(self.selectedStageIdx + 1);
        } else {
          self.startStage(self.selectedStageIdx);
        }
      });
    }

    if (this.dom.btnFollowCam) {
      this.dom.btnFollowCam.addEventListener('click', function () {
        self.followFrontline = !self.followFrontline;
        this.classList.toggle('active', self.followFrontline);
      });
    }

    if (this.dom.btnZoomIn) {
      this.dom.btnZoomIn.addEventListener('click', function () {
        self.setZoom(self.camZoom + 0.16);
      });
    }
    if (this.dom.btnZoomOut) {
      this.dom.btnZoomOut.addEventListener('click', function () {
        self.setZoom(self.camZoom - 0.16);
      });
    }
    if (this.dom.btnOverviewCam) {
      this.dom.btnOverviewCam.addEventListener('click', function () {
        self.setOverview();
      });
    }

    if (this.dom.btnMarshalShout) {
      this.dom.btnMarshalShout.addEventListener('click', function () {
        self.battle.triggerMarshalShout({
          onMarshal: function () { if (Audio) Audio.playMarshalRoar(); }
        });
        self.updateHud();
      });
    }

    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function () {
        if (!Audio) return;
        var m = Audio.setMuted(!Audio.getMuted());
        this.textContent = m ? '🔇' : '🔊';
      });
    }

    var openBoard = function () {
      if (global.PlayroomStore && global.PlayroomStore.openModal) global.PlayroomStore.openModal('naiwa-war');
    };
    if (this.dom.btnBoardStart) this.dom.btnBoardStart.addEventListener('click', openBoard);
    if (this.dom.btnBoardEnd) this.dom.btnBoardEnd.addEventListener('click', openBoard);

    // 拖拽/滑屏 + 滚轮/双指缩放视角
    if (this.canvas) {
      this.canvas.addEventListener('mousedown', function (e) { self.draggingCam = true; self.dragLastX = e.clientX; });
      global.addEventListener('mousemove', function (e) {
        if (!self.draggingCam || self.state !== 'playing') return;
        self.followFrontline = false;
        if (self.dom.btnFollowCam) self.dom.btnFollowCam.classList.remove('active');
        self.camX -= (e.clientX - self.dragLastX) / self.camZoom;
        self.clampCam();
        self.dragLastX = e.clientX;
      });
      global.addEventListener('mouseup', function () { self.draggingCam = false; });

      this.canvas.addEventListener('wheel', function (e) {
        if (self.state !== 'playing') return;
        e.preventDefault();
        var delta = e.deltaY < 0 ? 0.10 : -0.10;
        self.setZoom(self.camZoom + delta, e.clientX);
      }, { passive: false });

      this.canvas.addEventListener('touchstart', function (e) {
        if (self.state === 'playing' && e.cancelable) e.preventDefault();
        if (e.touches.length >= 2) {
          self.draggingCam = false;
          self.pinching = true;
          var dx = e.touches[0].clientX - e.touches[1].clientX;
          var dy = e.touches[0].clientY - e.touches[1].clientY;
          self.pinchDist = Math.max(10, Math.hypot(dx, dy));
          self.pinchLastMidX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        } else if (e.touches.length === 1) {
          self.pinching = false;
          self.draggingCam = true;
          self.dragLastX = e.touches[0].clientX;
        }
      }, { passive: false });

      this.canvas.addEventListener('touchmove', function (e) {
        if (self.state !== 'playing') return;
        if (e.cancelable) e.preventDefault();
        if (e.touches.length >= 2 && self.pinching) {
          var dx = e.touches[0].clientX - e.touches[1].clientX;
          var dy = e.touches[0].clientY - e.touches[1].clientY;
          var dist = Math.max(10, Math.hypot(dx, dy));
          var midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
          var ratio = dist / self.pinchDist;
          self.followFrontline = false;
          if (self.dom.btnFollowCam) self.dom.btnFollowCam.classList.remove('active');
          self.setZoom(self.camZoom * ratio, midX);
          self.camX -= (midX - self.pinchLastMidX) / self.camZoom;
          self.clampCam();
          self.pinchDist = dist;
          self.pinchLastMidX = midX;
        } else if (self.draggingCam && e.touches.length === 1) {
          self.followFrontline = false;
          if (self.dom.btnFollowCam) self.dom.btnFollowCam.classList.remove('active');
          self.camX -= (e.touches[0].clientX - self.dragLastX) / self.camZoom;
          self.clampCam();
          self.dragLastX = e.touches[0].clientX;
        }
      }, { passive: false });

      var onTouchEnd = function (e) {
        if (e.touches.length < 2) self.pinching = false;
        if (e.touches.length === 0) self.draggingCam = false;
        else if (e.touches.length === 1) {
          self.draggingCam = true;
          self.dragLastX = e.touches[0].clientX;
        }
      };
      this.canvas.addEventListener('touchend', onTouchEnd);
      this.canvas.addEventListener('touchcancel', onTouchEnd);
    }

    if (this.miniCanvas) {
      this.miniCanvas.addEventListener('click', function (e) {
        var rect = self.miniCanvas.getBoundingClientRect();
        var ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
        self.followFrontline = false;
        if (self.dom.btnFollowCam) self.dom.btnFollowCam.classList.remove('active');
        self.camX = ratio * Cfg.WORLD_W;
        self.clampCam();
      });
    }

    global.addEventListener('keydown', function (e) {
      if (e.code === 'Escape' && (self.state === 'playing' || self.state === 'paused')) self.togglePause();
    });
    global.addEventListener('resize', function () { self.resize(); });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          self.pagePaused = true;
          if (self.rafId) { cancelAnimationFrame(self.rafId); self.rafId = 0; }
          self.accumulator = 0;
          self.lastRenderMs = 0;
          if (Audio && Audio.suspend) Audio.suspend();
        } else {
          self.pagePaused = false;
          self.lastFrameMs = performance.now();
          self.lastRenderMs = 0;
          if (Audio && Audio.resume) Audio.resume();
          if (!self.rafId) self.rafId = requestAnimationFrame(self._boundLoop);
        }
      });
    }
  };

  NaiwaWarGame.prototype.togglePause = function (force) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var next = typeof force === 'boolean' ? force : this.state === 'playing';
    this.state = next ? 'paused' : 'playing';
    this.syncModals();
  };

  NaiwaWarGame.prototype.syncModals = function () {
    if (this.dom.startModal) this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    if (this.dom.pauseModal) this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    if (this.dom.endModal) this.dom.endModal.classList.toggle('hidden', this.state !== 'ended');
  };

  NaiwaWarGame.prototype.step = function (dt) {
    this.timeSec += dt;
    if (this.state === 'menu') {
      this.battle.step(dt, {});
      if (this.battle.units.length < 6 || this.battle.outcome) {
        this.battle = new BattleSim(this.selectedStageIdx);
        this.battle.setupDemoPreview();
      }
      this.camX = this.battle.getFrontlineX();
      this.clampCam();
      return;
    }
    if (this.state !== 'playing') return;

    var self = this;
    this.battle.step(dt, {
      onWave: function () { if (Audio) Audio.playWaveHorn(); },
      onHit: function (heavy) { if (Audio && Math.random() < 0.25) Audio.playHit(heavy); },
      onEnd: function (res) { self.finishBattle(res); }
    });

    if (this.followFrontline) {
      var targetCam = this.battle.getFrontlineX();
      this.camX += (targetCam - this.camX) * Math.min(1, dt * 4.5);
      this.clampCam();
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      this.updateHud();
    }
  };

  NaiwaWarGame.prototype.updateHud = function () {
    var b = this.battle;
    if (this.dom.hudStage) this.dom.hudStage.textContent = b.stage.name;
    if (this.dom.hudGold) this.dom.hudGold.textContent = String(Math.floor(b.gold));
    if (this.dom.hudIncome) this.dom.hudIncome.textContent = '(+' + b.income + '/波)';
    if (this.dom.hudWaveCd) this.dom.hudWaveCd.textContent = b.waveCountdown.toFixed(1) + 's';
    if (this.dom.hudMyHp) this.dom.hudMyHp.textContent = String(Math.ceil(b.myCastleHp));
    if (this.dom.hudMyHpBar) this.dom.hudMyHpBar.style.width = Math.max(0, (b.myCastleHp / b.myCastleMaxHp) * 100) + '%';
    if (this.dom.hudEnemyHp) this.dom.hudEnemyHp.textContent = String(Math.ceil(b.enemyCastleHp));
    if (this.dom.hudEnemyHpBar) this.dom.hudEnemyHpBar.style.width = Math.max(0, (b.enemyCastleHp / b.enemyCastleMaxHp) * 100) + '%';

    if (this.dom.hudMorale) this.dom.hudMorale.textContent = Math.floor(b.morale) + '%';
    if (this.dom.btnMarshalShout) this.dom.btnMarshalShout.disabled = b.morale < 100;
  };

  NaiwaWarGame.prototype.finishBattle = function (res) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    var win = res === 'victory';
    if (Audio) Audio.playResult(win);

    if (win && this.battle.stage.freeMode) this.freeStreak += 1;
    else if (!win && this.battle.stage.freeMode) this.freeStreak = 0;

    var hpRatio = this.battle.myCastleHp / this.battle.myCastleMaxHp;
    var stars = !win ? 0 : (hpRatio >= 0.75 ? 3 : (hpRatio >= 0.35 ? 2 : 1));
    var score = Math.round((win ? 1200 : 250) + this.battle.kills * 15 + stars * 400 + (win ? Math.max(0, 600 - this.battle.elapsed * 4) : 0));

    if (this.dom.endBadge) this.dom.endBadge.textContent = win ? '★ VICTORY ★' : 'DEFEAT';
    if (this.dom.endTitle) this.dom.endTitle.textContent = win ? (this.battle.stage.name + ' 胜利！') : '要塞失守…';
    if (this.dom.endSub) this.dom.endSub.textContent = win ? '奶蛙军团大获全胜！' : '调整克制兵种再来挑战！';
    if (this.dom.endScore) this.dom.endScore.textContent = String(score);
    if (this.dom.endTime) this.dom.endTime.textContent = Math.round(this.battle.elapsed) + 's';
    if (this.dom.endKills) this.dom.endKills.textContent = String(this.battle.kills);
    if (this.dom.endStars) this.dom.endStars.textContent = stars === 3 ? '★★★' : (stars === 2 ? '★★☆' : (stars === 1 ? '★☆☆' : '☆☆☆'));
    if (this.dom.btnNextOrRetry) {
      this.dom.btnNextOrRetry.textContent = (win && this.selectedStageIdx < 4) ? '进入下一关 →' : '再来一局';
    }

    if (global.PlayroomStore && global.PlayroomStore.submitScore) {
      global.PlayroomStore.submitScore('naiwa-war', score, {
        stage: this.battle.stage.name,
        stars: stars,
        streak: this.freeStreak,
        clearTime: Math.round(this.battle.elapsed)
      });
    }
    this.syncModals();
  };

  NaiwaWarGame.prototype.render = function () {
    if (!this.ctx) return;
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.battle.draw(ctx, this.camX, this.viewW, this.viewH, this.timeSec, this.camZoom);
    this.renderMinimap();
  };

  NaiwaWarGame.prototype.renderMinimap = function () {
    var m = this.miniCtx;
    if (!m || !this.miniCanvas) return;
    var mw = this.miniCanvas.width;
    var mh = this.miniCanvas.height;
    m.clearRect(0, 0, mw, mh);
    m.fillStyle = 'rgba(15, 23, 42, 0.9)';
    m.fillRect(0, 0, mw, mh);

    var sx = mw / Cfg.WORLD_W;
    for (var i = 0; i < this.battle.units.length; i++) {
      var u = this.battle.units[i];
      if (!u.alive) continue;
      m.fillStyle = u.side === 'player' ? '#4ade80' : '#f87171';
      m.fillRect(u.x * sx - 1, mh * 0.45, 2.5, 6);
    }

    var visW = this.viewW / this.camZoom;
    var boxX = Math.max(0, (this.camX - visW * 0.5) * sx);
    var boxW = Math.min(mw - boxX, Math.max(12, visW * sx));
    m.strokeStyle = '#FFE045';
    m.lineWidth = 1.5;
    m.strokeRect(boxX, 1, boxW, mh - 2);
  };

  NaiwaWarGame.prototype.loop = function (now) {
    if (this.pagePaused || (typeof document !== 'undefined' && document.hidden)) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this._boundLoop);
    if (this.lastRenderMs && (now - this.lastRenderMs) < MIN_RENDER_INTERVAL_MS) return;
    this.lastRenderMs = now;

    if (!this.lastFrameMs) this.lastFrameMs = now;
    var frameDt = Math.min(0.08, Math.max(0, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    this.accumulator += frameDt;
    var steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
      if (this.state === 'ended') { this.accumulator = 0; break; }
    }
    this.render();
  };

  function boot() {
    global.NaiwaWarGameInstance = new NaiwaWarGame();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
