(function (global) {
  'use strict';

  var FAS = (global.FAS = global.FAS || {});

  var Z_PROJ = 0.85;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * 2.5D 平滑跟拍相机
   * 支持：阻尼跟拍、速度前瞻偏移（Lead Offset）、软边界裁剪、震屏、平滑缩放、2.5D 投影
   */
  function Camera(options) {
    var opts = options || {};
    var cfgPitch = (FAS.Config && FAS.Config.PITCH) || {};

    this.pitchWidth = opts.pitchWidth || cfgPitch.WIDTH || cfgPitch.width || 2600;
    this.pitchHeight = opts.pitchHeight || cfgPitch.HEIGHT || cfgPitch.height || 1600;
    this.margin = (opts.margin !== undefined)
      ? opts.margin
      : (cfgPitch.MARGIN !== undefined ? cfgPitch.MARGIN : (cfgPitch.margin !== undefined ? cfgPitch.margin : 320));

    this.x = this.pitchWidth * 0.5;
    this.y = this.pitchHeight * 0.5;

    this.viewWidth = opts.viewWidth || 1280;
    this.viewHeight = opts.viewHeight || 720;

    // 缩放参数（范围 0.55 ~ 1.25，默认 0.85）
    this.minZoom = 0.55;
    this.maxZoom = 1.25;
    this.zoom = clamp(opts.zoom !== undefined ? opts.zoom : 0.85, this.minZoom, this.maxZoom);
    this.targetZoom = this.zoom;
    this.zoomDamping = 10.0;

    // 阻尼跟拍与速度前瞻参数
    this.followDamping = opts.followDamping || 7.5;
    this.leadFactor = opts.leadFactor || 0.28;
    this.maxLeadX = opts.maxLeadX || 210;
    this.maxLeadY = opts.maxLeadY || 140;
    this.leadDamping = opts.leadDamping || 5.5;
    this.leadX = 0;
    this.leadY = 0;

    // 软边界弹性回拉速度
    this.softBoundStiffness = 14.0;

    // 震屏状态
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeElapsed = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
    this._shakePhase = 0;

    this._initialized = false;

    // 同步注册为当前活跃相机，便于静态转发调用
    Camera.active = this;
  }

  Camera.Z_PROJECTION = Z_PROJ;
  Camera.active = null;

  Camera.prototype.syncPitchBounds = function (pitch) {
    if (!pitch) return;
    var w = pitch.WIDTH || pitch.width;
    var h = pitch.HEIGHT || pitch.height;
    var m = pitch.MARGIN !== undefined ? pitch.MARGIN : pitch.margin;
    if (w > 0) this.pitchWidth = w;
    if (h > 0) this.pitchHeight = h;
    if (m !== undefined && m >= 0) this.margin = m;
  };

  Camera.prototype.resize = function (width, height) {
    if (width > 0) this.viewWidth = width;
    if (height > 0) this.viewHeight = height;

    var isPortrait = this.viewHeight > this.viewWidth;
    var prevPortrait = this._lastIsPortrait;
    this._lastIsPortrait = isPortrait;

    if (isPortrait) {
      // 竖屏模式自动放宽最小缩放下限并适当拉远镜头（约 0.78x~0.85x 的相对视野），让横向可见范围更宽
      this.minZoom = 0.45;
      var portraitBase = 0.85 * 0.80; // ~0.68
      if (prevPortrait !== true) {
        this.targetZoom = clamp(Math.min(this.targetZoom, portraitBase), this.minZoom, this.maxZoom);
      }
    } else {
      this.minZoom = 0.55;
      if (prevPortrait === true) {
        // 切回横屏/虚拟横屏时恢复正常开阔缩放
        this.targetZoom = clamp(0.85, this.minZoom, this.maxZoom);
      }
    }
  };

  Camera.prototype.setPosition = function (x, y) {
    this.x = x;
    this.y = y;
    this._initialized = true;
  };

  Camera.prototype.adjustZoom = function (delta) {
    if (typeof delta !== 'number' || !isFinite(delta)) return this.targetZoom;
    this.targetZoom = clamp(this.targetZoom + delta, this.minZoom, this.maxZoom);
    return this.targetZoom;
  };

  Camera.prototype.setZoom = function (value, immediate) {
    if (typeof value !== 'number' || !isFinite(value)) return this.targetZoom;
    this.targetZoom = clamp(value, this.minZoom, this.maxZoom);
    if (immediate) {
      this.zoom = this.targetZoom;
    }
    return this.targetZoom;
  };

  Camera.prototype.getZoom = function () {
    return this.zoom;
  };

  /**
   * 触发震屏
   * @param {number} intensity 震幅（世界/屏幕逻辑像素）
   * @param {number} duration  持续时间（秒）
   */
  Camera.prototype.addShake = function (intensity, duration) {
    var amp = Math.max(0, Number(intensity) || 0);
    var dur = Math.max(0.01, Number(duration) || 0.25);
    if (amp <= 0) return;

    // 若已有震屏，取较强振幅并延长剩余时间
    var remaining = Math.max(0, this.shakeDuration - this.shakeElapsed);
    var currentAmp = this.shakeDuration > 0
      ? this.shakeIntensity * (remaining / this.shakeDuration)
      : 0;

    if (amp >= currentAmp) {
      this.shakeIntensity = amp;
      this.shakeDuration = Math.max(dur, remaining);
      this.shakeElapsed = 0;
    } else {
      this.shakeDuration = Math.max(this.shakeDuration, this.shakeElapsed + dur * 0.5);
    }
  };

  /**
   * 解析当前追踪目标（优先 world.focusPoint，预留球 + 控球者加权焦点）
   */
  Camera.prototype.resolveFocusTarget = function (world) {
    if (world && world.focusPoint && isFinite(world.focusPoint.x) && isFinite(world.focusPoint.y)) {
      return {
        x: world.focusPoint.x,
        y: world.focusPoint.y,
        vx: world.focusPoint.vx || 0,
        vy: world.focusPoint.vy || 0
      };
    }

    // 后续轮次：球 + 控球者 / 受控球员加权焦点
    var ball = world && world.ball;
    var players = (world && Array.isArray(world.players)) ? world.players : null;
    var focusPlayer = null;

    if (players && players.length > 0) {
      var targetId = (ball && ball.ownerId) || world.controlledPlayerId;
      if (targetId) {
        for (var i = 0; i < players.length; i++) {
          if (players[i] && players[i].id === targetId) {
            focusPlayer = players[i];
            break;
          }
        }
      }
    }

    if (ball && focusPlayer) {
      return {
        x: ball.x * 0.65 + focusPlayer.x * 0.35,
        y: ball.y * 0.65 + focusPlayer.y * 0.35,
        vx: (ball.vx || 0) * 0.6 + (focusPlayer.vx || 0) * 0.4,
        vy: (ball.vy || 0) * 0.6 + (focusPlayer.vy || 0) * 0.4
      };
    }

    if (ball && isFinite(ball.x) && isFinite(ball.y)) {
      return {
        x: ball.x,
        y: ball.y,
        vx: ball.vx || 0,
        vy: ball.vy || 0
      };
    }

    return {
      x: this.pitchWidth * 0.5,
      y: this.pitchHeight * 0.5,
      vx: 0,
      vy: 0
    };
  };

  /**
   * 计算允许的相机中心范围（限制在球场 + margin 内）
   */
  Camera.prototype.getClampBounds = function () {
    var halfW = (this.viewWidth * 0.5) / this.zoom;
    var halfH = (this.viewHeight * 0.5) / this.zoom;

    var worldMinX = -this.margin;
    var worldMaxX = this.pitchWidth + this.margin;
    var worldMinY = -this.margin;
    var worldMaxY = this.pitchHeight + this.margin;

    var minX, maxX, minY, maxY;
    if (halfW * 2 >= (worldMaxX - worldMinX)) {
      minX = maxX = this.pitchWidth * 0.5;
    } else {
      minX = worldMinX + halfW;
      maxX = worldMaxX - halfW;
    }

    if (halfH * 2 >= (worldMaxY - worldMinY)) {
      minY = maxY = this.pitchHeight * 0.5;
    } else {
      minY = worldMinY + halfH;
      maxY = worldMaxY - halfH;
    }

    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  };

  /**
   * 每帧更新相机位置、前瞻、缩放与震屏
   */
  Camera.prototype.update = function (world, dt) {
    var safeDt = clamp(dt || (1 / 60), 0.001, 0.05);

    if (world && world.pitch) {
      this.syncPitchBounds(world.pitch);
    }

    // 1. 平滑缩放
    var zoomAlpha = 1 - Math.exp(-this.zoomDamping * safeDt);
    this.zoom = lerp(this.zoom, this.targetZoom, zoomAlpha);
    if (Math.abs(this.zoom - this.targetZoom) < 0.0005) {
      this.zoom = this.targetZoom;
    }

    // 2. 解析焦点与速度前瞻偏移
    var focus = this.resolveFocusTarget(world);
    var desiredLeadX = clamp(focus.vx * this.leadFactor, -this.maxLeadX, this.maxLeadX);
    var desiredLeadY = clamp(focus.vy * this.leadFactor, -this.maxLeadY, this.maxLeadY);

    var leadAlpha = 1 - Math.exp(-this.leadDamping * safeDt);
    this.leadX = lerp(this.leadX, desiredLeadX, leadAlpha);
    this.leadY = lerp(this.leadY, desiredLeadY, leadAlpha);

    var targetX = focus.x + this.leadX;
    var targetY = focus.y + this.leadY;

    // 3. 软边界裁剪：先将目标点限制在合法世界视口范围内
    var bounds = this.getClampBounds();
    var clampedTargetX = clamp(targetX, bounds.minX, bounds.maxX);
    var clampedTargetY = clamp(targetY, bounds.minY, bounds.maxY);

    if (!this._initialized) {
      this.x = clampedTargetX;
      this.y = clampedTargetY;
      this._initialized = true;
    } else {
      var followAlpha = 1 - Math.exp(-this.followDamping * safeDt);
      this.x = lerp(this.x, clampedTargetX, followAlpha);
      this.y = lerp(this.y, clampedTargetY, followAlpha);

      // 若因缩放变化导致相机短暂越界，柔和弹性拉回，并设置硬上限避免露出黑边
      var softAlpha = 1 - Math.exp(-this.softBoundStiffness * safeDt);
      if (this.x < bounds.minX) this.x = lerp(this.x, bounds.minX, softAlpha);
      else if (this.x > bounds.maxX) this.x = lerp(this.x, bounds.maxX, softAlpha);

      if (this.y < bounds.minY) this.y = lerp(this.y, bounds.minY, softAlpha);
      else if (this.y > bounds.maxY) this.y = lerp(this.y, bounds.maxY, softAlpha);

      // 硬兜底，确保不超过外部缓冲边界 40px
      var hardPad = 40;
      this.x = clamp(this.x, bounds.minX - hardPad, bounds.maxX + hardPad);
      this.y = clamp(this.y, bounds.minY - hardPad, bounds.maxY + hardPad);
    }

    // 4. 更新震屏衰减
    if (this.shakeElapsed < this.shakeDuration && this.shakeIntensity > 0) {
      this.shakeElapsed += safeDt;
      var t = clamp(1 - this.shakeElapsed / this.shakeDuration, 0, 1);
      var decay = t * t; // 二次衰减更干脆
      this._shakePhase += safeDt * 68;
      var mag = this.shakeIntensity * decay;
      this.shakeOffsetX = (Math.sin(this._shakePhase * 1.13) * 0.7 + Math.cos(this._shakePhase * 2.41) * 0.3) * mag;
      this.shakeOffsetY = (Math.cos(this._shakePhase * 1.37) * 0.7 + Math.sin(this._shakePhase * 2.17) * 0.3) * mag;
    } else {
      this.shakeIntensity = 0;
      this.shakeDuration = 0;
      this.shakeElapsed = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  };

  /**
   * 世界坐标 (wx, wy, wz) → 屏幕坐标 { x, y }
   * 严格遵循全局 2.5D 投影公式：visualY = wy - wz * 0.85
   */
  Camera.prototype.worldToScreen = function (wx, wy, wz) {
    var z = wz || 0;
    var projY = wy - z * Z_PROJ;
    return {
      x: (wx - this.x) * this.zoom + this.viewWidth * 0.5 + this.shakeOffsetX,
      y: (projY - this.y) * this.zoom + this.viewHeight * 0.5 + this.shakeOffsetY
    };
  };

  /**
   * 屏幕坐标 (sx, sy) → 世界地面坐标 (z = 0)
   */
  Camera.prototype.screenToWorld = function (sx, sy) {
    return {
      x: (sx - this.viewWidth * 0.5 - this.shakeOffsetX) / this.zoom + this.x,
      y: (sy - this.viewHeight * 0.5 - this.shakeOffsetY) / this.zoom + this.y
    };
  };

  /**
   * 将相机变换应用到 Canvas 2D 上下文（需在 ctx.save() 后调用）
   */
  Camera.prototype.applyTransform = function (ctx) {
    ctx.translate(
      this.viewWidth * 0.5 + this.shakeOffsetX,
      this.viewHeight * 0.5 + this.shakeOffsetY
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  };

  /**
   * 获取当前相机可视区域的世界坐标矩形（供小地图与裁剪使用）
   */
  Camera.prototype.getViewBounds = function () {
    var halfW = (this.viewWidth * 0.5) / this.zoom;
    var halfH = (this.viewHeight * 0.5) / this.zoom;
    return {
      left: this.x - halfW,
      top: this.y - halfH,
      right: this.x + halfW,
      bottom: this.y + halfH,
      width: halfW * 2,
      height: halfH * 2
    };
  };

  // 静态快捷代理，兼容直接调用 FAS.Camera.adjustZoom / addShake 等方式
  Camera.adjustZoom = function (delta) {
    return Camera.active ? Camera.active.adjustZoom(delta) : 0.85;
  };
  Camera.addShake = function (intensity, duration) {
    if (Camera.active) Camera.active.addShake(intensity, duration);
  };
  Camera.worldToScreen = function (wx, wy, wz) {
    return Camera.active ? Camera.active.worldToScreen(wx, wy, wz) : { x: wx, y: wy - (wz || 0) * Z_PROJ };
  };
  Camera.applyTransform = function (ctx) {
    if (Camera.active) Camera.active.applyTransform(ctx);
  };

  FAS.Camera = Camera;
})(window);
