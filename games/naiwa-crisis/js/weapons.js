/* ==========================================================================
   《奶蛙危机》7 大零食武器、弹道、掩体碰撞与连锁可乐爆破系统 (js/weapons.js)
   - 1. 珍珠手枪（无限弹药、单发高准度）
   - 2. 连射珍珠机枪（Boss 解锁、0.085s 极速射速 + 微硬直压制）
   - 3. 爆米花霰弹（扇形 6 发、近战爆发清怪墙 + 强击退）
   - 4. 高压可乐罐（放置阻挡，被玩家/Boss 子弹打爆产生 210px 巨型连锁爆炸，玩家仅受 15% 温和提醒伤）
   - 5. 脆片手雷（抛物线无视可乐罐/牛奶盒掩体，落地 160px 范围炸裂）
   - 6. 焦糖布丁墙（Q 弹独立耐久路障，挡怪 + 挡 Boss 炮弹）
   - 7. 奶昔激光炮（贯穿整条直线与掩体的超高伤冰沙射线，冷却 0.95s）
   - 全局挂载于 window.CrisisWeapons，严禁 ES Module
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.CrisisConfig || {};

  // 当前弹药库与运行态
  var unlocked = {};
  var ammo = {};
  var cooldowns = {};
  var currentWeaponId = 'pearl_pistol';
  var recoil = 0;
  var muzzleFlash = 0;

  // 活跃弹药与特效容器（供 renderer.js 读取绘制）
  var projectiles = [];
  var grenades = [];
  var beams = [];
  var explosions = [];
  var particles = [];
  var damageTexts = [];

  // 玩家升级词条倍率（由 game.js 升级系统更新）
  var mods = {
    damageMult: 1.0,
    fireRateMult: 1.0,
    blastMult: 1.0,
    ammoCapMult: 1.0,
    critChance: 0.06,
    critMult: 1.75,
    extraPierce: 0,
    puddingHpMult: 1.0,
    knockbackMult: 1.0
  };

  function getWeaponOrder() {
    return CFG.WEAPON_ORDER || [
      'pearl_pistol',
      'pearl_uzi',
      'popcorn_shotgun',
      'cola_barrel',
      'chip_grenade',
      'pudding_wall',
      'milkshake_rail'
    ];
  }

  function getWeaponDef(id) {
    return (CFG.WEAPONS && CFG.WEAPONS[id]) || null;
  }

  function getMaxAmmo(id) {
    var def = getWeaponDef(id);
    if (!def) return 0;
    if (def.infiniteAmmo) return Infinity;
    return Math.max(1, Math.round((def.maxAmmo || def.startAmmo || 10) * mods.ammoCapMult));
  }

  function getComboTier(comboCount) {
    var c = Math.max(0, Math.floor(comboCount || 0));
    var tiers = (CFG.COMBO && CFG.COMBO.tiers) || [
      { min: 0, mult: 1.0, dmgBonus: 0, label: '×1.0' }
    ];
    var best = tiers[0];
    for (var i = 0; i < tiers.length; i++) {
      if (c >= tiers[i].min) best = tiers[i];
    }
    return best;
  }

  function reset() {
    unlocked = {};
    ammo = {};
    cooldowns = {};
    currentWeaponId = 'pearl_pistol';
    recoil = 0;
    muzzleFlash = 0;

    projectiles = [];
    grenades = [];
    beams = [];
    explosions = [];
    particles = [];
    damageTexts = [];

    mods = {
      damageMult: 1.0,
      fireRateMult: 1.0,
      blastMult: 1.0,
      ammoCapMult: 1.0,
      critChance: 0.06,
      critMult: 1.75,
      extraPierce: 0,
      puddingHpMult: 1.0,
      knockbackMult: 1.0
    };

    var order = getWeaponOrder();
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      var def = getWeaponDef(id);
      if (!def) continue;
      unlocked[id] = !!def.unlockedByDefault;
      ammo[id] = def.infiniteAmmo ? Infinity : (def.unlockedByDefault ? def.startAmmo : 0);
      cooldowns[id] = 0;
    }
  }

  function setModifiers(nextMods) {
    if (!nextMods) return;
    for (var k in mods) {
      if (Object.prototype.hasOwnProperty.call(nextMods, k)) {
        mods[k] = nextMods[k];
      }
    }
  }

  function unlockWeapon(id, autoEquip) {
    var def = getWeaponDef(id);
    if (!def) return false;
    var wasUnlocked = !!unlocked[id];
    unlocked[id] = true;
    if (!def.infiniteAmmo) {
      var cap = getMaxAmmo(id);
      var bonus = wasUnlocked ? (def.crateAmmo || Math.round(def.startAmmo * 0.5)) : def.startAmmo;
      ammo[id] = Math.min(cap, (ammo[id] || 0) + bonus);
    } else {
      ammo[id] = Infinity;
    }
    if (autoEquip) {
      currentWeaponId = id;
    }
    return !wasUnlocked;
  }

  function switchWeapon(id) {
    if (!unlocked[id] || !getWeaponDef(id)) return false;
    if (currentWeaponId === id) return true;
    currentWeaponId = id;
    if (global.CrisisAudio) global.CrisisAudio.playWeaponSwitch();
    return true;
  }

  function switchBySlot(slotNum) {
    var order = getWeaponOrder();
    var idx = Math.floor(slotNum) - 1;
    if (idx < 0 || idx >= order.length) return false;
    return switchWeapon(order[idx]);
  }

  function cycleWeapon(step) {
    var order = getWeaponOrder();
    var avail = [];
    for (var i = 0; i < order.length; i++) {
      if (unlocked[order[i]]) avail.push(order[i]);
    }
    if (avail.length <= 1) return false;
    var curIdx = avail.indexOf(currentWeaponId);
    if (curIdx < 0) curIdx = 0;
    var nextIdx = (curIdx + (step >= 0 ? 1 : -1) + avail.length) % avail.length;
    return switchWeapon(avail[nextIdx]);
  }

  function addCrateAmmo(ratio) {
    var order = getWeaponOrder();
    var gainedAny = false;
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      var def = getWeaponDef(id);
      if (!def || def.infiniteAmmo || !unlocked[id]) continue;
      var cap = getMaxAmmo(id);
      var addVal = typeof ratio === 'number'
        ? Math.max(1, Math.round(cap * ratio))
        : Math.max(1, Math.round((def.crateAmmo || 4) * mods.ammoCapMult));
      var nextVal = Math.min(cap, (ammo[id] || 0) + addVal);
      if (nextVal > (ammo[id] || 0)) gainedAny = true;
      ammo[id] = nextVal;
    }
    return gainedAny;
  }

  function computeDamage(baseDmg, comboCount, extraMult) {
    var tier = getComboTier(comboCount);
    var isCrit = Math.random() < mods.critChance;
    var total = baseDmg * mods.damageMult * (1 + (tier.dmgBonus || 0)) * (extraMult || 1);
    if (isCrit) total *= mods.critMult;
    return {
      damage: Math.max(1, Math.round(total)),
      isCrit: isCrit
    };
  }

  /* ========================================================================
     视觉特效与飘字辅助（纯数据驱动，零高斯模糊开销）
     ======================================================================== */

  function spawnParticle(x, y, vx, vy, radius, color, life, gravity) {
    if (particles.length >= 260) particles.shift();
    particles.push({
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      radius: radius,
      color: color,
      life: life,
      maxLife: life,
      gravity: gravity || 0
    });
  }

  function spawnBurstParticles(x, y, count, colors, speedMin, speedMax, sizeMin, sizeMax, life) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = speedMin + Math.random() * (speedMax - speedMin);
      var col = colors[i % colors.length];
      var sz = sizeMin + Math.random() * (sizeMax - sizeMin);
      spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, sz, col, life * (0.7 + Math.random() * 0.5), 0);
    }
  }

  function pushDamageText(x, y, text, color, scale) {
    if (damageTexts.length >= 90) damageTexts.shift();
    damageTexts.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 12,
      vy: -56,
      text: String(text),
      color: color || '#fffdf5',
      scale: scale || 1,
      life: 0.72,
      maxLife: 0.72
    });
  }

  /* ========================================================================
     统一伤害敌人回调桥接（兼容 enemies.js 接口）
     ======================================================================== */

  function applyEnemyHit(enemy, dmg, isCrit, knockX, knockY, staggerSec, sourceWeaponId, context) {
    if (!enemy || enemy.dead || enemy.hp <= 0) return;

    if (context && typeof context.damageEnemy === 'function') {
      context.damageEnemy(enemy, dmg, {
        isCrit: isCrit,
        knockX: knockX,
        knockY: knockY,
        staggerSec: staggerSec || 0,
        weaponId: sourceWeaponId
      });
    } else {
      enemy.hp -= dmg;
      if (enemy.hitFlash !== undefined) enemy.hitFlash = 1.0;
      if (enemy.staggerTimer !== undefined && staggerSec > 0) {
        enemy.staggerTimer = Math.max(enemy.staggerTimer, staggerSec);
      }
      var mass = Math.max(0.8, enemy.mass || 1);
      if (enemy.vx !== undefined) {
        enemy.vx += knockX / mass;
        enemy.vy += knockY / mass;
      } else {
        enemy.x += (knockX / mass) * 0.04;
        enemy.y += (knockY / mass) * 0.04;
      }
      if (enemy.hp <= 0) enemy.dead = true;
    }

    pushDamageText(
      enemy.x,
      enemy.y - (enemy.radius || 20) * 0.6,
      isCrit ? (dmg + '!') : dmg,
      isCrit ? '#fde047' : '#fffdf5',
      isCrit ? 1.24 : 1.0
    );
    if (global.CrisisAudio) global.CrisisAudio.playHit(isCrit);
  }

  /* ========================================================================
     高压可乐炸弹罐：受击、巨型 210px 汽水爆炸与连锁引爆
     ======================================================================== */

  function damageBarrel(barrel, dmg, context, chainDepth) {
    if (!barrel || !barrel.alive || barrel.detonating) return false;
    barrel.hp -= dmg;
    barrel.hitFlash = 1.0;
    spawnBurstParticles(barrel.x, barrel.y, 4, ['#ffffff', '#fca5a5', '#fde047'], 60, 150, 2.5, 4.5, 0.28);

    if (barrel.hp <= 0) {
      barrel.detonating = true;
      barrel.chainDepth = chainDepth || 0;
      barrel.fuseTimer = chainDepth > 0
        ? ((getWeaponDef('cola_barrel') && getWeaponDef('cola_barrel').chainDelay) || 0.09)
        : 0;
      if (barrel.fuseTimer <= 0) {
        detonateBarrel(barrel, context);
      }
      return true;
    }
    return false;
  }

  function detonateBarrel(barrel, context) {
    if (!barrel || !barrel.alive) return;
    barrel.alive = false;
    barrel.detonating = false;

    var colaDef = getWeaponDef('cola_barrel') || {};
    var blastRadius = Math.round((barrel.explosionRadius || colaDef.explosionRadius || 210) * mods.blastMult);
    var baseDmg = (barrel.damage || colaDef.damage || 250) * mods.blastMult * (1 + (barrel.chainDepth || 0) * 0.10);
    var comboCount = (context && context.combo) || 0;

    if (global.CrisisAudio) global.CrisisAudio.playColaExplode(barrel.chainDepth || 0);
    if (context && typeof context.addShake === 'function') {
      context.addShake(Math.min(18, 11 + (barrel.chainDepth || 0) * 2.5));
    }

    explosions.push({
      x: barrel.x,
      y: barrel.y,
      radius: blastRadius,
      kind: 'cola',
      life: 0.42,
      maxLife: 0.42
    });

    // 汽水红白泡沫与琥珀气泡飞溅
    spawnBurstParticles(
      barrel.x,
      barrel.y,
      26,
      ['#ef4444', '#fb923c', '#fef08a', '#ffffff', '#7c2d12'],
      110,
      420,
      4,
      10,
      0.52
    );

    // 1) 重创并炸飞周围所有敌人
    var enemies = (context && context.enemies) || [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      var dx = e.x - barrel.x;
      var dy = e.y - barrel.y;
      var dist = Math.hypot(dx, dy);
      if (dist <= blastRadius + (e.radius || 20)) {
        var falloff = Math.max(0.55, 1 - (dist / (blastRadius + 30)) * 0.45);
        var dmgInfo = computeDamage(baseDmg * falloff, comboCount, 1.0);
        var nx = dist > 1 ? dx / dist : 1;
        var ny = dist > 1 ? dy / dist : 0;
        var kb = (barrel.knockback || 460) * mods.knockbackMult * falloff;
        applyEnemyHit(e, dmgInfo.damage, dmgInfo.isCrit, nx * kb, ny * kb, 0.34, 'cola_barrel', context);
      }
    }

    // 2) 玩家自身仅受温和 15% 提醒伤害（绝不误秒！）
    var player = context && context.player;
    if (player && player.hp > 0) {
      var pdx = player.x - barrel.x;
      var pdy = player.y - barrel.y;
      var pDist = Math.hypot(pdx, pdy);
      if (pDist <= blastRadius * 0.88 + (player.radius || 20)) {
        var ratio = typeof colaDef.selfDamageRatio === 'number' ? colaDef.selfDamageRatio : 0.15;
        var maxCap = colaDef.maxSelfDamage || 22;
        var mildDmg = Math.min(maxCap, Math.max(8, Math.round((player.maxHp || 130) * ratio)));
        // 温和提醒：不直接把满血/中血玩家炸死，若玩家处于翻滚无敌则免疫
        if (context && typeof context.damagePlayer === 'function') {
          context.damagePlayer(mildDmg, { isSelfBlast: true, sourceX: barrel.x, sourceY: barrel.y });
        }
      }
    }

    // 3) 连锁引爆范围内的其他高压可乐罐！
    var allBarrels = global.CrisisMap ? global.CrisisMap.getBarrels() : [];
    for (var b = 0; b < allBarrels.length; b++) {
      var other = allBarrels[b];
      if (!other || other === barrel || !other.alive || other.detonating) continue;
      var bDist = Math.hypot(other.x - barrel.x, other.y - barrel.y);
      if (bDist <= blastRadius + other.radius + 14) {
        other.hp = 0;
        other.detonating = true;
        other.chainDepth = (barrel.chainDepth || 0) + 1;
        other.fuseTimer = colaDef.chainDelay || 0.09;
        other.hitFlash = 1.0;
      }
    }
  }

  /**
   * 供 enemies.js 在 Boss 炮弹命中可乐罐时调用，直接引爆！
   */
  function onEnemyProjectileHitBarrel(proj, context) {
    if (!global.CrisisMap || !proj) return false;
    var hitB = global.CrisisMap.hitBarrel(proj.x, proj.y, proj.radius || 8);
    if (!hitB) return false;
    damageBarrel(hitB, 999, context, 0);
    return true;
  }

  /**
   * 供 enemies.js 在怪物撞击或 Boss 炮弹命中焦糖布丁墙时调用
   */
  function damagePuddingWall(wall, dmg) {
    if (!wall || wall.hp <= 0) return false;
    wall.hp -= dmg;
    wall.hitFlash = 1.0;
    wall.wobble = Math.min(1.2, (wall.wobble || 0) + 0.65);
    wall.bouncePulse = 1.0;
    if (global.CrisisAudio) global.CrisisAudio.playPuddingBounce();
    spawnBurstParticles(
      wall.x + wall.w * 0.5,
      wall.y + wall.h * 0.5,
      wall.hp <= 0 ? 16 : 5,
      ['#fde047', '#f59e0b', '#92400e', '#fffbeb'],
      60,
      200,
      3,
      7,
      0.38
    );
    return wall.hp <= 0;
  }

  /* ========================================================================
     开火与 7 把武器发射逻辑
     ======================================================================== */

  function tryFire(player, aimX, aimY, context) {
    if (!player || player.hp <= 0) return false;
    var def = getWeaponDef(currentWeaponId);
    if (!def || !unlocked[currentWeaponId]) return false;

    if ((cooldowns[currentWeaponId] || 0) > 0) return false;

    if (!def.infiniteAmmo && (ammo[currentWeaponId] || 0) <= 0) {
      if (global.CrisisAudio) global.CrisisAudio.playEmptyClick();
      // 弹药耗尽时若为连续按住射击，自动回切至无限弹药珍珠手枪，防止战斗卡手
      if (def.autoFire) {
        currentWeaponId = 'pearl_pistol';
      }
      return false;
    }

    var aimAngle = Math.atan2(aimY - player.y, aimX - player.x);
    var muzzleX = player.x + Math.cos(aimAngle) * ((player.radius || 20) + 12);
    var muzzleY = player.y + Math.sin(aimAngle) * ((player.radius || 20) + 12);
    var comboCount = (context && context.combo) || 0;
    var fired = false;

    if (def.type === 'projectile') {
      fireProjectile(def, muzzleX, muzzleY, aimAngle, comboCount);
      if (global.CrisisAudio) {
        if (def.id === 'pearl_uzi') global.CrisisAudio.playPearlUzi();
        else global.CrisisAudio.playPearlPistol();
      }
      fired = true;
    } else if (def.type === 'shotgun') {
      var pellets = def.pellets || 6;
      var spread = def.spread || 0.44;
      for (var i = 0; i < pellets; i++) {
        var frac = pellets > 1 ? (i / (pellets - 1) - 0.5) : 0;
        var jitter = (Math.random() - 0.5) * 0.06;
        fireProjectile(def, muzzleX, muzzleY, aimAngle + frac * spread + jitter, comboCount);
      }
      if (global.CrisisAudio) global.CrisisAudio.playPopcornShotgun();
      if (context && typeof context.addShake === 'function') context.addShake(4.2);
      fired = true;
    } else if (def.type === 'place_barrel') {
      var spot = global.CrisisMap
        ? global.CrisisMap.findPlacementSpot(player.x, player.y, aimAngle, def.placeRange || 120, def.barrelRadius || 24)
        : { x: player.x + Math.cos(aimAngle) * 110, y: player.y + Math.sin(aimAngle) * 110 };
      if (!spot) {
        if (global.CrisisAudio) global.CrisisAudio.playEmptyClick();
        return false;
      }
      if (global.CrisisMap) {
        global.CrisisMap.spawnBarrel(spot.x, spot.y, {
          isMapBarrel: false,
          damage: def.damage,
          explosionRadius: def.explosionRadius,
          knockback: def.knockback,
          hp: def.barrelHp
        });
      }
      spawnBurstParticles(spot.x, spot.y, 8, ['#ef4444', '#ffffff', '#fde047'], 40, 120, 2.5, 5, 0.30);
      if (global.CrisisAudio) global.CrisisAudio.playColaPlace();
      fired = true;
    } else if (def.type === 'grenade') {
      var distToAim = Math.hypot(aimX - player.x, aimY - player.y);
      var clampedDist = Math.max(def.minRange || 110, Math.min(def.maxRange || 520, distToAim));
      var tx = player.x + Math.cos(aimAngle) * clampedDist;
      var ty = player.y + Math.sin(aimAngle) * clampedDist;
      if (global.CrisisMap) {
        tx = Math.max(global.CrisisMap.border + 20, Math.min(global.CrisisMap.width - global.CrisisMap.border - 20, tx));
        ty = Math.max(global.CrisisMap.border + 20, Math.min(global.CrisisMap.height - global.CrisisMap.border - 20, ty));
      }
      grenades.push({
        startX: muzzleX,
        startY: muzzleY,
        x: muzzleX,
        y: muzzleY,
        targetX: tx,
        targetY: ty,
        elapsed: 0,
        duration: def.flightTime || 0.56,
        arcHeight: def.arcHeight || 112,
        z: 0,
        spin: 0,
        damage: def.damage,
        explosionRadius: Math.round((def.explosionRadius || 160) * mods.blastMult),
        knockback: def.knockback || 310
      });
      if (global.CrisisAudio) global.CrisisAudio.playGrenadeThrow();
      fired = true;
    } else if (def.type === 'place_wall') {
      var wSpot = global.CrisisMap
        ? global.CrisisMap.findPlacementSpot(player.x, player.y, aimAngle, def.placeRange || 122, 30)
        : { x: player.x + Math.cos(aimAngle) * 116, y: player.y + Math.sin(aimAngle) * 116 };
      if (!wSpot || !global.CrisisMap) {
        if (global.CrisisAudio) global.CrisisAudio.playEmptyClick();
        return false;
      }
      var placed = global.CrisisMap.spawnPuddingWall(
        wSpot.x,
        wSpot.y,
        aimAngle,
        Math.round((def.wallHp || 420) * mods.puddingHpMult),
        def.maxActiveWalls || 6
      );
      if (!placed) {
        if (global.CrisisAudio) global.CrisisAudio.playEmptyClick();
        return false;
      }
      spawnBurstParticles(wSpot.x, wSpot.y, 10, ['#fde047', '#f59e0b', '#92400e'], 50, 140, 3, 6, 0.34);
      if (global.CrisisAudio) global.CrisisAudio.playPuddingPlace();
      fired = true;
    } else if (def.type === 'railgun') {
      fireMilkshakeRail(def, muzzleX, muzzleY, aimAngle, comboCount, context);
      if (global.CrisisAudio) global.CrisisAudio.playMilkshakeRail();
      if (context && typeof context.addShake === 'function') context.addShake(7.5);
      fired = true;
    }

    if (!fired) return false;

    if (!def.infiniteAmmo) {
      ammo[currentWeaponId] = Math.max(0, (ammo[currentWeaponId] || 0) - 1);
    }
    var cd = Math.max(0.055, (def.cooldown || 0.25) / Math.max(0.35, mods.fireRateMult));
    cooldowns[currentWeaponId] = cd;
    recoil = def.type === 'railgun' ? 1.0 : (def.type === 'shotgun' ? 0.9 : 0.55);
    muzzleFlash = 1.0;

    return true;
  }

  function fireProjectile(def, x, y, angle, comboCount) {
    var spread = def.type === 'shotgun' ? 0 : ((Math.random() - 0.5) * (def.spread || 0));
    var a = angle + spread;
    var spd = def.projectileSpeed || 860;
    var dmgInfo = computeDamage(def.damage || 30, comboCount, 1.0);

    projectiles.push({
      weaponId: def.id,
      x: x,
      y: y,
      prevX: x,
      prevY: y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      angle: a,
      radius: def.projectileRadius || 6,
      damage: dmgInfo.damage,
      isCrit: dmgInfo.isCrit,
      knockback: (def.knockback || 80) * mods.knockbackMult,
      staggerSec: def.staggerSec || 0,
      pierceLeft: (def.pierce || 0) + mods.extraPierce,
      hitIds: {},
      traveled: 0,
      maxRange: def.range || 860,
      color: def.color || '#2b1b12',
      glowColor: def.glowColor || '#ffd447'
    });
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var ldx = x2 - x1;
    var ldy = y2 - y1;
    var lenSq = ldx * ldx + ldy * ldy;
    if (lenSq <= 0.0001) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    var t = ((px - x1) * ldx + (py - y1) * ldy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    var projX = x1 + t * ldx;
    var projY = y1 + t * ldy;
    var dx = px - projX;
    var dy = py - projY;
    return dx * dx + dy * dy;
  }

  function fireMilkshakeRail(def, x1, y1, angle, comboCount, context) {
    var len = def.beamLength || 1120;
    var halfW = (def.beamWidth || 26) * 0.5;
    var cosA = Math.cos(angle);
    var sinA = Math.sin(angle);
    var x2 = x1 + cosA * len;
    var y2 = y1 + sinA * len;

    beams.push({
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      width: def.beamWidth || 26,
      color: def.color || '#f472b6',
      glowColor: def.glowColor || '#38bdf8',
      life: def.beamDuration || 0.24,
      maxLife: def.beamDuration || 0.24
    });

    // 1) 贯穿所有敌人（完全无视掩体）
    var enemies = (context && context.enemies) || [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      var hitR = halfW + (e.radius || 20);
      if (pointToSegmentDistSq(e.x, e.y, x1, y1, x2, y2) <= hitR * hitR) {
        var dmgInfo = computeDamage(def.damage || 225, comboCount, 1.0);
        var kb = (def.knockback || 230) * mods.knockbackMult;
        applyEnemyHit(e, dmgInfo.damage, dmgInfo.isCrit, cosA * kb, sinA * kb, def.staggerSec || 0.22, 'milkshake_rail', context);
        spawnBurstParticles(e.x, e.y, 7, ['#f472b6', '#38bdf8', '#ffffff'], 80, 220, 3, 6, 0.30);
      }
    }

    // 2) 激光贯穿同样可以一发引爆路径上的高压可乐罐！
    var allBarrels = global.CrisisMap ? global.CrisisMap.getBarrels() : [];
    for (var b = 0; b < allBarrels.length; b++) {
      var br = allBarrels[b];
      if (!br || !br.alive || br.detonating) continue;
      var bHitR = halfW + br.radius;
      if (pointToSegmentDistSq(br.x, br.y, x1, y1, x2, y2) <= bHitR * bHitR) {
        damageBarrel(br, 999, context, 0);
      }
    }
  }

  function detonateGrenade(g, context) {
    var blastR = g.explosionRadius || 160;
    var comboCount = (context && context.combo) || 0;

    if (global.CrisisAudio) global.CrisisAudio.playChipExplode();
    if (context && typeof context.addShake === 'function') context.addShake(8.0);

    explosions.push({
      x: g.targetX,
      y: g.targetY,
      radius: blastR,
      kind: 'chip',
      life: 0.36,
      maxLife: 0.36
    });

    spawnBurstParticles(
      g.targetX,
      g.targetY,
      20,
      ['#fbbf24', '#f97316', '#fef08a', '#b45309'],
      90,
      340,
      3.5,
      8,
      0.44
    );

    // 1) 爆炸范围伤害敌人（抛物线落地不吃掩体阻挡）
    var enemies = (context && context.enemies) || [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      var dx = e.x - g.targetX;
      var dy = e.y - g.targetY;
      var dist = Math.hypot(dx, dy);
      if (dist <= blastR + (e.radius || 20)) {
        var falloff = Math.max(0.6, 1 - (dist / (blastR + 24)) * 0.4);
        var dmgInfo = computeDamage((g.damage || 180) * mods.blastMult * falloff, comboCount, 1.0);
        var nx = dist > 1 ? dx / dist : 1;
        var ny = dist > 1 ? dy / dist : 0;
        var kb = (g.knockback || 310) * mods.knockbackMult * falloff;
        applyEnemyHit(e, dmgInfo.damage, dmgInfo.isCrit, nx * kb, ny * kb, 0.28, 'chip_grenade', context);
      }
    }

    // 2) 手雷爆破可触发范围内的红可乐罐连锁！
    var allBarrels = global.CrisisMap ? global.CrisisMap.getBarrels() : [];
    for (var b = 0; b < allBarrels.length; b++) {
      var br = allBarrels[b];
      if (!br || !br.alive || br.detonating) continue;
      if (Math.hypot(br.x - g.targetX, br.y - g.targetY) <= blastR + br.radius) {
        damageBarrel(br, 999, context, 0);
      }
    }
  }

  /* ========================================================================
     每帧更新：冷却、弹道与掩体碰撞、手雷抛物线、可乐罐连锁引信、特效衰减
     ======================================================================== */

  function update(dt, context) {
    var order = getWeaponOrder();
    for (var w = 0; w < order.length; w++) {
      var wid = order[w];
      if (cooldowns[wid] > 0) {
        cooldowns[wid] = Math.max(0, cooldowns[wid] - dt);
      }
    }

    if (recoil > 0) recoil = Math.max(0, recoil - dt * 5.2);
    if (muzzleFlash > 0) muzzleFlash = Math.max(0, muzzleFlash - dt * 14);

    var enemies = (context && context.enemies) || [];
    var mapApi = global.CrisisMap;

    // 1) 更新高压可乐罐连锁引信
    if (mapApi) {
      var allBarrels = mapApi.getBarrels();
      for (var b = 0; b < allBarrels.length; b++) {
        var br = allBarrels[b];
        if (br && br.alive && br.detonating) {
          br.fuseTimer -= dt;
          if (br.fuseTimer <= 0) {
            detonateBarrel(br, context);
          }
        }
      }
    }

    // 2) 更新直线弹丸（珍珠手枪、珍珠机枪、爆米花霰弹）
    for (var i = projectiles.length - 1; i >= 0; i--) {
      var p = projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      var stepX = p.vx * dt;
      var stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.traveled += Math.hypot(stepX, stepY);

      if (p.traveled >= p.maxRange) {
        projectiles.splice(i, 1);
        continue;
      }

      // 静态掩体（可乐罐圆柱、牛奶盒、夹心饼干墙）阻挡普通子弹
      if (mapApi && mapApi.hitStaticObstacle(p.x, p.y, p.radius)) {
        spawnBurstParticles(p.x, p.y, 4, [p.glowColor, '#ffffff'], 40, 140, 2, 4, 0.20);
        projectiles.splice(i, 1);
        continue;
      }

      // 命中场上可引爆红可乐罐
      if (mapApi) {
        var hitB = mapApi.hitBarrel(p.x, p.y, p.radius);
        if (hitB) {
          damageBarrel(hitB, p.damage, context, 0);
          projectiles.splice(i, 1);
          continue;
        }
      }

      // 命中敌人检测
      var consumed = false;
      for (var eIdx = 0; eIdx < enemies.length; eIdx++) {
        var e = enemies[eIdx];
        if (!e || e.dead || e.hp <= 0) continue;
        var eid = e.id || eIdx;
        if (p.hitIds[eid]) continue;
        var dx = e.x - p.x;
        var dy = e.y - p.y;
        var sumR = (e.radius || 20) + p.radius;
        if (dx * dx + dy * dy <= sumR * sumR) {
          p.hitIds[eid] = true;
          var spd = Math.hypot(p.vx, p.vy) || 1;
          applyEnemyHit(
            e,
            p.damage,
            p.isCrit,
            (p.vx / spd) * p.knockback,
            (p.vy / spd) * p.knockback,
            p.staggerSec,
            p.weaponId,
            context
          );
          spawnBurstParticles(p.x, p.y, 5, [p.glowColor, '#fffdf5'], 50, 170, 2.2, 4.5, 0.22);
          if (p.pierceLeft > 0) {
            p.pierceLeft--;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        projectiles.splice(i, 1);
      }
    }

    // 3) 更新脆片手雷抛物线飞行（完全越过可乐罐、牛奶盒与饼干墙掩体）
    for (var gIdx = grenades.length - 1; gIdx >= 0; gIdx--) {
      var g = grenades[gIdx];
      g.elapsed += dt;
      var t = Math.min(1, g.elapsed / Math.max(0.05, g.duration));
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.y = g.startY + (g.targetY - g.startY) * t;
      g.z = 4 * g.arcHeight * t * (1 - t);
      g.spin += dt * 11;
      if (t >= 1) {
        detonateGrenade(g, context);
        grenades.splice(gIdx, 1);
      }
    }

    // 4) 衰减光束、爆炸圈、粒子与伤害飘字
    for (var bi = beams.length - 1; bi >= 0; bi--) {
      beams[bi].life -= dt;
      if (beams[bi].life <= 0) beams.splice(bi, 1);
    }

    for (var ei = explosions.length - 1; ei >= 0; ei--) {
      explosions[ei].life -= dt;
      if (explosions[ei].life <= 0) explosions.splice(ei, 1);
    }

    for (var pi = particles.length - 1; pi >= 0; pi--) {
      var pt = particles[pi];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.max(0, 1 - dt * 4.5);
      pt.vy *= Math.max(0, 1 - dt * 4.5);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(pi, 1);
    }

    for (var ti = damageTexts.length - 1; ti >= 0; ti--) {
      var dtItem = damageTexts[ti];
      dtItem.y += dtItem.vy * dt;
      dtItem.vy *= Math.max(0, 1 - dt * 3.2);
      dtItem.life -= dt;
      if (dtItem.life <= 0) damageTexts.splice(ti, 1);
    }
  }

  function getHudSnapshot() {
    var order = getWeaponOrder();
    var slots = [];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      var def = getWeaponDef(id);
      if (!def) continue;
      var maxCd = Math.max(0.055, (def.cooldown || 0.25) / Math.max(0.35, mods.fireRateMult));
      slots.push({
        id: id,
        slot: def.slot,
        name: def.shortName || def.name,
        icon: def.icon,
        unlocked: !!unlocked[id],
        active: currentWeaponId === id,
        infiniteAmmo: !!def.infiniteAmmo,
        ammo: def.infiniteAmmo ? Infinity : (ammo[id] || 0),
        maxAmmo: getMaxAmmo(id),
        cdRatio: Math.min(1, (cooldowns[id] || 0) / maxCd)
      });
    }
    return slots;
  }

  // 默认初始化一次
  reset();

  global.CrisisWeapons = {
    reset: reset,
    update: update,
    tryFire: tryFire,
    switchWeapon: switchWeapon,
    switchBySlot: switchBySlot,
    cycleWeapon: cycleWeapon,
    unlockWeapon: unlockWeapon,
    addCrateAmmo: addCrateAmmo,
    setModifiers: setModifiers,
    getModifiers: function () { return mods; },
    getComboTier: getComboTier,
    getWeaponDef: getWeaponDef,
    getCurrentWeaponId: function () { return currentWeaponId; },
    getCurrentWeapon: function () { return getWeaponDef(currentWeaponId); },
    isUnlocked: function (id) { return !!unlocked[id]; },
    getAmmo: function (id) { return ammo[id] || 0; },
    getMaxAmmo: getMaxAmmo,
    getRecoil: function () { return recoil; },
    getMuzzleFlash: function () { return muzzleFlash; },
    getHudSnapshot: getHudSnapshot,

    // 外部交互入口
    damageBarrel: damageBarrel,
    detonateBarrel: detonateBarrel,
    onEnemyProjectileHitBarrel: onEnemyProjectileHitBarrel,
    damagePuddingWall: damagePuddingWall,
    spawnBurstParticles: spawnBurstParticles,
    pushDamageText: pushDamageText,

    // 供渲染层直接遍历绘制
    getProjectiles: function () { return projectiles; },
    getGrenades: function () { return grenades; },
    getBeams: function () { return beams; },
    getExplosions: function () { return explosions; },
    getParticles: function () { return particles; },
    getDamageTexts: function () { return damageTexts; }
  };
})(window);
