(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // 青青河中心线 X(z)：S 型蜿蜒，z = 0 处严格过原点对齐吊桥
  function getRiverCenterX(z) {
    return Math.sin(z * 0.022) * 14.5 + Math.sin(z * 0.009) * 5.0;
  }

  function getRiverHalfWidth(z) {
    return 8.6 + Math.sin(z * 0.031 + 0.7) * 1.4;
  }

  function getTerrainHeight(x, z) {
    var h = Math.sin(x * 0.024) * Math.cos(z * 0.022) * 1.15 +
            Math.sin((x + z) * 0.015) * 0.85;

    // 西岸羊村平缓台地（Step 2/3 所有建筑零悬空）
    var vdx = (x - (-76)) / 56;
    var vdz = (z - 2) / 64;
    var vDist = Math.sqrt(vdx * vdx + vdz * vdz);
    var villageFlat = 1 - smoothstep(0.76, 1.14, vDist);
    h = h * (1 - villageFlat) + 0.55 * villageFlat;

    // 东岸狼堡崖坡抬升 + 狼堡平整孤崖台地（Y = 5.4m，保证城堡大厅室内地板零穿模）
    var cliffFactor = smoothstep(64, 84, x) * (1 - smoothstep(26, 56, Math.abs(z)));
    h += cliffFactor * 4.4;

    var wdx = (x - 103) / 22;
    var wdz = z / 20;
    var wDist = Math.sqrt(wdx * wdx + wdz * wdz);
    var wolfFlat = 1 - smoothstep(0.72, 1.15, wDist);
    h = h * (1 - wolfFlat) + 5.4 * wolfFlat;

    // 狼堡前方护城沟下切（X = 77 ~ 85, |Z| < 18，由铁链吊桥跨越）
    var moatX = 1 - smoothstep(1.2, 4.4, Math.abs(x - 81));
    var moatZ = 1 - smoothstep(14, 21, Math.abs(z));
    h -= moatX * moatZ * 3.1;

    // 北山坡大风车丘陵 (-42, -84)
    var hdx = x - (-42);
    var hdz = z - (-84);
    var hillDist = Math.sqrt(hdx * hdx + hdz * hdz);
    h += (1 - smoothstep(8, 34, hillDist)) * 5.3;

    // 桥头引道整平
    var approachL = 1 - smoothstep(4, 14, Math.hypot(x + 14.5, z));
    var approachR = 1 - smoothstep(4, 14, Math.hypot(x - 14.5, z));
    var approach = Math.max(approachL, approachR);
    h = h * (1 - approach) + 0.65 * approach;

    // 青青河河槽下切
    var rx = getRiverCenterX(z);
    var rHalf = getRiverHalfWidth(z);
    var distToRiver = Math.abs(x - rx);
    var riverCut = 1 - smoothstep(rHalf * 0.55, rHalf + 4.5, distToRiver);
    h = h * (1 - riverCut) - 2.4 * riverCut;

    // 地图极外缘自然隆起
    var edgeDist = Math.max(Math.abs(x), Math.abs(z));
    var edgeRise = smoothstep(152, 198, edgeDist);
    h += edgeRise * 12.0;

    return h;
  }

  function getBridgeHeight(x, z) {
    var b = QQG.CONFIG.bridge;
    if (x >= b.xMin && x <= b.xMax && Math.abs(z) <= b.halfWidth) {
      var u = (x - b.xMin) / (b.xMax - b.xMin);
      var arch = Math.sin(u * Math.PI) * b.archHeight;
      return b.baseY + arch;
    }
    // Step 4：狼堡铁链吊桥通行面（X = 75.5 ~ 87.5, |Z| <= 2.65）
    if (x >= 75.5 && x <= 87.5 && Math.abs(z) <= 2.65) {
      var wu = clamp((x - 75.5) / (87.5 - 75.5), 0, 1);
      var startY = 4.25;
      var endY = 5.46;
      return startY + (endY - startY) * wu + Math.sin(wu * Math.PI) * 0.16;
    }
    return null;
  }

  var _boxes = [];
  var _obbs = [];
  var _cylinders = [];
  var _surfaces = [];
  var _rotSurfaces = [];

  function addSurface(minX, maxX, minZ, maxZ, y0, y1, axis, tag) {
    _surfaces.push({
      minX: minX, maxX: maxX,
      minZ: minZ, maxZ: maxZ,
      y0: y0,
      y1: y1 !== undefined ? y1 : y0,
      axis: axis || 'flat',
      tag: tag || ''
    });
  }

  function addRotatedSurface(cx, cz, rotY, lxMin, lxMax, lzMin, lzMax, y0, y1, axis, tag) {
    _rotSurfaces.push({
      cx: cx, cz: cz,
      c: Math.cos(rotY), s: Math.sin(rotY),
      lxMin: lxMin, lxMax: lxMax,
      lzMin: lzMin, lzMax: lzMax,
      y0: y0,
      y1: y1 !== undefined ? y1 : y0,
      axis: axis || 'flat',
      tag: tag || ''
    });
  }

  function getWalkableHeight(x, z, currentY) {
    var bh = getBridgeHeight(x, z);
    var th = getTerrainHeight(x, z);
    var bestY = bh !== null ? Math.max(bh, th) : th;
    var stepTol = 1.45;

    for (var i = 0; i < _surfaces.length; i++) {
      var s = _surfaces[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      var sy = s.y0;
      if (s.axis === 'x') {
        var ux = clamp((x - s.minX) / Math.max(0.001, s.maxX - s.minX), 0, 1);
        sy = s.y0 + (s.y1 - s.y0) * ux;
      } else if (s.axis === 'z') {
        var uz = clamp((z - s.minZ) / Math.max(0.001, s.maxZ - s.minZ), 0, 1);
        sy = s.y0 + (s.y1 - s.y0) * uz;
      }
      if (currentY === undefined || sy <= currentY + stepTol) {
        if (sy > bestY) bestY = sy;
      }
    }

    for (var r = 0; r < _rotSurfaces.length; r++) {
      var rs = _rotSurfaces[r];
      var rdx = x - rs.cx;
      var rdz = z - rs.cz;
      var lx = rdx * rs.c - rdz * rs.s;
      var lz = rdx * rs.s + rdz * rs.c;
      if (lx < rs.lxMin || lx > rs.lxMax || lz < rs.lzMin || lz > rs.lzMax) continue;
      var rsy = rs.y0;
      if (rs.axis === 'x') {
        var rux = clamp((lx - rs.lxMin) / Math.max(0.001, rs.lxMax - rs.lxMin), 0, 1);
        rsy = rs.y0 + (rs.y1 - rs.y0) * rux;
      } else if (rs.axis === 'z') {
        var ruz = clamp((lz - rs.lzMin) / Math.max(0.001, rs.lzMax - rs.lzMin), 0, 1);
        rsy = rs.y0 + (rs.y1 - rs.y0) * ruz;
      }
      if (currentY === undefined || rsy <= currentY + stepTol) {
        if (rsy > bestY) bestY = rsy;
      }
    }
    return bestY;
  }

  function isInRiverWater(x, z) {
    if (getBridgeHeight(x, z) !== null) return false;
    // 允许走上青青河西岸钓鱼小码头（X = -3.8 ~ +2.1, Z = 26.5 ~ 29.5）
    if (x >= -3.8 && x <= 2.1 && z >= 26.5 && z <= 29.5) return false;
    var rx = getRiverCenterX(z);
    var rHalf = getRiverHalfWidth(z);
    return Math.abs(x - rx) < (rHalf - 0.6);
  }

  function addBox(minX, maxX, minY, maxY, minZ, maxZ, tag) {
    _boxes.push({
      minX: minX, maxX: maxX,
      minY: minY, maxY: maxY,
      minZ: minZ, maxZ: maxZ,
      tag: tag || '',
      enabled: true
    });
  }

  function addRotatedBox(cx, cz, rotY, lxMin, lxMax, lzMin, lzMax, minY, maxY, tag) {
    _obbs.push({
      cx: cx, cz: cz,
      c: Math.cos(rotY), s: Math.sin(rotY),
      lxMin: lxMin, lxMax: lxMax,
      lzMin: lzMin, lzMax: lzMax,
      minY: minY, maxY: maxY,
      tag: tag || '',
      enabled: true
    });
  }

  // 空心圆柱围墙碰撞体（在局部 +Z 方向留出精确门洞，适用于慢羊羊实验室、羊村食堂等圆形可入内建筑）
  function addCylindricalWall(cx, cz, rotY, radius, wallThick, minY, maxY, doorHalfWidth, segments, tag) {
    var segs = segments || 16;
    var doorAng = doorHalfWidth > 0 ? Math.asin(clamp(doorHalfWidth / Math.max(0.1, radius), 0, 0.92)) : 0;
    var aStart = doorAng;
    var aEnd = Math.PI * 2 - doorAng;
    var da = (aEnd - aStart) / segs;
    var chordHalf = radius * Math.sin(da * 0.5) + 0.08;
    var halfThick = wallThick * 0.5;
    var cg = Math.cos(rotY);
    var sg = Math.sin(rotY);

    for (var i = 0; i < segs; i++) {
      var am = aStart + (i + 0.5) * da;
      var lx = Math.sin(am) * radius;
      var lz = Math.cos(am) * radius;
      var wx = cx + lx * cg + lz * sg;
      var wz = cz - lx * sg + lz * cg;
      addRotatedBox(wx, wz, rotY + am, -chordHalf, chordHalf, -halfThick, halfThick, minY, maxY, tag);
    }
  }

  function addCylinder(cx, cz, radius, minY, maxY, tag) {
    _cylinders.push({
      cx: cx, cz: cz, radius: radius,
      minY: minY, maxY: maxY,
      tag: tag || '',
      enabled: true
    });
  }

  function setColliderEnabled(tag, enabled) {
    var flag = !!enabled;
    for (var i = 0; i < _boxes.length; i++) {
      if (_boxes[i].tag === tag) _boxes[i].enabled = flag;
    }
    for (var k = 0; k < _obbs.length; k++) {
      if (_obbs[k].tag === tag) _obbs[k].enabled = flag;
    }
    for (var j = 0; j < _cylinders.length; j++) {
      if (_cylinders[j].tag === tag) _cylinders[j].enabled = flag;
    }
  }

  function resolveHorizontal(prevX, prevZ, nextX, nextZ, yFeet, radius, isFlying) {
    var bound = QQG.CONFIG.playBound;
    var x = clamp(nextX, -bound, bound);
    var z = clamp(nextZ, -bound, bound);

    if (!isFlying) {
      if (isInRiverWater(x, z)) {
        if (!isInRiverWater(x, prevZ)) {
          z = prevZ;
        } else if (!isInRiverWater(prevX, z)) {
          x = prevX;
        } else {
          x = prevX;
          z = prevZ;
        }
      }
      var b = QQG.CONFIG.bridge;
      if (prevX > b.xMin + 1.0 && prevX < b.xMax - 1.0 && Math.abs(prevZ) <= b.halfWidth) {
        var safeHalf = b.halfWidth - radius * 0.8;
        if (Math.abs(z) > safeHalf) {
          z = clamp(z, -safeHalf, safeHalf);
        }
      }
      if (prevX > 76.2 && prevX < 86.8 && Math.abs(prevZ) <= 2.65) {
        var wSafe = 2.65 - radius * 0.8;
        if (Math.abs(z) > wSafe) {
          z = clamp(z, -wSafe, wSafe);
        }
      }
    }

    var yHead = yFeet + QQG.CONFIG.eyeHeight;
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < _boxes.length; i++) {
        var box = _boxes[i];
        if (!box.enabled) continue;
        if (yHead <= box.minY + 0.05 || yFeet >= box.maxY - 0.05) continue;
        var closestX = clamp(x, box.minX, box.maxX);
        var closestZ = clamp(z, box.minZ, box.maxZ);
        var dx = x - closestX;
        var dz = z - closestZ;
        var distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq > 1e-6) {
            var dist = Math.sqrt(distSq);
            var push = radius - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            x = prevX;
            z = prevZ;
          }
        }
      }

      for (var k = 0; k < _obbs.length; k++) {
        var obb = _obbs[k];
        if (!obb.enabled) continue;
        if (yHead <= obb.minY + 0.05 || yFeet >= obb.maxY - 0.05) continue;
        var odx = x - obb.cx;
        var odz = z - obb.cz;
        var olx = odx * obb.c - odz * obb.s;
        var olz = odx * obb.s + odz * obb.c;
        var oclx = clamp(olx, obb.lxMin, obb.lxMax);
        var oclz = clamp(olz, obb.lzMin, obb.lzMax);
        var dlx = olx - oclx;
        var dlz = olz - oclz;
        var oDistSq = dlx * dlx + dlz * dlz;
        if (oDistSq < radius * radius) {
          if (oDistSq > 1e-6) {
            var oDist = Math.sqrt(oDistSq);
            var oPush = radius - oDist;
            olx += (dlx / oDist) * oPush;
            olz += (dlz / oDist) * oPush;
            x = obb.cx + olx * obb.c + olz * obb.s;
            z = obb.cz - olx * obb.s + olz * obb.c;
          } else {
            // 位于 OBB 内部时沿最近法线推出，防止卡死
            var dLeft = Math.abs(olx - obb.lxMin);
            var dRight = Math.abs(obb.lxMax - olx);
            var dBack = Math.abs(olz - obb.lzMin);
            var dFront = Math.abs(obb.lzMax - olz);
            var m = Math.min(dLeft, dRight, dBack, dFront);
            if (m === dLeft) olx = obb.lxMin - radius;
            else if (m === dRight) olx = obb.lxMax + radius;
            else if (m === dBack) olz = obb.lzMin - radius;
            else olz = obb.lzMax + radius;
            x = obb.cx + olx * obb.c + olz * obb.s;
            z = obb.cz - olx * obb.s + olz * obb.c;
          }
        }
      }

      for (var j = 0; j < _cylinders.length; j++) {
        var cyl = _cylinders[j];
        if (!cyl.enabled) continue;
        if (yHead <= cyl.minY + 0.05 || yFeet >= cyl.maxY - 0.05) continue;
        var cdx = x - cyl.cx;
        var cdz = z - cyl.cz;
        var minD = radius + cyl.radius;
        var cDistSq = cdx * cdx + cdz * cdz;
        if (cDistSq < minD * minD && cDistSq > 1e-6) {
          var cDist = Math.sqrt(cDistSq);
          var cPush = minD - cDist;
          x += (cdx / cDist) * cPush;
          z += (cdz / cDist) * cPush;
        }
      }
    }

    return { x: x, z: z };
  }

  function getZoneInfo(x, z, y) {
    var b = QQG.CONFIG.bridge;
    if (x >= b.xMin && x <= b.xMax && Math.abs(z) <= b.halfWidth) {
      return { id: 'river', name: '青青河木板吊桥', dot: '#3bb7e8' };
    }
    if (x >= 75.5 && x <= 87.5 && Math.abs(z) <= 2.9) {
      return { id: 'wolf', name: '狼堡铁链吊桥', dot: '#d85b9a' };
    }
    if (x >= 88 && x <= 116 && Math.abs(z) <= 14) {
      var relY = (y !== undefined ? y : 5.4) - 5.4;
      if (relY >= 24.5) return { id: 'wolf', name: '狼堡天台 · 双瞭望塔', dot: '#ff70a6' };
      if (relY >= 18.0) return { id: 'wolf', name: '狼堡 4F · 发明机库', dot: '#b07cff' };
      if (relY >= 11.5) return { id: 'wolf', name: '狼堡 3F · 小灰灰房间', dot: '#68c8ff' };
      if (relY >= 5.2) return { id: 'wolf', name: '狼堡 2F · 红太狼卧室与大阳台', dot: '#ff5c93' };
      if (z > 3.2) return { id: 'wolf', name: '狼堡 1F · 灰太狼实验室', dot: '#b07cff' };
      return { id: 'wolf', name: '狼堡 1F · 大厅与煮羊锅', dot: '#e05288' };
    }
    // Step 5 外围景点精确识别
    if (Math.hypot(x + 42, z + 84) < 22) {
      return { id: 'river', name: '北山坡大风车丘陵', dot: '#ffd447' };
    }
    if (Math.hypot(x + 32, z - 44) < 14) {
      return { id: 'sheep', name: '森林野餐空地', dot: '#ff8a5c' };
    }
    if (Math.hypot(x + 2, z - 28) < 11) {
      return { id: 'river', name: '青青河钓鱼小码头', dot: '#3bb7e8' };
    }
    if (Math.hypot(x + 24.6, z) < 10) {
      return { id: 'sheep', name: '羊村大门与哨塔', dot: '#77e86b' };
    }

    var vb = QQG.CONFIG.villageBounds;
    var norm = Math.pow((x - vb.cx) / vb.rx, 2) + Math.pow((z - vb.cz) / vb.rz, 2);
    if (norm <= 1.04) {
      if (Math.hypot(x + 47, z - 22) < 12) return { id: 'sheep', name: '慢羊羊村长实验室', dot: '#52f2c8' };
      if (Math.hypot(x + 96, z - 4) < 12) return { id: 'sheep', name: '羊村食堂', dot: '#ffa726' };
      if (x > -38 && Math.abs(z) < 18) return { id: 'sheep', name: '羊村大门与哨塔', dot: '#77e86b' };
      if (x < -86 && z < -12 && z > -34) return { id: 'sheep', name: '大肥羊学校运动场', dot: '#ffd447' };
      if (z < -12) return { id: 'sheep', name: '大肥羊学校', dot: '#ff8a5c' };
      if (z > 16) return { id: 'sheep', name: '小羊特色住宅区', dot: '#77e86b' };
      return { id: 'sheep', name: '羊村中央庆典广场', dot: '#77e86b' };
    }
    if (x > 70) return { id: 'wolf', name: '灰太狼城堡领地', dot: '#d85b9a' };
    if (x > 26) return { id: 'wolf', name: '魔鬼森林荒林带', dot: '#a07be8' };
    if (x < -130) return { id: 'sheep', name: '迷之森林西缘', dot: '#66d19e' };
    return { id: 'river', name: '青青草原河谷花海', dot: '#77e86b' };
  }

  QQG.Collision = {
    clamp: clamp,
    smoothstep: smoothstep,
    getRiverCenterX: getRiverCenterX,
    getRiverHalfWidth: getRiverHalfWidth,
    getTerrainHeight: getTerrainHeight,
    getBridgeHeight: getBridgeHeight,
    getWalkableHeight: getWalkableHeight,
    isInRiverWater: isInRiverWater,
    addSurface: addSurface,
    addRotatedSurface: addRotatedSurface,
    addBox: addBox,
    addRotatedBox: addRotatedBox,
    addCylindricalWall: addCylindricalWall,
    addCylinder: addCylinder,
    setColliderEnabled: setColliderEnabled,
    resolveHorizontal: resolveHorizontal,
    getZoneInfo: getZoneInfo
  };
})(window);
