/* ==========================================================================
   《奶蛙的试炼 2 · 御剑飞升》妖魔波次、8 大妖王、5 中立灵兽、仙侠宝箱与隐藏真结局 Boss (js/enemies.js)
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
        dmg: 16,
        exp: nb.exp,
        score: nb.score,
        hitFlash: 0,
        slowTimer: 0,
        burnTimer: 0,
        aiTimer: 2.5
      });
    }

    // 2. 开局在中央问道台周边刷新 3 个青铜丹匣鼓励探索
    for (var c = 0; c < 3; c++) {
      var ca = (c / 3) * Math.PI * 2 + 0.5;
      spawnChestAt('bronze_box', CFG.WORLD.centerX + Math.cos(ca) * 520, CFG.WORLD.centerY + Math.sin(ca) * 520);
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
      dmg: 26,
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
    if (chests.length >= 6) return;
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
    if (gems.length > 220) {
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

  function spawnMobAround(player, elapsed, worldApi) {
    if (enemies.length >= 96) return;
    var ang = Math.random() * Math.PI * 2;
    var dist = 540 + Math.random() * 220;
    var x = Math.max(120, Math.min(CFG.WORLD.width - 120, player.x + Math.cos(ang) * dist));
    var y = Math.max(120, Math.min(CFG.WORLD.height - 120, player.y + Math.sin(ang) * dist));

    var zone = worldApi.getZoneAt(x, y);
    var kind = 'talisman_sprite';
    var r = Math.random();
    if (elapsed < 45) {
      kind = r < 0.72 ? 'talisman_sprite' : 'pill_ember';
    } else if (elapsed < 120) {
      if (zone.id === 'sword_tomb') kind = r < 0.55 ? 'sword_wisp' : 'talisman_sprite';
      else if (zone.id === 'lava_sanctum') kind = r < 0.6 ? 'pill_ember' : 'talisman_sprite';
      else kind = r < 0.45 ? 'talisman_sprite' : (r < 0.8 ? 'pill_ember' : 'sword_wisp');
    } else if (elapsed < 220) {
      if (zone.id === 'thunder_pool') kind = r < 0.55 ? 'thunder_imp' : 'sword_wisp';
      else kind = r < 0.28 ? 'talisman_sprite' : (r < 0.56 ? 'pill_ember' : (r < 0.84 ? 'sword_wisp' : 'thunder_imp'));
    } else {
      kind = r < 0.2 ? 'pill_ember' : (r < 0.55 ? 'sword_wisp' : 'thunder_imp');
    }

    var def = MOB_DEFS[kind];
    var scale = 1 + elapsed / 245;
    enemies.push({
      id: nextId++,
      kind: kind,
      isBoss: false,
      x: x, y: y,
      hp: Math.round(def.hp * scale),
      maxHp: Math.round(def.hp * scale),
      speed: def.speed * (0.94 + Math.random() * 0.14),
      radius: def.radius,
      dmg: Math.round(def.dmg * (1 + elapsed / 420)),
      exp: def.exp,
      score: def.score,
      hitFlash: 0,
      slowTimer: 0,
      burnTimer: 0
    });
  }

  function spawnMiniBoss(cfg, player, callbacks) {
    var ang = Math.random() * Math.PI * 2;
    var x = Math.max(220, Math.min(CFG.WORLD.width - 220, player.x + Math.cos(ang) * 440));
    var y = Math.max(220, Math.min(CFG.WORLD.height - 220, player.y + Math.sin(ang) * 440));
    enemies.push({
      id: nextId++,
      kind: cfg.id,
      name: cfg.name,
      tag: cfg.tag,
      isBoss: true,
      x: x, y: y,
      hp: cfg.hp, maxHp: cfg.hp,
      speed: cfg.speed, radius: cfg.radius,
      dmg: 22, exp: cfg.exp, score: cfg.score,
      hitFlash: 0, slowTimer: 0, burnTimer: 0,
      aiTimer: 2.1, chargeTimer: 0, chargeVx: 0, chargeVy: 0, orbitAngle: 0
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
      if (d > 620) {
        var a = Math.random() * Math.PI * 2;
        finalBossRef.x = Math.max(260, Math.min(CFG.WORLD.width - 260, player.x + Math.cos(a) * 420));
        finalBossRef.y = Math.max(260, Math.min(CFG.WORLD.height - 260, player.y + Math.sin(a) * 420));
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
      x: x, y: y,
      hp: hb.hp, maxHp: hb.hp,
      speed: hb.speed, radius: hb.radius,
      dmg: 30, exp: 2500, score: hb.score,
      hitFlash: 0, slowTimer: 0, burnTimer: 0,
      aiTimer: 1.8, orbitAngle: 0
    };
    enemies.push(hiddenBossRef);
    if (vfx()) vfx().spawnRealmBurst(x, y, '#fde047');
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

    // 玄武镇海巨龟自带 20% 护甲减伤
    var armorMult = enemy.kind === 'boss_xuanwu' ? 0.8 : 1.0;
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

    // 终极 Boss 50% 血转二阶段：九霄雷劫金身奶帝
    if (enemy.kind === 'boss_naiwa_immortal' && enemy.phase === 1 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.phase = 2;
      enemy.name = CFG.FINAL_BOSS.namePhase2;
      enemy.tag = '雷劫二阶段';
      enemy.speed = CFG.FINAL_BOSS.speed * 1.24;
      enemy.aiTimer = 1.4;
      if (vfx()) vfx().spawnRealmBurst(enemy.x, enemy.y, '#c084fc');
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
      for (var s = 0; s < 4; s++) {
        var sa = e.orbitAngle + (s / 4) * Math.PI * 2;
        var sx = e.x + Math.cos(sa) * 98;
        var sy = e.y + Math.sin(sa) * 98;
        if (Math.hypot(player.x - sx, player.y - sy) < player.radius + 16) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(16, '寒霜剑傀飞剑');
        }
      }
    }

    if (e.aiTimer > 0) return;
    var angToP = Math.atan2(player.y - e.y, player.x - e.x);

    if (e.isNeutral) {
      e.aiTimer = 3.2;
      for (var ni = -1; ni <= 1; ni++) {
        var na0 = angToP + ni * 0.28;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(na0) * 240, vy: Math.sin(na0) * 240, r: 9, dmg: 15, life: 2.5, color: '#fde047', kind: 'orb' });
      }
      return;
    }

    if (e.kind === 'boss_lion') {
      e.aiTimer = 3.2;
      for (var i = -2; i <= 2; i++) {
        var a = angToP + i * 0.22;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 290, vy: Math.sin(a) * 290, r: 10, dmg: 18, life: 2.6, color: '#fbbf24', kind: 'orb' });
      }
      e.chargeTimer = 0.65;
      e.chargeVx = Math.cos(angToP) * 350;
      e.chargeVy = Math.sin(angToP) * 350;
    } else if (e.kind === 'boss_cauldron') {
      e.aiTimer = 3.8;
      for (var m = 0; m < 3; m++) {
        var ma = Math.random() * Math.PI * 2;
        var md = m === 0 ? 0 : (75 + Math.random() * 95);
        telegraphs.push({ x: player.x + Math.cos(ma) * md, y: player.y + Math.sin(ma) * md, radius: 68, timer: 1.05, maxTimer: 1.05, dmg: 22, color: '#f97316', label: '丹火流星' });
      }
      if (enemies.length < 88) {
        for (var c = 0; c < 2; c++) {
          var ca = Math.random() * Math.PI * 2;
          enemies.push({ id: nextId++, kind: 'pill_ember', isBoss: false, x: e.x + Math.cos(ca) * 56, y: e.y + Math.sin(ca) * 56, hp: 95, maxHp: 95, speed: 128, radius: 18, dmg: 14, exp: 16, score: 20, hitFlash: 0, slowTimer: 0, burnTimer: 0 });
        }
      }
    } else if (e.kind === 'boss_nine_fox') {
      // 九尾妖狐仙姬：4 盏青焰鬼灯齐射魅惑扇形弹幕
      e.aiTimer = 2.8;
      for (var fx = -2; fx <= 2; fx++) {
        var fa = angToP + fx * 0.19;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(fa) * 275, vy: Math.sin(fa) * 275, r: 9, dmg: 18, life: 2.9, color: '#2dd4bf', kind: 'orb' });
      }
    } else if (e.kind === 'boss_jiangshi') {
      e.aiTimer = 2.9;
      for (var j = 0; j < 8; j++) {
        var ja = angToP + (j / 8) * Math.PI * 2;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ja) * 240, vy: Math.sin(ja) * 240, r: 9, dmg: 18, life: 3.1, color: '#fef08a', kind: 'talisman' });
      }
    } else if (e.kind === 'boss_pipa_demon') {
      // 墨玉琵琶魔姬：金色月牙音刃 + 扩散音波冲击
      e.aiTimer = 2.7;
      if (vfx()) vfx().spawnRing(e.x, e.y, 175, '#fde047', 4, 0.45);
      for (var p = -3; p <= 3; p++) {
        var pa = angToP + p * 0.17;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(pa) * 305, vy: Math.sin(pa) * 305, r: 10, dmg: 19, life: 2.7, color: '#fde047', kind: 'orb' });
      }
    } else if (e.kind === 'boss_xuanwu') {
      // 玄武镇海巨龟：大范围碧水震荡预警 + 八方水珠
      e.aiTimer = 3.4;
      telegraphs.push({ x: e.x, y: e.y, radius: 155, timer: 0.95, maxTimer: 0.95, dmg: 24, color: '#38bdf8', label: '玄武镇海波' });
      for (var xw = 0; xw < 8; xw++) {
        var xa = (xw / 8) * Math.PI * 2 + time;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(xa) * 235, vy: Math.sin(xa) * 235, r: 10, dmg: 18, life: 2.9, color: '#34d399', kind: 'orb' });
      }
    } else if (e.kind === 'boss_sword_puppet') {
      e.aiTimer = 2.6;
      for (var k = -3; k <= 3; k++) {
        var ka = angToP + k * 0.16;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ka) * 330, vy: Math.sin(ka) * 330, r: 9, dmg: 20, life: 2.5, color: '#38bdf8', kind: 'sword' });
      }
    } else if (e.kind === 'boss_vermilion_bird') {
      // 焚天朱雀炎灵：烈焰俯冲 + 扇形炎羽
      e.aiTimer = 2.7;
      e.chargeTimer = 0.72;
      e.chargeVx = Math.cos(angToP) * 380;
      e.chargeVy = Math.sin(angToP) * 380;
      for (var vb = -3; vb <= 3; vb++) {
        var va = angToP + vb * 0.18;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(va) * 315, vy: Math.sin(va) * 315, r: 10, dmg: 21, life: 2.6, color: '#f97316', kind: 'orb' });
      }
    } else if (e.kind === 'boss_naiwa_immortal') {
      if (e.phase === 1) {
        e.aiTimer = 2.6;
        for (var n = 0; n < 12; n++) {
          var na = e.orbitAngle + (n / 12) * Math.PI * 2;
          enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(na) * 275, vy: Math.sin(na) * 275, r: 10, dmg: 22, life: 3.2, color: '#67e8f9', kind: 'sword' });
        }
        telegraphs.push({ x: player.x, y: player.y, radius: 82, timer: 1.0, maxTimer: 1.0, dmg: 24, color: '#22d3ee', label: '青莲剑印' });
      } else {
        e.aiTimer = 2.1;
        for (var t = 0; t < 4; t++) {
          var ta = (t / 4) * Math.PI * 2 + time;
          var td = t === 0 ? 0 : 120;
          telegraphs.push({ x: player.x + Math.cos(ta) * td, y: player.y + Math.sin(ta) * td, radius: 76, timer: 0.95, maxTimer: 0.95, dmg: 28, color: '#c084fc', label: '九霄雷劫' });
        }
        for (var g2 = 0; g2 < 10; g2++) {
          var ga2 = angToP + (g2 / 10) * Math.PI * 2;
          enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ga2) * 320, vy: Math.sin(ga2) * 320, r: 11, dmg: 24, life: 3.0, color: '#fbbf24', kind: 'sword' });
        }
      }
    } else if (e.kind === 'boss_chaos_naiwa') {
      // 隐藏真结局 Boss「鸿蒙奶道祖」：八方星辰天雷柱 + 16道太极螺旋金剑
      e.aiTimer = 1.95;
      for (var ht = 0; ht < 5; ht++) {
        var hta = (ht / 5) * Math.PI * 2 + time * 1.2;
        var htd = ht === 0 ? 0 : 135;
        telegraphs.push({ x: player.x + Math.cos(hta) * htd, y: player.y + Math.sin(hta) * htd, radius: 80, timer: 0.9, maxTimer: 0.9, dmg: 30, color: '#fde047', label: '鸿蒙混沌天雷' });
      }
      for (var hs = 0; hs < 14; hs++) {
        var hsa = e.orbitAngle + (hs / 14) * Math.PI * 2;
        enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(hsa) * 335, vy: Math.sin(hsa) * 335, r: 11, dmg: 25, life: 3.2, color: hs % 2 === 0 ? '#fde047' : '#818cf8', kind: 'sword' });
      }
    }
  }

  // -------------------- 主更新 --------------------
  function update(dt, time, elapsed, player, worldApi, skillsApi, callbacks) {
    if (callbacks) activeCallbacks = callbacks;
    if (skillsApi) activeSkillsApi = skillsApi;
    if (magnetAllTimer > 0) magnetAllTimer -= dt;

    // 1. 定时刷怪
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      var batch = elapsed < 40 ? 2 : (elapsed < 120 ? 3 : 4);
      for (var b = 0; b < batch; b++) spawnMobAround(player, elapsed, worldApi);
      spawnTimer = Math.max(0.72, 1.85 - elapsed * 0.0028);
    }

    // 2. 定时在玩家周边刷新 3 档仙侠宝箱
    chestTimer -= dt;
    if (chestTimer <= 0) {
      chestTimer = 26;
      var tier = elapsed < 130 ? 'bronze_box' : (elapsed < 270 ? 'jade_box' : 'gold_box');
      var ca = Math.random() * Math.PI * 2;
      var cd = 460 + Math.random() * 480;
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
        var spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1.0);
        e.x += (dx / dist) * spd * dt;
        e.y += (dy / dist) * spd * dt;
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
          var heal = Math.round(player.maxHp * 0.45);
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
              damageEnemy(eT, eT.isBoss ? 520 : 9999, true, { color: '#c084fc' }, callbacks);
            }
          }
        }
        pickups.splice(pki, 1);
      }
    }

    // 7. 敌人弹幕 & Boss 预警
    for (var bi = enemyBullets.length - 1; bi >= 0; bi--) {
      var eb = enemyBullets[bi];
      eb.life -= dt;
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (Math.hypot(player.x - eb.x, player.y - eb.y) < player.radius + eb.r) {
        if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(eb.dmg, 'Boss 弹幕');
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
          if (tg.color === '#c084fc' || tg.color === '#fde047') {
            vfx().spawnLightningBolt(tg.x, tg.y - 320, tg.x, tg.y, tg.color, 5);
          }
          vfx().spawnExplosion(tg.x, tg.y, tg.radius, tg.color, 14);
        }
        if (Math.hypot(player.x - tg.x, player.y - tg.y) <= tg.radius + player.radius * 0.6) {
          if (callbacks && callbacks.onPlayerDamage) callbacks.onPlayerDamage(tg.dmg, tg.label);
        }
        telegraphs.splice(ti, 1);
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

    // 1. Boss 预警圈
    for (var ti = 0; ti < telegraphs.length; ti++) {
      var tg = telegraphs[ti];
      var p = 1 - Math.max(0, tg.timer / tg.maxTimer);
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(248, 113, 113, 0.34)';
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.radius * p, 0, Math.PI * 2);
      ctx.fill();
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

    // 3. 灵气经验珠
    for (var gi = 0; gi < gems.length; gi++) {
      var gm = gems[gi];
      if (gm.x < camX - pad || gm.x > camX + viewW + pad || gm.y < camY - pad || gm.y > camY + viewH + pad) continue;
      ctx.save();
      ctx.fillStyle = gm.color;
      ctx.shadowColor = gm.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(gm.x, gm.y - gm.radius);
      ctx.lineTo(gm.x + gm.radius * 0.78, gm.y);
      ctx.lineTo(gm.x, gm.y + gm.radius);
      ctx.lineTo(gm.x - gm.radius * 0.78, gm.y);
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
        for (var s = 0; s < 4; s++) {
          var sa = (e.orbitAngle || 0) + (s / 4) * Math.PI * 2;
          Sprites.drawFlyingSword(ctx, e.x + Math.cos(sa) * 98, e.y + Math.sin(sa) * 98, sa + Math.PI * 0.5, 0.96, { ice: true, time: time });
        }
      }

      if (e.dormant) {
        ctx.save();
        ctx.fillStyle = 'rgba(103, 232, 249, 0.94)';
        ctx.font = '700 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('青莲奶蛙剑尊（靠近或 06:50 苏醒）', e.x, e.y - e.radius - 18);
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

    // 5. 敌人弹幕
    for (var bi = 0; bi < enemyBullets.length; bi++) {
      var eb = enemyBullets[bi];
      ctx.save();
      ctx.translate(eb.x, eb.y);
      ctx.rotate(Math.atan2(eb.vy, eb.vx));
      if (eb.kind === 'sword') {
        Sprites.drawFlyingSword(ctx, 0, 0, 0, 0.72, { gold: eb.color === '#fbbf24' || eb.color === '#fde047', ice: eb.color === '#67e8f9' || eb.color === '#38bdf8', time: time });
      } else if (eb.kind === 'talisman') {
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-10, -5, 20, 10);
        ctx.strokeRect(-10, -5, 20, 10);
      } else {
        ctx.fillStyle = eb.color;
        ctx.shadowColor = eb.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, eb.r, 0, Math.PI * 2);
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
    if (hiddenBossRef && hiddenBossRef.hp > 0) return '真结局：鸿蒙奶道祖';
    if (finalBossRef && !finalBossRef.dormant && finalBossRef.hp > 0) {
      return finalBossRef.phase === 2 ? '决战：九霄雷劫金身奶帝' : '决战：青莲奶蛙剑尊';
    }
    if (bossTimelineIdx < CFG.BOSS_TIMELINE.length) {
      var next = CFG.BOSS_TIMELINE[bossTimelineIdx];
      var rem = Math.max(0, Math.ceil(next.time - elapsed));
      return next.name + ' ' + rem + 's';
    }
    var fbRem = Math.max(0, Math.ceil(CFG.FINAL_BOSS.time - elapsed));
    return fbRem > 0 ? ('奶蛙剑尊降临 ' + fbRem + 's') : '决战：青莲奶蛙剑尊';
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
