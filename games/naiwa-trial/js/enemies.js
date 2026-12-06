/* ==========================================================================
   《奶蛙的试炼》敌人波次、12生肖 Boss、5和平彩蛋 Boss 与终极大笑奶蛙 AI (js/enemies.js)
   - 严格遵循 window.NaiwaConfig 的 10 分钟时间轴
   - 12 生肖阶段 Boss 刷新后永不消失（neverDespawn），持续追击并释放专属技能叠加施压
   - 5 位奶家族谱和平彩蛋 Boss（豆奶/奶蛋/奶茶/西格玛奶/奶屎）每 1.5~2 分钟刷 1 只，
     绝不主动攻击，各自具备独特游荡/逃跑 AI，击败掉落专属神装
   - 10:00 停止刷普通小兵并降临终极 Boss「大笑奶蛙」：
     一阶段：大笑声波 / 肚皮弹射 / 笑震落石
     二阶段（<50% 血）：全屏震动 + 狂笑音波与酸液池 + 笑到肚子疼大吸力漩涡 + 狂笑自爆小蛙潮
   严禁 ES Module，统一挂载于 window.NaiwaEnemies
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var nextUid = 1;

  var enemies = [];
  var enemyProjectiles = [];
  var sonicWaves = [];
  var telegraphs = [];
  var acidPools = [];
  var vortexes = [];

  var spawnedZodiacMap = {};
  var spawnedEasterMap = {};
  var finalBoss = null;
  var finalBossSpawned = false;
  var finalBossDefeated = false;

  var minionSpawnTimer = 0.6;
  var currentWaveIndex = 0;

  var stats = {
    kills: 0,
    zodiacDefeated: 0,
    easterDefeated: 0
  };

  var callbacks = {
    onAlert: null,             // (badge, title, sub, styleType)
    onScreenShake: null,       // (intensity)
    onFinalBossSpawn: null,    // (boss)
    onFinalBossPhase2: null,   // (boss)
    onFinalBossDefeated: null, // (boss)
    onWaveChange: null         // (waveCfg)
  };

  function getCfg() {
    return global.NaiwaConfig || {};
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getCurrentWave(elapsedSec) {
    var waves = getCfg().WAVES || [];
    if (!waves.length) {
      return {
        minute: 0, startSec: 0, label: '草地试炼',
        spawnInterval: 0.85, batchMin: 1, batchMax: 2, maxMobs: 40,
        hpMult: 1, dmgMult: 1, spdMult: 1, pool: ['slime'],
        orbWeights: { green: 0.9, blue: 0.1, purple: 0 }
      };
    }
    var chosen = waves[0];
    var idx = 0;
    for (var i = 0; i < waves.length; i++) {
      if (elapsedSec >= waves[i].startSec) {
        chosen = waves[i];
        idx = i;
      }
    }
    if (idx !== currentWaveIndex) {
      currentWaveIndex = idx;
      if (callbacks.onWaveChange) callbacks.onWaveChange(chosen);
    }
    return chosen;
  }

  /* ========================================================================
     1. 初始化重置
     ======================================================================== */
  function reset(cbs) {
    enemies = [];
    enemyProjectiles = [];
    sonicWaves = [];
    telegraphs = [];
    acidPools = [];
    vortexes = [];

    spawnedZodiacMap = {};
    spawnedEasterMap = {};
    finalBoss = null;
    finalBossSpawned = false;
    finalBossDefeated = false;

    minionSpawnTimer = 0.65;
    currentWaveIndex = 0;
    stats.kills = 0;
    stats.zodiacDefeated = 0;
    stats.easterDefeated = 0;

    callbacks = {
      onAlert: (cbs && cbs.onAlert) || null,
      onScreenShake: (cbs && cbs.onScreenShake) || null,
      onFinalBossSpawn: (cbs && cbs.onFinalBossSpawn) || null,
      onFinalBossPhase2: (cbs && cbs.onFinalBossPhase2) || null,
      onFinalBossDefeated: (cbs && cbs.onFinalBossDefeated) || null,
      onWaveChange: (cbs && cbs.onWaveChange) || null
    };
  }

  /* ========================================================================
     2. 敌人生成：普通小兵 / 狂笑自爆小蛙 / 12生肖 Boss / 5和平彩蛋 Boss / 终极大笑奶蛙
     ======================================================================== */
  function getSpawnPosOutsideView(player, viewRect, minPad, maxPad, radius) {
    var W = global.NaiwaWorld;
    var halfW = (viewRect ? viewRect.w * 0.5 : 460);
    var halfH = (viewRect ? viewRect.h * 0.5 : 320);
    var baseDist = Math.hypot(halfW, halfH);
    var minD = Math.max(360, baseDist + (minPad || 50));
    var maxD = minD + (maxPad || 180);

    if (W && W.findSafeSpawnPos) {
      return W.findSafeSpawnPos(player.x, player.y, minD, maxD, radius || 18);
    }
    var ang = Math.random() * TWO_PI;
    return {
      x: player.x + Math.cos(ang) * minD,
      y: player.y + Math.sin(ang) * minD
    };
  }

  function spawnMinion(typeId, waveCfg, player, viewRect, customPos) {
    var cfg = getCfg();
    var proto = (cfg.MINION_TYPES && cfg.MINION_TYPES[typeId]) || {
      id: 'slime', radius: 13, hp: 20, speed: 75, damage: 7, weight: 1
    };
    var pos = customPos || getSpawnPosOutsideView(player, viewRect, 45, 190, proto.radius);
    var hp = Math.round(proto.hp * (waveCfg.hpMult || 1));

    var mob = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      typeId: proto.id,
      kind: proto.id,
      name: proto.name || proto.id,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: proto.radius || 13,
      hp: hp,
      maxHp: hp,
      speed: (proto.speed || 80) * (waveCfg.spdMult || 1),
      damage: Math.round((proto.damage || 8) * (waveCfg.dmgMult || 1)),
      weight: proto.weight || 1,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      attackCd: randRange(1.8, 3.4),
      isLaughFrogling: false,
      fuseTimer: 0,
      dead: false
    };
    enemies.push(mob);
    return mob;
  }

  // 二阶段终极奶蛙召唤的【狂笑自爆小蛙潮】
  function spawnLaughFrogling(originX, originY, angle) {
    var dist = randRange(75, 130);
    var pos = {
      x: originX + Math.cos(angle) * dist,
      y: originY + Math.sin(angle) * dist
    };
    var W = global.NaiwaWorld;
    var frog = {
      uid: nextUid++,
      isBoss: false,
      bossCategory: 'minion',
      typeId: 'fly', // 复用自爆蜂/小蛙高亮闪烁材质 + 额外绘制奶黄光晕
      kind: 'fly',
      name: '狂笑自爆小蛙',
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: 13,
      hp: 115,
      maxHp: 115,
      speed: 205,
      damage: 24,
      weight: 0.7,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      attackCd: 99,
      isLaughFrogling: true,
      fuseTimer: 6.5,
      explodeRadius: 68,
      dead: false
    };
    if (W) W.clampToBounds(frog);
    enemies.push(frog);
    return frog;
  }

  function spawnZodiacBoss(bossCfg, player, viewRect) {
    var pos = getSpawnPosOutsideView(player, viewRect, 70, 140, bossCfg.radius);
    var boss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'zodiac',
      neverDespawn: true,
      typeId: bossCfg.id,
      kind: bossCfg.id,
      name: bossCfg.name,
      shortName: bossCfg.shortName,
      cfg: bossCfg,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: bossCfg.radius || 32,
      hp: bossCfg.hp,
      maxHp: bossCfg.hp,
      speed: bossCfg.speed || 110,
      damage: bossCfg.damage || 18,
      weight: 8,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      state: 'chase',       // 'chase' | 'windup' | 'action' | 'leap'
      stateTimer: 0,
      attackTimer: Math.min(2.6, (bossCfg.attackCooldown || 4) * 0.65),
      actionDirX: 1,
      actionDirY: 0,
      actionTargetX: 0,
      actionTargetY: 0,
      comboLeft: 0,
      jumpHeight: 0,
      jumpDuration: 0.65,
      orbitSign: Math.random() < 0.5 ? 1 : -1,
      dead: false
    };
    enemies.push(boss);

    if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
      global.NaiwaAudio.playBossAlert('zodiac');
    }
    if (callbacks.onAlert) {
      callbacks.onAlert('生肖降临', bossCfg.name + ' 登场！', bossCfg.alertSub || '永不消失，持续施压！', 'zodiac');
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(5);
    return boss;
  }

  function spawnEasterBoss(easterCfg, player) {
    var W = global.NaiwaWorld;
    // 在玩家周围 520~980px 随机区域刷出，屏幕上立刻出现金色方向标引导追捕
    var pos = W && W.findSafeSpawnPos
      ? W.findSafeSpawnPos(player.x, player.y, 520, 980, easterCfg.radius)
      : { x: player.x + 650, y: player.y - 320 };

    var boss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'easter',
      peaceful: true,
      neverDespawn: true,
      typeId: easterCfg.id,
      kind: easterCfg.id,
      name: easterCfg.name,
      shortName: easterCfg.shortName,
      cfg: easterCfg,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: easterCfg.radius || 28,
      hp: easterCfg.hp,
      maxHp: easterCfg.hp,
      speed: easterCfg.wanderSpeed || 75,
      damage: 0, // 和平彩蛋 Boss 绝不主动攻击或碰伤玩家
      weight: 4,
      facing: 1,
      animPhase: Math.random() * TWO_PI,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      wanderAngle: Math.random() * TWO_PI,
      wanderTimer: randRange(1.4, 3.2),
      fleeBurstTimer: 0,
      fleePhase: Math.random() * TWO_PI,
      jumpHeight: 0,
      dead: false
    };
    enemies.push(boss);

    if (global.NaiwaAudio && global.NaiwaAudio.playBossAlert) {
      global.NaiwaAudio.playBossAlert('easter');
    }
    if (callbacks.onAlert) {
      callbacks.onAlert('和平彩蛋', easterCfg.name + ' 现身草地！', easterCfg.alertSub, 'easter');
    }
    return boss;
  }

  function spawnFinalBoss(player) {
    var fCfg = getCfg().FINAL_BOSS;
    if (!fCfg) return null;

    var W = global.NaiwaWorld;
    var pos = W && W.findSafeSpawnPos
      ? W.findSafeSpawnPos(player.x, player.y, 380, 480, fCfg.radius)
      : { x: player.x, y: player.y - 420 };

    finalBoss = {
      uid: nextUid++,
      isBoss: true,
      bossCategory: 'final',
      neverDespawn: true,
      typeId: 'naiwa',
      kind: 'naiwa',
      name: fCfg.name || '终极 Boss：大笑奶蛙',
      shortName: '大笑奶蛙',
      cfg: fCfg,
      phase: 1,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: fCfg.radius || 62,
      hp: fCfg.hp,
      maxHp: fCfg.hp,
      speed: fCfg.phase1.speed,
      damage: fCfg.phase1.contactDamage,
      weight: 40,
      facing: 1,
      animPhase: 0,
      hitFlash: 0,
      slowTimer: 0,
      slowAmount: 0,
      kbVx: 0,
      kbVy: 0,
      laughTimer: 1.6,
      jumpHeight: 0,
      state: 'chase', // 'chase' | 'belly_windup' | 'belly_bounce' | 'vortex'
      stateTimer: 0,
      bounceDirX: 1,
      bounceDirY: 0,
      bouncesLeft: 0,
      timers: {
        laughWave: 2.2,
        bellyBounce: 5.0,
        rockfall: 3.8,
        acidRain: 2.4,
        vortex: 6.2,
        frogSwarm: 3.4
      },
      dead: false
    };

    enemies.push(finalBoss);
    finalBossSpawned = true;

    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.playBossAlert) global.NaiwaAudio.playBossAlert('final');
      if (global.NaiwaAudio.playNaiwaLaugh) global.NaiwaAudio.playNaiwaLaugh(1);
    }
    if (W) W.spawnRing(finalBoss.x, finalBoss.y, 340, '#FFD447', 10, 0.7);
    if (callbacks.onScreenShake) callbacks.onScreenShake(12);
    if (callbacks.onAlert) {
      callbacks.onAlert('终极试炼', '终极 Boss：大笑奶蛙降临！', '小兵停止刷新！击败双阶段大笑奶蛙即可通关试炼！', 'final');
    }
    if (callbacks.onFinalBossSpawn) callbacks.onFinalBossSpawn(finalBoss);

    return finalBoss;
  }

  /* ========================================================================
     3. 伤害结算、击杀掉落与清屏炸弹
     ======================================================================== */
  function damageEnemy(enemy, dmg, isCrit, kbX, kbY, slowRatio, elapsedSec) {
    if (!enemy || enemy.dead) return false;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.12;

    if (slowRatio && slowRatio > 0) {
      // Boss 受减速效果折半但依然有效，提升暴风雪拉扯手感
      var effSlow = enemy.isBoss ? Math.min(0.32, slowRatio * 0.55) : slowRatio;
      enemy.slowAmount = Math.max(enemy.slowAmount || 0, effSlow);
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, 1.35);
    }

    if (kbX || kbY) {
      var resist = enemy.bossCategory === 'final' ? 0.04 : (enemy.isBoss ? 0.16 : 1.0);
      enemy.kbVx += (kbX || 0) * resist * 4.5;
      enemy.kbVy += (kbY || 0) * resist * 4.5;
    }

    // 检查终极 Boss 是否跌破 50% 血量转入【二阶段：狂暴大笑】
    if (enemy.bossCategory === 'final' && enemy.phase === 1 && enemy.hp > 0) {
      var threshold = (enemy.cfg && enemy.cfg.phase2Threshold) || 0.5;
      if (enemy.hp <= enemy.maxHp * threshold) {
        triggerFinalBossPhase2(enemy);
      }
    }

    if (enemy.hp <= 0) {
      killEnemy(enemy, elapsedSec);
      return true;
    }
    return false;
  }

  function triggerFinalBossPhase2(boss) {
    boss.phase = 2;
    boss.state = 'chase';
    boss.stateTimer = 0;
    boss.laughTimer = 3.0;
    var p2 = boss.cfg.phase2;
    boss.speed = p2.speed;
    boss.damage = p2.contactDamage;
    boss.timers.laughWave = 0.7;
    boss.timers.acidRain = 1.6;
    boss.timers.vortex = 4.6;
    boss.timers.frogSwarm = 2.4;

    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(boss.x, boss.y, 480, '#FF2A5F', 12, 0.75);
      W.spawnBurst(boss.x, boss.y, 26, '#FFD447', 260, 'dot');
    }
    if (global.NaiwaAudio) {
      if (global.NaiwaAudio.playBossAlert) global.NaiwaAudio.playBossAlert('rage');
      if (global.NaiwaAudio.playNaiwaLaugh) global.NaiwaAudio.playNaiwaLaugh(2);
    }
    if (callbacks.onScreenShake) callbacks.onScreenShake(18);
    if (callbacks.onAlert) {
      callbacks.onAlert('二阶段狂暴', '大笑奶蛙进入【狂暴大笑】！', '全屏震荡！狂笑音波、酸液池、肚痛大吸力漩涡与自爆小蛙潮全面爆发！', 'rage');
    }
    if (callbacks.onFinalBossPhase2) callbacks.onFinalBossPhase2(boss);

    // 转阶段瞬间向外爆发一道狂暴声波
    spawnSonicWave(boss.x, boss.y, p2.laughWaveSpeed, p2.laughWaveMaxRadius, p2.laughWaveDamage, true, 13);
  }

  function killEnemy(enemy, elapsedSec) {
    if (enemy.dead) return;
    enemy.dead = true;
    stats.kills++;

    var W = global.NaiwaWorld;
    var waveCfg = getCurrentWave(elapsedSec || 0);

    if (W) {
      var burstColor = enemy.bossCategory === 'easter' ? '#FFE066'
        : enemy.bossCategory === 'final' ? '#FF2A5F'
        : enemy.isBoss ? '#FFD447' : '#86EFAC';
      W.spawnBurst(enemy.x, enemy.y, enemy.isBoss ? 22 : 6, burstColor, enemy.isBoss ? 220 : 120, 'dot');
      if (enemy.isBoss) {
        W.spawnRing(enemy.x, enemy.y, enemy.radius * 3.4, burstColor, 7, 0.52);
      }
    }

    if (enemy.bossCategory === 'zodiac') {
      stats.zodiacDefeated++;
      if (W) W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, enemy.cfg, false);
      if (callbacks.onAlert) {
        callbacks.onAlert('生肖击破', '已击败 ' + enemy.name + '！', '掉落巨量高阶经验球与恢复红心！', 'easter');
      }
    } else if (enemy.bossCategory === 'easter') {
      stats.easterDefeated++;
      if (W) W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, enemy.cfg, true);
      if (callbacks.onAlert) {
        var rName = (enemy.cfg && enemy.cfg.relic && enemy.cfg.relic.name) || '神秘神装';
        callbacks.onAlert('彩蛋捕获', '捕获 ' + enemy.name + '！', '专属神装【' + rName + '】已掉落，快去拾取！', 'easter');
      }
    } else if (enemy.bossCategory === 'final') {
      finalBossDefeated = true;
      // 清空场上所有敌方危险物，华丽通关
      enemyProjectiles.length = 0;
      sonicWaves.length = 0;
      telegraphs.length = 0;
      acidPools.length = 0;
      vortexes.length = 0;
      if (callbacks.onScreenShake) callbacks.onScreenShake(20);
      if (callbacks.onFinalBossDefeated) callbacks.onFinalBossDefeated(enemy);
    } else if (!enemy.isLaughFrogling) {
      if (W) W.spawnEnemyDrops(enemy.x, enemy.y, waveCfg, null, false);
    }
  }

  function triggerClearBomb(bossDamage, originX, originY, elapsedSec) {
    var dmg = bossDamage || 480;
    var W = global.NaiwaWorld;
    if (callbacks.onScreenShake) callbacks.onScreenShake(14);
    if (W && originX != null) {
      W.cutGrassInCircle(originX, originY, 420, elapsedSec);
    }

    // 清除敌方弹幕
    enemyProjectiles.length = 0;

    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (!e || e.dead) continue;
      if (e.isBoss) {
        // 彩蛋与 Boss 不秒杀，造成重创
        if (e.bossCategory !== 'easter') {
          if (W) W.spawnFloatingText(e.x, e.y - e.radius, '-' + dmg, '#FB923C', true);
          damageEnemy(e, dmg, true, 0, 0, 0, elapsedSec);
        }
      } else {
        killEnemy(e, elapsedSec);
      }
    }
  }

  /* ========================================================================
     4. 危险物生成辅助（声波 / 弹幕 / 红圈与红线预警 / 酸液池 / 引力漩涡）
     ======================================================================== */
  function spawnSonicWave(x, y, speed, maxRadius, damage, isPhase2, thickness) {
    sonicWaves.push({
      x: x,
      y: y,
      radius: 26,
      prevRadius: 26,
      maxRadius: maxRadius || 520,
      speed: speed || 260,
      damage: damage || 22,
      isPhase2: !!isPhase2,
      thickness: thickness || (isPhase2 ? 12 : 9),
      hitPlayer: false
    });
  }

  function spawnEnemyProjectile(x, y, vx, vy, damage, radius, color, leavesAcid, acidDur) {
    enemyProjectiles.push({
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      damage: damage || 14,
      radius: radius || 7,
      color: color || '#A3E635',
      life: 3.2,
      leavesAcid: !!leavesAcid,
      acidDur: acidDur || 4.5
    });
  }

  function spawnAcidPool(x, y, radius, duration, damage) {
    acidPools.push({
      x: x,
      y: y,
      radius: radius || 56,
      timer: duration || 5.2,
      damage: damage || 18,
      tickTimer: 0.1,
      seed: Math.random() * 10
    });
    if (acidPools.length > 26) acidPools.shift();
  }

  function spawnCircleTelegraph(x, y, radius, duration, onComplete) {
    telegraphs.push({
      shape: 'circle',
      x: x,
      y: y,
      radius: radius || 62,
      timer: duration || 1.0,
      duration: duration || 1.0,
      onComplete: onComplete || null
    });
  }

  function spawnLineTelegraph(x, y, angle, length, width, duration) {
    telegraphs.push({
      shape: 'line',
      x: x,
      y: y,
      angle: angle,
      length: length || 280,
      width: width || 52,
      timer: duration || 0.8,
      duration: duration || 0.8,
      onComplete: null
    });
  }

  function spawnLaughVortex(boss, duration, radius, pullStrength) {
    vortexes.push({
      owner: boss,
      x: boss.x,
      y: boss.y,
      radius: radius || 390,
      pullStrength: pullStrength || 185,
      timer: duration || 2.8,
      maxTimer: duration || 2.8
    });
  }

  /* ========================================================================
     5. 十二生肖 Boss 专属 AI（永不消失，持续追击 + 释放各自绝技）
     ======================================================================== */
  function updateZodiacBoss(boss, dt, player, elapsedSec) {
    var cfg = boss.cfg;
    var W = global.NaiwaWorld;
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    var slowMult = boss.slowTimer > 0 ? (1 - boss.slowAmount) : 1;

    // 处于蓄力阶段
    if (boss.state === 'windup') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        if (cfg.attackType === 'leap_slam') {
          boss.state = 'leap';
          boss.jumpDuration = 0.56;
          boss.stateTimer = boss.jumpDuration;
        } else {
          boss.state = 'action';
          boss.stateTimer = cfg.chargeDuration || 0.72;
        }
      }
      return;
    }

    // 处于高速冲锋 / 翻滚碾压阶段
    if (boss.state === 'action') {
      boss.stateTimer -= dt;
      var chSpd = (cfg.chargeSpeed || 350) * slowMult;
      boss.vx = boss.actionDirX * chSpd;
      boss.vy = boss.actionDirY * chSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) {
        W.resolveObstacleCollision(boss, boss.radius * 0.85);
        W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
      }

      if (boss.stateTimer <= 0) {
        if (boss.comboLeft > 0) {
          // 奶马多段冲锋衔接
          boss.comboLeft--;
          var ndx = player.x - boss.x;
          var ndy = player.y - boss.y;
          var nd = Math.hypot(ndx, ndy) || 1;
          boss.actionDirX = ndx / nd;
          boss.actionDirY = ndy / nd;
          boss.state = 'windup';
          boss.stateTimer = (cfg.chargeWindup || 0.65) * 0.72;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(ndy, ndx), chSpd * (cfg.chargeDuration || 0.6), boss.radius * 1.65, boss.stateTimer);
        } else {
          boss.state = 'chase';
          boss.attackTimer = cfg.attackCooldown || 4.0;
        }
      }
      return;
    }

    // 奶虎飞扑腾空阶段
    if (boss.state === 'leap') {
      boss.stateTimer -= dt;
      var t = clamp(1 - boss.stateTimer / Math.max(0.05, boss.jumpDuration), 0, 1);
      boss.x += (boss.actionTargetX - boss.x) * Math.min(1, dt * 6.5);
      boss.y += (boss.actionTargetY - boss.y) * Math.min(1, dt * 6.5);
      boss.jumpHeight = Math.sin(t * Math.PI) * 95;

      if (boss.stateTimer <= 0) {
        boss.jumpHeight = 0;
        boss.state = 'chase';
        boss.attackTimer = cfg.attackCooldown || 3.9;
        var slamR = cfg.leapRadius || 96;
        if (W) {
          W.spawnRing(boss.x, boss.y, slamR, '#F59E0B', 6, 0.36);
          W.spawnBurst(boss.x, boss.y, 12, '#FFE066', 170, 'dot');
        }
        if (callbacks.onScreenShake) callbacks.onScreenShake(6);
        if (Math.hypot(player.x - boss.x, player.y - boss.y) <= slamR + player.radius) {
          if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(boss.damage * 1.25, boss.x, boss.y, enemies);
        }
      }
      return;
    }

    // 普通追击走位（奶猴略带侧绕弧线，奶兔带弹跳感）
    var moveX = dirX;
    var moveY = dirY;
    if (cfg.attackType === 'orbit_throw' && dist < 240) {
      moveX = -dirY * boss.orbitSign * 0.75 + dirX * 0.35;
      moveY = dirX * boss.orbitSign * 0.75 + dirY * 0.35;
    }
    if (cfg.attackType === 'hop_volley') {
      boss.jumpHeight = Math.abs(Math.sin(boss.animPhase * 1.2)) * 22;
    }

    var spd = boss.speed * slowMult;
    boss.vx = moveX * spd;
    boss.vy = moveY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.85);

    // 触发各自专属技能
    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0 && dist < 760) {
      var atk = cfg.attackType;
      var aimAngle = Math.atan2(dy, dx);

      if (atk === 'charge' || atk === 'roll_crush' || atk === 'triple_charge') {
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.comboLeft = atk === 'triple_charge' ? 2 : 0;
        boss.state = 'windup';
        boss.stateTimer = cfg.chargeWindup || 0.8;
        spawnLineTelegraph(
          boss.x, boss.y, aimAngle,
          (cfg.chargeSpeed || 350) * (cfg.chargeDuration || 0.75),
          boss.radius * 1.7,
          boss.stateTimer
        );
      } else if (atk === 'leap_slam') {
        boss.actionTargetX = player.x + player.vx * 0.32;
        boss.actionTargetY = player.y + player.vy * 0.32;
        boss.state = 'windup';
        boss.stateTimer = cfg.leapWindup || 0.85;
        spawnCircleTelegraph(boss.actionTargetX, boss.actionTargetY, cfg.leapRadius || 96, boss.stateTimer + 0.56);
      } else if (atk === 'venom_spray') {
        var vc = cfg.projectileCount || 5;
        var vSpd = cfg.projectileSpeed || 245;
        for (var vi = 0; vi < vc; vi++) {
          var va = aimAngle + (vi - (vc - 1) * 0.5) * 0.24;
          spawnEnemyProjectile(
            boss.x, boss.y,
            Math.cos(va) * vSpd, Math.sin(va) * vSpd,
            boss.damage * 0.85, 8, '#A3E635', true, cfg.acidPoolDuration || 5.0
          );
        }
        // 在玩家附近直接喷出一滩毒液池
        spawnAcidPool(
          boss.x + dirX * Math.min(dist, 220),
          boss.y + dirY * Math.min(dist, 220),
          52, cfg.acidPoolDuration || 5.0, boss.damage * 0.75
        );
        boss.attackTimer = cfg.attackCooldown || 3.6;
      } else if (atk === 'hop_volley') {
        var rc = cfg.projectileCount || 8;
        var rSpd = cfg.projectileSpeed || 265;
        var baseA = Math.random() * TWO_PI;
        for (var ri = 0; ri < rc; ri++) {
          var ra = baseA + (TWO_PI / rc) * ri;
          spawnEnemyProjectile(boss.x, boss.y, Math.cos(ra) * rSpd, Math.sin(ra) * rSpd, boss.damage * 0.85, 7.5, '#FDE047', false);
        }
        boss.attackTimer = cfg.attackCooldown || 3.2;
      } else if (atk === 'orbit_throw') {
        var mc = cfg.projectileCount || 3;
        var mSpd = cfg.projectileSpeed || 290;
        for (var mi = 0; mi < mc; mi++) {
          var ma = aimAngle + (mi - 1) * 0.18;
          spawnEnemyProjectile(boss.x, boss.y, Math.cos(ma) * mSpd, Math.sin(ma) * mSpd, boss.damage * 0.9, 8.5, '#FBBF24', false);
        }
        boss.attackTimer = cfg.attackCooldown || 2.8;
      } else if (atk === 'sonic_fan') {
        var sc = cfg.projectileCount || 7;
        var sSpd = cfg.projectileSpeed || 275;
        for (var si = 0; si < sc; si++) {
          var sa = aimAngle + (si - (sc - 1) * 0.5) * 0.16;
          spawnEnemyProjectile(boss.x, boss.y, Math.cos(sa) * sSpd, Math.sin(sa) * sSpd, boss.damage * 0.85, 7.5, '#FB7185', false);
        }
        boss.attackTimer = cfg.attackCooldown || 3.4;
      } else if (atk === 'shock_ring') {
        spawnSonicWave(boss.x, boss.y, 230, (cfg.ringRadius || 155) * 1.45, boss.damage * 0.9, false, 8);
        boss.attackTimer = cfg.attackCooldown || 4.1;
      } else if (atk === 'summon_dash') {
        // 奶鼠极速侧冲并召唤虫群
        var waveCfg = getCurrentWave(elapsedSec);
        if (!finalBossSpawned) {
          var sumN = cfg.summonCount || 5;
          for (var sui = 0; sui < sumN; sui++) {
            var sang = (TWO_PI / sumN) * sui + Math.random() * 0.4;
            spawnMinion('ant', waveCfg, player, null, {
              x: boss.x + Math.cos(sang) * 46,
              y: boss.y + Math.sin(sang) * 46
            });
          }
        }
        boss.actionDirX = dirX;
        boss.actionDirY = dirY;
        boss.state = 'action';
        boss.stateTimer = 0.48;
      } else if (atk === 'dragon_breath') {
        // 奶龙 12 向旋转龙息 + 震荡龙威
        var dc = cfg.projectileCount || 12;
        var dSpd = cfg.projectileSpeed || 290;
        for (var di = 0; di < dc; di++) {
          var da = aimAngle + (TWO_PI / dc) * di;
          spawnEnemyProjectile(boss.x, boss.y, Math.cos(da) * dSpd, Math.sin(da) * dSpd, boss.damage * 0.9, 9.5, '#F97316', false);
        }
        spawnSonicWave(boss.x, boss.y, 260, 290, boss.damage * 0.95, false, 9);
        boss.attackTimer = cfg.attackCooldown || 3.4;
      } else {
        boss.attackTimer = 3.5;
      }
    }
  }

  /* ========================================================================
     6. 5 位和平彩蛋 Boss AI（绝不主动攻击，各自独特的游荡与逃跑策略）
     ======================================================================== */
  function updateEasterBoss(boss, dt, player) {
    var cfg = boss.cfg;
    var W = global.NaiwaWorld;
    var dx = boss.x - player.x;
    var dy = boss.y - player.y;
    var dist = Math.hypot(dx, dy) || 1;
    var detectR = cfg.fleeDetectRadius || 280;
    var slowMult = boss.slowTimer > 0 ? (1 - boss.slowAmount) : 1;

    boss.fleePhase += dt * 4.5;

    if (dist < detectR || boss.hitFlash > 0) {
      // 玩家靠近或攻击后，按各自性格惊慌逃跑！
      var awayAngle = Math.atan2(dy, dx);
      var fleeSpd = (cfg.fleeSpeed || 185) * slowMult;

      if (boss.typeId === 'naidan') {
        // 奶蛋：圆滚滚折线侧滑逃跑
        awayAngle += Math.sin(boss.fleePhase * 0.9) * 0.65;
      } else if (boss.typeId === 'naicha') {
        // 奶茶：S 形摇晃快溜，不时洒出奶油水珠粒子
        awayAngle += Math.sin(boss.fleePhase * 1.4) * 0.55;
        if (W && Math.random() < dt * 7) {
          W.spawnParticle({
            kind: 'dot', x: boss.x, y: boss.y,
            vx: randRange(-25, 25), vy: randRange(-25, 25),
            size: 3.5, color: '#FFF3B0', life: 0.35
          });
        }
      } else if (boss.typeId === 'sigmanai') {
        // 西格玛奶：高冷间歇突进式疾撤
        boss.fleeBurstTimer = (boss.fleeBurstTimer + dt) % 1.4;
        fleeSpd *= boss.fleeBurstTimer < 0.5 ? 1.28 : 0.82;
      } else if (boss.typeId === 'naishi') {
        // 奶屎：滑稽大角度随机变向扭动逃窜
        awayAngle += Math.sin(boss.fleePhase * 2.1) * 0.95;
        boss.jumpHeight = Math.abs(Math.sin(boss.fleePhase * 2)) * 12;
      }

      // 靠近世界边缘时自动向地图中心拐弯，避免被卡死在角落
      var dims = W ? W.getDimensions() : { width: 6000, height: 6000 };
      if (boss.x < 260 || boss.x > dims.width - 260 || boss.y < 260 || boss.y > dims.height - 260) {
        var toCenter = Math.atan2(dims.height * 0.5 - boss.y, dims.width * 0.5 - boss.x);
        awayAngle = awayAngle * 0.4 + toCenter * 0.6;
      }

      boss.vx = Math.cos(awayAngle) * fleeSpd;
      boss.vy = Math.sin(awayAngle) * fleeSpd;
    } else {
      // 和平悠闲游荡
      boss.jumpHeight = 0;
      boss.wanderTimer -= dt;
      if (boss.wanderTimer <= 0) {
        boss.wanderTimer = randRange(1.6, 3.6);
        boss.wanderAngle += randRange(-1.4, 1.4);
      }
      var wSpd = (cfg.wanderSpeed || 72) * slowMult;
      boss.vx = Math.cos(boss.wanderAngle) * wSpd;
      boss.vy = Math.sin(boss.wanderAngle) * wSpd;
    }

    boss.facing = boss.vx < -2 ? -1 : 1;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) W.resolveObstacleCollision(boss, boss.radius * 0.9);
  }

  /* ========================================================================
     7. 终极 Boss「大笑奶蛙」双阶段完整 AI
     - 一阶段：大笑声波 / 肚皮弹射 / 笑震落石
     - 二阶段（<50% HP）：全屏狂笑音波 + 酸液池 + 笑到肚子疼大吸力漩涡 + 狂笑自爆小蛙潮
     ======================================================================== */
  function updateFinalBoss(boss, dt, player, elapsedSec) {
    var cfg = boss.cfg;
    var pCfg = boss.phase === 2 ? cfg.phase2 : cfg.phase1;
    var W = global.NaiwaWorld;
    var A = global.NaiwaAudio;

    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;
    var dirX = dx / dist;
    var dirY = dy / dist;
    boss.facing = dx < 0 ? -1 : 1;

    if (boss.laughTimer > 0) boss.laughTimer = Math.max(0, boss.laughTimer - dt);
    var slowMult = boss.slowTimer > 0 ? (1 - boss.slowAmount * 0.6) : 1;

    // 1) 一阶段专属：【肚皮弹射】蓄力与高速弹射
    if (boss.state === 'belly_windup') {
      boss.stateTimer -= dt;
      boss.laughTimer = 0.5;
      if (boss.stateTimer <= 0) {
        boss.state = 'belly_bounce';
        boss.stateTimer = 0.78;
        if (A && A.playNaiwaLaugh) A.playNaiwaLaugh(boss.phase);
      }
      return;
    }

    if (boss.state === 'belly_bounce') {
      boss.stateTimer -= dt;
      var bounceSpd = 460 * slowMult;
      boss.vx = boss.bounceDirX * bounceSpd;
      boss.vy = boss.bounceDirY * bounceSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      if (W) {
        W.cutGrassInCircle(boss.x, boss.y, boss.radius * 1.2, elapsedSec);
        var hitWall = W.resolveObstacleCollision(boss, boss.radius * 0.88);
        if (hitWall) {
          boss.bounceDirX = -boss.bounceDirX;
          boss.bounceDirY = -boss.bounceDirY;
          if (callbacks.onScreenShake) callbacks.onScreenShake(7);
        }
      }
      if (boss.stateTimer <= 0) {
        if (W) W.spawnRing(boss.x, boss.y, 175, '#FFD447', 7, 0.38);
        if (callbacks.onScreenShake) callbacks.onScreenShake(8);
        if (boss.bouncesLeft > 0) {
          boss.bouncesLeft--;
          var bdx = player.x - boss.x;
          var bdy = player.y - boss.y;
          var bd = Math.hypot(bdx, bdy) || 1;
          boss.bounceDirX = bdx / bd;
          boss.bounceDirY = bdy / bd;
          boss.state = 'belly_windup';
          boss.stateTimer = 0.52;
          spawnLineTelegraph(boss.x, boss.y, Math.atan2(bdy, bdx), 360, boss.radius * 1.85, 0.52);
        } else {
          boss.state = 'chase';
        }
      }
      return;
    }

    // 2) 二阶段专属：【笑到肚子疼大吸力漩涡】持续原地颤抖吸人，结束爆裂声波
    if (boss.state === 'vortex') {
      boss.stateTimer -= dt;
      boss.laughTimer = 1.0;
      if (boss.stateTimer <= 0) {
        boss.state = 'chase';
        if (A && A.playNaiwaLaugh) A.playNaiwaLaugh(2);
        if (callbacks.onScreenShake) callbacks.onScreenShake(12);
        spawnSonicWave(boss.x, boss.y, pCfg.laughWaveSpeed * 1.08, pCfg.laughWaveMaxRadius, pCfg.laughWaveDamage, true, 14);
      }
      return;
    }

    // 常规压迫追击移动
    var spd = pCfg.speed * slowMult;
    boss.vx = dirX * spd;
    boss.vy = dirY * spd;
    boss.x += (boss.vx + boss.kbVx) * dt;
    boss.y += (boss.vy + boss.kbVy) * dt;
    if (W) {
      W.resolveObstacleCollision(boss, boss.radius * 0.85);
      W.cutGrassInCircle(boss.x, boss.y, boss.radius, elapsedSec);
    }

    // 技能 A：捂肚大笑声波（一阶段单环 / 二阶段极速二连全屏狂笑声波）
    boss.timers.laughWave -= dt;
    if (boss.timers.laughWave <= 0) {
      boss.timers.laughWave = pCfg.laughWaveCooldown;
      boss.laughTimer = boss.phase === 2 ? 1.5 : 1.1;
      if (A && A.playNaiwaLaugh) A.playNaiwaLaugh(boss.phase);
      if (callbacks.onScreenShake) callbacks.onScreenShake(boss.phase === 2 ? 10 : 6);

      spawnSonicWave(boss.x, boss.y, pCfg.laughWaveSpeed, pCfg.laughWaveMaxRadius, pCfg.laughWaveDamage, boss.phase === 2);
      if (boss.phase === 2) {
        // 二阶段额外发射一道不同步极速内环，形成高密度狂笑音波
        spawnSonicWave(boss.x, boss.y, pCfg.laughWaveSpeed * 0.74, pCfg.laughWaveMaxRadius * 0.95, pCfg.laughWaveDamage, true, 10);
      }
    }

    if (boss.phase === 1) {
      // 一阶段技能 B：【肚皮弹射】（连续 2 段弹射）
      boss.timers.bellyBounce -= dt;
      if (boss.timers.bellyBounce <= 0 && dist < 720) {
        boss.timers.bellyBounce = 7.2;
        boss.bounceDirX = dirX;
        boss.bounceDirY = dirY;
        boss.bouncesLeft = 1;
        boss.state = 'belly_windup';
        boss.stateTimer = 0.82;
        spawnLineTelegraph(boss.x, boss.y, Math.atan2(dy, dx), 370, boss.radius * 1.85, 0.82);
        return;
      }

      // 一阶段技能 C：【笑震落石】（红圈落石预警 + 震地爆炸）
      boss.timers.rockfall -= dt;
      if (boss.timers.rockfall <= 0) {
        boss.timers.rockfall = pCfg.acidRainCooldown || 5.4;
        boss.laughTimer = 0.9;
        var rockCount = pCfg.acidRainCount || 5;
        for (var rk = 0; rk < rockCount; rk++) {
          var rAng = Math.random() * TWO_PI;
          var rDist = rk === 0 ? 18 : randRange(65, 250);
          var tx = player.x + Math.cos(rAng) * rDist;
          var ty = player.y + Math.sin(rAng) * rDist;
          (function (rx, ry, rad, dmg) {
            spawnCircleTelegraph(rx, ry, rad, pCfg.acidWindup || 1.0, function () {
              if (W) {
                W.spawnRing(rx, ry, rad, '#F59E0B', 6, 0.34);
                W.spawnBurst(rx, ry, 10, '#D6D3D1', 165, 'dot');
                W.cutGrassInCircle(rx, ry, rad, elapsedSec);
              }
              if (callbacks.onScreenShake) callbacks.onScreenShake(5);
              if (Math.hypot(player.x - rx, player.y - ry) <= rad + player.radius * 0.7) {
                if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(dmg, rx, ry, enemies);
              }
            });
          })(tx, ty, pCfg.acidRadius || 58, pCfg.acidDamage || 24);
        }
      }
    } else {
      // 二阶段技能 B：【狂笑酸液池】（红圈预警后炸裂并残留大片沸腾酸液池）
      boss.timers.acidRain -= dt;
      if (boss.timers.acidRain <= 0) {
        boss.timers.acidRain = pCfg.acidRainCooldown || 3.9;
        var aCount = pCfg.acidRainCount || 8;
        for (var ai = 0; ai < aCount; ai++) {
          var aAng = Math.random() * TWO_PI;
          var aDist = ai === 0 ? 16 : randRange(75, 290);
          var ax = player.x + Math.cos(aAng) * aDist;
          var ay = player.y + Math.sin(aAng) * aDist;
          (function (px, py, rad, dmg, dur) {
            spawnCircleTelegraph(px, py, rad, pCfg.acidWindup || 0.85, function () {
              spawnAcidPool(px, py, rad, dur, dmg * 0.8);
              if (W) {
                W.spawnBurst(px, py, 8, '#A3E635', 140, 'dot');
                W.cutGrassInCircle(px, py, rad, elapsedSec);
              }
              if (Math.hypot(player.x - px, player.y - py) <= rad + player.radius * 0.7) {
                if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(dmg, px, py, enemies);
              }
            });
          })(ax, ay, pCfg.acidRadius || 64, pCfg.acidDamage || 26, pCfg.acidPoolDuration || 6.0);
        }
      }

      // 二阶段技能 C：【笑到肚子疼大吸力漩涡】
      boss.timers.vortex -= dt;
      if (boss.timers.vortex <= 0 && dist < 560) {
        boss.timers.vortex = 8.4;
        boss.state = 'vortex';
        boss.stateTimer = 2.6;
        spawnLaughVortex(boss, 2.6, 420, 175);
        if (A && A.playNaiwaLaugh) A.playNaiwaLaugh(2);
        if (callbacks.onScreenShake) callbacks.onScreenShake(9);
        return;
      }

      // 二阶段技能 D：【狂笑自爆小蛙潮】
      boss.timers.frogSwarm -= dt;
      if (boss.timers.frogSwarm <= 0) {
        boss.timers.frogSwarm = pCfg.summonCooldown || 6.2;
        var swarmN = Math.min(10, pCfg.summonCount || 8);
        for (var fi = 0; fi < swarmN; fi++) {
          spawnLaughFrogling(boss.x, boss.y, (TWO_PI / swarmN) * fi + Math.random() * 0.25);
        }
        if (W) W.spawnRing(boss.x, boss.y, 160, '#FACC15', 5, 0.35);
      }
    }
  }

  /* ========================================================================
     8. 普通小兵 AI 与互相分离推力（含投掷怪远程毒弹、自爆蜂/狂笑自爆小蛙爆炸）
     ======================================================================== */
  function explodeFroglingOrBee(mob, player, elapsedSec) {
    if (mob.dead) return;
    mob.dead = true;
    var rad = mob.explodeRadius || 66;
    var W = global.NaiwaWorld;
    if (W) {
      W.spawnRing(mob.x, mob.y, rad, '#FF6B4A', 5, 0.32);
      W.spawnBurst(mob.x, mob.y, 10, '#FACC15', 165, 'dot');
      W.cutGrassInCircle(mob.x, mob.y, rad, elapsedSec);
    }
    if (Math.hypot(player.x - mob.x, player.y - mob.y) <= rad + player.radius * 0.75) {
      if (global.NaiwaSkills) global.NaiwaSkills.damagePlayer(mob.damage, mob.x, mob.y, enemies);
    }
  }

  function updateMinion(mob, dt, player, elapsedSec) {
    var dx = player.x - mob.x;
    var dy = player.y - mob.y;
    var dist = Math.hypot(dx, dy) || 1;
    var slowMult = mob.slowTimer > 0 ? (1 - mob.slowAmount) : 1;
    var spd = mob.speed * slowMult;

    mob.vx = (dx / dist) * spd;
    mob.vy = (dy / dist) * spd;
    mob.facing = mob.vx < -2 ? -1 : 1;

    mob.x += (mob.vx + mob.kbVx) * dt;
    mob.y += (mob.vy + mob.kbVy) * dt;

    // 投掷怪（mantis）中距离抛射绿色毒针
    if (mob.typeId === 'mantis' && dist > 160 && dist < 440) {
      mob.attackCd -= dt;
      if (mob.attackCd <= 0) {
        mob.attackCd = randRange(3.2, 4.6);
        spawnEnemyProjectile(mob.x, mob.y, (dx / dist) * 215, (dy / dist) * 215, mob.damage * 0.85, 6, '#A3E635', false);
      }
    }

    // 二阶段狂笑自爆小蛙：贴近火柴人或倒计时结束立即自爆！
    if (mob.isLaughFrogling) {
      mob.fuseTimer -= dt;
      if (dist <= mob.radius + player.radius + 14 || mob.fuseTimer <= 0) {
        explodeFroglingOrBee(mob, player, elapsedSec);
        return;
      }
    }

    // 距离过远的普通小兵自动回收重刷在前方，防止卡在 6000×6000 地图另一端占满上限
    if (!mob.isLaughFrogling && dist > 1450) {
      mob.dead = true;
      return;
    }

    if (global.NaiwaWorld) {
      global.NaiwaWorld.resolveObstacleCollision(mob, mob.radius);
    }
  }

  /* ========================================================================
     9. 主更新入口（时间轴调度 + 实体更新 + 危险物判定）
     ======================================================================== */
  function update(dt, elapsedSec, player, viewRect) {
    if (!player || player.dead) return;
    var cfg = getCfg();
    var waveCfg = getCurrentWave(elapsedSec);

    // 1) 检查 12 生肖阶段 Boss 刷新时间轴（永不消失）
    var zodiacs = cfg.ZODIAC_BOSSES || [];
    for (var zi = 0; zi < zodiacs.length; zi++) {
      var zc = zodiacs[zi];
      if (!spawnedZodiacMap[zc.id] && elapsedSec >= zc.spawnTime) {
        spawnedZodiacMap[zc.id] = true;
        spawnZodiacBoss(zc, player, viewRect);
      }
    }

    // 2) 检查 5 位和平彩蛋 Boss 刷新时间轴（每 1.5~2 分钟 1 只）
    var easters = cfg.EASTER_BOSSES || [];
    for (var ei = 0; ei < easters.length; ei++) {
      var ec = easters[ei];
      if (!spawnedEasterMap[ec.id] && elapsedSec >= ec.spawnTime) {
        spawnedEasterMap[ec.id] = true;
        spawnEasterBoss(ec, player);
      }
    }

    // 3) 10:00 (600s) 停止刷普通小兵并降临终极 Boss「大笑奶蛙」
    var finalTime = (cfg.FINAL_BOSS && cfg.FINAL_BOSS.spawnTime) || 600;
    if (!finalBossSpawned && elapsedSec >= finalTime) {
      spawnFinalBoss(player);
    }

    // 4) 0~10:00 期间按波次节奏刷普通割草小兵（10:00 奶蛙降临后立即停止刷普通小兵！）
    if (!finalBossSpawned) {
      minionSpawnTimer -= dt;
      if (minionSpawnTimer <= 0) {
        minionSpawnTimer = waveCfg.spawnInterval || 0.6;
        var currentMinions = 0;
        for (var ci = 0; ci < enemies.length; ci++) {
          if (!enemies[ci].dead && !enemies[ci].isBoss) currentMinions++;
        }
        var maxMobs = waveCfg.maxMobs || 80;
        if (currentMinions < maxMobs) {
          var batch = Math.floor(randRange(waveCfg.batchMin || 1, (waveCfg.batchMax || 2) + 0.99));
          var pool = waveCfg.pool || ['slime'];
          for (var b = 0; b < batch && currentMinions < maxMobs; b++) {
            var pick = pool[Math.floor(Math.random() * pool.length)];
            spawnMinion(pick, waveCfg, player, viewRect);
            currentMinions++;
          }
        }
      }
    }

    // 5) 更新所有敌人 AI 与碰伤判定
    var i;
    for (i = enemies.length - 1; i >= 0; i--) {
      var en = enemies[i];
      if (en.dead) {
        enemies.splice(i, 1);
        continue;
      }

      en.animPhase += dt * 7;
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      if (en.slowTimer > 0) {
        en.slowTimer = Math.max(0, en.slowTimer - dt);
        if (en.slowTimer <= 0) en.slowAmount = 0;
      }
      var kbDecay = Math.pow(0.002, dt);
      en.kbVx *= kbDecay;
      en.kbVy *= kbDecay;

      if (en.bossCategory === 'final') {
        updateFinalBoss(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'zodiac') {
        updateZodiacBoss(en, dt, player, elapsedSec);
      } else if (en.bossCategory === 'easter') {
        updateEasterBoss(en, dt, player);
      } else {
        updateMinion(en, dt, player, elapsedSec);
      }

      if (en.dead) {
        enemies.splice(i, 1);
        continue;
      }

      // 敌我接触伤害判定（和平彩蛋 Boss 与腾空状态不造成接触伤害）
      if (!en.peaceful && (en.jumpHeight || 0) < 26 && en.damage > 0) {
        var touchR = (en.radius || 14) * 0.85 + player.radius;
        var tdx = player.x - en.x;
        var tdy = player.y - en.y;
        if (tdx * tdx + tdy * tdy <= touchR * touchR) {
          if (global.NaiwaSkills) {
            global.NaiwaSkills.damagePlayer(en.damage, en.x, en.y, enemies);
          }
        }
      }
    }

    // 6) 轻量化敌人防重叠分离（仅检查小步长邻近项，保持 60FPS）
    var count = enemies.length;
    for (i = 0; i < count; i++) {
      var a = enemies[i];
      if (a.dead) continue;
      for (var j = i + 1; j < count && j < i + 18; j++) {
        var b = enemies[j];
        if (b.dead) continue;
        var minD = (a.radius + b.radius) * 0.78;
        var sdx = b.x - a.x;
        var sdy = b.y - a.y;
        var d2 = sdx * sdx + sdy * sdy;
        if (d2 > 0.01 && d2 < minD * minD) {
          var d = Math.sqrt(d2);
          var overlap = (minD - d) * 0.32;
          var nx = sdx / d;
          var ny = sdy / d;
          var totalW = (a.weight || 1) + (b.weight || 1);
          var ra = (b.weight || 1) / totalW;
          var rb = (a.weight || 1) / totalW;
          a.x -= nx * overlap * ra;
          a.y -= ny * overlap * ra;
          b.x += nx * overlap * rb;
          b.y += ny * overlap * rb;
        }
      }
    }

    // 7) 更新红圈/红线预警
    for (i = telegraphs.length - 1; i >= 0; i--) {
      var tg = telegraphs[i];
      tg.timer -= dt;
      if (tg.timer <= 0) {
        if (tg.onComplete) tg.onComplete();
        telegraphs.splice(i, 1);
      }
    }

    // 8) 更新大笑声波环（精准环带碰撞判定）
    for (i = sonicWaves.length - 1; i >= 0; i--) {
      var sw = sonicWaves[i];
      sw.prevRadius = sw.radius;
      sw.radius += sw.speed * dt;
      if (sw.radius >= sw.maxRadius) {
        sonicWaves.splice(i, 1);
        continue;
      }
      if (!sw.hitPlayer) {
        var pd = Math.hypot(player.x - sw.x, player.y - sw.y);
        var band = (sw.thickness || 10) + player.radius * 0.85;
        if (pd >= sw.prevRadius - band && pd <= sw.radius + band) {
          sw.hitPlayer = true;
          if (global.NaiwaSkills) {
            global.NaiwaSkills.damagePlayer(sw.damage, sw.x, sw.y, enemies);
          }
        }
      }
    }

    // 9) 更新敌方投射物
    for (i = enemyProjectiles.length - 1; i >= 0; i--) {
      var ep = enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      if (ep.life <= 0) {
        if (ep.leavesAcid) spawnAcidPool(ep.x, ep.y, 44, ep.acidDur, ep.damage * 0.75);
        enemyProjectiles.splice(i, 1);
        continue;
      }
      var prr = ep.radius + player.radius * 0.85;
      var pdx = player.x - ep.x;
      var pdy = player.y - ep.y;
      if (pdx * pdx + pdy * pdy <= prr * prr) {
        if (global.NaiwaSkills) {
          global.NaiwaSkills.damagePlayer(ep.damage, ep.x, ep.y, enemies);
        }
        if (ep.leavesAcid) spawnAcidPool(ep.x, ep.y, 46, ep.acidDur, ep.damage * 0.75);
        enemyProjectiles.splice(i, 1);
      }
    }

    // 10) 更新酸液毒池
    for (i = acidPools.length - 1; i >= 0; i--) {
      var ap = acidPools[i];
      ap.timer -= dt;
      if (ap.timer <= 0) {
        acidPools.splice(i, 1);
        continue;
      }
      ap.tickTimer -= dt;
      if (ap.tickTimer <= 0) {
        ap.tickTimer = 0.45;
        var adx = player.x - ap.x;
        var ady = player.y - ap.y;
        var arr = ap.radius + player.radius * 0.5;
        if (adx * adx + ady * ady <= arr * arr) {
          if (global.NaiwaSkills) {
            global.NaiwaSkills.damagePlayer(ap.damage, ap.x, ap.y, enemies);
          }
        }
      }
    }

    // 11) 更新二阶段【笑到肚子疼大吸力漩涡】
    for (i = vortexes.length - 1; i >= 0; i--) {
      var vxObj = vortexes[i];
      vxObj.timer -= dt;
      if (vxObj.owner && !vxObj.owner.dead) {
        vxObj.x = vxObj.owner.x;
        vxObj.y = vxObj.owner.y;
      }
      if (vxObj.timer <= 0 || (vxObj.owner && vxObj.owner.dead)) {
        vortexes.splice(i, 1);
        continue;
      }
      var vdx = vxObj.x - player.x;
      var vdy = vxObj.y - player.y;
      var vDist = Math.hypot(vdx, vdy) || 1;
      if (vDist < vxObj.radius && vDist > 42) {
        var falloff = 1 - (vDist / vxObj.radius) * 0.45;
        var pull = vxObj.pullStrength * falloff * dt;
        player.x += (vdx / vDist) * pull;
        player.y += (vdy / vDist) * pull;
        if (global.NaiwaWorld) global.NaiwaWorld.resolveObstacleCollision(player, player.radius);
      }
    }
  }

  /* ========================================================================
     10. 分层渲染接口（地面危险层 / 敌人主体层 / 空中弹幕与声波层）
     ======================================================================== */
  function renderGroundHazards(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    var i;

    // 酸液池
    for (i = 0; i < acidPools.length; i++) {
      var ap = acidPools[i];
      if (ap.x + ap.radius < camX || ap.x - ap.radius > camX + viewW ||
          ap.y + ap.radius < camY || ap.y - ap.radius > camY + viewH) continue;
      if (R && R.drawAcidPool) R.drawAcidPool(ctx, ap, time);
    }

    // 二阶段【笑到肚子疼大吸力漩涡】旋转气流特效
    for (i = 0; i < vortexes.length; i++) {
      var v = vortexes[i];
      var alpha = Math.min(1, v.timer / 0.45);
      ctx.save();
      ctx.globalAlpha = alpha * 0.78;
      ctx.translate(v.x, v.y);

      var vg = ctx.createRadialGradient(0, 0, 26, 0, 0, v.radius);
      vg.addColorStop(0, 'rgba(255, 42, 95, 0.34)');
      vg.addColorStop(0.58, 'rgba(255, 212, 71, 0.16)');
      vg.addColorStop(1, 'rgba(255, 42, 95, 0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius, 0, TWO_PI);
      ctx.fill();

      // 旋转吸入螺旋线
      ctx.rotate(-time * 5.2);
      ctx.strokeStyle = 'rgba(255, 232, 138, 0.72)';
      ctx.lineWidth = 3;
      for (var arm = 0; arm < 5; arm++) {
        ctx.rotate(TWO_PI / 5);
        ctx.beginPath();
        for (var s = 0; s <= 12; s++) {
          var frac = s / 12;
          var r = v.radius * (1 - frac * 0.85);
          var ang = frac * 2.1;
          var sx = Math.cos(ang) * r;
          var sy = Math.sin(ang) * r;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 红圈/红线预警
    for (i = 0; i < telegraphs.length; i++) {
      if (R && R.drawTelegraph) R.drawTelegraph(ctx, telegraphs[i]);
    }
  }

  function renderEnemies(ctx, camX, camY, viewW, viewH, time) {
    var R = global.NaiwaRenderer;
    if (!R) return;

    var pad = 110;
    var minX = camX - pad;
    var maxX = camX + viewW + pad;
    var minY = camY - pad;
    var maxY = camY + viewH + pad;

    var visible = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.dead) continue;
      if (e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
      visible.push(e);
    }

    visible.sort(function (a, b) { return a.y - b.y; });

    for (var v = 0; v < visible.length; v++) {
      var en = visible[v];
      if (en.isBoss) {
        R.drawBoss(ctx, en, time);
      } else {
        R.drawMinion(ctx, en, time);
        // 狂笑自爆小蛙额外红色自爆预警环
        if (en.isLaughFrogling) {
          ctx.save();
          ctx.strokeStyle = Math.sin(time * 24) > 0 ? 'rgba(255, 68, 68, 0.88)' : 'rgba(255, 224, 102, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(en.x, en.y, en.radius + 5, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function renderAirHazards(ctx, camX, camY, viewW, viewH) {
    var R = global.NaiwaRenderer;
    if (!R) return;
    var i;

    for (i = 0; i < enemyProjectiles.length; i++) {
      var ep = enemyProjectiles[i];
      if (ep.x < camX - 30 || ep.x > camX + viewW + 30 ||
          ep.y < camY - 30 || ep.y > camY + viewH + 30) continue;
      R.drawEnemyProjectile(ctx, ep);
    }

    for (i = 0; i < sonicWaves.length; i++) {
      R.drawSonicWave(ctx, sonicWaves[i]);
    }
  }

  /* ========================================================================
     11. 状态查询接口（供 HUD / 指示器 / 技能系统读取）
     ======================================================================== */
  function getAllEnemies() {
    return enemies;
  }

  function getActiveBosses() {
    var list = [];
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i].isBoss) {
        list.push(enemies[i]);
      }
    }
    return list;
  }

  function getFinalBoss() {
    return (finalBoss && !finalBoss.dead) ? finalBoss : null;
  }

  function getStats() {
    return {
      kills: stats.kills,
      zodiacDefeated: stats.zodiacDefeated,
      easterDefeated: stats.easterDefeated,
      finalBossSpawned: finalBossSpawned,
      finalBossDefeated: finalBossDefeated
    };
  }

  global.NaiwaEnemies = {
    reset: reset,
    update: update,
    damageEnemy: damageEnemy,
    triggerClearBomb: triggerClearBomb,
    renderGroundHazards: renderGroundHazards,
    renderEnemies: renderEnemies,
    renderAirHazards: renderAirHazards,
    getAllEnemies: getAllEnemies,
    getActiveBosses: getActiveBosses,
    getFinalBoss: getFinalBoss,
    getCurrentWave: getCurrentWave,
    getStats: getStats
  };
})(window);
