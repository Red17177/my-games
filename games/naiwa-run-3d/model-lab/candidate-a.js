(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function setTextureSRGB(tex, THREE) {
    if (!tex) return;
    if (THREE.SRGBColorSpace !== undefined && 'colorSpace' in tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
  }

  // =========================================================================
  // 1. 程序化软泥皮肤 / 四肢 / 眼睛 / 火焰 CanvasTexture 生成器
  // =========================================================================

  function createBodySkinTexture(THREE) {
    var w = 1024;
    var h = 1024;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    // 1) 基础竖向奶黄 -> 金黄 -> 暖橘黄柔和渐变
    // Canvas y=0 对应 v=1 (头顶 y=1.95)，y=h 对应 v=0 (胯底 y=0.42)
    var baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0.00, '#FDE97A'); // 头顶清透亮奶黄
    baseGrad.addColorStop(0.16, '#FCDF64'); // 额头脸颊奶黄
    baseGrad.addColorStop(0.35, '#F9D14E'); // 肩颈温润黄
    baseGrad.addColorStop(0.56, '#F4BE37'); // 躯干中段熟奶黄
    baseGrad.addColorStop(0.76, '#EA9F24'); // 下腹圆弧暖橘黄
    baseGrad.addColorStop(0.90, '#DF891B'); // 臀底暖杏橘
    baseGrad.addColorStop(1.00, '#D47A16'); // 胯底深暖橘
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // 2) 轻微肩背高光柔晕，提升盲盒软泥的蓬松体积感
    var shoulderGlow = ctx.createRadialGradient(w * 0.5, h * 0.18, h * 0.02, w * 0.5, h * 0.22, h * 0.36);
    shoulderGlow.addColorStop(0.0, 'rgba(255, 250, 210, 0.28)');
    shoulderGlow.addColorStop(0.6, 'rgba(255, 240, 170, 0.08)');
    shoulderGlow.addColorStop(1.0, 'rgba(255, 240, 170, 0.0)');
    ctx.fillStyle = shoulderGlow;
    ctx.fillRect(0, 0, w, h);

    // 3) 胸腹中央奶白色大椭圆形肚皮 (u = 0.5 为正前方 -Z)
    // 对应身高范围 y ∈ [0.64, 1.33] -> v ∈ [0.144, 0.595] -> cy ∈ [0.405*h, 0.856*h]
    var bx = w * 0.5;
    var by = h * 0.625;
    var brx = w * 0.168; // 横向覆盖正面约 ±60°
    var bry = h * 0.215;

    // 辅助函数：绘制上微窄下饱满的圆润蛋形肚皮路径
    function traceBellyPath(scaleX, scaleY) {
      var rx = brx * scaleX;
      var ry = bry * scaleY;
      ctx.beginPath();
      var steps = 64;
      for (var i = 0; i <= steps; i++) {
        var a = (i / steps) * TWO_PI;
        var sn = Math.sin(a); // -1 顶部, +1 底部
        var cs = Math.cos(a);
        // 上部收窄约 10%，下半部圆润撑宽约 8%
        var pearMod = 1.0 + 0.09 * sn - 0.03 * sn * sn;
        var px = bx + cs * rx * pearMod;
        var py = by + sn * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    // 多层柔和羽化外缘（无硬边，模拟高级软泥喷涂渐变）
    var featherLayers = [
      { s: 1.13, alpha: 0.12, color: '#F8EED8' },
      { s: 1.09, alpha: 0.22, color: '#F8EFE0' },
      { s: 1.05, alpha: 0.36, color: '#F8F0E2' },
      { s: 1.02, alpha: 0.55, color: '#F8F1E3' },
      { s: 0.99, alpha: 0.82, color: '#F7F0E3' }
    ];
    for (var f = 0; f < featherLayers.length; f++) {
      ctx.save();
      traceBellyPath(featherLayers[f].s, featherLayers[f].s);
      ctx.globalAlpha = featherLayers[f].alpha;
      ctx.fillStyle = featherLayers[f].color;
      ctx.fill();
      ctx.restore();
    }

    // 肚皮本体带极柔暖白 -> 下缘浅暖米渐变
    ctx.save();
    traceBellyPath(0.97, 0.97);
    var bellyGrad = ctx.createLinearGradient(bx, by - bry, bx, by + bry);
    bellyGrad.addColorStop(0.00, '#FAF4E8');
    bellyGrad.addColorStop(0.45, '#F6EEDF');
    bellyGrad.addColorStop(0.82, '#EFE2CC');
    bellyGrad.addColorStop(1.00, '#E7D5B9');
    ctx.fillStyle = bellyGrad;
    ctx.fill();
    ctx.restore();

    // 4) 极其细腻的哑光粘土微颗粒层（低对比度，贴近看有盲盒绒面感）
    ctx.save();
    var seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var n = 0; n < 9000; n++) {
      var nx = rand() * w;
      var ny = rand() * h;
      var nr = 0.6 + rand() * 1.4;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,245,0.028)' : 'rgba(160,110,40,0.025)';
      ctx.fillRect(nx, ny, nr, nr);
    }
    ctx.restore();

    var tex = new THREE.CanvasTexture(canvas);
    setTextureSRGB(tex, THREE);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createClayBumpTexture(THREE) {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var data = img.data;
    var seed = 4242;
    function rand() {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var i = 0; i < data.length; i += 4) {
      var v = Math.floor(118 + rand() * 20);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.needsUpdate = true;
    return tex;
  }

  // 四肢渐变贴图：上部奶黄/暖黄 -> 末梢自然过渡深橄榄棕
  function createLimbGradientTexture(THREE, stops) {
    var w = 64;
    var h = 256;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    // y=0 为顶部 (v=1 肢体根部)，y=h 为底部 (v=0 肢体末端)
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    for (var i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    var tex = new THREE.CanvasTexture(canvas);
    setTextureSRGB(tex, THREE);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // 翠绿眼圈渐变贴图
  function createEyeRingTexture(THREE) {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var cx = size * 0.5;
    var cy = size * 0.5;
    var grad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.5);
    grad.addColorStop(0.00, '#8EE071');
    grad.addColorStop(0.55, '#72C85B');
    grad.addColorStop(0.84, '#56A948');
    grad.addColorStop(1.00, '#3F8637');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    var tex = new THREE.CanvasTexture(canvas);
    setTextureSRGB(tex, THREE);
    tex.needsUpdate = true;
    return tex;
  }

  // 暴走地面橙黄火焰光带贴图
  function createFlameTrailTexture(THREE) {
    var w = 256;
    var h = 512;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    // 纵向：y=0 为脚底前端（最亮最集中），y=h 为拖尾后端（柔和消散）
    var vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.00, 'rgba(255, 250, 195, 0.98)');
    vGrad.addColorStop(0.14, 'rgba(255, 205, 55, 0.95)');
    vGrad.addColorStop(0.45, 'rgba(255, 130, 18, 0.78)');
    vGrad.addColorStop(0.78, 'rgba(235, 72, 10, 0.36)');
    vGrad.addColorStop(1.00, 'rgba(210, 45, 5, 0.0)');

    // 绘制多层波动火舌剪影
    ctx.save();
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    var steps = 40;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var halfW = w * (0.34 * Math.pow(1 - t * 0.78, 0.65)) * (0.85 + 0.15 * Math.sin(t * 22));
      ctx.lineTo(w * 0.5 + halfW, t * h);
    }
    for (var j = steps; j >= 0; j--) {
      var t2 = j / steps;
      var halfW2 = w * (0.34 * Math.pow(1 - t2 * 0.78, 0.65)) * (0.85 + 0.15 * Math.cos(t2 * 19 + 1.2));
      ctx.lineTo(w * 0.5 - halfW2, t2 * h);
    }
    ctx.closePath();
    ctx.shadowColor = 'rgba(255, 145, 20, 0.9)';
    ctx.shadowBlur = 24;
    ctx.fill();

    // 亮白金黄内芯
    var coreGrad = ctx.createLinearGradient(0, 0, 0, h * 0.75);
    coreGrad.addColorStop(0.00, 'rgba(255, 255, 235, 1.0)');
    coreGrad.addColorStop(0.25, 'rgba(255, 232, 120, 0.88)');
    coreGrad.addColorStop(0.65, 'rgba(255, 165, 35, 0.32)');
    coreGrad.addColorStop(1.00, 'rgba(255, 120, 10, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.24, w * 0.13, h * 0.24, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    var tex = new THREE.CanvasTexture(canvas);
    setTextureSRGB(tex, THREE);
    tex.needsUpdate = true;
    return tex;
  }

  function createSparkTexture(THREE) {
    var size = 64;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255, 255, 225, 1)');
    g.addColorStop(0.35, 'rgba(255, 195, 50, 0.9)');
    g.addColorStop(0.75, 'rgba(255, 95, 12, 0.35)');
    g.addColorStop(1.0, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    var tex = new THREE.CanvasTexture(canvas);
    setTextureSRGB(tex, THREE);
    tex.needsUpdate = true;
    return tex;
  }

  // =========================================================================
  // 2. 躯干一体梨形轮廓函数与高分段 LatheGeometry 雕刻
  // =========================================================================

  var BODY_Y_MIN = 0.43;
  var BODY_Y_MAX = 1.95;

  // 控制点 (radius, y) 定义经典圆润梨形侧面主骨架
  var BODY_PROFILE_CONTROL = [
    [0.000, 0.430],
    [0.145, 0.442],
    [0.270, 0.478],
    [0.372, 0.545],
    [0.442, 0.650],
    [0.482, 0.785],
    [0.488, 0.920],
    [0.464, 1.065],
    [0.415, 1.210],
    [0.346, 1.355],
    [0.282, 1.500],
    [0.242, 1.635],
    [0.222, 1.750],
    [0.188, 1.845],
    [0.126, 1.912],
    [0.058, 1.942],
    [0.000, 1.950]
  ];

  // 对给定基础顶点 (x, y, z) 施加非对称梨形雕刻：前凸大圆肚 + 圆润小翘臀 + 微前探小头吻
  function sculptBodyVertex(x, y, z) {
    var r = Math.sqrt(x * x + z * z);
    if (r < 1e-6) {
      // 极点中心随高度微前移，防止头顶/胯底拉扯
      var headShiftPole = smoothstep(1.48, 1.86, y) * 0.022;
      return { x: x, y: y, z: z - headShiftPole };
    }

    var dirZ = z / r; // -1 为正前方 (-Z)，+1 为正后方 (+Z)
    var front = Math.max(0, -dirZ);
    var back = Math.max(0, dirZ);

    // 1) 正面标志性前凸大圆肚皮 (峰值在 y ≈ 0.87)
    var bellyUp = smoothstep(0.45, 0.84, y);
    var bellyDown = 1.0 - smoothstep(0.90, 1.48, y);
    var bellyEnv = bellyUp * bellyDown;
    var bellyBulge = 0.175 * bellyEnv * Math.pow(front, 1.32);

    // 肚皮微微受重力饱满微坠
    var bellySagY = -0.018 * bellyEnv * Math.pow(front, 1.6);

    // 2) 后背浑圆小屁股弧线 (峰值在 y ≈ 0.78)
    var buttEnv = smoothstep(0.45, 0.74, y) * (1.0 - smoothstep(0.82, 1.32, y));
    var buttBulge = 0.058 * buttEnv * Math.pow(back, 1.45);

    // 3) 头部微前探 + 吻部轻微前凸 (还原侧面小青蛙嘴吻线条)
    var headShift = smoothstep(1.44, 1.80, y) * 0.024;
    var snoutEnv = smoothstep(1.56, 1.67, y) * (1.0 - smoothstep(1.70, 1.84, y));
    var snoutBulge = 0.036 * snoutEnv * Math.pow(front, 2.2);

    // 4) 额头到头顶微圆润收束，让正面头部显得饱满乖巧
    var lateralScale = 1.0 + 0.035 * bellyEnv - 0.04 * smoothstep(1.58, 1.88, y);

    var nx = x * lateralScale;
    var ny = y + bellySagY;
    var nz = z - bellyBulge + buttBulge - headShift - snoutBulge;

    return { x: nx, y: ny, z: nz };
  }

  // 查询躯干表面在某高度 y、某方位角 theta (theta=0 为正前 -Z，正值向右侧 +X，负值向左侧 -X) 的精确点与外法线
  function sampleBodySurface(THREE, profileCurve, yTarget, thetaFromFront) {
    // 通过二分查找轮廓曲线上 y 最接近 yTarget 的基础半径
    var lo = 0;
    var hi = 1;
    var pt = new THREE.Vector2();
    for (var i = 0; i < 18; i++) {
      var mid = (lo + hi) * 0.5;
      profileCurve.getPoint(mid, pt);
      if (pt.y < yTarget) lo = mid;
      else hi = mid;
    }
    var r = pt.x;
    var y = pt.y;
    var bx = r * Math.sin(thetaFromFront);
    var bz = -r * Math.cos(thetaFromFront);
    var p0 = sculptBodyVertex(bx, y, bz);

    // 数值偏导估算精确表面外法线
    var epsA = 0.015;
    var pA = sculptBodyVertex(
      r * Math.sin(thetaFromFront + epsA),
      y,
      -r * Math.cos(thetaFromFront + epsA)
    );
    var midUp = clamp((lo + hi) * 0.5 + 0.01, 0, 1);
    var ptUp = profileCurve.getPoint(midUp);
    var pY = sculptBodyVertex(
      ptUp.x * Math.sin(thetaFromFront),
      ptUp.y,
      -ptUp.x * Math.cos(thetaFromFront)
    );

    var vA = new THREE.Vector3(pA.x - p0.x, pA.y - p0.y, pA.z - p0.z);
    var vY = new THREE.Vector3(pY.x - p0.x, pY.y - p0.y, pY.z - p0.z);
    // theta 增加是从 -Z 转向 +X（逆时针俯视），vA × vY 指向外侧
    var normal = new THREE.Vector3().crossVectors(vA, vY).normalize();
    if (normal.x * p0.x + normal.z * p0.z < 0) normal.negate();

    return {
      position: new THREE.Vector3(p0.x, p0.y, p0.z),
      normal: normal
    };
  }

  function createBodyGeometry(THREE) {
    var ctrl = [];
    for (var i = 0; i < BODY_PROFILE_CONTROL.length; i++) {
      ctrl.push(new THREE.Vector2(BODY_PROFILE_CONTROL[i][0], BODY_PROFILE_CONTROL[i][1]));
    }
    var curve = new THREE.SplineCurve(ctrl);
    var sampled = curve.getPoints(64);
    // 确保首尾半径精准为 0，闭合无缝
    sampled[0].x = 0;
    sampled[0].y = BODY_Y_MIN;
    sampled[sampled.length - 1].x = 0;
    sampled[sampled.length - 1].y = BODY_Y_MAX;

    var radialSegs = 64;
    var geo = new THREE.LatheGeometry(sampled, radialSegs);

    var pos = geo.attributes.position;
    var uv = geo.attributes.uv;
    var ySpan = BODY_Y_MAX - BODY_Y_MIN;

    for (var k = 0; k < pos.count; k++) {
      var vx = pos.getX(k);
      var vy = pos.getY(k);
      var vz = pos.getZ(k);
      var sculpted = sculptBodyVertex(vx, vy, vz);
      pos.setXYZ(k, sculpted.x, sculpted.y, sculpted.z);
      // 线性身高 UV，确保奶白大椭圆形肚皮坐标精准不扭曲
      var vCoord = clamp((vy - BODY_Y_MIN) / ySpan, 0, 1);
      uv.setY(k, vCoord);
    }

    pos.needsUpdate = true;
    uv.needsUpdate = true;
    geo.computeVertexNormals();

    return { geometry: geo, profileCurve: curve };
  }

  // 自定义有机软泥锥形胶囊（兼容 Three.js r128，两端圆润半球收口，无棱角）
  // 原点在顶部圆球中心 (0, 0, 0)，向下延伸至 (0, -length, 0)
  function createOrganicLimbGeometry(THREE, rTop, rBottom, length, radialSegs) {
    var pts = [];
    var capSteps = 8;
    // 底部圆帽 (从 -length - rBottom 到 -length)
    for (var i = 0; i <= capSteps; i++) {
      var a = -Math.PI * 0.5 + (i / capSteps) * Math.PI * 0.5;
      pts.push(new THREE.Vector2(
        Math.max(0, Math.cos(a) * rBottom),
        -length + Math.sin(a) * rBottom
      ));
    }
    // 中段微胖柔弧
    var midSteps = 10;
    for (var m = 1; m < midSteps; m++) {
      var t = m / midSteps; // 0 在下，1 在上
      var bulge = Math.sin(t * Math.PI) * 0.008;
      pts.push(new THREE.Vector2(
        lerp(rBottom, rTop, t) + bulge,
        lerp(-length, 0, t)
      ));
    }
    // 顶部圆帽 (从 0 到 +rTop)
    for (var j = 0; j <= capSteps; j++) {
      var b = (j / capSteps) * Math.PI * 0.5;
      pts.push(new THREE.Vector2(
        Math.max(0, Math.cos(b) * rTop),
        Math.sin(b) * rTop
      ));
    }

    var geo = new THREE.LatheGeometry(pts, radialSegs || 24);
    var pos = geo.attributes.position;
    var uv = geo.attributes.uv;
    var yMin = -length - rBottom;
    var yMax = rTop;
    var span = yMax - yMin;
    for (var k = 0; k < pos.count; k++) {
      var vy = pos.getY(k);
      uv.setY(k, clamp((vy - yMin) / span, 0, 1));
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 创建单根圆润趾头/手指（原点在根部，向前沿 -Z 延伸，或旋转复用）
  function createToeGeometry(THREE, length, rBase, rTip) {
    var geo = createOrganicLimbGeometry(THREE, rBase, rTip, length, 16);
    // 默认沿 -Y 向下，绕 X 旋转 +90° 使其沿 -Z 向前伸出（严格对齐前进方向与蹼膜）
    geo.rotateX(Math.PI * 0.5);
    // 脚趾略微压扁（底平顶圆），贴地更稳
    geo.scale(1.0, 0.62, 1.0);
    geo.computeVertexNormals();
    return geo;
  }

  // 鸭掌蹼膜：在两根张开的脚趾之间铺设贴地软薄蛙蹼
  function createWebMesh(THREE, angle1, len1, angle2, len2, mat) {
    var shape = new THREE.Shape();
    // Shape 在 XY 平面，稍后 rotateX(-PI/2) -> (x, y) 映射到 (x, 0, -y)
    var x0 = 0, y0 = 0.015;
    var x1 = Math.sin(angle1) * len1 * 0.80;
    var y1 = Math.cos(angle1) * len1 * 0.80;
    var x2 = Math.sin(angle2) * len2 * 0.80;
    var y2 = Math.cos(angle2) * len2 * 0.80;
    var midA = (angle1 + angle2) * 0.5;
    var midR = Math.min(len1, len2) * 0.60;
    var xm = Math.sin(midA) * midR;
    var ym = Math.cos(midA) * midR;

    shape.moveTo(x0, y0);
    shape.lineTo(x1, y1);
    shape.quadraticCurveTo(xm, ym, x2, y2);
    shape.closePath();

    var extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2
    });
    extrudeGeo.rotateX(-Math.PI * 0.5);
    var mesh = new THREE.Mesh(extrudeGeo, mat);
    mesh.position.y = 0.006;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // =========================================================================
  // 3. 五官组件：翠绿高光大眼 + 双表情嘴部（淡笑 / 暴走狂笑）
  // =========================================================================

  function createEyeUnit(THREE, sideSign, profileCurve, mats) {
    // sideSign: -1 左眼 (-X), +1 右眼 (+X)
    var theta = sideSign * 0.50; // 约 ±28.6°，正面和侧面都清晰可见微凸大眼
    var eyeY = 1.755;
    var surf = sampleBodySurface(THREE, profileCurve, eyeY, theta);

    var eyeRoot = new THREE.Group();
    eyeRoot.name = sideSign < 0 ? 'eyeL' : 'eyeR';
    eyeRoot.position.copy(surf.position);

    // 令眼部局部 +Z 朝向表面外法线，同时略微向前(-Z)转正一点，让正面凝视更有神
    var lookDir = surf.normal.clone();
    lookDir.z -= 0.42;
    lookDir.y += 0.05;
    lookDir.normalize();
    var target = surf.position.clone().add(lookDir);
    eyeRoot.lookAt(target);
    // 稍微向内嵌入一点点，与头皮圆滑衔接
    eyeRoot.position.addScaledVector(lookDir, -0.010);

    var blinkGroup = new THREE.Group();
    eyeRoot.add(blinkGroup);

    // 1) 微凸翠绿眼圈
    var ringGeo = new THREE.SphereGeometry(0.068, 28, 20);
    ringGeo.scale(1.0, 1.06, 0.54);
    var ringMesh = new THREE.Mesh(ringGeo, mats.eyeRing);
    ringMesh.castShadow = true;
    blinkGroup.add(ringMesh);

    // 2) 高光泽漆黑大瞳孔
    var pupilGeo = new THREE.SphereGeometry(0.045, 24, 18);
    pupilGeo.scale(0.96, 1.02, 0.55);
    var pupilMesh = new THREE.Mesh(pupilGeo, mats.eyePupil);
    pupilMesh.position.set(-sideSign * 0.004, 0.002, 0.022);
    blinkGroup.add(pupilMesh);

    // 3) 水灵灵白色高光点（主高光 + 副高光）
    var hi1Geo = new THREE.SphereGeometry(0.0135, 14, 12);
    hi1Geo.scale(1.0, 1.0, 0.45);
    var hi1 = new THREE.Mesh(hi1Geo, mats.eyeHighlight);
    hi1.position.set(-0.016, 0.018, 0.045);
    blinkGroup.add(hi1);

    var hi2Geo = new THREE.SphereGeometry(0.0058, 10, 10);
    hi2Geo.scale(1.0, 1.0, 0.45);
    var hi2 = new THREE.Mesh(hi2Geo, mats.eyeHighlightSoft);
    hi2.position.set(0.016, -0.015, 0.043);
    blinkGroup.add(hi2);

    // 4) 眨眼用同色奶黄软眼睑罩（平时缩起隐藏，眨眼时柔和合拢于局部 +Z 眼前）
    var lidGeo = new THREE.SphereGeometry(0.072, 22, 14, 0, TWO_PI, 0, Math.PI * 0.56);
    lidGeo.scale(1.02, 1.06, 0.58);
    var lidMesh = new THREE.Mesh(lidGeo, mats.eyelid);
    lidMesh.rotation.x = Math.PI * 0.5;
    lidMesh.scale.set(1, 0.001, 1);
    lidMesh.visible = false;
    eyeRoot.add(lidMesh);

    return {
      group: eyeRoot,
      blinkGroup: blinkGroup,
      lidMesh: lidMesh,
      ringMesh: ringMesh,
      pupilMesh: pupilMesh
    };
  }

  function createMouthRig(THREE, profileCurve, mats) {
    var mouthRoot = new THREE.Group();
    mouthRoot.name = 'mouthRoot';

    // --- A. 俏皮淡笑小嘴 (normal) ---
    var normalGroup = new THREE.Group();
    normalGroup.name = 'mouthNormal';
    var smilePts = [];
    var smileSamples = 16;
    for (var i = 0; i <= smileSamples; i++) {
      var t = (i / smileSamples) * 2 - 1; // -1 到 +1
      var theta = t * 0.34;
      // 柔和弯弧，两端微微翘起
      var y = 1.662 + 0.016 * (t * t);
      var s = sampleBodySurface(THREE, profileCurve, y, theta);
      var p = s.position.clone().addScaledVector(s.normal, 0.0045);
      smilePts.push(p);
    }
    var smileCurve = new THREE.CatmullRomCurve3(smilePts);
    var smileGeo = new THREE.TubeGeometry(smileCurve, 28, 0.0068, 10, false);
    // 让嘴角两端自然尖细过渡
    var sPos = smileGeo.attributes.position;
    var radialSegs = 10;
    var tubSegs = 28;
    for (var ti = 0; ti <= tubSegs; ti++) {
      var u = ti / tubSegs;
      var center = smileCurve.getPoint(u);
      var edgeFade = Math.sin(u * Math.PI);
      var radScale = 0.28 + 0.72 * Math.pow(edgeFade, 0.45);
      for (var ri = 0; ri <= radialSegs; ri++) {
        var idx = ti * (radialSegs + 1) + ri;
        if (idx < sPos.count) {
          var vx = sPos.getX(idx);
          var vy = sPos.getY(idx);
          var vz = sPos.getZ(idx);
          sPos.setXYZ(
            idx,
            center.x + (vx - center.x) * radScale,
            center.y + (vy - center.y) * radScale,
            center.z + (vz - center.z) * radScale
          );
        }
      }
    }
    sPos.needsUpdate = true;
    smileGeo.computeVertexNormals();
    var smileMesh = new THREE.Mesh(smileGeo, mats.mouthLine);
    normalGroup.add(smileMesh);

    // --- B. 暴走张大嘴巴狂笑造型 (frenzy：暗红口腔 + 洁白上牙 + 粉嫩舌头) ---
    var frenzyGroup = new THREE.Group();
    frenzyGroup.name = 'mouthFrenzy';

    var centerSurf = sampleBodySurface(THREE, profileCurve, 1.648, 0);
    frenzyGroup.position.copy(centerSurf.position).addScaledVector(centerSurf.normal, 0.006);
    var mouthLook = centerSurf.position.clone().add(new THREE.Vector3(0, -0.05, -1));
    frenzyGroup.lookAt(mouthLook);

    // 口腔外轮廓（宽大圆润的开心“D”形大嘴，弯曲贴合面颊）
    var cavityGeo = new THREE.SphereGeometry(0.088, 28, 22);
    cavityGeo.scale(1.18, 0.84, 0.48);
    // 压平上缘做出经典张嘴大笑轮廓
    var cPos = cavityGeo.attributes.position;
    for (var ci = 0; ci < cPos.count; ci++) {
      var cx = cPos.getX(ci);
      var cy = cPos.getY(ci);
      var cz = cPos.getZ(ci);
      if (cy > 0.025) {
        cy = 0.025 + (cy - 0.025) * 0.45;
      }
      // 随横向 x 轻微向后弯曲贴合脸部圆柱面
      cz -= cx * cx * 1.9;
      cPos.setXYZ(ci, cx, cy, cz);
    }
    cPos.needsUpdate = true;
    cavityGeo.computeVertexNormals();
    var cavityMesh = new THREE.Mesh(cavityGeo, mats.mouthCavity);
    cavityMesh.position.set(0, -0.006, -0.016);
    frenzyGroup.add(cavityMesh);

    // 柔润深红嘴唇边圈
    var rimPts = [];
    var rimCount = 28;
    for (var rIdx = 0; rIdx < rimCount; rIdx++) {
      var ang = (rIdx / rimCount) * TWO_PI;
      var rx = Math.cos(ang) * 0.104;
      var ry = Math.sin(ang) * 0.068;
      if (ry > 0.026) ry = 0.026 + (ry - 0.026) * 0.35;
      var rz = 0.022 - rx * rx * 2.1;
      rimPts.push(new THREE.Vector3(rx, ry - 0.005, rz));
    }
    var rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
    var rimGeo = new THREE.TubeGeometry(rimCurve, 36, 0.0085, 10, true);
    var rimMesh = new THREE.Mesh(rimGeo, mats.mouthRim);
    frenzyGroup.add(rimMesh);

    // 洁白上牙排（5 颗圆润可爱小贝齿弧形排布）
    var teethGroup = new THREE.Group();
    var toothGeo = new THREE.SphereGeometry(0.017, 14, 12);
    toothGeo.scale(1.12, 1.15, 0.55);
    var toothOffsets = [-0.062, -0.031, 0.0, 0.031, 0.062];
    for (var ti2 = 0; ti2 < toothOffsets.length; ti2++) {
      var tx = toothOffsets[ti2];
      var tooth = new THREE.Mesh(toothGeo, mats.teeth);
      var tz = 0.021 - tx * tx * 2.1;
      var ty = 0.022 - Math.abs(tx) * 0.07;
      tooth.position.set(tx, ty, tz);
      tooth.rotation.y = -tx * 3.8;
      teethGroup.add(tooth);
    }
    frenzyGroup.add(teethGroup);

    // 粉嫩微翘软舌头（双瓣圆润心形软舌）
    var tongueGroup = new THREE.Group();
    var tongueLobeGeo = new THREE.SphereGeometry(0.034, 18, 14);
    tongueLobeGeo.scale(1.15, 0.62, 0.90);
    var tL = new THREE.Mesh(tongueLobeGeo, mats.tongue);
    tL.position.set(-0.021, -0.042, 0.016);
    tL.rotation.x = 0.25;
    tL.rotation.z = 0.14;
    var tR = new THREE.Mesh(tongueLobeGeo, mats.tongue);
    tR.position.set(0.021, -0.042, 0.016);
    tR.rotation.x = 0.25;
    tR.rotation.z = -0.14;
    tongueGroup.add(tL, tR);
    frenzyGroup.add(tongueGroup);

    frenzyGroup.visible = false;
    mouthRoot.add(normalGroup);
    mouthRoot.add(frenzyGroup);

    return {
      root: mouthRoot,
      normalGroup: normalGroup,
      frenzyGroup: frenzyGroup,
      tongueGroup: tongueGroup
    };
  }

  // =========================================================================
  // 4. 手臂与短粗鸭掌双腿构建
  // =========================================================================

  function createArmAssembly(THREE, sideSign, mats) {
    // sideSign: -1 左臂 (-X), +1 右臂 (+X)
    var shoulderPivot = new THREE.Group();
    shoulderPivot.name = sideSign < 0 ? 'shoulderL' : 'shoulderR';
    shoulderPivot.position.set(sideSign * 0.355, 1.245, -0.015);

    // 肩部融合圆球
    var shoulderCapGeo = new THREE.SphereGeometry(0.116, 22, 18);
    var shoulderCap = new THREE.Mesh(shoulderCapGeo, mats.upperArm);
    shoulderCap.scale.set(0.96, 1.05, 0.96);
    shoulderCap.castShadow = true;
    shoulderCap.receiveShadow = true;
    shoulderPivot.add(shoulderCap);

    // 上臂（圆润短胖）
    var upperArmLen = 0.245;
    var upperArmGeo = createOrganicLimbGeometry(THREE, 0.108, 0.088, upperArmLen, 24);
    var upperArmMesh = new THREE.Mesh(upperArmGeo, mats.upperArm);
    upperArmMesh.castShadow = true;
    upperArmMesh.receiveShadow = true;
    shoulderPivot.add(upperArmMesh);

    // 骨骼挂点 armL / armR（位于上臂中段外侧，适合挂载袖章/护肩/长袖）
    var armAnchor = new THREE.Group();
    armAnchor.name = sideSign < 0 ? 'anchor_armL' : 'anchor_armR';
    armAnchor.position.set(0, -upperArmLen * 0.5, 0);
    shoulderPivot.add(armAnchor);

    // 肘关节
    var elbowPivot = new THREE.Group();
    elbowPivot.name = sideSign < 0 ? 'elbowL' : 'elbowR';
    elbowPivot.position.set(0, -upperArmLen, 0);
    shoulderPivot.add(elbowPivot);

    // 前臂（从奶黄平滑过渡至手腕深橄榄棕）
    var forearmLen = 0.225;
    var forearmGeo = createOrganicLimbGeometry(THREE, 0.086, 0.068, forearmLen, 24);
    var forearmMesh = new THREE.Mesh(forearmGeo, mats.forearm);
    forearmMesh.castShadow = true;
    forearmMesh.receiveShadow = true;
    elbowPivot.add(forearmMesh);

    // 手掌与手部挂点 handL / handR
    var handPivot = new THREE.Group();
    handPivot.name = sideSign < 0 ? 'anchor_handL' : 'anchor_handR';
    handPivot.position.set(0, -forearmLen, 0);
    elbowPivot.add(handPivot);

    // 圆胖小蛙手掌
    var palmGeo = new THREE.SphereGeometry(0.068, 20, 16);
    palmGeo.scale(0.84, 1.06, 0.72);
    var palmMesh = new THREE.Mesh(palmGeo, mats.handDark);
    palmMesh.position.set(0, -0.025, -0.005);
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;
    handPivot.add(palmMesh);

    // 3 根圆润短手指 + 1 根内侧小拇指（自然微内扣）
    var fingerGeo = createOrganicLimbGeometry(THREE, 0.024, 0.017, 0.056, 12);
    var fingerSpecs = [
      { x: -sideSign * 0.036, y: -0.038, z: -0.022, rx: 0.22, rz: -sideSign * 0.34, s: 0.88 }, // 拇指内偏
      { x: -sideSign * 0.014, y: -0.058, z: -0.016, rx: 0.16, rz: -sideSign * 0.10, s: 1.02 },
      { x: sideSign * 0.014, y: -0.060, z: -0.008, rx: 0.12, rz: sideSign * 0.08, s: 1.00 },
      { x: sideSign * 0.036, y: -0.050, z: 0.004, rx: 0.08, rz: sideSign * 0.25, s: 0.85 }
    ];
    for (var f = 0; f < fingerSpecs.length; f++) {
      var sp = fingerSpecs[f];
      var fMesh = new THREE.Mesh(fingerGeo, mats.handTip);
      fMesh.position.set(sp.x, sp.y, sp.z);
      fMesh.rotation.set(sp.rx, 0, sp.rz);
      fMesh.scale.setScalar(sp.s);
      fMesh.castShadow = true;
      handPivot.add(fMesh);
    }

    return {
      shoulderPivot: shoulderPivot,
      elbowPivot: elbowPivot,
      handPivot: handPivot,
      armAnchor: armAnchor,
      upperArmMesh: upperArmMesh,
      forearmMesh: forearmMesh,
      palmMesh: palmMesh
    };
  }

  function createLegAssembly(THREE, sideSign, mats) {
    // sideSign: -1 左腿 (-X), +1 右腿 (+X)
    // 严格校验 y=0 贴地：hipY(0.495) - thighLen(0.225) - shinLen(0.210) = ankleY(0.060)
    // 脚底厚 0.060 -> 脚底最下端严格 y = 0.000
    var hipPivot = new THREE.Group();
    hipPivot.name = sideSign < 0 ? 'hipL' : 'hipR';
    hipPivot.position.set(sideSign * 0.212, 0.495, -0.008);

    // 大腿（上粗嵌入暖橘臀底，下收至膝盖）
    var thighLen = 0.225;
    var thighGeo = createOrganicLimbGeometry(THREE, 0.142, 0.090, thighLen, 24);
    var thighMesh = new THREE.Mesh(thighGeo, mats.thigh);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    hipPivot.add(thighMesh);

    // 骨骼挂点 legL / legR（位于大腿中段，便于挂短裤/绑腿）
    var legAnchor = new THREE.Group();
    legAnchor.name = sideSign < 0 ? 'anchor_legL' : 'anchor_legR';
    legAnchor.position.set(0, -thighLen * 0.5, 0);
    hipPivot.add(legAnchor);

    // 膝盖关节
    var kneePivot = new THREE.Group();
    kneePivot.name = sideSign < 0 ? 'kneeL' : 'kneeR';
    kneePivot.position.set(0, -thighLen, 0);
    hipPivot.add(kneePivot);

    // 小腿（从暖黄自然过渡至脚踝深橄榄棕）
    var shinLen = 0.210;
    var shinGeo = createOrganicLimbGeometry(THREE, 0.088, 0.056, shinLen, 22);
    var shinMesh = new THREE.Mesh(shinGeo, mats.shin);
    shinMesh.castShadow = true;
    shinMesh.receiveShadow = true;
    kneePivot.add(shinMesh);

    // 脚踝关节（此时站立高度 y = 0.060）
    var anklePivot = new THREE.Group();
    anklePivot.name = sideSign < 0 ? 'ankleL' : 'ankleR';
    anklePivot.position.set(0, -shinLen, 0);
    kneePivot.add(anklePivot);

    // 脚掌组件（内部局部 y = -0.060 为严格地面 y = 0.000）
    var footGroup = new THREE.Group();
    footGroup.name = sideSign < 0 ? 'footMeshGroupL' : 'footMeshGroupR';
    // 微微外八（约 8°），更还原参考三视图自然站姿
    footGroup.rotation.y = -sideSign * 0.14;
    anklePivot.add(footGroup);

    // 挂点 footL / footR（位于脚背中央，用于穿鞋/袜子/拖鞋）
    var footAnchor = new THREE.Group();
    footAnchor.name = sideSign < 0 ? 'anchor_footL' : 'anchor_footR';
    footAnchor.position.set(0, -0.025, -0.065);
    footGroup.add(footAnchor);

    // 1) 圆润脚踝与脚跟厚垫（底面刚好在 y = -0.060）
    var heelGeo = new THREE.SphereGeometry(0.064, 20, 14);
    heelGeo.scale(1.02, 0.62, 1.32);
    var heelMesh = new THREE.Mesh(heelGeo, mats.footMain);
    heelMesh.position.set(0, -0.020, -0.018);
    heelMesh.castShadow = true;
    heelMesh.receiveShadow = true;
    footGroup.add(heelMesh);

    // 平贴底垫（确保脚底板在 y = -0.060 平稳着地）
    var soleGeo = new THREE.CylinderGeometry(0.058, 0.066, 0.024, 18);
    var soleMesh = new THREE.Mesh(soleGeo, mats.footDark);
    soleMesh.position.set(0, -0.048, -0.025);
    soleMesh.scale.set(1.05, 1.0, 1.38);
    soleMesh.castShadow = true;
    soleMesh.receiveShadow = true;
    footGroup.add(soleMesh);

    // 2) 三根鸭掌状圆润脚趾（中趾最长向前，内外两趾张开）
    var toeCenterLen = 0.215;
    var toeInnerLen = 0.185;
    var toeOuterLen = 0.180;
    var angleInner = -sideSign * 0.44;
    var angleOuter = sideSign * 0.48;

    var toeCenterGeo = createToeGeometry(THREE, toeCenterLen, 0.036, 0.021);
    var toeCenter = new THREE.Mesh(toeCenterGeo, mats.footDark);
    toeCenter.position.set(0, -0.044, -0.035);
    toeCenter.castShadow = true;
    toeCenter.receiveShadow = true;
    footGroup.add(toeCenter);

    var toeInnerGeo = createToeGeometry(THREE, toeInnerLen, 0.033, 0.019);
    var toeInner = new THREE.Mesh(toeInnerGeo, mats.footDark);
    toeInner.position.set(-sideSign * 0.024, -0.045, -0.028);
    toeInner.rotation.y = -angleInner;
    toeInner.castShadow = true;
    toeInner.receiveShadow = true;
    footGroup.add(toeInner);

    var toeOuterGeo = createToeGeometry(THREE, toeOuterLen, 0.032, 0.018);
    var toeOuter = new THREE.Mesh(toeOuterGeo, mats.footDark);
    toeOuter.position.set(sideSign * 0.026, -0.045, -0.024);
    toeOuter.rotation.y = -angleOuter;
    toeOuter.castShadow = true;
    toeOuter.receiveShadow = true;
    footGroup.add(toeOuter);

    // 3) 趾间浅蛙蹼膜（贴合 y ≈ -0.056）
    var webHolder = new THREE.Group();
    webHolder.position.set(0, -0.060, -0.032);
    var web1 = createWebMesh(THREE, angleInner, toeInnerLen, 0, toeCenterLen, mats.footWeb);
    var web2 = createWebMesh(THREE, 0, toeCenterLen, angleOuter, toeOuterLen, mats.footWeb);
    webHolder.add(web1, web2);
    footGroup.add(webHolder);

    return {
      hipPivot: hipPivot,
      kneePivot: kneePivot,
      anklePivot: anklePivot,
      legAnchor: legAnchor,
      footAnchor: footAnchor,
      thighMesh: thighMesh,
      shinMesh: shinMesh,
      footGroup: footGroup
    };
  }

  // =========================================================================
  // 5. 暴走态脚底炽热橙黄地面摩擦火焰光带（仅 run_frenzy 激活）
  // =========================================================================

  function createFrenzyFlameEffect(THREE, resources) {
    var flameGroup = new THREE.Group();
    flameGroup.name = 'frenzyFlameGroup';
    flameGroup.visible = false;

    var trailTex = createFlameTrailTexture(THREE);
    var sparkTex = createSparkTexture(THREE);
    resources.textures.push(trailTex, sparkTex);

    var trailMat = new THREE.MeshBasicMaterial({
      map: trailTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    resources.materials.push(trailMat);

    var glowMat = new THREE.MeshBasicMaterial({
      map: sparkTex,
      color: 0xff9a1a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    resources.materials.push(glowMat);

    // 左右双股地面摩擦火焰拖尾带（面朝 -Z 跑，光带向后 +Z 甩出！）
    var strips = [];
    var stripSides = [-1, 1];
    for (var s = 0; s < 2; s++) {
      var side = stripSides[s];
      var planeGeo = new THREE.PlaneGeometry(0.46, 2.05, 6, 22);
      // 让平面平铺地面，前端位于 z = -0.10，后端延伸至 z = +1.95
      planeGeo.rotateX(-Math.PI * 0.5);
      planeGeo.translate(0, 0, 0.92);
      resources.geometries.push(planeGeo);

      // 备份基础顶点用于实时火焰波浪波动
      var basePositions = new Float32Array(planeGeo.attributes.position.array);
      var stripMesh = new THREE.Mesh(planeGeo, trailMat);
      stripMesh.position.set(side * 0.21, 0.016, 0.0);
      flameGroup.add(stripMesh);

      // 立起一层微微扬起的次火焰脊线（前端贴地于脚底，向后 +Z 轻微扬起）
      var ridgeGeo = new THREE.PlaneGeometry(0.32, 1.55, 4, 16);
      ridgeGeo.rotateX(-Math.PI * 0.56);
      ridgeGeo.translate(0, 0.16, 0.72);
      resources.geometries.push(ridgeGeo);
      var ridgeBase = new Float32Array(ridgeGeo.attributes.position.array);
      var ridgeMesh = new THREE.Mesh(ridgeGeo, trailMat);
      ridgeMesh.position.set(side * 0.21, 0.02, 0.04);
      flameGroup.add(ridgeMesh);

      // 脚底摩擦炽热圆光斑
      var padGeo = new THREE.PlaneGeometry(0.56, 0.56);
      padGeo.rotateX(-Math.PI * 0.5);
      resources.geometries.push(padGeo);
      var padMesh = new THREE.Mesh(padGeo, glowMat);
      padMesh.position.set(side * 0.21, 0.012, -0.02);
      flameGroup.add(padMesh);

      strips.push({
        side: side,
        mesh: stripMesh,
        basePositions: basePositions,
        ridgeMesh: ridgeMesh,
        ridgeBase: ridgeBase,
        padMesh: padMesh
      });
    }

    // 18 颗动态飞溅炽热火星粒子
    var sparks = [];
    var sparkGeo = new THREE.PlaneGeometry(0.14, 0.14);
    resources.geometries.push(sparkGeo);
    for (var p = 0; p < 18; p++) {
      var pMat = new THREE.MeshBasicMaterial({
        map: sparkTex,
        color: p % 2 === 0 ? 0xffcf40 : 0xff7612,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      resources.materials.push(pMat);
      var spMesh = new THREE.Mesh(sparkGeo, pMat);
      flameGroup.add(spMesh);
      sparks.push({
        mesh: spMesh,
        mat: pMat,
        phase: (p / 18),
        side: p % 2 === 0 ? -1 : 1,
        spreadX: ((p * 37) % 11 - 5) * 0.028,
        liftY: 0.22 + ((p * 23) % 7) * 0.055,
        speed: 1.5 + ((p * 19) % 5) * 0.25,
        size: 0.65 + ((p * 13) % 5) * 0.22
      });
    }

    return {
      group: flameGroup,
      trailMat: trailMat,
      glowMat: glowMat,
      strips: strips,
      sparks: sparks
    };
  }

  function updateFrenzyFlameEffect(flameRig, dt, time, intensity) {
    if (!flameRig) return;
    if (intensity <= 0.005) {
      flameRig.group.visible = false;
      return;
    }
    flameRig.group.visible = true;
    flameRig.trailMat.opacity = intensity * 0.92;
    flameRig.glowMat.opacity = intensity * (0.68 + 0.16 * Math.sin(time * 24));

    for (var s = 0; s < flameRig.strips.length; s++) {
      var st = flameRig.strips[s];
      var pos = st.mesh.geometry.attributes.position;
      var base = st.basePositions;
      for (var i = 0; i < pos.count; i++) {
        var bx = base[i * 3];
        var by = base[i * 3 + 1];
        var bz = base[i * 3 + 2];
        var t = clamp(bz / 1.95, 0, 1);
        var waveX = Math.sin(time * 22 - bz * 6.5 + st.side * 1.4) * 0.095 * t;
        var waveY = Math.abs(Math.sin(time * 18 - bz * 5.2 + st.side)) * 0.045 * t;
        pos.setXYZ(i, bx + waveX, by + waveY, bz);
      }
      pos.needsUpdate = true;

      var rPos = st.ridgeMesh.geometry.attributes.position;
      var rBase = st.ridgeBase;
      for (var j = 0; j < rPos.count; j++) {
        var rbx = rBase[j * 3];
        var rby = rBase[j * 3 + 1];
        var rbz = rBase[j * 3 + 2];
        var rt = clamp(rbz / 1.55, 0, 1);
        var rw = Math.cos(time * 25 - rbz * 7.0 + st.side) * 0.08 * rt;
        rPos.setXYZ(j, rbx + rw, rby + Math.sin(time * 20 - rbz * 8) * 0.03 * rt, rbz);
      }
      rPos.needsUpdate = true;

      var padPulse = 0.88 + 0.20 * Math.sin(time * 26 + st.side * Math.PI);
      st.padMesh.scale.set(padPulse, padPulse, 1);
    }

    for (var p = 0; p < flameRig.sparks.length; p++) {
      var sp = flameRig.sparks[p];
      var life = (sp.phase + time * sp.speed) % 1.0;
      var x = sp.side * 0.21 + sp.spreadX * (0.4 + life * 1.8) + Math.sin(time * 14 + p) * 0.04;
      var y = 0.04 + Math.sin(life * Math.PI * 0.85) * sp.liftY;
      var z = 0.04 + life * 1.65;
      sp.mesh.position.set(x, y, z);
      // 面向观察或微微仰角翻滚
      sp.mesh.rotation.set(-0.35 + life * 1.8, time * 4 + p, life * 3.0);
      var sc = sp.size * (1.0 - life * 0.72);
      sp.mesh.scale.set(sc, sc * 1.35, 1);
      sp.mat.opacity = intensity * Math.sin(life * Math.PI) * 0.95;
    }
  }

  // =========================================================================
  // 6. 主构造器：createBaseNaiwa(options)
  // =========================================================================

  function createBaseNaiwa(options) {
    var THREE = (options && options.THREE) || global.THREE;
    if (!THREE) {
      throw new Error('THREE is required before calling createBaseNaiwa()');
    }

    var resources = {
      geometries: [],
      materials: [],
      textures: []
    };

    var root = new THREE.Group();
    root.name = 'NaiwaRoot';

    // 运动位姿层（控制跳起高度 y、滑铲压低与整体旋转）
    var locomotionGroup = new THREE.Group();
    locomotionGroup.name = 'locomotionGroup';
    root.add(locomotionGroup);

    // 体积守恒 Q 弹弹簧形变层（锚点位于脚底 y = 0，压扁/拉长时脚底稳稳贴地）
    var squashGroup = new THREE.Group();
    squashGroup.name = 'squashGroup';
    locomotionGroup.add(squashGroup);

    // 上半身呼吸/前倾/摇摆枢纽（重心设在胯腰部 y = 0.56）
    var torsoPivot = new THREE.Group();
    torsoPivot.name = 'torsoPivot';
    torsoPivot.position.set(0, 0.56, 0);
    squashGroup.add(torsoPivot);

    // 躯干内容偏移回世界基准坐标，便于身体各部件按统一身高定位
    var torsoOffset = new THREE.Group();
    torsoOffset.position.set(0, -0.56, 0);
    torsoPivot.add(torsoOffset);

    // --- 程序化贴图与高级哑光软泥材质 ---
    var bodyTex = createBodySkinTexture(THREE);
    var clayBump = createClayBumpTexture(THREE);
    var upperArmTex = createLimbGradientTexture(THREE, [
      [0.00, '#F9D352'],
      [0.55, '#F5C43D'],
      [1.00, '#EEAF2B']
    ]);
    var forearmTex = createLimbGradientTexture(THREE, [
      [0.00, '#EEAF2B'],
      [0.42, '#DE9927'],
      [0.68, '#9A742B'],
      [0.86, '#5D4C2D'],
      [1.00, '#463A25']
    ]);
    var thighTex = createLimbGradientTexture(THREE, [
      [0.00, '#DE881D'],
      [0.45, '#E9A026'],
      [1.00, '#F0B32E']
    ]);
    var shinTex = createLimbGradientTexture(THREE, [
      [0.00, '#F0B32E'],
      [0.48, '#D79527'],
      [0.76, '#88682C'],
      [1.00, '#504229']
    ]);
    var eyeRingTex = createEyeRingTexture(THREE);

    resources.textures.push(bodyTex, clayBump, upperArmTex, forearmTex, thighTex, shinTex, eyeRingTex);

    var clayProps = {
      roughness: 0.78,
      metalness: 0.02,
      bumpMap: clayBump,
      bumpScale: 0.0024
    };

    var mats = {
      body: new THREE.MeshStandardMaterial(Object.assign({ map: bodyTex }, clayProps)),
      upperArm: new THREE.MeshStandardMaterial(Object.assign({ map: upperArmTex }, clayProps)),
      forearm: new THREE.MeshStandardMaterial(Object.assign({ map: forearmTex }, clayProps)),
      handDark: new THREE.MeshStandardMaterial(Object.assign({ color: 0x483C27 }, clayProps)),
      handTip: new THREE.MeshStandardMaterial(Object.assign({ color: 0x392F1E }, clayProps)),
      thigh: new THREE.MeshStandardMaterial(Object.assign({ map: thighTex }, clayProps)),
      shin: new THREE.MeshStandardMaterial(Object.assign({ map: shinTex }, clayProps)),
      footMain: new THREE.MeshStandardMaterial(Object.assign({ color: 0x5B4D32 }, clayProps)),
      footDark: new THREE.MeshStandardMaterial(Object.assign({ color: 0x433824 }, clayProps)),
      footWeb: new THREE.MeshStandardMaterial(Object.assign({ color: 0x51442C }, clayProps)),
      eyelid: new THREE.MeshStandardMaterial(Object.assign({ color: 0xFBE169 }, clayProps)),
      // 眼睛必须低粗糙度高光泽！
      eyeRing: new THREE.MeshStandardMaterial({
        map: eyeRingTex,
        roughness: 0.30,
        metalness: 0.03
      }),
      eyePupil: new THREE.MeshStandardMaterial({
        color: 0x080A0D,
        roughness: 0.05,
        metalness: 0.14
      }),
      eyeHighlight: new THREE.MeshBasicMaterial({ color: 0xFFFFFF }),
      eyeHighlightSoft: new THREE.MeshBasicMaterial({ color: 0xEEF7FF }),
      // 嘴部与狂笑口腔材质
      mouthLine: new THREE.MeshStandardMaterial({ color: 0x433322, roughness: 0.65, metalness: 0.02 }),
      mouthCavity: new THREE.MeshStandardMaterial({ color: 0x5E121A, roughness: 0.48, metalness: 0.02 }),
      mouthRim: new THREE.MeshStandardMaterial({ color: 0x6E2720, roughness: 0.58, metalness: 0.02 }),
      teeth: new THREE.MeshStandardMaterial({ color: 0xFFFDF7, roughness: 0.22, metalness: 0.04 }),
      tongue: new THREE.MeshStandardMaterial({ color: 0xF26D85, roughness: 0.32, metalness: 0.02 })
    };

    for (var mk in mats) {
      if (Object.prototype.hasOwnProperty.call(mats, mk)) {
        resources.materials.push(mats[mk]);
      }
    }

    // --- 1) 构建梨形一体躯干 ---
    var bodyBuilt = createBodyGeometry(THREE);
    resources.geometries.push(bodyBuilt.geometry);
    var bodyMesh = new THREE.Mesh(bodyBuilt.geometry, mats.body);
    bodyMesh.name = 'NaiwaBodyMesh';
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    torsoOffset.add(bodyMesh);

    // --- 2) 构建微凸高光翠绿大眼 & 双表情嘴 ---
    var eyeL = createEyeUnit(THREE, -1, bodyBuilt.profileCurve, mats);
    var eyeR = createEyeUnit(THREE, 1, bodyBuilt.profileCurve, mats);
    torsoOffset.add(eyeL.group, eyeR.group);

    var mouthRig = createMouthRig(THREE, bodyBuilt.profileCurve, mats);
    torsoOffset.add(mouthRig.root);

    // --- 3) 构建左右双臂 ---
    var armL = createArmAssembly(THREE, -1, mats);
    var armR = createArmAssembly(THREE, 1, mats);
    torsoOffset.add(armL.shoulderPivot, armR.shoulderPivot);

    // --- 4) 构建左右短粗腿 + 鸭掌三趾大脚丫 ---
    var legL = createLegAssembly(THREE, -1, mats);
    var legR = createLegAssembly(THREE, 1, mats);
    squashGroup.add(legL.hipPivot, legR.hipPivot);

    // --- 5) 构建暴走态炽热橙黄地面摩擦火焰光带（挂在 root 贴地） ---
    var flameRig = createFrenzyFlameEffect(THREE, resources);
    root.add(flameRig.group);

    // --- 6) 构建全部 14 个标准骨骼挂点 Group（零穿模换装基础） ---
    var bellySurf = sampleBodySurface(THREE, bodyBuilt.profileCurve, 0.94, 0);
    var backSurf = sampleBodySurface(THREE, bodyBuilt.profileCurve, 1.06, Math.PI);
    var faceSurf = sampleBodySurface(THREE, bodyBuilt.profileCurve, 1.72, 0);

    var anchorHead = new THREE.Group();
    anchorHead.name = 'anchor_head';
    anchorHead.position.set(0, 1.945, -0.022);
    torsoOffset.add(anchorHead);

    var anchorFace = new THREE.Group();
    anchorFace.name = 'anchor_face';
    anchorFace.position.copy(faceSurf.position).add(new THREE.Vector3(0, 0, -0.015));
    torsoOffset.add(anchorFace);

    var anchorNeck = new THREE.Group();
    anchorNeck.name = 'anchor_neck';
    anchorNeck.position.set(0, 1.48, -0.012);
    torsoOffset.add(anchorNeck);

    var anchorTorso = new THREE.Group();
    anchorTorso.name = 'anchor_torso';
    anchorTorso.position.set(0, 1.02, -0.02);
    torsoOffset.add(anchorTorso);

    var anchorBelly = new THREE.Group();
    anchorBelly.name = 'anchor_belly';
    anchorBelly.position.copy(bellySurf.position).add(new THREE.Vector3(0, 0, -0.008));
    torsoOffset.add(anchorBelly);

    var anchorBack = new THREE.Group();
    anchorBack.name = 'anchor_back';
    anchorBack.position.copy(backSurf.position).add(new THREE.Vector3(0, 0, 0.012));
    torsoOffset.add(anchorBack);

    var anchors = {
      head: anchorHead,
      face: anchorFace,
      neck: anchorNeck,
      torso: anchorTorso,
      belly: anchorBelly,
      back: anchorBack,
      armL: armL.armAnchor,
      armR: armR.armAnchor,
      handL: armL.handPivot,
      handR: armR.handPivot,
      legL: legL.legAnchor,
      legR: legR.legAnchor,
      footL: legL.footAnchor,
      footR: legR.footAnchor
    };

    // 收集子几何体用于 dispose
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry && resources.geometries.indexOf(obj.geometry) === -1) {
        resources.geometries.push(obj.geometry);
      }
    });

    // 内部骨骼与状态机
    var state = {
      animName: 'idle',
      prevAnimName: 'idle',
      time: 0,
      phase: 0,
      expression: 'normal',
      manualExpression: false,
      // 阻尼弹簧状态（严格体积守恒 scaleX = scaleZ = 1 / sqrt(scaleY)）
      springY: 1.0,
      springVelY: 0.0,
      targetSpringY: 1.0,
      scaleX: 1.0,
      scaleY: 1.0,
      scaleZ: 1.0,
      lastStepSign: 1,
      // 眨眼状态
      blinkTimer: 2.2,
      blinkProgress: 0,
      isBlinking: false,
      // 暴走火焰淡入淡出强度
      frenzyFlameOpacity: 0,
      // 内部骨骼引用
      _bones: {
        locomotionGroup: locomotionGroup,
        squashGroup: squashGroup,
        torsoPivot: torsoPivot,
        eyeL: eyeL,
        eyeR: eyeR,
        mouth: mouthRig,
        armL: armL,
        armR: armR,
        legL: legL,
        legR: legR,
        flame: flameRig
      }
    };

    function setExpression(mode) {
      var m = (mode === 'frenzy' || mode === 'laugh' || mode === 'happy_open') ? 'frenzy' : 'normal';
      state.expression = m;
      var isFrenzy = (m === 'frenzy');
      mouthRig.normalGroup.visible = !isFrenzy;
      mouthRig.frenzyGroup.visible = isFrenzy;
      // 暴走大笑时眼睛微微兴奋亮大一点点
      var eyeScale = isFrenzy ? 1.08 : 1.0;
      eyeL.group.scale.setScalar(eyeScale);
      eyeR.group.scale.setScalar(eyeScale);
    }

    function dispose() {
      for (var i = 0; i < resources.geometries.length; i++) {
        if (resources.geometries[i] && resources.geometries[i].dispose) {
          resources.geometries[i].dispose();
        }
      }
      for (var j = 0; j < resources.materials.length; j++) {
        if (resources.materials[j] && resources.materials[j].dispose) {
          resources.materials[j].dispose();
        }
      }
      for (var k = 0; k < resources.textures.length; k++) {
        if (resources.textures[k] && resources.textures[k].dispose) {
          resources.textures[k].dispose();
        }
      }
      if (root.parent) {
        root.parent.remove(root);
      }
    }

    var rig = {
      root: root,
      bodyMesh: bodyMesh,
      meshes: {
        body: bodyMesh,
        eyeL: eyeL.group,
        eyeR: eyeR.group,
        mouthNormal: mouthRig.normalGroup,
        mouthFrenzy: mouthRig.frenzyGroup,
        armL: armL.upperArmMesh,
        forearmL: armL.forearmMesh,
        handL: armL.palmMesh,
        armR: armR.upperArmMesh,
        forearmR: armR.forearmMesh,
        handR: armR.palmMesh,
        legL: legL.thighMesh,
        shinL: legL.shinMesh,
        footL: legL.footGroup,
        legR: legR.thighMesh,
        shinR: legR.shinMesh,
        footR: legR.footGroup,
        flameGroup: flameRig.group
      },
      anchors: anchors,
      state: state,
      setExpression: setExpression,
      dispose: dispose
    };

    // 初始化成标准自然站姿
    updateNaiwaAnimation(rig, 'idle', 0.016, 1.0);
    return rig;
  }

  // =========================================================================
  // 7. 5 套丝滑程序化动画 + 眨眼 + 体积守恒 Q 弹弹簧物理
  // =========================================================================

  function updateBlink(state, bones, dt) {
    if (state.isBlinking) {
      state.blinkProgress += dt * 7.8; // 约 0.13s 一次清脆眨眼
      if (state.blinkProgress >= 1.0) {
        state.isBlinking = false;
        state.blinkProgress = 0;
        state.blinkTimer = 2.0 + Math.random() * 2.8;
      }
    } else {
      state.blinkTimer -= dt;
      if (state.blinkTimer <= 0) {
        state.isBlinking = true;
        state.blinkProgress = 0;
      }
    }

    var closeAmt = state.isBlinking ? Math.sin(state.blinkProgress * Math.PI) : 0;
    var eyes = [bones.eyeL, bones.eyeR];
    for (var i = 0; i < eyes.length; i++) {
      var e = eyes[i];
      e.blinkGroup.scale.y = Math.max(0.08, 1.0 - closeAmt * 0.92);
      if (closeAmt > 0.05) {
        e.lidMesh.visible = true;
        e.lidMesh.scale.set(1.0, closeAmt, 1.0);
      } else {
        e.lidMesh.visible = false;
      }
    }
  }

  function stepSpringPhysics(state, bones, dt, stiffness, damping) {
    // 子步进防止低帧率发散
    var subSteps = 2;
    var h = dt / subSteps;
    for (var i = 0; i < subSteps; i++) {
      var force = stiffness * (state.targetSpringY - state.springY) - damping * state.springVelY;
      state.springVelY += force * h;
      state.springY += state.springVelY * h;
    }
    state.springY = clamp(state.springY, 0.54, 1.44);

    // 严格体积守恒：scaleX = scaleZ = 1 / Math.sqrt(scaleY)
    var sy = state.springY;
    var sxz = 1.0 / Math.sqrt(sy);
    state.scaleY = sy;
    state.scaleX = sxz;
    state.scaleZ = sxz;
    bones.squashGroup.scale.set(sxz, sy, sxz);
  }

  function updateNaiwaAnimation(rig, animName, dt, speedFactor) {
    if (!rig || !rig.state || !rig.state._bones) return;

    var state = rig.state;
    var b = state._bones;
    var delta = (typeof dt === 'number' && isFinite(dt) && dt >= 0) ? Math.min(dt, 0.05) : 0.016;
    var spd = (typeof speedFactor === 'number' && isFinite(speedFactor) && speedFactor > 0) ? speedFactor : 1.0;
    var mode = animName || 'idle';

    // 动画切换瞬间注入 Q 弹冲量 + 自动同步表情
    if (mode !== state.animName) {
      state.prevAnimName = state.animName;
      state.animName = mode;
      state.phase = 0;
      if (mode === 'jump') {
        state.springVelY += 3.2; // 起跳瞬间弹射拉伸感
      } else if (mode === 'slide') {
        state.springVelY -= 3.6; // 滑铲瞬间压扁俯冲感
      } else if (mode === 'run_frenzy') {
        state.springVelY += 1.6;
      } else {
        state.springVelY -= 1.2;
      }
      if (mode === 'run_frenzy') {
        rig.setExpression('frenzy');
      } else {
        rig.setExpression('normal');
      }
    }

    state.time += delta * spd;
    state.phase += delta * spd;

    // 眨眼（自然独立运行）
    updateBlink(state, b, delta);

    // 姿态平滑插值速率（不同状态切换如丝般顺滑不突兀）
    var blend = clamp(1.0 - Math.exp(-delta * 14.0), 0.01, 1.0);

    // 目标姿态寄存器（所有角度均为弧度，遵循右手定则：面朝 -Z，前抬为 +X，前倾为 -X）
    var pose = {
      locY: 0,
      locZ: 0,
      torsoRx: 0,
      torsoRy: 0,
      torsoRz: 0,
      armLRx: 0, armLRy: 0, armLRz: -0.14,
      elbowLRx: 0.14, elbowLRz: 0.06,
      armRRx: 0, armRRy: 0, armRRz: 0.14,
      elbowRRx: 0.14, elbowRRz: -0.06,
      hipLRx: 0, hipLRz: 0, kneeLRx: 0, ankleLRx: 0,
      hipRRx: 0, hipRRz: 0, kneeRRx: 0, ankleRRx: 0
    };

    var stiffness = 155;
    var damping = 12.5;

    if (mode === 'idle') {
      // 1) 待机：柔和呼吸、轻微左右晃身、自然垂手
      var breath = Math.sin(state.time * 2.4);
      var sway = Math.sin(state.time * 1.25);
      state.targetSpringY = 1.0 + 0.024 * breath;

      pose.locY = 0;
      pose.torsoRx = -0.02 + 0.022 * breath;
      pose.torsoRy = 0.055 * sway;
      pose.torsoRz = 0.032 * sway;

      // 三视图标准自然垂臂 + 柔和微摆
      pose.armLRx = 0.04 + 0.04 * Math.sin(state.time * 1.25 + 0.4);
      pose.armLRz = -0.13 - 0.028 * breath;
      pose.elbowLRx = 0.14 + 0.04 * breath;
      pose.elbowLRz = 0.08;

      pose.armRRx = 0.04 - 0.04 * Math.sin(state.time * 1.25 + 0.4);
      pose.armRRz = 0.13 + 0.028 * breath;
      pose.elbowRRx = 0.14 + 0.04 * breath;
      pose.elbowRRz = -0.08;

      pose.hipLRz = -0.015 * sway;
      pose.hipRRz = -0.015 * sway;
      stiffness = 110;
      damping = 11;

    } else if (mode === 'run_belly') {
      // 2) 捂肚子跑（平时常态，高度还原参考图2）
      // 双肘内夹、两只深棕小手护在圆白肚皮前，小短腿高频倒腾，肚皮 Q 弹颠簸！
      var freq = 11.8;
      var c = state.phase * freq;
      var sL = Math.sin(c);
      var sR = Math.sin(c + Math.PI);
      var stepBounce = Math.abs(Math.sin(c)); // 每一步两拍

      // 检测每步触地瞬间，给弹簧一个向下压扁冲量 -> 肚皮一颠一颠！
      var signNow = Math.cos(c) >= 0 ? 1 : -1;
      if (signNow !== state.lastStepSign) {
        state.lastStepSign = signNow;
        state.springVelY -= 1.35;
      }

      state.targetSpringY = 0.94 + 0.11 * stepBounce;
      pose.locY = 0.02 + 0.105 * Math.pow(stepBounce, 0.85);

      // 身体略微前倾 + 轻快左右摇摆
      pose.torsoRx = -0.11 - 0.045 * Math.cos(c * 2);
      pose.torsoRy = 0.13 * sL;
      pose.torsoRz = 0.075 * sL;

      // 标志性捂肚子动作：上臂内夹前收，前臂向胸腹中央弯折，两只小棕手护在圆白肚皮上微微颠簸
      var pat = Math.sin(c * 2) * 0.06;
      pose.armLRx = 0.62 + pat;
      pose.armLRy = 0.34;
      pose.armLRz = 0.16;          // 左臂向内收贴近胸侧
      pose.elbowLRx = 1.08 + pat;  // 前臂大幅向前弯折
      pose.elbowLRz = 0.56;        // 左小手向正中肚皮护拢

      pose.armRRx = 0.62 - pat;
      pose.armRRy = -0.34;
      pose.armRRz = -0.16;         // 右臂向内收
      pose.elbowRRx = 1.08 - pat;
      pose.elbowRRz = -0.56;       // 右小手向正中肚皮护拢

      // 短粗双腿高频倒腾（抬膝明显，落地干脆）
      pose.hipLRx = 0.72 * sL + 0.18;
      pose.kneeLRx = sL > 0 ? -0.95 * sL : -0.32 * Math.abs(sL);
      pose.ankleLRx = -0.25 * pose.hipLRx - 0.35 * pose.kneeLRx;

      pose.hipRRx = 0.72 * sR + 0.18;
      pose.kneeRRx = sR > 0 ? -0.95 * sR : -0.32 * Math.abs(sR);
      pose.ankleRRx = -0.25 * pose.hipRRx - 0.35 * pose.kneeRRx;

      stiffness = 195;
      damping = 12.0;

    } else if (mode === 'run_frenzy') {
      // 3) 暴走无敌态（高度还原参考图3：撒开双手夸张大摆臂 + 高抬膝狂蹬 + 狂笑大嘴 + 橙焰）
      var fFreq = 14.2;
      var fc = state.phase * fFreq;
      var fsL = Math.sin(fc);
      var fsR = Math.sin(fc + Math.PI);
      var fBounce = Math.abs(Math.sin(fc));

      var fSign = Math.cos(fc) >= 0 ? 1 : -1;
      if (fSign !== state.lastStepSign) {
        state.lastStepSign = fSign;
        state.springVelY -= 2.15; // 狂奔落地更强弹性挤压
      }

      state.targetSpringY = 0.91 + 0.17 * fBounce;
      pose.locY = 0.03 + 0.175 * Math.pow(fBounce, 0.8);

      // 身体大角度冲刺前倾 + 夸张扭肩甩腰
      pose.torsoRx = -0.25 - 0.065 * Math.cos(fc * 2);
      pose.torsoRy = 0.28 * fsL;
      pose.torsoRz = 0.125 * fsL;

      // 撒开双手夸张大摆臂：外展大开大合，前摆时横扫胸前，后摆时大幅向后外甩！
      // 左臂与右腿同步（fsR）
      pose.armLRx = 1.28 * fsR + 0.15;
      pose.armLRy = 0.22 * fsR;
      pose.armLRz = -0.68 + 0.38 * Math.max(0, fsR); // 外展大开，前摆时斜横扫胸前
      pose.elbowLRx = 0.58 + 0.45 * Math.max(0, fsR);
      pose.elbowLRz = 0.32 * Math.max(0, fsR);

      // 右臂与左腿同步（fsL）
      pose.armRRx = 1.28 * fsL + 0.15;
      pose.armRRy = -0.22 * fsL;
      pose.armRRz = 0.68 - 0.38 * Math.max(0, fsL);
      pose.elbowRRx = 0.58 + 0.45 * Math.max(0, fsL);
      pose.elbowRRz = -0.32 * Math.max(0, fsL);

      // 双腿超高抬膝大跨步狂蹬
      pose.hipLRx = 1.15 * fsL + 0.22;
      pose.kneeLRx = fsL > 0 ? -1.28 * fsL : -0.45 * Math.abs(fsL);
      pose.ankleLRx = -0.20 * pose.hipLRx - 0.32 * pose.kneeLRx;

      pose.hipRRx = 1.15 * fsR + 0.22;
      pose.kneeRRx = fsR > 0 ? -1.28 * fsR : -0.45 * Math.abs(fsR);
      pose.ankleRRx = -0.20 * pose.hipRRx - 0.32 * pose.kneeRRx;

      // 暴走大嘴随节奏轻微颤动更有魔性！
      if (b.mouth && b.mouth.frenzyGroup) {
        var mouthBeat = 1.0 + 0.08 * Math.sin(fc * 2);
        b.mouth.frenzyGroup.scale.set(1.0 + 0.04 * Math.cos(fc * 2), mouthBeat, 1.0);
      }

      stiffness = 225;
      damping = 11.5;

    } else if (mode === 'jump') {
      // 4) 跳跃循环：蓄力微蹲 -> 蹬地纵向拉伸起跳 -> 空中微蜷 -> 落地压扁 Q 弹回弹
      var cycleDur = 1.35;
      var u = (state.phase % cycleDur) / cycleDur; // 0..1

      if (u < 0.18) {
        // 蓄力下蹲压扁
        var t0 = u / 0.18;
        var sq = Math.sin(t0 * Math.PI * 0.5);
        state.targetSpringY = lerp(1.0, 0.78, sq);
        pose.locY = 0;
        pose.torsoRx = -0.18 * sq;
        pose.armLRx = -0.45 * sq; pose.armLRz = -0.28 * sq; pose.elbowLRx = 0.55 * sq;
        pose.armRRx = -0.45 * sq; pose.armRRz = 0.28 * sq; pose.elbowRRx = 0.55 * sq;
        pose.hipLRx = 0.45 * sq; pose.kneeLRx = -0.82 * sq; pose.ankleLRx = 0.36 * sq;
        pose.hipRRx = 0.45 * sq; pose.kneeRRx = -0.82 * sq; pose.ankleRRx = 0.36 * sq;
      } else if (u < 0.80) {
        // 腾空抛物线阶段
        var airT = (u - 0.18) / 0.62; // 0..1
        var arc = 4.0 * airT * (1.0 - airT); // 抛物线最高点 1.0
        pose.locY = 0.88 * arc;

        if (airT < 0.26) {
          // 起跳爆发纵向拉长！
          var launchT = airT / 0.26;
          state.targetSpringY = lerp(1.24, 1.12, launchT);
          pose.torsoRx = 0.08 * (1 - launchT);
          pose.armLRx = 1.45; pose.armLRz = -0.48; pose.elbowLRx = 0.28;
          pose.armRRx = 1.45; pose.armRRz = 0.48; pose.elbowRRx = 0.28;
          pose.hipLRx = -0.22; pose.kneeLRx = -0.18; pose.ankleLRx = -0.35;
          pose.hipRRx = -0.22; pose.kneeRRx = -0.18; pose.ankleRRx = -0.35;
        } else if (airT < 0.76) {
          // 空中最高点圆润微蜷！
          var tuckT = Math.sin(((airT - 0.26) / 0.50) * Math.PI);
          state.targetSpringY = lerp(1.04, 0.94, tuckT);
          pose.torsoRx = -0.16 * tuckT;
          pose.armLRx = lerp(1.0, 0.78, tuckT); pose.armLRz = -0.34; pose.elbowLRx = lerp(0.45, 0.95, tuckT);
          pose.armRRx = lerp(1.0, 0.78, tuckT); pose.armRRz = 0.34; pose.elbowRRx = lerp(0.45, 0.95, tuckT);
          pose.hipLRx = 0.86 * tuckT + 0.12; pose.kneeLRx = -1.15 * tuckT - 0.15; pose.ankleLRx = -0.25;
          pose.hipRRx = 0.74 * tuckT + 0.08; pose.kneeRRx = -1.05 * tuckT - 0.12; pose.ankleRRx = -0.25;
        } else {
          // 下落伸脚准备落地，略微拉伸
          var fallT = (airT - 0.76) / 0.24;
          state.targetSpringY = lerp(1.0, 1.14, fallT);
          pose.torsoRx = -0.06;
          pose.armLRx = 0.65; pose.armLRz = -0.58; pose.elbowLRx = 0.25;
          pose.armRRx = 0.65; pose.armRRz = 0.58; pose.elbowRRx = 0.25;
          pose.hipLRx = 0.18 * (1 - fallT); pose.kneeLRx = -0.22; pose.ankleLRx = -0.18;
          pose.hipRRx = 0.18 * (1 - fallT); pose.kneeRRx = -0.22; pose.ankleRRx = -0.18;
        }
      } else {
        // 落地瞬间大力压扁 + Q 弹回弹
        var landT = (u - 0.80) / 0.20;
        var impact = Math.sin(landT * Math.PI);
        state.targetSpringY = 1.0 - 0.26 * impact;
        pose.locY = 0;
        pose.torsoRx = -0.22 * impact;
        pose.armLRx = -0.25 * impact; pose.armLRz = -0.42 * impact - 0.14; pose.elbowLRx = 0.45 * impact + 0.14;
        pose.armRRx = -0.25 * impact; pose.armRRz = 0.42 * impact + 0.14; pose.elbowRRx = 0.45 * impact + 0.14;
        pose.hipLRx = 0.48 * impact; pose.kneeLRx = -0.88 * impact; pose.ankleLRx = 0.38 * impact;
        pose.hipRRx = 0.48 * impact; pose.kneeRRx = -0.88 * impact; pose.ankleRRx = 0.38 * impact;
      }

      stiffness = 210;
      damping = 13.5;

    } else if (mode === 'slide') {
      // 5) 俯身抱团前倾低姿滑铲（高度压低至约一半，圆润Q弹贴地高速冲刺）
      var hum = Math.sin(state.time * 18.0);
      var swayS = Math.sin(state.time * 4.5);

      // 显著压低纵向高度（体积守恒自然横向鼓圆）
      state.targetSpringY = 0.62 + 0.02 * hum;
      pose.locY = 0.0;
      pose.locZ = 0.08;

      // 大幅俯身前倾抱团，让头顶总高度压低至 ~0.95 - 1.02（站立高度的一半左右）
      pose.torsoRx = -1.08 + 0.025 * hum;
      pose.torsoRy = 0.06 * swayS;
      pose.torsoRz = 0.05 * swayS;

      // 双手抱团紧贴胸腹前护住大肚皮
      pose.armLRx = 0.95;
      pose.armLRy = 0.36;
      pose.armLRz = 0.26;
      pose.elbowLRx = 1.25;
      pose.elbowLRz = 0.55;

      pose.armRRx = 0.95;
      pose.armRRy = -0.36;
      pose.armRRz = -0.26;
      pose.elbowRRx = 1.25;
      pose.elbowRRz = -0.55;

      // 双腿一前一后微错开屈膝蜷缩贴地滑行（不穿地）
      pose.hipLRx = 0.55;
      pose.kneeLRx = -1.18;
      pose.ankleLRx = 0.58;

      pose.hipRRx = -0.45;
      pose.kneeRRx = -0.95;
      pose.ankleRRx = 0.45;

      stiffness = 185;
      damping = 14.0;
    }

    // --- 更新阻尼弹簧与严格体积守恒 ---
    stepSpringPhysics(state, b, delta, stiffness, damping);

    // --- 平滑插值写入骨骼姿态 ---
    b.locomotionGroup.position.y = lerp(b.locomotionGroup.position.y, pose.locY, blend);
    b.locomotionGroup.position.z = lerp(b.locomotionGroup.position.z, pose.locZ, blend);

    b.torsoPivot.rotation.x = lerp(b.torsoPivot.rotation.x, pose.torsoRx, blend);
    b.torsoPivot.rotation.y = lerp(b.torsoPivot.rotation.y, pose.torsoRy, blend);
    b.torsoPivot.rotation.z = lerp(b.torsoPivot.rotation.z, pose.torsoRz, blend);

    b.armL.shoulderPivot.rotation.x = lerp(b.armL.shoulderPivot.rotation.x, pose.armLRx, blend);
    b.armL.shoulderPivot.rotation.y = lerp(b.armL.shoulderPivot.rotation.y, pose.armLRy, blend);
    b.armL.shoulderPivot.rotation.z = lerp(b.armL.shoulderPivot.rotation.z, pose.armLRz, blend);
    b.armL.elbowPivot.rotation.x = lerp(b.armL.elbowPivot.rotation.x, pose.elbowLRx, blend);
    b.armL.elbowPivot.rotation.z = lerp(b.armL.elbowPivot.rotation.z, pose.elbowLRz, blend);

    b.armR.shoulderPivot.rotation.x = lerp(b.armR.shoulderPivot.rotation.x, pose.armRRx, blend);
    b.armR.shoulderPivot.rotation.y = lerp(b.armR.shoulderPivot.rotation.y, pose.armRRy, blend);
    b.armR.shoulderPivot.rotation.z = lerp(b.armR.shoulderPivot.rotation.z, pose.armRRz, blend);
    b.armR.elbowPivot.rotation.x = lerp(b.armR.elbowPivot.rotation.x, pose.elbowRRx, blend);
    b.armR.elbowPivot.rotation.z = lerp(b.armR.elbowPivot.rotation.z, pose.elbowRRz, blend);

    b.legL.hipPivot.rotation.x = lerp(b.legL.hipPivot.rotation.x, pose.hipLRx, blend);
    b.legL.hipPivot.rotation.z = lerp(b.legL.hipPivot.rotation.z, pose.hipLRz, blend);
    b.legL.kneePivot.rotation.x = lerp(b.legL.kneePivot.rotation.x, pose.kneeLRx, blend);
    b.legL.anklePivot.rotation.x = lerp(b.legL.anklePivot.rotation.x, pose.ankleLRx, blend);

    b.legR.hipPivot.rotation.x = lerp(b.legR.hipPivot.rotation.x, pose.hipRRx, blend);
    b.legR.hipPivot.rotation.z = lerp(b.legR.hipPivot.rotation.z, pose.hipRRz, blend);
    b.legR.kneePivot.rotation.x = lerp(b.legR.kneePivot.rotation.x, pose.kneeRRx, blend);
    b.legR.anklePivot.rotation.x = lerp(b.legR.anklePivot.rotation.x, pose.ankleRRx, blend);

    // --- 暴走态炽热橙黄火焰平滑淡入/淡出 ---
    var targetFlame = (mode === 'run_frenzy') ? 1.0 : 0.0;
    state.frenzyFlameOpacity = lerp(state.frenzyFlameOpacity, targetFlame, clamp(delta * 10.0, 0.01, 1.0));
    updateFrenzyFlameEffect(b.flame, delta, state.time, state.frenzyFlameOpacity);
  }

  // =========================================================================
  // 8. 严格挂载统一导出接口 window.NaiwaModelCandidateA
  // =========================================================================

  var exported = {
    createBaseNaiwa: createBaseNaiwa,
    updateNaiwaAnimation: updateNaiwaAnimation
  };

  if (typeof global !== 'undefined') {
    global.NaiwaModelCandidateA = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
