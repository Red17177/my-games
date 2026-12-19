/* ==========================================================================
   《奶蛙的试炼 修仙版》妖魔波次、8 大妖王、5 中立灵兽、仙侠宝箱与隐藏真结局 Boss (js/enemies.js)
   - 8 位概念图宗门妖王小 Boss（各具独立技能弹幕）
   - 5 位秘境中立灵兽（和平游荡，受击反击，击破掉落 5 大上古仙宝）
   - 3 档可击破仙侠宝箱（青铜丹匣 / 碧玉仙箱 / 紫金道藏箱）+ 还魂丹 / 吸灵符 / 天雷符
   - 双形态终极 Boss「青莲奶蛙剑尊 → 九霄雷劫金身奶帝」+ 隐藏真结局 Boss「鸿蒙奶道祖」
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.Trial2Config;
  var Sprites = global.Trial2Sprites;

  var nextId = 1;
  var enemies = [];
  var enemyBullets = [];
  var telegraphs = [];
  var hazardZones = [];
  var lineTelegraphs = [];
  var chests = [];
  var pickups = [];
  var gems = [];
  var floatTexts = [];

  var spawnTimer = 0;
  var chestTimer = 24;
  var bossTimelineIdx = 0;
  var finalBossRef = null;
  var hiddenBossRef = null;
  var trueEndingUnlocked = false;
  var magnetAllTimer = 0;

  var kills = 0;
  var bossKills = 0;
  var score = 0;
  var activeCallbacks = null;
  var activeSkillsApi = null;

  var MOB_DEFS = {
    talisman_sprite: { hp: 52,  speed: 108, radius: 17, dmg: 12, exp: 14, score: 18 },
    pill_ember:      { hp: 78,  speed: 122, radius: 19, dmg: 15, exp: 18, score: 24 },
    sword_wisp:      { hp: 112, speed: 132, radius: 20, dmg: 18, exp: 24, score: 32 },
    thunder_imp:     { hp: 148, speed: 144, radius: 21, dmg: 22, exp: 30, score: 42 }
  };

  function vfx() {
    return global.Trial2VFX;
  }

  function reset() {
    nextId = 1;
    enemies = [];
    enemyBullets = [];
    telegraphs = [];
    hazardZones = [];
    lineTelegraphs = [];
    chests = [];
    pickups = [];
    gems = [];
    floatTexts = [];
    spawnTimer = 0.6;
    chestTimer = 22;
    bossTimelineIdx = 0;
    hiddenBossRef = null;
    trueEndingUnlocked = false;
    magnetAllTimer = 0;
    kills = 0;
    bossKills = 0;
    score = 0;

    // 1. 预先在 5 大秘境放置 5 位中立灵兽
    for (var i = 0; i < CFG.NEUTRAL_BEASTS.length; i++) {
      var nb = CFG.NEUTRAL_BEASTS[i];
      enemies.push({
        id: nextId++,
        kind: nb.id,
        name: nb.name,
        tag: '秘境灵兽',
        relicId: nb.relicId,
        isBoss: true,
        isNeutral: true,
        provoked: false,
        homeX: nb.x,
        homeY: nb.y,
        wanderAng: Math.random() * Math.PI * 2,
        x: nb.x,
        y: nb.y,
        hp: nb.hp,
        maxHp: nb.hp,
        speed: nb.speed,
        radius: nb.radius,
        dmg: nb.dmg || 24,
        exp: nb.exp,
        score: nb.score,
        hitFlash: 0,
        slowTimer: 0,
        burnTimer: 0,
        aiTimer: 2.5
      });
    }

    // 2. 开局在中央问道台周边刷新 4 个青铜丹匣鼓励探索
    for (var c = 0; c < 4; c++) {
      var ca = (c / 4) * Math.PI * 2 + 0.4;
      spawnChestAt('bronze_box', CFG.WORLD.centerX + Math.cos(ca) * 660, CFG.WORLD.centerY + Math.sin(ca) * 660);
    }

    // 3. 预先在东南「飞升青莲祭坛」放置沉睡的青莲奶蛙剑尊
    var fb = CFG.FINAL_BOSS;
    finalBossRef = {
      id: nextId++,
      kind: fb.id,
      name: fb.namePhase1,
      tag: '终极道尊',
      isBoss: true,
      isFinalBoss: true,
      dormant: true,
      phase: 1,
      x: fb.sanctumX,
      y: fb.sanctumY,
      hp: fb.hp,
      maxHp: fb.hp,
      speed: fb.speed,
      radius: fb.radius,
      dmg: fb.dmgPhase1 || 44,
      exp: 1500,
      score: fb.score,
      hitFlash: 0,
      slowTimer: 0,
      burnTimer: 0,
      aiTimer: 2.0,
      orbitAngle: 0
    };
    enemies.push(finalBossRef);
  }

  function spawnChestAt(tierKey, x, y) {
    if (chests.length >= 8) return;
    var def = CFG.CHEST_TIERS[tierKey] || CFG.CHEST_TIERS.bronze_box;
    chests.push({
      id: nextId++,
      tier: tierKey,
      name: def.name,
      color: def.color,
      x: Math.max(180, Math.min(CFG.WORLD.width - 180, x)),
      y: Math.max(180, Math.min(CFG.WORLD.height - 180, y)),
      hp: def.hp,
      maxHp: def.hp,
      radius: def.radius,
      exp: def.exp,
      score: def.score,
      hitFlash: 0
    });
  }

  function spawnPickup(kind, x, y) {
    pickups.push({
      id: nextId++,
      kind: kind,
      x: x + (Math.random() - 0.5) * 32,
      y: y + (Math.random() - 0.5) * 32,
      radius: 16
    });
  }

  function damageChest(ch, dmg) {
    if (!ch || ch.hp <= 0) return;
    var amount = Math.max(1, Math.round(dmg));
    ch.hp -= amount;
    ch.hitFlash = 0.14;
    spawnFloatingText(ch.x, ch.y - 22, amount, '#fde047', 0.95);
    if (ch.hp <= 0) {
      ch.hp = 0;
      score += ch.score;
      if (vfx()) vfx().spawnChestBurst(ch.x, ch.y, ch.color);
      // 爆出大量灵珠 + 仙侠道具
      for (var g = 0; g < 6; g++) {
        var ga = (g / 6) * Math.PI * 2;
        spawnGem(ch.x + Math.cos(ga) * 30, ch.y + Math.sin(ga) * 30, Math.round(ch.exp / 6), ch.color);
      }
      spawnPickup('elixir', ch.x, ch.y);
      var r = Math.random();
      if (r < 0.45) spawnPickup('magnet_talisman', ch.x + 28, ch.y - 12);
      else if (r < 0.78) spawnPickup('thunder_talisman', ch.x - 28, ch.y + 12);
      if (activeCallbacks && activeCallbacks.onBanner) {
        activeCallbacks.onBanner('仙箱开启', '击破 ' + ch.name + '！', '掉落丰厚灵珠、九转还魂丹与秘境灵符');
      }
    }
  }

  function spawnFloatingText(x, y, text, color, scale) {
    if (floatTexts.length > 75) floatTexts.shift();
    floatTexts.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - 10,
      vy: -48,
      text: String(text),
      color: color || '#ffffff',
      scale: scale || 1,
      life: 0.68,
      maxLife: 0.68
    });
  }

  function spawnGem(x, y, val, color) {
    if (gems.length > 260) {
      var target = gems[Math.floor(Math.random() * gems.length)];
      target.val += val;
      return;
    }
    gems.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      val: val || 15,
      color: color || (val >= 50 ? '#fbbf24' : '#38bdf8'),
      radius: val >= 50 ? 9 : 6
    });
  }

  function clearEnemyBulletsInRadius(x, y, radius) {
    var r2 = radius * radius;
    for (var i = enemyBullets.length - 1; i >= 0; i--) {
      var b = enemyBullets[i];
      if ((b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) <= r2) {
        if (vfx()) vfx().spawnTrail(b.x, b.y, '#fde047', 4);
        enemyBullets.splice(i, 1);
      }
    }
  }

  function pickSpawnPointAround(player, minDist, spanDist) {
    var margin = CFG.WORLD.border + 60;
    var hasMove = (player.vx || player.vy) && (Math.abs(player.vx || 0) + Math.abs(player.vy || 0) > 20);
    // 跑图时 45% 概率在前进方向扇区刷怪，避免大地图奔跑或传送后前方空旷
    var ang = (hasMove && Math.random() < 0.45)
      ? Math.atan2(player.vy || 0, player.vx || 0) + (Math.random() - 0.5) * 1.9
      : Math.random() * Math.PI * 2;
    var dist = minDist + Math.random() * spanDist;
    var x = player.x + Math.cos(ang) * dist;
    var y = player.y + Math.sin(ang) * dist;
    // 若落在地图边界外，自动折返到玩家另一侧安全区，避免怪挤在墙角
    if (x < margin || x > CFG.WORLD.width - margin || y < margin || y > CFG.WORLD.height - margin) {
      ang += Math.PI;
      x = Math.max(margin, Math.min(CFG.WORLD.width - margin, player.x + Math.cos(ang) * dist));
      y = Math.max(margin, Math.min(CFG.WORLD.height - margin, player.y + Math.sin(ang) * dist));
    }
    return { x: x, y: y };
  }

  function spawnMobAround(player, elapsed, worldApi) {
    if (enemies.length >= 136) return;
    var pt = pickSpawnPointAround(player, 560, 260);
    var x = pt.x;
    var y = pt.y;

    var zone = worldApi.getZoneAt(x, y);
    var kind = 'talisman_sprite';
    var r = Math.random();
    if (elapsed < 45) {
      kind = r < 0.72 ? 'talisman_sprite' : 'pill_ember';
    } else if (elapsed < 120) {
      if (zone.id === 'sword_tomb') kind = r < 0.55 ? 'sword_wisp' : 'talisman_sprite';
      else if (zone.id === 'lava_sanctum') kind = r < 0.62 ? 'pill_ember' : 'talisman_sprite';
      else if (zone.id === 'ice_lake') kind = r < 0.52 ? 'sword_wisp' : 'talisman_sprite';
      else if (zone.id === 'thunder_pool') kind = r < 0.35 ? 'thunder_imp' : (r < 0.72 ? 'sword_wisp' : 'talisman_sprite');
      else kind = r < 0.45 ? 'talisman_sprite' : (r < 0.8 ? 'pill_ember' : 'sword_wisp');
    } else if (elapsed < 220) {
      if (zone.id === 'thunder_pool') kind = r < 0.58 ? 'thunder_imp' : 'sword_wisp';
      else if (zone.id === 'lava_sanctum') kind = r < 0.48 ? 'pill_ember' : (r < 0.82 ? 'thunder_imp' : 'sword_wisp');
      else if (zone.id === 'ice_lake') kind = r < 0.55 ? 'sword_wisp' : (r < 0.82 ? 'thunder_imp' : 'talisman_sprite');
      else kind = r < 0.28 ? 'talisman_sprite' : (r < 0.56 ? 'pill_ember' : (r < 0.84 ? 'sword_wisp' : 'thunder_imp'));
    } else {
      if (zone.id === 'thunder_pool') kind = r < 0.62 ? 'thunder_imp' : 'sword_wisp';
      else if (zone.id === 'lava_sanctum') kind = r < 0.34 ? 'pill_ember' : (r < 0.66 ? 'thunder_imp' : 'sword_wisp');
      else kind = r < 0.16 ? 'pill_ember' : (r < 0.50 ? 'sword_wisp' : 'thunder_imp');
    }

    var def = MOB_DEFS[kind];
    // 越打越难打：小怪血量、伤害、移速随时间非线性攀升
    var scale = 1 + elapsed / 170 + Math.pow(elapsed / 260, 2.15);
    var dmgScale = 1 + elapsed / 260 + Math.pow(elapsed / 380, 1.7);
    var spdScale = 1 + Math.min(0.42, elapsed / 950);
    enemies.push({
      id: nextId++,
      kind: kind,
      isBoss: false,
      x: x, y: y,
      hp: Math.round(def.hp * scale),
      maxHp: Math.round(def.hp * scale),
      speed: def.speed * spdScale * (0.94 + Math.random() * 0.14),
      radius: def.radius,
      dmg: Math.round(def.dmg * dmgScale),
      exp: def.exp,
      score: def.score,
      hitFlash: 0,
      slowTimer: 0,
      burnTimer: 0
    });
  }

  function spawnMiniBoss(cfg, player, callbacks) {
    var ang = Math.random() * Math.PI * 2;
    var x = Math.max(240, Math.min(CFG.WORLD.width - 240, player.x + Math.cos(ang) * 480));
    var y = Math.max(240, Math.min(CFG.WORLD.height - 240, player.y + Math.sin(ang) * 480));
    enemies.push({
      id: nextId++,
      kind: cfg.id,
      name: cfg.name,
      tag: cfg.tag,
      isBoss: true,
      x: x, y: y,
      hp: cfg.hp, maxHp: cfg.hp,
      speed: cfg.speed, radius: cfg.radius,
      dmg: cfg.dmg || 26, exp: cfg.exp, score: cfg.score,
      hitFlash: 0, slowTimer: 0, burnTimer: 0,
      aiTimer: 1.9, chargeTimer: 0, chargeVx: 0, chargeVy: 0, orbitAngle: 0
    });
    if (vfx()) vfx().spawnRealmBurst(x, y, '#f43f5e');
    if (callbacks && callbacks.onBanner) {
      callbacks.onBanner(cfg.tag, cfg.name + ' 降临！', cfg.sub);
    }
  }

  function wakeFinalBoss(player, callbacks, byTimer) {
    if (!finalBossRef || !finalBossRef.dormant) return;
    finalBossRef.dormant = false;
    if (byTimer) {
      var d = Math.hypot(finalBossRef.x - player.x, finalBossRef.y - player.y);
      if (d > 720) {
        var a = Math.random() * Math.PI * 2;
        finalBossRef.x = Math.max(280, Math.min(CFG.WORLD.width - 280, player.x + Math.cos(a) * 460));
        finalBossRef.y = Math.max(280, Math.min(CFG.WORLD.height - 280, player.y + Math.sin(a) * 460));
      }
    }
    if (vfx()) vfx().spawnRealmBurst(finalBossRef.x, finalBossRef.y, '#38bdf8');
    if (callbacks && callbacks.onBanner) {
      callbacks.onBanner('终极道尊苏醒', '青莲奶蛙剑尊 现身！', '击破半血将引动九霄雷劫金身！');
    }
    if (callbacks && callbacks.onBossRoar) callbacks.onBossRoar();
  }

  function spawnHiddenBoss(x, y, callbacks) {
    var hb = CFG.HIDDEN_BOSS;
    trueEndingUnlocked = true;
    clearEnemyBulletsInRadius(x, y, 600);
    hiddenBossRef = {
      id: nextId++,
      kind: hb.id,
      name: hb.name,
      tag: hb.tag,
      isBoss: true,
      isFinalBoss: true,
      isHiddenBoss: true,
      dormant: false,
      phase: 3,
      entering: true,
      enterTimer: 3.4,
      enterMax: 3.4,
      enterBoltIdx: 0,
      chaosTier: 1,
      chaosSkillCycle: 0,
      ultTriggered: false,
      ultActive: false,
      ultTimer: 0,
      ultMax: 4.5,
      ultSafeX: x,
      ultSafeY: y,
      ultSafeR: 58,
      x: x, y: y,
      hp: hb.hp, maxHp: hb.hp,
      speed: hb.speed, radius: hb.radius,
      dmg: hb.dmg || 48, exp: 2500, score: hb.score,
      hitFlash: 0, slowTimer: 0, burnTimer: 0,
      aiTimer: 1.4, orbitAngle: 0
    };
    enemies.push(hiddenBossRef);
    if (vfx()) {
      vfx().spawnRealmBurst(x, y, '#fde047');
      vfx().spawnRing(x, y, 280, '#a855f7', 4.5, 0.7);
    }
    if (callbacks && callbacks.onBanner) {
      callbacks.onBanner('鸿蒙初开 · 真结局降临', '鸿蒙奶道祖 · 混沌真身 降世！', '太极裂空、八卦定宇——单形态越打越强，切防残血终极禁术！');
    }
    if (callbacks && callbacks.onHiddenBoss) callbacks.onHiddenBoss(hiddenBossRef);
  }

  // -------------------- 伤害处理与死亡掉落 --------------------
  function damageEnemy(enemy, dmg, isCrit, opts, callbacks) {
    if (!enemy || enemy.hp <= 0 || enemy.dormant) return 0;
    callbacks = callbacks || activeCallbacks;

    // 若攻击了和平游荡的中立灵兽，激怒它进入战斗
    if (enemy.isNeutral && !enemy.provoked) {
      enemy.provoked = true;
      if (callbacks && callbacks.onBanner) {
        callbacks.onBanner('灵兽苏醒', '惊动了 ' + enemy.name + '！', '击败它可永久夺得专属上古仙宝！');
      }
    }

    // 渡劫变身或道祖出场演出期间霸体无敌
    if (enemy.transforming || enemy.entering) return 0;

    // 玄武镇海巨龟自带 20% 护甲减伤（缩壳反震期间 70% 高额减伤）；鸿蒙寂灭劫咏唱期间 75% 减伤
    var armorMult = enemy.kind === 'boss_xuanwu' ? (enemy.shellGuardTimer > 0 ? 0.30 : 0.80) : (enemy.ultActive ? 0.25 : 1.0);
    var amount = Math.max(1, Math.round(dmg * armorMult));
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;

    if (opts && opts.burn && opts.burn > 0) {
      enemy.burnTimer = Math.max(enemy.burnTimer || 0, opts.burn);
    }
    if (opts && opts.knockForce && opts.knockForce > 0) {
      var kl = Math.hypot(opts.knockX || 0, opts.knockY || 0) || 1;
      enemy.x += (opts.knockX / kl) * opts.knockForce * 0.12;
      enemy.y += (opts.knockY / kl) * opts.knockForce * 0.12;
    }

    spawnFloatingText(
      enemy.x,
      enemy.y - enemy.radius * 0.6,
      isCrit ? (amount + '!') : amount,
      (opts && opts.color) || (isCrit ? '#fde047' : '#f8fafc'),
      isCrit ? 1.24 : 0.96
    );

    // 终极 Boss 50% 血触发 2.6 秒四幕「渡劫化帝」丝滑变身演出
    if (enemy.kind === 'boss_naiwa_immortal' && enemy.phase === 1 && !enemy.transforming && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.hp = Math.max(1, Math.round(enemy.maxHp * 0.5));
      enemy.transforming = true;
      enemy.transformTimer = 2.6;
      enemy.transformMax = 2.6;
      enemy.transformBoltIdx = 0;
      enemy.transformBurstDone = false;
      enemy.name = CFG.FINAL_BOSS.namePhase2;
      enemy.tag = '渡劫化帝';
      if (vfx()) vfx().spawnRing(enemy.x, enemy.y, 165, '#c084fc', 3.5, 0.55);
      if (callbacks && callbacks.onPhase2) callbacks.onPhase2(enemy);
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      kills++;
      score += enemy.score || 20;
      if (vfx()) vfx().spawnExplosion(enemy.x, enemy.y, enemy.isBoss ? 150 : 48, enemy.isBoss ? '#fbbf24' : '#38bdf8', enemy.isBoss ? 26 : 8);

      if (enemy.isNeutral && enemy.relicId) {
        bossKills++;
        for (var ng = 0; ng < 6; ng++) {
          var nga = (ng / 6) * Math.PI * 2;
          spawnGem(enemy.x + Math.cos(nga) * 34, enemy.y + Math.sin(nga) * 34, Math.round(enemy.exp / 6), '#fbbf24');
        }
        if (callbacks && callbacks.onRelicDropped) callbacks.onRelicDropped(enemy.relicId, enemy);
      } else if (enemy.isBoss) {
        bossKills++;
        for (var g = 0; g < 6; g++) {
          var ga = (g / 6) * Math.PI * 2;
          spawnGem(enemy.x + Math.cos(ga) * 34, enemy.y + Math.sin(ga) * 34, Math.round((enemy.exp || 300) / 6), '#fbbf24');
        }
        if (enemy.isHiddenBoss) {
          if (callbacks && callbacks.onVictory) callbacks.onVictory(true); // 真结局鸿蒙弑神通关！
        } else if (enemy.kind === 'boss_naiwa_immortal') {
          var rCnt = activeSkillsApi ? activeSkillsApi.getRelicCount() : 0;
          if (rCnt >= CFG.HIDDEN_BOSS.minRelicsRequired) {
            // 触发隐藏真结局 Boss：鸿蒙奶道祖！
            spawnHiddenBoss(enemy.x, enemy.y, callbacks);
          } else if (callbacks && callbacks.onVictory) {
            callbacks.onVictory(false); // 常规飞升通关
          }
        } else if (callbacks && callbacks.onBossKilled) {
          callbacks.onBossKilled(enemy);
        }
      } else {
        spawnGem(enemy.x, enemy.y, enemy.exp || 16);
      }
    }
    return amount;
  }

  // -------------------- 8 大妖王 + 5 中立灵兽 + 双终极 Boss 技能 AI --------------------
  function updateBossAI(e, dt, time, player, callbacks) {
    e.aiTimer -= dt;
    e.orbitAngle = (e.orbitAngle || 0) + dt * (e.kind === 'boss_sword_puppet' ? 2.6 : 1.9);

    if (e.kind === 'boss_sword_puppet') {
      var orbR = (e.orbitExpandTimer && e.orbitExpandTimer > 0) ? 148 : 98;
      for (var s = 0; s < 4; s++) {
        var sa = e.orbitAngle + (s / 4) * Math.PI * 2;
        var sx = e.x + Math.cos(sa) * orbR;
        var sy = e.y + Math.sin(sa) * orbR;
        if (Math.hypot(player.x - sx, player.y - sy) < player.radius + 16) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(28, '寒霜剑傀飞剑');
        }
      }
    }

    if (e.aiTimer > 0) return;
    var angToP = Math.atan2(player.y - e.y, player.x - e.x);

    if (e.isNeutral) {
      var nCycle = (e.skillCycle || 0);
      if (e.kind === 'neutral_bell') {
        // ① 青铜镇妖钟灵（双技能）：混沌震魂钟波 / 镇妖巨钟压顶
        e.skillCycle = (nCycle + 1) % 2;
        e.aiTimer = 2.85;
        if (nCycle % 2 === 0) {
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 165, '#d97706', 4.5, 0.48);
            vfx().spawnRing(e.x, e.y, 125, '#facc15', 3.5, 0.40);
            vfx().spawnRing(e.x, e.y, 85, '#fef08a', 2.6, 0.32);
          }
          for (var nb = 0; nb < 6; nb++) {
            var nba = angToP + (nb / 6) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(nba) * 24, y: e.y + Math.sin(nba) * 24, vx: Math.cos(nba) * 265, vy: Math.sin(nba) * 265, r: 10.5, dmg: 22, life: 2.6, color: '#facc15', kind: 'bell_wave' });
          }
        } else {
          telegraphs.push({ x: player.x, y: player.y, radius: 92, timer: 0.88, maxTimer: 0.88, dmg: 28, color: '#f59e0b', label: '镇妖巨钟压顶', vfxKind: 'bell_slam' });
        }
      } else if (e.kind === 'neutral_ginseng') {
        // ② 千年人参果仙（双技能）：翠叶飞镖回旋舞 / 灵根藤蔓愈生阵
        e.skillCycle = (nCycle + 1) % 2;
        e.aiTimer = 2.85;
        if (nCycle % 2 === 0) {
          if (vfx()) vfx().spawnRing(e.x, e.y, 122, '#4ade80', 3.5, 0.40);
          for (var ng = 0; ng < 6; ng++) {
            var nga = angToP + (ng / 6) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(nga) * 20, y: e.y + Math.sin(nga) * 20, vx: Math.cos(nga) * 270, vy: Math.sin(nga) * 270, r: 9.5, dmg: 20, life: 2.8, color: '#4ade80', kind: 'ginseng_leaf', spin: ng, boomerangTimer: 0.72 });
          }
        } else {
          var healAmt = Math.min(e.maxHp - e.hp, 180);
          if (healAmt > 0) {
            e.hp += healAmt;
            spawnFloatingText(e.x, e.y - e.radius - 10, '+' + Math.round(healAmt) + ' 长生愈生', '#4ade80', 1.0);
          }
          if (vfx()) vfx().spawnRing(e.x, e.y, 110, '#6ee7b7', 3.5, 0.45);
          for (var gt = 0; gt < 3; gt++) {
            var gta = (gt / 3) * Math.PI * 2 + time;
            var gtd = gt === 0 ? 0 : 96;
            telegraphs.push({ x: player.x + Math.cos(gta) * gtd, y: player.y + Math.sin(gta) * gtd, radius: 60, timer: 0.86, maxTimer: 0.86, dmg: 24, color: '#22c55e', label: '灵根荆棘阵', vfxKind: 'ginseng_thorn' });
          }
        }
      } else if (e.kind === 'neutral_toad') {
        // ③ 聚宝金蟾尊者（双技能）：满堂金雨铜钱阵 / 聚宝吸金吐息
        e.skillCycle = (nCycle + 1) % 2;
        e.aiTimer = 2.85;
        if (nCycle % 2 === 0) {
          if (vfx()) vfx().spawnExplosion(e.x, e.y, 58, '#f59e0b', 12);
          for (var nt = -3.5; nt <= 3.5; nt += 1) {
            var nta = angToP + nt * 0.16;
            enemyBullets.push({ x: e.x + Math.cos(nta) * 22, y: e.y + Math.sin(nta) * 22, vx: Math.cos(nta) * 265, vy: Math.sin(nta) * 265, r: 10, dmg: 22, life: 2.6, color: '#facc15', kind: 'gold_coin', spin: nt * 1.2 });
          }
          for (var ti2 = 0; ti2 < 3; ti2++) {
            var tia = Math.random() * Math.PI * 2;
            var tid = ti2 === 0 ? 0 : (82 + Math.random() * 55);
            telegraphs.push({ x: player.x + Math.cos(tia) * tid, y: player.y + Math.sin(tia) * tid, radius: 58, timer: 0.88, maxTimer: 0.88, dmg: 26, color: '#facc15', label: '天降金元宝', vfxKind: 'toad_ingot' });
          }
        } else {
          if (vfx()) vfx().spawnRing(e.x, e.y, 160, '#fde047', 4.0, 0.45);
          lineTelegraphs.push({
            x1: e.x, y1: e.y,
            x2: e.x + Math.cos(angToP) * 360,
            y2: e.y + Math.sin(angToP) * 360,
            width: 34,
            timer: 0.76,
            maxTimer: 0.76,
            dmg: 30,
            color: '#facc15',
            kind: 'toad_beam',
            label: '聚宝赤金光柱'
          });
        }
      } else if (e.kind === 'neutral_yinyang') {
        // ④ 太极阴阳双鱼（双技能）：两仪交错双螺旋 / 阴阳颠倒八卦爆
        e.skillCycle = (nCycle + 1) % 2;
        e.aiTimer = 2.75;
        if (nCycle % 2 === 0) {
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 134, '#38bdf8', 3.6, 0.42);
            vfx().spawnRing(e.x, e.y, 94, '#facc15', 2.8, 0.34);
          }
          for (var ny = 0; ny < 10; ny++) {
            var nya = angToP + (ny / 10) * Math.PI * 2;
            var isYang = ny % 2 === 0;
            var spdY = isYang ? 295 : 220;
            enemyBullets.push({ x: e.x + Math.cos(nya) * 24, y: e.y + Math.sin(nya) * 24, vx: Math.cos(nya) * spdY, vy: Math.sin(nya) * spdY, r: 10, dmg: 24, life: 2.8, color: isYang ? '#f8fafc' : '#0f172a', kind: 'yinyang_orb', isYang: isYang, curveRate: isYang ? 0 : 0.95 });
          }
        } else {
          telegraphs.push({ x: player.x, y: player.y, radius: 102, timer: 0.86, maxTimer: 0.86, dmg: 32, color: '#38bdf8', label: '阴阳颠倒八卦爆', vfxKind: 'yinyang_invert' });
        }
      } else if (e.kind === 'neutral_monkey') {
        // ⑤ 镇山石猴大圣 ★ 压轴（三技能）：如意金箍棒横扫 / 筋斗云残影三连突 / 半血法天象地定海神针
        var allowPillar = e.hp < e.maxHp * 0.58;
        var mCycle = nCycle % (allowPillar ? 3 : 2);
        e.skillCycle = mCycle + 1;
        e.aiTimer = 2.35;
        if (mCycle === 0) {
          if (vfx()) {
            vfx().spawnCudgelSweep(e.x, e.y, angToP, 145);
            vfx().spawnRing(e.x, e.y, 150, '#ef4444', 3.8, 0.40);
          }
          for (var nm = -2; nm <= 2; nm++) {
            var nma = angToP + nm * 0.22;
            enemyBullets.push({ x: e.x + Math.cos(nma) * 28, y: e.y + Math.sin(nma) * 28, vx: Math.cos(nma) * 315, vy: Math.sin(nma) * 315, r: 13, dmg: 26, life: 2.5, color: '#facc15', kind: 'monkey_staff_wave' });
          }
        } else if (mCycle === 1) {
          // 筋斗云残影突刺预警
          lineTelegraphs.push({
            x1: e.x, y1: e.y,
            x2: e.x + Math.cos(angToP) * 340,
            y2: e.y + Math.sin(angToP) * 340,
            width: 38,
            timer: 0.60,
            maxTimer: 0.60,
            dmg: 30,
            color: '#facc15',
            kind: 'monkey_dash',
            ownerId: e.id,
            ang: angToP,
            label: '筋斗云残影突'
          });
        } else {
          // 法天象地·定海神针（砸地爆发三圈烈焰震波 + 12 道金箍棒气刃）
          telegraphs.push({ x: player.x, y: player.y, radius: 132, timer: 0.88, maxTimer: 0.88, dmg: 36, color: '#ef4444', label: '法天象地·定海神针', vfxKind: 'monkey_pillar', burstMonkey: true });
        }
      } else {
        e.aiTimer = 3.0;
        for (var ni = -1; ni <= 1; ni++) {
          var na0 = angToP + ni * 0.28;
          enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(na0) * 250, vy: Math.sin(na0) * 250, r: 9, dmg: 20, life: 2.5, color: '#fde047', kind: 'orb' });
        }
      }
      return;
    }

    if (e.kind === 'boss_lion') {
      // ① 镇魔金狮护法（双技能轮换）：狮子吼·佛音震天波 / 金刚镇魔跃扑
      var lCycle = (e.skillCycle || 0) % 2;
      e.skillCycle = lCycle + 1;
      e.aiTimer = 2.95;
      if (lCycle === 0) {
        if (vfx()) {
          vfx().spawnRing(e.x, e.y, 150, '#fbbf24', 4.5, 0.42);
          vfx().spawnExplosion(e.x, e.y, 60, '#fde047', 10);
        }
        for (var ls = 0; ls < 3; ls++) {
          var lSpd = 248 + ls * 58;
          enemyBullets.push({
            x: e.x + Math.cos(angToP) * (24 + ls * 12),
            y: e.y + Math.sin(angToP) * (24 + ls * 12),
            vx: Math.cos(angToP) * lSpd,
            vy: Math.sin(angToP) * lSpd,
            r: 18 + ls * 5,
            dmg: 22,
            life: 2.3,
            color: '#fbbf24',
            kind: 'lion_sonic_arc',
            tier: ls
          });
        }
      } else {
        telegraphs.push({ x: player.x, y: player.y, radius: 74, timer: 0.72, maxTimer: 0.72, dmg: 26, color: '#fbbf24', label: '金刚镇魔跃扑', vfxKind: 'lion_pounce' });
        e.chargeTimer = 0.62;
        e.chargeVx = Math.cos(angToP) * 380;
        e.chargeVy = Math.sin(angToP) * 380;
        for (var lc = -1; lc <= 1; lc++) {
          var lca = angToP + lc * 0.24;
          enemyBullets.push({ x: e.x + Math.cos(lca) * 28, y: e.y + Math.sin(lca) * 28, vx: Math.cos(lca) * 310, vy: Math.sin(lca) * 310, r: 12, dmg: 20, life: 2.5, color: '#fbbf24', kind: 'lion_wave' });
        }
      }
    } else if (e.kind === 'boss_cauldron') {
      // ② 炼丹青铜鼎魔（双技能轮换）：九转丹火陨星（留灼烧池） / 开炉炼傀·熔浆喷涌
      var cCycle = (e.skillCycle || 0) % 2;
      e.skillCycle = cCycle + 1;
      e.aiTimer = 3.25;
      if (cCycle === 0) {
        if (vfx()) {
          vfx().spawnRing(e.x, e.y, 128, '#f97316', 4, 0.42);
          vfx().spawnExplosion(e.x, e.y, 64, '#fb923c', 12);
        }
        for (var m = 0; m < 3; m++) {
          var ma = Math.random() * Math.PI * 2;
          var md = m === 0 ? 0 : (82 + Math.random() * 88);
          telegraphs.push({ x: player.x + Math.cos(ma) * md, y: player.y + Math.sin(ma) * md, radius: 68, timer: 0.96, maxTimer: 0.96, dmg: 28, color: '#f97316', label: '九转丹火陨星', vfxKind: 'alchemy_meteor', spawnPool: 'alchemy_pool' });
        }
      } else {
        if (vfx()) vfx().spawnExplosion(e.x, e.y, 72, '#ea580c', 14);
        for (var lv = 0; lv < 8; lv++) {
          var lva = (lv / 8) * Math.PI * 2 + time;
          enemyBullets.push({ x: e.x + Math.cos(lva) * 26, y: e.y + Math.sin(lva) * 26, vx: Math.cos(lva) * 255, vy: Math.sin(lva) * 255, r: 10.5, dmg: 22, life: 2.8, color: '#fb923c', kind: 'lava_orb' });
        }
        if (enemies.length < 104) {
          for (var c = 0; c < 2; c++) {
            var ca = Math.random() * Math.PI * 2;
            enemies.push({ id: nextId++, kind: 'pill_ember', isBoss: false, x: e.x + Math.cos(ca) * 56, y: e.y + Math.sin(ca) * 56, hp: 140, maxHp: 140, speed: 138, radius: 18, dmg: 18, exp: 16, score: 20, hitFlash: 0, slowTimer: 0, burnTimer: 0 });
          }
        }
      }
    } else if (e.kind === 'boss_nine_fox') {
      // ③ 九尾妖狐仙姬（双技能轮换）：四灯青焰鬼火链（折线追击） / 九尾幻魅莲心阵（缩瓣+桃花圈）
      var fCycle = (e.skillCycle || 0) % 2;
      e.skillCycle = fCycle + 1;
      e.aiTimer = 2.75;
      if (fCycle === 0) {
        if (vfx()) vfx().spawnRing(e.x, e.y, 130, '#2dd4bf', 3.5, 0.40);
        for (var fx = -1.5; fx <= 1.5; fx += 1) {
          var fa = angToP + fx * 0.28;
          enemyBullets.push({ x: e.x + Math.cos(fa) * 28, y: e.y + Math.sin(fa) * 28, vx: Math.cos(fa) * 265, vy: Math.sin(fa) * 265, r: 10.5, dmg: 26, life: 3.1, color: '#2dd4bf', kind: 'fox_fire', phase: fx * 1.1, turnTimer: 0.65 });
        }
      } else {
        hazardZones.push({ x: player.x, y: player.y, radius: 78, life: 3.4, maxLife: 3.4, tick: 0.4, dmg: 15, kind: 'fox_charm_pool', color: '#f472b6' });
        if (vfx()) vfx().spawnRing(player.x, player.y, 120, '#f472b6', 3.2, 0.42);
        for (var fp = 0; fp < 9; fp++) {
          var fpa = (fp / 9) * Math.PI * 2 + time;
          var sx = player.x + Math.cos(fpa) * 225;
          var sy = player.y + Math.sin(fpa) * 225;
          enemyBullets.push({ x: sx, y: sy, vx: -Math.cos(fpa) * 205, vy: -Math.sin(fpa) * 205, r: 9.5, dmg: 24, life: 2.2, color: '#f9a8d4', kind: 'fox_petal' });
        }
      }
    } else if (e.kind === 'boss_jiangshi') {
      // ④ 镇尸符箓道长（三技能轮换）：八方镇魂黄符雨 / 敕令定身尸雷阵 / 阴兵借道锁魂链
      var jCycle = (e.skillCycle || 0) % 3;
      e.skillCycle = jCycle + 1;
      e.aiTimer = 2.60;
      if (jCycle === 0) {
        if (vfx()) vfx().spawnRing(e.x, e.y, 136, '#10b981', 3.5, 0.42);
        for (var j = 0; j < 8; j++) {
          var ja = angToP + (j / 8) * Math.PI * 2;
          enemyBullets.push({ x: e.x + Math.cos(ja) * 24, y: e.y + Math.sin(ja) * 24, vx: Math.cos(ja) * 258, vy: Math.sin(ja) * 258, r: 10, dmg: 26, life: 3.0, color: '#fef08a', kind: 'talisman', spin: j * 0.8 });
        }
      } else if (jCycle === 1) {
        for (var jd = 0; jd < 2; jd++) {
          var jda = Math.random() * Math.PI * 2;
          var jdd = jd === 0 ? 0 : 108;
          telegraphs.push({ x: player.x + Math.cos(jda) * jdd, y: player.y + Math.sin(jda) * jdd, radius: 66, timer: 0.88, maxTimer: 0.88, dmg: 34, color: '#34d399', label: '敕令定身尸雷', vfxKind: 'jiangshi_decree' });
        }
      } else {
        for (var jc = -1; jc <= 1; jc++) {
          var jca = angToP + jc * 0.25;
          enemyBullets.push({ x: e.x + Math.cos(jca) * 26, y: e.y + Math.sin(jca) * 26, vx: Math.cos(jca) * 335, vy: Math.sin(jca) * 335, r: 11, dmg: 28, life: 2.6, color: '#34d399', kind: 'soul_chain', ox: e.x, oy: e.y });
        }
      }
    } else if (e.kind === 'boss_pipa_demon') {
      // ⑤ 墨玉琵琶魔姬（三技能轮换）：十面埋伏月牙音刃 / 裂帛双生音波环 / 魔音断魂五弦阵
      var pCycle = (e.skillCycle || 0) % 3;
      e.skillCycle = pCycle + 1;
      e.aiTimer = 2.50;
      if (pCycle === 0) {
        if (vfx()) vfx().spawnRing(e.x, e.y, 150, '#c084fc', 4.0, 0.40);
        for (var p = -2; p <= 2; p++) {
          var pa = angToP + p * 0.19;
          enemyBullets.push({ x: e.x + Math.cos(pa) * 26, y: e.y + Math.sin(pa) * 26, vx: Math.cos(pa) * 330, vy: Math.sin(pa) * 330, r: 11.5, dmg: 28, life: 2.7, color: '#fde047', kind: 'crescent_note' });
        }
      } else if (pCycle === 1) {
        if (vfx()) {
          vfx().spawnRing(e.x, e.y, 195, '#fde047', 4.5, 0.46);
          vfx().spawnRing(e.x, e.y, 125, '#c084fc', 3.5, 0.36);
        }
        telegraphs.push({ x: e.x, y: e.y, radius: 165, timer: 0.80, maxTimer: 0.80, dmg: 36, color: '#c084fc', label: '裂帛音波环', vfxKind: 'pipa_ring' });
        for (var pn = 0; pn < 8; pn++) {
          var pna = (pn / 8) * Math.PI * 2 + time;
          enemyBullets.push({ x: e.x + Math.cos(pna) * 26, y: e.y + Math.sin(pna) * 26, vx: Math.cos(pna) * 245, vy: Math.sin(pna) * 245, r: 9.5, dmg: 26, life: 2.6, color: '#fde047', kind: 'crescent_note' });
        }
      } else {
        var baseAng = angToP + (Math.random() - 0.5) * 0.5;
        var perpX = -Math.sin(baseAng);
        var perpY = Math.cos(baseAng);
        for (var ps = -2; ps <= 2; ps++) {
          var cxL = player.x + perpX * ps * 66;
          var cyL = player.y + perpY * ps * 66;
          lineTelegraphs.push({
            x1: cxL - Math.cos(baseAng) * 320,
            y1: cyL - Math.sin(baseAng) * 320,
            x2: cxL + Math.cos(baseAng) * 320,
            y2: cyL + Math.sin(baseAng) * 320,
            width: 16,
            timer: 0.82,
            maxTimer: 0.82,
            dmg: 36,
            color: '#c084fc',
            kind: 'pipa_string',
            label: '魔音断魂五弦阵'
          });
        }
      }
    } else if (e.kind === 'boss_xuanwu') {
      // ⑥ 玄武镇海巨龟（三技能轮换）：六角镇海潮 / 腾蛇毒水连吐 / 缩壳玄甲反震
      var xCycle = (e.skillCycle || 0) % 3;
      e.skillCycle = xCycle + 1;
      e.aiTimer = 2.95;
      if (xCycle === 0) {
        if (vfx()) {
          vfx().spawnRing(e.x, e.y, 170, '#38bdf8', 4.5, 0.48);
          vfx().spawnRing(e.x, e.y, 118, '#10b981', 3.0, 0.36);
        }
        telegraphs.push({ x: e.x, y: e.y, radius: 165, timer: 0.88, maxTimer: 0.88, dmg: 38, color: '#38bdf8', label: '玄武镇海六角潮', vfxKind: 'xuanwu_tide' });
        for (var xw = 0; xw < 10; xw++) {
          var xa = (xw / 10) * Math.PI * 2 + time;
          enemyBullets.push({ x: e.x + Math.cos(xa) * 30, y: e.y + Math.sin(xa) * 30, vx: Math.cos(xa) * 248, vy: Math.sin(xa) * 248, r: 10.5, dmg: 30, life: 2.9, color: '#34d399', kind: 'water_orb', phase: xw * 0.9 });
        }
      } else if (xCycle === 1) {
        for (var vx = -1; vx <= 1; vx++) {
          var vxa = angToP + vx * 0.32;
          var distV = 110 + Math.abs(vx) * 35;
          telegraphs.push({ x: player.x + Math.cos(vxa) * distV * 0.45, y: player.y + Math.sin(vxa) * distV * 0.45, radius: 64, timer: 0.85, maxTimer: 0.85, dmg: 32, color: '#4ade80', label: '腾蛇毒水', vfxKind: 'venom_spit', spawnPool: 'venom_pool' });
        }
      } else {
        e.shellGuardTimer = 1.5;
        if (vfx()) vfx().spawnRing(e.x, e.y, 105, '#bae6fd', 4.2, 0.48);
        spawnFloatingText(e.x, e.y - e.radius - 14, '🛡️ 缩壳玄甲（70%减伤）', '#7dd3fc', 1.05);
      }
    } else if (e.kind === 'boss_sword_puppet') {
      // ⑦ 寒霜剑傀长老（三技能轮换）：四极冰剑大阵 / 霜天万剑陨落 / 极寒瞬影拔剑斩
      var sCycle = (e.skillCycle || 0) % 3;
      e.skillCycle = sCycle + 1;
      e.aiTimer = 2.40;
      if (sCycle === 0) {
        e.orbitExpandTimer = 1.8;
        if (vfx()) vfx().spawnRing(e.x, e.y, 150, '#67e8f9', 4.0, 0.38);
        for (var k = 0; k < 8; k++) {
          var ka = angToP + (k / 8) * Math.PI * 2;
          enemyBullets.push({ x: e.x + Math.cos(ka) * 28, y: e.y + Math.sin(ka) * 28, vx: Math.cos(ka) * 350, vy: Math.sin(ka) * 350, r: 9.5, dmg: 32, life: 2.5, color: '#38bdf8', kind: 'sword' });
        }
      } else if (sCycle === 1) {
        for (var fs = 0; fs < 4; fs++) {
          var fsa = angToP + (fs - 1.5) * 0.48;
          var fsd = fs === 0 ? 0 : 102;
          telegraphs.push({ x: player.x + Math.cos(fsa) * fsd, y: player.y + Math.sin(fsa) * fsd, radius: 66, timer: 0.86, maxTimer: 0.86, dmg: 38, color: '#38bdf8', label: '霜天万剑陨落', vfxKind: 'frost_sword_rain' });
        }
      } else {
        lineTelegraphs.push({
          x1: e.x, y1: e.y,
          x2: e.x + Math.cos(angToP) * 340,
          y2: e.y + Math.sin(angToP) * 340,
          width: 34,
          timer: 0.70,
          maxTimer: 0.70,
          dmg: 42,
          color: '#38bdf8',
          kind: 'frost_iaido',
          ownerId: e.id,
          ang: angToP,
          label: '极寒瞬影拔剑斩'
        });
      }
    } else if (e.kind === 'boss_vermilion_bird') {
      // ⑧ 焚天朱雀炎灵（三技能轮换）：焚天炽羽扇舞（二段加速） / 离火流星俯冲（留炎墙） / 半血涅槃日冕爆
      var allowCorona = e.hp < e.maxHp * 0.58;
      var vCycle = (e.skillCycle || 0) % (allowCorona ? 3 : 2);
      e.skillCycle = vCycle + 1;
      e.aiTimer = 2.40;
      if (vCycle === 0) {
        if (vfx()) vfx().spawnRing(e.x, e.y, 156, '#f97316', 4.2, 0.40);
        for (var vb = -4; vb <= 4; vb++) {
          var va = angToP + vb * 0.16;
          enemyBullets.push({ x: e.x + Math.cos(va) * 28, y: e.y + Math.sin(va) * 28, vx: Math.cos(va) * 275, vy: Math.sin(va) * 275, r: 11, dmg: 34, life: 2.8, color: '#f97316', kind: 'flame_feather', pauseTimer: 0.50 });
        }
      } else if (vCycle === 1) {
        lineTelegraphs.push({
          x1: e.x, y1: e.y,
          x2: e.x + Math.cos(angToP) * 370,
          y2: e.y + Math.sin(angToP) * 370,
          width: 44,
          timer: 0.64,
          maxTimer: 0.64,
          dmg: 42,
          color: '#f97316',
          kind: 'vermilion_dive',
          ownerId: e.id,
          ang: angToP,
          label: '离火流星俯冲'
        });
      } else {
        if (vfx()) {
          vfx().spawnRing(e.x, e.y, 210, '#ef4444', 5.0, 0.50);
          vfx().spawnRing(e.x, e.y, 150, '#f97316', 4.0, 0.42);
          vfx().spawnRing(e.x, e.y, 96, '#fde047', 3.2, 0.34);
          vfx().spawnExplosion(e.x, e.y, 110, '#fde047', 22);
        }
        telegraphs.push({ x: e.x, y: e.y, radius: 175, timer: 0.82, maxTimer: 0.82, dmg: 46, color: '#ef4444', label: '涅槃凤鸣日冕爆', vfxKind: 'vermilion_corona' });
        for (var vc = 0; vc < 12; vc++) {
          var vca = (vc / 12) * Math.PI * 2 + time;
          enemyBullets.push({ x: e.x + Math.cos(vca) * 32, y: e.y + Math.sin(vca) * 32, vx: Math.cos(vca) * 310, vy: Math.sin(vca) * 310, r: 11.5, dmg: 35, life: 2.7, color: '#fb923c', kind: 'lava_orb' });
        }
      }
    } else if (e.kind === 'boss_naiwa_immortal') {
      if (e.phase === 1) {
        // 双形态 Boss 一阶段「青莲奶蛙剑尊」（4 技能轮换）
        var f1Cycle = (e.skillCycle || 0) % 4;
        e.skillCycle = f1Cycle + 1;
        e.aiTimer = 2.25;
        if (f1Cycle === 0) {
          // 【一】九剑青莲扇轮：12 柄螺旋青金莲华飞剑
          if (vfx()) vfx().spawnRing(e.x, e.y, 132, '#5eead4', 3.5, 0.38);
          for (var n = 0; n < 12; n++) {
            var na = e.orbitAngle + (n / 12) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(na) * 28, y: e.y + Math.sin(na) * 28, vx: Math.cos(na) * 295, vy: Math.sin(na) * 295, r: 10.5, dmg: 34, life: 3.2, color: '#5eead4', kind: 'lotus_sword' });
          }
        } else if (f1Cycle === 1) {
          // 【二】青莲剑阵·天剑降世：玩家路径铺开 3 座六瓣碧玉莲华剑阵
          if (vfx()) vfx().spawnRing(e.x, e.y, 118, '#34d399', 3.2, 0.36);
          for (var ls1 = 0; ls1 < 3; ls1++) {
            var lsa = angToP + (ls1 - 1) * 0.65;
            var lsd = ls1 === 0 ? 0 : 118;
            telegraphs.push({ x: player.x + Math.cos(lsa) * lsd, y: player.y + Math.sin(lsa) * lsd, radius: 82, timer: 0.92, maxTimer: 0.92, dmg: 40, color: '#2dd4bf', label: '青莲剑阵·天剑降世', vfxKind: 'lotus_seal' });
          }
        } else if (f1Cycle === 2) {
          // 【三】碧玉莲台震荡波：双层碧玉气浪 + 八方青莲剑气莲瓣
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 185, '#34d399', 4.5, 0.46);
            vfx().spawnRing(e.x, e.y, 125, '#fde047', 3.4, 0.36);
          }
          telegraphs.push({ x: e.x, y: e.y, radius: 170, timer: 0.78, maxTimer: 0.78, dmg: 40, color: '#34d399', label: '碧玉莲台震荡波', vfxKind: 'lotus_shockwave' });
          for (var lp1 = 0; lp1 < 8; lp1++) {
            var lpa = (lp1 / 8) * Math.PI * 2 + time;
            enemyBullets.push({ x: e.x + Math.cos(lpa) * 30, y: e.y + Math.sin(lpa) * 30, vx: Math.cos(lpa) * 260, vy: Math.sin(lpa) * 260, r: 11, dmg: 32, life: 2.9, color: '#6ee7b7', kind: 'lotus_petal_qi' });
          }
        } else {
          // 【四】御剑穿云十字斩：以玩家为交点拉出两道青金「×」字剑光贯斩
          var cx1 = player.x;
          var cy1 = player.y;
          var crossAngs = [Math.PI * 0.25, -Math.PI * 0.25];
          for (var cr = 0; cr < crossAngs.length; cr++) {
            var caX = crossAngs[cr];
            lineTelegraphs.push({
              x1: cx1 - Math.cos(caX) * 340,
              y1: cy1 - Math.sin(caX) * 340,
              x2: cx1 + Math.cos(caX) * 340,
              y2: cy1 + Math.sin(caX) * 340,
              width: 26,
              timer: 0.80,
              maxTimer: 0.80,
              dmg: 42,
              color: '#5eead4',
              kind: 'lotus_cross',
              label: '御剑穿云十字斩'
            });
          }
        }
      } else {
        // 双形态 Boss 二阶段「九霄雷劫金身奶帝」（4 招全面强化 + 1 招独有灭顶技 = 5 技能轮换）
        var f2Cycle = (e.skillCycle || 0) % 5;
        e.skillCycle = f2Cycle + 1;
        e.aiTimer = 1.85;
        if (f2Cycle === 0) {
          // 【一·强化】雷帝九剑齐射：14 柄紫金雷帝仙剑分两波交错高速齐射
          if (vfx()) vfx().spawnRing(e.x, e.y, 155, '#c084fc', 4.0, 0.38);
          for (var g2 = 0; g2 < 7; g2++) {
            var ga2 = angToP + (g2 / 7) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(ga2) * 34, y: e.y + Math.sin(ga2) * 34, vx: Math.cos(ga2) * 350, vy: Math.sin(ga2) * 350, r: 11.5, dmg: 42, life: 3.0, color: '#facc15', kind: 'emperor_sword', phase: g2 * 0.7 });
          }
          e.pendingVolley = { timer: 0.35, count: 7, offset: Math.PI / 7, baseAng: angToP };
        } else if (f2Cycle === 1) {
          // 【二·强化】九霄天雷劫狱：5 座八角紫金雷狱法印，落地炸出四向雷球
          if (vfx()) vfx().spawnRing(e.x, e.y, 148, '#fde047', 3.6, 0.38);
          for (var t = 0; t < 5; t++) {
            var ta = (t / 5) * Math.PI * 2 + time;
            var td = t === 0 ? 0 : 132;
            telegraphs.push({ x: player.x + Math.cos(ta) * td, y: player.y + Math.sin(ta) * td, radius: 78, timer: 0.86, maxTimer: 0.86, dmg: 48, color: '#c084fc', label: '九霄天雷劫狱', vfxKind: 'thunder_tribulation', burstThunder: true });
          }
        } else if (f2Cycle === 2) {
          // 【三·强化】紫霄雷莲双环爆：双层紫金雷环 + 3 处地面持续雷浆电域
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 205, '#c084fc', 5.0, 0.48);
            vfx().spawnRing(e.x, e.y, 138, '#fde047', 4.0, 0.40);
          }
          telegraphs.push({ x: e.x, y: e.y, radius: 195, timer: 0.80, maxTimer: 0.80, dmg: 50, color: '#c084fc', label: '紫霄雷莲双环爆', vfxKind: 'thunder_lotus_ring' });
          for (var tp2 = 0; tp2 < 3; tp2++) {
            var tpa = angToP + (tp2 - 1) * 0.85;
            var tpd = tp2 === 0 ? 0 : 124;
            hazardZones.push({ x: player.x + Math.cos(tpa) * tpd, y: player.y + Math.sin(tpa) * tpd, radius: 68, life: 3.6, maxLife: 3.6, tick: 0.42, dmg: 20, kind: 'thunder_pool', color: '#c084fc' });
          }
        } else if (f2Cycle === 3) {
          // 【四·强化】天雷米字断空斩：4 道紫金「米」字四线雷霆激光，0.78s 后齐贯
          var cx2 = player.x;
          var cy2 = player.y;
          for (var ast = 0; ast < 4; ast++) {
            var aa = ast * (Math.PI * 0.25);
            lineTelegraphs.push({
              x1: cx2 - Math.cos(aa) * 360,
              y1: cy2 - Math.sin(aa) * 360,
              x2: cx2 + Math.cos(aa) * 360,
              y2: cy2 + Math.sin(aa) * 360,
              width: 26,
              timer: 0.78,
              maxTimer: 0.78,
              dmg: 50,
              color: '#c084fc',
              kind: 'emperor_asterisk',
              label: '天雷米字断空斩'
            });
          }
        } else {
          // 【五·二阶段独有】九霄雷轮碾世 ★：背后双层雷法金轮脱体化作 3 枚巨型旋转紫金雷轮碾压追击
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 175, '#fde047', 4.5, 0.45);
            vfx().spawnExplosion(e.x, e.y, 95, '#c084fc', 18);
          }
          spawnFloatingText(e.x, e.y - e.radius - 16, '⚡ 九霄雷轮碾世！', '#fde047', 1.18);
          for (var wh = -1; wh <= 1; wh++) {
            var wa = angToP + wh * 0.58;
            enemyBullets.push({
              x: e.x + Math.cos(wa) * 42,
              y: e.y + Math.sin(wa) * 42,
              vx: Math.cos(wa) * 215,
              vy: Math.sin(wa) * 215,
              r: 26,
              dmg: 46,
              life: 5.0,
              color: '#c084fc',
              kind: 'thunder_wheel',
              spin: wh * 1.4,
              steerRate: 1.65
            });
          }
        }
      }
    } else if (e.kind === 'boss_chaos_naiwa') {
      // 隐藏真结局 Boss「鸿蒙奶道祖」：紧扣太极星海 × 八卦金碑 × 珍珠仙莲三大标志轮换，随档位越打越强
      var ct = e.chaosTier || 1;
      var cycle = (e.chaosSkillCycle || 0) % 3;
      e.chaosSkillCycle = cycle + 1;
      var dmgScale = ct === 1 ? 1.0 : (ct === 2 ? 1.25 : 1.5);
      e.aiTimer = ct === 1 ? 2.05 : (ct === 2 ? 1.65 : 1.32);

      if (cycle === 0) {
        // 技能一：「太极阴阳星旋」——阴阳双鱼星弹螺旋齐发
        var orbCount = ct === 1 ? 10 : (ct === 2 ? 14 : 18);
        var orbSpd = ct === 1 ? 300 : (ct === 2 ? 340 : 385);
        for (var oi = 0; oi < orbCount; oi++) {
          var oa = e.orbitAngle * 1.4 + (oi / orbCount) * Math.PI * 2;
          var isYin = oi % 2 === 0;
          enemyBullets.push({
            x: e.x + Math.cos(oa) * 44,
            y: e.y + Math.sin(oa) * 44,
            vx: Math.cos(oa) * orbSpd,
            vy: Math.sin(oa) * orbSpd,
            r: 12,
            dmg: Math.round(38 * dmgScale),
            life: 3.4,
            color: isYin ? '#818cf8' : '#fef08a',
            kind: 'chaos_taiji_orb',
            isYin: isYin,
            spin: oi * 0.8
          });
        }
        if (vfx()) vfx().spawnRing(e.x, e.y, 170, '#fde047', 3.2, 0.42);
      } else if (cycle === 1) {
        // 技能二：「八卦镇天雷碑」——定向飞射八卦金碑 + 脚下八卦乾坤雷阵
        var tabCnt = ct === 1 ? 4 : (ct === 2 ? 6 : 8);
        var tabSpd = ct === 1 ? 320 : (ct === 2 ? 360 : 405);
        for (var tb = 0; tb < tabCnt; tb++) {
          var spread = (tb - (tabCnt - 1) * 0.5) * 0.22;
          var ta2 = angToP + spread;
          enemyBullets.push({
            x: e.x + Math.cos(ta2) * 52,
            y: e.y + Math.sin(ta2) * 52,
            vx: Math.cos(ta2) * tabSpd,
            vy: Math.sin(ta2) * tabSpd,
            r: 13,
            dmg: Math.round(42 * dmgScale),
            life: 3.2,
            color: '#facc15',
            kind: 'chaos_bagua_tablet',
            trigramIdx: tb % 8,
            spin: tb * 1.1
          });
        }
        var sealCnt = ct === 1 ? 3 : (ct === 2 ? 4 : 6);
        for (var hs = 0; hs < sealCnt; hs++) {
          var hsa = (hs / sealCnt) * Math.PI * 2 + time * 1.1;
          var hsd = hs === 0 ? 0 : (138 + (hs % 2) * 32);
          telegraphs.push({
            x: player.x + Math.cos(hsa) * hsd,
            y: player.y + Math.sin(hsa) * hsd,
            radius: 78,
            timer: ct === 3 ? 0.80 : 0.92,
            maxTimer: ct === 3 ? 0.80 : 0.92,
            dmg: Math.round(46 * dmgScale),
            color: '#fde047',
            label: '八卦乾坤雷阵',
            vfxKind: 'chaos_bagua_seal'
          });
        }
      } else {
        // 技能三：「星海莲华劫界」——珍珠琉璃莲瓣星刃齐绽 + 鸿蒙星陨太极坍缩阵
        var petCnt = ct === 1 ? 12 : (ct === 2 ? 16 : 20);
        var petSpd = ct === 1 ? 290 : (ct === 2 ? 330 : 375);
        for (var pi = 0; pi < petCnt; pi++) {
          var pa = angToP + (pi / petCnt) * Math.PI * 2;
          enemyBullets.push({
            x: e.x + Math.cos(pa) * 48,
            y: e.y + Math.sin(pa) * 48,
            vx: Math.cos(pa) * petSpd,
            vy: Math.sin(pa) * petSpd,
            r: 11,
            dmg: Math.round(36 * dmgScale),
            life: 3.3,
            color: '#e0e7ff',
            kind: 'chaos_lotus_petal',
            phase: pi * 0.6
          });
        }
        var riftCnt = ct === 1 ? 3 : (ct === 2 ? 4 : 5);
        for (var ri = 0; ri < riftCnt; ri++) {
          var ra = (ri / riftCnt) * Math.PI * 2 + time * 0.9;
          var rd = ri === 0 ? 18 : 155;
          telegraphs.push({
            x: player.x + Math.cos(ra) * rd,
            y: player.y + Math.sin(ra) * rd,
            radius: 86,
            timer: ct === 3 ? 0.84 : 0.98,
            maxTimer: ct === 3 ? 0.84 : 0.98,
            dmg: Math.round(48 * dmgScale),
            color: '#c084fc',
            label: '鸿蒙星陨坍缩',
            vfxKind: 'chaos_nebula_collapse'
          });
        }
      }
    }
  }

  // -------------------- 主更新 --------------------
  function update(dt, time, elapsed, player, worldApi, skillsApi, callbacks) {
    if (callbacks) activeCallbacks = callbacks;
    if (skillsApi) activeSkillsApi = skillsApi;
    if (magnetAllTimer > 0) magnetAllTimer -= dt;

    // 1. 定时刷怪（适配 7200×7200 大地图：前期不空场、后期高密度压迫）
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      var activeMobs = 0;
      for (var mi = 0; mi < enemies.length; mi++) {
        if (!enemies[mi].isBoss && enemies[mi].hp > 0) activeMobs++;
      }
      var batch = elapsed < 45 ? 2 : (elapsed < 135 ? 3 : (elapsed < 240 ? 4 : (elapsed < 345 ? 5 : 6)));
      if (elapsed >= 30 && activeMobs < 18) batch += 1;
      for (var b = 0; b < batch; b++) spawnMobAround(player, elapsed, worldApi);
      spawnTimer = Math.max(0.50, 1.62 - elapsed * 0.0027);
    }

    // 2. 定时在玩家周边刷新 3 档仙侠宝箱（大地图满上限时自动回收超远未开宝箱）
    chestTimer -= dt;
    if (chestTimer <= 0) {
      chestTimer = 22;
      if (chests.length >= 8) {
        var farIdx = -1, farDist = 2400;
        for (var fci = 0; fci < chests.length; fci++) {
          var fcd = Math.hypot(chests[fci].x - player.x, chests[fci].y - player.y);
          if (fcd > farDist) { farDist = fcd; farIdx = fci; }
        }
        if (farIdx >= 0) chests.splice(farIdx, 1);
      }
      var tier = elapsed < 130 ? 'bronze_box' : (elapsed < 270 ? 'jade_box' : 'gold_box');
      var ca = Math.random() * Math.PI * 2;
      var cd = 480 + Math.random() * 520;
      spawnChestAt(tier, player.x + Math.cos(ca) * cd, player.y + Math.sin(ca) * cd);
    }

    // 3. 8 大妖王小 Boss 时间轴
    if (bossTimelineIdx < CFG.BOSS_TIMELINE.length && elapsed >= CFG.BOSS_TIMELINE[bossTimelineIdx].time) {
      spawnMiniBoss(CFG.BOSS_TIMELINE[bossTimelineIdx], player, callbacks);
      bossTimelineIdx++;
    }

    // 4. 终极 Boss 惊醒检测
    if (finalBossRef && finalBossRef.dormant && finalBossRef.hp > 0) {
      var distToFb = Math.hypot(player.x - finalBossRef.x, player.y - finalBossRef.y);
      if (distToFb <= CFG.FINAL_BOSS.wakeRadius) {
        wakeFinalBoss(player, callbacks, false);
      } else if (elapsed >= CFG.FINAL_BOSS.time) {
        wakeFinalBoss(player, callbacks, true);
      }
    }

    // 5. 更新所有敌人
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (e.hp <= 0) {
        enemies.splice(i, 1);
        continue;
      }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick = (e.burnTick || 0) - dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.5;
          damageEnemy(e, 15, false, { color: '#fb923c' }, callbacks);
          if (e.hp <= 0) { enemies.splice(i, 1); continue; }
        }
      }

      if (e.dormant) continue;

      // 终极 Boss 2.6 秒四幕「渡劫化帝」变身状态机（含体型平滑由 62 成长至 72 + 雷柱劈落 + 清弹爆震）
      if (e.transforming) {
        e.transformTimer -= dt;
        var tp = 1 - Math.max(0, e.transformTimer / (e.transformMax || 2.6));
        // 第二幕：0.65s / 0.95s / 1.25s 三道天劫神雷贯顶
        if (tp >= 0.25 && e.transformBoltIdx < 3) {
          var nextBoltP = 0.25 + e.transformBoltIdx * 0.11;
          if (tp >= nextBoltP) {
            e.transformBoltIdx++;
            if (vfx()) {
              var bxOff = (e.transformBoltIdx === 2 ? 0 : (e.transformBoltIdx === 1 ? -26 : 26));
              vfx().spawnLightningBolt(e.x + bxOff, e.y - 340, e.x + bxOff * 0.2, e.y - 10, e.transformBoltIdx === 2 ? '#fde047' : '#c084fc', e.transformBoltIdx === 2 ? 6.5 : 4.5);
              vfx().spawnRing(e.x, e.y, 130 + e.transformBoltIdx * 24, '#fde047', 3.0, 0.35);
            }
          }
        }
        // 第三幕：1.45s 破茧爆震清场 + 体型平滑放大（62 -> 72）
        if (tp >= 0.56) {
          var growP = Math.min(1, (tp - 0.56) / 0.28);
          e.radius = CFG.FINAL_BOSS.radius + 10 * growP; // 62 -> 72px，二阶段体型更大更具帝皇压迫感
          if (!e.transformBurstDone) {
            e.transformBurstDone = true;
            clearEnemyBulletsInRadius(e.x, e.y, 460);
            if (vfx()) {
              vfx().spawnRealmBurst(e.x, e.y, '#c084fc');
              vfx().spawnExplosion(e.x, e.y, 260, '#fde047', 30);
            }
          }
        }
        if (e.transformTimer <= 0) {
          e.transforming = false;
          e.phase = 2;
          e.radius = CFG.FINAL_BOSS.radius + 10; // 72px
          e.name = CFG.FINAL_BOSS.namePhase2;
          e.tag = '雷劫二阶段';
          e.speed = CFG.FINAL_BOSS.speed * 1.28;
          e.dmg = CFG.FINAL_BOSS.dmgPhase2 || 54;
          e.skillCycle = 0;
          e.aiTimer = 0.95;
        }
        continue;
      }

      // 隐藏真结局 Boss「鸿蒙奶道祖」3.4s 三幕出场动画状态机
      if (e.kind === 'boss_chaos_naiwa' && e.entering) {
        e.enterTimer -= dt;
        var ep = 1 - Math.max(0, e.enterTimer / (e.enterMax || 3.4));
        // 第二幕（0.35–0.70）：8 块八卦金碑落位逐一劈下金白引雷
        if (ep >= 0.34 && e.enterBoltIdx < 8) {
          var nextEnterBolt = 0.34 + e.enterBoltIdx * 0.045;
          if (ep >= nextEnterBolt) {
            var bAng = -Math.PI * 0.5 + (e.enterBoltIdx / 8) * Math.PI * 2;
            var bx = e.x + Math.cos(bAng) * (e.radius * 1.76);
            var by = e.y + Math.sin(bAng) * (e.radius * 1.76);
            e.enterBoltIdx++;
            if (vfx()) {
              vfx().spawnLightningBolt(bx, by - 320, bx, by, '#fde047', 4.2);
              vfx().spawnRing(bx, by, 44, '#fde047', 2.4, 0.3);
            }
          }
        }
        if (e.enterTimer <= 0) {
          e.entering = false;
          clearEnemyBulletsInRadius(e.x, e.y, 560);
          if (vfx()) {
            vfx().spawnRealmBurst(e.x, e.y, '#fde047');
            vfx().spawnExplosion(e.x, e.y, 320, '#a855f7', 32);
          }
          if (callbacks && callbacks.onBossRoar) callbacks.onBossRoar();
        }
        continue;
      }

      // 隐藏真结局 Boss「鸿蒙奶道祖」单形态四档越打越强 & 终极禁术「鸿蒙寂灭劫」
      if (e.kind === 'boss_chaos_naiwa') {
        var hpRatio = e.hp / Math.max(1, e.maxHp);
        var nextTier = hpRatio <= 0.40 ? 3 : (hpRatio <= 0.70 ? 2 : 1);
        if (nextTier > (e.chaosTier || 1)) {
          e.chaosTier = nextTier;
          e.speed = CFG.HIDDEN_BOSS.speed * (nextTier === 2 ? 1.25 : 1.45);
          e.dmg = (CFG.HIDDEN_BOSS.dmg || 48) + (nextTier - 1) * 10;
          e.tag = nextTier === 2 ? '二档·裂界递增' : '三档·极盛寂灭';
          if (vfx()) {
            vfx().spawnRealmBurst(e.x, e.y, nextTier === 2 ? '#fde047' : '#c084fc');
            vfx().spawnRing(e.x, e.y, 260, nextTier === 2 ? '#facc15' : '#ef4444', 4.2, 0.55);
          }
          if (callbacks && callbacks.onBanner) {
            callbacks.onBanner(
              nextTier === 2 ? '道威递增 · 裂界' : '道威极盛 · 寂灭',
              nextTier === 2 ? '鸿蒙奶道祖 · 卦纹赤金！' : '鸿蒙奶道祖 · 虚空瞳开！',
              nextTier === 2 ? '太极星海加速，移速与法术威能 +25%！' : '双环雷链交织，威能再涨，残血将启灭世禁术！'
            );
          }
        }

        // HP < 12% 触发全局唯一一次终极禁术「鸿蒙寂灭劫」（约 90% 致死率）
        if (hpRatio <= 0.12 && !e.ultTriggered) {
          e.ultTriggered = true;
          e.ultActive = true;
          e.ultTimer = e.ultMax || 4.5;
          e.ultPulseTick = 0.45;
          e.tag = '终极禁术·鸿蒙寂灭劫';
          clearEnemyBulletsInRadius(e.x, e.y, 900);
          var safeAng = Math.atan2(player.y - e.y, player.x - e.x) + (Math.random() < 0.5 ? 1.15 : -1.15);
          var safeDist = 230 + Math.random() * 55;
          e.ultSafeX = Math.max(CFG.WORLD.border + 90, Math.min(CFG.WORLD.width - CFG.WORLD.border - 90, e.x + Math.cos(safeAng) * safeDist));
          e.ultSafeY = Math.max(CFG.WORLD.border + 90, Math.min(CFG.WORLD.height - CFG.WORLD.border - 90, e.y + Math.sin(safeAng) * safeDist));
          e.ultSafeR = 58;
          if (vfx()) {
            vfx().spawnRealmBurst(e.x, e.y, '#ef4444');
            vfx().spawnRing(e.ultSafeX, e.ultSafeY, 96, '#34d399', 3.5, 0.7);
          }
          if (callbacks && callbacks.onBanner) {
            callbacks.onBanner('终极禁术 · 鸿蒙寂灭劫', '八方八卦锁天，4.5 秒后天地寂灭！', '速速遁入唯一绿色「太极阴鱼生门」，否则几乎必死！');
          }
          if (callbacks && callbacks.onBossRoar) callbacks.onBossRoar();
        }

        if (e.ultActive) {
          e.ultTimer -= dt;
          e.ultPulseTick = (e.ultPulseTick || 0) - dt;
          if (e.ultPulseTick <= 0) {
            e.ultPulseTick = 0.42;
            if (vfx()) {
              var raU = Math.random() * Math.PI * 2;
              vfx().spawnLightningBolt(e.x + Math.cos(raU) * 320, e.y + Math.sin(raU) * 320, e.x, e.y, '#c084fc', 4.0);
            }
          }
          if (e.ultTimer <= 0) {
            e.ultActive = false;
            e.tag = '三档·极盛寂灭';
            if (vfx()) {
              vfx().spawnRealmBurst(e.x, e.y, '#fde047');
              vfx().spawnExplosion(e.x, e.y, 620, '#a855f7', 48);
              vfx().spawnRing(e.x, e.y, 680, '#ef4444', 7.0, 0.75);
            }
            var dSafe = Math.hypot(player.x - e.ultSafeX, player.y - e.ultSafeY);
            if (dSafe <= (e.ultSafeR || 58) + player.radius * 0.55) {
              spawnFloatingText(player.x, player.y - 34, '✨ 遁入阴鱼生门 · 躲过寂灭道劫！', '#6ee7b7', 1.35);
              if (vfx()) vfx().spawnRing(e.ultSafeX, e.ultSafeY, 120, '#34d399', 4.0, 0.55);
            } else {
              // 非生门必中多段真实道劫（~90% 致死率）
              if (vfx()) {
                vfx().spawnLightningBolt(player.x - 18, player.y - 380, player.x, player.y, '#ef4444', 7.0);
                vfx().spawnLightningBolt(player.x + 18, player.y - 380, player.x, player.y, '#fde047', 6.0);
                vfx().spawnExplosion(player.x, player.y, 160, '#a855f7', 26);
              }
              var lethalDmg = Math.max(Math.round(player.maxHp * 0.94), Math.round(player.hp * 0.98));
              if (callbacks && callbacks.onPlayerDamage) {
                callbacks.onPlayerDamage(lethalDmg, '终极禁术·鸿蒙寂灭劫');
              }
            }
            e.aiTimer = 1.6;
          }
          continue;
        }
      }

      // 和平游荡的中立灵兽
      if (e.isNeutral && !e.provoked) {
        e.wanderAng += (Math.random() - 0.5) * dt * 1.4;
        e.x += Math.cos(e.wanderAng) * (e.speed * 0.45) * dt;
        e.y += Math.sin(e.wanderAng) * (e.speed * 0.45) * dt;
        if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > 220) {
          e.wanderAng = Math.atan2(e.homeY - e.y, e.homeX - e.x);
        }
        continue;
      }

      if (e.shellGuardTimer && e.shellGuardTimer > 0) {
        e.shellGuardTimer -= dt;
        if (e.shellGuardTimer <= 0) {
          if (vfx()) {
            vfx().spawnRing(e.x, e.y, 165, '#7dd3fc', 4.5, 0.45);
            vfx().spawnExplosion(e.x, e.y, 85, '#38bdf8', 16);
          }
          for (var xs = 0; xs < 12; xs++) {
            var xsa = (xs / 12) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(xsa) * 32, y: e.y + Math.sin(xsa) * 32, vx: Math.cos(xsa) * 325, vy: Math.sin(xsa) * 325, r: 10, dmg: 32, life: 2.6, color: '#bae6fd', kind: 'xuanwu_spike' });
          }
        }
      }
      if (e.orbitExpandTimer && e.orbitExpandTimer > 0) e.orbitExpandTimer -= dt;
      if (e.pendingVolley) {
        e.pendingVolley.timer -= dt;
        if (e.pendingVolley.timer <= 0) {
          var pv = e.pendingVolley;
          e.pendingVolley = null;
          if (vfx()) vfx().spawnRing(e.x, e.y, 138, '#fde047', 3.4, 0.34);
          for (var g2b = 0; g2b < pv.count; g2b++) {
            var ga2b = pv.baseAng + pv.offset + (g2b / pv.count) * Math.PI * 2;
            enemyBullets.push({ x: e.x + Math.cos(ga2b) * 34, y: e.y + Math.sin(ga2b) * 34, vx: Math.cos(ga2b) * 365, vy: Math.sin(ga2b) * 365, r: 11.5, dmg: 42, life: 3.0, color: '#facc15', kind: 'emperor_sword', phase: g2b * 0.9 });
          }
        }
      }

      if (e.isBoss) updateBossAI(e, dt, time, player, callbacks);

      if (e.chargeTimer && e.chargeTimer > 0) {
        e.chargeTimer -= dt;
        e.x += e.chargeVx * dt;
        e.y += e.chargeVy * dt;
        if (e.kind === 'boss_vermilion_bird' && vfx() && Math.random() < 0.7) {
          vfx().spawnTrail(e.x, e.y, '#f97316', 5.5);
        }
      } else {
        var dx = player.x - e.x;
        var dy = player.y - e.y;
        var dist = Math.hypot(dx, dy) || 1;
        // 大地图防掉队与防占满刷怪池：普通小怪超距(>1450px)自动重定位至玩家视野外围，Boss 超距(>1050px)提速追击
        if (!e.isBoss && dist > 1450) {
          var rp = pickSpawnPointAround(player, 580, 240);
          e.x = rp.x;
          e.y = rp.y;
        } else {
          var catchup = (e.isBoss && !e.isNeutral && dist > 1050) ? 1.45 : 1.0;
          var spd = e.speed * catchup * (e.slowTimer > 0 ? 0.55 : 1.0) * (e.shellGuardTimer > 0 ? 0.25 : 1.0);
          e.x += (dx / dist) * spd * dt;
          e.y += (dy / dist) * spd * dt;
        }
      }

      e.x = Math.max(CFG.WORLD.border + e.radius, Math.min(CFG.WORLD.width - CFG.WORLD.border - e.radius, e.x));
      e.y = Math.max(CFG.WORLD.border + e.radius, Math.min(CFG.WORLD.height - CFG.WORLD.border - e.radius, e.y));

      if (Math.hypot(player.x - e.x, player.y - e.y) < player.radius + e.radius * 0.85) {
        if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(e.dmg, e.name || '秘境妖魔');
      }
    }

    // 6. 清理已击碎的宝箱 & 更新拾取道具
    for (var ci = chests.length - 1; ci >= 0; ci--) {
      if (chests[ci].hitFlash > 0) chests[ci].hitFlash -= dt;
      if (chests[ci].hp <= 0) chests.splice(ci, 1);
    }
    for (var pki = pickups.length - 1; pki >= 0; pki--) {
      var pk = pickups[pki];
      if (Math.hypot(player.x - pk.x, player.y - pk.y) < player.radius + pk.radius + 10) {
        if (pk.kind === 'elixir') {
          var heal = Math.round(player.maxHp * 0.35);
          player.hp = Math.min(player.maxHp, player.hp + heal);
          spawnFloatingText(player.x, player.y - 26, '+' + heal + ' 气血', '#4ade80', 1.15);
          if (vfx()) vfx().spawnRing(player.x, player.y, 90, '#4ade80', 3, 0.4);
        } else if (pk.kind === 'magnet_talisman') {
          magnetAllTimer = 3.5;
          if (vfx()) vfx().spawnRing(player.x, player.y, 260, '#38bdf8', 4, 0.5);
          if (callbacks && callbacks.onBanner) callbacks.onBanner('乾坤吸灵符', '全图灵珠归元！', '秘境所有灵气经验珠飞速汇聚');
        } else if (pk.kind === 'thunder_talisman') {
          if (callbacks && callbacks.onBanner) callbacks.onBanner('九霄天雷符', '紫霄神雷清屏！', '召唤九霄天雷劈碎视野内群魔');
          if (callbacks && callbacks.onThunderClear) callbacks.onThunderClear();
          for (var eiT = enemies.length - 1; eiT >= 0; eiT--) {
            var eT = enemies[eiT];
            if (eT.hp <= 0 || eT.dormant || (eT.isNeutral && !eT.provoked)) continue;
            if (Math.hypot(eT.x - player.x, eT.y - player.y) < 760) {
              if (vfx()) vfx().spawnLightningBolt(eT.x, eT.y - 260, eT.x, eT.y, '#c084fc', 4);
              damageEnemy(eT, eT.isBoss ? 680 : 9999, true, { color: '#c084fc' }, callbacks);
            }
          }
        }
        pickups.splice(pki, 1);
      }
    }

    // 7. 敌人弹幕 & Boss 预警（含折线狐火、二段加速炎羽、地面持续池与线性激光）
    for (var bi = enemyBullets.length - 1; bi >= 0; bi--) {
      var eb = enemyBullets[bi];
      eb.life -= dt;
      if (eb.turnTimer && eb.turnTimer > 0) {
        eb.turnTimer -= dt;
        if (eb.turnTimer <= 0) {
          var tAng = Math.atan2(player.y - eb.y, player.x - eb.x);
          var tSpd = Math.hypot(eb.vx, eb.vy) * 1.18;
          eb.vx = Math.cos(tAng) * tSpd;
          eb.vy = Math.sin(tAng) * tSpd;
          if (vfx()) vfx().spawnRing(eb.x, eb.y, 22, '#2dd4bf', 2, 0.22);
        }
      }
      if (eb.pauseTimer && eb.pauseTimer > 0) {
        eb.pauseTimer -= dt;
        if (eb.pauseTimer <= 0 && !eb.boosted) {
          eb.boosted = true;
          eb.vx *= 1.48;
          eb.vy *= 1.48;
          if (vfx()) vfx().spawnTrail(eb.x, eb.y, '#fde047', 6);
        }
      }
      if (eb.boomerangTimer && eb.boomerangTimer > 0) {
        eb.boomerangTimer -= dt;
        if (eb.boomerangTimer <= 0) {
          eb.vx = -eb.vx * 1.1;
          eb.vy = -eb.vy * 1.1;
          if (vfx()) vfx().spawnRing(eb.x, eb.y, 18, '#4ade80', 1.8, 0.22);
        }
      }
      if (eb.curveRate) {
        var cCos = Math.cos(eb.curveRate * dt);
        var cSin = Math.sin(eb.curveRate * dt);
        var nvx = eb.vx * cCos - eb.vy * cSin;
        var nvy = eb.vx * cSin + eb.vy * cCos;
        eb.vx = nvx;
        eb.vy = nvy;
      }
      if (eb.steerRate) {
        var curAng = Math.atan2(eb.vy, eb.vx);
        var tgtAng = Math.atan2(player.y - eb.y, player.x - eb.x);
        var diffA = tgtAng - curAng;
        while (diffA > Math.PI) diffA -= Math.PI * 2;
        while (diffA < -Math.PI) diffA += Math.PI * 2;
        var maxTurn = eb.steerRate * dt;
        var newAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diffA));
        var spdS = Math.hypot(eb.vx, eb.vy);
        eb.vx = Math.cos(newAng) * spdS;
        eb.vy = Math.sin(newAng) * spdS;
      }
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (Math.hypot(player.x - eb.x, player.y - eb.y) < player.radius + eb.r) {
        if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(eb.dmg, eb.kind === 'thunder_wheel' ? '九霄雷轮碾世' : 'Boss 弹幕');
        enemyBullets.splice(bi, 1);
        continue;
      }
      if (eb.life <= 0) enemyBullets.splice(bi, 1);
    }

    for (var ti = telegraphs.length - 1; ti >= 0; ti--) {
      var tg = telegraphs[ti];
      tg.timer -= dt;
      if (tg.timer <= 0) {
        if (vfx()) {
          if (tg.color === '#c084fc' || tg.color === '#fde047' || tg.vfxKind === 'jiangshi_decree') {
            vfx().spawnLightningBolt(tg.x, tg.y - 320, tg.x, tg.y, tg.color, 5);
          }
          vfx().spawnExplosion(tg.x, tg.y, tg.radius, tg.color, 14);
        }
        if (tg.spawnPool) {
          hazardZones.push({ x: tg.x, y: tg.y, radius: tg.radius * 0.92, life: 3.4, maxLife: 3.4, tick: 0.45, dmg: 16, kind: tg.spawnPool, color: tg.color });
        }
        if (tg.burstThunder) {
          for (var tb2 = 0; tb2 < 4; tb2++) {
            var tba = (tb2 / 4) * Math.PI * 2 + Math.PI * 0.25;
            enemyBullets.push({ x: tg.x, y: tg.y, vx: Math.cos(tba) * 275, vy: Math.sin(tba) * 275, r: 9.5, dmg: 34, life: 2.2, color: '#c084fc', kind: 'thunder_mini_orb' });
          }
        }
        if (tg.burstMonkey) {
          if (vfx()) {
            vfx().spawnRing(tg.x, tg.y, 210, '#ef4444', 5.0, 0.50);
            vfx().spawnRing(tg.x, tg.y, 145, '#facc15', 4.0, 0.40);
          }
          for (var mb = 0; mb < 12; mb++) {
            var mba = (mb / 12) * Math.PI * 2;
            enemyBullets.push({ x: tg.x, y: tg.y, vx: Math.cos(mba) * 315, vy: Math.sin(mba) * 315, r: 12, dmg: 26, life: 2.5, color: '#facc15', kind: 'monkey_staff_wave' });
          }
        }
        if (Math.hypot(player.x - tg.x, player.y - tg.y) <= tg.radius + player.radius * 0.6) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(tg.dmg, tg.label);
        }
        telegraphs.splice(ti, 1);
      }
    }

    // 7.5 地面持续法阵更新
    for (var hi = hazardZones.length - 1; hi >= 0; hi--) {
      var hz = hazardZones[hi];
      hz.life -= dt;
      hz.tick -= dt;
      if (hz.tick <= 0) {
        hz.tick = 0.55;
        if (Math.hypot(player.x - hz.x, player.y - hz.y) <= hz.radius + player.radius * 0.4) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(hz.dmg, hz.kind === 'fox_charm_pool' ? '桃花魅惑阵' : (hz.kind === 'thunder_pool' ? '紫霄雷浆电域' : '妖王持续法阵'));
        }
      }
      if (hz.life <= 0) hazardZones.splice(hi, 1);
    }

    // 7.6 线性预警激光/俯冲结算
    for (var li = lineTelegraphs.length - 1; li >= 0; li--) {
      var lt = lineTelegraphs[li];
      lt.timer -= dt;
      if (lt.timer <= 0) {
        var ldx = lt.x2 - lt.x1;
        var ldy = lt.y2 - lt.y1;
        var lLen2 = ldx * ldx + ldy * ldy || 1;
        var tProj = Math.max(0, Math.min(1, ((player.x - lt.x1) * ldx + (player.y - lt.y1) * ldy) / lLen2));
        var cxP = lt.x1 + ldx * tProj;
        var cyP = lt.y1 + ldy * tProj;
        if (Math.hypot(player.x - cxP, player.y - cyP) <= lt.width * 0.55 + player.radius) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(lt.dmg, lt.label);
        }
        if (vfx()) {
          vfx().spawnLightningBolt(lt.x1, lt.y1, lt.x2, lt.y2, lt.color, lt.kind === 'pipa_string' ? 4.2 : 6.0);
        }
        if (lt.kind === 'frost_iaido') {
          var ownF = enemies.find(function (en) { return en.id === lt.ownerId; });
          if (ownF && ownF.hp > 0) {
            ownF.x = Math.max(CFG.WORLD.border + ownF.radius, Math.min(CFG.WORLD.width - CFG.WORLD.border - ownF.radius, lt.x2));
            ownF.y = Math.max(CFG.WORLD.border + ownF.radius, Math.min(CFG.WORLD.height - CFG.WORLD.border - ownF.radius, lt.y2));
            enemyBullets.push({ x: ownF.x, y: ownF.y, vx: Math.cos(lt.ang) * 380, vy: Math.sin(lt.ang) * 380, r: 26, dmg: 24, life: 1.5, color: '#38bdf8', kind: 'frost_crescent' });
          }
        } else if (lt.kind === 'vermilion_dive') {
          var ownV = enemies.find(function (en) { return en.id === lt.ownerId; });
          if (ownV && ownV.hp > 0) {
            ownV.x = Math.max(CFG.WORLD.border + ownV.radius, Math.min(CFG.WORLD.width - CFG.WORLD.border - ownV.radius, lt.x2));
            ownV.y = Math.max(CFG.WORLD.border + ownV.radius, Math.min(CFG.WORLD.height - CFG.WORLD.border - ownV.radius, lt.y2));
          }
          for (var fw = 1; fw <= 4; fw++) {
            var ft = fw / 5;
            hazardZones.push({ x: lt.x1 + ldx * ft, y: lt.y1 + ldy * ft, radius: 46, life: 3.0, maxLife: 3.0, tick: 0.45, dmg: 12, kind: 'fire_wall', color: '#f97316' });
          }
        } else if (lt.kind === 'monkey_dash') {
          var ownM = enemies.find(function (en) { return en.id === lt.ownerId; });
          if (ownM && ownM.hp > 0) {
            ownM.x = Math.max(CFG.WORLD.border + ownM.radius, Math.min(CFG.WORLD.width - CFG.WORLD.border - ownM.radius, lt.x2));
            ownM.y = Math.max(CFG.WORLD.border + ownM.radius, Math.min(CFG.WORLD.height - CFG.WORLD.border - ownM.radius, lt.y2));
            if (vfx()) vfx().spawnExplosion(ownM.x, ownM.y, 85, '#facc15', 14);
          }
        }
        lineTelegraphs.splice(li, 1);
      }
    }

    // 8. 灵气经验珠磁吸与拾取
    var stats = skillsApi.getStats();
    var pickR = magnetAllTimer > 0 ? 9999 : (CFG.PLAYER.pickupRadius * stats.pickupMult);
    for (var gi = gems.length - 1; gi >= 0; gi--) {
      var gm = gems[gi];
      var gdx = player.x - gm.x;
      var gdy = player.y - gm.y;
      var gd = Math.hypot(gdx, gdy);
      if (gd < pickR) {
        var pull = magnetAllTimer > 0 ? 780 : (390 + (pickR - gd) * 2.2);
        gm.x += (gdx / (gd || 1)) * pull * dt;
        gm.y += (gdy / (gd || 1)) * pull * dt;
      }
      if (gd < player.radius + gm.radius + 6) {
        var gainExp = Math.round(gm.val * stats.expMult);
        if (callbacks && callbacks.onExpGain) callbacks.onExpGain(gainExp);
        gems.splice(gi, 1);
      }
    }

    // 9. 飘字
    for (var fi = floatTexts.length - 1; fi >= 0; fi--) {
      var ft = floatTexts[fi];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) floatTexts.splice(fi, 1);
    }
  }

  // -------------------- 渲染 --------------------
  function render(ctx, time, camX, camY, viewW, viewH) {
    var pad = 140;

    // 1. Boss 预警圈（法阵符环 + 丹火流星 / 青莲剑阵 / 九霄雷劫）
    for (var ti = 0; ti < telegraphs.length; ti++) {
      var tg = telegraphs[ti];
      var p = 1 - Math.max(0, tg.timer / tg.maxTimer);
      ctx.save();
      ctx.translate(tg.x, tg.y);

      // 底层半透明警示域
      ctx.fillStyle = tg.vfxKind === 'alchemy_meteor'
        ? 'rgba(249, 115, 22, 0.16)'
        : (tg.vfxKind === 'xuanwu_tide'
          ? 'rgba(14, 165, 233, 0.15)'
          : (tg.vfxKind === 'lotus_seal'
            ? 'rgba(16, 185, 129, 0.16)'
            : (tg.vfxKind === 'thunder_tribulation' ? 'rgba(147, 51, 234, 0.18)' : 'rgba(239, 68, 68, 0.14)')));
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.fill();

      // 外圈双环与旋转虚线符环
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.rotate(time * (tg.vfxKind === 'xuanwu_tide' ? -1.4 : (tg.vfxKind === 'thunder_tribulation' ? -2.2 : 1.8)));
      ctx.setLineDash([9, 7]);
      ctx.strokeStyle = tg.vfxKind === 'alchemy_meteor'
        ? 'rgba(253, 224, 71, 0.72)'
        : (tg.vfxKind === 'xuanwu_tide'
          ? 'rgba(52, 211, 153, 0.78)'
          : (tg.vfxKind === 'lotus_seal'
            ? 'rgba(253, 224, 71, 0.78)'
            : (tg.vfxKind === 'thunder_tribulation' ? 'rgba(250, 204, 21, 0.86)' : 'rgba(255, 255, 255, 0.5)')));
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 玄武镇海波专属：旋转六角镇海玄阵纹
      if (tg.vfxKind === 'xuanwu_tide') {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (var xh = 0; xh < 6; xh++) {
          var xha = (xh / 6) * Math.PI * 2;
          var xhx = Math.cos(xha) * tg.radius * 0.62;
          var xhy = Math.sin(xha) * tg.radius * 0.62;
          if (xh === 0) ctx.moveTo(xhx, xhy);
          else ctx.lineTo(xhx, xhy);
        }
        ctx.closePath();
        ctx.stroke();
      } else if (tg.vfxKind === 'lotus_seal') {
        // 青莲奶蛙剑尊专属：旋转六瓣碧玉莲华阵纹
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.68)';
        ctx.lineWidth = 1.8;
        for (var lp = 0; lp < 6; lp++) {
          var la = (lp / 6) * Math.PI * 2;
          ctx.save();
          ctx.rotate(la);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(tg.radius * 0.22, -tg.radius * 0.36, 0, -tg.radius * 0.74);
          ctx.quadraticCurveTo(-tg.radius * 0.22, -tg.radius * 0.36, 0, 0);
          ctx.stroke();
          ctx.restore();
        }
      } else if (tg.vfxKind === 'thunder_tribulation') {
        // 九霄雷劫金身奶帝专属：八角紫金雷狱法印
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (var th = 0; th < 8; th++) {
          var tha = (th / 8) * Math.PI * 2;
          var thx = Math.cos(tha) * tg.radius * 0.68;
          var thy = Math.sin(tha) * tg.radius * 0.68;
          if (th === 0) ctx.moveTo(thx, thy);
          else ctx.lineTo(thx, thy);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-tg.radius * 0.56, 0);
        ctx.lineTo(tg.radius * 0.56, 0);
        ctx.moveTo(0, -tg.radius * 0.56);
        ctx.lineTo(0, tg.radius * 0.56);
        ctx.stroke();
      }
      ctx.restore();

      // 内圈蓄力扩散
      ctx.fillStyle = tg.vfxKind === 'alchemy_meteor'
        ? 'rgba(251, 146, 60, 0.34)'
        : (tg.vfxKind === 'xuanwu_tide'
          ? 'rgba(56, 189, 248, 0.28)'
          : (tg.vfxKind === 'lotus_seal'
            ? 'rgba(52, 211, 153, 0.30)'
            : (tg.vfxKind === 'thunder_tribulation' ? 'rgba(168, 85, 247, 0.34)' : 'rgba(248, 113, 113, 0.34)')));
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius * p, 0, Math.PI * 2);
      ctx.fill();
      if (tg.vfxKind === 'xuanwu_tide') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * p, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tg.vfxKind === 'lotus_seal') {
        ctx.strokeStyle = 'rgba(167, 243, 208, 0.90)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * p, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tg.vfxKind === 'thunder_tribulation') {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.92)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * p, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 炼丹青铜鼎魔专属：天降炽焰陨丹与尾焰
      if (tg.vfxKind === 'alchemy_meteor') {
        var dropY = -(1 - p) * 260;
        var dropX = (1 - p) * 48;
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.78)';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dropX + 18, dropY - 56);
        ctx.lineTo(dropX, dropY);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(dropX + 10, dropY - 34);
        ctx.lineTo(dropX, dropY);
        ctx.stroke();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
        ctx.beginPath();
        ctx.arc(dropX, dropY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(dropX, dropY, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(dropX - 2, dropY - 2, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (tg.vfxKind === 'lotus_seal') {
        // 青莲奶蛙剑尊专属：天降青莲巨剑影
        var sDropY = -(1 - p) * 240;
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.52)';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, sDropY - 64);
        ctx.lineTo(0, sDropY + 10);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.90)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, sDropY - 52);
        ctx.lineTo(0, sDropY + 12);
        ctx.stroke();
        ctx.fillStyle = '#6ee7b7';
        ctx.beginPath();
        ctx.moveTo(0, sDropY + 18);
        ctx.lineTo(-8, sDropY - 12);
        ctx.lineTo(0, sDropY - 24);
        ctx.lineTo(8, sDropY - 12);
        ctx.closePath();
        ctx.fill();
      } else if (tg.vfxKind === 'thunder_tribulation') {
        // 九霄雷劫金身奶帝专属：天穹引雷柱预览光束
        var beamAlpha = 0.22 + p * 0.65;
        ctx.strokeStyle = 'rgba(168, 85, 247, ' + (beamAlpha * 0.65) + ')';
        ctx.lineWidth = 6 + p * 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -280);
        ctx.lineTo(Math.sin(time * 36 + tg.x) * 8, -140);
        ctx.lineTo(Math.cos(time * 42 + tg.y) * 6, -55);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + beamAlpha + ')';
        ctx.lineWidth = 2 + p * 4;
        ctx.beginPath();
        ctx.moveTo(0, -280);
        ctx.lineTo(Math.sin(time * 36 + tg.x) * 8, -140);
        ctx.lineTo(Math.cos(time * 42 + tg.y) * 6, -55);
        ctx.lineTo(0, 0);
        ctx.stroke();
      } else if (tg.vfxKind === 'chaos_bagua_seal') {
        // 鸿蒙奶道祖专属：八卦乾坤雷阵（旋转八角金纹 + 天降八卦金碑影）
        ctx.save();
        ctx.rotate(-time * 2.1);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        for (var cb = 0; cb < 8; cb++) {
          var cba = (cb / 8) * Math.PI * 2;
          var cbx = Math.cos(cba) * tg.radius * 0.72;
          var cby = Math.sin(cba) * tg.radius * 0.72;
          if (cb === 0) ctx.moveTo(cbx, cby);
          else ctx.lineTo(cbx, cby);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        var bDropY = -(1 - p) * 240;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.fillRect(-14, bDropY - 22, 28, 36);
        ctx.fillStyle = '#d4a24c';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-10, bDropY - 18, 20, 28);
        ctx.strokeRect(-10, bDropY - 18, 20, 28);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(-6, bDropY - 12, 12, 2.5);
        ctx.fillRect(-6, bDropY - 5, 5, 2.5);
        ctx.fillRect(1, bDropY - 5, 5, 2.5);
        ctx.fillRect(-6, bDropY + 2, 12, 2.5);
      } else if (tg.vfxKind === 'chaos_nebula_collapse') {
        // 鸿蒙奶道祖专属：鸿蒙星陨坍缩（地面迷你太极星海旋涡）
        ctx.save();
        ctx.rotate(time * 3.4);
        var nr = tg.radius * (0.28 + p * 0.56);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.beginPath();
        ctx.arc(0, 0, nr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 243, 199, 0.75)';
        ctx.beginPath();
        ctx.arc(0, 0, nr * 0.92, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.90)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, nr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (tg.vfxKind === 'lion_pounce') {
        // 镇魔金狮护法：金刚镇魔跃扑八方金纹
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.lineWidth = 2.0;
        for (var lf = 0; lf < 8; lf++) {
          var lfa = (lf / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(lfa) * 12, Math.sin(lfa) * 12);
          ctx.lineTo(Math.cos(lfa) * tg.radius * p, Math.sin(lfa) * tg.radius * p);
          ctx.stroke();
        }
      } else if (tg.vfxKind === 'jiangshi_decree') {
        // 镇尸符箓道长：天降金色敕令符与幽绿尸雷预兆
        var dY = -(1 - p) * 200;
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2;
        ctx.fillRect(-10, dY - 18, 20, 36);
        ctx.strokeRect(-10, dY - 18, 20, 36);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, dY + 18);
        ctx.lineTo(0, 0);
        ctx.stroke();
      } else if (tg.vfxKind === 'frost_sword_rain') {
        // 寒霜剑傀长老：霜天万剑陨落冰蓝巨剑影
        var fY = -(1 - p) * 230;
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, fY + 20);
        ctx.lineTo(-9, fY - 12);
        ctx.lineTo(0, fY - 34);
        ctx.lineTo(9, fY - 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tg.vfxKind === 'vermilion_corona') {
        // 焚天朱雀炎灵：涅槃凤鸣微型赤日
        ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.28 + p * 0.55) + ')';
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * (0.25 + p * 0.65), 0, Math.PI * 2);
        ctx.fill();
      } else if (tg.vfxKind === 'bell_slam') {
        // 青铜镇妖钟灵：天降饕餮青铜巨钟影
        var bellY = -(1 - p) * 230;
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-16, bellY - 30);
        ctx.lineTo(-24, bellY + 12);
        ctx.lineTo(24, bellY + 12);
        ctx.lineTo(16, bellY - 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (tg.vfxKind === 'toad_ingot') {
        // 聚宝金蟾尊者：天降金元宝
        var ingY = -(1 - p) * 210;
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, ingY, 18, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, ingY - 4, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (tg.vfxKind === 'yinyang_invert') {
        // 太极阴阳双鱼：黑白太极两仪阵
        ctx.save();
        ctx.rotate(time * 2.8);
        var yr = tg.radius * 0.68;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, yr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.76)';
        ctx.beginPath();
        ctx.arc(0, 0, yr, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.restore();
      } else if (tg.vfxKind === 'monkey_pillar') {
        // 镇山石猴大圣：法天象地天降巨型金箍棒
        var stY = -(1 - p) * 280;
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.6;
        ctx.fillRect(-10, stY - 76, 20, 86);
        ctx.strokeRect(-10, stY - 76, 20, 86);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-12, stY - 76, 24, 14);
        ctx.fillRect(-12, stY - 4, 24, 14);
      } else if (tg.vfxKind === 'lotus_shockwave' || tg.vfxKind === 'thunder_lotus_ring') {
        // 双形态 Boss：碧玉莲台震荡波 / 紫霄雷莲双环爆（内外双层扩散环）
        var isThRing = tg.vfxKind === 'thunder_lotus_ring';
        ctx.strokeStyle = isThRing ? 'rgba(192, 132, 252, 0.88)' : 'rgba(52, 211, 153, 0.88)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * (0.35 + p * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.90)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, tg.radius * (0.18 + p * 0.48), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1.5 地面持续法阵（丹火池 / 桃花魅惑圈 / 腾蛇毒泽 / 离火炎墙 / 紫霄雷浆电域）
    for (var hi = 0; hi < hazardZones.length; hi++) {
      var hz = hazardZones[hi];
      var hAlpha = Math.min(1, hz.life / 0.65);
      ctx.save();
      ctx.translate(hz.x, hz.y);
      ctx.globalAlpha = hAlpha;
      var pulseH = 0.94 + Math.sin(time * 9 + hi) * 0.06;
      ctx.fillStyle = hz.kind === 'alchemy_pool' || hz.kind === 'fire_wall'
        ? 'rgba(249, 115, 22, 0.28)'
        : (hz.kind === 'fox_charm_pool'
          ? 'rgba(244, 114, 182, 0.24)'
          : (hz.kind === 'thunder_pool' ? 'rgba(147, 51, 234, 0.30)' : 'rgba(34, 197, 94, 0.26)'));
      ctx.beginPath();
      ctx.arc(0, 0, hz.radius * pulseH, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hz.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, hz.radius * pulseH, 0, Math.PI * 2);
      ctx.stroke();
      if (hz.kind === 'thunder_pool') {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (var za = 0; za < 3; za++) {
          var zAng = time * 5 + za * 2.1 + hi;
          ctx.moveTo(Math.cos(zAng) * hz.radius * 0.25, Math.sin(zAng) * hz.radius * 0.25);
          ctx.lineTo(Math.cos(zAng + 0.5) * hz.radius * 0.68, Math.sin(zAng + 0.5) * hz.radius * 0.68);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1.6 线性技能预警（琵琶五弦激光 / 寒霜瞬影红线 / 朱雀俯冲 / 剑尊十字斩 / 雷帝米字斩）
    for (var li = 0; li < lineTelegraphs.length; li++) {
      var lt = lineTelegraphs[li];
      var lp = 1 - Math.max(0, lt.timer / lt.maxTimer);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = (lt.kind === 'pipa_string' || lt.kind === 'emperor_asterisk')
        ? 'rgba(168, 85, 247, ' + (0.26 + lp * 0.56) + ')'
        : (lt.kind === 'lotus_cross'
          ? 'rgba(45, 212, 191, ' + (0.26 + lp * 0.56) + ')'
          : (lt.kind === 'frost_iaido' ? 'rgba(239, 68, 68, ' + (0.28 + lp * 0.55) + ')' : 'rgba(249, 115, 22, ' + (0.24 + lp * 0.52) + ')'));
      ctx.lineWidth = lt.width;
      ctx.beginPath();
      ctx.moveTo(lt.x1, lt.y1);
      ctx.lineTo(lt.x2, lt.y2);
      ctx.stroke();
      ctx.strokeStyle = (lt.kind === 'pipa_string' || lt.kind === 'emperor_asterisk')
        ? '#fde047'
        : (lt.kind === 'lotus_cross' ? '#fef08a' : (lt.kind === 'frost_iaido' ? '#bae6fd' : '#fef08a'));
      ctx.lineWidth = 2.4 + lp * 2.8;
      ctx.beginPath();
      ctx.moveTo(lt.x1, lt.y1);
      ctx.lineTo(lt.x2, lt.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 仙侠宝箱 & 掉落道具
    for (var ci = 0; ci < chests.length; ci++) {
      var ch = chests[ci];
      if (ch.x < camX - pad || ch.x > camX + viewW + pad || ch.y < camY - pad || ch.y > camY + viewH + pad) continue;
      Sprites.drawChest(ctx, ch, time);
    }
    for (var pki = 0; pki < pickups.length; pki++) {
      var pk = pickups[pki];
      if (pk.x < camX - pad || pk.x > camX + viewW + pad || pk.y < camY - pad || pk.y > camY + viewH + pad) continue;
      Sprites.drawPickup(ctx, pk, time);
    }

    // 3. 灵气经验珠（零 shadowBlur 双层晶辉）
    for (var gi = 0; gi < gems.length; gi++) {
      var gm = gems[gi];
      if (gm.x < camX - pad || gm.x > camX + viewW + pad || gm.y < camY - pad || gm.y > camY + viewH + pad) continue;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = gm.color;
      ctx.beginPath();
      ctx.moveTo(gm.x, gm.y - gm.radius * 1.48);
      ctx.lineTo(gm.x + gm.radius * 1.15, gm.y);
      ctx.lineTo(gm.x, gm.y + gm.radius * 1.48);
      ctx.lineTo(gm.x - gm.radius * 1.15, gm.y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = gm.color;
      ctx.beginPath();
      ctx.moveTo(gm.x, gm.y - gm.radius);
      ctx.lineTo(gm.x + gm.radius * 0.78, gm.y);
      ctx.lineTo(gm.x, gm.y + gm.radius);
      ctx.lineTo(gm.x - gm.radius * 0.78, gm.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.moveTo(gm.x, gm.y - gm.radius * 0.45);
      ctx.lineTo(gm.x + gm.radius * 0.34, gm.y);
      ctx.lineTo(gm.x, gm.y + gm.radius * 0.45);
      ctx.lineTo(gm.x - gm.radius * 0.34, gm.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. 敌人、中立灵兽与 Boss 本体
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.x < camX - pad || e.x > camX + viewW + pad || e.y < camY - pad || e.y > camY + viewH + pad) continue;

      Sprites.drawEnemy(ctx, e, time);

      if (e.kind === 'boss_sword_puppet' && !e.dormant) {
        var orbR = (e.orbitExpandTimer && e.orbitExpandTimer > 0) ? 148 : 98;
        for (var s = 0; s < 4; s++) {
          var sa = (e.orbitAngle || 0) + (s / 4) * Math.PI * 2;
          Sprites.drawFlyingSword(ctx, e.x + Math.cos(sa) * orbR, e.y + Math.sin(sa) * orbR, sa + Math.PI * 0.5, 0.96, { ice: true, time: time });
        }
      }

      if (e.dormant) {
        ctx.save();
        ctx.fillStyle = 'rgba(103, 232, 249, 0.94)';
        ctx.font = '700 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('青莲奶蛙剑尊（靠近或 07:00 苏醒）', e.x, e.y - e.radius - 18);
        ctx.restore();
      } else if (e.isNeutral && !e.provoked) {
        ctx.save();
        ctx.fillStyle = '#fef08a';
        ctx.font = '700 12px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✨ ' + e.name + '（击破掉上古仙宝）', e.x, e.y - e.radius - 14);
        ctx.restore();
      } else if (!e.isBoss && e.hp < e.maxHp) {
        var bw = 30;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 4);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw * (e.hp / e.maxHp), 4);
      }
    }

    // 5. 敌人弹幕（零 shadowBlur 高性能专属形态）
    for (var bi = 0; bi < enemyBullets.length; bi++) {
      var eb = enemyBullets[bi];
      ctx.save();
      ctx.translate(eb.x, eb.y);
      ctx.rotate(Math.atan2(eb.vy, eb.vx));
      if (eb.kind === 'sword') {
        Sprites.drawFlyingSword(ctx, 0, 0, 0, 0.72, { gold: eb.color === '#fbbf24' || eb.color === '#fde047', ice: eb.color === '#67e8f9' || eb.color === '#38bdf8', time: time });
      } else if (eb.kind === 'lotus_sword') {
        // 青莲奶蛙剑尊专属：青莲剑气拖尾 + 碧玉仙剑
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.42)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        Sprites.drawFlyingSword(ctx, 0, 0, 0, 0.82, { ice: true, gold: false, time: time });
      } else if (eb.kind === 'emperor_sword') {
        // 九霄雷劫金身奶帝专属：紫金雷弧尾迹 + 雷帝金剑
        var zj = Math.sin(time * 42 + bi * 2.1) * 4.5;
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.56)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-32, 0);
        ctx.lineTo(-20, zj);
        ctx.lineTo(-10, -zj * 0.8);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(-16, zj * 0.7);
        ctx.lineTo(-8, -zj * 0.55);
        ctx.lineTo(6, 0);
        ctx.stroke();
        Sprites.drawFlyingSword(ctx, 0, 0, 0, 0.88, { gold: true, ice: false, time: time });
      } else if (eb.kind === 'lotus_petal_qi') {
        // 青莲奶蛙剑尊专属：碧玉青莲剑气莲瓣
        ctx.fillStyle = 'rgba(52, 211, 153, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-2, 0, eb.r * 1.45, eb.r * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6ee7b7';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.32, 0);
        ctx.quadraticCurveTo(0, -eb.r * 0.78, -eb.r * 1.15, 0);
        ctx.quadraticCurveTo(0, eb.r * 0.78, eb.r * 1.32, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (eb.kind === 'thunder_mini_orb') {
        // 九霄雷劫金身奶帝专属：劫狱炸裂四向紫金雷球
        ctx.fillStyle = 'rgba(168, 85, 247, 0.38)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9333ea';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.96, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'thunder_wheel') {
        // 九霄雷劫金身奶帝二阶段独有：巨型旋转紫金雷法轮
        ctx.rotate(time * 9.5 + (eb.spin || 0));
        ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3b0764';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.2;
        for (var spk = 0; spk < 8; spk++) {
          var ska = (spk / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ska) * eb.r * 0.28, Math.sin(ska) * eb.r * 0.28);
          ctx.lineTo(Math.cos(ska) * eb.r * 0.96, Math.sin(ska) * eb.r * 0.96);
          ctx.stroke();
        }
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.26, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'chaos_taiji_orb') {
        // 鸿蒙奶道祖专属：太极阴阳双鱼星弹
        ctx.strokeStyle = eb.isYin ? 'rgba(129, 140, 248, 0.45)' : 'rgba(253, 224, 71, 0.48)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(2, 0);
        ctx.stroke();
        ctx.rotate(time * 7.5 + (eb.spin || 0));
        ctx.fillStyle = eb.isYin ? 'rgba(129, 140, 248, 0.30)' : 'rgba(253, 224, 71, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eb.isYin ? '#0f172a' : '#fef3c7';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eb.isYin ? '#fde047' : '#1e1b4b';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.92, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.fillStyle = eb.isYin ? '#ffffff' : '#fde047';
        ctx.beginPath();
        ctx.arc(0, -eb.r * 0.42, eb.r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'chaos_bagua_tablet') {
        // 鸿蒙奶道祖专属：疾飞金色八卦道碑 + 金雷拖尾
        var bzj = Math.sin(time * 38 + (eb.spin || 0)) * 4;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(-14, bzj);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.fillStyle = '#d4a24c';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-9, -11, 18, 22);
        ctx.strokeRect(-9, -11, 18, 22);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(-6, -8, 12, 16);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(-4.5, -5.5, 9, 2);
        ctx.fillRect(-4.5, -1, 3.6, 2);
        ctx.fillRect(0.9, -1, 3.6, 2);
        ctx.fillRect(-4.5, 3.5, 9, 2);
      } else if (eb.kind === 'chaos_lotus_petal') {
        // 鸿蒙奶道祖专属：珍珠琉璃莲瓣星刃
        ctx.fillStyle = 'rgba(196, 181, 253, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-2, 0, eb.r * 1.45, eb.r * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.25, 0);
        ctx.quadraticCurveTo(0, -eb.r * 0.78, -eb.r * 1.15, 0);
        ctx.quadraticCurveTo(0, eb.r * 0.78, eb.r * 1.25, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(eb.r * 0.2, 0, eb.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'lion_sonic_arc') {
        // 镇魔金狮护法：狮子吼金色佛音冲击波弧
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-8, 0, eb.r * 1.28, -0.92, 0.92);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(-8, 0, eb.r * 1.28, -0.86, 0.86);
        ctx.stroke();
      } else if (eb.kind === 'lava_orb') {
        // 炼丹鼎魔 / 朱雀：熔岩赤焰火珠
        ctx.fillStyle = 'rgba(249, 115, 22, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(2, -1, eb.r * 0.52, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'fox_petal') {
        // 九尾妖狐仙姬：粉紫魅惑狐火灵瓣
        ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f9a8d4';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.2, 0);
        ctx.quadraticCurveTo(0, -eb.r * 0.85, -eb.r * 1.05, 0);
        ctx.quadraticCurveTo(0, eb.r * 0.85, eb.r * 1.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (eb.kind === 'soul_chain') {
        // 镇尸符箓道长：阴兵借道锁魂符链
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(-42, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b91c1c';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-9, -6, 18, 12);
        ctx.strokeRect(-9, -6, 18, 12);
      } else if (eb.kind === 'xuanwu_spike') {
        // 玄武镇海巨龟：缩壳反震玄冰水刺
        ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.6, 0);
        ctx.lineTo(-eb.r * 1.1, -eb.r * 0.72);
        ctx.lineTo(-eb.r * 0.65, 0);
        ctx.lineTo(-eb.r * 1.1, eb.r * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.35, 0);
        ctx.lineTo(-eb.r * 0.9, -eb.r * 0.5);
        ctx.lineTo(-eb.r * 0.5, 0);
        ctx.lineTo(-eb.r * 0.9, eb.r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (eb.kind === 'frost_crescent') {
        // 寒霜剑傀长老：极寒瞬影巨幅冰月斩
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.44)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-10, 0, eb.r * 1.35, -1.05, 1.05);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(-10, 0, eb.r * 1.35, -0.95, 0.95);
        ctx.stroke();
      } else if (eb.kind === 'lion_wave') {
        // 镇魔金狮护法：金色爪罡弧刃
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.beginPath();
        ctx.arc(2, 0, eb.r * 1.45, -1.05, 1.05);
        ctx.arc(-4, 0, eb.r * 1.05, 1.05, -1.05, true);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(3, 0, eb.r * 1.25, -0.95, 0.95);
        ctx.arc(-2, 0, eb.r * 0.92, 0.95, -0.95, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(3, 0, eb.r * 1.12, -0.78, 0.78);
        ctx.stroke();
        // 三道利爪尾痕
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = 1.6;
        for (var lw = -1; lw <= 1; lw++) {
          ctx.beginPath();
          ctx.moveTo(-eb.r * 1.2, lw * 4.5);
          ctx.lineTo(eb.r * 0.4, lw * 3.5);
          ctx.stroke();
        }
      } else if (eb.kind === 'fox_fire') {
        // 九尾妖狐仙姬：摇曳青焰狐火鬼灯
        var sway = Math.sin(time * 14 + (eb.phase || 0)) * 2.6;
        ctx.fillStyle = 'rgba(45, 212, 191, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14b8a6';
        ctx.beginPath();
        ctx.moveTo(-eb.r * 1.65, sway);
        ctx.quadraticCurveTo(-eb.r * 0.3, -eb.r * 1.05, eb.r * 0.95, 0);
        ctx.quadraticCurveTo(-eb.r * 0.3, eb.r * 1.05, -eb.r * 1.65, sway);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#99f6e4';
        ctx.beginPath();
        ctx.arc(eb.r * 0.18, 0, eb.r * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(eb.r * 0.32, 0, eb.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'talisman') {
        // 镇尸符箓道长：疾旋朱砂镇魂黄符
        ctx.rotate(time * 9.5 + (eb.spin || 0));
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-10, -5.5, 20, 11);
        ctx.strokeRect(-10, -5.5, 20, 11);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
        ctx.moveTo(-2, -3.2); ctx.lineTo(-2, 3.2);
        ctx.moveTo(3, -3.2); ctx.lineTo(3, 3.2);
        ctx.stroke();
      } else if (eb.kind === 'crescent_note') {
        // 墨玉琵琶魔姬：金绯双层月牙音刃
        ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
        ctx.beginPath();
        ctx.arc(2, 0, eb.r * 1.4, -1.15, 1.15);
        ctx.arc(-5, 0, eb.r * 1.0, 1.15, -1.15, true);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(3, 0, eb.r * 1.18, -1.05, 1.05);
        ctx.arc(-3, 0, eb.r * 0.85, 1.05, -1.05, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (eb.kind === 'water_orb') {
        // 玄武镇海巨龟：螺旋碧水玄波弹
        var ww = Math.sin(time * 12 + (eb.phase || 0)) * 2.4;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.30)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(-eb.r * 1.6, ww);
        ctx.quadraticCurveTo(-eb.r * 0.25, -eb.r * 1.0, eb.r * 0.95, 0);
        ctx.quadraticCurveTo(-eb.r * 0.25, eb.r * 1.0, -eb.r * 1.6, ww);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(eb.r * 0.12, 0, eb.r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(eb.r * 0.32, -eb.r * 0.16, eb.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'flame_feather') {
        // 焚天朱雀炎灵：燃烧赤金焚天炎羽
        ctx.fillStyle = 'rgba(249, 115, 22, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-2, 0, eb.r * 1.65, eb.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.45, 0);
        ctx.quadraticCurveTo(eb.r * 0.25, -eb.r * 0.72, -eb.r * 1.55, -eb.r * 0.20);
        ctx.lineTo(-eb.r * 1.15, 0);
        ctx.lineTo(-eb.r * 1.55, eb.r * 0.20);
        ctx.quadraticCurveTo(eb.r * 0.25, eb.r * 0.72, eb.r * 1.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.10, 0);
        ctx.quadraticCurveTo(eb.r * 0.15, -eb.r * 0.34, -eb.r * 0.95, 0);
        ctx.quadraticCurveTo(eb.r * 0.15, eb.r * 0.34, eb.r * 1.10, 0);
        ctx.closePath();
        ctx.fill();
      } else if (eb.kind === 'bell_wave') {
        // 青铜镇妖钟灵：青金镇妖音波弧
        ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-4, 0, eb.r * 1.25, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(-2, 0, eb.r * 1.15, -0.88, 0.88);
        ctx.stroke();
      } else if (eb.kind === 'ginseng_leaf') {
        // 千年人参果仙：疾旋碧玉参叶镖
        ctx.rotate(time * 10 + (eb.spin || 0));
        ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.25, 0);
        ctx.quadraticCurveTo(0, -eb.r * 0.75, -eb.r * 1.15, 0);
        ctx.quadraticCurveTo(0, eb.r * 0.75, eb.r * 1.25, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (eb.kind === 'gold_coin') {
        // 聚宝金蟾尊者：疾旋方孔大金钱
        ctx.rotate(time * 8.5 + (eb.spin || 0));
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#451a03';
        ctx.fillRect(-eb.r * 0.28, -eb.r * 0.28, eb.r * 0.56, eb.r * 0.56);
      } else if (eb.kind === 'yinyang_orb') {
        // 太极阴阳双鱼：旋转阴阳太极灵珠
        ctx.rotate(time * 7);
        ctx.fillStyle = eb.isYang ? 'rgba(56, 189, 248, 0.32)' : 'rgba(250, 204, 21, 0.30)';
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = eb.isYang ? '#f8fafc' : '#0f172a';
        ctx.strokeStyle = eb.isYang ? '#38bdf8' : '#facc15';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = eb.isYang ? '#0f172a' : '#fef08a';
        ctx.beginPath();
        ctx.arc(eb.r * 0.26, 0, eb.r * 0.30, 0, Math.PI * 2);
        ctx.fill();
      } else if (eb.kind === 'monkey_staff_wave') {
        // 镇山石猴大圣：炽焰如意金箍棒气焰震波
        ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
        ctx.beginPath();
        ctx.arc(2, 0, eb.r * 1.5, -1.1, 1.1);
        ctx.arc(-5, 0, eb.r * 1.05, 1.1, -1.1, true);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(3, 0, eb.r * 1.24, -1.0, 1.0);
        ctx.arc(-3, 0, eb.r * 0.9, 1.0, -1.0, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 中心迷你金箍棒虚影
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(-eb.r * 0.65, -2.4, eb.r * 1.1, 4.8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-eb.r * 0.72, -2.8, eb.r * 0.24, 5.6);
        ctx.fillRect(eb.r * 0.24, -2.8, eb.r * 0.24, 5.6);
      } else {
        ctx.fillStyle = eb.color;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(eb.r * 0.25, -eb.r * 0.22, eb.r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. 飘字
    for (var fi = 0; fi < floatTexts.length; fi++) {
      var ft = floatTexts[fi];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 ' + Math.round(14 * ft.scale) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function getActiveBoss() {
    if (hiddenBossRef && hiddenBossRef.hp > 0) return hiddenBossRef;
    if (finalBossRef && !finalBossRef.dormant && finalBossRef.hp > 0) return finalBossRef;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.isBoss && !e.dormant && e.hp > 0 && (!e.isNeutral || e.provoked)) return e;
    }
    return null;
  }

  function getNextEventText(elapsed) {
    if (hiddenBossRef && hiddenBossRef.hp > 0) return '';
    if (finalBossRef && !finalBossRef.dormant && finalBossRef.hp > 0) return '';
    if (bossTimelineIdx < CFG.BOSS_TIMELINE.length) {
      var next = CFG.BOSS_TIMELINE[bossTimelineIdx];
      var rem = Math.ceil(next.time - elapsed);
      return (rem > 0 && rem <= 15) ? ('⚠ ' + next.name + ' ' + rem + 's') : '';
    }
    var fbRem = Math.ceil(CFG.FINAL_BOSS.time - elapsed);
    return (fbRem > 0 && fbRem <= 15) ? ('⚠ 奶蛙剑尊 ' + fbRem + 's') : '';
  }

  global.Trial2Enemies = {
    reset: reset,
    update: update,
    render: render,
    damageEnemy: damageEnemy,
    damageChest: damageChest,
    clearEnemyBulletsInRadius: clearEnemyBulletsInRadius,
    spawnGem: spawnGem,
    spawnFloatingText: spawnFloatingText,
    getEnemies: function () { return enemies; },
    getChests: function () { return chests; },
    getActiveBoss: getActiveBoss,
    getNextEventText: getNextEventText,
    getKills: function () { return kills; },
    getBossKills: function () { return bossKills; },
    getScore: function () { return score; },
    addScore: function (v) { score += v; },
    isTrueEndingUnlocked: function () { return trueEndingUnlocked; }
  };
})(window);
