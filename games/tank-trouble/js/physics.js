(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  const EPS = 1e-5;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function angleDiff(from, to) {
    return normalizeAngle(to - from);
  }

  function distSq(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  }

  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  // 圆与矩形 AABB 碰撞推出（坦克贴墙平滑滑动，永不卡墙）
  function resolveCircleWalls(entity, radius, walls) {
    let collided = false;
    for (let iter = 0; iter < 3; iter++) {
      let iterHit = false;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const closestX = clamp(entity.x, w.x, w.x + w.w);
        const closestY = clamp(entity.y, w.y, w.y + w.h);
        const dx = entity.x - closestX;
        const dy = entity.y - closestY;
        const d2 = dx * dx + dy * dy;

        if (d2 < radius * radius) {
          collided = true;
          iterHit = true;

          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const overlap = radius - d;
            entity.x += (dx / d) * overlap;
            entity.y += (dy / d) * overlap;
          } else {
            // 圆心意外落入矩形内部时，沿最短轴推出
            const leftPen = entity.x - w.x;
            const rightPen = w.x + w.w - entity.x;
            const topPen = entity.y - w.y;
            const bottomPen = w.y + w.h - entity.y;
            const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
            if (minPen === leftPen) entity.x = w.x - radius;
            else if (minPen === rightPen) entity.x = w.x + w.w + radius;
            else if (minPen === topPen) entity.y = w.y - radius;
            else entity.y = w.y + w.h + radius;
          }
        }
      }
      if (!iterHit) break;
    }
    return collided;
  }

  // 两辆坦克之间的轻度弹性分离
  function resolveTankPair(t1, t2, radius) {
    const dx = t2.x - t1.x;
    const dy = t2.y - t1.y;
    const minDist = radius * 2;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minDist * minDist || d2 < 1e-8) return false;
    const d = Math.sqrt(d2);
    const push = (minDist - d) * 0.5;
    const nx = dx / d;
    const ny = dy / d;
    t1.x -= nx * push;
    t1.y -= ny * push;
    t2.x += nx * push;
    t2.y += ny * push;
    return true;
  }

  // 射线与 AABB 求交（Slab 法），返回 { t, nx, ny } 或 null
  // dir (dx, dy) 必须为单位向量
  function raycastAABB(ox, oy, dx, dy, maxDist, minX, minY, maxX, maxY) {
    if (
      !Number.isFinite(ox) ||
      !Number.isFinite(oy) ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      !Number.isFinite(maxDist) ||
      maxDist <= 0
    ) {
      return null;
    }
    let tmin = -Infinity;
    let tmax = Infinity;
    let hitNx = 0;
    let hitNy = 0;

    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) return null;
    } else {
      const invDx = 1 / dx;
      let tx1 = (minX - ox) * invDx;
      let tx2 = (maxX - ox) * invDx;
      let nx = -1;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
        nx = 1;
      }
      if (tx1 > tmin) {
        tmin = tx1;
        hitNx = nx;
        hitNy = 0;
      }
      if (tx2 < tmax) tmax = tx2;
      if (tmin > tmax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) return null;
    } else {
      const invDy = 1 / dy;
      let ty1 = (minY - oy) * invDy;
      let ty2 = (maxY - oy) * invDy;
      let ny = -1;
      if (ty1 > ty2) {
        const tmp = ty1;
        ty1 = ty2;
        ty2 = tmp;
        ny = 1;
      }
      if (ty1 > tmin) {
        tmin = ty1;
        hitNx = 0;
        hitNy = ny;
      }
      if (ty2 < tmax) tmax = ty2;
      if (tmin > tmax) return null;
    }

    if (tmax < 0 || tmin > maxDist) return null;
    if (tmin < -EPS) return null;

    // 仅当射线朝向法线反面入射时才算有效撞击，避免重复碰撞已离开的墙面
    if (dx * hitNx + dy * hitNy >= -EPS) return null;

    return {
      t: Math.max(0, tmin),
      nx: hitNx,
      ny: hitNy
    };
  }

  // 线段与圆求交，返回最近交点参数 t in [0, 1] 或 null
  function segmentCircleIntersect(x1, y1, x2, y2, cx, cy, r) {
    if (
      !Number.isFinite(x1) ||
      !Number.isFinite(y1) ||
      !Number.isFinite(x2) ||
      !Number.isFinite(y2) ||
      !Number.isFinite(cx) ||
      !Number.isFinite(cy) ||
      !Number.isFinite(r) ||
      r < 0
    ) {
      return null;
    }
    const dx = x2 - x1;
    const dy = y2 - y1;
    const fx = x1 - cx;
    const fy = y1 - cy;
    const a = dx * dx + dy * dy;

    if (a < 1e-8) {
      return fx * fx + fy * fy <= r * r ? 0 : null;
    }

    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;

    if (c <= 0) return 0; // 起点已在圆内

    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / (2 * a);
    if (t1 >= 0 && t1 <= 1) return t1;

    const t2 = (-b + sqrtDisc) / (2 * a);
    if (t2 >= 0 && t2 <= 1) return t2;

    return null;
  }

  // 检测两点之间是否无墙体遮挡
  function hasLineOfSight(x1, y1, x2, y2, maze, margin) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return true;
    const ux = dx / len;
    const uy = dy / len;
    const pad = margin || 0;
    const walls = maze.walls;

    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const hit = raycastAABB(
        x1,
        y1,
        ux,
        uy,
        len,
        w.x - pad,
        w.y - pad,
        w.x + w.w + pad,
        w.y + w.h + pad
      );
      if (hit && hit.t < len - 1) return false;
    }
    return true;
  }

  // 检测某一点是否落在任意墙体内部（含安全边距）
  function isPointInWall(x, y, maze, margin) {
    const pad = margin || 0;
    const walls = maze.walls;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (x >= w.x - pad && x <= w.x + w.w + pad && y >= w.y - pad && y <= w.y + w.h + pad) {
        return true;
      }
    }
    return false;
  }

  // 连续碰撞移动子弹并执行精准镜面反弹
  // 返回本帧的运动折线段 segments 及所有反弹点 bounces
  function moveProjectileWithBounces(proj, dt, maze) {
    const segments = [];
    const bounces = [];
    let speed = Math.hypot(proj.vx, proj.vy);
    if (speed < 1e-5) return { segments, bounces };

    let remainingDist = speed * dt;
    const r = proj.radius || 3.5;
    const walls = maze.walls;
    let guard = 0;

    // 防止因出生位置过近导致卡进墙体内部
    if (isPointInWall(proj.x, proj.y, maze, r * 0.5)) {
      resolveCircleWalls(proj, r + 0.5, walls);
    }

    while (remainingDist > 1e-4 && guard < 8) {
      guard++;
      const ux = proj.vx / speed;
      const uy = proj.vy / speed;

      let bestHit = null;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const hit = raycastAABB(
          proj.x,
          proj.y,
          ux,
          uy,
          remainingDist,
          w.x - r,
          w.y - r,
          w.x + w.w + r,
          w.y + w.h + r
        );
        if (hit && (!bestHit || hit.t < bestHit.t)) {
          bestHit = hit;
        }
      }

      const startX = proj.x;
      const startY = proj.y;

      if (!bestHit) {
        const endX = startX + ux * remainingDist;
        const endY = startY + uy * remainingDist;
        segments.push({ x1: startX, y1: startY, x2: endX, y2: endY });
        proj.x = endX;
        proj.y = endY;
        remainingDist = 0;
      } else {
        const hitX = startX + ux * bestHit.t;
        const hitY = startY + uy * bestHit.t;
        segments.push({ x1: startX, y1: startY, x2: hitX, y2: hitY });

        // 沿法线微推离墙面，杜绝浮点粘墙
        proj.x = hitX + bestHit.nx * 0.25;
        proj.y = hitY + bestHit.ny * 0.25;

        // 镜面反射公式：v' = v - 2(v·n)n
        const dot = proj.vx * bestHit.nx + proj.vy * bestHit.ny;
        proj.vx -= 2 * dot * bestHit.nx;
        proj.vy -= 2 * dot * bestHit.ny;
        proj.angle = Math.atan2(proj.vy, proj.vx);

        proj.bounces = (proj.bounces || 0) + 1;
        bounces.push({ x: hitX, y: hitY, nx: bestHit.nx, ny: bestHit.ny });

        remainingDist -= bestHit.t;

        if (proj.maxBounces != null && proj.bounces > proj.maxBounces) {
          proj.expiredByBounce = true;
          break;
        }
      }
    }

    // 边界安全兜底，确保绝不飞出迷宫外框
    const minB = maze.pad + r;
    const maxX = maze.width - maze.pad - r;
    const maxY = maze.height - maze.pad - r;
    if (proj.x < minB) {
      proj.x = minB;
      proj.vx = Math.abs(proj.vx);
    } else if (proj.x > maxX) {
      proj.x = maxX;
      proj.vx = -Math.abs(proj.vx);
    }
    if (proj.y < minB) {
      proj.y = minB;
      proj.vy = Math.abs(proj.vy);
    } else if (proj.y > maxY) {
      proj.y = maxY;
      proj.vy = -Math.abs(proj.vy);
    }

    return { segments, bounces };
  }

  // 多段镜面反弹射线追踪（用于激光瞄准线、瞬发反弹激光、以及 AI 反弹射击预判）
  function castBounceRay(x, y, angle, maxBounces, maxLength, maze, tanks, options) {
    const opts = options || {};
    const ignoreTankId = opts.ignoreTankId != null ? opts.ignoreTankId : null;
    const allowSelfAfterBounce = opts.allowSelfAfterBounce !== false;
    const hitRadius = opts.tankRadius || TT.Config.TANK.radius;
    const stopOnTank = opts.stopOnTank !== false;
    const rayPad = opts.rayPad != null ? opts.rayPad : 0.6;

    if (
      !maze ||
      !maze.walls ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(angle) ||
      !Number.isFinite(maxLength) ||
      maxLength <= 0
    ) {
      const safeX = Number.isFinite(x) ? x : 0;
      const safeY = Number.isFinite(y) ? y : 0;
      return {
        points: [{ x: safeX, y: safeY }],
        bounces: [],
        hitTank: null,
        hitAtBounce: 0
      };
    }

    const safeMaxBounces = Number.isFinite(maxBounces)
      ? Math.max(0, Math.min(32, Math.floor(maxBounces)))
      : 0;
    const points = [{ x: x, y: y }];
    const bouncePoints = [];
    let curX = x;
    let curY = y;
    let dx = Math.cos(angle);
    let dy = Math.sin(angle);
    let remaining = maxLength;
    let bounceCount = 0;
    let guard = 0;
    const maxSteps = safeMaxBounces + 6;
    let hitTank = null;
    let hitAtBounce = 0;
    const walls = maze.walls;

    while (remaining > 1 && bounceCount <= safeMaxBounces && guard < maxSteps) {
      guard++;
      // 1. 先求射线与最近墙面的交点
      let bestWall = null;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const hit = raycastAABB(
          curX,
          curY,
          dx,
          dy,
          remaining,
          w.x - rayPad,
          w.y - rayPad,
          w.x + w.w + rayPad,
          w.y + w.h + rayPad
        );
        if (hit && (!bestWall || hit.t < bestWall.t)) {
          bestWall = hit;
        }
      }

      const segLen = bestWall ? bestWall.t : remaining;
      if (!Number.isFinite(segLen) || segLen < 0) break;
      const endX = curX + dx * segLen;
      const endY = curY + dy * segLen;
      if (!Number.isFinite(endX) || !Number.isFinite(endY)) break;

      // 2. 检测本段射线是否先命中坦克
      if (tanks && tanks.length > 0 && stopOnTank) {
        let bestTankT = Infinity;
        let bestTank = null;
        for (let i = 0; i < tanks.length; i++) {
          const t = tanks[i];
          if (!t.alive) continue;
          if (t.id === ignoreTankId && (bounceCount === 0 || !allowSelfAfterBounce)) continue;
          const hitT = segmentCircleIntersect(curX, curY, endX, endY, t.x, t.y, hitRadius);
          if (hitT !== null && hitT < bestTankT) {
            bestTankT = hitT;
            bestTank = t;
          }
        }
        if (bestTank) {
          const hx = curX + (endX - curX) * bestTankT;
          const hy = curY + (endY - curY) * bestTankT;
          if (Number.isFinite(hx) && Number.isFinite(hy)) {
            points.push({ x: hx, y: hy });
          }
          hitTank = bestTank;
          hitAtBounce = bounceCount;
          break;
        }
      }

      points.push({ x: endX, y: endY });

      if (!bestWall) break;

      bouncePoints.push({ x: endX, y: endY, nx: bestWall.nx, ny: bestWall.ny });
      remaining -= Math.max(bestWall.t, 0.25);
      bounceCount++;

      // 反射方向并微离墙面（防止退化法线导致除零产生 NaN）
      const dot = dx * bestWall.nx + dy * bestWall.ny;
      dx -= 2 * dot * bestWall.nx;
      dy -= 2 * dot * bestWall.ny;
      const dirLen = Math.hypot(dx, dy);
      if (!Number.isFinite(dirLen) || dirLen < 1e-8) break;
      const invLen = 1 / dirLen;
      dx *= invLen;
      dy *= invLen;

      curX = endX + bestWall.nx * 0.4;
      curY = endY + bestWall.ny * 0.4;
      if (!Number.isFinite(curX) || !Number.isFinite(curY)) break;
    }

    return {
      points: points,
      bounces: bouncePoints,
      hitTank: hitTank,
      hitAtBounce: hitAtBounce
    };
  }

  TT.Physics = {
    clamp: clamp,
    lerp: lerp,
    normalizeAngle: normalizeAngle,
    angleDiff: angleDiff,
    distSq: distSq,
    dist: dist,
    resolveCircleWalls: resolveCircleWalls,
    resolveTankPair: resolveTankPair,
    raycastAABB: raycastAABB,
    segmentCircleIntersect: segmentCircleIntersect,
    hasLineOfSight: hasLineOfSight,
    isPointInWall: isPointInWall,
    moveProjectileWithBounces: moveProjectileWithBounces,
    castBounceRay: castBounceRay
  };
})(window);
