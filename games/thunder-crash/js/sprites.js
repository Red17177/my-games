/* =========================================================
   雷霆摔车王 (Thunder Crash) — 火柴人、摩托与工业机关精细绘制模块
   挂载：window.TCSprites
   风格：纯极简工业风（黑白火柴人 / 炭黑金属+亮黄摩托 / 警示红机关）
   规范：纯原生 Canvas 2D，严禁 阴影模糊特效，严禁 ES Module
   ========================================================= */
(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  var PALETTE = {
    ink: '#111317',
    inkDeep: '#0a0c0f',
    inkSoft: '#252a32',
    steelDark: '#232830',
    steelMid: '#4c535f',
    steelLight: '#9aa2ae',
    chrome: '#d6dce4',
    white: '#ffffff',
    paper: '#f4f3ee',
    yellow: '#f5c518',
    yellowBright: '#ffd426',
    yellowDark: '#c69500',
    red: '#e53935',
    redBright: '#ff2a2a',
    redDark: '#9e1c1a',
    blueDrum: '#24557a',
    blueDrumLight: '#3674a3',
    woodBase: '#c89b62',
    woodDark: '#8c6234',
    woodLight: '#e0b984',
    brick: '#b84231',
    brickDark: '#7d281c',
    rockBase: '#6f757e',
    rockLight: '#989fa8',
    rockDark: '#444952',
    smokeDark: '#2f343c',
    smokeMid: '#5a616d'
  };

  // 与 physics.js 对齐的车体与人体几何常量
  var BIKE_GEO = {
    WHEEL_BASE_HALF: 34,
    WHEEL_MOUNT_Y: 10,
    SUSP_REST: 18,
    WHEEL_RADIUS: 16,
    FOOTPEG_R: { x: -5.5, y: 13.5 },
    FOOTPEG_L: { x: -8.5, y: 12.2 },
    GRIP_R: { x: 19.5, y: -24.5 },
    GRIP_L: { x: 22.8, y: -26.2 }
  };

  // 骑手固定解剖学肢段长度（保证 IK 解算与跳车布娃娃无缝衔接）
  var RIDER_LIMBS = {
    HEAD_R: 10.2,
    UPPER_ARM: 15.8,
    FOREARM: 15.2,
    THIGH: 17.2,
    SHIN: 16.8
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getNowSec(overrideTime) {
    if (typeof overrideTime === 'number' && isFinite(overrideTime)) {
      return overrideTime;
    }
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now() * 0.001;
    }
    return Date.now() * 0.001;
  }

  // 解析二段关节 IK：从根关节 (ax, ay) 到末端 (bx, by)，bendDir=+1/-1 控制弯曲侧
  function solveTwoBoneIK(ax, ay, bx, by, len1, len2, bendDir) {
    var dx = bx - ax;
    var dy = by - ay;
    var rawDist = Math.sqrt(dx * dx + dy * dy);
    var minDist = Math.abs(len1 - len2) + 0.6;
    var maxDist = len1 + len2 - 0.6;
    var dist = clamp(rawDist, minDist, maxDist);

    var ux, uy;
    if (rawDist > 1e-5) {
      ux = dx / rawDist;
      uy = dy / rawDist;
    } else {
      ux = 1;
      uy = 0;
    }

    var cosA = (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist);
    cosA = clamp(cosA, -1, 1);
    var sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) * (bendDir >= 0 ? 1 : -1);

    // 顺时针旋转 (ux, uy) 角度 A
    var jx = ax + (ux * cosA - uy * sinA) * len1;
    var jy = ay + (ux * sinA + uy * cosA) * len1;
    return { x: jx, y: jy };
  }

  // 读取摩托当前前后避震压缩量（兼容 compR / wheelR.comp）
  function getWheelLocalPos(bike, isFront) {
    var wx = isFront ? BIKE_GEO.WHEEL_BASE_HALF : -BIKE_GEO.WHEEL_BASE_HALF;
    var wheel = isFront ? bike.wheelF : bike.wheelR;
    var comp = 0;
    if (isFront && typeof bike.compF === 'number') {
      comp = bike.compF;
    } else if (!isFront && typeof bike.compR === 'number') {
      comp = bike.compR;
    } else if (wheel && typeof wheel.comp === 'number') {
      comp = wheel.comp;
    }
    comp = clamp(comp, -4, 15);
    var radius = (wheel && typeof wheel.r === 'number') ? wheel.r : BIKE_GEO.WHEEL_RADIUS;
    return {
      x: wx,
      y: BIKE_GEO.WHEEL_MOUNT_Y + (BIKE_GEO.SUSP_REST - comp),
      comp: comp,
      r: radius
    };
  }

  // =========================================================
  // 骑手局域 IK 关节计算（骑姿绘制 & 跳车物理交接共用单一数据源）
  // =========================================================
  function computeSeatedJointsLocal(bike, chargeRatio, overload, withVisualShake) {
    var b = bike || {};
    var c = clamp(Number(chargeRatio) || 0, 0, 1);
    var throttle = Boolean(b.throttleActive || b.throttle);
    // 仅在非蓄力且拧油门时出现轻微后仰抗扭矩动态
    var accelLean = (throttle && c < 0.12) ? (1 - c / 0.12) : 0;
    // 避震剧烈压缩时，车手身体轻微随惯性下沉一点
    var avgComp = (((b.compR || 0) + (b.compF || 0)) * 0.5) / 14;
    var suspDip = clamp(avgComp, 0, 1) * 2.2;

    var shakeX = 0;
    var shakeY = 0;
    if (withVisualShake && overload) {
      var t = getNowSec();
      shakeX = Math.sin(t * 78) * 1.9;
      shakeY = Math.cos(t * 96) * 1.5;
    }

    // 1. 臀部稳坐车座：加速略后移压尾，蓄力略前移压低重心
    var hip = {
      x: -14.8 + 4.2 * c - 1.8 * accelLean + shakeX * 0.35,
      y: -10.2 + 4.0 * c + 0.5 * accelLean + suspDip * 0.6 + shakeY * 0.35
    };

    // 2. 颈部：蓄力时大幅俯身压向油箱，加速时微微后仰
    var neck = {
      x: -3.2 + 12.2 * c - 4.4 * accelLean + shakeX * 0.75,
      y: -35.8 + 13.8 * c + 1.4 * accelLean + suspDip + shakeY * 0.75
    };

    // 3. 头部：与脊柱延伸保持自然微前倾，蓄力压低盯着前方
    var head = {
      x: 1.2 + 13.6 * c - 5.2 * accelLean + shakeX,
      y: -47.8 + 15.8 * c + 1.8 * accelLean + suspDip + shakeY
    };

    // 4. 双手死死抓紧车把，双脚稳踩脚踏
    var handR = { x: BIKE_GEO.GRIP_R.x, y: BIKE_GEO.GRIP_R.y };
    var handL = { x: BIKE_GEO.GRIP_L.x, y: BIKE_GEO.GRIP_L.y };
    var footR = { x: BIKE_GEO.FOOTPEG_R.x, y: BIKE_GEO.FOOTPEG_R.y };
    var footL = { x: BIKE_GEO.FOOTPEG_L.x, y: BIKE_GEO.FOOTPEG_L.y };

    // 5. 真实二段关节 IK 解算双肘（向下微屈）与双膝（向前顶住油箱两侧）
    var shoulderR = { x: neck.x - 1.0, y: neck.y + 2.5 };
    var shoulderL = { x: neck.x + 1.4, y: neck.y + 1.6 };

    var elbowR = solveTwoBoneIK(
      shoulderR.x, shoulderR.y,
      handR.x, handR.y,
      RIDER_LIMBS.UPPER_ARM, RIDER_LIMBS.FOREARM,
      1
    );
    var elbowL = solveTwoBoneIK(
      shoulderL.x, shoulderL.y,
      handL.x, handL.y,
      RIDER_LIMBS.UPPER_ARM, RIDER_LIMBS.FOREARM,
      1
    );

    // 蓄力时膝盖更紧凑外顶
    var kneeR = solveTwoBoneIK(
      hip.x + 0.5, hip.y + 1.0,
      footR.x, footR.y,
      RIDER_LIMBS.THIGH, RIDER_LIMBS.SHIN,
      -1
    );
    var kneeL = solveTwoBoneIK(
      hip.x - 1.0, hip.y + 0.2,
      footL.x, footL.y,
      RIDER_LIMBS.THIGH, RIDER_LIMBS.SHIN,
      -1
    );

    return {
      head: head,
      neck: neck,
      hip: hip,
      elbowL: elbowL,
      handL: handL,
      elbowR: elbowR,
      handR: handR,
      kneeL: kneeL,
      footL: footL,
      kneeR: kneeR,
      footR: footR
    };
  }

  /**
   * 导出头、颈、臀、双肘、双手、双膝、双脚的世界坐标
   * 供 physics.js 在跳车瞬间零跳变无缝交接给布娃娃
   */
  function getSeatedJointWorldPos(bike, chargeRatio) {
    var b = bike || {};
    var bx = b.x || 0;
    var by = b.y || 0;
    var a = b.angle || 0;
    var cos = Math.cos(a);
    var sin = Math.sin(a);

    var local = computeSeatedJointsLocal(b, chargeRatio, false, false);
    var keys = Object.keys(local);
    var world = {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var p = local[k];
      world[k] = {
        x: bx + p.x * cos - p.y * sin,
        y: by + p.x * sin + p.y * cos
      };
    }
    return world;
  }

  // =========================================================
  // 1. 精致机械感卡通越野摩托绘制：drawMotorcycle(ctx, bike)
  // =========================================================
  function drawOffroadWheel(ctx, cx, cy, r, angle, scorched) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle || 0);

    // 粗纹越野胎齿（12 颗防滑块）
    var lugCount = 12;
    ctx.fillStyle = scorched ? '#0d0e11' : PALETTE.ink;
    for (var i = 0; i < lugCount; i++) {
      var a = (i * TWO_PI) / lugCount;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(r - 2.4, -2.1, 3.6, 4.2);
      ctx.restore();
    }

    // 外胎胎体
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.8, 0, TWO_PI);
    ctx.fillStyle = scorched ? '#17191e' : '#1d2128';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // 轮辋金属环
    var rimR = r * 0.62;
    ctx.beginPath();
    ctx.arc(0, 0, rimR, 0, TWO_PI);
    ctx.fillStyle = scorched ? '#2a2d33' : '#cfd5de';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = scorched ? '#111317' : PALETTE.steelDark;
    ctx.stroke();

    // 内圈空心底
    ctx.beginPath();
    ctx.arc(0, 0, rimR - 2.3, 0, TWO_PI);
    ctx.fillStyle = scorched ? '#1a1c20' : '#3a404a';
    ctx.fill();

    // 刹车盘（打孔钢盘）
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.56, 0, TWO_PI);
    ctx.fillStyle = scorched ? '#363940' : PALETTE.steelLight;
    ctx.fill();

    // 8 根旋转辐条（极强视觉转速感）
    ctx.strokeStyle = scorched ? '#494e56' : PALETTE.chrome;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (var s = 0; s < 4; s++) {
      var sa = (s * Math.PI) / 4;
      var sx = Math.cos(sa) * (rimR - 2.2);
      var sy = Math.sin(sa) * (rimR - 2.2);
      ctx.moveTo(-sx, -sy);
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // 亮黄气门标记点（方便看清高速轮胎旋转）
    if (!scorched) {
      ctx.fillStyle = PALETTE.yellowBright;
      ctx.beginPath();
      ctx.arc(rimR - 3.6, 0, 1.8, 0, TWO_PI);
      ctx.fill();
    }

    // 轮毂中心轴螺母
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, TWO_PI);
    ctx.fillStyle = scorched ? '#1c1f24' : PALETTE.yellow;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    ctx.restore();
  }

  function drawCoilSpring(ctx, x1, y1, x2, y2, coils, width, color) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var nx = -uy;
    var ny = ux;

    ctx.save();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (var i = 1; i <= coils; i++) {
      var t = i / (coils + 1);
      var side = (i % 2 === 0 ? 1 : -1) * width;
      ctx.lineTo(x1 + dx * t + nx * side, y1 + dy * t + ny * side);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBikeDamageFX(ctx, bike, hp, maxHp) {
    var t = getNowSec();
    var bx = bike.x || 0;
    var by = bike.y || 0;
    var a = bike.angle || 0;
    var cos = Math.cos(a);
    var sin = Math.sin(a);

    // 发动机/油箱在世界空间里的冒烟起火源点
    var srcX = bx + 4 * cos - (-4) * sin;
    var srcY = by + 4 * sin + (-4) * cos;

    // 耐久 < 55：持续冒黑烟（沿世界正上方飘散）
    if (hp < 55 || bike.exploded) {
      var smokeCount = bike.exploded ? 5 : (hp < 25 ? 4 : 3);
      ctx.save();
      for (var i = 0; i < smokeCount; i++) {
        var phase = (t * 1.85 + i / smokeCount) % 1;
        var px = srcX + Math.sin(t * 4.5 + i * 2.1) * (5 + phase * 12) - (bike.vx || 0) * phase * 0.035;
        var py = srcY - 8 - phase * (bike.exploded ? 46 : 36);
        var rad = 4.5 + phase * (bike.exploded ? 12 : 9);
        ctx.globalAlpha = (1 - phase) * (bike.exploded ? 0.62 : 0.48);
        ctx.fillStyle = i % 2 === 0 ? PALETTE.smokeDark : PALETTE.smokeMid;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 耐久 < 25（且未爆炸）：引擎盖窜出红黄火苗
    if (hp < 25 && !bike.exploded) {
      ctx.save();
      for (var f = 0; f < 3; f++) {
        var fp = (t * 6.4 + f * 0.33) % 1;
        var fx = srcX + (f - 1) * 7 + Math.sin(t * 22 + f) * 2.5;
        var fy = srcY - 5 - fp * 14;
        var fr = (1 - fp * 0.6) * 7.5;

        ctx.fillStyle = PALETTE.redBright;
        ctx.beginPath();
        ctx.moveTo(fx - fr, fy + 4);
        ctx.quadraticCurveTo(fx - fr * 0.5, fy - fr * 1.4, fx, fy - fr * 1.9);
        ctx.quadraticCurveTo(fx + fr * 0.6, fy - fr * 1.3, fx + fr, fy + 4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.yellowBright;
        ctx.beginPath();
        ctx.arc(fx, fy, fr * 0.48, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // 爆炸后的残骸零星火星
    if (bike.exploded) {
      ctx.save();
      for (var e = 0; e < 4; e++) {
        var ep = (t * 3.1 + e * 0.25) % 1;
        var ex = srcX + Math.sin(e * 4.3 + t * 5) * 18;
        var ey = srcY - 4 - ep * 28;
        ctx.globalAlpha = 1 - ep;
        ctx.fillStyle = e % 2 === 0 ? PALETTE.redBright : PALETTE.yellowBright;
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
      ctx.restore();
    }
  }

  function drawExplodedBikeWreck(ctx, bike, rearW, frontW) {
    ctx.save();
    ctx.translate(bike.x || 0, bike.y || 0);
    ctx.rotate(bike.angle || 0);

    // 焦黑扭曲前后轮（带歪斜与爆胎扁塌感）
    ctx.save();
    ctx.translate(rearW.x + 2, rearW.y - 2);
    ctx.scale(1.04, 0.9);
    drawOffroadWheel(ctx, 0, 0, rearW.r * 0.95, bike.wheelAngleR || 0, true);
    ctx.restore();

    ctx.save();
    ctx.translate(frontW.x - 3, frontW.y - 1);
    ctx.scale(0.95, 1.03);
    drawOffroadWheel(ctx, 0, 0, frontW.r * 0.92, bike.wheelAngleF || 0, true);
    ctx.restore();

    // 扭曲的焦黑车架与排气管
    ctx.strokeStyle = '#181a1f';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(rearW.x + 2, rearW.y - 2);
    ctx.lineTo(-10, 4);
    ctx.lineTo(14, -10);
    ctx.lineTo(frontW.x - 3, frontW.y - 1);
    ctx.moveTo(-26, -12);
    ctx.lineTo(-8, -6);
    ctx.lineTo(17, -19);
    ctx.stroke();

    // 焦黑炸裂油箱残片（仅留一抹烧焦暗黄边）
    ctx.fillStyle = '#1e2025';
    ctx.strokeStyle = PALETTE.inkDeep;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(4, -17);
    ctx.lineTo(16, -14);
    ctx.lineTo(10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 炸裂红热余烬裂纹
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(6, -13);
    ctx.lineTo(9, -8);
    ctx.stroke();

    // 歪折的车把
    ctx.strokeStyle = '#2d3138';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(15, -18);
    ctx.lineTo(24, -22);
    ctx.lineTo(20, -15);
    ctx.stroke();

    ctx.restore();
    drawBikeDamageFX(ctx, bike, 0, bike.maxHp || 100);
  }

  function drawMotorcycle(ctx, bike) {
    if (!ctx || !bike) return;

    var rearW = getWheelLocalPos(bike, false);
    var frontW = getWheelLocalPos(bike, true);
    var maxHp = typeof bike.maxHp === 'number' ? bike.maxHp : 100;
    var hp = typeof bike.hp === 'number' ? bike.hp : maxHp;
    var t = getNowSec();

    if (bike.exploded) {
      drawExplodedBikeWreck(ctx, bike, rearW, frontW);
      return;
    }

    ctx.save();
    ctx.translate(bike.x || 0, bike.y || 0);
    ctx.rotate(bike.angle || 0);

    // 1. 传动链条与后轮摇臂（位于后轮轴与引擎间）
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rearW.x, rearW.y - 4);
    ctx.lineTo(-10, 6);
    ctx.moveTo(rearW.x, rearW.y + 4);
    ctx.lineTo(-10, 12);
    ctx.stroke();

    // 后轮避震螺旋弹簧（随 compR 压缩形变）
    drawCoilSpring(ctx, -16, -5, rearW.x + 14, rearW.y - 7, 5, 3.6, PALETTE.red);

    // 2. 前后粗纹越野轮
    drawOffroadWheel(ctx, rearW.x, rearW.y, rearW.r, bike.wheelAngleR || 0, false);
    drawOffroadWheel(ctx, frontW.x, frontW.y, frontW.r, bike.wheelAngleF || 0, false);

    // 3. 后摇臂主钢梁
    ctx.strokeStyle = PALETTE.steelMid;
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(rearW.x, rearW.y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4. 上翘排气管与消音器
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 5);
    ctx.quadraticCurveTo(-4, 10, -18, -3);
    ctx.lineTo(-34, -10);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 消音筒尾段（炭黑金属）
    ctx.save();
    ctx.translate(-30, -8.5);
    ctx.rotate(0.36);
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-10, -3.6, 17, 7.2);
    ctx.strokeRect(-10, -3.6, 17, 7.2);
    // 排气口小火舌/白烟（油门全开时闪烁）
    if (bike.throttleActive) {
      var puff = 4 + Math.sin(t * 44) * 2.5;
      ctx.fillStyle = PALETTE.yellowBright;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-10 - puff - 3, 0);
      ctx.lineTo(-10, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 5. 发动机缸体与散热片
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.lineTo(10, -5);
    ctx.lineTo(13, 12);
    ctx.lineTo(-10, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 银灰发动机散热鳍片
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var fin = -2; fin <= 6; fin += 2.6) {
      ctx.moveTo(-7, fin);
      ctx.lineTo(7, fin - 0.8);
    }
    ctx.stroke();

    // 曲轴箱圆盖
    ctx.beginPath();
    ctx.arc(-2, 8.5, 5.2, 0, TWO_PI);
    ctx.fillStyle = PALETTE.steelMid;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 6. 钢管桁架主车架
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(14, -16);
    ctx.lineTo(11, 10);
    ctx.lineTo(-11, 8);
    ctx.moveTo(-29, -12);
    ctx.lineTo(-11, 8);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(14, -16);
    ctx.stroke();

    // 7. 前倾倒置液压减震前叉（真实随 compF 压缩伸缩）
    var forkTopX = 18;
    var forkTopY = -20;
    var fdx = frontW.x - forkTopX;
    var fdy = frontW.y - forkTopY;
    var midX = forkTopX + fdx * 0.56;
    var midY = forkTopY + fdy * 0.56;

    // 下段镀铬液压内管（直达前轮轴）
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(forkTopX, forkTopY);
    ctx.lineTo(frontW.x, frontW.y);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.chrome;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(frontW.x, frontW.y);
    ctx.stroke();

    // 上段金色阳极氧化减震外筒
    ctx.strokeStyle = PALETTE.yellowDark;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(forkTopX, forkTopY);
    ctx.lineTo(midX, midY);
    ctx.stroke();

    // 8. 高位前后越野挡泥板
    // 后挡泥板（亮黄）
    ctx.fillStyle = PALETTE.yellow;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, -9);
    ctx.quadraticCurveTo(-33, -15, -44, -12);
    ctx.lineTo(-41, -7);
    ctx.quadraticCurveTo(-31, -9, -19, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 前挡泥板（随前叉高位挑起）
    ctx.fillStyle = PALETTE.yellow;
    ctx.beginPath();
    ctx.moveTo(18, -11);
    ctx.quadraticCurveTo(32, -16, 45, -9);
    ctx.lineTo(42, -5);
    ctx.quadraticCurveTo(31, -10, 19, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 9. 亮黄/黑双色越野油箱与侧护板
    ctx.fillStyle = PALETTE.yellow;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.quadraticCurveTo(4, -20, 18, -17);
    ctx.lineTo(22, -7);
    ctx.lineTo(7, -1);
    ctx.lineTo(-5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 油箱顶部高光条
    ctx.fillStyle = PALETTE.yellowBright;
    ctx.beginPath();
    ctx.moveTo(1, -14);
    ctx.quadraticCurveTo(8, -18, 16, -15.5);
    ctx.lineTo(15, -13);
    ctx.quadraticCurveTo(8, -15, 2, -12);
    ctx.closePath();
    ctx.fill();

    // 油箱侧面工业黑条纹 + 警示红标
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(17, -11.5);
    ctx.lineTo(18.5, -8.5);
    ctx.lineTo(3.5, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(10.5, -11, 4.2, 2.8);

    // 10. 越野防滑座垫（炭黑）
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-25, -11.5);
    ctx.quadraticCurveTo(-13, -7.5, -2, -9.5);
    ctx.lineTo(-1, -4.8);
    ctx.quadraticCurveTo(-13, -3.5, -25, -7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 11. 车头灯罩与前大灯
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(17, -21);
    ctx.lineTo(25, -19);
    ctx.lineTo(27, -11);
    ctx.lineTo(19, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 大灯灯珠
    ctx.fillStyle = PALETTE.yellowBright;
    ctx.fillRect(24.5, -17.5, 3, 5);

    // 12. 越野车把与橡皮手把套（精确对齐 GRIP_R）
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(17, -20);
    ctx.lineTo(20.5, -26.5);
    ctx.lineTo(BIKE_GEO.GRIP_R.x, BIKE_GEO.GRIP_R.y);
    ctx.stroke();

    // 手把套圆头
    ctx.beginPath();
    ctx.arc(BIKE_GEO.GRIP_R.x, BIKE_GEO.GRIP_R.y, 3.0, 0, TWO_PI);
    ctx.fillStyle = PALETTE.ink;
    ctx.fill();

    // 13. 锯齿金属脚踏（精确对齐 FOOTPEG_R）
    ctx.fillStyle = PALETTE.steelLight;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.fillRect(BIKE_GEO.FOOTPEG_R.x - 4.5, BIKE_GEO.FOOTPEG_R.y - 1.5, 9, 3.6);
    ctx.strokeRect(BIKE_GEO.FOOTPEG_R.x - 4.5, BIKE_GEO.FOOTPEG_R.y - 1.5, 9, 3.6);

    // 14. 车体损伤裂痕（hp < 55 显示）
    if (hp < 55) {
      ctx.strokeStyle = hp < 25 ? PALETTE.redBright : PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(4, -15);
      ctx.lineTo(8, -10);
      ctx.lineTo(12, -12);
      ctx.lineTo(15, -7);
      ctx.stroke();
    }

    ctx.restore();

    // 世界空间烟雾/火焰粒子（永远竖直向上飘）
    if (hp < 55) {
      drawBikeDamageFX(ctx, bike, hp, maxHp);
    }
  }

  // =========================================================
  // 2. 精致火柴人骑行姿态：drawSeatedRider(ctx, bike, chargeRatio, overload)
  //    双层轮廓描边（+3px 纯白底边 + 炭黑骨架线）+ 亮红黄运动鞋 + 高对比关节圆点
  // =========================================================
  function drawOutlinedSegment(ctx, ax, ay, bx, by, lineWidth, strokeColor) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = lineWidth + 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  function drawOutlinedTwoBoneLimb(ctx, a, mid, b, lineWidth, strokeColor) {
    var ux = a.x - mid.x;
    var uy = a.y - mid.y;
    var vx = b.x - mid.x;
    var vy = b.y - mid.y;
    var uLen = Math.sqrt(ux * ux + uy * uy) || 1;
    var vLen = Math.sqrt(vx * vx + vy * vy) || 1;
    var cosBend = (ux * vx + uy * vy) / (uLen * vLen);

    // 肢段极度折叠重合（夹角过小）时分两段描白边，防止大腿小腿糊成一团
    if (cosBend > 0.72) {
      drawOutlinedSegment(ctx, a.x, a.y, mid.x, mid.y, lineWidth, strokeColor);
      drawOutlinedSegment(ctx, mid.x, mid.y, b.x, b.y, lineWidth, strokeColor);
      return;
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = lineWidth + 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(mid.x, mid.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(mid.x, mid.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawOutlinedQuad(ctx, x1, y1, cx, cy, x2, y2, lineWidth, strokeColor) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = lineWidth + 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  }

  function drawJointDot(ctx, x, y, radius, fillColor, strokeColor) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TWO_PI);
    ctx.fillStyle = fillColor || PALETTE.white;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = strokeColor || PALETTE.ink;
    ctx.stroke();
  }

  function drawHandCap(ctx, x, y, radius, fillColor) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 1.3, 0, TWO_PI);
    ctx.fillStyle = PALETTE.white;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TWO_PI);
    ctx.fillStyle = fillColor || PALETTE.ink;
    ctx.fill();
  }

  function drawBareFoot(ctx, ankleX, ankleY, kneeX, kneeY, colorBody) {
    var dx = ankleX - kneeX;
    var dy = ankleY - kneeY;
    var footAngle = Math.atan2(dy, dx) - Math.PI * 0.44;
    ctx.save();
    ctx.translate(ankleX, ankleY);
    ctx.rotate(footAngle);

    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(-1.5, 0);
    ctx.lineTo(5.2, 0.2);
    ctx.stroke();

    ctx.strokeStyle = colorBody || PALETTE.ink;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-1.5, 0);
    ctx.lineTo(5.2, 0.2);
    ctx.stroke();
    ctx.restore();
  }

  function drawStickSneaker(ctx, ankleX, ankleY, kneeX, kneeY, colorBody, soleColor, accentColor) {
    var dx = ankleX - kneeX;
    var dy = ankleY - kneeY;
    var shinAngle = Math.atan2(dy, dx);
    // 脚尖沿小腿垂直向前伸出
    var footAngle = shinAngle - Math.PI * 0.44;
    var bodyFill = colorBody || PALETTE.redBright;
    var stripeFill = accentColor || PALETTE.yellowBright;
    var soleFill = soleColor || PALETTE.white;

    ctx.save();
    ctx.translate(ankleX, ankleY);
    ctx.rotate(footAngle);

    // 1. 纯白外分离描边（防鞋与腿/背景糊在一起）
    ctx.beginPath();
    ctx.moveTo(-4.0, -3.0);
    ctx.lineTo(7.8, -2.6);
    ctx.quadraticCurveTo(11.4, -1.2, 10.8, 2.5);
    ctx.lineTo(-4.0, 2.9);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 3.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 2. 醒明亮红/明黄运动鞋鞋身
    ctx.fillStyle = bodyFill;
    ctx.fill();

    // 3. 侧面明黄/亮红速度条纹与白鞋头
    ctx.fillStyle = stripeFill;
    ctx.beginPath();
    ctx.moveTo(-1.2, 1.1);
    ctx.lineTo(2.4, -1.7);
    ctx.lineTo(4.7, -1.6);
    ctx.lineTo(1.2, 1.1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = soleFill;
    ctx.beginPath();
    ctx.arc(8.5, 0.7, 2.1, -Math.PI * 0.52, Math.PI * 0.52);
    ctx.fill();

    // 4. 亮白橡胶鞋底 + 炭黑轮廓描边
    ctx.fillStyle = soleFill;
    ctx.fillRect(-3.6, 1.3, 13.8, 1.8);

    ctx.beginPath();
    ctx.moveTo(-4.0, -3.0);
    ctx.lineTo(7.8, -2.6);
    ctx.quadraticCurveTo(11.4, -1.2, 10.8, 2.5);
    ctx.lineTo(-4.0, 2.9);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawStickFace(ctx, mode, t) {
    // 坐标系：原点在头中心，+x 朝向右方（前进方向），+y 朝下
    ctx.strokeStyle = PALETTE.ink;
    ctx.fillStyle = PALETTE.ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (mode === 'charred') {
      // 爆炸黑煤球头：惨白圆大眼 + 锯齿惨叫嘴
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.arc(3.5, -1.8, 3.0, 0, TWO_PI);
      ctx.arc(7.6, -1.5, 2.4, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(4.2, -1.7, 1.15, 0, TWO_PI);
      ctx.arc(8.0, -1.5, 0.95, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = PALETTE.white;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(1.2, 3.8);
      ctx.lineTo(3.2, 2.3);
      ctx.lineTo(5.2, 4.3);
      ctx.lineTo(7.4, 2.5);
      ctx.stroke();
      return;
    }

    if (mode === 'dizzy') {
      // 眩晕蚊香眼 + 吐舌头歪嘴
      ctx.lineWidth = 1.45;
      var spin = t * 7;
      var eyeCenters = [{ x: 2.2, y: -1.8 }, { x: 6.8, y: -1.6 }];
      for (var e = 0; e < eyeCenters.length; e++) {
        var ec = eyeCenters[e];
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 3.2; a += 0.45) {
          var rr = a * 0.26;
          var sx = ec.x + Math.cos(a + spin) * rr;
          var sy = ec.y + Math.sin(a + spin) * rr;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      // 歪嘴与红舌头
      ctx.beginPath();
      ctx.moveTo(1.4, 3.2);
      ctx.quadraticCurveTo(4.5, 2.0, 7.6, 3.4);
      ctx.stroke();
      ctx.fillStyle = PALETTE.redBright;
      ctx.beginPath();
      ctx.arc(5.4, 4.3, 2.0, 0, Math.PI);
      ctx.fill();
      return;
    }

    if (mode === 'grit') {
      // 咬牙龇牙 + 紧闭 > < 眼
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0.8, -3.2);
      ctx.lineTo(3.5, -1.7);
      ctx.lineTo(0.8, -0.2);
      ctx.moveTo(8.0, -3.0);
      ctx.lineTo(5.3, -1.6);
      ctx.lineTo(8.0, -0.1);
      ctx.stroke();

      // 咬牙白齿格
      ctx.fillStyle = PALETTE.white;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.35;
      ctx.fillRect(1.5, 1.8, 6.2, 3.4);
      ctx.strokeRect(1.5, 1.8, 6.2, 3.4);
      ctx.beginPath();
      ctx.moveTo(3.6, 1.8);
      ctx.lineTo(3.6, 5.2);
      ctx.moveTo(5.6, 1.8);
      ctx.lineTo(5.6, 5.2);
      ctx.moveTo(1.5, 3.5);
      ctx.lineTo(7.7, 3.5);
      ctx.stroke();
      return;
    }

    if (mode === 'panic') {
      // 惊恐张大嘴 + 大小惊恐眼
      ctx.fillStyle = PALETTE.white;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(2.6, -2.0, 2.6, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(7.1, -2.0, 2.0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(3.0, -1.8, 1.0, 0, TWO_PI);
      ctx.arc(7.3, -1.8, 0.9, 0, TWO_PI);
      ctx.fill();

      // 大张嘴惊叫
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.ellipse(4.8, 3.4, 2.8, 3.2, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = PALETTE.redBright;
      ctx.beginPath();
      ctx.arc(4.8, 5.2, 1.4, Math.PI, TWO_PI);
      ctx.fill();
      return;
    }

    if (mode === 'charge') {
      // 蓄力专注：压低浓眉 + 咬牙蓄劲
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(1.2, -4.0);
      ctx.lineTo(5.0, -2.6);
      ctx.moveTo(5.4, -2.6);
      ctx.lineTo(8.5, -3.8);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(3.4, -1.2, 1.35, 0, TWO_PI);
      ctx.arc(7.2, -1.2, 1.25, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = PALETTE.white;
      ctx.lineWidth = 1.3;
      ctx.fillRect(2.2, 2.2, 5.2, 2.4);
      ctx.strokeRect(2.2, 2.2, 5.2, 2.4);
      return;
    }

    // 默认骑行专注/兴奋表情
    ctx.beginPath();
    ctx.arc(3.5, -1.8, 1.4, 0, TWO_PI);
    ctx.arc(7.3, -1.7, 1.3, 0, TWO_PI);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (mode === 'throttle') {
      ctx.moveTo(2.4, 2.2);
      ctx.quadraticCurveTo(5.4, 4.4, 8.0, 1.8);
    } else {
      ctx.moveTo(2.8, 2.8);
      ctx.lineTo(7.4, 2.4);
    }
    ctx.stroke();
  }

  function drawSeatedRider(ctx, bike, chargeRatio, overload) {
    if (!ctx || !bike) return;

    var c = clamp(Number(chargeRatio) || 0, 0, 1);
    var ovFlag = (overload && typeof overload === 'object') ? Boolean(overload.overload) : Boolean(overload);
    var isOverload = ovFlag || bike.chargeZone === 'overload_warn' || bike.chargeZone === 'overload_eject';
    var isPerfect = !isOverload && (bike.chargeZone === 'perfect' || c >= 0.6);
    var t = getNowSec();

    var j = computeSeatedJointsLocal(bike, c, isOverload, true);

    ctx.save();
    ctx.translate(bike.x || 0, bike.y || 0);
    ctx.rotate(bike.angle || 0);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 远侧腿（双层白底+炭黑 + 关节圆点 + 醒目亮红黄运动鞋）
    drawOutlinedTwoBoneLimb(ctx, j.hip, j.kneeL, j.footL, 4.6, PALETTE.inkSoft);
    drawJointDot(ctx, j.kneeL.x, j.kneeL.y, 1.9, PALETTE.white, PALETTE.ink);
    drawStickSneaker(ctx, j.footL.x, j.footL.y, j.kneeL.x, j.kneeL.y, PALETTE.red, '#f2f4f7', PALETTE.yellow);

    // 2. 远侧手臂（紧握远侧把套）
    var shoulderL = { x: j.neck.x + 1, y: j.neck.y + 1.5 };
    drawOutlinedTwoBoneLimb(ctx, shoulderL, j.elbowL, j.handL, 4.2, PALETTE.inkSoft);
    drawJointDot(ctx, j.elbowL.x, j.elbowL.y, 1.8, PALETTE.white, PALETTE.ink);
    drawHandCap(ctx, j.handL.x, j.handL.y, 2.5, PALETTE.inkSoft);

    // 3. 蓄力气场速度弧（黄金区亮黄 / 过载警示红）
    if (c > 0.08) {
      ctx.save();
      ctx.strokeStyle = isOverload ? PALETTE.redBright : (isPerfect ? PALETTE.yellowBright : PALETTE.yellow);
      ctx.lineWidth = isOverload ? 2.4 : 1.9;
      ctx.globalAlpha = 0.55 + Math.sin(t * (isOverload ? 36 : 16)) * 0.25;
      ctx.beginPath();
      ctx.arc(j.hip.x + 6, j.hip.y - 12, 18 + c * 6, -Math.PI * 0.85, -Math.PI * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 脊背躯干（带自然弯弓弧度：+3px 纯白底边防与车架/四肢糊成一团）
    var backCtrlX = (j.hip.x + j.neck.x) * 0.5 - (3.2 + 5.8 * c);
    var backCtrlY = (j.hip.y + j.neck.y) * 0.5 - (1.8 + 4.5 * c);
    drawOutlinedQuad(ctx, j.hip.x, j.hip.y, backCtrlX, backCtrlY, j.neck.x, j.neck.y, 6.2, PALETTE.ink);
    // 骨盆高对比明黄关节圆点
    drawJointDot(ctx, j.hip.x, j.hip.y, 3.2, PALETTE.yellowBright, PALETTE.ink);

    // 5. 近侧腿（+3px 纯白底边 + 纯黑粗线 + 关节圆点 + 亮红明黄运动鞋）
    drawOutlinedTwoBoneLimb(ctx, j.hip, j.kneeR, j.footR, 5.0, PALETTE.ink);
    drawJointDot(ctx, j.kneeR.x, j.kneeR.y, 2.1, PALETTE.white, PALETTE.ink);
    drawStickSneaker(ctx, j.footR.x, j.footR.y, j.kneeR.x, j.kneeR.y, PALETTE.redBright, PALETTE.white, PALETTE.yellowBright);

    // 6. 近侧手臂（在大白头之前绘制，确保头部永远位于最顶层）
    var shoulderR = { x: j.neck.x - 1, y: j.neck.y + 2.5 };
    drawOutlinedTwoBoneLimb(ctx, shoulderR, j.elbowR, j.handR, 4.6, PALETTE.ink);
    drawJointDot(ctx, j.elbowR.x, j.elbowR.y, 2.0, PALETTE.white, PALETTE.ink);
    drawHandCap(ctx, j.handR.x, j.handR.y, 2.8, PALETTE.ink);

    // 7. 经典大白头（永远最后绘制在最顶层，不被任何肢体遮住）
    var headAngle = Math.atan2(j.head.y - j.neck.y, j.head.x - j.neck.x) + Math.PI * 0.5;
    headAngle = clamp(headAngle, -0.45, 0.72);
    ctx.save();
    ctx.translate(j.head.x, j.head.y);
    ctx.rotate(headAngle);

    // 外层纯白隔离圈
    ctx.beginPath();
    ctx.arc(0, 0, RIDER_LIMBS.HEAD_R + 2.0, 0, TWO_PI);
    ctx.fillStyle = PALETTE.white;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, RIDER_LIMBS.HEAD_R, 0, TWO_PI);
    ctx.fillStyle = PALETTE.white;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = isOverload ? PALETTE.redBright : PALETTE.ink;
    ctx.stroke();

    var faceMode = isOverload ? 'panic' : (c > 0.08 ? 'charge' : (bike.throttleActive ? 'throttle' : 'normal'));
    drawStickFace(ctx, faceMode, t);
    ctx.restore();

    // 8. 过载状态：头顶高频冒汗 + 醒目红色感叹号警告
    if (isOverload) {
      var blink = Math.floor(t * 16) % 2 === 0;
      // 飞溅汗珠
      ctx.fillStyle = PALETTE.white;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.3;
      var sweatP = (t * 5.2) % 1;
      for (var sw = -1; sw <= 1; sw += 2) {
        var sx = j.head.x + sw * (11 + sweatP * 8);
        var sy = j.head.y - 6 - sweatP * 6 + sweatP * sweatP * 10;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.2, 3.2, sw * 0.5, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }

      // 头顶警示红叹号
      var wx = j.head.x + 2;
      var wy = j.head.y - 25 - (blink ? 2 : 0);
      ctx.fillStyle = blink ? PALETTE.redBright : PALETTE.yellowBright;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx, wy - 10);
      ctx.lineTo(wx + 9.5, wy + 7);
      ctx.lineTo(wx - 9.5, wy + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = blink ? PALETTE.white : PALETTE.ink;
      ctx.fillRect(wx - 1.3, wy - 4.5, 2.6, 6.2);
      ctx.fillRect(wx - 1.3, wy + 3.0, 2.6, 2.4);
    }

    ctx.restore();
  }

  // =========================================================
  // 3. 火柴人布娃娃绘制（含表情、X光骨骼闪影、飞鞋）：drawRagdoll
  // =========================================================
  function extractRagdollNodes(ragdoll) {
    if (!ragdoll) return null;
    if (ragdoll.nodes && ragdoll.nodes.head) return ragdoll.nodes;
    if (ragdoll.head && ragdoll.hip) return ragdoll;
    if (Array.isArray(ragdoll.nodeList)) {
      var map = {};
      for (var i = 0; i < ragdoll.nodeList.length; i++) {
        var n = ragdoll.nodeList[i];
        if (n && n.name) map[n.name] = n;
      }
      return map.head ? map : null;
    }
    return null;
  }

  function drawFlyingShoe(ctx, shoe) {
    if (!ctx || !shoe) return;
    var bodyColor = (shoe.color && shoe.color !== PALETTE.ink && shoe.color !== '#111317')
      ? shoe.color
      : PALETTE.redBright;
    var soleColor = shoe.soleColor || PALETTE.white;

    ctx.save();
    ctx.translate(shoe.x || 0, shoe.y || 0);
    ctx.rotate(shoe.angle || 0);

    // 外层纯白分离描边
    ctx.beginPath();
    ctx.moveTo(-6, -3.5);
    ctx.lineTo(2, -3.5);
    ctx.lineTo(7, -1);
    ctx.quadraticCurveTo(9.8, 0.5, 9.2, 3.2);
    ctx.lineTo(-6, 3.2);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 3.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 翻滚亮红运动鞋本体 + 明黄条纹
    ctx.fillStyle = bodyColor;
    ctx.fill();

    ctx.fillStyle = PALETTE.yellowBright;
    ctx.beginPath();
    ctx.moveTo(-1.5, 1.4);
    ctx.lineTo(1.8, -2.1);
    ctx.lineTo(4.0, -1.8);
    ctx.lineTo(0.8, 1.4);
    ctx.closePath();
    ctx.fill();

    // 白鞋底 + 白鞋头
    ctx.fillStyle = soleColor;
    ctx.fillRect(-5.8, 1.8, 14.8, 2.0);
    ctx.beginPath();
    ctx.arc(7.3, 1.0, 2.0, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();

    // 炭黑外轮廓
    ctx.beginPath();
    ctx.moveTo(-6, -3.5);
    ctx.lineTo(2, -3.5);
    ctx.lineTo(7, -1);
    ctx.quadraticCurveTo(9.8, 0.5, 9.2, 3.2);
    ctx.lineTo(-6, 3.2);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 飘扬白鞋带
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(1, -3);
    ctx.quadraticCurveTo(-3, -7.2, -8.5, -5.2);
    ctx.stroke();

    ctx.restore();
  }

  function drawXrayBoneSegment(ctx, ax, ay, bx, by, thickness) {
    var dx = bx - ax;
    var dy = by - ay;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return;

    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // 关节两端骨节球
    var knobR = thickness * 0.72;
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(ax, ay, knobR, 0, TWO_PI);
    ctx.arc(bx, by, knobR, 0, TWO_PI);
    ctx.fill();
  }

  function drawXrayOverlay(ctx, n, intensity) {
    var alpha = clamp(intensity, 0, 1);
    ctx.save();

    // 漫画高反差暗底剪影（纯硬边粗描边叠加）
    ctx.globalAlpha = 0.88 * alpha;
    ctx.strokeStyle = PALETTE.inkDeep;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var links = [
      ['neck', 'hip', 14],
      ['neck', 'elbowL', 9], ['elbowL', 'handL', 8],
      ['neck', 'elbowR', 9], ['elbowR', 'handR', 8],
      ['hip', 'kneeL', 10], ['kneeL', 'footL', 9],
      ['hip', 'kneeR', 10], ['kneeR', 'footR', 9]
    ];
    for (var i = 0; i < links.length; i++) {
      var a = n[links[i][0]];
      var b = n[links[i][1]];
      if (!a || !b) continue;
      ctx.lineWidth = links[i][2];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 黑色头颅底盘
    var headR = (n.head.r || 9.5) + 3;
    ctx.fillStyle = PALETTE.inkDeep;
    ctx.beginPath();
    ctx.arc(n.head.x, n.head.y, headR, 0, TWO_PI);
    ctx.fill();

    // 闪白骨骼线条
    ctx.globalAlpha = Math.min(1, alpha * 1.15);
    drawXrayBoneSegment(ctx, n.neck.x, n.neck.y, n.elbowL.x, n.elbowL.y, 2.8);
    drawXrayBoneSegment(ctx, n.elbowL.x, n.elbowL.y, n.handL.x, n.handL.y, 2.4);
    drawXrayBoneSegment(ctx, n.neck.x, n.neck.y, n.elbowR.x, n.elbowR.y, 2.8);
    drawXrayBoneSegment(ctx, n.elbowR.x, n.elbowR.y, n.handR.x, n.handR.y, 2.4);
    drawXrayBoneSegment(ctx, n.hip.x, n.hip.y, n.kneeL.x, n.kneeL.y, 3.2);
    drawXrayBoneSegment(ctx, n.kneeL.x, n.kneeL.y, n.footL.x, n.footL.y, 2.6);
    drawXrayBoneSegment(ctx, n.hip.x, n.hip.y, n.kneeR.x, n.kneeR.y, 3.2);
    drawXrayBoneSegment(ctx, n.kneeR.x, n.kneeR.y, n.footR.x, n.footR.y, 2.6);

    // 脊柱节段 + 肋骨弧线
    var sdx = n.hip.x - n.neck.x;
    var sdy = n.hip.y - n.neck.y;
    var slen = Math.sqrt(sdx * sdx + sdy * sdy) || 1;
    var nx = -sdy / slen;
    var ny = sdx / slen;
    ctx.strokeStyle = PALETTE.white;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(n.neck.x, n.neck.y);
    ctx.lineTo(n.hip.x, n.hip.y);
    ctx.stroke();

    ctx.lineWidth = 1.9;
    for (var r = 1; r <= 4; r++) {
      var rt = r * 0.17;
      var rx = n.neck.x + sdx * rt;
      var ry = n.neck.y + sdy * rt;
      var rw = r === 4 ? 4.5 : 6.2;
      ctx.beginPath();
      ctx.moveTo(rx - nx * rw, ry - ny * rw);
      ctx.lineTo(rx + nx * rw, ry + ny * rw);
      ctx.stroke();
    }

    // 漫画骷髅头
    var hAng = Math.atan2(n.head.y - n.neck.y, n.head.x - n.neck.x) + Math.PI * 0.5;
    ctx.save();
    ctx.translate(n.head.x, n.head.y);
    ctx.rotate(hAng);
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(0, -0.8, 7.6, 0, TWO_PI);
    ctx.fill();
    ctx.fillRect(-3.8, 4.0, 7.6, 4.2);

    ctx.fillStyle = PALETTE.inkDeep;
    ctx.beginPath();
    ctx.arc(-2.6, -1.2, 2.0, 0, TWO_PI);
    ctx.arc(2.6, -1.2, 2.0, 0, TWO_PI);
    ctx.fill();
    // 牙缝
    ctx.strokeStyle = PALETTE.inkDeep;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1.5, 4.5);
    ctx.lineTo(-1.5, 8.2);
    ctx.moveTo(1.5, 4.5);
    ctx.lineTo(1.5, 8.2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function resolveRagdollFaceMode(ragdoll, opts) {
    var o = opts || {};
    var explicit = o.expression || o.faceMode;
    if (explicit === 'charred' || o.charred || o.burned || o.exploded || (ragdoll && (ragdoll.charred || ragdoll.burned))) {
      return 'charred';
    }
    if (explicit === 'dizzy' || explicit === 'panic' || explicit === 'grit') {
      return explicit;
    }
    var pain = typeof o.pain === 'number'
      ? o.pain
      : (typeof o.painLevel === 'number' ? o.painLevel : (ragdoll && typeof ragdoll.pain === 'number' ? ragdoll.pain : 0));
    // 支持 0~1 或 0~100 两种痛苦度量纲
    var normPain = pain > 1.5 ? pain / 100 : pain;

    if (o.dizzy || normPain >= 0.72) return 'dizzy';
    if (explicit === 'pain' || o.tucking || (ragdoll && ragdoll.tucking) || normPain >= 0.35) return 'grit';
    return 'panic';
  }

  function drawRagdoll(ctx, ragdoll, opts) {
    if (!ctx || !ragdoll) return;
    var n = extractRagdollNodes(ragdoll);
    if (!n || !n.head || !n.neck || !n.hip) return;

    var o = opts || {};
    var t = getNowSec(o.time);
    var xrayFlash = typeof o.xrayFlash === 'number'
      ? o.xrayFlash
      : (typeof ragdoll.xrayFlash === 'number' ? ragdoll.xrayFlash : 0);
    var isTucking = Boolean(o.tucking || ragdoll.tucking);
    var faceMode = resolveRagdollFaceMode(ragdoll, o);
    var isCharred = faceMode === 'charred';
    var shoeLost = o.shoeLost !== undefined ? o.shoeLost : ragdoll.shoeLost;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 抱团翻滚动态线（在身体底层）
    if (isTucking && n.hip) {
      ctx.save();
      ctx.strokeStyle = PALETTE.yellow;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.7;
      var spinA = t * 14;
      ctx.beginPath();
      ctx.arc(n.hip.x, n.hip.y, 26, spinA, spinA + 1.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(n.hip.x, n.hip.y, 26, spinA + Math.PI, spinA + Math.PI + 1.35);
      ctx.stroke();
      ctx.restore();
    }

    // 1. 远侧四肢（每段先画 +3px 纯白底边再画深炭黑，扭成麻花也有清晰白缝分界）
    var farStroke = isCharred ? '#16181c' : PALETTE.inkSoft;
    if (n.kneeL && n.footL) {
      drawOutlinedTwoBoneLimb(ctx, n.hip, n.kneeL, n.footL, 4.8, farStroke);
      drawJointDot(ctx, n.kneeL.x, n.kneeL.y, 2.0, PALETTE.white, PALETTE.ink);
      if (shoeLost !== 'L' && shoeLost !== 'both') {
        drawStickSneaker(ctx, n.footL.x, n.footL.y, n.kneeL.x, n.kneeL.y, PALETTE.red, '#f2f4f7', PALETTE.yellow);
      } else {
        drawBareFoot(ctx, n.footL.x, n.footL.y, n.kneeL.x, n.kneeL.y, farStroke);
      }
    }
    if (n.elbowL && n.handL) {
      drawOutlinedTwoBoneLimb(ctx, n.neck, n.elbowL, n.handL, 4.3, farStroke);
      drawJointDot(ctx, n.elbowL.x, n.elbowL.y, 1.9, PALETTE.white, PALETTE.ink);
      drawHandCap(ctx, n.handL.x, n.handL.y, 2.5, farStroke);
    }

    // 2. 躯干脊柱（+3px 纯白底边 + 粗炭黑线 + 骨盆明黄高对比圆点）
    drawOutlinedSegment(ctx, n.hip.x, n.hip.y, n.neck.x, n.neck.y, 6.2, PALETTE.ink);
    drawJointDot(ctx, n.hip.x, n.hip.y, 3.4, PALETTE.yellowBright, PALETTE.ink);
    drawJointDot(ctx, n.neck.x, n.neck.y, 2.0, PALETTE.white, PALETTE.ink);

    // 3. 近侧四肢（+3px 纯白底边 + 纯黑骨架 + 关节圆点 + 亮红明黄运动鞋）
    if (n.kneeR && n.footR) {
      drawOutlinedTwoBoneLimb(ctx, n.hip, n.kneeR, n.footR, 5.1, PALETTE.ink);
      drawJointDot(ctx, n.kneeR.x, n.kneeR.y, 2.2, PALETTE.white, PALETTE.ink);
      // shoeLost === true 默认飞掉右脚运动鞋，露出光脚喜剧感
      if (!shoeLost || shoeLost === 'L') {
        drawStickSneaker(ctx, n.footR.x, n.footR.y, n.kneeR.x, n.kneeR.y, PALETTE.redBright, PALETTE.white, PALETTE.yellowBright);
      } else {
        drawBareFoot(ctx, n.footR.x, n.footR.y, n.kneeR.x, n.kneeR.y, PALETTE.ink);
      }
    }
    if (n.elbowR && n.handR) {
      drawOutlinedTwoBoneLimb(ctx, n.neck, n.elbowR, n.handR, 4.6, PALETTE.ink);
      drawJointDot(ctx, n.elbowR.x, n.elbowR.y, 2.0, PALETTE.white, PALETTE.ink);
      drawHandCap(ctx, n.handR.x, n.handR.y, 2.7, PALETTE.ink);
    }

    // 4. 经典大白头（永远最后绘制在最顶层，不被任何四肢遮住）
    var headR = Math.max(10.0, (n.head.r || 9) + 1.3);
    var headAngle = Math.atan2(n.head.y - n.neck.y, n.head.x - n.neck.x) + Math.PI * 0.5;
    ctx.save();
    ctx.translate(n.head.x, n.head.y);
    ctx.rotate(headAngle);

    // 外层纯白隔离圈（即使变成黑煤球头或被手臂交叉掠过，也清晰凸出）
    ctx.beginPath();
    ctx.arc(0, 0, headR + 2.2, 0, TWO_PI);
    ctx.fillStyle = PALETTE.white;
    ctx.fill();

    // 焦黑煤球头的凌乱炸毛卷曲感（先画白衬底再画黑炸毛）
    if (isCharred) {
      ctx.fillStyle = PALETTE.white;
      for (var tuftW = 0; tuftW < 6; tuftW++) {
        var taW = (tuftW * TWO_PI) / 6 + 0.3;
        ctx.beginPath();
        ctx.arc(Math.cos(taW) * (headR - 0.3), Math.sin(taW) * (headR - 0.3), 4.2, 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, TWO_PI);
    ctx.fillStyle = isCharred ? '#16181d' : PALETTE.white;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    if (isCharred) {
      ctx.fillStyle = '#16181d';
      for (var tuft = 0; tuft < 6; tuft++) {
        var ta = (tuft * TWO_PI) / 6 + 0.3;
        ctx.beginPath();
        ctx.arc(Math.cos(ta) * (headR - 0.5), Math.sin(ta) * (headR - 0.5), 3.1, 0, TWO_PI);
        ctx.fill();
      }
    }

    drawStickFace(ctx, faceMode, t);
    ctx.restore();

    // 5. 眩晕头顶绕圈小星星
    if (faceMode === 'dizzy') {
      ctx.save();
      ctx.translate(n.head.x, n.head.y - headR - 6);
      for (var st = 0; st < 3; st++) {
        var sa = t * 5.2 + (st * TWO_PI) / 3;
        var sx = Math.cos(sa) * 12;
        var sy = Math.sin(sa) * 3.8;
        ctx.fillStyle = st === 0 ? PALETTE.yellowBright : PALETTE.redBright;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.6, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. 重撞 X 光漫画黑白骨骼闪影
    if (xrayFlash > 0.02) {
      drawXrayOverlay(ctx, n, xrayFlash);
    }

    // 7. 飞掉的单只球鞋（如果随 opts 或 ragdoll 传入坐标）
    var shoeObj = o.flyingShoe || o.lostShoe || ragdoll.flyingShoe;
    if (shoeObj) {
      drawFlyingShoe(ctx, shoeObj);
    }

    ctx.restore();
  }

  // =========================================================
  // 4. 7 种自然工业可撞动物体绘制：drawMovable(ctx, obj)
  //    barrel / minecart / boulder / crate / trolley / cylinder / pallet_swing
  // =========================================================
  function drawBarrel(ctx, obj, t) {
    var isExplosive = Boolean(obj.explosive);
    var isBlue = !isExplosive && ((obj.index || 0) % 2 === 0);
    var bodyColor = isExplosive ? PALETTE.red : (isBlue ? PALETTE.blueDrum : PALETTE.yellow);
    var lightColor = isExplosive ? '#f25c54' : (isBlue ? PALETTE.blueDrumLight : PALETTE.yellowBright);

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    if (obj.shape === 'circle') {
      // 滚筒正端面视图（可顺坡滚落）
      var r = obj.r || (obj.w ? obj.w * 0.5 : 18);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fillStyle = bodyColor;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // 内压槽钢圈
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, TWO_PI);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 桶盖注油孔 & 透气小盖
      ctx.fillStyle = PALETTE.steelDark;
      ctx.beginPath();
      ctx.arc(r * 0.36, -r * 0.16, r * 0.17, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 0.22, r * 0.11, 0, TWO_PI);
      ctx.fill();

      if (isExplosive) {
        ctx.fillStyle = PALETTE.yellowBright;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.42);
        ctx.lineTo(r * 0.34, r * 0.24);
        ctx.lineTo(-r * 0.34, r * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 立式/横倒工业铁油桶（OBB）
    var w = obj.w || 28;
    var h = obj.h || 40;
    var hw = w * 0.5;
    var hh = h * 0.5;

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-hw, -hh, w, h);
    ctx.strokeRect(-hw, -hh, w, h);

    // 金属圆柱侧高光条
    ctx.fillStyle = lightColor;
    ctx.fillRect(-hw + 3, -hh + 2, w * 0.26, h - 4);

    // 警示中段色带
    ctx.fillStyle = isExplosive ? PALETTE.yellowBright : (isBlue ? PALETTE.yellow : PALETTE.ink);
    ctx.fillRect(-hw + 1, -h * 0.15, w - 2, h * 0.3);

    // 两条凸起加强筋钢箍
    ctx.fillStyle = PALETTE.steelDark;
    ctx.fillRect(-hw - 1.5, -h * 0.22, w + 3, 3.4);
    ctx.fillRect(-hw - 1.5, h * 0.22 - 3.4, w + 3, 3.4);
    ctx.strokeRect(-hw - 1.5, -h * 0.22, w + 3, 3.4);
    ctx.strokeRect(-hw - 1.5, h * 0.22 - 3.4, w + 3, 3.4);

    // 临爆闪烁提示
    if (obj.hissing && Math.floor(t * 20) % 2 === 0) {
      ctx.fillStyle = PALETTE.white;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(-hw, -hh, w, h);
    }

    ctx.restore();
  }

  function drawMinecart(ctx, obj) {
    var w = obj.w || 56;
    var h = obj.h || 34;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var wheelR = Math.max(5.5, h * 0.21);
    var bodyBottom = hh - wheelR * 0.9;

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    // 满载棱角矿石堆（突出车厢上沿）
    ctx.fillStyle = PALETTE.rockBase;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 5, -hh + 6);
    ctx.lineTo(-hw + 12, -hh - 6);
    ctx.lineTo(-4, -hh - 10);
    ctx.lineTo(10, -hh - 5);
    ctx.lineTo(hw - 7, -hh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 矿石亮面点缀（含黄铁矿亮点）
    ctx.fillStyle = PALETTE.rockLight;
    ctx.beginPath();
    ctx.moveTo(-10, -hh - 2);
    ctx.lineTo(-3, -hh - 8);
    ctx.lineTo(5, -hh - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.yellow;
    ctx.fillRect(-2, -hh - 5, 4, 3);
    ctx.fillRect(8, -hh - 2, 3.5, 2.5);

    // 梯形铆接铁矿车斗
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh + 5);
    ctx.lineTo(hw, -hh + 5);
    ctx.lineTo(hw - 7, bodyBottom);
    ctx.lineTo(-hw + 7, bodyBottom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 上沿加厚钢唇 + 警示黄防撞条
    ctx.fillStyle = PALETTE.steelMid;
    ctx.fillRect(-hw - 1.5, -hh + 3, w + 3, 5);
    ctx.strokeRect(-hw - 1.5, -hh + 3, w + 3, 5);

    ctx.fillStyle = PALETTE.yellow;
    ctx.fillRect(-hw + 8, bodyBottom - 6, w - 16, 4.2);

    // 车体加强肋与铆钉
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.34, -hh + 9);
    ctx.lineTo(-hw * 0.3, bodyBottom - 7);
    ctx.moveTo(hw * 0.34, -hh + 9);
    ctx.lineTo(hw * 0.3, bodyBottom - 7);
    ctx.stroke();

    // 双铁质轨道轮
    var wheelXs = [-hw * 0.5, hw * 0.5];
    for (var i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(wheelXs[i], hh - wheelR, wheelR, 0, TWO_PI);
      ctx.fillStyle = PALETTE.steelMid;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wheelXs[i], hh - wheelR, wheelR * 0.38, 0, TWO_PI);
      ctx.fillStyle = PALETTE.yellow;
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBoulder(ctx, obj) {
    var r = obj.r || (obj.w ? obj.w * 0.5 : 24);
    var seed = (obj.index || 1) * 1.73 + 0.5;
    var isMega = r >= 60;
    var verts = isMega ? 12 : 9;

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    // 棱角灰巨石多边形外轮廓（基于 index 稳定生成，无帧间闪烁）
    ctx.beginPath();
    var pts = [];
    for (var i = 0; i < verts; i++) {
      var a = (i * TWO_PI) / verts;
      var jitter;
      if (isMega) {
        jitter = clamp(
          0.89 + 0.10 * Math.sin(seed + i * 2.17) + 0.045 * Math.cos(seed * 1.7 - i * 3.13),
          0.83,
          1.0
        );
      } else {
        jitter = 0.84 + 0.16 * Math.sin(seed + i * 2.41);
      }
      var px = Math.cos(a) * r * jitter;
      var py = Math.sin(a) * r * jitter;
      pts.push({ x: px, y: py });
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.rockBase;
    ctx.fill();

    if (isMega) {
      // 1. 双层受光切面（左上亮岩面 + 顶棱高光斜切）
      ctx.fillStyle = PALETTE.rockLight;
      ctx.beginPath();
      ctx.moveTo(pts[6].x * 0.94, pts[6].y * 0.94);
      ctx.lineTo(pts[7].x * 0.94, pts[7].y * 0.94);
      ctx.lineTo(pts[8].x * 0.94, pts[8].y * 0.94);
      ctx.lineTo(pts[9].x * 0.94, pts[9].y * 0.94);
      ctx.lineTo(pts[10].x * 0.94, pts[10].y * 0.94);
      ctx.lineTo(-r * 0.04, -r * 0.12);
      ctx.lineTo(-r * 0.34, r * 0.06);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#b4bcc6';
      ctx.beginPath();
      ctx.moveTo(pts[7].x * 0.90, pts[7].y * 0.90);
      ctx.lineTo(pts[8].x * 0.90, pts[8].y * 0.90);
      ctx.lineTo(pts[9].x * 0.90, pts[9].y * 0.90);
      ctx.lineTo(-r * 0.24, -r * 0.36);
      ctx.closePath();
      ctx.fill();

      // 2. 双层岩层阴影（第一层深灰岩面 + 第二层厚重炭岩折层）
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(pts[11].x * 0.94, pts[11].y * 0.94);
      ctx.lineTo(pts[0].x * 0.94, pts[0].y * 0.94);
      ctx.lineTo(pts[1].x * 0.94, pts[1].y * 0.94);
      ctx.lineTo(pts[2].x * 0.94, pts[2].y * 0.94);
      ctx.lineTo(pts[3].x * 0.94, pts[3].y * 0.94);
      ctx.lineTo(pts[4].x * 0.94, pts[4].y * 0.94);
      ctx.lineTo(r * 0.08, r * 0.16);
      ctx.lineTo(r * 0.28, -r * 0.08);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#2d323a';
      ctx.beginPath();
      ctx.moveTo(pts[0].x * 0.92, pts[0].y * 0.92);
      ctx.lineTo(pts[1].x * 0.92, pts[1].y * 0.92);
      ctx.lineTo(pts[2].x * 0.92, pts[2].y * 0.92);
      ctx.lineTo(pts[3].x * 0.92, pts[3].y * 0.92);
      ctx.lineTo(r * 0.24, r * 0.38);
      ctx.lineTo(r * 0.48, r * 0.12);
      ctx.closePath();
      ctx.fill();

      // 3. 内圈断层棱脊与非对称岩坑（大幅增强巨石高速滚动时的旋转辨识度）
      ctx.strokeStyle = 'rgba(17, 19, 23, 0.38)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (var k = 0; k < verts; k++) {
        var ipx = pts[k].x * 0.78;
        var ipy = pts[k].y * 0.78;
        if (k === 0) ctx.moveTo(ipx, ipy);
        else ctx.lineTo(ipx, ipy);
      }
      ctx.closePath();
      ctx.stroke();

      // 三处非对称凿刻岩洼（随刚体角度旋转，一眼看清滚动方向与角速度）
      ctx.fillStyle = '#363b44';
      ctx.beginPath();
      ctx.moveTo(-r * 0.50, r * 0.18);
      ctx.lineTo(-r * 0.34, r * 0.12);
      ctx.lineTo(-r * 0.26, r * 0.30);
      ctx.lineTo(-r * 0.44, r * 0.36);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#4f5560';
      ctx.beginPath();
      ctx.moveTo(r * 0.22, -r * 0.50);
      ctx.lineTo(r * 0.44, -r * 0.36);
      ctx.lineTo(r * 0.36, -r * 0.22);
      ctx.lineTo(r * 0.16, -r * 0.34);
      ctx.closePath();
      ctx.fill();

      // 工业标定漆块（一角残存黄黑爆破编号标线，强滚动辨识 + 工业感）
      ctx.fillStyle = PALETTE.yellow;
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, -r * 0.36);
      ctx.lineTo(-r * 0.38, -r * 0.52);
      ctx.lineTo(-r * 0.30, -r * 0.43);
      ctx.lineTo(-r * 0.48, -r * 0.27);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 4. 警示裂纹细节（红黄应力预警纹 + 粗重主裂隙 + 次级支裂纹）
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 底层警示红应力高光缝
      ctx.strokeStyle = PALETTE.red;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.16);
      ctx.lineTo(-r * 0.14, -r * 0.04);
      ctx.lineTo(r * 0.12, r * 0.08);
      ctx.lineTo(r * 0.44, -r * 0.12);
      ctx.moveTo(r * 0.12, r * 0.08);
      ctx.lineTo(-r * 0.04, r * 0.48);
      ctx.stroke();

      // 中层亮黄高能断裂细丝（仅集中在核心交汇段）
      ctx.strokeStyle = PALETTE.yellowBright;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, -r * 0.09);
      ctx.lineTo(-r * 0.14, -r * 0.04);
      ctx.lineTo(r * 0.12, r * 0.08);
      ctx.lineTo(r * 0.26, -r * 0.02);
      ctx.moveTo(r * 0.12, r * 0.08);
      ctx.lineTo(r * 0.04, r * 0.28);
      ctx.stroke();

      // 顶层粗黑锯齿主裂缝与次级碎裂分支
      ctx.strokeStyle = PALETTE.inkDeep;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.54, -r * 0.19);
      ctx.lineTo(-r * 0.14, -r * 0.04);
      ctx.lineTo(r * 0.12, r * 0.08);
      ctx.lineTo(r * 0.52, -r * 0.16);
      ctx.moveTo(r * 0.12, r * 0.08);
      ctx.lineTo(-r * 0.06, r * 0.54);
      ctx.stroke();

      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, -r * 0.04);
      ctx.lineTo(-r * 0.24, -r * 0.34);
      ctx.moveTo(-r * 0.14, -r * 0.04);
      ctx.lineTo(-r * 0.36, r * 0.18);
      ctx.moveTo(r * 0.12, r * 0.08);
      ctx.lineTo(r * 0.38, r * 0.30);
      ctx.moveTo(-r * 0.02, r * 0.32);
      ctx.lineTo(r * 0.18, r * 0.48);
      ctx.stroke();

      // 5. 更粗的工业黑边外轮廓（最后描边保证轮廓锐利、压迫感十足）
      ctx.beginPath();
      for (var m = 0; m < verts; m++) {
        if (m === 0) ctx.moveTo(pts[m].x, pts[m].y);
        else ctx.lineTo(pts[m].x, pts[m].y);
      }
      ctx.closePath();
      ctx.lineWidth = clamp(r * 0.056, 4.2, 5.4);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();
    } else {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // 左上受光切面
      ctx.fillStyle = PALETTE.rockLight;
      ctx.beginPath();
      ctx.moveTo(pts[4].x * 0.86, pts[4].y * 0.86);
      ctx.lineTo(pts[5].x * 0.86, pts[5].y * 0.86);
      ctx.lineTo(pts[6].x * 0.86, pts[6].y * 0.86);
      ctx.lineTo(pts[7].x * 0.86, pts[7].y * 0.86);
      ctx.lineTo(-r * 0.08, -r * 0.05);
      ctx.closePath();
      ctx.fill();

      // 右下暗部切面
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * 0.88, pts[0].y * 0.88);
      ctx.lineTo(pts[1].x * 0.88, pts[1].y * 0.88);
      ctx.lineTo(pts[2].x * 0.88, pts[2].y * 0.88);
      ctx.lineTo(r * 0.12, r * 0.12);
      ctx.closePath();
      ctx.fill();

      // 岩石裂纹线
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 0.18);
      ctx.lineTo(r * 0.06, r * 0.04);
      ctx.lineTo(r * 0.34, -r * 0.14);
      ctx.moveTo(r * 0.06, r * 0.04);
      ctx.lineTo(-r * 0.08, r * 0.38);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCrate(ctx, obj) {
    var w = obj.w || 38;
    var h = obj.h || 38;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var rim = Math.max(4.5, Math.min(w, h) * 0.15);

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    // 木箱底板
    ctx.fillStyle = PALETTE.woodBase;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-hw, -hh, w, h);

    // 内部水平木条接缝
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-hw + rim, -hh * 0.32);
    ctx.lineTo(hw - rim, -hh * 0.32);
    ctx.moveTo(-hw + rim, hh * 0.32);
    ctx.lineTo(hw - rim, hh * 0.32);
    ctx.stroke();

    // 斜向加固木撑条
    ctx.save();
    ctx.beginPath();
    ctx.rect(-hw + rim, -hh + rim, w - rim * 2, h - rim * 2);
    ctx.clip();
    ctx.strokeStyle = PALETTE.woodLight;
    ctx.lineWidth = Math.max(4.5, rim * 1.15);
    ctx.beginPath();
    ctx.moveTo(-hw, hh);
    ctx.lineTo(hw, -hh);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // 外圈木框
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-hw, -hh, w, h);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-hw + rim, -hh + rim, w - rim * 2, h - rim * 2);

    // 四角工业黑铁护角与钉帽
    ctx.fillStyle = PALETTE.steelDark;
    var cSize = Math.min(6, rim + 1);
    ctx.fillRect(-hw, -hh, cSize, cSize);
    ctx.fillRect(hw - cSize, -hh, cSize, cSize);
    ctx.fillRect(-hw, hh - cSize, cSize, cSize);
    ctx.fillRect(hw - cSize, hh - cSize, cSize, cSize);

    ctx.restore();
  }

  function drawTrolley(ctx, obj) {
    var w = obj.w || 44;
    var h = obj.h || 34;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var wheelR = 5.2;
    var deckY = hh - wheelR * 2 - 4;

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    // 左侧高竖工业推杆扶手
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw + 4, deckY);
    ctx.lineTo(-hw + 2, -hh + 3);
    ctx.lineTo(-hw - 3, -hh + 3);
    ctx.stroke();

    // 推车金属护栏横杆
    ctx.strokeStyle = PALETTE.steelMid;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh + 11);
    ctx.lineTo(-hw + 12, deckY);
    ctx.stroke();

    // 车板上放一个低矮工业红黑工具箱（丰富剪影同时贴合 OBB 高度）
    var boxW = w * 0.58;
    var boxH = Math.max(10, h * 0.42);
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-hw + 12, deckY - boxH, boxW, boxH);
    ctx.strokeRect(-hw + 12, deckY - boxH, boxW, boxH);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(-hw + 14, deckY - boxH + 2.5, boxW - 4, 3.5);

    // 亮黄钢制平板车底座 + 黑黄防撞角
    ctx.fillStyle = PALETTE.yellow;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-hw, deckY, w, 7);
    ctx.strokeRect(-hw, deckY, w, 7);

    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(hw - 5, deckY, 5, 7);

    // 底部两个万向小轮与轮架
    var wXs = [-hw + 9, hw - 9];
    for (var i = 0; i < 2; i++) {
      ctx.fillStyle = PALETTE.steelMid;
      ctx.fillRect(wXs[i] - 2, deckY + 6.5, 4, 3.5);
      ctx.beginPath();
      ctx.arc(wXs[i], hh - wheelR, wheelR, 0, TWO_PI);
      ctx.fillStyle = PALETTE.ink;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(wXs[i], hh - wheelR, 2.0, 0, TWO_PI);
      ctx.fillStyle = PALETTE.chrome;
      ctx.fill();
    }

    ctx.restore();
  }

  function drawCylinder(ctx, obj, t) {
    var w = obj.w || 18;
    var h = obj.h || 44;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var hissing = Boolean(obj.hissing);
    var blink = hissing && (Math.floor(t * 24) % 2 === 0);

    ctx.save();
    ctx.translate(obj.x || 0, obj.y || 0);
    ctx.rotate(obj.angle || 0);

    // 红身圆柱罐体
    var shoulderY = -hh + h * 0.28;
    ctx.fillStyle = blink ? PALETTE.white : PALETTE.red;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-hw, hh - 2);
    ctx.lineTo(-hw, shoulderY);
    ctx.quadraticCurveTo(-hw, -hh + 6, -hw * 0.42, -hh + 6);
    ctx.lineTo(hw * 0.42, -hh + 6);
    ctx.quadraticCurveTo(hw, -hh + 6, hw, shoulderY);
    ctx.lineTo(hw, hh - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 亮黄气瓶颈肩部
    ctx.fillStyle = blink ? PALETTE.redBright : PALETTE.yellowBright;
    ctx.beginPath();
    ctx.moveTo(-hw + 1, shoulderY);
    ctx.quadraticCurveTo(-hw + 1, -hh + 7, -hw * 0.42, -hh + 7);
    ctx.lineTo(hw * 0.42, -hh + 7);
    ctx.quadraticCurveTo(hw - 1, -hh + 7, hw - 1, shoulderY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw, shoulderY);
    ctx.lineTo(hw, shoulderY);
    ctx.stroke();

    // 顶部黄铜阀门与防护帽
    ctx.fillStyle = PALETTE.steelDark;
    ctx.fillRect(-3.6, -hh, 7.2, 6.5);
    ctx.strokeRect(-3.6, -hh, 7.2, 6.5);
    ctx.fillStyle = PALETTE.yellow;
    ctx.fillRect(-5.2, -hh + 0.5, 10.4, 2.4);

    // 罐身白色菱形易燃危化标
    var dSize = Math.min(hw * 0.72, 6.2);
    ctx.fillStyle = PALETTE.white;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -dSize + 3);
    ctx.lineTo(dSize, 3);
    ctx.lineTo(0, dSize + 3);
    ctx.lineTo(-dSize, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 临爆嘶嘶高压漏气喷射尾焰
    if (hissing) {
      var jetLen = 14 + Math.sin(t * 50) * 6;
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.moveTo(-2, -hh);
      ctx.lineTo(-6, -hh - jetLen);
      ctx.lineTo(6, -hh - jetLen * 0.85);
      ctx.lineTo(2, -hh);
      ctx.closePath();
      ctx.fill();

      // 爆闪预警环
      ctx.strokeStyle = blink ? PALETTE.yellowBright : PALETTE.redBright;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(w, h) * 0.55 + (t * 40 % 10), 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPalletSwing(ctx, obj) {
    var x = obj.x || 0;
    var y = obj.y || 0;
    var w = obj.w || 72;
    var h = obj.h || 14;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var a = obj.angle || 0;
    var cos = Math.cos(a);
    var sin = Math.sin(a);

    var anchorX = typeof obj.anchorX === 'number' ? obj.anchorX : x;
    var anchorY = typeof obj.anchorY === 'number' ? obj.anchorY : (y - 120);

    // 1. 世界空间双股工业铁链（从上方吊钩挂到托盘左右钢扣）
    var leftHitchX = x + (-hw + 10) * cos - (-hh) * sin;
    var leftHitchY = y + (-hw + 10) * sin + (-hh) * cos;
    var rightHitchX = x + (hw - 10) * cos - (-hh) * sin;
    var rightHitchY = y + (hw - 10) * sin + (-hh) * cos;

    // 顶部主吊环枢纽点（下方分叉两根斜链拉稳托盘）
    var splitX = lerp(anchorX, x, 0.72);
    var splitY = lerp(anchorY, y, 0.72);

    ctx.save();
    // 顶部锚点钢座
    ctx.fillStyle = PALETTE.steelDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.fillRect(anchorX - 10, anchorY - 6, 20, 10);
    ctx.strokeRect(anchorX - 10, anchorY - 6, 20, 10);

    // 主铁链（粗黑虚线模拟环扣质感）
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY + 4);
    ctx.lineTo(splitX, splitY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY + 4);
    ctx.lineTo(splitX, splitY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 吊钩分叉圆环 + 左右两股拉链
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(splitX, splitY);
    ctx.lineTo(leftHitchX, leftHitchY);
    ctx.moveTo(splitX, splitY);
    ctx.lineTo(rightHitchX, rightHitchY);
    ctx.stroke();

    ctx.fillStyle = PALETTE.yellow;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(splitX, splitY, 5, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. 托盘本体与捆扎红砖垛
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);

    // 托盘上的两层工地红砖垛（向上堆叠，不影响底部碰撞缘）
    var brickAreaW = w - 16;
    var brickH = 7;
    var rows = 2;
    var cols = 4;
    var bw = brickAreaW / cols;
    for (var row = 0; row < rows; row++) {
      var by = -hh - (row + 1) * brickH;
      for (var col = 0; col < cols; col++) {
        var bx = -brickAreaW * 0.5 + col * bw;
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.brick : PALETTE.brickDark;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.3;
        ctx.fillRect(bx, by, bw - 1, brickH);
        ctx.strokeRect(bx, by, bw - 1, brickH);
      }
    }

    // 黑色钢带捆扎砖垛
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(-brickAreaW * 0.3, -hh - rows * brickH - 1, 3, rows * brickH + h + 2);
    ctx.fillRect(brickAreaW * 0.3 - 3, -hh - rows * brickH - 1, 3, rows * brickH + h + 2);

    // 下层木质托盘（含叉车插槽暗孔）
    ctx.fillStyle = PALETTE.woodBase;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-hw, -hh, w, h);
    ctx.strokeRect(-hw, -hh, w, h);

    // 叉车插槽
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(-hw + 12, -hh + 4, w * 0.28, h - 6);
    ctx.fillRect(hw - 12 - w * 0.28, -hh + 4, w * 0.28, h - 6);

    // 托盘底侧警示黄黑边
    ctx.fillStyle = PALETTE.yellow;
    ctx.fillRect(-hw + 1, hh - 3.5, w - 2, 2.5);

    ctx.restore();
  }

  function drawMovable(ctx, obj) {
    if (!ctx || !obj || obj.removed || obj.exploded) return;
    var kind = obj.kind || 'crate';
    var t = getNowSec();

    switch (kind) {
      case 'barrel':
        drawBarrel(ctx, obj, t);
        break;
      case 'minecart':
        drawMinecart(ctx, obj);
        break;
      case 'boulder':
        drawBoulder(ctx, obj);
        break;
      case 'crate':
        drawCrate(ctx, obj);
        break;
      case 'trolley':
        drawTrolley(ctx, obj);
        break;
      case 'cylinder':
        drawCylinder(ctx, obj, t);
        break;
      case 'pallet_swing':
        drawPalletSwing(ctx, obj);
        break;
      default:
        drawCrate(ctx, obj);
        break;
    }
  }

  global.TCSprites = {
    PALETTE: PALETTE,
    BIKE_GEO: BIKE_GEO,
    RIDER_LIMBS: RIDER_LIMBS,
    solveTwoBoneIK: solveTwoBoneIK,
    getSeatedJointWorldPos: getSeatedJointWorldPos,
    drawMotorcycle: drawMotorcycle,
    drawSeatedRider: drawSeatedRider,
    drawRagdoll: drawRagdoll,
    drawFlyingShoe: drawFlyingShoe,
    drawMovable: drawMovable
  };
})(window);
