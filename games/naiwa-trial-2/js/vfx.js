/* ==========================================================================
   《奶蛙的试炼 修仙版》独立仙侠特效与粒子引擎 (js/vfx.js)
   - 剑气斩击弧光、多段折线天雷、金钟波纹、乾坤火尾、金箍横扫、宝箱爆裂、星辰鸿蒙粒子
   - 零外部依赖，严格控制粒子池上限以保证全端 60fps 丝滑渲染
   ========================================================================== */

(function (global) {
  'use strict';

  var MAX_PARTICLES = 460;
  var particles = [];
  var slashes = [];
  var bolts = [];
  var rings = [];
  var sweeps = [];

  function reset() {
    particles = [];
    slashes = [];
    bolts = [];
    rings = [];
    sweeps = [];
  }

  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    particles.push(p);
  }

  // 剑气命中斩击弧光 + 火花飞溅
  function spawnSwordHit(x, y, angle, opts) {
    opts = opts || {};
    var color = opts.fire ? '#fb923c' : (opts.gold ? '#fde047' : '#67e8f9');
    slashes.push({
      x: x,
      y: y,
      angle: angle || (Math.random() * Math.PI * 2),
      radius: opts.big ? 38 : 24,
      color: color,
      life: 0.22,
      maxLife: 0.22
    });
    var cnt = opts.big ? 8 : 5;
    for (var i = 0; i < cnt; i++) {
      var a = (angle || 0) + (Math.random() - 0.5) * 1.9;
      var spd = 70 + Math.random() * 165;
      addParticle({
        x: x,
        y: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 2.6,
        color: i % 2 === 0 ? '#ffffff' : color,
        life: 0.24 + Math.random() * 0.2,
        maxLife: 0.44,
        drag: 0.92,
        shape: 'spark'
      });
    }
  }

  // 连续拖尾粒子（乾坤圈 / 万剑归宗 / 丹火弹 / 剑灵）
  function spawnTrail(x, y, color, size) {
    addParticle({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 26,
      vy: (Math.random() - 0.5) * 26,
      size: size || 3.5,
      color: color || '#67e8f9',
      life: 0.24 + Math.random() * 0.14,
      maxLife: 0.38,
      drag: 0.9,
      shape: 'dot'
    });
  }

  // 多段折线发光天雷（九霄雷链 / 雷劫 / 天雷清屏符 / 鸿蒙天雷）
  function spawnLightningBolt(x1, y1, x2, y2, color, width) {
    var segs = 7;
    var pts = [{ x: x1, y: y1 }];
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    var jitter = Math.min(34, len * 0.14);
    for (var i = 1; i < segs; i++) {
      var t = i / segs;
      var off = (Math.random() - 0.5) * 2 * jitter;
      pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
    }
    pts.push({ x: x2, y: y2 });
    bolts.push({
      pts: pts,
      color: color || '#c084fc',
      width: width || 3.5,
      life: 0.26,
      maxLife: 0.26
    });
  }

  // 冲击波扩散环 + 粒子爆散
  function spawnExplosion(x, y, radius, color, count) {
    rings.push({
      x: x,
      y: y,
      r: 14,
      maxR: radius || 110,
      color: color || '#fbbf24',
      width: 4.5,
      life: 0.42,
      maxLife: 0.42
    });
    var n = count || 18;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      var spd = 75 + Math.random() * (radius * 1.8);
      addParticle({
        x: x,
        y: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 3.8,
        color: i % 3 === 0 ? '#ffffff' : (color || '#fbbf24'),
        life: 0.34 + Math.random() * 0.34,
        maxLife: 0.68,
        drag: 0.91,
        shape: i % 2 === 0 ? 'diamond' : 'dot'
      });
    }
  }

  // 扩散光环（不带大量粒子）
  function spawnRing(x, y, maxR, color, width, dur) {
    rings.push({
      x: x,
      y: y,
      r: 16,
      maxR: maxR || 140,
      color: color || '#38bdf8',
      width: width || 3.5,
      life: dur || 0.4,
      maxLife: dur || 0.4
    });
  }

  // 定海如意金箍：巨型金箍棒横扫虚影
  function spawnCudgelSweep(x, y, startAngle, radius) {
    sweeps.push({
      x: x,
      y: y,
      angle: startAngle,
      radius: radius || 220,
      life: 0.36,
      maxLife: 0.36
    });
    for (var i = 0; i < 16; i++) {
      var a = startAngle - 1.1 + (i / 15) * 2.2;
      var r = (radius || 220) * (0.65 + Math.random() * 0.35);
      addParticle({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: Math.cos(a) * 60,
        vy: Math.sin(a) * 60,
        size: 3 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#fef08a' : '#f59e0b',
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        drag: 0.92,
        shape: 'diamond'
      });
    }
  }

  // 宝箱击碎爆散特效
  function spawnChestBurst(x, y, color) {
    spawnExplosion(x, y, 130, color || '#facc15', 26);
    spawnRing(x, y, 165, '#ffffff', 2.5, 0.35);
  }

  // 仙门升级 / 鸿蒙降临大特效
  function spawnRealmBurst(x, y, color) {
    spawnExplosion(x, y, 220, color || '#38bdf8', 32);
    spawnRing(x, y, 290, '#fde047', 4, 0.6);
  }

  function update(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
    }

    for (var si = slashes.length - 1; si >= 0; si--) {
      slashes[si].life -= dt;
      if (slashes[si].life <= 0) slashes.splice(si, 1);
    }

    for (var bi = bolts.length - 1; bi >= 0; bi--) {
      bolts[bi].life -= dt;
      if (bolts[bi].life <= 0) bolts.splice(bi, 1);
    }

    for (var ri = rings.length - 1; ri >= 0; ri--) {
      var r = rings[ri];
      r.life -= dt;
      if (r.life <= 0) {
        rings.splice(ri, 1);
        continue;
      }
      var prog = 1 - r.life / r.maxLife;
      r.r = r.maxR * (1 - Math.pow(1 - prog, 2.2));
    }

    for (var swi = sweeps.length - 1; swi >= 0; swi--) {
      sweeps[swi].life -= dt;
      if (sweeps[swi].life <= 0) sweeps.splice(swi, 1);
    }
  }

  function render(ctx) {
    // 1. 冲击波扩散环（零 shadowBlur 双层柔光）
    for (var ri = 0; ri < rings.length; ri++) {
      var r = rings[ri];
      var a = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.36;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * a * 2.4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(1.2, r.width * a);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 金箍棒横扫弧影（零 shadowBlur 双层炽金弧浪）
    for (var swi = 0; swi < sweeps.length; swi++) {
      var sw = sweeps[swi];
      var sa = Math.max(0, sw.life / sw.maxLife);
      var sweepProg = 1 - sa;
      var curA = sw.angle - 1.15 + sweepProg * 2.3;
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.lineCap = 'round';
      ctx.globalAlpha = sa * 0.38;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 34 * sa;
      ctx.beginPath();
      ctx.arc(0, 0, sw.radius * 0.85, sw.angle - 1.15, curA);
      ctx.stroke();
      ctx.globalAlpha = sa;
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.86)';
      ctx.lineWidth = 14 * sa;
      ctx.beginPath();
      ctx.arc(0, 0, sw.radius * 0.85, sw.angle - 1.15, curA);
      ctx.stroke();
      // 金箍棒本体虚影
      ctx.rotate(curA);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(28, -5, sw.radius - 40, 10);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(24, -6, 18, 12);
      ctx.fillRect(sw.radius - 22, -6, 22, 12);
      ctx.restore();
    }

    // 3. 剑气斩击弧光（零 shadowBlur 双层月牙光刃）
    for (var si = 0; si < slashes.length; si++) {
      var sl = slashes[si];
      var sla = Math.max(0, sl.life / sl.maxLife);
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.lineCap = 'round';
      ctx.globalAlpha = sla * 0.36;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 9.5 * sla;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius, -0.88, 0.88);
      ctx.stroke();
      ctx.globalAlpha = sla;
      ctx.lineWidth = 4.2 * sla;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius, -0.82, 0.82);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * sla;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius, -0.55, 0.55);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 折线天雷（零 shadowBlur 三层紫金/青白电弧）
    for (var bi = 0; bi < bolts.length; bi++) {
      var bt = bolts[bi];
      var ba = Math.max(0, bt.life / bt.maxLife);
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalAlpha = ba * 0.34;
      ctx.strokeStyle = bt.color;
      ctx.lineWidth = bt.width * 3.8;
      ctx.beginPath();
      for (var k0 = 0; k0 < bt.pts.length; k0++) {
        if (k0 === 0) ctx.moveTo(bt.pts[k0].x, bt.pts[k0].y);
        else ctx.lineTo(bt.pts[k0].x, bt.pts[k0].y);
      }
      ctx.stroke();
      ctx.globalAlpha = ba * 0.88;
      ctx.lineWidth = bt.width * 1.9;
      ctx.beginPath();
      for (var k = 0; k < bt.pts.length; k++) {
        if (k === 0) ctx.moveTo(bt.pts[k].x, bt.pts[k].y);
        else ctx.lineTo(bt.pts[k].x, bt.pts[k].y);
      }
      ctx.stroke();
      ctx.globalAlpha = ba;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.4, bt.width * 0.72);
      ctx.beginPath();
      for (var k2 = 0; k2 < bt.pts.length; k2++) {
        if (k2 === 0) ctx.moveTo(bt.pts[k2].x, bt.pts[k2].y);
        else ctx.lineTo(bt.pts[k2].x, bt.pts[k2].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. 粒子池
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var pa = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = pa;
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        var s = p.size * (0.5 + pa * 0.6);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s);
        ctx.lineTo(p.x + s * 0.7, p.y);
        ctx.lineTo(p.x, p.y + s);
        ctx.lineTo(p.x - s * 0.7, p.y);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, p.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * pa, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  global.Trial2VFX = {
    reset: reset,
    update: update,
    render: render,
    spawnSwordHit: spawnSwordHit,
    spawnTrail: spawnTrail,
    spawnLightningBolt: spawnLightningBolt,
    spawnExplosion: spawnExplosion,
    spawnRing: spawnRing,
    spawnCudgelSweep: spawnCudgelSweep,
    spawnChestBurst: spawnChestBurst,
    spawnRealmBurst: spawnRealmBurst
  };
})(window);
