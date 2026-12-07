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
      atkAnimTimer: 0,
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
    var walk = Math.abs(Math.sin(time * 10 + u.phase));
    var bob = walk * -4.5;
    var atkP = u.atkAnimTimer > 0 ? (u.atkAnimTimer / 0.22) : 0;
    var sx = 1 + atkP * 0.14;
    var sy = 1 - atkP * 0.10;
    var rot = atkP > 0 ? (u.dir * 0.12 * atkP) : (Math.sin(time * 10 + u.phase) * 0.04);

    ctx.save();
    // 阵营脚底识别圈（确保相同兵种双方一眼区分）
    ctx.strokeStyle = u.side === 'player' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(248, 113, 113, 0.72)';
    ctx.lineWidth = u.isElite ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + u.size * 0.40, u.size * 0.36, u.size * 0.11, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 精英双倍属性金环
    if (u.isElite) {
      ctx.strokeStyle = '#FFE045';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.size * 0.37, u.size * 0.46, u.size * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (hasBuff) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(u.x, u.y + u.size * 0.38, u.size * 0.41, u.size * 0.13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    Sprites.drawUnit(ctx, u.id, u.x, u.y, u.size, {
      facing: u.dir,
      walkBob: bob,
      squashX: sx,
      squashY: sy,
      rot: rot,
      flashWhite: u.flashTimer > 0
    });

    // 精英头顶小金星与阵营旗标
    if (u.isElite) {
      ctx.fillStyle = '#FFE045';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', u.x, u.y - u.size * 0.74);
    }

    // 迷你血条
    var bw = Math.max(26, u.size * 0.68);
    var bx = u.x - bw * 0.5;
    var by = u.y - u.size * 0.64;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(bx, by, bw, 4.5);
    ctx.fillStyle = u.side === 'player' ? '#4ade80' : '#f87171';
    ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4.5);
    ctx.restore();
  }

  global.NaiwaWarUnits = {
    createUnit: createUnit,
    getCounterMultiplier: getCounterMultiplier,
    drawUnit: drawUnit
  };
})(window);
