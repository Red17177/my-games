(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 打击感视觉特效系统（挂载 window.FAS.VFXRenderer）
   * - 硬上限对象池管理，稳守 60fps
   * - 全程严禁使用 ctx.shadowBlur
   * - 通过 world.tick 对 world.frameEvents 去重消费
   */

  var Z_PROJ = 0.85;
  var MAX_PARTICLES = 240;
  var MAX_SKID_MARKS = 60;
  var MAX_SHOCKWAVES = 28;
  var MAX_FLOAT_TEXTS = 14;
  var MAX_CONFETTI = 120;
  var MAX_GROUND_SIGILS = 18;
  var MAX_TOP_SLASHES = 18;

  var particles = [];
  var skidMarks = [];
  var shockwaves = [];
  var floatTexts = [];
  var confetti = [];
  var groundSigils = [];
  var topSlashes = [];

  var _lastConsumedTick = -1;
  var _prevPlayerSpeeds = Object.create(null);

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getZScale() {
    return (FAS.Config && FAS.Config.PROJECTION && FAS.Config.PROJECTION.zScale) || Z_PROJ;
  }

  function trimPool(arr, maxLen) {
    while (arr.length > maxLen) {
      arr.shift();
    }
  }

  function clear() {
    particles.length = 0;
    skidMarks.length = 0;
    shockwaves.length = 0;
    floatTexts.length = 0;
    confetti.length = 0;
    groundSigils.length = 0;
    topSlashes.length = 0;
    _lastConsumedTick = -1;
    _prevPlayerSpeeds = Object.create(null);
  }

  function spawnParticle(p) {
    particles.push(p);
    trimPool(particles, MAX_PARTICLES);
  }

  function spawnSkidMark(x, y, angle, length, width) {
    skidMarks.push({
      x: x,
      y: y,
      angle: angle,
      length: length || 56,
      width: width || 10,
      life: 2.5,
      maxLife: 2.5
    });
    trimPool(skidMarks, MAX_SKID_MARKS);
  }

  function spawnShockwave(sw) {
    shockwaves.push(sw);
    trimPool(shockwaves, MAX_SHOCKWAVES);
  }

  function spawnGroundSigil(sigil) {
    groundSigils.push(sigil);
    trimPool(groundSigils, MAX_GROUND_SIGILS);
  }

  function spawnTopSlash(slash) {
    topSlashes.push(slash);
    trimPool(topSlashes, MAX_TOP_SLASHES);
  }

  function spawnFloatText(x, y, z, text, color, life, opts) {
    var o = opts || {};
    floatTexts.push({
      x: x,
      y: y,
      z: z || 52,
      vy: typeof o.vy === 'number' ? o.vy : -26,
      text: text,
      color: color || '#ffffff',
      strokeColor: o.strokeColor || 'rgba(11, 18, 32, 0.92)',
      fontSize: o.fontSize || 15,
      isSkill: Boolean(o.isSkill),
      life: life || 0.85,
      maxLife: life || 0.85
    });
    trimPool(floatTexts, MAX_FLOAT_TEXTS);
  }

  function emitTackleVfx(ev) {
    var x = typeof ev.x === 'number' ? ev.x : 0;
    var y = typeof ev.y === 'number' ? ev.y : 0;
    var angle = typeof ev.angle === 'number'
      ? ev.angle
      : Math.atan2(ev.dirY || 0, ev.dirX !== undefined ? ev.dirX : 1);
    var dirX = Math.cos(angle);
    var dirY = Math.sin(angle);

    // 2.5 秒渐隐滑铲擦痕
    spawnSkidMark(x + dirX * 16, y + dirY * 16, angle, 64, 11);

    // 草屑与土黄飞溅颗粒
    var count = 12;
    for (var i = 0; i < count; i++) {
      var spread = (Math.random() - 0.5) * 1.45;
      var spd = 70 + Math.random() * 145;
      var a = angle + Math.PI + spread;
      var isDirt = i % 3 === 0;
      spawnParticle({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 6,
        z: 2 + Math.random() * 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.72,
        vz: 85 + Math.random() * 120,
        size: 2.5 + Math.random() * 2.8,
        color: isDirt ? '#a16207' : (Math.random() > 0.45 ? '#4ade80' : '#22c55e'),
        life: 0.42 + Math.random() * 0.34,
        maxLife: 0.76,
        gravity: 560,
        drag: 2.4,
        kind: 'turf'
      });
    }
  }

  function emitPassVfx(ev) {
    var x = typeof ev.x === 'number' ? ev.x : 0;
    var y = typeof ev.y === 'number' ? ev.y : 0;
    var z = typeof ev.z === 'number' ? ev.z : 6;

    // 清爽白青小波纹
    spawnShockwave({
      x: x,
      y: y,
      z: z,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 10,
      maxRadius: 38,
      lineWidth: 2.6,
      color: 'rgba(186, 230, 253, 0.92)',
      life: 0.24,
      maxLife: 0.24,
      kind: 'ring'
    });

    for (var i = 0; i < 4; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 45 + Math.random() * 65;
      spawnParticle({
        x: x,
        y: y,
        z: z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.7,
        vz: 30 + Math.random() * 45,
        size: 2.0 + Math.random() * 1.4,
        color: '#e0f2fe',
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        gravity: 160,
        drag: 4.0,
        kind: 'spark'
      });
    }
  }

  function emitShotVfx(ev) {
    var x = typeof ev.x === 'number' ? ev.x : 0;
    var y = typeof ev.y === 'number' ? ev.y : 0;
    var z = typeof ev.z === 'number' ? ev.z : 8;
    var power = clamp(typeof ev.power === 'number' ? ev.power : 0.5, 0, 1);
    var highPower = power >= 0.6;
    var angle = typeof ev.angle === 'number'
      ? ev.angle
      : Math.atan2(ev.dirY || 0, ev.dirX !== undefined ? ev.dirX : 1);

    // 方向性冲击弧
    spawnShockwave({
      x: x,
      y: y,
      z: z,
      angle: angle,
      arcSpan: highPower ? 1.55 : 1.15,
      radius: 14,
      maxRadius: highPower ? 68 : 48,
      lineWidth: highPower ? 4.4 : 3.0,
      color: highPower ? '#fde047' : '#e0f2fe',
      life: highPower ? 0.3 : 0.22,
      maxLife: highPower ? 0.3 : 0.22,
      kind: 'arc'
    });

    if (highPower) {
      spawnShockwave({
        x: x,
        y: y,
        z: z,
        angle: angle,
        arcSpan: 1.9,
        radius: 10,
        maxRadius: 46,
        lineWidth: 2.6,
        color: '#fb923c',
        life: 0.22,
        maxLife: 0.22,
        kind: 'arc'
      });
    }

    // 尾焰火星粒子
    var sparkCount = highPower ? 16 : 8;
    for (var i = 0; i < sparkCount; i++) {
      var spread = (Math.random() - 0.5) * (highPower ? 0.9 : 0.7);
      var a = angle + Math.PI + spread;
      var spd = (highPower ? 140 : 90) + Math.random() * (highPower ? 210 : 120);
      spawnParticle({
        x: x,
        y: y,
        z: z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.78,
        vz: 40 + Math.random() * (highPower ? 130 : 70),
        size: (highPower ? 2.8 : 2.1) + Math.random() * 2.2,
        color: highPower
          ? (i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#fb923c' : '#f97316'))
          : '#bae6fd',
        life: (highPower ? 0.34 : 0.24) + Math.random() * 0.2,
        maxLife: 0.54,
        gravity: highPower ? 260 : 320,
        drag: 3.0,
        kind: 'spark'
      });
    }
  }

  function emitStealOrSaveVfx(ev, isSave) {
    var x = typeof ev.x === 'number' ? ev.x : 0;
    var y = typeof ev.y === 'number' ? ev.y : 0;
    var z = typeof ev.z === 'number' ? ev.z : 10;
    var color = isSave ? '#fde047' : '#38bdf8';

    spawnShockwave({
      x: x,
      y: y,
      z: z,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 12,
      maxRadius: isSave ? 62 : 52,
      lineWidth: 3.4,
      color: color,
      life: 0.32,
      maxLife: 0.32,
      kind: 'ring'
    });

    spawnFloatText(x, y, z + 42, ev.text || (isSave ? '扑救!' : '抢断!'), color, 0.9);
  }

  function emitPlayerSwitchVfx(ev) {
    var x = typeof ev.x === 'number' && isFinite(ev.x) ? ev.x : 0;
    var y = typeof ev.y === 'number' && isFinite(ev.y) ? ev.y : 0;
    var isRed = ev.team === 'red';
    var outerColor = isRed ? '#fb923c' : '#38bdf8';
    var innerColor = '#fde047';

    // 新受控球员脚底轻快脉冲扩散环（0.24s，严禁 shadowBlur）
    spawnShockwave({
      x: x,
      y: y,
      z: 0,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 14,
      maxRadius: 46,
      lineWidth: 3.2,
      color: outerColor,
      life: 0.24,
      maxLife: 0.24,
      kind: 'ring'
    });

    spawnShockwave({
      x: x,
      y: y,
      z: 0,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 10,
      maxRadius: 30,
      lineWidth: 2.0,
      color: innerColor,
      life: 0.20,
      maxLife: 0.20,
      kind: 'ring'
    });
  }

  function emitPostVfx(ev, pitch) {
    var w = (pitch && pitch.width) || 3600;
    var h = (pitch && pitch.height) || 1600;
    var x = typeof ev.x === 'number' ? ev.x : (ev.side === 'left' ? 0 : w);
    var y = typeof ev.y === 'number' ? ev.y : h * 0.5;
    var z = typeof ev.z === 'number' ? ev.z : 48;

    spawnShockwave({
      x: x,
      y: y,
      z: z,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 8,
      maxRadius: 48,
      lineWidth: 3.0,
      color: '#fef08a',
      life: 0.24,
      maxLife: 0.24,
      kind: 'ring'
    });

    // 亮黄白色金属火花
    for (var i = 0; i < 18; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 95 + Math.random() * 210;
      spawnParticle({
        x: x,
        y: y,
        z: z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.72,
        vz: 80 + Math.random() * 190,
        size: 2.2 + Math.random() * 2.1,
        color: i % 2 === 0 ? '#ffffff' : '#fde047',
        life: 0.28 + Math.random() * 0.26,
        maxLife: 0.54,
        gravity: 680,
        drag: 1.8,
        kind: 'spark'
      });
    }
  }

  function emitGoalVfx(ev, pitch) {
    var w = (pitch && pitch.width) || 3600;
    var h = (pitch && pitch.height) || 1600;
    var side = ev.side === 'left' ? 'left' : 'right';
    var baseX = typeof ev.x === 'number' ? ev.x : (side === 'left' ? 110 : w - 110);
    var baseY = typeof ev.y === 'number' ? ev.y : h * 0.5;
    var dir = side === 'left' ? 1 : -1;

    spawnShockwave({
      x: baseX,
      y: baseY,
      z: 20,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 20,
      maxRadius: 140,
      lineWidth: 4.5,
      color: '#fde047',
      life: 0.52,
      maxLife: 0.52,
      kind: 'ring'
    });

    // 45~58 片蓝/红/金色旋转飘落彩带
    var colors = ['#3b82f6', '#ef4444', '#facc15', '#60a5fa', '#f87171', '#fef08a'];
    var count = 52;
    for (var i = 0; i < count; i++) {
      var a = (Math.random() - 0.5) * 1.9;
      var spd = 120 + Math.random() * 280;
      confetti.push({
        x: baseX + (Math.random() - 0.5) * 44,
        y: baseY + (Math.random() - 0.5) * 190,
        z: 28 + Math.random() * 68,
        vx: dir * Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.68,
        vz: 180 + Math.random() * 220,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
        w: 7 + Math.random() * 5,
        h: 3.5 + Math.random() * 2.5,
        color: colors[i % colors.length],
        life: 1.8 + Math.random() * 1.2,
        maxLife: 3.0,
        swayPhase: Math.random() * Math.PI * 2
      });
    }
    trimPool(confetti, MAX_CONFETTI);
  }

  function findPlayerById(world, playerId) {
    if (!world || !Array.isArray(world.players) || !playerId) return null;
    for (var i = 0; i < world.players.length; i++) {
      var p = world.players[i];
      if (p && p.id === playerId) return p;
    }
    return null;
  }

  function resolveStarSkillTextColor(starId, team) {
    switch (starId) {
      case 'messi': return '#7dd3fc';
      case 'ronaldo': return '#fde047';
      case 'haaland': return '#bae6fd';
      case 'kane': return '#f8fafc';
      case 'mbappe': return '#93c5fd';
      case 'neymar':
      case 'vinicius': return '#fde047';
      case 'yamal': return '#fda4af';
      case 'bellingham': return '#fef08a';
      case 'exam_king': return '#86efac';
      case 'big_fat_fish': return '#67e8f9';
      case 'naiwa': return '#fef9c3';
      case 'stinky_penguin': return '#bae6fd';
      case 'hajimi_cat': return '#fef08a';
      default: return team === 'red' ? '#fca5a5' : '#fde047';
    }
  }

  function emitGenericSprintVfx(ev, world) {
    var player = findPlayerById(world, ev.playerId);
    var x = typeof ev.x === 'number' && isFinite(ev.x) ? ev.x : (player ? player.x : 0);
    var y = typeof ev.y === 'number' && isFinite(ev.y) ? ev.y : (player ? player.y : 0);
    var facing = (player && typeof player.facing === 'number' && isFinite(player.facing))
      ? player.facing
      : (ev.team === 'red' ? Math.PI : 0);
    var backAngle = facing + Math.PI;
    var i;

    // 脚底清爽青白色疾风脉冲环（0.4s，轻盈不挡视线，零 shadowBlur）
    spawnShockwave({
      x: x,
      y: y,
      z: 1,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 10,
      maxRadius: 46,
      lineWidth: 2.8,
      color: '#67e8f9',
      life: 0.40,
      maxLife: 0.40,
      kind: 'ring'
    });
    spawnShockwave({
      x: x,
      y: y,
      z: 2,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 7,
      maxRadius: 32,
      lineWidth: 1.8,
      color: '#ecfeff',
      life: 0.34,
      maxLife: 0.34,
      kind: 'ring'
    });

    // 7 道向后喷射的短速度线粒子（持续 0.4s）
    var lineCount = 7;
    for (i = 0; i < lineCount; i++) {
      var spread = ((i / (lineCount - 1)) - 0.5) * 0.72 + (Math.random() - 0.5) * 0.14;
      var a = backAngle + spread;
      var spd = 135 + Math.random() * 115;
      var lateral = ((i / (lineCount - 1)) - 0.5) * 16;
      var perpX = -Math.sin(facing) * lateral;
      var perpY = Math.cos(facing) * lateral * 0.65;
      spawnParticle({
        x: x + perpX + Math.cos(backAngle) * 6,
        y: y + perpY + Math.sin(backAngle) * 4,
        z: 4 + Math.random() * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.7,
        vz: 8 + Math.random() * 18,
        size: 1.7 + Math.random() * 0.9,
        color: i % 2 === 0 ? '#ecfeff' : '#67e8f9',
        life: 0.36 + Math.random() * 0.04,
        maxLife: 0.40,
        gravity: 35,
        drag: 3.4,
        kind: 'speedline'
      });
    }
  }

  function emitGkPuntVfx(ev, world) {
    var player = findPlayerById(world, ev.playerId);
    var x = typeof ev.x === 'number' && isFinite(ev.x) ? ev.x : (player ? player.x : 0);
    var y = typeof ev.y === 'number' && isFinite(ev.y) ? ev.y : (player ? player.y : 0);
    var z = typeof ev.z === 'number' && isFinite(ev.z) ? ev.z : 2;
    var facing = typeof ev.angle === 'number' && isFinite(ev.angle)
      ? ev.angle
      : ((player && typeof player.facing === 'number' && isFinite(player.facing))
        ? player.facing
        : (ev.team === 'red' ? Math.PI : 0));
    var i, a, spd;

    // 门将脚下醒目的金白双层冲击扩散波（零 shadowBlur）
    spawnShockwave({
      x: x,
      y: y,
      z: z,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 16,
      maxRadius: 90,
      lineWidth: 4.4,
      color: '#facc15',
      life: 0.44,
      maxLife: 0.44,
      kind: 'ring'
    });
    spawnShockwave({
      x: x,
      y: y,
      z: z + 2,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 12,
      maxRadius: 64,
      lineWidth: 3.0,
      color: '#fef9c3',
      life: 0.36,
      maxLife: 0.36,
      kind: 'ring'
    });
    spawnShockwave({
      x: x,
      y: y,
      z: z + 4,
      angle: 0,
      arcSpan: Math.PI * 2,
      radius: 9,
      maxRadius: 42,
      lineWidth: 2.0,
      color: '#ffffff',
      life: 0.28,
      maxLife: 0.28,
      kind: 'ring'
    });

    // 向上扬起的气流弧线（突出大脚解围吊射的升空爽感）
    spawnTopSlash({
      kind: 'gk_punt_updraft',
      x: x,
      y: y,
      angle: facing,
      radius: 54,
      life: 0.42,
      maxLife: 0.42
    });

    // 向上扬起的草屑与金白气流火花
    for (i = 0; i < 12; i++) {
      a = facing + (Math.random() - 0.5) * 1.6;
      spd = 55 + Math.random() * 115;
      var isSpark = i >= 8;
      var isDirt = !isSpark && i % 3 === 0;
      spawnParticle({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        z: 2 + Math.random() * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65,
        vz: 145 + Math.random() * 165,
        size: isSpark ? (2.2 + Math.random() * 1.4) : (2.4 + Math.random() * 2.2),
        color: isSpark
          ? (i % 2 === 0 ? '#ffffff' : '#fde047')
          : (isDirt ? '#a16207' : (i % 2 === 0 ? '#4ade80' : '#22c55e')),
        life: 0.38 + Math.random() * 0.24,
        maxLife: 0.62,
        gravity: isSpark ? 220 : 520,
        drag: 2.2,
        kind: isSpark ? 'spark' : 'turf'
      });
    }
  }

  function emitStarSkillVfx(ev, world) {
    if (ev && (ev.mode === 'generic_sprint' || ev.skillId === 'generic_sprint')) {
      emitGenericSprintVfx(ev, world);
      return;
    }

    var player = findPlayerById(world, ev.playerId);
    var x = typeof ev.x === 'number' && isFinite(ev.x) ? ev.x : (player ? player.x : 0);
    var y = typeof ev.y === 'number' && isFinite(ev.y) ? ev.y : (player ? player.y : 0);
    var facing = (player && typeof player.facing === 'number' && isFinite(player.facing))
      ? player.facing
      : (ev.team === 'red' ? Math.PI : 0);
    var visualH = (player && typeof player.visualHeight === 'number' && isFinite(player.visualHeight))
      ? player.visualHeight
      : 48;
    var starId = ev.starId || (player && player.starId) || '';
    var skillName = ev.skillName || (player && player.starSkill && player.starSkill.name) || '专属技';
    var textColor = resolveStarSkillTextColor(starId, ev.team || (player && player.team));
    var i, a, spd;

    // 1. 头顶干练技能名飘字（0.9s 淡出）
    spawnFloatText(x, y, visualH + 22, skillName, textColor, 0.9, {
      vy: -30,
      fontSize: 16,
      isSkill: true,
      strokeColor: 'rgba(9, 14, 28, 0.94)'
    });

    // 2. 按 14 位全明星 starId 分化标志性主题粒子与地面光纹（严格控量保 60fps，零 shadowBlur）
    if (starId === 'messi') {
      // 天蓝 + 金色星辰弧光环
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 14, maxRadius: 72, lineWidth: 3.4, color: '#38bdf8', life: 0.45, maxLife: 0.45, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 4, angle: 0, arcSpan: Math.PI * 2, radius: 10, maxRadius: 56, lineWidth: 2.2, color: '#facc15', life: 0.38, maxLife: 0.38, kind: 'ring' });
      spawnGroundSigil({ kind: 'messi_stars', x: x, y: y, angle: facing, radius: 52, life: 0.62, maxLife: 0.62 });
      for (i = 0; i < 12; i++) {
        a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        spd = 55 + Math.random() * 95;
        spawnParticle({
          x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 8, z: 8 + Math.random() * 14,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.65, vz: 55 + Math.random() * 85,
          size: 3.6 + Math.random() * 2.4, color: i % 2 === 0 ? '#facc15' : '#7dd3fc',
          life: 0.48 + Math.random() * 0.24, maxLife: 0.72, gravity: 110, drag: 2.4, kind: 'star'
        });
      }
    } else if (starId === 'ronaldo') {
      // 红金音爆冲击环 + 火焰火星
      spawnShockwave({ x: x, y: y, z: 3, angle: 0, arcSpan: Math.PI * 2, radius: 16, maxRadius: 92, lineWidth: 4.8, color: '#ef4444', life: 0.42, maxLife: 0.42, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 6, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 68, lineWidth: 3.2, color: '#fde047', life: 0.34, maxLife: 0.34, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 16, angle: facing, arcSpan: 1.75, radius: 18, maxRadius: 76, lineWidth: 4.4, color: '#fb923c', life: 0.30, maxLife: 0.30, kind: 'arc' });
      for (i = 0; i < 18; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 120 + Math.random() * 195;
        spawnParticle({
          x: x, y: y, z: 10 + Math.random() * 14,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.72, vz: 75 + Math.random() * 135,
          size: 2.6 + Math.random() * 2.4, color: i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#ef4444' : '#f97316'),
          life: 0.36 + Math.random() * 0.24, maxLife: 0.60, gravity: 320, drag: 2.6, kind: 'spark'
        });
      }
    } else if (starId === 'haaland') {
      // 冰蓝电弧霸体震荡波
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 16, maxRadius: 96, lineWidth: 4.6, color: '#38bdf8', life: 0.46, maxLife: 0.46, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 5, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 68, lineWidth: 2.8, color: '#e0f2fe', life: 0.36, maxLife: 0.36, kind: 'ring' });
      spawnTopSlash({ kind: 'haaland_arcs', x: x, y: y, angle: facing, radius: 48, life: 0.44, maxLife: 0.44 });
      for (i = 0; i < 14; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 110 + Math.random() * 160;
        spawnParticle({
          x: x, y: y, z: 12 + Math.random() * 20,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.72, vz: 60 + Math.random() * 100,
          size: 2.4 + Math.random() * 1.8, color: i % 2 === 0 ? '#bae6fd' : '#38bdf8',
          life: 0.32 + Math.random() * 0.22, maxLife: 0.54, gravity: 220, drag: 3.0, kind: 'spark'
        });
      }
    } else if (starId === 'kane') {
      // 英格兰白蓝精准准星十字光环
      spawnGroundSigil({ kind: 'kane_crosshair', x: x, y: y, angle: facing, radius: 58, life: 0.75, maxLife: 0.75 });
      spawnShockwave({ x: x, y: y, z: 3, angle: 0, arcSpan: Math.PI * 2, radius: 14, maxRadius: 64, lineWidth: 3.0, color: '#f8fafc', life: 0.36, maxLife: 0.36, kind: 'ring' });
      for (i = 0; i < 10; i++) {
        a = facing + (Math.random() - 0.5) * 0.9;
        spd = 110 + Math.random() * 130;
        spawnParticle({
          x: x, y: y, z: 12,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.7, vz: 40 + Math.random() * 65,
          size: 2.3 + Math.random() * 1.6, color: i % 2 === 0 ? '#f8fafc' : '#3b82f6',
          life: 0.32 + Math.random() * 0.18, maxLife: 0.50, gravity: 180, drag: 3.2, kind: 'spark'
        });
      }
    } else if (starId === 'mbappe') {
      // 深蓝 + 红白音爆残影气浪
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 14, maxRadius: 70, lineWidth: 3.4, color: '#2563eb', life: 0.36, maxLife: 0.36, kind: 'ring' });
      spawnTopSlash({ kind: 'mbappe_mach', x: x, y: y, angle: facing, radius: 56, life: 0.42, maxLife: 0.42 });
      for (i = 0; i < 14; i++) {
        a = facing + Math.PI + (Math.random() - 0.5) * 0.85;
        spd = 140 + Math.random() * 190;
        var mColor = i % 3 === 0 ? '#ef4444' : (i % 3 === 1 ? '#f8fafc' : '#2563eb');
        spawnParticle({
          x: x, y: y, z: 8 + Math.random() * 18,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.68, vz: 30 + Math.random() * 55,
          size: 2.4 + Math.random() * 1.8, color: mColor,
          life: 0.30 + Math.random() * 0.20, maxLife: 0.50, gravity: 160, drag: 3.2, kind: 'spark'
        });
      }
    } else if (starId === 'neymar' || starId === 'vinicius') {
      // 巴西黄绿桑巴彩带旋风
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 64, lineWidth: 3.2, color: '#facc15', life: 0.42, maxLife: 0.42, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 5, angle: 0, arcSpan: Math.PI * 2, radius: 10, maxRadius: 50, lineWidth: 2.4, color: '#22c55e', life: 0.36, maxLife: 0.36, kind: 'ring' });
      spawnTopSlash({ kind: 'samba_vortex', x: x, y: y, angle: facing, radius: 44, life: 0.52, maxLife: 0.52 });
      for (i = 0; i < 14; i++) {
        a = (i / 14) * Math.PI * 2;
        spd = 70 + Math.random() * 105;
        spawnParticle({
          x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 6, z: 10 + Math.random() * 16,
          vx: Math.cos(a + 0.55) * spd, vy: Math.sin(a + 0.55) * spd * 0.72, vz: 65 + Math.random() * 95,
          size: 4.2 + Math.random() * 2.2, rot: Math.random() * Math.PI * 2, rotSpeed: (Math.random() - 0.5) * 14,
          color: i % 3 === 0 ? '#4ade80' : (i % 2 === 0 ? '#facc15' : '#22c55e'),
          life: 0.48 + Math.random() * 0.26, maxLife: 0.74, gravity: 180, drag: 2.2, kind: 'ribbon'
        });
      }
    } else if (starId === 'yamal') {
      // 巴萨红蓝弯月弧光
      spawnTopSlash({ kind: 'yamal_crescent', x: x, y: y, angle: facing, radius: 58, life: 0.46, maxLife: 0.46 });
      spawnShockwave({ x: x, y: y, z: 3, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 58, lineWidth: 2.8, color: '#2563eb', life: 0.36, maxLife: 0.36, kind: 'ring' });
      for (i = 0; i < 12; i++) {
        a = facing + (Math.random() - 0.5) * 1.4;
        spd = 85 + Math.random() * 125;
        spawnParticle({
          x: x, y: y, z: 14 + Math.random() * 14,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.7, vz: 45 + Math.random() * 75,
          size: 3.4 + Math.random() * 2.0, color: i % 3 === 0 ? '#facc15' : (i % 2 === 0 ? '#dc2626' : '#3b82f6'),
          life: 0.38 + Math.random() * 0.22, maxLife: 0.60, gravity: 150, drag: 2.6, kind: 'star'
        });
      }
    } else if (starId === 'bellingham') {
      // 皇马白金大范围统治圆阵
      spawnGroundSigil({ kind: 'bellingham_dominion', x: x, y: y, angle: facing, radius: 108, life: 0.85, maxLife: 0.85 });
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 18, maxRadius: 112, lineWidth: 3.6, color: '#facc15', life: 0.50, maxLife: 0.50, kind: 'ring' });
      for (i = 0; i < 14; i++) {
        a = (i / 14) * Math.PI * 2;
        spd = 40 + Math.random() * 75;
        spawnParticle({
          x: x + Math.cos(a) * 42, y: y + Math.sin(a) * 26, z: 4 + Math.random() * 10,
          vx: Math.cos(a) * spd * 0.5, vy: Math.sin(a) * spd * 0.35, vz: 75 + Math.random() * 90,
          size: 3.4 + Math.random() * 2.0, color: i % 2 === 0 ? '#f8fafc' : '#fde047',
          life: 0.52 + Math.random() * 0.26, maxLife: 0.78, gravity: 90, drag: 2.0, kind: 'star'
        });
      }
    } else if (starId === 'exam_king') {
      // 草坪粉笔绿几何抛物线虚线 + 数学符号（∫ / π / ✓100）飘浮粒子
      spawnGroundSigil({ kind: 'exam_parabola', x: x, y: y, angle: facing, radius: 120, life: 0.92, maxLife: 0.92 });
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 56, lineWidth: 2.4, color: '#4ade80', life: 0.42, maxLife: 0.42, kind: 'ring' });
      var symbols = ['∫', 'π', '✓100', '∑', '∫', 'π', '✓100', '√'];
      for (i = 0; i < symbols.length; i++) {
        a = (i / symbols.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        spd = 36 + Math.random() * 58;
        spawnParticle({
          x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 10, z: 16 + Math.random() * 20,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.6, vz: 48 + Math.random() * 58,
          size: symbols[i] === '✓100' ? 12 : 14,
          symbol: symbols[i],
          color: symbols[i] === '✓100' ? '#fde047' : (i % 2 === 0 ? '#86efac' : '#f0fdf4'),
          life: 0.68 + Math.random() * 0.26, maxLife: 0.94, gravity: 45, drag: 1.8, kind: 'math'
        });
      }
    } else if (starId === 'big_fat_fish') {
      // 清透海蓝水花浪环与气泡粒子
      spawnGroundSigil({ kind: 'water_wave', x: x, y: y, angle: facing, radius: 74, life: 0.64, maxLife: 0.64 });
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 14, maxRadius: 78, lineWidth: 3.6, color: '#38bdf8', life: 0.46, maxLife: 0.46, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 5, angle: 0, arcSpan: Math.PI * 2, radius: 10, maxRadius: 56, lineWidth: 2.2, color: '#a5f3fc', life: 0.36, maxLife: 0.36, kind: 'ring' });
      for (i = 0; i < 14; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 55 + Math.random() * 105;
        spawnParticle({
          x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 6, z: 6 + Math.random() * 16,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.68, vz: 60 + Math.random() * 95,
          size: 3.4 + Math.random() * 3.2, color: i % 2 === 0 ? '#67e8f9' : '#bae6fd',
          life: 0.50 + Math.random() * 0.28, maxLife: 0.78, gravity: 120, drag: 2.4, kind: 'bubble'
        });
      }
    } else if (starId === 'naiwa') {
      // Q 弹奶白色圆润气泡冲击波
      spawnGroundSigil({ kind: 'naiwa_jelly', x: x, y: y, angle: facing, radius: 72, life: 0.56, maxLife: 0.56 });
      spawnShockwave({ x: x, y: y, z: 3, angle: 0, arcSpan: Math.PI * 2, radius: 16, maxRadius: 78, lineWidth: 5.0, color: '#fef9c3', life: 0.44, maxLife: 0.44, kind: 'ring' });
      spawnShockwave({ x: x, y: y, z: 6, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 56, lineWidth: 3.2, color: '#ffffff', life: 0.36, maxLife: 0.36, kind: 'ring' });
      for (i = 0; i < 14; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 60 + Math.random() * 110;
        spawnParticle({
          x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 6, z: 8 + Math.random() * 14,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.7, vz: 65 + Math.random() * 85,
          size: 4.2 + Math.random() * 3.4, color: i % 2 === 0 ? '#ffffff' : '#fef3c7',
          life: 0.46 + Math.random() * 0.26, maxLife: 0.72, gravity: 140, drag: 2.5, kind: 'bubble'
        });
      }
    } else if (starId === 'stinky_penguin') {
      // 草坪淡蓝冰晶滑痕与雪花微粒
      spawnGroundSigil({ kind: 'penguin_ice', x: x, y: y, angle: facing, radius: 96, life: 1.15, maxLife: 1.15 });
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 60, lineWidth: 2.8, color: '#bae6fd', life: 0.40, maxLife: 0.40, kind: 'ring' });
      for (i = 0; i < 14; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 42 + Math.random() * 85;
        spawnParticle({
          x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 9, z: 10 + Math.random() * 20,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.65, vz: 35 + Math.random() * 65,
          size: 3.6 + Math.random() * 2.2, color: i % 2 === 0 ? '#e0f2fe' : '#bae6fd',
          life: 0.56 + Math.random() * 0.30, maxLife: 0.86, gravity: 85, drag: 2.2, kind: 'snowflake'
        });
      }
    } else if (starId === 'hajimi_cat') {
      // 三道俏皮亮白/淡金猫爪疾风残影
      spawnTopSlash({ kind: 'hajimi_claws', x: x, y: y, angle: facing, radius: 58, life: 0.44, maxLife: 0.44 });
      spawnShockwave({ x: x, y: y, z: 2, angle: 0, arcSpan: Math.PI * 2, radius: 12, maxRadius: 56, lineWidth: 2.6, color: '#fef08a', life: 0.32, maxLife: 0.32, kind: 'ring' });
      for (i = 0; i < 10; i++) {
        a = facing + (Math.random() - 0.5) * 0.9;
        spd = 135 + Math.random() * 145;
        spawnParticle({
          x: x, y: y, z: 12 + Math.random() * 14,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.7, vz: 30 + Math.random() * 55,
          size: 2.2 + Math.random() * 1.6, color: i % 2 === 0 ? '#ffffff' : '#fef08a',
          life: 0.28 + Math.random() * 0.18, maxLife: 0.46, gravity: 150, drag: 3.2, kind: 'spark'
        });
      }
    } else {
      // 默认通用全明星光环兜底
      spawnShockwave({ x: x, y: y, z: 3, angle: 0, arcSpan: Math.PI * 2, radius: 14, maxRadius: 68, lineWidth: 3.2, color: textColor, life: 0.40, maxLife: 0.40, kind: 'ring' });
      for (i = 0; i < 10; i++) {
        a = Math.random() * Math.PI * 2;
        spd = 75 + Math.random() * 110;
        spawnParticle({
          x: x, y: y, z: 12,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.7, vz: 50 + Math.random() * 75,
          size: 2.4 + Math.random() * 1.8, color: '#fde047',
          life: 0.34 + Math.random() * 0.20, maxLife: 0.54, gravity: 200, drag: 2.8, kind: 'spark'
        });
      }
    }
  }

  function sampleRunningDust(world) {
    if (!world || !Array.isArray(world.players)) return;
    for (var i = 0; i < world.players.length; i++) {
      var p = world.players[i];
      if (!p || !p.id) continue;
      var spd = Math.hypot(p.vx || 0, p.vy || 0);
      var prev = _prevPlayerSpeeds[p.id];
      _prevPlayerSpeeds[p.id] = spd;

      if (typeof prev === 'number' && prev - spd > 42 && spd > 60 && Math.random() < 0.35) {
        spawnParticle({
          x: p.x + (Math.random() - 0.5) * 8,
          y: p.y + (Math.random() - 0.5) * 4,
          z: 1,
          vx: -(p.vx || 0) * 0.25 + (Math.random() - 0.5) * 40,
          vy: -(p.vy || 0) * 0.2 + (Math.random() - 0.5) * 30,
          vz: 45 + Math.random() * 45,
          size: 1.8 + Math.random() * 1.6,
          color: '#4ade80',
          life: 0.28 + Math.random() * 0.16,
          maxLife: 0.44,
          gravity: 420,
          drag: 2.5,
          kind: 'turf'
        });
      }
    }
  }

  function updateAndConsume(world, dt) {
    var safeDt = clamp(typeof dt === 'number' && isFinite(dt) && dt > 0 ? dt : (1 / 60), 0.001, 0.05);
    var pitch = (world && world.pitch) || (FAS.Config && FAS.Config.PITCH) || null;

    // 1. 按 world.tick 去重消费 world.frameEvents
    if (world && typeof world.tick === 'number') {
      if (world.tick < _lastConsumedTick) {
        clear();
      }
      if (world.tick !== _lastConsumedTick) {
        _lastConsumedTick = world.tick;
        var events = Array.isArray(world.frameEvents) ? world.frameEvents : null;
        if (events) {
          var seenStarSkills = Object.create(null);
          for (var i = 0; i < events.length; i++) {
            var ev = events[i];
            if (!ev || !ev.type) continue;
            if (ev.type === 'tackle') emitTackleVfx(ev);
            else if (ev.type === 'pass') emitPassVfx(ev);
            else if (ev.type === 'shot') emitShotVfx(ev);
            else if (ev.type === 'steal') emitStealOrSaveVfx(ev, false);
            else if (ev.type === 'save') emitStealOrSaveVfx(ev, true);
            else if (ev.type === 'player_switch') emitPlayerSwitchVfx(ev);
            else if (ev.type === 'gk_punt') emitGkPuntVfx(ev, world);
            else if (ev.type === 'post') emitPostVfx(ev, pitch);
            else if (ev.type === 'goal') emitGoalVfx(ev, pitch);
            else if (ev.type === 'star_skill') {
              var skillKey = ev.playerId || ev.starId || ev.mode || 'default';
              if (seenStarSkills[skillKey]) continue;
              seenStarSkills[skillKey] = true;
              emitStarSkillVfx(ev, world);
            }
          }
        }
      }
    }

    // 偶尔在高速急停时带起草屑
    sampleRunningDust(world);

    // 2. 更新滑铲草皮擦痕
    for (var s = skidMarks.length - 1; s >= 0; s--) {
      skidMarks[s].life -= safeDt;
      if (skidMarks[s].life <= 0) {
        skidMarks.splice(s, 1);
      }
    }

    // 3. 更新冲击波/弧线
    for (var w = shockwaves.length - 1; w >= 0; w--) {
      var sw = shockwaves[w];
      sw.life -= safeDt;
      if (sw.life <= 0) {
        shockwaves.splice(w, 1);
      } else {
        var progress = 1 - sw.life / sw.maxLife;
        sw.radius = sw.maxRadius * (0.2 + 0.8 * (1 - (1 - progress) * (1 - progress)));
      }
    }

    // 4. 更新粒子
    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.life -= safeDt;
      if (pt.life <= 0) {
        particles.splice(p, 1);
        continue;
      }
      var dragMul = Math.exp(-pt.drag * safeDt);
      pt.vx *= dragMul;
      pt.vy *= dragMul;
      pt.vz -= pt.gravity * safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      pt.z += pt.vz * safeDt;
      if (typeof pt.rot === 'number' && typeof pt.rotSpeed === 'number') {
        pt.rot += pt.rotSpeed * safeDt;
      }
      if (pt.z < 0) {
        pt.z = 0;
        pt.vz = -pt.vz * 0.35;
        pt.vx *= 0.65;
        pt.vy *= 0.65;
      }
    }

    // 4.5 更新地面技能光纹与顶层技能挥砍特效
    for (var gs = groundSigils.length - 1; gs >= 0; gs--) {
      groundSigils[gs].life -= safeDt;
      if (groundSigils[gs].life <= 0) groundSigils.splice(gs, 1);
    }
    for (var ts = topSlashes.length - 1; ts >= 0; ts--) {
      topSlashes[ts].life -= safeDt;
      if (topSlashes[ts].life <= 0) topSlashes.splice(ts, 1);
    }

    // 5. 更新进球彩带
    for (var c = confetti.length - 1; c >= 0; c--) {
      var cf = confetti[c];
      cf.life -= safeDt;
      if (cf.life <= 0) {
        confetti.splice(c, 1);
        continue;
      }
      cf.swayPhase += safeDt * 6.5;
      cf.vx *= Math.exp(-1.5 * safeDt);
      cf.vy *= Math.exp(-1.5 * safeDt);
      cf.vz -= 210 * safeDt;
      if (cf.vz < -58) cf.vz = -58;
      cf.x += (cf.vx + Math.sin(cf.swayPhase) * 28) * safeDt;
      cf.y += cf.vy * safeDt;
      cf.z += cf.vz * safeDt;
      if (cf.z < 0) {
        cf.z = 0;
        cf.vx *= 0.4;
        cf.vy *= 0.4;
        cf.rotSpeed *= 0.5;
      }
      cf.rot += cf.rotSpeed * safeDt;
    }

    // 6. 更新飘字
    for (var t = floatTexts.length - 1; t >= 0; t--) {
      var ft = floatTexts[t];
      ft.life -= safeDt;
      if (ft.life <= 0) {
        floatTexts.splice(t, 1);
        continue;
      }
      ft.y += ft.vy * safeDt;
      ft.vy *= Math.exp(-2.8 * safeDt);
    }
  }

  /**
   * 地面层：滑铲草皮擦痕与地面扩散环（绘制在球员和足球之前）
   */
  function drawGround(ctx) {
    if (!ctx) return;

    // 草皮擦痕
    if (skidMarks.length > 0) {
      ctx.save();
      for (var i = 0; i < skidMarks.length; i++) {
        var sm = skidMarks[i];
        var alpha = clamp(sm.life / sm.maxLife, 0, 1) * 0.42;
        ctx.save();
        ctx.translate(sm.x, sm.y);
        ctx.rotate(sm.angle);
        ctx.fillStyle = 'rgba(71, 46, 18, ' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, sm.length * 0.5, sm.width * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(34, 84, 42, ' + (alpha * 0.7).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(-sm.length * 0.14, 0, sm.length * 0.34, sm.width * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 地面环形波纹
    if (shockwaves.length > 0) {
      var zScale = getZScale();
      ctx.save();
      for (var j = 0; j < shockwaves.length; j++) {
        var sw = shockwaves[j];
        if (sw.kind !== 'ring') continue;
        var a = clamp(sw.life / sw.maxLife, 0, 1);
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = sw.lineWidth * (0.55 + 0.45 * a);
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y - sw.z * zScale * 0.15, sw.radius, sw.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 全明星专属技地面光纹层（纯矢量几何/渐变，无 shadowBlur）
    if (groundSigils.length > 0) {
      ctx.save();
      for (var g = 0; g < groundSigils.length; g++) {
        var sg = groundSigils[g];
        var ga = clamp(sg.life / sg.maxLife, 0, 1);
        var prog = 1 - ga;
        ctx.save();
        ctx.translate(sg.x, sg.y);

        if (sg.kind === 'kane_crosshair') {
          var kr = sg.radius * (0.75 + 0.25 * prog);
          ctx.scale(1, 0.64);
          ctx.rotate(prog * 0.7);
          ctx.globalAlpha = ga * 0.92;
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, kr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, kr * 0.56, 0, Math.PI * 2);
          ctx.stroke();
          // 四向精准准星十字线
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-kr * 1.18, 0); ctx.lineTo(-kr * 0.35, 0);
          ctx.moveTo(kr * 0.35, 0); ctx.lineTo(kr * 1.18, 0);
          ctx.moveTo(0, -kr * 1.18); ctx.lineTo(0, -kr * 0.35);
          ctx.moveTo(0, kr * 0.35); ctx.lineTo(0, kr * 1.18);
          ctx.stroke();
        } else if (sg.kind === 'bellingham_dominion') {
          var br = sg.radius * (0.55 + 0.45 * (1 - (1 - prog) * (1 - prog)));
          ctx.scale(1, 0.64);
          ctx.globalAlpha = ga * 0.88;
          var bGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, br);
          bGrad.addColorStop(0, 'rgba(254, 249, 195, 0.28)');
          bGrad.addColorStop(0.7, 'rgba(250, 204, 21, 0.14)');
          bGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(0, 0, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.rotate(prog * 0.9);
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([14, 8]);
          ctx.beginPath();
          ctx.arc(0, 0, br, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, br * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          // 内圈菱形阵纹
          ctx.beginPath();
          ctx.moveTo(0, -br * 0.72); ctx.lineTo(br * 0.72, 0);
          ctx.lineTo(0, br * 0.72); ctx.lineTo(-br * 0.72, 0);
          ctx.closePath();
          ctx.stroke();
        } else if (sg.kind === 'exam_parabola') {
          // 草坪粉笔绿几何抛物线虚线 + 坐标刻度
          ctx.rotate(sg.angle);
          ctx.globalAlpha = ga * 0.94;
          var len = sg.radius * (0.45 + 0.55 * Math.min(1, prog * 2.4));
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.quadraticCurveTo(len * 0.55, -34, len, 0);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(187, 247, 208, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(len + 12, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          // 顶点高亮圆点与法线刻度
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(len * 0.55, -17, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(len, 0, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (sg.kind === 'penguin_ice') {
          // 草坪淡蓝冰晶滑痕
          ctx.rotate(sg.angle);
          ctx.globalAlpha = ga * 0.76;
          var iceLen = sg.radius;
          var iceGrad = ctx.createLinearGradient(-iceLen * 0.45, 0, iceLen * 0.55, 0);
          iceGrad.addColorStop(0, 'rgba(186, 230, 253, 0.0)');
          iceGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.78)');
          iceGrad.addColorStop(1, 'rgba(224, 242, 254, 0.0)');
          ctx.fillStyle = iceGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, iceLen * 0.5, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.88)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-iceLen * 0.35, -3.5); ctx.lineTo(iceLen * 0.35, -3.5);
          ctx.moveTo(-iceLen * 0.30, 3.5); ctx.lineTo(iceLen * 0.38, 3.5);
          ctx.stroke();
        } else if (sg.kind === 'messi_stars') {
          var mr = sg.radius * (0.6 + 0.4 * prog);
          ctx.scale(1, 0.62);
          ctx.rotate(prog * 2.2);
          ctx.globalAlpha = ga * 0.9;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, mr, 0, Math.PI * 1.15);
          ctx.stroke();
          ctx.strokeStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(0, 0, mr * 0.82, Math.PI, Math.PI * 2.15);
          ctx.stroke();
        } else if (sg.kind === 'water_wave') {
          var wr = sg.radius * (0.35 + 0.65 * prog);
          ctx.scale(1, 0.62);
          ctx.globalAlpha = ga * 0.78;
          var wGrad = ctx.createRadialGradient(0, 0, wr * 0.3, 0, 0, wr);
          wGrad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
          wGrad.addColorStop(0.72, 'rgba(14, 165, 233, 0.28)');
          wGrad.addColorStop(1, 'rgba(165, 243, 252, 0.0)');
          ctx.fillStyle = wGrad;
          ctx.beginPath();
          ctx.arc(0, 0, wr, 0, Math.PI * 2);
          ctx.fill();
        } else if (sg.kind === 'naiwa_jelly') {
          var nr = sg.radius * (0.4 + 0.6 * prog);
          var wobble = 1 + Math.sin(prog * 18) * 0.08;
          ctx.scale(wobble, 0.64 / wobble);
          ctx.globalAlpha = ga * 0.85;
          var nGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, nr);
          nGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
          nGrad.addColorStop(0.7, 'rgba(254, 243, 199, 0.22)');
          nGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
          ctx.fillStyle = nGrad;
          ctx.beginPath();
          ctx.arc(0, 0, nr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /**
   * 顶层特效：方向冲击弧、粒子/火花、进球彩带与飘字（绘制在球员和足球之后）
   */
  function drawTop(ctx) {
    if (!ctx) return;
    var zScale = getZScale();

    // 1. 射门方向性冲击弧
    if (shockwaves.length > 0) {
      ctx.save();
      for (var i = 0; i < shockwaves.length; i++) {
        var sw = shockwaves[i];
        if (sw.kind !== 'arc') continue;
        var alpha = clamp(sw.life / sw.maxLife, 0, 1);
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = sw.lineWidth * (0.45 + 0.55 * alpha);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(
          sw.x,
          sw.y - sw.z * zScale,
          sw.radius,
          sw.angle - sw.arcSpan * 0.5,
          sw.angle + sw.arcSpan * 0.5
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1.5 全明星专属技顶层几何挥砍 / 弧光 / 音爆 / 旋风（无 shadowBlur）
    if (topSlashes.length > 0) {
      ctx.save();
      for (var s = 0; s < topSlashes.length; s++) {
        var sl = topSlashes[s];
        var sa = clamp(sl.life / sl.maxLife, 0, 1);
        var sp = 1 - sa;
        ctx.save();
        ctx.translate(sl.x, sl.y - 16);
        ctx.globalAlpha = sa * 0.94;
        ctx.lineCap = 'round';

        if (sl.kind === 'yamal_crescent') {
          ctx.rotate(sl.angle);
          var yr = sl.radius * (0.65 + 0.35 * sp);
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 5.4 * (0.4 + 0.6 * sa);
          ctx.beginPath();
          ctx.arc(0, 0, yr, -1.05, 1.05);
          ctx.stroke();
          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 3.6 * (0.4 + 0.6 * sa);
          ctx.beginPath();
          ctx.arc(0, 0, yr - 5.5, -0.92, 0.92);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.8 * sa;
          ctx.beginPath();
          ctx.arc(0, 0, yr - 2.5, -0.65, 0.65);
          ctx.stroke();
        } else if (sl.kind === 'hajimi_claws') {
          // 三道俏皮亮白/淡金猫爪疾风残影
          ctx.rotate(sl.angle);
          var shift = sp * 28;
          var offsets = [-11, 0, 11];
          for (var cl = 0; cl < 3; cl++) {
            var oy = offsets[cl];
            ctx.strokeStyle = cl === 1 ? '#ffffff' : '#fef08a';
            ctx.lineWidth = (cl === 1 ? 3.8 : 2.8) * (0.45 + 0.55 * sa);
            ctx.beginPath();
            ctx.moveTo(-12 + shift, oy + (cl - 1) * 3);
            ctx.quadraticCurveTo(14 + shift, oy - 6, 36 + shift, oy + (cl - 1) * 2);
            ctx.stroke();
          }
        } else if (sl.kind === 'mbappe_mach') {
          // 深蓝 + 红白音爆残影气浪
          ctx.rotate(sl.angle);
          var mr = sl.radius * (0.5 + 0.5 * sp);
          var mCols = ['#2563eb', '#f8fafc', '#ef4444'];
          for (var mb = 0; mb < 3; mb++) {
            ctx.strokeStyle = mCols[mb];
            ctx.lineWidth = (3.4 - mb * 0.6) * (0.45 + 0.55 * sa);
            var bx = -mb * 10 - sp * 14;
            ctx.beginPath();
            ctx.moveTo(bx - 6, -mr * 0.45);
            ctx.quadraticCurveTo(bx + 16, 0, bx - 6, mr * 0.45);
            ctx.stroke();
          }
        } else if (sl.kind === 'samba_vortex') {
          // 巴西黄绿桑巴彩带旋风
          var rot = sp * 6.8;
          var vr = sl.radius * (0.55 + 0.45 * sp);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3.2 * (0.45 + 0.55 * sa);
          ctx.beginPath();
          ctx.ellipse(0, 4, vr, vr * 0.45, 0, rot, rot + Math.PI * 1.25);
          ctx.stroke();
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 2.6 * (0.45 + 0.55 * sa);
          ctx.beginPath();
          ctx.ellipse(0, -8, vr * 0.85, vr * 0.38, 0, rot + 2.4, rot + 2.4 + Math.PI * 1.2);
          ctx.stroke();
        } else if (sl.kind === 'haaland_arcs') {
          // 冰蓝电弧折线
          var hr = sl.radius * (0.65 + 0.35 * sp);
          for (var b = 0; b < 4; b++) {
            var ba = (b * Math.PI * 0.5) + sp * 1.8;
            ctx.strokeStyle = b % 2 === 0 ? '#bae6fd' : '#38bdf8';
            ctx.lineWidth = 2.4 * sa;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ba) * 10, Math.sin(ba) * 7);
            ctx.lineTo(Math.cos(ba + 0.22) * (hr * 0.55), Math.sin(ba + 0.22) * (hr * 0.4));
            ctx.lineTo(Math.cos(ba - 0.14) * hr, Math.sin(ba - 0.14) * (hr * 0.68));
            ctx.stroke();
          }
        } else if (sl.kind === 'gk_punt_updraft') {
          // 门将大脚吊射向上扬起的金白气流弧线
          var dirSign = Math.cos(sl.angle || 0) >= 0 ? 1 : -1;
          var lift = sp * 34;
          var span = sl.radius * (0.48 + 0.52 * sp);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3.4 * (0.4 + 0.6 * sa);
          ctx.beginPath();
          ctx.moveTo(-dirSign * 14, 14 - lift * 0.4);
          ctx.quadraticCurveTo(dirSign * (span * 0.35), -8 - lift, dirSign * (span * 0.85), -28 - lift * 1.15);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.2 * (0.4 + 0.6 * sa);
          ctx.beginPath();
          ctx.moveTo(-dirSign * 8, 18 - lift * 0.35);
          ctx.quadraticCurveTo(dirSign * (span * 0.28), -2 - lift * 0.9, dirSign * (span * 0.68), -22 - lift * 1.05);
          ctx.stroke();
          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 1.8 * sa;
          ctx.beginPath();
          ctx.moveTo(dirSign * 6, 12 - lift * 0.45);
          ctx.quadraticCurveTo(dirSign * (span * 0.52), -12 - lift * 0.85, dirSign * (span * 0.96), -18 - lift * 0.95);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. 草屑、火星、星辰、气泡、雪花、彩带与数学符号粒子
    if (particles.length > 0) {
      ctx.save();
      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        var pa = clamp(pt.life / pt.maxLife, 0, 1);
        var py = pt.y - pt.z * zScale;
        ctx.globalAlpha = pa;
        ctx.fillStyle = pt.color;

        if (pt.kind === 'spark') {
          var tail = 0.028;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = pt.size * 0.85;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.x, py);
          ctx.lineTo(pt.x - pt.vx * tail, py - (pt.vy - pt.vz * zScale) * tail);
          ctx.stroke();
        } else if (pt.kind === 'speedline') {
          var sTail = 0.055;
          ctx.globalAlpha = pa * 0.88;
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = pt.size * (0.65 + 0.35 * pa);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.x, py);
          ctx.lineTo(pt.x - pt.vx * sTail, py - (pt.vy - pt.vz * zScale) * sTail);
          ctx.stroke();
        } else if (pt.kind === 'star') {
          var sr = pt.size * (0.55 + 0.45 * pa);
          ctx.beginPath();
          ctx.moveTo(pt.x, py - sr);
          ctx.quadraticCurveTo(pt.x + sr * 0.2, py - sr * 0.2, pt.x + sr, py);
          ctx.quadraticCurveTo(pt.x + sr * 0.2, py + sr * 0.2, pt.x, py + sr);
          ctx.quadraticCurveTo(pt.x - sr * 0.2, py + sr * 0.2, pt.x - sr, py);
          ctx.quadraticCurveTo(pt.x - sr * 0.2, py - sr * 0.2, pt.x, py - sr);
          ctx.closePath();
          ctx.fill();
        } else if (pt.kind === 'bubble') {
          var brd = pt.size * (0.6 + 0.4 * pa);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 1.5;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.beginPath();
          ctx.arc(pt.x, py, brd, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pt.x - brd * 0.32, py - brd * 0.32, Math.max(0.8, brd * 0.24), 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'snowflake') {
          var fr = pt.size * (0.65 + 0.35 * pa);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (var fl = 0; fl < 3; fl++) {
            var fa = fl * Math.PI / 3;
            ctx.moveTo(pt.x - Math.cos(fa) * fr, py - Math.sin(fa) * fr);
            ctx.lineTo(pt.x + Math.cos(fa) * fr, py + Math.sin(fa) * fr);
          }
          ctx.stroke();
        } else if (pt.kind === 'ribbon') {
          ctx.save();
          ctx.translate(pt.x, py);
          ctx.rotate(pt.rot || 0);
          ctx.fillRect(-pt.size * 0.75, -pt.size * 0.28, pt.size * 1.5, pt.size * 0.56);
          ctx.restore();
        } else if (pt.kind === 'math') {
          ctx.font = '800 ' + Math.round(pt.size) + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = 'rgba(11, 18, 32, 0.82)';
          ctx.lineWidth = 2.6;
          ctx.strokeText(pt.symbol || 'π', pt.x, py);
          ctx.fillText(pt.symbol || 'π', pt.x, py);
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, py, pt.size * (0.5 + 0.5 * pa), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 3. 进球庆典彩带
    if (confetti.length > 0) {
      ctx.save();
      for (var c = 0; c < confetti.length; c++) {
        var cf = confetti[c];
        var ca = clamp(cf.life / 0.6, 0, 1);
        ctx.save();
        ctx.globalAlpha = ca;
        ctx.translate(cf.x, cf.y - cf.z * zScale);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. 抢断 / 扑救 / 全明星技能名飘字
    if (floatTexts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (var t = 0; t < floatTexts.length; t++) {
        var ft = floatTexts[t];
        var ta = clamp(ft.life / (ft.maxLife * 0.45), 0, 1);
        var fy = ft.y - ft.z * zScale;
        var fSize = ft.fontSize || 15;
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.translate(ft.x, fy);
        if (ft.isSkill) {
          var age = ft.maxLife - ft.life;
          var popScale = age < 0.12 ? (0.82 + (age / 0.12) * 0.24) : 1.0;
          ctx.scale(popScale, popScale);
        }
        ctx.font = '800 ' + fSize + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.strokeStyle = ft.strokeColor || 'rgba(11, 18, 32, 0.9)';
        ctx.lineWidth = ft.isSkill ? 4.0 : 3.5;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  FAS.VFXRenderer = {
    updateAndConsume: updateAndConsume,
    drawGround: drawGround,
    drawTop: drawTop,
    clear: clear
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
