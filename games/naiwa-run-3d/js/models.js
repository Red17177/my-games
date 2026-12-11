/* 奶蛙快跑 · 模型加载 + 自动骨骼识别 + 程序化动画
 * - 模型以 base64 GLB 形式存放在 assets/models/<id>.glb.js 中（file:// 双击也能跑）
 * - 自动识别 Tripo 风格自动绑骨（bone_0..N）：髋/脊柱/胸/头/双臂/双腿
 * - 所有动作都在“模型空间”里叠加旋转，跨五套骨架通用
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;

  var cache = {};      // id -> Promise<gltf>
  var scriptLoads = {}; // id -> Promise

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

  function b64ToArrayBuffer(b64) {
    var bin = global.atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadGLTF(id) {
    if (cache[id]) return cache[id];
    cache[id] = loadScript('./assets/models/' + id + '.glb.js').then(function () {
      var b64 = global.NAIWA_GLB && global.NAIWA_GLB[id];
      if (!b64) throw new Error('missing glb ' + id);
      var buf = b64ToArrayBuffer(b64);
      // 释放 base64 字符串内存
      global.NAIWA_GLB[id] = null;
      return new Promise(function (resolve, reject) {
        var loader = new THREE.GLTFLoader();
        loader.parse(buf, './', resolve, reject);
      });
    });
    cache[id].catch(function () { delete cache[id]; });
    return cache[id];
  }

  // ------------------------------------------------------------------
  // 骨架识别
  // ------------------------------------------------------------------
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
      var v = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
      pos.set(b, v);
    });
    var hips = bones.find(function (b) { return !isBone(b.parent); });
    var hc = boneChildren(hips);
    if (hc.length < 3) return null;
    hc.sort(function (a, b) { return pos.get(b).y - pos.get(a).y; });
    var spine0 = hc[0];
    var legs = hc.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    // 角色朝 +Z，+X 是角色左手边
    var legL = legs[0], legR = legs[legs.length - 1];
    var spine = [];
    var cur = spine0, chest = null;
    for (var guard = 0; guard < 8 && cur; guard++) {
      spine.push(cur);
      var cc = boneChildren(cur);
      if (cc.length >= 3) { chest = cur; break; }
      cur = cc[0];
    }
    if (!chest) return null;
    var cc2 = boneChildren(chest).slice().sort(function (a, b) { return Math.abs(pos.get(a).x) - Math.abs(pos.get(b).x); });
    var head = cc2[0];
    var arms = cc2.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    var armL = arms[0], armR = arms[arms.length - 1];
    function chain(b, n) {
      var out = [b];
      while (out.length < n) {
        var c = boneChildren(out[out.length - 1]);
        if (!c.length) break;
        // 手部可能分叉成手指：取离父骨最近“主干”（第一个）
        out.push(c[0]);
      }
      return out;
    }
    var aL = chain(armL, 4), aR = chain(armR, 4), lL = chain(legL, 4), lR = chain(legR, 4);
    // 自动绑骨的第一节手臂骨多为“锁骨”（几乎水平），此时手臂从第二节开始
    function armOffset(a) {
      if (a.length < 3) return 0;
      var p0 = pos.get(a[0]), p1 = pos.get(a[1]);
      return Math.abs(p1.x - p0.x) > Math.abs(p1.y - p0.y) * 1.4 ? 1 : 0;
    }
    var oL = armOffset(aL), oR = armOffset(aR);
    var clavL = oL ? aL[0] : null, clavR = oR ? aR[0] : null;
    aL = aL.slice(oL); aR = aR.slice(oR);
    var rig = {
      hips: hips, spine: spine, chest: chest, head: head,
      clavL: clavL, clavR: clavR,
      upperArmL: aL[0], foreArmL: aL[1], handL: aL[2],
      upperArmR: aR[0], foreArmR: aR[1], handR: aR[2],
      thighL: lL[0], shinL: lL[1], footL: lL[2], toeL: lL[3],
      thighR: lR[0], shinR: lR[1], footR: lR[2], toeR: lR[3],
      pos: pos
    };
    return rig;
  }

  // ------------------------------------------------------------------
  // 程序化动画器
  // ------------------------------------------------------------------
  function Animator(root, rig) {
    this.root = root;
    this.rig = rig;
    this.entries = new Map();
    root.updateMatrixWorld(true);
    var rootInvQ = new THREE.Quaternion();
    root.getWorldQuaternion(rootInvQ).invert();
    var self = this;
    var all = [];
    root.traverse(function (o) { if (o.isBone) all.push(o); });
    all.forEach(function (b) {
      var P = new THREE.Quaternion();
      b.parent.getWorldQuaternion(P);
      P.premultiply(rootInvQ);
      self.entries.set(b, {
        rest: b.quaternion.clone(),
        restPos: b.position.clone(),
        P: P,
        Pinv: P.clone().invert()
      });
    });
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
  }
  Animator.prototype.reset = function () {
    this.entries.forEach(function (en, b) { b.quaternion.copy(en.rest); b.position.copy(en.restPos); });
  };
  // 在模型空间（父骨静止坐标系）叠加欧拉旋转
  Animator.prototype.rot = function (bone, x, y, z) {
    if (!bone) return;
    var en = this.entries.get(bone);
    if (!en) return;
    this._e.set(x || 0, y || 0, z || 0, 'YXZ');
    this._q.setFromEuler(this._e);
    // q_local = P^-1 * R * P * rest
    bone.quaternion.copy(en.Pinv).multiply(this._q).multiply(en.P).multiply(en.rest);
  };

  // ------------------------------------------------------------------
  // 角色：封装模型 + 程序化姿态
  // ------------------------------------------------------------------
  var TARGET_HEIGHT = 1.22;

  function prepareMaterials(obj, opts) {
    obj.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
        o.frustumCulled = false;
        var m = o.material;
        if (m) {
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = 0.6;
            if (opts && opts.lowQuality) {
              m.normalMap = null;
              m.needsUpdate = true;
            }
          }
          m.side = THREE.FrontSide;
        }
      }
    });
  }

  function Character(id, gltf, opts) {
    this.id = id;
    this.group = new THREE.Group();     // 世界位置/朝向
    this.body = new THREE.Group();      // 姿态偏移（弹跳/倾斜）
    this.group.add(this.body);
    var model = THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene;
    this.model = model;
    prepareMaterials(model, opts);
    // 尺寸归一化
    model.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(model);
    var size = new THREE.Vector3(); box.getSize(size);
    var h = size.y || 1;
    var s = TARGET_HEIGHT / h;
    model.scale.setScalar(s);
    model.position.y = -box.min.y * s;
    this.scale = s;
    this.body.add(model);
    this.rig = analyseRig(model);
    this.anim = this.rig ? new Animator(model, this.rig) : null;
    this.fallback = !this.rig;
    this.t = 0;
    // 模型空间 → 世界：脚的位置（用于盖脚印）
    this._v = new THREE.Vector3();
  }

  Character.prototype.footWorld = function (side, out) {
    var b = this.rig ? (side < 0 ? this.rig.footL : this.rig.footR) : null;
    out = out || new THREE.Vector3();
    if (b) {
      b.getWorldPosition(out);
    } else {
      this.group.getWorldPosition(out);
      out.x += side < 0 ? 0.14 : -0.14;
    }
    return out;
  };

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /**
   * pose: {
   *  mode: 'idle'|'run'|'rage'|'jump'|'slide'|'skate'|'eat'|'crash'|'cheer'|'stumble'
   *  phase: 跑步相位（弧度）, t: 全局时间, air: 空中进度 0..1, lean: 侧倾
   * }
   */
  Character.prototype.applyPose = function (p) {
    var A = this.anim, R = this.rig;
    var body = this.body;
    var t = p.t || 0;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    if (!A) {
      // 无骨架兜底：整体摆动
      body.position.y = Math.abs(Math.sin(p.phase || t * 6)) * 0.08;
      body.rotation.z = Math.sin(p.phase || 0) * 0.08;
      return;
    }
    A.reset();
    var ph = p.phase || 0;
    var s = Math.sin(ph), c = Math.cos(ph);
    var mode = p.mode;
    var spineN = R.spine.length;
    var i;

    if (mode === 'run' || mode === 'rage' || mode === 'skate') {
      var rage = mode === 'rage';
      var skate = mode === 'skate';
      var amp = rage ? 1.05 : (skate ? 0.55 : 0.85);
      // 腿：大腿前后摆，小腿在后摆时弯曲
      var thL = -s * amp, thR = s * amp;
      var knL = 0.15 + Math.max(0, c) * (rage ? 1.35 : 1.1);
      var knR = 0.15 + Math.max(0, -c) * (rage ? 1.35 : 1.1);
      if (skate) {
        // 滑冰：左右蹬冰，腿向外侧推
        A.rot(R.thighL, -0.25 + s * 0.25, 0, 0.12 + Math.max(0, s) * 0.42);
        A.rot(R.thighR, -0.25 - s * 0.25, 0, -0.12 - Math.max(0, -s) * 0.42);
        A.rot(R.shinL, 0.45, 0, 0);
        A.rot(R.shinR, 0.45, 0, 0);
      } else {
        A.rot(R.thighL, thL, 0, 0.03);
        A.rot(R.thighR, thR, 0, -0.03);
        A.rot(R.shinL, knL, 0, 0);
        A.rot(R.shinR, knR, 0, 0);
        A.rot(R.footL, -thL * 0.4 - 0.1, 0, 0);
        A.rot(R.footR, -thR * 0.4 - 0.1, 0, 0);
      }
      var bob = Math.abs(c);
      body.position.y = (skate ? 0.03 : 0.07) * bob;
      // 身体
      var leanF = rage ? 0.28 : (skate ? 0.2 : 0.14);
      var laughShake = Math.sin(t * (rage ? 34 : 22)) * (rage ? 0.07 : 0.045);
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], leanF / spineN + laughShake / spineN, s * 0.06 / spineN, (skate ? -s * 0.12 : 0) / spineN);
      }
      body.rotation.z = skate ? s * 0.12 : -s * 0.035;
      body.rotation.y = skate ? s * 0.12 : s * 0.05;
      // 头：仰头大笑 + 抖动
      A.rot(R.head, (rage ? -0.42 : -0.22) + laughShake * 1.5, Math.sin(t * 5) * 0.08, Math.sin(t * 13) * 0.05);
      if (rage) {
        // 狂笑甩臂：前后高速狂甩，减少左右外展防止连体衣拉扯
        var w = t * 21;
        A.rot(R.clavL, 0, 0, 0.08 + Math.cos(w) * 0.06);
        A.rot(R.clavR, 0, 0, -0.08 - Math.cos(w) * 0.06);
        A.rot(R.upperArmL, -0.85 + Math.sin(w) * 1.1, 0, 0.25 + Math.cos(w) * 0.12);
        A.rot(R.upperArmR, -0.85 - Math.sin(w) * 1.1, 0, -0.25 - Math.cos(w) * 0.12);
        A.rot(R.foreArmL, -0.55 - Math.max(0, Math.sin(w)) * 0.85, 0, 0);
        A.rot(R.foreArmR, -0.55 - Math.max(0, -Math.sin(w)) * 0.85, 0, 0);
      } else if (skate) {
        // 滑冰微张双臂保持平衡
        A.rot(R.upperArmL, -0.2 + s * 0.15, 0, 0.32 + s * 0.08);
        A.rot(R.upperArmR, -0.2 - s * 0.15, 0, -0.32 + s * 0.08);
        A.rot(R.foreArmL, -0.35, 0, 0);
        A.rot(R.foreArmR, -0.35, 0, 0);
      } else {
        // 捂肚子跑：双手抱住肚皮，随笑声颤抖
        var shake = Math.sin(t * 22) * 0.06;
        A.rot(R.upperArmL, -0.38 + shake + s * 0.06, 0.1, -0.12);
        A.rot(R.upperArmR, -0.38 - shake - s * 0.06, -0.1, 0.12);
        A.rot(R.foreArmL, -1.25, 0.2, -0.3);
        A.rot(R.foreArmR, -1.25, -0.2, 0.3);
      }
    } else if (mode === 'jump') {
      var a = clamp(p.air || 0, 0, 1);
      var tuck = Math.sin(a * Math.PI);
      A.rot(R.thighL, -0.9 * tuck - 0.1, 0, 0.1);
      A.rot(R.thighR, -0.6 * tuck + 0.2, 0, -0.1);
      A.rot(R.shinL, 1.3 * tuck + 0.2, 0, 0);
      A.rot(R.shinR, 1.0 * tuck + 0.3, 0, 0);
      A.rot(R.upperArmL, -0.9 * tuck - 0.15, 0, 0.18 + 0.12 * tuck);
      A.rot(R.upperArmR, -0.9 * tuck - 0.15, 0, -0.18 - 0.12 * tuck);
      A.rot(R.foreArmL, -0.4, 0, 0);
      A.rot(R.foreArmR, -0.4, 0, 0);
      A.rot(R.head, -0.35, 0, Math.sin(t * 14) * 0.05);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], -0.12 / spineN, 0, 0);
      if (p.flip) body.rotation.x = -a * Math.PI * 2;
    } else if (mode === 'slide') {
      // 肚皮朝天后仰滑铲，双腿前伸犁雪
      body.rotation.x = -1.05;
      body.position.y = 0.16;
      body.position.z = -0.25;
      A.rot(R.thighL, -1.15, 0, 0.18);
      A.rot(R.thighR, -1.15, 0, -0.18);
      A.rot(R.shinL, 0.15, 0, 0);
      A.rot(R.shinR, 0.15, 0, 0);
      A.rot(R.upperArmL, -0.25, 0, 0.25 + Math.sin(t * 20) * 0.08);
      A.rot(R.upperArmR, -0.25, 0, -0.25 - Math.sin(t * 20) * 0.08);
      A.rot(R.head, 0.75 + Math.sin(t * 26) * 0.06, 0, 0);
    } else if (mode === 'eat') {
      // 开局：蹲在雪地偷吃烤红薯
      var chew = Math.sin(t * 9);
      body.position.y = -0.18;
      A.rot(R.thighL, -1.3, 0, 0.3);
      A.rot(R.thighR, -1.3, 0, -0.3);
      A.rot(R.shinL, 1.9, 0, 0);
      A.rot(R.shinR, 1.9, 0, 0);
      A.rot(R.footL, -0.5, 0, 0);
      A.rot(R.footR, -0.5, 0, 0);
      A.rot(R.upperArmL, -0.7, 0, -0.15);
      A.rot(R.upperArmR, -0.7, 0, 0.15);
      A.rot(R.foreArmL, -1.35 + chew * 0.12, 0.3, -0.25);
      A.rot(R.foreArmR, -1.35 + chew * 0.12, -0.3, 0.25);
      A.rot(R.head, 0.25 + chew * 0.07, Math.sin(t * 2.3) * 0.2, 0);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], 0.35 / spineN, 0, 0);
    } else if (mode === 'scared') {
      // 发现雪怪：回头惊吓
      var k = clamp(p.k || 0, 0, 1);
      body.position.y = Math.sin(k * Math.PI) * 0.35;
      A.rot(R.upperArmL, -0.5, 0, 0.9 * k);
      A.rot(R.upperArmR, -0.5, 0, -0.9 * k);
      A.rot(R.head, -0.3, 0.9 * k, 0);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], -0.15 / spineN, 0.5 * k / spineN, 0);
    } else if (mode === 'crash') {
      var cr = clamp(p.k || 0, 0, 1);
      body.rotation.x = -1.35 * cr;
      body.position.y = 0.12 * cr;
      A.rot(R.upperArmL, -0.6 * cr, 0, 0.55 * cr);
      A.rot(R.upperArmR, -0.6 * cr, 0, -0.55 * cr);
      A.rot(R.thighL, -1.1 * cr, 0, 0.3);
      A.rot(R.thighR, -0.8 * cr, 0, -0.3);
      A.rot(R.head, 0.4 * cr + Math.sin(t * 30) * 0.05 * cr, 0, 0);
    } else if (mode === 'cheer') {
      // 商店展示：抱肚子仰天哈哈大笑 + 开心跺脚晃动（不大幅抬腋避免连体衣蒙皮拉伸）
      var laugh = Math.sin(t * 15);
      var bounce = Math.abs(Math.sin(t * 7.5));
      body.position.y = bounce * 0.03;
      body.rotation.z = Math.sin(t * 3.75) * 0.035;
      A.rot(R.head, -0.32 + laugh * 0.07, Math.sin(t * 1.4) * 0.22, 0);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], (-0.1 + laugh * 0.04) / spineN, Math.sin(t * 3.75) * 0.05 / spineN, 0);
      A.rot(R.upperArmL, -0.42 + laugh * 0.08, 0.12, -0.08);
      A.rot(R.foreArmL, -1.2 + Math.sin(t * 15) * 0.12, 0.22, -0.25);
      A.rot(R.upperArmR, -0.42 - laugh * 0.08, -0.12, 0.08);
      A.rot(R.foreArmR, -1.2 - Math.sin(t * 15) * 0.12, -0.22, 0.25);
      A.rot(R.thighL, -bounce * 0.14, 0, 0.05);
      A.rot(R.thighR, -(1 - bounce) * 0.14, 0, -0.05);
    } else {
      // idle：呼吸
      var br = Math.sin(t * 2.4);
      body.position.y = br * 0.008;
      A.rot(R.head, -0.08 + br * 0.03, Math.sin(t * 0.8) * 0.2, 0);
      A.rot(R.upperArmL, -0.1, 0, 0.12 + br * 0.03);
      A.rot(R.upperArmR, -0.1, 0, -0.12 - br * 0.03);
    }
    if (p.lean) body.rotation.z += p.lean;
  };

  // ------------------------------------------------------------------
  // 兜底的程序化奶蛙（加载失败时使用）
  // ------------------------------------------------------------------
  function buildFallback() {
    var g = new THREE.Group();
    var yellow = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.7 });
    var cream = new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.8 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 });
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), yellow);
    body.scale.set(1, 1.15, 0.95); body.position.y = 0.55; g.add(body);
    var belly = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 14), cream);
    belly.position.set(0, 0.5, 0.17); belly.scale.set(1, 1.1, 0.6); g.add(belly);
    [-1, 1].forEach(function (sx) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), cream);
      eye.position.set(0.16 * sx, 1.0, 0.18); g.add(eye);
      var pu = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), dark);
      pu.position.set(0.16 * sx, 1.0, 0.26); g.add(pu);
      var leg = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), yellow);
      leg.position.set(0.18 * sx, 0.1, 0.02); leg.scale.set(1, 0.7, 1.4); g.add(leg);
    });
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return { scene: g };
  }

  SR.Models = {
    load: loadGLTF,
    create: function (id, opts) {
      return loadGLTF(id).then(function (gltf) {
        return new Character(id, gltf, opts);
      }).catch(function (err) {
        console.warn('[naiwa] model load failed, fallback', id, err);
        return new Character(id, buildFallback(), opts);
      });
    },
    analyseRig: analyseRig,
    TARGET_HEIGHT: TARGET_HEIGHT
  };
})(window);
