/* ==========================================================================
   《奶蛙的试炼 2 · 御剑飞升》高精度概念图级角色与法宝渲染库 (js/sprites.js)
   - 主角：修仙气息火柴人剑客（青玉道冠 + 仙气飘带 + 八卦莲台 + 剑指）
   - 武器：传统红穗玉柄青锋大宝剑 / 诛仙巨剑
   - 4 大精细小 Boss：镇魔金狮护法、炼丹青铜鼎魔、镇尸符箓道长、寒霜剑傀长老
   - 终极双形态 Boss：青莲奶蛙剑尊（12剑轮+青莲）→ 九霄雷劫金身奶帝（法相金轮+紫霄天雷+巨剑）
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  /* ==================== 1. 传统修仙大宝剑绘制 ==================== */
  function drawFlyingSword(ctx, x, y, angle, scale, opts) {
    var s = scale || 1;
    var o = opts || {};
    var isEvolved = !!o.evolved;
    var isFire = !!o.fire;
    var isIce = !!o.ice;
    var isGold = !!o.gold;
    var time = o.time || 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(s, s);

    // 剑气外发光拖尾
    var glowCol = isFire ? 'rgba(251, 146, 60, 0.34)'
      : (isIce ? 'rgba(125, 211, 252, 0.34)'
      : (isGold || isEvolved ? 'rgba(250, 204, 21, 0.34)' : 'rgba(45, 212, 191, 0.30)'));
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.ellipse(8, 0, 30, 8.5, 0, 0, TWO_PI);
    ctx.fill();

    // 飘动红剑穗（传统大宝剑灵魂细节）
    var tasselWave = Math.sin(time * 11 + x * 0.03) * 4.5;
    ctx.strokeStyle = isIce ? '#38bdf8' : '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-32, tasselWave, -40, tasselWave * 1.35);
    ctx.stroke();
    ctx.strokeStyle = isIce ? '#bae6fd' : '#f87171';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-31, -tasselWave * 0.5, -38, -tasselWave * 0.7);
    ctx.stroke();

    // 剑首金球 & 缠绳剑柄
    ctx.fillStyle = '#ca8a04';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(-23, 0, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.fillRect(-20.5, -2.4, 11.5, 4.8);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-18, -2.4); ctx.lineTo(-16, 2.4);
    ctx.moveTo(-14, -2.4); ctx.lineTo(-12, 2.4);
    ctx.stroke();

    // 云纹青铜金剑格（护手）
    ctx.fillStyle = isIce ? '#7dd3fc' : '#eab308';
    ctx.strokeStyle = isIce ? '#0c4a6e' : '#713f12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9.5, -9.5);
    ctx.quadraticCurveTo(-5, -6, -5.5, 0);
    ctx.quadraticCurveTo(-5, 6, -9.5, 9.5);
    ctx.quadraticCurveTo(-12.5, 5, -11, 0);
    ctx.quadraticCurveTo(-12.5, -5, -9.5, -9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 剑格中心镶嵌翠玉/火晶
    ctx.fillStyle = isFire ? '#f97316' : (isIce ? '#e0f2fe' : '#10b981');
    ctx.beginPath();
    ctx.arc(-8.2, 0, 2.5, 0, TWO_PI);
    ctx.fill();

    // 双刃阔剑身（立体双面寒光渐变）
    var bladeGrad = ctx.createLinearGradient(-6, -5, 34, 5);
    if (isFire) {
      bladeGrad.addColorStop(0, '#fef08a');
      bladeGrad.addColorStop(0.5, '#fb923c');
      bladeGrad.addColorStop(1, '#fff7ed');
    } else if (isIce) {
      bladeGrad.addColorStop(0, '#f0f9ff');
      bladeGrad.addColorStop(0.55, '#7dd3fc');
      bladeGrad.addColorStop(1, '#e0f2fe');
    } else if (isGold || isEvolved) {
      bladeGrad.addColorStop(0, '#fef9c3');
      bladeGrad.addColorStop(0.5, '#facc15');
      bladeGrad.addColorStop(1, '#ffffff');
    } else {
      bladeGrad.addColorStop(0, '#e2e8f0');
      bladeGrad.addColorStop(0.5, '#99f6e4');
      bladeGrad.addColorStop(1, '#ffffff');
    }
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = isFire ? '#9a3412' : (isGold || isEvolved ? '#854d0e' : '#0f766e');
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, -4.4);
    ctx.lineTo(24, -3.5);
    ctx.lineTo(35, 0);
    ctx.lineTo(24, 3.5);
    ctx.lineTo(-6, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 剑脊高光中线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(31, 0);
    ctx.stroke();

    ctx.restore();
  }

  /* ==================== 2. 主角：修仙气息火柴人剑客 ==================== */
  function drawDaoistStickman(ctx, p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);

    // 脚下旋转八卦护体光阵
    ctx.save();
    ctx.rotate(time * 0.9);
    var ringR = p.wanJianTimer > 0 ? 34 : 26;
    ctx.strokeStyle = p.wanJianTimer > 0 ? 'rgba(250, 204, 21, 0.78)' : 'rgba(45, 212, 191, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 6, ringR, 0, TWO_PI);
    ctx.stroke();
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * TWO_PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (ringR - 4), 6 + Math.sin(a) * (ringR - 4));
      ctx.lineTo(Math.cos(a) * (ringR + 3), 6 + Math.sin(a) * (ringR + 3));
      ctx.stroke();
    }
    ctx.restore();

    // 柔和地面投影
    ctx.fillStyle = 'rgba(10, 18, 28, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 19, 14, 5.5, 0, 0, TWO_PI);
    ctx.fill();

    // 无敌闪烁
    if (p.invuln > 0 && Math.floor(time * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    var dir = p.facing < 0 ? -1 : 1;
    var stride = p.isMoving ? Math.sin(p.movePhase) : 0;
    var bob = p.isMoving ? Math.abs(Math.sin(p.movePhase)) * -2.6 : Math.sin(time * 3.5) * 1.4;

    ctx.translate(0, bob);

    // 仙气青白道袍飘带（在火柴人背后随风摆动）
    var ribbonWave = Math.sin(time * 7) * 5;
    ctx.strokeStyle = 'rgba(153, 246, 228, 0.85)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(-dir * 16, -12 + ribbonWave, -dir * 28, -2 - ribbonWave * 0.7);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.quadraticCurveTo(-dir * 14, 6 - ribbonWave * 0.7, -dir * 26, 12 + ribbonWave * 0.6);
    ctx.stroke();

    // 经典火柴人躯干与双腿
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 躯干
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 5);
    // 左右腿
    ctx.moveTo(0, 5);
    ctx.lineTo(-6 + stride * 7, 17);
    ctx.moveTo(0, 5);
    ctx.lineTo(6 - stride * 7, 17);
    ctx.stroke();

    // 简约仙侠腰带（青金一抹点缀）
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(4, 2);
    ctx.stroke();

    // 双臂：前手捏「御剑剑指」，后手自然垂摆
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(dir * 9, -4);
    ctx.lineTo(dir * 14, -10);
    ctx.moveTo(0, -7);
    ctx.lineTo(-dir * 8, 1 - stride * 3);
    ctx.stroke();

    // 剑指指尖灵光点
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.arc(dir * 15, -11, 2.8 + Math.sin(time * 10) * 0.8, 0, TWO_PI);
    ctx.fill();

    // 火柴人头部（带淡淡灵光白描边防融进暗地）
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -18, 8.2, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 亮青修仙眸光
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.arc(dir * 3.4, -18.5, 1.8, 0, TWO_PI);
    ctx.fill();

    // 头顶精致青玉道冠发髻 + 飘动发带
    ctx.fillStyle = '#0d9488';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -27, 3.8, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, -26.5);
    ctx.lineTo(6, -26.5);
    ctx.stroke();
    // 飘动青色发带
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-dir * 5, -23);
    ctx.quadraticCurveTo(-dir * 14, -24 + ribbonWave * 0.6, -dir * 20, -19 + ribbonWave * 0.8);
    ctx.stroke();

    // 剑意满格周身金光提示环
    if (p.intent >= p.intentMax) {
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.45 + Math.sin(time * 9) * 0.3) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -4, 24 + Math.sin(time * 8) * 2, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* ==================== 3. 四大精细概念图小 Boss ==================== */

  // 3.1 镇魔金狮护法（红金软陶狮子 + 卷云鬃毛 + 铜铃 + 发光金珠）
  function drawBossLion(ctx, r, time, hitFlash) {
    var bob = Math.sin(time * 5.2) * 3;
    ctx.translate(0, bob);

    // 火焰卷尾
    ctx.save();
    ctx.rotate(Math.sin(time * 6) * 0.15);
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, r * 0.25);
    ctx.quadraticCurveTo(-r * 1.25, -r * 0.1, -r * 1.02, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.28, -r * 0.68, r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 胖乎乎红金软陶躯干
    var bodyG = ctx.createRadialGradient(-r * 0.2, -r * 0.1, r * 0.1, 0, r * 0.2, r * 0.95);
    bodyG.addColorStop(0, hitFlash ? '#ffffff' : '#fde68a');
    bodyG.addColorStop(0.52, hitFlash ? '#fef3c7' : '#f97316');
    bodyG.addColorStop(1, '#b91c1c');
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.26, r * 0.82, r * 0.68, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 暖金小肚皮
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.36, r * 0.48, r * 0.4, 0, 0, TWO_PI);
    ctx.fill();

    // 环绕一圈红色卷云狮鬃
    var maneCount = 10;
    for (var m = 0; m < maneCount; m++) {
      var ma = (m / maneCount) * TWO_PI;
      var mx = Math.cos(ma) * r * 0.66;
      var my = -r * 0.26 + Math.sin(ma) * r * 0.56;
      ctx.fillStyle = (m % 2 === 0) ? '#dc2626' : '#ea580c';
      ctx.strokeStyle = '#6c1a0e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, r * 0.24, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 狮头主体（暖金软陶）
    var headG = ctx.createRadialGradient(-r * 0.15, -r * 0.45, r * 0.08, 0, -r * 0.26, r * 0.64);
    headG.addColorStop(0, '#fef08a');
    headG.addColorStop(0.6, '#f59e0b');
    headG.addColorStop(1, '#c2410c');
    ctx.fillStyle = headG;
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.26, r * 0.6, r * 0.5, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 威风卷眉 + 琥珀金眼 + 红鼻头
    [-1, 1].forEach(function (side) {
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#5c190c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(side * r * 0.24, -r * 0.32, r * 0.14, r * 0.12, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(side * r * 0.24, -r * 0.32, r * 0.08, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(side * r * 0.21, -r * 0.35, r * 0.035, 0, TWO_PI);
      ctx.fill();
      // 怒卷红眉
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.08, -r * 0.44);
      ctx.quadraticCurveTo(side * r * 0.28, -r * 0.56, side * r * 0.42, -r * 0.42);
      ctx.stroke();
    });

    // 宽红狮鼻与咧嘴
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.18, r * 0.16, r * 0.1, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 0.2, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // 项圈铜铃
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, r * 0.16, r * 0.11, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 怀抱发光镇魔金珠 + 双爪
    var orbR = r * 0.24 + Math.sin(time * 8) * 2;
    var orbG = ctx.createRadialGradient(0, r * 0.44, 2, 0, r * 0.44, orbR * 1.45);
    orbG.addColorStop(0, '#ffffff');
    orbG.addColorStop(0.45, '#fde047');
    orbG.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = orbG;
    ctx.beginPath();
    ctx.arc(0, r * 0.44, orbR * 1.45, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 2;
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.ellipse(side * r * 0.34, r * 0.44, r * 0.18, r * 0.13, side * 0.3, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    });
  }

  // 3.2 炼丹青铜鼎魔（三足双耳青铜古鼎 + 炉顶三昧金火 + 怒萌雕纹脸）
  function drawBossCauldron(ctx, r, time, hitFlash) {
    var bob = Math.sin(time * 4.5) * 2.5;
    ctx.translate(0, bob);

    // 顶部升腾的三昧丹火（多层动态火焰）
    var fPulse = Math.sin(time * 12) * 0.12;
    ctx.save();
    var fireG = ctx.createRadialGradient(0, -r * 0.72, r * 0.08, 0, -r * 0.85, r * 0.75);
    fireG.addColorStop(0, '#ffffff');
    fireG.addColorStop(0.35, '#fef08a');
    fireG.addColorStop(0.7, '#f97316');
    fireG.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = fireG;
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, -r * 0.52);
    ctx.quadraticCurveTo(-r * 0.38, -r * (1.18 + fPulse), -r * 0.12, -r * 0.92);
    ctx.quadraticCurveTo(0, -r * (1.42 - fPulse), r * 0.14, -r * 0.94);
    ctx.quadraticCurveTo(r * 0.42, -r * (1.16 + fPulse), r * 0.46, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 左右卷云青铜双耳
    ctx.strokeStyle = '#473c25';
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = 'round';
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.arc(side * r * 0.82, -r * 0.16, r * 0.24, side > 0 ? -Math.PI * 0.65 : Math.PI * 0.35, side > 0 ? Math.PI * 0.65 : Math.PI * 1.65);
      ctx.stroke();
      ctx.strokeStyle = '#a1864d';
      ctx.lineWidth = r * 0.08;
      ctx.stroke();
      ctx.strokeStyle = '#473c25';
      ctx.lineWidth = r * 0.14;
    });

    // 三只敦实青铜鼎足
    ctx.fillStyle = '#6b5c3a';
    ctx.strokeStyle = '#2e2718';
    ctx.lineWidth = 2.4;
    [-0.48, 0, 0.48].forEach(function (ox) {
      ctx.beginPath();
      ctx.roundRect(ox * r - r * 0.14, r * 0.48, r * 0.28, r * 0.38, 8);
      ctx.fill();
      ctx.stroke();
    });

    // 青铜铜绿渐变鼎身
    var potG = ctx.createRadialGradient(-r * 0.24, -r * 0.12, r * 0.1, 0, r * 0.08, r * 0.95);
    potG.addColorStop(0, hitFlash ? '#ffffff' : '#b49a5d');
    potG.addColorStop(0.55, hitFlash ? '#fef3c7' : '#5f6f58');
    potG.addColorStop(1, '#3b3724');
    ctx.fillStyle = potG;
    ctx.strokeStyle = '#292417';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.86, r * 0.68, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 厚重青铜鼎口沿
    ctx.fillStyle = '#a3894c';
    ctx.strokeStyle = '#292417';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.48, r * 0.66, r * 0.16, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.48, r * 0.52, r * 0.1, 0, 0, TWO_PI);
    ctx.fill();

    // 鼎腹浮雕怒萌表情（粗眉 + 亮金大眼 + 撇嘴）
    [-1, 1].forEach(function (side) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#292417';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(side * r * 0.3, r * 0.04, r * 0.17, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(side * r * 0.3, r * 0.04, r * 0.095, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(side * r * 0.26, 0, r * 0.038, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#b49a5d';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.1, -r * 0.08);
      ctx.lineTo(side * r * 0.44, -r * 0.18);
      ctx.stroke();
    });
    ctx.strokeStyle = '#292417';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, r * 0.36, r * 0.16, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // 3.3 镇尸符箓道长（深靛青官服官帽 + 额前飘动镇魂黄符 + 环绕木佛珠）
  function drawBossJiangshi(ctx, r, time, hitFlash) {
    var hop = Math.abs(Math.sin(time * 5.6)) * -10;
    ctx.translate(0, hop);

    // 环绕后半圈木佛珠
    var beadCount = 14;
    for (var i = 0; i < beadCount; i++) {
      var a = (i / beadCount) * TWO_PI + time * 1.6;
      if (Math.sin(a) >= 0) continue;
      var bx = Math.cos(a) * r * 1.12;
      var by = r * 0.1 + Math.sin(a) * r * 0.38;
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#3b1806';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.12, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 深靛蓝道袍身躯
    var robeG = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.9);
    robeG.addColorStop(0, hitFlash ? '#ffffff' : '#334155');
    robeG.addColorStop(1, '#0f172a');
    ctx.fillStyle = robeG;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.1);
    ctx.lineTo(r * 0.56, -r * 0.1);
    ctx.lineTo(r * 0.72, r * 0.86);
    ctx.lineTo(-r * 0.72, r * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 向前平伸的僵尸小短手
    ctx.fillStyle = '#1e293b';
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.roundRect(side > 0 ? r * 0.42 : -r * 0.92, -r * 0.04, r * 0.5, r * 0.24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5e6d8';
      ctx.beginPath();
      ctx.arc(side * r * 0.92, r * 0.08, r * 0.12, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
    });

    // 圆润苍白软陶脸蛋
    ctx.fillStyle = hitFlash ? '#ffffff' : '#f3e5d8';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -r * 0.34, r * 0.48, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 发光淡金幽眼
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.32, r * 0.09, r * 0.06, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.22, -r * 0.32, r * 0.09, r * 0.06, 0, 0, TWO_PI);
    ctx.fill();

    // 古官帽（深蓝金边 + 金顶珠）
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.68, r * 0.64, r * 0.17, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.72, r * 0.42, Math.PI, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -r * 1.14, r * 0.1, 0, TWO_PI);
    ctx.fill();

    // 额前飘动发光镇魂黄符（朱砂符文）
    var talWave = Math.sin(time * 8) * 3.5;
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.68);
    ctx.lineTo(r * 0.15, -r * 0.68);
    ctx.lineTo(r * 0.15 + talWave, -r * 0.02);
    ctx.lineTo(-r * 0.15 + talWave, -r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 朱砂符纹笔触
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(talWave * 0.8, -r * 0.14);
    ctx.moveTo(-r * 0.08, -r * 0.44); ctx.lineTo(r * 0.08, -r * 0.44);
    ctx.moveTo(-r * 0.08 + talWave * 0.5, -r * 0.28); ctx.lineTo(r * 0.08 + talWave * 0.5, -r * 0.28);
    ctx.stroke();

    // 环绕前半圈光泽木佛珠
    for (var j = 0; j < beadCount; j++) {
      var a2 = (j / beadCount) * TWO_PI + time * 1.6;
      if (Math.sin(a2) < 0) continue;
      var bx2 = Math.cos(a2) * r * 1.12;
      var by2 = r * 0.1 + Math.sin(a2) * r * 0.38;
      var bg = ctx.createRadialGradient(bx2 - 2, by2 - 2, 1, bx2, by2, r * 0.13);
      bg.addColorStop(0, '#d97706');
      bg.addColorStop(1, '#78350f');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#3b1806';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx2, by2, r * 0.13, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 3.4 寒霜剑傀长老（悬浮冰霜云纹战甲 + 4把悬浮冰霜大宝剑 + 寒冰灵眸）
  function drawBossSwordPuppet(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 4.2) * 5;
    ctx.translate(0, hover);

    // 脚下寒霜雾气环
    ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92, r * 0.76, r * 0.22, 0, 0, TWO_PI);
    ctx.fill();

    // 背后对称悬浮 4 把冰霜大宝剑
    var swordAngles = [-2.35, -1.88, -1.26, -0.79];
    for (var s = 0; s < swordAngles.length; s++) {
      var sa = swordAngles[s] + Math.sin(time * 3.5 + s) * 0.06;
      var sx = Math.cos(sa) * r * 0.88;
      var sy = Math.sin(sa) * r * 0.88;
      drawFlyingSword(ctx, sx, sy, sa, 0.85, { ice: true, time: time });
    }

    // 冰霜战甲裙摆与肩甲
    var armG = ctx.createLinearGradient(-r * 0.7, -r * 0.5, r * 0.7, r * 0.8);
    armG.addColorStop(0, hitFlash ? '#ffffff' : '#e0f2fe');
    armG.addColorStop(0.5, hitFlash ? '#f0f9ff' : '#93c5fd');
    armG.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = armG;
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.18);
    ctx.lineTo(r * 0.48, -r * 0.18);
    ctx.lineTo(r * 0.64, r * 0.74);
    ctx.lineTo(0, r * 0.88);
    ctx.lineTo(-r * 0.64, r * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 两侧雕纹冰肩甲
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.ellipse(side * r * 0.62, r * 0.02, r * 0.28, r * 0.22, side * 0.35, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    });

    // 头盔与冰羽发髻
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(0, -r * 0.42, r * 0.44, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 额头冰晶菱石
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.lineTo(r * 0.1, -r * 0.66);
    ctx.lineTo(0, -r * 0.52);
    ctx.lineTo(-r * 0.1, -r * 0.66);
    ctx.closePath();
    ctx.fill();

    // 发光寒冰灵眸
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.ellipse(-r * 0.17, -r * 0.36, r * 0.11, r * 0.075, 0.1, 0, TWO_PI);
    ctx.ellipse(r * 0.17, -r * 0.36, r * 0.11, r * 0.075, -0.1, 0, TWO_PI);
    ctx.fill();
  }

  /* ==================== 4. 终极双形态 Boss：青莲奶蛙剑尊 / 九霄雷劫金身奶帝 ==================== */
  function drawCanonicalNaiwaEye(ctx, x, y, r, glowing) {
    if (glowing) {
      ctx.fillStyle = '#bbf7d0';
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.56, 0, TWO_PI);
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#739448';
    ctx.strokeStyle = '#3b280e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#151915';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - r * 0.22, y - r * 0.24, r * 0.25, 0, TWO_PI);
    ctx.fill();
  }

  function drawFinalBossNaiwa(ctx, b, time) {
    var r = b.radius || 62;
    var isPhase2 = b.phase === 2;
    var hitFlash = b.hitFlash > 0.05;
    var floatY = Math.sin(time * (isPhase2 ? 4.8 : 2.8)) * (isPhase2 ? 7 : 4.5);

    ctx.save();
    ctx.translate(b.x, b.y);

    // 地面法阵阴影
    ctx.fillStyle = isPhase2 ? 'rgba(126, 34, 206, 0.28)' : 'rgba(20, 184, 166, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, r * 1.05, r * 1.15, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();

    ctx.translate(0, floatY);

    if (!isPhase2) {
      // ---------- 一阶段：青莲奶蛙剑尊 ----------
      // 1) 背后旋转 12 把青锋剑轮
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -r * 0.12, r * 1.16, 0, TWO_PI);
      ctx.stroke();
      for (var k = 0; k < 12; k++) {
        var ka = (k / 12) * TWO_PI + time * 0.65;
        var kx = Math.cos(ka) * r * 1.24;
        var ky = -r * 0.12 + Math.sin(ka) * r * 1.24;
        drawFlyingSword(ctx, kx, ky, ka, 0.72, { time: time });
      }
      ctx.restore();

      // 2) 脚下多瓣发光青莲法台
      var petalCount = 9;
      for (var p = 0; p < petalCount; p++) {
        var pa = -Math.PI * 0.08 + (p / (petalCount - 1)) * Math.PI * 1.16;
        var px = Math.cos(pa - Math.PI * 0.5) * r * 0.85;
        var py = r * 0.66 + Math.sin(pa - Math.PI * 0.5) * r * 0.18;
        var lg = ctx.createLinearGradient(0, r * 0.4, px, py + 24);
        lg.addColorStop(0, '#ccfbf1');
        lg.addColorStop(1, '#0d9488');
        ctx.fillStyle = lg;
        ctx.strokeStyle = '#115e59';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(px * 0.78, r * 0.72, r * 0.24, r * 0.38, (p - 4) * 0.24, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }

      // 3) 白金仙风道袍（盘坐身躯）
      var robeG = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.72);
      robeG.addColorStop(0, '#ffffff');
      robeG.addColorStop(0.6, '#f1f5f9');
      robeG.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = robeG;
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.22);
      ctx.quadraticCurveTo(-r * 0.96, r * 0.16, -r * 0.82, r * 0.66);
      ctx.quadraticCurveTo(0, r * 0.84, r * 0.82, r * 0.66);
      ctx.quadraticCurveTo(r * 0.96, r * 0.16, r * 0.44, -r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 金色交领与玉佩腰带
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, -r * 0.2);
      ctx.lineTo(r * 0.14, r * 0.24);
      ctx.moveTo(r * 0.26, -r * 0.2);
      ctx.lineTo(-r * 0.14, r * 0.24);
      ctx.stroke();
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.arc(0, r * 0.36, r * 0.1, 0, TWO_PI);
      ctx.fill();

      // 4) 正版软陶暖黄梨形奶蛙头部
      var frogG = ctx.createRadialGradient(-r * 0.14, -r * 0.58, r * 0.08, 0, -r * 0.4, r * 0.56);
      frogG.addColorStop(0, hitFlash ? '#ffffff' : '#FFF08A');
      frogG.addColorStop(0.58, hitFlash ? '#fef9c3' : '#F8D452');
      frogG.addColorStop(1, '#E6A626');
      ctx.fillStyle = frogG;
      ctx.strokeStyle = '#5D441B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.4, r * 0.42, r * 0.44, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      drawCanonicalNaiwaEye(ctx, -r * 0.21, -r * 0.46, r * 0.125, false);
      drawCanonicalNaiwaEye(ctx, r * 0.21, -r * 0.46, r * 0.125, false);
      ctx.strokeStyle = '#5D441B';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -r * 0.34, r * 0.12, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      // ---------- 二阶段：九霄雷劫金身奶帝 ----------
      // 1) 背后巨大佛道金身法相轮
      ctx.save();
      ctx.rotate(time * 0.55);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.22, r * 1.12, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(0, -r * 0.22, r * 1.24, 0, TWO_PI);
      ctx.stroke();
      for (var fl = 0; fl < 8; fl++) {
        var fa = (fl / 8) * TWO_PI;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(Math.cos(fa) * r * 1.18, -r * 0.22 + Math.sin(fa) * r * 1.18, r * 0.11, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();

      // 2) 周身紫霄天雷电弧
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.8;
      for (var bolt = 0; bolt < 4; bolt++) {
        var ba = bolt * Math.PI * 0.5 + time * 2.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ba) * r * 0.6, Math.sin(ba) * r * 0.6);
        ctx.lineTo(Math.cos(ba + 0.22) * r * 1.1, Math.sin(ba + 0.22) * r * 1.1);
        ctx.lineTo(Math.cos(ba - 0.12) * r * 1.48, Math.sin(ba - 0.12) * r * 1.48);
        ctx.stroke();
      }

      // 3) 6 把巨型金色灵剑环绕护法
      for (var gs = 0; gs < 6; gs++) {
        var gsa = (gs / 6) * TWO_PI - time * 1.15;
        drawFlyingSword(ctx, Math.cos(gsa) * r * 1.56, Math.sin(gsa) * r * 1.56, gsa + Math.PI * 0.5, 1.18, { gold: true, time: time });
      }

      // 4) 正版暖黄梨形奶蛙金身主体（宽奶白肚皮 + 深褐爪脚）
      var bodyG2 = ctx.createRadialGradient(-r * 0.18, -r * 0.32, r * 0.1, 0, 0, r * 1.05);
      bodyG2.addColorStop(0, hitFlash ? '#ffffff' : '#FFF49E');
      bodyG2.addColorStop(0.55, hitFlash ? '#fef08a' : '#F8D452');
      bodyG2.addColorStop(1, '#D98218');
      ctx.fillStyle = bodyG2;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.72);
      ctx.bezierCurveTo(-r * 0.46, -r * 1.04, r * 0.46, -r * 1.04, r * 0.42, -r * 0.72);
      ctx.bezierCurveTo(r * 0.92, -r * 0.18, r * 0.88, r * 0.68, 0, r * 0.78);
      ctx.bezierCurveTo(-r * 0.88, r * 0.68, -r * 0.92, -r * 0.18, -r * 0.42, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白大圆肚
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.18, r * 0.54, r * 0.44, 0, 0, TWO_PI);
      ctx.fill();

      // 翠玉金甲护肩与腰带
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.66, -r * 0.24);
      ctx.quadraticCurveTo(0, -r * 0.02, r * 0.66, -r * 0.24);
      ctx.lineTo(r * 0.54, -r * 0.42);
      ctx.quadraticCurveTo(0, -r * 0.24, -r * 0.54, -r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(-r * 0.56, r * 0.36, r * 1.12, r * 0.2, 8);
      ctx.fill();
      ctx.stroke();

      // 深褐指尖张开双臂 & 蹼足
      ctx.fillStyle = '#4E4337';
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.arc(side * r * 0.86, 0, r * 0.15, 0, TWO_PI);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(side * r * 0.32, r * 0.88, r * 0.14, r * 0.2, side * 0.2, 0, TWO_PI);
        ctx.fill();
      });

      // 觉醒荧光翡翠双眸
      drawCanonicalNaiwaEye(ctx, -r * 0.22, -r * 0.68, r * 0.135, true);
      drawCanonicalNaiwaEye(ctx, r * 0.22, -r * 0.68, r * 0.135, true);
    }

    ctx.restore();
  }

  /* ==================== 5. 新增四位宗门妖王精细建模 ==================== */
  // 5.1 九尾妖狐仙姬（红白九尾 + 绯金仙裙 + 4盏青焰鬼灯）
  function drawBossNineFox(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 3.4) * 4;
    ctx.save();
    ctx.translate(0, hover);

    // 背后九条红白渐层狐尾（扇形摇曳）
    for (var i = 0; i < 9; i++) {
      var frac = (i - 4) / 4;
      var sway = Math.sin(time * 3.8 + i * 0.65) * 0.14;
      var ang = -Math.PI * 0.5 + frac * 1.45 + sway;
      ctx.save();
      ctx.rotate(ang);
      var tg = ctx.createLinearGradient(0, 0, 0, -r * 1.65);
      tg.addColorStop(0, hitFlash ? '#ffffff' : '#991b1b');
      tg.addColorStop(0.55, hitFlash ? '#ffffff' : '#ef4444');
      tg.addColorStop(1, '#fff7ed');
      ctx.fillStyle = tg;
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.28, -r * 0.95, 0, -r * 1.68);
      ctx.quadraticCurveTo(-r * 0.28, -r * 0.95, 0, -r * 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 绯红金纹仙裙与白纱下摆
    var rg = ctx.createLinearGradient(0, -r * 0.3, 0, r * 0.9);
    rg.addColorStop(0, hitFlash ? '#ffffff' : '#dc2626');
    rg.addColorStop(0.65, '#991b1b');
    rg.addColorStop(1, '#fef3c7');
    ctx.fillStyle = rg;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.22);
    ctx.quadraticCurveTo(-r * 0.68, r * 0.35, -r * 0.44, r * 0.85);
    ctx.quadraticCurveTo(0, r * 1.0, r * 0.44, r * 0.85);
    ctx.quadraticCurveTo(r * 0.68, r * 0.35, r * 0.34, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 脸庞、墨发与一对红白狐耳
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, -r * 0.38, r * 0.32, 0, TWO_PI);
    ctx.fill();
    [-1, 1].forEach(function (side) {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.14, -r * 0.58);
      ctx.lineTo(side * r * 0.38, -r * 0.96);
      ctx.lineTo(side * r * 0.34, -r * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.arc(0, -r * 0.34, r * 0.23, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.36, 2.4, 0, TWO_PI);
    ctx.arc(r * 0.08, -r * 0.36, 2.4, 0, TWO_PI);
    ctx.fill();

    // 4 盏环绕青焰鬼灯
    for (var l = 0; l < 4; l++) {
      var la = time * 1.7 + (l / 4) * TWO_PI;
      var lx = Math.cos(la) * r * 1.18;
      var ly = Math.sin(la) * r * 0.85;
      ctx.fillStyle = 'rgba(45, 212, 191, 0.32)';
      ctx.beginPath();
      ctx.arc(lx, ly, 12, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#5eead4';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.5;
      ctx.fillRect(lx - 5, ly - 7, 10, 14);
      ctx.strokeRect(lx - 5, ly - 7, 10, 14);
    }
    ctx.restore();
  }

  // 5.2 墨玉琵琶魔姬（青墨仙裙 + 青铜金琵琶 + 金色音波环与月牙音刃）
  function drawBossPipaDemon(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 3.1) * 5;
    ctx.save();
    ctx.translate(0, hover);

    // 两侧扩散金色音波环
    [-1, 1].forEach(function (side) {
      for (var w = 0; w < 3; w++) {
        var wp = ((time * 1.6 + w * 0.33) % 1);
        ctx.strokeStyle = 'rgba(251, 191, 36, ' + (0.75 * (1 - wp)) + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(side * (r * 0.65 + wp * r * 0.85), -r * 0.05, r * 0.14, r * (0.35 + wp * 0.32), 0, 0, TWO_PI);
        ctx.stroke();
      }
    });

    // 环绕月牙金音刃
    for (var c = 0; c < 4; c++) {
      var ca = time * 2.2 + (c / 4) * TWO_PI;
      ctx.save();
      ctx.rotate(ca);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(r * 1.05, 0, 11, -0.9, 0.9);
      ctx.arc(r * 0.96, 0, 9, 0.9, -0.9, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 飘逸墨玉仙带与长裙
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.72)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, -r * 0.15);
    ctx.bezierCurveTo(-r * 1.05, -r * 0.6, -r * 0.9, r * 0.55, -r * 0.45, r * 0.82);
    ctx.moveTo(r * 0.25, -r * 0.15);
    ctx.bezierCurveTo(r * 1.05, -r * 0.6, r * 0.9, r * 0.55, r * 0.45, r * 0.82);
    ctx.stroke();

    var dg = ctx.createLinearGradient(0, -r * 0.35, 0, r * 0.9);
    dg.addColorStop(0, hitFlash ? '#ffffff' : '#134e4a');
    dg.addColorStop(1, '#064e3b');
    ctx.fillStyle = dg;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.25);
    ctx.lineTo(-r * 0.46, r * 0.85);
    ctx.quadraticCurveTo(0, r * 0.98, r * 0.46, r * 0.85);
    ctx.lineTo(r * 0.28, -r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 头部与金步摇
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, -r * 0.42, r * 0.26, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -r * 0.38, r * 0.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -r * 0.66, 5, 0, TWO_PI);
    ctx.fill();

    // 斜抱青铜金琵琶
    ctx.save();
    ctx.rotate(-0.48);
    ctx.fillStyle = hitFlash ? '#ffffff' : '#d97706';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16, r * 0.26, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-4, -r * 0.56, 8, r * 0.44);
    ctx.restore();

    ctx.restore();
  }

  // 5.3 玄武镇海巨龟（碧波水纹 + 八卦翡翠龟甲 + 盘踞青灵玄蛇）
  function drawBossXuanwu(ctx, r, time, hitFlash) {
    // 脚下碧波扩散环
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.58, r * (1.1 + Math.sin(time * 3) * 0.08), r * 0.42, 0, 0, TWO_PI);
    ctx.stroke();

    // 四只粗壮玄龟巨足与龟首
    ctx.fillStyle = hitFlash ? '#ffffff' : '#166534';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2.2;
    [[-0.65, 0.48], [0.65, 0.48], [-0.55, -0.1], [0.55, -0.1]].forEach(function (pt) {
      ctx.beginPath();
      ctx.ellipse(pt[0] * r, pt[1] * r, r * 0.24, r * 0.18, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    });
    // 龟首（朝右前方）
    ctx.beginPath();
    ctx.ellipse(r * 0.88, r * 0.18, r * 0.28, r * 0.2, 0.15, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(r * 0.98, r * 0.12, 3.5, 0, TWO_PI);
    ctx.fill();

    // 翡翠八卦龟甲
    var sg = ctx.createRadialGradient(-r * 0.2, -r * 0.15, 8, 0, r * 0.1, r * 0.9);
    sg.addColorStop(0, hitFlash ? '#ffffff' : '#34d399');
    sg.addColorStop(0.65, '#047857');
    sg.addColorStop(1, '#064e3b');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.12, r * 0.85, r * 0.62, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 甲面金色六边形与八卦纹
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.82)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var h = 0; h < 6; h++) {
      var ha = (h / 6) * TWO_PI;
      var hx = Math.cos(ha) * r * 0.44;
      var hy = r * 0.12 + Math.sin(ha) * r * 0.32;
      if (h === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();

    // 盘踞背部的青灵玄蛇（发光 S 形蛇身 + 昂起龙头）
    var sway = Math.sin(time * 4.2) * 5;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = r * 0.24;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.22);
    ctx.bezierCurveTo(-r * 0.85, -r * 0.55, r * 0.55, -r * 0.95, r * 0.2 + sway, -r * 0.72);
    ctx.stroke();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = r * 0.08;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 玄蛇龙头与青眼
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(r * 0.26 + sway, -r * 0.72, r * 0.22, r * 0.15, 0.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(r * 0.34 + sway, -r * 0.75, 3, 0, TWO_PI);
    ctx.fill();
  }

  // 5.4 焚天朱雀炎灵（赤金烈焰双翼 + 长尾凤羽 + 火环）
  function drawBossVermilionBird(ctx, r, time, hitFlash) {
    var flap = Math.sin(time * 7.5) * 0.24;
    ctx.save();

    // 烈焰光环
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, time * 2, time * 2 + Math.PI * 1.45);
    ctx.stroke();

    // 长尾凤羽（三条波浪赤金尾翎）
    for (var t = -1; t <= 1; t++) {
      ctx.strokeStyle = t === 0 ? '#fde047' : '#f97316';
      ctx.lineWidth = t === 0 ? 5 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(t * 6, r * 0.3);
      ctx.quadraticCurveTo(t * r * 0.55 + Math.sin(time * 5 + t) * 10, r * 0.95, t * r * 0.35, r * 1.45);
      ctx.stroke();
    }

    // 展开的赤金烈焰双翼
    [-1, 1].forEach(function (side) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(flap);
      var wg = ctx.createLinearGradient(0, 0, r * 1.45, -r * 0.65);
      wg.addColorStop(0, hitFlash ? '#ffffff' : '#dc2626');
      wg.addColorStop(0.55, '#f97316');
      wg.addColorStop(1, '#fef08a');
      ctx.fillStyle = wg;
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.08);
      ctx.quadraticCurveTo(r * 0.85, -r * 0.95, r * 1.48, -r * 0.58);
      ctx.lineTo(r * 1.18, -r * 0.08);
      ctx.lineTo(r * 1.32, r * 0.16);
      ctx.lineTo(r * 0.82, r * 0.22);
      ctx.lineTo(r * 0.14, r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // 凤凰躯体、头冠与金喙
    var bg = ctx.createRadialGradient(0, -4, 4, 0, 0, r * 0.45);
    bg.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
    bg.addColorStop(0.6, '#ef4444');
    bg.addColorStop(1, '#991b1b');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.34, r * 0.46, 0, 0, TWO_PI);
    ctx.fill();
    // 火焰冠羽
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-8, -r * 0.42);
    ctx.lineTo(0, -r * 0.85);
    ctx.lineTo(8, -r * 0.42);
    ctx.closePath();
    ctx.fill();
    // 双眼
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-7, -r * 0.24, 3.2, 0, TWO_PI);
    ctx.arc(7, -r * 0.24, 3.2, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  /* ==================== 6. 五大秘境中立灵兽精细建模 ==================== */
  function drawNeutralAura(ctx, r, time, provoked) {
    ctx.strokeStyle = provoked ? 'rgba(248, 113, 113, 0.72)' : 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, time * 1.1, time * 1.1 + TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 6.1 青铜镇妖钟灵
  function drawNeutralBell(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var bob = Math.sin(time * 3.5) * 4;
    ctx.save();
    ctx.translate(0, bob);
    // 金色符环
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, r * 1.15, r * 0.34, 0, 0, TWO_PI);
    ctx.stroke();
    // 青铜古钟钟身
    var g = ctx.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, hitFlash ? '#ffffff' : '#78716c');
    g.addColorStop(0.5, hitFlash ? '#ffffff' : '#d6b66f');
    g.addColorStop(1, '#57534e');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.72);
    ctx.quadraticCurveTo(0, -r * 0.92, r * 0.45, -r * 0.72);
    ctx.lineTo(r * 0.78, r * 0.62);
    ctx.quadraticCurveTo(0, r * 0.85, -r * 0.78, r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 萌萌发光金眼与微笑
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.04, 4.5, 0, TWO_PI);
    ctx.arc(r * 0.24, -r * 0.04, 4.5, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, r * 0.06, r * 0.14, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // 底部红穗
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.72);
    ctx.lineTo(Math.sin(time * 5) * 5, r * 1.08);
    ctx.stroke();
    ctx.restore();
  }

  // 6.2 千年人参果仙
  function drawNeutralGinseng(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var hop = Math.abs(Math.sin(time * 4.5)) * 5;
    ctx.save();
    ctx.translate(0, -hop);
    // 暖白胖胖人参身躯
    var g = ctx.createRadialGradient(-4, -6, 3, 0, 0, r * 0.85);
    g.addColorStop(0, hitFlash ? '#ffffff' : '#fef9c3');
    g.addColorStop(1, '#d6b485');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.56, r * 0.72, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    // 头顶翡翠嫩叶与红果
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, -r * 0.82, r * 0.26, r * 0.12, -0.5, 0, TWO_PI);
    ctx.ellipse(r * 0.24, -r * 0.82, r * 0.26, r * 0.12, 0.5, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -r * 0.92, 5, 0, TWO_PI);
    ctx.fill();
    // 可爱笑脸与腮红
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.12, 3.2, 0, TWO_PI);
    ctx.arc(r * 0.18, -r * 0.12, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.beginPath();
    ctx.arc(-r * 0.28, r * 0.02, 4.2, 0, TWO_PI);
    ctx.arc(r * 0.28, r * 0.02, 4.2, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 6.3 聚宝金蟾尊者
  function drawNeutralToad(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    // 脚下翠玉元宝堆
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 1.6;
    [-0.45, 0, 0.45].forEach(function (ox) {
      ctx.beginPath();
      ctx.ellipse(ox * r, r * 0.55, r * 0.3, r * 0.18, 0, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    });
    // 金蟾本体
    var g = ctx.createRadialGradient(-4, -8, 4, 0, 0, r * 0.82);
    g.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
    g.addColorStop(0.6, '#f59e0b');
    g.addColorStop(1, '#b45309');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.04, r * 0.68, r * 0.54, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    // 嘴叼大铜钱
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, r * 0.24, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-3.5, r * 0.24 - 3.5, 7, 7);
    // 金蟾双眼
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.22, 4.2, 0, TWO_PI);
    ctx.arc(r * 0.26, -r * 0.22, 4.2, 0, TWO_PI);
    ctx.fill();
  }

  // 6.4 太极阴阳双鱼
  function drawNeutralYinYang(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    ctx.save();
    ctx.rotate(time * 2.2);
    // 中心小太极珠
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();
    // 阳金锦鲤 + 阴墨锦鲤
    [
      { a: 0, body: hitFlash ? '#ffffff' : '#fbbf24', fin: '#fef08a' },
      { a: Math.PI, body: hitFlash ? '#ffffff' : '#0284c7', fin: '#67e8f9' }
    ].forEach(function (fish) {
      ctx.save();
      ctx.rotate(fish.a);
      ctx.fillStyle = fish.body;
      ctx.strokeStyle = fish.fin;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r * 0.58, 0, r * 0.22, r * 0.44, 0.25, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.62, -r * 0.22, 3, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  // 6.5 镇山石猴大圣
  function drawNeutralMonkey(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var hover = Math.sin(time * 4.0) * 4;
    ctx.save();
    ctx.translate(0, hover);
    // 脚下筋斗云
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(-r * 0.35, r * 0.68, r * 0.26, 0, TWO_PI);
    ctx.arc(0, r * 0.64, r * 0.34, 0, TWO_PI);
    ctx.arc(r * 0.35, r * 0.68, r * 0.26, 0, TWO_PI);
    ctx.fill();
    // 石猴金甲身躯
    ctx.fillStyle = hitFlash ? '#ffffff' : '#94a3b8';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.44, r * 0.48, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    // 猴头 + 紧箍咒金圈
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, -r * 0.36, r * 0.34, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -r * 0.48, r * 0.3, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    // 手持发光如意金箍棒
    ctx.save();
    ctx.rotate(Math.sin(time * 6) * 0.45 - 0.3);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-r * 1.05, -4, r * 2.1, 8);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-r * 1.12, -5, r * 0.3, 10);
    ctx.fillRect(r * 0.82, -5, r * 0.3, 10);
    ctx.restore();
    ctx.restore();
  }

  /* ==================== 7. 隐藏真结局 Boss：鸿蒙奶道祖 ==================== */
  function drawBossChaosNaiwa(ctx, b, time) {
    var r = b.radius || 68;
    var hitFlash = b.hitFlash > 0.05;
    var floatY = Math.sin(time * 3.2) * 6;

    ctx.save();
    ctx.translate(b.x, b.y + floatY);

    // 1) 巨大旋转星云水墨太极光轮
    ctx.save();
    ctx.rotate(time * 0.55);
    var cg = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.65);
    cg.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
    cg.addColorStop(0.5, 'rgba(99, 102, 241, 0.32)');
    cg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.65, 0, TWO_PI);
    ctx.fill();

    // 太极核心圆环
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, TWO_PI);
    ctx.stroke();

    // 8 块旋转金色八卦道碑
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * TWO_PI;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -r * 1.46);
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-13, -16, 26, 32, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-7, -8, 14, 3);
      ctx.fillRect(-7, -1, 5, 3);
      ctx.fillRect(2, -1, 5, 3);
      ctx.fillRect(-7, 6, 14, 3);
      ctx.restore();
    }
    ctx.restore();

    // 2) 脚下星光白玉莲座
    for (var p = 0; p < 7; p++) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse((p - 3) * r * 0.24, r * 0.85, r * 0.22, r * 0.34, (p - 3) * 0.22, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 3) 星辰黑金帝王道袍（包覆正版梨形奶蛙）
    var robeG = ctx.createLinearGradient(0, -r * 0.35, 0, r * 0.85);
    robeG.addColorStop(0, hitFlash ? '#ffffff' : '#1e1b4b');
    robeG.addColorStop(1, '#090d16');
    ctx.fillStyle = robeG;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.25);
    ctx.quadraticCurveTo(-r * 0.95, r * 0.22, -r * 0.72, r * 0.75);
    ctx.lineTo(r * 0.72, r * 0.75);
    ctx.quadraticCurveTo(r * 0.95, r * 0.22, r * 0.42, -r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4) 正版梨形奶黄奶蛙本体（严格忠于三视图！）
    var bodyG = ctx.createRadialGradient(-r * 0.14, -r * 0.3, 6, 0, 0, r * 0.88);
    bodyG.addColorStop(0, hitFlash ? '#ffffff' : '#FFF176');
    bodyG.addColorStop(0.55, hitFlash ? '#ffffff' : '#FFD54F');
    bodyG.addColorStop(1, '#F59E0B');
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.bezierCurveTo(r * 0.34, -r * 0.82, r * 0.48, -r * 0.32, r * 0.56, r * 0.14);
    ctx.bezierCurveTo(r * 0.6, r * 0.58, r * 0.36, r * 0.74, 0, r * 0.74);
    ctx.bezierCurveTo(-r * 0.36, r * 0.74, -r * 0.6, r * 0.58, -r * 0.56, r * 0.14);
    ctx.bezierCurveTo(-r * 0.48, -r * 0.32, -r * 0.34, -r * 0.82, 0, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 奶白圆肚 + 帝王金玉腰带
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.24, r * 0.42, r * 0.35, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.48, r * 0.44, r * 0.96, r * 0.16, 6);
    ctx.fill();
    ctx.stroke();

    // 头顶星辰道冠
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.16, -r * 1.06, r * 0.32, r * 0.26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.93);
    ctx.lineTo(r * 0.32, -r * 0.93);
    ctx.stroke();

    // 正版翡翠绿眼与淡然微笑
    drawCanonicalNaiwaEye(ctx, -r * 0.19, -r * 0.62, r * 0.115, false);
    drawCanonicalNaiwaEye(ctx, r * 0.19, -r * 0.62, r * 0.115, false);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -r * 0.5, r * 0.12, 0.2, Math.PI - 0.2);
    ctx.stroke();

    ctx.restore();
  }

  /* ==================== 8. 三档仙侠宝箱与掉落道具绘制 ==================== */
  function drawChest(ctx, ch, time) {
    var r = ch.radius || 24;
    var pulse = 0.85 + Math.sin(time * 4 + ch.id) * 0.15;
    ctx.save();
    ctx.translate(ch.x, ch.y);

    // 底部灵光环
    ctx.fillStyle = ch.color + '33';
    ctx.beginPath();
    ctx.arc(0, 4, r * 1.25 * pulse, 0, TWO_PI);
    ctx.fill();

    // 雕花仙箱本体
    ctx.fillStyle = ch.hitFlash > 0 ? '#ffffff' : (ch.tier === 'gold_box' ? '#581c87' : (ch.tier === 'jade_box' ? '#065f46' : '#78350f'));
    ctx.strokeStyle = ch.tier === 'gold_box' ? '#fde047' : (ch.tier === 'jade_box' ? '#6ee7b7' : '#fbbf24');
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-r * 0.88, -r * 0.66, r * 1.76, r * 1.32, 6);
    ctx.fill();
    ctx.stroke();

    // 顶盖横饰与金锁扣
    ctx.fillStyle = ch.color;
    ctx.fillRect(-r * 0.88, -r * 0.18, r * 1.76, 5);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.roundRect(-5, -r * 0.28, 10, 14, 3);
    ctx.fill();

    // 受损血条
    if (ch.hp < ch.maxHp) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(-r, -r - 12, r * 2, 5);
      ctx.fillStyle = ch.color;
      ctx.fillRect(-r, -r - 12, r * 2 * (ch.hp / ch.maxHp), 5);
    }
    ctx.restore();
  }

  function drawPickup(ctx, pk, time) {
    var bob = Math.sin(time * 5 + pk.id) * 3.5;
    ctx.save();
    ctx.translate(pk.x, pk.y + bob);
    if (pk.kind === 'elixir') {
      // 九转还魂丹（红金发光仙丹）
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -5, 4, 10);
      ctx.fillRect(-5, -2, 10, 4);
    } else if (pk.kind === 'magnet_talisman') {
      // 乾坤吸灵符（青金符箓）
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8, -12, 16, 24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('吸', 0, 4);
    } else if (pk.kind === 'thunder_talisman') {
      // 九霄天雷符（紫金清屏符）
      ctx.fillStyle = 'rgba(168, 85, 247, 0.4)';
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#7e22ce';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8, -12, 16, 24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('雷', 0, 4);
    }
    ctx.restore();
  }

  /* ==================== 9. 统一敌人与灵兽绘制入口 ==================== */
  function drawEnemy(ctx, e, time) {
    if (e.kind === 'boss_naiwa_immortal') {
      drawFinalBossNaiwa(ctx, e, time);
      return;
    }
    if (e.kind === 'boss_chaos_naiwa') {
      drawBossChaosNaiwa(ctx, e, time);
      return;
    }

    var r = e.radius || 20;
    var hitFlash = e.hitFlash > 0.05;

    ctx.save();
    ctx.translate(e.x, e.y);

    // 脚下阴影
    ctx.fillStyle = 'rgba(10, 18, 28, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.88, r * 0.84, r * 0.3, 0, 0, TWO_PI);
    ctx.fill();

    if (e.kind === 'boss_lion') {
      drawBossLion(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_cauldron') {
      drawBossCauldron(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_jiangshi') {
      drawBossJiangshi(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_sword_puppet') {
      drawBossSwordPuppet(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_nine_fox') {
      drawBossNineFox(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_pipa_demon') {
      drawBossPipaDemon(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_xuanwu') {
      drawBossXuanwu(ctx, r, time, hitFlash);
    } else if (e.kind === 'boss_vermilion_bird') {
      drawBossVermilionBird(ctx, r, time, hitFlash);
    } else if (e.kind === 'neutral_bell') {
      drawNeutralBell(ctx, r, time, hitFlash, e.provoked);
    } else if (e.kind === 'neutral_ginseng') {
      drawNeutralGinseng(ctx, r, time, hitFlash, e.provoked);
    } else if (e.kind === 'neutral_toad') {
      drawNeutralToad(ctx, r, time, hitFlash, e.provoked);
    } else if (e.kind === 'neutral_yinyang') {
      drawNeutralYinYang(ctx, r, time, hitFlash, e.provoked);
    } else if (e.kind === 'neutral_monkey') {
      drawNeutralMonkey(ctx, r, time, hitFlash, e.provoked);
    } else if (e.kind === 'pill_ember') {
      var g = ctx.createRadialGradient(-3, -4, 2, 0, 0, r);
      g.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
      g.addColorStop(0.55, '#f97316');
      g.addColorStop(1, '#991b1b');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.1, r * 0.16, 0, TWO_PI);
      ctx.arc(r * 0.3, -r * 0.1, r * 0.16, 0, TWO_PI);
      ctx.fill();
    } else if (e.kind === 'sword_wisp') {
      ctx.fillStyle = hitFlash ? '#ffffff' : '#2dd4bf';
      ctx.strokeStyle = '#115e59';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, Math.sin(time * 7 + e.id) * 3, r * 0.9, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -2, r * 0.15, 0, TWO_PI);
      ctx.arc(r * 0.28, -2, r * 0.15, 0, TWO_PI);
      ctx.fill();
    } else if (e.kind === 'thunder_imp') {
      ctx.fillStyle = hitFlash ? '#ffffff' : '#a855f7';
      ctx.strokeStyle = '#3b0764';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.1, r * 0.18, 0, TWO_PI);
      ctx.arc(r * 0.28, -r * 0.1, r * 0.18, 0, TWO_PI);
      ctx.fill();
    } else {
      ctx.fillStyle = hitFlash ? '#ffffff' : '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.72, -r * 0.92, r * 1.44, r * 1.76, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.2, -r * 0.75, r * 0.4, r * 0.25);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-r * 0.26, -r * 0.12, r * 0.14, 0, TWO_PI);
      ctx.arc(r * 0.26, -r * 0.12, r * 0.14, 0, TWO_PI);
      ctx.fill();
    }

    if (e.slowTimer > 0) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  global.Trial2Sprites = {
    drawFlyingSword: drawFlyingSword,
    drawDaoistStickman: drawDaoistStickman,
    drawEnemy: drawEnemy,
    drawChest: drawChest,
    drawPickup: drawPickup
  };
})(window);
