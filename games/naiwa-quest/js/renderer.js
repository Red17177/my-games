(function (global) {
  'use strict';

  // =========================================================================
  // 2.5D 深度渲染器 (window.QuestRenderer)
  // - 严禁模糊阴影，全部高光/辉光用多层径向/线性渐变与描边实现
  // - 合并主角、敌人/Boss、零食箱、地面甜品按地面 Y 深度排序绘制
  // - 完整渲染 4 段舞步残影弧、6 档甜品唱技、Rap 觉醒节拍环与通关两拍演出
  // =========================================================================

  var LOGICAL_W = 960;
  var LOGICAL_H = 540;

  // enemies.js ID -> sprites.js ID 精准映射表
  var ENEMY_SPRITE_MAP = {
    banana_naiwa: 'banana',
    cheese_naiwa: 'cheese',
    cactus_naiwa: 'cactus',
    sushi_naiwa: 'sushi',
    donut_naiwa: 'donut',
    rage_naiwa: 'angry_naiwa',
    fried_egg_boss: 'fried_egg',
    croissant_boss: 'croissant',
    ice_cream_boss: 'ice_cream',
    popcorn_boss: 'popcorn',
    burger_boss: 'burger',
    boba_boss: 'boba',
    astronaut_boss: 'astronaut',
    baby_naiwa: 'baby_naiwa',
    angry_naiwa: 'angry_naiwa'
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function resolveSpriteEnemyId(enemy) {
    if (!enemy) return 'baby_naiwa';
    var raw = enemy.spriteId || enemy.id || 'baby_naiwa';
    if (ENEMY_SPRITE_MAP[raw]) return ENEMY_SPRITE_MAP[raw];
    var Sprites = global.QuestSprites;
    if (Sprites && Array.isArray(Sprites.ENEMY_IDS) && Sprites.ENEMY_IDS.indexOf(raw) !== -1) {
      return raw;
    }
    return 'baby_naiwa';
  }

  function drawEllipseShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(28, 16, 10, ' + (alpha != null ? alpha : 0.24).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, Math.max(4, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // 1. 兜底 3 关视差街景（若 window.QuestStages.drawBackground 已就绪则优先调用）
  // =========================================================================
  function drawFallbackBackground(ctx, stageIndex, cameraX, timeSec, w, h, laneMinY, laneMaxY) {
    var idx = stageIndex || 0;
    var sky = ctx.createLinearGradient(0, 0, 0, laneMinY);
    if (idx === 0) {
      // 第 1 关：甜品商业街（奶油夕阳糖果街景）
      sky.addColorStop(0, '#4B286D');
      sky.addColorStop(0.55, '#C86D8A');
      sky.addColorStop(1, '#FFD7A8');
    } else if (idx === 1) {
      // 第 2 关：热带甜品绿洲（碧海金滩椰林）
      sky.addColorStop(0, '#0E7490');
      sky.addColorStop(0.55, '#38BDF8');
      sky.addColorStop(1, '#FEF08A');
    } else {
      // 第 3 关：星际零食天空城（紫金霓虹太空城）
      sky.addColorStop(0, '#0F0A26');
      sky.addColorStop(0.55, '#311B66');
      sky.addColorStop(1, '#6D28D9');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, laneMinY + 20);

    // 远景建筑 / 椰树 / 行星视差层
    var farScroll = -(cameraX * 0.22) % 320;
    ctx.save();
    for (var bx = farScroll - 320; bx < w + 320; bx += 160) {
      if (idx === 0) {
        // 糖果店轮廓与雨棚
        ctx.fillStyle = 'rgba(72, 34, 88, 0.34)';
        ctx.fillRect(bx + 8, laneMinY - 148, 128, 148);
        ctx.fillStyle = '#FFE4C4';
        ctx.fillRect(bx + 18, laneMinY - 118, 108, 118);
        // 条纹遮阳棚
        for (var st = 0; st < 6; st++) {
          ctx.fillStyle = st % 2 === 0 ? '#FF6B9D' : '#FFFDF5';
          ctx.fillRect(bx + 14 + st * 19.5, laneMinY - 90, 19.5, 18);
        }
        // 暖色橱窗
        ctx.fillStyle = '#FFF3B0';
        ctx.fillRect(bx + 32, laneMinY - 58, 80, 40);
      } else if (idx === 1) {
        // 远景海面与棕榈树
        ctx.fillStyle = 'rgba(14, 165, 233, 0.45)';
        ctx.fillRect(0, laneMinY - 64, w, 64);
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(bx + 70, laneMinY - 8);
        ctx.quadraticCurveTo(bx + 84, laneMinY - 78, bx + 64, laneMinY - 135);
        ctx.stroke();
        ctx.fillStyle = '#16A34A';
        for (var lf = 0; lf < 5; lf++) {
          var a = -Math.PI + lf * 0.62 + Math.sin(timeSec * 1.4 + bx) * 0.05;
          ctx.beginPath();
          ctx.ellipse(bx + 64 + Math.cos(a) * 26, laneMinY - 135 + Math.sin(a) * 14, 30, 9, a, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // 星空点与漂浮甜甜圈星球
        ctx.fillStyle = 'rgba(255, 250, 205, 0.72)';
        ctx.beginPath();
        ctx.arc(bx + 32, 54 + ((bx * 17) % 90), 2.2, 0, Math.PI * 2);
        ctx.arc(bx + 114, 38 + ((bx * 29) % 105), 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
        ctx.beginPath();
        ctx.arc(bx + 85, laneMinY - 122, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(bx + 85, laneMinY - 122, 54, 11, -0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 2.5D 可行走街道地面（清晰区分顶沿路缘与前景地砖）
    var floorGrad = ctx.createLinearGradient(0, laneMinY - 18, 0, h);
    if (idx === 0) {
      floorGrad.addColorStop(0, '#F5D5B2');
      floorGrad.addColorStop(0.14, '#E8B88A');
      floorGrad.addColorStop(1, '#B87B54');
    } else if (idx === 1) {
      floorGrad.addColorStop(0, '#FDE68A');
      floorGrad.addColorStop(0.16, '#F5CB76');
      floorGrad.addColorStop(1, '#D99B48');
    } else {
      floorGrad.addColorStop(0, '#4C2A85');
      floorGrad.addColorStop(0.16, '#361D66');
      floorGrad.addColorStop(1, '#1E1142');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, laneMinY - 18, w, h - laneMinY + 18);

    // 路缘边线
    ctx.fillStyle = idx === 2 ? '#A855F7' : '#FFF7E8';
    ctx.fillRect(0, laneMinY - 22, w, 6);

    // 地面透视格线（强化 2.5D 纵深感）
    var tileScroll = -(cameraX % 120);
    ctx.strokeStyle = idx === 2 ? 'rgba(192, 132, 252, 0.24)' : 'rgba(92, 50, 20, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var tx = tileScroll - 120; tx < w + 120; tx += 120) {
      ctx.moveTo(tx, laneMinY - 16);
      ctx.lineTo(tx - 38, h);
    }
    ctx.moveTo(0, (laneMinY + laneMaxY) * 0.5);
    ctx.lineTo(w, (laneMinY + laneMaxY) * 0.5);
    ctx.stroke();
  }

  function drawStageBackground(ctx, state, w, h) {
    var Stages = global.QuestStages;
    var stageIdx = state.stageIndex || 0;
    var camX = state.cameraX || 0;
    var t = state.time || 0;
    if (Stages && typeof Stages.drawBackground === 'function') {
      try {
        Stages.drawBackground(ctx, stageIdx, camX, t, w, h);
        return;
      } catch (e) {}
    }
    drawFallbackBackground(ctx, stageIdx, camX, t, w, h, state.laneMinY || 276, state.laneMaxY || 498);
  }

  // =========================================================================
  // 2. 地面层：预警红框/红圈、持续毒池/漩涡、震地波、激光、Rap 黄金底环
  // =========================================================================
  function drawEnemyTelegraph(ctx, e, timeSec) {
    var tg = e.telegraph;
    if (!tg) return;
    var p = clamp(tg.progress || 0, 0, 1);
    var pulse = 0.72 + Math.sin(timeSec * 22) * 0.25;

    ctx.save();
    if (tg.kind === 'rect') {
      var dir = tg.dir || e.facing || 1;
      var len = tg.len || 240;
      var dh = tg.depthH || 44;
      var x0 = dir > 0 ? tg.x : tg.x - len;
      var y0 = tg.y - dh * 0.5;

      // 淡红底带
      ctx.fillStyle = 'rgba(255, 48, 86, 0.18)';
      ctx.fillRect(x0, y0, len, dh);

      // 随蓄力填满的充能条
      var fillLen = len * p;
      ctx.fillStyle = 'rgba(255, 58, 92, ' + (0.28 + p * 0.24).toFixed(2) + ')';
      ctx.fillRect(dir > 0 ? tg.x : tg.x - fillLen, y0, fillLen, dh);

      // 锐利虚线红框
      ctx.strokeStyle = 'rgba(255, 72, 102, ' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 6]);
      ctx.strokeRect(x0, y0, len, dh);
      ctx.setLineDash([]);
    } else {
      var r = tg.r || 70;
      var dr = tg.depthR || r * 0.48;
      ctx.fillStyle = 'rgba(255, 48, 86, 0.16)';
      ctx.beginPath();
      ctx.ellipse(tg.x, tg.y, r, dr, 0, 0, Math.PI * 2);
      ctx.fill();

      // 内扩充能红圈
      ctx.fillStyle = 'rgba(255, 54, 88, 0.26)';
      ctx.beginPath();
      ctx.ellipse(tg.x, tg.y, Math.max(4, r * p), Math.max(2, dr * p), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 68, 96, ' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(tg.x, tg.y, r, dr, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boss 招式预警字标
    if (tg.label) {
      ctx.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#3B0814';
      var lx = tg.kind === 'rect' ? (tg.x + (tg.dir || 1) * (tg.len || 200) * 0.45) : tg.x;
      var ly = tg.y - (tg.depthR || 26) - 8;
      ctx.strokeText('⚠ ' + tg.label, lx, ly);
      ctx.fillStyle = '#FFE4E8';
      ctx.fillText('⚠ ' + tg.label, lx, ly);
    }
    ctx.restore();
  }

  function drawGroundHazards(ctx, state) {
    var list = state.hazards;
    if (!list || list.length === 0) return;
    var t = state.time || 0;

    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      ctx.save();

      if (h.kind === 'yolk_pool' || h.kind === 'frost_zone' || h.kind === 'cheese_pool') {
        var fade = clamp((h.life || 1) / 0.8, 0, 1);
        ctx.globalAlpha = fade;
        var g = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.r || 64);
        if (h.kind === 'frost_zone') {
          g.addColorStop(0, 'rgba(186, 245, 255, 0.72)');
          g.addColorStop(0.7, 'rgba(56, 189, 248, 0.42)');
          g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else if (h.kind === 'yolk_pool') {
          g.addColorStop(0, 'rgba(255, 200, 32, 0.82)');
          g.addColorStop(0.68, 'rgba(245, 158, 11, 0.56)');
          g.addColorStop(1, 'rgba(217, 119, 6, 0)');
        } else {
          g.addColorStop(0, 'rgba(255, 224, 96, 0.84)');
          g.addColorStop(0.72, 'rgba(251, 191, 36, 0.52)');
          g.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.r || 64, h.depthR || 34, 0, 0, Math.PI * 2);
        ctx.fill();

        // 冒泡细节
        ctx.strokeStyle = h.kind === 'frost_zone' ? '#E0F7FA' : '#FFF8DC';
        ctx.lineWidth = 1.6;
        var bubR = 4 + (Math.sin(t * 6 + i) * 0.5 + 0.5) * 5;
        ctx.beginPath();
        ctx.ellipse(h.x + Math.cos(i * 2.1) * (h.r * 0.35), h.y + Math.sin(i * 1.7) * (h.depthR * 0.3), bubR, bubR * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.kind === 'tea_vortex') {
        var vf = clamp((h.life || 1) / 0.6, 0, 1);
        ctx.globalAlpha = vf;
        var vg = ctx.createRadialGradient(h.x, h.y, 8, h.x, h.y, h.pullRadius || 270);
        vg.addColorStop(0, 'rgba(139, 90, 43, 0.72)');
        vg.addColorStop(0.32, 'rgba(212, 163, 115, 0.45)');
        vg.addColorStop(1, 'rgba(212, 163, 115, 0)');
        ctx.fillStyle = vg;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.pullRadius || 270, (h.pullRadius || 270) * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();

        // 旋转奶茶漩涡弧与珍珠
        ctx.strokeStyle = 'rgba(255, 243, 214, 0.75)';
        ctx.lineWidth = 2.6;
        for (var sp = 0; sp < 4; sp++) {
          var a0 = (h.spin || 0) + sp * (Math.PI * 0.5);
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, 48 + sp * 28, (48 + sp * 28) * 0.44, 0, a0, a0 + 1.3);
          ctx.stroke();
        }
        ctx.fillStyle = '#2B1712';
        for (var bp = 0; bp < 6; bp++) {
          var ba = -(h.spin || 0) * 1.3 + bp * 1.04;
          var br = 36 + (bp % 3) * 32;
          ctx.beginPath();
          ctx.arc(h.x + Math.cos(ba) * br, h.y + Math.sin(ba) * br * 0.44, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.kind === 'shockwave_ring' || h.kind === 'gravity_pulse') {
        var sf = clamp((h.life || 0.2) / (h.maxLife || 1.4), 0, 1);
        ctx.globalAlpha = sf;
        ctx.strokeStyle = h.color || '#FFB300';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.r, h.depthR || h.r * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FFFDE7';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, Math.max(2, h.r - 4), Math.max(2, (h.depthR || h.r * 0.44) - 2), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (h.kind === 'delayed_bomb' || h.kind === 'snack_meteor') {
        var r = h.r || 68;
        var dr = h.depthR || 42;
        if (!h.triggered) {
          var pr = clamp(h.progress || 0, 0, 1);
          ctx.fillStyle = 'rgba(255, 56, 92, 0.20)';
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, r, dr, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 62, 98, 0.30)';
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, Math.max(4, r * pr), Math.max(2, dr * pr), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FF3B6B';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, r, dr, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 陨石/爆米花从高空俯冲可见轨迹
          if (pr > 0.35) {
            var fallZ = (1 - pr) * 440;
            ctx.fillStyle = h.kind === 'snack_meteor' ? '#E040FB' : '#FFF176';
            ctx.beginPath();
            ctx.arc(h.x, h.y - fallZ - 14, h.kind === 'snack_meteor' ? 18 : 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        } else {
          // 爆裂瞬间光柱与气浪
          var ba2 = clamp((h.activeDur || 0.1) / 0.30, 0, 1);
          ctx.globalAlpha = ba2;
          var eg = ctx.createRadialGradient(h.x, h.y - 18, 4, h.x, h.y - 18, r * 1.15);
          eg.addColorStop(0, '#FFFFFF');
          eg.addColorStop(0.45, h.color || '#FFF176');
          eg.addColorStop(1, 'rgba(255, 110, 64, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(h.x, h.y - 18, r * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.kind === 'popcorn_pillar') {
        var pr2 = h.r || 62;
        var pdr = h.depthR || 46;
        if (!h.triggered) {
          ctx.strokeStyle = '#FFD54F';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, pr2, pdr * 0.65, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          var pa = clamp((h.activeDur || 0.1) / 0.28, 0, 1);
          ctx.globalAlpha = pa;
          var colG = ctx.createLinearGradient(h.x, h.y, h.x, h.y - 210);
          colG.addColorStop(0, 'rgba(255, 213, 79, 0.92)');
          colG.addColorStop(0.55, 'rgba(255, 241, 118, 0.78)');
          colG.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = colG;
          ctx.fillRect(h.x - pr2 * 0.58, h.y - 210, pr2 * 1.16, 210);
          // 黄金音符爆米花花簇
          ctx.fillStyle = '#FFFDE7';
          for (var k = 0; k < 5; k++) {
            var ky = h.y - 24 - k * 34 - (1 - pa) * 28;
            var kx = h.x + Math.sin(k * 2.3 + t * 14) * 24;
            ctx.beginPath();
            ctx.arc(kx, ky, 9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = '#FFB300';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(h.x, h.y, pr2 * (1.15 - pa * 0.25), pdr * 0.65, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (h.kind === 'laser_beam') {
        var lx0 = h.x;
        var lx1 = h.x + (h.dir || 1) * (h.length || 540);
        var ly = h.curY || h.y;
        if (!h.active) {
          ctx.strokeStyle = 'rgba(255, 82, 82, 0.85)';
          ctx.lineWidth = 3;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.moveTo(lx0, ly - 32);
          ctx.lineTo(lx1, ly - 32);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          // 地面灼烧线
          ctx.strokeStyle = 'rgba(234, 128, 252, 0.45)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(lx0, ly);
          ctx.lineTo(lx1, ly);
          ctx.stroke();
          // 空中主体双层激光束（多层描边高光）
          ctx.strokeStyle = h.color || '#EA80FC';
          ctx.lineWidth = 22;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lx0, ly - 38);
          ctx.lineTo(lx1, ly - 38);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(lx0, ly - 38);
          ctx.lineTo(lx1, ly - 38);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  function drawRapFloorRing(ctx, p, timeSec) {
    if (!p || !p.rapActive) return;
    ctx.save();
    var pulse = 1 + Math.sin(timeSec * 14) * 0.08;
    var rg = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 74 * pulse);
    rg.addColorStop(0, 'rgba(255, 215, 0, 0.42)');
    rg.addColorStop(0.65, 'rgba(255, 107, 157, 0.22)');
    rg.addColorStop(1, 'rgba(255, 215, 0, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 74 * pulse, 28 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // 旋转节拍底环
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 56 * pulse, 21 * pulse, 0, timeSec * 4.5, timeSec * 4.5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#FFF59D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 40, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // 3. 2.5D Y 轴深度排序实体绘制（主角 / 敌人 / 零食箱 / 甜品道具）
  // =========================================================================
  function drawPlayerEntity(ctx, state) {
    var p = state.player;
    if (!p) return;
    var Sprites = global.QuestSprites;

    // 1. 先画柔和椭圆地影
    var z = Math.max(0, p.z || 0);
    var shrink = 1 / (1 + z * 0.008);
    drawEllipseShadow(ctx, p.x, p.y, 24 * shrink, 8.5 * shrink, Sprites ? 0.14 : 0.28);

    // 2. 映射状态给 QuestSprites.drawPlayer
    var spriteState = 'idle';
    var danceStep = 0;
    if (state.victoryMode && state.victoryBeat !== 'slowmo') {
      spriteState = 'victory';
    } else if (p.hurtTimer > 0) {
      spriteState = 'hurt';
    } else if (p.action === 'dive') {
      spriteState = 'dance';
      danceStep = 3;
    } else if (p.action === 'dance') {
      spriteState = 'dance';
      danceStep = Math.max(0, (p.comboStep || 1) - 1);
    } else if (p.action === 'sing' || p.singAnimTimer > 0.05) {
      spriteState = 'sing';
    } else if (z > 3) {
      spriteState = 'jump';
    } else if (p.action === 'move') {
      spriteState = 'walk';
    }

    var blinkAlpha = (p.invulnTimer > 0 && !p.rapActive && Math.floor((state.time || 0) * 18) % 2 === 0) ? 0.55 : 1;
    ctx.save();
    ctx.globalAlpha = blinkAlpha;

    if (Sprites && typeof Sprites.drawPlayer === 'function') {
      Sprites.drawPlayer(ctx, p.x, p.y, z, {
        facing: p.facing || 1,
        state: spriteState,
        danceStep: danceStep,
        movePhase: p.animPhase || 0,
        rapMode: !!p.rapActive && spriteState !== 'victory',
        laughPhase: spriteState === 'victory' ? (state.victoryLaughPhase || 0) : (p.rapAuraPhase || (state.time || 0) * 10),
        victoryBeat: state.victoryBeat || null,
        hitFlash: p.hitFlash || 0,
        dessertId: (p.weaponId && p.weaponId !== 'bare_hum') ? p.weaponId : null,
        scale: 1.18
      });
    } else {
      // 安全占位（无 sprites.js 时依然清晰可玩）
      var py = p.y - z;
      var grad = ctx.createRadialGradient(p.x - 8, py - 42, 4, p.x, py - 30, 34);
      grad.addColorStop(0, '#FFF8BA');
      grad.addColorStop(0.55, '#FFE159');
      grad.addColorStop(1, '#D98E1A');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x, py - 30, 22, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1B2E1E';
      ctx.beginPath();
      ctx.arc(p.x + (p.facing || 1) * 7, py - 42, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 冰霜减速视觉外环
    if (p.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(124, 232, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - z - 28, 28, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemyEntity(ctx, e, state) {
    if (!e) return;
    var Sprites = global.QuestSprites;
    var z = Math.max(0, e.z || 0);
    var shrink = 1 / (1 + z * 0.008);
    var alpha = e.dead ? clamp(1 - (e.deathTimer || 0) / (e.isBoss ? 1.5 : 0.58), 0, 1) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. 先画地影
    drawEllipseShadow(ctx, e.x, e.y, (e.radius || 24) * 0.95 * shrink, (e.radius || 24) * 0.34 * shrink, Sprites ? 0.14 : 0.28);

    // 2. 映射到 QuestSprites.drawEnemy
    var spriteId = resolveSpriteEnemyId(e);
    var atkState = 'idle';
    if (e.state === 'windup') atkState = 'windup';
    else if (e.state === 'charge' || e.state === 'dash' || e.state === 'slide' || e.state === 'burger_roll' || e.state === 'caramel_dash') atkState = 'lunge';
    else if (e.state === 'stomp_air') atkState = 'slam';

    if (Sprites && typeof Sprites.drawEnemy === 'function') {
      ctx.save();
      if (e.rolling || e.whirlwind) {
        // 滚轮/旋风旋转动态感
        ctx.translate(e.x, e.y - z - (e.radius || 28));
        ctx.rotate((state.time || 0) * (e.whirlwind ? 18 : 14) * (e.facing || 1));
        ctx.translate(-e.x, -(e.y - z - (e.radius || 28)));
      } else if (e.downTimer > 0) {
        // 击飞倒地微倾
        ctx.translate(e.x, e.y - 10);
        ctx.rotate(-0.45 * (e.facing || 1));
        ctx.translate(-e.x, -(e.y - 10));
      }
      var drawR = e.isBoss ? 44 : (e.isMiniBoss ? 34 : (e.radius || 25));
      Sprites.drawEnemy(ctx, spriteId, e.x, e.y, z, drawR, {
        facing: e.facing || -1,
        movePhase: e.animPhase || 0,
        attackState: atkState,
        hitFlash: e.hitFlash || 0,
        isBoss: !!(e.isBoss || e.isMiniBoss),
        phase: e.phase || 1
      });
      ctx.restore();
    } else {
      var ey = e.y - z;
      ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : (e.accent || '#F59E0B');
      ctx.beginPath();
      ctx.arc(e.x, ey - (e.radius || 24), e.radius || 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // 焦糖护盾气泡（珍珠奶茶大王）
    if (e.shieldTimer > 0 && !e.dead) {
      var sg = ctx.createRadialGradient(e.x, e.y - z - 44, 14, e.x, e.y - z - 44, 62);
      sg.addColorStop(0, 'rgba(255, 224, 130, 0.10)');
      sg.addColorStop(0.75, 'rgba(255, 167, 38, 0.34)');
      sg.addColorStop(1, 'rgba(255, 193, 7, 0.72)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(e.x, e.y - z - 44, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFD54F';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // 冰霜减速视觉
    if (e.slowTimer > 0 && !e.dead) {
      ctx.strokeStyle = 'rgba(124, 232, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - 4, (e.radius || 24) * 1.05, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 旋风斩外圈气流
    if (e.whirlwind && !e.dead) {
      ctx.strokeStyle = 'rgba(255, 213, 79, 0.85)';
      ctx.lineWidth = 3.5;
      var wa = (state.time || 0) * 16;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - z - 34, 72, 26, 0, wa, wa + 4.4);
      ctx.stroke();
    }

    // 非 Boss 小怪紧凑血条（受伤时显示）
    if (!e.isBoss && !e.isMiniBoss && !e.dead && e.hp < e.maxHp) {
      var bw = 44;
      var bx = e.x - bw * 0.5;
      var by = e.y - z - (e.height || 68) - 10;
      ctx.fillStyle = 'rgba(20, 12, 26, 0.72)';
      ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = '#FF5C77';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (e.hp / Math.max(1, e.maxHp))), 4);
    }

    ctx.restore();
  }

  function drawPropEntity(ctx, prop) {
    if (!prop || prop.broken) return;
    var Sprites = global.QuestSprites;
    var hpRatio = clamp((prop.hp || 1) / Math.max(1, prop.maxHp || 1), 0, 1);
    drawEllipseShadow(ctx, prop.x, prop.y, 24, 8, Sprites ? 0.12 : 0.25);

    ctx.save();
    if (prop.hitFlash > 0) {
      ctx.translate(prop.x + Math.sin(prop.hitFlash * 80) * 3, prop.y);
      ctx.translate(-prop.x, -prop.y);
    }
    if (Sprites && typeof Sprites.drawProp === 'function') {
      Sprites.drawProp(ctx, prop.type || 'snack_crate', prop.x, prop.y, hpRatio);
    } else {
      ctx.fillStyle = '#D49A48';
      ctx.fillRect(prop.x - 20, prop.y - 36, 40, 36);
      ctx.strokeStyle = '#7C4712';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x - 20, prop.y - 36, 40, 36);
    }
    ctx.restore();
  }

  function drawItemEntity(ctx, item, state) {
    if (!item || item.collected) return;
    var Sprites = global.QuestSprites;
    var z = Math.max(0, item.z || 0);
    var shrink = 1 / (1 + z * 0.01);
    drawEllipseShadow(ctx, item.x, item.y, 18 * shrink, 6 * shrink, 0.22);

    var drawY = item.y - z;
    var t = (state.time || 0) + (item.phase || 0);

    if (item.kind === 'heal') {
      // 回血牛奶瓶道具
      var bob = Math.sin(t * 4) * 3.5;
      ctx.save();
      ctx.translate(item.x, drawY - 14 + bob);
      var hg = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
      hg.addColorStop(0, 'rgba(74, 222, 128, 0.55)');
      hg.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-9, -12, 18, 22, 6) : ctx.rect(-9, -12, 18, 22);
      ctx.fill();
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(-7, -2, 14, 9);
      ctx.fillStyle = '#FF6B9D';
      ctx.fillRect(-6, -16, 12, 5);
      // 十字回血标
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-1.5, -0.5, 3, 6);
      ctx.fillRect(-3, 1, 6, 3);
      ctx.restore();
    } else if (Sprites && typeof Sprites.drawDessertItem === 'function') {
      Sprites.drawDessertItem(ctx, item.dessertId || 'ice_cream_cone', item.x, drawY - 6, 1.05, t);
    } else {
      ctx.save();
      ctx.fillStyle = '#FF85C0';
      ctx.beginPath();
      ctx.arc(item.x, drawY - 14, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 当主角靠近时显示清晰拾取提示气泡
    var p = state.player;
    if (p && !p.dead && item.kind === 'dessert') {
      var dx = Math.abs(p.x - item.x);
      var dy = Math.abs(p.y - item.y);
      if (dx <= 74 && dy <= 44) {
        ctx.save();
        var label = 'E / 跃 拾取 · ' + (item.label || '甜品');
        ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        var tw = ctx.measureText(label).width + 16;
        ctx.fillStyle = 'rgba(26, 14, 42, 0.84)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(item.x - tw * 0.5, drawY - 54, tw, 22, 11);
        else ctx.rect(item.x - tw * 0.5, drawY - 54, tw, 22);
        ctx.fill();
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#FFF8DC';
        ctx.fillText(label, item.x, drawY - 39);
        ctx.restore();
      }
    }
  }

  function drawDepthSortedEntities(ctx, state) {
    var list = [];
    if (state.player && !state.player.dead) {
      list.push({ kind: 'player', y: state.player.y, x: state.player.x, ref: state.player });
    }
    var enemies = state.enemies || [];
    for (var i = 0; i < enemies.length; i++) {
      if (enemies[i]) list.push({ kind: 'enemy', y: enemies[i].y, x: enemies[i].x, ref: enemies[i] });
    }
    var props = state.props || [];
    for (var j = 0; j < props.length; j++) {
      if (props[j] && !props[j].broken) list.push({ kind: 'prop', y: props[j].y, x: props[j].x, ref: props[j] });
    }
    var items = state.items || [];
    for (var k = 0; k < items.length; k++) {
      if (items[k] && !items[k].collected) list.push({ kind: 'item', y: items[k].y, x: items[k].x, ref: items[k] });
    }

    list.sort(function (a, b) {
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });

    for (var n = 0; n < list.length; n++) {
      var entry = list[n];
      if (entry.kind === 'player') drawPlayerEntity(ctx, state);
      else if (entry.kind === 'enemy') drawEnemyEntity(ctx, entry.ref, state);
      else if (entry.kind === 'prop') drawPropEntity(ctx, entry.ref);
      else if (entry.kind === 'item') drawItemEntity(ctx, entry.ref, state);
    }
  }

  // =========================================================================
  // 4. 弹幕、4 段舞步残影弧、6 档甜品特效与伤害飘字
  // =========================================================================
  function drawMusicNoteShape(ctx, x, y, r, color) {
    ctx.fillStyle = color || '#FFE066';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color || '#FFE066';
    ctx.lineWidth = Math.max(2, r * 0.34);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + r * 0.72, y);
    ctx.lineTo(x + r * 0.72, y - r * 2.2);
    ctx.lineTo(x + r * 1.9, y - r * 1.6);
    ctx.stroke();
  }

  function drawProjectiles(ctx, state) {
    var list = state.projectiles || [];
    for (var i = 0; i < list.length; i++) {
      var pr = list[i];
      var px = pr.x;
      var py = pr.y - (pr.z || 0);
      var f = pr.facing || (pr.vx >= 0 ? 1 : -1);

      // 弹幕柔和地影（增强 2.5D 纵深落点判断）
      drawEllipseShadow(ctx, pr.x, pr.y, Math.min(24, (pr.radius || 14) * 0.7), 5, 0.16);

      ctx.save();
      if (pr.kind === 'bare_hum') {
        var g0 = ctx.createRadialGradient(px, py, 2, px, py, 22);
        g0.addColorStop(0, 'rgba(255, 246, 204, 0.92)');
        g0.addColorStop(1, 'rgba(255, 224, 102, 0)');
        ctx.fillStyle = g0;
        ctx.beginPath();
        ctx.arc(px, py, 22, 0, Math.PI * 2);
        ctx.fill();
        drawMusicNoteShape(ctx, px - 4, py + 4, 7.5, '#FFE066');
      } else if (pr.kind === 'ice_note') {
        var g1 = ctx.createRadialGradient(px, py, 2, px, py, 24);
        g1.addColorStop(0, '#FFFFFF');
        g1.addColorStop(0.55, 'rgba(124, 232, 255, 0.75)');
        g1.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.arc(px, py, 24, 0, Math.PI * 2);
        ctx.fill();
        drawMusicNoteShape(ctx, px - 4, py + 4, 8, '#7CE8FF');
        // 冰晶菱角
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px - 10, py);
        ctx.lineTo(px + 10, py);
        ctx.moveTo(px, py - 10);
        ctx.lineTo(px, py + 10);
        ctx.stroke();
      } else if (pr.kind === 'donut_ring') {
        ctx.translate(px, py);
        ctx.rotate(pr.spin || 0);
        ctx.strokeStyle = '#E6A15C';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FF85C0';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, -2.2, 2.4);
        ctx.stroke();
        // 糖针装饰
        ctx.fillStyle = '#FFF59D';
        ctx.fillRect(-14, -4, 5, 2.4);
        ctx.fillStyle = '#7CE8FF';
        ctx.fillRect(8, 6, 5, 2.4);
      } else if (pr.kind === 'croissant_wave') {
        var ang = Math.atan2(pr.vy || 0, pr.vx || f);
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.strokeStyle = '#FFA726';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-8, 0, 22, -0.85, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#FFF8DC';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(-6, 0, 21, -0.68, 0.68);
        ctx.stroke();
      } else if (pr.kind === 'burger_bass') {
        // 宽幅芝士贯穿重低音炮
        var bg = ctx.createRadialGradient(px, py, 6, px, py, 56);
        bg.addColorStop(0, '#FFFDE7');
        bg.addColorStop(0.45, 'rgba(255, 202, 40, 0.86)');
        bg.addColorStop(0.78, 'rgba(255, 112, 67, 0.45)');
        bg.addColorStop(1, 'rgba(255, 112, 67, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(px, py, 58, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        // 三重声波推进弧
        ctx.lineCap = 'round';
        for (var ring = 0; ring < 3; ring++) {
          ctx.strokeStyle = ring === 0 ? '#FFFFFF' : (ring === 1 ? '#FFD54F' : '#FF7043');
          ctx.lineWidth = 5 - ring;
          ctx.beginPath();
          ctx.arc(px - f * (ring * 14), py, 32 - ring * 4, f > 0 ? -1.0 : Math.PI - 1.0, f > 0 ? 1.0 : Math.PI + 1.0);
          ctx.stroke();
        }
      } else if (pr.kind === 'boba_chord') {
        var pg = ctx.createRadialGradient(px, py, 2, px, py, 22);
        pg.addColorStop(0, 'rgba(255, 236, 179, 0.88)');
        pg.addColorStop(0.6, 'rgba(212, 163, 115, 0.48)');
        pg.addColorStop(1, 'rgba(212, 163, 115, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3E2723';
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF8E1';
        ctx.beginPath();
        ctx.arc(px - 3, py - 3, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'rap_beat_wave') {
        // Rap 觉醒金色节拍冲击波 + 漫画字效
        var rf = clamp((pr.life || 0.2) / (pr.maxLife || 0.52), 0, 1);
        ctx.globalAlpha = rf;
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(px - f * 12, py, 36, f > 0 ? -1.05 : Math.PI - 1.05, f > 0 ? 1.05 : Math.PI + 1.05);
        ctx.stroke();
        ctx.strokeStyle = '#FFFDE7';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(px - f * 8, py, 34, f > 0 ? -0.85 : Math.PI - 0.85, f > 0 ? 0.85 : Math.PI + 0.85);
        ctx.stroke();

        ctx.font = '900 17px "Impact", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#4A1D06';
        ctx.strokeText(pr.label || 'RAP!', px, py - 24);
        ctx.fillStyle = '#FFE045';
        ctx.fillText(pr.label || 'RAP!', px, py - 24);
      } else if (pr.kind === 'cactus_needle') {
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(pr.vy || 0, pr.vx || 1));
        ctx.fillStyle = '#76FF03';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, -5);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1B5E20';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (pr.kind === 'cheese_glob') {
        ctx.fillStyle = '#FFD54F';
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E65100';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (pr.kind === 'orbit_planet') {
        ctx.fillStyle = pr.color || '#E040FB';
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFF59D';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(px, py, 22, 6, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 通用敌弹（boba_pearl / frost_scoop 等）
        ctx.fillStyle = pr.color || '#3E2723';
        ctx.beginPath();
        ctx.arc(px, py, pr.radius || 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawEffects(ctx, state) {
    var fx = state.effects || [];
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      var prog = 1 - clamp((e.life || 0) / Math.max(0.01, e.maxLife || 0.3), 0, 1);
      var alpha = clamp(1 - prog, 0, 1);
      var sx = e.x;
      var sy = e.y - (e.z || 0);

      ctx.save();
      ctx.globalAlpha = alpha;

      if (e.type === 'dance_arc') {
        // 4 段舞步残影弧
        var f = e.facing || 1;
        var rad = (e.radius || 64) * (0.88 + prog * 0.28);
        var baseA = f > 0 ? -1.15 : Math.PI - 1.15;
        var endA = f > 0 ? 1.05 : Math.PI + 1.05;
        ctx.lineCap = 'round';
        ctx.strokeStyle = e.color || '#FFE066';
        ctx.lineWidth = e.step === 4 ? 12 : (7 + (e.step || 1));
        ctx.beginPath();
        if (e.step === 3) {
          ctx.ellipse(sx - f * 18, sy, rad * 1.08, rad * 0.44, 0, prog * 3, prog * 3 + Math.PI * 1.45);
        } else {
          ctx.arc(sx - f * 16, sy, rad, baseA, endA);
        }
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (e.type === 'hit_spark') {
        var r = (e.size || 22) * (0.6 + prog * 0.85);
        ctx.strokeStyle = e.color || '#FFF3B0';
        ctx.lineWidth = 3;
        for (var sp = 0; sp < 6; sp++) {
          var a = sp * 1.047 + prog * 0.4;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(a) * r * 0.35, sy + Math.sin(a) * r * 0.35);
          ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
          ctx.stroke();
        }
      } else if (e.type === 'ring' || e.type === 'rap_ring' || e.type === 'dive_slam' || e.type === 'boba_burst' || e.type === 'rap_awakening' || e.type === 'dessert_burst' || e.type === 'phase2_burst' || e.type === 'ko_burst') {
        var curR = (e.r || 16) + ((e.maxR || 120) - (e.r || 16)) * prog;
        var ds = e.depthScale || 0.44;
        var rg = ctx.createRadialGradient(sx, sy, curR * 0.1, sx, sy, curR);
        rg.addColorStop(0, 'rgba(255,255,255,0)');
        rg.addColorStop(0.7, e.color || '#FFD700');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(sx, sy, curR, curR * (e.type === 'ko_burst' ? 1 : ds), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = e.accent || e.color || '#FFD700';
        ctx.lineWidth = e.type === 'dessert_burst' || e.type === 'rap_awakening' ? 6 : 3.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy, curR, curR * (e.type === 'ko_burst' ? 1 : ds), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'dust') {
        var dr = (e.r || 10) + ((e.maxR || 36) - (e.r || 10)) * prog;
        ctx.fillStyle = e.color || 'rgba(255,248,220,0.72)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, dr, dr * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'crate_debris') {
        var dx = (e.vx || 0) * prog * 0.45;
        var dy = (e.vy || -80) * prog * 0.45 + 160 * prog * prog;
        ctx.translate(sx + dx, sy + dy);
        ctx.rotate(prog * (e.spin || 8));
        ctx.fillStyle = e.color || '#D49A48';
        ctx.fillRect(-5, -3, 10, 6);
      }

      ctx.restore();
    }
  }

  function drawRapComicCallouts(ctx, state) {
    var p = state.player;
    var isLaughing = (p && p.rapActive) || (state.victoryMode && state.victoryBeat === 'laugh');
    if (!isLaughing || !p) return;

    var t = state.time || 0;
    var words = state.victoryMode ? ['哈哈哈!', 'HAHAHA!', '太强了!', '爆笑通关!'] : ['YO!', 'RAP!', '哈哈哈!', 'CHECK!'];
    ctx.save();
    for (var i = 0; i < 3; i++) {
      var phase = (t * 1.45 + i * 0.33) % 1;
      var wx = p.x + Math.cos(i * 2.1 + Math.floor(t * 1.45) * 1.7) * (54 + phase * 36);
      var wy = p.y - (p.z || 0) - 68 - phase * 62;
      var a = phase < 0.2 ? phase / 0.2 : clamp(1 - (phase - 0.2) / 0.8, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = '900 18px "Impact", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#3B1406';
      var word = words[(i + Math.floor(t * 2)) % words.length];
      ctx.strokeText(word, wx, wy);
      ctx.fillStyle = i % 2 === 0 ? '#FFE045' : '#FF85C0';
      ctx.fillText(word, wx, wy);
    }
    ctx.restore();
  }

  function drawFloatTexts(ctx, state) {
    var list = state.floatTexts || [];
    if (list.length === 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    for (var i = 0; i < list.length; i++) {
      var ft = list[i];
      var a = clamp((ft.life || 0) / Math.max(0.05, (ft.maxLife || 0.78) * 0.45), 0, 1);
      var size = Math.round(18 * (ft.scale || 1));
      ctx.globalAlpha = a;
      ctx.font = '900 ' + size + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(26, 12, 34, 0.92)';
      var sy = ft.y - (ft.z || 60);
      ctx.strokeText(ft.text, ft.x, sy);
      ctx.fillStyle = ft.color || '#FFFFFF';
      ctx.fillText(ft.text, ft.x, sy);
    }
    ctx.restore();
  }

  // =========================================================================
  // 5. 屏幕空间覆层：右侧闪烁 GO! ➔ 路标、通关聚光灯、彩带礼花
  // =========================================================================
  function drawGoCueOverlay(ctx, state, w, h) {
    if (!state.showGoCue || state.victoryMode) return;
    var t = state.time || 0;
    var pulse = 0.55 + Math.abs(Math.sin(t * 6.5)) * 0.45;
    var bounceX = Math.sin(t * 8) * 8;
    var gx = w - 96 + bounceX;
    var gy = h * 0.44;

    ctx.save();
    ctx.globalAlpha = pulse;
    var bg = ctx.createLinearGradient(gx - 54, gy - 26, gx + 54, gy + 26);
    bg.addColorStop(0, '#FDE047');
    bg.addColorStop(1, '#F97316');
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(gx - 56, gy - 24, 112, 48, 24);
    else ctx.rect(gx - 56, gy - 24, 112, 48);
    ctx.fill();
    ctx.strokeStyle = '#FFFDF0';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '900 24px "Impact", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3B1506';
    ctx.fillText('GO! ➔', gx + 2, gy + 9);
    ctx.restore();
  }

  function drawVictorySpotlightBack(ctx, state, w, h) {
    if (!state.victoryMode || state.victoryBeat === 'slowmo') return;
    var p = state.player;
    var sx = p ? (p.x - (state.cameraX || 0)) : w * 0.5;
    var sy = p ? p.y : h * 0.72;

    ctx.save();
    // 四周温柔暗角聚焦舞台
    ctx.fillStyle = 'rgba(18, 8, 34, 0.46)';
    ctx.fillRect(0, 0, w, h);

    // 顶光聚光灯锥形束
    var beam = ctx.createLinearGradient(sx, 0, sx, sy + 36);
    beam.addColorStop(0, 'rgba(255, 248, 196, 0.52)');
    beam.addColorStop(0.75, 'rgba(255, 224, 102, 0.22)');
    beam.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(sx - 68, 0);
    ctx.lineTo(sx + 68, 0);
    ctx.lineTo(sx + 165, sy + 44);
    ctx.lineTo(sx - 165, sy + 44);
    ctx.closePath();
    ctx.fill();

    // 舞台地面暖金光斑
    var spot = ctx.createRadialGradient(sx, sy, 12, sx, sy, 155);
    spot.addColorStop(0, 'rgba(255, 245, 175, 0.65)');
    spot.addColorStop(0.6, 'rgba(250, 204, 21, 0.25)');
    spot.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 155, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawVictoryOverlayFront(ctx, state, w, h) {
    if (!state.victoryMode) return;
    var p = state.player;
    var sx = p ? (p.x - (state.cameraX || 0)) : w * 0.5;
    var sy = p ? p.y : h * 0.72;

    ctx.save();
    // 慢动作击杀闪白余韵
    if (state.victoryBeat === 'slowmo') {
      var flash = clamp(1 - (state.victoryTimer || 0) / 0.35, 0, 1);
      if (flash > 0) {
        ctx.fillStyle = 'rgba(255, 250, 220, ' + (flash * 0.38).toFixed(2) + ')';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.font = '900 44px "Impact", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#3A0A1E';
      ctx.strokeText('K.O. !!', w * 0.5, h * 0.34);
      ctx.fillStyle = '#FFE045';
      ctx.fillText('K.O. !!', w * 0.5, h * 0.34);
    } else if (state.victoryBeat === 'parry') {
      // 第一拍：招牌马步招架定格字效
      ctx.font = '900 32px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#3B1506';
      ctx.strokeText('✨ 招牌招架 · 稳稳拿捏！', sx, sy - 135);
      ctx.fillStyle = '#FFF59D';
      ctx.fillText('✨ 招牌招架 · 稳稳拿捏！', sx, sy - 135);
    } else if (state.victoryBeat === 'laugh' || state.victoryBeat === 'done') {
      // 第二拍：漫天彩带礼花 + 狂笑标题
      var confetti = state.confetti || [];
      for (var i = 0; i < confetti.length; i++) {
        var c = confetti[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
        ctx.restore();
      }
      if (state.victoryBeat === 'laugh') {
        var bounce = Math.sin((state.time || 0) * 16) * 5;
        ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#4A1228';
        ctx.strokeText('😂 哈哈哈哈哈 · 通关大捷！', w * 0.5, 118 + bounce);
        ctx.fillStyle = '#FFE045';
        ctx.fillText('😂 哈哈哈哈哈 · 通关大捷！', w * 0.5, 118 + bounce);
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // 6. HUD 迷你头像 & 手持甜品缩略图绘制工具
  // =========================================================================
  function drawHudPortrait(canvas, state) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width || 44;
    var h = canvas.height || 44;
    ctx.clearRect(0, 0, w, h);
    var Sprites = global.QuestSprites;
    if (Sprites && typeof Sprites.drawPlayer === 'function') {
      var p = state && state.player;
      Sprites.drawPlayer(ctx, w * 0.5, h + 16, 0, {
        facing: 1,
        state: (state && state.victoryMode) ? 'victory' : 'idle',
        victoryBeat: state && state.victoryBeat,
        rapMode: !!(p && p.rapActive),
        laughPhase: (state && state.time || 0) * 8,
        scale: 0.92
      });
    }
  }

  function drawHudDessertIcon(canvas, dessertId) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width || 34;
    var h = canvas.height || 34;
    ctx.clearRect(0, 0, w, h);
    var Sprites = global.QuestSprites;
    if (dessertId && dessertId !== 'bare_hum' && Sprites && typeof Sprites.drawDessertItem === 'function') {
      Sprites.drawDessertItem(ctx, dessertId, w * 0.5, h * 0.58, 0.72, 0.5);
    } else {
      drawMusicNoteShape(ctx, w * 0.42, h * 0.68, 6.5, '#FFE066');
    }
  }

  // =========================================================================
  // 主渲染入口
  // =========================================================================
  function render(ctx, state, opts) {
    if (!ctx || !state) return;
    var o = opts || {};
    var w = o.width || LOGICAL_W;
    var h = o.height || LOGICAL_H;

    // 震屏偏移
    var shakeX = 0;
    var shakeY = 0;
    if (state.shakeTimer > 0 && state.shakeMag > 0) {
      shakeX = (Math.random() - 0.5) * 2 * state.shakeMag;
      shakeY = (Math.random() - 0.5) * 2 * state.shakeMag;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(shakeX, shakeY);

    // 1. 视差街景背景
    drawStageBackground(ctx, state, w, h);

    // 2. 通关聚光灯底光（在世界角色之前铺暗角与光柱）
    if (state.victoryMode && state.victoryBeat !== 'slowmo') {
      drawVictorySpotlightBack(ctx, state, w, h);
    }

    // 3. 进入世界坐标系（扣除 cameraX）
    ctx.save();
    ctx.translate(-(state.cameraX || 0), 0);

    // 3a. 地面预警红框/红圈、持续区域与 Rap 金色底环
    var enemies = state.enemies || [];
    for (var i = 0; i < enemies.length; i++) {
      if (enemies[i] && !enemies[i].dead && enemies[i].telegraph) {
        drawEnemyTelegraph(ctx, enemies[i], state.time || 0);
      }
    }
    drawGroundHazards(ctx, state);
    drawRapFloorRing(ctx, state.player, state.time || 0);

    // 3b. 2.5D Y 轴深度排序绘制所有实体
    drawDepthSortedEntities(ctx, state);

    // 3c. 前景弹幕、舞步残影弧、特效、漫画字效与伤害数字
    drawProjectiles(ctx, state);
    drawEffects(ctx, state);
    drawRapComicCallouts(ctx, state);
    drawFloatTexts(ctx, state);

    ctx.restore();

    // 4. 屏幕空间 UI：右侧闪烁 GO! ➔ 与通关礼花彩带
    drawGoCueOverlay(ctx, state, w, h);
    drawVictoryOverlayFront(ctx, state, w, h);

    ctx.restore();
  }

  global.QuestRenderer = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    ENEMY_SPRITE_MAP: ENEMY_SPRITE_MAP,
    resolveSpriteEnemyId: resolveSpriteEnemyId,
    render: render,
    drawHudPortrait: drawHudPortrait,
    drawHudDessertIcon: drawHudDessertIcon
  };
})(window);
