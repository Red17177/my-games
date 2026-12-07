(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  let nextMinionSeq = 1;
  let nextBossProjId = 900000;

  function getCoopCfg() {
    return (TT.Config && TT.Config.COOP_BOSS) || {};
  }

  function getDifficultyCfg(difficulty) {
    const cfg = getCoopCfg();
    const map = cfg.DIFFICULTIES || {};
    return map[difficulty] || map.normal || {
      label: '常规要塞',
      bossHp: 620,
      skillCooldownScale: 1.0,
      spreadCount: 5,
      summonCount: 2
    };
  }

  // 对单条直线射线求与墙体的最近交点（用于 Boss 蓄力毁灭激光，掩体可完全格挡）
  function raycastWallsFirst(ox, oy, angle, maxLen, maze) {
    const safeOx = Number.isFinite(ox) ? ox : 0;
    const safeOy = Number.isFinite(oy) ? oy : 0;
    const safeAngle = Number.isFinite(angle) ? angle : Math.PI;
    const safeMaxLen = Number.isFinite(maxLen) && maxLen > 0 ? maxLen : 1500;
    const dx = Math.cos(safeAngle);
    const dy = Math.sin(safeAngle);

    if (!maze || !maze.walls || !TT.Physics) {
      return {
        x: safeOx + dx * safeMaxLen,
        y: safeOy + dy * safeMaxLen,
        dist: safeMaxLen,
        hitWall: false
      };
    }

    const P = TT.Physics;
    let bestT = safeMaxLen;
    let hitWall = false;
    const walls = maze.walls;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const hit = P.raycastAABB(safeOx, safeOy, dx, dy, bestT, w.x, w.y, w.x + w.w, w.y + w.h);
      if (hit && Number.isFinite(hit.t) && hit.t >= 0 && hit.t < bestT) {
        bestT = hit.t;
        hitWall = true;
      }
    }
    return {
      x: safeOx + dx * bestT,
      y: safeOy + dy * bestT,
      dist: bestT,
      hitWall: hitWall
    };
  }

  // ==================== 1. 终极重装大 Boss 实体 ====================
  class BossTank {
    constructor(world, difficulty) {
      const cfg = getCoopCfg();
      const bCfg = cfg.BOSS || {};
      const diff = getDifficultyCfg(difficulty);
      const spawn = (world.maze && world.maze.bossSpawn) || { x: 1550, y: 590, angle: Math.PI };

      this.id = 'boss';
      this.team = 'boss';
      this.name = bCfg.name || 'OMEGA DREADNOUGHT // 终极重装要塞';
      this.difficulty = difficulty || 'normal';
      this.diffCfg = diff;

      this.x = spawn.x;
      this.y = spawn.y;
      this.vx = 0;
      this.vy = 0;
      this.bodyAngle = spawn.angle != null ? spawn.angle : Math.PI;
      this.turretAngle = this.bodyAngle;

      this.radius = bCfg.radius || 46;
      this.bodyLength = bCfg.bodyLength || 98;
      this.bodyWidth = bCfg.bodyWidth || 76;
      this.barrelLength = bCfg.barrelLength || 56;
      this.moveSpeed = bCfg.moveSpeed || 54;
      this.turnSpeed = bCfg.turnSpeed || 1.55;
      this.turretTurnSpeed = bCfg.turretTurnSpeed || 2.35;

      this.maxHp = diff.bossHp || 620;
      this.hp = this.maxHp;
      this.displayHp = this.maxHp;
      this.alive = true;
      this.phase = 1;

      this.hitFlash = 0;
      this.recoil = 0;
      this.sideRecoil = 0;
      this.trackAccum = 0;
      this.dyingTimer = 0;
      this.deathBurstTimer = 0;

      // 技能状态机
      this.skillCooldown = 2.1;
      this.lastSkillType = null;
      this.activeSkill = null;
      this.skillBanner = null; // { text, color, timer }
      this.summonPortals = []; // [{ x, y, timer, maxTimer, spawned }]

      // 巡逻航点（位于右侧 Boss 核心祭坛宽阔区）
      const cx = spawn.x;
      const cy = spawn.y;
      this.patrolPoints = [
        { x: cx - 70, y: cy - 150 },
        { x: cx + 40, y: cy },
        { x: cx - 70, y: cy + 150 },
        { x: cx - 125, y: cy }
      ];
      this.patrolIdx = 0;
      this.patrolWait = 0.6;
    }

    resetTransientState() {
      this.activeSkill = null;
      this.skillBanner = null;
      this.summonPortals = [];
      this.dyingTimer = 0;
      this.deathBurstTimer = 0;
      this.hitFlash = 0;
      this.recoil = 0;
      this.sideRecoil = 0;
    }

    getAlliedTargets(world) {
      return world.tanks.filter(function (t) {
        return t.alive && t.team === 'allies';
      });
    }

    getActiveMinionCount(world) {
      let count = 0;
      for (let i = 0; i < world.tanks.length; i++) {
        if (world.tanks[i].alive && world.tanks[i].isMinion) count++;
      }
      return count;
    }

    pickPrimaryTarget(world) {
      const allies = this.getAlliedTargets(world);
      if (allies.length === 0) return null;
      const P = TT.Physics;
      let best = allies[0];
      let bestScore = Infinity;
      for (let i = 0; i < allies.length; i++) {
        const a = allies[i];
        const d = P.dist(this.x, this.y, a.x, a.y);
        // 轻微偏向锁定人类玩家，让战斗更有压迫感
        const score = d * (a.isAI ? 1.18 : 0.92);
        if (score < bestScore) {
          bestScore = score;
          best = a;
        }
      }
      return best;
    }

    takeDamage(amount, attackerId, weaponId, world, hitX, hitY) {
      if (!this.alive || amount <= 0) return;

      const dmg = Math.max(1, Math.round(amount));
      this.hp = Math.max(0, this.hp - dmg);
      this.hitFlash = 0.14;

      // 记录联军各成员输出统计
      if (attackerId && world.coopStats && world.coopStats[attackerId]) {
        world.coopStats[attackerId].damage += dmg;
      }

      const fxX = hitX != null ? hitX : this.x + (Math.random() - 0.5) * 34;
      const fxY = hitY != null ? hitY : this.y + (Math.random() - 0.5) * 34;

      if (world.effects) {
        const color = dmg >= 50 ? '#ff2e63' : dmg >= 25 ? '#ffb800' : '#ffe299';
        world.effects.floatingTexts.push({
          x: fxX,
          y: fxY - 12,
          vy: -42,
          text: '-' + dmg + (dmg >= 50 ? '!' : ''),
          color: color,
          life: 0.78,
          maxLife: 0.78
        });
        world.effects.spawnBounceSparks(fxX, fxY, -Math.cos(this.turretAngle), -Math.sin(this.turretAngle), color);
      }

      // 血量跌破 50% 进入狂暴二阶段
      if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
        this.phase = 2;
        this.skillBanner = { text: '⚡ PHASE II · 核心过载狂暴！', color: '#ff3b5c', timer: 3.0 };
        if (world.effects) {
          world.effects.shockwaves.push({
            x: this.x,
            y: this.y,
            radius: this.radius,
            maxRadius: 210,
            color: '#ff3b5c',
            life: 0.65,
            maxLife: 0.65,
            lineWidth: 5.5
          });
          world.effects.spawnPickupEffect(this.x, this.y - this.radius - 10, '#ff3b5c', 'PHASE II ENRAGED!');
          world.effects.addShake(11);
        }
        if (TT.Audio) TT.Audio.playFragSplit();
      }

      // Boss 击毁判定胜利
      if (this.hp <= 0) {
        this._triggerDefeat(world);
      }
    }

    _triggerDefeat(world) {
      this.alive = false;
      this.activeSkill = null;
      this.summonPortals = [];
      this.dyingTimer = 1.65;
      this.deathBurstTimer = 0;

      // 清除敌方弹幕与残留护卫小坦克
      for (let i = world.projectiles.length - 1; i >= 0; i--) {
        if (world.projectiles[i].team === 'boss') {
          world.projectiles.splice(i, 1);
        }
      }
      for (let i = 0; i < world.tanks.length; i++) {
        const tk = world.tanks[i];
        if (tk.alive && tk.isMinion) {
          tk.alive = false;
          if (world.effects) {
            world.effects.spawnTankExplosion(tk.x, tk.y, tk.palette);
          }
        }
      }

      if (world.effects) {
        world.effects.spawnTankExplosion(this.x, this.y, { primary: '#ff3b5c', secondary: '#450a0a' });
        world.effects.shockwaves.push({
          x: this.x,
          y: this.y,
          radius: 20,
          maxRadius: 280,
          color: '#ffb800',
          life: 0.85,
          maxLife: 0.85,
          lineWidth: 6
        });
        world.effects.addShake(16);
      }
      if (TT.Audio) {
        TT.Audio.playExplosion();
        TT.Audio.playRoundWin();
      }

      if (!world.coopResult) {
        world.coopResult = 'victory';
        world.coopEndTimer = 1.7;
      }
    }

    update(world, dt) {
      // 血条白条平滑追赶
      if (this.displayHp > this.hp) {
        this.displayHp = Math.max(this.hp, this.displayHp - this.maxHp * 0.42 * dt);
      } else {
        this.displayHp = this.hp;
      }

      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
      if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 28);
      if (this.sideRecoil > 0) this.sideRecoil = Math.max(0, this.sideRecoil - dt * 28);
      if (this.skillBanner) {
        this.skillBanner.timer -= dt;
        if (this.skillBanner.timer <= 0) this.skillBanner = null;
      }

      // 击毁后的连环爆炸余韵
      if (!this.alive) {
        if (this.dyingTimer > 0) {
          this.dyingTimer -= dt;
          this.deathBurstTimer -= dt;
          if (this.deathBurstTimer <= 0 && world.effects) {
            this.deathBurstTimer = 0.22;
            const ox = this.x + (Math.random() - 0.5) * this.radius * 1.6;
            const oy = this.y + (Math.random() - 0.5) * this.radius * 1.6;
            world.effects.spawnFragBurst(ox, oy, Math.random() < 0.5 ? '#ff3b5c' : '#ffb800');
            if (TT.Audio) TT.Audio.playExplosion();
          }
        }
        return;
      }

      const P = TT.Physics;
      const target = this.pickPrimaryTarget(world);

      // 1. 车体巡逻机动（蓄力激光锁定末段时稳住车身）
      const lockBody =
        this.activeSkill && this.activeSkill.type === 'laser' && this.activeSkill.timer > 0.7;

      const oldX = this.x;
      const oldY = this.y;
      if (!lockBody) {
        this._updatePatrolMovement(world, dt);
      }
      P.resolveCircleWalls(this, this.radius, world.maze.walls);

      // 防止 Boss 与联军坦克重合：把靠近的普通坦克弹开
      for (let i = 0; i < world.tanks.length; i++) {
        const tk = world.tanks[i];
        if (!tk.alive) continue;
        const minDist = this.radius + TT.Config.TANK.radius + 2;
        const dx = tk.x - this.x;
        const dy = tk.y - this.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = minDist - d;
          tk.x += (dx / d) * push;
          tk.y += (dy / d) * push;
          P.resolveCircleWalls(tk, TT.Config.TANK.radius, world.maze.walls);
        }
      }

      const moved = P.dist(oldX, oldY, this.x, this.y);
      this.vx = (this.x - oldX) / dt;
      this.vy = (this.y - oldY) / dt;
      this.trackAccum += moved;
      if (this.trackAccum >= 14 && world.effects) {
        this.trackAccum = 0;
        world.effects.addTrack(this.x, this.y, this.bodyAngle, 'rgba(255, 77, 109, 0.24)');
      }

      // 2. 炮塔瞄准追踪（激光最终锁定期冻结角度，留出闪避窗口）
      const laserLocked =
        this.activeSkill &&
        this.activeSkill.type === 'laser' &&
        this.activeSkill.timer >= this.activeSkill.lockTime;

      if (target && !laserLocked) {
        const desired = Math.atan2(target.y - this.y, target.x - this.x);
        const diff = P.angleDiff(this.turretAngle, desired);
        const rate =
          this.activeSkill && this.activeSkill.type === 'laser'
            ? this.turretTurnSpeed * 0.45
            : this.turretTurnSpeed * (this.phase === 2 ? 1.25 : 1);
        this.turretAngle = P.normalizeAngle(this.turretAngle + P.clamp(diff, -rate * dt, rate * dt));
      }

      // 3. 更新召唤传送阵
      this._updateSummonPortals(world, dt);

      // 4. 更新或释放技能
      if (this.activeSkill) {
        this._updateActiveSkill(world, dt);
      } else {
        this.skillCooldown -= dt;
        if (this.skillCooldown <= 0 && target) {
          this._startNextSkill(world);
        }
      }
    }

    _updatePatrolMovement(world, dt) {
      const P = TT.Physics;
      const wp = this.patrolPoints[this.patrolIdx];
      if (!wp) return;

      const dx = wp.x - this.x;
      const dy = wp.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 20) {
        this.patrolWait -= dt;
        if (this.patrolWait <= 0) {
          this.patrolIdx = (this.patrolIdx + 1) % this.patrolPoints.length;
          this.patrolWait = this.phase === 2 ? 0.35 : 0.7;
        }
        return;
      }

      const desired = Math.atan2(dy, dx);
      const diff = P.angleDiff(this.bodyAngle, desired);
      const turnStep = this.turnSpeed * dt;
      this.bodyAngle = P.normalizeAngle(this.bodyAngle + P.clamp(diff, -turnStep, turnStep));

      if (Math.abs(diff) < 1.15) {
        const spd = this.moveSpeed * (this.phase === 2 ? 1.28 : 1.0);
        this.x += Math.cos(this.bodyAngle) * spd * dt;
        this.y += Math.sin(this.bodyAngle) * spd * dt;
      }
    }

    _startNextSkill(world) {
      const cfg = getCoopCfg();
      const maxMinions = cfg.MAX_MINIONS || 4;
      const canSummon =
        this.getActiveMinionCount(world) + this.summonPortals.length < maxMinions;

      const pool = ['spread', 'laser', 'siege'];
      if (canSummon) pool.push('summon');

      // 避免连续两次释放同一技能
      const filtered = pool.filter((s) => s !== this.lastSkillType);
      const chosen = filtered[Math.floor(Math.random() * filtered.length)] || 'spread';
      this.lastSkillType = chosen;

      const cdScale = (this.diffCfg.skillCooldownScale || 1.0) * (this.phase === 2 ? 0.78 : 1.0);

      if (chosen === 'spread') {
        this.activeSkill = {
          type: 'spread',
          timer: 0,
          chargeTime: 0.45,
          duration: this.phase === 2 ? 1.05 : 0.62,
          volleyCount: 0,
          maxVolleys: this.phase === 2 ? 2 : 1,
          nextVolleyAt: 0.45
        };
        this.skillBanner = { text: '⚠ 多管散射齐射', color: '#ff9f1c', timer: 1.4 };
        this.skillCooldown = 2.4 * cdScale;
      } else if (chosen === 'laser') {
        const lockTime = this.phase === 2 ? 0.92 : 1.05;
        const fireTime = lockTime + 0.42;
        this.activeSkill = {
          type: 'laser',
          timer: 0,
          lockTime: lockTime,
          fireTime: fireTime,
          duration: fireTime + 0.35,
          fired: false,
          aimAngle: this.turretAngle,
          beamEnd: null
        };
        this.skillBanner = { text: '⚠ 蓄力毁灭激光 — 速躲掩体！', color: '#ff2e63', timer: 1.8 };
        this.skillCooldown = 3.0 * cdScale;
      } else if (chosen === 'siege') {
        this.activeSkill = {
          type: 'siege',
          timer: 0,
          fireTime: 0.78,
          duration: 1.05,
          fired: false
        };
        this.skillBanner = { text: '⚠ 蓄力高爆重炮', color: '#ffb800', timer: 1.5 };
        this.skillCooldown = 2.6 * cdScale;
      } else if (chosen === 'summon') {
        const desiredCount = (this.diffCfg.summonCount || 2) + (this.phase === 2 ? 1 : 0);
        const room = Math.max(0, maxMinions - this.getActiveMinionCount(world) - this.summonPortals.length);
        const count = Math.min(desiredCount, room);
        this._openSummonPortals(world, Math.max(1, count));
        this.activeSkill = {
          type: 'summon',
          timer: 0,
          duration: 1.15
        };
        this.skillBanner = { text: '⚠ 召唤护卫小坦克！', color: '#fb7185', timer: 1.7 };
        this.skillCooldown = 3.2 * cdScale;
      }
    }

    _updateActiveSkill(world, dt) {
      const sk = this.activeSkill;
      sk.timer += dt;

      if (sk.type === 'spread') {
        if (sk.volleyCount < sk.maxVolleys && sk.timer >= sk.nextVolleyAt) {
          this._fireSpreadVolley(world, sk.volleyCount);
          sk.volleyCount++;
          sk.nextVolleyAt += 0.42;
        }
      } else if (sk.type === 'laser') {
        if (sk.timer < sk.lockTime && Number.isFinite(this.turretAngle)) {
          sk.aimAngle = this.turretAngle;
        }
        const aimAngle = Number.isFinite(sk.aimAngle) ? sk.aimAngle : this.turretAngle || Math.PI;
        sk.aimAngle = aimAngle;
        const muzzleX = this.x + Math.cos(aimAngle) * (this.barrelLength + 4);
        const muzzleY = this.y + Math.sin(aimAngle) * (this.barrelLength + 4);
        sk.muzzleX = muzzleX;
        sk.muzzleY = muzzleY;
        sk.beamEnd = raycastWallsFirst(muzzleX, muzzleY, aimAngle, 1500, world.maze);

        if (!sk.fired && sk.timer >= sk.fireTime) {
          sk.fired = true;
          this._fireBossLaser(world, sk);
        }
      } else if (sk.type === 'siege') {
        if (!sk.fired && sk.timer >= sk.fireTime) {
          sk.fired = true;
          this._fireSiegeCannon(world);
        }
      }

      if (sk.timer >= sk.duration) {
        this.activeSkill = null;
      }
    }

    _fireSpreadVolley(world, volleyIdx) {
      const baseCount = (this.diffCfg.spreadCount || 5) + (this.phase === 2 ? 2 : 0);
      const totalSpread = Math.min(1.25, 0.72 + (baseCount - 5) * 0.12);
      const offsetShift = volleyIdx % 2 === 1 ? 0.08 : 0;

      for (let i = 0; i < baseCount; i++) {
        const frac = baseCount === 1 ? 0 : i / (baseCount - 1) - 0.5;
        const angle = this.turretAngle + frac * totalSpread + offsetShift;
        const sideOffset = frac * 28;
        const perpX = -Math.sin(this.turretAngle) * sideOffset;
        const perpY = Math.cos(this.turretAngle) * sideOffset;
        const mx = this.x + Math.cos(angle) * (this.radius + 14) + perpX * 0.4;
        const my = this.y + Math.sin(angle) * (this.radius + 14) + perpY * 0.4;

        const speed = this.phase === 2 ? 280 : 252;
        world.projectiles.push({
          id: nextBossProjId++,
          kind: 'boss_spread',
          weaponId: 'boss_spread',
          ownerId: this.id,
          team: 'boss',
          damage: 1,
          x: mx,
          y: my,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          speed: speed,
          angle: angle,
          radius: 5.5,
          color: '#ff4d6d',
          accent: '#ffd166',
          age: 0,
          lifetime: 5.4,
          bounces: 0,
          maxBounces: 2,
          selfArmDelay: 99,
          trail: [{ x: mx, y: my }]
        });
      }

      this.sideRecoil = 8;
      if (world.effects) {
        const fx = this.x + Math.cos(this.turretAngle) * (this.radius + 12);
        const fy = this.y + Math.sin(this.turretAngle) * (this.radius + 12);
        world.effects.spawnMuzzleFlash(fx, fy, this.turretAngle, '#ff4d6d');
        world.effects.addShake(4.5);
      }
      if (TT.Audio) TT.Audio.playShoot('frag');
    }

    _fireBossLaser(world, sk) {
      if (!world || !sk) return;
      const P = TT.Physics;
      const aimAngle = Number.isFinite(sk.aimAngle) ? sk.aimAngle : this.turretAngle || Math.PI;
      const sx = Number.isFinite(sk.muzzleX)
        ? sk.muzzleX
        : this.x + Math.cos(aimAngle) * (this.barrelLength + 4);
      const sy = Number.isFinite(sk.muzzleY)
        ? sk.muzzleY
        : this.y + Math.sin(aimAngle) * (this.barrelLength + 4);
      const beamEnd =
        sk.beamEnd && Number.isFinite(sk.beamEnd.x) && Number.isFinite(sk.beamEnd.y)
          ? sk.beamEnd
          : raycastWallsFirst(sx, sy, aimAngle, 1500, world.maze);
      const ex = beamEnd.x;
      const ey = beamEnd.y;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(ex) || !Number.isFinite(ey)) {
        return;
      }

      if (world.effects) {
        world.effects.beams.push({
          points: [
            { x: sx, y: sy },
            { x: ex, y: ey }
          ],
          color: '#ff2e63',
          life: 0.46,
          maxLife: 0.46,
          widthScale: 2.35
        });
        world.effects.spawnMuzzleFlash(sx, sy, aimAngle, '#ff2e63');
        world.effects.spawnBounceSparks(ex, ey, -Math.cos(aimAngle), -Math.sin(aimAngle), '#ff7096');
        world.effects.addShake(10);
      }
      if (TT.Audio) TT.Audio.playShoot('laser');
      this.recoil = 12;

      // 激光对沿线所有联军坦克造成 2 点重伤
      const hitR = TT.Config.TANK.radius + 8;
      for (let i = 0; i < world.tanks.length; i++) {
        const tk = world.tanks[i];
        if (!tk.alive || tk.team !== 'allies') continue;
        const tHit = P.segmentCircleIntersect(sx, sy, ex, ey, tk.x, tk.y, hitR);
        if (tHit !== null) {
          if (typeof world.damageTank === 'function') {
            world.damageTank(tk, 2, this.id, 'boss_laser');
          } else {
            world.destroyTank(tk, this.id, 'boss_laser');
          }
        }
      }
    }

    _fireSiegeCannon(world) {
      const angle = this.turretAngle;
      const mx = this.x + Math.cos(angle) * (this.barrelLength + 6);
      const my = this.y + Math.sin(angle) * (this.barrelLength + 6);
      const speed = this.phase === 2 ? 255 : 225;

      world.projectiles.push({
        id: nextBossProjId++,
        kind: 'boss_siege',
        weaponId: 'boss_siege',
        ownerId: this.id,
        team: 'boss',
        damage: 2,
        x: mx,
        y: my,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        speed: speed,
        angle: angle,
        radius: 10.5,
        color: '#ff9f1c',
        accent: '#fff3b0',
        age: 0,
        lifetime: 2.5,
        bounces: 0,
        maxBounces: 1,
        selfArmDelay: 99,
        trail: [{ x: mx, y: my }]
      });

      this.recoil = 11;
      if (world.effects) {
        world.effects.spawnMuzzleFlash(mx, my, angle, '#ffb800');
        world.effects.addShake(6.5);
      }
      if (TT.Audio) TT.Audio.playShoot('frag');
    }

    _openSummonPortals(world, count) {
      const maze = world.maze;
      const candidates = [
        { col: 16, row: 5 },
        { col: 16, row: 8 },
        { col: 18, row: 3 },
        { col: 18, row: 10 },
        { col: 20, row: 5 },
        { col: 20, row: 8 }
      ];
      // 洗牌
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }

      let created = 0;
      for (let i = 0; i < candidates.length && created < count; i++) {
        const c = candidates[i];
        if (maze.cells[c.row] && maze.cells[c.row][c.col] && maze.cells[c.row][c.col].blocked) continue;
        const pt = maze.cellToWorld(c.col, c.row);
        if (TT.Physics.dist(pt.x, pt.y, this.x, this.y) < this.radius + 26) continue;
        this.summonPortals.push({
          x: pt.x,
          y: pt.y,
          timer: 0,
          maxTimer: 1.05,
          spawned: false
        });
        created++;
      }
      if (TT.Audio) TT.Audio.playPickup();
    }

    _updateSummonPortals(world, dt) {
      const cfg = getCoopCfg();
      const pal = cfg.MINION_PALETTE || TT.Config.PALETTES[1];

      for (let i = this.summonPortals.length - 1; i >= 0; i--) {
        const portal = this.summonPortals[i];
        portal.timer += dt;
        if (!portal.spawned && portal.timer >= portal.maxTimer) {
          portal.spawned = true;
          const id = 'minion_' + nextMinionSeq++;
          const minion = {
            id: id,
            name: 'DRONE-' + (nextMinionSeq % 100),
            isAI: true,
            isMinion: true,
            isRemote: false,
            team: 'boss',
            palette: pal,
            score: 0,
            hp: 1,
            maxHp: 1,
            invulnTimer: 0.35,
            x: portal.x,
            y: portal.y,
            vx: 0,
            vy: 0,
            angle: Math.PI,
            alive: true,
            weapon: 'normal',
            ammo: Infinity,
            fireCooldown: 0.65,
            recoil: 0,
            trackAccum: 0
          };
          world.tanks.push(minion);
          world.inputSources[id] = new BossMinionAI();
          if (world.effects) {
            world.effects.spawnPickupEffect(portal.x, portal.y, '#fb7185', 'DRONE DEPLOYED');
          }
          this.summonPortals.splice(i, 1);
        }
      }
    }
  }

  // Boss 高爆重炮引爆：炸出 8 枚敌方反弹破片
  function detonateBossSiege(proj, world) {
    if (world.effects) {
      world.effects.spawnFragBurst(proj.x, proj.y, '#ff9f1c');
    }
    if (TT.Audio) TT.Audio.playFragSplit();

    const shards = 8;
    const base = Math.random() * Math.PI * 2;
    for (let i = 0; i < shards; i++) {
      const a = base + (i / shards) * Math.PI * 2;
      const spd = 275;
      world.projectiles.push({
        id: nextBossProjId++,
        kind: 'boss_shard',
        weaponId: 'boss_siege',
        ownerId: proj.ownerId,
        team: 'boss',
        damage: 1,
        x: proj.x + Math.cos(a) * 5,
        y: proj.y + Math.sin(a) * 5,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        speed: spd,
        angle: a,
        radius: 3.6,
        color: '#ffb800',
        accent: '#ffffff',
        age: 0,
        lifetime: 2.0,
        bounces: 0,
        maxBounces: 2,
        selfArmDelay: 99,
        trail: [{ x: proj.x, y: proj.y }]
      });
    }
  }

  // ==================== 2. 合作模式友军 AI（躲弹 + 集火 Boss + 掩护玩家） ====================
  class CoopAllyAI {
    constructor(roleIndex) {
      this.type = 'coop_ally';
      this.roleIndex = roleIndex || 0;
      this.thinkTimer = Math.random() * 0.1;
      this.pathTimer = 0;
      this.path = null;
      this.shotPlan = null;
      this.fireDelay = 0.25 + Math.random() * 0.25;
      this.lastCheckPos = null;
      this.stuckAccum = 0;
      this.unstuckTimer = 0;
      this.unstuckTurnDir = 1;
    }

    sample(tank, world, dt) {
      if (!tank || !tank.alive || !world || !world.maze) {
        return TT.Input.emptyCommand();
      }

      const P = TT.Physics;
      const cmd = { throttle: 0, turn: 0, fire: false };

      this.thinkTimer -= dt;
      this.pathTimer -= dt;
      this.fireDelay = Math.max(0, this.fireDelay - dt);

      // 1. 优先规避 Boss 蓄力激光警戒线与敌方来袭弹幕
      const dodge = this._evaluateHostileThreat(tank, world);
      if (dodge) {
        this._steerTowardVector(tank, dodge.escapeX, dodge.escapeY, cmd, true);
        // 躲避途中如果正对着 Boss 或小坦克，顺手开一炮
        if (this.shotPlan && Math.abs(P.angleDiff(tank.angle, this.shotPlan.angle)) < 0.16 && this.fireDelay <= 0) {
          cmd.fire = true;
          this.fireDelay = 0.26;
        }
        return cmd;
      }

      // 2. 卡墙脱困
      this._updateStuckMonitor(tank, dt);
      if (this.unstuckTimer > 0) {
        this.unstuckTimer -= dt;
        cmd.throttle = -1;
        cmd.turn = this.unstuckTurnDir;
        return cmd;
      }

      // 3. 周期性解算射击与走位路径
      if (this.thinkTimer <= 0) {
        this.thinkTimer = 0.11 + Math.random() * 0.05;
        this.shotPlan = this._findBestTargetShot(tank, world);
      }

      if (this.pathTimer <= 0) {
        this.pathTimer = 0.34 + Math.random() * 0.16;
        this._updateTacticalPath(tank, world);
      }

      // 4. 若已有瞄准目标（优先清除威胁玩家的护卫小坦克，其次集火大 Boss）
      if (this.shotPlan) {
        const diff = P.angleDiff(tank.angle, this.shotPlan.angle);
        const tol = tank.weapon === 'laser' ? 0.055 : 0.11;

        if (Math.abs(diff) <= tol) {
          cmd.turn = 0;
          if (this.fireDelay <= 0 && tank.fireCooldown <= 0) {
            const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
            if (!muzzle.clipped) {
              cmd.fire = true;
              this.fireDelay = tank.weapon === 'gatling' ? 0.08 : 0.25;
            }
          }
          // 边打边保持安全交火距离
          if (this.shotPlan.dist < 175) {
            cmd.throttle = -0.9;
          } else if (this.shotPlan.dist > 390 && tank.weapon !== 'laser') {
            cmd.throttle = 0.85;
          }
        } else {
          cmd.turn = diff > 0 ? 1 : -1;
          if (Math.abs(diff) < 0.75 && this.shotPlan.dist > 250 && tank.weapon !== 'laser') {
            cmd.throttle = 0.65;
          }
        }
        return cmd;
      }

      // 5. 沿 A* 战术路径机动（推进掩体带 / 护航玩家 / 拾取补给箱）
      if (this.path && this.path.length > 0) {
        const wp = this._pickSmoothWaypoint(tank, world);
        if (wp) {
          this._steerTowardVector(tank, wp.x - tank.x, wp.y - tank.y, cmd, false);
        }
      }

      return cmd;
    }

    _evaluateHostileThreat(tank, world) {
      const P = TT.Physics;
      const tankR = TT.Config.TANK.radius;
      let worstUrgency = 0;
      let sumEscX = 0;
      let sumEscY = 0;

      // A. 检查 Boss 正在蓄力的毁灭激光瞄准线
      const boss = world.boss;
      if (boss && boss.alive && boss.activeSkill && boss.activeSkill.type === 'laser' && boss.activeSkill.beamEnd) {
        const sk = boss.activeSkill;
        const ax = sk.muzzleX;
        const ay = sk.muzzleY;
        const bx = sk.beamEnd.x;
        const by = sk.beamEnd.y;
        if (Number.isFinite(ax) && Number.isFinite(ay) && Number.isFinite(bx) && Number.isFinite(by)) {
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.hypot(dx, dy);
          if (len > 10) {
            const t = P.clamp(((tank.x - ax) * dx + (tank.y - ay) * dy) / (len * len), 0, 1);
            const cx = ax + dx * t;
            const cy = ay + dy * t;
            const perp = Math.hypot(tank.x - cx, tank.y - cy);
            if (perp < tankR + 36) {
              const ux = dx / len;
              const uy = dy / len;
              const nx1 = -uy;
              const ny1 = ux;
              const c1 = this._clearanceInDir(tank.x, tank.y, nx1, ny1, world.maze, 65);
              const c2 = this._clearanceInDir(tank.x, tank.y, -nx1, -ny1, world.maze, 65);
              const dir = c1 >= c2 ? 1 : -1;
              return { urgency: 3.0, escapeX: nx1 * dir * 3, escapeY: ny1 * dir * 3 };
            }
          }
        }
      }

      // B. 检查所有敌方弹幕（含一次墙面反弹预判）
      for (let i = 0; i < world.projectiles.length; i++) {
        const p = world.projectiles[i];
        if (p.team !== 'boss') continue;
        const speed = Math.hypot(p.vx, p.vy);
        if (speed < 10) continue;

        const lookDist = Math.min(speed * 1.1, 340);
        const ray = P.castBounceRay(
          p.x,
          p.y,
          Math.atan2(p.vy, p.vx),
          1,
          lookDist,
          world.maze,
          null,
          { stopOnTank: false, rayPad: p.radius }
        );

        let travelled = 0;
        for (let s = 0; s < ray.points.length - 1; s++) {
          const a = ray.points[s];
          const b = ray.points[s + 1];
          const segDx = b.x - a.x;
          const segDy = b.y - a.y;
          const segLen = Math.hypot(segDx, segDy);
          if (segLen < 1) continue;

          const t = P.clamp(((tank.x - a.x) * segDx + (tank.y - a.y) * segDy) / (segLen * segLen), 0, 1);
          const cx = a.x + segDx * t;
          const cy = a.y + segDy * t;
          const perpDist = Math.hypot(tank.x - cx, tank.y - cy);
          const dangerR = tankR + p.radius + 18;

          if (perpDist < dangerR) {
            const timeToImpact = (travelled + segLen * t) / speed;
            if (timeToImpact < 1.0) {
              const urgency = (1 - timeToImpact) * (1 - perpDist / dangerR) * 1.8;
              if (urgency > worstUrgency) worstUrgency = urgency;

              const ux = segDx / segLen;
              const uy = segDy / segLen;
              const nx1 = -uy;
              const ny1 = ux;
              const open1 = this._clearanceInDir(tank.x, tank.y, nx1, ny1, world.maze, 52);
              const open2 = this._clearanceInDir(tank.x, tank.y, -nx1, -ny1, world.maze, 52);
              const sideDot = (tank.x - cx) * nx1 + (tank.y - cy) * ny1;
              const pick1 = open1 + (sideDot >= 0 ? 18 : 0) >= open2 + (sideDot < 0 ? 18 : 0);
              sumEscX += (pick1 ? nx1 : -nx1) * urgency;
              sumEscY += (pick1 ? ny1 : -ny1) * urgency;
            }
          }
          travelled += segLen;
        }
      }

      if (worstUrgency <= 0.16) return null;
      return { urgency: worstUrgency, escapeX: sumEscX, escapeY: sumEscY };
    }

    _findBestTargetShot(tank, world) {
      const P = TT.Physics;
      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      const boss = world.boss;
      const humans = world.tanks.filter(function (t) {
        return t.alive && !t.isAI && t.team === 'allies';
      });
      const minions = world.tanks.filter(function (t) {
        return t.alive && t.team === 'boss';
      });

      // 1. 优先掩护玩家：清理靠近玩家或自身的敌方护卫小坦克
      let bestMinionShot = null;
      let bestMinionScore = Infinity;
      for (let i = 0; i < minions.length; i++) {
        const m = minions[i];
        const dSelf = P.dist(muzzle.x, muzzle.y, m.x, m.y);
        let dPlayer = 9999;
        for (let h = 0; h < humans.length; h++) {
          const dp = P.dist(humans[h].x, humans[h].y, m.x, m.y);
          if (dp < dPlayer) dPlayer = dp;
        }
        const urgent = dSelf < 270 || dPlayer < 260;
        if (urgent && P.hasLineOfSight(muzzle.x, muzzle.y, m.x, m.y, world.maze, 4)) {
          const score = Math.min(dSelf, dPlayer);
          if (score < bestMinionScore) {
            bestMinionScore = score;
            bestMinionShot = {
              angle: Math.atan2(m.y - muzzle.y, m.x - muzzle.x),
              dist: dSelf,
              isBoss: false
            };
          }
        }
      }
      if (bestMinionShot) return bestMinionShot;

      // 2. 集火大 Boss（追踪导弹可直接发射，其余武器优先直视，其次墙壁 1 次反弹）
      if (boss && boss.alive) {
        const dBoss = P.dist(muzzle.x, muzzle.y, boss.x, boss.y);

        if (tank.weapon === 'missile') {
          const path = world.maze.findPathWorld(tank.x, tank.y, boss.x, boss.y);
          if (path && path.length > 1) {
            const aim = Math.atan2(path[1].y - tank.y, path[1].x - tank.x);
            if (this._clearanceInDir(tank.x, tank.y, Math.cos(aim), Math.sin(aim), world.maze, 54) > 30) {
              return { angle: aim, dist: dBoss, isBoss: true };
            }
          }
        }

        // 直视大 Boss（含轻微提前量）
        const projSpd = (TT.Config.WEAPONS[tank.weapon] && TT.Config.WEAPONS[tank.weapon].speed) || 315;
        const leadT = tank.weapon === 'laser' ? 0 : P.clamp(dBoss / projSpd, 0, 0.35);
        const px = boss.x + (boss.vx || 0) * leadT;
        const py = boss.y + (boss.vy || 0) * leadT;
        if (P.hasLineOfSight(muzzle.x, muzzle.y, px, py, world.maze, 4)) {
          const jitter = (Math.random() - 0.5) * 0.055;
          return {
            angle: P.normalizeAngle(Math.atan2(py - muzzle.y, px - muzzle.x) + jitter),
            dist: dBoss,
            isBoss: true
          };
        }

        // 墙壁一次反弹打击 Boss
        if (dBoss < 760) {
          const samples = 24;
          const bossTargetArr = [{ id: 'boss', alive: true, x: boss.x, y: boss.y }];
          let bestBounce = null;
          let bestTurn = Infinity;
          for (let i = 0; i < samples; i++) {
            const testA = P.normalizeAngle((i / samples) * Math.PI * 2);
            const ray = P.castBounceRay(muzzle.x, muzzle.y, testA, 1, 780, world.maze, bossTargetArr, {
              tankRadius: boss.radius * 0.92,
              stopOnTank: true,
              rayPad: 3.5
            });
            if (ray.hitTank && ray.hitAtBounce >= 1) {
              const turnCost = Math.abs(P.angleDiff(tank.angle, testA));
              if (turnCost < bestTurn) {
                bestTurn = turnCost;
                bestBounce = { angle: testA, dist: dBoss, isBoss: true };
              }
            }
          }
          if (bestBounce) return bestBounce;
        }
      }

      // 3. 兜底攻击任意直视范围内的小坦克
      for (let i = 0; i < minions.length; i++) {
        const m = minions[i];
        if (P.hasLineOfSight(muzzle.x, muzzle.y, m.x, m.y, world.maze, 4)) {
          return {
            angle: Math.atan2(m.y - muzzle.y, m.x - muzzle.x),
            dist: P.dist(muzzle.x, muzzle.y, m.x, m.y),
            isBoss: false
          };
        }
      }

      return null;
    }

    _updateTacticalPath(tank, world) {
      const maze = world.maze;
      const P = TT.Physics;

      // 1. 若手持普通弹且附近有武器补给箱，顺路拾取增强输出
      if (tank.weapon === 'normal' && world.pickups.length > 0) {
        let bestPk = null;
        let bestLen = Infinity;
        for (let i = 0; i < world.pickups.length; i++) {
          const pk = world.pickups[i];
          const path = maze.findPathWorld(tank.x, tank.y, pk.x, pk.y);
          if (path && path.length < bestLen && path.length <= 6) {
            bestLen = path.length;
            bestPk = pk;
          }
        }
        if (bestPk) {
          this.path = maze.findPathWorld(tank.x, tank.y, bestPk.x, bestPk.y);
          return;
        }
      }

      // 2. 掩护玩家：若有小坦克逼近玩家，优先奔赴拦截
      const humans = world.tanks.filter(function (t) {
        return t.alive && !t.isAI && t.team === 'allies';
      });
      const minions = world.tanks.filter(function (t) {
        return t.alive && t.team === 'boss';
      });
      if (humans.length > 0 && minions.length > 0) {
        for (let i = 0; i < minions.length; i++) {
          const m = minions[i];
          for (let h = 0; h < humans.length; h++) {
            if (P.dist(m.x, m.y, humans[h].x, humans[h].y) < 300) {
              const p = maze.findPathWorld(tank.x, tank.y, m.x, m.y);
              if (p) {
                this.path = p;
                return;
              }
            }
          }
        }
      }

      // 3. 分散侧翼阵位推进（结合玩家位置与 Boss 坐标，三路包抄掩护）
      const boss = world.boss;
      if (boss && boss.alive) {
        const anchorPlayer = humans[this.roleIndex % Math.max(1, humans.length)] || humans[0];
        const laneOffsets = [-210, 0, 210];
        const laneY = laneOffsets[this.roleIndex % laneOffsets.length];

        let targetX = boss.x - 320;
        let targetY = boss.y + laneY;
        if (anchorPlayer) {
          // 保持在玩家与 Boss 之间的侧翼掩护位，不丢下玩家太远
          targetX = P.clamp(anchorPlayer.x + 210, maze.pad + 120, boss.x - 240);
          targetY = P.clamp(anchorPlayer.y * 0.45 + (boss.y + laneY) * 0.55, maze.pad + 100, maze.height - maze.pad - 100);
        }

        const cell = maze.worldToCell(targetX, targetY);
        if (maze.cells[cell.row] && maze.cells[cell.row][cell.col] && !maze.cells[cell.row][cell.col].blocked) {
          const pt = maze.cellToWorld(cell.col, cell.row);
          const p = maze.findPathWorld(tank.x, tank.y, pt.x, pt.y);
          if (p) {
            this.path = p;
            return;
          }
        }
        this.path = maze.findPathWorld(tank.x, tank.y, boss.x, boss.y);
      }
    }

    _pickSmoothWaypoint(tank, world) {
      const P = TT.Physics;
      const path = this.path;
      if (!path || path.length === 0) return null;
      while (path.length > 1 && P.dist(tank.x, tank.y, path[0].x, path[0].y) < world.maze.cellSize * 0.38) {
        path.shift();
      }
      const margin = TT.Config.TANK.radius * 0.92;
      for (let i = Math.min(path.length - 1, 4); i >= 1; i--) {
        if (P.hasLineOfSight(tank.x, tank.y, path[i].x, path[i].y, world.maze, margin)) {
          return path[i];
        }
      }
      return path[Math.min(1, path.length - 1)] || path[0];
    }

    _clearanceInDir(x, y, dx, dy, maze, maxDist) {
      const P = TT.Physics;
      let best = maxDist;
      const pad = TT.Config.TANK.radius * 0.9;
      for (let i = 0; i < maze.walls.length; i++) {
        const w = maze.walls[i];
        const hit = P.raycastAABB(x, y, dx, dy, maxDist, w.x - pad, w.y - pad, w.x + w.w + pad, w.y + w.h + pad);
        if (hit && hit.t < best) best = hit.t;
      }
      return best;
    }

    _steerTowardVector(tank, vx, vy, cmd, allowReverse) {
      const P = TT.Physics;
      const desired = Math.atan2(vy, vx);
      const diff = P.angleDiff(tank.angle, desired);

      if (allowReverse && Math.abs(diff) > Math.PI * 0.62) {
        const revDiff = P.angleDiff(tank.angle + Math.PI, desired);
        cmd.turn = Math.abs(revDiff) > 0.12 ? (revDiff > 0 ? 1 : -1) : 0;
        cmd.throttle = -1;
        return;
      }

      cmd.turn = Math.abs(diff) > 0.12 ? (diff > 0 ? 1 : -1) : 0;
      if (Math.abs(diff) < 0.95) cmd.throttle = 1;
      else if (Math.abs(diff) > 2.35 && allowReverse) cmd.throttle = -1;
    }

    _updateStuckMonitor(tank, dt) {
      if (!this.lastCheckPos) {
        this.lastCheckPos = { x: tank.x, y: tank.y };
        return;
      }
      this.stuckAccum += dt;
      if (this.stuckAccum >= 0.45) {
        const moved = TT.Physics.dist(tank.x, tank.y, this.lastCheckPos.x, this.lastCheckPos.y);
        if (moved < 9 && !this.shotPlan) {
          this.unstuckTimer = 0.36;
          this.unstuckTurnDir = Math.random() < 0.5 ? 1 : -1;
          this.pathTimer = 0;
        }
        this.lastCheckPos.x = tank.x;
        this.lastCheckPos.y = tank.y;
        this.stuckAccum = 0;
      }
    }
  }

  // ==================== 3. Boss 召唤护卫小坦克 AI ====================
  class BossMinionAI {
    constructor() {
      this.type = 'boss_minion';
      this.pathTimer = 0;
      this.path = null;
      this.fireDelay = 0.55;
      this.lastCheckPos = null;
      this.stuckAccum = 0;
      this.unstuckTimer = 0;
      this.unstuckTurnDir = 1;
    }

    sample(tank, world, dt) {
      if (!tank || !tank.alive || !world || !world.maze) return TT.Input.emptyCommand();
      const P = TT.Physics;
      const cmd = { throttle: 0, turn: 0, fire: false };

      this.pathTimer -= dt;
      this.fireDelay = Math.max(0, this.fireDelay - dt);

      // 寻找最近存活联军坦克
      let target = null;
      let bestDist = Infinity;
      for (let i = 0; i < world.tanks.length; i++) {
        const a = world.tanks[i];
        if (!a.alive || a.team !== 'allies') continue;
        const d = P.dist(tank.x, tank.y, a.x, a.y);
        if (d < bestDist) {
          bestDist = d;
          target = a;
        }
      }
      if (!target) return cmd;

      // 脱困检测
      if (!this.lastCheckPos) {
        this.lastCheckPos = { x: tank.x, y: tank.y };
      } else {
        this.stuckAccum += dt;
        if (this.stuckAccum >= 0.5) {
          if (P.dist(tank.x, tank.y, this.lastCheckPos.x, this.lastCheckPos.y) < 10) {
            this.unstuckTimer = 0.32;
            this.unstuckTurnDir = Math.random() < 0.5 ? 1 : -1;
          }
          this.lastCheckPos.x = tank.x;
          this.lastCheckPos.y = tank.y;
          this.stuckAccum = 0;
        }
      }
      if (this.unstuckTimer > 0) {
        this.unstuckTimer -= dt;
        cmd.throttle = -1;
        cmd.turn = this.unstuckTurnDir;
        return cmd;
      }

      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      if (bestDist < 420 && P.hasLineOfSight(muzzle.x, muzzle.y, target.x, target.y, world.maze, 4)) {
        const aim = Math.atan2(target.y - muzzle.y, target.x - muzzle.x);
        const diff = P.angleDiff(tank.angle, aim);
        cmd.turn = Math.abs(diff) > 0.1 ? (diff > 0 ? 1 : -1) : 0;
        if (Math.abs(diff) < 0.14 && this.fireDelay <= 0 && tank.fireCooldown <= 0 && !muzzle.clipped) {
          cmd.fire = true;
          this.fireDelay = 1.05 + Math.random() * 0.4;
        }
        cmd.throttle = bestDist > 160 ? 0.72 : -0.45;
        return cmd;
      }

      if (this.pathTimer <= 0) {
        this.pathTimer = 0.45;
        this.path = world.maze.findPathWorld(tank.x, tank.y, target.x, target.y);
      }

      if (this.path && this.path.length > 0) {
        while (this.path.length > 1 && P.dist(tank.x, tank.y, this.path[0].x, this.path[0].y) < 34) {
          this.path.shift();
        }
        const wp = this.path[Math.min(1, this.path.length - 1)] || this.path[0];
        const desired = Math.atan2(wp.y - tank.y, wp.x - tank.x);
        const diff = P.angleDiff(tank.angle, desired);
        cmd.turn = Math.abs(diff) > 0.12 ? (diff > 0 ? 1 : -1) : 0;
        if (Math.abs(diff) < 0.95) cmd.throttle = 0.88;
      }

      return cmd;
    }
  }

  // ==================== 4. 合作模式每帧协调更新与伤害接口 ====================
  function getWeaponBossDamage(weaponId) {
    const dmgMap = (getCoopCfg().DAMAGE) || {};
    return dmgMap[weaponId] || 18;
  }

  function updateWorld(world, dt) {
    if (!world || world.mode !== 'coopBoss') return;

    if (world.boss) {
      world.boss.update(world, dt);
    }

    // 检查人类玩家是否全部阵亡（全部阵亡则判定挑战失败并弹出结算）
    if (!world.coopResult) {
      let aliveHumans = 0;
      for (let i = 0; i < world.tanks.length; i++) {
        const t = world.tanks[i];
        if (t.alive && !t.isAI && t.team === 'allies') aliveHumans++;
      }
      if (aliveHumans === 0) {
        world.coopResult = 'defeat';
        world.coopEndTimer = 1.35;
      }
    }

    // 胜负结算延时触发（让 Boss 连环爆炸播完）
    if (world.coopResult && !world.roundResolved) {
      world.coopEndTimer -= dt;
      if (world.coopEndTimer <= 0) {
        world.roundResolved = true;
        if (world.onCoopEnded) {
          world.onCoopEnded(world.coopResult, {
            elapsed: world.elapsed,
            bossHp: world.boss ? world.boss.hp : 0,
            bossMaxHp: world.boss ? world.boss.maxHp : 1,
            difficulty: world.coopDifficulty,
            stats: world.coopStats
          });
        }
      }
    }
  }

  TT.BossCoop = {
    BossTank: BossTank,
    CoopAllyAI: CoopAllyAI,
    BossMinionAI: BossMinionAI,
    createBoss: function (world, difficulty) {
      return new BossTank(world, difficulty);
    },
    createAllyAI: function (roleIndex) {
      return new CoopAllyAI(roleIndex);
    },
    createMinionAI: function () {
      return new BossMinionAI();
    },
    detonateBossSiege: detonateBossSiege,
    getWeaponBossDamage: getWeaponBossDamage,
    updateWorld: updateWorld
  };
})(window);
