(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;
  var Sprites = global.NaiwaSprites;

  function createEnemy(id, x, stageIdx, isBoss, customHp) {
    var st = Cfg.STAGES[stageIdx || 0] || Cfg.STAGES[0];
    var scale = 1 + (stageIdx || 0) * 0.42;
    var hp = customHp || (isBoss ? st.bossHp : Math.round(130 * scale));
    return {
      id: id,
      name: isBoss ? st.bossName : id,
      isBoss: !!isBoss,
      x: x,
      y: Cfg.GROUND_Y,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: hp,
      maxHp: hp,
      bars: isBoss ? (st.bossBars || 3) : 1,
      atk: Math.round((isBoss ? 28 : 14) * scale),
      spd: isBoss ? 120 : 105,
      size: isBoss ? 102 : 58,
      alive: true,
      stunTimer: 0,
      flashTimer: 0,
      atkTimer: 1.0,
      skillTimer: 2.5,
      patternIdx: 0,
      phase2Triggered: false,
      isDragonSummon: id === 'zodiac_dragon' && !isBoss,
      superArmor: isBoss,
      chargeTimer: 0,
      state: 'chase'
    };
  }

  function updateEnemy(e, dt, player, level, callbacks) {
    if (!e.alive) return;
    if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.vy = Math.min(920, e.vy + 1400 * dt);
      e.y += e.vy * dt;
      if (e.y >= Cfg.GROUND_Y) { e.y = Cfg.GROUND_Y; e.vy = 0; }
      return;
    }

    // 垂直重力（被挑飞浮空时生效）
    if (e.y < Cfg.GROUND_Y || e.vy < 0) {
      e.vy = Math.min(920, e.vy + 1400 * dt);
      e.y += e.vy * dt;
      if (e.y >= Cfg.GROUND_Y) { e.y = Cfg.GROUND_Y; e.vy = 0; }
    }

    var dx = player.x - e.x;
    var absDx = Math.abs(dx);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.atkTimer > 0) e.atkTimer -= dt;
    if (e.skillTimer > 0) e.skillTimer -= dt;
    if (e.chargeTimer > 0) {
      e.chargeTimer -= dt;
      if (e.chargeTimer <= 0) {
        e.vx = 0;
        e.state = 'chase';
      }
    }

    // Boss 专属机制
    if (e.isBoss && e.skillTimer <= 0) {
      e.skillTimer = 3.2;
      e.patternIdx = (e.patternIdx + 1) % 3;

      if (e.id === 'zodiac_pig') {
        // 1关 奶猪：翻滚冲撞 + 泰山压顶
        if (e.patternIdx === 0) {
          e.vx = e.facing * 420;
          e.state = 'charge';
          e.chargeTimer = 0.5;
        } else {
          e.vy = -520;
          level.addFloatText(e.x, e.y - 90, '🐷 泰山压顶!', '#fca5a5');
          level.hazards.push({ kind: 'shockwave', x: e.x, y: Cfg.GROUND_Y, vx: e.facing * 240, dmg: e.atk, r: 34, life: 1.4 });
        }
      } else if (e.id === 'zodiac_monkey') {
        // 2关 奶猴：三连跳砸 + 2分身
        if (e.patternIdx === 0 && level.enemies.length < 4) {
          level.addFloatText(e.x, e.y - 95, '🐵 猴毛分身术!', '#fde047');
          level.enemies.push(createEnemy('zodiac_monkey', e.x - 110, 1, false, 180));
          level.enemies.push(createEnemy('zodiac_monkey', e.x + 110, 1, false, 180));
        } else {
          e.vy = -500;
          e.vx = e.facing * 240;
        }
      } else if (e.id === 'zodiac_tiger') {
        // 3关 奶虎：红光扑杀 + 贴地王字波
        if (e.patternIdx === 0) {
          e.vx = e.facing * 480;
          level.addFloatText(e.x, e.y - 95, '🐯 猛虎扑杀!', '#fb923c');
        } else {
          level.hazards.push({ kind: 'king_wave', x: e.x, y: Cfg.GROUND_Y - 18, vx: e.facing * 320, dmg: e.atk * 1.2, r: 28, life: 2.0 });
        }
      } else if (e.id === 'dounai') {
        // 4关 豆奶：瞬移 + 追踪黑球 + 落雷预警阵
        if (e.patternIdx === 0) {
          e.x = Math.max(level.camX + 80, Math.min(level.camX + Cfg.LOGICAL_W - 80, player.x + (player.x > level.camX + 480 ? -240 : 240)));
          level.addFloatText(e.x, e.y - 90, '✨ 豆奶瞬移!', '#c084fc');
        } else if (e.patternIdx === 1) {
          level.hazards.push({ kind: 'dark_orb', x: e.x, y: e.y - 45, vx: e.facing * 180, dmg: e.atk, r: 16, homing: true, life: 2.8 });
        } else {
          level.hazards.push({ kind: 'lightning', x: player.x, y: Cfg.GROUND_Y, timer: 0.85, dmg: e.atk * 1.35, r: 42 });
        }
      } else if (e.id === 'sigma_nai') {
        // 5关 西格玛奶：半血召唤奶龙 + 霸体连招
        if (!e.phase2Triggered && e.hp <= e.maxHp * 0.5) {
          e.phase2Triggered = true;
          level.addFloatText(e.x, e.y - 110, '🐉 半血狂怒！召唤奶龙!!', '#FFE045');
          var dragon = createEnemy('zodiac_dragon', Math.min(level.roomMaxX - 90, e.x + 120), 4, false, 1100);
          dragon.size = 92;
          dragon.isDragonSummon = true;
          level.enemies.push(dragon);
        }
        level.hazards.push({ kind: 'shockwave', x: e.x, y: Cfg.GROUND_Y, vx: e.facing * 300, dmg: e.atk * 1.25, r: 36, life: 1.8 });
      }
    } else if (e.isDragonSummon && e.skillTimer <= 0) {
      e.skillTimer = 2.8;
      level.addFloatText(e.x, e.y - 95, '🔥 奶龙龙息横扫!', '#f97316');
      level.hazards.push({ kind: 'dragon_breath', x: e.x + e.facing * 45, y: e.y - 45, vx: e.facing * 340, dmg: e.atk, r: 26, life: 1.6 });
    }

    if (e.state === 'charge') {
      e.x += e.vx * dt;
    } else if (absDx > (e.isBoss ? 72 : 52)) {
      e.x += e.facing * e.spd * dt;
    } else if (e.atkTimer <= 0) {
      e.atkTimer = e.isBoss ? 1.35 : 1.5;
      if (callbacks && callbacks.onHitPlayer) {
        callbacks.onHitPlayer(e.atk, e.facing);
      }
    }

    e.x = Math.max(level.roomMinX + 24, Math.min(level.roomMaxX - 24, e.x));
  }

  function drawEnemy(ctx, e, time) {
    if (!e.alive || !Sprites) return;
    var bob = Math.sin(time * 8 + e.x * 0.02) * 3;
    ctx.save();
    if (e.stunTimer > 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = '900 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫 眩晕', e.x, e.y - e.size * 0.95);
    }
    Sprites.drawUnit(ctx, e.id, e.x, e.y - e.size * 0.42, e.size, {
      facing: e.facing,
      walkBob: bob,
      flashWhite: e.flashTimer > 0
    });
    if (!e.isBoss) {
      var bw = 42;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.size * 0.96, bw, 5);
      ctx.fillStyle = '#f87171';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.size * 0.96, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
    ctx.restore();
  }

  global.NaiwaQuestEnemies = {
    createEnemy: createEnemy,
    updateEnemy: updateEnemy,
    drawEnemy: drawEnemy
  };
})(window);
