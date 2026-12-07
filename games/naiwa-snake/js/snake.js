(function (global) {
  'use strict';

  var Cfg = global.NaiwaSnakeConfig;
  var Sprites = global.NaiwaSprites;

  var nextSnakeSeq = 1;

  function SnakeEntity(opts) {
    opts = opts || {};
    this.uid = nextSnakeSeq++;
    this.isPlayer = !!opts.isPlayer;
    this.id = opts.id || 'naiwa';
    this.name = opts.name || '大笑奶蛙';
    this.segSprite = opts.segSprite || 'mini_naiwa';
    this.tier = opts.tier || 'mid';
    this.lovesNaishi = !!opts.lovesNaishi;
    this.speedMul = opts.speedMul || 1.0;

    this.x = opts.x || Cfg.ARENA_W * 0.5;
    this.y = opts.y || Cfg.ARENA_H * 0.5;
    this.angle = typeof opts.angle === 'number' ? opts.angle : Math.random() * Math.PI * 2;
    this.targetAngle = this.angle;

    this.minLength = opts.minLength || Cfg.PLAYER_START_LENGTH;
    this.lengthFloat = opts.startLength || this.minLength;
    this.maxLength = Math.floor(this.lengthFloat);
    this.score = 0;
    this.kills = 0;
    this.alive = true;

    this.boosting = false;
    this.isValidBoosting = false;
    this.boostDropTimer = 0;
    this.magnetTimer = 0;
    this.shield = 0;
    this.naishiTimer = 0;
    this.invulnTimer = opts.invulnTimer || 1.2;
    this.laughTimer = 0;
    this.stunTimer = 0;
    this.slowTimer = 0;
    this.stinkSpawnTimer = 0;
    this.laughWaveTimer = 0;

    this.aiDecisionTimer = 0;
    this.aiBoostTimer = 0;

    this.path = [];
    this.segments = [];
    this.initPath();
  }

  SnakeEntity.prototype.initPath = function () {
    this.path = [];
    this.segments = [];
    var segCount = Math.max(4, Math.floor(this.lengthFloat));
    var totalPts = segCount * 6;
    var step = Cfg.SEGMENT_SPACING / 5;
    for (var i = 0; i < totalPts; i++) {
      this.path.push({
        x: this.x - Math.cos(this.angle) * i * step,
        y: this.y - Math.sin(this.angle) * i * step
      });
    }
    this.rebuildSegments();
  };

  SnakeEntity.prototype.getRadius = function () {
    return 18 + Math.min(10, Math.floor(this.lengthFloat / 30));
  };

  SnakeEntity.prototype.rebuildSegments = function () {
    var targetCount = Math.max(3, Math.floor(this.lengthFloat));
    this.maxLength = Math.max(this.maxLength, targetCount);
    this.segments.length = 0;

    var spacing = Cfg.SEGMENT_SPACING;
    var accum = 0;
    var prev = this.path[0] || { x: this.x, y: this.y };
    var nextGoal = spacing;

    for (var i = 1; i < this.path.length && this.segments.length < targetCount - 1; i++) {
      var cur = this.path[i];
      var dx = cur.x - prev.x;
      var dy = cur.y - prev.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        while (accum + dist >= nextGoal && this.segments.length < targetCount - 1) {
          var ratio = (nextGoal - accum) / dist;
          this.segments.push({
            x: prev.x + dx * ratio,
            y: prev.y + dy * ratio
          });
          nextGoal += spacing;
        }
        accum += dist;
      }
      prev = cur;
    }

    // 修剪多余历史点，防止内存无限增长
    var maxKeep = (targetCount + 4) * 7;
    if (this.path.length > maxKeep) {
      this.path.length = maxKeep;
    }
  };

  SnakeEntity.prototype.triggerLaugh = function (sec) {
    this.laughTimer = Math.max(this.laughTimer, sec || 1.4);
  };

  SnakeEntity.prototype.update = function (dt, world, allSnakes, callbacks) {
    if (!this.alive) return;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.naishiTimer > 0) this.naishiTimer = Math.max(0, this.naishiTimer - dt);
    if (this.laughTimer > 0) this.laughTimer = Math.max(0, this.laughTimer - dt);
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);

    if (!this.isPlayer) {
      this.updateAI(dt, world, allSnakes);
    }

    // 平滑转向
    var diff = this.targetAngle - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    var turnRate = this.stunTimer > 0 ? 2.2 : 6.4;
    this.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

    // 加速校验：初始长度不可加速
    var canBoost = this.lengthFloat > this.minLength + 0.3;
    var validBoost = !!(this.boosting && canBoost);
    var activeBoost = validBoost || this.naishiTimer > 0;
    this.isValidBoosting = validBoost;
    if (!canBoost && this.naishiTimer <= 0) {
      this.boosting = false;
    }

    var speed = Cfg.BASE_SPEED * this.speedMul;
    if (activeBoost) speed *= Cfg.BOOST_MULTIPLIER;
    if (this.naishiTimer > 0) speed *= 1.15;
    if (this.slowTimer > 0) speed *= 0.52;
    if (this.stunTimer > 0) speed *= 0.25;

    this.x += Math.cos(this.angle) * speed * dt;
    this.y += Math.sin(this.angle) * speed * dt;

    // 喷射奶屎时：无敌加速并留下臭气云 + 笑声波纹
    if (this.naishiTimer > 0) {
      this.laughTimer = Math.max(this.laughTimer, 0.2);
      this.stinkSpawnTimer -= dt;
      if (this.stinkSpawnTimer <= 0) {
        this.stinkSpawnTimer = 0.16;
        var tail = this.segments[this.segments.length - 1] || this;
        world.spawnStinkCloud(tail.x, tail.y, this.uid);
      }
    }

    // 玩家大笑时定期飘出金色「哈哈哈」波纹
    if (this.isPlayer && (activeBoost || this.laughTimer > 0)) {
      this.laughWaveTimer -= dt;
      if (this.laughWaveTimer <= 0) {
        this.laughWaveTimer = 0.52;
        world.addLaughWave(this.x, this.y, this.naishiTimer > 0 ? '哈哈臭死你们!' : '哈哈哈!');
      }
    }

    // 主动加速从队尾缓慢甩出奶豆
    if (this.boosting && canBoost && this.naishiTimer <= 0) {
      this.boostDropTimer += dt;
      if (this.boostDropTimer >= 0.28) {
        this.boostDropTimer = 0;
        this.lengthFloat = Math.max(this.minLength, this.lengthFloat - 0.38);
        var tailPt = this.segments[this.segments.length - 1] || this;
        world.spawnDrop('naidou', tailPt.x, tailPt.y, false);
      }
    }

    this.path.unshift({ x: this.x, y: this.y });
    this.rebuildSegments();

    // 边界检查
    var r = this.getRadius();
    if (this.x < r + 8 || this.x > world.width - r - 8 || this.y < r + 8 || this.y > world.height - r - 8) {
      if (this.naishiTimer > 0 || this.invulnTimer > 0) {
        this.x = Math.max(r + 12, Math.min(world.width - r - 12, this.x));
        this.y = Math.max(r + 12, Math.min(world.height - r - 12, this.y));
        this.angle += Math.PI * 0.75;
        this.targetAngle = this.angle;
      } else if (this.shield > 0) {
        this.shield--;
        this.invulnTimer = 1.6;
        this.x = Math.max(r + 16, Math.min(world.width - r - 16, this.x));
        this.y = Math.max(r + 16, Math.min(world.height - r - 16, this.y));
        this.angle += Math.PI;
        this.targetAngle = this.angle;
        if (callbacks && callbacks.onShieldBlock) callbacks.onShieldBlock(this);
      } else {
        this.die(world, null, callbacks);
        return;
      }
    }

    // 吸食食物与道具
    var eatRange = r + (this.magnetTimer > 0 ? 155 : 16);
    for (var fi = world.foods.length - 1; fi >= 0; fi--) {
      var food = world.foods[fi];
      var fdx = food.x - this.x;
      var fdy = food.y - this.y;
      var d2 = fdx * fdx + fdy * fdy;
      if (this.magnetTimer > 0 && d2 < eatRange * eatRange && d2 > (r + food.r) * (r + food.r)) {
        var dist = Math.sqrt(d2) || 1;
        food.x -= (fdx / dist) * 420 * dt;
        food.y -= (fdy / dist) * 420 * dt;
        fdx = food.x - this.x;
        fdy = food.y - this.y;
        d2 = fdx * fdx + fdy * fdy;
      }
      var hitR = r + food.r;
      if (d2 <= hitR * hitR) {
        world.foods.splice(fi, 1);
        this.consumeFood(food, world, callbacks);
      }
    }

    // 臭气云减速晕眩追兵
    if (this.naishiTimer <= 0 && this.invulnTimer <= 0) {
      for (var si = 0; si < world.stinkClouds.length; si++) {
        var sc = world.stinkClouds[si];
        if (sc.ownerId === this.uid) continue;
        var sdx = this.x - sc.x;
        var sdy = this.y - sc.y;
        if (sdx * sdx + sdy * sdy < (sc.r + r * 0.7) * (sc.r + r * 0.7)) {
          this.slowTimer = Math.max(this.slowTimer, 0.8);
          this.stunTimer = Math.max(this.stunTimer, 0.45);
          break;
        }
      }
    }
  };

  SnakeEntity.prototype.consumeFood = function (food, world, callbacks) {
    this.score += food.score;
    this.lengthFloat += food.growth;

    if (food.kind === 'naicha') {
      this.magnetTimer = Cfg.ITEMS.naicha.magnetSec;
      this.triggerLaugh(1.5);
      if (this.isPlayer) world.addFloatText(this.x, this.y - 28, '🧋 奶茶狂吸 6s!', '#FFE045');
    } else if (food.kind === 'naiping') {
      this.shield = Math.min(2, this.shield + 1);
      if (this.isPlayer) world.addFloatText(this.x, this.y - 28, '🍼 护盾 +1', '#9bf6ff');
    } else if (food.kind === 'naishi') {
      this.naishiTimer = Cfg.ITEMS.naishi.rampageSec;
      this.triggerLaugh(Cfg.ITEMS.naishi.rampageSec);
      if (this.isPlayer) world.addFloatText(this.x, this.y - 28, '💩 喷射无敌冲!!', '#d9f99d');
    } else if (food.kind === 'naidan') {
      this.triggerLaugh(0.9);
      if (this.isPlayer) world.addFloatText(this.x, this.y - 24, '+40 奶蛋', '#FFE045');
    }

    if (callbacks && callbacks.onEat) {
      callbacks.onEat(this, food);
    }
  };

  SnakeEntity.prototype.die = function (world, killer, callbacks) {
    if (!this.alive) return;
    this.alive = false;
    world.spawnCorpseLoot(this);
    if (killer && killer.alive) {
      killer.kills += 1;
      killer.score += 200;
      killer.triggerLaugh(2.2);
      if (killer.isPlayer) {
        world.addFloatText(this.x, this.y - 32, '击杀 ' + this.name + ' +200!', '#ffea75');
      }
    }
    if (callbacks && callbacks.onDeath) {
      callbacks.onDeath(this, killer);
    }
  };

  SnakeEntity.prototype.updateAI = function (dt, world, allSnakes) {
    this.aiDecisionTimer -= dt;
    if (this.aiBoostTimer > 0) {
      this.aiBoostTimer -= dt;
      this.boosting = this.aiBoostTimer > 0 && this.lengthFloat > this.minLength + 4;
    } else {
      this.boosting = false;
    }

    if (this.aiDecisionTimer > 0) return;
    this.aiDecisionTimer = 0.16 + Math.random() * 0.14;

    // 1. 避墙优先
    var margin = 175;
    if (this.x < margin || this.x > world.width - margin || this.y < margin || this.y > world.height - margin) {
      this.targetAngle = Math.atan2(world.height * 0.5 - this.y, world.width * 0.5 - this.x);
      return;
    }

    // 2. 避开他蛇身体（含玩家身）
    var dangerDist = 140;
    var lookX = this.x + Math.cos(this.angle) * 70;
    var lookY = this.y + Math.sin(this.angle) * 70;
    for (var s = 0; s < allSnakes.length; s++) {
      var other = allSnakes[s];
      if (!other.alive || other.uid === this.uid) continue;
      for (var k = 0; k < other.segments.length; k += 2) {
        var seg = other.segments[k];
        var dx = seg.x - lookX;
        var dy = seg.y - lookY;
        if (dx * dx + dy * dy < dangerDist * dangerDist) {
          this.targetAngle = Math.atan2(this.y - seg.y, this.x - seg.x) + (Math.random() - 0.5) * 0.5;
          if (this.tier === 'high') this.aiBoostTimer = 0.35;
          return;
        }
      }

      // 高阶 AI 主动绕前加速拦截玩家
      if (this.tier === 'high' && other.isPlayer && this.lengthFloat > 18) {
        var distToPlayer = Math.hypot(other.x - this.x, other.y - this.y);
        if (distToPlayer < 420 && distToPlayer > 110) {
          var interceptX = other.x + Math.cos(other.angle) * 145;
          var interceptY = other.y + Math.sin(other.angle) * 145;
          this.targetAngle = Math.atan2(interceptY - this.y, interceptX - this.x);
          this.aiBoostTimer = 0.6;
          return;
        }
      }
    }

    // 3. 奶狗优先追逐奶屎彩蛋或身上有奶屎buff的蛇
    if (this.lovesNaishi) {
      for (var p = 0; p < allSnakes.length; p++) {
        var sn = allSnakes[p];
        if (sn.alive && sn.uid !== this.uid && sn.naishiTimer > 0) {
          this.targetAngle = Math.atan2(sn.y - this.y, sn.x - this.x);
          this.aiBoostTimer = 0.45;
          return;
        }
      }
    }

    // 4. 寻找最近高价值食物/尸堆
    var bestScore = -Infinity;
    var bestTarget = null;
    for (var f = 0; f < world.foods.length; f += 2) {
      var fd = world.foods[f];
      var distF = Math.hypot(fd.x - this.x, fd.y - this.y);
      if (distF > 520) continue;
      var val = fd.score + (fd.fromCorpse ? 35 : 0) + (this.lovesNaishi && fd.kind === 'naishi' ? 140 : 0);
      var weight = val - distF * 0.14;
      if (weight > bestScore) {
        bestScore = weight;
        bestTarget = fd;
      }
    }
    if (bestTarget) {
      this.targetAngle = Math.atan2(bestTarget.y - this.y, bestTarget.x - this.x);
    } else {
      this.targetAngle += (Math.random() - 0.5) * 0.7;
    }
  };

  SnakeEntity.prototype.draw = function (ctx, camX, camY, viewW, viewH, time) {
    if (!this.alive || !Sprites) return;

    var r = this.getRadius();
    // 1. 队尾到队首绘制小奶蛙队列（果冻弹跳感）
    for (var i = this.segments.length - 1; i >= 0; i--) {
      var seg = this.segments[i];
      if (seg.x + 60 < camX || seg.x - 60 > camX + viewW || seg.y + 60 < camY || seg.y - 60 > camY + viewH) continue;
      var nextPt = i === 0 ? this : this.segments[i - 1];
      var facing = nextPt.x >= seg.x ? 1 : -1;
      var bob = Math.sin(time * 10 - i * 0.55) * 3.5;
      var spriteId = this.isPlayer
        ? (i % 5 === 4 ? 'naidan' : (i % 2 === 0 ? 'mini_naiwa' : 'naidou'))
        : this.segSprite;
      var segSize = Math.max(24, r * 1.65 - Math.min(6, i * 0.12));
      Sprites.drawUnit(ctx, spriteId, seg.x, seg.y, segSize, {
        facing: facing,
        walkBob: bob,
        shadow: false,
        squashX: 1 + Math.sin(time * 10 - i * 0.5) * 0.06,
        squashY: 1 - Math.sin(time * 10 - i * 0.5) * 0.06
      });
    }

    // 2. 头领绘制
    var headSize = r * 2.5;
    var headFacing = Math.cos(this.angle) >= 0 ? 1 : -1;

    // 护盾环 / 无敌光环
    if (this.shield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 238, 255, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.naishiTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 69, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 18 + Math.sin(time * 20) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.isPlayer) {
      var isLaughing = this.boosting || this.laughTimer > 0 || this.naishiTimer > 0;
      var pState = isLaughing
        ? (Math.floor(time * 2.2) % 2 === 0 ? 'laugh_back' : 'laugh_bent')
        : 'run';
      Sprites.drawProtagonist(ctx, this.x, this.y, headSize, pState, time, headFacing);
    } else {
      Sprites.drawUnit(ctx, this.id, this.x, this.y, headSize, {
        facing: headFacing,
        walkBob: Math.sin(time * 10) * 3,
        alpha: this.invulnTimer > 0 ? 0.65 : 1
      });
    }

    // 名字胶囊
    ctx.save();
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = this.isPlayer ? '#FFE045' : '#e6f5ea';
    ctx.fillText(this.name + ' (' + Math.floor(this.lengthFloat) + ')', this.x, this.y - headSize * 0.65);
    ctx.restore();
  };

  function resolveSnakeCollisions(snakes, world, callbacks) {
    for (var i = 0; i < snakes.length; i++) {
      var a = snakes[i];
      if (!a.alive) continue;
      var ar = a.getRadius();

      for (var j = 0; j < snakes.length; j++) {
        if (i === j) continue;
        var b = snakes[j];
        if (!b.alive) continue;
        var br = b.getRadius() * 0.72;
        var hitDistSq = (ar + br) * (ar + br);

        // 检查蛇 A 头撞蛇 B 身体段
        var hitBody = false;
        for (var s = 0; s < b.segments.length; s++) {
          var seg = b.segments[s];
          var dx = a.x - seg.x;
          var dy = a.y - seg.y;
          if (dx * dx + dy * dy <= hitDistSq) {
            hitBody = true;
            break;
          }
        }

        if (hitBody) {
          if (a.naishiTimer > 0) {
            // 奶屎无敌冲：直接撞死被撞的蛇！
            b.die(world, a, callbacks);
            continue;
          }
          if (a.invulnTimer > 0) continue;

          if (a.shield > 0) {
            a.shield--;
            a.invulnTimer = 1.6;
            if (callbacks && callbacks.onShieldBlock) callbacks.onShieldBlock(a);
            if (b.invulnTimer <= 0 && b.naishiTimer <= 0) {
              b.die(world, a, callbacks);
            }
          } else {
            a.die(world, b, callbacks);
            break;
          }
        }
      }
    }
  }

  global.NaiwaSnake = {
    SnakeEntity: SnakeEntity,
    resolveSnakeCollisions: resolveSnakeCollisions
  };
})(window);
