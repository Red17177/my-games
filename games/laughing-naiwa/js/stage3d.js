/* 会大笑的奶蛙 3D · 新版 SkinnedMesh 骨骼互动舞台、精准部位拾取与捧腹狂笑动画引擎
 * - 共享加载 ../naiwa-run-3d/assets/models/<id>.glb.js（5 套最新无粘连骨骼模型，兼容 file://）
 * - 正则 + 拓扑双保险骨架识别 + 四元数 slerp 平滑插值（彻底告别硬切与手臂穿肚）
 * - 包围盒自动朝向 (+Z)、统一视觉身高与脚底稳踩舞台地面 y = 0
 * - 角色局部空间 6 部位射线精准判定（旋转任意角度不偏位）
 * - Lv.4 终极捧腹狂笑：弯腰前倾 + 双手紧捂圆肚皮 + 剧烈抖肩 + 头颈后仰 + 眯眼露牙卡通表情切换
 */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};
  var THREE = global.THREE;
  var C = LN.CONFIG;

  var TARGET_HEIGHT = 1.24;

  // 兼容旧皮肤 ID 别名（nainaiwa -> naimei，nailong -> naiyan）
  var LEGACY_SKIN_MAP = {
    nainaiwa: 'naimei',
    nailong: 'naiyan'
  };

  function resolveSkinId(id) {
    if (!id) return 'naiwa';
    return LEGACY_SKIN_MAP[id] || id;
  }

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

  // 头顶眩晕金星圈 + 3D 粒子池（火苗 / 冰晶 / 屁雾 / 彩带）
  var dizzyRing = null;
  var particles = [];
  var sharedGeom = {};
  var sharedMat = {};
  var sharedLaughTextures = null;

  // 舞台交互状态
  var yaw = 0.08;
  var targetYaw = 0.08;
  var shakeRoll = 0;
  var shakeVel = 0;
  var bellySquash = 0;

  var action = {
    type: 'none', // none|bonk|dizzy|belly|armpitL|armpitR|footL|footR|chili|ice|chicken|fart
    timer: 0,
    dur: 0.5
  };

  // 复用的临时数学对象（避免帧循环 GC）
  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var tmpV = new THREE.Vector3();
  var tmpV2 = new THREE.Vector3();
  var tmpV3 = new THREE.Vector3();
  var tmpOff = new THREE.Vector3();
  var tmpQ = new THREE.Quaternion();
  var tmpInvMat = new THREE.Matrix4();
  var tmpLocalRay = new THREE.Ray();
  var tmpBox = new THREE.Box3();
  var tmpHit = new THREE.Vector3();

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dampFactor(rate, dt) {
    if (dt <= 0) return 0;
    return 1 - Math.exp(-rate * dt);
  }
  function dampAngle(cur, target, alpha) {
    var diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * alpha;
  }

  // ---------------- GLB 加载（复用 naiwa-run-3d 共享最新 base64 模型，兼容 file://） ----------------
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
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadGLTF(id) {
    var rid = resolveSkinId(id);
    if (modelCache[rid]) return modelCache[rid];
    modelCache[rid] = loadScript('../naiwa-run-3d/assets/models/' + rid + '.glb.js').then(function () {
      var b64 = global.NAIWA_GLB && global.NAIWA_GLB[rid];
      if (!b64) throw new Error('missing glb ' + rid);
      var buf = b64ToBuf(b64);
      global.NAIWA_GLB[rid] = null;
      return new Promise(function (resolve, reject) {
        new THREE.GLTFLoader().parse(buf, './', resolve, reject);
      });
    });
    modelCache[rid].catch(function () { delete modelCache[rid]; });
    return modelCache[rid];
  }

  // ---------------- 通用骨架识别：正则模糊匹配 + 空间拓扑双保险 ----------------
  function isBone(o) { return !!(o && o.isBone); }
  function boneChildren(b) { return b ? b.children.filter(isBone) : []; }

  function normBoneName(name) {
    return String(name || '')
      .replace(/^(mixamorig\d*[:_]?|bip\d+[\s_]?|j_bip_[\w]_?|cc_base_|def[-_.]|org[-_.]|mch[-_.]|valvebiped\.bip01_?|armature\|)/i, '')
      .toLowerCase();
  }

  function isLeftName(n) {
    return /(^|[._\-\s:])(l|left|lt)([._\-\s:]|$)|left|\bl_|_l\b|\.l\b/.test(n);
  }
  function isRightName(n) {
    return /(^|[._\-\s:])(r|right|rt)([._\-\s:]|$)|right|\br_|_r\b|\.r\b/.test(n);
  }

  var BONE_PATTERNS = {
    hips: [/\bhips?\b/, /\bpelvis\b/, /\broot_?hips?\b/, /\bcog\b/],
    chest: [/\bupper_?chest\b/, /\bchest\b/, /\bspine_?0?[23]\b/, /\btorso\b/, /\bribcage\b/],
    spine: [/\bspine\b/, /\bspine_?0?[01]\b/, /\bwaist\b/, /\babdomen\b/, /\bback\b/],
    head: [/\bhead\b/, /\bskull\b/, /\bneck_?head\b/],
    clavicle: [/\bclavicle\b/, /\bshoulder\b/, /\bcollar\b/],
    upperArm: [/\bupper_?arm\b/, /\bup_?arm\b/, /\barm\b(?!.*fore|.*lower)/, /\bhumerus\b/, /\bbicep\b/],
    foreArm: [/\bfore_?arm\b/, /\blower_?arm\b/, /\blow_?arm\b/, /\belbow\b/],
    hand: [/\bhand\b/, /\bwrist\b/, /\bpalm\b/],
    thigh: [/\bthigh\b/, /\bup_?leg\b/, /\bupper_?leg\b/, /\bhip_?leg\b/, /\bfemur\b/],
    calf: [/\bcalf\b/, /\bshin\b/, /\blower_?leg\b/, /\blow_?leg\b/, /\bleg\b(?!.*up|.*upper)/, /\bknee\b/],
    foot: [/\bfoot\b/, /\bankle\b/],
    toe: [/\btoe\b/, /\bball\b/, /\bfoot_?end\b/]
  };

  function matchAny(name, list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].test(name)) return true;
    }
    return false;
  }

  function isFingerOrExtra(name) {
    return /(thumb|index|middle|ring|pinky|little|finger|metacarpal|phalanx|twist|roll|helper|ik|target|pole|eye|jaw|hair|tail|wing)/.test(name);
  }

  function mapByRegex(bones) {
    var mapped = { spineList: [] };
    var hitCount = 0;

    function assign(slot, bone) {
      if (!bone || mapped[slot]) return;
      mapped[slot] = bone;
      hitCount++;
    }

    bones.forEach(function (b) {
      var n = normBoneName(b.name);
      if (!n || isFingerOrExtra(n)) return;
      var L = isLeftName(n);
      var R = isRightName(n);

      if (!L && !R) {
        if (matchAny(n, BONE_PATTERNS.hips)) assign('hips', b);
        else if (matchAny(n, BONE_PATTERNS.head)) assign('head', b);
        else if (matchAny(n, BONE_PATTERNS.chest)) {
          assign('chest', b);
          mapped.spineList.push(b);
        } else if (matchAny(n, BONE_PATTERNS.spine)) {
          mapped.spineList.push(b);
        }
        return;
      }

      var side = L ? 'left' : 'right';
      if (matchAny(n, BONE_PATTERNS.foreArm)) assign(side + 'ForeArm', b);
      else if (matchAny(n, BONE_PATTERNS.clavicle)) assign(side + 'Clavicle', b);
      else if (matchAny(n, BONE_PATTERNS.upperArm)) assign(side + 'UpperArm', b);
      else if (matchAny(n, BONE_PATTERNS.hand)) assign(side + 'Hand', b);
      else if (matchAny(n, BONE_PATTERNS.thigh)) assign(side + 'Thigh', b);
      else if (matchAny(n, BONE_PATTERNS.calf)) assign(side + 'Calf', b);
      else if (matchAny(n, BONE_PATTERNS.toe)) assign(side + 'Toe', b);
      else if (matchAny(n, BONE_PATTERNS.foot)) assign(side + 'Foot', b);
    });

    ['left', 'right'].forEach(function (side) {
      var ua = mapped[side + 'UpperArm'];
      var fa = mapped[side + 'ForeArm'];
      var cl = mapped[side + 'Clavicle'];
      if (!ua && cl && fa && boneChildren(cl).indexOf(fa) >= 0) {
        mapped[side + 'UpperArm'] = cl;
        mapped[side + 'Clavicle'] = null;
      }
      if (ua && !fa) {
        var ch = boneChildren(ua);
        if (ch.length) mapped[side + 'ForeArm'] = ch[0];
      }
      var th = mapped[side + 'Thigh'];
      var cf = mapped[side + 'Calf'];
      if (th && !cf) {
        var lch = boneChildren(th);
        if (lch.length) mapped[side + 'Calf'] = lch[0];
      }
    });

    mapped.hitCount = hitCount;
    return mapped;
  }

  function mapByTopology(bones, pos) {
    var hips = bones.find(function (b) { return !isBone(b.parent); }) || bones[0];
    var hc = boneChildren(hips);
    if (hc.length < 3) {
      for (var k = 0; k < hc.length; k++) {
        if (boneChildren(hc[k]).length >= 3) {
          hips = hc[k];
          hc = boneChildren(hips);
          break;
        }
      }
    }
    if (hc.length < 3) return null;

    hc = hc.slice().sort(function (a, b) { return pos.get(b).y - pos.get(a).y; });
    var spine0 = hc[0];
    var legs = hc.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    // 模型朝向 +Z，+X 为角色左手边
    var legL = legs[0], legR = legs[legs.length - 1];

    var spine = [];
    var cur = spine0, chest = null;
    for (var guard = 0; guard < 10 && cur; guard++) {
      spine.push(cur);
      var cc = boneChildren(cur);
      if (cc.length >= 3) { chest = cur; break; }
      if (!cc.length) break;
      cc = cc.slice().sort(function (a, b) { return pos.get(b).y - pos.get(a).y; });
      cur = cc[0];
    }
    if (!chest) chest = spine[spine.length - 1] || spine0;

    var cc2 = boneChildren(chest).slice().sort(function (a, b) {
      return Math.abs(pos.get(a).x) - Math.abs(pos.get(b).x);
    });
    var head = cc2[0] || null;
    var arms = cc2.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    var armL = arms[0] || null, armR = arms[arms.length - 1] || null;

    function chain(b, n) {
      if (!b) return [];
      var out = [b];
      while (out.length < n) {
        var c = boneChildren(out[out.length - 1]);
        if (!c.length || c.length > 1) break;
        out.push(c[0]);
      }
      return out;
    }

    var aL = chain(armL, 4), aR = chain(armR, 4);
    var lL = chain(legL, 4), lR = chain(legR, 4);

    // 检测首段水平锁骨（5 套新模型 bone_6->bone_7 均满足水平跨度比 > 2.2）
    function armOffset(a) {
      if (a.length < 3) return 0;
      var p0 = pos.get(a[0]), p1 = pos.get(a[1]);
      return Math.abs(p1.x - p0.x) > Math.abs(p1.y - p0.y) * 1.35 ? 1 : 0;
    }

    var oL = armOffset(aL), oR = armOffset(aR);
    var leftClavicle = oL ? aL[0] : null;
    var rightClavicle = oR ? aR[0] : null;
    aL = aL.slice(oL);
    aR = aR.slice(oR);

    return {
      hips: hips,
      spine: spine,
      chest: chest,
      head: head,
      leftClavicle: leftClavicle,
      rightClavicle: rightClavicle,
      leftUpperArm: aL[0] || null,
      leftForeArm: aL[1] || null,
      leftHand: aL[2] || null,
      rightUpperArm: aR[0] || null,
      rightForeArm: aR[1] || null,
      rightHand: aR[2] || null,
      leftThigh: lL[0] || null,
      leftCalf: lL[1] || null,
      leftFoot: lL[2] || null,
      leftToe: lL[3] || null,
      rightThigh: lR[0] || null,
      rightCalf: lR[1] || null,
      rightFoot: lR[2] || null,
      rightToe: lR[3] || null
    };
  }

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

    var rx = mapByRegex(bones);
    var topo = mapByTopology(bones, pos) || {};
    function pick(key) { return rx[key] || topo[key] || null; }

    var spineArr = rx.spineList && rx.spineList.length ? rx.spineList.slice() : (topo.spine ? topo.spine.slice() : []);
    spineArr.sort(function (a, b) {
      var pa = pos.get(a), pb = pos.get(b);
      return (pa ? pa.y : 0) - (pb ? pb.y : 0);
    });

    var rig = {
      hips: pick('hips'),
      spine: spineArr,
      chest: pick('chest') || (spineArr.length ? spineArr[spineArr.length - 1] : null),
      head: pick('head'),
      clavL: pick('leftClavicle'),
      clavR: pick('rightClavicle'),
      upperArmL: pick('leftUpperArm'),
      foreArmL: pick('leftForeArm'),
      handL: pick('leftHand'),
      upperArmR: pick('rightUpperArm'),
      foreArmR: pick('rightForeArm'),
      handR: pick('rightHand'),
      thighL: pick('leftThigh'),
      shinL: pick('leftCalf'),
      footL: pick('leftFoot'),
      toeL: pick('leftToe'),
      thighR: pick('rightThigh'),
      shinR: pick('rightCalf'),
      footR: pick('rightFoot'),
      toeR: pick('rightToe'),
      pos: pos
    };

    var core = ['hips', 'chest', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'thighR', 'shinR'];
    var mappedCount = 0;
    for (var i = 0; i < core.length; i++) if (rig[core[i]]) mappedCount++;
    return mappedCount >= 6 ? rig : null;
  }

  // ---------------- 平滑四元数骨骼动画器（slerp 过渡，零跳帧） ----------------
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
      self.entries.set(b, {
        rest: b.quaternion.clone(),
        currentQ: b.quaternion.clone(),
        targetQ: b.quaternion.clone(),
        P: P,
        Pinv: P.clone().invert()
      });
    });
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._initialized = false;
  }

  Animator.prototype.beginPose = function () {
    this.entries.forEach(function (en) { en.targetQ.copy(en.rest); });
  };

  Animator.prototype.rot = function (bone, x, y, z) {
    if (!bone) return;
    var en = this.entries.get(bone);
    if (!en) return;
    this._e.set(x || 0, y || 0, z || 0, 'YXZ');
    this._q.setFromEuler(this._e);
    en.targetQ.copy(en.Pinv).multiply(this._q).multiply(en.P).multiply(en.rest);
  };

  Animator.prototype.commit = function (alpha) {
    var a = !this._initialized ? 1 : clamp(alpha, 0, 1);
    this._initialized = true;
    this.entries.forEach(function (en, b) {
      if (a >= 0.999) en.currentQ.copy(en.targetQ);
      else en.currentQ.slerp(en.targetQ, a);
      b.quaternion.copy(en.currentQ);
    });
  };

  // ---------------- 狂笑表情驱动：优先 MorphTarget，缺失自动挂载 3D 卡通曲面贴片 ----------------
  function scanMorphTargets(model) {
    var list = [];
    model.traverse(function (o) {
      if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) {
        var dict = o.morphTargetDictionary;
        var mouthIdx = [], eyeIdx = [], smileIdx = [];
        Object.keys(dict).forEach(function (k) {
          var lk = k.toLowerCase();
          var idx = dict[k];
          if (/(jaw_?open|mouth_?open|open_?mouth|aa|ah|laugh)/.test(lk)) mouthIdx.push(idx);
          else if (/(eye_?squint|eye_?close|blink|squint|happy_?eye)/.test(lk)) eyeIdx.push(idx);
          else if (/(smile|grin|happy)/.test(lk)) smileIdx.push(idx);
        });
        if (mouthIdx.length || eyeIdx.length || smileIdx.length) {
          list.push({
            influences: o.morphTargetInfluences,
            mouthIdx: mouthIdx,
            eyeIdx: eyeIdx,
            smileIdx: smileIdx
          });
        }
      }
    });
    return list;
  }

  function measureHeadFront(model, rig) {
    var headY = 0.80;
    if (rig && rig.head && rig.pos && rig.pos.get(rig.head)) {
      headY = rig.pos.get(rig.head).y;
    }
    model.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(model);
    var scale = model.scale.x || 1;
    var localMaxY = (box.max.y - model.position.y) / scale;
    var headTopY = Math.max(headY + 0.16, localMaxY);

    var minFaceY = headY + (headTopY - headY) * 0.06;
    var maxFaceY = headY + (headTopY - headY) * 0.86;
    var bestFrontZ = 0.13;
    var maxAbsX = 0.18;
    var sumFrontY = 0, frontCnt = 0;

    model.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var posAttr = o.geometry.attributes.position;
      var count = posAttr.count;
      var step = Math.max(1, Math.floor(count / 3500));
      var localMaxZ = -1e9;
      var localMaxX = 0;
      for (var i = 0; i < count; i += step) {
        var x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
        if (y >= minFaceY && y <= maxFaceY) {
          if (Math.abs(x) > localMaxX) localMaxX = Math.abs(x);
          if (Math.abs(x) < 0.13 && z > localMaxZ) localMaxZ = z;
        }
      }
      if (localMaxZ > -10) {
        bestFrontZ = localMaxZ;
        maxAbsX = Math.max(0.14, localMaxX);
        for (var j = 0; j < count; j += step) {
          var x2 = posAttr.getX(j), y2 = posAttr.getY(j), z2 = posAttr.getZ(j);
          if (y2 >= minFaceY && y2 <= maxFaceY && Math.abs(x2) < 0.12 && z2 >= localMaxZ - 0.035) {
            sumFrontY += y2;
            frontCnt++;
          }
        }
      }
    });

    var centerY = frontCnt > 8 ? (sumFrontY / frontCnt) : (headY + (headTopY - headY) * 0.44);
    var headRadius = clamp(maxAbsX * 0.88, 0.14, 0.23);
    return { centerY: centerY, frontZ: bestFrontZ, radius: headRadius };
  }

  // 生成轻量化 3D 卡通狂笑贴片纹理（纯矢量 Canvas 路径，零模糊阴影开销）
  function getLaughFaceTextures() {
    if (sharedLaughTextures) return sharedLaughTextures;
    if (typeof document === 'undefined') return null;

    // 1. 眯成上弯月牙弧线的狂笑双眼 + 腮红
    var eyeCanvas = document.createElement('canvas');
    eyeCanvas.width = 256;
    eyeCanvas.height = 128;
    var ec = eyeCanvas.getContext('2d');
    ec.clearRect(0, 0, 256, 128);
    ec.lineCap = 'round';
    ec.lineJoin = 'round';

    ec.fillStyle = 'rgba(255, 118, 92, 0.36)';
    ec.beginPath();
    ec.ellipse(46, 92, 24, 13, 0, 0, Math.PI * 2);
    ec.ellipse(210, 92, 24, 13, 0, 0, Math.PI * 2);
    ec.fill();

    function drawSquintEye(cx, cy, dir) {
      ec.strokeStyle = 'rgba(138, 72, 20, 0.45)';
      ec.lineWidth = 17;
      ec.beginPath();
      ec.moveTo(cx - 34 * dir, cy + 16);
      ec.quadraticCurveTo(cx - 4 * dir, cy - 22, cx + 32 * dir, cy + 8);
      ec.stroke();

      ec.strokeStyle = '#1b1210';
      ec.lineWidth = 13;
      ec.beginPath();
      ec.moveTo(cx - 34 * dir, cy + 12);
      ec.quadraticCurveTo(cx - 4 * dir, cy - 26, cx + 32 * dir, cy + 5);
      ec.stroke();

      ec.strokeStyle = 'rgba(42, 24, 16, 0.55)';
      ec.lineWidth = 5;
      ec.beginPath();
      ec.moveTo(cx - 22 * dir, cy + 16);
      ec.quadraticCurveTo(cx, cy + 6, cx + 22 * dir, cy + 13);
      ec.stroke();
    }
    drawSquintEye(66, 62, 1);
    drawSquintEye(190, 62, -1);

    var eyeTex = new THREE.CanvasTexture(eyeCanvas);
    eyeTex.needsUpdate = true;

    // 2. 张大露上下白牙与红舌的狂笑大嘴
    var mouthCanvas = document.createElement('canvas');
    mouthCanvas.width = 256;
    mouthCanvas.height = 256;
    var mc = mouthCanvas.getContext('2d');
    mc.clearRect(0, 0, 256, 256);

    function mouthPath(ctx) {
      ctx.beginPath();
      ctx.moveTo(30, 56);
      ctx.quadraticCurveTo(128, 22, 226, 56);
      ctx.bezierCurveTo(234, 132, 200, 224, 128, 232);
      ctx.bezierCurveTo(56, 224, 22, 132, 30, 56);
      ctx.closePath();
    }

    mouthPath(mc);
    mc.fillStyle = '#24090e';
    mc.fill();

    mc.save();
    mouthPath(mc);
    mc.clip();

    mc.fillStyle = '#3b0e18';
    mc.beginPath();
    mc.ellipse(128, 136, 86, 68, 0, 0, Math.PI * 2);
    mc.fill();

    mc.fillStyle = '#e0536d';
    mc.beginPath();
    mc.ellipse(128, 212, 68, 44, 0, 0, Math.PI * 2);
    mc.fill();
    mc.fillStyle = '#f2798f';
    mc.beginPath();
    mc.ellipse(128, 206, 46, 22, 0, 0, Math.PI * 2);
    mc.fill();

    // 上排亮白牙齿与齿缝
    mc.fillStyle = '#ffffff';
    mc.beginPath();
    mc.moveTo(28, 42);
    mc.quadraticCurveTo(128, 18, 228, 42);
    mc.lineTo(216, 86);
    mc.quadraticCurveTo(128, 72, 40, 86);
    mc.closePath();
    mc.fill();

    mc.strokeStyle = 'rgba(195, 198, 212, 0.85)';
    mc.lineWidth = 2.5;
    [68, 98, 128, 158, 188].forEach(function (tx) {
      mc.beginPath();
      mc.moveTo(tx, 34);
      mc.lineTo(tx, 82);
      mc.stroke();
    });

    // 下排微露白牙
    mc.fillStyle = '#f8f9fc';
    mc.beginPath();
    mc.moveTo(64, 206);
    mc.quadraticCurveTo(128, 192, 192, 206);
    mc.lineTo(184, 236);
    mc.quadraticCurveTo(128, 242, 72, 236);
    mc.closePath();
    mc.fill();

    mc.restore();

    mouthPath(mc);
    mc.strokeStyle = '#1b0a0d';
    mc.lineWidth = 10;
    mc.lineJoin = 'round';
    mc.stroke();

    var mouthTex = new THREE.CanvasTexture(mouthCanvas);
    mouthTex.needsUpdate = true;

    sharedLaughTextures = { eyeTex: eyeTex, mouthTex: mouthTex };
    return sharedLaughTextures;
  }

  function attachLaughFaceOverlay(model, rig) {
    var tex = getLaughFaceTextures();
    if (!tex) return null;

    var info = measureHeadFront(model, rig);
    var anchor = new THREE.Group();
    anchor.name = 'NaiwaLaughFace';
    anchor.visible = false;

    var r = info.radius;

    var eyeGeo = new THREE.SphereGeometry(
      r * 1.04, 14, 8,
      -Math.PI * 0.29, Math.PI * 0.58,
      Math.PI * 0.36, Math.PI * 0.20
    );
    eyeGeo.rotateY(-Math.PI * 0.5);
    var eyeMat = new THREE.MeshBasicMaterial({
      map: tex.eyeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.FrontSide
    });
    var eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
    eyeMesh.position.set(0, r * 0.16, -r * 0.90);
    eyeMesh.renderOrder = 12;
    anchor.add(eyeMesh);

    var mouthPivot = new THREE.Group();
    mouthPivot.position.set(0, -r * 0.08, 0.008);
    var mouthGeo = new THREE.SphereGeometry(
      r * 1.05, 14, 10,
      -Math.PI * 0.24, Math.PI * 0.48,
      Math.PI * 0.44, Math.PI * 0.32
    );
    mouthGeo.rotateY(-Math.PI * 0.5);
    var mouthMat = new THREE.MeshBasicMaterial({
      map: tex.mouthTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.FrontSide
    });
    var mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
    mouthMesh.position.set(0, 0, -r * 0.90);
    mouthMesh.renderOrder = 13;
    mouthPivot.add(mouthMesh);
    anchor.add(mouthPivot);

    model.updateMatrixWorld(true);
    var facePosModel = new THREE.Vector3(0, info.centerY, info.frontZ + 0.012);

    if (rig && rig.head) {
      var head = rig.head;
      var worldPos = model.localToWorld(facePosModel.clone());
      var localPos = head.worldToLocal(worldPos);
      anchor.position.copy(localPos);

      var modelQ = new THREE.Quaternion();
      var headQ = new THREE.Quaternion();
      model.getWorldQuaternion(modelQ);
      head.getWorldQuaternion(headQ);
      anchor.quaternion.copy(headQ).invert().multiply(modelQ);

      var modelScale = new THREE.Vector3();
      var headScale = new THREE.Vector3();
      model.getWorldScale(modelScale);
      head.getWorldScale(headScale);
      anchor.scale.set(
        headScale.x ? modelScale.x / headScale.x : 1,
        headScale.y ? modelScale.y / headScale.y : 1,
        headScale.z ? modelScale.z / headScale.z : 1
      );
      head.add(anchor);
    } else {
      anchor.position.copy(facePosModel);
      model.add(anchor);
    }

    return {
      group: anchor,
      eyeMesh: eyeMesh,
      mouthPivot: mouthPivot,
      eyeMat: eyeMat,
      mouthMat: mouthMat,
      baseScale: anchor.scale.clone()
    };
  }

  function updateLaughExpression(ch, level, audioEnv, t, dt) {
    if (!ch) return;
    var targetEye = level >= 4 ? 1.0 : (level === 3 ? 0.38 : 0);
    var targetMouth = level >= 4 ? 1.0 : 0;
    var rate = level >= 4 ? 16 : 18;
    var alpha = dampFactor(rate, dt);

    ch.eyeWeight = lerp(ch.eyeWeight || 0, targetEye, alpha);
    ch.mouthWeight = lerp(ch.mouthWeight || 0, targetMouth, alpha);
    if (targetEye === 0 && ch.eyeWeight < 0.015) ch.eyeWeight = 0;
    if (targetMouth === 0 && ch.mouthWeight < 0.015) ch.mouthWeight = 0;

    var ew = ch.eyeWeight;
    var mw = ch.mouthWeight;
    var beat = 0.5 + 0.5 * Math.sin(t * 26);
    var jawPulse = 0.78 + 0.24 * beat + clamp(audioEnv || 0, 0, 1) * 0.22;

    if (ch.morphs && ch.morphs.length) {
      for (var i = 0; i < ch.morphs.length; i++) {
        var m = ch.morphs[i];
        var j;
        for (j = 0; j < m.mouthIdx.length; j++) m.influences[m.mouthIdx[j]] = mw * clamp(jawPulse, 0, 1);
        for (j = 0; j < m.eyeIdx.length; j++) m.influences[m.eyeIdx[j]] = ew;
        for (j = 0; j < m.smileIdx.length; j++) m.influences[m.smileIdx[j]] = Math.max(ew, mw);
      }
    }

    if (ch.laughFace) {
      var lf = ch.laughFace;
      if (ew <= 0.015 && mw <= 0.015) {
        lf.group.visible = false;
      } else {
        lf.group.visible = true;
        var pop = 0.72 + 0.28 * Math.max(ew, mw);
        lf.group.scale.copy(lf.baseScale).multiplyScalar(pop);
        lf.eyeMesh.visible = ew > 0.015;
        lf.mouthPivot.visible = mw > 0.015;
        lf.eyeMat.opacity = ew;
        lf.mouthMat.opacity = mw;
        lf.eyeMesh.scale.set(1 + 0.05 * beat * ew, 0.94 + 0.09 * (1 - beat) * ew, 1);
        lf.mouthPivot.scale.set(0.94 + 0.10 * (1 - beat), jawPulse, 1);
      }
    }
  }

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

    // 舞台底座与背景圆台（顶面精确位于 y = 0）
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
    dizzyRing.position.set(0, TARGET_HEIGHT + 0.14, 0);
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

  // ---------------- 自动朝向 (+Z) + 包围盒统一身高 + 脚底精准贴地 ----------------
  function normalizeModelTransform(model, preRig) {
    model.updateMatrixWorld(true);
    // 通过脚尖相对脚踝 Z 差判定朝向；若背向镜头 (-Z) 自动旋转 180° 至正脸朝 +Z
    if (preRig && preRig.pos) {
      var fz = 0, cnt = 0;
      var pairs = [
        [preRig.footL, preRig.toeL],
        [preRig.footR, preRig.toeR]
      ];
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i][0], b = pairs[i][1];
        if (a && b && preRig.pos.get(a) && preRig.pos.get(b)) {
          fz += preRig.pos.get(b).z - preRig.pos.get(a).z;
          cnt++;
        }
      }
      if (cnt > 0 && (fz / cnt) < -0.025) {
        model.rotation.y += Math.PI;
        model.updateMatrixWorld(true);
      }
    }

    var box = new THREE.Box3().setFromObject(model);
    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    var scale = TARGET_HEIGHT / (size.y || 1);
    model.scale.setScalar(scale);
    // 脚底精准贴紧舞台圆台 y = 0，水平中心居中防止左右偏心
    model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale * 0.35);
    model.updateMatrixWorld(true);

    var normBox = new THREE.Box3().setFromObject(model);
    var normSize = new THREE.Vector3();
    normBox.getSize(normSize);
    return {
      scale: scale,
      box: normBox,
      width: normSize.x,
      height: normSize.y,
      depth: normSize.z
    };
  }

  // ---------------- 加载与切换 5 套 3D 皮肤模型 ----------------
  function setSkin(skinId) {
    var rid = resolveSkinId(skinId);
    if (loadingSkinId === rid && activeChar && activeChar.id === rid) {
      return Promise.resolve(activeChar);
    }
    loadingSkinId = rid;
    return loadGLTF(rid).then(function (gltf) {
      if (loadingSkinId !== rid) return activeChar;
      var root = new THREE.Group();
      var body = new THREE.Group();
      root.add(body);

      var model = THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene;
      model.traverse(function (o) {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = false;
          o.frustumCulled = false;
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          for (var i = 0; i < mats.length; i++) {
            var m = mats[i];
            if (!m) continue;
            if (m.isMeshStandardMaterial) m.envMapIntensity = 0.65;
            m.side = THREE.FrontSide;
          }
        }
      });
      body.add(model);

      // 先做预分析校正朝向，完成统一缩放与贴地后再提取最终骨架坐标系
      var preRig = analyseRig(model);
      var bounds = normalizeModelTransform(model, preRig);
      var rig = analyseRig(model);
      var anim = rig ? new Animator(model) : null;

      // 狂笑表情：优先 MorphTarget，缺失时挂载贴合脸部的轻量化 3D 卡通贴片
      var morphs = scanMorphTargets(model);
      var laughFace = morphs.length ? null : attachLaughFaceOverlay(model, rig);

      if (dizzyRing) {
        dizzyRing.position.set(0, bounds.height + 0.14, 0);
      }

      if (activeChar) scene.remove(activeChar.root);
      activeChar = {
        id: rid,
        root: root,
        body: body,
        model: model,
        rig: rig,
        anim: anim,
        bounds: bounds,
        morphs: morphs,
        laughFace: laughFace,
        eyeWeight: 0,
        mouthWeight: 0,
        bodyPos: new THREE.Vector3(),
        bodyRot: new THREE.Vector3(),
        bodyReady: false
      };
      scene.add(root);
      return activeChar;
    });
  }

  // ---------------- 3D 射线精准部位拾取（支持任意视角旋转，防漏点/防肚皮抢判定） ----------------
  function raySphereHitDist(ray, center, radius) {
    tmpV3.subVectors(center, ray.origin);
    var tca = tmpV3.dot(ray.direction);
    if (tca < 0) return -1;
    var d2 = tmpV3.dot(tmpV3) - tca * tca;
    var r2 = radius * radius;
    if (d2 > r2) return -1;
    var thc = Math.sqrt(r2 - d2);
    return Math.max(0, tca - thc);
  }

  function addLocalOffset(pos, ox, oy, oz, quat) {
    tmpOff.set(ox, oy, oz).applyQuaternion(quat);
    pos.add(tmpOff);
    return pos;
  }

  function pickZone(clientX, clientY) {
    if (!activeChar || !canvas) return null;
    var rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    var ray = raycaster.ray;

    activeChar.root.updateMatrixWorld(true);
    activeChar.root.getWorldQuaternion(tmpQ);
    var R = activeChar.rig;

    if (R) {
      // 按新模型骨骼实际比例构造 6 个部位碰撞球（偏移随角色朝向旋转）
      var zones = [];

      // 1. 头顶/脑门
      if (R.head) {
        var headPos = R.head.getWorldPosition(new THREE.Vector3());
        addLocalOffset(headPos, 0, 0.13, 0.03, tmpQ);
        zones.push({ id: 'head', pos: headPos, r: 0.25, bias: 0.02 });
      }

      // 2. 左/右咯吱窝（锚定胸骨与上臂之间略下侧，贴紧真实腋窝，与圆肚皮清晰分离）
      if (R.upperArmL && R.chest) {
        var axL = R.chest.getWorldPosition(new THREE.Vector3()).lerp(
          R.upperArmL.getWorldPosition(tmpV), 0.72
        );
        addLocalOffset(axL, 0.02, -0.06, 0.01, tmpQ);
        zones.push({ id: 'armpitL', pos: axL, r: 0.19, bias: -0.05 });
      }
      if (R.upperArmR && R.chest) {
        var axR = R.chest.getWorldPosition(new THREE.Vector3()).lerp(
          R.upperArmR.getWorldPosition(tmpV), 0.72
        );
        addLocalOffset(axR, -0.02, -0.06, 0.01, tmpQ);
        zones.push({ id: 'armpitR', pos: axR, r: 0.19, bias: -0.05 });
      }

      // 3. 左/右脚心（锚定脚踝与脚尖中点，覆盖整个脚掌）
      if (R.footL || R.toeL) {
        var fL = (R.footL || R.toeL).getWorldPosition(new THREE.Vector3());
        if (R.footL && R.toeL) fL.lerp(R.toeL.getWorldPosition(tmpV), 0.5);
        else addLocalOffset(fL, 0, 0, 0.04, tmpQ);
        zones.push({ id: 'footL', pos: fL, r: 0.22, bias: -0.04 });
      }
      if (R.footR || R.toeR) {
        var fR = (R.footR || R.toeR).getWorldPosition(new THREE.Vector3());
        if (R.footR && R.toeR) fR.lerp(R.toeR.getWorldPosition(tmpV), 0.5);
        else addLocalOffset(fR, 0, 0, 0.04, tmpQ);
        zones.push({ id: 'footR', pos: fR, r: 0.22, bias: -0.04 });
      }

      // 4. 圆肚皮（锚定下脊柱与中脊柱之间向前，贴合肚皮正面）
      var bellyBone = (R.spine && R.spine[1]) || (R.spine && R.spine[0]) || R.hips;
      if (bellyBone) {
        var bPos = bellyBone.getWorldPosition(new THREE.Vector3());
        if (R.spine && R.spine[0] && R.spine[1]) {
          bPos.lerp(R.spine[0].getWorldPosition(tmpV), 0.45);
        }
        addLocalOffset(bPos, 0, -0.01, 0.12, tmpQ);
        zones.push({ id: 'belly', pos: bPos, r: 0.26, bias: 0.03 });
      }

      var bestId = null;
      var bestScore = 1e9;
      for (var i = 0; i < zones.length; i++) {
        var z = zones[i];
        var tHit = raySphereHitDist(ray, z.pos, z.r);
        if (tHit < 0) continue;
        // 综合深度距离 + 距球心归一化偏移 + 敏感区优先级，防止大肚皮误吞腋下/脚心
        var radial = ray.distanceToPoint(z.pos) / z.r;
        var score = tHit + radial * 0.18 + z.bias;
        if (score < bestScore) {
          bestScore = score;
          bestId = z.id;
        }
      }
      if (bestId) return bestId;
    }

    // 兜底：若射线命中角色紧致局部包围盒（两球之间缝隙），按高度与左右比例归类，确保零漏点
    var b = activeChar.bounds;
    var h = (b && b.height) || TARGET_HEIGHT;
    var halfW = Math.max(0.24, ((b && b.width) || 0.72) * 0.42);
    var halfD = Math.max(0.22, ((b && b.depth) || 0.50) * 0.55);
    tmpBox.min.set(-halfW, 0, -halfD);
    tmpBox.max.set(halfW, h, halfD);

    tmpInvMat.copy(activeChar.body.matrixWorld).invert();
    tmpLocalRay.copy(ray).applyMatrix4(tmpInvMat);
    if (tmpLocalRay.intersectBox(tmpBox, tmpHit)) {
      var yr = tmpHit.y / h;
      if (yr >= 0.74) return 'head';
      if (yr <= 0.26) return tmpHit.x >= 0 ? 'footL' : 'footR';
      if (yr >= 0.50 && Math.abs(tmpHit.x) >= halfW * 0.44) {
        return tmpHit.x >= 0 ? 'armpitL' : 'armpitR';
      }
      return 'belly';
    }
    return null;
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
        pt.mesh.position.set(
          x + (Math.random() - 0.5) * 0.25,
          y + Math.random() * 0.15,
          z + (Math.random() - 0.5) * 0.2
        );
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
    var norm = (type === 'cushion') ? 'fart' : type;
    if (norm === 'finale') {
      spawnBurst('confetti', 0, TARGET_HEIGHT + 0.18, 0, 36);
      // 终极大笑由 level >= 4 驱动主演出，清理掉旧瞬态动作以免遮挡捧腹狂笑
      action.type = 'none';
      action.timer = 0;
      return;
    }

    action.type = norm;
    action.dur = dur || 0.55;
    action.timer = action.dur;

    if (norm === 'belly') bellySquash = 1.0;
    else if (norm === 'chili') spawnBurst('fire', 0, 0.92, 0.24, 18);
    else if (norm === 'ice') spawnBurst('ice', 0, 0.92, 0.10, 16);
    else if (norm === 'fart') spawnBurst('gas', 0, 0.36, -0.25, 16);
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

  // ---------------- 3D 骨骼姿态驱动（自然垂臂 / 分部位挠痒 / Lv.1~Lv.4 捧腹狂笑） ----------------
  function applyCharPose(dt, t, level, meter, audioEnv, isListening, isTalking) {
    if (!activeChar) return;
    var A = activeChar.anim, R = activeChar.rig;
    var body = activeChar.body;
    var root = activeChar.root;

    root.rotation.y = yaw;
    root.rotation.z = shakeRoll;

    var sq = 1 - bellySquash * 0.12;
    var st = 1 + bellySquash * 0.10;
    body.scale.set(st, sq, st);

    // 同步更新面部狂笑表情（MorphTarget 或 3D 卡通贴片）
    updateLaughExpression(activeChar, level, audioEnv, t, dt);

    var targetPos = tmpV.set(0, 0, 0);
    var targetRot = tmpV2.set(0, 0, 0);

    if (!A || !R) {
      body.position.set(0, Math.abs(Math.sin(t * (3 + level * 3))) * (0.02 + level * 0.03), 0);
      body.rotation.set(0, 0, 0);
      return;
    }

    A.beginPose();

    var sN = Math.max(1, R.spine.length);
    var br = Math.sin(t * 2.3);
    var i;
    var handled = false;
    var blendRate = 16;

    // 1. 瞬态交互覆盖（按命中部位做出缩颈 / 护腹 / 夹腋 / 踢脚 / 道具整蛊骨骼反馈）
    if (action.timer > 0 && action.type !== 'none') {
      var k = clamp(action.timer / Math.max(0.05, action.dur), 0, 1);
      var kSin = Math.sin(k * Math.PI);
      blendRate = 22;

      if (action.type === 'bonk') {
        // 弹脑门/戳头顶：缩脖子耸肩抱头晃脑袋
        targetPos.y = -0.035 * kSin;
        A.rot(R.head, -0.34 * kSin, 0.24 * Math.sin(t * 26) * k, 0.14 * Math.sin(t * 19) * k);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.14 * kSin) / sN, 0, 0);
        A.rot(R.clavL, 0.08 * kSin, 0, 0.22 * kSin);
        A.rot(R.clavR, 0.08 * kSin, 0, -0.22 * kSin);
        A.rot(R.upperArmL, -1.15 * kSin, 0.14, -0.10);
        A.rot(R.foreArmL, -1.35 * kSin, 0.22, -0.22);
        A.rot(R.upperArmR, -1.15 * kSin, -0.14, 0.10);
        A.rot(R.foreArmR, -1.35 * kSin, -0.22, 0.22);
        handled = true;

      } else if (action.type === 'dizzy') {
        // 摇晃或连续弹脑门眩晕：身体左右晃荡、脑袋打转、双臂外展稳重心
        var sw = Math.sin(t * 13);
        targetRot.z = sw * 0.14 * k;
        A.rot(R.head, -0.16 + Math.cos(t * 11) * 0.16, sw * 0.34, sw * 0.20);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], 0, (sw * 0.14) / sN, (sw * 0.10) / sN);
        A.rot(R.upperArmL, -0.26, 0, 0.26 + sw * 0.10);
        A.rot(R.foreArmL, -0.35, 0, 0);
        A.rot(R.upperArmR, -0.26, 0, -0.26 + sw * 0.10);
        A.rot(R.foreArmR, -0.35, 0, 0);
        handled = true;

      } else if (action.type === 'belly') {
        // 戳/拍大肚皮：缩腹弯腰 + 双手快速下护圆肚皮 + 咯咯扭身
        var wigB = Math.sin(t * 24);
        targetPos.y = -0.025 * kSin;
        targetRot.z = wigB * 0.04 * kSin;
        A.rot(R.hips, 0.08 * kSin, wigB * 0.06 * kSin, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.28 * kSin) / sN, (wigB * 0.10 * kSin) / sN, 0);
        A.rot(R.head, -0.20 * kSin, wigB * 0.14 * kSin, wigB * 0.08 * kSin);
        A.rot(R.clavL, 0.10 * kSin, 0.08 * kSin, 0.12 * kSin);
        A.rot(R.clavR, 0.10 * kSin, -0.08 * kSin, -0.12 * kSin);
        // 大臂前伸绕开肚子外缘，前臂折向肚皮正面
        A.rot(R.upperArmL, -0.44 * kSin, 0.18 * kSin, -0.18);
        A.rot(R.foreArmL, -1.06 * kSin, 0.32 * kSin, -0.40 * kSin);
        A.rot(R.upperArmR, -0.44 * kSin, -0.18 * kSin, 0.18);
        A.rot(R.foreArmR, -1.06 * kSin, -0.32 * kSin, 0.40 * kSin);
        handled = true;

      } else if (action.type === 'armpitL' || action.type === 'armpitR') {
        // 挠左/右咯吱窝：被挠侧耸肩紧夹护腋 + 缩颈向反侧闪躲扭腰
        var isL = action.type === 'armpitL';
        var dir = isL ? -1 : 1; // 左腋被挠向右(+dir=-1)缩身
        var wig = Math.sin(t * 28);
        targetRot.z = dir * 0.13 * kSin;
        A.rot(R.hips, 0.04 * kSin, dir * 0.14 * kSin, 0);
        for (i = 0; i < sN; i++) {
          A.rot(R.spine[i], (0.14 * kSin) / sN, (dir * 0.20 * kSin) / sN, (dir * 0.18 * kSin) / sN);
        }
        A.rot(R.head, -0.18 * kSin, -dir * 0.34 * kSin, -dir * 0.18 * kSin + wig * 0.10);

        if (isL) {
          // 左腋下护紧：左肩高耸、左臂内夹前扣护住左腋；右臂外摆抗拒
          A.rot(R.clavL, 0.16 * kSin, 0.14 * kSin, 0.28 * kSin);
          A.rot(R.upperArmL, -0.46 * kSin + wig * 0.10, 0.22 * kSin, -0.26);
          A.rot(R.foreArmL, -1.22 * kSin, 0.34 * kSin, -0.36 * kSin);
          A.rot(R.clavR, 0, 0, -0.06);
          A.rot(R.upperArmR, -0.28 * kSin - wig * 0.12, -0.06, -0.24 * kSin);
          A.rot(R.foreArmR, -0.58 * kSin, -0.10, 0.10);
        } else {
          // 右腋下护紧：右肩高耸、右臂内夹前扣护住右腋；左臂外摆抗拒
          A.rot(R.clavR, 0.16 * kSin, -0.14 * kSin, -0.28 * kSin);
          A.rot(R.upperArmR, -0.46 * kSin + wig * 0.10, -0.22 * kSin, 0.26);
          A.rot(R.foreArmR, -1.22 * kSin, -0.34 * kSin, 0.36 * kSin);
          A.rot(R.clavL, 0, 0, 0.06);
          A.rot(R.upperArmL, -0.28 * kSin - wig * 0.12, 0.06, 0.24 * kSin);
          A.rot(R.foreArmL, -0.58 * kSin, 0.10, -0.10);
        }
        handled = true;

      } else if (action.type === 'footL' || action.type === 'footR') {
        // 挠左/右脚心：高抬被挠腿快速蹬踢 + 双臂张开保持平衡 + 仰头大笑
        var isFL = action.type === 'footL';
        var kick = Math.sin(t * 30);
        targetPos.y = 0.04 * kSin;
        targetRot.z = (isFL ? -0.09 : 0.09) * kSin;
        A.rot(isFL ? R.thighL : R.thighR, -0.96 * kSin + kick * 0.24 * kSin, 0, isFL ? 0.14 : -0.14);
        A.rot(isFL ? R.shinL : R.shinR, 0.85 * kSin - kick * 0.26 * kSin, 0, 0);
        A.rot(isFL ? R.footL : R.footR, 0.35 * kSin + kick * 0.22 * kSin, 0, 0);
        // 支撑腿微屈稳住重心
        A.rot(isFL ? R.thighR : R.thighL, -0.12 * kSin, 0, isFL ? -0.05 : 0.05);
        A.rot(isFL ? R.shinR : R.shinL, 0.18 * kSin, 0, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (-0.12 * kSin) / sN, 0, 0);
        A.rot(R.head, -0.32 * kSin, (isFL ? 0.14 : -0.14) * kSin, kick * 0.12 * kSin);
        A.rot(R.upperArmL, -0.32 * kSin, 0, 0.34 * kSin);
        A.rot(R.foreArmL, -0.45 * kSin, 0, 0);
        A.rot(R.upperArmR, -0.32 * kSin, 0, -0.34 * kSin);
        A.rot(R.foreArmR, -0.45 * kSin, 0, 0);
        handled = true;

      } else if (action.type === 'chili') {
        // 魔鬼辣椒：辣到交替跳脚、仰头喷火、双臂高举狂扇
        var hop = Math.abs(Math.sin(t * 18));
        var fan = Math.sin(t * 28);
        targetPos.y = hop * 0.16 * k;
        A.rot(R.head, -0.52 * k, Math.sin(t * 22) * 0.20 * k, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (-0.16 * k) / sN, 0, 0);
        A.rot(R.upperArmL, -1.15 * k + fan * 0.18, 0.12, 0.22 * k);
        A.rot(R.foreArmL, -1.10 * k - fan * 0.25, 0.20, -0.18);
        A.rot(R.upperArmR, -1.15 * k - fan * 0.18, -0.12, -0.22 * k);
        A.rot(R.foreArmR, -1.10 * k + fan * 0.25, -0.20, 0.18);
        A.rot(R.thighL, -hop * 0.65 * k, 0, 0.06);
        A.rot(R.shinL, hop * 0.85 * k, 0, 0);
        A.rot(R.thighR, -(1 - hop) * 0.65 * k, 0, -0.06);
        A.rot(R.shinR, (1 - hop) * 0.85 * k, 0, 0);
        handled = true;

      } else if (action.type === 'ice') {
        // 冰块塞领：冷得缩颈耸肩抱紧双臂高频发抖
        var sh = Math.sin(t * 44);
        targetPos.x = sh * 0.022 * k;
        targetPos.y = -0.03 * k;
        A.rot(R.head, 0.24 * k, sh * 0.14 * k, sh * 0.08 * k);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.20 * k) / sN, 0, 0);
        A.rot(R.clavL, 0.16 * k, 0.12 * k, 0.26 * k);
        A.rot(R.clavR, 0.16 * k, -0.12 * k, -0.26 * k);
        A.rot(R.upperArmL, -0.62 * k, 0.24 * k, -0.18);
        A.rot(R.foreArmL, -1.32 * k, 0.34 * k, -0.36 * k);
        A.rot(R.upperArmR, -0.62 * k, -0.24 * k, 0.18);
        A.rot(R.foreArmR, -1.32 * k, -0.34 * k, 0.36 * k);
        A.rot(R.thighL, -0.18 * k, 0, -0.06 * k);
        A.rot(R.thighR, -0.18 * k, 0, 0.06 * k);
        A.rot(R.shinL, 0.26 * k, 0, 0);
        A.rot(R.shinR, 0.26 * k, 0, 0);
        handled = true;

      } else if (action.type === 'chicken') {
        // 尖叫黄鸡：吓到原地高高蹦起、双臂张开惊跳
        targetPos.y = kSin * 0.36;
        A.rot(R.head, -0.38 * kSin, 0, Math.sin(t * 24) * 0.08 * kSin);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (-0.14 * kSin) / sN, 0, 0);
        A.rot(R.clavL, 0, 0, 0.20 * kSin);
        A.rot(R.clavR, 0, 0, -0.20 * kSin);
        A.rot(R.upperArmL, -0.95 * kSin, 0, 0.45 * kSin);
        A.rot(R.foreArmL, -0.45 * kSin, 0, 0);
        A.rot(R.upperArmR, -0.95 * kSin, 0, -0.45 * kSin);
        A.rot(R.foreArmR, -0.45 * kSin, 0, 0);
        A.rot(R.thighL, -0.65 * kSin, 0, 0.12 * kSin);
        A.rot(R.shinL, 0.95 * kSin, 0, 0);
        A.rot(R.thighR, -0.65 * kSin, 0, -0.12 * kSin);
        A.rot(R.shinR, 0.95 * kSin, 0, 0);
        handled = true;

      } else if (action.type === 'fart') {
        // 整蛊屁垫：蹲身微蜷 + 双手捂脸害羞扭捏偷笑
        targetPos.y = -0.13 * kSin;
        A.rot(R.hips, 0.12 * kSin, 0, 0);
        A.rot(R.thighL, -0.78 * kSin, 0, 0.16 * kSin);
        A.rot(R.thighR, -0.78 * kSin, 0, -0.16 * kSin);
        A.rot(R.shinL, 0.92 * kSin, 0, 0);
        A.rot(R.shinR, 0.92 * kSin, 0, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.24 * kSin) / sN, 0, 0);
        A.rot(R.head, 0.22 * kSin, 0.24 * Math.sin(t * 10) * kSin, 0.08 * Math.sin(t * 8) * kSin);
        A.rot(R.upperArmL, -1.12 * kSin, 0.24 * kSin, -0.12);
        A.rot(R.foreArmL, -1.35 * kSin, 0.28 * kSin, -0.26 * kSin);
        A.rot(R.upperArmR, -1.12 * kSin, -0.24 * kSin, 0.12);
        A.rot(R.foreArmR, -1.35 * kSin, -0.28 * kSin, 0.26 * kSin);
        handled = true;
      }
    }

    // 2. 汤姆猫侧耳倾听 & 变声学舌演说
    if (!handled && isListening) {
      blendRate = 14;
      targetPos.y = br * 0.006;
      A.rot(R.head, 0.06, -0.32, 0.22);
      for (i = 0; i < sN; i++) A.rot(R.spine[i], 0.14 / sN, -0.18 / sN, 0.10 / sN);
      // 右手抬到耳旁倾听，左手自然垂放体侧
      A.rot(R.clavR, 0, 0, -0.12);
      A.rot(R.upperArmR, -0.96, -0.14, -0.06);
      A.rot(R.foreArmR, -1.42, -0.20, 0.24);
      A.rot(R.upperArmL, -0.06, 0, -0.20 + br * 0.02);
      A.rot(R.foreArmL, -0.22, 0, 0);
      handled = true;
    }

    if (!handled && isTalking) {
      blendRate = 18;
      var talkAmp = 0.22 + clamp(audioEnv || 0, 0, 1) * 0.85;
      var nod = Math.sin(t * 18) * 0.14 * talkAmp;
      var gest = Math.sin(t * 10);
      targetPos.y = (audioEnv || 0) * 0.035;
      A.rot(R.head, -0.10 + nod, Math.sin(t * 4.5) * 0.16, Math.sin(t * 3.2) * 0.05);
      for (i = 0; i < sN; i++) A.rot(R.spine[i], 0.06 / sN, (gest * 0.08) / sN, 0);
      A.rot(R.upperArmL, -0.44 + gest * 0.26 * talkAmp, 0.12, -0.14);
      A.rot(R.foreArmL, -0.82 - Math.max(0, gest) * 0.36, 0.12, -0.10);
      A.rot(R.upperArmR, -0.44 - gest * 0.26 * talkAmp, -0.12, 0.14);
      A.rot(R.foreArmR, -0.82 - Math.max(0, -gest) * 0.36, -0.12, 0.10);
      handled = true;
    }

    // 3. 5 阶笑点核心姿态（Lv.0 自然垂臂待机 -> Lv.4 前倾弯腰捧腹抖肩后仰狂笑）
    if (!handled) {
      if (level >= 4) {
        // ============================================================
        // Lv.4 终极捧腹狂笑：前倾弯腰 + 双手紧捂圆肚皮 + 剧烈抖肩 + 头颈后仰狂笑
        // ============================================================
        blendRate = 18;
        var env = clamp(audioEnv || 0, 0, 1);
        var amp = 0.78 + env * 0.45;
        var laughFast = Math.sin(t * 24);
        var laughMid = Math.sin(t * 12);
        var laughPulse = 0.5 + 0.5 * laughFast;
        var stomp = Math.sin(t * 10.5);

        // 重心微压低弯腰，随笑到跺脚轻微弹跳 + 左右笑歪摇摆
        targetPos.y = -0.045 + Math.abs(stomp) * 0.048 * amp + laughPulse * 0.014;
        targetRot.z = Math.sin(t * 5.2) * 0.065;

        // 骨盆略前倾 + 脊柱明显前倾弯腰捧腹（正向 rx > 0 为前倾，彻底避免后仰扯肚）
        A.rot(R.hips, 0.10 + laughFast * 0.035, Math.sin(t * 5.2) * 0.06, laughMid * 0.04);
        var hunch = 0.36 + laughFast * 0.085 * amp;
        for (i = 0; i < sN; i++) {
          var wS = (i + 1) / sN;
          A.rot(
            R.spine[i],
            (hunch / sN) * (0.85 + 0.30 * wS),
            (laughMid * 0.06) / sN,
            (laughMid * 0.05) / sN
          );
        }

        // 剧烈高频抖肩（锁骨随笑声上下抽动 + 略微前扣包裹圆肚）
        var shrug = 0.14 + laughPulse * 0.18 * amp;
        A.rot(R.clavL, 0.15 + laughFast * 0.05, 0.12, shrug);
        A.rot(R.clavR, 0.15 - laughFast * 0.05, -0.12, -shrug);

        // 头颈强烈后仰狂笑（抵消脊柱前倾 +0.36 后仍明显仰面朝天，叠加音频包络抖动）
        A.rot(
          R.head,
          -0.66 - env * 0.14 + laughFast * 0.14 * amp,
          Math.sin(t * 4.8) * 0.16,
          Math.sin(t * 11) * 0.09
        );

        // 双手紧捂圆肚皮（零穿模关键：大臂前伸 -0.48 绕开肚皮侧缘，小臂横折内抱圆肚中下区）
        var tremor = laughFast * 0.085 * amp;
        A.rot(R.upperArmL, -0.48 + tremor, 0.22, -0.18 - laughPulse * 0.04);
        A.rot(R.foreArmL, -1.14 + tremor * 1.1, 0.38, -0.45);
        A.rot(R.handL, -0.14, 0.20, -0.18);

        A.rot(R.upperArmR, -0.48 - tremor, -0.22, 0.18 + laughPulse * 0.04);
        A.rot(R.foreArmR, -1.14 - tremor * 1.1, -0.38, 0.45);
        A.rot(R.handR, -0.14, -0.20, 0.18);

        // 双腿微屈扎稳 + 笑到交替跺脚
        var liftL = Math.max(0, stomp);
        var liftR = Math.max(0, -stomp);
        A.rot(R.thighL, -0.14 - liftL * 0.44 * amp, 0, 0.08);
        A.rot(R.shinL, 0.24 + liftL * 0.68 * amp, 0, 0);
        A.rot(R.footL, -0.08 + liftL * 0.18, 0, 0);
        A.rot(R.thighR, -0.14 - liftR * 0.44 * amp, 0, -0.08);
        A.rot(R.shinR, 0.24 + liftR * 0.68 * amp, 0, 0);
        A.rot(R.footR, -0.08 + liftR * 0.18, 0, 0);

      } else if (level === 3) {
        // Lv.3 破防边缘：上身开始前俯剧烈憋笑抖肩，双手快按不住圆肚，双脚不安轻踮
        blendRate = 16;
        var jit3 = Math.sin(t * 20);
        var sway3 = Math.sin(t * 6.5);
        targetPos.y = -0.015 + Math.abs(jit3) * 0.022;
        targetRot.z = sway3 * 0.05;
        A.rot(R.hips, 0.05, sway3 * 0.06, 0);
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.20 + jit3 * 0.05) / sN, (sway3 * 0.08) / sN, 0);
        A.rot(R.clavL, 0.10, 0.08, 0.10 + (0.5 + 0.5 * jit3) * 0.10);
        A.rot(R.clavR, 0.10, -0.08, -0.10 - (0.5 + 0.5 * jit3) * 0.10);
        A.rot(R.head, -0.28 + jit3 * 0.08, sway3 * 0.18, jit3 * 0.05);
        // 双手半捂肚半抽动，准备破防
        A.rot(R.upperArmL, -0.44 + jit3 * 0.05, 0.18, -0.18);
        A.rot(R.foreArmL, -1.06 + jit3 * 0.10, 0.30, -0.36);
        A.rot(R.upperArmR, -0.44 - jit3 * 0.05, -0.18, 0.18);
        A.rot(R.foreArmR, -1.06 - jit3 * 0.10, -0.30, 0.36);
        A.rot(R.thighL, -0.08 - Math.max(0, sway3) * 0.12, 0, 0.05);
        A.rot(R.shinL, 0.14 + Math.max(0, sway3) * 0.18, 0, 0);
        A.rot(R.thighR, -0.08 - Math.max(0, -sway3) * 0.12, 0, -0.05);
        A.rot(R.shinR, 0.14 + Math.max(0, -sway3) * 0.18, 0, 0);

      } else if (level === 2) {
        // Lv.2 捂嘴偷笑：右手抬起捂嘴偷笑、左手轻按小腹、双肩轻颤
        blendRate = 14;
        var jit2 = Math.sin(t * 13);
        targetPos.y = Math.abs(jit2) * 0.010;
        targetRot.z = Math.sin(t * 3.2) * 0.03;
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.09 + jit2 * 0.025) / sN, (Math.sin(t * 2.4) * 0.06) / sN, 0);
        A.rot(R.clavL, 0.05, 0.04, 0.04 + Math.abs(jit2) * 0.04);
        A.rot(R.clavR, 0.08, -0.06, -0.06 - Math.abs(jit2) * 0.05);
        A.rot(R.head, -0.08 + jit2 * 0.05, Math.sin(t * 2.6) * 0.16, jit2 * 0.04);
        // 右手抬至下巴捂嘴，左手自然轻贴小腹侧前
        A.rot(R.upperArmR, -0.88 + jit2 * 0.04, -0.18, 0.10);
        A.rot(R.foreArmR, -1.32 - jit2 * 0.06, -0.24, 0.24);
        A.rot(R.upperArmL, -0.34, 0.14, -0.18);
        A.rot(R.foreArmL, -0.88 + jit2 * 0.06, 0.24, -0.26);

      } else if (level === 1) {
        // Lv.1 嘴角抽搐：双臂略收紧张忍笑，脑袋小幅左右抽动
        blendRate = 12;
        var tw = Math.sin(t * 9.5);
        targetPos.y = br * 0.008;
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (0.03 + br * 0.015) / sN, 0, 0);
        A.rot(R.clavL, 0, 0, 0.03 + Math.abs(tw) * 0.03);
        A.rot(R.clavR, 0, 0, -0.03 - Math.abs(tw) * 0.03);
        A.rot(R.head, -0.04 + tw * 0.035, Math.sin(t * 1.5) * 0.20, tw * 0.03);
        A.rot(R.upperArmL, -0.16 + tw * 0.03, 0.06, -0.20);
        A.rot(R.foreArmL, -0.42, 0.08, -0.06);
        A.rot(R.upperArmR, -0.16 - tw * 0.03, -0.06, 0.20);
        A.rot(R.foreArmR, -0.42, -0.08, 0.06);

      } else {
        // Lv.0 死鱼眼憋笑待机：自然放松垂臂在体侧（无 A-pose 僵硬、不插进圆肚）+ 柔和呼吸起伏
        blendRate = 11;
        targetPos.y = br * 0.008;
        for (i = 0; i < sN; i++) A.rot(R.spine[i], (br * 0.022) / sN, 0, 0);
        A.rot(R.head, -0.03 + br * 0.022, Math.sin(t * 0.72) * 0.22, Math.sin(t * 0.38) * 0.045);
        // 5 套新模型绑定为 29°~40° A-pose，内收 rz ~0.22 自然垂臂且与圆肚保持清晰安全间隙
        A.rot(R.clavL, 0, 0, -0.02 + br * 0.015);
        A.rot(R.clavR, 0, 0, 0.02 - br * 0.015);
        A.rot(R.upperArmL, -0.05, 0, -0.22 + br * 0.025);
        A.rot(R.foreArmL, -0.18, 0.04, 0);
        A.rot(R.upperArmR, -0.05, 0, 0.22 - br * 0.025);
        A.rot(R.foreArmR, -0.18, -0.04, 0);
      }
    }

    var alpha = dampFactor(blendRate, dt);
    A.commit(alpha);

    if (!activeChar.bodyReady) {
      activeChar.bodyReady = true;
      activeChar.bodyPos.copy(targetPos);
      activeChar.bodyRot.copy(targetRot);
    } else {
      var bAlpha = clamp(alpha * 1.15, 0, 1);
      activeChar.bodyPos.lerp(targetPos, bAlpha);
      activeChar.bodyRot.x = dampAngle(activeChar.bodyRot.x, targetRot.x, bAlpha);
      activeChar.bodyRot.y = dampAngle(activeChar.bodyRot.y, targetRot.y, bAlpha);
      activeChar.bodyRot.z = dampAngle(activeChar.bodyRot.z, targetRot.z, bAlpha);
    }
    body.position.copy(activeChar.bodyPos);
    body.rotation.set(activeChar.bodyRot.x, activeChar.bodyRot.y, activeChar.bodyRot.z);
  }

  function update(dt, t, level, meter, audioEnv, isListening, isTalking) {
    var stepDt = clamp(dt || 0.016, 0.001, 0.05);
    yaw = lerp(yaw, targetYaw, 1 - Math.exp(-10 * stepDt));

    // 摇晃弹性阻尼
    var spring = -68 * shakeRoll - 6.5 * shakeVel;
    shakeVel += spring * stepDt;
    shakeRoll += shakeVel * stepDt;

    if (bellySquash > 0) bellySquash = Math.max(0, bellySquash - stepDt * 3.8);
    if (action.timer > 0) {
      action.timer -= stepDt;
      if (action.timer <= 0) { action.timer = 0; action.type = 'none'; }
    }

    if (dizzyRing) {
      dizzyRing.visible = action.type === 'dizzy' && action.timer > 0;
      if (dizzyRing.visible) dizzyRing.rotation.y += stepDt * 7.5;
    }

    // 粒子更新
    for (var i = 0; i < particles.length; i++) {
      var pt = particles[i];
      if (!pt.active) continue;
      pt.life -= stepDt;
      if (pt.life <= 0) { pt.active = false; pt.mesh.visible = false; continue; }
      pt.vy -= pt.grav * stepDt;
      pt.mesh.position.x += pt.vx * stepDt;
      pt.mesh.position.y += pt.vy * stepDt;
      pt.mesh.position.z += pt.vz * stepDt;
      pt.mesh.rotation.x += pt.spin * stepDt;
      pt.mesh.rotation.z += pt.spin * stepDt;
      if (pt.life < 0.25) pt.mesh.scale.multiplyScalar(0.92);
    }

    applyCharPose(stepDt, t, level, meter, audioEnv, isListening, isTalking);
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
    resolveSkinId: resolveSkinId,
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
