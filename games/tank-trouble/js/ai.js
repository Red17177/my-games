(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  class AIInputSource {
    constructor(difficulty) {
      this.type = 'ai';
      this.difficulty = difficulty || 'tactical';
      this.profile = TT.Config.AI_PROFILES[this.difficulty] || TT.Config.AI_PROFILES.tactical;

      this.thinkTimer = this.profile.godMode ? 0 : Math.random() * 0.1;
      this.path = null;
      this.pathTimer = 0;
      this.targetId = null;

      // 射击决策缓存
      this.shotPlan = null; // { angle, urgent, isBounce, dist }
      this.fireDelay = this.profile.godMode ? 0.05 : 0.25 + Math.random() * 0.3;

      // 防卡墙脱困状态
      this.lastCheckPos = null;
      this.stuckAccum = 0;
      this.unstuckTimer = 0;
      this.unstuckTurnDir = 1;

      // 巡逻漫游点
      this.roamPoint = null;
      this.roamTimer = 0;
    }

    sample(tank, world, dt) {
      if (!tank || !tank.alive || !world || !world.maze) {
        return TT.Input.emptyCommand();
      }

      if (this.profile.godMode) {
        return this._sampleGodMode(tank, world, dt);
      }

      const P = TT.Physics;
      const cmd = { throttle: 0, turn: 0, fire: false };

      this.thinkTimer -= dt;
      this.pathTimer -= dt;
      this.fireDelay = Math.max(0, this.fireDelay - dt);

      // 1. 优先评估来袭子弹威胁并执行规避
      if (this.profile.advancedDodge) {
        const simDodge = this._evaluateSimulatedDodge(tank, world, 2, 1.25);
        if (simDodge) {
          cmd.throttle = simDodge.throttle;
          cmd.turn = simDodge.turn;
          const quickShot = this._findQuickDirectShot(tank, world);
          if (
            quickShot &&
            Math.abs(P.angleDiff(tank.angle, quickShot.angle)) < 0.11 &&
            this.fireDelay <= 0 &&
            tank.fireCooldown <= 0 &&
            this._isShotSafe(tank, tank.angle, world)
          ) {
            cmd.fire = true;
            this.fireDelay = 0.16 * this.profile.fireCooldownScale;
          }
          return cmd;
        }
      } else {
        const dodge = this._evaluateBulletThreat(tank, world);
        if (dodge && dodge.urgency > (1 - this.profile.dodgeSkill) * 0.55) {
          this._steerTowardVector(tank, dodge.escapeX, dodge.escapeY, cmd, true);
          const quickShot = this._findQuickDirectShot(tank, world);
          if (
            quickShot &&
            Math.abs(P.angleDiff(tank.angle, quickShot.angle)) < 0.14 &&
            this.fireDelay <= 0 &&
            this._isShotSafe(tank, tank.angle, world)
          ) {
            cmd.fire = true;
            this.fireDelay = 0.22 * this.profile.fireCooldownScale;
          }
          return cmd;
        }
      }

      // 2. 卡墙脱困监测与处理
      this._updateStuckMonitor(tank, dt);
      if (this.unstuckTimer > 0) {
        this.unstuckTimer -= dt;
        cmd.throttle = -1;
        cmd.turn = this.unstuckTurnDir;
        return cmd;
      }

      // 3. 周期性战术思考（寻路目标 + 直视/反弹射击解算）
      if (this.thinkTimer <= 0) {
        this.thinkTimer = this.profile.thinkInterval * (0.85 + Math.random() * 0.3);
        this.shotPlan = this._findBestShot(tank, world);
      }

      if (this.pathTimer <= 0) {
        this.pathTimer = this.profile.advancedDodge ? 0.16 : 0.32 + Math.random() * 0.16;
        this._updateGoalAndPath(tank, world);
      }

      // 4. 若发现高把握射击方案（直视或墙壁反弹），转向瞄准并开火
      if (this.shotPlan) {
        const aimAngle = this.shotPlan.angle;
        const diff = P.angleDiff(tank.angle, aimAngle);
        const tol = tank.weapon === 'laser' ? 0.04 : 0.08 + this.profile.aimJitter * 0.5;

        if (Math.abs(diff) <= tol) {
          cmd.turn = 0;
          if (this.fireDelay <= 0 && tank.fireCooldown <= 0) {
            if (this._isShotSafe(tank, tank.angle, world)) {
              cmd.fire = true;
              const baseCd = tank.weapon === 'gatling' ? 0.075 : 0.26;
              this.fireDelay = baseCd * this.profile.fireCooldownScale;
            }
          }
          if (this.shotPlan.dist < 95 && !this.shotPlan.isBounce) {
            cmd.throttle = -1;
          } else if (tank.weapon !== 'laser' && this.shotPlan.dist > 170) {
            cmd.throttle = 1;
          }
        } else {
          cmd.turn = diff > 0 ? 1 : -1;
          if (Math.abs(diff) < 0.7 && this.shotPlan.dist > 150 && tank.weapon !== 'laser') {
            cmd.throttle = 0.6;
          }
        }
        return cmd;
      }

      // 5. 沿 A* 迷宫路径机动（寻找敌人或抢夺道具箱）
      if (this.path && this.path.length > 0) {
        const waypoint = this._pickSmoothWaypoint(tank, world);
        if (waypoint) {
          this._steerTowardPoint(tank, waypoint.x, waypoint.y, cmd);
        }
      }

      return cmd;
    }

    // ==================== 0. 终极不可战胜模式（GPT Lv.6） ====================
    _sampleGodMode(tank, world, dt) {
      const P = TT.Physics;
      const cmd = { throttle: 0, turn: 0, fire: false };
      this.fireDelay = Math.max(0, this.fireDelay - dt);
      this.pathTimer -= dt;

      // 1. 最高优先级：多跳弹道前瞻模拟闪避（4 次反弹 / 1.5s 预判 + 7 动作前瞻推演）
      const simDodge = this._evaluateSimulatedDodge(tank, world, 4, 1.5);
      if (simDodge) {
        cmd.throttle = simDodge.throttle;
        cmd.turn = simDodge.turn;

        // 闪避同时如果炮口正好对准敌方（直视或反弹必杀），顺手反杀！
        const oppShot = this._findGodShot(tank, world);
        if (
          oppShot &&
          Math.abs(P.angleDiff(tank.angle, oppShot.angle)) < 0.085 &&
          this.fireDelay <= 0 &&
          tank.fireCooldown <= 0 &&
          this._isShotSafe(tank, tank.angle, world, true)
        ) {
          cmd.fire = true;
          this.fireDelay = tank.weapon === 'gatling' ? 0.04 : 0.12;
        }
        return cmd;
      }

      // 2. 极速防卡墙监测
      this._updateStuckMonitor(tank, dt);
      if (this.unstuckTimer > 0) {
        this.unstuckTimer -= dt;
        cmd.throttle = -1;
        cmd.turn = this.unstuckTurnDir;
        return cmd;
      }

      // 3. 每帧 60Hz 实时精准解算：直视提前量 + 1/2/3 次反弹狙击 + 精细二分微调
      const shot = this._findGodShot(tank, world);
      if (shot) {
        const diff = P.angleDiff(tank.angle, shot.angle);
        const tol = tank.weapon === 'laser' ? 0.025 : (shot.isBounce ? 0.038 : 0.055);
        const turnStep = TT.Config.TANK.turnSpeed * (this.profile.turnSpeedMult || 1.6) * dt;

        if (Math.abs(diff) <= tol) {
          // 精确锁角：不抖动过冲
          cmd.turn = Math.abs(diff) > 0.004 ? P.clamp(diff / Math.max(0.001, turnStep), -1, 1) : 0;
          if (this.fireDelay <= 0 && tank.fireCooldown <= 0 && this._isShotSafe(tank, tank.angle, world, true)) {
            cmd.fire = true;
            this.fireDelay = tank.weapon === 'gatling' ? 0.045 : 0.13;
          }
          // 保持压迫性安全身位：太近立刻后撤拉扯，避免贴脸同归于尽
          if (shot.dist < 130 && !shot.isBounce) {
            cmd.throttle = -1;
          } else if (shot.dist > 230 && tank.weapon !== 'laser') {
            cmd.throttle = 0.85;
          }
        } else {
          cmd.turn = diff > 0 ? 1 : -1;
          // 转向期间保持风筝拉扯，不原地挨打
          if (shot.dist < 130 && !shot.isBounce) {
            cmd.throttle = -0.9;
          } else if (Math.abs(diff) < 0.75 && shot.dist > 190 && tank.weapon !== 'laser') {
            cmd.throttle = 0.75;
          }
        }
        return cmd;
      }

      // 4. 高频 A* 压制推进与武器箱控制
      if (this.pathTimer <= 0) {
        this.pathTimer = 0.12;
        this._updateGoalAndPath(tank, world);
      }

      if (this.path && this.path.length > 0) {
        const waypoint = this._pickSmoothWaypoint(tank, world);
        if (waypoint) {
          this._steerTowardPoint(tank, waypoint.x, waypoint.y, cmd);
        }
      }

      return cmd;
    }

    // ==================== 1. 前瞻模拟闪避（Claude / GPT 专用） ====================
    _evaluateSimulatedDodge(tank, world, maxBounces, lookTime) {
      if (!world.projectiles || world.projectiles.length === 0) return null;
      const P = TT.Physics;
      const tankR = TT.Config.TANK.radius;

      // 收集所有构成威胁的弹道折线
      const threatRays = [];
      let anyThreat = false;

      for (let i = 0; i < world.projectiles.length; i++) {
        const p = world.projectiles[i];
        if (p.ownerId === tank.id && p.bounces === 0 && p.age < p.selfArmDelay) continue;
        const speed = Math.hypot(p.vx, p.vy);
        if (speed < 10) continue;

        const lookDist = Math.min(speed * lookTime, 560);
        const ray = P.castBounceRay(
          p.x,
          p.y,
          Math.atan2(p.vy, p.vx),
          maxBounces,
          lookDist,
          world.maze,
          null,
          { stopOnTank: false, rayPad: p.radius }
        );

        const segs = [];
        let travelled = 0;
        let hitsNear = false;
        const dangerR = tankR + p.radius + (this.profile.godMode ? 24 : 18);

        for (let s = 0; s < ray.points.length - 1; s++) {
          const a = ray.points[s];
          const b = ray.points[s + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy);
          if (len < 1) continue;

          const t = P.clamp(((tank.x - a.x) * dx + (tank.y - a.y) * dy) / (len * len), 0, 1);
          const cx = a.x + dx * t;
          const cy = a.y + dy * t;
          const perp = Math.hypot(tank.x - cx, tank.y - cy);
          const tti = (travelled + len * t) / speed;

          segs.push({ ax: a.x, ay: a.y, dx: dx, dy: dy, len: len, travelled: travelled });
          if (perp < dangerR && tti < lookTime) {
            hitsNear = true;
            anyThreat = true;
          }
          travelled += len;
        }

        if (hitsNear || segs.length > 0) {
          threatRays.push({ segs: segs, speed: speed, radius: p.radius });
        }
      }

      if (!anyThreat) return null;

      // 对 7 组候选机动指令做 0.20s 物理前瞻推演，选最安全且开阔的逃逸动作
      const cfg = TT.Config.TANK;
      const fwdSpd = cfg.forwardSpeed * (this.profile.forwardSpeedMult || 1);
      const revSpd = cfg.backwardSpeed * (this.profile.backwardSpeedMult || 1);
      const trnSpd = cfg.turnSpeed * (this.profile.turnSpeedMult || 1);
      const candidates = [
        { throttle: 1, turn: 0 },
        { throttle: -1, turn: 0 },
        { throttle: 1, turn: 1 },
        { throttle: 1, turn: -1 },
        { throttle: -1, turn: 1 },
        { throttle: -1, turn: -1 },
        { throttle: 0, turn: 1 }
      ];

      let bestCand = null;
      let bestScore = -Infinity;
      const simSteps = 4;
      const stepDt = 0.055;

      for (let c = 0; c < candidates.length; c++) {
        const cand = candidates[c];
        const sim = { x: tank.x, y: tank.y, angle: tank.angle };
        let minClearance = Infinity;

        for (let st = 1; st <= simSteps; st++) {
          sim.angle = P.normalizeAngle(sim.angle + cand.turn * trnSpd * stepDt);
          const spd = cand.throttle >= 0 ? cand.throttle * fwdSpd : cand.throttle * revSpd;
          sim.x += Math.cos(sim.angle) * spd * stepDt;
          sim.y += Math.sin(sim.angle) * spd * stepDt;
          P.resolveCircleWalls(sim, tankR, world.maze.walls);

          const simTime = st * stepDt;
          for (let rIdx = 0; rIdx < threatRays.length; rIdx++) {
            const tr = threatRays[rIdx];
            for (let s = 0; s < tr.segs.length; s++) {
              const seg = tr.segs[s];
              const t = P.clamp(
                ((sim.x - seg.ax) * seg.dx + (sim.y - seg.ay) * seg.dy) / (seg.len * seg.len),
                0,
                1
              );
              const px = seg.ax + seg.dx * t;
              const py = seg.ay + seg.dy * t;
              const perp = Math.hypot(sim.x - px, sim.y - py) - (tankR + tr.radius);
              const hitTime = (seg.travelled + seg.len * t) / tr.speed;
              const timeGap = Math.abs(hitTime - simTime);
              const effectiveClear = perp + timeGap * 42;
              if (effectiveClear < minClearance) {
                minClearance = effectiveClear;
              }
            }
          }
        }

        // 额外奖励移动距离，防止原地卡死在墙角
        const moved = P.dist(tank.x, tank.y, sim.x, sim.y);
        const score = minClearance * 3.2 + moved * 0.45;
        if (score > bestScore) {
          bestScore = score;
          bestCand = cand;
        }
      }

      return bestCand;
    }

    // ==================== 1B. 常规躲避来袭子弹 ====================
    _evaluateBulletThreat(tank, world) {
      const P = TT.Physics;
      const tankR = TT.Config.TANK.radius;
      let worstUrgency = 0;
      let sumEscX = 0;
      let sumEscY = 0;

      for (let i = 0; i < world.projectiles.length; i++) {
        const p = world.projectiles[i];
        if (p.ownerId === tank.id && p.bounces === 0 && p.age < p.selfArmDelay) continue;

        const speed = Math.hypot(p.vx, p.vy);
        if (speed < 10) continue;

        const lookDist = Math.min(speed * 1.05, 340);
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

          const t = P.clamp(
            ((tank.x - a.x) * segDx + (tank.y - a.y) * segDy) / (segLen * segLen),
            0,
            1
          );
          const closestX = a.x + segDx * t;
          const closestY = a.y + segDy * t;
          const perpDist = Math.hypot(tank.x - closestX, tank.y - closestY);
          const dangerRadius = tankR + p.radius + 16;

          if (perpDist < dangerRadius) {
            const distAlong = travelled + segLen * t;
            const timeToImpact = distAlong / speed;
            if (timeToImpact < 0.95) {
              const urgency = (1 - timeToImpact / 0.95) * (1 - perpDist / dangerRadius) * 1.6;
              if (urgency > worstUrgency) worstUrgency = urgency;

              const ux = segDx / segLen;
              const uy = segDy / segLen;
              const nx1 = -uy;
              const ny1 = ux;
              const nx2 = uy;
              const ny2 = -ux;

              const side1Open = this._clearanceInDir(tank.x, tank.y, nx1, ny1, world.maze, 48);
              const side2Open = this._clearanceInDir(tank.x, tank.y, nx2, ny2, world.maze, 48);

              const sideDot = (tank.x - closestX) * nx1 + (tank.y - closestY) * ny1;
              const score1 = side1Open + (sideDot >= 0 ? 18 : 0);
              const score2 = side2Open + (sideDot < 0 ? 18 : 0);

              if (score1 >= score2) {
                sumEscX += nx1 * urgency;
                sumEscY += ny1 * urgency;
              } else {
                sumEscX += nx2 * urgency;
                sumEscY += ny2 * urgency;
              }
            }
          }
          travelled += segLen;
        }
      }

      if (worstUrgency <= 0.15) return null;
      return {
        urgency: worstUrgency,
        escapeX: sumEscX,
        escapeY: sumEscY
      };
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

    // ==================== 2. GPT 终极全向弹道狙击解算 ====================
    _findGodShot(tank, world) {
      const P = TT.Physics;
      const enemies = world.tanks.filter(function (t) {
        return t.alive && t.id !== tank.id;
      });
      if (enemies.length === 0) return null;

      // 追踪导弹：沿最短迷宫开阔口直接发射
      if (tank.weapon === 'missile') {
        const nearest = this._getNearestEnemy(tank, enemies);
        const path = world.maze.findPathWorld(tank.x, tank.y, nearest.x, nearest.y);
        if (path && path.length > 1) {
          const wp = path[1];
          const aim = Math.atan2(wp.y - tank.y, wp.x - tank.x);
          const clear = this._clearanceInDir(tank.x, tank.y, Math.cos(aim), Math.sin(aim), world.maze, 58);
          if (clear > 30) {
            return { angle: aim, isBounce: false, dist: P.dist(tank.x, tank.y, nearest.x, nearest.y) };
          }
        }
      }

      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      const projSpeed = (TT.Config.WEAPONS[tank.weapon] && TT.Config.WEAPONS[tank.weapon].speed) || 315;

      // A. 迭代精确提前量直视狙击（零抖动）
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        let predX = e.x;
        let predY = e.y;
        if (tank.weapon !== 'laser') {
          for (let it = 0; it < 2; it++) {
            const d = P.dist(muzzle.x, muzzle.y, predX, predY);
            const leadT = P.clamp(d / projSpeed, 0, 0.55);
            predX = e.x + (e.vx || 0) * leadT;
            predY = e.y + (e.vy || 0) * leadT;
          }
        }
        const canPred = P.hasLineOfSight(muzzle.x, muzzle.y, predX, predY, world.maze, 4);
        const tx = canPred ? predX : e.x;
        const ty = canPred ? predY : e.y;
        if (P.hasLineOfSight(muzzle.x, muzzle.y, tx, ty, world.maze, 4)) {
          return {
            angle: Math.atan2(ty - muzzle.y, tx - muzzle.x),
            isBounce: false,
            dist: P.dist(muzzle.x, muzzle.y, tx, ty)
          };
        }
      }

      // B. 72 方向粗扫 + 精细角度锁定：1~3 次墙壁折射狙击（含动态提前量虚拟靶）
      const maxBounces = tank.weapon === 'laser' ? 4 : 3;
      const maxRange = tank.weapon === 'laser' ? 1350 : 980;
      const samples = 72;

      const predTanks = world.tanks.map(function (t) {
        if (!t.alive || t.id === tank.id) return t;
        const estDist = P.dist(tank.x, tank.y, t.x, t.y);
        const leadT = tank.weapon === 'laser' ? 0 : P.clamp((estDist * 1.15) / projSpeed, 0, 0.55);
        const px = t.x + (t.vx || 0) * leadT * 0.65;
        const py = t.y + (t.vy || 0) * leadT * 0.65;
        const validLead = P.hasLineOfSight(t.x, t.y, px, py, world.maze, TT.Config.TANK.radius * 0.7);
        return {
          id: t.id,
          alive: true,
          x: validLead ? px : t.x,
          y: validLead ? py : t.y
        };
      });

      let bestBounce = null;
      let bestScore = Infinity;

      for (let i = 0; i < samples; i++) {
        const testAngle = P.normalizeAngle((i / samples) * Math.PI * 2);
        const ray = P.castBounceRay(
          muzzle.x,
          muzzle.y,
          testAngle,
          maxBounces,
          maxRange,
          world.maze,
          predTanks,
          {
            ignoreTankId: tank.id,
            allowSelfAfterBounce: true,
            tankRadius: TT.Config.TANK.radius * 0.88,
            stopOnTank: true,
            rayPad: 3.5
          }
        );

        if (ray.hitTank && ray.hitTank.id !== tank.id) {
          let totalLen = 0;
          for (let k = 0; k < ray.points.length - 1; k++) {
            totalLen += P.dist(ray.points[k].x, ray.points[k].y, ray.points[k + 1].x, ray.points[k + 1].y);
          }
          const turnCost = Math.abs(P.angleDiff(tank.angle, testAngle)) * 85;
          const bouncePenalty = (ray.hitAtBounce || 0) * 55;
          const score = totalLen + turnCost + bouncePenalty;
          if (score < bestScore) {
            bestScore = score;
            bestBounce = {
              angle: testAngle,
              isBounce: (ray.hitAtBounce || 0) >= 1,
              dist: totalLen
            };
          }
        }
      }

      // 精细锁定微调：在最佳角度 ±2.5° 内加密搜索最居中命中角
      if (bestBounce) {
        const baseA = bestBounce.angle;
        let refinedAngle = baseA;
        let refinedScore = bestScore;
        for (let k = -5; k <= 5; k++) {
          if (k === 0) continue;
          const a = P.normalizeAngle(baseA + k * 0.0085);
          const ray = P.castBounceRay(
            muzzle.x,
            muzzle.y,
            a,
            maxBounces,
            maxRange,
            world.maze,
            predTanks,
            {
              ignoreTankId: tank.id,
              allowSelfAfterBounce: true,
              tankRadius: TT.Config.TANK.radius * 0.65,
              stopOnTank: true,
              rayPad: 3.5
            }
          );
          if (ray.hitTank && ray.hitTank.id !== tank.id) {
            const turnCost = Math.abs(P.angleDiff(tank.angle, a)) * 85;
            if (turnCost < refinedScore) {
              refinedScore = turnCost;
              refinedAngle = a;
            }
          }
        }
        bestBounce.angle = refinedAngle;
      }

      return bestBounce;
    }

    // ==================== 2B. 常规射击解算（直视 + 墙壁反弹预判） ====================
    _findQuickDirectShot(tank, world) {
      const P = TT.Physics;
      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      for (let i = 0; i < world.tanks.length; i++) {
        const enemy = world.tanks[i];
        if (!enemy.alive || enemy.id === tank.id) continue;
        if (P.hasLineOfSight(muzzle.x, muzzle.y, enemy.x, enemy.y, world.maze, 4)) {
          return {
            angle: Math.atan2(enemy.y - muzzle.y, enemy.x - muzzle.x),
            isBounce: false,
            dist: P.dist(tank.x, tank.y, enemy.x, enemy.y)
          };
        }
      }
      return null;
    }

    _findBestShot(tank, world) {
      const P = TT.Physics;
      const enemies = world.tanks.filter(function (t) {
        return t.alive && t.id !== tank.id;
      });
      if (enemies.length === 0) return null;

      if (tank.weapon === 'missile') {
        const nearest = this._getNearestEnemy(tank, enemies);
        const path = world.maze.findPathWorld(tank.x, tank.y, nearest.x, nearest.y);
        if (path && path.length > 1) {
          const wp = path[1];
          const aim = Math.atan2(wp.y - tank.y, wp.x - tank.x);
          const clear = this._clearanceInDir(tank.x, tank.y, Math.cos(aim), Math.sin(aim), world.maze, 60);
          if (clear > 34) {
            return { angle: aim, isBounce: false, dist: P.dist(tank.x, tank.y, nearest.x, nearest.y) };
          }
        }
      }

      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      const projSpeed = (TT.Config.WEAPONS[tank.weapon] && TT.Config.WEAPONS[tank.weapon].speed) || 315;

      // A. 优先检测直接视野射击（带速度提前量）
      let bestDirect = null;
      let bestDirectDist = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const d = P.dist(muzzle.x, muzzle.y, e.x, e.y);
        const leadT = tank.weapon === 'laser' ? 0 : P.clamp(d / projSpeed, 0, 0.45);
        const predX = e.x + (e.vx || 0) * leadT;
        const predY = e.y + (e.vy || 0) * leadT;

        const canLead = P.hasLineOfSight(muzzle.x, muzzle.y, predX, predY, world.maze, 4);
        const targetX = canLead ? predX : e.x;
        const targetY = canLead ? predY : e.y;

        if (P.hasLineOfSight(muzzle.x, muzzle.y, targetX, targetY, world.maze, 4)) {
          if (d < bestDirectDist) {
            bestDirectDist = d;
            const rawAngle = Math.atan2(targetY - muzzle.y, targetX - muzzle.x);
            const jitter = (Math.random() - 0.5) * this.profile.aimJitter;
            bestDirect = {
              angle: P.normalizeAngle(rawAngle + jitter),
              isBounce: false,
              dist: d
            };
          }
        }
      }
      if (bestDirect) return bestDirect;

      // B. 利用墙壁 1~2 次反弹（激光最多 3 次反弹）预判射击
      if (Math.random() > this.profile.bounceShotChance && tank.weapon !== 'laser') {
        return null;
      }

      const maxBounces = tank.weapon === 'laser' ? 3 : (this.profile.maxBounceSearch || 1);
      const maxRange = tank.weapon === 'laser' ? 1150 : (maxBounces >= 2 ? 780 : 620);
      const samples = tank.weapon === 'laser' ? 44 : (maxBounces >= 2 ? 48 : 32);

      let bestBounceShot = null;
      let bestScore = Infinity;

      for (let i = 0; i < samples; i++) {
        const testAngle = P.normalizeAngle((i / samples) * Math.PI * 2);
        const ray = P.castBounceRay(
          muzzle.x,
          muzzle.y,
          testAngle,
          maxBounces,
          maxRange,
          world.maze,
          world.tanks,
          {
            ignoreTankId: tank.id,
            allowSelfAfterBounce: true,
            tankRadius: TT.Config.TANK.radius * 0.92,
            stopOnTank: true,
            rayPad: 3.5
          }
        );

        if (ray.hitTank && ray.hitTank.id !== tank.id && ray.hitAtBounce >= 1) {
          let totalLen = 0;
          for (let k = 0; k < ray.points.length - 1; k++) {
            totalLen += P.dist(ray.points[k].x, ray.points[k].y, ray.points[k + 1].x, ray.points[k + 1].y);
          }
          const turnCost = Math.abs(P.angleDiff(tank.angle, testAngle)) * 120;
          const score = totalLen + turnCost;

          if (score < bestScore) {
            bestScore = score;
            const jitter = (Math.random() - 0.5) * this.profile.aimJitter * 0.6;
            bestBounceShot = {
              angle: P.normalizeAngle(testAngle + jitter),
              isBounce: true,
              dist: totalLen
            };
          }
        }
      }

      return bestBounceShot;
    }

    // 射击前做自伤校验：防止贴墙垂直开火或立刻弹回打死自己
    _isShotSafe(tank, angle, world, strict) {
      const P = TT.Physics;
      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      if (muzzle.clipped) return false;

      if (tank.weapon === 'laser') {
        const ray = P.castBounceRay(
          muzzle.x,
          muzzle.y,
          angle,
          TT.Config.WEAPONS.laser.maxBounces,
          TT.Config.WEAPONS.laser.maxLength,
          world.maze,
          world.tanks,
          {
            ignoreTankId: tank.id,
            allowSelfAfterBounce: true,
            tankRadius: TT.Config.TANK.radius * 1.18,
            stopOnTank: true
          }
        );
        return !(ray.hitTank && ray.hitTank.id === tank.id);
      }

      const ray = P.castBounceRay(
        muzzle.x,
        muzzle.y,
        angle,
        strict ? 2 : 1,
        strict ? 320 : 175,
        world.maze,
        world.tanks,
        {
          ignoreTankId: tank.id,
          allowSelfAfterBounce: true,
          tankRadius: TT.Config.TANK.radius * (strict ? 1.35 : 1.25),
          stopOnTank: true,
          rayPad: 4
        }
      );
      if (ray.hitTank && ray.hitTank.id === tank.id) return false;
      return true;
    }

    // ==================== 3. A* 迷宫寻路与转向控制 ====================
    _getNearestEnemy(tank, enemies) {
      let best = enemies[0];
      let bestD = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const d = TT.Physics.distSq(tank.x, tank.y, enemies[i].x, enemies[i].y);
        if (d < bestD) {
          bestD = d;
          best = enemies[i];
        }
      }
      return best;
    }

    _updateGoalAndPath(tank, world) {
      const maze = world.maze;
      let goalPos = null;

      if (tank.weapon === 'normal' && world.pickups.length > 0 && Math.random() < this.profile.pickupDesire) {
        let bestPk = null;
        let bestLen = Infinity;
        for (let i = 0; i < world.pickups.length; i++) {
          const pk = world.pickups[i];
          const path = maze.findPathWorld(tank.x, tank.y, pk.x, pk.y);
          if (path && path.length < bestLen && path.length <= (this.profile.godMode ? 11 : 7)) {
            bestLen = path.length;
            bestPk = pk;
          }
        }
        if (bestPk) {
          goalPos = { x: bestPk.x, y: bestPk.y };
        }
      }

      if (!goalPos) {
        let bestPath = null;
        for (let i = 0; i < world.tanks.length; i++) {
          const enemy = world.tanks[i];
          if (!enemy.alive || enemy.id === tank.id) continue;
          const p = maze.findPathWorld(tank.x, tank.y, enemy.x, enemy.y);
          if (p && (!bestPath || p.length < bestPath.length)) {
            bestPath = p;
            this.targetId = enemy.id;
          }
        }
        if (bestPath) {
          this.path = bestPath;
          return;
        }
      }

      if (goalPos) {
        this.path = maze.findPathWorld(tank.x, tank.y, goalPos.x, goalPos.y);
      } else {
        if (!this.roamPoint || TT.Physics.dist(tank.x, tank.y, this.roamPoint.x, this.roamPoint.y) < 30) {
          this.roamPoint = maze.getRandomOpenPoint([], 0);
        }
        this.path = maze.findPathWorld(tank.x, tank.y, this.roamPoint.x, this.roamPoint.y);
      }
    }

    _pickSmoothWaypoint(tank, world) {
      const P = TT.Physics;
      const path = this.path;
      if (!path || path.length === 0) return null;

      while (path.length > 1 && P.dist(tank.x, tank.y, path[0].x, path[0].y) < world.maze.cellSize * 0.34) {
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

    _steerTowardPoint(tank, tx, ty, cmd) {
      const dx = tx - tank.x;
      const dy = ty - tank.y;
      if (dx * dx + dy * dy < 16) return;
      this._steerTowardVector(tank, dx, dy, cmd, false);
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

      if (Math.abs(diff) > 0.12) {
        cmd.turn = diff > 0 ? 1 : -1;
      } else {
        cmd.turn = 0;
      }

      if (Math.abs(diff) < 0.95) {
        cmd.throttle = 1;
      } else if (Math.abs(diff) > 2.35 && allowReverse) {
        cmd.throttle = -1;
      } else {
        cmd.throttle = 0;
      }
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
          this.unstuckTimer = 0.34;
          this.unstuckTurnDir = Math.random() < 0.5 ? 1 : -1;
          this.pathTimer = 0;
        }
        this.lastCheckPos.x = tank.x;
        this.lastCheckPos.y = tank.y;
        this.stuckAccum = 0;
      }
    }
  }

  TT.AI = {
    createSource: function (difficulty) {
      return new AIInputSource(difficulty);
    }
  };
})(window);
