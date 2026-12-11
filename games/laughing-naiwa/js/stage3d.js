/* 会大笑的奶蛙 3D · Three.js 骨骼互动舞台、3D 部位拾取与汤姆猫动作特效引擎 */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};
  var THREE = global.THREE;
  var C = LN.CONFIG;

  var canvas = null;
  var renderer = null;
  var scene = null;
  var camera = null;
  var hemiLight = null;
  var dirLight = null;
  var stageGroup = null;
  var stageFloor = null;
  var stageDisc = null;

  var modelCache = {};
  var scriptLoads = {};
  var activeChar = null;
  var loadingSkinId = null;

  // 头顶眩晕金星圈 + 3D 粒子池（火苗 / 冰晶 / 屁雾 / 彩带 / 金星）
  var dizzyRing = null;
  var particles = [];
  var sharedGeom = {};
  var sharedMat = {};

  // 舞台交互状态
  var yaw = 0.08;
  var targetYaw = 0.08;
  var shakeRoll = 0;
  var shakeVel = 0;
  var bellySquash = 0;

  var action = {
    type: 'none', // none|bonk|dizzy|belly|armpitL|armpitR|footL|footR|listen|talk|chili|ice|chicken|fart
    timer: 0,
    dur: 0.5
  };

  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var tmpV = new THREE.Vector3();

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------------- GLB 加载（复用 naiwa-run-3d 的 base64 编码模型，兼容 file://） ----------------
  function loadScript(src) {
    if (scriptLoads[src]) return scriptLoads[src];
    scriptLoads[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { delete scriptLoads[src]; reject(new Error('load fail ' + src)); };
      document.head.appendChild(s);
    });
    return scriptLoads[src];
  }

  function b64ToBuf(b64) {
    var bin = global.atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadGLTF(id) {
    if (modelCache[id]) return modelCache[id];
    modelCache[id] = loadScript('../naiwa-run-3d/assets/models/' + id + '.glb.js').then(function () {
      var b64 = global.NAIWA_GLB && global.NAIWA_GLB[id];
      if (!b64) throw new Error('missing glb ' + id);
      var buf = b64ToBuf(b64);
      global.NAIWA_GLB[id] = null;
      return new Promise(function (resolve, reject) {
        new THREE.GLTFLoader().parse(buf, './', resolve, reject);
      });
    });
    modelCache[id].catch(function () { delete modelCache[id]; });
    return modelCache[id];
  }

  // ---------------- 骨架自动识别 & 模型空间旋转器 ----------------
  function isBone(o) { return o && o.isBone; }
  function boneChildren(b) { return b.children.filter(isBone); }

  function analyseRig(root) {
    root.updateMatrixWorld(true);
    var inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    var bones = [];
    root.traverse(function (o) { if (o.isBone) bones.push(o); });
    if (!bones.length) return null;
    var pos = new Map();
    bones.forEach(function (b) {
      pos.set(b, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv));
    });
    var hips = bones.find(function (b) { return !isBone(b.parent); });
    var hc = boneChildren(hips);
    if (hc.length < 3) return null;
    hc.sort(function (a, b) { return pos.get(b).y - pos.get(a).y; });
    var spine0 = hc[0];
    var legs = hc.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    var legL = legs[0], legR = legs[legs.length - 1];
    var spine = [], cur = spine0, chest = null;
    for (var g = 0; g < 8 && cur; g++) {
      spine.push(cur);
      var cc = boneChildren(cur);
      if (cc.length >= 3) { chest = cur; break; }
      cur = cc[0];
    }
    if (!chest) return null;
    var cc2 = boneChildren(chest).slice().sort(function (a, b) { return Math.abs(pos.get(a).x) - Math.abs(pos.get(b).x); });
    var head = cc2[0];
    var arms = cc2.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    function chain(b, n) {
      var out = [b];
      while (out.length < n) {
        var c = boneChildren(out[out.length - 1]);
        if (!c.length) break;
        out.push(c[0]);
      }
      return out;
    }
    var aL = chain(arms[0], 4), aR = chain(arms[arms.length - 1], 4);
    var lL = chain(legL, 4), lR = chain(legR, 4);
    function armOff(a) {
      if (a.length < 3) return 0;
      var p0 = pos.get(a[0]), p1 = pos.get(a[1]);
      return Math.abs(p1.x - p0.x) > Math.abs(p1.y - p0.y) * 1.4 ? 1 : 0;
    }
    var oL = armOff(aL), oR = armOff(aR);
    var clavL = oL ? aL[0] : null, clavR = oR ? aR[0] : null;
    aL = aL.slice(oL); aR = aR.slice(oR);
    return {
      hips: hips, spine: spine, chest: chest, head: head,
      clavL: clavL, clavR: clavR,
      upperArmL: aL[0], foreArmL: aL[1], handL: aL[2],
      upperArmR: aR[0], foreArmR: aR[1], handR: aR[2],
      thighL: lL[0], shinL: lL[1], footL: lL[2], toeL: lL[3],
      thighR: lR[0], shinR: lR[1], footR: lR[2], toeR: lR[3]
    };
  }

  function Animator(root) {
    this.entries = new Map();
    root.updateMatrixWorld(true);
    var rootInvQ = new THREE.Quaternion();
    root.getWorldQuaternion(rootInvQ).invert();
    var self = this;
    root.traverse(function (b) {
      if (!b.isBone) return;
      var P = new THREE.Quaternion();
      b.parent.getWorldQuaternion(P);
      P.premultiply(rootInvQ);
      self.entries.set(b, { rest: b.quaternion.clone(), P: P, Pinv: P.clone().invert() });
    });
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
  }
  Animator.prototype.reset = function () {
    this.entries.forEach(function (en, b) { b.quaternion.copy(en.rest); });
  };
  Animator.prototype.rot = function (bone, x, y, z) {
    if (!bone) return;
    var en = this.entries.get(bone);
    if (!en) return;
    this._e.set(x || 0, y || 0, z || 0, 'YXZ');
    this._q.setFromEuler(this._e);
    bone.quaternion.copy(en.Pinv).multiply(this._q).multiply(en.P).multiply(en.rest);
  };

  // ---------------- 舞台搭建与光照 ----------------
  function init(canvasEl) {
    canvas = canvasEl;
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4efe6);

    camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 40);

    hemiLight = new THREE.HemisphereLight(0xfffdf8, 0xd8c8b0, 0.62);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xfff6e5, 0.72);
    dirLight.position.set(2.4, 4.2, 3.2);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 12;
    dirLight.shadow.camera.left = -2;
    dirLight.shadow.camera.right = 2;
    dirLight.shadow.camera.top = 2.5;
    dirLight.shadow.camera.bottom = -1;
    scene.add(dirLight);

    // 舞台底座与背景圆台
    stageGroup = new THREE.Group();
    var floorGeo = new THREE.CircleGeometry(6.5, 48);
    floorGeo.rotateX(-Math.PI / 2);
    stageFloor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.92 }));
    stageFloor.receiveShadow = true;
    stageGroup.add(stageFloor);

    var discGeo = new THREE.CylinderGeometry(0.85, 0.94, 0.08, 40);
    stageDisc = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({ color: 0xffe4ad, roughness: 0.72 }));
    stageDisc.position.y = -0.04;
    stageDisc.receiveShadow = true;
    stageGroup.add(stageDisc);
    scene.add(stageGroup);

    // 眩晕旋转小金星环
    dizzyRing = new THREE.Group();
    var starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    var starGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (var i = 0; i < 4; i++) {
      var st = new THREE.Mesh(starGeo, starMat);
      var ang = (i / 4) * Math.PI * 2;
      st.position.set(Math.cos(ang) * 0.28, 0, Math.sin(ang) * 0.28);
      dizzyRing.add(st);
    }
    dizzyRing.position.set(0, 1.38, 0);
    dizzyRing.visible = false;
    scene.add(dizzyRing);

    // 粒子系统初始化
    sharedGeom.sphere = new THREE.DodecahedronGeometry(0.06, 0);
    sharedGeom.confetti = new THREE.BoxGeometry(0.05, 0.09, 0.015);
    sharedMat.fire = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.9 });
    sharedMat.ice = new THREE.MeshBasicMaterial({ color: 0x99ecff, transparent: true, opacity: 0.9 });
    sharedMat.gas = new THREE.MeshBasicMaterial({ color: 0xb7d98b, transparent: true, opacity: 0.72 });
    sharedMat.confetti = [
      new THREE.MeshBasicMaterial({ color: 0xff5e7e }),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    ];
    for (var p = 0; p < 90; p++) {
      var mesh = new THREE.Mesh(sharedGeom.sphere, sharedMat.fire);
      mesh.visible = false;
      scene.add(mesh);
      particles.push({ mesh: mesh, active: false, vx: 0, vy: 0, vz: 0, grav: 8, life: 0, maxLife: 1, spin: 0 });
    }

    resize();
  }

  function applyScene(sceneId) {
    var sc = C.SCENES.find(function (s) { return s.id === sceneId; }) || C.SCENES[0];
    if (!scene) return;
    scene.background.setHex(sc.bg);
    stageFloor.material.color.setHex(sc.floor);
    stageDisc.material.color.setHex(sc.id === 'neon' ? 0x4b3388 : (sc.id === 'cabin' ? 0xd9a873 : 0xffe4ad));
    hemiLight.color.setHex(sc.hemi[0]);
    hemiLight.groundColor.setHex(sc.hemi[1]);
    hemiLight.intensity = sc.hemi[2];
    dirLight.color.setHex(sc.dir[0]);
    dirLight.intensity = sc.dir[1];
  }

  function resize() {
    if (!renderer || !camera || !canvas) return;
    var w = global.innerWidth || 960;
    var h = global.innerHeight || 540;
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    var aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    if (aspect < 0.85) {
      camera.fov = 48;
      camera.position.set(0, 0.86, 3.15);
      camera.lookAt(0, 0.68, 0);
    } else {
      camera.fov = 40;
      camera.position.set(0, 0.72, 2.55);
      camera.lookAt(0, 0.58, 0);
    }
    camera.updateProjectionMatrix();
  }

  // ---------------- 加载与直接替换 3D 皮肤模型 ----------------
  function setSkin(skinId) {
    if (loadingSkinId === skinId && activeChar && activeChar.id === skinId) {
      return Promise.resolve(activeChar);
    }
    loadingSkinId = skinId;
    return loadGLTF(skinId).then(function (gltf) {
      if (loadingSkinId !== skinId) return activeChar;
      var root = new THREE.Group();
      var body = new THREE.Group();
      root.add(body);
      var model = THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene;
      model.traverse(function (o) {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = false;
          o.frustumCulled = false;
          if (o.material) o.material.side = THREE.FrontSide;
        }
      });
      model.updateMatrixWorld(true);
      var box = new THREE.Box3().setFromObject(model);
      var size = new THREE.Vector3(); box.getSize(size);
      var scale = 1.24 / (size.y || 1);
      model.scale.setScalar(scale);
      model.position.y = -box.min.y * scale;
      body.add(model);

      var rig = analyseRig(model);
      var anim = rig ? new Animator(model) : null;

      if (activeChar) scene.remove(activeChar.root);
      activeChar = { id: skinId, root: root, body: body, model: model, rig: rig, anim: anim };
      scene.add(root);
      return activeChar;
    });
  }

  // ---------------- 3D 射线精准部位拾取 ----------------
  function pickZone(clientX, clientY) {
    if (!activeChar || !activeChar.rig || !canvas) return null;
    var rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    var ray = raycaster.ray;
    activeChar.root.updateMatrixWorld(true);
    var R = activeChar.rig;

    var targets = [
      { id: 'head',    bone: R.head,     off: [0, 0.14, 0.04], r: 0.30 },
      { id: 'armpitL', bone: R.upperArmL || R.chest, off: [0.06, -0.05, 0], r: 0.22 },
      { id: 'armpitR', bone: R.upperArmR || R.chest, off: [-0.06, -0.05, 0], r: 0.22 },
      { id: 'footL',   bone: R.footL || R.toeL, off: [0, 0, 0.04], r: 0.25 },
      { id: 'footR',   bone: R.footR || R.toeR, off: [0, 0, 0.04], r: 0.25 },
      { id: 'belly',   bone: R.spine[1] || R.hips, off: [0, 0.04, 0.14], r: 0.36 }
    ];

    var best = null;
    var bestDist = 999;
    for (var i = 0; i < targets.length; i++) {
      var tg = targets[i];
      if (!tg.bone) continue;
      tg.bone.getWorldPosition(tmpV);
      tmpV.x += tg.off[0]; tmpV.y += tg.off[1]; tmpV.z += tg.off[2];
      var d = ray.distanceToPoint(tmpV);
      if (d <= tg.r && d < bestDist) {
        bestDist = d;
        best = tg.id;
      }
    }
    return best;
  }

  // ---------------- 粒子与瞬态互动触发 ----------------
  function spawnBurst(kind, x, y, z, count) {
    for (var i = 0; i < count; i++) {
      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        if (pt.active) continue;
        pt.active = true;
        pt.mesh.geometry = kind === 'confetti' ? sharedGeom.confetti : sharedGeom.sphere;
        pt.mesh.material = kind === 'confetti'
          ? sharedMat.confetti[i % sharedMat.confetti.length]
          : (sharedMat[kind] || sharedMat.fire);
        pt.mesh.position.set(x + (Math.random() - 0.5) * 0.25, y + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.2);
        pt.mesh.scale.setScalar(kind === 'gas' ? 1.5 : 1.0);
        pt.mesh.visible = true;
        pt.vx = (Math.random() - 0.5) * (kind === 'confetti' ? 3.2 : 1.8);
        pt.vy = (kind === 'confetti' ? 2.4 : 1.4) + Math.random() * 2.2;
        pt.vz = (kind === 'fire' ? 1.8 : (Math.random() - 0.5) * 1.6);
        pt.grav = kind === 'gas' ? -0.6 : (kind === 'confetti' ? 4.2 : 6.0);
        pt.life = kind === 'confetti' ? 1.5 : 0.75;
        pt.maxLife = pt.life;
        pt.spin = (Math.random() - 0.5) * 12;
        break;
      }
    }
  }

  function triggerAction(type, dur) {
    action.type = type;
    action.dur = dur || 0.55;
    action.timer = action.dur;
    if (type === 'belly') bellySquash = 1.0;
    else if (type === 'chili') spawnBurst('fire', 0, 0.92, 0.24, 16);
    else if (type === 'ice') spawnBurst('ice', 0, 0.9, 0.1, 14);
    else if (type === 'fart') spawnBurst('gas', 0, 0.36, -0.25, 14);
    else if (type === 'finale') spawnBurst('confetti', 0, 1.4, 0, 32);
  }

  function triggerShake() {
    shakeVel += (Math.random() > 0.5 ? 1 : -1) * 7.5;
    triggerAction('dizzy', 1.4);
  }

  function rotateBy(deltaYaw) {
    targetYaw += deltaYaw;
  }

  function resetYaw() {
    targetYaw = 0.08;
  }

  // ---------------- 3D 骨骼姿态驱动 ----------------
  function applyCharPose(t, level, meter, audioEnv, isListening, isTalking) {
    if (!activeChar) return;
    var A = activeChar.anim, R = activeChar.rig;
    var body = activeChar.body;
    var root = activeChar.root;

    root.rotation.y = yaw;
    root.rotation.z = shakeRoll;

    var sq = 1 - bellySquash * 0.14;
    var st = 1 + bellySquash * 0.12;
    body.scale.set(st, sq, st);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);

    if (!A || !R) {
      body.position.y = Math.abs(Math.sin(t * (3 + level * 3))) * (0.02 + level * 0.03);
      return;
    }
    A.reset();

    var sN = R.spine.length;
    var br = Math.sin(t * 2.4);
    var i;

    // 1. 瞬态交互覆盖（汤姆猫式夸张表情）
    if (action.timer > 0) {
      var k = action.timer / action.dur;
      var kSin = Math.sin(k * Math.PI);
      if (action.type === 'bonk') {
        A.rot(R.head, -0.45 * kSin, 0.28 * Math.sin(t * 28) * k, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], -0.18 * kSin / sN, 0, 0);
        A.rot(R.upperArmL, -0.5 * kSin, 0, 0.15);
        A.rot(R.upperArmR, -0.5 * kSin, 0, -0.15);
        return;
      }
      if (action.type === 'dizzy') {
        var sw = Math.sin(t * 14);
        body.rotation.z = sw * 0.14 * k;
        A.rot(R.head, -0.2 + Math.cos(t * 12) * 0.16, sw * 0.35, sw * 0.18);
        A.rot(R.upperArmL, -0.35, 0, 0.25);
        A.rot(R.upperArmR, -0.35, 0, -0.25);
        return;
      }
      if (action.type === 'armpitL' || action.type === 'armpitR') {
        var dir = action.type === 'armpitL' ? -1 : 1;
        var wig = Math.sin(t * 26);
        body.rotation.z = dir * 0.12 * kSin;
        A.rot(R.head, -0.25, -dir * 0.35 * kSin, wig * 0.15);
        A.rot(R.upperArmL, -0.35 + wig * 0.15, 0, 0.06);
        A.rot(R.upperArmR, -0.35 - wig * 0.15, 0, -0.06);
        A.rot(R.foreArmL, -1.2, 0.2, -0.2);
        A.rot(R.foreArmR, -1.2, -0.2, 0.2);
        return;
      }
      if (action.type === 'footL' || action.type === 'footR') {
        var isL = action.type === 'footL';
        var kick = Math.sin(t * 28);
        body.position.y = 0.05 * kSin;
        A.rot(isL ? R.thighL : R.thighR, -0.95 * kSin + kick * 0.25, 0, 0);
        A.rot(isL ? R.shinL : R.shinR, 0.8 * kSin, 0, 0);
        A.rot(R.head, -0.35, 0, kick * 0.14);
        A.rot(R.upperArmL, -0.4, 0, 0.28);
        A.rot(R.upperArmR, -0.4, 0, -0.28);
        return;
      }
      if (action.type === 'chili') {
        var hop = Math.abs(Math.sin(t * 18));
        body.position.y = hop * 0.18 * k;
        A.rot(R.head, -0.52, Math.sin(t * 22) * 0.2, 0);
        A.rot(R.upperArmL, -0.95, 0, 0.26);
        A.rot(R.upperArmR, -0.95, 0, -0.26);
        A.rot(R.thighL, -hop * 0.7, 0, 0);
        A.rot(R.thighR, -(1 - hop) * 0.7, 0, 0);
        return;
      }
      if (action.type === 'ice') {
        var sh = Math.sin(t * 42);
        body.position.x = sh * 0.025 * k;
        A.rot(R.head, 0.22, sh * 0.15, 0);
        A.rot(R.upperArmL, -0.65, 0.2, -0.15);
        A.rot(R.foreArmL, -1.35, 0.3, -0.35);
        A.rot(R.upperArmR, -0.65, -0.2, 0.15);
        A.rot(R.foreArmR, -1.35, -0.3, 0.35);
        return;
      }
      if (action.type === 'chicken') {
        body.position.y = kSin * 0.38;
        A.rot(R.head, -0.42 * kSin, 0, 0);
        A.rot(R.upperArmL, -1.1 * kSin, 0, 0.35 * kSin);
        A.rot(R.upperArmR, -1.1 * kSin, 0, -0.35 * kSin);
        A.rot(R.thighL, -0.6 * kSin, 0, 0);
        A.rot(R.thighR, -0.6 * kSin, 0, 0);
        return;
      }
      if (action.type === 'fart') {
        body.position.y = -0.14 * kSin;
        A.rot(R.thighL, -0.8 * kSin, 0, 0.15);
        A.rot(R.thighR, -0.8 * kSin, 0, -0.15);
        A.rot(R.shinL, 0.9 * kSin, 0, 0);
        A.rot(R.shinR, 0.9 * kSin, 0, 0);
        A.rot(R.head, 0.28 * kSin, 0.25 * Math.sin(t * 10), 0);
        // 双手捂脸害羞
        A.rot(R.upperArmL, -0.85, 0.18, -0.18);
        A.rot(R.foreArmL, -1.35, 0.2, -0.25);
        A.rot(R.upperArmR, -0.85, -0.18, 0.18);
        A.rot(R.foreArmR, -1.35, -0.2, 0.25);
        return;
      }
    }

    // 2. 汤姆猫侧耳倾听 & 变声学舌演说
    if (isListening) {
      A.rot(R.head, 0.08, -0.32, 0.24);
      for (i = 0; i < sN; i++) A.rot(R.spine[i], 0.14 / sN, -0.18 / sN, 0.1 / sN);
      A.rot(R.upperArmR, -0.95, -0.12, 0.15);
      A.rot(R.foreArmR, -1.45, -0.15, 0.25);
      A.rot(R.upperArmL, -0.15, 0, 0.12);
      return;
    }

    if (isTalking) {
      var talkAmp = 0.2 + audioEnv * 0.85;
      var nod = Math.sin(t * 19) * 0.16 * talkAmp;
      var gest = Math.sin(t * 11);
      body.position.y = audioEnv * 0.04;
      A.rot(R.head, -0.12 + nod, Math.sin(t * 5) * 0.15, 0);
      A.rot(R.upperArmL, -0.45 + gest * 0.28 * talkAmp, 0.1, 0.18);
      A.rot(R.foreArmL, -0.85 - Math.max(0, gest) * 0.4, 0, 0);
      A.rot(R.upperArmR, -0.45 - gest * 0.28 * talkAmp, -0.1, -0.18);
      A.rot(R.foreArmR, -0.85 - Math.max(0, -gest) * 0.4, 0, 0);
      return;
    }

    // 3. 5 阶笑点基础姿态（Lv.0 憋笑 -> Lv.4 捧腹仰天跺脚大笑）
    if (level >= 4) {
      var amp = 0.7 + audioEnv * 0.55;
      var laugh = Math.sin(t * 22);
      var stomp = Math.sin(t * 12);
      body.position.y = Math.abs(stomp) * 0.06 * amp;
      body.rotation.z = Math.sin(t * 6) * 0.05;
      A.rot(R.head, -0.46 * amp + laugh * 0.1, Math.sin(t * 4) * 0.16, laugh * 0.06);
      for (i = 0; i < sN; i++) A.rot(R.spine[i], (-0.24 + laugh * 0.06) / sN, 0, 0);
      // 捂肚捧腹狂抖 + 交替跺脚（收紧肩臂避免连体衣拉角）
      A.rot(R.upperArmL, -0.45 + laugh * 0.08, 0.08, 0.02);
      A.rot(R.foreArmL, -1.25 + laugh * 0.12, 0.22, -0.25);
      A.rot(R.upperArmR, -0.45 - laugh * 0.08, -0.08, -0.02);
      A.rot(R.foreArmR, -1.25 - laugh * 0.12, -0.22, 0.25);
      A.rot(R.thighL, -Math.max(0, stomp) * 0.55 * amp, 0, 0.08);
      A.rot(R.shinL, Math.max(0, stomp) * 0.75 * amp, 0, 0);
      A.rot(R.thighR, -Math.max(0, -stomp) * 0.55 * amp, 0, -0.08);
      A.rot(R.shinR, Math.max(0, -stomp) * 0.75 * amp, 0, 0);
    } else if (level >= 2) {
      var rate = level === 3 ? 20 : 12;
      var jit = Math.sin(t * rate);
      body.position.y = Math.abs(jit) * (level === 3 ? 0.025 : 0.012);
      A.rot(R.head, (level === 3 ? -0.25 : -0.12) + jit * 0.06, Math.sin(t * 3) * 0.15, jit * 0.04);
      for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.06 + jit * 0.03) / sN, 0, 0);
      // 捂嘴/捂肚偷笑
      A.rot(R.upperArmL, -0.55, 0.12, -0.12);
      A.rot(R.foreArmL, -1.35 + jit * 0.08, 0.22, -0.28);
      A.rot(R.upperArmR, -0.45, -0.12, 0.12);
      A.rot(R.foreArmR, -1.25 - jit * 0.08, -0.22, 0.28);
    } else if (level === 1) {
      var tw = Math.sin(t * 9);
      body.position.y = br * 0.008;
      A.rot(R.head, -0.06 + tw * 0.04, Math.sin(t * 1.4) * 0.2, 0);
      A.rot(R.upperArmL, -0.2, 0.08, 0.12);
      A.rot(R.upperArmR, -0.2, -0.08, -0.12);
    } else {
      // Lv.0 死鱼眼憋笑待机（自然呼吸+左右张望）
      body.position.y = br * 0.008;
      A.rot(R.head, -0.04 + br * 0.02, Math.sin(t * 0.75) * 0.24, Math.sin(t * 0.4) * 0.05);
      A.rot(R.upperArmL, -0.08, 0, 0.1 + br * 0.025);
      A.rot(R.upperArmR, -0.08, 0, -0.1 - br * 0.025);
    }
  }

  function update(dt, t, level, meter, audioEnv, isListening, isTalking) {
    yaw = lerp(yaw, targetYaw, 1 - Math.exp(-10 * dt));

    // 摇晃弹性阻尼
    var spring = -68 * shakeRoll - 6.5 * shakeVel;
    shakeVel += spring * dt;
    shakeRoll += shakeVel * dt;

    if (bellySquash > 0) bellySquash = Math.max(0, bellySquash - dt * 3.8);
    if (action.timer > 0) {
      action.timer -= dt;
      if (action.timer <= 0) { action.timer = 0; action.type = 'none'; }
    }

    if (dizzyRing) {
      dizzyRing.visible = action.type === 'dizzy' && action.timer > 0;
      if (dizzyRing.visible) dizzyRing.rotation.y += dt * 7.5;
    }

    // 粒子更新
    for (var i = 0; i < particles.length; i++) {
      var pt = particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.active = false; pt.mesh.visible = false; continue; }
      pt.vy -= pt.grav * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.spin * dt;
      pt.mesh.rotation.z += pt.spin * dt;
      if (pt.life < 0.25) pt.mesh.scale.multiplyScalar(0.92);
    }

    applyCharPose(t, level, meter, audioEnv, isListening, isTalking);
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function captureSnapshot() {
    if (!renderer || !scene || !camera || !canvas) return null;
    renderer.render(scene, camera);
    return canvas;
  }

  LN.Stage3D = {
    init: init,
    resize: resize,
    applyScene: applyScene,
    setSkin: setSkin,
    pickZone: pickZone,
    triggerAction: triggerAction,
    triggerShake: triggerShake,
    spawnBurst: spawnBurst,
    rotateBy: rotateBy,
    resetYaw: resetYaw,
    update: update,
    captureSnapshot: captureSnapshot,
    get activeChar() { return activeChar; }
  };
})(window);
