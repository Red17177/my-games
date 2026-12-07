(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;

  var ENEMY_PRESETS = {
    mini_naiwa: { name: '小奶蛙巡逻兵', spriteId: 'mini_naiwa', size: 46, hp: 52, atk: 7, speed: 128, poise: 1, exp: 11 },
    naishu: { name: '小奶鼠', spriteId: 'naishu', size: 48, hp: 58, atk: 7, speed: 122, poise: 1, exp: 12 },
    naidou: { name: '小奶豆', spriteId: 'naidou', size: 42, hp: 46, atk: 6, speed: 138, poise: 1, exp: 10 },
    naitu: { name: '跳跳奶兔', spriteId: 'naitu', size: 52, hp: 72, atk: 9, speed: 132, poise: 1, exp: 14 },
    naigou: { name: '汪奶狗', spriteId: 'naigou', size: 58, hp: 96, atk: 12, speed: 114, poise: 2, exp: 16 },
    zodiac_rat: { name: '生肖奶鼠将', spriteId: 'zodiac_rat', size: 60, hp: 108, atk: 13, speed: 126, poise: 2, exp: 19 },
    naidan: { name: '硬壳奶蛋', spriteId: 'naidan', size: 54, hp: 98, atk: 11, speed: 98, poise: 3, exp: 18 },
    zodiac_ox: { name: '蛮力奶牛兵', spriteId: 'zodiac_ox', size: 68, hp: 136, atk: 16, speed: 92, poise: 4, exp: 24 },
    naimao: { name: '敏捷奶猫', spriteId: 'naimao', size: 56, hp: 102, atk: 14, speed: 136, poise: 2, exp: 20 },
    naifen: { name: '粉粉怪', spriteId: 'naifen', size: 64, hp: 124, atk: 15, speed: 98, poise: 3, exp: 22 },
    naicha: { name: '珍珠奶茶卫', spriteId: 'naicha', size: 70, hp: 150, atk: 17, speed: 90, poise: 4, exp: 26 },
    zodiac_snake: { name: '剧毒奶蛇卫', spriteId: 'zodiac_snake', size: 64, hp: 134, atk: 16, speed: 116, poise: 3, exp: 24 },
    zodiac_rooster: { name: '天界奶公鸡', spriteId: 'zodiac_rooster', size: 66, hp: 148, atk: 18, speed: 118, poise: 3, exp: 28 },
    zodiac_horse: { name: '铁骑奶马', spriteId: 'zodiac_horse', size: 70, hp: 162, atk: 19, speed: 126, poise: 4, exp: 30 },
    zodiac_tiger: { name: '禁卫奶虎', spriteId: 'zodiac_tiger', size: 74, hp: 180, atk: 21, speed: 112, poise: 4, exp: 34 }
  };

  var BOSS_PRESETS = {
    zodiac_pig: { name: '猪刚鬣 · 奶猪大王', spriteId: 'zodiac_pig', size: 120, hp: 920, atk: 18, speed: 98, bars: 3, accent: '#FFA5C2', skillPattern: 'charge' },
    zodiac_monkey: { name: '齐天大圣 · 奶猴', spriteId: 'zodiac_monkey', size: 118, hp: 1450, atk: 22, speed: 136, bars: 4, accent: '#FFD447', skillPattern: 'leap' },
    zodiac_tiger: { name: '白虎战神 · 奶虎', spriteId: 'zodiac_tiger', size: 126, hp: 2050, atk: 27, speed: 126, bars: 5, accent: '#FF8C42', skillPattern: 'roar' },
    dounai: { name: '幻影妖姬 · 豆奶', spriteId: 'dounai', size: 116, hp: 2650, atk: 32, speed: 120, bars: 6, accent: '#C69BFF', skillPattern: 'orb' },
    sigma_nai: { name: '天界战神 · 西格玛奶', spriteId: 'sigma_nai', size: 136, hp: 3600, atk: 38, speed: 114, bars: 7, accent: '#FFE045', skillPattern: 'sigma' }
  };

  function createEnemy(typeId, x, stageIndex, isBoss) {
    var scale = 1 + (stageIndex || 0) * 0.25;
    if (isBoss) {
      var bp = BOSS_PRESETS[typeId] || BOSS_PRESETS.zodiac_pig;
      return {
        id: typeId,
        name: bp.name,
        spriteId: bp.spriteId,
        isBoss: true,
        accent: bp.accent,
        skillPattern: bp.skillPattern,
        size: bp.size,
        bars: bp.bars,
        x: x,
        y: Cfg.GROUND_Y - 260,
        vx: 0,
        vy: 0,
        hp: Math.round(bp.hp * (1 + stageIndex * 0.08)),
        maxHp: Math.round(bp.hp * (1 + stageIndex * 0.08)),
        atk: Math.round(bp.atk * (1 + stageIndex * 0.06)),
        speed: bp.speed,
        facing: -1,
        hitFlash: 0,
        stunTimer: 0,
        recoilTimer: 0,
        recoilDir: 1,
        entryTimer: 0.72,
        entryLanded: false,
        attackTimer: 1.5,
        windupTimer: 0,
        windupTotal: 0,
        windupType: '',
        windupDir: -1,
        windupTargetX: x,
        dashTimer: 0,
        dead: false,
        deathTimer: 0,
        animPhase: Math.random() * 6.28
      };
    }

    var p = ENEMY_PRESETS[typeId] || ENEMY_PRESETS.naishu;
    return {
      id: typeId,
      name: p.name,
      spriteId: p.spriteId,
      isBoss: false,
      size: p.size,
      x: x,
      y: Cfg.GROUND_Y,
      vx: 0,
      vy: 0,
      hp: Math.round(p.hp * scale),
      maxHp: Math.round(p.hp * scale),
      atk: Math.round(p.atk * (1 + stageIndex * 0.16)),
      speed: p.speed,
      poise: p.poise,
      exp: p.exp,
      facing: -1,
      hitFlash: 0,
      stunTimer: 0,
      recoilTimer: 0,
      recoilDir: 1,
      entryTimer: 0,
      attackTimer: 0.55 + Math.random() * 0.65,
      windupTimer: 0,
      windupTotal: 0,
      windupType: '',
      dead: false,
      deathTimer: 0,
      animPhase: Math.random() * 6.28
    };
  }

  function interruptEnemyWindup(e) {
    if (!e || e.dead || e.windupTimer <= 0) return false;
    e.windupTimer = 0;
    e.windupTotal = 0;
    e.windupType = '';
    e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 1.15 : 0.9);
    e.recoilTimer = 0.28;
    e.hitFlash = 0.2;
    return true;
  }

  function updateEnemy(e, dt, player, callbacks) {
    if (e.dead) {
      e.deathTimer += dt;
      return;
    }

    e.animPhase += dt * (e.isBoss ? 4.2 : 6.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.recoilTimer > 0) e.recoilTimer = Math.max(0, e.recoilTimer - dt);

    // Boss 跃入登场演出
    if (e.isBoss && e.entryTimer > 0) {
      e.entryTimer -= dt;
      e.vy += Cfg.GRAVITY * dt;
      e.y += e.vy * dt;
      if (e.y >= Cfg.GROUND_Y) {
        e.y = Cfg.GROUND_Y;
        e.vy = 0;
        if (!e.entryLanded) {
          e.entryLanded = true;
          if (callbacks && callbacks.onBossLand) callbacks.onBossLand(e);
        }
      }
      if (e.entryTimer <= 0) {
        e.y = Cfg.GROUND_Y;
        e.vy = 0;
      }
      return;
    }

    // 浮空物理
    if (e.y < Cfg.GROUND_Y || e.vy < 0) {
      e.vy += Cfg.GRAVITY * dt;
      e.y += e.vy * dt;
      if (e.y >= Cfg.GROUND_Y) {
        e.y = Cfg.GROUND_Y;
        e.vy = 0;
      }
    }

    // 受击击退摩擦
    e.x += e.vx * dt;
    e.vx *= Math.pow(0.012, dt);

    if (e.stunTimer > 0) {
      e.stunTimer -= dt;
      e.windupTimer = 0;
      return;
    }

    var dx = player.x - e.x;
    var absDx = Math.abs(dx);
    if (e.windupTimer <= 0 && e.dashTimer <= 0) {
      e.facing = dx >= 0 ? 1 : -1;
    }

    // Boss 冲刺中
    if (e.isBoss && e.dashTimer > 0) {
      e.dashTimer -= dt;
      e.x += e.windupDir * (e.speed * 3.35) * dt;
      if (absDx < (e.size * 0.56 + 24) && Math.abs(player.y - e.y) < 88) {
        if (callbacks && callbacks.onHitPlayer) callbacks.onHitPlayer(e.atk, e);
      }
      return;
    }

    // 红光前摇预警阶段（可被【唱】打断）
    if (e.windupTimer > 0) {
      e.windupTimer -= dt;
      if (e.windupTimer <= 0) {
        if (e.isBoss) {
          if (e.windupType === 'charge') {
            e.dashTimer = 0.42;
            if (callbacks && callbacks.onBossDash) callbacks.onBossDash(e);
          } else if (e.windupType === 'stomp') {
            e.vy = -180;
            if (callbacks && callbacks.onBossStomp) callbacks.onBossStomp(e);
            if (absDx < e.size * 1.45 && Math.abs(player.y - e.y) < 110) {
              if (callbacks && callbacks.onHitPlayer) callbacks.onHitPlayer(Math.round(e.atk * 1.25), e);
            }
          } else if (e.windupType === 'orb') {
            if (callbacks && callbacks.onBossProjectile) callbacks.onBossProjectile(e);
          }
          e.attackTimer = 1.45 + Math.random() * 0.85;
        } else {
          if (absDx < e.size * 0.72 + 26 && Math.abs(player.y - e.y) < 76) {
            if (callbacks && callbacks.onHitPlayer) callbacks.onHitPlayer(e.atk, e);
          }
          e.vx = e.facing * 90;
          e.attackTimer = 1.1 + Math.random() * 0.7;
        }
      }
      return;
    }

    // 常规移动追击与前摇触发
    var engageDist = e.isBoss ? 145 : (e.size * 0.55 + 28);
    if (e.isBoss) {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        var r = Math.random();
        e.windupDir = e.facing;
        e.windupTargetX = e.x + e.facing * 260;
        if (e.skillPattern === 'orb' || (e.skillPattern === 'sigma' && r < 0.36)) {
          e.windupType = 'orb';
          e.windupTotal = 0.72;
        } else if (r < 0.54) {
          e.windupType = 'charge';
          e.windupTotal = 0.78;
        } else {
          e.windupType = 'stomp';
          e.windupTotal = 0.82;
        }
        e.windupTimer = e.windupTotal;
        return;
      }
      if (absDx > engageDist) {
        e.x += e.facing * e.speed * dt;
      }
    } else {
      if (absDx > engageDist) {
        e.x += e.facing * e.speed * dt;
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.windupType = 'melee';
          e.windupTotal = 0.38;
          e.windupTimer = 0.38;
        }
      }
    }
  }

  function drawEnemy(ctx, e, timeSec) {
    if (e.dead && e.deathTimer > 0.45) return;
    var Sprites = global.NaiwaSprites;
    var alpha = e.dead ? Math.max(0, 1 - e.deathTimer / 0.45) : 1;
    var bob = e.dead ? 0 : Math.sin(e.animPhase) * (e.isBoss ? 4.5 : 3);
    var recoilTilt = e.recoilTimer > 0 ? Math.sin(e.recoilTimer * 40) * 0.14 * e.recoilDir : 0;
    var windupScaleX = e.windupTimer > 0 ? 1.08 : (e.recoilTimer > 0 ? 0.92 : 1);
    var windupScaleY = e.windupTimer > 0 ? 0.92 : (e.recoilTimer > 0 ? 1.08 : 1);
    var drawY = e.y - e.size * 0.44;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 攻击红框/蓄力圈预警（Boss & 小怪清晰可读，零 shadowBlur）
    if (e.windupTimer > 0 && e.windupTotal > 0) {
      var p = 1 - Math.min(1, e.windupTimer / e.windupTotal);
      if (e.isBoss && e.windupType === 'charge') {
        var lineEnd = e.x + e.windupDir * 280;
        ctx.fillStyle = 'rgba(255, 62, 85, 0.18)';
        ctx.fillRect(Math.min(e.x, lineEnd), Cfg.GROUND_Y - 56, 280, 56);
        ctx.strokeStyle = 'rgba(255, 72, 92, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, Cfg.GROUND_Y - 28);
        ctx.lineTo(lineEnd, Cfg.GROUND_Y - 28);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (e.isBoss && e.windupType === 'stomp') {
        var rZone = e.size * 1.45;
        ctx.fillStyle = 'rgba(255, 58, 86, ' + (0.12 + p * 0.22).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(e.x, Cfg.GROUND_Y, rZone, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FF425E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(e.x, Cfg.GROUND_Y, rZone * p, 24 * p, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#FF4D66';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, drawY, e.size * (0.48 + (1 - p) * 0.25), 0, Math.PI * 2);
        ctx.stroke();
      }

      // 预警感叹号（提示玩家可用【唱】打断）
      ctx.fillStyle = '#FF385C';
      ctx.font = '900 ' + (e.isBoss ? 28 : 20) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(e.isBoss ? '! 可打断 !' : '!', e.x, drawY - e.size * 0.72 - Math.abs(Math.sin(timeSec * 14)) * 6);
    }

    if (Sprites) {
      Sprites.drawUnit(ctx, e.spriteId, e.x, drawY, e.size, {
        facing: e.facing,
        walkBob: bob,
        rot: recoilTilt,
        squashX: windupScaleX,
        squashY: windupScaleY,
        flashWhite: e.hitFlash > 0,
        alpha: alpha
      });
    } else {
      ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#F4C95D';
      ctx.beginPath();
      ctx.arc(e.x, drawY + bob, e.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 眩晕星星环
    if (e.stunTimer > 0 && !e.dead) {
      ctx.fillStyle = '#FFE045';
      for (var s = 0; s < 3; s++) {
        var ang = timeSec * 7 + s * 2.09;
        ctx.beginPath();
        ctx.arc(e.x + Math.cos(ang) * (e.size * 0.34), drawY - e.size * 0.62 + Math.sin(ang) * 7, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 非 Boss 小怪血条
    if (!e.isBoss && !e.dead && e.hp < e.maxHp) {
      var bw = Math.max(36, e.size * 0.8);
      var bx = e.x - bw * 0.5;
      var by = drawY - e.size * 0.68;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = '#FF5E6C';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (e.hp / e.maxHp)), 4);
    }

    ctx.restore();
  }

  global.NaiwaQuestEnemies = {
    createEnemy: createEnemy,
    interruptEnemyWindup: interruptEnemyWindup,
    updateEnemy: updateEnemy,
    drawEnemy: drawEnemy
  };
})(window);
