(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  let nextProjId = 1;
  let nextPickupId = 1;

  // 计算安全的炮口发射点：若炮管顶住墙面，则将发射点回缩至墙前，防止子弹穿墙
  function getMuzzlePoint(tank, maze, projRadius) {
    const P = TT.Physics;
    const idealDist = TT.Config.TANK.barrelLength + (projRadius || 3) + 1.5;
    const dx = Math.cos(tank.angle);
    const dy = Math.sin(tank.angle);
    const pad = (projRadius || 3) + 1;
    let maxDist = idealDist;

    const walls = maze.walls;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const hit = P.raycastAABB(
        tank.x,
        tank.y,
        dx,
        dy,
        idealDist,
        w.x - pad,
        w.y - pad,
        w.x + w.w + pad,
        w.y + w.h + pad
      );
      if (hit && hit.t < maxDist) {
        maxDist = Math.max(2, hit.t - 0.8);
      }
    }

    return {
      x: tank.x + dx * maxDist,
      y: tank.y + dy * maxDist,
      clipped: maxDist < idealDist - 2
    };
  }

  // 合作模式激光射线候选目标过滤（仅在 coopBoss 生效，经典模式原样传 world.tanks）
  function getCoopLaserTargets(tank, world) {
    const targets = world.tanks.filter(function (t) {
      return t.alive && t.team !== tank.team;
    });
    if (tank.team === 'allies' && world.boss && world.boss.alive) {
      targets.push({
        id: 'boss',
        alive: true,
        isBoss: true,
        x: world.boss.x,
        y: world.boss.y,
        radius: world.boss.radius
      });
    }
    return targets;
  }

  // 计算反弹激光实时瞄准线（坦克装备 laser 时由 renderer 绘制）
  function getLaserPreview(tank, world) {
    if (!tank.alive || tank.weapon !== 'laser') return null;
    const spec = TT.Config.WEAPONS.laser;
    const muzzle = getMuzzlePoint(tank, world.maze, 1.5);
    const isCoop = world.mode === 'coopBoss';
    const targets = isCoop ? getCoopLaserTargets(tank, world) : world.tanks;
    return TT.Physics.castBounceRay(
      muzzle.x,
      muzzle.y,
      tank.angle,
      spec.maxBounces,
      spec.maxLength,
      world.maze,
      targets,
      {
        ignoreTankId: tank.id,
        allowSelfAfterBounce: !isCoop,
        tankRadius: TT.Config.TANK.radius * 0.96,
        stopOnTank: true,
        rayPad: 0.6
      }
    );
  }

  function consumeAmmo(tank) {
    if (tank.weapon === 'normal') return;
    tank.ammo -= 1;
    if (tank.ammo <= 0) {
      tank.weapon = 'normal';
      tank.ammo = Infinity;
    }
  }

  function countActiveNormalBullets(ownerId, projectiles) {
    let count = 0;
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (p.ownerId === ownerId && p.kind === 'normal') count++;
    }
    return count;
  }

  // 开火总入口
  function fire(tank, world) {
    if (!tank.alive || tank.fireCooldown > 0) return false;

    const weaponId = tank.weapon || 'normal';
    const spec = TT.Config.WEAPONS[weaponId] || TT.Config.WEAPONS.normal;

    // 彩蛋战术操作：若场上有自己打出的破片母弹且此时手里已切回普通弹，可提前按开火引爆
    if (weaponId === 'normal') {
      let detonated = false;
      for (let i = world.projectiles.length - 1; i >= 0; i--) {
        const p = world.projectiles[i];
        if (p.ownerId === tank.id && p.kind === 'frag' && p.age > 0.22) {
          detonateFrag(p, world);
          world.projectiles.splice(i, 1);
          detonated = true;
        }
      }
      if (detonated) {
        tank.fireCooldown = 0.2;
        return true;
      }
    }

    // 1. 反弹激光炮（瞬发多段镜面射线）
    if (weaponId === 'laser') {
      const muzzle = getMuzzlePoint(tank, world.maze, 1.5);
      const isCoop = world.mode === 'coopBoss';
      const laserTargets = isCoop ? getCoopLaserTargets(tank, world) : world.tanks;
      const ray = TT.Physics.castBounceRay(
        muzzle.x,
        muzzle.y,
        tank.angle,
        spec.maxBounces,
        spec.maxLength,
        world.maze,
        laserTargets,
        {
          ignoreTankId: tank.id,
          allowSelfAfterBounce: !isCoop,
          tankRadius: TT.Config.TANK.radius * 1.02,
          stopOnTank: true,
          rayPad: 0.6
        }
      );

      // 合作模式下额外按 Boss 实际大半径精确判定激光截断与伤害
      let hitBossPoint = null;
      if (isCoop && tank.team === 'allies' && world.boss && world.boss.alive) {
        const b = world.boss;
        for (let s = 0; s < ray.points.length - 1; s++) {
          const p1 = ray.points[s];
          const p2 = ray.points[s + 1];
          const ht = TT.Physics.segmentCircleIntersect(p1.x, p1.y, p2.x, p2.y, b.x, b.y, b.radius + 2);
          if (ht !== null) {
            hitBossPoint = {
              x: p1.x + (p2.x - p1.x) * ht,
              y: p1.y + (p2.y - p1.y) * ht
            };
            ray.points = ray.points.slice(0, s + 1);
            ray.points.push(hitBossPoint);
            ray.hitTank = null;
            break;
          }
        }
      }

      const validPoints =
        ray && Array.isArray(ray.points)
          ? ray.points.filter(function (pt) {
              return pt && Number.isFinite(pt.x) && Number.isFinite(pt.y);
            })
          : [];

      if (validPoints.length >= 2) {
        world.effects.spawnLaserBeam(validPoints, spec.color);
      }
      world.effects.spawnMuzzleFlash(muzzle.x, muzzle.y, tank.angle, spec.color);
      if (ray && Array.isArray(ray.bounces)) {
        for (let i = 0; i < ray.bounces.length; i++) {
          const bp = ray.bounces[i];
          if (!bp || !Number.isFinite(bp.x) || !Number.isFinite(bp.y)) continue;
          world.effects.spawnBounceSparks(bp.x, bp.y, bp.nx, bp.ny, spec.accent);
        }
      }

      TT.Audio.playShoot('laser');
      tank.recoil = TT.Config.TANK.recoilKick * 1.35;
      tank.fireCooldown = spec.cooldown;
      consumeAmmo(tank);

      if (hitBossPoint && world.boss && world.boss.alive && TT.BossCoop) {
        world.boss.takeDamage(
          TT.BossCoop.getWeaponBossDamage('laser'),
          tank.id,
          'laser',
          world,
          hitBossPoint.x,
          hitBossPoint.y
        );
      } else if (ray.hitTank && !ray.hitTank.isBoss) {
        if (isCoop && world.damageTank) {
          world.damageTank(ray.hitTank, 2, tank.id, 'laser');
        } else {
          world.destroyTank(ray.hitTank, tank.id, 'laser');
        }
      }
      return true;
    }

    // 2. 标准弹上限检查
    if (weaponId === 'normal') {
      const activeCount = countActiveNormalBullets(tank.id, world.projectiles);
      if (activeCount >= TT.Config.TANK.defaultMaxBullets) {
        return false;
      }
    }

    // 3. 实体弹药（normal / frag / missile / gatling）
    const muzzle = getMuzzlePoint(tank, world.maze, spec.radius);
    let shotAngle = tank.angle;
    if (weaponId === 'gatling' && spec.spread) {
      shotAngle += (Math.random() - 0.5) * spec.spread;
    }

    const proj = {
      id: nextProjId++,
      kind: weaponId,
      weaponId: weaponId,
      ownerId: tank.id,
      team: tank.team || null,
      x: muzzle.x,
      y: muzzle.y,
      vx: Math.cos(shotAngle) * spec.speed,
      vy: Math.sin(shotAngle) * spec.speed,
      speed: spec.speed,
      angle: shotAngle,
      radius: spec.radius,
      color: weaponId === 'normal' ? tank.palette.primary : spec.color,
      accent: spec.accent || '#ffffff',
      age: 0,
      lifetime: weaponId === 'frag' ? spec.fuseTime : spec.lifetime,
      bounces: 0,
      maxBounces: spec.maxBounces,
      selfArmDelay: spec.selfArmDelay != null ? spec.selfArmDelay : 0.16,
      trail: [{ x: muzzle.x, y: muzzle.y }],
      // 追踪导弹专用字段
      targetId: null,
      path: null,
      repathTimer: 0,
      smokeTimer: 0
    };

    world.projectiles.push(proj);
    world.effects.spawnMuzzleFlash(muzzle.x, muzzle.y, shotAngle, proj.color);
    TT.Audio.playShoot(weaponId);

    tank.recoil = weaponId === 'gatling' ? TT.Config.TANK.recoilKick * 0.55 : TT.Config.TANK.recoilKick;
    tank.fireCooldown = spec.cooldown;
    consumeAmmo(tank);
    return true;
  }

  // 破片散弹引爆，生成一圈高速反弹破片
  function detonateFrag(proj, world) {
    const spec = TT.Config.WEAPONS.frag;
    world.effects.spawnFragBurst(proj.x, proj.y, spec.color);
    TT.Audio.playFragSplit();

    const baseOffset = Math.random() * Math.PI * 2;
    for (let i = 0; i < spec.shardCount; i++) {
      const a = baseOffset + (i / spec.shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const spd = spec.shardSpeed * (0.9 + Math.random() * 0.22);
      world.projectiles.push({
        id: nextProjId++,
        kind: 'shard',
        weaponId: 'frag',
        ownerId: proj.ownerId,
        team: proj.team || null,
        x: proj.x + Math.cos(a) * 3,
        y: proj.y + Math.sin(a) * 3,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        speed: spd,
        angle: a,
        radius: spec.shardRadius,
        color: spec.accent,
        accent: '#ffffff',
        age: 0,
        lifetime: spec.shardLifetime,
        bounces: 0,
        maxBounces: spec.shardBounces,
        selfArmDelay: 0.02, // 破片分裂后几乎立刻生效自伤
        trail: [{ x: proj.x, y: proj.y }]
      });
    }
  }

  // 迷宫追踪导弹制导逻辑：优先按迷宫寻路距离锁定最近敌方坦克，沿 A* 路径拐弯追击
  function updateMissileGuidance(proj, world, dt) {
    const spec = TT.Config.WEAPONS.missile;
    const P = TT.Physics;

    // 定期生成紫色火箭尾焰烟雾
    proj.smokeTimer = (proj.smokeTimer || 0) - dt;
    if (proj.smokeTimer <= 0) {
      proj.smokeTimer = 0.028;
      world.effects.spawnMissileTrail(proj.x, proj.y, proj.angle, spec.color);
    }

    if (proj.age < spec.lockDelay) return;

    proj.repathTimer = (proj.repathTimer || 0) - dt;
    if (proj.repathTimer <= 0 || !proj.path) {
      proj.repathTimer = spec.repathInterval;

      // 选择距离最近的有效目标（优先非发射者，如果场上只剩发射者且已过自伤延迟则回咬自己！）
      let bestTarget = null;
      let bestPath = null;
      let bestScore = Infinity;

      const isCoop = world.mode === 'coopBoss';

      for (let i = 0; i < world.tanks.length; i++) {
        const t = world.tanks[i];
        if (!t.alive) continue;
        if (isCoop && proj.team && t.team === proj.team) continue;
        const isSelf = t.id === proj.ownerId;
        if (isSelf && proj.age < spec.selfArmDelay + 0.8) continue;

        const path = world.maze.findPathWorld(proj.x, proj.y, t.x, t.y);
        if (!path) continue;
        // 若存在敌方目标，给自身施加惩罚权重，避免导弹轻易回头打自己
        const score = path.length + (isSelf ? 99 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestTarget = t;
          bestPath = path;
        }
      }

      // 合作模式下联军追踪导弹可直接锁定大 Boss
      if (isCoop && proj.team === 'allies' && world.boss && world.boss.alive) {
        const b = world.boss;
        const path = world.maze.findPathWorld(proj.x, proj.y, b.x, b.y);
        if (path && path.length - 1 < bestScore) {
          bestScore = path.length - 1;
          bestTarget = b;
          bestPath = path;
        }
      }

      if (bestTarget && bestPath) {
        proj.targetId = bestTarget.id;
        proj.path = bestPath;
      } else {
        proj.targetId = null;
        proj.path = null;
      }
    }

    let target = null;
    if (proj.targetId === 'boss' && world.boss && world.boss.alive) {
      target = world.boss;
    } else {
      target = world.tanks.find(function (t) {
        return t.id === proj.targetId && t.alive;
      });
    }
    if (!target) return;

    // 如果与目标直接通视则直扑目标，否则追踪 A* 路径中下一个最远可见路点
    let steerX = target.x;
    let steerY = target.y;

    if (!P.hasLineOfSight(proj.x, proj.y, target.x, target.y, world.maze, proj.radius + 2)) {
      if (proj.path && proj.path.length > 1) {
        // 挑选路径中导弹能直视到的最靠后节点，走线更平滑不锯齿
        let chosen = proj.path[1];
        for (let i = proj.path.length - 1; i >= 1; i--) {
          const wp = proj.path[i];
          if (P.hasLineOfSight(proj.x, proj.y, wp.x, wp.y, world.maze, proj.radius + 1)) {
            chosen = wp;
            break;
          }
        }
        steerX = chosen.x;
        steerY = chosen.y;
      }
    }

    const desiredAngle = Math.atan2(steerY - proj.y, steerX - proj.x);
    const diff = P.angleDiff(proj.angle, desiredAngle);
    const maxTurn = spec.turnSpeed * dt;
    proj.angle = P.normalizeAngle(proj.angle + P.clamp(diff, -maxTurn, maxTurn));
    proj.vx = Math.cos(proj.angle) * proj.speed;
    proj.vy = Math.sin(proj.angle) * proj.speed;
  }

  // 每帧更新所有弹道、镜面反弹与坦克命中判定
  function updateProjectiles(world, dt) {
    const P = TT.Physics;
    const tankRadius = TT.Config.TANK.radius;

    for (let i = world.projectiles.length - 1; i >= 0; i--) {
      const proj = world.projectiles[i];
      proj.age += dt;

      // 追踪导弹实时转向
      if (proj.kind === 'missile') {
        updateMissileGuidance(proj, world, dt);
      }

      // 连续碰撞移动与镜面反弹
      const moveRes = P.moveProjectileWithBounces(proj, dt, world.maze);

      // 记录轨迹尾巴用于霓虹拖尾渲染
      if (proj.trail) {
        for (let s = 0; s < moveRes.segments.length; s++) {
          const seg = moveRes.segments[s];
          proj.trail.push({ x: seg.x2, y: seg.y2 });
        }
        const maxTrail = proj.kind === 'missile' ? 14 : proj.kind === 'gatling' ? 5 : 8;
        if (proj.trail.length > maxTrail) {
          proj.trail.splice(0, proj.trail.length - maxTrail);
        }
      }

      // 触发反弹火花与音效
      if (moveRes.bounces.length > 0) {
        for (let b = 0; b < moveRes.bounces.length; b++) {
          const bp = moveRes.bounces[b];
          world.effects.spawnBounceSparks(bp.x, bp.y, bp.nx, bp.ny, proj.color);
        }
        const intensity = proj.kind === 'shard' || proj.kind === 'gatling' ? 0.55 : 1.0;
        TT.Audio.playBounce(intensity);
      }

      // 沿移动折线检测与所有存活坦克及大 Boss 的碰撞（合作模式关闭友军误伤，经典模式保持自伤）
      const isCoop = world.mode === 'coopBoss';
      let hitBoss = null;
      if (isCoop && proj.team === 'allies' && world.boss && world.boss.alive) {
        const b = world.boss;
        for (let s = 0; s < moveRes.segments.length && !hitBoss; s++) {
          const seg = moveRes.segments[s];
          const ht = P.segmentCircleIntersect(
            seg.x1,
            seg.y1,
            seg.x2,
            seg.y2,
            b.x,
            b.y,
            b.radius + proj.radius * 0.8
          );
          if (ht !== null) {
            hitBoss = {
              x: seg.x1 + (seg.x2 - seg.x1) * ht,
              y: seg.y1 + (seg.y2 - seg.y1) * ht
            };
          }
        }
      }

      if (hitBoss && TT.BossCoop) {
        if (proj.kind === 'frag') {
          detonateFrag(proj, world);
        }
        const dmg = TT.BossCoop.getWeaponBossDamage(proj.kind);
        world.boss.takeDamage(dmg, proj.ownerId, proj.weaponId, world, hitBoss.x, hitBoss.y);
        world.projectiles.splice(i, 1);
        continue;
      }

      let hitTank = null;
      for (let s = 0; s < moveRes.segments.length && !hitTank; s++) {
        const seg = moveRes.segments[s];
        let bestT = Infinity;
        for (let k = 0; k < world.tanks.length; k++) {
          const t = world.tanks[k];
          if (!t.alive) continue;

          // 合作模式：同阵营免伤（含友军与自身），敌我分明
          if (isCoop && proj.team && t.team === proj.team) continue;

          // 经典模式自伤规则：非自己必判定；自己发射的弹药在反弹过一次或度过短暂出膛保护后即可自伤
          const canHitOwner = proj.bounces > 0 || proj.age >= proj.selfArmDelay;
          if (t.id === proj.ownerId && !canHitOwner) continue;

          const hitT = P.segmentCircleIntersect(
            seg.x1,
            seg.y1,
            seg.x2,
            seg.y2,
            t.x,
            t.y,
            tankRadius + proj.radius * 0.78
          );
          if (hitT !== null && hitT < bestT) {
            bestT = hitT;
            hitTank = t;
          }
        }
      }

      if (hitTank) {
        if (proj.kind === 'frag') {
          detonateFrag(proj, world);
        } else if (proj.kind === 'boss_siege' && TT.BossCoop) {
          TT.BossCoop.detonateBossSiege(proj, world);
        }
        world.projectiles.splice(i, 1);
        if (isCoop && world.damageTank) {
          world.damageTank(hitTank, proj.damage || 1, proj.ownerId, proj.weaponId);
        } else {
          world.destroyTank(hitTank, proj.ownerId, proj.weaponId);
        }
        continue;
      }

      // 到期或超过最大反弹次数
      const expired = proj.age >= proj.lifetime || proj.expiredByBounce;
      if (expired) {
        if (proj.kind === 'frag') {
          detonateFrag(proj, world);
        } else if (proj.kind === 'boss_siege' && TT.BossCoop) {
          TT.BossCoop.detonateBossSiege(proj, world);
        }
        world.projectiles.splice(i, 1);
      }
    }
  }

  // 在迷宫空位随机生成一个武器道具箱
  function spawnRandomPickup(world) {
    const pool = TT.Config.PICKUP_POOL;
    const weaponId = pool[Math.floor(Math.random() * pool.length)];
    const avoid = [];

    for (let i = 0; i < world.tanks.length; i++) {
      if (world.tanks[i].alive) avoid.push(world.tanks[i]);
    }
    for (let i = 0; i < world.pickups.length; i++) {
      avoid.push(world.pickups[i]);
    }

    const pos = world.maze.getRandomOpenPoint(avoid, world.maze.cellSize * 1.1);
    const pickup = {
      id: nextPickupId++,
      weaponId: weaponId,
      x: pos.x,
      y: pos.y,
      radius: TT.Config.ROUND.pickupRadius,
      age: 0,
      lifetime: TT.Config.ROUND.pickupLifetime
    };
    world.pickups.push(pickup);
    return pickup;
  }

  // 更新道具箱生命周期与坦克拾取检测
  function updatePickups(world, dt) {
    const tankRadius = TT.Config.TANK.radius;

    // 定时刷出新道具箱
    world.pickupTimer -= dt;
    if (world.pickupTimer <= 0) {
      if (world.pickups.length < TT.Config.ROUND.pickupMaxCount) {
        spawnRandomPickup(world);
      }
      world.pickupTimer = TT.Config.ROUND.pickupSpawnInterval;
    }

    for (let i = world.pickups.length - 1; i >= 0; i--) {
      const pk = world.pickups[i];
      pk.age += dt;
      if (pk.age >= pk.lifetime) {
        world.pickups.splice(i, 1);
        continue;
      }

      for (let k = 0; k < world.tanks.length; k++) {
        const t = world.tanks[k];
        if (!t.alive || t.isMinion) continue;
        const reach = tankRadius + pk.radius + 2;
        if (TT.Physics.distSq(t.x, t.y, pk.x, pk.y) <= reach * reach) {
          const spec = TT.Config.WEAPONS[pk.weaponId];
          t.weapon = pk.weaponId;
          t.ammo = spec.ammo;
          world.effects.spawnPickupEffect(pk.x, pk.y, spec.color, '+ ' + spec.shortName);
          TT.Audio.playPickup();
          world.pickups.splice(i, 1);
          break;
        }
      }
    }
  }

  TT.Weapons = {
    getMuzzlePoint: getMuzzlePoint,
    getLaserPreview: getLaserPreview,
    fire: fire,
    detonateFrag: detonateFrag,
    updateProjectiles: updateProjectiles,
    spawnRandomPickup: spawnRandomPickup,
    updatePickups: updatePickups
  };
})(window);
