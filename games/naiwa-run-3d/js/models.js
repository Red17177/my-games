/* 奶蛙快跑 · 新版 3D 模型加载 + 通用骨骼正则/拓扑映射 + 平滑插值骨骼动画引擎
 * - 模型以 base64 GLB 形式存放在 assets/models/<id>.glb.js 中（file:// 双击也能跑）
 * - 兼容 Mixamo / UniRig / Meshy / Tripo / 混元 常见骨骼命名（正则 + 空间拓扑双保险映射）
 * - 自动朝向 (+Z) 与底座高度归一化对齐地面，零暴力硬切网格
 * - 三套重做核心动作：run（正常前后摆臂跑）/ laughRun（捧腹大笑狂奔 + 3D 卡通狂笑表情）/ vineSwing（抓藤蔓摆荡）
 * - 全状态采用四元数 slerp + 机身指数阻尼（damp）平滑过渡，绝不瞬切
 * - 同时导出 SR.Models 与 SR.CharacterAnim，供现有与第二批 game.js 无缝调用
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;

  var cache = {};       // resolvedId -> Promise<gltf>
  var scriptLoads = {}; // src -> Promise

  // 兼容旧皮肤 ID 映射（nainaiwa -> naimei，nailong -> naiyan）
  var LEGACY_SKIN_MAP = {
    nainaiwa: 'naimei',
    nailong: 'naiyan'
  };

  function resolveSkinId(id) {
    if (!id) return 'naiwa';
    return LEGACY_SKIN_MAP[id] || id;
  }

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
    var rid = resolveSkinId(id);
    if (cache[rid]) return cache[rid];
    var src = './assets/models/' + rid + '.glb.js';
    if (!(global.NAIWA_GLB && global.NAIWA_GLB[rid])) {
      delete scriptLoads[src];
    }
    cache[rid] = loadScript(src).then(function () {
      var b64 = global.NAIWA_GLB && global.NAIWA_GLB[rid];
      if (!b64) throw new Error('missing glb ' + rid);
      var buf = b64ToArrayBuffer(b64);
      return new Promise(function (resolve, reject) {
        var loader = new THREE.GLTFLoader();
        loader.parse(buf, './', function (gltf) {
          // 解析成功后再释放 base64 字符串内存，避免失败重试时丢失数据
          if (global.NAIWA_GLB) global.NAIWA_GLB[rid] = null;
          resolve(gltf);
        }, reject);
      });
    });
    cache[rid].catch(function () {
      delete cache[rid];
      delete scriptLoads[src];
    });
    return cache[rid];
  }

  // ------------------------------------------------------------------
  // 数学工具
  // ------------------------------------------------------------------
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

  // ------------------------------------------------------------------
  // 通用骨骼映射：正则模糊匹配（Mixamo/UniRig/Meshy/Tripo/混元）+ 空间拓扑兜底
  // ------------------------------------------------------------------
  function isBone(o) { return !!(o && o.isBone); }
  function boneChildren(b) { return b ? b.children.filter(isBone) : []; }

  // 标准化骨骼名称：去除常见前缀并转小写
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

    // 若正则中把 upperArm 误给了 shoulder 或缺失 clavicle，顺着父子链微调
    ['left', 'right'].forEach(function (side) {
      var ua = mapped[side + 'UpperArm'];
      var fa = mapped[side + 'ForeArm'];
      var cl = mapped[side + 'Clavicle'];
      if (!ua && cl && fa) {
        // 如果 clavicle 的直接子骨是 foreArm，说明 clavicle 其实是 upperArm
        if (boneChildren(cl).indexOf(fa) >= 0) {
          mapped[side + 'UpperArm'] = cl;
          mapped[side + 'Clavicle'] = null;
        }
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
      // 某些骨架在 root 下面套了一层 pelvis/hips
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
    // 角色面向 +Z，+X 是角色左手边
    var legL = legs[0], legR = legs[legs.length - 1];

    var spine = [];
    var cur = spine0, chest = null;
    for (var guard = 0; guard < 10 && cur; guard++) {
      spine.push(cur);
      var cc = boneChildren(cur);
      if (cc.length >= 3) { chest = cur; break; }
      if (!cc.length) break;
      // 如果出现 2 分叉，沿最高 Y 骨继续
      cc = cc.slice().sort(function (a, b) { return pos.get(b).y - pos.get(a).y; });
      cur = cc[0];
    }
    if (!chest) chest = spine[spine.length - 1] || spine0;

    var cc2 = boneChildren(chest).slice().sort(function (a, b) {
      return Math.abs(pos.get(a).x) - Math.abs(pos.get(b).x);
    });
    var head = cc2[0] || null;
    // 若 head 下面紧跟单子骨（neck -> head），保留主干头骨（但奶蛙模型 bone_4 已是头根，bone_5 是头顶）
    var arms = cc2.slice(1).sort(function (a, b) { return pos.get(b).x - pos.get(a).x; });
    var armL = arms[0] || null, armR = arms[arms.length - 1] || null;

    function chain(b, n) {
      if (!b) return [];
      var out = [b];
      while (out.length < n) {
        var c = boneChildren(out[out.length - 1]);
        if (!c.length) break;
        if (c.length > 1) {
          // 手掌分叉出手指时：停止继续把手指当作前臂主干
          break;
        }
        out.push(c[0]);
      }
      return out;
    }

    var aL = chain(armL, 4), aR = chain(armR, 4);
    var lL = chain(legL, 4), lR = chain(legR, 4);

    // 自动绑骨首节多为近水平锁骨，检测首段水平跨度判断是否为锁骨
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
      var v = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
      pos.set(b, v);
    });

    var rx = mapByRegex(bones);
    var topo = mapByTopology(bones, pos) || {};

    function pick(key) {
      return rx[key] || topo[key] || null;
    }

    var spineArr = rx.spineList && rx.spineList.length ? rx.spineList.slice() : (topo.spine ? topo.spine.slice() : []);
    // 按 Y 高度从下往上排序脊柱
    spineArr.sort(function (a, b) {
      var pa = pos.get(a), pb = pos.get(b);
      return (pa ? pa.y : 0) - (pb ? pb.y : 0);
    });

    var rig = {
      // 标准统一字段名（兼容外部与第二批调用）
      hips: pick('hips'),
      spine: spineArr,
      chest: pick('chest') || (spineArr.length ? spineArr[spineArr.length - 1] : null),
      head: pick('head'),
      leftClavicle: pick('leftClavicle'),
      rightClavicle: pick('rightClavicle'),
      leftUpperArm: pick('leftUpperArm'),
      leftForeArm: pick('leftForeArm'),
      leftHand: pick('leftHand'),
      rightUpperArm: pick('rightUpperArm'),
      rightForeArm: pick('rightForeArm'),
      rightHand: pick('rightHand'),
      leftThigh: pick('leftThigh'),
      leftCalf: pick('leftCalf'),
      leftFoot: pick('leftFoot'),
      leftToe: pick('leftToe'),
      rightThigh: pick('rightThigh'),
      rightCalf: pick('rightCalf'),
      rightFoot: pick('rightFoot'),
      rightToe: pick('rightToe'),
      pos: pos
    };

    // 向后兼容旧字段别名
    rig.clavL = rig.leftClavicle;
    rig.clavR = rig.rightClavicle;
    rig.upperArmL = rig.leftUpperArm;
    rig.foreArmL = rig.leftForeArm;
    rig.handL = rig.leftHand;
    rig.upperArmR = rig.rightUpperArm;
    rig.foreArmR = rig.rightForeArm;
    rig.handR = rig.rightHand;
    rig.thighL = rig.leftThigh;
    rig.shinL = rig.leftCalf;
    rig.footL = rig.leftFoot;
    rig.toeL = rig.leftToe;
    rig.thighR = rig.rightThigh;
    rig.shinR = rig.rightCalf;
    rig.footR = rig.rightFoot;
    rig.toeR = rig.rightToe;

    var coreKeys = [
      'hips', 'chest', 'head',
      'leftUpperArm', 'leftForeArm', 'rightUpperArm', 'rightForeArm',
      'leftThigh', 'leftCalf', 'rightThigh', 'rightCalf'
    ];
    var mappedCount = 0;
    for (var i = 0; i < coreKeys.length; i++) {
      if (rig[coreKeys[i]]) mappedCount++;
    }
    rig.meta = {
      method: rx.hitCount >= 8 ? 'regex' : (rx.hitCount > 0 ? 'hybrid' : 'topology'),
      boneCount: bones.length,
      mappedCore: mappedCount,
      totalCore: coreKeys.length
    };

    return mappedCount >= 6 ? rig : null;
  }

  // ------------------------------------------------------------------
  // 平滑插值程序化骨骼动画器（四元数 slerp + 位置 lerp，无瞬切）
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
      if (!b || !b.parent) return;
      var P = new THREE.Quaternion();
      b.parent.getWorldQuaternion(P);
      P.premultiply(rootInvQ);
      self.entries.set(b, {
        rest: b.quaternion.clone(),
        restPos: b.position.clone(),
        currentQ: b.quaternion.clone(),
        targetQ: b.quaternion.clone(),
        currentPos: b.position.clone(),
        targetPos: b.position.clone(),
        P: P,
        Pinv: P.clone().invert()
      });
    });
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._initialized = false;
  }

  // 每帧开始：重置所有目标姿态为绑定静止姿态（不立即覆盖当前插值姿态）
  Animator.prototype.beginPose = function () {
    this.entries.forEach(function (en) {
      en.targetQ.copy(en.rest);
      en.targetPos.copy(en.restPos);
    });
  };

  // 向后兼容接口：立即重置
  Animator.prototype.reset = function () {
    this.beginPose();
  };

  // 在模型空间（父骨静止坐标系）设定欧拉目标旋转
  Animator.prototype.rot = function (bone, x, y, z) {
    if (!bone) return;
    var en = this.entries.get(bone);
    if (!en) return;
    this._e.set(x || 0, y || 0, z || 0, 'YXZ');
    this._q.setFromEuler(this._e);
    // q_local = P^-1 * R * P * rest
    en.targetQ.copy(en.Pinv).multiply(this._q).multiply(en.P).multiply(en.rest);
  };

  // 将当前帧目标姿态通过平滑 slerp 写入真实骨骼
  Animator.prototype.commit = function (alpha) {
    var a = !this._initialized ? 1 : clamp(alpha, 0, 1);
    this._initialized = true;
    this.entries.forEach(function (en, b) {
      if (a >= 0.999) {
        en.currentQ.copy(en.targetQ);
        en.currentPos.copy(en.targetPos);
      } else {
        en.currentQ.slerp(en.targetQ, a);
        en.currentPos.lerp(en.targetPos, a);
      }
      b.quaternion.copy(en.currentQ);
      b.position.copy(en.currentPos);
    });
  };

  // ------------------------------------------------------------------
  // 狂笑表情驱动：优先 MorphTarget，无 MorphTarget 自动挂载 3D 卡通贴片表情
  // ------------------------------------------------------------------
  function scanMorphTargets(model) {
    var list = [];
    model.traverse(function (o) {
      if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) {
        var dict = o.morphTargetDictionary;
        var mouthIdx = [];
        var eyeIdx = [];
        var smileIdx = [];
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

  // 采样头部网格顶点，精准定位面部正面 Z 与眼嘴高度（适配 5 套不同脸型，零硬切网格）
  function measureHeadFront(model, rig) {
    var headY = 0.80;
    var headTopY = 1.06;
    if (rig && rig.head && rig.pos && rig.pos.get(rig.head)) {
      headY = rig.pos.get(rig.head).y;
    }
    var box = new THREE.Box3().setFromObject(model);
    // model 此时已缩放至 TARGET_HEIGHT，计算缩放前局部头区范围
    var scale = model.scale.x || 1;
    var localMaxY = (box.max.y - model.position.y) / scale;
    headTopY = Math.max(headY + 0.16, localMaxY);

    var minFaceY = headY + (headTopY - headY) * 0.06;
    var maxFaceY = headY + (headTopY - headY) * 0.86;
    var bestFrontZ = 0.13;
    var maxAbsX = 0.18;
    var sumFrontY = 0, frontCnt = 0;

    model.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var posAttr = o.geometry.attributes.position;
      var count = posAttr.count;
      // 按步长轻量采样，避免高面数卡顿
      var step = Math.max(1, Math.floor(count / 3500));
      var localMaxZ = -1e9;
      var localMaxX = 0;
      for (var i = 0; i < count; i += step) {
        var x = posAttr.getX(i);
        var y = posAttr.getY(i);
        var z = posAttr.getZ(i);
        if (y >= minFaceY && y <= maxFaceY) {
          if (Math.abs(x) > localMaxX) localMaxX = Math.abs(x);
          if (Math.abs(x) < 0.13 && z > localMaxZ) localMaxZ = z;
        }
      }
      if (localMaxZ > -10) {
        bestFrontZ = localMaxZ;
        maxAbsX = Math.max(0.14, localMaxX);
        // 统计正面高凸区（额/眼/嘴附近）中心高度
        for (var j = 0; j < count; j += step) {
          var x2 = posAttr.getX(j);
          var y2 = posAttr.getY(j);
          var z2 = posAttr.getZ(j);
          if (y2 >= minFaceY && y2 <= maxFaceY && Math.abs(x2) < 0.12 && z2 >= localMaxZ - 0.035) {
            sumFrontY += y2;
            frontCnt++;
          }
        }
      }
    });

    var centerY = frontCnt > 8 ? (sumFrontY / frontCnt) : (headY + (headTopY - headY) * 0.44);
    var headRadius = clamp(maxAbsX * 0.88, 0.14, 0.23);
    return {
      centerY: centerY,
      frontZ: bestFrontZ,
      radius: headRadius,
      headSpan: headTopY - headY
    };
  }

  // 生成共享的 3D 卡通狂笑贴片纹理（纯 Canvas 2D 矢量路径，无阴影模糊开销）
  var sharedLaughTextures = null;
  function getLaughFaceTextures() {
    if (sharedLaughTextures) return sharedLaughTextures;
    if (typeof document === 'undefined') return null;

    // 1. 眯成上弯月牙弧线的狂笑双眼
    var eyeCanvas = document.createElement('canvas');
    eyeCanvas.width = 256;
    eyeCanvas.height = 128;
    var ec = eyeCanvas.getContext('2d');
    ec.clearRect(0, 0, 256, 128);
    ec.lineCap = 'round';
    ec.lineJoin = 'round';

    // 两侧微红笑晕腮红（轻微烘托大笑喜感）
    ec.fillStyle = 'rgba(255, 118, 92, 0.34)';
    ec.beginPath();
    ec.ellipse(46, 92, 24, 13, 0, 0, Math.PI * 2);
    ec.ellipse(210, 92, 24, 13, 0, 0, Math.PI * 2);
    ec.fill();

    // 左眼 + 右眼：外侧略压、内侧上扬的爽朗眯眼弧（还原参考图神态）
    function drawSquintEye(cx, cy, dir) {
      // 柔和底边（增加立体挤眼褶皱感）
      ec.strokeStyle = 'rgba(138, 72, 20, 0.45)';
      ec.lineWidth = 17;
      ec.beginPath();
      ec.moveTo(cx - 34 * dir, cy + 16);
      ec.quadraticCurveTo(cx - 4 * dir, cy - 22, cx + 32 * dir, cy + 8);
      ec.stroke();

      // 深棕黑主眼线
      ec.strokeStyle = '#1b1210';
      ec.lineWidth = 13;
      ec.beginPath();
      ec.moveTo(cx - 34 * dir, cy + 12);
      ec.quadraticCurveTo(cx - 4 * dir, cy - 26, cx + 32 * dir, cy + 5);
      ec.stroke();

      // 下眼睑轻挤短弧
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

    // 2. 夸张张大露上下白牙的狂笑大嘴（还原参考图）
    var mouthCanvas = document.createElement('canvas');
    mouthCanvas.width = 256;
    mouthCanvas.height = 256;
    var mc = mouthCanvas.getContext('2d');
    mc.clearRect(0, 0, 256, 256);

    // 定义夸张倒梯形/月牙大张嘴轮廓
    function mouthPath(ctx) {
      ctx.beginPath();
      ctx.moveTo(30, 56);
      ctx.quadraticCurveTo(128, 22, 226, 56);
      ctx.bezierCurveTo(234, 132, 200, 224, 128, 232);
      ctx.bezierCurveTo(56, 224, 22, 132, 30, 56);
      ctx.closePath();
    }

    // 口腔暗红黑底色
    mouthPath(mc);
    mc.fillStyle = '#24090e';
    mc.fill();

    // 裁剪到口腔内部绘制舌头与上下白牙
    mc.save();
    mouthPath(mc);
    mc.clip();

    // 深喉阴影层次
    mc.fillStyle = '#3b0e18';
    mc.beginPath();
    mc.ellipse(128, 136, 86, 68, 0, 0, Math.PI * 2);
    mc.fill();

    // 粉红大舌头
    mc.fillStyle = '#e0536d';
    mc.beginPath();
    mc.ellipse(128, 212, 68, 44, 0, 0, Math.PI * 2);
    mc.fill();
    mc.fillStyle = '#f2798f';
    mc.beginPath();
    mc.ellipse(128, 206, 46, 22, 0, 0, Math.PI * 2);
    mc.fill();

    // 上排亮白牙齿（略带弧度与齿缝）
    mc.fillStyle = '#ffffff';
    mc.beginPath();
    mc.moveTo(28, 42);
    mc.quadraticCurveTo(128, 18, 228, 42);
    mc.lineTo(216, 86);
    mc.quadraticCurveTo(128, 72, 40, 86);
    mc.closePath();
    mc.fill();

    // 上牙轻微齿缝线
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

    // 嘴部深色清晰勾边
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

  // 构建贴合头骨前方的轻量化 3D 卡通狂笑贴片（曲面贴合，零穿模）
  function attachLaughFaceOverlay(model, rig) {
    var tex = getLaughFaceTextures();
    if (!tex) return null;

    var info = measureHeadFront(model, rig);
    var anchor = new THREE.Group();
    anchor.name = 'NaiwaLaughFace';
    anchor.visible = false;

    // 在头部曲面半径上构造微弯贴片，使双眼和大嘴自然包覆在圆脑袋正面
    var r = info.radius;

    // 眯眼曲面片
    var eyeGeo = new THREE.SphereGeometry(
      r * 1.04, 14, 8,
      -Math.PI * 0.29, Math.PI * 0.58,
      Math.PI * 0.36, Math.PI * 0.20
    );
    // SphereGeometry 默认 phi=0 在 +X，旋转 -PI/2 使中心正对 +Z
    eyeGeo.rotateY(-Math.PI * 0.5);
    var eyeMat = new THREE.MeshBasicMaterial({
      map: tex.eyeTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.FrontSide
    });
    var eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
    eyeMesh.position.set(0, r * 0.16, -r * 0.90);
    eyeMesh.renderOrder = 12;
    anchor.add(eyeMesh);

    // 狂笑张大嘴曲面片（独立 Pivot 方便随笑声节拍动态开合抖动）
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

    // 将 anchor 精确挂载到 head 骨骼（抵消 head 骨骼自身的绑定旋转，保证 +Z 朝前、+Y 朝上）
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
      // anchor 的局部旋转 = headQ^-1 * modelQ，使 anchor 局部轴与模型轴完全一致
      anchor.quaternion.copy(headQ).invert().multiply(modelQ);

      // 抵消骨骼链上可能的额外缩放，使贴片尺寸严格处于模型局部尺度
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

  // ------------------------------------------------------------------
  // 角色：封装模型 + 自动朝向/地面归一化 + 状态机与平滑插值动画
  // ------------------------------------------------------------------
  var TARGET_HEIGHT = 1.22;

  function prepareMaterials(obj, opts) {
    obj.traverse(function (o) {
      o.visible = true;
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
        o.frustumCulled = false;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < mats.length; i++) {
          var m = mats[i];
          if (!m) continue;
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = 0.65;
            if (opts && opts.lowQuality) {
              m.normalMap = null;
              m.needsUpdate = true;
            }
          }
          m.visible = true;
        }
      }
    });
  }

  // 自动检测初始朝向并归一化身高与地面底座（零网格切割）
  function normalizeModelTransform(model, rig) {
    model.updateMatrixWorld(true);
    // 通过脚尖相对脚踝/骨盆的 Z 方向判定正面朝向；若朝 -Z 则自动旋转 180° 至 +Z
    if (rig && rig.pos) {
      var fz = 0, cnt = 0;
      var checkPairs = [
        [rig.leftFoot, rig.leftToe],
        [rig.rightFoot, rig.rightToe]
      ];
      for (var i = 0; i < checkPairs.length; i++) {
        var a = checkPairs[i][0], b = checkPairs[i][1];
        if (a && b && rig.pos.get(a) && rig.pos.get(b)) {
          fz += rig.pos.get(b).z - rig.pos.get(a).z;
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
    if (box.isEmpty() || !isFinite(size.y) || size.y < 1e-4 || size.y > 1e5) {
      box.makeEmpty();
      model.traverse(function (o) {
        if (o.isMesh && o.geometry) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          if (o.geometry.boundingBox && !o.geometry.boundingBox.isEmpty()) {
            box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
          }
        }
      });
      box.getSize(size);
      box.getCenter(center);
    }
    var h = (isFinite(size.y) && size.y > 1e-4) ? size.y : 1;
    var s = clamp(TARGET_HEIGHT / h, 0.0005, 1000);
    if (!isFinite(s)) s = 1;
    model.scale.setScalar(s);
    // 脚底精准对齐地面 y = 0，水平中心归中
    var px = isFinite(center.x) ? -center.x * s * 0.5 : 0;
    var py = isFinite(box.min.y) ? -box.min.y * s : 0;
    var pz = isFinite(center.z) ? -center.z * s * 0.35 : 0;
    model.position.set(px, py, pz);
    model.updateMatrixWorld(true);
    return s;
  }

  // 规范化状态名（统一将旧 'rage' 映射到新版 'laughRun' 捧腹大笑狂奔）
  function normalizeStateName(mode) {
    if (!mode) return 'idle';
    if (mode === 'rage' || mode === 'laugh' || mode === 'laugh_run') return 'laughRun';
    if (mode === 'vine' || mode === 'swing' || mode === 'vine_swing') return 'vineSwing';
    return mode;
  }

  function Character(id, gltf, opts) {
    this.id = resolveSkinId(id);
    this.group = new THREE.Group(); // 世界位置 / 朝向
    this.body = new THREE.Group();  // 姿态偏移（弹跳 / 倾斜 / 翻滚）
    this.group.add(this.body);

    var model = gltf.scene;
    if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function') {
      try {
        model = THREE.SkeletonUtils.clone(gltf.scene);
      } catch (e) {
        console.warn('[naiwa] SkeletonUtils.clone failed, using source scene', e);
        model = gltf.scene;
      }
    }
    this.model = model;
    this.group.visible = true;
    this.body.visible = true;
    model.visible = true;
    prepareMaterials(model, opts);
    this.body.add(model);

    // 先做一次基础骨架分析用于朝向检查，再完成尺寸与地面归一化
    var preRig = analyseRig(model);
    this.scale = normalizeModelTransform(model, preRig);
    // 归一化后重新提取最终骨架坐标系（保证左右/上下与模型空间严格一致）
    this.rig = analyseRig(model);
    this.anim = this.rig ? new Animator(model, this.rig) : null;
    this.fallback = !this.rig;

    // 表情系统：优先 MorphTarget，缺失时自动挂载 3D 卡通狂笑贴片
    this.morphs = scanMorphTargets(model);
    this.laughFace = this.morphs.length ? null : attachLaughFaceOverlay(model, this.rig);

    // 内部平滑状态机
    this.state = 'idle';
    this.prevState = 'idle';
    this.stateParams = {};
    this.stateTime = 0;
    this.laughWeight = 0;
    this.landCushion = 0;     // 落地瞬间缓冲系数 (0..1)
    this.vineReleaseBoost = 0; // 藤蔓松手起跳过渡系数 (0..1)
    this.t = 0;
    this._lastT = null;
    this._bodyPos = new THREE.Vector3();
    this._bodyRot = new THREE.Vector3();
    this._bodyInitialized = false;
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  Character.prototype.footWorld = function (side, out) {
    var b = this.rig ? (side < 0 ? this.rig.leftFoot : this.rig.rightFoot) : null;
    out = out || new THREE.Vector3();
    if (b) {
      b.getWorldPosition(out);
    } else {
      this.group.getWorldPosition(out);
      out.x += side < 0 ? 0.14 : -0.14;
    }
    return out;
  };

  // 获取双手（或单手）藤蔓抓握点世界坐标，供第二批藤蔓绳索视觉精确对齐
  Character.prototype.getGripWorld = function (out, handMode) {
    out = out || new THREE.Vector3();
    var R = this.rig;
    var mode = handMode || (this.stateParams && this.stateParams.handMode) || 'both';
    if (R && (R.leftHand || R.rightHand)) {
      if (mode === 'left' && R.leftHand) {
        R.leftHand.getWorldPosition(out);
        return out;
      }
      if (mode === 'right' && R.rightHand) {
        R.rightHand.getWorldPosition(out);
        return out;
      }
      if (R.leftHand && R.rightHand) {
        R.leftHand.getWorldPosition(this._v);
        R.rightHand.getWorldPosition(this._v2);
        out.copy(this._v).add(this._v2).multiplyScalar(0.5);
        return out;
      }
    }
    this.group.getWorldPosition(out);
    out.y += TARGET_HEIGHT * 1.18;
    return out;
  };

  Character.prototype.getAnimState = function () {
    return this.state;
  };

  // 更新狂笑面部表情（MorphTarget 或 3D 卡通贴片，仅 laughRun 显现，结束即隐藏）
  Character.prototype._updateLaughExpression = function (active, t, dt) {
    var targetW = active ? 1 : 0;
    var rate = active ? 16 : 20;
    this.laughWeight = lerp(this.laughWeight, targetW, dampFactor(rate, dt));
    if (!active && this.laughWeight < 0.015) this.laughWeight = 0;

    var w = this.laughWeight;
    var beat = 0.5 + 0.5 * Math.sin(t * 28);
    var jawPulse = 0.78 + 0.30 * beat;

    if (this.morphs && this.morphs.length) {
      for (var i = 0; i < this.morphs.length; i++) {
        var m = this.morphs[i];
        var j;
        for (j = 0; j < m.mouthIdx.length; j++) m.influences[m.mouthIdx[j]] = w * clamp(jawPulse, 0, 1);
        for (j = 0; j < m.eyeIdx.length; j++) m.influences[m.eyeIdx[j]] = w;
        for (j = 0; j < m.smileIdx.length; j++) m.influences[m.smileIdx[j]] = w;
      }
    }

    if (this.laughFace) {
      var lf = this.laughFace;
      if (w <= 0.015) {
        lf.group.visible = false;
      } else {
        lf.group.visible = true;
        var pop = 0.65 + 0.35 * w;
        lf.group.scale.copy(lf.baseScale).multiplyScalar(pop);
        lf.eyeMat.opacity = w;
        lf.mouthMat.opacity = w;
        // 嘴巴随笑声节拍大幅张合抖动，眼睛轻微挤动
        lf.mouthPivot.scale.set(0.95 + 0.10 * (1 - beat), jawPulse, 1);
        lf.eyeMesh.scale.set(1 + 0.05 * beat, 0.94 + 0.10 * (1 - beat), 1);
      }
    }
  };

  /**
   * 面向第二批 game.js 的标准动作状态切换接口：
   * char.setAnimState('run' | 'laughRun' | 'vineSwing' | 'jump' | 'slide' | 'skate' | 'idle' | 'eat' | 'scared' | 'crash' | 'cheer', params)
   * - 若 params 中带有 phase / t / dt 等实时参数，可直接驱动当帧姿态；
   * - 也可仅切状态，随后每帧调用 char.updateAnim(dt, params)。
   */
  Character.prototype.setAnimState = function (stateName, params) {
    var next = normalizeStateName(stateName);
    if (next !== this.state) {
      // 检测空中 -> 落地，自动触发丝滑落地缓冲
      var wasAir = (this.state === 'jump' || this.state === 'vineSwing');
      var isGround = (next === 'run' || next === 'laughRun' || next === 'skate' || next === 'idle');
      if (wasAir && isGround) {
        this.landCushion = 1.0;
      }
      // 检测藤蔓松手 -> 起跳前跃
      if (this.state === 'vineSwing' && next === 'jump') {
        this.vineReleaseBoost = 1.0;
      }
      this.prevState = this.state;
      this.state = next;
      this.stateTime = 0;
    }
    if (params && typeof params === 'object') {
      var keys = Object.keys(params);
      for (var i = 0; i < keys.length; i++) {
        this.stateParams[keys[i]] = params[keys[i]];
      }
      if (params.applyNow !== false && (params.dt !== undefined || params.t !== undefined || params.phase !== undefined)) {
        var merged = {};
        var sk = Object.keys(this.stateParams);
        for (var j = 0; j < sk.length; j++) merged[sk[j]] = this.stateParams[sk[j]];
        merged.mode = next;
        this.applyPose(merged);
      }
    }
    return this;
  };

  // 每帧按 dt 推进当前状态动画（适合第二批状态机驱动）
  Character.prototype.updateAnim = function (dt, params) {
    var stepDt = clamp(dt || 0.016, 0.001, 0.05);
    this.t += stepDt;
    if (params && typeof params === 'object') {
      var keys = Object.keys(params);
      for (var i = 0; i < keys.length; i++) {
        this.stateParams[keys[i]] = params[keys[i]];
      }
    }
    var p = {};
    var sk = Object.keys(this.stateParams);
    for (var j = 0; j < sk.length; j++) p[sk[j]] = this.stateParams[sk[j]];
    p.mode = p.mode ? normalizeStateName(p.mode) : this.state;
    p.dt = stepDt;
    if (p.t === undefined) p.t = this.t;
    if (p.phase === undefined && (p.mode === 'run' || p.mode === 'laughRun' || p.mode === 'skate')) {
      var spd = p.speed || (p.mode === 'laughRun' ? 16 : 12);
      this._autoPhase = (this._autoPhase || 0) + spd * stepDt * (p.mode === 'laughRun' ? 2.55 : 2.25);
      p.phase = this._autoPhase;
    }
    this.applyPose(p);
    return this;
  };

  /**
   * 兼容现有 game.js 与新接口的统一姿态计算入口：
   * pose: {
   *   mode: 'idle'|'run'|'laughRun'|'rage'|'vineSwing'|'jump'|'slide'|'skate'|'eat'|'scared'|'crash'|'cheer',
   *   phase: 跑步相位（弧度）, t: 全局时间, dt: 帧间隔（可选，自动推算）,
   *   air: 空中进度 0..1, flip: 是否空翻, lean: 侧倾角,
   *   swingAngle: 藤蔓摆角（弧度）, swingVel / angularVelocity: 摆荡角速度, handMode: 'both'|'left'|'right',
   *   blendRate: 自定义插值速率
   * }
   */
  Character.prototype.applyPose = function (p) {
    p = p || {};
    var mode = normalizeStateName(p.mode || this.state);
    var t = p.t !== undefined ? p.t : this.t;

    // 自动推算帧间隔 dt，确保现有 game.js 不传 dt 时同样享受平滑插值
    var dt = p.dt;
    if (dt === undefined) {
      if (this._lastT !== null) {
        var diff = t - this._lastT;
        dt = (diff > 0.0001 && diff < 0.25) ? diff : 0.016;
      } else {
        dt = 0.016;
      }
    }
    dt = clamp(dt, 0.001, 0.06);
    this._lastT = t;
    this.t = t;

    // 同步状态切换与落地缓冲检测
    if (mode !== this.state) {
      var wasAir = (this.state === 'jump' || this.state === 'vineSwing');
      var isGround = (mode === 'run' || mode === 'laughRun' || mode === 'skate' || mode === 'idle');
      if (wasAir && isGround) this.landCushion = 1.0;
      if (this.state === 'vineSwing' && mode === 'jump') this.vineReleaseBoost = 1.0;
      this.prevState = this.state;
      this.state = mode;
      this.stateTime = 0;
    } else {
      this.stateTime += dt;
    }

    // 衰减落地缓冲与藤蔓释放前跃系数
    if (this.landCushion > 0) {
      this.landCushion = Math.max(0, this.landCushion - dt * 5.8);
    }
    if (this.vineReleaseBoost > 0) {
      this.vineReleaseBoost = Math.max(0, this.vineReleaseBoost - dt * 3.2);
    }

    // 仅在 laughRun 态显示 3D 卡通狂笑表情 / MorphTarget
    this._updateLaughExpression(mode === 'laughRun', t, dt);

    var A = this.anim, R = this.rig;
    var body = this.body;
    var targetBodyPos = { x: 0, y: 0, z: 0 };
    var targetBodyRot = { x: 0, y: 0, z: 0 };
    var rawFlipX = false;

    if (!A || !R) {
      // 无骨架兜底：平滑摆动
      var fbPh = p.phase || t * 6;
      targetBodyPos.y = Math.abs(Math.sin(fbPh)) * 0.08;
      targetBodyRot.z = Math.sin(fbPh) * 0.08 + (p.lean || 0);
      if (mode === 'vineSwing') {
        var fbAng = p.swingAngle !== undefined ? p.swingAngle : Math.sin(t * 3.2) * 0.55;
        targetBodyRot.x = fbAng * 0.5;
      }
      var fbAlpha = dampFactor(14, dt);
      body.position.set(
        lerp(body.position.x, targetBodyPos.x, fbAlpha),
        lerp(body.position.y, targetBodyPos.y, fbAlpha),
        lerp(body.position.z, targetBodyPos.z, fbAlpha)
      );
      body.rotation.set(
        dampAngle(body.rotation.x, targetBodyRot.x, fbAlpha),
        dampAngle(body.rotation.y, targetBodyRot.y, fbAlpha),
        dampAngle(body.rotation.z, targetBodyRot.z, fbAlpha)
      );
      return;
    }

    A.beginPose();

    var ph = p.phase || 0;
    var s = Math.sin(ph), c = Math.cos(ph);
    var spineN = Math.max(1, R.spine.length);
    var cushion = this.landCushion * this.landCushion; // 平滑落地压膝缓冲
    var i;

    if (mode === 'run') {
      // ================================================================
      // 1. 基本跑步（run）：活力自然前后摆臂跑（异侧手脚交替，取消捂肚）
      // ================================================================
      var legAmp = 0.88;
      var armAmp = 0.84;

      // 腿部：大腿自然前后摆、小腿后摆弯曲折叠、脚掌跟随滚转
      var thL = -s * legAmp - cushion * 0.34;
      var thR = s * legAmp - cushion * 0.34;
      var knL = 0.16 + Math.max(0, c) * 1.15 + cushion * 0.62;
      var knR = 0.16 + Math.max(0, -c) * 1.15 + cushion * 0.62;
      A.rot(R.leftThigh, thL, 0, 0.04);
      A.rot(R.rightThigh, thR, 0, -0.04);
      A.rot(R.leftCalf, knL, 0, 0);
      A.rot(R.rightCalf, knR, 0, 0);
      A.rot(R.leftFoot, -thL * 0.38 - 0.08, 0, 0);
      A.rot(R.rightFoot, -thR * 0.38 - 0.08, 0, 0);

      // 轻快上下起伏 + 轻微左右扭胯（左腿前迈时骨盆微向右扭，上身反扭）
      var bob = Math.abs(c);
      targetBodyPos.y = 0.075 * bob - cushion * 0.11;
      targetBodyRot.z = -s * 0.042;
      targetBodyRot.y = s * 0.055;
      A.rot(R.hips, 0.04 + cushion * 0.08, -s * 0.09, s * 0.04);

      // 躯干：微前倾 + 异侧反扭肩，充满跑步活力
      var leanF = 0.18 + cushion * 0.12;
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], leanF / spineN, (s * 0.15) / spineN, (-s * 0.03) / spineN);
      }

      // 头部：自然朝前平视，随步伐微幅律动
      A.rot(R.head, -0.08 + bob * 0.045, -s * 0.05, Math.sin(ph * 0.5) * 0.025);

      // 双臂：异侧前后摆臂（左腿前迈 s>0 -> 右臂前摆 rx<0、左臂后摆 rx>0），手肘微曲
      A.rot(R.leftClavicle, 0, -s * 0.09, -0.05);
      A.rot(R.rightClavicle, 0, -s * 0.09, 0.05);

      var uaL = s * armAmp - 0.14;
      var uaR = -s * armAmp - 0.14;
      // 模型静止态为 ~35° A-pose，轻微内收 rz 约 0.20 使手臂自然贴近体侧且不穿模圆肚
      A.rot(R.leftUpperArm, uaL, -s * 0.10, -0.20);
      A.rot(R.rightUpperArm, uaR, -s * 0.10, 0.20);

      // 手肘自然弯曲：向前摆时曲肘更紧，向后摆时微舒展
      var faL = -0.68 - Math.max(0, -s) * 0.48;
      var faR = -0.68 - Math.max(0, s) * 0.48;
      A.rot(R.leftForeArm, faL, 0.08, -0.10);
      A.rot(R.rightForeArm, faR, -0.08, 0.10);

    } else if (mode === 'laughRun') {
      // ================================================================
      // 2. 特殊大笑 / 暴走（laughRun）：一边捧腹大笑一边高速狂奔
      // ================================================================
      var laughFast = Math.sin(t * 28);
      var laughMid = Math.sin(t * 14);
      var laughPulse = 0.5 + 0.5 * laughFast;

      // 双腿在下方高速夸张迈步狂奔（与上半身捧腹弯腰形成强烈喜剧反差）
      var sprintAmp = 1.12;
      var lThL = -s * sprintAmp - cushion * 0.30;
      var lThR = s * sprintAmp - cushion * 0.30;
      var lKnL = 0.20 + Math.max(0, c) * 1.42 + cushion * 0.50;
      var lKnR = 0.20 + Math.max(0, -c) * 1.42 + cushion * 0.50;
      A.rot(R.leftThigh, lThL, 0, 0.06);
      A.rot(R.rightThigh, lThR, 0, -0.06);
      A.rot(R.leftCalf, lKnL, 0, 0);
      A.rot(R.rightCalf, lKnR, 0, 0);
      A.rot(R.leftFoot, -lThL * 0.42 - 0.12, 0, 0);
      A.rot(R.rightFoot, -lThR * 0.42 - 0.12, 0, 0);

      // 身体起伏 + 笑到发抖晃动
      var lBob = Math.abs(c);
      targetBodyPos.y = 0.072 * lBob + laughPulse * 0.018 - cushion * 0.10;
      targetBodyRot.z = -s * 0.045 + Math.sin(t * 14) * 0.045;
      targetBodyRot.y = s * 0.06;

      // 躯干：上身明显前倾弯腰捧腹 + 高频笑声抖动
      A.rot(R.hips, 0.10 + laughFast * 0.04, -s * 0.07, laughMid * 0.035);
      var hunch = 0.40 + laughFast * 0.095 + cushion * 0.10;
      for (i = 0; i < spineN; i++) {
        var wSpine = (i + 1) / spineN;
        A.rot(
          R.spine[i],
          (hunch / spineN) * (0.85 + 0.3 * wSpine),
          (s * 0.06 + laughMid * 0.05) / spineN,
          (laughMid * 0.06) / spineN
        );
      }

      // 高频剧烈抖肩（锁骨随笑声上下抽动）
      var shrug = 0.14 + laughPulse * 0.16;
      A.rot(R.leftClavicle, 0.16 + laughFast * 0.05, 0.12, shrug);
      A.rot(R.rightClavicle, 0.16 - laughFast * 0.05, -0.12, -shrug);

      // 头部：高频仰头/点头狂笑颤动 + 轻微歪头喜感
      A.rot(
        R.head,
        -0.18 + laughFast * 0.17 + laughMid * 0.07,
        Math.sin(t * 9.5) * 0.11,
        Math.sin(t * 14.5) * 0.09
      );

      // 双臂捂肚：大臂内收向前、小臂向前下弯曲紧按圆润肚皮中下侧，随笑声同步轻颤
      var bellyTremor = laughFast * 0.085;
      A.rot(R.leftUpperArm, -0.44 + bellyTremor, 0.24, -0.24 - laughPulse * 0.05);
      A.rot(R.rightUpperArm, -0.44 - bellyTremor, -0.24, 0.24 + laughPulse * 0.05);
      A.rot(R.leftForeArm, -1.16 + bellyTremor * 1.1, 0.36, -0.46);
      A.rot(R.rightForeArm, -1.16 - bellyTremor * 1.1, -0.36, 0.46);
      A.rot(R.leftHand, -0.18, 0.22, -0.20);
      A.rot(R.rightHand, -0.18, -0.22, 0.20);

    } else if (mode === 'vineSwing') {
      // ================================================================
      // 3. 抓藤蔓摆荡（vineSwing）：单/双手高举抓藤 + 随角速度后飘 + 蜷腿轻晃
      // ================================================================
      var handMode = p.handMode || 'both';
      var swingAng = p.swingAngle !== undefined ? p.swingAngle : Math.sin(t * 3.4) * 0.62;
      var swingVel = p.swingVel !== undefined ? p.swingVel
        : (p.angularVelocity !== undefined ? p.angularVelocity : Math.cos(t * 3.4) * 1.2);
      var trail = clamp(-swingVel * 0.22, -0.52, 0.52);
      var bodyTiltX = clamp(swingAng * 0.40 + trail, -0.78, 0.78);

      // 身体顺摆荡角度与角速度自然向后飘起
      targetBodyPos.y = -0.06 + Math.abs(swingAng) * 0.05;
      targetBodyPos.z = -Math.sin(bodyTiltX) * 0.12;
      targetBodyRot.x = bodyTiltX;
      targetBodyRot.z = clamp(swingAng * 0.09, -0.25, 0.25);

      // 躯干舒展微后仰，随摆荡产生柔性弧度
      A.rot(R.hips, -0.06 + trail * 0.22, 0, Math.sin(t * 3.4) * 0.05);
      var arch = -0.18 + trail * 0.28;
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], arch / spineN, (handMode === 'left' ? -0.18 : (handMode === 'right' ? 0.18 : 0)) / spineN, 0);
      }

      // 抬头望向前方落点
      A.rot(R.head, -0.24 - swingAng * 0.14, Math.sin(t * 2.2) * 0.08, -swingAng * 0.06);

      // 双手或单手高举过头抓紧藤蔓挂点
      var grabL = (handMode === 'both' || handMode === 'left');
      var grabR = (handMode === 'both' || handMode === 'right');
      var gripSway = swingVel * 0.06;

      if (grabL) {
        A.rot(R.leftClavicle, -0.12, 0, 0.30);
        A.rot(R.leftUpperArm, -2.62 + gripSway, 0.12, -0.22);
        A.rot(R.leftForeArm, -0.34, 0.16, -0.18);
        A.rot(R.leftHand, -0.35, 0, 0);
      } else {
        // 单手抓藤时，另一只手向斜后外张开保持空中平衡
        A.rot(R.leftClavicle, 0, 0, 0.08);
        A.rot(R.leftUpperArm, -0.38 + trail * 0.7, -0.18, 0.62);
        A.rot(R.leftForeArm, -0.52, 0, 0.12);
      }

      if (grabR) {
        A.rot(R.rightClavicle, -0.12, 0, -0.30);
        A.rot(R.rightUpperArm, -2.62 + gripSway, -0.12, 0.22);
        A.rot(R.rightForeArm, -0.34, -0.16, 0.18);
        A.rot(R.rightHand, -0.35, 0, 0);
      } else {
        A.rot(R.rightClavicle, 0, 0, -0.08);
        A.rot(R.rightUpperArm, -0.38 + trail * 0.7, 0.18, -0.62);
        A.rot(R.rightForeArm, -0.52, 0, -0.12);
      }

      // 双腿微蜷轻晃，顺摆荡惯性错落轻踢
      var legLag = 0.26 + trail * 0.72;
      var kick = Math.sin(t * 5.2) * 0.14;
      A.rot(R.leftThigh, legLag + kick, 0, 0.10);
      A.rot(R.rightThigh, legLag - kick + 0.12, 0, -0.10);
      A.rot(R.leftCalf, 0.96 + Math.max(0, trail) * 0.45 + kick * 0.4, 0, 0);
      A.rot(R.rightCalf, 1.12 + Math.max(0, trail) * 0.45 - kick * 0.4, 0, 0);
      A.rot(R.leftFoot, 0.26, 0, 0);
      A.rot(R.rightFoot, 0.26, 0, 0);

    } else if (mode === 'skate') {
      // 冰面滑行：左右蹬冰，双臂轻展平衡
      A.rot(R.leftThigh, -0.26 + s * 0.26, 0, 0.14 + Math.max(0, s) * 0.40);
      A.rot(R.rightThigh, -0.26 - s * 0.26, 0, -0.14 - Math.max(0, -s) * 0.40);
      A.rot(R.leftCalf, 0.48, 0, 0);
      A.rot(R.rightCalf, 0.48, 0, 0);
      targetBodyPos.y = 0.03 * Math.abs(c) - cushion * 0.08;
      targetBodyRot.z = s * 0.13;
      targetBodyRot.y = s * 0.12;
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], 0.22 / spineN, (s * 0.08) / spineN, (-s * 0.12) / spineN);
      }
      A.rot(R.head, -0.14, -s * 0.06, 0);
      A.rot(R.leftUpperArm, -0.20 + s * 0.20, 0, 0.34 + s * 0.08);
      A.rot(R.rightUpperArm, -0.20 - s * 0.20, 0, -0.34 + s * 0.08);
      A.rot(R.leftForeArm, -0.38, 0, 0);
      A.rot(R.rightForeArm, -0.38, 0, 0);

    } else if (mode === 'jump') {
      // 空中起跳 / 藤蔓松手前跃（带腾空收腿与下落迎地准备）
      var a = clamp(p.air !== undefined ? p.air : 0.45, 0, 1);
      var tuck = Math.sin(a * Math.PI);
      var leap = this.vineReleaseBoost;
      var prepLand = Math.max(0, (a - 0.65) / 0.35);

      A.rot(R.leftThigh, -0.88 * tuck - 0.12 + prepLand * 0.22, 0, 0.10);
      A.rot(R.rightThigh, -0.52 * tuck + 0.20 - prepLand * 0.12, 0, -0.10);
      A.rot(R.leftCalf, 1.28 * tuck + 0.18 - prepLand * 0.35, 0, 0);
      A.rot(R.rightCalf, 0.96 * tuck + 0.28 - prepLand * 0.25, 0, 0);

      // 藤蔓松手瞬间双臂由高举顺势前伸划弧，普通跳为自然前上扬臂
      var jumpArmX = -0.95 * tuck - 0.22 - leap * 0.85;
      A.rot(R.leftClavicle, 0, 0, 0.10 * tuck + 0.15 * leap);
      A.rot(R.rightClavicle, 0, 0, -0.10 * tuck - 0.15 * leap);
      A.rot(R.leftUpperArm, jumpArmX, 0, 0.18 + 0.14 * tuck);
      A.rot(R.rightUpperArm, jumpArmX, 0, -0.18 - 0.14 * tuck);
      A.rot(R.leftForeArm, -0.45 - 0.20 * tuck, 0, -0.08);
      A.rot(R.rightForeArm, -0.45 - 0.20 * tuck, 0, 0.08);

      A.rot(R.head, -0.26 + prepLand * 0.18, 0, Math.sin(t * 12) * 0.04);
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], (-0.10 + 0.26 * leap + 0.18 * prepLand) / spineN, 0, 0);
      }
      targetBodyRot.x = 0.14 * leap;
      if (p.flip) {
        targetBodyRot.x = -a * Math.PI * 2;
        rawFlipX = true;
      }

    } else if (mode === 'slide') {
      // 后仰滑铲犁雪
      targetBodyRot.x = -1.02;
      targetBodyPos.y = 0.16;
      targetBodyPos.z = -0.24;
      A.rot(R.leftThigh, -1.12, 0, 0.18);
      A.rot(R.rightThigh, -1.12, 0, -0.18);
      A.rot(R.leftCalf, 0.18, 0, 0);
      A.rot(R.rightCalf, 0.18, 0, 0);
      A.rot(R.leftUpperArm, -0.24, 0, 0.24 + Math.sin(t * 20) * 0.08);
      A.rot(R.rightUpperArm, -0.24, 0, -0.24 - Math.sin(t * 20) * 0.08);
      A.rot(R.leftForeArm, -0.35, 0, 0);
      A.rot(R.rightForeArm, -0.35, 0, 0);
      A.rot(R.head, 0.72 + Math.sin(t * 24) * 0.05, 0, 0);

    } else if (mode === 'eat') {
      // 篝火营地：蹲着偷吃烤红薯
      var chew = Math.sin(t * 9);
      targetBodyPos.y = -0.18;
      A.rot(R.leftThigh, -1.28, 0, 0.28);
      A.rot(R.rightThigh, -1.28, 0, -0.28);
      A.rot(R.leftCalf, 1.85, 0, 0);
      A.rot(R.rightCalf, 1.85, 0, 0);
      A.rot(R.leftFoot, -0.48, 0, 0);
      A.rot(R.rightFoot, -0.48, 0, 0);
      A.rot(R.leftUpperArm, -0.68, 0.10, -0.18);
      A.rot(R.rightUpperArm, -0.68, -0.10, 0.18);
      A.rot(R.leftForeArm, -1.32 + chew * 0.12, 0.28, -0.25);
      A.rot(R.rightForeArm, -1.32 + chew * 0.12, -0.28, 0.25);
      A.rot(R.head, 0.24 + chew * 0.07, Math.sin(t * 2.3) * 0.20, 0);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], 0.34 / spineN, 0, 0);

    } else if (mode === 'scared') {
      // 发现追兵回头惊吓
      var k = clamp(p.k || 0, 0, 1);
      targetBodyPos.y = Math.sin(k * Math.PI) * 0.35;
      A.rot(R.leftUpperArm, -0.55, 0, 0.85 * k);
      A.rot(R.rightUpperArm, -0.55, 0, -0.85 * k);
      A.rot(R.leftForeArm, -0.45 * k, 0, 0);
      A.rot(R.rightForeArm, -0.45 * k, 0, 0);
      A.rot(R.head, -0.28, 0.88 * k, 0);
      for (i = 0; i < spineN; i++) A.rot(R.spine[i], -0.14 / spineN, (0.48 * k) / spineN, 0);

    } else if (mode === 'crash') {
      var cr = clamp(p.k !== undefined ? p.k : 1, 0, 1);
      targetBodyRot.x = -1.32 * cr;
      targetBodyPos.y = 0.12 * cr;
      A.rot(R.leftUpperArm, -0.58 * cr, 0, 0.52 * cr);
      A.rot(R.rightUpperArm, -0.58 * cr, 0, -0.52 * cr);
      A.rot(R.leftThigh, -1.05 * cr, 0, 0.28);
      A.rot(R.rightThigh, -0.78 * cr, 0, -0.28);
      A.rot(R.head, 0.38 * cr + Math.sin(t * 28) * 0.05 * cr, 0, 0);

    } else if (mode === 'cheer') {
      // 衣橱展示：开心轻晃 + 自信挥摆招呼
      var bounce = Math.abs(Math.sin(t * 5.2));
      var sway = Math.sin(t * 2.6);
      targetBodyPos.y = bounce * 0.028;
      targetBodyRot.z = sway * 0.035;
      A.rot(R.head, -0.14 + Math.sin(t * 10.4) * 0.04, Math.sin(t * 1.4) * 0.22, sway * 0.05);
      for (i = 0; i < spineN; i++) {
        A.rot(R.spine[i], (-0.04 + bounce * 0.04) / spineN, (sway * 0.06) / spineN, 0);
      }
      A.rot(R.leftUpperArm, -0.32 + sway * 0.14, 0.08, -0.12);
      A.rot(R.leftForeArm, -0.82 + Math.sin(t * 10.4) * 0.10, 0.12, -0.14);
      A.rot(R.rightUpperArm, -0.32 - sway * 0.14, -0.08, 0.12);
      A.rot(R.rightForeArm, -0.82 - Math.sin(t * 10.4) * 0.10, -0.12, 0.14);
      A.rot(R.leftThigh, -bounce * 0.12, 0, 0.05);
      A.rot(R.rightThigh, -(1 - bounce) * 0.12, 0, -0.05);

    } else {
      // idle：自然站立呼吸
      var br = Math.sin(t * 2.4);
      targetBodyPos.y = br * 0.008 - cushion * 0.08;
      A.rot(R.head, -0.05 + br * 0.03, Math.sin(t * 0.8) * 0.18, 0);
      A.rot(R.leftUpperArm, -0.08, 0, -0.16 + br * 0.025);
      A.rot(R.rightUpperArm, -0.08, 0, 0.16 - br * 0.025);
      A.rot(R.leftForeArm, -0.22, 0, 0);
      A.rot(R.rightForeArm, -0.22, 0, 0);
    }

    if (p.lean) targetBodyRot.z += p.lean;

    // 计算平滑插值系数（支持状态切换平滑过渡，不瞬切）
    var defaultRate = (mode === 'jump' || mode === 'slide' || mode === 'crash') ? 20
      : (mode === 'vineSwing' ? 15 : 16);
    var blendRate = p.blendRate !== undefined ? p.blendRate : defaultRate;
    var alpha = dampFactor(blendRate, dt);

    // 1. 骨骼四元数平滑 slerp 提交
    A.commit(alpha);

    // 2. 机身位移与旋转指数阻尼提交
    if (!this._bodyInitialized) {
      this._bodyInitialized = true;
      this._bodyPos.set(targetBodyPos.x, targetBodyPos.y, targetBodyPos.z);
      this._bodyRot.set(targetBodyRot.x, targetBodyRot.y, targetBodyRot.z);
    } else {
      var bAlpha = clamp(alpha * 1.12, 0, 1);
      this._bodyPos.x = lerp(this._bodyPos.x, targetBodyPos.x, bAlpha);
      this._bodyPos.y = lerp(this._bodyPos.y, targetBodyPos.y, bAlpha);
      this._bodyPos.z = lerp(this._bodyPos.z, targetBodyPos.z, bAlpha);
      this._bodyRot.x = rawFlipX ? targetBodyRot.x : dampAngle(this._bodyRot.x, targetBodyRot.x, bAlpha);
      this._bodyRot.y = dampAngle(this._bodyRot.y, targetBodyRot.y, bAlpha);
      this._bodyRot.z = dampAngle(this._bodyRot.z, targetBodyRot.z, bAlpha);
    }
    body.position.copy(this._bodyPos);
    body.rotation.set(this._bodyRot.x, this._bodyRot.y, this._bodyRot.z);
  };

  // ------------------------------------------------------------------
  // 兜底的程序化奶蛙（仅当模型资产全部加载失败时使用）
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

  // ------------------------------------------------------------------
  // 导出 SR.Models 与 SR.CharacterAnim（供现有及第二批 game.js 调用）
  // ------------------------------------------------------------------
  SR.CharacterAnim = {
    STATES: ['idle', 'run', 'laughRun', 'vineSwing', 'jump', 'slide', 'skate', 'eat', 'scared', 'crash', 'cheer'],
    normalizeState: normalizeStateName,
    analyseRig: analyseRig,
    createAnimator: function (root, rig) {
      var r = rig || analyseRig(root);
      return r ? new Animator(root, r) : null;
    },
    setAnimState: function (character, stateName, params) {
      if (character && typeof character.setAnimState === 'function') {
        return character.setAnimState(stateName, params);
      }
      return null;
    },
    updateAnim: function (character, dt, params) {
      if (character && typeof character.updateAnim === 'function') {
        return character.updateAnim(dt, params);
      }
      return null;
    },
    applyPose: function (character, pose) {
      if (character && typeof character.applyPose === 'function') {
        return character.applyPose(pose);
      }
      return null;
    }
  };

  SR.Models = {
    load: loadGLTF,
    resolveSkinId: resolveSkinId,
    create: function (id, opts) {
      var rid = resolveSkinId(id);
      return loadGLTF(rid).then(function (gltf) {
        return new Character(rid, gltf, opts);
      }).catch(function (err) {
        console.warn('[naiwa] model load failed, fallback', rid, err);
        return new Character(rid, buildFallback(), opts);
      });
    },
    analyseRig: analyseRig,
    TARGET_HEIGHT: TARGET_HEIGHT
  };
})(window);
