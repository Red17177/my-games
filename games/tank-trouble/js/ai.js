(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  class AIInputSource {
    constructor(difficulty) {
      this.type = 'ai';
      this.difficulty = difficulty || 'tactical';
      this.profile = TT.Config.AI_PROFILES[this.difficulty] || TT.Config.AI_PROFILES.tactical;

      this.thinkTimer = Math.random() * 0.1;
      this.path = null;
      this.pathTimer = 0;
      this.targetId = null;

      // 射击决策缓存
      this.shotPlan = null; // { angle, urgent, isBounce, dist }
      this.fireDelay = 0.25 + Math.random() * 0.3;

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

      const P = TT.Physics;
      const cmd = { throttle: 0, turn: 0, fire: false };

      this.thinkTimer -= dt;
      this.pathTimer -= dt;
      this.fireDelay = Math.max(0, this.fireDelay - dt);

      // 1. 优先评估来袭子弹威胁并执行规避
      const dodge = this._evaluateBulletThreat(tank, world);
      if (dodge && dodge.urgency > (1 - this.profile.dodgeSkill) * 0.55) {
        this._steerTowardVector(tank, dodge.escapeX, dodge.escapeY, cmd, true);
        // 躲避期间如果正巧有绝佳直视机会也可顺手反击
        const quickShot = this._findQuickDirectShot(tank, world);
        if (quickShot && Math.abs(P.angleDiff(tank.angle, quickShot.angle)) < 0.14 && this.fireDelay <= 0) {
          cmd.fire = true;
          this.fireDelay = 0.22 * this.profile.fireCooldownScale;
        }
        return cmd;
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
        this.pathTimer = 0.32 + Math.random() * 0.16;
        this._updateGoalAndPath(tank, world);
      }

      // 4. 若发现高把握射击方案（直视或墙壁一次反弹），转向瞄准并开火
      if (this.shotPlan) {
        const aimAngle = this.shotPlan.angle;
        const diff = P.angleDiff(tank.angle, aimAngle);
        const tol = tank.weapon === 'laser' ? 0.045 : 0.09 + this.profile.aimJitter * 0.5;

        if (Math.abs(diff) <= tol) {
          cmd.turn = 0;
          // 激光发射前站稳；普通/反弹射可保持轻微机动
          if (this.fireDelay <= 0 && tank.fireCooldown <= 0) {
            // 再次确认发射不会贴脸自伤
            if (this._isShotSafe(tank, tank.angle, world)) {
              cmd.fire = true;
              const baseCd = tank.weapon === 'gatling' ? 0.08 : 0.28;
              this.fireDelay = baseCd * this.profile.fireCooldownScale;
            }
          }
          // 若距离敌人太近则稍微后撤拉开反弹安全距离
          if (this.shotPlan.dist < 95 && !this.shotPlan.isBounce) {
            cmd.throttle = -1;
          } else if (tank.weapon !== 'laser' && this.shotPlan.dist > 170) {
            cmd.throttle = 1;
          }
        } else {
          cmd.turn = diff > 0 ? 1 : -1;
          // 瞄准过程中若敌人较远，顺带微步调整身位，避免成为活靶子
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

    // ==================== 1. 躲避来袭子弹 ====================
    _evaluateBulletThreat(tank, world) {
      const P = TT.Physics;
      const tankR = TT.Config.TANK.radius;
      let worstUrgency = 0;
      let sumEscX = 0;
      let sumEscY = 0;

      for (let i = 0; i < world.projectiles.length; i++) {
        const p = world.projectiles[i];
        // 刚出膛的自家子弹在保护期内不构成威胁
        if (p.ownerId === tank.id && p.bounces === 0 && p.age < p.selfArmDelay) continue;

        const speed = Math.hypot(p.vx, p.vy);
        if (speed < 10) continue;

        // 模拟未来 1.05 秒内的前两段轨迹（含一次墙壁反弹），提前规避反弹弹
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

          // 计算坦克圆心到该弹道线段的最近点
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

              // 沿弹道法向两侧选取更开阔的一侧逃离
              const ux = segDx / segLen;
              const uy = segDy / segLen;
              const nx1 = -uy;
              const ny1 = ux;
              const nx2 = uy;
              const ny2 = -ux;

              const side1Open = this._clearanceInDir(tank.x, tank.y, nx1, ny1, world.maze, 48);
              const side2Open = this._clearanceInDir(tank.x, tank.y, nx2, ny2, world.maze, 48);

              // 坦克当前已经偏离中心线的一侧加权，避免逆穿弹道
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

    // ==================== 2. 射击解算（直视 + 墙壁一次反弹预判） ====================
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

      // 追踪导弹无需直视：只要朝开阔通道发射，导弹就会自己沿迷宫寻路追敌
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

      // A. 优先检测直接视野射击（带轻微速度提前量）
      let bestDirect = null;
      let bestDirectDist = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const d = P.dist(muzzle.x, muzzle.y, e.x, e.y);
        const leadT = tank.weapon === 'laser' ? 0 : P.clamp(d / projSpeed, 0, 0.45);
        const predX = e.x + (e.vx || 0) * leadT;
        const predY = e.y + (e.vy || 0) * leadT;

        const targetX = P.hasLineOfSight(muzzle.x, muzzle.y, predX, predY, world.maze, 4) ? predX : e.x;
        const targetY = P.hasLineOfSight(muzzle.x, muzzle.y, predX, predY, world.maze, 4) ? predY : e.y;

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

      // B. 利用墙壁一次反弹（激光最多 3 次反弹）预判射击
      if (Math.random() > this.profile.bounceShotChance && tank.weapon !== 'laser') {
        return null;
      }

      const maxBounces = tank.weapon === 'laser' ? 3 : 1;
      const maxRange = tank.weapon === 'laser' ? 1150 : 620;
      const samples = tank.weapon === 'laser' ? 40 : 32;

      let bestBounceShot = null;
      let bestScore = Infinity;

      // 从当前炮口朝向周围按角度扇形采样，优先寻找转角最小且能击中敌人的反弹角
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
          // 计算射线总长度与转向代价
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
    _isShotSafe(tank, angle, world) {
      const P = TT.Physics;
      const muzzle = TT.Weapons.getMuzzlePoint(tank, world.maze, 4);
      if (muzzle.clipped) return false;

      // 激光按实弹规则检查整条反弹射线是否反杀自己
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
            tankRadius: TT.Config.TANK.radius * 1.15,
            stopOnTank: true
          }
        );
        return !(ray.hitTank && ray.hitTank.id === tank.id);
      }

      // 实体弹药检查短距离一次反弹是否直接朝自己反弹回来
      const ray = P.castBounceRay(
        muzzle.x,
        muzzle.y,
        angle,
        1,
        175,
        world.maze,
        world.tanks,
        {
          ignoreTankId: tank.id,
          allowSelfAfterBounce: true,
          tankRadius: TT.Config.TANK.radius * 1.25,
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

      // 若手里只是普通弹，且附近有较近的特殊武器道具箱，按概率优先抢夺道具
      if (tank.weapon === 'normal' && world.pickups.length > 0 && Math.random() < this.profile.pickupDesire) {
        let bestPk = null;
        let bestLen = Infinity;
        for (let i = 0; i < world.pickups.length; i++) {
          const pk = world.pickups[i];
          const path = maze.findPathWorld(tank.x, tank.y, pk.x, pk.y);
          if (path && path.length < bestLen && path.length <= 7) {
            bestLen = path.length;
            bestPk = pk;
          }
        }
        if (bestPk) {
          goalPos = { x: bestPk.x, y: bestPk.y };
        }
      }

      // 否则寻找迷宫最短路径对应的敌方坦克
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
        // 残局无目标时随机漫游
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

      // 剔除已经到达的头部路点
      while (path.length > 1 && P.dist(tank.x, tank.y, path[0].x, path[0].y) < world.maze.cellSize * 0.34) {
        path.shift();
      }

      // 视线拉直：寻找沿路径能无遮挡直达的最远节点，让坦克拐弯流畅圆润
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
        // 紧急闪避时如果逃跑方向在车尾，直接倒车更快脱离弹道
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

  TT.AI = {
    createSource: function (difficulty) {
      return new AIInputSource(difficulty);
    }
  };
})(window);
