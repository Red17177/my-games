/* ==========================================================================
   《奶蛙的试炼 2 · 御剑飞升》修仙法宝、超武与五大上古仙宝系统 (js/skills.js)
   - 8 大主动法宝 + 6 种飞升超武 + 6 种修仙心法 + 主动大招「万剑归宗」
   - 5 大永久上古仙宝遗物：东皇混沌钟 / 长生灵果露 / 招财聚宝盆 / 太极两仪图 / 定海如意金箍
   - 全程联动 Trial2VFX 粒子、斩击弧光、折线天雷与金箍横扫特效
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.Trial2Config;
  var Sprites = global.Trial2Sprites;

  var weapons = {};
  var passives = {};
  var evolved = {};
  var relics = {};
  var rerollsLeft = 2;

  var orbitAngle = 0;
  var orbitOuterAngle = 0;
  var swordHitMap = {};
  var dartTimer = 0;
  var inBannerAura = false;
  var yinYangPhase = 'yang'; // yang: 暴击+30% | yin: 剑速与冷却+30%

  var cdTimers = {};
  var relicTimers = {};

  var seals = [];
  var chains = [];
  var fireballs = [];
  var firePools = [];
  var prisons = [];
  var gourds = [];
  var gourdBeams = [];
  var chakrams = [];      // 紫金乾坤圈 / 混天乾坤双轮
  var banners = [];       // 招魂镇魔幡 / 万魂青莲仙幡
  var bannerWisps = [];   // 仙幡追踪剑灵
  var wanJianSwords = [];
  var dartSwords = [];

  function vfx() {
    return global.Trial2VFX;
  }

  function reset() {
    weapons = { flying_sword: 1 };
    passives = {};
    evolved = {};
    relics = {};
    rerollsLeft = 2;
    orbitAngle = 0;
    orbitOuterAngle = 0;
    swordHitMap = {};
    dartTimer = 0;
    inBannerAura = false;
    yinYangPhase = 'yang';
    cdTimers = {
      taiji_seal: 1.2,
      spirit_chain: 1.6,
      alchemy_cannon: 1.4,
      bamboo_prison: 2.2,
      spirit_gourd: 2.6,
      qiankun_ring: 1.5,
      soul_banner: 1.8
    };
    relicTimers = {
      bell: 2.5,
      toad: 5.0,
      monkey: 3.0,
      yinyang: 10.0
    };
    seals = [];
    chains = [];
    fireballs = [];
    firePools = [];
    prisons = [];
    gourds = [];
    gourdBeams = [];
    chakrams = [];
    banners = [];
    bannerWisps = [];
    wanJianSwords = [];
    dartSwords = [];
  }

  function grantRelic(relicId, player) {
    if (!relicId || relics[relicId]) return false;
    relics[relicId] = true;
    if (relicId === 'relic_ginseng' && player) {
      var bonus = Math.round(player.maxHp * 0.25);
      player.maxHp += bonus;
      player.hp = Math.min(player.maxHp, player.hp + bonus + 35);
    }
    return true;
  }

  function getRelicCount() {
    return Object.keys(relics).length;
  }

  function getRelicsList() {
    var out = [];
    var keys = Object.keys(relics);
    for (var i = 0; i < keys.length; i++) {
      var r = CFG.RELICS[keys[i]];
      if (r) out.push(r);
    }
    return out;
  }

  function getStats() {
    var sh = passives.sword_heart || 0;
    var tr = passives.thunder_root || 0;
    var ws = passives.wind_step || 0;
    var sa = passives.spirit_absorb || 0;
    var fc = passives.flame_core || 0;
    var isYin = relics.relic_yinyang && yinYangPhase === 'yin';
    var isYang = relics.relic_yinyang && yinYangPhase === 'yang';

    // 增伤采用加法池 + 0.55 以上软上限衰减，防止后期多乘区叠爆拉开过大输出差
    var rawDmgBonus = sh * 0.10 + (inBannerAura ? (evolved.soul_banner ? 0.20 : 0.14) : 0);
    var softDmgBonus = rawDmgBonus <= 0.55 ? rawDmgBonus : (0.55 + (rawDmgBonus - 0.55) * 0.55);

    return {
      dmgMult: 1 + softDmgBonus,
      cdMult: Math.max(0.62, (1 - tr * 0.07) * (isYin ? 0.86 : 1.0)),
      spinMult: isYin ? 1.20 : 1.0,
      intentMult: 1 + tr * 0.16,
      speedMult: 1 + ws * 0.09,
      pickupMult: (1 + sa * 0.28) * (relics.relic_toad ? 1.60 : 1.0),
      expMult: 1 + sa * 0.12,
      critChance: Math.min(0.50, 0.12 + fc * 0.06 + (isYang ? 0.18 : 0)),
      areaMult: 1 + fc * 0.10
    };
  }

  // -------------------- 主动大招：万剑归宗 --------------------
  function triggerWanJian(player, enemiesApi, callbacks) {
    if (player.intent < player.intentMax) return false;
    player.intent = 0;
    player.wanJianTimer = 2.6;

    var lv = weapons.flying_sword || 1;
    var isEvo = !!evolved.flying_sword;
    var count = isEvo ? 24 : (14 + lv * 2);
    var stats = getStats();
    var baseDmg = (isEvo ? 125 : (72 + lv * 15)) * stats.dmgMult;

    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2;
      wanJianSwords.push({
        x: player.x + Math.cos(a) * 34,
        y: player.y + Math.sin(a) * 34,
        vx: Math.cos(a) * 145,
        vy: Math.sin(a) * 145,
        angle: a,
        delay: 0.1 + (i % 6) * 0.04,
        life: 2.5,
        dmg: baseDmg,
        gold: isEvo || (i % 3 === 0),
        fire: player.fireSwordTimer > 0,
        hitIds: {}
      });
    }

    if (vfx()) vfx().spawnRealmBurst(player.x, player.y, isEvo ? '#fbbf24' : '#38bdf8');
    if (callbacks && callbacks.onWanJian) callbacks.onWanJian();
    return true;
  }

  // -------------------- 伤害辅助（含锁妖灵链传导 & 暴击） --------------------
  function dealSkillDamage(enemy, dmg, forceCrit, enemiesApi, player, stats, opts) {
    if (!enemy || enemy.hp <= 0) return;
    var isCrit = forceCrit || (Math.random() < stats.critChance);
    var finalDmg = isCrit ? dmg * 1.40 : dmg;
    var actual = enemiesApi.damageEnemy(enemy, finalDmg, isCrit, opts);
    if (actual > 0 && player && !(opts && opts.noIntent)) {
      var gain = (opts && opts.intentGain) || 1.8;
      var lanternMult = player.inLanternZone ? 1.5 : 1.0;
      player.intent = Math.min(player.intentMax, player.intent + gain * stats.intentMult * lanternMult);
    }

    if (actual > 0 && !(opts && opts.fromChain) && chains.length > 0) {
      for (var c = 0; c < chains.length; c++) {
        var ch = chains[c];
        if (ch.ids[enemy.id]) {
          var shareDmg = Math.max(5, Math.round(actual * ch.shareRatio));
          for (var k = 0; k < ch.targets.length; k++) {
            var other = ch.targets[k];
            if (other && other.id !== enemy.id && other.hp > 0) {
              enemiesApi.damageEnemy(other, shareDmg, false, { fromChain: true, color: ch.evolved ? '#c084fc' : '#fde047' });
              if (ch.evolved && vfx() && Math.random() < 0.45) {
                vfx().spawnLightningBolt(enemy.x, enemy.y, other.x, other.y, '#c084fc', 2.4);
              }
            }
          }
          break;
        }
      }
    }
  }

  function findDenseCluster(player, enemies, maxDist) {
    var best = null;
    var bestScore = -1;
    var maxD2 = maxDist * maxDist;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.hp <= 0 || e.dormant) continue;
      var dx = e.x - player.x;
      var dy = e.y - player.y;
      if (dx * dx + dy * dy > maxD2) continue;
      var score = e.isBoss ? 5 : 1;
      for (var j = 0; j < enemies.length; j++) {
        if (i === j) continue;
        var o = enemies[j];
        if (o.hp <= 0 || o.dormant) continue;
        var ox = o.x - e.x;
        var oy = o.y - e.y;
        if (ox * ox + oy * oy < 145 * 145) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  function findNearestEnemy(x, y, enemies, maxDist, preferBoss) {
    var best = null;
    var bestVal = Infinity;
    var maxD2 = maxDist * maxDist;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.hp <= 0 || e.dormant) continue;
      if (e.isNeutral && !e.provoked && !preferBoss) continue;
      var d2 = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d2 > maxD2) continue;
      var val = preferBoss && e.isBoss ? d2 * 0.35 : d2;
      if (val < bestVal) {
        bestVal = val;
        best = e;
      }
    }
    return best;
  }

  function getSwordConfigs() {
    var lv = weapons.flying_sword || 1;
    var isEvo = !!evolved.flying_sword;
    if (isEvo) {
      return {
        evolved: true,
        rings: [
          { count: 4, radius: 88, speed: 4.1, dmg: 52, scale: 0.96, gold: false, dir: 1 },
          { count: 8, radius: 154, speed: 3.2, dmg: 60, scale: 1.20, gold: true, dir: -1 }
        ]
      };
    }
    var counts = [0, 2, 3, 4, 6, 8];
    var radii  = [0, 92, 102, 112, 124, 136];
    var speeds = [0, 2.4, 2.65, 2.9, 3.15, 3.4];
    var dmgs   = [0, 26, 33, 40, 47, 54];
    var scales = [0, 0.95, 1.0, 1.04, 1.08, 1.15];
    return {
      evolved: false,
      rings: [
        { count: counts[lv], radius: radii[lv], speed: speeds[lv], dmg: dmgs[lv], scale: scales[lv], gold: lv >= 5, dir: 1 }
      ]
    };
  }

  // -------------------- 主更新 --------------------
  function update(dt, time, player, enemiesApi, worldApi, callbacks) {
    // 检查玩家是否位于招魂镇魔幡阵内
    inBannerAura = false;
    for (var biCheck = 0; biCheck < banners.length; biCheck++) {
      var bn0 = banners[biCheck];
      if (Math.hypot(player.x - bn0.x, player.y - bn0.y) <= bn0.auraRadius) {
        inBannerAura = true;
        break;
      }
    }

    var stats = getStats();
    var enemies = enemiesApi.getEnemies();
    var chests = enemiesApi.getChests ? enemiesApi.getChests() : [];
    var isFire = player.fireSwordTimer > 0;

    // 0. 五大上古仙宝被动机制
    if (relics.relic_ginseng && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 2.8 * dt);
    }
    if (relics.relic_yinyang) {
      relicTimers.yinyang -= dt;
      if (relicTimers.yinyang <= 0) {
        relicTimers.yinyang = 10.0;
        yinYangPhase = yinYangPhase === 'yang' ? 'yin' : 'yang';
        if (vfx()) vfx().spawnRing(player.x, player.y, 110, yinYangPhase === 'yang' ? '#fbbf24' : '#38bdf8', 3.5, 0.45);
      }
    }
    if (relics.relic_bell) {
      relicTimers.bell -= dt;
      if (relicTimers.bell <= 0) {
        relicTimers.bell = 7.0;
        var bellR = 265;
        if (vfx()) vfx().spawnExplosion(player.x, player.y, bellR, '#fde047', 22);
        if (enemiesApi.clearEnemyBulletsInRadius) enemiesApi.clearEnemyBulletsInRadius(player.x, player.y, bellR);
        for (var eiB = 0; eiB < enemies.length; eiB++) {
          var eB = enemies[eiB];
          if (eB.hp <= 0 || eB.dormant) continue;
          var dB = Math.hypot(eB.x - player.x, eB.y - player.y);
          if (dB <= bellR + eB.radius) {
            dealSkillDamage(eB, 92 * stats.dmgMult, false, enemiesApi, player, stats, {
              knockX: eB.x - player.x,
              knockY: eB.y - player.y,
              knockForce: eB.isBoss ? 25 : 220,
              color: '#fef08a'
            });
          }
        }
      }
    }
    if (relics.relic_toad) {
      relicTimers.toad -= dt;
      if (relicTimers.toad <= 0) {
        relicTimers.toad = 9.0;
        var ta = Math.random() * Math.PI * 2;
        var tx = player.x + Math.cos(ta) * 76;
        var ty = player.y + Math.sin(ta) * 76;
        enemiesApi.spawnGem(tx, ty, 68, '#fbbf24');
        if (vfx()) vfx().spawnRing(tx, ty, 45, '#fde047', 2.5, 0.35);
      }
    }
    if (relics.relic_monkey) {
      relicTimers.monkey -= dt;
      if (relicTimers.monkey <= 0) {
        relicTimers.monkey = 6.0;
        var mt = findNearestEnemy(player.x, player.y, enemies, 420, true);
        var ma = mt ? Math.atan2(mt.y - player.y, mt.x - player.x) : player.facing;
        var sweepR = 235 * stats.areaMult;
        if (vfx()) vfx().spawnCudgelSweep(player.x, player.y, ma, sweepR);
        for (var eiM = 0; eiM < enemies.length; eiM++) {
          var eM = enemies[eiM];
          if (eM.hp <= 0 || eM.dormant) continue;
          var dxM = eM.x - player.x;
          var dyM = eM.y - player.y;
          var dM = Math.hypot(dxM, dyM);
          if (dM <= sweepR + eM.radius) {
            var diffM = Math.atan2(dyM, dxM) - ma;
            while (diffM > Math.PI) diffM -= Math.PI * 2;
            while (diffM < -Math.PI) diffM += Math.PI * 2;
            if (Math.abs(diffM) <= 1.25) {
              dealSkillDamage(eM, 145 * stats.dmgMult, true, enemiesApi, player, stats, {
                knockX: dxM, knockY: dyM, knockForce: eM.isBoss ? 24 : 210, color: '#fbbf24'
              });
            }
          }
        }
      }
    }

    // 1. 本命青锋剑阵（环绕传统大宝剑 + 可砍爆仙侠宝箱）
    var cfg = getSwordConfigs();
    var boost = (player.wanJianTimer > 0 ? 1.38 : 1.0) * stats.spinMult;
    orbitAngle += cfg.rings[0].speed * boost * dt;
    if (cfg.rings.length > 1) {
      orbitOuterAngle -= cfg.rings[1].speed * boost * dt;
    }

    for (var rIdx = 0; rIdx < cfg.rings.length; rIdx++) {
      var ring = cfg.rings[rIdx];
      var baseAng = rIdx === 0 ? orbitAngle : orbitOuterAngle;
      var hitDmg = ring.dmg * stats.dmgMult * (isFire ? 1.25 : 1.0);
      var swordHitR = 27 * ring.scale * stats.areaMult;

      for (var s = 0; s < ring.count; s++) {
        var ang = baseAng + (s / ring.count) * Math.PI * 2;
        var sx = player.x + Math.cos(ang) * ring.radius;
        var sy = player.y + Math.sin(ang) * ring.radius;
        var tangent = ang + (ring.dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

        // 命中敌人
        for (var ei = 0; ei < enemies.length; ei++) {
          var e = enemies[ei];
          if (e.hp <= 0 || e.dormant) continue;
          var key = rIdx + '_' + e.id;
          if (swordHitMap[key] && swordHitMap[key] > time) continue;
          var dx = e.x - sx;
          var dy = e.y - sy;
          var rr = swordHitR + e.radius;
          if (dx * dx + dy * dy <= rr * rr) {
            swordHitMap[key] = time + (cfg.evolved ? 0.20 : 0.24);
            // 高风险高回报「贴身剑心」：贴近敌人/Boss ≤140px 斩击额外 +24% 伤害与 +40% 剑意
            var distToP = Math.hypot(e.x - player.x, e.y - player.y);
            var closeRisk = distToP <= 140;
            var finalSwordDmg = closeRisk ? hitDmg * 1.24 : hitDmg;
            dealSkillDamage(e, finalSwordDmg, false, enemiesApi, player, stats, {
              intentGain: closeRisk ? 3.2 : 2.2,
              knockX: dx,
              knockY: dy,
              knockForce: e.isBoss ? 12 : 98,
              burn: isFire ? 2.4 : 0,
              color: closeRisk ? '#fde047' : null
            });
            if (vfx()) vfx().spawnSwordHit(sx, sy, tangent, { fire: isFire, gold: ring.gold || closeRisk, big: cfg.evolved || closeRisk });
            if (callbacks && callbacks.onSwordHit) callbacks.onSwordHit(sx, sy, isFire);
          }
        }

        // 命中可击破仙侠宝箱
        for (var chi = 0; chi < chests.length; chi++) {
          var chObj = chests[chi];
          if (chObj.hp <= 0) continue;
          var cKey = 'c_' + rIdx + '_' + chObj.id;
          if (swordHitMap[cKey] && swordHitMap[cKey] > time) continue;
          if (Math.hypot(chObj.x - sx, chObj.y - sy) <= swordHitR + chObj.radius) {
            swordHitMap[cKey] = time + 0.24;
            enemiesApi.damageChest(chObj, hitDmg);
            if (vfx()) vfx().spawnSwordHit(chObj.x, chObj.y, tangent, { gold: true });
          }
        }
      }
    }

    // 诛仙十二剑轮自动飞刺
    if (cfg.evolved) {
      dartTimer -= dt;
      if (dartTimer <= 0) {
        var dtgt = findNearestEnemy(player.x, player.y, enemies, 580, true);
        if (dtgt) {
          dartTimer = 0.95 * stats.cdMult;
          var da = Math.atan2(dtgt.y - player.y, dtgt.x - player.x);
          dartSwords.push({
            x: player.x, y: player.y,
            vx: Math.cos(da) * 710, vy: Math.sin(da) * 710,
            angle: da, life: 1.15,
            dmg: 70 * stats.dmgMult * (isFire ? 1.25 : 1),
            hitIds: {}
          });
        }
      }
    }

    // 2. 太极镇魔印 / 翻天八卦神印
    if (weapons.taiji_seal > 0) {
      cdTimers.taiji_seal -= dt;
      if (cdTimers.taiji_seal <= 0) {
        var tLv = weapons.taiji_seal;
        var tEvo = !!evolved.taiji_seal;
        var tTarget = findDenseCluster(player, enemies, 480);
        if (tTarget) {
          cdTimers.taiji_seal = Math.max(1.5, (3.8 - tLv * 0.26) * stats.cdMult);
          seals.push({
            x: tTarget.x, y: tTarget.y,
            radius: (tEvo ? 152 : (88 + tLv * 11)) * stats.areaMult,
            fallTimer: 0.4, maxFall: 0.4, slammed: false,
            evolved: tEvo, lingerTimer: tEvo ? 4.6 : 0.45, tickTimer: 0,
            dmg: (tEvo ? 195 : (90 + tLv * 26)) * stats.dmgMult
          });
        } else {
          cdTimers.taiji_seal = 0.35;
        }
      }
    }

    // 3. 锁妖灵链 / 九霄缚龙雷链
    if (weapons.spirit_chain > 0) {
      cdTimers.spirit_chain -= dt;
      if (cdTimers.spirit_chain <= 0) {
        var cLv = weapons.spirit_chain;
        var cEvo = !!evolved.spirit_chain;
        var first = findNearestEnemy(player.x, player.y, enemies, 430, true);
        if (first) {
          cdTimers.spirit_chain = Math.max(2.1, (5.1 - cLv * 0.34) * stats.cdMult);
          var maxNodes = cEvo ? 7 : (2 + cLv);
          var nodes = [first];
          var used = {};
          used[first.id] = true;
          var cur = first;
          for (var n = 1; n < maxNodes; n++) {
            var bestN = null;
            var bestD = 270 * 270;
            for (var j = 0; j < enemies.length; j++) {
              var cand = enemies[j];
              if (cand.hp <= 0 || cand.dormant || used[cand.id]) continue;
              var d2 = (cand.x - cur.x) * (cand.x - cur.x) + (cand.y - cur.y) * (cand.y - cur.y);
              if (d2 < bestD) { bestD = d2; bestN = cand; }
            }
            if (!bestN) break;
            nodes.push(bestN);
            used[bestN.id] = true;
            cur = bestN;
          }
          if (nodes.length >= 2) {
            chains.push({
              targets: nodes, ids: used,
              life: cEvo ? 5.2 : (3.6 + cLv * 0.25),
              shareRatio: cEvo ? 0.54 : (0.26 + cLv * 0.05),
              evolved: cEvo, zapTimer: 0.35,
              zapDmg: (cEvo ? 58 : 0) * stats.dmgMult
            });
            for (var ni = 0; ni < nodes.length; ni++) {
              dealSkillDamage(nodes[ni], (26 + cLv * 8) * stats.dmgMult, false, enemiesApi, player, stats, { fromChain: true });
              nodes[ni].slowTimer = Math.max(nodes[ni].slowTimer || 0, 1.4);
            }
          }
        } else {
          cdTimers.spirit_chain = 0.35;
        }
      }
    }

    // 4. 赤焰丹炉炮 / 焚天九品丹莲
    if (weapons.alchemy_cannon > 0) {
      cdTimers.alchemy_cannon -= dt;
      if (cdTimers.alchemy_cannon <= 0) {
        var aLv = weapons.alchemy_cannon;
        var aEvo = !!evolved.alchemy_cannon;
        var aTarget = findNearestEnemy(player.x, player.y, enemies, 470, true);
        if (aTarget) {
          cdTimers.alchemy_cannon = Math.max(1.6, (3.8 - aLv * 0.24) * stats.cdMult);
          var shots = aEvo ? 3 : (aLv >= 3 ? 2 : 1);
          var baseA = Math.atan2(aTarget.y - player.y, aTarget.x - player.x);
          for (var sh = 0; sh < shots; sh++) {
            var spread = (sh - (shots - 1) * 0.5) * 0.36;
            var dist = Math.min(365, Math.hypot(aTarget.x - player.x, aTarget.y - player.y) + sh * 22);
            fireballs.push({
              sx: player.x, sy: player.y,
              tx: player.x + Math.cos(baseA + spread) * dist,
              ty: player.y + Math.sin(baseA + spread) * dist,
              t: 0, dur: 0.45,
              evolved: aEvo,
              dmg: (aEvo ? 76 : (42 + aLv * 12)) * stats.dmgMult,
              poolRadius: (aEvo ? 120 : (68 + aLv * 9)) * stats.areaMult,
              poolDmg: (aEvo ? 26 : (14 + aLv * 4)) * stats.dmgMult
            });
          }
        } else {
          cdTimers.alchemy_cannon = 0.35;
        }
      }
    }

    // 5. 紫金乾坤圈 / 混天乾坤双轮（NEW）
    if (weapons.qiankun_ring > 0) {
      cdTimers.qiankun_ring -= dt;
      if (cdTimers.qiankun_ring <= 0) {
        var qLv = weapons.qiankun_ring;
        var qEvo = !!evolved.qiankun_ring;
        var qTarget = findNearestEnemy(player.x, player.y, enemies, 520, false);
        cdTimers.qiankun_ring = Math.max(1.5, (4.0 - qLv * 0.28) * stats.cdMult);
        var qCount = qEvo ? 2 : (qLv >= 4 ? 2 : 1);
        var qa0 = qTarget ? Math.atan2(qTarget.y - player.y, qTarget.x - player.x) : player.facing;
        for (var qi = 0; qi < qCount; qi++) {
          var qa = qa0 + (qi - (qCount - 1) * 0.5) * 0.45;
          var qSpd = qEvo ? 560 : (420 + qLv * 24);
          chakrams.push({
            x: player.x, y: player.y,
            vx: Math.cos(qa) * qSpd, vy: Math.sin(qa) * qSpd,
            radius: qEvo ? 26 : 20,
            bounces: qEvo ? 8 : (3 + qLv),
            life: qEvo ? 4.6 : 3.4,
            evolved: qEvo,
            dmg: (qEvo ? 74 : (42 + qLv * 11)) * stats.dmgMult,
            hitIds: {}
          });
        }
      }
    }

    // 6. 招魂镇魔幡 / 万魂青莲仙幡（NEW）
    if (weapons.soul_banner > 0) {
      cdTimers.soul_banner -= dt;
      if (cdTimers.soul_banner <= 0) {
        var sbLv = weapons.soul_banner;
        var sbEvo = !!evolved.soul_banner;
        cdTimers.soul_banner = Math.max(3.8, (7.6 - sbLv * 0.42) * stats.cdMult);
        // 远程追踪法宝同场限 1 面，避免超模站桩炮台破坏高风险高回报梯度
        if (banners.length >= 1) banners.shift();
        banners.push({
          x: player.x + (Math.random() - 0.5) * 48,
          y: player.y + (Math.random() - 0.5) * 48,
          auraRadius: (sbEvo ? 210 : (130 + sbLv * 14)) * stats.areaMult,
          life: sbEvo ? 9.5 : 7.0,
          maxLife: sbEvo ? 9.5 : 7.0,
          fireTimer: 0.25,
          evolved: sbEvo,
          wispCount: sbEvo ? 3 : (sbLv >= 3 ? 2 : 1),
          dmg: (sbEvo ? 50 : (26 + sbLv * 8)) * stats.dmgMult
        });
        if (vfx()) vfx().spawnRing(player.x, player.y, 130, '#2dd4bf', 3.5, 0.45);
      }
    }

    // 7. 青竹剑牢
    if (weapons.bamboo_prison > 0) {
      cdTimers.bamboo_prison -= dt;
      if (cdTimers.bamboo_prison <= 0) {
        var bLv = weapons.bamboo_prison;
        var bTarget = findNearestEnemy(player.x, player.y, enemies, 440, true);
        if (bTarget) {
          cdTimers.bamboo_prison = Math.max(2.5, (5.5 - bLv * 0.35) * stats.cdMult);
          prisons.push({
            x: bTarget.x, y: bTarget.y,
            sides: bLv >= 4 ? 6 : (bLv >= 2 ? 5 : 4),
            radius: (92 + bLv * 10) * stats.areaMult,
            life: 3.4 + bLv * 0.3, maxLife: 3.4 + bLv * 0.3,
            tickTimer: 0.1, dmg: (24 + bLv * 9) * stats.dmgMult
          });
        } else {
          cdTimers.bamboo_prison = 0.35;
        }
      }
    }

    // 8. 阴阳聚灵葫
    if (weapons.spirit_gourd > 0) {
      cdTimers.spirit_gourd -= dt;
      if (cdTimers.spirit_gourd <= 0) {
        var gLv = weapons.spirit_gourd;
        var gTarget = findNearestEnemy(player.x, player.y, enemies, 460, false);
        if (gTarget) {
          cdTimers.spirit_gourd = Math.max(2.0, (3.8 - gLv * 0.24) * stats.cdMult);
          var ga = Math.atan2(gTarget.y - player.y, gTarget.x - player.x);
          gourds.push({
            x: player.x + Math.cos(ga) * 86,
            y: player.y + Math.sin(ga) * 86,
            angle: ga, charge: 1.0, maxCharge: 1.0,
            pullRadius: (165 + gLv * 18) * stats.areaMult,
            beamDmg: (145 + gLv * 42) * stats.dmgMult,
            beamWidth: 38 + gLv * 5
          });
        } else {
          cdTimers.spirit_gourd = 0.4;
        }
      }
    }

    // -------------------- 活跃实体更新 --------------------
    // A. 太极镇魔印
    for (var si = seals.length - 1; si >= 0; si--) {
      var seal = seals[si];
      if (!seal.slammed) {
        seal.fallTimer -= dt;
        if (seal.fallTimer <= 0) {
          seal.slammed = true;
          if (vfx()) vfx().spawnExplosion(seal.x, seal.y, seal.radius * 1.15, '#fbbf24', 18);
          if (callbacks && callbacks.onSealSlam) callbacks.onSealSlam(seal.x, seal.y);
          for (var ei2 = 0; ei2 < enemies.length; ei2++) {
            var e2 = enemies[ei2];
            if (e2.hp <= 0 || e2.dormant) continue;
            if (Math.hypot(e2.x - seal.x, e2.y - seal.y) <= seal.radius + e2.radius) {
              dealSkillDamage(e2, seal.dmg, true, enemiesApi, player, stats, { intentGain: 2.8 });
              e2.slowTimer = Math.max(e2.slowTimer || 0, seal.evolved ? 2.4 : 1.5);
            }
          }
        }
      } else {
        seal.lingerTimer -= dt;
        if (seal.evolved) {
          seal.tickTimer -= dt;
          var doTick = seal.tickTimer <= 0;
          if (doTick) seal.tickTimer = 0.42;
          for (var ei3 = 0; ei3 < enemies.length; ei3++) {
            var e3 = enemies[ei3];
            if (e3.hp <= 0 || e3.dormant) continue;
            var dx3 = seal.x - e3.x;
            var dy3 = seal.y - e3.y;
            var dist3 = Math.hypot(dx3, dy3);
            if (dist3 <= seal.radius + e3.radius) {
              if (!e3.isBoss && dist3 > 14) {
                e3.x += (dx3 / dist3) * 82 * dt;
                e3.y += (dy3 / dist3) * 82 * dt;
              }
              if (doTick) dealSkillDamage(e3, seal.dmg * 0.25, false, enemiesApi, player, stats, { intentGain: 0.9 });
            }
          }
        }
        if (seal.lingerTimer <= 0) seals.splice(si, 1);
      }
    }

    // B. 锁妖灵链
    for (var ci = chains.length - 1; ci >= 0; ci--) {
      var ch = chains[ci];
      ch.life -= dt;
      ch.targets = ch.targets.filter(function (t) { return t && t.hp > 0; });
      if (ch.evolved && ch.targets.length >= 2) {
        ch.zapTimer -= dt;
        if (ch.zapTimer <= 0) {
          ch.zapTimer = 0.6;
          for (var zi = 0; zi < ch.targets.length; zi++) {
            dealSkillDamage(ch.targets[zi], ch.zapDmg, false, enemiesApi, player, stats, { fromChain: true, color: '#c084fc', intentGain: 0.7 });
            if (zi > 0 && vfx()) {
              vfx().spawnLightningBolt(ch.targets[zi - 1].x, ch.targets[zi - 1].y, ch.targets[zi].x, ch.targets[zi].y, '#c084fc', 3);
            }
          }
        }
      }
      if (ch.life <= 0 || ch.targets.length < 2) chains.splice(ci, 1);
    }

    // C. 赤焰丹炉炮 & 焚天九品丹莲
    for (var fi = fireballs.length - 1; fi >= 0; fi--) {
      var fb = fireballs[fi];
      fb.t += dt / fb.dur;
      if (vfx() && Math.random() < 0.65) {
        var curFx = fb.sx + (fb.tx - fb.sx) * fb.t;
        var curFy = fb.sy + (fb.ty - fb.sy) * fb.t - Math.sin(fb.t * Math.PI) * 95;
        vfx().spawnTrail(curFx, curFy, '#fb923c', 4.5);
      }
      if (fb.t >= 1) {
        if (vfx()) vfx().spawnExplosion(fb.tx, fb.ty, fb.poolRadius, fb.evolved ? '#fde047' : '#f97316', fb.evolved ? 22 : 14);
        for (var ei4 = 0; ei4 < enemies.length; ei4++) {
          var e4 = enemies[ei4];
          if (e4.hp <= 0 || e4.dormant) continue;
          if (Math.hypot(e4.x - fb.tx, e4.y - fb.ty) <= fb.poolRadius + e4.radius) {
            dealSkillDamage(e4, fb.dmg, fb.evolved, enemiesApi, player, stats, { color: '#fb923c', intentGain: 1.5 });
          }
        }
        firePools.push({
          x: fb.tx, y: fb.ty, radius: fb.poolRadius,
          evolved: fb.evolved,
          life: fb.evolved ? 5.2 : 4.3, maxLife: fb.evolved ? 5.2 : 4.3,
          tickTimer: 0.25, dmg: fb.poolDmg
        });
        fireballs.splice(fi, 1);
      }
    }
    for (var pi = firePools.length - 1; pi >= 0; pi--) {
      var fp = firePools[pi];
      fp.life -= dt;
      fp.tickTimer -= dt;
      if (fp.tickTimer <= 0) {
        fp.tickTimer = fp.evolved ? 0.36 : 0.42;
        if (fp.evolved && vfx()) vfx().spawnRing(fp.x, fp.y, fp.radius * 1.05, '#fb923c', 2.4, 0.3);
        for (var ei5 = 0; ei5 < enemies.length; ei5++) {
          var e5 = enemies[ei5];
          if (e5.hp <= 0 || e5.dormant) continue;
          if (Math.hypot(e5.x - fp.x, e5.y - fp.y) <= fp.radius + e5.radius) {
            dealSkillDamage(e5, fp.dmg, false, enemiesApi, player, stats, { color: '#fdba74', intentGain: 0.6 });
          }
        }
      }
      if (fp.life <= 0) firePools.splice(pi, 1);
    }

    // D. 紫金乾坤圈 / 混天乾坤双轮
    for (var qi2 = chakrams.length - 1; qi2 >= 0; qi2--) {
      var ck = chakrams[qi2];
      ck.life -= dt;
      ck.x += ck.vx * dt;
      ck.y += ck.vy * dt;
      if (vfx() && Math.random() < 0.75) {
        vfx().spawnTrail(ck.x, ck.y, ck.evolved ? '#f97316' : '#fbbf24', ck.evolved ? 5.5 : 4);
      }
      // 视野边缘反弹（相对玩家 ±520x320）
      if (Math.abs(ck.x - player.x) > 520) { ck.vx = -ck.vx; ck.x = player.x + Math.sign(ck.x - player.x) * 518; ck.bounces--; }
      if (Math.abs(ck.y - player.y) > 330) { ck.vy = -ck.vy; ck.y = player.y + Math.sign(ck.y - player.y) * 328; ck.bounces--; }

      for (var eiQ = 0; eiQ < enemies.length; eiQ++) {
        var eQ = enemies[eiQ];
        if (eQ.hp <= 0 || eQ.dormant) continue;
        if (ck.hitIds[eQ.id] && ck.hitIds[eQ.id] > time) continue;
        if (Math.hypot(eQ.x - ck.x, eQ.y - ck.y) <= ck.radius + eQ.radius) {
          ck.hitIds[eQ.id] = time + 0.25;
          dealSkillDamage(eQ, ck.dmg, ck.evolved, enemiesApi, player, stats, { color: '#fbbf24', intentGain: 1.6 });
          if (ck.evolved && vfx()) vfx().spawnExplosion(ck.x, ck.y, 70, '#f97316', 10);
          // 弹向下一个最近敌人
          var nextT = findNearestEnemy(ck.x, ck.y, enemies, 340, false);
          if (nextT && nextT.id !== eQ.id) {
            var spdQ = Math.hypot(ck.vx, ck.vy);
            var naQ = Math.atan2(nextT.y - ck.y, nextT.x - ck.x);
            ck.vx = Math.cos(naQ) * spdQ;
            ck.vy = Math.sin(naQ) * spdQ;
            ck.bounces--;
          }
        }
      }
      if (ck.life <= 0 || ck.bounces <= 0) chakrams.splice(qi2, 1);
    }

    // E. 招魂镇魔幡 & 追踪剑灵
    for (var bni = banners.length - 1; bni >= 0; bni--) {
      var bn = banners[bni];
      bn.life -= dt;
      bn.fireTimer -= dt;
      if (bn.fireTimer <= 0) {
        bn.fireTimer = bn.evolved ? 0.68 : 0.88;
        for (var wiB = 0; wiB < bn.wispCount; wiB++) {
          var waB = Math.random() * Math.PI * 2;
          bannerWisps.push({
            x: bn.x, y: bn.y - 18,
            angle: waB, life: 2.1,
            dmg: bn.dmg, evolved: bn.evolved
          });
        }
      }
      if (bn.life <= 0) banners.splice(bni, 1);
    }
    for (var bwi = bannerWisps.length - 1; bwi >= 0; bwi--) {
      var bw = bannerWisps[bwi];
      bw.life -= dt;
      var btgt = findNearestEnemy(bw.x, bw.y, enemies, 560, true);
      if (btgt) {
        var taB = Math.atan2(btgt.y - bw.y, btgt.x - bw.x);
        var dfB = taB - bw.angle;
        while (dfB > Math.PI) dfB -= Math.PI * 2;
        while (dfB < -Math.PI) dfB += Math.PI * 2;
        bw.angle += dfB * Math.min(1, dt * 7.5);
      }
      bw.x += Math.cos(bw.angle) * 480 * dt;
      bw.y += Math.sin(bw.angle) * 480 * dt;
      if (vfx() && Math.random() < 0.5) vfx().spawnTrail(bw.x, bw.y, '#5eead4', 3.2);
      var hitB = false;
      for (var eiBW = 0; eiBW < enemies.length; eiBW++) {
        var eBW = enemies[eiBW];
        if (eBW.hp <= 0 || eBW.dormant) continue;
        if (Math.hypot(eBW.x - bw.x, eBW.y - bw.y) <= 18 + eBW.radius) {
          dealSkillDamage(eBW, bw.dmg, false, enemiesApi, player, stats, { color: '#5eead4', intentGain: 1.0 });
          if (vfx()) vfx().spawnSwordHit(bw.x, bw.y, bw.angle, { big: bw.evolved });
          hitB = true;
          break;
        }
      }
      if (hitB || bw.life <= 0) bannerWisps.splice(bwi, 1);
    }

    // F. 青竹剑牢
    for (var bi = prisons.length - 1; bi >= 0; bi--) {
      var pr = prisons[bi];
      pr.life -= dt;
      pr.tickTimer -= dt;
      var hitTick = pr.tickTimer <= 0;
      if (hitTick) pr.tickTimer = 0.38;
      for (var ei6 = 0; ei6 < enemies.length; ei6++) {
        var e6 = enemies[ei6];
        if (e6.hp <= 0 || e6.dormant) continue;
        if (Math.hypot(e6.x - pr.x, e6.y - pr.y) <= pr.radius + e6.radius) {
          e6.slowTimer = Math.max(e6.slowTimer || 0, 0.45);
          if (hitTick) dealSkillDamage(e6, pr.dmg, false, enemiesApi, player, stats, { color: '#34d399', intentGain: 0.9 });
        }
      }
      if (pr.life <= 0) prisons.splice(bi, 1);
    }

    // G. 阴阳聚灵葫 & 冲击波
    for (var gi = gourds.length - 1; gi >= 0; gi--) {
      var gd = gourds[gi];
      gd.charge -= dt;
      for (var ei7 = 0; ei7 < enemies.length; ei7++) {
        var e7 = enemies[ei7];
        if (e7.hp <= 0 || e7.dormant || e7.isBoss) continue;
        var dx7 = gd.x - e7.x;
        var dy7 = gd.y - e7.y;
        var d7 = Math.hypot(dx7, dy7);
        if (d7 > 18 && d7 < gd.pullRadius) {
          e7.x += (dx7 / d7) * 145 * dt;
          e7.y += (dy7 / d7) * 145 * dt;
        }
      }
      if (gd.charge <= 0) {
        var aim = findNearestEnemy(gd.x, gd.y, enemies, 520, true);
        var ba = aim ? Math.atan2(aim.y - gd.y, aim.x - gd.x) : gd.angle;
        var beamLen = 540;
        gourdBeams.push({ x: gd.x, y: gd.y, angle: ba, len: beamLen, width: gd.beamWidth, life: 0.36, maxLife: 0.36 });
        var cosA = Math.cos(ba);
        var sinA = Math.sin(ba);
        for (var ei8 = 0; ei8 < enemies.length; ei8++) {
          var e8 = enemies[ei8];
          if (e8.hp <= 0 || e8.dormant) continue;
          var rx = e8.x - gd.x;
          var ry = e8.y - gd.y;
          var proj = rx * cosA + ry * sinA;
          var perp = Math.abs(-rx * sinA + ry * cosA);
          if (proj >= -10 && proj <= beamLen && perp <= gd.beamWidth * 0.65 + e8.radius) {
            dealSkillDamage(e8, gd.beamDmg, true, enemiesApi, player, stats, { color: '#67e8f9', intentGain: 2.0 });
          }
        }
        gourds.splice(gi, 1);
      }
    }
    for (var gbi = gourdBeams.length - 1; gbi >= 0; gbi--) {
      gourdBeams[gbi].life -= dt;
      if (gourdBeams[gbi].life <= 0) gourdBeams.splice(gbi, 1);
    }

    // H. 万剑归宗 & 诛仙飞刺
    for (var wi = wanJianSwords.length - 1; wi >= 0; wi--) {
      var ws = wanJianSwords[wi];
      ws.life -= dt;
      if (ws.delay > 0) {
        ws.delay -= dt;
        ws.x += ws.vx * dt * 0.4;
        ws.y += ws.vy * dt * 0.4;
      } else {
        var wt = findNearestEnemy(ws.x, ws.y, enemies, 780, true);
        if (wt) {
          var targetA = Math.atan2(wt.y - ws.y, wt.x - ws.x);
          var diff = targetA - ws.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ws.angle += diff * Math.min(1, dt * 8.5);
        }
        ws.x += Math.cos(ws.angle) * 780 * dt;
        ws.y += Math.sin(ws.angle) * 780 * dt;
        if (vfx() && Math.random() < 0.55) vfx().spawnTrail(ws.x, ws.y, ws.gold ? '#fde047' : '#67e8f9', 4);

        for (var ei9 = 0; ei9 < enemies.length; ei9++) {
          var e9 = enemies[ei9];
          if (e9.hp <= 0 || e9.dormant) continue;
          if (ws.hitIds[e9.id] && ws.hitIds[e9.id] > time) continue;
          if (Math.hypot(e9.x - ws.x, e9.y - ws.y) <= 28 + e9.radius) {
            ws.hitIds[e9.id] = time + 0.28;
            dealSkillDamage(e9, ws.dmg, true, enemiesApi, player, stats, { noIntent: true, color: '#fef08a' });
            if (vfx()) vfx().spawnSwordHit(ws.x, ws.y, ws.angle, { gold: ws.gold, big: true });
          }
        }
      }
      if (ws.life <= 0) wanJianSwords.splice(wi, 1);
    }

    for (var di = dartSwords.length - 1; di >= 0; di--) {
      var ds = dartSwords[di];
      ds.life -= dt;
      ds.x += ds.vx * dt;
      ds.y += ds.vy * dt;
      if (vfx() && Math.random() < 0.5) vfx().spawnTrail(ds.x, ds.y, '#fde047', 3.5);
      for (var ei10 = 0; ei10 < enemies.length; ei10++) {
        var e10 = enemies[ei10];
        if (e10.hp <= 0 || e10.dormant || ds.hitIds[e10.id]) continue;
        if (Math.hypot(e10.x - ds.x, e10.y - ds.y) <= 24 + e10.radius) {
          ds.hitIds[e10.id] = true;
          dealSkillDamage(e10, ds.dmg, true, enemiesApi, player, stats, { color: '#fde047', intentGain: 1.4 });
          if (vfx()) vfx().spawnSwordHit(ds.x, ds.y, ds.angle, { gold: true });
        }
      }
      if (ds.life <= 0) dartSwords.splice(di, 1);
    }

    if (Math.floor(time * 2) !== Math.floor((time - dt) * 2)) {
      for (var hk in swordHitMap) {
        if (swordHitMap[hk] < time - 1) delete swordHitMap[hk];
      }
    }
  }

  // -------------------- 渲染所有法宝与环绕大宝剑 --------------------
  function render(ctx, time, player, worldApi) {
    var zone = worldApi.getZoneAt(player.x, player.y);
    var isFire = player.fireSwordTimer > 0;
    var isIce = zone && zone.id === 'ice_lake';

    // 太极两仪图玩家状态光环
    if (relics.relic_yinyang) {
      ctx.save();
      ctx.strokeStyle = yinYangPhase === 'yang' ? 'rgba(251, 191, 36, 0.55)' : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(player.x, player.y, 44, time * 2, time * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1. 招魂镇魔幡阵地与旌旗
    for (var bni = 0; bni < banners.length; bni++) {
      var bn = banners[bni];
      var ba = Math.min(1, bn.life / 0.8);
      ctx.save();
      ctx.globalAlpha = ba;
      // 阵法领域
      ctx.fillStyle = bn.evolved ? 'rgba(45, 212, 191, 0.14)' : 'rgba(56, 189, 248, 0.11)';
      ctx.strokeStyle = bn.evolved ? '#fde047' : '#2dd4bf';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(bn.x, bn.y, bn.auraRadius, time * 0.6, time * 0.6 + Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      // 幡杆与飘动青符幡布
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bn.x, bn.y + 8);
      ctx.lineTo(bn.x, bn.y - 46);
      ctx.stroke();
      ctx.fillStyle = bn.evolved ? '#0d9488' : '#0369a1';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      var wave = Math.sin(time * 6) * 5;
      ctx.beginPath();
      ctx.moveTo(bn.x, bn.y - 44);
      ctx.lineTo(bn.x + 24, bn.y - 40 + wave);
      ctx.lineTo(bn.x + 20, bn.y - 10 + wave);
      ctx.lineTo(bn.x, bn.y - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. 丹火莲池（含焚天九品丹莲花瓣纹）
    for (var i = 0; i < firePools.length; i++) {
      var fp = firePools[i];
      var alpha = Math.min(1, fp.life / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      var fg = ctx.createRadialGradient(fp.x, fp.y, 10, fp.x, fp.y, fp.radius);
      fg.addColorStop(0, fp.evolved ? 'rgba(254, 240, 138, 0.65)' : 'rgba(254, 215, 170, 0.52)');
      fg.addColorStop(0.55, 'rgba(234, 88, 12, 0.42)');
      fg.addColorStop(1, 'rgba(154, 52, 18, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, fp.radius, 0, Math.PI * 2);
      ctx.fill();
      if (fp.evolved) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = 2.2;
        for (var pt = 0; pt < 6; pt++) {
          var pa = time * 1.1 + (pt / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(fp.x + Math.cos(pa) * fp.radius * 0.42, fp.y + Math.sin(pa) * fp.radius * 0.42, fp.radius * 0.34, fp.radius * 0.16, pa, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. 太极镇魔印
    for (var si = 0; si < seals.length; si++) {
      var seal = seals[si];
      ctx.save();
      if (!seal.slammed) {
        var fallP = 1 - Math.max(0, seal.fallTimer / seal.maxFall);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(seal.x, seal.y, seal.radius, 0, Math.PI * 2);
        ctx.stroke();
        var dropY = seal.y - (1 - fallP) * 260;
        ctx.translate(seal.x, dropY);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.38)';
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, seal.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.globalAlpha = Math.min(1, seal.lingerTimer / 0.6);
        ctx.translate(seal.x, seal.y);
        ctx.rotate(time * (seal.evolved ? 1.5 : 0.6));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, seal.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, -seal.radius * 0.35, seal.radius * 0.35, -Math.PI / 2, Math.PI / 2);
        ctx.arc(0, seal.radius * 0.35, seal.radius * 0.35, -Math.PI / 2, Math.PI / 2, true);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 青竹剑牢
    for (var bi = 0; bi < prisons.length; bi++) {
      var pr = prisons[bi];
      ctx.save();
      ctx.globalAlpha = Math.min(1, pr.life / 0.5);
      var pts = [];
      for (var k = 0; k < pr.sides; k++) {
        var a = (k / pr.sides) * Math.PI * 2 + time * 0.45;
        pts.push({ x: pr.x + Math.cos(a) * pr.radius, y: pr.y + Math.sin(a) * pr.radius });
      }
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (var k2 = 0; k2 < pts.length; k2++) {
        if (k2 === 0) ctx.moveTo(pts[k2].x, pts[k2].y);
        else ctx.lineTo(pts[k2].x, pts[k2].y);
      }
      ctx.closePath();
      ctx.stroke();
      for (var k3 = 0; k3 < pts.length; k3++) {
        ctx.fillStyle = '#059669';
        ctx.fillRect(pts[k3].x - 4, pts[k3].y - 26, 8, 30);
        ctx.fillStyle = '#a7f3d0';
        ctx.beginPath();
        ctx.moveTo(pts[k3].x, pts[k3].y - 36);
        ctx.lineTo(pts[k3].x + 5, pts[k3].y - 24);
        ctx.lineTo(pts[k3].x - 5, pts[k3].y - 24);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. 锁妖灵链
    for (var ci = 0; ci < chains.length; ci++) {
      var ch = chains[ci];
      if (ch.targets.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = ch.evolved ? '#c084fc' : '#facc15';
      ctx.lineWidth = ch.evolved ? 3.5 : 2.6;
      ctx.shadowColor = ch.evolved ? '#a855f7' : '#f59e0b';
      ctx.shadowBlur = 10;
      ctx.setLineDash([10, 5]);
      ctx.lineDashOffset = -time * 52;
      ctx.beginPath();
      for (var n = 0; n < ch.targets.length; n++) {
        if (n === 0) ctx.moveTo(ch.targets[n].x, ch.targets[n].y);
        else ctx.lineTo(ch.targets[n].x, ch.targets[n].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 6. 阴阳聚灵葫 & 冲击波
    for (var gi = 0; gi < gourds.length; gi++) {
      var gd = gourds[gi];
      ctx.save();
      ctx.translate(gd.x, gd.y);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, gd.pullRadius * (gd.charge / gd.maxCharge), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 6, 10, 0, Math.PI * 2);
      ctx.arc(0, -6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (var gbi = 0; gbi < gourdBeams.length; gbi++) {
      var gb = gourdBeams[gbi];
      ctx.save();
      ctx.globalAlpha = gb.life / gb.maxLife;
      ctx.translate(gb.x, gb.y);
      ctx.rotate(gb.angle);
      var bg = ctx.createLinearGradient(0, -gb.width * 0.5, 0, gb.width * 0.5);
      bg.addColorStop(0, 'rgba(56, 189, 248, 0)');
      bg.addColorStop(0.5, 'rgba(224, 242, 254, 0.95)');
      bg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, -gb.width * 0.5, gb.len, gb.width);
      ctx.restore();
    }

    // 7. 紫金乾坤圈 / 混天乾坤双轮
    for (var qi3 = 0; qi3 < chakrams.length; qi3++) {
      var ck = chakrams[qi3];
      ctx.save();
      ctx.translate(ck.x, ck.y);
      ctx.rotate(time * 12);
      ctx.strokeStyle = ck.evolved ? '#f97316' : '#fbbf24';
      ctx.lineWidth = ck.evolved ? 6 : 4.5;
      ctx.shadowColor = ck.evolved ? '#ea580c' : '#f59e0b';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, ck.radius * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      for (var sp = 0; sp < 6; sp++) {
        var spa = (sp / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(spa) * ck.radius * 0.75, Math.sin(spa) * ck.radius * 0.75);
        ctx.lineTo(Math.cos(spa + 0.25) * ck.radius * 1.12, Math.sin(spa + 0.25) * ck.radius * 1.12);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. 仙幡追踪剑灵 & 丹火弹
    for (var bwi = 0; bwi < bannerWisps.length; bwi++) {
      var bw = bannerWisps[bwi];
      Sprites.drawFlyingSword(ctx, bw.x, bw.y, bw.angle, 0.65, { ice: true, time: time });
    }
    for (var fi = 0; fi < fireballs.length; fi++) {
      var fb = fireballs[fi];
      var fx = fb.sx + (fb.tx - fb.sx) * fb.t;
      var fy = fb.sy + (fb.ty - fb.sy) * fb.t - Math.sin(fb.t * Math.PI) * 95;
      ctx.save();
      ctx.fillStyle = '#f97316';
      ctx.shadowColor = '#ea580c';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(fx, fy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. 本命青锋剑阵（核心视觉：传统大宝剑环绕 + 剑气拖尾）
    var cfg = getSwordConfigs();
    for (var rIdx = 0; rIdx < cfg.rings.length; rIdx++) {
      var ring = cfg.rings[rIdx];
      var baseAng = rIdx === 0 ? orbitAngle : orbitOuterAngle;
      ctx.save();
      ctx.strokeStyle = isFire
        ? 'rgba(251, 146, 60, 0.26)'
        : (ring.gold ? 'rgba(251, 191, 36, 0.28)' : 'rgba(56, 189, 248, 0.24)');
      ctx.lineWidth = ring.gold ? 5 : 3.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      for (var s = 0; s < ring.count; s++) {
        var ang = baseAng + (s / ring.count) * Math.PI * 2;
        var sx = player.x + Math.cos(ang) * ring.radius;
        var sy = player.y + Math.sin(ang) * ring.radius;
        var tangent = ang + (ring.dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

        ctx.save();
        ctx.strokeStyle = isFire
          ? 'rgba(249, 115, 22, 0.58)'
          : (ring.gold ? 'rgba(253, 224, 71, 0.58)' : 'rgba(103, 232, 249, 0.55)');
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        if (ring.dir >= 0) ctx.arc(player.x, player.y, ring.radius, ang - 0.42, ang);
        else ctx.arc(player.x, player.y, ring.radius, ang, ang + 0.42);
        ctx.stroke();
        ctx.restore();

        Sprites.drawFlyingSword(ctx, sx, sy, tangent, ring.scale, {
          evolved: cfg.evolved,
          gold: ring.gold,
          fire: isFire,
          ice: isIce && !isFire && !ring.gold,
          time: time
        });
      }
    }

    // 10. 诛仙飞刺 & 万剑归宗大宝剑
    for (var di = 0; di < dartSwords.length; di++) {
      var ds = dartSwords[di];
      Sprites.drawFlyingSword(ctx, ds.x, ds.y, ds.angle, 1.05, { evolved: true, gold: true, fire: isFire, time: time });
    }
    for (var wi = 0; wi < wanJianSwords.length; wi++) {
      var ws = wanJianSwords[wi];
      Sprites.drawFlyingSword(ctx, ws.x, ws.y, ws.angle, 1.14, { evolved: true, gold: ws.gold, fire: ws.fire, time: time });
    }
  }

  // -------------------- 三选一升级池 --------------------
  function getUpgradeOptions(count) {
    var pool = [];
    var wKeys = Object.keys(CFG.WEAPONS);
    var pKeys = Object.keys(CFG.PASSIVES);

    for (var i = 0; i < wKeys.length; i++) {
      var wid = wKeys[i];
      var w = CFG.WEAPONS[wid];
      if (w.evolvedName && !evolved[wid] && (weapons[wid] || 0) >= w.maxLv && (passives[w.evolvePassive] || 0) >= 1) {
        pool.push({
          type: 'evolve', id: wid, name: w.evolvedName, icon: w.icon,
          badge: '飞升超武', desc: w.evolveDesc, priority: 10
        });
      }
    }

    for (var j = 0; j < wKeys.length; j++) {
      var id2 = wKeys[j];
      var w2 = CFG.WEAPONS[id2];
      var curLv = weapons[id2] || 0;
      if (curLv < w2.maxLv) {
        pool.push({
          type: 'weapon', id: id2, name: w2.name, icon: w2.icon,
          badge: curLv === 0 ? '新法宝' : ('Lv.' + curLv + ' → Lv.' + (curLv + 1)),
          desc: w2.desc, priority: curLv > 0 ? 3 : 2
        });
      }
    }

    for (var k = 0; k < pKeys.length; k++) {
      var pid = pKeys[k];
      var p = CFG.PASSIVES[pid];
      var pLv = passives[pid] || 0;
      if (pLv < p.maxLv) {
        pool.push({
          type: 'passive', id: pid, name: p.name, icon: p.icon,
          badge: pLv === 0 ? '修仙心法' : ('Lv.' + pLv + ' → Lv.' + (pLv + 1)),
          desc: p.desc, priority: 2
        });
      }
    }

    pool.sort(function (a, b) {
      if (a.priority === 10 && b.priority !== 10) return -1;
      if (b.priority === 10 && a.priority !== 10) return 1;
      return Math.random() - 0.5;
    });

    var picked = pool.slice(0, count || 3);
    while (picked.length < (count || 3)) {
      picked.push({
        type: 'heal', id: 'spirit_elixir', name: '九转还魂灵丹', icon: '💊',
        badge: '灵气灌顶', desc: '回复 45% 最大生命，并将「万剑归宗」剑意直接蓄满！'
      });
    }
    return picked;
  }

  function applyUpgrade(opt, player) {
    if (!opt) return;
    if (opt.type === 'evolve') {
      evolved[opt.id] = true;
      if (vfx() && player) vfx().spawnRealmBurst(player.x, player.y, '#fbbf24');
    } else if (opt.type === 'weapon') {
      weapons[opt.id] = (weapons[opt.id] || 0) + 1;
    } else if (opt.type === 'passive') {
      passives[opt.id] = (passives[opt.id] || 0) + 1;
      if (opt.id === 'earth_body' && player) {
        player.maxHp += 30;
        player.hp = Math.min(player.maxHp, player.hp + 28);
      }
    } else if (opt.type === 'heal' && player) {
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.45));
      player.intent = player.intentMax;
    }
  }

  function getHudWeapons() {
    var list = [];
    var wKeys = Object.keys(CFG.WEAPONS);
    for (var i = 0; i < wKeys.length; i++) {
      var id = wKeys[i];
      var lv = weapons[id] || 0;
      if (lv > 0) {
        var w = CFG.WEAPONS[id];
        list.push({ id: id, name: evolved[id] ? w.evolvedName : w.name, icon: w.icon, lv: lv, evolved: !!evolved[id] });
      }
    }
    return list;
  }

  global.Trial2Skills = {
    reset: reset,
    getStats: getStats,
    grantRelic: grantRelic,
    getRelicCount: getRelicCount,
    getRelicsList: getRelicsList,
    triggerWanJian: triggerWanJian,
    update: update,
    render: render,
    getUpgradeOptions: getUpgradeOptions,
    applyUpgrade: applyUpgrade,
    getHudWeapons: getHudWeapons,
    getRerollsLeft: function () { return rerollsLeft; },
    consumeReroll: function () {
      if (rerollsLeft <= 0) return false;
      rerollsLeft--;
      return true;
    }
  };
})(window);
