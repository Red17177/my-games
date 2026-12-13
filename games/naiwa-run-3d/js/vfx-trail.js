/* 奶蛙快跑 · 狂笑加速多层拖尾特效模块 (SR.LaughTrailVFX)
 * ------------------------------------------------------------------
 * 4 层协同视觉演出（纯原生 JS / Three.js r128 / 手机端稳 60 帧）：
 *   1. 双层流光体积丝带（Dynamic Ribbon Trail）：
 *      预分配 BufferGeometry（position/color 动态刷新），左右各 1 组
 *      「内芯鎏金白亮带 + 外层暖橙琥珀半透明气流带」，AdditiveBlending + depthWrite:false，
 *      随奔跑波浪轻摆、变道自动划出倾斜 S 型弧线，尾部丝滑渐隐收尖。
 *   2. 笑声节奏音浪光环（Sonic Laugh Rings）：
 *      每 ~0.22s 释放一枚倾斜柔光金环（RingGeometry 对象池复用），向后退飞并平滑放大淡出；
 *      开启狂笑瞬间触发双环爆发冲击波。
 *   3. 三类轻量池化粒子（InstancedMesh 对象池，每类仅 1 次 Draw Call）：
 *      高速白色/淡金风速线 + 跳跃闪烁暖金火星 + 脚底融雪淡蓝冰晶碎屑。
 *   4. 氛围联动钩子：
 *      SR.LaughTrailVFX.init(scene[, opts])
 *      SR.LaughTrailVFX.update(dt, { pos, laneVel, speed, isLaughing, isVineSwinging })
 *      SR.LaughTrailVFX.reset()
 *      SR.LaughTrailVFX.getCameraFovBoost()   // 平滑返回 0 ~ +10 度广角推背感
 *
 * 性能铁律：运行期 update() 零 new THREE.* / 零数组对象分配，全量几何体与材质复用。
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};

  // ------------------------------------------------------------------
  // 内部常量与配置
  // ------------------------------------------------------------------
  var SAMPLE_INTERVAL = 0.015;   // 丝带采样步长（秒），跨 60/120Hz 保持一致拖尾长度
  var RING_INTERVAL = 0.22;      // 笑声节奏音浪光环间隔（秒）
  var MAX_FOV_BOOST = 10.0;      // 最大镜头广角推背增量（度）
  var BASE_FOV_TARGET = 8.9;     // 狂笑持续态稳定广角增量（度）

  // 质量自适应上限（移动端默认轻量，高帧率无压力）
  var LIMITS_HIGH = {
    ribbonSegs: 28,
    rings: 10,
    windLines: 36,
    sparks: 56,
    snowShards: 44
  };
  var LIMITS_LOW = {
    ribbonSegs: 20,
    rings: 7,
    windLines: 20,
    sparks: 32,
    snowShards: 24
  };

  // ------------------------------------------------------------------
  // 模块运行状态（全量预分配，update 零分配）
  // ------------------------------------------------------------------
  var THREE = null;
  var scene = null;
  var rootGroup = null;
  var initialized = false;
  var lowQuality = false;
  var limits = LIMITS_HIGH;

  // 共享纹理与几何体
  var texRibbonCore = null;
  var texRibbonAura = null;
  var texSonicRing = null;
  var sharedRingGeom = null;
  var sharedWindGeom = null;
  var sharedSparkGeom = null;
  var sharedSnowGeom = null;

  // Layer 1: 双层流光体积丝带（左/右合并为 1 个外层 Mesh + 1 个内芯 Mesh，共 2 Draw Calls）
  var outerRibbonMesh = null;
  var innerRibbonMesh = null;
  var outerPosArr = null;
  var outerColArr = null;
  var innerPosArr = null;
  var innerColArr = null;
  var outerPosAttr = null;
  var outerColAttr = null;
  var innerPosAttr = null;
  var innerColAttr = null;
  var ribbonSides = [null, null]; // [0]: 左侧(-1), [1]: 右侧(+1)
  var ribbonActive = false;
  var ribbonEmitAlpha = 0;
  var sampleAccum = 0;

  // Layer 2: 笑声节奏音浪光环池
  var ringPool = [];
  var ringActiveCount = 0;
  var ringTimer = 0;
  var ringPulseIndex = 0;

  // Layer 3: 三类 InstancedMesh 粒子池
  var windMesh = null;
  var windPool = [];
  var windActiveCount = 0;
  var windDirty = false;
  var windEmitAccum = 0;

  var sparkMesh = null;
  var sparkPool = [];
  var sparkActiveCount = 0;
  var sparkDirty = false;
  var sparkEmitAccum = 0;

  var snowMesh = null;
  var snowPool = [];
  var snowActiveCount = 0;
  var snowDirty = false;
  var snowEmitAccum = 0;

  // Layer 4: 氛围状态与 FOV 推背感
  var prevLaughing = false;
  var elapsedTime = 0;
  var laughElapsed = 0;
  var fovBoost = 0;
  var fovBurstImpulse = 0;
  var lastAnchorX = 0;
  var lastAnchorY = 0;
  var lastAnchorZ = 0;
  var hasLastAnchor = false;

  // 复用的临时数学对象（init 时创建，严禁 update 中 new）
  var _mat4 = null;
  var _zeroMat = null;
  var _posVec = null;
  var _scaleVec = null;
  var _euler = null;
  var _quat = null;
  var _color = null;

  // ------------------------------------------------------------------
  // 数学与环境辅助
  // ------------------------------------------------------------------
  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function detectLowQuality(opts) {
    if (opts && typeof opts.lowQuality === 'boolean') {
      return opts.lowQuality;
    }
    var nav = global.navigator || {};
    var ua = nav.userAgent || '';
    var cores = nav.hardwareConcurrency || 4;
    var isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
    return isMobile && cores <= 4;
  }

  // ------------------------------------------------------------------
  // 程序化软光纹理（仅在 init 时创建一次，无外部图片依赖，兼容 file://）
  // ------------------------------------------------------------------
  function createRibbonTexture(isCore) {
    if (typeof global.document === 'undefined') return null;
    var w = 64;
    var h = 32;
    var canvas = global.document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var img = ctx.createImageData(w, h);
    var data = img.data;
    for (var y = 0; y < h; y++) {
      var v = y / (h - 1);
      // 距离丝带中心线 [0..1]
      var d = Math.abs(v - 0.5) * 2.0;
      // 核心更锐利耀眼，外层呈柔和体积羽化
      var across = isCore
        ? Math.pow(Math.max(0, 1.0 - d), 1.65)
        : Math.pow(Math.max(0, 1.0 - d), 2.35);

      for (var x = 0; x < w; x++) {
        var u = x / w;
        var ang = u * Math.PI * 2.0;
        // 纵向流光波纹（配合 offset.x 滚动形成高速流动质感）
        var streak = isCore
          ? (0.82 + 0.18 * Math.sin(ang * 2.0 + v * 5.0))
          : (0.72 + 0.20 * Math.sin(ang * 3.0 + (v - 0.5) * 8.0) + 0.08 * Math.cos(ang * 5.0));
        var intensity = clamp(across * streak, 0, 1);
        var idx = (y * w + x) * 4;
        var val = Math.round(intensity * 255);
        // 预乘柔和亮度，在 AdditiveBlending 下彻底无硬边
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = val;
      }
    }
    ctx.putImageData(img, 0, 0);

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function createSonicRingTexture() {
    if (typeof global.document === 'undefined') return null;
    var size = 128;
    var canvas = global.document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var img = ctx.createImageData(size, size);
    var data = img.data;
    var half = size * 0.5;
    // 与 RingGeometry(0.58, 1.0) UV 精确对应：半径 0.58..1.0，峰在 0.80
    var innerR = 0.58;
    var outerR = 1.0;
    var peakR = 0.80;

    for (var y = 0; y < size; y++) {
      var dy = (y + 0.5 - half) / half;
      for (var x = 0; x < size; x++) {
        var dx = (x + 0.5 - half) / half;
        var r = Math.sqrt(dx * dx + dy * dy);
        var idx = (y * size + x) * 4;

        if (r < innerR || r > outerR) {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
          continue;
        }

        // 径向柔光剖面（核心亮环 + 两侧羽化光晕）
        var normDist = r < peakR
          ? (peakR - r) / (peakR - innerR)
          : (r - peakR) / (outerR - peakR);
        var core = Math.pow(Math.max(0, 1.0 - normDist), 2.1);
        var halo = Math.pow(Math.max(0, 1.0 - normDist), 1.05) * 0.48;

        // 圆周声波谐振起伏，营造“哈哈哈哈”音浪律动感
        var theta = Math.atan2(dy, dx);
        var wave = 0.86 + 0.14 * Math.cos(theta * 12.0);
        var lum = clamp((core + halo) * wave, 0, 1);

        // 中心偏暖白金，边缘偏暖橙金
        var rCol = clamp(lum * 1.15, 0, 1);
        var gCol = clamp(lum * (0.72 + 0.28 * core), 0, 1);
        var bCol = clamp(lum * (0.22 + 0.62 * core * core), 0, 1);

        data[idx] = Math.round(rCol * 255);
        data[idx + 1] = Math.round(gCol * 255);
        data[idx + 2] = Math.round(bCol * 255);
        data[idx + 3] = Math.round(lum * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    var tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  // ------------------------------------------------------------------
  // 几何体构建（仅 init 调用一次）
  // ------------------------------------------------------------------
  function buildWindLineGeometry() {
    // 正交十字尖梭薄片（8 顶点 4 三角），任意视角清晰锐利
    var hw = 0.032;
    var hl = 0.5;
    var positions = new Float32Array([
      // 水平菱形片 (XZ)
      0, 0, -hl,
      -hw, 0, 0,
      hw, 0, 0,
      0, 0, hl,
      // 垂直菱形片 (YZ)
      0, 0, -hl,
      0, -hw, 0,
      0, hw, 0,
      0, 0, hl
    ]);
    var indices = [
      0, 1, 2,  1, 3, 2,
      4, 5, 6,  5, 7, 6
    ];
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex(indices);
    return geom;
  }

  function buildDualRibbonMesh(isCore) {
    var segs = limits.ribbonSegs;
    var vertsPerSide = segs * 2;
    var totalVerts = vertsPerSide * 2;

    var posArr = new Float32Array(totalVerts * 3);
    var colArr = new Float32Array(totalVerts * 3);
    var uvArr = new Float32Array(totalVerts * 2);

    // 预构建固定 UV（纵向重复 2.2 次便于流动纹理无缝滚动）
    for (var s = 0; s < 2; s++) {
      var vBase = s * vertsPerSide;
      for (var i = 0; i < segs; i++) {
        var u = (i / (segs - 1)) * 2.2;
        var uvIdx = (vBase + i * 2) * 2;
        uvArr[uvIdx] = u;
        uvArr[uvIdx + 1] = 0.0;
        uvArr[uvIdx + 2] = u;
        uvArr[uvIdx + 3] = 1.0;
      }
    }

    // 预构建左右两条独立三角带索引
    var indices = new Uint16Array((segs - 1) * 6 * 2);
    var ptr = 0;
    for (var sideIdx = 0; sideIdx < 2; sideIdx++) {
      var base = sideIdx * vertsPerSide;
      for (var j = 0; j < segs - 1; j++) {
        var a = base + j * 2;
        var b = a + 1;
        var c = a + 2;
        var d = a + 3;
        indices[ptr++] = a;
        indices[ptr++] = b;
        indices[ptr++] = c;
        indices[ptr++] = b;
        indices[ptr++] = d;
        indices[ptr++] = c;
      }
    }

    var geom = new THREE.BufferGeometry();
    var posAttr = new THREE.BufferAttribute(posArr, 3);
    var colAttr = new THREE.BufferAttribute(colArr, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('position', posAttr);
    geom.setAttribute('color', colAttr);
    geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));

    var mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: isCore ? texRibbonCore : texRibbonAura,
      transparent: true,
      opacity: isCore ? 0.96 : 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    var mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = isCore ? 11 : 10;
    rootGroup.add(mesh);

    return {
      mesh: mesh,
      posArr: posArr,
      colArr: colArr,
      posAttr: posAttr,
      colAttr: colAttr
    };
  }

  function buildRibbonHistory() {
    var segs = limits.ribbonSegs;
    for (var s = 0; s < 2; s++) {
      var nodes = [];
      for (var i = 0; i < segs; i++) {
        nodes.push({
          x: 0,
          y: 0.45,
          z: 0,
          bank: 0,
          alpha: 0,
          age: 0
        });
      }
      ribbonSides[s] = {
        side: s === 0 ? -1 : 1,
        nodes: nodes
      };
    }
  }

  function buildRingPool() {
    ringPool.length = 0;
    var count = limits.rings;
    for (var i = 0; i < count; i++) {
      var mat = new THREE.MeshBasicMaterial({
        color: 0xffd26a,
        map: texSonicRing,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var mesh = new THREE.Mesh(sharedRingGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 12;
      rootGroup.add(mesh);

      ringPool.push({
        mesh: mesh,
        mat: mat,
        active: false,
        age: 0,
        maxAge: 0.56,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        s0: 0.4, s1: 1.6,
        baseOpacity: 0.85,
        rotX: -0.24, rotY: 0, rotZ: 0,
        spinZ: 0,
        r0: 1.0, g0: 0.94, b0: 0.65,
        r1: 1.0, g1: 0.45, b1: 0.08
      });
    }
  }

  function buildInstancedPool(geom, mat, capacity, renderOrder, factoryFn) {
    var imesh = new THREE.InstancedMesh(geom, mat, capacity);
    imesh.frustumCulled = false;
    imesh.visible = false;
    imesh.renderOrder = renderOrder;
    imesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    _color.setRGB(1, 1, 1);
    var pool = [];
    for (var i = 0; i < capacity; i++) {
      imesh.setMatrixAt(i, _zeroMat);
      imesh.setColorAt(i, _color);
      pool.push(factoryFn());
    }
    imesh.instanceMatrix.needsUpdate = true;
    if (imesh.instanceColor) {
      imesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      imesh.instanceColor.needsUpdate = true;
    }
    rootGroup.add(imesh);
    return { mesh: imesh, pool: pool };
  }

  function buildAllParticlePools() {
    // 1. 高速风纹线池（白/淡金细长流线）
    var windMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    var wRes = buildInstancedPool(sharedWindGeom, windMat, limits.windLines, 11, function () {
      return {
        active: false,
        age: 0, maxAge: 0.28,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        len: 1.4, thick: 1.0,
        yaw: 0,
        r: 1.0, g: 0.97, b: 0.88
      };
    });
    windMesh = wRes.mesh;
    windPool = wRes.pool;

    // 2. 炽金火星池（跳跃闪烁暖金圆粒）
    var sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var sRes = buildInstancedPool(sharedSparkGeom, sparkMat, limits.sparks, 12, function () {
      return {
        active: false,
        age: 0, maxAge: 0.45,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        grav: 7.5,
        size: 1.0,
        flickerPhase: 0,
        flickerFreq: 28,
        rx: 0, ry: 0, spin: 8
      };
    });
    sparkMesh = sRes.mesh;
    sparkPool = sRes.pool;

    // 3. 融雪冰晶喷溅池（半透明淡蓝雪晶碎屑）
    var snowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
      depthWrite: false
    });
    var nRes = buildInstancedPool(sharedSnowGeom, snowMat, limits.snowShards, 9, function () {
      return {
        active: false,
        age: 0, maxAge: 0.42,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        grav: 16.5,
        size: 1.0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        r: 0.72, g: 0.92, b: 1.0
      };
    });
    snowMesh = nRes.mesh;
    snowPool = nRes.pool;
  }

  // ------------------------------------------------------------------
  // 发射器：光环 / 冲击波 / 三类池化粒子（零分配）
  // ------------------------------------------------------------------
  function spawnRing(x, y, z, vx, vy, vz, s0, s1, maxAge, opacity, rotX, rotY, spinZ, isBurst) {
    // 优先找空闲槽位；全满时回收最老的一枚（确保节奏永不断档）
    var slot = null;
    var oldestAge = -1;
    var oldestSlot = null;
    for (var i = 0; i < ringPool.length; i++) {
      var r = ringPool[i];
      if (!r.active) {
        slot = r;
        break;
      }
      if (r.age > oldestAge) {
        oldestAge = r.age;
        oldestSlot = r;
      }
    }
    if (!slot) slot = oldestSlot;
    if (!slot) return;

    if (!slot.active) ringActiveCount++;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.s0 = s0;
    slot.s1 = s1;
    slot.baseOpacity = opacity;
    slot.rotX = rotX;
    slot.rotY = rotY;
    slot.rotZ = Math.random() * Math.PI * 2;
    slot.spinZ = spinZ;

    if (isBurst) {
      slot.r0 = 1.0; slot.g0 = 0.98; slot.b0 = 0.82;
      slot.r1 = 1.0; slot.g1 = 0.56; slot.b1 = 0.10;
    } else {
      slot.r0 = 1.0; slot.g0 = 0.90; slot.b0 = 0.52;
      slot.r1 = 1.0; slot.g1 = 0.42; slot.b1 = 0.06;
    }

    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.set(rotX, rotY, slot.rotZ);
    slot.mesh.scale.setScalar(s0);
    slot.mat.color.setRGB(slot.r0, slot.g0, slot.b0);
    slot.mat.opacity = opacity;
    slot.mesh.visible = true;
  }

  function spawnWindLine(px, py, pz, laneVel, speed, isBurst) {
    var slot = null;
    for (var i = 0; i < windPool.length; i++) {
      if (!windPool[i].active) { slot = windPool[i]; break; }
    }
    if (!slot) return;

    var side = Math.random() < 0.5 ? -1 : 1;
    var spreadX = isBurst ? (0.35 + Math.random() * 0.95) : (0.28 + Math.random() * 0.72);
    slot.active = true;
    slot.age = 0;
    slot.maxAge = isBurst ? (0.24 + Math.random() * 0.14) : (0.20 + Math.random() * 0.14);
    slot.x = px + side * spreadX;
    slot.y = py + 0.18 + Math.random() * 0.88;
    slot.z = pz - 0.35 + Math.random() * 0.65;
    slot.vx = side * (isBurst ? 2.8 : 0.45) - laneVel * 0.12;
    slot.vy = (Math.random() - 0.35) * (isBurst ? 1.8 : 0.4);
    // 相对奶蛙高速后掠，同时在镜头前保持清晰流线长度
    slot.vz = -speed * 0.36 + 3.2 + Math.random() * 2.8;
    slot.len = (0.95 + Math.random() * 1.15) * clamp(speed / 18, 0.8, 1.55);
    slot.thick = 0.65 + Math.random() * 0.55;
    slot.yaw = clamp(-laneVel * 0.018, -0.25, 0.25);

    // 白色与淡香槟金交替
    if (Math.random() < 0.55) {
      slot.r = 1.0; slot.g = 1.0; slot.b = 1.0;
    } else {
      slot.r = 1.0; slot.g = 0.92; slot.b = 0.68;
    }

    windActiveCount++;
    windDirty = true;
  }

  function spawnSpark(px, py, pz, laneVel, speed, isBurst) {
    var slot = null;
    for (var i = 0; i < sparkPool.length; i++) {
      if (!sparkPool[i].active) { slot = sparkPool[i]; break; }
    }
    if (!slot) return;

    var fromWaist = isBurst || Math.random() < 0.48;
    var side = Math.random() < 0.5 ? -1 : 1;
    var ang = Math.random() * Math.PI * 2;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = isBurst ? (0.38 + Math.random() * 0.26) : (0.30 + Math.random() * 0.26);

    if (isBurst) {
      var radial = 2.6 + Math.random() * 3.8;
      slot.x = px + Math.cos(ang) * 0.28;
      slot.y = py + 0.48 + (Math.random() - 0.5) * 0.35;
      slot.z = pz + 0.15 + Math.sin(ang) * 0.18;
      slot.vx = Math.cos(ang) * radial;
      slot.vy = 1.4 + Math.random() * 3.6;
      slot.vz = -speed * 0.45 + 2.2 + Math.sin(ang) * 1.5;
      slot.size = 1.0 + Math.random() * 0.9;
    } else {
      slot.x = px + side * (fromWaist ? (0.24 + Math.random() * 0.22) : (0.14 + Math.random() * 0.20));
      slot.y = py + (fromWaist ? (0.34 + Math.random() * 0.34) : (0.05 + Math.random() * 0.16));
      slot.z = pz + 0.12 + Math.random() * 0.28;
      slot.vx = side * (0.75 + Math.random() * 1.85) - laneVel * 0.14;
      slot.vy = fromWaist ? (0.8 + Math.random() * 2.2) : (1.8 + Math.random() * 2.5);
      slot.vz = -speed * 0.58 + 2.0 + Math.random() * 2.2;
      slot.size = 0.68 + Math.random() * 0.78;
    }

    slot.grav = 7.2 + Math.random() * 3.5;
    slot.flickerPhase = Math.random() * Math.PI * 2;
    slot.flickerFreq = 22 + Math.random() * 18;
    slot.rx = Math.random() * Math.PI;
    slot.ry = Math.random() * Math.PI;
    slot.spin = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10);

    sparkActiveCount++;
    sparkDirty = true;
  }

  function spawnSnowShard(px, py, pz, laneVel, speed, isBurst) {
    var slot = null;
    for (var i = 0; i < snowPool.length; i++) {
      if (!snowPool[i].active) { slot = snowPool[i]; break; }
    }
    if (!slot) return;

    var side = Math.random() < 0.5 ? -1 : 1;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = isBurst ? (0.36 + Math.random() * 0.24) : (0.28 + Math.random() * 0.22);
    slot.x = px + side * (0.16 + Math.random() * 0.24);
    slot.y = Math.max(0.04, py + 0.04 + Math.random() * 0.10);
    slot.z = pz + 0.08 + Math.random() * 0.25;

    var outBoost = isBurst ? 1.6 : 1.0;
    slot.vx = side * (1.4 + Math.random() * 2.4) * outBoost - laneVel * 0.20;
    slot.vy = (2.1 + Math.random() * 2.6) * (isBurst ? 1.25 : 1.0);
    slot.vz = -speed * 0.54 + 1.8 + Math.random() * 2.4;
    slot.grav = 16.5;
    slot.size = (isBurst ? 1.0 : 0.72) + Math.random() * 0.75;
    slot.rx = Math.random() * Math.PI;
    slot.ry = Math.random() * Math.PI;
    slot.rz = Math.random() * Math.PI;
    slot.vrx = (Math.random() - 0.5) * 14;
    slot.vry = (Math.random() - 0.5) * 14;
    slot.vrz = (Math.random() - 0.5) * 14;

    // 淡蓝冰晶与透亮冰花色系（与炽金火星冷暖碰撞）
    var pick = Math.random();
    if (pick < 0.40) {
      slot.r = 0.62; slot.g = 0.89; slot.b = 1.0;  // 冰晶浅蓝
    } else if (pick < 0.78) {
      slot.r = 0.80; slot.g = 0.95; slot.b = 1.0;  // 透亮融雪青白
    } else {
      slot.r = 0.48; slot.g = 0.82; slot.b = 1.0;  // 碎冰深湛蓝
    }

    snowActiveCount++;
    snowDirty = true;
  }

  function triggerBurstInternal(px, py, pz, laneVel, speed, isVineSwinging) {
    // 双层爆发音浪冲击波：一枚宽幅斜仰震荡波 + 一枚紧随正后方金环
    spawnRing(
      px, py + 0.52, pz + 0.22,
      0, 0.35, -speed * 0.42 + 1.8,
      0.46, 2.75, 0.46, 0.95,
      -0.62, 0, 2.4, true
    );
    spawnRing(
      px, py + 0.56, pz + 0.34,
      0, 0.15, -speed * 0.50 + 2.6,
      0.38, 2.05, 0.54, 0.88,
      -0.22, clamp(-laneVel * 0.02, -0.3, 0.3), -1.8, true
    );

    // 爆发瞬间放射状喷射火星、风线与雪晶
    var sparkBurst = lowQuality ? 9 : 16;
    var windBurst = lowQuality ? 5 : 9;
    var snowBurst = (isVineSwinging || py > 0.5) ? 0 : (lowQuality ? 7 : 12);

    var i;
    for (i = 0; i < sparkBurst; i++) spawnSpark(px, py, pz, laneVel, speed, true);
    for (i = 0; i < windBurst; i++) spawnWindLine(px, py, pz, laneVel, speed, true);
    for (i = 0; i < snowBurst; i++) spawnSnowShard(px, py, pz, laneVel, speed, true);

    // 瞬间推背广角脉冲
    fovBurstImpulse = 1.65;
    ringTimer = 0.09; // 短暂衔接后进入 0.22s 节拍
  }

  // ------------------------------------------------------------------
  // Layer 1 更新：双层流光体积丝带（预分配动态顶点缓冲刷新）
  // ------------------------------------------------------------------
  function computeAnchor(side, px, py, pz, laneVel, isVineSwinging, outObj) {
    var lateralBase = isVineSwinging ? 0.42 : 0.34;
    var heightBase = isVineSwinging ? 0.38 : 0.44;
    var waveX = Math.sin(elapsedTime * 13.5 + side * 1.25) * 0.078;
    var waveY = Math.cos(elapsedTime * 11.2 + side * 1.65) * 0.068;
    // 变道时腰侧流光略向弯道外侧甩出，强化 S 型弧线动感
    var driftX = clamp(-laneVel * 0.012, -0.18, 0.18);

    outObj.x = px + side * lateralBase + waveX + driftX;
    outObj.y = Math.max(0.11, py + heightBase + waveY);
    outObj.z = pz + 0.22;
    outObj.bank = clamp(laneVel * 0.045, -0.68, 0.68);
  }

  function seedRibbonsAt(px, py, pz, laneVel, isVineSwinging, alphaVal) {
    var segs = limits.ribbonSegs;
    for (var s = 0; s < 2; s++) {
      var rs = ribbonSides[s];
      var nodes = rs.nodes;
      computeAnchor(rs.side, px, py, pz, laneVel, isVineSwinging, nodes[0]);
      nodes[0].alpha = alphaVal;
      nodes[0].age = 0;
      for (var i = 1; i < segs; i++) {
        nodes[i].x = nodes[0].x;
        nodes[i].y = nodes[0].y;
        nodes[i].z = nodes[0].z + i * 0.02;
        nodes[i].bank = nodes[0].bank;
        nodes[i].alpha = 0;
        nodes[i].age = i * SAMPLE_INTERVAL;
      }
    }
    sampleAccum = 0;
  }

  function updateRibbons(dt, px, py, pz, laneVel, speed, isLaughing, isVineSwinging) {
    var segs = limits.ribbonSegs;

    if (isLaughing) {
      ribbonEmitAlpha = Math.min(1.0, ribbonEmitAlpha + dt * 10.5);
      if (!ribbonActive) {
        ribbonActive = true;
        seedRibbonsAt(px, py, pz, laneVel, isVineSwinging, ribbonEmitAlpha);
        outerRibbonMesh.visible = true;
        innerRibbonMesh.visible = true;
      }
    } else {
      ribbonEmitAlpha = Math.max(0.0, ribbonEmitAlpha - dt * 3.8);
    }

    if (!ribbonActive) return;

    // 防止复活/瞬移拉出穿屏长线
    if (hasLastAnchor) {
      var jx = px - lastAnchorX;
      var jy = py - lastAnchorY;
      var jz = pz - lastAnchorZ;
      if (jx * jx + jy * jy + jz * jz > 64.0) {
        seedRibbonsAt(px, py, pz, laneVel, isVineSwinging, isLaughing ? ribbonEmitAlpha : 0);
      }
    }

    // 固定时间步移位采样，确保不同刷新率下丝带长度与 S 弧度一致
    sampleAccum += dt;
    var steps = 0;
    while (sampleAccum >= SAMPLE_INTERVAL && steps < 4) {
      sampleAccum -= SAMPLE_INTERVAL;
      steps++;
      for (var s = 0; s < 2; s++) {
        var nodes = ribbonSides[s].nodes;
        for (var i = segs - 1; i > 0; i--) {
          var dst = nodes[i];
          var src = nodes[i - 1];
          dst.x = src.x;
          dst.y = src.y;
          dst.z = src.z;
          dst.bank = src.bank;
          dst.alpha = src.alpha;
          dst.age = src.age;
        }
      }
    }
    if (sampleAccum > SAMPLE_INTERVAL) sampleAccum = 0;

    // 刷新实时头节点并老化历史节点
    var minDriftZ = speed < 3.0 ? (3.0 - speed) * dt : 0;
    var maxNodeAlpha = 0;
    var speedFactor = clamp(speed / 22.0, 0.78, 1.32);

    for (var sideIdx = 0; sideIdx < 2; sideIdx++) {
      var rs = ribbonSides[sideIdx];
      var nList = rs.nodes;
      computeAnchor(rs.side, px, py, pz, laneVel, isVineSwinging, nList[0]);
      nList[0].alpha = ribbonEmitAlpha;
      nList[0].age = 0;

      for (var k = 0; k < segs; k++) {
        var nd = nList[k];
        if (k > 0) {
          nd.age += dt;
          if (minDriftZ > 0) nd.z += minDriftZ;
          if (!isLaughing) {
            nd.alpha = Math.max(0, nd.alpha - dt * 1.45);
          }
          // 超时自然淡出（静止或超慢速时也优雅收尾）
          if (nd.age > 0.56) {
            nd.alpha = Math.max(0, nd.alpha - dt * 3.0);
          }
        }
        if (nd.alpha > maxNodeAlpha) maxNodeAlpha = nd.alpha;
      }
    }

    // 所有节点已彻底自然消散 -> 隐藏并省去后续 Draw Call
    if (!isLaughing && maxNodeAlpha <= 0.004) {
      ribbonActive = false;
      outerRibbonMesh.visible = false;
      innerRibbonMesh.visible = false;
      return;
    }

    // 滚动流光纹理 UV（零缓冲重写，极速流动光效）
    if (texRibbonAura) {
      texRibbonAura.offset.x = (texRibbonAura.offset.x - dt * (2.5 * speedFactor)) % 1.0;
    }
    if (texRibbonCore) {
      texRibbonCore.offset.x = (texRibbonCore.offset.x - dt * (4.2 * speedFactor)) % 1.0;
    }

    // 写入双层顶点位置与顶点颜色
    var vertsPerSide = segs * 2;
    for (var sIdx = 0; sIdx < 2; sIdx++) {
      var rSide = ribbonSides[sIdx];
      var sideSign = rSide.side;
      var pts = rSide.nodes;
      var sideVertOffset = sIdx * vertsPerSide;

      for (var m = 0; m < segs; m++) {
        var p = pts[m];
        var pPrev = m > 0 ? pts[m - 1] : p;
        var pNext = m < segs - 1 ? pts[m + 1] : p;

        // 路径切线 T（头部 -> 尾部，大致沿 +Z）
        var tx = pNext.x - pPrev.x;
        var ty = pNext.y - pPrev.y;
        var tz = pNext.z - pPrev.z;
        var tLenSq = tx * tx + ty * ty + tz * tz;
        if (tLenSq < 1e-6) {
          tx = 0; ty = 0; tz = 1;
        } else {
          var invT = 1.0 / Math.sqrt(tLenSq);
          tx *= invT; ty *= invT; tz *= invT;
        }

        // 外倾 + 变道倾斜角（S 型弧线立体翻卷）
        var tilt = sideSign * 0.34 - p.bank * 0.45;
        var nx = Math.sin(tilt);
        var ny = Math.cos(tilt);
        // S = normalize(N x T)（nz = 0 简化叉乘）
        var sx = ny * tz;
        var sy = -nx * tz;
        var sz = nx * ty - ny * tx;
        var sLenSq = sx * sx + sy * sy + sz * sz;
        if (sLenSq < 1e-6) {
          sx = 1; sy = 0; sz = 0;
        } else {
          var invS = 1.0 / Math.sqrt(sLenSq);
          sx *= invS; sy *= invS; sz *= invS;
        }

        // u: 1(头) -> 0(尾)
        var u = 1.0 - m / (segs - 1);
        // 头部柔和过渡，尾部丝滑收尖
        var headIn = m === 0 ? 0.38 : (m === 1 ? 0.82 : 1.0);
        var tailTaper = Math.pow(u, 1.38);

        // 尾部轻盈气流波摆（从头到尾逐渐展开）
        var flutterAmp = (1.0 - u) * 0.055;
        var flutter = Math.sin(elapsedTime * 11.5 - m * 0.46 + sideSign * 1.4) * flutterAmp;
        var cx = p.x + sx * flutter;
        var cy = Math.max(0.06, p.y + ny * (flutter * 0.45));
        var cz = p.z;

        var vIdx = (sideVertOffset + m * 2) * 3;

        // ---- 外层：暖橙琥珀半透明气流带 ----
        var outerHalfW = (0.24 * speedFactor) * tailTaper * headIn;
        outerPosArr[vIdx]     = cx - sx * outerHalfW;
        outerPosArr[vIdx + 1] = cy - sy * outerHalfW;
        outerPosArr[vIdx + 2] = cz - sz * outerHalfW;
        outerPosArr[vIdx + 3] = cx + sx * outerHalfW;
        outerPosArr[vIdx + 4] = cy + sy * outerHalfW;
        outerPosArr[vIdx + 5] = cz + sz * outerHalfW;

        var outerFade = Math.pow(u, 1.48) * p.alpha * headIn;
        // 头部暖金琥珀 -> 中段炽热暖橙 -> 尾部深琥珀渐隐至 0
        var or = outerFade * 1.0;
        var og = outerFade * (0.22 + 0.40 * u);
        var ob = outerFade * (0.02 + 0.14 * u * u);
        outerColArr[vIdx]     = or; outerColArr[vIdx + 1] = og; outerColArr[vIdx + 2] = ob;
        outerColArr[vIdx + 3] = or; outerColArr[vIdx + 4] = og; outerColArr[vIdx + 5] = ob;

        // ---- 内芯：鎏金白亮带（微抬法线偏移防穿插） ----
        var coreHalfW = (0.088 * speedFactor) * Math.pow(u, 1.20) * headIn;
        var icx = cx + nx * 0.022;
        var icy = cy + ny * 0.022;
        innerPosArr[vIdx]     = icx - sx * coreHalfW;
        innerPosArr[vIdx + 1] = icy - sy * coreHalfW;
        innerPosArr[vIdx + 2] = cz  - sz * coreHalfW;
        innerPosArr[vIdx + 3] = icx + sx * coreHalfW;
        innerPosArr[vIdx + 4] = icy + sy * coreHalfW;
        innerPosArr[vIdx + 5] = cz  + sz * coreHalfW;

        var shimmer = 0.88 + 0.12 * Math.sin(elapsedTime * 22.0 - m * 0.65);
        var coreFade = Math.pow(u, 1.18) * p.alpha * headIn * shimmer;
        // 头部炽白鎏金 -> 中段明金 -> 尾部柔金渐隐至 0
        var cr = coreFade * 1.0;
        var cg = coreFade * (0.68 + 0.29 * u);
        var cb = coreFade * (0.16 + 0.68 * u * u);
        innerColArr[vIdx]     = cr; innerColArr[vIdx + 1] = cg; innerColArr[vIdx + 2] = cb;
        innerColArr[vIdx + 3] = cr; innerColArr[vIdx + 4] = cg; innerColArr[vIdx + 5] = cb;
      }
    }

    outerPosAttr.needsUpdate = true;
    outerColAttr.needsUpdate = true;
    innerPosAttr.needsUpdate = true;
    innerColAttr.needsUpdate = true;
  }

  // ------------------------------------------------------------------
  // Layer 2 更新：笑声节奏音浪光环
  // ------------------------------------------------------------------
  function updateRings(dt, px, py, pz, laneVel, speed, isLaughing) {
    if (isLaughing) {
      ringTimer += dt;
      if (ringTimer >= RING_INTERVAL) {
        ringTimer -= RING_INTERVAL;
        ringPulseIndex++;
        // 奇数/偶数拍微调大小与旋向，营造连绵“哈哈哈哈”音浪节奏
        var accent = (ringPulseIndex % 2 === 0) ? 1.12 : 0.96;
        var tiltY = clamp(-laneVel * 0.022, -0.34, 0.34);
        var spinDir = (ringPulseIndex % 2 === 0) ? 1 : -1;
        spawnRing(
          px, py + 0.54, pz + 0.32,
          -laneVel * 0.06, 0.08, -speed * 0.50 + 2.4,
          0.36 * accent, 1.58 * accent, 0.56, 0.86,
          -0.26, tiltY, spinDir * 1.6, false
        );
      }
    } else {
      ringTimer = 0;
    }

    if (ringActiveCount <= 0) return;

    for (var i = 0; i < ringPool.length; i++) {
      var r = ringPool[i];
      if (!r.active) continue;

      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
        ringActiveCount--;
        continue;
      }

      var t = r.age / r.maxAge;
      var easeOut = 1.0 - (1.0 - t) * (1.0 - t);

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.rotZ += r.spinZ * dt;

      var sc = r.s0 + (r.s1 - r.s0) * easeOut;
      r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.rotation.set(r.rotX, r.rotY, r.rotZ);
      r.mesh.scale.setScalar(sc);

      // 快速亮起 + 平滑淡出
      var alphaEnv = t < 0.10 ? (t / 0.10) : Math.pow(1.0 - (t - 0.10) / 0.90, 1.55);
      r.mat.opacity = r.baseOpacity * alphaEnv;
      r.mat.color.setRGB(
        r.r0 + (r.r1 - r.r0) * t,
        r.g0 + (r.g1 - r.g0) * t,
        r.b0 + (r.b1 - r.b0) * t
      );
    }
  }

  // ------------------------------------------------------------------
  // Layer 3 更新：高速风纹线 + 炽金火星 + 融雪冰晶喷溅（InstancedMesh）
  // ------------------------------------------------------------------
  function updateParticles(dt, px, py, pz, laneVel, speed, isLaughing, isVineSwinging) {
    // 持续发射
    if (isLaughing) {
      var windRate = lowQuality ? 28 : 48;
      var sparkRate = lowQuality ? 36 : 64;
      var snowRate = (isVineSwinging || py > 0.36) ? 0 : (lowQuality ? 30 : 54);

      windEmitAccum += dt * windRate;
      while (windEmitAccum >= 1.0) {
        windEmitAccum -= 1.0;
        spawnWindLine(px, py, pz, laneVel, speed, false);
      }

      sparkEmitAccum += dt * sparkRate;
      while (sparkEmitAccum >= 1.0) {
        sparkEmitAccum -= 1.0;
        spawnSpark(px, py, pz, laneVel, speed, false);
      }

      if (snowRate > 0) {
        snowEmitAccum += dt * snowRate;
        while (snowEmitAccum >= 1.0) {
          snowEmitAccum -= 1.0;
          spawnSnowShard(px, py, pz, laneVel, speed, false);
        }
      } else {
        snowEmitAccum = 0;
      }
    } else {
      windEmitAccum = 0;
      sparkEmitAccum = 0;
      snowEmitAccum = 0;
    }

    var i, p, t, fade;

    // ---- 1. 更新高速风纹线 ----
    if (windActiveCount > 0 || windDirty) {
      var wAlive = 0;
      for (i = 0; i < windPool.length; i++) {
        p = windPool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          windMesh.setMatrixAt(i, _zeroMat);
          windDirty = true;
          continue;
        }
        t = p.age / p.maxAge;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        // 中段最亮、两端柔化
        fade = t < 0.16 ? (t / 0.16) : Math.pow(1.0 - (t - 0.16) / 0.84, 1.35);
        _posVec.set(p.x, p.y, p.z);
        _euler.set(0, p.yaw, 0);
        _quat.setFromEuler(_euler);
        _scaleVec.set(p.thick * (0.5 + 0.5 * fade), p.thick * (0.5 + 0.5 * fade), p.len * (0.6 + 0.65 * fade));
        _mat4.compose(_posVec, _quat, _scaleVec);
        windMesh.setMatrixAt(i, _mat4);

        _color.setRGB(p.r * fade, p.g * fade, p.b * fade);
        windMesh.setColorAt(i, _color);
        wAlive++;
      }
      windActiveCount = wAlive;
      windMesh.visible = wAlive > 0;
      windMesh.instanceMatrix.needsUpdate = true;
      if (windMesh.instanceColor) windMesh.instanceColor.needsUpdate = true;
      windDirty = false;
    }

    // ---- 2. 更新炽金火星 ----
    if (sparkActiveCount > 0 || sparkDirty) {
      var sAlive = 0;
      for (i = 0; i < sparkPool.length; i++) {
        p = sparkPool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          sparkMesh.setMatrixAt(i, _zeroMat);
          sparkDirty = true;
          continue;
        }
        t = p.age / p.maxAge;
        p.vy -= p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        // 落地轻弹跳起火星
        if (p.y < 0.04) {
          p.y = 0.04;
          p.vy = Math.abs(p.vy) * 0.42;
          p.vx *= 0.85;
        }
        p.rx += p.spin * dt;
        p.ry += p.spin * 0.7 * dt;

        var flicker = 0.68 + 0.32 * Math.sin(p.flickerPhase + p.age * p.flickerFreq);
        fade = Math.pow(1.0 - t, 1.35) * flicker;
        var sc = p.size * (1.0 - 0.68 * t) * (0.85 + 0.25 * flicker);

        _posVec.set(p.x, p.y, p.z);
        _euler.set(p.rx, p.ry, 0);
        _quat.setFromEuler(_euler);
        _scaleVec.set(sc, sc, sc);
        _mat4.compose(_posVec, _quat, _scaleVec);
        sparkMesh.setMatrixAt(i, _mat4);

        // 炽金白 -> 暖金 -> 橘红渐暗
        var sr = fade * 1.0;
        var sg = fade * (0.34 + 0.60 * (1.0 - t));
        var sb = fade * (0.04 + 0.46 * (1.0 - t) * (1.0 - t));
        _color.setRGB(sr, sg, sb);
        sparkMesh.setColorAt(i, _color);
        sAlive++;
      }
      sparkActiveCount = sAlive;
      sparkMesh.visible = sAlive > 0;
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
      sparkDirty = false;
    }

    // ---- 3. 更新融雪冰晶喷溅 ----
    if (snowActiveCount > 0 || snowDirty) {
      var nAlive = 0;
      for (i = 0; i < snowPool.length; i++) {
        p = snowPool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          snowMesh.setMatrixAt(i, _zeroMat);
          snowDirty = true;
          continue;
        }
        t = p.age / p.maxAge;
        p.vy -= p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.03) {
          p.y = 0.03;
          p.vy = Math.abs(p.vy) * 0.22;
        }
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;

        // 冰晶先微张后融化缩尖至 0
        var popIn = t < 0.12 ? (0.4 + 0.6 * (t / 0.12)) : 1.0;
        var melt = Math.pow(1.0 - t, 1.15);
        var nsc = p.size * popIn * melt;

        _posVec.set(p.x, p.y, p.z);
        _euler.set(p.rx, p.ry, p.rz);
        _quat.setFromEuler(_euler);
        _scaleVec.set(nsc, nsc, nsc);
        _mat4.compose(_posVec, _quat, _scaleVec);
        snowMesh.setMatrixAt(i, _mat4);

        // 融雪末段微微泛白如水雾冰晶
        _color.setRGB(
          p.r + (1.0 - p.r) * t * 0.35,
          p.g + (1.0 - p.g) * t * 0.25,
          p.b
        );
        snowMesh.setColorAt(i, _color);
        nAlive++;
      }
      snowActiveCount = nAlive;
      snowMesh.visible = nAlive > 0;
      snowMesh.instanceMatrix.needsUpdate = true;
      if (snowMesh.instanceColor) snowMesh.instanceColor.needsUpdate = true;
      snowDirty = false;
    }
  }

  // ------------------------------------------------------------------
  // Layer 4 更新：镜头广角推背感 (0 ~ +10 度平滑响应)
  // ------------------------------------------------------------------
  function updateFovBoost(dt, speed, isLaughing) {
    if (fovBurstImpulse > 0.001) {
      fovBurstImpulse *= Math.exp(-5.2 * dt);
    } else {
      fovBurstImpulse = 0;
    }

    var target = 0;
    if (isLaughing) {
      laughElapsed += dt;
      // 随速度微涨 + 与 0.22s 笑声节拍轻度共振，限制在 0 ~ +10 度内
      var speedBonus = clamp((speed - 14) / 22, 0, 1) * 0.75;
      var laughPulse = Math.sin(laughElapsed * (Math.PI * 2.0 / RING_INTERVAL)) * 0.28;
      target = clamp(BASE_FOV_TARGET + speedBonus + fovBurstImpulse + laughPulse, 0, MAX_FOV_BOOST);
      var riseK = 1.0 - Math.exp(-8.2 * dt);
      fovBoost += (target - fovBoost) * riseK;
    } else {
      laughElapsed = 0;
      var fallK = 1.0 - Math.exp(-5.4 * dt);
      fovBoost += (0 - fovBoost) * fallK;
      if (fovBoost < 0.01) fovBoost = 0;
    }
    fovBoost = clamp(fovBoost, 0, MAX_FOV_BOOST);
  }

  // ------------------------------------------------------------------
  // 对外公开标准 API
  // ------------------------------------------------------------------
  function init(targetScene, opts) {
    THREE = global.THREE;
    if (!THREE || !targetScene) return;

    if (initialized) {
      if (scene !== targetScene) {
        if (scene && rootGroup) scene.remove(rootGroup);
        scene = targetScene;
        scene.add(rootGroup);
      }
      reset();
      return;
    }

    scene = targetScene;
    lowQuality = detectLowQuality(opts);
    limits = lowQuality ? LIMITS_LOW : LIMITS_HIGH;

    // 预分配临时数学对象（整个生命周期复用）
    _mat4 = new THREE.Matrix4();
    _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    _posVec = new THREE.Vector3();
    _scaleVec = new THREE.Vector3();
    _euler = new THREE.Euler();
    _quat = new THREE.Quaternion();
    _color = new THREE.Color();

    rootGroup = new THREE.Group();
    rootGroup.name = 'SR_LaughTrailVFX';
    scene.add(rootGroup);

    // 预生成程序化纹理与共享几何体
    texRibbonCore = createRibbonTexture(true);
    texRibbonAura = createRibbonTexture(false);
    texSonicRing = createSonicRingTexture();

    sharedRingGeom = new THREE.RingGeometry(0.58, 1.0, 28, 1);
    sharedWindGeom = buildWindLineGeometry();
    sharedSparkGeom = new THREE.OctahedronGeometry(0.055, 0);
    sharedSnowGeom = new THREE.OctahedronGeometry(0.068, 0);
    sharedSnowGeom.scale(0.78, 1.35, 0.52);

    // Layer 1: 双层流光体积丝带
    buildRibbonHistory();
    var outerBuilt = buildDualRibbonMesh(false);
    outerRibbonMesh = outerBuilt.mesh;
    outerPosArr = outerBuilt.posArr;
    outerColArr = outerBuilt.colArr;
    outerPosAttr = outerBuilt.posAttr;
    outerColAttr = outerBuilt.colAttr;

    var innerBuilt = buildDualRibbonMesh(true);
    innerRibbonMesh = innerBuilt.mesh;
    innerPosArr = innerBuilt.posArr;
    innerColArr = innerBuilt.colArr;
    innerPosAttr = innerBuilt.posAttr;
    innerColAttr = innerBuilt.colAttr;

    // Layer 2: 音浪光环池
    buildRingPool();

    // Layer 3: 三类池化粒子
    buildAllParticlePools();

    initialized = true;
    reset();
  }

  function update(dt, state) {
    if (!initialized || !state || !state.pos) return;
    var safeDt = clamp(dt || 0, 0, 0.05);
    if (safeDt <= 0) return;

    elapsedTime += safeDt;

    var pos = state.pos;
    var px = pos.x || 0;
    var py = pos.y || 0;
    var pz = pos.z || 0;
    var laneVel = typeof state.laneVel === 'number' ? state.laneVel : 0;
    var speed = typeof state.speed === 'number' ? Math.max(0, state.speed) : 16;
    var isLaughing = !!state.isLaughing;
    var isVineSwinging = !!state.isVineSwinging;

    // 狂笑激活瞬间触发爆发冲击波
    if (isLaughing && !prevLaughing) {
      triggerBurstInternal(px, py, pz, laneVel, speed, isVineSwinging);
    }
    prevLaughing = isLaughing;

    // 更新 4 层演出与 FOV 钩子
    updateRibbons(safeDt, px, py, pz, laneVel, speed, isLaughing, isVineSwinging);
    updateRings(safeDt, px, py, pz, laneVel, speed, isLaughing);
    updateParticles(safeDt, px, py, pz, laneVel, speed, isLaughing, isVineSwinging);
    updateFovBoost(safeDt, speed, isLaughing);

    lastAnchorX = px;
    lastAnchorY = py;
    lastAnchorZ = pz;
    hasLastAnchor = true;
  }

  function reset() {
    if (!initialized) return;

    prevLaughing = false;
    ribbonActive = false;
    ribbonEmitAlpha = 0;
    sampleAccum = 0;
    ringTimer = 0;
    ringPulseIndex = 0;
    windEmitAccum = 0;
    sparkEmitAccum = 0;
    snowEmitAccum = 0;
    laughElapsed = 0;
    fovBoost = 0;
    fovBurstImpulse = 0;
    hasLastAnchor = false;

    // 隐藏丝带并清空历史透明度
    if (outerRibbonMesh) outerRibbonMesh.visible = false;
    if (innerRibbonMesh) innerRibbonMesh.visible = false;
    for (var s = 0; s < 2; s++) {
      var rs = ribbonSides[s];
      if (!rs) continue;
      for (var n = 0; n < rs.nodes.length; n++) {
        rs.nodes[n].alpha = 0;
        rs.nodes[n].age = 0;
      }
    }

    // 回收全部音浪光环
    for (var r = 0; r < ringPool.length; r++) {
      ringPool[r].active = false;
      ringPool[r].mesh.visible = false;
    }
    ringActiveCount = 0;

    // 回收全部三类 InstancedMesh 粒子
    var i;
    if (windMesh) {
      for (i = 0; i < windPool.length; i++) {
        windPool[i].active = false;
        windMesh.setMatrixAt(i, _zeroMat);
      }
      windMesh.instanceMatrix.needsUpdate = true;
      windMesh.visible = false;
    }
    windActiveCount = 0;
    windDirty = false;

    if (sparkMesh) {
      for (i = 0; i < sparkPool.length; i++) {
        sparkPool[i].active = false;
        sparkMesh.setMatrixAt(i, _zeroMat);
      }
      sparkMesh.instanceMatrix.needsUpdate = true;
      sparkMesh.visible = false;
    }
    sparkActiveCount = 0;
    sparkDirty = false;

    if (snowMesh) {
      for (i = 0; i < snowPool.length; i++) {
        snowPool[i].active = false;
        snowMesh.setMatrixAt(i, _zeroMat);
      }
      snowMesh.instanceMatrix.needsUpdate = true;
      snowMesh.visible = false;
    }
    snowActiveCount = 0;
    snowDirty = false;
  }

  function getCameraFovBoost() {
    return fovBoost;
  }

  function triggerBurst(pos, opts) {
    if (!initialized || !pos) return;
    var o = opts || {};
    triggerBurstInternal(
      pos.x || 0,
      pos.y || 0,
      pos.z || 0,
      typeof o.laneVel === 'number' ? o.laneVel : 0,
      typeof o.speed === 'number' ? o.speed : 20,
      !!o.isVineSwinging
    );
  }

  function getPoolLimits() {
    return {
      lowQuality: lowQuality,
      ribbonSegsPerSide: limits.ribbonSegs,
      ribbonLayers: 2,
      rings: limits.rings,
      windLines: limits.windLines,
      sparks: limits.sparks,
      snowShards: limits.snowShards
    };
  }

  SR.LaughTrailVFX = {
    init: init,
    update: update,
    reset: reset,
    getCameraFovBoost: getCameraFovBoost,
    triggerBurst: triggerBurst,
    getPoolLimits: getPoolLimits
  };
})(window);
