(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》高保真 2.5D 哑光粘土 Canvas 渲染器
   * 挂载到全局 window.LaughRenderer
   * 严格还原参考图：无硬黑边柔和漫反射、淡绿眼白、深橄榄灰黑手脚渐变、写实白牙口腔、弯腰/仰天/倒地全姿态
   */

  var Cfg = global.LaughConfig || {};
  var P = Cfg.PALETTE || {
    bodyLight: '#FFE05C',
    bodyMain: '#FBC732',
    bodyMid: '#EEA321',
    bodyShadow: '#C77A12',
    bellyLight: '#F6EEDF',
    bellyEdge: '#DFCEB2',
    eyeSclera: '#8ED19D',
    eyeScleraShade: '#62A874',
    pupil: '#151210',
    limbTip: '#3D3126',
    limbMid: '#7D6031',
    mouthInside: '#260E11',
    mouthRoof: '#6B242B',
    tongue: '#D8636A',
    teeth: '#FBFBF8',
    teethShade: '#DCD7CE',
    tear: '#74D2FF'
  };

  // 澡堂飘散蒸汽种子（避免每帧重新分配）
  var STEAM_PUFFS = [];
  for (var si = 0; si < 16; si++) {
    STEAM_PUFFS.push({
      x: (si / 16) + (si % 3) * 0.03,
      phase: si * 1.37,
      speed: 0.045 + (si % 5) * 0.014,
      size: 0.14 + (si % 4) * 0.055,
      alpha: 0.14 + (si % 3) * 0.06
    });
  }

  // 外部贴图缓存（对应 ASSETS_CONFIG 预留口）
  var imageCache = {};

  function getExternalImage(category, key) {
    var assets = Cfg.ASSETS_CONFIG;
    if (!assets || !assets.enabled || !assets[category] || !assets[category][key]) {
      return null;
    }
    var cacheKey = category + ':' + key;
    if (imageCache[cacheKey]) {
      return imageCache[cacheKey].complete && imageCache[cacheKey].naturalWidth > 0
        ? imageCache[cacheKey]
        : null;
    }
    var img = new Image();
    img.src = (assets.basePath || './assets/') + assets[category][key];
    imageCache[cacheKey] = img;
    return null;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ==================== 1. 4 大场景绘制 ====================

  function drawSceneBackground(ctx, layout, sceneId, st) {
    var w = layout.width;
    var h = layout.height;
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;

    // 检查外部场景贴图覆盖
    var extBg = getExternalImage('scenes', sceneId);
    if (extBg) {
      ctx.drawImage(extBg, 0, 0, w, h);
      return;
    }

    if (sceneId === 'green_studio') {
      // 参考图 1：专业绿幕录音棚（顶光柔和垂直渐变 + 轻微棚内四周暗角）
      var gGrad = ctx.createLinearGradient(0, 0, 0, h);
      gGrad.addColorStop(0, '#2DAA61');
      gGrad.addColorStop(0.55, '#1D874B');
      gGrad.addColorStop(1, '#125F34');
      ctx.fillStyle = gGrad;
      ctx.fillRect(0, 0, w, h);

      // 棚顶柔光晕
      var spot = ctx.createRadialGradient(w * 0.48, h * 0.14, 10, w * 0.48, h * 0.35, Math.max(w, h) * 0.65);
      spot.addColorStop(0, 'rgba(134, 240, 174, 0.22)');
      spot.addColorStop(0.55, 'rgba(42, 165, 92, 0.05)');
      spot.addColorStop(1, 'rgba(8, 52, 26, 0.28)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      // 底部无影绿布地平线折光
      var floorGrad = ctx.createLinearGradient(0, layout.floorY - layout.unit * 0.25, 0, h);
      floorGrad.addColorStop(0, 'rgba(18, 92, 48, 0)');
      floorGrad.addColorStop(0.45, 'rgba(14, 78, 41, 0.35)');
      floorGrad.addColorStop(1, 'rgba(9, 54, 28, 0.55)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, layout.floorY - layout.unit * 0.25, w, h - (layout.floorY - layout.unit * 0.25));

    } else if (sceneId === 'retro_disco') {
      // 复古迪斯科舞厅：深紫迷幻背景 + 旋转迪斯科灯球 + 动态彩色激光束 + 发光格子地板
      var dGrad = ctx.createLinearGradient(0, 0, 0, h);
      dGrad.addColorStop(0, '#120826');
      dGrad.addColorStop(0.58, '#2E1152');
      dGrad.addColorStop(1, '#18092E');
      ctx.fillStyle = dGrad;
      ctx.fillRect(0, 0, w, h);

      // 随笑声加速旋转的彩色聚光灯束
      var speed = 1.0 + lvl * 0.65 + amp * 2.2;
      var beamColors = [
        'rgba(255, 56, 152, 0.18)',
        'rgba(62, 224, 255, 0.16)',
        'rgba(255, 214, 62, 0.15)',
        'rgba(164, 82, 255, 0.18)'
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var ballX = w * 0.5;
      var ballY = Math.max(76, h * 0.13);
      for (var bi = 0; bi < 4; bi++) {
        var ang = Math.sin(t * speed * (0.7 + bi * 0.23) + bi * 1.7) * 0.85 + Math.PI * 0.5;
        var spread = 0.16 + amp * 0.08;
        var len = Math.max(w, h) * 1.15;
        ctx.beginPath();
        ctx.moveTo(ballX, ballY);
        ctx.lineTo(ballX + Math.cos(ang - spread) * len, ballY + Math.sin(ang - spread) * len);
        ctx.lineTo(ballX + Math.cos(ang + spread) * len, ballY + Math.sin(ang + spread) * len);
        ctx.closePath();
        ctx.fillStyle = beamColors[bi];
        ctx.fill();
      }
      ctx.restore();

      // 发光舞池地板透视格
      var horizonY = layout.floorY - layout.unit * 0.18;
      ctx.save();
      var floorBg = ctx.createLinearGradient(0, horizonY, 0, h);
      floorBg.addColorStop(0, '#1B0A35');
      floorBg.addColorStop(1, '#311359');
      ctx.fillStyle = floorBg;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      var rows = 6;
      var cols = 10;
      for (var r = 0; r < rows; r++) {
        var y0 = lerp(horizonY, h, Math.pow(r / rows, 1.35));
        var y1 = lerp(horizonY, h, Math.pow((r + 1) / rows, 1.35));
        for (var c = -cols / 2; c < cols / 2; c++) {
          var s0 = 0.65 + (r / rows) * 1.1;
          var s1 = 0.65 + ((r + 1) / rows) * 1.1;
          var x00 = w * 0.5 + (c * w * 0.11) * s0;
          var x10 = w * 0.5 + ((c + 1) * w * 0.11) * s0;
          var x01 = w * 0.5 + (c * w * 0.11) * s1;
          var x11 = w * 0.5 + ((c + 1) * w * 0.11) * s1;
          var pulse = Math.sin(t * (3 + lvl * 1.4) + r * 1.1 + c * 1.7);
          var tileHue = ((c * 38 + r * 52 + Math.floor(t * 28)) % 360 + 360) % 360;
          ctx.beginPath();
          ctx.moveTo(x00, y0);
          ctx.lineTo(x10, y0);
          ctx.lineTo(x11, y1);
          ctx.lineTo(x01, y1);
          ctx.closePath();
          ctx.fillStyle = 'hsla(' + tileHue + ', 82%, 55%, ' + (0.09 + (pulse > 0.35 ? 0.16 + amp * 0.18 : 0.03)) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      ctx.restore();

      // 顶部旋转镜面迪斯科球
      drawDiscoBall(ctx, ballX, ballY, Math.min(34, layout.unit * 0.19), t * (1 + lvl * 0.4), amp);

    } else if (sceneId === 'bathhouse') {
      // 东北大澡堂：暖黄怀旧瓷砖 + 池台暖光 + 飘荡水汽
      var bGrad = ctx.createLinearGradient(0, 0, 0, h);
      bGrad.addColorStop(0, '#E9D9C0');
      bGrad.addColorStop(0.6, '#D6BA94');
      bGrad.addColorStop(1, '#B89468');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, w, h);

      // 柔和澡堂瓷砖墙缝（绝不刺眼）
      var tileSize = Math.max(30, Math.round(layout.unit * 0.24));
      var wallBottom = layout.floorY - layout.unit * 0.16;
      ctx.save();
      ctx.strokeStyle = 'rgba(138, 102, 62, 0.16)';
      ctx.lineWidth = 1.2;
      for (var tx = 0; tx < w; tx += tileSize) {
        ctx.beginPath();
        ctx.moveTo(tx, 0);
        ctx.lineTo(tx, wallBottom);
        ctx.stroke();
      }
      for (var ty = 0; ty < wallBottom; ty += tileSize) {
        ctx.beginPath();
        ctx.moveTo(0, ty);
        ctx.lineTo(w, ty);
        ctx.stroke();
      }

      // 经典怀旧红腰线瓷砖带
      var bandY = wallBottom - tileSize * 2.4;
      ctx.fillStyle = 'rgba(184, 79, 58, 0.22)';
      ctx.fillRect(0, bandY, w, tileSize * 0.34);

      // 背后暖水搓澡池水波纹反光
      var poolGrad = ctx.createLinearGradient(0, wallBottom, 0, h);
      poolGrad.addColorStop(0, '#B9986E');
      poolGrad.addColorStop(0.2, '#A7845A');
      poolGrad.addColorStop(1, '#8D6B44');
      ctx.fillStyle = poolGrad;
      ctx.fillRect(0, wallBottom, w, h - wallBottom);

      // 墙面右侧复古“搓澡/暖池”朦胧水汽灯箱
      ctx.fillStyle = 'rgba(255, 245, 224, 0.28)';
      var signX = w * 0.14;
      var signY = h * 0.24;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(signX, signY, 74, 132, 12) : ctx.rect(signX, signY, 74, 132);
      ctx.fill();
      ctx.fillStyle = 'rgba(176, 62, 46, 0.42)';
      ctx.font = '800 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('热', signX + 37, signY + 38);
      ctx.fillText('水', signX + 37, signY + 72);
      ctx.fillText('浴', signX + 37, signY + 106);
      ctx.restore();

      // 底层暖雾水汽
      drawBathSteam(ctx, w, h, t, 0.65 + amp * 0.3, false);

    } else if (sceneId === 'start_white') {
      // 开局极简纯白摄影棚：干净通透纯白背景 + 底部极柔自然漫反射
      var swGrad = ctx.createLinearGradient(0, 0, 0, h);
      swGrad.addColorStop(0, '#FFFFFF');
      swGrad.addColorStop(0.76, '#FFFFFF');
      swGrad.addColorStop(0.92, '#FAF9F6');
      swGrad.addColorStop(1, '#F2F0EB');
      ctx.fillStyle = swGrad;
      ctx.fillRect(0, 0, w, h);

    } else {
      // 纯白摄影棚（参考图 2 / 3 / 4 / 5 同款干净高端无影白棚）
      var wGrad = ctx.createLinearGradient(0, 0, 0, h);
      wGrad.addColorStop(0, '#FFFFFF');
      wGrad.addColorStop(0.62, '#F7F5EF');
      wGrad.addColorStop(0.84, '#ECE8DF');
      wGrad.addColorStop(1, '#DFD9CC');
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, 0, w, h);

      // 棚顶柔光灯柔和漫反射高光
      var softbox = ctx.createRadialGradient(w * 0.5, h * 0.24, 20, w * 0.5, h * 0.42, Math.max(w, h) * 0.68);
      softbox.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      softbox.addColorStop(0.7, 'rgba(255, 252, 244, 0.2)');
      softbox.addColorStop(1, 'rgba(202, 194, 178, 0.26)');
      ctx.fillStyle = softbox;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawDiscoBall(ctx, cx, cy, r, phase, amp) {
    ctx.save();
    // 吊杆
    ctx.strokeStyle = 'rgba(220, 220, 240, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy - r);
    ctx.stroke();

    // 球体底色
    var bg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(0.45, '#B7B4D6');
    bg.addColorStop(1, '#3D2E68');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // 镜面小片闪光
    ctx.clip();
    var step = r * 0.34;
    var shift = (phase * 14) % step;
    for (var y = -r; y <= r; y += step) {
      for (var x = -r - step; x <= r + step; x += step) {
        var shimmer = Math.sin(phase * 3 + x * 0.12 + y * 0.15);
        ctx.fillStyle = shimmer > 0.3
          ? 'rgba(255, 255, 255, ' + (0.45 + amp * 0.45) + ')'
          : 'rgba(130, 190, 255, 0.18)';
        ctx.fillRect(cx + x + shift, cy + y, step - 1.5, step - 1.5);
      }
    }
    ctx.restore();
  }

  function drawBathSteam(ctx, w, h, t, intensity, foreground) {
    ctx.save();
    for (var i = 0; i < STEAM_PUFFS.length; i++) {
      if ((i % 2 === 0) !== foreground) continue;
      var puff = STEAM_PUFFS[i];
      var progress = ((t * puff.speed + puff.phase) % 1 + 1) % 1;
      var px = w * puff.x + Math.sin(t * 0.7 + puff.phase) * 32;
      var py = h * (1.08 - progress * 0.92);
      var rad = Math.min(w, h) * puff.size * (0.8 + progress * 0.65);
      var a = puff.alpha * intensity * Math.sin(progress * Math.PI) * (foreground ? 0.55 : 0.9);
      if (a <= 0.01) continue;

      var sg = ctx.createRadialGradient(px, py, rad * 0.1, px, py, rad);
      sg.addColorStop(0, 'rgba(255, 250, 240, ' + a.toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(255, 250, 240, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 绿幕录音棚前景电容麦克风支架（严格还原参考图 1 右侧蓝灰机身 + 金属蛛网防震架）
   */
  function drawGreenStudioMicStand(ctx, layout, st) {
    var u = layout.unit;
    var micX = layout.cx + u * 0.66;
    var micY = layout.cy - u * 0.44;
    var vib = st.audioAmp * Math.sin(st.time * 48) * 2.5;

    ctx.save();
    ctx.translate(micX + vib, micY);

    // 垂落金属立杆（向右延伸至底部）
    var standX = u * 0.24;
    var poleGrad = ctx.createLinearGradient(standX - 6, 0, standX + 6, 0);
    poleGrad.addColorStop(0, '#5E666E');
    poleGrad.addColorStop(0.45, '#CFD6DC');
    poleGrad.addColorStop(1, '#474E55');
    ctx.fillStyle = poleGrad;
    ctx.fillRect(standX - 5, u * 0.16, 10, layout.height - micY + 40);

    // 横向悬臂连接件
    ctx.fillStyle = '#8F98A0';
    ctx.fillRect(u * 0.08, u * 0.14, standX - u * 0.05, 8);
    ctx.beginPath();
    ctx.arc(standX, u * 0.18, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#6D757D';
    ctx.fill();

    // 垂落黑色 XLR 音频线
    ctx.beginPath();
    ctx.moveTo(0, u * 0.42);
    ctx.bezierCurveTo(0, u * 0.65, standX * 0.85, u * 0.56, standX - 4, u * 0.88);
    ctx.strokeStyle = '#24272B';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 底部 XLR 黑色插头
    ctx.fillStyle = '#2A2D32';
    ctx.fillRect(-u * 0.04, u * 0.27, u * 0.08, u * 0.16);

    // 电容麦蓝色金属机身（图 1 同款灰蓝）
    var bodyW = u * 0.19;
    var bodyH = u * 0.28;
    var bodyGrad = ctx.createLinearGradient(-bodyW * 0.5, 0, bodyW * 0.5, 0);
    bodyGrad.addColorStop(0, '#2C4D6B');
    bodyGrad.addColorStop(0.38, '#5583A8');
    bodyGrad.addColorStop(0.72, '#355B7D');
    bodyGrad.addColorStop(1, '#1E364D');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-bodyW * 0.5, -u * 0.01, bodyW, bodyH, 5) : ctx.rect(-bodyW * 0.5, -u * 0.01, bodyW, bodyH);
    ctx.fill();

    // 电容麦银灰防喷网头
    var headW = u * 0.205;
    var headH = u * 0.25;
    var headGrad = ctx.createLinearGradient(-headW * 0.5, 0, headW * 0.5, 0);
    headGrad.addColorStop(0, '#727980');
    headGrad.addColorStop(0.35, '#D4DADF');
    headGrad.addColorStop(0.7, '#99A1A8');
    headGrad.addColorStop(1, '#585E64');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-headW * 0.5, -headH, headW, headH + 4, [16, 16, 3, 3]) : ctx.rect(-headW * 0.5, -headH, headW, headH + 4);
    ctx.fill();

    // 金属细网纹
    ctx.strokeStyle = 'rgba(42, 48, 54, 0.28)';
    ctx.lineWidth = 1;
    for (var gy = -headH + 6; gy < -2; gy += 5) {
      ctx.beginPath();
      ctx.moveTo(-headW * 0.44, gy);
      ctx.lineTo(headW * 0.44, gy);
      ctx.stroke();
    }

    // 金属防震蛛网夹
    ctx.strokeStyle = '#ADB6BE';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-u * 0.19, u * 0.03);
    ctx.lineTo(-u * 0.22, u * 0.26);
    ctx.lineTo(u * 0.22, u * 0.26);
    ctx.lineTo(u * 0.19, u * 0.03);
    ctx.stroke();

    ctx.strokeStyle = '#383E44';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-u * 0.19, u * 0.06);
    ctx.lineTo(u * 0.19, u * 0.22);
    ctx.moveTo(u * 0.19, u * 0.06);
    ctx.lineTo(-u * 0.19, u * 0.22);
    ctx.stroke();

    ctx.restore();
  }

  // ==================== 2. 奶蛙主体哑光粘土绘制 ====================

  /**
   * 脚底柔和环境投影（无硬边）
   */
  function drawFloorShadow(ctx, layout, st) {
    var u = layout.unit;
    var sp = st.springs;
    var collapse = clamp(sp.collapseProgress.value, 0, 1);
    var sit = clamp(sp.sitProgress.value, 0, 1);
    var bounce = sp.bodyBounceY.value;

    var rx = u * (0.58 + collapse * 0.34 + sit * 0.12 - bounce * 0.08);
    var ry = u * (0.14 + collapse * 0.05);
    var sx = layout.cx + sp.bodyOffsetX.value * u * 0.22;
    var sy = layout.floorY + u * 0.02;

    ctx.save();
    var sh = ctx.createRadialGradient(sx, sy, rx * 0.08, sx, sy, Math.max(10, rx));
    sh.addColorStop(0, 'rgba(54, 38, 18, 0.28)');
    sh.addColorStop(0.55, 'rgba(54, 38, 18, 0.12)');
    sh.addColorStop(1, 'rgba(54, 38, 18, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(sx, sy, Math.max(10, rx), Math.max(5, ry), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 绘制单条腿与带深橄榄灰黑渐变的青蛙蹼状脚掌（参考图 2 / 3 / 5）
   */
  function drawLegAndFoot(ctx, side, u, dodgeLift, sit, collapse, t, lvl) {
    var hipX = side * u * (0.23 + sit * 0.08);
    var hipY = u * (0.42 + sit * 0.08);
    var ankleX = side * u * (0.31 + sit * 0.16);
    var ankleY = u * (0.87 - dodgeLift * 0.24 - sit * 0.08);
    var footWiggle = (lvl >= 3 ? Math.sin(t * 28 + side) * 0.08 : 0) + dodgeLift * side * 0.25;

    ctx.save();

    // 大腿向脚踝收窄的粘土肌肉腿
    var legGrad = ctx.createLinearGradient(hipX, hipY, ankleX, ankleY + u * 0.1);
    legGrad.addColorStop(0, P.bodyMid);
    legGrad.addColorStop(0.45, '#E4981B');
    legGrad.addColorStop(0.82, '#B6771E');
    legGrad.addColorStop(1, P.limbMid);

    ctx.fillStyle = legGrad;
    ctx.beginPath();
    ctx.moveTo(hipX - side * u * 0.15, hipY - u * 0.04);
    ctx.quadraticCurveTo(
      lerp(hipX, ankleX, 0.45) - side * u * 0.12,
      lerp(hipY, ankleY, 0.55),
      ankleX - side * u * 0.055,
      ankleY
    );
    ctx.lineTo(ankleX + side * u * 0.065, ankleY);
    ctx.quadraticCurveTo(
      lerp(hipX, ankleX, 0.5) + side * u * 0.16,
      lerp(hipY, ankleY, 0.45),
      hipX + side * u * 0.16,
      hipY - u * 0.02
    );
    ctx.closePath();
    ctx.fill();

    // 大腿内侧柔和亮黄漫反射
    var thighLight = ctx.createRadialGradient(
      hipX - side * u * 0.02,
      hipY + u * 0.12,
      2,
      hipX,
      hipY + u * 0.16,
      u * 0.22
    );
    thighLight.addColorStop(0, 'rgba(255, 224, 92, 0.45)');
    thighLight.addColorStop(1, 'rgba(255, 224, 92, 0)');
    ctx.fillStyle = thighLight;
    ctx.fill();

    // 宽扁蹼状脚掌（带深橄榄灰黑末端渐变，无硬黑边）
    ctx.translate(ankleX, ankleY + u * 0.02);
    ctx.rotate(footWiggle);

    var footDir = side;
    var footGrad = ctx.createLinearGradient(0, -u * 0.05, footDir * u * 0.22, u * 0.12);
    footGrad.addColorStop(0, '#9B752C');
    footGrad.addColorStop(0.42, '#5A4A33');
    footGrad.addColorStop(1, '#2D2822');

    ctx.fillStyle = footGrad;
    ctx.beginPath();
    ctx.ellipse(footDir * u * 0.075, u * 0.045, u * 0.155, u * 0.068, footDir * 0.08, 0, Math.PI * 2);
    ctx.fill();

    // 3 根圆润蹼状脚趾突起
    for (var ti = -1; ti <= 1; ti++) {
      var tx = footDir * u * (0.165 + (ti === 0 ? 0.032 : 0.008));
      var ty = u * (0.042 + ti * 0.028);
      ctx.beginPath();
      ctx.ellipse(tx, ty, u * 0.055, u * 0.026, footDir * (0.08 + ti * 0.18), 0, Math.PI * 2);
      ctx.fillStyle = '#332C24';
      ctx.fill();
    }

    // 脚背柔和哑光反光
    var footShine = ctx.createRadialGradient(footDir * u * 0.03, u * 0.015, 2, footDir * u * 0.05, u * 0.03, u * 0.12);
    footShine.addColorStop(0, 'rgba(210, 185, 130, 0.26)');
    footShine.addColorStop(1, 'rgba(210, 185, 130, 0)');
    ctx.fillStyle = footShine;
    ctx.beginPath();
    ctx.ellipse(footDir * u * 0.06, u * 0.035, u * 0.13, u * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 绘制手臂与带深橄榄灰黑渐变的手掌（支持自然下垂、捂大肚皮、拍地狂笑、手持道具）
   */
  function drawArmAndHand(ctx, side, u, pose, wardrobe, st, bellyTransform) {
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;
    var bend = clamp(st.springs.bodyBend.value, 0, 1);
    var held = wardrobe.held || 'none';
    var hasHeldItem = (side === 1 && held !== 'none');

    // 肩膀坐标
    var shX = side * u * (0.43 - bend * 0.05);
    var shY = u * (-0.28 + bend * 0.18);

    // 根据姿态计算肘部与手掌目标点
    var elbowX, elbowY, handX, handY, handAngle;

    if (pose === 'collapse') {
      // Lv.4 四脚朝天/拍地狂笑乱挥
      var wave = Math.sin(t * 20 + side * 1.4) * u * 0.14;
      elbowX = side * u * 0.66;
      elbowY = u * (-0.12) + wave * 0.5;
      handX = side * u * 0.78;
      handY = u * (-0.34) + wave;
      handAngle = side * -0.9;
    } else if (pose === 'start_laugh') {
      // 开局 Q 版翻版招牌动作：双臂圆润弯曲，深棕四指手掌死死捂在奶白大肚皮两侧并向内扣紧
      var startBob = Math.sin(t * 11.5) * u * 0.022;
      shX = side * u * 0.45;
      shY = u * -0.24;
      elbowX = side * u * 0.65;
      elbowY = u * 0.06 + startBob * 0.5;
      handX = side * u * 0.24 + bellyTransform.dx * 0.5;
      handY = u * 0.1 + startBob + bellyTransform.dy * 0.6;
      // 左手手指朝右(+X)，右手手指朝左(-X)，精准还原参考图双手捂肚姿态
      handAngle = side < 0 ? 0.12 : (Math.PI - 0.12);
    } else if (lvl >= 2 || bend > 0.35) {
      // 参考图 4 / 5：双手紧紧捂在奶油大肚皮两侧，随笑声高频拍打抖动！
      var slapBounce = Math.sin(t * (22 + lvl * 6) + side * 0.5) * u * (0.022 + amp * 0.045);
      elbowX = side * u * (0.64 - bend * 0.06);
      elbowY = u * (0.02 + bend * 0.16);
      handX = side * u * (0.21 - bend * 0.07) + bellyTransform.dx * 0.5;
      handY = u * (0.13 + bend * 0.12) + slapBounce + bellyTransform.dy * 0.4;
      handAngle = side * (1.28 + bend * 0.25);
    } else if (lvl === 1) {
      // Lv.1 憋笑：双肩微耸，双手贴紧肚子两侧发抖
      var shiver = Math.sin(t * 32) * u * 0.012;
      elbowX = side * u * 0.58 + shiver;
      elbowY = u * -0.02;
      handX = side * u * 0.31;
      handY = u * 0.18 + shiver;
      handAngle = side * 0.9;
    } else if (hasHeldItem) {
      // 手持道具时右手自然抬起展示
      var bob = Math.sin(t * 3.2) * u * 0.025;
      elbowX = side * u * 0.62;
      elbowY = u * 0.04;
      handX = side * u * 0.56;
      handY = u * 0.22 + bob;
      handAngle = side * 0.25;
    } else {
      // 参考图 1 / 2 / 3：自然微弯垂在身体两侧或轻搭大肚皮边缘
      var idleSway = Math.sin(t * 1.9 + side) * u * 0.014;
      elbowX = side * u * 0.56;
      elbowY = u * 0.06;
      handX = side * u * 0.46 + idleSway;
      handY = u * 0.34;
      handAngle = side * 0.32;
    }

    // 柔和手臂主体（二次贝塞尔粗胶囊管，无硬黑边）
    ctx.save();
    var armGrad = ctx.createLinearGradient(shX, shY, handX, handY);
    armGrad.addColorStop(0, P.bodyMain);
    armGrad.addColorStop(0.55, P.bodyMid);
    armGrad.addColorStop(0.84, P.limbMid);
    armGrad.addColorStop(1, P.limbTip);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = u * 0.22;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY);
    ctx.stroke();

    // 手臂受光面柔和亮黄高光（提升 3D 粘土圆润度）
    var armHi = ctx.createLinearGradient(shX, shY - u * 0.08, handX, handY);
    armHi.addColorStop(0, 'rgba(255, 232, 118, 0.55)');
    armHi.addColorStop(0.55, 'rgba(255, 224, 92, 0.16)');
    armHi.addColorStop(1, 'rgba(61, 49, 38, 0)');
    ctx.strokeStyle = armHi;
    ctx.lineWidth = u * 0.11;
    ctx.beginPath();
    ctx.moveTo(shX - side * u * 0.02, shY - u * 0.04);
    ctx.quadraticCurveTo(elbowX + side * u * 0.02, elbowY - u * 0.04, handX, handY - u * 0.02);
    ctx.stroke();

    // 西装/紧身衣袖子覆盖（仅覆盖上臂与前臂，露出深棕手掌）
    if (wardrobe.belly === 'tight_suit') {
      ctx.strokeStyle = '#252834';
      ctx.lineWidth = u * 0.235;
      ctx.beginPath();
      ctx.moveTo(shX, shY);
      ctx.quadraticCurveTo(elbowX, elbowY, lerp(elbowX, handX, 0.72), lerp(elbowY, handY, 0.72));
      ctx.stroke();
      // 白衬衫袖口
      ctx.strokeStyle = '#F6F5F0';
      ctx.lineWidth = u * 0.21;
      ctx.beginPath();
      ctx.moveTo(lerp(elbowX, handX, 0.7), lerp(elbowY, handY, 0.7));
      ctx.lineTo(lerp(elbowX, handX, 0.8), lerp(elbowY, handY, 0.8));
      ctx.stroke();
    } else if (wardrobe.belly === 'crop_top') {
      ctx.strokeStyle = '#E85D4A';
      ctx.lineWidth = u * 0.235;
      ctx.beginPath();
      ctx.moveTo(shX, shY);
      ctx.lineTo(lerp(shX, elbowX, 0.52), lerp(shY, elbowY, 0.52));
      ctx.stroke();
    }

    // 深橄榄灰黑短胖 4 指手掌（参考图 1 / 2 / 4 / 5 标志性棕手）
    ctx.translate(handX, handY);
    ctx.rotate(handAngle);

    var palmGrad = ctx.createRadialGradient(-u * 0.02, -u * 0.02, 2, 0, 0, u * 0.14);
    palmGrad.addColorStop(0, '#594A38');
    palmGrad.addColorStop(0.65, '#3B3227');
    palmGrad.addColorStop(1, '#26211B');
    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, u * 0.088, u * 0.078, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 根肉乎乎短手指（带柔和暗缝）
    for (var fi = -1; fi <= 2; fi++) {
      var fy = u * (fi * 0.036 - 0.022);
      var fx = u * (0.068 + (fi === 0 || fi === 1 ? 0.018 : 0));
      ctx.beginPath();
      ctx.ellipse(fx, fy, u * 0.056, u * 0.023, fi * 0.08, 0, Math.PI * 2);
      ctx.fillStyle = '#332B22';
      ctx.fill();
    }

    // 手持道具渲染在右手掌中
    if (hasHeldItem) {
      drawHeldItem(ctx, held, u, t, lvl, amp);
    }

    ctx.restore();
  }

  /**
   * 手持道具（大蒲扇 / 烤串 / 枸杞保温杯）
   */
  function drawHeldItem(ctx, heldId, u, t, lvl, amp) {
    ctx.save();
    ctx.translate(u * 0.04, -u * 0.02);

    if (heldId === 'palm_fan') {
      var fanWave = Math.sin(t * (4 + lvl * 4 + amp * 10)) * 0.32;
      ctx.rotate(-0.8 + fanWave);
      // 竹柄
      ctx.strokeStyle = '#9C6D32';
      ctx.lineWidth = u * 0.034;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, u * 0.08);
      ctx.lineTo(0, -u * 0.2);
      ctx.stroke();
      // 葵扇面
      var fg = ctx.createRadialGradient(0, -u * 0.34, u * 0.04, 0, -u * 0.34, u * 0.24);
      fg.addColorStop(0, '#F5DF9B');
      fg.addColorStop(0.82, '#D7B05A');
      fg.addColorStop(1, '#A97F34');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.34, u * 0.22, u * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      // 编织纹路
      ctx.strokeStyle = 'rgba(130, 88, 30, 0.35)';
      ctx.lineWidth = 1.4;
      for (var k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.17);
        ctx.lineTo(k * u * 0.08, -u * 0.48);
        ctx.stroke();
      }
    } else if (heldId === 'bbq_skewer') {
      ctx.rotate(-0.65);
      // 竹签
      ctx.strokeStyle = '#D9B675';
      ctx.lineWidth = u * 0.018;
      ctx.beginPath();
      ctx.moveTo(0, u * 0.1);
      ctx.lineTo(0, -u * 0.46);
      ctx.stroke();
      // 烤肉块 + 葱段 + 孜然粒
      var chunks = [
        { y: -0.14, c: '#8F3F1B', w: 0.068, h: 0.048 },
        { y: -0.22, c: '#C46829', w: 0.062, h: 0.044 },
        { y: -0.29, c: '#6EA346', w: 0.052, h: 0.032 },
        { y: -0.36, c: '#9B421A', w: 0.066, h: 0.046 }
      ];
      for (var ci = 0; ci < chunks.length; ci++) {
        var ch = chunks[ci];
        ctx.fillStyle = ch.c;
        ctx.beginPath();
        ctx.ellipse(0, u * ch.y, u * ch.w, u * ch.h, 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      // 滋滋香气线
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      var sOff = Math.sin(t * 6) * u * 0.025;
      ctx.beginPath();
      ctx.moveTo(-u * 0.03, -u * 0.45);
      ctx.quadraticCurveTo(-u * 0.06 + sOff, -u * 0.54, -u * 0.02, -u * 0.62);
      ctx.stroke();
    } else if (heldId === 'goji_thermos') {
      ctx.rotate(-0.35);
      // 不锈钢养生保温杯身
      var cg = ctx.createLinearGradient(-u * 0.09, 0, u * 0.09, 0);
      cg.addColorStop(0, '#9E322F');
      cg.addColorStop(0.42, '#DE5B52');
      cg.addColorStop(1, '#6E1E1D');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-u * 0.085, -u * 0.28, u * 0.17, u * 0.34, 8) : ctx.rect(-u * 0.085, -u * 0.28, u * 0.17, u * 0.34);
      ctx.fill();
      // 透明玻璃杯口与漂浮红枸杞
      ctx.fillStyle = 'rgba(255, 232, 180, 0.72)';
      ctx.fillRect(-u * 0.072, -u * 0.33, u * 0.144, u * 0.06);
      ctx.fillStyle = '#D92626';
      ctx.beginPath();
      ctx.ellipse(-u * 0.03, -u * 0.3, u * 0.022, u * 0.012, 0.3, 0, Math.PI * 2);
      ctx.ellipse(u * 0.026, -u * 0.305, u * 0.022, u * 0.012, -0.4, 0, Math.PI * 2);
      ctx.fill();
      // 杯身金色“养生”小圆章
      ctx.fillStyle = 'rgba(255, 226, 130, 0.85)';
      ctx.beginPath();
      ctx.arc(0, -u * 0.11, u * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 核心奶蛙一体哑光粘土躯干 + 柔和羽化奶白大肚皮 + 果冻波纹 + 肚皮装 + 肚皮涂鸦
   */
  function drawBodyAndBelly(ctx, u, st, wardrobe, pose) {
    var sp = st.springs;
    var bend = clamp(sp.bodyBend.value, 0, 1);
    var squash = clamp(sp.bodySquash.value, -0.35, 0.35);
    var amp = st.audioAmp;
    var t = st.time;

    // 肚皮果冻弹性形变
    var bScaleX = clamp(sp.bellyScaleX.value, 0.78, 1.24);
    var bScaleY = clamp(sp.bellyScaleY.value, 0.78, 1.24);
    var bDx = sp.bellyX.value * u * 0.08;
    var bDy = sp.bellyY.value * u * 0.08;
    var dent = clamp(sp.bellyDent.value, 0, 1.2);

    // 整体无分界葫芦形流线身躯（严格参考图 2 / 3 / 4 / 5 比例：窄溜肩 + 超圆饱满大肚子）
    ctx.save();
    ctx.scale(1 - squash * 0.22, 1 + squash * 0.24);

    // 躯干主路径（从颈肩平滑过渡到圆润大肚子与臀部）
    ctx.beginPath();
    if (bend > 0.42 && pose !== 'collapse') {
      // 参考图 4：弯腰捂肚拱背轮廓（大黄馒头拱起感）
      var bShift = (bend - 0.42) / 0.58;
      ctx.moveTo(-u * (0.28 + bShift * 0.12), -u * (0.64 - bShift * 0.14));
      ctx.bezierCurveTo(
        -u * 0.58, -u * (0.28 - bShift * 0.15),
        -u * 0.62, u * 0.42,
        0, u * 0.58
      );
      ctx.bezierCurveTo(
        u * (0.68 + bShift * 0.14), u * 0.48,
        u * (0.66 + bShift * 0.12), -u * (0.32 - bShift * 0.08),
        u * (0.22 - bShift * 0.14), -u * (0.64 - bShift * 0.12)
      );
      ctx.quadraticCurveTo(0, -u * (0.76 - bShift * 0.18), -u * (0.28 + bShift * 0.12), -u * (0.64 - bShift * 0.14));
    } else {
      // 经典直立/仰天奶蛙轮廓
      ctx.moveTo(-u * 0.23, -u * 0.66);
      ctx.bezierCurveTo(
        -u * 0.44, -u * 0.36,
        -u * (0.62 * bScaleX), -u * 0.02,
        -u * (0.56 * bScaleX), u * 0.29
      );
      ctx.bezierCurveTo(
        -u * 0.48, u * 0.56,
        -u * 0.22, u * 0.62,
        0, u * 0.62
      );
      ctx.bezierCurveTo(
        u * 0.22, u * 0.62,
        u * 0.48, u * 0.56,
        u * (0.56 * bScaleX), u * 0.29
      );
      ctx.bezierCurveTo(
        u * (0.62 * bScaleX), -u * 0.02,
        u * 0.44, -u * 0.36,
        u * 0.23, -u * 0.66
      );
      ctx.closePath();
    }

    // 哑光粘土主漫反射径向渐变（顶偏左柔和暖光 -> 饱和明黄 -> 底部橘金次表面阴影）
    var bodyGrad = ctx.createRadialGradient(-u * 0.16, -u * 0.38, u * 0.06, 0, u * 0.05, u * 0.92);
    bodyGrad.addColorStop(0, P.bodyLight);
    bodyGrad.addColorStop(0.45, P.bodyMain);
    bodyGrad.addColorStop(0.78, P.bodyMid);
    bodyGrad.addColorStop(1, P.bodyShadow);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 身体底部柔和环境遮蔽（增强厚重粘土体积感）
    ctx.save();
    ctx.clip();

    var bottomShade = ctx.createLinearGradient(0, u * 0.24, 0, u * 0.66);
    bottomShade.addColorStop(0, 'rgba(176, 98, 12, 0)');
    bottomShade.addColorStop(1, 'rgba(148, 76, 8, 0.42)');
    ctx.fillStyle = bottomShade;
    ctx.fillRect(-u, u * 0.2, u * 2, u * 0.6);

    // ===== 标志性自然羽化奶油大肚皮（多层柔边，严禁硬轮廓线） =====
    var isStart = pose === 'start_laugh';
    var bellyCx = bDx - bend * u * 0.08;
    var bellyCy = u * (isStart ? 0.08 : (0.1 + bend * 0.09)) + bDy;
    var bellyRx = u * (isStart ? 0.48 : 0.45) * bScaleX;
    var bellyRy = u * (isStart ? 0.44 : 0.41) * bScaleY;

    // 外层羽化暖过渡
    var bellyHalo = ctx.createRadialGradient(bellyCx, bellyCy - u * 0.04, bellyRx * 0.45, bellyCx, bellyCy, bellyRx * 1.16);
    bellyHalo.addColorStop(0, 'rgba(247, 238, 222, 0.95)');
    bellyHalo.addColorStop(0.72, 'rgba(236, 217, 184, 0.65)');
    bellyHalo.addColorStop(1, 'rgba(238, 163, 33, 0)');
    ctx.fillStyle = bellyHalo;
    ctx.beginPath();
    ctx.ellipse(bellyCx, bellyCy, bellyRx * 1.15, bellyRy * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 核心饱满哑光奶白大肚皮
    var bellyGrad = ctx.createRadialGradient(
      bellyCx - bellyRx * 0.16,
      bellyCy - bellyRy * 0.22,
      bellyRx * 0.08,
      bellyCx,
      bellyCy + bellyRy * 0.06,
      bellyRx * 1.05
    );
    bellyGrad.addColorStop(0, '#FBF6EC');
    bellyGrad.addColorStop(0.62, P.bellyLight);
    bellyGrad.addColorStop(0.88, P.bellyEdge);
    bellyGrad.addColorStop(1, 'rgba(223, 206, 178, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(bellyCx, bellyCy, bellyRx, bellyRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 被戳时产生的柔和果冻凹陷阴影
    if (dent > 0.05) {
      var dentGrad = ctx.createRadialGradient(bellyCx, bellyCy, 2, bellyCx, bellyCy, bellyRx * 0.45);
      dentGrad.addColorStop(0, 'rgba(146, 108, 62, ' + clamp(dent * 0.28, 0, 0.34).toFixed(3) + ')');
      dentGrad.addColorStop(1, 'rgba(146, 108, 62, 0)');
      ctx.fillStyle = dentGrad;
      ctx.beginPath();
      ctx.ellipse(bellyCx, bellyCy, bellyRx * 0.45, bellyRy * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 果冻回弹波纹
    for (var ri = 0; ri < st.bellyRipples.length; ri++) {
      var rip = st.bellyRipples[ri];
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (rip.alpha * 0.65).toFixed(3) + ')';
      ctx.lineWidth = 3 * rip.alpha + 1;
      ctx.beginPath();
      ctx.ellipse(
        rip.lx * u + bDx * 0.5,
        rip.ly * u + bDy * 0.5,
        rip.radius * u,
        rip.radius * u * 0.85,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // 肚皮涂鸦（随肚皮果冻弹性同步形变）
    if (wardrobe.doodle && wardrobe.doodle !== 'none') {
      drawBellyDoodle(ctx, wardrobe.doodle, bellyCx, bellyCy, bellyRx, bellyRy, u);
    }

    // 肚皮服装（露脐紧身衣 / 卷边大爷汗衫 / 紧绷西装暴徒）
    if (wardrobe.belly && wardrobe.belly !== 'none') {
      drawBellyOutfit(ctx, wardrobe.belly, bellyCx, bellyCy, bellyRx, bellyRy, u, st);
    }

    // 大风扇吹风时的风压高光
    if (sp.fanFlutter.value > 0.08) {
      var flutterAlpha = sp.fanFlutter.value * 0.14 * (0.5 + 0.5 * Math.sin(t * 48));
      ctx.fillStyle = 'rgba(255, 255, 255, ' + flutterAlpha.toFixed(3) + ')';
      ctx.fillRect(-u, -u, u * 2, u * 2);
    }

    ctx.restore(); // 结束躯干 clip
    ctx.restore();

    return { dx: bDx, dy: bDy, cx: bellyCx, cy: bellyCy };
  }

  /**
   * 肚皮涂鸦（八块腹肌 / 大吉大利 / 禁止拍打 / 笑脸）
   */
  function drawBellyDoodle(ctx, doodleId, cx, cy, rx, ry, u) {
    ctx.save();
    ctx.translate(cx, cy);

    if (doodleId === 'abs') {
      // 马克笔手绘硬核八块腹肌
      ctx.strokeStyle = 'rgba(42, 34, 28, 0.72)';
      ctx.lineWidth = Math.max(2, u * 0.022);
      ctx.lineCap = 'round';
      // 腹白线
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.52);
      ctx.lineTo(0, ry * 0.56);
      ctx.stroke();
      // 四对八块肌块
      for (var row = 0; row < 4; row++) {
        var yy = -ry * 0.42 + row * ry * 0.25;
        var wRow = rx * (row === 3 ? 0.42 : 0.54);
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-wRow, yy, wRow - u * 0.015, ry * 0.2, 8) : ctx.rect(-wRow, yy, wRow - u * 0.015, ry * 0.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(u * 0.015, yy, wRow - u * 0.015, ry * 0.2, 8) : ctx.rect(u * 0.015, yy, wRow - u * 0.015, ry * 0.2);
        ctx.stroke();
      }
    } else if (doodleId === 'lucky') {
      // 喜庆大吉大利毛笔红字
      ctx.fillStyle = 'rgba(206, 36, 32, 0.86)';
      ctx.font = '900 ' + Math.round(u * 0.165) + 'px "KaiTi", "STKaiti", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('大吉', 0, -ry * 0.22);
      ctx.fillText('大利', 0, ry * 0.24);
      // 外圈印章红框
      ctx.strokeStyle = 'rgba(206, 36, 32, 0.55)';
      ctx.lineWidth = Math.max(2, u * 0.018);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-rx * 0.48, -ry * 0.52, rx * 0.96, ry * 1.04, 14) : ctx.rect(-rx * 0.48, -ry * 0.52, rx * 0.96, ry * 1.04);
      ctx.stroke();
    } else if (doodleId === 'no_slap') {
      // 禁止拍打标志
      ctx.strokeStyle = 'rgba(218, 42, 42, 0.85)';
      ctx.lineWidth = Math.max(3, u * 0.032);
      ctx.beginPath();
      ctx.arc(0, -ry * 0.08, rx * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rx * 0.24, -ry * 0.08 - rx * 0.24);
      ctx.lineTo(rx * 0.24, -ry * 0.08 + rx * 0.24);
      ctx.stroke();
      ctx.fillStyle = 'rgba(218, 42, 42, 0.88)';
      ctx.font = '900 ' + Math.round(u * 0.115) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('禁止拍打', 0, ry * 0.46);
    } else if (doodleId === 'smiley') {
      // 肚皮微笑脸
      ctx.fillStyle = 'rgba(45, 34, 24, 0.78)';
      ctx.beginPath();
      ctx.arc(-rx * 0.24, -ry * 0.15, u * 0.038, 0, Math.PI * 2);
      ctx.arc(rx * 0.24, -ry * 0.15, u * 0.038, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 34, 24, 0.78)';
      ctx.lineWidth = Math.max(2.5, u * 0.025);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.02, rx * 0.32, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * 肚皮装（露脐紧身衣 / 卷边大爷汗衫 / 紧绷西装暴徒）
   */
  function drawBellyOutfit(ctx, outfitId, cx, cy, rx, ry, u, st) {
    ctx.save();

    if (outfitId === 'crop_top') {
      // 珊瑚红勒肉露脐紧身短袖（下摆紧紧勒在大肚皮上方）
      var cg = ctx.createLinearGradient(-u * 0.5, -u * 0.5, u * 0.5, -u * 0.05);
      cg.addColorStop(0, '#FF7A63');
      cg.addColorStop(0.5, '#E85642');
      cg.addColorStop(1, '#BA3727');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(-u * 0.58, -u * 0.52);
      ctx.lineTo(u * 0.58, -u * 0.52);
      ctx.lineTo(u * 0.62, -u * 0.04);
      ctx.quadraticCurveTo(0, -u * 0.16, -u * 0.62, -u * 0.04);
      ctx.closePath();
      ctx.fill();

      // 勒肉下摆高光阴影线
      ctx.strokeStyle = 'rgba(130, 32, 20, 0.38)';
      ctx.lineWidth = u * 0.024;
      ctx.beginPath();
      ctx.moveTo(-u * 0.54, -u * 0.045);
      ctx.quadraticCurveTo(0, -u * 0.16, u * 0.54, -u * 0.045);
      ctx.stroke();

      // 胸口极简黄色笑脸印花
      ctx.fillStyle = 'rgba(255, 240, 170, 0.9)';
      ctx.font = '900 ' + Math.round(u * 0.095) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HAHA', 0, -u * 0.24);

    } else if (outfitId === 'rolled_vest') {
      // 北京比基尼：白色罗纹老大爷卷边汗衫，下摆高高卷起，大肚子畅快裸露
      var vg = ctx.createLinearGradient(-u * 0.45, -u * 0.55, u * 0.45, -u * 0.12);
      vg.addColorStop(0, '#FFFFFF');
      vg.addColorStop(0.7, '#EAE6DC');
      vg.addColorStop(1, '#CFC8B9');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(-u * 0.34, -u * 0.55);
      ctx.quadraticCurveTo(0, -u * 0.36, u * 0.34, -u * 0.55);
      ctx.lineTo(u * 0.52, -u * 0.14);
      ctx.quadraticCurveTo(0, -u * 0.24, -u * 0.52, -u * 0.14);
      ctx.closePath();
      ctx.fill();

      // 卷起来的厚实汗衫布卷边
      ctx.fillStyle = '#F7F4EC';
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.17, u * 0.46, u * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(155, 145, 130, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 露出的可爱小肚脐
      ctx.fillStyle = 'rgba(158, 128, 92, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + ry * 0.34, u * 0.032, u * 0.018, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (outfitId === 'tight_suit') {
      // 紧绷西装暴徒（崩扣前紧紧勒住，崩扣后前襟爆开露出奶油肚！）
      var popped = st.buttonsPopped;
      var gap = popped ? u * 0.24 : 0;

      // 内搭白衬衫（仅领口与中缝露出）
      if (!popped) {
        ctx.fillStyle = '#F5F4EE';
        ctx.beginPath();
        ctx.moveTo(-u * 0.16, -u * 0.56);
        ctx.lineTo(u * 0.16, -u * 0.56);
        ctx.lineTo(0, -u * 0.08);
        ctx.closePath();
        ctx.fill();
      }

      // 左右深炭黑西装衣襟
      var suitGrad = ctx.createLinearGradient(-u * 0.6, -u * 0.5, u * 0.6, u * 0.5);
      suitGrad.addColorStop(0, '#363B4B');
      suitGrad.addColorStop(0.5, '#222632');
      suitGrad.addColorStop(1, '#14171F');
      ctx.fillStyle = suitGrad;

      // 左衣襟
      ctx.beginPath();
      ctx.moveTo(-u * 0.64, -u * 0.52);
      ctx.lineTo(-u * 0.16, -u * 0.54);
      ctx.quadraticCurveTo(-gap * 0.7, -u * 0.05, -gap, u * 0.56);
      ctx.lineTo(-u * 0.64, u * 0.56);
      ctx.closePath();
      ctx.fill();

      // 右衣襟
      ctx.beginPath();
      ctx.moveTo(u * 0.64, -u * 0.52);
      ctx.lineTo(u * 0.16, -u * 0.54);
      ctx.quadraticCurveTo(gap * 0.7, -u * 0.05, gap, u * 0.56);
      ctx.lineTo(u * 0.64, u * 0.56);
      ctx.closePath();
      ctx.fill();

      // 翻领与亮红领带
      ctx.fillStyle = '#3F4659';
      ctx.beginPath();
      ctx.moveTo(-u * 0.18, -u * 0.53);
      ctx.lineTo(-u * 0.04, -u * 0.18);
      ctx.lineTo(-u * 0.24, -u * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(u * 0.18, -u * 0.53);
      ctx.lineTo(u * 0.04, -u * 0.18);
      ctx.lineTo(u * 0.24, -u * 0.28);
      ctx.closePath();
      ctx.fill();

      // 红色领带（崩扣后歪斜飞扬）
      ctx.save();
      if (popped) {
        ctx.rotate(Math.sin(st.time * 18) * 0.28 + 0.2);
      }
      ctx.fillStyle = '#C92A2A';
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.46);
      ctx.lineTo(u * 0.045, -u * 0.24);
      ctx.lineTo(0, -u * 0.12);
      ctx.lineTo(-u * 0.045, -u * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 紧绷时的放射褶皱和 3 颗快绷不住的纽扣
      if (!popped) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1.5;
        for (var bi = 0; bi < 3; bi++) {
          var by = -u * 0.04 + bi * u * 0.16;
          ctx.beginPath();
          ctx.moveTo(-u * 0.22, by - u * 0.03);
          ctx.lineTo(u * 0.22, by + u * 0.03);
          ctx.stroke();

          ctx.fillStyle = '#111319';
          ctx.beginPath();
          ctx.arc(0, by, u * 0.028, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.3)';
          ctx.beginPath();
          ctx.arc(-u * 0.008, by - u * 0.008, u * 0.008, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  // ==================== 3. 奶蛙头部、极致反差五官与头饰 ====================

  function drawHeadAndFace(ctx, u, st, wardrobe, sceneId, isStartScreen) {
    var sp = st.springs;
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;
    var bend = clamp(sp.bodyBend.value, 0, 1);
    var pitch = clamp(sp.headPitch.value, -0.5, 1.15);
    var tilt = clamp(sp.headTilt.value, -0.6, 0.6);
    var fSquash = clamp(sp.faceSquash.value, 0, 1);
    var isStudioDeadpan = !isStartScreen && (lvl === 0 && (sceneId === 'green_studio' || wardrobe.head === 'headphones') && st.exhaustedTimer <= 0 && st.dizzyTimer <= 0);

    // 头部位置随弯腰/仰天动态联动
    var headX = (isStartScreen ? u * 0.04 : 0) - bend * u * 0.24 + sp.bellyX.value * u * 0.03;
    var headY = -u * (0.78 - bend * 0.28 + Math.max(0, pitch) * (isStartScreen ? 0.06 : 0.04));

    // 左右脸颊被捏拉长量
    var cLX = clamp(sp.cheekLX.value, -0.35, 0.35) * u;
    var cLY = clamp(sp.cheekLY.value, -0.25, 0.25) * u;
    var cRX = clamp(sp.cheekRX.value, -0.35, 0.35) * u;
    var cRY = clamp(sp.cheekRY.value, -0.25, 0.25) * u;

    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(tilt - bend * 0.42);

    // 仰天狂笑时的 2.5D 透视拉高感
    var headScaleY = 1 + Math.max(0, pitch) * 0.06 - fSquash * 0.14;
    var headScaleX = 1 + fSquash * 0.12;
    ctx.scale(headScaleX, headScaleY);

    // ===== 1. 无颈界限圆润头部粘土轮廓（带捏脸拉扯软体变形） =====
    var hrX = u * 0.265;
    var hrY = u * 0.245;
    ctx.beginPath();
    ctx.moveTo(0, -hrY);
    ctx.bezierCurveTo(
      hrX * 0.96, -hrY,
      hrX + Math.max(0, cRX * 0.9), -hrY * 0.15 + cRY * 0.5,
      hrX * 1.08 + cRX, hrY * 0.42 + cRY
    );
    ctx.bezierCurveTo(
      hrX * 1.12 + cRX * 0.5, hrY * 1.15,
      hrX * 0.45, hrY * 1.25,
      0, hrY * 1.18
    );
    ctx.bezierCurveTo(
      -hrX * 0.45, hrY * 1.25,
      -hrX * 1.12 + cLX * 0.5, hrY * 1.15,
      -hrX * 1.08 + cLX, hrY * 0.42 + cLY
    );
    ctx.bezierCurveTo(
      -hrX + Math.min(0, cLX * 0.9), -hrY * 0.15 + cLY * 0.5,
      -hrX * 0.96, -hrY,
      0, -hrY
    );
    ctx.closePath();

    var headGrad = ctx.createRadialGradient(-u * 0.07, -u * 0.14, u * 0.02, 0, u * 0.02, u * 0.38);
    headGrad.addColorStop(0, '#FFE875');
    headGrad.addColorStop(0.52, P.bodyMain);
    headGrad.addColorStop(0.86, P.bodyMid);
    headGrad.addColorStop(1, '#D38514');
    ctx.fillStyle = headGrad;
    ctx.fill();

    // 憋笑 / 狂笑 / 酸辣 / 被捏脸时的红晕（开局纯白封绘保持干净粘土原色）
    var blushIntensity = isStartScreen ? 0 : clamp(
      (lvl >= 1 ? 0.18 + lvl * 0.13 : 0) + fSquash * 0.65 + (Math.hypot(cLX, cLY) + Math.hypot(cRX, cRY)) / (u * 0.5),
      0,
      0.78
    );
    if (blushIntensity > 0.05) {
      var faceShiftY = -pitch * u * 0.07;
      for (var bs = -1; bs <= 1; bs += 2) {
        var bx = bs * u * 0.165 + (bs < 0 ? cLX * 0.4 : cRX * 0.4);
        var by = u * 0.03 + faceShiftY;
        var bg = ctx.createRadialGradient(bx, by, 1, bx, by, u * 0.1);
        bg.addColorStop(0, 'rgba(255, 88, 66, ' + (blushIntensity * 0.55).toFixed(3) + ')');
        bg.addColorStop(1, 'rgba(255, 88, 66, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, u * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ===== 2. 五官位置（随仰天 pitch 上移、酸辣 fSquash 向中心收缩） =====
    var eyeBaseY = u * (-0.065 - pitch * 0.095);
    var eyeSep = u * (0.142 * (1 - fSquash * 0.42));
    var mouthY = u * (0.095 - pitch * 0.085);

    // 酸辣极端皱脸褶皱
    if (fSquash > 0.2) {
      ctx.strokeStyle = 'rgba(176, 92, 16, ' + (fSquash * 0.55).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.6, u * 0.015);
      for (var wr = 0; wr < 6; wr++) {
        var ang = (wr / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * u * 0.04, u * 0.01 + Math.sin(ang) * u * 0.03);
        ctx.lineTo(Math.cos(ang) * u * 0.11, u * 0.01 + Math.sin(ang) * u * 0.075);
        ctx.stroke();
      }
    }

    // ===== 3. 眼睛绘制（严格还原各阶段反差神态） =====
    drawEyes(ctx, u, eyeSep, eyeBaseY, st, isStudioDeadpan, fSquash, pitch, isStartScreen);

    // ===== 4. 鼻孔（憋笑 / 狂笑时微张细节） =====
    if (lvl === 1 || lvl >= 3) {
      var nSpread = u * (0.028 + (lvl === 1 ? 0.01 : 0.005));
      var nY = lerp(eyeBaseY, mouthY, 0.42);
      ctx.fillStyle = 'rgba(115, 62, 12, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-nSpread, nY, u * 0.011, u * 0.007, -0.3, 0, Math.PI * 2);
      ctx.ellipse(nSpread, nY, u * 0.011, u * 0.007, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // ===== 5. 嘴巴绘制（写实白牙口腔 + 音频振幅驱动开合） =====
    drawMouth(ctx, u, mouthY, st, isStudioDeadpan, fSquash, pitch);

    // ===== 6. 头部佩戴饰品（耳机 / 墨镜 / 未飞出假发 / 皇冠 / 浴帽） =====
    if (wardrobe.head && wardrobe.head !== 'none') {
      drawHeadwear(ctx, wardrobe.head, u, st, eyeBaseY, eyeSep);
    }

    ctx.restore();
  }

  /**
   * 五阶反差眼睛绘制
   */
  function drawEyes(ctx, u, sep, ey, st, isStudioDeadpan, fSquash, pitch, isStartScreen) {
    var t = st.time;
    var lvl = st.level;
    var blink = Math.sin(st.blinkProgress);
    var dizzy = st.dizzyTimer > 0;
    var exhausted = st.exhaustedTimer > 0;

    for (var side = -1; side <= 1; side += 2) {
      var ex = side * sep;
      ctx.save();
      ctx.translate(ex, ey);

      if (dizzy) {
        // 摇晃晕笑：旋转蚊香眼 + 金星
        var r = u * 0.072;
        ctx.fillStyle = P.eyeSclera;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#1E1915';
        ctx.lineWidth = Math.max(1.8, u * 0.016);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (var a = 0; a < Math.PI * 4.5; a += 0.25) {
          var sr = (a / (Math.PI * 4.5)) * r * 0.85;
          var sx = Math.cos(a + t * 9 * side) * sr;
          var sy = Math.sin(a + t * 9 * side) * sr;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

      } else if (fSquash > 0.35) {
        // 酸辣极度皱脸：> < 挤紧眼
        ctx.strokeStyle = '#2B1F16';
        ctx.lineWidth = Math.max(2.5, u * 0.025);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-side * u * 0.05, -u * 0.036);
        ctx.lineTo(side * u * 0.025, 0);
        ctx.lineTo(-side * u * 0.05, u * 0.036);
        ctx.stroke();

      } else if (lvl === 4) {
        // Lv.4 笑到缺氧失控：翻白眼/紧挤飙泪眼
        var r4 = u * 0.068;
        var eg4 = ctx.createRadialGradient(0, 0, 2, 0, 0, r4);
        eg4.addColorStop(0, '#C5F0CF');
        eg4.addColorStop(1, P.eyeScleraShade);
        ctx.fillStyle = eg4;
        ctx.beginPath();
        ctx.ellipse(0, 0, r4, r4 * 0.82, side * 0.15, 0, Math.PI * 2);
        ctx.fill();

        // 上翻颤动小瞳孔
        ctx.fillStyle = P.pupil;
        ctx.beginPath();
        ctx.arc(Math.sin(t * 25) * u * 0.012, -r4 * 0.44, r4 * 0.34, 0, Math.PI * 2);
        ctx.fill();

        // 眼角大颗晶莹泪珠
        ctx.fillStyle = P.tear;
        ctx.beginPath();
        ctx.ellipse(side * r4 * 1.05, r4 * 0.42, u * 0.032, u * 0.02, side * 0.5, 0, Math.PI * 2);
        ctx.fill();

      } else if (exhausted) {
        // 精疲力竭：无神半闭呆滞眼
        ctx.strokeStyle = '#3A2918';
        ctx.lineWidth = Math.max(2.2, u * 0.02);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.058, 0);
        ctx.quadraticCurveTo(0, u * 0.028, u * 0.058, 0);
        ctx.stroke();

      } else if (lvl >= 2) {
        // 参考图 4 / 5：弯腰/仰天狂笑时极度挤成向上弯月缝！
        ctx.strokeStyle = '#2B1B11';
        ctx.lineWidth = Math.max(2.8, u * (0.026 + (lvl === 3 ? 0.005 : 0)));
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (pitch > 0.45) {
          // 仰天狂笑：眼角随脸颊向上挤出饱满笑弧
          ctx.moveTo(-u * 0.064, u * 0.014);
          ctx.quadraticCurveTo(0, -u * 0.048, u * 0.064, u * 0.006);
        } else {
          // 弯腰捂肚笑：眯成开心厚重月牙
          ctx.moveTo(-u * 0.068, u * 0.018);
          ctx.quadraticCurveTo(0, -u * 0.046, u * 0.068, u * 0.014);
        }
        ctx.stroke();

        // 眼下笑出的柔和粘土苹果肌褶
        ctx.strokeStyle = 'rgba(180, 108, 18, 0.34)';
        ctx.lineWidth = Math.max(1.5, u * 0.013);
        ctx.beginPath();
        ctx.moveTo(-u * 0.052, u * 0.044);
        ctx.quadraticCurveTo(0, u * 0.022, u * 0.052, u * 0.044);
        ctx.stroke();

        // Lv.3 笑出眼角泪花（开局纯白封绘保持干净）
        if (lvl >= 3 && !isStartScreen) {
          ctx.fillStyle = 'rgba(116, 210, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(side * u * 0.072, u * 0.028, u * 0.024, u * 0.014, side * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }

      } else if (isStudioDeadpan) {
        // 参考图 1：绿幕录音棚戴耳机——眼皮下垂半眯、一脸无语被迫营业态！
        var sr = u * 0.066;
        // 眼窝微凹阴影
        var sock = ctx.createRadialGradient(0, 0, sr * 0.3, 0, 0, sr * 1.4);
        sock.addColorStop(0, 'rgba(176, 102, 14, 0.32)');
        sock.addColorStop(1, 'rgba(176, 102, 14, 0)');
        ctx.fillStyle = sock;
        ctx.beginPath();
        ctx.arc(0, 0, sr * 1.4, 0, Math.PI * 2);
        ctx.fill();

        // 下半露出淡米黄/微绿眼白与纯黑瞳孔
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, u * 0.008, sr, sr * 0.62 * (1 - blink * 0.85), side * -0.14, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = '#D5DFC8';
        ctx.fillRect(-sr, -sr, sr * 2, sr * 2);
        ctx.fillStyle = P.pupil;
        ctx.beginPath();
        ctx.arc(st.lookX * u * 0.014, u * 0.008 + st.lookY * u * 0.01, sr * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 垂下的厚实无语上眼皮（严格还原图 1 灵魂！）
        ctx.fillStyle = '#EFA621';
        ctx.beginPath();
        ctx.moveTo(-sr * 1.15, -sr * 0.9);
        ctx.lineTo(sr * 1.15, -sr * 0.9);
        ctx.lineTo(sr * 1.12, side < 0 ? -sr * 0.02 : sr * 0.12);
        ctx.quadraticCurveTo(0, sr * 0.02, -sr * 1.12, side < 0 ? sr * 0.12 : -sr * 0.02);
        ctx.closePath();
        ctx.fill();

        // 上眼睑极柔暗影边缘
        ctx.strokeStyle = 'rgba(72, 42, 14, 0.55)';
        ctx.lineWidth = Math.max(1.5, u * 0.014);
        ctx.beginPath();
        ctx.moveTo(-sr * 0.95, side < 0 ? sr * 0.08 : -sr * 0.06);
        ctx.quadraticCurveTo(0, -sr * 0.02, sr * 0.95, side < 0 ? -sr * 0.06 : sr * 0.08);
        ctx.stroke();

      } else {
        // 参考图 2 / 3：经典 Lv.0 死鱼眼待机（微凸淡薄荷绿眼白 + 大黑瞳孔）及 Lv.1 憋笑微眯
        var er = u * 0.072;
        var openRatio = clamp(1 - blink * 0.92 - (lvl === 1 ? 0.32 : 0), 0.06, 1);

        // 微凸眼眶外侧柔和体积过渡
        var rim = ctx.createRadialGradient(0, 0, er * 0.72, 0, 0, er * 1.24);
        rim.addColorStop(0, 'rgba(182, 122, 22, 0.32)');
        rim.addColorStop(1, 'rgba(182, 122, 22, 0)');
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.arc(0, 0, er * 1.24, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, er, er * openRatio, 0, 0, Math.PI * 2);
        ctx.clip();

        // 标志性淡薄荷绿眼白（径向渐变立体球感）
        var scGrad = ctx.createRadialGradient(-er * 0.25, -er * 0.25, er * 0.1, 0, 0, er);
        scGrad.addColorStop(0, '#B2E6BE');
        scGrad.addColorStop(0.65, P.eyeSclera);
        scGrad.addColorStop(1, P.eyeScleraShade);
        ctx.fillStyle = scGrad;
        ctx.fillRect(-er, -er, er * 2, er * 2);

        // 呆滞纯黑圆瞳孔（轻微注视手指）
        var px = st.lookX * er * 0.22;
        var py = st.lookY * er * 0.18;
        ctx.fillStyle = P.pupil;
        ctx.beginPath();
        ctx.arc(px, py, er * 0.56, 0, Math.PI * 2);
        ctx.fill();

        // 极克制的哑光微反光（保持死鱼眼质感，不变成二次元大眼）
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.beginPath();
        ctx.arc(px - er * 0.18, py - er * 0.18, er * 0.13, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    }
  }

  /**
   * 嘴巴绘制：死鱼眼极细直线 / 憋笑抽搐 / 机械假笑 / 弯腰与仰天狂笑写实白牙深红口腔
   */
  function drawMouth(ctx, u, my, st, isStudioDeadpan, fSquash, pitch) {
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;
    var forcedPull = clamp(st.springs.mouthPull.value, 0, 1.2);
    var exhausted = st.exhaustedTimer > 0;

    ctx.save();
    ctx.translate(0, my);

    if (fSquash > 0.35) {
      // 酸辣皱脸：挤成极小“※/米”字嘴
      ctx.strokeStyle = '#4A2416';
      ctx.lineWidth = Math.max(2, u * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-u * 0.045, 0);
      ctx.quadraticCurveTo(0, -u * 0.025, u * 0.045, 0);
      ctx.moveTo(-u * 0.025, -u * 0.025);
      ctx.lineTo(u * 0.025, u * 0.025);
      ctx.stroke();

    } else if (forcedPull > 0.22) {
      // 被手指强行上下扒嘴 -> 僵硬机械假笑白牙！
      var mw = u * (0.145 + forcedPull * 0.035);
      var mh = u * (0.045 + forcedPull * 0.075);
      ctx.fillStyle = P.mouthInside;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-mw, -mh * 0.5, mw * 2, mh, 8) : ctx.rect(-mw, -mh * 0.5, mw * 2, mh);
      ctx.fill();

      // 机械整齐上下白牙
      ctx.fillStyle = P.teeth;
      ctx.fillRect(-mw * 0.88, -mh * 0.45, mw * 1.76, mh * 0.34);
      ctx.fillRect(-mw * 0.85, mh * 0.11, mw * 1.7, mh * 0.32);
      ctx.strokeStyle = 'rgba(160, 150, 140, 0.5)';
      ctx.lineWidth = 1;
      for (var ti = -3; ti <= 3; ti++) {
        ctx.beginPath();
        ctx.moveTo(ti * mw * 0.24, -mh * 0.45);
        ctx.lineTo(ti * mw * 0.24, mh * 0.43);
        ctx.stroke();
      }

    } else if (exhausted) {
      // 精疲力竭：微微张嘴吐出半截粉红小舌头喘气
      var gasp = Math.sin(t * 7) * u * 0.014;
      ctx.fillStyle = P.mouthInside;
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 0.078, u * 0.042 + Math.max(0, gasp), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.tongue;
      ctx.beginPath();
      ctx.ellipse(0, u * 0.048 + gasp * 0.5, u * 0.048, u * 0.046, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (lvl === 0) {
      if (isStudioDeadpan) {
        // 参考图 1：略带无语微抿小弧嘴
        ctx.fillStyle = '#2B1813';
        ctx.beginPath();
        ctx.moveTo(-u * 0.075, -u * 0.004);
        ctx.quadraticCurveTo(0, u * 0.026, u * 0.075, -u * 0.004);
        ctx.quadraticCurveTo(0, u * 0.005, -u * 0.075, -u * 0.004);
        ctx.closePath();
        ctx.fill();
      } else {
        // 参考图 2 / 3：经典死鱼眼极细直线小嘴（带一点极淡下唇暗部）
        ctx.strokeStyle = 'rgba(84, 58, 32, 0.72)';
        ctx.lineWidth = Math.max(1.8, u * 0.014);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.088, 0);
        ctx.quadraticCurveTo(0, u * 0.006, u * 0.088, 0);
        ctx.stroke();
      }

    } else if (lvl === 1) {
      // Lv.1 憋笑破防：嘴角疯狂抽搐紧抿 + 偶尔噗嗤漏气小缝
      var twitch = Math.sin(t * 36) * u * 0.014;
      var leakOpen = amp * u * 0.03;
      ctx.strokeStyle = '#3B2314';
      ctx.lineWidth = Math.max(2.2, u * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-u * 0.095, -u * 0.008 + twitch);
      ctx.bezierCurveTo(-u * 0.04, u * 0.022, u * 0.04, -u * 0.012, u * 0.095, -u * 0.014 - twitch);
      ctx.stroke();

      if (leakOpen > u * 0.008) {
        ctx.fillStyle = P.mouthInside;
        ctx.beginPath();
        ctx.ellipse(0, u * 0.008, u * 0.036, leakOpen, 0, 0, Math.PI * 2);
        ctx.fill();
      }

    } else {
      // ===== 参考图 4 / 5 灵魂还原：弯腰/仰天极度张大嘴 + 写实上下排白牙 + 深红口腔 =====
      var levelOpen = lvl === 2 ? 0.56 : (lvl === 3 ? 0.88 : 1.05);
      // 音频包络精准驱动下巴开合！
      var openAmt = clamp(levelOpen * 0.58 + amp * 0.72 + Math.sin(t * 24) * 0.06, 0.34, 1.25);

      var mw2 = u * (0.145 + openAmt * 0.042);
      var mh2 = u * (0.095 + openAmt * 0.125);
      var isSkyward = (pitch > 0.42);

      // 外唇柔和立体包裹暗影
      ctx.fillStyle = 'rgba(170, 92, 16, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, mh2 * 0.14, mw2 * 1.12, mh2 * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      // 口腔深邃洞口形状（仰天时呈参考图 5 上拱大张嘴，弯腰时呈参考图 4 宽咧狂笑嘴）
      ctx.save();
      ctx.beginPath();
      if (isSkyward) {
        ctx.moveTo(-mw2, mh2 * 0.28);
        ctx.bezierCurveTo(-mw2 * 0.96, -mh2 * 0.76, mw2 * 0.96, -mh2 * 0.76, mw2, mh2 * 0.28);
        ctx.bezierCurveTo(mw2 * 0.78, mh2 * 0.78, -mw2 * 0.78, mh2 * 0.78, -mw2, mh2 * 0.28);
      } else {
        ctx.moveTo(-mw2, -mh2 * 0.22);
        ctx.quadraticCurveTo(0, -mh2 * 0.5, mw2, -mh2 * 0.22);
        ctx.bezierCurveTo(mw2 * 0.92, mh2 * 0.88, -mw2 * 0.92, mh2 * 0.88, -mw2, -mh2 * 0.22);
      }
      ctx.closePath();

      var cavGrad = ctx.createRadialGradient(0, mh2 * 0.08, u * 0.01, 0, mh2 * 0.1, mw2 * 1.1);
      cavGrad.addColorStop(0, '#1D080B');
      cavGrad.addColorStop(0.65, '#3E1117');
      cavGrad.addColorStop(1, P.mouthRoof);
      ctx.fillStyle = cavGrad;
      ctx.fill();

      // 裁剪在口腔内绘制舌头与上下写实白牙
      ctx.clip();

      // 颤动的肉粉色舌头
      var tongueGrad = ctx.createRadialGradient(0, mh2 * 0.55, 2, 0, mh2 * 0.55, mw2 * 0.75);
      tongueGrad.addColorStop(0, '#EB838A');
      tongueGrad.addColorStop(1, '#A63A43');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(0, mh2 * 0.56 + Math.sin(t * 32) * u * 0.008, mw2 * 0.68, mh2 * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // 写实上排白牙（带温和弧形、淡阴影与逼真牙缝，参考图 4 / 5 最核心反差感！）
      var topY = isSkyward ? -mh2 * 0.56 : -mh2 * 0.42;
      var toothH = mh2 * 0.26;
      var tGrad = ctx.createLinearGradient(0, topY, 0, topY + toothH);
      tGrad.addColorStop(0, P.teethShade);
      tGrad.addColorStop(0.35, P.teeth);
      tGrad.addColorStop(1, '#E8E4DC');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(-mw2 * 0.88, topY + toothH * 0.7);
      ctx.quadraticCurveTo(0, topY - toothH * 0.4, mw2 * 0.88, topY + toothH * 0.7);
      ctx.lineTo(mw2 * 0.82, topY + toothH * 1.48);
      ctx.quadraticCurveTo(0, topY + toothH * 0.65, -mw2 * 0.82, topY + toothH * 1.48);
      ctx.closePath();
      ctx.fill();

      // 上排细微齿缝
      ctx.strokeStyle = 'rgba(138, 128, 118, 0.42)';
      ctx.lineWidth = 1;
      for (var ui = -3; ui <= 3; ui++) {
        var ux = ui * mw2 * 0.22;
        ctx.beginPath();
        ctx.moveTo(ux, topY);
        ctx.lineTo(ux, topY + toothH * 1.45);
        ctx.stroke();
      }

      // 写实下排白牙（大张嘴时清晰露出）
      if (openAmt > 0.52) {
        var botY = mh2 * 0.44;
        ctx.fillStyle = '#F2EFE8';
        ctx.beginPath();
        ctx.moveTo(-mw2 * 0.72, botY);
        ctx.quadraticCurveTo(0, botY + toothH * 0.45, mw2 * 0.72, botY);
        ctx.lineTo(mw2 * 0.78, botY + toothH * 1.15);
        ctx.quadraticCurveTo(0, botY + toothH * 1.5, -mw2 * 0.78, botY + toothH * 1.15);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(138, 128, 118, 0.35)';
        for (var li = -2; li <= 2; li++) {
          var lx = li * mw2 * 0.24;
          ctx.beginPath();
          ctx.moveTo(lx, botY);
          ctx.lineTo(lx, botY + toothH * 1.2);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 头部饰品（监听耳机 / 墨镜 / 防脱发假发 / 黄金皇冠 / 泡泡浴帽）
   */
  function drawHeadwear(ctx, headId, u, st, eyeBaseY, eyeSep) {
    ctx.save();

    if (headId === 'headphones') {
      // 参考图 1 同款专业黑色头戴监听大耳机
      ctx.strokeStyle = '#222124';
      ctx.lineWidth = u * 0.048;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -u * 0.04, u * 0.285, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();

      // 头梁柔和金属高光
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = u * 0.014;
      ctx.beginPath();
      ctx.arc(0, -u * 0.048, u * 0.295, Math.PI * 1.22, Math.PI * 1.78);
      ctx.stroke();

      // 左右厚实皮质椭圆耳罩
      for (var s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * u * 0.275, -u * 0.02);
        ctx.rotate(s * 0.14);
        var cupG = ctx.createLinearGradient(-u * 0.06, 0, u * 0.06, 0);
        cupG.addColorStop(0, '#3D3B40');
        cupG.addColorStop(0.5, '#1D1C20');
        cupG.addColorStop(1, '#111013');
        ctx.fillStyle = cupG;
        ctx.beginPath();
        ctx.ellipse(0, 0, u * 0.062, u * 0.125, 0, 0, Math.PI * 2);
        ctx.fill();
        // 耳罩外侧银色监听小标识环
        ctx.strokeStyle = 'rgba(180, 185, 195, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(s * u * 0.015, 0, u * 0.028, u * 0.064, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

    } else if (headId === 'sunglasses') {
      // 黑超墨镜：大笑时随 sunglassesSlip 滑落鼻尖，反差感拉满
      var slip = clamp(st.springs.sunglassesSlip.value, 0, 1.2);
      var sgY = eyeBaseY + slip * u * 0.085;
      var sgTilt = slip * 0.16 * Math.sin(st.time * 12);

      ctx.save();
      ctx.translate(0, sgY);
      ctx.rotate(sgTilt);

      // 镜腿与鼻梁架
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = Math.max(2.5, u * 0.02);
      ctx.beginPath();
      ctx.moveTo(-u * 0.27, -u * 0.01);
      ctx.lineTo(u * 0.27, -u * 0.01);
      ctx.stroke();

      // 左右黑超镜片
      for (var gs = -1; gs <= 1; gs += 2) {
        var lx = gs * eyeSep;
        ctx.fillStyle = '#141418';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(lx - u * 0.095, -u * 0.055, u * 0.19, u * 0.115, 10) : ctx.rect(lx - u * 0.095, -u * 0.055, u * 0.19, u * 0.115);
        ctx.fill();

        // 帅气白色斜反光条
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = u * 0.022;
        ctx.beginPath();
        ctx.moveTo(lx - u * 0.05, -u * 0.036);
        ctx.lineTo(lx - u * 0.01, u * 0.032);
        ctx.stroke();
      }
      ctx.restore();

    } else if (headId === 'wig') {
      // 防脱发假发：仅未飞出时画在头顶（飞出后在顶层按独立刚体绘制）
      if (!st.wig.detached) {
        drawWigGraphic(ctx, u, st.springs.fanFlutter.value, st.time);
      }

    } else if (headId === 'crown') {
      // 笑神纯金皇冠
      ctx.save();
      ctx.translate(0, -u * 0.245);
      var cw = u * 0.23;
      var ch = u * 0.17;
      var cg = ctx.createLinearGradient(-cw, -ch, cw, 0);
      cg.addColorStop(0, '#FFF199');
      cg.addColorStop(0.5, '#F5B822');
      cg.addColorStop(1, '#C4810A');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(-cw * 0.72, 0);
      ctx.lineTo(-cw * 0.92, -ch * 0.82);
      ctx.lineTo(-cw * 0.36, -ch * 0.38);
      ctx.lineTo(0, -ch);
      ctx.lineTo(cw * 0.36, -ch * 0.38);
      ctx.lineTo(cw * 0.92, -ch * 0.82);
      ctx.lineTo(cw * 0.72, 0);
      ctx.closePath();
      ctx.fill();

      // 红蓝宝石点缀
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.arc(0, -ch * 0.34, u * 0.024, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#29B6F6';
      ctx.beginPath();
      ctx.arc(-cw * 0.44, -ch * 0.22, u * 0.018, 0, Math.PI * 2);
      ctx.arc(cw * 0.44, -ch * 0.22, u * 0.018, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

    } else if (headId === 'shower_cap') {
      // 东北澡堂弹力泡泡浴帽
      ctx.save();
      ctx.translate(0, -u * 0.14);
      var capG = ctx.createRadialGradient(-u * 0.06, -u * 0.12, u * 0.02, 0, -u * 0.04, u * 0.34);
      capG.addColorStop(0, 'rgba(255, 224, 238, 0.92)');
      capG.addColorStop(0.65, 'rgba(246, 165, 200, 0.82)');
      capG.addColorStop(1, 'rgba(218, 120, 162, 0.86)');
      ctx.fillStyle = capG;
      ctx.beginPath();
      ctx.arc(0, -u * 0.02, u * 0.295, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(u * 0.3, u * 0.06, 0, u * 0.02);
      ctx.quadraticCurveTo(-u * 0.3, u * 0.06, -u * 0.29, -u * 0.06);
      ctx.closePath();
      ctx.fill();

      // 白色波点与松紧花边
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      var dots = [[-0.14, -0.14], [0, -0.19], [0.14, -0.13], [-0.07, -0.08], [0.08, -0.07]];
      for (var di = 0; di < dots.length; di++) {
        ctx.beginPath();
        ctx.arc(dots[di][0] * u, dots[di][1] * u, u * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(2, u * 0.02);
      ctx.beginPath();
      ctx.moveTo(-u * 0.27, -u * 0.02);
      ctx.quadraticCurveTo(0, -u * 0.07, u * 0.27, -u * 0.02);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawWigGraphic(ctx, u, windFlutter, t) {
    ctx.save();
    ctx.translate(0, -u * 0.19);
    if (windFlutter > 0.05) {
      ctx.rotate(Math.sin(t * 42) * windFlutter * 0.18);
    }
    var tufts = [
      { x: -0.2, y: 0.02, r: 0.1 },
      { x: -0.12, y: -0.06, r: 0.115 },
      { x: 0, y: -0.09, r: 0.125 },
      { x: 0.12, y: -0.06, r: 0.115 },
      { x: 0.2, y: 0.02, r: 0.1 }
    ];
    for (var i = 0; i < tufts.length; i++) {
      var tf = tufts[i];
      var wg = ctx.createRadialGradient(tf.x * u - u * 0.02, tf.y * u - u * 0.03, 2, tf.x * u, tf.y * u, tf.r * u);
      wg.addColorStop(0, '#4E3929');
      wg.addColorStop(0.6, '#2E2118');
      wg.addColorStop(1, '#1A120D');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(tf.x * u, tf.y * u, tf.r * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ==================== 4. 飞散假发、崩飞扣子、情绪粒子 ====================

  function drawDetachedPhysicsItems(ctx, layout, st) {
    var u = layout.unit;

    // 飞出的防脱发假发
    if (st.wig.detached) {
      ctx.save();
      ctx.translate(layout.cx + st.wig.x * u, layout.cy + st.wig.y * u);
      ctx.rotate(st.wig.angle);
      drawWigGraphic(ctx, u, 0.3, st.time);
      ctx.restore();
    }

    // 紧绷西装崩飞的纽扣
    for (var i = 0; i < st.flyingButtons.length; i++) {
      var b = st.flyingButtons[i];
      ctx.save();
      ctx.globalAlpha = b.alpha;
      ctx.translate(layout.cx + b.x * u, layout.cy + b.y * u);
      ctx.rotate(b.angle);
      ctx.fillStyle = '#181A22';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(-b.radius * u * 0.28, -b.radius * u * 0.22, b.radius * u * 0.16, 0, Math.PI * 2);
      ctx.arc(b.radius * u * 0.28, b.radius * u * 0.22, b.radius * u * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(ctx, layout, st) {
    var u = layout.unit;

    // 头顶晕笑盘旋金星
    if (st.dizzyTimer > 0) {
      var hx = layout.cx + st.springs.bodyOffsetX.value * u * 0.22;
      var hy = layout.cy - u * 1.12;
      ctx.save();
      for (var si = 0; si < 3; si++) {
        var ang = st.time * 4.5 + (si * Math.PI * 2) / 3;
        var sx = hx + Math.cos(ang) * u * 0.26;
        var sy = hy + Math.sin(ang) * u * 0.08;
        drawStar(ctx, sx, sy, u * 0.055, '#FFD23F');
      }
      ctx.restore();
    }

    // 精疲力竭时头顶缓慢冒虚汗
    if (st.exhaustedTimer > 0) {
      var swx = layout.cx + u * 0.22;
      var swy = layout.cy - u * 0.56 + ((st.time * 0.6) % 1) * u * 0.18;
      ctx.save();
      ctx.fillStyle = 'rgba(116, 210, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(swx, swy - u * 0.045);
      ctx.quadraticCurveTo(swx + u * 0.035, swy + u * 0.01, swx, swy + u * 0.03);
      ctx.quadraticCurveTo(swx - u * 0.035, swy + u * 0.01, swx, swy - u * 0.045);
      ctx.fill();
      ctx.restore();
    }

    // 动态粒子群
    for (var i = 0; i < st.particles.length; i++) {
      var pt = st.particles[i];
      var px = layout.cx + pt.x * u;
      var py = layout.cy + pt.y * u;
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.translate(px, py);
      ctx.rotate(pt.rotation);

      if (pt.type === 'question' || pt.type === 'ha') {
        ctx.font = '900 ' + Math.round(u * (pt.type === 'question' ? 0.2 : 0.15) * pt.size) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255, 252, 245, 0.9)';
        ctx.strokeText(pt.text || '哈!', 0, 0);
        ctx.fillStyle = pt.color || '#FF8C37';
        ctx.fillText(pt.text || '哈!', 0, 0);
      } else if (pt.type === 'tear') {
        ctx.fillStyle = P.tear;
        ctx.beginPath();
        ctx.ellipse(0, 0, u * 0.032, u * 0.018, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'feather') {
        ctx.fillStyle = pt.color || '#FFF3C4';
        ctx.beginPath();
        ctx.ellipse(0, 0, u * 0.075, u * 0.024, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'star') {
        drawStar(ctx, 0, 0, u * 0.055, pt.color || '#FFD23F');
      } else if (pt.type === 'flame') {
        ctx.fillStyle = pt.color || '#FF5436';
        ctx.beginPath();
        ctx.arc(0, 0, u * 0.042 * pt.alpha + 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'spark') {
        ctx.strokeStyle = pt.color || '#CBEFFF';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.08, 0);
        ctx.lineTo(u * 0.08, 0);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawStar(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      var a2 = a1 + Math.PI / 5;
      var x1 = Math.cos(a1) * r;
      var y1 = Math.sin(a1) * r;
      var x2 = Math.cos(a2) * r * 0.45;
      var y2 = Math.sin(a2) * r * 0.45;
      if (i === 0) ctx.moveTo(x1, y1);
      else ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ==================== 5. 跟随手指的 5 种互动道具绘制 ====================

  function drawActivePropOverlay(ctx, layout, st, activePropId) {
    if (!activePropId) return;
    var ps = st.propState;
    var hasPos = ps.x !== 0 || ps.y !== 0;
    var px = hasPos ? ps.x : layout.cx + layout.unit * 0.62;
    var py = hasPos ? ps.y : layout.cy + layout.unit * 0.1;
    var u = layout.unit;
    var t = st.time;
    var active = st.pointer.isDown;

    ctx.save();
    ctx.translate(px, py);

    if (activePropId === 'feather_duster') {
      // 鸡毛掸子（移动时自动摇摆）
      var sway = active ? Math.sin(t * 28) * 0.22 : Math.sin(t * 3) * 0.05;
      ctx.rotate(-0.55 + sway);
      // 竹柄
      ctx.strokeStyle = '#9D6B32';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, u * 0.34);
      ctx.lineTo(0, -u * 0.04);
      ctx.stroke();
      // 层叠蓬松彩色鸡毛
      var fColors = ['#FFF2C2', '#F8B968', '#E97B48', '#FCE395', '#D9643A'];
      for (var fi = 0; fi < 9; fi++) {
        var ang = ((fi - 4) / 4) * 0.85;
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = fColors[fi % fColors.length];
        ctx.beginPath();
        ctx.ellipse(0, -u * 0.14, u * 0.036, u * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

    } else if (activePropId === 'studio_mic') {
      // 手持录音棚电容麦 + 靠近嘴部时的混响声波圈
      ctx.rotate(-0.32);
      if (ps.micProximity > 0.25) {
        for (var wi = 0; wi < 3; wi++) {
          var rad = u * (0.12 + ((t * 1.4 + wi * 0.33) % 1) * 0.28);
          ctx.strokeStyle = 'rgba(116, 228, 152, ' + ((1 - rad / (u * 0.42)) * 0.7).toFixed(3) + ')';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, -u * 0.08, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#334C66';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-u * 0.055, 0, u * 0.11, u * 0.24, 6) : ctx.rect(-u * 0.055, 0, u * 0.11, u * 0.24);
      ctx.fill();
      var mg = ctx.createLinearGradient(-u * 0.065, 0, u * 0.065, 0);
      mg.addColorStop(0, '#78808A');
      mg.addColorStop(0.45, '#DCE2E8');
      mg.addColorStop(1, '#585F66');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.07, u * 0.068, u * 0.092, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (activePropId === 'industrial_fan') {
      // 工业大风扇：高速旋转扇叶 + 吹向奶蛙的多道风流线
      var dirToNaiwa = px < layout.cx ? 1 : -1;
      var fanR = u * 0.19;

      // 强风气流线
      if (active) {
        ctx.strokeStyle = 'rgba(210, 240, 255, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        for (var wl = -1; wl <= 1; wl++) {
          var shift = ((t * 3.8 + wl * 0.4) % 1) * u * 0.42;
          ctx.beginPath();
          ctx.moveTo(dirToNaiwa * (fanR + shift * 0.4), wl * u * 0.09);
          ctx.quadraticCurveTo(
            dirToNaiwa * (fanR + shift + u * 0.14),
            wl * u * 0.09 + Math.sin(t * 25 + wl) * 6,
            dirToNaiwa * (fanR + shift + u * 0.34),
            wl * u * 0.09
          );
          ctx.stroke();
        }
      }

      // 金属外壳圆框
      ctx.fillStyle = 'rgba(54, 68, 82, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, fanR, 0, Math.PI * 2);
      ctx.fill();

      // 旋转 3 片大风叶
      ctx.save();
      ctx.rotate(ps.fanSpin);
      ctx.fillStyle = '#53B7E8';
      for (var bi = 0; bi < 3; bi++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.ellipse(0, -fanR * 0.46, fanR * 0.25, fanR * 0.46, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 中心轴与金属护网
      ctx.fillStyle = '#DCE4EC';
      ctx.beginPath();
      ctx.arc(0, 0, fanR * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9BA8B4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, fanR, 0, Math.PI * 2);
      ctx.stroke();

    } else if (activePropId === 'sour_spicy') {
      // 红辣椒 + 柠檬组合（带微辣红光）
      ctx.rotate(-0.35 + Math.sin(t * 10) * 0.08);
      // 鲜红弯辣椒
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.moveTo(-u * 0.06, -u * 0.08);
      ctx.quadraticCurveTo(u * 0.09, -u * 0.06, u * 0.14, u * 0.14);
      ctx.quadraticCurveTo(-u * 0.02, u * 0.08, -u * 0.06, -u * 0.08);
      ctx.fill();
      // 绿色辣椒蒂
      ctx.strokeStyle = '#2E7D32';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-u * 0.06, -u * 0.08);
      ctx.lineTo(-u * 0.11, -u * 0.14);
      ctx.stroke();
      // 酸爽黄柠檬片
      ctx.fillStyle = '#FFE047';
      ctx.beginPath();
      ctx.arc(-u * 0.08, u * 0.08, u * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF7B8';
      ctx.beginPath();
      ctx.arc(-u * 0.08, u * 0.08, u * 0.064, 0, Math.PI * 2);
      ctx.fill();

    } else if (activePropId === 'rubber_chicken') {
      // 魔性尖叫鸡（按压时随 squeeze 挤压形变 + 尖叫波纹）
      var sq = ps.squeeze;
      if (sq > 0.1) {
        ctx.strokeStyle = 'rgba(255, 224, 71, ' + sq.toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -u * 0.12, u * (0.14 + (1 - sq) * 0.22), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.scale(1 + sq * 0.28, 1 - sq * 0.24);
      // 亮黄鸡身与细长脖
      ctx.fillStyle = '#FFD92E';
      ctx.beginPath();
      ctx.ellipse(0, u * 0.06, u * 0.09, u * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -u * 0.11, u * 0.068, 0, Math.PI * 2);
      ctx.fill();
      // 惨叫大张红嘴
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.1, u * 0.044, u * (0.036 + sq * 0.025), 0, 0, Math.PI * 2);
      ctx.fill();
      // 惊恐圆眼
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-u * 0.028, -u * 0.14, u * 0.022, 0, Math.PI * 2);
      ctx.arc(u * 0.028, -u * 0.14, u * 0.022, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141414';
      ctx.beginPath();
      ctx.arc(-u * 0.028, -u * 0.14, u * 0.01, 0, Math.PI * 2);
      ctx.arc(u * 0.028, -u * 0.14, u * 0.01, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== 6. 主渲染入口 ====================

  function drawNaiwaCharacter(ctx, layout, st, viewConfig) {
    var u = layout.unit;
    var sp = st.springs;
    var isStartScreen = !!(viewConfig && viewConfig.startScreen);
    var wardrobe = isStartScreen
      ? { head: 'none', belly: 'none', doodle: 'none', held: 'none' }
      : ((viewConfig && viewConfig.wardrobe) || { head: 'none', belly: 'none', doodle: 'none', held: 'none' });
    var sceneId = (viewConfig && viewConfig.sceneId) || 'white_studio';

    var collapse = clamp(sp.collapseProgress.value, 0, 1);
    var sit = clamp(sp.sitProgress.value, 0, 1);
    var pose = isStartScreen ? 'start_laugh' : (collapse > 0.45 ? 'collapse' : (st.level >= 2 ? 'laugh' : 'idle'));

    ctx.save();
    ctx.translate(
      layout.cx + sp.bodyOffsetX.value * u * 0.22,
      layout.cy + sp.bodyBounceY.value * u * 0.15 + sit * u * 0.14 + collapse * u * 0.26
    );

    // Lv.4 笑到缺氧仰倒打滚（顺势侧倾仰翻 + 高频抽搐）
    if (collapse > 0.02) {
      var rollShake = st.hypoxiaActive ? Math.sin(st.time * 24) * 0.12 : 0;
      ctx.rotate(collapse * -1.32 + rollShake);
    }

    // 1. 双腿与蹼状深灰黑脚掌
    drawLegAndFoot(ctx, -1, u, clamp(sp.footDodgeL.value, 0, 1), sit, collapse, st.time, st.level);
    drawLegAndFoot(ctx, 1, u, clamp(sp.footDodgeR.value, 0, 1), sit, collapse, st.time, st.level);

    // 2. 一体化哑光粘土躯干 + 柔和羽化奶白大肚皮 + 涂鸦 + 服装
    var bellyInfo = drawBodyAndBelly(ctx, u, st, wardrobe, pose);

    // 3. 头部、五官反差表情、佩戴头饰
    drawHeadAndFace(ctx, u, st, wardrobe, sceneId, isStartScreen);

    // 4. 双臂与深棕手掌（位于肚皮前层，完美呈现“捂肚狂笑”视觉）
    drawArmAndHand(ctx, -1, u, pose, wardrobe, st, bellyInfo);
    drawArmAndHand(ctx, 1, u, pose, wardrobe, st, bellyInfo);

    ctx.restore();
  }

  /**
   * 完整帧绘制（被 game.js 60fps 主循环调用）
   */
  function render(ctx, st, layout, viewConfig) {
    if (!ctx || !st || !layout) return;
    viewConfig = viewConfig || {};
    var isStartScreen = !!viewConfig.startScreen;
    var sceneId = isStartScreen ? 'start_white' : (viewConfig.sceneId || 'white_studio');
    var activePropId = isStartScreen ? null : (viewConfig.activePropId || null);

    ctx.save();

    // 镜头微震（摇晃屏幕 / 西装扣崩飞 / Lv.4 失控）
    if (st.cameraShake > 0.01) {
      var mag = st.cameraShake * 10;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. 场景背景
    drawSceneBackground(ctx, layout, sceneId, st);

    // 2. 脚底柔和环境投影
    drawFloorShadow(ctx, layout, st);

    // 3. 奶蛙主体（全姿态 + 换装 + 五官）
    drawNaiwaCharacter(ctx, layout, st, viewConfig);

    // 4. 场景前景元素（绿幕录音棚电容麦支架 / 澡堂前景暖雾）
    if (sceneId === 'green_studio') {
      drawGreenStudioMicStand(ctx, layout, st);
    } else if (sceneId === 'bathhouse') {
      drawBathSteam(ctx, layout.width, layout.height, st.time, 0.75 + st.audioAmp * 0.35, true);
    }

    // 5. 飞散假发与崩飞西装纽扣
    drawDetachedPhysicsItems(ctx, layout, st);

    // 6. 情绪粒子（眼泪 / 问号 / 哈哈 / 金星 / 羽毛 / 火焰）
    drawParticles(ctx, layout, st);

    // 7. 跟随手指的当前互动道具
    drawActivePropOverlay(ctx, layout, st, activePropId);

    // 8. 场景环境光氛围微染
    var sceneCfg = Cfg.findById ? Cfg.findById(Cfg.SCENES, sceneId) : null;
    if (sceneCfg && sceneCfg.lightingTint && sceneCfg.lightingTint !== 'rgba(255, 250, 235, 0.0)') {
      ctx.fillStyle = sceneCfg.lightingTint;
      ctx.fillRect(0, 0, layout.width, layout.height);
    }

    ctx.restore();
  }

  global.LaughRenderer = {
    render: render,
    drawSceneBackground: drawSceneBackground,
    drawNaiwaCharacter: drawNaiwaCharacter
  };
})(window);
