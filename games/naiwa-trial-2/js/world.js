/* ==========================================================================
   《奶蛙的试炼 修仙版》五行修仙秘境地图与地形机关引擎 (js/world.js)
   - 5200×5200 五大特色生态区（中央问道八卦台 / 西北剑冢残碑 / 东北九霄雷池 /
     西南寒玉冰湖 / 东南丹霞熔岩谷与飞升青莲祭坛）
   - 动态地形机关：聚灵石灯、残剑共鸣、天雷劈怪+雷晶、冰面加速漂移、
     熔岩剑气附魔、抢点灵气泉眼、东西互通八卦传送阵
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var CFG = global.Trial2Config || {};
  var WORLD = CFG.WORLD || { width: 5200, height: 5200, centerX: 2600, centerY: 2600, border: 80 };
  var W = WORLD.width;
  var H = WORLD.height;

  var obstacles = [];       // 残碑、玄石、青莲柱等静态掩体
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

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getZoneAt(x, y) {
    var dx = x - WORLD.centerX;
    var dy = y - WORLD.centerY;
    if (Math.hypot(dx, dy) <= 920) {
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
      { x: 2220, y: 2220, r: 135 },
      { x: 2980, y: 2220, r: 135 },
      { x: 2220, y: 2980, r: 135 },
      { x: 2980, y: 2980, r: 135 }
    ];

    // 2) 东西互通八卦传送阵（被怪潮围堵时的战术转场）
    portals = [
      { id: 'west', x: 960, y: 2600, targetX: 4240, targetY: 2600, r: 58, label: '乾坤阵·西' },
      { id: 'east', x: 4240, y: 2600, targetX: 960, targetY: 2600, r: 58, label: '乾坤阵·东' }
    ];

    // 3) 西北剑冢残碑（掩体 + 周期残剑共鸣助战）
    var steleCoords = [
      [820, 760], [1340, 680], [1820, 920],
      [740, 1340], [1260, 1280], [1740, 1520],
      [980, 1820], [1480, 1860]
    ];
    for (var i = 0; i < steleCoords.length; i++) {
      obstacles.push({ kind: 'sword_stele', x: steleCoords[i][0], y: steleCoords[i][1], r: 36 });
    }

    // 4) 东北九霄雷池引雷石柱
    var pillarCoords = [[3380, 820], [3980, 740], [4420, 1180], [3620, 1460], [4280, 1740]];
    for (var j = 0; j < pillarCoords.length; j++) {
      obstacles.push({ kind: 'thunder_pillar', x: pillarCoords[j][0], y: pillarCoords[j][1], r: 34 });
    }

    // 5) 西南寒玉冰湖冰晶石（湖心留出开阔漂移冰面）
    var iceCoords = [[760, 3440], [1420, 3380], [1840, 3860], [920, 4260], [1560, 4440]];
    for (var k = 0; k < iceCoords.length; k++) {
      obstacles.push({ kind: 'ice_crystal', x: iceCoords[k][0], y: iceCoords[k][1], r: 34 });
    }

    // 6) 东南丹霞熔岩裂隙（踩踏灼伤，但飞剑扫过可附魔炽焰剑气 6 秒）
    lavaCracks = [
      { x: 3460, y: 3420, r: 95 },
      { x: 3820, y: 3740, r: 85 },
      { x: 3320, y: 4160, r: 95 },
      { x: 4680, y: 3560, r: 85 }
    ];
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
      thunderTimer = 3.2;
      var tx = (z.id === 'thunder_pool')
        ? clamp(player.x + (Math.random() - 0.5) * 440, 2900, 4950)
        : 3100 + Math.random() * 1750;
      var ty = (z.id === 'thunder_pool')
        ? clamp(player.y + (Math.random() - 0.5) * 440, 250, 2350)
        : 350 + Math.random() * 1950;
      thunderStrikes.push({ x: tx, y: ty, r: 92, timer: 1.25, struck: false, fade: 0.45 });
    }
    for (var ts = thunderStrikes.length - 1; ts >= 0; ts--) {
      var st = thunderStrikes[ts];
      if (!st.struck) {
        st.timer -= dt;
        if (st.timer <= 0) {
          st.struck = true;
          // 劈中范围内敌人和 Boss（借雷劈怪！）
          if (enemiesApi) {
            var ens = enemiesApi.getEnemies();
            for (var k = 0; k < ens.length; k++) {
              var target = ens[k];
              if (!target || target.hp <= 0 || target.dormant) continue;
              if (Math.hypot(target.x - st.x, target.y - st.y) <= st.r + target.radius) {
                enemiesApi.damageEnemy(target, target.isBoss ? 220 : 140, true);
              }
            }
            // 落雷后生成一颗高额紫霄雷晶经验珠
            if (cb.onSpawnGem) cb.onSpawnGem(st.x, st.y, 45, '#c084fc');
          }
          // 玩家未躲开也会挨劈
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
        springTimer = 38;
        var ang = Math.random() * TWO_PI;
        var dist = 560 + Math.random() * 980;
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
    // 底层青墨石板
    ctx.fillStyle = '#1b2630';
    ctx.fillRect(view.minX, view.minY, view.maxX - view.minX, view.maxY - view.minY);

    // 1) 四大象限生态底色
    // 西北：剑冢青灰石原
    if (view.minX < WORLD.centerX && view.minY < WORLD.centerY) {
      ctx.fillStyle = '#1e2c38';
      ctx.fillRect(0, 0, WORLD.centerX, WORLD.centerY);
    }
    // 东北：九霄雷池暗紫雷台
    if (view.maxX > WORLD.centerX && view.minY < WORLD.centerY) {
      ctx.fillStyle = '#221c35';
      ctx.fillRect(WORLD.centerX, 0, W - WORLD.centerX, WORLD.centerY);
    }
    // 西南：寒玉冰湖晶蓝冰面
    if (view.minX < WORLD.centerX && view.maxY > WORLD.centerY) {
      ctx.fillStyle = '#173647';
      ctx.fillRect(0, WORLD.centerY, WORLD.centerX, H - WORLD.centerY);
    }
    // 东南：丹霞熔岩焦土
    if (view.maxX > WORLD.centerX && view.maxY > WORLD.centerY) {
      ctx.fillStyle = '#2d1c1d';
      ctx.fillRect(WORLD.centerX, WORLD.centerY, W - WORLD.centerX, H - WORLD.centerY);
    }

    // 柔和石板网格线
    var step = 120;
    var x0 = Math.floor(view.minX / step) * step;
    var y0 = Math.floor(view.minY / step) * step;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = x0; gx <= view.maxX; gx += step) {
      ctx.moveTo(gx, view.minY); ctx.lineTo(gx, view.maxY);
    }
    for (var gy = y0; gy <= view.maxY; gy += step) {
      ctx.moveTo(view.minX, gy); ctx.lineTo(view.maxX, gy);
    }
    ctx.stroke();

    // 2) 中央问道八卦台
    ctx.save();
    ctx.fillStyle = '#253137';
    ctx.beginPath();
    ctx.arc(WORLD.centerX, WORLD.centerY, 880, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WORLD.centerX, WORLD.centerY, 320, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // 3) 4 座聚灵石灯
    for (var i = 0; i < spiritLanterns.length; i++) {
      var lt = spiritLanterns[i];
      if (lt.x + lt.r < view.minX || lt.x - lt.r > view.maxX || lt.y + lt.r < view.minY || lt.y - lt.r > view.maxY) continue;
      ctx.save();
      var g = ctx.createRadialGradient(lt.x, lt.y, 10, lt.x, lt.y, lt.r);
      g.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
      g.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lt.x, lt.y, lt.r, 0, TWO_PI); ctx.fill();
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 石灯本体
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(lt.x, lt.y, 14, 0, TWO_PI); ctx.fill(); ctx.stroke();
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
        ctx.fillStyle = 'rgba(20, 184, 166, 0.12)';
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TWO_PI); ctx.fill();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 4;
        ctx.stroke();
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
      ctx.fillStyle = portalCooldown > 0 ? 'rgba(100,116,139,0.2)' : 'rgba(56,189,248,0.24)';
      ctx.fill();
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

    // 7) 静态地形掩体（剑碑、引雷柱、冰晶石）
    for (var oi = 0; oi < obstacles.length; oi++) {
      var o = obstacles[oi];
      if (o.x + o.r < view.minX || o.x - o.r > view.maxX || o.y + o.r < view.minY || o.y - o.r > view.maxY) continue;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath(); ctx.ellipse(4, 10, o.r, o.r * 0.6, 0, 0, TWO_PI); ctx.fill();
      if (o.kind === 'sword_stele') {
        ctx.fillStyle = resonanceActive > 0 ? '#38bdf8' : '#64748b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TWO_PI); ctx.fill(); ctx.stroke();
        if (global.Trial2Sprites) {
          global.Trial2Sprites.drawFlyingSword(ctx, 0, -10, -Math.PI * 0.5, 0.85, { ice: resonanceActive > 0, time: time });
        }
      } else if (o.kind === 'thunder_pillar') {
        ctx.fillStyle = '#581c87';
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TWO_PI); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TWO_PI); ctx.fill(); ctx.stroke();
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
