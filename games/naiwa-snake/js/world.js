(function (global) {
  'use strict';

  var Cfg = global.NaiwaSnakeConfig;
  var Sprites = global.NaiwaSprites;

  var grassPatternCanvas = null;

  function ensureGrassPattern() {
    if (grassPatternCanvas || typeof document === 'undefined') return grassPatternCanvas;
    var c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    var g = c.getContext('2d');
    if (g) {
      // 明亮暖阳奶油草坪棋盘格（彻底告别灰暗深绿底色）
      g.fillStyle = '#7DC466';
      g.fillRect(0, 0, 192, 192);
      g.fillStyle = '#87CE70';
      g.fillRect(0, 0, 96, 96);
      g.fillRect(96, 96, 96, 96);

      // 柔和日照草叶簇
      g.fillStyle = 'rgba(255, 252, 214, 0.18)';
      var tufts = [[26, 30], [136, 44], [52, 140], [156, 148]];
      for (var i = 0; i < tufts.length; i++) {
        var tx = tufts[i][0], ty = tufts[i][1];
        g.beginPath();
        g.ellipse(tx, ty, 6, 2.6, -0.35, 0, Math.PI * 2);
        g.ellipse(tx + 5, ty + 1, 5, 2.4, 0.35, 0, Math.PI * 2);
        g.fill();
      }

      // 手绘小白花与奶油小雏菊点缀
      var flowers = [[72, 26, '#FFFDF2'], [168, 86, '#FFF29C'], [32, 118, '#FFFDF2'], [116, 166, '#FFE8B6']];
      for (var f = 0; f < flowers.length; f++) {
        var fx = flowers[f][0], fy = flowers[f][1], fc = flowers[f][2];
        g.fillStyle = fc;
        for (var p = 0; p < 5; p++) {
          var a = (p / 5) * Math.PI * 2;
          g.beginPath();
          g.arc(fx + Math.cos(a) * 3.1, fy + Math.sin(a) * 3.1, 2.0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#F5B824';
        g.beginPath();
        g.arc(fx, fy, 1.7, 0, Math.PI * 2);
        g.fill();
      }
    }
    grassPatternCanvas = c;
    return c;
  }

  function World() {
    this.width = Cfg.ARENA_W;
    this.height = Cfg.ARENA_H;
    this.foods = [];
    this.stinkClouds = [];
    this.laughWaves = [];
    this.floatTexts = [];
    this.corpsePiles = [];
    this.pattern = null;
    this.reset();
  }

  World.prototype.reset = function () {
    this.foods = [];
    this.stinkClouds = [];
    this.laughWaves = [];
    this.floatTexts = [];
    this.corpsePiles = [];

    for (var i = 0; i < Cfg.MAX_NATURAL_FOOD; i++) {
      this.spawnRandomFood(Math.random() < 0.14 ? 'naidan' : 'naidou');
    }
    for (var j = 0; j < Cfg.MAX_POWER_ITEMS; j++) {
      this.spawnRandomPowerItem();
    }
  };

  World.prototype.spawnRandomFood = function (kind) {
    var def = Cfg.ITEMS[kind] || Cfg.ITEMS.naidou;
    var pad = 90;
    this.foods.push({
      kind: def.id,
      x: pad + Math.random() * (this.width - pad * 2),
      y: pad + Math.random() * (this.height - pad * 2),
      r: def.radius,
      spriteSize: def.spriteSize,
      score: def.score,
      growth: def.growth,
      phase: Math.random() * Math.PI * 2,
      fromCorpse: false,
      ttl: 0
    });
  };

  World.prototype.spawnRandomPowerItem = function () {
    var r = Math.random();
    var kind = r < 0.42 ? 'naicha' : (r < 0.78 ? 'naiping' : 'naishi');
    this.spawnRandomFood(kind);
  };

  World.prototype.spawnDrop = function (kind, x, y, fromCorpse) {
    var def = Cfg.ITEMS[kind] || Cfg.ITEMS.naidou;
    var cx = Math.max(40, Math.min(this.width - 40, x));
    var cy = Math.max(40, Math.min(this.height - 40, y));
    this.foods.push({
      kind: def.id,
      x: cx,
      y: cy,
      r: def.radius,
      spriteSize: def.spriteSize,
      score: def.score,
      growth: def.growth,
      phase: Math.random() * Math.PI * 2,
      fromCorpse: !!fromCorpse,
      ttl: fromCorpse ? 24 : 0
    });
  };

  World.prototype.spawnCorpseLoot = function (snake) {
    var pts = snake.segments;
    var step = Math.max(1, Math.floor(pts.length / 18));
    var count = 0;
    for (var i = 0; i < pts.length && count < 22; i += step) {
      var p = pts[i];
      var jitterX = (Math.random() - 0.5) * 34;
      var jitterY = (Math.random() - 0.5) * 34;
      var kind = (i % (step * 2) === 0) ? 'naidan' : 'naidou';
      this.spawnDrop(kind, p.x + jitterX, p.y + jitterY, true);
      count++;
    }
    if (pts.length > 0) {
      this.corpsePiles.push({ x: snake.x, y: snake.y, ttl: 16 });
    }
    this.addLaughWave(snake.x, snake.y, '哈哈哈爆蛋啦!');
  };

  World.prototype.spawnStinkCloud = function (x, y, ownerId) {
    if (this.stinkClouds.length > 38) this.stinkClouds.shift();
    this.stinkClouds.push({
      x: x,
      y: y,
      r: 42,
      ownerId: ownerId,
      life: 2.6,
      maxLife: 2.6
    });
  };

  World.prototype.addLaughWave = function (x, y, text) {
    if (this.laughWaves.length > 24) this.laughWaves.shift();
    this.laughWaves.push({
      x: x,
      y: y,
      r: 22,
      maxR: 115,
      alpha: 0.92,
      text: text || '哈哈哈'
    });
  };

  World.prototype.addFloatText = function (x, y, text, color) {
    if (this.floatTexts.length > 36) this.floatTexts.shift();
    this.floatTexts.push({
      x: x,
      y: y,
      text: text,
      color: color || '#FFE045',
      life: 1.15,
      maxLife: 1.15
    });
  };

  World.prototype.update = function (dt) {
    var naturalCount = 0;
    var powerCount = 0;
    for (var i = this.foods.length - 1; i >= 0; i--) {
      var f = this.foods[i];
      if (f.ttl > 0) {
        f.ttl -= dt;
        if (f.ttl <= 0) {
          this.foods.splice(i, 1);
          continue;
        }
      }
      if (f.kind === 'naidou' || f.kind === 'naidan') naturalCount++;
      else powerCount++;
    }

    while (naturalCount < Cfg.MAX_NATURAL_FOOD) {
      this.spawnRandomFood(Math.random() < 0.14 ? 'naidan' : 'naidou');
      naturalCount++;
    }
    while (powerCount < Cfg.MAX_POWER_ITEMS) {
      this.spawnRandomPowerItem();
      powerCount++;
    }

    for (var s = this.stinkClouds.length - 1; s >= 0; s--) {
      var c = this.stinkClouds[s];
      c.life -= dt;
      c.r += dt * 10;
      if (c.life <= 0) this.stinkClouds.splice(s, 1);
    }

    for (var w = this.laughWaves.length - 1; w >= 0; w--) {
      var lw = this.laughWaves[w];
      lw.r += dt * 150;
      lw.alpha = Math.max(0, 1 - lw.r / lw.maxR);
      if (lw.r >= lw.maxR) this.laughWaves.splice(w, 1);
    }

    for (var t = this.floatTexts.length - 1; t >= 0; t--) {
      var ft = this.floatTexts[t];
      ft.life -= dt;
      ft.y -= dt * 36;
      if (ft.life <= 0) this.floatTexts.splice(t, 1);
    }

    for (var p = this.corpsePiles.length - 1; p >= 0; p--) {
      this.corpsePiles[p].ttl -= dt;
      if (this.corpsePiles[p].ttl <= 0) this.corpsePiles.splice(p, 1);
    }
  };

  // 精绘 2D 软陶食物与道具（对应新版概念图：奶豆 / 金奶蛋 / 珍珠奶茶 / 奶瓶 / 金奶屎）
  function drawClayFoodItem(ctx, kind, x, y, size, time, phase) {
    var s = (size || 32) / 36;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    if (kind === 'naidou') {
      var bg = ctx.createRadialGradient(-3, -4, 1.5, 0, 0, 12);
      bg.addColorStop(0, '#FFFAD0');
      bg.addColorStop(0.55, '#FDE062');
      bg.addColorStop(1, '#DDA024');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 8.2, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 106, 18, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 240, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-3.2, -2.8, 3.2, 1.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'naidan') {
      var eg = ctx.createRadialGradient(-4, -5, 1.5, 0, 0, 15);
      eg.addColorStop(0, '#FFFCE0');
      eg.addColorStop(0.38, '#FFE164');
      eg.addColorStop(0.78, '#E6A622');
      eg.addColorStop(1, '#B37310');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 245, 0.8)';
      ctx.beginPath();
      ctx.ellipse(-3.6, -4.8, 2.8, 4.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'naicha') {
      ctx.strokeStyle = '#E5B98A';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(3, -10);
      ctx.lineTo(7, -19);
      ctx.stroke();
      var tg = ctx.createLinearGradient(-11, -10, 11, 13);
      tg.addColorStop(0, '#F5DEC2');
      tg.addColorStop(0.6, '#DDB082');
      tg.addColorStop(1, '#BA8654');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-11, -10);
      ctx.lineTo(11, -10);
      ctx.lineTo(8.5, 13);
      ctx.quadraticCurveTo(0, 15.5, -8.5, 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 82, 42, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#3B2314';
      [[-4.5, 9.5], [0, 10.5], [4.5, 9.5], [-2.5, 6.2], [2.5, 6.2]].forEach(function (d) {
        ctx.beginPath();
        ctx.arc(d[0], d[1], 1.9, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#FFF7EA';
      ctx.beginPath();
      ctx.ellipse(0, -10, 12, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'naiping') {
      var pg = ctx.createLinearGradient(-9, -6, 9, 13);
      pg.addColorStop(0, '#F4FBFF');
      pg.addColorStop(0.5, '#DDF0FA');
      pg.addColorStop(1, '#B4D6E8');
      ctx.fillStyle = pg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-9.5, -6, 19, 19, 6);
      else ctx.rect(-9.5, -6, 19, 19);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-7.5, 0.5, 15, 11, 4);
      else ctx.rect(-7.5, 0.5, 15, 11);
      ctx.fill();
      ctx.fillStyle = '#E8D5BA';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-7.5, -10.5, 15, 5.2, 2.5);
      else ctx.rect(-7.5, -10.5, 15, 5.2);
      ctx.fill();
      ctx.fillStyle = '#E2A968';
      ctx.beginPath();
      ctx.ellipse(0, -13.8, 3.8, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'naishi') {
      var sg = ctx.createRadialGradient(-4, -5, 2, 0, 2, 16);
      sg.addColorStop(0, '#FFF8B8');
      sg.addColorStop(0.45, '#F5C438');
      sg.addColorStop(0.85, '#C98A16');
      sg.addColorStop(1, '#96600A');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 7.5, 13.5, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 1.2, 10.2, 5.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -4.5, 6.6, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3.2, -7.2);
      ctx.quadraticCurveTo(0, -15, 4.2, -9.8);
      ctx.quadraticCurveTo(2.4, -6.5, -3.2, -7.2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 240, 0.78)';
      ctx.beginPath();
      ctx.ellipse(-3.5, 0.5, 2.4, 1.1, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (kind === 'naidan' || kind === 'naishi' || kind === 'naicha') {
      var tw = 0.55 + Math.sin(time * 7 + phase) * 0.45;
      ctx.fillStyle = 'rgba(255, 253, 224, ' + tw.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(10.5, -10.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  World.prototype.draw = function (ctx, camX, camY, viewW, viewH, time) {
    if (!this.pattern) {
      var patCanvas = ensureGrassPattern();
      if (patCanvas && ctx.createPattern) {
        this.pattern = ctx.createPattern(patCanvas, 'repeat');
      }
    }

    ctx.save();
    ctx.fillStyle = this.pattern || '#82C86B';
    ctx.fillRect(camX - 4, camY - 4, viewW + 8, viewH + 8);

    // 暖木奶油野餐围栏边界 + 柔和红白警戒线
    ctx.strokeStyle = '#6A4426';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, this.width - 18, this.height - 18);
    ctx.strokeStyle = '#FFF3D6';
    ctx.lineWidth = 8;
    ctx.strokeRect(9, 9, this.width - 18, this.height - 18);
    ctx.setLineDash([22, 18]);
    ctx.strokeStyle = '#FF6B57';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, this.width - 36, this.height - 36);
    ctx.setLineDash([]);

    // 立体卡通臭气云（奶屎喷射）
    for (var s = 0; s < this.stinkClouds.length; s++) {
      var sc = this.stinkClouds[s];
      if (sc.x + sc.r < camX || sc.x - sc.r > camX + viewW || sc.y + sc.r < camY || sc.y - sc.r > camY + viewH) continue;
      var alpha = (sc.life / sc.maxLife) * 0.56;
      var cg = ctx.createRadialGradient(sc.x - sc.r * 0.2, sc.y - sc.r * 0.2, sc.r * 0.1, sc.x, sc.y, sc.r);
      cg.addColorStop(0, 'rgba(210, 214, 68, ' + alpha.toFixed(3) + ')');
      cg.addColorStop(0.65, 'rgba(148, 162, 42, ' + (alpha * 0.75).toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(116, 134, 34, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 食物与道具（补全地面接触影 + 稀有道具柔光光环 + 统一 2D 软陶绘法）
    for (var i = 0; i < this.foods.length; i++) {
      var f = this.foods[i];
      if (f.x + 48 < camX || f.x - 48 > camX + viewW || f.y + 48 < camY || f.y - 48 > camY + viewH) continue;
      var bob = Math.sin(time * 4.2 + f.phase) * 3.2;
      var isPower = (f.kind === 'naicha' || f.kind === 'naiping' || f.kind === 'naishi');

      ctx.fillStyle = 'rgba(38, 72, 28, 0.22)';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y + f.r * 0.72, f.r * 0.92, f.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isPower || f.fromCorpse) {
        var pulse = 1 + Math.sin(time * 5 + f.phase) * 0.14;
        var ringCol = f.kind === 'naicha' ? 'rgba(255, 224, 130, 0.48)' : (f.kind === 'naiping' ? 'rgba(125, 211, 252, 0.52)' : (f.kind === 'naishi' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255, 244, 180, 0.34)'));
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = isPower ? 3 : 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y + bob, (f.r + 6) * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      drawClayFoodItem(ctx, f.kind, f.x, f.y + bob, f.spriteSize, time, f.phase);
    }

    // 笑声波纹
    for (var w = 0; w < this.laughWaves.length; w++) {
      var lw = this.laughWaves[w];
      if (Sprites) {
        Sprites.drawLaughWave(ctx, lw.x, lw.y, lw.r, lw.alpha, lw.text);
      }
    }

    // 飘字（带深色描边，阳光草地上清晰可读）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    for (var t = 0; t < this.floatTexts.length; t++) {
      var ft = this.floatTexts[t];
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife);
      ctx.strokeStyle = 'rgba(28, 44, 18, 0.78)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  };

  global.NaiwaSnakeWorld = World;
})(window);
