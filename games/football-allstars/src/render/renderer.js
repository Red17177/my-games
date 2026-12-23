(function (global) {
  'use strict';

  var FAS = (global.FAS = global.FAS || {});

  var Z_PROJ = 0.85;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  /**
   * 渲染总调度器（挂载至 window.FAS.Renderer）
   * 契约接口：init(canvas)、resize(width, height, dpr)、render(world, alpha)
   * 全程严禁使用 ctx.shadowBlur
   */
  var Renderer = {
    canvas: null,
    ctx: null,
    camera: null,
    pitchRenderer: null,
    minimapRenderer: null,

    viewWidth: 1280,
    viewHeight: 720,
    dpr: 1,

    _lastFrameTime: 0,
    _elapsedTime: 0,
    _fpsAccumTime: 0,
    _fpsFrames: 0,
    _fps: 60,
    _lastShotTick: -1,
    _lastEventShakeTick: -1,

    /**
     * 初始化 Canvas 上下文、相机与子渲染器
     */
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });

      this.camera = new FAS.Camera();
      this.pitchRenderer = new FAS.PitchRenderer();
      this.minimapRenderer = new FAS.MinimapRenderer();
      if (FAS.HUD && typeof FAS.HUD.init === 'function') {
        FAS.HUD.init(canvas);
      }
      if (FAS.VFXRenderer && typeof FAS.VFXRenderer.clear === 'function') {
        FAS.VFXRenderer.clear();
      }

      var rect = canvas.getBoundingClientRect();
      var w = rect.width || global.innerWidth || 1280;
      var h = rect.height || global.innerHeight || 720;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.resize(w, h, dpr);

      this._lastFrameTime = (global.performance && global.performance.now)
        ? global.performance.now()
        : Date.now();
      this._elapsedTime = 0;
      this._fpsAccumTime = 0;
      this._fpsFrames = 0;
      this._fps = 60;
      this._lastShotTick = -1;
      this._lastEventShakeTick = -1;

      return this;
    },

    /**
     * 响应视口变化
     */
    resize: function (width, height, dpr) {
      var w = Math.max(1, Math.floor(width || this.viewWidth));
      var h = Math.max(1, Math.floor(height || this.viewHeight));
      var ratio = Math.max(1, Math.min(dpr || global.devicePixelRatio || 1, 2));

      this.viewWidth = w;
      this.viewHeight = h;
      this.dpr = ratio;

      if (this.canvas) {
        var backingW = Math.floor(w * ratio);
        var backingH = Math.floor(h * ratio);
        if (this.canvas.width !== backingW) this.canvas.width = backingW;
        if (this.canvas.height !== backingH) this.canvas.height = backingH;
      }

      if (this.camera) {
        this.camera.resize(w, h);
      }
    },

    /**
     * 相机缩放快捷代理
     */
    adjustZoom: function (delta) {
      return this.camera ? this.camera.adjustZoom(delta) : 0.85;
    },

    /**
     * 相机震屏快捷代理
     */
    addShake: function (intensity, duration) {
      if (this.camera) this.camera.addShake(intensity, duration);
    },

    getCamera: function () {
      return this.camera;
    },

    /**
     * R1 阶段：绘制 focusPoint 脚下 MOBA 风格指示光环
     */
    _drawFocusIndicator: function (ctx, focus, time) {
      if (!focus || !isFinite(focus.x) || !isFinite(focus.y)) return;

      var pulse = 1 + Math.sin(time * 5.0) * 0.08;
      var baseR = 26 * pulse;
      var vx = focus.vx || 0;
      var vy = focus.vy || 0;
      var speed = Math.hypot(vx, vy);

      ctx.save();
      ctx.translate(focus.x, focus.y);

      // 柔和地面光晕（径向渐变替代 shadowBlur）
      var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, baseR * 1.65);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.14)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * 1.65, baseR * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // 外圈旋转虚线环（2.5D 椭圆透视）
      ctx.save();
      ctx.scale(1, 0.68);
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.88)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 内实线环
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.95)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 中心准星圆点
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();

      // 移动方向指示箭头（MOBA 风格）
      if (speed > 8) {
        var angle = Math.atan2(vy, vx);
        var arrowDist = baseR + 14;
        var ax = Math.cos(angle) * arrowDist;
        var ay = Math.sin(angle) * arrowDist * 0.72;

        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-4, -6.5);
        ctx.lineTo(-1, 0);
        ctx.lineTo(-4, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    },

    /**
     * R1 阶段：绘制中圈测试足球（地面影子 + 2.5D Z轴投影 + 五边形花纹）
     */
    _drawTestBall: function (ctx, ball, time) {
      if (!ball || !isFinite(ball.x) || !isFinite(ball.y)) return;

      var x = ball.x;
      var y = ball.y;
      var z = Math.max(0, ball.z || 0);
      var r = ball.radius || 14;

      // 1. 地面阴影（随 z 高度增大而缩小、变淡）
      var heightAtten = 1 / (1 + z * 0.008);
      var shadowRx = r * 1.15 * heightAtten;
      var shadowRy = r * 0.68 * heightAtten;
      var shadowAlpha = clamp(0.38 * heightAtten, 0.08, 0.40);

      ctx.fillStyle = 'rgba(0, 0, 0, ' + shadowAlpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + r * 0.35, shadowRx, shadowRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. 足球本体（视觉坐标 y - z * 0.85）
      var visualY = y - z * Z_PROJ;
      var visualR = r * (1 + Math.min(z, 220) * 0.0012);

      ctx.save();
      ctx.translate(x, visualY);

      // 球体立体明暗渐变
      var grad = ctx.createRadialGradient(
        -visualR * 0.32, -visualR * 0.34, visualR * 0.12,
        0, 0, visualR
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.68, '#e2e8f0');
      grad.addColorStop(1, '#94a3b8');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, visualR, 0, Math.PI * 2);
      ctx.fill();

      // 裁剪到球面内部绘制经典黑五边形花纹
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, visualR - 0.5, 0, Math.PI * 2);
      ctx.clip();

      var rot = (ball.spin || 0) * 0.5 + (x + y) * 0.03 + time * 0.4;
      ctx.rotate(rot);

      // 中心五边形
      ctx.fillStyle = '#1e293b';
      this._fillPentagon(ctx, 0, 0, visualR * 0.42, 0);

      // 外圈 5 块局部五边形与接缝
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
      ctx.lineWidth = 1.1;
      for (var i = 0; i < 5; i++) {
        var a = (i * Math.PI * 2) / 5 - Math.PI * 0.5;
        var sx = Math.cos(a) * visualR * 0.42;
        var sy = Math.sin(a) * visualR * 0.42;
        var ex = Math.cos(a) * visualR * 0.96;
        var ey = Math.sin(a) * visualR * 0.96;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        this._fillPentagon(ctx, ex, ey, visualR * 0.32, a);
      }
      ctx.restore();

      // 球体轮廓与左上高光点
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, visualR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(-visualR * 0.32, -visualR * 0.34, visualR * 0.24, visualR * 0.14, -0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    _fillPentagon: function (ctx, cx, cy, radius, angleOffset) {
      ctx.beginPath();
      for (var i = 0; i < 5; i++) {
        var a = angleOffset + (i * Math.PI * 2) / 5 - Math.PI * 0.5;
        var px = cx + Math.cos(a) * radius;
        var py = cy + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    },

    _isTwoPlayerMode: function (world) {
      if (world && (world.mode === '2p' || world.mode === '2P' || world.twoPlayer === true)) {
        return true;
      }
      if (FAS.Engine && typeof FAS.Engine.getMode === 'function') {
        var m = FAS.Engine.getMode();
        if (m === '2p' || m === '2P') return true;
      }
      return false;
    },

    /**
     * 左上角简洁调试条（FPS、当前坐标、缩放比、操作提示）
     */
    _drawDebugBar: function (ctx, world) {
      var cam = this.camera;
      var fp = (world && world.focusPoint) || cam;
      var fx = Math.round(fp ? fp.x : 0);
      var fy = Math.round(fp ? fp.y : 0);
      var zoomText = cam ? cam.zoom.toFixed(2) + 'x' : '0.85x';
      var is2P = this._isTwoPlayerMode(world);

      var line1 = 'FPS ' + this._fps + '  |  POS (' + fx + ', ' + fy + ')  |  ZOOM ' + zoomText;
      var line2 = is2P
        ? 'P1: WASD + J/Space | P2: 方向键 + Enter | P 切换单人 | M 静音 | R 重开'
        : 'WASD + J/Space: 短传·长按射门·无球铲球 | P 切换双人 | M 静音 | 1/2/3 难度 | R 重开';

      ctx.save();
      ctx.font = '600 12px "Consolas", "Segoe UI", monospace';
      var w1 = ctx.measureText(line1).width;
      ctx.font = '500 11px "Segoe UI", "Microsoft YaHei", sans-serif';
      var w2 = ctx.measureText(line2).width;

      var padX = 12;
      var boxW = Math.max(w1, w2) + padX * 2;
      var boxH = 44;
      var bx = 14;
      var by = 14;

      // 半透明深色胶囊背景
      ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, boxW, boxH, 8) : ctx.rect(bx, by, boxW, boxH);
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 状态指示绿点
      ctx.fillStyle = this._fps >= 50 ? '#4ade80' : (this._fps >= 30 ? '#facc15' : '#f87171');
      ctx.beginPath();
      ctx.arc(bx + padX + 3, by + 14, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 12px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(line1, bx + padX + 12, by + 14);

      ctx.font = '500 11px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(line2, bx + padX, by + 32);

      ctx.restore();
    },

    _applyEventCameraShake: function (world) {
      if (!world || !this.camera || typeof world.tick !== 'number') return;
      if (world.tick < this._lastEventShakeTick) {
        this._lastEventShakeTick = -1;
      }

      var shotTriggeredByEvent = false;
      if (world.tick !== this._lastEventShakeTick && Array.isArray(world.frameEvents)) {
        this._lastEventShakeTick = world.tick;
        for (var i = 0; i < world.frameEvents.length; i++) {
          var ev = world.frameEvents[i];
          if (!ev || !ev.type) continue;
          if (ev.type === 'goal') {
            this.camera.addShake(11, 0.38);
          } else if (ev.type === 'post') {
            this.camera.addShake(8, 0.24);
          } else if (ev.type === 'shot') {
            var p = typeof ev.power === 'number' ? ev.power : 0;
            if (p >= 0.6) {
              this.camera.addShake(4 + p * 6, 0.20);
              shotTriggeredByEvent = true;
            }
          } else if (ev.type === 'star_skill') {
            var sid = ev.starId || '';
            var isHeavySkill = (
              sid === 'ronaldo' ||
              sid === 'haaland' ||
              sid === 'kane' ||
              sid === 'bellingham' ||
              sid === 'naiwa' ||
              sid === 'big_fat_fish'
            );
            if (isHeavySkill) {
              var heavyAmp = (sid === 'ronaldo' || sid === 'haaland') ? 6.8 : 5.4;
              this.camera.addShake(heavyAmp, 0.22);
            } else {
              var agileAmp = (sid === 'mbappe' || sid === 'yamal') ? 2.9 : 2.3;
              this.camera.addShake(agileAmp, 0.15);
            }
          }
        }
      }

      // 兼容旧版 hudState.lastShotTick 震屏触发（避免与 frameEvents 重复叠震）
      if (world.hudState && typeof world.hudState.lastShotTick === 'number') {
        if (world.hudState.lastShotTick !== this._lastShotTick) {
          this._lastShotTick = world.hudState.lastShotTick;
          var shotPower = world.hudState.lastShotPower || 0;
          if (!shotTriggeredByEvent && shotPower >= 0.65) {
            this.camera.addShake(5 + shotPower * 6, 0.22);
          }
        }
      }
    },

    /**
     * 主渲染入口：根据只读 world 与插值系数 alpha 完成一帧 2.5D 绘制
     */
    render: function (world, alpha) {
      if (!this.ctx || !this.camera || !this.pitchRenderer) return;

      var now = (global.performance && global.performance.now)
        ? global.performance.now()
        : Date.now();
      var rawDt = (now - this._lastFrameTime) * 0.001;
      this._lastFrameTime = now;
      var dt = clamp(isFinite(rawDt) && rawDt > 0 ? rawDt : (1 / 60), 0.001, 0.05);

      this._elapsedTime += dt;
      this._fpsAccumTime += dt;
      this._fpsFrames += 1;
      if (this._fpsAccumTime >= 0.35) {
        this._fps = Math.round(this._fpsFrames / this._fpsAccumTime);
        this._fpsAccumTime = 0;
        this._fpsFrames = 0;
      }

      var ctx = this.ctx;
      var pitch = (world && world.pitch) || (FAS.Config && FAS.Config.PITCH) || null;

      // 0. 更新 VFX 事件消费并触发相机震屏
      if (FAS.VFXRenderer && typeof FAS.VFXRenderer.updateAndConsume === 'function') {
        FAS.VFXRenderer.updateAndConsume(world, dt);
      }
      this._applyEventCameraShake(world);

      // 1. 更新平滑跟拍相机
      this.camera.update(world, dt, alpha);

      // 2. 重置 DPR 变换并清屏
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#0b1322';
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

      // 3. 世界空间绘制（应用相机变换）
      ctx.save();
      this.camera.applyTransform(ctx);

      // 3.1 大球场底层 + 球门后网
      this.pitchRenderer.drawBase(ctx, pitch, this._elapsedTime);

      // 3.1.5 地面 VFX 层（滑铲草皮擦痕与地面波纹，绘制在实体之前）
      if (FAS.VFXRenderer && typeof FAS.VFXRenderer.drawGround === 'function') {
        FAS.VFXRenderer.drawGround(ctx);
      }

      var players = (world && Array.isArray(world.players)) ? world.players : [];
      var hasPlayers = players.length > 0;

      // 3.2 仅自由漫游/无球员模式显示 focusPoint 脚下光环
      if (!hasPlayers && world && world.focusPoint) {
        this._drawFocusIndicator(ctx, world.focusPoint, this._elapsedTime);
      }

      // 3.2.5 王者风脚下指示器（短传锁定 / 蓄力爆射轨道 / 滑铲提示）
      if (FAS.IndicatorRenderer && typeof FAS.IndicatorRenderer.drawGround === 'function') {
        FAS.IndicatorRenderer.drawGround(ctx, world, this._elapsedTime);
      }

      // 3.3 世界实体合并后按地面 Y 坐标升序做 Painter's Algorithm 深度排序
      var entities = [];
      var ctrlId = world ? world.controlledPlayerId : null;
      var ctrlId2 = (world && world.mode === '2P_VS_2P') ? world.controlledPlayerIdP2 : null;
      for (var i = 0; i < players.length; i++) {
        var pl = players[i];
        if (pl && isFinite(pl.x) && isFinite(pl.y)) {
          entities.push({ type: 'player', y: pl.y, data: pl });
        }
      }

      var ball = (world && world.ball) || { x: 1800, y: 800, z: 0, radius: 11.5, spin: 0 };
      if (ball && isFinite(ball.x) && isFinite(ball.y)) {
        entities.push({ type: 'ball', y: ball.y, data: ball });
      }

      entities.sort(function (a, b) {
        return a.y - b.y;
      });

      var hasPlayerRenderer = Boolean(FAS.PlayerRenderer && typeof FAS.PlayerRenderer.draw === 'function');
      var hasBallRenderer = Boolean(FAS.BallRenderer && typeof FAS.BallRenderer.draw === 'function');

      for (var j = 0; j < entities.length; j++) {
        var item = entities[j];
        if (item.type === 'player') {
          if (hasPlayerRenderer) {
            var isCtrl = (item.data.id === ctrlId) || Boolean(ctrlId2 && item.data.id === ctrlId2);
            FAS.PlayerRenderer.draw(ctx, item.data, this._elapsedTime, isCtrl);
          }
        } else if (item.type === 'ball') {
          if (hasBallRenderer) {
            FAS.BallRenderer.draw(ctx, item.data, this._elapsedTime);
          } else {
            this._drawTestBall(ctx, item.data, this._elapsedTime);
          }
        }
      }

      // 3.4 球门前景层（门柱/横梁/顶网/南侧网，确保遮挡关系正确）
      this.pitchRenderer.drawGoalForeground(ctx, pitch, this._elapsedTime);

      // 3.5 顶层 VFX 层（火花、冲击弧、飘字、进球彩带，绘制在实体之后）
      if (FAS.VFXRenderer && typeof FAS.VFXRenderer.drawTop === 'function') {
        FAS.VFXRenderer.drawTop(ctx);
      }

      ctx.restore();

      // 4. 屏幕空间 HUD：右下角战术小地图 + 双主动键/出屏指示 + 左上角调试条
      if (this.minimapRenderer) {
        this.minimapRenderer.draw(ctx, world, this.camera, this.viewWidth, this.viewHeight);
      }
      if (FAS.IndicatorRenderer && typeof FAS.IndicatorRenderer.drawOverlay === 'function') {
        FAS.IndicatorRenderer.drawOverlay(ctx, world, this.camera, this.viewWidth, this.viewHeight, this._elapsedTime);
      }
      if (FAS.HUD && typeof FAS.HUD.draw === 'function') {
        FAS.HUD.draw(ctx, world, this.viewWidth, this.viewHeight, this._elapsedTime);
      }
      this._drawDebugBar(ctx, world);
    }
  };

  FAS.Renderer = Renderer;
})(window);
