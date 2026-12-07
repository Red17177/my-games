(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ==================== 全屏动态街机封面渲染器（开始界面专用） ====================
  function StartCoverRenderer(canvas) {
    this.canvas = canvas || null;
    this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    this.width = 960;
    this.height = 540;
    this.dpr = 1;

    this.time = 0;
    this.scrollFar = 0;
    this.scrollCity = 0;
    this.scrollHill = 0;
    this.scrollMid = 0;
    this.scrollRoad = 0;

    // 交互小彩蛋：点击封面奶蛙会开心弹跳一下并喷出金星
    this.heroHopY = 0;
    this.heroHopVy = 0;
    this.heroSquashX = 1;
    this.heroSquashY = 1;
    this.heroRect = { x: 0, y: 0, w: 0, h: 0 };

    // 脚下扬尘、动感速度线、路边珍珠粒子池
    this.dusts = [];
    this.sparkles = [];
    this.speedLines = [];
    this.clouds = [];
    this.midProps = [];
    this.roadPearls = [];
    this._lastStrideSign = 1;

    this._initSceneObjects();
    this.resize();
  }

  StartCoverRenderer.prototype._initSceneObjects = function () {
    // 蓬松多层白云
    this.clouds = [
      { rx: 0.08, ry: 0.13, scale: 1.05, speed: 16, layer: 0 },
      { rx: 0.34, ry: 0.09, scale: 0.78, speed: 12, layer: 0 },
      { rx: 0.62, ry: 0.16, scale: 1.18, speed: 20, layer: 1 },
      { rx: 0.88, ry: 0.11, scale: 0.88, speed: 15, layer: 0 },
      { rx: 0.21, ry: 0.24, scale: 0.64, speed: 24, layer: 1 },
      { rx: 0.77, ry: 0.27, scale: 0.72, speed: 26, layer: 1 }
    ];

    // 路边中景道具（树木、灌木、路牌循环）
    this.midProps = [
      { offset: 0, kind: 'tree', scale: 1.05, tint: 0 },
      { offset: 145, kind: 'bush', scale: 0.92, tint: 1 },
      { offset: 255, kind: 'sign_arrow', scale: 1.0, tint: 0 },
      { offset: 390, kind: 'tree', scale: 1.18, tint: 1 },
      { offset: 520, kind: 'bush', scale: 1.05, tint: 0 },
      { offset: 645, kind: 'sign_mile', scale: 1.0, tint: 0 },
      { offset: 790, kind: 'tree', scale: 0.96, tint: 2 },
      { offset: 930, kind: 'bush', scale: 0.86, tint: 1 },
      { offset: 1060, kind: 'sign_frog', scale: 1.0, tint: 0 },
      { offset: 1190, kind: 'tree', scale: 1.12, tint: 0 }
    ];
    this.midLoopSpan = 1340;

    // 高速动感速度线
    for (var i = 0; i < 14; i++) {
      this.speedLines.push({
        x: Math.random() * 1400,
        ry: 0.34 + Math.random() * 0.62,
        len: 55 + Math.random() * 125,
        speed: 580 + Math.random() * 440,
        alpha: 0.18 + Math.random() * 0.34,
        warm: i % 3 === 0
      });
    }

    // 前方公路上弹跳的珍珠/奶糖诱饵
    for (var p = 0; p < 3; p++) {
      this.roadPearls.push({
        phase: p * 0.33,
        bobSeed: p * 2.1
      });
    }
  };

  StartCoverRenderer.prototype.resize = function () {
    if (!this.canvas) return;
    var parent = this.canvas.parentElement;
    var cssW = (parent && parent.clientWidth) || global.innerWidth || 960;
    var cssH = (parent && parent.clientHeight) || global.innerHeight || 540;
    if (cssW < 10 || cssH < 10) return;

    this.dpr = Math.min(global.devicePixelRatio || 1, 2);
    this.width = cssW;
    this.height = cssH;

    var targetW = Math.round(cssW * this.dpr);
    var targetH = Math.round(cssH * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  };

  StartCoverRenderer.prototype.triggerHeroHop = function (clientX, clientY) {
    if (!this.canvas) return false;
    var rect = this.canvas.getBoundingClientRect();
    var px = clientX - rect.left;
    var py = clientY - rect.top;
    var hr = this.heroRect;
    var pad = 26;
    if (
      px >= hr.x - pad &&
      px <= hr.x + hr.w + pad &&
      py >= hr.y - pad &&
      py <= hr.y + hr.h + pad
    ) {
      if (this.heroHopY > -14) {
        this.heroHopVy = -520;
        this.heroSquashX = 0.86;
        this.heroSquashY = 1.18;
        this._spawnSparkles(hr.x + hr.w * 0.52, hr.y + hr.h * 0.42, 12);
        if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
        if (NR.Audio && NR.Audio.playJump) NR.Audio.playJump(false);
      }
      return true;
    }
    return false;
  };

  StartCoverRenderer.prototype._spawnDust = function (x, y, scale, speedBoost) {
    if (this.dusts.length > 42) return;
    var s = scale || 1;
    for (var i = 0; i < 2; i++) {
      this.dusts.push({
        x: x + (Math.random() - 0.5) * 14 * s,
        y: y - (2 + Math.random() * 8) * s,
        vx: -(190 + Math.random() * 140) * (speedBoost || 1),
        vy: -(22 + Math.random() * 44) * s,
        r: (6 + Math.random() * 8) * s,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.24
      });
    }
  };

  StartCoverRenderer.prototype._spawnSparkles = function (x, y, count) {
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var spd = 90 + Math.random() * 170;
      this.sparkles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd - 60,
        vy: Math.sin(ang) * spd - 50,
        r: 3 + Math.random() * 4.5,
        color: i % 2 === 0 ? '#FFE458' : '#FFFFFF',
        life: 0,
        maxLife: 0.45 + Math.random() * 0.28
      });
    }
  };

  StartCoverRenderer.prototype.update = function (dt) {
    var step = Math.min(0.05, Math.max(0, dt || 0));
    this.time += step;

    // 多层视差高速推进
    this.scrollFar += 26 * step;
    this.scrollCity += 54 * step;
    this.scrollHill += 105 * step;
    this.scrollMid += 295 * step;
    this.scrollRoad += 640 * step;

    // 蓬松白云飘动
    var w = Math.max(320, this.width);
    for (var c = 0; c < this.clouds.length; c++) {
      var cl = this.clouds[c];
      cl.rx -= (cl.speed * step) / (w + 260);
      if (cl.rx < -0.22) {
        cl.rx = 1.22;
      }
    }

    // 动感速度线滚动
    for (var s = 0; s < this.speedLines.length; s++) {
      var sl = this.speedLines[s];
      sl.x -= sl.speed * step;
      if (sl.x + sl.len < -20) {
        sl.x = w + 30 + Math.random() * 260;
        sl.ry = 0.34 + Math.random() * 0.62;
        sl.len = 55 + Math.random() * 135;
      }
    }

    // 主角点击弹跳物理
    if (this.heroHopY < 0 || this.heroHopVy < 0) {
      this.heroHopVy += 1550 * step;
      this.heroHopY += this.heroHopVy * step;
      if (this.heroHopY >= 0) {
        this.heroHopY = 0;
        this.heroHopVy = 0;
        this.heroSquashX = 1.16;
        this.heroSquashY = 0.86;
        this._spawnDust(this.heroRect.x + this.heroRect.w * 0.45, this.heroRect.y + this.heroRect.h, 1.35, 1.1);
      }
    }
    this.heroSquashX = lerp(this.heroSquashX, 1, Math.min(1, step * 11));
    this.heroSquashY = lerp(this.heroSquashY, 1, Math.min(1, step * 11));

    // 根据主奔跑步态周期自动触发脚下扬尘
    var strideSign = Math.sin(this.time * 13.5) >= 0 ? 1 : -1;
    if (strideSign !== this._lastStrideSign && this.heroRect.w > 0 && this.heroHopY > -6) {
      this._lastStrideSign = strideSign;
      var dustScale = clamp(this.heroRect.h / 180, 0.72, 1.35);
      this._spawnDust(
        this.heroRect.x + this.heroRect.w * 0.38,
        this.heroRect.y + this.heroRect.h - 2,
        dustScale,
        1.0
      );
    }

    // 更新扬尘粒子
    for (var d = this.dusts.length - 1; d >= 0; d--) {
      var dp = this.dusts[d];
      dp.life += step;
      dp.x += dp.vx * step;
      dp.y += dp.vy * step;
      dp.vy *= 0.94;
      dp.r += 24 * step;
      if (dp.life >= dp.maxLife) {
        this.dusts.splice(d, 1);
      }
    }

    // 更新星光粒子
    for (var k = this.sparkles.length - 1; k >= 0; k--) {
      var sp = this.sparkles[k];
      sp.life += step;
      sp.x += sp.vx * step;
      sp.y += sp.vy * step;
      sp.vy += 320 * step;
      if (sp.life >= sp.maxLife) {
        this.sparkles.splice(k, 1);
      }
    }
  };

  StartCoverRenderer.prototype._computeLayout = function () {
    var W = this.width;
    var H = this.height;
    var isPortrait = H > W * 1.05;
    var isShortLandscape = !isPortrait && H <= 520;

    // 严格保证中部无遮挡舞台（顶部 ~25% 留给标题+纪录，底部 ~23% 留给超大果冻按钮）
    var horizonY = isPortrait ? H * 0.50 : isShortLandscape ? H * 0.47 : H * 0.50;
    var roadTopY = horizonY + clamp(H * 0.055, 22, 42);
    var heroFootY = isPortrait ? H * 0.715 : isShortLandscape ? H * 0.74 : H * 0.735;

    var heroH;
    if (isPortrait) {
      heroH = clamp(Math.min(W * 0.54, H * 0.34), 132, 248);
    } else if (isShortLandscape) {
      heroH = clamp(H * 0.44, 118, 210);
    } else {
      heroH = clamp(Math.min(H * 0.40, W * 0.28), 168, 286);
    }
    var heroW = heroH * (56 / 66);

    // 主角偏视觉中右一点，左侧留出空间给 2~3 只跟班小奶蛙追跑
    var heroCx = isPortrait ? W * 0.57 : W * 0.54;

    return {
      W: W,
      H: H,
      isPortrait: isPortrait,
      isShortLandscape: isShortLandscape,
      horizonY: horizonY,
      roadTopY: roadTopY,
      heroFootY: heroFootY,
      heroW: heroW,
      heroH: heroH,
      heroCx: heroCx
    };
  };

  StartCoverRenderer.prototype.render = function () {
    if (!this.ctx || !this.canvas) return;
    var ctx = this.ctx;
    var layout = this._computeLayout();
    var W = layout.W;
    var H = layout.H;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. 通透渐变晴空 + 温暖阳光 + 蓬松白云
    this._drawSkyAndClouds(ctx, layout);

    // 2. 远景虚化山林与糖果城市剪影 + 翠绿丘陵
    this._drawFarMountainsAndCity(ctx, layout);

    // 3. 中景路边草地、护栏、树木与疾驰路牌
    this._drawMidRoadside(ctx, layout);

    // 4. 近景高速灰蓝公路 + 醒目橙黄色路面标线 + 前方珍珠
    this._drawHighway(ctx, layout);

    // 5. 脚下扬尘与奔跑奶蛙军团（2~3 只跟班小奶蛙 + C 位大尺寸主角特写）
    this._drawDustParticles(ctx);
    this._drawFrogSquad(ctx, layout);
    this._drawSparkleParticles(ctx);

    // 6. 高速动感速度线（营造“立刻要冲出去”的街机爆发力）
    this._drawSpeedLines(ctx, layout);

    ctx.restore();
  };

  // -------------------- 1. 渐变晴空、阳光光束、蓬松白云 --------------------
  StartCoverRenderer.prototype._drawSkyAndClouds = function (ctx, L) {
    var W = L.W;
    var horizonY = L.horizonY;

    var skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 35);
    skyGrad.addColorStop(0, '#29A4FF');
    skyGrad.addColorStop(0.38, '#6BCEFF');
    skyGrad.addColorStop(0.76, '#BCEEFF');
    skyGrad.addColorStop(1, '#FFF3CE');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 40);

    // 右上柔和太阳光晕与轻微旋转光芒
    var sunX = W * 0.84;
    var sunY = horizonY * 0.34;
    var sunR = clamp(Math.min(W, L.H) * 0.14, 48, 105);

    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(this.time * 0.08);
    var rayCount = 10;
    for (var r = 0; r < rayCount; r++) {
      var ang = (Math.PI * 2 * r) / rayCount;
      ctx.fillStyle = 'rgba(255, 250, 214, 0.10)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sunR * 2.8, ang - 0.11, ang + 0.11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    var sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.12, sunX, sunY, sunR * 1.8);
    sunGlow.addColorStop(0, 'rgba(255, 253, 232, 0.92)');
    sunGlow.addColorStop(0.32, 'rgba(255, 240, 168, 0.45)');
    sunGlow.addColorStop(1, 'rgba(255, 240, 168, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // 蓬松 3D 棉花糖白云
    for (var i = 0; i < this.clouds.length; i++) {
      var cl = this.clouds[i];
      var cx = cl.rx * W;
      var cy = cl.ry * L.H;
      var sc = cl.scale * clamp(W / 960, 0.68, 1.18);
      this._drawPuffyCloud(ctx, cx, cy, sc, cl.layer === 1 ? 0.94 : 0.76);
    }
  };

  StartCoverRenderer.prototype._drawPuffyCloud = function (ctx, x, y, s, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;

    // 柔和蓝白阴影底座
    ctx.fillStyle = '#DDF3FF';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-58, -4, 116, 26, 13) : ctx.rect(-58, -4, 116, 26);
    ctx.fill();

    // 蓬松纯白云团
    var cg = ctx.createLinearGradient(0, -34, 0, 22);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.75, '#F6FCFF');
    cg.addColorStop(1, '#DCF1FF');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(-32, 4, 20, 0, Math.PI * 2);
    ctx.arc(-8, -10, 28, 0, Math.PI * 2);
    ctx.arc(22, -4, 23, 0, Math.PI * 2);
    ctx.arc(42, 7, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // -------------------- 2. 远景虚化山林 + 城市剪影 + 柔和丘陵 --------------------
  StartCoverRenderer.prototype._drawFarMountainsAndCity = function (ctx, L) {
    var W = L.W;
    var hy = L.horizonY;

    // 2a. 最远层空气透视蓝绿山脉
    var mSpan = 420;
    var mOff = -(this.scrollFar % mSpan);
    var mGrad = ctx.createLinearGradient(0, hy - 125, 0, hy + 10);
    mGrad.addColorStop(0, '#77BCE0');
    mGrad.addColorStop(0.65, '#9BD4EE');
    mGrad.addColorStop(1, '#CBEBF8');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.moveTo(-20, hy + 12);
    for (var mx = mOff - mSpan; mx <= W + mSpan; mx += mSpan) {
      ctx.quadraticCurveTo(mx + mSpan * 0.26, hy - 116, mx + mSpan * 0.52, hy - 44);
      ctx.quadraticCurveTo(mx + mSpan * 0.78, hy - 94, mx + mSpan, hy - 22);
    }
    ctx.lineTo(W + 20, hy + 12);
    ctx.closePath();
    ctx.fill();

    // 2b. 远景虚化糖果都市与奶瓶塔剪影
    var cSpan = 520;
    var cOff = -(this.scrollCity % cSpan);
    var buildings = [
      { x: 18, w: 38, h: 64, dome: false },
      { x: 62, w: 28, h: 86, dome: true },
      { x: 102, w: 50, h: 52, dome: false },
      { x: 168, w: 32, h: 74, dome: false },
      { x: 222, w: 46, h: 96, dome: true },
      { x: 282, w: 40, h: 56, dome: false },
      { x: 344, w: 34, h: 78, dome: false },
      { x: 392, w: 52, h: 60, dome: false },
      { x: 458, w: 36, h: 82, dome: true }
    ];

    ctx.save();
    ctx.fillStyle = 'rgba(116, 179, 212, 0.52)';
    for (var base = cOff - cSpan; base <= W + cSpan; base += cSpan) {
      for (var b = 0; b < buildings.length; b++) {
        var bd = buildings[b];
        var bx = base + bd.x;
        if (bx + bd.w < -10 || bx > W + 10) continue;
        var by = hy - bd.h + 8;
        ctx.fillRect(bx, by, bd.w, bd.h + 10);
        if (bd.dome) {
          ctx.beginPath();
          ctx.arc(bx + bd.w * 0.5, by, bd.w * 0.46, Math.PI, 0);
          ctx.fill();
        }
        // 柔和阳光窗格点缀
        ctx.fillStyle = 'rgba(255, 250, 224, 0.32)';
        for (var wy = by + 10; wy < hy - 14; wy += 14) {
          ctx.fillRect(bx + 7, wy, bd.w - 14, 4);
        }
        ctx.fillStyle = 'rgba(116, 179, 212, 0.52)';
      }
    }
    ctx.restore();

    // 2c. 中远翠绿山坡丘陵（带阳光柔和渐变）
    var hSpan = 360;
    var hOff = -(this.scrollHill % hSpan);
    var hillGrad = ctx.createLinearGradient(0, hy - 56, 0, hy + 24);
    hillGrad.addColorStop(0, '#7EDE7C');
    hillGrad.addColorStop(0.55, '#59C268');
    hillGrad.addColorStop(1, '#3FA356');
    ctx.fillStyle = hillGrad;
    ctx.beginPath();
    ctx.moveTo(-20, hy + 28);
    for (var hx = hOff - hSpan; hx <= W + hSpan; hx += hSpan) {
      ctx.quadraticCurveTo(hx + hSpan * 0.25, hy - 48, hx + hSpan * 0.5, hy - 12);
      ctx.quadraticCurveTo(hx + hSpan * 0.78, hy - 38, hx + hSpan, hy - 6);
    }
    ctx.lineTo(W + 20, hy + 28);
    ctx.closePath();
    ctx.fill();
  };

  // -------------------- 3. 中景草地、公路护栏、树木与疾驰路牌 --------------------
  StartCoverRenderer.prototype._drawMidRoadside = function (ctx, L) {
    var W = L.W;
    var hy = L.horizonY;
    var roadTopY = L.roadTopY;

    // 路边翠绿草坪带
    var grassGrad = ctx.createLinearGradient(0, hy - 2, 0, roadTopY + 6);
    grassGrad.addColorStop(0, '#85DF68');
    grassGrad.addColorStop(0.55, '#59C45A');
    grassGrad.addColorStop(1, '#3D9F4A');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, hy - 2, W, roadTopY - hy + 10);

    // 疾驰而过的树木、灌木、路牌
    var span = this.midLoopSpan;
    var baseOff = -(this.scrollMid % span);
    var propScaleBase = clamp(L.H / 620, 0.72, 1.15);

    for (var loop = baseOff - span; loop <= W + span; loop += span) {
      for (var i = 0; i < this.midProps.length; i++) {
        var pr = this.midProps[i];
        var px = loop + pr.offset;
        if (px < -120 || px > W + 120) continue;
        var sc = pr.scale * propScaleBase;
        var py = roadTopY - 4;
        if (pr.kind === 'tree') {
          this._drawClayTree(ctx, px, py, sc, pr.tint);
        } else if (pr.kind === 'bush') {
          this._drawClayBush(ctx, px, py + 2, sc, pr.tint);
        } else {
          this._drawRoadSign(ctx, px, py + 1, sc, pr.kind);
        }
      }
    }

    // 高速路白色奶油护栏与立柱
    var railY = roadTopY - 9;
    var postStep = 64;
    var postOff = -(this.scrollMid * 1.15) % postStep;
    ctx.fillStyle = '#B8C5D4';
    for (var rx = postOff - postStep; rx <= W + postStep; rx += postStep) {
      ctx.fillRect(rx - 2.5, railY - 4, 5, 13);
    }
    var railGrad = ctx.createLinearGradient(0, railY - 6, 0, railY + 2);
    railGrad.addColorStop(0, '#FFFFFF');
    railGrad.addColorStop(0.65, '#E4ECF5');
    railGrad.addColorStop(1, '#B8C8DA');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, railY - 6, W, 7);
  };

  StartCoverRenderer.prototype._drawClayTree = function (ctx, x, footY, s, tint) {
    ctx.save();
    ctx.translate(x, footY);
    ctx.scale(s, s);

    // 树影
    ctx.fillStyle = 'rgba(35, 92, 45, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 1, 24, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 哑光焦糖树干
    var trunkGrad = ctx.createLinearGradient(-7, -42, 8, 0);
    trunkGrad.addColorStop(0, '#A97142');
    trunkGrad.addColorStop(1, '#6E4524');
    ctx.fillStyle = trunkGrad;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-4.5, -42);
    ctx.lineTo(4.5, -42);
    ctx.lineTo(6.5, 0);
    ctx.closePath();
    ctx.fill();

    // 蓬松多层粘土树冠（无硬黑边）
    var palettes = [
      ['#A9EE74', '#58C456', '#339441'],
      ['#C2F47A', '#6BD15D', '#3FA449'],
      ['#98E685', '#47B868', '#298A4E']
    ];
    var pal = palettes[tint % palettes.length];
    var puffs = [
      { cx: -16, cy: -44, r: 18 },
      { cx: 16, cy: -43, r: 17 },
      { cx: 0, cy: -60, r: 24 }
    ];
    for (var i = 0; i < puffs.length; i++) {
      var pf = puffs[i];
      var g = ctx.createRadialGradient(pf.cx - pf.r * 0.3, pf.cy - pf.r * 0.35, 2, pf.cx, pf.cy, pf.r * 1.15);
      g.addColorStop(0, pal[0]);
      g.addColorStop(0.55, pal[1]);
      g.addColorStop(1, pal[2]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pf.cx, pf.cy, pf.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  StartCoverRenderer.prototype._drawClayBush = function (ctx, x, footY, s, tint) {
    ctx.save();
    ctx.translate(x, footY);
    ctx.scale(s, s);
    var g = ctx.createRadialGradient(-6, -16, 3, 0, -10, 26);
    g.addColorStop(0, tint ? '#B7F57D' : '#96E877');
    g.addColorStop(0.6, tint ? '#5CC65A' : '#4AB958');
    g.addColorStop(1, '#318D42');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(-14, -8, 12, 0, Math.PI * 2);
    ctx.arc(0, -14, 16, 0, Math.PI * 2);
    ctx.arc(15, -7, 11, 0, Math.PI * 2);
    ctx.fill();

    // 小花点缀
    ctx.fillStyle = tint ? '#FFF275' : '#FF99B8';
    ctx.beginPath();
    ctx.arc(-6, -15, 2.8, 0, Math.PI * 2);
    ctx.arc(9, -11, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  StartCoverRenderer.prototype._drawRoadSign = function (ctx, x, footY, s, kind) {
    ctx.save();
    ctx.translate(x, footY);
    ctx.scale(s, s);

    // 路牌杆
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-2.5, -52, 5, 52);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(0.5, -52, 2, 52);

    if (kind === 'sign_arrow') {
      // 活力橙黄冲刺箭头路牌
      ctx.fillStyle = '#FFB703';
      ctx.beginPath();
      ctx.moveTo(-22, -52);
      ctx.lineTo(14, -52);
      ctx.lineTo(25, -40);
      ctx.lineTo(14, -28);
      ctx.lineTo(-22, -28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // 白色前进双箭头 >>
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -45);
      ctx.lineTo(-3, -40);
      ctx.lineTo(-10, -35);
      ctx.moveTo(2, -45);
      ctx.lineTo(9, -40);
      ctx.lineTo(2, -35);
      ctx.stroke();
    } else if (kind === 'sign_mile') {
      // 绿色高速里程牌
      ctx.fillStyle = '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-28, -56, 56, 26, 6) : ctx.rect(-28, -56, 56, 26);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('奶蛙大道 →', 0, -42.5);
    } else {
      // 黄色菱形“注意奶蛙出没”路牌
      ctx.save();
      ctx.translate(0, -44);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#FFD94A';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-14, -14, 28, 28);
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.restore();

      // 简化萌蛙剪影点
      ctx.fillStyle = '#6E4725';
      ctx.beginPath();
      ctx.arc(0, -43, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#89CCA0';
      ctx.beginPath();
      ctx.arc(-2, -45, 2, 0, Math.PI * 2);
      ctx.arc(2, -45, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // -------------------- 4. 高速灰蓝公路 + 醒目橙黄标线 + 前方珍珠 --------------------
  StartCoverRenderer.prototype._drawHighway = function (ctx, L) {
    var W = L.W;
    var H = L.H;
    var roadTopY = L.roadTopY;
    var roadH = H - roadTopY + 10;

    // 路肩浅灰白水泥边
    ctx.fillStyle = '#DFE6EE';
    ctx.fillRect(0, roadTopY, W, 9);
    ctx.fillStyle = '#BDC9D8';
    ctx.fillRect(0, roadTopY + 7, W, 4);

    // 标志性阳光灰蓝公路（呼应参考图公路色调，更通透清爽）
    var roadGrad = ctx.createLinearGradient(0, roadTopY + 10, 0, H);
    roadGrad.addColorStop(0, '#8FA2B8');
    roadGrad.addColorStop(0.32, '#7B8FA6');
    roadGrad.addColorStop(0.72, '#687C94');
    roadGrad.addColorStop(1, '#53657C');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadTopY + 10, W, roadH);

    // 公路顶边清爽白实线
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(0, roadTopY + 16, W, 3.5);

    // 高速掠过的路面沥青微纹理与动态流光
    var grainSpan = 220;
    var grainOff = -(this.scrollRoad % grainSpan);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (var gx = grainOff - grainSpan; gx <= W + grainSpan; gx += grainSpan) {
      ctx.fillRect(gx + 18, roadTopY + roadH * 0.19, 44, 2.5);
      ctx.fillRect(gx + 112, roadTopY + roadH * 0.42, 62, 3);
      ctx.fillRect(gx + 60, roadTopY + roadH * 0.74, 78, 3.5);
    }
    ctx.fillStyle = 'rgba(42, 56, 74, 0.14)';
    for (var gx2 = grainOff - grainSpan; gx2 <= W + grainSpan; gx2 += grainSpan) {
      ctx.fillRect(gx2 + 75, roadTopY + roadH * 0.28, 52, 2.5);
      ctx.fillRect(gx2 + 150, roadTopY + roadH * 0.62, 68, 3);
    }

    // 醒目橙黄色公路主标线（位于奶蛙奔跑脚下车道，高速向后飞掠！）
    var stripeY = L.heroFootY + clamp(L.heroH * 0.045, 5, 13);
    var stripeH = clamp(L.H * 0.020, 8, 14);
    var dashW = clamp(W * 0.12, 76, 136);
    var gapW = dashW * 0.68;
    var unitW = dashW + gapW;
    var dashOff = -(this.scrollRoad * 1.06) % unitW;

    // 柔和橙黄反光底带
    ctx.save();
    ctx.fillStyle = 'rgba(255, 168, 28, 0.20)';
    ctx.fillRect(0, stripeY - 4, W, stripeH + 8);

    // 斜切动感橙黄高速虚线标线
    var stripeGrad = ctx.createLinearGradient(0, stripeY, 0, stripeY + stripeH);
    stripeGrad.addColorStop(0, '#FFD447');
    stripeGrad.addColorStop(0.5, '#FF9E1B');
    stripeGrad.addColorStop(1, '#E8760C');
    ctx.fillStyle = stripeGrad;

    for (var sx = dashOff - unitW; sx <= W + unitW; sx += unitW) {
      ctx.beginPath();
      ctx.moveTo(sx + 10, stripeY);
      ctx.lineTo(sx + dashW + 10, stripeY);
      ctx.lineTo(sx + dashW, stripeY + stripeH);
      ctx.lineTo(sx, stripeY + stripeH);
      ctx.closePath();
      ctx.fill();

      // 标线顶部微亮高光条
      ctx.fillStyle = 'rgba(255, 250, 210, 0.45)';
      ctx.fillRect(sx + 11, stripeY + 1.2, dashW - 4, 2);
      ctx.fillStyle = stripeGrad;
    }

    // 底部近景白虚线（增强纵深与底部层次）
    var botLineY = Math.min(H - 18, stripeY + Math.max(46, roadH * 0.44));
    var botUnit = 140;
    var botOff = -(this.scrollRoad * 1.28) % botUnit;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    for (var bx = botOff - botUnit; bx <= W + botUnit; bx += botUnit) {
      ctx.fillRect(bx, botLineY, 64, 4);
    }
    ctx.restore();

    // 公路右侧前方弹跳的闪亮珍珠（诱惑奶蛙向前狂奔！）
    var heroRightEdge = L.heroCx + L.heroW * 0.48;
    if (W - heroRightEdge > 85) {
      var trackLen = W - heroRightEdge + 60;
      for (var p = 0; p < this.roadPearls.length; p++) {
        var rp = this.roadPearls[p];
        var prog = (this.time * 0.58 + rp.phase) % 1;
        var px = W + 30 - prog * trackLen;
        if (px < heroRightEdge + 8) continue;
        var bob = Math.abs(Math.sin(this.time * 5.2 + rp.bobSeed)) * 12;
        var py = L.heroFootY - L.heroH * 0.22 - bob;
        var pr = clamp(L.heroH * 0.062, 8, 14);
        this._drawGlossyPearl(ctx, px, py, pr);
      }
    }
  };

  StartCoverRenderer.prototype._drawGlossyPearl = function (ctx, x, y, r) {
    ctx.save();
    // 地面小影
    ctx.fillStyle = 'rgba(38, 48, 62, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 1.6, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 金色珍珠光晕
    var glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.9);
    glow.addColorStop(0, 'rgba(255, 232, 128, 0.58)');
    glow.addColorStop(1, 'rgba(255, 232, 128, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // 焦糖奶珍珠本体
    var pg = ctx.createRadialGradient(x - r * 0.32, y - r * 0.35, r * 0.12, x, y, r);
    pg.addColorStop(0, '#FFF5C0');
    pg.addColorStop(0.38, '#FFBE3B');
    pg.addColorStop(0.82, '#C86A1B');
    pg.addColorStop(1, '#78350F');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // 晶莹高光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.32, r * 0.28, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // -------------------- 5. 奔跑奶蛙军团（直接复用 NR.Assets.drawRunnerNaigua） --------------------
  StartCoverRenderer.prototype._drawFrogSquad = function (ctx, L) {
    var drawRunner = NR.Assets && NR.Assets.drawRunnerNaigua;
    if (!drawRunner) return;

    var heroW = L.heroW;
    var heroH = L.heroH;
    var heroCx = L.heroCx;
    var heroFootY = L.heroFootY;
    var basePhase = this.time * 13.5;

    // 2~3 只跟班小奶蛙在后方分层次追跑，呼应“越跑越多”核心玩法
    var gapScale = L.isPortrait ? 0.76 : 0.94;
    var followers = [
      { dx: -heroW * 1.78 * gapScale, dy: -heroH * 0.09, scale: 0.42, phaseOff: -3.9, speedMul: 1.09 },
      { dx: -heroW * 1.28 * gapScale, dy: heroH * 0.045, scale: 0.50, phaseOff: -2.5, speedMul: 1.05 },
      { dx: -heroW * 0.84 * gapScale, dy: -heroH * 0.035, scale: 0.58, phaseOff: -1.35, speedMul: 1.02 }
    ];

    for (var i = 0; i < followers.length; i++) {
      var f = followers[i];
      var fw = heroW * f.scale;
      var fh = heroH * f.scale;
      var fCx = heroCx + f.dx;
      if (fCx + fw * 0.6 < 0) continue; // 极窄屏超出左边界则自然裁剪跳过
      var fFootY = heroFootY + f.dy;
      var fx = fCx - fw * 0.5;
      var fy = fFootY - fh;
      var fPhase = basePhase * f.speedMul + f.phaseOff;

      // 跟班脚下轻量扬尘点缀
      var dustPulse = (Math.sin(fPhase * 2) + 1) * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 248, 232, ' + (0.28 + dustPulse * 0.2) + ')';
      ctx.beginPath();
      ctx.arc(fCx - fw * 0.28 - dustPulse * 12, fFootY - 4, 5 + dustPulse * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawRunner(ctx, fx, fy, fw, fh, fPhase, {
        inAir: false,
        drawShadow: true,
        showAura: false
      });
    }

    // C 位大尺寸主角特写：原有的奔跑奶蛙全力摆臂狂奔！
    var hx = heroCx - heroW * 0.5;
    var hy = heroFootY - heroH + this.heroHopY;
    this.heroRect = { x: hx, y: hy, w: heroW, h: heroH };

    // 主角接地柔影（跳跃时自动变小变淡）
    var airRatio = clamp(-this.heroHopY / 110, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(34, 45, 62, ' + (0.30 * (1 - airRatio * 0.55)) + ')';
    ctx.beginPath();
    ctx.ellipse(
      heroCx + 4,
      heroFootY + 4,
      heroW * (0.42 - airRatio * 0.12),
      heroH * (0.055 - airRatio * 0.015),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // 围绕脚底锚点施加微弹性挤压拉伸
    ctx.save();
    ctx.translate(heroCx, heroFootY + this.heroHopY);
    ctx.scale(this.heroSquashX, this.heroSquashY);
    ctx.translate(-heroCx, -(heroFootY + this.heroHopY));

    drawRunner(ctx, hx, hy, heroW, heroH, basePhase, {
      inAir: this.heroHopY < -6,
      drawShadow: false,
      showAura: true
    });
    ctx.restore();
  };

  StartCoverRenderer.prototype._drawDustParticles = function (ctx) {
    for (var i = 0; i < this.dusts.length; i++) {
      var p = this.dusts[i];
      var t = p.life / p.maxLife;
      var alpha = (1 - t) * 0.62;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 250, 238, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  StartCoverRenderer.prototype._drawSparkleParticles = function (ctx) {
    for (var i = 0; i < this.sparkles.length; i++) {
      var sp = this.sparkles[i];
      var t = sp.life / sp.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // -------------------- 6. 动感速度线 --------------------
  StartCoverRenderer.prototype._drawSpeedLines = function (ctx, L) {
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < this.speedLines.length; i++) {
      var sl = this.speedLines[i];
      var y = sl.ry * L.H;
      var grad = ctx.createLinearGradient(sl.x, y, sl.x + sl.len, y);
      if (sl.warm) {
        grad.addColorStop(0, 'rgba(255, 240, 148, 0)');
        grad.addColorStop(0.35, 'rgba(255, 236, 130, ' + sl.alpha.toFixed(2) + ')');
        grad.addColorStop(1, 'rgba(255, 236, 130, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.35, 'rgba(255, 255, 255, ' + sl.alpha.toFixed(2) + ')');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = sl.warm ? 2.6 : 2.0;
      ctx.beginPath();
      ctx.moveTo(sl.x, y);
      ctx.lineTo(sl.x + sl.len, y);
      ctx.stroke();
    }
    ctx.restore();
  };

  NR.StartCoverRenderer = StartCoverRenderer;
})(window);
