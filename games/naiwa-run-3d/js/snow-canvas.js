/* 奶蛙快跑 · 动态 Canvas 雪痕贴图系统
 * - 8 个 256×1024 离屏 Canvas 贴图对象池，零 GC 复用
 * - 同一张贴图同时作为雪面与深雪隆起层的 map 与 bumpMap，阳光斜射下呈现真实凹陷立体雪窝
 * - 支持 5 种成就脚印（蛙掌/爱心/星星/梅花爪/奶瓶）、落地砸雪窝、滑铲犁出白花花深雪沟、狂笑融雪焦痕
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var THREE = global.THREE;

  var CW = 256;
  var CH = 1024;
  var TRACK_W = 8.0; // [-4, +4]
  var CHUNK_LEN = (SR.CONFIG && SR.CONFIG.CHUNK_LEN) || 40;
  var POOL_SIZE = 10;

  var baseTemplate = null;
  var pool = [];
  var active = []; // 已绑定 zStart 的贴图对象
  var dirtyList = [];

  function buildBaseTemplate() {
    if (baseTemplate) return baseTemplate;
    var cv = document.createElement('canvas');
    cv.width = CW;
    cv.height = CH;
    var ctx = cv.getContext('2d');
    // 积雪底色略降明度，凸显挤压出的纯白雪垄高光与深蓝脚印坑
    ctx.fillStyle = '#ddeaf7';
    ctx.fillRect(0, 0, CW, CH);

    // 风蚀微雪波纹
    for (var y = 0; y < CH; y += 16) {
      var a = 0.04 + Math.sin(y * 0.04) * 0.025;
      ctx.fillStyle = 'rgba(195, 218, 242, ' + a.toFixed(3) + ')';
      ctx.fillRect(0, y, CW, 6);
    }
    // 细腻雪粒微噪点（用确定性伪随机保证每段无缝拼接）
    var seed = 1337;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var i = 0; i < 2400; i++) {
      var x = rnd() * CW;
      var py = rnd() * CH;
      var w = 1 + rnd() * 2.5;
      ctx.fillStyle = rnd() > 0.45 ? 'rgba(255,255,255,0.55)' : 'rgba(196,218,240,0.35)';
      ctx.fillRect(x, py, w, w);
    }
    baseTemplate = cv;
    return baseTemplate;
  }

  function createSlot() {
    var cv = document.createElement('canvas');
    cv.width = CW;
    cv.height = CH;
    var ctx = cv.getContext('2d');
    ctx.drawImage(buildBaseTemplate(), 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return {
      cv: cv,
      ctx: ctx,
      tex: tex,
      zStart: 0,
      zEnd: 0,
      inUse: false,
      dirty: false
    };
  }

  function initPool() {
    if (pool.length) return;
    buildBaseTemplate();
    for (var i = 0; i < POOL_SIZE; i++) {
      pool.push(createSlot());
    }
  }

  function acquire(zStart) {
    initPool();
    var slot = null;
    for (var i = 0; i < pool.length; i++) {
      if (!pool[i].inUse) { slot = pool[i]; break; }
    }
    if (!slot) slot = createSlot();
    slot.inUse = true;
    slot.zStart = zStart;
    slot.zEnd = zStart - CHUNK_LEN;
    slot.ctx.drawImage(baseTemplate, 0, 0);
    slot.tex.needsUpdate = true;
    slot.dirty = false;
    active.push(slot);
    return slot;
  }

  function release(slot) {
    if (!slot) return;
    slot.inUse = false;
    var idx = active.indexOf(slot);
    if (idx !== -1) active.splice(idx, 1);
  }

  function resetAll() {
    for (var i = 0; i < active.length; i++) active[i].inUse = false;
    active.length = 0;
    dirtyList.length = 0;
  }

  function findSlot(worldZ) {
    for (var i = 0; i < active.length; i++) {
      var s = active[i];
      if (worldZ <= s.zStart + 0.5 && worldZ >= s.zEnd - 0.5) return s;
    }
    return null;
  }

  function markDirty(slot) {
    if (!slot.dirty) {
      slot.dirty = true;
      dirtyList.push(slot);
    }
  }

  function worldToCanvas(slot, wx, wz) {
    return {
      x: ((wx + TRACK_W * 0.5) / TRACK_W) * CW,
      y: ((wz - slot.zEnd) / CHUNK_LEN) * CH
    };
  }

  // 绘制不同造型脚印路径
  function drawPrintShape(ctx, printId, r) {
    ctx.beginPath();
    if (printId === 'heart') {
      ctx.moveTo(0, r * 0.72);
      ctx.bezierCurveTo(-r * 1.15, r * 0.1, -r * 0.95, -r * 0.95, 0, -r * 0.3);
      ctx.bezierCurveTo(r * 0.95, -r * 0.95, r * 1.15, r * 0.1, 0, r * 0.72);
    } else if (printId === 'star') {
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5;
        var rad = (i % 2 === 0) ? r * 0.95 : r * 0.42;
        var px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (printId === 'paw') {
      ctx.ellipse(0, r * 0.2, r * 0.52, r * 0.4, 0, 0, Math.PI * 2);
      [-0.58, -0.2, 0.2, 0.58].forEach(function (tx, idx) {
        var ty = -r * (idx === 1 || idx === 2 ? 0.52 : 0.34);
        ctx.moveTo(tx * r + r * 0.17, ty);
        ctx.arc(tx * r, ty, r * 0.17, 0, Math.PI * 2);
      });
    } else if (printId === 'bottle') {
      ctx.roundRect ? ctx.roundRect(-r * 0.36, -r * 0.3, r * 0.72, r * 0.95, r * 0.18)
        : ctx.rect(-r * 0.36, -r * 0.3, r * 0.72, r * 0.95);
      ctx.moveTo(r * 0.2, -r * 0.45);
      ctx.arc(0, -r * 0.48, r * 0.2, 0, Math.PI * 2);
    } else {
      // 默认三趾蛙掌印
      ctx.ellipse(0, r * 0.24, r * 0.46, r * 0.42, 0, 0, Math.PI * 2);
      [-0.48, 0, 0.48].forEach(function (dx, k) {
        var dy = k === 1 ? -r * 0.58 : -r * 0.42;
        ctx.moveTo(dx * r + r * 0.15, dy);
        ctx.ellipse(dx * r, dy, r * 0.14, r * 0.28, dx * 0.45, 0, Math.PI * 2);
      });
    }
  }

  /**
   * 压出脚印（双排左/右脚印，深雪时周边挤出明显白边与蓝灰深坑）
   */
  function stampFootprint(wx, wz, side, printId, isDeep, isRage) {
    if (Math.abs(wx) > TRACK_W * 0.48) return;
    for (var i = 0; i < active.length; i++) {
      var slot = active[i];
      if (wz > slot.zStart + 0.5 || wz < slot.zEnd - 0.5) continue;
      var p = worldToCanvas(slot, wx, wz);
      var ctx = slot.ctx;
      var r = isDeep ? 10.5 : 7.8;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(side < 0 ? -0.14 : 0.14);

      if (isRage) {
        // 狂笑灼热脚印：橙红烤雪焦痕 + 白汽外圈
        var g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.6);
        g.addColorStop(0, 'rgba(255, 130, 32, 0.72)');
        g.addColorStop(0.55, 'rgba(255, 196, 85, 0.45)');
        g.addColorStop(1, 'rgba(255, 235, 180, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 外圈挤出的白花花堆雪垄（高光凸起）
        ctx.fillStyle = isDeep ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.24, r * 1.38, 0, 0, Math.PI * 2);
        ctx.fill();

        // 脚掌深陷阴影坑
        drawPrintShape(ctx, printId || 'frog', r * (isDeep ? 1.18 : 1.0));
        ctx.fillStyle = isDeep ? '#4a7eb8' : '#7ba6d4';
        ctx.fill();

        // 坑内边缘二次暗影增强立体深浅感
        ctx.strokeStyle = isDeep ? 'rgba(42, 82, 134, 0.78)' : 'rgba(92, 130, 174, 0.55)';
        ctx.lineWidth = isDeep ? 2.4 : 1.4;
        ctx.stroke();
      }
      ctx.restore();
      markDirty(slot);
    }
  }

  /**
   * 起跳蹬地或落地砸出深雪窝
   */
  function stampCrater(wx, wz, radiusM, isDeep, isRage) {
    if (Math.abs(wx) > TRACK_W * 0.49) return;
    var radPx = (radiusM || 0.7) * (CW / TRACK_W);
    for (var i = 0; i < active.length; i++) {
      var slot = active[i];
      if (wz > slot.zStart + radiusM || wz < slot.zEnd - radiusM) continue;
      var p = worldToCanvas(slot, wx, wz);
      var ctx = slot.ctx;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (isRage) {
        var gr = ctx.createRadialGradient(0, 0, radPx * 0.1, 0, 0, radPx * 1.35);
        gr.addColorStop(0, 'rgba(255, 115, 20, 0.8)');
        gr.addColorStop(0.55, 'rgba(255, 185, 70, 0.45)');
        gr.addColorStop(1, 'rgba(255, 220, 140, 0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(0, 0, radPx * 1.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 放射状砸起白雪边缘
        ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
        ctx.beginPath();
        for (var k = 0; k < 16; k++) {
          var a = (k / 16) * Math.PI * 2;
          var r = radPx * (k % 2 === 0 ? 1.28 : 1.05);
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 1.15);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.15);
        }
        ctx.closePath();
        ctx.fill();

        // 中心深凹雪窝
        var g = ctx.createRadialGradient(0, 0, radPx * 0.15, 0, 0, radPx * 0.92);
        g.addColorStop(0, isDeep ? '#6998c9' : '#96bce2');
        g.addColorStop(0.75, isDeep ? '#8eb8e2' : '#bad4ef');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, radPx * 0.92, radPx * 1.04, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      markDirty(slot);
    }
  }

  /**
   * 滑铲犁出连续白花花的深雪沟（两侧高光白雪垄 + 中央深凹沟槽）
   */
  function stampFurrow(wx0, wz0, wx1, wz1, widthM, isDeep, isRage) {
    if (Math.abs(wx0) > TRACK_W * 0.49 && Math.abs(wx1) > TRACK_W * 0.49) return;
    var wPx = (widthM || 0.72) * (CW / TRACK_W);
    for (var i = 0; i < active.length; i++) {
      var slot = active[i];
      var zMin = Math.min(wz0, wz1), zMax = Math.max(wz0, wz1);
      if (zMax < slot.zEnd - 1 || zMin > slot.zStart + 1) continue;
      var p0 = worldToCanvas(slot, wx0, wz0);
      var p1 = worldToCanvas(slot, wx1, wz1);
      var ctx = slot.ctx;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (isRage) {
        ctx.strokeStyle = 'rgba(255, 130, 35, 0.65)';
        ctx.lineWidth = wPx * 1.15;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 220, 120, 0.75)';
        ctx.lineWidth = wPx * 0.5;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      } else {
        // 外侧被肚皮和双腿推翻出的白花花积雪垄
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.97)';
        ctx.lineWidth = wPx * 1.48;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();

        // 中间犁开的深雪沟
        ctx.strokeStyle = isDeep ? '#4e82bc' : '#79a4d4';
        ctx.lineWidth = wPx * 0.92;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();

        // 最深槽底压痕
        ctx.strokeStyle = isDeep ? 'rgba(45, 86, 135, 0.78)' : 'rgba(90, 130, 175, 0.55)';
        ctx.lineWidth = wPx * 0.4;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      ctx.restore();
      markDirty(slot);
    }
  }

  function flush() {
    for (var i = 0; i < dirtyList.length; i++) {
      dirtyList[i].tex.needsUpdate = true;
      dirtyList[i].dirty = false;
    }
    dirtyList.length = 0;
  }

  SR.SnowCanvas = {
    acquire: acquire,
    release: release,
    resetAll: resetAll,
    stampFootprint: stampFootprint,
    stampCrater: stampCrater,
    stampFurrow: stampFurrow,
    flush: flush,
    TRACK_W: TRACK_W,
    CHUNK_LEN: CHUNK_LEN,
    CW: CW,
    CH: CH
  };
})(window);
