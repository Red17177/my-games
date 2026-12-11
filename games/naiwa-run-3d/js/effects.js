/* 奶蛙快跑 · 3D 粒子与特效系统
 * - 漫天风雪粒子（随速度向前飘落）
 * - 踩雪飞溅雪沫 / 滑铲双侧犁雪雪浪 / 落地雪窝爆散雪团 / 冰面冰晶闪光
 * - 狂笑暴走：脚底灼热橙色光带（双轨动态发光丝带）+ 融雪蒸汽 + 魔性大笑震波环
 * - 震碎障碍 3D 飞散残骸池（雪人雪球/帽子/胡萝卜、圆木碎块）
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;

  var scene = null;
  var lowQuality = false;

  // 飘雪粒子
  var SNOW_COUNT = 260;
  var snowPts = null;
  var snowVel = null;

  // 通用物理粒子池（雪沫 / 冰晶 / 火星 / 蒸汽 / 碎块）
  var POOL_MAX = 220;
  var particles = [];
  var sharedGeom = {};
  var sharedMat = {};

  // 狂笑灼热橙色光带（左右脚各 1 条三角丝带）
  var TRAIL_SEGS = 22;
  var trails = [];

  // 狂笑扩散声波环
  var shockwaves = [];

  // 震碎飞散残骸
  var debrisList = [];

  function init(sc, opts) {
    scene = sc;
    lowQuality = !!(opts && opts.lowQuality);
    SNOW_COUNT = lowQuality ? 130 : 260;
    POOL_MAX = lowQuality ? 110 : 220;

    sharedGeom.cube = new THREE.BoxGeometry(1, 1, 1);
    sharedGeom.sphere = new THREE.DodecahedronGeometry(0.55, 0);
    sharedGeom.ring = new THREE.RingGeometry(0.80, 0.93, 32);
    sharedGeom.ring.rotateX(-Math.PI / 2);

    sharedMat.snow = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    sharedMat.ice = new THREE.MeshBasicMaterial({ color: 0xb6efff, transparent: true, opacity: 0.9 });
    sharedMat.fire = new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.95 });
    sharedMat.steam = new THREE.MeshBasicMaterial({ color: 0xfff5e8, transparent: true, opacity: 0.55 });
    sharedMat.wood = new THREE.MeshStandardMaterial({ color: 0x7b4e2d, roughness: 0.85 });
    sharedMat.carrot = new THREE.MeshStandardMaterial({ color: 0xff6e1a, roughness: 0.6 });
    sharedMat.hat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.7 });

    buildAmbientSnow();
    buildParticlePool();
    buildRageTrails();
  }

  function buildAmbientSnow() {
    var pos = new Float32Array(SNOW_COUNT * 3);
    snowVel = new Float32Array(SNOW_COUNT * 3);
    for (var i = 0; i < SNOW_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = Math.random() * 12;
      pos[i * 3 + 2] = -Math.random() * 44 + 8;
      snowVel[i * 3] = (Math.random() - 0.5) * 1.4;
      snowVel[i * 3 + 1] = -(1.4 + Math.random() * 1.8);
      snowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var m = new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.82, depthWrite: false });
    snowPts = new THREE.Points(g, m);
    snowPts.frustumCulled = false;
    scene.add(snowPts);
  }

  function buildParticlePool() {
    particles.length = 0;
    for (var i = 0; i < POOL_MAX; i++) {
      var mesh = new THREE.Mesh(sharedGeom.sphere, sharedMat.snow);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      particles.push({
        mesh: mesh, active: false,
        vx: 0, vy: 0, vz: 0, grav: 18,
        life: 0, maxLife: 0.5, s0: 0.1, s1: 0.01, spin: 0
      });
    }
  }

  function createTrailRibbon() {
    var vCount = TRAIL_SEGS * 2;
    var pos = new Float32Array(vCount * 3);
    var col = new Float32Array(vCount * 3);
    var idx = [];
    for (var i = 0; i < TRAIL_SEGS - 1; i++) {
      var a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setIndex(idx);
    var mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    var pts = [];
    for (var j = 0; j < TRAIL_SEGS; j++) pts.push({ x: 0, y: 0.05, z: 0 });
    return { mesh: mesh, geom: geom, pos: pos, col: col, pts: pts, active: false };
  }

  function buildRageTrails() {
    trails = [createTrailRibbon(), createTrailRibbon()];
  }

  function spawnParticle(x, y, z, vx, vy, vz, life, s0, s1, grav, matKey) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!p.active) {
        p.active = true;
        p.mesh.material = sharedMat[matKey || 'snow'];
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(s0);
        p.mesh.visible = true;
        p.vx = vx; p.vy = vy; p.vz = vz;
        p.grav = grav;
        p.life = life; p.maxLife = life;
        p.s0 = s0; p.s1 = s1;
        p.spin = (Math.random() - 0.5) * 9;
        return;
      }
    }
  }

  function burstSnow(x, y, z, count, spread, upVel, matKey) {
    var n = lowQuality ? Math.max(2, Math.floor(count * 0.5)) : count;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (0.3 + Math.random() * 0.7) * spread;
      spawnParticle(
        x + (Math.random() - 0.5) * 0.2,
        y + Math.random() * 0.12,
        z + (Math.random() - 0.5) * 0.2,
        Math.cos(ang) * spd,
        upVel * (0.5 + Math.random() * 0.8),
        Math.sin(ang) * spd + 1.5,
        0.34 + Math.random() * 0.26,
        0.09 + Math.random() * 0.08,
        0.01,
        22,
        matKey || 'snow'
      );
    }
  }

  function emitStep(x, z, terrain, isRage) {
    if (isRage) {
      burstSnow(x, 0.06, z, 5, 2.2, 3.0, 'fire');
      burstSnow(x, 0.12, z, 4, 1.5, 2.2, 'steam');
      return;
    }
    if (terrain === 'deep') {
      burstSnow(x, 0.08, z, 11, 2.6, 3.6, 'snow');
    } else if (terrain === 'ice') {
      burstSnow(x, 0.05, z, 5, 2.0, 2.2, 'ice');
    } else if (terrain === 'snow') {
      burstSnow(x, 0.05, z, 4, 1.6, 2.1, 'snow');
    }
  }

  function emitLand(x, z, terrain, heavy, isRage) {
    if (isRage) {
      burstSnow(x, 0.08, z, 14, 4.2, 4.8, 'fire');
      burstSnow(x, 0.14, z, 8, 2.5, 3.0, 'steam');
    } else {
      var n = terrain === 'deep' ? (heavy ? 24 : 16) : (heavy ? 14 : 9);
      burstSnow(x, 0.08, z, n, heavy ? 4.4 : 3.2, heavy ? 5.2 : 3.8, terrain === 'ice' ? 'ice' : 'snow');
    }
  }

  function emitSlide(x, z, terrain, isRage) {
    // 滑铲双侧飞溅犁雪雪浪
    var mat = isRage ? 'fire' : (terrain === 'ice' ? 'ice' : 'snow');
    [-1, 1].forEach(function (sx) {
      spawnParticle(
        x + sx * (0.34 + Math.random() * 0.15),
        0.08,
        z + 0.15,
        sx * (2.6 + Math.random() * 2.2),
        2.4 + Math.random() * 2.0,
        2.0 + Math.random() * 2.0,
        0.35 + Math.random() * 0.2,
        terrain === 'deep' ? 0.16 : 0.11,
        0.02,
        20,
        mat
      );
    });
    if (isRage) {
      spawnParticle(x, 0.14, z, (Math.random() - 0.5) * 1.4, 2.2, 1.0, 0.45, 0.16, 0.03, -2, 'steam');
    }
  }

  function spawnShockwave(x, z, maxScale) {
    var mat = new THREE.MeshBasicMaterial({
      color: 0xff7315,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      depthWrite: false
    });
    var m = new THREE.Mesh(sharedGeom.ring, mat);
    m.position.set(x, 0.16, z);
    m.scale.setScalar(0.5);
    scene.add(m);
    shockwaves.push({ mesh: m, mat: mat, life: 0.48, maxLife: 0.48, maxScale: maxScale || 6.5 });
  }

  function spawnSmashDebris(x, y, z, kind) {
    var pieces = kind === 'snowman'
      ? [
          { mat: 'snow', s: [0.42, 0.42, 0.42], geom: 'sphere' },
          { mat: 'snow', s: [0.3, 0.3, 0.3], geom: 'sphere' },
          { mat: 'hat', s: [0.28, 0.16, 0.28], geom: 'cube' },
          { mat: 'carrot', s: [0.1, 0.1, 0.32], geom: 'cube' }
        ]
      : [
          { mat: 'wood', s: [0.45, 0.24, 0.24], geom: 'cube' },
          { mat: 'wood', s: [0.35, 0.22, 0.22], geom: 'cube' },
          { mat: 'wood', s: [0.3, 0.2, 0.2], geom: 'cube' },
          { mat: 'snow', s: [0.25, 0.14, 0.25], geom: 'sphere' }
        ];
    pieces.forEach(function (cfg, i) {
      var m = new THREE.Mesh(sharedGeom[cfg.geom], sharedMat[cfg.mat]);
      m.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.35 + i * 0.14, z);
      m.scale.set(cfg.s[0], cfg.s[1], cfg.s[2]);
      m.castShadow = !lowQuality;
      scene.add(m);
      var dir = (i % 2 === 0 ? 1 : -1) * (3.5 + Math.random() * 4.5);
      debrisList.push({
        mesh: m,
        vx: dir,
        vy: 6.5 + Math.random() * 5.0,
        vz: -8 - Math.random() * 9,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.95
      });
    });
    burstSnow(x, y + 0.3, z, 12, 4.2, 5.2, 'fire');
  }

  // 更新脚底灼热橙色光带
  function updateTrails(isRage, footL, footR, dt) {
    var feet = [footL, footR];
    for (var i = 0; i < 2; i++) {
      var tr = trails[i];
      if (!isRage || !feet[i]) {
        if (tr.active) {
          tr.active = false;
          tr.mesh.visible = false;
        }
        continue;
      }
      var f = feet[i];
      if (!tr.active) {
        tr.active = true;
        tr.mesh.visible = true;
        for (var k = 0; k < TRAIL_SEGS; k++) {
          tr.pts[k].x = f.x;
          tr.pts[k].y = Math.max(0.085, f.y + 0.03);
          tr.pts[k].z = f.z;
        }
      } else {
        for (var j = TRAIL_SEGS - 1; j > 0; j--) {
          tr.pts[j].x = tr.pts[j - 1].x;
          tr.pts[j].y = tr.pts[j - 1].y;
          tr.pts[j].z = tr.pts[j - 1].z;
        }
        tr.pts[0].x = f.x;
        tr.pts[0].y = Math.max(0.085, f.y + 0.03);
        tr.pts[0].z = f.z;
      }

      var pos = tr.pos, col = tr.col;
      for (var s = 0; s < TRAIL_SEGS; s++) {
        var u = 1 - s / (TRAIL_SEGS - 1);
        var halfW = 0.22 * u + 0.02;
        var p = tr.pts[s];
        var vIdx = s * 6;
        pos[vIdx] = p.x - halfW; pos[vIdx + 1] = p.y; pos[vIdx + 2] = p.z;
        pos[vIdx + 3] = p.x + halfW; pos[vIdx + 4] = p.y; pos[vIdx + 5] = p.z;
        // 鲜明炽热橙金光带（白雪背景上依然清晰醒目）
        var r = 1.0;
        var g = 0.24 + 0.62 * u;
        var b = 0.04 * u;
        col[vIdx] = r; col[vIdx + 1] = g; col[vIdx + 2] = b;
        col[vIdx + 3] = r; col[vIdx + 4] = g; col[vIdx + 5] = b;
      }
      tr.geom.attributes.position.needsUpdate = true;
      tr.geom.attributes.color.needsUpdate = true;
    }
    if (isRage && Math.random() < dt * 45 && footL && footR) {
      var pick = Math.random() < 0.5 ? footL : footR;
      spawnParticle(
        pick.x + (Math.random() - 0.5) * 0.2,
        Math.max(0.06, pick.y),
        pick.z + 0.1,
        (Math.random() - 0.5) * 1.4,
        1.5 + Math.random() * 2.2,
        2.5,
        0.32,
        0.09,
        0.01,
        -2,
        'fire'
      );
    }
  }

  function update(dt, playerX, playerZ, speed) {
    // 飘雪跟随玩家Z轴窗口循环
    if (snowPts) {
      var pos = snowPts.geometry.attributes.position.array;
      for (var i = 0; i < SNOW_COUNT; i++) {
        var idx = i * 3;
        pos[idx] += snowVel[idx] * dt;
        pos[idx + 1] += snowVel[idx + 1] * dt;
        pos[idx + 2] += (snowVel[idx + 2] + speed * 0.12) * dt;
        if (pos[idx + 1] < 0) pos[idx + 1] = 11 + Math.random() * 2;
        if (pos[idx] < playerX - 14) pos[idx] += 28;
        if (pos[idx] > playerX + 14) pos[idx] -= 28;
        if (pos[idx + 2] > playerZ + 10) pos[idx + 2] -= 52;
        if (pos[idx + 2] < playerZ - 42) pos[idx + 2] += 52;
      }
      snowPts.geometry.attributes.position.needsUpdate = true;
    }

    // 通用粒子更新
    for (var j = 0; j < particles.length; j++) {
      var p = particles[j];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.grav * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.02) { p.mesh.position.y = 0.02; p.vy *= -0.2; }
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      var ratio = p.life / p.maxLife;
      var sc = p.s1 + (p.s0 - p.s1) * ratio;
      p.mesh.scale.setScalar(sc);
    }

    // 震波环
    for (var k = shockwaves.length - 1; k >= 0; k--) {
      var sw = shockwaves[k];
      sw.life -= dt;
      if (sw.life <= 0) {
        scene.remove(sw.mesh);
        sw.mat.dispose();
        shockwaves.splice(k, 1);
        continue;
      }
      var prog = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.5 + prog * sw.maxScale);
      sw.mat.opacity = (1 - prog) * 0.75;
    }

    // 震碎残骸
    for (var d = debrisList.length - 1; d >= 0; d--) {
      var db = debrisList[d];
      db.life -= dt;
      if (db.life <= 0) {
        scene.remove(db.mesh);
        debrisList.splice(d, 1);
        continue;
      }
      db.vy -= 26 * dt;
      db.mesh.position.x += db.vx * dt;
      db.mesh.position.y += db.vy * dt;
      db.mesh.position.z += db.vz * dt;
      db.mesh.rotation.x += db.rx * dt;
      db.mesh.rotation.y += db.ry * dt;
      if (db.life < 0.25) db.mesh.scale.multiplyScalar(0.9);
    }
  }

  function clearRunEffects() {
    for (var i = 0; i < particles.length; i++) {
      particles[i].active = false;
      particles[i].mesh.visible = false;
    }
    for (var k = shockwaves.length - 1; k >= 0; k--) {
      scene.remove(shockwaves[k].mesh);
      shockwaves[k].mat.dispose();
    }
    shockwaves.length = 0;
    for (var d = debrisList.length - 1; d >= 0; d--) {
      scene.remove(debrisList[d].mesh);
    }
    debrisList.length = 0;
    updateTrails(false, null, null, 0);
  }

  SR.Effects = {
    init: init,
    emitStep: emitStep,
    emitLand: emitLand,
    emitSlide: emitSlide,
    burstSnow: burstSnow,
    spawnShockwave: spawnShockwave,
    spawnSmashDebris: spawnSmashDebris,
    updateTrails: updateTrails,
    update: update,
    clearRunEffects: clearRunEffects
  };
})(window);
