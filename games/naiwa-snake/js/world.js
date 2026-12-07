(function (global) {
  'use strict';

  var Cfg = global.NaiwaSnakeConfig;
  var Sprites = global.NaiwaSprites;

  var grassPatternCanvas = null;

  function ensureGrassPattern() {
    if (grassPatternCanvas || typeof document === 'undefined') return grassPatternCanvas;
    var c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    var g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#1d4426';
      g.fillRect(0, 0, 160, 160);
      g.fillStyle = '#234f2d';
      g.fillRect(0, 0, 80, 80);
      g.fillRect(80, 80, 80, 80);
      g.fillStyle = 'rgba(137, 204, 160, 0.08)';
      g.beginPath();
      g.arc(28, 34, 3, 0, Math.PI * 2);
      g.arc(118, 122, 3.5, 0, Math.PI * 2);
      g.arc(124, 42, 2.5, 0, Math.PI * 2);
      g.arc(42, 126, 2.5, 0, Math.PI * 2);
      g.fill();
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

  World.prototype.draw = function (ctx, camX, camY, viewW, viewH, time) {
    if (!this.pattern) {
      var patCanvas = ensureGrassPattern();
      if (patCanvas && ctx.createPattern) {
        this.pattern = ctx.createPattern(patCanvas, 'repeat');
      }
    }

    ctx.save();
    ctx.fillStyle = this.pattern || '#1e4627';
    ctx.fillRect(camX, camY, viewW, viewH);

    // 边界警示框
    ctx.strokeStyle = '#ff6b57';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, this.width - 10, this.height - 10);

    // 臭气云（奶屎喷射）
    for (var s = 0; s < this.stinkClouds.length; s++) {
      var sc = this.stinkClouds[s];
      if (sc.x + sc.r < camX || sc.x - sc.r > camX + viewW || sc.y + sc.r < camY || sc.y - sc.r > camY + viewH) continue;
      ctx.globalAlpha = (sc.life / sc.maxLife) * 0.48;
      ctx.fillStyle = '#a89f2c';
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 食物与道具（仅绘制视野内）
    for (var i = 0; i < this.foods.length; i++) {
      var f = this.foods[i];
      if (f.x + 40 < camX || f.x - 40 > camX + viewW || f.y + 40 < camY || f.y - 40 > camY + viewH) continue;
      var bob = Math.sin(time * 4 + f.phase) * 3;
      if (Sprites) {
        Sprites.drawUnit(ctx, f.kind, f.x, f.y + bob, f.spriteSize, { shadow: false });
      }
    }

    // 笑声波纹
    for (var w = 0; w < this.laughWaves.length; w++) {
      var lw = this.laughWaves[w];
      if (Sprites) {
        Sprites.drawLaughWave(ctx, lw.x, lw.y, lw.r, lw.alpha, lw.text);
      }
    }

    // 飘字
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    for (var t = 0; t < this.floatTexts.length; t++) {
      var ft = this.floatTexts[t];
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  };

  global.NaiwaSnakeWorld = World;
})(window);
