(function (global) {
  'use strict';

  var Cfg = global.NaiwaWarConfig;
  var Sprites = global.NaiwaSprites;

  var unitSeq = 1;

  function createUnit(defId, side, x, yOffset, isElite) {
    var def = Cfg.UNIT_MAP[defId] || Cfg.UNIT_MAP.mini_naiwa;
    var hpMul = isElite ? 2.0 : 1.0;
    var atkMul = isElite ? 1.8 : 1.0;
    return {
      uid: unitSeq++,
      id: def.id,
      name: (isElite ? '★精英' : '') + def.name,
      side: side, // 'player' | 'enemy'
      dir: side === 'player' ? 1 : -1,
      x: x,
      y: Cfg.GROUND_Y + (yOffset || 0),
      hp: Math.round(def.hp * hpMul),
      maxHp: Math.round(def.hp * hpMul),
      atk: Math.round(def.atk * atkMul),
      spd: def.spd,
      range: def.range,
      cd: def.cd,
      atkTimer: Math.random() * 0.2,
      size: Math.round(def.size * (isElite ? 1.16 : 1.0)),
      ranged: !!def.ranged,
      aoe: def.aoe || 0,
      knockback: def.knockback || 0,
      antiKnockback: !!def.antiKnockback,
      deathPoison: !!def.deathPoison,
      counters: def.counters || [],
      isElite: !!isElite,
      cost: def.cost,
      slowTimer: 0,
      flashTimer: 0,
      alive: true,
      phase: Math.random() * Math.PI * 2,
      easterChecked: false
    };
  }

  function getCounterMultiplier(attacker, defenderId) {
    if (!attacker || !Array.isArray(attacker.counters)) return 1.0;
    return attacker.counters.indexOf(defenderId) !== -1 ? Cfg.COUNTER_MULT : 1.0;
  }

  function drawUnit(ctx, u, time, hasBuff) {
    if (!u.alive || !Sprites) return;
    var bob = Math.abs(Math.sin(time * 9 + u.phase)) * -4;

    ctx.save();
    // 精英双倍属性金环
    if (u.isElite) {
      ctx.strokeStyle = '#FFE045';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.size * 0.34, u.size * 0.44, u.size * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (hasBuff) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.size * 0.36, u.size * 0.38, u.size * 0.12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    Sprites.drawUnit(ctx, u.id, u.x, u.y, u.size, {
      facing: u.dir,
      walkBob: bob,
      flashWhite: u.flashTimer > 0
    });

    // 迷你血条
    var bw = Math.max(26, u.size * 0.68);
    var bx = u.x - bw * 0.5;
    var by = u.y - u.size * 0.62;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = u.side === 'player' ? '#4ade80' : '#f87171';
    ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4);
    ctx.restore();
  }

  global.NaiwaWarUnits = {
    createUnit: createUnit,
    getCounterMultiplier: getCounterMultiplier,
    drawUnit: drawUnit
  };
})(window);
