/* ==========================================================================
   《奶蛙的试炼 修仙版》高精度概念图级角色与法宝渲染库 (js/sprites.js)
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

  // 3.1 镇魔金狮护法（已审批重塑版：金刚镇魔金轮 + 双层流云火焰狮鬃 + 青玉护胸甲 + 雕纹铜铃 + 镇魔金珠）
  function drawBossLion(ctx, r, time, hitFlash) {
    var bob = Math.sin(time * 4.8) * r * 0.045;
    ctx.save();
    ctx.translate(0, bob);

    // 1. 背后旋转「金刚镇魔金轮」
    ctx.save();
    ctx.translate(0, -r * 0.18);
    ctx.rotate(time * 0.55);
    var haloG = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.38);
    haloG.addColorStop(0, 'rgba(253, 224, 71, 0.18)');
    haloG.addColorStop(0.75, 'rgba(249, 115, 22, 0.10)');
    haloG.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = haloG;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.38, 0, TWO_PI); ctx.fill();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = Math.max(1.8, r * 0.042);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.06, 0, TWO_PI); ctx.stroke();
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.75)';
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.94, 0, TWO_PI); ctx.stroke();

    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * TWO_PI;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = (i % 2 === 0) ? 'rgba(253, 224, 71, 0.92)' : 'rgba(251, 146, 60, 0.92)';
      ctx.strokeStyle = 'rgba(124, 45, 18, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(r * 0.94, -r * 0.07);
      ctx.lineTo(r * 1.24, 0);
      ctx.lineTo(r * 0.94, r * 0.07);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 2. 背后上翘「赤焰如意卷尾」
    ctx.save();
    ctx.rotate(Math.sin(time * 5.5) * 0.08);
    var tailG = ctx.createLinearGradient(r * 0.65, r * 0.4, r * 1.25, -r * 0.55);
    tailG.addColorStop(0, '#b91c1c');
    tailG.addColorStop(0.6, '#f97316');
    tailG.addColorStop(1, '#fde047');
    ctx.fillStyle = tailG;
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = Math.max(1.6, r * 0.034);
    ctx.beginPath();
    ctx.moveTo(r * 0.62, r * 0.36);
    ctx.bezierCurveTo(r * 1.18, r * 0.24, r * 1.32, -r * 0.24, r * 1.04, -r * 0.56);
    ctx.bezierCurveTo(r * 0.94, -r * 0.32, r * 1.02, -r * 0.02, r * 0.72, r * 0.14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(r * 1.06, -r * 0.56, r * 0.14, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 3. 两侧飘扬红丝带
    [-1, 1].forEach(function (sx) {
      var wave = Math.sin(time * 6.5 + sx) * r * 0.08;
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.44, r * 0.08);
      ctx.quadraticCurveTo(sx * r * 0.98, r * 0.22 + wave, sx * r * 1.14, r * 0.56 - wave);
      ctx.quadraticCurveTo(sx * r * 0.92, r * 0.44 - wave, sx * r * 0.56, r * 0.26);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    });

    // 4. 赤金狮躯 + 青玉鎏金护胸宝甲
    var bodyG = ctx.createRadialGradient(-r * 0.18, r * 0.12, r * 0.12, 0, r * 0.30, r * 0.92);
    if (hitFlash) {
      bodyG.addColorStop(0, '#ffffff');
      bodyG.addColorStop(1, '#fef3c7');
    } else {
      bodyG.addColorStop(0, '#fef08a');
      bodyG.addColorStop(0.42, '#f59e0b');
      bodyG.addColorStop(0.82, '#c2410c');
      bodyG.addColorStop(1, '#7c2d12');
    }
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#451207';
    ctx.lineWidth = Math.max(1.8, r * 0.04);
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, r * 0.06);
    ctx.bezierCurveTo(-r * 0.88, r * 0.42, -r * 0.72, r * 0.86, 0, r * 0.88);
    ctx.bezierCurveTo(r * 0.72, r * 0.86, r * 0.88, r * 0.42, r * 0.66, r * 0.06);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    var armorG = ctx.createLinearGradient(0, r * 0.12, 0, r * 0.72);
    armorG.addColorStop(0, '#0f766e');
    armorG.addColorStop(0.55, '#115e59');
    armorG.addColorStop(1, '#042f2e');
    ctx.fillStyle = armorG;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, r * 0.034);
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.16);
    ctx.lineTo(r * 0.46, r * 0.16);
    ctx.lineTo(r * 0.36, r * 0.64);
    ctx.lineTo(0, r * 0.76);
    ctx.lineTo(-r * 0.36, r * 0.64);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, r * 0.30); ctx.lineTo(r * 0.24, r * 0.30);
    ctx.moveTo(0, r * 0.24); ctx.lineTo(0, r * 0.64);
    ctx.stroke();

    // 5. 双层流云火焰狮鬃
    var outerSpikes = 14;
    ctx.beginPath();
    for (var os = 0; os < outerSpikes; os++) {
      var a0 = (os / outerSpikes) * TWO_PI - Math.PI / 2;
      var am = ((os + 0.5) / outerSpikes) * TWO_PI - Math.PI / 2;
      var a1 = ((os + 1.0) / outerSpikes) * TWO_PI - Math.PI / 2;
      var x0 = Math.cos(a0) * r * 0.62, y0 = -r * 0.26 + Math.sin(a0) * r * 0.54;
      var xm = Math.cos(am) * r * 0.94, ym = -r * 0.26 + Math.sin(am) * r * 0.84;
      var x1 = Math.cos(a1) * r * 0.62, y1 = -r * 0.26 + Math.sin(a1) * r * 0.54;
      if (os === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(xm + Math.cos(am + 0.35) * r * 0.08, ym + Math.sin(am + 0.35) * r * 0.08, xm, ym);
      ctx.quadraticCurveTo(xm + Math.cos(am - 0.35) * r * 0.06, ym + Math.sin(am - 0.35) * r * 0.06, x1, y1);
    }
    ctx.closePath();
    var maneG = ctx.createRadialGradient(0, -r * 0.26, r * 0.35, 0, -r * 0.26, r * 0.96);
    maneG.addColorStop(0, '#f97316');
    maneG.addColorStop(0.65, '#dc2626');
    maneG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = maneG;
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = Math.max(1.8, r * 0.038);
    ctx.lineJoin = 'round';
    ctx.fill(); ctx.stroke();

    var innerSpikes = 12;
    ctx.beginPath();
    for (var is = 0; is < innerSpikes; is++) {
      var ia0 = (is / innerSpikes) * TWO_PI - Math.PI / 2 + 0.12;
      var iam = ((is + 0.5) / innerSpikes) * TWO_PI - Math.PI / 2 + 0.12;
      var ia1 = ((is + 1.0) / innerSpikes) * TWO_PI - Math.PI / 2 + 0.12;
      var ix0 = Math.cos(ia0) * r * 0.54, iy0 = -r * 0.26 + Math.sin(ia0) * r * 0.46;
      var ixm = Math.cos(iam) * r * 0.74, iym = -r * 0.26 + Math.sin(iam) * r * 0.64;
      var ix1 = Math.cos(ia1) * r * 0.54, iy1 = -r * 0.26 + Math.sin(ia1) * r * 0.46;
      if (is === 0) ctx.moveTo(ix0, iy0);
      ctx.quadraticCurveTo(ixm, iym, ix1, iy1);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.fill(); ctx.stroke();

    // 6. 两侧立耳
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#5c190c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.38, -r * 0.64);
      ctx.quadraticCurveTo(sx * r * 0.66, -r * 0.88, sx * r * 0.58, -r * 0.50);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.43, -r * 0.62);
      ctx.quadraticCurveTo(sx * r * 0.58, -r * 0.76, sx * r * 0.53, -r * 0.54);
      ctx.closePath();
      ctx.fill();
    });

    // 7. 雕塑感金狮头颅
    var headG = ctx.createRadialGradient(-r * 0.14, -r * 0.46, r * 0.08, 0, -r * 0.26, r * 0.62);
    headG.addColorStop(0, hitFlash ? '#ffffff' : '#fef9c3');
    headG.addColorStop(0.45, hitFlash ? '#fef3c7' : '#fbbf24');
    headG.addColorStop(0.85, '#d97706');
    headG.addColorStop(1, '#9a3412');
    ctx.fillStyle = headG;
    ctx.strokeStyle = '#451207';
    ctx.lineWidth = Math.max(1.8, r * 0.038);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.bezierCurveTo(r * 0.48, -r * 0.74, r * 0.64, -r * 0.44, r * 0.56, -r * 0.14);
    ctx.bezierCurveTo(r * 0.48, r * 0.14, r * 0.22, r * 0.20, 0, r * 0.20);
    ctx.bezierCurveTo(-r * 0.22, r * 0.20, -r * 0.48, r * 0.14, -r * 0.56, -r * 0.14);
    ctx.bezierCurveTo(-r * 0.64, -r * 0.44, -r * 0.48, -r * 0.74, 0, -r * 0.74);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 额心朱红「王」纹 + 翡翠灵珠
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = Math.max(1.5, r * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, -r * 0.62); ctx.lineTo(r * 0.16, -r * 0.62);
    ctx.moveTo(-r * 0.12, -r * 0.54); ctx.lineTo(r * 0.12, -r * 0.54);
    ctx.moveTo(0, -r * 0.64); ctx.lineTo(0, -r * 0.46);
    ctx.stroke();
    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.075, 0, TWO_PI); ctx.fill(); ctx.stroke();

    // 火焰卷眉 + 琥珀狮目
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#451207';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.10, -r * 0.30);
      ctx.quadraticCurveTo(sx * r * 0.26, -r * 0.46, sx * r * 0.44, -r * 0.34);
      ctx.quadraticCurveTo(sx * r * 0.28, -r * 0.18, sx * r * 0.10, -r * 0.30);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = hitFlash ? '#ef4444' : '#d97706';
      ctx.beginPath(); ctx.arc(sx * r * 0.26, -r * 0.32, r * 0.095, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#1c0a04';
      ctx.beginPath(); ctx.arc(sx * r * 0.26, -r * 0.32, r * 0.052, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx * r * 0.23, -r * 0.35, r * 0.028, 0, TWO_PI); ctx.fill();

      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.07, -r * 0.38);
      ctx.quadraticCurveTo(sx * r * 0.26, -r * 0.56, sx * r * 0.50, -r * 0.46);
      ctx.quadraticCurveTo(sx * r * 0.32, -r * 0.42, sx * r * 0.12, -r * 0.32);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    });

    // 赤铜狮鼻 + 咆哮白玉獠牙
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, -r * 0.22);
    ctx.quadraticCurveTo(0, -r * 0.28, r * 0.16, -r * 0.22);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.10, 0, -r * 0.08);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.10, -r * 0.16, -r * 0.22);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#450a0a';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.02);
    ctx.quadraticCurveTo(0, -r * 0.08, r * 0.28, -r * 0.02);
    ctx.quadraticCurveTo(r * 0.24, r * 0.16, 0, r * 0.14);
    ctx.quadraticCurveTo(-r * 0.24, r * 0.16, -r * 0.28, -r * 0.02);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ffffff';
    [-1, 1].forEach(function (sx) {
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.22, -r * 0.02);
      ctx.lineTo(sx * r * 0.16, r * 0.11);
      ctx.lineTo(sx * r * 0.10, -r * 0.02);
      ctx.closePath();
      ctx.fill();
    });

    // 8. 雕纹大金铜铃
    var bellG = ctx.createRadialGradient(-r * 0.04, r * 0.18, r * 0.02, 0, r * 0.22, r * 0.14);
    bellG.addColorStop(0, '#fef9c3');
    bellG.addColorStop(0.6, '#eab308');
    bellG.addColorStop(1, '#854d0e');
    ctx.fillStyle = bellG;
    ctx.strokeStyle = '#5c190c';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, r * 0.22, r * 0.13, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#451207';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-r * 0.08, r * 0.26); ctx.lineTo(r * 0.08, r * 0.26); ctx.stroke();
    ctx.fillStyle = '#451207';
    ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.028, 0, TWO_PI); ctx.fill();

    // 9. 发光「镇魔八卦金珠」
    var orbY = r * 0.56;
    var orbR = r * 0.24 + Math.sin(time * 7) * r * 0.018;
    var orbHalo = ctx.createRadialGradient(0, orbY, orbR * 0.2, 0, orbY, orbR * 1.9);
    orbHalo.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    orbHalo.addColorStop(0.5, 'rgba(245, 158, 11, 0.35)');
    orbHalo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = orbHalo;
    ctx.beginPath(); ctx.arc(0, orbY, orbR * 1.9, 0, TWO_PI); ctx.fill();

    var orbG = ctx.createRadialGradient(-orbR * 0.3, orbY - orbR * 0.3, orbR * 0.1, 0, orbY, orbR);
    orbG.addColorStop(0, '#ffffff');
    orbG.addColorStop(0.45, '#fde047');
    orbG.addColorStop(1, '#d97706');
    ctx.fillStyle = orbG;
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, orbY, orbR, 0, TWO_PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, orbY, orbR * 0.55, 0, TWO_PI); ctx.stroke();

    // 10. 双侧狮爪 + 青玉鎏金护腕
    [-1, 1].forEach(function (sx) {
      ctx.save();
      ctx.translate(sx * r * 0.48, r * 0.46);
      ctx.rotate(sx * 0.35);
      ctx.fillStyle = '#0f766e';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(-r * 0.12, -r * 0.11, r * 0.24, r * 0.22, 3); ctx.fill(); ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(sx * r * 0.34, r * 0.58);
      ctx.rotate(sx * 0.22);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#451207';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.21, r * 0.15, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      for (var ci = -1; ci <= 1; ci++) {
        ctx.beginPath(); ctx.arc(-sx * r * 0.14, ci * r * 0.065, r * 0.032, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
    });

    ctx.restore();
  }

  // 3.2 炼丹青铜鼎魔（已审批重塑版：三昧真火冲天 + 卷云双耳金环 + 商周云雷鎏金带 + 熔火饕餮魔面）
  function drawBossCauldron(ctx, r, time, hitFlash) {
    var bob = Math.sin(time * 4.2) * r * 0.038;
    ctx.save();
    ctx.translate(0, bob);

    // 1. 炉顶热浪光晕 + 三昧丹火
    var heat = ctx.createRadialGradient(0, -r * 0.78, r * 0.15, 0, -r * 0.85, r * 1.15);
    heat.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    heat.addColorStop(0.55, 'rgba(249, 115, 22, 0.22)');
    heat.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = heat;
    ctx.beginPath(); ctx.arc(0, -r * 0.82, r * 1.15, 0, TWO_PI); ctx.fill();

    var f1 = Math.sin(time * 10) * r * 0.08;
    var f2 = Math.cos(time * 8.5) * r * 0.07;
    var fg = ctx.createLinearGradient(0, -r * 1.52, 0, -r * 0.42);
    fg.addColorStop(0, '#fef08a');
    fg.addColorStop(0.45, '#f97316');
    fg.addColorStop(1, '#b91c1c');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.44);
    ctx.quadraticCurveTo(-r * 0.72 + f2, -r * 0.98, -r * 0.42 + f1, -r * 1.18);
    ctx.quadraticCurveTo(-r * 0.26, -r * 0.88, f1, -r * 1.54);
    ctx.quadraticCurveTo(r * 0.26, -r * 0.90, r * 0.44 - f2, -r * 1.18);
    ctx.quadraticCurveTo(r * 0.72 - f1, -r * 0.96, r * 0.56, -r * 0.44);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(254, 249, 195, 0.95)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.46);
    ctx.quadraticCurveTo(-r * 0.16, -r * 0.92, f1 * 0.4, -r * 1.24);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.90, r * 0.28, -r * 0.46);
    ctx.closePath(); ctx.fill();

    // 3 颗环绕金丹火星
    for (var k = 0; k < 3; k++) {
      var ka = time * 2.8 + k * (TWO_PI / 3);
      var kx = Math.cos(ka) * r * 0.78;
      var ky = -r * 0.96 + Math.sin(ka * 1.5) * r * 0.16;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.92)';
      ctx.beginPath(); ctx.arc(kx, ky, r * 0.065, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath(); ctx.arc(kx - r * 0.018, ky - r * 0.018, r * 0.024, 0, TWO_PI); ctx.fill();
    }

    // 2. 两侧卷云青铜双耳 + 鎏金耳环
    [-1, 1].forEach(function (sx) {
      var earG = ctx.createLinearGradient(sx * r * 0.6, -r * 0.5, sx * r * 1.15, r * 0.2);
      earG.addColorStop(0, '#d4b46a');
      earG.addColorStop(0.5, '#5f7161');
      earG.addColorStop(1, '#2b332a');
      ctx.fillStyle = earG;
      ctx.strokeStyle = '#1e241d';
      ctx.lineWidth = Math.max(1.6, r * 0.036);
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.64, -r * 0.40);
      ctx.bezierCurveTo(sx * r * 1.18, -r * 0.62, sx * r * 1.22, r * 0.16, sx * r * 0.76, r * 0.18);
      ctx.lineTo(sx * r * 0.70, r * 0.02);
      ctx.bezierCurveTo(sx * r * 1.00, 0, sx * r * 0.98, -r * 0.36, sx * r * 0.62, -r * 0.22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.8, r * 0.04);
      ctx.beginPath(); ctx.arc(sx * r * 0.96, r * 0.24, r * 0.11, 0, TWO_PI); ctx.stroke();
    });

    // 3. 三足鎏金青铜鼎足
    [[-0.50, 0.56, 0.16], [0, 0.62, 0], [0.50, 0.56, -0.16]].forEach(function (cfg) {
      ctx.save();
      ctx.translate(cfg[0] * r, cfg[1] * r);
      ctx.rotate(cfg[2]);
      var legG = ctx.createLinearGradient(-r * 0.16, 0, r * 0.16, 0);
      legG.addColorStop(0, '#3f4a3c');
      legG.addColorStop(0.45, '#8c9e82');
      legG.addColorStop(1, '#272e25');
      ctx.fillStyle = legG;
      ctx.strokeStyle = '#1c211b';
      ctx.lineWidth = Math.max(1.5, r * 0.034);
      ctx.beginPath();
      ctx.moveTo(-r * 0.17, -r * 0.06); ctx.lineTo(r * 0.17, -r * 0.06);
      ctx.lineTo(r * 0.13, r * 0.34); ctx.lineTo(-r * 0.13, r * 0.34);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eab308';
      ctx.beginPath(); ctx.roundRect(-r * 0.16, r * 0.04, r * 0.32, r * 0.08, 2); ctx.fill();
      ctx.restore();
    });

    // 4. 古铜绿拟3D 鼎身
    var potG = ctx.createRadialGradient(-r * 0.26, -r * 0.08, r * 0.12, 0, r * 0.14, r * 0.98);
    if (hitFlash) {
      potG.addColorStop(0, '#ffffff');
      potG.addColorStop(1, '#fef3c7');
    } else {
      potG.addColorStop(0, '#d4c089');
      potG.addColorStop(0.35, '#6c8573');
      potG.addColorStop(0.75, '#3b4d42');
      potG.addColorStop(1, '#1d2621');
    }
    ctx.fillStyle = potG;
    ctx.strokeStyle = '#171d18';
    ctx.lineWidth = Math.max(1.8, r * 0.04);
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.38);
    ctx.bezierCurveTo(-r * 0.96, r * 0.04, -r * 0.84, r * 0.68, 0, r * 0.72);
    ctx.bezierCurveTo(r * 0.84, r * 0.68, r * 0.96, r * 0.04, r * 0.72, -r * 0.38);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // 5. 商周鎏金云雷纹腰带
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.beginPath(); ctx.moveTo(-r * 0.76, -r * 0.16); ctx.quadraticCurveTo(0, -r * 0.04, r * 0.76, -r * 0.16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.80, -r * 0.04); ctx.quadraticCurveTo(0, r * 0.08, r * 0.80, -r * 0.04); ctx.stroke();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.82)';
    for (var b = -3; b <= 3; b++) {
      ctx.beginPath();
      ctx.roundRect(b * r * 0.20 - r * 0.045, -r * 0.10 + (1 - Math.abs(b) / 4) * r * 0.04, r * 0.09, r * 0.055, 1.5);
      ctx.fill();
    }

    // 6. 熔岩裂纹
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, r * 0.42); ctx.lineTo(-r * 0.36, r * 0.48); ctx.lineTo(-r * 0.26, r * 0.62);
    ctx.moveTo(r * 0.58, r * 0.36); ctx.lineTo(r * 0.38, r * 0.46); ctx.lineTo(r * 0.28, r * 0.60);
    ctx.stroke();

    // 7. 鎏金青铜鼎口沿 + 内部火池
    var rimG = ctx.createLinearGradient(-r * 0.76, -r * 0.42, r * 0.76, -r * 0.42);
    rimG.addColorStop(0, '#5c4f2c');
    rimG.addColorStop(0.35, '#e5c87b');
    rimG.addColorStop(0.65, '#a68b44');
    rimG.addColorStop(1, '#473c20');
    ctx.fillStyle = rimG;
    ctx.strokeStyle = '#1c180e';
    ctx.lineWidth = Math.max(1.6, r * 0.036);
    ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.76, r * 0.20, 0, 0, TWO_PI); ctx.fill(); ctx.stroke();
    var poolG = ctx.createRadialGradient(0, -r * 0.42, r * 0.06, 0, -r * 0.42, r * 0.60);
    poolG.addColorStop(0, '#fef9c3');
    poolG.addColorStop(0.55, '#f97316');
    poolG.addColorStop(1, '#991b1b');
    ctx.fillStyle = poolG;
    ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.60, r * 0.13, 0, 0, TWO_PI); ctx.fill();

    // 8. 鼎腹浮雕饕餮怒火魔面
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#d4b46a';
      ctx.strokeStyle = '#1e241d';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.10, r * 0.16); ctx.lineTo(sx * r * 0.48, r * 0.02);
      ctx.lineTo(sx * r * 0.54, r * 0.12); ctx.lineTo(sx * r * 0.16, r * 0.24);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.14, r * 0.24); ctx.lineTo(sx * r * 0.46, r * 0.14); ctx.lineTo(sx * r * 0.40, r * 0.32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(sx * r * 0.32, r * 0.22, r * 0.075, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx * r * 0.30, r * 0.20, r * 0.03, 0, TWO_PI); ctx.fill();
    });

    var mouthG = ctx.createRadialGradient(0, r * 0.50, r * 0.04, 0, r * 0.50, r * 0.34);
    mouthG.addColorStop(0, '#fef9c3');
    mouthG.addColorStop(0.6, '#f97316');
    mouthG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = mouthG;
    ctx.strokeStyle = '#1c180e';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.42);
    ctx.quadraticCurveTo(0, r * 0.34, r * 0.34, r * 0.42);
    ctx.quadraticCurveTo(r * 0.26, r * 0.62, 0, r * 0.60);
    ctx.quadraticCurveTo(-r * 0.26, r * 0.62, -r * 0.34, r * 0.42);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#d4b46a';
    [-0.20, 0, 0.20].forEach(function (tx) {
      ctx.beginPath();
      ctx.moveTo((tx - 0.06) * r, r * 0.40); ctx.lineTo(tx * r, r * 0.50); ctx.lineTo((tx + 0.06) * r, r * 0.40);
      ctx.closePath(); ctx.fill();
    });

    ctx.restore();
  }

  // 3.3 镇尸符箓道长（全新重塑：八方旋转镇魂符环 + 玄青八卦道袍 + 红缨官道帽 + 半揭朱砂大符）
  function drawBossJiangshi(ctx, r, time, hitFlash) {
    var hop = Math.abs(Math.sin(time * 4.6)) * -r * 0.08;
    ctx.save();
    ctx.translate(0, hop);

    // 1. 脚底幽绿阴气雾阵
    var mist = ctx.createRadialGradient(0, r * 0.72, r * 0.1, 0, r * 0.72, r * 1.15);
    mist.addColorStop(0, 'rgba(16, 185, 129, 0.36)');
    mist.addColorStop(0.6, 'rgba(4, 120, 87, 0.16)');
    mist.addColorStop(1, 'rgba(4, 120, 87, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 1.05, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();

    // 2. 背后旋转「八方镇魂符环」（6 张悬浮朱砂黄符 + 金光阵环）
    ctx.save();
    ctx.translate(0, -r * 0.08);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.38)';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.16, 0, TWO_PI);
    ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var a = time * 0.8 + (i / 6) * TWO_PI;
      var tx = Math.cos(a) * r * 1.16;
      var ty = Math.sin(a) * r * 1.02;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.roundRect(-r * 0.12, -r * 0.22, r * 0.24, r * 0.44, 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(1.0, r * 0.02);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.0, r * 0.022);
      ctx.beginPath();
      ctx.moveTo(-r * 0.06, -r * 0.10);
      ctx.lineTo(r * 0.06, -r * 0.10);
      ctx.moveTo(0, -r * 0.13);
      ctx.lineTo(0, r * 0.14);
      ctx.moveTo(-r * 0.06, r * 0.04);
      ctx.lineTo(r * 0.06, r * 0.08);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3. 玄青鎏金古宗道袍
    var robeG = ctx.createLinearGradient(0, -r * 0.15, 0, r * 0.96);
    robeG.addColorStop(0, hitFlash ? '#ffffff' : '#1e3a5f');
    robeG.addColorStop(0.45, hitFlash ? '#cbd5e1' : '#112238');
    robeG.addColorStop(1, '#070f1a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.10);
    ctx.lineTo(-r * 0.56, r * 0.88);
    ctx.quadraticCurveTo(0, r * 0.98, r * 0.56, r * 0.88);
    ctx.lineTo(r * 0.36, -r * 0.10);
    ctx.closePath();
    ctx.fillStyle = robeG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.6, r * 0.034);
    ctx.stroke();

    // 猩红鎏金护肩披领（古宗长老云肩）
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.08);
    ctx.quadraticCurveTo(0, r * 0.08, r * 0.44, -r * 0.08);
    ctx.lineTo(r * 0.52, r * 0.16);
    ctx.quadraticCurveTo(0, r * 0.32, -r * 0.52, r * 0.16);
    ctx.closePath();
    ctx.fillStyle = '#991b1b';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.stroke();

    // 胸前鎏金八卦补子
    ctx.beginPath();
    ctx.roundRect(-r * 0.24, r * 0.18, r * 0.48, r * 0.44, r * 0.05);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.3, r * 0.028);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.40, r * 0.14, 0, TWO_PI);
    ctx.fillStyle = '#14b8a6';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = Math.max(1.0, r * 0.02);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.40, r * 0.14, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, r * 0.34, r * 0.035, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#14b8a6';
    ctx.beginPath();
    ctx.arc(0, r * 0.46, r * 0.035, 0, TWO_PI);
    ctx.fill();

    // 4. 两侧前伸僵直宽袖 + 青灰利爪
    for (var si = 0; si < 2; si++) {
      var sx = si === 0 ? -1 : 1;
      var sway = Math.sin(time * 5.0 + sx) * r * 0.05;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.38, r * 0.02);
      ctx.lineTo(sx * r * 0.88, r * 0.10 + sway);
      ctx.lineTo(sx * r * 0.84, r * 0.42 + sway);
      ctx.lineTo(sx * r * 0.44, r * 0.32);
      ctx.closePath();
      ctx.fillStyle = '#162c47';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.3, r * 0.026);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(sx * r * 0.90, r * 0.24 + sway, r * 0.12, r * 0.10, 0, 0, TWO_PI);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      for (var ci = -1; ci <= 1; ci++) {
        ctx.beginPath();
        ctx.moveTo(sx * r * 0.96, r * (0.20 + ci * 0.055) + sway);
        ctx.lineTo(sx * r * 1.14, r * (0.22 + ci * 0.065) + sway);
        ctx.lineTo(sx * r * 0.96, r * (0.26 + ci * 0.055) + sway);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 5. 古尸青灰面庞 + 绿焰幽目 + 白玉獠牙 + 须髯
    var headG = ctx.createRadialGradient(-r * 0.10, -r * 0.50, r * 0.06, 0, -r * 0.42, r * 0.46);
    headG.addColorStop(0, hitFlash ? '#ffffff' : '#cbd5e1');
    headG.addColorStop(0.55, hitFlash ? '#e2e8f0' : '#8ba39e');
    headG.addColorStop(1, '#475c59');
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.40, -r * 0.18, -r * 0.20, -r * 0.04, 0, -r * 0.04);
    ctx.bezierCurveTo(r * 0.20, -r * 0.04, r * 0.40, -r * 0.18, r * 0.38, -r * 0.56);
    ctx.bezierCurveTo(r * 0.34, -r * 0.80, -r * 0.34, -r * 0.80, -r * 0.38, -r * 0.56);
    ctx.closePath();
    ctx.fillStyle = headG;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.6, r * 0.034);
    ctx.stroke();

    // 道长山羊灰白长须
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-r * 0.14, -r * 0.06);
    ctx.quadraticCurveTo(0, r * 0.26, r * 0.14, -r * 0.06);
    ctx.closePath();
    ctx.fill();

    // 幽绿发光双目 + 浓墨倒竖道眉
    ctx.lineCap = 'round';
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(esx * r * 0.18, -r * 0.40, r * 0.10, r * 0.085, 0, 0, TWO_PI);
      ctx.fillStyle = '#052e16';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(esx * r * 0.18, -r * 0.40, r * 0.055, 0, TWO_PI);
      ctx.fillStyle = '#34d399';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(esx * r * 0.16, -r * 0.42, r * 0.022, 0, TWO_PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(2.0, r * 0.042);
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.06, -r * 0.48);
      ctx.lineTo(esx * r * 0.30, -r * 0.56);
      ctx.stroke();
    }

    // 紫黑鬼口 + 两颗尖锐白獠牙
    ctx.beginPath();
    ctx.roundRect(-r * 0.18, -r * 0.22, r * 0.36, r * 0.11, r * 0.04);
    ctx.fillStyle = '#1e1b4b';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (var fi = 0; fi < 2; fi++) {
      var fsx = fi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(fsx * r * 0.13, -r * 0.22);
      ctx.lineTo(fsx * r * 0.09, -r * 0.10);
      ctx.lineTo(fsx * r * 0.05, -r * 0.22);
      ctx.closePath();
      ctx.fill();
    }

    // 6. 古宗高顶「青铜鎏金红缨官道帽」
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.72, r * 0.58, r * 0.14, 0, 0, TWO_PI);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, r * 0.032);
    ctx.stroke();

    var hatG = ctx.createLinearGradient(0, -r * 1.06, 0, -r * 0.72);
    hatG.addColorStop(0, '#1e293b');
    hatG.addColorStop(1, '#090d16');
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.72);
    ctx.lineTo(-r * 0.28, -r * 1.06);
    ctx.lineTo(r * 0.28, -r * 1.06);
    ctx.lineTo(r * 0.38, -r * 0.72);
    ctx.closePath();
    ctx.fillStyle = hatG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -r * 1.12, r * 0.10, 0, TWO_PI);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    ctx.stroke();

    // 7. 帽檐斜垂「半揭朱砂镇魂大符」（偏右微飘，不遮双目）
    ctx.save();
    ctx.translate(r * 0.20, -r * 0.70);
    ctx.rotate(-0.18 + Math.sin(time * 7.5) * 0.08);
    ctx.beginPath();
    ctx.roundRect(-r * 0.14, 0, r * 0.28, r * 0.54, 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.beginPath();
    ctx.moveTo(-r * 0.07, r * 0.10);
    ctx.lineTo(r * 0.07, r * 0.10);
    ctx.moveTo(0, r * 0.06);
    ctx.lineTo(0, r * 0.44);
    ctx.moveTo(-r * 0.08, r * 0.26);
    ctx.lineTo(r * 0.08, r * 0.32);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // 3.4 寒霜剑傀长老（全新重塑：六芒寒冰剑轮 + 悬空分节玄铁战甲 + 玄冰剑核 + 冰晶剑冠面甲）
  function drawBossSwordPuppet(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 3.2) * r * 0.06;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 脚底寒霜六芒冰阵
    var frostG = ctx.createRadialGradient(0, r * 0.88, r * 0.08, 0, r * 0.88, r * 1.05);
    frostG.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    frostG.addColorStop(0.6, 'rgba(2, 132, 199, 0.14)');
    frostG.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = frostG;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.88, r * 0.96, r * 0.30, 0, 0, TWO_PI);
    ctx.fill();

    // 2. 背后旋转「六芒寒冰剑轮」
    ctx.save();
    ctx.translate(0, -r * 0.10);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.08, 0, TWO_PI);
    ctx.stroke();

    ctx.setLineDash([r * 0.10, r * 0.08]);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
    ctx.lineWidth = Math.max(1.0, r * 0.02);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.90, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    for (var i = 0; i < 6; i++) {
      var sa = time * 0.65 + (i / 6) * TWO_PI;
      ctx.save();
      ctx.rotate(sa);
      var sg = ctx.createLinearGradient(-r * 0.08, 0, r * 0.08, 0);
      sg.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
      sg.addColorStop(0.5, 'rgba(56, 189, 248, 0.95)');
      sg.addColorStop(1, 'rgba(3, 105, 161, 0.95)');
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.38);
      ctx.lineTo(r * 0.085, -r * 1.02);
      ctx.lineTo(0, -r * 0.84);
      ctx.lineTo(-r * 0.085, -r * 1.02);
      ctx.closePath();
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3. 残破寒霜宗门大氅
    var capeWave = Math.sin(time * 4.5) * r * 0.06;
    var capeG = ctx.createLinearGradient(0, -r * 0.10, 0, r * 0.96);
    capeG.addColorStop(0, hitFlash ? '#ffffff' : '#1e3a5f');
    capeG.addColorStop(0.6, '#0f172a');
    capeG.addColorStop(1, 'rgba(2, 132, 199, 0.65)');
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.10);
    ctx.lineTo(-r * 0.66 + capeWave, r * 0.84);
    ctx.lineTo(-r * 0.26, r * 0.72);
    ctx.lineTo(capeWave * 0.5, r * 0.96);
    ctx.lineTo(r * 0.26, r * 0.72);
    ctx.lineTo(r * 0.66 + capeWave, r * 0.84);
    ctx.lineTo(r * 0.44, -r * 0.10);
    ctx.closePath();
    ctx.fillStyle = capeG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.stroke();

    // 4. 悬空分节「玄铁冰霜战甲」
    var coreBg = ctx.createRadialGradient(0, r * 0.24, r * 0.04, 0, r * 0.24, r * 0.44);
    coreBg.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
    coreBg.addColorStop(0.5, 'rgba(56, 189, 248, 0.65)');
    coreBg.addColorStop(1, 'rgba(3, 105, 161, 0)');
    ctx.fillStyle = coreBg;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.26, r * 0.34, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();

    var skirtX = [-0.28, 0, 0.28];
    for (var qi = 0; qi < 3; qi++) {
      var qx = skirtX[qi];
      var qOff = Math.sin(time * 4.0 + qi) * r * 0.025;
      ctx.beginPath();
      ctx.moveTo(qx * r - r * 0.11, r * 0.38 + qOff);
      ctx.lineTo(qx * r + r * 0.11, r * 0.38 + qOff);
      ctx.lineTo(qx * r + r * 0.14, r * 0.74 + qOff);
      ctx.lineTo(qx * r, r * 0.84 + qOff);
      ctx.lineTo(qx * r - r * 0.14, r * 0.74 + qOff);
      ctx.closePath();
      ctx.fillStyle = hitFlash ? '#ffffff' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(1.3, r * 0.026);
      ctx.stroke();
    }

    var armorG = ctx.createLinearGradient(-r * 0.42, -r * 0.18, r * 0.42, r * 0.36);
    armorG.addColorStop(0, hitFlash ? '#ffffff' : '#94a3b8');
    armorG.addColorStop(0.45, hitFlash ? '#e0f2fe' : '#334155');
    armorG.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.16);
    ctx.lineTo(r * 0.48, -r * 0.16);
    ctx.lineTo(r * 0.34, r * 0.32);
    ctx.lineTo(0, r * 0.40);
    ctx.lineTo(-r * 0.34, r * 0.32);
    ctx.closePath();
    ctx.fillStyle = armorG;
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = Math.max(1.6, r * 0.032);
    ctx.stroke();

    // 胸口发光菱形「玄冰剑核」
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.04);
    ctx.lineTo(r * 0.15, r * 0.12);
    ctx.lineTo(0, r * 0.28);
    ctx.lineTo(-r * 0.15, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, r * 0.02);
    ctx.lineTo(r * 0.07, r * 0.12);
    ctx.lineTo(0, r * 0.22);
    ctx.lineTo(-r * 0.07, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 5. 两侧锯齿冰晶肩甲 + 悬空玄铁剑爪臂甲
    for (var si = 0; si < 2; si++) {
      var sx = si === 0 ? -1 : 1;
      var armB = Math.sin(time * 3.8 + sx) * r * 0.04;
      var pg = ctx.createLinearGradient(sx * r * 0.36, -r * 0.36, sx * r * 0.88, r * 0.10);
      pg.addColorStop(0, hitFlash ? '#ffffff' : '#e0f2fe');
      pg.addColorStop(0.5, '#38bdf8');
      pg.addColorStop(1, '#1e3a5f');
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.36, -r * 0.20);
      ctx.lineTo(sx * r * 0.84, -r * 0.40);
      ctx.lineTo(sx * r * 0.72, -r * 0.12);
      ctx.lineTo(sx * r * 0.92, -r * 0.02);
      ctx.lineTo(sx * r * 0.62, r * 0.12);
      ctx.lineTo(sx * r * 0.40, r * 0.04);
      ctx.closePath();
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.5, r * 0.03);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(sx * r * 0.56, r * 0.24 + armB);
      ctx.lineTo(sx * r * 0.76, r * 0.20 + armB);
      ctx.lineTo(sx * r * 0.80, r * 0.50 + armB);
      ctx.lineTo(sx * r * 0.64, r * 0.60 + armB);
      ctx.lineTo(sx * r * 0.52, r * 0.44 + armB);
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = Math.max(1.3, r * 0.026);
      ctx.stroke();

      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(sx * r * 0.66, r * 0.38 + armB, r * 0.055, 0, TWO_PI);
      ctx.fill();
    }

    // 6. 悬空冷冽「玄铁冰晶剑冠头盔」+ 寒冰灵眸
    var helmG = ctx.createLinearGradient(0, -r * 0.86, 0, -r * 0.22);
    helmG.addColorStop(0, hitFlash ? '#ffffff' : '#cbd5e1');
    helmG.addColorStop(0.5, '#475569');
    helmG.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.30, -r * 0.62);
    ctx.bezierCurveTo(-r * 0.30, -r * 0.84, r * 0.30, -r * 0.84, r * 0.30, -r * 0.62);
    ctx.lineTo(r * 0.26, -r * 0.32);
    ctx.lineTo(0, -r * 0.20);
    ctx.lineTo(-r * 0.26, -r * 0.32);
    ctx.closePath();
    ctx.fillStyle = helmG;
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.stroke();

    // 幽暗面甲缝隙
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.54);
    ctx.lineTo(r * 0.22, -r * 0.54);
    ctx.lineTo(r * 0.16, -r * 0.36);
    ctx.lineTo(0, -r * 0.30);
    ctx.lineTo(-r * 0.16, -r * 0.36);
    ctx.closePath();
    ctx.fillStyle = '#020617';
    ctx.fill();

    // 两道凌厉发光寒冰灵眸
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.04, -r * 0.43);
      ctx.lineTo(esx * r * 0.18, -r * 0.49);
      ctx.lineTo(esx * r * 0.15, -r * 0.40);
      ctx.closePath();
      ctx.fillStyle = '#67e8f9';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.11, -r * 0.44, r * 0.022, 0, TWO_PI);
      ctx.fill();
    }

    // 长老高耸「玄霜冰晶剑冠」
    var crownG = ctx.createLinearGradient(0, -r * 1.16, 0, -r * 0.68);
    crownG.addColorStop(0, '#ffffff');
    crownG.addColorStop(0.45, '#7dd3fc');
    crownG.addColorStop(1, '#1e3a5f');
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.68);
    ctx.lineTo(-r * 0.42, -r * 0.98);
    ctx.lineTo(-r * 0.18, -r * 0.80);
    ctx.lineTo(0, -r * 1.16);
    ctx.lineTo(r * 0.18, -r * 0.80);
    ctx.lineTo(r * 0.42, -r * 0.98);
    ctx.lineTo(r * 0.34, -r * 0.68);
    ctx.closePath();
    ctx.fillStyle = crownG;
    ctx.fill();
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.stroke();

    // 冠心玄冰晶石
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.86);
    ctx.lineTo(r * 0.06, -r * 0.76);
    ctx.lineTo(0, -r * 0.66);
    ctx.lineTo(-r * 0.06, -r * 0.76);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();

    // 霜白灵气长须
    ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.10, -r * 0.24);
    ctx.quadraticCurveTo(0, r * 0.04, r * 0.10, -r * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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

  // 终极双形态 Boss 专属辅助：放射仙剑（一阶段青白剑 / 二阶段紫金天雷帝剑）
  function drawNaiwaHaloSword(ctx, x, y, angle, scale, isPhase2, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = isPhase2
      ? (accent ? 'rgba(192, 132, 252, 0.28)' : 'rgba(253, 224, 71, 0.28)')
      : (accent ? 'rgba(94, 234, 212, 0.24)' : 'rgba(254, 240, 138, 0.24)');
    ctx.beginPath();
    if (isPhase2) {
      ctx.moveTo(0, -39); ctx.lineTo(8.8, -9); ctx.lineTo(5.8, 11); ctx.lineTo(-5.8, 11); ctx.lineTo(-8.8, -9);
    } else {
      ctx.moveTo(0, -34); ctx.lineTo(7.5, -8); ctx.lineTo(5.0, 10); ctx.lineTo(-5.0, 10); ctx.lineTo(-7.5, -8);
    }
    ctx.closePath();
    ctx.fill();

    var bg = ctx.createLinearGradient(-5, 0, 5, 0);
    if (isPhase2) {
      bg.addColorStop(0, '#fefce8');
      bg.addColorStop(0.45, '#facc15');
      bg.addColorStop(1, '#b45309');
    } else if (accent) {
      bg.addColorStop(0, '#f0fdfa');
      bg.addColorStop(0.48, '#99f6e4');
      bg.addColorStop(1, '#0d9488');
    } else {
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.48, '#e2e8f0');
      bg.addColorStop(1, '#94a3b8');
    }
    ctx.fillStyle = bg;
    ctx.strokeStyle = isPhase2 ? 'rgba(88, 28, 135, 0.9)' : 'rgba(51, 65, 85, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    if (isPhase2) {
      ctx.moveTo(0, -35); ctx.lineTo(4.8, -7); ctx.lineTo(3.4, 9.5); ctx.lineTo(-3.4, 9.5); ctx.lineTo(-4.8, -7);
    } else {
      ctx.moveTo(0, -30); ctx.lineTo(4.2, -6); ctx.lineTo(3.0, 9); ctx.lineTo(-3.0, 9); ctx.lineTo(-4.2, -6);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = (isPhase2 && accent) ? 'rgba(245, 208, 254, 0.92)' : 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(0, isPhase2 ? -30 : -26);
    ctx.lineTo(0, 8);
    ctx.stroke();

    ctx.fillStyle = isPhase2 ? '#a855f7' : '#facc15';
    ctx.strokeStyle = isPhase2 ? '#fde047' : '#78350f';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(isPhase2 ? -10.5 : -8.5, 7.8);
    ctx.quadraticCurveTo(-4.2, 12.6, 0, 10.0);
    ctx.quadraticCurveTo(4.2, 12.6, isPhase2 ? 10.5 : 8.5, 7.8);
    ctx.lineTo(isPhase2 ? 8.2 : 6.8, 13.0);
    ctx.lineTo(isPhase2 ? -8.2 : -6.8, 13.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isPhase2 ? '#3b0764' : '#92400e';
    ctx.fillRect(-2.0, 12.6, 4.0, 7.8);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 21.4, 2.5, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawNaiwaMiniBolt(ctx, x1, y1, x2, y2, segs, amp, colOuter, colCore, wOut, wCore, seed) {
    var ang = Math.atan2(y2 - y1, x2 - x1);
    var nx = -Math.sin(ang);
    var ny = Math.cos(ang);
    var pts = [{ x: x1, y: y1 }];
    for (var i = 1; i < segs; i++) {
      var tt = i / segs;
      var j = Math.sin(i * 3.1 + seed) * amp * (i % 2 === 0 ? 1 : -1);
      pts.push({ x: x1 + (x2 - x1) * tt + nx * j, y: y1 + (y2 - y1) * tt + ny * j });
    }
    pts.push({ x: x2, y: y2 });
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colOuter;
    ctx.lineWidth = wOut;
    ctx.beginPath();
    for (var k = 0; k < pts.length; k++) {
      if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
      else ctx.lineTo(pts[k].x, pts[k].y);
    }
    ctx.stroke();
    ctx.strokeStyle = colCore;
    ctx.lineWidth = wCore;
    ctx.beginPath();
    for (var k2 = 0; k2 < pts.length; k2++) {
      if (k2 === 0) ctx.moveTo(pts[k2].x, pts[k2].y);
      else ctx.lineTo(pts[k2].x, pts[k2].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 终极双形态 Boss：第一形态「青莲奶蛙剑尊」/ 2.6s 四幕渡劫变身 / 第二形态「九霄雷劫金身奶帝」（1:1 审批精雕版）
  function drawFinalBossNaiwa(ctx, b, time) {
    var r = b.radius || 62;
    var s = r / 62;
    var hitFlash = b.hitFlash > 0.05;
    var isTrans = !!b.transforming;
    var tp = isTrans ? (1 - Math.max(0, (b.transformTimer || 0) / (b.transformMax || 2.6))) : 0;
    var isPhase2 = (b.phase === 2) || (isTrans && tp >= 0.56);

    // 变身升空缓动 + 正常悬浮呼吸
    var liftY = 0;
    if (isTrans) {
      if (tp < 0.25) liftY = -26 * s * (tp / 0.25);
      else if (tp < 0.79) liftY = -26 * s + Math.sin(time * 28) * (tp < 0.56 ? 2.5 : 1.2) * s;
      else liftY = -26 * s * (1 - (tp - 0.79) / 0.21);
    }
    var bob = isTrans ? liftY : (Math.sin(time * (isPhase2 ? 3.1 : 2.4)) * (isPhase2 ? 3.2 : 2.8) * s);

    ctx.save();
    ctx.translate(b.x, b.y);

    // 0. 脚下地影法阵（一阶段青莲灵雾 / 变身期紫金雷阵 / 二阶段紫金天劫雷阵）
    var groundR = (isPhase2 || isTrans) ? 1.34 : 1.28;
    var sg = ctx.createRadialGradient(0, r * 0.98, r * 0.12, 0, r * 0.98, r * groundR);
    if (isPhase2 || isTrans) {
      sg.addColorStop(0, 'rgba(250, 204, 21, 0.36)');
      sg.addColorStop(0.55, 'rgba(168, 85, 247, 0.22)');
      sg.addColorStop(1, 'rgba(59, 7, 100, 0)');
    } else {
      sg.addColorStop(0, 'rgba(45, 212, 191, 0.34)');
      sg.addColorStop(0.62, 'rgba(15, 118, 110, 0.14)');
      sg.addColorStop(1, 'rgba(4, 47, 46, 0)');
    }
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.98, r * groundR, r * 0.35, 0, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = (isPhase2 || isTrans) ? 'rgba(192, 132, 252, 0.68)' : 'rgba(94, 234, 212, 0.44)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.98, r * ((isPhase2 || isTrans) ? 1.08 : 1.0), r * 0.25, 0, 0, TWO_PI);
    ctx.stroke();
    if (isPhase2 || isTrans) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.68)';
      ctx.lineWidth = 1.2 * s;
      ctx.setLineDash([7 * s, 5 * s]);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.98, r * 0.82, r * 0.19, 0, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(0, bob);

    // ==================== 变身前两幕：合拢莲茧 + 天劫雷柱 ====================
    if (isTrans && tp < 0.56) {
      var act2 = tp >= 0.25;
      var cocoonProg = act2 ? ((tp - 0.25) / 0.31) : (tp / 0.25);
      // 九剑倒转内吸
      var swordPull = act2 ? (32 * s) : ((56 - 24 * cocoonProg) * s);
      for (var cs = 0; cs < 9; cs++) {
        var csa = -2.18 + (cs / 8) * 4.36 - time * (act2 ? 4.2 : 2.6);
        drawNaiwaHaloSword(ctx, Math.sin(csa) * swordPull, -12 * s - Math.cos(csa) * swordPull, csa + Math.PI, 0.64 * s, act2, cs % 2 === 1);
      }
      // 光茧柔光底晕
      var cg = ctx.createRadialGradient(0, 0, 8 * s, 0, 0, 58 * s);
      if (act2) {
        cg.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
        cg.addColorStop(0.45, 'rgba(250, 204, 21, 0.58)');
        cg.addColorStop(1, 'rgba(168, 85, 247, 0)');
      } else {
        cg.addColorStop(0, 'rgba(204, 251, 241, 0.55)');
        cg.addColorStop(1, 'rgba(13, 148, 136, 0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 58 * s, 0, TWO_PI);
      ctx.fill();
      // 合拢莲苞光茧（从青玉蜕变为炽金裂茧）
      var cocoonAngles = [-0.44, -0.16, 0.16, 0.44];
      for (var cp = 0; cp < cocoonAngles.length; cp++) {
        ctx.save();
        ctx.translate(0, 26 * s);
        ctx.rotate(cocoonAngles[cp] * (1.2 - cocoonProg * 0.25));
        ctx.fillStyle = act2 ? 'rgba(245, 158, 11, 0.80)' : 'rgba(45, 212, 191, 0.68)';
        ctx.strokeStyle = act2 ? '#fef9c3' : '#fde047';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(0, -56 * s);
        ctx.bezierCurveTo(16 * s, -34 * s, 16 * s, -8 * s, 0, 10 * s);
        ctx.bezierCurveTo(-16 * s, -8 * s, -16 * s, -34 * s, 0, -56 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // 第二幕：顶部紫黑劫云涡旋 + 三道紫金神雷柱贯顶
      if (act2) {
        var cloudG = ctx.createRadialGradient(0, -96 * s, 10 * s, 0, -96 * s, 96 * s);
        cloudG.addColorStop(0, 'rgba(88, 28, 135, 0.82)');
        cloudG.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = cloudG;
        ctx.beginPath();
        ctx.ellipse(0, -96 * s, 105 * s, 32 * s, 0, 0, TWO_PI);
        ctx.fill();
        drawNaiwaMiniBolt(ctx, -40 * s, -108 * s, -8 * s, -4 * s, 6, 8 * s, 'rgba(168, 85, 247, 0.65)', '#f5d0fe', 8 * s, 2.2 * s, time * 14);
        drawNaiwaMiniBolt(ctx, 40 * s, -108 * s, 8 * s, -4 * s, 6, 8 * s, 'rgba(168, 85, 247, 0.65)', '#f5d0fe', 8 * s, 2.2 * s, time * 14 + 3);
        drawNaiwaMiniBolt(ctx, 0, -116 * s, 0, 4 * s, 7, 10 * s, 'rgba(250, 204, 21, 0.72)', '#ffffff', 12 * s, 3.8 * s, time * 18 + 1);
      }
      ctx.restore();
      return;
    }

    // ==================== 常规一阶段 & 二阶段（100% 同源正统梨形奶蛙骨架） ====================
    // 1. 背后法轮 + 九柄放射仙剑
    ctx.save();
    ctx.translate(0, -14 * s);
    var hg = ctx.createRadialGradient(0, 0, 14 * s, 0, 0, (isPhase2 ? 80 : 74) * s);
    if (isPhase2) {
      hg.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
      hg.addColorStop(0.52, 'rgba(168, 85, 247, 0.18)');
      hg.addColorStop(1, 'rgba(59, 7, 100, 0)');
    } else {
      hg.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      hg.addColorStop(0.55, 'rgba(251, 191, 36, 0.12)');
      hg.addColorStop(1, 'rgba(15, 118, 110, 0)');
    }
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, (isPhase2 ? 80 : 74) * s, 0, TWO_PI);
    ctx.fill();

    if (isPhase2) {
      ctx.save();
      ctx.rotate(-time * 0.45);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.74)';
      ctx.lineWidth = 1.8 * s;
      ctx.setLineDash([10 * s, 6 * s]);
      ctx.beginPath();
      ctx.arc(0, 0, 61 * s, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.rotate(time * (isPhase2 ? 0.32 : 0.22));
    ctx.strokeStyle = isPhase2 ? 'rgba(245, 158, 11, 0.28)' : 'rgba(250, 204, 21, 0.20)';
    ctx.lineWidth = (isPhase2 ? 10.5 : 9.5) * s;
    ctx.beginPath(); ctx.arc(0, 0, (isPhase2 ? 50 : 48) * s, 0, TWO_PI); ctx.stroke();
    ctx.strokeStyle = isPhase2 ? 'rgba(253, 224, 71, 0.96)' : 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = (isPhase2 ? 2.4 : 2.2) * s;
    ctx.beginPath(); ctx.arc(0, 0, (isPhase2 ? 55 : 52.5) * s, 0, TWO_PI); ctx.stroke();
    ctx.strokeStyle = isPhase2 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(254, 240, 138, 0.80)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.arc(0, 0, (isPhase2 ? 45 : 43.5) * s, 0, TWO_PI); ctx.stroke();
    if (isPhase2) {
      for (var d8 = 0; d8 < 8; d8++) {
        var d8a = (d8 / 8) * TWO_PI;
        ctx.fillStyle = '#7e22ce';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.arc(Math.cos(d8a) * 50 * s, Math.sin(d8a) * 50 * s, 3.6 * s, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.72)';
      ctx.lineWidth = 1.3 * s;
      for (var d12 = 0; d12 < 12; d12++) {
        var d12a = (d12 / 12) * TWO_PI;
        ctx.beginPath();
        ctx.arc(Math.cos(d12a) * 48 * s, Math.sin(d12a) * 48 * s, 2.2 * s, 0, TWO_PI);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (isPhase2) {
      for (var lb = 0; lb < 4; lb++) {
        var la1 = lb * Math.PI * 0.5 + 0.35 + time * 1.4;
        var la2 = la1 + 0.55;
        drawNaiwaMiniBolt(
          ctx,
          Math.cos(la1) * 55 * s, Math.sin(la1) * 55 * s,
          Math.cos(la2) * 61 * s, Math.sin(la2) * 61 * s,
          4, 3.8 * s, 'rgba(168, 85, 247, 0.55)', '#ffffff', 3.4 * s, 1.1 * s, lb * 3 + Math.floor(time * 12)
        );
      }
    }

    for (var sw = 0; sw < 9; sw++) {
      var swa = -2.18 + (sw / 8) * 4.36;
      var swOff = Math.sin(time * (isPhase2 ? 3.8 : 3.0) + sw * 0.9) * (isPhase2 ? 2.5 : 2.2) * s;
      var swDist = ((isPhase2 ? 59.5 : 56.0) + swOff) * s;
      drawNaiwaHaloSword(ctx, Math.sin(swa) * swDist, -Math.cos(swa) * swDist, swa, (isPhase2 ? 0.78 : 0.72) * s, isPhase2, sw % 2 === 1);
    }
    ctx.restore();

    // 2. 背后飘扬仙带（一阶段雪白金边 / 二阶段紫金雷光电带）
    var w1 = Math.sin(time * (isPhase2 ? 3.6 : 2.8)) * (isPhase2 ? 5.2 : 4.5) * s;
    var w2 = Math.cos(time * (isPhase2 ? 3.2 : 2.5)) * (isPhase2 ? 4.2 : 3.8) * s;
    for (var rSide = -1; rSide <= 1; rSide += 2) {
      ctx.save();
      ctx.scale(rSide, 1);
      var rbg = ctx.createLinearGradient(12 * s, -22 * s, 62 * s, 26 * s);
      if (isPhase2) {
        rbg.addColorStop(0, 'rgba(243, 232, 255, 0.92)');
        rbg.addColorStop(0.45, 'rgba(168, 85, 247, 0.85)');
        rbg.addColorStop(1, 'rgba(88, 28, 135, 0.42)');
      } else {
        rbg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        rbg.addColorStop(0.6, 'rgba(226, 232, 240, 0.82)');
        rbg.addColorStop(1, 'rgba(203, 213, 225, 0.35)');
      }
      ctx.fillStyle = rbg;
      ctx.strokeStyle = isPhase2 ? 'rgba(253, 224, 71, 0.92)' : 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = (isPhase2 ? 1.35 : 1.2) * s;
      ctx.beginPath();
      ctx.moveTo(14 * s, -14 * s);
      ctx.bezierCurveTo(35 * s, -33 * s + w1, 53 * s, -21 * s - w2, 47 * s, 2 * s + w1);
      ctx.bezierCurveTo(43 * s, 18 * s, 57 * s, 28 * s, 63 * s, 24 * s);
      ctx.bezierCurveTo(55 * s, 36 * s, 36 * s, 26 * s, 36 * s, 8 * s);
      ctx.bezierCurveTo(36 * s, -10 * s + w2, 26 * s, -18 * s, 14 * s, -6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. 脚下三层莲座（后层 7 瓣：一阶段碧玉青莲 / 二阶段炽金紫电劫莲）
    var lotusY = 33 * s;
    for (var lp0 = 0; lp0 < 7; lp0++) {
      var la0 = -1.12 + (lp0 / 6) * 2.24;
      ctx.save();
      ctx.translate(Math.sin(la0) * 48 * s, lotusY - Math.cos(la0) * 8 * s);
      ctx.rotate(la0 * 0.65);
      var lpg0 = ctx.createLinearGradient(0, -21 * s, 0, 14 * s);
      if (isPhase2) {
        lpg0.addColorStop(0, '#fef08a'); lpg0.addColorStop(0.5, '#f59e0b'); lpg0.addColorStop(1, '#7e22ce');
      } else {
        lpg0.addColorStop(0, '#ccfbf1'); lpg0.addColorStop(0.55, '#2dd4bf'); lpg0.addColorStop(1, '#0f766e');
      }
      ctx.fillStyle = lpg0;
      ctx.strokeStyle = isPhase2 ? 'rgba(88, 28, 135, 0.85)' : 'rgba(17, 94, 89, 0.78)';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(0, -21 * s);
      ctx.bezierCurveTo(12 * s, -8 * s, 11 * s, 8 * s, 0, 14 * s);
      ctx.bezierCurveTo(-11 * s, 8 * s, -12 * s, -8 * s, 0, -21 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 4. 敞怀广袖仙袍（一阶段雪白金边 / 二阶段玄紫鎏金帝袍 + 双肩鎏金雷云甲）
    for (var oSide = -1; oSide <= 1; oSide += 2) {
      ctx.save();
      ctx.scale(oSide, 1);
      var robeG = ctx.createLinearGradient(12 * s, -12 * s, 54 * s, 34 * s);
      if (isPhase2) {
        robeG.addColorStop(0, '#4c1d95'); robeG.addColorStop(0.55, '#2e1065'); robeG.addColorStop(1, '#0f172a');
      } else {
        robeG.addColorStop(0, '#ffffff'); robeG.addColorStop(0.65, '#f1f5f9'); robeG.addColorStop(1, '#cbd5e1');
      }
      ctx.fillStyle = robeG;
      ctx.strokeStyle = isPhase2 ? 'rgba(250, 204, 21, 0.92)' : 'rgba(100, 116, 139, 0.85)';
      ctx.lineWidth = (isPhase2 ? 1.6 : 1.4) * s;
      ctx.beginPath();
      ctx.moveTo(13 * s, -10 * s);
      ctx.bezierCurveTo(27 * s, -6 * s, 39 * s, 4 * s, 47 * s, 18 * s);
      ctx.bezierCurveTo(53 * s, 26 * s, 57 * s, 30 * s, 47 * s, 34 * s);
      ctx.bezierCurveTo(35 * s, 36 * s, 24 * s, 26 * s, 16 * s, 22 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = isPhase2 ? '#fde047' : '#eab308';
      ctx.lineWidth = (isPhase2 ? 2.4 : 2.2) * s;
      ctx.beginPath();
      ctx.moveTo(13 * s, -9 * s);
      ctx.bezierCurveTo(22 * s, -2 * s, 31 * s, 12 * s, 46 * s, 32 * s);
      ctx.stroke();
      if (isPhase2) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.moveTo(15 * s, -11 * s);
        ctx.bezierCurveTo(24 * s, -13 * s, 31 * s, -6 * s, 29 * s, 2 * s);
        ctx.bezierCurveTo(24 * s, 3 * s, 18 * s, 0, 15 * s, -4 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. 正统无脖颈梨形奶蛙本体（#FFD43B + #FFF6DC 大圆奶油肚）
    var bodyG = ctx.createRadialGradient(-6 * s, -18 * s, 5 * s, 0, 2 * s, 39 * s);
    if (hitFlash) {
      bodyG.addColorStop(0, '#ffffff'); bodyG.addColorStop(0.55, '#fef9c3'); bodyG.addColorStop(1, '#facc15');
    } else if (isPhase2) {
      bodyG.addColorStop(0, '#FEF9C3'); bodyG.addColorStop(0.45, '#FACC15'); bodyG.addColorStop(0.82, '#F59E0B'); bodyG.addColorStop(1, '#D97706');
    } else {
      bodyG.addColorStop(0, '#FFF08A'); bodyG.addColorStop(0.48, '#FFD43B'); bodyG.addColorStop(1, '#EAB308');
    }
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = isPhase2 ? '#78350f' : '#854d0e';
    ctx.lineWidth = 1.9 * s;
    ctx.beginPath();
    ctx.moveTo(0, -37 * s);
    ctx.bezierCurveTo(11.5 * s, -37 * s, 15.5 * s, -27 * s, 17.5 * s, -14 * s);
    ctx.bezierCurveTo(21.5 * s, -1 * s, 26.5 * s, 10 * s, 24.5 * s, 21 * s);
    ctx.bezierCurveTo(22.5 * s, 29 * s, 12 * s, 32 * s, 0, 32 * s);
    ctx.bezierCurveTo(-12 * s, 32 * s, -22.5 * s, 29 * s, -24.5 * s, 21 * s);
    ctx.bezierCurveTo(-26.5 * s, 10 * s, -21.5 * s, -1 * s, -17.5 * s, -14 * s);
    ctx.bezierCurveTo(-15.5 * s, -27 * s, -11.5 * s, -37 * s, 0, -37 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 大圆奶油肚
    var bellyG = ctx.createRadialGradient(-3 * s, 6 * s, 3 * s, 0, 11 * s, 20 * s);
    bellyG.addColorStop(0, isPhase2 ? '#FFFFFF' : '#FFFDF5');
    bellyG.addColorStop(0.7, isPhase2 ? '#FFFBEB' : '#FFF6DC');
    bellyG.addColorStop(1, isPhase2 ? 'rgba(253, 224, 71, 0.88)' : 'rgba(253, 230, 138, 0.85)');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(0, 11.5 * s, 17.2 * s, 16.5 * s, 0, 0, TWO_PI);
    ctx.fill();

    // 盘坐暖黄双腿 + 腰带禅裙
    for (var lgSide = -1; lgSide <= 1; lgSide += 2) {
      ctx.save();
      ctx.scale(lgSide, 1);
      var legG = ctx.createRadialGradient(14 * s, 24 * s, 2 * s, 17 * s, 27 * s, 16 * s);
      legG.addColorStop(0, isPhase2 ? '#FEF08A' : '#FFE066');
      legG.addColorStop(1, '#D97706');
      ctx.fillStyle = legG;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(18 * s, 27.5 * s, 14.5 * s, 8.2 * s, 0.18, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = isPhase2 ? '#3b0764' : '#f8fafc';
    ctx.strokeStyle = isPhase2 ? '#fde047' : '#ca8a04';
    ctx.lineWidth = 1.55 * s;
    ctx.beginPath();
    ctx.moveTo(-18 * s, 23 * s);
    ctx.quadraticCurveTo(0, 29 * s, 18 * s, 23 * s);
    ctx.lineTo(15 * s, 32 * s);
    ctx.quadraticCurveTo(0, 36 * s, -15 * s, 32 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = isPhase2 ? '#581c87' : '#78350f';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.arc(0, 27.5 * s, (isPhase2 ? 3.8 : 3.2) * s, 0, TWO_PI); ctx.fill(); ctx.stroke();

    // 道袍两侧翻领（不遮挡大奶油肚）
    for (var colSide = -1; colSide <= 1; colSide += 2) {
      ctx.save();
      ctx.scale(colSide, 1);
      ctx.fillStyle = isPhase2 ? '#581c87' : '#ffffff';
      ctx.strokeStyle = isPhase2 ? '#fde047' : '#eab308';
      ctx.lineWidth = 1.45 * s;
      ctx.beginPath();
      ctx.moveTo(14 * s, -10 * s);
      ctx.bezierCurveTo(22 * s, 2 * s, 24 * s, 14 * s, 20 * s, 24 * s);
      ctx.lineTo(14 * s, 23 * s);
      ctx.bezierCurveTo(18 * s, 12 * s, 16 * s, 0, 11 * s, -10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. 奶蛙双臂与手印（一阶段青莲剑诀 / 二阶段紫霄天雷球）
    ctx.fillStyle = isPhase2 ? '#FACC15' : '#FFD43B';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.ellipse(-27 * s, 6 * s, 5.2 * s, 7.2 * s, -0.35, 0, TWO_PI); ctx.fill(); ctx.stroke();
    if (isPhase2) {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.beginPath(); ctx.arc(-29 * s, -3.5 * s, 8.2 * s, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.90)';
      ctx.beginPath(); ctx.arc(-29 * s, -3.5 * s, 4.4 * s, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-29 * s, -3.5 * s, 2.2 * s, 0, TWO_PI); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(94, 234, 212, 0.45)';
      ctx.beginPath(); ctx.arc(-28.5 * s, -1.5 * s, 5.2 * s, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-28.5 * s, -1.5 * s, 2.0 * s, 0, TWO_PI); ctx.fill();
    }
    ctx.fillStyle = isPhase2 ? '#FACC15' : '#FFD43B';
    ctx.beginPath(); ctx.ellipse(18 * s, 16 * s, 7.2 * s, 4.6 * s, 0.15, 0, TWO_PI); ctx.fill(); ctx.stroke();

    // 7. 正统奶蛙面部（一阶段小圆绿眼 / 二阶段紫金雷瞳 + 眉心紫电竖印）
    for (var eSide = -1; eSide <= 1; eSide += 2) {
      var ex = eSide * 6.8 * s;
      var ey = -25.8 * s;
      if (isPhase2) {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.45)';
        ctx.beginPath(); ctx.arc(ex, ey, 4.6 * s, 0, TWO_PI); ctx.fill();
        ctx.fillStyle = '#9333ea';
        ctx.strokeStyle = '#3b0764';
        ctx.lineWidth = 1.0 * s;
        ctx.beginPath(); ctx.arc(ex, ey, 3.6 * s, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(ex, ey, 2.2 * s, 0, TWO_PI); ctx.fill();
      } else {
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 1.0 * s;
        ctx.beginPath(); ctx.arc(ex, ey, 3.6 * s, 0, TWO_PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#052e16';
        ctx.beginPath(); ctx.arc(ex, ey, 2.1 * s, 0, TWO_PI); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex - 0.85 * s, ey - 0.85 * s, 0.95 * s, 0, TWO_PI); ctx.fill();
    }
    if (isPhase2) {
      ctx.fillStyle = '#a855f7';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.moveTo(0, -33.2 * s); ctx.lineTo(2.0 * s, -29.2 * s); ctx.lineTo(0, -25.6 * s); ctx.lineTo(-2.0 * s, -29.2 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.55 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.8 * s, -20.5 * s);
    ctx.quadraticCurveTo(0, -18.2 * s, 4.8 * s, -20.5 * s);
    ctx.stroke();

    // 8. 头顶冠冕（一阶段五瓣小金莲冠 / 二阶段九霄紫金帝冕）
    ctx.save();
    ctx.translate(0, -37.2 * s);
    if (isPhase2) {
      for (var tSide = -1; tSide <= 1; tSide += 2) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.moveTo(tSide * 9.5 * s, -2 * s);
        ctx.quadraticCurveTo(tSide * 16 * s, -6 * s, tSide * 19 * s, 3 * s);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.arc(tSide * 19 * s, 3.5 * s, 1.8 * s, 0, TWO_PI); ctx.fill();
      }
    }
    var crownSpecs = isPhase2
      ? [[-0.62, 13.0, 4.4], [0.62, 13.0, 4.4], [-0.30, 16.5, 5.0], [0.30, 16.5, 5.0], [0.0, 20.0, 5.6]]
      : [[-0.55, 10.5, 4.2], [0.55, 10.5, 4.2], [-0.26, 13.5, 4.8], [0.26, 13.5, 4.8], [0.0, 16.0, 5.2]];
    for (var cr = 0; cr < crownSpecs.length; cr++) {
      var csp = crownSpecs[cr];
      ctx.save();
      ctx.rotate(csp[0]);
      var cg2 = ctx.createLinearGradient(0, -csp[1] * s, 0, 2 * s);
      if (isPhase2) {
        cg2.addColorStop(0, '#ffffff'); cg2.addColorStop(0.35, '#fde047'); cg2.addColorStop(0.85, '#f59e0b'); cg2.addColorStop(1, '#7e22ce');
      } else {
        cg2.addColorStop(0, '#fef08a'); cg2.addColorStop(0.6, '#facc15'); cg2.addColorStop(1, '#b45309');
      }
      ctx.fillStyle = cg2;
      ctx.strokeStyle = isPhase2 ? '#581c87' : '#78350f';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.moveTo(0, -csp[1] * s);
      ctx.bezierCurveTo(csp[2] * s, -csp[1] * 0.45 * s, csp[2] * 0.85 * s, 0, 0, 2 * s);
      ctx.bezierCurveTo(-csp[2] * 0.85 * s, 0, -csp[2] * s, -csp[1] * 0.45 * s, 0, -csp[1] * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = isPhase2 ? '#581c87' : '#78350f';
    ctx.lineWidth = 1.05 * s;
    ctx.beginPath();
    ctx.roundRect(isPhase2 ? -9.5 * s : -8.5 * s, -1.4 * s, (isPhase2 ? 19 : 17) * s, 3.8 * s, 1.8 * s);
    ctx.fill();
    ctx.stroke();
    if (isPhase2) {
      ctx.fillStyle = '#c084fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath(); ctx.arc(0, -5.8 * s, 2.8 * s, 0, TWO_PI); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    // 9. 脚下三层莲座（中层 6 瓣 + 前层 5 瓣立体玉瓣）
    for (var lp1 = 0; lp1 < 6; lp1++) {
      var la1 = -0.95 + (lp1 / 5) * 1.90;
      ctx.save();
      ctx.translate(Math.sin(la1) * 42 * s, lotusY + 6 * s + Math.cos(la1) * 4 * s);
      ctx.rotate(la1 * 0.52);
      var lpg1 = ctx.createLinearGradient(0, -17 * s, 0, 13 * s);
      if (isPhase2) {
        lpg1.addColorStop(0, '#fef08a'); lpg1.addColorStop(0.55, '#f59e0b'); lpg1.addColorStop(1, '#9333ea');
      } else {
        lpg1.addColorStop(0, '#ccfbf1'); lpg1.addColorStop(0.55, '#2dd4bf'); lpg1.addColorStop(1, '#0f766e');
      }
      ctx.fillStyle = lpg1;
      ctx.strokeStyle = isPhase2 ? 'rgba(88, 28, 135, 0.85)' : 'rgba(17, 94, 89, 0.82)';
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      ctx.moveTo(0, -17.5 * s);
      ctx.bezierCurveTo(11 * s, -6 * s, 10 * s, 8 * s, 0, 13 * s);
      ctx.bezierCurveTo(-10 * s, 8 * s, -11 * s, -6 * s, 0, -17.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (var lp2 = 0; lp2 < 5; lp2++) {
      var la2 = -0.80 + (lp2 / 4) * 1.60;
      var isMid = (lp2 === 2);
      var ps = isMid ? 1.15 : 1.0;
      ctx.save();
      ctx.translate(Math.sin(la2) * 34 * s, lotusY + (isMid ? 13.0 : 11.5) * s + Math.cos(la2) * 4.5 * s);
      ctx.rotate(la2 * 0.36);
      var lpg2 = ctx.createLinearGradient(0, -18 * s * ps, 0, 13 * s * ps);
      if (isPhase2) {
        lpg2.addColorStop(0, '#ffffff'); lpg2.addColorStop(0.32, '#fde047'); lpg2.addColorStop(0.75, '#f59e0b'); lpg2.addColorStop(1, '#7e22ce');
      } else {
        lpg2.addColorStop(0, '#ecfeff'); lpg2.addColorStop(0.45, '#5eead4'); lpg2.addColorStop(1, '#0d9488');
      }
      ctx.fillStyle = lpg2;
      ctx.strokeStyle = isPhase2 ? 'rgba(88, 28, 135, 0.90)' : 'rgba(15, 118, 110, 0.88)';
      ctx.lineWidth = 1.25 * s;
      ctx.beginPath();
      ctx.moveTo(0, -17.5 * s * ps);
      ctx.bezierCurveTo(11.5 * s * ps, -6 * s * ps, 10.5 * s * ps, 8 * s * ps, 0, 13 * s * ps);
      ctx.bezierCurveTo(-10.5 * s * ps, 8 * s * ps, -11.5 * s * ps, -6 * s * ps, 0, -17.5 * s * ps);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = isPhase2 ? 'rgba(254, 249, 195, 0.78)' : 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.moveTo(0, -12 * s * ps);
      ctx.lineTo(0, 8 * s * ps);
      ctx.stroke();
      ctx.restore();
    }

    // 变身第三幕瞬时白金破茧爆发闪光
    if (isTrans && tp >= 0.56 && tp < 0.79) {
      var fp3 = (tp - 0.56) / 0.23;
      var flashAlpha = Math.max(0, 1 - fp3);
      var flashR = (38 + fp3 * 120) * s;
      var fg3 = ctx.createRadialGradient(0, 0, 6 * s, 0, 0, flashR);
      fg3.addColorStop(0, 'rgba(255, 255, 255, ' + (0.85 * flashAlpha).toFixed(2) + ')');
      fg3.addColorStop(0.45, 'rgba(253, 224, 71, ' + (0.55 * flashAlpha).toFixed(2) + ')');
      fg3.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = fg3;
      ctx.beginPath();
      ctx.arc(0, 0, flashR, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ==================== 5. 新增四位宗门妖王精细建模 ==================== */
  // 5.1 九尾妖狐仙姬（已审批重塑版：九尾雪白青焰尾 + 四盏悬浮鬼灯 + 收腰广袖仙裙 + 尖俏狐耳金步摇）
  function drawBossNineFox(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 4.5) * r * 0.05;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 九条雪白青焰灵尾扇形展开
    for (var i = 0; i < 9; i++) {
      var idx = i - 4;
      var baseAngle = -Math.PI / 2 + idx * 0.28 + Math.sin(time * 3.8 + i * 0.7) * 0.04;
      var tailLen = r * (1.46 - Math.abs(idx) * 0.045);
      ctx.save();
      ctx.translate(0, r * 0.20);
      ctx.rotate(baseAngle + Math.PI / 2);
      var tg = ctx.createLinearGradient(0, 0, 0, -tailLen);
      tg.addColorStop(0, '#cbd5e1');
      tg.addColorStop(0.56, '#ffffff');
      tg.addColorStop(0.84, '#99f6e4');
      tg.addColorStop(1, '#0d9488');
      ctx.fillStyle = tg;
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
      ctx.lineWidth = Math.max(1.0, r * 0.02);
      ctx.beginPath();
      ctx.moveTo(-r * 0.085, 0);
      ctx.bezierCurveTo(-r * 0.26, -tailLen * 0.44, -r * 0.20, -tailLen * 0.84, 0, -tailLen);
      ctx.bezierCurveTo(r * 0.20, -tailLen * 0.84, r * 0.26, -tailLen * 0.44, r * 0.085, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 2. 背后青紫仙气披帛
    [-1, 1].forEach(function (sx) {
      var w = Math.sin(time * 5.2 + sx) * r * 0.10;
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.78)';
      ctx.lineWidth = Math.max(2.6, r * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.28, r * 0.04);
      ctx.bezierCurveTo(sx * r * 0.96, -r * 0.14 + w, sx * r * 1.08, r * 0.46 - w, sx * r * 0.78, r * 0.78);
      ctx.stroke();
    });

    // 3. 垂肩乌黑长发（背发层）
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.40, -r * 0.54);
    ctx.bezierCurveTo(-r * 0.56, -r * 0.10, -r * 0.48, r * 0.24, -r * 0.34, r * 0.34);
    ctx.lineTo(r * 0.34, r * 0.34);
    ctx.bezierCurveTo(r * 0.48, r * 0.24, r * 0.56, -r * 0.10, r * 0.40, -r * 0.54);
    ctx.closePath(); ctx.fill();

    // 4. 白纱内袖 + 绛紫鎏金收腰仙裙
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.24, r * 0.02);
      ctx.bezierCurveTo(sx * r * 0.68, r * 0.14, sx * r * 0.86, r * 0.38, sx * r * 0.72, r * 0.66);
      ctx.bezierCurveTo(sx * r * 0.52, r * 0.58, sx * r * 0.38, r * 0.40, sx * r * 0.26, r * 0.24);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });

    var robeG = ctx.createLinearGradient(0, -r * 0.04, 0, r * 0.96);
    if (hitFlash) {
      robeG.addColorStop(0, '#ffffff');
      robeG.addColorStop(1, '#e9d5ff');
    } else {
      robeG.addColorStop(0, '#9333ea');
      robeG.addColorStop(0.42, '#581c87');
      robeG.addColorStop(1, '#1e1b4b');
    }
    ctx.fillStyle = robeG;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, -r * 0.02);
    ctx.lineTo(-r * 0.72, r * 0.26);
    ctx.lineTo(-r * 0.58, r * 0.48);
    ctx.lineTo(-r * 0.24, r * 0.28);
    ctx.bezierCurveTo(-r * 0.28, r * 0.50, -r * 0.48, r * 0.76, -r * 0.60, r * 0.92);
    ctx.quadraticCurveTo(0, r * 1.02, r * 0.60, r * 0.92);
    ctx.bezierCurveTo(r * 0.48, r * 0.76, r * 0.28, r * 0.50, r * 0.24, r * 0.28);
    ctx.lineTo(r * 0.58, r * 0.48);
    ctx.lineTo(r * 0.72, r * 0.26);
    ctx.lineTo(r * 0.26, -r * 0.02);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.02); ctx.lineTo(0, r * 0.26); ctx.lineTo(r * 0.22, -r * 0.02);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#be123c';
    ctx.strokeStyle = '#facc15';
    ctx.beginPath(); ctx.roundRect(-r * 0.26, r * 0.24, r * 0.52, r * 0.13, 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = Math.max(2.0, r * 0.045);
    ctx.beginPath(); ctx.moveTo(-r * 0.06, r * 0.37); ctx.lineTo(-r * 0.10, r * 0.80); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.06, r * 0.37); ctx.lineTo(r * 0.10, r * 0.80); ctx.stroke();
    ctx.fillStyle = '#2dd4bf';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(0, r * 0.30, r * 0.07, 0, TWO_PI); ctx.fill(); ctx.stroke();

    // 5. 修长尖俏仙狐立耳
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.4, r * 0.03);
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.14, -r * 0.78);
      ctx.bezierCurveTo(sx * r * 0.36, -r * 1.16, sx * r * 0.64, -r * 1.32, sx * r * 0.68, -r * 1.24);
      ctx.bezierCurveTo(sx * r * 0.70, -r * 1.02, sx * r * 0.56, -r * 0.72, sx * r * 0.38, -r * 0.58);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.22, -r * 0.76);
      ctx.bezierCurveTo(sx * r * 0.42, -r * 1.06, sx * r * 0.58, -r * 1.14, sx * r * 0.58, -r * 1.08);
      ctx.bezierCurveTo(sx * r * 0.56, -r * 0.92, sx * r * 0.46, -r * 0.70, sx * r * 0.35, -r * 0.62);
      ctx.closePath(); ctx.fill();
    });

    // 6. 云鬓高发髻 + 金凤步摇冠
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.40, r * 0.36, 0, 0, TWO_PI); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -r * 0.96, r * 0.17, 0, TWO_PI); ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.6, r * 0.036);
    ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.92); ctx.lineTo(r * 0.42, -r * 0.92); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.moveTo(0, -r * 1.14); ctx.lineTo(r * 0.08, -r * 0.94); ctx.lineTo(-r * 0.08, -r * 0.94); ctx.closePath(); ctx.fill();
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(sx * r * 0.42, -r * 0.92, r * 0.045, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#5eead4';
      ctx.beginPath(); ctx.arc(sx * r * 0.42, -r * 0.80, r * 0.032, 0, TWO_PI); ctx.fill();
    });

    // 7. 精致瓜子面庞 + 花钿 + 碧绿狐眼
    var faceG = ctx.createRadialGradient(-r * 0.08, -r * 0.52, r * 0.05, 0, -r * 0.44, r * 0.38);
    faceG.addColorStop(0, '#fff7f5');
    faceG.addColorStop(0.72, '#fde8d7');
    faceG.addColorStop(1, '#e5c3ad');
    ctx.fillStyle = faceG;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.34, -r * 0.24, -r * 0.14, -r * 0.06, 0, -r * 0.04);
    ctx.bezierCurveTo(r * 0.14, -r * 0.06, r * 0.34, -r * 0.24, r * 0.32, -r * 0.56);
    ctx.bezierCurveTo(r * 0.28, -r * 0.78, -r * 0.28, -r * 0.78, -r * 0.32, -r * 0.56);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#0f172a';
    [-1, 1].forEach(function (sx) {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.quadraticCurveTo(sx * r * 0.24, -r * 0.72, sx * r * 0.34, -r * 0.42);
      ctx.quadraticCurveTo(sx * r * 0.36, -r * 0.64, sx * r * 0.20, -r * 0.80);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.32, -r * 0.50);
      ctx.quadraticCurveTo(sx * r * 0.40, -r * 0.22, sx * r * 0.28, r * 0.02);
      ctx.quadraticCurveTo(sx * r * 0.32, -r * 0.22, sx * r * 0.28, -r * 0.46);
      ctx.closePath(); ctx.fill();
    });

    ctx.fillStyle = 'rgba(251, 113, 133, 0.32)';
    [-1, 1].forEach(function (sx) {
      ctx.beginPath(); ctx.ellipse(sx * r * 0.20, -r * 0.30, r * 0.07, r * 0.04, 0, 0, TWO_PI); ctx.fill();
    });

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.68); ctx.lineTo(r * 0.04, -r * 0.59); ctx.lineTo(0, -r * 0.53); ctx.lineTo(-r * 0.04, -r * 0.59);
    ctx.closePath(); ctx.fill();

    [-1, 1].forEach(function (sx) {
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = Math.max(1.3, r * 0.028);
      ctx.beginPath(); ctx.moveTo(sx * r * 0.07, -r * 0.42); ctx.quadraticCurveTo(sx * r * 0.20, -r * 0.48, sx * r * 0.30, -r * 0.51); ctx.stroke();
      ctx.fillStyle = '#2dd4bf';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.07, -r * 0.40);
      ctx.quadraticCurveTo(sx * r * 0.18, -r * 0.47, sx * r * 0.27, -r * 0.43);
      ctx.quadraticCurveTo(sx * r * 0.18, -r * 0.33, sx * r * 0.07, -r * 0.40);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#042f2e';
      ctx.beginPath(); ctx.ellipse(sx * r * 0.17, -r * 0.41, r * 0.02, r * 0.045, 0, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx * r * 0.145, -r * 0.43, r * 0.018, 0, TWO_PI); ctx.fill();
    });

    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-r * 0.085, -r * 0.20); ctx.quadraticCurveTo(0, -r * 0.15, r * 0.085, -r * 0.20); ctx.stroke();

    // 8. 四盏悬浮青焰鬼灯
    [[-1.18, -0.32], [1.18, -0.32], [-0.98, 0.48], [0.98, 0.48]].forEach(function (pos, li) {
      var lx = pos[0] * r;
      var ly = pos[1] * r + Math.sin(time * 4.2 + li * 1.6) * r * 0.07;
      var lg = ctx.createRadialGradient(lx, ly, r * 0.04, lx, ly, r * 0.30);
      lg.addColorStop(0, 'rgba(94, 234, 212, 0.65)');
      lg.addColorStop(1, 'rgba(20, 184, 166, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, r * 0.30, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#99f6e4';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(lx - r * 0.11, ly - r * 0.14, r * 0.22, r * 0.28, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath(); ctx.roundRect(lx - r * 0.13, ly - r * 0.17, r * 0.26, r * 0.05, 1.5); ctx.fill();
      ctx.beginPath(); ctx.roundRect(lx - r * 0.10, ly + r * 0.12, r * 0.20, r * 0.04, 1.5); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(lx, ly, r * 0.045, 0, TWO_PI); ctx.fill();
    });

    ctx.restore();
  }

  // 5.2 墨玉琵琶魔姬（全新重塑：斜抱墨玉鎏金琵琶 + 金色音波月牙刃 + 绯红云纱披帛 + 金凤赤玉冠）
  function drawBossPipaDemon(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 4.4) * r * 0.05;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 背后扩散「金色音波魔环」+ 飞舞月牙音刃
    var ringRads = [1.06, 1.28];
    for (var ri = 0; ri < 2; ri++) {
      ctx.strokeStyle = ri === 0 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(244, 63, 94, 0.31)';
      ctx.lineWidth = Math.max(1.4, r * 0.028);
      ctx.beginPath();
      ctx.arc(0, 0, r * ringRads[ri], 0, TWO_PI);
      ctx.stroke();
    }
    for (var mi = 0; mi < 2; mi++) {
      var ma = time * 1.8 + mi * Math.PI + 0.4;
      var mx = Math.cos(ma) * r * 1.24;
      var my = Math.sin(ma) * r * 1.12;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ma + Math.PI / 2);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.arc(-r * 0.06, 0, r * 0.15, Math.PI * 0.55, -Math.PI * 0.55, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }

    // 2. 背后飞扬「绯红黑金云纱披帛」
    ctx.lineCap = 'round';
    for (var si = 0; si < 2; si++) {
      var sx = si === 0 ? -1 : 1;
      var w = Math.sin(time * 5.6 + sx) * r * 0.10;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.28, -r * 0.08);
      ctx.bezierCurveTo(sx * r * 0.98, -r * 0.46 + w, sx * r * 1.20, r * 0.28 - w, sx * r * 0.86, r * 0.78);
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.85)';
      ctx.lineWidth = Math.max(3.2, r * 0.075);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.stroke();
    }

    // 3. 垂肩乌黑长发（背发层）
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.60, -r * 0.04, -r * 0.52, r * 0.34, -r * 0.36, r * 0.48);
    ctx.lineTo(r * 0.36, r * 0.48);
    ctx.bezierCurveTo(r * 0.52, r * 0.34, r * 0.60, -r * 0.04, r * 0.42, -r * 0.56);
    ctx.closePath();
    ctx.fill();

    // 4. 黑金绯红「魔姬广袖仙裙」
    var dressG = ctx.createLinearGradient(0, -r * 0.06, 0, r * 0.96);
    dressG.addColorStop(0, hitFlash ? '#ffffff' : '#27272a');
    dressG.addColorStop(0.45, hitFlash ? '#fecdd3' : '#18181b');
    dressG.addColorStop(1, '#4c0519');
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.06);
    ctx.lineTo(-r * 0.72, r * 0.24);
    ctx.lineTo(-r * 0.54, r * 0.48);
    ctx.lineTo(-r * 0.26, r * 0.30);
    ctx.bezierCurveTo(-r * 0.32, r * 0.56, -r * 0.52, r * 0.80, -r * 0.64, r * 0.94);
    ctx.quadraticCurveTo(0, r * 1.04, r * 0.64, r * 0.94);
    ctx.bezierCurveTo(r * 0.52, r * 0.80, r * 0.32, r * 0.56, r * 0.26, r * 0.30);
    ctx.lineTo(r * 0.54, r * 0.48);
    ctx.lineTo(r * 0.72, r * 0.24);
    ctx.lineTo(r * 0.28, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = dressG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, r * 0.032);
    ctx.stroke();

    // 绯红交领
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.06);
    ctx.lineTo(0, r * 0.22);
    ctx.lineTo(r * 0.22, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = '#be123c';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.1, r * 0.022);
    ctx.stroke();

    // 5. 华贵高发髻 + 金凤赤玉凤冠
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.62, r * 0.40, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -r * 0.96, r * 0.18, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.84);
    ctx.lineTo(-r * 0.22, -r * 1.08);
    ctx.lineTo(-r * 0.10, -r * 0.94);
    ctx.lineTo(0, -r * 1.18);
    ctx.lineTo(r * 0.10, -r * 0.94);
    ctx.lineTo(r * 0.22, -r * 1.08);
    ctx.lineTo(r * 0.36, -r * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.1, r * 0.022);
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, -r * 0.96, r * 0.055, 0, TWO_PI);
    ctx.fill();
    for (var ti = 0; ti < 2; ti++) {
      var tsx = ti === 0 ? -1 : 1;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.3, r * 0.026);
      ctx.beginPath();
      ctx.moveTo(tsx * r * 0.34, -r * 0.84);
      ctx.lineTo(tsx * r * 0.42, -r * 0.62);
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(tsx * r * 0.42, -r * 0.60, r * 0.04, 0, TWO_PI);
      ctx.fill();
    }

    // 6. 绝美冷艳魔姬面庞
    var faceG = ctx.createRadialGradient(-r * 0.08, -r * 0.52, r * 0.05, 0, -r * 0.44, r * 0.38);
    faceG.addColorStop(0, '#fff5f5');
    faceG.addColorStop(0.7, hitFlash ? '#ffffff' : '#fce7df');
    faceG.addColorStop(1, '#dfbfb5');
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.33, -r * 0.24, -r * 0.14, -r * 0.06, 0, -r * 0.04);
    ctx.bezierCurveTo(r * 0.14, -r * 0.06, r * 0.33, -r * 0.24, r * 0.32, -r * 0.56);
    ctx.bezierCurveTo(r * 0.28, -r * 0.78, -r * 0.28, -r * 0.78, -r * 0.32, -r * 0.56);
    ctx.closePath();
    ctx.fillStyle = faceG;
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    ctx.stroke();

    // 乌黑偏分刘海
    ctx.fillStyle = '#09090b';
    for (var bi = 0; bi < 2; bi++) {
      var bsx = bi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.quadraticCurveTo(bsx * r * 0.24, -r * 0.72, bsx * r * 0.34, -r * 0.44);
      ctx.quadraticCurveTo(bsx * r * 0.36, -r * 0.66, bsx * r * 0.20, -r * 0.80);
      ctx.closePath();
      ctx.fill();
    }

    // 额间鎏金月牙魔纹
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -r * 0.62, r * 0.065, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.arc(0, -r * 0.65, r * 0.055, 0.85 * Math.PI, 0.15 * Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // 丹凤赤金魔眼
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = Math.max(1.3, r * 0.028);
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.07, -r * 0.42);
      ctx.quadraticCurveTo(esx * r * 0.20, -r * 0.48, esx * r * 0.31, -r * 0.52);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(esx * r * 0.07, -r * 0.40);
      ctx.quadraticCurveTo(esx * r * 0.18, -r * 0.47, esx * r * 0.27, -r * 0.43);
      ctx.quadraticCurveTo(esx * r * 0.18, -r * 0.33, esx * r * 0.07, -r * 0.40);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = Math.max(1.0, r * 0.02);
      ctx.stroke();

      ctx.fillStyle = '#9f1239';
      ctx.beginPath();
      ctx.arc(esx * r * 0.17, -r * 0.41, r * 0.036, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.145, -r * 0.43, r * 0.018, 0, TWO_PI);
      ctx.fill();
    }

    // 绯红朱唇
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.beginPath();
    ctx.moveTo(-r * 0.085, -r * 0.20);
    ctx.quadraticCurveTo(0, -r * 0.15, r * 0.085, -r * 0.20);
    ctx.stroke();

    // 7. 核心法器：斜抱「墨玉鎏金凤凰琵琶」
    ctx.save();
    ctx.translate(r * 0.06, r * 0.36);
    ctx.rotate(-0.68);
    ctx.beginPath();
    ctx.roundRect(-r * 0.09, -r * 1.12, r * 0.18, r * 0.72, r * 0.04);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.3, r * 0.026);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    for (var px = -1; px <= 1; px += 2) {
      ctx.beginPath();
      ctx.arc(px * r * 0.14, -0.98 * r, r * 0.038, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px * r * 0.14, -0.84 * r, r * 0.038, 0, TWO_PI);
      ctx.fill();
    }

    var pipaG = ctx.createRadialGradient(-r * 0.12, r * 0.08, r * 0.06, 0, r * 0.18, r * 0.56);
    pipaG.addColorStop(0, hitFlash ? '#ffffff' : '#14b8a6');
    pipaG.addColorStop(0.38, '#0f4c45');
    pipaG.addColorStop(0.82, '#091e1c');
    pipaG.addColorStop(1, '#030a0a');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.44);
    ctx.bezierCurveTo(r * 0.36, -r * 0.26, r * 0.48, r * 0.22, r * 0.36, r * 0.46);
    ctx.bezierCurveTo(r * 0.22, r * 0.66, -r * 0.22, r * 0.66, -r * 0.36, r * 0.46);
    ctx.bezierCurveTo(-r * 0.48, r * 0.22, -r * 0.36, -r * 0.26, 0, -r * 0.44);
    ctx.closePath();
    ctx.fillStyle = pipaG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.6, r * 0.034);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.13, 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
    ctx.lineWidth = Math.max(0.9, r * 0.016);
    var strOffsets = [-1.5, -0.5, 0.5, 1.5];
    for (var sti = 0; sti < 4; sti++) {
      var sv = strOffsets[sti];
      ctx.beginPath();
      ctx.moveTo(sv * r * 0.032, -r * 0.88);
      ctx.lineTo(sv * r * 0.042, r * 0.42);
      ctx.stroke();
    }

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(-r * 0.14, r * 0.40, r * 0.28, r * 0.06, 2);
    ctx.fill();
    ctx.restore();

    // 拨弦纤手
    ctx.beginPath();
    ctx.arc(r * 0.02, r * 0.32, r * 0.085, 0, TWO_PI);
    ctx.fillStyle = '#fde8d7';
    ctx.fill();
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }

  // 5.3 玄武镇海巨龟（全新重塑 v2：正面穹顶鎏金龟甲 + 前甲口自然探出龙龟颈首 + 右后盘踞昂首玄蛇）
  function drawBossXuanwu(ctx, r, time, hitFlash) {
    var breathe = Math.sin(time * 2.4) * r * 0.025;
    ctx.save();

    // 1. 脚下碧海镇波灵阵
    var seaG = ctx.createRadialGradient(0, r * 0.56, r * 0.15, 0, r * 0.56, r * 1.24);
    seaG.addColorStop(0, 'rgba(14, 165, 233, 0.34)');
    seaG.addColorStop(0.62, 'rgba(2, 132, 199, 0.16)');
    seaG.addColorStop(1, 'rgba(3, 105, 161, 0)');
    ctx.fillStyle = seaG;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.56, r * 1.20, r * 0.44, 0, 0, TWO_PI);
    ctx.fill();

    var waveR = 0.92 + ((time * 0.35) % 0.32);
    ctx.strokeStyle = 'rgba(56, 189, 248, ' + Math.max(0.08, 0.55 - (waveR - 0.92) * 1.4).toFixed(2) + ')';
    ctx.lineWidth = Math.max(1.4, r * 0.026);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.56, r * waveR, r * waveR * 0.35, 0, 0, TWO_PI);
    ctx.stroke();

    // 2. 后足磐石巨肢
    for (var bi = 0; bi < 2; bi++) {
      var bsx = bi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(bsx * r * 0.72, r * 0.44, r * 0.24, r * 0.18, bsx * 0.25, 0, TWO_PI);
      ctx.fillStyle = hitFlash ? '#ffffff' : '#0f3d3e';
      ctx.fill();
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = Math.max(1.5, r * 0.028);
      ctx.stroke();
    }

    // 3. 盘踞龟背右后方的「青金灵蛇·玄蛇」蛇身
    var sway = Math.sin(time * 3.4) * r * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.44, r * 0.18);
    ctx.bezierCurveTo(r * 1.06, r * 0.04, r * 1.12, -r * 0.62, r * 0.66 + sway, -r * 0.84);
    ctx.strokeStyle = '#052e2b';
    ctx.lineWidth = r * 0.26;
    ctx.stroke();
    ctx.strokeStyle = hitFlash ? '#ffffff' : '#10b981';
    ctx.lineWidth = r * 0.20;
    ctx.stroke();
    ctx.setLineDash([r * 0.055, r * 0.065]);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = r * 0.05;
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. 高耸穹顶「玄铁鎏金八卦龟甲」
    ctx.save();
    ctx.translate(0, breathe);

    var rimG = ctx.createLinearGradient(0, -r * 0.76, 0, r * 0.48);
    rimG.addColorStop(0, hitFlash ? '#ffffff' : '#d97706');
    rimG.addColorStop(0.55, '#92400e');
    rimG.addColorStop(1, '#451a03');
    ctx.beginPath();
    ctx.moveTo(-r * 0.90, r * 0.24);
    ctx.bezierCurveTo(-r * 0.94, -r * 0.56, -r * 0.46, -r * 0.86, 0, -r * 0.86);
    ctx.bezierCurveTo(r * 0.46, -r * 0.86, r * 0.94, -r * 0.56, r * 0.90, r * 0.24);
    ctx.quadraticCurveTo(0, r * 0.50, -r * 0.90, r * 0.24);
    ctx.closePath();
    ctx.fillStyle = rimG;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.8, r * 0.034);
    ctx.stroke();

    var shellG = ctx.createRadialGradient(-r * 0.16, -r * 0.42, r * 0.08, 0, -r * 0.16, r * 0.92);
    shellG.addColorStop(0, hitFlash ? '#ffffff' : '#14b8a6');
    shellG.addColorStop(0.42, '#0f4c5c');
    shellG.addColorStop(0.82, '#0b2538');
    shellG.addColorStop(1, '#05131f');
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.16);
    ctx.bezierCurveTo(-r * 0.82, -r * 0.50, -r * 0.40, -r * 0.75, 0, -r * 0.75);
    ctx.bezierCurveTo(r * 0.40, -r * 0.75, r * 0.82, -r * 0.50, r * 0.78, r * 0.16);
    ctx.quadraticCurveTo(0, r * 0.36, -r * 0.78, r * 0.16);
    ctx.closePath();
    ctx.fillStyle = shellG;
    ctx.fill();
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = Math.max(1.5, r * 0.028);
    ctx.stroke();

    // 甲面六角鎏金甲纹与海脉荧光
    var hxR = r * 0.30;
    var hcY = -r * 0.26;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.90)';
    ctx.lineWidth = Math.max(1.6, r * 0.032);
    ctx.beginPath();
    for (var hi = 0; hi < 6; hi++) {
      var ha = (hi / 6) * TWO_PI - Math.PI / 2;
      var hx = Math.cos(ha) * hxR;
      var hy = hcY + Math.sin(ha) * hxR * 0.84;
      if (hi === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    for (var hi2 = 0; hi2 < 6; hi2++) {
      var ha2 = (hi2 / 6) * TWO_PI - Math.PI / 2;
      var x1 = Math.cos(ha2) * hxR;
      var y1 = hcY + Math.sin(ha2) * hxR * 0.84;
      var x2 = Math.cos(ha2) * r * 0.74;
      var y2 = hcY + Math.sin(ha2) * r * 0.56;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = Math.max(2.4, r * 0.044);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 甲心「镇海玄珠」
    var orbG = ctx.createRadialGradient(-r * 0.05, hcY - r * 0.05, r * 0.02, 0, hcY, r * 0.17);
    orbG.addColorStop(0, '#ffffff');
    orbG.addColorStop(0.45, '#67e8f9');
    orbG.addColorStop(1, '#0284c7');
    ctx.beginPath();
    ctx.arc(0, hcY, r * 0.16, 0, TWO_PI);
    ctx.fillStyle = orbG;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.stroke();

    // 龟甲前缘腹甲护口
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.24);
    ctx.quadraticCurveTo(0, r * 0.44, r * 0.62, r * 0.24);
    ctx.lineTo(r * 0.48, r * 0.48);
    ctx.quadraticCurveTo(0, r * 0.62, -r * 0.48, r * 0.48);
    ctx.closePath();
    ctx.fillStyle = '#b45309';
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = Math.max(1.3, r * 0.025);
    ctx.stroke();
    ctx.restore();

    // 5. 两只粗壮玄铁前巨肢 + 三枚象牙利爪
    for (var fi = 0; fi < 2; fi++) {
      var fsx = fi === 0 ? -1 : 1;
      var legG = ctx.createRadialGradient(fsx * r * 0.56, r * 0.38, r * 0.06, fsx * r * 0.62, r * 0.48, r * 0.34);
      legG.addColorStop(0, hitFlash ? '#ffffff' : '#2dd4bf');
      legG.addColorStop(0.55, '#0f766e');
      legG.addColorStop(1, '#062c2b');
      ctx.beginPath();
      ctx.moveTo(fsx * r * 0.40, r * 0.24);
      ctx.bezierCurveTo(fsx * r * 0.86, r * 0.20, fsx * r * 0.94, r * 0.52, fsx * r * 0.72, r * 0.64);
      ctx.bezierCurveTo(fsx * r * 0.50, r * 0.70, fsx * r * 0.36, r * 0.52, fsx * r * 0.40, r * 0.24);
      ctx.closePath();
      ctx.fillStyle = legG;
      ctx.fill();
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = Math.max(1.6, r * 0.032);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = Math.max(1.8, r * 0.036);
      ctx.beginPath();
      ctx.moveTo(fsx * r * 0.46, r * 0.34);
      ctx.quadraticCurveTo(fsx * r * 0.64, r * 0.38, fsx * r * 0.78, r * 0.34);
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      for (var ci = -1; ci <= 1; ci++) {
        var cxBase = fsx * r * (0.64 + ci * 0.08);
        var cyBase = r * (0.60 - Math.abs(ci) * 0.03);
        ctx.beginPath();
        ctx.moveTo(cxBase - r * 0.04, cyBase);
        ctx.lineTo(cxBase + fsx * r * 0.04, cyBase + r * 0.14);
        ctx.lineTo(cxBase + r * 0.05, cyBase);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 6. 正面自然前探的「粗壮龙龟颈 + 霸气龙龟首」
    var headBob = Math.sin(time * 2.4 + 0.6) * r * 0.025;
    ctx.save();
    ctx.translate(0, r * 0.34 + headBob);

    var neckG = ctx.createLinearGradient(0, -r * 0.22, 0, r * 0.18);
    neckG.addColorStop(0, hitFlash ? '#ffffff' : '#0d9488');
    neckG.addColorStop(1, '#064e3b');
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, -r * 0.22);
    ctx.lineTo(r * 0.26, -r * 0.22);
    ctx.lineTo(r * 0.22, r * 0.12);
    ctx.lineTo(-r * 0.22, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = neckG;
    ctx.fill();
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.12);
    ctx.quadraticCurveTo(0, -r * 0.06, r * 0.18, -r * 0.12);
    ctx.stroke();

    // 向后掠起的双金龙角
    for (var hi3 = 0; hi3 < 2; hi3++) {
      var hsx = hi3 === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(hsx * r * 0.18, -r * 0.12);
      ctx.bezierCurveTo(hsx * r * 0.36, -r * 0.26, hsx * r * 0.44, -r * 0.44, hsx * r * 0.34, -r * 0.54);
      ctx.bezierCurveTo(hsx * r * 0.32, -r * 0.38, hsx * r * 0.22, -r * 0.24, hsx * r * 0.08, -r * 0.16);
      ctx.closePath();
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.stroke();
    }

    // 霸气宽阔龙龟首
    var headG = ctx.createRadialGradient(-r * 0.08, -r * 0.04, r * 0.06, 0, r * 0.08, r * 0.42);
    headG.addColorStop(0, hitFlash ? '#ffffff' : '#5eead4');
    headG.addColorStop(0.48, hitFlash ? '#ccfbf1' : '#0d9488');
    headG.addColorStop(1, '#064e3b');
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.04);
    ctx.bezierCurveTo(-r * 0.36, -r * 0.22, -r * 0.16, -r * 0.26, 0, -r * 0.26);
    ctx.bezierCurveTo(r * 0.16, -r * 0.26, r * 0.36, -r * 0.22, r * 0.34, -r * 0.04);
    ctx.bezierCurveTo(r * 0.38, r * 0.14, r * 0.26, r * 0.34, 0, r * 0.36);
    ctx.bezierCurveTo(-r * 0.26, r * 0.34, -r * 0.38, r * 0.14, -r * 0.34, -r * 0.04);
    ctx.closePath();
    ctx.fillStyle = headG;
    ctx.fill();
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = Math.max(1.8, r * 0.036);
    ctx.stroke();

    // 额头鎏金玄印
    ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.20);
    ctx.lineTo(r * 0.06, -r * 0.11);
    ctx.lineTo(0, -r * 0.02);
    ctx.lineTo(-r * 0.06, -r * 0.11);
    ctx.closePath();
    ctx.fill();

    // 威严浓眉与灼亮琥珀金眸
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.08, 0);
      ctx.lineTo(esx * r * 0.27, -r * 0.06);
      ctx.lineTo(esx * r * 0.24, r * 0.08);
      ctx.lineTo(esx * r * 0.10, r * 0.07);
      ctx.closePath();
      ctx.fillStyle = '#042f2e';
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(esx * r * 0.18, r * 0.015, r * 0.068, r * 0.048, -esx * 0.18, 0, TWO_PI);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.16, 0, r * 0.02, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#115e59';
      ctx.lineWidth = Math.max(2.2, r * 0.044);
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.06, -r * 0.04);
      ctx.lineTo(esx * r * 0.30, -r * 0.12);
      ctx.stroke();
    }

    // 鼻孔 + 威猛大口 + 尖锐獠牙
    ctx.fillStyle = '#042f2e';
    ctx.beginPath();
    ctx.arc(-r * 0.08, r * 0.13, r * 0.025, 0, TWO_PI);
    ctx.arc(r * 0.08, r * 0.13, r * 0.025, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, r * 0.20);
    ctx.quadraticCurveTo(0, r * 0.28, r * 0.24, r * 0.20);
    ctx.quadraticCurveTo(0, r * 0.34, -r * 0.24, r * 0.20);
    ctx.closePath();
    ctx.fillStyle = '#022c22';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (var ti = 0; ti < 2; ti++) {
      var tsx = ti === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(tsx * r * 0.16, r * 0.22);
      ctx.lineTo(tsx * r * 0.12, r * 0.33);
      ctx.lineTo(tsx * r * 0.08, r * 0.24);
      ctx.closePath();
      ctx.fill();
    }

    // 飘逸金龙须
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(1.8, r * 0.036);
    ctx.lineCap = 'round';
    for (var wi = 0; wi < 2; wi++) {
      var wsx = wi === 0 ? -1 : 1;
      var ww = Math.sin(time * 4.2 + wsx) * r * 0.04;
      ctx.beginPath();
      ctx.moveTo(wsx * r * 0.22, r * 0.14);
      ctx.bezierCurveTo(wsx * r * 0.44, r * 0.10 + ww, wsx * r * 0.56, r * 0.26 - ww, wsx * r * 0.68, r * 0.16 + ww);
      ctx.stroke();
    }
    ctx.restore();

    // 7. 右上方昂首吐信的「青金玄蛇首」
    ctx.save();
    ctx.translate(r * 0.62 + sway, -r * 0.84);
    ctx.rotate(-0.18 + Math.sin(time * 3.4) * 0.08);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = Math.max(1.4, r * 0.026);
    ctx.beginPath();
    ctx.moveTo(-r * 0.20, r * 0.04);
    ctx.lineTo(-r * 0.36, r * 0.08);
    ctx.lineTo(-r * 0.43, r * 0.03);
    ctx.moveTo(-r * 0.36, r * 0.08);
    ctx.lineTo(-r * 0.42, r * 0.14);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 0.12);
    ctx.lineTo(r * 0.18, -r * 0.28);
    ctx.lineTo(r * 0.20, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 0.24, r * 0.02);
    ctx.bezierCurveTo(-r * 0.14, -r * 0.16, r * 0.12, -r * 0.18, r * 0.22, -r * 0.04);
    ctx.bezierCurveTo(r * 0.20, r * 0.14, -r * 0.06, r * 0.16, -r * 0.24, r * 0.02);
    ctx.closePath();
    ctx.fillStyle = hitFlash ? '#ffffff' : '#10b981';
    ctx.fill();
    ctx.strokeStyle = '#052e2b';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(-r * 0.04, -r * 0.02, r * 0.055, r * 0.035, -0.2, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#052e2b';
    ctx.beginPath();
    ctx.arc(-r * 0.05, -r * 0.02, r * 0.018, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // 5.4 焚天朱雀炎灵（全新重塑：南明离火日轮 + 重峦赤金烈焰双翼 + 三道流火凤翎尾羽 + 金冠朱雀灵首）
  function drawBossVermilionBird(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 5.2) * r * 0.06;
    var flap = Math.sin(time * 6.4) * 0.14;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 背后「南明离火金轮」与热浪光晕
    var haloG = ctx.createRadialGradient(0, -r * 0.06, r * 0.12, 0, -r * 0.06, r * 1.24);
    haloG.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
    haloG.addColorStop(0.55, 'rgba(249, 115, 22, 0.16)');
    haloG.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(0, -r * 0.06, r * 1.24, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -r * 0.12);
    ctx.rotate(time * 0.9);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, TWO_PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(249, 115, 22, 0.62)';
    for (var fi = 0; fi < 8; fi++) {
      ctx.save();
      ctx.rotate((fi / 8) * TWO_PI);
      ctx.beginPath();
      ctx.moveTo(-r * 0.07, -r * 0.86);
      ctx.lineTo(0, -r * 1.06);
      ctx.lineTo(r * 0.07, -r * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2. 三道舒展「流火凤翎长尾羽」（带赤金凤眼斑）
    var tailX = [-0.42, 0, 0.42];
    ctx.lineCap = 'round';
    for (var ti = 0; ti < 3; ti++) {
      var tx = tailX[ti];
      var sway = Math.sin(time * 5.8 + ti * 1.4) * r * 0.08;
      var lenY = r * (ti === 1 ? 1.16 : 1.02);
      ctx.beginPath();
      ctx.moveTo(tx * r * 0.25, r * 0.28);
      ctx.bezierCurveTo(tx * r * 0.95 + sway, r * 0.60, tx * r * 0.72 - sway, r * 0.92, tx * r * 0.85 + sway, lenY);
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.92)';
      ctx.lineWidth = r * 0.13;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.95)';
      ctx.lineWidth = r * 0.075;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.92)';
      ctx.lineWidth = r * 0.028;
      ctx.stroke();

      var ex = tx * r * 0.85 + sway;
      var ey = lenY;
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.10, r * 0.13, tx * 0.35, 0, TWO_PI);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.045, 0, TWO_PI);
      ctx.fill();
    }

    // 3. 重峦舒展「赤金焚天双翼」
    for (var wi = 0; wi < 2; wi++) {
      var sx = wi === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(sx * r * 0.24, -r * 0.02);
      ctx.rotate(sx * (-0.12 - flap));

      var wingG = ctx.createLinearGradient(0, -r * 0.56, sx * r * 1.24, r * 0.26);
      wingG.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
      wingG.addColorStop(0.35, hitFlash ? '#fed7aa' : '#f97316');
      wingG.addColorStop(0.75, '#dc2626');
      wingG.addColorStop(1, '#7f1d1d');
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.16);
      ctx.bezierCurveTo(sx * r * 0.44, -r * 0.62, sx * r * 0.96, -r * 0.68, sx * r * 1.26, -r * 0.44);
      ctx.lineTo(sx * r * 0.98, -r * 0.20);
      ctx.lineTo(sx * r * 1.20, -r * 0.06);
      ctx.lineTo(sx * r * 0.90, r * 0.08);
      ctx.lineTo(sx * r * 1.06, r * 0.24);
      ctx.lineTo(sx * r * 0.72, r * 0.28);
      ctx.lineTo(sx * r * 0.76, r * 0.44);
      ctx.bezierCurveTo(sx * r * 0.40, r * 0.38, sx * r * 0.14, r * 0.24, 0, r * 0.16);
      ctx.closePath();
      ctx.fillStyle = wingG;
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1.5, r * 0.03);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -r * 0.10);
      ctx.bezierCurveTo(sx * r * 0.34, -r * 0.42, sx * r * 0.68, -r * 0.42, sx * r * 0.88, -r * 0.22);
      ctx.lineTo(sx * r * 0.66, -r * 0.06);
      ctx.lineTo(sx * r * 0.76, r * 0.08);
      ctx.bezierCurveTo(sx * r * 0.44, r * 0.16, sx * r * 0.18, r * 0.12, 0, r * 0.08);
      ctx.closePath();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = Math.max(1.1, r * 0.022);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 249, 195, 0.78)';
      ctx.lineWidth = Math.max(1.2, r * 0.024);
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.06, -r * 0.06);
      ctx.quadraticCurveTo(sx * r * 0.56, -r * 0.42, sx * r * 1.12, -r * 0.38);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 朱雀挺拔胸躯 + 南明离火胸印 + 金凤爪
    var bodyG = ctx.createRadialGradient(-r * 0.06, -r * 0.04, r * 0.05, 0, r * 0.08, r * 0.50);
    bodyG.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
    bodyG.addColorStop(0.45, hitFlash ? '#fed7aa' : '#f97316');
    bodyG.addColorStop(0.85, '#dc2626');
    bodyG.addColorStop(1, '#7f1d1d');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.34);
    ctx.bezierCurveTo(r * 0.36, -r * 0.22, r * 0.38, r * 0.28, 0, r * 0.54);
    ctx.bezierCurveTo(-r * 0.38, r * 0.28, -r * 0.36, -r * 0.22, 0, -r * 0.34);
    ctx.closePath();
    ctx.fillStyle = bodyG;
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = Math.max(1.6, r * 0.032);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -r * 0.06);
    ctx.bezierCurveTo(r * 0.14, r * 0.08, r * 0.12, r * 0.24, 0, r * 0.30);
    ctx.bezierCurveTo(-r * 0.12, r * 0.24, -r * 0.14, r * 0.08, 0, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(1.1, r * 0.022);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(2.0, r * 0.038);
    ctx.lineCap = 'round';
    for (var gi = 0; gi < 2; gi++) {
      var gsx = gi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(gsx * r * 0.16, r * 0.42);
      ctx.lineTo(gsx * r * 0.22, r * 0.56);
      ctx.moveTo(gsx * r * 0.22, r * 0.56);
      ctx.lineTo(gsx * r * 0.14, r * 0.64);
      ctx.moveTo(gsx * r * 0.22, r * 0.56);
      ctx.lineTo(gsx * r * 0.26, r * 0.66);
      ctx.stroke();
    }

    // 5. 尊贵朱雀凤首 + 三羽金焰凤冠 + 锐利金喙 + 炽金灵眸
    var crestAngs = [-0.48, 0, 0.48];
    for (var ci = 0; ci < 3; ci++) {
      var ca = crestAngs[ci];
      ctx.save();
      ctx.translate(0, -r * 0.62);
      ctx.rotate(ca + Math.sin(time * 6.5 + ci) * 0.06);
      var cLen = r * (ci === 1 ? 0.52 : 0.40);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-r * 0.09, -cLen * 0.45, -r * 0.06, -cLen * 0.85, 0, -cLen);
      ctx.bezierCurveTo(r * 0.06, -cLen * 0.85, r * 0.09, -cLen * 0.45, 0, 0);
      ctx.closePath();
      ctx.fillStyle = ci === 1 ? '#fde047' : '#f97316';
      ctx.fill();
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    var headG = ctx.createRadialGradient(-r * 0.06, -r * 0.54, r * 0.04, 0, -r * 0.48, r * 0.34);
    headG.addColorStop(0, hitFlash ? '#ffffff' : '#fb923c');
    headG.addColorStop(0.55, '#dc2626');
    headG.addColorStop(1, '#7f1d1d');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.bezierCurveTo(r * 0.26, -r * 0.72, r * 0.34, -r * 0.50, r * 0.24, -r * 0.30);
    ctx.lineTo(0, -r * 0.18);
    ctx.lineTo(-r * 0.24, -r * 0.30);
    ctx.bezierCurveTo(-r * 0.34, -r * 0.50, -r * 0.26, -r * 0.72, 0, -r * 0.74);
    ctx.closePath();
    ctx.fillStyle = headG;
    ctx.fill();
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    for (var ki = 0; ki < 2; ki++) {
      var ksx = ki === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(ksx * r * 0.24, -r * 0.48);
      ctx.lineTo(ksx * r * 0.42, -r * 0.56);
      ctx.lineTo(ksx * r * 0.28, -r * 0.36);
      ctx.closePath();
      ctx.fill();
    }

    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.06, -r * 0.48);
      ctx.lineTo(esx * r * 0.24, -r * 0.56);
      ctx.lineTo(esx * r * 0.20, -r * 0.43);
      ctx.closePath();
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.15, -r * 0.49, r * 0.025, 0, TWO_PI);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(-r * 0.09, -r * 0.40);
    ctx.lineTo(r * 0.09, -r * 0.40);
    ctx.lineTo(0, -r * 0.20);
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    ctx.stroke();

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

  // 6.1 青铜镇妖钟灵（全新重塑：古青铜铜绿鎏金钟体 + 蒲牢龙钮 + 赤金流苏 + 发光金舌与器灵金眸）
  function drawNeutralBell(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var hover = Math.sin(time * 3.2) * r * 0.08;
    var swing = Math.sin(time * 2.6) * 0.07;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 钟底扩散「金波震音灵环」
    var wave = 0.85 + ((time * 0.45) % 0.45);
    ctx.strokeStyle = 'rgba(250, 204, 21, ' + Math.max(0.08, 0.58 - (wave - 0.85) * 1.1).toFixed(2) + ')';
    ctx.lineWidth = Math.max(1.5, r * 0.04);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72, r * wave * 1.05, r * wave * 0.34, 0, 0, TWO_PI);
    ctx.stroke();

    var aura = ctx.createRadialGradient(0, r * 0.10, r * 0.12, 0, r * 0.10, r * 1.26);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
    aura.addColorStop(0.6, 'rgba(20, 184, 166, 0.14)');
    aura.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, r * 0.10, r * 1.26, 0, TWO_PI);
    ctx.fill();

    // 2. 背后飞扬「赤金仙钟流苏丝带」
    ctx.lineCap = 'round';
    for (var si = 0; si < 2; si++) {
      var sx = si === 0 ? -1 : 1;
      var rw = Math.sin(time * 4.8 + sx) * r * 0.12;
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.22, -r * 0.74);
      ctx.bezierCurveTo(sx * r * 0.92, -r * 0.86 + rw, sx * r * 1.16, -r * 0.14 - rw, sx * r * 0.92, r * 0.38 + rw);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.88)';
      ctx.lineWidth = Math.max(2.8, r * 0.085);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
      ctx.lineWidth = Math.max(1.1, r * 0.028);
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(swing);

    // 3. 钟底内膛 + 摇摆「发光金玉钟舌」
    ctx.fillStyle = '#06201f';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.62, r * 0.74, r * 0.22, 0, 0, TWO_PI);
    ctx.fill();

    var clapX = Math.sin(time * 2.6 + 0.5) * r * 0.12;
    var clG = ctx.createRadialGradient(clapX - r * 0.05, r * 0.69, r * 0.02, clapX, r * 0.74, r * 0.18);
    clG.addColorStop(0, '#ffffff');
    clG.addColorStop(0.45, '#fde047');
    clG.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.arc(clapX, r * 0.74, r * 0.17, 0, TWO_PI);
    ctx.fillStyle = clG;
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.2, r * 0.032);
    ctx.stroke();

    // 4. 顶部「蒲牢鎏金钟钮」+ 青玉镇魂珠
    ctx.beginPath();
    ctx.arc(0, -r * 0.80, r * 0.26, Math.PI, TWO_PI);
    ctx.lineTo(r * 0.26, -r * 0.66);
    ctx.lineTo(-r * 0.26, -r * 0.66);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.4, r * 0.036);
    ctx.stroke();
    ctx.fillStyle = '#2dd4bf';
    ctx.beginPath();
    ctx.arc(0, -r * 0.80, r * 0.11, 0, TWO_PI);
    ctx.fill();

    // 5. 古青铜铜绿鎏金钟体
    var bellG = ctx.createLinearGradient(-r * 0.76, -r * 0.40, r * 0.76, r * 0.50);
    bellG.addColorStop(0, hitFlash ? '#ffffff' : '#0b3b3c');
    bellG.addColorStop(0.28, hitFlash ? '#ccfbf1' : '#14b8a6');
    bellG.addColorStop(0.54, '#0f766e');
    bellG.addColorStop(0.82, '#78350f');
    bellG.addColorStop(1, '#2e1508');
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.64);
    ctx.bezierCurveTo(-r * 0.56, -r * 0.24, -r * 0.68, r * 0.26, -r * 0.82, r * 0.56);
    ctx.quadraticCurveTo(0, r * 0.80, r * 0.82, r * 0.56);
    ctx.bezierCurveTo(r * 0.68, r * 0.26, r * 0.56, -r * 0.24, r * 0.44, -r * 0.64);
    ctx.quadraticCurveTo(0, -r * 0.76, -r * 0.44, -r * 0.64);
    ctx.closePath();
    ctx.fillStyle = bellG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.8, r * 0.044);
    ctx.stroke();

    // 钟肩莲瓣环 + 钟裙云雷金纹带
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.46);
    ctx.quadraticCurveTo(0, -r * 0.36, r * 0.48, -r * 0.46);
    ctx.moveTo(-r * 0.74, r * 0.36);
    ctx.quadraticCurveTo(0, r * 0.56, r * 0.74, r * 0.36);
    ctx.moveTo(-r * 0.78, r * 0.48);
    ctx.quadraticCurveTo(0, r * 0.68, r * 0.78, r * 0.48);
    ctx.stroke();

    // 两排古青铜鎏金乳钉纹
    ctx.fillStyle = '#facc15';
    var topBoss = [-0.42, -0.22, 0.22, 0.42];
    for (var bi = 0; bi < topBoss.length; bi++) {
      ctx.beginPath();
      ctx.arc(topBoss[bi] * r, -r * 0.26, r * 0.048, 0, TWO_PI);
      ctx.fill();
    }
    var botBoss = [-0.54, -0.32, 0, 0.32, 0.54];
    for (var bi2 = 0; bi2 < botBoss.length; bi2++) {
      ctx.beginPath();
      ctx.arc(botBoss[bi2] * r, r * 0.44, r * 0.044, 0, TWO_PI);
      ctx.fill();
    }

    // 6. 觉醒器灵「发光金琥珀灵眸」+ 额间镇妖符印
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.22);
    ctx.lineTo(r * 0.06, -r * 0.12);
    ctx.lineTo(0, -r * 0.02);
    ctx.lineTo(-r * 0.06, -r * 0.12);
    ctx.closePath();
    ctx.fill();
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(esx * r * 0.24, r * 0.08, r * 0.14, r * 0.11, -esx * 0.14, 0, TWO_PI);
      ctx.fillStyle = '#042f2e';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(esx * r * 0.24, r * 0.08, r * 0.095, r * 0.075, -esx * 0.14, 0, TWO_PI);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.21, r * 0.05, r * 0.032, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(1.6, r * 0.04);
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.12, -r * 0.02);
      ctx.lineTo(esx * r * 0.38, -r * 0.08);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  // 6.2 千年人参果仙（全新重塑：玉润胖娃身躯 + 三叶碧玉参冠与朱红参果 + 红金祥云仙肚兜）
  function drawNeutralGinseng(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var bob = Math.sin(time * 4.2) * r * 0.08;
    ctx.save();
    ctx.translate(0, bob);

    // 1. 背后「翡翠长生灵韵光环」
    var halo = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.24);
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
    halo.addColorStop(0.55, 'rgba(74, 222, 128, 0.18)');
    halo.addColorStop(1, 'rgba(22, 163, 74, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, TWO_PI);
    ctx.fill();

    // 2. 头顶茂盛「三叶碧玉参冠」+ 三颗朱红千年参籽
    var leafSway = Math.sin(time * 4.2) * 0.08;
    var leafAngs = [-0.68, 0, 0.68];
    for (var li = 0; li < 3; li++) {
      ctx.save();
      ctx.translate(0, -r * 0.62);
      ctx.rotate(leafAngs[li] + leafSway);
      var lLen = r * (li === 1 ? 0.56 : 0.46);
      var leafG = ctx.createLinearGradient(0, 0, 0, -lLen);
      leafG.addColorStop(0, '#15803d');
      leafG.addColorStop(0.6, '#22c55e');
      leafG.addColorStop(1, '#bbf7d0');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-r * 0.22, -lLen * 0.35, -r * 0.18, -lLen * 0.80, 0, -lLen);
      ctx.bezierCurveTo(r * 0.18, -lLen * 0.80, r * 0.22, -lLen * 0.35, 0, 0);
      ctx.closePath();
      ctx.fillStyle = leafG;
      ctx.fill();
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = Math.max(1.2, r * 0.032);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 252, 231, 0.72)';
      ctx.lineWidth = Math.max(1.0, r * 0.022);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.04);
      ctx.lineTo(0, -lLen * 0.82);
      ctx.stroke();
      ctx.restore();
    }
    var berries = [[-0.12, -0.70], [0.12, -0.70], [0, -0.80]];
    for (var bi = 0; bi < berries.length; bi++) {
      var bx = berries[bi][0] * r;
      var by = berries[bi][1] * r;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.095, 0, TWO_PI);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(bx - r * 0.03, by - r * 0.03, r * 0.03, 0, TWO_PI);
      ctx.fill();
    }

    // 3. 俏皮摇摆的「人参根须双足」
    for (var fi = 0; fi < 2; fi++) {
      var fsx = fi === 0 ? -1 : 1;
      var kick = Math.sin(time * 5.0 + fsx) * r * 0.06;
      ctx.beginPath();
      ctx.moveTo(fsx * r * 0.16, r * 0.50);
      ctx.bezierCurveTo(fsx * r * 0.36, r * 0.72 + kick, fsx * r * 0.32, r * 0.94 + kick, fsx * r * 0.14, r * 0.90 + kick);
      ctx.bezierCurveTo(fsx * r * 0.06, r * 0.82 + kick, fsx * r * 0.08, r * 0.64, fsx * r * 0.06, r * 0.52);
      ctx.closePath();
      ctx.fillStyle = '#f5d08a';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(1.3, r * 0.036);
      ctx.stroke();
    }

    // 4. 玉润饱满「千年人参果仙身躯」
    var bodyG = ctx.createRadialGradient(-r * 0.18, -r * 0.20, r * 0.08, 0, r * 0.04, r * 0.82);
    bodyG.addColorStop(0, '#fffbeb');
    bodyG.addColorStop(0.50, hitFlash ? '#ffffff' : '#fde68a');
    bodyG.addColorStop(0.85, hitFlash ? '#fef3c7' : '#f59e0b');
    bodyG.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.64);
    ctx.bezierCurveTo(r * 0.52, -r * 0.62, r * 0.64, -r * 0.22, r * 0.54, r * 0.06);
    ctx.bezierCurveTo(r * 0.64, r * 0.38, r * 0.44, r * 0.64, 0, r * 0.64);
    ctx.bezierCurveTo(-r * 0.44, r * 0.64, -r * 0.64, r * 0.38, -r * 0.54, r * 0.06);
    ctx.bezierCurveTo(-r * 0.64, -r * 0.22, -r * 0.52, -r * 0.62, 0, -r * 0.64);
    ctx.closePath();
    ctx.fillStyle = bodyG;
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.6, r * 0.042);
    ctx.stroke();

    // 5. 喜庆「朱红鎏金仙童肚兜」
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(1.6, r * 0.042);
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.12);
    ctx.quadraticCurveTo(0, r * 0.22, r * 0.46, r * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, r * 0.06);
    ctx.lineTo(r * 0.36, r * 0.24);
    ctx.lineTo(0, r * 0.58);
    ctx.lineTo(-r * 0.36, r * 0.24);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.4, r * 0.036);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, r * 0.31, r * 0.09, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, r * 0.31, r * 0.045, 0, TWO_PI);
    ctx.fill();

    // 6. 胖乎乎「人参小短臂」
    for (var ai = 0; ai < 2; ai++) {
      var asx = ai === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(asx * r * 0.56, r * 0.18, r * 0.17, r * 0.11, asx * 0.45, 0, TWO_PI);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(1.3, r * 0.034);
      ctx.stroke();
    }

    // 7. 灵动喜气「仙童笑颜」
    ctx.fillStyle = 'rgba(251, 113, 133, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.08, r * 0.11, r * 0.065, 0, 0, TWO_PI);
    ctx.ellipse(r * 0.28, -r * 0.08, r * 0.11, r * 0.065, 0, 0, TWO_PI);
    ctx.fill();
    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(esx * r * 0.19, -r * 0.22, r * 0.115, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(esx * r * 0.19, -r * 0.22, r * 0.08, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.155, -r * 0.255, r * 0.038, 0, TWO_PI);
      ctx.fill();
    }
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.6, r * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r * 0.10, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  // 6.3 聚宝金蟾尊者（全新重塑：鎏金胖蟾身躯 + 额心赤玉宝珠 + 口衔方孔大金钱与红丝穗 + 元宝座）
  function drawNeutralToad(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var breathe = Math.sin(time * 3.6) * r * 0.03;
    ctx.save();

    // 1. 脚下「聚宝金辉光环」
    var aura = ctx.createRadialGradient(0, r * 0.25, r * 0.14, 0, r * 0.25, r * 1.24);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.36)');
    aura.addColorStop(0.6, 'rgba(245, 158, 11, 0.16)');
    aura.addColorStop(1, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.42, r * 1.18, r * 0.56, 0, 0, TWO_PI);
    ctx.fill();

    // 2. 座下左右金元宝
    for (var yi = 0; yi < 2; yi++) {
      var ysx = yi === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(ysx * r * 0.66, r * 0.56);
      ctx.rotate(ysx * 0.18);
      ctx.beginPath();
      ctx.moveTo(-r * 0.24, -r * 0.06);
      ctx.quadraticCurveTo(0, r * 0.06, r * 0.24, -r * 0.06);
      ctx.lineTo(r * 0.16, r * 0.14);
      ctx.quadraticCurveTo(0, r * 0.20, -r * 0.16, r * 0.14);
      ctx.closePath();
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(1.2, r * 0.03);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.06, r * 0.12, r * 0.07, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 3. 鎏金胖蟾身躯
    ctx.save();
    ctx.translate(0, breathe);

    for (var li = 0; li < 2; li++) {
      var lsx = li === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(lsx * r * 0.54, r * 0.36, r * 0.30, r * 0.24, lsx * 0.28, 0, TWO_PI);
      ctx.fillStyle = '#b45309';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.4, r * 0.036);
      ctx.stroke();
    }

    var bodyG = ctx.createRadialGradient(-r * 0.18, -r * 0.16, r * 0.08, 0, r * 0.10, r * 0.88);
    bodyG.addColorStop(0, '#fef9c3');
    bodyG.addColorStop(0.40, hitFlash ? '#ffffff' : '#facc15');
    bodyG.addColorStop(0.78, '#d97706');
    bodyG.addColorStop(1, '#78350f');
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.54);
    ctx.bezierCurveTo(r * 0.68, -r * 0.50, r * 0.84, r * 0.06, r * 0.68, r * 0.44);
    ctx.quadraticCurveTo(0, r * 0.72, -r * 0.68, r * 0.44);
    ctx.bezierCurveTo(-r * 0.84, r * 0.06, -r * 0.68, -r * 0.50, 0, -r * 0.54);
    ctx.closePath();
    ctx.fillStyle = bodyG;
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.8, r * 0.044);
    ctx.stroke();

    var bellyG = ctx.createRadialGradient(0, r * 0.22, r * 0.05, 0, r * 0.28, r * 0.46);
    bellyG.addColorStop(0, '#fffbeb');
    bellyG.addColorStop(0.65, '#fde68a');
    bellyG.addColorStop(1, '#f59e0b');
    ctx.fillStyle = bellyG;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.30, r * 0.44, r * 0.28, 0, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    var spots = [[-0.46, -0.14], [-0.54, 0.04], [0.46, -0.14], [0.54, 0.04]];
    for (var si = 0; si < spots.length; si++) {
      ctx.beginPath();
      ctx.arc(spots[si][0] * r, spots[si][1] * r, r * 0.055, 0, TWO_PI);
      ctx.fill();
    }

    // 4. 前爪支撑
    for (var fi = 0; fi < 2; fi++) {
      var fsx = fi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(fsx * r * 0.42, r * 0.54, r * 0.19, r * 0.12, -fsx * 0.16, 0, TWO_PI);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.3, r * 0.032);
      ctx.stroke();
    }

    // 5. 额心赤玉宝珠 + 高耸眼眶红宝石眼
    ctx.beginPath();
    ctx.arc(0, -r * 0.42, r * 0.11, 0, TWO_PI);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.3, r * 0.032);
    ctx.stroke();
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.arc(-r * 0.03, -r * 0.45, r * 0.035, 0, TWO_PI);
    ctx.fill();

    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.arc(esx * r * 0.32, -r * 0.36, r * 0.19, 0, TWO_PI);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.5, r * 0.036);
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(esx * r * 0.32, -r * 0.36, r * 0.125, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(esx * r * 0.32, -r * 0.36, r * 0.08, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.28, -r * 0.40, r * 0.04, 0, TWO_PI);
      ctx.fill();
    }

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.8, r * 0.042);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.04);
    ctx.quadraticCurveTo(0, r * 0.14, r * 0.44, -r * 0.04);
    ctx.stroke();

    // 6. 口衔「璀璨方孔大金钱」+ 赤红丝穗
    var coinSway = Math.sin(time * 4.5) * 0.08;
    ctx.save();
    ctx.translate(0, r * 0.12);
    ctx.rotate(coinSway);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(2.2, r * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.04);
    ctx.quadraticCurveTo(r * 0.08, r * 0.28, r * 0.02, r * 0.44);
    ctx.stroke();

    var cg = ctx.createRadialGradient(-r * 0.06, -r * 0.06, r * 0.02, 0, 0, r * 0.26);
    cg.addColorStop(0, '#fef9c3');
    cg.addColorStop(0.55, '#facc15');
    cg.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, TWO_PI);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = Math.max(1.0, r * 0.022);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.17, 0, TWO_PI);
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-r * 0.065, -r * 0.065, r * 0.13, r * 0.13);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  // 辅助绘制单尾首尾相衔的弧形仙鲤
  function drawSpiritKoi(ctx, r, isYang, hitFlash) {
    var finC = isYang ? 'rgba(56, 189, 248, 0.72)' : 'rgba(129, 140, 248, 0.72)';
    var finEdge = isYang ? 'rgba(224, 242, 254, 0.85)' : 'rgba(250, 204, 21, 0.85)';
    ctx.beginPath();
    ctx.moveTo(r * 0.10, -r * 0.58);
    ctx.bezierCurveTo(r * 0.48, -r * 0.96, r * 0.84, -r * 0.72, r * 0.62, -r * 0.42);
    ctx.bezierCurveTo(r * 0.44, -r * 0.34, r * 0.22, -r * 0.42, r * 0.10, -r * 0.58);
    ctx.closePath();
    ctx.fillStyle = finC;
    ctx.fill();
    ctx.strokeStyle = finEdge;
    ctx.lineWidth = Math.max(1.1, r * 0.025);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 0.46, -r * 0.22);
    ctx.bezierCurveTo(-r * 0.82, -r * 0.46, -r * 0.96, -r * 0.12, -r * 0.74, r * 0.08);
    ctx.bezierCurveTo(-r * 0.66, -r * 0.08, -r * 0.56, -r * 0.12, -r * 0.50, -r * 0.04);
    ctx.bezierCurveTo(-r * 0.74, r * 0.14, -r * 0.78, r * 0.38, -r * 0.48, r * 0.34);
    ctx.bezierCurveTo(-r * 0.38, r * 0.14, -r * 0.36, -r * 0.06, -r * 0.46, -r * 0.22);
    ctx.closePath();
    ctx.fillStyle = isYang ? 'rgba(56, 189, 248, 0.78)' : 'rgba(129, 140, 248, 0.78)';
    ctx.fill();
    ctx.strokeStyle = isYang ? 'rgba(224, 242, 254, 0.90)' : 'rgba(250, 204, 21, 0.90)';
    ctx.stroke();

    var fg = ctx.createRadialGradient(r * 0.24, -r * 0.36, r * 0.06, r * 0.05, -r * 0.32, r * 0.74);
    if (isYang) {
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.55, hitFlash ? '#ffffff' : '#e0f2fe');
      fg.addColorStop(1, '#7dd3fc');
    } else {
      fg.addColorStop(0, hitFlash ? '#ffffff' : '#334155');
      fg.addColorStop(0.50, '#0f172a');
      fg.addColorStop(1, '#020617');
    }
    ctx.beginPath();
    ctx.moveTo(r * 0.54, -r * 0.10);
    ctx.bezierCurveTo(r * 0.62, -r * 0.56, r * 0.14, -r * 0.80, -r * 0.26, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.48, -r * 0.42, -r * 0.56, -r * 0.22, -r * 0.46, -r * 0.14);
    ctx.bezierCurveTo(-r * 0.30, -r * 0.28, -r * 0.08, -r * 0.38, r * 0.10, -r * 0.24);
    ctx.bezierCurveTo(r * 0.22, -r * 0.14, r * 0.36, r * 0.06, r * 0.54, -r * 0.10);
    ctx.closePath();
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = isYang ? '#0284c7' : '#facc15';
    ctx.lineWidth = Math.max(1.6, r * 0.036);
    ctx.stroke();

    ctx.strokeStyle = isYang ? 'rgba(14, 165, 233, 0.65)' : 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = Math.max(1.2, r * 0.026);
    ctx.beginPath();
    ctx.moveTo(r * 0.20, -r * 0.52);
    ctx.quadraticCurveTo(-r * 0.12, -r * 0.56, -r * 0.34, -r * 0.32);
    ctx.stroke();

    var ex = r * 0.38;
    var ey = -r * 0.26;
    ctx.fillStyle = isYang ? '#0f172a' : '#fef08a';
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.09, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = isYang ? '#38bdf8' : '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - r * 0.02, ey - r * 0.02, r * 0.036, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = isYang ? 'rgba(56, 189, 248, 0.90)' : 'rgba(250, 204, 21, 0.90)';
    ctx.lineWidth = Math.max(1.2, r * 0.026);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.50, -r * 0.14);
    ctx.quadraticCurveTo(r * 0.66, -r * 0.04, r * 0.62, r * 0.10);
    ctx.stroke();
  }

  // 6.4 太极阴阳双鱼（全新重塑：逆旋鎏金八卦罗盘 + 首尾相衔阴阳双仙鲤 + 阴阳灵珠）
  function drawNeutralYinYang(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    ctx.save();

    var bg = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.28);
    bg.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
    bg.addColorStop(0.6, 'rgba(99, 102, 241, 0.18)');
    bg.addColorStop(1, 'rgba(30, 27, 75, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.rotate(-time * 0.55);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
    ctx.lineWidth = Math.max(1.5, r * 0.034);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.06, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = Math.max(1.1, r * 0.024);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.90, 0, TWO_PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    for (var gi = 0; gi < 8; gi++) {
      ctx.save();
      ctx.rotate((gi / 8) * TWO_PI);
      ctx.beginPath();
      ctx.moveTo(-r * 0.09, -r * 0.98);
      ctx.lineTo(r * 0.09, -r * 0.98);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(time * 1.35);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, TWO_PI);
    ctx.stroke();

    drawSpiritKoi(ctx, r, true, hitFlash);
    ctx.save();
    ctx.rotate(Math.PI);
    drawSpiritKoi(ctx, r, false, hitFlash);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, -r * 0.14, r * 0.085, 0, TWO_PI);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.14, r * 0.085, 0, TWO_PI);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  // 6.5 镇山石猴大圣（全新重塑：齐天烈焰金轮 + 凤翅紫金冠双雉翎 + 黄金锁子甲虎皮裙 + 如意金箍棒 + 筋斗云）
  function drawNeutralMonkey(ctx, r, time, hitFlash, provoked) {
    drawNeutralAura(ctx, r, time, provoked);
    var enraged = !!provoked;
    var hover = Math.sin(time * 3.8) * r * 0.06;
    ctx.save();
    ctx.translate(0, hover);

    // 1. 背后「齐天大圣烈焰金轮」
    var haloR = r * (enraged ? 1.35 : 1.18);
    var haloG = ctx.createRadialGradient(0, -r * 0.24, r * 0.12, 0, -r * 0.24, haloR);
    haloG.addColorStop(0, enraged ? 'rgba(253, 224, 71, 0.44)' : 'rgba(253, 224, 71, 0.28)');
    haloG.addColorStop(0.55, enraged ? 'rgba(249, 115, 22, 0.24)' : 'rgba(249, 115, 22, 0.14)');
    haloG.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = haloG;
    ctx.beginPath();
    ctx.arc(0, -r * 0.24, haloR, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -r * 0.26);
    ctx.rotate(time * 0.7);
    ctx.strokeStyle = enraged ? 'rgba(250, 204, 21, 0.72)' : 'rgba(250, 204, 21, 0.48)';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([r * 0.14, r * 0.10]);
    ctx.strokeStyle = enraged ? 'rgba(249, 115, 22, 0.55)' : 'rgba(249, 115, 22, 0.34)';
    ctx.lineWidth = Math.max(1.1, r * 0.024);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. 猎猎飞扬「猩红鎏金齐天大氅」
    var capeW = Math.sin(time * 5.2) * r * 0.10;
    var capeG = ctx.createLinearGradient(0, -r * 0.10, 0, r * 0.88);
    capeG.addColorStop(0, hitFlash ? '#ffffff' : '#dc2626');
    capeG.addColorStop(0.65, '#991b1b');
    capeG.addColorStop(1, '#450a0a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.08);
    ctx.bezierCurveTo(-r * 0.96, r * 0.08 + capeW, -r * 1.04, r * 0.54 - capeW, -r * 0.76, r * 0.82);
    ctx.lineTo(-r * 0.34, r * 0.66);
    ctx.lineTo(0, r * 0.82);
    ctx.lineTo(r * 0.34, r * 0.66);
    ctx.lineTo(r * 0.76, r * 0.82);
    ctx.bezierCurveTo(r * 1.04, r * 0.54 + capeW, r * 0.96, r * 0.08 - capeW, r * 0.36, -r * 0.08);
    ctx.closePath();
    ctx.fillStyle = capeG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    ctx.stroke();

    // 3. 脚下「鎏金祥云筋斗云」
    var cloudG = ctx.createLinearGradient(0, r * 0.60, 0, r * 1.04);
    cloudG.addColorStop(0, '#fffbeb');
    cloudG.addColorStop(0.55, '#fde68a');
    cloudG.addColorStop(1, '#f59e0b');
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.86);
    ctx.bezierCurveTo(-r * 0.92, r * 0.64, -r * 0.52, r * 0.54, -r * 0.32, r * 0.66);
    ctx.bezierCurveTo(-r * 0.14, r * 0.48, r * 0.14, r * 0.48, r * 0.32, r * 0.66);
    ctx.bezierCurveTo(r * 0.52, r * 0.54, r * 0.92, r * 0.64, r * 0.78, r * 0.86);
    ctx.quadraticCurveTo(0, r * 1.06, -r * 0.78, r * 0.86);
    ctx.closePath();
    ctx.fillStyle = cloudG;
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    ctx.stroke();

    // 4. 标志性神器：背后斜横「如意金箍棒」
    ctx.save();
    ctx.translate(0, -r * 0.02);
    ctx.rotate(-0.46 + Math.sin(time * 4.2) * 0.04);
    if (enraged) {
      for (var fi = 0; fi < 2; fi++) {
        var fsx = fi === 0 ? -1 : 1;
        var fg = ctx.createRadialGradient(fsx * r * 1.18, 0, r * 0.04, fsx * r * 1.18, 0, r * 0.36);
        fg.addColorStop(0, 'rgba(254, 240, 138, 0.90)');
        fg.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
        fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fsx * r * 1.18, 0, r * 0.36, 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.roundRect(-r * 1.24, -r * 0.09, r * 2.48, r * 0.18, r * 0.06);
    ctx.fillStyle = '#991b1b';
    ctx.fill();
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = Math.max(1.3, r * 0.03);
    ctx.stroke();
    for (var gi = 0; gi < 2; gi++) {
      var gsx = gi === 0 ? -1 : 1;
      var gx = gsx > 0 ? r * 0.82 : -r * 1.24;
      ctx.beginPath();
      ctx.roundRect(gx, -r * 0.11, r * 0.42, r * 0.22, r * 0.05);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.2, r * 0.028);
      ctx.stroke();
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = Math.max(1.3, r * 0.03);
      var rx = gsx > 0 ? r * 0.96 : -r * 0.96;
      ctx.beginPath();
      ctx.moveTo(rx, -r * 0.10);
      ctx.lineTo(rx, r * 0.10);
      ctx.stroke();
    }
    ctx.restore();

    // 5. 黄金锁子甲 + 虎皮战裙 + 护心金镜
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.32);
    ctx.lineTo(r * 0.34, r * 0.32);
    ctx.lineTo(r * 0.44, r * 0.70);
    ctx.quadraticCurveTo(0, r * 0.78, -r * 0.44, r * 0.70);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    ctx.stroke();
    ctx.fillStyle = '#292524';
    var stripes = [[-0.22, 0.46], [0.20, 0.50], [-0.06, 0.60], [0.04, 0.42]];
    for (var si = 0; si < stripes.length; si++) {
      ctx.beginPath();
      ctx.ellipse(stripes[si][0] * r, stripes[si][1] * r, r * 0.09, r * 0.035, 0.25, 0, TWO_PI);
      ctx.fill();
    }

    var armorG = ctx.createLinearGradient(-r * 0.38, -r * 0.14, r * 0.38, r * 0.36);
    armorG.addColorStop(0, hitFlash ? '#ffffff' : '#fef08a');
    armorG.addColorStop(0.45, '#facc15');
    armorG.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.12);
    ctx.lineTo(r * 0.42, -r * 0.12);
    ctx.lineTo(r * 0.34, r * 0.36);
    ctx.lineTo(-r * 0.34, r * 0.36);
    ctx.closePath();
    ctx.fillStyle = armorG;
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, r * 0.10, r * 0.15, 0, TWO_PI);
    ctx.fillStyle = '#fef9c3';
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, r * 0.10, r * 0.07, 0, TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(-r * 0.36, r * 0.28, r * 0.72, r * 0.10, 3);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (var pi = 0; pi < 2; pi++) {
      var psx = pi === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(psx * r * 0.32, -r * 0.14);
      ctx.lineTo(psx * r * 0.64, -r * 0.22);
      ctx.lineTo(psx * r * 0.56, r * 0.08);
      ctx.lineTo(psx * r * 0.34, r * 0.06);
      ctx.closePath();
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.4, r * 0.032);
      ctx.stroke();
    }

    // 6. 威武美猴王头首 + 凤翅紫金冠 + 冲天双雉尾翎
    ctx.lineCap = 'round';
    for (var qi = 0; qi < 2; qi++) {
      var qsx = qi === 0 ? -1 : 1;
      var pw = Math.sin(time * 5.6 + qsx) * r * 0.10;
      ctx.beginPath();
      ctx.moveTo(qsx * r * 0.12, -r * 0.82);
      ctx.bezierCurveTo(qsx * r * 0.56, -r * 1.44 + pw, qsx * r * 1.24, -r * 1.20 - pw, qsx * r * 1.38, -r * 0.66 + pw);
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = Math.max(3.6, r * 0.09);
      ctx.stroke();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = Math.max(2.2, r * 0.052);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1.0, r * 0.022);
      ctx.stroke();
    }

    for (var ri = 0; ri < 2; ri++) {
      var rsx = ri === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(rsx * r * 0.38, -r * 0.44, r * 0.11, r * 0.14, rsx * 0.15, 0, TWO_PI);
      ctx.fillStyle = '#d97706';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    var furG = ctx.createRadialGradient(-r * 0.08, -r * 0.52, r * 0.05, 0, -r * 0.44, r * 0.44);
    furG.addColorStop(0, hitFlash ? '#ffffff' : '#f59e0b');
    furG.addColorStop(0.65, '#b45309');
    furG.addColorStop(1, '#78350f');
    ctx.beginPath();
    ctx.arc(0, -r * 0.44, r * 0.38, 0, TWO_PI);
    ctx.fillStyle = furG;
    ctx.fill();
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.stroke();

    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.56);
    ctx.bezierCurveTo(r * 0.24, -r * 0.68, r * 0.34, -r * 0.40, r * 0.26, -r * 0.24);
    ctx.quadraticCurveTo(0, -r * 0.06, -r * 0.26, -r * 0.24);
    ctx.bezierCurveTo(-r * 0.34, -r * 0.40, -r * 0.24, -r * 0.68, 0, -r * 0.56);
    ctx.closePath();
    ctx.fill();

    for (var ei = 0; ei < 2; ei++) {
      var esx = ei === 0 ? -1 : 1;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(esx * r * 0.06, -r * 0.46);
      ctx.lineTo(esx * r * 0.28, -r * 0.54);
      ctx.lineTo(esx * r * 0.24, -r * 0.40);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = enraged ? '#fef08a' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(esx * r * 0.16, -r * 0.45, r * 0.075, r * 0.052, -esx * 0.15, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(esx * r * 0.14, -r * 0.465, r * 0.026, 0, TWO_PI);
      ctx.fill();
    }

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.5, r * 0.036);
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, -r * 0.24);
    ctx.quadraticCurveTo(0, -r * 0.18, r * 0.14, -r * 0.27);
    ctx.stroke();

    // 7. 华贵「凤翅紫金冠」
    ctx.beginPath();
    ctx.roundRect(-r * 0.36, -r * 0.72, r * 0.72, r * 0.11, 4);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.2, r * 0.028);
    ctx.stroke();

    var crownG = ctx.createLinearGradient(0, -r * 1.06, 0, -r * 0.72);
    crownG.addColorStop(0, '#fde047');
    crownG.addColorStop(0.55, '#a855f7');
    crownG.addColorStop(1, '#581c87');
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.72);
    ctx.lineTo(-r * 0.44, -r * 0.94);
    ctx.lineTo(-r * 0.16, -r * 0.84);
    ctx.lineTo(0, -r * 1.06);
    ctx.lineTo(r * 0.16, -r * 0.84);
    ctx.lineTo(r * 0.44, -r * 0.94);
    ctx.lineTo(r * 0.32, -r * 0.72);
    ctx.closePath();
    ctx.fillStyle = crownG;
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -r * 0.70, r * 0.075, 0, TWO_PI);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }

  /* ==================== 7. 隐藏真结局 Boss：鸿蒙奶道祖（单形态精雕 + 3.4s 出场 + 四档递增 + 鸿蒙寂灭劫） ==================== */
  var CHAOS_BAGUA_TRIGRAMS = [
    [1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1],
    [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]
  ];

  function drawChaosBolt(ctx, x1, y1, x2, y2, time, seed, amp, outerCol, midCol, width, alpha) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    var nx = -dy / dist;
    var ny = dx / dist;
    var segs = 6;
    var pts = [[x1, y1]];
    for (var s = 1; s < segs; s++) {
      var t = s / segs;
      var jitter = Math.sin(time * 26 + seed * 3.7 + s * 2.9) * amp * Math.sin(t * Math.PI);
      pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
    }
    pts.push([x2, y2]);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var layers = [
      [outerCol, width * 2.6, 0.28 * alpha],
      [midCol, width * 1.3, 0.76 * alpha],
      ['#ffffff', width * 0.52, 0.96 * alpha]
    ];
    for (var l = 0; l < layers.length; l++) {
      ctx.globalAlpha = layers[l][2];
      ctx.strokeStyle = layers[l][0];
      ctx.lineWidth = layers[l][1];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChaosCloud(ctx, cx, cy, sc, flip, edgeCol, alpha) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc * flip, sc);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#1e2942';
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.bezierCurveTo(-40, -6, -24, -14, -15, -2);
    ctx.bezierCurveTo(-11, -24, 14, -26, 20, -6);
    ctx.bezierCurveTo(34, -14, 46, 2, 35, 14);
    ctx.bezierCurveTo(12, 18, -14, 19, -36, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-4, -2, 8, 0.2 * Math.PI, 1.65 * Math.PI);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawChaosBaguaTablet(ctx, cx, cy, angle, sz, bars, tier, alpha) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle + Math.PI * 0.5);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    var w = sz * 0.84;
    var h = sz * 1.18;
    var rr = sz * 0.14;

    // 零 shadowBlur 外发光
    ctx.fillStyle = tier >= 3 ? 'rgba(239, 68, 68, 0.34)' : (tier === 2 ? 'rgba(245, 158, 11, 0.32)' : 'rgba(253, 224, 71, 0.24)');
    ctx.beginPath();
    ctx.roundRect(-w * 0.64, -h * 0.60, w * 1.28, h * 1.20, rr * 1.4);
    ctx.fill();

    // 碑体厚边与金石渐变
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(-w * 0.5 + 2, -h * 0.5 + 2.5, w, h, rr);
    ctx.fill();

    var tg = ctx.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    tg.addColorStop(0, '#fef3c7');
    tg.addColorStop(0.45, '#d4a24c');
    tg.addColorStop(1, '#926020');
    ctx.fillStyle = tg;
    ctx.strokeStyle = tier >= 2 ? '#fef9c3' : '#fde68a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, rr);
    ctx.fill();
    ctx.stroke();

    // 内凹碑面
    ctx.fillStyle = 'rgba(69, 26, 3, 0.78)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-w * 0.36, -h * 0.38, w * 0.72, h * 0.76, rr * 0.55);
    ctx.fill();
    ctx.stroke();

    // 发光卦爻
    var tr = bars || [1, 0, 1];
    ctx.lineCap = 'round';
    for (var bi = 0; bi < 3; bi++) {
      var ly = -h * 0.21 + bi * (h * 0.21);
      var segs = tr[bi] === 1 ? [[-w * 0.24, w * 0.24]] : [[-w * 0.24, -w * 0.04], [w * 0.04, w * 0.24]];
      for (var si = 0; si < segs.length; si++) {
        ctx.strokeStyle = tier >= 3 ? 'rgba(252, 165, 165, 0.62)' : 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = sz * 0.17;
        ctx.beginPath();
        ctx.moveTo(segs[si][0], ly);
        ctx.lineTo(segs[si][1], ly);
        ctx.stroke();

        ctx.strokeStyle = tier >= 2 ? '#fef9c3' : '#fffbeb';
        ctx.lineWidth = sz * 0.095;
        ctx.beginPath();
        ctx.moveTo(segs[si][0], ly);
        ctx.lineTo(segs[si][1], ly);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawChaosTaijiNebula(ctx, cx, cy, R, rot, tier, scaleMul) {
    var sM = scaleMul === undefined ? 1 : scaleMul;
    if (sM <= 0.01) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sM, sM);

    // 外层紫金星海光晕（零 shadowBlur）
    var g1 = ctx.createRadialGradient(0, 0, R * 0.28, 0, 0, R * 1.56);
    g1.addColorStop(0, tier >= 3 ? 'rgba(147, 51, 234, 0.42)' : (tier === 2 ? 'rgba(124, 58, 237, 0.34)' : 'rgba(99, 102, 241, 0.28)'));
    g1.addColorStop(0.55, tier >= 2 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(29, 78, 216, 0.16)');
    g1.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.56, 0, TWO_PI);
    ctx.fill();

    // 旋转星云旋臂
    ctx.save();
    ctx.rotate(rot);
    var armCount = tier >= 3 ? 8 : 6;
    ctx.lineCap = 'round';
    for (var i = 0; i < armCount; i++) {
      ctx.save();
      ctx.rotate((i / armCount) * TWO_PI);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(254, 243, 199, 0.20)' : (tier >= 2 ? 'rgba(192, 132, 252, 0.24)' : 'rgba(147, 197, 253, 0.18)');
      ctx.lineWidth = R * (tier >= 3 ? 0.20 : 0.16);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(R * 0.46, -R * 0.22, R * 0.84, -R * 0.52, R * 1.14, -R * 0.12);
      ctx.stroke();
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 251, 235, 0.36)' : 'rgba(233, 213, 255, 0.32)';
      ctx.lineWidth = R * 0.05;
      ctx.beginPath();
      ctx.moveTo(R * 0.10, -R * 0.04);
      ctx.bezierCurveTo(R * 0.46, -R * 0.20, R * 0.80, -R * 0.44, R * 1.04, -R * 0.10);
      ctx.stroke();
      ctx.restore();
    }

    // 核心太极阴阳双鱼圆盘
    var cr = R * (tier >= 3 ? 0.84 : 0.76);
    var gy = ctx.createRadialGradient(-cr * 0.2, -cr * 0.2, cr * 0.08, 0, 0, cr);
    gy.addColorStop(0, 'rgba(30, 27, 75, 0.96)');
    gy.addColorStop(0.65, 'rgba(9, 13, 31, 0.98)');
    gy.addColorStop(1, 'rgba(23, 37, 84, 0.65)');
    ctx.fillStyle = gy;
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0, TWO_PI);
    ctx.fill();

    // 阳鱼金白半圆
    var gyang = ctx.createLinearGradient(0, -cr, 0, cr);
    gyang.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
    gyang.addColorStop(0.55, 'rgba(253, 230, 138, 0.84)');
    gyang.addColorStop(1, tier >= 2 ? 'rgba(245, 158, 11, 0.72)' : 'rgba(203, 213, 225, 0.72)');
    ctx.fillStyle = gyang;
    ctx.beginPath();
    ctx.arc(0, 0, cr * 0.94, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.arc(0, cr * 0.47, cr * 0.47, Math.PI * 0.5, -Math.PI * 0.5, false);
    ctx.arc(0, -cr * 0.47, cr * 0.47, Math.PI * 0.5, -Math.PI * 0.5, true);
    ctx.closePath();
    ctx.fill();

    // 阴阳双鱼眼
    ctx.fillStyle = 'rgba(9, 13, 31, 0.98)';
    ctx.beginPath();
    ctx.arc(0, -cr * 0.47, cr * 0.145, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -cr * 0.47, cr * 0.18, 0, TWO_PI);
    ctx.stroke();

    ctx.fillStyle = 'rgba(254, 249, 195, 0.98)';
    ctx.beginPath();
    ctx.arc(0, cr * 0.47, cr * 0.145, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = tier >= 2 ? 'rgba(245, 158, 11, 0.52)' : 'rgba(226, 232, 240, 0.44)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, cr * 0.98, 0, TWO_PI);
    ctx.stroke();

    // 三档寂灭：中心裂开暗金虚空瞳
    if (tier >= 3) {
      var gv = ctx.createRadialGradient(0, 0, cr * 0.06, 0, 0, cr * 0.44);
      gv.addColorStop(0, 'rgba(2, 6, 23, 0.96)');
      gv.addColorStop(0.68, 'rgba(126, 34, 206, 0.58)');
      gv.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = gv;
      ctx.beginPath();
      ctx.arc(0, 0, cr * 0.44, 0, TWO_PI);
      ctx.fill();
      ctx.setLineDash([12, 8]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.68)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, cr * 1.12, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    ctx.restore();
  }

  function drawChaosPearlLotus(ctx, cx, cy, R, tier, scaleMul) {
    var sM = scaleMul === undefined ? 1 : scaleMul;
    if (sM <= 0.01) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sM, sM);

    // 莲下三层星涟漪
    var rings = [
      [1.36, tier >= 3 ? 'rgba(250, 204, 21, 0.30)' : 'rgba(196, 181, 253, 0.26)', 2.0],
      [1.14, 'rgba(125, 211, 252, 0.36)', 1.8],
      [0.90, 'rgba(255, 251, 235, 0.42)', 1.5]
    ];
    for (var ri = 0; ri < rings.length; ri++) {
      ctx.save();
      ctx.scale(1, 0.30);
      ctx.strokeStyle = rings[ri][1];
      ctx.lineWidth = rings[ri][2] / 0.55;
      ctx.beginPath();
      ctx.arc(0, R * 0.24, R * rings[ri][0], 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    function drawPetal(deg, pw, ph, tx, topC, midC, botC, strC) {
      ctx.save();
      ctx.translate(tx, 0);
      ctx.rotate(deg * Math.PI / 180);
      var pg = ctx.createLinearGradient(0, -ph, 0, ph * 0.1);
      pg.addColorStop(0, topC);
      pg.addColorStop(0.52, midC);
      pg.addColorStop(1, botC);
      ctx.fillStyle = pg;
      ctx.strokeStyle = strC;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, ph * 0.10);
      ctx.bezierCurveTo(pw, -ph * 0.12, pw * 0.92, -ph * 0.74, 0, -ph);
      ctx.bezierCurveTo(-pw * 0.92, -ph * 0.74, -pw, -ph * 0.12, 0, ph * 0.10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -ph * 0.08);
      ctx.lineTo(0, -ph * 0.84);
      ctx.stroke();
      ctx.restore();
    }

    var backP = [[-78, -0.34], [-52, -0.24], [-26, -0.12], [0, 0], [26, 0.12], [52, 0.24], [78, 0.34]];
    for (var bp = 0; bp < backP.length; bp++) {
      drawPetal(backP[bp][0], R * 0.26, R * 0.62, R * backP[bp][1], '#f8fafc', '#ddd6fe', '#93c5fd', tier >= 3 ? '#fde68a' : '#e0e7ff');
    }
    var midP = [[-62, -0.24], [-32, -0.12], [0, 0], [32, 0.12], [62, 0.24]];
    for (var mp = 0; mp < midP.length; mp++) {
      drawPetal(midP[mp][0], R * 0.25, R * 0.48, R * midP[mp][1], '#ffffff', '#e0f2fe', '#c4b5fd', tier >= 2 ? '#fef08a' : '#f8fafc');
    }
    var frontP = [[-86, -0.22], [-46, -0.12], [0, 0], [46, 0.12], [86, 0.22]];
    for (var fp = 0; fp < frontP.length; fp++) {
      drawPetal(frontP[fp][0], R * 0.22, R * 0.35, R * frontP[fp][1], '#ffffff', tier >= 2 ? '#fef9c3' : '#f1f5f9', '#bfdbfe', tier >= 3 ? '#facc15' : '#e2e8f0');
    }
    ctx.restore();
  }

  function drawBossChaosNaiwa(ctx, b, time) {
    var r = b.radius || 88;
    var hitFlash = b.hitFlash > 0.05;
    var tier = b.chaosTier || 1;
    var entering = !!b.entering;
    var enterP = entering ? (1 - Math.max(0, (b.enterTimer || 0) / (b.enterMax || 3.4))) : 1;
    var ultActive = !!b.ultActive;
    var ultP = ultActive ? (1 - Math.max(0, (b.ultTimer || 0) / (b.ultMax || 4.5))) : 0;
    var floatY = entering ? Math.sin(time * 4) * 3 : Math.sin(time * (2.8 + tier * 0.5)) * 6;
    var rotSpd = ultActive ? 2.4 : (tier === 1 ? 0.42 : (tier === 2 ? 0.78 : 1.25));
    var nebulaRot = time * rotSpd;

    ctx.save();
    ctx.translate(b.x, b.y + floatY);

    // === 终极禁术「鸿蒙寂灭劫」全战场锁天阵特效（世界坐标叠加） ===
    if (ultActive) {
      // 全屏暗域与奇点收缩红紫光轮
      var ag = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, 680);
      ag.addColorStop(0, 'rgba(255, 255, 255, ' + (0.28 + ultP * 0.45) + ')');
      ag.addColorStop(0.18, 'rgba(250, 204, 21, ' + (0.22 + ultP * 0.36) + ')');
      ag.addColorStop(0.45, 'rgba(147, 51, 234, ' + (0.22 + ultP * 0.28) + ')');
      ag.addColorStop(0.82, 'rgba(127, 29, 29, ' + (0.18 + ultP * 0.26) + ')');
      ag.addColorStop(1, 'rgba(2, 6, 23, 0.68)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, 680, 0, TWO_PI);
      ctx.fill();

      // 收缩倒计时警戒环
      var shrinkR = Math.max(r * 0.6, 440 * (1 - ultP));
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, shrinkR, 0, TWO_PI);
      ctx.stroke();

      // 唯一「太极阴鱼生门」安全缝（相对 boss 偏移）
      var sx = (b.ultSafeX || b.x) - b.x;
      var sy = (b.ultSafeY || b.y) - (b.y + floatY);
      var sr = b.ultSafeR || 58;
      var pulseSafe = 1 + Math.sin(time * 12) * 0.08;
      var sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr * 1.45);
      sg.addColorStop(0, 'rgba(167, 243, 208, 0.88)');
      sg.addColorStop(0.55, 'rgba(16, 185, 129, 0.42)');
      sg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 1.45, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(sx, sy, sr * pulseSafe, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);

      // 生门内旋转小太极阴鱼标
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-time * 2.4);
      ctx.fillStyle = 'rgba(236, 253, 245, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#d1fae5';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ 太极生门（速进）', sx, sy - sr - 10);
    }

    // 1) 太极星海旋涡背景（出场第一幕 0.0–0.35 裂空展开）
    var nebulaScale = entering ? Math.min(1, enterP / 0.35) : (ultActive ? 1.25 : 1);
    drawChaosTaijiNebula(ctx, 0, -r * 0.12, r * 1.48, nebulaRot, ultActive ? 3 : tier, nebulaScale);

    // 2) 四方祥云（随出场第二幕显现）
    var cloudAlpha = entering ? Math.max(0, Math.min(1, (enterP - 0.28) / 0.30)) : 1;
    if (cloudAlpha > 0.02) {
      var cEdge = tier >= 2 ? '#facc15' : '#d4a24c';
      drawChaosCloud(ctx, -r * 1.56, r * 0.72, r / 76, 1, cEdge, 0.88 * cloudAlpha);
      drawChaosCloud(ctx, r * 1.56, r * 0.70, r / 76, -1, cEdge, 0.88 * cloudAlpha);
      drawChaosCloud(ctx, -r * 1.44, -r * 0.56, r / 102, -1, cEdge, 0.68 * cloudAlpha);
      drawChaosCloud(ctx, r * 1.46, -r * 0.54, r / 102, 1, cEdge, 0.68 * cloudAlpha);
    }

    // 3) 八卦金碑雷链阵（出场第二幕 0.35–0.70 依次飞入落位；终极禁术时外扩至 360px 锁天）
    var ringR = ultActive
      ? (r * 1.92 + Math.min(1, ultP * 2.2) * 215)
      : (r * (tier === 1 ? 1.76 : (tier === 2 ? 1.84 : 1.92)));
    var tabPts = [];
    for (var ti = 0; ti < 8; ti++) {
      var ang = -Math.PI * 0.5 + (ti / 8) * TWO_PI + nebulaRot * (tier >= 3 ? 0.45 : 0.28);
      var tAppear = entering ? Math.max(0, Math.min(1, (enterP - 0.32 - ti * 0.042) / 0.14)) : 1;
      var flyDist = ringR + (1 - tAppear) * 240;
      tabPts.push([Math.cos(ang) * flyDist, Math.sin(ang) * flyDist - r * 0.06, ang, tAppear]);
    }

    // 雷链连接相邻八卦碑
    var bOut = (tier >= 3 || ultActive) ? '#ef4444' : '#f59e0b';
    var bMid = tier >= 2 ? '#facc15' : '#fde047';
    var bW = ultActive ? 4.4 : (tier === 1 ? 2.5 : (tier === 2 ? 3.2 : 3.8));
    for (var li = 0; li < 8; li++) {
      var pA = tabPts[li];
      var pB = tabPts[(li + 1) % 8];
      var chainAlpha = Math.min(pA[3], pB[3]);
      if (chainAlpha > 0.45) {
        drawChaosBolt(ctx, pA[0], pA[1], pB[0], pB[1], time, li + 1, r * (tier >= 2 ? 0.14 : 0.10), bOut, bMid, bW, chainAlpha);
      }
      // 三档额外对角紫金虚空雷弧；终极禁术时八道雷柱直轰中心奇点
      if (ultActive) {
        drawChaosBolt(ctx, pA[0], pA[1], 0, 0, time, 50 + li, 16, '#a855f7', '#fef08a', 3.4, 0.92);
      } else if (tier >= 3 && chainAlpha > 0.8) {
        var pC = tabPts[(li + 3) % 8];
        drawChaosBolt(ctx, pA[0], pA[1], pC[0], pC[1], time, 30 + li, r * 0.08, '#a855f7', '#fde047', 1.6, 0.42);
      }
    }

    for (var bi2 = 0; bi2 < 8; bi2++) {
      if (tabPts[bi2][3] > 0.02) {
        drawChaosBaguaTablet(ctx, tabPts[bi2][0], tabPts[bi2][1], tabPts[bi2][2], r * 0.30, CHAOS_BAGUA_TRIGRAMS[bi2], ultActive ? 3 : tier, tabPts[bi2][3]);
      }
    }

    // 4) 珍珠琉璃仙莲（出场第二幕中后段层层绽放）
    var lotusScale = entering ? Math.max(0, Math.min(1, (enterP - 0.42) / 0.28)) : 1;
    drawChaosPearlLotus(ctx, 0, r * 0.96, r * 0.86, ultActive ? 3 : tier, lotusScale);

    // 5) 奶道祖金身本体（出场第三幕 0.68–1.0 白金凝实降世）
    var bodyAlpha = entering ? Math.max(0, Math.min(1, (enterP - 0.66) / 0.24)) : 1;
    if (bodyAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = bodyAlpha;
      if (entering && enterP < 0.95) {
        ctx.translate(0, -(1 - bodyAlpha) * 42);
      }

      // 5a) 混元 S 型淡金飘带
      for (var rs = -1; rs <= 1; rs += 2) {
        ctx.save();
        ctx.scale(rs, 1);
        var wave = Math.sin(time * 4 + rs) * r * 0.05;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.90)';
        ctx.lineWidth = r * 0.075;
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.46);
        ctx.bezierCurveTo(r * 0.56, -r * 0.72 + wave, r * 0.82, -r * 0.56 - wave, r * 0.94, -r * 0.22);
        ctx.bezierCurveTo(r * 1.02, -r * 0.02, r * 1.14, r * 0.14 + wave, r * 1.24, r * 0.10);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.62)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // 5b) 莲上悬空双蹼脚
      for (var fs = -1; fs <= 1; fs += 2) {
        ctx.save();
        ctx.translate(fs * r * 0.19, r * 0.66);
        ctx.scale(fs, 1);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(-r * 0.06, -r * 0.16);
        ctx.lineTo(-r * 0.08, r * 0.08);
        ctx.lineTo(r * 0.08, r * 0.08);
        ctx.lineTo(r * 0.06, -r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.09, r * 0.06);
        ctx.lineTo(-r * 0.15, r * 0.20);
        ctx.lineTo(-r * 0.03, r * 0.14);
        ctx.lineTo(r * 0.01, r * 0.24);
        ctx.lineTo(r * 0.06, r * 0.14);
        ctx.lineTo(r * 0.15, r * 0.18);
        ctx.lineTo(r * 0.08, r * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 5c) 玄黑金边广袖道袍（下摆 + 广袖）
      for (var ds = -1; ds <= 1; ds += 2) {
        ctx.save();
        ctx.scale(ds, 1);
        var skG = ctx.createLinearGradient(0, r * 0.1, r * 0.58, r * 0.68);
        skG.addColorStop(0, hitFlash ? '#ffffff' : '#1e293b');
        skG.addColorStop(0.65, '#0f172a');
        skG.addColorStop(1, '#111827');
        ctx.fillStyle = skG;
        ctx.strokeStyle = tier >= 3 ? '#facc15' : '#d4a24c';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(r * 0.12, r * 0.10);
        ctx.bezierCurveTo(r * 0.42, r * 0.14, r * 0.56, r * 0.40, r * 0.58, r * 0.66);
        ctx.bezierCurveTo(r * 0.34, r * 0.72, r * 0.16, r * 0.66, r * 0.02, r * 0.56);
        ctx.lineTo(r * 0.02, r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(r * 0.36, r * 0.52, r * 0.11, 0, Math.PI * 1.45);
        ctx.stroke();

        // 广袖
        var slG = ctx.createLinearGradient(r * 0.2, -r * 0.38, r * 0.78, r * 0.48);
        slG.addColorStop(0, hitFlash ? '#ffffff' : '#27354d');
        slG.addColorStop(0.55, '#0f172a');
        slG.addColorStop(1, '#090d16');
        ctx.fillStyle = slG;
        ctx.strokeStyle = tier >= 2 ? '#fde047' : '#d4a24c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(r * 0.16, -r * 0.38);
        ctx.bezierCurveTo(r * 0.48, -r * 0.34, r * 0.72, -r * 0.14, r * 0.78, r * 0.02);
        ctx.bezierCurveTo(r * 0.80, r * 0.28, r * 0.66, r * 0.46, r * 0.54, r * 0.50);
        ctx.bezierCurveTo(r * 0.44, r * 0.26, r * 0.34, r * 0.10, r * 0.18, r * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r * 0.52, r * 0.10, r * 0.09, Math.PI * 0.2, Math.PI * 1.7);
        ctx.stroke();
        ctx.restore();
      }

      // 5d) 正统无脖梨形奶蛙金黄本体 (#FFD43B)
      var nbG = ctx.createLinearGradient(-r * 0.3, -r * 0.68, r * 0.35, r * 0.42);
      nbG.addColorStop(0, hitFlash ? '#ffffff' : '#ffe566');
      nbG.addColorStop(0.45, hitFlash ? '#ffffff' : '#ffd43b');
      nbG.addColorStop(1, '#f0a818');
      ctx.fillStyle = nbG;
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.58)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.bezierCurveTo(r * 0.19, -r * 0.72, r * 0.24, -r * 0.52, r * 0.30, -r * 0.28);
      ctx.bezierCurveTo(r * 0.38, r * 0.02, r * 0.40, r * 0.36, 0, r * 0.42);
      ctx.bezierCurveTo(-r * 0.40, r * 0.36, -r * 0.38, r * 0.02, -r * 0.30, -r * 0.28);
      ctx.bezierCurveTo(-r * 0.24, -r * 0.52, -r * 0.19, -r * 0.72, 0, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 大圆奶白肚皮 (#FFF6DC)
      var belG = ctx.createRadialGradient(-r * 0.04, r * 0.04, r * 0.04, 0, r * 0.10, r * 0.36);
      belG.addColorStop(0, '#ffffff');
      belG.addColorStop(0.65, '#fff6dc');
      belG.addColorStop(1, '#f3e2b3');
      ctx.fillStyle = belG;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.26);
      ctx.bezierCurveTo(r * 0.25, -r * 0.22, r * 0.31, r * 0.16, r * 0.19, r * 0.34);
      ctx.bezierCurveTo(r * 0.08, r * 0.40, -r * 0.08, r * 0.40, -r * 0.19, r * 0.34);
      ctx.bezierCurveTo(-r * 0.31, r * 0.16, -r * 0.25, -r * 0.22, 0, -r * 0.26);
      ctx.closePath();
      ctx.fill();

      // 敞开玄金衣领边
      for (var ls = -1; ls <= 1; ls += 2) {
        ctx.save();
        ctx.scale(ls, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = r * 0.11;
        ctx.beginPath();
        ctx.moveTo(r * 0.18, -r * 0.40);
        ctx.bezierCurveTo(r * 0.33, -r * 0.18, r * 0.36, r * 0.08, r * 0.26, r * 0.24);
        ctx.stroke();
        ctx.strokeStyle = tier >= 2 ? '#fde047' : '#d4a24c';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 5e) 金玉腰带 + 青玉流苏双佩
      ctx.fillStyle = '#b4832c';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, r * 0.18);
      ctx.bezierCurveTo(-r * 0.12, r * 0.26, r * 0.12, r * 0.26, r * 0.28, r * 0.18);
      ctx.lineTo(r * 0.30, r * 0.28);
      ctx.bezierCurveTo(r * 0.12, r * 0.35, -r * 0.12, r * 0.35, -r * 0.30, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, r * 0.27, r * 0.085, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(0, r * 0.27, r * 0.036, 0, TWO_PI);
      ctx.fill();

      for (var ts = -1; ts <= 1; ts += 2) {
        var tx2 = ts * r * 0.22;
        var ty2 = r * 0.30;
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx2, ty2);
        ctx.lineTo(tx2 + ts * r * 0.04, ty2 + r * 0.22);
        ctx.stroke();
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.arc(tx2 + ts * r * 0.025, ty2 + r * 0.14, r * 0.035, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#14b8a6';
        ctx.beginPath();
        ctx.moveTo(tx2 + ts * r * 0.04, ty2 + r * 0.20);
        ctx.lineTo(tx2 + ts * r * 0.005, ty2 + r * 0.36);
        ctx.lineTo(tx2 + ts * r * 0.085, ty2 + r * 0.36);
        ctx.closePath();
        ctx.fill();
      }

      // 5f) 结印小爪 + 二/三档双掌混沌星珠
      for (var as = -1; as <= 1; as += 2) {
        ctx.save();
        ctx.scale(as, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = r * 0.14;
        ctx.beginPath();
        ctx.moveTo(r * 0.42, -r * 0.14);
        ctx.bezierCurveTo(r * 0.56, -r * 0.14, r * 0.68, -r * 0.22, r * 0.72, -r * 0.36);
        ctx.stroke();
        ctx.fillStyle = '#d99c28';
        ctx.beginPath();
        ctx.arc(r * 0.73, -r * 0.39, r * 0.075, 0, TWO_PI);
        ctx.fill();

        if (tier >= 2 || ultActive) {
          var ox = r * 0.73;
          var oy = -r * 0.60 + Math.sin(time * 7 + as) * 3;
          var orad = r * (tier >= 3 || ultActive ? 0.15 : 0.11);
          var go = ctx.createRadialGradient(ox, oy, 1, ox, oy, orad * 1.8);
          go.addColorStop(0, '#ffffff');
          go.addColorStop(0.45, (tier >= 3 || ultActive) ? 'rgba(232, 121, 249, 0.90)' : 'rgba(250, 204, 21, 0.88)');
          go.addColorStop(1, 'rgba(126, 34, 206, 0)');
          ctx.fillStyle = go;
          ctx.beginPath();
          ctx.arc(ox, oy, orad * 1.8, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = (tier >= 3 || ultActive) ? '#0f172a' : '#fef9c3';
          ctx.beginPath();
          ctx.arc(ox, oy, orad * 0.52, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5g) 正统小圆绿眼 + 淡然微笑
      for (var es = -1; es <= 1; es += 2) {
        var ex = es * r * 0.135;
        var ey = -r * 0.56;
        ctx.fillStyle = '#65a30d';
        ctx.strokeStyle = 'rgba(54, 83, 20, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ex, ey, r * 0.068, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#052e16';
        ctx.beginPath();
        ctx.arc(ex, ey, r * 0.036, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - r * 0.018, ey - r * 0.018, r * 0.017, 0, TWO_PI);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.92)';
      ctx.lineWidth = Math.max(1.8, r * 0.025);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -r * 0.53, r * 0.09, Math.PI * 0.24, Math.PI * 0.76);
      ctx.stroke();

      // 5h) 太极通天道冠
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.fillRect(-r * 0.13, -r * 0.82, r * 0.26, r * 0.11);
      ctx.strokeRect(-r * 0.13, -r * 0.82, r * 0.26, r * 0.11);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.24, -r * 0.76);
      ctx.lineTo(r * 0.24, -r * 0.76);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.86, r * 0.075, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, r * 0.042, 0, TWO_PI);
      ctx.fill();

      // 三档/终极禁术外溢金焰刻度
      if (tier >= 3 || ultActive) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.58)';
        ctx.lineWidth = 2.0;
        for (var fi = 0; fi < 12; fi++) {
          var fa = (fi / 12) * TWO_PI + nebulaRot * 0.7;
          ctx.beginPath();
          ctx.moveTo(Math.cos(fa) * r * 1.18, Math.sin(fa) * r * 1.18);
          ctx.lineTo(Math.cos(fa) * r * 1.36, Math.sin(fa) * r * 1.36);
          ctx.stroke();
        }
      }

      // 出场第三幕白金降世柔光闪
      if (entering && enterP > 0.66) {
        var flashA = Math.sin(Math.min(1, (enterP - 0.66) / 0.34) * Math.PI) * 0.65;
        var fg = ctx.createRadialGradient(0, 0, 10, 0, 0, r * 2.1);
        fg.addColorStop(0, 'rgba(255, 255, 255, ' + flashA + ')');
        fg.addColorStop(0.5, 'rgba(253, 224, 71, ' + (flashA * 0.6) + ')');
        fg.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, 0, r * 2.1, 0, TWO_PI);
        ctx.fill();
      }

      ctx.restore();
    }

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

  /* ==================== 8.5 重塑高精度普通小怪（第 1 批已审批） ==================== */

  // 1. 镇魂纸人小鬼 (talisman_sprite)
  function drawMobTalisman(ctx, r, time, hitFlash) {
    var bob = Math.sin(time * 6.5) * 2.5;
    var sway = Math.sin(time * 5.2) * 0.06;
    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(sway);

    // 底部幽青鬼烟拖尾
    var mist = ctx.createRadialGradient(0, r * 0.65, 2, 0, r * 0.72, r * 0.98);
    mist.addColorStop(0, 'rgba(94, 234, 212, 0.38)');
    mist.addColorStop(1, 'rgba(94, 234, 212, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.76, r * 0.88, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();

    // 展开的剪纸宽袖道袍
    var armWave = Math.sin(time * 7.5) * r * 0.08;
    var robeGrad = ctx.createLinearGradient(0, -r * 0.4, 0, r * 0.95);
    if (hitFlash) {
      robeGrad.addColorStop(0, '#ffffff');
      robeGrad.addColorStop(1, '#e2e8f0');
    } else {
      robeGrad.addColorStop(0, '#fef9e7');
      robeGrad.addColorStop(0.55, '#ede4c8');
      robeGrad.addColorStop(1, '#a7bfb4');
    }
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.22);
    ctx.lineTo(-r * 1.14, r * 0.08 + armWave);
    ctx.lineTo(-r * 0.92, r * 0.44 + armWave);
    ctx.lineTo(-r * 0.56, r * 0.26);
    ctx.lineTo(-r * 0.74, r * 0.88);
    ctx.lineTo(-r * 0.36, r * 0.76);
    ctx.lineTo(0, r * 0.94);
    ctx.lineTo(r * 0.36, r * 0.76);
    ctx.lineTo(r * 0.74, r * 0.88);
    ctx.lineTo(r * 0.56, r * 0.26);
    ctx.lineTo(r * 0.92, r * 0.44 - armWave);
    ctx.lineTo(r * 1.14, r * 0.08 - armWave);
    ctx.lineTo(r * 0.42, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 交领青墨滚边 + 红腰带 + 折痕
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = Math.max(1.3, r * 0.065);
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.20);
    ctx.lineTo(0, r * 0.18);
    ctx.lineTo(r * 0.34, -r * 0.20);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-r * 0.50, r * 0.28, r * 1.0, r * 0.12, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.40);
    ctx.lineTo(0, r * 0.88);
    ctx.stroke();

    // 圆滚滚纸人头部
    var headG = ctx.createRadialGradient(-r * 0.14, -r * 0.62, 1.5, 0, -r * 0.52, r * 0.54);
    headG.addColorStop(0, '#ffffff');
    headG.addColorStop(0.7, hitFlash ? '#ffffff' : '#f4eed8');
    headG.addColorStop(1, '#cbd5c0');
    ctx.fillStyle = headG;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.beginPath();
    ctx.arc(0, -r * 0.52, r * 0.50, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 红腮圆点
    ctx.fillStyle = 'rgba(239, 68, 68, 0.68)';
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.38, r * 0.095, 0, TWO_PI);
    ctx.arc(r * 0.32, -r * 0.38, r * 0.095, 0, TWO_PI);
    ctx.fill();

    // 幽绿诡萌双目
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.20, -r * 0.48, r * 0.09, r * 0.115, -0.15, 0, TWO_PI);
    ctx.ellipse(r * 0.20, -r * 0.48, r * 0.09, r * 0.115, 0.15, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#5eead4';
    ctx.beginPath();
    ctx.arc(-r * 0.20, -r * 0.50, r * 0.042, 0, TWO_PI);
    ctx.arc(r * 0.20, -r * 0.50, r * 0.042, 0, TWO_PI);
    ctx.fill();

    // 眉顶微斜飘动朱砂黄符
    ctx.save();
    ctx.translate(r * 0.04, -r * 1.02);
    ctx.rotate(0.14 + Math.sin(time * 8) * 0.08);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.18, -r * 0.16, r * 0.36, r * 0.50, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.09, -r * 0.02); ctx.lineTo(r * 0.09, -r * 0.02);
    ctx.moveTo(0, -r * 0.06); ctx.lineTo(0, r * 0.24);
    ctx.moveTo(-r * 0.10, r * 0.10); ctx.lineTo(r * 0.10, r * 0.15);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // 2. 赤焰丹火小傀 (pill_ember)
  function drawMobPillEmber(ctx, r, time, hitFlash) {
    var bounce = Math.abs(Math.sin(time * 7.2)) * -3.2;
    ctx.save();
    ctx.translate(0, bounce);

    // 背后热浪微光
    var glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.48);
    glow.addColorStop(0, 'rgba(251, 146, 60, 0.38)');
    glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, TWO_PI);
    ctx.fill();

    // 三簇摇曳火焰头冠
    var f1 = Math.sin(time * 11) * r * 0.10;
    var f2 = Math.cos(time * 9.5) * r * 0.08;
    var flameG = ctx.createLinearGradient(0, -r * 1.58, 0, -r * 0.4);
    flameG.addColorStop(0, '#fef08a');
    flameG.addColorStop(0.5, '#f97316');
    flameG.addColorStop(1, '#dc2626');
    ctx.fillStyle = flameG;
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, -r * 0.38);
    ctx.quadraticCurveTo(-r * 0.86 + f2, -r * 1.05, -r * 0.40 + f1, -r * 1.24);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.88, 0 + f1, -r * 1.58);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.90, r * 0.44 - f2, -r * 1.24);
    ctx.quadraticCurveTo(r * 0.86 - f1, -r * 0.98, r * 0.62, -r * 0.38);
    ctx.closePath();
    ctx.fill();

    // 内层白热火芯
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, -r * 0.50);
    ctx.quadraticCurveTo(f1 * 0.5, -r * 1.20, r * 0.26, -r * 0.50);
    ctx.closePath();
    ctx.fill();

    // 拟3D 熔岩丹丸主体
    var bodyG = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.12, 0, r * 0.08, r * 0.96);
    if (hitFlash) {
      bodyG.addColorStop(0, '#ffffff');
      bodyG.addColorStop(1, '#fed7aa');
    } else {
      bodyG.addColorStop(0, '#fde047');
      bodyG.addColorStop(0.32, '#f97316');
      bodyG.addColorStop(0.75, '#b91c1c');
      bodyG.addColorStop(1, '#450a0a');
    }
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#3b0707';
    ctx.lineWidth = Math.max(1.6, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, r * 0.06, r * 0.88, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 焦岩发光裂纹
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.3, r * 0.065);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, r * 0.32); ctx.lineTo(-r * 0.34, r * 0.44); ctx.lineTo(-r * 0.22, r * 0.68);
    ctx.moveTo(r * 0.64, -r * 0.08); ctx.lineTo(r * 0.42, r * 0.18); ctx.lineTo(r * 0.55, r * 0.46);
    ctx.stroke();

    // 两侧悬浮岩火小拳头
    var fistY = Math.sin(time * 9) * r * 0.12;
    [-1, 1].forEach(function (sx) {
      var fx = sx * r * 1.02;
      var fy = r * 0.24 + (sx < 0 ? fistY : -fistY);
      var fg = ctx.createRadialGradient(fx - r * 0.06, fy - r * 0.08, r * 0.04, fx, fy, r * 0.28);
      fg.addColorStop(0, '#fb923c');
      fg.addColorStop(0.6, '#9a3412');
      fg.addColorStop(1, '#450a0a');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#290a04';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.26, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    });

    // 怒气倒八字亮金火眼
    ctx.fillStyle = '#1c0a04';
    ctx.beginPath();
    ctx.moveTo(-r * 0.50, -r * 0.14); ctx.lineTo(-r * 0.10, r * 0.04); ctx.lineTo(-r * 0.44, r * 0.16); ctx.closePath();
    ctx.moveTo(r * 0.50, -r * 0.14); ctx.lineTo(r * 0.10, r * 0.04); ctx.lineTo(r * 0.44, r * 0.16); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-r * 0.32, r * 0.03, r * 0.08, 0, TWO_PI);
    ctx.arc(r * 0.32, r * 0.03, r * 0.08, 0, TWO_PI);
    ctx.fill();

    // 咧嘴锯齿火口
    ctx.fillStyle = '#3b0707';
    ctx.beginPath();
    ctx.moveTo(-r * 0.30, r * 0.30);
    ctx.quadraticCurveTo(0, r * 0.66, r * 0.30, r * 0.30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, r * 0.33);
    ctx.lineTo(-r * 0.12, r * 0.48);
    ctx.lineTo(0, r * 0.36);
    ctx.lineTo(r * 0.12, r * 0.48);
    ctx.lineTo(r * 0.24, r * 0.33);
    ctx.quadraticCurveTo(0, r * 0.56, -r * 0.24, r * 0.33);
    ctx.fill();

    ctx.restore();
  }

  // 3. 古冢断剑灵 (sword_wisp)
  function drawMobSwordWisp(ctx, r, time, hitFlash) {
    var hover = Math.sin(time * 5.8) * 3.5;
    ctx.save();
    ctx.translate(0, hover);

    // 背后斜插的残破青铜断剑
    ctx.save();
    ctx.rotate(-0.68);
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-r * 0.13, -r * 1.48, r * 0.26, r * 0.44, 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.48);
    ctx.quadraticCurveTo(r * 0.32, -r * 1.68, r * 0.46, -r * 1.42 + Math.sin(time * 9) * 2.5);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(-r * 0.48, -r * 1.06, r * 0.96, r * 0.20, 3);
    ctx.fill(); ctx.stroke();
    var bladeG = ctx.createLinearGradient(-r * 0.24, 0, r * 0.24, 0);
    bladeG.addColorStop(0, '#e0f2fe');
    bladeG.addColorStop(0.5, '#38bdf8');
    bladeG.addColorStop(1, '#0284c7');
    ctx.fillStyle = bladeG;
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.20, -r * 0.86);
    ctx.lineTo(r * 0.20, -r * 0.86);
    ctx.lineTo(r * 0.18, r * 1.24);
    ctx.lineTo(r * 0.04, r * 1.06);
    ctx.lineTo(-r * 0.06, r * 1.42);
    ctx.lineTo(-r * 0.20, r * 1.18);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82); ctx.lineTo(0, r * 1.12);
    ctx.stroke();
    ctx.restore();

    // 幽冥青碧剑魂身躯
    var w1 = Math.sin(time * 8.5) * r * 0.12;
    var soulG = ctx.createRadialGradient(-r * 0.18, -r * 0.28, 2, 0, 0, r * 1.02);
    if (hitFlash) {
      soulG.addColorStop(0, '#ffffff');
      soulG.addColorStop(1, '#a7f3d0');
    } else {
      soulG.addColorStop(0, 'rgba(236, 254, 255, 0.96)');
      soulG.addColorStop(0.42, 'rgba(45, 212, 191, 0.94)');
      soulG.addColorStop(0.84, 'rgba(15, 118, 110, 0.92)');
      soulG.addColorStop(1, 'rgba(13, 148, 136, 0.30)');
    }
    ctx.fillStyle = soulG;
    ctx.strokeStyle = '#042f2e';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r * 0.72, Math.PI, 0, false);
    ctx.quadraticCurveTo(r * 0.72, r * 0.42, r * 0.48 + w1, r * 0.88);
    ctx.quadraticCurveTo(r * 0.24, r * 0.54, 0 - w1 * 0.6, r * 1.00);
    ctx.quadraticCurveTo(-r * 0.24, r * 0.54, -r * 0.48 + w1, r * 0.88);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.42, -r * 0.72, -r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 额心菱形青莲剑印
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62); ctx.lineTo(r * 0.10, -r * 0.46);
    ctx.lineTo(0, -r * 0.32); ctx.lineTo(-r * 0.10, -r * 0.46);
    ctx.closePath();
    ctx.fill();

    // 冰蓝锐利剑眼
    ctx.fillStyle = '#042f2e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.20); ctx.lineTo(-r * 0.10, -r * 0.06); ctx.lineTo(-r * 0.36, r * 0.04); ctx.closePath();
    ctx.moveTo(r * 0.44, -r * 0.20); ctx.lineTo(r * 0.10, -r * 0.06); ctx.lineTo(r * 0.36, r * 0.04); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a5f3fc';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.08, r * 0.065, 0, TWO_PI);
    ctx.arc(r * 0.28, -r * 0.08, r * 0.065, 0, TWO_PI);
    ctx.fill();

    // 环绕 2 颗幽蓝鬼火微粒
    for (var i = 0; i < 2; i++) {
      var oa = time * 3.8 + i * Math.PI;
      ctx.fillStyle = 'rgba(103, 232, 249, 0.90)';
      ctx.beginPath();
      ctx.arc(Math.cos(oa) * r * 1.08, Math.sin(oa) * r * 0.46, r * 0.12, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // 4. 九霄紫雷小妖 (thunder_imp)
  function drawMobThunderImp(ctx, r, time, hitFlash) {
    var hop = Math.sin(time * 8) * 2.5;
    ctx.save();
    ctx.translate(0, hop);

    // 背后迷你三连雷鼓环
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(1.5, r * 0.075);
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 1.05, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    var drumAngles = [-Math.PI * 0.82, -Math.PI * 0.5, -Math.PI * 0.18];
    for (var d = 0; d < drumAngles.length; d++) {
      var dx = Math.cos(drumAngles[d]) * r * 1.05;
      var dy = -r * 0.15 + Math.sin(drumAngles[d]) * r * 1.05;
      ctx.fillStyle = '#b91c1c';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(dx, dy, r * 0.22, 0, TWO_PI);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(dx, dy, r * 0.08, 0, TWO_PI);
      ctx.fill();
    }

    // 两侧尖耳
    ctx.fillStyle = hitFlash ? '#ffffff' : '#7e22ce';
    ctx.strokeStyle = '#2e1065';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.18); ctx.lineTo(-r * 1.16, -r * 0.34); ctx.lineTo(-r * 0.76, r * 0.08); ctx.closePath();
    ctx.moveTo(r * 0.72, -r * 0.18); ctx.lineTo(r * 1.16, -r * 0.34); ctx.lineTo(r * 0.76, r * 0.08); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 饱满紫靛粘土小魔身躯
    var bodyG = ctx.createRadialGradient(-r * 0.26, -r * 0.34, r * 0.1, 0, 0, r * 0.95);
    if (hitFlash) {
      bodyG.addColorStop(0, '#ffffff');
      bodyG.addColorStop(1, '#e9d5ff');
    } else {
      bodyG.addColorStop(0, '#d8b4fe');
      bodyG.addColorStop(0.45, '#9333ea');
      bodyG.addColorStop(0.85, '#581c87');
      bodyG.addColorStop(1, '#2e1065');
    }
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = '#1e0836';
    ctx.lineWidth = Math.max(1.6, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.84);
    ctx.bezierCurveTo(r * 0.62, -r * 0.84, r * 0.92, -r * 0.12, r * 0.78, r * 0.54);
    ctx.bezierCurveTo(r * 0.56, r * 0.88, -r * 0.56, r * 0.88, -r * 0.78, r * 0.54);
    ctx.bezierCurveTo(-r * 0.92, -r * 0.12, -r * 0.62, -r * 0.84, 0, -r * 0.84);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 浅紫小肚皮
    ctx.fillStyle = 'rgba(243, 232, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.36, r * 0.44, r * 0.32, 0, 0, TWO_PI);
    ctx.fill();

    // 一对弯曲明黄雷角
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.72);
    ctx.quadraticCurveTo(-r * 0.72, -r * 1.18, -r * 0.42, -r * 1.28);
    ctx.quadraticCurveTo(-r * 0.36, -r * 0.98, -r * 0.16, -r * 0.80);
    ctx.closePath();
    ctx.moveTo(r * 0.38, -r * 0.72);
    ctx.quadraticCurveTo(r * 0.72, -r * 1.18, r * 0.42, -r * 1.28);
    ctx.quadraticCurveTo(r * 0.36, -r * 0.98, r * 0.16, -r * 0.80);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 狡黠亮金大眼 + 小尖牙
    [-1, 1].forEach(function (sx) {
      ctx.fillStyle = '#1e0836';
      ctx.beginPath(); ctx.arc(sx * r * 0.28, -r * 0.14, r * 0.18, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(sx * r * 0.28, -r * 0.14, r * 0.11, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#1e0836';
      ctx.beginPath(); ctx.arc(sx * r * 0.25, -r * 0.14, r * 0.05, 0, TWO_PI); ctx.fill();
    });
    ctx.strokeStyle = '#1e0836';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, r * 0.04, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 0.14); ctx.lineTo(-r * 0.1, r * 0.26); ctx.lineTo(-r * 0.04, r * 0.16); ctx.closePath();
    ctx.moveTo(r * 0.16, r * 0.14); ctx.lineTo(r * 0.1, r * 0.26); ctx.lineTo(r * 0.04, r * 0.16); ctx.closePath();
    ctx.fill();

    // 闪烁金电弧
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.96, r * 0.34); ctx.lineTo(-r * 1.12, r * 0.14); ctx.lineTo(-r * 0.96, r * 0.02);
    ctx.moveTo(r * 0.96, r * 0.32); ctx.lineTo(r * 1.14, r * 0.12); ctx.lineTo(r * 0.96, -r * 0.02);
    ctx.stroke();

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
      drawMobPillEmber(ctx, r, time + (e.id || 0) * 0.37, hitFlash);
    } else if (e.kind === 'sword_wisp') {
      drawMobSwordWisp(ctx, r, time + (e.id || 0) * 0.43, hitFlash);
    } else if (e.kind === 'thunder_imp') {
      drawMobThunderImp(ctx, r, time + (e.id || 0) * 0.51, hitFlash);
    } else {
      drawMobTalisman(ctx, r, time + (e.id || 0) * 0.29, hitFlash);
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
