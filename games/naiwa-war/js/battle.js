(function (global) {
  'use strict';

  var Cfg = global.NaiwaWarConfig;
  var Units = global.NaiwaWarUnits;
  var EnemyAI = global.NaiwaWarAI;
  var Sprites = global.NaiwaSprites;

  function BattleSim(stageIdx) {
    this.stage = Cfg.STAGES[stageIdx || 0] || Cfg.STAGES[0];
    this.worldW = Cfg.WORLD_W;
    this.leftCastleX = 110;
    this.rightCastleX = this.worldW - 110;

    this.myCastleHp = this.stage.castleHp;
    this.myCastleMaxHp = this.stage.castleHp;
    this.enemyCastleHp = this.stage.castleHp;
    this.enemyCastleMaxHp = this.stage.castleHp;

    this.gold = 120;
    this.income = 100;
    this.selectedUnitId = 'mini_naiwa';
    this.waveCountdown = Cfg.WAVE_INTERVAL;
    this.elapsed = 0;
    this.kills = 0;
    this.morale = 0; // 0..100
    this.marshalBuffTimer = 0;
    this.marshalDashTimer = 0;
    this.marshalX = this.leftCastleX + 80;

    this.units = [];
    this.projectiles = [];
    this.poisonClouds = [];
    this.floatTexts = [];
    this.laughWaves = [];
    this.ai = new EnemyAI(this.stage);
    this.outcome = null; // null | 'victory' | 'defeat'
  }

  BattleSim.prototype.countSide = function (side) {
    var c = 0;
    for (var i = 0; i < this.units.length; i++) {
      if (this.units[i].alive && this.units[i].side === side) c++;
    }
    return c;
  };

  BattleSim.prototype.spawnUnitWithCap = function (unitId, side) {
    var def = Cfg.UNIT_MAP[unitId] || Cfg.UNIT_MAP.mini_naiwa;
    var count = this.countSide(side);
    var spawnX = side === 'player' ? this.leftCastleX + 52 : this.rightCastleX - 52;
    var yOff = (Math.random() - 0.5) * 32;

    if (count >= Cfg.SIDE_UNIT_CAP) {
      // 超出 70 上限时自动把已有同阵营普通单位升格成双倍属性精英兵，或折算成精英兵出战
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (u.alive && u.side === side && !u.isElite) {
          u.isElite = true;
          u.name = '★精英' + u.name;
          u.maxHp = Math.round(u.maxHp * 2);
          u.hp = Math.min(u.maxHp, Math.round(u.hp * 2));
          u.atk = Math.round(u.atk * 1.8);
          u.size = Math.round(u.size * 1.15);
          this.addFloatText(u.x, u.y - 45, '★ 满编合体精英化!', '#FFE045');
          return u;
        }
      }
      var elite = Units.createUnit(def.id, side, spawnX, yOff, true);
      this.units.push(elite);
      return elite;
    }

    var created = Units.createUnit(def.id, side, spawnX, yOff, false);
    this.units.push(created);
    return created;
  };

  BattleSim.prototype.triggerWaveBurst = function (callbacks) {
    var def = Cfg.UNIT_MAP[this.selectedUnitId] || Cfg.UNIT_MAP.mini_naiwa;
    var spent = 0;
    var count = 0;
    // 一口气倾泻全部可用金币制造当前所选兵种（超上限时自动折算精英双倍属性兵）
    while (this.gold >= def.cost && count < 45) {
      if (this.countSide('player') >= Cfg.SIDE_UNIT_CAP && this.gold >= def.cost * 2) {
        this.gold -= def.cost * 2;
        spent += def.cost * 2;
        var elite = Units.createUnit(def.id, 'player', this.leftCastleX + 52, (Math.random() - 0.5) * 32, true);
        this.units.push(elite);
      } else {
        this.gold -= def.cost;
        spent += def.cost;
        this.spawnUnitWithCap(def.id, 'player');
      }
      count++;
    }
    // 经济滚雪球：花钱造兵永久提升下波基础经济收入
    this.income += Math.round(spent * 0.18);
    this.gold += this.income;

    // 敌方同波爆兵
    var pUnits = this.units.filter(function (u) { return u.alive && u.side === 'player'; });
    var self = this;
    this.ai.burstSpawn(pUnits, this.elapsed, function (eid) {
      self.spawnUnitWithCap(eid, 'enemy');
    });

    if (callbacks && callbacks.onWave) callbacks.onWave(count);
  };

  BattleSim.prototype.triggerMarshalShout = function (callbacks) {
    if (this.morale < 100 || this.outcome) return false;
    this.morale = 0;
    this.marshalBuffTimer = 6.0;
    this.marshalDashTimer = 2.6;

    // 找出前线交火 X
    var frontX = this.leftCastleX + 160;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.alive && u.side === 'player' && u.x > frontX) frontX = u.x;
    }
    this.marshalX = Math.min(this.rightCastleX - 90, frontX + 30);
    this.laughWaves.push({ x: this.marshalX, y: Cfg.GROUND_Y - 20, r: 28, maxR: 280, alpha: 1, text: '哈哈哈哈哈!! 全军冲锋!!' });

    // 震退前排敌军
    for (var j = 0; j < this.units.length; j++) {
      var eu = this.units[j];
      if (!eu.alive || eu.side !== 'enemy') continue;
      if (Math.abs(eu.x - this.marshalX) <= 240) {
        if (!eu.antiKnockback) eu.x = Math.min(this.rightCastleX - 40, eu.x + 125);
        eu.hp -= 85;
        eu.flashTimer = 0.2;
        if (eu.hp <= 0) this.killUnit(eu, null);
      }
    }
    if (callbacks && callbacks.onMarshal) callbacks.onMarshal();
    return true;
  };

  BattleSim.prototype.killUnit = function (victim, killer) {
    if (!victim.alive) return;
    victim.alive = false;

    if (victim.side === 'enemy') {
      this.kills += 1;
      var bounty = Math.max(8, Math.round(victim.cost * 0.28));
      this.gold += bounty;
      this.morale = Math.min(100, this.morale + 10);
      this.addFloatText(victim.x, victim.y - 34, '+' + bounty + '🪙', '#FFE045');
    } else {
      this.ai.gold += Math.max(6, Math.round(victim.cost * 0.22));
    }

    // 奶屎亡语毒雾减速
    if (victim.deathPoison) {
      this.poisonClouds.push({
        x: victim.x,
        y: Cfg.GROUND_Y,
        r: 84,
        side: victim.side,
        life: 3.5,
        maxLife: 3.5
      });
      this.addFloatText(victim.x, victim.y - 52, '💩 亡语臭气云!', '#bef264');
    }
    void killer;
  };

  BattleSim.prototype.addFloatText = function (x, y, text, color) {
    if (this.floatTexts.length > 35) this.floatTexts.shift();
    this.floatTexts.push({ x: x, y: y, text: text, color: color || '#FFE045', life: 1.1, maxLife: 1.1 });
  };

  BattleSim.prototype.getFrontlineX = function () {
    var minE = this.rightCastleX;
    var maxP = this.leftCastleX;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (!u.alive) continue;
      if (u.side === 'player' && u.x > maxP) maxP = u.x;
      if (u.side === 'enemy' && u.x < minE) minE = u.x;
    }
    return (maxP + minE) * 0.5;
  };

  BattleSim.prototype.step = function (dt, callbacks) {
    if (this.outcome) return;
    this.elapsed += dt;
    if (this.marshalBuffTimer > 0) this.marshalBuffTimer = Math.max(0, this.marshalBuffTimer - dt);
    if (this.marshalDashTimer > 0) this.marshalDashTimer = Math.max(0, this.marshalDashTimer - dt);

    // 12 秒爆兵倒计时
    this.waveCountdown -= dt;
    if (this.waveCountdown <= 0) {
      this.waveCountdown = Cfg.WAVE_INTERVAL;
      this.triggerWaveBurst(callbacks);
    }

    // 毒雾区域减速与持续微量伤害
    for (var pi = this.poisonClouds.length - 1; pi >= 0; pi--) {
      var pc = this.poisonClouds[pi];
      pc.life -= dt;
      if (pc.life <= 0) { this.poisonClouds.splice(pi, 1); continue; }
      for (var ui = 0; ui < this.units.length; ui++) {
        var u = this.units[ui];
        if (!u.alive || u.side === pc.side) continue;
        if (Math.abs(u.x - pc.x) <= pc.r) {
          u.slowTimer = Math.max(u.slowTimer, 0.4);
          u.hp -= 14 * dt;
          if (u.id === 'naigou' && !u.easterChecked) {
            u.easterChecked = true;
            this.addFloatText(u.x, u.y - 54, '🐶 奶狗: 哇好香的奶屎!!', '#fde047');
          }
          if (u.hp <= 0) this.killUnit(u, null);
        }
      }
    }

    // 单位移动与索敌攻击
    var buffActive = this.marshalBuffTimer > 0;
    for (var i = 0; i < this.units.length; i++) {
      var unit = this.units[i];
      if (!unit.alive) continue;
      if (unit.flashTimer > 0) unit.flashTimer -= dt;
      if (unit.slowTimer > 0) unit.slowTimer -= dt;
      if (unit.atkTimer > 0) unit.atkTimer -= dt;

      var aspdMul = (unit.side === 'player' && buffActive) ? 1.4 : 1.0;
      var spdMul = (unit.side === 'player' && buffActive) ? 1.3 : 1.0;
      if (unit.slowTimer > 0) spdMul *= 0.55;

      // 寻找最近敌方目标或敌方基地
      var target = null;
      var bestDist = Infinity;
      for (var j = 0; j < this.units.length; j++) {
        var other = this.units[j];
        if (!other.alive || other.side === unit.side) continue;
        var dist = Math.abs(other.x - unit.x);
        if (dist <= unit.range && dist < bestDist) {
          bestDist = dist;
          target = other;
        }
        // 彩蛋：奶狗遇到敌方奶屎弹出搞笑气泡
        if (unit.id === 'naigou' && other.id === 'naishi' && dist < 140 && !unit.easterChecked) {
          unit.easterChecked = true;
          this.addFloatText(unit.x, unit.y - 50, '🐶 奶狗发现奶屎啦!', '#fde047');
        }
      }

      var enemyCastleX = unit.side === 'player' ? this.rightCastleX : this.leftCastleX;
      var castleDist = Math.abs(enemyCastleX - unit.x);
      var hittingCastle = !target && castleDist <= unit.range + 42;

      if (target || hittingCastle) {
        if (unit.atkTimer <= 0) {
          unit.atkTimer = unit.cd / aspdMul;
          if (unit.ranged) {
            this.projectiles.push({
              x: unit.x + unit.dir * 16,
              y: unit.y - 12,
              vx: unit.dir * 380,
              side: unit.side,
              atk: unit.atk,
              aoe: unit.aoe,
              counters: unit.counters,
              color: unit.id === 'naicha' ? '#92400e' : '#fef08a',
              life: 1.5
            });
          } else if (target) {
            var mult = Units.getCounterMultiplier(unit, target.id);
            var dmg = Math.round(unit.atk * mult);
            target.hp -= dmg;
            target.flashTimer = 0.08;
            if (unit.knockback && !target.antiKnockback) {
              target.x += unit.dir * unit.knockback;
            }
            if (unit.aoe > 0) {
              this.applyAoe(target.x, unit.side, unit.aoe, Math.round(dmg * 0.6), unit.counters);
            }
            if (target.hp <= 0) this.killUnit(target, unit);
            if (callbacks && callbacks.onHit) callbacks.onHit(unit.aoe > 0);
          } else if (hittingCastle) {
            if (unit.side === 'player') {
              this.enemyCastleHp = Math.max(0, this.enemyCastleHp - unit.atk);
            } else {
              this.myCastleHp = Math.max(0, this.myCastleHp - unit.atk);
            }
          }
        }
      } else {
        unit.x += unit.dir * unit.spd * spdMul * dt;
      }
    }

    // 清理死亡单位
    for (var c = this.units.length - 1; c >= 0; c--) {
      if (!this.units[c].alive) this.units.splice(c, 1);
    }

    // 更新远程弹丸
    for (var pr = this.projectiles.length - 1; pr >= 0; pr--) {
      var p = this.projectiles[pr];
      p.life -= dt;
      p.x += p.vx * dt;
      if (p.life <= 0) { this.projectiles.splice(pr, 1); continue; }

      var hit = false;
      for (var k = 0; k < this.units.length; k++) {
        var tgt = this.units[k];
        if (!tgt.alive || tgt.side === p.side) continue;
        if (Math.abs(tgt.x - p.x) <= 22) {
          var m = Units.getCounterMultiplier(p, tgt.id);
          tgt.hp -= Math.round(p.atk * m);
          tgt.flashTimer = 0.08;
          if (p.aoe > 0) this.applyAoe(p.x, p.side, p.aoe, Math.round(p.atk * 0.65), p.counters);
          if (tgt.hp <= 0) this.killUnit(tgt, null);
          hit = true;
          break;
        }
      }
      if (!hit) {
        var cx = p.side === 'player' ? this.rightCastleX : this.leftCastleX;
        if (Math.abs(p.x - cx) <= 44) {
          if (p.side === 'player') this.enemyCastleHp = Math.max(0, this.enemyCastleHp - p.atk);
          else this.myCastleHp = Math.max(0, this.myCastleHp - p.atk);
          hit = true;
        }
      }
      if (hit) this.projectiles.splice(pr, 1);
    }

    // 特效与飘字
    for (var lw = this.laughWaves.length - 1; lw >= 0; lw--) {
      var w = this.laughWaves[lw];
      w.r += dt * 360;
      w.alpha = Math.max(0, 1 - w.r / w.maxR);
      if (w.r >= w.maxR) this.laughWaves.splice(lw, 1);
    }
    for (var ft = this.floatTexts.length - 1; ft >= 0; ft--) {
      var f = this.floatTexts[ft];
      f.life -= dt;
      f.y -= dt * 30;
      if (f.life <= 0) this.floatTexts.splice(ft, 1);
    }

    // 基地胜负判定
    if (this.enemyCastleHp <= 0) {
      this.outcome = 'victory';
      if (callbacks && callbacks.onEnd) callbacks.onEnd('victory');
    } else if (this.myCastleHp <= 0) {
      this.outcome = 'defeat';
      if (callbacks && callbacks.onEnd) callbacks.onEnd('defeat');
    }
  };

  BattleSim.prototype.applyAoe = function (x, side, radius, dmg, counters) {
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (!u.alive || u.side === side) continue;
      if (Math.abs(u.x - x) <= radius) {
        var mult = Array.isArray(counters) && counters.indexOf(u.id) !== -1 ? Cfg.COUNTER_MULT : 1.0;
        u.hp -= Math.round(dmg * mult);
        u.flashTimer = 0.08;
        if (u.hp <= 0) this.killUnit(u, null);
      }
    }
  };

  BattleSim.prototype.draw = function (ctx, camX, viewW, viewH, time) {
    // 天空与草地
    var sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#1e293b');
    sky.addColorStop(0.65, '#334155');
    sky.addColorStop(1, '#1e3a24');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(-camX, 0);

    // 战场地面
    ctx.fillStyle = '#255230';
    ctx.fillRect(0, Cfg.GROUND_Y + 18, this.worldW, viewH - Cfg.GROUND_Y);
    ctx.fillStyle = '#336b3f';
    ctx.fillRect(0, Cfg.GROUND_Y + 12, this.worldW, 12);

    // 左右城堡
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(this.leftCastleX - 48, Cfg.GROUND_Y - 110, 96, 128);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(this.leftCastleX - 40, Cfg.GROUND_Y - 134, 24, 26);
    ctx.fillRect(this.leftCastleX + 16, Cfg.GROUND_Y - 134, 24, 26);

    ctx.fillStyle = '#991b1b';
    ctx.fillRect(this.rightCastleX - 48, Cfg.GROUND_Y - 110, 96, 128);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(this.rightCastleX - 40, Cfg.GROUND_Y - 134, 24, 26);
    ctx.fillRect(this.rightCastleX + 16, Cfg.GROUND_Y - 134, 24, 26);

    // 毒雾
    for (var pi = 0; pi < this.poisonClouds.length; pi++) {
      var pc = this.poisonClouds[pi];
      ctx.globalAlpha = Math.min(0.45, (pc.life / pc.maxLife) * 0.45);
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.ellipse(pc.x, pc.y, pc.r, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 大笑元帅坐镇或前线冲锋战吼
    if (Sprites) {
      var mX = this.marshalDashTimer > 0 ? this.marshalX : (this.leftCastleX + 76);
      var mState = this.marshalDashTimer > 0
        ? (Math.floor(time * 5) % 2 === 0 ? 'laugh_back' : 'laugh_bent')
        : (this.marshalBuffTimer > 0 ? 'laugh_back' : 'idle');
      Sprites.drawProtagonist(ctx, mX, Cfg.GROUND_Y - 18, 72, mState, time, 1);
    }

    // 双方兵团（视口裁剪）
    var buffActive = this.marshalBuffTimer > 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.x + 80 < camX || u.x - 80 > camX + viewW) continue;
      Units.drawUnit(ctx, u, time, u.side === 'player' && buffActive);
    }

    // 弹丸
    for (var pr = 0; pr < this.projectiles.length; pr++) {
      var p = this.projectiles[pr];
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.aoe > 0 ? 7 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 战吼波纹与飘字
    if (Sprites) {
      for (var lw = 0; lw < this.laughWaves.length; lw++) {
        var w = this.laughWaves[lw];
        Sprites.drawLaughWave(ctx, w.x, w.y, w.r, w.alpha, w.text);
      }
    }
    ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (var ft = 0; ft < this.floatTexts.length; ft++) {
      var f = this.floatTexts[ft];
      ctx.globalAlpha = Math.min(1, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  global.NaiwaWarBattle = BattleSim;
})(window);
