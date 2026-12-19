/* ==========================================================================
   《奶蛙的试炼 修仙版》五行修仙秘境地图与地形机关引擎 (js/world.js)
   - 7200×7200 宏大五大特色生态区（中央问道八卦台 / 西北剑冢残碑 / 东北九霄雷池 /
     西南寒玉冰湖 / 东南丹霞熔岩谷与飞升青莲祭坛）
   - 高性能离线纹样缓存（4 组 256×256 CanvasPattern，零 shadowBlur）+ 视口裁剪修仙地景
   - 动态地形机关：聚灵石灯、残剑共鸣、天雷劈怪+雷晶、冰面加速漂移、
     熔岩剑气附魔、抢点灵气泉眼、四向互通八卦传送阵
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var CFG = global.Trial2Config || {};
  var WORLD = CFG.WORLD || { width: 7200, height: 7200, centerX: 3600, centerY: 3600, border: 100 };
  var W = WORLD.width;
  var H = WORLD.height;

  var obstacles = [];       // 残碑、引雷柱、寒玉冰晶等静态掩体
  var decorations = [];     // 五大生态区专属无碰撞修仙地景（严格视口裁剪，零卡顿）
  var spiritLanterns = [];  // 中央问道台 4 座聚灵石灯
  var portals = [];         // 东西互通八卦传送阵
  var thunderStrikes = [];  // 东北雷池动态天雷预警与落雷
  var lavaCracks = [];      // 东南熔岩裂隙（剑扫附魔炽焰剑气）
  var spiritSpring = null;  // 随机刷新的抢点灵气泉眼
  var resonanceTimer = 28;  // 西北剑冢残剑共鸣倒计时
  var resonanceActive = 0;  // 残剑共鸣激活剩余秒数
  var springTimer = 22;
  var thunderTimer = 3.2;
  var portalCooldown = 0;

  // 离线预渲染生态地面纹样缓存（仅初始化一次，渲染时 1 次 fillRect 极速平铺）
  var biomePatterns = null;

  // 确定性伪随机，保证每次开局地图地貌构图考究、不杂乱
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function buildTilePattern(ctx, kind) {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var g = c.getContext('2d');
    var rng = makeRng(kind === 'sword' ? 101 : (kind === 'thunder' ? 202 : (kind === 'ice' ? 303 : 404)));

    if (kind === 'sword') {
      // 西北剑冢：青灰玄石砖面 + 苔藓暗斑 + 剑痕细裂纹
      g.fillStyle = '#1b2934';
      g.fillRect(0, 0, 256, 256);
      // 交错青石砖块
      for (var row = 0; row < 4; row++) {
        var off = (row % 2) * 32;
        for (var col = -1; col < 5; col++) {
          var bx = col * 64 + off;
          var by = row * 64;
          var shade = rng() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(8,15,24,0.16)';
          g.fillStyle = shade;
          g.fillRect(bx + 2, by + 2, 60, 60);
          g.strokeStyle = 'rgba(148, 163, 184, 0.085)';
          g.lineWidth = 1.2;
          g.strokeRect(bx + 1, by + 1, 62, 62);
        }
      }
      // 苔藓与青灰碎石点
      for (var m = 0; m < 18; m++) {
        g.fillStyle = m % 3 === 0 ? 'rgba(45, 212, 191, 0.065)' : 'rgba(100, 116, 139, 0.11)';
        g.beginPath();
        g.ellipse(rng() * 256, rng() * 256, 5 + rng() * 14, 3 + rng() * 7, rng() * Math.PI, 0, TWO_PI);
        g.fill();
      }
      // 细微剑气刻痕
      g.strokeStyle = 'rgba(186, 230, 253, 0.09)';
      g.lineWidth = 1;
      for (var sc = 0; sc < 7; sc++) {
        var sx = rng() * 256;
        var sy = rng() * 256;
        var sa = rng() * Math.PI;
        var sl = 14 + rng() * 22;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + Math.cos(sa) * sl, sy + Math.sin(sa) * sl);
        g.stroke();
      }
    } else if (kind === 'thunder') {
      // 东北九霄雷池：暗紫黑曜石砖 + 紫金导雷刻槽 + 雷焦斑纹
      g.fillStyle = '#1f1833';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(168, 85, 247, 0.12)';
      g.lineWidth = 1.4;
      for (var ty = 0; ty < 256; ty += 64) {
        for (var tx = 0; tx < 256; tx += 64) {
          g.fillStyle = ((tx + ty) / 64) % 2 === 0 ? 'rgba(88, 28, 135, 0.16)' : 'rgba(15, 10, 30, 0.18)';
          g.fillRect(tx + 2, ty + 2, 60, 60);
          g.strokeRect(tx + 1, ty + 1, 62, 62);
        }
      }
      // 暗紫导雷纹节点
      g.strokeStyle = 'rgba(216, 180, 254, 0.12)';
      g.lineWidth = 1.2;
      for (var ln = 0; ln < 6; ln++) {
        var lx = 32 + Math.floor(rng() * 4) * 64;
        var ly = 32 + Math.floor(rng() * 4) * 64;
        g.beginPath();
        g.arc(lx, ly, 8, 0, TWO_PI);
        g.stroke();
      }
      // 折线微电焦痕
      g.strokeStyle = 'rgba(250, 204, 21, 0.08)';
      for (var zb = 0; zb < 5; zb++) {
        var zx = rng() * 220 + 18;
        var zy = rng() * 220 + 18;
        g.beginPath();
        g.moveTo(zx, zy);
        g.lineTo(zx + 14, zy + 8);
        g.lineTo(zx + 8, zy + 20);
        g.lineTo(zx + 22, zy + 26);
        g.stroke();
      }
    } else if (kind === 'ice') {
      // 西南寒玉冰湖：晶蓝冰层 + 冰面折射斜带 + 寒冰裂隙
      g.fillStyle = '#143346';
      g.fillRect(0, 0, 256, 256);
      // 柔和冰面反光斜带
      g.fillStyle = 'rgba(186, 230, 253, 0.055)';
      g.beginPath();
      g.moveTo(0, 64); g.lineTo(64, 0); g.lineTo(128, 0); g.lineTo(0, 128); g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(128, 256); g.lineTo(256, 128); g.lineTo(256, 192); g.lineTo(192, 256); g.closePath();
      g.fill();
      // 冰裂蛛网纹
      g.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      g.lineWidth = 1.2;
      for (var ic = 0; ic < 7; ic++) {
        var ix = rng() * 220 + 18;
        var iy = rng() * 220 + 18;
        g.beginPath();
        g.moveTo(ix, iy);
        for (var seg = 0; seg < 3; seg++) {
          ix += (rng() - 0.5) * 44;
          iy += (rng() - 0.5) * 44;
          g.lineTo(ix, iy);
        }
        g.stroke();
      }
      // 冰下霜花小星点
      g.fillStyle = 'rgba(224, 242, 254, 0.16)';
      for (var sf = 0; sf < 14; sf++) {
        g.beginPath();
        g.arc(rng() * 256, rng() * 256, 1.5 + rng() * 2.2, 0, TWO_PI);
        g.fill();
      }
    } else {
      // 东南丹霞熔岩谷：焦黑玄武岩龟裂 + 缝隙微红熔浆脉络 + 暗金余烬
      g.fillStyle = '#291819';
      g.fillRect(0, 0, 256, 256);
      // 龟裂焦岩块
      for (var r = 0; r < 14; r++) {
        var rx = rng() * 256;
        var ry = rng() * 256;
        g.fillStyle = r % 2 === 0 ? 'rgba(15, 8, 10, 0.34)' : 'rgba(124, 45, 18, 0.16)';
        g.beginPath();
        g.ellipse(rx, ry, 14 + rng() * 24, 10 + rng() * 18, rng() * Math.PI, 0, TWO_PI);
        g.fill();
      }
      // 岩缝暗红熔浆脉络
      g.strokeStyle = 'rgba(249, 115, 22, 0.18)';
      g.lineWidth = 1.8;
      for (var lv = 0; lv < 6; lv++) {
        var vx = rng() * 220 + 18;
        var vy = rng() * 220 + 18;
        g.beginPath();
        g.moveTo(vx, vy);
        g.lineTo(vx + (rng() - 0.5) * 52, vy + (rng() - 0.5) * 52);
        g.lineTo(vx + (rng() - 0.5) * 68, vy + (rng() - 0.5) * 68);
        g.stroke();
      }
      // 暗金余烬点
      g.fillStyle = 'rgba(253, 224, 71, 0.16)';
      for (var em = 0; em < 12; em++) {
        g.beginPath();
        g.arc(rng() * 256, rng() * 256, 1.2 + rng() * 1.8, 0, TWO_PI);
        g.fill();
      }
    }
    return ctx.createPattern(c, 'repeat');
  }

  function ensurePatterns(ctx) {
    if (biomePatterns) return biomePatterns;
    biomePatterns = {
      sword: buildTilePattern(ctx, 'sword'),
      thunder: buildTilePattern(ctx, 'thunder'),
      ice: buildTilePattern(ctx, 'ice'),
      lava: buildTilePattern(ctx, 'lava')
    };
    return biomePatterns;
  }

  function getZoneAt(x, y) {
    var dx = x - WORLD.centerX;
    var dy = y - WORLD.centerY;
    if (Math.hypot(dx, dy) <= 1120) {
      return { id: 'plaza', name: '问道八卦台', color: '#facc15' };
    }
    if (x < WORLD.centerX && y < WORLD.centerY) {
      return { id: 'sword_tomb', name: '西北剑冢残碑', color: '#38bdf8' };
    }
    if (x >= WORLD.centerX && y < WORLD.centerY) {
      return { id: 'thunder_pool', name: '东北九霄雷池', color: '#c084fc' };
    }
    if (x < WORLD.centerX && y >= WORLD.centerY) {
      return { id: 'ice_lake', name: '西南寒玉冰湖', color: '#67e8f9' };
    }
    return { id: 'lava_sanctum', name: '东南熔岩祭坛', color: '#fb923c' };
  }

  function buildDecorations() {
    decorations = [];
    var rng = makeRng(20261220);

    // 1) 中央问道八卦台外环青莲纹石刻与古道石块
    for (var p = 0; p < 20; p++) {
      var pa = (p / 20) * TWO_PI + 0.12;
      var pr = 660 + (p % 2) * 230;
      decorations.push({
        kind: p % 2 === 0 ? 'plaza_lotus' : 'plaza_rune',
        x: WORLD.centerX + Math.cos(pa) * pr,
        y: WORLD.centerY + Math.sin(pa) * pr,
        r: 36,
        rot: pa
      });
    }

    // 2) 四大象限专属修仙地景（每区 64 个，严格视口裁剪，避开中央八卦台与东南祭坛中心）
    var pad = WORLD.border + 110;
    var gap = 160;
    var quadrants = [
      { id: 'sword',   x0: pad, x1: WORLD.centerX - gap, y0: pad, y1: WORLD.centerY - gap },
      { id: 'thunder', x0: WORLD.centerX + gap, x1: W - pad, y0: pad, y1: WORLD.centerY - gap },
      { id: 'ice',     x0: pad, x1: WORLD.centerX - gap, y0: WORLD.centerY + gap, y1: H - pad },
      { id: 'lava',    x0: WORLD.centerX + gap, x1: W - pad, y0: WORLD.centerY + gap, y1: H - pad }
    ];
    var fbCfg = CFG.FINAL_BOSS;

    for (var qi = 0; qi < quadrants.length; qi++) {
      var q = quadrants[qi];
      for (var n = 0; n < 64; n++) {
        var dx = q.x0 + rng() * (q.x1 - q.x0);
        var dy = q.y0 + rng() * (q.y1 - q.y0);
        if (Math.hypot(dx - WORLD.centerX, dy - WORLD.centerY) < 1160) continue;
        if (fbCfg && Math.hypot(dx - fbCfg.sanctumX, dy - fbCfg.sanctumY) < fbCfg.sanctumRadius * 0.72) continue;
        var roll = rng();
        var kind;
        if (q.id === 'sword') {
          kind = roll < 0.48 ? 'broken_swords' : (roll < 0.78 ? 'moss_stone' : 'spirit_grass');
        } else if (q.id === 'thunder') {
          kind = roll < 0.42 ? 'thunder_rune' : (roll < 0.74 ? 'thunder_crystal' : 'scorch_pit');
        } else if (q.id === 'ice') {
          kind = roll < 0.42 ? 'ice_lotus' : (roll < 0.75 ? 'ice_shard' : 'frost_swirl');
        } else {
          kind = roll < 0.45 ? 'lava_vein' : (roll < 0.78 ? 'basalt_rock' : 'ember_crystal');
        }
        decorations.push({
          kind: kind,
          x: dx,
          y: dy,
          r: 36 + rng() * 24,
          rot: rng() * TWO_PI,
          scale: 0.78 + rng() * 0.52
        });
      }
    }
  }

  function reset() {
    obstacles = [];
    thunderStrikes = [];
    lavaCracks = [];
    spiritSpring = null;
    resonanceTimer = 25;
    resonanceActive = 0;
    springTimer = 18;
    thunderTimer = 2.8;
    portalCooldown = 0;

    // 1) 中央问道八卦台 4 座聚灵石灯（圈内剑意恢复 +50%）
    spiritLanterns = [
      { x: WORLD.centerX - 480, y: WORLD.centerY - 480, r: 145 },
      { x: WORLD.centerX + 480, y: WORLD.centerY - 480, r: 145 },
      { x: WORLD.centerX - 480, y: WORLD.centerY + 480, r: 145 },
      { x: WORLD.centerX + 480, y: WORLD.centerY + 480, r: 145 }
    ];

    // 2) 四向互通八卦传送阵（东西互通 + 南北互通，大地图高效战术转场）
    portals = [
      { id: 'west',  x: 1240, y: WORLD.centerY, targetX: W - 1240, targetY: WORLD.centerY, r: 60, label: '乾坤阵·西' },
      { id: 'east',  x: W - 1240, y: WORLD.centerY, targetX: 1240, targetY: WORLD.centerY, r: 60, label: '乾坤阵·东' },
      { id: 'north', x: WORLD.centerX, y: 1240, targetX: WORLD.centerX, targetY: H - 1240, r: 60, label: '乾坤阵·北' },
      { id: 'south', x: WORLD.centerX, y: H - 1240, targetX: WORLD.centerX, targetY: 1240, r: 60, label: '乾坤阵·南' }
    ];

    // 3) 西北剑冢残碑（12 座掩体 + 周期残剑共鸣助战）
    var steleCoords = [
      [820, 820], [1540, 740], [2340, 880], [2860, 1340],
      [740, 1580], [1360, 1540], [2320, 1780], [2680, 1960],
      [920, 2320], [1640, 2380], [2260, 2540], [1160, 2860]
    ];
    for (var i = 0; i < steleCoords.length; i++) {
      obstacles.push({ kind: 'sword_stele', x: steleCoords[i][0], y: steleCoords[i][1], r: 36 });
    }

    // 4) 东北九霄雷池引雷石柱（9 座）
    var pillarCoords = [
      [4360, 860], [5160, 780], [6080, 920],
      [4540, 1680], [6460, 1560], [4960, 2240],
      [5960, 2260], [4380, 2680], [6360, 2740]
    ];
    for (var j = 0; j < pillarCoords.length; j++) {
      obstacles.push({ kind: 'thunder_pillar', x: pillarCoords[j][0], y: pillarCoords[j][1], r: 34 });
    }

    // 5) 西南寒玉冰湖冰晶石（9 簇，湖心留出开阔漂移冰面）
    var iceCoords = [
      [840, 4460], [1640, 4380], [2480, 4560],
      [1420, 4920], [820, 5320], [2540, 5420],
      [1080, 6160], [1960, 6320], [2760, 6080]
    ];
    for (var k = 0; k < iceCoords.length; k++) {
      obstacles.push({ kind: 'ice_crystal', x: iceCoords[k][0], y: iceCoords[k][1], r: 34 });
    }

    // 6) 东南丹霞熔岩裂隙（6 处，避开飞升祭坛与镇山石猴）
    lavaCracks = [
      { x: 4380, y: 4380, r: 98 },
      { x: 5440, y: 4280, r: 92 },
      { x: 6360, y: 4460, r: 92 },
      { x: 4280, y: 5480, r: 98 },
      { x: 4920, y: 6180, r: 96 },
      { x: 6420, y: 5120, r: 88 }
    ];

    buildDecorations();
  }

  function resolveCollision(ent) {
    var rad = ent.radius || 18;
    ent.x = clamp(ent.x, WORLD.border + rad, W - WORLD.border - rad);
    ent.y = clamp(ent.y, WORLD.border + rad, H - WORLD.border - rad);
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      var dx = ent.x - o.x;
      var dy = ent.y - o.y;
      var minD = rad + o.r;
      var d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && d2 > 0.0001) {
        var d = Math.sqrt(d2);
        var push = minD - d;
        ent.x += (dx / d) * push;
        ent.y += (dy / d) * push;
      }
    }
  }

  function update(dt, player, enemiesApi, callbacks) {
    var cb = callbacks || {};
    if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - dt);

    // 1) 聚灵石灯：玩家在圈内剑意恢复速度加成
    player.inLanternZone = false;
    for (var i = 0; i < spiritLanterns.length; i++) {
      var lt = spiritLanterns[i];
      if (Math.hypot(player.x - lt.x, player.y - lt.y) <= lt.r) {
        player.inLanternZone = true;
        break;
      }
    }

    // 2) 西南寒玉冰湖：移速加成 + 顺滑漂移手感标记
    var z = getZoneAt(player.x, player.y);
    player.onIce = (z.id === 'ice_lake');

    // 3) 东南熔岩裂隙：踩中扣微量血，但立刻给本命飞剑附魔「炽焰剑气」6 秒
    for (var lc = 0; lc < lavaCracks.length; lc++) {
      var crack = lavaCracks[lc];
      var distC = Math.hypot(player.x - crack.x, player.y - crack.y);
      if (distC < crack.r + 58) {
        if (player.fireSwordTimer < 5.5 && cb.onToast) {
          cb.onToast('🔥 熔岩淬剑！大宝剑附魔「炽焰剑气」6秒');
        }
        player.fireSwordTimer = 6.0;
      }
      if (distC < crack.r * 0.72 && player.invuln <= 0) {
        if (cb.onPlayerDamage) cb.onPlayerDamage(8, '丹霞熔岩');
      }
    }

    // 4) 东西八卦传送阵
    if (portalCooldown <= 0) {
      for (var p = 0; p < portals.length; p++) {
        var pt = portals[p];
        if (Math.hypot(player.x - pt.x, player.y - pt.y) < pt.r * 0.72) {
          player.x = pt.targetX;
          player.y = pt.targetY;
          portalCooldown = 18;
          if (cb.onBanner) cb.onBanner('乾坤挪移', '八卦传送阵启动！', '瞬间跨越秘境，冷却 18 秒');
          break;
        }
      }
    }

    // 5) 西北剑冢残剑共鸣（周期唤醒古剑助战斩杀附近怪物）
    if (resonanceActive > 0) {
      resonanceActive = Math.max(0, resonanceActive - dt);
      if (enemiesApi && Math.random() < dt * 4.5) {
        var list = enemiesApi.getEnemies();
        for (var eIdx = 0; eIdx < list.length; eIdx++) {
          var en = list[eIdx];
          if (!en || en.hp <= 0 || en.dormant) continue;
          if (en.x < WORLD.centerX && en.y < WORLD.centerY) {
            enemiesApi.damageEnemy(en, 34, false);
          }
        }
      }
    } else {
      resonanceTimer -= dt;
      if (resonanceTimer <= 0) {
        resonanceTimer = 45;
        resonanceActive = 8.0;
        if (z.id === 'sword_tomb' && cb.onBanner) {
          cb.onBanner('剑冢共鸣', '上古残剑苏醒助战！', '西北剑冢内万道残剑自动斩妖 8 秒');
        }
      }
    }

    // 6) 东北九霄雷池周期天雷（劈怪+劈Boss+掉落高额紫霄雷晶）
    thunderTimer -= dt;
    if (thunderTimer <= 0) {
      thunderTimer = 3.0;
      var minTx = WORLD.centerX + 240;
      var maxTx = W - 260;
      var minTy = 240;
      var maxTy = WORLD.centerY - 240;
      var tx = (z.id === 'thunder_pool')
        ? clamp(player.x + (Math.random() - 0.5) * 480, minTx, maxTx)
        : minTx + Math.random() * (maxTx - minTx);
      var ty = (z.id === 'thunder_pool')
        ? clamp(player.y + (Math.random() - 0.5) * 480, minTy, maxTy)
        : minTy + Math.random() * (maxTy - minTy);
      thunderStrikes.push({ x: tx, y: ty, r: 94, timer: 1.25, struck: false, fade: 0.45 });
    }
    for (var ts = thunderStrikes.length - 1; ts >= 0; ts--) {
      var st = thunderStrikes[ts];
      if (!st.struck) {
        st.timer -= dt;
        if (st.timer <= 0) {
          st.struck = true;
          if (enemiesApi) {
            var ens = enemiesApi.getEnemies();
            for (var k = 0; k < ens.length; k++) {
              var target = ens[k];
              if (!target || target.hp <= 0 || target.dormant) continue;
              if (Math.hypot(target.x - st.x, target.y - st.y) <= st.r + target.radius) {
                enemiesApi.damageEnemy(target, target.isBoss ? 220 : 140, true);
              }
            }
            if (cb.onSpawnGem) cb.onSpawnGem(st.x, st.y, 45, '#c084fc');
          }
          if (Math.hypot(player.x - st.x, player.y - st.y) <= st.r * 0.85 && player.invuln <= 0) {
            if (cb.onPlayerDamage) cb.onPlayerDamage(18, '九霄天雷');
          }
        }
      } else {
        st.fade -= dt;
        if (st.fade <= 0) thunderStrikes.splice(ts, 1);
      }
    }

    // 7) 全图随机抢点「灵气泉眼」
    if (!spiritSpring) {
      springTimer -= dt;
      if (springTimer <= 0) {
        springTimer = 36;
        var ang = Math.random() * TWO_PI;
        var dist = 640 + Math.random() * 1100;
        spiritSpring = {
          x: clamp(player.x + Math.cos(ang) * dist, 380, W - 380),
          y: clamp(player.y + Math.sin(ang) * dist, 380, H - 380),
          r: 96,
          progress: 0,
          life: 32
        };
      }
    } else {
      spiritSpring.life -= dt;
      if (Math.hypot(player.x - spiritSpring.x, player.y - spiritSpring.y) <= spiritSpring.r) {
        spiritSpring.progress += dt / 4.0;
        if (spiritSpring.progress >= 1) {
          if (cb.onSpringCaptured) cb.onSpringCaptured(spiritSpring.x, spiritSpring.y);
          spiritSpring = null;
        }
      } else if (spiritSpring.life <= 0) {
        spiritSpring = null;
      }
    }
  }

  // 绘制单个修仙地景装饰（纯轻量矢量，零 shadowBlur）
  function drawDecoration(ctx, d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    var s = d.scale || 1;

    if (d.kind === 'plaza_lotus') {
      ctx.rotate(d.rot);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.fillStyle = 'rgba(45, 212, 191, 0.08)';
      ctx.lineWidth = 1.4;
      for (var lp = 0; lp < 6; lp++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.ellipse(12, 0, 12, 5, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TWO_PI); ctx.fill();
    } else if (d.kind === 'plaza_rune') {
      ctx.rotate(d.rot);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, TWO_PI); ctx.stroke();
    } else if (d.kind === 'broken_swords') {
      // 西北剑冢：剑冢小土丘 + 斜插 2 把古旧断剑
      ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
      ctx.beginPath(); ctx.ellipse(0, 8 * s, 20 * s, 9 * s, 0, 0, TWO_PI); ctx.fill();
      var angles = [-0.35, 0.42];
      for (var bs = 0; bs < 2; bs++) {
        ctx.save();
        ctx.translate((bs === 0 ? -6 : 7) * s, 4 * s);
        ctx.rotate(angles[bs]);
        // 断剑身
        ctx.fillStyle = bs === 0 ? '#94a3b8' : '#64748b';
        ctx.fillRect(-2.5 * s, -22 * s, 5 * s, 22 * s);
        // 护手与剑柄
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-7 * s, -24 * s, 14 * s, 3.2 * s);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-1.8 * s, -32 * s, 3.6 * s, 8 * s);
        ctx.restore();
      }
    } else if (d.kind === 'moss_stone') {
      ctx.rotate(d.rot);
      ctx.fillStyle = 'rgba(71, 85, 105, 0.38)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 * s, 12 * s, 0, 0, TWO_PI);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(45, 212, 191, 0.16)';
      ctx.beginPath(); ctx.ellipse(-5 * s, -2 * s, 8 * s, 5 * s, 0.3, 0, TWO_PI); ctx.fill();
    } else if (d.kind === 'spirit_grass') {
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.32)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (var sg = -2; sg <= 2; sg++) {
        ctx.beginPath();
        ctx.moveTo(sg * 4 * s, 6 * s);
        ctx.quadraticCurveTo(sg * 6 * s, -4 * s, sg * 8 * s, -12 * s);
        ctx.stroke();
      }
    } else if (d.kind === 'thunder_rune') {
      // 东北雷池：地面紫金导雷法环
      ctx.rotate(d.rot);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 22 * s, 0, TWO_PI); ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.beginPath();
      ctx.moveTo(-6 * s, -10 * s); ctx.lineTo(4 * s, -1 * s); ctx.lineTo(-3 * s, 1 * s); ctx.lineTo(7 * s, 11 * s);
      ctx.stroke();
    } else if (d.kind === 'thunder_crystal') {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.36)';
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -16 * s); ctx.lineTo(10 * s, 4 * s); ctx.lineTo(0, 12 * s); ctx.lineTo(-10 * s, 4 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (d.kind === 'scorch_pit') {
      ctx.fillStyle = 'rgba(15, 6, 26, 0.42)';
      ctx.beginPath(); ctx.ellipse(0, 0, 24 * s, 15 * s, d.rot, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (d.kind === 'ice_lotus') {
      // 西南冰湖：冰封雪莲
      ctx.rotate(d.rot);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.20)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
      ctx.lineWidth = 1.3;
      for (var il = 0; il < 6; il++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath(); ctx.ellipse(10 * s, 0, 10 * s, 4.5 * s, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.beginPath(); ctx.arc(0, 0, 4 * s, 0, TWO_PI); ctx.fill();
    } else if (d.kind === 'ice_shard') {
      ctx.rotate(d.rot);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.26)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-14 * s, 4 * s); ctx.lineTo(0, -14 * s); ctx.lineTo(14 * s, 2 * s); ctx.lineTo(2 * s, 12 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (d.kind === 'frost_swirl') {
      ctx.rotate(d.rot);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, Math.PI * 1.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 10 * s, 1.2, Math.PI * 2.5); ctx.stroke();
    } else if (d.kind === 'lava_vein') {
      // 东南丹霞：赤焰岩浆纹
      ctx.rotate(d.rot);
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.42)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22 * s, -4 * s); ctx.lineTo(-4 * s, 6 * s); ctx.lineTo(10 * s, -5 * s); ctx.lineTo(24 * s, 4 * s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (d.kind === 'basalt_rock') {
      ctx.rotate(d.rot);
      ctx.fillStyle = 'rgba(30, 14, 14, 0.52)';
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.25)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-16 * s, 6 * s); ctx.lineTo(-10 * s, -12 * s); ctx.lineTo(12 * s, -10 * s); ctx.lineTo(18 * s, 8 * s); ctx.lineTo(0, 14 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (d.kind === 'ember_crystal') {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -15 * s); ctx.lineTo(9 * s, 3 * s); ctx.lineTo(0, 11 * s); ctx.lineTo(-9 * s, 3 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    ctx.restore();
  }

  // 绘制中央问道八卦台（太极阴阳石雕 + 先天八卦三爻 + 四方青石大道）
  function drawCentralBaguaPlaza(ctx, view) {
    var cx = WORLD.centerX;
    var cy = WORLD.centerY;

    // 四方青石主干道（从中央台延伸向四大秘境）
    ctx.save();
    ctx.fillStyle = 'rgba(38, 52, 66, 0.62)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.lineWidth = 2;
    // 横向东西古道
    if (view.minY < cy + 80 && view.maxY > cy - 80) {
      var rx0 = Math.max(WORLD.border, view.minX);
      var rx1 = Math.min(W - WORLD.border, view.maxX);
      if (rx1 > rx0) {
        ctx.fillRect(rx0, cy - 56, rx1 - rx0, 112);
        ctx.beginPath();
        ctx.moveTo(rx0, cy - 56); ctx.lineTo(rx1, cy - 56);
        ctx.moveTo(rx0, cy + 56); ctx.lineTo(rx1, cy + 56);
        ctx.stroke();
      }
    }
    // 纵向南北古道
    if (view.minX < cx + 80 && view.maxX > cx - 80) {
      var ry0 = Math.max(WORLD.border, view.minY);
      var ry1 = Math.min(H - WORLD.border, view.maxY);
      if (ry1 > ry0) {
        ctx.fillRect(cx - 56, ry0, 112, ry1 - ry0);
        ctx.beginPath();
        ctx.moveTo(cx - 56, ry0); ctx.lineTo(cx - 56, ry1);
        ctx.moveTo(cx + 56, ry0); ctx.lineTo(cx + 56, ry1);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 若中央八卦台不在视野内直接跳过
    if (cx + 1120 < view.minX || cx - 1120 > view.maxX || cy + 1120 < view.minY || cy - 1120 > view.maxY) return;

    ctx.save();
    ctx.translate(cx, cy);

    // 外层青墨汉白玉石台基底
    ctx.fillStyle = '#22303a';
    ctx.beginPath(); ctx.arc(0, 0, 1080, 0, TWO_PI); ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 同心石砖环（增强移动速度感与空间层次）
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.6;
    var rings = [940, 780, 620, 460, 340];
    for (var ri = 0; ri < rings.length; ri++) {
      ctx.beginPath(); ctx.arc(0, 0, rings[ri], 0, TWO_PI); ctx.stroke();
    }
    // 16 道放射青石砖缝
    for (var sp = 0; sp < 16; sp++) {
      var sa = (sp / 16) * TWO_PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * 340, Math.sin(sa) * 340);
      ctx.lineTo(Math.cos(sa) * 1080, Math.sin(sa) * 1080);
      ctx.stroke();
    }

    // 4 条青金灵脉通道直连 4 座聚灵石灯
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.24)';
    ctx.lineWidth = 6;
    for (var li = 0; li < spiritLanterns.length; li++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(spiritLanterns[li].x - cx, spiritLanterns[li].y - cy);
      ctx.stroke();
    }

    // 中圈道坛金边
    ctx.fillStyle = '#263642';
    ctx.beginPath(); ctx.arc(0, 0, 340, 0, TWO_PI); ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 先天八卦八方三爻刻纹（r = 255 ~ 292）
    var trigrams = [
      [1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1],
      [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]
    ];
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (var ti = 0; ti < 8; ti++) {
      ctx.save();
      ctx.rotate((ti / 8) * TWO_PI);
      var tri = trigrams[ti];
      for (var row = 0; row < 3; row++) {
        var yr = -(252 + row * 14);
        if (tri[row] === 1) {
          ctx.beginPath(); ctx.moveTo(-22, yr); ctx.lineTo(22, yr); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(-22, yr); ctx.lineTo(-5, yr); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(5, yr); ctx.lineTo(22, yr); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 台心水墨青金太极阴阳鱼地面石雕（r = 185）
    var tr = 185;
    // 阳半圆（暖白青石）
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.beginPath(); ctx.arc(0, 0, tr, -Math.PI * 0.5, Math.PI * 0.5); ctx.closePath(); ctx.fill();
    // 阴半圆（深墨青石）
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath(); ctx.arc(0, 0, tr, Math.PI * 0.5, Math.PI * 1.5); ctx.closePath(); ctx.fill();
    // 上下阴阳鱼头
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.beginPath(); ctx.arc(0, -tr * 0.5, tr * 0.5, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath(); ctx.arc(0, tr * 0.5, tr * 0.5, 0, TWO_PI); ctx.fill();
    // 阴阳鱼眼
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.beginPath(); ctx.arc(0, -tr * 0.5, 22, 0, TWO_PI); ctx.fill();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.beginPath(); ctx.arc(0, tr * 0.5, 22, 0, TWO_PI); ctx.fill();
    // 太极外金圈
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, tr, 0, TWO_PI); ctx.stroke();

    ctx.restore();
  }

  function render(ctx, timeOrView, camX, camY, viewW, viewH) {
    var view;
    var time;
    if (typeof timeOrView === 'object' && timeOrView !== null) {
      view = timeOrView;
      time = camX || 0;
    } else {
      time = timeOrView || 0;
      view = {
        minX: (camX || 0) - 80,
        maxX: (camX || 0) + (viewW || 1280) + 80,
        minY: (camY || 0) - 80,
        maxY: (camY || 0) + (viewH || 720) + 80
      };
    }

    var pats = ensurePatterns(ctx);

    // 底层青墨石板
    ctx.fillStyle = '#16202a';
    ctx.fillRect(view.minX, view.minY, view.maxX - view.minX, view.maxY - view.minY);

    // 1) 四大象限生态纹样底色（CanvasPattern 极速平铺）
    // 西北：剑冢青灰石原
    if (view.minX < WORLD.centerX && view.minY < WORLD.centerY) {
      ctx.fillStyle = pats.sword || '#1e2c38';
      ctx.fillRect(0, 0, WORLD.centerX, WORLD.centerY);
    }
    // 东北：九霄雷池暗紫雷台
    if (view.maxX > WORLD.centerX && view.minY < WORLD.centerY) {
      ctx.fillStyle = pats.thunder || '#221c35';
      ctx.fillRect(WORLD.centerX, 0, W - WORLD.centerX, WORLD.centerY);
    }
    // 西南：寒玉冰湖晶蓝冰面
    if (view.minX < WORLD.centerX && view.maxY > WORLD.centerY) {
      ctx.fillStyle = pats.ice || '#173647';
      ctx.fillRect(0, WORLD.centerY, WORLD.centerX, H - WORLD.centerY);
    }
    // 东南：丹霞熔岩焦土
    if (view.maxX > WORLD.centerX && view.maxY > WORLD.centerY) {
      ctx.fillStyle = pats.lava || '#2d1c1d';
      ctx.fillRect(WORLD.centerX, WORLD.centerY, W - WORLD.centerX, H - WORLD.centerY);
    }

    // 2) 中央问道八卦台 + 四方青石大道
    drawCentralBaguaPlaza(ctx, view);

    // 2.5) 五大生态区专属修仙地景装饰（严格视口裁剪）
    for (var di = 0; di < decorations.length; di++) {
      var d = decorations[di];
      if (d.x + d.r < view.minX || d.x - d.r > view.maxX || d.y + d.r < view.minY || d.y - d.r > view.maxY) continue;
      drawDecoration(ctx, d);
    }

    // 3) 4 座聚灵石灯
    for (var i = 0; i < spiritLanterns.length; i++) {
      var lt = spiritLanterns[i];
      if (lt.x + lt.r < view.minX || lt.x - lt.r > view.maxX || lt.y + lt.r < view.minY || lt.y - lt.r > view.maxY) continue;
      ctx.save();
      var g = ctx.createRadialGradient(lt.x, lt.y, 10, lt.x, lt.y, lt.r);
      g.addColorStop(0, 'rgba(45, 212, 191, 0.24)');
      g.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lt.x, lt.y, lt.r, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.36)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 六角石灯底座与灵火
      ctx.translate(lt.x, lt.y);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var hx = 0; hx < 6; hx++) {
        var ha = (hx / 6) * TWO_PI;
        if (hx === 0) ctx.moveTo(Math.cos(ha) * 18, Math.sin(ha) * 18);
        else ctx.lineTo(Math.cos(ha) * 18, Math.sin(ha) * 18);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 9 + Math.sin(time * 4 + i) * 1.4, 0, TWO_PI); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 4) 东南熔岩裂隙与飞升青莲祭坛
    for (var lc = 0; lc < lavaCracks.length; lc++) {
      var ck = lavaCracks[lc];
      if (ck.x + ck.r < view.minX || ck.x - ck.r > view.maxX || ck.y + ck.r < view.minY || ck.y - ck.r > view.maxY) continue;
      var lg = ctx.createRadialGradient(ck.x, ck.y, 8, ck.x, ck.y, ck.r);
      lg.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      lg.addColorStop(0.55, 'rgba(249, 115, 22, 0.65)');
      lg.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(ck.x, ck.y, ck.r, 0, TWO_PI); ctx.fill();
    }

    if (CFG.FINAL_BOSS) {
      var sx = CFG.FINAL_BOSS.sanctumX;
      var sy = CFG.FINAL_BOSS.sanctumY;
      var sr = CFG.FINAL_BOSS.sanctumRadius;
      if (sx + sr >= view.minX && sx - sr <= view.maxX && sy + sr >= view.minY && sy - sr <= view.maxY) {
        ctx.save();
        ctx.fillStyle = 'rgba(20, 184, 166, 0.14)';
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TWO_PI); ctx.fill();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.58)';
        ctx.lineWidth = 4;
        ctx.stroke();
        // 祭坛内青莲瓣刻纹
        ctx.translate(sx, sy);
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.28)';
        ctx.lineWidth = 2;
        for (var fp = 0; fp < 12; fp++) {
          ctx.rotate(TWO_PI / 12);
          ctx.beginPath(); ctx.ellipse(sr * 0.55, 0, sr * 0.34, sr * 0.11, 0, 0, TWO_PI); ctx.stroke();
        }
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✦ 飞升青莲祭坛 · 奶蛙剑尊禁区 ✦', sx, sy - sr + 34);
        ctx.restore();
      }
    }

    // 5) 东西八卦传送阵
    for (var p = 0; p < portals.length; p++) {
      var pt = portals[p];
      if (pt.x + pt.r < view.minX || pt.x - pt.r > view.maxX || pt.y + pt.r < view.minY || pt.y - pt.r > view.maxY) continue;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(time * (portalCooldown > 0 ? 0.3 : 1.6));
      ctx.strokeStyle = portalCooldown > 0 ? '#64748b' : '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, pt.r, 0, TWO_PI); ctx.stroke();
      ctx.fillStyle = portalCooldown > 0 ? 'rgba(100,116,139,0.2)' : 'rgba(56,189,248,0.22)';
      ctx.fill();
      ctx.strokeStyle = portalCooldown > 0 ? '#94a3b8' : '#fde047';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([10, 6]);
      ctx.beginPath(); ctx.arc(0, 0, pt.r * 0.72, 0, TWO_PI); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '800 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(portalCooldown > 0 ? ('冷却 ' + Math.ceil(portalCooldown) + 's') : pt.label, pt.x, pt.y + pt.r + 16);
    }

    // 6) 抢点灵气泉眼
    if (spiritSpring) {
      var sp = spiritSpring;
      ctx.save();
      ctx.fillStyle = 'rgba(45, 212, 191, 0.18)';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (sp.progress > 0) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r - 6, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * sp.progress);
        ctx.stroke();
      }
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💧 灵气泉眼（占点领灵宝）', sp.x, sp.y - sp.r - 8);
      ctx.restore();
    }

    // 7) 静态地形掩体（古剑碑、紫金引雷柱、寒玉冰晶簇）
    for (var oi = 0; oi < obstacles.length; oi++) {
      var o = obstacles[oi];
      if (o.x + o.r + 24 < view.minX || o.x - o.r - 24 > view.maxX || o.y + o.r + 24 < view.minY || o.y - o.r - 24 > view.maxY) continue;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath(); ctx.ellipse(4, 12, o.r * 1.04, o.r * 0.56, 0, 0, TWO_PI); ctx.fill();
      if (o.kind === 'sword_stele') {
        // 石座 + 古剑残碑 + 碑顶古剑
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(0, 8, o.r * 0.92, o.r * 0.48, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = resonanceActive > 0 ? '#0284c7' : '#475569';
        ctx.strokeStyle = resonanceActive > 0 ? '#7dd3fc' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(-22, 8); ctx.lineTo(-17, -26); ctx.lineTo(0, -34); ctx.lineTo(17, -26); ctx.lineTo(22, 8);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = resonanceActive > 0 ? '#fef08a' : 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, 2); ctx.moveTo(-8, -12); ctx.lineTo(8, -12); ctx.stroke();
        if (global.Trial2Sprites) {
          global.Trial2Sprites.drawFlyingSword(ctx, 0, -14, -Math.PI * 0.5, 0.85, { ice: resonanceActive > 0, time: time });
        }
      } else if (o.kind === 'thunder_pillar') {
        // 八角紫金引雷柱 + 顶部雷珠
        ctx.fillStyle = '#3b0764';
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (var oc = 0; oc < 8; oc++) {
          var oa = (oc / 8) * TWO_PI;
          if (oc === 0) ctx.moveTo(Math.cos(oa) * o.r * 0.88, Math.sin(oa) * o.r * 0.88);
          else ctx.lineTo(Math.cos(oa) * o.r * 0.88, Math.sin(oa) * o.r * 0.88);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, -4, 11 + Math.sin(time * 5 + oi) * 1.2, 0, TWO_PI); ctx.fill(); ctx.stroke();
      } else {
        // 多面棱柱寒玉冰晶簇
        var crystals = [[-14, 2, -0.3, 0.72], [14, 4, 0.34, 0.68], [0, -4, 0, 1.0]];
        for (var ci = 0; ci < crystals.length; ci++) {
          var cr = crystals[ci];
          ctx.save();
          ctx.translate(cr[0], cr[1]);
          ctx.rotate(cr[2]);
          var cs = cr[3];
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -28 * cs); ctx.lineTo(13 * cs, -4 * cs); ctx.lineTo(9 * cs, 14 * cs);
          ctx.lineTo(-9 * cs, 14 * cs); ctx.lineTo(-13 * cs, -4 * cs);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
          ctx.beginPath(); ctx.moveTo(0, -28 * cs); ctx.lineTo(5 * cs, -4 * cs); ctx.lineTo(0, 14 * cs); ctx.lineTo(-13 * cs, -4 * cs); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 8) 东北九霄雷池天雷预警与落雷柱
    for (var ti = 0; ti < thunderStrikes.length; ti++) {
      var st = thunderStrikes[ti];
      if (st.x + st.r < view.minX || st.x - st.r > view.maxX || st.y + st.r < view.minY || st.y - st.r > view.maxY) continue;
      ctx.save();
      if (!st.struck) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.18)';
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r * (1 - st.timer / 1.25), 0, TWO_PI); ctx.stroke();
      } else {
        ctx.globalAlpha = clamp(st.fade / 0.45, 0, 1);
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(st.x - 14, st.y - 380, 28, 380);
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    }

    // 世界边界金线
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.48)';
    ctx.lineWidth = 6;
    ctx.strokeRect(WORLD.border, WORLD.border, W - WORLD.border * 2, H - WORLD.border * 2);
  }

  global.Trial2World = {
    width: W,
    height: H,
    reset: reset,
    update: update,
    render: render,
    resolveCollision: resolveCollision,
    getZoneAt: getZoneAt,
    getSpiritSpring: function () { return spiritSpring; },
    getPortals: function () { return portals; }
  };
})(window);
