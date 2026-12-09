(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};

  var SRC_W = 960;
  var SRC_H = 720; // 4:3 程序化兜底底图基准尺寸
  var PHOTO_W = 1200;
  var PHOTO_H = 900; // 4:3 高清原图无损烘焙尺寸（适配 2× Retina 画框）

  var Art = {
    cache: {},      // levelId -> { canvas, isCustom, src }
    pending: {}     // levelId -> array of callbacks
  };

  function clamp01(v, fallback) {
    if (typeof v !== 'number' || !isFinite(v)) return fallback;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  /**
   * 计算无变形 center-crop 裁剪矩形（无论原图竖图/方图/16:9 皆 100% 等比填满）
   * 支持 per-level cropOpts: { biasX, biasY, trimTop, trimBottom, trimLeft, trimRight }
   */
  Art.computeCenterCrop = function (imgW, imgH, targetAspect, cropOpts) {
    var aspect = targetAspect || (SRC_W / SRC_H);
    var opts = cropOpts || {};

    // 1. 可选极轻微边缘安全裁切（例如去掉角落水印/截图黑边，限制总裁切不超过 25%）
    var trimL = Math.min(0.15, clamp01(opts.trimLeft, 0));
    var trimR = Math.min(0.15, clamp01(opts.trimRight, 0));
    var trimT = Math.min(0.15, clamp01(opts.trimTop, 0));
    var trimB = Math.min(0.15, clamp01(opts.trimBottom, 0));

    var baseX = imgW * trimL;
    var baseY = imgH * trimT;
    var effW = Math.max(1, imgW * (1 - trimL - trimR));
    var effH = Math.max(1, imgH * (1 - trimT - trimB));

    var biasX = clamp01(opts.biasX, 0.5);
    var biasY = clamp01(opts.biasY, 0.42);

    var effAspect = effW / effH;
    var sx = baseX;
    var sy = baseY;
    var sw = effW;
    var sh = effH;

    if (effAspect > aspect) {
      // 有效画面更宽，按 biasX 水平聚焦裁切
      sw = effH * aspect;
      sx = baseX + (effW - sw) * biasX;
    } else if (effAspect < aspect) {
      // 有效画面更高（竖图/方图），按 biasY 垂直聚焦裁切（避免切掉人物头顶）
      sh = effW / aspect;
      sy = baseY + (effH - sh) * biasY;
    }
    return { sx: sx, sy: sy, sw: sw, sh: sh };
  };

  function bakeCroppedImage(img, cropOpts) {
    var c = document.createElement('canvas');
    c.width = PHOTO_W;
    c.height = PHOTO_H;
    var ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }
    var natW = img.naturalWidth || img.width;
    var natH = img.naturalHeight || img.height;
    var crop = Art.computeCenterCrop(natW, natH, PHOTO_W / PHOTO_H, cropOpts);
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, PHOTO_W, PHOTO_H);
    return c;
  }

  function fillRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
    ctx.fill();
  }

  /* ==================== 软粘土奶蛙通用绘笔（无黑描边，纯渐变体积感） ==================== */
  function drawClayNaiwa(ctx, cx, cy, scale, opts) {
    opts = opts || {};
    var mood = opts.mood || 'laugh'; // laugh | happy | cool | crown
    var flip = opts.flip ? -1 : 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale * flip, scale);

    // 地面柔影
    ctx.fillStyle = 'rgba(35, 55, 45, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 102, 74, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    // 鸭蹼双脚
    ctx.fillStyle = '#5F5340';
    ctx.beginPath();
    ctx.ellipse(-34, 96, 23, 9.5, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(34, 96, 23, 9.5, 0.06, 0, Math.PI * 2);
    ctx.fill();

    // 胖胖梨形奶黄身躯
    var bodyGrad = ctx.createRadialGradient(-24, -46, 10, 0, 10, 128);
    bodyGrad.addColorStop(0, '#FFF6AA');
    bodyGrad.addColorStop(0.45, '#FFD447');
    bodyGrad.addColorStop(0.84, '#F0A118');
    bodyGrad.addColorStop(1, '#C9720C');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -92);
    ctx.bezierCurveTo(38, -92, 50, -54, 60, -26);
    ctx.bezierCurveTo(96, -2, 100, 60, 66, 82);
    ctx.bezierCurveTo(34, 100, -34, 100, -66, 82);
    ctx.bezierCurveTo(-100, 60, -96, -2, -60, -26);
    ctx.bezierCurveTo(-50, -54, -38, -92, 0, -92);
    ctx.closePath();
    ctx.fill();

    // 奶油大肚皮
    var bellyGrad = ctx.createRadialGradient(-10, 8, 6, 0, 24, 62);
    bellyGrad.addColorStop(0, '#FFFDF7');
    bellyGrad.addColorStop(0.65, '#FFF0C2');
    bellyGrad.addColorStop(1, '#E8C67D');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 24, 52, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    // 腮红
    ctx.fillStyle = 'rgba(255, 118, 118, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-44, -42, 14, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(44, -42, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 双臂
    ctx.fillStyle = bodyGrad;
    if (opts.armsUp) {
      ctx.beginPath();
      ctx.ellipse(-74, -22, 18, 36, -0.58, 0, Math.PI * 2);
      ctx.ellipse(74, -22, 18, 36, 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5F5340';
      ctx.beginPath();
      ctx.ellipse(-92, -46, 13, 10, -0.4, 0, Math.PI * 2);
      ctx.ellipse(92, -46, 13, 10, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-62, -12);
      ctx.bezierCurveTo(-86, 12, -78, 42, -36, 42);
      ctx.bezierCurveTo(-22, 42, -20, 26, -30, 18);
      ctx.bezierCurveTo(-44, 14, -52, 4, -52, -8);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(62, -12);
      ctx.bezierCurveTo(86, 12, 78, 42, 36, 42);
      ctx.bezierCurveTo(22, 42, 20, 26, 30, 18);
      ctx.bezierCurveTo(44, 14, 52, 4, 52, -8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5F5340';
      ctx.beginPath();
      ctx.ellipse(-28, 30, 14, 9.5, 0.16, 0, Math.PI * 2);
      ctx.ellipse(28, 30, 14, 9.5, -0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // 表情
    if (mood === 'cool') {
      // 墨镜
      ctx.fillStyle = '#1E293B';
      fillRoundRect(ctx, -44, -76, 38, 22, 8);
      fillRoundRect(ctx, 6, -76, 38, 22, 8);
      ctx.fillRect(-8, -70, 16, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-36, -72, 12, 5);
      ctx.fillRect(14, -72, 12, 5);
    } else if (mood === 'happy') {
      // 圆溜溜亮眼
      ctx.fillStyle = '#7ED09B';
      ctx.beginPath();
      ctx.arc(-22, -64, 13, 0, Math.PI * 2);
      ctx.arc(22, -64, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1F2421';
      ctx.beginPath();
      ctx.arc(-21, -64, 7.5, 0, Math.PI * 2);
      ctx.arc(23, -64, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-24, -67, 3, 0, Math.PI * 2);
      ctx.arc(20, -67, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 弯弯大笑眼
      ctx.strokeStyle = '#4B2B09';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-36, -65);
      ctx.quadraticCurveTo(-22, -79, -8, -66);
      ctx.moveTo(8, -66);
      ctx.quadraticCurveTo(22, -79, 36, -65);
      ctx.stroke();
    }

    // 魔性大嘴
    var mouthGrad = ctx.createRadialGradient(0, -34, 4, 0, -36, 36);
    mouthGrad.addColorStop(0, '#B83333');
    mouthGrad.addColorStop(0.65, '#4A1015');
    mouthGrad.addColorStop(1, '#210508');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.moveTo(-32, -52);
    ctx.quadraticCurveTo(0, -68, 32, -52);
    ctx.bezierCurveTo(34, -22, 18, -10, 0, -10);
    ctx.bezierCurveTo(-18, -10, -34, -22, -32, -52);
    ctx.closePath();
    ctx.fill();

    // 白牙 + 红舌
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-25, -51);
    ctx.quadraticCurveTo(0, -62, 25, -51);
    ctx.lineTo(20, -42);
    ctx.quadraticCurveTo(0, -48, -20, -42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#E05858';
    ctx.beginPath();
    ctx.ellipse(0, -21, 16, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 王冠（庆典关）
    if (mood === 'crown' || opts.crown) {
      var crownGrad = ctx.createLinearGradient(0, -138, 0, -86);
      crownGrad.addColorStop(0, '#FFF59D');
      crownGrad.addColorStop(0.5, '#FACC15');
      crownGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = crownGrad;
      ctx.beginPath();
      ctx.moveTo(-34, -88);
      ctx.lineTo(-40, -124);
      ctx.lineTo(-14, -106);
      ctx.lineTo(0, -136);
      ctx.lineTo(14, -106);
      ctx.lineTo(40, -124);
      ctx.lineTo(34, -88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, -104, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(-22, -100, 5, 0, Math.PI * 2);
      ctx.arc(22, -100, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 宇航员透明头盔（太空关）
    if (opts.helmet) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 7;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.18)';
      ctx.beginPath();
      ctx.arc(0, -48, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -48, 56, -2.5, -1.65);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCloud(ctx, x, y, r, color) {
    ctx.fillStyle = color || 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.arc(x - r * 0.9, y + r * 0.22, r * 0.72, 0, Math.PI * 2);
    ctx.arc(x + r * 0.95, y + r * 0.25, r * 0.76, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSunflower(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#3E8E35';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(8, 45, 0, 92);
    ctx.stroke();
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#FFD43B' : '#F59F00';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 24, Math.sin(a) * 24, 14, 7, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6B3E16';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ==================== 7 张高识别度程序化兜底插画 ==================== */
  function renderFallbackScene(theme) {
    var c = document.createElement('canvas');
    c.width = SRC_W;
    c.height = SRC_H;
    var ctx = c.getContext('2d');
    var g;

    if (theme === 'meadow') {
      // L1 晨光草坪：晴空彩虹 + 向日葵 + 大笑奶蛙
      g = ctx.createLinearGradient(0, 0, 0, SRC_H);
      g.addColorStop(0, '#5BC0F8');
      g.addColorStop(0.58, '#D8F5FF');
      g.addColorStop(0.59, '#8CE06C');
      g.addColorStop(1, '#3D9634');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      // 彩虹弧
      var rbColors = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC'];
      for (var i = 0; i < rbColors.length; i++) {
        ctx.strokeStyle = rbColors[i];
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(480, 520, 440 - i * 18, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
      // 太阳
      ctx.fillStyle = '#FFE45E';
      ctx.beginPath();
      ctx.arc(140, 128, 62, 0, Math.PI * 2);
      ctx.fill();
      drawCloud(ctx, 760, 130, 44);
      drawCloud(ctx, 290, 175, 32);

      // 远山
      ctx.fillStyle = '#67C254';
      ctx.beginPath();
      ctx.ellipse(220, 460, 320, 120, 0, Math.PI, Math.PI * 2);
      ctx.ellipse(760, 470, 340, 135, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      drawSunflower(ctx, 136, 515, 1.15);
      drawSunflower(ctx, 825, 500, 1.25);
      drawSunflower(ctx, 245, 568, 0.85);
      drawClayNaiwa(ctx, 480, 445, 1.85, { mood: 'laugh', armsUp: true });
    } else if (theme === 'boba') {
      // L2 波霸奶茶泳池
      g = ctx.createLinearGradient(0, 0, 0, SRC_H);
      g.addColorStop(0, '#FFF1D0');
      g.addColorStop(0.42, '#FFD29D');
      g.addColorStop(0.43, '#E8B882');
      g.addColorStop(1, '#BA7D48');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      // 巨型吸管
      ctx.save();
      ctx.translate(710, 180);
      ctx.rotate(0.24);
      ctx.fillStyle = '#FF6B8B';
      ctx.fillRect(-32, -210, 64, 420);
      ctx.fillStyle = '#FFF5F7';
      for (var s = -180; s < 200; s += 56) {
        ctx.fillRect(-32, s, 64, 22);
      }
      ctx.restore();

      // 奶茶杯缘与奶盖波浪
      ctx.fillStyle = '#FFF9EC';
      ctx.beginPath();
      ctx.ellipse(480, 320, 430, 82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D99B62';
      ctx.beginPath();
      ctx.ellipse(480, 336, 385, 68, 0, 0, Math.PI * 2);
      ctx.fill();

      // 冰块
      ctx.fillStyle = 'rgba(255, 253, 245, 0.72)';
      ctx.save();
      ctx.translate(210, 360);
      ctx.rotate(-0.2);
      ctx.fillRect(-45, -38, 90, 76);
      ctx.restore();
      ctx.save();
      ctx.translate(755, 385);
      ctx.rotate(0.28);
      ctx.fillRect(-40, -34, 80, 68);
      ctx.restore();

      // 泳圈里的奶蛙
      drawClayNaiwa(ctx, 480, 388, 1.72, { mood: 'happy', armsUp: true });
      ctx.strokeStyle = '#FF5C8A';
      ctx.lineWidth = 42;
      ctx.beginPath();
      ctx.ellipse(480, 468, 155, 42, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();

      // 底部圆润大珍珠
      var pearls = [
        [135, 610, 42], [240, 640, 46], [360, 625, 40],
        [490, 648, 48], [625, 620, 44], [755, 642, 46], [855, 595, 38]
      ];
      for (var p = 0; p < pearls.length; p++) {
        var pg = ctx.createRadialGradient(pearls[p][0] - 12, pearls[p][1] - 12, 4, pearls[p][0], pearls[p][1], pearls[p][2]);
        pg.addColorStop(0, '#785A46');
        pg.addColorStop(0.45, '#3A261B');
        pg.addColorStop(1, '#1C100B');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pearls[p][0], pearls[p][1], pearls[p][2], 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'beach') {
      // L3 冲浪海湾：落日橘粉天空 + 青碧海浪 + 墨镜冲浪奶蛙
      g = ctx.createLinearGradient(0, 0, 0, 400);
      g.addColorStop(0, '#FF7E5F');
      g.addColorStop(0.55, '#FEB47B');
      g.addColorStop(1, '#FFF1B8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, 420);

      // 落日大太阳
      ctx.fillStyle = '#FFF07C';
      ctx.beginPath();
      ctx.arc(730, 210, 96, 0, Math.PI * 2);
      ctx.fill();

      // 椰子树剪影（左）
      ctx.strokeStyle = '#6B4226';
      ctx.lineWidth = 28;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(70, 560);
      ctx.quadraticCurveTo(130, 320, 175, 160);
      ctx.stroke();
      ctx.fillStyle = '#2F8F4E';
      var fronds = [-2.5, -1.7, -0.8, 0.1, 0.8];
      for (var f = 0; f < fronds.length; f++) {
        ctx.save();
        ctx.translate(175, 160);
        ctx.rotate(fronds[f]);
        ctx.beginPath();
        ctx.ellipse(65, 0, 74, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 海洋层
      g = ctx.createLinearGradient(0, 350, 0, SRC_H);
      g.addColorStop(0, '#00B4D8');
      g.addColorStop(0.5, '#0077B6');
      g.addColorStop(1, '#023E8A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 360, SRC_W, 360);

      // 巨浪卷曲
      ctx.fillStyle = '#48CAE4';
      ctx.beginPath();
      ctx.moveTo(0, 480);
      ctx.bezierCurveTo(240, 340, 560, 320, 960, 470);
      ctx.lineTo(960, 720);
      ctx.lineTo(0, 720);
      ctx.closePath();
      ctx.fill();

      // 白色浪花泡
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (var w = 40; w < 960; w += 92) {
        ctx.beginPath();
        ctx.arc(w, 595 + Math.sin(w * 0.02) * 26, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      // 彩色冲浪板
      ctx.save();
      ctx.translate(490, 520);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#FF4D6D';
      ctx.beginPath();
      ctx.ellipse(0, 0, 195, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.ellipse(0, 0, 145, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 沙滩排球
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(810, 520, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF595E';
      ctx.beginPath();
      ctx.moveTo(810, 520);
      ctx.arc(810, 520, 48, -0.5, 1.1);
      ctx.fill();
      ctx.fillStyle = '#1982C4';
      ctx.beginPath();
      ctx.moveTo(810, 520);
      ctx.arc(810, 520, 48, 1.8, 3.2);
      ctx.fill();

      drawClayNaiwa(ctx, 485, 360, 1.65, { mood: 'cool', armsUp: true });
    } else if (theme === 'balloon') {
      // L4 甜点热气球谷
      g = ctx.createLinearGradient(0, 0, 0, SRC_H);
      g.addColorStop(0, '#A5D8FF');
      g.addColorStop(0.52, '#FFE3F1');
      g.addColorStop(1, '#FFF3BF');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      drawCloud(ctx, 160, 170, 52);
      drawCloud(ctx, 810, 210, 58);

      // 粉彩甜甜圈山丘
      ctx.fillStyle = '#FFACC7';
      ctx.beginPath();
      ctx.ellipse(210, 720, 340, 190, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#99E9F2';
      ctx.beginPath();
      ctx.ellipse(760, 720, 360, 210, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#B2F2BB';
      ctx.beginPath();
      ctx.ellipse(490, 735, 310, 145, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // 远方小气球
      ctx.fillStyle = '#74C0FC';
      ctx.beginPath();
      ctx.arc(170, 320, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#D97706';
      ctx.fillRect(154, 386, 32, 24);

      // 主布丁热气球（巨大彩球 + 焦糖顶）
      ctx.strokeStyle = '#9C6644';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(415, 365);
      ctx.lineTo(430, 465);
      ctx.moveTo(545, 365);
      ctx.lineTo(530, 465);
      ctx.stroke();

      var balGrad = ctx.createRadialGradient(435, 160, 20, 480, 220, 195);
      balGrad.addColorStop(0, '#FFF3BF');
      balGrad.addColorStop(0.55, '#FF8787');
      balGrad.addColorStop(1, '#E64980');
      ctx.fillStyle = balGrad;
      ctx.beginPath();
      ctx.arc(480, 215, 168, 0, Math.PI * 2);
      ctx.fill();

      // 球体竖条纹
      ctx.fillStyle = 'rgba(255, 243, 191, 0.65)';
      ctx.beginPath();
      ctx.ellipse(480, 215, 62, 166, 0, 0, Math.PI * 2);
      ctx.fill();

      // 焦糖淋面顶
      ctx.fillStyle = '#7F3E18';
      ctx.beginPath();
      ctx.arc(480, 215, 168, Math.PI * 1.16, Math.PI * 1.84);
      ctx.quadraticCurveTo(540, 155, 480, 130);
      ctx.quadraticCurveTo(420, 155, 345, 130);
      ctx.closePath();
      ctx.fill();

      // 吊篮中的奶蛙
      drawClayNaiwa(ctx, 480, 472, 1.15, { mood: 'laugh', armsUp: true });
      ctx.fillStyle = '#C97B3A';
      fillRoundRect(ctx, 408, 496, 144, 96, 18);
      ctx.fillStyle = '#F2C185';
      ctx.fillRect(408, 524, 144, 16);
      ctx.fillRect(408, 558, 144, 16);
    } else if (theme === 'aurora') {
      // L5 极光露营：星空极光 + 帐篷 + 篝火 + 奶蛙
      g = ctx.createLinearGradient(0, 0, 0, SRC_H);
      g.addColorStop(0, '#0F172A');
      g.addColorStop(0.58, '#1E293B');
      g.addColorStop(1, '#14332A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      // 极光彩带
      var au1 = ctx.createLinearGradient(80, 80, 880, 260);
      au1.addColorStop(0, 'rgba(52, 211, 153, 0.15)');
      au1.addColorStop(0.4, 'rgba(56, 189, 248, 0.65)');
      au1.addColorStop(0.75, 'rgba(167, 139, 250, 0.65)');
      au1.addColorStop(1, 'rgba(244, 114, 182, 0.18)');
      ctx.strokeStyle = au1;
      ctx.lineWidth = 74;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(40, 210);
      ctx.bezierCurveTo(280, 60, 640, 290, 920, 120);
      ctx.stroke();

      // 星星与弯月
      ctx.fillStyle = '#FEF08A';
      for (var st = 0; st < 34; st++) {
        var sx = (st * 137) % 920 + 20;
        var sy = (st * 79) % 310 + 20;
        ctx.beginPath();
        ctx.arc(sx, sy, (st % 3) + 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(810, 115, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#121E32';
      ctx.beginPath();
      ctx.arc(828, 106, 38, 0, Math.PI * 2);
      ctx.fill();

      // 松树林剪影
      ctx.fillStyle = '#0D2922';
      var trees = [80, 175, 780, 875];
      for (var t = 0; t < trees.length; t++) {
        ctx.beginPath();
        ctx.moveTo(trees[t], 290);
        ctx.lineTo(trees[t] + 72, 530);
        ctx.lineTo(trees[t] - 72, 530);
        ctx.closePath();
        ctx.fill();
      }

      // 草坡地
      ctx.fillStyle = '#1D4D3B';
      ctx.beginPath();
      ctx.ellipse(480, 690, 580, 210, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // 三角帐篷（左）
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(215, 365);
      ctx.lineTo(355, 575);
      ctx.lineTo(75, 575);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(215, 435);
      ctx.lineTo(265, 575);
      ctx.lineTo(165, 575);
      ctx.closePath();
      ctx.fill();

      // 篝火（右）
      ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
      ctx.beginPath();
      ctx.arc(735, 530, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(735, 425);
      ctx.bezierCurveTo(790, 505, 795, 565, 735, 585);
      ctx.bezierCurveTo(675, 565, 680, 505, 735, 425);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(735, 470);
      ctx.bezierCurveTo(765, 520, 765, 560, 735, 575);
      ctx.bezierCurveTo(705, 560, 705, 520, 735, 470);
      ctx.fill();

      drawClayNaiwa(ctx, 488, 468, 1.62, { mood: 'happy' });
    } else if (theme === 'space') {
      // L6 奶酪太空：深空星云 + 奶酪土星 + 火箭 + 宇航员奶蛙
      g = ctx.createRadialGradient(480, 340, 60, 480, 360, 560);
      g.addColorStop(0, '#312E81');
      g.addColorStop(0.55, '#1E1B4B');
      g.addColorStop(1, '#090D1F');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      // 彩色星云光斑
      ctx.fillStyle = 'rgba(236, 72, 153, 0.22)';
      ctx.beginPath();
      ctx.arc(210, 190, 190, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.beginPath();
      ctx.arc(760, 520, 210, 0, Math.PI * 2);
      ctx.fill();

      // 繁星
      for (var k = 0; k < 55; k++) {
        ctx.fillStyle = k % 3 === 0 ? '#FDE047' : '#E0F2FE';
        ctx.beginPath();
        ctx.arc((k * 173) % 940 + 10, (k * 97) % 700 + 10, (k % 3) + 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 奶酪土星（左上）
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(195, 220, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#CA8A04';
      ctx.beginPath();
      ctx.arc(165, 195, 18, 0, Math.PI * 2);
      ctx.arc(225, 242, 14, 0, Math.PI * 2);
      ctx.arc(188, 260, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.ellipse(195, 224, 142, 30, -0.26, 0, Math.PI * 2);
      ctx.stroke();

      // 红白小火箭（右下）
      ctx.save();
      ctx.translate(785, 235);
      ctx.rotate(0.52);
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(0, -105);
      ctx.quadraticCurveTo(56, -20, 44, 72);
      ctx.lineTo(-44, 72);
      ctx.quadraticCurveTo(-56, -20, 0, -105);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-38, -24, 76, 66);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 8, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-26, 72);
      ctx.lineTo(0, 134);
      ctx.lineTo(26, 72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 月球表面底
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.ellipse(480, 730, 560, 155, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.ellipse(270, 645, 58, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(715, 650, 74, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      drawClayNaiwa(ctx, 480, 415, 1.65, { mood: 'happy', armsUp: true, helmet: true });
    } else {
      // L7 金色庆典：红丝绒聚光舞台 + 烟花彩带 + 王冠大笑奶蛙
      g = ctx.createRadialGradient(480, 290, 50, 480, 360, 560);
      g.addColorStop(0, '#991B1B');
      g.addColorStop(0.6, '#4C0519');
      g.addColorStop(1, '#1F040E');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SRC_W, SRC_H);

      // 金色聚光灯束
      ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
      ctx.beginPath();
      ctx.moveTo(150, 0);
      ctx.lineTo(390, 720);
      ctx.lineTo(660, 720);
      ctx.lineTo(280, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(810, 0);
      ctx.lineTo(570, 720);
      ctx.lineTo(300, 720);
      ctx.lineTo(680, 0);
      ctx.closePath();
      ctx.fill();

      // 两侧金色烟花
      var fwSpots = [[165, 185, '#FACC15'], [805, 175, '#38BDF8'], [140, 415, '#FB7185'], [825, 420, '#4ADE80']];
      for (var fw = 0; fw < fwSpots.length; fw++) {
        ctx.strokeStyle = fwSpots[fw][2];
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        for (var ray = 0; ray < 12; ray++) {
          var ang = (ray / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(fwSpots[fw][0] + Math.cos(ang) * 16, fwSpots[fw][1] + Math.sin(ang) * 16);
          ctx.lineTo(fwSpots[fw][0] + Math.cos(ang) * 76, fwSpots[fw][1] + Math.sin(ang) * 76);
          ctx.stroke();
        }
      }

      // 金边红毯舞台
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(480, 620, 390, 92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.ellipse(480, 616, 345, 72, 0, 0, Math.PI * 2);
      ctx.fill();

      // 漫天彩纸
      var confColors = ['#FDE047', '#38BDF8', '#FB7185', '#4ADE80', '#C084FC'];
      for (var cf = 0; cf < 38; cf++) {
        ctx.save();
        ctx.translate((cf * 127) % 900 + 30, (cf * 89) % 520 + 24);
        ctx.rotate(cf * 0.6);
        ctx.fillStyle = confColors[cf % confColors.length];
        ctx.fillRect(-10, -5, 20, 10);
        ctx.restore();
      }

      drawClayNaiwa(ctx, 480, 445, 1.82, { mood: 'crown', armsUp: true, crown: true });
    }

    return c;
  }

  /**
   * 异步加载指定关卡底图（优先尝试配置的原图与备选扩展名，失败则自动无缝回退到高画质兜底图）
   */
  Art.loadLevelArt = function (levelCfg, callback) {
    var id = levelCfg.id;
    if (this.cache[id]) {
      if (callback) callback(this.cache[id]);
      return;
    }
    if (this.pending[id]) {
      if (callback) this.pending[id].push(callback);
      return;
    }
    this.pending[id] = callback ? [callback] : [];

    var candidates = [];
    if (levelCfg.imageSrc) candidates.push(levelCfg.imageSrc);
    if (Array.isArray(levelCfg.altSrcs)) {
      for (var i = 0; i < levelCfg.altSrcs.length; i++) {
        if (levelCfg.altSrcs[i] && candidates.indexOf(levelCfg.altSrcs[i]) === -1) {
          candidates.push(levelCfg.altSrcs[i]);
        }
      }
    }

    var finish = function (result) {
      Art.cache[id] = result;
      var list = Art.pending[id] || [];
      delete Art.pending[id];
      for (var j = 0; j < list.length; j++) {
        list[j](result);
      }
    };

    var tryIndex = 0;
    function tryNext() {
      if (tryIndex >= candidates.length) {
        finish({
          canvas: renderFallbackScene(levelCfg.fallbackTheme),
          isCustom: false,
          src: 'fallback:' + levelCfg.fallbackTheme
        });
        return;
      }
      var url = candidates[tryIndex++];
      var img = new global.Image();
      img.onload = function () {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          finish({
            canvas: bakeCroppedImage(img, levelCfg.crop),
            isCustom: true,
            src: url
          });
        } else {
          tryNext();
        }
      };
      img.onerror = function () {
        tryNext();
      };
      img.src = url;
    }

    tryNext();
  };

  Art.getCached = function (levelId) {
    return this.cache[levelId] || null;
  };

  NP.Art = Art;
})(window);
