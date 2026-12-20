(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  var _texCache = {};
  var _matCache = {};

  function setSRGB(tex) {
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if ('encoding' in tex && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }

  function getGrassDetailTexture() {
    if (_texCache.grass) return _texCache.grass;
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e8efe4';
    ctx.fillRect(0, 0, size, size);

    for (var i = 0; i < 420; i++) {
      var x = (i * 73) % size;
      var y = (i * 137) % size;
      var r = 4 + (i % 9);
      ctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.12)' : 'rgba(68,96,58,0.11)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineWidth = 1.4;
    for (var j = 0; j < 750; j++) {
      var gx = (j * 53 + (j % 11) * 7) % size;
      var gy = (j * 97 + (j % 7) * 13) % size;
      var len = 4 + (j % 6);
      var lean = ((j % 5) - 2) * 1.3;
      ctx.strokeStyle = (j % 3 === 0) ? 'rgba(255,255,235,0.22)' : 'rgba(56,88,46,0.16)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + lean, gy - len);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    setSRGB(tex);
    _texCache.grass = tex;
    return tex;
  }

  function getWoodTexture(baseHex, grainHex) {
    var key = 'wood_' + baseHex + '_' + grainHex;
    if (_texCache[key]) return _texCache[key];

    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = baseHex || '#b97e46';
    ctx.fillRect(0, 0, 256, 256);

    for (var y = 0; y < 256; y += 5) {
      ctx.strokeStyle = grainHex || 'rgba(72, 38, 14, 0.22)';
      ctx.lineWidth = 1.5 + (y % 3) * 0.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (var x = 0; x <= 256; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.04 + y * 0.15) * 2.4);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(65, 32, 10, 0.26)';
    ctx.lineWidth = 2;
    for (var k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(45 + k * 56, 38 + (k * 67) % 180, 14, 6, 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    setSRGB(tex);
    _texCache[key] = tex;
    return tex;
  }

  // Step 3 精细化：墙面暖质粉刷/木板纹理（告别纯色塑料感）
  function getPlasterTexture(baseHex, speckHex, plankLines) {
    var key = 'plaster_' + baseHex + '_' + speckHex + '_' + (plankLines ? 1 : 0);
    if (_texCache[key]) return _texCache[key];

    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = baseHex || '#faf6ec';
    ctx.fillRect(0, 0, 256, 256);

    for (var i = 0; i < 360; i++) {
      var x = (i * 67) % 256;
      var y = (i * 113) % 256;
      var r = 2 + (i % 6);
      ctx.fillStyle = i % 2 === 0 ? (speckHex || 'rgba(130, 110, 82, 0.08)') : 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (plankLines) {
      ctx.strokeStyle = speckHex || 'rgba(110, 85, 58, 0.18)';
      ctx.lineWidth = 2;
      for (var py = 32; py < 256; py += 32) {
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(256, py);
        ctx.stroke();
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    setSRGB(tex);
    _texCache[key] = tex;
    return tex;
  }

  // Step 3 精细化：红白/彩条遮阳篷贴图
  function getStripedAwningTexture(c1, c2) {
    var key = 'awning_' + c1 + '_' + c2;
    if (_texCache[key]) return _texCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var stripes = 8;
    var sw = 256 / stripes;
    for (var i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? (c1 || '#e85a4f') : (c2 || '#fff9ee');
      ctx.fillRect(i * sw, 0, sw, 128);
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    setSRGB(tex);
    _texCache[key] = tex;
    return tex;
  }

  // Step 3 精细化：慢羊羊实验室户外公式黑板贴图
  function getLabChalkboardTexture() {
    if (_texCache.labChalk) return _texCache.labChalk;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#244738';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#8b572a';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 494, 302);

    ctx.fillStyle = 'rgba(245, 252, 240, 0.92)';
    ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('防狼发明 308 号：超级弹簧鞋', 36, 62);
    ctx.font = '24px monospace';
    ctx.fillStyle = '#a8f0d8';
    ctx.fillText('F = k * Δx   |   E = mc²', 36, 114);
    ctx.fillStyle = '#ffe58f';
    ctx.fillText('青草浓缩液 + 50g = 极速推进', 36, 162);

    // 简笔手绘防狼草图
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(395, 225, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(372, 215);
    ctx.lineTo(388, 225);
    ctx.moveTo(418, 215);
    ctx.lineTo(402, 225);
    ctx.stroke();
    ctx.font = '20px "PingFang SC", sans-serif';
    ctx.fillStyle = '#ffb3b3';
    ctx.fillText('⚠ 灰太狼克星', 330, 290);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache.labChalk = tex;
    return tex;
  }

  // Step 3 精细化：羊村广场木质公告栏贴图
  function getNoticeBoardTexture() {
    if (_texCache.noticeBoard) return _texCache.noticeBoard;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#b9834c';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#6c3e18';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 494, 302);

    var notes = [
      { x: 34, y: 38, w: 132, h: 175, bg: '#fff5b8', t1: '防狼通知', t2: '夜晚关好\n羊村铁门!', pin: '#e84545' },
      { x: 190, y: 46, w: 136, h: 190, bg: '#d9f7ff', t1: '青草节', t2: '广场庆典\n免费领蛋糕', pin: '#2d8cf0' },
      { x: 348, y: 36, w: 130, h: 165, bg: '#ffdce9', t1: '寻物启事', t2: '懒羊羊丢\n了一袋薯片', pin: '#ff4f96' }
    ];
    notes.forEach(function (n) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(n.x + 5, n.y + 5, n.w, n.h);
      ctx.fillStyle = n.bg;
      ctx.fillRect(n.x, n.y, n.w, n.h);
      ctx.fillStyle = n.pin;
      ctx.beginPath();
      ctx.arc(n.x + n.w * 0.5, n.y + 14, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#362312';
      ctx.textAlign = 'center';
      ctx.font = 'bold 22px "PingFang SC", sans-serif';
      ctx.fillText(n.t1, n.x + n.w * 0.5, n.y + 54);
      ctx.font = '18px "PingFang SC", sans-serif';
      var lines = n.t2.split('\n');
      ctx.fillText(lines[0], n.x + n.w * 0.5, n.y + 98);
      ctx.fillText(lines[1], n.x + n.w * 0.5, n.y + 128);
    });

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache.noticeBoard = tex;
    return tex;
  }

  function getRopeTexture() {
    if (_texCache.rope) return _texCache.rope;
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#d7b57a';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = '#9c7740';
    ctx.lineWidth = 6;
    for (var i = -128; i < 256; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 244, 212, 0.45)';
    ctx.lineWidth = 2.5;
    for (var j = -128; j < 256; j += 16) {
      ctx.beginPath();
      ctx.moveTo(j + 4, 0);
      ctx.lineTo(j + 132, 128);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 1);
    setSRGB(tex);
    _texCache.rope = tex;
    return tex;
  }

  function getWaterTexture() {
    if (_texCache.water) return _texCache.water;
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#36b3e6';
    ctx.fillRect(0, 0, size, size);

    for (var i = 0; i < 36; i++) {
      var x = (i * 29) % size;
      var y = (i * 47) % size;
      ctx.fillStyle = (i % 2 === 0) ? 'rgba(182, 242, 255, 0.24)' : 'rgba(20, 108, 158, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, 24 + (i % 16), 5 + (i % 4), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(235, 252, 255, 0.48)';
    ctx.lineWidth = 2;
    for (var w = 0; w < 26; w++) {
      var wy = (w * 19 + 7) % size;
      var wx = (w * 41) % size;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 14, wy - 4, wx + 28, wy);
      ctx.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 24);
    setSRGB(tex);
    _texCache.water = tex;
    return tex;
  }

  function getPalmBarkTexture() {
    if (_texCache.palmBark) return _texCache.palmBark;
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#a87948';
    ctx.fillRect(0, 0, 128, 256);
    for (var y = 0; y < 256; y += 18) {
      ctx.fillStyle = 'rgba(84, 52, 22, 0.34)';
      ctx.fillRect(0, y, 128, 6);
      ctx.fillStyle = 'rgba(232, 198, 146, 0.22)';
      ctx.fillRect(0, y + 6, 128, 3);
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    setSRGB(tex);
    _texCache.palmBark = tex;
    return tex;
  }

  function getRoofTileTexture(baseHex, lineHex) {
    var key = 'roof_' + baseHex + '_' + lineHex;
    if (_texCache[key]) return _texCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = baseHex || '#d95b38';
    ctx.fillRect(0, 0, 256, 256);

    for (var row = 0; row < 8; row++) {
      var y = row * 32;
      ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,15,5,0.08)';
      ctx.fillRect(0, y, 256, 32);
      ctx.fillStyle = lineHex || 'rgba(110, 32, 14, 0.38)';
      ctx.fillRect(0, y + 28, 256, 4);

      ctx.strokeStyle = lineHex || 'rgba(110, 32, 14, 0.25)';
      ctx.lineWidth = 2;
      var offset = (row % 2) * 16;
      for (var x = offset; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    setSRGB(tex);
    _texCache[key] = tex;
    return tex;
  }

  function getThatchTexture() {
    if (_texCache.thatch) return _texCache.thatch;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e5b852';
    ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 480; i++) {
      var x = (i * 19) % 256;
      var y = (i * 43) % 256;
      ctx.strokeStyle = i % 3 === 0 ? '#f6d87a' : (i % 2 === 0 ? '#bd8b2d' : '#d2a23f');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 5) - 2) * 2, y + 22);
      ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    setSRGB(tex);
    _texCache.thatch = tex;
    return tex;
  }

  function getCobbleTexture() {
    if (_texCache.cobble) return _texCache.cobble;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#c8beaa';
    ctx.fillRect(0, 0, 256, 256);

    var tones = ['#ebe2cd', '#e2d7be', '#efe7d6', '#dcd0b6'];
    var rows = 6;
    var cols = 4;
    var rh = 256 / rows;
    var cw = 256 / cols;
    for (var r = 0; r < rows; r++) {
      var shift = (r % 2) * (cw * 0.5);
      for (var c = -1; c <= cols; c++) {
        var bx = c * cw + shift + 3;
        var by = r * rh + 3;
        ctx.fillStyle = tones[(r * 3 + c + 4) % tones.length];
        ctx.fillRect(bx, by, cw - 6, rh - 6);
        ctx.strokeStyle = 'rgba(130, 118, 96, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, cw - 6, rh - 6);
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    setSRGB(tex);
    _texCache.cobble = tex;
    return tex;
  }

  function getTotemTexture(variant) {
    var key = 'totem_' + variant;
    if (_texCache[key]) return _texCache[key];

    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    var ctx = canvas.getContext('2d');

    var bands = variant === 'left'
      ? ['#d94136', '#28363d', '#c9382e']
      : ['#345ca8', '#d96636', '#27313b'];

    var segH = 512 / 3;
    for (var b = 0; b < 3; b++) {
      var y0 = b * segH;
      ctx.fillStyle = bands[b];
      ctx.fillRect(0, y0, 256, segH);

      ctx.fillStyle = '#f2d06b';
      ctx.fillRect(0, y0, 256, 8);

      var cy = y0 + segH * 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(92, cy - 18, 22, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(164, cy - 18, 22, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1b1f26';
      ctx.beginPath();
      ctx.arc(92, cy - 18, 8, 0, Math.PI * 2);
      ctx.arc(164, cy - 18, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff5dc';
      ctx.fillRect(76, cy + 16, 104, 24);
      ctx.strokeStyle = '#1b1f26';
      ctx.lineWidth = 4;
      ctx.strokeRect(76, cy + 16, 104, 24);
      for (var tx = 96; tx < 180; tx += 20) {
        ctx.beginPath();
        ctx.moveTo(tx, cy + 16);
        ctx.lineTo(tx, cy + 40);
        ctx.stroke();
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache[key] = tex;
    return tex;
  }

  function getSheepHeadTotemTexture() {
    if (_texCache.sheepTotem) return _texCache.sheepTotem;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#d29e67';
    ctx.fillRect(0, 0, 512, 384);

    ctx.strokeStyle = 'rgba(98, 56, 22, 0.25)';
    ctx.lineWidth = 4;
    for (var x = 42; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x - 10, 120, x + 10, 260, x, 384);
      ctx.stroke();
    }

    ctx.strokeStyle = '#4e2c11';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(118, 190);
    ctx.quadraticCurveTo(165, 202, 212, 190);
    ctx.moveTo(300, 190);
    ctx.quadraticCurveTo(347, 202, 394, 190);
    ctx.stroke();

    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(232, 270);
    ctx.quadraticCurveTo(256, 290, 280, 270);
    ctx.stroke();

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache.sheepTotem = tex;
    return tex;
  }

  function getClockFaceTexture() {
    if (_texCache.clock) return _texCache.clock;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a321d';
    ctx.lineWidth = 12;
    ctx.stroke();

    for (var h = 0; h < 12; h++) {
      var a = (h / 12) * Math.PI * 2;
      ctx.strokeStyle = '#2d3540';
      ctx.lineWidth = h % 3 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
      ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      ctx.stroke();
    }

    ctx.strokeStyle = '#1f2933';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(74, 114);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(176, 82);
    ctx.stroke();

    ctx.fillStyle = '#d95b38';
    ctx.beginPath();
    ctx.arc(128, 128, 9, 0, Math.PI * 2);
    ctx.fill();

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache.clock = tex;
    return tex;
  }

  function getSchoolPlaqueTexture() {
    if (_texCache.schoolPlaque) return _texCache.schoolPlaque;
    var canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 192;
    var ctx = canvas.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#f3ca7e');
    grad.addColorStop(1, '#d9a152');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 768, 192);

    ctx.strokeStyle = '#8b4e1e';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 754, 178);

    ctx.fillStyle = '#9d4c1c';
    ctx.beginPath();
    ctx.ellipse(86, 98, 22, 28, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3ca7e';
    ctx.beginPath();
    ctx.moveTo(86, 126);
    ctx.lineTo(78, 98);
    ctx.lineTo(94, 98);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 92px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255, 246, 214, 0.72)';
    ctx.fillText('大肥羊学校', 418, 102);
    ctx.fillStyle = '#6c3412';
    ctx.fillText('大肥羊学校', 415, 99);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    _texCache.schoolPlaque = tex;
    return tex;
  }

  function makeStylized(color, opts) {
    opts = opts || {};
    var key = 'std_' + color + '_' + (opts.roughness || 0.82) + '_' + (opts.metalness || 0.04) + '_' +
              (opts.flatShading ? 1 : 0) + '_' + (opts.side || 0) + '_' + (opts.map ? 'm' : '');
    if (!opts.unique && !opts.map && _matCache[key]) return _matCache[key];

    var mat = new THREE.MeshStandardMaterial({
      color: color !== undefined ? color : 0xffffff,
      map: opts.map || null,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.84,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.04,
      vertexColors: !!opts.vertexColors,
      flatShading: !!opts.flatShading,
      side: opts.side !== undefined ? opts.side : THREE.FrontSide,
      transparent: !!opts.transparent,
      opacity: opts.opacity !== undefined ? opts.opacity : 1,
      emissive: opts.emissive || 0x000000,
      emissiveIntensity: opts.emissiveIntensity || 0
    });

    if (!opts.unique && !opts.map) _matCache[key] = mat;
    return mat;
  }

  function makeToon(color, opts) {
    return makeStylized(color, opts);
  }

  function makeLambert(color, opts) {
    return makeStylized(color, opts);
  }

  function makeSignTexture(title, subtitle, bgColor, textColor, borderColor) {
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    var grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, bgColor || '#efd09b');
    grad.addColorStop(1, '#d9ad6c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(105, 60, 24, 0.16)';
    ctx.lineWidth = 3;
    for (var y = 24; y < 244; y += 30) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.bezierCurveTo(170, y + 5, 340, y - 5, 498, y + 2);
      ctx.stroke();
    }

    ctx.strokeStyle = borderColor || '#73411a';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 496, 240);
    ctx.strokeStyle = '#fff1cc';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 468, 212);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 56px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.fillText(title, 258, subtitle ? 104 : 130);
    ctx.fillStyle = textColor || '#462108';
    ctx.fillText(title, 256, subtitle ? 102 : 128);

    if (subtitle) {
      ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#683512';
      ctx.fillText(subtitle, 256, 174);
    }

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    tex.needsUpdate = true;
    return tex;
  }

  QQG.Materials = {
    getGrassDetailTexture: getGrassDetailTexture,
    getWoodTexture: getWoodTexture,
    getPlasterTexture: getPlasterTexture,
    getStripedAwningTexture: getStripedAwningTexture,
    getLabChalkboardTexture: getLabChalkboardTexture,
    getNoticeBoardTexture: getNoticeBoardTexture,
    getRopeTexture: getRopeTexture,
    getWaterTexture: getWaterTexture,
    getPalmBarkTexture: getPalmBarkTexture,
    getRoofTileTexture: getRoofTileTexture,
    getThatchTexture: getThatchTexture,
    getCobbleTexture: getCobbleTexture,
    getTotemTexture: getTotemTexture,
    getSheepHeadTotemTexture: getSheepHeadTotemTexture,
    getClockFaceTexture: getClockFaceTexture,
    getSchoolPlaqueTexture: getSchoolPlaqueTexture,
    makeStylized: makeStylized,
    makeToon: makeToon,
    makeLambert: makeLambert,
    makeSignTexture: makeSignTexture
  };
})(window);

(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});
  var mats = QQG.Materials;
  if (!mats) return;
  var cache = {};

  function setSRGB(tex) {
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if ('encoding' in tex && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }

  // 经典动画版狼堡：紫灰石砖墙 + 散落深浅补丁石块（对照原版动画立面）
  mats.getWolfStoneTexture = function () {
    if (cache.wolfStone) return cache.wolfStone;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#6c5674';
    ctx.fillRect(0, 0, 512, 512);

    // 柔和卡通墙面暗角层次
    var grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(255,235,255,0.06)');
    grad.addColorStop(1, 'rgba(30,18,38,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // 标志性不规则深浅紫灰补丁石砖块（原版动画最具辨识度的墙面特征）
    var patches = [
      [24, 30, 82, 34, '#584461'], [110, 30, 58, 34, '#503d59'],
      [310, 54, 76, 36, '#7b6384'], [390, 54, 62, 36, '#584461'],
      [180, 118, 92, 38, '#533f5c'], [276, 118, 54, 38, '#7e6688'],
      [42, 186, 68, 36, '#7d6586'], [114, 186, 86, 36, '#4d3a55'],
      [350, 220, 96, 36, '#564260'], [450, 220, 48, 36, '#7a6283'],
      [140, 290, 74, 36, '#55415e'], [218, 290, 88, 36, '#4a3852'],
      [28, 368, 94, 38, '#5a4663'], [312, 358, 82, 36, '#7c6486'],
      [398, 358, 72, 36, '#523e5b'], [190, 438, 102, 38, '#584461'],
      [296, 438, 64, 38, '#7d6586'], [60, 444, 72, 34, '#4e3c56']
    ];
    for (var i = 0; i < patches.length; i++) {
      var p = patches[i];
      ctx.fillStyle = p[4];
      ctx.fillRect(p[0], p[1], p[2], p[3]);
      ctx.strokeStyle = 'rgba(34, 22, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(p[0], p[1], p[2], p[3]);
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    setSRGB(tex);
    cache.wolfStone = tex;
    return tex;
  };

  // 经典动画版狼堡：粉红/暗红补丁瓦片锥形尖顶贴图
  mats.getWolfRoofTexture = function () {
    if (cache.wolfRoof) return cache.wolfRoof;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#9c4866';
    ctx.fillRect(0, 0, 256, 256);

    var tileColors = ['#ab5372', '#8a3a57', '#ba6884', '#c9a6b4', '#7a314c'];
    var rows = 8;
    var cols = 6;
    var rh = 256 / rows;
    var cw = 256 / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * (cw * 0.5);
      for (var c = -1; c <= cols; c++) {
        var idx = (r * 7 + c * 3 + 11) % tileColors.length;
        ctx.fillStyle = tileColors[idx];
        ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
        ctx.strokeStyle = 'rgba(42, 14, 28, 0.42)';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    setSRGB(tex);
    cache.wolfRoof = tex;
    return tex;
  };

  // 经典狼堡拱门：灰紫铁木双开门 + 黑色狼爪印徽记
  mats.getWolfDoorTexture = function () {
    if (cache.wolfDoor) return cache.wolfDoor;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 384;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5f536e';
    ctx.fillRect(0, 0, 256, 384);

    // 门板竖纹与黑铁包边
    ctx.strokeStyle = '#241d2e';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 372);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 384);
    ctx.stroke();

    // 门板横铁带与铆钉
    [95, 290].forEach(function (hy) {
      ctx.fillStyle = '#2d2638';
      ctx.fillRect(8, hy, 240, 16);
      ctx.fillStyle = '#8b7fa0';
      for (var rx = 26; rx < 240; rx += 38) {
        ctx.beginPath();
        ctx.arc(rx, hy + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 中央黑色经典狼爪印
    ctx.fillStyle = '#1b1524';
    ctx.beginPath();
    ctx.ellipse(128, 206, 36, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    var toes = [[-42, 152, -0.35], [-16, 134, -0.1], [16, 134, 0.1], [42, 152, 0.35]];
    toes.forEach(function (t) {
      ctx.save();
      ctx.translate(128 + t[0], t[1]);
      ctx.rotate(t[2]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.wolfDoor = tex;
    return tex;
  };

  // 柔和发光圆形雪花精灵贴图（告别生硬方块粒子）
  mats.getSnowflakeTexture = function () {
    if (cache.snowflake) return cache.snowflake;
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.45, 'rgba(242, 250, 255, 0.92)');
    grad.addColorStop(0.75, 'rgba(220, 240, 255, 0.42)');
    grad.addColorStop(1.0, 'rgba(220, 240, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.snowflake = tex;
    return tex;
  };

  // 魔鬼森林标志性“鬼脸树”树皮贴图
  mats.getDevilBarkTexture = function () {
    if (cache.devilBark) return cache.devilBark;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#4f463c';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(26, 20, 24, 0.45)';
    ctx.lineWidth = 4;
    for (var x = 12; x < 256; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x - 10, 90, x + 12, 170, x, 256);
      ctx.stroke();
    }

    // 树干正面卡通幽暗鬼脸（空洞双三角眼 + 锯齿大嘴）
    ctx.fillStyle = '#18121c';
    ctx.beginPath();
    ctx.moveTo(78, 92); ctx.lineTo(114, 108); ctx.lineTo(84, 126); ctx.closePath();
    ctx.moveTo(178, 92); ctx.lineTo(142, 108); ctx.lineTo(172, 126); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d4ff6b';
    ctx.beginPath();
    ctx.arc(96, 109, 5, 0, Math.PI * 2);
    ctx.arc(160, 109, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18121c';
    ctx.beginPath();
    ctx.moveTo(84, 162);
    ctx.lineTo(106, 150); ctx.lineTo(128, 164); ctx.lineTo(150, 150); ctx.lineTo(172, 162);
    ctx.lineTo(156, 192); ctx.lineTo(128, 180); ctx.lineTo(100, 192);
    ctx.closePath();
    ctx.fill();

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.devilBark = tex;
    return tex;
  };

  // Step 4：狼堡一楼大厅棋盘格石砖地板贴图
  mats.getWolfHallFloorTexture = function () {
    if (cache.wolfFloor) return cache.wolfFloor;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    for (var y = 0; y < 4; y++) {
      for (var x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#4d4160' : '#392f4a';
        ctx.fillRect(x * 64, y * 64, 64, 64);
        ctx.strokeStyle = 'rgba(20, 16, 28, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * 64, y * 64, 64, 64);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    setSRGB(tex);
    cache.wolfFloor = tex;
    return tex;
  };

  // Step 4：灰太狼《抓羊大计 1001 号》作战黑板贴图
  mats.getWolfPlanBoardTexture = function () {
    if (cache.wolfPlan) return cache.wolfPlan;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#262133';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#6c3b4c';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 496, 304);

    ctx.fillStyle = '#ff7096';
    ctx.font = 'bold 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('抓羊大计 1001 号（必胜！）', 34, 58);

    ctx.fillStyle = '#f5e8ff';
    ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('1. 偷偷溜过青青河木板吊桥', 38, 108);
    ctx.fillText('2. 克隆机伪装大肥羊潜入羊村', 38, 148);
    ctx.fillText('3. 抓回肥羊 → 放进中央大铁锅！', 38, 188);

    ctx.fillStyle = '#ffd447';
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('※ 完不成任务 = 红太狼平底锅 × 10', 38, 250);
    ctx.fillStyle = '#9ee8ff';
    ctx.font = 'italic 20px "PingFang SC", sans-serif';
    ctx.fillText('—— “我一定会回来的！”', 250, 290);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.wolfPlan = tex;
    return tex;
  };

  // v1.3.0：慢羊羊实验室银白淡紫科幻网格地板贴图
  mats.getLabGridFloorTexture = function () {
    if (cache.labGridFloor) return cache.labGridFloor;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#dde3f2';
    ctx.fillRect(0, 0, 256, 256);

    for (var y = 0; y < 4; y++) {
      for (var x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#e6ebf7' : '#d2d9ec';
        ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
        ctx.strokeStyle = '#9aa7c7';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * 64 + 1, y * 64 + 1, 62, 62);
        // 边角小铆钉点
        ctx.fillStyle = '#8b99bb';
        ctx.fillRect(x * 64 + 6, y * 64 + 6, 4, 4);
        ctx.fillRect(x * 64 + 54, y * 64 + 54, 4, 4);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    setSRGB(tex);
    cache.labGridFloor = tex;
    return tex;
  };

  // v1.3.0：羊村食堂木框招牌菜单黑板贴图
  mats.getCanteenMenuTexture = function () {
    if (cache.canteenMenu) return cache.canteenMenu;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2d4739';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#a86434';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 494, 302);

    ctx.fillStyle = '#ffe57f';
    ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('🌿 羊村食堂 · 今日招牌', 76, 62);

    ctx.strokeStyle = 'rgba(255,229,127,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 78);
    ctx.lineTo(470, 78);
    ctx.stroke();

    ctx.fillStyle = '#f4fff4';
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('🍰 双层鲜嫩青草蛋糕 …… 免费无限续', 46, 128);
    ctx.fillText('🍓 美羊羊草莓青草布丁 … 人气第一', 46, 174);
    ctx.fillText('🥗 晨露三叶草沙拉 ……… 清爽解腻', 46, 220);
    ctx.fillStyle = '#ffb3c6';
    ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('※ 提醒懒羊羊：饭后记得留两块给沸羊羊！', 46, 272);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.canteenMenu = tex;
    return tex;
  };

  // v1.3.0：大肥羊学校教室侧墙视力表与班级光荣榜贴图
  mats.getEyeChartTexture = function () {
    if (cache.eyeChart) return cache.eyeChart;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 384;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffef7';
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#b97a45';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, 244, 372);

    ctx.fillStyle = '#2d6a4f';
    ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('大肥羊学校视力表', 38, 44);

    ctx.fillStyle = '#1f2937';
    var rows = [
      { y: 105, size: 54, txt: 'E   ヨ' },
      { y: 158, size: 40, txt: 'Ш  E  M' },
      { y: 204, size: 30, txt: 'E  ヨ  Ш  M' },
      { y: 244, size: 22, txt: 'ヨ  M  E  Ш  E' },
      { y: 278, size: 17, txt: 'E  Ш  ヨ  E  M  Ш' }
    ];
    for (var i = 0; i < rows.length; i++) {
      ctx.font = 'bold ' + rows[i].size + 'px monospace';
      ctx.fillText(rows[i].txt, 34, rows[i].y);
    }

    ctx.fillStyle = '#e65b38';
    ctx.font = 'bold 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('★ 爱护眼睛 · 警惕灰太狼', 28, 342);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.eyeChart = tex;
    return tex;
  };

  // v1.3.0：大肥羊学校教室侧墙青青草原风景挂画贴图
  mats.getLandscapePaintingTexture = function () {
    if (cache.landscapePaint) return cache.landscapePaint;
    var canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    var sky = ctx.createLinearGradient(0, 0, 0, 170);
    sky.addColorStop(0, '#6bc5ff');
    sky.addColorStop(1, '#d9f4ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 384, 256);

    // 太阳与白云
    ctx.fillStyle = '#ffe566';
    ctx.beginPath();
    ctx.arc(312, 54, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    [[86, 58, 22], [108, 52, 26], [130, 58, 20], [218, 72, 18], [238, 68, 22]].forEach(function (c) {
      ctx.beginPath();
      ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2);
      ctx.fill();
    });

    // 远山与草原
    ctx.fillStyle = '#73c66b';
    ctx.beginPath();
    ctx.moveTo(0, 175);
    ctx.quadraticCurveTo(95, 115, 200, 162);
    ctx.quadraticCurveTo(300, 118, 384, 168);
    ctx.lineTo(384, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#53b450';
    ctx.beginPath();
    ctx.moveTo(0, 205);
    ctx.quadraticCurveTo(160, 168, 384, 208);
    ctx.lineTo(384, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#9c5a2b';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 370, 242);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.landscapePaint = tex;
    return tex;
  };

  // v1.3.5：美羊羊家 1F 原版淡蓝牵牛花藤壁纸贴图
  mats.getMorningGloryWallpaperTexture = function () {
    if (cache.morningGlory) return cache.morningGlory;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#dff2ff';
    ctx.fillRect(0, 0, 256, 256);

    // 竖向淡雅条纹底
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (var sx = 0; sx < 256; sx += 32) {
      ctx.fillRect(sx, 0, 12, 256);
    }
    // 缠绕绿色花藤
    ctx.strokeStyle = '#6ec47c';
    ctx.lineWidth = 4;
    for (var vx = 42; vx < 256; vx += 84) {
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.bezierCurveTo(vx - 26, 80, vx + 26, 170, vx, 256);
      ctx.stroke();
      // 嫩绿心形叶片
      [48, 128, 208].forEach(function (vy, idx) {
        ctx.fillStyle = '#5eb86e';
        ctx.beginPath();
        ctx.ellipse(vx + (idx % 2 === 0 ? 12 : -12), vy, 10, 6, idx % 2 === 0 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();
        // 粉紫牵牛花喇叭花朵
        ctx.fillStyle = idx % 2 === 0 ? '#ff8ec6' : '#b78cff';
        ctx.beginPath();
        ctx.arc(vx + (idx % 2 === 0 ? -14 : 14), vy + 10, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.arc(vx + (idx % 2 === 0 ? -14 : 14), vy + 10, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    setSRGB(tex);
    cache.morningGlory = tex;
    return tex;
  };

  // v1.3.5：五位小羊住宅专属精致相框挂画/奖状/海报贴图
  mats.getPortraitTexture = function (type) {
    var key = 'portrait_' + type;
    if (cache[key]) return cache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    if (type === 'xi') {
      ctx.fillStyle = '#d9f1ff';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 240, 240);
      // 蓝色丝带 + 大金铃铛徽章
      ctx.fillStyle = '#2d8cf0';
      ctx.fillRect(46, 78, 164, 24);
      ctx.fillStyle = '#ffd447';
      ctx.beginPath();
      ctx.arc(128, 138, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c28312';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#5c3c08';
      ctx.fillRect(102, 136, 52, 8);
      ctx.beginPath();
      ctx.arc(128, 152, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('喜羊羊 · 草原之星', 34, 222);
    } else if (type === 'mei') {
      ctx.fillStyle = '#ffe6f2';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#ff6aa8';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 240, 240);
      // 粉红大蝴蝶结 + 玫瑰
      ctx.fillStyle = '#ff4f96';
      ctx.beginPath();
      ctx.ellipse(90, 118, 38, 26, -0.25, 0, Math.PI * 2);
      ctx.ellipse(166, 118, 38, 26, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff85b8';
      ctx.beginPath();
      ctx.arc(128, 118, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b81d5d';
      ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('美羊羊 · 花房画廊', 34, 214);
    } else if (type === 'lan') {
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#e5992c';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 240, 240);
      // 标志性冰激凌卷 + 午睡云朵
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(128, 154, 52, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(128, 128, 40, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(128, 102, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d9b56c';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#8c4b08';
      ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('懒羊羊 · 零食万岁', 34, 216);
    } else if (type === 'fei') {
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#ff7849';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 240, 240);
      // 燃烧篮球与冠军金星
      ctx.fillStyle = '#ff7838';
      ctx.beginPath();
      ctx.arc(128, 118, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(80, 118); ctx.lineTo(176, 118);
      ctx.moveTo(128, 70); ctx.lineTo(128, 166);
      ctx.stroke();
      ctx.fillStyle = '#ffe57f';
      ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('沸羊羊 · 草原冠军', 34, 216);
    } else {
      ctx.fillStyle = '#f3ebff';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#8c66d9';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 240, 240);
      ctx.fillStyle = '#ff6b8b';
      ctx.beginPath();
      ctx.arc(110, 112, 24, 0, Math.PI * 2);
      ctx.arc(146, 112, 24, 0, Math.PI * 2);
      ctx.moveTo(88, 122); ctx.lineTo(128, 168); ctx.lineTo(168, 122);
      ctx.fill();
      ctx.fillStyle = '#4c2889';
      ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('暖羊羊 · 模范班长', 34, 216);
    }

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache[key] = tex;
    return tex;
  };

  // v1.3.5：慢羊羊实验室蓝屏科研监控画面贴图（0=防狼声呐雷达, 1=生物培养舱波形数据）
  mats.getLabMonitorTexture = function (variant) {
    var key = 'labMon_' + (variant || 0);
    if (cache[key]) return cache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d2b52';
    ctx.fillRect(0, 0, 256, 160);

    // 科技网格
    ctx.strokeStyle = 'rgba(92, 196, 255, 0.22)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < 256; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, 160); ctx.stroke();
    }
    for (var gy = 0; gy < 160; gy += 24) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(256, gy); ctx.stroke();
    }

    if (variant === 1) {
      // 波形与培养数据
      ctx.strokeStyle = '#7eff5c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (var wx = 10; wx <= 246; wx += 8) {
        var wy = 86 + Math.sin(wx * 0.08) * 28 + Math.cos(wx * 0.19) * 10;
        if (wx === 10) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.fillStyle = '#9ee8ff';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('BIO-TANK SYNC: 99.4%', 16, 28);
      ctx.fillStyle = '#7eff5c';
      ctx.fillText('STATUS: OPTIMAL', 16, 144);
    } else {
      // 防狼声呐圆盘雷达
      ctx.strokeStyle = '#52f2c8';
      ctx.lineWidth = 2;
      [22, 42, 60].forEach(function (rr) {
        ctx.beginPath(); ctx.arc(82, 82, rr, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.fillStyle = 'rgba(82, 242, 200, 0.25)';
      ctx.beginPath(); ctx.moveTo(82, 82); ctx.arc(82, 82, 60, -0.7, 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5a5f';
      ctx.beginPath(); ctx.arc(114, 56, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ee8ff';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText('防狼雷达在线', 152, 48);
      ctx.fillStyle = '#ffd447';
      ctx.fillText('东岸: 灰太狼', 152, 82);
      ctx.fillStyle = '#7eff5c';
      ctx.fillText('羊村: 安全', 152, 116);
    }
    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache[key] = tex;
    return tex;
  };

  // v1.3.5：格仔织纹地毯贴图
  mats.getPlaidRugTexture = function (c1, c2, c3) {
    var key = 'plaid_' + c1 + '_' + c2 + '_' + c3;
    if (cache[key]) return cache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = c1 || '#e8f5ff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = c2 || 'rgba(88, 168, 240, 0.45)';
    for (var i = 0; i < 256; i += 32) {
      ctx.fillRect(i, 0, 14, 256);
      ctx.fillRect(0, i, 256, 14);
    }
    ctx.strokeStyle = c3 || 'rgba(42, 108, 184, 0.5)';
    ctx.lineWidth = 2;
    for (var j = 16; j < 256; j += 32) {
      ctx.beginPath(); ctx.moveTo(j, 0); ctx.lineTo(j, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(256, j); ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    setSRGB(tex);
    cache[key] = tex;
    return tex;
  };

  // v1.4.0：狼堡专属挂画与发明蓝图贴图（hong=红太狼肖像, family=狼堡全家福, hui_crayon=小灰灰涂鸦, blueprint=抓羊机蓝图）
  mats.getWolfPortraitTexture = function (type) {
    var key = 'wolfPort_' + type;
    if (cache[key]) return cache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');

    if (type === 'hong') {
      var bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#4a1938');
      bg.addColorStop(1, '#220b1c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#d4a644';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, 242, 242);
      // 红袍披肩 + 金色王冠
      ctx.fillStyle = '#b52246';
      ctx.beginPath();
      ctx.moveTo(56, 232); ctx.quadraticCurveTo(128, 125, 200, 232); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2e8f5';
      ctx.beginPath(); ctx.arc(128, 134, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd447';
      ctx.beginPath();
      ctx.moveTo(92, 102); ctx.lineTo(104, 62); ctx.lineTo(128, 86); ctx.lineTo(152, 62); ctx.lineTo(164, 102); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(128, 88, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe599';
      ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('本宫最美 · 红太狼', 36, 224);
    } else if (type === 'family') {
      ctx.fillStyle = '#36234a';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#c49347';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, 242, 242);
      // 灰太狼(左)、红太狼(右)、小灰灰(中)剪影
      ctx.fillStyle = '#7e8394';
      ctx.beginPath(); ctx.arc(76, 132, 32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2a93b';
      ctx.fillRect(48, 88, 56, 20);
      ctx.fillStyle = '#9b8ca8';
      ctx.beginPath(); ctx.arc(180, 128, 32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd447';
      ctx.beginPath(); ctx.moveTo(158, 96); ctx.lineTo(180, 68); ctx.lineTo(202, 96); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b4bac9';
      ctx.beginPath(); ctx.arc(128, 166, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe57f';
      ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('狼堡幸福一家人', 50, 224);
    } else if (type === 'hui_crayon') {
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#52a8f2';
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, 244, 244);
      // 蜡笔太阳与绿草地
      ctx.fillStyle = '#ffcf40';
      ctx.beginPath(); ctx.arc(54, 54, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7ae06c';
      ctx.fillRect(14, 178, 228, 64);
      // 小灰灰与喜羊羊手拉手火柴人
      ctx.strokeStyle = '#6c7a89';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(92, 126, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(92, 144); ctx.lineTo(92, 184); ctx.moveTo(74, 158); ctx.lineTo(128, 158); ctx.stroke();
      ctx.strokeStyle = '#3b82f6';
      ctx.beginPath(); ctx.arc(164, 126, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(164, 144); ctx.lineTo(164, 184); ctx.moveTo(128, 158); ctx.lineTo(182, 158); ctx.stroke();
      ctx.fillStyle = '#ff5a79';
      ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('小灰灰 ♥ 好朋友', 46, 224);
    } else {
      // 灰太狼绝密发明蓝图
      ctx.fillStyle = '#14335c';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(130, 210, 255, 0.25)';
      ctx.lineWidth = 1;
      for (var g = 0; g < 256; g += 20) {
        ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(256, g); ctx.stroke();
      }
      ctx.strokeStyle = '#9ee8ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 12, 232, 232);
      ctx.strokeRect(76, 86, 104, 88);
      ctx.beginPath(); ctx.moveTo(76, 86); ctx.lineTo(128, 42); ctx.lineTo(180, 86); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(86, 174); ctx.lineTo(54, 210); ctx.moveTo(170, 174); ctx.lineTo(202, 210); ctx.stroke();
      ctx.fillStyle = '#ffe57f';
      ctx.font = 'bold 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('绝密 · 移动狼堡机甲', 42, 232);
    }

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache[key] = tex;
    return tex;
  };

  // v1.4.0：狼堡 3F 大厨房《全羊宴 108 种做法》菜谱黑板贴图
  mats.getWolfRecipeTexture = function () {
    if (cache.wolfRecipe) return cache.wolfRecipe;
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#241b2e';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#7d4a5d';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 496, 304);

    ctx.fillStyle = '#ff85a2';
    ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('🍳 狼堡御膳房 · 全羊宴菜谱', 42, 58);
    ctx.fillStyle = '#f5e8ff';
    ctx.font = '23px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('① 清蒸喜羊羊（火候：大火急攻）', 42, 114);
    ctx.fillText('② 炭烤懒羊羊（特肥 · 少放葱花）', 42, 158);
    ctx.fillText('③ 爆炒沸羊羊（筋道 · 需加猛料）', 42, 202);
    ctx.fillStyle = '#8ef576';
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('※ 今日实际供应：青蛙蛋花汤 × 3 碗', 42, 266);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.wolfRecipe = tex;
    return tex;
  };

  // v1.4.0：狼堡实验室与 4F 机库暗紫荧光监控屏贴图
  mats.getWolfConsoleTexture = function () {
    if (cache.wolfConsole) return cache.wolfConsole;
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181026';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = 'rgba(192, 112, 255, 0.3)';
    ctx.lineWidth = 1;
    for (var x = 0; x < 256; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 160); ctx.stroke();
    }
    ctx.strokeStyle = '#c070ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var px = 12; px <= 244; px += 10) {
      var py = 86 + Math.sin(px * 0.1) * 26;
      if (px === 12) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('WOLF-OS // KL-001', 16, 28);
    ctx.fillStyle = '#9ee040';
    ctx.fillText('SHEEP SCAN: 5 DETECTED', 16, 142);

    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.wolfConsole = tex;
    return tex;
  };

  // v1.4.5：路灯与灯笼暖光晕精灵贴图（雪夜氛围核心）
  mats.getLanternHaloTexture = function () {
    if (cache.lanternHalo) return cache.lanternHalo;
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 245, 200, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 210, 115, 0.72)');
    grad.addColorStop(0.62, 'rgba(255, 165, 65, 0.24)');
    grad.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.lanternHalo = tex;
    return tex;
  };

  // v1.5.0：纯白径向柔光精灵贴图（可自由着色为暖橙火把、幽灵绿灯、狼堡紫窗或月光水辉）
  mats.getSoftGlowTexture = function () {
    if (cache.softGlow) return cache.softGlow;
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.26, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(canvas);
    setSRGB(tex);
    cache.softGlow = tex;
    return tex;
  };
})(window);
