(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》高保真 2.5D 哑光粘土 Canvas 渲染器（无缝一体化雕塑重构版）
   * 挂载到全局 window.LaughRenderer
   * 核心特性：
   * 1. 头、颈、肩、梨形大肚皮与双腿由单条连续闭合贝塞尔曲线一气呵成，彻底消除部位拼接感；
   * 2. 双臂以渐细有机轮廓从肩内叠压融出，复用躯干同空间粘土漫反射并在肚皮上投下柔和手掌投影；
   * 3. 保留肚皮果冻弹性形变、五阶反差表情、写实白牙口腔、4 大场景、全换装与 5 种互动道具特效。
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

  function rotPt(cx, cy, ang, ox, oy) {
    var c = Math.cos(ang);
    var s = Math.sin(ang);
    return {
      x: cx + ox * c - oy * s,
      y: cy + ox * s + oy * c
    };
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    var rad = typeof r === 'number' ? r : (Array.isArray(r) ? r[0] : 0);
    rad = Math.min(rad, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // ==================== 1. 4 大场景绘制 ====================

  function drawSceneBackground(ctx, layout, sceneId, st) {
    var w = layout.width;
    var h = layout.height;
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;

    var extBg = getExternalImage('scenes', sceneId);
    if (extBg) {
      ctx.drawImage(extBg, 0, 0, w, h);
      return;
    }

    if (sceneId === 'green_studio') {
      // 参考图 1：专业绿幕录音棚
      var gGrad = ctx.createLinearGradient(0, 0, 0, h);
      gGrad.addColorStop(0, '#2DAA61');
      gGrad.addColorStop(0.55, '#1D874B');
      gGrad.addColorStop(1, '#125F34');
      ctx.fillStyle = gGrad;
      ctx.fillRect(0, 0, w, h);

      var spot = ctx.createRadialGradient(w * 0.48, h * 0.14, 10, w * 0.48, h * 0.35, Math.max(w, h) * 0.65);
      spot.addColorStop(0, 'rgba(134, 240, 174, 0.22)');
      spot.addColorStop(0.55, 'rgba(42, 165, 92, 0.05)');
      spot.addColorStop(1, 'rgba(8, 52, 26, 0.28)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      var floorGrad = ctx.createLinearGradient(0, layout.floorY - layout.unit * 0.25, 0, h);
      floorGrad.addColorStop(0, 'rgba(18, 92, 48, 0)');
      floorGrad.addColorStop(0.45, 'rgba(14, 78, 41, 0.35)');
      floorGrad.addColorStop(1, 'rgba(9, 54, 28, 0.55)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, layout.floorY - layout.unit * 0.25, w, h - (layout.floorY - layout.unit * 0.25));

    } else if (sceneId === 'retro_disco') {
      // 复古迪斯科舞厅
      var dGrad = ctx.createLinearGradient(0, 0, 0, h);
      dGrad.addColorStop(0, '#120826');
      dGrad.addColorStop(0.58, '#2E1152');
      dGrad.addColorStop(1, '#18092E');
      ctx.fillStyle = dGrad;
      ctx.fillRect(0, 0, w, h);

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

      drawDiscoBall(ctx, ballX, ballY, Math.min(34, layout.unit * 0.19), t * (1 + lvl * 0.4), amp);

    } else if (sceneId === 'bathhouse') {
      // 东北大澡堂
      var bGrad = ctx.createLinearGradient(0, 0, 0, h);
      bGrad.addColorStop(0, '#E9D9C0');
      bGrad.addColorStop(0.6, '#D6BA94');
      bGrad.addColorStop(1, '#B89468');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, w, h);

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

      var bandY = wallBottom - tileSize * 2.4;
      ctx.fillStyle = 'rgba(184, 79, 58, 0.22)';
      ctx.fillRect(0, bandY, w, tileSize * 0.34);

      var poolGrad = ctx.createLinearGradient(0, wallBottom, 0, h);
      poolGrad.addColorStop(0, '#B9986E');
      poolGrad.addColorStop(0.2, '#A7845A');
      poolGrad.addColorStop(1, '#8D6B44');
      ctx.fillStyle = poolGrad;
      ctx.fillRect(0, wallBottom, w, h - wallBottom);

      ctx.fillStyle = 'rgba(255, 245, 224, 0.28)';
      var signX = w * 0.14;
      var signY = h * 0.24;
      drawRoundedRectPath(ctx, signX, signY, 74, 132, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(176, 62, 46, 0.42)';
      ctx.font = '800 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('热', signX + 37, signY + 38);
      ctx.fillText('水', signX + 37, signY + 72);
      ctx.fillText('浴', signX + 37, signY + 106);
      ctx.restore();

      drawBathSteam(ctx, w, h, t, 0.65 + amp * 0.3, false);

    } else if (sceneId === 'start_white') {
      // 开局极简纯白摄影棚（纯白 #FFFFFF，严格对齐《一起大笑！》参考图）
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);

    } else {
      // 纯白摄影棚
      var wGrad = ctx.createLinearGradient(0, 0, 0, h);
      wGrad.addColorStop(0, '#FFFFFF');
      wGrad.addColorStop(0.62, '#F7F5EF');
      wGrad.addColorStop(0.84, '#ECE8DF');
      wGrad.addColorStop(1, '#DFD9CC');
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, 0, w, h);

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
    ctx.strokeStyle = 'rgba(220, 220, 240, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy - r);
    ctx.stroke();

    var bg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(0.45, '#B7B4D6');
    bg.addColorStop(1, '#3D2E68');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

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
   * 绿幕录音棚前景电容麦克风支架（严格还原参考图 1）
   */
  function drawGreenStudioMicStand(ctx, layout, st) {
    var u = layout.unit;
    var micX = layout.cx + u * 0.66;
    var micY = layout.cy - u * 0.44;
    var vib = st.audioAmp * Math.sin(st.time * 48) * 2.5;

    ctx.save();
    ctx.translate(micX + vib, micY);

    var standX = u * 0.24;
    var poleGrad = ctx.createLinearGradient(standX - 6, 0, standX + 6, 0);
    poleGrad.addColorStop(0, '#5E666E');
    poleGrad.addColorStop(0.45, '#CFD6DC');
    poleGrad.addColorStop(1, '#474E55');
    ctx.fillStyle = poleGrad;
    ctx.fillRect(standX - 5, u * 0.16, 10, layout.height - micY + 40);

    ctx.fillStyle = '#8F98A0';
    ctx.fillRect(u * 0.08, u * 0.14, standX - u * 0.05, 8);
    ctx.beginPath();
    ctx.arc(standX, u * 0.18, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#6D757D';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, u * 0.42);
    ctx.bezierCurveTo(0, u * 0.65, standX * 0.85, u * 0.56, standX - 4, u * 0.88);
    ctx.strokeStyle = '#24272B';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.fillStyle = '#2A2D32';
    ctx.fillRect(-u * 0.04, u * 0.27, u * 0.08, u * 0.16);

    var bodyW = u * 0.19;
    var bodyH = u * 0.28;
    var bodyGrad = ctx.createLinearGradient(-bodyW * 0.5, 0, bodyW * 0.5, 0);
    bodyGrad.addColorStop(0, '#2C4D6B');
    bodyGrad.addColorStop(0.38, '#5583A8');
    bodyGrad.addColorStop(0.72, '#355B7D');
    bodyGrad.addColorStop(1, '#1E364D');
    ctx.fillStyle = bodyGrad;
    drawRoundedRectPath(ctx, -bodyW * 0.5, -u * 0.01, bodyW, bodyH, 5);
    ctx.fill();

    var headW = u * 0.205;
    var headH = u * 0.25;
    var headGrad = ctx.createLinearGradient(-headW * 0.5, 0, headW * 0.5, 0);
    headGrad.addColorStop(0, '#727980');
    headGrad.addColorStop(0.35, '#D4DADF');
    headGrad.addColorStop(0.7, '#99A1A8');
    headGrad.addColorStop(1, '#585E64');
    ctx.fillStyle = headGrad;
    drawRoundedRectPath(ctx, -headW * 0.5, -headH, headW, headH + 4, [16, 16, 3, 3]);
    ctx.fill();

    ctx.strokeStyle = 'rgba(42, 48, 54, 0.28)';
    ctx.lineWidth = 1;
    for (var gy = -headH + 6; gy < -2; gy += 5) {
      ctx.beginPath();
      ctx.moveTo(-headW * 0.44, gy);
      ctx.lineTo(headW * 0.44, gy);
      ctx.stroke();
    }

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

  // ==================== 2. 统一运动学骨架（确保剧烈晃动永不脱节） ====================

  function computeCharacterRig(u, st, pose, wardrobe, isStartScreen) {
    var sp = st.springs;
    var t = st.time;
    var amp = st.audioAmp;
    var lvl = st.level;

    var bend = isStartScreen ? 0.02 : clamp(sp.bodyBend.value, 0, 1.2);
    var leanBack = isStartScreen ? 0.36 : clamp(sp.leanBack ? sp.leanBack.value : 0, 0, 1.25);
    var pitch = isStartScreen ? 0.96 : clamp(sp.headPitch.value, -0.5, 1.32);
    var tilt = clamp(sp.headTilt.value, -0.55, 0.55);
    var squash = clamp(sp.bodySquash.value, -0.35, 0.35);
    var sit = clamp(sp.sitProgress.value, 0, 1);
    var isClimax = !isStartScreen && (st.hypoxiaActive || lvl >= 4);
    var climax = isClimax ? clamp(sp.collapseProgress.value, 0, 1) : 0;
    var collapse = climax;
    var fSquash = clamp(sp.faceSquash.value, 0, 1);

    // 肚皮果冻弹性形变（Lv.4 叠加高频果冻波浪晃动）
    var jellyWaveX = climax > 0.05 ? Math.sin(t * 28) * (0.045 + amp * 0.085) * climax : 0;
    var jellyWaveY = climax > 0.05 ? Math.cos(t * 24) * (0.032 + amp * 0.068) * climax : 0;
    var bScaleX = clamp(sp.bellyScaleX.value + jellyWaveX, 0.76, 1.32);
    var bScaleY = clamp(sp.bellyScaleY.value - jellyWaveX * 0.82, 0.76, 1.32);
    var bDx = clamp(sp.bellyX.value, -1.35, 1.35) * u * 0.068;
    var bDy = clamp(sp.bellyY.value, -1.35, 1.35) * u * 0.068 + jellyWaveY * u;
    var dent = clamp(sp.bellyDent.value, 0, 1.2);

    // 脸颊被捏拉长量（柔和融入一体化头部轮廓）
    var cLX = clamp(sp.cheekLX.value, -0.32, 0.32) * u;
    var cLY = clamp(sp.cheekLY.value, -0.22, 0.22) * u;
    var cRX = clamp(sp.cheekRX.value, -0.32, 0.32) * u;
    var cRY = clamp(sp.cheekRY.value, -0.22, 0.22) * u;

    // 头部中心与倾角（严格联动仰天捧腹 leanBack 与弯腰捧腹 bend，轮廓与五官共用零脱节）
    var laughHeadBob = (lvl >= 2 || isStartScreen)
      ? Math.sin(t * (isStartScreen ? 11.5 : (isClimax ? 30 : 22))) * u * (0.012 + amp * (isClimax ? 0.038 : 0.025))
      : 0;
    var climaxHeadJitterX = climax > 0.05 ? Math.sin(t * 44) * u * (0.008 + amp * 0.018) * climax : 0;
    var headX = (isStartScreen ? u * 0.05 : 0) - bend * u * 0.33 + leanBack * u * 0.21 + tilt * u * 0.12 + bDx * 0.22 + climaxHeadJitterX;
    var headY = -u * (0.76 - bend * 0.33 - leanBack * 0.02 + Math.max(0, pitch) * 0.025) + bDy * 0.14 + laughHeadBob;
    var headRot = tilt * 0.62 - bend * 0.46 + leanBack * 0.28 + (isStartScreen ? 0.06 : 0);

    var headRx = u * 0.252 * (1 + fSquash * 0.08);
    var headRy = u * 0.232 * (1 - fSquash * 0.09);

    // 梨形大肚皮主体锚点（仰天时肚皮骄傲挺出，弯腰时大肚皮被双手死死捧住）
    var bellyShiftX = bDx * 0.55 - bend * u * 0.05 - leanBack * u * 0.04;
    var bellyW = u * (isStartScreen ? 0.61 : (0.59 + leanBack * 0.025)) * bScaleX;
    var bellyCy = u * (isStartScreen ? 0.10 : (0.12 + bend * 0.075 - leanBack * 0.032)) + bDy * 0.65;
    var bellyCx = bellyShiftX - bend * u * 0.07 - leanBack * u * 0.04 + bDx * 0.38;
    var bellyRx = u * (isStartScreen ? 0.47 : (0.455 + leanBack * 0.022)) * bScaleX;
    var bellyRy = u * (isStartScreen ? 0.43 : (0.41 + leanBack * 0.018)) * bScaleY;

    // 双腿脚踝锚点（Lv.4 双脚微微外八稳稳蹬地，绝不悬空乱踢）
    var dodgeL = isClimax ? 0 : clamp(sp.footDodgeL.value, 0, 1);
    var dodgeR = isClimax ? 0 : clamp(sp.footDodgeR.value, 0, 1);
    var stanceSpread = climax * 0.075 + leanBack * 0.025;

    var ankleLx = -u * (0.30 + sit * 0.12 + stanceSpread);
    var ankleLy = u * (0.89 - dodgeL * 0.23 - sit * 0.05);
    var ankleRx = u * (0.30 + sit * 0.12 + stanceSpread);
    var ankleRy = u * (0.89 - dodgeR * 0.23 - sit * 0.05);

    var hipY = u * (0.46 + sit * 0.05) + bDy * 0.22;
    var crotchY = u * (0.55 + sit * 0.06) + bDy * 0.25;

    // 躯干统一 3D 粘土漫反射主渐变参数（躯干+腿+手臂肩部共用同一坐标系实现 0 接缝！）
    var clayLightX = headX - u * 0.18;
    var clayLightY = lerp(headY, bellyCy, 0.38) - u * 0.24;
    var clayCenterX = bellyShiftX * 0.5;
    var clayCenterY = u * 0.06;
    var clayRadius = u * 1.18;

    // 计算左右手臂骨架（肩部深深嵌入躯干上胸内侧，确保大笑剧烈晃动也牢牢长在身上）
    var arms = {};
    var sides = [-1, 1];
    for (var i = 0; i < 2; i++) {
      var side = sides[i];
      var held = wardrobe.held || 'none';
      var hasHeldItem = (side === 1 && held !== 'none');

      // 肩根紧贴颈肩连线内侧（同时联动弯腰 bend 与后仰 leanBack）
      var shX = lerp(headX, bellyShiftX, 0.48) + side * u * (
        0.31
        - bend * 0.03
        + (bend > 0.2 && side > 0 ? bend * 0.10 : 0)
        + (leanBack > 0.15 && side < 0 ? leanBack * 0.04 : 0)
        - (leanBack > 0.15 && side > 0 ? leanBack * 0.03 : 0)
      );
      var shY = lerp(headY, bellyCy, 0.43) - u * (0.04 - bend * 0.06 + leanBack * 0.02);

      var elX, elY, wrX, wrY, haX, haY, handAngle, onBelly;
      var slapPress = 0;

      if (pose === 'climax') {
        // Lv.4 经典捧腹大笑：双手死死锁在奶白大肚皮正前方/两侧，随 audioAmp 高频上下拍打与揉按肚皮
        var slapFreq = 28;
        var slapAmp = u * (0.022 + amp * 0.060);
        var slapY = Math.sin(t * slapFreq + side * 0.85) * slapAmp;
        var kneadX = Math.cos(t * 14 + side * 1.1) * u * (0.012 + amp * 0.026);
        var slapRot = Math.sin(t * slapFreq + side * 0.85) * (0.06 + amp * 0.12);
        slapPress = Math.max(0, Math.sin(t * slapFreq + side * 0.85)) * (0.45 + amp * 0.55);

        // 手掌锚点直接绑定 bellyCx / bellyCy / bellyRx，无论仰天还是弯腰都牢牢贴合肚皮
        var handSpread = clamp(bellyRx * 0.44 - bend * u * 0.045, u * 0.13, bellyRx * 0.56);
        haX = bellyCx + side * handSpread + kneadX;
        haY = bellyCy + u * (0.045 + bend * 0.085 - leanBack * 0.02) + slapY;

        elX = bellyCx + side * (bellyRx * 1.24 + u * 0.06) + bend * u * 0.04 - leanBack * u * 0.02;
        elY = bellyCy - u * (0.02 - bend * 0.12 + leanBack * 0.03) + slapY * 0.35;
        wrX = lerp(elX, haX, 0.76);
        wrY = lerp(elY, haY, 0.76);
        // 左手朝右内扣、右手朝左内扣，大拇指朝上紧扣大肚皮
        handAngle = side < 0
          ? (0.12 + bend * 0.16 - leanBack * 0.05 + slapRot)
          : (Math.PI - 0.12 - bend * 0.16 + leanBack * 0.05 - slapRot);
        onBelly = 1;
      } else if (pose === 'start_laugh') {
        var startBob = Math.sin(t * 11.5) * u * 0.022;
        elX = bellyShiftX + side * u * 0.65;
        elY = u * 0.05 + startBob * 0.45;
        haX = bellyCx + side * u * 0.23;
        haY = bellyCy + u * 0.02 + startBob;
        wrX = lerp(elX, haX, 0.78);
        wrY = lerp(elY, haY, 0.78);
        handAngle = side < 0 ? 0.12 : (Math.PI - 0.12);
        onBelly = 1;
      } else if (lvl >= 2 || bend > 0.32) {
        // Lv.2 / Lv.3：双手稳稳捂在奶油大肚皮两侧，随笑声振幅高频轻拍肚皮
        var slapBounce = Math.sin(t * (20 + lvl * 5) + side * 0.55) * u * (0.018 + amp * 0.042);
        slapPress = Math.max(0, Math.sin(t * (20 + lvl * 5) + side * 0.55)) * (0.30 + amp * 0.40);
        elX = bellyShiftX + side * u * (0.64 - bend * 0.03) + (bend * u * 0.06);
        elY = u * (0.05 + bend * 0.15) + slapBounce * 0.35;
        haX = bellyCx + side * u * (0.21 - bend * 0.055);
        haY = bellyCy + u * (0.04 + bend * 0.12) + slapBounce;
        wrX = lerp(elX, haX, 0.76);
        wrY = lerp(elY, haY, 0.76);
        // 左手手指朝右(+X)内扣，右手手指朝左(-X)内扣，贴合肚皮弧度
        handAngle = side < 0 ? (0.14 + bend * 0.18) : (Math.PI - 0.14 - bend * 0.18);
        onBelly = 1;
      } else if (lvl === 1) {
        // Lv.1 憋笑：双肩微耸，双掌紧贴肚皮边缘微微发抖
        var shiver = Math.sin(t * 32) * u * 0.011;
        shY -= u * 0.03;
        elX = bellyShiftX + side * u * 0.60 + shiver;
        elY = u * 0.02;
        haX = bellyCx + side * u * 0.31;
        haY = bellyCy + u * 0.08 + shiver;
        wrX = lerp(elX, haX, 0.78);
        wrY = lerp(elY, haY, 0.78);
        handAngle = side < 0 ? 0.28 : (Math.PI - 0.28);
        onBelly = 0.85;
      } else if (hasHeldItem) {
        // 右手自然微抬展示手持道具
        var bob = Math.sin(t * 3.2) * u * 0.022;
        elX = bellyShiftX + side * u * 0.61;
        elY = u * 0.06;
        haX = bellyShiftX + side * u * 0.54;
        haY = u * 0.22 + bob;
        wrX = lerp(elX, haX, 0.78);
        wrY = lerp(elY, haY, 0.78);
        handAngle = Math.PI * 0.72;
        onBelly = 0.15;
      } else {
        // 自然柔和垂在大肚皮与臀部外侧，手掌微向内收
        var idleSway = Math.sin(t * 1.9 + side) * u * 0.012;
        elX = bellyShiftX + side * u * 0.59;
        elY = u * 0.08;
        haX = bellyShiftX + side * u * 0.45 + idleSway;
        haY = u * 0.37;
        wrX = lerp(elX, haX, 0.78);
        wrY = lerp(elY, haY, 0.78);
        handAngle = side < 0 ? (Math.PI * 0.40) : (Math.PI * 0.60);
        onBelly = 0.45;
      }

      arms[side] = {
        side: side,
        shX: shX, shY: shY,
        elX: elX, elY: elY,
        wrX: wrX, wrY: wrY,
        haX: haX, haY: haY,
        handAngle: handAngle,
        onBelly: onBelly,
        slapPress: slapPress,
        hasHeldItem: hasHeldItem,
        held: held
      };
    }

    return {
      u: u,
      bend: bend,
      leanBack: leanBack,
      pitch: pitch,
      tilt: tilt,
      squash: squash,
      sit: sit,
      climax: climax,
      collapse: collapse,
      fSquash: fSquash,
      bScaleX: bScaleX,
      bScaleY: bScaleY,
      bDx: bDx,
      bDy: bDy,
      dent: dent,
      cLX: cLX, cLY: cLY,
      cRX: cRX, cRY: cRY,
      headX: headX, headY: headY,
      headRot: headRot,
      headRx: headRx, headRy: headRy,
      bellyShiftX: bellyShiftX,
      bellyW: bellyW,
      bellyCx: bellyCx, bellyCy: bellyCy,
      bellyRx: bellyRx, bellyRy: bellyRy,
      dodgeL: dodgeL, dodgeR: dodgeR,
      ankleLx: ankleLx, ankleLy: ankleLy,
      ankleRx: ankleRx, ankleRy: ankleRy,
      hipY: hipY,
      crotchY: crotchY,
      clayLightX: clayLightX,
      clayLightY: clayLightY,
      clayCenterX: clayCenterX,
      clayCenterY: clayCenterY,
      clayRadius: clayRadius,
      arms: arms
    };
  }

  function createUnifiedClayGradient(ctx, rig) {
    var grad = ctx.createRadialGradient(
      rig.clayLightX, rig.clayLightY, rig.u * 0.08,
      rig.clayCenterX, rig.clayCenterY, rig.clayRadius
    );
    grad.addColorStop(0, '#FFE875');
    grad.addColorStop(0.28, P.bodyLight);
    grad.addColorStop(0.56, P.bodyMain);
    grad.addColorStop(0.84, P.bodyMid);
    grad.addColorStop(1, P.bodyShadow);
    return grad;
  }

  // ==================== 3. 一体化无缝主体与双腿轮廓绘制 ====================

  /**
   * 脚底柔和环境投影（无硬边）
   */
  function drawFloorShadow(ctx, layout, st) {
    var u = layout.unit;
    var sp = st.springs;
    var climax = (st.hypoxiaActive || st.level >= 4) ? clamp(sp.collapseProgress.value, 0, 1) : 0;
    var sit = clamp(sp.sitProgress.value, 0, 1);
    var bounce = sp.bodyBounceY.value;

    var rx = u * (0.60 + climax * 0.11 + sit * 0.10 - bounce * 0.08);
    var ry = u * (0.135 + climax * 0.015);
    var sx = layout.cx + sp.bodyOffsetX.value * u * 0.22;
    var sy = layout.floorY + u * 0.02;

    ctx.save();
    var sh = ctx.createRadialGradient(sx, sy, rx * 0.08, sx, sy, Math.max(10, rx));
    sh.addColorStop(0, 'rgba(54, 38, 18, 0.26)');
    sh.addColorStop(0.55, 'rgba(54, 38, 18, 0.11)');
    sh.addColorStop(1, 'rgba(54, 38, 18, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(sx, sy, Math.max(10, rx), Math.max(5, ry), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * 一笔闭合连续贝塞尔轮廓：头顶 -> 右脸颊 -> 右肩背 -> 丰满梨形大肚皮 -> 右腿 -> 胯部 -> 左腿 -> 左大肚皮 -> 左肩颈 -> 左脸颊 -> 头顶
   * 彻底杜绝任何分段拼接缝隙！
   */
  function traceUnifiedBodyAndLegsPath(ctx, rig) {
    var u = rig.u;
    var hx = rig.headX;
    var hy = rig.headY;
    var hRot = rig.headRot;
    var hRx = rig.headRx;
    var hRy = rig.headRy;
    var bend = rig.bend;
    var leanBack = rig.leanBack || 0;
    var sit = rig.sit;

    // 头部柔和圆顶与两侧脸颊关键点（包含捏脸形变）
    var pCrown = rotPt(hx, hy, hRot, 0, -hRy);
    var pCrownCtrlR = rotPt(hx, hy, hRot, hRx * 0.64, -hRy);
    var pCrownCtrlL = rotPt(hx, hy, hRot, -hRx * 0.64, -hRy);

    var pCheekR = rotPt(hx, hy, hRot, hRx * 1.00 + rig.cRX, hRy * 0.28 + rig.cRY);
    var pCheekRCtrlUp = rotPt(hx, hy, hRot, hRx * 1.04 + rig.cRX * 0.45, -hRy * 0.48 + rig.cRY * 0.2);
    var pCheekRCtrlDn = rotPt(hx, hy, hRot, hRx * 1.04 + rig.cRX * 0.35, hRy * 0.92 + rig.cRY * 0.2);

    var pCheekL = rotPt(hx, hy, hRot, -hRx * 1.00 + rig.cLX, hRy * 0.28 + rig.cLY);
    var pCheekLCtrlUp = rotPt(hx, hy, hRot, -hRx * 1.04 + rig.cLX * 0.45, -hRy * 0.48 + rig.cLY * 0.2);
    var pCheekLCtrlDn = rotPt(hx, hy, hRot, -hRx * 1.04 + rig.cLX * 0.35, hRy * 0.92 + rig.cLY * 0.2);

    // 丰满梨形大肚皮两侧最宽点（弯腰时右侧隆起饱满拱背；仰天时左侧胸腹圆润挺出）
    var pBellyR = {
      x: rig.bellyShiftX + rig.bellyW + bend * u * 0.16 + leanBack * u * 0.04,
      y: u * (0.14 + bend * 0.04 - leanBack * 0.02) + rig.bDy * 0.45
    };
    var pBellyL = {
      x: rig.bellyShiftX - rig.bellyW + bend * u * 0.05 - leanBack * u * 0.06,
      y: u * (0.14 + bend * 0.08 - leanBack * 0.035) + rig.bDy * 0.45
    };

    // 大肚皮下缘平滑过渡到左右大腿外侧（无任何腰胯断层线）
    var pHipR = {
      x: rig.bellyShiftX * 0.38 + u * (0.44 + sit * 0.08),
      y: rig.hipY
    };
    var pHipL = {
      x: rig.bellyShiftX * 0.38 - u * (0.44 + sit * 0.08),
      y: rig.hipY
    };

    // 左右脚踝外内侧端点
    var ankHalfW = u * 0.056;
    var pAnkleROut = { x: rig.ankleRx + ankHalfW, y: rig.ankleRy };
    var pAnkleRIn = { x: rig.ankleRx - ankHalfW, y: rig.ankleRy };
    var pAnkleLIn = { x: rig.ankleLx + ankHalfW, y: rig.ankleLy };
    var pAnkleLOut = { x: rig.ankleLx - ankHalfW, y: rig.ankleLy };

    // 柔和圆润双腿中间过渡拱
    var pCrotch = { x: rig.bellyShiftX * 0.22, y: rig.crotchY };

    ctx.beginPath();
    ctx.moveTo(pCrown.x, pCrown.y);

    // 1. 头顶 -> 右脸颊
    ctx.bezierCurveTo(
      pCrownCtrlR.x, pCrownCtrlR.y,
      pCheekRCtrlUp.x, pCheekRCtrlUp.y,
      pCheekR.x, pCheekR.y
    );

    // 2. 右脸颊 -> 右溜肩/拱背 -> 右大肚皮最宽处
    ctx.bezierCurveTo(
      pCheekRCtrlDn.x + bend * u * 0.18 - leanBack * u * 0.03, pCheekRCtrlDn.y - bend * u * 0.10 + leanBack * u * 0.06,
      pBellyR.x + u * (0.04 + bend * 0.11 - leanBack * 0.03), lerp(pCheekR.y, pBellyR.y, 0.52) - bend * u * 0.26 + leanBack * u * 0.05,
      pBellyR.x, pBellyR.y
    );

    // 3. 右大肚皮下垂弧线 -> 右大腿外根
    ctx.bezierCurveTo(
      pBellyR.x + u * 0.015, lerp(pBellyR.y, pHipR.y, 0.56),
      pHipR.x + u * 0.09, lerp(pBellyR.y, pHipR.y, 0.85),
      pHipR.x, pHipR.y
    );

    // 4. 右大腿外侧平滑收细 -> 右脚踝外侧
    ctx.bezierCurveTo(
      lerp(pHipR.x, pAnkleROut.x, 0.28) + u * 0.025, lerp(pHipR.y, pAnkleROut.y, 0.36),
      pAnkleROut.x + u * 0.032, lerp(pHipR.y, pAnkleROut.y, 0.78),
      pAnkleROut.x, pAnkleROut.y
    );

    // 5. 右脚踝底部柔和封口（自然没入蹼状脚掌）
    ctx.quadraticCurveTo(rig.ankleRx, rig.ankleRy + u * 0.045, pAnkleRIn.x, pAnkleRIn.y);

    // 6. 右脚踝内侧 -> 右大腿内侧 -> 柔和胯部拱弧
    ctx.bezierCurveTo(
      lerp(pAnkleRIn.x, pCrotch.x, 0.26) - u * 0.01, lerp(pAnkleRIn.y, pCrotch.y, 0.58),
      pCrotch.x + u * 0.13, pCrotch.y + u * 0.012,
      pCrotch.x, pCrotch.y
    );

    // 7. 胯部拱弧 -> 左大腿内侧 -> 左脚踝内侧
    ctx.bezierCurveTo(
      pCrotch.x - u * 0.13, pCrotch.y + u * 0.012,
      lerp(pAnkleLIn.x, pCrotch.x, 0.26) + u * 0.01, lerp(pAnkleLIn.y, pCrotch.y, 0.58),
      pAnkleLIn.x, pAnkleLIn.y
    );

    // 8. 左脚踝底部柔和封口
    ctx.quadraticCurveTo(rig.ankleLx, rig.ankleLy + u * 0.045, pAnkleLOut.x, pAnkleLOut.y);

    // 9. 左脚踝外侧 -> 左大腿外侧平滑扩张 -> 左大肚皮下缘
    ctx.bezierCurveTo(
      pAnkleLOut.x - u * 0.032, lerp(pHipL.y, pAnkleLOut.y, 0.78),
      lerp(pHipL.x, pAnkleLOut.x, 0.28) - u * 0.025, lerp(pHipL.y, pAnkleLOut.y, 0.36),
      pHipL.x, pHipL.y
    );

    // 10. 左大腿外根 -> 左大肚皮最宽处
    ctx.bezierCurveTo(
      pHipL.x - u * 0.09, lerp(pBellyL.y, pHipL.y, 0.85),
      pBellyL.x - u * 0.015, lerp(pBellyL.y, pHipL.y, 0.56),
      pBellyL.x, pBellyL.y
    );

    // 11. 左大肚皮 -> 左溜肩颈线 -> 左脸颊（仰天捧腹时胸腹线条饱满外挺）
    ctx.bezierCurveTo(
      pBellyL.x - u * (0.03 + leanBack * 0.06), lerp(pCheekL.y, pBellyL.y, 0.54) + bend * u * 0.08 - leanBack * u * 0.08,
      pCheekLCtrlDn.x - bend * u * 0.04 - leanBack * u * 0.04, pCheekLCtrlDn.y + leanBack * u * 0.04,
      pCheekL.x, pCheekL.y
    );

    // 12. 左脸颊 -> 闭合回 头顶
    ctx.bezierCurveTo(
      pCheekLCtrlUp.x, pCheekLCtrlUp.y,
      pCrownCtrlL.x, pCrownCtrlL.y,
      pCrown.x, pCrown.y
    );

    ctx.closePath();
  }

  /**
   * 绘制单个有机蹼状脚掌（无缝承接同色脚踝渐变至深橄榄灰黑末端）
   */
  function drawSeamlessWebbedFoot(ctx, side, rig, st) {
    var u = rig.u;
    var ax = side < 0 ? rig.ankleLx : rig.ankleRx;
    var ay = side < 0 ? rig.ankleLy : rig.ankleRy;
    var dodge = side < 0 ? rig.dodgeL : rig.dodgeR;
    var climax = rig.climax || 0;
    // Lv.4 双脚外八稳稳扎地，伴随细微发力颤抖；Lv.3 保留轻快抖脚
    var climaxBrace = climax * side * 0.045 + (climax > 0.1 ? Math.sin(st.time * 44 + side) * 0.020 * (0.45 + st.audioAmp) : 0);
    var footWiggle = (st.level === 3 ? Math.sin(st.time * 28 + side) * 0.065 : 0) + climaxBrace + dodge * side * 0.24;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(footWiggle);
    if (climax > 0.05) {
      // Lv.4 外八发力稳重心，脚掌微微外展压实地面
      ctx.scale(1 + climax * 0.10, 1 - climax * 0.04);
    }

    // 宽扁圆润一体蹼状脚掌曲线（无生硬拼接椭圆）
    var dir = side;
    ctx.beginPath();
    ctx.moveTo(-dir * u * 0.055, -u * 0.035);
    ctx.bezierCurveTo(
      dir * u * 0.04, -u * 0.055,
      dir * u * 0.16, -u * 0.015,
      dir * u * 0.225, u * 0.025
    );
    ctx.bezierCurveTo(
      dir * u * 0.245, u * 0.068,
      dir * u * 0.17, u * 0.105,
      dir * u * 0.055, u * 0.105
    );
    ctx.bezierCurveTo(
      -dir * u * 0.04, u * 0.105,
      -dir * u * 0.095, u * 0.072,
      -dir * u * 0.075, u * 0.015
    );
    ctx.closePath();

    // 从脚踝暖棕黄自然过渡到末端深橄榄灰黑
    var footGrad = ctx.createLinearGradient(-dir * u * 0.02, -u * 0.04, dir * u * 0.22, u * 0.09);
    footGrad.addColorStop(0, '#A97822');
    footGrad.addColorStop(0.28, '#6B5530');
    footGrad.addColorStop(0.66, '#3D3429');
    footGrad.addColorStop(1, '#26211B');
    ctx.fillStyle = footGrad;
    ctx.fill();

    // 脚趾间极柔和雕塑凹槽（参考图 2 / 5 蹼趾细节）
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.42)';
    ctx.lineWidth = Math.max(1.6, u * 0.015);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * u * 0.125, u * 0.02);
    ctx.lineTo(dir * u * 0.22, u * 0.032);
    ctx.moveTo(dir * u * 0.115, u * 0.055);
    ctx.lineTo(dir * u * 0.205, u * 0.072);
    ctx.stroke();

    // 脚背柔和哑光反光
    var shine = ctx.createRadialGradient(dir * u * 0.02, u * 0.005, 1, dir * u * 0.04, u * 0.02, u * 0.13);
    shine.addColorStop(0, 'rgba(235, 205, 145, 0.24)');
    shine.addColorStop(1, 'rgba(235, 205, 145, 0)');
    ctx.fillStyle = shine;
    ctx.fillRect(-u * 0.15, -u * 0.1, u * 0.45, u * 0.25);
    ctx.restore();

    ctx.restore();
  }

  /**
   * 渲染一体化躯干 + 双腿 + 羽化奶油大肚皮 + 涂鸦 + 服装 + 手掌在肚皮上的柔和投影
   */
  function drawUnifiedBodyLayer(ctx, rig, st, wardrobe, isStartScreen) {
    var u = rig.u;
    var clayGrad = createUnifiedClayGradient(ctx, rig);

    // 1. 先绘制脚掌底层（脚踝处与统一躯干腿部自然叠合过渡）
    drawSeamlessWebbedFoot(ctx, -1, rig, st);
    drawSeamlessWebbedFoot(ctx, 1, rig, st);

    // 2. 一笔画出头+颈+肩+大肚皮+双腿的连续闭合粘土躯干
    traceUnifiedBodyAndLegsPath(ctx, rig);
    ctx.fillStyle = clayGrad;
    ctx.fill();

    // 3. 在统一轮廓裁剪内叠加多层哑光粘土体积光影、羽化奶油肚皮、涂鸦、衣服与手掌阴影
    ctx.save();
    ctx.clip();

    // 3a. 头顶左上柔光高光（柔和次表面漫反射）
    var crownGlow = ctx.createRadialGradient(
      rig.headX - u * 0.09, rig.headY - u * 0.14, u * 0.02,
      rig.headX - u * 0.04, rig.headY - u * 0.04, u * 0.36
    );
    crownGlow.addColorStop(0, 'rgba(255, 248, 175, 0.42)');
    crownGlow.addColorStop(1, 'rgba(255, 248, 175, 0)');
    ctx.fillStyle = crownGlow;
    ctx.fillRect(-u * 1.2, -u * 1.4, u * 2.4, u * 1.4);

    // 3b. 下腹与胯部柔和环境遮蔽（让梨形圆肚有沉甸甸的下垂体积感）
    var lowerAO = ctx.createLinearGradient(0, u * 0.26, 0, u * 0.72);
    lowerAO.addColorStop(0, 'rgba(176, 98, 12, 0)');
    lowerAO.addColorStop(0.65, 'rgba(164, 86, 10, 0.22)');
    lowerAO.addColorStop(1, 'rgba(138, 70, 10, 0.36)');
    ctx.fillStyle = lowerAO;
    ctx.fillRect(-u * 1.2, u * 0.22, u * 2.4, u * 0.85);

    // 3c. 双脚踝末端无缝过渡至暖棕深色（与脚掌根部色彩完全接轨，消除脚踝接缝）
    var ankles = [
      { x: rig.ankleLx, y: rig.ankleLy },
      { x: rig.ankleRx, y: rig.ankleRy }
    ];
    for (var ai = 0; ai < 2; ai++) {
      var ak = ankles[ai];
      var ankGrad = ctx.createLinearGradient(ak.x, ak.y - u * 0.24, ak.x, ak.y + u * 0.05);
      ankGrad.addColorStop(0, 'rgba(155, 108, 34, 0)');
      ankGrad.addColorStop(0.6, 'rgba(145, 98, 32, 0.55)');
      ankGrad.addColorStop(1, '#8E6826');
      ctx.fillStyle = ankGrad;
      ctx.fillRect(ak.x - u * 0.16, ak.y - u * 0.25, u * 0.32, u * 0.34);
    }

    // 3d. 标志性自然羽化奶白大肚皮（多层柔边，绝无硬轮廓）
    var bcx = rig.bellyCx;
    var bcy = rig.bellyCy;
    var brx = rig.bellyRx;
    var bry = rig.bellyRy;

    var bellyHalo = ctx.createRadialGradient(bcx, bcy - u * 0.03, brx * 0.42, bcx, bcy, brx * 1.18);
    bellyHalo.addColorStop(0, 'rgba(247, 238, 222, 0.96)');
    bellyHalo.addColorStop(0.72, 'rgba(236, 217, 184, 0.68)');
    bellyHalo.addColorStop(1, 'rgba(238, 163, 33, 0)');
    ctx.fillStyle = bellyHalo;
    ctx.beginPath();
    ctx.ellipse(bcx, bcy, brx * 1.16, bry * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();

    var bellyGrad = ctx.createRadialGradient(
      bcx - brx * 0.16, bcy - bry * 0.22, brx * 0.08,
      bcx, bcy + bry * 0.06, brx * 1.05
    );
    bellyGrad.addColorStop(0, '#FCF8F0');
    bellyGrad.addColorStop(0.62, P.bellyLight);
    bellyGrad.addColorStop(0.88, P.bellyEdge);
    bellyGrad.addColorStop(1, 'rgba(223, 206, 178, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(bcx, bcy, brx, bry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3e. 被戳时产生的果冻凹陷暗部
    if (rig.dent > 0.05) {
      var dentGrad = ctx.createRadialGradient(bcx, bcy, 2, bcx, bcy, brx * 0.45);
      dentGrad.addColorStop(0, 'rgba(146, 108, 62, ' + clamp(rig.dent * 0.28, 0, 0.34).toFixed(3) + ')');
      dentGrad.addColorStop(1, 'rgba(146, 108, 62, 0)');
      ctx.fillStyle = dentGrad;
      ctx.beginPath();
      ctx.ellipse(bcx, bcy, brx * 0.45, bry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3f. 果冻回弹波纹
    for (var ri = 0; ri < st.bellyRipples.length; ri++) {
      var rip = st.bellyRipples[ri];
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (rip.alpha * 0.65).toFixed(3) + ')';
      ctx.lineWidth = 3 * rip.alpha + 1;
      ctx.beginPath();
      ctx.ellipse(
        rip.lx * u + rig.bDx * 0.5,
        rip.ly * u + rig.bDy * 0.5,
        rip.radius * u,
        rip.radius * u * 0.85,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // 3g. 肚皮涂鸦
    if (wardrobe.doodle && wardrobe.doodle !== 'none') {
      drawBellyDoodle(ctx, wardrobe.doodle, bcx, bcy, brx, bry, u);
    }

    // 3h. 肚皮服装（严格贴合一体化躯干裁剪）
    if (wardrobe.belly && wardrobe.belly !== 'none') {
      drawBellyOutfit(ctx, wardrobe.belly, rig, st);
    }

    // 3i. 手掌与前臂压在肚皮上的柔和投影（关键一体感细节：让手掌真正“捂在软肚皮上”）
    var armSides = [-1, 1];
    for (var si2 = 0; si2 < 2; si2++) {
      var arm = rig.arms[armSides[si2]];
      if (!arm || arm.onBelly <= 0.05) continue;
      var shAlpha = 0.24 * arm.onBelly;

      // 前臂下缘柔和贴合阴影
      ctx.save();
      ctx.strokeStyle = 'rgba(118, 76, 32, ' + (shAlpha * 0.65).toFixed(3) + ')';
      ctx.lineWidth = u * 0.16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lerp(arm.shX, arm.elX, 0.5), lerp(arm.shY, arm.elY, 0.5) + u * 0.03);
      ctx.quadraticCurveTo(arm.elX, arm.elY + u * 0.035, arm.haX, arm.haY + u * 0.03);
      ctx.stroke();

      // 手掌下方柔焦压痕投影
      var pSh = ctx.createRadialGradient(
        arm.haX, arm.haY + u * 0.032, u * 0.02,
        arm.haX, arm.haY + u * 0.032, u * 0.155
      );
      pSh.addColorStop(0, 'rgba(92, 58, 24, ' + (shAlpha * 1.15).toFixed(3) + ')');
      pSh.addColorStop(0.6, 'rgba(110, 70, 30, ' + (shAlpha * 0.48).toFixed(3) + ')');
      pSh.addColorStop(1, 'rgba(110, 70, 30, 0)');
      ctx.fillStyle = pSh;
      ctx.beginPath();
      ctx.ellipse(arm.haX, arm.haY + u * 0.032, u * 0.155, u * 0.105, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3j. 脸颊红晕（直接渲染在一体化头部皮肤上，零边界接缝）
    var blushIntensity = isStartScreen ? 0 : clamp(
      (st.level >= 1 ? 0.18 + st.level * 0.13 : 0) +
      rig.fSquash * 0.65 +
      (Math.hypot(rig.cLX, rig.cLY) + Math.hypot(rig.cRX, rig.cRY)) / (u * 0.5),
      0,
      0.75
    );
    if (blushIntensity > 0.05) {
      ctx.save();
      ctx.translate(rig.headX, rig.headY);
      ctx.rotate(rig.headRot);
      var faceShiftY = -rig.pitch * u * 0.065;
      for (var bs = -1; bs <= 1; bs += 2) {
        var bx = bs * u * 0.16 + (bs < 0 ? rig.cLX * 0.45 : rig.cRX * 0.45);
        var by = u * 0.03 + faceShiftY;
        var bg = ctx.createRadialGradient(bx, by, 1, bx, by, u * 0.095);
        bg.addColorStop(0, 'rgba(255, 88, 66, ' + (blushIntensity * 0.52).toFixed(3) + ')');
        bg.addColorStop(1, 'rgba(255, 88, 66, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, u * 0.095, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3k. 电风扇吹风压光效
    if (st.springs.fanFlutter.value > 0.08) {
      var flutterAlpha = st.springs.fanFlutter.value * 0.14 * (0.5 + 0.5 * Math.sin(st.time * 48));
      ctx.fillStyle = 'rgba(255, 255, 255, ' + flutterAlpha.toFixed(3) + ')';
      ctx.fillRect(-u * 1.2, -u * 1.3, u * 2.4, u * 2.5);
    }

    ctx.restore(); // 结束统一躯干 clip
  }

  // ==================== 4. 无缝衔接双臂与深棕手掌 ====================

  /**
   * 构造从肩部内侧柔和长出、经圆润肘部渐细至手腕的有机手臂闭合体积路径
   */
  function buildOrganicArmPath(ctx, arm, u) {
    var shX = arm.shX, shY = arm.shY;
    var elX = arm.elX, elY = arm.elY;
    var wrX = arm.wrX, wrY = arm.wrY;

    // 计算三段切向法向量，保证左右手外/内侧厚度方向一致
    var dx1 = elX - shX, dy1 = elY - shY;
    var len1 = Math.hypot(dx1, dy1) || 1;
    var t1x = dx1 / len1, t1y = dy1 / len1;

    var dx2 = wrX - elX, dy2 = wrY - elY;
    var len2 = Math.hypot(dx2, dy2) || 1;
    var t2x = dx2 / len2, t2y = dy2 / len2;

    var tmx = t1x + t2x, tmy = t1y + t2y;
    var lenm = Math.hypot(tmx, tmy) || 1;
    tmx /= lenm;
    tmy /= lenm;

    // 令法向量 n 始终指向身体“外侧”（side=-1 指向左外侧，side=+1 指向右外侧）
    var s = arm.side;
    function outwardNormal(tx, ty) {
      // 右手系旋转：s > 0 时取 (-ty, tx)，s < 0 时取 (ty, -tx)
      // 校验：当手臂向下 (0, 1) 时，s=+1 -> (-1,0) 为内侧，所以外侧应取 (ty, -tx) 当 s>0！
      return s > 0 ? { x: ty, y: -tx } : { x: -ty, y: tx };
    }

    var nSh = outwardNormal(t1x, t1y);
    var nEl = outwardNormal(tmx, tmy);
    var nWr = outwardNormal(t2x, t2y);

    // 肩粗 -> 肘圆 -> 腕细的自然粘土手臂比例
    var rShOut = u * 0.132;
    var rShIn = u * 0.125;
    var rElOut = u * 0.116;
    var rElIn = u * 0.088;
    var rWr = u * 0.074;

    var shOut = { x: shX + nSh.x * rShOut, y: shY + nSh.y * rShOut };
    var shIn = { x: shX - nSh.x * rShIn, y: shY - nSh.y * rShIn };
    var elOut = { x: elX + nEl.x * rElOut, y: elY + nEl.y * rElOut };
    var elIn = { x: elX - nEl.x * rElIn, y: elY - nEl.y * rElIn };
    var wrOut = { x: wrX + nWr.x * rWr, y: wrY + nWr.y * rWr };
    var wrIn = { x: wrX - nWr.x * rWr, y: wrY - nWr.y * rWr };

    // 肩头与手腕柔和圆顶控制点
    var shCap = { x: shX - t1x * u * 0.09, y: shY - t1y * u * 0.09 };
    var wrCap = { x: wrX + t2x * u * 0.055, y: wrY + t2y * u * 0.055 };

    ctx.beginPath();
    ctx.moveTo(shOut.x, shOut.y);
    ctx.quadraticCurveTo(elOut.x, elOut.y, wrOut.x, wrOut.y);
    ctx.quadraticCurveTo(wrCap.x, wrCap.y, wrIn.x, wrIn.y);
    ctx.quadraticCurveTo(elIn.x, elIn.y, shIn.x, shIn.y);
    ctx.quadraticCurveTo(shCap.x, shCap.y, shOut.x, shOut.y);
    ctx.closePath();

    return {
      shIn: shIn,
      elIn: elIn,
      elOut: elOut,
      wrOut: wrOut,
      wrIn: wrIn
    };
  }

  /**
   * 绘制单只无缝衔接手臂 + 柔和腋窝折影 + 深橄榄灰黑四指小胖手
   */
  function drawSeamlessArmAndHand(ctx, arm, rig, wardrobe, st) {
    var u = rig.u;
    var side = arm.side;
    var clayGrad = createUnifiedClayGradient(ctx, rig);

    ctx.save();

    // 1. 以与躯干完全同坐标系的明黄粘土渐变填充手臂主体 -> 肩部连接处实现像素级零接缝融合！
    var pts = buildOrganicArmPath(ctx, arm, u);
    ctx.fillStyle = clayGrad;
    ctx.fill();

    // 2. 手臂内部柔和立体雕塑光影与手腕渐变深灰棕
    ctx.save();
    ctx.clip();

    // 2a. 外侧前臂柔和受光面（从肘部开始，保持肩部融合处平滑无边界）
    var armLight = ctx.createRadialGradient(
      pts.elOut.x, pts.elOut.y - u * 0.04, u * 0.01,
      arm.elX, arm.elY, u * 0.34
    );
    armLight.addColorStop(0, 'rgba(255, 238, 132, 0.38)');
    armLight.addColorStop(1, 'rgba(255, 238, 132, 0)');
    ctx.fillStyle = armLight;
    ctx.fillRect(-u * 1.2, -u * 1.2, u * 2.4, u * 2.4);

    // 2b. 前臂内下缘柔和立体暗部（让贴在奶白肚皮上的手臂有饱满厚重感）
    ctx.strokeStyle = 'rgba(166, 92, 14, 0.34)';
    ctx.lineWidth = u * 0.065;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lerp(pts.shIn.x, pts.elIn.x, 0.35), lerp(pts.shIn.y, pts.elIn.y, 0.35));
    ctx.quadraticCurveTo(pts.elIn.x, pts.elIn.y, pts.wrIn.x, pts.wrIn.y);
    ctx.stroke();

    // 2c. 小臂末端向手掌柔和渐变深橄榄灰棕（无硬分界线）
    var wristStartX = lerp(arm.elX, arm.wrX, 0.22);
    var wristStartY = lerp(arm.elY, arm.wrY, 0.22);
    var tipGrad = ctx.createLinearGradient(wristStartX, wristStartY, arm.haX, arm.haY);
    tipGrad.addColorStop(0, 'rgba(125, 96, 49, 0)');
    tipGrad.addColorStop(0.52, 'rgba(104, 80, 44, 0.72)');
    tipGrad.addColorStop(0.84, 'rgba(62, 51, 39, 0.96)');
    tipGrad.addColorStop(1, '#322B22');
    ctx.fillStyle = tipGrad;
    ctx.fillRect(-u * 1.2, -u * 1.2, u * 2.4, u * 2.4);

    // 2d. 服装袖子（紧绷西装袖 + 衬衫白袖口 / 露脐短袖）
    if (wardrobe.belly === 'tight_suit') {
      ctx.strokeStyle = '#242834';
      ctx.lineWidth = u * 0.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(arm.shX, arm.shY);
      ctx.quadraticCurveTo(arm.elX, arm.elY, lerp(arm.elX, arm.wrX, 0.76), lerp(arm.elY, arm.wrY, 0.76));
      ctx.stroke();

      ctx.strokeStyle = '#F6F5F0';
      ctx.lineWidth = u * 0.20;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(lerp(arm.elX, arm.wrX, 0.72), lerp(arm.elY, arm.wrY, 0.72));
      ctx.lineTo(lerp(arm.elX, arm.wrX, 0.86), lerp(arm.elY, arm.wrY, 0.86));
      ctx.stroke();
    } else if (wardrobe.belly === 'crop_top') {
      ctx.strokeStyle = '#E85642';
      ctx.lineWidth = u * 0.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(arm.shX, arm.shY);
      ctx.lineTo(lerp(arm.shX, arm.elX, 0.56), lerp(arm.shY, arm.elY, 0.56));
      ctx.stroke();
    }

    ctx.restore(); // 结束手臂 clip

    // 3. 腋窝内侧极柔和的自然褶皱阴影（参考图 1 / 3 / 5 灵魂雕塑折痕，仅在腋窝下侧，不切断肩膀）
    if (wardrobe.belly !== 'tight_suit' && wardrobe.belly !== 'crop_top') {
      var pitX = lerp(pts.shIn.x, pts.elIn.x, 0.16);
      var pitY = lerp(pts.shIn.y, pts.elIn.y, 0.16);
      var pitGrad = ctx.createRadialGradient(pitX, pitY, 1, pitX, pitY, u * 0.11);
      pitGrad.addColorStop(0, 'rgba(148, 82, 12, 0.34)');
      pitGrad.addColorStop(0.55, 'rgba(168, 96, 16, 0.12)');
      pitGrad.addColorStop(1, 'rgba(168, 96, 16, 0)');
      ctx.fillStyle = pitGrad;
      ctx.beginPath();
      ctx.arc(pitX, pitY, u * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 深橄榄灰黑圆润四指手掌（与手腕平滑重叠衔接）
    drawSculptedHand(ctx, arm, u);

    // 5. 手持道具渲染在右手掌中
    if (arm.hasHeldItem) {
      ctx.save();
      ctx.translate(arm.haX, arm.haY);
      ctx.rotate(arm.handAngle - Math.PI * 0.5);
      drawHeldItem(ctx, arm.held, u, st.time, st.level, st.audioAmp);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 雕塑感深橄榄灰黑四指小胖手（拇指始终自然朝上，手指朝 handAngle 方向舒展扣住肚皮）
   */
  function drawSculptedHand(ctx, arm, u) {
    ctx.save();
    ctx.translate(arm.haX, arm.haY);
    ctx.rotate(arm.handAngle);
    // 右手向左侧内扣时（angle 接近 PI），翻转 Y 轴让大拇指依旧保持在手掌上方！
    if (arm.side > 0 && Math.abs(arm.handAngle) > Math.PI * 0.5) {
      ctx.scale(1, -1);
    }

    // 手掌基部（平滑覆盖手腕末端）
    var palmGrad = ctx.createRadialGradient(-u * 0.02, -u * 0.02, 2, u * 0.01, 0, u * 0.145);
    palmGrad.addColorStop(0, '#5A4D3E');
    palmGrad.addColorStop(0.58, '#3B3228');
    palmGrad.addColorStop(1, '#231E18');

    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.ellipse(-u * 0.01, 0, u * 0.088, u * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();

    // 顶部微翘胖拇指 + 3 根自然并拢圆润胖手指（参考图 2 / 4 / 5）
    var fingers = [
      { x: 0.042, y: -0.056, rx: 0.048, ry: 0.021, rot: -0.34 }, // 拇指
      { x: 0.074, y: -0.020, rx: 0.056, ry: 0.021, rot: -0.06 }, // 食指
      { x: 0.078, y:  0.016, rx: 0.058, ry: 0.021, rot:  0.05 }, // 中指
      { x: 0.064, y:  0.048, rx: 0.048, ry: 0.019, rot:  0.18 }  // 无名/小指
    ];

    for (var fi = 0; fi < fingers.length; fi++) {
      var f = fingers[fi];
      ctx.save();
      ctx.translate(f.x * u, f.y * u);
      ctx.rotate(f.rot);

      var fGrad = ctx.createLinearGradient(-f.rx * u, -f.ry * u, f.rx * u, f.ry * u);
      fGrad.addColorStop(0, '#4E4336');
      fGrad.addColorStop(0.65, '#332C24');
      fGrad.addColorStop(1, '#221D17');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.rx * u, f.ry * u, 0, 0, Math.PI * 2);
      ctx.fill();

      // 指背柔和微高光
      ctx.fillStyle = 'rgba(180, 160, 128, 0.16)';
      ctx.beginPath();
      ctx.ellipse(-f.rx * u * 0.12, -f.ry * u * 0.25, f.rx * u * 0.55, f.ry * u * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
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
      ctx.strokeStyle = '#9C6D32';
      ctx.lineWidth = u * 0.034;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, u * 0.08);
      ctx.lineTo(0, -u * 0.2);
      ctx.stroke();

      var fg = ctx.createRadialGradient(0, -u * 0.34, u * 0.04, 0, -u * 0.34, u * 0.24);
      fg.addColorStop(0, '#F5DF9B');
      fg.addColorStop(0.82, '#D7B05A');
      fg.addColorStop(1, '#A97F34');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.34, u * 0.22, u * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();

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
      ctx.strokeStyle = '#D9B675';
      ctx.lineWidth = u * 0.018;
      ctx.beginPath();
      ctx.moveTo(0, u * 0.1);
      ctx.lineTo(0, -u * 0.46);
      ctx.stroke();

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

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      var sOff = Math.sin(t * 6) * u * 0.025;
      ctx.beginPath();
      ctx.moveTo(-u * 0.03, -u * 0.45);
      ctx.quadraticCurveTo(-u * 0.06 + sOff, -u * 0.54, -u * 0.02, -u * 0.62);
      ctx.stroke();
    } else if (heldId === 'goji_thermos') {
      ctx.rotate(-0.35);
      var cg = ctx.createLinearGradient(-u * 0.09, 0, u * 0.09, 0);
      cg.addColorStop(0, '#9E322F');
      cg.addColorStop(0.42, '#DE5B52');
      cg.addColorStop(1, '#6E1E1D');
      ctx.fillStyle = cg;
      drawRoundedRectPath(ctx, -u * 0.085, -u * 0.28, u * 0.17, u * 0.34, 8);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 232, 180, 0.72)';
      ctx.fillRect(-u * 0.072, -u * 0.33, u * 0.144, u * 0.06);
      ctx.fillStyle = '#D92626';
      ctx.beginPath();
      ctx.ellipse(-u * 0.03, -u * 0.3, u * 0.022, u * 0.012, 0.3, 0, Math.PI * 2);
      ctx.ellipse(u * 0.026, -u * 0.305, u * 0.022, u * 0.012, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 226, 130, 0.85)';
      ctx.beginPath();
      ctx.arc(0, -u * 0.11, u * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== 5. 肚皮涂鸦与肚皮装 ====================

  function drawBellyDoodle(ctx, doodleId, cx, cy, rx, ry, u) {
    ctx.save();
    ctx.translate(cx, cy);

    if (doodleId === 'abs') {
      ctx.strokeStyle = 'rgba(42, 34, 28, 0.72)';
      ctx.lineWidth = Math.max(2, u * 0.022);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.52);
      ctx.lineTo(0, ry * 0.56);
      ctx.stroke();
      for (var row = 0; row < 4; row++) {
        var yy = -ry * 0.42 + row * ry * 0.25;
        var wRow = rx * (row === 3 ? 0.42 : 0.54);
        drawRoundedRectPath(ctx, -wRow, yy, wRow - u * 0.015, ry * 0.2, 8);
        ctx.stroke();
        drawRoundedRectPath(ctx, u * 0.015, yy, wRow - u * 0.015, ry * 0.2, 8);
        ctx.stroke();
      }
    } else if (doodleId === 'lucky') {
      ctx.fillStyle = 'rgba(206, 36, 32, 0.86)';
      ctx.font = '900 ' + Math.round(u * 0.165) + 'px "KaiTi", "STKaiti", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('大吉', 0, -ry * 0.22);
      ctx.fillText('大利', 0, ry * 0.24);
      ctx.strokeStyle = 'rgba(206, 36, 32, 0.55)';
      ctx.lineWidth = Math.max(2, u * 0.018);
      drawRoundedRectPath(ctx, -rx * 0.48, -ry * 0.52, rx * 0.96, ry * 1.04, 14);
      ctx.stroke();
    } else if (doodleId === 'no_slap') {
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

  function drawBellyOutfit(ctx, outfitId, rig, st) {
    var u = rig.u;
    var topY = rig.headY + u * 0.24;
    var cx = rig.bellyCx;
    var cy = rig.bellyCy;
    var ry = rig.bellyRy;

    ctx.save();

    if (outfitId === 'crop_top') {
      var hemY = cy - ry * 0.46;
      var cg = ctx.createLinearGradient(-u * 0.55, topY, u * 0.55, hemY);
      cg.addColorStop(0, '#FF7A63');
      cg.addColorStop(0.5, '#E85642');
      cg.addColorStop(1, '#BA3727');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(-u * 0.72, topY);
      ctx.lineTo(u * 0.72, topY);
      ctx.lineTo(u * 0.72, hemY + u * 0.06);
      ctx.quadraticCurveTo(cx, hemY - u * 0.08, -u * 0.72, hemY + u * 0.06);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(130, 32, 20, 0.38)';
      ctx.lineWidth = u * 0.024;
      ctx.beginPath();
      ctx.moveTo(-u * 0.62, hemY + u * 0.05);
      ctx.quadraticCurveTo(cx, hemY - u * 0.08, u * 0.62, hemY + u * 0.05);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 240, 170, 0.9)';
      ctx.font = '900 ' + Math.round(u * 0.095) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HAHA', cx, lerp(topY, hemY, 0.62));

    } else if (outfitId === 'rolled_vest') {
      var rollY = cy - ry * 0.62;
      var vg = ctx.createLinearGradient(-u * 0.5, topY, u * 0.5, rollY);
      vg.addColorStop(0, '#FFFFFF');
      vg.addColorStop(0.7, '#EAE6DC');
      vg.addColorStop(1, '#CFC8B9');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.36, topY - u * 0.02);
      ctx.quadraticCurveTo(cx, topY + u * 0.16, cx + u * 0.36, topY - u * 0.02);
      ctx.lineTo(cx + u * 0.56, rollY + u * 0.04);
      ctx.quadraticCurveTo(cx, rollY - u * 0.06, cx - u * 0.56, rollY + u * 0.04);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F7F4EC';
      ctx.beginPath();
      ctx.ellipse(cx, rollY, u * 0.48, u * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(155, 145, 130, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(158, 128, 92, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + ry * 0.34, u * 0.032, u * 0.018, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (outfitId === 'tight_suit') {
      var popped = st.buttonsPopped;
      var gap = popped ? u * 0.25 : 0;
      var botY = rig.crotchY + u * 0.04;

      if (!popped) {
        ctx.fillStyle = '#F5F4EE';
        ctx.beginPath();
        ctx.moveTo(cx - u * 0.17, topY);
        ctx.lineTo(cx + u * 0.17, topY);
        ctx.lineTo(cx, cy - u * 0.14);
        ctx.closePath();
        ctx.fill();
      }

      var suitGrad = ctx.createLinearGradient(cx - u * 0.6, topY, cx + u * 0.6, botY);
      suitGrad.addColorStop(0, '#363B4B');
      suitGrad.addColorStop(0.5, '#222632');
      suitGrad.addColorStop(1, '#14171F');
      ctx.fillStyle = suitGrad;

      ctx.beginPath();
      ctx.moveTo(cx - u * 0.72, topY);
      ctx.lineTo(cx - u * 0.16, topY);
      ctx.quadraticCurveTo(cx - gap * 0.7, cy - u * 0.1, cx - gap, botY);
      ctx.lineTo(cx - u * 0.72, botY);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx + u * 0.72, topY);
      ctx.lineTo(cx + u * 0.16, topY);
      ctx.quadraticCurveTo(cx + gap * 0.7, cy - u * 0.1, cx + gap, botY);
      ctx.lineTo(cx + u * 0.72, botY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#3F4659';
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.18, topY);
      ctx.lineTo(cx - u * 0.04, topY + u * 0.34);
      ctx.lineTo(cx - u * 0.24, topY + u * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + u * 0.18, topY);
      ctx.lineTo(cx + u * 0.04, topY + u * 0.34);
      ctx.lineTo(cx + u * 0.24, topY + u * 0.24);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(cx, topY + u * 0.06);
      if (popped) {
        ctx.rotate(Math.sin(st.time * 18) * 0.28 + 0.2);
      }
      ctx.fillStyle = '#C92A2A';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(u * 0.045, u * 0.22);
      ctx.lineTo(0, u * 0.34);
      ctx.lineTo(-u * 0.045, u * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (!popped) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1.5;
        for (var bi = 0; bi < 3; bi++) {
          var by = cy - u * 0.14 + bi * u * 0.16;
          ctx.beginPath();
          ctx.moveTo(cx - u * 0.22, by - u * 0.03);
          ctx.lineTo(cx + u * 0.22, by + u * 0.03);
          ctx.stroke();

          ctx.fillStyle = '#111319';
          ctx.beginPath();
          ctx.arc(cx, by, u * 0.028, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.3)';
          ctx.beginPath();
          ctx.arc(cx - u * 0.008, by - u * 0.008, u * 0.008, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  // ==================== 6. 五官反差表情与头饰（直接锚定在一体化头部上） ====================

  function drawFaceAndHeadwear(ctx, rig, st, wardrobe, sceneId, isStartScreen) {
    var u = rig.u;
    var lvl = st.level;
    var pitch = rig.pitch;
    var fSquash = rig.fSquash;
    var isStudioDeadpan = !isStartScreen && (lvl === 0 && (sceneId === 'green_studio' || wardrobe.head === 'headphones') && st.exhaustedTimer <= 0 && st.dizzyTimer <= 0);

    ctx.save();
    ctx.translate(rig.headX, rig.headY);
    ctx.rotate(rig.headRot);

    var eyeBaseY = u * (-0.062 - pitch * 0.088);
    var eyeSep = u * (0.138 * (1 - fSquash * 0.40));
    var mouthY = u * (0.095 - pitch * 0.082);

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

    // 眼睛
    drawEyes(ctx, u, eyeSep, eyeBaseY, st, isStudioDeadpan, fSquash, pitch, isStartScreen);

    // 鼻孔（憋笑 / 狂笑微张）
    if (lvl === 1 || lvl >= 3 || isStartScreen) {
      var nSpread = u * (0.028 + (lvl === 1 ? 0.01 : 0.005));
      var nY = lerp(eyeBaseY, mouthY, 0.42);
      ctx.fillStyle = 'rgba(115, 62, 12, 0.40)';
      ctx.beginPath();
      ctx.ellipse(-nSpread, nY, u * 0.011, u * 0.007, -0.3, 0, Math.PI * 2);
      ctx.ellipse(nSpread, nY, u * 0.011, u * 0.007, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 嘴巴与写实白牙口腔
    drawMouth(ctx, u, mouthY, st, isStudioDeadpan, fSquash, pitch, isStartScreen);

    // 头饰
    if (wardrobe.head && wardrobe.head !== 'none') {
      drawHeadwear(ctx, wardrobe.head, u, st, eyeBaseY, eyeSep);
    }

    ctx.restore();
  }

  function drawEyes(ctx, u, sep, ey, st, isStudioDeadpan, fSquash, pitch, isStartScreen) {
    var t = st.time;
    var lvl = isStartScreen ? 3 : st.level;
    var blink = Math.sin(st.blinkProgress);
    var dizzy = !isStartScreen && st.dizzyTimer > 0;
    var exhausted = !isStartScreen && st.exhaustedTimer > 0;

    for (var side = -1; side <= 1; side += 2) {
      var ex = side * sep;
      ctx.save();
      ctx.translate(ex, ey);

      if (dizzy) {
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
        ctx.strokeStyle = '#2B1F16';
        ctx.lineWidth = Math.max(2.5, u * 0.025);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-side * u * 0.05, -u * 0.036);
        ctx.lineTo(side * u * 0.025, 0);
        ctx.lineTo(-side * u * 0.05, u * 0.036);
        ctx.stroke();

      } else if (lvl >= 2) {
        // Lv.2 ~ Lv.4 眯成向上弯的月牙笑眼 + 笑纹（Lv.4 死死眯紧更显捧腹狂笑张力）
        var squeeze = lvl >= 4 ? 1.16 : 1.0;
        ctx.strokeStyle = '#2B1B11';
        ctx.lineWidth = Math.max(2.8, u * (0.026 + (lvl >= 3 ? 0.006 : 0)));
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (pitch > 0.45) {
          ctx.moveTo(-u * 0.064 * squeeze, u * 0.014);
          ctx.quadraticCurveTo(0, -u * 0.050 * squeeze, u * 0.064 * squeeze, u * 0.006);
        } else {
          ctx.moveTo(-u * 0.068 * squeeze, u * 0.018);
          ctx.quadraticCurveTo(0, -u * 0.048 * squeeze, u * 0.068 * squeeze, u * 0.014);
        }
        ctx.stroke();

        ctx.strokeStyle = lvl >= 4 ? 'rgba(155, 86, 14, 0.48)' : 'rgba(180, 108, 18, 0.34)';
        ctx.lineWidth = Math.max(1.5, u * 0.014);
        ctx.beginPath();
        ctx.moveTo(-u * 0.054, u * 0.044);
        ctx.quadraticCurveTo(0, u * 0.022, u * 0.054, u * 0.044);
        ctx.stroke();

        if (lvl >= 4) {
          // 眼角笑出鱼尾笑纹
          ctx.beginPath();
          ctx.moveTo(side * u * 0.072, u * 0.004);
          ctx.lineTo(side * u * 0.098, -u * 0.014);
          ctx.moveTo(side * u * 0.074, u * 0.022);
          ctx.lineTo(side * u * 0.098, u * 0.026);
          ctx.stroke();
        }

        if (lvl >= 3 && !isStartScreen) {
          ctx.fillStyle = 'rgba(116, 210, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(side * u * 0.072, u * 0.028, u * 0.024, u * 0.014, side * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }

      } else if (exhausted) {
        ctx.strokeStyle = '#3A2918';
        ctx.lineWidth = Math.max(2.2, u * 0.02);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.058, 0);
        ctx.quadraticCurveTo(0, u * 0.028, u * 0.058, 0);
        ctx.stroke();

      } else if (isStudioDeadpan) {
        var sr = u * 0.066;
        var sock = ctx.createRadialGradient(0, 0, sr * 0.3, 0, 0, sr * 1.4);
        sock.addColorStop(0, 'rgba(176, 102, 14, 0.32)');
        sock.addColorStop(1, 'rgba(176, 102, 14, 0)');
        ctx.fillStyle = sock;
        ctx.beginPath();
        ctx.arc(0, 0, sr * 1.4, 0, Math.PI * 2);
        ctx.fill();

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

        ctx.fillStyle = '#EFA621';
        ctx.beginPath();
        ctx.moveTo(-sr * 1.15, -sr * 0.9);
        ctx.lineTo(sr * 1.15, -sr * 0.9);
        ctx.lineTo(sr * 1.12, side < 0 ? -sr * 0.02 : sr * 0.12);
        ctx.quadraticCurveTo(0, sr * 0.02, -sr * 1.12, side < 0 ? sr * 0.12 : -sr * 0.02);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(72, 42, 14, 0.55)';
        ctx.lineWidth = Math.max(1.5, u * 0.014);
        ctx.beginPath();
        ctx.moveTo(-sr * 0.95, side < 0 ? sr * 0.08 : -sr * 0.06);
        ctx.quadraticCurveTo(0, -sr * 0.02, sr * 0.95, side < 0 ? -sr * 0.06 : sr * 0.08);
        ctx.stroke();

      } else {
        var er = u * 0.072;
        var openRatio = clamp(1 - blink * 0.92 - (lvl === 1 ? 0.32 : 0), 0.06, 1);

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

        var scGrad = ctx.createRadialGradient(-er * 0.25, -er * 0.25, er * 0.1, 0, 0, er);
        scGrad.addColorStop(0, '#B2E6BE');
        scGrad.addColorStop(0.65, P.eyeSclera);
        scGrad.addColorStop(1, P.eyeScleraShade);
        ctx.fillStyle = scGrad;
        ctx.fillRect(-er, -er, er * 2, er * 2);

        var px = st.lookX * er * 0.22;
        var py = st.lookY * er * 0.18;
        ctx.fillStyle = P.pupil;
        ctx.beginPath();
        ctx.arc(px, py, er * 0.56, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.beginPath();
        ctx.arc(px - er * 0.18, py - er * 0.18, er * 0.13, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    }
  }

  function drawMouth(ctx, u, my, st, isStudioDeadpan, fSquash, pitch, isStartScreen) {
    var t = st.time;
    var amp = isStartScreen ? (0.45 + Math.abs(Math.sin(t * 7)) * 0.35) : st.audioAmp;
    var lvl = isStartScreen ? 3 : st.level;
    var forcedPull = isStartScreen ? 0 : clamp(st.springs.mouthPull.value, 0, 1.2);
    var exhausted = !isStartScreen && st.exhaustedTimer > 0;

    ctx.save();
    ctx.translate(0, my);

    if (fSquash > 0.35) {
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
      var mw = u * (0.145 + forcedPull * 0.035);
      var mh = u * (0.045 + forcedPull * 0.075);
      ctx.fillStyle = P.mouthInside;
      drawRoundedRectPath(ctx, -mw, -mh * 0.5, mw * 2, mh, 8);
      ctx.fill();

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
        ctx.fillStyle = '#2B1813';
        ctx.beginPath();
        ctx.moveTo(-u * 0.075, -u * 0.004);
        ctx.quadraticCurveTo(0, u * 0.026, u * 0.075, -u * 0.004);
        ctx.quadraticCurveTo(0, u * 0.005, -u * 0.075, -u * 0.004);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(84, 58, 32, 0.72)';
        ctx.lineWidth = Math.max(1.8, u * 0.014);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-u * 0.088, 0);
        ctx.quadraticCurveTo(0, u * 0.006, u * 0.088, 0);
        ctx.stroke();
      }

    } else if (lvl === 1) {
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
      // 弯腰/仰天极度张大嘴 + 写实上下排白牙 + 深红口腔
      var levelOpen = lvl === 2 ? 0.58 : (lvl === 3 ? 0.90 : 1.12);
      var openAmt = lvl >= 4
        ? clamp(levelOpen * 0.65 + amp * 0.72 + Math.sin(t * 24) * 0.06, 0.58, 1.28)
        : clamp(levelOpen * 0.58 + amp * 0.72 + Math.sin(t * 24) * 0.06, 0.36, 1.25);

      var mw2 = u * (0.145 + openAmt * 0.042);
      var mh2 = u * (0.095 + openAmt * 0.125);
      var isSkyward = (pitch > 0.42);

      // 外唇柔和立体包裹暗影
      ctx.fillStyle = 'rgba(170, 92, 16, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, mh2 * 0.14, mw2 * 1.12, mh2 * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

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

      ctx.clip();

      // 肉粉色颤动舌头
      var tongueGrad = ctx.createRadialGradient(0, mh2 * 0.55, 2, 0, mh2 * 0.55, mw2 * 0.75);
      tongueGrad.addColorStop(0, '#EB838A');
      tongueGrad.addColorStop(1, '#A63A43');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(0, mh2 * 0.56 + Math.sin(t * 32) * u * 0.008, mw2 * 0.68, mh2 * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // 写实上排白牙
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

      ctx.strokeStyle = 'rgba(138, 128, 118, 0.42)';
      ctx.lineWidth = 1;
      for (var ui = -3; ui <= 3; ui++) {
        var ux = ui * mw2 * 0.22;
        ctx.beginPath();
        ctx.moveTo(ux, topY);
        ctx.lineTo(ux, topY + toothH * 1.45);
        ctx.stroke();
      }

      // 写实下排白牙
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

  function drawHeadwear(ctx, headId, u, st, eyeBaseY, eyeSep) {
    ctx.save();

    if (headId === 'headphones') {
      ctx.strokeStyle = '#222124';
      ctx.lineWidth = u * 0.048;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -u * 0.03, u * 0.275, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = u * 0.014;
      ctx.beginPath();
      ctx.arc(0, -u * 0.038, u * 0.285, Math.PI * 1.22, Math.PI * 1.78);
      ctx.stroke();

      for (var s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * u * 0.265, -u * 0.01);
        ctx.rotate(s * 0.14);
        var cupG = ctx.createLinearGradient(-u * 0.06, 0, u * 0.06, 0);
        cupG.addColorStop(0, '#3D3B40');
        cupG.addColorStop(0.5, '#1D1C20');
        cupG.addColorStop(1, '#111013');
        ctx.fillStyle = cupG;
        ctx.beginPath();
        ctx.ellipse(0, 0, u * 0.060, u * 0.122, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(180, 185, 195, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(s * u * 0.015, 0, u * 0.026, u * 0.062, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

    } else if (headId === 'sunglasses') {
      var slip = clamp(st.springs.sunglassesSlip.value, 0, 1.2);
      var sgY = eyeBaseY + slip * u * 0.085;
      var sgTilt = slip * 0.16 * Math.sin(st.time * 12);

      ctx.save();
      ctx.translate(0, sgY);
      ctx.rotate(sgTilt);

      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = Math.max(2.5, u * 0.02);
      ctx.beginPath();
      ctx.moveTo(-u * 0.26, -u * 0.01);
      ctx.lineTo(u * 0.26, -u * 0.01);
      ctx.stroke();

      for (var gs = -1; gs <= 1; gs += 2) {
        var lx = gs * eyeSep;
        ctx.fillStyle = '#141418';
        drawRoundedRectPath(ctx, lx - u * 0.092, -u * 0.055, u * 0.184, u * 0.112, 10);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = u * 0.022;
        ctx.beginPath();
        ctx.moveTo(lx - u * 0.05, -u * 0.036);
        ctx.lineTo(lx - u * 0.01, u * 0.032);
        ctx.stroke();
      }
      ctx.restore();

    } else if (headId === 'wig') {
      if (!st.wig.detached) {
        drawWigGraphic(ctx, u, st.springs.fanFlutter.value, st.time);
      }

    } else if (headId === 'crown') {
      ctx.save();
      ctx.translate(0, -u * 0.235);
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
      ctx.save();
      ctx.translate(0, -u * 0.13);
      var capG = ctx.createRadialGradient(-u * 0.06, -u * 0.12, u * 0.02, 0, -u * 0.04, u * 0.34);
      capG.addColorStop(0, 'rgba(255, 224, 238, 0.92)');
      capG.addColorStop(0.65, 'rgba(246, 165, 200, 0.82)');
      capG.addColorStop(1, 'rgba(218, 120, 162, 0.86)');
      ctx.fillStyle = capG;
      ctx.beginPath();
      ctx.arc(0, -u * 0.02, u * 0.285, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(u * 0.29, u * 0.06, 0, u * 0.02);
      ctx.quadraticCurveTo(-u * 0.29, u * 0.06, -u * 0.28, -u * 0.06);
      ctx.closePath();
      ctx.fill();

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
      ctx.moveTo(-u * 0.26, -u * 0.02);
      ctx.quadraticCurveTo(0, -u * 0.07, u * 0.26, -u * 0.02);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawWigGraphic(ctx, u, windFlutter, t) {
    ctx.save();
    ctx.translate(0, -u * 0.18);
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

  // ==================== 7. 飞散假发、崩飞扣子、情绪粒子 ====================

  function drawDetachedPhysicsItems(ctx, layout, st) {
    var u = layout.unit;

    if (st.wig.detached) {
      ctx.save();
      ctx.translate(layout.cx + st.wig.x * u, layout.cy + st.wig.y * u);
      ctx.rotate(st.wig.angle);
      drawWigGraphic(ctx, u, 0.3, st.time);
      ctx.restore();
    }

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

  // ==================== 8. 跟随手指的 5 种互动道具绘制 ====================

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
      var sway = active ? Math.sin(t * 28) * 0.22 : Math.sin(t * 3) * 0.05;
      ctx.rotate(-0.55 + sway);
      ctx.strokeStyle = '#9D6B32';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, u * 0.34);
      ctx.lineTo(0, -u * 0.04);
      ctx.stroke();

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
      drawRoundedRectPath(ctx, -u * 0.055, 0, u * 0.11, u * 0.24, 6);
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
      var dirToNaiwa = px < layout.cx ? 1 : -1;
      var fanR = u * 0.19;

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

      ctx.fillStyle = 'rgba(54, 68, 82, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, fanR, 0, Math.PI * 2);
      ctx.fill();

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
      ctx.rotate(-0.35 + Math.sin(t * 10) * 0.08);
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.moveTo(-u * 0.06, -u * 0.08);
      ctx.quadraticCurveTo(u * 0.09, -u * 0.06, u * 0.14, u * 0.14);
      ctx.quadraticCurveTo(-u * 0.02, u * 0.08, -u * 0.06, -u * 0.08);
      ctx.fill();

      ctx.strokeStyle = '#2E7D32';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-u * 0.06, -u * 0.08);
      ctx.lineTo(-u * 0.11, -u * 0.14);
      ctx.stroke();

      ctx.fillStyle = '#FFE047';
      ctx.beginPath();
      ctx.arc(-u * 0.08, u * 0.08, u * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF7B8';
      ctx.beginPath();
      ctx.arc(-u * 0.08, u * 0.08, u * 0.064, 0, Math.PI * 2);
      ctx.fill();

    } else if (activePropId === 'rubber_chicken') {
      var sq = ps.squeeze;
      if (sq > 0.1) {
        ctx.strokeStyle = 'rgba(255, 224, 71, ' + sq.toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -u * 0.12, u * (0.14 + (1 - sq) * 0.22), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.scale(1 + sq * 0.28, 1 - sq * 0.24);
      ctx.fillStyle = '#FFD92E';
      ctx.beginPath();
      ctx.ellipse(0, u * 0.06, u * 0.09, u * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -u * 0.11, u * 0.068, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.1, u * 0.044, u * (0.036 + sq * 0.025), 0, 0, Math.PI * 2);
      ctx.fill();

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

  // ==================== 9. 主渲染入口 ====================

  function drawNaiwaCharacter(ctx, layout, st, viewConfig) {
    var u = layout.unit;
    var sp = st.springs;
    var isStartScreen = !!(viewConfig && viewConfig.startScreen);
    var wardrobe = isStartScreen
      ? { head: 'none', belly: 'none', doodle: 'none', held: 'none' }
      : ((viewConfig && viewConfig.wardrobe) || { head: 'none', belly: 'none', doodle: 'none', held: 'none' });
    var sceneId = (viewConfig && viewConfig.sceneId) || 'white_studio';

    var isClimax = !isStartScreen && (st.hypoxiaActive || st.level >= 4);
    var climax = isClimax ? clamp(sp.collapseProgress.value, 0, 1) : 0;
    var sit = clamp(sp.sitProgress.value, 0, 1);
    var pose = isStartScreen ? 'start_laugh' : (isClimax ? 'climax' : (st.level >= 2 ? 'laugh' : 'idle'));

    var rig = computeCharacterRig(u, st, pose, wardrobe, isStartScreen);

    // Lv.4 高潮期全身高频抽搐抖动（双脚稳稳蹬地，不再侧翻倒地）
    var tremorAmp = climax * (0.45 + st.audioAmp * 0.95);
    var tremorX = climax > 0.02 ? Math.sin(st.time * 52) * u * 0.016 * tremorAmp : 0;
    var tremorY = climax > 0.02 ? Math.cos(st.time * 44) * u * 0.012 * tremorAmp : 0;

    ctx.save();
    ctx.translate(
      layout.cx + sp.bodyOffsetX.value * u * 0.22 + tremorX,
      layout.cy + sp.bodyBounceY.value * u * 0.15 + sit * u * 0.10 + tremorY
    );

    // 整体以脚底为支点施加统一挤压拉伸与仰天/弯腰整体微倾，确保头、身、四肢 100% 同步形变绝不脱节
    var groundY = u * 0.94;
    var bodyPivotRot = climax > 0.02
      ? (rig.leanBack * 0.12 - rig.bend * 0.08 + Math.sin(st.time * 38) * 0.024 * tremorAmp)
      : (rig.leanBack * 0.08);
    if (Math.abs(rig.squash) > 0.002 || Math.abs(bodyPivotRot) > 0.002) {
      ctx.translate(0, groundY);
      if (Math.abs(bodyPivotRot) > 0.002) {
        ctx.rotate(bodyPivotRot);
      }
      if (Math.abs(rig.squash) > 0.002) {
        ctx.scale(1 - rig.squash * 0.18, 1 + rig.squash * 0.20);
      }
      ctx.translate(0, -groundY);
    }

    // 1. 一体化无缝头-颈-肩-大肚皮-双腿 + 蹼状脚掌 + 羽化奶油肚皮 + 涂鸦/服装 + 手掌投影
    drawUnifiedBodyLayer(ctx, rig, st, wardrobe, isStartScreen);

    // 2. 五官反差表情与头饰（严丝合缝锁定在一体化头部锚点上）
    drawFaceAndHeadwear(ctx, rig, st, wardrobe, sceneId, isStartScreen);

    // 3. 双臂从肩部内侧自然融出，弯曲贴在奶白大肚皮两侧并带深棕渐变手掌
    drawSeamlessArmAndHand(ctx, rig.arms[-1], rig, wardrobe, st);
    drawSeamlessArmAndHand(ctx, rig.arms[1], rig, wardrobe, st);

    ctx.restore();
  }

  function render(ctx, st, layout, viewConfig) {
    if (!ctx || !st || !layout) return;
    viewConfig = viewConfig || {};
    var isStartScreen = !!viewConfig.startScreen;
    var sceneId = isStartScreen ? 'start_white' : (viewConfig.sceneId || 'white_studio');
    var activePropId = isStartScreen ? null : (viewConfig.activePropId || null);

    ctx.save();

    if (st.cameraShake > 0.01) {
      var mag = st.cameraShake * 10;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawSceneBackground(ctx, layout, sceneId, st);
    drawFloorShadow(ctx, layout, st);
    drawNaiwaCharacter(ctx, layout, st, viewConfig);

    if (sceneId === 'green_studio') {
      drawGreenStudioMicStand(ctx, layout, st);
    } else if (sceneId === 'bathhouse') {
      drawBathSteam(ctx, layout.width, layout.height, st.time, 0.75 + st.audioAmp * 0.35, true);
    }

    drawDetachedPhysicsItems(ctx, layout, st);
    drawParticles(ctx, layout, st);
    drawActivePropOverlay(ctx, layout, st, activePropId);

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
