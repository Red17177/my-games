(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;
  var Enemies = global.NaiwaQuestEnemies;

  function buildZonesForStage(stageCfg, stageIndex) {
    var m = stageCfg.mobs;
    return [
      {
        triggerX: 220, lockMinX: 0, lockMaxX: 1120, spawnCenter: 860, cleared: false,
        waves: [
          [{ type: m[0], count: 4 }, { type: m[1], count: 2 }],
          [{ type: m[0], count: 3 }, { type: m[1], count: 3 }, { type: m[2] || m[0], count: 1 }]
        ]
      },
      {
        triggerX: 1380, lockMinX: 1080, lockMaxX: 2300, spawnCenter: 1980, cleared: false,
        waves: [
          [{ type: m[1], count: 4 }, { type: m[2] || m[0], count: 2 }],
          [{ type: m[0], count: 3 }, { type: m[1], count: 3 }, { type: m[2] || m[1], count: 2 }]
        ]
      },
      {
        triggerX: 2480, lockMinX: 2150, lockMaxX: 3320, spawnCenter: 3020, cleared: false,
        waves: [
          [{ type: m[1], count: 3 }, { type: m[2] || m[0], count: 2 }],
          [{ type: stageCfg.bossId, count: 1, isBoss: true }, { type: m[0], count: 2 + Math.min(2, stageIndex) }]
        ]
      }
    ];
  }

  function buildStageInteractives(stageIndex) {
    var gY = Cfg.GROUND_Y;
    var platforms = [
      { x: 430, y: gY - 112, w: 190 },
      { x: 760, y: gY - 178, w: 165 },
      { x: 1460, y: gY - 118, w: 205 },
      { x: 1840, y: gY - 182, w: 185 },
      { x: 2480, y: gY - 114, w: 200 },
      { x: 2860, y: gY - 170, w: 185 }
    ];

    var props = [
      { id: 1, kind: 'crate', x: 520, y: gY, hp: 32, maxHp: 32, shake: 0, dead: false, drop: 'hp' },
      { id: 2, kind: 'barrel', x: 790, y: gY, hp: 20, maxHp: 20, fuse: -1, dead: false },
      { id: 3, kind: 'jar', x: 980, y: gY, hp: 26, maxHp: 26, shake: 0, dead: false, drop: 'mp' },
      { id: 4, kind: 'crate', x: 1550, y: gY - 118, hp: 32, maxHp: 32, shake: 0, dead: false, drop: 'mp' },
      { id: 5, kind: 'barrel', x: 1920, y: gY, hp: 20, maxHp: 20, fuse: -1, dead: false },
      { id: 6, kind: 'lantern', x: 2040, y: gY, hp: 26, maxHp: 26, shake: 0, dead: false, drop: 'hp' },
      { id: 7, kind: 'barrel', x: 2680, y: gY, hp: 20, maxHp: 20, fuse: -1, dead: false },
      { id: 8, kind: 'jar', x: 2940, y: gY - 170, hp: 26, maxHp: 26, shake: 0, dead: false, drop: 'mp' },
      { id: 9, kind: 'barrel', x: 3120, y: gY, hp: 20, maxHp: 20, fuse: -1, dead: false }
    ];

    var bouncePads = [
      { x: 660, y: gY, squash: 0, kind: stageIndex >= 3 ? 'jelly' : 'mushroom' },
      { x: 1710, y: gY, squash: 0, kind: stageIndex >= 3 ? 'jelly' : 'mushroom' },
      { x: 2740, y: gY, squash: 0, kind: stageIndex >= 3 ? 'jelly' : 'mushroom' }
    ];

    var hangers = [
      { id: 1, x: 845, y: 112, vy: 0, state: 'hanging', kind: stageIndex % 2 === 0 ? 'chandelier' : 'boulder', sway: 0 },
      { id: 2, x: 1935, y: 112, vy: 0, state: 'hanging', kind: stageIndex % 2 === 0 ? 'boulder' : 'chandelier', sway: 0 },
      { id: 3, x: 2960, y: 112, vy: 0, state: 'hanging', kind: 'chandelier', sway: 0 }
    ];

    var swayProps = [];
    for (var sx = 120; sx < 3260; sx += 260) {
      swayProps.push({
        x: sx + (sx % 110) * 0.4,
        kind: (Math.floor(sx / 260) % 2 === 0) ? 'banner' : 'grass',
        bend: 0,
        vel: 0,
        phase: sx * 0.02
      });
    }

    var hazardKind = (stageIndex === 1 || stageIndex === 4) ? 'lightning' : 'vent';
    var hazards = [
      { x: 610, kind: hazardKind, timer: 2.2, cycle: 4.8, warnDur: 1.15, activeDur: 0.75, hitCooldown: 0 },
      { x: 1640, kind: hazardKind, timer: 3.4, cycle: 4.8, warnDur: 1.15, activeDur: 0.75, hitCooldown: 0 },
      { x: 2560, kind: hazardKind, timer: 1.6, cycle: 4.6, warnDur: 1.15, activeDur: 0.75, hitCooldown: 0 }
    ];

    return {
      platforms: platforms,
      props: props,
      bouncePads: bouncePads,
      hangers: hangers,
      swayProps: swayProps,
      hazards: hazards
    };
  }

  function LevelRun(stageIndex) {
    this.stageIndex = stageIndex;
    this.stage = Cfg.STAGES[stageIndex] || Cfg.STAGES[0];
    this.zones = buildZonesForStage(this.stage, stageIndex);
    this.zoneIdx = 0;
    this.waveIdx = 0;
    this.zoneActive = false;

    var env = buildStageInteractives(stageIndex);
    this.platforms = env.platforms;
    this.props = env.props;
    this.bouncePads = env.bouncePads;
    this.hangers = env.hangers;
    this.swayProps = env.swayProps;
    this.hazards = env.hazards;

    this.enemies = [];
    this.boss = null;
    this.pickups = [];
    this.rapBullets = [];
    this.enemyProjectiles = [];
    this.slamRings = [];
    this.particles = [];
    this.floatTexts = [];
    this.laughWaves = [];
    this.cameraX = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.ended = false;
    this.completed = false;
    this.completeTimer = 0;
    this.kills = 0;
    this.timeSec = 0;
  }

  LevelRun.prototype.getBoss = function () {
    return (this.boss && !this.boss.dead) ? this.boss : null;
  };

  LevelRun.prototype.getBounds = function () {
    var z = this.zones[this.zoneIdx];
    if (this.zoneActive && z && !z.cleared) {
      return { minX: z.lockMinX + 40, maxX: z.lockMaxX - 40, platforms: this.platforms };
    }
    return { minX: 40, maxX: Cfg.STAGE_WIDTH - 40, platforms: this.platforms };
  };

  LevelRun.prototype.addFloatText = function (x, y, text, color) {
    this.floatTexts.push({ x: x, y: y, vy: -58, text: text, color: color || '#FFFFFF', life: 0.78, maxLife: 0.78 });
    if (this.floatTexts.length > 36) this.floatTexts.shift();
  };

  LevelRun.prototype.addShake = function (amp, dur) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, dur);
  };

  LevelRun.prototype.spawnParticles = function (x, y, color, count, speed) {
    var sp = speed || 220;
    for (var i = 0; i < count; i++) {
      if (this.particles.length >= 160) this.particles.shift();
      var ang = Math.random() * Math.PI * 2;
      var spd = sp * (0.45 + Math.random() * 0.75);
      this.particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        size: 3.5 + Math.random() * 4.5,
        color: color,
        life: 0.34 + Math.random() * 0.25,
        maxLife: 0.59
      });
    }
  };

  LevelRun.prototype.spawnWave = function (zone, waveIdx) {
    var specs = zone.waves[waveIdx];
    for (var i = 0; i < specs.length; i++) {
      var s = specs[i];
      for (var c = 0; c < s.count; c++) {
        var offset = (c % 2 === 0 ? 1 : -1) * (80 + c * 52 + i * 35);
        var sx = Math.max(zone.lockMinX + 80, Math.min(zone.lockMaxX - 80, zone.spawnCenter + offset));
        var en = Enemies.createEnemy(s.type, sx, this.stageIndex, !!s.isBoss);
        this.enemies.push(en);
        if (s.isBoss) {
          this.boss = en;
          this.addFloatText(en.x, Cfg.GROUND_Y - 140, '⚠️ ' + en.name + ' 降临！', '#FFE045');
        }
      }
    }
  };

  LevelRun.prototype.registerCombo = function () {
    this.comboCount += 1;
    this.comboTimer = 2.6;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
  };

  LevelRun.prototype.damageEnemy = function (e, dmg, kx, ly, hitKind, player, Audio) {
    if (!e || e.dead) return;
    e.hp -= Math.round(dmg);
    e.hitFlash = 0.14;
    e.recoilTimer = 0.22;
    e.recoilDir = kx >= 0 ? 1 : -1;
    if (!e.isBoss || e.stunTimer > 0) {
      e.vx = kx * (e.isBoss ? 0.32 : 1);
      if (ly > 0) e.vy = -ly * (e.isBoss ? 0.32 : 1);
    }
    this.registerCombo();
    this.spawnParticles(e.x, e.y - e.size * 0.35, hitKind === 'sing' ? '#A8F5FF' : (hitKind === 'rap' ? '#FF98D2' : '#FFE045'), 5, 190);
    this.addFloatText(e.x + (Math.random() - 0.5) * 26, e.y - e.size * 0.72, String(Math.round(dmg)), hitKind === 'crit' ? '#FFE045' : '#FFFFFF');
    if (Audio && Audio.playHit) Audio.playHit(hitKind === 'crit');

    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      e.deathTimer = 0;
      this.kills += 1;
      if (Math.random() < (e.isBoss ? 1 : 0.35)) {
        this.pickups.push({
          x: e.x,
          y: Math.min(Cfg.GROUND_Y, e.y) - 24,
          vy: -240,
          kind: Math.random() < 0.52 ? 'hp' : 'mp'
        });
      }
      if (player) {
        player.musou = Math.min(100, player.musou + (e.isBoss ? 40 : 12));
      }
    }
  };

  LevelRun.prototype.detonateBarrel = function (barrel, player, Audio) {
    if (!barrel || barrel.dead) return;
    barrel.dead = true;
    this.addShake(11, 0.28);
    this.slamRings.push({ x: barrel.x, y: barrel.y - 24, r: 18, maxR: 175, alpha: 0.95, color: '#FF7A2F' });
    this.spawnParticles(barrel.x, barrel.y - 26, '#FF682C', 18, 320);
    this.spawnParticles(barrel.x, barrel.y - 26, '#FFE045', 12, 260);
    this.addFloatText(barrel.x, barrel.y - 78, '💥 芝士桶大爆炸！', '#FF9F43');
    if (Audio && Audio.playBarrelBoom) Audio.playBarrelBoom();

    var boomDmg = 135 + this.stageIndex * 38;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      if (Math.hypot(e.x - barrel.x, e.y - barrel.y) <= 185) {
        var dir = e.x >= barrel.x ? 1 : -1;
        this.damageEnemy(e, boomDmg, dir * 240, 290, 'crit', player, Audio);
      }
    }
    for (var j = 0; j < this.props.length; j++) {
      var p = this.props[j];
      if (!p.dead && p !== barrel && Math.abs(p.x - barrel.x) <= 170) {
        if (p.kind === 'barrel') p.fuse = 0.08;
        else this.damageProp(p, 999, player, Audio);
      }
    }
  };

  LevelRun.prototype.damageProp = function (prop, dmg, player, Audio) {
    if (!prop || prop.dead) return;
    if (prop.kind === 'barrel') {
      if (prop.fuse < 0) {
        prop.fuse = 0.26;
        this.addFloatText(prop.x, prop.y - 54, '🔥 引燃！', '#FF7845');
      }
      return;
    }
    prop.hp -= dmg;
    prop.shake = 0.2;
    this.spawnParticles(prop.x, prop.y - 20, '#E8C07A', 4, 150);
    if (prop.hp <= 0) {
      prop.dead = true;
      this.spawnParticles(prop.x, prop.y - 22, '#FFD27D', 10, 220);
      if (Audio && Audio.playHit) Audio.playHit(false);
      this.pickups.push({
        x: prop.x,
        y: prop.y - 24,
        vy: -250,
        kind: prop.drop === 'mp' ? 'mp' : 'hp'
      });
    }
  };

  LevelRun.prototype.triggerHanger = function (h) {
    if (!h || h.state !== 'hanging') return;
    h.state = 'falling';
    h.vy = 140;
    this.addFloatText(h.x, h.y + 40, '⛓️ 坠落重击！', '#FFE045');
  };

  LevelRun.prototype.applyMeleeHit = function (hx, hy, hr, dmg, kx, ly, player, Audio) {
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      if (Math.abs(e.x - hx) <= hr + e.size * 0.45 && Math.abs((e.y - e.size * 0.4) - hy) <= hr + 48) {
        this.damageEnemy(e, dmg, kx, ly, 'melee', player, Audio);
      }
    }
    for (var j = 0; j < this.props.length; j++) {
      var p = this.props[j];
      if (!p.dead && Math.abs(p.x - hx) <= hr + 28 && Math.abs((p.y - 22) - hy) <= hr + 34) {
        this.damageProp(p, dmg, player, Audio);
      }
    }
    if (hy < 235) {
      for (var h = 0; h < this.hangers.length; h++) {
        if (Math.abs(this.hangers[h].x - hx) <= hr + 40) this.triggerHanger(this.hangers[h]);
      }
    }
  };

  LevelRun.prototype.triggerSingAttack = function (px, py, dmg, player, Audio) {
    var rad = 228;
    this.addShake(6, 0.18);
    this.laughWaves.push({ x: px, y: py - 34, r: 28, maxR: rad, alpha: 0.96, text: '♪ 唱~ 哈! ♫' });
    this.slamRings.push({ x: px, y: py - 34, r: 22, maxR: rad * 0.92, alpha: 0.85, color: '#6BF3FF' });

    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      var dist = Math.hypot(e.x - px, (e.y - e.size * 0.35) - (py - 32));
      if (dist <= rad + e.size * 0.4) {
        var interrupted = Enemies.interruptEnemyWindup(e);
        if (interrupted) {
          this.addFloatText(e.x, e.y - e.size - 16, '🎵 打断！', '#5CFFDB');
        } else {
          e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.65 : 1.05);
        }
        var dir = e.x >= px ? 1 : -1;
        this.damageEnemy(e, dmg, dir * 130, 140, 'sing', player, Audio);
      }
    }

    for (var j = 0; j < this.props.length; j++) {
      var p = this.props[j];
      if (!p.dead && Math.hypot(p.x - px, p.y - py) <= rad) {
        this.damageProp(p, dmg, player, Audio);
      }
    }
    for (var h = 0; h < this.hangers.length; h++) {
      if (Math.abs(this.hangers[h].x - px) <= rad + 20) this.triggerHanger(this.hangers[h]);
    }
    this.disturbSway(px, rad, 0.9);
  };

  LevelRun.prototype.triggerDiveSlam = function (px, py, dmg, player, Audio) {
    var rad = 188;
    this.addShake(10, 0.24);
    this.slamRings.push({ x: px, y: py, r: 20, maxR: rad, alpha: 0.95, color: '#FFE045' });
    this.spawnParticles(px, py - 8, '#FFE045', 14, 280);
    this.spawnParticles(px, py - 8, '#FFA33B', 10, 230);
    if (Audio && Audio.playHit) Audio.playHit(true);

    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      if (Math.abs(e.x - px) <= rad + e.size * 0.45 && Math.abs(e.y - py) <= 115) {
        var dir = e.x >= px ? 1 : -1;
        this.damageEnemy(e, dmg, dir * 185, 320, 'crit', player, Audio);
      }
    }
    for (var j = 0; j < this.props.length; j++) {
      var p = this.props[j];
      if (!p.dead && Math.abs(p.x - px) <= rad && Math.abs(p.y - py) <= 105) {
        this.damageProp(p, dmg * 1.4, player, Audio);
      }
    }
    this.disturbSway(px, rad * 1.1, 1.15);
  };

  LevelRun.prototype.spawnRapBullet = function (px, py, dir, dmg, idx) {
    var words = ['Yo!', 'Check!', '哈!', 'Skrr!'];
    this.rapBullets.push({
      x: px,
      y: py,
      vx: dir * 680,
      vy: (idx % 2 === 0 ? -1 : 1) * 18,
      dmg: dmg,
      dir: dir,
      text: words[idx % words.length],
      life: 0.72,
      pierce: 1
    });
  };

  LevelRun.prototype.disturbSway = function (cx, radius, strength) {
    for (var i = 0; i < this.swayProps.length; i++) {
      var sp = this.swayProps[i];
      var d = sp.x - cx;
      if (Math.abs(d) <= radius) {
        sp.vel += (d >= 0 ? 1 : -1) * strength * 4.5;
      }
    }
  };

  LevelRun.prototype.triggerTreasure = function (id, player, Audio) {
    if (Audio && Audio.playSkill) Audio.playSkill('h');
    if (id === 'shield_bell') {
      player.shieldTimer = 6.0;
      this.addFloatText(player.x, player.y - 78, '🔔 金钟罩 6s', '#38bdf8');
    } else if (id === 'heal_jade') {
      player.hp = Math.min(player.stats.maxHp, player.hp + Math.round(player.stats.maxHp * 0.35));
      this.addFloatText(player.x, player.y - 78, '💚 玉净瓶回血', '#6BF59E');
    } else {
      this.laughWaves.push({ x: player.x, y: player.y - 34, r: 30, maxR: 280, alpha: 1, text: '⚡ 法宝神威！' });
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (!e.dead && Math.abs(e.x - player.x) <= 280) {
          this.damageEnemy(e, player.stats.atk * 2.8, (e.x >= player.x ? 1 : -1) * 180, 220, 'crit', player, Audio);
        }
      }
    }
  };

  LevelRun.prototype.damagePlayer = function (amount, src, player, Audio, callbacks) {
    if (!player || player.invulnTimer > 0 || player.shieldTimer > 0 || this.ended) return;
    var realDmg = Math.max(2, Math.round(amount * (1 - (player.stats.def || 0) / ((player.stats.def || 0) + 45))));
    player.hp = Math.max(0, player.hp - realDmg);
    player.invulnTimer = 0.72;
    this.addShake(7, 0.16);
    this.addFloatText(player.x, player.y - 70, '-' + realDmg, '#FF5C77');
    if (Audio && Audio.playHurt) Audio.playHurt();
    if (player.hp <= 0) {
      this.ended = true;
      if (callbacks && callbacks.onEnd) callbacks.onEnd('defeat');
    }
  };

  LevelRun.prototype.step = function (dt, player, input, Audio, callbacks) {
    var self = this;
    this.timeSec += dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeAmp = 0;
    }

    // 更新玩家输入与动作
    player.update(dt, input, this.getBounds(), {
      onJump: function () { if (Audio && Audio.playJump) Audio.playJump(); },
      onSkill: function (id) { if (Audio && Audio.playSkill) Audio.playSkill(id); },
      onMeleeHit: function (hx, hy, hr, dmg, kx, ly) {
        if (Audio && Audio.playSwing) Audio.playSwing();
        self.applyMeleeHit(hx, hy, hr, dmg, kx, ly, player, Audio);
      },
      onSingAttack: function (px, py, dmg) {
        self.triggerSingAttack(px, py, dmg, player, Audio);
      },
      onDiveSlam: function (px, py, dmg) {
        self.triggerDiveSlam(px, py, dmg, player, Audio);
      },
      onRapBullet: function (px, py, dir, dmg, idx) {
        self.spawnRapBullet(px, py, dir, dmg, idx);
      },
      onTreasure: function (tid) {
        self.triggerTreasure(tid, player, Audio);
      }
    });

    // 1. 触发战斗区域锁定
    var z = this.zones[this.zoneIdx];
    if (!this.zoneActive && z && !z.cleared && player.x >= z.triggerX) {
      this.zoneActive = true;
      this.waveIdx = 0;
      this.spawnWave(z, 0);
    }

    // 2. 弹跳蘑菇 / 奶冻垫检测
    for (var bp = 0; bp < this.bouncePads.length; bp++) {
      var pad = this.bouncePads[bp];
      if (pad.squash > 0) pad.squash = Math.max(0, pad.squash - dt * 4);
      if (Math.abs(player.x - pad.x) < 34 && Math.abs(player.y - pad.y) < 22 && player.vy >= -20) {
        player.y = pad.y - 6;
        player.vy = -785;
        player.onGround = false;
        player.jumpsLeft = 1;
        pad.squash = 1;
        this.spawnParticles(pad.x, pad.y - 12, '#8CFFCB', 7, 170);
        if (Audio && Audio.playJump) Audio.playJump();
      }
    }

    // 3. 炸药桶引爆倒计时
    for (var pr = 0; pr < this.props.length; pr++) {
      var prop = this.props[pr];
      if (prop.shake > 0) prop.shake = Math.max(0, prop.shake - dt);
      if (!prop.dead && prop.kind === 'barrel' && prop.fuse > 0) {
        prop.fuse -= dt;
        if (prop.fuse <= 0) this.detonateBarrel(prop, player, Audio);
      }
    }

    // 4. 吊灯/巨石坠落更新
    for (var hg = 0; hg < this.hangers.length; hg++) {
      var h = this.hangers[hg];
      h.sway = Math.sin(this.timeSec * 2.2 + hg) * 0.08;
      if (h.state === 'falling') {
        h.vy += Cfg.GRAVITY * 1.15 * dt;
        h.y += h.vy * dt;
        if (h.y >= Cfg.GROUND_Y - 12) {
          h.y = Cfg.GROUND_Y - 12;
          h.state = 'broken';
          this.addShake(11, 0.25);
          this.slamRings.push({ x: h.x, y: Cfg.GROUND_Y, r: 16, maxR: 175, alpha: 0.95, color: '#FFE045' });
          this.spawnParticles(h.x, Cfg.GROUND_Y - 20, '#FFE045', 16, 290);
          if (Audio && Audio.playBarrelBoom) Audio.playBarrelBoom();
          var hangDmg = 180 + this.stageIndex * 45;
          for (var eIdx = 0; eIdx < this.enemies.length; eIdx++) {
            var en = this.enemies[eIdx];
            if (!en.dead && Math.abs(en.x - h.x) <= 170) {
              Enemies.interruptEnemyWindup(en);
              en.stunTimer = Math.max(en.stunTimer, 1.3);
              this.damageEnemy(en, hangDmg, (en.x >= h.x ? 1 : -1) * 160, 260, 'crit', player, Audio);
            }
          }
          for (var pr2 = 0; pr2 < this.props.length; pr2++) {
            if (!this.props[pr2].dead && Math.abs(this.props[pr2].x - h.x) <= 155) {
              this.damageProp(this.props[pr2], 999, player, Audio);
            }
          }
        }
      }
    }

    // 5. 摇曳草/旗物理
    for (var sw = 0; sw < this.swayProps.length; sw++) {
      var sProp = this.swayProps[sw];
      var wind = Math.sin(this.timeSec * 2.5 + sProp.phase) * 0.14;
      if (Math.abs(player.x - sProp.x) < 28 && Math.abs(player.vx) > 60) {
        sProp.vel += (player.vx > 0 ? 1 : -1) * 0.6;
      }
      sProp.vel += (wind - sProp.bend) * 16 * dt;
      sProp.vel *= Math.pow(0.08, dt);
      sProp.bend += sProp.vel * dt;
    }

    // 6. 舞台周期机关（熔岩喷口 / 雷电柱）
    for (var hz = 0; hz < this.hazards.length; hz++) {
      var haz = this.hazards[hz];
      haz.timer = (haz.timer + dt) % haz.cycle;
      if (haz.hitCooldown > 0) haz.hitCooldown = Math.max(0, haz.hitCooldown - dt);
      var activeStart = haz.cycle - haz.activeDur;
      if (haz.timer >= activeStart && haz.hitCooldown <= 0) {
        var playerInCol = Math.abs(player.x - haz.x) <= 34;
        var playerLow = haz.kind === 'lightning' || player.y >= Cfg.GROUND_Y - 120;
        if (playerInCol && playerLow) {
          haz.hitCooldown = 0.7;
          this.damagePlayer(14 + this.stageIndex * 3, { x: haz.x }, player, Audio, callbacks);
        }
      }
    }

    // 7. 【Rap】歌词子弹更新
    for (var rb = this.rapBullets.length - 1; rb >= 0; rb--) {
      var bul = this.rapBullets[rb];
      bul.x += bul.vx * dt;
      bul.y += bul.vy * dt;
      bul.life -= dt;
      var removed = bul.life <= 0;

      if (!removed) {
        for (var e2 = 0; e2 < this.enemies.length; e2++) {
          var tEn = this.enemies[e2];
          if (tEn.dead) continue;
          if (Math.abs(tEn.x - bul.x) <= tEn.size * 0.45 + 16 && Math.abs((tEn.y - tEn.size * 0.45) - bul.y) <= tEn.size * 0.55) {
            this.damageEnemy(tEn, bul.dmg, bul.dir * 55, 0, 'rap', player, Audio);
            bul.pierce -= 1;
            if (bul.pierce <= 0) { removed = true; break; }
          }
        }
      }
      if (!removed) {
        for (var p3 = 0; p3 < this.props.length; p3++) {
          var prop3 = this.props[p3];
          if (!prop3.dead && Math.abs(prop3.x - bul.x) <= 26 && Math.abs((prop3.y - 22) - bul.y) <= 30) {
            this.damageProp(prop3, bul.dmg, player, Audio);
            removed = true;
            break;
          }
        }
      }
      if (!removed && bul.y < 230) {
        for (var h3 = 0; h3 < this.hangers.length; h3++) {
          if (Math.abs(this.hangers[h3].x - bul.x) <= 32) {
            this.triggerHanger(this.hangers[h3]);
            removed = true;
            break;
          }
        }
      }
      if (removed) this.rapBullets.splice(rb, 1);
    }

    // 8. Boss 法球弹幕更新
    for (var ep = this.enemyProjectiles.length - 1; ep >= 0; ep--) {
      var proj = this.enemyProjectiles[ep];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;
      if (Math.hypot(player.x - proj.x, (player.y - 38) - proj.y) <= 28) {
        this.damagePlayer(proj.dmg, proj, player, Audio, callbacks);
        this.enemyProjectiles.splice(ep, 1);
        continue;
      }
      if (proj.life <= 0) this.enemyProjectiles.splice(ep, 1);
    }

    // 9. 敌人与 Boss 更新
    var enemyCallbacks = {
      onHitPlayer: function (amt, src) { self.damagePlayer(amt, src, player, Audio, callbacks); },
      onBossLand: function (b) {
        self.addShake(9, 0.22);
        self.slamRings.push({ x: b.x, y: Cfg.GROUND_Y, r: 22, maxR: 160, alpha: 0.9, color: b.accent || '#FFE045' });
        self.spawnParticles(b.x, Cfg.GROUND_Y - 10, '#FFE045', 14, 240);
      },
      onBossDash: function (b) {
        self.addShake(5, 0.14);
        self.spawnParticles(b.x, Cfg.GROUND_Y - 14, '#FFFFFF', 6, 150);
      },
      onBossStomp: function (b) {
        self.addShake(10, 0.24);
        self.slamRings.push({ x: b.x, y: Cfg.GROUND_Y, r: 24, maxR: b.size * 1.45, alpha: 0.92, color: '#FF4B68' });
      },
      onBossProjectile: function (b) {
        var dir = player.x >= b.x ? 1 : -1;
        for (var k = -1; k <= 1; k++) {
          self.enemyProjectiles.push({
            x: b.x + dir * 40,
            y: b.y - b.size * 0.48,
            vx: dir * 320,
            vy: k * 65,
            dmg: Math.round(b.atk * 0.85),
            color: b.accent || '#FF7AE5',
            life: 2.2
          });
        }
      }
    };

    var aliveCount = 0;
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var en2 = this.enemies[i];
      Enemies.updateEnemy(en2, dt, player, enemyCallbacks);
      var bnd = this.getBounds();
      en2.x = Math.max(bnd.minX, Math.min(bnd.maxX, en2.x));
      if (!en2.dead) aliveCount++;
      else if (en2.deathTimer > 0.5) {
        if (en2 === this.boss) this.boss = null;
        this.enemies.splice(i, 1);
      }
    }

    // 10. 波次 / 关卡推进
    if (this.zoneActive && z && !z.cleared && aliveCount === 0) {
      if (this.waveIdx + 1 < z.waves.length) {
        this.waveIdx += 1;
        this.spawnWave(z, this.waveIdx);
      } else {
        z.cleared = true;
        this.zoneActive = false;
        if (this.zoneIdx + 1 < this.zones.length) {
          this.zoneIdx += 1;
        } else if (!this.ended) {
          this.completed = true;
          this.ended = true;
          if (callbacks && callbacks.onEnd) callbacks.onEnd('victory');
        }
      }
    }
    if (this.completed) this.completeTimer += dt;

    // 11. 补给品更新
    for (var pk = this.pickups.length - 1; pk >= 0; pk--) {
      var item = this.pickups[pk];
      item.vy += Cfg.GRAVITY * 0.8 * dt;
      item.y += item.vy * dt;
      if (item.y >= Cfg.GROUND_Y - 12) { item.y = Cfg.GROUND_Y - 12; item.vy = 0; }
      if (Math.hypot(player.x - item.x, (player.y - 30) - item.y) < 42) {
        if (item.kind === 'hp') {
          player.hp = Math.min(player.stats.maxHp, player.hp + Math.round(player.stats.maxHp * 0.24));
          this.addFloatText(player.x, player.y - 74, '+生命奶瓶', '#6BF59E');
        } else {
          player.mp = Math.min(player.stats.maxMp, player.mp + 30);
          this.addFloatText(player.x, player.y - 74, '+内力星', '#76D7FF');
        }
        if (Audio && Audio.playLoot) Audio.playLoot();
        this.pickups.splice(pk, 1);
      }
    }

    // 12. 冲击环 / 粒子 / 笑声波 / 飘字
    for (var sr = this.slamRings.length - 1; sr >= 0; sr--) {
      var ring = this.slamRings[sr];
      ring.r += (ring.maxR - ring.r) * Math.min(1, dt * 11) + 95 * dt;
      ring.alpha -= dt * 2.4;
      if (ring.alpha <= 0) this.slamRings.splice(sr, 1);
    }
    for (var pt = this.particles.length - 1; pt >= 0; pt--) {
      var part = this.particles[pt];
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vy += 520 * dt;
      part.life -= dt;
      if (part.life <= 0) this.particles.splice(pt, 1);
    }
    for (var lw = this.laughWaves.length - 1; lw >= 0; lw--) {
      var wave = this.laughWaves[lw];
      wave.r += 320 * dt;
      wave.alpha -= dt * 1.45;
      if (wave.alpha <= 0) this.laughWaves.splice(lw, 1);
    }
    for (var ft = this.floatTexts.length - 1; ft >= 0; ft--) {
      var ftxt = this.floatTexts[ft];
      ftxt.y += ftxt.vy * dt;
      ftxt.life -= dt;
      if (ftxt.life <= 0) this.floatTexts.splice(ft, 1);
    }

    var targetCam = player.x - Cfg.LOGICAL_W * 0.36;
    var camBounds = this.getBounds();
    var minCam = Math.max(0, camBounds.minX - 40);
    var maxCam = Math.min(Cfg.STAGE_WIDTH - Cfg.LOGICAL_W, camBounds.maxX + 40 - Cfg.LOGICAL_W);
    targetCam = Math.max(minCam, Math.min(maxCam, targetCam));
    this.cameraX += (targetCam - this.cameraX) * Math.min(1, dt * 7);
  };

  LevelRun.prototype.drawBackground = function (ctx) {
    var grad = ctx.createLinearGradient(0, 0, 0, Cfg.LOGICAL_H);
    grad.addColorStop(0, this.stage.bgTop);
    grad.addColorStop(0.75, this.stage.bgBot);
    grad.addColorStop(1, this.stage.floorColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, Cfg.LOGICAL_W, Cfg.LOGICAL_H);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (var i = 0; i < 6; i++) {
      var mx = ((i * 290 - this.cameraX * 0.25) % (Cfg.LOGICAL_W + 320)) - 140;
      ctx.beginPath();
      ctx.moveTo(mx, Cfg.GROUND_Y);
      ctx.lineTo(mx + 140, 180 + (i % 2) * 52);
      ctx.lineTo(mx + 290, Cfg.GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = this.stage.floorColor;
    ctx.fillRect(0, Cfg.GROUND_Y, Cfg.LOGICAL_W, Cfg.LOGICAL_H - Cfg.GROUND_Y);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, Cfg.GROUND_Y, Cfg.LOGICAL_W, 5);
  };

  LevelRun.prototype.drawSceneProps = function (ctx) {
    var Sprites = global.NaiwaSprites;
    ctx.save();
    var sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    var sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    ctx.translate(-this.cameraX + sx, sy);

    for (var s = 0; s < this.swayProps.length; s++) {
      var sw = this.swayProps[s];
      ctx.save();
      ctx.translate(sw.x, Cfg.GROUND_Y);
      ctx.rotate(sw.bend);
      if (sw.kind === 'banner') {
        ctx.fillStyle = '#5D4037';
        ctx.fillRect(-3, -72, 6, 72);
        ctx.fillStyle = this.stage.accent || '#FF7A45';
        ctx.beginPath();
        ctx.moveTo(3, -70);
        ctx.lineTo(36, -56);
        ctx.lineTo(3, -40);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#4CB86A';
        for (var b = -1; b <= 1; b++) {
          ctx.beginPath();
          ctx.moveTo(b * 6, 0);
          ctx.quadraticCurveTo(b * 10, -18, b * 14, -28 + Math.abs(b) * 6);
          ctx.lineTo(b * 6 + 4, 0);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    for (var pf = 0; pf < this.platforms.length; pf++) {
      var plat = this.platforms[pf];
      ctx.fillStyle = '#4A2B18';
      ctx.fillRect(plat.x + 12, plat.y + 10, 10, Cfg.GROUND_Y - plat.y - 10);
      ctx.fillRect(plat.x + plat.w - 22, plat.y + 10, 10, Cfg.GROUND_Y - plat.y - 10);
      ctx.fillStyle = '#9C6234';
      ctx.fillRect(plat.x, plat.y, plat.w, 14);
      ctx.fillStyle = '#D99B58';
      ctx.fillRect(plat.x, plat.y, plat.w, 4);
    }

    for (var bp = 0; bp < this.bouncePads.length; bp++) {
      var pad = this.bouncePads[bp];
      var sqY = 1 - pad.squash * 0.35;
      var sqX = 1 + pad.squash * 0.25;
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.scale(sqX, sqY);
      ctx.fillStyle = '#FFF5D6';
      ctx.fillRect(-10, -18, 20, 18);
      ctx.fillStyle = pad.kind === 'jelly' ? '#7CEBFF' : '#FF6B93';
      ctx.beginPath();
      ctx.ellipse(0, -20, 28, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(-10, -25, 4, 0, Math.PI * 2);
      ctx.arc(9, -24, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (var hg = 0; hg < this.hangers.length; hg++) {
      var h = this.hangers[hg];
      if (h.state === 'broken') continue;
      ctx.save();
      if (h.state === 'hanging') {
        ctx.strokeStyle = 'rgba(255, 224, 69, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(h.x, 0);
        ctx.lineTo(h.x + Math.sin(h.sway) * 16, h.y);
        ctx.stroke();
      }
      ctx.translate(h.x + (h.state === 'hanging' ? Math.sin(h.sway) * 16 : 0), h.y);
      if (h.kind === 'chandelier') {
        ctx.fillStyle = '#D99B26';
        ctx.beginPath();
        ctx.ellipse(0, 6, 26, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE875';
        ctx.beginPath();
        ctx.arc(-14, -4, 5, 0, Math.PI * 2);
        ctx.arc(0, -7, 6, 0, Math.PI * 2);
        ctx.arc(14, -4, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#736B63';
        ctx.beginPath();
        ctx.arc(0, 8, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9D9388';
        ctx.beginPath();
        ctx.arc(-6, 2, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (var hz = 0; hz < this.hazards.length; hz++) {
      var haz = this.hazards[hz];
      var warnStart = haz.cycle - haz.activeDur - haz.warnDur;
      var activeStart = haz.cycle - haz.activeDur;
      ctx.fillStyle = '#332C2A';
      ctx.fillRect(haz.x - 22, Cfg.GROUND_Y - 6, 44, 8);
      if (haz.timer >= warnStart && haz.timer < activeStart) {
        var wp = (haz.timer - warnStart) / haz.warnDur;
        ctx.fillStyle = 'rgba(255, 58, 76, ' + (0.14 + wp * 0.25).toFixed(2) + ')';
        ctx.fillRect(haz.x - 24, haz.kind === 'lightning' ? 0 : Cfg.GROUND_Y - 125, 48, haz.kind === 'lightning' ? Cfg.GROUND_Y : 125);
        ctx.fillStyle = '#FF4B62';
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', haz.x, Cfg.GROUND_Y - 22);
      } else if (haz.timer >= activeStart) {
        ctx.fillStyle = haz.kind === 'lightning' ? '#70F3FF' : '#FF6C32';
        ctx.fillRect(haz.x - 18, haz.kind === 'lightning' ? 0 : Cfg.GROUND_Y - 125, 36, haz.kind === 'lightning' ? Cfg.GROUND_Y : 125);
        ctx.fillStyle = '#FFF5B8';
        ctx.fillRect(haz.x - 7, haz.kind === 'lightning' ? 0 : Cfg.GROUND_Y - 125, 14, haz.kind === 'lightning' ? Cfg.GROUND_Y : 125);
      }
    }

    for (var p = 0; p < this.props.length; p++) {
      var prp = this.props[p];
      if (prp.dead) continue;
      var jx = prp.shake > 0 ? Math.sin(this.timeSec * 55) * 4 : 0;
      ctx.save();
      ctx.translate(prp.x + jx, prp.y);
      if (prp.kind === 'barrel') {
        var flash = prp.fuse > 0 && Math.floor(prp.fuse * 20) % 2 === 0;
        ctx.fillStyle = flash ? '#FFFFFF' : '#E04D2B';
        ctx.fillRect(-17, -42, 34, 42);
        ctx.fillStyle = '#FFE045';
        ctx.fillRect(-17, -34, 34, 6);
        ctx.fillRect(-17, -14, 34, 6);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('爆', 0, -18);
      } else if (prp.kind === 'crate') {
        ctx.fillStyle = '#A86832';
        ctx.fillRect(-18, -36, 36, 36);
        ctx.strokeStyle = '#6A3E1A';
        ctx.lineWidth = 3;
        ctx.strokeRect(-18, -36, 36, 36);
        ctx.beginPath();
        ctx.moveTo(-18, -36); ctx.lineTo(18, 0);
        ctx.moveTo(18, -36); ctx.lineTo(-18, 0);
        ctx.stroke();
      } else if (prp.kind === 'lantern') {
        ctx.fillStyle = '#FF5C58';
        ctx.beginPath();
        ctx.ellipse(0, -24, 15, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE045';
        ctx.fillRect(-9, -44, 18, 5);
        ctx.fillRect(-9, -5, 18, 5);
      } else {
        ctx.fillStyle = '#C97B4B';
        ctx.beginPath();
        ctx.ellipse(0, -17, 15, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E5A270';
        ctx.fillRect(-9, -37, 18, 5);
      }
      ctx.restore();
    }

    for (var pk = 0; pk < this.pickups.length; pk++) {
      var item = this.pickups[pk];
      if (Sprites) {
        Sprites.drawUnit(ctx, item.kind === 'hp' ? 'naiping' : 'mini_naiwa', item.x, item.y, 32, { shadow: false });
      }
      ctx.fillStyle = item.kind === 'hp' ? '#6BF59E' : '#76D7FF';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.kind === 'hp' ? '+HP' : '+MP', item.x, item.y - 20);
    }

    for (var e = 0; e < this.enemies.length; e++) {
      Enemies.drawEnemy(ctx, this.enemies[e], this.timeSec);
    }

    for (var ep = 0; ep < this.enemyProjectiles.length; ep++) {
      var prj = this.enemyProjectiles[ep];
      ctx.fillStyle = prj.color || '#FF7AE5';
      ctx.beginPath();
      ctx.arc(prj.x, prj.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(prj.x - 3, prj.y - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (var sr = 0; sr < this.slamRings.length; sr++) {
      var ring = this.slamRings[sr];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ring.alpha);
      ctx.strokeStyle = ring.color || '#FFE045';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, Math.max(12, ring.r * 0.25), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (var rb = 0; rb < this.rapBullets.length; rb++) {
      var b = this.rapBullets[rb];
      ctx.fillStyle = '#FF7CE8';
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(b.x - 20, b.y - 11, 40, 22, 10);
        ctx.fill();
      } else {
        ctx.fillRect(b.x - 20, b.y - 11, 40, 22);
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x, b.y + 1);
    }

    ctx.restore();
  };

  LevelRun.prototype.drawWorldEffects = function (ctx) {
    var Sprites = global.NaiwaSprites;
    ctx.save();
    var sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    var sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    ctx.translate(-this.cameraX + sx, sy);

    for (var p = 0; p < this.particles.length; p++) {
      var part = this.particles[p];
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (Sprites) {
      for (var w = 0; w < this.laughWaves.length; w++) {
        var lw = this.laughWaves[w];
        Sprites.drawLaughWave(ctx, lw.x, lw.y, lw.r, lw.alpha, lw.text);
      }
    }

    ctx.font = '900 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (var t = 0; t < this.floatTexts.length; t++) {
      var ft = this.floatTexts[t];
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  LevelRun.prototype.draw = function (ctx, player, timeSec) {
    this.drawBackground(ctx);
    this.drawSceneProps(ctx);
    ctx.save();
    var sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    var sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    ctx.translate(-this.cameraX + sx, sy);
    if (player) player.draw(ctx, timeSec);
    ctx.restore();
    this.drawWorldEffects(ctx);
  };

  global.NaiwaQuestLevel = LevelRun;
})(window);
