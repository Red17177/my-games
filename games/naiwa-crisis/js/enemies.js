/* ==========================================================================
   《奶蛙危机》高杀伤力小怪、10 轮纯波次递进与 Boss 炮弹战系统 (js/enemies.js)
   - 纯波次状态机：WAVE_SWARM -> BOSS_INTRO -> BOSS_FIGHT -> WAVE_CLEAR_DELAY -> 下一轮
     （严格击败当前轮阶段 Boss 后才进入 4 秒喘息补给倒计时，绝不按计时叠刷 Boss）
   - 阶段 Boss 炮弹战（可被可乐罐/牛奶盒/布丁墙阻挡，也能引爆红可乐罐）：
     Boss 1 奶象王 / Boss 2 奶蛙三角龙（正面头盾55%减伤）/ Boss 3 奶蛙翼龙王 /
     Boss 4 大笑奶蛙初登场（finale-laugh.mp3 + 0血狂笑撤退不结算胜利）/
     Boss 5 奶蛙剑龙 / Boss 6 奶蛙甲龙 / Boss 7 奶蛙始祖鸟王 / Boss 8 奶蛙猛犸象 /
     第 9 轮 精英围城大考 /
     第 10 轮 终极决战（大笑奶蛙回归 + 橘子河马 hippo + 袋鼠 kangaroo）
   - 全局挂载于 window.CrisisEnemies，零 ES Module，零高斯模糊
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.CrisisConfig || {};
  var TWO_PI = Math.PI * 2;

  var enemies = [];
  var enemyProjectiles = [];
  var waveNumber = 1;
  var waveState = 'IDLE'; // 'WAVE_SWARM' | 'BOSS_INTRO' | 'BOSS_FIGHT' | 'WAVE_CLEAR_DELAY' | 'VICTORY'
  var stateTimer = 0;
  var spawnTimer = 0;
  var spawnedInWave = 0;
  var killedInWave = 0;
  var waveTotalMobs = 0;
  var bossTriggeredInWave = false;
  var trioSummoned = false;
  var nextEnemyId = 1;
  var nextProjId = 1;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getWaveCfg(waveIdx) {
    var waves = CFG.WAVES || [];
    var idx = clamp((waveIdx || 1) - 1, 0, Math.max(0, waves.length - 1));
    return waves[idx] || {
      wave: waveIdx || 1,
      title: '零食广场守卫战',
      subtitle: '击败阶段 Boss 获取巨额经验核！',
      mobCount: 16,
      spawnInterval: 1.1,
      maxConcurrent: 12,
      hpMult: 1.0,
      dmgMult: 1.0,
      pool: [{ id: 'daidai_frog', weight: 100 }],
      bossIds: ['boss_elephant_king'],
      clearExpRatio: 1.2,
      unlockWeapon: null
    };
  }

  function pickMobIdFromPool(pool) {
    if (!pool || !pool.length) return 'daidai_frog';
    var total = 0;
    for (var i = 0; i < pool.length; i++) total += (pool[i].weight || 1);
    var r = Math.random() * total;
    for (var j = 0; j < pool.length; j++) {
      r -= (pool[j].weight || 1);
      if (r <= 0) return pool[j].id;
    }
    return pool[0].id;
  }

  function pickSpawnPoint(player, isBoss) {
    var mapApi = global.CrisisMap;
    var gates = mapApi ? mapApi.getSpawnGates() : [];
    if (!gates.length) {
      return { x: 1000, y: 90, dirX: 0, dirY: 1 };
    }

    // 挑选距离玩家较远的出怪口，避免贴脸刷怪
    var candidates = [];
    for (var i = 0; i < gates.length; i++) {
      var g = gates[i];
      var d = player ? Math.hypot(g.x - player.x, g.y - player.y) : 600;
      candidates.push({ gate: g, dist: d });
    }
    candidates.sort(function (a, b) { return b.dist - a.dist; });

    var pickIdx = isBoss
      ? 0
      : Math.floor(Math.random() * Math.min(3, candidates.length));
    var chosen = candidates[pickIdx].gate;

    var jitter = isBoss ? 26 : 64;
    var jx = chosen.dirY !== 0 ? (Math.random() - 0.5) * jitter * 2 : chosen.dirX * 18;
    var jy = chosen.dirX !== 0 ? (Math.random() - 0.5) * jitter * 2 : chosen.dirY * 18;

    return {
      x: clamp(chosen.x + jx, 64, (mapApi ? mapApi.width : 2000) - 64),
      y: clamp(chosen.y + jy, 64, (mapApi ? mapApi.height : 1440) - 64),
      dirX: chosen.dirX,
      dirY: chosen.dirY
    };
  }

  /* ========================================================================
     1. 生成高威慑小怪 & 阶段 Boss
     ======================================================================== */

  function spawnMob(mobId, waveCfg, player, forceElite) {
    var def = (CFG.MOBS && CFG.MOBS[mobId]) || {
      id: 'daidai_frog',
      spriteId: 'daidai_frog',
      name: '呆呆奶蛙',
      hp: 62,
      damage: 16,
      speed: 128,
      radius: 20,
      exp: 4,
      score: 30,
      attackType: 'melee',
      attackRange: 30,
      attackCooldown: 0.85,
      mass: 1.0
    };

    var isElite = forceElite !== undefined
      ? !!forceElite
      : (Math.random() < (waveCfg.eliteChance || 0));

    var hpMult = (waveCfg.hpMult || 1.0) * (isElite ? 1.85 : 1.0);
    var dmgMult = (waveCfg.dmgMult || 1.0) * (isElite ? 1.28 : 1.0);
    var sp = pickSpawnPoint(player, false);

    var mob = {
      id: nextEnemyId++,
      kind: 'mob',
      mobId: def.id,
      spriteId: def.spriteId || def.id,
      name: (isElite ? '精英·' : '') + def.name,
      isBoss: false,
      isElite: isElite,
      hp: Math.round(def.hp * hpMult),
      maxHp: Math.round(def.hp * hpMult),
      damage: Math.round(def.damage * dmgMult),
      speed: def.speed * (isElite ? 1.12 : (0.95 + Math.random() * 0.12)),
      radius: Math.round(def.radius * (isElite ? 1.18 : 1.0)),
      exp: Math.min(10, Math.max(4, Math.round((def.exp || 5) * (isElite ? 1.4 : 1.0)))),
      score: Math.round((def.score || 35) * (isElite ? 1.8 : 1.0)),
      mass: (def.mass || 1.0) * (isElite ? 1.4 : 1.0),

      x: sp.x,
      y: sp.y,
      vx: sp.dirX * 40,
      vy: sp.dirY * 40,
      facing: sp.dirX < 0 ? -1 : 1,
      movePhase: Math.random() * TWO_PI,
      hitFlash: 0,
      staggerTimer: 0,
      dead: false,

      attackType: def.attackType || 'melee',
      attackRange: def.attackRange || 30,
      chargeRange: def.chargeRange || 260,
      chargeSpeed: def.chargeSpeed || 245,
      projectileSpeed: def.projectileSpeed || 380,
      attackCooldown: def.attackCooldown || 1.0,
      aiTimer: 0.4 + Math.random() * 0.8,
      aiState: 'chase', // 'chase' | 'windup' | 'charge' | 'recover'
      stateTime: 0,
      aimAngle: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1
    };

    enemies.push(mob);
    return mob;
  }

  function spawnBoss(bossId, player, customPos) {
    var def = CFG.BOSSES && CFG.BOSSES[bossId];
    if (!def) return null;

    var sp = customPos || pickSpawnPoint(player, true);
    var isLaughing = (def.spriteId === 'laughing_naiwa');

    var boss = {
      id: nextEnemyId++,
      kind: 'boss',
      bossId: def.id,
      spriteId: def.spriteId,
      name: def.name,
      title: def.title || def.name,
      desc: def.desc || '',
      isBoss: true,
      isElite: false,
      crown: !!def.crown,

      hp: def.hp,
      maxHp: def.hp,
      damage: def.damage,
      speed: def.speed,
      radius: def.radius,
      score: def.score || 1500,
      expRatio: def.expRatio || 1.25,
      unlockWeapon: def.unlockWeapon || null,
      playLaughAudio: !!def.playLaughAudio,
      enragedAudio: !!def.enragedAudio,
      playKangarooOnHit: !!def.playKangarooOnHit,
      mass: def.mass || 8.5,
      skills: (def.skills || []).slice(),

      x: sp.x,
      y: sp.y,
      vx: 0,
      vy: 0,
      facing: player && player.x < sp.x ? -1 : 1,
      movePhase: 0,
      hitFlash: 0,
      staggerTimer: 0,
      dead: false,

      // 特殊机制状态
      isLaughing: isLaughing,
      laughPhase: 0,
      laughBurst: isLaughing ? 0.85 : 0,
      shellShieldTimer: 0,
      shellCooldown: 5.5,
      orbitDir: 1,
      skillIndex: 0,
      aiState: 'move', // 'move' | 'telegraph' | 'action' | 'recover'
      aiTimer: 1.35,
      stateTime: 0,
      aimAngle: 0,
      dashVx: 0,
      dashVy: 0,
      burstShotsLeft: 0,
      burstInterval: 0
    };

    enemies.push(boss);

    if (boss.playLaughAudio && global.CrisisAudio) {
      global.CrisisAudio.playLaugh({
        loop: true,
        isFinale: !!boss.enragedAudio,
        restart: true,
        force: true
      });
    }

    return boss;
  }

  /* ========================================================================
     2. 波次状态机流转
     ======================================================================== */

  function startWave(waveIdx, player, context) {
    waveNumber = clamp(waveIdx || 1, 1, (CFG.WAVES && CFG.WAVES.length) || 10);
    var wCfg = getWaveCfg(waveNumber);

    waveState = 'WAVE_SWARM';
    stateTimer = 0;
    spawnTimer = 0.35;
    spawnedInWave = 0;
    killedInWave = 0;
    waveTotalMobs = wCfg.mobCount || 18;
    bossTriggeredInWave = false;
    trioSummoned = false;

    if (context && typeof context.onBanner === 'function') {
      context.onBanner(
        'WAVE ' + waveNumber + ' / 10',
        '第 ' + waveNumber + ' 轮 · ' + wCfg.title,
        wCfg.subtitle,
        waveNumber === 10 ? 'boss' : 'warning'
      );
    }
  }

  function triggerWaveBoss(wCfg, player, context) {
    bossTriggeredInWave = true;
    var bossIds = wCfg.bossIds || [];
    if (!bossIds.length) return;

    waveState = 'BOSS_INTRO';
    stateTimer = 1.45;

    var mainBossId = bossIds[0];
    var mainBoss = spawnBoss(mainBossId, player);

    if (global.CrisisAudio) {
      global.CrisisAudio.playBossWarning();
    }
    if (context && typeof context.addShake === 'function') {
      context.addShake(9);
    }
    if (context && typeof context.onBanner === 'function' && mainBoss) {
      context.onBanner(
        waveNumber === 10 ? 'FINAL BOSS' : 'BOSS 降临',
        mainBoss.title,
        mainBoss.desc,
        'boss'
      );
    }
  }

  function summonFinalTrioBrothers(mainBoss, player, context) {
    if (trioSummoned) return;
    trioSummoned = true;

    var mapW = global.CrisisMap ? global.CrisisMap.width : 2000;
    var mapH = global.CrisisMap ? global.CrisisMap.height : 1440;
    var cx = mainBoss ? mainBoss.x : 1000;
    var cy = mainBoss ? mainBoss.y : 360;

    var hippoPos = {
      x: clamp(cx - 170, 120, mapW - 120),
      y: clamp(cy + 40, 120, mapH - 120)
    };
    var kangarooPos = {
      x: clamp(cx + 170, 120, mapW - 120),
      y: clamp(cy + 40, 120, mapH - 120)
    };

    var hippo = spawnBoss('boss_hippo', player, hippoPos);
    var kangaroo = spawnBoss('boss_daishu', player, kangarooPos);

    if (global.CrisisWeapons) {
      if (hippo) global.CrisisWeapons.spawnBurstParticles(hippo.x, hippo.y, 18, ['#fb923c', '#fde047', '#ffffff'], 80, 240, 4, 8, 0.45);
      if (kangaroo) global.CrisisWeapons.spawnBurstParticles(kangaroo.x, kangaroo.y, 18, ['#f472b6', '#fde047', '#ffffff'], 80, 240, 4, 8, 0.45);
    }
    if (context && typeof context.addShake === 'function') {
      context.addShake(11);
    }
    if (context && typeof context.onBanner === 'function') {
      context.onBanner(
        '三兄弟集结',
        '大笑奶蛙召唤了「橘子河马」与「袋鼠」！',
        '警惕头顶小橘子爆裂炮弹与追踪袋鼠音波！',
        'boss'
      );
    }
  }

  function dropBossRewards(boss, wCfg, player, context) {
    var mapApi = global.CrisisMap;
    var bx = boss ? boss.x : (player ? player.x + 80 : 1000);
    var by = boss ? boss.y : (player ? player.y : 720);

    // 1) 超大金色升级经验核（按当前级所需经验的 115%~160% 发放，稳定连升 1~2 级）
    var curLv = (player && player.level) || 1;
    var needExp = CFG.getExpForLevel ? CFG.getExpForLevel(curLv) : 140;
    var ratio = (boss && boss.expRatio) || (wCfg && wCfg.clearExpRatio) || 1.25;
    var expReward = Math.max(80, Math.round(needExp * ratio));

    if (mapApi) {
      mapApi.spawnPickup(bx, by, 'exp_core', {
        value: expReward,
        label: '+' + expReward + ' EXP'
      });

      // 补给弹药与回血
      mapApi.spawnPickup(bx - 42, by + 26, 'ammo', { value: 1 });
      mapApi.spawnPickup(bx + 42, by + 26, 'heal', { value: 48 });
    }

    // 2) 解锁新零食武器（第 1~6 轮阶段 Boss 击败必解锁下一把武器 + 补满弹药）
    var unlockId = (boss && boss.unlockWeapon) || (wCfg && wCfg.unlockWeapon) || null;
    if (unlockId && global.CrisisWeapons) {
      var newlyUnlocked = global.CrisisWeapons.unlockWeapon(unlockId, true);
      global.CrisisWeapons.addCrateAmmo(0.65);
      var wDef = global.CrisisWeapons.getWeaponDef(unlockId);
      if (wDef && context && typeof context.onBanner === 'function') {
        context.onBanner(
          newlyUnlocked ? '新武器解锁' : '弹药补给',
          '解锁零食武器：【' + wDef.name + '】！',
          wDef.desc,
          'unlock'
        );
      }
    } else if (global.CrisisWeapons) {
      global.CrisisWeapons.addCrateAmmo(0.55);
    }
  }

  function handleBossDeath(boss, wCfg, player, context) {
    if (global.CrisisWeapons) {
      global.CrisisWeapons.spawnBurstParticles(
        boss.x,
        boss.y,
        32,
        ['#ffd447', '#ff9224', '#ffffff', '#f87171'],
        100,
        360,
        4,
        10,
        0.58
      );
    }
    if (context && typeof context.addShake === 'function') {
      context.addShake(13);
    }
    if (context && typeof context.addScore === 'function') {
      context.addScore(boss.score || 1500);
    }

    // 第 4 轮大笑奶蛙初登场：0 血时不触发胜利，播狂笑撤退特效与横幅！
    if (boss.bossId === 'boss_laughing_debut') {
      if (global.CrisisAudio) {
        global.CrisisAudio.stopLaugh();
        global.CrisisAudio.playLaugh({ loop: false, restart: true, rate: 1.16, force: true });
      }
      if (context && typeof context.onBanner === 'function') {
        context.onBanner(
          '狂笑撤退！',
          '哈哈哈！热身结束，最终轮带我两个好兄弟再来收拾你！',
          '大笑奶蛙遁走，掉落巨额经验核与【脆片手雷】！',
          'unlock'
        );
      }
      dropBossRewards(boss, wCfg, player, context);
      return;
    }

    // 第 10 轮终极大笑奶蛙若倒下时两位兄弟尚未召唤（防止秒杀跳过），立即补召
    if (boss.bossId === 'boss_laughing_finale' && !trioSummoned) {
      summonFinalTrioBrothers(boss, player, context);
    }

    // 若本轮所有 Boss 都已击败，停止笑声循环并掉落巨额奖励
    var remainingBosses = countAliveBosses();
    if (remainingBosses === 0) {
      if (global.CrisisAudio) {
        global.CrisisAudio.stopLaugh();
        global.CrisisAudio.playBossDefeat();
      }
      dropBossRewards(boss, wCfg, player, context);
    } else {
      // 终局三兄弟击杀其中一员，掉落中型经验核与补给
      if (global.CrisisAudio) global.CrisisAudio.playBossDefeat();
      if (global.CrisisMap) {
        var curLv = (player && player.level) || 1;
        var needExp = CFG.getExpForLevel ? CFG.getExpForLevel(curLv) : 400;
        global.CrisisMap.spawnPickup(boss.x, boss.y, 'exp_core', {
          value: Math.round(needExp * 0.45)
        });
        global.CrisisMap.spawnPickup(boss.x + 28, boss.y, 'heal', { value: 42 });
      }
    }
  }

  function countAliveBosses() {
    var n = 0;
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i].hp > 0 && enemies[i].isBoss) n++;
    }
    return n;
  }

  function countAliveMobs() {
    var n = 0;
    for (var i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead && enemies[i].hp > 0 && !enemies[i].isBoss) n++;
    }
    return n;
  }

  /* ========================================================================
     3. 敌方炮弹发射与更新（可被可乐罐/牛奶盒/布丁墙阻挡，可引爆红可乐罐）
     ======================================================================== */

  function spawnEnemyProjectile(opts) {
    enemyProjectiles.push({
      id: nextProjId++,
      kind: opts.kind || 'milk_bolt', // 'milk_bolt' | 'water_ball' | 'rock_milk' | 'wind_bolt' | 'laugh_orb' | 'spike_bolt' | 'frost_heavy' | 'orange_bomb' | 'sonic_wave'
      x: opts.x,
      y: opts.y,
      vx: opts.vx,
      vy: opts.vy,
      angle: Math.atan2(opts.vy, opts.vx),
      radius: opts.radius || 8,
      damage: opts.damage || 22,
      wallDamage: opts.wallDamage || opts.damage || 28,
      life: opts.life || 2.8,
      maxLife: opts.life || 2.8,
      color: opts.color || '#ef4444',
      coreColor: opts.coreColor || '#fef08a',
      homing: opts.homing || 0,
      invertsControl: !!opts.invertsControl,
      playsKangarooAudio: !!opts.playsKangarooAudio,
      explodeRadius: opts.explodeRadius || 0,
      splitCount: opts.splitCount || 0,
      targetX: opts.targetX || 0,
      targetY: opts.targetY || 0,
      hasTargetPoint: !!opts.hasTargetPoint
    });
  }

  function fireRadialRing(x, y, count, speed, baseAngle, opts) {
    for (var i = 0; i < count; i++) {
      var a = baseAngle + (i / count) * TWO_PI;
      var p = {};
      for (var k in opts) {
        if (Object.prototype.hasOwnProperty.call(opts, k)) p[k] = opts[k];
      }
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed;
      spawnEnemyProjectile(p);
    }
  }

  function fireFanVolley(x, y, centerAngle, count, spread, speed, opts) {
    for (var i = 0; i < count; i++) {
      var frac = count > 1 ? (i / (count - 1) - 0.5) : 0;
      var a = centerAngle + frac * spread;
      var p = {};
      for (var k in opts) {
        if (Object.prototype.hasOwnProperty.call(opts, k)) p[k] = opts[k];
      }
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed;
      spawnEnemyProjectile(p);
    }
  }

  function triggerOrangeBombBurst(proj, context) {
    var blastR = proj.explodeRadius || 115;
    if (global.CrisisWeapons) {
      global.CrisisWeapons.spawnBurstParticles(
        proj.x,
        proj.y,
        16,
        ['#fb923c', '#f97316', '#fde047', '#ffffff'],
        70,
        240,
        3.5,
        7.5,
        0.40
      );
    }
    var player = context && context.player;
    if (player && player.hp > 0) {
      var dist = Math.hypot(player.x - proj.x, player.y - proj.y);
      if (dist <= blastR + (player.radius || 20)) {
        if (context && typeof context.damagePlayer === 'function') {
          context.damagePlayer(proj.damage, { sourceX: proj.x, sourceY: proj.y, kind: 'orange_bomb' });
        }
      }
    }
    // 裂开 6 颗小橘子籽弹幕（依然受掩体阻挡）
    if (proj.splitCount > 0) {
      fireRadialRing(proj.x, proj.y, proj.splitCount, 330, Math.random() * TWO_PI, {
        kind: 'milk_bolt',
        radius: 6,
        damage: Math.round(proj.damage * 0.58),
        life: 1.5,
        color: '#f97316',
        coreColor: '#fef08a'
      });
    }
  }

  function updateEnemyProjectiles(dt, context) {
    var mapApi = global.CrisisMap;
    var player = context && context.player;

    for (var i = enemyProjectiles.length - 1; i >= 0; i--) {
      var p = enemyProjectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.explodeRadius > 0) triggerOrangeBombBurst(p, context);
        enemyProjectiles.splice(i, 1);
        continue;
      }

      // 轻度追踪（袋鼠音波炮弹）
      if (p.homing > 0 && player && player.hp > 0) {
        var desired = Math.atan2(player.y - p.y, player.x - p.x);
        var cur = Math.atan2(p.vy, p.vx);
        var diff = desired - cur;
        while (diff > Math.PI) diff -= TWO_PI;
        while (diff < -Math.PI) diff += TWO_PI;
        var turn = clamp(diff, -p.homing * dt, p.homing * dt);
        var spd = Math.hypot(p.vx, p.vy);
        var nextA = cur + turn;
        p.vx = Math.cos(nextA) * spd;
        p.vy = Math.sin(nextA) * spd;
        p.angle = nextA;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // 小橘子爆裂炮弹抵达落点
      if (p.hasTargetPoint && Math.hypot(p.targetX - p.x, p.targetY - p.y) <= 18) {
        triggerOrangeBombBurst(p, context);
        enemyProjectiles.splice(i, 1);
        continue;
      }

      // 1) 可乐罐掩体、牛奶盒、饼干墙阻挡 Boss/小怪炮弹！
      if (mapApi && mapApi.hitStaticObstacle(p.x, p.y, p.radius)) {
        if (global.CrisisWeapons) {
          global.CrisisWeapons.spawnBurstParticles(p.x, p.y, 5, [p.color, '#ffffff'], 40, 140, 2.5, 4.5, 0.22);
        }
        enemyProjectiles.splice(i, 1);
        continue;
      }

      // 2) 焦糖布丁路障硬抗炮弹并扣耐久！
      if (mapApi) {
        var pw = mapApi.hitPuddingWall(p.x, p.y, p.radius);
        if (pw) {
          if (global.CrisisWeapons) {
            global.CrisisWeapons.damagePuddingWall(pw, p.wallDamage || p.damage);
          } else {
            pw.hp -= (p.wallDamage || p.damage);
          }
          enemyProjectiles.splice(i, 1);
          continue;
        }
      }

      // 3) 打中场上红可乐炸弹罐直接引爆！
      if (global.CrisisWeapons && global.CrisisWeapons.onEnemyProjectileHitBarrel(p, context)) {
        enemyProjectiles.splice(i, 1);
        continue;
      }

      // 4) 命中主角检测
      if (player && player.hp > 0) {
        var dx = player.x - p.x;
        var dy = player.y - p.y;
        var hitR = (player.radius || 20) + p.radius - 2;
        if (dx * dx + dy * dy <= hitR * hitR) {
          if (p.explodeRadius > 0) {
            triggerOrangeBombBurst(p, context);
          } else if (context && typeof context.damagePlayer === 'function') {
            var hitLanded = context.damagePlayer(p.damage, {
              sourceX: p.x,
              sourceY: p.y,
              kind: p.kind,
              invertsControl: p.invertsControl
            });
            // 袋鼠音波原声：仅在袋鼠音波有效命中主角时播放！
            if (hitLanded && p.playsKangarooAudio && global.CrisisAudio) {
              global.CrisisAudio.playKangarooHit();
            }
          }
          if (global.CrisisWeapons) {
            global.CrisisWeapons.spawnBurstParticles(p.x, p.y, 6, [p.color, p.coreColor], 50, 160, 2.5, 5, 0.24);
          }
          enemyProjectiles.splice(i, 1);
        }
      }
    }
  }

  /* ========================================================================
     4. 小怪 AI 更新
     ======================================================================== */

  function updateMob(m, dt, player, context) {
    var mapApi = global.CrisisMap;
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 6);
    if (m.staggerTimer > 0) {
      m.staggerTimer = Math.max(0, m.staggerTimer - dt);
      m.vx *= Math.max(0, 1 - dt * 10);
      m.vy *= Math.max(0, 1 - dt * 10);
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (mapApi) mapApi.resolveCircleObstacleCollision(m, { allowGateZone: true });
      return;
    }

    m.aiTimer = Math.max(0, m.aiTimer - dt);
    if (!player || player.hp <= 0) return;

    var dx = player.x - m.x;
    var dy = player.y - m.y;
    var dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 2) m.facing = dx >= 0 ? 1 : -1;

    var flow = mapApi
      ? mapApi.getFlowDirection(m.x, m.y, player.x, player.y, m.radius)
      : { x: dx / Math.max(1, dist), y: dy / Math.max(1, dist) };

    var desiredVx = flow.x * m.speed;
    var desiredVy = flow.y * m.speed;

    if (m.attackType === 'charger') {
      // 小奶象：中距离蓄力短冲
      if (m.aiState === 'chase') {
        if (dist < m.chargeRange && m.aiTimer <= 0 && mapApi && !mapApi.segmentHitsStaticCover(m.x, m.y, player.x, player.y, m.radius * 0.5)) {
          m.aiState = 'windup';
          m.stateTime = 0.42;
          m.aimAngle = Math.atan2(dy, dx);
        }
      } else if (m.aiState === 'windup') {
        m.stateTime -= dt;
        desiredVx = -Math.cos(m.aimAngle) * 28;
        desiredVy = -Math.sin(m.aimAngle) * 28;
        if (m.stateTime <= 0) {
          m.aiState = 'charge';
          m.stateTime = 0.48;
          m.vx = Math.cos(m.aimAngle) * m.chargeSpeed;
          m.vy = Math.sin(m.aimAngle) * m.chargeSpeed;
        }
      } else if (m.aiState === 'charge') {
        m.stateTime -= dt;
        desiredVx = Math.cos(m.aimAngle) * m.chargeSpeed;
        desiredVy = Math.sin(m.aimAngle) * m.chargeSpeed;
        if (m.stateTime <= 0) {
          m.aiState = 'chase';
          m.aiTimer = m.attackCooldown;
        }
      }
    } else if (m.attackType === 'ranged' || m.attackType === 'burst_ranged') {
      // 翼龙 & 始祖鸟：中远距离侧移走位 + 发射高威慑弹幕
      var hasLine = mapApi ? !mapApi.segmentHitsStaticCover(m.x, m.y, player.x, player.y, 6) : true;
      if (dist < m.attackRange * 0.86 && hasLine) {
        var perpX = -flow.y * m.strafeDir;
        var perpY = flow.x * m.strafeDir;
        desiredVx = perpX * m.speed * 0.72;
        desiredVy = perpY * m.speed * 0.72;

        if (m.aiTimer <= 0) {
          m.aiTimer = m.attackCooldown;
          m.strafeDir = -m.strafeDir;
          var baseA = Math.atan2(dy, dx);
          if (m.attackType === 'burst_ranged') {
            fireFanVolley(m.x, m.y, baseA, 3, 0.34, m.projectileSpeed, {
              kind: 'wind_bolt',
              radius: 7,
              damage: m.damage,
              life: 2.1,
              color: '#f59e0b',
              coreColor: '#fef3c7'
            });
          } else {
            spawnEnemyProjectile({
              kind: 'wind_bolt',
              x: m.x,
              y: m.y,
              vx: Math.cos(baseA) * m.projectileSpeed,
              vy: Math.sin(baseA) * m.projectileSpeed,
              radius: 7,
              damage: m.damage,
              life: 2.1,
              color: '#38bdf8',
              coreColor: '#ffffff'
            });
          }
        }
      }
    }

    var blend = m.aiState === 'charge' ? 12 : 7;
    m.vx = lerp(m.vx, desiredVx, Math.min(1, dt * blend));
    m.vy = lerp(m.vy, desiredVy, Math.min(1, dt * blend));
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.movePhase += dt * (Math.hypot(m.vx, m.vy) * 0.065 + 2.0);

    if (mapApi) {
      var colRes = mapApi.resolveCircleObstacleCollision(m, { allowGateZone: true });
      // 碰到玩家放置的焦糖布丁墙时持续啃咬消耗其耐久
      if (colRes.hitPuddingWall && m.aiTimer <= 0.35) {
        if (global.CrisisWeapons) {
          global.CrisisWeapons.damagePuddingWall(colRes.hitPuddingWall, Math.max(10, m.damage * 0.75));
        }
        m.aiTimer = 0.75;
      }
    }

    // 近战接触玩家造成高额伤害
    var contactDist = (player.radius || 20) + m.radius + 4;
    if (Math.hypot(player.x - m.x, player.y - m.y) <= contactDist && m.aiTimer <= 0) {
      if (context && typeof context.damagePlayer === 'function') {
        context.damagePlayer(m.damage, { sourceX: m.x, sourceY: m.y, kind: 'melee' });
      }
      m.aiTimer = m.attackCooldown || 0.85;
    }
  }

  /* ========================================================================
     5. 10 大阶段 Boss 专属炮弹与技能 AI
     ======================================================================== */

  function executeBossSkill(b, skillName, player, context) {
    var dx = player.x - b.x;
    var dy = player.y - b.y;
    var baseA = Math.atan2(dy, dx);
    if (global.CrisisAudio) global.CrisisAudio.playBossShot();

    if (skillName === 'charge' || skillName === 'horn_dash' || skillName === 'armor_roll' || skillName === 'mammoth_stampede' || skillName === 'hippo_rush') {
      var dashSpd = skillName === 'hippo_rush' ? 430 : (skillName === 'horn_dash' ? 490 : 450);
      b.aiState = 'action';
      b.stateTime = skillName === 'hippo_rush' ? 0.48 : 0.62;
      b.dashVx = Math.cos(baseA) * dashSpd;
      b.dashVy = Math.sin(baseA) * dashSpd;
      if (skillName === 'armor_roll') {
        fireRadialRing(b.x, b.y, 12, 340, baseA, {
          kind: 'rock_milk',
          radius: 9,
          damage: Math.round(b.damage * 0.85),
          life: 2.4,
          color: '#d97706',
          coreColor: '#fef3c7'
        });
      }
      return;
    }

    if (skillName === 'swoop' || skillName === 'blink_swoop' || skillName === 'belly_leap' || skillName === 'hop_slam') {
      if (skillName === 'blink_swoop' && global.CrisisWeapons) {
        global.CrisisWeapons.spawnBurstParticles(b.x, b.y, 14, ['#fde047', '#f59e0b', '#ffffff'], 60, 200, 3, 6, 0.34);
      }
      var leapSpd = skillName === 'blink_swoop' ? 560 : 470;
      b.aiState = 'action';
      b.stateTime = 0.54;
      b.dashVx = Math.cos(baseA) * leapSpd;
      b.dashVy = Math.sin(baseA) * leapSpd;
      b.landingRing = true;
      return;
    }

    if (skillName === 'stomp_ring' || skillName === 'shell_ring') {
      var cnt = skillName === 'shell_ring' ? 14 : 10;
      fireRadialRing(b.x, b.y, cnt, 350, baseA, {
        kind: 'water_ball',
        radius: 9,
        damage: b.damage,
        life: 2.6,
        color: '#38bdf8',
        coreColor: '#ffffff'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.25;
      return;
    }

    if (skillName === 'triple_shell') {
      // Boss 2 奶蛙三角龙：5 发弧形岩石奶弹
      fireFanVolley(b.x, b.y, baseA, 5, 0.68, 410, {
        kind: 'rock_milk',
        radius: 10,
        damage: b.damage,
        life: 2.5,
        color: '#b45309',
        coreColor: '#fde68a'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.3;
      return;
    }

    if (skillName === 'feather_fan') {
      // Boss 3 奶蛙翼龙王：连环 4 发预判风炮弹
      var leadX = player.x + (player.vx || 0) * 0.36;
      var leadY = player.y + (player.vy || 0) * 0.36;
      var leadA = Math.atan2(leadY - b.y, leadX - b.x);
      b.aiState = 'action';
      b.stateTime = 0.65;
      b.burstShotsLeft = 4;
      b.burstInterval = 0;
      b.aimAngle = leadA;
      b.burstKind = 'wind_bolt';
      return;
    }

    if (skillName === 'laugh_nova' || skillName === 'radial_laugh_storm') {
      // 大笑奶蛙：触发前仰后合爆发 + 螺旋/扇形魔性炮弹雨
      b.isLaughing = true;
      b.laughBurst = 1.0;
      if (global.CrisisAudio) {
        global.CrisisAudio.playLaugh({ loop: true, isFinale: !!b.enragedAudio });
      }
      var ringN = skillName === 'radial_laugh_storm' ? 14 : 10;
      fireRadialRing(b.x, b.y, ringN, 340, b.laughPhase, {
        kind: 'laugh_orb',
        radius: 10,
        damage: b.damage,
        life: 2.8,
        color: '#f59e0b',
        coreColor: '#fffbeb'
      });
      fireFanVolley(b.x, b.y, baseA, 5, 0.56, 430, {
        kind: 'laugh_orb',
        radius: 10,
        damage: b.damage,
        life: 2.6,
        color: '#ef4444',
        coreColor: '#fef08a'
      });
      b.aiState = 'recover';
      b.aiTimer = skillName === 'radial_laugh_storm' ? 1.05 : 1.25;
      return;
    }

    if (skillName === 'cola_cannon') {
      // 发射高威慑汽水重炮（还能引爆场上红可乐罐！）
      fireFanVolley(b.x, b.y, baseA, 3, 0.28, 490, {
        kind: 'water_ball',
        radius: 11,
        damage: Math.round(b.damage * 1.1),
        wallDamage: 140,
        life: 2.5,
        color: '#ef4444',
        coreColor: '#ffffff'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.15;
      return;
    }

    if (skillName === 'plate_barrage') {
      // Boss 5 奶蛙剑龙：背板齐射 8 向交叉尖刺炮弹
      fireRadialRing(b.x, b.y, 8, 370, 0, {
        kind: 'spike_bolt',
        radius: 9,
        damage: b.damage,
        life: 2.6,
        color: '#f97316',
        coreColor: '#fef08a'
      });
      fireRadialRing(b.x, b.y, 8, 300, Math.PI / 8, {
        kind: 'spike_bolt',
        radius: 8,
        damage: Math.round(b.damage * 0.85),
        life: 2.8,
        color: '#eab308',
        coreColor: '#ffffff'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.3;
      return;
    }

    if (skillName === 'tail_slam' || skillName === 'dart_storm') {
      var fanCount = skillName === 'dart_storm' ? 7 : 5;
      fireFanVolley(b.x, b.y, baseA, fanCount, 0.72, 445, {
        kind: 'spike_bolt',
        radius: 8,
        damage: b.damage,
        life: 2.3,
        color: '#fb923c',
        coreColor: '#fffbeb'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.15;
      return;
    }

    if (skillName === 'frost_cannon') {
      // Boss 8 奶蛙猛犸象：超重型大炮弹（可轰碎玩家放的焦糖布丁路障！）
      fireFanVolley(b.x, b.y, baseA, 3, 0.32, 420, {
        kind: 'frost_heavy',
        radius: 15,
        damage: b.damage,
        wallDamage: 245,
        life: 2.8,
        color: '#0284c7',
        coreColor: '#e0f2fe'
      });
      b.aiState = 'recover';
      b.aiTimer = 1.3;
      return;
    }

    if (skillName === 'orange_bomb') {
      // 橘子河马专属：投掷头顶小橘子爆裂炮弹（落地 115px 爆裂 + 6 颗橘子籽）
      var dist = clamp(Math.hypot(dx, dy), 120, 560);
      var tx = b.x + Math.cos(baseA) * dist;
      var ty = b.y + Math.sin(baseA) * dist;
      spawnEnemyProjectile({
        kind: 'orange_bomb',
        x: b.x,
        y: b.y - b.radius * 0.65,
        vx: Math.cos(baseA) * 390,
        vy: Math.sin(baseA) * 390,
        radius: 13,
        damage: b.damage,
        wallDamage: 160,
        life: 1.6,
        color: '#f97316',
        coreColor: '#fef08a',
        explodeRadius: 115,
        splitCount: 6,
        targetX: tx,
        targetY: ty,
        hasTargetPoint: true
      });
      b.aiState = 'recover';
      b.aiTimer = 1.15;
      return;
    }

    if (skillName === 'water_cannon') {
      // 橘子河马专属：大嘴水压冲击炮（4 发高速连射水压炮）
      b.aiState = 'action';
      b.stateTime = 0.55;
      b.burstShotsLeft = 4;
      b.burstInterval = 0;
      b.aimAngle = baseA;
      b.burstKind = 'water_ball';
      return;
    }

    if (skillName === 'sonic_wave') {
      // 袋鼠专属：追踪音波炮弹（命中主角附加 1.3s 轻度操作颠倒并播放 kangaroo-wave.mp3）
      fireFanVolley(b.x, b.y, baseA, 3, 0.38, 375, {
        kind: 'sonic_wave',
        radius: 12,
        damage: b.damage,
        life: 2.7,
        color: '#ec4899',
        coreColor: '#fde047',
        homing: 1.35,
        invertsControl: true,
        playsKangarooAudio: true
      });
      b.aiState = 'recover';
      b.aiTimer = 1.25;
    }
  }

  function updateBoss(b, dt, player, context) {
    var mapApi = global.CrisisMap;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
    if (b.staggerTimer > 0) b.staggerTimer = Math.max(0, b.staggerTimer - dt * 1.6);

    // 大笑奶蛙前仰后合笑声周期动画
    if (b.isLaughing) {
      b.laughPhase += dt * (b.enragedAudio ? 9.5 : 7.8);
      if (b.laughBurst > 0.35) {
        b.laughBurst = Math.max(0.35, b.laughBurst - dt * 0.45);
      }
    }

    // 第 10 轮终极大笑奶蛙召唤河马与袋鼠兄弟
    if (b.bossId === 'boss_laughing_finale' && !trioSummoned) {
      if (b.hp <= b.maxHp * 0.78 || b.movePhase > 14) {
        summonFinalTrioBrothers(b, player, context);
      }
    }

    // Boss 6 奶蛙甲龙：周期缩壳高防
    if (b.bossId === 'boss_ankylosaurus') {
      if (b.shellShieldTimer > 0) {
        b.shellShieldTimer = Math.max(0, b.shellShieldTimer - dt);
        if (b.shellShieldTimer === 0) {
          fireRadialRing(b.x, b.y, 14, 360, 0, {
            kind: 'rock_milk',
            radius: 9,
            damage: b.damage,
            life: 2.6,
            color: '#f59e0b',
            coreColor: '#ffffff'
          });
        }
      } else {
        b.shellCooldown -= dt;
        if (b.shellCooldown <= 0) {
          b.shellShieldTimer = 2.1;
          b.shellCooldown = 7.2;
        }
      }
    }

    if (!player || player.hp <= 0) return;

    var dx = player.x - b.x;
    var dy = player.y - b.y;
    var dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 4 && b.aiState !== 'action') {
      b.facing = dx >= 0 ? 1 : -1;
    }

    if (b.aiState === 'move' || b.aiState === 'recover') {
      b.aiTimer -= dt;
      var flow = mapApi
        ? mapApi.getFlowDirection(b.x, b.y, player.x, player.y, b.radius)
        : { x: dx / Math.max(1, dist), y: dy / Math.max(1, dist) };

      // 翼龙王 / 始祖鸟王保持中距离盘旋拉扯
      var preferOrbit = (b.bossId === 'boss_pterosaur_king' || b.bossId === 'boss_archaeopteryx_king');
      var vxGoal = flow.x * b.speed;
      var vyGoal = flow.y * b.speed;
      if (preferOrbit && dist < 340) {
        vxGoal = (-flow.y * b.orbitDir + flow.x * 0.25) * b.speed;
        vyGoal = (flow.x * b.orbitDir + flow.y * 0.25) * b.speed;
      }

      b.vx = lerp(b.vx, vxGoal, Math.min(1, dt * 6));
      b.vy = lerp(b.vy, vyGoal, Math.min(1, dt * 6));
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.movePhase += dt * 5.2;

      if (b.aiTimer <= 0 && b.skills.length > 0) {
        b.aiState = 'telegraph';
        b.stateTime = 0.52;
        b.currentSkill = b.skills[b.skillIndex % b.skills.length];
        b.skillIndex++;
      }
    } else if (b.aiState === 'telegraph') {
      // 攻击前摇预警（sprites.js 会自动渲染红圈蓄力）
      b.stateTime -= dt;
      b.vx *= Math.max(0, 1 - dt * 8);
      b.vy *= Math.max(0, 1 - dt * 8);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.stateTime <= 0) {
        executeBossSkill(b, b.currentSkill, player, context);
      }
    } else if (b.aiState === 'action') {
      b.stateTime -= dt;

      // 连射技能处理（翼龙王4连风炮 / 河马4连水压炮）
      if (b.burstShotsLeft > 0) {
        b.burstInterval -= dt;
        if (b.burstInterval <= 0) {
          b.burstShotsLeft--;
          b.burstInterval = 0.13;
          var spread = (Math.random() - 0.5) * 0.14;
          var a = Math.atan2(player.y - b.y, player.x - b.x) + spread;
          spawnEnemyProjectile({
            kind: b.burstKind || 'water_ball',
            x: b.x,
            y: b.y,
            vx: Math.cos(a) * 465,
            vy: Math.sin(a) * 465,
            radius: 9,
            damage: Math.round(b.damage * 0.85),
            life: 2.3,
            color: b.burstKind === 'wind_bolt' ? '#38bdf8' : '#0ea5e9',
            coreColor: '#ffffff'
          });
        }
      } else {
        b.x += b.dashVx * dt;
        b.y += b.dashVy * dt;
      }

      if (b.stateTime <= 0) {
        if (b.landingRing) {
          b.landingRing = false;
          fireRadialRing(b.x, b.y, 8, 320, 0, {
            kind: 'laugh_orb',
            radius: 8,
            damage: Math.round(b.damage * 0.8),
            life: 2.0,
            color: '#fb923c',
            coreColor: '#fef08a'
          });
        }
        b.aiState = 'recover';
        b.aiTimer = 1.15;
      }
    }

    if (mapApi) {
      var res = mapApi.resolveCircleObstacleCollision(b, { allowGateZone: true });
      // Boss 冲撞可直接撞碎玩家放置的焦糖布丁墙并削减自身冲势
      if (res.hitPuddingWall && global.CrisisWeapons) {
        global.CrisisWeapons.damagePuddingWall(res.hitPuddingWall, b.aiState === 'action' ? 190 : 45);
      }
      // Boss 撞上场上红可乐罐会直接压爆（同时 Boss 自己也会吃到可乐炸弹伤害！）
      if (res.hitBarrel && b.aiState === 'action' && global.CrisisWeapons) {
        global.CrisisWeapons.damageBarrel(res.hitBarrel, 999, context, 0);
      }
    }

    // 接触玩家造成伤害
    var contactR = (player.radius || 20) + b.radius + 4;
    if (Math.hypot(player.x - b.x, player.y - b.y) <= contactR) {
      if (context && typeof context.damagePlayer === 'function') {
        context.damagePlayer(b.damage, { sourceX: b.x, sourceY: b.y, kind: 'boss_contact' });
      }
    }
  }

  /* ========================================================================
     6. 统一受击结算（含三角龙正面头盾 55% 减伤、甲龙缩壳减伤）
     ======================================================================== */

  function damageEnemy(enemy, rawDamage, opts, player, context) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return 0;
    var o = opts || {};
    var dmg = Math.max(1, Math.round(rawDamage || 1));

    // Boss 2 奶蛙三角龙：正面头盾 55% 减伤（绕背/侧翼/手雷炸后背可打满全伤）
    if (enemy.bossId === 'boss_triceratops' && o.weaponId !== 'chip_grenade') {
      var srcX = player ? player.x : (enemy.x - enemy.facing * 100);
      var srcY = player ? player.y : enemy.y;
      var toAttackerAngle = Math.atan2(srcY - enemy.y, srcX - enemy.x);
      var facingAngle = enemy.facing >= 0 ? 0 : Math.PI;
      var diff = toAttackerAngle - facingAngle;
      while (diff > Math.PI) diff -= TWO_PI;
      while (diff < -Math.PI) diff += TWO_PI;
      if (Math.cos(diff) > 0.35) {
        dmg = Math.max(1, Math.round(dmg * 0.45));
        if (global.CrisisWeapons && Math.random() < 0.35) {
          global.CrisisWeapons.pushDamageText(enemy.x, enemy.y - enemy.radius, '头盾减伤', '#93c5fd', 0.85);
        }
      }
    }

    // Boss 6 奶蛙甲龙：缩壳期间 65% 减伤并反击一枚岩弹
    if (enemy.bossId === 'boss_ankylosaurus' && enemy.shellShieldTimer > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.35));
      if (player && Math.random() < 0.25) {
        var retA = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        spawnEnemyProjectile({
          kind: 'rock_milk',
          x: enemy.x,
          y: enemy.y,
          vx: Math.cos(retA) * 420,
          vy: Math.sin(retA) * 420,
          radius: 8,
          damage: Math.round(enemy.damage * 0.7),
          life: 2.0,
          color: '#f59e0b',
          coreColor: '#ffffff'
        });
      }
    }

    enemy.hp -= dmg;
    enemy.hitFlash = 1.0;

    if (o.staggerSec && o.staggerSec > 0) {
      var resist = enemy.isBoss ? 0.18 : 1.0;
      enemy.staggerTimer = Math.max(enemy.staggerTimer || 0, o.staggerSec * resist);
    }

    var mass = Math.max(0.8, enemy.mass || 1.0);
    var kx = o.knockX || 0;
    var ky = o.knockY || 0;
    enemy.vx = (enemy.vx || 0) + kx / mass;
    enemy.vy = (enemy.vy || 0) + ky / mass;

    if (context && typeof context.onEnemyDamaged === 'function') {
      context.onEnemyDamaged(enemy, dmg, o);
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      var wCfg = getWaveCfg(waveNumber);
      if (enemy.isBoss) {
        handleBossDeath(enemy, wCfg, player, context);
      } else {
        killedInWave++;
        if (global.CrisisWeapons) {
          global.CrisisWeapons.spawnBurstParticles(enemy.x, enemy.y, 10, ['#ffd447', '#fff3b0', '#ffffff'], 60, 200, 3, 6, 0.34);
        }
        if (context && typeof context.onMobKilled === 'function') {
          context.onMobKilled(enemy);
        }
      }
    }

    return dmg;
  }

  /* ========================================================================
     7. 每帧主更新与重置
     ======================================================================== */

  function reset(player, context) {
    enemies = [];
    enemyProjectiles = [];
    waveNumber = 1;
    waveState = 'IDLE';
    stateTimer = 0;
    spawnTimer = 0;
    spawnedInWave = 0;
    killedInWave = 0;
    waveTotalMobs = 0;
    bossTriggeredInWave = false;
    trioSummoned = false;
    nextEnemyId = 1;
    nextProjId = 1;

    if (global.CrisisAudio) {
      global.CrisisAudio.stopLaugh();
      global.CrisisAudio.stopKangaroo();
    }

    if (player) {
      startWave(1, player, context);
    }
  }

  function update(dt, player, context) {
    var wCfg = getWaveCfg(waveNumber);

    // 1) 状态机推进
    if (waveState === 'WAVE_SWARM') {
      var aliveMobs = countAliveMobs();
      var maxConc = wCfg.maxConcurrent || 16;

      if (spawnedInWave < waveTotalMobs) {
        spawnTimer -= dt;
        if (spawnTimer <= 0 && aliveMobs < maxConc) {
          var mobId = pickMobIdFromPool(wCfg.pool);
          spawnMob(mobId, wCfg, player);
          spawnedInWave++;
          spawnTimer = wCfg.spawnInterval || 0.9;
        }
      }

      // 检查是否满足触发阶段 Boss 条件（刷完本轮小怪且场上残余 <= 阈值）
      var hasBoss = (wCfg.bossIds && wCfg.bossIds.length > 0);
      var remainThreshold = hasBoss ? Math.max(2, Math.floor(waveTotalMobs * 0.14)) : 0;

      if (!bossTriggeredInWave && spawnedInWave >= waveTotalMobs && aliveMobs <= remainThreshold) {
        if (hasBoss) {
          triggerWaveBoss(wCfg, player, context);
        } else {
          // 无 Boss 波次（如第 9 轮精英围城）：全清后发放巨额经验核并进入 4 秒喘息倒计时
          dropBossRewards(null, wCfg, player, context);
          waveState = 'WAVE_CLEAR_DELAY';
          stateTimer = 4.0;
          if (context && typeof context.onBanner === 'function') {
            context.onBanner(
              'SIEGE CLEARED',
              '第 ' + waveNumber + ' 轮精英围城突破！',
              '4 秒喘息补给，终极狂笑总决战即将打响！',
              'supply'
            );
          }
        }
      }
    } else if (waveState === 'BOSS_INTRO') {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        waveState = 'BOSS_FIGHT';
      }
    } else if (waveState === 'BOSS_FIGHT') {
      // 核心铁律：必须击败全部当前轮 Boss 且清完场上残余怪，才进入 4 秒喘息补给倒计时！
      var aliveB = countAliveBosses();
      var aliveM = countAliveMobs();
      if (aliveB === 0 && aliveM === 0) {
        if (waveNumber >= ((CFG.WAVES && CFG.WAVES.length) || 10)) {
          waveState = 'VICTORY';
          if (context && typeof context.onVictory === 'function') {
            context.onVictory();
          }
        } else {
          waveState = 'WAVE_CLEAR_DELAY';
          stateTimer = 4.0;
          if (context && typeof context.onBanner === 'function') {
            context.onBanner(
              'STAGE CLEAR',
              '第 ' + waveNumber + ' 轮清空！',
              '4 秒喘息补给，准备迎接第 ' + (waveNumber + 1) + ' 轮！',
              'supply'
            );
          }
        }
      }
    } else if (waveState === 'WAVE_CLEAR_DELAY') {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        startWave(waveNumber + 1, player, context);
      }
    }

    // 2) 更新场上所有小怪与 Boss
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) {
        enemies.splice(i, 1);
        continue;
      }
      if (e.isBoss) {
        updateBoss(e, dt, player, context);
      } else {
        updateMob(e, dt, player, context);
      }
    }

    // 3) 更新敌方炮弹
    updateEnemyProjectiles(dt, context);
  }

  function getActiveBossHud() {
    var primary = null;
    var hippo = null;
    var kangaroo = null;

    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0 || !e.isBoss) continue;
      if (e.bossId === 'boss_hippo') hippo = e;
      else if (e.bossId === 'boss_daishu') kangaroo = e;
      else if (!primary) primary = e;
    }

    if (!primary) primary = hippo || kangaroo;
    if (!primary) return null;

    return {
      primary: primary,
      hippo: hippo,
      kangaroo: kangaroo,
      isTrio: !!(waveNumber === 10 && (hippo || kangaroo || primary.bossId === 'boss_laughing_finale'))
    };
  }

  function getWaveHud() {
    var wCfg = getWaveCfg(waveNumber);
    var unspawned = Math.max(0, waveTotalMobs - spawnedInWave);
    var aliveTotal = enemies.length;
    return {
      wave: waveNumber,
      totalWaves: (CFG.WAVES && CFG.WAVES.length) || 10,
      state: waveState,
      stateTimer: Math.max(0, stateTimer),
      title: wCfg.title,
      subtitle: wCfg.subtitle,
      remaining: unspawned + aliveTotal
    };
  }

  global.CrisisEnemies = {
    reset: reset,
    update: update,
    startWave: startWave,
    damageEnemy: damageEnemy,
    spawnMob: spawnMob,
    spawnBoss: spawnBoss,

    getEnemies: function () { return enemies; },
    getEnemyProjectiles: function () { return enemyProjectiles; },
    getWaveNumber: function () { return waveNumber; },
    getWaveState: function () { return waveState; },
    getWaveHud: getWaveHud,
    getActiveBossHud: getActiveBossHud
  };
})(window);
