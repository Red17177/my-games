/* ==========================================================================
   《燃烧的奶蛙 · Burning Naiwa》竖屏弹弓蓄力塔防 (game.js)
   - 完整致敬《燃烧的蔬菜》核心玩法：底部木栅栏 + 中央大弹弓向下拉弓蓄力点燃发射
   - 6 大软陶元素奶蛙弹药：烈焰 / 冰霜 / 三连分裂 / 雷霆 / 重装炸弹 / 圣骑奶蛙
   - 5 种阶梯敌方怪物与 Boss：蓝角小恶魔 / 重甲独角仙 / 紫斑毒蘑菇 / 尖刺大黄蜂 / 巨型尖刺毛虫王
   - 零外部依赖、零 ctx.shadowBlur、全端触屏/鼠键适配、接入 PlayroomStore 奶盖币与榜单
   ========================================================================== */

(function () {
  'use strict';

  var GAME_ID = 'burning-naiwa';

  function safeRoundRect(c, x, y, w, h, r) {
    if (typeof c.roundRect === 'function') {
      c.roundRect(x, y, w, h, r);
      return;
    }
    var rad = Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }
  var W = 540;
  var H = 960;
  var FENCE_Y = 716;
  var SPIKE_Y = 660;
  var SLING_X = 270;
  var SLING_Y = 774;
  var FORK_L = { x: 226, y: 734 };
  var FORK_R = { x: 314, y: 734 };
  var MAX_PULL = 112;
  var CHARGE_TIME = 0.78;

  var FROG_ORDER = ['flame', 'frost', 'trio', 'thunder', 'bomb', 'paladin'];
  var FROG_DEFS = {
    flame:   { id: 'flame',   name: '烈焰奶蛙', cd: 0,   speed: 780, r: 22, dmg: 46, burnDmg: 96,  blastR: 46,  burnBlastR: 112, color: '#f97316' },
    frost:   { id: 'frost',   name: '冰霜奶蛙', cd: 3.2, speed: 740, r: 22, dmg: 38, burnDmg: 74,  blastR: 96,  burnBlastR: 138, color: '#38bdf8' },
    trio:    { id: 'trio',    name: '三连奶蛙', cd: 2.8, speed: 800, r: 20, dmg: 32, burnDmg: 56,  blastR: 32,  burnBlastR: 54,  color: '#facc15' },
    thunder: { id: 'thunder', name: '雷霆奶蛙', cd: 4.0, speed: 860, r: 21, dmg: 50, burnDmg: 92,  blastR: 42,  burnBlastR: 70,  color: '#fde047' },
    bomb:    { id: 'bomb',    name: '炸弹奶蛙', cd: 5.2, speed: 650, r: 25, dmg: 92, burnDmg: 170, blastR: 115, burnBlastR: 155, color: '#fb923c' },
    paladin: { id: 'paladin', name: '圣骑奶蛙', cd: 7.5, speed: 820, r: 24, dmg: 68, burnDmg: 118, blastR: 52,  burnBlastR: 78,  color: '#ef4444' }
  };

  var ENEMY_DEFS = {
    imp:              { id: 'imp',              name: '蓝角小恶魔',   hp: 62,  speed: 68, r: 21, atk: 6,  score: 100, armor: 0 },
    beetle:           { id: 'beetle',           name: '重甲独角仙',   hp: 175, speed: 42, r: 27, atk: 12, score: 220, armor: 0.45 },
    mushroom:         { id: 'mushroom',         name: '紫斑毒蘑菇',   hp: 105, speed: 48, r: 23, atk: 8,  score: 160, armor: 0, ranged: true },
    wasp:             { id: 'wasp',             name: '尖刺大黄蜂',   hp: 78,  speed: 86, r: 20, atk: 7,  score: 145, armor: 0, flyer: true },
    caterpillar_boss: { id: 'caterpillar_boss', name: '巨型尖刺毛虫王', hp: 1180, speed: 28, r: 44, atk: 24, score: 1500, armor: 0.2, boss: true }
  };

  var DECOR_ROCKS = [
    { x: 58, y: 240, rx: 28, ry: 18 }, { x: 482, y: 275, rx: 32, ry: 20 },
    { x: 46, y: 470, rx: 24, ry: 16 }, { x: 492, y: 505, rx: 28, ry: 18 }
  ];
  var DECOR_SHROOMS = [
    { x: 76, y: 210, s: 1.0 }, { x: 466, y: 228, s: 0.9 },
    { x: 64, y: 418, s: 0.85 }, { x: 478, y: 448, s: 1.05 }
  ];

  var audioCtx = null;
  var muted = false;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (_) {}
    }
    return audioCtx;
  }

  function playTone(f1, f2, dur, type, gainVal) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), now + dur);
    g.gain.setValueAtTime(gainVal || 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function sfxLaunch(burning) {
    playTone(burning ? 320 : 240, burning ? 760 : 520, 0.14, burning ? 'sawtooth' : 'triangle', 0.09);
  }
  function sfxIgnite() {
    playTone(520, 980, 0.16, 'triangle', 0.08);
  }
  function sfxBoom(big) {
    playTone(big ? 160 : 210, 42, big ? 0.28 : 0.18, 'sawtooth', big ? 0.11 : 0.08);
  }
  function sfxIce() {
    playTone(1120, 640, 0.16, 'sine', 0.07);
  }
  function sfxZap() {
    playTone(960, 320, 0.12, 'square', 0.06);
  }
  function sfxHeal() {
    playTone(523, 880, 0.22, 'triangle', 0.08);
  }
  function sfxHitWall() {
    playTone(130, 58, 0.18, 'sawtooth', 0.1);
  }

  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d');
  var dom = {
    hudWave: document.getElementById('hudWave'),
    hpFill: document.getElementById('hpFill'),
    hudHp: document.getElementById('hudHp'),
    hudScore: document.getElementById('hudScore'),
    bossBar: document.getElementById('bossBar'),
    bossName: document.getElementById('bossName'),
    bossHpFill: document.getElementById('bossHpFill'),
    bossHpText: document.getElementById('bossHpText'),
    waveToast: document.getElementById('waveToast'),
    ammoBar: document.getElementById('ammoBar'),
    btnFever: document.getElementById('btnFever'),
    feverFill: document.getElementById('feverFill'),
    feverLabel: document.getElementById('feverLabel'),
    startModal: document.getElementById('startModal'),
    overModal: document.getElementById('overModal'),
    overBadge: document.getElementById('overBadge'),
    overTitle: document.getElementById('overTitle'),
    resScore: document.getElementById('resScore'),
    resWave: document.getElementById('resWave'),
    resKills: document.getElementById('resKills'),
    resBurn: document.getElementById('resBurn'),
    naigaiBanner: document.getElementById('naigaiBanner'),
    btnStart: document.getElementById('btnStart'),
    btnStartBoard: document.getElementById('btnStartBoard'),
    btnAgain: document.getElementById('btnAgain'),
    btnOverBoard: document.getElementById('btnOverBoard'),
    btnLeaderboard: document.getElementById('btnLeaderboard'),
    btnMute: document.getElementById('btnMute'),
    btnRestart: document.getElementById('btnRestart')
  };

  var slotEls = {};
  var slotNodes = dom.ammoBar.querySelectorAll('.ammo-slot');
  for (var si = 0; si < slotNodes.length; si++) {
    slotEls[slotNodes[si].getAttribute('data-frog')] = slotNodes[si];
  }

  var state = 'menu';
  var animTime = 0;
  var lastTs = 0;
  var dpr = 1;

  var score = 0;
  var wave = 1;
  var kills = 0;
  var burningShots = 0;
  var bossesKilled = 0;
  var wallHp = 100;
  var wallMaxHp = 100;
  var wallFlash = 0;
  var shakeTime = 0;
  var shakeMag = 0;

  var fever = 0;
  var feverActiveTimer = 0;
  var selectedFrog = 'flame';
  var frogCd = {};

  var dragging = false;
  var activePointerId = null;
  var pullX = SLING_X;
  var pullY = SLING_Y;
  var chargeRatio = 0;
  var ignitedPlayed = false;

  var waveQueue = [];
  var spawnTimer = 0;
  var waveClearDelay = 0;
  var toastTimer = 0;

  var barricades = [];
  var enemies = [];
  var projectiles = [];
  var enemyBolts = [];
  var firePools = [];
  var rings = [];
  var bolts = [];
  var particles = [];
  var popups = [];

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }
  window.addEventListener('resize', resize);
  resize();

  function showToast(text, dur) {
    dom.waveToast.textContent = text;
    dom.waveToast.classList.remove('hidden');
    toastTimer = dur || 2.1;
  }

  function addShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, dur);
  }

  function addPopup(x, y, text, color, big) {
    popups.push({ x: x, y: y, text: text, color: color || '#fef08a', life: 0.95, maxLife: 0.95, big: !!big });
  }

  function spawnParticles(x, y, color, count, speed, size) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.35 + Math.random() * 0.85) * (speed || 180);
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: (size || 5) * (0.6 + Math.random() * 0.8),
        color: color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7
      });
    }
  }

  function selectFrog(id) {
    if (!FROG_DEFS[id]) return;
    selectedFrog = id;
    for (var i = 0; i < FROG_ORDER.length; i++) {
      var fid = FROG_ORDER[i];
      if (slotEls[fid]) slotEls[fid].classList.toggle('active', fid === selectedFrog);
    }
  }

  function resetGame() {
    score = 0;
    wave = 1;
    kills = 0;
    burningShots = 0;
    bossesKilled = 0;
    wallHp = 100;
    wallMaxHp = 100;
    wallFlash = 0;
    shakeTime = 0;
    fever = 0;
    feverActiveTimer = 0;
    dragging = false;
    activePointerId = null;
    pullX = SLING_X;
    pullY = SLING_Y;
    chargeRatio = 0;
    ignitedPlayed = false;

    for (var i = 0; i < FROG_ORDER.length; i++) frogCd[FROG_ORDER[i]] = 0;
    selectFrog('flame');

    barricades = [
      { x: 145, y: SPIKE_Y, w: 120, hp: 55, maxHp: 55 },
      { x: 395, y: SPIKE_Y, w: 120, hp: 55, maxHp: 55 }
    ];
    enemies = [];
    projectiles = [];
    enemyBolts = [];
    firePools = [];
    rings = [];
    bolts = [];
    particles = [];
    popups = [];

    buildWave(1);
    updateHud();
  }

  function buildWave(w) {
    wave = w;
    waveQueue = [];
    var isBossWave = (w % 5 === 0);
    var totalCount = 6 + Math.min(20, Math.floor(w * 1.45));
    var hpScale = 1 + (w - 1) * 0.14;

    for (var i = 0; i < totalCount; i++) {
      var kind = 'imp';
      var roll = Math.random();
      if (w >= 4 && roll < 0.22) kind = 'wasp';
      else if (w >= 3 && roll < 0.44) kind = 'mushroom';
      else if (w >= 2 && roll < 0.66) kind = 'beetle';
      waveQueue.push({ kind: kind, hpScale: hpScale, delay: Math.max(0.48, 1.35 - w * 0.04) });
    }
    if (isBossWave) {
      waveQueue.splice(Math.floor(waveQueue.length * 0.45), 0, {
        kind: 'caterpillar_boss',
        hpScale: 1 + Math.floor((w - 1) / 5) * 0.45,
        delay: 1.2
      });
      showToast('👑 第 ' + w + ' 波 · 巨型尖刺毛虫王来袭！', 2.6);
      playTone(140, 56, 0.45, 'sawtooth', 0.11);
    } else {
      showToast(w > 20 ? ('🔥 无尽第 ' + w + ' 波！') : ('⚔️ 第 ' + w + ' / 20 波来袭！'), 1.8);
    }
    spawnTimer = 0.6;
    waveClearDelay = 0;
  }

  function spawnEnemy(spec) {
    var def = ENEMY_DEFS[spec.kind];
    var roadLeft = 128;
    var roadRight = 412;
    var x = def.boss ? W * 0.5 : (roadLeft + Math.random() * (roadRight - roadLeft));
    var maxHp = Math.round(def.hp * spec.hpScale);
    enemies.push({
      kind: spec.kind,
      name: def.name,
      x: x,
      y: def.boss ? 58 : 74,
      baseX: x,
      r: def.r,
      hp: maxHp,
      maxHp: maxHp,
      speed: def.speed * (1 + Math.min(0.45, (wave - 1) * 0.015)),
      atk: def.atk,
      score: def.score,
      armor: def.armor || 0,
      ranged: !!def.ranged,
      flyer: !!def.flyer,
      boss: !!def.boss,
      phase: Math.random() * Math.PI * 2,
      slowTimer: 0,
      freezeTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      hitFlash: 0,
      atkTimer: 0.8,
      shootTimer: 2.2 + Math.random() * 1.4,
      summonedHalf: false
    });
  }

  function damageEnemy(e, rawDmg, opts) {
    if (!e || e.hp <= 0) return;
    opts = opts || {};
    var dmg = rawDmg;
    var armorBroken = !!(opts.burning || opts.ignoreArmor);
    if (e.armor > 0 && !armorBroken) {
      dmg = Math.max(4, Math.round(dmg * (1 - e.armor)));
    }
    if (opts.bombBonus && (e.armor > 0 || e.boss)) {
      dmg = Math.round(dmg * 1.85);
    }
    e.hp -= dmg;
    e.hitFlash = 0.14;

    if (opts.knockY) {
      var kb = e.boss ? opts.knockY * 0.25 : opts.knockY;
      e.y = Math.max(82, e.y - kb);
    }
    if (opts.slow) e.slowTimer = Math.max(e.slowTimer, opts.slow);
    if (opts.freeze) e.freezeTimer = Math.max(e.freezeTimer, opts.freeze);
    if (opts.burn) {
      e.burnTimer = Math.max(e.burnTimer, opts.burn);
      e.burnDps = Math.max(e.burnDps, opts.burnDps || 24);
    }

    addPopup(e.x + (Math.random() - 0.5) * 16, e.y - e.r, '-' + dmg, opts.burning ? '#fb923c' : (opts.color || '#fef08a'), opts.burning);

    if (e.boss && !e.summonedHalf && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.summonedHalf = true;
      showToast('🐛 毛虫王狂暴召唤小恶魔！', 1.8);
      for (var k = 0; k < 3; k++) {
        spawnEnemy({ kind: 'imp', hpScale: 1 + (wave - 1) * 0.12 });
      }
    }

    if (e.hp <= 0) {
      kills++;
      if (e.boss) bossesKilled++;
      var pts = Math.round(e.score * (opts.burning ? 1.3 : 1.0));
      score += pts;
      fever = Math.min(100, fever + (e.boss ? 36 : (opts.burning ? 9 : 5)));
      addPopup(e.x, e.y - e.r - 16, '+' + pts, '#ffd447', e.boss || opts.burning);
      spawnParticles(e.x, e.y, e.boss ? '#84cc16' : '#fde047', e.boss ? 28 : 12, e.boss ? 240 : 160, e.boss ? 7 : 5);
      if (e.boss) {
        addShake(9, 0.35);
        sfxBoom(true);
      }
    }
  }

  function triggerImpact(p, hitEnemy) {
    var def = FROG_DEFS[p.type];
    var burn = p.burning;
    var dmg = burn ? def.burnDmg : def.dmg;
    var blastR = burn ? def.burnBlastR : def.blastR;

    if (p.type === 'flame') {
      sfxBoom(burn);
      rings.push({ x: p.x, y: p.y, r: 10, maxR: blastR, color: burn ? '#f97316' : '#fbbf24', life: 0.32, maxLife: 0.32 });
      spawnParticles(p.x, p.y, burn ? '#f97316' : '#fde047', burn ? 22 : 12, burn ? 230 : 150, burn ? 7 : 5);
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= blastR + e.r) {
          damageEnemy(e, dmg, { burning: burn, knockY: burn ? 34 : 18, burn: burn ? 3.5 : 1.5, burnDps: burn ? 32 : 14 });
        }
      }
      if (burn) {
        firePools.push({ x: p.x, y: p.y, r: 74, life: 3.6, maxLife: 3.6, tick: 0.15, dps: 22 });
        addShake(5, 0.16);
      }
    } else if (p.type === 'frost') {
      sfxIce();
      rings.push({ x: p.x, y: p.y, r: 12, maxR: blastR, color: '#38bdf8', life: 0.38, maxLife: 0.38 });
      spawnParticles(p.x, p.y, '#bae6fd', burn ? 22 : 14, 170, 5.5);
      for (var j = 0; j < enemies.length; j++) {
        var ef = enemies[j];
        if (ef.hp <= 0) continue;
        if (Math.hypot(ef.x - p.x, ef.y - p.y) <= blastR + ef.r) {
          damageEnemy(ef, dmg, {
            burning: burn,
            color: '#7dd3fc',
            slow: burn ? 5.0 : 3.8,
            freeze: burn ? 2.6 : 0.8,
            knockY: 16
          });
        }
      }
    } else if (p.type === 'trio') {
      sfxBoom(false);
      spawnParticles(p.x, p.y, '#facc15', 10, 140, 4.5);
      for (var t = 0; t < enemies.length; t++) {
        var et = enemies[t];
        if (et.hp <= 0) continue;
        if (Math.hypot(et.x - p.x, et.y - p.y) <= blastR + et.r) {
          damageEnemy(et, dmg, { burning: burn, knockY: 20 });
        }
      }
    } else if (p.type === 'thunder') {
      sfxZap();
      var targets = [];
      if (hitEnemy && hitEnemy.hp > 0) targets.push(hitEnemy);
      var maxChain = burn ? 7 : 4;
      var curX = p.x;
      var curY = p.y;
      var used = {};
      if (hitEnemy) used[enemies.indexOf(hitEnemy)] = true;
      for (var c = targets.length; c < maxChain; c++) {
        var bestIdx = -1;
        var bestD = 185;
        for (var ei = 0; ei < enemies.length; ei++) {
          if (used[ei] || enemies[ei].hp <= 0) continue;
          var dd = Math.hypot(enemies[ei].x - curX, enemies[ei].y - curY);
          if (dd < bestD) { bestD = dd; bestIdx = ei; }
        }
        if (bestIdx === -1) break;
        used[bestIdx] = true;
        targets.push(enemies[bestIdx]);
        curX = enemies[bestIdx].x;
        curY = enemies[bestIdx].y;
      }
      var px0 = p.x;
      var py0 = p.y;
      for (var ti = 0; ti < targets.length; ti++) {
        var tgt = targets[ti];
        bolts.push({ x1: px0, y1: py0, x2: tgt.x, y2: tgt.y, life: 0.24, maxLife: 0.24 });
        damageEnemy(tgt, Math.round(dmg * (ti === 0 ? 1 : 0.82)), {
          burning: burn,
          ignoreArmor: true,
          color: '#fef08a',
          freeze: burn ? 1.1 : 0.4
        });
        px0 = tgt.x;
        py0 = tgt.y;
      }
      spawnParticles(p.x, p.y, '#fef08a', 14, 190, 4.5);
    } else if (p.type === 'bomb') {
      sfxBoom(true);
      addShake(burn ? 9 : 6, 0.24);
      rings.push({ x: p.x, y: p.y, r: 16, maxR: blastR, color: '#ef4444', life: 0.36, maxLife: 0.36 });
      spawnParticles(p.x, p.y, '#fb923c', 28, 260, 7);
      for (var bi = 0; bi < enemies.length; bi++) {
        var eb = enemies[bi];
        if (eb.hp <= 0) continue;
        if (Math.hypot(eb.x - p.x, eb.y - p.y) <= blastR + eb.r) {
          damageEnemy(eb, dmg, {
            burning: burn,
            ignoreArmor: true,
            bombBonus: true,
            knockY: burn ? 54 : 36,
            burn: burn ? 3.0 : 0
          });
        }
      }
    }
  }

  function splitTrioProjectile(p) {
    if (p.splitDone) return;
    p.splitDone = true;
    var count = p.burning ? 5 : 3;
    var baseA = Math.atan2(p.vy, p.vx);
    var spd = Math.hypot(p.vx, p.vy);
    var spreadStep = p.burning ? 0.16 : 0.22;
    sfxLaunch(p.burning);
    spawnParticles(p.x, p.y, '#fde047', 10, 130, 4);
    for (var i = 0; i < count; i++) {
      var offset = (i - (count - 1) * 0.5) * spreadStep;
      var a = baseA + offset;
      projectiles.push({
        type: 'trio',
        x: p.x, y: p.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 15,
        burning: p.burning,
        splitDone: true,
        isChild: true,
        pierce: false,
        hitSet: [],
        life: 1.8
      });
    }
    p.life = 0;
  }

  function getLogicalPoint(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (W / rect.width),
      y: (ev.clientY - rect.top) * (H / rect.height)
    };
  }

  function releaseDrag(doFire) {
    if (!dragging) return;
    var dx = SLING_X - pullX;
    var dy = SLING_Y - pullY;
    var pullDist = Math.hypot(dx, dy);
    dragging = false;
    activePointerId = null;

    if (doFire && state === 'playing' && pullDist > 22 && dy < -10) {
      var def = FROG_DEFS[selectedFrog];
      var isBurning = (chargeRatio >= 1.0) || (feverActiveTimer > 0);
      var power = 0.72 + 0.36 * Math.min(1, pullDist / MAX_PULL);
      var spd = def.speed * power * (isBurning ? 1.12 : 1.0);
      var ang = Math.atan2(dy, dx);

      if (isBurning) burningShots++;
      sfxLaunch(isBurning);

      if (selectedFrog === 'paladin') {
        var healAmt = isBurning ? 15 : 8;
        wallHp = Math.min(wallMaxHp, wallHp + healAmt);
        for (var b = 0; b < barricades.length; b++) {
          barricades[b].hp = Math.min(barricades[b].maxHp, barricades[b].hp + 18);
        }
        addPopup(SLING_X, FENCE_Y - 22, '🛡️ +' + healAmt + ' 城墙', '#4ade80', true);
        sfxHeal();
      }

      projectiles.push({
        type: selectedFrog,
        x: SLING_X,
        y: SLING_Y - 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: def.r,
        burning: isBurning,
        splitDone: false,
        pierce: selectedFrog === 'paladin',
        hitSet: [],
        life: 2.2
      });

      if (def.cd > 0 && feverActiveTimer <= 0) {
        frogCd[selectedFrog] = def.cd;
        selectFrog('flame');
      }
    }

    pullX = SLING_X;
    pullY = SLING_Y;
    chargeRatio = 0;
    ignitedPlayed = false;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (state !== 'playing') return;
    ensureAudio();
    var pt = getLogicalPoint(ev);

    for (var i = 0; i < projectiles.length; i++) {
      var pr = projectiles[i];
      if (pr.type === 'trio' && !pr.splitDone && pt.y < FENCE_Y - 20) {
        splitTrioProjectile(pr);
        return;
      }
    }

    if (pt.y > 540) {
      if (frogCd[selectedFrog] > 0) selectFrog('flame');
      dragging = true;
      activePointerId = ev.pointerId;
      updatePull(pt);
      try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
    }
  });

  function updatePull(pt) {
    var dx = pt.x - SLING_X;
    var dy = Math.max(12, pt.y - SLING_Y);
    var dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL) {
      dx = (dx / dist) * MAX_PULL;
      dy = (dy / dist) * MAX_PULL;
    }
    pullX = SLING_X + dx;
    pullY = SLING_Y + dy;
  }

  canvas.addEventListener('pointermove', function (ev) {
    if (!dragging || ev.pointerId !== activePointerId) return;
    updatePull(getLogicalPoint(ev));
  });

  canvas.addEventListener('pointerup', function (ev) {
    if (!dragging || ev.pointerId !== activePointerId) return;
    releaseDrag(true);
  });

  canvas.addEventListener('pointercancel', function () {
    releaseDrag(false);
  });

  window.addEventListener('blur', function () { releaseDrag(false); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) releaseDrag(false);
  });

  window.addEventListener('keydown', function (ev) {
    if (state !== 'playing') return;
    var idx = Number(ev.key) - 1;
    if (idx >= 0 && idx < FROG_ORDER.length) {
      var fid = FROG_ORDER[idx];
      if (frogCd[fid] <= 0 || feverActiveTimer > 0) selectFrog(fid);
    } else if (ev.code === 'Space' && fever >= 100 && feverActiveTimer <= 0) {
      ev.preventDefault();
      activateFever();
    }
  });

  dom.ammoBar.addEventListener('click', function (ev) {
    var btn = ev.target.closest('.ammo-slot');
    if (!btn || state !== 'playing') return;
    var fid = btn.getAttribute('data-frog');
    if (frogCd[fid] <= 0 || feverActiveTimer > 0) selectFrog(fid);
  });

  function activateFever() {
    if (fever < 100 || feverActiveTimer > 0) return;
    fever = 0;
    feverActiveTimer = 8.0;
    for (var i = 0; i < FROG_ORDER.length; i++) frogCd[FROG_ORDER[i]] = 0;
    showToast('🔥 烈焰狂潮开启！8 秒免蓄力全燃零冷却！', 2.2);
    sfxIgnite();
    addShake(6, 0.25);
  }
  dom.btnFever.addEventListener('click', activateFever);

  function finishGame() {
    state = 'over';
    releaseDrag(false);
    dom.overBadge.textContent = wave >= 20 ? '🏆 传奇森林守护者！' : '🔥 防线失守！';
    dom.overTitle.textContent = wave >= 20 ? '守卫 20 波达成！' : '森林防线战报';
    dom.resScore.textContent = score.toLocaleString();
    dom.resWave.textContent = '第 ' + wave + ' 波';
    dom.resKills.textContent = String(kills);
    dom.resBurn.textContent = burningShots + ' 次';
    dom.naigaiBanner.classList.add('hidden');

    var storeSubmit = window.PlayroomStore && (
      typeof window.PlayroomStore.submitScore === 'function'
        ? window.PlayroomStore.submitScore
        : (typeof window.PlayroomStore.recordScore === 'function' ? window.PlayroomStore.recordScore : null)
    );
    if (storeSubmit) {
      try {
        var res = storeSubmit.call(window.PlayroomStore, GAME_ID, score, {
          wave: wave,
          kills: kills,
          burningShots: burningShots,
          bosses: bossesKilled
        });
        var earned = (res && res.coins && res.coins.earned) ? res.coins.earned : 0;
        if (earned > 0) {
          var pbTxt = (res.coins.pbBonus > 0) ? ('（含破纪录 +' + res.coins.pbBonus + '）') : '';
          dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖' + pbTxt;
          dom.naigaiBanner.classList.remove('hidden');
        }
      } catch (_) {}
    }
    dom.overModal.classList.remove('hidden');
  }

  function update(dt) {
    animTime += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (wallFlash > 0) wallFlash = Math.max(0, wallFlash - dt * 3.5);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) dom.waveToast.classList.add('hidden');
    }

    if (state !== 'playing') return;

    if (feverActiveTimer > 0) {
      feverActiveTimer = Math.max(0, feverActiveTimer - dt);
    }

    for (var i = 0; i < FROG_ORDER.length; i++) {
      var fid = FROG_ORDER[i];
      if (frogCd[fid] > 0) frogCd[fid] = Math.max(0, frogCd[fid] - dt);
    }

    if (dragging) {
      var pullDist = Math.hypot(pullX - SLING_X, pullY - SLING_Y);
      if (feverActiveTimer > 0) {
        chargeRatio = 1;
      } else if (pullDist > 34) {
        chargeRatio = Math.min(1, chargeRatio + dt / CHARGE_TIME);
        if (chargeRatio >= 1 && !ignitedPlayed) {
          ignitedPlayed = true;
          sfxIgnite();
          spawnParticles(pullX, pullY, '#f97316', 14, 140, 5);
        }
      }
      if (chargeRatio >= 1 && Math.random() < 0.45) {
        particles.push({
          x: pullX + (Math.random() - 0.5) * 28,
          y: pullY - 8,
          vx: (Math.random() - 0.5) * 40,
          vy: -70 - Math.random() * 80,
          r: 4 + Math.random() * 3,
          color: Math.random() < 0.5 ? '#fde047' : '#f97316',
          life: 0.35,
          maxLife: 0.35
        });
      }
    }

    if (waveQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        var nextSpec = waveQueue.shift();
        spawnEnemy(nextSpec);
        spawnTimer = nextSpec.delay;
      }
    } else if (enemies.length === 0) {
      waveClearDelay += dt;
      if (waveClearDelay >= 1.5) {
        var bonus = 250 * wave;
        score += bonus;
        wallHp = Math.min(wallMaxHp, wallHp + 8);
        addPopup(W * 0.5, 340, '波次通关 +' + bonus, '#ffd447', true);
        buildWave(wave + 1);
      }
    }

    for (var pi = projectiles.length - 1; pi >= 0; pi--) {
      var p = projectiles[pi];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.burning && Math.random() < 0.7) {
        particles.push({
          x: p.x + (Math.random() - 0.5) * 14,
          y: p.y + (Math.random() - 0.5) * 14,
          vx: -p.vx * 0.08,
          vy: -p.vy * 0.08,
          r: 5 + Math.random() * 4,
          color: Math.random() < 0.5 ? '#fef08a' : '#f97316',
          life: 0.25,
          maxLife: 0.25
        });
      }

      if (p.type === 'trio' && !p.splitDone && p.y <= 470) {
        splitTrioProjectile(p);
      }

      if (p.life > 0) {
        for (var ei = 0; ei < enemies.length; ei++) {
          var e = enemies[ei];
          if (e.hp <= 0) continue;
          if (p.hitSet.indexOf(e) !== -1) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= p.r + e.r) {
            if (p.pierce) {
              p.hitSet.push(e);
              var defP = FROG_DEFS.paladin;
              damageEnemy(e, p.burning ? defP.burnDmg : defP.dmg, {
                burning: p.burning,
                ignoreArmor: true,
                knockY: p.burning ? 68 : 44,
                color: '#fef08a'
              });
              spawnParticles(e.x, e.y, '#fef08a', 10, 170, 5);
            } else {
              triggerImpact(p, e);
              p.life = 0;
              break;
            }
          }
        }
      }

      if (p.life <= 0 || p.x < -60 || p.x > W + 60 || p.y < -60 || p.y > H + 60) {
        projectiles.splice(pi, 1);
      }
    }

    for (var fi = firePools.length - 1; fi >= 0; fi--) {
      var fp = firePools[fi];
      fp.life -= dt;
      fp.tick -= dt;
      if (fp.tick <= 0) {
        fp.tick = 0.35;
        for (var efi = 0; efi < enemies.length; efi++) {
          var ef2 = enemies[efi];
          if (ef2.hp > 0 && Math.hypot(ef2.x - fp.x, ef2.y - fp.y) <= fp.r + ef2.r) {
            damageEnemy(ef2, Math.round(fp.dps * 0.4), { burning: true, color: '#fb923c' });
          }
        }
      }
      if (fp.life <= 0) firePools.splice(fi, 1);
    }

    for (var mi = enemies.length - 1; mi >= 0; mi--) {
      var m = enemies[mi];
      if (m.hp <= 0) { enemies.splice(mi, 1); continue; }

      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.slowTimer > 0) m.slowTimer -= dt;
      if (m.freezeTimer > 0) m.freezeTimer -= dt;
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        m.hp -= m.burnDps * dt;
        if (Math.random() < 0.25) spawnParticles(m.x, m.y - 8, '#f97316', 1, 60, 4);
        if (m.hp <= 0) {
          damageEnemy(m, 1, { burning: true });
          enemies.splice(mi, 1);
          continue;
        }
      }

      var spdMult = m.freezeTimer > 0 ? 0.08 : (m.slowTimer > 0 ? 0.45 : 1.0);
      m.phase += dt * (m.flyer ? 6.5 : 4.2);

      var blockedByBarricade = null;
      if (!m.flyer) {
        for (var bi2 = 0; bi2 < barricades.length; bi2++) {
          var bar = barricades[bi2];
          if (bar.hp > 0 && Math.abs(m.x - bar.x) < bar.w * 0.52 && m.y + m.r >= bar.y - 12 && m.y < bar.y + 10) {
            blockedByBarricade = bar;
            break;
          }
        }
      }

      if (blockedByBarricade) {
        m.atkTimer -= dt;
        if (m.atkTimer <= 0) {
          m.atkTimer = 1.05;
          blockedByBarricade.hp = Math.max(0, blockedByBarricade.hp - m.atk);
          spawnParticles(blockedByBarricade.x, blockedByBarricade.y, '#d97706', 6, 120, 4);
          sfxHitWall();
        }
      } else if (m.y + m.r >= FENCE_Y) {
        m.y = FENCE_Y - m.r;
        m.atkTimer -= dt;
        if (m.atkTimer <= 0) {
          m.atkTimer = 1.1;
          wallHp = Math.max(0, wallHp - m.atk);
          wallFlash = 1.0;
          addShake(6, 0.18);
          sfxHitWall();
          addPopup(m.x, FENCE_Y - 12, '-' + m.atk + ' 城墙', '#ef4444', true);
          if (wallHp <= 0) {
            finishGame();
            return;
          }
        }
      } else {
        m.y += m.speed * spdMult * dt;
        if (m.flyer) {
          m.x = Math.max(104, Math.min(436, m.baseX + Math.sin(m.phase) * 56));
        } else if (m.boss) {
          m.x = W * 0.5 + Math.sin(m.phase * 0.45) * 72;
        }
      }

      if (m.ranged && m.freezeTimer <= 0 && m.y > 220 && m.y < FENCE_Y - 110) {
        m.shootTimer -= dt;
        if (m.shootTimer <= 0) {
          m.shootTimer = 3.6;
          enemyBolts.push({ x: m.x, y: m.y + 12, vy: 195, dmg: 5, life: 3.0 });
        }
      }
    }

    for (var ebi = enemyBolts.length - 1; ebi >= 0; ebi--) {
      var eb2 = enemyBolts[ebi];
      eb2.life -= dt;
      eb2.y += eb2.vy * dt;
      if (eb2.y >= FENCE_Y) {
        wallHp = Math.max(0, wallHp - eb2.dmg);
        wallFlash = 0.7;
        sfxHitWall();
        spawnParticles(eb2.x, FENCE_Y, '#a855f7', 8, 120, 4);
        enemyBolts.splice(ebi, 1);
        if (wallHp <= 0) { finishGame(); return; }
      } else if (eb2.life <= 0) {
        enemyBolts.splice(ebi, 1);
      }
    }

    for (var ri = rings.length - 1; ri >= 0; ri--) {
      rings[ri].life -= dt;
      if (rings[ri].life <= 0) rings.splice(ri, 1);
    }
    for (var li = bolts.length - 1; li >= 0; li--) {
      bolts[li].life -= dt;
      if (bolts[li].life <= 0) bolts.splice(li, 1);
    }
    for (var pti = particles.length - 1; pti >= 0; pti--) {
      var pt = particles[pti];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(pti, 1);
    }
    for (var ppi = popups.length - 1; ppi >= 0; ppi--) {
      popups[ppi].y -= 38 * dt;
      popups[ppi].life -= dt;
      if (popups[ppi].life <= 0) popups.splice(ppi, 1);
    }

    updateHud();
  }

  function updateHud() {
    dom.hudWave.textContent = wave <= 20 ? (wave + ' / 20') : ('无尽 ' + wave);
    dom.hudHp.textContent = String(Math.ceil(wallHp));
    dom.hpFill.style.width = Math.max(0, Math.min(100, (wallHp / wallMaxHp) * 100)) + '%';
    dom.hudScore.textContent = score.toLocaleString();

    for (var i = 0; i < FROG_ORDER.length; i++) {
      var fid = FROG_ORDER[i];
      var el = slotEls[fid];
      if (!el) continue;
      var def = FROG_DEFS[fid];
      var rem = feverActiveTimer > 0 ? 0 : frogCd[fid];
      var pct = def.cd > 0 ? Math.min(100, (rem / def.cd) * 100) : 0;
      el.classList.toggle('cooling', rem > 0);
      var mask = el.querySelector('.cd-mask');
      if (mask) mask.style.height = pct + '%';
    }

    var activeBoss = null;
    for (var bi = 0; bi < enemies.length; bi++) {
      if (enemies[bi].boss && enemies[bi].hp > 0) { activeBoss = enemies[bi]; break; }
    }
    if (activeBoss) {
      dom.bossBar.classList.remove('hidden');
      var bp = Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100));
      dom.bossHpFill.style.width = bp + '%';
      dom.bossHpText.textContent = Math.ceil(bp) + '%';
    } else {
      dom.bossBar.classList.add('hidden');
    }

    if (feverActiveTimer > 0) {
      dom.feverFill.style.width = ((feverActiveTimer / 8.0) * 100) + '%';
      dom.feverLabel.textContent = '🔥 烈焰狂潮爆发中！' + feverActiveTimer.toFixed(1) + 's';
      dom.btnFever.disabled = true;
      dom.btnFever.classList.remove('ready');
    } else {
      dom.feverFill.style.width = fever + '%';
      dom.btnFever.disabled = fever < 100;
      dom.btnFever.classList.toggle('ready', fever >= 100);
      dom.feverLabel.textContent = fever >= 100
        ? '🔥 点击释放【烈焰狂潮】免蓄力全燃！'
        : ('🔥 烈焰狂潮 ' + Math.floor(fever) + '%（蓄力击杀充能）');
    }
  }

  function drawClayFrog(x, y, r, type, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    if (opts.scale) ctx.scale(opts.scale, opts.scale);

    if (opts.burning) {
      var fg = ctx.createRadialGradient(0, -4, r * 0.3, 0, -4, r * 1.95);
      fg.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
      fg.addColorStop(0.55, 'rgba(249, 115, 22, 0.58)');
      fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -4, r * 1.95, 0, Math.PI * 2);
      ctx.fill();
    }

    if (type === 'paladin') {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.25);
      ctx.lineTo(-r * 1.18, r * 0.86);
      ctx.lineTo(r * 1.18, r * 0.86);
      ctx.lineTo(r * 0.72, -r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    var isFrost = (type === 'frost');
    var bg = ctx.createRadialGradient(-r * 0.28, -r * 0.35, r * 0.12, 0, 0, r * 1.25);
    if (isFrost) {
      bg.addColorStop(0, '#f0f9ff');
      bg.addColorStop(0.5, '#bae6fd');
      bg.addColorStop(1, '#38bdf8');
    } else {
      bg.addColorStop(0, '#FFF3A1');
      bg.addColorStop(0.52, '#FFD43B');
      bg.addColorStop(1, '#D98212');
    }
    ctx.fillStyle = bg;
    ctx.strokeStyle = isFrost ? '#0369a1' : '#9a5410';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.04);
    ctx.bezierCurveTo(-r * 0.58, -r * 1.04, -r * 0.96, -r * 0.25, -r * 0.98, r * 0.36);
    ctx.bezierCurveTo(-r * 0.98, r * 0.92, -r * 0.52, r * 1.02, 0, r * 1.02);
    ctx.bezierCurveTo(r * 0.52, r * 1.02, r * 0.98, r * 0.92, r * 0.98, r * 0.36);
    ctx.bezierCurveTo(r * 0.96, -r * 0.25, r * 0.58, -r * 1.04, 0, -r * 1.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFrost ? '#f0f9ff' : '#FFF6DC';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.34, r * 0.58, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    var eyeY = -r * 0.42;
    var eyeX = r * 0.34;
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = isFrost ? '#0f766e' : '#16a34a';
      ctx.beginPath();
      ctx.arc(s * eyeX, eyeY, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(s * eyeX, eyeY, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * eyeX - r * 0.05, eyeY - r * 0.05, r * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = isFrost ? '#0369a1' : '#78350f';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.16);
    ctx.quadraticCurveTo(0, -r * 0.04, r * 0.18, -r * 0.16);
    ctx.stroke();

    if (type === 'flame') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.82);
      ctx.quadraticCurveTo(-r * 0.32, -r * 1.55, 0, -r * 1.28);
      ctx.quadraticCurveTo(r * 0.28, -r * 1.72, r * 0.48, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, -r * 0.86);
      ctx.lineTo(0, -r * 1.38);
      ctx.lineTo(r * 0.22, -r * 0.86);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'frost') {
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.82);
      ctx.lineTo(-r * 0.28, -r * 1.36);
      ctx.lineTo(-r * 0.08, -r * 1.05);
      ctx.lineTo(0, -r * 1.52);
      ctx.lineTo(r * 0.12, -r * 1.05);
      ctx.lineTo(r * 0.32, -r * 1.36);
      ctx.lineTo(r * 0.46, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'trio') {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.56, -r * 0.78, r * 1.12, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(r * 0.52, -r * 0.68);
      ctx.lineTo(r * 0.96, -r * 0.88);
      ctx.lineTo(r * 0.88, -r * 0.52);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'thunder') {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.08, -r * 1.62);
      ctx.lineTo(-r * 0.28, -r * 1.06);
      ctx.lineTo(r * 0.02, -r * 1.06);
      ctx.lineTo(-r * 0.12, -r * 0.68);
      ctx.lineTo(r * 0.34, -r * 1.22);
      ctx.lineTo(r * 0.04, -r * 1.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'bomb') {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.64, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(r * 0.18, -r * 1.22);
      ctx.quadraticCurveTo(r * 0.55, -r * 1.65, r * 0.82, -r * 1.38);
      ctx.stroke();
      ctx.fillStyle = (Math.floor(animTime * 16) % 2 === 0) ? '#fef08a' : '#f97316';
      ctx.beginPath();
      ctx.arc(r * 0.84, -r * 1.38, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'paladin') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, -r * 1.36, r * 0.54, r * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.55, -r * 0.16);
      ctx.lineTo(r * 1.02, -r * 0.04);
      ctx.lineTo(r * 0.92, r * 0.42);
      ctx.lineTo(r * 0.62, r * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.88, e.r * 0.85, e.r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    var bob = Math.sin(e.phase) * 3;
    ctx.translate(0, bob);

    if (e.kind === 'imp') {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#3b82f6';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath(); ctx.moveTo(-14, -12); ctx.lineTo(-19, -26); ctx.lineTo(-5, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -12); ctx.lineTo(19, -26); ctx.lineTo(5, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(-7, -2, 4, 0, Math.PI * 2); ctx.arc(7, -2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-7, -2, 1.8, 0, Math.PI * 2); ctx.arc(7, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-8, 9); ctx.quadraticCurveTo(0, 4, 8, 9); ctx.stroke();
    } else if (e.kind === 'beetle') {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 2, e.r * 1.06, e.r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#57534e';
      ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(0, -38); ctx.lineTo(6, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(10, -4, 15, 22);
      ctx.strokeRect(10, -4, 15, 22);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(-8, -4, 4, 0, Math.PI * 2); ctx.arc(6, -4, 4, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'mushroom') {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#e7e5e4';
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      safeRoundRect(ctx, -12, -2, 24, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#9333ea';
      ctx.strokeStyle = '#581c87';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -8, e.r * 1.18, e.r * 0.68, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#84cc16';
      ctx.beginPath(); ctx.arc(-11, -14, 4, 0, Math.PI * 2); ctx.arc(4, -18, 4.5, 0, Math.PI * 2); ctx.arc(14, -12, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.arc(-5, 7, 2.3, 0, Math.PI * 2); ctx.arc(5, 7, 2.3, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'wasp') {
      var wingFlap = Math.sin(animTime * 34) * 0.35;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.save(); ctx.rotate(-0.5 + wingFlap); ctx.beginPath(); ctx.ellipse(-14, -10, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.save(); ctx.rotate(0.5 - wingFlap); ctx.beginPath(); ctx.ellipse(14, -10, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#facc15';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, 0, e.r * 0.9, e.r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-14, -2, 28, 5);
      ctx.fillRect(-11, 7, 22, 5);
      ctx.beginPath(); ctx.arc(-6, -8, 3.5, 0, Math.PI * 2); ctx.arc(6, -8, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'caterpillar_boss') {
      for (var seg = 5; seg >= 1; seg--) {
        var sx = Math.sin(e.phase - seg * 0.7) * 14;
        var sy = -seg * 24;
        var sr = e.r * (0.86 - seg * 0.06);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : (seg % 2 === 0 ? '#4d7c0f' : '#65a30d');
        ctx.strokeStyle = '#1a2e05';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#a3e635';
        ctx.beginPath(); ctx.moveTo(sx - sr, sy); ctx.lineTo(sx - sr - 10, sy - 6); ctx.lineTo(sx - sr + 2, sy - 10); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx + sr, sy); ctx.lineTo(sx + sr + 10, sy - 6); ctx.lineTo(sx + sr - 2, sy - 10); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#84cc16';
      ctx.strokeStyle = '#1a2e05';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#57534e';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-26, -32); ctx.lineTo(-22, -58); ctx.lineTo(-8, -42); ctx.lineTo(0, -64); ctx.lineTo(8, -42); ctx.lineTo(22, -58); ctx.lineTo(26, -32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(0, -42, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(-15, -6, 9, 0, Math.PI * 2); ctx.arc(15, -6, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.arc(-15, -6, 4, 0, Math.PI * 2); ctx.arc(15, -6, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#450a0a';
      ctx.beginPath(); ctx.arc(0, 16, 16, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.moveTo(-10, 16); ctx.lineTo(-6, 25); ctx.lineTo(-2, 16); ctx.moveTo(2, 16); ctx.lineTo(6, 25); ctx.lineTo(10, 16); ctx.fill();
    }

    if (e.freezeTimer > 0) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      safeRoundRect(ctx, -e.r * 1.1, -e.r * 1.1, e.r * 2.2, e.r * 2.2, 8);
      ctx.fill();
      ctx.stroke();
    }

    if (!e.boss && e.hp < e.maxHp) {
      var bw = e.r * 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(-bw * 0.5, -e.r - 12, bw, 5);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-bw * 0.5, -e.r - 12, bw * Math.max(0, e.hp / e.maxHp), 5);
    }

    ctx.restore();
  }

  function render() {
    ctx.save();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);

    if (shakeTime > 0) {
      ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    }

    var grassGrad = ctx.createLinearGradient(0, 0, 0, H);
    grassGrad.addColorStop(0, '#3a7a2c');
    grassGrad.addColorStop(0.55, '#4b8e32');
    grassGrad.addColorStop(1, '#2f5f22');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, 0, W, H);

    var roadGrad = ctx.createLinearGradient(0, 60, 0, FENCE_Y);
    roadGrad.addColorStop(0, '#d8a66a');
    roadGrad.addColorStop(0.5, '#e2b77e');
    roadGrad.addColorStop(1, '#c48f52');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(155, 55);
    ctx.quadraticCurveTo(100, 340, 82, FENCE_Y);
    ctx.lineTo(458, FENCE_Y);
    ctx.quadraticCurveTo(440, 340, 385, 55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8b5e2b';
    ctx.lineWidth = 4;
    ctx.stroke();

    for (var ri = 0; ri < DECOR_ROCKS.length; ri++) {
      var rk = DECOR_ROCKS[ri];
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.ellipse(rk.x, rk.y, rk.rx, rk.ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#84cc16';
      ctx.beginPath(); ctx.ellipse(rk.x - 4, rk.y - 6, rk.rx * 0.65, rk.ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (var shi = 0; shi < DECOR_SHROOMS.length; shi++) {
      var sh = DECOR_SHROOMS[shi];
      ctx.fillStyle = '#fef3c7'; ctx.fillRect(sh.x - 4 * sh.s, sh.y, 8 * sh.s, 10 * sh.s);
      ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(sh.x, sh.y, 11 * sh.s, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fffbeb'; ctx.beginPath(); ctx.arc(sh.x - 3 * sh.s, sh.y - 5 * sh.s, 2.2 * sh.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#1f4d1e';
    var treePos = [22, 92, 448, 518];
    for (var ti = 0; ti < treePos.length; ti++) {
      ctx.beginPath(); ctx.arc(treePos[ti], 82 + (ti % 2) * 32, 54, 0, Math.PI * 2); ctx.fill();
    }

    for (var fpi = 0; fpi < firePools.length; fpi++) {
      var fp = firePools[fpi];
      var a = Math.min(1, fp.life / 0.8);
      var fg = ctx.createRadialGradient(fp.x, fp.y, 8, fp.x, fp.y, fp.r);
      fg.addColorStop(0, 'rgba(254, 240, 138, ' + (0.65 * a) + ')');
      fg.addColorStop(0.55, 'rgba(249, 115, 22, ' + (0.45 * a) + ')');
      fg.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(fp.x, fp.y, fp.r, 0, Math.PI * 2); ctx.fill();
    }

    for (var bi = 0; bi < barricades.length; bi++) {
      var bar = barricades[bi];
      if (bar.hp <= 0) continue;
      ctx.save();
      ctx.translate(bar.x, bar.y);
      ctx.strokeStyle = '#5c3415';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-bar.w * 0.45, 0); ctx.lineTo(bar.w * 0.45, 0); ctx.stroke();
      for (var sp = -2; sp <= 2; sp++) {
        ctx.strokeStyle = '#9a5b25';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sp * 22 - 8, 12); ctx.lineTo(sp * 22 + 8, -14);
        ctx.moveTo(sp * 22 + 8, 12); ctx.lineTo(sp * 22 - 8, -14);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-30, 14, 60, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-30, 14, 60 * (bar.hp / bar.maxHp), 4);
      ctx.restore();
    }

    for (var ei = 0; ei < enemies.length; ei++) drawEnemy(enemies[ei]);
    for (var ebi = 0; ebi < enemyBolts.length; ebi++) {
      var eb = enemyBolts[ebi];
      ctx.fillStyle = '#a855f7';
      ctx.beginPath(); ctx.arc(eb.x, eb.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath(); ctx.arc(eb.x - 2, eb.y - 2, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = wallFlash > 0 ? '#ef4444' : '#783f15';
    ctx.fillRect(0, FENCE_Y + 8, W, 16);
    for (var px = 8; px < W; px += 34) {
      ctx.fillStyle = wallFlash > 0 ? '#f87171' : '#9a5b25';
      ctx.strokeStyle = '#43200a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, FENCE_Y + 46);
      ctx.lineTo(px, FENCE_Y - 6);
      ctx.lineTo(px + 13, FENCE_Y - 22);
      ctx.lineTo(px + 26, FENCE_Y - 6);
      ctx.lineTo(px + 26, FENCE_Y + 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    drawClayFrog(68, 804 + Math.sin(animTime * 2.5) * 2, 19, 'frost', {});
    drawClayFrog(124, 816 + Math.cos(animTime * 3.1) * 2, 16, 'trio', {});
    drawClayFrog(458, 806 + Math.sin(animTime * 2.2) * 2, 21, 'bomb', {});

    if (dragging) {
      var dx = SLING_X - pullX;
      var dy = SLING_Y - pullY;
      var dist = Math.hypot(dx, dy);
      if (dist > 22 && dy < -10) {
        var ang = Math.atan2(dy, dx);
        var isBurn = chargeRatio >= 1 || feverActiveTimer > 0;
        ctx.fillStyle = isBurn ? '#fb923c' : '#fef08a';
        for (var step = 1; step <= 13; step++) {
          var tx = SLING_X + Math.cos(ang) * step * 40;
          var ty = SLING_Y - 12 + Math.sin(ang) * step * 40;
          if (ty < 70 || tx < 20 || tx > W - 20) break;
          ctx.globalAlpha = Math.max(0.2, 1 - step * 0.06);
          ctx.beginPath();
          ctx.arc(tx, ty, isBurn ? 5.5 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    ctx.strokeStyle = '#6b3712';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SLING_X, 854);
    ctx.lineTo(SLING_X, 782);
    ctx.lineTo(FORK_L.x, FORK_L.y);
    ctx.moveTo(SLING_X, 782);
    ctx.lineTo(FORK_R.x, FORK_R.y);
    ctx.stroke();
    ctx.strokeStyle = '#9a5b25';
    ctx.lineWidth = 10;
    ctx.stroke();

    var pouchX = dragging ? pullX : SLING_X;
    var pouchY = dragging ? pullY : SLING_Y - 12;

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(FORK_L.x, FORK_L.y);
    ctx.lineTo(pouchX, pouchY);
    ctx.lineTo(FORK_R.x, FORK_R.y);
    ctx.stroke();

    var pouchBurning = (dragging && chargeRatio >= 1) || (feverActiveTimer > 0);
    drawClayFrog(pouchX, pouchY, 23, selectedFrog, { burning: pouchBurning });

    if (dragging && feverActiveTimer <= 0) {
      var barW = 92;
      var bx = pouchX - barW * 0.5;
      var by = pouchY + 32;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath(); safeRoundRect(ctx, bx, by, barW, 10, 5); ctx.fill();
      ctx.fillStyle = chargeRatio >= 1 ? '#f97316' : '#facc15';
      ctx.beginPath(); safeRoundRect(ctx, bx + 1.5, by + 1.5, (barW - 3) * chargeRatio, 7, 4); ctx.fill();
      if (chargeRatio >= 1) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🔥 燃烧就绪！', pouchX, by + 24);
      }
    }

    for (var pi2 = 0; pi2 < projectiles.length; pi2++) {
      var pr = projectiles[pi2];
      drawClayFrog(pr.x, pr.y, pr.r, pr.type, { burning: pr.burning });
    }

    for (var r2 = 0; r2 < rings.length; r2++) {
      var rg = rings[r2];
      var pProg = 1 - rg.life / rg.maxLife;
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = Math.max(0, 1 - pProg);
      ctx.lineWidth = 5 * (1 - pProg) + 1;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r + (rg.maxR - rg.r) * pProg, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (var b2 = 0; b2 < bolts.length; b2++) {
      var bl = bolts[b2];
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      ctx.globalAlpha = bl.life / bl.maxLife;
      ctx.beginPath();
      ctx.moveTo(bl.x1, bl.y1);
      var mx = (bl.x1 + bl.x2) * 0.5 + (Math.random() - 0.5) * 26;
      var my = (bl.y1 + bl.y2) * 0.5 + (Math.random() - 0.5) * 26;
      ctx.lineTo(mx, my);
      ctx.lineTo(bl.x2, bl.y2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (var p2 = 0; p2 < particles.length; p2++) {
      var pt = particles[p2];
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.textAlign = 'center';
    for (var pp = 0; pp < popups.length; pp++) {
      var pop = popups[pp];
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = (pop.big ? '900 18px ' : '800 14px ') + '"PingFang SC", sans-serif';
      ctx.fillStyle = '#1c1917';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    var dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    update(dt);
    render();
  }

  function startRun() {
    ensureAudio();
    dom.startModal.classList.add('hidden');
    dom.overModal.classList.add('hidden');
    resetGame();
    state = 'playing';
  }

  function openBoard() {
    if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
      window.PlayroomStore.openModal(GAME_ID);
    }
  }

  dom.btnStart.addEventListener('click', startRun);
  dom.btnAgain.addEventListener('click', startRun);
  dom.btnRestart.addEventListener('click', startRun);
  dom.btnStartBoard.addEventListener('click', openBoard);
  dom.btnOverBoard.addEventListener('click', openBoard);
  dom.btnLeaderboard.addEventListener('click', openBoard);
  dom.btnMute.addEventListener('click', function () {
    muted = !muted;
    dom.btnMute.textContent = muted ? '🔇' : '🔊';
  });

  resetGame();
  requestAnimationFrame(loop);
})();
