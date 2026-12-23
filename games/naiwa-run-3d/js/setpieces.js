/* 奶蛙快跑 · 三大深渊奇观场景与 4 种立体障碍物
 * ------------------------------------------------------------------
 * 独立模块，导出 SR.Setpieces，严格对齐 config.js / world.js / game.js：
 * - 3 条跑道精确 X 坐标：SR.CONFIG.LANES = [-2.2, 0, 2.2]（LANE_W = 2.2，TRACK_HALF = 3.6）
 * - 奔跑方向：-Z（z 递减，distance = -player.z），支持 SR.World.getBaseHeight(z) 坡度贴合
 * - 暖萌软陶低多边形材质与共用几何体/纹理，零逐帧对象分配，手机端稳定流畅
 *
 * 三大深渊奇观：
 *   - ice_chasm_vine   「抓藤蔓跳冰窟」（22~26m 冰窟 + 1.1s 钟摆藤蔓摆荡 + 暴走自动抓握）
 *   - zipline_cliff    「悬崖高空滑钩锁」（28~34m 冰谷 + 高低木塔斜拉钢缆 + 1.45s 俯冲飞驰）
 *   - tightrope_bridge 「冰渊高空走钢丝」（22~28m 冰谷 + 指定跑道窄钢缆踏条 + 30m 导向箭头光带）
 * 4 种立体障碍（优先读取 SR.CONFIG.SETPIECES.UNLOCK_DIST）：
 *   - rolling_snowball 滚落大雪球（单道迎面滚来 + 实时贴合坡度 + 雪尘）
 *   - icicle_gate      冰柱矮拱门（单/双道锯齿冰锥 + 蓝色冷光低通道，必须下滑钻过）
 *   - cracked_ice      裂纹薄冰陷阱（贴地发光龟裂冰面，软惩罚减速+贴背警告）
 *   - sliding_log      横移雪原滚木（雪地滑槽轨道预警，相邻跑道间平滑正弦横滑）
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};

  // 安全读取全局配置与 Three.js（支持脚本加载顺序弹性）
  function getCfg() {
    var c = SR.CONFIG || {};
    return {
      LANES: c.LANES || [-2.2, 0, 2.2],
      LANE_W: c.LANE_W || 2.2,
      TRACK_HALF: c.TRACK_HALF || 3.6,
      VIEW_BEHIND: c.VIEW_BEHIND || 30,
      PLAYER_HALF_W: c.PLAYER_HALF_W || 0.32,
      PLAYER_H: c.PLAYER_H || 1.1,
      PLAYER_SLIDE_H: c.PLAYER_SLIDE_H || 0.5,
      PLAYER_HALF_D: c.PLAYER_HALF_D || 0.28,
      NEAR_MISS_SCORE: c.NEAR_MISS_SCORE || 40
    };
  }

  // 优先读取 SR.CONFIG.SETPIECES.UNLOCK_DIST，确保与 config.js 数值完全统一
  function getUnlockDist() {
    var spCfg = (SR.CONFIG && SR.CONFIG.SETPIECES) || {};
    var u = spCfg.UNLOCK_DIST || {};
    return {
      ice_chasm_vine: typeof u.ice_chasm_vine === 'number' ? u.ice_chasm_vine : (typeof spCfg.CHASM_FIRST_MIN === 'number' ? spCfg.CHASM_FIRST_MIN : 350),
      zipline_cliff: typeof u.zipline_cliff === 'number' ? u.zipline_cliff : 550,
      tightrope_bridge: typeof u.tightrope_bridge === 'number' ? u.tightrope_bridge : 480,
      rolling_snowball: typeof u.rolling_snowball === 'number' ? u.rolling_snowball : 250,
      icicle_gate: typeof u.icicle_gate === 'number' ? u.icicle_gate : 340,
      cracked_ice: typeof u.cracked_ice === 'number' ? u.cracked_ice : 460,
      sliding_log: typeof u.sliding_log === 'number' ? u.sliding_log : 620
    };
  }

  // 安全查询任意世界 Z 坐标的地形起伏基准高度
  function getBaseY(z) {
    return (SR.World && typeof SR.World.getBaseHeight === 'function') ? SR.World.getBaseHeight(z) : 0;
  }

  function isChasmSetpiece(item) {
    return !!item && (
      item.type === 'ice_chasm_vine' ||
      item.type === 'zipline_cliff' ||
      item.type === 'tightrope_bridge'
    );
  }

  // 角色抓握藤蔓时，手部挂点与角色脚底 y 的高度差（对齐 models.js TARGET_HEIGHT = 1.22）
  var HAND_HEIGHT_OFFSET = 1.05;
  var VINE_SEGMENTS = 8;
  var VINE_SWING_DURATION = 1.1;
  var VINE_FLY_SCORE = 300;
  var VINE_FANCY_SCORE = 200;

  // 悬崖高空滑钩锁常量
  var ZIPLINE_SEGMENTS = 8;
  var ZIPLINE_DURATION = 1.45;
  var ZIPLINE_GRAB_SCORE = 320;
  var ZIPLINE_LAND_SCORE = 180;

  var scene = null;
  var lowQuality = false;
  var sharedReady = false;
  var geoms = {};
  var mats = {};
  var texs = {};

  var activeSetpieces = [];
  var nextId = 1;
  var elapsed = 0;
  var pendingJumpAction = false;

  // 复用的临时向量与四元数（零逐帧 GC）
  var _vUp = null;
  var _vA = null;
  var _vB = null;
  var _vMid = null;
  var _vDir = null;
  var _vP0 = null;
  var _vP1 = null;
  var _vP2 = null;
  var _quat = null;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function ensureScratch() {
    var THREE = global.THREE;
    if (!THREE || _vUp) return;
    _vUp = new THREE.Vector3(0, 1, 0);
    _vA = new THREE.Vector3();
    _vB = new THREE.Vector3();
    _vMid = new THREE.Vector3();
    _vDir = new THREE.Vector3();
    _vP0 = new THREE.Vector3();
    _vP1 = new THREE.Vector3();
    _vP2 = new THREE.Vector3();
    _quat = new THREE.Quaternion();
  }

  // ------------------------------------------------------------------
  // 共享程序化 CanvasTexture 生成（仅初始化一次，极低显存）
  // ------------------------------------------------------------------
  function makeCanvasTexture(w, h, drawFn, repeatX, repeatY) {
    var THREE = global.THREE;
    if (typeof document === 'undefined' || !THREE) return null;
    var cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    var ctx = cv.getContext('2d');
    drawFn(ctx, w, h);
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    if (repeatX || repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    tex.needsUpdate = true;
    return tex;
  }

  function buildSharedTextures() {
    // 1. 黄黑警示条纹（裂谷前后踏板与警示桩）
    texs.warning = makeCanvasTexture(128, 64, function (ctx, w, h) {
      ctx.fillStyle = '#ffd038';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#252a30';
      for (var x = -h; x < w + h; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 16, 0);
        ctx.lineTo(x + 16 - h * 0.65, h);
        ctx.lineTo(x - h * 0.65, h);
        ctx.closePath();
        ctx.fill();
      }
      // 柔和木纹高光边线
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
    }, 3, 1);

    // 2. 深邃冰窟深渊纹理（深幽冰蓝谷底 + 边缘冰晶寒光）
    texs.chasmAbyss = makeCanvasTexture(256, 256, function (ctx, w, h) {
      var grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0.0, '#4bc3f2');
      grad.addColorStop(0.10, '#164c7d');
      grad.addColorStop(0.28, '#0b2545');
      grad.addColorStop(0.50, '#071830');
      grad.addColorStop(0.72, '#0b2545');
      grad.addColorStop(0.90, '#164c7d');
      grad.addColorStop(1.0, '#4bc3f2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 前后断崖阴影渐深
      var vGrad = ctx.createLinearGradient(0, 0, 0, h);
      vGrad.addColorStop(0.0, 'rgba(135, 224, 255, 0.55)');
      vGrad.addColorStop(0.09, 'rgba(18, 68, 118, 0.25)');
      vGrad.addColorStop(0.5, 'rgba(5, 18, 38, 0.0)');
      vGrad.addColorStop(0.91, 'rgba(18, 68, 118, 0.25)');
      vGrad.addColorStop(1.0, 'rgba(135, 224, 255, 0.55)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, w, h);

      // 谷底隐约透出的深冰晶折光线
      ctx.strokeStyle = 'rgba(122, 222, 255, 0.24)';
      ctx.lineWidth = 2;
      for (var i = 0; i < 9; i++) {
        var yy = 24 + i * 26;
        ctx.beginPath();
        ctx.moveTo(22, yy);
        ctx.lineTo(95 + (i % 3) * 20, yy + ((i % 2) ? 10 : -8));
        ctx.lineTo(170 - (i % 2) * 18, yy + 6);
        ctx.lineTo(234, yy - 4);
        ctx.stroke();
      }
    });

    // 3. 寒雾柔光面片（谷底缓缓浮动）
    texs.mist = makeCanvasTexture(128, 128, function (ctx, w, h) {
      var rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
      rg.addColorStop(0.0, 'rgba(220, 248, 255, 0.62)');
      rg.addColorStop(0.45, 'rgba(170, 232, 255, 0.34)');
      rg.addColorStop(1.0, 'rgba(140, 220, 255, 0.0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    });

    // 4. 裂纹薄冰陷阱纹理（深蓝龟裂冰面 + 亮白冰裂纹）
    texs.crackedIce = makeCanvasTexture(256, 256, function (ctx, w, h) {
      // 深幽冰蓝底色（与周围白雪强烈反差）
      var bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 18, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0.0, '#10538c');
      bg.addColorStop(0.58, '#1d7ec4');
      bg.addColorStop(0.88, '#66ccf5');
      bg.addColorStop(1.0, '#d8f5ff');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 冰下暗影冰裂
      var cx = w * 0.5;
      var cy = h * 0.5;
      var rays = [
        [0, 0, 12, 18], [0, 0, 118, 8], [0, 0, 242, 26],
        [0, 0, 248, 140], [0, 0, 224, 244], [0, 0, 110, 250],
        [0, 0, 14, 234], [0, 0, 8, 116]
      ];
      ctx.strokeStyle = 'rgba(7, 32, 66, 0.65)';
      ctx.lineWidth = 5;
      rays.forEach(function (r) {
        var mx = (cx + r[2]) * 0.5 + (r[3] - cy) * 0.14;
        var my = (cy + r[3]) * 0.5 - (r[2] - cx) * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(mx, my);
        ctx.lineTo(r[2], r[3]);
        ctx.stroke();
      });

      // 发光亮白青色裂纹
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 2.6;
      rays.forEach(function (r) {
        var mx = (cx + r[2]) * 0.5 + (r[3] - cy) * 0.14;
        var my = (cy + r[3]) * 0.5 - (r[2] - cx) * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(mx, my);
        ctx.lineTo(r[2], r[3]);
        ctx.stroke();
      });

      // 环形次级裂纹
      ctx.strokeStyle = 'rgba(224, 250, 255, 0.85)';
      ctx.lineWidth = 2;
      [44, 84].forEach(function (rad, idx) {
        ctx.beginPath();
        for (var a = 0; a <= 8; a++) {
          var ang = (a / 8) * Math.PI * 2 + idx * 0.3;
          var rr = rad + ((a % 2 === 0) ? 7 : -6);
          var px = cx + Math.cos(ang) * rr;
          var py = cy + Math.sin(ang) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      });

      // 四周积雪冻边
      ctx.strokeStyle = '#eef9ff';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    });

    // 5. 横移滚木雪地滑槽轨道预警纹理
    texs.slideTrack = makeCanvasTexture(256, 64, function (ctx, w, h) {
      ctx.fillStyle = '#cbe7fa';
      ctx.fillRect(0, 0, w, h);
      // 两条深冰蓝滑轨槽
      ctx.fillStyle = '#3d89bf';
      ctx.fillRect(0, 10, w, 10);
      ctx.fillRect(0, h - 20, w, 10);
      // 亮白霜痕
      ctx.fillStyle = '#eef9ff';
      ctx.fillRect(0, 12, w, 3);
      ctx.fillRect(0, h - 18, w, 3);
      // 双向预警箭头（告诉玩家这里有左右滑动物体）
      ctx.fillStyle = '#ff9c24';
      for (var x = 24; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x - 10, h * 0.5);
        ctx.lineTo(x + 2, h * 0.5 - 7);
        ctx.lineTo(x + 2, h * 0.5 + 7);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x + 32, h * 0.5);
        ctx.lineTo(x + 20, h * 0.5 - 7);
        ctx.lineTo(x + 20, h * 0.5 + 7);
        ctx.closePath();
        ctx.fill();
      }
    }, 2, 1);

    // 6. 走钢丝导向箭头光带纹理（朝 -Z 方向闪烁指引，提前 30m 一眼看清目标跑道）
    texs.guideArrow = makeCanvasTexture(128, 256, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      var bg = ctx.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0.0, 'rgba(255, 210, 63, 0.0)');
      bg.addColorStop(0.18, 'rgba(255, 210, 63, 0.24)');
      bg.addColorStop(0.5, 'rgba(255, 240, 138, 0.42)');
      bg.addColorStop(0.82, 'rgba(255, 210, 63, 0.24)');
      bg.addColorStop(1.0, 'rgba(255, 210, 63, 0.0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 两侧亮金导边
      ctx.fillStyle = 'rgba(255, 224, 96, 0.82)';
      ctx.fillRect(10, 0, 5, h);
      ctx.fillRect(w - 15, 0, 5, h);

      // 3 枚向上（-Z 奔跑方向）醒目发光箭头
      ctx.fillStyle = '#fff5a8';
      ctx.strokeStyle = '#ff9d12';
      ctx.lineWidth = 4;
      for (var y = 36; y < h; y += 82) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y - 22);
        ctx.lineTo(w - 22, y + 18);
        ctx.lineTo(w - 38, y + 26);
        ctx.lineTo(w * 0.5, y - 2);
        ctx.lineTo(38, y + 26);
        ctx.lineTo(22, y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }, 1, 3);
  }

  // ------------------------------------------------------------------
  // 共享几何体与暖萌软陶低多边形材质（所有实例复用）
  // ------------------------------------------------------------------
  function initSharedAssets() {
    var THREE = global.THREE;
    if (sharedReady || !THREE) return;
    sharedReady = true;
    ensureScratch();
    buildSharedTextures();

    // 几何体
    geoms.box = new THREE.BoxGeometry(1, 1, 1);
    geoms.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    geoms.cylThin = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
    geoms.cone = new THREE.ConeGeometry(0.5, 1, 8);
    geoms.icicle = new THREE.ConeGeometry(0.5, 1, 6);
    geoms.sphere = new THREE.SphereGeometry(0.5, 12, 9);
    geoms.dodeca = new THREE.DodecahedronGeometry(0.55, 0);
    geoms.snowball = new THREE.DodecahedronGeometry(1.0, 1);
    geoms.plane = new THREE.PlaneGeometry(1, 1);
    geoms.grabRing = new THREE.TorusGeometry(0.56, 0.095, 8, 22);
    geoms.grabHalo = new THREE.TorusGeometry(0.78, 0.042, 6, 22);
    geoms.leaf = new THREE.SphereGeometry(0.24, 7, 5);
    geoms.skateCurve = new THREE.TorusGeometry(0.28, 0.055, 6, 12, Math.PI * 0.65);

    // 材质（暖萌软陶配色，完全对齐 world.js）
    mats.snowCap = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.84, metalness: 0.0 });
    mats.snowTint = new THREE.MeshStandardMaterial({ color: 0xdbeeff, roughness: 0.90, metalness: 0.0 });
    mats.woodDark = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    mats.woodPlank = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.82 });
    mats.woodLight = new THREE.MeshStandardMaterial({ color: 0xb68152, roughness: 0.78 });
    mats.pineDark = new THREE.MeshStandardMaterial({ color: 0x204d34, roughness: 0.85 });
    mats.pineMid = new THREE.MeshStandardMaterial({ color: 0x2f6a47, roughness: 0.84 });
    mats.pinecone = new THREE.MeshStandardMaterial({ color: 0x7c4520, roughness: 0.86 });
    mats.berry = new THREE.MeshStandardMaterial({ color: 0xe63c2e, emissive: 0x550800, emissiveIntensity: 0.18, roughness: 0.45 });

    // 藤蔓软陶绿 + 冰霜叶片
    mats.vineStem = new THREE.MeshStandardMaterial({
      color: 0x3b8c4a,
      emissive: 0x11381b,
      emissiveIntensity: 0.16,
      roughness: 0.62,
      metalness: 0.02
    });
    mats.vineLeaf = new THREE.MeshStandardMaterial({
      color: 0x58ba62,
      emissive: 0x184722,
      emissiveIntensity: 0.14,
      roughness: 0.56
    });
    mats.vineFrost = new THREE.MeshStandardMaterial({
      color: 0xdcf7ff,
      emissive: 0x45a8e0,
      emissiveIntensity: 0.25,
      roughness: 0.28
    });

    // 脉冲金色抓握光环（共用材质，update 中统一驱动呼吸脉冲）
    mats.grabGold = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xff9d12,
      emissiveIntensity: 0.72,
      roughness: 0.26,
      metalness: 0.18
    });
    mats.grabHalo = new THREE.MeshBasicMaterial({
      color: 0xfff08a,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
    mats.beaconWarm = new THREE.MeshStandardMaterial({
      color: 0xffb830,
      emissive: 0xff8014,
      emissiveIntensity: 0.75,
      roughness: 0.35
    });

    // 冰窟断崖与晶莹冰柱
    mats.iceCrystal = new THREE.MeshStandardMaterial({
      color: 0x80e4ff,
      emissive: 0x1d82c4,
      emissiveIntensity: 0.34,
      roughness: 0.16,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88
    });
    mats.iceCliff = new THREE.MeshStandardMaterial({
      color: 0x2c6fa1,
      emissive: 0x0b2a4d,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.12
    });
    mats.chasmDeep = new THREE.MeshBasicMaterial({
      color: 0x091f3d
    });
    mats.chasmSurface = new THREE.MeshBasicMaterial({
      map: texs.chasmAbyss || null,
      color: texs.chasmAbyss ? 0xffffff : 0x0b2b4f
    });
    mats.mist = new THREE.MeshBasicMaterial({
      map: texs.mist || null,
      color: 0xdaf6ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // 黄黑警示木板/桩
    mats.warningStripe = new THREE.MeshStandardMaterial({
      map: texs.warning || null,
      color: texs.warning ? 0xffffff : 0xffcc29,
      roughness: 0.68
    });
    mats.safeStrip = new THREE.MeshBasicMaterial({
      color: 0x7eff9b,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });

    // 冰柱矮拱门冷光提示（共用材质，统一柔和脉冲）
    mats.slideGlow = new THREE.MeshBasicMaterial({
      color: 0x4ae8ff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    mats.icicleTooth = new THREE.MeshStandardMaterial({
      color: 0xa6f0ff,
      emissive: 0x2da6e8,
      emissiveIntensity: 0.42,
      roughness: 0.12,
      metalness: 0.22,
      transparent: true,
      opacity: 0.90
    });

    // 裂纹薄冰陷阱
    mats.crackedIce = new THREE.MeshStandardMaterial({
      map: texs.crackedIce || null,
      color: texs.crackedIce ? 0xffffff : 0x1d7ec4,
      emissive: 0x1678c8,
      emissiveIntensity: 0.36,
      roughness: 0.14,
      metalness: 0.20,
      transparent: true,
      opacity: 0.92
    });
    mats.iceShard = new THREE.MeshStandardMaterial({
      color: 0xbef5ff,
      emissive: 0x2b9ce0,
      emissiveIntensity: 0.32,
      roughness: 0.15,
      metalness: 0.18,
      transparent: true,
      opacity: 0.86
    });

    // 横移雪原滚木与滑轨
    mats.slideTrack = new THREE.MeshStandardMaterial({
      map: texs.slideTrack || null,
      color: texs.slideTrack ? 0xffffff : 0x7ac3ef,
      roughness: 0.32,
      metalness: 0.12
    });
    mats.skateMetal = new THREE.MeshStandardMaterial({
      color: 0x9ec8e6,
      roughness: 0.28,
      metalness: 0.55
    });
    mats.logBandRed = new THREE.MeshStandardMaterial({
      color: 0xe64133,
      roughness: 0.62
    });
    mats.shadowDisc = new THREE.MeshBasicMaterial({
      color: 0x4b6e91,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });

    // 高空滑索金属钢缆 / 走钢丝结霜金铜钢缆 / 红灯笼 / 导向箭头光带
    mats.cableSteel = new THREE.MeshStandardMaterial({
      color: 0x6f8ca6,
      emissive: 0x1b3044,
      emissiveIntensity: 0.22,
      roughness: 0.26,
      metalness: 0.72
    });
    mats.copperGold = new THREE.MeshStandardMaterial({
      color: 0xe6a642,
      emissive: 0x7a4708,
      emissiveIntensity: 0.28,
      roughness: 0.30,
      metalness: 0.62
    });
    mats.lanternRed = new THREE.MeshStandardMaterial({
      color: 0xf04438,
      emissive: 0xc92216,
      emissiveIntensity: 0.58,
      roughness: 0.42
    });
    mats.guideArrow = new THREE.MeshBasicMaterial({
      map: texs.guideArrow || null,
      color: 0xffe97d,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  // 安全调用 SR.Effects 粒子接口（无强耦合）
  function emitBurst(x, y, z, count, spread, upVel, matKey) {
    if (SR.Effects && typeof SR.Effects.burstSnow === 'function') {
      SR.Effects.burstSnow(x, y, z, count, spread, upVel, matKey || 'snow');
    }
  }

  // ==================================================================
  // 一、标志性互动奇观：「抓藤蔓跳冰窟」(ice_chasm_vine)
  // ==================================================================
  function buildIceChasmVine(zCenter, opts) {
    var THREE = global.THREE;
    var length = clamp((opts && opts.length) || 24, 22, 26);
    var halfLen = length * 0.5;
    var zEntry = zCenter + halfLen; // 靠近玩家（较大 Z）
    var zExit = zCenter - halfLen;  // 对岸（较小 Z）
    var openPit = !!(opts && opts.openPit);

    var root = new THREE.Group();
    root.position.set(0, 0, zCenter);

    // 1. 深邃冰窟裂谷主体（横贯 3 条跑道，宽 8.4m）
    var chasmW = 8.4;
    // 真 3D 谷底（-5.8m 深，若外部未挖空路面，表层深渊贴图会在 y=0.068 呈现深邃视效）
    var pitFloor = new THREE.Mesh(geoms.plane, mats.chasmDeep);
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.scale.set(chasmW + 1.2, length, 1);
    pitFloor.position.set(0, -5.8, 0);
    root.add(pitFloor);

    // 左右垂直冰壁（下探至 -5.8m）
    [-1, 1].forEach(function (side) {
      var wall = new THREE.Mesh(geoms.box, mats.iceCliff);
      wall.scale.set(0.75, 6.0, length + 0.4);
      wall.position.set(side * (chasmW * 0.5 + 0.35), -2.95, 0);
      root.add(wall);
    });
    // 前后断崖立壁
    [-1, 1].forEach(function (endSign) {
      var cliff = new THREE.Mesh(geoms.box, mats.iceCliff);
      cliff.scale.set(chasmW + 0.8, 6.0, 0.7);
      cliff.position.set(0, -2.95, endSign * (halfLen + 0.32));
      root.add(cliff);
    });

    // 表层深幽冰蓝视觉遮罩（防止 world.js y=0 常规雪面遮挡谷底；openPit=true 时隐藏）
    var surfaceMask = new THREE.Mesh(geoms.plane, mats.chasmSurface);
    surfaceMask.rotation.x = -Math.PI / 2;
    surfaceMask.scale.set(chasmW, length, 1);
    surfaceMask.position.set(0, 0.068, 0);
    surfaceMask.visible = !openPit;
    root.add(surfaceMask);

    // 2. 两侧参差发亮的冰晶断崖壁（低多边形斜插冰晶簇 + 覆雪冰崖棱）
    var crystalRows = lowQuality ? 5 : 8;
    for (var i = 0; i < crystalRows; i++) {
      var cz = lerp(-halfLen + 1.4, halfLen - 1.4, i / Math.max(1, crystalRows - 1));
      [-1, 1].forEach(function (side) {
        var seed = (i * 17 + (side > 0 ? 5 : 11)) % 7;
        var h1 = 1.15 + (seed % 4) * 0.42;
        var c1 = new THREE.Mesh(geoms.icicle, mats.iceCrystal);
        c1.scale.set(0.62 + (seed % 3) * 0.16, h1, 0.62 + (seed % 2) * 0.18);
        c1.position.set(side * (4.15 + (seed % 3) * 0.25), h1 * 0.36, cz);
        c1.rotation.z = -side * (0.24 + (seed % 3) * 0.10);
        c1.rotation.y = seed * 0.6;
        root.add(c1);

        if (!lowQuality && i % 2 === 0) {
          var c2 = new THREE.Mesh(geoms.dodeca, mats.iceCliff);
          c2.scale.set(0.95, 0.72, 1.05);
          c2.position.set(side * 4.75, 0.24, cz + 0.7);
          root.add(c2);
        }
      });
    }

    // 前后断崖口锯齿冰棱唇边（增强裂谷撕裂感）
    [-1, 1].forEach(function (endSign) {
      var lipZ = endSign * (halfLen - 0.18);
      for (var lx = -3.4; lx <= 3.41; lx += 1.13) {
        var tooth = new THREE.Mesh(geoms.icicle, mats.iceCrystal);
        tooth.scale.set(0.36, 0.68, 0.36);
        tooth.position.set(lx, 0.04, lipZ);
        tooth.rotation.x = endSign * 1.18;
        root.add(tooth);
      }
    });

    // 3. 谷底缓缓浮动的半透明寒雾面片
    var mistSheets = [];
    var mistCount = lowQuality ? 4 : 6;
    for (var m = 0; m < mistCount; m++) {
      var mist = new THREE.Mesh(geoms.plane, mats.mist);
      mist.rotation.x = -Math.PI / 2;
      var mw = 5.6 + (m % 2) * 1.6;
      var ml = 6.2 + (m % 3) * 1.4;
      mist.scale.set(mw, ml, 1);
      var baseX = ((m % 3) - 1) * 1.25;
      var baseY = 0.20 + (m % 3) * 0.14;
      var baseZ = lerp(-halfLen + 3.2, halfLen - 3.2, m / Math.max(1, mistCount - 1));
      mist.position.set(baseX, baseY, baseZ);
      root.add(mist);
      mistSheets.push({
        mesh: mist,
        baseX: baseX,
        baseY: baseY,
        phase: m * 1.15,
        speed: 0.7 + (m % 3) * 0.22
      });
    }

    // 4. 裂谷前后清晰的黄黑警示踏板与木桩
    // 起跳区踏板（entry：z = +halfLen + 0.75）
    var launchDeck = new THREE.Mesh(geoms.box, mats.warningStripe);
    launchDeck.scale.set(7.6, 0.14, 1.35);
    launchDeck.position.set(0, 0.08, halfLen + 0.72);
    root.add(launchDeck);

    // 起跳区暖金提示边条
    var launchGlow = new THREE.Mesh(geoms.box, mats.beaconWarm);
    launchGlow.scale.set(7.4, 0.06, 0.24);
    launchGlow.position.set(0, 0.14, halfLen + 0.12);
    root.add(launchGlow);

    // 对岸安全落地区踏板（exit：z = -halfLen - 0.85）
    var landDeck = new THREE.Mesh(geoms.box, mats.warningStripe);
    landDeck.scale.set(7.6, 0.14, 1.45);
    landDeck.position.set(0, 0.08, -halfLen - 0.78);
    root.add(landDeck);

    var landSafeGlow = new THREE.Mesh(geoms.plane, mats.safeStrip);
    landSafeGlow.rotation.x = -Math.PI / 2;
    landSafeGlow.scale.set(7.2, 2.2, 1);
    landSafeGlow.position.set(0, 0.085, -halfLen - 2.6);
    root.add(landSafeGlow);

    // 两侧警示木桩 + 暖色小灯笼（起跳端与落地端各一对，不阻挡三道视线）
    [halfLen + 0.75, -halfLen - 0.8].forEach(function (pz, endIdx) {
      [-3.85, 3.85].forEach(function (px) {
        var post = new THREE.Mesh(geoms.cyl, mats.warningStripe);
        post.scale.set(0.32, 1.45, 0.32);
        post.position.set(px, 0.72, pz);
        if (!lowQuality) post.castShadow = true;
        root.add(post);

        var snowHat = new THREE.Mesh(geoms.sphere, mats.snowCap);
        snowHat.scale.set(0.40, 0.22, 0.40);
        snowHat.position.set(px, 1.48, pz);
        root.add(snowHat);

        if (endIdx === 0) {
          var lamp = new THREE.Mesh(geoms.sphere, mats.beaconWarm);
          lamp.scale.setScalar(0.30);
          lamp.position.set(px * 0.92, 1.25, pz + 0.22);
          root.add(lamp);
        }
      });
    });

    // 5. 冰窟上方粗壮古松 / 冰桥横梁（z = 0 局部居中，y = 7.9m，提前几十米清晰可见）
    var beamY = 7.9;
    var archGroup = new THREE.Group();
    [-1, 1].forEach(function (side) {
      // 巨型古松主干立柱
      var pillar = new THREE.Mesh(geoms.cyl, mats.woodDark);
      pillar.scale.set(0.95, 8.8, 0.95);
      pillar.position.set(side * 5.45, 4.1, 0);
      pillar.rotation.z = side * 0.08;
      if (!lowQuality) pillar.castShadow = true;
      archGroup.add(pillar);

      // 树干底部冰岩墩
      var baseRock = new THREE.Mesh(geoms.dodeca, mats.iceCliff);
      baseRock.scale.set(2.1, 1.5, 2.1);
      baseRock.position.set(side * 5.7, 0.45, 0);
      archGroup.add(baseRock);

      // 两侧松枝雪冠装饰
      var bough1 = new THREE.Mesh(geoms.cone, mats.pineDark);
      bough1.scale.set(3.2, 2.3, 3.2);
      bough1.position.set(side * 5.2, 7.6, 0);
      archGroup.add(bough1);

      var boughSnow = new THREE.Mesh(geoms.cone, mats.snowCap);
      boughSnow.scale.set(2.65, 1.15, 2.65);
      boughSnow.position.set(side * 5.2, 8.25, 0);
      archGroup.add(boughSnow);

      // 斜撑木梁
      var brace = new THREE.Mesh(geoms.cyl, mats.woodPlank);
      brace.scale.set(0.42, 3.1, 0.42);
      brace.position.set(side * 3.9, 6.6, 0);
      brace.rotation.z = -side * 0.72;
      archGroup.add(brace);
    });

    // 横贯三道的粗壮古松横梁
    var mainBeam = new THREE.Mesh(geoms.cyl, mats.woodPlank);
    mainBeam.rotation.z = Math.PI / 2;
    mainBeam.scale.set(0.76, 11.4, 0.76);
    mainBeam.position.set(0, beamY, 0);
    if (!lowQuality) mainBeam.castShadow = true;
    archGroup.add(mainBeam);

    // 横梁顶部蓬松软陶积雪枕头
    for (var s = -4.2; s <= 4.21; s += 1.68) {
      var pillow = new THREE.Mesh(geoms.sphere, mats.snowCap);
      pillow.scale.set(1.95, 0.48, 0.92);
      pillow.position.set(s, beamY + 0.36, 0);
      archGroup.add(pillow);
    }

    // 横梁下方挂满晶莹冰棱（避开正中藤蔓挂点）
    var beamIcicles = [-4.0, -3.1, -2.2, -1.35, 1.35, 2.2, 3.1, 4.0];
    beamIcicles.forEach(function (ix, idx) {
      var ilen = 0.75 + (idx % 3) * 0.38;
      var ic = new THREE.Mesh(geoms.icicle, mats.icicleTooth);
      ic.scale.set(0.24, ilen, 0.24);
      ic.rotation.x = Math.PI;
      ic.position.set(ix, beamY - 0.34 - ilen * 0.5, (idx % 2 === 0) ? 0.14 : -0.14);
      archGroup.add(ic);
    });

    // 横梁正中藤蔓缠绕结
    var vineKnot = new THREE.Mesh(geoms.dodeca, mats.vineStem);
    vineKnot.scale.set(0.95, 0.65, 0.95);
    vineKnot.position.set(0, beamY - 0.12, 0);
    archGroup.add(vineKnot);

    root.add(archGroup);

    // 6. 中央垂下的 8 段软陶藤蔓 + 冰霜叶片 + 脉冲发光金色抓握光环
    var pivotY = beamY - 0.32;
    var vineGroup = new THREE.Group();
    root.add(vineGroup);

    var segments = [];
    for (var seg = 0; seg < VINE_SEGMENTS; seg++) {
      var segHolder = new THREE.Group();
      var thickness = lerp(0.22, 0.15, seg / (VINE_SEGMENTS - 1));
      var stem = new THREE.Mesh(geoms.cylThin, mats.vineStem);
      stem.scale.set(thickness, 1.0, thickness);
      if (!lowQuality) stem.castShadow = true;
      segHolder.add(stem);

      // 软陶叶片与冰霜结晶（每隔一节挂两片饱满叶片）
      if (seg >= 1 && seg <= VINE_SEGMENTS - 2 && (!lowQuality || seg % 2 === 1)) {
        var leafSide = (seg % 2 === 0) ? 1 : -1;
        var leaf = new THREE.Mesh(geoms.leaf, mats.vineLeaf);
        leaf.scale.set(1.25, 0.52, 0.78);
        leaf.position.set(leafSide * 0.22, 0.05, 0.08);
        leaf.rotation.z = -leafSide * 0.45;
        segHolder.add(leaf);

        var frostDot = new THREE.Mesh(geoms.dodeca, mats.vineFrost);
        frostDot.scale.setScalar(0.14);
        frostDot.position.set(-leafSide * 0.16, -0.1, 0.05);
        segHolder.add(frostDot);
      }

      vineGroup.add(segHolder);
      segments.push({ holder: segHolder, stem: stem, thickness: thickness });
    }

    // 藤蔓底端金色抓握光环（提前几十米一眼醒目）
    var ringGroup = new THREE.Group();
    var goldRing = new THREE.Mesh(geoms.grabRing, mats.grabGold);
    ringGroup.add(goldRing);
    var haloRing = new THREE.Mesh(geoms.grabHalo, mats.grabHalo);
    ringGroup.add(haloRing);
    // 顶部藤蔓扣环
    var clasp = new THREE.Mesh(geoms.sphere, mats.vineStem);
    clasp.scale.set(0.26, 0.26, 0.26);
    clasp.position.set(0, 0.58, 0);
    ringGroup.add(clasp);
    vineGroup.add(ringGroup);

    scene.add(root);

    var rec = {
      id: nextId++,
      type: 'ice_chasm_vine',
      kind: 'ice_chasm_vine',
      z: zCenter,
      zCenter: zCenter,
      zEntry: zEntry,
      zExit: zExit,
      length: length,
      halfLen: halfLen,
      pivotY: pivotY,
      mesh: root,
      surfaceMask: surfaceMask,
      mistSheets: mistSheets,
      segments: segments,
      ringGroup: ringGroup,
      haloRing: haloRing,
      // 摆荡状态机
      state: 'idle', // idle | prompt | swinging | completed | fallen
      swingTime: 0,
      swingDuration: VINE_SWING_DURATION,
      swingAngle: 0,
      startX: 0,
      startZ: zEntry,
      startHandY: 2.35,
      targetX: 0,
      fancyArmed: false,
      pendingLand: false,
      crystalTimer: 0,
      handPos: { x: 0, y: 2.4, z: zCenter + 4.2 },
      playerPos: { x: 0, y: 2.4 - HAND_HEIGHT_OFFSET, z: zCenter + 4.2 },
      removed: false
    };

    // 初始化藤蔓自然姿态
    poseVineCurve(rec, 0, 2.55, 3.8, 0.25);
    return rec;
  }

  // 实时更新 8 段软陶藤蔓弯曲姿态（局部坐标相对于 chasm.mesh）
  function poseVineCurve(rec, localHandX, localHandY, localHandZ, lagZ) {
    ensureScratch();
    _vP0.set(0, rec.pivotY, 0);
    _vP2.set(localHandX, localHandY, localHandZ);
    // 二次贝塞尔控制点：带轻微重力下垂与摆荡惯性弯弧
    _vP1.set(
      localHandX * 0.45,
      (rec.pivotY + localHandY) * 0.5 - 0.55,
      localHandZ * 0.46 + (lagZ || 0)
    );

    var n = rec.segments.length;
    for (var i = 0; i < n; i++) {
      var t0 = i / n;
      var t1 = (i + 1) / n;
      evalQuadBezier(_vP0, _vP1, _vP2, t0, _vA);
      evalQuadBezier(_vP0, _vP1, _vP2, t1, _vB);

      _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
      _vDir.subVectors(_vB, _vA);
      var segLen = _vDir.length();
      if (segLen < 0.001) segLen = 0.001;
      _vDir.divideScalar(segLen);

      var seg = rec.segments[i];
      seg.holder.position.copy(_vMid);
      _quat.setFromUnitVectors(_vUp, _vDir);
      seg.holder.quaternion.copy(_quat);
      seg.stem.scale.set(seg.thickness, segLen * 1.12, seg.thickness);
    }

    // 挂环紧贴藤蔓末端，朝向微倾面向玩家方便辨识
    rec.ringGroup.position.set(localHandX, localHandY - 0.12, localHandZ);
    rec.ringGroup.rotation.set(rec.swingAngle * 0.45, Math.sin(elapsed * 1.8 + rec.id) * 0.18, -localHandX * 0.08);
  }

  function evalQuadBezier(p0, p1, p2, t, out) {
    var inv = 1 - t;
    var a = inv * inv;
    var b = 2 * inv * t;
    var c = t * t;
    out.set(
      a * p0.x + b * p1.x + c * p2.x,
      a * p0.y + b * p1.y + c * p2.y,
      a * p0.z + b * p1.z + c * p2.z
    );
  }

  // 计算摆荡任意时刻的精确物理挂点与倾角
  function computeSwingKinematics(rec, pState) {
    var prog = clamp(rec.swingTime / rec.swingDuration, 0, 1);
    // 真实钟摆余弦速度剖面：谷底速度最快，起末两端优雅失重
    var u = 0.5 - 0.5 * Math.cos(prog * Math.PI);

    // 允许玩家在摆荡中微调落点跑道，否则柔和居中
    var cfg = getCfg();
    var desiredX = 0;
    if (pState && typeof pState.targetLane === 'number' && cfg.LANES[pState.targetLane] !== undefined) {
      desiredX = cfg.LANES[pState.targetLane] * 0.55;
    }
    rec.targetX = lerp(rec.targetX, desiredX, 0.08);

    var endZ = rec.zExit - 0.75; // 确保松手时已过对岸崖边，绝不冤枉坠谷
    var hx = lerp(rec.startX, rec.targetX, u);
    var hz = lerp(rec.startZ, endZ, u);

    // 钟摆高度弧线：抓握点 -> 谷底低空贴雾滑掠 (2.15m) -> 末端昂扬上扬腾空 (3.65m)
    var swoopDip = -Math.sin(prog * Math.PI) * 0.78;
    var riseLift = Math.pow(prog, 1.55) * 1.45;
    var hy = lerp(rec.startHandY, 2.35, Math.min(1, prog * 3.0)) + swoopDip + riseLift;
    if (rec.fancyArmed) {
      hy += Math.max(0, (prog - 0.5) * 0.9);
    }

    // 摆荡倾角（正值：向 +Z 玩家来向后摆；负值：向 -Z 对岸前甩）
    var localZ = hz - rec.zCenter;
    var dy = Math.max(1.2, rec.pivotY - hy);
    rec.swingAngle = Math.atan2(localZ, dy);

    rec.handPos.x = hx;
    rec.handPos.y = hy;
    rec.handPos.z = hz;

    rec.playerPos.x = hx;
    rec.playerPos.y = Math.max(0.2, hy - HAND_HEIGHT_OFFSET);
    rec.playerPos.z = hz;

    // 速度越快，藤蔓中段滞后弯弧越有弹性感
    var speedProfile = Math.sin(prog * Math.PI);
    var lagZ = speedProfile * 1.35;
    poseVineCurve(rec, hx, hy, localZ, lagZ);

    return prog;
  }

  function updateChasm(rec, dt, pState) {
    // 1. 谷底寒雾缓缓漂移起伏
    for (var i = 0; i < rec.mistSheets.length; i++) {
      var m = rec.mistSheets[i];
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 0.95;
      m.mesh.position.y = m.baseY + Math.sin(elapsed * 1.1 + m.phase) * 0.08;
    }

    // 2. 光环呼吸缩放
    var pulse = 1.0 + Math.sin(elapsed * 5.2 + rec.id) * 0.14;
    if (rec.haloRing) {
      rec.haloRing.scale.setScalar(rec.state === 'swinging' ? 0.82 : pulse);
      rec.haloRing.visible = rec.state !== 'completed';
    }

    // 3. 藤蔓动画：未抓取时随风自然轻摆，靠近时微向前探迎接玩家；摆荡时驱动真实弧线
    if (rec.state === 'swinging') {
      var speedMult = rec.fancyArmed ? 1.22 : 1.0;
      rec.swingTime += dt * speedMult;
      var prog = computeSwingKinematics(rec, pState);

      // 掠过冰窟正上方时撒落晶莹冰晶与金光
      rec.crystalTimer -= dt;
      if (rec.crystalTimer <= 0) {
        rec.crystalTimer = lowQuality ? 0.09 : 0.045;
        emitBurst(rec.playerPos.x, rec.playerPos.y + 0.25, rec.playerPos.z, 3, 1.8, 1.8, 'ice');
        if (rec.fancyArmed) {
          emitBurst(rec.handPos.x, rec.handPos.y, rec.handPos.z, 2, 1.6, 2.2, 'fire');
        }
      }

      // 到达释放点（常规为 1.0；花式腾空在后半段 0.86 提前帅气甩出）
      var releaseProg = rec.fancyArmed ? 0.86 : 1.0;
      if (prog >= releaseProg) {
        rec.pendingLand = true;
      }
    } else if (rec.state === 'completed') {
      // 松手后藤蔓顺势余摆逐渐归中
      var relax = Math.exp(-Math.max(0, rec.swingTime - rec.swingDuration) * 1.6);
      rec.swingTime += dt;
      var swayZ = -Math.cos((rec.swingTime - rec.swingDuration) * 3.4) * 5.2 * relax;
      var swayY = 2.65 + (1 - relax) * 0.2 + Math.abs(swayZ) * 0.16;
      rec.swingAngle = Math.atan2(swayZ, Math.max(1.5, rec.pivotY - swayY));
      poseVineCurve(rec, 0, swayY, swayZ, -swayZ * 0.12);
    } else {
      // 待机 / 提示态：自然风摆 + 玩家逼近时温柔向起跳侧（+Z）探出
      var distToEdge = pState ? (pState.z - rec.zEntry) : 999;
      var beckon = (distToEdge < 32 && distToEdge > -4) ? clamp(1 - distToEdge / 32, 0, 1) : 0;
      var windZ = Math.sin(elapsed * 2.1 + rec.id) * 1.15;
      var windX = Math.sin(elapsed * 1.35 + rec.id * 1.7) * 0.45 * (1 - beckon * 0.65);
      var localZ = lerp(2.2, Math.min(rec.halfLen - 2.6, 8.8), beckon) + windZ * (1 - beckon * 0.55);
      var localY = lerp(2.45, 2.55, beckon) + Math.abs(windZ) * 0.12;
      rec.swingAngle = Math.atan2(localZ, Math.max(1.5, rec.pivotY - localY));
      rec.handPos.x = windX;
      rec.handPos.y = localY;
      rec.handPos.z = rec.zCenter + localZ;
      poseVineCurve(rec, windX, localY, localZ, windZ * 0.18);
    }
  }

  // ==================================================================
  // 公共深渊冰壁/寒雾/黄黑警示踏板构建助手（供滑索奇观与走钢丝奇观复用）
  // ==================================================================
  function buildChasmPitAndEdges(root, length, openPit) {
    var THREE = global.THREE;
    var halfLen = length * 0.5;
    var chasmW = 8.4;

    // 1. 深邃谷底 + 四周垂直冰壁
    var pitFloor = new THREE.Mesh(geoms.plane, mats.chasmDeep);
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.scale.set(chasmW + 1.2, length, 1);
    pitFloor.position.set(0, -5.8, 0);
    root.add(pitFloor);

    [-1, 1].forEach(function (side) {
      var wall = new THREE.Mesh(geoms.box, mats.iceCliff);
      wall.scale.set(0.75, 6.0, length + 0.4);
      wall.position.set(side * (chasmW * 0.5 + 0.35), -2.95, 0);
      root.add(wall);
    });
    [-1, 1].forEach(function (endSign) {
      var cliff = new THREE.Mesh(geoms.box, mats.iceCliff);
      cliff.scale.set(chasmW + 0.8, 6.0, 0.7);
      cliff.position.set(0, -2.95, endSign * (halfLen + 0.32));
      root.add(cliff);
    });

    // 表层深幽冰蓝视觉遮罩（openPit=true 时隐藏，呈现真实深渊）
    var surfaceMask = new THREE.Mesh(geoms.plane, mats.chasmSurface);
    surfaceMask.rotation.x = -Math.PI / 2;
    surfaceMask.scale.set(chasmW, length, 1);
    surfaceMask.position.set(0, 0.068, 0);
    surfaceMask.visible = !openPit;
    root.add(surfaceMask);

    // 2. 两侧参差发亮的冰晶断崖壁
    var crystalRows = lowQuality ? 5 : 9;
    for (var i = 0; i < crystalRows; i++) {
      var cz = lerp(-halfLen + 1.4, halfLen - 1.4, i / Math.max(1, crystalRows - 1));
      [-1, 1].forEach(function (side) {
        var seed = (i * 17 + (side > 0 ? 5 : 11)) % 7;
        var h1 = 1.15 + (seed % 4) * 0.42;
        var c1 = new THREE.Mesh(geoms.icicle, mats.iceCrystal);
        c1.scale.set(0.62 + (seed % 3) * 0.16, h1, 0.62 + (seed % 2) * 0.18);
        c1.position.set(side * (4.15 + (seed % 3) * 0.25), h1 * 0.36, cz);
        c1.rotation.z = -side * (0.24 + (seed % 3) * 0.10);
        c1.rotation.y = seed * 0.6;
        root.add(c1);

        if (!lowQuality && i % 2 === 0) {
          var c2 = new THREE.Mesh(geoms.dodeca, mats.iceCliff);
          c2.scale.set(0.95, 0.72, 1.05);
          c2.position.set(side * 4.75, 0.24, cz + 0.7);
          root.add(c2);
        }
      });
    }

    // 前后断崖口锯齿冰棱唇边
    [-1, 1].forEach(function (endSign) {
      var lipZ = endSign * (halfLen - 0.18);
      for (var lx = -3.4; lx <= 3.41; lx += 1.13) {
        var tooth = new THREE.Mesh(geoms.icicle, mats.iceCrystal);
        tooth.scale.set(0.36, 0.68, 0.36);
        tooth.position.set(lx, 0.04, lipZ);
        tooth.rotation.x = endSign * 1.18;
        root.add(tooth);
      }
    });

    // 3. 谷底浮动寒雾面片
    var mistSheets = [];
    var mistCount = lowQuality ? 4 : 6;
    for (var m = 0; m < mistCount; m++) {
      var mist = new THREE.Mesh(geoms.plane, mats.mist);
      mist.rotation.x = -Math.PI / 2;
      var mw = 5.6 + (m % 2) * 1.6;
      var ml = 6.2 + (m % 3) * 1.4;
      mist.scale.set(mw, ml, 1);
      var baseX = ((m % 3) - 1) * 1.25;
      var baseY = 0.20 + (m % 3) * 0.14;
      var baseZ = lerp(-halfLen + 3.2, halfLen - 3.2, m / Math.max(1, mistCount - 1));
      mist.position.set(baseX, baseY, baseZ);
      root.add(mist);
      mistSheets.push({
        mesh: mist,
        baseX: baseX,
        baseY: baseY,
        phase: m * 1.15,
        speed: 0.7 + (m % 3) * 0.22
      });
    }

    // 4. 起跳端与落地端黄黑警示踏板 + 暖色安全区
    var launchDeck = new THREE.Mesh(geoms.box, mats.warningStripe);
    launchDeck.scale.set(7.6, 0.14, 1.35);
    launchDeck.position.set(0, 0.08, halfLen + 0.72);
    root.add(launchDeck);

    var launchGlow = new THREE.Mesh(geoms.box, mats.beaconWarm);
    launchGlow.scale.set(7.4, 0.06, 0.24);
    launchGlow.position.set(0, 0.14, halfLen + 0.12);
    root.add(launchGlow);

    var landDeck = new THREE.Mesh(geoms.box, mats.warningStripe);
    landDeck.scale.set(7.6, 0.14, 1.45);
    landDeck.position.set(0, 0.08, -halfLen - 0.78);
    root.add(landDeck);

    var landSafeGlow = new THREE.Mesh(geoms.plane, mats.safeStrip);
    landSafeGlow.rotation.x = -Math.PI / 2;
    landSafeGlow.scale.set(7.2, 2.2, 1);
    landSafeGlow.position.set(0, 0.085, -halfLen - 2.6);
    root.add(landSafeGlow);

    [halfLen + 0.75, -halfLen - 0.8].forEach(function (pz, endIdx) {
      [-3.85, 3.85].forEach(function (px) {
        var post = new THREE.Mesh(geoms.cyl, mats.warningStripe);
        post.scale.set(0.32, 1.45, 0.32);
        post.position.set(px, 0.72, pz);
        if (!lowQuality) post.castShadow = true;
        root.add(post);

        var snowHat = new THREE.Mesh(geoms.sphere, mats.snowCap);
        snowHat.scale.set(0.40, 0.22, 0.40);
        snowHat.position.set(px, 1.48, pz);
        root.add(snowHat);

        if (endIdx === 0) {
          var lamp = new THREE.Mesh(geoms.sphere, mats.beaconWarm);
          lamp.scale.setScalar(0.30);
          lamp.position.set(px * 0.92, 1.25, pz + 0.22);
          root.add(lamp);
        }
      });
    });

    return { surfaceMask: surfaceMask, mistSheets: mistSheets };
  }

  // ==================================================================
  // 一B、奇观 A：「悬崖高空滑钩锁」(zipline_cliff，神庙逃亡风)
  // ==================================================================
  function evalZiplineLocal(rec, u, out) {
    var cz = lerp(rec.cableStartZ, rec.cableEndZ, u);
    var cy = lerp(rec.startTowerY, rec.endTowerY, u) - Math.sin(u * Math.PI) * 0.42;
    out.set(0, cy, cz);
  }

  function buildZiplineCliff(zCenter, opts) {
    var THREE = global.THREE;
    var length = clamp((opts && opts.length) || 31, 28, 34);
    var halfLen = length * 0.5;
    var zEntry = zCenter + halfLen;
    var zExit = zCenter - halfLen;
    var openPit = !!(opts && opts.openPit);

    var root = new THREE.Group();
    root.position.set(0, 0, zCenter);

    var baseParts = buildChasmPitAndEdges(root, length, openPit);

    var startTowerY = 6.2;
    var endTowerY = 2.8;
    var cableStartZ = halfLen + 0.95;
    var cableEndZ = -halfLen - 0.95;

    // 1. 起跳端高木塔（+Z，顶高 y ≈ 6.2m，左右双柱不遮挡三道视野）
    var startTowerZ = halfLen + 1.15;
    [-1, 1].forEach(function (side) {
      var pillar = new THREE.Mesh(geoms.cyl, mats.woodDark);
      pillar.scale.set(0.56, startTowerY + 0.5, 0.56);
      pillar.position.set(side * 3.95, (startTowerY + 0.2) * 0.5, startTowerZ);
      pillar.rotation.z = side * 0.05;
      if (!lowQuality) pillar.castShadow = true;
      root.add(pillar);

      var brace = new THREE.Mesh(geoms.cyl, mats.woodPlank);
      brace.scale.set(0.28, 2.35, 0.28);
      brace.position.set(side * 2.95, startTowerY - 0.95, startTowerZ);
      brace.rotation.z = -side * 0.72;
      root.add(brace);

      var rock = new THREE.Mesh(geoms.dodeca, mats.iceCliff);
      rock.scale.set(1.25, 0.95, 1.25);
      rock.position.set(side * 4.15, 0.35, startTowerZ);
      root.add(rock);

      var beacon = new THREE.Mesh(geoms.sphere, mats.beaconWarm);
      beacon.scale.setScalar(0.36);
      beacon.position.set(side * 3.8, startTowerY + 0.55, startTowerZ);
      root.add(beacon);
    });
    var startBeam = new THREE.Mesh(geoms.box, mats.woodPlank);
    startBeam.scale.set(8.6, 0.48, 0.62);
    startBeam.position.set(0, startTowerY, startTowerZ);
    if (!lowQuality) startBeam.castShadow = true;
    root.add(startBeam);

    var startSnow = new THREE.Mesh(geoms.box, mats.snowCap);
    startSnow.scale.set(8.7, 0.22, 0.72);
    startSnow.position.set(0, startTowerY + 0.32, startTowerZ);
    root.add(startSnow);

    var startAnchor = new THREE.Mesh(geoms.box, mats.skateMetal);
    startAnchor.scale.set(0.62, 0.52, 0.62);
    startAnchor.position.set(0, startTowerY - 0.12, cableStartZ);
    root.add(startAnchor);

    // 2. 落地端低木塔（-Z，顶高 y ≈ 2.8m，下方留足穿行高度）
    var endTowerZ = -halfLen - 1.15;
    [-1, 1].forEach(function (side) {
      var pillar = new THREE.Mesh(geoms.cyl, mats.woodDark);
      pillar.scale.set(0.48, endTowerY + 0.45, 0.48);
      pillar.position.set(side * 3.95, (endTowerY + 0.2) * 0.5, endTowerZ);
      if (!lowQuality) pillar.castShadow = true;
      root.add(pillar);

      var cap = new THREE.Mesh(geoms.sphere, mats.snowCap);
      cap.scale.set(0.62, 0.32, 0.62);
      cap.position.set(side * 3.95, endTowerY + 0.48, endTowerZ);
      root.add(cap);
    });
    var endBeam = new THREE.Mesh(geoms.box, mats.woodPlank);
    endBeam.scale.set(8.4, 0.38, 0.52);
    endBeam.position.set(0, endTowerY + 0.16, endTowerZ);
    if (!lowQuality) endBeam.castShadow = true;
    root.add(endBeam);

    var endSnow = new THREE.Mesh(geoms.box, mats.snowCap);
    endSnow.scale.set(8.5, 0.18, 0.62);
    endSnow.position.set(0, endTowerY + 0.40, endTowerZ);
    root.add(endSnow);

    var endAnchor = new THREE.Mesh(geoms.box, mats.skateMetal);
    endAnchor.scale.set(0.56, 0.44, 0.56);
    endAnchor.position.set(0, endTowerY, cableEndZ);
    root.add(endAnchor);

    // 3. 斜向高空金属钢缆（带轻微自然垂弧，复用共享圆柱）
    ensureScratch();
    var tempRec = { startTowerY: startTowerY, endTowerY: endTowerY, cableStartZ: cableStartZ, cableEndZ: cableEndZ };
    for (var s = 0; s < ZIPLINE_SEGMENTS; s++) {
      var u0 = s / ZIPLINE_SEGMENTS;
      var u1 = (s + 1) / ZIPLINE_SEGMENTS;
      evalZiplineLocal(tempRec, u0, _vA);
      evalZiplineLocal(tempRec, u1, _vB);
      _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
      _vDir.subVectors(_vB, _vA);
      var segLen = Math.max(0.001, _vDir.length());
      _vDir.divideScalar(segLen);

      var cableSeg = new THREE.Mesh(geoms.cylThin, mats.cableSteel);
      cableSeg.position.copy(_vMid);
      _quat.setFromUnitVectors(_vUp, _vDir);
      cableSeg.quaternion.copy(_quat);
      cableSeg.scale.set(0.11, segLen * 1.03, 0.11);
      root.add(cableSeg);
    }

    // 4. 沿途 6 个发光金色能量晶球（增强高空俯冲速度感）
    var orbs = [];
    var orbUs = [0.16, 0.30, 0.44, 0.58, 0.72, 0.86];
    for (var oi = 0; oi < orbUs.length; oi++) {
      var ou = orbUs[oi];
      evalZiplineLocal(tempRec, ou, _vA);
      var orbMesh = new THREE.Mesh(geoms.dodeca, mats.grabGold);
      orbMesh.scale.setScalar(0.46);
      orbMesh.position.set(0, _vA.y - 0.85, _vA.z);
      root.add(orbMesh);
      orbs.push({
        mesh: orbMesh,
        u: ou,
        baseY: _vA.y - 0.85,
        localZ: _vA.z,
        collected: false
      });
    }

    // 5. 发光金色滑轮钩环（pulleyGroup）
    var pulleyGroup = new THREE.Group();
    var wheelHousing = new THREE.Mesh(geoms.box, mats.woodDark);
    wheelHousing.scale.set(0.44, 0.38, 0.58);
    wheelHousing.position.set(0, 0.08, 0);
    pulleyGroup.add(wheelHousing);

    var wheel = new THREE.Mesh(geoms.cyl, mats.grabGold);
    wheel.rotation.z = Math.PI / 2;
    wheel.scale.set(0.46, 0.18, 0.46);
    wheel.position.set(0, 0.04, 0);
    pulleyGroup.add(wheel);

    var hookPivot = new THREE.Group();
    pulleyGroup.add(hookPivot);

    var hookStem = new THREE.Mesh(geoms.cylThin, mats.skateMetal);
    hookStem.scale.set(0.11, 0.92, 0.11);
    hookStem.position.set(0, -0.52, 0);
    hookPivot.add(hookStem);

    var handleBar = new THREE.Mesh(geoms.cyl, mats.grabGold);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.scale.set(0.14, 0.96, 0.14);
    handleBar.position.set(0, -1.02, 0);
    hookPivot.add(handleBar);

    var goldRing = new THREE.Mesh(geoms.grabRing, mats.grabGold);
    goldRing.scale.setScalar(0.88);
    goldRing.position.set(0, -1.16, 0);
    hookPivot.add(goldRing);

    var haloRing = new THREE.Mesh(geoms.grabHalo, mats.grabHalo);
    haloRing.scale.setScalar(0.95);
    haloRing.position.set(0, -1.16, 0);
    hookPivot.add(haloRing);

    evalZiplineLocal(tempRec, 0.04, _vA);
    pulleyGroup.position.copy(_vA);
    root.add(pulleyGroup);

    scene.add(root);

    return {
      id: nextId++,
      type: 'zipline_cliff',
      kind: 'zipline_cliff',
      z: zCenter,
      zCenter: zCenter,
      zEntry: zEntry,
      zExit: zExit,
      length: length,
      halfLen: halfLen,
      startTowerY: startTowerY,
      endTowerY: endTowerY,
      cableStartZ: cableStartZ,
      cableEndZ: cableEndZ,
      mesh: root,
      surfaceMask: baseParts.surfaceMask,
      mistSheets: baseParts.mistSheets,
      pulleyGroup: pulleyGroup,
      hookPivot: hookPivot,
      haloRing: haloRing,
      orbs: orbs,
      state: 'idle', // idle | prompt | riding | completed | fallen
      rideTime: 0,
      rideDuration: ZIPLINE_DURATION,
      swayX: 0,
      startPlayerY: 1.5,
      swingAngle: 0,
      pendingLand: false,
      sparkTimer: 0,
      playerPos: { x: 0, y: startTowerY - 1.35, z: zCenter + cableStartZ },
      removed: false
    };
  }

  function computeZiplineKinematics(rec, pState) {
    ensureScratch();
    var prog = clamp(rec.rideTime / rec.rideDuration, 0, 1);
    // 沿倾斜钢缆匀速加速俯冲剖面
    var u = clamp(prog * 0.72 + prog * prog * 0.28, 0, 1);
    evalZiplineLocal(rec, u, _vA);

    // 允许玩家通过 targetLane 轻微左右晃摆（±0.45m）
    var desiredSway = 0;
    if (pState && typeof pState.targetLane === 'number') {
      desiredSway = clamp((pState.targetLane - 1) * 0.45, -0.45, 0.45);
    }
    rec.swayX = lerp(rec.swayX, desiredSway, 0.14);
    rec.swingAngle = -rec.swayX * 0.48;

    rec.pulleyGroup.position.copy(_vA);
    rec.hookPivot.rotation.z = rec.swingAngle;

    // 前 15% 平滑拉升贴合钩环，避免起跳瞬间跳变
    var latchBlend = Math.min(1, prog * 6.5);
    var targetPy = Math.max(0.3, _vA.y - 1.35);
    rec.playerPos.x = rec.swayX;
    rec.playerPos.y = lerp(rec.startPlayerY, targetPy, latchBlend);
    rec.playerPos.z = rec.zCenter + _vA.z;

    // 掠过沿途金色能量晶球时触发火花粒子
    for (var i = 0; i < rec.orbs.length; i++) {
      var orb = rec.orbs[i];
      if (!orb.collected && u >= orb.u) {
        orb.collected = true;
        orb.mesh.visible = false;
        emitBurst(rec.playerPos.x, _vA.y - 0.65, rec.zCenter + orb.localZ, 8, 2.4, 2.6, 'fire');
      }
    }

    return prog;
  }

  function updateZipline(rec, dt, pState) {
    // 1. 谷底寒雾浮动
    for (var i = 0; i < rec.mistSheets.length; i++) {
      var m = rec.mistSheets[i];
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 0.95;
      m.mesh.position.y = m.baseY + Math.sin(elapsed * 1.1 + m.phase) * 0.08;
    }

    // 2. 沿途金色能量晶球自转微浮
    for (var j = 0; j < rec.orbs.length; j++) {
      var orb = rec.orbs[j];
      if (!orb.collected) {
        orb.mesh.rotation.y += dt * 2.2;
        orb.mesh.position.y = orb.baseY + Math.sin(elapsed * 4.0 + j) * 0.12;
      }
    }

    // 3. 光环呼吸缩放
    var pulse = 1.0 + Math.sin(elapsed * 5.2 + rec.id) * 0.15;
    if (rec.haloRing) {
      rec.haloRing.scale.setScalar(rec.state === 'riding' ? 0.85 : pulse);
      rec.haloRing.visible = rec.state !== 'completed';
    }

    // 4. 滑轮状态动画
    if (rec.state === 'riding') {
      rec.rideTime += dt;
      var prog = computeZiplineKinematics(rec, pState);

      // 金属摩擦火星粒子
      rec.sparkTimer -= dt;
      if (rec.sparkTimer <= 0) {
        rec.sparkTimer = lowQuality ? 0.08 : 0.038;
        emitBurst(rec.playerPos.x * 0.35, rec.pulleyGroup.position.y, rec.playerPos.z, 3, 1.5, 1.2, 'fire');
      }

      if (prog >= 1.0) {
        rec.pendingLand = true;
      }
    } else if (rec.state === 'completed') {
      rec.hookPivot.rotation.z = Math.sin(elapsed * 4.5 + rec.id) * 0.12;
    } else {
      ensureScratch();
      evalZiplineLocal(rec, 0.04, _vA);
      rec.pulleyGroup.position.copy(_vA);
      rec.hookPivot.rotation.z = Math.sin(elapsed * 2.4 + rec.id) * 0.10;
    }
  }

  // ==================================================================
  // 一C、奇观 B：「冰渊高空走钢丝」(tightrope_bridge，神庙逃亡风)
  // ==================================================================
  function buildTightropeBridge(zCenter, opts) {
    var THREE = global.THREE;
    var cfg = getCfg();
    var length = clamp((opts && opts.length) || 25, 22, 28);
    var halfLen = length * 0.5;
    var zEntry = zCenter + halfLen;
    var zExit = zCenter - halfLen;
    var openPit = !!(opts && opts.openPit);
    var lane = (opts && typeof opts.lane === 'number') ? clamp(Math.round(opts.lane), 0, 2) : 1;
    var ropeX = cfg.LANES[lane];

    var root = new THREE.Group();
    root.position.set(0, 0, zCenter);

    var baseParts = buildChasmPitAndEdges(root, length, openPit);

    // 1. 指定跑道中央：粗壮结霜金铜钢缆 + 窄木踏条（宽约 0.48m）
    var tread = new THREE.Mesh(geoms.box, mats.woodPlank);
    tread.scale.set(0.48, 0.09, length + 1.0);
    tread.position.set(ropeX, 0.03, 0);
    if (!lowQuality) tread.castShadow = true;
    root.add(tread);

    var mainCable = new THREE.Mesh(geoms.cylThin, mats.copperGold);
    mainCable.rotation.x = Math.PI / 2;
    mainCable.scale.set(0.16, length + 1.4, 0.16);
    mainCable.position.set(ropeX, 0.06, 0);
    root.add(mainCable);

    // 两侧细霜金护边钢丝，强化窄桥高空视觉识别
    [-0.25, 0.25].forEach(function (ox) {
      var sideWire = new THREE.Mesh(geoms.cylThin, mats.vineFrost);
      sideWire.rotation.x = Math.PI / 2;
      sideWire.scale.set(0.055, length + 1.1, 0.055);
      sideWire.position.set(ropeX + ox, 0.075, 0);
      root.add(sideWire);
    });

    // 沿窄木踏条点缀覆雪横档条（增加奔跑速度参照）
    var slatCount = Math.max(6, Math.floor(length / 2.2));
    for (var si = 0; si < slatCount; si++) {
      var sz = lerp(-halfLen + 1.0, halfLen - 1.0, si / Math.max(1, slatCount - 1));
      var slat = new THREE.Mesh(geoms.box, si % 2 === 0 ? mats.snowCap : mats.woodLight);
      slat.scale.set(0.54, 0.04, 0.22);
      slat.position.set(ropeX, 0.082, sz);
      root.add(slat);
    }

    // 2. 两端红灯笼木桩锚点（高度留足 2.55m 净空，视觉醒目不挡跑道）
    var lanterns = [];
    [halfLen + 0.65, -halfLen - 0.65].forEach(function (az, endIdx) {
      [-0.64, 0.64].forEach(function (ox, sideIdx) {
        var post = new THREE.Mesh(geoms.cyl, mats.woodDark);
        post.scale.set(0.20, 2.75, 0.20);
        post.position.set(ropeX + ox, 1.38, az);
        if (!lowQuality) post.castShadow = true;
        root.add(post);

        var cap = new THREE.Mesh(geoms.sphere, mats.snowCap);
        cap.scale.set(0.28, 0.16, 0.28);
        cap.position.set(ropeX + ox, 2.78, az);
        root.add(cap);

        // 红灯笼挂组
        var lGroup = new THREE.Group();
        lGroup.position.set(ropeX + ox * 1.12, 2.38, az + (endIdx === 0 ? 0.12 : -0.12));
        var lBody = new THREE.Mesh(geoms.sphere, mats.lanternRed);
        lBody.scale.set(0.32, 0.42, 0.32);
        lBody.position.y = -0.24;
        lGroup.add(lBody);
        var lTrim = new THREE.Mesh(geoms.cyl, mats.grabGold);
        lTrim.scale.set(0.20, 0.10, 0.20);
        lTrim.position.y = -0.04;
        lGroup.add(lTrim);
        root.add(lGroup);
        lanterns.push({ group: lGroup, phase: endIdx * 1.7 + sideIdx * 0.9 });
      });

      var topBar = new THREE.Mesh(geoms.box, mats.woodPlank);
      topBar.scale.set(1.56, 0.20, 0.24);
      topBar.position.set(ropeX, 2.58, az);
      root.add(topBar);

      var anchorBlock = new THREE.Mesh(geoms.box, mats.copperGold);
      anchorBlock.scale.set(0.68, 0.18, 0.34);
      anchorBlock.position.set(ropeX, 0.12, az);
      root.add(anchorBlock);
    });

    // 3. 起跳端地面亮眼导向箭头光带（长 10m，提前 30m 就能看清要切到哪条道）
    var guideStrip = new THREE.Mesh(geoms.plane, mats.guideArrow);
    guideStrip.rotation.x = -Math.PI / 2;
    guideStrip.scale.set(1.55, 10.5, 1);
    guideStrip.position.set(ropeX, 0.088, halfLen + 6.4);
    root.add(guideStrip);

    // 导向光带起端高亮金色定位环（进一步提高远距离辨识度）
    var entryBeacon = new THREE.Mesh(geoms.box, mats.grabGold);
    entryBeacon.scale.set(1.48, 0.08, 0.30);
    entryBeacon.position.set(ropeX, 0.14, halfLen + 1.45);
    root.add(entryBeacon);

    scene.add(root);

    return {
      id: nextId++,
      type: 'tightrope_bridge',
      kind: 'tightrope_bridge',
      lane: lane,
      ropeX: ropeX,
      z: zCenter,
      zCenter: zCenter,
      zEntry: zEntry,
      zExit: zExit,
      length: length,
      halfLen: halfLen,
      mesh: root,
      surfaceMask: baseParts.surfaceMask,
      mistSheets: baseParts.mistSheets,
      lanterns: lanterns,
      state: 'idle', // idle | prompt | walking | completed | fallen
      lastBonusStep: 0,
      removed: false
    };
  }

  function updateTightrope(rec, dt) {
    // 1. 谷底寒雾浮动
    for (var i = 0; i < rec.mistSheets.length; i++) {
      var m = rec.mistSheets[i];
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 0.95;
      m.mesh.position.y = m.baseY + Math.sin(elapsed * 1.1 + m.phase) * 0.08;
    }
    // 2. 两端红灯笼随寒风轻晃
    for (var j = 0; j < rec.lanterns.length; j++) {
      var lt = rec.lanterns[j];
      lt.group.rotation.z = Math.sin(elapsed * 2.4 + lt.phase) * 0.14;
    }
  }

  // ==================================================================
  // 二、4 种全新立体障碍物建造与行为
  // ==================================================================

  // 1. 滚落大雪球（rolling_snowball）
  function buildRollingSnowball(zPos, opts) {
    var THREE = global.THREE;
    var cfg = getCfg();
    var lane = (opts && typeof opts.lane === 'number') ? clamp(Math.round(opts.lane), 0, 2) : Math.floor(Math.random() * 3);
    var x = cfg.LANES[lane];
    var baseY = getBaseY(zPos);
    var radius = (opts && opts.radius) || 0.66;
    var rollSpeed = (opts && opts.rollSpeed) || 6.5;

    var root = new THREE.Group();
    root.position.set(x, baseY, zPos);

    // 地面柔和雪影
    var shadow = new THREE.Mesh(geoms.plane, mats.shadowDisc);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(radius * 2.1, radius * 2.1, 1);
    shadow.position.y = 0.04;
    root.add(shadow);

    // 实时自转的雪球主体组
    var ballPivot = new THREE.Group();
    ballPivot.position.y = radius;
    root.add(ballPivot);

    var core = new THREE.Mesh(geoms.snowball, mats.snowCap);
    core.scale.setScalar(radius);
    if (!lowQuality) core.castShadow = true;
    ballPivot.add(core);

    // 蓬松起伏雪团（强化滚动视觉）
    var lumps = [
      [0.52, 0.35, 0.25, 0.42],
      [-0.48, -0.25, 0.40, 0.38],
      [0.18, -0.50, -0.38, 0.40],
      [-0.28, 0.46, -0.36, 0.36]
    ];
    for (var i = 0; i < lumps.length; i++) {
      var lp = lumps[i];
      var m = new THREE.Mesh(geoms.sphere, mats.snowTint);
      m.scale.setScalar(lp[3] * radius);
      m.position.set(lp[0] * radius, lp[1] * radius, lp[2] * radius);
      ballPivot.add(m);
    }

    // 嵌在雪球上的小枯枝
    var twig1 = new THREE.Mesh(geoms.cylThin, mats.woodDark);
    twig1.scale.set(0.08, 0.56, 0.08);
    twig1.position.set(radius * 0.82, radius * 0.45, 0.12);
    twig1.rotation.z = -0.78;
    ballPivot.add(twig1);

    var twig2 = new THREE.Mesh(geoms.cylThin, mats.woodDark);
    twig2.scale.set(0.07, 0.46, 0.07);
    twig2.position.set(-radius * 0.78, -radius * 0.32, -0.22);
    twig2.rotation.z = 0.92;
    twig2.rotation.x = 0.4;
    ballPivot.add(twig2);

    // 松果 + 暖红浆果细节（暖萌视觉锚点）
    var cone1 = new THREE.Mesh(geoms.cone, mats.pinecone);
    cone1.scale.set(0.24, 0.36, 0.24);
    cone1.position.set(0.15, radius * 0.86, radius * 0.45);
    cone1.rotation.x = 0.52;
    ballPivot.add(cone1);

    var cone2 = new THREE.Mesh(geoms.cone, mats.pinecone);
    cone2.scale.set(0.22, 0.34, 0.22);
    cone2.position.set(-0.24, -radius * 0.78, -radius * 0.42);
    cone2.rotation.x = -2.3;
    ballPivot.add(cone2);

    var berry = new THREE.Mesh(geoms.sphere, mats.berry);
    berry.scale.setScalar(0.16);
    berry.position.set(radius * 0.72, -radius * 0.15, radius * 0.62);
    ballPivot.add(berry);

    scene.add(root);

    return {
      id: nextId++,
      type: 'rolling_snowball',
      kind: 'rolling_snowball',
      lane: lane,
      x: x,
      y: baseY,
      baseY: baseY,
      z: zPos,
      radius: radius,
      rollSpeed: rollSpeed,
      dustTimer: 0,
      mesh: root,
      ballPivot: ballPivot,
      def: {
        halfW: 0.56,
        halfD: 0.54,
        yMin: 0,
        yMax: 1.16,
        smashable: true,
        isGroundHazard: false,
        actionHint: 'jump_or_dodge'
      },
      hit: false,
      nearMissed: false,
      removed: false
    };
  }

  // 2. 冰柱矮拱门（icicle_gate，450m+，必须下滑钻过）
  function buildIcicleGate(zPos, opts) {
    var THREE = global.THREE;
    var cfg = getCfg();
    var span = (opts && opts.span === 2) ? 2 : 1;
    var lane = (opts && typeof opts.lane === 'number')
      ? clamp(Math.round(opts.lane), 0, span === 2 ? 1 : 2)
      : (span === 2 ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3));

    var x = span === 2
      ? (cfg.LANES[lane] + cfg.LANES[lane + 1]) * 0.5
      : cfg.LANES[lane];
    var gateW = span === 2 ? (cfg.LANE_W * 2 - 0.16) : (cfg.LANE_W - 0.16); // ~4.24m 或 ~2.04m
    var halfSpan = gateW * 0.5;
    var baseY = getBaseY(zPos);

    var root = new THREE.Group();
    root.position.set(x, baseY, zPos);

    // 左右覆雪原木拱门立柱
    [-halfSpan, halfSpan].forEach(function (px) {
      var post = new THREE.Mesh(geoms.cyl, mats.woodDark);
      post.scale.set(0.28, 2.25, 0.28);
      post.position.set(px, 1.12, 0);
      if (!lowQuality) post.castShadow = true;
      root.add(post);

      var baseIce = new THREE.Mesh(geoms.dodeca, mats.iceCrystal);
      baseIce.scale.set(0.46, 0.34, 0.46);
      baseIce.position.set(px, 0.16, 0);
      root.add(baseIce);
    });

    // 拱形雪架横梁 + 弧形顶雪盖
    var lintel = new THREE.Mesh(geoms.box, mats.woodPlank);
    lintel.scale.set(gateW + 0.36, 0.44, 0.56);
    lintel.position.set(0, 1.78, 0);
    if (!lowQuality) lintel.castShadow = true;
    root.add(lintel);

    // 拱顶斜坡雪帽（双侧微拱轮廓，软陶饱满感）
    var snowTop = new THREE.Mesh(geoms.box, mats.snowCap);
    snowTop.scale.set(gateW + 0.46, 0.28, 0.68);
    snowTop.position.set(0, 2.12, 0);
    root.add(snowTop);

    var archCap = new THREE.Mesh(geoms.sphere, mats.snowCap);
    archCap.scale.set(gateW * 0.68, 0.36, 0.64);
    archCap.position.set(0, 2.26, 0);
    root.add(archCap);

    // 垂下的锯齿冰锥排（下端延伸至 y ≈ 0.78~0.92，形成清晰低矮通道）
    var icicleCount = span === 2 ? 9 : 5;
    var icicles = [];
    for (var i = 0; i < icicleCount; i++) {
      var u = icicleCount > 1 ? (i / (icicleCount - 1)) : 0.5;
      var ix = lerp(-halfSpan + 0.32, halfSpan - 0.32, u);
      // 中间冰锥略长、两侧参差，形成锯齿冰帘
      var toothLen = 0.64 + ((i % 2 === 0) ? 0.24 : 0.08);
      var ic = new THREE.Mesh(geoms.icicle, mats.icicleTooth);
      ic.scale.set(0.24, toothLen, 0.24);
      ic.rotation.x = Math.PI;
      ic.position.set(ix, 1.58 - toothLen * 0.5, (i % 2 === 0) ? 0.06 : -0.06);
      if (!lowQuality) ic.castShadow = true;
      root.add(ic);
      icicles.push(ic);
    }

    // 下方清晰低矮通道：醒目蓝色冷光引导条（地面光带 + 低通道上沿冷光边）
    var floorGlow = new THREE.Mesh(geoms.plane, mats.slideGlow);
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.scale.set(gateW - 0.25, 1.35, 1);
    floorGlow.position.set(0, 0.045, 0.15);
    root.add(floorGlow);

    var clearanceBar = new THREE.Mesh(geoms.box, mats.slideGlow);
    clearanceBar.scale.set(gateW - 0.16, 0.055, 0.12);
    clearanceBar.position.set(0, 0.74, 0.28);
    root.add(clearanceBar);

    scene.add(root);

    return {
      id: nextId++,
      type: 'icicle_gate',
      kind: 'icicle_gate',
      lane: lane,
      span: span,
      x: x,
      y: baseY,
      baseY: baseY,
      z: zPos,
      mesh: root,
      icicles: icicles,
      def: {
        halfW: span === 2 ? 1.98 : 0.88,
        halfD: 0.34,
        yMin: 0.74,  // 滑铲高度 PLAYER_SLIDE_H = 0.50 <= 0.74+0.06 稳钻；站立 1.10 / 起跳必撞
        yMax: 2.38,
        smashable: true,
        isGroundHazard: false,
        actionHint: 'slide'
      },
      hit: false,
      nearMissed: false,
      removed: false
    };
  }

  // 3. 裂纹薄冰陷阱（cracked_ice，600m+，贴地深蓝龟裂冰面，必须起跳或变道）
  function buildCrackedIce(zPos, opts) {
    var THREE = global.THREE;
    var cfg = getCfg();
    var lane = (opts && typeof opts.lane === 'number') ? clamp(Math.round(opts.lane), 0, 2) : Math.floor(Math.random() * 3);
    var x = cfg.LANES[lane];
    var baseY = getBaseY(zPos);
    var patchLen = (opts && opts.length) || 4.5;

    var root = new THREE.Group();
    root.position.set(x, baseY, zPos);

    // 主龟裂薄冰贴地面片（y = 0.064，略高于深雪层 0.055 绝不 Z-fighting）
    var icePatch = new THREE.Mesh(geoms.plane, mats.crackedIce);
    icePatch.rotation.x = -Math.PI / 2;
    icePatch.scale.set(2.04, patchLen, 1);
    icePatch.position.y = 0.064;
    root.add(icePatch);

    // 前后冻雪翘边（强化地面边界层次感）
    [-1, 1].forEach(function (endSign) {
      var rim = new THREE.Mesh(geoms.box, mats.snowCap);
      rim.scale.set(2.08, 0.09, 0.24);
      rim.position.set(0, 0.06, endSign * (patchLen * 0.5));
      root.add(rim);
    });

    // 细微浮动碎冰块动画（仿佛浮在冰窟寒水上）
    var shards = [];
    var shardSpec = [
      [-0.48, -1.15, 0.42, 0.36],
      [0.52, -0.55, 0.36, 0.44],
      [-0.22, 0.25, 0.48, 0.38],
      [0.44, 1.08, 0.40, 0.34],
      [-0.56, 1.42, 0.32, 0.30]
    ];
    var count = lowQuality ? 3 : shardSpec.length;
    for (var i = 0; i < count; i++) {
      var sp = shardSpec[i];
      var sh = new THREE.Mesh(geoms.dodeca, mats.iceShard);
      sh.scale.set(sp[2], 0.11, sp[3]);
      sh.position.set(sp[0], 0.095, sp[1]);
      sh.rotation.y = i * 1.1;
      root.add(sh);
      shards.push({
        mesh: sh,
        baseX: sp[0],
        baseZ: sp[1],
        phase: i * 1.35,
        shattered: false,
        vy: 0
      });
    }

    scene.add(root);

    return {
      id: nextId++,
      type: 'cracked_ice',
      kind: 'cracked_ice',
      lane: lane,
      x: x,
      y: baseY,
      baseY: baseY,
      z: zPos,
      patchLen: patchLen,
      mesh: root,
      shards: shards,
      crackedAnim: false,
      def: {
        halfW: 0.84,
        halfD: patchLen * 0.44, // 约 1.98m 半深（总判定长 ~3.96m），标准跳跃可轻松越过
        yMin: 0,
        yMax: 0.24,
        smashable: false,
        isGroundHazard: true,
        actionHint: 'jump_or_dodge'
      },
      hit: false,
      nearMissed: false,
      removed: false
    };
  }

  // 4. 横移雪原滚木 / 滑冰路障（sliding_log，850m+，带雪地滑槽轨道预警）
  function buildSlidingLog(zPos, opts) {
    var THREE = global.THREE;
    var cfg = getCfg();
    var laneA = (opts && typeof opts.lane === 'number') ? clamp(Math.round(opts.lane), 0, 1) : Math.floor(Math.random() * 2);
    var laneB = (opts && typeof opts.laneEnd === 'number') ? clamp(Math.round(opts.laneEnd), 0, 2) : (laneA + 1);
    if (laneA === laneB) laneB = laneA < 2 ? laneA + 1 : laneA - 1;

    var xA = cfg.LANES[laneA];
    var xB = cfg.LANES[laneB];
    var centerX = (xA + xB) * 0.5;
    var amplitude = Math.abs(xB - xA) * 0.5;
    var trackWidth = Math.abs(xB - xA) + 1.95;

    var freq = (opts && opts.freq) || (1.62 + (Math.random() * 0.28));
    var phase = (opts && typeof opts.phase === 'number') ? opts.phase : (Math.random() * Math.PI * 2);
    var baseY = getBaseY(zPos);

    var root = new THREE.Group();
    root.position.set(0, baseY, zPos);

    // 清晰可见的雪地滑槽轨道预警（绝无突然阴人）
    var trackMesh = new THREE.Mesh(geoms.plane, mats.slideTrack);
    trackMesh.rotation.x = -Math.PI / 2;
    trackMesh.scale.set(trackWidth, 0.96, 1);
    trackMesh.position.set(centerX, 0.062, 0);
    root.add(trackMesh);

    // 轨道两端黄黑限位缓冲木桩（一眼看出左右摆幅范围）
    [-1, 1].forEach(function (side) {
      var bx = centerX + side * (trackWidth * 0.5 + 0.14);
      var bumper = new THREE.Mesh(geoms.cyl, mats.warningStripe);
      bumper.scale.set(0.24, 0.62, 0.24);
      bumper.position.set(bx, 0.31, 0);
      root.add(bumper);

      var cap = new THREE.Mesh(geoms.sphere, mats.snowCap);
      cap.scale.set(0.28, 0.16, 0.28);
      cap.position.set(bx, 0.64, 0);
      root.add(cap);
    });

    // 横滑覆雪巨型圆木 + 冰刀雪橇滑架
    var logGroup = new THREE.Group();
    var initX = centerX + Math.sin(phase) * amplitude;
    logGroup.position.set(initX, 0, 0);
    root.add(logGroup);

    // 双冰刀滑橇底架
    [-0.55, 0.55].forEach(function (sx) {
      var runner = new THREE.Mesh(geoms.box, mats.skateMetal);
      runner.scale.set(0.10, 0.12, 0.88);
      runner.position.set(sx, 0.10, 0);
      logGroup.add(runner);
    });

    // 粗壮原木主体（横放）
    var logBody = new THREE.Mesh(geoms.cyl, mats.woodPlank);
    logBody.rotation.z = Math.PI / 2;
    logBody.scale.set(0.76, 1.72, 0.76);
    logBody.position.y = 0.52;
    if (!lowQuality) logBody.castShadow = true;
    logGroup.add(logBody);

    // 两端年轮浅木切面 + 醒目红色伐木警示箍
    [-0.87, 0.87].forEach(function (ex) {
      var face = new THREE.Mesh(geoms.cyl, mats.woodLight);
      face.rotation.z = Math.PI / 2;
      face.scale.set(0.66, 0.04, 0.66);
      face.position.set(ex, 0.52, 0);
      logGroup.add(face);
    });
    [-0.56, 0.56].forEach(function (bx) {
      var band = new THREE.Mesh(geoms.cyl, mats.logBandRed);
      band.rotation.z = Math.PI / 2;
      band.scale.set(0.79, 0.14, 0.79);
      band.position.set(bx, 0.52, 0);
      logGroup.add(band);
    });

    // 圆木顶部厚雪帽
    var logSnow = new THREE.Mesh(geoms.box, mats.snowCap);
    logSnow.scale.set(1.62, 0.16, 0.54);
    logSnow.position.set(0, 0.90, 0);
    logGroup.add(logSnow);

    scene.add(root);

    return {
      id: nextId++,
      type: 'sliding_log',
      kind: 'sliding_log',
      lane: laneA,
      laneEnd: laneB,
      centerX: centerX,
      amplitude: amplitude,
      freq: freq,
      phase: phase,
      x: initX,
      y: baseY,
      baseY: baseY,
      z: zPos,
      sparkTimer: 0,
      mesh: root,
      logGroup: logGroup,
      def: {
        halfW: 0.78,
        halfD: 0.42,
        yMin: 0,
        yMax: 0.96, // 可看准节奏变道绕行，也可起跳越过，狂笑暴走可震碎
        smashable: true,
        isGroundHazard: false,
        actionHint: 'weave_or_jump'
      },
      hit: false,
      nearMissed: false,
      removed: false
    };
  }

  // ==================================================================
  // 三、生命周期：初始化 / 生成 / 更新 / 交互与碰撞判定 / 清理
  // ==================================================================

  function init(targetScene, opts) {
    scene = targetScene;
    lowQuality = !!(opts && opts.lowQuality);
    initSharedAssets();
    clearAll();
  }

  function normalizeType(type) {
    if (!type) return '';
    var t = String(type).toLowerCase();
    if (t === 'icechasmvine' || t === 'chasm' || t === 'vine_chasm') return 'ice_chasm_vine';
    if (t === 'ziplinecliff' || t === 'zipline') return 'zipline_cliff';
    if (t === 'tightropebridge' || t === 'tightrope') return 'tightrope_bridge';
    return t;
  }

  function spawnSetpiece(type, zPos, opts) {
    if (!scene) return null;
    initSharedAssets();
    var norm = normalizeType(type);
    var rec = null;

    if (norm === 'ice_chasm_vine') {
      var len = clamp((opts && opts.length) || 24, 22, 26);
      var zCenter = (opts && opts.anchor === 'entry') ? (zPos - len * 0.5) : zPos;
      rec = buildIceChasmVine(zCenter, opts);
    } else if (norm === 'zipline_cliff') {
      var zLen = clamp((opts && opts.length) || 31, 28, 34);
      var zZipCenter = (opts && opts.anchor === 'entry') ? (zPos - zLen * 0.5) : zPos;
      rec = buildZiplineCliff(zZipCenter, opts);
    } else if (norm === 'tightrope_bridge') {
      var tLen = clamp((opts && opts.length) || 25, 22, 28);
      var zTightCenter = (opts && opts.anchor === 'entry') ? (zPos - tLen * 0.5) : zPos;
      rec = buildTightropeBridge(zTightCenter, opts);
    } else if (norm === 'rolling_snowball') {
      rec = buildRollingSnowball(zPos, opts);
    } else if (norm === 'icicle_gate') {
      rec = buildIcicleGate(zPos, opts);
    } else if (norm === 'cracked_ice') {
      rec = buildCrackedIce(zPos, opts);
    } else if (norm === 'sliding_log') {
      rec = buildSlidingLog(zPos, opts);
    } else {
      return null;
    }

    activeSetpieces.push(rec);
    return rec;
  }

  function update(dt, playerState) {
    if (!scene || !sharedReady) return;
    var stepDt = clamp(dt || 0.016, 0.001, 0.05);
    elapsed += stepDt;

    // 统一驱动共享材质的呼吸光效（零实例材质分配）
    if (mats.grabGold) {
      mats.grabGold.emissiveIntensity = 0.65 + Math.sin(elapsed * 5.2) * 0.32;
    }
    if (mats.grabHalo) {
      mats.grabHalo.opacity = 0.44 + Math.sin(elapsed * 5.2) * 0.24;
    }
    if (mats.slideGlow) {
      mats.slideGlow.opacity = 0.42 + Math.sin(elapsed * 4.4) * 0.18;
    }
    if (mats.crackedIce) {
      mats.crackedIce.emissiveIntensity = 0.30 + Math.sin(elapsed * 3.6) * 0.12;
    }
    if (mats.guideArrow) {
      mats.guideArrow.opacity = 0.62 + Math.sin(elapsed * 6.0) * 0.26;
    }
    if (mats.lanternRed) {
      mats.lanternRed.emissiveIntensity = 0.52 + Math.sin(elapsed * 3.8) * 0.16;
    }

    var cfg = getCfg();
    var pz = (playerState && typeof playerState.z === 'number') ? playerState.z : null;
    var recycleZ = pz !== null ? (pz + cfg.VIEW_BEHIND + 22) : null;

    for (var i = activeSetpieces.length - 1; i >= 0; i--) {
      var item = activeSetpieces[i];

      // 自动清理已远落身后的奇观与障碍
      if (recycleZ !== null) {
        var tailZ = isChasmSetpiece(item) ? item.zExit : (item.z - 2.5);
        var isActiveRide = (item.state === 'swinging' || item.state === 'riding');
        if (tailZ > recycleZ && !isActiveRide) {
          if (item.mesh && item.mesh.parent) scene.remove(item.mesh);
          item.removed = true;
          activeSetpieces.splice(i, 1);
          continue;
        }
      }

      if (item.type === 'ice_chasm_vine') {
        updateChasm(item, stepDt, playerState);
      } else if (item.type === 'zipline_cliff') {
        updateZipline(item, stepDt, playerState);
      } else if (item.type === 'tightrope_bridge') {
        updateTightrope(item, stepDt);
      } else if (item.type === 'rolling_snowball') {
        if (!item.hit && item.mesh.visible) {
          // 玩家进入 95m 视野后开始沿单道迎面滚来，并实时贴合地形起伏高度
          var distAhead = pz !== null ? (pz - item.z) : 30;
          if (distAhead < 95 && distAhead > -18) {
            var moveDist = item.rollSpeed * stepDt;
            item.z += moveDist;
            item.baseY = getBaseY(item.z);
            item.y = item.baseY;
            item.mesh.position.z = item.z;
            item.mesh.position.y = item.baseY;
            item.ballPivot.rotation.x += moveDist / item.radius;

            // 滚动雪尘粒子
            item.dustTimer -= stepDt;
            if (item.dustTimer <= 0 && distAhead < 48 && distAhead > -6) {
              item.dustTimer = lowQuality ? 0.16 : 0.085;
              emitBurst(item.x, (item.baseY || 0) + 0.14, item.z - item.radius * 0.6, 2, 1.3, 1.6, 'snow');
            }
          }
        }
      } else if (item.type === 'cracked_ice') {
        for (var s = 0; s < item.shards.length; s++) {
          var sh = item.shards[s];
          if (item.crackedAnim) {
            sh.vy -= 18 * stepDt;
            sh.mesh.position.y += sh.vy * stepDt;
            sh.mesh.rotation.x += 4.5 * stepDt;
            sh.mesh.rotation.z += 3.2 * stepDt;
          } else {
            sh.mesh.position.y = 0.095 + Math.sin(elapsed * 3.1 + sh.phase) * 0.028;
            sh.mesh.rotation.z = Math.sin(elapsed * 2.4 + sh.phase) * 0.11;
          }
        }
      } else if (item.type === 'sliding_log') {
        if (!item.hit && item.mesh.visible) {
          var ang = elapsed * item.freq + item.phase;
          var newX = item.centerX + Math.sin(ang) * item.amplitude;
          var vx = Math.cos(ang) * item.amplitude * item.freq;
          item.x = newX;
          item.logGroup.position.x = newX;
          item.logGroup.rotation.z = clamp(-vx * 0.035, -0.14, 0.14);

          // 冰刀滑行细微冰花
          item.sparkTimer -= stepDt;
          if (item.sparkTimer <= 0 && pz !== null && Math.abs(pz - item.z) < 38) {
            item.sparkTimer = lowQuality ? 0.24 : 0.12;
            emitBurst(item.x, (item.baseY || 0) + 0.08, item.z, 1, 0.9, 1.1, 'ice');
          }
        }
      }
    }
  }

  function makeChasmMeta(rec) {
    return {
      zEntry: rec.zEntry,
      zExit: rec.zExit,
      zCenter: rec.zCenter,
      length: rec.length
    };
  }

  // 触发花式腾空/抓握按键缓冲（game.js 可在 handleInputAction('jump') 顺手调用）
  function triggerVineAction() {
    pendingJumpAction = true;
  }

  function checkInteraction(playerState) {
    var jumpInput = pendingJumpAction || !!(playerState && playerState.jumpPressed);
    pendingJumpAction = false;

    if (!playerState || activeSetpieces.length === 0) {
      return { type: 'none' };
    }

    var cfg = getCfg();
    var px = playerState.x || 0;
    var py = playerState.y || 0;
    var pz = playerState.z || 0;
    var pvy = playerState.vy || 0;
    var grounded = playerState.grounded !== undefined ? !!playerState.grounded : (py <= 0.05);
    var sliding = !!(playerState.sliding || (playerState.slideTimer && playerState.slideTimer > 0));
    var isRage = !!(playerState && playerState.isRage);
    var pHalfH = sliding ? cfg.PLAYER_SLIDE_H : cfg.PLAYER_H;
    var py0 = py;
    var py1 = py + pHalfH;

    var promptResult = null;

    // --------------------------------------------------------------
    // 优先级 1：三大深渊奇观交互状态机（藤蔓 / 滑钩锁 / 走钢丝）
    // --------------------------------------------------------------
    for (var i = 0; i < activeSetpieces.length; i++) {
      var sp = activeSetpieces[i];

      // ==================== A. 抓藤蔓跳冰窟 (ice_chasm_vine) ====================
      if (sp.type === 'ice_chasm_vine') {
        // 1a. 摆荡完成 -> 自动松手漂亮前跃落地（含花式腾空加分）
        if (sp.state === 'swinging' && sp.pendingLand) {
          sp.state = 'completed';
          sp.pendingLand = false;
          var isFancy = !!sp.fancyArmed;
          if (isFancy) {
            emitBurst(sp.playerPos.x, sp.playerPos.y + 0.5, sp.playerPos.z, 14, 3.8, 4.6, 'fire');
            emitBurst(sp.playerPos.x, sp.playerPos.y + 0.3, sp.playerPos.z, 10, 3.4, 4.0, 'ice');
          } else {
            emitBurst(sp.playerPos.x, sp.playerPos.y + 0.3, sp.playerPos.z, 10, 2.8, 3.2, 'ice');
          }
          return {
            type: 'vine_land',
            setpieceId: sp.id,
            fancy: isFancy,
            bonusScore: isFancy ? VINE_FANCY_SCORE : 0,
            label: isFancy ? ('✨ 花式腾空 +' + VINE_FANCY_SCORE) : '🌿 飞跃冰窟落地！',
            handPos: { x: sp.handPos.x, y: sp.handPos.y, z: sp.handPos.z },
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            releaseVy: isFancy ? 11.6 : 7.8,
            flip: isFancy,
            swingAngle: sp.swingAngle,
            safeLandPos: { x: sp.playerPos.x, y: 0, z: sp.zExit - 2.6 },
            chasm: makeChasmMeta(sp)
          };
        }

        // 1b. 正在摆荡中：输出实时挂点/倾角，并监听后半段二次跳跃触发“花式腾空加分”
        if (sp.state === 'swinging') {
          var prog = clamp(sp.swingTime / sp.swingDuration, 0, 1);
          if (jumpInput && prog >= 0.48 && !sp.fancyArmed) {
            sp.fancyArmed = true;
            emitBurst(sp.handPos.x, sp.handPos.y, sp.handPos.z, 10, 3.0, 3.4, 'fire');
            if (prog >= 0.84) {
              sp.pendingLand = true;
            }
          }
          return {
            type: 'vine_swinging',
            setpieceId: sp.id,
            handPos: { x: sp.handPos.x, y: sp.handPos.y, z: sp.handPos.z },
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            swingAngle: sp.swingAngle,
            progress: prog,
            canFancyJump: (prog >= 0.48 && !sp.fancyArmed),
            fancyArmed: sp.fancyArmed,
            chasm: makeChasmMeta(sp)
          };
        }

        if (sp.state === 'completed' || sp.state === 'fallen') continue;

        var distToEdge = pz - sp.zEntry; // 正数：还在起跳崖边之前；负数：已越过起跳崖边进入冰窟上空
        var inGrabWindow = (distToEdge <= 6.8 && distToEdge >= -2.8);
        var rageAutoGrab = isRage && (inGrabWindow || (distToEdge <= 3.5 && pz > sp.zExit + 0.8));

        // 1c. 在抓取窗口内起跳，或狂笑暴走期间靠近崖边自动触发藤蔓抓取（杜绝暴走掉坑猝死）
        var wantsGrab = jumpInput || (!grounded && (py > 0.16 || pvy > 0.4));
        if ((inGrabWindow && wantsGrab) || rageAutoGrab) {
          sp.state = 'swinging';
          sp.swingTime = 0;
          sp.fancyArmed = false;
          sp.pendingLand = false;
          sp.startX = px;
          sp.targetX = 0;
          sp.startZ = Math.min(sp.zEntry + 1.8, Math.max(sp.zEntry - 2.6, pz));
          sp.startHandY = clamp(py + HAND_HEIGHT_OFFSET, 2.05, 3.45);
          computeSwingKinematics(sp, playerState);

          emitBurst(sp.handPos.x, sp.handPos.y, sp.handPos.z, 12, 3.2, 3.6, 'fire');
          emitBurst(sp.playerPos.x, sp.playerPos.y, sp.playerPos.z, 8, 2.6, 2.8, 'ice');

          return {
            type: 'vine_grab',
            setpieceId: sp.id,
            score: VINE_FLY_SCORE,
            label: '🌿 抓紧藤蔓飞跃冰窟 +' + VINE_FLY_SCORE,
            handPos: { x: sp.handPos.x, y: sp.handPos.y, z: sp.handPos.z },
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            swingAngle: sp.swingAngle,
            progress: 0,
            chasm: makeChasmMeta(sp)
          };
        }

        // 1d. 到达裂谷边缘完全没跳且非暴走 -> 判定跌落冰窟
        if (!isRage && distToEdge < -1.35 && pz > sp.zExit + 0.8 && (grounded || (py <= 0.25 && pvy <= 0))) {
          sp.state = 'fallen';
          emitBurst(px, 0.2, pz, 14, 3.4, 3.8, 'ice');
          return {
            type: 'chasm_fall',
            setpieceId: sp.id,
            label: '❄️ 踩空跌入冰窟！',
            safeLandPos: { x: 0, y: 0, z: sp.zExit - 3.5 },
            chasm: makeChasmMeta(sp)
          };
        }

        // 1e. 接近冰窟起跳预警区 -> 输出清晰视野提示「跳！抓藤蔓」
        if (distToEdge <= 30 && distToEdge >= -2.8) {
          sp.state = 'prompt';
          promptResult = {
            type: 'vine_prompt',
            setpieceId: sp.id,
            text: '跳！抓藤蔓',
            distanceToEdge: Math.max(0, distToEdge),
            inGrabWindow: inGrabWindow,
            ringPos: { x: sp.handPos.x, y: sp.handPos.y, z: sp.handPos.z },
            chasm: makeChasmMeta(sp)
          };
        }
        continue;
      }

      // ==================== B. 悬崖高空滑钩锁 (zipline_cliff) ====================
      if (sp.type === 'zipline_cliff') {
        // 2a. 滑行抵达对岸终点 -> 自动脱钩帅气前跃落地
        if (sp.state === 'riding' && sp.pendingLand) {
          sp.state = 'completed';
          sp.pendingLand = false;
          emitBurst(sp.playerPos.x, sp.playerPos.y + 0.4, sp.playerPos.z, 14, 3.6, 4.2, 'fire');
          emitBurst(sp.playerPos.x, sp.playerPos.y + 0.2, sp.playerPos.z, 10, 3.0, 3.4, 'ice');
          return {
            type: 'zipline_land',
            setpieceId: sp.id,
            bonusScore: ZIPLINE_LAND_SCORE,
            label: '✨ 滑索稳健落地 +' + ZIPLINE_LAND_SCORE,
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            releaseVy: 8.5,
            flip: true,
            safeLandPos: { x: 0, y: 0, z: sp.zExit - 3.0 },
            chasm: makeChasmMeta(sp)
          };
        }

        // 2b. 滑索俯冲飞驰中
        if (sp.state === 'riding') {
          var zipProg = clamp(sp.rideTime / sp.rideDuration, 0, 1);
          return {
            type: 'zipline_riding',
            setpieceId: sp.id,
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            swingAngle: sp.swingAngle,
            progress: zipProg,
            chasm: makeChasmMeta(sp)
          };
        }

        if (sp.state === 'completed' || sp.state === 'fallen') continue;

        var zipDist = pz - sp.zEntry;
        var zipWindow = (zipDist <= 6.8 && zipDist >= -2.8);
        var zipWantsGrab = jumpInput || (!grounded && (py > 0.16 || pvy > 0.4));
        var zipRageGrab = isRage && (zipWindow || (zipDist <= 3.5 && pz > sp.zExit + 0.8));

        // 2c. 窗口内起跳或暴走状态 -> 挂上滑索飞驰
        if ((zipWindow && zipWantsGrab) || zipRageGrab) {
          sp.state = 'riding';
          sp.rideTime = 0;
          sp.pendingLand = false;
          sp.swayX = clamp(px, -0.45, 0.45);
          sp.startPlayerY = clamp(py, 0.4, 4.8);
          sp.swingAngle = 0;
          computeZiplineKinematics(sp, playerState);

          emitBurst(sp.playerPos.x, sp.playerPos.y + 0.8, sp.playerPos.z, 12, 3.2, 3.6, 'fire');
          emitBurst(sp.playerPos.x, sp.playerPos.y + 0.4, sp.playerPos.z, 8, 2.4, 2.8, 'ice');

          return {
            type: 'zipline_grab',
            setpieceId: sp.id,
            score: ZIPLINE_GRAB_SCORE,
            label: '🪝 挂上滑索飞驰 +' + ZIPLINE_GRAB_SCORE,
            playerPos: { x: sp.playerPos.x, y: sp.playerPos.y, z: sp.playerPos.z },
            swingAngle: 0,
            chasm: makeChasmMeta(sp)
          };
        }

        // 2d. 到达崖边未跳且非暴走 -> 跌落冰谷
        if (!isRage && zipDist < -1.35 && pz > sp.zExit + 0.8 && (grounded || (py <= 0.25 && pvy <= 0))) {
          sp.state = 'fallen';
          emitBurst(px, 0.2, pz, 14, 3.4, 3.8, 'ice');
          return {
            type: 'chasm_fall',
            setpieceId: sp.id,
            label: '❄️ 踩空跌落冰谷！',
            safeLandPos: { x: 0, y: 0, z: sp.zExit - 3.5 },
            chasm: makeChasmMeta(sp)
          };
        }

        // 2e. 靠近起跳端预警（distToEdge <= 30）
        if (zipDist <= 30 && zipDist >= -2.8) {
          sp.state = 'prompt';
          promptResult = {
            type: 'zipline_prompt',
            setpieceId: sp.id,
            inGrabWindow: zipWindow,
            distanceToEdge: Math.max(0, zipDist),
            chasm: makeChasmMeta(sp)
          };
        }
        continue;
      }

      // ==================== C. 冰渊高空走钢丝 (tightrope_bridge) ====================
      if (sp.type === 'tightrope_bridge') {
        if (sp.state === 'completed' || sp.state === 'fallen') continue;

        if (pz < sp.zExit) {
          if (sp.state === 'walking') {
            sp.state = 'completed';
          }
          continue;
        }

        // 3a. 玩家已进入 [zExit, zEntry] 钢丝区间
        if (pz <= sp.zEntry && pz >= sp.zExit) {
          var safeOnRope = isRage || (Math.abs(px - sp.ropeX) <= 0.72) || (py > 0.35);
          if (safeOnRope) {
            sp.state = 'walking';
            var covered = clamp(sp.zEntry - pz, 0, sp.length);
            var trProg = clamp(covered / sp.length, 0, 1);
            var step = Math.floor(covered / 5.0);
            var bonusTick = false;
            if (step > sp.lastBonusStep && step > 0) {
              sp.lastBonusStep = step;
              bonusTick = true;
              emitBurst(sp.ropeX, 0.25, pz, 6, 1.8, 2.2, 'fire');
            }
            return {
              type: 'tightrope_walk',
              setpieceId: sp.id,
              lane: sp.lane,
              ropeX: sp.ropeX,
              progress: trProg,
              bonusTick: bonusTick,
              chasm: makeChasmMeta(sp)
            };
          } else {
            sp.state = 'fallen';
            emitBurst(px, 0.2, pz, 14, 3.4, 3.8, 'ice');
            return {
              type: 'chasm_fall',
              setpieceId: sp.id,
              label: '❄️ 走钢丝踩空啦！',
              safeLandPos: { x: sp.ropeX, y: 0, z: sp.zExit - 3.5 },
              chasm: makeChasmMeta(sp)
            };
          }
        }

        // 3b. 靠近前 30m 发出走钢丝跑道预警
        var trDist = pz - sp.zEntry;
        if (trDist > 0 && trDist <= 30) {
          sp.state = 'prompt';
          promptResult = {
            type: 'tightrope_prompt',
            setpieceId: sp.id,
            lane: sp.lane,
            distanceToEdge: Math.max(0, trDist),
            chasm: makeChasmMeta(sp)
          };
        }
      }
    }

    // --------------------------------------------------------------
    // 优先级 2：4 种立体障碍物碰撞检测（相对地形基准高度精确判定）
    // --------------------------------------------------------------
    for (var j = 0; j < activeSetpieces.length; j++) {
      var obs = activeSetpieces[j];
      if (isChasmSetpiece(obs) || obs.hit || !obs.mesh || !obs.mesh.visible) continue;

      var def = obs.def;
      var dz = Math.abs(pz - obs.z);
      var dx = Math.abs(px - obs.x);
      var relY0 = py0 - (obs.baseY || 0);
      var relY1 = py1 - (obs.baseY || 0);

      if (dz > def.halfD + cfg.PLAYER_HALF_D) continue;
      if (dx > def.halfW + cfg.PLAYER_HALF_W) continue;
      if (relY1 <= def.yMin + 0.06 || relY0 >= def.yMax - 0.08) continue;

      obs.hit = true;
      var isCrackedIce = obs.type === 'cracked_ice';
      if (isCrackedIce) {
        obs.crackedAnim = true;
        for (var k = 0; k < obs.shards.length; k++) {
          obs.shards[k].vy = 3.2 + Math.random() * 2.4;
        }
        emitBurst(px, (obs.baseY || 0) + 0.18, pz, 14, 3.6, 4.2, 'ice');
      }

      var isSideGraze = isCrackedIce ? true : (!def.isGroundHazard && (dx > def.halfW * 0.58));
      var hitRes = {
        type: 'obstacle_hit',
        setpieceId: obs.id,
        kind: obs.kind,
        smashable: !!def.smashable,
        isSideGraze: isSideGraze,
        isGroundHazard: !!def.isGroundHazard,
        actionHint: def.actionHint,
        hitPos: { x: obs.x, y: obs.y, z: obs.z },
        item: obs
      };
      if (isCrackedIce) {
        hitRes.softPenalty = true;
      }
      return hitRes;
    }

    // --------------------------------------------------------------
    // 优先级 3：奇观靠近提示或无交互
    // --------------------------------------------------------------
    if (promptResult) return promptResult;
    return { type: 'none' };
  }

  // 狂笑暴走 / 雷锋帽护盾震碎指定障碍物
  function smashObstacle(setpieceId) {
    for (var i = 0; i < activeSetpieces.length; i++) {
      var it = activeSetpieces[i];
      if (it.id === setpieceId && !isChasmSetpiece(it)) {
        it.hit = true;
        if (it.mesh) it.mesh.visible = false;
        emitBurst(it.x, (it.baseY || 0) + 0.45, it.z, 12, 3.8, 4.6, it.type === 'icicle_gate' ? 'ice' : 'snow');
        return true;
      }
    }
    return false;
  }

  // 烤红薯复活时清除附近障碍物，保证落地安全
  function dismissNear(zCenter, radius) {
    var rad = radius || 18;
    for (var i = 0; i < activeSetpieces.length; i++) {
      var it = activeSetpieces[i];
      if (isChasmSetpiece(it)) continue;
      if (Math.abs(it.z - zCenter) < rad) {
        it.hit = true;
        if (it.mesh) it.mesh.visible = false;
      }
    }
  }

  // 查询某 Z 坐标是否落在任意三大深渊奇观及前后安全缓冲带内（供 world.js 避开生成常规障碍/道具）
  function isInsideChasm(z, margin) {
    var pad = (typeof margin === 'number') ? margin : 5.0;
    for (var i = 0; i < activeSetpieces.length; i++) {
      var sp = activeSetpieces[i];
      if (!isChasmSetpiece(sp)) continue;
      if (z <= sp.zEntry + pad && z >= sp.zExit - pad) return true;
    }
    return false;
  }

  // 查询复活时的深渊对岸安全落点（兼容藤蔓冰窟、悬崖滑索、高空走钢丝）
  function getSafeRevivePos(z) {
    for (var i = 0; i < activeSetpieces.length; i++) {
      var sp = activeSetpieces[i];
      if (!isChasmSetpiece(sp)) continue;
      if (z <= sp.zEntry + 3.0 && z >= sp.zExit - 2.0) {
        return { x: sp.type === 'tightrope_bridge' ? sp.ropeX : 0, y: 0, z: sp.zExit - 3.5 };
      }
    }
    return null;
  }

  // 当前是否正在藤蔓摆荡或高空滑索飞驰中
  function isSwinging() {
    for (var i = 0; i < activeSetpieces.length; i++) {
      var sp = activeSetpieces[i];
      if ((sp.type === 'ice_chasm_vine' && sp.state === 'swinging') ||
          (sp.type === 'zipline_cliff' && sp.state === 'riding')) {
        return true;
      }
    }
    return false;
  }

  // 根据当前奔跑距离返回已解锁的全新障碍类型列表
  function getAvailableObstacles(distance) {
    var d = Math.max(0, distance || 0);
    var unlock = getUnlockDist();
    var out = [];
    if (d >= unlock.rolling_snowball) out.push('rolling_snowball');
    if (d >= unlock.icicle_gate) out.push('icicle_gate');
    if (d >= unlock.cracked_ice) out.push('cracked_ice');
    if (d >= unlock.sliding_log) out.push('sliding_log');
    return out;
  }

  // 按奔跑距离随机抽取一种已解锁的全新障碍类型
  function pickObstacleType(distance) {
    var pool = getAvailableObstacles(distance);
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function clearAll() {
    for (var i = 0; i < activeSetpieces.length; i++) {
      var it = activeSetpieces[i];
      if (scene && it.mesh && it.mesh.parent) {
        scene.remove(it.mesh);
      }
      it.removed = true;
    }
    activeSetpieces.length = 0;
    pendingJumpAction = false;
  }

  SR.Setpieces = {
    get UNLOCK_DIST() { return getUnlockDist(); },
    init: init,
    spawnSetpiece: spawnSetpiece,
    update: update,
    checkInteraction: checkInteraction,
    clearAll: clearAll,
    // 辅助接入接口（供 world.js / game.js 零痛点联动）
    triggerVineAction: triggerVineAction,
    smashObstacle: smashObstacle,
    dismissNear: dismissNear,
    isInsideChasm: isInsideChasm,
    getSafeRevivePos: getSafeRevivePos,
    isSwinging: isSwinging,
    getAvailableObstacles: getAvailableObstacles,
    pickObstacleType: pickObstacleType,
    get items() { return activeSetpieces; }
  };
})(window);
